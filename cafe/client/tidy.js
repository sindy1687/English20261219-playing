/* 一鍵分區佈置：把一樓「已經擺出來」的家具重新排成廚房、倉庫、內用、購物、花店。
 * 只算出每件家具的新位置，不買、不收、不賣；牆飾、樓梯、樓上都不動。真正能不能套用由 econ.layout 檢查（雲端用同一段規則再檢查一次）。 */
(function (G) {
  'use strict';
  var C = G.CAFE, R = C.grid, V = R.V, D = G.document, pre = null, undo = null, tiles = true, arrows = false;
  var SIGN = { 'sign-kitchen': 'kitchen', 'sign-depot': 'depot', 'sign-dine': 'dine', 'sign-shop': 'shop', 'sign-sale': 'shop', 'sign-pair': 'shop', 'sign-flower': 'flower' };
  function big(S) { var f = C.land.frame(S, 0); return f[2] >= 12 && f[3] >= 12; }
  function kind(k) { // 這件家具屬於哪一區
    var f = C.fu[k], t = f.shelf && f.shelf.take; if (f.role === 'register' || f.cat === 'till') return 'till'; if (f.role === 'table' || f.role === 'chair') return 'dine'; if (f.role === 'oven' || f.role === 'bar' || f.role === 'stove') return 'cook';
    if (t) return t[0] === 'flower' || t[0] === 'magic' || t.indexOf('magic') >= 0 ? 'flower' : 'shop'; if (k === 'pantry' || f.cat === 'depot') return 'depot'; if (f.cat === 'kitchen') return 'side'; return f.cat; // side＝流理台、冰箱這類；part、wc、sign、deco、live
  }
  var ORDER = { cake: 0, bread: 1, snack: 2, gift: 3, fresh: 4, drink: 5, cold: 5, flower: 6, magic: 7 };
  /* 照一組參數排一次。排不下就回傳 null */
  function lay(S, o) {
    var f = C.land.frame(S, 0), w = f[2], h = f[3], e = R.entry(S), T = { W: S.W, H: S.H, door: S.door, land: S.land, lay: 1, items: [], bag: S.bag }, occ = {}, keep = {}, own = {}, bad = 0, zone = {}, L = big(S);
    var move = S.items.filter(function (it) { var q = C.fu[it.k]; return !R.floor(it.x) && !q.wall && !q.st && !(q.role === 'chair' && (q.seat > 1 || C.line.holds(S, it))); }), id = {}; move.forEach(function (it) { id[it.id] = 1; }); T.items = S.items.filter(function (it) { return !id[it.id]; });
    function key(x, y) { return x + ',' + y; } function open(x, y) { return R.inside(S, x, y) && x < C.cfg.floors.gap - 1 && !occ[key(x, y)]; }
    T.items.forEach(function (it) { if (C.fu[it.k].wall || R.floor(it.x)) return; R.cells(it).forEach(function (c) { occ[key(c[0], c[1])] = 1; keep[key(c[0] + V[it.d][0], c[1] + V[it.d][1])] = 1; }); });
    [[0, 0], [1, 0], [2, 0]].forEach(function (v) { keep[key(e[0] + v[0], e[1])] = 1; });
    function ok() { var m = R.dist(T, e[0], e[1]); return T.items.every(function (it) { var q = C.fu[it.k].role; return !q || R.spots(T, it).some(function (p) { return m[p[1] * T.W + p[0]] >= 0; }); }); }
    /* 放一組：全部放得下、不擋路，才算數 */
    function put(G) {
      var c = [], y = G.every(function (it) { var q = C.fu[it.k], n = R.cells(it); c = c.concat(n); return it.d < (q.dirs || 1) && n.every(function (p) { return open(p[0], p[1]) && !keep[key(p[0], p[1])]; }) && (q.use !== 'front' && q.use !== 'both' || n.every(function (p) { return open(p[0] + V[it.d][0], p[1] + V[it.d][1]); })) && (q.use !== 'both' || n.every(function (p) { return open(p[0] - V[it.d][0], p[1] - V[it.d][1]); })); }); if (!y) return false;
      G.forEach(function (it) { T.items.push(it); }); T.lay++; if (!ok()) { T.items.length -= G.length; T.lay++; return false; }
      c.forEach(function (p) { occ[key(p[0], p[1])] = 1; }); G.forEach(function (it) { own[it.id] = it; var q = C.fu[it.k]; if (q.use === 'front' || q.use === 'both') R.cells(it).forEach(function (p) { keep[key(p[0] + V[it.d][0], p[1] + V[it.d][1])] = 1; if (q.use === 'both' || q.role === 'register') keep[key(p[0] - V[it.d][0], p[1] - V[it.d][1])] = 1; }); }); return true;
    }
    /* 從分數最低的位置開始試 */
    function best(it, dirs, cost) { var o = [], x, y, i; for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (open(x, y) && !keep[key(x, y)]) for (i = 0; i < dirs.length; i++) if (dirs[i] < (C.fu[it.k].dirs || 1)) { var c = cost(x, y, dirs[i]); if (c !== null) o.push([c, x, y, dirs[i]]); } o.sort(function (a, b) { return a[0] - b[0] || a[2] - b[2] || a[1] - b[1]; }); for (i = 0; i < o.length; i++) if (put([{ id: it.id, k: it.k, x: o[i][1], y: o[i][2], d: o[i][3] }])) { if (o[i][0] >= 60) bad += 4; return true; } return false; }
    function inz(z, x, y) { z = zone[z]; return !!z && x >= z[0] && y >= z[1] && x < z[0] + z[2] && y < z[1] + z[3]; }
    function edge(x, y) { return (R.wall(S, x, y, 0) ? 1 : 0) + (R.wall(S, x, y, 1) ? 1 : 0); }
    /* 分組 */
    var P = {}; move.forEach(function (it) { if (C.fu[it.k].flat) { (P.flat = P.flat || []).push(it); return; } var k = kind(it.k); (P[k] = P[k] || []).push(it); }); function all(k) { return P[k] || []; }
    function len(L) { return L.reduce(function (n, it) { return n + Math.max.apply(null, C.fu[it.k].size); }, 0); }
    var tabs = all('dine').filter(function (it) { return C.fu[it.k].role === 'table'; }), ch = all('dine').filter(function (it) { return C.fu[it.k].role === 'chair'; }), sets = tabs.map(function (t) { return { t: t, c: ch.filter(function (c) { return R.tableOf(S, c) === t; }) }; }), lone = ch.filter(function (c) { return !R.tableOf(S, c); });
    /* 區域 */
    var needK = len(all('cook')) + len(all('side')), kw = L ? Math.max(4, Math.min(w - 5, needK + 1)) : w, ky = 3, dep = L ? 4 : 3, shops = all('shop').concat(all('flower')), sd = tabs.length * 12 + 4, ss = shops.length * 7 + all('till').length * 3 + 6, b = Math.max(4, Math.min(w - (L ? 5 : 3), Math.round(w * sd / (sd + ss)) + o.shift));
    zone.kitchen = [0, 0, kw, ky]; if (L) zone.depot = [kw, 0, w - kw, dep]; zone.dine = [0, ky, b, h - ky]; zone.shop = [b, dep, w - b, h - dep];
    if (L && all('flower').length) { var row = Math.max(1, Math.floor((w - b - 1) / 2)), fh = Math.min(h - dep - 4, Math.ceil(all('flower').length / row) * 3); zone.shop[3] -= fh; zone.flower = [b, h - fh, w - b, fh]; }
    /* 廚房：沿著後面的牆排一排，不夠再排第二排 */
    function rowCost(z, step) { return function (x, y, d) { var a = zone[z]; return (inz(z, x, y) ? 0 : 60) + (y - a[1]) % step * 8 + (y - a[1]) * 3 + Math.abs(x - a[0]) * .5 + (d === 1 ? 0 : 9); }; }
    var K = all('cook').concat(all('side')); if (!K.every(function (it) { return best(it, C.fu[it.k].role ? [1, 0] : [1, 0], rowCost('kitchen', 3)); })) return null;
    /* 收銀台：在內用和購物中間，離門近 */
    var till = all('till').filter(function (it) { return C.fu[it.k].role; }), props = all('till').filter(function (it) { return !C.fu[it.k].role; }), tx = b, ty = Math.min(h - 3, Math.max(dep + 1, e[1]));
    if (!till.every(function (it, i) { return best(it, [1, 0], function (x, y, d) { return Math.abs(x - tx - i) * 2 + Math.abs(y - ty) * 3 + (x < b ? 6 : 0) + (d === 1 ? 0 : 5) + (y < dep ? 12 : 0); }); })) return null;
    /* 桌椅：一張桌子和它的椅子一起放 */
    sets.forEach(function (s) { var t = C.fu[s.t.k], n = (t.size[0] + t.size[1]) * 2; while (lone.length && s.c.length < Math.min(2, n)) s.c.push(lone.shift()); }); if (o.full) sets.forEach(function (s) { var t = C.fu[s.t.k], n = Math.min(4, (t.size[0] + t.size[1]) * 2 - 1); while (lone.length && s.c.length < n) s.c.push(lone.shift()); }); sets.sort(function (p, q) { return q.c.length - p.c.length || C.fu[q.t.k].size[0] - C.fu[p.t.k].size[0]; });
    function group(s, x, y, d, swap) { // 椅子先放桌子左右兩側，再放上下
      var q = C.fuSize(s.t.k, d), side = [[], [], [], []], i, G = [{ id: s.t.id, k: s.t.k, x: x, y: y, d: d }], used = [0, 0, 0, 0], ord = swap ? [1, 3, 0, 2] : [0, 2, 1, 3]; for (i = 0; i < q[1]; i++) { side[0].push([x - 1, y + i]); side[2].push([x + q[0], y + i]); } for (i = 0; i < q[0]; i++) { side[1].push([x + i, y - 1]); side[3].push([x + i, y + q[1]]); }
      var c = s.c.slice().sort(function (a, b) { return (C.fu[a.k].dirs || 1) - (C.fu[b.k].dirs || 1); }); for (i = 0; i < c.length; i++) { var n = C.fu[c[i].k].dirs || 1, z = ord.filter(function (d) { return d < n && used[d] < side[d].length; }).sort(function (a, b) { return used[a] - used[b] || ord.indexOf(a) - ord.indexOf(b); })[0]; if (z === undefined) return null; var p = side[z][used[z]++]; G.push({ id: c[i].id, k: c[i].k, x: p[0], y: p[1], d: z }); } return G;
    }
    var spread = o.gap, cx = b / 2 - .5, cy = ky + (h - ky) / 2; if (!sets.every(function (s) {
      var N = C.fu[s.t.k].dirs || 1, A = [], x, y, d, sw; for (y = 0; y < h; y++) for (x = 0; x < w; x++) for (d = 0; d < N; d++) for (sw = 0; sw < 2; sw++) { var q = group(s, x, y, d, sw); if (!q) continue; var x0 = 99, y0 = 99, x1 = -1, y1 = -1; q.forEach(function (it) { R.cells(it).forEach(function (c) { x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0]); y1 = Math.max(y1, c[1]); }); }); if (x0 < 0 || y0 < 0) continue; var near = 0, i, j; for (j = y0 - 1; j <= y1 + 1; j++) for (i = x0 - 1; i <= x1 + 1; i++) if (occ[key(i, j)]) near++; if (near && spread) near += 20;
        A.push([(x0 >= 0 && inz('dine', x0, y0) && inz('dine', x1, y1) ? 0 : 60) + near * 4 + (x0 % (x1 - x0 + 2) ? 3 : 0) + ((y0 - ky) % (y1 - y0 + 2) ? 3 : 0) + (Math.abs((x0 + x1) / 2 - cx) + Math.abs((y0 + y1) / 2 - cy)) * .6 + sw * 2, q]); }
      A.sort(function (p, q) { return p[0] - q[0]; }); for (d = 0; d < A.length; d++) if (put(A[d][1])) { if (A[d][0] >= 60) bad += 6; else if (A[d][0] >= 20) bad += 1; return true; } return false;
    })) return null;
    /* 貨架：正面朝左下，一排一排，中間留走道 */
    shops.sort(function (p, q) { return ORDER[C.fu[p.k].shelf.take[0]] - ORDER[C.fu[q.k].shelf.take[0]] || C.fu[q.k].size[1] - C.fu[p.k].size[1]; });
    if (!shops.every(function (it) { var z = zone.flower && kind(it.k) === 'flower' ? 'flower' : 'shop', a = zone[z]; return best(it, [1, 0], function (x, y, d) { return (inz(z, x, y) && x + C.fuSize(it.k, d)[0] <= a[0] + a[2] ? 0 : 60) + (y - a[1]) % o.step * 7 + (y - a[1]) * 2 + (x - a[0]) * .4 + (x === a[0] ? 3 : 0) + (z === 'shop' && till.length && w - b > 4 && x < a[0] + 2 ? 24 : 0) + (d === 1 ? 0 : 14); }); })) return null;
    /* 洗手間：左邊靠牆，離門遠一點；洗手台在旁邊 */
    var wc = all('wc').sort(function (p, q) { return (C.fu[q.k].role === 'wc') - (C.fu[p.k].role === 'wc') || (C.fu[q.k].role ? 1 : 0) - (C.fu[p.k].role ? 1 : 0); }), wa = null; if (!wc.every(function (it) { var r = C.fu[it.k].role; return best(it, [0, 1], function (x, y, d) { return (R.wall(S, x, y, d ? 0 : 1) ? 0 : 10) + (wa ? (Math.abs(x - wa[0]) + Math.abs(y - wa[1])) * 2 : (h - 1 - y) + x * 1.5 + (Math.abs(y - e[1]) < 2 ? 9 : 0)); }) && ((wa = wa || r === 'wc' && [own[it.id].x, own[it.id].y] || wa), true); })) return null;
    /* 倉庫用品、收銀小物、招牌、隔間、裝飾 */
    var dz = L ? 'depot' : 'kitchen'; if (!all('depot').every(function (it) { return best(it, [1, 0], function (x, y, d) { var a = zone[dz]; return (inz(dz, x, y) ? 0 : 60) - edge(x, y) * 4 + (y - a[1]) * 2 + (a[0] + a[2] - x) * .5 + (d === 1 ? 0 : 3); }); })) return null;
    var tc = till.length ? own[till[0].id] : { x: b, y: ty }; if (!props.every(function (it) { return best(it, [1, 0], function (x, y) { return Math.abs(x - tc.x) + Math.abs(y - tc.y); }); })) return null;
    var line = L ? dep - 1 : -1, mid = kw + (w - kw) / 2; if (!all('part').sort(function (p, q) { return (C.fu[q.k].walk ? 1 : 0) - (C.fu[p.k].walk ? 1 : 0); }).every(function (it) { return best(it, [1, 0], function (x, y, d) { return line >= 0 ? (y === line && x >= kw && d === 1 ? 0 : 60) + Math.abs(x + .5 - mid) + Math.abs(y - line) * 3 : (d ? 0 : 5) + (h - y) + Math.abs(x - w / 2) * .2; }); })) return null;
    if (!all('sign').every(function (it) { var z = SIGN[it.k], a = zone[z] || (z === 'depot' ? zone.kitchen : z === 'flower' ? zone.shop : null), p = a ? [z === 'depot' ? a[0] + a[2] - 2 : a[0] + 1, z === 'dine' ? a[1] + 1 : a[1] + a[3] - 1] : [e[0] + 1, e[1] + 1]; return best(it, [1, 0], function (x, y) { return Math.abs(x - p[0]) + Math.abs(y - p[1]); }); })) return null;
    var dc = []; if (!all('deco').concat(all('live')).every(function (it) { return best(it, [1, 0], function (x, y) { var n = 0; dc.forEach(function (q) { var g = Math.abs(q[0] - x) + Math.abs(q[1] - y); if (g < 3) n += 3 - g; }); return (edge(x, y) ? 0 : x === w - 1 || y === h - 1 ? 4 : 12) + (inz('dine', x, y) ? 0 : 5) + n * 3; }) && (dc.push([own[it.id].x, own[it.id].y]), true); })) return null;
    if (lone.length && !lone.every(function (it) { bad += 3; return best(it, [0, 1], function (x, y) { return (edge(x, y) ? 0 : 8) + (inz('dine', x, y) ? 0 : 5); }); })) return null;
    /* 地毯：鋪在桌子下面；地毯不擋路，只是不能互相重疊 */
    var fo = {}; T.items.forEach(function (it) { if (C.fu[it.k].flat && !R.floor(it.x)) R.cells(it).forEach(function (c) { fo[key(c[0], c[1])] = 1; }); });
    if (!all('flat').every(function (it) { var B = null, x, y, d; for (y = 0; y < h; y++) for (x = 0; x < w; x++) for (d = 0; d < (C.fu[it.k].dirs || 1); d++) { var c = R.cells({ k: it.k, x: x, y: y, d: d }); if (!c.every(function (p) { return R.inside(S, p[0], p[1]) && p[0] < w && !fo[key(p[0], p[1])]; })) continue; var v = c.reduce(function (n, p) { var i = T.items.filter(function (q) { return C.fu[q.k].role === 'table' && R.cells(q).some(function (u) { return u[0] === p[0] && u[1] === p[1]; }); }).length; return n - i * 5 - (inz('dine', p[0], p[1]) ? 1 : 0); }, 0) + Math.abs(x - cx) * .1 + Math.abs(y - cy) * .1; if (!B || v < B[0]) B = [v, x, y, d, c]; } if (!B) return false; B[4].forEach(function (p) { fo[key(p[0], p[1])] = 1; }); own[it.id] = { id: it.id, k: it.k, x: B[1], y: B[2], d: B[3] }; return true; })) return null;
    if (C.cfg.queue) { var qn = R.lines(T); Object.keys(qn).forEach(function (k) { bad += (C.cfg.queue.max - qn[k].length) * .5; }); if (C.cfg.wc.line && R.role(T, 'wc').length) bad += (C.cfg.wc.line.max - R.wcLine(T).length) * .25; } // 收銀台前面排得下越多人越好
    var Z = []; ['kitchen', 'depot', 'dine', 'shop', 'flower'].forEach(function (k) { var a = zone[k]; if (a && a[2] > 0 && a[3] > 0) Z.push([k].concat(a)); });
    return { L: move.map(function (it) { var q = own[it.id]; return [it.id, q.x, q.y, q.d]; }), Z: (S.zones || []).filter(function (z) { return R.floor(z[1]) > 0; }).concat(Z).slice(0, C.cfg.zoneMax), bad: bad };
  }
  /* 換幾組參數，挑最整齊、而且規則檢查合格的一份 */
  function plan(S) {
    var B = null, t0 = Date.now(), O = []; [0, 1, -1, 2, -2].forEach(function (s) { O.push({ shift: s, step: 3, gap: 1, full: 1 }); }); [0, 2, -2].forEach(function (s) { O.push({ shift: s, step: 3, gap: 0 }, { shift: s, step: 2, gap: 0 }); });
    for (var i = 0; i < O.length; i++) { var r = lay(S, O[i]); if (r && (!B || r.bad < B.bad) && !C.econ.layout(S, r.L, r.Z, true)) B = r; if (B && (!B.bad || Date.now() - t0 > 1200)) break; if (Date.now() - t0 > 4000) break; } return B;
  }
  /* ---------- 畫面 ---------- */
  function app() { return C.app.S; }
  function lim() { return C.app.vis() || C.co.on(); }
  function ready() { return !!C.cfg.tidy && (!C.cloud.on() || C.rv >= 12) && !lim(); }
  function show(r) { var S = app(), q = {}; r.L.forEach(function (a) { q[a[0]] = a; }); pre = { r: r, of: S, lay: S.lay, S: Object.assign({}, S, { lay: S.lay + 1e6 + (tiles ? 1 : 0), items: S.items.map(function (it) { var a = q[it.id]; return a ? { id: it.id, k: it.k, x: a[1], y: a[2], d: a[3] } : it; }) }) }; if (tiles) pre.S.zones = r.Z; }
  function start() {
    if (!ready()) return; var S = app(); if (S.guests.length) return C.ui.tip('客人離開後才能佈置', 1); C.build.drop(); C.ui.floor(0); var r = plan(S); if (!r) return C.ui.modal('排不下', '<p class="hint">店裡的家具太多，自動佈置留不出走道，所以什麼都沒有改。可以先收起幾件家具，或擴建店面後再試。</p>', '', '<button class="b go" data-a="shut">知道了</button>'); show(r); C.build.draw();
  }
  function bar() { return '<p class="em ti"><b>預覽中，還沒有改變</b><br>只會重新擺放一樓的家具，不花錢；牆飾、樓梯和背包裡的家具不動。</p><div class="tb"><button class="b" data-a="ti-tile">' + (tiles ? '☑' : '☐') + ' 一起鋪分區地板</button><button class="b" data-a="ti-no">取消</button><button class="b go" data-a="ti-ok">套用</button></div>'; }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function now(S, L) { var g = R.get(S).id; return L.map(function (a) { var it = g[a[0]]; return it ? [it.id, it.x, it.y, it.d] : null; }); }
  function canUndo() { return !!undo && !lim() && undo.name === app().name && same(now(app(), undo.after), undo.after) && same(app().zones || [], undo.z2); } // 套用後又自己搬過，就不能復原
  function act(a) {
    var S = app(), e, r; if (a === 'ti-go') return start(); if (a === 'ti-way') { arrows = !arrows; C.build.draw(); return ways(); }
    if (a === 'ti-un') { if (!canUndo()) return; e = C.app.act('layout', undo.before, undo.z1); if (e) return C.ui.tip(e, 1); undo = null; C.snd.play('put'); C.ui.tip('已經復原成原本的擺法'); C.app.save(); return C.build.redraw(); }
    if (!pre) return; if (a === 'ti-tile') { tiles = !tiles; show(pre.r); return C.build.draw(); } r = pre.r; if (a === 'ti-ok') { if (pre.of !== S || pre.lay !== S.lay) { drop(); return C.ui.tip('店裡的擺設已經改變，請再按一次一鍵佈置', 1); }
      var u = { name: S.name, before: now(S, r.L), after: r.L, z1: JSON.parse(JSON.stringify(S.zones || [])) }; e = C.app.act('layout', r.L, tiles ? r.Z : 0); if (e) { drop(); C.build.redraw(); return C.ui.tip(e, 1); } u.z2 = JSON.parse(JSON.stringify(S.zones || [])); undo = u; C.snd.play('put'); C.ui.tip('佈置好了！不喜歡可以按「復原」'); C.app.save(); }
    drop(); C.build.redraw();
  }
  function drop() { pre = null; }
  function view(S) { if (pre && (pre.of !== S || pre.lay !== S.lay)) drop(); return pre ? pre.S : S; }
  /* 動線：門口走到收銀台、桌子、貨架的路，每一格一個箭頭 */
  function routes(S) { return R.as(S, 1, function () { return routes_(S); }); } // 客人走的路：會繞過廚房和倉庫地板
  function routes_(S) { var e = R.entry(S), o = {}, m = R.dist(S, e[0], e[1]); ['register', 'table', 'shelf'].forEach(function (r, n) { R.role(S, r).forEach(function (it) { if (R.floor(it.x)) return; var p = R.near(S, e[0], e[1], R.spots(S, it)), q = p && R.path(S, e[0], e[1], p[0], p[1]), a = e; (q || []).forEach(function (c) { var k = a[0] + ',' + a[1]; if (!o[k] && !R.floor(c[0])) o[k] = [a[0], a[1], c[0] - a[0], c[1] - a[1], n]; a = c; }); }); }); return Object.keys(o).map(function (k) { return o[k]; }); }
  var wk = ""; function ways() { var on = arrows && C.build.on(), s = on && view(app()), k = on ? s.name + s.lay + C.view.floor() : ""; if (k === wk) return; wk = k; C.view.ways(on && !C.view.floor() ? routes(s) : []); }
  C.tidy = { plan: plan, big: big, kind: kind, routes: routes, view: view, act: act, bar: bar, drop: drop, on: function () { return !!pre; }, ready: ready, ways: ways, btn: function () { return (ready() ? '<button data-a="ti-go" class="tg">一鍵佈置</button>' + (canUndo() ? '<button data-a="ti-un">復原</button>' : '') : '') + '<button data-a="ti-way"' + (arrows ? ' class="on"' : '') + '>動線</button>'; } };
})(typeof window !== 'undefined' ? window : globalThis);
