/* 星語魔法學院：通知中心（首頁右上角的鈴鐺）
 * 即時通知、未讀和右上角卡片在 js/notify.js；這裡是鈴鐺、通知中心，以及點通知要打開哪裡。
 * Firebase 沒有連上時退回原本的做法：讀通訊錄、交易所、信箱現有的未讀數字，數字變多就跳小提示。
 * GM 登場、世界廣播仍由 broadcast.js 的上方橫幅負責。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var N = window.ZNotify;
  function live() { return !!(N && N.live()); }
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
      if (!live() || k === 'mkt') note(k); // 即時層連著時由 notify.js 跳卡片
    });
    prev = Object.assign(prev || {}, cur); // 第一次讀到的數字當作起點，不跳提示
    if (queue.length && !busy()) flush();
    paint();
  }
  function note(k) {
    var h = hist(); h.unshift({ k: k, at: Date.now() }); hSave(h);
    if (queue.indexOf(k) < 0) queue.push(k);
  }
  /* 通知中心各分類的未讀數；信件和公告以信箱為準（包含更早以前還沒讀的） */
  function cats() {
    var c = N.counts() || {}, i = window.ZInbox && ZInbox.counts && ZInbox.counts(); if (i) { c.mail = i.mailNew; var nw = N.list('sys').filter(function (x) { return !x.read && !/^nw-/.test(x.id); }).length; c.sys = i.news + i.sys + nw; }
    c.all = ['dm', 'friend', 'game', 'guild', 'mail', 'sys'].reduce(function (s, k) { return s + (+c[k] || 0); }, 0) + (+cur.mkt || 0); return c;
  }
  function total() { return live() ? cats().all : ORDER.reduce(function (s, k) { return s + (+cur[k] || 0); }, 0); }
  function n99(n) { return n > 99 ? '99+' : n; }
  function dots() { // 首頁其他入口的紅點：遊戲邀請、公會通知（通訊錄和信箱由各自的檔案更新）
    var c = live() ? N.counts() || {} : {}, b = document.querySelector('#homeView [data-todo="遊戲挑戰"]'), d = document.getElementById('gameDot');
    if (b && !d) { d = document.createElement('i'); d.id = 'gameDot'; d.className = 'sf-homedot'; b.appendChild(d); } if (d) { d.hidden = !c.game; d.textContent = n99(c.game || 0); }
    if (window.ZGuild && ZGuild.notes) ZGuild.notes(c.guild || 0);
  }

  /* ---------- 首頁鈴鐺 ---------- */
  function paint() {
    var h = document.getElementById('homeView'), cv = h && !h.hidden && h.querySelector('#game-canvas'), b = document.getElementById('znBell');
    if (!cv || !user()) { if (b) b.hidden = true; return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'znBell'; b.className = 'go zn-bell';
      b.style.cssText = 'left:1774px;top:78px;width:56px;height:42px;z-index:70';
      b.innerHTML = BELL + '<i class="zn-dot" hidden></i>';
      b.addEventListener('click', function (e) { e.stopPropagation(); if (panel && !panel.hidden) closePanel(); else openPanel(); });
      cv.appendChild(b);
    }
    b.hidden = false;
    dots(); var n = total(), d = b.querySelector('.zn-dot');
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
        if (t.dataset.act === 'close') return closePanel(); if (t.dataset.act && act(t.dataset.act, t)) return;
        if (t.dataset.act === 'clear') { hSave([]); return paintPanel(); }
        var k = t.dataset.k; if (k && KINDS[k]) { closePanel(); KINDS[k][3](); }
      });
      document.addEventListener('click', function (e) { if (panel && !panel.hidden && e.composedPath().indexOf(panel) < 0) closePanel(); }); // 不能用 panel.contains：按鈕按下後清單會重畫，舊按鈕已經不在面板裡，會被當成點到外面而關掉
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && !panel.hidden) closePanel(); });
      window.addEventListener('resize', place);
    }
    tab = 'all'; old = null; panel.hidden = false; document.documentElement.classList.add('zn-open'); paintPanel(); place(); // zn-open：清單就在眼前，右上角卡片先藏起來，不要擋住關閉鈕
    try { localStorage.setItem(hKey() + '_seen', String(Date.now())); } catch (e) { }
  }
  function closePanel() { if (panel) panel.hidden = true; document.documentElement.classList.remove('zn-open'); }
  function place() {
    var b = document.getElementById('znBell'); if (!panel || panel.hidden || !b) return;
    var r = b.getBoundingClientRect();
    var H = window.innerHeight, h = panel.offsetHeight, w = panel.offsetWidth, top = Math.round(r.bottom + 8); // 鈴鐺下面放不下就往上移，手機也不會超出畫面
    panel.style.maxHeight = Math.min(620, H - 16) + 'px'; h = panel.offsetHeight; panel.style.top = Math.max(8, Math.min(top, H - h - 8)) + 'px';
    panel.style.right = Math.max(8, Math.min(Math.round(window.innerWidth - r.right), window.innerWidth - w - 8)) + 'px';
  }
  function ago(t) { var s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? '剛剛' : s < 3600 ? Math.floor(s / 60) + ' 分鐘前' : s < 86400 ? Math.floor(s / 3600) + ' 小時前' : Math.floor(s / 86400) + ' 天前'; }
  var tab = 'all', old = null, html = ''; // old：從 Firestore 讀到的歷史通知
  var TABS = [['all', '全部'], ['dm', '私人訊息'], ['friend', '好友'], ['game', '遊戲邀請'], ['guild', '公會'], ['mail', '信箱'], ['sys', '系統']];
  function rowHtml(x, h) {
    var g = x.t === 'game', can = g && !x.read && !h && !x.gone;
    return '<div class="zn-row' + (x.read || h ? '' : ' new') + '">' + N.face(x) + '<button type="button" class="zn-main" data-act="open" data-id="' + esc(x.id) + '"><b>' + esc(x.n || N.TYPE[x.t][1]) + '<small>' + N.TYPE[x.t][1] + '・' + ago(x.at) + '</small></b><span>' + esc(x.x) + (g && (x.gone || h) ? '（已過期）' : '') + '</span></button><span class="zn-side">' + (x.u ? '<i class="zn-n">' + n99(x.u) + '</i>' : '') +
      (can ? '<button type="button" class="zn-mk zf-go" data-act="yes" data-id="' + esc(x.id) + '">接受</button><button type="button" class="zn-mk" data-act="no" data-id="' + esc(x.id) + '">拒絕</button>' : !x.read && !h ? '<button type="button" class="zn-mk" data-act="read" data-id="' + esc(x.id) + '">已讀</button>' : '') + '</span></div>';
  }
  function paintLive() {
    var c = cats(), L = N.list(tab === 'all' ? '' : tab), p = N.prefs(), box = panel.querySelector('.zn-set'), openSet = box && !box.hidden;
    var h = '<div class="zn-head"><b>🔔 通知中心</b><button type="button" class="zn-x" data-act="close" aria-label="關閉">×</button></div><nav class="zn-tabs" aria-label="通知分類">' + TABS.map(function (t) { return '<button type="button" data-act="tab" data-t="' + t[0] + '" aria-pressed="' + (tab === t[0]) + '">' + t[1] + (c[t[0]] ? '<i>' + n99(c[t[0]]) + '</i>' : '') + '</button>'; }).join('') + '</nav>' +
      '<div class="zn-list">' + (old ? (old.err ? '<p class="zn-empty">' + esc(old.err) + '</p>' : old.L.filter(function (x) { return N.TYPE[x.t] && !(N.hidden && N.hidden(x)) && (tab === 'all' || x.t === tab); }).map(function (x) { return rowHtml(x, 1); }).join('') || '<p class="zn-empty">' + (old.busy ? '讀取中…' : '沒有更早的通知') + '</p>') : L.map(function (x) { return rowHtml(x); }).join('') || '<p class="zn-empty">目前沒有通知</p>') +
      (!old && cur.mkt && tab === 'all' ? '<button type="button" class="zn-it on" data-k="mkt"><span class="zn-ic">🏪</span><span class="zn-tx"><b>交易信箱</b><small>' + cur.mkt + ' 件可以領取</small></span></button>' : '') + '</div>' +
      '<div class="zn-bar">' + (old ? '<button type="button" class="zn-mk" data-act="now">← 回到最近通知</button>' + (old.more ? '<button type="button" class="zn-mk" data-act="hist">更早的通知</button>' : '') : '<button type="button" class="zn-mk zf-go" data-act="all">全部標記已讀</button><button type="button" class="zn-mk" data-act="hist">歷史通知</button>') + '<button type="button" class="zn-mk" data-act="set" aria-expanded="' + !!openSet + '">⚙ 設定</button></div>' +
      '<div class="zn-set"' + (openSet ? '' : ' hidden') + '><label><input type="checkbox" data-pf="dnd"' + (p.dnd ? ' checked' : '') + '> 勿擾模式</label><p>開啟後不跳出通知、不播放提示音，紅點和紀錄照常保留。進行測驗時會自動不打擾。</p><b>提示音</b><br>' + TABS.slice(1).map(function (t) { return '<label><input type="checkbox" data-pf="' + t[0] + '"' + (p.snd[t[0]] ? ' checked' : '') + '> ' + t[1] + '</label>'; }).join('') + '<p>音量使用「星辰守護戰」的全站音效設定。</p></div>';
    if (h === html && panel.querySelector('.zn-list')) return; html = h; var ls = panel.querySelector('.zn-list'), y = ls ? ls.scrollTop : 0; panel.classList.add('zn2'); panel.innerHTML = h; panel.querySelector('.zn-list').scrollTop = y; place();
  }
  function find(id) { return (old ? old.L : N.list()).filter(function (x) { return x.id === id && !(N.hidden && N.hidden(x)); })[0]; }
  function act(a, t) { // 回傳 true＝處理完了
    if (!live()) return false; var x = t.dataset.id && find(t.dataset.id);
    if (a === 'tab') tab = t.dataset.t; else if (a === 'now') old = null; else if (a === 'read') N.read(t.dataset.id);
    else if (a === 'all') { if (tab === 'all' || tab === 'dm' || tab === 'friend' || tab === 'game' || tab === 'guild' || tab === 'mail' || tab === 'sys') N.readAll(tab === 'all' ? '' : tab); if (window.ZInbox && ZInbox.seenAll) { if (tab === 'all' || tab === 'mail') ZInbox.seenAll('mail'); if (tab === 'all' || tab === 'sys') ZInbox.seenAll('sys'); } }
    else if (a === 'set') { var b = panel.querySelector('.zn-set'); b.hidden = !b.hidden; html = ''; t.setAttribute('aria-expanded', !b.hidden); return true; }
    else if (a === 'open' && x) { closePanel(); if (/^dm-/.test(x.id)) x = Object.assign({}, x, { t: 'dm' }); if (x.t === 'game' && old) return true; N.open(x); return true; }
    else if (a === 'yes' && x) { closePanel(); N.answer(x, true); return true; } else if (a === 'no' && x) N.answer(x, false);
    else if (a === 'hist') { var from = old && old.L.length ? old.L[old.L.length - 1].at : 0, prev = old; old = { L: prev ? prev.L : [], busy: 1 }; N.history(from).then(function (L) { if (!old) return; old = { L: (prev ? prev.L : []).concat(L), more: L.length === 30 }; html = ''; paintPanel(); }, function (e) { old = { L: [], err: e.message }; html = ''; paintPanel(); }); }
    else return false;
    html = ''; paintPanel(); return true;
  }
  function paintPanel() {
    if (live()) return paintLive(); panel.classList.remove('zn2');
    var h = hist(), seen = +(localStorage.getItem(hKey() + '_seen') || 0);
    var rowsHtml = ORDER.map(function (k) {
      var n = +cur[k] || 0, x = KINDS[k];
      return '<button type="button" class="zn-it' + (n ? ' on' : '') + '" data-k="' + k + '"><span class="zn-ic">' + x[0] + '</span><span class="zn-tx"><b>' + x[1] + '</b><small>' + (n ? n + ' 則未讀' : '沒有新的') + '</small></span>' + (n ? '<i class="zn-n">' + (n > 99 ? '99+' : n) + '</i>' : '') + '</button>';
    }).join('') +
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

  /* ---------- 點通知：直接打開對應的聊天室、信件、公告、公會或邀請 ---------- */
  function lift() { // 從學習、遊戲畫面打開時要蓋在最上面；關掉後還原
    ['sfOv', 'mbOv', 'gdOv'].forEach(function (id) { var e = document.getElementById(id) || (id === 'gdOv' && document.querySelector('.gd-ov')); if (!e || !shown(e)) return; e.style.zIndex = 9600; var t = setInterval(function () { if (!shown(e)) { clearInterval(t); e.style.zIndex = ''; } }, 400); });
  }
  function go(x) {
    if (x.t === 'dm') { if (window.ZSocial) ZSocial.chat(x.s); } else if (x.t === 'friend') { if (window.ZSocial) ZSocial.open(x.k === 'acc' ? 'friends' : 'req'); }
    else if (x.t === 'mail') { if (window.ZInbox) ZInbox.open('mail', x.ref); } else if (x.t === 'sys') { if (window.ZInbox) ZInbox.open('news', x.ref); }
    else if (x.t === 'guild') { if (window.ZGuild) ZGuild.open(x.k === 'notice' ? 'notice' : x.k === 'join' ? 'management' : ''); } else if (x.t === 'game') openPanel();
    setTimeout(lift, 30);
  }
  function join(x) { // 接受遊戲邀請：打開線上多人，由雲端重新檢查邀請和房間
    if (!window.ZPark || !ZPark.accept) return toastMsg('遊樂園還在載入，請再按一次'); if (window.ZMulti && ZMulti.playing && ZMulti.playing()) return toastMsg('對局還沒結束，結束後再接受邀請'); N.read(x.id); ZPark.accept({ room: x.room, inv: x.inv });
  }
  function toastMsg(t) { if (A().toast) A().toast(t); }
  if (N) {
    N.hook('open', go); N.hook('join', join); N.hook('ingame', function () { return !!(window.ZMulti && ZMulti.isOpen && ZMulti.isOpen()); });
    N.hook('guild', function () { if (window.ZGuild && ZGuild.refresh) { clearTimeout(gT); gT = setTimeout(function () { ZGuild.refresh(); }, 1500 + Math.random() * 6000); } }); // 全公會同時收到公告：錯開時間再向雲端更新
    N.on(function () { tick(); if (panel && !panel.hidden) paintPanel(); });
    N.hook('ready', function () { var g = N.pending().split(':'), v = g.slice(1).join(':'); if (!g[0]) return; setTimeout(function () { if (g[0] === 'game') { var x = N.list('game').filter(function (y) { return y.id === v && !y.read; })[0]; return x ? join(x) : toastMsg('這個邀請已經過期或回覆過了'); } go({ t: g[0], s: v, ref: v, k: v }); }, 600); }); // 從咖啡館、星語大陸點通知回來
    document.addEventListener('change', function (e) { var k = e.target.dataset && e.target.dataset.pf; if (k && panel && panel.contains(e.target)) { N.setPref(k, e.target.checked); if (k !== 'dnd' && e.target.checked) N.sound({ id: 'try-' + Date.now(), t: k }); } });
  }
  var gT = 0;
  setInterval(tick, 3000);
  setTimeout(tick, 800);
  window.ZNotice = { open: openPanel, close: closePanel, tick: tick, selfFriend: function () { self.n++; self.at = Date.now(); }, counts: function () { return Object.assign({}, cur); }, history: hist };
})();
