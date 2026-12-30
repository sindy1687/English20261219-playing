/* 星語魔法學院：排行榜（等級榜、收藏榜、通關榜、連擊榜；總榜／本週／本月；全部／我的班級）
   資料由雲端後台算好（rank 動作），這裡只負責顯示。畫面以 1920×1080 設計，依視窗大小縮放。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  var CATS = [['level', '等級榜', '⭐'], ['cards', '收藏榜', '🃏'], ['clear', '通關榜', '🗺️'], ['combo', '連擊榜', '⚡']];
  var PERS = [['all', '總榜'], ['week', '本週'], ['month', '本月']];
  var REWARD = { week: [300, 200, 100], month: [1000, 600, 300] };
  var PAGE = 50, REFRESH_MS = 60000, NEED = 1800;
  var st = { cat: 'level', per: 'all', cls: 'all', data: {}, busy: false, shown: 0, lastHit: 0, me: null };
  var ov = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return (+n || 0).toLocaleString('en-US'); }
  function $(sel) { return ov ? ov.querySelector(sel) : null; }
  function ckey() { return st.cat + '|' + st.per + '|' + st.cls; }

  /* ----- 頭像：依角色的臉部位置裁切 ----- */
  function preset(id) { var ps = (A().presets && A().presets()) || []; return ps.filter(function (p) { return p.id === id; })[0] || ps[0] || { img: 'assets/char-explorer.png' }; }
  function avatar(id, cls, fr) {
    var F = window.ZF && ZF.has(fr) ? ZF : null; var p = preset(id), st2 = 'width:250%;left:-75%;top:-6%;';
    if (p.face) { var f = p.face; st2 = 'width:' + (f[2] * 100) + '%;left:' + (50 - f[0] * f[2] * 100) + '%;top:' + (50 - f[1] * f[2] * 100 * f[3]) + '%;'; }
    var im = '<img alt="" src="' + esc(p.img) + '" style="' + st2 + '">'; return '<span class="lb-av ' + (cls || '') + (F ? F.cls(fr) : '') + '">' + (F ? F.face(im, fr) + F.img(fr) : im) + '</span>';
  }

  /* ----- 成績的顯示方式 ----- */
  function valHtml(x, cat, per) {
    if (cat === 'level' && per === 'all') return '<b>Lv.' + fmt(x.v) + '</b><small>EXP ' + fmt(Math.max(0, (x.v2 || 0) - (x.v - 1) * NEED)) + '</small>';
    var unit = { level: ' EXP', cards: ' 種', clear: ' 關', combo: ' Combo' }[cat];
    return '<b>' + (per === 'all' ? '' : '+') + fmt(x.v) + '<i>' + unit + '</i></b>';
  }
  function gapText(me, cat, per) {
    if (!me.gap && me.r > 1) return '和上一名同分（先達成的排前面），再進步一點就能超越！';
    if (me.r === 1) return '目前第 1 名，繼續保持！';
    var unit = cat === 'level' ? ' EXP' : { cards: ' 種卡片', clear: ' 關', combo: ' Combo' }[cat];
    return '再 ' + fmt(me.gap) + unit + ' 就能超越上一名';
  }
  function periodText(per) {
    var d = new Date(), a, b;
    if (per === 'week') { a = new Date(d); a.setDate(d.getDate() - (d.getDay() + 6) % 7); b = new Date(a); b.setDate(a.getDate() + 6); }
    else if (per === 'month') { a = new Date(d.getFullYear(), d.getMonth(), 1); b = new Date(d.getFullYear(), d.getMonth() + 1, 0); }
    else return '從開始玩到現在的累計成績';
    var md = function (x) { return (x.getMonth() + 1) + '/' + x.getDate(); };
    return md(a) + ' – ' + md(b) + ' 期間的進步・結算後前三名可得星鑽 ' + REWARD[per].join(' / ') + (per === 'month' ? '，第 1 名另得限定稱號' : '');
  }

  /* ----- 畫面 ----- */
  function build() {
    ov = document.createElement('div');
    ov.className = 'lb-ov'; ov.id = 'lbOv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '排行榜');
    ov.innerHTML = '<div class="lb-stage">' +
      '<div class="lb-head"><img class="lb-trophy" src="assets/cg/rank-trophy.png" alt=""><h2>星語排行榜</h2><span class="lb-upd"></span><button type="button" class="lb-ref">⟳ 重新整理</button><button type="button" class="lb-x" aria-label="關閉"><img src="assets/cg/rank-ico-x.png" alt="✕"></button></div>' +
      '<div class="lb-cats">' + CATS.map(function (c) { return '<button type="button" data-cat="' + c[0] + '"><span>' + c[2] + '</span>' + c[1] + '</button>'; }).join('') + '</div>' +
      '<div class="lb-pers">' + PERS.map(function (p) { return '<button type="button" data-per="' + p[0] + '">' + p[1] + '</button>'; }).join('') +
      '<span class="lb-sep"></span><button type="button" data-cls="all">全部</button><button type="button" data-cls="mine">我的班級</button></div>' +
      '<p class="lb-info"></p>' +
      '<div class="lb-left"><div class="lb-pod"></div><div class="lb-side"></div></div>' +
      '<div class="lb-right"><div class="lb-th"><span>名次</span><span>玩家</span><span>班級</span><span class="lb-thv"></span></div><div class="lb-list" tabindex="0"></div><div class="lb-me"></div></div>' +
      '<div class="lb-prof" hidden></div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick);
    ov.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('lb-row')) { e.preventDefault(); profile(+e.target.dataset.i); } });
    $('.lb-list').addEventListener('scroll', function () { var l = this; if (l.scrollTop + l.clientHeight > l.scrollHeight - 120) more(); });
    window.addEventListener('resize', scale);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && !ov.hidden) { if (!$('.lb-prof').hidden) $('.lb-prof').hidden = true; else close(); } });
  }
  function scale() { if (!ov) return; var sc = Math.min(window.innerWidth / 1920, window.innerHeight / 1080, 2 / 3); ov.style.setProperty('--lb-sc', sc); }
  function onClick(e) {
    var t = e.target.closest('button, .lb-row, .lb-card'); if (!t) { if (e.target.classList.contains('lb-prof')) $('.lb-prof').hidden = true; return; }
    if (t.classList.contains('lb-x')) return close();
    if (t.classList.contains('lb-ref')) return refresh();
    if (t.classList.contains('lb-pclose')) { $('.lb-prof').hidden = true; return; }
    if (t.classList.contains('lb-addf')) { t.disabled = true; window.ZSocial.addFriend(t.dataset.sid); return; }
    if (t.classList.contains('lb-retry')) return load(true);
    if (t.classList.contains('lb-pub')) return setPublic(!(st.me && st.me.pub));
    if (t.dataset.cat) { st.cat = t.dataset.cat; return load(false); }
    if (t.dataset.per) { st.per = t.dataset.per; return load(false); }
    if (t.dataset.cls) { st.cls = t.dataset.cls; return load(false); }
    if (t.dataset.i != null) return profile(+t.dataset.i);
  }
  function tabs() {
    ov.querySelectorAll('[data-cat]').forEach(function (b) { b.classList.toggle('on', b.dataset.cat === st.cat); });
    ov.querySelectorAll('[data-per]').forEach(function (b) { b.classList.toggle('on', b.dataset.per === st.per); });
    ov.querySelectorAll('[data-cls]').forEach(function (b) { b.classList.toggle('on', b.dataset.cls === st.cls); });
    $('.lb-info').textContent = periodText(st.per);
    var th = $('.lb-thv'); if (th) th.textContent = { level: '等級・經驗', cards: '卡片', clear: '關卡', combo: '連擊' }[st.cat];
  }
  function fade() { var s = ov.querySelector('.lb-stage'); s.classList.remove('lb-fade'); void s.offsetWidth; s.classList.add('lb-fade'); }

  function state(html) { // 讀取中、錯誤、沒資料
    $('.lb-pod').innerHTML = ''; $('.lb-list').innerHTML = '<div class="lb-state">' + html + '</div>';
  }
  function load(force) {
    tabs();
    var k = ckey(), hit = st.data[k];
    if (hit && !force && Date.now() - hit.t < REFRESH_MS) { paint(hit.j); fade(); return; }
    if (!A().cloud || !A().cloud.on) { state('<p class="lb-big">☁️</p><p>排行榜要連上雲端才能使用</p><small>老師設定好雲端後台後，所有同學的成績就會在這裡一起比較。</small>'); side(null); meBar(null); return; }
    st.busy = true; state('<div class="lb-spin"></div><p>讀取中…</p>');
    var want = k;
    A().cloud.api('rank', { cat: st.cat, per: st.per, cls: st.cls }).then(function (j) {
      if (!j || !j.success) throw new Error((j && j.message) || '讀不到排行榜');
      st.data[want] = { t: Date.now(), j: j }; st.lastHit = Date.now();
      if (want === ckey()) { paint(j); fade(); }
    }).catch(function (e) {
      if (want !== ckey()) return;
      state('<p class="lb-big">⚠️</p><p>' + esc(e.message || '連線失敗') + '</p><button type="button" class="lb-retry">再試一次</button>');
    }).then(function () { st.busy = false; upd(); });
  }
  function refresh() {
    var wait = REFRESH_MS - (Date.now() - st.lastHit);
    if (wait > 0) { A().toast && A().toast('1 分鐘只能重新整理一次（還要 ' + Math.ceil(wait / 1000) + ' 秒）'); return; }
    if (A().cloud && A().cloud.upload) A().cloud.upload();
    st.data = {}; load(true);
  }
  function upd() {
    var hit = st.data[ckey()], el = $('.lb-upd'); if (!el) return;
    el.textContent = hit ? '更新時間 ' + new Date(hit.t).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }) : '';
    var b = $('.lb-ref'), left = REFRESH_MS - (Date.now() - st.lastHit);
    if (b) { b.disabled = left > 0; b.textContent = left > 0 ? '⟳ ' + Math.ceil(left / 1000) + ' 秒' : '⟳ 重新整理'; }
  }

  function paint(j) {
    st.me = j.me || null; st.list = j.list || []; st.shown = 0;
    if (j.me && j.me.title != null) { try { localStorage.setItem('zrank_title_' + A().user(), j.me.title || ''); } catch (e) { } if (A().showTitle) A().showTitle(); }
    var list = st.list;
    if (!list.length) {
      state(st.cls === 'mine' && j.me && !j.me.cls ? '<p class="lb-big">🏫</p><p>你還沒有分班</p><small>請老師在管理中心幫你設定班級。</small>' :
        '<p class="lb-big">🌱</p><p>這個榜還沒有人上榜</p><small>' + (st.per === 'all' ? '快去冒險、收集卡片吧！' : '這一期才剛開始，第一個上榜的就是你！') + '</small>');
    } else {
      var top = list.slice(0, 3), order = [top[1], top[0], top[2]];
      $('.lb-pod').innerHTML = order.map(function (x, k) {
        var pos = ['p2', 'p1', 'p3'][k], rn = [2, 1, 3][k];
        if (!x) return '<div class="lb-card ' + pos + ' empty"><span class="lb-pedwrap"><img class="lb-ped" src="assets/cg/rank-ped-' + rn + '.png" alt=""><i class="lb-sil"></i><span class="lb-nm">暫無玩家</span></span></div>';
        var i = list.indexOf(x);
        return '<button type="button" class="lb-card ' + pos + (x.me ? ' me' : '') + '" data-i="' + i + '">' +
          '<span class="lb-pedwrap"><img class="lb-ped" src="assets/cg/rank-ped-' + rn + '.png" alt="">' + avatar(x.ch, 'inped', x.fr) +
          '<img class="lb-md" src="assets/cg/rank-medal-' + rn + '.png" alt=""><span class="lb-nm">' + esc(x.name) + '</span></span>' +
          (x.title ? (window.ZT ? ZT.tag(x.title, 'lb-ttl') : '<span class="lb-ttl">' + esc(x.title) + '</span>') : '') + (x.cls ? '<span class="lb-cls">' + esc(x.cls) + '</span>' : '') +
          '<span class="lb-val">' + valHtml(x, st.cat, st.per) + '</span></button>';
      }).join('');
      $('.lb-list').innerHTML = ''; $('.lb-list').scrollTop = 0; more();
    }
    side(j.me); meBar(j.me);
  }
  function more() { // 名單一次顯示 50 位，捲到下面再顯示更多
    var list = st.list || []; if (st.shown >= list.length) return;
    var h = list.slice(st.shown, st.shown + PAGE).map(function (x, k) {
      var i = st.shown + k;
      return '<div class="lb-row' + (x.me ? ' me' : '') + (x.r <= 3 ? ' top' + x.r : '') + '" data-i="' + i + '" role="button" tabindex="0">' +
        '<span class="lb-no">' + (x.r <= 3 ? '<img class="lb-rm" src="assets/cg/rank-medal-' + x.r + '.png" alt="">' : x.r) + '</span>' + avatar(x.ch, '', x.fr) +
        '<span class="lb-who"><b>' + esc(x.name) + (x.me ? ' <em>（我）</em>' : '') + '</b>' + (x.title ? (window.ZT ? ' ' + ZT.tag(x.title) : '<i class="lb-ttl">' + esc(x.title) + '</i>') : '') + '</span>' +
        '<span class="lb-cls">' + esc(x.cls || '') + '</span><span class="lb-val">' + valHtml(x, st.cat, st.per) + '</span></div>';
    }).join('');
    $('.lb-list').insertAdjacentHTML('beforeend', h); st.shown += PAGE;
  }
  function side(me) {
    var el = $('.lb-side'); if (!el) return;
    var rw = function (lbl, arr) {
      return '<div class="lb-rw"><b>' + lbl + '</b>' + arr.map(function (n, i) {
        return '<span><img src="assets/cg/rank-crown-' + (i + 1) + '.png" alt="">' + '第 ' + (i + 1) + ' 名：' + fmt(n) + ' <img class="lb-gem" src="assets/cg/rank-gem.png" alt="星鑽"></span>';
      }).join('') + '</div>';
    };
    el.innerHTML = '<h4><img src="assets/cg/rank-gift.png" alt="">排行獎勵</h4>' +
      rw('週榜', REWARD.week) + rw('月榜', REWARD.month) +
      '<p class="lb-note">🌟 月榜第 1 名限定稱號・每週一、每月 1 日結算，獎勵寄到信箱</p>' +
      (me && me.staff ? '<p class="lb-note">管理員帳號不參加排行。</p>' : '');
  }
  function meBar(me) {
    var el = $('.lb-me'); if (!el) return;
    if (!me) { el.innerHTML = ''; return; }
    var c = A().character && A().character(), nm = c ? c.name : A().user(), msg;
    if (me.staff) msg = '管理員帳號不參加排行';
    else if (!me.pub) msg = '你設定了不公開，其他人看不到你';
    else if (me.review) msg = me.review === '待審核' ? '成績變化很大，老師確認後就會上榜' : '這次的成績老師確認後沒有列入排行';
    else if (!me.r) msg = st.cls === 'mine' && !me.cls ? '你還沒有分班' : '還沒有成績，快去挑戰吧！';
    else msg = gapText(me, st.cat, st.per);
    el.innerHTML = '<span class="lb-melab">我的排名</span><span class="lb-no">' + (me.r ? '#' + me.r : '—') + '</span>' + avatar(c ? c.id : '', '', window.ZF ? ZF.mine() : '') +
      '<span class="lb-who"><b>' + esc(nm) + (me.title ? ' ' + (window.ZT ? ZT.tag(me.title) : '<i class="lb-ttl">' + esc(me.title) + '</i>') : '') + '</b><small>' + esc(msg) + (me.cls ? '・' + esc(me.cls) : '') + '</small></span>' +
      '<span class="lb-val">' + (me.v || me.r ? valHtml(me, st.cat, st.per) : '') + '</span>' +
      (me.staff ? '' : '<span class="lb-pubrow"><span>排行榜顯示我</span><button type="button" class="lb-pub' + (me.pub ? ' on' : '') + '" aria-pressed="' + !!me.pub + '"><i></i></button></span>');
  }
  function profile(i) {
    var x = (st.list || [])[i]; if (!x) return;
    var p = $('.lb-prof');
    p.innerHTML = '<div class="lb-pbox"><button type="button" class="lb-pclose" aria-label="關閉">✕</button>' + avatar(x.ch, 'huge', x.fr) +
      '<h3>' + esc(x.name) + '</h3>' + (x.title ? (window.ZT ? ZT.tag(x.title, 'lb-ttl') : '<span class="lb-ttl">' + esc(x.title) + '</span>') : '') +
      '<p class="lb-pr">' + CATS.filter(function (c) { return c[0] === st.cat; })[0][1] + '・' + PERS.filter(function (q) { return q[0] === st.per; })[0][1] + ' 第 <b>' + x.r + '</b> 名' + (x.cls ? '・' + esc(x.cls) : '') + '</p>' +
      '<div class="lb-stats"><span>⭐<b>Lv.' + fmt(x.lv) + '</b>等級</span><span>🃏<b>' + fmt(x.cards) + '</b>卡片種類</span><span>🗺️<b>' + fmt(x.clear) + '</b>通關</span><span>⚡<b>' + fmt(x.combo) + '</b>最高連擊</span></div>' + (x.sid && !x.me && window.ZSocial ? '<button type="button" class="lb-addf" data-sid="' + esc(x.sid) + '">＋ 加為好友</button>' : '') + '</div>';
    p.hidden = false;
  }
  function setPublic(on) {
    if (!A().cloud || !A().cloud.on) return;
    var b = $('.lb-pub'); if (b) b.disabled = true;
    A().cloud.api('rankPublic', { on: on }).then(function (j) {
      if (!j || !j.success) throw new Error((j && j.message) || '設定失敗');
      A().toast && A().toast(on ? '已公開：其他同學看得到你的成績' : '已隱藏：你不會出現在排行榜上');
      st.data = {}; load(true);
    }).catch(function (e) { A().toast && A().toast(e.message); if (b) b.disabled = false; });
  }

  var tick = 0;
  function open() {
    if (!ov) build();
    scale(); ov.hidden = false; $('.lb-prof').hidden = true;
    if (A().cloud && A().cloud.upload) A().cloud.upload(); // 先把最新進度送上去
    load(false);
    clearInterval(tick); tick = setInterval(upd, 1000);
  }
  function close() { if (ov) ov.hidden = true; clearInterval(tick); }
  window.ZRank = { open: open, close: close };
})();
