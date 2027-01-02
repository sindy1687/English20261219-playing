/* 餐具循環（規則 26）的畫面：點洗碗台、回收櫃、餐具櫃打開的面板，還有設備上、桌上、手上的餐具要畫在哪裡。規則在 shared/staff.js 的 C.ware；這裡只讀資料，要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, R = C.grid, D = C.ware, qty = 5;
  function esc(t) { return C.ui.esc(t); } function ready() { return !!F.ware && !!C.app.S.dw; }
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); } // 只有店主能買餐具
  function isPart(it) { return !!it && /^(sink|back|ware)$/.test(C.fu[it.k].role || ''); }
  function name(k) { return F.ware.list[k][0]; }
  var RN = { sink: '洗碗台', back: '髒餐具回收櫃', ware: '乾淨餐具櫃' };
  function washer(s, id) { var j = s.jobs.filter(function (x) { return x.k === 'wash' && x.ref === id; })[0]; return j && { j: j, w: j.by && s.workers.filter(function (x) { return x.id === j.by; })[0] }; } // 誰在用這座洗碗台
  function prog(s, q) { return q && q.w && q.w.step === 1 && q.w.st === 'do' ? Math.min(1, q.w.t / D.sec(q.w)) : 0; } // 洗到哪裡了 0～1
  function who(w) { return w.k ? C.job[w.k].name + w.name : C.co.label(w) || '自己'; }
  function state(s, it) { var q = washer(s, it.id), w = q && q.w; if (!q) return '空的'; if (!w) return '等人來洗'; return who(w) + (w.step === 1 ? w.st === 'do' ? '正在洗 ' + D.sum(w.dw) + ' 件，' + Math.floor(prog(s, q) * 100) + '%' : '把髒餐具端過來' : w.step ? '把洗好的放回餐具櫃' : '去回收櫃拿髒餐具'); }
  function miss(s, o) { var k = ready() && (o.st === 'new' || o.sk) && !D.free(s, D.of(o.dish)) && D.miss(s, o); return k ? '缺少' + name(k) : ''; } // 訂單上的提示
  function lowIng(s, o) { var u = C.md[o.dish].use; return o.st === 'new' && Object.keys(u).some(function (k) { return C.econ.have(s, k) < u[k]; }); }
  function panel(s, sub) {
    if (!ready()) return { t: '餐具管理', h: '<p class="hint">雲端還沒更新，暫時不能使用。</p>', sub: sub }; var on = D.on(s), L = D.lack(s), own = boss(), K = Object.keys(F.ware.list), sinks = R.role(s, 'sink'), back = D.sum(s.dw.r), cap = F.ware.back * R.role(s, 'back').length, left = D.cap(s) - D.sum(s.dw.n), put = function (r) { return !R.role(s, r).length; };
    return { t: '餐具管理', c: 'wide', sub: sub, h: self(s) + (on ? D.room(s) < 1 ? '<p class="hint"><b>回收櫃滿了：</b>髒餐具會留在桌上，先去洗碗。</p>' : '' : '<p class="hint"><b>餐具還沒有開始循環：</b>' + L.map(function (r) { return RN[r] + (put(r) ? '還沒擺' : '走不到'); }).join('、') + '。三座都擺好，客人吃完的餐具才要洗；現在照原本的方式營業。' + (L.some(put) ? '「建造 → 家具背包」有送的。' : '') + '</p>') +
      (sinks.length ? '<div class="regs hy">' + sinks.map(function (it, i) { var q = washer(s, it.id), p = prog(s, q); return '<article><img src="' + A.fu(it.k, it.d) + '" alt=""><div><b>' + (i + 1) + ' 號洗碗台</b>' + (p ? '<span class="hyv ok"><i class="bar"><u style="width:' + Math.max(3, p * 100) + '%"></u></i></span>' : '') + '<small class="stt' + (q && q.w ? ' yes' : '') + '">' + esc(state(s, it)) + '</small><small>回收櫃有 ' + back + ' / ' + cap + ' 件髒餐具</small></div><span class="hyb"><button class="b go" data-a="dw-wash" data-v="' + it.id + '"' + (q || !D.can(s, it.id) || C.app.vis() ? ' disabled' : '') + '>自己洗</button></span></article>'; }).join('') + '</div>' : '') +
      '<h3 class="psh">餐具<small>餐具櫃 ' + D.sum(s.dw.n) + ' / ' + D.cap(s) + ' 件</small></h3>' + (own ? '<div class="wks">' + [1, 5, 10, 20].map(function (n) { return '<button class="chip' + (n === qty ? ' on' : '') + '" data-a="dw-qty" data-v="' + n + '" aria-pressed="' + (n === qty) + '">一次買 ' + n + ' 件</button>'; }).join('') + '</div>' : '') +
      '<div class="regs hy dwl">' + K.map(function (k) { var c = D.count(s, k), p = F.ware.list[k][1] * qty, v = c.all ? c.clean / c.all * 100 : 0, o = [['使用中', c.use], ['桌上', c.table], ['回收櫃', c.back], ['搬運、清洗', c.hand]].filter(function (x) { return x[1]; }); return '<article><img src="' + A.ware[k] + '" alt=""><div><b>' + name(k) + '</b><span class="hyv ' + (v >= 50 ? 'ok' : v >= 20 ? 'so' : 'bad') + '"><i class="bar"><u style="width:' + Math.max(3, v) + '%"></u></i><small>乾淨 ' + c.clean + ' / ' + c.all + '</small></span><small class="stt">' + (o.length ? o.map(function (x) { return x[0] + ' ' + x[1]; }).join('・') : c.all ? '全部收在餐具櫃' : '還沒有這種餐具') + '</small></div>' + (own ? '<span class="hyb"><button class="b" data-a="dw-buy" data-v="' + k + '"' + (left < qty || s.coin < p ? ' disabled' : '') + '>' + (left < qty ? '放不下了' : '買 ' + C.ui.coin(p)) + '</button></span>' : '') + '</article>'; }).join('') + '</div>' +
      '<p class="hint psn">開始製作料理時，會拿走一件乾淨的餐具。客人吃完後，有人收到回收櫃，洗好再放回餐具櫃。回收櫃有 ' + F.ware.min + ' 件、或放了 ' + F.ware.old + ' 秒，清潔員或店長就會去洗；兩種都沒有上班時，閒著的服務生會幫忙。餐具買了不能賣掉。</p>', f: '' };
  }
  function self(s) { // 客人自己收碗盤：哪些區域有開、今天的成果
    if (!F.bus) return ''; var L = (s.areas || []).filter(function (a) { return a.sv; }), d = s.day.s.bu; return '<p class="hint"><b>客人自己收碗盤：</b>' + (L.length ? L.map(function (a) { return esc(a.n) + '（' + (a.sv === 1 ? '客人自己收' : '混合') + '）'; }).join('、') + (d ? '。今天有 ' + d[0] + ' 位客人自己收了 ' + d[1] + ' 件' + (d[2] ? '，' + d[2] + ' 位等不到空位，改由員工收' : '') : '') + '。' : '還沒有開。到「建造 → 工作區域」框出餐桌，按「編輯」，在「吃完的碗盤誰來收」選「客人自己收」。') + '</p>';
  }
  function click(a, v) {
    var e = ''; if (a === 'dw-qty') { qty = +v; return C.ui.show('ware'); } if (a === 'dw-open') return C.ui.show('ware');
    if (a === 'dw-wash') { e = C.app.act('job', 'clean', v); if (!e) C.snd.play('tap'); } else if (a === 'dw-buy') { if (!boss()) return C.ui.tip('只有店主可以買餐具', 1); e = C.app.act('ware', v, qty); if (!e) { C.snd.play('pay'); C.ui.tip('買了 ' + qty + ' 件' + name(v)); C.app.save(); } }
    if (e) C.ui.tip(e, 1); C.ui.show('ware');
  }
  /* 設備上的餐具：回傳 [[圖, x, y, 大小]…]，座標是朝右下那張圖（168 寬）的點，朝左下的左右相反 */
  function each(o) { var L = []; Object.keys(F.ware.list).forEach(function (k) { for (var i = 0; i < (o[k] || 0); i++) L.push(k); }); return L; }
  function on(s, it) {
    var r = C.fu[it.k].role, L = [], x = function (v) { return it.d % 2 ? 168 - v : v; }; if (!ready()) return L;
    if (r === 'back') { var B = R.role(s, 'back'), q = each(s.dw.r), n = F.ware.back, i0 = B.indexOf(it) * n; q.slice(i0, i0 + n).filter(function (k, i) { return !(i % 2); }).forEach(function (k, i) { var u = (i % 4 + .5) / 4, t = Math.floor(i / 4); L.push(['dd-' + k, x(77 + 48 * u), [112, 86, 59][t] - 20 * u, 19]); }); }
    else if (r === 'ware') Object.keys(F.ware.list).forEach(function (k, i) { var c = s.dw.c[k], m = c && Math.min(3, Math.ceil(c / Math.max(1, s.dw.n[k]) * 3)), t = Math.floor(i / 3), u = (i % 3 + .5) / 3; for (var j = 0; j < m; j++) L.push(['dw-' + k, x(74 + 50 * u), [76, 109, 136][t] - 23 * u - j * 3.5, 19]); });
    else { var w = washer(s, it.id); w = w && w.w; if (w && w.step === 1 && w.st === 'do') each(w.dw).slice(0, 3).forEach(function (k, i) { L.push([(prog(s, { w: w }) > (i + 1) / 4 ? 'dw-' : 'dd-') + k, x(76 + i * 12), 50 - (i % 2) * 5, 22]); }); } return L;
  }
  function hand(w) { return w.dw ? each(w.dw).slice(0, 4).map(function (k) { return (w.dc ? 'dw-' : 'dd-') + k; }) : []; } // 手上端的
  function table(s, id) { var o = s.dw && s.dw.t[id]; return o ? each(o).slice(0, 4).map(function (k) { return 'dd-' + k; }) : []; } // 桌上的
  C.panels.ware = panel; C.wares = { ready: ready, isPart: isPart, name: name, miss: miss, lowIng: lowIng, washer: washer, prog: prog, on: on, hand: hand, table: table, click: click, open: function (id) { C.ui.show('ware', id); } };
})();
