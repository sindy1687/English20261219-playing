/* 格子：占地、碰撞、尋路、配置檢查。朝向 d：0＝+x（畫面右下）、1＝+y（左下）、2＝−x（左上）、3＝−y（右上）。
 * 每一格的後方（x−1 或 y−1）不是店面，那一側就是牆；牆飾 d=0 掛在 y−1 那面、d=1 掛在 x−1 那面。門在第 S.door 排最外面的左後牆。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, V = [[1, 0], [0, 1], [-1, 0], [0, -1]], MEM = new WeakMap(), gm = 0; // gm＝1：用客人的角度看（不能走廚房和倉庫地板，規則 53）
  function cells(it) { if (it.of) return [[it.x, it.y]]; var s = C.fuSize(it.k, it.d), o = [], a, b; if (C.fu[it.k].hole) return it.d ? [[it.x + 1, it.y], [it.x, it.y + 1], [it.x + 1, it.y + 1]] : [[it.x, it.y], [it.x + 1, it.y], [it.x, it.y + 1]]; for (b = 0; b < s[1]; b++) for (a = 0; a < s[0]; a++) o.push([it.x + a, it.y + b]); return o; }
  /* 每次配置改變（S.lay 加 1）才重算 */
  function grid(S) {
    var g = MEM.get(S); if (g && g.lay === S.lay) return g;
    g = { lay: S.lay, W: S.W, H: S.H, open: C.land.mask(S), at: {}, id: {}, solid: new Uint8Array(S.W * S.H), dist: {}, memo: {}, no: C.econ.backMap(S) }; if (g.open) g.open.forEach(function (v, i) { if (!v) g.solid[i] = 1; });
    S.items.forEach(function (it) { g.id[it.id] = it; var f = C.fu[it.k]; if (f.flat || f.wall) return; cells(it).forEach(function (c) { var i = c[1] * S.W + c[0]; if (!f.walk) g.solid[i] = 1; g.at[i] = it; }); if (f.role === 'chair' && f.seat > 1) parts(it).forEach(function (p) { g.id[p.id] = p; }); });
    MEM.set(S, g); return g;
  }
  /* 坐好幾位的沙發：每一格當成一張椅子，編號是「家具編號~第幾格」，of＝原本的家具；fx＝正面那一格 */
  function parts(it) {
    var f = C.fu[it.k], o = [], i, x = it.x, y = it.y, one = function (x, y, d, n) { o.push({ id: it.id + '~' + o.length, of: it.id, k: it.k, x: x, y: y, d: d, fx: n || [x + V[d][0], y + V[d][1]] }); };
    if (!f.hole) { for (i = 0; i < f.seat; i++) one(it.d % 2 ? x + i : x, it.d % 2 ? y : y + i, it.d); return o; } var h = it.d ? [x, y] : [x + 1, y + 1]; if (it.d) { one(x + 1, y, 2, h); one(x, y + 1, 3, h); one(x + 1, y + 1, 2, h); } else { one(x, y, 0, h); one(x + 1, y, 1, h); one(x, y + 1, 0, h); } return o;
  }
  function base(it) { return it.of || it.id; }
  function memo(S, k, f) { var m = grid(S).memo; if (gm && grid(S).no) k = '*' + k; return k in m ? m[k] : m[k] = f(); } // 同一個配置只算一次；拿到的陣列不要直接修改
  /* 用誰的角度算路：who＝1 客人、0 員工，或直接給一位客人。客人已經在裡面（剛鋪上地板）就先照一般的路走出來。沒有設定時完全照舊 */
  function as(S, who, f) { if (!grid(S).no) return f(); var o = gm; gm = who === 0 || who === 1 ? who : mine(S, who); try { return f(); } finally { gm = o; } }
  function mine(S, a) { var o = gm, e, m, q, L; gm = 1; e = entry(S); m = dist(S, e[0], e[1]); q = a.sit && grid(S).id[a.ws || a.seat]; L = q ? spots(S, q) : [here(S, a)]; gm = o; return L.some(function (p) { return m[p[1] * S.W + p[0]] >= 0; }) ? 1 : 0; }
  function inside(S, x, y) { if (!(x >= 0 && y >= 0 && x < S.W && y < S.H)) return false; var m = grid(S).open; return !m || m[y * S.W + x] === 1; } // 是不是店面（還沒買的土地不算）
  function wall(S, x, y, d) { return inside(S, x, y) && !(d ? inside(S, x - 1, y) : inside(S, x, y - 1)); } // 這一格的左後（d=1）或右後（d=0）是不是牆
  function here(S, a) { var x = Math.round(a.x), y = Math.round(a.y); return inside(S, x, y) ? [x, y] : entry(S); } // 站在哪一格；還在門外就算門口
  function floor(x) { return x < 0 ? 0 : Math.floor((x + 1) / C.cfg.floors.gap); } // 第幾層：0＝一樓
  /* 樓梯：站在下面那座的正面，可以走到上面那座的正面，反過來也一樣。{格子編號: 格子編號} */
  function port(S) { return memo(S, 'port', function () { var o = {}, L = role(S, 'stair'); L.forEach(function (a) { if (C.fu[a.k].st !== 1) return; var b = L.filter(function (q) { return C.fu[q.k].st === -1 && floor(q.x) === floor(a.x) + 1; })[0], p = spots(S, a)[0], q = b && spots(S, b)[0]; if (!p || !q) return; p = p[1] * S.W + p[0]; q = q[1] * S.W + q[0]; o[p] = q; o[q] = p; }); return o; }); }
  function free(S, x, y) { if (!inside(S, x, y)) return false; var g = grid(S), i = y * S.W + x; return !g.solid[i] && !(gm && g.no && g.no[i]); }
  /* 從某一格走到每一格的距離（廣度優先），同一個配置只算一次 */
  function dist(S, x, y) {
    var g = grid(S), k = y * S.W + x, u = gm && g.no ? 'g' + k : k, m = g.dist[u]; if (m) return m; m = g.dist[u] = new Int16Array(S.W * S.H).fill(-1); if (!free(S, x, y)) return m; m[k] = 0; var pt = port(S);
    for (var q = [k], h = 0; h < q.length; h++) { var c = q[h], cx = c % S.W, cy = (c - cx) / S.W; for (var i = 0; i < 4; i++) { var nx = cx + V[i][0], ny = cy + V[i][1], n = ny * S.W + nx; if (free(S, nx, ny) && m[n] < 0) { m[n] = m[c] + 1; q.push(n); } } n = pt[c]; if (n !== undefined && m[n] < 0) { m[n] = m[c] + 1; q.push(n); } }
    return m;
  }
  function path(S, x, y, tx, ty) { // 回傳要走過的格子（不含起點）；走不到＝null
    var m = dist(S, tx, ty), o = []; if (!inside(S, x, y)) return null; if (x === tx && y === ty) return o; if (m[y * S.W + x] < 0) return null;
    var pt = port(S); while (x !== tx || y !== ty) { var now = m[y * S.W + x], u = pt[y * S.W + x]; if (u !== undefined && m[u] === now - 1) { x = u % S.W; y = (u - x) / S.W; o.push([x, y]); continue; } for (var i = 0; i < 4; i++) { var nx = x + V[i][0], ny = y + V[i][1]; if (inside(S, nx, ny) && m[ny * S.W + nx] === now - 1) { x = nx; y = ny; o.push([x, y]); break; } } }
    return o;
  }
  /* 使用這件家具時可以站的格子 */
  function spots(S, it) { return memo(S, 's' + it.id + it.x + ',' + it.y + ',' + it.d, function () { return spots_(S, it); }); }
  function spots_(S, it) {
    var f = C.fu[it.k], o = [], v = V[it.d]; if (it.of) return free(S, it.fx[0], it.fx[1]) ? [it.fx] : spots(S, grid(S).id[it.of]); // 沙發：從正面坐下；正面是桌子就從旁邊
    if (f.use === 'front' || f.use === 'both') { (f.use === 'both' ? [v, V[(it.d + 2) % 4]] : [v]).forEach(function (v) { cells(it).forEach(function (c) { if (free(S, c[0] + v[0], c[1] + v[1])) o.push([c[0] + v[0], c[1] + v[1]]); }); }); return o; }
    cells(it).forEach(function (c) { V.forEach(function (w) { var x = c[0] + w[0], y = c[1] + w[1]; if (free(S, x, y) && !o.some(function (p) { return p[0] === x && p[1] === y; })) o.push([x, y]); }); }); return o;
  }
  function staffSpots(S, it) { // 收銀員站的位置：背面優先，其次兩側，最後才是正面
    var o = [], b = (it.d + 2) % 4; [b, (it.d + 1) % 4, (it.d + 3) % 4, it.d].forEach(function (d) { var x = it.x + V[d][0], y = it.y + V[d][1]; if (free(S, x, y)) o.push([x, y]); }); return o;
  }
  function near(S, x, y, L) { var b = null, bd = 1e9; L.forEach(function (p) { var d = dist(S, p[0], p[1])[y * S.W + x]; if (d >= 0 && d < bd) { bd = d; b = p; } }); return b; } // 離 (x, y) 最近、走得到的一格
  function tableOf(S, ch) { return memo(S, 't' + ch.id + ch.x + ',' + ch.y + ',' + ch.d, function () { return tableOf_(S, ch); }); }
  function tableOf_(S, ch) { var x = ch.x + V[ch.d][0], y = ch.y + V[ch.d][1], t = inside(S, x, y) && grid(S).at[y * S.W + x]; return t && C.fu[t.k].role === 'table' ? t : null; } // 椅子面對的桌子
  function role(S, r) { return memo(S, 'r' + r, function () { var L = S.items.filter(function (it) { return C.fu[it.k].role === r; }); return r !== 'chair' || !L.some(function (it) { return C.fu[it.k].seat > 1; }) ? L : L.reduce(function (o, it) { return o.concat(C.fu[it.k].seat > 1 ? parts(it) : [it]); }, []); }); }
  function entry(S) { return [memo(S, 'entry', function () { for (var x = 0; x < S.W - 1 && !inside(S, x, S.door); x++); return x; }), S.door]; } // 大門：這一排最外面的格子
  function canPlace(S, it, skip) { // 回傳空字串＝可以放，否則是原因
    var f = C.fu[it.k], bad = '';
    if (!f || it.d < 0 || it.d >= (f.dirs || 1)) return '這個方向不能放';
    if (f.wall) {
      if (!wall(S, it.x, it.y, it.d)) return '要掛在牆上'; if (it.d && it.y === S.door && it.x === entry(S)[0]) return '這裡是門';
      return S.items.some(function (o) { return o.id !== skip && C.fu[o.k].wall && o.d === it.d && o.x === it.x && o.y === it.y; }) ? '這裡已經有牆飾' : '';
    }
    cells(it).forEach(function (c) {
      if (bad) return; if (!inside(S, c[0], c[1])) { bad = '超出店面'; return; } if (!f.flat && c[1] === S.door && c[0] === entry(S)[0]) { bad = '不能擋住門口'; return; }
      S.items.forEach(function (o) { var g = C.fu[o.k]; if (o.id === skip || g.wall || !!g.flat !== !!f.flat) return; if (cells(o).some(function (q) { return q[0] === c[0] && q[1] === c[1]; })) bad = '和' + g.name + '重疊'; });
    });
    return bad;
  }
  /* 收銀台的排隊格位：{ 收銀台: [[x, y]…] }，第 0 格就是結帳的位置，後面每一格都和前一格相鄰。完全由擺設算出來，不用存檔。
   * 盡量直直往外排，被擋住才轉彎；不佔門口、設備和洗手間的正面、收銀員站的位置，也不和別的隊伍共用 */
  function lines(S) { return as(S, 1, function () { return rows(S).reg; }); }
  /* 洗手間的隊伍：整間店共用一隊，從離門口最近的洗手間門口旁邊開始排，不佔門口正前方 */
  function wcLine(S) { return C.cfg.wc.line ? as(S, 1, function () { return rows(S).wc; }) : []; }
  function rows(S) { return memo(S, 'lines', function () {
    var o = {}, no = {}, soft = {}, e = entry(S), key = function (x, y) { return y * S.W + x; }, put = function (m, L) { L.forEach(function (p) { m[key(p[0], p[1])] = 1; }); }, Z = role(S, 'self'), T = role(S, 'register').concat(Z);
    put(no, [e, [e[0] + 1, e[1]]]); ['oven', 'bar', 'stove', 'stair', 'wc', 'basin', 'pass', 'sink', 'back', 'ware'].forEach(function (r) { role(S, r).forEach(function (it) { put(no, spots(S, it)); }); }); T.forEach(function (it) { put(no, spots(S, it).slice(0, 1).concat(Z.indexOf(it) < 0 ? staffSpots(S, it).slice(0, 1) : [])); }); role(S, 'micro').forEach(function (it) { put(no, spots(S, it)); }); ['chair', 'shelf'].forEach(function (r) { role(S, r).forEach(function (it) { put(soft, spots(S, it)); }); });
    var B, bv, n = C.cfg.queue.max; function start(a, d, v) {
      (function walk(L, d, v) { var c = v + L.length * 100, p = L[L.length - 1]; if (c > bv) { bv = c; B = L; } if (L.length >= n) return; [d, (d + 1) % 4, (d + 3) % 4].forEach(function (q, i) { var x = p[0] + V[q][0], y = p[1] + V[q][1]; if (!free(S, x, y) || no[key(x, y)] || L.some(function (z) { return z[0] === x && z[1] === y; })) return; walk(L.concat([[x, y]]), q, v - (i ? 12 : 0) - (soft[key(x, y)] ? 4 : 0)); }); })([a], d, v);
    }
    if (n) T.forEach(function (it) { var a = spots(S, it)[0]; B = null; bv = -1e9; if (!a) { o[it.id] = []; return; } n = Z.indexOf(it) < 0 ? C.cfg.queue.max : C.cfg.conv.self.max; start(a, it.d, 0); o[it.id] = B; put(no, B); });
    B = null; bv = -1e9; if (C.cfg.wc.line) { n = C.cfg.wc.line.max; var m = dist(S, e[0], e[1]), g = role(S, 'wc').map(function (it) { var p = near(S, e[0], e[1], spots(S, it)); return p && [m[key(p[0], p[1])], p, it.d]; }).filter(Boolean).sort(function (a, b) { return a[0] - b[0]; })[0]; if (g) V.forEach(function (v, q) { var x = g[1][0] + v[0], y = g[1][1] + v[1]; if (free(S, x, y) && !no[key(x, y)]) start([x, y], q, (q === g[2] ? 0 : -6) - (soft[key(x, y)] ? 4 : 0)); }); }
    return { reg: o, wc: B || [] };
  }); }
  /* 能不能營業：入口要走得到每一組桌椅、廚房設備和收銀台 */
  function check(S) {
    var e = entry(S), err = [], warn = [], m = dist(S, e[0], e[1]), ok = function (L) { return L.some(function (p) { return m[p[1] * S.W + p[0]] >= 0; }); }, seats = [], gok = function (it) { return reach(S, it, 1); }, by = function (it) { return grid(S).no && ok(spots(S, it)) ? '（客人不能走廚房和倉庫地板）' : ''; };
    if (!free(S, e[0], e[1])) err.push({ t: '門口被擋住了', ids: [] }); else if (grid(S).no && !as(S, 1, function () { return free(S, e[0], e[1]); })) err.push({ t: '門口鋪了廚房或倉庫地板，客人進不來', ids: [] });
    [['oven', '烤爐'], ['bar', '飲品吧台'], ['register', '收銀台'], ['stove', '魔法爐台'], ['self', '自助結帳機']].forEach(function (r) {
      var L = role(S, r[0]); if (!L.length && r[0] !== 'stove' && r[0] !== 'self' && (r[0] === 'register' ? C.biz.food(S) || !role(S, 'self').length : C.biz.food(S))) err.push({ t: '還沒有擺放' + r[1], ids: [] }); L.forEach(function (it) { if (r[0] === 'register' || r[0] === 'self' ? !gok(it) : !ok(spots(S, it))) err.push({ t: r[1] + '的正面走不到' + (r[0] === 'register' || r[0] === 'self' ? by(it) : ''), ids: [it.id] }); });
    });
    var some = {}; role(S, 'chair').forEach(function (c) { if (c.of && tableOf(S, c)) some[c.of] = 1; });
    role(S, 'chair').forEach(function (c) { if (C.line.holds(S, c)) { if (!gok(c) && !some[base(c)]) { some[base(c)] = 1; warn.push({ t: '等候區有椅子走不到，客人不會坐', ids: [base(c)] }); } return; } var t = tableOf(S, c); if (!t) { if (some[c.of]) return; if (c.of) some[c.of] = 1; return warn.push({ t: '有椅子沒有面對桌子，客人不會坐', ids: [base(c)] }); } if (!gok(c)) return err.push({ t: '有椅子走不到' + by(c), ids: [base(c)] }); if (!ok(spots(S, t))) return err.push({ t: '有桌子走不到，無法送餐', ids: [t.id] }); seats.push(c); });
    role(S, 'stair').forEach(function (it) { if (!ok(spots(S, it))) err.push({ t: C.fu[it.k].name + '走不到', ids: [it.id] }); });
    role(S, 'shelf').forEach(function (it) { if (inner(S, it) ? !ok(spots(S, it)) : !gok(it)) warn.push({ t: C.fu[it.k].name + (C.fu[it.k].use === 'both' ? '前後兩面都' : '的正面') + '走不到，客人拿不到商品' + by(it), ids: [it.id] }); });
    role(S, 'pass').forEach(function (it) { if (!ok(spots(S, it))) warn.push({ t: C.fu[it.k].name + '前後兩面都走不到，餐點會照原本的方式送', ids: [it.id] }); });
    ['sink', 'back', 'ware'].forEach(function (r) { role(S, r).forEach(function (it) { if (!ok(spots(S, it))) warn.push({ t: C.fu[it.k].name + '的正面走不到，餐具不能循環使用', ids: [it.id] }); }); });
    ['wc', 'basin'].forEach(function (r) { role(S, r).forEach(function (it) { if (!gok(it)) warn.push({ t: C.fu[it.k].name + '的正面走不到，客人不會去' + by(it), ids: [it.id] }); }); });
    ['basket', 'micro'].forEach(function (r) { role(S, r).forEach(function (it) { if (C.cfg.conv && !gok(it)) warn.push({ t: C.fu[it.k].name + '走不到，客人不會用' + by(it), ids: [it.id] }); }); });
    if (C.cfg.queue) { var qn = lines(S); role(S, 'register').concat(role(S, 'self')).forEach(function (it) { var n = qn[it.id].length, m = C.fu[it.k].role === 'self' ? C.cfg.conv.self.max : C.cfg.queue.max; if (n && n < m) warn.push({ t: C.fu[it.k].name + '前面只排得下 ' + n + ' 位客人，旁邊多留一些空格可以排 ' + m + ' 位', ids: [it.id], q: 1 }); }); }
    if (C.cfg.wc.line && role(S, 'wc').some(gok)) { var wn = wcLine(S).length; if (wn < C.cfg.wc.line.max) warn.push({ t: wn ? '洗手間旁邊只排得下 ' + wn + ' 位客人，多留一些空格可以排 ' + C.cfg.wc.line.max + ' 位' : '洗手間旁邊沒有地方排隊，客滿時客人會先不去', ids: [], q: 1 }); }
    if (!seats.length && !err.length && C.biz.food(S)) err.push({ t: '至少要有一張椅子面對桌子', ids: [] });
    return { ok: !err.length, err: err, warn: warn, seats: seats };
  }
  /* 擺了（或移動了）這一件之後，會不會讓原本走得到的地方變成走不到；回傳原因，不會＝空字串 */
  var GUEST = { register: 1, self: 1, chair: 1, shelf: 1, wc: 1, basin: 1, basket: 1, micro: 1 }; // 客人自己要走到的設備
  function inner(S, it) { return C.fu[it.k].role !== 'shelf' ? !GUEST[C.fu[it.k].role] : !!(S.shop && S.shop.shelf) && (C.rset.shut(S, it.id) || C.rset.use(S, it.id) === 2); } // 只有員工要走到的：廚房設備、備貨櫃
  function reach(S, it, who) { return as(S, who === undefined ? inner(S, it) ? 0 : 1 : who, function () { var e = entry(S), m = dist(S, e[0], e[1]); return spots(S, it).some(function (p) { return m[p[1] * S.W + p[0]] >= 0; }); }); } // 從門口走不走得到
  function stuck(S) { var o = {}; S.items.forEach(function (it) { var r = C.fu[it.k].role; if (!r || r === 'chair' && !(C.fu[it.k].seat > 1 ? parts(it) : [it]).some(function (c) { return tableOf(S, c); })) return; if (!reach(S, it)) o[it.id] = it.k; }); return o; }
  function blocks(S, it) {
    var f = C.fu[it.k], T, a, b, k; if (f.flat || f.wall || f.walk) return ''; T = { W: S.W, H: S.H, door: S.door, land: S.land, lay: 1, zones: S.zones, zb: S.zb, race: S.race, shop: S.shop, items: S.items.filter(function (o) { return o.id !== it.id; }).concat([it]) }; a = memo(S, 'stuck', function () { return stuck(S); }); b = stuck(T);
    k = Object.keys(b).filter(function (i) { return i !== it.id && !(i in a); }); return k.length ? '會擋住通往' + C.fu[b[k[0]]].name + '的路' : '';
  }
  function seats(S) { var g = grid(S); if (!g.seats) g.seats = check(S).seats; return g.seats; }
  C.grid = { as: as, reach: reach, parts: parts, base: base, lines: lines, wcLine: wcLine, stuck: stuck, floor: floor, port: port, wall: wall, here: here, blocks: blocks, V: V, memo: memo, get: grid, cells: cells, inside: inside, free: free, dist: dist, path: path, spots: spots, staffSpots: staffSpots, near: near, tableOf: tableOf, role: role, entry: entry, canPlace: canPlace, check: check, seats: seats };
})(typeof window !== 'undefined' ? window : globalThis);
