/* 出餐櫃（規則 22）的畫面：點櫃子打開的面板、櫃子上每一格的位置。規則在 shared/sim.js 的 C.pass；這裡只讀資料，要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, R = C.grid, P = C.pass;
  function esc(t) { return C.ui.esc(t); } function ready() { return !!F.pass; }
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); } // 優先送餐只有店主能設定
  function isPass(it) { return !!it && C.fu[it.k].role === 'pass'; }
  /* 第 i 格在圖上的位置 [x, y, 餐點大小, 前後]：檯面四個角（左、上、右、下）分成兩排，先放靠近服務生的那一排 */
  function slot(k, d, i) { var q = A.pass[k], n = C.fu[k].hold, c = Math.ceil(n / 2), u = .07 + .86 * ((i >> 1) + .5) / c, v = i & 1 ? .27 : .71, x = q[0][0] + (q[1][0] - q[0][0]) * u + (q[2][0] - q[0][0]) * v, y = q[0][1] + (q[1][1] - q[0][1]) * u + (q[2][1] - q[0][1]) * v; return [d % 2 ? 232 - x : x, y, n < 5 ? 25 : n < 7 ? 22 : n < 13 ? 19 : 17, y / 1000]; }
  function guest(s, o) { return s.guests.filter(function (g) { return g.id === o.g; })[0]; }
  function seat(s, o) { // 幾號桌、第幾個座位
    var g = guest(s, o), c = g && R.get(s).id[g.seat], t = c && R.tableOf(s, c), L; if (!t) return '客人不在座位上'; L = R.seats(s).filter(function (x) { return R.tableOf(s, x) === t; }); return (R.floor(t.x) ? (R.floor(t.x) + 1) + 'F ' : '') + (R.role(s, 'table').indexOf(t) + 1) + ' 號桌・座位 ' + (L.indexOf(c) + 1);
  }
  function who(s, o) { var j = s.jobs.filter(function (x) { return x.o === o.id && x.by; })[0] || s.jobs.filter(function (x) { return x.o === o.id; })[0], w = j && s.workers.filter(function (x) { return x.id === (j.by || j.want); })[0]; return !w ? '' : w.k ? C.job[w.k].name + w.name : C.co.label(w) || '自己'; }
  function word(s, o) { // 訂單現在在哪裡
    var n = who(s, o), put = P.busy(s, o.id, 'put'); if (o.st === 'new') return n ? '等' + n + '製作' : '等待製作'; if (o.st === 'cook') return '製作中'; if (o.st === 'carry') return put ? n + '端去出餐櫃' : n + '送餐中'; if (o.ct) return n ? n + '要送' : '等服務生來拿'; return put ? n + '正在盛盤' : P.list(s).length && !P.open(s).length ? '櫃子滿了，先留在設備上' : n ? '等' + n + '來拿' : '在設備上';
  }
  function row(s, o, own) {
    var mine = s.jobs.some(function (j) { return j.o === o.id; }), wait = Math.max(0, Math.floor(s.now - (o.ct || o.eq && o.st === 'ready' ? o.r : o.t))), b = ''; if (own && /^(new|cook|ready)$/.test(o.st)) b += '<button class="b' + (o.pri ? ' on' : '') + '" data-a="ps-pri" data-v="' + o.id + '" aria-pressed="' + !!o.pri + '">' + (o.pri ? '取消優先' : '優先送餐') + '</button>';
    if (o.st === 'ready' && !o.ct && P.canPut(s, o) && !mine) b += '<button class="b" data-a="ps-put" data-v="' + o.id + '">端到櫃子</button>'; if (o.st === 'ready' && !mine) b += '<button class="b go" data-a="ps-go" data-v="' + o.id + '">自己送</button>';
    return '<article class="ps"><img src="' + A.dish[o.dish] + '" alt=""><div><b>' + C.dish[o.dish].name + (o.pri ? '（優先）' : '') + '</b><small>' + seat(s, o) + '・' + (o.ct ? '放了 ' : o.st === 'ready' ? '做好 ' : '點餐 ') + wait + ' 秒</small><small class="stt' + (o.ct || o.st === 'carry' ? ' yes' : '') + '">' + esc(word(s, o)) + '</small></div><span class="hyb">' + b + '</span></article>';
  }
  function panel(s, sub) {
    if (!ready()) return { t: '出餐櫃', h: '<p class="hint">雲端還沒更新，暫時不能使用。</p>', sub: sub }; var L = R.role(s, 'pass'), it = L.filter(function (x) { return x.id === sub; })[0] || L[0], own = boss(); if (!it) return { t: '出餐櫃', h: '<p class="hint">店裡還沒有出餐櫃。「建造 → 廚房」可以擺一座。</p>', sub: '' };
    var f = C.fu[it.k], on = P.orders(s, it.id).sort(function (a, b) { return (b.pri || 0) - (a.pri || 0) || a.r - b.r; }), rest = Object.keys(s.orders).map(function (i) { return s.orders[i]; }).filter(function (o) { return !o.ct && /^(new|cook|ready|carry)$/.test(o.st); }), rank = { ready: 0, carry: 1, cook: 2, 'new': 3 }, ok = P.list(s).indexOf(it) >= 0, step = P.steps(s, it); rest.sort(function (a, b) { return rank[a.st] - rank[b.st] || a.t - b.t; });
    return { t: f.name, c: 'wide', sub: it.id, h: (L.length > 1 ? '<div class="wks">' + L.map(function (x, i) { return '<button class="chip' + (x === it ? ' on' : '') + '" data-a="ps-open" data-v="' + x.id + '" aria-pressed="' + (x === it) + '">' + (i + 1) + ' 號（' + P.orders(s, x.id).length + '/' + C.fu[x.k].hold + '）</button>'; }).join('') + '</div>' : '') + '<div class="regs hy">' +
      (!ok ? '<p class="hint"><b>前後兩面都走不到：</b>餐點會照原本的方式，直接從設備送給客人。</p>' : on.length >= f.hold ? '<p class="hint"><b>櫃子滿了：</b>' + (P.open(s).length ? '接下來的餐點會放到其他櫃子。' : '做好的餐點會留在設備上，設備要等餐點拿走才能做下一份。') + '</p>' : '') + (C.staff.list(s).some(function (w) { return C.staff.on(w) && !w.off.serve && C.job[w.k].can.indexOf('serve') >= 0; }) ? '' : '<p class="hint"><b>現在沒有可以送餐的員工：</b>按「自己送」，或請一位服務生。</p>') + (on.length ? on.map(function (o) { return row(s, o, own); }).join('') : '<p class="hint">櫃子上沒有餐點。</p>') + '</div>' + (rest.length ? '<h3 class="psh">正在等待的訂單</h3><div class="regs hy">' + rest.slice(0, 12).map(function (o) { return row(s, o, own); }).join('') + '</div>' + (rest.length > 12 ? '<p class="hint">還有 ' + (rest.length - 12) + ' 份。</p>' : '') : '') +
      '<p class="hint psn">廚師或咖啡師把做好的餐點端到背面，服務生從正面拿。' + (step > F.pass.far ? '<b>這座櫃子離最近的設備有 ' + step + ' 步，太遠會讓出餐變慢，</b>建議搬近一點。' : '') + '客人離開或取消時，餐點算浪費，不會送給下一位客人。</p>', f: '<span class="sum">' + on.length + ' / ' + f.hold + ' 份</span>' };
  }
  function click(a, v) { var o = C.app.S.orders[v], e; if (a === 'ps-open') return C.ui.show('pass', v); e = a === 'ps-pri' ? C.app.act('pass', v, o && o.pri ? 0 : 1) : C.app.act('job', a === 'ps-put' ? 'cook' : 'serve', v); if (e) C.ui.tip(e, 1); else C.snd.play('tap'); C.ui.show('pass'); }
  C.panels.pass = panel; C.plate = { ready: ready, isPass: isPass, slot: slot, word: word, click: click, open: function (id) { C.ui.show('pass', id); } };
})();
