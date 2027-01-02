/* 顧客對話（回饋 1）：看模擬真的發生了什麼，再從 lines.js 選一句話。只讀資料，不改存檔、不用遊戲亂數、不送雲端，所以雲端重算的結果完全一樣。
 * 一句話＝{t 文字, k 顏色種類, p 優先順序, at 開始時間, c 分類}；M[客人編號]＝這次來店的記憶（說過的句子、各種事件的冷卻、上一次的狀態），客人離店就刪掉。 */
(function () {
  'use strict';
  var C = window.CAFE, F = C.cfg, R = C.grid, L = C.lines, X = L.ext;
  var O = { sec: 3.6, gap: 10, hot: 4, cool: 20, max: 9, recent: 40, pc: 4, phone: 2, news: 300, near: 4, idle: [14, 40], good: 75, ok: 50, // sec 顯示幾秒、gap 同一位客人隔幾秒、hot 重要的事隔幾秒、cool 同類事件冷卻、max 每次來店最多幾句（不滿不算）、news 新商品和擴建算幾秒
    wait: [0.75, 0.5, 0.2], fresh: 8, old: 25, chair: [3, 8], deco: [20, 30, 60, 80], clean: [60, 90], flow: [0.45, 0.65], mood: [30, 70], kinds: 3, cheap: [0.85, 0.95, 1.05] };
  /* 種類：名稱、底色、框色、字色、情緒圖示 */
  var K = { good: ['正面', 0xe6f7dc, 0xd9a93f, '#2f5a24', 'happy'], plain: ['普通', 0xfffaf0, 0xdcc48e, '#4a2460', ''], shop: ['購物需求', 0xeadcfb, 0x9a6bd6, '#4a2460', ''], wait: ['等待', 0xfff2b8, 0xe0a92c, '#5e430a', 'bored'], bad: ['不滿', 0xfcdcd8, 0xd9717c, '#8a2433', 'bored'], bad2: ['嚴重不滿', 0xd63a4c, 0x8c1626, '#ffffff', 'mad'] };
  var MODE = [['all', '全部'], ['key', '只有重要的'], ['bad', '只有負面的'], ['off', '關閉']];
  var ST = null, M = {}, B = {}, W = {}, OR = {}, last = [], day = -1, name = '', miss = {}, known = null, news = {}, grown = -1e9, facts = null, factAt = -1e9, pref = null, now = function () { return performance.now() / 1000; }, rnd = Math.random;
  /* ---------- 顯示設定：只存在這台裝置 ---------- */
  function small() { return innerWidth < 700 || innerHeight < 440; }
  function get() { if (!pref) { try { pref = JSON.parse(localStorage.getItem('cafe_talk') || '{}') || {}; } catch (e) { pref = {}; } } var n = Math.round(+pref.n); return { m: MODE.some(function (m) { return m[0] === pref.m; }) ? pref.m : 'all', n: n >= 1 && n <= 10 ? n : small() ? O.phone : O.pc }; }
  function set(k, v) { var p = get(); p[k] = k === 'n' ? Math.max(1, Math.min(10, Math.round(+v) || 1)) : v; pref = p; try { localStorage.setItem('cafe_talk', JSON.stringify(p)); } catch (e) { } B = {}; }
  function shown(k, p) { var m = get().m; return m === 'all' || m === 'key' && (p >= 3 || k === 'bad') || m === 'bad' && (k === 'bad' || k === 'bad2'); }
  /* ---------- 顧客類型：由編號和客人種類固定算出來 ---------- */
  var FIT = { student: 'pupil pupil sweet saver friends', resident: 'easy family hygiene saver shopper worker', adventurer: 'hero hero tourist gourmet', professor: 'picky enjoy collect hygiene', merchant: 'worker saver collect shopper', noble: 'lord enjoy gourmet couple', royal: 'lord lord picky gourmet', spirit: 'easy enjoy couple tourist', guardian: 'collect easy enjoy picky' };
  function type(g) { var z = ST && C.regs.of(ST, g); if (z && z.n + 1 >= F.reg.loyal) return 'loyal'; var s = (g.rg || g.id) + g.k, h = 7, i, a = (FIT[g.k] || 'easy').split(' '); for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return a[((h ^ h >>> 9) >>> 0) % a.length]; }
  var TASTE = { sweet: ['cake', '甜點、蛋糕'], bake: ['bread', '麵包、烘焙'], drink: ['drink', '飲料'], meal: ['snack', '正餐、零食'] };
  function taste(g) { return TASTE[C.guest[g.k].like]; }
  function likes(g, c) { return L.type[type(g)].like.indexOf(c) >= 0; }
  /* ---------- 選句子 ---------- */
  function fill(t, v) { var ok = true, s = t.replace(/\{([^}]+)\}/g, function (a, k) { if (v[k] === undefined || v[k] === '' || v[k] === null) { ok = false; return ''; } return v[k]; }); return ok ? s : ''; }
  function mem(g) { return M[g.id] || (M[g.id] = { u: {}, c: {}, n: 0, at: -99, t0: now(), next: now() + O.idle[0] + rnd() * (O.idle[1] - O.idle[0]) }); }
  function pick(m, pool, v) { var P = pool.map(function (t, i) { return [t, fill(t, v)]; }).filter(function (x) { return x[1] && !m.u[x[0]]; }), Q = P.filter(function (x) { return last.indexOf(x[0]) < 0; }); P = Q.length ? Q : P; return P.length ? P[Math.floor(rnd() * P.length)] : null; }
  /* 說一句：key＝同一件事的代號；once＝這次來店只說一次 */
  var Q = [];
  function say(g, pool, k, p, key, v, once) { if (g && pool) Q.push({ g: g, L: pool, k: k, p: p, key: key, v: v || {}, once: once !== 0 }); }
  function flush() {
    if (!Q.length) return; var A = Q.sort(function (a, b) { return b.p - a.p; }), t = now(), max = get().n; Q = [];
    A.forEach(function (q) {
      var m = mem(q.g), c = m.c[q.key], hot = q.p >= 5, on, low = '', x, b; if (c !== undefined && (q.once || t - c < O.cool)) return;
      if (!shown(q.k, q.p) || !C.view.sees(q.g)) return; b = B[q.g.id]; if (b && t - b.at < O.sec && b.p >= q.p || q.p < 7 && t - m.at < (hot ? O.hot : O.gap) || !hot && m.n >= O.max) return;
      on = Object.keys(B).filter(function (i) { if (t - B[i].at > O.sec) { delete B[i]; return false; } return i !== q.g.id; });
      if (on.length >= max) { if (!hot) return; low = on.sort(function (a, b) { return B[a].p - B[b].p; })[0]; if (B[low].p >= q.p) return; }
      x = pick(m, q.L, q.v); if (!x) return; if (low) delete B[low]; m.u[x[0]] = 1; m.c[q.key] = t; m.at = t; if (!hot) m.n++; last.push(x[0]); if (last.length > O.recent) last.shift(); B[q.g.id] = { t: x[1], k: q.k, p: q.p, at: t, c: q.key, good: q.k === 'good' };
    });
  }
  function said(id) { var b = B[id]; if (b && now() - b.at < O.sec) return b; if (b) delete B[id]; return null; }
  /* ---------- 真實數據 ---------- */
  function nm(k) { return C.goods[k] ? C.goods[k].name : C.md[k] ? C.md[k].name : ''; }
  function base(S) { return { 商店名稱: S.name }; }
  function V(S, o) { return Object.assign(base(S), o); }
  function seatFree(S) { var u = {}; S.guests.forEach(function (g) { if (g.seat) u[g.seat] = 1; }); return R.seats(S).filter(function (c) { return !u[c.id]; }).length; }
  function look(S) { // 店裡現在的樣子，2 秒算一次
    if (facts && now() - factAt < 2) return facts; factAt = now(); var f = {}, used = 0, lamp = 0, kinds = {};
    S.items.forEach(function (it) { var a = C.fu[it.k], z; if (!a) return; if (a.light) lamp++; if (!a.wall && !a.flat) { z = C.fuSize(it.k, it.d); used += z[0] * z[1]; } });
    if (S.shop && S.shop.shelf) Object.keys(S.shop.shelf).forEach(function (i) { (S.shop.shelf[i].on || []).forEach(function (o) { if (o) kinds[o[0]] = 1; }); });
    f.kinds = Object.keys(kinds).length; if (!known) known = Object.assign({}, kinds); else Object.keys(kinds).forEach(function (k) { if (!known[k]) { known[k] = 1; news[k] = now(); } });
    f.deco = C.sim.decor(S); f.clean = C.sim.clean(S); f.lamp = lamp; f.flow = used / Math.max(1, S.W * S.H); f.music = !!(C.snd && C.snd.vol && C.snd.vol.m > 0); f.build = !!(S.land && S.land.work); f.grown = now() - grown < O.news; f.food = C.biz.food(S); return facts = f;
  }
  function env(S, g) { // 環境感想：只列現在真的成立的，在意的分類比較容易被說到
    var f = look(S), A = [], add = function (c, t) { var n = likes(g, c) ? 4 : 1; while (n--) A.push([c, t]); }; if (f.deco >= O.deco[2]) add('room', 'g'); else if (f.deco >= O.deco[1]) add('room', 'm'); else if (f.deco < O.deco[0]) add('room', 'b');
    if (f.deco >= O.deco[3]) add('decor', 'g'); else if (f.deco >= O.deco[1]) add('decor', 'm'); else if (f.deco < O.deco[0]) add('decor', 'b'); if (f.clean >= O.clean[1]) add('clean', 'g'); else if (f.clean >= O.clean[0]) add('clean', 'm'); else add('clean', 'b');
    if (f.lamp > 2) add('light', 'g'); else if (f.lamp) add('light', 'm'); if (f.music) add('music', rnd() < .6 ? 'g' : 'm'); add('flow', f.flow < O.flow[0] ? 'g' : f.flow < O.flow[1] ? 'm' : 'b'); if (f.grown) { add('grow', 'g'); add('grow', 'g'); add('grow', 'm'); } else if (f.build) add('grow', 'b');
    var x = A[Math.floor(rnd() * A.length)]; if (x) tone(g, x[0], x[1], 1, V(S));
  }
  function tone(g, c, t, p, v, key, once) { say(g, L.cat[c][t], t === 'g' ? 'good' : t === 'm' ? 'plain' : 'bad', t === 'b' ? Math.max(p, p > 1 ? 5 : 2) : p, key || c, v, once); }
  function waiter(S, id) { return S.workers.filter(function (w) { return w.k && (w.carry === id || (w.tray || []).indexOf(id) >= 0); })[0]; }
  function shopOf(S, g) { var c = g.buy && g.buy.cart, o = c && c[c.length - 1]; return o ? C.rep.kind(S, o[0], C.econ.item(S, o[3])) : g.buy ? '' : 'cafe'; }
  function chatter(S, g) { // 閒聊：自己的話、逛店的話、用餐的話、環境感想
    var r = rnd(), t, eat = g.st === 'eat' || g.st === 'rest', o = S.orders[g.o], z; if (r < .45) return env(S, g); if (r < .7) return say(g, L.type[type(g)].own, 'plain', 0, 'own', V(S), 0);
    if (eat && !g.buy) return say(g, L.shop.cafe.buy, 'plain', 0, 'eat', V(S, { 餐點名稱: o && nm(o.dish) }), 0); if (g.buy && /^(pick|walk)$/.test(g.st) && !g.bd) { z = g.buy.list[0]; t = z && C.biz.types(z)[0]; if (L.shop[t]) return say(g, L.shop[t].in, 'plain', 0, 'look', V(S), 0); } if (!g.buy && /^(seat|think)$/.test(g.st)) return say(g, L.shop.cafe.in, 'plain', 0, 'look', V(S), 0); env(S, g);
  }
  /* ---------- 每 0.2 秒看一次每位客人的變化 ---------- */
  function tick(S) {
    ST = S; if (S.day.no !== day || S.name !== name) { day = S.day.no; name = S.name; M = {}; B = {}; OR = {}; W = {}; facts = null; } var T = now(), live = {}, open = S.day.st === 'open', f = look(S), tr = {};
    Object.keys(S.orders).forEach(function (i) { var o = S.orders[i], a = tr[i] = OR[i] || { st: '', r: 0, w: null }; if (o.st === 'ready' && !a.r) a.r = S.now; var w = o.st === 'carry' && waiter(S, i); if (w) a.w = { n: w.name, m: w.mood }; });
    S.guests.forEach(function (g) {
      live[g.id] = 1; var m = mem(g), p = m.s, b = g.buy, o = S.orders[g.o], s = { st: g.st, sit: g.sit ? 1 : 0, o: g.o || '', ost: o ? o.st : '', sk: o && o.sk ? 1 : 0, n: b ? b.cart.length : 0, dear: b ? b.dear : 0, k: b && b.list[0], busy: g.busy ? 1 : 0, t: g.t, wc: g.st === 'wc' ? 1 : 0, cf: g.sit && g.seat };
      m.s = s; if (o) m.dish = o.dish; if (!p) { if (g.st === 'enter' && g.x < R.entry(S)[0] + 1 && rnd() < .25) say(g, X.front, 'plain', 1, 'front', V(S)); return; } var left = C.flow.left(g) / 100, ch = p.st !== g.st, z, q, k, r, n, v, i;
      z = C.regs.of(S, g); if (z && !m.rg) { m.rg = { n: z.n, s: z.s, b: z.b, m: z.m, f: C.reg.fav(z, 'f') }; } z = m.rg; if (ch && p.st === 'enter') hello(S, g, z);
      /* 進店、座位 */
      if (ch && p.st === 'enter') { if (!b && g.st === 'seat') { n = seatFree(S); if (likes(g, 'seats') || rnd() < .25) tone(g, 'seats', n >= 5 ? 'g' : 'm', 1, V(S)); } else if (b && g.st !== 'pay' && f.kinds && !g.bd && (likes(g, 'variety') || rnd() < .3)) tone(g, 'variety', f.kinds <= O.kinds ? 'b' : 'm', 1, V(S)); else if (rnd() < .5) env(S, g); }
      if (g.st === 'wait' && g.t > 6) { if (left < O.wait[2]) say(g, L.cat.seats.b, 'bad2', 6, 'seat2', V(S, { 等待時間: Math.round(g.t) })); else if (left < O.wait[0]) say(g, L.cat.seats.b, 'bad', 5, 'seat1', V(S, { 等待時間: Math.round(g.t) })); }
      if (s.sit && !p.sit && g.seat && (k = C.econ.item(S, g.seat)) && C.fu[k.k] && (likes(g, 'chair') || rnd() < .3)) { v = C.fu[k.k]; tone(g, 'chair', v.deco >= O.chair[1] ? 'g' : v.deco >= O.chair[0] ? 'm' : 'b', 1, V(S, { 座位類型: v.name })); }
      /* 逛貨架 */
      if (b && !g.bd) {
        if (g.st === 'walk' && ch && s.k && rnd() < .35) say(g, X.seek, 'shop', 1, 'seek', V(S, { 商品名稱: nm(s.k) }), 0);
        if (g.st === 'want' && ch && b.k) say(g, L.cat.stock.m, 'shop', 4, 'want', V(S, { 商品名稱: nm(b.k) }), 0);
        if (s.dear > p.dear && p.k && (C.shop.price(S, p.k) > b.money || C.shop.price(S, p.k) > C.goods[p.k].price * b.will)) say(g, L.cat.price.b, 'bad', 5, 'dear', V(S, { 商品名稱: nm(p.k), 商品價格: C.shop.price(S, p.k) }));
        if (s.n > p.n) { q = b.cart[s.n - 1]; k = q[0]; r = q[1] / C.goods[k].price; v = V(S, { 商品名稱: nm(k), 商品價格: q[1], 購買數量: s.n > 1 ? s.n : undefined }); grab(S, g, k, q, r, v); }
      }
      /* 點餐、等餐、上菜 */
      if (o && s.o !== p.o && g.st === 'food') { v = V(S, { 餐點名稱: nm(o.dish) }); if (z && z.f === o.dish && !m.c.same) say(g, X.same, 'good', 3, 'same', v); else if (s.sk) say(g, X.inst, 'good', 3, 'inst', v); else if (o.st === 'new' && rnd() < .6) say(g, X.order, 'plain', 2, 'order', v); }
      if (o && g.st === 'food' && o.st !== 'served') { n = Math.round(S.now - o.t); v = V(S, { 餐點名稱: nm(o.dish), 等待時間: n }); if (left < O.wait[2]) say(g, L.cat.speed.b, 'bad2', 6, 'food3', v); else if (left < O.wait[1]) say(g, L.cat.speed.b, 'bad', 5, 'food2', v); else if (n > 12 && left < O.wait[0]) say(g, L.cat.speed.m, 'wait', 2, 'food1', v); }
      if (o && p.o === s.o && o.st === 'served' && p.ost !== 'served') got(S, g, o, tr[g.o]);
      /* 加點 */
      if (g.st === 'call') { v = V(S, { 餐點名稱: nm(g.wd), 等待時間: Math.round(g.t) }); if (ch) tone(g, 'more', g.sat >= O.good ? 'g' : 'm', 3, v, 'more' + (m.cn = (m.cn || 0) + 1)); else if (s.busy && !p.busy && p.t < 8) tone(g, 'staff', 'g', 2, v); else if (!s.busy && left < O.wait[1]) say(g, L.cat.staff.b, 'bad', 5, 'call2', v); else if (!s.busy && g.t > 8) say(g, L.cat.staff.m, 'wait', 2, 'call1', v); }
      if (p.st === 'eat' && ch && !b && /^(rest|pay)$/.test(g.st) && rnd() < .5) say(g, X.eaten, 'plain', 1, 'eaten', V(S));
      /* 結帳 */
      if (g.st === 'pay') {
        r = S.regOf && S.regOf[g.id]; n = r ? S.payq.filter(function (x) { return S.regOf[x] === r; }).indexOf(g.id) : 0; v = V(S, { 排隊人數: n > 0 ? n : undefined, 等待時間: Math.round(g.t), 購買數量: s.n > 1 ? s.n : undefined }); q = L.cat.cashier; i = function (A) { return n > 0 ? A : A.filter(function (t) { return !/隊|排|前面|人不少|輪到/.test(t); }); };
        if (ch && rnd() < .35) say(g, b ? X.topay : X.topay2, 'plain', 1, 'topay', v); if (!s.busy && left < O.wait[2]) say(g, i(q.b), 'bad2', 6, 'pay3', v); else if (!s.busy && left < O.wait[1]) say(g, i(q.b), 'bad', 5, 'pay2', v); else if (!s.busy && n > 0 && g.t > 8) say(g, q.m, 'wait', 2, 'pay1', v); m.pt = g.t;
      }
      if (ch && p.st === 'pay' && g.st !== 'angry') bye(S, g, m, p);
      /* 洗手間 */
      if (g.st === 'wq' && g.t > 8 && (S.wcq || [])[0] !== g.id) say(g, X.line, 'bad', 5, 'wq', V(S)); if (ch && p.wc && rnd() < .3 && !(g.ev || []).some(function (e) { return 'nbhela'.indexOf(e[0]) >= 0; })) tone(g, 'wc', 'm', 1, V(S));
      if (!open && p.st === g.st && /^(pick|walk|eat|rest)$/.test(g.st)) say(g, X.close, 'plain', 1, 'close', V(S));
      if (T > m.next) { m.next = T + O.idle[0] + rnd() * (O.idle[1] - O.idle[0]); if (/^(eat|rest|think|pick|walk|seat)$/.test(g.st)) chatter(S, g); }
    });
    OR = tr; Object.keys(M).forEach(function (id) { if (!live[id]) { delete M[id]; delete B[id]; } }); flush();
  }
  /* 常客進門：說的都是真的紀錄 */
  function hello(S, g, z) {
    if (g.fr) return say(g, X.friend, 'good', 3, 'back', V(S)); if (!z) return; var v = V(S, { 來店次數: z.n + 1 }); if (z.m && g.buy) return say(g, X.ask, 'shop', 4, 'back', V(S, { 商品名稱: nm(z.m) })); if (g.pl) return say(g, X.pal, 'good', 3, 'back', v); tone(g, 'back', z.s >= O.good ? 'g' : 'm', 3, v);
  }
  function grab(S, g, k, q, r, v) { // 拿到商品：一次只挑一件最值得說的
    var G = C.goods[k], made = !!(G.dish || C.dish[k]), d = q[6], A = [], keep = G.keep && d !== undefined ? d + G.keep - S.day.no : 0, z; if (miss[k]) { delete miss[k]; say(g, X.again, 'good', 4, 'again', v); } if (news[k] && now() - news[k] < O.news) say(g, X.fresh_, 'good', 3, 'news', v);
    if (r <= O.cheap[0]) A.push(['promo', 'g']); else if (r <= O.cheap[1]) A.push(['promo', 'm'], ['price', 'g']); else if (r <= O.cheap[2] && rnd() < .4) A.push(['price', 'm']); if (made && keep) { if (d === S.day.no) A.push(['fresh', 'g']); else if (keep <= 1) A.push(['fresh', 'b']); else A.push(['fresh', 'm']); } if (taste(g)[0] === G.type) A.push(['stock', 'g'], ['stock', 'g']);
    if (g.buy.bk && q && g.buy.cart.length >= F.conv.many) say(g, X.full_, 'plain', 2, 'full', v); A = A.filter(function (a) { return likes(g, a[0]); }).concat(A); if (A.length && rnd() < .6) { z = A[Math.floor(rnd() * A.length)]; return tone(g, z[0], z[1], 2, v); } z = L.shop[shopOf(S, g)]; if (z && rnd() < .5) say(g, z.buy, 'plain', 1, 'buy', v, 0);
  }
  function got(S, g, o, a) { // 餐點上桌：品質（優良以上由事件說）、溫度、送餐的員工
    var A = [], v = V(S, { 餐點名稱: nm(o.dish), 員工名稱: a && a.w ? a.w.n : undefined }), w = a && a.r ? S.now - a.r : -1, x; if (o.q < 2) A.push(['quality', o.q === 0 && likes(g, 'quality') ? 'b' : 'm']); if (w >= 0 && !o.sk) A.push(['temp', w <= O.fresh ? 'g' : w <= O.old ? 'm' : 'b']); if (a && a.w && a.w.m !== undefined) A.push(['manner', a.w.m >= O.mood[1] ? 'g' : a.w.m >= O.mood[0] ? 'm' : 'b']);
    A = A.filter(function (x) { return likes(g, x[0]); }).concat(A); x = A[Math.floor(rnd() * A.length)]; if (x) tone(g, x[0], x[1], 2, v);
  }
  function bye(S, g, m, p) { // 付完錢：收銀速度、離店評價、推薦、這種店的感想
    var c = g.buy && g.buy.cart, k = m.item, t = g.sat >= O.good ? 'g' : g.sat >= O.ok ? 'm' : 'b', z = L.shop[m.shop || (g.buy ? '' : 'cafe')], v = V(S, { 商品名稱: k && nm(k), 購買數量: p.n > 1 ? p.n : undefined }), r = rnd(); if (m.pt < 8 && (likes(g, 'cashier') || r < .2)) return tone(g, 'cashier', 'g', 2, v, 'pay0');
    if (m.rg && m.rg.b && t !== 'b' && !(g.ev || []).some(function (e) { return e[0] === m.rg.b; }) && r < .8) return m.rg.b === 'p' && m.pt < F.rev.pay ? say(g, X.quick, 'good', 3, 'bye', v) : say(g, X.better, 'good', 3, 'bye', v); if (m.rg && t === 'b') return say(g, L.cat.back.b, 'bad', 5, 'bye', V(S, { 來店次數: m.rg.n + 1 }));
    if (z && t !== 'm' && r < .55) return say(g, t === 'g' ? z.good : z.bad, t === 'g' ? 'good' : 'bad', t === 'g' ? 2 : 5, 'bye', v); tone(g, g.buy && r < .75 || likes(g, 'tip') ? 'tip' : 'bye', t, 2, v, 'bye');
  }
  /* ---------- 模擬傳來的事件 ---------- */
  var NOTE = { q: ['quality', 'g', '餐點名稱'], f: ['speed', 'g'], d: ['decor', 'g'], r: ['staff', 'g'], v: ['variety', 'g'], n: ['wc', 'g'], b: ['wc', 'b'], h: ['wc', 'b'], m: ['clean', 'b'], c: ['more', 'b'], k: ['stock', 'b', '商品名稱'] };
  var WORD = { w: ['late', 'wait', 5], o: ['out', 'bad', 5], t: ['line', 'bad', 5], e: ['tp', 'bad', 5], l: ['soap', 'bad', 5], a: ['smell', 'bad', 5], u: ['self', 'good', 2], i: ['cart', 'good', 2], y: ['heat', 'good', 2], g: ['wrap', 'good', 2], B: ['bday', 'good', 3], j: ['bday2', 'bad', 5], z: ['togo', 'wait', 3], x: ['none', 'plain', 1] };
  function hear(S, o) { // 意見簿記下一件事的同時，客人說出來
    var g = S.guests.filter(function (x) { return x.id === o.id; })[0], e, v, n; if (!g) return; e = (g.ev || []).filter(function (x) { return x[0] === o.c; })[0] || []; v = V(S, typeof e[2] === 'number' ? { 等待時間: e[2] } : {}); n = S.orders[g.o]; if (n) v.餐點名稱 = nm(n.dish); if (o.c === 'c' && g.wd) v.餐點名稱 = nm(g.wd); if (typeof e[2] === 'string') v[C.goods[e[2]] && o.c === 'k' ? '商品名稱' : '餐點名稱'] = nm(e[2]);
    if (o.c === 'k' && typeof e[2] === 'string') miss[e[2]] = 1; if (NOTE[o.c]) tone(g, NOTE[o.c][0], NOTE[o.c][1], 3, v, 'n' + o.c); else if (WORD[o.c]) say(g, X[WORD[o.c][0]], WORD[o.c][1], WORD[o.c][2], 'n' + o.c, v); flush();
  }
  function event(S, k, o) { // 打掃完、擴建完成、離店
    var g, d, v; if (k === 'built') { grown = now(); facts = null; } else if (k === 'grab') { g = S.guests.filter(function (x) { return x.id === o.id; })[0]; if (g) { d = mem(g); d.item = o.k; d.shop = C.rep.kind(S, o.k, C.econ.item(S, o.at)); } }
    else if (k === 'clean' || k === 'shine') { g = S.guests.filter(function (x) { return x.sit && Math.abs(x.x - o.x) + Math.abs(x.y - o.y) <= O.near; })[0]; if (g && rnd() < .5) say(g, X.tidy, 'good', 2, 'tidy', V(S)); flush(); }
    else if (k === 'say') { say(o, [o.say], 'plain', 4, 'leave', V(S)); flush(); }
    else if (k === 'angry') { d = S.orders[o.o] || M[o.id] && M[o.id].s && M[o.id].s.st === 'food' && { dish: M[o.id].dish }; d = d && d.st !== 'served' && d; v = o.say === C.say.sold[0]; say(o, v ? o.buy ? L.cat.stock.b : X.out : d ? X.stop : !o.say || C.say.bad.indexOf(o.say) >= 0 ? X.quit : [o.say], 'bad2', 7, 'angry', V(S, { 餐點名稱: d && d.dish ? nm(d.dish) : undefined })); flush(); }
  }
  /* ---------- 設定畫面 ---------- */
  function panel() { var p = get(); return '<h3>顧客對話泡泡</h3><div class="tabs s2 tkm">' + MODE.map(function (m) { return '<button data-a="tk-m" data-v="' + m[0] + '"' + (p.m === m[0] ? ' class="on" aria-pressed="true"' : '') + '>' + m[1] + '</button>'; }).join('') + '</div><div class="fd tkn"><span>同時最多</span><div><button class="b" data-a="tk-n" data-v="-1" aria-label="減少">－</button><b>' + p.n + ' 個</b><button class="b" data-a="tk-n" data-v="1" aria-label="增加">＋</button></div></div><p class="hint">只存在這台裝置。關閉泡泡不會影響意見簿和統計。</p>'; }
  function click(a, v) { if (a === 'tk-m') set('m', v); else if (a === 'tk-n') set('n', get().n + +v); C.ui.show('set'); }
  C.talk = { tick: tick, hear: hear, event: event, said: said, type: type, likes: likes, taste: taste, panel: panel, click: click, get: get, set: set, kind: K, opt: O, fill: fill, _: { m: function () { return M; }, b: function () { return B; }, rnd: function (f) { rnd = f; }, clock: function (f) { now = f; }, look: look, reset: function () { M = {}; B = {}; OR = {}; Q = []; last = []; miss = {}; known = null; news = {}; grown = -1e9; facts = null; factAt = -1e9; pref = null; } } };
})();
