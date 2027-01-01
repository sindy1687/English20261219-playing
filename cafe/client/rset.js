/* 每座櫃子的設定（規則 34）和銷售排行：點貨架 →「這座設定」、貨架經營 →「銷售排行」。規則在 shared/shop.js 的 C.rset；要改一律走 C.app.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, Q = C.rset, P = C.shop, sure = '', span = 'now';
  var DUE = { 25: '剩 25% 以下', 50: '剩 50% 以下', 75: '剩 75% 以下', 100: '有空格就補' };
  function ready() { return !!F.rack; }
  function boss() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); }
  function n(v) { return C.ui.n(v); } function esc(t) { return C.ui.esc(t); }
  function chips(id, k, L, v, own) { return '<div class="wks">' + L.map(function (x) { return '<button class="chip' + (x[0] === v ? ' on' : '') + '" data-a="rk-' + k + '" data-v="' + x[0] + '" data-id="' + id + '" aria-pressed="' + (x[0] === v) + '"' + (own && !x[2] ? '' : ' disabled') + '>' + x[1] + '</button>'; }).join('') + '</div>'; }
  function name(w) { return C.job[w.k].name + esc(w.name); }
  function bad(t) { return '<p class="hint no">' + t + '</p>'; }
  function word(s, id) { // 清單上的小標籤
    var q = Q.get(s, id), o = []; if (q.s) o.push('只給員工'); else if (q.e) o.push(q.e === 1 ? '只能外帶' : '只能內用'); if (q.u) o.push(q.u === 1 ? '只零售' : '只給點餐'); if (q.w && Q.who(s, id)) o.push('補貨：' + esc(Q.who(s, id).name)); if (q.m) o.push(DUE[q.m]); return o.length ? '<small class="rkw">' + o.join('・') + '</small>' : '';
  }
  function panel(s, it) {
    if (!ready()) return '<p class="hint">雲端還沒更新，暫時不能使用。</p>'; var id = it.id, q = Q.get(s, id), own = boss(), eat = Q.eats(s, id), w = Q.who(s, id), L = C.staff.list(s).filter(Q.able), N = P.list(s), open = N.filter(function (x) { return !Q.shut(s, x.id); }).length, h;
    h = (own ? '' : '<p class="hint">只有店主可以改。</p>') + '<h3>誰可以拿</h3>' + chips(id, 's', [[0, '開放自取'], [1, '只給員工']], q.s || 0, own) + '<p class="hint">' + (q.s ? '這是備貨櫃，客人不會拿。倉庫沒貨時，補貨員會從這裡拿去補開放的櫃子。店裡不會為了它自動製作或進貨。' : '客人可以自己走過來拿。') + '</p>' + (open ? '' : bad('現在沒有開放自取的櫃子，買東西的客人不會來。'));
    if (!q.s) h += '<h3>內用和外帶</h3>' + chips(id, 'e', [[0, '都可以'], [1, '只能外帶', !eat], [2, '只能內用', !eat]], q.e || 0, own) + '<p class="hint">' + (!eat ? '這座貨架放的商品本來就只能帶走。' : q.e === 1 ? '這座的商品，客人買了會帶走。' : q.e === 2 ? '只有想坐下吃的客人會拿這座的食物和飲料。付完錢還是沒有位子，就會帶走，不退款。' : '照「內用設定」的比例，有人坐下吃，有人帶走。') + '</p>' + (q.e === 2 && !C.dine.rate(s) ? bad('「內用設定」現在是全部外帶，這座的食物不會有人拿。') : q.e === 2 && !C.grid.seats(s).length ? bad('店裡沒有座位，客人買了還是會帶走。') : '');
    h += C.stock.use(s, it); h += '<h3>指定補貨員</h3>' + chips(id, 'w', [['', '不指定']].concat(L.map(function (x) { return [x.id, name(x)]; })), w ? w.id : '', own) + '<p class="hint">' + (!L.length ? '還沒有會補貨的員工。到「員工」請一位補貨員或店長。' : !w ? '誰有空誰來補。' : Q.works(s, id) ? '只由' + name(w) + '從倉庫補這座。廚師做好的商品還是會直接端上架。' : name(w) + '現在沒有上班或不能補貨，先由其他人補。') + '</p>';
    h += '<h3>什麼時候補貨</h3>' + chips(id, 'm', F.rack.due.map(function (x) { return [x, DUE[x]]; }), q.m || F.rack.def, own) + '<p class="hint">' + (q.s ? '開放的櫃子都補好後才補這座。' : '數字越小越晚補，補貨員比較輕鬆，但架上商品少，客人也會買得少。') + '商品另外設定的「最低庫存」會優先。</p>';
    if (own && N.length > 1) h += '<div class="pay"><b>套用到全部貨架</b><small>' + (q.s ? '「只給員工」不能套用到全部，不然客人沒有東西可以拿。' : '全部 ' + N.length + ' 座都改成和這座一樣，備貨櫃也會變成開放自取。指定補貨員不會一起改。') + '</small>' + (q.s ? '' : sure === id ? '<div class="rw"><button class="b go" data-a="rk-all" data-v="1" data-id="' + id + '">確定套用</button><button class="b" data-a="rk-no" data-v="">取消</button></div>' : '<button class="b" data-a="rk-ask" data-v="' + id + '">套用到全部</button>') + '</div>';
    return h;
  }
  function rank(s) {
    if (!ready()) return ['<p class="hint">雲端還沒更新，暫時不能使用。</p>']; var H = s.hist, live = s.day.st !== 'closed', L = span === 'now' ? [live ? s.day.s : H[H.length - 1]] : H.slice(live ? -6 : -7).concat(live ? [s.day.s] : []), o = Q.sum(L), K = Q.best(o), I = C.grid.get(s).id, max = Math.max.apply(null, K.map(function (k) { return o[k][1]; }).concat(1)), all = K.reduce(function (a, k) { return a + o[k][1]; }, 0), none = P.list(s).filter(function (it) { return !o[it.id] && !Q.shut(s, it.id); });
    var h = '<div class="tabs s2"><button data-a="rk-span" data-v="now"' + (span === 'now' ? ' class="on"' : '') + '>' + (live ? '今天' : '最近一天') + '</button><button data-a="rk-span" data-v="week"' + (span === 'week' ? ' class="on"' : '') + '>最近 7 個營業日</button></div>'; if (!K.length) return [h + '<p class="hint">還沒有紀錄。這裡從更新以後開始統計，客人結完帳就會出現。</p>'];
    h += '<div class="li rkl">' + K.map(function (k, i) { var a = o[k], it = I[k], f = C.fu[a[3]]; if (!f) return ''; return '<article><img src="' + A.fu(a[3], 0) + '" alt=""><div><b><em>第 ' + (i + 1) + ' 名</em>' + f.name + '</b><i class="bar"><u style="width:' + a[1] / max * 100 + '%"></u></i><small>收入 ' + n(a[1]) + '・' + n(a[0]) + ' 件' + (all ? '・占 ' + Math.round(a[1] / all * 100) + '%' : '') + (a[2] ? '・<span class="no">缺貨 ' + a[2] + ' 次</span>' : '') + '</small>' + (it ? word(s, k) : '<small>已經收走了</small>') + '</div>' + (it && !C.app.vis() ? '<div class="act"><button class="b" data-a="st-open" data-v="' + k + '">管理</button></div>' : '') + '</article>'; }).join('') + '</div>';
    return [h + (none.length ? '<p class="hint">還沒賣出商品的櫃子：' + none.map(function (it) { return C.fu[it.k].name; }).join('、') + '</p>' : '') + '<p class="hint">客人付完錢才算。過去的日子，每天只留收入最高的 ' + F.rack.top + ' 座。</p>'];
  }
  function click(a, v, b) {
    var id = b.dataset.id, e, k = a.slice(3); if (k === 'span') { span = v === 'week' ? 'week' : 'now'; return C.ui.show('store', 'rank'); } if (k === 'ask' || k === 'no') { sure = v; return C.ui.show('shelf'); }
    if (!boss()) return C.ui.tip('只有店主可以改', 1); e = C.app.act('rack', id, k, k === 'w' ? v : +v); sure = ''; if (e) C.ui.tip(e, 1); else { C.snd.play('put'); C.app.save(); if (k === 'all') C.ui.tip('全部貨架都改好了'); } C.ui.show('shelf');
  }
  C.rackSet = { ready: ready, panel: panel, rank: rank, word: word, click: click, calm: function () { sure = ''; } };
})();
