/* 生日蛋糕預約（規則 38）的畫面：「貨架 → 生日預約」。規則在 shared/shop.js 的 C.bday；這裡只讀資料，要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, P = C.shop, E = C.econ, B = C.bday;
  function ready() { return !!F.bday; } function coin(x) { return C.ui.coin(x); }
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); } // 只有店主能決定
  function asks(s) { return ready() ? B.book(s).filter(function (o) { return o.st === 'ask'; }) : []; }
  function need(s, k) { var u = C.goods[k].use, r = {}; Object.keys(u).forEach(function (i) { var n = u[i] - E.have(s, i); if (n > 0) r[i] = n; }); return r; }
  function lacks(r) { return Object.keys(r).map(function (i) { return C.ing[i].name + ' ' + r[i] + ' 份'; }).join('、'); }
  function when(s, o) { var n = o.day - s.day.no; return o.g ? '客人已經到店裡了' : n < 1 ? s.day.st === 'open' ? '今天來拿' : '下一個營業日來拿' : n === 1 ? '下一個營業日來拿' : n + ' 個營業日後來拿'; }
  /* 每張預約做到哪裡：倉庫裡的蛋糕體、烤爐裡的，依取貨順序分給預約單 */
  function stage(s) {
    var o = {}; B.K.forEach(function (k) { var c = P.count(s, k), base = c.wh, mid = c.box, bk = P.get(s).bake.filter(function (b) { return b.dish === k; }), ok = 0, hot = []; bk.forEach(function (b) { for (var i = 0; i < b.n; i++) if (b.ok) ok++; else hot.push(b); }); var deco = s.jobs.filter(function (j) { return j.k === 'slice' && j.ref.split('/')[1] === k; })[0];
      B.todo(s, k).forEach(function (x, i) { var t; if (i === 0 && deco) t = ['deco', deco.by ? '正在裝飾' : '準備裝飾']; else if (base > 0) { base--; t = ['base', s.bd.kit > 0 ? '烤好了，等裝飾' : '烤好了，缺生日用品']; } else if (mid > 0) { mid--; t = ['wait', '正在搬進倉庫']; } else if (ok > 0) { ok--; t = ['wait', '烤好了，等人端進倉庫']; } else if (hot.length) { var b = hot.shift(); t = ['wait', '烤蛋糕中，還要 ' + Math.ceil(b.sec - b.t) + ' 秒']; } else t = ['make', '還沒開始烤']; o[x.id] = t; }); }); return o;
  }
  function pic(k) { return '<img src="' + A.goods(k) + '" alt="">'; }
  function info(k) { var g = C.goods[k]; return '<small>付款 ' + coin(g.price) + '・原料成本 ' + C.dishCost(k) + '</small><p>' + C.ui.use(g.use) + '</p>'; }
  function askRow(s, o, full) { var r = need(s, o.k), no = Object.keys(r).length; return '<article class="bdr">' + pic(o.k) + '<div><b>' + C.goods[o.k].name + '<em>想預約</em></b>' + info(o.k) + (no ? '<small class="no">原料還缺 ' + lacks(r) + '，接單後再買也可以</small>' : '') + '</div><div class="act"><button class="b go" data-a="bd-yes" data-v="' + o.id + '"' + (full || !boss() ? ' disabled' : '') + '>接單</button><button class="b" data-a="bd-no" data-v="' + o.id + '"' + (boss() ? '' : ' disabled') + '>婉拒</button></div></article>'; }
  function row(s, o, st) {
    var t = o.st === 'done' ? ['done', '做好了，留給這位客人'] : st[o.id], r = t[0] === 'make' ? need(s, o.k) : {}, no = Object.keys(r).length, b = '';
    if (boss()) { if (t[0] === 'make') b = no ? '<button class="b go" data-a="bd-ing" data-v="' + o.k + '">買原料</button>' : '<button class="b go" data-a="bd-bake" data-v="' + o.k + '">開始烤</button>'; else if (t[0] === 'base') b = s.bd.kit > 0 ? '<button class="b go" data-a="bd-deco" data-v="' + o.k + '">去裝飾</button>' : '<button class="b go" data-a="bd-kit">買生日用品</button>'; if (o.day > s.day.no) b += '<button class="lk" data-a="bd-off" data-v="' + o.id + '">取消預約</button>'; }
    return '<article class="bdr">' + pic(o.k) + '<div><b>' + C.goods[o.k].name + '<em>' + when(s, o) + '</em></b><small class="stt ' + (o.st === 'done' ? 'yes' : t[0] === 'make' ? 'no' : '') + '">' + t[1] + '</small><small>付款 ' + coin(C.goods[o.k].price) + '</small>' + (no ? '<small class="no">原料還缺 ' + lacks(r) + '</small>' : '') + '</div><div class="act">' + b + '</div></article>';
  }
  function panel(s) {
    if (!ready()) return ['<p class="hint">雲端還沒更新，暫時不能使用。</p>']; var Q = F.bday, m = B.miss(s), A1 = asks(s), L = B.open(s).sort(function (a, b) { return a.day - b.day || a.at - b.at; }), K = Q.kit, n = s.bd ? s.bd.kit : 0, st = stage(s), full = L.length >= Q.max, c = K.lot * K.cost, d = s.day.s.bd;
    var h = m ? '<div class="pay bad"><b>還不會有人預約：需要' + m + '</b><small>要有 ' + Q.lv + ' 級、烤爐、蛋糕裝飾台和一般收銀台。</small></div>' : '';
    h += '<div class="pay au bdk"><img src="' + A.misc.bdkit + '" alt=""><b>生日用品 ' + n + ' 份</b><small>蠟燭和裝飾，每顆生日蛋糕用 1 份。' + (s.auto.goods ? '有接單時，店長看到少於 ' + K.low + ' 份會自動買。' : '') + '</small>' + (boss() && !m ? '<button class="b go" data-a="bd-kit"' + (n + K.lot > K.max || s.coin < c ? ' disabled' : '') + '>買 ' + K.lot + ' 份 ' + coin(c) + '</button>' : '') + '</div>';
    if (A1.length) h += '<h3>想預約的客人<small class="bdh">' + (full ? '已經接滿 ' + Q.max + ' 張，做完再接' : '婉拒不扣分，打烊前沒回覆就會取消') + '</small></h3><div class="li">' + A1.map(function (o) { return askRow(s, o, full); }).join('') + '</div>';
    h += '<h3>接下來的預約 ' + L.length + '／' + Q.max + '</h3>' + (L.length ? '<div class="li">' + L.map(function (o) { return row(s, o, st); }).join('') + '</div>' : '<div class="bdn"><img src="' + A.misc.bdnote + '" alt=""><p>目前沒有預約。' + (m ? '' : '營業時偶爾會有客人來訂，到時候會提醒你。') + '</p></div>');
    return [h + '<p class="hint">順序：烤蛋糕 → 到蛋糕裝飾台裝飾 ' + Q.deco + ' 秒 → 客人下一個營業日來拿，到收銀台付錢。有廚師上班會自己烤、自己裝飾。客人到店後最多等 ' + Q.wait + ' 秒。' + (d ? '今天交出 ' + d.n + ' 個，收入 ' + C.ui.n(d.v) + (d.m ? '，沒等到 ' + d.m + ' 位' : '') + '。' : '') + '</p>'];
  }
  function free(s) { return C.grid.role(s, 'oven').filter(function (q) { return !P.bakeAt(s, q.id); })[0]; }
  function click(a, v) {
    var s = C.app.S, e = '', t; if (a === 'bd-open') return C.ui.show('store', 'bday'); if (!boss()) return C.ui.tip('只有店主可以決定', 1);
    if (a === 'bd-ing') { C.ui.buyIng(need(s, v)); return C.ui.tip('缺的原料已經放進購物車，按「購買」就好'); }
    if (a === 'bd-off' && !confirm(B.book(s).some(function (o) { return o.id === v && o.c; }) ? '要取消這張預約嗎？已經做好的生日蛋糕會報廢。' : '要取消這張預約嗎？不會扣分。')) return;
    if (a === 'bd-bake') { t = free(s); e = t ? C.app.act('bake', t.id, v, 1) : '烤爐都在使用中'; if (!e) t = '開始烤' + C.goods[v].name; }
    else if (a === 'bd-deco') { t = C.grid.role(s, 'cut').filter(function (q) { return P.reach(s, q); })[0]; e = t ? C.app.act('job', 'slice', t.id + '/' + v) : '走不到蛋糕裝飾台'; if (!e) t = '去裝飾' + C.goods[v].name; }
    else { e = C.app.act('bday', a.slice(3), v || undefined); t = { yes: '接單了，客人下一個營業日來拿', no: '婉拒了，不會扣分', off: '預約取消了', kit: '買了 ' + F.bday.kit.lot + ' 份生日用品' }[a.slice(3)]; }
    if (e) C.ui.tip(e, 1); else { C.snd.play(a === 'bd-kit' ? 'pay' : 'tap'); C.ui.tip(t); C.app.save(); } if (C.ui.open() === 'store') C.ui.show('store');
  }
  function event(k, o) { var n = C.goods[o.k].name; if (k === 'bdask') C.ui.tip('有客人想訂' + n + '，到「貨架 → 生日預約」回覆'); else if (k === 'bddone') C.ui.tip(n + '裝飾好了，留給預約的客人'); else if (k === 'bdcome') C.ui.tip(o.ok ? '預約的客人來拿' + n + '了' : '預約的客人來了，' + n + '還沒做好！', !o.ok); }
  function orders(s) { // 右邊的「目前訂單」：還沒回覆的、客人在等的
    return asks(s).map(function (o) { return '<article><img src="' + A.goods(o.k) + '" alt=""><div><b>生日蛋糕預約</b><small>' + C.goods[o.k].name + '</small></div><button data-a="bd-open">查看</button></article>'; }).concat(s.guests.filter(function (g) { return g.st === 'await'; }).map(function (g) { return '<article><img src="' + A.goods(name(s, g, 1)) + '" alt=""><div><b>' + A.guestName(g) + '等生日蛋糕</b><small>還能等 ' + Math.max(0, Math.ceil(F.bday.wait - g.t)) + ' 秒</small></div><button data-a="bd-open">查看</button></article>'; }));
  }
  function name(s, g, key) { var o = B.book(s).filter(function (x) { return x.g === g.id; })[0], k = o ? o.k : g.buy && g.buy.cart[0] ? g.buy.cart[0][0] : B.K[0]; return key ? k : C.goods[k].name; }
  C.party = { ready: ready, asks: asks, panel: panel, click: click, event: event, orders: orders, name: name };
})();
