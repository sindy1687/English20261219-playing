/* 客人動向：點客人看資料、現場資訊、排隊格位的顯示。只讀模擬的資料，不會改存檔，也不會送到雲端；平均等待時間只記在這一頁的記憶體。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, R = C.grid, M = C.sim, D = document, S = null, sel = '', day = -1, name = '', at = {}, W = [0, 0], box = null;
  var BEFORE = { enter: 1, wait: 1, seat: 1, think: 1, food: 1, eat: 1, rest: 1, call: 1, busw: 1, bus: 1, pay: 1, await: 1, basket: 1, pick: 1, walk: 1, take: 1, want: 1 }; // 還沒付錢的狀態
  function esc(t) { return C.ui.esc(t); }
  function guest(id) { return S && S.guests.filter(function (g) { return g.id === id; })[0]; }
  function unpaid(g) { if (g.rt) return g.rt.st !== 'leave'; return !!BEFORE[g.st] && !(g.buy && /^(seat|eat)$/.test(g.st)); }
  function waits(g) { return g.st === 'wait' || g.st === 'food' || g.st === 'pay' || g.st === 'wq' || g.st === 'call' || g.st === 'await'; } // 耐心正在減少的狀態
  function left(g) { if (g.st === 'await') return Math.max(0, Math.min(100, Math.ceil((1 - g.t / F.bday.wait) * 100))); if (g.st === 'call') return Math.max(0, Math.min(100, Math.ceil((1 - g.t / F.more.pat) * 100))); if (g.st === 'wq') return Math.max(0, Math.min(100, Math.ceil(g.wp / F.wc.line.pat * 100))); return Math.max(0, Math.min(100, Math.ceil(g.pat / g.max * 100))); }
  function mood(v) { return F.mood.filter(function (m) { return v >= m[0]; })[0]; }
  function line(id) { return S.payq.filter(function (x) { return S.regOf && S.regOf[x] === id; }); }
  function rank(g) { var r = S.regOf && S.regOf[g.id]; return r ? line(r).indexOf(g.id) + 1 : 0; }
  function doing(g) { // 目前行動、需求
    var o = S.orders[g.o], b = g.buy, k, n;
    if (g.bd && g.st === 'enter') return ['走進店裡', '來拿預約的' + C.party.name(S, g)]; if (g.st === 'await') return ['等生日蛋糕做好', C.party.name(S, g)];
    if (g.cd !== undefined && g.st === 'seat') return [num(g) + '叫到號了，走向座位' + (g.cr ? '（最後提醒）' : ''), '坐下來']; if (g.qn && (g.st === 'wait' || g.st === 'hold')) { n = C.line.list(S).indexOf(g); return [num(g) + pose(g) + (n > 0 ? '，前面還有 ' + n + ' 位' : '，下一個就是他'), g.st === 'hold' ? '想在店裡吃，等不到就帶走' : '一個空位']; }
    if (g.st === 'enter') return ['走進店裡', b ? '想逛逛貨架' : '想找位子坐']; if (g.st === 'wait') return ['等座位', '一個空位']; if (g.st === 'hold') return ['等座位', '想在店裡吃，等不到就帶走']; if (g.st === 'seat') return ['走向座位', '坐下來']; if (g.st === 'think') return ['看菜單', '還在考慮'];
    if (g.st === 'busw') return ['等回收櫃有空位，最多再等 ' + Math.max(1, Math.ceil(F.bus.wait - g.t)) + ' 秒', '自己收碗盤']; if (g.st === 'bus') { n = C.bus.line(S, g.bk).indexOf(g); return [g.bp ? '把碗盤放進回收櫃' : n > 0 ? '排隊放碗盤，前面還有 ' + n + ' 位' : '端碗盤去回收櫃', '自己收碗盤']; }
    if (g.st === 'rest') return ['坐著休息', '還在考慮要不要加點']; if (g.st === 'call') return [g.busy ? '正在點餐' : '等人來桌邊點餐', again(g) ? '續一杯' + C.md[g.wd].name : '加點' + (C.md[g.wd] ? C.md[g.wd].name : '')];
    if (g.st === 'food' && o && o.sk) return ['店裡有現成的，等人送', C.md[o.dish].name]; if (g.st === 'food' && o) return [{ 'new': '等餐點製作', cook: '餐點製作中', ready: '餐點做好了，等人送', carry: '餐點正在送來' }[o.st] || '等餐點', C.md[o.dish].name]; if (g.st === 'eat') return ['用餐中', o ? C.md[o.dish].name : b && b.eats ? C.goods[b.eats[Math.min(C.dine.done(g), b.eats.length - 1)]].name : b && b.dish ? C.goods[b.dish].name : '享用餐點'];
    if (g.st === 'wq') { n = (S.wcq || []).indexOf(g.id) + 1; return ['排隊等洗手間，第 ' + n + ' 位', '洗手間']; } if (g.st === 'bq') return ['等洗手台', '洗手']; if (g.st === 'back') return ['走回座位', o && o.st === 'served' ? '餐點已經上桌' : g.rt && g.rt.st === 'rest' ? '繼續坐著休息' : '繼續等餐'];
    if (g.st === 'basket') return ['去拿購物籃', '購物籃']; if (g.st === 'mq') { n = C.conv.line(S, g.mw).indexOf(g); return [n ? '排隊等微波爐，前面還有 ' + n + ' 位' : '走向微波爐', '加熱杯麵']; } if (g.st === 'heat') return ['加熱杯麵，還要 ' + Math.max(1, Math.ceil(F.conv.micro.sec - g.t)) + ' 秒', '加熱杯麵']; if (g.st === 'pay' && C.conv.self(S, g)) { n = rank(g); return [g.busy ? '自己掃描商品結帳' : n === 1 ? '走向自助結帳機' : '排自助結帳，第 ' + n + ' 位', '結帳']; }
    if (g.st === 'pay') { n = rank(g); return [g.busy ? g.buy && g.buy.wp === 1 ? '結帳、包裝中' : '結帳中' : n === 1 ? g.ready ? '等收銀員結帳' : '走向收銀台' : '排隊中，第 ' + n + ' 位', g.buy && g.buy.wp === 1 ? '結帳，還要包裝' : '結帳']; }
    if (g.st === 'pick' || g.st === 'walk') { k = b && b.list[0]; return ['逛貨架', k ? C.goods[k].name : '看看有什麼']; } if (g.st === 'take') return ['拿取商品', b.list[0] ? C.goods[b.list[0]].name : '商品']; if (g.st === 'want') return ['等補貨', b.k ? C.goods[b.k].name : '商品'];
    if (g.st === 'review') return ['結完帳了', '沒有']; if (/^(toilet|wc|basin|wash)$/.test(g.st)) return [{ toilet: '走向洗手間', wc: '使用洗手間', basin: '走向洗手台', wash: '洗手' }[g.st], '洗手間']; if (g.st === 'angry') return ['生氣離開', '不想等了']; return ['準備離開', '沒有'];
  }
  function num(g) { return C.line.no(g) + ' 號，'; }
  function pose(g) { return g.sit ? '坐著等座位' : g.ws ? '走向等候座位' : g.wp ? '站著等座位' : '在門口等座位'; }
  /* 右邊的等候名單：號碼、等多久、狀態 */
  function see(id) { var g = guest(id); if (!g) return; C.ui.floor(R.floor(g.x)); sel = id; C.view.focus(id); card(); }
  function queue(s) {
    if (!C.line.on(s)) return ''; S = s; var L = C.line.called(s).concat(C.line.list(s)), n = 0; C.line.zones(s).forEach(function (a) { n += C.line.cap(s, a); }); return '<h4 class="wlh">等座位的客人<small>' + C.line.list(s).length + ' / ' + Math.min(F.line.max, n + F.traffic.wait) + ' 位</small></h4>' + (L.length ? L.map(function (g) { var c = g.cd !== undefined; return '<button class="wli' + (c ? ' on' : '') + '" data-a="fl-see" data-v="' + g.id + '"><b>' + C.line.no(g) + '</b><span>' + esc(A.guestName(g)) + '<small>' + (c ? '叫到號了' : pose(g).replace('座位', '') + '・' + Math.floor(g.t) + ' 秒') + '</small></span></button>'; }).join('') : '<p>現在沒有人在等。</p>');
  }
  function again(g) { var o = g.tab && S.orders[g.tab[g.tab.length - 1]]; return !!(o && g.wd === o.dish && C.md[g.wd].cat === 'drink'); } // 續杯
  /* 桌帳：這次來店已經上桌、還沒付錢的餐點 */
  function tab(g) {
    var L = M.bills(S, g).filter(function (o) { return o.st === 'served'; }), c = {}, v = 0; if (!g.m || !L.length) return ''; L.forEach(function (o) { c[o.dish] = (c[o.dish] || 0) + 1; v += M.worth(S, o); });
    return '<div class="tab"><b>桌帳<em>' + L.length + ' 份・' + C.ui.n(v) + ' 咖啡幣' + (g.vf ? '（含服務費 ' + g.vf + '%）' : '') + '</em></b><div class="gl">' + Object.keys(c).map(function (k) { return '<span class="got"><img src="' + A.dish[k] + '" alt="">' + C.md[k].name + (c[k] > 1 ? '×' + c[k] : '') + '</span>'; }).join('') + '</div></div>';
  }
  function list(g) { // 購物清單：籃子裡的和還想買的
    var o = S.orders[g.o], b = g.buy, h = '', c = {}; if (b) { b.cart.concat((b.eats || []).slice(C.dine.done(g)).map(function (k) { return [k]; })).forEach(function (x) { c[x[0]] = (c[x[0]] || 0) + 1; }); h = Object.keys(c).map(function (k) { return '<span class="got"><img src="' + A.goods(k) + '" alt="">' + C.goods[k].name + (c[k] > 1 ? '×' + c[k] : '') + '</span>'; }).join('') + b.list.map(function (k) { return '<span><img src="' + A.goods(k) + '" alt="">' + C.goods[k].name + '</span>'; }).join(''); } else if (o && !(g.m && o.st === 'served')) h = '<span><img src="' + A.dish[o.dish] + '" alt="">' + C.md[o.dish].name + '</span>'; return h;
  }
  var RT = { rest: '回座位繼續坐（座位保留中）', food: '回座位用餐（座位保留中）', pay: '排隊結帳', pick: '繼續逛貨架' };
  /* 心情、滿意度、預算、喜好。滿意度要等上菜或結帳才算得出來，還沒有就照實說 */
  function rated(g) { return g.st === 'angry' ? F.angry : g.rs ? Math.round(g.rs.s / g.rs.n) : g.sat > 0 ? Math.round(g.sat) : -1; }
  function face(v) { return v >= 90 ? '非常滿意' : v >= 75 ? '滿意' : v >= 60 ? '普通' : v >= 40 ? '有點失望' : v >= 20 ? '不滿' : '非常生氣'; }
  /* 現在的心情分數和原因；等待的問題解決後會恢復一部分，所以數字會變小 */
  function lab(c) { var n = C.voice.kit.N[c]; return C.lines.mind[c] || n && n.n || ''; }
  function why(g) { var d = g.md || {}, L = Object.keys(d).filter(function (c) { return d[c] && lab(c); }); return L.length ? '<div class="mo">' + L.slice(-6).map(function (c) { return '<span class="rvc ' + (d[c] > 0 ? 'yes' : 'no') + '">' + lab(c) + ' ' + (d[c] > 0 ? '+' : '−') + Math.abs(d[c]) + '</span>'; }).join('') + '</div>' : ''; }
  function more(g) { var v = rated(g), b = g.buy; return C.regs.rows(S, g) + (g.va ? '<dt>座位</dt><dd>VIP 區' + (g.vp ? '（付費入場）' : '') + (g.vf ? '，服務費 ' + g.vf + '%' : '') + '</dd>' : '') + '<dt>心情</dt><dd>' + (C.mind.of(g) !== undefined ? face(C.mind.of(g)) + '　' + C.mind.of(g) + ' / 100' : v < 0 ? (waits(g) ? mood(left(g))[2] : '平靜') : face(v)) + '</dd><dt>滿意度</dt><dd>' + (v < 0 ? '還沒有（上菜或結帳後才有）' : v + ' / 100') + '</dd>' + (b && !g.bd ? '<dt>預算</dt><dd>還剩 ' + C.ui.n(Math.max(0, b.money)) + ' 元</dd>' : '') + '<dt>喜歡</dt><dd>' + C.talk.taste(g)[1] + '</dd><dt>在意</dt><dd>' + C.lines.type[C.talk.type(g)].like.map(function (c) { return C.lines.cat[c].n; }).join('、') + '</dd>'; }
  function card() {
    var e = D.querySelector('#gcard'), g = sel && guest(sel), v, m, d, L, o, t; if (!e) return; if (!g || C.build.on()) { if (!g) sel = ''; e.hidden = true; return; } e.hidden = false; v = left(g); m = mood(v); d = doing(g); L = list(g); o = S.orders[g.o]; t = g.st === 'food' && o ? S.now - o.t : waits(g) ? g.t : -1;
    C.ui.html(e, '<header>' + C.voice.head([g.rg || g.id, g.k]) + '<div><b>' + esc(A.guestName(g)) + (C.regs.of(S, g) ? '・' + C.regs.name(g.rg) : '') + '</b><small>' + (A.guestName(g) === C.guest[g.k].name ? '' : C.guest[g.k].name + '・') + C.lines.type[C.talk.type(g)].n + '</small></div><button data-a="fl-shut" aria-label="關閉">✕</button></header><p>' + d[0] + '</p>' + (waits(g) ? '<div class="pt"><img src="' + A.misc['mood-' + m[1]] + '" alt=""><span>' + m[2] + '<i class="bar md-' + m[1] + '"><u style="width:' + v + '%"></u></i></span><em>' + v + '</em></div>' : '') + '<dl><dt>需求</dt><dd>' + d[1] + '</dd>' + (g.rt && RT[g.rt.st] ? '<dt>接著</dt><dd>' + RT[g.rt.st] + '</dd>' : '') + (t >= 0 ? '<dt>' + (g.st === 'pay' ? '已排隊' : '已等') + '</dt><dd>' + Math.floor(t) + ' 秒</dd>' : '') + more(g) + '</dl>' + why(g) + (L ? '<div class="gl">' + L + '</div>' : '') + tab(g) + C.voice.card(S, g));
  }
  /* 平均排隊時間：看每位客人什麼時候開始排、什麼時候離開隊伍 */
  function watch() {
    if (S.day.no !== day || S.name !== name) { day = S.day.no; name = S.name; at = {}; W = [0, 0]; } var now = {}; S.guests.forEach(function (g) { if (g.st !== 'pay') return; now[g.id] = 1; if (!(g.id in at)) at[g.id] = S.now - g.t; });
    Object.keys(at).forEach(function (k) { if (now[k]) return; W[0] += Math.max(0, S.now - at[k]); W[1]++; delete at[k]; });
  }
  function tick(s) { S = s; watch(); C.talk.tick(s); card(); }
  function live(s) { // 報表的「現場」分頁
    S = s; watch(); var d = S.day.s, inn = S.guests.filter(unpaid).length, lost = Math.max(0, d.guests - (d.sold - (d.more || 0)) - inn), r = function (a, b) { return '<li><span>' + a + '</span><b>' + b + '</b></li>'; }, L = F.queue ? R.lines(S) : {};
    return '<ul class="sheet two">' + r('店內客人', S.guests.length + ' 位') + r('正在排隊', S.payq.length + ' 位') + r('平均排隊時間', W[1] ? (W[0] / W[1]).toFixed(1) + ' 秒' : '—') + r('已完成訂單', C.ui.n(d.sold)) + (F.more ? r('其中加點', C.ui.n(d.more || 0)) + r('等人點餐', S.guests.filter(function (g) { return g.st === 'call'; }).length + ' 位') : '') + (C.vip.on(S) || d.vi ? r('坐 VIP 區的會員', (d.vi || [0])[0] + ' 位') + r('付費入場', (d.vi || [0, 0])[1] + ' 位') + r('服務費收入', C.ui.n((d.vi || [0, 0, 0])[2])) : '') + (C.line.on(S) || d.wl ? r('正在等座位', C.line.list(S).length + ' 位') + (d.wl ? r('叫號入座', d.wl[1] + ' 位') + r('平均等座位', d.wl[1] ? Math.round(d.wl[6] / d.wl[1]) + ' 秒' : '—') + r('等候區客滿離開', d.wl[3] + ' 位') + r('等不到座位離開', d.wl[4] + ' 位') : '') : '') + (F.dine && d.di ? r('買完坐下吃', d.di.i + ' 位') + r('買完帶走', d.di.o + d.di.n + ' 位') : '') + r('流失客人', C.ui.n(lost)) + r('滿意度', d.satN ? Math.round(d.sat / d.satN) + '%' : '—') + '</ul><h3>收銀台</h3><div class="regs">' + R.role(S, 'register').map(function (it, i) {
      var q = line(it.id), g = q.length && guest(q[0]), n = F.queue ? (L[it.id] || []).length : 0, full = n && q.length >= n, t = S.day.st === 'closed' ? ['休息中', ''] : g && g.busy ? ['結帳中', 'yes'] : g && g.ready ? ['等人收銀', 'no'] : q.length ? ['客人走過來', ''] : ['空閒', 'yes']; return '<article><img src="' + A.fu(it.k, it.d) + '" alt=""><div><b>' + (i + 1) + ' 號・' + C.fu[it.k].name + (R.floor(it.x) ? '（' + (R.floor(it.x) + 1) + 'F）' : '') + '</b><small>排隊 ' + q.length + (n ? ' / ' + n : '') + ' 位' + (full ? '・已滿' : '') + '</small></div><i class="stt ' + t[1] + '">' + t[0] + '</i></article>';
    }).join('') + '</div>' + toilets() + '<p class="hint">平均排隊時間只算打開網頁以後的客人。點店裡的客人，可以看他在等什麼。</p>';
  }
  function toilets() { var L = R.role(S, 'wc'), q = (S.wcq || []).length, n = F.wc.line ? R.wcLine(S).length : 0; if (!L.length) return ''; return '<h3>洗手間' + (n ? '<small class="wql">排隊 ' + q + ' / ' + n + ' 位</small>' : '') + '</h3><div class="regs">' + (C.wash.ready() ? L.concat(R.role(S, 'basin')).map(function (it) { var t = C.wash.state(S, it); return '<article><img src="' + A.fu(it.k, it.d) + '" alt=""><div><b>' + C.wash.name(S, it) + (C.fu[it.k].role === 'wc' ? '・' + C.fu[it.k].name : '') + '</b>' + C.wash.bar(C.wash.shown(S, it.id)) + '</div><i class="stt ' + t[1] + '">' + esc(t[0]) + '</i></article>'; }).join('') + '</div><p><button class="b go" data-a="hy-open">打掃和暫停使用</button></p>' : L.map(function (it, i) { var g = S.guests.filter(function (x) { return x.wc === it.id; })[0], t = g ? g.st === 'wc' ? ['使用中，剩 ' + Math.max(0, Math.ceil(g.wait - g.t)) + ' 秒', 'no'] : ['有人走過來', ''] : ['空的', 'yes']; return '<article><img src="' + A.fu(it.k, it.d) + '" alt=""><div><b>' + (i + 1) + ' 號・' + C.fu[it.k].name + (R.floor(it.x) ? '（' + (R.floor(it.x) + 1) + 'F）' : '') + '</b></div><i class="stt ' + t[1] + '">' + t[0] + '</i></article>'; }).join('') + '</div>'); }
  function pick(id) { sel = id && guest(id) ? id : ''; card(); }
  function spots(s) { var o = F.queue ? Object.assign({}, R.lines(s)) : {}; if (F.wc.line) o.wc = R.wcLine(s); return o; }
  C.flow = { again: function (s, g) { S = s; return again(g); }, queue: queue, see: see, tick: tick, live: live, pick: pick, sel: function () { return sel; }, mood: mood, face: face, left: left, waits: waits, doing: function (s, g) { S = s; return doing(g); }, spots: spots, stat: function () { return W; } };
})();
