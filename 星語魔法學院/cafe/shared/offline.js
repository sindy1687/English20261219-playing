/* 離線收益：受座位客流、員工、設備、食材四種產能限制，淨收益再乘 off.rate。
 * 現在用裝置時間，只是本機測試；第三階段一律改用伺服器時間，網頁送來的秒數不算數。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, O = F.off, E = C.econ, T = C.staff, M = C.sim;
  function sum(S, ks, per) { return T.list(S).filter(function (w) { return ks.indexOf(w.k) >= 0 && T.on(w); }).reduce(function (s, w) { return s + per * T.workFx(S, w) * O.tired; }, 0); }
  function plan(S, sec) { // 只計算，不改資料；why＝卡在哪裡
    var r = { sec: 0, n: 0, inc: 0, cost: 0, wage: 0, net: 0, coin: 0, why: '', use: {}, dish: {} }; sec = Math.min(O.max, Math.floor(sec)); if (!(sec >= O.min)) { r.why = 'short'; return r; } if (shops(S)) return sell(Object.assign({}, S, { shop: JSON.parse(JSON.stringify(C.shop.get(S))) }), sec);
    var chef = T.has(S, 'chef'), bari = T.has(S, 'barista'); if (!chef && !bari || !T.has(S, 'waiter')) { r.why = 'staff'; return r; } if (!C.grid.check(S).ok) { r.why = 'path'; return r; }
    var m = sec / 60, cap = [['guest', M.perMin(S) * m], ['serve', sum(S, ['waiter'], O.serve) * m], ['pay', (sum(S, ['cashier'], O.pay) || O.self) * m]], N = 1e9, k = T.has(S, 'cleaner') ? 1 : O.dirty; cap.forEach(function (c) { if (c[1] * k < N) { N = c[1] * k; r.why = c[0]; } }); N = Math.floor(N);
    var left = {}, bag = {}, L = M.menu(S).filter(function (d) { return C.dish[d].eq === 'bar' ? bari : chef; }), hand = { bar: sum(S, ['barista'], O.cook) * m, fire: sum(S, ['chef'], O.cook) * m }; Object.keys(S.bag.ing).forEach(function (i) { bag[i] = S.bag.ing[i][0]; }); ['oven', 'bar', 'stove'].forEach(function (e) { left[e] = C.grid.role(S, e).reduce(function (s, it) { return s + sec * O.tired / E.gearFx(S, it.id); }, 0); });
    var stop = {}; while (L.length && r.n < N) L = L.filter(function (d) { // 每道料理輪流各做一份，做不出來的就退出
      if (r.n >= N) return true; var q = C.dish[d], h = q.eq === 'bar' ? 'bar' : 'fire'; if (Object.keys(q.use).some(function (i) { return (bag[i] || 0) < q.use[i]; })) { stop.ing = 1; return false; } if (left[q.eq] < q.sec || hand[h] < 1) { stop.cook = 1; return false; }
      left[q.eq] -= q.sec; hand[h]--; Object.keys(q.use).forEach(function (i) { bag[i] -= q.use[i]; r.use[i] = (r.use[i] || 0) + q.use[i]; }); r.dish[d] = (r.dish[d] || 0) + 1; r.n++; r.inc += q.price; return true; });
    if (r.n < N) r.why = stop.ing ? 'ing' : 'cook'; r.sec = N ? Math.round(sec * r.n / N) : 0; r.cost = r.n ? cost(S, r.use) : 0; r.wage = T.list(S).filter(T.on).reduce(function (s, w) { return s + Math.round(w.wage * r.sec / F.daySec); }, 0); r.net = Math.floor((r.inc - r.cost - r.wage) * O.rate); if (r.net <= 0) { if (r.n) r.why = 'loss'; r.net = 0; r.n = 0; } r.coin = r.n ? r.cost + r.net : 0; return r;
  }
  /* 不做餐飲的店（規則 32）：補貨的人、來客、收銀速度限制件數；真的從倉庫和貨架拿走商品（先拿倉庫）。S 會被改動，所以 plan 傳進來的是複本 */
  function buyers(S, k) { // [買得起的客人比例, 覺得值得的比例]，和線上的判斷相同
    var p = C.shop.price(S, k), x = p / C.goods[k].price, a = 0, b = 0, M = F.shop.money; Object.keys(C.guest).forEach(function (g) { var q = C.guest[g]; if (S.lv < q.lv) return; b += q.w; if (p <= M[g] * 1.05 * (1 + S.lv * 0.01)) a += q.w; }); return [b ? a / b : 0, x <= 1 ? 1 : Math.max(0, 1 - (x - 1) / F.shop.will)];
  }
  function sell(S, sec) {
    var V = F.rep.off, P = C.shop, r = { sec: 0, n: 0, inc: 0, cost: 0, wage: 0, net: 0, coin: 0, why: '', use: {}, dish: {}, goods: {}, rate: V.rate }, m = sec / 60, h = T.list(S).filter(function (w) { return (w.k === 'stocker' || w.k === 'manager') && T.on(w) && !w.off.fill; }).length; if (!h) { r.why = 'clerk'; return r; } if (!C.grid.check(S).ok) { r.why = 'path'; return r; }
    var at = {}, acc = {}, L = [], N = 1e9, tries = 0; P.list(S).forEach(function (it) { if (!P.reach(S, it) || C.rset.shut(S, it.id) || C.rset.use(S, it.id) === 2) return; var s = P.sh(S, it.id), c = P.cap(S, it.id), i; for (i = 0; i < c; i++) [s.set[i], s.on[i] && s.on[i][0]].forEach(function (k, j) { if (!k || !C.sw.sold(S, it, k)) return; if (!at[k]) { at[k] = []; acc[k] = [0, 0].concat(buyers(S, k)); L.push(k); } if (j) at[k].push([s, i]); }); });
    if (C.rset.any(S)) P.list(S).forEach(function (it) { if (C.rset.shut(S, it.id) && P.reach(S, it)) P.sh(S, it.id).on.forEach(function (o, i) { if (o && at[o[0]]) at[o[0]].push([P.sh(S, it.id), i]); }); }); // 備貨櫃：架上賣完才拿
    [['guest', P.flow(S) * m * V.bag], ['pay', ((sum(S, ['cashier'], O.pay) || O.self) + C.conv.rate(S)) * m * V.bag], ['fill', (h > 1 ? V.two : V.one) * m]].forEach(function (c) { if (c[1] < N) { N = c[1]; r.why = c[0]; } }); N = Math.floor(N); L = L.filter(function (k) { return acc[k][2] > 0 && acc[k][3] > 0; });
    while (L.length && tries < N) L = L.filter(function (k) { // 每種商品輪流；賣光的就退出。買不起的人會去買別的，覺得太貴的人就算白跑一趟
      if (tries >= N) return true; if (!P.have(S, k) && !at[k].length) return false; var a = acc[k]; a[0] += a[2]; if (a[0] < 0.999999) return true; a[0]--; tries++; a[1] += a[3]; if (a[1] < 0.999999) return true; a[1]--; var c = P.out(S, k), q; if (c < 0) { q = at[k].shift(); c = q[0].on[q[1]][1]; q[0].on[q[1]] = 0; } r.cost += c; r.inc += P.price(S, k); r.n++; r.goods[k] = (r.goods[k] || 0) + 1; return true; });
    if (tries < N || !N) r.why = 'stock'; r.sec = N ? Math.round(sec * tries / N) : 0; r.wage = wages(S, r.sec); r.net = Math.floor((r.inc - r.cost - r.wage) * V.rate); if (r.net <= 0) { if (r.n) r.why = 'loss'; r.net = 0; r.n = 0; } r.coin = r.n ? r.cost + r.net : 0; return r;
  }
  function wages(S, sec) { return T.list(S).filter(T.on).reduce(function (s, w) { return s + Math.round(w.wage * sec / F.daySec); }, 0); }
  function shops(S) { return !!F.rep && !C.biz.food(S); }
  function cost(S, use) { return Object.keys(use).reduce(function (s, k) { var b = S.bag.ing[k]; return s + (b[0] === use[k] ? b[1] : Math.round(b[1] * use[k] / b[0])); }, 0); }
  function apply(S, sec) { // 入帳＝用掉的食材成本＋淨收益，所以總資產剛好增加淨收益
    var r = plan(S, sec), c, s; if (!r.n) return r; if (shops(S)) return goods(S, sec, r); c = E.takeIng(S, r.use); if (c !== r.cost || !E.post(S, E.tx(S, 'off'), 'off', r.coin, String(r.n))) throw new Error('離線收益計算錯誤'); C.land.earn(S, r.coin); s = E.stat(); s.inc = r.coin; s.ing = c; s.sold = r.n; s.off = r.net; E.toCal(S, s); S.tot.off = (S.tot.off || 0) + r.net; return r;
  }
  function goods(S, sec, r) { // 拿走的商品和計畫的完全一樣才入帳
    var q = sell(S, Math.min(O.max, Math.floor(sec))), s; if (q.n !== r.n || q.coin !== r.coin || !E.post(S, E.tx(S, 'off'), 'off', r.coin, String(r.n))) throw new Error('離線收益計算錯誤'); C.land.earn(S, r.coin); s = E.stat(); s.inc = r.coin; s.ing = r.cost; s.sold = Math.ceil(r.n / F.rep.off.bag); s.shop = r.coin; s.pcs = r.n; s.off = r.net; E.toCal(S, s); S.tot.off = (S.tot.off || 0) + r.net; return r;
  }
  C.offline = { plan: plan, apply: apply, WHY: { staff: '要有廚師或咖啡師，再加上服務生，才有離線收益', path: '店裡的路被擋住，客人進不來', short: '', guest: '受座位和客流限制', serve: '受服務生人手限制', pay: '受收銀速度限制', ing: '食材用完了', cook: '受廚房設備和人手限制', loss: '扣掉成本和薪水後沒有賺錢，所以沒有營業', clerk: '要有補貨員或店長，才有離線收益', fill: '受補貨人手限制', stock: '商品賣完了' } };
})(typeof window !== 'undefined' ? window : globalThis);
