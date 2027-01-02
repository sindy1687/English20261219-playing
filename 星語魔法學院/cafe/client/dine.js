/* 買完坐下吃（規則 33）的設定和統計：貨架經營 →「內用設定」。規則在 shared/shop.js 的 C.dine；要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, NAME = { 0: '全部外帶', 20: '少', 40: '一般', 60: '多' };
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); }
  function li(t, v) { return '<li><span>' + t + '</span><b>' + v + '</b></li>'; }
  function panel(s) {
    if (!F.dine) return ['<p class="hint">雲端還沒更新，暫時不能使用。</p>']; var v = C.dine.rate(s), own = boss(), H = s.hist, live = s.day.st !== 'closed', d = (live ? s.day.s : H[H.length - 1] || {}).di, n = C.grid.seats(s).length, food = C.biz.food(s), q = food ? Math.max(1, Math.floor(n * F.dine.half)) : n, sets = {}, sell = {}; C.shop.list(s).forEach(function (it) { C.shop.sh(s, it.id).set.slice(0, C.shop.cap(s, it.id)).forEach(function (k) { if (k && C.dine.can(k) && C.sw.sold(s, it, k)) sell[k] = 1; }); }); sets = Object.keys(sell);
    return ['<p class="hint">有些客人付完錢，會找位子坐下來吃。只有蛋糕、麵包、飲料、熟食、沙拉壽司、杯麵和一部分零食可以在店裡吃。</p><h3>想坐下吃的客人</h3><div class="wks">' + F.dine.set.map(function (x) { return '<button class="chip' + (x === v ? ' on' : '') + '" data-a="di-set" data-v="' + x + '" aria-pressed="' + (x === v) + '"' + (own ? '' : ' disabled') + '>' + NAME[x] + '　' + x + '%</button>'; }).join('') + '</div><p class="hint">只影響之後進店的客人，總客人數和售價不變。' + (own ? '' : '只有店主可以改。') + '</p><h3>座位</h3><ul class="sheet">' + li('店裡的座位', n + ' 個') + li('買東西的客人最多坐', n ? q + ' 個' : '沒有座位，全部外帶') + '</ul><p class="hint">' + (food ? '留一半座位給點餐的客人。' : '') + '沒有位子時會等 ' + F.shop.hold + ' 秒，還是沒有就把商品帶走。</p><h3>' + (live ? '今天' : '最近一天') + '</h3>' + (d ? '<ul class="sheet">' + li('買完坐下吃', d.i + ' 位') + li('買完帶走', d.o + ' 位') + li('想坐下吃，但沒有位子', d.n + ' 位') + '</ul>' + (d.n > d.i ? '<p class="hint">等不到位子的人比較多，多擺幾組桌椅，就會有更多人坐下。</p>' : '') : '<p class="hint">還沒有紀錄，開始營業後就會出現。</p>') + '<h3>貨架上可以在店裡吃的商品</h3>' + (sets.length ? '<div class="dig">' + sets.map(function (k) { return '<span><img src="' + A.goods(k) + '" alt="">' + C.goods[k].name + '</span>'; }).join('') + '</div>' : '<p class="hint">現在貨架上沒有可以在店裡吃的商品。</p>')];
  }
  function click(a, v) { if (!boss()) return C.ui.tip('只有店主可以改', 1); var e = C.app.act('dine', +v); if (e) C.ui.tip(e, 1); else { C.snd.play('put'); C.app.save(); } C.ui.show('store', 'dine'); }
  C.dineIn = { panel: panel, click: click };
})();
