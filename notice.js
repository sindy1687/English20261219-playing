/* 星語魔法學院：通知中心（首頁右上角的鈴鐺）
 * 不另外建資料：讀星語通訊錄（好友邀請、密語）、交易所（交易信箱）、信箱（信件、公告、系統頻道）現有的未讀數字。
 * 數字變多時在畫面角落跳出小提示；正在答題或戰鬥時先排隊，結束後再顯示。GM 登場、世界廣播仍由 broadcast.js 的上方橫幅負責。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function user() { return (A().user && A().user()) || ''; }
  function shown(el) { return !!(el && el.getClientRects().length); }
  function busy() { return !!document.querySelector('.wq-study') || shown(document.getElementById('cgTeam')); } // 單字冒險答題、星辰守護戰
  var BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c-3.6 0-6 2.7-6 6.2v3.6L4.2 15.6c-.4.7.1 1.4.9 1.4h13.8c.8 0 1.3-.7.9-1.4L18 12.3V8.7c0-3.5-2.4-6.2-6-6.2z" fill="#ffe08a" stroke="#8a5a00" stroke-width="1.2"/><path d="M9.2 18.6a2.8 2.8 0 0 0 5.6 0z" fill="#e8a93a"/></svg>';
  // 種類：圖示、名稱、跳出的提示、點了打開哪裡
  var KINDS = {
    req: ['👥', '好友邀請', '有玩家向你發送好友邀請', function () { if (window.ZSocial) ZSocial.open('req'); }],
    f: ['🤝', '新朋友', '對方接受了你的好友邀請', function () { if (window.ZOnline) ZOnline.open('friends'); }],
    dm: ['💌', '星語密語', '收到一則新的密語', function () { if (window.ZSocial) ZSocial.open('friends'); }],
    mkt: ['🏪', '交易信箱', '交易所有物品或星光幣可以領取（商品售出、好友交易）', function () { if (window.ZMarket) ZMarket.open(); }],
    mail: ['✉️', '系統郵件', '收到新的信件或獎勵', function () { if (window.ZInbox) ZInbox.open('mail'); }],
    news: ['📢', '公告', '有新的公告', function () { if (window.ZInbox) ZInbox.open('news'); }],
    sys: ['🔔', '系統通知', '有新的系統通知', function () { if (window.ZInbox) ZInbox.open('sys'); }]
  };
  var ORDER = ['req', 'dm', 'mkt', 'mail', 'news', 'sys'];
  var cur = {}, prev = null, who = '', queue = [], panel = null, self = { n: 0, at: 0 }; // 自己剛按了接受／加好友的次數（這幾位好友不算「對方接受」）
  function hKey() { return 'zodiac_ntc_' + user(); }
  function hist() { try { return JSON.parse(localStorage.getItem(hKey()) || '[]') || []; } catch (e) { return []; } }
  function hSave(h) { try { localStorage.setItem(hKey(), JSON.stringify(h.slice(0, 30))); } catch (e) { } }

  function read() { // 目前每一種的未讀數字（還沒讀到的來源回傳 undefined）
    var o = {}, s = window.ZSocial && ZSocial.counts && ZSocial.counts(), m = window.ZMarket && ZMarket.count ? ZMarket.count() : null, i = window.ZInbox && ZInbox.counts && ZInbox.counts();
    if (s) { o.req = s.req; o.dm = s.dm; if (s.f != null) o.f = s.f; }
    if (m != null) o.mkt = +m || 0;
    if (i) { o.mail = i.mail; o.news = i.news; o.sys = i.sys; }
    return o;
  }
  function tick() {
    var u = user();
    if (u !== who) { who = u; prev = null; queue = []; closePanel(); }
    if (!u) return paint();
    cur = read();
    if (prev) Object.keys(cur).forEach(function (k) {
      if (prev[k] == null || !(cur[k] > prev[k])) return;
      if (k === 'f') { var d = cur.f - prev.f; if (Date.now() - self.at > 120000) self.n = 0; var mine = Math.min(d, self.n); self.n -= mine; if (d - mine <= 0) return; } // 自己按「接受」多出來的好友不算
      note(k);
    });
    prev = Object.assign(prev || {}, cur); // 第一次讀到的數字當作起點，不跳提示
    if (queue.length && !busy()) flush();
    paint();
  }
  function note(k) {
    var h = hist(); h.unshift({ k: k, at: Date.now() }); hSave(h);
    if (queue.indexOf(k) < 0) queue.push(k);
  }
  function total() { return ORDER.reduce(function (s, k) { return s + (+cur[k] || 0); }, 0); }

  /* ---------- 首頁鈴鐺 ---------- */
  function paint() {
    var h = document.getElementById('homeView'), cv = h && !h.hidden && h.querySelector('#game-canvas'), b = document.getElementById('znBell');
    if (!cv || !user()) { if (b) b.hidden = true; return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'znBell'; b.className = 'go zn-bell';
      b.style.cssText = 'left:1806px;top:76px;width:56px;height:46px;z-index:70';
      b.innerHTML = BELL + '<i class="zn-dot" hidden></i>';
      b.addEventListener('click', function (e) { e.stopPropagation(); if (panel && !panel.hidden) closePanel(); else openPanel(); });
      cv.appendChild(b);
    }
    b.hidden = false;
    var n = total(), d = b.querySelector('.zn-dot');
    d.hidden = !n; d.textContent = n > 99 ? '99+' : n;
    b.setAttribute('aria-label', n ? '通知中心，' + n + ' 則未讀' : '通知中心'); b.title = '通知中心';
    if (panel && !panel.hidden) paintPanel();
  }

  /* ---------- 通知面板 ---------- */
  function openPanel() {
    if (!panel) {
      panel = document.createElement('div'); panel.className = 'zn-panel'; panel.id = 'znPanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '通知中心'); panel.hidden = true;
      document.body.appendChild(panel);
      panel.addEventListener('click', function (e) {
        var t = e.target.closest('[data-k], [data-act]'); if (!t) return;
        if (t.dataset.act === 'close') return closePanel();
        if (t.dataset.act === 'clear') { hSave([]); return paintPanel(); }
        var k = t.dataset.k; if (k && KINDS[k]) { closePanel(); KINDS[k][3](); }
      });
      document.addEventListener('click', function (e) { if (panel && !panel.hidden && !panel.contains(e.target)) closePanel(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && !panel.hidden) closePanel(); });
      window.addEventListener('resize', place);
    }
    panel.hidden = false; paintPanel(); place();
    try { localStorage.setItem(hKey() + '_seen', String(Date.now())); } catch (e) { }
  }
  function closePanel() { if (panel) panel.hidden = true; }
  function place() {
    var b = document.getElementById('znBell'); if (!panel || panel.hidden || !b) return;
    var r = b.getBoundingClientRect();
    panel.style.top = Math.round(r.bottom + 8) + 'px';
    panel.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
  }
  function ago(t) { var s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? '剛剛' : s < 3600 ? Math.floor(s / 60) + ' 分鐘前' : s < 86400 ? Math.floor(s / 3600) + ' 小時前' : Math.floor(s / 86400) + ' 天前'; }
  function paintPanel() {
    var h = hist(), seen = +(localStorage.getItem(hKey() + '_seen') || 0);
    var rowsHtml = ORDER.map(function (k) {
      var n = +cur[k] || 0, x = KINDS[k];
      return '<button type="button" class="zn-it' + (n ? ' on' : '') + '" data-k="' + k + '"><span class="zn-ic">' + x[0] + '</span><span class="zn-tx"><b>' + x[1] + '</b><small>' + (n ? n + ' 則未讀' : '沒有新的') + '</small></span>' + (n ? '<i class="zn-n">' + (n > 99 ? '99+' : n) + '</i>' : '') + '</button>';
    }).join('') +
      '<div class="zn-it off" aria-disabled="true"><span class="zn-ic">🛡</span><span class="zn-tx"><b>公會通知</b><small>公會系統開放後顯示</small></span></div>' +
      '<div class="zn-it off" aria-disabled="true"><span class="zn-ic">📚</span><span class="zn-tx"><b>學習任務</b><small>老師發布的學習任務（之後提供）</small></span></div>';
    panel.innerHTML = '<div class="zn-head"><b>🔔 通知中心</b><button type="button" class="zn-x" data-act="close" aria-label="關閉">×</button></div>' +
      '<div class="zn-grid">' + rowsHtml + '</div>' +
      '<div class="zn-sub"><b>最近通知</b>' + (h.length ? '<button type="button" class="zn-clear" data-act="clear">清除</button>' : '') + '</div>' +
      '<div class="zn-hist">' + (h.length ? h.map(function (x) { var k = KINDS[x.k]; if (!k) return ''; return '<button type="button" class="zn-h' + (x.at > seen ? ' new' : '') + '" data-k="' + x.k + '"><span>' + k[0] + '</span><span class="zn-ht">' + esc(k[2]) + '</span><small>' + ago(x.at) + '</small></button>'; }).join('') : '<p class="zn-empty">目前沒有新的通知</p>') + '</div>';
  }

  /* ---------- 角落小提示（不擋住題目） ---------- */
  function flush() {
    var box = document.getElementById('znToasts');
    if (!box) { box = document.createElement('div'); box.id = 'znToasts'; box.className = 'zn-toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    queue.splice(0, 3).forEach(function (k, i) {
      var x = KINDS[k]; if (!x) return;
      var t = document.createElement('button'); t.type = 'button'; t.className = 'zn-toast'; t.innerHTML = '<span>' + x[0] + '</span><span>' + esc(x[2]) + '</span>';
      t.onclick = function () { t.remove(); x[3](); };
      setTimeout(function () { box.appendChild(t); setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 400); }, 4500); }, i * 350);
    });
    queue = [];
  }

  setInterval(tick, 3000);
  setTimeout(tick, 800);
  window.ZNotice = { open: openPanel, close: closePanel, tick: tick, selfFriend: function () { self.n++; self.at = Date.now(); }, counts: function () { return Object.assign({}, cur); }, history: hist };
})();
