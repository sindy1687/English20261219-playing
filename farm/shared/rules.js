/* 農場規則：不碰畫面、不讀時鐘。時間 now（毫秒）一律由外面傳進來：第 1 批是裝置時間，第 2 批改用伺服器時間。
 * 一塊田：null＝空的；{ c: 作物, w: 澆過幾次, at: 最後一次澆水的時間 }。長了多久由 w 和 at 算出來，所以關掉網頁也會長。 */
(function (G) {
  'use strict';
  var F = G.FARM = G.FARM || {}, C = F.cfg, own = Object.prototype.hasOwnProperty, MAX = C.open + C.land.length;
  function crop(k) { return typeof k === 'string' && own.call(F.crop, k) ? F.crop[k] : null; }
  function int(v, a, b) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= a && v <= b; }
  function need(lv) { return lv >= C.maxLv ? 0 : Math.floor(C.expBase * Math.pow(lv, C.expPow)); }
  function fresh(now) { var p = []; while (p.length < C.open) p.push(null); return { ver: C.ver, lv: 1, exp: 0, coin: C.coin, now: Math.floor(now), plots: p, bag: {}, tot: { plant: 0, water: 0, harvest: 0, sold: 0, earn: 0 }, got: {} }; }
  /* 一塊田的狀況：st＝empty 空的、dry 等澆水、grow 成長中、ripe 可以收成；pic＝用哪張圖；left＝這一段還要幾秒；f＝整體進度 0～1 */
  function look(S, i, now) {
    var p = S.plots[i], c = p && crop(p.c), seg, t, f; if (!c) return { st: 'empty', pic: '', left: 0, f: 0 };
    seg = c.sec / C.waters; t = p.w ? Math.max(0, Math.min(seg, (now - p.at) / 1000)) : 0; f = p.w ? ((p.w - 1) * seg + t) / c.sec : 0;
    var done = !p.w || t >= seg; return { c: p.c, st: f >= 1 ? 'ripe' : done ? 'dry' : 'grow', left: done ? 0 : Math.ceil(seg - t), f: f, pic: f >= 1 ? 'ripe' : f >= .5 ? 'half' : f >= .2 ? 'sprout' : 'seed', w: p.w };
  }
  function tick(S, now) { now = Math.floor(now); if (now > S.now) S.now = now; return S.now; } // 時間只往前：把裝置時間調回去不會壞掉
  /** 種子要多少錢。完全沒有錢、沒有作物也沒有收成時，胡蘿蔔種子免費，不會卡住 */
  function seedCost(S, k) { var c = crop(k); return k === 'carrot' && S.coin < c.seed && !S.plots.some(Boolean) && !Object.keys(S.bag).length ? 0 : c.seed; }
  function addExp(S, n) { if (S.lv >= C.maxLv) return; S.exp += n; while (S.lv < C.maxLv && S.exp >= need(S.lv)) { S.exp -= need(S.lv); S.lv++; } if (S.lv >= C.maxLv) S.exp = 0; }
  var DO = {
    plant: function (S, now, i, k) { var c = crop(k), n; if (!c) return '沒有這種種子'; if (S.plots[i]) return '這塊田已經有作物了'; if (S.lv < c.lv) return c.zh + '要農場 ' + c.lv + ' 級才能種'; n = seedCost(S, k); if (S.coin < n) return '農場幣不夠買' + c.zh + '種子'; S.coin -= n; S.plots[i] = { c: k, w: 0, at: now }; S.tot.plant++; return ''; },
    water: function (S, now, i) { var v = look(S, i, now); if (v.st !== 'dry') return v.st === 'empty' ? '先種下種子' : v.st === 'ripe' ? '已經成熟，可以收成了' : '土還是濕的，不用澆水'; S.plots[i].w++; S.plots[i].at = now; S.tot.water++; return ''; },
    harvest: function (S, now, i) { var v = look(S, i, now), c; if (v.st !== 'ripe') return v.st === 'empty' ? '這塊田還沒有作物' : '還沒有成熟'; c = crop(v.c); if ((S.bag[v.c] || 0) + c.out > C.bagMax) return '倉庫放不下' + c.zh + '了，先賣掉一些'; S.bag[v.c] = (S.bag[v.c] || 0) + c.out; S.got[v.c] = (S.got[v.c] || 0) + c.out; S.plots[i] = null; S.tot.harvest++; addExp(S, c.exp); return ''; },
    dig: function (S, now, i) { if (!S.plots[i]) return '這塊田是空的'; S.plots[i] = null; return ''; } // 鏟除：種子不退
  };
  /** 改變農場的唯一入口。a＝[動作, …]；成功回傳空字串，失敗回傳原因而且什麼都不改 */
  function act(S, a, now) {
    if (!Array.isArray(a)) return '看不懂這個動作'; now = tick(S, now); var k = a[0], n, c, L;
    if (own.call(DO, k)) return int(a[1], 0, S.plots.length - 1) ? DO[k](S, now, a[1], a[2]) : '沒有這塊田';
    if (k === 'sell') { c = crop(a[1]); n = a[2]; if (!c) return '沒有這種作物'; if (!int(n, 1, S.bag[a[1]] || 0)) return '數量不對'; if (S.coin + n * c.price > C.coinMax) return '農場幣太多了，放不下'; S.bag[a[1]] -= n; if (!S.bag[a[1]]) delete S.bag[a[1]]; S.coin += n * c.price; S.tot.sold += n; S.tot.earn += n * c.price; return ''; }
    if (k === 'land') { L = next(S); if (!L) return '田地已經全部開墾了'; if (S.lv < L[0]) return '農場 ' + L[0] + ' 級才能開墾這塊田'; if (S.coin < L[1]) return '農場幣不夠，開墾要 ' + L[1]; S.coin -= L[1]; S.plots.push(null); return ''; }
    return '看不懂這個動作';
  }
  function next(S) { return C.land[S.plots.length - C.open] || null; } // 下一塊田：[需要等級, 價格]
  /* ---------- 讀檔：看不懂就丟出錯誤，由畫面處理；不會默默換成空白農場 ---------- */
  var MIGRATE = {};
  function load(text) {
    var S = JSON.parse(text), bad = function (t) { throw new Error(t || '存檔格式不正確'); }, k; if (!S || typeof S !== 'object' || !int(S.ver, 1, 1e6)) bad(); if (S.ver > C.ver) bad('存檔來自較新的版本，請重新整理網頁'); while (S.ver < C.ver) { if (!MIGRATE[S.ver]) bad('沒有版本 ' + S.ver + ' 的升級方式'); MIGRATE[S.ver](S); S.ver++; }
    if (!int(S.lv, 1, C.maxLv) || !int(S.exp, 0, 1e9) || !int(S.coin, 0, C.coinMax) || !int(S.now, 0, 1e15) || !Array.isArray(S.plots) || S.plots.length < C.open || S.plots.length > MAX) bad();
    S.plots.forEach(function (p) { if (p !== null && (typeof p !== 'object' || !crop(p.c) || !int(p.w, 0, C.waters) || !int(p.at, 0, S.now))) bad(); });
    [['bag', 1], ['got', 1]].forEach(function (x) { var o = S[x[0]]; if (!o || typeof o !== 'object') bad(); for (k in o) if (!crop(k) || !int(o[k], x[1], 1e9)) bad(); }); if (!S.tot || ['plant', 'water', 'harvest', 'sold', 'earn'].some(function (t) { return !int(S.tot[t], 0, 1e12); })) bad(); return S;
  }
  F.R = { fresh: fresh, load: load, dump: function (S) { return JSON.stringify(S); }, act: act, look: look, tick: tick, need: need, next: next, seedCost: seedCost, crop: crop, max: MAX };
})(typeof window !== 'undefined' ? window : globalThis);
