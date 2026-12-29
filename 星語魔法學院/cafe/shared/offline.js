/* 離線收益：受座位客流、員工、設備、食材四種產能限制，淨收益再乘 off.rate。
 * 現在用裝置時間，只是本機測試；第三階段一律改用伺服器時間，網頁送來的秒數不算數。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, O = F.off, E = C.econ, T = C.staff, M = C.sim;
  function sum(S, ks, per) { return T.list(S).filter(function (w) { return ks.indexOf(w.k) >= 0 && T.on(w); }).reduce(function (s, w) { return s + per * T.workFx(S, w) * O.tired; }, 0); }
  function plan(S, sec) { // 只計算，不改資料；why＝卡在哪裡
    var r = { sec: 0, n: 0, inc: 0, cost: 0, wage: 0, net: 0, coin: 0, why: '', use: {}, dish: {} }; sec = Math.min(O.max, Math.floor(sec)); if (!(sec >= O.min)) { r.why = 'short'; return r; }
    var chef = T.has(S, 'chef'), bari = T.has(S, 'barista'); if (!chef && !bari || !T.has(S, 'waiter')) { r.why = 'staff'; return r; } if (!C.grid.check(S).ok) { r.why = 'path'; return r; }
    var m = sec / 60, cap = [['guest', M.perMin(S) * m], ['serve', sum(S, ['waiter'], O.serve) * m], ['pay', (sum(S, ['cashier'], O.pay) || O.self) * m]], N = 1e9, k = T.has(S, 'cleaner') ? 1 : O.dirty; cap.forEach(function (c) { if (c[1] * k < N) { N = c[1] * k; r.why = c[0]; } }); N = Math.floor(N);
    var left = {}, bag = {}, L = M.menu(S).filter(function (d) { return C.dish[d].eq === 'bar' ? bari : chef; }), hand = { bar: sum(S, ['barista'], O.cook) * m, fire: sum(S, ['chef'], O.cook) * m }; Object.keys(S.bag.ing).forEach(function (i) { bag[i] = S.bag.ing[i][0]; }); ['oven', 'bar', 'stove'].forEach(function (e) { left[e] = C.grid.role(S, e).reduce(function (s, it) { return s + sec * O.tired / E.gearFx(S, it.id); }, 0); });
    var stop = {}; while (L.length && r.n < N) L = L.filter(function (d) { // 每道料理輪流各做一份，做不出來的就退出
      if (r.n >= N) return true; var q = C.dish[d], h = q.eq === 'bar' ? 'bar' : 'fire'; if (Object.keys(q.use).some(function (i) { return (bag[i] || 0) < q.use[i]; })) { stop.ing = 1; return false; } if (left[q.eq] < q.sec || hand[h] < 1) { stop.cook = 1; return false; }
      left[q.eq] -= q.sec; hand[h]--; Object.keys(q.use).forEach(function (i) { bag[i] -= q.use[i]; r.use[i] = (r.use[i] || 0) + q.use[i]; }); r.dish[d] = (r.dish[d] || 0) + 1; r.n++; r.inc += q.price; return true; });
    if (r.n < N) r.why = stop.ing ? 'ing' : 'cook'; r.sec = N ? Math.round(sec * r.n / N) : 0; r.cost = r.n ? cost(S, r.use) : 0; r.wage = T.list(S).filter(T.on).reduce(function (s, w) { return s + Math.round(w.wage * r.sec / F.daySec); }, 0); r.net = Math.floor((r.inc - r.cost - r.wage) * O.rate); if (r.net <= 0) { if (r.n) r.why = 'loss'; r.net = 0; r.n = 0; } r.coin = r.n ? r.cost + r.net : 0; return r;
  }
  function cost(S, use) { return Object.keys(use).reduce(function (s, k) { var b = S.bag.ing[k]; return s + (b[0] === use[k] ? b[1] : Math.round(b[1] * use[k] / b[0])); }, 0); }
  function apply(S, sec) { // 入帳＝用掉的食材成本＋淨收益，所以總資產剛好增加淨收益
    var r = plan(S, sec), c, s; if (!r.n) return r; c = E.takeIng(S, r.use); if (c !== r.cost || !E.post(S, E.tx(S, 'off'), 'off', r.coin, String(r.n))) throw new Error('離線收益計算錯誤'); C.land.earn(S, r.coin); s = E.stat(); s.inc = r.coin; s.ing = c; s.sold = r.n; s.off = r.net; E.toCal(S, s); S.tot.off = (S.tot.off || 0) + r.net; return r;
  }
  C.offline = { plan: plan, apply: apply, WHY: { staff: '要有廚師或咖啡師，再加上服務生，才有離線收益', path: '店裡的路被擋住，客人進不來', short: '', guest: '受座位和客流限制', serve: '受服務生人手限制', pay: '受收銀速度限制', ing: '食材用完了', cook: '受廚房設備和人手限制', loss: '扣掉食材和薪水後沒有賺錢，所以沒有營業' } };
})(typeof window !== 'undefined' ? window : globalThis);
