/* 玩家的動作。網頁和雲端都只能透過 C.act 改變咖啡館：網頁記下「第幾步做了什麼」，雲端用 C.replay 從上次的存檔重算一遍，
 * 所以網頁送來的金額、庫存一律不採用。新增會改變存檔的按鈕時，一定要在這裡加一個動作。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, E = C.econ, M = C.sim, W = C.staff, R = C.grid;
  function own(o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); }
  function int(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
  function spot(S, x, y, d) { return int(x) && int(y) && int(d) && x >= 0 && y >= 0 && x < S.W && y < S.H && d >= 0 && d < 4; }
  function goods(c) { return c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).every(function (k) { return own(C.ing, k) && int(c[k]) && c[k] > 0 && c[k] <= 1e4; }); }
  function wares(c) { return c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).every(function (k) { return own(C.goods, k) && int(c[k]) && c[k] > 0 && c[k] <= 1e3; }); }
  function calm(S, f) { return S.guests.length ? '客人離開後才能改配置' : f(); }
  function room(S, it) { return it.d < (C.fu[it.k].dirs || 1) && !R.canPlace(S, it, it.id) ? R.blocks(S, it) : ''; } // 放得下，但是會把別的設備、桌椅或貨架堵死
  var JOB = { cook: 1, serve: 1, clean: 1, pay: 1, sweep: 1, fill: 1, slice: 1 }, BAD = '不正確的動作';
  var ACT = {
    job: function (S, k, ref) { return own(JOB, k) && typeof ref === 'string' ? M.addJob(S, k, ref, 'me') : BAD; },
    go: function (S, x, y) { var w = S.workers[0]; if (!spot(S, x, y, 0)) return BAD; if (w.job || !R.free(S, x, y)) return ''; w.st = 'idle'; M.go(S, w, x, y); return ''; },
    open: function (S) { return S.day.st === 'closed' && R.check(S).ok && E.wcNeed(S) || M.open(S); }, close: function (S) { M.close(S); return ''; }, clear: function (S) { M.clear(S); return ''; },
    hold: function (S, on) { S.hold = on === 1; if (!S.hold) M.settle(S); return ''; }, // 建造模式開關
    buy: function (S, cart) { return goods(cart) ? E.buyIng(S, cart) : BAD; },
    sellbag: function (S, k) { return own(C.fu, k) ? E.sell(S, k) : BAD; },
    menu: function (S, k) { var i = S.menu.indexOf(k); if (!own(C.dish, k) && !C.slice(k)) return BAD; if (i < 0) { if (S.lv < C.md[k].lv) return C.md[k].lv + ' 級解鎖'; S.menu.push(k); if (C.slice(k)) C.shop.make(S); } else if (S.menu.length < 2) return '菜單至少要有一道料理'; else if (!C.sw.rest(S, k)) return '菜單至少要留一道可以製作的料理'; else S.menu.splice(i, 1); return ''; },
    tg: function (S, id, k, a, b) { return typeof id === 'string' && own(C.goods, k) && int(a) && int(b) ? C.shop.setTg(S, id, k, a, b) : BAD; }, teq: function (S, k, eq) { return own(C.goods, k) && typeof eq === 'string' ? C.shop.setBy(S, k, eq) : BAD; }, // 目標庫存、指定設備（規則 28）
    pur: function (S, t, k, a, b) { return typeof t === 'string' && int(a) && (b === undefined || int(b)) ? C.pur.set(S, t, k, a, b) : BAD; }, // 自動進貨的門檻、預算、保留（規則 29）
    recv: function (S, id) { return typeof id === 'string' ? C.shop.setDock(S, id) : BAD; }, // 哪一座當配送接收區（規則 30）；''＝不使用
    rack: function (S, id, k, v) { return typeof id === 'string' ? C.rset.set(S, id, k, v) : BAD; }, // 每座櫃子的設定（規則 34）
    box: function (S, n) { return int(n) ? C.cake.buy(S, n) : BAD; }, // 買包裝盒（規則 36）
    bday: function (S, op, id) { return typeof op === 'string' && (id === undefined || typeof id === 'string') ? C.bday.act(S, op, id) : BAD; }, // 生日蛋糕預約（規則 38）：yes 接單、no 婉拒、off 取消、kit 買生日用品
    sv: function (S, k, v) { return typeof k === 'string' && int(v) ? C.stk.set(S, k, v) : BAD; }, // 供餐模式（規則 39）：0 成品優先、1 現點現做、2 只賣現有成品
    dine: function (S, v) { return C.dine.set(S, v); }, // 想內用的客人比例（規則 33）
    biz: function (S, op, v, on) { return typeof v === 'string' ? C.biz.set(S, op, v, on) : BAD; }, // 營業項目（規則 31）：type 開關一種、hot 主打
    sw: function (S, t, k, v) { return typeof t === 'string' && typeof k === 'string' && (v === 0 || v === 1) ? C.sw.set(S, t, k, v) : BAD; }, // 商品經營設定（規則 27）：v＝1 開、0 關
    claim: function (S, id) { return typeof id === 'string' ? E.claim(S, id) : BAD; }, expand: function () { return '網頁有新版本，請重新整理'; }, land: function (S, id, v) { return C.land.parse(id) && int(v) ? C.land.buy(S, id, v) : BAD; }, // expand 是舊版網頁的擴建按鈕
    floor: function (S, f, v) { return int(f) && int(v) ? C.land.raise(S, f, v) : BAD; }, // 蓋樓上或加大
    bagup: function (S, n) { return int(n) ? E.bagUp(S, n) : BAD; }, aid: function (S) { return E.aid(S); }, evget: function (S, id, i) { return typeof id === 'string' && int(i) ? C.event.claim(S, id, i) : BAD; },
    rename: function (S, t) { if (typeof t !== 'string') return BAD; t = t.replace(/[<>\s]+/g, ' ').trim().slice(0, F.nameMax); if (!t) return '請輸入店名'; S.name = t; return ''; },
    hire: function (S, k, n) { return own(C.job, k) && typeof n === 'string' ? W.hire(S, k, n) : BAD; }, ads: function (S) { return W.refresh(S); }, fire: function (S, id) { return W.get(S, id) ? W.fire(S, id) : '找不到這位員工'; },
    duty: function (S, id, on) { return W.get(S, id) ? W.duty(S, id, on === 1 ? 1 : 0) : '找不到這位員工'; }, task: function (S, id, t) { return W.get(S, id) && own(C.task, t) ? W.task(S, id, t) : BAD; },
    bonus: function (S, id) { return W.get(S, id) ? W.bonus(S, id) : '找不到這位員工'; }, owe: function (S, id) { return W.get(S, id) ? W.settle(S, id) : '找不到這位員工'; },
    auto: function (S, on) { S.auto.on = on === 1 ? 1 : 0; return ''; }, keep: function (S, n) { if (!int(n)) return BAD; S.auto.keep = Math.max(F.auto.min, Math.min(F.auto.max, n)); return ''; },
    place: function (S, k, x, y, d) { return own(C.fu, k) && spot(S, x, y, d) ? calm(S, function () { return room(S, { id: '', k: k, x: x, y: y, d: d }) || E.place(S, k, x, y, d, true); }) : BAD; },
    move: function (S, id, x, y, d) { return typeof id === 'string' && spot(S, x, y, d) ? calm(S, function () { var it = E.item(S, id); return it && room(S, { id: id, k: it.k, x: x, y: y, d: d }) || E.move(S, id, x, y, d); }) : BAD; },
    cojoin: function (S, n, u) { return C.coop.join(S, n, u); }, coleave: function (S, n) { return C.coop.leave(S, n); }, cojob: function (S, n, k, ref) { return own(JOB, k) && typeof ref === 'string' ? C.coop.job(S, n, k, ref) : BAD; }, cogo: function (S, n, x, y) { return spot(S, x, y, 0) ? C.coop.go(S, n, x, y) : BAD; }, cobuy: function (S, n, cart) { return goods(cart) ? C.coop.buy(S, n, cart) : BAD; }, // 合作經營：n＝第幾位（1～3）
    store: function (S, id) { return typeof id === 'string' ? calm(S, function () { return E.store(S, id); }) : BAD; },
    sell: function (S, id) { return typeof id === 'string' ? calm(S, function () { var it = E.item(S, id); return it && E.wcKeep(S, it.k) || E.store(S, id) || E.sell(S, it.k); }) : BAD; },
    /* 貨架和倉庫。i＝第幾格，-1＝整個貨架；金額、成本、數量都在 shop.js 重新計算 */
    stock: function (S, cart) { return wares(cart) ? C.shop.stock(S, cart) : BAD; }, costock: function (S, n, cart) { return wares(cart) ? C.coop.goods(S, n, cart) : BAD; }, whup: function (S, n) { return int(n) ? C.shop.whUp(S, n) : BAD; },
    shset: function (S, id, i, k) { return typeof id === 'string' && int(i) && (k === '' || own(C.goods, k)) ? C.shop.set(S, id, i, k) : BAD; }, shfill: function (S, id, i, n) { return typeof id === 'string' && int(i) && int(n) && n >= 0 ? C.shop.fill(S, id, i, n) : BAD; }, shoff: function (S, id, i) { return typeof id === 'string' && int(i) ? C.shop.off(S, id, i) : BAD; },
    shprice: function (S, k, v) { return own(C.goods, k) && int(v) ? C.shop.setPrice(S, k, v) : BAD; }, shup: function (S, id, lv) { return typeof id === 'string' && int(lv) ? C.shop.up(S, id, lv) : BAD; },
    order: function (S, sup, cart) { return typeof sup === 'string' && wares(cart) ? C.shop.order(S, sup, cart) : BAD; }, gearup: function (S, id, lv) { return typeof id === 'string' && int(lv) ? E.gearUp(S, id, lv) : BAD; },
    autog: function (S, on) { S.auto.goods = on === 1 ? 1 : 0; return ''; }, gkeep: function (S, n) { if (!int(n)) return BAD; S.auto.gk = Math.max(2, Math.min(F.auto.gmax, n)); return ''; },
    bake: function (S, eq, k, n) { return typeof eq === 'string' && own(C.goods, k) && int(n) ? C.shop.bake(S, eq, k, n) : BAD; }, bakeget: function (S, id, to) { return typeof id === 'string' ? C.shop.bakeGet(S, id, to === 1) : BAD; },
    zone: function (S, k, x, y, w, h) { return E.zone(S, k, x, y, w, h); }, zshut: function (S, v) { return E.backSet(S, v); }, zonedel: function (S, i) { return int(i) && i >= 0 ? E.zoneDel(S, i) : BAD; }, // 客人在也可以改
    area: function (S, op, a, b, c) { return C.area.edit(S, op, a, b, c); }, crew: function (S, id, k, v) { return C.area.crew(S, id, k, v); }, // 工作區域、員工的工作範圍（規則 16）
    rev: function (S, id, on) { return typeof id === 'string' ? C.rev.handle(S, id, on) : BAD; }, // 意見簿：標記已處理，只是整理用
    soc: function (S, id, v) { return typeof id === 'string' ? C.soc.reply(S, id, v) : BAD; }, // 社群（規則 48）：回覆貼文和評論
    hy: function (S, op, id, who) { return C.hy.act(S, op, id, who); }, // 洗手間清潔（規則 20）：do 打掃、all 全部清潔、off／on 暫停使用和恢復
    pass: function (S, id, on) { return typeof id === 'string' ? C.pass.first(S, id, on) : BAD; }, // 出餐櫃（規則 22）：優先送餐
    plate: function (S, op, id, v) { return typeof id === 'string' ? C.pass.edit(S, op, id, v) : BAD; }, // 出餐櫃的設定、指定服務生（規則 25）
    ware: function (S, k, n) { return C.ware.buy(S, k, n); }, // 買餐具（規則 26）
    layout: function (S, L, Z) { return calm(S, function () { var e = E.layout(S, L, Z); if (!e) M.settle(S); return e; }); }, // 一鍵佈置和它的復原
    skin: function (S, k) { return own(C.skin, k) ? calm(S, function () { return E.skin(S, k); }) : BAD; }
  };
  /* L＝[動作, 參數…]；回傳錯誤訊息，成功＝空字串 */
  C.act = function (S, L) { if (!Array.isArray(L) || !own(ACT, L[0])) return BAD; return ACT[L[0]].apply(null, [S].concat(L.slice(1, 6))) || ''; };
  /* 前進 n 步，途中照順序執行 a＝[[第幾步之後, 動作, 參數…]…]。格式不對就丟出錯誤 */
  C.replay = function (S, n, a) {
    var i = 0, k = 0, last = 0; if (!int(n) || n < 0 || !Array.isArray(a)) throw new Error('進度格式不正確');
    a.forEach(function (x) { if (!Array.isArray(x) || !int(x[0]) || x[0] < last || x[0] > n || !own(ACT, x[1])) throw new Error('進度格式不正確'); last = x[0]; });
    for (; k < a.length; k++) { while (i < a[k][0]) { M.step(S); if (!(++i % 500)) C.events(); } C.act(S, a[k].slice(1)); } while (i < n) { M.step(S); if (!(++i % 500)) C.events(); } C.events(); return S;
  };
  C.hash = function (S) { var t = JSON.stringify(S), h = 0x811c9dc5, i; for (i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36) + '.' + t.length; }; // 只用來比對兩邊算的一不一樣，不是防偽
})(typeof window !== 'undefined' ? window : globalThis);
