/* 顧客意見（規則 19）的畫面：對話氣泡、意見簿、報表的「分析」、客人資料卡的「這次遇到」。評論由 shared/sim.js 記錄，這裡只負責顯示；標記已處理走 C.act。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, R = C.grid, D = document;
  /* n 名稱、say 氣泡的話、tip 改善建議（好事沒有建議） */
  var N = {
    q: { n: '餐點做得很好', say: ['這個做得真好！', '好好吃！'] }, f: { n: '上菜很快', say: ['這麼快就好了！', '上菜好快～'] }, d: { n: '店裡布置漂亮', say: ['這裡布置得好漂亮！', '好想拍照～'] }, r: { n: '加點有人服務', say: ['服務真親切！', '再來一份～'] }, v: { n: '商品種類很多', say: ['好多種可以選！', '每個都想買～'] }, u: { n: '自助很方便', say: ['自己拿、馬上吃，好方便！'] }, z: { n: '想坐下吃，但沒有位子', say: ['沒有位子，只好帶走了…'], tip: '多擺幾張桌椅，或把「內用設定」的比例調低。' },
    w: { n: '等餐太久', say: ['等了好久才來…', '肚子好餓喔…'], tip: '多請廚師或咖啡師、多擺一台設備，也看看有沒有人送餐。' }, p: { n: '結帳排隊太久', say: ['隊伍好長…'], tip: '多擺一座收銀台，或多請一位收銀員。' }, s: { n: '等座位太久', say: ['終於有位子了…'], tip: '多擺幾張桌椅，髒桌子也要快點清。' },
    c: { n: '想加點沒人來', say: ['都沒有人來點餐…'], tip: '多請一位服務生，或自己點客人去點餐。' }, o: { n: '想吃的賣完了', say: ['想吃的賣完了…'], tip: '補充食材，或請店長自動進貨。' }, k: { n: '想買的商品缺貨', say: ['想買的沒有了…'], tip: '替貨架補貨，或請補貨員。' },
    n: { n: '洗手間很乾淨', say: ['這間廁所好乾淨！'] }, b: { n: '洗手間有點髒', say: ['這間廁所有點髒。'], tip: '請清潔員，或把「洗手間管理」的自動打掃分數調高一點。' }, h: { n: '洗手間很髒', say: ['希望有人來打掃。'], tip: '點洗手間，馬上派人打掃。' }, e: { n: '沒有衛生紙', say: ['怎麼沒有衛生紙？'], tip: '買衛生紙，並派人補充。' },
    l: { n: '沒有洗手乳', say: ['洗手乳用完了。'], tip: '買洗手乳，並派人補充。' }, a: { n: '洗手間有異味', say: ['廁所的味道不太好。'], tip: '倒垃圾桶，也可以放芳香劑。' },
    m: { n: '店裡有點髒', say: ['桌子沒有人收嗎…', '地上有點髒…'], tip: '請清潔員，或點髒桌子和髒汙清理。' }, t: { n: '洗手間排太久', say: ['洗手間排太久了…'], tip: '多擺一座洗手間。' }, x: { n: '沒有買東西就離開', say: [], tip: '多放幾種商品，也看看售價會不會太高。' }
  };
  N.B = { n: '生日蛋糕準時拿到', say: ['生日蛋糕好漂亮！', '壽星一定會很開心～'] }; N.j = { n: '生日蛋糕沒有做好', say: ['我的生日蛋糕還沒好…'], tip: '接單後先備好原料和生日用品，請廚師上班，在客人來之前做好。' };
  N.g = { n: '包裝好漂亮', say: ['這個盒子好漂亮！', '好適合送人～'] };
  N.i = { n: '購物籃很方便', say: ['有籃子好方便！', '可以多買一點～'] }; N.y = { n: '吃到熱騰騰的', say: ['熱騰騰真好吃！', '好溫暖喔～'] };
  function good(c) { return !!C.rev.GOOD[c]; }
  function S() { return C.app.S; } function esc(t) { return C.ui.esc(t); } function ready() { return !!F.rev; }
  function stars(n) { return '<span class="rvs" aria-label="' + n + ' 顆星">' + '★★★★★'.slice(0, n) + '<i>' + '★★★★★'.slice(n) + '</i></span>'; }
  function thing(k) { return C.dish[k] ? [A.dish[k], C.dish[k].name] : C.goods[k] ? [A.goods(k), C.goods[k].name] : null; }
  /* 家具在哪裡：桌子、收銀台、洗手間用第幾座稱呼，貨架和設備用名稱 */
  function place(s, id) {
    var it = id && R.get(s).id[id], f, n, r; if (!it) return ''; f = C.fu[it.k]; r = f.role; n = /^(table|register|wc)$/.test(r) ? R.role(s, r).indexOf(it) + 1 : 0; return (R.floor(it.x) ? (R.floor(it.x) + 1) + 'F ' : '') + (n ? n + ' 號' + { table: '桌', register: '收銀台', wc: '洗手間' }[r] : f.name);
  }
  function detail(s, e) { // 一件事的完整說法
    if (e[0] === 's' && e[2] === undefined) return '沒有座位'; var t = N[e[0]], v = e[2], g = typeof v === 'string' ? thing(v) : null; return t.n + (typeof v === 'number' && e[0] !== 't' ? '（' + v + ' 秒）' : g ? '（' + g[1] + '）' : '');
  }
  function worst(L) { var o = 'jwpsckohetblamzx'.split('').filter(function (c) { return L.some(function (e) { return e[0] === c; }); })[0]; return o || ''; }
  function chips(s, L) { return L.filter(function (e) { return N[e[0]]; }).map(function (e) { return '<span class="rvc ' + (good(e[0]) ? 'yes' : 'no') + '">' + (good(e[0]) ? '＋' : '－') + esc(detail(s, e)) + '</span>'; }).join(''); }
  function head(r) { var g = { id: r[0], k: r[1] }, m = A.face(g); return '<i class="pf rvf" style="background-image:url(' + A.anim.img(m ? m.id : A.who[r[1]].anim) + ')" role="img" aria-label="' + esc(A.guestName(g)) + '"></i>'; }
  /* ---------- 意見簿 ---------- */
  var TAB = [['all', '全部'], ['good', '好評'], ['mid', '普通'], ['bad', '差評'], ['todo', '未處理']];
  function bad(r) { return r[7].some(function (e) { return N[e[0]] && !good(e[0]); }); }
  function match(r, t) { var v = C.rev.star(r[2]); return t === 'good' ? v > 3 : t === 'mid' ? v === 3 : t === 'bad' ? v < 3 : t === 'todo' ? bad(r) && !r[9] : true; }
  function row(s, r) {
    var v = C.rev.star(r[2]), w = worst(r[7]), at = {}, L = r[7].filter(function (e) { return !good(e[0]) && e[1]; }).map(function (e) { return e[1]; }).concat(r[5] || []), P = L.filter(function (i) { var n = !at[i]; at[i] = 1; return n; }).map(function (i) { return [i, place(s, i)]; }), on = P.filter(function (p) { return p[1]; }), min = Math.floor(r[4] / 60), sec = r[4] % 60;
    return '<article class="rv' + (r[9] ? ' done' : '') + '">' + head(r) + '<div><b>' + esc(A.guestName({ id: r[0], k: r[1] })) + '</b>' + stars(v) + '<small>第 ' + r[3] + ' 天・開店後 ' + min + ' 分 ' + sec + ' 秒・' + (r[8] ? '已付款' : '沒有付錢就離開') + '</small>' + (r[6].length ? '<p>' + r[6].map(thing).filter(Boolean).map(function (x) { return '<span class="ig"><img src="' + x[0] + '" alt="">' + x[1] + '</span>'; }).join('') + '</p>' : '') + '<p>' + (chips(s, r[7]) || '<span class="rvc">沒有特別的事</span>') + '</p>' + (on.length ? '<small>位置：' + on.map(function (p) { return esc(p[1]); }).join('、') + '</small>' : P.length ? '<small>位置：家具已經收走了</small>' : '') + (w ? '<p class="rvt">建議：' + N[w].tip + '</p>' : '') + '</div>' + (bad(r) && edit() ? '<button class="b' + (r[9] ? '' : ' go') + '" data-a="rv-done" data-v="' + r[0] + '" data-n="' + (r[9] ? 0 : 1) + '">' + (r[9] ? '已處理 ✓' : '標記已處理') + '</button>' : '') + '</article>';
  }
  function edit() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); }
  function book(s, sub) {
    sub = TAB.some(function (t) { return t[0] === sub; }) ? sub : 'all'; var L = (s.rev || []).slice().reverse(), n = {}; TAB.forEach(function (t) { n[t[0]] = L.filter(function (r) { return match(r, t[0]); }).length; }); L = L.filter(function (r) { return match(r, sub); });
    if (!ready()) return { t: '顧客意見簿', h: '<p class="hint">雲端還沒更新，暫時不能使用。</p>', sub: sub }; return { t: '顧客意見簿', c: 'wide', sub: sub, h: C.ui.tabs(TAB.map(function (t) { return [t[0], t[1] + ' ' + n[t[0]]]; }), sub) + '<p class="hint">這些是 <b>NPC 顧客評論</b>，由店裡真的發生過的事產生，不是其他玩家寫的。星級只給你參考，不會影響店鋪評價。</p>' + (L.length ? '<div class="li rvl">' + L.map(function (r) { return row(s, r); }).join('') + '</div>' : '<p class="hint">' + (n.all ? '沒有這一類的評論。' : '還沒有評論。開店以後，客人離開時就會寫下意見。') + '</p>'), f: '<span class="sum">保留最近 ' + F.rev.keep + ' 筆</span><button class="b" data-a="rv-stat">看每日分析</button>' };
  }
  function click(a, v, b) { if (a === 'rv-stat') return C.ui.show('report', 'voice'); if (a === 'rv-done') { var e = C.app.act('rev', v, +b.dataset.n); if (e) C.ui.tip(e, 1); else C.app.save(); C.ui.show('book'); } }
  /* ---------- 每日分析 ---------- */
  var span = 'now';
  function sum(L) { var o = { v: [0, 0, 0, 0, 0], e: {}, l: {} }; L.forEach(function (x) { if (!x) return; x.v.forEach(function (n, i) { o.v[i] += n; }); ['e', 'l'].forEach(function (k) { Object.keys(x[k]).forEach(function (c) { o[k][c] = (o[k][c] || 0) + x[k][c]; }); }); }); return o; }
  function top(o, n, f) { return Object.keys(o).filter(function (c) { return N[c] && f(c); }).sort(function (a, b) { return o[b] - o[a] || (a < b ? -1 : 1); }).slice(0, n); }
  function bars(L, o, max, c, tip) { return L.length ? '<ul class="rvb">' + L.map(function (k) { return '<li><span>' + N[k].n + '</span><i><u class="' + c + '" style="width:' + Math.max(3, o[k] / max * 100) + '%"></u></i><b>' + o[k] + ' 位</b>' + (tip ? '<small>' + N[k].tip + '</small>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="hint">沒有。</p>'; }
  function voice(s) {
    if (!ready()) return '<p class="hint">雲端還沒更新，暫時不能使用。</p>'; var H = s.hist.map(function (h) { return h.rv; }), live = s.day.st !== 'closed', L = span === 'now' ? [live ? s.day.s.rv : H[H.length - 1]] : H.slice(live ? -6 : -7).concat(live ? [s.day.s.rv] : []), o = sum(L), n = o.v.reduce(function (a, b) { return a + b; }, 0), all = o.v.reduce(function (a, b, i) { return a + b * (i + 1); }, 0), mx = Math.max.apply(null, o.v.concat(1)), no = function (c) { return !good(c); }, B = top(o.e, 5, no), G = top(o.e, 3, good), Q = top(o.l, 5, function () { return true; }), lost = Q.reduce(function (a, c) { return a + o.l[c]; }, 0), h;
    h = '<div class="tabs s2"><button data-a="rv-span" data-v="now"' + (span === 'now' ? ' class="on"' : '') + '>' + (live ? '今天' : '最近一天') + '</button><button data-a="rv-span" data-v="week"' + (span === 'week' ? ' class="on"' : '') + '>最近 7 個營業日</button></div>'; if (!n) return h + '<p class="hint">還沒有評論。這裡從更新以後開始統計。</p>';
    h += '<div class="rva"><div><b>' + (all / n).toFixed(1) + '</b>' + stars(Math.round(all / n)) + '<small>' + n + ' 筆評論</small></div><ul class="rvb">' + [5, 4, 3, 2, 1].map(function (i) { return '<li><span>' + i + ' 星</span><i><u style="width:' + o.v[i - 1] / mx * 100 + '%"></u></i><b>' + o.v[i - 1] + '</b></li>'; }).join('') + '</ul></div>';
    return h + '<h3>最常見的問題</h3>' + bars(B, o.e, Math.max.apply(null, B.map(function (c) { return o.e[c]; }).concat(1)), 'no', 1) + '<h3>客人喜歡的地方</h3>' + bars(G, o.e, Math.max.apply(null, G.map(function (c) { return o.e[c]; }).concat(1)), 'yes') + '<h3>沒付錢就離開的原因<small class="wql">' + lost + ' 位</small></h3>' + bars(Q, o.l, Math.max.apply(null, Q.map(function (c) { return o.l[c]; }).concat(1)), 'no') + '<p class="hint">同一位客人可能遇到好幾件事，所以加起來會比客人多。</p>';
  }
  /* ---------- 客人資料卡 ---------- */
  function card(s, g) { var w = g.ev && worst(g.ev); return g.ev && g.ev.length ? '<div class="rvg"><b>這次遇到</b><div>' + chips(s, g.ev) + '</div>' + (w ? '<small>建議：' + N[w].tip + '</small>' : '') + '</div>' : ''; }
  /* ---------- 對話氣泡：只記在這一頁，不寫進存檔 ---------- */
  var B = {}, seq = 0;
  function hear(o) { // 有事發生：符合間隔和數量限制才說
    var q = F.rev && F.rev.say, L = N[o.c] && N[o.c].say, t = performance.now() / 1000, b = B[o.id], on = 0, k; if (!q || !L || !L.length) return; for (k in B) { if (t - B[k].at < q.sec) on++; else if (t - B[k].at > 300) delete B[k]; } b = B[o.id]; if (on >= (innerWidth < 700 || innerHeight < 440 ? q.phone : q.pc) || b && (b.n >= q.max || t - b.at < q.gap)) return;
    B[o.id] = { n: b ? b.n + 1 : 1, at: t, t: L[seq++ % L.length], good: good(o.c) };
  }
  function said(id) { var b = F.rev && B[id]; return b && performance.now() / 1000 - b.at < F.rev.say.sec ? b : null; }
  A.ui.book = A.misc['mood-happy'];
  C.voice = { about: function (c) { return N[c].n; }, ready: ready, book: book, voice: voice, card: card, hear: hear, said: said, click: function (a, v, b) { if (a === 'rv-span') { span = v === 'week' ? 'week' : 'now'; C.ui.show('report'); } else click(a, v, b); }, span: function () { return span; }, todo: function (s) { return (s.rev || []).filter(C.rev.held).length; } };
})();
