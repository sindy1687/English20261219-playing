/* 競賽和活動的規則。競賽：每個人拿到完全相同的店和同一批客人（同一個種子），雲端用玩家的動作重算分數。活動：開店的那一刻決定整個營業日的倍率。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.race, E = C.econ;
  function make(kind, seed) {
    var K = Q.kinds[kind], S = C.save.fresh(seed, K.name); S.lv = K.lv; S.W = S.H = K.size; S.lay = 2e6 + seed % 1e6; S.coin = 1e6; S.hire = []; S.bag = { max: 9999, ing: {}, fu: {} }; S.boost = K.boost; S.help = 0; S.race = 1;
    Object.keys(C.ing).forEach(function (k) { S.bag.ing[k] = [900, 900 * C.ing[k].price]; }); S.menu = K.menu.slice();
    K.add.forEach(function (a) { var e = E.place(S, a[0], a[1], a[2], a[3], true); if (e) throw new Error('競賽店鋪的配置不正確：' + a[0] + ' ' + e); });
    K.crew.forEach(function (k, i) { var e = C.grid.entry(S); S.workers.push({ id: 'r' + i, k: k, name: C.staffName[i], lv: 1, exp: 0, n: 0, ab: 3, sp: 1, wage: 0, en: 100, mood: 80, duty: 1, off: {}, sec: 0, owe: 0, rest: 0, gift: -1, think: 0, x: e[0], y: e[1], d: 0, p: [], st: 'idle', t: 0, job: '', carry: '' }); });
    C.sim.settle(S); var x = C.sim.open(S); if (x) throw new Error('競賽店鋪不能營業：' + x); S.next = .5; C.events(); return S;
  }
  /* 分數＝營業額＋每位結帳客人的滿意度加分－失敗訂單 */
  function score(S) { var s = S.day.s, sat = s.satN ? s.sat / s.satN : 0; return { score: Math.max(0, Math.round(s.inc + s.sold * sat * Q.sat - s.fail * Q.fail)), inc: s.inc, sold: s.sold, fail: s.fail, sat: Math.round(sat) }; }
  function live(S, id) { return (S.ev || []).filter(function (e) { return e.id === id; })[0]; }
  /* 這個營業日的活動倍率；沒有活動＝null */
  function boost(S) { var L = (S.ev || []).filter(function (e) { return S.wall >= e.from && S.wall < e.to; }), o; if (!L.length) return null; o = { ids: [], inc: 1, exp: 1, guest: 1 }; L.forEach(function (e) { o.ids.push(e.id); ['inc', 'exp', 'guest'].forEach(function (k) { o[k] = Math.max(o[k], e[k] || 1); }); }); return o; }
  function sold(S, dish) { var v = S.day.ev; if (v) v.ids.forEach(function (id) { var e = live(S, id); if (!e || e.cat && (!dish || C.dish[dish].cat !== e.cat)) return; S.evp = S.evp || {}; S.evp[id] = (S.evp[id] || 0) + 1; }); }
  function put(S, L) { // 雲端放入最新的活動；內容沒變就什麼都不動
    if (JSON.stringify(L) === JSON.stringify(S.ev || [])) return false; S.ev = L; var keep = function (o) { Object.keys(o || {}).forEach(function (k) { if (!live(S, k.split('/')[0])) delete o[k]; }); }; keep(S.evp); keep(S.evg); return true;
  }
  function claim(S, id, i) { var e = live(S, id), g = e && e.goals[i], k = id + '/' + i; if (!g) return '這個活動已經結束了'; if (((S.evp || {})[id] || 0) < g[0]) return '還沒完成'; if ((S.evg || {})[k] || !E.post(S, 'ev-' + k, 'event', g[1], '')) return '已經領過了'; S.evg = S.evg || {}; S.evg[k] = 1; S.day.s.other -= g[1]; return ''; }
  C.race = { make: make, score: score, steps: function (sec) { return Math.round(sec / F.tick); } };
  C.event = { boost: boost, sold: sold, put: put, claim: claim };
})(typeof window !== 'undefined' ? window : globalThis);
