/* ===== 星辰守護戰：盤面機關（冰凍、鎖鏈、區域封印、特殊爆炸珠、怪物干擾技能、魔王護盾與多階段、角色解封技能、防卡死、機關練習場） =====
   要在 js/cardgame.js 之前載入；由 cardgame.js 把共用工具（K）交進來後才開始執行。改了內容要把 index.html、gm.html 和 cardgame.js 裡的 ?v= 一起加 1。

   關卡有設定 opt.mech 才會啟動；沒有設定的舊關卡，這裡的函式都不做事，照原本的流程打。
   opt.mech = {
     start: [{ t: 'ice', n: 4, hp: [1, 2] }],            // 開場放的障礙：種類、數量、耐久範圍（1～3）；on: 'ice' 表示疊在已經有冰的格子上
     add:   [{ t: 'ice', n: 2, hp: [1, 1], every: 3 }],  // 每 every 回合再放
     max:   { ice: 8, lock: 6, seal: 9, all: 12, orbs: 6 }, // 盤面上同時存在的上限（格數；orbs 是特殊珠顆數）
     orbs:  [{ sp: 'bomb', n: 2 }],                      // 開場就有的特殊珠
     bombs: true                                         // 特殊消珠形狀會生成特殊珠
   }
   區域封印：{ t: 'seal', shape: '3x3', n: 1, hp: [1, 2] }，n 是區域數；形狀 1、row、col、cross、2x2、3x3。同一區共用 gid，但每一格各自記耐久。

   vine: { every: 2, n: 1 }：藤蔓每 every 回合向相鄰的空格擴散 n 格，總數不超過 max.vine。
   怪物技能：wave 的第六欄加 bsk，例如 bsk: [{ k: 'ice', cd: 3, first: 1, p: 1, n: 2, hp: [1, 2], max: 6 }]。
     k 技能種類（見 SKILLS）、cd 冷卻回合、first 第一次幾回合後放、p 成功機率、n 格數、hp 耐久範圍、max 盤面上這種機關的上限。每隻怪物、每個技能各自倒數。

   三份資料分開記，互不覆蓋：
   - BT.board[i]：珠子原本的屬性。障礙不會改它。
   - BT.obs[i]  ：格子上的障礙，例如 { lock: { hp: 2, max: 2 }, ice: { hp: 1, max: 1 } }。每種各有自己的耐久；有障礙的格子固定不動。
   - BT.orbs[i] ：跟著珠子移動的資料 { id, sp 特殊珠種類, poison 毒, curse 詛咒, fog 黑暗 }；毒、詛咒、黑暗都可以照常拖和消。特殊珠保留原本的屬性，照樣可以連線。 */
window.CG_ORBS = function (K) {
'use strict';
var $ = K.$, Sfx = K.Sfx, ORBS = K.ORBS, esc = K.esc, bSpd = K.bSpd, modal = K.modal, activeTeam = K.activeTeam, teamStats = K.teamStats, A = K.A;
var W = 6, H = 5, N = 30, MAX_HP = 3;
// 由外到內：一次破解只打最外面那一種，外層沒了才輪到內層
var KINDS = [{ k: 'seal', n: '封印' }, { k: 'vine', n: '藤蔓' }, { k: 'stone', n: '石化' }, { k: 'lock', n: '鎖鏈' }, { k: 'ice', n: '冰凍' }];
var NAME = {}; KINDS.forEach(function (x) { NAME[x.k] = x.n; });

// 封印形狀：每一格相對左上角的 [欄, 列]
var SHAPES = { 1: [[0, 0]], row: [[0, 0], [1, 0], [2, 0]], col: [[0, 0], [0, 1], [0, 2]], cross: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], '2x2': [[0, 0], [1, 0], [0, 1], [1, 1]], '3x3': [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]] };
/* 特殊珠：n 名稱、from 生成條件、hit 每次爆炸扣幾層障礙、cells 爆炸範圍（不含自己）。爆炸只清珠子和破障礙，不增加傷害、不加 Combo。 */
var SPS = {
  bomb:    { n: '炸彈', from: 'L 形或 T 形', hit: 1, cells: function (i) { return box(i, 1); } },
  row:     { n: '橫向爆破珠', from: '橫排 4 顆', hit: 1, cells: function (i) { return lineOf(i, true); } },
  col:     { n: '縱向爆破珠', from: '直排 4 顆', hit: 1, cells: function (i) { return lineOf(i, false); } },
  cross:   { n: '十字炸彈', from: '十字形', hit: 1, cells: function (i) { return lineOf(i, true).concat(lineOf(i, false)); } },
  star:    { n: '星辰大型炸彈', from: '7 顆以上或九宮格', hit: 2, cells: function (i) { return box(i, 2); } },
  rainbow: { n: '彩虹符文', from: '一直線 5 顆以上', hit: 1, cells: function (i) { var v = K.BT.board[i], r = []; for (var j = 0; j < N; j++) if (j !== i && K.BT.board[j] === v) r.push(j); return r; } } // 全盤同屬性
};
function box(i, d) { var r = [], c = i % W, y = Math.floor(i / W); for (var a = -d; a <= d; a++) for (var b = -d; b <= d; b++) if ((a || b) && c + b >= 0 && c + b < W && y + a >= 0 && y + a < H) r.push((y + a) * W + c + b); return r; }
function lineOf(i, hz) { var r = [], n = hz ? W : H; for (var k = 0; k < n; k++) { var j = hz ? Math.floor(i / W) * W + k : k * W + i % W; if (j !== i) r.push(j); } return r; }

function on() { return !!(K.BT && K.BT.obs); }
function at(i) { return on() ? K.BT.obs[i] || null : null; }
function fixed(i) { return !!at(i); } // 有障礙的格子：不能拖、不能消、不會掉落
function near(i) { var r = []; if (i >= W) r.push(i - W); if (i < N - W) r.push(i + W); if (i % W) r.push(i - 1); if (i % W < W - 1) r.push(i + 1); return r; }
function outer(o) { for (var j = 0; j < KINDS.length; j++) if (o && o[KINDS[j].k]) return KINDS[j].k; return ''; }
function rndInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function count(t) { var n = 0, o = K.BT.obs; Object.keys(o).forEach(function (i) { if (t === 'all' || o[i][t]) n++; }); return n; }

/* ---------- 珠子資料 ---------- */
function newOrb() { return { id: ++K.BT.orbId, sp: '' }; }
function swap(a, b) { if (!on()) return; var o = K.BT.orbs, t = o[a]; o[a] = o[b]; o[b] = t; K.BT.lastOrb = b; } // lastOrb：玩家拖著的那顆最後停的位置，特殊珠優先生成在這裡
function move(from, to) { if (!on() || from === to) return; K.BT.orbs[to] = K.BT.orbs[from]; K.BT.orbs[from] = null; }
function eat(i) { var o = K.BT.orbs[i]; if (o && o.poison) { K.BT.obPoison.push(o.poison); delete o.poison; } } // 毒珠被消掉：記一次，回合結算時才扣血
function clear(i) { if (on()) { eat(i); K.BT.orbs[i] = null; } }
function refill() { if (!on()) return; for (var i = 0; i < N; i++) if (!K.BT.orbs[i]) K.BT.orbs[i] = newOrb(); }
function info(i) { // 一格的完整狀態
  if (!on()) return null;
  var o = at(i), k = outer(o), m = K.BT.orbs[i] || {};
  return { id: m.id, element: K.BT.board[i], specialType: m.sp || '', status: k, statusHp: k ? o[k].hp : 0, countdown: m.curse ? m.curse.cd : m.fog || 0, sealGroupId: k && o[k].gid || '', all: JSON.parse(JSON.stringify(o || {})), poison: m.poison || null, curse: m.curse || null, fog: m.fog || 0 };
}

/* ---------- 放置與破解 ---------- */
function put(i, t, hp) { var o = K.BT.obs[i] = K.BT.obs[i] || {}; hp = Math.max(1, Math.min(MAX_HP, hp)); o[t] = { hp: hp, max: hp }; }
function putArea(cells, shape, hp) { var g = 's' + (++K.BT.sealId); cells.forEach(function (i) { put(i, 'seal', rndInt(hp[0], hp[1])); K.BT.obs[i].seal.gid = g; K.BT.obs[i].seal.shape = shape; }); return g; }
function drop(i, t) { var o = K.BT.obs[i]; if (!o) return; delete o[t]; if (!outer(o)) delete K.BT.obs[i]; }
function spawnArea(rule) { // 整區一起放；放不下、超過上限或會讓盤面無解就換位置
  var B = K.BT, mx = B.opt.mech.max || {}, sh = SHAPES[rule.shape] || SHAPES[1], w = 0, h = 0, pool = [], out = [], made = 0;
  sh.forEach(function (p) { w = Math.max(w, p[0]); h = Math.max(h, p[1]); });
  for (var y = 0; y < H - h; y++) for (var x = 0; x < W - w; x++) pool.push(y * W + x);
  while (made < (rule.n || 1) && pool.length) {
    var o = pool.splice(rndInt(0, pool.length - 1), 1)[0], cells = sh.map(function (p) { return o + p[1] * W + p[0]; });
    if (cells.some(function (i) { return at(i) || B.hazards[i] || !B.board[i]; })) continue;
    if (count('seal') + cells.length > limit(rule, 'seal') || mx.all != null && count('all') + cells.length > mx.all) break;
    putArea(cells, rule.shape || '1', rule.hp || [1, 1]);
    if (path()) { out = out.concat(cells); made++; } else cells.forEach(function (i) { drop(i, 'seal'); });
  }
  if (out.length) { fx(out, 'seal', 'make'); Sfx.play('seal-make'); }
  return out;
}
function spawn(rule) { // 依規則放障礙；放了會讓盤面無解的格子就換一格，回傳實際放的位置
  if (rule.t === 'seal') return spawnArea(rule);
  var B = K.BT, mx = B.opt.mech.max || {}, out = [], lim = Math.min(rule.n, Math.min(rule.max == null ? N : rule.max, mx[rule.t] == null ? N : mx[rule.t]) - count(rule.t));
  var pool = []; for (var i = 0; i < N; i++) if (B.board[i] && !B.hazards[i] && (rule.on ? at(i) && at(i)[rule.on] && !at(i)[rule.t] : !at(i))) pool.push(i);
  while (out.length < lim && pool.length) {
    var c = pool.splice(rndInt(0, pool.length - 1), 1)[0];
    if (!rule.on && mx.all != null && count('all') >= mx.all) break;
    var hp = rule.hp || [1, 1]; put(c, rule.t, rndInt(hp[0], hp[1]));
    B.obs[c][rule.t].born = B.turn; if (rule.on || path()) out.push(c); else drop(c, rule.t);
  }
  if (out.length) { fx(out, rule.t, 'make'); Sfx.play(rule.t + '-make'); }
  return out;
}
function crack(cells) { // 一批消除：上下左右相鄰的障礙各扣 1 層（同一批對同一格只扣一次，而且只扣最外層）
  if (!on()) return { hit: [], broke: [] };
  var seen = {};
  cells.forEach(function (c) { near(+c).forEach(function (i) { if (at(i)) seen[i] = 1; }); });
  return damage(Object.keys(seen).map(Number), 1);
}
function damage(cells, n) { // 每一格的最外層扣 n 層；扣不完的不會傳到內層，沒破的不會消失
  var hit = [], broke = [], by = {};
  cells.forEach(function (i) {
    var k = outer(at(i)); if (!k) return;
    at(i)[k].hp -= n; hit.push(i);
    var gone = at(i)[k].hp <= 0; if (gone) { drop(i, k); broke.push(i); if (k === 'seal') K.BT.obStat.seal++; }
    var g = k + (gone ? '-break' : '-hit'); (by[g] = by[g] || []).push(i);
  });
  Object.keys(by).forEach(function (g) { var p = g.split('-'); fx(by[g], p[0], p[1]); Sfx.play(g); });
  return { hit: hit, broke: broke };
}
/* ---------- 特殊珠：生成與爆炸 ---------- */
function spAt(i) { return on() && K.BT.orbs[i] && K.BT.orbs[i].sp || ''; }
function countSp() { return K.BT.orbs.filter(function (o) { return o && o.sp; }).length; }
function shapeSp(g) { // 這一組消珠會生成哪一種特殊珠
  if (g.shape === 'square' || g.n >= 7) return 'star';
  if (g.shape === 'cross') return 'cross';
  if (g.shape === 'T' || g.shape === 'L' || g.shape === 'block') return 'bomb';
  return g.n >= 5 ? 'rainbow' : g.n === 4 ? g.shape : '';
}
function give(sp, n) { // 把盤面上的普通珠變成特殊珠（開場設定、角色技能用）
  if (!on() || !SPS[sp]) return [];
  var pool = [], out = [], mx = (K.BT.opt.mech.max || {}).orbs; for (var i = 0; i < N; i++) if (!fixed(i) && !spAt(i) && ORBS.indexOf(K.BT.board[i]) >= 0) pool.push(i);
  while (out.length < n && pool.length && (mx == null || countSp() < mx)) { var c = pool.splice(rndInt(0, pool.length - 1), 1)[0]; K.BT.orbs[c].sp = sp; out.push(c); }
  if (out.length) { fx(out, 'orb', 'make'); Sfx.play('orb-make'); }
  return out;
}
/* 一批消除的完整處理。keys：這批連線消掉的位置；groups：matchGroups 的結果。
   順序：先決定新的特殊珠（留在原地、這一批不會被炸掉）→ 相鄰破解 → 用佇列依序引爆 → 回傳 { keep 要留下的位置, extra 被炸掉的位置, booms 爆了幾顆 }。
   每顆特殊珠用自己的 id 記錄，只會引爆一次，所以連鎖一定會結束。 */
function batch(keys, groups) {
  var keep = {}, gone = {}, extra = [], done = {}, queue = [], booms = 0, B = K.BT;
  if (!on()) return { keep: keep, extra: extra, booms: 0 };
  keys = keys.map(Number); keys.forEach(function (i) { gone[i] = 1; if (spAt(i)) queue.push(i); });
  if (B.opt.mech.bombs) groups.forEach(function (g) {
    var sp = shapeSp(g), mx = (B.opt.mech.max || {}).orbs; if (!sp || mx != null && countSp() >= mx) return;
    var free = g.cells.filter(function (i) { return !spAt(i); }); if (!free.length) return;
    var c = free.indexOf(B.lastOrb) >= 0 ? B.lastOrb : g.shape === 'row' || g.shape === 'col' ? free.slice().sort(function (a, b) { return a - b; })[Math.floor(free.length / 2)] : free.slice().sort(function (a, b) { return near(b).filter(function (j) { return g.cells.indexOf(j) >= 0; }).length - near(a).filter(function (j) { return g.cells.indexOf(j) >= 0; }).length || a - b; })[0];
    eat(c); B.orbs[c] = { id: ++B.orbId, sp: sp }; keep[c] = 1; delete gone[c]; fx([c], 'orb', 'make'); Sfx.play('orb-make');
  });
  B.lastOrb = -1;
  crack(keys);
  while (queue.length) {
    var i = queue.shift(), o = B.orbs[i]; if (!o || !o.sp || done[o.id]) continue;
    done[o.id] = 1; booms++;
    var S = SPS[o.sp], area = S.cells(i), wall = [];
    if (!gone[i]) { gone[i] = 1; extra.push(i); }
    boomFx(i, o.sp, area, booms - 1); Sfx.play(o.sp === 'star' || o.sp === 'rainbow' ? 'bomb-star' : 'bomb');
    area.concat(near(i).filter(function (j) { return spAt(j) && !fixed(j) && area.indexOf(j) < 0; })).forEach(function (j) { // 旁邊緊貼的特殊珠也會一起引爆（組合）
      if (keep[j] || gone[j] && !spAt(j)) return;
      if (fixed(j)) return void wall.push(j); // 有障礙：只扣耐久，裡面的珠子不動
      if (spAt(j)) { if (!done[B.orbs[j].id]) queue.push(j); return; }
      if (B.board[j] && B.hazards[j] !== 'lock') { gone[j] = 1; extra.push(j); }
    });
    damage(wall, S.hit);
  }
  B.obStat.bomb += booms;
  return { keep: keep, extra: extra, booms: booms };
}
function spGain(cells) { var n = 0; if (on()) Object.keys(cells).forEach(function (c) { if (spAt(+c)) n++; }); return n; }
function gain(cells) { var s = {}; if (on()) Object.keys(cells).forEach(function (c) { near(+c).forEach(function (i) { if (at(i)) s[i] = 1; }); }); return Object.keys(s).length; } // 自動戰鬥估算：這樣消會破解幾格
function cleanse() { if (!on()) return; K.BT.orbs.forEach(function (o) { if (o) { delete o.poison; delete o.curse; delete o.fog; } }); K.BT.obTime = null; var c = Object.keys(K.BT.obs).map(Number); K.BT.obs = {}; if (c.length) { fx(c, 'ice', 'break'); Sfx.play('ice-break'); } }

/* ---------- 怪物干擾技能 ----------
   毒、詛咒、黑暗附在珠子上（跟著珠子移動）；石化、藤蔓、冰、封印放在格子上。 */
var ST = { poison: '毒珠', curse: '詛咒', fog: '黑暗珠' };
function limit(r, k) { var m = K.BT.opt.mech.max || {}; return Math.min(r.max == null ? N : r.max, m[k] == null ? N : m[k]); }
function countSt(k) { return K.BT.orbs.filter(function (o) { return o && o[k]; }).length; }
function afflict(k, n, max, make) { // 讓 n 顆普通珠子附上狀態；已經有狀態、有障礙、特殊珠都不選
  var pool = [], out = [], B = K.BT;
  for (var i = 0; i < N; i++) { var o = B.orbs[i]; if (o && !fixed(i) && !o.sp && !o.poison && !o.curse && !o.fog && ORBS.indexOf(B.board[i]) >= 0) pool.push(i); }
  while (out.length < n && pool.length && countSt(k) < max) { var c = pool.splice(rndInt(0, pool.length - 1), 1)[0]; B.orbs[c][k] = make(); out.push(c); }
  if (out.length) { fx(out, k, 'make'); Sfx.play(k + '-make'); }
  return out.length;
}
function placeSkill(k) { // 冰凍、鎖鏈、石化、藤蔓、封印共用：照資料放到盤面上
  return function (u, r) { var c = spawn({ t: k, n: r.n || 1, hp: r.hp || [1, 1], shape: r.shape, max: r.max }); return c.length ? NAME[k] + ' ×' + c.length : ''; };
}
/* 技能表。n 名稱；cast(怪物, 設定) 回傳這次做了什麼的文字，放不出來回傳空字串。新增技能只要在這裡加一筆。 */
var SKILLS = {
  ice:    { n: '冰凍', cast: placeSkill('ice') },
  lock:   { n: '鎖鏈', cast: placeSkill('lock') },
  seal:   { n: '封印', cast: placeSkill('seal') },
  vine:   { n: '藤蔓', cast: placeSkill('vine') },
  stone:  { n: '石化', cast: placeSkill('stone') },
  poison: { n: '毒珠', cast: function (u, r) { var c = afflict('poison', r.n || 1, limit(r, 'poison'), function () { return { pct: r.pct || .03 }; }); return c ? '毒珠 ×' + c : ''; } },
  fog:    { n: '黑暗', cast: function (u, r) { var c = afflict('fog', r.n || 1, limit(r, 'fog'), function () { return r.turns || 3; }); return c ? '黑暗珠 ×' + c : ''; } },
  curse:  { n: '詛咒', cast: function (u, r) { var c = afflict('curse', r.n || 1, limit(r, 'curse'), function () { return { cd: r.turns || 3, act: r.act || 'dmg', pct: r.pct || .06, num: r.num || 2, hp: r.hp || [1, 1] }; }); return c ? '詛咒 ×' + c : ''; } },
  time:   { n: '縮短時間', cast: function (u, r) { K.BT.obTime = { sec: r.sec || 2, turns: r.turns || 1 }; Sfx.play('time-cut'); return '轉珠時間 −' + (r.sec || 2) + ' 秒'; } },
  heal:   { n: '治癒', cast: function (u, r) { // 治療其他敵人裡血最少的；沒有同伴受傷就不放
    var t = K.enemies().filter(function (x) { return x !== u && x.hp > 0 && x.hp < x.max; }).sort(function (a, b) { return a.hp / a.max - b.hp / b.max; })[0]; if (!t) return '';
    var n = K.enemyHeal(t, t.max * (r.pct || .1)); castFx(t, '+' + K.fmt(n), 'heal'); Sfx.play('foe-heal'); return '治療' + t.name + ' +' + K.fmt(n); } },
  shield: { n: '魔法護盾', cast: function (u, r) { if (u.obSh) return ''; var n = Math.round(u.max * (r.pct || .1)); u.obSh = { hp: n, turns: r.turns || 2 }; Sfx.play('foe-shield'); return '護盾 ' + K.fmt(n); } }
};
/* 詛咒歸零時的效果：dmg 扣隊伍生命、ice 結冰、stone 石化、heal 敵人補血 */
var CURSES = {
  dmg: function (c) { var n = K.hitParty(Math.ceil(K.BT.hpM * c.pct)); return '−' + K.fmt(n) + ' HP'; },
  ice: function (c) { var r = spawn({ t: 'ice', n: c.num, hp: c.hp }); return r.length ? '冰凍 ×' + r.length : '沒有效果'; },
  stone: function (c) { var r = spawn({ t: 'stone', n: c.num, hp: c.hp }); return r.length ? '石化 ×' + r.length : '沒有效果'; },
  heal: function (c) { var n = 0; K.enemies().forEach(function (u) { n += K.enemyHeal(u, u.max * c.pct); }); return '敵人回復 ' + K.fmt(n); }
};
function initFoe(u) { // 第一次看到這隻怪物：階段、護盾、技能
  if (u.obIn) return false; u.obIn = true; u.atk1 = u.atk;
  if (u.bph) applyPhase(u, 0, true); else { u.obWall = newWall(u.bwall); initSkills(u); retag(u); }
  return !!(u.bph || u.bsk || u.bwall);
}
function initSkills(u) { // 每隻怪物、每個技能各自倒數
  if (u.obSk || !u.bsk) return false;
  u.obSk = u.bsk.filter(function (r) { return SKILLS[r.k]; }).map(function (r) { return { r: r, left: Math.max(1, r.first || r.cd || 3) }; }); return true;
}
function retag(u) { // 顯示用：血條下方的預告、右側詳細資料
  var w = u.obWall, info = (u.bph ? [(u.bph[u.phI].n || '第 ' + (u.phI + 1) + ' 階段') + '（' + (u.phI + 1) + '/' + u.bph.length + '）'] : []).concat(w ? [WALLS[w.k].n + '：' + (w.down ? w.down + ' 回合後恢復' : '要' + WALLS[w.k].need(w))] : []);
  u.skInfo = info.join('<br>');
  if (!u.obSk || !u.obSk.length) return;
  var s = u.obSk.slice().sort(function (a, b) { return a.left - b.left; })[0];
  u.skNow = s.left <= 1; u.skTag = (u.skNow ? '下回合：' : s.left + ' 回合：') + SKILLS[s.r.k].n;
  u.skInfo = info.concat(u.obSk.map(function (x) { return SKILLS[x.r.k].n + ' 倒數 ' + x.left + '（每 ' + (x.r.cd || 3) + ' 回合' + (x.r.p != null && x.r.p < 1 ? '，機率 ' + Math.round(x.r.p * 100) + '%' : '') + '）'; })).join('<br>');
}
function curseTick(msg) {
  var B = K.BT;
  B.orbs.slice().forEach(function (o) {
    var i = B.orbs.indexOf(o); if (!o || B.hp <= 0) return;
    if (o.fog && --o.fog <= 0) delete o.fog;
    if (!o.curse || fixed(i)) return; // 被冰或鎖住的詛咒珠消不到，所以先不倒數
    if (--o.curse.cd > 0) return;
    var c = o.curse; delete o.curse; fx([i], 'curse', 'go'); Sfx.play('curse-go');
    msg.push('詛咒發動：' + CURSES[c.act](c));
  });
}
function foeTurn() { // 敵人攻擊之後：先倒數舊的狀態，再輪到怪物放技能。一隻怪物一回合最多放一個
  var B = K.BT, msg = []; if (!on()) return;
  if (B.obTime && --B.obTime.turns <= 0) B.obTime = null;
  curseTick(msg);
  K.enemies().filter(function (u) { return u.hp > 0; }).forEach(function (u) {
    if (B.hp <= 0) return;
    if (u.obSh && --u.obSh.turns <= 0) u.obSh = null;
    if (initFoe(u)) return; // 這回合才登場的不倒數
    wallTick(u); if (!u.obSk) return retag(u);
    u.obSk.forEach(function (s) { s.left--; });
    var s = u.obSk.filter(function (x) { return x.left <= 0; })[0];
    u.obSk.forEach(function (x) { if (x !== s && x.left <= 0) x.left = 1; }); // 同時好了：另一個留到下回合
    if (s) {
      s.left = Math.max(1, s.r.cd || 3);
      var t = Math.random() < (s.r.p == null ? 1 : s.r.p) ? SKILLS[s.r.k].cast(u, s.r) : '';
      if (t) { castFx(u, SKILLS[s.r.k].n, 'cast'); msg.push(u.name + '：' + t); }
    }
    retag(u);
  });
  B.obNote = msg.length ? B.obNote.concat(msg) : B.obNote;
}
function poisonHurt() { // 這回合消掉的毒珠一起結算，結算完就清空，不會重複扣
  if (!on() || !K.BT.obPoison.length) return 0;
  var L = K.BT.obPoison, p = L.reduce(function (n, x) { return n + x.pct; }, 0); K.BT.obPoison = [];
  var n = K.hitParty(Math.ceil(K.BT.hpM * p)); Sfx.play('poison'); K.BT.obNote.push('毒珠 ×' + L.length + ' −' + K.fmt(n) + ' HP'); return n;
}
function timeCut() { return on() && K.BT.obTime ? K.BT.obTime.sec : 0; }
function soak(u, n) { // 魔法護盾先吸收傷害，回傳剩下的傷害
  if (!u.obSh || !(n > 0)) return n;
  var a = Math.min(u.obSh.hp, Math.round(n)); u.obSh.hp -= a;
  if (u.obSh.hp <= 0) { u.obSh = null; castFx(u, '護盾破解', 'cast'); Sfx.play('shield-break'); }
  return Math.round(n) - a;
}
function spread() { // 藤蔓蔓延：只從上一回合就在的藤蔓長出去；會讓盤面無解的格子不長
  var B = K.BT, v = B.opt.mech.vine; if (!v || B.turn % (v.every || 2)) return 0;
  var src = Object.keys(B.obs).map(Number).filter(function (i) { return B.obs[i].vine && !(B.obs[i].vine.born >= B.turn); }), pool = [], out = [], mx = B.opt.mech.max || {};
  src.forEach(function (i) { near(i).forEach(function (j) { if (!at(j) && !B.hazards[j] && B.board[j] && pool.indexOf(j) < 0) pool.push(j); }); });
  while (out.length < (v.n || 1) && pool.length && (mx.vine == null || count('vine') < mx.vine) && (mx.all == null || count('all') < mx.all)) {
    var c = pool.splice(rndInt(0, pool.length - 1), 1)[0]; put(c, 'vine', 1); B.obs[c].vine.born = B.turn;
    if (path()) out.push(c); else drop(c, 'vine');
  }
  if (out.length) { fx(out, 'vine', 'make'); Sfx.play('vine-make'); }
  return out.length;
}
function orbGain(cells) { // 自動戰鬥估算：避開毒珠、優先消快發動的詛咒
  var n = 0; if (on()) Object.keys(cells).forEach(function (c) { var o = K.BT.orbs[c]; if (o && o.poison) n -= 14; if (o && o.curse) n += o.curse.cd <= 1 ? 45 : 15; }); return n;
}
function castFx(u, text, cls) { // 怪物頭上跳出技能名稱
  var p = K.centerOf(K.foeNode(u)); if (!p || Sfx.get('calm') || bSpd() === 0) return;
  var f = document.createElement('div'); f.className = 'cg-float ob-cast ' + cls; f.textContent = text; f.style.left = p.x + 'px'; f.style.top = p.y - 24 + 'px'; f.style.fontSize = Math.max(11, Math.round($('cgBoard').getBoundingClientRect().height / 19)) + 'px';
  document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1200);
}
function paintFoe(n, u) { // 敵人身上的護盾標示
  if (!on()) return; paintWall(n, u); var b = n.querySelector('.ob-shield');
  if (!u || !u.obSh) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('i'); b.className = 'ob-shield'; b.innerHTML = '<b></b>'; n.appendChild(b); }
  b.firstChild.textContent = K.fmt(u.obSh.hp); b.title = '魔法護盾：還能擋 ' + u.obSh.hp + ' 傷害，剩 ' + u.obSh.turns + ' 回合';
}

/* ---------- 魔王護盾與多階段 ----------
   護盾 bwall（或階段裡的 wall）：
     { k: 'el', el: ['fire'] }   屬性護盾：這回合要消到指定屬性才打得到
     { k: 'combo', need: 4 }     Combo 護盾：這回合要達到 need Combo
     { k: 'aoe' }                群攻護盾：只有一組 5 顆以上的全體攻擊有效
     { k: 'seal', need: 4 }      封印護盾：累計破解 need 格封印就消失
     { k: 'bomb', need: 2 }      爆炸護盾：累計引爆 need 顆特殊珠就消失
     { k: 'five' }               五屬性護盾：累計消過火水木光暗就消失
     共用：cut 沒達成時的傷害倍率（預設 0）；times 前三種達成幾次後永久破解（不填就每回合都要達成）；back 破解後幾回合再張開（不填就不再出現）。
   階段 bph：[{ n: '第一階段', bsk: [...], wall: {...}, atk: 1, cd: 3 }, { at: .66, once: { k: 'ice', n: 3 }, bgm: 'battle-rage', fx: 'fire', ... }]
     at 剩多少生命進入；once 進入時只放一次的技能；bgm 音效配置表裡的場景；fx 外觀 fire、dark、star；aoe: true 改成全體攻擊；gate: false 表示可以一擊跳過（預設會先停在階段的血量）。
   階段只會往前，補血回去也不會重複觸發。主動技能的直接傷害不受護盾影響（和原本的護盾一樣），但仍會停在階段的血量。 */
var FIVE = ['fire', 'water', 'wood', 'light', 'dark'];
var WALLS = {
  el:    { n: '屬性護盾', icon: 0, turn: true, need: function (w) { return '消除' + els(w).map(function (e) { return K.ELEMENTS[e].name; }).join('、') + '珠'; }, ok: function (w, T) { return els(w).every(function (e) { return T.by[e] >= 1; }); } },
  combo: { n: 'Combo 護盾', icon: 2, turn: true, need: function (w) { return w.need + ' Combo 以上'; }, ok: function (w, T) { return T.combo >= w.need; } },
  aoe:   { n: '群攻護盾', icon: 1, turn: true, need: function () { return '一組消 5 顆以上'; }, ok: function (w, T) { return T.groups.some(function (g) { return g.aoe; }); } },
  seal:  { n: '封印護盾', icon: 4, need: function (w) { return '破封印 ' + Math.min(w.got, w.need) + '/' + w.need; }, add: function (w, T) { w.got += T.stat.seal; } },
  bomb:  { n: '爆炸護盾', icon: 5, need: function (w) { return '引爆 ' + Math.min(w.got, w.need) + '/' + w.need; }, add: function (w, T) { w.got += T.stat.bomb; } },
  five:  { n: '五屬性護盾', icon: 9, need: function (w) { var m = FIVE.filter(function (e) { return !w.have[e]; }); return '還缺 ' + m.map(function (e) { return K.ELEMENTS[e].name; }).join('') + '珠'; }, add: function (w, T) { FIVE.forEach(function (e) { if (T.by[e]) w.have[e] = 1; }); w.got = Object.keys(w.have).length; } }
};
function els(w) { return [].concat(w.el || 'fire'); }
function newWall(r) { return r && WALLS[r.k] ? { k: r.k, el: r.el, cut: r.cut || 0, times: r.times || 0, back: r.back || 0, need: r.k === 'five' ? 5 : r.need || (r.k === 'combo' ? 4 : 2), got: 0, have: {}, down: 0 } : null; }
function wallUp(u) { return on() && u.hp > 0 && u.obWall && !u.obWall.down ? u.obWall : null; }
function wallTurn(U, G, T) { // 攻擊前結算這回合有沒有達成條件。U 存活的敵人、G 每隻敵人的減傷、T { combo, by, groups }
  if (!on()) return; var B = K.BT, hitAny = T.groups.some(function (g) { return g.el !== 'heal'; }); T.stat = B.obStat; B.obStat = { seal: 0, bomb: 0 };
  U.forEach(function (u) {
    var w = wallUp(u), D = w && WALLS[w.k], g = G[u.id]; if (!w) return;
    if (D.turn) {
      if (D.ok(w, T)) { w.got++; if (w.k === 'aoe') g.aoeOnly = true; if (w.times && w.got >= w.times) breakWall(u); return; }
    } else { D.add(w, T); if (w.got >= w.need) return breakWall(u); }
    g.cut *= w.cut; g.wall = true;
    if (hitAny) { castFx(u, D.n + '：' + D.need(w), 'wall'); B.obNote.push(u.name + '的' + D.n + '擋住攻擊，要' + D.need(w)); }
  });
}
function breakWall(u) { var w = u.obWall; castFx(u, WALLS[w.k].n + '破解！', 'cast'); Sfx.play('shield-break'); K.BT.obNote.push(u.name + '的' + WALLS[w.k].n + '破解了'); if (w.back) w.down = w.back; else u.obWall = null; }
function wallTick(u) { var w = u.obWall; if (w && w.down && --w.down <= 0) { w.got = 0; w.have = {}; K.BT.obNote.push(u.name + '重新張開' + WALLS[w.k].n); Sfx.play('foe-shield'); } }
function wallHelp() { // 護盾要靠封印或特殊珠破解時，盤面上一定要有，否則玩家沒有辦法達成
  K.enemies().forEach(function (u) {
    var w = wallUp(u); if (!w) return;
    if (w.k === 'seal' && !count('seal') && !spawn({ t: 'seal', shape: '2x2', n: 1, hp: [1, 1] }).length) spawn({ t: 'seal', shape: '1', n: 1, hp: [1, 1] });
    if (w.k === 'bomb' && !countSp()) give('bomb', 1);
  });
}
function applyPhase(u, i, first) {
  var p = u.bph[i], msg = [];
  u.phI = i; u.atk = Math.round(u.atk1 * (p.atk || 1)); u.fixCd = true; if (p.aoe) u.aoe = true;
  if (p.cd) { u.cd0 = p.cd; u.cd = first ? p.cd : Math.min(u.cd, p.cd); }
  u.bsk = p.bsk || []; u.obSk = null; u.skTag = ''; u.skNow = false; initSkills(u); u.obWall = newWall(p.wall);
  if (!first) {
    msg.push(u.name + '進入' + (p.n || '第 ' + (i + 1) + ' 階段'));
    [].concat(p.once || []).forEach(function (r) { var t = SKILLS[r.k] ? SKILLS[r.k].cast(u, r) : ''; if (t) msg.push(t); });
    if (p.bgm) Sfx.phase(p.bgm); Sfx.play('foe-phase'); banner(p.n || '第 ' + (i + 1) + ' 階段');
  }
  retag(u); return msg;
}
function phaseCheck() { // 攻擊結束後、敵人行動前：生命降到門檻就換階段。每個階段只會進入一次
  if (!on()) return false; var ch = false;
  K.enemies().forEach(function (u) {
    if (!u.bph || u.hp <= 0) return; var i = u.phI;
    while (u.bph[i + 1] && u.hp <= Math.ceil(u.max * u.bph[i + 1].at)) i++;
    if (i !== u.phI) { ch = true; K.BT.obNote = K.BT.obNote.concat(applyPhase(u, i, false)); }
  });
  if (ch) K.drawBoard(); return ch;
}
function phaseCap(u, n) { // 不會一擊跳過階段：先停在門檻的生命
  var p = u.bph && u.bph[u.phI + 1]; if (!on() || !p || p.gate === false) return n;
  return Math.min(n, Math.max(0, u.hp - Math.ceil(u.max * p.at)));
}
function banner(t) {
  var st = $('cgStage'); if (!st || Sfx.get('calm') || bSpd() === 0) return;
  var f = document.createElement('div'); f.className = 'ob-phase'; f.innerHTML = '<b></b>'; f.firstChild.textContent = t; st.appendChild(f); setTimeout(function () { f.remove(); }, 1600);
}
/* 自動戰鬥遇到護盾時：找一條多步的拖曳路線（最多 9 步），優先達成護盾條件 */
function wantPlan() { return on() && K.enemies().some(wallUp); }
function plan() {
  var B = K.BT, b0 = B.board, o0 = B.orbs, W0 = K.enemies().map(wallUp).filter(Boolean), beam = [], best = null, bs = 0;
  function score() {
    var h = K.findMatches(), k = Object.keys(h); if (!k.length) return 0;
    var g = K.matchGroups(h), by = {}, n = g.length * 31 + k.length + gain(h) * 12 + spGain(h) * 40 + orbGain(h); g.forEach(function (x) { by[x.el] = 1; });
    W0.forEach(function (w) {
      if (w.k === 'el') els(w).forEach(function (e) { if (by[e]) n += 90; });
      if (w.k === 'combo') n += Math.min(g.length, w.need) * 60;
      if (w.k === 'aoe' && g.some(function (x) { return x.aoe; })) n += 160;
      if (w.k === 'five') FIVE.forEach(function (e) { if (by[e] && !w.have[e]) n += 60; });
      if (w.k === 'seal') { var s = {}; k.forEach(function (c) { near(+c).forEach(function (i) { if (at(i) && at(i).seal) s[i] = 1; }); }); n += Object.keys(s).length * 45; }
      if (w.k === 'bomb') n += spGain(h) * 90;
    });
    return Math.max(1, n);
  }
  for (var i = 0; i < N; i++) if (K.canMoveOrb(i)) beam.push({ b: b0, o: o0, i: i, from: -1, p: [], s: 0 });
  for (var d = 0; d < 9; d++) {
    var next = [];
    beam.forEach(function (x) { near(x.i).forEach(function (j) {
      if (j === x.from || !K.canMoveOrb(j)) return;
      var b = x.b.slice(), o = x.o.slice(), t = b[x.i]; b[x.i] = b[j]; b[j] = t; t = o[x.i]; o[x.i] = o[j]; o[j] = t;
      B.board = b; B.orbs = o; var y = { b: b, o: o, i: j, from: x.i, p: x.p.concat([[x.i, j]]), s: score() };
      if (y.s - y.p.length > bs) { bs = y.s - y.p.length; best = y.p; } next.push(y);
    }); });
    next.sort(function (a, c) { return c.s - a.s; }); beam = next.slice(0, 40);
  }
  B.board = b0; B.orbs = o0; return best;
}
function paintWall(n, u) { // 魔王護盾圖示＋條件文字、階段刻度
  var w = u && wallUp(u), b = n.querySelector('.ob-wall'), bar = n.querySelector('.moss-hp');
  if (!w) { if (b) b.remove(); } else {
    if (!b) { b = document.createElement('div'); b.className = 'ob-wall'; b.innerHTML = '<i></i><b></b>'; n.appendChild(b); }
    b.firstChild.style.backgroundPosition = WALLS[w.k].icon % 5 * 25 + '% ' + (WALLS[w.k].icon > 4 ? 100 : 0) + '%';
    b.lastChild.innerHTML = w.k === 'five' ? FIVE.map(function (e) { return '<em class="w-' + e + (w.have[e] ? ' got' : '') + '">' + K.ELEMENTS[e].name + '</em>'; }).join('') : esc(WALLS[w.k].need(w));
    b.title = WALLS[w.k].n + '：要' + WALLS[w.k].need(w) + '，才能造成傷害';
  }
  if (!u || !u.bph) return;
  n.dataset.ph = u.bph[u.phI].fx || ''; var t = n.querySelector('.ob-ph'); if (!t) { t = document.createElement('div'); t.className = 'ob-ph'; n.appendChild(t); }
  t.textContent = '階段 ' + (u.phI + 1) + '/' + u.bph.length;
  if (bar && !bar.querySelector('.ph-tick')) u.bph.slice(1).forEach(function (p) { var k = document.createElement('s'); k.className = 'ph-tick'; k.style.left = p.at * 100 + '%'; bar.insertBefore(k, bar.lastChild); });
}

/* ---------- 角色解封技能 ----------
   設定在 cardgame-data.js 的 CARD_UNSEAL。t 說明文字；go(設定) 回傳做了什麼，盤面上沒有對象就回傳空字串。 */
var UNSEAL = {
  ice:     { n: '融冰', t: function (r) { return '最多 ' + r.n + ' 格冰凍各少 ' + r.hp + ' 層'; }, go: function (r) { return peel('ice', r); } },
  lock:    { n: '碎鎖', t: function (r) { return '最多 ' + r.n + ' 格鎖鏈各少 ' + r.hp + ' 層'; }, go: function (r) { return peel('lock', r); } },
  pure:    { n: '淨化', t: function () { return '清除所有毒珠和詛咒'; }, go: function () { var a = wipe('poison'), b = wipe('curse'); return a + b ? '毒與詛咒 −' + (a + b) : ''; } },
  fog:     { n: '驅霧', t: function () { return '清除所有黑暗珠'; }, go: function () { var a = wipe('fog'); return a ? '黑暗珠 −' + a : ''; } },
  bomb:    { n: '爆破', t: function (r) { return '做出 ' + r.n + ' 顆炸彈'; }, go: function (r) { var c = give('bomb', r.n); return c.length ? '炸彈 ×' + c.length : ''; } },
  shuffle: { n: '重整', t: function () { return '重新排列可以動的珠子'; }, go: function () { if (!shuffle()) return ''; Sfx.play('reshuffle'); return '盤面重新排列'; } },
  all:     { n: '破障', t: function (r) { return '所有障礙各少 ' + r.hp + ' 層'; }, go: function (r) { var c = Object.keys(K.BT.obs).map(Number); if (!c.length) return ''; damage(c, r.hp); return c.length + ' 格障礙各少 ' + r.hp + ' 層'; } }
};
function peel(k, r) { // 指定的障礙各少幾層：最厚的優先。就算外面還有鎖鏈或封印，也能直接削弱裡面的冰
  var c = Object.keys(K.BT.obs).map(Number).filter(function (i) { return K.BT.obs[i][k]; }).sort(function (a, b) { return K.BT.obs[b][k].hp - K.BT.obs[a][k].hp || a - b; }).slice(0, r.n), gone = [];
  if (!c.length) return '';
  c.forEach(function (i) { var o = K.BT.obs[i][k]; o.hp -= r.hp; if (o.hp <= 0) { drop(i, k); gone.push(i); } });
  var hit = c.filter(function (i) { return gone.indexOf(i) < 0; });
  if (gone.length) { fx(gone, k, 'break'); Sfx.play(k + '-break'); } if (hit.length) { fx(hit, k, 'hit'); Sfx.play(k + '-hit'); }
  return NAME[k] + ' ' + c.length + ' 格' + (gone.length ? '（解開 ' + gone.length + ' 格）' : '');
}
function wipe(k) { var c = has(k); c.forEach(function (i) { delete K.BT.orbs[i][k]; }); if (c.length) { fx(c, 'orb', 'make'); Sfx.play('orb-make'); } return c.length; }
function has(k) { var r = []; K.BT.orbs.forEach(function (o, i) { if (o && o[k]) r.push(i); }); return r; }
function unseal(r) { // 角色放技能時呼叫；沒有機關的關卡什麼都不做
  if (!on() || !r || !UNSEAL[r.k]) return '';
  if (r.p != null && Math.random() >= r.p) return UNSEAL[r.k].n + '沒有成功';
  var t = UNSEAL[r.k].go(r); return t ? UNSEAL[r.k].n + '：' + t : '';
}
function unsealText(r) { return r && UNSEAL[r.k] ? '解封・' + UNSEAL[r.k].n + '：盤面有機關時，' + UNSEAL[r.k].t(r) + (r.p != null && r.p < 1 ? '（成功率 ' + Math.round(r.p * 100) + '%）' : '') : ''; }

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
  if (wave === 0) { ['cells', 'break'].concat(B.opt.mech.bombs || B.opt.mech.orbs ? ['orbs', 'boom'] : [], JSON.stringify(B.opt.mech).indexOf('seal') > 0 ? ['seal', 'seal-2x2', 'seal-3x3', 'seal-row', 'seal-col', 'seal-cross'] : [], B.opt.waves && JSON.stringify(B.opt.waves).search(/"(bsk|bph|bwall)"/) > 0 ? ['stone', 'vine', 'break2', 'status', 'shields'] : []).forEach(function (n) { new Image().src = 'assets/battle/ob-' + n + '.webp'; }); // 先載入圖片，障礙出現時才不會慢一拍
    B.obs = {}; B.orbId = 0; B.sealId = 0; B.lastOrb = -1; B.obPoison = []; B.obTime = null; B.obNote = []; B.obStat = { seal: 0, bomb: 0 }; B.orbs = B.board.map(newOrb); (B.opt.mech.start || []).forEach(spawn); (B.opt.mech.orbs || []).forEach(function (r) { give(r.sp, r.n); }); }
  clash(); B.foe.units && B.foe.units.forEach(initFoe);
  wallHelp();
  ensure();
}
function clash() { var h = K.BT.hazards; Object.keys(h || {}).forEach(function (i) { if (fixed(+i)) delete h[i]; }); } // 原本的異常珠（冰、火、暗）和障礙不疊在同一格
function turnEnd() { // 敵人行動之後、玩家可以操作之前
  if (!on()) return '';
  var B = K.BT, msg = B.obNote; B.obNote = []; clash();
  if (spread()) msg.push('藤蔓蔓延了');
  (B.opt.mech.add || []).forEach(function (r) { if (B.turn % (r.every || 1) === 0) { var c = spawn(r); if (c.length) msg.push('新的' + NAME[r.t] + ' ×' + c.length); } });
  wallHelp(); K.enemies().forEach(retag);
  var e = ensure(); if (e) msg.push(e);
  K.drawBoard(); return msg.join('・');
}

/* ---------- 畫面：障礙是蓋在珠子上的透明圖層 ---------- */
function st(m) { // 毒、詛咒、黑暗：跟著珠子走的圖示。黑暗整顆遮住，屬性仍然照原本的算
  return (m.fog ? '<i class="st st-fog" role="img" aria-label="黑暗珠，看不到屬性"></i>' : '') + (m.poison ? '<i class="st st-poison" role="img" aria-label="毒珠，消掉會受傷"></i>' : '') +
    (m.curse ? '<i class="st st-curse' + (m.curse.cd <= 1 ? ' now' : '') + '" role="img" aria-label="詛咒，' + m.curse.cd + ' 回合後發動"><b>' + m.curse.cd + '</b></i>' : '');
}
function layer(i) {
  var o = at(i), sp = spAt(i), m = on() && K.BT.orbs[i] || {}, h = sp ? '<i class="sp sp-' + sp + '" role="img" aria-label="' + SPS[sp].n + '"></i>' : ''; if (!o) return h + st(m);
  h += st(m); return h + KINDS.slice().reverse().filter(function (x) { return o[x.k]; }).map(function (x) {
    return '<i class="ob ob-' + x.k + ' h' + o[x.k].hp + '" role="img" aria-label="' + x.n + '，還要破解 ' + o[x.k].hp + ' 次"><b>' + o[x.k].hp + '</b></i>';
  }).join('');
}
function frames() { // 整區都還沒破時，畫出整區的外框；破了任何一格就只剩單格的封印
  if (!on()) return '';
  var g = {}; Object.keys(K.BT.obs).forEach(function (i) { var s = K.BT.obs[i].seal; if (s && s.gid) (g[s.gid] = g[s.gid] || { shape: s.shape, cells: [] }).cells.push(+i); });
  return Object.keys(g).map(function (k) {
    var a = g[k], sh = SHAPES[a.shape], x = Math.min.apply(null, a.cells.map(function (i) { return i % W; })), y = Math.min.apply(null, a.cells.map(function (i) { return Math.floor(i / W); })), w = 0, h = 0;
    if (a.cells.length < sh.length || sh.length < 2) return '';
    sh.forEach(function (p) { w = Math.max(w, p[0] + 1); h = Math.max(h, p[1] + 1); });
    return '<i class="ob-area a-' + a.shape + '" aria-hidden="true" style="left:' + x * 100 / W + '%;top:' + y * 100 / H + '%;width:' + w * 100 / W + '%;height:' + h * 100 / H + '%"></i>';
  }).join('');
}
function boomFx(i, sp, area, order) { // 爆炸演出：連鎖時依序慢一點點播放
  var bd = $('cgBoard'); if (!bd || Sfx.get('calm') || bSpd() === 0) return;
  setTimeout(function () {
    var r = bd.getBoundingClientRect(); if (!r.width || !bd.isConnected) return;
    var w = r.width / W, h = r.height / H, x = r.left + w * (i % W + .5), y = r.top + h * (Math.floor(i / W) + .5);
    var add = function (cls, css) { var f = document.createElement('div'); f.className = 'ob-boom ' + cls; f.style.cssText = css; document.body.appendChild(f); setTimeout(function () { f.remove(); }, 750); };
    if (sp === 'row' || sp === 'cross') add('beam', 'left:' + r.left + 'px;top:' + y + 'px;width:' + r.width + 'px;height:' + h * .7 + 'px');
    if (sp === 'col' || sp === 'cross') add('beam v', 'left:' + x + 'px;top:' + r.top + 'px;width:' + h * .7 + 'px;height:' + r.height + 'px');
    if (sp === 'rainbow') area.forEach(function (j) { add('star', 'left:' + (r.left + w * (j % W + .5)) + 'px;top:' + (r.top + h * (Math.floor(j / W) + .5)) + 'px;--s:' + h * 1.3 + 'px'); });
    add(sp === 'bomb' ? 'fire' : 'star', 'left:' + x + 'px;top:' + y + 'px;--s:' + (sp === 'star' ? h * 5.4 : sp === 'bomb' ? h * 3.8 : h * 2) + 'px');
  }, order * 70);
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

/* ---------- 主線關卡的機關 ----------
   資料在 cardgame-data.js 的 STORY_MECH（每關放什麼）和 MECH_TIER（每個難度多強）。
   stageMech(章節代號, 第幾關, 難度, waves)：這一關、這個難度沒有機關就回傳 null，照原本的流程打；有的話回傳 { mech, waves, tip, names }。
   只加機關，不改敵人的生命、攻擊、CD，也不改獎勵。 */
var SKN = { // 主線怪物技能的份量，依序是困難、地獄、夢魘、星空傳說
  ice: { n: [1, 2, 2, 2] }, lock: { n: [1, 2, 2, 2] }, stone: { n: [1, 1, 2, 2] }, vine: { n: [1, 1, 1, 2] }, seal: { n: [1, 1, 1, 1], shape: ['1', 'row', 'row', '2x2'] },
  poison: { n: [2, 2, 3, 3], pct: [.02, .02, .025, .03], max: [3, 3, 4, 5] }, fog: { n: [3, 4, 5, 6], turns: [2, 2, 3, 3], max: [5, 6, 8, 9] },
  curse: { n: [1, 1, 1, 2], turns: [4, 4, 3, 3], pct: [.03, .04, .04, .05], max: [2, 2, 3, 3] }, time: { sec: [1, 1, 1, 1] }, heal: { pct: [.06, .06, .08, .08] }, shield: { pct: [.05, .06, .08, .08] }
};
var TIPS = {
  ice: '結冰的珠子不能動！消掉它上下左右旁邊的珠子，冰就會變薄。', lock: '鎖鏈會把珠子固定住！消旁邊的珠子就能打斷。', seal: '一整塊被封印了！從外圍的珠子開始消。', stone: '石化的珠子要從旁邊敲開，爆炸也有用。', vine: '藤蔓會慢慢長到隔壁，越早消掉越好！',
  fog: '黑暗珠看不到屬性，但還是可以拖、可以消。', curse: '紫黑色的詛咒會倒數，歸零之前先消掉那顆珠子！', poison: '綠色骷髏是毒珠，消掉會受傷，先消別的珠子。', time: '怪物會縮短轉珠時間，看牠下方的倒數！', heal: '怪物會幫同伴補血，先看清楚要打誰！', shield: '怪物會開護盾，先把護盾打掉！',
  boss: '血條上有刻度，打到刻度魔王就會變身！盾牌上寫著破解的方法。'
};
function mechOf(key, i, diff) { var s = K.STORY_MECH[key], T = K.BCFG.storyMech ? K.MECH_TIER[diff] : null; return T && s && s[i] ? { s: s[i], T: T, t: Math.max(0, Math.min(3, diff - 2)) } : null; }
function mechNames(key, i, diff) { // 關卡列表顯示用：這一關有哪些機關
  var m = mechOf(key, i, diff), r = []; if (!m) return r;
  var add = function (k) { var n = NAME[k] || SKILLS[k] && SKILLS[k].n; if (n && r.indexOf(n) < 0) r.push(n); };
  Object.keys(m.s.s || {}).forEach(add); (m.s.k || []).forEach(add); (m.s.boss ? phasesOf(m) : []).forEach(function (p) { p.k.forEach(add); [].concat(p.o || []).forEach(add); });
  if (m.s.b) r.push('爆炸珠'); if (m.s.boss) r.push(phasesOf(m).length + ' 階段魔王'); return r;
}
function phasesOf(m) { var b = m.s.boss; return b.length > m.T.ph ? b.slice(0, m.T.ph - 1).concat(b[b.length - 1]) : b; }
function skillOf(k, m, j) { // 怪物技能：j 是同一隻的第幾招，錯開第一次施放的時間
  var T = m.T, r = { k: k, cd: T.cd + j, first: 2 + j, p: T.p, hp: [1, Math.min(T.hp, m.s.hp || 3)] }, d = SKN[k]; Object.keys(d).forEach(function (x) { r[x] = d[x][m.t]; }); return r;
}
function wallOf(p, m, once) { // 正式關卡的護盾只減傷，達成條件就永久破解；有回合限制的魔王達成一次就好
  if (!p.w) return null; var T = m.T, w = { k: p.w, cut: T.cut, need: p.w === 'combo' ? T.combo : T.need }; if (WALLS[p.w].turn) w.times = once ? 1 : 2; if (p.el) w.el = [p.el]; return w;
}
function stageMech(key, i, diff, waves) {
  var m = mechOf(key, i, diff); if (!m) return null;
  var s = m.s, T = m.T, hp = [1, Math.min(T.hp, s.hp || 3)], start = [], add = [], max = { all: T.all, orbs: T.orbs };
  Object.keys(s.s || {}).forEach(function (t) {
    if (t === 'seal') { start.push({ t: 'seal', shape: s.s.seal, n: 1, hp: hp }); add.push({ t: 'seal', shape: '1', n: 1, hp: hp, every: T.every }); return; }
    start.push({ t: t, n: Math.round(s.s[t] * T.x), hp: hp }); if (t !== 'vine') add.push({ t: t, n: 1, hp: hp, every: T.every });
  });
  var mech = { start: start, add: add, max: max }, all = JSON.stringify(s);
  if (s.b) { mech.bombs = true; mech.orbs = [{ sp: 'bomb', n: s.b }]; }
  if (all.indexOf('"vine"') > 0) { mech.vine = { every: m.t > 1 ? 2 : 3, n: 1 }; max.vine = Math.min(6, T.all - 2); }
  var out = waves.map(function (w, wi) {
    var last = wi === waves.length - 1, top = 0; w.forEach(function (u, j) { if (u[1] >= w[top][1]) top = j; });
    return w.map(function (u, j) {
      if (j !== top) return u;
      var x = u.slice(), ov = {}; while (x.length < 5) x.push(null); Object.keys(x[5] || {}).forEach(function (k) { ov[k] = x[5][k]; });
      if (last && s.boss) {
        var P = phasesOf(m), once = (u[2] || []).indexOf('死限') >= 0;
        ov.bph = P.map(function (p, n) { var r = { n: p.n, wall: wallOf(p, m, once), bsk: p.k.map(function (k, q) { return skillOf(k, m, q); }) }; if (n) { r.at = (P.length - n) / P.length; r.fx = n === P.length - 1 ? 'dark' : 'fire'; r.once = [].concat(p.o || []).map(function (k) { return skillOf(k, m, 0); }); } return r; });
        ov.bph[ov.bph.length - 1].bgm = 'battle-rage';
      } else if (s.k && s.k.length) ov.bsk = (last ? s.k.slice(0, 2) : [s.k[wi % s.k.length]]).map(function (k, q) { return skillOf(k, m, q); });
      x[5] = ov; return x;
    });
  });
  return { mech: mech, waves: out, tip: s.boss ? TIPS.boss : TIPS[Object.keys(s.s || {})[0] || s.k[0]] };
}

/* ---------- 機關練習場：沒有獎勵、不計任何紀錄；敵人強度跟著自己的隊伍 ---------- */
var HOW = { seal: ['先消封印外圍的珠子', '外圈破了才打得到裡面', '每一格的數字分開算'], bomb: ['4 顆一排：整排爆破', 'L、T 形：3×3 炸彈', '5 顆一線：彩虹符文'] };
var ST_HOW = ['每隻怪物都會放技能', '看怪物下方的技能倒數', '倒數 1 就是下回合施放'];
var DRILLS = [
  { n: '冰凍入門', d: '冰凍 1 層', tip: '結冰的珠子不能拖，也不能消。消掉它上下左右旁邊的珠子，冰就會少一層。', mech: { start: [{ t: 'ice', n: 5, hp: [1, 1] }], add: [{ t: 'ice', n: 1, hp: [1, 1], every: 3 }], max: { ice: 6 } } },
  { n: '厚冰挑戰', d: '冰凍 1～3 層', tip: '冰上的數字是還要破解幾次。一次連鎖可以破很多層！', mech: { start: [{ t: 'ice', n: 6, hp: [1, 3] }], add: [{ t: 'ice', n: 2, hp: [1, 3], every: 3 }], max: { ice: 9 } } },
  { n: '鎖鏈入門', d: '鎖鏈 1～2 層', tip: '被鎖住的珠子會固定在原位。一樣消旁邊的珠子來打斷鎖鏈。', mech: { start: [{ t: 'lock', n: 5, hp: [1, 2] }], add: [{ t: 'lock', n: 1, hp: [1, 2], every: 3 }], max: { lock: 7 } } },
  { n: '冰鎖雙重', d: '冰凍＋鎖鏈，可以疊在同一格', tip: '同一格有鎖又有冰時，要先打斷外面的鎖，再破裡面的冰。', mech: { start: [{ t: 'ice', n: 5, hp: [1, 2] }, { t: 'lock', n: 3, hp: [1, 3] }, { t: 'lock', n: 2, hp: [1, 2], on: 'ice' }], add: [{ t: 'ice', n: 2, hp: [1, 2], every: 2 }, { t: 'lock', n: 1, hp: [1, 2], every: 3 }], max: { ice: 9, lock: 7, all: 13 } } },
  { n: '區域封印', d: '橫排、十字、3×3', tip: '一整塊被封住了！從外圍開始消，外面的封印破掉之後，才能繼續往裡面破。', how: HOW.seal, mech: { start: [{ t: 'seal', shape: '3x3', n: 1, hp: [1, 2] }, { t: 'seal', shape: 'row', n: 1, hp: [1, 1] }], add: [{ t: 'seal', shape: 'cross', n: 1, hp: [1, 2], every: 4 }, { t: 'seal', shape: '2x2', n: 1, hp: [1, 1], every: 5 }], max: { seal: 14, all: 14 } } },
  { n: '爆炸珠入門', d: '六種特殊珠', tip: '一次消 4 顆以上或排成特別的形狀，就會做出特殊珠。把特殊珠一起消掉就會爆炸！', how: HOW.bomb, mech: { bombs: true, orbs: [{ sp: 'bomb', n: 1 }, { sp: 'row', n: 1 }, { sp: 'col', n: 1 }, { sp: 'cross', n: 1 }, { sp: 'star', n: 1 }, { sp: 'rainbow', n: 1 }], max: { orbs: 8 } } },
  { n: '爆破解封', d: '爆炸珠＋封印＋冰凍', tip: '爆炸可以打到封印裡面！把特殊珠拖到障礙旁邊再引爆。', how: ['爆炸範圍內的障礙少 1 層', '星辰炸彈一次少 2 層', '特殊珠會互相引爆'], mech: { bombs: true, orbs: [{ sp: 'bomb', n: 2 }, { sp: 'cross', n: 1 }], start: [{ t: 'seal', shape: '2x2', n: 2, hp: [1, 3] }, { t: 'ice', n: 4, hp: [1, 2] }], add: [{ t: 'seal', shape: 'col', n: 1, hp: [1, 2], every: 3 }, { t: 'ice', n: 2, hp: [1, 2], every: 4 }], max: { seal: 11, ice: 6, all: 14, orbs: 6 } } },
  { n: '毒珠與黑暗珠', d: '怪物技能', tip: '綠色骷髏是毒珠，消掉會受傷，先消別的！黑暗珠看不到屬性，但還是可以拖、可以消。', how: ST_HOW, x: 5, mech: { max: { poison: 6, fog: 10 } },
    foes: [[{ k: 'poison', cd: 2, first: 1, n: 3, pct: .03 }], [{ k: 'fog', cd: 2, first: 1, n: 5, turns: 3 }], [{ k: 'poison', cd: 3, first: 1, n: 4, pct: .03 }]] },
  { n: '石化與藤蔓', d: '怪物技能', tip: '石化的珠子要從旁邊敲開。藤蔓會慢慢長到隔壁，越早消掉越好！', how: ['消旁邊的珠子來破解', '藤蔓每 2 回合長 1 格', '石化有 1～3 層'], x: 5, mech: { vine: { every: 2, n: 1 }, max: { stone: 6, vine: 7, all: 12 } },
    foes: [[{ k: 'vine', cd: 3, first: 1, n: 2, hp: [1, 1] }], [{ k: 'stone', cd: 3, first: 1, n: 2, hp: [1, 3] }], [{ k: 'vine', cd: 3, first: 1, n: 3, hp: [1, 2] }]] },
  { n: '詛咒倒數', d: '怪物技能', tip: '紫黑色的詛咒會倒數。在歸零之前把那顆珠子消掉，詛咒就不會發動！', how: ['詛咒數字每回合少 1', '歸零前消掉就沒事', '歸零會受傷或結冰'], x: 4, mech: { max: { curse: 5, ice: 6, all: 8 } },
    foes: [[{ k: 'curse', cd: 3, first: 1, n: 2, turns: 3, act: 'dmg', pct: .04 }], [{ k: 'curse', cd: 4, first: 2, n: 1, turns: 3, act: 'ice', num: 3, hp: [1, 2] }], [{ k: 'curse', cd: 3, first: 1, n: 2, turns: 2, act: 'dmg', pct: .04 }]] },
  { n: '怪物技能大集合', d: '補血、護盾、縮短時間、冰、封印', tip: '有的怪物會補血、開護盾、縮短轉珠時間。看牠下方的倒數，先決定要打誰！', how: ST_HOW, x: 6, mech: { bombs: true, max: { ice: 5, seal: 5, all: 9, orbs: 5 } },
    foes: [[{ k: 'time', cd: 3, first: 1, sec: 3, turns: 1 }, { k: 'ice', cd: 3, first: 2, n: 2, hp: [1, 2] }], [{ k: 'shield', cd: 4, first: 1, pct: .15, turns: 2 }, { k: 'heal', cd: 3, first: 2, pct: .15 }], [{ k: 'seal', cd: 4, first: 1, shape: '2x2', n: 1, hp: [1, 2] }]] },
  { n: '屬性與 Combo 護盾', d: '魔王護盾', tip: '怪物旁邊的盾牌寫著條件，那一回合做到才打得到牠！', how: ['屬性護盾：消指定的珠', 'Combo 護盾：多排幾組', '每回合都要做到'], x: 4, mech: {},
    walls: [{ k: 'el', el: ['water'] }, { k: 'combo', need: 3 }, { k: 'el', el: ['fire'], times: 2 }] },
  { n: '群攻與五屬性護盾', d: '魔王護盾', tip: '群攻護盾要一組消 5 顆以上。五屬性護盾只要慢慢把五種顏色都消過一次就會破！', how: ['一組 5 顆：打穿群攻護盾', '五色可以分幾回合收集', '亮起來的字就是收集到了'], x: 4, mech: {},
    walls: [{ k: 'aoe', times: 2 }, { k: 'five' }, { k: 'five', back: 4 }] },
  { n: '封印與爆炸護盾', d: '魔王護盾', tip: '破解封印、引爆特殊珠，就能慢慢打掉護盾。沒有封印或特殊珠時，盤面會自動補上。', how: ['破封印累積次數', '引爆特殊珠累積次數', '次數夠了護盾就消失'], x: 4, mech: { bombs: true, max: { seal: 6, orbs: 5, all: 8 }, start: [{ t: 'seal', shape: '2x2', n: 1, hp: [1, 1] }], orbs: [{ sp: 'bomb', n: 1 }] },
    walls: [{ k: 'seal', need: 4 }, { k: 'bomb', need: 2 }, { k: 'bomb', need: 2 }] },
  { n: '三階段魔王', d: '完整魔王戰', tip: '魔王血條上有兩條刻度，打到刻度就會變身！每個階段的護盾和技能都不一樣。', how: ['血條刻度＝換階段', '換階段會放一次大招', '看盾牌上寫的條件'], mech: { bombs: true, max: { ice: 5, seal: 5, curse: 3, poison: 4, orbs: 5, all: 8 } },
    boss: { name: '暗月魔導師', el: 'dark', hp: 7, atk: 1.6, bph: [
      { n: '第一階段・試探', cd: 3, wall: { k: 'el', el: ['light'], times: 2 }, bsk: [{ k: 'ice', cd: 3, first: 2, n: 2, hp: [1, 1] }] },
      { at: .66, n: '第二階段・封印', cd: 3, atk: 1.2, fx: 'fire', bgm: 'battle-dark', once: { k: 'seal', shape: '2x2', n: 1, hp: [1, 1] }, wall: { k: 'seal', need: 3 }, bsk: [{ k: 'curse', cd: 4, first: 2, n: 1, turns: 3, act: 'dmg', pct: .06 }] },
      { at: .33, n: '最終階段・狂暴', cd: 2, atk: 1.3, fx: 'dark', bgm: 'battle-rage', once: [{ k: 'poison', n: 2, pct: .03 }, { k: 'shield', pct: .05, turns: 3 }], wall: { k: 'five' }, bsk: [{ k: 'time', cd: 4, first: 2, sec: 2, turns: 1 }, { k: 'heal', cd: 5, first: 5, pct: .05 }] }
    ] } },
  { n: '解封技能', d: '角色技能一開始就能用', tip: '這場的角色技能一開始就準備好了！帶會解封的角色來，一招就能清掉一大片。', how: ['點左邊的主動技能', '說明寫「解封」的有效', '名單在練習場選單下面'], x: 6, ready: true, mech: { bombs: true, start: [{ t: 'ice', n: 4, hp: [2, 3] }, { t: 'lock', n: 3, hp: [1, 2] }], max: { ice: 5, lock: 4, poison: 3, curse: 2, fog: 4, all: 9, orbs: 5 } },
    foes: [[{ k: 'poison', cd: 3, first: 1, n: 2, pct: .03 }, { k: 'ice', cd: 3, first: 2, n: 1, hp: [2, 3] }], [{ k: 'fog', cd: 3, first: 1, n: 3, turns: 3 }, { k: 'curse', cd: 4, first: 2, n: 1, turns: 4, act: 'dmg', pct: .04 }]] }
];
function drillOpt(i) {
  var d = DRILLS[i], t = activeTeam(), s = teamStats(t), hp = Math.max(500, Math.round(s.atk * 4)), atk = Math.max(1, Math.round(s.hp * .05));
  if (d.x) hp = Math.round(hp * d.x / 4); // 怪物技能的練習打久一點，才看得到技能
  var k = 0, foe = function (n, el) { var o = { hp: hp, atk: atk, el: el }; if (d.foes) o.bsk = d.foes[k % d.foes.length]; if (d.walls) o.bwall = d.walls[k % d.walls.length]; k++; return [n, 0, [], 1, 'mob', o]; };
  return { name: '機關練習場・' + d.n, el: d.boss ? d.boss.el : 'wood', lv: 1, diff: 1, practice: true, drill: true, ready: !!d.ready, mech: d.mech, tip: d.tip, guide: d.how || ['消掉旁邊的珠子', '一次消除少 1 層', '數字歸零就解開'],
    waves: d.boss ? [[[d.boss.name, 4, [], 1, 'boss', { hp: Math.round(s.atk * d.boss.hp), atk: Math.round(atk * d.boss.atk), el: d.boss.el, bph: d.boss.bph }]]] : [[foe('森林狼', 'wood'), foe('水晶蛙', 'water')], [foe('樹精', 'wood'), foe('森林狼', 'fire'), foe('水晶蛙', 'water')]] };
}
function drillMenu() {
  if (!activeTeam()) { A.toast('請先到「隊伍編成」安排隊伍'); return; }
  var m = modal('<div class="ob-drill"><h3>機關練習場</h3><p>先在這裡熟悉盤面機關。沒有獎勵，也不會計入任何紀錄；敵人強度會配合你的隊伍。</p>' + DRILLS.map(function (d, i) {
    return '<button type="button" data-i="' + i + '"><b>' + esc(d.n) + '</b><small>' + esc(d.d) + '</small></button>';
  }).join('') + '<p class="who"><b>會解封的角色</b>　' + Object.keys(UNSEAL).map(function (k) { var L = K.unsealers.filter(function (x) { return x[1] === k; }); return L.length ? UNSEAL[k].n + '：' + L.map(function (x) { return esc(x[0]); }).join('、') : ''; }).filter(Boolean).join('　') + '</p><button type="button" class="x">關閉</button></div>');
  m.addEventListener('click', function (e) { var b = e.target.closest('.ob-drill button'); if (!b) return; m.remove(); if (b.dataset.i) K.startBattle(drillOpt(+b.dataset.i)); });
}
return { stageMech: stageMech, mechNames: mechNames, SKN: SKN, UNSEAL: UNSEAL, unseal: unseal, unsealText: unsealText, WALLS: WALLS, newWall: newWall, wallTurn: wallTurn, wallHelp: wallHelp, phaseCheck: phaseCheck, phaseCap: phaseCap, wantPlan: wantPlan, plan: plan, SKILLS: SKILLS, initSkills: initSkills, foeTurn: foeTurn, poisonHurt: poisonHurt, timeCut: timeCut, soak: soak, paintFoe: paintFoe, orbGain: orbGain, afflict: afflict, spread: spread, SPS: SPS, SHAPES: SHAPES, putArea: putArea, damage: damage, spAt: spAt, give: give, batch: batch, spGain: spGain, frames: frames, shapeSp: shapeSp, on: on, at: at, fixed: fixed, info: info, swap: swap, move: move, clear: clear, refill: refill, put: put, spawn: spawn, crack: crack, gain: gain, cleanse: cleanse, path: path, shuffle: shuffle, ensure: ensure, enter: enter, turnEnd: turnEnd, layer: layer, drillMenu: drillMenu, drillOpt: drillOpt, DRILLS: DRILLS };
};
