/* 商品、貨架、倉庫、批量烘焙、自助購物、補貨。
 * 四種庫存分開放，同一件商品同一時間只會在其中一處：
 *   原料倉庫  S.bag.ing（原本的背包）　成品倉庫  S.shop.goods[商品]＝[數量, 總成本]
 *   貨架      S.shop.shelf[家具編號].on[格位]＝[商品, 成本, 流水號]，空的是 0　　購物籃  客人的 g.buy.cart
 * S.shop 是第一次擺貨架時才建立的，所以舊存檔不用升級。整間店在同一個步伐裡依序計算，最後一件商品只會被一位客人拿走。
 * 逛貨架的客人 st：enter 進店 → pick 想要買什麼 → walk 走向貨架 → take 拿取 → want 等補貨 → pay 結帳（沿用原本的收銀）→ review → hold 等座位 / seat、eat 內用 → leave。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.shop, E = C.econ, R = C.grid, M = C.sim, X = M.kit;
  C.goodsType = { cake: '蛋糕甜點', bread: '麵包餅乾', drink: '瓶裝飲料', snack: '小型商品', gift: '禮盒' };
  /* 向供應商進貨的商品：price 建議售價、cost 進貨價。圖片是 cafe/img/gd-<代號>.webp */
  C.goods = {
    teabag: { name: '香草茶包', type: 'snack', lv: 1, price: 36, cost: 21 }, lavender: { name: '薰衣草束', type: 'snack', lv: 1, price: 48, cost: 28 }, honeypot: { name: '蜂蜜罐', type: 'snack', lv: 2, price: 66, cost: 39 },
    jam: { name: '莓果果醬', type: 'snack', lv: 4, price: 88, cost: 52 }, notebook: { name: '香草手帳', type: 'snack', lv: 6, price: 128, cost: 77 }, charm: { name: '愛心吊飾', type: 'snack', lv: 9, price: 168, cost: 101 },
    milkbox: { name: '盒裝鮮奶', type: 'drink', lv: 1, price: 34, cost: 20 }, starwater: { name: '星露泉水', type: 'drink', lv: 2, price: 46, cost: 27 }, applefizz: { name: '青蘋果汽水', type: 'drink', lv: 5, price: 74, cost: 43 },
    giftcloth: { name: '布包禮盒', type: 'gift', lv: 5, price: 180, cost: 108 }, giftsweet: { name: '花漾點心禮盒', type: 'gift', lv: 10, price: 290, cost: 174 }, giftchest: { name: '星語寶盒', type: 'gift', lv: 18, price: 460, cost: 276 }
  };
  /* 自己做的商品：代號、名稱、售價、圖片都和料理相同 */
  var MAKE = { cake: ['pudding', 'tart', 'shortcake', 'chestcake', 'macaron', 'parfait', 'cloudpudding', 'flowercake', 'nightcake'], bread: ['cookie', 'toast', 'croissant'], drink: ['lemonade', 'bubbletea', 'orangejuice', 'berryfizz', 'yogurt', 'starfizz', 'smoothie', 'moonpotion', 'nectar'] };
  Object.keys(MAKE).forEach(function (t) { MAKE[t].forEach(function (k) { var d = C.dish[k]; C.goods[k] = { name: d.name, type: t, lv: d.lv, price: d.price, dish: 1 }; }); });
  var NONE = { wh: 0, goods: {}, shelf: {}, price: {}, bake: [], kept: {} };
  function get(S) { return S.shop || NONE; } // 只讀；還沒有貨架時是空的
  function make(S) { return S.shop = S.shop || { wh: 0, goods: {}, shelf: {}, price: {}, bake: [], kept: {}, next: 3 }; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function item(S, id) { var m = R.get(S).id; return has(m, id) ? m[id] : undefined; }
  function sh(S, id) { var it = item(S, id); return it && C.fu[it.k].shelf && has(get(S).shelf, id) ? get(S).shelf[id] : null; }
  function conf(S, id) { return C.fu[item(S, id).k].shelf; }
  function list(S) { return R.role(S, 'shelf').filter(function (it) { return has(get(S).shelf, it.id); }); }
  function size(f) { return f.rows * f.per; }                      // 這種貨架總共有幾格
  function cap(S, id) { return conf(S, id).cap[sh(S, id).lv - 1]; }        // 目前等級開放幾格
  /* 格位在貨架上的位置：y 左右、z 高度（單位是一格）。從最上層開始編號，商品都站在貨架的中線上 */

  /* ---------- 成品倉庫 ---------- */
  function room(S) { return Q.wh[get(S).wh][0]; }
  function total(S) { var g = get(S).goods, n = 0, k; for (k in g) n += g[k][0]; return n; }
  function left(S) { return room(S) - total(S); }
  function have(S, k) { var g = get(S).goods; return has(g, k) ? g[k][0] : 0; }
  function put(S, k, n, cost) { var g = make(S).goods, b = g[k] = has(g, k) ? g[k] : [0, 0]; b[0] += n; b[1] += cost; }
  function out(S, k) { // 取出一件，回傳成本；沒有＝-1
    var g = get(S).goods, b = has(g, k) && g[k], c; if (!b || b[0] < 1) return -1; c = Math.round(b[1] / b[0]); if (b[0] === 1) c = b[1]; b[0]--; b[1] -= c; if (!b[0]) delete g[k]; return c;
  }
  function value(S) { // 成品的總成本：倉庫＋貨架＋購物籃＋補貨員手上＋還沒領的烘焙
    var P = get(S), v = 0, k; for (k in P.goods) v += P.goods[k][1]; for (k in P.shelf) P.shelf[k].on.forEach(function (o) { if (o) v += o[1]; }); P.bake.forEach(function (b) { v += b.cost; });
    S.guests.forEach(function (g) { if (g.buy) g.buy.cart.forEach(function (c) { v += c[2]; }); }); S.workers.forEach(function (w) { (w.box || []).forEach(function (b) { v += b[1]; }); }); return v;
  }
  function count(S, k) { // 這個商品在各處有幾件
    var P = get(S), o = { wh: have(S, k), shelf: 0, cart: 0, box: 0, bake: 0 }, i; for (i in P.shelf) P.shelf[i].on.forEach(function (x) { if (x && x[0] === k) o.shelf++; }); P.bake.forEach(function (b) { if (b.dish === k) o.bake += b.n; });
    S.guests.forEach(function (g) { if (g.buy) g.buy.cart.forEach(function (c) { if (c[0] === k) o.cart++; }); }); S.workers.forEach(function (w) { (w.box || []).forEach(function (b) { if (b[0] === k) o.box++; }); }); return o;
  }
  function stock(S, cart) { // 向供應商進貨；回傳錯誤訊息，成功＝''
    var K = Object.keys(cart), c = 0, n = 0, bad = ''; K.forEach(function (k) { var g = C.goods[k]; if (g.dish) bad = '這是自己做的商品'; else if (S.lv < g.lv) bad = g.name + '要 ' + g.lv + ' 級才能進貨'; c += (g.cost || 0) * cart[k]; n += cart[k]; });
    if (bad) return bad; if (!n) return '沒有可以進貨的商品'; if (n > left(S)) return '成品倉庫放不下，還能放 ' + Math.max(0, left(S)) + ' 件'; if (!E.post(S, E.tx(S, 'goods'), 'ing', -c, K.map(function (k) { return k + '×' + cart[k]; }).join(' '))) return '咖啡幣不夠';
    K.forEach(function (k) { put(S, k, cart[k], cart[k] * C.goods[k].cost); }); S.day.s.buy += c; return '';
  }
  function bill(cart) { return Object.keys(cart).reduce(function (s, k) { return s + (C.goods[k].cost || 0) * cart[k]; }, 0); }
  function whUp(S, n) { var i = get(S).wh + 1, w = Q.wh[i]; if (!w) return '倉庫已經是最大的'; if (n !== w[0]) return '倉庫已經更新，請再確認一次'; if (S.lv < w[2]) return w[2] + ' 級才能擴充'; if (!E.post(S, 'wh-' + w[0], 'fu', -w[1], '')) return '咖啡幣不夠'; S.day.s.other += w[1]; make(S).wh = i; return ''; }

  /* ---------- 貨架 ---------- */
  function fit(S) { if (S.shop) list(S).forEach(function (it) { var s = S.shop.shelf[it.id], n = size(C.fu[it.k].shelf); if (s) while (s.set.length < n) { s.set.push(''); s.on.push(0); } }); } // 貨架改成更多層時，舊存檔補上空格，原本的商品不動
  function add(S, it) { // 擺出貨架：收起來過的，等級會留著
    var P = make(S), f = C.fu[it.k].shelf, n = size(f), kept = P.kept[it.k], lv = 1; if (kept && kept.length) { kept.sort(function (a, b) { return b - a; }); lv = kept.shift(); if (!kept.length) delete P.kept[it.k]; }
    P.shelf[it.id] = { lv: lv, set: fillA(n, ''), on: fillA(n, 0) };
  }
  function fillA(n, v) { var a = []; while (n--) a.push(v); return a; }
  function busy(S, it) { // 收回或賣出之前：東西放得回倉庫嗎
    if (S.shop && S.shop.bake.some(function (b) { return b.eq === it.id; })) return '這裡還在烘焙，先領取成品'; var s = C.fu[it.k].shelf && sh(S, it.id); if (!s) return ''; if (s.on.filter(Boolean).length > left(S)) return '成品倉庫放不下貨架上的商品'; return '';
  }
  function drop(S, it) { var s = C.fu[it.k].shelf && sh(S, it.id), P = S.shop; if (!s) return; s.on.forEach(function (o) { if (o) put(S, o[0], 1, o[1]); }); if (s.lv > 1) (P.kept[it.k] = P.kept[it.k] || []).push(s.lv); delete P.shelf[it.id]; }
  function ok(S, id, i) { return i === -1 || i >= 0 && i < cap(S, id); }
  function set(S, id, i, k) { // 第 i 格（-1＝全部）要賣什麼；k＝'' 清空。格子裡的舊商品先退回倉庫
    var s = sh(S, id), f = s && conf(S, id), g = k && C.goods[k], n = 0, a, m; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; if (k && !g) return '沒有這個商品'; if (g && f.take.indexOf(g.type) < 0) return C.fu[item(S, id).k].name + '不能放' + C.goodsType[g.type]; if (g && S.lv < g.lv) return g.lv + ' 級解鎖';
    m = cap(S, id); for (a = 0; a < m; a++) if ((i < 0 || a === i) && s.on[a] && s.on[a][0] !== k) n++; if (n > left(S)) return '成品倉庫放不下原本的商品'; for (a = 0; a < m; a++) if (i < 0 || a === i) { if (s.on[a] && s.on[a][0] !== k) { put(S, s.on[a][0], 1, s.on[a][1]); s.on[a] = 0; } s.set[a] = k; } return '';
  }
  function gaps(S, id) { var s = sh(S, id), o = [], i, m; if (!s) return o; m = cap(S, id); for (i = 0; i < m; i++) if (s.set[i] && !s.on[i]) o.push(i); return o; } // 有設定商品、但是空著的格子
  function lack(S, id) { var h = {}; return sh(S, id) ? gaps(S, id).filter(function (i) { var k = sh(S, id).set[i]; h[k] = h[k] || 0; return have(S, k) > h[k]++; }) : []; } // 倉庫有貨、可以補的格子
  function fill(S, id, i, n) { // 從倉庫補貨：i＝第幾格（-1＝整個貨架），n＝最多補幾件（0＝補滿）
    var s = sh(S, id), L, o = []; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; L = gaps(S, id).filter(function (a) { return i < 0 || a === i; });
    if (!L.length) return s.set.some(function (k, a) { return k && a < cap(S, id) && (i < 0 || a === i); }) ? '貨架已經滿了' : '先設定要賣的商品'; L.some(function (a) { var k = s.set[a], c = out(S, k); if (c >= 0) { s.on[a] = [k, c, ++S.seq]; o.push(a); } return n && o.length >= n; });
    if (!o.length) return '成品倉庫沒有' + C.goods[s.set[L[0]]].name + '，請先進貨或製作'; X.ev('fill', { id: id, L: o }); return '';
  }
  function off(S, id, i) { var s = sh(S, id), n = 0, a; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; for (a = 0; a < s.on.length; a++) if (s.on[a] && (i < 0 || a === i)) n++; if (!n) return '沒有可以下架的商品'; if (n > left(S)) return '成品倉庫放不下'; for (a = 0; a < s.on.length; a++) if (s.on[a] && (i < 0 || a === i)) { put(S, s.on[a][0], 1, s.on[a][1]); s.on[a] = 0; } return ''; }
  function price(S, k) { var p = get(S).price; return has(p, k) ? p[k] : C.goods[k].price; }
  function limit(k) { var p = C.goods[k].price; return [Math.ceil(p * Q.price[0]), Math.floor(p * Q.price[1])]; }
  function setPrice(S, k, v) { var l = limit(k); if (v < l[0] || v > l[1]) return '售價要在 ' + l[0] + '～' + l[1] + ' 之間'; var p = make(S).price; if (v === C.goods[k].price) delete p[k]; else p[k] = v; return ''; }
  function upCost(S, id) { var s = sh(S, id); return s && s.lv < conf(S, id).cap.length ? Math.round(C.fu[item(S, id).k].price * Q.up[s.lv - 1]) : 0; }
  function up(S, id, lv) { // lv：玩家在畫面上看到要升到幾級，避免連點升兩次
    var s = sh(S, id), c = upCost(S, id), a; if (!s) return '找不到貨架'; if (!c) return '已經是最高等級'; if (lv !== s.lv + 1) return '貨架已經更新，請再確認一次'; if (!E.post(S, E.tx(S, 'shelf'), 'fu', -c, item(S, id).k)) return '咖啡幣不夠'; S.day.s.other += c; a = cap(S, id); s.lv++; for (; a < cap(S, id); a++) s.set[a] = s.set[a - 1] || ''; return '';
  }
  function info(S, id) { var s = sh(S, id), m = cap(S, id), n = 0, a = 0, i; for (i = 0; i < m; i++) { if (s.on[i]) n++; if (s.set[i]) a++; } return { n: n, max: m, want: a, low: a > 0 && n < a * Q.low }; } // low＝庫存低於 25%

  /* ---------- 批量製作（蛋糕、麵包、飲料）：每台設備一次一批，不影響客人點的餐 ---------- */
  function bakeSec(k, n) { return Math.round(C.dish[k].sec * (Q.bake[0] + n * Q.bake[1])); }
  function bakeAt(S, id) { return get(S).bake.filter(function (b) { return b.eq === id; })[0]; }
  function bake(S, eq, k, n) {
    var it = item(S, eq), g = C.goods[k], u = {}, c; if (!g || !g.dish) return '這個商品不能自己做'; if (S.lv < g.lv) return g.lv + ' 級解鎖'; if (n < 1 || n > Q.batch) return '一次可以做 1～' + Q.batch + ' 份'; if (!it || C.fu[it.k].role !== C.dish[k].eq) return '需要' + C.eqName[C.dish[k].eq]; if (bakeAt(S, eq)) return '這台設備已經在製作了';
    Object.keys(C.dish[k].use).forEach(function (i) { u[i] = C.dish[k].use[i] * n; }); c = E.takeIng(S, u); if (c < 0) return '原料不夠'; make(S).bake.push({ id: 'b' + (++S.seq), eq: eq, dish: k, n: n, cost: c, t: 0, sec: bakeSec(k, n), ok: 0 }); X.ev('bake', { eq: eq }); return '';
  }
  function takeOne(b) { var c = b.n === 1 ? b.cost : Math.round(b.cost / b.n); b.n--; b.cost -= c; return c; }
  function bakeGet(S, id, to) { // to：1＝先放上貨架，放不下的進倉庫；0＝全部進倉庫。都放不下就留著等
    var P = S.shop, b = P && P.bake.filter(function (x) { return x.id === id; })[0], n; if (!b) return '已經領過了'; if (!b.ok) return '還沒有做好'; n = b.n;
    if (to) list(S).forEach(function (it) { var s = P.shelf[it.id], m = cap(S, it.id), i, o = [], t = C.goods[b.dish].type; if (conf(S, it.id).take.indexOf(t) < 0) return; for (i = 0; i < m && b.n; i++) if (!s.on[i] && (s.set[i] === b.dish || !s.set[i])) { s.set[i] = b.dish; s.on[i] = [b.dish, takeOne(b), ++S.seq]; o.push(i); } if (o.length) X.ev('fill', { id: it.id, L: o }); });
    while (b.n && left(S) > 0) put(S, b.dish, 1, takeOne(b)); if (b.n === n) return '貨架和倉庫都滿了，先留在這裡'; if (!b.n) P.bake.splice(P.bake.indexOf(b), 1); return '';
  }

  /* ---------- 逛貨架的客人 ---------- */
  function reach(S, it) { var e = R.entry(S); return !!R.near(S, e[0], e[1], R.spots(S, it)); } // 客人走得到正面才賣得出去
  function sells(S) { var o = {}; list(S).forEach(function (it) { if (!reach(S, it)) return; var s = S.shop.shelf[it.id], m = cap(S, it.id), i; for (i = 0; i < m; i++) if (s.set[i]) o[s.set[i]] = 1; else if (s.on[i]) o[s.on[i][0]] = 1; }); return Object.keys(o); }
  function flow(S) { // 每分鐘幾位：貨架越多、越滿，店鋪評價越高，來的人越多
    var n = 0, f = 0; list(S).forEach(function (it) { if (!reach(S, it)) return; var i = info(S, it.id); if (i.want) f++; n += i.n; }); return Math.min(Q.maxPerMin, (f * Q.perShelf + n * Q.perItem) * (F.traffic.rateMin + (F.traffic.rateMax - F.traffic.rateMin) * (S.rate - 1) / 4) * (S.day.ev ? S.day.ev.guest : 1));
  }
  var LIKE = { sweet: 'cake', bake: 'bread', drink: 'drink', meal: 'snack' };
  function spawn(S) {
    var L = sells(S), g, b, n, k, w; if (!L.length) return; X.spawn(S); g = S.guests[S.guests.length - 1]; b = Q.money[g.k] * (0.8 + X.rnd(S) * 0.5) * (1 + S.lv * 0.01);
    g.buy = { list: [], cart: [], money: Math.round(b), will: 1 + X.rnd(S) * Q.will, miss: 0, dear: 0, eat: X.rnd(S) < Q.eat ? 1 : 0, at: '', slot: -1 }; n = 1 + Math.floor(X.rnd(S) * Q.items);
    w = function (x) { var p = price(S, x), q = C.goods[x], r = p / q.price; return p > g.buy.money ? 0.01 : (LIKE[C.guest[g.k].like] === q.type ? 2.2 : 1) * Math.max(0.1, 2 - r); }; while (n--) { k = X.pick(S, L, w); g.buy.list.push(k); }
  }
  function pays(S, g, k) { var p = price(S, k); return p <= g.buy.money && p <= C.goods[k].price * g.buy.will; } // 買得起，也覺得值得
  function seek(S, id, g) { var s = sh(S, id), m = s ? cap(S, id) : 0, i; for (i = 0; i < m; i++) if (s.on[i] && g.buy.list.indexOf(s.on[i][0]) >= 0 && pays(S, g, s.on[i][0])) return i; return -1; }
  function stand(S, g, it) { return R.near(S, Math.round(Math.max(0, g.x)), Math.round(g.y), R.spots(S, it)); }
  function to(S, g, L) { // 走到最近的那一座
    var at = [Math.round(Math.max(0, g.x)), Math.round(g.y)], b = null, bd = 1e9, bp; L.forEach(function (it) { var p = stand(S, g, it), d; if (!p) return; d = R.dist(S, p[0], p[1])[at[1] * S.W + at[0]]; if (d < bd) { bd = d; b = it; bp = p; } }); if (!b || !X.go(S, g, bp[0], bp[1])) return false; g.buy.at = b.id; return true;
  }
  function next(S, g) { // 下一個要去哪裡
    var b = g.buy, k, alt, L = list(S).filter(function (it) { return seek(S, it.id, g) >= 0; }); if (b.list.length && L.length && to(S, g, L)) { g.st = 'walk'; g.t = 0; return; }
    if (!b.list.length) return void (b.cart.length ? toPay(S, g) : none(S, g)); k = b.list[0]; L = sells(S); var any = list(S).some(function (it) { return S.shop.shelf[it.id].on.some(function (o) { return o && o[0] === k; }); });
    if (any) { b.list.shift(); b.dear++; return; } // 有貨，但是太貴
    alt = L.filter(function (x) { return x !== k && C.goods[x].type === C.goods[k].type && b.list.indexOf(x) < 0 && pays(S, g, x) && list(S).some(function (it) { return S.shop.shelf[it.id].on.some(function (o) { return o && o[0] === x; }); }); });
    if (alt.length && X.rnd(S) < Q.swap) { b.list[0] = X.pick(S, alt, function () { return 1; }); return; } // 改買同類的
    if (S.day.st === 'open' && pays(S, g, k) && to(S, g, list(S).filter(function (it) { return S.shop.shelf[it.id].set.indexOf(k) >= 0; }))) { g.st = 'want'; g.t = 0; b.k = k; X.ev('out', { id: g.id, k: k, at: b.at }); return; }
    gone(S, g);
  }
  function gone(S, g) { g.buy.list.shift(); g.buy.miss++; S.day.s.miss = (S.day.s.miss || 0) + 1; }
  function none(S, g) { if (g.buy.miss) X.leave(S, g, 'angry', C.say.sold[0]); else { g.say = '有點貴，下次再說…'; X.leave(S, g, 'leave', g.say); X.ev('say', g); } }
  function toPay(S, g) { g.st = 'pay'; g.t = 0; g.buy.t = S.now; X.setPat(g, F.guest.payPat); S.payq.push(g.id); }
  function guest(S, g, dt, qi, av) { // 回傳 true＝這一步處理完了；false＝交給原本的流程（結帳、內用、離開）
    var b = g.buy, v = F.guest.speed, it, i, o; if (g.st === 'enter') { if (X.walk(g, v, dt)) g.st = 'pick'; return true; } if (g.st === 'pick') { next(S, g); return true; }
    if (g.st === 'walk') { it = item(S, b.at); if (!it) { g.st = 'pick'; return true; } if (!X.walk(g, v, dt)) return true; X.face(g, it.x, it.y); i = seek(S, b.at, g); if (i < 0) g.st = 'pick'; else { b.slot = i; g.st = 'take'; g.t = 0; } return true; } // 走到才發現被別人拿走了：重新找
    if (g.st === 'take') { if (g.t < Q.take) return true; o = sh(S, b.at); o = o && o.on[b.slot]; if (!o || b.list.indexOf(o[0]) < 0) { g.st = 'pick'; return true; } i = price(S, o[0]); S.shop.shelf[b.at].on[b.slot] = 0; b.cart.push([o[0], i, o[1], b.at, b.slot, o[2]]); b.money -= i; b.list.splice(b.list.indexOf(o[0]), 1); X.ev('grab', { id: g.id, k: o[0], at: b.at, i: b.slot }); g.st = b.list.length ? 'walk' : 'pick'; g.t = 0; return true; }
    if (g.st === 'want') { X.walk(g, v, dt); if (seek(S, b.at, g) >= 0) { g.st = 'walk'; return true; } if (g.t >= Q.wait || S.day.st !== 'open') { gone(S, g); g.st = 'pick'; } return true; }
    if (g.st === 'review' && b.eat && b.dish) { if (g.t < F.guest.review) return true; if (X.takeSeat(S, g)) return true; g.st = 'hold'; g.t = 0; return true; }
    if (g.st === 'hold') { if (X.takeSeat(S, g)) return true; if (g.t >= Q.hold) { b.eat = 0; X.leave(S, g, 'leave', ''); return true; } o = R.entry(S); X.standBy(S, g, o[0], o[1], qi.w++, av); X.walk(g, v, dt); return true; } // 沒有座位：等一下，還是沒有就外帶
    if (g.st === 'seat') { if (!X.walk(g, v, dt)) return true; X.sit(S, g); g.st = 'eat'; g.t = 0; g.ate = 1; g.wait = X.between(S, F.guest.eat); return true; } if (g.st === 'eat') { if (g.t >= g.wait) X.leave(S, g, 'leave', ''); return true; } return false;
  }
  function back(S, g) { // 沒有結帳就離開：放回原來的格子，格子不能放就退回倉庫
    if (!g.buy) return; g.buy.cart.forEach(function (c) { var s = sh(S, c[3]); if (s && !s.on[c[4]] && s.set[c[4]] === c[0]) s.on[c[4]] = [c[0], c[2], c[5]]; else put(S, c[0], 1, c[2]); }); g.buy.cart = [];
  }
  /* 結帳：收入、成本、經驗都只在這裡記一次；同一位客人的流水編號固定，所以不可能收兩次 */
  function checkout(S, g) {
    var b = g.buy, s = S.day.s, V = S.day.ev, v = 0, c = 0, x = 0, r = 0, n = b.cart.length, sat; if (!n) return null; b.cart.forEach(function (o) { var q = C.goods[o[0]]; v += o[1]; c += o[2]; r += o[1] / q.price; x += q.dish ? E.gain(S, o[0]) * Q.exp : q.price * Q.expBuy; });
    v = Math.round(v * (V ? V.inc : 1)); if (!E.post(S, 'shop-' + S.day.no + '-' + g.id, 'sale', v, b.cart.map(function (o) { return o[0]; }).join(' '))) return null;
    s.inc += v; s.ing += c; s.sold++; s.shop = (s.shop || 0) + v; s.pcs = (s.pcs || 0) + n; S.tot.sold++; S.tot.shop = (S.tot.shop || 0) + n; b.cart.forEach(function (o) { if (C.goods[o[0]].dish) C.event.sold(S, o[0]); else C.event.sold(S, ''); if (!b.dish && C.goods[o[0]].dish) b.dish = o[0]; });
    sat = 100 - b.miss * 22 - b.dear * 8 - Math.max(0, r / n - 1) * 40 - Math.min(25, Math.max(0, S.now - b.t - 15) * 0.8); sat = Math.round(Math.max(0, Math.min(100, sat * 0.8 + M.decor(S) * 0.1 + M.clean(S) * 0.1))); b.cart = []; g.sat = sat; return { v: v, n: n, exp: Math.max(1, Math.round(x * (V ? V.exp : 1))) };
  }

  /* ---------- 補貨員：先到取貨點從倉庫拿商品，再走到貨架一件一件放 ---------- */
  function depot(S) { return R.memo(S, 'depot', function () { var e = R.entry(S), L = S.items.filter(function (it) { return it.k === 'pantry'; }), i, p; for (i = 0; i < L.length; i++) { p = R.near(S, e[0], e[1], R.spots(S, L[i])); if (p) return p; } return e; }); } // 有食材層架就在那裡取貨，沒有就在門口
  function rank(S, id) { var i = info(S, id); return i.n ? i.n / i.max : -1; } // 越小越急：先補全空的，再補庫存低的
  function work(S, w, j, t) { // 走到定位之後的動作；回傳 done、did 或空字串（還沒做完）
    var s = sh(S, j.ref), P = F.shop, i, k, c, p; if (!s) return 'done';
    if (!w.step) { if (t < P.load) return ''; w.box = []; lack(S, j.ref).slice(0, P.box + (w.ab || 3)).forEach(function (a) { k = s.set[a]; c = out(S, k); if (c >= 0) w.box.push([k, c]); }); if (!w.box.length) return 'done'; p = R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, item(S, j.ref))); if (!p) return 'done'; w.step = 1; w.st = 'go'; w.tx = null; X.go(S, w, p[0], p[1]); return ''; }
    if (t < P.lay) return ''; w.t = 0; for (i = 0; i < cap(S, j.ref); i++) if (!s.on[i]) for (k = 0; k < w.box.length; k++) if (w.box[k][0] === s.set[i]) { c = w.box.splice(k, 1)[0]; s.on[i] = [c[0], c[1], ++S.seq]; X.ev('fill', { id: j.ref, L: [i], by: w.id }); w.put = 1; return w.box.length ? '' : 'did'; } return w.put ? 'did' : 'done'; // 放不下的由 unbox 退回倉庫
  }
  function unbox(S, w) { if (!w.box) return; w.box.forEach(function (b) { put(S, b[0], 1, b[1]); }); delete w.box; delete w.put; }

  /* ---------- 每一步 ---------- */
  function step(S, dt) {
    var P = S.shop, n; if (!P) return; P.bake.forEach(function (b) { if (!b.ok && (b.t += dt) >= b.sec) { b.t = b.sec; b.ok = 1; X.ev('baked', { eq: b.eq, k: b.dish }); } });
    if (S.day.st !== 'open' || S.hold || P.view || !R.role(S, 'shelf').length || (P.next -= dt) > 0) return; P.next = 5; if (!M.passable(S)) return; n = flow(S); if (!(n > 0)) return; P.next = 60 / n * (0.55 + X.rnd(S) * 0.9); if (S.guests.filter(function (g) { return g.buy; }).length < Math.min(Q.max, 3 + list(S).length * 2)) spawn(S);
  }
  function view(S) { var P = get(S); return { wh: P.wh, goods: {}, shelf: JSON.parse(JSON.stringify(P.shelf)), price: Object.assign({}, P.price), bake: [], kept: {}, next: 1e9, view: 1 }; } // 參觀用：看得到貨架上的商品，但不會有人來買
  function valid(S) { // 讀檔時檢查；沒有貨架的舊存檔直接通過
    var P = S.shop, g = function (k) { return has(C.goods, k); }; if (!P) return true; if (!Q.wh[P.wh] || !P.goods || !P.shelf || !P.price || !Array.isArray(P.bake) || !P.kept) return false;
    return Object.keys(P.goods).every(function (k) { return g(k) && P.goods[k][0] > 0 && P.goods[k][1] >= 0; }) && Object.keys(P.price).every(g) && P.bake.every(function (b) { return g(b.dish) && b.n > 0; }) && Object.keys(P.shelf).every(function (i) { var s = P.shelf[i]; return s && s.lv >= 1 && Array.isArray(s.set) && Array.isArray(s.on) && s.set.every(function (k) { return !k || g(k); }) && s.on.every(function (o) { return !o || g(o[0]); }); });
  }
  C.shop = { fit: fit, get: get, sh: sh, conf: conf, list: list, size: size, cap: cap, room: room, total: total, left: left, have: have, value: value, count: count, stock: stock, bill: bill, whUp: whUp, add: add, busy: busy, drop: drop, set: set, gaps: gaps, lack: lack, fill: fill, off: off, price: price, limit: limit, setPrice: setPrice, upCost: upCost, up: up, info: info, bakeSec: bakeSec, bakeAt: bakeAt, bake: bake, bakeGet: bakeGet, reach: reach, sells: sells, flow: flow, spawn: spawn, guest: guest, back: back, checkout: checkout, depot: depot, rank: rank, work: work, unbox: unbox, step: step, view: view, valid: valid };
})(typeof window !== 'undefined' ? window : globalThis);
