/* 星語魔法學院：星辰公會（公會大廳、建立、搜尋、加入、退出、職位、公告、紀錄；任務在 guild-quest.js，捐獻與商店在 guild-shop.js，公會魔王在 guild-boss.js，守護獸、研究、寶箱在 guild-grow.js）
   圖片都用站長上傳到 assets/guild/ 的檔案；還沒上傳的位置顯示空框與名稱，不會出現破圖。 */
(function () {
  'use strict';
  var D = window.GUILD_DATA, C = window.GuildCloud, A = function () { return window.ASTRA || {}; };
  var st = { v: 'home', tab: 'list', me: null, list: null, q: '', found: null, mem: null, sort: 'role', apps: null, logs: null, err: '', busy: false, tx: '', form: null, pg: {}, txs: {} };
  var PG = {}; // 其他檔案登記的頁面：名稱 → { op 讀資料的動作, title, html(資料, H), act(動作, 按鈕, H) }
  var ov = null, dot = null, yes = null, art = {}; // art：圖片名稱 → 可以用的網址；false＝還沒上傳

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function $(s) { return ov && ov.querySelector(s); }
  function toast(t) { if (A().toast) A().toast(t); }
  function two(n) { return ('0' + n).slice(-2); }
  function when(t) { if (!t) return '—'; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()); }
  function ago(t) { if (!t) return '—'; var m = Math.max(0, Math.floor((Date.now() - t) / 60000)); return m < 60 ? m + ' 分鐘前' : m < 1440 ? Math.floor(m / 60) + ' 小時前' : Math.floor(m / 1440) + ' 天前'; }
  function can(act) { var g = st.me && st.me.guild; return !!(g && D.can[act].indexOf(g.role) >= 0); }

  /* ----- 站長上傳的圖片 ----- */
  function pic(name, label, cls) {
    var u = art[name];
    return '<span class="gd-pic ' + (cls || '') + (u === false ? ' none' : '') + '" data-n="' + esc(label || '') + '">' + (u === false ? '' : '<img alt="" data-art="' + name + '" src="' + (u || 'assets/guild/' + name + '.webp') + '">') + '</span>';
  }
  function imgErr(e) { // 沒有 .webp 就試 .png；都沒有就留空框
    var i = e.target, n = i && i.dataset && i.dataset.art; if (!n) return;
    if (/\.webp$/.test(i.getAttribute('src'))) { i.src = 'assets/guild/' + n + '.png'; return; }
    art[n] = false; var p = i.parentElement; if (p) p.classList.add('none'); i.remove();
  }
  function imgOk(e) { var i = e.target, n = i && i.dataset && i.dataset.art; if (n) art[n] = i.getAttribute('src'); }
  function hall() { // 大廳背景：沒有上傳時只有底色
    ['webp', 'png'].reduce(function (p, x) { return p.catch(function () { return new Promise(function (ok, no) { var i = new Image(), u = 'assets/guild/guild-hall.' + x; i.onload = function () { ok(u); }; i.onerror = no; i.src = u; }); }); }, Promise.reject())
      .then(function (u) { $('.gd-bg').style.backgroundImage = 'url(' + u + ')'; }, function () { });
  }
  function emblem(em, fr, cls) { return '<span class="gd-em ' + (cls || '') + '">' + pic('guild-emblem-' + two(em || 1), '徽章' + (em || 1)) + pic('guild-frame-' + two(fr || 1), '', 'fr') + '</span>'; }
  function cert(g) { var style = g.cert === true ? 1 : Number(g.cert); return Number.isInteger(style) && style >= 1 && style <= 5 ? '<span class="gd-cert" role="img" aria-label="官方認證公會" title="官方認證公會">' + pic('guild-cert-' + two(style), '官方認證') + '</span>' : ''; } // GM 頒發的認證章；還沒上傳圖片時顯示文字
  function face(p) {
    var ps = (A().presets && A().presets()) || [], pr = ps.filter(function (x) { return x.id === p.ch; })[0] || ps[0] || { img: 'assets/char-explorer.png' }, f = pr.face;
    var s = f ? 'width:' + (f[2] * 100) + '%;left:' + (50 - f[0] * f[2] * 100) + '%;top:' + (50 - f[1] * f[2] * 100 * f[3]) + '%' : 'width:250%;left:-75%;top:-6%';
    return '<span class="gd-av"><span><img alt="" loading="lazy" src="' + esc(pr.img) + '" style="' + s + '"></span><i class="' + (p.online ? 'on' : '') + '"></i></span>';
  }

  /* ----- 外框 ----- */
  function build() {
    ov = document.createElement('div'); ov.className = 'gd-ov'; ov.id = 'gdOv'; ov.hidden = true;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '星辰公會');
    ov.innerHTML = '<div class="gd-bg"></div><header class="gd-top"></header><div class="gd-main" tabindex="-1"></div><div class="gd-pop" hidden></div>';
    document.body.appendChild(ov); hall();
    ov.addEventListener('error', imgErr, true); ov.addEventListener('load', imgOk, true); ov.addEventListener('click', click);
    ov.addEventListener('submit', function (e) { e.preventDefault(); if (e.target.dataset.p) return PG[st.v] && PG[st.v].submit && PG[st.v].submit(e.target, H); if (e.target.classList.contains('gd-search')) return search(e.target.elements.q.value); if (e.target.classList.contains('gd-form')) return submit(e.target); });
    ov.addEventListener('change', function (e) { if (e.target.name === 'sort') { st.sort = e.target.value; paint(); } if (e.target.name === 'em' || e.target.name === 'fr') preview(); });
    ov.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; e.stopPropagation(); if (!$('.gd-pop').hidden) return pop(''); back(); });
    window.addEventListener('zwallet', function () { if (ov && !ov.hidden) top(); });
  }
  function top() {
    var w = (A().wallet && A().wallet.get && A().wallet.get()) || {}, m = st.me || {};
    $('.gd-top').innerHTML = '<button type="button" class="gd-back" data-act="back">‹ 返回</button><h2>星辰公會<small>Astra Guild</small>' + (m.mode === 'test' ? '<em class="gd-test">測試模式</em>' : '') + '</h2>' +
      '<div class="gd-money"><span title="金幣"><img src="assets/cg/cur-coin.png" alt="金幣">' + fmt(w.starCoin) + '</span><span title="星鑽"><img src="assets/cg/cur-gem.png" alt="星鑽">' + fmt(w.starGem) + '</span>' +
      (m.guild ? '<span title="貢獻幣（捐獻和公會任務取得）">' + pic('guild-coin', '貢獻幣', 'coin') + fmt(m.coin) + '</span>' : '') + '</div><button type="button" class="gd-x" data-act="close" aria-label="關閉">✕</button>';
  }
  function note(t, sub, retry) { return '<div class="gd-note"><p>' + esc(t) + '</p>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + (retry ? '<button type="button" class="gd-btn" data-act="retry">重新讀取</button>' : '') + '</div>'; }
  function loading() { return '<div class="gd-note"><i class="gd-spin"></i><p>讀取公會資料中…</p></div>'; }
  function panel(title, body, tools) { return '<section class="gd-panel"><div class="gd-ph"><h3>' + title + '</h3>' + (tools || '') + '</div><div class="gd-pb">' + body + '</div></section>'; }

  function paint() {
    if (!ov) return; top(); var el = $('.gd-main'), m = st.me, h;
    if (st.err) h = note(st.err, '可以再試一次', true);
    else if (!m) h = loading();
    else if (m.off) h = m.off === 'closed' ? note('公會系統暫停開放', '請稍後再來') : m.off === 'stop' ? note('你的公會目前被管理員停權', '公會資料還在，有問題請聯絡 GM') : note('公會大廳還在準備中', '開放時會再通知大家，敬請期待！');
    else if (!m.guild) h = lobby();
    else h = ({ members: members, ranking: function () { return panel('公會等級排行', rank()); }, notice: notice, log: logs, management: manage }[st.v] || (PG[st.v] ? page : home))();
    el.innerHTML = h; if ($('.gd-form')) preview();
  }

  /* ----- 還沒有公會 ----- */
  function lobby() {
    var m = st.me, k = m.apps.length + m.inv.length, b = '';
    var T = [['list', '推薦公會'], ['search', '搜尋公會'], ['rank', '公會排行榜'], ['create', '建立公會'], ['mine', '我的申請' + (k ? ' <i>' + k + '</i>' : '')]];
    if (m.cool) b += '<p class="gd-warn">退出公會後要等 24 小時，' + when(m.cool) + ' 之後可以加入其他公會</p>';
    if (st.tab === 'list') b += st.list ? cards(st.list.filter(function (g) { return g.n < g.cap && g.join !== 'invite'; }), '目前沒有開放加入的公會，可以自己建立一個！') : loading();
    if (st.tab === 'search') b += '<form class="gd-search"><input name="q" maxlength="12" placeholder="公會名稱或 6 位數編號" value="' + esc(st.q) + '" aria-label="搜尋公會"><button class="gd-btn">搜尋</button></form>' + (st.found ? cards(st.found, '找不到符合的公會') : '');
    if (st.tab === 'rank') b += rank();
    if (st.tab === 'mine') b += mine();
    if (st.tab === 'create') b += m.me.lv < m.cfg.minCreate ? note('玩家 Lv.' + m.cfg.minCreate + ' 才能建立公會', '你目前是 Lv.' + m.me.lv) : form(true);
    return '<section class="gd-panel gd-lobby"><nav class="gd-tabs">' + T.map(function (t) { return '<button type="button" aria-pressed="' + (st.tab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav><div class="gd-pb">' + b + '</div></section>';
  }
  function cards(L, none) {
    if (!L.length) return note(none); var m = st.me;
    return '<div class="gd-cards">' + L.map(function (g) {
      var is = function (x) { return x.gid === g.gid; }, ap = m.apps.some(is), iv = m.inv.some(is);
      var why = g.n >= g.cap ? '已滿' : m.cool ? '冷卻中' : m.me.lv < m.cfg.minJoin ? 'Lv.' + m.cfg.minJoin + ' 開放' : iv ? '' : g.join === 'invite' ? '僅限邀請' : m.me.lv < g.minLv ? '等級不足' : m.me.pw < g.minPw ? '戰力不足' : '';
      return '<article class="gd-card">' + emblem(g.em, g.fr) + '<div><h4>' + esc(g.name) + cert(g) + ' <small>Lv.' + g.lv + '</small></h4><p class="gd-tagline"><span>成員 ' + g.n + '/' + g.cap + '</span><span>' + D.join[g.join] + '</span><span>等級 ' + g.minLv + '↑</span>' + (g.minPw ? '<span>戰力 ' + fmt(g.minPw) + '↑</span>' : '') + '<span>編號 ' + g.gid + '</span></p><p>' + (esc(g.desc) || '（還沒有公會介紹）') + '</p></div>' +
        (ap ? '<button type="button" class="gd-btn dim" data-act="cancel" data-gid="' + g.gid + '">取消申請</button>' : '<button type="button" class="gd-btn" data-act="join" data-gid="' + g.gid + '"' + (why ? ' disabled' : '') + '>' + (why || (iv ? '接受邀請' : g.join === 'free' ? '加入' : '申請加入')) + '</button>') + '</article>';
    }).join('') + '</div>';
  }
  function rank() {
    if (!st.list) return loading(); if (!st.list.length) return note('還沒有公會上榜');
    var my = st.me.guild && st.me.guild.gid;
    return '<ol class="gd-rank">' + st.list.map(function (g, i) { return '<li class="' + (g.gid === my ? 'me' : '') + '"><b>' + (i + 1) + '</b>' + emblem(g.em, g.fr) + '<span>' + esc(g.name) + cert(g) + '<small>會長 ' + esc(g.lead) + '</small></span><em>Lv.' + g.lv + '</em><em>' + g.n + '/' + g.cap + ' 人</em></li>'; }).join('') + '</ol><p class="gd-hint">依公會等級與經驗排序，約每分鐘更新。魔王傷害排行在「公會魔王」裡；學習、活躍、綜合排行會在第五階段加入。</p>';
  }
  function mine() {
    var m = st.me, id = '<p class="gd-hint">你的星語 ID：<b>' + esc(m.me.uid) + '</b>（告訴會長，就能收到邀請）</p>';
    var row = function (x, inv) { return '<li><span>' + esc(x.name) + '<small>' + (inv ? esc(x.by) + ' 邀請你加入' : '等待審核') + '・' + when(x.at) + '</small></span>' + (inv ? '<button type="button" class="gd-btn" data-act="join" data-gid="' + x.gid + '"' + (m.cool ? ' disabled' : '') + '>接受</button>' : '') + '<button type="button" class="gd-btn dim" data-act="cancel" data-gid="' + x.gid + '">' + (inv ? '婉拒' : '取消') + '</button></li>'; };
    if (!m.apps.length && !m.inv.length) return id + note('目前沒有申請或邀請');
    return id + '<ul class="gd-list">' + m.inv.map(function (x) { return row(x, true); }).join('') + m.apps.map(function (x) { return row(x); }).join('') + '</ul>';
  }
  function form(isNew) {
    var m = st.me, f = st.form || (isNew ? { em: 1, fr: 1, join: 'free', minLv: m.cfg.minJoin, minPw: 0 } : m.guild), w = (A().wallet && A().wallet.get()) || {}, i, em = '', fr = '';
    for (i = 1; i <= D.emblems; i++) em += '<label title="徽章 ' + i + '"><input type="radio" name="em" value="' + i + '"' + (+f.em === i ? ' checked' : '') + '>' + pic('guild-emblem-' + two(i), '徽章' + i) + '</label>';
    for (i = 1; i <= D.frames; i++) fr += '<label title="外框 ' + i + '"><input type="radio" name="fr" value="' + i + '"' + (+f.fr === i ? ' checked' : '') + '>' + pic('guild-frame-' + two(i), '外框' + i) + '</label>';
    return '<form class="gd-form" data-new="' + (isNew ? 1 : '') + '"><div class="gd-prev"></div><div class="gd-fields">' +
      (isNew ? '<label>公會名稱<input name="name" required minlength="2" maxlength="12" value="' + esc(f.name) + '" placeholder="2～12 個字，不能和別人重複"></label>' : '') +
      '<fieldset><legend>公會徽章</legend><div class="gd-pick">' + em + '</div></fieldset><fieldset><legend>徽章外框</legend><div class="gd-pick">' + fr + '</div></fieldset>' +
      '<label>公會介紹<textarea name="desc" maxlength="100" rows="2">' + esc(f.desc) + '</textarea></label>' + (isNew ? '<label>第一則公告<textarea name="notice" maxlength="200" rows="2">' + esc(f.notice) + '</textarea></label>' : '') +
      '<div class="gd-row"><label>加入方式<select name="join">' + Object.keys(D.join).map(function (k) { return '<option value="' + k + '"' + (f.join === k ? ' selected' : '') + '>' + D.join[k] + '</option>'; }).join('') + '</select></label><label>最低等級<input type="number" name="minLv" min="' + m.cfg.minJoin + '" max="200" value="' + (+f.minLv || m.cfg.minJoin) + '"></label><label>最低隊伍戰力<input type="number" name="minPw" min="0" max="10000000" value="' + (+f.minPw || 0) + '"></label></div>' +
      (isNew ? '<p class="gd-cost">建立費用：' + fmt(m.cfg.cost) + ' 金幣（你有 ' + fmt(w.starCoin) + '）' + (m.mode === 'test' ? '　測試模式不會扣款' : '') + '</p>' : '') + '<button class="gd-btn big">' + (isNew ? '建立公會' : '儲存設定') + '</button></div></form>';
  }
  function vals() { var f = $('.gd-form'), o = {}; if (!f) return o; ['name', 'em', 'fr', 'desc', 'notice', 'join', 'minLv', 'minPw'].forEach(function (k) { if (f.elements[k]) o[k] = f.elements[k].value; }); return o; }
  function preview() { var v = vals(), p = $('.gd-prev'); if (p) p.innerHTML = emblem(v.em, v.fr, 'xl'); }
  function submit(f) {
    var v = vals(); st.form = v;
    if (!f.dataset.new) return run('edit', { g: v }, '公會設定已儲存');
    ask('建立「' + v.name + '」？', st.me.mode === 'test' ? '測試模式：不會扣除金幣。' : '會扣除 ' + fmt(st.me.cfg.cost) + ' 金幣。', '確定建立', function () {
      st.tx = st.tx || C.txid(); // 結果不明時沿用同一個交易編號：再按一次也不會重複扣款
      return run('create', { txid: st.tx, g: v }, '公會建立完成！', true).then(function (r) { if (r.ok || r.server) st.tx = ''; if (r.ok) st.form = null; });
    });
  }

  /* ----- 公會大廳 ----- */
  function home() {
    var m = st.me, g = m.guild, pc = g.need ? Math.min(100, g.exp / g.need * 100) : 100;
    return '<aside class="gd-side">' + emblem(g.em, g.fr, 'xl') + '<h3>' + esc(g.name) + cert(g) + '</h3><p class="gd-no">編號 ' + g.gid + '</p><div class="gd-lv"><b>Lv.' + g.lv + '</b><div class="gd-bar"><i style="width:' + pc + '%"></i><span>' + (g.need ? fmt(g.exp) + ' / ' + fmt(g.need) : 'MAX') + '</span></div></div>' +
      '<dl><dt>成員</dt><dd>' + g.n + ' / ' + g.cap + '</dd><dt>在線</dt><dd>' + (m.online || 0) + '</dd><dt>我的職位</dt><dd>' + D.roles[g.role] + '</dd><dt>我的總貢獻</dt><dd>' + fmt(m.total) + '</dd><dt>公會資金</dt><dd>' + fmt(g.fund) + '</dd></dl>' +
      '<button type="button" class="gd-an" data-go="notice"><b>公會公告</b><span>' + (esc(g.notice) || '還沒有公告') + '</span></button></aside>' +
      '<div class="gd-hall"><p class="gd-desc">' + (esc(g.desc) || '歡迎來到公會大廳！') + '</p><nav class="gd-menu">' + D.menu.filter(function (x) { return !x[4] || can(x[4]); }).map(function (x) {
        var soon = x[3] > 1, low = !soon && g.lv < x[2], n = x[0] === 'management' ? g.appN : x[0] === 'quest' ? m.quest : x[0] === 'boss' ? m.boss : x[0] === 'treasure' ? m.chest : 0;
        return '<button type="button" data-go="' + x[0] + '" class="' + (soon || low ? 'soon' : '') + '">' + pic('guild-icon-' + x[0], '') + '<span>' + x[1] + '</span>' + (soon ? '<small>製作中</small>' : low ? '<small>公會 Lv.' + x[2] + ' 開放</small>' : '') + (n ? '<i class="gd-dot">' + n + '</i>' : '') + '</button>';
      }).join('') + '</nav></div>';
  }
  function members() {
    if (!st.mem) return panel('公會成員', loading());
    var by = { role: function (a, b) { return D.roleOrder[a.role] - D.roleOrder[b.role] || b.lv - a.lv; }, total: function (a, b) { return b.total - a.total; }, lv: function (a, b) { return b.lv - a.lv; }, pw: function (a, b) { return b.pw - a.pw; }, online: function (a, b) { return b.online - a.online || b.last - a.last; } };
    var opt = { role: '職位', total: '總貢獻', lv: '等級', pw: '隊伍戰力', online: '在線狀態' };
    return panel('公會成員（' + st.mem.length + '）', '<ul class="gd-mem">' + st.mem.slice().sort(by[st.sort]).map(function (p) {
      return '<li><button type="button" data-act="who" data-uid="' + esc(p.uid) + '">' + face(p) + '<span class="nm"><b>' + esc(p.cn) + (p.bdg ? emblem(st.me.guild.em, st.me.guild.fr, 'mini') : '') + '</b>' + (p.title ? (window.ZT && window.ZT.tag ? window.ZT.tag(p.title) : '<small>' + esc(p.title) + '</small>') : '') + '</span><em class="r-' + p.role + '">' + D.roles[p.role] + '</em><span>Lv.' + p.lv + '<small>戰力 ' + fmt(p.pw) + '</small></span><span class="ct">今日 ' + fmt(p.day) + '・本週 ' + fmt(p.week) + '<small>總貢獻 ' + fmt(p.total) + '</small></span><span class="la">' + (p.online ? '在線' : ago(p.last)) + '</span></button></li>';
    }).join('') + '</ul>' + (st.me.guild.role === 'leader' ? '' : '<div class="gd-acts"><button type="button" class="gd-btn bad" data-act="leave">退出公會</button></div>'), '<label class="gd-sort">排序 <select name="sort">' + Object.keys(opt).map(function (k) { return '<option value="' + k + '"' + (st.sort === k ? ' selected' : '') + '>' + opt[k] + '</option>'; }).join('') + '</select></label>');
  }
  function mate(id) { return (st.mem || []).filter(function (x) { return x.uid === id; })[0]; }
  function who(id) {
    var p = mate(id), g = st.me.guild, b = ''; if (!p) return; var self = p.uid === st.me.me.uid, B = function (act, t, x) { b += '<button type="button" class="gd-btn ' + (act === 'kick' ? 'bad' : 'dim') + '" data-act="' + act + '"' + (x || '') + ' data-uid="' + p.uid + '">' + t + '</button>'; };
    if (!self && can('role')) { ['vice', 'elder', 'member'].forEach(function (r) { if (p.role !== r) B('role', '設為' + D.roles[r], ' data-to="' + r + '"'); }); B('transfer', '轉讓會長'); }
    if (!self && can('kick') && p.role !== 'leader' && (g.role === 'leader' || p.role === 'member')) B('kick', '移出公會');
    pop('<div class="gd-who">' + face(p) + '<h3>' + esc(p.cn) + '</h3>' + (p.title ? '<p>✦ ' + esc(p.title) + ' ✦</p>' : '') + '<dl><dt>職位</dt><dd>' + D.roles[p.role] + '</dd><dt>等級</dt><dd>Lv.' + p.lv + '</dd><dt>隊伍戰力</dt><dd>' + fmt(p.pw) + '</dd><dt>總貢獻</dt><dd>' + fmt(p.total) + '</dd><dt>加入時間</dt><dd>' + when(p.at) + '</dd><dt>星語 ID</dt><dd>' + esc(p.uid) + '</dd></dl></div><div class="gd-acts">' + b + '<button type="button" class="gd-btn" data-act="popx">關閉</button></div>');
  }
  function notice() {
    var g = st.me.guild;
    return panel('公會公告', (g.notice ? '<p class="gd-paper">' + esc(g.notice) + '</p><p class="gd-hint">更新時間 ' + when(g.noticeAt) + '</p>' : note('還沒有公告')) + (can('notice') ? '<textarea class="gd-nt" maxlength="200" rows="4" aria-label="公告內容" placeholder="寫給成員的公告（最多 200 字）">' + esc(g.notice) + '</textarea><div class="gd-acts"><button type="button" class="gd-btn" data-act="notice">發布公告</button>' + (g.notice ? '<button type="button" class="gd-btn dim" data-act="nclear">清除公告</button>' : '') + '</div>' : ''));
  }
  function logs() {
    return panel('公會紀錄', !st.logs ? loading() : st.logs.length ? '<ul class="gd-logs">' + st.logs.map(function (x) { return '<li><span><em>' + esc(x.who) + '</em> ' + esc(x.txt) + '</span><time>' + when(x.t) + '</time></li>'; }).join('') + '</ul>' : note('還沒有紀錄'));
  }
  function page() { var x = PG[st.v], d = st.pg[st.v]; return panel(x.title, d ? x.html(d, H) : loading()); }
  function manage() {
    var g = st.me.guild, b = '';
    if (can('review')) b += '<h4>入會申請</h4>' + (!st.apps ? loading() : st.apps.length ? '<ul class="gd-list">' + st.apps.map(function (a) { return '<li><span>' + esc(a.cn) + '<small>Lv.' + a.lv + '・戰力 ' + fmt(a.pw) + '・' + when(a.at) + '</small></span><button type="button" class="gd-btn" data-act="yes" data-uid="' + a.uid + '">同意</button><button type="button" class="gd-btn dim" data-act="no" data-uid="' + a.uid + '">拒絕</button></li>'; }).join('') + '</ul>' : '<p class="gd-hint">目前沒有新的申請</p>') +
      '<h4>邀請玩家</h4><div class="gd-search"><input class="gd-inv" inputmode="numeric" maxlength="6" placeholder="對方的 6 位數星語 ID" aria-label="星語 ID"><button type="button" class="gd-btn" data-act="invite">送出邀請</button></div>';
    if (can('edit')) b += '<h4>公會設定</h4>' + form(false) + '<h4>解散公會</h4><p class="gd-hint">要換會長：到「公會成員」點選對方，再按「轉讓會長」。</p><button type="button" class="gd-btn bad" data-act="dissolve">解散公會</button>';
    return panel('公會管理', b || note('你的職位不能使用公會管理'));
  }

  /* ----- 對話框 ----- */
  function pop(h) {
    var p = $('.gd-pop'); if (!p) return; p.hidden = !h; p.innerHTML = h ? '<div class="gd-box">' + h + '</div>' : ''; yes = null;
    var f = h && p.querySelector('input,button'); if (f) f.focus();
  }
  function ask(t, sub, btn, fn, bad, extra) { pop('<h3>' + esc(t) + '</h3><p>' + esc(sub) + '</p>' + (extra || '') + '<div class="gd-acts"><button type="button" class="gd-btn dim" data-act="popx">取消</button><button type="button" class="gd-btn' + (bad ? ' bad' : '') + '" data-act="yesgo">' + esc(btn) + '</button></div>'); yes = fn; }

  /* ----- 動作 ----- */
  function lock(on) { st.busy = on; ov.classList.toggle('busy', on); }
  function run(op, data, msg, money) { // 回傳 {ok, server}；送出期間不能重複按
    if (st.busy) return Promise.resolve({ ok: false }); lock(true);
    return (money ? C.pay : C.call)(op, data).then(function (j) {
      toast(typeof msg === 'function' ? msg(j) : msg); st.mem = st.apps = st.logs = st.list = st.found = null; st.pg = {}; if (op === 'edit') st.form = null; pop('');
      return load(true).then(function () { return { ok: true }; });
    }, function (e) { toast(e.server ? e.message : e.message + '（還不確定有沒有完成，請再試一次）'); if (e.server) pop(''); return { ok: false, server: e.server }; })
      .then(function (r) { lock(false); return r; });
  }
  function load(quiet) { // 先讀自己的公會；其他資料打開該頁才讀
    if (!C.on()) { st.me = null; st.err = '要登入並連上雲端才能使用公會'; paint(); return Promise.resolve(); }
    var had = st.me && st.me.guild && st.me.guild.gid; if (!quiet) { st.me = null; st.err = ''; paint(); }
    return C.call('me').then(function (j) {
      st.err = ''; st.me = j; lvUp(j.guild); setBonus(j.bonus); if (j.stats) try { localStorage.setItem('zguild_stats_' + A().user(), JSON.stringify(j.stats)); } catch (e) { }
      if (j.titles && j.titles.length && j.mode === 'live') { toast('獲得新的公會稱號！'); if (window.ZT && window.ZT.sync) window.ZT.sync(true); } if (j.wallet) A().cloud.setWallet(j.wallet, j.at);
      if (quiet && (j.guild && j.guild.gid) != had) { st.v = 'home'; st.form = null; }
      see(); paint(); return more();
    }, function (e) { st.err = e.message; paint(); });
  }
  function more() { // 目前這一頁需要的清單
    var m = st.me; if (!m || m.off) return;
    var x = m.guild && PG[st.v], v = st.v;
    if (x) return st.pg[v] ? undefined : Promise.resolve(x.before ? x.before() : {}).then(function (d) { return C.call(x.op, d).then(function (j) { if (x.after) x.after(d.rep, j); st.pg[v] = j; if (st.me && st.me.guild) { st.me.coin = j.coin == null ? st.me.coin : j.coin; } if (st.v === v) { paint(); if (x.shown) x.shown(j, H); } }); }).catch(function (e) { if (st.v === v) { st.err = e.message; paint(); } });
    var need = m.guild ? { members: ['mem', 'members'], ranking: ['list', 'list'], log: ['logs', 'logs'], management: can('review') && ['apps', 'apps'] }[st.v] : (st.tab === 'list' || st.tab === 'rank') && ['list', 'list'];
    if (!need || st[need[0]]) return;
    return C.call(need[1]).then(function (j) { st[need[0]] = j.list; if ($('.gd-form')) st.form = vals(); paint(); }, function (e) { st.err = e.message; paint(); });
  }
  function search(q) { st.q = q.trim(); if (!st.q || st.busy) return; lock(true); C.call('search', { q: st.q }).then(function (j) { st.found = j.list; paint(); }, function (e) { toast(e.message); }).then(function () { lock(false); }); }
  function go(v) {
    var x = D.menu.filter(function (y) { return y[0] === v; })[0]; if (!x) return;
    if (x[3] > 1) return toast(x[1] + '還在製作中（第 ' + x[3] + ' 階段），完成後公會 Lv.' + x[2] + ' 開放');
    if (st.me.guild.lv < x[2]) return toast('公會 Lv.' + x[2] + ' 開放' + x[1]);
    st.v = v; st.form = st.mem = st.apps = st.logs = null; st.pg = {}; see(); paint(); more(); $('.gd-main').scrollTop = 0;
  }
  function back() { if (PG[st.v] && PG[st.v].leave) PG[st.v].leave(); if (st.v !== 'home' && st.me && st.me.guild) { st.v = 'home'; st.err = ''; st.form = null; paint(); } else close(); }
  function click(e) {
    if (e.target.classList.contains('gd-pop')) return pop('');
    var t = e.target.closest('button'); if (!t || t.disabled) return; var a = t.dataset.act, id = t.dataset.uid, g = st.me && st.me.guild, nm = (mate(id) || {}).cn || '這位玩家';
    if (t.dataset.tab) { if ($('.gd-form')) st.form = vals(); st.tab = t.dataset.tab; paint(); return more(); }
    if (t.dataset.go) return go(t.dataset.go);
    switch (a) {
      case 'back': return back(); case 'close': return close(); case 'popx': return pop(''); case 'retry': return load(); case 'yesgo': return yes && yes(); case 'who': return who(id);
      case 'join': return run('join', { gid: t.dataset.gid }, function (j) { return j.joined ? '已經加入公會！' : '已送出申請，等公會審核'; });
      case 'cancel': return run('cancel', { gid: t.dataset.gid }, '已取消');
      case 'yes': case 'no': return run('answer', { uid: id, ok: a === 'yes' }, function (j) { return j.ok ? j.cn + ' 加入公會了！' : j.gone || '已拒絕申請'; });
      case 'role': return run('role', { uid: id, to: t.dataset.to }, function (j) { return '已將 ' + j.cn + ' 設為' + D.roles[t.dataset.to]; });
      case 'invite': var v = $('.gd-inv').value.trim(); return /^\d{6}$/.test(v) ? run('invite', { uid: v }, '邀請已送出') : toast('請輸入 6 位數的星語 ID');
      case 'notice': return run('notice', { text: $('.gd-nt').value }, '公告已發布');
      case 'nclear': return ask('清除公告？', '目前的公告會被移除。', '清除', function () { return run('notice', { text: '' }, '公告已清除'); }, true);
      case 'kick': return ask('把 ' + nm + ' 移出公會？', '對方可以馬上加入其他公會。', '移出公會', function () { return run('kick', { uid: id }, '已移出公會'); }, true);
      case 'transfer': return ask('把會長轉讓給 ' + nm + '？', '轉讓後你會變成一般成員，不能自己收回。', '確定轉讓', function () { return run('transfer', { uid: id }, '會長已轉讓'); }, true);
      case 'leave': return ask('退出「' + g.name + '」？', '退出後 24 小時內不能加入其他公會。已獲得的公會幣、稱號和道具會保留，還沒領的公會獎勵不能再領。', '退出公會', function () { return run('leave', {}, '已退出公會'); }, true);
      case 'dissolve': return ask('解散「' + g.name + '」？', '所有成員都會離開，公會等級和資金不能復原。', '下一步', function () {
        ask('最後確認', '請輸入公會名稱「' + g.name + '」', '永久解散', function () { var n = $('.gd-dn').value.trim(); return n === g.name ? run('dissolve', { name: n }, '公會已解散') : toast('公會名稱不一樣'); }, true, '<input class="gd-dn" maxlength="12" aria-label="公會名稱">');
      }, true);
      default: if (a && PG[st.v] && PG[st.v].act) return PG[st.v].act(a, t, H);
    }
  }

  /* ----- 首頁紅點：登入後只問一次有沒有公會、申請、公告 ----- */
  function seenKey() { return 'zguild_seen_' + (A().user ? A().user() : ''); }
  function see() {
    var m = st.me, g = m && m.guild; if (m && !m.off) dot = { in: !!g, quest: m.quest || 0, boss: m.boss || 0, chest: m.chest || 0, app: g ? g.appN : 0, inv: g ? 0 : m.inv.length, noticeAt: g ? g.noticeAt : 0 };
    if (g && st.v === 'notice') try { localStorage.setItem(seenKey(), g.noticeAt); } catch (e) { }
    badge();
  }
  function badge() {
    var el = document.getElementById('guildDot'); if (!el) return; var s = 0; try { s = +localStorage.getItem(seenKey()) || 0; } catch (e) { }
    var n = dot ? (dot.app || 0) + (dot.inv || 0) + (dot.quest || 0) + (dot.boss || 0) + (dot.chest || 0) + (dot.noticeAt > s ? 1 : 0) : 0; el.hidden = !n; el.textContent = n > 99 ? '99+' : n;
  }
  function refresh() { if (!C.on() || (A().isTeacher && A().isTeacher())) return; C.call('badge').then(function (j) { dot = j.off ? null : j; setBonus(dot && dot.bonus); badge(); if (window.GuildQuest) window.GuildQuest.start(!j.off && j.in); }, function () { /* 還沒安裝或離線：不顯示紅點 */ }); }
  function open(v) { if (!ov) build(); ov.hidden = false; st.v = PG[v] ? v : 'home'; st.pg = {}; st.form = null; pop(''); $('.gd-main').focus(); return load(); }
  function close() { if (!ov) return; if (PG[st.v] && PG[st.v].leave) PG[st.v].leave(); pop(''); ov.hidden = true; }
  function reset() { close(); st.me = st.list = st.found = st.mem = st.apps = st.logs = st.form = null; st.pg = {}; st.txs = {}; if (window.GuildQuest) window.GuildQuest.start(false); st.v = 'home'; st.tab = 'list'; st.q = st.tx = st.err = ''; dot = bon = fixed = null; badge(); }
  /* ----- 公會加成（守護獸、研究）：雲端算好百分比；戰鬥中用開戰時的那一份 ----- */
  var bon = null, fixed = null, KEYS = { atk: 'atk', hp: 'hp', rec: 'rec', drop: 'drop', lexp: 'xp', clearCoin: 'gold', lcoin: 'coin' }; // 稱號系統的能力代號 → 公會加成
  function setBonus(b) { bon = b || null; }
  function bonus(keys) { var b = fixed ? fixed.b : bon, s = 0; if (b) keys.forEach(function (k) { if (KEYS[k]) s += +b[KEYS[k]] || 0; }); return s / 100; }
  /* ----- 公會升級動畫：每台裝置看到新等級時播一次 ----- */
  function lvUp(g) {
    if (!g || !ov || ov.hidden) return; var k = 'zguild_lv_' + A().user() + '_' + g.gid, was = 0; try { was = +localStorage.getItem(k) || 0; localStorage.setItem(k, g.lv); } catch (e) { return; }
    if (window.GuildQuest) window.GuildQuest.start(true);
    if (was && g.lv > was) cheer('<small>公會升級</small><b>Lv.' + g.lv + '</b><span>' + esc(g.name) + '</span>');
  }
  function cheer(h) {
    var o = $('.gd-up'), d = document.createElement('div'), s = '', i; if (o) o.remove(); d.className = 'gd-up'; d.setAttribute('role', 'status');
    for (i = 0; i < 24; i++) s += '<i style="--a:' + i * 15 + 'deg;--d:' + (i % 4) * .12 + 's"></i>';
    d.innerHTML = '<div class="rays">' + s + '</div><div class="t">' + h + '</div>'; ov.appendChild(d); d.onclick = function () { d.remove(); }; setTimeout(function () { d.remove(); }, 3600);
  }
  /* ----- 給任務、捐獻、商店頁面用的工具 ----- */
  var H = { emblem: emblem, cert: cert, cheer: cheer, gid: function () { return st.me && st.me.guild && st.me.guild.gid; }, uid: function () { return st.me && st.me.me && st.me.me.uid; }, esc: esc, pic: pic, note: note, when: when, toast: toast, pop: pop, ask: ask, paint: paint, run: run, call: function (op, d) { return C.call(op, d); }, data: function () { return st.pg[st.v]; }, test: function () { return !!st.me && st.me.mode === 'test'; },
    tx: function (k) { return st.txs[k] = st.txs[k] || C.txid(); }, done: function (k) { delete st.txs[k]; }, // 結果不明時沿用同一個交易編號
    reload: function () { st.pg = {}; return load(true); }, busy: function (p) { if (st.busy) return p; lock(true); return p.then(function (r) { lock(false); return r; }, function (e) { lock(false); throw e; }); },
    trade: function (op, d, msg) { var k = op + '|' + d.item; st.txs[k] = st.txs[k] || C.txid(); return run(op, Object.assign({ txid: st.txs[k] }, d), msg, true).then(function (r) { if (r.ok || r.server) delete st.txs[k]; return r; }); } }; // 結果不明時沿用同一個交易編號，再按一次也不會重複扣款
  window.ZGuild = { page: function (v, x) { PG[v] = x; }, quest: function (n) { if (!dot) dot = { in: true }; dot.quest = n || 0; if (st.me) st.me.quest = n || 0; badge(); }, setBonus: setBonus, bonus: bonus, lock: function (on) { fixed = on ? { b: bon } : null; },
    stats: function () { try { return JSON.parse(localStorage.getItem('zguild_stats_' + A().user()) || '{}') || {}; } catch (e) { return {}; } },
    open: open, close: close, reset: reset, refresh: refresh };
  setTimeout(refresh, 2500);
})();
