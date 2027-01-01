/* 補貨計算：貨架上「有設定商品、但是空著」的格子，扣掉倉庫、路上、製作中的，算出還要進貨或製作幾件。只計算，不改資料；真正的進貨和補貨仍然用原本的動作（stock、order、shfill、bake），金額和庫存由規則與雲端核對。 */
(function () {
  'use strict';
  var C = window.CAFE, P = C.shop, Q = C.cfg.shop, E = C.econ;
  function keys(o) { return Object.keys(o); }
  function sum(o) { return keys(o).reduce(function (a, k) { return a + o[k]; }, 0); }
  function deal(want, max, left, price) { // 每種輪流加一件：錢或空間不夠時，每種都補到一些，不會全部買同一種
    var o = {}, n = 0, go = true; while (go && n < max) { go = false; keys(want).forEach(function (k) { if ((o[k] || 0) >= want[k] || n >= max || price(k) > left) return; o[k] = (o[k] || 0) + 1; left -= price(k); n++; go = true; }); } return o;
  }
  function need(s, L) { // L：要看哪幾座貨架（不給＝全部）；回傳每種商品還缺幾件
    var g = {}, o = {}; (L || P.list(s)).forEach(function (it) { if (!L && C.rset.shut(s, it.id)) return; var h = P.sh(s, it.id); P.holes(s, it.id).forEach(function (i) { var k = h.set[i]; if (s.lv >= C.biz.lvG(s, k) && C.sw.sold(s, it, k) && !(C.goods[k].dish && C.sw.off(s, 'make', k))) g[k] = (g[k] || 0) + 1; }); });
    keys(g).forEach(function (k) { var a = P.count(s, k), n = g[k] - a.wh - a.ship - a.box - a.bake - P.reserve(s, k); if (n > 0) o[k] = n; }); keys(o).forEach(function (k) { var w = C.goods[k].cut, n; if (!w) return; n = C.cake.able(s) && !C.sw.off(s, 'make', w) ? Math.ceil(o[k] / C.cfg.cake.cut) - C.cake.spare(s, w) : 0; delete o[k]; if (n > 0) o[w] = (o[w] || 0) + n; }); return o; // 缺切片＝要多烤幾顆整顆
  }
  function split(o, dish) { var r = {}; keys(o).forEach(function (k) { if (!!C.goods[k].dish === dish) r[k] = o[k]; }); return r; }
  function plan(s, L, quota) { // 街角批發：立刻到貨。先把倉庫有的補上去，空出來的位置也算進可以放的數量
    var all = need(s, L), want = split(all, false), room = P.left(s), coin = s.coin, o, w = sum(want); (L || P.list(s)).forEach(function (it) { room += P.lack(s, it.id).length; }); if (quota >= 0) coin = Math.min(coin, quota);
    o = deal(want, Math.max(0, room), coin, function (k) { return C.goods[k].cost; }); return { buy: o, n: sum(o), cost: P.bill(o), want: w, make: split(all, true), room: room < w };
  }
  function cart(s, sup) { // 進貨目錄用：缺的數量；供應商有最少件數，不夠就平均多訂一些
    var sp = sup ? P.supplier(sup) : null, w = split(need(s), false), o = {}, n, K, i = 0, max = P.left(s), rate = sp ? sp.rate : 1; keys(w).forEach(function (k) { if (!sp || sp.types.indexOf(C.goods[k].type) >= 0) o[k] = w[k]; }); K = keys(o); n = sum(o); if (!n) return o;
    if (sp) while (n < sp.min && n < max) { o[K[i++ % K.length]]++; n++; } return deal(o, Math.max(0, max), s.coin, function (k) { return C.goods[k].cost * rate; });
  }
  function bakes(s, make) { // 自製商品：哪台設備做什麼、做幾份；設備或原料不夠的列在 no
    var used = {}, ing = {}, L = [], no = []; keys(make).forEach(function (k) {
      var d = C.rec(k), n = make[k], why = ''; C.grid.role(s, d.eq).forEach(function (it) {
        if (n < 1 || used[it.id] || P.bakeAt(s, it.id)) return; var m = Math.min(n, P.most(k)); keys(d.use).forEach(function (i) { m = Math.min(m, Math.floor((E.have(s, i) - (ing[i] || 0)) / d.use[i])); }); if (m < 1) { why = '原料不夠'; return; }
        used[it.id] = 1; keys(d.use).forEach(function (i) { ing[i] = (ing[i] || 0) + d.use[i] * m; }); L.push([it.id, k, m]); n -= m;
      }); if (n > 0) no.push([k, n, why || '設備使用中']); }); return { go: L, no: no };
  }
  C.refill = { need: need, plan: plan, cart: cart, bakes: bakes, sum: sum };
})();
