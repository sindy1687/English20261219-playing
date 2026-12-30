/**
 * 星辰遊樂園（獨立檔案，和「星語魔法學院雲端」放在同一個 Apps Script 專案，排在主程式下面）
 *
 * 安裝：Apps Script 左上「＋」→ 指令碼 → 命名「星辰遊樂園」→ 貼上這整份 → 儲存
 *       → 函式選「遊樂園檢查」按「執行」→ 部署 → 管理部署作業 → 編輯 → 新版本 → 部署。
 * 不需要改主程式，也沒有任何密碼或金鑰。會自動建立四個分頁：遊樂園玩家、遊樂園紀錄、遊樂園設定、遊樂園外觀。
 *
 * 遊樂幣是獨立的：只存在「遊樂園玩家」分頁，不會變成金幣、星鑽、星願券，也不會動到錢包和存檔。
 *
 * 防作弊：
 *  - 每一局都要先向雲端拿一次性的場次編號，結算後立刻失效；同一局重送只會回傳上次的結果。
 *  - replay 遊戲（合成、翻牌、踩地雷、推箱子）：前端送的是「操作紀錄」，雲端用同一個種子重玩一次自己算分，不採用前端報的分數。
 *  - limit 遊戲（動作類）：雲端檢查真實經過時間、最短時間、每秒分數上限、單局上限；沒辦法證明每一步，所以獎勵小、每天有上限。
 *  - 星數、遊樂幣、每日上限全部由雲端計算。老師和管理員可以玩，但不列入排行榜。
 */
var PK_COIN = [0, 6, 12, 20], PK_FIRST = 10, PK_DAY = 200, PK_MUL = { e: 0.7, n: 1, h: 1.4 }; // 0～3 星的遊樂幣、每款遊戲每天第一次過 1 星的加成、每人每天最多
var PK_LIFE = 6 * 3600e3, PK_LOG_MAX = 8000; // 一局最長保留時間、紀錄分頁最多保留幾筆
/* pk-rules 開始：由 tools/同步遊樂園規則.cjs 從 games/ 產生，請不要手動修改 */
var PK_GAMES = {"merge":{"cat":"puzzle","check":"replay","min":5,"stars":[800,3000,9000],"modes":["e","n","h"]},"memory":{"cat":"english","check":"replay","min":4,"stars":[1,1,1],"modes":["a","b","c","d"]},"mines":{"cat":"puzzle","check":"replay","min":1,"stars":[1,1,1],"modes":["a","b","c"]},"sokoban":{"cat":"puzzle","check":"replay","min":1,"stars":[1,1,1],"sum":1,"modes":["1","2","3","4","5","6","7","8","9","10","11","12"]},"whack":{"cat":"english","check":"limit","min":55,"stars":[150,400,750],"rate":40,"cap":2600,"modes":["e","j"]},"runner":{"cat":"action","check":"limit","min":3,"stars":[900,2600,5500],"rate":120,"cap":90000,"diff":1,"modes":["e","n","h"]},"catch":{"cat":"casual","check":"limit","min":3,"stars":[500,1300,2600],"rate":140,"cap":12600,"diff":1,"modes":["e","n","h"]},"survivor":{"cat":"action","check":"limit","min":5,"stars":[700,3000,7000],"rate":170,"cap":60000,"diff":1,"modes":["e","n","h"]},"breakout":{"cat":"casual","check":"limit","min":5,"stars":[600,1800,4200],"rate":200,"cap":20000,"diff":1,"modes":["e","n","h"]},"jump":{"cat":"casual","check":"limit","min":3,"stars":[600,1800,4000],"rate":160,"cap":90000,"diff":1,"modes":["e","n","h"]},"fruit":{"cat":"casual","check":"limit","min":5,"stars":[800,2500,5000],"rate":90,"cap":40000,"diff":1,"modes":["e","n","h"]},"link":{"cat":"puzzle","check":"replay","min":3,"stars":[1,1,1],"modes":["a","b","c","d"]},"stack":{"cat":"casual","check":"limit","min":3,"stars":[200,600,1300],"rate":160,"cap":30000,"diff":1,"modes":["e","n","h"]}};
/* 亂數：同一個種子每次結果都一樣，雲端才能重玩核對 */
var PK_R = typeof PK_R === 'object' && PK_R ? PK_R : {};
function pkRng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function pkShuffle(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
/* 用操作紀錄重玩一局；操作不合理會回傳 null */
function pkReplay(id, seed, mode, log, dur) {
  var R = PK_R[id]; if (!R || typeof log !== 'string' || log.length > 40000 || log.length % R.size) return null;
  var S = R.init(seed, mode), n = log.length / R.size; if (!S || dur < n * R.pace) return null;
  for (var i = 0; i < n; i++) if (!R.step(S, log.substr(i * R.size, R.size))) return null;
  return R.end(S, dur);
}
/* 星辰合成：規則（遊戲和雲端共用） */
PK_R.merge = {
  size: 1, pace: 0.05,
  M: { e: [5, 1, 0.5], n: [4, 1, 1], h: [4, 2, 1.6] }, // 棋盤邊長、每次出現幾顆、分數倍率
  init: function (seed, mode) { var m = this.M[mode]; if (!m) return null; var S = { n: m[0], add: m[1], mul: m[2], b: [], sc: 0, r: pkRng(seed), mv: [], nw: [], top: 0 }; for (var i = 0; i < S.n * S.n; i++) S.b.push(0); this.spawn(S); this.spawn(S); return S; },
  spawn: function (S) { var e = []; S.b.forEach(function (x, i) { if (!x) e.push(i); }); if (!e.length) return; var k = e[Math.floor(S.r() * e.length)]; S.nw.push(k); S.b[k] = S.r() < 0.9 ? 1 : 2; S.top = Math.max(S.top, S.b[k]); },
  slide: function (b, m, n) { // 回傳推完的盤面、得分、每個方塊的移動
    var o = [], sc = 0, mv = [], ch = false, i, k; for (i = 0; i < n * n; i++) o.push(0);
    for (i = 0; i < n; i++) {
      var at = -1, last = 0;
      for (k = 0; k < n; k++) {
        var from = m === 'L' ? i * n + k : m === 'R' ? i * n + n - 1 - k : m === 'U' ? k * n + i : (n - 1 - k) * n + i, v = b[from]; if (!v) continue;
        var pos = function (q) { return m === 'L' ? i * n + q : m === 'R' ? i * n + n - 1 - q : m === 'U' ? q * n + i : (n - 1 - q) * n + i; }, to, mg = 0;
        if (last === v) { to = pos(at); o[to] = v + 1; sc += Math.pow(2, v + 1); last = 0; mg = 1; } else { at++; to = pos(at); o[to] = v; last = v; }
        mv.push([from, to, v, mg]); if (from !== to || mg) ch = true;
      }
    }
    return { b: o, sc: sc, mv: mv, ch: ch };
  },
  step: function (S, m) { if ('LRUD'.indexOf(m) < 0) return false; var x = this.slide(S.b, m, S.n); if (!x.ch) return false; S.b = x.b; S.sc += x.sc; S.mv = x.mv; S.top = Math.max.apply(null, S.b); S.nw = []; for (var i = 0; i < S.add; i++) this.spawn(S); return true; },
  stuck: function (S) { var t = this; return !['L', 'R', 'U', 'D'].some(function (m) { return t.slide(S.b, m, S.n).ch; }); },
  end: function (S) { return { score: Math.floor(S.sc * S.mul), win: S.top >= 11 }; }
};
/* 單字翻翻牌：規則（遊戲和雲端共用） */
PK_R.memory = {
  size: 1, pace: 0.2, N: 48, M: { a: [6, 500], b: [8, 800], c: [10, 1200], d: [15, 2200] }, K: 'abcdefghijklmnopqrstuvwxyz0123456789',
  init: function (seed, mode) {
    var m = this.M[mode], r = pkRng(seed), w = [], d = [], i; if (!m) return null;
    for (i = 0; i < this.N; i++) w.push(i); pkShuffle(w, r); w = w.slice(0, m[0]);
    for (i = 0; i < m[0] * 2; i++) d.push(i); pkShuffle(d, r); // d：偶數是圖、奇數是字，÷2 是第幾個單字
    return { w: w, d: d, ok: {}, n: m[0], base: m[1], got: 0, miss: 0, open: -1, last: null };
  },
  step: function (S, c) {
    var i = this.K.indexOf(c); if (i < 0 || i >= S.d.length || S.ok[i] || S.open === i) return false;
    if (S.open < 0) { S.open = i; S.last = null; return true; }
    var a = S.open, hit = (S.d[a] >> 1) === (S.d[i] >> 1); S.open = -1; S.last = [a, i, hit]; if (hit) { S.ok[a] = S.ok[i] = 1; S.got++; } else S.miss++; return true;
  },
  end: function (S, dur) { var w = S.got === S.n; return { win: w, score: w ? Math.max(Math.round(S.base * 0.3), Math.round(S.base - S.miss * S.base * 0.02 - dur * 2)) : 0, stars: !w ? 0 : S.miss <= S.n * 0.8 ? 3 : S.miss <= S.n * 1.6 ? 2 : 1 }; }
};
/* 暗影探測（踩地雷）：規則（遊戲和雲端共用） */
PK_R.mines = {
  size: 2, pace: 0.02, M: { a: [8, 8, 8, 500, 60, 150], b: [10, 10, 15, 1200, 150, 320], c: [10, 14, 28, 2600, 300, 600] }, // 寬、高、數量、分數、三星秒數、二星秒數
  init: function (seed, mode) { var m = this.M[mode]; if (!m) return null; return { w: m[0], h: m[1], k: m[2], m: m, seed: seed, mine: null, num: null, open: {}, n: 0, dead: -1, win: false, last: [] }; },
  nb: function (S, i) { var x = i % S.w, y = (i - x) / S.w, o = [], a, b; for (b = -1; b < 2; b++) for (a = -1; a < 2; a++) if ((a || b) && x + a >= 0 && x + a < S.w && y + b >= 0 && y + b < S.h) o.push((y + b) * S.w + x + a); return o; },
  lay: function (S, f) { // 第一下之後才放：最多試 80 次，找一個不用猜就能解的盤面
    var r = pkRng(S.seed), T = this, N = S.w * S.h, keep = {}; keep[f] = 1; T.nb(S, f).forEach(function (j) { keep[j] = 1; });
    for (var t = 0; t < 80; t++) {
      var c = [], i; for (i = 0; i < N; i++) if (!keep[i]) c.push(i); pkShuffle(c, r); S.mine = {}; c.slice(0, S.k).forEach(function (j) { S.mine[j] = 1; });
      S.num = []; for (i = 0; i < N; i++) S.num.push(T.nb(S, i).filter(function (j) { return S.mine[j]; }).length);
      if (T.solve(S, f)) { S.fair = 1; return; }
    }
  },
  flood: function (S, i, open) { var q = [i], o = []; while (q.length) { var c = q.pop(); if (open[c]) continue; open[c] = 1; o.push(c); if (!S.num[c]) this.nb(S, c).forEach(function (j) { if (!open[j]) q.push(j); }); } return o; },
  solve: function (S, f) { // 只用邏輯能不能解完
    var T = this, open = {}, flag = {}, N = S.w * S.h, go = true, i; T.flood(S, f, open);
    while (go) {
      go = false; var L = [];
      for (i = 0; i < N; i++) if (open[i] && S.num[i]) { var u = [], n = S.num[i]; T.nb(S, i).forEach(function (j) { if (flag[j]) n--; else if (!open[j]) u.push(j); }); if (!u.length) continue;
        if (n === 0) { u.forEach(function (j) { T.flood(S, j, open); }); go = true; } else if (n === u.length) { u.forEach(function (j) { flag[j] = 1; }); go = true; } else L.push([u, n, i]); }
      if (go) continue;
      for (var a = 0; a < L.length && !go; a++) for (var b = 0; b < L.length && !go; b++) { if (a === b || L[a][0].length >= L[b][0].length || Math.abs(L[a][2] - L[b][2]) > S.w * 2 + 2) continue;
        if (!L[a][0].every(function (j) { return L[b][0].indexOf(j) >= 0; })) continue; var d = L[b][0].filter(function (j) { return L[a][0].indexOf(j) < 0; }), k = L[b][1] - L[a][1];
        if (k === 0) { d.forEach(function (j) { T.flood(S, j, open); }); go = true; } else if (k === d.length) { d.forEach(function (j) { flag[j] = 1; }); go = true; } }
    }
    return Object.keys(open).length === N - S.k;
  },
  step: function (S, c) {
    var i = parseInt(c, 36); if (!(i >= 0 && i < S.w * S.h) || S.open[i] || S.dead >= 0 || S.win) return false;
    if (!S.mine) this.lay(S, i); if (S.mine[i]) { S.dead = i; S.last = []; return true; }
    S.last = this.flood(S, i, S.open); S.n += S.last.length; S.win = S.n === S.w * S.h - S.k; return true;
  },
  end: function (S, dur) { var m = S.m, p = S.n / (S.w * S.h - S.k); return { win: S.win, score: S.win ? Math.max(Math.round(m[3] * 0.5), Math.round(m[3] - dur * m[3] / 1200)) : Math.floor(m[3] * 0.2 * p), stars: !S.win ? 0 : dur <= m[4] ? 3 : dur <= m[5] ? 2 : 1 }; }
};
/* 寶箱歸位（推箱子）：規則與關卡（遊戲和雲端共用）
 * L：[最少步數, 地圖]；# 牆　$ 寶箱　. 魔法陣　@ 玩家　* 寶箱在陣上　+ 玩家在陣上。最少步數是用搜尋算出來的，每一關都保證有解。 */
PK_R.sokoban = {
  size: 1, pace: 0.02,
  L: [
    [10,"######/#   .#/#  #@#/#  $ #/#    #/######"],
    [18,"#######/#.#  ##/#   $ #/# $   #/#@  #.#/#######"],
    [26,"#######/#    .#/##$.  #/# @#  #/# $   #/# #   #/#######"],
    [34,"#######/#@ #.##/##$  .#/##    #/# $  ##/#     #/#######"],
    [42,"#######/# ##  #/# $  .#/#    $#/#  ## #/#   .@#/#######"],
    [50,"#######/#. # ##/#$  $ #/#  #. #/#     #/#    @#/#######"],
    [56,"########/#.   $ #/#  $#  #/##$   .#/##  #  #/#@  # .#/########"],
    [64,"########/#+# #  #/#.# #  #/# #  $$#/#    $.#/#      #/########"],
    [74,"########/# .    #/#  $ $##/##$## @#/#.  #  #/# #.   #/########"],
    [85,"########/#   ##@#/# #  $ #/# # # ##/# .$$. #/# .   ##/########"],
    [96,"########/#  .$  #/##  $  #/##.# $ #/#  . ###/#     @#/########"],
    [105,"########/###  . #/##  #  #/#  . $ #/#  $#$ #/###  +##/########"]
  ],
  init: function (seed, mode) {
    var l = this.L[+mode - 1]; if (!l) return null; var g = l[1].split('/'), S = { w: g[0].length, h: g.length, par: l[0], lv: +mode, wall: {}, goal: {}, box: [], p: 0, n: 0, win: false, push: null };
    g.join('').split('').forEach(function (c, i) { if (c === '#') S.wall[i] = 1; if ('.*+'.indexOf(c) >= 0) S.goal[i] = 1; if ('$*'.indexOf(c) >= 0) S.box.push(i); if ('@+'.indexOf(c) >= 0) S.p = i; });
    S.done = this.done; return S;
  },
  done: function () { var S = this; return S.box.every(function (i) { return S.goal[i]; }); },
  step: function (S, m) {
    if (S.win) return false; var d = { L: -1, R: 1, U: -S.w, D: S.w }[m], t = S.p + d, k; if (!d || S.wall[t]) return false; k = S.box.indexOf(t); S.push = null;
    if (k >= 0) { if (S.wall[t + d] || S.box.indexOf(t + d) >= 0) return false; S.box[k] = t + d; S.push = k; }
    S.p = t; S.n++; S.win = S.done(); return true;
  },
  end: function (S) { return { win: S.win, score: S.win ? S.lv * 20 + Math.round(100 * Math.min(1, S.par / S.n)) : 0, stars: !S.win ? 0 : S.n <= S.par * 1.15 ? 3 : S.n <= S.par * 1.6 ? 2 : 1 }; }
};
/* 魔法連連看：規則（遊戲和雲端共用）。一步 4 個字＝兩格的編號（36 進位各 2 字）；「zzzz」＝用一次提示 */
PK_R.link = {
  size: 4, pace: 0.12, M: { a: [6, 6, 9, 300, 45, 90, 0], b: [8, 8, 16, 700, 110, 200, 0], c: [8, 10, 20, 1200, 170, 300, 0], d: [8, 10, 20, 1700, 190, 330, 1] }, HINT: 3, // 寬、高、圖案數、分數、三星秒數、二星秒數、消除後往下掉
  init: function (seed, mode) {
    var m = this.M[mode], i, L = []; if (!m) return null; var S = { w: m[0], h: m[1], m: m, r: pkRng(seed), b: null, n: 0, tot: m[0] * m[1] / 2, hint: 0, mix: 0, win: false, path: null, mv: null };
    for (i = 0; i < S.tot; i++) L.push(i % m[2] + 1, i % m[2] + 1); S.b = pkShuffle(L, S.r); this.alive(S); S.mix = 0; return S;
  },
  /* 最多轉兩次彎的路，可以走棋盤外圍一圈；回傳轉折點 [[x,y]…]，連不起來是 null */
  path: function (S, a, b) {
    if (a === b || !S.b[a] || S.b[a] !== S.b[b]) return null; var w = S.w, h = S.h, ax = a % w, ay = (a - ax) / w, bx = b % w, by = (b - bx) / w, best = null, len = 1e9;
    function free(x, y) { return x === ax && y === ay || x === bx && y === by || x < 0 || y < 0 || x >= w || y >= h || !S.b[y * w + x]; }
    function line(x1, y1, x2, y2) { var dx = x2 > x1 ? 1 : x2 < x1 ? -1 : 0, dy = y2 > y1 ? 1 : y2 < y1 ? -1 : 0; while (true) { if (!free(x1, y1)) return false; if (x1 === x2 && y1 === y2) return true; x1 += dx; y1 += dy; } }
    function put(p, l) { if (l < len) { len = l; best = p; } } var x, y;
    for (x = -1; x <= w; x++) if (line(ax, ay, x, ay) && line(x, ay, x, by) && line(x, by, bx, by)) put([[ax, ay], [x, ay], [x, by], [bx, by]], Math.abs(ax - x) + Math.abs(ay - by) + Math.abs(x - bx));
    for (y = -1; y <= h; y++) if (line(ax, ay, ax, y) && line(ax, y, bx, y) && line(bx, y, bx, by)) put([[ax, ay], [ax, y], [bx, y], [bx, by]], Math.abs(ay - y) + Math.abs(ax - bx) + Math.abs(y - by));
    return best;
  },
  find: function (S) { var P = {}, i, j, k; for (i = 0; i < S.b.length; i++) if (S.b[i]) (P[S.b[i]] = P[S.b[i]] || []).push(i); for (k in P) for (i = 0; i < P[k].length; i++) for (j = i + 1; j < P[k].length; j++) if (this.path(S, P[k][i], P[k][j])) return [P[k][i], P[k][j]]; return null; },
  alive: function (S) { // 沒有能連的就重新洗牌，直到有路
    if (S.n === S.tot) return; for (var t = 0; t < 60 && !this.find(S); t++) { var at = [], v = []; S.b.forEach(function (x, i) { if (x) { at.push(i); v.push(x); } }); pkShuffle(v, S.r); at.forEach(function (i, k) { S.b[i] = v[k]; }); S.mix++; }
    if (!this.find(S)) { var L = [], q = 0; S.b.forEach(function (x) { if (x) L.push(x); }); L.sort(function (a, b) { return a - b; }); for (var i = 0; i < S.b.length; i++) S.b[i] = i < L.length ? L[q++] : 0; } // 極少數情況：把相同的排在一起
  },
  step: function (S, c) {
    if (S.win) return false; if (c === 'zzzz') { if (S.hint >= this.HINT) return false; S.hint++; return true; } var a = parseInt(c.slice(0, 2), 36), b = parseInt(c.slice(2), 36), N = S.b.length; if (!/^[0-9a-z]{4}$/.test(c) || !(a < N && b < N)) return false;
    var p = this.path(S, a, b), x, y, w = S.w; if (!p) return false; S.path = p; S.b[a] = S.b[b] = 0; S.n++; S.mv = null; S.win = S.n === S.tot;
    if (S.m[6]) { S.mv = {}; for (x = 0; x < w; x++) { var to = S.h - 1; for (y = S.h - 1; y >= 0; y--) if (S.b[y * w + x]) { if (to !== y) { S.b[to * w + x] = S.b[y * w + x]; S.b[y * w + x] = 0; S.mv[to * w + x] = to - y; } to--; } } }
    var k = S.mix; this.alive(S); S.mixed = S.mix > k; return true;
  },
  end: function (S, dur) { var m = S.m, p = S.n / S.tot, pen = 1 - S.hint * 0.08; return { win: S.win, score: S.win ? Math.round(Math.max(m[3] * 0.5, m[3] - dur * m[3] / 900) * pen) : Math.floor(m[3] * 0.25 * p * pen), stars: !S.win ? 0 : dur <= m[4] && !S.hint ? 3 : dur <= m[5] ? 2 : 1 }; }
};
/* pk-rules 結束 */

function pkInit() {
  if (SH.pkp) return;
  SH.pkp = '遊樂園玩家'; HEAD.pkp = ['帳號', '角色名稱', '頭像', '遊樂幣', '累計獲得', '日期', '今日獲得', '成績', '場次', '更新時間', '今日秒數'];
  SH.pkl = '遊樂園紀錄'; HEAD.pkl = ['時間', '帳號', '遊戲', '關卡', '分數', '星數', '遊玩秒數', '遊樂幣', '檢查方式', '備註'];
  SH.pkf = '遊樂園外觀'; HEAD.pkf = ['帳號', '擁有', '使用中', '更新時間', '出場角色'];
  SH.pks = '遊樂園設定'; HEAD.pks = ['班級', '設定', '更新者', '更新時間'];
}
function pkWeek() { var d = new Date(Date.now() + 8 * 3600e3); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); } // 台灣時間本週一
function pkDay(v) { return v && typeof v.getTime === 'function' ? asgDay(v.getTime()) : String(v || '').replace(/^'/, ''); } // 試算表可能把日期文字變成日期
function pkRow(name) {
  var v = sheet('pkp').getDataRange().getValues(), i, t = asgDay();
  for (i = 1; i < v.length; i++) if (String(v[i][0]) === name) { var r = v[i], same = pkDay(r[5]) === t; return { row: i + 1, name: name, cn: String(r[1] || ''), ch: String(r[2] || ''), coin: +r[3] || 0, sum: +r[4] || 0, day: t, got: same ? +r[6] || 0 : 0, best: parse(String(r[7] || '')) || {}, ses: parse(String(r[8] || '')) || {}, sec: same ? +r[10] || 0 : 0 }; }
  return { row: 0, name: name, cn: '', ch: '', coin: 0, sum: 0, day: t, got: 0, best: {}, ses: {}, sec: 0 };
}
function pkPut(p) {
  var a = [safe(p.name), safe(p.cn), safe(p.ch), p.coin, p.sum, "'" + p.day, p.got, JSON.stringify(p.best), JSON.stringify(p.ses), new Date(), p.sec], sh = sheet('pkp');
  if (p.row) sh.getRange(p.row, 1, 1, a.length).setValues([a]); else { sh.appendRow(a); p.row = sh.getLastRow(); }
}
function pkSeed() { return Math.floor(Math.random() * 4294967295); }
function pkGame(id) { id = String(id || ''); if (!Object.prototype.hasOwnProperty.call(PK_GAMES, id)) throw new Error('找不到這款遊戲，請重新整理網頁'); return PK_GAMES[id]; }
function pkMine(p, rank) { return { arcadeCoin: p.coin, sec: p.sec, got: p.got, max: PK_DAY, best: p.best, day: p.day, wk: pkWeek(), rank: rank }; }

/* ---------- 老師的開放設定：先看學生的班級，沒有才用全部班級（*）的設定 ---------- */
function pkMul(G, m) { return G.diff ? PK_MUL[m] || 1 : 1; }
function pkClean(o) { o = o || {}; var hm = function (v, d) { return /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(String(v)) ? String(v) : d; }, ls = function (a, re) { return (Array.isArray(a) ? a : []).map(String).filter(function (x) { return re.test(x); }).slice(0, 80); };
  return { on: o.on !== false, days: Array.isArray(o.days) ? o.days.map(Number).filter(function (d, i, a) { return d >= 0 && d <= 6 && d % 1 === 0 && a.indexOf(d) === i; }) : [0, 1, 2, 3, 4, 5, 6], from: hm(o.from, '00:00'), to: hm(o.to, '24:00'), cats: ls(o.cats, /^[a-z]{2,12}$/), off: ls(o.off, /^[a-z]{2,12}$/), mins: Math.max(0, Math.min(600, Math.floor(+o.mins) || 0)), reward: o.reward !== false, mp: o.mp !== false, mpMsg: o.mpMsg !== false, task: Math.max(0, Math.min(5, Math.floor(+o.task) || 0)) }; }
function pkRules() { var m = {}; rows('pks').forEach(function (r) { m[String(r[0])] = r; }); return m; }
function pkRule(u) { if (PERMS[u.role]) return pkClean({}); var m = pkRules(), r = m[String(socClass(u.name) || '')] || m['*']; return pkClean(r && parse(String(r[1]))); }
function pkLock(u, r, p, id) { // 回傳不能玩的原因；空字串＝可以玩。老師和管理員不受限制
  if (PERMS[u.role]) return ''; var d = new Date(Date.now() + 8 * 3600e3), hm = d.toISOString().slice(11, 16), wk = ['日', '一', '二', '三', '四', '五', '六'];
  if (!r.on) return '老師目前關閉了遊樂園'; if (r.days.indexOf(d.getUTCDay()) < 0) return '今天沒有開放，開放日是星期' + (r.days.map(function (x) { return wk[x]; }).join('、') || '（未設定）');
  if (r.from <= r.to ? hm < r.from || hm >= r.to : hm < r.from && hm >= r.to) return '開放時間是 ' + r.from + '～' + r.to;
  if (r.mins && p.sec >= r.mins * 60) return '今天的遊玩時間 ' + r.mins + ' 分鐘已經用完了，明天再來玩';
  if (r.task) { var l = ldRow(u.name, ldDay()), n = l ? l.claimed.filter(function (x) { return LD_ITEMS.indexOf(x) >= 0; }).length : 0; if (n < r.task) return '先完成並領取今天的 ' + r.task + ' 項每日學習任務，就能開始玩（目前 ' + n + ' 項）'; }
  if (id && (r.off.indexOf(id) >= 0 || r.cats.indexOf(pkGame(id).cat) >= 0)) return '老師目前沒有開放這款遊戲'; return '';
}
/** 教師管理：讀取和儲存設定。老師只能改自己負責的班級，全部班級的設定只有超級GM 能改 */
function pkAdminAct(b) {
  pkInit(); var g = gm(b, 'learn'), sc = tScope(g), op = String(b.op || 'get');
  if (op === 'save') return withLock(function () { var c = String(b.cls || '').trim().slice(0, 30); if (!c) throw new Error('請選擇班級'); if (c === '*' ? sc !== null : !inScope(sc, c)) throw new Error('你沒有負責這個班級'); var old = pkRules()[c], v = sheet('pks').getDataRange().getValues(), row = 0, i, nw; for (i = 1; i < v.length; i++) if (String(v[i][0]) === c) row = i + 1;
    if (b.reset) { if (c === '*') throw new Error('全部班級的設定不能刪除'); if (row) sheet('pks').deleteRow(row); gmLog(g, '遊樂園設定', c, '改回全部班級的設定', old ? String(old[1]) : '', ''); return { success: true }; }
    nw = pkClean(b.rule); var a = [safe(c), JSON.stringify(nw), safe(g.name), new Date()]; if (row) sheet('pks').getRange(row, 1, 1, 4).setValues([a]); else sheet('pks').appendRow(a); gmLog(g, '遊樂園設定', c, '修改開放設定', old ? String(old[1]) : '', JSON.stringify(nw)); return { success: true, rule: nw }; });
  var cm = clsOfAll(), C = {}, m = pkRules(), R = {}; Object.keys(cm).forEach(function (n) { if (cm[n] && inScope(sc, cm[n])) C[cm[n]] = 1; }); (sc || []).forEach(function (c) { C[c] = 1; }); Object.keys(m).forEach(function (c) { if (c === '*' || inScope(sc, c)) { R[c] = pkClean(parse(String(m[c][1]))); if (c !== '*') C[c] = 1; } });
  var P = {}; rows('pkp').forEach(function (r) { P[String(r[0])] = r; }); var t = asgDay(), L = stuList(sc, cm).map(function (s) { var r = P[s.name]; if (!r) return null; var B = parse(String(r[7] || '')) || {}, k = Object.keys(B), d = pkDay(r[5]) === t; return { name: s.name, cn: s.cn, cls: s.cls, sec: d ? +r[10] || 0 : 0, got: d ? +r[6] || 0 : 0, coin: +r[3] || 0, n: k.reduce(function (a, x) { return a + (B[x].n || 0); }, 0), s: k.reduce(function (a, x) { return a + (B[x].s || 0); }, 0), at: iso(r[9]) }; }).filter(Boolean);
  return { success: true, all: sc === null, cls: Object.keys(C).sort(), rules: R, def: pkClean({}), list: L };
}

/** 大廳：我的遊樂幣和各遊戲成績 */
function pkInfoAct(b) { pkInit(); var u = auth(b), p = pkRow(u.name), o, r = pkRule(u); if (p.ses.buy) try { p = pkFix(u.name); } catch (e) { } o = pkMine(p, !PERMS[u.role]); o.rule = r; o.staff = !!PERMS[u.role]; o.sk = pkSk(u.name); o.lock = pkLock(u, r, p, ''); o.success = true; return o; }

/** 開始一局：發一次性的場次編號和種子 */
function pkStartAct(b) {
  pkInit(); var u = auth(b); pkGame(b.g);
  return withLock(function () {
    var p = pkRow(u.name), used = Math.floor(+b.used); if (used > 0) p.sec += Math.min(used, 3600); var no = pkLock(u, pkRule(u), p, String(b.g)); if (no) { if (used > 0) pkPut(p); return { success: true, lock: no }; }
    var last = p.ses.last, buy = p.ses.buy, s = { sid: uid(), g: String(b.g), seed: pkSeed(), at: Date.now() };
    p.ses = { sid: s.sid, g: s.g, seed: s.seed, at: s.at, last: last, buy: buy }; pkPut(p); return { success: true, sid: s.sid, seed: s.seed };
  });
}

/** 結算 */
function pkEndAct(b) {
  pkInit(); var u = auth(b), id = String(b.g || ''), G = pkGame(id), sid = String(b.sid || '');
  return withLock(function () {
    var p = pkRow(u.name), s = p.ses, L = s.last;
    if (L && L.sid && L.sid === sid) { var again = JSON.parse(JSON.stringify(L.res)); again.success = true; again.dup = true; again.total = p.coin; if (s.sid && s.g === id) again.next = { sid: s.sid, seed: s.seed }; return again; } // 網路重送
    if (!sid || s.sid !== sid || s.g !== id) throw new Error('這一局已經失效（可能在別的裝置開了新的一局），成績沒有送出');
    var el = (Date.now() - s.at) / 1000, dur = Math.floor(+b.dur), mode = String(b.mode || ''), bad = '', r = null;
    if (el > PK_LIFE / 1000) bad = '這一局放太久，已經過期';
    else if (!(dur >= G.min) || dur > el + 3) bad = '遊玩時間不合理';
    else if (G.modes && G.modes.indexOf(mode) < 0) bad = '關卡不正確';
    else if (G.check === 'replay') { r = pkReplay(id, s.seed, mode, b.log, dur); if (!r) bad = '操作紀錄對不起來'; }
    else { var sc = Math.floor(+b.score); if (!(sc >= 0) || sc > G.cap * pkMul(G, mode) || sc > dur * G.rate * pkMul(G, mode) + 60) bad = '分數不合理'; else r = { score: sc, win: !!b.win }; }
    if (bad) { p.ses = { last: L, buy: s.buy }; pkPut(p); pkLog([new Date(), safe(u.name), id, mode, '', '', isFinite(dur) ? dur : '', 0, G.check, '拒絕：' + bad]); throw new Error(bad + '，成績沒有送出'); }
    var st = r.stars != null ? r.stars : G.stars.filter(function (x) { return r.score >= x; }).length, B = p.best[id] || { b: 0, w: 0, wk: '', s: 0, n: 0, d: '', m: {}, wm: {} }, wk = pkWeek(), old = B.b;
    if (B.wk !== wk) { B.wk = wk; B.w = 0; B.wm = {}; }
    var add = function (M) { if (!G.sum) return 0; M[mode] = Math.max(M[mode] || 0, r.score); return Object.keys(M).reduce(function (t, k) { return t + M[k]; }, 0); };
    if (!B.wm) B.wm = {}; if (!B.m) B.m = {}; if (!B.ms) B.ms = {};
    var all = add(B.m), week = add(B.wm); B.b = Math.max(B.b, G.sum ? all : r.score); B.w = Math.max(B.w, G.sum ? week : r.score); B.s = Math.max(B.s, st); if (G.modes) B.ms[mode] = Math.max(B.ms[mode] || 0, st); B.n++; if (B.b > old) B.at = Date.now(); if (B.w === (G.sum ? week : r.score)) B.wat = Date.now();
    p.sec += dur; var rule = pkRule(u), pay = rule.reward || !!PERMS[u.role], first = pay && st > 0 && B.d !== p.day, coin = pay ? PK_COIN[st] + (first ? PK_FIRST : 0) : 0, cut = Math.max(0, Math.min(coin, PK_DAY - p.got)); if (first) B.d = p.day;
    p.coin += cut; p.sum += cut; p.got += cut; p.best[id] = B; p.cn = String(sheet('user').getRange(u.row, 8).getValue() || p.cn || ''); if (/^[a-z]{2,12}$/.test(String(b.ch || ''))) p.ch = String(b.ch);
    var res = { score: r.score, stars: st, win: !!r.win, coin: cut, first: first && cut > 0, full: cut < coin, best: B.b, nb: B.b > old, total: p.coin, got: p.got, max: PK_DAY, sec: p.sec, off: !pay };
    p.ses = { sid: uid(), g: id, seed: pkSeed(), at: Date.now(), last: { sid: sid, res: res }, buy: s.buy }; pkPut(p);
    pkLog([new Date(), safe(u.name), id, mode, r.score, st, dur, cut, G.check, '']); try { txCache().remove('pk_' + id); } catch (e) { }
    var out = JSON.parse(JSON.stringify(res)); out.success = true; out.rec = B; if (!pkLock(u, rule, p, id)) out.next = { sid: p.ses.sid, seed: p.ses.seed }; return out; // 時間到了就不給下一局
  });
}
function pkLog(a) { var sh = sheet('pkl'); sh.appendRow(a); var n = sh.getLastRow() - 1; if (n > PK_LOG_MAX) sh.deleteRows(2, n - PK_LOG_MAX + 1000); } // 太多時只刪最舊的遊玩紀錄，成績和遊樂幣不受影響

/** 排行榜：只回傳角色名稱、頭像、分數，不回傳帳號 */
function pkRankAct(b) {
  pkInit(); var u = auth(b), id = String(b.g || ''); pkGame(id); var c = txCache(), hit = null, wk = pkWeek(); try { hit = c && parse(c.get('pk_' + id) || ''); } catch (e) { }
  if (!hit || hit.wk !== wk) {
    var staff = {}, A = []; rows('user').forEach(function (r) { if (PERMS[r[4]]) staff[String(r[0])] = 1; });
    rows('pkp').forEach(function (r) { var n = String(r[0]), x = (parse(String(r[7] || '')) || {})[id]; if (!x || staff[n]) return; A.push([n, String(r[1] || '') || '星語學員', String(r[2] || ''), x.b || 0, x.wk === wk ? x.w || 0 : 0, x.at || 0, x.wat || 0]); });
    var top = function (k, t) { return A.filter(function (x) { return x[k] > 0; }).sort(function (x, y) { return y[k] - x[k] || x[t] - y[t]; }).map(function (x) { return [x[0], x[1], x[2], x[k]]; }); };
    hit = { wk: wk, all: top(3, 5), week: top(4, 6) }; try { c.put('pk_' + id, JSON.stringify(hit), 60); } catch (e) { }
  }
  var view = function (L) { var me = 0; L.forEach(function (x, i) { if (x[0] === u.name) me = i + 1; }); return { me: me, sc: me ? L[me - 1][3] : 0, n: L.length, list: L.slice(0, 50).map(function (x, i) { return { r: i + 1, n: x[1], ch: x[2], fr: frOf(x[0]), s: x[3], me: x[0] === u.name }; }) }; };
  return { success: true, all: view(hit.all), week: view(hit.week) };
}

/* ---------- 兌換商店：遊樂幣換稱號、頭像框和聊天貼圖、出場角色（純外觀，沒有能力）。價格和發放都在這裡決定，網頁只負責顯示 ----------
   稱號的名稱、稀有度在主程式的 TT_BASE；GM 在「稱號設定」停用的稱號會自動下架，已經換到的不受影響。
   扣幣和「正在兌換」寫在同一列、同一次，再發稱號；中間斷掉時，下次打開大廳或商店會補發，不會扣了幣卻沒拿到，也不會重複扣。 */
var PK_VER = 6; // 這個檔案的版本，?ver=1 看得到
var PK_SHOP = [['pk_new', 200], ['pk_fruit', 500], ['pk_link', 500], ['pk_push', 500], ['pk_run', 500], ['pk_mine', 1200], ['pk_cat', 1200], ['pk_tower', 1200], ['pk_star', 3000], ['pk_king', 6000]];
var PK_FRAMES = [['fr_sea', 800, '深海星框'], ['fr_leaf', 800, '森語翠框'], ['fr_rose', 800, '玫瑰星框'], ['fr_fire', 2000, '烈焰星框'], ['fr_ice', 2000, '霜雪銀框'], ['fr_night', 5000, '永夜金框'], ['fr_rain', 8000, '虹光星框']]; // 頭像框：代號、價格、名稱（和 js/frames.js 一致）
var PK_STICKS = [['st_bunny', 300, 'Thank you!'], ['st_deer', 300, 'Wait for me!'], ['st_lamp', 300, 'Good night!'], ['st_book', 300, 'Time to study!'], ['st_hero', 600, 'Let\'s go!'], ['st_witch', 600, 'I got it!'], ['st_house', 600, 'Come and visit!'], ['st_castle', 600, 'Dream big!'], ['st_cat', 1200, 'Good job!'], ['st_owl', 1200, 'You can do it!'], ['st_knight', 1200, 'I will help you!'], ['st_dragon', 1200, 'Awesome!'],
  ['st_hop', 1000, 'Good morning!'], ['st_fox', 1000, 'Let\'s play!'], ['st_lamb', 1000, 'I am so sleepy!'], ['st_kitty', 1000, 'Take a break!'], ['st_chick', 1000, 'Hello there!'], ['st_cow', 1000, 'Yummy!'], ['st_pig', 1000, 'I am hungry!'], ['st_sheep', 1000, 'See you!'], ['st_pup', 1000, 'Follow me!'], ['st_snow', 1000, 'It is so cold!'], ['st_fire', 2500, 'Never give up!'], ['st_star', 2500, 'You are a star!'], ['st_rain', 2500, 'I am so happy!'], ['st_dream', 2500, 'Sweet dreams!']]; /* 第二行是動態貼圖 */ // 聊天貼圖：代號、價格、句子（和 js/stickers.js 一致；上架後不要改句子）
var PK_SKINS = [['sk_bunny', 1500, '跳跳兔'], ['sk_lamb', 1500, '綿綿羊'], ['sk_kitty', 1500, '小橘貓'], ['sk_pup', 1500, '綠葉小狗'], ['sk_fox', 3000, '小狐狸'], ['sk_snow', 3000, '冰晶雪狐'], ['sk_owl', 3000, '夜翼梟'], ['sk_wolf', 6000, '迷霧狼'], ['sk_wave', 6000, '水波精靈'], ['sk_golem', 6000, '岩心巨石'],
  ['sk_wrabbit', 2000, '花園小白兔'], ['sk_wgray', 2000, '圍裙小灰兔'], ['sk_wfox', 3000, '郵差狐狸'], ['sk_wcoon', 3000, '浣熊旅行家'], ['sk_wowl', 3000, '斗篷貓頭鷹'], ['sk_wchef', 6000, '刺蝟主廚'], ['sk_wdeer', 6000, '紅斗篷小鹿']]; // 遊戲出場角色：代號、價格、名稱（和 games/list.js 的 PARK_SKINS 一致）
/* 頭像框：「遊樂園外觀」一人一列（貼圖也記在「擁有」）。使用中的框給排行榜、通訊錄、在線名單、公會顯示，整份名單快取 6 小時，有人更換就清掉 */
var PK_FM = null, PK_SM = null, PK_KM = null;
function pkStick0(id) { return PK_STICKS.filter(function (x) { return x[0] === id; })[0] || null; }
/* 這位玩家換到的貼圖代號（通訊錄用），整份名單快取 6 小時，有人兌換就清掉 */
function pkSt(name) {
  if (!PK_SM) { pkInit(); var c = txCache(), h = c && c.get('pk_sm'); PK_SM = h ? parse(h) : null; if (!PK_SM) { PK_SM = {}; rows('pkf').forEach(function (r) { var a = String(r[1] || '').split(',').filter(pkStick0); if (a.length) PK_SM[String(r[0])] = a; }); if (c) try { c.put('pk_sm', JSON.stringify(PK_SM), 21600); } catch (e) { } } }
  return Object.prototype.hasOwnProperty.call(PK_SM, name) ? PK_SM[name] : [];
}
function pkStOk(name, text) { return pkSt(name).some(function (id) { return '【貼圖】' + pkStick0(id)[2] === text; }); } // 密語送出前核對：真的換過這張才能傳
function pkFrame0(id) { return PK_FRAMES.filter(function (x) { return x[0] === id; })[0] || null; }
function pkFRow(name) { var v = sheet('pkf').getDataRange().getValues(); for (var i = 1; i < v.length; i++) if (String(v[i][0]) === name) return { row: i + 1, name: name, own: String(v[i][1] || '').split(',').filter(Boolean), on: String(v[i][2] || ''), sk: String(v[i][4] || '') }; return { row: 0, name: name, own: [], on: '', sk: '' }; }
function pkFPut(f) { var a = [safe(f.name), f.own.join(','), f.on, new Date(), f.sk || ''], sh = sheet('pkf'); if (f.row) sh.getRange(f.row, 1, 1, a.length).setValues([a]); else sh.appendRow(a); PK_FM = PK_SM = PK_KM = null; try { txCache().removeAll(['pk_fm', 'pk_sm', 'pk_km']); } catch (e) { } }
function pkFr(name) {
  if (!PK_FM) { pkInit(); var c = txCache(), h = c && c.get('pk_fm'); PK_FM = h ? parse(h) : null; if (!PK_FM) { PK_FM = {}; rows('pkf').forEach(function (r) { if (r[2]) PK_FM[String(r[0])] = String(r[2]); }); if (c) try { c.put('pk_fm', JSON.stringify(PK_FM), 21600); } catch (e) { } } }
  return Object.prototype.hasOwnProperty.call(PK_FM, name) ? PK_FM[name] : '';
}
function pkSkin0(id) { return PK_SKINS.filter(function (x) { return x[0] === id; })[0] || null; }
function pkSk(name) { // 使用中的出場角色：每次進大廳都會問，所以一樣用快取；讀不到就用原本的角色
  try { if (!PK_KM) { var c = txCache(), h = c && c.get('pk_km'); PK_KM = h ? parse(h) : null; if (!PK_KM) { PK_KM = {}; rows('pkf').forEach(function (r) { if (r[4]) PK_KM[String(r[0])] = String(r[4]); }); if (c) try { c.put('pk_km', JSON.stringify(PK_KM), 21600); } catch (e) { } } } } catch (e) { PK_KM = null; return ''; }
  return Object.prototype.hasOwnProperty.call(PK_KM, name) ? PK_KM[name] : '';
}
function pkSkinAct(b) { // 換上／換回原本的角色：只能用自己換到的
  pkInit(); var u = auth(b), id = String(b.id || ''); return withLock(function () { var f = pkFRow(u.name); if (id && (f.own.indexOf(id) < 0 || !pkSkin0(id))) throw new Error('你還沒有這個角色'); if (f.sk !== id) { f.sk = id; pkFPut(f); } return { success: true, sk: id }; });
}
function pkFrameAct(b) { // 使用／取下頭像框：只能用自己換到的
  pkInit(); var u = auth(b), id = String(b.id || ''); return withLock(function () { var f = pkFRow(u.name); if (id && (f.own.indexOf(id) < 0 || !pkFrame0(id))) throw new Error('你還沒有這個頭像框'); if (f.on !== id) { f.on = id; pkFPut(f); } return { success: true, fr: id }; });
}
function pkOwn(name) { return ttRowsOf(name).filter(function (r) { return r.st === '有效' || r.st === '預約'; }).map(function (r) { return r.id; }); }
function pkSale(defs) { return PK_SHOP.filter(function (x) { var d = defs[x[0]]; return d && d.on !== false && !d.hidden; }); }
function pkGrant(p, defs) { // 要在鎖裡面呼叫：把已經扣款、還沒發完的稱號發出去
  var y = p.ses.buy; if (!y) return; var fr = pkFrame0(y.id) || pkStick0(y.id) || pkSkin0(y.id), d = null; if (!fr) { defs = defs || ttDefs(); d = defs[y.id]; }
  if (!fr && (!d || d.on === false)) { p.coin += +y.cost || 0; delete p.ses.buy; pkPut(p); return; } // 剛好被 GM 停用：退回遊樂幣
  if (fr) { var f = pkFRow(p.name); if (f.own.indexOf(y.id) < 0) { f.own.push(y.id); pkFPut(f); } } else ttGive(p.name, y.id, '遊樂園商店', { defs: defs, why: '用 ' + y.cost + ' 遊樂幣兌換' });
  if (!rows('tx').some(function (r) { return String(r[8]) === y.tx && String(r[1]) === p.name; })) txAdd(p.name, 'park', fr ? (pkFrame0(y.id) ? '頭像框：' : pkSkin0(y.id) ? '出場角色：' : '聊天貼圖：') + fr[2] : '稱號：' + d.name, 1, y.cost, '遊樂幣', '', y.tx, { id: y.id });
  delete p.ses.buy; pkPut(p);
}
function pkFix(name) { return withLock(function () { var p = pkRow(name); pkGrant(p); return p; }); }
function pkShopAct(b) {
  pkInit(); var u = auth(b), p = pkRow(u.name); if (p.ses.buy) p = pkFix(u.name); var own = pkOwn(u.name), e = ttEq(u.name), f = pkFRow(u.name);
  return { success: true, coin: p.coin, eq: e ? e.id : '', list: pkSale(ttDefs()).map(function (x) { return { id: x[0], cost: x[1], own: own.indexOf(x[0]) >= 0 }; }),
    fr: f.on, frames: PK_FRAMES.map(function (x) { return { id: x[0], cost: x[1], own: f.own.indexOf(x[0]) >= 0 }; }),
    sk: f.sk, skins: PK_SKINS.map(function (x) { return { id: x[0], cost: x[1], own: f.own.indexOf(x[0]) >= 0 }; }),
    sticks: PK_STICKS.map(function (x) { return { id: x[0], cost: x[1], own: f.own.indexOf(x[0]) >= 0 }; }) };
}
function pkBuyAct(b) {
  pkInit(); var u = auth(b), id = String(b.id || ''), tx = String(b.txid || ''); if (!/^[\w-]{8,40}$/.test(tx)) throw new Error('兌換編號不正確，請重新整理網頁');
  return withLock(function () {
    var defs = ttDefs(), p = pkRow(u.name); pkGrant(p, defs); var it = pkFrame0(id) || pkStick0(id) || pkSkin0(id) || pkSale(defs).filter(function (x) { return x[0] === id; })[0];
    if (pkOwn(u.name).concat(pkFRow(u.name).own).indexOf(id) >= 0) return { success: true, id: id, coin: p.coin, had: true }; // 重送，或別台裝置已經換過：不再扣
    if (!it) throw new Error('這個項目目前沒有開放兌換'); if (Math.floor(+b.cost) !== it[1]) throw new Error('價格已經更新，請重新打開商店');
    if (p.coin < it[1]) throw new Error('遊樂幣不夠，還差 ' + (it[1] - p.coin));
    p.coin -= it[1]; p.ses.buy = { id: id, cost: it[1], tx: tx }; pkPut(p); pkGrant(p, defs); return { success: true, id: id, coin: p.coin, cost: it[1] };
  });
}

/** 檢查：在 Apps Script 選這個函式按「執行」，看執行紀錄。會建立四個分頁，不會發獎或改成績 */
function 遊樂園檢查() {
  pkInit(); sheet('pkp'); sheet('pkl'); sheet('pks'); sheet('pkf').getRange(1, 1, 1, HEAD.pkf.length).setValues([HEAD.pkf]); var bad = [], ids = Object.keys(PK_GAMES);
  ids.forEach(function (id) { var g = PK_GAMES[id]; if (g.check !== 'replay') return; (g.modes || ['']).forEach(function (m) { if (!PK_R[id] || !PK_R[id].init(12345, m)) bad.push(id + ' ' + m); }); });
  var df = ttDefs(); PK_SHOP.forEach(function (x) { if (!df[x[0]]) bad.push('主程式還沒有商店稱號 ' + x[0]); });
  Logger.log(bad.length ? '❌ 規則有問題：' + bad.join('、') : '✅ 遊樂園已安裝，共 ' + ids.length + ' 款遊戲。接著請重新部署成新版本'); return bad.length === 0;
}

/* ---------- 登記動作 ---------- */
(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { ACTIONS.pkInfo = function (b) { return pkInfoAct(b); }; ACTIONS.pkStart = function (b) { return pkStartAct(b); }; ACTIONS.pkEnd = function (b) { return pkEndAct(b); }; ACTIONS.pkAdmin = function (b) { return pkAdminAct(b); }; ACTIONS.pkShop = function (b) { return pkShopAct(b); }; ACTIONS.pkSkin = function (b) { return pkSkinAct(b); }; ACTIONS.pkFrame = function (b) { return pkFrameAct(b); }; ACTIONS.pkBuy = function (b) { return pkBuyAct(b); }; ACTIONS.pkRank = function (b) { return pkRankAct(b); }; } } catch (e) { } })();
