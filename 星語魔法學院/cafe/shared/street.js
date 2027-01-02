/* 商業街的規則：參觀用的店、幫忙、購買料理、贈送。會改到自己存檔的部分都由雲端呼叫；網頁只用 visit 這份副本來走動和幫忙。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.street, E = C.econ;
  /* 參觀用的副本：配置、菜單、員工照原店，但沒有咖啡幣、庫存、帳目。送餐和清潔留給訪客做 */
  function visit(S, seed) {
    var V = C.save.fresh(seed, S.name), i = 0, k, c = [], x, y; ['lv', 'rate', 'W', 'H', 'door'].forEach(function (q) { V[q] = S[q]; }); V.items = JSON.parse(JSON.stringify(S.items)); V.skin = { floor: S.skin.floor, wall: S.skin.wall }; if (S.zones) V.zones = JSON.parse(JSON.stringify(S.zones)); if (S.zb === 1) V.zb = 1; if (S.shop) V.shop = C.shop.view(S); if (S.land) V.land = Object.assign(JSON.parse(JSON.stringify(S.land)), { work: null }); V.lay = 1e6 + seed % 1e6; V.seq = 5e6; delete V.dw; delete V.sw; delete V.gd; V.coin = 0; V.hire = []; V.help = 0;
    V.menu = C.sim.menu(S).slice(); V.bag.ing = {}; V.menu.forEach(function (d) { for (k in C.dish[d].use) V.bag.ing[k] = [9999, 9999]; }); Object.keys(C.dish).forEach(function (d) { if (S.mast[d]) V.mast[d] = S.mast[d]; });
    C.staff.list(S).filter(C.staff.on).forEach(function (w) { var o = JSON.parse(JSON.stringify(w)); o.id = 'v' + (++i); o.off = { serve: 1, clean: 1, sweep: 1 }; o.en = 100; o.rest = 0; o.sec = 0; o.job = ''; o.carry = ''; delete o.tray; delete o.dw; delete o.dc; o.st = 'idle'; o.p = []; o.tx = null; delete o.box; delete o.put; V.workers.push(o); });
    C.sim.settle(V); for (y = 1; y < V.H; y++) for (x = 1; x < V.W; x++) if (C.grid.free(V, x, y)) c.push([x, y]); for (i = 0; i < 2 && c.length; i++) { k = c[(seed >>> i * 7) % c.length]; if (!V.spots.some(function (s) { return s.x === k[0] && s.y === k[1]; })) V.spots.push({ id: 's' + (++V.seq), x: k[0], y: k[1] }); }
    if (C.grid.check(V).ok && V.menu.length) { V.day.st = 'open'; V.day.no = 1; V.next = .5; } var e = C.grid.entry(V), m = V.workers[0]; m.x = e[0]; m.y = e[1]; m.d = 0; return V;
  }
  function may(a) { return Array.isArray(a) && (a[0] === 'job' || a[0] === 'go'); } // 參觀時能做的動作
  function price(d) { return C.dish[d].price; }
  function cut(d) { return Math.floor(C.dish[d].price * Q.cut); } // 店主分到多少
  function dine(S, d, id) { if (!E.post(S, id, 'dine', -price(d), d)) return '咖啡幣不夠'; S.day.s.other += price(d); S.tot.dine = (S.tot.dine || 0) + 1; E.addExp(S, E.gain(S, d)); return ''; }
  function earn(S, n, id, type) { if (!E.post(S, id, type, n, '')) return false; S.day.s.other -= n; return true; }
  function send(S, k, n) { var u = {}, c; u[k] = n; c = E.takeIng(S, u); if (c >= 0) S.day.s.other += c; return c; } // 送出食材，回傳成本；不夠＝-1
  function get(S, k, n, c) { var u = {}, b; u[k] = n; if (!E.fits(S, u)) return false; b = S.bag.ing[k] = S.bag.ing[k] || [0, 0]; b[0] += n; b[1] += c; S.day.s.other -= c; return true; }
  C.street = { visit: visit, may: may, price: price, cut: cut, dine: dine, earn: earn, send: send, get: get };
})(typeof window !== 'undefined' ? window : globalThis);
