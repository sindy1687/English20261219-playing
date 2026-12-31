/* 擴建土地的工地佈置：只決定「畫什麼、畫在哪一格」，不讀寫存檔，也不影響施工時間和價格。
 * cells＝工地的格子 [[x, y]…]；inside(x, y)＝那一格是不是店面；stage 0～2＝前段、中段、後段；back＝在店面後方（靠店面的那幾排會被牆擋住）。
 * 回傳 [{k 圖的代號, x, y, d 方向（1＝左右翻面）, s 占地 [長, 寬]}…]；同一塊地同一階段每次結果都一樣。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, V = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  function stage(w) { var p = w.sec > 0 ? w.t / w.sec : 1; return p < .34 ? 0 : p < .67 ? 1 : 2; }
  function plan(cells, inside, st, back) {
    var has = {}, used = {}, o = [], cx = 0, cy = 0, key = function (x, y) { return x + ',' + y; }, L, edge, tower = null, best = -1, spot;
    L = cells.map(function (c) { has[key(c[0], c[1])] = 1; cx += c[0] / cells.length; cy += c[1] / cells.length; for (var i = 1, n = 9; i < 9 && n > 8; i++) if (V.some(function (v) { return inside(c[0] + v[0] * i, c[1] + v[1] * i); })) n = i; return { x: c[0], y: c[1], n: n }; }); // n：離店面幾格
    function put(k, x, y, d, s) { o.push({ k: k, x: x, y: y, d: d || 0, s: s || [1, 1] }); }
    function take(f) { var b = null, m = -1e9; L.forEach(function (q) { if (used[key(q.x, q.y)]) return; var v = f(q); if (v > m + 1e-6) { m = v; b = q; } }); if (b) used[key(b.x, b.y)] = 1; return b; }
    /* 告示和提燈：靠近店面那一排的兩端；店面後方的工地改放最遠的一排，才不會被牆擋住 */
    edge = Math[back ? 'max' : 'min'].apply(null, L.map(function (q) { return q.n; })); spot = take(function (q) { return (q.n === edge ? 100 : 0) - (q.x - q.y); }); if (spot) put('sign', spot.x, spot.y); spot = take(function (q) { return (q.n === edge ? 100 : 0) + (q.x - q.y); }); if (spot) put('lamp', spot.x, spot.y);
    /* 鷹架占兩格，放在離店面最遠的地方；前段先把位置空著，之後其他東西才不會換位置 */
    if (L.length > 7) { L.forEach(function (q) { [[0, 1], [1, 0]].forEach(function (v, d) { var k = key(q.x + v[0], q.y + v[1]), p = L.filter(function (r) { return key(r.x, r.y) === k; })[0], s; if (!p || used[k] || used[key(q.x, q.y)]) return; s = q.n + p.n + 1 / (1 + Math.abs(q.x + v[0] / 2 - cx) + Math.abs(q.y + v[1] / 2 - cy)); if (s > best + 1e-6) { best = s; tower = { a: q, b: p, d: d }; } }); });
      if (tower) { used[key(tower.a.x, tower.a.y)] = used[key(tower.b.x, tower.b.y)] = 1; if (st) put('tower', tower.a.x, tower.a.y, tower.d, tower.d ? [2, 1] : [1, 2]); } }
    /* 材料：每次挑離其他東西最遠的空格，盡量不要被鷹架擋住 */
    function hid(q) { return tower && [tower.a, tower.b].some(function (t) { var b = t.x + t.y - q.x - q.y; return b > 0 && b < 5 && Math.abs(t.x - t.y - q.x + q.y) < 2; }) ? 3 : 0; }
    [['wood', 'wood', 'paint'], ['brick', 'brick', ''], ['toolbox', 'barrow', 'toolbox']].forEach(function (k) { var p = take(function (q) { return Math.min.apply(null, [9].concat(Object.keys(used).map(function (u) { u = u.split(','); return Math.hypot(u[0] - q.x, u[1] - q.y); }))) - Math.hypot(q.x - cx, q.y - cy) * .05 - hid(q); }); if (p && k[st]) put(k[st], p.x, p.y); });
    return o;
  }
  C.site = { stage: stage, plan: plan, keys: ['fence', 'fence-star', 'sign', 'tower', 'wood', 'brick', 'toolbox', 'barrow', 'paint', 'lamp'] };
})(typeof window !== 'undefined' ? window : globalThis);
