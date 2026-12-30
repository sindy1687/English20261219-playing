/* =====================================================================
   玩家信箱／公告＋雲端呼叫（遊戲首頁和 gm.html 都會載入）
   - 2026-12-30 從 teacher.js 拆出來：學生不用再下載整個 GM 後台
   - 雲端模式：cloud-config.js 填了網址 → 所有資料走 GAS（GAS/星語魔法學院雲端.gs）
   - 本機預覽：沒填網址 → 用到時才載入 teacher.js 的預覽後端（存在這個瀏覽器的 zodiac_cloud_preview）
   - window.ZCore：和 GM 後台（teacher.js）共用的小工具，teacher.js 一定要排在這個檔案後面
   ===================================================================== */
(function () {
  'use strict';
  var REWARD = { starCoin: '金幣', starGem: '星鑽', wishTicket: '星願券', starShard: '星辰碎片' };
  var REWARD_IC = { starCoin: 'assets/cg/icon-coin.png', starGem: 'assets/mail/gem.webp', wishTicket: 'assets/cg/icon-ticket.png', starShard: 'assets/cg/ic-crystal2.png' };

  var GM = !!window.ZGM;                       // gm.html：獨立的 GM 管理中心
  var GKEY = 'zodiac_gm_session';
  var GMX = {}; // teacher.js 填進來：toast、login（GM 頁面用）、local（本機預覽用）
  function url() { return (window.ZODIAC_CLOUD && window.ZODIAC_CLOUD.url) || ''; }
  function A() { return window.ASTRA; }
  function user() { return GM ? (session().username || '') : A() ? A().user() : ''; }
  function toast(t) { if (GM) return GMX.toast(t); if (A()) A().toast(t); else alert(t); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function el(id) { return document.getElementById(id); }
  function session() { try { return JSON.parse(localStorage.getItem(GM ? GKEY : 'zodiac_session') || 'null') || {}; } catch (e) { return {}; } }
  function isTeacher() { return !GM && !!(A() && A().isTeacher && A().isTeacher()); } // 遊戲裡用；GM 頁面的權限檢查在 teacher.js
  function day(s, end) { if (!s) return null; var d = new Date(String(s).replace(/\//g, '-')); if (isNaN(d)) return null; if (end) d.setHours(23, 59, 59, 999); else d.setHours(0, 0, 0, 0); return d; }
  function dstr(t) { if (!t) return '—'; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }

  /* ---------- 雲端呼叫（或本機預覽） ---------- */
  var pvLoad = null;
  function preview() { // 沒有填雲端網址時才會用到
    if (GMX.local) return Promise.resolve(GMX.local);
    return pvLoad = pvLoad || new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'js/teacher.js'; s.onload = function () { ok(GMX.local); }; s.onerror = function () { pvLoad = null; no(new Error('本機預覽載入失敗')); }; document.head.appendChild(s); });
  }
  function call(action, data) {
    var s = session(), body = Object.assign({ action: action, username: s.username || user(), token: s.token || '' }, data || {});
    if (!url()) return preview().then(function (f) { return f(body); }).then(chk);
    return fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).then(chk);
    function chk(j) {
      if (!j || !j.success) {
        var msg = (j && j.message) || '雲端回應錯誤';
        if (GM && /登入已過期/.test(msg)) { localStorage.removeItem(GKEY); setTimeout(function () { GMX.login(msg); }, 0); }
        throw new Error(msg);
      }
      return j;
    }
  }

  /* ---------- 獎勵 ---------- */
  function rwName(k) { if (REWARD[k]) return REWARD[k]; if (/^cf:\d+$/.test(k)) return rwName('card:' + k.slice(3)).replace('卡牌：', '') + '的卡牌碎片'; var cm = /^card:(\d+)$/.exec(k); if (cm) { var cd = (window.CG && CG.cardList ? CG.cardList() : []).filter(function (x) { return String(x.id) === cm[1]; })[0]; return '卡牌：' + (cd ? cd.zh : '#' + cm[1]); } var it = itemList().find(function (x) { return x.k === k; }); return it ? it.zh : k; }
  function rwIcon(k) { return REWARD_IC[k] || (window.CG && CG.itemIcon ? CG.itemIcon(k) : ''); }
  function itemList() { return window.CG && CG.itemList ? CG.itemList() : []; }
  function grant(list) {
    (list || []).forEach(function (r) {
      var n = Math.max(0, parseInt(r.n, 10) || 0); if (!n) return;
      if (REWARD[r.k]) A().wallet.add(r.k, n, '郵件獎勵');
      else if (/^card:\d+$/.test(r.k)) { if (window.CG && CG.grantCard) CG.grantCard(r.k.slice(5), n); }
      else if (/^cf:\d+$/.test(r.k)) { if (window.CG && CG.grantFrag) CG.grantFrag(r.k.slice(3), n); }
      else if (window.CG && CG.grantItem) CG.grantItem(r.k, n);
    });
  }

  /* =====================================================================
     玩家：信箱 ＋ 公告
     ===================================================================== */
  var box = { mails: [], news: [], bc: [], got: {}, tab: 'mail', sel: null, loaded: false, err: '', busy: false, chk: {}, cfGo: null };
  function stKey() { return 'zodiac_mail_' + user(); }
  function st() { var s; try { s = JSON.parse(localStorage.getItem(stKey()) || 'null'); } catch (e) { } s = s || {}; s.read = s.read || {}; s.seen = s.seen || {}; s.bcs = s.bcs || {}; return s; }
  function stSave(s) { try { localStorage.setItem(stKey(), JSON.stringify(s)); } catch (e) { } seenPush(s); }
  /* 已讀跨裝置同步：/soc/seen/{自己}/m 信件、n 公告、b 系統；只有本人能讀寫 */
  var sy = { uid: '', done: {}, off: null };
  function seenPush(s) {
    if (GM || !sy.uid || !window.ZNotify || !ZNotify.live()) return; var o = {}, n = 0;
    [['m', s.read], ['n', s.seen], ['b', s.bcs]].forEach(function (p) { Object.keys(p[1]).forEach(function (id) { var k = p[0] + '/' + id; if (sy.done[k] || n >= 200 || !/^[\w-]{1,60}$/.test(id)) return; sy.done[k] = 1; o[k] = true; n++; if (p[0] !== 'b') ZNotify.read((p[0] === 'm' ? 'ml-' : 'nw-') + id); }); });
    if (n) ZNotify.state().db.ref('soc/seen/' + sy.uid).update(o).catch(function () { });
  }
  function seenSync(z) {
    if (sy.off) sy.off(); sy = { uid: '', done: {}, off: null }; if (z.old) return; var r = z.db.ref('soc/seen/' + z.uid), f = function (x) {
      var v = x.val() || {}, s = st(), ch = false; [['m', 'read'], ['n', 'seen'], ['b', 'bcs']].forEach(function (p) { Object.keys(v[p[0]] || {}).forEach(function (id) { sy.done[p[0] + '/' + id] = 1; if (!s[p[1]][id]) { s[p[1]][id] = 1; ch = true; } }); });
      sy.uid = z.uid; stSave(s); if (ch) { badge(); if (el('mbOv') && !el('mbOv').hidden) paint(); }
    }; r.on('value', f, function () { }); sy.off = function () { r.off('value', f); };
  }
  function unread() {
    var s = st();
    return box.mails.filter(function (m) { return !s.read[m.id] || (m.rewards && m.rewards.length && !box.got[m.id]); }).length +
      box.news.filter(function (n) { return !s.seen[n.id]; }).length + bcUnread(s);
  }
  function bcUnread(s) { return box.bc.filter(function (x) { return !/^gm_/.test(x.kind) && !s.bcs[x.id]; }).length; } // GM 上線／離線的通知不算未讀
  function bcFx() { return window.ZBroadcast ? window.ZBroadcast.prefs() : { anim: true, sound: true }; }
  function gmFrom(name) { return '<span class="mb-gmfrom">' + (window.ZBroadcast ? window.ZBroadcast.crown : '👑') + esc(name) + '</span>'; }
  function badge() {
    var b = document.querySelector('[data-todo="訊息"]'); if (!b) return;
    var n = user() ? unread() : 0, dot = b.querySelector('.mb-dot');
    if (!n) { if (dot) dot.remove(); return; }
    if (!dot) { dot = document.createElement('i'); dot.className = 'mb-dot'; b.appendChild(dot); }
    dot.textContent = n > 99 ? '99+' : n;
  }
  /* 信件即時層：連上 Firebase 時信件走 soc/mail/{星語ID} 即時推送，不用再叫 inbox 掃三張表；公告＋系統通知照樣走雲端 */
  var fbMail = { ref: null, uid: '', asked: false, deny: '' };
  function fbMailSt() { return !GM && window.ZSocial && ZSocial.fbState ? ZSocial.fbState() : null; }
  function mailOff() { if (fbMail.ref) { try { fbMail.ref.off(); } catch (e) { } } fbMail.ref = null; fbMail.uid = ''; }
  function mailOn(f) {
    if (fbMail.ref && fbMail.uid === f.uid) return;
    mailOff(); fbMail.uid = f.uid; fbMail.asked = false;
    var r = f.db.ref('soc/mail/' + f.uid); fbMail.ref = r;
    r.on('value', function (s) {
      var v = s.val(), mails = [], got = {}, now = Date.now();
      if (!v && !fbMail.asked) { fbMail.asked = true; call('mailSync', {}).catch(function () { }); } // 節點還沒建：叫雲端補建，建完監聽會再觸發
      Object.keys(v || {}).forEach(function (k) {
        var m = v[k] || {};
        var e = m.end ? day(m.end, true) : null; if (e && now > e.getTime()) return; // 過期的不顯示（跟雲端 liveMails 一樣）
        m.id = k; if (m.got) got[k] = 1; mails.push(m);
      });
      var keep = el('mbOv') && !el('mbOv').hidden && box.loaded ? box.mails.map(function (m) { return m.id; }) : null;
      mails.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      box.mails = mails; box.got = got;
      if (keep) box.mails.sort(function (a, b) { var ia = keep.indexOf(a.id), ib = keep.indexOf(b.id); return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib); });
      Object.keys(box.chk || {}).forEach(function (id) { if (!box.mails.some(function (m) { return m.id === id; })) delete box.chk[id]; });
      box.loaded = true; box.err = ''; badge();
      if (el('mbOv') && !el('mbOv').hidden) paint();
    }, function () { fbMail.deny = fbMail.uid; mailOff(); refresh(); }); // 安全規則擋下（還沒貼新規則）→ 退回 inbox 模式，這次連線不再重試
  }
  function refresh() {
    var u = user(); if (!u) { box.mails = []; box.news = []; box.bc = []; box.got = {}; mailOff(); badge(); return Promise.resolve(); }
    var f = fbMailSt(); if (f && (fbMail.deny === f.uid || (f.feat && f.feat.mail === false))) f = null; // 信箱鏡像被管理員暫停時退回 inbox
    if (f) { // 即時層模式：信走 Firebase，這裡只更新公告＋系統通知
      mailOn(f);
      return call('newsIn').then(function (j) {
        if (user() !== u) return;
        box.news = (j.news || []).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
        box.bc = j.bc || []; box.err = ''; badge(); popNews();
        if (el('mbOv') && !el('mbOv').hidden) paint();
      }).catch(function (e) { box.err = e.message; badge(); if (el('mbOv') && !el('mbOv').hidden) paint(); });
    }
    mailOff();
    if (window.ZSocial && ZSocial.fbReady) ZSocial.fbReady().then(function () { if (fbMailSt()) refresh(); }); // 連線還在路上，連好就換即時層模式
    return call('inbox').then(function (j) {
      if (user() !== u) return;
      var keep = el('mbOv') && !el('mbOv').hidden && box.loaded ? box.mails.map(function (m) { return m.id; }) : null; // 信箱開著時維持目前順序，新信放最上面，不會一直跳
      box.mails = (j.mails || []).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      box.news = (j.news || []).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      box.bc = j.bc || [];
      box.got = {}; (j.got || []).forEach(function (id) { box.got[id] = 1; });
      if (keep) box.mails.sort(function (a, b) { var ia = keep.indexOf(a.id), ib = keep.indexOf(b.id); return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib); }); else sortMails();
      Object.keys(box.chk || {}).forEach(function (id) { if (!box.mails.some(function (m) { return m.id === id; })) delete box.chk[id]; });
      box.loaded = true; box.err = ''; badge(); popNews();
      if (el('mbOv') && !el('mbOv').hidden) paint();
    }).catch(function (e) { box.err = e.message; badge(); if (el('mbOv') && !el('mbOv').hidden) paint(); });
  }
  function popNews() { // 標記「登入時跳出」的公告：每則只自動跳一次
    var s = st(), n = box.news.find(function (x) { return x.pop && !s.seen[x.id]; });
    if (!n || (el('mbOv') && !el('mbOv').hidden)) return;
    openBox('news', n.id);
  }
  /* 信箱畫面（紫金魔法學院＋羊皮紙書信）：信件可勾選、全選、一鍵領取、刪除已領取、單封刪除；
     獎勵還沒領的信不能刪；刪除記在雲端「信件刪除」表（只影響自己，GM 仍看得到寄送、領取、刪除紀錄）；公告與系統通知不能刪，可以全部標為已讀 */
  var MB_IMG = 'assets/mail/';
  function hasRw(m) { return !!(m && m.rewards && m.rewards.length); }
  function canDel(m) { return !!m && (!hasRw(m) || !!box.got[m.id]); }
  function isRank(m) { return /排行/.test((m.title || '') + (m.fromName || '')); }
  function sortMails() { // 未領取獎勵 → 未讀 → 新到舊
    var s = st();
    box.mails.sort(function (a, b) {
      var ka = (hasRw(a) && !box.got[a.id] ? 0 : 2) + (s.read[a.id] ? 1 : 0), kb = (hasRw(b) && !box.got[b.id] ? 0 : 2) + (s.read[b.id] ? 1 : 0);
      return ka - kb || String(b.at).localeCompare(String(a.at));
    });
  }
  function ensureBox() {
    if (el('mbOv')) return;
    var d = document.createElement('div'); d.id = 'mbOv'; d.className = 'mb-ov'; d.hidden = true;
    d.innerHTML = '<div class="mb-box mb2" role="dialog" aria-label="星語信箱"><span class="mb-sky" aria-hidden="true"></span><header class="mb-hd"><img class="mb-hdic" src="' + MB_IMG + 'mb-env.webp" alt=""><h3><img src="' + MB_IMG + 'mb-title.webp" alt="星語信箱"></h3>' +
      '<button class="mb-x" aria-label="關閉"></button></header>' +
      '<div class="mb-tabs"><button data-t="mail"></button><button data-t="news"></button><button data-t="sys"></button></div>' +
      '<div class="mb-frame"><div class="mb-main"><div class="mb-side"><div class="mb-tools"></div><div class="mb-lcol"><div class="mb-list"></div><div class="mb-foot"></div></div></div><div class="mb-view"></div></div></div>' +
      '<span class="mb-fr" aria-hidden="true"></span><span class="mb-orn t" aria-hidden="true"></span><span class="mb-orn b" aria-hidden="true"></span>' +
      '<div class="mb-cf" hidden></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('.mb-x')) return closeBox();
      if (e.target.closest('.mb-cf-no')) return cfClose();
      if (e.target.closest('.mb-cf-ok')) { var f = box.cfGo; cfClose(); if (f) f(); return; }
      if (e.target.closest('.mb-cf')) return;
      var t = e.target.closest('[data-t]'); if (t) { box.tab = t.dataset.t; box.sel = null; box.chk = {}; return paint(); }
      if (e.target.closest('.mb-ck')) return; // 勾選框由 change 事件處理
      var it = e.target.closest('[data-id]'); if (it) { box.sel = it.dataset.id; return paint(); }
      if (e.target.closest('.mb-claim')) return claim(box.sel);
      if (e.target.closest('.mb-all')) return claimAll();
      if (e.target.closest('.mb-delone')) return delAsk([box.sel]);
      if (e.target.closest('.mb-delsel')) return delAsk(Object.keys(box.chk));
      if (e.target.closest('.mb-delgot')) return delAsk(box.mails.filter(function (m) { return hasRw(m) && box.got[m.id]; }).map(function (m) { return m.id; }), true);
      if (e.target.closest('.mb-readall')) return readAll();
    });
    d.addEventListener('keydown', function (e) { var it = e.target.closest && e.target.closest('.mb-it[data-id]'); if (it && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('.mb-ck')) { e.preventDefault(); box.sel = it.dataset.id; paint(); } });
    d.addEventListener('change', function (e) {
      var k = e.target.dataset && e.target.dataset.fx; if (k && window.ZBroadcast) return window.ZBroadcast.setPref(k, e.target.checked);
      if (e.target.dataset.ck) { if (e.target.checked) box.chk[e.target.dataset.ck] = 1; else delete box.chk[e.target.dataset.ck]; return paint(); }
      if (e.target.hasAttribute('data-ckall')) { box.chk = {}; if (e.target.checked) box.mails.forEach(function (m) { if (canDel(m)) box.chk[m.id] = 1; }); return paint(); }
    });
  }
  /* 電腦版照站長設計圖的尺寸（1881×836）排版，再依視窗等比例縮放；比較方的視窗把信箱加高，900px 以下用手機版面（不縮放） */
  function mbFit() {
    var d = el('mbOv'); if (!d || d.hidden) return;
    var w = window.innerWidth, h = window.innerHeight, b = d.querySelector('.mb-box');
    if (w <= 900) { b.style.cssText = ''; return; }
    var z = Math.min(1.5, Math.max(.62, Math.min((w - 20) / 1881, (h - 20) / 836)));
    b.style.zoom = z; b.style.setProperty('--mw', Math.min(1881, (w - 20) / z) + 'px'); b.style.setProperty('--mh', Math.min(w / h < 1.6 ? 1040 : 836, (h - 20) / z) + 'px');
  }
  window.addEventListener('resize', mbFit);
  function mbFont() { // 標題用的明體字：第一次開信箱才載入；載不到就用電腦內建的字
    if (el('mbFont')) return;
    var l = document.createElement('link'); l.id = 'mbFont'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700&display=swap'; document.head.appendChild(l);
  }
  function openBox(tab, id) { ensureBox(); mbFont(); box.tab = tab || box.tab; box.sel = id || null; box.shown = null; box.chk = {}; cfClose(); sortMails(); el('mbOv').hidden = false; mbFit(); paint(); refresh(); }
  function closeBox() { if (el('mbOv')) el('mbOv').hidden = true; badge(); }
  function cfClose() { var c = el('mbOv') && el('mbOv').querySelector('.mb-cf'); if (c) { c.hidden = true; c.innerHTML = ''; } box.cfGo = null; }
  function delAsk(ids, gotOnly) { // 刪除確認視窗
    ids = ids.filter(function (id) { return canDel(box.mails.find(function (m) { return m.id === id; })); });
    if (!ids.length) return toast(gotOnly ? '沒有已領取的信件可以刪除' : '獎勵還沒領取的信件不能刪除');
    var c = el('mbOv').querySelector('.mb-cf');
    c.innerHTML = '<div class="mb-cfbox" role="alertdialog" aria-labelledby="mbCfT"><img src="' + MB_IMG + 'mb-env.webp" alt=""><h4 id="mbCfT">確認刪除信件</h4>' +
      '<p>確定要刪除' + (ids.length > 1 ? '這 ' + ids.length + ' 封' : '這封') + (gotOnly ? '已領取的' : '') + '信件嗎？</p><small>刪除後無法復原，已領取的獎勵不受影響。</small>' +
      '<div class="mb-cfbtn"><button class="mb-cf-no">取消</button><button class="mb-cf-ok">確認刪除</button></div></div>';
    c.hidden = false; box.cfGo = function () { delMails(ids); };
    c.querySelector('.mb-cf-no').focus();
  }
  function delMails(ids) {
    if (box.busy) return; var owner = user(); box.busy = true; paint();
    call('mailDel', { ids: ids }).then(function (j) {
      if(user() !== owner)return;
      var deleted = Array.isArray(j.deleted) ? j.deleted : [], gone = {}; deleted.forEach(function (id) { gone[id] = 1; delete box.chk[id]; });
      if(window.ZNotify && ZNotify.removeMails) ZNotify.removeMails(deleted, owner);
      box.mails = box.mails.filter(function (m) { return !gone[m.id]; });
      if (gone[box.sel]) box.sel = null;
      toast('🗑 已刪除 ' + Object.keys(gone).length + ' 封信件');
    }).catch(function (e) { toast('⚠️ ' + e.message); return refresh(); })
      .then(function () { box.busy = false; paint(); });
  }
  function readAll() {
    var s = st();
    if (box.tab === 'news') box.news.forEach(function (n) { s.seen[n.id] = 1; });
    else if (box.tab === 'sys') box.bc.forEach(function (x) { s.bcs[x.id] = 1; });
    else box.mails.forEach(function (m) { s.read[m.id] = 1; });
    stSave(s); paint(); toast('✓ 已全部標為已讀');
  }
  function tabCount(t, s) {
    return t === 'mail' ? box.mails.filter(function (m) { return !s.read[m.id] || (hasRw(m) && !box.got[m.id]); }).length : t === 'sys' ? bcUnread(s) : box.news.filter(function (x) { return !s.seen[x.id]; }).length;
  }
  function mdstr(iso) { return dstr(iso).split(' ')[0]; }
  function DOT(t) { return '<i class="mb-pt' + (t ? ' on" title="' + t + '" aria-label="' + t + '"' : '"') + '></i>'; }
  function mbHead(ic, title, from, at, extra) { // 閱讀區上方：圖示＋標題、寄件者＋日期
    return '<h4>' + ic + '<span>' + esc(title || '(無標題)') + '</span></h4><div class="mb-meta"><span class="fe" aria-hidden="true"></span><span class="fr">寄件者：' + from + '</span>' + (extra || '') + '<time title="' + dstr(at) + '">' + mdstr(at) + '</time></div>';
  }
  function paint() { // 同一封信重畫（領取、勾選、背景更新）時留在原本捲到的位置；換一封信才回到最上面
    var ov = el('mbOv'); if (!ov) return;
    var p = ov.querySelector('.mb-paper'), top = p ? p.scrollTop : 0, was = box.shown;
    paintBox(ov); box.shown = box.tab + ':' + box.sel;
    p = ov.querySelector('.mb-paper'); if (p && top && was === box.shown) p.scrollTop = top;
  }
  function mbFrom(m) { return m.fromName || '老師'; } // 信件列表和內頁都用這一個
  function paintBox(ov) {
    var s = st(), tab = box.tab, sys = tab === 'sys', mail = tab === 'mail', list = mail ? box.mails : sys ? box.bc : box.news;
    box.chk = box.chk || {};
    if (!box.sel && list.length) box.sel = list[0].id;
    var cur = list.find(function (x) { return x.id === box.sel; });
    if (cur) { if (mail) s.read[cur.id] = 1; else if (sys) s.bcs[cur.id] = 1; else s.seen[cur.id] = 1; stSave(s); }
    ov.querySelectorAll('.mb-tabs button').forEach(function (b) {
      var t = b.dataset.t, n = tabCount(t, s);
      b.className = tab === t ? 'on' : ''; b.innerHTML = '<span class="ti ti-' + t + '" aria-hidden="true"></span>' + (t === 'mail' ? '信件' : t === 'sys' ? '系統' : '公告') + (n ? '<i>' + n + '</i>' : '');
    });
    var nChk = Object.keys(box.chk).length, delAble = box.mails.filter(canDel), gotN = box.mails.filter(function (m) { return hasRw(m) && box.got[m.id]; }).length;
    var canAll = box.mails.some(function (m) { return hasRw(m) && !box.got[m.id]; });
    ov.querySelector('.mb-tools').innerHTML = mail ?
      '<label class="mb-ckall"><input type="checkbox" data-ckall' + (delAble.length && nChk === delAble.length ? ' checked' : '') + (delAble.length ? '' : ' disabled') + '>全選</label><i class="mb-sep"></i>' +
      '<button class="mb-tb mb-all"' + (canAll && !box.busy ? '' : ' disabled') + '><span class="tic dl"></span>一鍵領取</button>' +
      (nChk ? '<button class="mb-tb red mb-delsel"' + (box.busy ? ' disabled' : '') + '><span class="tic tr"></span>刪除選取（' + nChk + '）</button>' :
        '<button class="mb-tb mb-delgot"' + (gotN && !box.busy ? '' : ' disabled') + '><span class="tic tr"></span>刪除已領取</button>') :
      '<button class="mb-tb mb-readall"' + (tabCount(tab, s) ? '' : ' disabled') + '>✓ 全部標為已讀</button><span class="mb-tip">' + (sys ? '系統通知保留最近 30 天' : '全服公告不能刪除，可以標記為已讀') + '</span>';
    var Zb = window.ZBroadcast;
    ov.querySelector('.mb-list').innerHTML = list.length ? list.map(function (x) {
      var on = x.id === box.sel, newish = mail ? !s.read[x.id] : sys ? (!s.bcs[x.id] && !/^gm_/.test(x.kind)) : !s.seen[x.id], st0 = '', ic;
      if (mail) {
        st0 = hasRw(x) ? (box.got[x.id] ? '<img class="mb-ok" src="' + MB_IMG + 'check.webp" alt="已領取" title="已領取">' : DOT('獎勵還沒領取')) : DOT(newish && '未讀');
        ic = '<img class="ic" src="' + MB_IMG + 'mb-env.webp" alt="">';
      } else if (sys) { ic = '<span class="ic nb sb k-' + esc(String(x.kind || 'msg').replace(/[^a-z_]/g, '')) + '">' + (Zb ? Zb.icon(x.kind) : '📡') + '</span>'; st0 = !newish && /^gm_/.test(x.kind) ? '<em class="mb-st gmk">GM</em>' : DOT(newish && '未讀'); }
      else { ic = '<span class="ic nb' + (x.pop ? ' pin' : '') + '"><span class="ti ti-news"></span></span>'; st0 = DOT(newish && '未讀'); }
      return '<div class="mb-it' + (on ? ' on' : '') + (newish ? ' new' : '') + '" data-id="' + esc(x.id) + '" role="button" tabindex="0" aria-current="' + on + '">' +
        (mail ? '<label class="mb-ck" title="' + (canDel(x) ? '勾選' : '獎勵還沒領取，不能刪除') + '"><input type="checkbox" data-ck="' + esc(x.id) + '"' + (box.chk[x.id] ? ' checked' : '') + (canDel(x) ? '' : ' disabled') + ' aria-label="勾選：' + esc(x.title || '') + '"></label>' : '') +
        ic + '<span class="tx"><b>' + (sys && x.rw ? '<em class="mb-pin gift">獎勵</em>' : '') + (!mail && !sys && x.pop ? '<em class="mb-pin">重要</em>' : '') + esc(x.title || '(無標題)') + '</b><small title="' + dstr(x.at) + '">' + mdstr(x.at) + '</small>' + (mail ? '<span class="mb-from">' + esc(mbFrom(x)) + '</span>' : '') + '</span>' + st0 + '</div>';
    }).join('') : '<p class="mb-empty"><img src="' + MB_IMG + 'mb-env.webp" alt="">' + (box.err ? '⚠️ ' + esc(box.err) : box.loaded ? (mail ? '目前沒有信件' : sys ? '目前沒有系統通知' : '目前沒有公告') : '讀取中…') + '</p>';
    ov.querySelector('.mb-foot').innerHTML = '<span class="fe" aria-hidden="true"></span>共 ' + list.length + (mail ? ' 封信件' : sys ? ' 則通知' : ' 則公告');
    var v = ov.querySelector('.mb-view');
    if (sys) { paintSysView(v, cur); badge(); return; }
    if (!cur) { v.innerHTML = '<div class="mb-none"><img src="' + MB_IMG + 'mb-env.webp" alt=""><p>點左邊的信件來閱讀</p></div>'; badge(); return; }
    if (!mail) { paintNewsView(v, cur); badge(); return; }
    var got = !!box.got[cur.id], rw = mail && hasRw(cur), gm = /^星辰管理者/.test(cur.fromName || '');
    v.innerHTML = '<div class="mb-paper" tabindex="0" role="region" aria-label="信件閱讀區">' + mbHead('<img class="tro" src="' + MB_IMG + (isRank(cur) ? 'mb-trophy' : 'mb-env') + '.webp" alt="">', cur.title, gm ? gmFrom(mbFrom(cur)) : esc(mbFrom(cur)), cur.at, cur.end ? '<span class="due">期限到 ' + esc(cur.end) + '</span>' : '') +
      '<div class="mb-body">' + esc(cur.body || '').replace(/\n/g, '<br>') + '</div>' +
      (rw ? '<div class="mb-gift"><b><span class="tic gf"></span>附件獎勵</b><div class="mb-gl' + (cur.rewards.length > 2 ? ' many' : '') + '">' + mbRw(cur.rewards) + '</div></div>' : '') +
      '<div class="mb-vf">' + (!rw ? '' : got ? '<span class="mb-done"><img src="' + MB_IMG + 'check.webp" alt="">獎勵已領取</span>' : '<button class="mb-claim"' + (box.busy ? ' disabled>領取中…' : '>領取獎勵') + '</button>') +
      '<button class="mb-delone"' + (canDel(cur) ? (box.busy ? ' disabled' : '') : ' disabled title="獎勵還沒領取，不能刪除"') + '><span class="tic tr"></span>刪除信件</button></div></div>';
    badge();
  }
  function mbRw(list) { // 附件：圖示方框＋名稱 ×數量（星鑽、金幣用設計圖的圖示）
    var own = { starGem: 'mb-gem', starCoin: 'mb-coin' };
    return (list || []).map(function (r) { var ic = own[r.k] ? MB_IMG + own[r.k] + '.webp' : rwIcon(r.k); return '<span class="mb-rw"><i class="' + (own[r.k] ? 'own' : '') + '">' + (ic ? '<img src="' + ic + '" alt="">' : '🎁') + '</i>' + esc(rwName(r.k)) + ' ×' + fmt(r.n) + '</span>'; }).join('');
  }
  function paintNewsView(v, cur) { // 公告：羊皮紙＋活動期間（全服公告不能刪除，打開就算已讀）
    var td = new Date(), today = td.getFullYear() + '-' + String(td.getMonth() + 1).padStart(2, '0') + '-' + String(td.getDate()).padStart(2, '0');
    var st1 = cur.start && today < cur.start ? ['soon', '即將開始'] : cur.end && today > cur.end ? ['over', '已結束'] : ['on', '進行中'];
    v.innerHTML = '<div class="mb-paper" tabindex="0" role="region" aria-label="信件閱讀區">' + mbHead('<span class="nb big' + (cur.pop ? ' pin' : '') + '"><span class="ti ti-news"></span></span>', cur.title, '星語魔法學院', cur.at, cur.pop ? '<em class="mb-pin">重要公告</em>' : '') +
      '<div class="mb-body">' + esc(cur.body || '').replace(/\n/g, '<br>') + '</div>' +
      (cur.start || cur.end ? '<div class="mb-gift mb-period"><b><span class="cal" aria-hidden="true"></span>活動期間</b><div class="mb-grow"><span class="mb-rw">' + esc((cur.start || '即日起').replace(/-/g, '/')) + ' ～ ' + esc((cur.end || '另行通知').replace(/-/g, '/')) + '</span><i class="mb-gsep"></i><span class="mb-pst ' + st1[0] + '">' + st1[1] + '</span></div></div>' : '') +
      '<div class="mb-vf"><span class="mb-readmark"><img src="' + MB_IMG + 'check.webp" alt="">已讀・全服公告不能刪除</span></div></div>';
  }
  var SYS_KIND = { gm_on: 'GM 上線', gm_off: 'GM 離線', gm_st: 'GM 狀態', maint: '系統維護', msg: '世界廣播', notice: '公告', reward: '獎勵發送', event: '活動', shop: '商店', summon: '召喚', guild: '公會', boss: '魔王', task: '任務' };
  function paintSysView(v, cur) { // 系統頻道：GM 降臨、世界廣播的紀錄（最近 30 天）＋本機通知設定
    var Zb = window.ZBroadcast, fx = bcFx(), k = cur ? String(cur.kind || 'msg').replace(/[^a-z_]/g, '') : '';
    var set = '<div class="mb-gift mb-bcset2"><b><span class="ti ti-sys" aria-hidden="true"></span>通知設定</b><small class="mb-only">只影響這台裝置</small><div class="mb-sw">' +
      '<label><input type="checkbox" data-fx="anim"' + (fx.anim ? ' checked' : '') + '><span class="tg"></span>魔法動畫特效</label>' +
      '<label><input type="checkbox" data-fx="sound"' + (fx.sound ? ' checked' : '') + '><span class="tg"></span>提示音效</label></div></div>';
    v.innerHTML = '<div class="mb-paper" tabindex="0" role="region" aria-label="信件閱讀區">' + (cur ? mbHead('<span class="nb big sb k-' + k + '">' + (Zb ? Zb.icon(cur.kind) : '📡') + '</span>', cur.title, cur.gm ? gmFrom('星辰管理者・' + cur.gm) : '星語魔法學院', cur.at, '<em class="mb-kind">' + esc(SYS_KIND[k] || '系統通知') + '</em>') +
      '<div class="mb-bcbody c-' + esc(cur.color || 'purple') + '">' + esc(cur.body || '').replace(/\n/g, '<br>') + '</div>' +
      (cur.rw ? '<p class="mb-rwtip"><img src="' + MB_IMG + 'mb-env.webp" alt="">這則廣播的獎勵已經寄到「信件」，記得去領取喔！</p>' : '') :
      '<div class="mb-none"><img src="' + MB_IMG + 'mb-env.webp" alt=""><p>目前沒有系統通知</p></div>') + set + '</div>';
  }
  /* 領取：先把錢包同步到雲端，再由雲端確認沒領過、把貨幣加進雲端錢包；道具在本機發放（box.busy 防止連點重複領取） */
  function claimIds(ids) {
    ids = ids.filter(function (id) { var m = box.mails.find(function (x) { return x.id === id; }); return hasRw(m) && !box.got[id]; });
    if (!ids.length || box.busy) return;
    box.busy = true; paint();
    var c = A().cloud, cloud = !!(c && c.on);
    Promise.resolve(cloud ? c.flush() : null)
      .then(function () { return call('claim', { ids: ids, wallet: A().wallet.get() }); })
      .then(function (j) {
        var s = st(); (j.claimed || []).forEach(function (id) { box.got[id] = 1; s.read[id] = 1; }); stSave(s);
        var rws = j.rewards || [];
        if (cloud && j.wallet) c.setWallet(j.wallet, j.at); // 貨幣：雲端已經加好
        grant(rws.filter(function (r) { return !(cloud && j.wallet && REWARD[r.k]); }));
        if (cloud && c.upload) c.upload('郵件獎勵'); // 道具獎勵馬上存到雲端
        var n = (j.claimed || []).length;
        if (window.AM) AM.fx('reward'); toast(n > 1 ? '🎁 已領取 ' + n + ' 封信件的獎勵' : '🎁 領取成功：' + rws.map(function (r) { return rwName(r.k) + ' ×' + fmt(r.n); }).join('、'));
      })
      .catch(function (e) { toast('⚠️ ' + e.message); return refresh(); })
      .then(function () { box.busy = false; paint(); });
  }
  function claim(id) { claimIds([id]); }
  function claimAll() { claimIds(box.mails.map(function (m) { return m.id; })); }

  /* ---------- 首頁「教師入口」：開啟獨立的 GM 管理中心（帶著目前的登入） ---------- */
  function openGm(tab) {
    tab = typeof tab === 'string' ? tab : '';
    if (!isTeacher()) return toast('只有管理員帳號可以使用');
    var s = session(); localStorage.setItem(GKEY, JSON.stringify({ username: s.username, token: s.token, role: s.username === 'teacher' ? 'super' : (localStorage.getItem('zodiac_role_' + s.username) || 'player') }));
    var w = window.open('gm.html' + (tab ? '#' + tab : ''), 'zodiac_gm'); if (!w) location.href = 'gm.html' + (tab ? '#' + tab : '');
  }

  /* ---------- 首頁按鈕與同步 ---------- */
  function teacherBtn() {
    var b = el('tcEntry');
    if (!b) { b = document.createElement('button'); b.id = 'tcEntry'; b.type = 'button'; b.className = 'edit-entry tc-entry'; b.textContent = '🛠 GM 管理中心'; b.onclick = openGm; document.body.appendChild(b); }
    var home = el('homeView'); b.hidden = !(isTeacher() && home && !home.hidden);
  }
  function sync() { teacherBtn(); if (user()) refresh(); else { box.mails = []; box.news = []; badge(); } }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (el('mbOv') && !el('mbOv').hidden) closeBox();
  });

  if (!GM) window.ZTeacher = { open: openGm, call: call }; // GM 管理中心裡由 teacher.js 提供
  if (window.ZNotify && !GM) {
    ZNotify.hook('ready', function (z) { seenSync(z); refresh(); });
    ZNotify.on(function () { if (!ZNotify.ready() && sy.off) { sy.off(); sy = { uid: '', done: {}, off: null }; } });
    ZNotify.hook('read', function (x) { var p = x.t === 'mail' ? 'read' : /^nw-/.test(x.id) ? 'seen' : '', s; if (!p || !x.ref) return; s = st(); if (s[p][x.ref]) return; s[p][x.ref] = 1; stSave(s); badge(); });
    ZNotify.hook('sys', function () { setTimeout(refresh, 500 + Math.random() * 8000); }); // 新公告：錯開時間再向雲端讀內容
  }
  window.ZInbox = { open: function (t, id) { openBox(t || 'mail', id); }, seenAll: function (t) { var s = st(); if (t === 'mail') box.mails.forEach(function (m) { s.read[m.id] = 1; }); else { box.news.forEach(function (n) { s.seen[n.id] = 1; }); box.bc.forEach(function (x) { s.bcs[x.id] = 1; }); } stSave(s); badge(); }, counts: function () { // 通知中心用
    if (!box.loaded || !user()) return null; var s = st();
    return { mailNew: box.mails.filter(function (m) { return !s.read[m.id]; }).length, mail: box.mails.filter(function (m) { return !s.read[m.id] || (m.rewards && m.rewards.length && !box.got[m.id]); }).length, news: box.news.filter(function (n) { return !s.seen[n.id]; }).length, sys: bcUnread(s), total: box.mails.length };
  } };
  if (!GM) { window.Mailbox = { open: openBox, refresh: refresh, sync: sync, count: function () { return box.loaded ? box.mails.length : -1; } }; sync(); }
  window.ZCore = { GM: GM, GKEY: GKEY, REWARD: REWARD, REWARD_IC: REWARD_IC, url: url, A: A, user: user, toast: toast, esc: esc, fmt: fmt, el: el, session: session, day: day, dstr: dstr, call: call, rwName: rwName, rwIcon: rwIcon, itemList: itemList, gm: GMX };
})();
