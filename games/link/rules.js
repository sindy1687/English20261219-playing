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
