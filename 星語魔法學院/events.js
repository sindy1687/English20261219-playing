/* 星語魔法學院：最新活動（首頁右下角輪播）＋活動中心
 * 首頁只讀取「有效活動索引」（雲端 evIndex，每 5 分鐘更新一次）；點進活動才載入詳細內容（evGet），並依活動版本存在本機快取。
 * 時間一律用雲端時間（索引回傳的 now）換算，顯示用台灣時間 Asia/Taipei。
 * 任務進度、領獎、兌換、排行榜都由雲端計算與發放；這裡只負責顯示。獎勵寄到星語信箱。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  var CATS = { fest: ['節慶', '🎊'], login: ['登入', '📅'], summon: ['限定召喚', '🔮'], learn: ['學習', '📚'], adv: ['冒險', '⚔️'], boss: ['BOSS', '👹'], rank: ['排行榜', '🏆'], matx: ['素材加倍', '💎'], shop: ['活動兌換', '🛍️'] };
  var PH = { soon: ['預告', '#a78bfa'], on: ['進行中', '#34d399'], claim: ['領獎期', '#fbbf24'], paused: ['暫停中', '#94a3b8'] };
  var RES = { starCoin: ['金幣', '🪙'], starGem: ['星鑽', '💎'], wishTicket: ['星願券', '🎫'], starShard: ['星塵碎片', '✨'], evpt: ['活動點數', '🎖️'] };
  var MAX = 5, FALLBACK = 'assets/cg/char-event-witch-full.png';
  var idx = null, off = 0, cur = 0, rot = 0, tickT = 0, loadT = 0, center = null, view = { cat: '', id: '' }, metrics = {}, lastUser = '';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function user() { return (A().user && A().user()) || ''; }
  function cloudOn() { return !!(A().cloud && A().cloud.on && A().cloud.api && user()); }
  function api(a, d) { return A().cloud.api(a, d || {}).then(function (j) { if (!j || j.success === false) throw new Error((j && (j.message || j.error)) || '雲端沒有回應'); return j; }); }
  function toast(m) { if (A().toast) A().toast(m); else alert(m); }
  function now() { return Date.now() + off; } // 雲端時間
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  var fmtD = (function () { try { var f = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); return function (t) { return f.format(new Date(t)); }; } catch (e) { return function (t) { var d = new Date(t + 8 * 3600000); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); }; } })();
  function md(t) { var d = new Date(t + 8 * 3600000); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate(); }
  function left(ms) { ms = Math.max(0, ms); var d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3); return d ? d + '天' + h + '時' : h ? h + '時' + m + '分' : m + '分' + ('0' + s).slice(-2) + '秒'; }
  function phase(e, t) { // 本機依雲端時間即時換算（倒數到點時馬上切換；最後還是以雲端為準）
    if (e.st === 'paused') return t >= e.claimEnd ? 'over' : 'paused';
    return t < e.start ? 'soon' : t < e.end ? 'on' : t < e.claimEnd ? 'claim' : 'over';
  }
  function cd(e, t) {
    var p = phase(e, t);
    return p === 'soon' ? left(e.start - t) + '後開始' : p === 'on' ? '剩餘 ' + left(e.end - t) : p === 'claim' ? '領獎期剩 ' + left(e.claimEnd - t) : p === 'paused' ? '活動暫停中' : '已結束';
  }
  function seen() { return lsGet('ev-seen:' + user()) || {}; }
  function markSeen(e) { var s = seen(); s[e.id] = e.ver; lsSet('ev-seen:' + user(), s); }
  function isNew(e) { return seen()[e.id] !== e.ver; }
  function dot(e) { return !e.lock && ((e.red || 0) > 0 || isNew(e)); }
  function list() { var t = now(); return ((idx && idx.list) || []).filter(function (e) { return phase(e, t) !== 'over'; }); }
  function home() { // 首頁輪播：置頂優先，再依進行中、預告、領獎期，最後依開始時間；最多 5 張
    var o = { on: 0, paused: 1, soon: 2, claim: 3 }, t = now();
    return list().slice().sort(function (a, b) { return (b.pin || 0) - (a.pin || 0) || o[phase(a, t)] - o[phase(b, t)] || a.start - b.start; }).slice(0, MAX);
  }
  function rwTxt(rw) { return (rw || []).map(function (r) { var k = RES[r.k], c = /^card:/.test(r.k); return (k ? k[1] + k[0] : c ? '🃏 角色卡' : '🎁 ' + r.k) + ' ×' + r.n; }).join('、'); }

  /* ---------- 首頁輪播 ---------- */
  var box = null;
  function homeEls() { return { win: document.querySelector('.evwin'), name: document.querySelector('.ev-name'), date: document.querySelector('.ev-date'), title: document.querySelector('.ev-title') }; }
  function build() {
    var H = homeEls(); if (!H.win || box) return !!box;
    H.win.classList.add('evc-on');
    box = document.createElement('div'); box.className = 'evc-car';
    box.innerHTML = '<div class="evc-slides"></div><button class="evc-arw l" type="button" aria-label="上一個活動">‹</button><button class="evc-arw r" type="button" aria-label="下一個活動">›</button><div class="evc-dots"></div><i class="evc-red" hidden></i><b class="evc-tag" hidden></b>';
    H.win.insertBefore(box, H.win.querySelector(".evshade"));
    box.querySelector('.l').onclick = function (ev) { ev.stopPropagation(); go(cur - 1, true); };
    box.querySelector('.r').onclick = function (ev) { ev.stopPropagation(); go(cur + 1, true); };
    var sx = 0; H.win.addEventListener('touchstart', function (ev) { sx = ev.touches[0].clientX; }, { passive: true });
    H.win.addEventListener('touchend', function (ev) { var dx = ev.changedTouches[0].clientX - sx; if (Math.abs(dx) > 30) { go(cur + (dx < 0 ? 1 : -1), true); H.win._sw = Date.now(); } });
    [H.win, H.name, H.date].forEach(function (el) { if (!el) return; el.style.cursor = 'pointer'; el.style.pointerEvents = 'auto'; el.setAttribute('role', 'button'); el.addEventListener('click', function () { if (Date.now() - (H.win._sw || 0) < 400) return; var L = home(); open(L.length ? L[cur % L.length].id : ''); }); });
    return true;
  }
  function paintHome() {
    if (!build()) return;
    var H = homeEls(), L = home(), t = now(), sl = box.querySelector('.evc-slides'), dots = box.querySelector('.evc-dots');
    box.classList.toggle('one', L.length < 2);
    var sig = L.map(function (e) { return e.id + e.ver + (e.poster || ''); }).join('|');
    if (sl._sig !== sig) {
      sl._sig = sig;
      sl.innerHTML = L.length ? L.map(function (e) { return '<div class="evc-sl' + (e.poster ? '' : ' np') + '" style="' + (e.color ? '--evc:' + esc(e.color) : '') + '"><img src="' + esc(e.poster || FALLBACK) + '" alt="' + esc(e.title) + '" onerror="this.src=\'' + FALLBACK + '\';this.parentNode.classList.add(\'np\')"></div>'; }).join('') : '';
      dots.innerHTML = L.length > 1 ? L.map(function (e, i) { return '<i data-i="' + i + '"></i>'; }).join('') : '';
      dots.querySelectorAll('i').forEach(function (d) { d.onclick = function (ev) { ev.stopPropagation(); go(+d.dataset.i, true); }; });
    }
    var base = H.win.querySelector(':scope > img'); if (base) base.style.visibility = L.length ? 'hidden' : '';
    if (!L.length) { // 沒有活動（或沒連上雲端）：保留原本的活動區畫面
      if (H.name && H.name._o != null) H.name.textContent = H.name._o; if (H.date && H.date._o != null) H.date.textContent = H.date._o;
      box.querySelector('.evc-red').hidden = true; box.querySelector('.evc-tag').hidden = true; return;
    }
    cur = (cur + L.length) % L.length;
    var e = L[cur];
    sl.style.transform = 'translateX(' + (-100 * cur) + '%)';
    dots.querySelectorAll('i').forEach(function (d, i) { d.classList.toggle('on', i === cur); d.classList.toggle('rd', dot(L[i])); });
    if (H.name) { if (H.name._o == null) H.name._o = H.name.textContent; H.name.textContent = e.title; H.name.style.fontSize = e.title.length > 8 ? '22px' : '28px'; }
    if (H.date) { if (H.date._o == null) H.date._o = H.date.textContent; H.date.textContent = cd(e, t); }
    var red = box.querySelector('.evc-red'); red.hidden = !L.some(dot); red.textContent = '';
    var tg = box.querySelector('.evc-tag'), p = phase(e, t), c = CATS[e.cat] || CATS.fest;
    tg.hidden = false; tg.textContent = (e.pin ? '📌 ' : '') + c[1] + ' ' + (PH[p] ? PH[p][0] : c[0]); tg.style.background = PH[p] ? PH[p][1] : '#64748b';
  }
  function go(i, manual) { cur = i; paintHome(); if (manual) { clearInterval(rot); rot = setInterval(function () { go(cur + 1); }, 6000); } }

  /* ---------- 讀取索引 ---------- */
  function load(force) {
    if (!cloudOn()) { idx = null; paintHome(); return Promise.resolve(); }
    var u = user();
    if (u !== lastUser) { lastUser = u; idx = lsGet('ev-idx:' + u); if (idx) off = idx.off || 0; cur = 0; paintHome(); }
    if (!force && idx && Date.now() - (idx.got || 0) < 5 * 60000) return Promise.resolve();
    return api('evIndex', { red: 1 }).then(function (j) {
      off = j.now - Date.now(); metrics = j.metrics || metrics;
      idx = { v: j.v, list: j.list || [], matx: j.matx || 1, got: Date.now(), off: off, staff: j.staff, lv: j.lv, cats: j.cats, links: j.links, claimDays: j.claimDays, metrics: j.metrics };
      lsSet('ev-idx:' + u, idx); paintHome(); if (center && !view.id) paintList();
    }).catch(function () { paintHome(); });
  }
  function tick() { paintHome(); if (center) { var c = center.querySelectorAll('[data-cd]'), t = now(); c.forEach(function (el) { var e = ((idx && idx.list) || []).filter(function (x) { return x.id === el.dataset.cd; })[0] || (view.e && view.e.id === el.dataset.cd ? view.e : null); if (e) el.textContent = cd(e, t); }); } }

  /* ---------- 活動中心 ---------- */
  function shell() {
    if (center) return center;
    center = document.createElement('div'); center.className = 'evc-ov';
    center.innerHTML = '<div class="evc-panel" role="dialog" aria-label="活動中心"><header><h2>🎉 活動中心</h2><small class="evc-sv"></small><button class="evc-x" type="button" aria-label="關閉">✕</button></header><nav class="evc-cats"></nav><div class="evc-main"></div></div>';
    document.body.appendChild(center);
    center.querySelector('.evc-x').onclick = close;
    center.addEventListener('click', function (ev) { if (ev.target === center) close(); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && center && center.classList.contains('on')) close(); });
    return center;
  }
  function open(id) {
    shell().classList.add('on'); view.id = ''; paintCats();
    if (!cloudOn()) { center.querySelector('.evc-main').innerHTML = '<p class="evc-empty">活動中心需要連線到雲端（請先登入雲端帳號）。</p>'; return; }
    if (id) detail(id); else paintList();
    load(true);
  }
  function close() { if (center) center.classList.remove('on'); view.id = ''; paintHome(); }
  function paintCats() {
    var L = list(), n = function (c) { return L.filter(function (e) { return !c || e.cat === c; }).length; };
    center.querySelector('.evc-cats').innerHTML = [['', ['全部', '⭐']]].concat(Object.keys(CATS).map(function (k) { return [k, CATS[k]]; })).map(function (c) {
      var k = c[0], red = L.some(function (e) { return (!k || e.cat === k) && dot(e); });
      return '<button type="button" data-c="' + k + '" class="' + (view.cat === k ? 'on' : '') + (n(k) ? '' : ' none') + '">' + c[1][1] + ' ' + c[1][0] + (n(k) ? '<em>' + n(k) + '</em>' : '') + (red ? '<i class="evc-rdot"></i>' : '') + '</button>';
    }).join('');
    center.querySelectorAll('.evc-cats button').forEach(function (b) { b.onclick = function () { view.cat = b.dataset.c; view.id = ''; paintCats(); paintList(); }; });
    center.querySelector('.evc-sv').textContent = '台灣時間 ' + fmtD(now());
  }
  function card(e) {
    var t = now(), p = phase(e, t), c = CATS[e.cat] || CATS.fest;
    return '<button type="button" class="evc-card' + (e.lock ? ' lock' : '') + '" data-id="' + esc(e.id) + '" style="' + (e.color ? '--evc:' + esc(e.color) : '') + '">' +
      '<div class="evc-pic' + (e.poster ? '' : ' np') + '"><img src="' + esc(e.poster || FALLBACK) + '" alt="" loading="lazy" onerror="this.src=\'' + FALLBACK + '\'"></div>' +
      '<div class="evc-ct"><b>' + (e.pin ? '📌 ' : '') + esc(e.title) + '</b><small>' + esc(e.sub || '') + '</small>' +
      '<span class="evc-meta"><em class="evc-cat">' + c[1] + ' ' + c[0] + '</em><em class="evc-ph" style="background:' + (PH[p] || ['', '#64748b'])[1] + '">' + (PH[p] || ['已結束'])[0] + '</em>' + (e.matx ? '<em class="evc-x2">素材 ×' + e.matx + '</em>' : '') + '</span>' +
      '<span class="evc-time">' + md(e.start) + ' ～ ' + md(e.end) + '　<b data-cd="' + esc(e.id) + '">' + cd(e, t) + '</b></span>' +
      (e.lock ? '<span class="evc-lockt">🔒 需要等級 ' + e.minLv + '</span>' : '') + '</div>' + (dot(e) ? '<i class="evc-rdot"></i>' : '') + '</button>';
  }
  function paintList() {
    if (!center) return; paintCats();
    var L = list().filter(function (e) { return !view.cat || e.cat === view.cat; }), o = { on: 0, paused: 1, claim: 2, soon: 3 }, t = now();
    L.sort(function (a, b) { return (b.pin || 0) - (a.pin || 0) || o[phase(a, t)] - o[phase(b, t)] || a.end - b.end; });
    var m = center.querySelector('.evc-main');
    m.innerHTML = L.length ? '<div class="evc-grid">' + L.map(card).join('') + '</div>' : '<p class="evc-empty">' + (idx ? '這個分類目前沒有活動，敬請期待！' : '讀取活動中…') + '</p>';
    m.querySelectorAll('.evc-card').forEach(function (b) { b.onclick = function () { detail(b.dataset.id); }; });
  }
  function defOf(id) { return lsGet('ev-def:' + id); }
  function detail(id) {
    view.id = id; var m = shell().querySelector('.evc-main'), c = defOf(id);
    m.innerHTML = '<p class="evc-empty">讀取活動內容…</p>';
    return api('evGet', { id: id, ver: c ? c.ver : 0 }).then(function (j) {
      if (j.def) { c = { ver: j.ver, def: j.def }; lsSet('ev-def:' + id, c); } // 依版本快取：GM 修改後版本變了才重新下載
      if (!c || !c.def) throw new Error('活動內容讀取失敗，請再試一次');
      var b = ((idx && idx.list) || []).filter(function (x) { return x.id === id; })[0];
      if (b) { markSeen(b); b.red = j.tasks.filter(function (t) { return t.done && !t.got; }).length; }
      off = j.now - Date.now();
      view.e = Object.assign({}, c.def, { claimEnd: j.claimEnd }); view.j = j;
      if (view.id === id) paintDetail();
      paintHome();
    }).catch(function (err) { if (view.id === id) m.innerHTML = '<p class="evc-empty">' + esc(err.message) + '</p><p class="evc-empty"><button type="button" class="evc-btn" onclick="ZEvents.back()">← 回活動列表</button></p>'; });
  }
  function mname(k) { var x = (metrics || {})[k] || (idx && idx.metrics || {})[k]; return x ? x : [k, '']; }
  function linkBtn(e) {
    var L = { summon: ['前往星願召喚', 'summon'], isles: ['前往十二星域', 'isles'], tower: ['前往星座試煉塔', 'tower'], mats: ['前往星辰素材關卡', 'mats'], adv: ['前往星辰守護戰', 'menu'], read: ['前往閱讀', 'read'], learn: ['前往每日學習', 'learn'] }[e.link];
    return L ? '<button type="button" class="evc-btn go" data-go="' + L[1] + '">' + L[0] + ' →</button>' : '';
  }
  function paintDetail() {
    var e = view.e, j = view.j, t = now(), p = phase(e, t), c = CATS[e.cat] || CATS.fest, el = j.elig || {}, canAct = el.ok && (p === 'on' || p === 'claim');
    var pw = window.CG && CG.myPower ? CG.myPower() : 0, pwLack = e.minPw && pw && pw < e.minPw;
    var claimable = (j.tasks || []).filter(function (x) { return x.done && !x.got; }).length;
    var h = '<div class="evc-dt" style="' + (e.color ? '--evc:' + esc(e.color) : '') + '">' +
      '<button type="button" class="evc-back" onclick="ZEvents.back()">← 活動列表</button>' +
      '<div class="evc-hero' + (e.poster ? '' : ' np') + '"><img src="' + esc(e.poster || FALLBACK) + '" alt="" onerror="this.src=\'' + FALLBACK + '\'"><div><h3>' + esc(e.title) + '</h3><p>' + esc(e.sub || '') + '</p>' +
      '<span class="evc-meta"><em class="evc-cat">' + c[1] + ' ' + c[0] + '</em><em class="evc-ph" style="background:' + (PH[p] || ['', '#64748b'])[1] + '">' + (PH[p] || ['已結束'])[0] + '</em>' + (e.matx ? '<em class="evc-x2">星辰素材關卡掉落 ×' + e.matx + '</em>' : '') + '</span>' +
      '<p class="evc-when">🕒 ' + fmtD(e.start) + ' ～ ' + fmtD(e.end) + '（台灣時間）<br><b data-cd="' + esc(e.id) + '">' + cd(e, t) + '</b>' + ((e.tasks || []).length || (e.shop && e.shop.items.length) ? '<br><small>活動結束後有 ' + ((idx && idx.claimDays) || 3) + ' 天領獎期（到 ' + fmtD(e.claimEnd) + '）；已達成但沒領的任務獎勵，領獎期結束後會自動寄到星語信箱。</small>' : '') + '</p>' +
      linkBtn(e) + '</div></div>';
    var lim = [];
    if (e.minLv) lim.push('等級 ' + e.minLv + ' 以上');
    if (e.minPw) lim.push('隊伍戰力 ' + e.minPw + ' 以上' + (pw ? '（目前 ' + pw + '）' : ''));
    if (e.cls && e.cls.length) lim.push('限定班級：' + e.cls.map(esc).join('、'));
    if (lim.length || !el.ok) h += '<div class="evc-lim' + (!el.ok || pwLack ? ' bad' : '') + '">📋 參加條件：' + (lim.join('／') || '無') + (!el.ok ? '<br><b>' + esc(el.why || '') + '</b>' : pwLack ? '<br><b>隊伍戰力還不夠，先去強化角色吧！</b>' : '') + '</div>';
    if (e.desc) h += '<div class="evc-desc">' + esc(e.desc).replace(/\n/g, '<br>') + '</div>';
    if ((e.tasks || []).length) {
      h += '<section class="evc-sec"><h4>🎯 活動任務' + (claimable && canAct ? '<button type="button" class="evc-btn gold" data-claim="*">全部領取（' + claimable + '）</button>' : '') + '</h4><ul class="evc-tasks">' + e.tasks.map(function (tk) {
        var s = (j.tasks || []).filter(function (x) { return x.id === tk.id; })[0] || { v: 0 }, pct = Math.min(100, Math.round(100 * s.v / tk.n)), mm = mname(tk.m);
        var btn = s.got ? '<span class="evc-got">' + (s.auto ? '已寄送' : '✔ 已領取') + '</span>' : s.done ? (canAct ? '<button type="button" class="evc-btn gold" data-claim="' + esc(tk.id) + '">領取</button>' : '<span class="evc-got">' + (p === 'soon' ? '未開始' : '暫停中') + '</span>') : '<span class="evc-todo">' + Math.min(s.v, tk.n) + '／' + tk.n + '</span>';
        return '<li class="' + (s.done ? 'done' : '') + (s.got ? ' got' : '') + '"><div><b>' + esc(tk.name) + '</b><small>' + esc(mm[0]) + ' ' + tk.n + ' ' + esc(mm[1] || '') + (mm[2] && mm[2] !== 'astra' ? '　🌐 跨世界' : '') + '</small><span class="evc-bar"><i style="width:' + pct + '%"></i></span><small class="evc-rw">🎁 ' + esc(rwTxt(tk.rw)) + '</small></div>' + btn + '</li>';
      }).join('') + '</ul><p class="evc-note">進度由雲端用你的學習與遊戲紀錄計算（約 2 分鐘更新一次）；三個學習世界（星語、數學世界、英打世界）的有效學習紀錄都算。獎勵會寄到星語信箱。</p></section>';
    }
    if (e.shop && e.shop.items && e.shop.items.length) {
      var sn = esc(e.shop.name || '活動點數'), shopOpen = canAct;
      h += '<section class="evc-sec"><h4>🛍️ 活動商城<span class="evc-pts">🎖️ ' + sn + '：<b>' + (j.pts || 0) + '</b></span></h4><div class="evc-shop">' + e.shop.items.map(function (it) {
        var had = (j.bought || {})[it.id] || 0, rest = it.lim ? it.lim - had : 99, can = shopOpen && rest > 0 && (j.pts || 0) >= it.cost;
        return '<div class="evc-it' + (rest <= 0 ? ' sold' : '') + '"><b>' + esc(it.name) + '</b><small>' + esc(rwTxt(it.rw)) + '</small><span class="evc-cost">🎖️ ' + it.cost + '</span><small>' + (it.lim ? '限兌 ' + it.lim + ' 次（剩 ' + Math.max(0, rest) + '）' : '不限次數') + '</small>' +
          (rest > 0 ? '<span class="evc-buy"><input type="number" min="1" max="' + Math.min(rest, 999) + '" value="1" aria-label="兌換數量" data-q="' + esc(it.id) + '"><button type="button" class="evc-btn" data-buy="' + esc(it.id) + '"' + (can ? '' : ' disabled') + '>兌換</button></span>' : '<span class="evc-got">已兌換完畢</span>') + '</div>';
      }).join('') + '</div>' + (shopOpen ? '' : '<p class="evc-note">活動商城在活動期間與領獎期開放。</p>') + '</section>';
    }
    if (j.board) {
      var B = j.board, mm2 = mname((e.rank || {}).m);
      h += '<section class="evc-sec"><h4>🏆 排行榜<small>' + esc(mm2[0]) + (B.final ? '　✔ 已結算' : '　（每 10 分鐘更新）') + '</small></h4>' +
        ((e.rank.tiers || []).length ? '<p class="evc-note">名次獎勵：' + e.rank.tiers.map(function (x) { return (x.from === x.to ? '第 ' + x.from + ' 名' : '第 ' + x.from + '～' + x.to + ' 名') + ' ' + esc(rwTxt(x.rw)); }).join('；') + '（活動結束時由雲端結算，寄到星語信箱）</p>' : '') +
        '<ol class="evc-board">' + (B.top.length ? B.top.map(function (x) { return '<li class="' + (x.me ? 'me' : '') + '"><span class="r r' + x.r + '">' + x.r + '</span><b>' + esc(x.cn) + '</b><small>' + esc(x.cls || '') + '</small><em>' + x.s + ' ' + esc(mm2[1] || '') + '</em></li>'; }).join('') : '<li class="none">還沒有人上榜，快來搶第一名！</li>') + '</ol>' +
        '<p class="evc-mine">我的名次：' + (B.me.r ? '第 ' + B.me.r + ' 名' : '未上榜') + '　成績 ' + (B.me.s || 0) + ' ' + esc(mm2[1] || '') + '</p></section>';
    }
    h += '</div>';
    var m = center.querySelector('.evc-main'); m.innerHTML = h; m.scrollTop = 0;
    m.querySelectorAll('[data-claim]').forEach(function (b) { b.onclick = function () { claim(b.dataset.claim, b); }; });
    m.querySelectorAll('[data-buy]').forEach(function (b) { b.onclick = function () { buy(b.dataset.buy, b); }; });
    m.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { jump(b.dataset.go); }; });
    paintCats();
  }
  function claim(tid, btn) {
    var id = view.id; btn.disabled = true;
    api('evClaim', { id: id, task: tid }).then(function (j) {
      var g = (j.got || []).filter(function (x) { return !x.already; }), mail = g.some(function (x) { return x.rw && x.rw.length; }), pt = g.reduce(function (n, x) { return n + (x.pt || 0); }, 0);
      toast(g.length ? '🎉 領取成功！' + (mail ? '獎勵已寄到星語信箱' : '') + (pt ? (mail ? '，' : '') + '活動點數 +' + pt : '') : '這個獎勵已經領過了');
      if (mail && window.ZInbox && confirm('獎勵已寄到星語信箱，要現在打開信箱領取嗎？')) ZInbox.open('mail');
      return detail(id);
    }).catch(function (err) { toast(err.message); btn.disabled = false; });
  }
  function txid() { try { if (crypto.randomUUID) return 'tx-' + crypto.randomUUID(); } catch (e) { } return 'tx-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function buy(iid, btn) {
    var id = view.id, q = center.querySelector('[data-q="' + iid + '"]'), n = Math.max(1, Math.min(999, Math.round(+(q && q.value) || 1))), it = view.e.shop.items.filter(function (x) { return x.id === iid; })[0];
    if (!it || !confirm('用 ' + it.cost * n + ' ' + (view.e.shop.name || '活動點數') + '兌換「' + it.name + '」×' + n + '？')) return;
    btn.disabled = true;
    var tx = btn._tx || (btn._tx = txid()); // 同一次按鈕重送用同一個交易編號：網路斷線重送也只會兌換一次
    api('evBuy', { id: id, item: iid, n: n, txid: tx }).then(function (j) { btn._tx = ''; toast('🛍️ 兌換成功！商品已寄到星語信箱（剩 ' + j.pts + ' 點）'); return detail(id); })
      .catch(function (err) { if (!/網路|逾時|timeout|fetch/i.test(err.message)) btn._tx = ''; toast(err.message); btn.disabled = false; });
  }
  function jump(where) {
    close();
    if (where === 'read') { if (window.ZRead) ZRead.open(); return; }
    if (where === 'learn') { if (window.ZLearn) ZLearn.open('home'); return; }
    if (window.CG && CG.open) { CG.open(); setTimeout(function () { if (CG.go) CG.go(where); }, 60); }
  }

  /* ---------- 啟動 ---------- */
  function start() {
    paintHome();
    clearInterval(tickT); tickT = setInterval(tick, 1000);
    clearInterval(rot); rot = setInterval(function () { if (!center || !center.classList.contains('on')) go(cur + 1); }, 6000);
    clearInterval(loadT); loadT = setInterval(function () { if (user() !== lastUser) load(true); else if (!document.hidden) load(false); }, 15000);
    setTimeout(function () { load(true); }, 1500);
    if (window.ZRT) ZRT.on('ev', function (x) { // 即時層：GM 改了活動，版本一變就重新讀（隨機等 0～10 秒，避免全班同時讀）
      if (!x || !idx || x.v === idx.v || !cloudOn()) return;
      clearTimeout(rtT); rtT = setTimeout(function () { load(true); }, Math.random() * 10000);
    });
  }
  var rtT = 0;
  window.ZEvents = {
    open: open, close: close, refresh: function () { return load(true); }, back: function () { view.id = ''; paintList(); },
    matx: function () { if (!idx) return 1; var t = now(), x = 1; (idx.list || []).forEach(function (e) { if (e.cat === 'matx' && e.matx && !(e.cls && e.cls.length) && !e.minLv && phase(e, t) === 'on') x = Math.max(x, e.matx); }); return x; },
    _test: { phase: phase, cd: cd, home: home, set: function (o) { idx = o; off = o.off || 0; paintHome(); } }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
