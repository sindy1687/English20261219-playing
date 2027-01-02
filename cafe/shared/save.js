/* 存檔：新店、版本遷移、檢查。第一、二階段只存在這台裝置，而且只有測試咖啡幣。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg;
  function fresh(seed, name) {
    var s = F.start, S = { ver: F.ver, name: name || '星語咖啡館', lv: s.lv, exp: 0, coin: s.coin, rate: s.rate, W: s.W, H: s.H, door: 5, lay: 1, seq: 0, rng: seed >>> 0, now: 0, next: 0, hold: false,
      items: [], skin: { floor: 'fl-oak', wall: 'wl-plum' }, own: ['fl-oak', 'wl-plum'], bag: { max: s.slots, ing: {}, fu: {} }, mast: {}, menu: Object.keys(C.dish).filter(function (k) { return C.dish[k].lv <= 1; }),
      day: { no: 0, st: 'closed', t: 0, s: C.econ.stat() }, hist: [], led: [], tot: { sold: 0, clean: 0, place: 0, fine: 0, days: 0, hire: 0, help: 0 }, quest: {}, guests: [], orders: {}, jobs: [], payq: [], regOf: {}, eq: {}, dirty: {}, spots: [],
      cal: {}, auto: { on: 0, keep: F.auto.keep }, hire: [], aid: -1,
      workers: [{ id: 'me', x: 3, y: 2, d: 1, p: [], st: 'idle', t: 0, job: '', carry: '' }] };
    C.firstLayout.forEach(function (a) { S.items.push({ id: 'f' + (++S.seq), k: a[0], x: a[1], y: a[2], d: a[3] }); }); Object.keys(C.firstStock).forEach(function (k) { S.bag.ing[k] = [C.firstStock[k], C.firstStock[k] * C.ing[k].price]; }); C.staff.market(S); return C.econ.wcGift(S);
  }
  var MIGRATE = { // MIGRATE[1] ＝ 把版本 1 改成版本 2 的函式
    1: function (S) { S.cal = {}; S.auto = { on: 0, keep: F.auto.keep }; S.hire = []; S.aid = -1; if (Array.isArray(S.workers) && S.rng >= 0) C.staff.market(S); } // 第二階段：員工、日曆統計、自動進貨
  };
  function num(v, a, b) { return typeof v === 'number' && isFinite(v) && v >= a && v <= b; }
  function load(text) { // 看不懂就丟出錯誤，由畫面決定怎麼處理；不會默默清空
    var S = JSON.parse(text); if (!S || !num(S.ver, 1, 1e6)) throw new Error('存檔格式不正確'); if (S.ver > F.ver) throw new Error('存檔來自較新的版本，請重新整理網頁');
    while (S.ver < F.ver) { if (!MIGRATE[S.ver]) throw new Error('沒有版本 ' + S.ver + ' 的升級方式'); MIGRATE[S.ver](S); S.ver++; }
    if (!num(S.lv, 1, F.maxLv) || !num(S.coin, 0, 1e12) || S.coin !== Math.floor(S.coin) || !num(S.W, 1, F.maxLand) || !num(S.H, 1, F.maxLand) || !Array.isArray(S.items) || !S.bag || !S.day || !Array.isArray(S.workers) || !S.workers.length || !Array.isArray(S.hire) || !S.cal || !S.auto) throw new Error('存檔內容不完整');
    if (S.items.some(function (i) { return !C.fu[i.k]; }) || Object.keys(S.bag.ing).some(function (k) { return !C.ing[k]; }) || S.workers.some(function (w) { return w.k && !C.job[w.k] ; }) || S.workers.concat(S.hire).some(function (w) { return !w || w.lk !== undefined && !(w.lk === 1 || w.lk > 1 && w.lk <= C.looks[w.k] && w.lk % 1 === 0); })) throw new Error('存檔裡有不認識的物品'); if (!C.shop.valid(S)) throw new Error('存檔裡的貨架資料不正確'); if (!C.land.valid(S)) throw new Error('存檔裡的土地資料不正確'); C.shop.fit(S); C.shop.tidy(S); C.econ.zoneFit(S); C.area.fit(S); C.stand.fit(S); C.rev.fit(S); C.reg.fit(S); C.soc.fit(S); C.news.fit(S); C.hy.fit(S); C.pass.fit(S); C.ware.fit(S); C.sw.fit(S); C.pur.fit(S); C.biz.fit(S); C.dine.fit(S); C.bday.fit(S); C.rset.fit(S); C.stk.fit(S); C.staff.join(S); return C.econ.wcGift(S);
  }
  C.save = { fresh: fresh, load: load, dump: function (S) { return JSON.stringify(S); }, MIGRATE: MIGRATE };
})(typeof window !== 'undefined' ? window : globalThis);
