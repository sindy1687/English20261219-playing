/* 配送接收區（規則 30）的畫面：點平板車打開的面板、車上的紙箱要畫在哪裡。規則在 shared/shop.js 的 dock、landed、haul、setDock；這裡只讀資料，要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, P = C.shop, R = C.grid;
  function esc(t) { return C.ui.esc(t); } function ready() { return !!F.recv; }
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); } // 只有店主能設定
  function isPart(it) { var v = C.app.vis(); return !!it && it.k === F.recv.k && (!v || v.co); }
  function cur(s) { return s.shop && s.shop.rc || ''; } // 設定成接收區的那一座
  function sum(L) { return L.reduce(function (n, x) { return n + x.n; }, 0); }
  function job(s, id) { var j = s.jobs.filter(function (x) { return x.k === 'haul' && x.ref === id; })[0]; return j && { j: j, w: s.workers.filter(function (x) { return x.id === (j.by || j.want); })[0] }; }
  function who(w) { return !w ? '' : w.k ? C.job[w.k].name + w.name : C.co.label(w) || '自己'; }
  function hands(s) { return s.workers.filter(function (w) { return w.hl && w.box && w.box.length; }); } // 正在往倉庫搬的人
  function crew(s) { return C.staff.list(s).some(function (w) { return C.staff.on(w) && !w.off.fill && C.job[w.k].can.indexOf('fill') >= 0; }); }
  function goods(x) { return Object.keys(x.cart).map(function (k) { return C.goods[k].name + '×' + x.cart[k]; }).join('、'); }
  function row(s, x) {
    var q = job(s, x.id), left = Math.max(0, Math.ceil(F.recv.wait - (x.w || 0))); return '<article><img src="' + A.fu('box-large', 0) + '" alt=""><div><b>' + P.supplier(x.sup).name + '　還有 ' + x.n + ' 件</b><small>' + goods(x) + '</small><small class="stt' + (q ? ' yes' : '') + '">' + (q ? esc(who(q.w)) + (q.j.by ? '正在搬' : '等一下來搬') : '等人來搬，' + left + ' 秒後由送貨員搬進倉庫') + '</small></div><span class="hyb"><button class="b go" data-a="rc-go" data-v="' + x.id + '"' + (q ? ' disabled' : '') + '>自己搬</button></span></article>';
  }
  function panel(s, sub) {
    if (!ready()) return { t: '平板車', h: '<p class="hint">雲端還沒更新，暫時不能使用。</p>', sub: sub }; var it = C.econ.item(s, sub), Q = F.recv, c = cur(s), own = boss(), L, H, W; if (!it || it.k !== Q.k) return { t: '平板車', h: '<p class="hint">找不到這座平板車。</p>', sub: sub };
    var how = '<p class="hint psn">星空批發、晨露農場、月港貿易的貨會先放在平板車上，補貨員、店長或你搬進倉庫後才能賣。一趟最多搬 ' + Q.box + ' 件，能力每 1 點多搬 ' + Q.ab + ' 件。超過 ' + Q.wait + ' 秒沒有人搬，送貨員會自己搬進倉庫。街角批發、供應商和店長自動進貨，照樣直接進倉庫。</p>';
    if (c !== it.id) return { t: '平板車', c: 'wide', sub: it.id, h: '<div class="regs hy"><article><img src="' + A.fu(it.k, it.d) + '" alt=""><div><b>' + (c ? '另一座平板車是配送接收區' : '還沒有配送接收區') + '</b><small>' + (c ? '全店只有一座，改用這一座後，原本那座就不再收貨。' : '現在批發商的貨送到後，會直接進倉庫。') + '</small></div></article></div>' + how, f: own ? '<button class="b go" data-a="rc-set" data-v="' + it.id + '">' + (c ? '改用這一座' : '設為配送接收區') + '</button>' : '<span class="sum">只有店主可以設定</span>' };
    L = P.landed(s); H = hands(s); W = P.ships(s).filter(function (x) { return !x.ok; });
    return { t: '配送接收區', c: 'wide', sub: it.id, h: (P.dock(s) ? '' : '<p class="hint"><b>走不到這座平板車：</b>貨會直接進倉庫，請把它移到走得到的地方。</p>') + (crew(s) ? '' : '<p class="hint"><b>現在沒有可以搬貨的員工：</b>按「自己搬」，或等送貨員搬進倉庫。</p>') +
      '<div class="regs hy">' + (L.length ? L.map(function (x) { return row(s, x); }).join('') : '<p class="hint">平板車上沒有貨。</p>') + H.map(function (w) { return '<article><img src="' + A.fu('box-small', 0) + '" alt=""><div><b>' + esc(who(w)) + '</b><small class="stt yes">正把 ' + w.box.length + ' 件搬進倉庫</small></div></article>'; }).join('') + '</div>' + (W.length ? '<h3 class="psh">還在路上</h3>' + C.store.road(s, W) : '') + how, f: '<span class="sum">待搬 ' + sum(L) + ' 件</span>' + (own ? '<button class="b" data-a="rc-set" data-v="">取消接收區</button>' : '') + '<button class="b" data-a="rc-buy">進貨目錄</button>' };
  }
  function click(a, v) {
    var e; if (a === 'rc-buy') return C.ui.show('store', 'buy'); if (a === 'rc-open') return C.ui.show('recv', v || cur(C.app.vis() ? C.app.vis().S : C.app.S));
    if (a === 'rc-set') { if (!boss()) return C.ui.tip('只有店主可以設定', 1); e = C.app.act('recv', v); if (!e) { C.snd.play('put'); C.ui.tip(v ? '設定好了，批發商的貨會先送到這裡' : '取消了，批發商的貨會直接進倉庫'); C.app.save(); } } else { e = C.app.act('job', 'fill', v); if (!e) C.snd.play('tap'); }
    if (e) C.ui.tip(e, 1); C.ui.show('recv');
  }
  /* 車上的紙箱：每 12 件一箱，最多 6 箱。四個箱子在檯面上，兩個疊在上面。回傳 [[x, y, 圖的方向]…]，座標是平板車那張圖（168 寬）的點，從後面往前排 */
  var DECK = [[27, 80, 64, 36, 45, -21], [27, 55, 67, -34, 48, 28]]; // 正面、背面的檯面：左邊的角，長邊、短邊的方向；另外兩個方向左右相反
  function boxes(s, it) {
    if (!ready() || cur(s) !== it.id) return []; var n = sum(P.landed(s)), m = Math.min(6, Math.ceil(n / F.recv.box)), q = DECK[it.d > 1 ? 1 : 0], o = [], i, u, v, x; // 方向 0、3 的把手在左邊，1、2 在右邊
    for (i = 0; i < m; i++) { u = i < 4 ? [.34, .78][i >> 1] : .56; v = i < 4 ? [.72, .28][i % 2] : [.72, .28][i - 4]; if (it.d > 1) v = 1 - v; x = q[0] + q[2] * u + q[4] * v; o.push([it.d === 1 || it.d === 2 ? 168 - x : x, q[1] + q[3] * u + q[5] * v - (i < 4 ? 0 : 17), it.d % 2, i < 4 ? 0 : 1]); }
    return o.sort(function (a, b) { return a[3] - b[3] || a[1] - b[1]; });
  }
  function word(s, it) { return cur(s) === it.id && P.landed(s).some(function (x) { return !job(s, x.id); }); } // 要不要掛「待搬」的牌子
  C.panels.recv = panel; C.recv = { ready: ready, isPart: isPart, job: job, boxes: boxes, word: word, click: click, open: function (id) { C.ui.show('recv', id); } };
})();
