/* ===== 星辰守護戰：星願商店（商品、任務、碎片回收頁） =====
   從 cardgame.js 拆出來的程式，要在 js/cardgame.js 之前載入；由 cardgame.js 把共用工具（K）交進來後才開始執行。
   K.名稱：會變動的共用變數，每次都讀最新的值。改了內容要把 index.html、gm.html 和 cardgame.js 裡的 ?v= 一起加 1。 */
window.CG_SHOP = function (K) {
'use strict';
var ITEMS = K.ITEMS, S = K.S, $ = K.$, render = K.render, today = K.today, weekNo = K.weekNo, W = K.W, itemCnt = K.itemCnt, itemFace = K.itemFace, esc = K.esc, fmt = K.fmt, ITEM_CATS = K.ITEM_CATS, head = K.head, open = K.open,
  ITEM_MAX = K.ITEM_MAX, modal = K.modal, cloudOn = K.cloudOn, cloudTx = K.cloudTx, addItem = K.addItem, save = K.save, A = K.A, CARDS = K.CARDS, avatarOf = K.avatarOf, cardDef = K.cardDef, newInst = K.newInst, load = K.load, cfNeed = K.cfNeed, cfCnt = K.cfCnt,
  addCard = K.addCard, exMat = K.exMat, faceOf = K.faceOf, exCnt = K.exCnt, STAR_TOP = K.STAR_TOP, CGD = K.CGD, ELEMENTS = K.ELEMENTS;
/*@body*/
/* ---------- 星願商店（首頁導覽列「星願商店」）：魔法商店櫃台 ---------- */
/* 商品清單在 wishshop-items.js（或 Google 試算表 GAS），這裡只負責顯示與購買；購買紀錄存 S.inv.wish */
var WS_LINES = [
  ['Welcome back, little star!', '歡迎回來，小星星！'], ['What would you like today?', '今天想要什麼呢？'],
  ['Learning makes you shine!', '學習會讓你閃閃發光！'], ['Good things are waiting for you.', '好東西正在等你喔。'],
  ['Every word you learn is a star.', '每學會一個單字，就是一顆星星。'], ['Take a look at my shelves!', '來看看我的貨架吧！']
];
var WS_TAB_LINE = {
  '星光市集': ['Hurry! These deals are only for today.', '快點！這些特價只有今天喔。'],
  '星鑽寶庫': ['Shiny diamonds for shiny treasures!', '閃亮的星鑽，換閃亮的寶物！'],
  '學習兌換所': ['Study hard, and I will give you diamonds!', '認真學習，我就送你星鑽！']
};
var WS_TOPS = [['星光市集', '🏺'], ['星鑽寶庫', '💎'], ['學習兌換所', '📚']];
var WS_TOP_MAP = { '特價': '星光市集', '道具': '星光市集', '星願券': '星光市集', '星鑽': '星鑽寶庫', '學習': '學習兌換所', '學習兌換': '學習兌換所' };
var WS_CACHE = 'zodiac_wishshop_cache';
var wsTab = '', wsChip = '全部', wsLine = 0, wsRemote = null, wsSync = '', wsShown = [];
function wsCfg() { return window.WISH_SHOP || { items: [], goals: [] }; }
function dayNo() { var n = new Date(); return Math.floor((n.getTime() - n.getTimezoneOffset() * 6e4) / 864e5); }
function wsHash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function wsCur(c) { return /gem|鑽/i.test(String(c || '')) ? 'gem' : 'coin'; }
function wsLimit(l) { l = String(l || '').trim(); return /day|天|日/i.test(l) ? 'day' : /week|週|周/i.test(l) ? 'week' : /once|一次|永久/i.test(l) ? 'once' : ''; }
function wsKey(x) {
  x = String(x || '').trim(); if (!x) return '';
  if (/^(tix|星願券)$/i.test(x)) return 'tix';
  if (ITEMS[x]) return x;
  return Object.keys(ITEMS).find(function (k) { return ITEMS[k].zh === x; }) || '';
}
function wsDate(s, end) {
  if (!s) return null; var d = new Date(typeof s === 'string' ? s.replace(/\//g, '-').trim() : s);
  if (isNaN(d)) return null; if (end) d.setHours(23, 59, 59, 999); else d.setHours(0, 0, 0, 0); return d;
}
/* 把清單（檔案或試算表）整理成商品：不認得的道具、價格不對、已下架、不在販售期間的都略過 */
function wsProducts() {
  var raw = wsRemote || wsCfg().items || [], now = new Date(), out = [];
  raw.forEach(function (r) {
    if (!r) return;
    var k = wsKey(r.item), n = Math.max(1, parseInt(r.n, 10) || 1), price = parseInt(r.price, 10), tab = String(r.tab || '').trim();
    if (!k || !(price > 0) || !tab) { if (r.item) console.warn('[星願商店] 略過商品：', r); return; }
    if (r.on === false || /^(false|否|no|n|0|下架)$/i.test(String(r.on == null ? '' : r.on).trim())) return;
    var st = wsDate(r.start), en = wsDate(r.end, true);
    if ((st && now < st) || (en && now > en)) return;
    var cur = wsCur(r.cur), lim = wsLimit(r.limit);
    out.push({ id: String(r.id || [tab, k, n, price, cur].join('|')), tab: tab, k: k, raw: String(r.item).trim(), n: n, price: price, cur: cur,
      was: parseInt(r.was, 10) || 0, limit: lim, max: lim ? Math.max(1, parseInt(r.max, 10) || 1) : 0, tag: String(r.tag || '').trim(), end: en });
  });
  return out;
}
/* 商品分到大分頁：星鑽計價→星鑽寶庫，其餘→星光市集；分類 chips 用道具類別自動產生 */
function wsTopOf(p) { return p.cur === 'gem' ? '星鑽寶庫' : '星光市集'; }
function wsCatOf(p) { return p.k === 'tix' ? '星願券' : (ITEMS[p.k] ? ITEMS[p.k].cat : '特殊道具'); }
function wsDeals(top) {
  var all = wsProducts().filter(function (p) { return p.tab === '特價' && wsTopOf(p) === top; }), dc = wsCfg().dealCount || 3, d = dayNo();
  if (all.length > dc) all = all.map(function (p) { return { p: p, h: wsHash(p.id + '#' + d) }; }).sort(function (a, b) { return a.h - b.h; }).slice(0, dc).map(function (o) { return o.p; });
  return all;
}
/* 雲端清單（GAS）：先用上次存下來的清單，背景更新；讀不到就用 wishshop-items.js */
function wsUrl() { return wsCfg().url || (window.ZODIAC_CLOUD && window.ZODIAC_CLOUD.url) || ''; } // 商品網址：wishshop-items.js 沒填就用 cloud-config.js
function wsLoadCache() {
  wsRemote = null;
  if (!wsUrl()) { // 本機預覽：老師管理室存的商品
    try { var d = JSON.parse(localStorage.getItem('zodiac_cloud_preview') || 'null'); if (d && Array.isArray(d.items) && d.items.length) wsRemote = d.items; } catch (e) { }
    return;
  }
  try { var c = JSON.parse(localStorage.getItem(WS_CACHE) || 'null'); if (c && c.url === wsUrl() && Array.isArray(c.items)) wsRemote = c.items; } catch (e) { }
}
function wsFetch() {
  var url = wsUrl(); if (!url || !window.fetch) return;
  wsSync = 'load';
  var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
  fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), ctl ? { signal: ctl.signal } : {})
    .then(function (r) { return r.json(); })
    .then(function (j) {
      var items = Array.isArray(j) ? j : j && j.items;
      if (!Array.isArray(items) || !items.length) throw new Error('清單是空的');
      wsRemote = items; wsSync = 'ok';
      try { localStorage.setItem(WS_CACHE, JSON.stringify({ url: url, at: Date.now(), items: items })); } catch (e) { }
    })
    .catch(function (e) { console.warn('[星願商店] 雲端清單讀取失敗，改用本機清單', e); wsSync = 'fail'; })
    .then(function () { clearTimeout(to); if (S.page === 'wish' && $('cgRoot') && $('cgRoot').classList.contains('open')) render(); });
}
function wsState() {
  var s = S.inv.wish || (S.inv.wish = {});
  s.buy = s.buy || {}; s.claim = s.claim || {};
  delete s.deal; delete s.tix; delete s.day; delete s.week; // 舊版欄位
  return s;
}
function wsPer(l) { return l === 'day' ? today() : l === 'week' ? 'w' + weekNo() : 'once'; }
function wsLeft(p) { if (!p.limit) return Infinity; var b = wsState().buy[p.id], used = b && b.p === wsPer(p.limit) ? b.c : 0; return Math.max(0, p.max - used); }
function wsOwn(k) { return k === 'tix' ? W().wishTicket : itemCnt(k); }
function wsBal(cur) { var w = W(); return cur === 'gem' ? w.starGem : w.starCoin; }
function wsCurIc(cur) { return cur === 'gem' ? 'assets/cg/icon-diamond.png' : 'assets/cg/icon-coin.png'; }
function wsCurName(cur) { return cur === 'gem' ? '星鑽' : '金幣'; }
function wsInfo(k) {
  if (k === 'tix') return { zh: '星願券', en: 'Wish Ticket', rar: 'SR', img: 'assets/cg/icon-ticket.png', desc: '召喚時使用，每張可以抽 1 次', sen: 'Make a wish and meet a new friend!' };
  var it = ITEMS[k]; return { zh: it.zh, en: it.en, rar: it.rar, img: itemFace(k), desc: it.desc, sen: it.sen };
}
function wsLimTxt(p) { return p.limit === 'day' ? '每日限購' : p.limit === 'week' ? '每週限購' : '限購'; }
function wsQ(s) { return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;'); }
function wsGoals() { return wsCfg().goals || []; }
function wsGoal(g, prof, s) {
  var i = s.claim[g.key] || 0, steps = g.steps || [], have = prof[g.key] || 0;
  if (i >= steps.length) return { i: i, done: true, have: have, need: steps.length ? steps[steps.length - 1][0] : 0 };
  return { i: i, need: steps[i][0], gem: steps[i][1], have: have, can: have >= steps[i][0] };
}
function wsClaimable() { var s = wsState(), p = K.WQ.profile(); return wsGoals().some(function (g) { return wsGoal(g, p, s).can; }); }
function wsClaimAllInfo() {
  var s = wsState(), p = K.WQ.profile(), n = 0, gem = 0;
  wsGoals().forEach(function (g) {
    var i = s.claim[g.key] || 0, steps = g.steps || [], have = p[g.key] || 0;
    while (i < steps.length && have >= steps[i][0]) { n++; gem += steps[i][1]; i++; }
  });
  return { n: n, gem: gem };
}
/* 成就圖示：GM 可在商品檔 goals 裡加 img 欄位指定，否則依 key 用內建圖示 */
var WS_GOAL_IC = { stars: 'assets/cg/learn-ic-star.png', ok: 'assets/cg/learn-ic-book.png', best: 'assets/cg/learn-ic-fire.png', cleared: 'assets/cg/ico-castle.png' };
function wsGoalIc(g) { return g.img ? '<img src="' + esc(g.img) + '" alt="">' : WS_GOAL_IC[g.key] ? '<img src="' + WS_GOAL_IC[g.key] + '" alt="">' : '<span>' + g.icon + '</span>'; }

/* ---------- 雲端購買：按下去就能繼續逛，雲端確認後才放進道具 ----------
 * 送出前先記在這台裝置（zcg_ 開頭，不跟存檔上傳）。斷線或關掉網頁，下次用同一個編號問雲端結果（buyCheck 只查詢，不會扣款）；
 * 發道具前一定先拿掉這筆紀錄，拿不到就代表別的分頁發過了，不會重複發。 */
var wsLive = {}, wsTimer = 0, wsTry = 0, wsPaint = null, WS_TAB_ID = (function () { try { var t = sessionStorage.getItem('zcg_buytab'); if (!t) sessionStorage.setItem('zcg_buytab', t = Math.random().toString(36).slice(2)); return t; } catch (e) { return Math.random().toString(36).slice(2); } })();
function wsPends(u) { try { var L = JSON.parse(localStorage.getItem('zcg_buypend_' + u) || '[]'); return Array.isArray(L) ? L : []; } catch (e) { return []; } }
function wsPendPut(u, L) { try { if (L.length) localStorage.setItem('zcg_buypend_' + u, JSON.stringify(L)); else localStorage.removeItem('zcg_buypend_' + u); return true; } catch (e) { return false; } }
function wsTake(u, id) { var L = wsPends(u), N = L.filter(function (x) { return x.id !== id; }); return N.length < L.length && wsPendPut(u, N); }
function wsWait(k) { return cloudOn() && wsPends(A.user()).some(function (x) { return x.k === k; }); }
function wsShow() { if (S.page === 'wish' && $('cgRoot') && $('cgRoot').classList.contains('open')) render(); if (wsPaint) wsPaint(); }
function wsLater() { clearTimeout(wsTimer); wsTimer = setTimeout(CG.wsResume, ++wsTry > 6 ? 60000 : 20000); }
function wsDone(u, r, j) { // 雲端說買到了
  if (A.user() !== u) { delete wsLive[r.id]; return; } // 換了帳號：留著，下次登入這個帳號再發
  if (CG._pulling) { setTimeout(function () { wsDone(u, r, j); }, 400); return; } // 召喚結果還在確認，這時候存檔會被還原：等一下
  if (!S.inv || S.user !== u) load();
  delete wsLive[r.id]; if (!wsTake(u, r.id)) return;
  if (!j.tix) addItem(r.k, j.got);
  if (r.lim && j.left != null && r.per === wsPer(r.lim)) wsState().buy[r.pid] = { p: r.per, c: Math.max(0, r.max - j.left) };
  save(); A.toast('🛍️ 購買成功：' + r.zh + ' ×' + j.got); wsShow();
}
function wsSend(u, r, data) {
  wsLive[r.id] = 1; wsTry = 0;
  cloudTx('buy', data).then(function (j) { wsDone(u, r, j); }, function (e) {
    delete wsLive[r.id]; if (A.user() !== u) return; var t = String(e && e.message || '');
    if (e && !e.net && (e.changed || /不足|限購|買過|買到上限|購買數量/.test(t))) { wsTake(u, r.id); A.toast('⚠️ ' + t + '（沒有扣款）'); if (e.changed) wsFetch(); wsShow(); return; }
    A.toast('⚠️ 「' + r.zh + '」還沒收到雲端確認，會自動查詢結果，不會重複扣款' + (/過期/.test(t) ? '。' + t : '')); wsShow(); wsLater(); // 不確定有沒有扣款：留著查
  });
}
CG.wsResume = function () { // 查還沒確認的購買
  var u = A.user(); if (!cloudOn() || !u || (A.signReady && !A.signReady())) return;
  wsPends(u).forEach(function (r) {
    if (wsLive[r.id]) return; if (r.tab !== WS_TAB_ID && Date.now() - r.at < 90000) return wsLater(); // 可能是另一個分頁正在買
    wsLive[r.id] = 1;
    cloudTx('buyCheck', { txid: r.id }).then(function (j) {
      if (j.found) return wsDone(u, r, j);
      delete wsLive[r.id]; if (Date.now() - r.at < 120000) return wsLater(); // 可能還在路上
      if (A.user() === u && wsTake(u, r.id)) { A.toast('上次購買「' + r.zh + '」沒有成功，沒有扣款'); wsShow(); }
    }, function (e) { delete wsLive[r.id]; if (A.user() === u && !/過期|未知的動作/.test(String(e && e.message))) wsLater(); });
  });
};

function wsSlot(p, i) {
  var wait = wsWait(p.k), it = wsInfo(p.k), left = wsLeft(p), sold = left <= 0, poor = wsBal(p.cur) < p.price;
  return '<button class="wsx-slot r-' + it.rar + (sold ? ' sold' : '') + '" onclick="CG.wsView(' + i + ')">' +
    (p.was > p.price ? '<span class="wsx-off">-' + Math.round((1 - p.price / p.was) * 100) + '%</span>' : '') +
    (p.tag ? '<span class="wsx-tag">' + esc(p.tag) + '</span>' : '') +
    '<span class="wsx-pic"><img src="' + it.img + '" alt="">' + (p.n > 1 ? '<em>×' + p.n + '</em>' : '') + '</span>' +
    '<b class="wsx-nm">' + esc(it.zh) + '</b>' +
    '<span class="wsx-price' + (poor && !sold ? ' poor' : '') + '"><img src="' + wsCurIc(p.cur) + '" alt="">' + fmt(p.price) + '</span>' +
    (p.limit ? '<small class="wsx-lim">' + wsLimTxt(p) + ' ' + Math.min(left, p.max) + '/' + p.max + '</small>' : '') +
    (sold ? '<span class="wsx-stamp">售完</span>' : '') +
    '<span class="wsx-buy' + (sold || poor || wait ? ' off' : '') + '">' + (wait ? '確認中…' : sold ? '已售完' : poor ? wsCurName(p.cur) + '不足' : '購買') + '</span></button>';
}
function wsGrid(list, off) {
  if (!list.length) return '<div class="wsx-empty">目前無上架商品</div>';
  return '<div class="wsx-grid">' + list.map(function (p, j) { return wsSlot(p, off + j); }).join('') + '</div>';
}
function wsLearn() {
  var p = K.WQ.profile(), s = wsState(), all = wsClaimAllInfo();
  var headRow = '<div class="wsx-cap"><b>📚 學習兌換所</b><small>完成學習目標，領取星鑽獎勵</small>' +
    (all.n ? '<span class="wsx-avN">✦ ' + all.n + ' 項可領取</span><button class="wsx-claimall" onclick="CG.wsClaimAll()"><img src="assets/cg/icon-diamond.png" alt="">全部領取 ' + fmt(all.gem) + '</button>' : '') + '</div>';
  return headRow + '<div class="wsx-goals">' + wsGoals().map(function (g) {
    var r = wsGoal(g, p, s), n = (g.steps || []).length, pct = r.done ? 100 : Math.min(100, Math.floor(r.have / r.need * 100));
    var stars = '';
    for (var i = 0; i < n; i++) stars += '<i class="' + (i < r.i ? 'on' : '') + '">★</i>';
    return '<div class="wsx-goal' + (r.can ? ' can' : '') + (r.done ? ' done' : '') + '"><span class="gi">' + wsGoalIc(g) + '</span>' +
      '<div class="gt"><b>' + esc(g.name) + (r.done ? '' : '　｜　達到 ' + fmt(r.need)) + '</b>' +
      '<div class="gbar"><i style="width:' + pct + '%"></i><span>' + fmt(Math.min(r.have, r.need)) + ' / ' + fmt(r.need) + '</span></div>' +
      '<div class="gst"><span class="stg">階段 ' + Math.min(r.i + 1, n) + ' / ' + n + '</span><span class="stars">' + stars + '</span></div></div>' +
      (r.done ? '<span class="wsx-got">✔ 已全部領取</span>'
        : r.can ? '<button class="wsx-claim" onclick="CG.wsClaim(\'' + wsQ(g.key) + '\')"><img src="assets/cg/icon-diamond.png" alt="">領取 ' + fmt(r.gem) + '</button>'
          : '<button class="wsx-claim" disabled><img src="assets/cg/icon-diamond.png" alt="">' + fmt(r.gem) + '<small>未達成</small></button>') +
      '</div>';
  }).join('') + '</div>';
}
function pgWish() {
  wsState();
  if (!WS_TOPS.some(function (t) { return t[0] === wsTab; })) wsTab = '星光市集';
  var L = WS_TAB_LINE[wsTab] && wsLine % 2 ? WS_TAB_LINE[wsTab] : WS_LINES[wsLine % WS_LINES.length];
  var dot = wsClaimable();
  var tabHtml = WS_TOPS.map(function (t) {
    return '<button class="wsx-tab' + (wsTab === t[0] ? ' on' : '') + '" onclick="CG.wsTab(\'' + wsQ(t[0]) + '\')"><span>' + t[1] + '</span>' + t[0] +
      (t[0] === '學習兌換所' && dot ? '<i class="wsx-dot"></i>' : '') + '</button>';
  }).join('');
  var body;
  if (wsTab === '學習兌換所') {
    wsShown = [];
    body = wsLearn();
  } else {
    var deals = wsDeals(wsTab), rest = wsProducts().filter(function (p) { return p.tab !== '特價' && wsTopOf(p) === wsTab; });
    var cats = ['全部'];
    ITEM_CATS.concat(['星願券']).forEach(function (c) { if (rest.some(function (p) { return wsCatOf(p) === c; })) cats.push(c); });
    rest.forEach(function (p) { var c = wsCatOf(p); if (cats.indexOf(c) < 0) cats.push(c); });
    if (cats.indexOf(wsChip) < 0) wsChip = '全部';
    var list = rest.filter(function (p) { return wsChip === '全部' || wsCatOf(p) === wsChip; });
    wsShown = deals.concat(list);
    var chips = cats.length > 1 ? '<span class="wsx-chips">' + cats.map(function (c) {
      return '<button class="wsx-chip' + (wsChip === c ? ' on' : '') + '" onclick="CG.wsChip(\'' + wsQ(c) + '\')">' + esc(c) + '</button>';
    }).join('') + '</span>' : '';
    body = (deals.length ? '<div class="wsx-sec"><div class="wsx-sec-h"><b>🌙 今日特價</b><small>每日 00:00 更新</small></div>' + wsGrid(deals, 0) + '</div>' : '') +
      '<div class="wsx-sec"><div class="wsx-sec-h"><b>⭐ 商品一覽</b>' + chips + '</div>' + wsGrid(list, deals.length) + '</div>';
  }
  var sync = wsSync === 'load' ? '<span class="wsx-sync">☁️ 更新商品中…</span>' : wsSync === 'fail' ? '<span class="wsx-sync bad">☁️ 雲端讀取失敗，顯示本機商品</span>' : '';
  return head('星願商店', 'close') + '<div class="cg-body wsx-body"><div class="wsx">' +
    '<aside class="wsx-keeper">' +
      '<button class="wsx-bub" title="點一下聽英文" onclick="CG.speak(\'' + wsQ(L[0]) + '\')"><span class="en">' + esc(L[0]) + ' <i>🔊</i></span><small>' + esc(L[1]) + '</small></button>' +
      '<img class="wsx-cat" src="assets/npc-lumi.png" alt="星願貓 Lumi" onclick="CG.wsPet()">' +
      '<div class="wsx-counter"><b>✦ 星願貓 Lumi ✦</b></div></aside>' + // 金幣／星鑽／券上方頂欄已有，這裡不重複顯示
    '<section class="wsx-store"><div class="wsx-tabs">' + tabHtml + sync + '</div>' +
      '<div class="wsx-cabinet">' + body + '</div></section>' +
  '</div></div>';
}
CG.wish = function (tab) {
  wsLoadCache(); wsFetch(); setTimeout(CG.wsResume, 0);
  wsTab = WS_TOP_MAP[tab] || tab || ''; wsChip = '全部'; wsLine = Math.floor(Math.random() * WS_LINES.length) * 2;
  open('wish');
};
CG.wsTab = function (t) { wsTab = t; wsChip = '全部'; wsLine++; render(); };
CG.wsChip = function (c) { wsChip = c; render(); };
CG.wsPet = function () { wsLine += 2; render(); var c = document.querySelector('.wsx-cat'); if (c) { c.classList.remove('hop'); void c.offsetWidth; c.classList.add('hop'); } };
CG.wsView = function (i) {
  var p = wsShown[i]; if (!p) return;
  var it = wsInfo(p.k), q = 1;
  function maxQ() {
    var cap = p.k === 'tix' ? 999 : Math.floor((ITEM_MAX - wsOwn(p.k)) / p.n);
    return Math.max(0, Math.min(99, Math.floor(wsBal(p.cur) / p.price), wsLeft(p), cap));
  }
  var m = modal('<div class="wsx-dt r-' + it.rar + '"><button class="wsx-x" aria-label="關閉">✕</button>' +
    '<div class="wsx-dt-pic"><img src="' + it.img + '" alt=""></div>' +
    '<div class="wsx-dt-tx"><span class="rar">' + it.rar + '</span><h3>' + esc(it.zh) + (p.n > 1 ? ' ×' + p.n : '') + '</h3><em>' + esc(it.en) + '</em>' +
      '<p>' + esc(it.desc) + '</p>' +
      '<button class="wsx-say"><i>🔊</i>' + esc(it.sen) + '</button>' +
      (p.limit ? '<small class="wsx-dt-lim">' + wsLimTxt(p) + '：剩下 ' + Math.min(wsLeft(p), p.max) + ' / ' + p.max + ' 次</small>' : '') +
      (p.end ? '<small class="wsx-dt-lim">販售到 ' + (p.end.getMonth() + 1) + '/' + p.end.getDate() + '</small>' : '') +
    '</div>' +
    '<div class="wsx-dt-buy"><div class="qty"><button data-q="-1">−</button><b class="q">1</b><button data-q="1">＋</button><button data-q="max" class="mx">最多</button></div>' +
      '<div class="sum">合計 <span><img src="' + wsCurIc(p.cur) + '" alt=""><b class="tot"></b></span><small class="bal"></small></div>' +
      '<div class="own"></div>' +
      '<button class="wsx-go"></button></div></div>');
  m.classList.add('wsx-modal');
  var $q = function (s) { return m.querySelector(s); };
  function paint() {
    var mx = maxQ(); if (q > mx) q = Math.max(1, mx);
    $q('.q').textContent = q; $q('.tot').textContent = fmt(p.price * q);
    $q('.bal').textContent = '持有 ' + fmt(wsBal(p.cur)) + ' ' + wsCurName(p.cur);
    $q('.own').textContent = '購買後持有：' + fmt(wsOwn(p.k)) + ' → ' + fmt(wsOwn(p.k) + p.n * q);
    var why = wsWait(p.k) ? '上一筆確認中…' : wsLeft(p) <= 0 ? (p.limit === 'once' ? '已購買' : p.limit === 'day' ? '今日已售完' : '本週已售完') : wsBal(p.cur) < p.price ? wsCurName(p.cur) + '不足' : mx <= 0 ? '持有已達上限' : '';
    var go = $q('.wsx-go'); go.disabled = !!why; go.textContent = why || '購買';
    m.querySelectorAll('.qty button').forEach(function (b) { b.disabled = mx <= 1; });
  }
  m.querySelectorAll('.qty button').forEach(function (b) {
    b.addEventListener('click', function () { var mx = maxQ(), v = b.dataset.q; q = v === 'max' ? Math.max(1, mx) : Math.min(Math.max(1, mx), Math.max(1, q + (+v))); paint(); });
  });
  $q('.wsx-say').addEventListener('click', function () { CG.speak(it.sen); });
  $q('.wsx-x').addEventListener('click', function () { m.remove(); });
  $q('.wsx-go').addEventListener('click', function () {
    var mx = maxQ(); if (q > mx || q < 1) return paint();
    var total = p.price * q, got = p.n * q;
    if (cloudOn()) { // 雲端模式：雲端重新確認價格、上架、限購和餘額後才扣款
      if (wsWait(p.k)) return paint();
      var u = A.user(), r = { id: 'ws' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10), k: p.k, pid: p.id, lim: p.limit || '', per: p.limit ? wsPer(p.limit) : '', max: p.max || 0, zh: it.zh, at: Date.now(), tab: WS_TAB_ID };
      if (!wsPendPut(u, wsPends(u).concat(r))) return A.toast('⚠️ 這台裝置的儲存空間不足，暫時不能購買（沒有扣款）');
      m.remove(); A.toast('🛒 已送出：' + it.zh + ' ×' + got + '，雲端確認後會通知你，可以繼續逛');
      wsSend(u, r, { tab: p.tab, item: p.raw, n: p.n, price: p.price, cur: p.cur, qty: q, txid: r.id }); render(); return;
    }
    A.wallet.add(p.cur === 'gem' ? 'starGem' : 'starCoin', -total);
    if (p.k === 'tix') A.wallet.add('wishTicket', got); else addItem(p.k, got);
    if (p.limit) { var s = wsState(), b = s.buy[p.id], per = wsPer(p.limit); s.buy[p.id] = { p: per, c: (b && b.p === per ? b.c : 0) + q }; }
    save(); m.remove(); A.toast('🛍️ 購買成功：' + it.zh + ' ×' + got); render();
  });
  wsPaint = function () { if (m.isConnected) paint(); else wsPaint = null; };
  paint();
};
CG.wsClaim = function (key) {
  var g = wsGoals().find(function (x) { return x.key === key; }), s = wsState();
  if (!g) return; var r = wsGoal(g, K.WQ.profile(), s);
  if (!r.can) return A.toast('還沒達成目標喔，繼續加油！');
  s.claim[key] = r.i + 1; A.wallet.add('starGem', r.gem); save();
  A.toast('🎉 達成「' + g.name + ' ' + fmt(r.need) + '」，獲得星鑽 ×' + r.gem); render();
};
CG.wsClaimAll = function () {
  var s = wsState(), p = K.WQ.profile(), got = 0, cnt = 0;
  wsGoals().forEach(function (g) {
    var r = wsGoal(g, p, s);
    while (r.can) { s.claim[g.key] = r.i + 1; got += r.gem; cnt++; r = wsGoal(g, p, s); }
  });
  if (!cnt) return;
  A.wallet.add('starGem', got); save();
  A.toast('🎉 領取 ' + cnt + ' 項獎勵，獲得星鑽 ×' + fmt(got)); render();
};

/* 給首頁信箱／老師管理室用：道具清單、圖示、發放道具 */
CG.itemList = function () { return Object.keys(ITEMS).map(function (k) { return { k: k, zh: ITEMS[k].zh, cat: ITEMS[k].cat, mat: ITEMS[k].mat || '' }; }).sort(function (a, b) { return ITEM_CATS.indexOf(a.cat) - ITEM_CATS.indexOf(b.cat); }); };
CG.cardList = function () { return CARDS.map(function (d) { return { id: d.id, zh: d.zh, rar: d.rar, el: d.el, img: avatarOf(d) }; }); };
CG.invalidate = function () { S.inv = null; S.user = ''; }; // 換帳號或資料被外部改過：下次用到時重新讀
CG.newCard = function (cid) { return cardDef(cid) ? newInst(cid) : null; };
CG.itemIcon = function (k) { return ITEMS[k] ? itemFace(k) : ''; };
CG.grantItem = function (k, n) { if (!ITEMS[k]) return false; if (!S.inv || S.user !== A.user()) load(); addItem(k, n); save(); return true; };
CG.grantFrag = function (cid, n) { // 信件送的角色卡片碎片（公會商店）：集滿自動合成角色卡
  var d = CARDS.filter(function (x) { return x.id === +cid; })[0]; if (!d) return false; if (!S.inv || S.user !== A.user()) load();
  var cf = S.inv.cfrag = S.inv.cfrag || {}, need = cfNeed(d); cf[d.id] = cfCnt(d.id) + Math.max(1, Math.min(100, Math.round(+n || 1)));
  while (cf[d.id] >= need) { cf[d.id] -= need; addCard(d.id, true); } if (!cf[d.id]) delete cf[d.id]; save(); return true;
};
CG.grantCard = function (cid, n) { cid = +cid; if (!CARDS.some(function (d) { return d.id === cid; })) return false; if (!S.inv || S.user !== A.user()) load(); for (var i = 0; i < Math.max(1, Math.min(20, Math.round(+n || 1))); i++) addCard(cid, true); save(); return true; }; // GM 郵件送的卡牌（重複的會變成升星分身或碎片）
/* 星辰交易所（market.js）用：可交易物品的名稱、圖示、數量；雲端改過背包後用 mktAdjust 同步 */
var MKT_KEYS = ['exp_s', 'exp_m', 'exp_l', 'enh', 'star_s', 'star_l', 'evo', 'evo_l', 'mat_fire', 'mat_water', 'mat_wood', 'mat_light', 'mat_dark'];
function mktReady() { if (!S.inv || S.user !== A.user()) load(); }
CG.mktItem = function (key) {
  key = String(key);
  if (/^ex:\d+$/.test(key)) { var d = cardDef(+key.slice(3)); if (!d) return null; var m = exMat(d); return { key: key, zh: m.zh, en: m.en, rar: m.boss ? 'SSR' : 'SR', cat: '角色專屬素材', img: m.ic || faceOf(d), face: !m.ic, desc: m.tip }; }
  if (/^dup:\d+$/.test(key)) { var c = cardDef(+key.slice(4)); if (!c || c.off) return null; return { key: key, zh: c.zh + '（重複卡）', en: c.en, rar: c.rar, cat: '重複卡', img: avatarOf(c), face: true, el: c.el, desc: '升星用的分身。還沒有這個角色的話，買到時會變成角色卡（Lv.1）。' }; }
  var it = ITEMS[key]; if (!it || MKT_KEYS.indexOf(key) < 0) return null;
  return { key: key, zh: it.zh, en: it.en, rar: it.rar, cat: it.cat, img: itemFace(key), desc: it.desc };
};
CG.mktOwned = function () {
  mktReady(); var out = [];
  MKT_KEYS.forEach(function (k) { var n = itemCnt(k); if (n > 0) out.push({ key: k, n: n }); });
  Object.keys(S.inv.ex || {}).forEach(function (id) { if (exCnt(id) > 0 && cardDef(+id)) out.push({ key: 'ex:' + id, n: exCnt(id) }); });
  Object.keys(S.inv.dup || {}).forEach(function (id) { var d = cardDef(+id); if (S.inv.dup[id] > 0 && d && !d.off) out.push({ key: 'dup:' + id, n: Math.min(ITEM_MAX, S.inv.dup[id]) }); });
  return out;
};
CG.mktAll = function () { // 可以求購的全部物品
  var out = MKT_KEYS.slice();
  CARDS.forEach(function (d) { if (d.off) return; out.push('dup:' + d.id); if (exMat(d)) out.push('ex:' + d.id); });
  return out;
};
CG.mktCard = function (key) { // 重複卡：玩家有沒有這個角色、幾星（滿星就用不到重複卡）
  mktReady(); var cid = +String(key).replace(/^dup:/, ''), c = S.cards.find(function (x) { return x.cid === cid; });
  return { own: !!c, star: c ? c.star || 0 : 0, full: !!c && (c.star || 0) >= STAR_TOP, dup: (S.inv.dup || {})[cid] || 0 };
};
CG.mktCount = function (key) { mktReady(); key = String(key); return /^ex:/.test(key) ? exCnt(key.slice(3)) : /^dup:/.test(key) ? Math.min(ITEM_MAX, (S.inv.dup || {})[key.slice(4)] || 0) : itemCnt(key); };
CG.mktAdjust = function (key, delta) { // 雲端交易所已經改好雲端存檔：這裡把同樣的增減套到遊戲裡
  mktReady(); key = String(key); var v = function (n) { return Math.max(0, Math.min(ITEM_MAX, n + delta)); };
  if (/^ex:\d+$/.test(key)) { var id = key.slice(3); S.inv.ex = S.inv.ex || {}; S.inv.ex[id] = v(exCnt(id)); }
  else if (/^dup:\d+$/.test(key)) {
    var cid = +key.slice(4), dp = S.inv.dup = S.inv.dup || {}; dp[cid] = v(dp[cid] || 0);
    if (delta > 0 && dp[cid] > 0 && cardDef(cid) && !S.cards.some(function (c) { return c.cid === cid; })) { S.cards.push(newInst(cid)); dp[cid]--; A.toast('🎉 獲得新角色：' + cardDef(cid).zh + '！'); }
  }
  else if (ITEMS[key] && ITEMS[key].mat) S.inv.mats[ITEMS[key].mat] = v(itemCnt(key));
  else { S.items = S.items || {}; S.items[key] = v(itemCnt(key)); }
  save();
};
CG.mktSave = function () { if (S.inv && S.user === A.user()) save(); };

var RECYCLE_REWARDS = CGD.RECYCLE_REWARDS;
function rcOwn(cid) { return Math.min(ITEM_MAX, Math.max(0, Math.floor(+(S.inv.dup || {})[cid] || 0))); }
/* 批量估價：pick = { cid: 張數 }；kind = 'mat'（同屬性進化素材）或 'coin'（金幣） */
function recycleQuote(pick, kind) {
  if (kind !== 'coin' && kind !== 'mat') return { error: '請選擇素材或金幣' };
  var items = {}, coin = 0, n = 0, kinds = 0, names = [];
  for (var cid in pick) {
    var d = cardDef(+cid), q = Number(pick[cid]), rw = d && RECYCLE_REWARDS[d.rar], own = rcOwn(+cid);
    if (!q) continue;
    if (!d || d.off || !rw || !ELEMENTS[d.el]) return { error: '有卡片目前無法分解' };
    if (!Number.isInteger(q) || q < 1 || q > own) return { error: d.zh + ' 的數量要在 1～' + own + ' 之間' };
    n += q; kinds++; names.push(d.zh + '×' + q);
    if (kind === 'coin') coin += q * rw.coin; else items['mat_' + d.el] = (items['mat_' + d.el] || 0) + q * rw.mat;
  }
  if (!n) return { error: '', n: 0 };
  var over = Object.keys(items).filter(function (k) { return itemCnt(k) + items[k] > ITEM_MAX; });
  if (over.length) return { error: over.map(function (k) { return ITEMS[k].zh; }).join('、') + ' 放不下（上限 ' + ITEM_MAX + ' 個），請減少數量或改換金幣' };
  var txt = kind === 'coin' ? '金幣 ×' + fmt(coin) : Object.keys(items).map(function (k) { return ITEMS[k].zh + ' ×' + fmt(items[k]); }).join('、');
  return { n: n, kinds: kinds, kind: kind, items: items, coin: coin, txt: txt, names: names, pick: pick };
}
CG.recycleOpen = function () {
  mktReady();
  var RK = { N: 0, R: 1, SR: 2, SSR: 3 };
  var owned = CARDS.filter(function (d) { return !d.off && RECYCLE_REWARDS[d.rar] && ELEMENTS[d.el] && rcOwn(d.id) > 0; }).sort(function (x, y) { return RK[x.rar] - RK[y.rar] || x.id - y.id; });
  var m = modal('<div class="recycle-panel"><h3>♻ 分解重複卡</h3><p>只消耗升星用的重複卡，保留角色本體、等級及隊伍。可以一次勾選多種重複卡批量分解，分解後無法復原。</p>' +
    (owned.length ? '<div class="rc-bar"><div class="rc-quick"><span>批量選取</span><button type="button" data-q="all">全選</button><button type="button" data-q="0">N 卡</button><button type="button" data-q="1">R 以下</button><button type="button" data-q="2">SR 以下</button><button type="button" data-q="none" class="clr">清除</button></div>' +
      '<div class="rc-kind" role="radiogroup" aria-label="換取"><button type="button" data-k="mat" class="on">同屬性進化素材</button><button type="button" data-k="coin">金幣</button></div></div>' +
      '<ul class="rc-list">' + owned.map(function (d) { var rw = RECYCLE_REWARDS[d.rar], own = rcOwn(d.id); return '<li data-cid="' + d.id + '" class="r-' + d.rar + '"><button type="button" class="rc-ck" aria-label="選取 ' + esc(d.zh) + '"></button><img src="' + esc(avatarOf(d)) + '" alt=""><div class="rc-nm"><b>' + esc(d.zh) + '</b><small>' + d.rar + '・持有 ' + own + ' 張・每張 ' + rw.mat + ' 個' + esc(ITEMS['mat_' + d.el].zh) + '／' + fmt(rw.coin) + ' 金幣</small></div><label class="rc-q">數量<input type="number" min="1" max="' + own + '" step="1" value="' + own + '" aria-label="' + esc(d.zh) + ' 分解數量"></label></li>'; }).join('') + '</ul>' +
      '<p class="rc-preview" role="status" aria-live="polite"></p><p class="rc-error" role="alert"></p><div class="dm-acts"><button type="button" class="dm-cancel rc-close">取消</button><button type="button" class="dm-go rc-submit"><b>確認分解</b><small></small></button></div>'
      : '<p class="rc-empty">目前沒有可分解的重複卡。再次獲得已擁有的角色後，可在這裡分解多餘分身。</p><div class="dm-acts"><button type="button" class="dm-cancel rc-close">關閉</button></div>') + '</div>');
  m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', '分解重複卡');
  m.querySelector('.rc-close').onclick = function () { m.remove(); };
  if (!owned.length) return;
  var user = A.user(), kind = 'mat', sel = {}, go = m.querySelector('.rc-submit'), error = m.querySelector('.rc-error'), pv = m.querySelector('.rc-preview'), done = false;
  var rows = [].slice.call(m.querySelectorAll('.rc-list li'));
  function pick() { var p = {}; rows.forEach(function (li) { var c = li.dataset.cid; if (sel[c]) p[c] = Number(li.querySelector('input').value); }); return p; }
  function paint() {
    var q = recycleQuote(pick(), kind);
    rows.forEach(function (li) { li.classList.toggle('on', !!sel[li.dataset.cid]); });
    pv.textContent = q.n ? '分解 ' + q.kinds + ' 種、共 ' + q.n + ' 張重複卡 → 獲得 ' + q.txt : '';
    error.textContent = q.error || ''; go.disabled = done || !q.n || !!q.error;
    go.querySelector('small').textContent = q.error ? '⚠ 請調整數量' : q.n ? '已選 ' + q.kinds + ' 種・' + q.n + ' 張' : '尚未選擇重複卡';
  }
  rows.forEach(function (li) {
    var c = li.dataset.cid, inp = li.querySelector('input');
    li.onclick = function (e) { if (e.target.closest('.rc-q')) return; if (sel[c]) delete sel[c]; else sel[c] = 1; paint(); };
    inp.oninput = function () { sel[c] = 1; paint(); };
  });
  m.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () {
    var q = b.dataset.q; if (q === 'none') { sel = {}; return paint(); }
    var grp = owned.filter(function (d) { return q === 'all' || RK[d.rar] <= +q; }), allOn = grp.length && grp.every(function (d) { return sel[d.id]; });
    grp.forEach(function (d) { if (allOn) delete sel[d.id]; else sel[d.id] = 1; });
    paint();
  }; });
  m.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind = b.dataset.k; m.querySelectorAll('[data-k]').forEach(function (x) { x.classList.toggle('on', x === b); }); paint(); }; });
  go.onclick = function () {
    if (done || go.disabled) return;
    if (A.user() !== user) { m.remove(); return A.toast('帳號已變更，請重新開啟分解視窗'); }
    var q = recycleQuote(pick(), kind); if (q.error || !q.n) return paint();
    if (!window.confirm('確定分解 ' + q.kinds + ' 種、共 ' + q.n + ' 張重複卡？\n' + q.names.join('、') + '\n\n獲得：' + q.txt + '\n角色本體會保留，分解後無法復原。')) return;
    q = recycleQuote(pick(), kind); if (q.error || !q.n) return paint();
    done = true; go.disabled = true;
    Object.keys(q.pick).forEach(function (cid) { if (q.pick[cid]) S.inv.dup[cid] = rcOwn(+cid) - q.pick[cid]; });
    if (q.kind === 'mat') Object.keys(q.items).forEach(function (k) { addItem(k, q.items[k]); });
    else A.wallet.add('starCoin', q.coin, '重複卡分解');
    save(); m.remove(); render();
    A.toast('♻ 分解完成：獲得 ' + q.txt);
    if (A.cloud && A.cloud.on && A.cloud.upload) A.cloud.upload();
  };
  paint();
};
/*@end*/
return pgWish;
};
