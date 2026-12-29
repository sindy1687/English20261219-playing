/* 格子：占地、碰撞、尋路、配置檢查。朝向 d：0＝+x（畫面右下）、1＝+y（左下）、2＝−x（左上）、3＝−y（右上）。
 * 牆在 x=0 和 y=0 兩邊；牆飾 d=0 掛在 y=0 那面牆（x 是位置），d=1 掛在 x=0 那面牆（y 是位置）。門在 x=0 那面牆的 S.door。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, V = [[1, 0], [0, 1], [-1, 0], [0, -1]], MEM = new WeakMap();
  function cells(it) { var s = C.fuSize(it.k, it.d), o = [], a, b; for (b = 0; b < s[1]; b++) for (a = 0; a < s[0]; a++) o.push([it.x + a, it.y + b]); return o; }
  /* 每次配置改變（S.lay 加 1）才重算 */
  function grid(S) {
    var g = MEM.get(S); if (g && g.lay === S.lay) return g;
    g = { lay: S.lay, W: S.W, H: S.H, at: {}, id: {}, solid: new Uint8Array(S.W * S.H), dist: {}, memo: {} };
    S.items.forEach(function (it) { g.id[it.id] = it; var f = C.fu[it.k]; if (f.flat || f.wall) return; cells(it).forEach(function (c) { var i = c[1] * S.W + c[0]; g.solid[i] = 1; g.at[i] = it; }); });
    MEM.set(S, g); return g;
  }
  function memo(S, k, f) { var m = grid(S).memo; return k in m ? m[k] : m[k] = f(); } // 同一個配置只算一次；拿到的陣列不要直接修改
  function inside(S, x, y) { return x >= 0 && y >= 0 && x < S.W && y < S.H; }
  function free(S, x, y) { return inside(S, x, y) && !grid(S).solid[y * S.W + x]; }
  /* 從某一格走到每一格的距離（廣度優先），同一個配置只算一次 */
  function dist(S, x, y) {
    var g = grid(S), k = y * S.W + x, m = g.dist[k]; if (m) return m; m = g.dist[k] = new Int16Array(S.W * S.H).fill(-1); if (!free(S, x, y)) return m; m[k] = 0;
    for (var q = [k], h = 0; h < q.length; h++) { var c = q[h], cx = c % S.W, cy = (c - cx) / S.W; for (var i = 0; i < 4; i++) { var nx = cx + V[i][0], ny = cy + V[i][1], n = ny * S.W + nx; if (free(S, nx, ny) && m[n] < 0) { m[n] = m[c] + 1; q.push(n); } } }
    return m;
  }
  function path(S, x, y, tx, ty) { // 回傳要走過的格子（不含起點）；走不到＝null
    var m = dist(S, tx, ty), o = []; if (!inside(S, x, y)) return null; if (x === tx && y === ty) return o; if (m[y * S.W + x] < 0) return null;
    while (x !== tx || y !== ty) { var now = m[y * S.W + x]; for (var i = 0; i < 4; i++) { var nx = x + V[i][0], ny = y + V[i][1]; if (inside(S, nx, ny) && m[ny * S.W + nx] === now - 1) { x = nx; y = ny; o.push([x, y]); break; } } }
    return o;
  }
  /* 使用這件家具時可以站的格子 */
  function spots(S, it) { return memo(S, 's' + it.id + it.x + ',' + it.y + ',' + it.d, function () { return spots_(S, it); }); }
  function spots_(S, it) {
    var f = C.fu[it.k], o = [], v = V[it.d];
    if (f.use === 'front') { cells(it).forEach(function (c) { if (free(S, c[0] + v[0], c[1] + v[1])) o.push([c[0] + v[0], c[1] + v[1]]); }); return o; }
    cells(it).forEach(function (c) { V.forEach(function (w) { var x = c[0] + w[0], y = c[1] + w[1]; if (free(S, x, y) && !o.some(function (p) { return p[0] === x && p[1] === y; })) o.push([x, y]); }); }); return o;
  }
  function staffSpots(S, it) { // 收銀員站的位置：背面優先，其次兩側，最後才是正面
    var o = [], b = (it.d + 2) % 4; [b, (it.d + 1) % 4, (it.d + 3) % 4, it.d].forEach(function (d) { var x = it.x + V[d][0], y = it.y + V[d][1]; if (free(S, x, y)) o.push([x, y]); }); return o;
  }
  function near(S, x, y, L) { var b = null, bd = 1e9; L.forEach(function (p) { var d = dist(S, p[0], p[1])[y * S.W + x]; if (d >= 0 && d < bd) { bd = d; b = p; } }); return b; } // 離 (x, y) 最近、走得到的一格
  function tableOf(S, ch) { return memo(S, 't' + ch.id + ch.x + ',' + ch.y + ',' + ch.d, function () { return tableOf_(S, ch); }); }
  function tableOf_(S, ch) { var x = ch.x + V[ch.d][0], y = ch.y + V[ch.d][1], t = inside(S, x, y) && grid(S).at[y * S.W + x]; return t && C.fu[t.k].role === 'table' ? t : null; } // 椅子面對的桌子
  function role(S, r) { return memo(S, 'r' + r, function () { return S.items.filter(function (it) { return C.fu[it.k].role === r; }); }); }
  function entry(S) { return [0, S.door]; }
  function canPlace(S, it, skip) { // 回傳空字串＝可以放，否則是原因
    var f = C.fu[it.k], bad = '';
    if (!f || it.d < 0 || it.d >= (f.dirs || 1)) return '這個方向不能放';
    if (f.wall) {
      var p = it.d ? it.y : it.x; if (it.d ? it.x || p < 0 || p >= S.H : it.y || p < 0 || p >= S.W) return '要掛在牆上'; if (it.d && Math.abs(p - S.door) < 1) return '這裡是門';
      return S.items.some(function (o) { return o.id !== skip && C.fu[o.k].wall && o.d === it.d && o.x === it.x && o.y === it.y; }) ? '這裡已經有牆飾' : '';
    }
    cells(it).forEach(function (c) {
      if (bad) return; if (!inside(S, c[0], c[1])) { bad = '超出店面'; return; } if (!f.flat && c[0] === 0 && c[1] === S.door) { bad = '不能擋住門口'; return; }
      S.items.forEach(function (o) { var g = C.fu[o.k]; if (o.id === skip || g.wall || !!g.flat !== !!f.flat) return; if (cells(o).some(function (q) { return q[0] === c[0] && q[1] === c[1]; })) bad = '和' + g.name + '重疊'; });
    });
    return bad;
  }
  /* 能不能營業：入口要走得到每一組桌椅、廚房設備和收銀台 */
  function check(S) {
    var e = entry(S), err = [], warn = [], ok = function (L) { return !!near(S, e[0], e[1], L); }, seats = [];
    if (!free(S, e[0], e[1])) err.push({ t: '門口被擋住了', ids: [] });
    [['oven', '烤爐'], ['bar', '飲品吧台'], ['register', '收銀台'], ['stove', '魔法爐台']].forEach(function (r) {
      var L = role(S, r[0]); if (!L.length && r[0] !== 'stove') err.push({ t: '還沒有擺放' + r[1], ids: [] }); L.forEach(function (it) { if (!ok(spots(S, it))) err.push({ t: r[1] + '的正面走不到', ids: [it.id] }); });
    });
    role(S, 'chair').forEach(function (c) { var t = tableOf(S, c); if (!t) return warn.push({ t: '有椅子沒有面對桌子，客人不會坐', ids: [c.id] }); if (!ok(spots(S, c))) return err.push({ t: '有椅子走不到', ids: [c.id] }); if (!ok(spots(S, t))) return err.push({ t: '有桌子走不到，無法送餐', ids: [t.id] }); seats.push(c); });
    role(S, 'shelf').forEach(function (it) { if (!ok(spots(S, it))) warn.push({ t: C.fu[it.k].name + '的正面走不到，客人拿不到商品', ids: [it.id] }); });
    if (!seats.length && !err.length) err.push({ t: '至少要有一張椅子面對桌子', ids: [] });
    return { ok: !err.length, err: err, warn: warn, seats: seats };
  }
  function seats(S) { var g = grid(S); if (!g.seats) g.seats = check(S).seats; return g.seats; }
  C.grid = { V: V, memo: memo, get: grid, cells: cells, inside: inside, free: free, dist: dist, path: path, spots: spots, staffSpots: staffSpots, near: near, tableOf: tableOf, role: role, entry: entry, canPlace: canPlace, check: check, seats: seats };
})(typeof window !== 'undefined' ? window : globalThis);
