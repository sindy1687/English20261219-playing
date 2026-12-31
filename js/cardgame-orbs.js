/* ===== 星辰守護戰：盤面機關（第 1 階段：冰凍、鎖鏈、防卡死、機關練習場） =====
   要在 js/cardgame.js 之前載入；由 cardgame.js 把共用工具（K）交進來後才開始執行。改了內容要把 index.html、gm.html 和 cardgame.js 裡的 ?v= 一起加 1。

   關卡有設定 opt.mech 才會啟動；沒有設定的舊關卡，這裡的函式都不做事，照原本的流程打。
   opt.mech = {
     start: [{ t: 'ice', n: 4, hp: [1, 2] }],            // 開場放的障礙：種類、數量、耐久範圍（1～3）；on: 'ice' 表示疊在已經有冰的格子上
     add:   [{ t: 'ice', n: 2, hp: [1, 1], every: 3 }],  // 每 every 回合再放
     max:   { ice: 8, lock: 6, all: 12 }                 // 盤面上同時存在的上限（格數）
   }

   三份資料分開記，互不覆蓋：
   - BT.board[i]：珠子原本的屬性。障礙不會改它。
   - BT.obs[i]  ：格子上的障礙，例如 { lock: { hp: 2, max: 2 }, ice: { hp: 1, max: 1 } }。每種各有自己的耐久；有障礙的格子固定不動。
   - BT.orbs[i] ：跟著珠子移動的資料 { id, sp 特殊珠種類 }（特殊珠第 2 階段開始使用）。 */
window.CG_ORBS = function (K) {
'use strict';
var $ = K.$, Sfx = K.Sfx, ORBS = K.ORBS, esc = K.esc, bSpd = K.bSpd, modal = K.modal, activeTeam = K.activeTeam, teamStats = K.teamStats, A = K.A;
var W = 6, H = 5, N = 30, MAX_HP = 3;
// 由外到內：一次破解只打最外面那一種，外層沒了才輪到內層
var KINDS = [{ k: 'lock', n: '鎖鏈' }, { k: 'ice', n: '冰凍' }];
var NAME = {}; KINDS.forEach(function (x) { NAME[x.k] = x.n; });

function on() { return !!(K.BT && K.BT.obs); }
function at(i) { return on() ? K.BT.obs[i] || null : null; }
function fixed(i) { return !!at(i); } // 有障礙的格子：不能拖、不能消、不會掉落
function near(i) { var r = []; if (i >= W) r.push(i - W); if (i < N - W) r.push(i + W); if (i % W) r.push(i - 1); if (i % W < W - 1) r.push(i + 1); return r; }
function outer(o) { for (var j = 0; j < KINDS.length; j++) if (o && o[KINDS[j].k]) return KINDS[j].k; return ''; }
function rndInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function count(t) { var n = 0, o = K.BT.obs; Object.keys(o).forEach(function (i) { if (t === 'all' || o[i][t]) n++; }); return n; }

/* ---------- 珠子資料 ---------- */
function newOrb() { return { id: ++K.BT.orbId, sp: '' }; }
function swap(a, b) { if (!on()) return; var o = K.BT.orbs, t = o[a]; o[a] = o[b]; o[b] = t; }
function move(from, to) { if (!on() || from === to) return; K.BT.orbs[to] = K.BT.orbs[from]; K.BT.orbs[from] = null; }
function clear(i) { if (on()) K.BT.orbs[i] = null; }
function refill() { if (!on()) return; for (var i = 0; i < N; i++) if (!K.BT.orbs[i]) K.BT.orbs[i] = newOrb(); }
function info(i) { // 一格的完整狀態
  if (!on()) return null;
  var o = at(i), k = outer(o), m = K.BT.orbs[i] || {};
  return { id: m.id, element: K.BT.board[i], specialType: m.sp || '', status: k, statusHp: k ? o[k].hp : 0, countdown: k && o[k].cd || 0, sealGroupId: k && o[k].gid || '', all: JSON.parse(JSON.stringify(o || {})) };
}

/* ---------- 放置與破解 ---------- */
function put(i, t, hp) { var o = K.BT.obs[i] = K.BT.obs[i] || {}; hp = Math.max(1, Math.min(MAX_HP, hp)); o[t] = { hp: hp, max: hp }; }
function drop(i, t) { var o = K.BT.obs[i]; if (!o) return; delete o[t]; if (!outer(o)) delete K.BT.obs[i]; }
function spawn(rule) { // 依規則放障礙；放了會讓盤面無解的格子就換一格，回傳實際放的位置
  var B = K.BT, mx = B.opt.mech.max || {}, out = [], lim = Math.min(rule.n, (mx[rule.t] == null ? N : mx[rule.t]) - count(rule.t));
  var pool = []; for (var i = 0; i < N; i++) if (B.board[i] && !B.hazards[i] && (rule.on ? at(i) && at(i)[rule.on] && !at(i)[rule.t] : !at(i))) pool.push(i);
  while (out.length < lim && pool.length) {
    var c = pool.splice(rndInt(0, pool.length - 1), 1)[0];
    if (!rule.on && mx.all != null && count('all') >= mx.all) break;
    var hp = rule.hp || [1, 1]; put(c, rule.t, rndInt(hp[0], hp[1]));
    if (rule.on || path()) out.push(c); else drop(c, rule.t);
  }
  if (out.length) { fx(out, rule.t, 'make'); Sfx.play(rule.t + '-make'); }
  return out;
}
function crack(cells) { // 一批消除：上下左右相鄰的障礙各扣 1 層（同一批對同一格只扣一次，而且只扣最外層）
  if (!on()) return { hit: [], broke: [] };
  var seen = {}, hit = [], broke = [], by = {};
  cells.forEach(function (c) { near(+c).forEach(function (i) {
    if (seen[i] || !at(i)) return; seen[i] = 1;
    var k = outer(at(i)); at(i)[k].hp--; hit.push(i);
    var gone = at(i)[k].hp <= 0; if (gone) { drop(i, k); broke.push(i); }
    var g = k + (gone ? '-break' : '-hit'); (by[g] = by[g] || []).push(i);
  }); });
  Object.keys(by).forEach(function (g) { var p = g.split('-'); fx(by[g], p[0], p[1]); Sfx.play(g); });
  return { hit: hit, broke: broke };
}
function gain(cells) { var s = {}; if (on()) Object.keys(cells).forEach(function (c) { near(+c).forEach(function (i) { if (at(i)) s[i] = 1; }); }); return Object.keys(s).length; } // 自動戰鬥估算：這樣消會破解幾格
function cleanse() { if (!on()) return; var c = Object.keys(K.BT.obs).map(Number); K.BT.obs = {}; if (c.length) { fx(c, 'ice', 'break'); Sfx.play('ice-break'); } }

/* ---------- 防卡死 ----------
   找一條「拖一顆珠子就能消除」的路線（最多 7 步）；找不到就重整可以動的珠子，還不行才解開最少的障礙。
   只整理盤面，不扣回合、生命、金幣，也不會判輸。 */
function lineAt(b, i) {
  var v = b[i]; if (!v || fixed(i) || K.BT.hazards[i] === 'lock' || K.BT.foe.web && v === 'wood') return false;
  var run = function (d, max) { var n = 0; for (var j = i + d; n < max && b[j] === v && !fixed(j) && K.BT.hazards[j] !== 'lock'; j += d) n++; return n; };
  return run(-1, i % W) + run(1, W - 1 - i % W) >= 2 || run(-W, Math.floor(i / W)) + run(W, H - 1 - Math.floor(i / W)) >= 2;
}
function path(max) {
  var b = K.BT.board.slice(), steps, canMove = K.canMoveOrb;
  function go(i, from, left) {
    var a = near(i);
    for (var q = 0; q < a.length; q++) {
      var j = a[q]; if (j === from || !canMove(j)) continue;
      var t = b[i]; b[i] = b[j]; b[j] = t; steps.push([i, j]);
      if (lineAt(b, i) || lineAt(b, j) || left > 1 && go(j, i, left - 1)) return true;
      steps.pop(); t = b[i]; b[i] = b[j]; b[j] = t;
    }
    return false;
  }
  for (var d = 1; d <= (max || 7); d++) for (var i = 0; i < N; i++) { if (!canMove(i)) continue; steps = []; if (go(i, -1, d)) return steps; }
  return null;
}
function anyLine(b) { for (var i = 0; i < N; i++) if (lineAt(b, i)) return true; return false; }
function shuffle() {
  var B = K.BT, free = [], b0 = B.board.slice(), o0 = B.orbs.slice();
  for (var i = 0; i < N; i++) if (K.canMoveOrb(i) && ORBS.indexOf(B.board[i]) >= 0) free.push(i);
  for (var t = 0; t < 60; t++) {
    var src = free.slice(); for (var k = src.length - 1; k > 0; k--) { var r = rndInt(0, k), x = src[k]; src[k] = src[r]; src[r] = x; }
    free.forEach(function (c, n) { B.board[c] = b0[src[n]]; B.orbs[c] = o0[src[n]]; });
    if (!anyLine(B.board) && path(3)) return true; // 不送免費消除，但很快就能消
  }
  B.board = b0; B.orbs = o0; return false;
}
function thick(i) { var o = at(i), h = 0; Object.keys(o).forEach(function (k) { h += o[k].hp; }); return h; }
function opens(i) { // 解開這一格之後，和它相通的可動區裡最多有幾顆同色的珠
  var seen = {}, st = [i], by = {}, best = 0; seen[i] = 1;
  while (st.length) { var c = st.pop(), v = K.BT.board[c]; by[v] = (by[v] || 0) + 1; if (by[v] > best) best = by[v]; near(c).forEach(function (j) { if (!seen[j] && K.canMoveOrb(j)) { seen[j] = 1; st.push(j); } }); }
  return best + Object.keys(seen).length / 100;
}
function ensure() { // 回傳提示文字；盤面本來就能消則回傳空字串
  if (!on() || K.BT.settled || path()) return '';
  if (shuffle()) { Sfx.play('reshuffle'); return '盤面沒有可以消的珠子，已自動重新排列（不扣回合）'; }
  for (var n = 0; n < N && count('all'); n++) {
    var L = Object.keys(K.BT.obs).map(Number).map(function (i) { return [i, thick(i), opens(i)]; }), kind, done = false;
    L.sort(function (a, b) { return b[2] - a[2] || a[1] - b[1] || a[0] - b[0]; }); // 解開後能湊到最多同色珠的優先，其次最薄的
    for (var q = 0; q < L.length && !done; q++) { // 只解這一格就夠了嗎？
      if (L[q][2] < 3) break;
      var c = L[q][0], keep = at(c); kind = outer(keep); delete K.BT.obs[c];
      if (path() || shuffle()) { fx([c], kind, 'break'); done = true; } else K.BT.obs[c] = keep;
    }
    if (done) { Sfx.play('reshuffle'); return '盤面無法消除，已解開 ' + (n + 1) + ' 格障礙（不扣回合）'; }
    kind = outer(at(L[0][0])); delete K.BT.obs[L[0][0]]; fx([L[0][0]], kind, 'break'); // 還不夠：先解最有幫助的一格再繼續找
  }
  return '';
}

/* ---------- 戰鬥流程的接點 ---------- */
function enter(wave) { // 進入每一波：第一波建立資料並放開場機關；之後的波次保留還沒破的障礙
  var B = K.BT; if (!B.opt.mech) return;
  if (wave === 0) { ['cells', 'break'].forEach(function (n) { new Image().src = 'assets/battle/ob-' + n + '.webp'; }); // 先載入圖片，障礙出現時才不會慢一拍
    B.obs = {}; B.orbId = 0; B.orbs = B.board.map(newOrb); (B.opt.mech.start || []).forEach(spawn); }
  ensure();
}
function turnEnd() { // 敵人行動之後、玩家可以操作之前
  if (!on()) return '';
  var B = K.BT, msg = [];
  (B.opt.mech.add || []).forEach(function (r) { if (B.turn % (r.every || 1) === 0) { var c = spawn(r); if (c.length) msg.push('新的' + NAME[r.t] + ' ×' + c.length); } });
  var e = ensure(); if (e) msg.push(e);
  K.drawBoard(); return msg.join('・');
}

/* ---------- 畫面：障礙是蓋在珠子上的透明圖層 ---------- */
function layer(i) {
  var o = at(i); if (!o) return '';
  return KINDS.slice().reverse().filter(function (x) { return o[x.k]; }).map(function (x) {
    return '<i class="ob ob-' + x.k + ' h' + o[x.k].hp + '" role="img" aria-label="' + x.n + '，還要破解 ' + o[x.k].hp + ' 次"><b>' + o[x.k].hp + '</b></i>';
  }).join('');
}
function fx(cells, kind, what) {
  if (what === 'break') cells.forEach(function (i) { var o = document.querySelector('#cgBoard .cg-orb[data-i="' + i + '"] .ob-' + kind); if (o) o.remove(); }); // 先拿掉圖層，再播碎裂動畫
  var bd = $('cgBoard'), calm = Sfx.get('calm') || bSpd() === 0; if (!bd || calm) return;
  setTimeout(function () { // 等盤面重畫之後再疊上去
    var r = bd.getBoundingClientRect(); if (!r.width || !bd.isConnected) return;
    cells.forEach(function (i) {
      var f = document.createElement('div'); f.className = 'ob-fx ' + kind + ' ' + what;
      f.style.cssText = 'left:' + (r.left + r.width * (i % W + .5) / W) + 'px;top:' + (r.top + r.height * (Math.floor(i / W) + .5) / H) + 'px;--s:' + r.height / H + 'px';
      if (what !== 'make') f.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i>';
      document.body.appendChild(f); setTimeout(function () { f.remove(); }, 650);
    });
  }, 0);
}

/* ---------- 機關練習場：沒有獎勵、不計任何紀錄；敵人強度跟著自己的隊伍 ---------- */
var DRILLS = [
  { n: '冰凍入門', d: '冰凍 1 層', tip: '結冰的珠子不能拖，也不能消。消掉它上下左右旁邊的珠子，冰就會少一層。', mech: { start: [{ t: 'ice', n: 5, hp: [1, 1] }], add: [{ t: 'ice', n: 1, hp: [1, 1], every: 3 }], max: { ice: 6 } } },
  { n: '厚冰挑戰', d: '冰凍 1～3 層', tip: '冰上的數字是還要破解幾次。一次連鎖可以破很多層！', mech: { start: [{ t: 'ice', n: 6, hp: [1, 3] }], add: [{ t: 'ice', n: 2, hp: [1, 3], every: 3 }], max: { ice: 9 } } },
  { n: '鎖鏈入門', d: '鎖鏈 1～2 層', tip: '被鎖住的珠子會固定在原位。一樣消旁邊的珠子來打斷鎖鏈。', mech: { start: [{ t: 'lock', n: 5, hp: [1, 2] }], add: [{ t: 'lock', n: 1, hp: [1, 2], every: 3 }], max: { lock: 7 } } },
  { n: '冰鎖雙重', d: '冰凍＋鎖鏈，可以疊在同一格', tip: '同一格有鎖又有冰時，要先打斷外面的鎖，再破裡面的冰。', mech: { start: [{ t: 'ice', n: 5, hp: [1, 2] }, { t: 'lock', n: 3, hp: [1, 3] }, { t: 'lock', n: 2, hp: [1, 2], on: 'ice' }], add: [{ t: 'ice', n: 2, hp: [1, 2], every: 2 }, { t: 'lock', n: 1, hp: [1, 2], every: 3 }], max: { ice: 9, lock: 7, all: 13 } } }
];
function drillOpt(i) {
  var d = DRILLS[i], t = activeTeam(), s = teamStats(t), hp = Math.max(500, Math.round(s.atk * 4)), atk = Math.max(1, Math.round(s.hp * .05));
  var foe = function (n, el) { return [n, 0, [], 1, 'mob', { hp: hp, atk: atk, el: el }]; };
  return { name: '機關練習場・' + d.n, el: 'wood', lv: 1, diff: 1, practice: true, drill: true, mech: d.mech, tip: d.tip, guide: ['消掉旁邊的珠子', '一次消除少 1 層', '數字歸零就解開'],
    waves: [[foe('森林狼', 'wood'), foe('水晶蛙', 'water')], [foe('樹精', 'wood'), foe('森林狼', 'fire'), foe('水晶蛙', 'water')]] };
}
function drillMenu() {
  if (!activeTeam()) { A.toast('請先到「隊伍編成」安排隊伍'); return; }
  var m = modal('<div class="ob-drill"><h3>機關練習場</h3><p>先在這裡熟悉盤面機關。沒有獎勵，也不會計入任何紀錄；敵人強度會配合你的隊伍。</p>' + DRILLS.map(function (d, i) {
    return '<button type="button" data-i="' + i + '"><b>' + esc(d.n) + '</b><small>' + esc(d.d) + '</small></button>';
  }).join('') + '<button type="button" class="x">關閉</button></div>');
  m.addEventListener('click', function (e) { var b = e.target.closest('.ob-drill button'); if (!b) return; m.remove(); if (b.dataset.i) K.startBattle(drillOpt(+b.dataset.i)); });
}
return { on: on, at: at, fixed: fixed, info: info, swap: swap, move: move, clear: clear, refill: refill, put: put, spawn: spawn, crack: crack, gain: gain, cleanse: cleanse, path: path, shuffle: shuffle, ensure: ensure, enter: enter, turnEnd: turnEnd, layer: layer, drillMenu: drillMenu, drillOpt: drillOpt, DRILLS: DRILLS };
};
