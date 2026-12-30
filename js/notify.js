/* 星語通知：全站共用的即時監聽、未讀數、右上角通知卡片、提示音與勿擾模式。
 * 登入後就開始監聽，一個分頁只有一組（換畫面不會重複建立），登出全部清除。首頁、咖啡館、星語大陸共用這個檔案。
 *   私人訊息　監聽自己的每個聊天室 /soc/dm（和通訊錄同一份資料）；未讀＝「我讀到哪裡」/soc/rd 之後、對方傳來的訊息，用訊息編號算，不會重複加
 *   其他通知　/soc/nt/{自己}（只有後端能寫）；已讀記在 /soc/ntr/{自己}，跨裝置同步
 *   歷史紀錄　Firestore notices/{自己}/items
 * 沒有設定 Firebase 或連不上時 on() 會是 false，各功能照原本的方式每分鐘同步。 */
window.ZNotify = (function () {
  'use strict';
  var W = window, D = document, TYPE = { dm: ['💌', '私人訊息'], friend: ['🤝', '好友'], game: ['🎮', '遊戲邀請'], guild: ['🛡️', '公會'], mail: ['✉️', '信箱'], sys: ['📢', '系統'] }, MAXR = 100;
  var S = null, gen = 0, subs = [], cards = [], retryT = 0, fails = 0, emitT = 0, handlers = {}, BASE = /\/(cafe|world)\/[^/]*$/.test(location.pathname) ? '../' : '';
  function A() { return W.ASTRA || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lj(k, d, st) { try { return JSON.parse((st || localStorage).getItem(k) || 'null') || d; } catch (e) { return d; } }
  function ls(k, v, st) { try { (st || localStorage).setItem(k, JSON.stringify(v)); } catch (e) { } }
  function ses() { var s = lj('zodiac_session', null); return s && s.token && s.username ? s : null; }
  function user() { if (A()) return (A().cloud && A().cloud.on && A().user && A().user() && !(A().isTeacher && A().isTeacher())) ? A().user() : ''; var s = ses(); return s ? s.username : ''; }
  function api(action, data) {
    if (A()) return A().cloud.api(action, data || {}).then(bad);
    var s = ses(), u = (W.ZODIAC_CLOUD || {}).url; if (!s || !u) return Promise.reject(new Error('還沒登入'));
    return fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({}, data || {}, { action: action, username: s.username, token: s.token })) }).then(function (r) { return r.json(); }).then(bad);
  }
  function bad(j) { if (!j || !j.success) throw new Error((j && j.message) || '雲端沒有回應'); return j; }
  function say(t) { if (A() && A().toast) return A().toast(t); note(t); }
  function note(t) { var d = D.createElement('div'); d.className = 'zf-note'; d.setAttribute('role', 'status'); d.textContent = t; box().appendChild(d); setTimeout(function () { d.remove(); }, 3500); }
  function now() { return Date.now() + (S ? S.off : 0); }

  /* ---------- 設定：勿擾、各類提示音（存在這台裝置）；音量用全站音訊設定（js/audio.js） ---------- */
  function pkey() { return 'zntf_pref_' + user(); }
  function prefs() { var p = lj(pkey(), {}); return { dnd: !!p.dnd, snd: Object.assign({ dm: true, game: true, friend: true, guild: true, mail: true, sys: true }, p.snd) }; }
  function setPref(k, v) { var p = prefs(); if (k === 'dnd') p.dnd = !!v; else p.snd[k] = !!v; ls(pkey(), p); if (k === 'dnd' && v) cards.slice().forEach(function (c) { if (c.x.t !== 'game') drop(c); }); emit(); }
  function shown(e) { return !!(e && e.getClientRects().length); }
  function quiz() { return W.ZNotifyQuiz ? !!W.ZNotifyQuiz() : ['#zlPr[data-quiz="1"]', '.zr-q', '.za-qz', '.gd-q'].some(function (q) { return shown(D.querySelector(q)); }); } // 正式測驗、小測驗、閱讀與有聲書測驗、知識捐獻

  /* ---------- 連線 ---------- */
  function start() { // 可以重複呼叫：同一位玩家已經在連線就直接用同一組
    var u = user(); if (S && S.user === u) return S.p; stop(); if (!u) return Promise.resolve(null);
    var my = ++gen, s = S = { user: u, on: false, off: 0, t0: Date.now(), uid: '', db: null, base: [], fr: {}, room: {}, rd: lj('zntf_rd_' + u, {}), nt: {}, ntr: {}, deletedMail: lj('zntf_mdel_' + u, {}), old: false, net: false };
    s.p = Promise.resolve().then(function () {
      var C = W.ZODIAC_CLOUD || {}; if (!W.ZFB || !C.rtdb || !C.firebase) throw Object.assign(new Error('Firebase 還沒有設定'), { off: true });
      return ZFB.go(api);
    }).then(function (z) {
      if (my !== gen) return null; if (z.claims.soc !== true) throw new Error('通訊錄即時層目前暫停中');
      s.uid = z.uid; s.db = z.db; s.feat = z.feat || {}; s.old = !s.feat.nt; return listen(s).then(function () { if (my !== gen) return null; s.on = true; fails = 0; emit(); (handlers.ready || []).forEach(function (f) { f(s); }); return s; });
    }).catch(function (e) {
      if (my !== gen) return null; if (/管理員|還沒有設定|星語 ID|未知的動作/.test(e.message || '')) e.off = true; // 這個帳號或這個網站本來就不能用：不用一直重試
      if (W.console) console.warn('[星語通知]', e && (e.code || e.message) || e); free(s); S = null; emit();
      if (!e.off) { clearTimeout(retryT); retryT = setTimeout(start, Math.min(300000, 15000 * Math.pow(2, fails++))); } return null; // 連不上：15 秒、30 秒…最多每 5 分鐘再試
    });
    return s.p;
  }
  function free(s) { s.base.splice(0).forEach(function (f) { try { f(); } catch (e) { } }); Object.keys(s.room).forEach(function (k) { detach(s, k); }); }
  function stop() { gen++; clearTimeout(retryT); fails = 0; if (S) { alive(); free(S); } S = null; cards.slice().forEach(drop); emit(); } // 登出、換帳號：全部清掉
  function on(s, r, ev, f, err) { r.on(ev, f, err || function () { }); s.base.push(function () { r.off(ev, f); }); }
  function once(r) { return r.once('value').then(function (x) { return x.val(); }); }
  function listen(s) {
    var db = s.db, me = s.uid, TS = W.firebase.database.ServerValue.TIMESTAMP, pr = db.ref('presence/' + me);
    var here = function () { try { pr.onDisconnect().remove(); pr.set(TS).catch(function () { }); } catch (e) { } };
    on(s, db.ref('.info/serverTimeOffset'), 'value', function (x) { s.off = +x.val() || 0; });
    on(s, db.ref('.info/connected'), 'value', function (x) { s.net = x.val() === true; if (s.net) here(); emit(); }); // 斷線後重新連上：重新標示在線，漏掉的訊息由 Firebase 自動補送
    on(s, pr, 'value', function (x) { if (x.val() === null && s.net) here(); }); // 同一個帳號關掉其中一個分頁時，其他分頁把在線補回來
    s.base.push(function () { try { pr.onDisconnect().cancel(); pr.remove().catch(function () { }); } catch (e) { } });
    if (W.ZRT && ZRT.useDb) { ZRT.useDb(db); s.base.push(function () { ZRT.useDb(null); }); } // 公開快照改走同一條連線，一位玩家只佔一個名額
    return once(db.ref('soc/rd/' + me)).catch(function () { return null; }).then(function (v) {
      Object.keys(v || {}).forEach(function (k) { s.rd[k] = Math.max(+s.rd[k] || 0, +v[k] || 0); });
      if (s.rd._v) return; return once(db.ref('soc/un/' + me)).catch(function () { return null; }).then(function (un) { s.mig = un || {}; }); // 第一次使用新版：沿用原本的未讀數，舊訊息不會全部變成未讀
    }).then(function () {
      if (s.old) return; // 後端還沒更新：只用原本的聊天室，好友名單由通訊錄提供
      var rd = db.ref('soc/rd/' + me), f = function (x) { var v = +x.val() || 0; if (v > (+s.rd[x.key] || 0)) { s.rd[x.key] = v; keepRd(s); clearDm(s, x.key); emit(); } };
      on(s, rd, 'child_added', f); on(s, rd, 'child_changed', f); // 其他裝置讀過了：這裡的紅點也消失
      return new Promise(function (ok) {
        var fr = db.ref('soc/fr/' + me), first = true, add = function (x) { friend(s, x.key, x.val()); };
        var deny = function () { s.old = true; if (first) { first = false; ok(); } }; // 安全規則還沒更新
        fr.once('value', function (x) { if (!first) return; first = false; x.forEach(function (c) { friend(s, c.key, c.val()); }); s.mig = null; if (!s.rd._v) mark(s, '_v', now()); ok(); }, deny).catch(function () { });
        on(s, fr, 'child_added', add, deny); on(s, fr, 'child_changed', add); on(s, fr, 'child_removed', function (x) { delete s.fr[x.key]; detach(s, x.key); emit(); });
        var q = db.ref('soc/nt/' + me).orderByChild('at').limitToLast(MAXR), rr = db.ref('soc/ntr/' + me);
        var deleted = db.ref('soc/seen/' + me + '/d');
        on(s, deleted, 'value', function(x){ if(S===s) removeMails(Object.keys(x.val() || {})); });
        Promise.all([once(rr).catch(function () { return null; }), once(deleted).catch(function(){return null;}), api('mailDeleted').catch(function(){return null;})]).then(function (values) {
          if (S !== s) return; removeMails(Object.keys(values[1] || {}).concat(values[2] && values[2].deleted || [])); var r = values[0];
          Object.keys(r || {}).forEach(function (k) { s.ntr[k] = 1; }); if (S !== s) return;
          on(s, rr, 'child_added', function (x) { if (s.ntr[x.key]) return; s.ntr[x.key] = 1; cards.slice().forEach(function (c) { if (c.x.id === x.key) drop(c); }); emit(); });
          var got = function (x) { var v = x.val(); if (!v || !TYPE[v.t]) return; v.id = x.key; if(hidden(v))return; var fresh = !s.nt[x.key]; s.nt[x.key] = v; emit(); if (!fresh) cards.forEach(function (c) { if (c.x.id === x.key) Object.assign(c.x, v); }); if (fresh) { (handlers[v.t] || []).forEach(function (f) { try { f(v); } catch (e) { } }); if (!s.ntr[x.key]) pop(v); } };
          on(s, q, 'child_added', got); on(s, q, 'child_changed', got); on(s, q, 'child_removed', function (x) { delete s.nt[x.key]; cards.slice().forEach(function(c){if(c.x.id===x.key)drop(c);}); emit(); });
        });
      });
    });
  }
  function keepRd(s) { ls('zntf_rd_' + s.user, s.rd); }

  /* ---------- 聊天室 ---------- */
  function pair(s, sid) { return s.uid < sid ? s.uid + '/' + sid : sid + '/' + s.uid; }
  function friend(s, sid, p) { s.fr[sid] = Object.assign(s.fr[sid] || {}, p || {}); if (!s.room[sid]) attach(s, sid); emit(); }
  function setFriends(L) { if (!S || !S.on || !S.old) return; var h = {}; L.forEach(function (p) { h[p.sid] = 1; friend(S, p.sid, { n: p.name, ch: p.ch, lv: p.lv }); }); Object.keys(S.fr).forEach(function (k) { if (!h[k]) { delete S.fr[k]; detach(S, k); } }); }
  function attach(s, sid) {
    var ref = s.db.ref('soc/dm/' + pair(s, sid)), by = ref.orderByChild('at'), r = s.room[sid] = { m: {}, last: null, online: false, offs: [] }, L = r.offs;
    var add = function (q, ev, f) { q.on(ev, f, function () { if (s.room[sid] === r) detach(s, sid); }); L.push(function () { q.off(ev, f); }); };
    var last = function (x) { var v = x.val(); if (v && v.at && (!r.last || v.at >= r.last.at)) { r.last = { id: x.key, me: v.f === s.uid, k: v.k, x: v.x, at: +v.at }; emit(); } };
    var q1 = by.limitToLast(1); add(q1, 'child_added', last); add(q1, 'child_changed', last);
    var go = function () {
      if (s.room[sid] !== r) return; var q2 = by.startAt((+s.rd[sid] || 0) + 1).limitToLast(MAXR);
      add(q2, 'child_added', function (x) { var v = x.val(); if (!v || v.f !== sid || v.k === 'hidden' || r.m[x.key]) return; r.m[x.key] = +v.at; emit(); if (v.at > (+s.rd[sid] || 0)) onDm(s, sid, x.key, v); });
      add(q2, 'child_changed', function (x) { var v = x.val(); if (v && v.k === 'hidden') { delete r.m[x.key]; cards.slice().forEach(function (c) { if (c.x.t === 'dm' && c.x.mid === x.key) drop(c); }); emit(); } }); // 沒有通過審核：未讀和卡片一起收回
    };
    if (s.mig && !s.rd[sid]) { // 換到新版的第一次：最後 k 則算未讀，其他都算讀過
      var k = +(s.mig[sid] && s.mig[sid].n) || 0;
      by.limitToLast(MAXR).once('value', function (x) { var T = []; x.forEach(function (c) { var v = c.val(); if (v.f === sid) T.push(+v.at); }); var t = !k ? (T[T.length - 1] || 0) : T.length > k ? T[T.length - k - 1] : 0; if (t) mark(s, sid, t); go(); }, function () { }).catch(function () { });
    } else go();
    var p = s.db.ref('presence/' + sid), pf = function (x) { r.online = x.val() !== null; emit(); }; p.on('value', pf, function () { r.online = null; }); L.push(function () { p.off('value', pf); });
  }
  function detach(s, sid) { var r = s.room[sid]; if (!r) return; delete s.room[sid]; r.offs.splice(0).forEach(function (f) { try { f(); } catch (e) { } }); clearDm(s, sid); }
  function unread(sid) { var r = S && S.room[sid], t = S && +S.rd[sid] || 0; return r ? Object.keys(r.m).filter(function (k) { return r.m[k] > t; }).length : 0; }
  function mark(s, k, at) { if (!(at > (+s.rd[k] || 0))) return false; s.rd[k] = at; keepRd(s); s.db.ref('soc/rd/' + s.uid + '/' + k).set(k === '_v' ? W.firebase.database.ServerValue.TIMESTAMP : at).catch(function () { }); return true; }
  /** 這個聊天室讀到 at 為止（只有畫面上真的看到的訊息才呼叫） */
  function readChat(sid, at) { if (S && S.on && mark(S, sid, +at)) { if (!unread(sid)) clearDm(S, sid); emit(); } }
  function clearDm(s, sid) { cards.slice().forEach(function (c) { if (c.x.t === 'dm' && c.x.s === sid) drop(c); }); }
  function onDm(s, sid, id, v) {
    if (handlers.seeing && handlers.seeing.some(function (f) { return f(sid); })) return; // 正在看這個聊天室
    var p = s.fr[sid] || {}, ok = !handlers.filter || !handlers.filter[0](v.x); pop({ id: 'dm-' + id, mid: id, t: 'dm', s: sid, n: p.n || '好友', ch: p.ch, x: v.k !== 'text' || ok ? v.x : '傳來一則新訊息', at: +v.at });
  }

  /* ---------- 未讀數、清單 ---------- */
  function expired(x) { return x.t === 'game' && x.exp && now() > x.exp; }
  function hidden(x) { var id = x && x.t === 'mail' && (x.ref || /^ml-/.test(x.id || '') && x.id.slice(3)); return !!(id && S && S.deletedMail && S.deletedMail[id]); }
  function removeMails(ids, owner) { // 只由後端確認刪除成功或伺服器刪除記錄呼叫
    if(!S || owner && S.user !== owner)return; var s=S; s.deletedMail=s.deletedMail||{};
    [].concat(ids || []).forEach(function(id){if(typeof id==='string' && /^[\w-]{1,60}$/.test(id))s.deletedMail[id]=1;});
    Object.keys(s.nt).forEach(function(id){if(hidden(s.nt[id]))delete s.nt[id];});
    cards.slice().forEach(function(c){if(hidden(c.x))drop(c);});
    ls('zntf_mdel_' + s.user,s.deletedMail); emit();
  }
  function isRead(x) { return !S || !!S.ntr[x.id] || expired(x); }
  function counts() {
    if (!S || !S.on) return null; var o = { dm: 0, friend: 0, game: 0, guild: 0, mail: 0, sys: 0 }, mu = lj('zsoc_mute_' + S.user, {});
    Object.keys(S.room).forEach(function (k) { if (!mu[k]) o.dm += unread(k); }); Object.keys(S.nt).forEach(function (k) { if (!hidden(S.nt[k]) && !isRead(S.nt[k])) o[S.nt[k].t]++; }); return o;
  }
  function list(t) { // 新到舊；私人訊息每位好友一列
    if (!S || !S.on) return []; var L = [];
    if (!t || t === 'dm') Object.keys(S.room).forEach(function (k) { var r = S.room[k], p = S.fr[k] || {}; if (r.last) L.push({ id: 'dm:' + k, t: 'dm', s: k, n: p.n || '好友', ch: p.ch, x: (r.last.me ? '你：' : '') + r.last.x, at: r.last.at, u: unread(k), read: !unread(k) }); });
    Object.keys(S.nt).forEach(function (k) { var x = S.nt[k]; if (!hidden(x) && (!t || x.t === t)) L.push(Object.assign({ read: isRead(x), gone: expired(x) }, x)); });
    return L.sort(function (a, b) { return b.at - a.at; });
  }
  function read(id) { // 標記一則已讀
    if (!S || !S.on || !id) return; if (/^dm:/.test(id)) { var r = S.room[id.slice(3)]; if (r && r.last) readChat(id.slice(3), Math.max.apply(null, [r.last.at].concat(Object.keys(r.m).map(function (k) { return r.m[k]; })))); return; }
    var x = S.nt[id]; if (!x || S.ntr[id]) return; S.ntr[id] = 1; S.db.ref('soc/ntr/' + S.uid + '/' + id).set(true).catch(function () { }); cards.slice().forEach(function (c) { if (c.x.id === id) drop(c); }); (handlers.read || []).forEach(function (f) { f(x); }); emit();
  }
  function readAll(t) { list(t).forEach(function (x) { if (!x.read) read(x.id); }); }
  function history(before) { // 歷史通知：Firestore 裡自己的和全體的，一次 30 則
    if (!S || !S.on || !ZFB.fsQuery) return Promise.reject(new Error('要連上即時層才能查詢歷史通知')); var q = function (p) { return ZFB.fsQuery('notices/' + p, 'items', 'at', +before || now() + 6e4, 30); };
    return Promise.all([q(S.uid), q('all')]).then(function (a) { return a[0].concat(a[1]).sort(function (x, y) { return y.at - x.at; }).slice(0, 30); });
  }
  function emit() { if (emitT) return; emitT = setTimeout(function () { emitT = 0; subs.forEach(function (f) { try { f(); } catch (e) { if (W.console) console.warn(e); } }); }, 30); }

  /* ---------- 右上角卡片 ---------- */
  function seenIds() { return lj('zntf_seen', [], sessionStorage); }
  function alive() { ls('zntf_last', Date.now(), sessionStorage); } // 換到咖啡館、星語大陸時，中間漏掉的幾秒也要補跳
  function since() { var l = +lj('zntf_last', 0, sessionStorage); return Math.max(l || S.t0, S.t0 - 60000) - 1500; }
  function box() { var b = D.getElementById('zfBox'); if (!b) { b = D.createElement('div'); b.id = 'zfBox'; b.className = 'zf-box'; b.setAttribute('aria-live', 'polite'); D.body.appendChild(b); } return b; }
  function face(x) { return '<span class="zf-face">' + (x.t !== 'mail' && x.t !== 'sys' && /^[a-z]{2,12}$/.test(x.ch || '') ? '<img alt="" src="' + BASE + 'games/shared/img/char-' + x.ch + '.webp" onerror="this.remove()">' : '') + '<i>' + TYPE[x.t][0] + '</i></span>'; }
  function clock(t) { var d = new Date(t), p = function (n) { return ('0' + n).slice(-2); }, s = p(d.getHours()) + ':' + p(d.getMinutes()); return d.toDateString() === new Date().toDateString() ? s : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + s; }
  function pop(x) {
    if(hidden(x))return;
    var L = seenIds(); if (L.indexOf(x.id) >= 0) return; L.push(x.id); ls('zntf_seen', L.slice(-300), sessionStorage); // 同一個編號只跳一次（重連、換場景都一樣）
    if (!S || x.at - S.off < since() || expired(x)) return; var p = prefs(), q = quiz(), big = x.t === 'game'; if (big && handlers.ingame && handlers.ingame[0]()) return; // 多人大廳自己會顯示邀請
    if (p.dnd || q && !big) return; if (!q) sound(x); card(x);
  }
  function card(x) {
    var old = x.t === 'dm' && cards.filter(function (c) { return c.x.t === 'dm' && c.x.s === x.s; })[0], n = old ? old.n + 1 : 1, big = x.t === 'game', c;
    if (old) { c = old; c.x = x; c.n = n; } else { c = { x: x, n: 1, el: D.createElement('section') }; cards.push(c); box().insertBefore(c.el, box().firstChild); var o = cards.filter(function (y) { return y.x.t !== 'game'; }); if (o.length > 3) drop(o[0]); }
    c.el.className = 'zf-card zf-' + x.t; c.el.setAttribute('role', big ? 'alertdialog' : 'status'); c.el.dataset.id = x.id;
    c.el.innerHTML = face(x) + '<div class="zf-tx"><small>' + TYPE[x.t][1] + (n > 1 ? '・' + n + ' 則' : '') + '<time>' + clock(x.at) + '</time></small><b>' + esc(x.n) + '</b><p>' + esc(x.x) + '</p>' + (big ? '<p class="zf-room">房間人數 ' + (+x.c || 1) + ' / ' + (+x.m || 2) + '・<em></em></p>' : '') +
      '<div class="zf-act">' + (big ? '<button type="button" class="zf-b" data-z="no">拒絕</button><button type="button" class="zf-b zf-go" data-z="yes">接受</button>' : '<button type="button" class="zf-b zf-go" data-z="go">查看</button>') + '</div></div><button type="button" class="zf-x" data-z="x" aria-label="關閉通知">✕</button>';
    c.el.onclick = function (e) { var b = e.target.closest('button'), z = b ? b.dataset.z : 'go'; if (z === 'x') return drop(c); if (big) { if (z === 'no') return answer(x, false); if (z === 'yes') { b.disabled = true; return answer(x, true); } return; } drop(c); openItem(x); }; // 關閉只收起卡片，不算已讀
    clearInterval(c.t); c.left = 5; if (big) { var tick = function () { var s = Math.ceil((x.exp - now()) / 1000), m = c.el.querySelector('em'); if (s <= 0) { drop(c); emit(); return; } if (m) m.textContent = '剩 ' + (s > 60 ? Math.floor(s / 60) + ' 分 ' : '') + s % 60 + ' 秒'; }; tick(); c.t = setInterval(tick, 1000); }
    else c.t = setInterval(function () { if (D.visibilityState !== 'visible' || c.el.matches(':hover,:focus-within')) return; if ((c.left -= .5) <= 0) drop(c); }, 500);
  }
  function drop(c) { clearInterval(c.t); var i = cards.indexOf(c); if (i < 0) return; cards.splice(i, 1); c.el.classList.add('out'); setTimeout(function () { c.el.remove(); }, 260); }
  function answer(x, yes) { // 遊戲邀請：接受前由後端重新檢查邀請和房間
    if (expired(x)) { say('這個邀請已經過期了'); return read(x.id); } if (S && S.ntr[x.id]) return say('這個邀請已經回覆過了');
    if (!yes) { read(x.id); if (S && S.db) S.db.ref('multiplayer/invites/' + S.uid + '/' + x.inv).remove().catch(function () { }); return; }
    if (!handlers.join) return leave('game:' + x.id); /* 回學院後再加入 */ return handlers.join[0](x);
  }
  function openItem(x) { if(hidden(x))return; cards.slice().forEach(function (c) { if (c.x.t !== 'game') drop(c); }); /* 其他卡片收起來（仍是未讀），不要壓在剛打開的畫面上 */ if (x.t !== 'dm') read(x.id); if (handlers.open && handlers.open[0](x) !== false) return; leave(x.t + ':' + (x.t === 'dm' ? x.s : x.ref || x.k || '')); }
  function leave(go) { alive(); ls('zntf_go', { go: go, at: Date.now() }, sessionStorage); location.href = BASE + 'index.html'; } // 在咖啡館、星語大陸：回學院後自動打開
  function pending() { var g = lj('zntf_go', null, sessionStorage); try { sessionStorage.removeItem('zntf_go'); } catch (e) { } return g && Date.now() - g.at < 180000 ? g.go : ''; }

  /* ---------- 提示音（同一則在多個分頁只響一次） ---------- */
  var log = [];
  function sound(x) {
    if (!prefs().snd[x.t] || !W.AM) return; // 音色、音量、冷卻時間、錄音時不出聲都在 js/audio.js
    setTimeout(function () {
      var h = lj('zntf_rang', {}); if (h[x.id]) return; var k = Object.keys(h); if (k.length > 60) k.slice(0, 30).forEach(function (y) { delete h[y]; }); h[x.id] = 1; ls('zntf_rang', h); log.push(x.id);
      W.AM.note(x.t);
    }, D.visibilityState === 'visible' ? 0 : 120);
  }

  W.addEventListener('pagehide', function () { if (S) { alive(); if (S.db) S.db.goOffline(); } }); // 分頁可能被瀏覽器暫存：先斷線，回來再接
  W.addEventListener('pageshow', function (e) { if (e.persisted && S && S.db) S.db.goOnline(); });
  W.addEventListener('storage', function (e) { if (S && e.key === 'zntf_pref_' + S.user) emit(); if (!A() && e.key === 'zodiac_session') { if (!user()) stop(); else start(); } });
  if (!A() && BASE) setTimeout(start, 300); // 咖啡館、星語大陸：用同一個登入狀態自動開始
  return { start: start, stop: stop, on: function (f) { subs.push(f); }, hook: function (k, f) { (handlers[k] = handlers[k] || []).push(f); }, ready: function () { return !!(S && S.on); }, state: function () { return S; }, live: function () { return !!(S && S.on && !S.old); },
    counts: counts, list: list, hidden: hidden, removeMails: removeMails, read: read, readAll: readAll, readChat: readChat, unread: unread, room: function (sid) { return S && S.room[sid] || null; }, history: history, setFriends: setFriends, answer: answer, open: openItem, pending: pending, prefs: prefs, setPref: setPref, sound: sound, face: face, clock: clock, TYPE: TYPE, api: api, _t: { rang: log, cards: function () { return cards; }, pop: pop } };
})();
