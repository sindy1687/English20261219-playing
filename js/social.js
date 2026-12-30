/* 星語魔法學院：星語通訊錄（好友、密語、好友邀請、封鎖）
   好友、邀請、設定在雲端後台（socInfo、friendAdd…，試算表是正式紀錄）。
   密語走 Firebase 即時層（/soc）：前端直寫訊息，對方馬上收到；雲端非同步驗證＋存檔，
   不通過的訊息會被改成「未通過審核」。Firebase 沒設定或連不上時，自動退回舊模式：全部經雲端、每 10 秒問一次。
   畫面以 1920×1080 設計，依視窗大小縮放。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  var POLL_CHAT = 10000, POLL_INFO = 30000;
  var st = { tab: 'friends', info: null, chat: null, msgs: [], since: 0, q: '', found: null, busy: false, err: '' };
  var ov = null, tChat = 0, tInfo = 0, lastBadge = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel) { return ov ? ov.querySelector(sel) : null; }
  function toast(t) { if (A().toast) A().toast(t); }
  function cloudOn() { return !!(A().cloud && A().cloud.on); }
  function api(action, data) {
    return A().cloud.api(action, data).then(function (j) { if (!j || !j.success) throw new Error((j && j.message) || '雲端沒有回應'); return j; });
  }
  function muteKey() { return 'zsoc_mute_' + (A().user && A().user()); }
  function mutes() { try { return JSON.parse(localStorage.getItem(muteKey()) || '{}') || {}; } catch (e) { return {}; } }
  function setMute(sid, on) { var m = mutes(); if (on) m[sid] = 1; else delete m[sid]; try { localStorage.setItem(muteKey(), JSON.stringify(m)); } catch (e) { } }

  /* ----- Firebase 即時層：訊息直寫 RTDB、邀請／解除好友／未讀即時推送；連不上就退回雲端輪詢 ----- */
  var N = window.ZNotify, fb = { st: 0, db: null, uid: '', dmRef: null, base: [], feat: {} };
  function pairOf(sid) { return fb.uid < sid ? fb.uid + '/' + sid : sid + '/' + fb.uid; }
  /** 連上即時層（全站共用 js/notify.js 的那一條連線，登入後就開始，不用等打開通訊錄） */
  function fbReady() { return N ? N.start() : Promise.resolve(null); }
  function live() { return !!(N && N.ready()); }
  function bind(s) { // 連線好了：接上通訊錄自己要的兩個監聽（訊號、社交設定）
    fbDrop(); fb.st = 2; fb.db = s.db; fb.uid = s.uid; fb.feat = s.feat || {}; fb.old = s.old;
    var r = s.db.ref('soc/in/' + s.uid), h = function (x) { var v = x.val(); x.ref.remove().catch(function () { }); onSignal(v); };
    r.on('child_added', h, function () { }); fb.base.push(function () { r.off('child_added', h); });
    var c = s.db.ref('soc/cfg'), g = function (x) { var v = x.val(); if (!v || !st.info) return; if (v.free !== undefined) st.info.cfg.free = !!v.free; if (v.words !== undefined) st.info.cfg.words = v.words; if (v.quiet !== undefined) st.info.cfg.quietText = v.quiet; st.info.cfg.quiet = quietNow(); paintChatHead(); };
    c.on('value', g, function () { }); fb.base.push(function () { c.off('value', g); });
    if (s.old) loadInfo(); // 後端或安全規則還沒更新：好友名單由雲端提供
    if (st.chat) dmAttach(st.chat.sid); badge();
  }
  function fbDrop() { // 換帳號、連不上：拆掉通訊錄的監聽，回到雲端輪詢
    fb.base.splice(0).forEach(function (f) { try { f(); } catch (e) { } });
    if (fb.dmRef) { try { fb.dmRef.off(); } catch (e) { } } fb = { st: 0, db: null, uid: '', dmRef: null, base: [], feat: {} };
  }
  function onSignal(v) { // 即時訊號：邀請、對方接受、被解除好友、被禁言
    if (!v || !v.t) return;
    if (v.t === 'req') { if (fb.old) toast('🔔 ' + (v.n || '同學') + ' 想加你為好友'); } // 新版後端會送正式通知（右上角卡片）
    else if (v.t === 'acc') { if (fb.old) toast('🎉 ' + (v.n || '對方') + ' 接受了你的好友邀請'); if (window.ZNotice && ZNotice.selfFriend) ZNotice.selfFriend(); }
    else if (v.t === 'cut' && st.chat && st.chat.sid === v.s) { toast('你們已經不是好友了'); st.chat = null; dmAttach(null); paintRight(); }
    if (ov && !ov.hidden) loadInfo(); else refreshBadge();
  }
  function dmAttach(sid) { // 聊天視窗開著時監聽這對好友的對話：新訊息直接進來
    if (fb.dmRef) { try { fb.dmRef.off(); } catch (e) { } fb.dmRef = null; }
    if (!sid || fb.st !== 2) return;
    var r = fb.db.ref('soc/dm/' + pairOf(sid)).orderByChild('at').limitToLast(80);
    fb.dmRef = r;
    r.on('child_added', function (s) {
      var v = s.val(); if (!v || !v.at) return;
      var dup = st.msgs.filter(function (m) { return m.id === s.key; })[0]; if (dup) { dup.at = dup.rt = +v.at; if (v.k === 'hidden') { dup.kind = 'hidden'; dup.text = v.x; } return paintMsgs(); }
      var m = { id: s.key, me: v.f === fb.uid, kind: v.k, text: v.x, at: +v.at, rt: +v.at }; // rt：即時層的時間，已讀位置只用這個算
      var pend = m.me && st.msgs.filter(function (x) { return x.pending && x.kind === m.kind && x.text === m.text; })[0];
      if (pend) { pend.id = m.id; pend.at = pend.rt = m.at; delete pend.pending; }
      else { st.msgs.push(m); st.msgs.sort(function (a, b) { return a.at - b.at; }); }
      st.since = Math.max(st.since, m.at); st.loading = false;
      paintMsgs();
    }, dmDenied);
    r.on('child_changed', function (s) { var v = s.val(); st.msgs.forEach(function (m) { if (m.id === s.key && v) { if (v.k === 'hidden') { m.kind = 'hidden'; m.text = v.x; } } }); paintMsgs(); }, dmDenied);
    r.on('child_removed', function (s) { st.msgs = st.msgs.filter(function (m) { return m.id !== s.key; }); paintMsgs(); }, dmDenied);
  }
  function dmDenied() { // 安全規則擋下（好友被解除／被封鎖）：和雲端「不是好友」一樣處理
    if (!st.chat) return;
    toast('你們已經不是好友了'); st.chat = null; dmAttach(null); paintRight(); loadInfo();
  }
  /* 已讀：聊天室開著、分頁看得到、而且捲到最新訊息，才把畫面上的訊息標成已讀；其他聊天室不受影響 */
  function seeing(sid) { var b = $('.sf-msgs'); return !!(ov && !ov.hidden && st.chat && st.chat.sid === sid && document.visibilityState === 'visible' && b && b.scrollHeight - b.scrollTop - b.clientHeight < 60); }
  var tellT = 0;
  function markSeen() {
    var c = st.chat; if (!c || !seeing(c.sid)) return; var top = 0, ids = [];
    st.msgs.forEach(function (m) { if (m.me || m.pending) return; if (m.rt > top) top = m.rt; if (!m.told) ids.push(m); });
    if (top && N) N.readChat(c.sid, top);
    if (ids.length && !tellT) tellT = setTimeout(function () { // 正式紀錄（試算表）也標已讀，等一下一起送
      tellT = 0; if (st.chat !== c) return; var L = st.msgs.filter(function (m) { return !m.me && !m.pending && !m.told; }); if (!L.length || !seeing(c.sid)) return; L.forEach(function (m) { m.told = 1; });
      api('dmPoll', { with: c.sid, since: Date.now() + 6e4, read: L.map(function (m) { return m.id; }) }).then(function () { if (lastBadge && lastBadge.by) { lastBadge.u -= lastBadge.by[c.sid] || 0; delete lastBadge.by[c.sid]; badge(); } }).catch(function () { L.forEach(function (m) { m.told = 0; }); });
    }, 1500);
  }
  document.addEventListener('visibilitychange', markSeen);
  /* 本機先檢查（和雲端 socFilter 一樣）：擋下來的訊息根本不會送到對方畫面；雲端仍會再檢查一次 */
  var SOC_BAD = ['白痴', '白癡', '智障', '去死', '幹你', '靠北', '廢物', '垃圾人', '賤', 'fuck', 'shit', 'bitch', 'asshole', 'dick'];
  function filterText(text) {
    var t = String(text).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); }).replace(/[Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); });
    var flat = t.replace(/[\s\-_.。,，*＊]/g, '').toLowerCase();
    if (/(https?:|www\.|\.(com|net|org|tw|io|me|cc|xyz|app|gg|ly|co)\b)/i.test(t) || /[\w.+-]+@[\w-]+\.\w+/.test(t) || /@[a-z0-9_.]{3,}/i.test(t)) return '訊息裡不能有網址或帳號，為了安全不能傳送';
    if (/\d[\d\s\-－()（）]{6,}\d/.test(t) || /\d{7,}/.test(flat)) return '訊息裡不能有電話號碼或一長串數字，為了安全不能傳送';
    if (/(line|賴|instagram|\big\b|facebook|\bfb\b|discord|telegram|wechat|微信|whatsapp|電話|手機號|地址|住址)/i.test(t)) return '不能在遊戲裡交換聯絡方式喔，為了安全不能傳送';
    var bad = SOC_BAD.concat(String(st.info && st.info.cfg.words || '').split(/[,，、\s]+/).filter(String));
    if (bad.some(function (w) { return flat.indexOf(String(w).toLowerCase().replace(/\s/g, '')) >= 0; })) return '訊息裡有不適當的字詞，請換個說法';
    return '';
  }
  function quietNow() { // 雲端 socQuietNow 的本機版（禁止聊天時段，週一到週五）
    var q = String(st.info && st.info.cfg.quietText || '').trim(); if (!q) return false;
    var d = new Date(), wd = d.getDay(); if (wd === 0 || wd === 6) return false;
    var hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    return q.split(/[,，、\s]+/).some(function (r) { var m = r.match(/^(\d{1,2}):(\d\d)[-~－～](\d{1,2}):(\d\d)$/); if (!m) return false; var a = ('0' + m[1]).slice(-2) + ':' + m[2], b = ('0' + m[3]).slice(-2) + ':' + m[4]; return hm >= a && hm < b; });
  }
  function socCheck(kind, text) { // 先在本機檢查：和雲端 dmSend 同一組規則，錯誤訊息一樣
    var i = st.info; if (!i) return '請稍候再試';
    var cfg = i.cfg;
    if (cfg.muted) return '老師暫停了你的密語功能';
    if (quietNow()) return '現在是上課時間，下課後再聊天吧！';
    if (!text) return '請輸入訊息';
    if (kind === 'phrase' && !i.phrases.some(function (p) { return p[0] === text; })) return '沒有這個短句';
    if (kind === 'emoji' && i.emoji.indexOf(text) < 0 && !(window.ZS && (i.stk || []).indexOf(ZS.find(text)) >= 0)) return '沒有這個表情';
    if (kind === 'text') {
      if (!cfg.free) return '老師目前只開放英文短句和表情';
      if (text.length > 100) return '訊息太長了（最多 100 個字）';
      var bad = filterText(text); if (bad) return bad;
    }
    if (+cfg.cap > 0 && +cfg.used >= +cfg.cap) return '今天的訊息已經傳到上限（' + cfg.cap + ' 則），明天再聊吧！';
    return '';
  }

  /* ----- 頭像（依角色臉部位置裁切） ----- */
  function preset(id) { var ps = (A().presets && A().presets()) || []; return ps.filter(function (p) { return p.id === id; })[0] || ps[0] || { img: 'assets/char-explorer.png' }; }
  function avatar(p, cls) {
    var fr = p.fr; var F = window.ZF && ZF.has(fr) ? ZF : null; var pr = preset(p.ch), s = 'width:250%;left:-75%;top:-6%;';
    if (pr.face) { var f = pr.face; s = 'width:' + (f[2] * 100) + '%;left:' + (50 - f[0] * f[2] * 100) + '%;top:' + (50 - f[1] * f[2] * 100 * f[3]) + '%;'; }
    return '<span class="sf-avw ' + (cls || '') + (F ? F.cls(fr) : '') + '"><span class="sf-av"><img alt="" src="' + esc(pr.img) + '" style="' + s + '"></span>' + (F ? F.img(fr) : '') + (p.online != null ? '<i class="sf-dot' + (p.online ? ' on' : '') + '" title="' + (p.online ? '在線' : '離線') + '"></i>' : '') + '</span>';
  }

  /* ----- 首頁紅點 ----- */
  function dmBadge() { // 即時層連著就用 Firebase 的未讀計數，不然用雲端算的
    var m = mutes(), n = 0;
    var c = N && N.counts(); if (c) return c.dm;
    if (lastBadge) Object.keys(lastBadge.by || {}).forEach(function (s) { if (!m[s]) n += lastBadge.by[s]; });
    return n;
  }
  function badge(b) {
    if (b) lastBadge = b;
    b = lastBadge; var el = document.getElementById('socialDot'); if (!el) return;
    var n = dmBadge() + (b ? b.r || 0 : 0);
    el.textContent = n > 99 ? '99+' : n; el.hidden = !n;
  }
  function refreshBadge() { if (!cloudOn() || !(A().user && A().user())) return; A().cloud.api('socBadge', {}).then(function (j) { if (j && j.success && j.soc) badge(j.soc); }).catch(function () { }); }

  /* ----- 畫面 ----- */
  function build() {
    ov = document.createElement('div'); ov.className = 'sf-ov'; ov.id = 'sfOv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '星語通訊錄');
    ov.innerHTML = '<div class="sf-stage">' +
      '<img class="sf-deco sf-deco-lantern" src="assets/cg/soc-lantern.png" alt=""><img class="sf-deco sf-deco-books" src="assets/cg/soc-bookstack.png" alt="">' +
      '<div class="sf-book">' +
      '<div class="sf-head"><img src="assets/cg/soc-mail.png" alt=""><h2>星語通訊錄<small>Astral Friends</small></h2><span class="sf-myid"></span><button type="button" class="sf-x" aria-label="關閉"></button></div>' +
      '<div class="sf-left"><div class="sf-tabs"></div><div class="sf-lbody"></div><button type="button" class="sf-addbtn" data-act="goadd">＋ 新增好友</button></div>' +
      '<div class="sf-right"><div class="sf-rtitle"><img src="assets/cg/soc-mail.png" alt="">星語密語</div><div class="sf-rbody"></div></div></div><div class="sf-pop" hidden></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick);
    ov.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.classList.contains('sf-in')) { e.preventDefault(); sendText(); }
      if (e.key === 'Enter' && e.target.classList.contains('sf-q')) { e.preventDefault(); search(); }
      if (e.key === 'Escape') { if (!$('.sf-pop').hidden) $('.sf-pop').hidden = true; else close(); }
    });
    ov.addEventListener('scroll', function (e) { if (e.target.classList && e.target.classList.contains('sf-msgs')) markSeen(); }, true);
    ov.addEventListener('input', function (e) { if (e.target.classList.contains('sf-filter')) { st.q = e.target.value; paintFriends(true); } });
    window.addEventListener('resize', scale);
  }
  function scale() { if (ov) ov.style.setProperty('--sf-sc', Math.min(window.innerWidth / 1920, window.innerHeight / 1080, 2 / 3)); }

  function onClick(e) {
    var sp = e.target.closest('[data-act=say]'); if (sp) { e.stopPropagation(); return say(sp.dataset.text); } // 🔊 在短句按鈕裡面：只播放、不傳送
    var t = e.target.closest('button, [data-sid]'); if (!t) { if (e.target.classList.contains('sf-pop')) $('.sf-pop').hidden = true; return; }
    if (t.classList.contains('sf-x')) return close();
    var holder = t.closest('[data-sid]'), act = t.dataset.act, sid = holder ? holder.dataset.sid : '';
    if (t.dataset.tab || act === 'goadd') { st.tab = t.dataset.tab || 'add'; if (st.tab === 'add' && !st.found) search(); return paintLeft(); }
    if (act === 'onf') { st.onOnly = t.dataset.v === '1'; return paintFriends(false); }
    if (act === 'emot') { var em = $('.sf-emo'); if (em) em.classList.toggle('hide'); return; }
    if (act === 'chat' || (!act && t.classList.contains('sf-fr'))) return openChat(sid);
    if (act === 'add') return addFriend(sid, t);
    if (act === 'yes' && window.ZNotice && ZNotice.selfFriend) ZNotice.selfFriend();
    if (act === 'yes' || act === 'no') return run('friendAnswer', { sid: sid, ok: act === 'yes' }, act === 'yes' ? '已經成為好友了！' : '已拒絕邀請');
    if (act === 'cancel') return run('friendRemove', { sid: sid }, '已取消邀請');
    if (act === 'unblock') return run('socBlock', { sid: sid, on: false }, '已解除封鎖');
    if (act === 'search') return search();
    if (act === 'copy') { try { navigator.clipboard.writeText(st.info.me.sid); toast('已複製星語 ID'); } catch (er) { } return; }
    if (act === 'phrase') return send('phrase', t.dataset.text);
    if (act === 'emoji') return send('emoji', t.dataset.text);
    if (act === 'stk') { st.stk = !st.stk; return paintQuick(); }
    if (act === 'stick') return send('emoji', ZS.text(t.dataset.v));
    if (act === 'stkshop') { close(); if (window.ZPark && ZPark.shop) ZPark.shop('s'); return; }
    if (act === 'send') return sendText();
    if (act === 'report') return reportPop(t.dataset.id);
    if (act === 'profile') return profile(st.chat);
    if (act === 'mute') { var on = !mutes()[st.chat.sid]; setMute(st.chat.sid, on); toast(on ? '已靜音：首頁不會顯示這位好友的紅點' : '已取消靜音'); badge(); return paintChatHead(); }
    if (act === 'unfriend') { if (!confirm('確定要刪除好友「' + st.chat.name + '」嗎？')) return; return run('friendRemove', { sid: st.chat.sid }, '已刪除好友').then(function () { st.chat = null; paintRight(); }); }
    if (act === 'block') { if (!confirm('封鎖「' + st.chat.name + '」？\n封鎖後對方不能再傳訊息或邀請你，你們也不再是好友。')) return; return run('socBlock', { sid: st.chat.sid, on: true }, '已封鎖').then(function () { st.chat = null; paintRight(); }); }
    if (act === 'popx') { $('.sf-pop').hidden = true; return; }
    if (act === 'doreport') return doReport(t.dataset.id);
  }
  function run(action, data, okMsg) {
    return api(action, data).then(function () { if (okMsg) toast(okMsg); return loadInfo(); }).catch(function (er) { toast(er.message); });
  }
  function say(text) {
    try { var u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.9; if (window.ZVoice) ZVoice.apply(u); speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { }
  }

  /* ----- 左頁：好友、邀請、新增、封鎖 ----- */
  function infoKey() { return 'zsoc_info_' + (A().user && A().user()); }
  function infoCache() { try { return JSON.parse(localStorage.getItem(infoKey()) || 'null'); } catch (e) { return null; } }
  function loadInfo() {
    return api('socInfo', {}).then(function (j) {
      st.info = j; st.err = ''; badge(j.badge); if (N) N.setFriends(j.friends);
      try { localStorage.setItem(infoKey(), JSON.stringify(j)); } catch (e) { }
      if (st.chat) { var f = j.friends.filter(function (x) { return x.sid === st.chat.sid; })[0]; if (f) st.chat = f; }
      if (!ov) return; paintLeft(); if (st.chat) paintChatHead(); else paintRight();
    }).catch(function (e) { st.err = e.message; if (ov) paintLeft(); });
  }
  function paintLeft() {
    var i = st.info, n = function (x) { return x ? '<i>' + x + '</i>' : ''; };
    $('.sf-myid').innerHTML = i ? '我的星語 ID：<b>' + esc(i.me.sid) + '</b><button type="button" data-act="copy" title="複製">⧉</button>' : '';
    $('.sf-tabs').innerHTML = [['friends', '我的好友', i ? i.friends.length : 0, 0], ['req', '好友邀請', 0, i ? i.inReq.length : 0], ['add', '＋新增好友', 0, 0], ['blocks', '封鎖名單', 0, 0]].map(function (x) {
      return '<button type="button" data-tab="' + x[0] + '" class="' + (st.tab === x[0] ? 'on' : '') + '">' + x[1] + (x[2] ? '<small>' + x[2] + '</small>' : '') + n(x[3]) + '</button>';
    }).join('');
    var body = $('.sf-lbody');
    if (!cloudOn()) { body.innerHTML = '<p class="sf-empty">☁️ 星語通訊錄要連上雲端才能使用</p>'; return; }
    if (!i) { body.innerHTML = st.err ? '<p class="sf-empty">⚠️ ' + esc(st.err) + '</p>' : '<div class="sf-load"><img src="assets/cg/soc-letters.png" alt=""><p>正在讀取好友名單…</p></div>'; return; }
    if (st.tab === 'friends') return paintFriends(false);
    if (st.tab === 'req') {
      body.innerHTML = '<h4>收到的邀請</h4>' + (i.inReq.length ? i.inReq.map(function (p) { return row(p, '<button type="button" class="sf-btn" data-act="yes">接受</button><button type="button" class="sf-btn ghost" data-act="no">拒絕</button>'); }).join('') : '<p class="sf-empty sm">目前沒有新的邀請</p>') +
        '<h4>我送出的邀請</h4>' + (i.outReq.length ? i.outReq.map(function (p) { return row(p, '<span class="sf-wait">等待回覆</span><button type="button" class="sf-btn ghost" data-act="cancel">取消</button>'); }).join('') : '<p class="sf-empty sm">沒有等待中的邀請</p>');
      return;
    }
    if (st.tab === 'add') {
      var f = st.found;
      body.innerHTML = '<div class="sf-search"><input class="sf-q" maxlength="16" placeholder="輸入星語 ID 或角色名稱" value="' + esc(st.sq || '') + '"><button type="button" class="sf-btn" data-act="search">搜尋</button></div>' +
        '<p class="sf-tip">' + (i.cfg.scope === 'class' ? '老師設定只能加同班同學。' : '可以加全校的同學。') + '空白搜尋會列出同班同學' + (i.me.cls ? '（' + esc(i.me.cls) + '）' : '（你還沒有分班）') + '。</p>' +
        (!f ? '' : f.busy ? '<div class="sf-spin"></div>' : f.err ? '<p class="sf-empty">⚠️ ' + esc(f.err) + '</p>' : !f.list.length ? '<p class="sf-empty sm">找不到符合的同學</p>' :
          f.list.map(function (p) {
            var r = p.rel === 'friend' ? '<span class="sf-wait">已是好友</span>' : p.rel === 'out' ? '<span class="sf-wait">已送出邀請</span>' : p.rel === 'in' ? '<button type="button" class="sf-btn" data-act="yes">接受邀請</button>' : '<button type="button" class="sf-btn" data-act="add">＋ 加好友</button>';
            return row(p, r);
          }).join(''));
      return;
    }
    body.innerHTML = i.blocks.length ? i.blocks.map(function (p) { return row(p, '<button type="button" class="sf-btn ghost" data-act="unblock">解除封鎖</button>'); }).join('') : '<p class="sf-empty sm">沒有封鎖任何人</p>';
  }
  function row(p, right, extra) {
    return '<div class="sf-row" data-sid="' + esc(p.sid) + '">' + avatar(p) + '<span class="sf-who"><b>' + esc(p.name) + '</b><small>Lv.' + (p.lv || 1) + (p.cls ? '・' + esc(p.cls) : '') + (p.title ? (window.ZT ? ' ' + ZT.tag(p.title) : '・👑 ' + esc(p.title)) : '') + '</small></span>' + (extra || '') + '<span class="sf-act">' + right + '</span></div>';
  }
  function roomOf(p) { return live() ? N.room(p.sid) : null; }
  function unOf(p) { return roomOf(p) ? N.unread(p.sid) : live() ? 0 : p.unread || 0; }
  function onOf(p) { var r = roomOf(p); return r && r.online != null ? r.online || p.online : p.online; }
  function lastOf(p) { var r = roomOf(p), a = r && r.last, b = p.last; return a && (!b || a.at >= b.at - 6e4) ? a : b || a; }
  function paintFriends(keepFocus) {
    var i = st.info, m = mutes(), q = st.q.trim().toLowerCase(), body = $('.sf-lbody');
    var L = i.friends.filter(function (p) { return (!q || p.name.toLowerCase().indexOf(q) >= 0) && (!st.onOnly || onOf(p)); }).sort(function (a, b) { var x = lastOf(a), y = lastOf(b); return (y ? y.at : 0) - (x ? x.at : 0) || (onOf(b) ? 1 : 0) - (onOf(a) ? 1 : 0) || a.name.localeCompare(b.name); }); // 最新訊息排最前面
    var list = L.map(function (p) {
      var o = onOf(p), l = lastOf(p), u = unOf(p);
      return '<button type="button" class="sf-fr' + (u ? ' un' : '') + (st.chat && st.chat.sid === p.sid ? ' on' : '') + '" data-sid="' + esc(p.sid) + '">' + avatar(Object.assign({}, p, { online: !!o })) +
        '<span class="sf-who"><b>' + esc(p.name) + '</b><small class="sf-last">' + (l ? (l.me ? '你：' : '') + esc(l.x) : 'Lv.' + p.lv + '・' + (o ? '在線' : '離線')) + '</small></span>' + (l ? '<span class="sf-tm">' + tstr(l.at) + '</span>' : '') + (m[p.sid] ? '<span class="sf-mute">🔕</span>' : '') + (u ? '<i class="sf-n">' + (u > 99 ? '99+' : u) + '</i>' : '') + '</button>';
    }).join('');
    var fl = body.querySelector('.sf-flist'); if (keepFocus && fl) { if (fl._h !== list) { fl._h = list; fl.innerHTML = list || '<p class="sf-empty sm">找不到</p>'; } return; } // 內容沒變就不重畫，避免點到一半按鈕被換掉
    body.innerHTML = '<div class="sf-frow"><span class="sf-fs"><img src="assets/cg/soc-ico-search.png" alt=""><input class="sf-filter" placeholder="搜尋好友" value="' + esc(st.q) + '"></span>' +
      '<span class="sf-fpills"><button type="button" data-act="onf" data-v="0" class="' + (st.onOnly ? '' : 'on') + '">全部</button><button type="button" data-act="onf" data-v="1" class="' + (st.onOnly ? 'on' : '') + '">在線</button></span></div>' +
      '<div class="sf-flist">' + (list || (i.friends.length ? '<p class="sf-empty sm">找不到</p>' : '<p class="sf-empty">還沒有好友<br><small>到「＋新增好友」用星語 ID 或角色名稱找同學吧！</small></p>')) + '</div>';
  }
  function search() {
    var q = $('.sf-q') ? $('.sf-q').value.trim() : ''; st.sq = q; st.found = { busy: true }; paintLeft();
    api('socSearch', { q: q }).then(function (j) { st.found = { list: j.list }; paintLeft(); }).catch(function (e) { st.found = { err: e.message }; paintLeft(); });
  }
  function addFriend(sid, btn) {
    if (btn) btn.disabled = true;
    return api('friendAdd', { sid: sid }).then(function (j) {
      if (j.friend && window.ZNotice && ZNotice.selfFriend) ZNotice.selfFriend(); // 通知中心：這位好友是自己加的
      toast(j.friend ? '你們已經是好友了！' : '已送出好友邀請，等對方同意');
      if (st.found && st.found.list) st.found.list.forEach(function (p) { if (p.sid === sid) p.rel = j.friend ? 'friend' : 'out'; });
      return loadInfo();
    }).catch(function (e) { toast(e.message); if (btn) btn.disabled = false; });
  }

  /* ----- 右頁：密語 ----- */
  function paintRight() {
    var r = $('.sf-rbody'); if (!r) return;
    if (!st.chat) {
      r.innerHTML = '<div class="sf-welcome"><img class="sf-owl" src="assets/cg/soc-owl.png" alt=""><h3>✦ 選一位好友開始聊天 ✦</h3><p>可以用英文短句、魔法表情，或自己打字。</p>' + notice() +
        '<div class="sf-inrow"><input class="sf-in" disabled placeholder="請先選擇好友"><button type="button" class="sf-ebtn" disabled aria-label="表情"><img src="assets/cg/soc-ico-smile.png" alt=""></button><button type="button" class="sf-send" disabled aria-label="傳送"><img src="assets/cg/soc-ico-send.png" alt=""></button></div></div>';
      return;
    }
    r.innerHTML = '<div class="sf-chead"></div><div class="sf-msgs" aria-live="polite"></div><div class="sf-quick"></div><div class="sf-stk" hidden></div><div class="sf-emo"></div>' +
      '<div class="sf-inrow"><input class="sf-in" maxlength="100"><button type="button" class="sf-ebtn" data-act="emot" aria-label="表情"><img src="assets/cg/soc-ico-smile.png" alt=""></button><button type="button" class="sf-send" data-act="send" aria-label="傳送"><img src="assets/cg/soc-ico-send.png" alt=""></button></div><p class="sf-foot"></p>';
    paintChatHead(); paintQuick(); paintMsgs();
  }
  function notice() { return '<div class="sf-notice"><img src="assets/cg/soc-shield.png" alt=""><div><b>安全聊天</b><p>網址、電話、Email、LINE 等聯絡方式會被擋下。若遇到不舒服的訊息，請點訊息旁的旗幟檢舉。老師只會看到被檢舉的訊息及前後幾句。</p></div></div>'; }
  function paintChatHead() {
    var c = st.chat, h = $('.sf-chead'); if (!c || !h) return; c = Object.assign({}, c, { online: !!onOf(c) });
    var m = mutes()[c.sid];
    h.innerHTML = avatar(c, 'md') + '<span class="sf-who"><b>' + esc(c.name) + ' <small>Lv.' + c.lv + '</small></b><small class="' + (c.online ? 'sf-on' : '') + '">' + (c.online ? '● 在線' : '○ 離線（上線後就會看到你的訊息）') + '</small></span>' +
      '<span class="sf-tools"><button type="button" data-act="profile">👤 查看</button><button type="button" data-act="mute">' + (m ? '🔔 取消靜音' : '🔕 靜音') + '</button><button type="button" data-act="unfriend">🗑 刪除好友</button><button type="button" data-act="block">⛔ 封鎖</button></span>';
    var i = st.info, inp = $('.sf-in'), foot = $('.sf-foot'); if (!inp || !i) return;
    var cfg = i.cfg, why = cfg.muted ? '老師暫停了你的密語功能' : cfg.quiet ? '現在是上課時間（' + cfg.quietText + '），下課後再聊天吧！' : '';
    inp.disabled = !!why || !cfg.free; inp.placeholder = why || (cfg.free ? '輸入訊息……（最多 100 字）' : '老師目前只開放英文短句和表情');
    ov.querySelectorAll('.sf-send, .sf-quick button, .sf-emo button, .sf-stk button').forEach(function (b) { b.disabled = !!why || (b.classList.contains('sf-send') && !cfg.free); });
    foot.innerHTML = (cfg.cap ? '今天還可以傳 <b>' + Math.max(0, cfg.cap - cfg.used) + '</b> 則・' : '') + '老師只會看到被檢舉的訊息';
  }
  function paintQuick() {
    var i = st.info; if (!i) return;
    $('.sf-quick').innerHTML = i.phrases.map(function (p) { return '<button type="button" data-act="phrase" data-text="' + esc(p[0]) + '" title="' + esc(p[1]) + '"><span data-act="say" data-text="' + esc(p[0]) + '" class="sf-say" role="button" aria-label="播放發音">🔊</span>' + esc(p[0]) + '<small>' + esc(p[1]) + '</small></button>'; }).join('');
    $('.sf-emo').innerHTML = i.emoji.map(function (x) { return '<button type="button" data-act="emoji" data-text="' + x + '">' + x + '</button>'; }).join('');
    var own = window.ZS && i.stk ? i.stk.filter(ZS.has) : null, on = !!(own && st.stk), sk = $('.sf-stk'); $('.sf-quick').hidden = on; sk.hidden = !on; // 雲端還沒更新時沒有 stk：不顯示貼圖按鈕
    if (own) $('.sf-emo').insertAdjacentHTML('afterbegin', '<button type="button" class="sf-stb" data-act="stk" aria-pressed="' + on + '">' + (on ? '短句' : '貼圖') + '</button>');
    if (on) sk.innerHTML = own.map(function (id) { return '<button type="button" data-act="stick" data-v="' + id + '" aria-label="傳送貼圖：' + esc(ZS.en(id)) + ' ' + ZS.zh(id) + '">' + ZS.img(id) + '<b>' + esc(ZS.en(id)) + '</b></button>'; }).join('') + '<button type="button" class="more" data-act="stkshop">' + (own.length ? '換更多貼圖' : '你還沒有貼圖<br>到遊樂園用遊樂幣兌換') + '</button>';
    paintChatHead();
  }
  function tstr(t) { var d = new Date(t), now = new Date(), hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); return d.toDateString() === now.toDateString() ? hm : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm; }
  function phraseZh(text) { var p = ((st.info || {}).phrases || []).filter(function (x) { return x[0] === text; })[0]; return p ? p[1] : ''; }
  function paintMsgs() {
    var box = $('.sf-msgs'); if (!box) return;
    var atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    if (!st.msgs.length) { box.innerHTML = st.loading ? '<div class="sf-spin"></div>' : '<p class="sf-empty sm">還沒有訊息，傳一句 Hello! 打招呼吧 👋</p>'; return; }
    var last = '';
    box.innerHTML = st.msgs.map(function (m) {
      var day = new Date(m.at).toDateString(), sep = day !== last ? '<div class="sf-day">' + (new Date(m.at).getMonth() + 1) + '/' + new Date(m.at).getDate() + '</div>' : ''; last = day;
      var sk = m.kind === 'emoji' && window.ZS ? ZS.find(m.text) : '', body = sk ? ZS.img(sk) + '<span class="sf-skt">' + esc(ZS.en(sk)) + '<button type="button" class="sf-say2" data-act="say" data-text="' + esc(ZS.en(sk)) + '" aria-label="播放發音">🔊</button><small class="sf-zh">' + ZS.zh(sk) + '</small></span>' : m.kind === 'emoji' ? '<span class="sf-big">' + esc(m.text) + '</span>' : m.kind === 'hidden' ? '<em>' + esc(m.text) + '</em>' :
        esc(m.text) + (m.kind === 'phrase' ? '<button type="button" class="sf-say2" data-act="say" data-text="' + esc(m.text) + '" aria-label="播放發音">🔊</button><small class="sf-zh">' + esc(phraseZh(m.text)) + '</small>' : '');
      return sep + '<div class="sf-msg ' + (m.me ? 'me' : 'them') + (m.pending ? ' pending' : '') + '"><div class="sf-bub' + (sk ? ' sk' : '') + '">' + body + '</div><span class="sf-time">' + tstr(m.at) +
        (!m.me && m.kind !== 'hidden' ? '<button type="button" class="sf-rep" data-act="report" data-id="' + esc(m.id) + '" title="檢舉這則訊息">⚑</button>' : '') + '</span></div>';
    }).join('');
    if (atBottom || st.scrollDown) { box.scrollTop = box.scrollHeight; st.scrollDown = false; }
    markSeen();
  }
  function openChat(sid) {
    var f = (st.info.friends || []).filter(function (x) { return x.sid === sid; })[0]; if (!f) return;
    st.chat = f; st.msgs = []; st.since = 0; st.loading = true; st.scrollDown = true;
    paintFriends(false); paintRight(); pollChat();
    fbReady().then(function () { if (st.chat && st.chat.sid === sid) dmAttach(sid); });
  }
  function pollChat() {
    clearTimeout(tChat); var c = st.chat; if (!c || !ov || ov.hidden) return;
    var tell = seeing(c.sid) ? st.msgs.filter(function (m) { return !m.me && !m.pending && !m.told; }) : []; tell.forEach(function (m) { m.told = 1; });
    api('dmPoll', { with: c.sid, since: live() && st.msgs.length ? Math.max(0, st.since - 1) : st.since, read: tell.map(function (m) { return m.id; }) }).then(function (j) {
      if (st.chat !== c) return;
      st.loading = false;
      if (j.msgs.length) {
        var have = {}; st.msgs.forEach(function (m) { if (!m.pending) have[m.id] = 1; });
        st.msgs = st.msgs.filter(function (m) { return !m.pending || live(); }).concat(j.msgs.filter(function (m) { return !have[m.id]; })).sort(function (a, b) { return a.at - b.at; });
        st.since = j.msgs[j.msgs.length - 1].at;
      }
      if (c.online !== j.online) { c.online = j.online; paintChatHead(); }
      if (c.unread) { c.unread = 0; if (st.tab === 'friends') paintFriends(true); }
      if (!j.friend) { toast('你們已經不是好友了'); st.chat = null; dmAttach(null); loadInfo(); return; }
      paintMsgs();
    }).catch(function (e) { st.loading = false; paintMsgs(); if (/找不到/.test(e.message)) { st.chat = null; paintRight(); } })
      .then(function () { if (st.chat === c) tChat = setTimeout(pollChat, live() ? 120000 : document.hidden ? POLL_CHAT * 3 : POLL_CHAT); }); // 即時層連著時輪詢只是備援，兩分鐘一次
  }
  function sendText() { var inp = $('.sf-in'); if (!inp || inp.disabled) return; var t = inp.value.trim(); if (!t) return; send('text', t, inp); }
  function send(kind, text, inp) {
    var c = st.chat; if (!c || st.sending) return;
    var bad = socCheck(kind, text); if (bad) return toast(bad);
    st.sending = true;
    var tmp = { id: 'tmp' + Date.now(), me: true, kind: kind, text: text, at: Date.now(), pending: true }; st.msgs.push(tmp); st.scrollDown = true; paintMsgs();
    var done = function () { st.sending = false; };
    if (fb.st === 2) { // 即時即時層：訊息直寫 Firebase，對方馬上收到；雲端在背景驗證＋存檔（不通過會把那則改成「未通過審核」）
      var TS = window.firebase.database.ServerValue.TIMESTAMP, key = fb.db.ref('soc/dm/' + pairOf(c.sid)).push().key, o = {};
      o['dm/' + pairOf(c.sid) + '/' + key] = { f: fb.uid, k: kind, x: text, at: TS };
      fb.db.ref('soc').update(o).then(function () {
        var i = st.msgs.indexOf(tmp); if (i >= 0) { st.msgs[i].id = key; delete st.msgs[i].pending; }
        if (inp) inp.value = ''; paintMsgs();
        if (st.info) { st.info.cfg.used++; paintChatHead(); } // 先扣額度，雲端回來再校正
        store({ id: key, to: c.sid, kind: kind, text: text }).then(  // 對方直接監聽這個聊天室，未讀由對方自己算，這裡不寫別人的節點
          function (j) {
          if (st.info) { st.info.cfg.used = j.used; paintChatHead(); }
        }).catch(function (e) { toast(e.message); });
      }).catch(function (e) {
        st.msgs = st.msgs.filter(function (m) { return m !== tmp; }); paintMsgs();
        toast(/PERMISSION/i.test(String(e && (e.code || e.message))) ? '訊息沒有傳出去：可能已經不是好友，或被老師暫停密語' : '傳送失敗：' + (e && e.message || e));
        loadInfo();
      }).then(done);
    } else { // 備援模式：整包給雲端，照常每 10 秒問新訊息
      api('dmSend', { to: c.sid, kind: kind, text: text }).then(function (j) {
        st.msgs = st.msgs.filter(function (m) { return m !== tmp; }).concat([j.msg]); st.since = Math.max(st.since, j.msg.at);
        if (inp) inp.value = '';
        if (st.info) { st.info.cfg.used = j.used; paintChatHead(); }
        paintMsgs();
      }).catch(function (e) { st.msgs = st.msgs.filter(function (m) { return m !== tmp; }); paintMsgs(); toast(e.message); })
        .then(done);
    }
  }
  /* 正式存檔排隊送：後端規定兩則要隔 1 秒，連續傳送時一則一則送；回應遺失用同一個編號重送，不會存兩次 */
  var line = Promise.resolve();
  function store(d) {
    var go = function (n) { return api('dmSend', d).catch(function (e) { if (n >= 3 || !/傳太快|逾時|lock|忙|連線|fetch|network|沒有回應/i.test(e.message)) throw e; return new Promise(function (r) { setTimeout(r, 1500 * (n + 1)); }).then(function () { return go(n + 1); }); }); };
    var p = line.then(function () { return go(0); }); line = p.catch(function () { }).then(function () { return new Promise(function (r) { setTimeout(r, 1100); }); }); return p;
  }
  function reportPop(id) {
    var p = $('.sf-pop');
    p.innerHTML = '<div class="sf-pbox"><h3>⚑ 檢舉這則訊息</h3><p>老師會看到這則訊息和前後幾句，對方不會知道是誰檢舉的。</p>' +
      ['說了不禮貌的話', '一直傳訊息騷擾我', '跟我要聯絡方式或照片', '其他讓我不舒服的事'].map(function (r, k) { return '<label><input type="radio" name="sfr" value="' + r + '"' + (k ? '' : ' checked') + '> ' + r + '</label>'; }).join('') +
      '<div class="sf-pbtn"><button type="button" class="sf-btn ghost" data-act="popx">取消</button><button type="button" class="sf-btn danger" data-act="doreport" data-id="' + esc(id) + '">送出檢舉</button></div></div>';
    p.hidden = false;
  }
  function doReport(id) {
    var r = (ov.querySelector('input[name=sfr]:checked') || {}).value;
    api('dmReport', { id: id, reason: r, peer: st.chat ? st.chat.sid : '' }).then(function (j) { toast(j.dup ? '這則訊息已經檢舉過了' : '已送出檢舉，謝謝你告訴老師'); $('.sf-pop').hidden = true; }).catch(function (e) { toast(e.message); });
  }
  function profile(p) {
    if (!p) return; var pop = $('.sf-pop');
    pop.innerHTML = '<div class="sf-pbox sf-prof"><button type="button" class="sf-px" data-act="popx" aria-label="關閉">✕</button>' + avatar({ ch: p.ch, fr: p.fr }, 'xl') + '<h3>' + esc(p.name) + '</h3>' +
      (p.title ? (window.ZT ? ZT.tag(p.title, 'sf-ttl') : '<span class="sf-ttl">👑 ' + esc(p.title) + '</span>') : '') + '<p>Lv.' + p.lv + (p.cls ? '・' + esc(p.cls) : '') + '・星語 ID ' + esc(p.sid) + '</p><p class="' + (p.online ? 'sf-on' : '') + '">' + (p.online ? '● 在線' : '○ 離線') + '</p></div>';
    pop.hidden = false;
  }

  /* ----- 開關 ----- */
  function open(tab) {
    if (!ov) build();
    scale(); ov.hidden = false; $('.sf-pop').hidden = true;
    if (tab) st.tab = tab;
    if (!st.info) st.info = infoCache(); // 先用上次的名單墊底，雲端回來再更新
    paintLeft(); paintRight();
    if (!cloudOn()) return;
    loadInfo();
    clearInterval(tInfo); tInfo = setInterval(function () { if (!document.hidden) loadInfo(); }, POLL_INFO);
    fbReady();
    if (st.chat) { pollChat(); fbReady().then(function () { if (st.chat) dmAttach(st.chat.sid); }); }
  }
  function close() { if (ov) ov.hidden = true; clearInterval(tInfo); clearTimeout(tChat); dmAttach(null); badge(); }
  function addBySid(sid) { // 從排行榜加好友
    if (!cloudOn()) return toast('要連上雲端才能加好友');
    return api('friendAdd', { sid: sid }).then(function (j) { if (j.friend && window.ZNotice && ZNotice.selfFriend) ZNotice.selfFriend(); toast(j.friend ? '你們已經是好友了！' : '已送出好友邀請，等對方同意'); if (ov && !ov.hidden) loadInfo(); }).catch(function (e) { toast(e.message); });
  }
  function chatWith(sid) { // 從在線名單密語：打開好友聊天（只能跟好友密語）
    open('friends'); if (!cloudOn()) return;
    return loadInfo().then(function () { if (!st.info) return; if ((st.info.friends || []).some(function (x) { return x.sid === sid; })) openChat(sid); else toast('要先成為好友才能密語'); });
  }
  function reset() { if (N && N.state() && N.state().user === (A().user && A().user())) return badge(); // 同一位玩家重新整理首頁：連線和監聽照舊
    if (N) N.stop(); st = { tab: 'friends', info: null, chat: null, msgs: [], since: 0, q: '', found: null }; lastBadge = null; fbDrop(); close(); badge(); }
  function counts() { var b = lastBadge; if (!b && !live()) return null; return { req: (b && b.r) || 0, dm: dmBadge(), f: b ? b.f : 0 }; } // 通知中心用
  window.ZSocial = { open: open, close: close, badge: badge, refreshBadge: refreshBadge, addFriend: addBySid, chat: chatWith, reset: reset, counts: counts,
    fbReady: fbReady, unread: function () { return dmBadge(); }, fbState: function () { return live() ? { db: N.state().db, uid: N.state().uid, feat: N.state().feat || {} } : null; } }; // fbState 給信箱即時層用（soc/mail/{uid}）
  if (N) { N.hook('ready', bind); N.hook('seeing', seeing); N.hook('filter', filterText); N.on(function () { if (!N.ready() && fb.st) fbDrop(); badge(); if (ov && !ov.hidden && st.info) { if (st.tab === 'friends') paintFriends(true); if (st.chat) headOn(); } }); }
  var hOn = null; function headOn() { var o = !!onOf(st.chat); if (o !== hOn) { hOn = o; paintChatHead(); } }
  setTimeout(function () { refreshBadge(); fbReady(); }, 1500);
})();
