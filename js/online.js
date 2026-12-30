/* 星語魔法學院：全服即時在線人數
 * 每個分頁有自己的 sessionId，每 15 秒送一次心跳到雲端（pres）；雲端 60 秒沒收到就算離線。
 * 同一個帳號開好幾個分頁或裝置只算一個人；關閉網頁或登出時馬上通知雲端。
 * 人數、名單都是雲端算好的真實數字（沒有連上雲端時不顯示假的數字）。
 * 首頁「最新活動」下面：在線人數＋註冊玩家；點一下打開「在線冒險者」視窗（全部在線／我的好友／同班玩家）。 */
(function () {
  'use strict';
  var BEAT = 15000, IDLE = 300000, LIST_POLL = 15000;
  var STS = { on: ['在線', '#3ddc84'], study: ['英文學習中', '#4aa8ff'], battle: ['冒險中', '#ff5a5a'], shop: ['商店購物中', '#b36bff'], guild: ['公會活動中', '#f2c14e'], away: ['暫時離開', '#ff9d3c'], off: ['離線', '#9a94ad'] };
  var A = function () { return window.ASTRA || {}; };
  function url() { return (window.ZODIAC_CLOUD && window.ZODIAC_CLOUD.url) || ''; }
  function sess() { try { var s = JSON.parse(localStorage.getItem('zodiac_session') || 'null'); return s && s.token ? s : null; } catch (e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return (+n || 0).toLocaleString('en-US'); }
  function toast(m) { if (A().toast) A().toast(m); }
  var SID = (function () { // 每個分頁一個（重新整理也一樣；複製分頁會換新的）
    var k = 'zodiac_tabsid', s = ''; try { s = sessionStorage.getItem(k) || ''; } catch (e) { }
    if (!s) { s = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem(k, s); } catch (e) { } }
    return s;
  })();

  /* ---------- 狀態偵測 ---------- */
  var lastAct = Date.now();
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, function () { lastAct = Date.now(); }, { passive: true, capture: true }); });
  function shown(el) { return !!(el && el.getClientRects().length); }
  function cgOpen() { var r = document.getElementById('cgRoot'); return r && r.classList.contains('open') ? r : null; }
  function status() {
    if (document.hidden || Date.now() - lastAct > IDLE) return 'away'; // 掛機不算學習時間
    if (document.querySelector('.wq-study, #zrOv:not([hidden]) .zr-c.sess')) return 'study'; // 單字冒險答題、閱讀探索的閱讀流程
    if (shown(document.getElementById('cgTeam'))) return 'battle';
    var mk = document.getElementById('mkOv'), r = cgOpen();
    if ((mk && !mk.hidden) || (r && r.querySelector('.wsx-tab, .sh-buy, .sh-bal'))) return 'shop';
    return 'on';
  }
  function pubPref() { var u = A().user && A().user(); return localStorage.getItem('zodiac_onpub_' + u) !== '0'; }

  /* ---------- 心跳 ---------- */
  var data = null, beatT = 0, lastBeat = 0, inflight = false, offSent = false;
  function body(extra) { var s = sess(); return s ? Object.assign({ action: 'pres', username: s.username, token: s.token, sid: SID, ct: Date.now() }, extra || {}) : null; }
  function beat() {
    clearTimeout(beatT); beatT = setTimeout(beat, BEAT);
    var b = body({ st: status(), pub: pubPref() }); if (!url() || !b || inflight) { paint(); return; }
    inflight = true; offSent = false; lastBeat = Date.now();
    fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(b) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.success) { data = { on: j.on, reg: j.reg, gms: j.gms || [], at: Date.now() }; var c = A().cloud; if (j.wAt && c && c.walletAt && c.sync && +j.wAt > c.walletAt()) c.sync(); /* GM 發的貨幣、別台裝置的變動：馬上同步 */ } else if (j && /登入已過期/.test(j.message || '')) data = null; paint(); })
      .catch(function () { paint(); })
      .then(function () { inflight = false; });
  }
  function bye(e) { // 關閉網頁、登出：馬上告訴雲端這個分頁離開了（關網頁用 sendBeacon，登出用 fetch）
    var b = body({ off: 1 }); if (!url() || !b || offSent) return; offSent = true;
    var s = JSON.stringify(b);
    if (e && e.type === 'pagehide') try { if (navigator.sendBeacon && navigator.sendBeacon(url(), new Blob([s], { type: 'text/plain;charset=utf-8' }))) return; } catch (x) { }
    try { fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: s, keepalive: true }).catch(function () { }); } catch (x) { }
  }
  window.addEventListener('pagehide', bye);
  window.addEventListener('pageshow', function (e) { if (e.persisted) { offSent = false; beat(); } }); // 按「上一頁」回來（頁面從快取還原）
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { offSent = false; if (Date.now() - lastBeat > 5000) beat(); } }); // 切到別的視窗：下一次心跳會回報「暫時離開」
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#logoutBtn')) { bye(); data = null; closeList(); setTimeout(paint, 50); } }, true);
  var lastSt = '';
  setInterval(function () { var s = status(); if (s !== lastSt) { var was = lastSt; lastSt = s; if (was && Date.now() - lastBeat > 3000) beat(); } }, 2000); // 狀態改變時早一點回報

  /* ---------- 首頁右上角 ---------- */
  var ICON_PPL = '<svg class="zo-ppl" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.4"/><path d="M2.5 19.5c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6z"/><circle cx="16.5" cy="9" r="2.8" opacity=".75"/><path d="M15.2 13.6c3.6-.4 6.6 1.8 6.6 5.9h-4.6c0-2.4-.7-4.4-2-5.9z" opacity=".75"/></svg>';
  var CROWN = '<svg class="zo-crown" viewBox="0 0 24 18" aria-hidden="true"><path d="M2 15 1 4l6 5 5-8 5 8 6-5-1 11z" fill="#ffd56a" stroke="#8a5a00" stroke-width="1.2"/><rect x="2" y="15" width="20" height="2.4" rx="1" fill="#e8a93a"/></svg>';
  function gmTxt(s) { return { event: '活動主持中', teach: '教學中', maint: '維護中' }[s] || '在線'; }
  function home() { var h = document.getElementById('homeView'); return h && !h.hidden ? h : null; }
  function staffNow() { return !!(A().isTeacher && A().isTeacher()); }
  function paint() {
    var h = home(), cv = h && h.querySelector('#game-canvas'), box = document.getElementById('zoBox'), gm = document.getElementById('zoGm');
    document.body.classList.toggle('zo-on', !!(url() && cv));
    if (!cv || !url()) { if (box) box.hidden = true; if (gm) gm.hidden = true; return; }
    if (!box) {
      box = document.createElement('button'); box.type = 'button'; box.id = 'zoBox'; box.className = 'go zo-box'; box.title = '查看在線冒險者';
      box.style.cssText = 'left:1600px;top:1002px;width:270px;height:44px;z-index:70';
      box.addEventListener('click', openList); cv.appendChild(box);
      gm = document.createElement('div'); gm.id = 'zoGm'; gm.className = 'go zo-gm'; gm.style.cssText = 'left:1600px;top:948px;width:270px;height:36px;z-index:70'; cv.appendChild(gm);
    }
    box.hidden = false;
    if (!data && !inflight && Date.now() - lastBeat > 4000 && sess()) setTimeout(beat, 0); // 剛登入：馬上讀一次
    if (!data) { box.innerHTML = '<span class="zo-dot wait"></span><b class="zo-n">連線中…</b>'; box.setAttribute('aria-label', '在線人數讀取中'); }
    else {
      box.innerHTML = '<span class="zo-dot"></span><span class="zo-l">目前在線</span><b class="zo-n">' + fmt(data.on) + '</b><span class="zo-l">人</span><i class="zo-sep"></i>' + ICON_PPL + '<span class="zo-l">註冊</span><b class="zo-r">' + fmt(data.reg) + '</b>';
      box.setAttribute('aria-label', '目前在線 ' + data.on + ' 人，註冊玩家 ' + data.reg + ' 人，點一下查看名單');
    }
    var gms = (data && data.gms) || [];
    gm.hidden = !gms.length;
    gm.innerHTML = gms.slice(0, 1).map(function (g) { return '<span title="' + esc(g.title || '星辰管理者') + '・' + esc(g.name) + ' ' + gmTxt(g.st) + '"><img class="zo-crownimg" src="assets/cg/online-crown.png" alt=""><b>GM・' + esc(g.name) + '</b><small>' + gmTxt(g.st) + '</small>' + (gms.length > 1 ? '<em>+' + (gms.length - 1) + '</em>' : '') + '</span>'; }).join('');
  }
  setInterval(paint, 3000);

  /* ---------- 在線冒險者視窗：全部在線／我的好友／同班玩家 ---------- */
  var ov = null, listT = 0, L = null, V = { tab: 'all', q: '', sort: 'st', onlyOn: false };
  var TABS = [['all', '全部在線'], ['friends', '我的好友'], ['class', '同班玩家']];
  var REPORT = ['說了不禮貌的話', '冒充老師或 GM', '一直打擾我', '暱稱不適當', '其他'];
  function preset(id) { var ps = (A().presets && A().presets()) || []; return ps.filter(function (p) { return p.id === id; })[0] || ps[0] || { img: 'assets/char-explorer.png' }; }
  function av(ch, fr) {
    var F = window.ZF && ZF.has(fr) ? ZF : null; var p = preset(ch), f = p.face;
    var st = f ? 'width:' + (f[2] * 100) + '%;left:' + (50 - f[0] * f[2] * 100) + '%;top:' + (50 - f[1] * f[2] * 100 * f[3]) + '%' : 'width:100%;left:0;top:0';
    var im = '<img src="' + esc(p.img) + '" alt="" style="' + st + '">'; return '<span class="zo-av' + (F ? F.cls(fr) : '') + '">' + (F ? F.face(im, fr) + F.img(fr) : im) + '</span>';
  }
  function stTag(s) { var x = STS[s] || STS.on; return '<span class="zo-st zo-st-' + (STS[s] ? s : 'on') + '" style="--c:' + x[1] + '"><i></i>' + x[0] + '</span>'; }
  function api(action, d) { return A().cloud.api(action, d || {}).then(function (j) { if (!j || !j.success) throw new Error((j && j.message) || '雲端沒有回應'); return j; }); }
  function find(sid) { if (!L) return null; var all = (L.list || []).concat(L.friends || [], L.mates || []); return all.filter(function (x) { return x.sid === sid; })[0] || null; }
  function relTxt(p) { return p.rel === 'friend' ? '<em class="zo-fr">🤝 好友</em>' : p.rel === 'out' ? '<em class="zo-wait">邀請中</em>' : p.rel === 'in' ? '<em class="zo-in">想加你好友</em>' : '<em class="zo-none">未加入</em>'; }
  function build() {
    ov = document.createElement('div'); ov.className = 'zo-ov'; ov.id = 'zoOv'; ov.hidden = true; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '在線冒險者');
    ov.innerHTML = '<div class="zo-panel">' +
      '<div class="zo-plaque"><span class="zo-star">✦</span><h3>在線冒險者</h3><span class="zo-star">✦</span></div>' +
      '<p class="zo-count"><span class="zo-dot"></span><span class="zo-sum">讀取中…</span></p>' +
      '<button type="button" class="zo-x" data-act="close" aria-label="關閉">×</button>' +
      '<div class="zo-tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '">' + t[1] + '<i></i></button>'; }).join('') + '</div>' +
      '<div class="zo-tools"><label class="zo-pub" title="關掉後，別人只會看到你「在線」"><input type="checkbox" class="zo-pubck"> 讓別人看到我正在做什麼</label>' +
      '<label class="zo-only" hidden><input type="checkbox" class="zo-onlyck"> 只看在線</label>' +
      '<select class="zo-sort" aria-label="排序"><option value="st">依狀態</option><option value="lv">依等級</option><option value="name">依暱稱</option></select>' +
      '<input type="search" class="zo-q" placeholder="搜尋玩家" aria-label="搜尋玩家" maxlength="20"></div>' +
      '<div class="zo-gms"></div><div class="zo-list" aria-live="polite"></div>' +
      '<p class="zo-foot">✦ 僅顯示允許公開在線狀態的玩家・名單每 15 秒自動更新 ✦</p><div class="zo-pop" hidden></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick);
    ov.querySelector('.zo-pubck').addEventListener('change', function (e) {
      var u = A().user && A().user(); localStorage.setItem('zodiac_onpub_' + u, e.target.checked ? '1' : '0');
      toast(e.target.checked ? '別人可以看到你正在做什麼' : '別人只會看到你「在線」'); beat(); setTimeout(loadList, 900);
    });
    ov.querySelector('.zo-onlyck').addEventListener('change', function (e) { V.onlyOn = e.target.checked; paintList(); });
    ov.querySelector('.zo-sort').addEventListener('change', function (e) { V.sort = e.target.value; paintList(); });
    ov.querySelector('.zo-q').addEventListener('input', function (e) { V.q = e.target.value.trim().toLowerCase(); paintList(); });
    document.addEventListener('keydown', function (e) { if (e.key !== 'Escape' || !ov || ov.hidden) return; var pop = ov.querySelector('.zo-pop'); if (!pop.hidden) pop.hidden = true; else closeList(); });
  }
  function onClick(e) {
    var t = e.target; if (t === ov) return closeList();
    var tb = t.closest('[data-tab]'); if (tb) { V.tab = tb.dataset.tab; ov.querySelector('.zo-list').scrollTop = 0; return paintList(); }
    var b = t.closest('[data-act]'); if (!b || b.disabled) return;
    var h = b.closest('[data-sid]'), act = b.dataset.act, sid = b.dataset.sid || (h ? h.dataset.sid : ''), p = find(sid), pop = ov.querySelector('.zo-pop');
    if (act === 'close') return closeList();
    if (act === 'pop-x') { pop.hidden = true; return; }
    if (act === 'view' && p) return profile(p);
    if (!p) return;
    if (act === 'yes' && window.ZNotice) ZNotice.selfFriend();
    if (act === 'add') { b.disabled = true; return api('friendAdd', { sid: sid }).then(function (j) { if (j.friend && window.ZNotice) ZNotice.selfFriend(); toast(j.friend ? '你們已經是好友了！' : '已送出好友邀請，等對方同意'); after(); }).catch(function (er) { toast(er.message); b.disabled = false; }); }
    if (act === 'yes' || act === 'no') { b.disabled = true; return api('friendAnswer', { sid: sid, ok: act === 'yes' }).then(function () { toast(act === 'yes' ? '已經成為好友了！' : '已拒絕邀請'); after(); }).catch(function (er) { toast(er.message); b.disabled = false; }); }
    if (act === 'cancel') { b.disabled = true; return api('friendRemove', { sid: sid }).then(function () { toast('已取消邀請'); after(); }).catch(function (er) { toast(er.message); b.disabled = false; }); }
    if (act === 'chat') { if (p.rel !== 'friend') return toast('要先成為好友才能密語'); closeList(); return window.ZSocial && window.ZSocial.chat ? window.ZSocial.chat(sid) : null; }
    if (act === 'trade') { if (p.rel !== 'friend') return toast('要先成為好友才能送交易邀請'); closeList(); return window.ZMarket && (window.ZMarket.offer ? window.ZMarket.offer(sid) : window.ZMarket.open()); }
    if (act === 'block') { if (!confirm('封鎖「' + p.name + '」？\n封鎖後對方不能再傳訊息或邀請你，你們也不再是好友。\n（可以在「星語通訊錄 → 封鎖名單」解除）')) return; return api('socBlock', { sid: sid, on: true }).then(function () { toast('已封鎖'); pop.hidden = true; after(); }).catch(function (er) { toast(er.message); }); }
    if (act === 'report') return reportPop(p);
    if (act === 'doreport') { var r = (pop.querySelector('input[name=zorep]:checked') || {}).value; if (!r) return toast('請選擇原因'); b.disabled = true; return api('socReportUser', { sid: sid, reason: r }).then(function (j) { toast(j.dup ? '你已經檢舉過這位玩家，老師會處理' : '已送出檢舉，謝謝你告訴老師'); pop.hidden = true; }).catch(function (er) { toast(er.message); b.disabled = false; }); }
  }
  function after() { if (window.ZSocial && window.ZSocial.refreshBadge) window.ZSocial.refreshBadge(); setTimeout(loadList, 500); }
  function openList(tab) {
    if (!url() || !sess()) return toast('要連上雲端才能看在線名單');
    if (!ov) build();
    if (typeof tab === 'string' && /^(all|friends|class)$/.test(tab)) V.tab = tab;
    ov.hidden = false; ov.querySelector('.zo-pop').hidden = true; ov.querySelector('.zo-pubck').checked = pubPref();
    paintList(); loadList();
    clearInterval(listT); listT = setInterval(function () { if (!document.hidden) loadList(); }, LIST_POLL);
    setTimeout(function () { var x = ov.querySelector('[data-tab].on') || ov.querySelector('.zo-x'); try { x.focus({ preventScroll: true }); } catch (er) { } }, 30);
  }
  function closeList() { if (ov) ov.hidden = true; clearInterval(listT); }
  function loadList() {
    var b = body(); if (!b) return;
    b.action = 'onList';
    return fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(b) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.success) throw new Error((j && j.message) || '讀取失敗'); L = j; data = { on: j.on, reg: j.reg, gms: j.gms || [], at: Date.now() }; paintList(); paint(); })
      .catch(function (e) { if (!L || !L.list) { L = { err: e.message }; paintList(); } });
  }
  function rows() {
    if (!L || !L.list) return [];
    var src = V.tab === 'friends' ? L.friends || [] : V.tab === 'class' ? L.mates || [] : L.list;
    var q = V.q, out = src.filter(function (p) { return (!q || String(p.name).toLowerCase().indexOf(q) >= 0 || String(p.sid) === q) && (V.tab !== 'friends' || !V.onlyOn || p.on || p.rel === 'in'); });
    var rank = { battle: 5, study: 4, shop: 3, guild: 2, on: 1, away: 0, off: -1 };
    out.sort(function (a, c) {
      if (a.me !== c.me) return a.me ? -1 : 1;
      if (V.sort === 'lv') return (+c.lv || 0) - (+a.lv || 0);
      if (V.sort === 'name') return String(a.name).localeCompare(String(c.name), 'zh-Hant');
      return (a.rel === 'in' ? -1 : 0) - (c.rel === 'in' ? -1 : 0) || (c.on ? 1 : 0) - (a.on ? 1 : 0) || (rank[c.st] || 0) - (rank[a.st] || 0) || (+c.lv || 0) - (+a.lv || 0);
    });
    return out;
  }
  var IC_VIEW = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 20c0-4 3.4-7 7.5-7s7.5 3 7.5 7z"/></svg>';
  var IC_ADD = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="8" r="4"/><path d="M2.5 20c0-4 3.4-7 7.5-7 2.4 0 4.5 1 5.9 2.6l-1.4 4.4z"/><path d="M17 9v6M14 12h6" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>';
  var IC_CHAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2z"/></svg>';
  function btns(p, staff) {
    var s = esc(p.sid), view = '<button type="button" class="zo-b ghost" data-act="view" data-sid="' + s + '">' + IC_VIEW + '查看角色</button>';
    if (p.me) return '<em class="zo-me">這是你</em>';
    if (staff) return view;
    var main = p.rel === 'friend' ? '<button type="button" class="zo-b zo-chat" data-act="chat" data-sid="' + s + '">' + IC_CHAT + '密語</button>'
      : p.rel === 'out' ? '<button type="button" class="zo-b ghost" disabled>邀請中</button>'
      : p.rel === 'in' ? '<button type="button" class="zo-b" data-act="yes" data-sid="' + s + '">接受</button><button type="button" class="zo-b ghost" data-act="no" data-sid="' + s + '">拒絕</button>'
      : (L.scope === 'class' && (!L.myCls || p.cls !== L.myCls)) ? '' : '<button type="button" class="zo-b" data-act="add" data-sid="' + s + '">' + IC_ADD + '加好友</button>';
    return view + main;
  }
  function paintList() {
    if (!ov) return;
    var sum = ov.querySelector('.zo-sum'), list = ov.querySelector('.zo-list'), gms = ov.querySelector('.zo-gms'), staff = !!(L && L.staff) || staffNow();
    ov.querySelectorAll('[data-tab]').forEach(function (b) {
      var k = b.dataset.tab, on = k === V.tab, n = !L || !L.list ? '' : k === 'all' ? L.list.length : k === 'friends' ? (L.friends || []).filter(function (x) { return x.on; }).length + '/' + (L.friends || []).filter(function (x) { return x.rel === 'friend'; }).length : (L.mates || []).filter(function (x) { return x.on; }).length + '/' + (L.mates || []).length;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.querySelector('i').textContent = n === '' ? '' : n;
      b.hidden = staff && k !== 'all';
    });
    ov.querySelector('.zo-only').hidden = V.tab !== 'friends';
    ov.querySelector('.zo-pub').hidden = staff;
    if (!L) { sum.textContent = '讀取中…'; list.innerHTML = '<p class="zo-empty">讀取中…</p>'; gms.innerHTML = ''; return; }
    if (L.err && !L.list) { sum.textContent = ''; list.innerHTML = '<p class="zo-empty">⚠️ ' + esc(L.err) + '</p>'; return; }
    sum.innerHTML = '目前在線 <b>' + fmt(L.on) + '</b> 人' + (L.scope === 'class' && !staff ? '<small>（老師設定只顯示同班同學）</small>' : '');
    gms.hidden = V.tab !== 'all' || !(L.gms || []).length;
    gms.innerHTML = (L.gms || []).map(function (g) { return '<div class="zo-gmrow"><span class="zo-av zo-gmav"><img src="assets/char-wizard.png" alt="" style="width:170%;left:-35%;top:-3%"></span><span class="zo-gmnm"><b><span class="zo-gmbadge">GM</span>' + esc(g.name) + '</b><small>' + esc(g.title || '星辰管理者') + '</small></span><span class="zo-st zo-st-on" style="--c:#3ddc84"><i></i>' + gmTxt(g.st) + '</span></div>'; }).join('');
    if (V.tab === 'class' && !L.myCls && !staff) { list.innerHTML = '<p class="zo-empty">你還沒有分班。請老師在 GM 管理中心的「排行榜 → 分班與稱號」設定班級。</p>'; return; }
    var R = rows();
    if (!R.length) { list.innerHTML = '<p class="zo-empty">' + (V.q ? '找不到符合的冒險者' : V.tab === 'friends' ? (V.onlyOn ? '現在沒有好友在線' : '還沒有好友，可以在「全部在線」按「加好友」') : V.tab === 'class' ? '同班同學都不在線' : '現在沒有其他冒險者在線') + '</p>'; return; }
    list.innerHTML = R.map(function (p) {
      return '<div class="zo-row' + (p.me ? ' me' : '') + (p.on ? '' : ' off') + '" data-sid="' + esc(p.sid) + '">' + av(p.ch, p.fr) +
        '<span class="zo-nm"><b>' + esc(p.name) + '</b><small>' + (p.title ? (window.ZT ? ZT.tag(p.title) + ' ' : '「' + esc(p.title) + '」') : '') + (p.cls ? esc(p.cls) + '・' : '') + '星語 ID ' + esc(p.sid) + '</small></span>' +
        '<span class="zo-lv">Lv.' + (+p.lv || 1) + '</span>' + stTag(p.st || 'on') +
        '<span class="zo-acts">' + (p.me || staff ? '' : relTxt(p)) + btns(p, staff) + '</span></div>';
    }).join('');
  }
  function profile(p) {
    var pop = ov.querySelector('.zo-pop'), x = preset(p.ch), staff = !!(L && L.staff) || staffNow(), s = esc(p.sid), fr = p.rel === 'friend';
    var acts = p.me || staff ? '' : '<div class="zo-cacts">' + btns(p, false).replace(/<button[^>]*data-act="view"[^>]*>[^<]*<\/button>/, '') +
      '<button type="button" class="zo-b ghost" data-act="trade" data-sid="' + s + '"' + (fr ? '' : ' disabled title="成為好友後才能交易"') + '>⚖ 交易邀請</button>' +
      '<button type="button" class="zo-b ghost" disabled title="公會系統開放後就能使用">🛡 公會邀請</button>' +
      '<button type="button" class="zo-b ghost" disabled title="合作冒險即將開放">🚩 合作冒險</button></div>' +
      '<div class="zo-cacts sm"><button type="button" class="zo-b ghost danger" data-act="block" data-sid="' + s + '">封鎖</button><button type="button" class="zo-b ghost danger" data-act="report" data-sid="' + s + '">檢舉</button></div>';
    pop.innerHTML = '<div class="zo-card" data-sid="' + s + '"><button type="button" class="zo-x" data-act="pop-x" aria-label="關閉">×</button><div class="zo-big"><img src="' + esc(x.img) + '" alt=""></div><h4>' + esc(p.name) + '</h4>' +
      (p.title ? '<p class="zo-ttl">' + (window.ZT ? ZT.tag(p.title) : '👑 ' + esc(p.title)) + '</p>' : '') + '<p>Lv.' + (+p.lv || 1) + (p.cls ? '・' + esc(p.cls) : '') + '・星語 ID ' + esc(p.sid) + '</p><p>' + stTag(p.st || 'on') + (p.me || staff ? '' : '　' + relTxt(p)) + '</p>' +
      '<p class="zo-priv">只顯示公開的角色資料；帳號、成績、貨幣和背包不會給其他玩家看到</p>' + acts + '</div>';
    pop.hidden = false;
  }
  function reportPop(p) {
    var pop = ov.querySelector('.zo-pop');
    pop.innerHTML = '<div class="zo-card" data-sid="' + esc(p.sid) + '"><button type="button" class="zo-x" data-act="pop-x" aria-label="關閉">×</button><h4>檢舉「' + esc(p.name) + '」</h4><p>老師會看到你的檢舉並處理。請選擇原因：</p><div class="zo-reps">' +
      REPORT.map(function (r, i) { return '<label><input type="radio" name="zorep" value="' + esc(r) + '"' + (i ? '' : ' checked') + '> ' + esc(r) + '</label>'; }).join('') +
      '</div><div class="zo-cacts"><button type="button" class="zo-b" data-act="doreport" data-sid="' + esc(p.sid) + '">送出檢舉</button><button type="button" class="zo-b ghost" data-act="pop-x">取消</button></div></div>';
    pop.hidden = false;
  }

  function reset() { data = null; L = null; V.tab = 'all'; V.q = ''; if (ov) ov.querySelector('.zo-q').value = ''; closeList(); paint(); }
  window.ZOnline = { open: openList, close: closeList, beat: beat, reset: reset, status: status, sid: function () { return SID; }, data: function () { return data; } };
  setTimeout(beat, 1200);
})();
