/* 土地與店鋪發展階段。所有等級、面積、價格都在 config.js 的 land 和 stages。
 * 店面＝原本的店（home）＋買下的土地區塊。區塊一格 4×4，編號「bx,by」是和原本的店比的位置，負數在店的後方；往後方擴建時整間店的座標會往前移，編號不變。
 * S.land 是第一次買地才建立的 {home:[寬,長], ox, oy, own:[區塊…], work:{id,t,sec,paid}}；沒有這份資料＝整間店（S.W×S.H）都已經解鎖，所以舊存檔不用升級，也不會變小。
 * S.W、S.H 是外框大小，框裡沒買的格子不能走、不能放東西（grid.js 的 mask）。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.land, E = C.econ, N = Q.lot;
  function get(S) { return S.land || { home: [S.W, S.H], ox: 0, oy: 0, own: [], work: null }; }
  function key(bx, by) { return bx + ',' + by; }
  function parse(id) { var m = typeof id === 'string' && /^(-?\d{1,2}),(-?\d{1,2})$/.exec(id); return m && key(+m[1], +m[2]) === id ? [+m[1], +m[2]] : null; }
  function rect(S, id) { var p = parse(id), L = get(S); return [L.ox + p[0] * N, L.oy + p[1] * N, N, N]; } // 現在的座標；可能是負的
  /* 哪些格子是店面；整個外框都是＝null */
  function mask(S) {
    if (!S.land) return null; var m = new Uint8Array(S.W * S.H), L = S.land, put = function (x, y, w, h) { for (var b = Math.max(0, y); b < Math.min(S.H, y + h); b++) for (var a = Math.max(0, x); a < Math.min(S.W, x + w); a++) m[b * S.W + a] = 1; };
    put(L.ox, L.oy, L.home[0], L.home[1]); L.own.forEach(function (id) { put.apply(null, rect(S, id)); }); return m;
  }
  function area(S) { var m = mask(S), n = 0, i; if (!m) return S.W * S.H; for (i = 0; i < m.length; i++) n += m[i]; return n; }
  function size(S) { var a = area(S); return a === S.W * S.H ? S.W + '×' + S.H : a + ' 格'; } // 給名單顯示用
  function fresh(S, id) { var r = rect(S, id), o = [], x, y; for (y = r[1]; y < r[1] + N; y++) for (x = r[0]; x < r[0] + N; x++) if (!C.grid.inside(S, x, y)) o.push([x, y]); return o; } // 這一塊會多出哪些格子（原本的店可能已經佔了一部分）
  /* 累積營業額、聲望：舊存檔第一次用到時，由報表和銷售紀錄推算起點 */
  function rev(S) { if (S.tot.rev >= 0) return S.tot.rev; var a = 0, b = 0, k; for (k in S.cal) a += S.cal[k].inc || 0; S.hist.forEach(function (h) { b += h.inc || 0; }); return Math.max(a, b) + S.day.s.inc; }
  function earn(S, v) { S.tot.rev = rev(S) + v; } // 要在記入當天收入之前呼叫
  function fame(S) { return S.tot.fame >= 0 ? S.tot.fame : Math.round(S.tot.sold * Math.max(0, Math.min(1, (S.rate - 2) / 2.5))); }
  function rated(S, sat) { var v = 0; Q.fame.some(function (f) { if (sat >= f[0]) { v = f[1]; return true; } return false; }); S.tot.fame = Math.max(0, fame(S) + v); }
  /* ---------- 可以買哪裡 ---------- */
  function hash(id) { var h = 7, i; for (i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return h; }
  function side(S, id) { var p = parse(id), h = get(S).home, x = p[0] < 0 ? -1 : p[0] * N >= h[0] ? 1 : 0, y = p[1] < 0 ? -1 : p[1] * N >= h[1] ? 1 : 0; return { '-1,-1': '正後方', '-1,0': '左後方', '-1,1': '左側', '0,-1': '右後方', '0,0': '店內', '0,1': '左前方', '1,-1': '右側', '1,0': '右前方', '1,1': '正前方' }[x + ',' + y]; }
  function name(S, id) { var h = hash(id); return Q.names[0][h % Q.names[0].length] + Q.names[1][Math.floor(h / 13) % Q.names[1].length] + '（' + side(S, id) + '）'; }
  function tier(a) { return Q.tiers.filter(function (t) { return t[1] >= a; })[0] || null; } // 營業面積要到 a 格，需要哪一階的條件
  function max(S) { var n = 0; Q.tiers.forEach(function (t) { if (S.lv >= t[0]) n = t[1]; }); return Math.max(n, area(S)); }
  function price(a, n) { return Math.max(Q.round, Math.round(n * Q.unit[0] * Math.pow(a, Q.unit[1]) / Q.round) * Q.round); } // 店越大，每一格越貴
  function touch(S, id) { // 和現在的店相連、從門口走得到的邊有幾格
    var e = C.grid.entry(S), m = C.grid.dist(S, e[0], e[1]), n = 0; fresh(S, id).forEach(function (c) { C.grid.V.forEach(function (v) { var x = c[0] + v[0], y = c[1] + v[1]; if (C.grid.inside(S, x, y) && m[y * S.W + x] >= 0) n++; }); }); return n;
  }
  function next(S, id) { var c = {}; fresh(S, id).forEach(function (q) { c[key(q[0], q[1])] = 1; }); return Object.keys(c).some(function (k) { var q = parse(k); return C.grid.V.some(function (v) { return C.grid.inside(S, q[0] + v[0], q[1] + v[1]); }); }); } // 有沒有緊鄰現在的店面
  function info(S, id) { // st：own 已開放、work 施工中、can 緊鄰（可以買或還差條件）、far 還不相連；why＝現在不能買的原因
    var p = parse(id), L = get(S), a = area(S), c, n, t, r, o; if (!p) return null; r = rect(S, id); c = fresh(S, id); n = c.length;
    o = { id: id, name: name(S, id), x: r[0], y: r[1], add: n, st: 'can', why: '', bad: [] }; if (!n) { o.st = 'own'; return o; } if (L.work && L.work.id === id) { o.st = 'work'; o.left = Math.max(0, L.work.sec - L.work.t); o.sec = L.work.sec; return o; }
    t = tier(a + n); o.area = a + n; o.price = price(a, n); if (t) { o.lv = t[0]; o.rev = t[2]; o.fame = t[3]; o.sec = Math.max(Q.minSec, Math.round(t[4] * n / (N * N))); }
    if (Math.max(S.W, r[0] + N) - Math.min(0, r[0]) > Q.span || Math.max(S.H, r[1] + N) - Math.min(0, r[1]) > Q.span) { o.st = 'far'; o.why = '離原本的店太遠了'; return o; } if (!next(S, id)) { o.st = 'far'; o.why = '要先買下和店面相連的土地'; return o; }
    if (!t) { o.why = '已經是最大的營業面積'; return o; } if (S.lv < t[0]) o.bad.push('lv'); if (rev(S) < t[2]) o.bad.push('rev'); if (fame(S) < t[3]) o.bad.push('fame'); if (S.coin < o.price) o.bad.push('coin');
    o.why = L.work ? '另一塊土地正在施工' : o.bad[0] === 'lv' ? '需要店鋪 ' + t[0] + ' 級' : o.bad[0] === 'rev' ? '累積營業額還不夠' : o.bad[0] === 'fame' ? '店鋪聲望還不夠' : touch(S, id) < Q.touch ? '和店面相連的地方被家具擋住了，請先空出 ' + Q.touch + ' 格走道' : o.bad.length ? '還差 ' + (o.price - S.coin) + ' 咖啡幣' : ''; return o;
  }
  function plan(S) { // 鳥瞰圖上的所有區塊：現在的店往外再多兩圈
    var L = get(S), x0 = Math.floor(-L.ox / N) - 2, y0 = Math.floor(-L.oy / N) - 2, x1 = Math.ceil((S.W - L.ox) / N) + 1, y1 = Math.ceil((S.H - L.oy) / N) + 1, o = [], x, y; for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) o.push(key(x, y)); return { x0: x0, y0: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, ids: o };
  }
  function near(S) { return C.grid.memo(S, 'lots' + (get(S).work ? get(S).work.id : ''), function () { return plan(S).ids.filter(function (id) { var i = info(S, id); return i.st === 'can' || i.st === 'work'; }); }); } // 緊鄰店面、還沒開放的土地
  function at(S, x, y) { var L = get(S); return key(Math.floor((x - L.ox) / N), Math.floor((y - L.oy) / N)); }
  /* ---------- 購買與施工 ---------- */
  function buy(S, id, seen) { // seen：玩家在畫面上看到的價格，不一致就請他再看一次
    var i = info(S, id); if (!i) return '沒有這塊土地'; if (i.st === 'own') return '這塊土地已經是你的了'; if (i.st === 'work') return '這塊土地正在施工'; if (i.why) return i.why; if (seen !== i.price) return '價格已經更新，請再確認一次';
    if (!E.post(S, 'lot-' + id, 'land', -i.price, id)) return '咖啡幣不夠'; S.day.s.other += i.price; S.land = S.land || get(S); S.land.work = { id: id, t: 0, sec: i.sec, paid: i.price }; C.sim.kit.ev('land', { id: id }); return '';
  }
  function step(S, dt) { var w = S.land && S.land.work; if (w && (w.t += dt) >= w.sec) finish(S); }
  function pass(S, sec) { var w = S.land && S.land.work; if (!w || !(sec > 0)) return false; w.t += Math.floor(sec); if (w.t >= w.sec) { finish(S); return true; } return false; } // 離開遊戲的時間也算；秒數由雲端給
  function finish(S) { // 開放格子。往後方擴建時，店裡所有座標一起往前移，家具和人的相對位置不變
    var L = S.land, id = L.work.id, r = rect(S, id), dx = Math.max(0, -r[0]), dy = Math.max(0, -r[1]), mv = function (a) { a.x += dx; a.y += dy; if (typeof a.tx === 'number') { a.tx += dx; a.ty += dy; } if (a.p) a.p = a.p.map(function (q) { return [q[0] + dx, q[1] + dy]; }); };
    S.W = Math.max(S.W + dx, r[0] + dx + N); S.H = Math.max(S.H + dy, r[1] + dy + N); L.ox += dx; L.oy += dy; S.door += dy; L.own.push(id); L.work = null; S.lay++;
    if (dx || dy) { S.items.forEach(mv); S.guests.forEach(mv); S.workers.forEach(mv); S.spots.forEach(mv); } S.guests.forEach(function (g) { if (g.out && C.grid.inside(S, Math.round(g.x), Math.round(g.y))) { g.out = 0; g.p = []; g.tx = null; var e = C.grid.entry(S); C.sim.go(S, g, e[0], e[1]); } }); // 正要踏出舊大門的客人，改走到新的大門
    S.items.slice().forEach(function (it) { // 隔間牆拆掉了：牆飾移到同一排的新外牆，掛不下就收進背包
      if (!C.fu[it.k].wall || C.grid.wall(S, it.x, it.y, it.d)) return; var v = it.d ? [-1, 0] : [0, -1], x = it.x, y = it.y; while (C.grid.inside(S, x + v[0], y + v[1])) { x += v[0]; y += v[1]; }
      if (!C.grid.canPlace(S, { id: it.id, k: it.k, x: x, y: y, d: it.d }, it.id)) { it.x = x; it.y = y; } else { S.items.splice(S.items.indexOf(it), 1); S.bag.fu[it.k] = (S.bag.fu[it.k] || 0) + 1; } });
    S.lay++; C.sim.kit.ev('built', { id: id, dx: dx, dy: dy, n: N });
  }
  /* ---------- 發展階段與部門 ---------- */
  function stage(S) { var o = F.stages[0]; F.stages.forEach(function (s) { if (S.lv >= s.lv) o = s; }); return o; }
  function depts(S) { return F.stages.map(function (s) { var has = !s.fu.length ? s.key === 'cafe' : S.items.some(function (i) { return s.fu.indexOf(i.k) >= 0; }); return { key: s.key, lv: s.lv, name: s.dept, tip: s.tip, open: S.lv >= s.lv || has, run: has }; }); } // run：已經擺出這個部門的設備，正在營業
  function valid(S) { var L = S.land, n = function (v) { return typeof v === 'number' && v >= 0 && v <= 200 && Math.floor(v) === v; }; if (!L) return true; return Array.isArray(L.home) && L.home.length === 2 && L.home.every(n) && n(L.ox) && n(L.oy) && Array.isArray(L.own) && L.own.every(parse) && (!L.work || !!parse(L.work.id) && L.work.t >= 0 && L.work.sec > 0); }
  C.land = { get: get, parse: parse, rect: rect, mask: mask, area: area, size: size, rev: rev, earn: earn, fame: fame, rated: rated, tier: tier, max: max, info: info, plan: plan, near: near, at: at, buy: buy, step: step, pass: pass, stage: stage, depts: depts, valid: valid, name: name };
})(typeof window !== 'undefined' ? window : globalThis);
