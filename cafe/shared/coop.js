/* 合作經營的規則：進店幫忙的玩家是一位沒有職業（k）、有 u＝星語 ID 的工作者，編號 p1～p3。
 * 店主的裝置負責營業，合作的人只能「請求」，由店主的裝置用這裡的動作寫進店主的紀錄，雲端照樣可以重算。
 * S.co[星語 ID]＝這個人在這間店總共做了幾件工作；S.day.co＝合夥人這個營業日用掉多少進貨額度。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.coop, R = C.grid, M = C.sim;
  /* 誰可以做什麼（店主什麼都可以）。k＝請求的種類 */
  var CAN = { mate: { go: 1, job: 1, buy: 1, menu: 1, place: 1, move: 1, store: 1, stock: 1, shset: 1, shfill: 1, shoff: 1, shprice: 1, bake: 1, bakeget: 1, sw: 1, tg: 1, teq: 1 }, staff: { go: 1, job: 1 }, guest: { go: 1 } };
  function can(role, k) { return !!(CAN[role] && CAN[role][k] === 1); }
  function get(S, n) { return S.workers.filter(function (w) { return w.id === 'p' + n; })[0]; }
  function of(S, u) { return S.workers.filter(function (w) { return w.u === u; })[0]; }
  function ok(n) { return n === 1 || n === 2 || n === 3; }
  function join(S, n, u) {
    if (!ok(n) || typeof u !== 'string' || !/^[A-Za-z0-9]{3,40}$/.test(u)) return '不正確的動作'; var w = get(S, n), o = of(S, u), e = R.entry(S), m = R.dist(S, e[0], e[1]), i; if (o) { delete o.bye; return ''; } if (w) return '這個位置還有人';
    for (i = 0; i < m.length; i++) if (m[i] === n) { e = [i % S.W, Math.floor(i / S.W)]; break; } // 每個人站的位置錯開，才不會疊在一起
    S.workers.push({ id: 'p' + n, u: u, x: e[0], y: e[1], d: 0, p: [], st: 'idle', t: 0, job: '', carry: '' }); S.co = S.co || {}; if (!S.co[u]) { var L = Object.keys(S.co); if (L.length >= Q.keep) { L.sort(function (a, b) { return S.co[a] - S.co[b] || (a < b ? -1 : 1); }); delete S.co[L[0]]; } S.co[u] = 0; } return '';
  }
  function leave(S, n) { // 還沒動手的工作取消；手上的做完才離開，客人的餐點不會不見
    var w = get(S, n); if (!w) return ''; S.jobs = S.jobs.filter(function (j) { return j.want !== w.id || j.by; }); if (w.job) w.bye = 1; else S.workers.splice(S.workers.indexOf(w), 1); return '';
  }
  function job(S, n, k, ref) { var w = get(S, n); return !w || w.bye ? '不在店裡' : M.addJob(S, k, ref, w.id); }
  function go(S, n, x, y) { var w = get(S, n); if (!w || w.job || !R.free(S, x, y)) return ''; w.st = 'idle'; M.go(S, w, x, y); return ''; }
  function left(S) { return Math.max(0, Q.buy - (S.day.co || 0)); }
  function buy(S, n, cart) { var w = get(S, n), c = 0, e; if (!w || w.bye) return '不在店裡'; Object.keys(cart).forEach(function (k) { c += C.ing[k].price * cart[k]; }); if (c > left(S)) return '超過合夥人每個營業日 ' + Q.buy + ' 咖啡幣的進貨額度'; e = C.econ.buyIng(S, cart); if (!e) S.day.co = (S.day.co || 0) + c; return e; }
  function goods(S, n, cart) { var w = get(S, n), c = C.shop.bill(cart), e; if (!w || w.bye) return '不在店裡'; if (c > left(S)) return '超過合夥人每個營業日 ' + Q.buy + ' 咖啡幣的進貨額度'; e = C.shop.stock(S, cart); if (!e) S.day.co = (S.day.co || 0) + c; return e; }
  C.coop = { goods: goods, can: can, of: of, join: join, leave: leave, job: job, go: go, left: left, buy: buy };
})(typeof window !== 'undefined' ? window : globalThis);
