/* 星辰遊樂園：線上多人遊戲（大廳、房間、連線、對局流程）。進入「線上多人」時才下載。
 * 每位玩家先由 Apps Script 核對星語帳號，再拿到「自己的」Firebase 登入憑證；能不能讀寫由 firebase/database.rules.json 決定。
 * 建房、加入、開始、結算都在雲端（GAS/星辰多人遊戲.gs）；這裡只直接寫：準備、連線狀態、快捷訊息、自己的每一手。
 * 新遊戲：games/<id>/rules.js（雲端共用）＋ games/<id>/online.js，用 ZMulti.define 登記。說明見 文件/星辰多人遊戲開發說明.md */
(function () {
  'use strict';
  var D = document, W = window, X = W.ZPark._x, esc = X.esc, BASE = 'games/', V = 1, KEEP = 120, FB = 'js/vendor/firebase-', FBV = '-compat.js?v=13.5.1';
  var DEF = {}, ov = null, app = null, db = null, me = null, R = null, net = false, off = 0, tab = 'pub', gid = 'gomoku', lobby = {}, cache = {}, invs = {}, base = [], pres = null, tk = 0, busy = false, stop = 0, dlg = null;
  var SAY = ['你好！', '請多指教', '加油！', '下得好！', '好厲害！', '讓我想一想', '哈哈', '差一點點！', '謝謝你', '再來一局吧！', '我要先離開了', '再見！'];
  var TYPES = { public: '公開房間', private: '私人房間', friend: '好友房間', guild: '公會房間', class: '班級房間' };
  function $(s, r) { return (r || ov).querySelector(s); }
  function G() { return W.PARK_MULTI.filter(function (g) { return g.id === gid; })[0] || W.PARK_MULTI[0]; }
  function game(id) { return W.PARK_MULTI.filter(function (g) { return g.id === id; })[0]; }
  function arenaReady() { return !!(me && me.arenaVersion >= 1); }
  function matchPayload(extra) { return Object.assign({ g: gid }, arenaReady() ? { arena: 1 } : {}, extra || {}); }
  function now() { return Date.now() + off; }
  function pic(ch) { return BASE + 'shared/img/char-' + (/^[a-z]{2,12}$/.test(ch) ? ch : 'explorer') + '.webp'; }
  function TS() { return W.firebase.database.ServerValue.TIMESTAMP; }
  function online(p) { return !!(p && p.conn); }
  function ref(p) { return db.ref('multiplayer' + (p ? '/' + p : '')); }
  function on(L, r, ev, f, bad) { r.on(ev, f, bad || function () { }); L.push(function () { r.off(ev, f); }); }
  function free(L) { L.splice(0).forEach(function (f) { try { f(); } catch (e) { } }); }
  function why(e) { return X.undep(e) ? '多人遊戲的雲端程式還沒有更新，請通知老師' : e.message; }
  /* 等雲端回應時蓋上「處理中」，避免連按 */
  function wait(p, t) { if (busy) return Promise.reject(Object.assign(new Error('處理中，請稍候'), { quiet: 1 })); busy = true; cover(t || '處理中…'); return p().then(function (j) { busy = false; cover(''); return j; }, function (e) { busy = false; cover(''); throw e; }); }
  function cover(t) { var c = $('.zm-busy'); if (c) { c.hidden = !t; c.innerHTML = t ? '<div class="zp-pn"><p>' + esc(t) + '</p></div>' : ''; } }
  function err(e) { if (!e.quiet) X.toast(why(e)); }

  /* ================= 連線 ================= */
  var want = null; // 從通知接受的邀請：連上後直接進房
  function accept(i) { if (ov && !ov.hidden && db) return joinInv(i); want = i; if (!ov || ov.hidden) open(); }
  function joinInv(i) { if (R && R.meta && R.meta.status === 'playing') return X.toast('對局還沒結束，結束後再接受邀請'); delete invs[i.inv]; inv(); return wait(function () { return X.api('mpJoin', { room: i.room, inv: i.inv }); }, '加入房間中…').then(function (j) { enter(j.room); }).catch(function (e) { err(e); if (!R) home(); }); }
  function open(g) {
    if (ov && !ov.hidden) return; if (game(g)) gid = g; if (!ov) build(); ov.hidden = false; W.AM.enter('arena', 'arena-lobby'); stop = 0; tab = 'pub'; lobby = {}; cache = {}; if (W.ZRT && ZRT.hold) ZRT.hold(true); X.actx();
    page('<div class="zp-msg">連線到多人遊戲大廳…</div>'); var my = ++tk;
    var S = W.ZFB && W.firebase && W.firebase.auth && W.firebase.database ? Promise.resolve() : ['app', 'auth', 'database'].reduce(function (p, n) { return p.then(function () { return X.script(FB + n + FBV); }); }, Promise.resolve());
    Promise.all([X.api('mpAuth'), S, X.script(BASE + 'shared/rng.js?v=1'), X.script(BASE + 'list.js?v=7')]).then(function (a) { if (my !== tk) return; me = a[0]; off = me.now - Date.now(); return login().then(function () { if (my !== tk) return; session(); if (want) { var w = want; want = null; home(); return joinInv(w); } if (me.room && me.lock === '') return enter(me.room); home(); }); })
      .catch(function (e) { if (my !== tk) return; if (W.console) console.warn('[多人遊戲]', e.code || '', e.message); drop(); page('<div class="zp-msg"><span>' + esc(say(e)) + '</span><button class="zp-b big" data-m="practice">先玩人機練習</button><button class="zp-b" data-m="retry">重新連線</button><button class="zp-b" data-m="close">回遊樂園</button></div>'); });
  }
  function say(e) { var c = String(e.code || ''); if (/configuration-not-found|operation-not-allowed|admin-restricted/.test(c)) return '多人遊戲的登入功能還沒有開啟，請通知老師。'; if (/custom-token|invalid-credential/.test(c)) return '多人遊戲的登入憑證沒有通過，請通知老師檢查設定。'; if (/network/.test(c) || /Failed to fetch|NetworkError|Load failed|timeout/i.test(e.message || "")) return '網路不穩，沒有連上多人遊戲。'; return why(e); }
  function login() {
    var C = W.ZODIAC_CLOUD || {}, f = W.firebase; if (!C.rtdb || !C.firebase) return Promise.reject(new Error('多人遊戲還沒有設定完成'));
    if (C.emu) { app = f.initializeApp(Object.assign({}, C.firebase, { databaseURL: C.rtdb }), 'mp' + Date.now()); db = app.database(); db.useEmulator(C.emu.host, C.emu.port, { mockUserToken: { sub: me.uid, mp: true } }); return Promise.resolve(); } // 只給自動測試用的本機模擬器
    if (W.ZFB) return ZFB.go(X.api).then(function (z) { if (z.uid !== me.uid) throw new Error('登入身分不一致'); if (z.claims.mp !== true) throw new Error('多人遊戲目前沒有開放'); db = z.db; me.token = ''; }); // 統一登入：共用連線
    app = f.initializeApp(Object.assign({}, C.firebase, { databaseURL: C.rtdb }), 'mp' + Date.now()); db = app.database();
    var a = app.auth(); return a.setPersistence(f.auth.Auth.Persistence.NONE).then(function () { return a.signInWithCustomToken(me.token); }).then(function (u) { me.token = ''; if (u.user.uid !== me.uid) throw new Error('登入身分不一致'); });
  }
  function session() { // 大廳期間一直維持的監聽：連線狀態、時間差、自己的邀請
    on(base, db.ref('.info/serverTimeOffset'), 'value', function (s) { off = +s.val() || 0; });
    on(base, db.ref('.info/connected'), 'value', function (s) { net = s.val() === true; var n = $('.zm-net'); if (n) netUI(n); if (net) { pres = ref('presence/' + me.uid).push(); pres.onDisconnect().remove(); pres.set(TS()).catch(function (e) { if (/PERMISSION/i.test(e.code || e.message)) note('多人遊戲的安全規則還沒有更新，請通知老師。'); }); if (R) seat(); } if (R) soon(); });
    var iv = ref('invites/' + me.uid); on(base, iv, 'child_added', function (s) { var v = s.val(); if (!v || now() > (v.exp || v.at + 180000)) { s.ref.remove().catch(function () { }); return; } invs[s.key] = v; inv(); }); on(base, iv, 'child_removed', function (s) { delete invs[s.key]; inv(); });
    stop = setInterval(tick, 500);
  }
  function netUI(n) { n.classList.toggle('on', net); n.textContent = net ? '已連線' : '連線中…'; }
  function drop() { clearInterval(stop); stop = 0; free(base); lob(false); if (R) forget(); try { if (pres) { pres.onDisconnect().cancel(); pres.remove(); } } catch (e) { } pres = null; net = false; invs = {}; var a = app; app = db = null; if (a) setTimeout(function () { a.delete().catch(function () { }); }, 300); } // 稍等一下，讓「離開」的訊息送出去
  function close(sure) { if (R && !R.spectator && R.meta && R.meta.status === 'playing' && !sure) return ask('現在離開，這一局會算你輸。', '確定離開', function () { leave(true); }); if (R && !R.spectator) leaveRoom(); tk++; drop(); if (W.AstraArena) W.AstraArena.closePractice(); W.AM.leave('arena'); ov.hidden = true; ov.innerHTML = ''; if (W.ZRT && ZRT.hold) ZRT.hold(false); if (W.ZPark.isOpen()) X.sync(); }

  /* ================= 畫面外框 ================= */
  function build() {
    ov = X.el('div', 'zp-ov zm-ov'); ov.hidden = true; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '星辰對戰競技場'); D.body.appendChild(ov);
    ov.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (!b || b.disabled) return; X.sfx('click'); click(b.dataset.m, b.dataset.v, b); });
    ov.addEventListener('input', function (e) { if (e.target.dataset.vol) X.setVol(e.target); }); ov.addEventListener('submit', function (e) { e.preventDefault(); if (e.target.classList.contains('zm-code')) byCode(e.target.code.value); });
    ov.addEventListener('change', function (e) { if (e.target.id === 'zmG') { gid = e.target.value; cache = {}; home(); } });
    W.addEventListener('keydown', function (e) { if (!ov || ov.hidden) return; e.stopPropagation(); if (e.key === 'Escape') { if (dlg) modal(null); else if (!R) close(); } }, false); W.addEventListener('resize', function () { if (R && R.ui && R.ui.inst.fit) R.ui.inst.fit(); });
  }
  // 換頁時瀏覽器可能把整頁暫存、連線不會自己斷：主動斷線，對手才會立刻知道；按上一頁回來再接上
  W.addEventListener('pagehide', function () { if (db) db.goOffline(); }); W.addEventListener('pageshow', function (e) { if (e.persisted && db) db.goOnline(); });
  function page(h) { ov.innerHTML = '<div class="zm-main" style="min-height:100%">' + h + '</div><div class="zp-mask zm-dlg" hidden></div><div class="zm-ib"></div><div class="zp-lay zm-busy" style="position:fixed;z-index:9" hidden></div>'; dlg = null; inv(); }
  function modal(h, wide) { var m = $('.zm-dlg'); if (!m) return; dlg = h || null; m.hidden = !h; m.style.zIndex = 5; m.innerHTML = h ? '<div class="zp-pn ' + (wide ? 'wide' : '') + '" role="dialog"><button class="zp-x" data-m="shut" aria-label="關閉">✕</button>' + h + '</div>' : ''; if (h) { var f = m.querySelector('.big') || m.querySelector('button'); if (f) f.focus({ preventScroll: true }); } }
  var yes = null; function ask(t, b, f) { yes = f; modal('<h3>' + esc(t) + '</h3><div class="zp-act"><button class="zp-b" data-m="shut">取消</button><button class="zp-b big" data-m="yes">' + esc(b) + '</button></div>'); }
  function head(t, back) { return '<header class="zp-hd"><button class="zp-back" data-m="' + back + '"><img src="assets/read/ui/back.webp" alt=""><span>返回</span></button><h2 class="zp-plq"><img src="assets/read/ui/plaque.webp" alt=""><b>' + t + '</b><small>Astra Battle Arena</small></h2><span class="zm-net' + (net ? ' on' : '') + '" role="status">' + (net ? '已連線' : '連線中…') + '</span></header>'; }
  function note(t) { var n = $('.zp-note'); if (n) { n.hidden = !t; n.textContent = t || ''; } }

  /* ================= 大廳 ================= */
  function home(msg) { W.AM.enter('arena', 'arena-lobby');
    var g = G(), dis = me.lock ? ' disabled' : '';
    page('<div class="zp-w za-shell">' + head('星辰對戰競技場', 'close') + '<p class="zp-note" role="status"' + (me.lock || msg ? '' : ' hidden') + '>' + esc(msg || me.lock) + '</p><div class="za-layout">' +
      '<aside class="zm-pn za-profile">' + X.face(me.ch) + '<h3>' + esc(me.name) + '</h3><p>每款遊戲獨立戰績<br>既有五子棋資料完整沿用</p><button class="zp-b" data-m="tab" data-v="rec">對戰紀錄</button><p>安全快捷訊息<br>無下注、無勝負押金</p></aside><main class="za-content">' +
      '<section class="zm-pn za-intro"><small class="za-kicker">Astra Battle Arena</small><h3>' + esc(g.name) + '</h3><p>' + esc(g.desc) + '</p><div class="zm-go"><button class="zp-b big" data-m="quick"' + dis + '>快速配對</button><button class="zp-b" data-m="make"' + dis + '>建立房間</button><button class="zp-b" data-m="friend"' + dis + '>好友對戰</button><button class="zp-b" data-m="practice"' + dis + '>人機練習</button><form class="zm-code"><input name="code" maxlength="8" placeholder="輸入房間代碼" aria-label="房間代碼" autocomplete="off" autocapitalize="characters"' + dis + '><button class="zp-b"' + dis + '>加入房間</button></form></div><div class="za-upcoming" aria-label="籌備中的功能"><span>段位稱號・即將開放</span><span>賽季排行・即將開放</span><span>班級錦標賽・即將開放</span><span>造型商城・即將開放</span></div></section>' +
      '<section class="zm-pn"><nav class="zp-f" aria-label="競技場房間與戰績">' + [['pub', '房間列表'], ['mine', '好友．公會．班級'], ['watch', '觀戰'], ['rank', '原五子棋排行'], ['rec', '對戰紀錄']].map(function (x) { return '<button data-m="tab" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</nav><div class="zm-body"></div></section><section><h3 class="za-section-title">選擇對戰遊戲</h3><div class="za-games">' + W.AstraArena.cards(esc, gid) + '</div></section></main></div></div>'); show(tab);
  }
  function lob(v) { if (v && !lob.L) { lob.L = []; var r = ref('lobby').orderByChild('at').limitToLast(30), bad = function () { note('多人遊戲的安全規則還沒有更新，請通知老師。'); }; on(lob.L, r, 'value', function (s) { lobby = s.val() || {}; if (tab === 'pub' && !R) list(); }, bad); } else if (!v && lob.L) { free(lob.L); lob.L = null; lobby = {}; } }
  function show(t) { tab = t; ov.querySelectorAll('[data-m="tab"]').forEach(function (b) { b.classList.toggle('on', b.dataset.v === t); }); lob(t === 'pub'); list(); if (t === 'mine' || t === 'watch') delete cache[t]; if (t !== 'pub' && !cache[t]) { var k = tk; X.api({ mine: 'mpRooms', watch: 'mpWatchList', rank: 'mpRank', rec: 'mpMine' }[t], { g: gid }).then(function (j) { if (k === tk) { cache[t] = j; if (tab === t && !R) list(); } }).catch(function (e) { if (k === tk && tab === t && !R) { var b = $('.zm-body'); if (b) b.innerHTML = '<p class="zm-empty">讀取失敗：' + esc(why(e)) + '</p>'; } }); } }
  function row(id, x, t) { var g = game(x.g); return g ? '<li>' + X.face(x.hc || 'owl') + '<span class="t"><b>' + esc(x.hn || '等待房主') + '</b><small>' + esc(g.name) + '　' + x.n + ' / ' + x.max + ' 人' + (t ? '　' + t : '') + '</small></span><button class="zp-b" data-m="join" data-v="' + esc(id) + '"' + (me.lock ? ' disabled' : '') + '>加入</button></li>' : ''; }
  function list() {
    var b = $('.zm-body'), c = cache[tab]; if (!b) return; var none = function (t) { b.innerHTML = '<p class="zm-empty">' + t + '</p>'; };
    if (tab === 'pub') { var L = Object.keys(lobby).filter(function (k) { return lobby[k].g === gid; }).sort(function (x, y) { return lobby[y].at - lobby[x].at; }); if (!L.length) return none('現在沒有公開房間。按「快速配對」等人加入，或建立房間邀請朋友。'); b.innerHTML = '<ul class="zm-ls">' + L.map(function (k) { return row(k, lobby[k]); }).join('') + '</ul>'; return; }
    if (!c) return none('讀取中…');
    if (tab === 'watch') { b.innerHTML = c.list.length ? '<ul class="zm-ls">' + c.list.map(function (x) { return '<li><span class="t"><b>' + esc(x.name) + '</b><small>' + esc(x.players.join(' vs ')) + '</small></span><button class="zp-b" data-m="watch" data-v="' + esc(x.room) + '">觀戰</button></li>'; }).join('') + '</ul>' : '<p class="zm-empty">目前沒有開放觀戰的公開對局。</p>'; return; }
    if (tab === 'mine') { if (!c.list.length) return none('好友、公會或班上目前沒有人在等。'); b.innerHTML = '<ul class="zm-ls">' + c.list.map(function (x) { return row(x.room, x, TYPES[x.type] + (x.tea ? '（老師建立）' : '')); }).join('') + '</ul>'; return; }
    if (tab === 'rank') { b.innerHTML = '<div class="zp-rl" style="margin-top:14px">' + (c.list.length ? '<ol>' + c.list.map(function (x) { return '<li class="' + (x.me ? 'me' : '') + '"><i class="r' + x.r + '">' + x.r + '</i>' + X.face(x.ch) + '<span>' + esc(x.n) + '</span><small>' + x.w + ' 勝 ' + x.l + ' 敗</small><b>' + x.p + '</b></li>'; }).join('') + '</ol>' : '<p class="zm-empty">還沒有人上榜，來下第一局吧！</p>') + '<p class="zp-mine">' + (c.me ? '我的名次：第 ' + c.me + ' 名' : '我還沒有上榜') + '</p></div>'; return; }
    var s = c.stats.filter(function (x) { return x.g === gid; })[0]; b.innerHTML = (s ? '<ul class="zm-sum">' + [['積分', s.p], ['最高積分', s.top], ['勝', s.w], ['敗', s.l], ['平手', s.d], ['場次', s.n], ['分鐘', Math.round(s.sec / 60)]].map(function (x) { return '<li><b>' + x[1] + '</b>' + x[0] + '</li>'; }).join('') + '</ul>' : '') +
      (c.recent.filter(function(x){return x.g===gid;}).length ? '<ul class="zm-ls">' + c.recent.filter(function(x){return x.g===gid;}).map(function (x) { return '<li><span class="t"><b>對上 ' + esc(x.vs) + '</b><small>' + new Date(x.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) + '</small></span><small>' + (x.p > 0 ? '+' : '') + x.p + ' 積分' + (x.c ? '　+' + x.c + ' 幣' : '') + '</small><b class="' + { w: 'zm-w1', l: 'zm-w0' }[x.r] + '">' + { w: '勝', l: '敗', d: '平手', v: '不計' }[x.r] + '</b></li>'; }).join('') + '</ul>' : '<p class="zm-empty">還沒有對局紀錄。</p>') +
      (s && s.vs.length ? '<h3 class="zm-h3" style="margin-top:18px">對手紀錄</h3><ul class="zm-ls">' + s.vs.map(function (x) { return '<li><span class="t"><b>' + esc(x.n) + '</b>' + (x.f ? '<small>好友</small>' : '') + '</span><small>' + x.w + ' 勝 ' + x.l + ' 敗 ' + x.d + ' 平</small></li>'; }).join('') + '</ul>' : '');
  }
  function byCode(c) { c = String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); if (c.length < 6) return X.toast('房間代碼是 6 個字'); join({ code: c }); }
  function join(d) { wait(function () { return X.api('mpJoin', d); }, '加入房間中…').then(function (j) { enter(j.room); }).catch(function (e) { err(e); if (!R && tab === 'mine') show('mine'); }); }
  function make(friendOnly) {
    var types = arenaReady() ? [['public', '所有人'], ['private', '私人代碼'], ['friend', '僅限好友'], ['guild', '同公會'], ['class', '同班同學']] : [['public', '所有人'], ['friend', '好友／代碼邀請'], ['guild', '同公會'], ['class', '同班同學']], cap = (G().cap || {});
    modal('<h3>建立房間</h3><p style="margin-top:12px">誰可以加入</p><div class="zp-md" data-k="type">' + types.map(function (x) { return '<button data-m="opt" data-v="' + x[0] + '" class="' + (x[0] === (friendOnly ? 'friend' : 'public') ? 'on' : '') + '"' + (x[0] === 'class' && !me.cls ? ' disabled' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><p>每一手的時間</p><div class="zp-md" data-k="sec">' + G().turn.map(function (x) { return '<button data-m="opt" data-v="' + x + '" class="' + (x === 30 ? 'on' : '') + '">' + x + ' 秒</button>'; }).join('') + '</div>' +
      (cap.ppl ? '<p>玩家人數</p><div class="zp-md" data-k="max">' + cap.ppl.map(function (x) { return '<button data-m="opt" data-v="' + x + '" class="' + (x === cap.ppl[0] ? 'on' : '') + '">' + x + ' 人</button>'; }).join('') + '</div>' : '') +
      (cap.mode ? '<p>對戰模式</p><div class="zp-md" data-k="mode" style="opacity:.45"><button data-m="opt" data-v="ffa" class="on">個人混戰</button><button data-m="opt" data-v="team">2 對 2 組隊</button></div>' : '') +
      (cap.size ? '<p>棋盤大小</p><div class="zp-md" data-k="size">' + cap.size.map(function (x) { return '<button data-m="opt" data-v="' + x + '" class="' + (x === 15 ? 'on' : '') + '">' + x + '×' + x + '</button>'; }).join('') + '</div>' : '') +
      (cap.bo ? '<p>積分賽局數</p><div class="zp-md" data-k="bo">' + cap.bo.map(function (x) { return '<button data-m="opt" data-v="' + x + '" class="' + (x === 1 ? 'on' : '') + '">' + (x === 1 ? '單局' : x + ' 局') + '</button>'; }).join('') + '</div>' : '') +
      '<p>' + (arenaReady() ? '公開房間允許觀戰；私人與好友房間不開放觀戰。人數不夠可以在房間裡請電腦補位。2 對 2 只有 4 人房間可以選。' : '沿用原五子棋房間與結算規則，可用代碼邀請朋友。') + '</p><div class="zp-act"><button class="zp-b big" data-m="create">建立</button></div>');
  }
  function inv() { // 別人的邀請：對局中先不打擾
    var b = $('.zm-ib'), k = Object.keys(invs).filter(function (x) { return now() - invs[x].at < 180000; }).sort(function (x, y) { return invs[y].at - invs[x].at; })[0], v = invs[k]; if (!b) return; if (!v || R && R.meta && (R.meta.status === 'playing' || R.id === v.room)) { b.innerHTML = ''; b._k = ''; return; } if (b._k === k) return; b._k = k; X.sfx('good');
    b.innerHTML = '<div class="zm-inv" role="alert">' + X.face(v.ch) + '<p>' + esc(v.n) + ' 邀請你玩「' + esc((game(v.g) || {}).name || '') + '」</p><button class="zp-b" data-m="no" data-v="' + k + '">不要</button><button class="zp-b big" data-m="ok" data-v="' + k + '">加入</button></div>';
  }

  /* ================= 房間 ================= */
  function enter(id, spectator) {
    lob(false); if (R) forget(); R = { id: id, spectator: !!spectator, meta: null, players: {}, order: null, turn: null, acts: {}, off: [], cid: '', view: '', at: Date.now(), t: {}, say: {}, n: 0, bots: {}, outMap: {}, team: null, size: 15 }; page('<div class="zp-msg">進入房間…</div>'); var r = R, p = 'rooms/' + id + '/', L = r.off, gone = function () { if (R === r) out(r.kick ? '' : '你已經離開這個房間。'); };
    on(L, ref(p + 'meta'), 'value', function (s) { r.meta = s.val(); if (!r.meta) return out('這個房間已經關閉。'); soon(); }, gone); on(L, ref(p + 'players'), 'value', function (s) { var o = r.players; r.players = s.val() || {}; talk(o); soon(); }, gone);
    on(L, ref(p + 'state/order'), 'value', function (s) { r.order = s.val(); soon(); }, gone); on(L, ref(p + 'state/turn'), 'value', function (s) { r.turn = s.val(); soon(); }, gone); on(L, ref(p + 'state/result'), 'value', function (s) { r.result = s.val(); soon(); }, gone);
    on(L, ref(p + 'state/size'), 'value', function (s) { r.size = +s.val() || 15; soon(); }); on(L, ref(p + 'state/team'), 'value', function (s) { r.team = s.val(); soon(); }); on(L, ref(p + 'state/bots'), 'value', function (s) { r.bots = s.val() || {}; soon(); }); on(L, ref(p + 'state/out'), 'value', function (s) { r.outMap = s.val() || {}; soon(); });
    if (me.arenaVersion >= 1) on(L, ref(p + 'draw'), 'value', function (s) { r.draw = s.val(); soon(); }, function(){ r.draw = null; });
    on(L, ref(p + 'actions'), 'child_added', function (s) { r.acts[s.key] = s.val(); soon(); }, gone); on(L, ref(p + 'actions'), 'child_removed', function (s) { delete r.acts[s.key]; soon(); }, gone); if (net && !r.spectator) seat(); // 還沒連上時，連上的那一刻會自動報到
  }
  function seat() { // 報到；斷線時由 Firebase 伺服器自動記下斷線時間（保留座位 120 秒）
    if (!R || R.spectator) return;
    var r = R, p = ref('rooms/' + r.id + '/players/' + me.uid), old = r.cid, c = r.cid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), o = { off: TS() }; o['conn/' + c] = null;
    if (r.odc) r.odc.cancel().catch(function () { }); if (old) p.child('conn/' + old).remove().catch(function () { }); r.odc = p.onDisconnect(); r.odc.update(o).then(function () { if (R === r && r.cid === c) return p.child('conn/' + c).set(TS()); }).catch(function (e) { if (W.console) console.warn('[多人遊戲] 報到失敗', e.message); if (R === r && r.seen) R.msg = '連線狀態沒有登記成功，請重新進入房間。'; if (R === r && !r.meta) out('沒辦法進入房間：安全規則還沒有更新，請通知老師。'); });
  }
  function forget() { var r = R; if (!r) return; R = null; clearTimeout(r.tm); free(r.off); if (r.ui) try { r.ui.inst.destroy(); } catch (e) { } if (db && r.odc) { try { r.odc.cancel(); if (r.players[me.uid]) ref('rooms/' + r.id + '/players/' + me.uid + '/conn/' + r.cid).remove().catch(function () { }); } catch (e) { } } }
  function out(msg) { if (!R) return; forget(); home(msg); cache = {}; }
  function leaveRoom() { var id = R.id; X.api('mpLeave', { room: id }).catch(function () { setTimeout(function () { X.api('mpLeave', { room: id }).catch(function () { }); }, 4000); }); }
  function leave(sure) {
    if (R && R.spectator) return out('');
    if (!R) return close(); var play = R.meta && R.meta.status === 'playing'; if (play && !sure) return ask('現在離開，這一局會算你輸。', '確定離開', function () { leave(true); });
    if (!play) { leaveRoom(); return out(''); } var r = R; r.kick = 1; wait(function () { return X.api('mpLeave', { room: r.id }); }, '離開中…').then(function () { if (R === r) out(''); }).catch(function (e) { r.kick = 0; err(e); });
  }
  var due = 0; function soon() { if (!due) due = setTimeout(function () { due = 0; if (R) render(); }, 0); }
  function seats() { return Object.keys(R.players).filter(function (u) { return R.players[u].seat != null; }).sort(function (a, b) { return R.players[a].seat - R.players[b].seat; }); }
  function render() {
    var m = R.meta; if (!m) return; if (m.status === 'closed') return out('老師關閉了這個房間。'); if (R.spectator && m.status === 'waiting') return out('對局已結束，返回競技場。'); if (!R.spectator && (!R.players[me.uid] || R.players[me.uid].seat == null)) { if (R.seen) out('你已經離開這個房間。'); return; } R.seen = 1; inv();
    if (m.status === 'waiting') { if (R.view === 'game' && R.ended && !R.back) return after(); return room(); }
    if (m.status === 'playing') { R.back = 0; if (R.view !== 'game' || R.match !== m.matchId) return start(); return board(); }
    if (m.status === 'finished') { if (R.view !== 'game') return R.order ? start() : room(); board(); }
  }
  function saying(u) { var s = R.say[u]; return s && Date.now() - s.t < 4000 ? '<span class="zm-bub">' + esc(SAY[s.k] || '') + '</span>' : ''; }
  function talk(o) { Object.keys(R.players).forEach(function (u) { var m = R.players[u].msg, b = o[u] && o[u].msg; if (m && Math.abs(now() - m.at) < 15000 && (!b || b.at !== m.at) && !(R.say[u] && Date.now() - R.say[u].t < 1200 && R.say[u].k === m.k)) { R.say[u] = { k: m.k, t: Date.now() }; X.sfx('pop'); } }); }
  function room() {
    if (R.meta.arenaVersion && !R.msg) R.msg = '休閒對局：沿用星光遊樂幣與每日獎勵上限，勝負計入遊戲積分與排行榜。';
    var m = R.meta, L = seats(), host = m.hostUid === me.uid, mine = R.players[me.uid], g = game(m.gameId), need = m.arenaVersion ? m.maxPlayers : 2, all = L.length >= need && L.every(function (u) { return R.players[u].ready && (online(R.players[u]) || R.players[u].bot); }), c = [], i;
    for (i = 0; i < m.maxPlayers; i++) { var u = L[i], p = R.players[u]; c.push(p ? '<div class="zm-seat' + (p.ready ? ' rd' : '') + (p.bot ? ' ai' : '') + '">' + saying(u) + (host && u !== me.uid ? '<button class="zm-kick" data-m="kick" data-v="' + u + '">' + (p.bot ? '移除' : '請離') + '</button>' : '') + '<img src="' + pic(p.bot ? 'owl' : p.ch) + '" alt=""><b>' + esc(p.n) + (u === me.uid ? '（我）' : '') + '</b><small>' + (u === m.hostUid ? '房主' : '') + (m.mode === 'team' ? (u === m.hostUid ? '．' : '') + '第 ' + ((p.team || 0) + 1) + ' 隊' : '') + (p.t ? (u === m.hostUid || m.mode === 'team' ? '．' : '') + esc(p.t) : '') + (p.bot ? (u === m.hostUid || m.mode === 'team' || p.t ? '．' : '') + '電腦' : '') + '</small><em>' + (p.bot ? '準備好了' : !online(p) && u !== me.uid ? (now() - p.off < 5000 ? '進入中…' : '斷線中，保留座位') : p.ready ? '準備好了' : '還沒準備') + '</em>' + (m.mode === 'team' && (u === me.uid || host && p.bot) ? '<button class="zp-b zm-sw" data-m="team" data-v="' + u + '">換隊</button>' : '') + '</div>' : '<div class="zm-seat no">等待玩家加入…</div>'); if (i < m.maxPlayers - 1) c.push('<i>VS</i>'); }
    var h = '<div class="zp-w zm-w">' + head(esc(g.name), 'leave') + '<p class="zp-note" role="status"' + (R.msg ? '' : ' hidden') + '>' + esc(R.msg || '') + '</p><section class="zm-pn"><div class="zm-rc"><div><small>房間代碼</small><div class="c">' + esc(m.roomCode) + '</div></div><small>' + TYPES[m.roomType] + (m.cls ? '（' + esc(m.cls) + '）' : '') + '</small><div class="zm-go" style="margin:0"><button class="zp-b" data-m="copy">複製代碼</button>' + (L.length < m.maxPlayers && !m.teacher ? '<button class="zp-b" data-m="invite">邀請玩家</button>' : '') + '</div></div>' +
      '<div class="zm-vs">' + c.join('') + '</div><div class="zm-opt">' + (host && !m.teacher ? '<span>每一手' + g.turn.map(function (x) { return '<button data-m="sec" data-v="' + x + '" class="' + (x === m.turnSec ? 'on' : '') + '">' + x + ' 秒</button>'; }).join('') + '</span>' + (/public|friend/.test(m.roomType) ? '<span>誰可以加入<button data-m="type" data-v="public" class="' + (m.roomType === 'public' ? 'on' : '') + '">所有人</button><button data-m="type" data-v="friend" class="' + (m.roomType === 'friend' ? 'on' : '') + '">好友</button></span>' : '') +
        (m.arenaVersion && (g.cap || {}).ppl ? '<span>人數' + g.cap.ppl.map(function (x) { return '<button data-m="mset" data-k="max" data-v="' + x + '" class="' + (x === m.maxPlayers ? 'on' : '') + '">' + x + ' 人</button>'; }).join('') + '</span>' + (g.cap.mode && m.maxPlayers === 4 ? '<span>模式<button data-m="mset" data-k="mode" data-v="ffa" class="' + ((m.mode || 'ffa') === 'ffa' ? 'on' : '') + '">混戰</button><button data-m="mset" data-k="mode" data-v="team" class="' + (m.mode === 'team' ? 'on' : '') + '">2 對 2</button></span>' : '') + (g.cap.size ? '<span>棋盤' + g.cap.size.map(function (x) { return '<button data-m="mset" data-k="size" data-v="' + x + '" class="' + (x === (m.size || 15) ? 'on' : '') + '">' + x + '×' + x + '</button>'; }).join('') + '</span>' : '') + (g.cap.bo ? '<span>局數' + g.cap.bo.map(function (x) { return '<button data-m="mset" data-k="bo" data-v="' + x + '" class="' + (x === (m.bo || 1) ? 'on' : '') + '">' + (x === 1 ? '單局' : x + ' 局') + '</button>'; }).join('') + '</span>' : '') : '') : '<span>' + m.maxPlayers + ' 人・' + (m.mode === 'team' ? '2 對 2' : '混戰') + ((g.cap || {}).size ? '・' + (m.size || 15) + '×' + (m.size || 15) : '') + '・' + ((m.bo || 1) === 1 ? '單局' : (m.bo || 1) + ' 局積分賽') + '・每一手 ' + m.turnSec + ' 秒</span>') +
        (m.arenaVersion && m.series && m.series.games ? '<span class="zm-ser">' + '積分賽第 ' + (m.series.games + 1) + ' 局：' + Object.keys(m.series.pts || {}).map(function (k) { return (k.charAt(0) === 't' ? '第 ' + (+k.slice(1) + 1) + ' 隊' : esc(((R.players[k] || R.nm || {})[k] || {}).n || '玩家')) + ' ' + m.series.pts[k] + ' 勝'; }).join('　') + '</span>' : '') + '</div>' +
      '<div class="zp-act">' + (m.chat ? '<button class="zp-b" data-m="say">快捷訊息</button>' : '') + (host ? (m.arenaVersion && L.length < m.maxPlayers ? '<button class="zp-b" data-m="bot">電腦補位</button>' : '') + '<button class="zp-b big" data-m="start"' + (all ? '' : ' disabled') + '>' + (L.length < need ? '等待玩家加入' : all ? '開始對局' : '等大家準備') + '</button>' : '<button class="zp-b' + (mine.ready ? '' : ' big') + '" data-m="ready">' + (mine.ready ? '取消準備' : '我準備好了') + '</button>') + '</div></section></div>';
    if (R.view !== 'room') { if (R.ui) { R.ui.inst.destroy(); R.ui = null; } page('<div class="zm-room"></div>'); R.view = 'room'; W.AM.enter('arena', 'arena-room'); R.ended = 0; R.h = ''; } var b = $('.zm-room'); if (R.h !== h) { if (R.n && L.length > R.n) X.sfx('join'); if (R.n && L.length < R.n) X.sfx('leave'); R.n = L.length; R.h = h; b.innerHTML = h; }
  }
  function people(k) {
    modal('<h3>邀請玩家</h3><p>對方在網站的任何畫面都會收到通知，也可以直接告訴他代碼 <b>' + esc(R.meta.roomCode) + '</b>。</p><nav class="zp-f" style="margin-top:12px">' + [['friend', '好友'], ['guild', '公會'], ['class', '班級']].map(function (x) { return '<button data-m="who" data-v="' + x[0] + '" class="' + (x[0] === k ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</nav><div class="zm-who"><p class="zm-empty">讀取中…</p></div>', 1); var mk = people.k = {};
    X.api('mpPeople', { kind: k }).then(function (j) { var b = $('.zm-who'); if (!b || people.k !== mk) return; b.innerHTML = j.list.length ? '<ul class="zm-ls" style="max-height:46vh;overflow:auto">' + j.list.map(function (x) { return '<li>' + X.face(x.ch) + '<span class="t"><b>' + esc(x.n) + '</b><span class="zm-dot' + (x.on ? ' on' : '') + '">' + ['離線', '在網站上', '在多人大廳'][x.on] + '</span></span><button class="zp-b" data-m="send" data-v="' + esc(x.uid) + '">邀請</button></li>'; }).join('') + '</ul>' : '<p class="zm-empty">' + { friend: '還沒有好友可以邀請。', guild: '還沒有加入公會，或公會沒有其他成員。', class: '還沒有分配班級，或班上沒有其他同學。' }[k] + '</p>'; }).catch(function (e) { var b = $('.zm-who'); if (b && people.k === mk) b.innerHTML = '<p class="zm-empty">讀取失敗：' + esc(why(e)) + '</p>'; });
  }

  /* ================= 對局 ================= */
  function start() { // 載入這款遊戲的規則和畫面，建立對局畫面
    var r = R, m = r.meta, g = game(m.gameId), dir = BASE + g.id + '/', v = '?v=' + g.v; if (r.loading === m.matchId) return; r.loading = m.matchId; if (r.ui) { r.ui.inst.destroy(); r.ui = null; }
    X.script(dir + 'rules.js' + v).then(function () { return X.script(dir + 'online.js' + v); }).then(function () { var im = {}; return Promise.all(DEF[g.id].imgs.map(function (k) { return X.image(dir + 'img/' + k + '.webp' + v).then(function (i) { im[k] = i; }); })).then(function () { return im; }); }).then(function (im) {
      if (R !== r || r.meta.matchId !== m.matchId || !r.order) { r.loading = ''; if (R === r) setTimeout(soon, 300); return; } r.look = 0; r.last = null; r.endAt = 0; r.view = 'game'; r.match = m.matchId; r.ord = r.order.slice(); r.ended = 0; r.say = {}; r.t = {}; r.loading = '';
      var pls = ''; for (var pi = 0; pi < r.order.length; pi++) pls += '<div class="zm-pl p' + pi + '"></div>';
      page('<div class="zm-g" style="background-image:linear-gradient(rgba(30,12,70,.45),rgba(30,12,70,.45)),url(' + dir + 'img/bg.webp' + v + ')"><div class="zp-top"><button class="zp-b" data-m="leave">離開</button><b class="zp-nm">' + esc(g.name) + '</b><div class="zp-hud"><small>房間 ' + esc(m.roomCode) + '</small></div>' + (m.chat ? '<button class="zp-b" data-m="say">訊息</button>' : '') + '<button class="zp-b" data-m="help">說明</button></div><div class="zm-tb n' + r.order.length + '">' + (r.order.length > 2 ? '<div class="zm-pls">' + pls + '</div><div class="zm-st"></div>' : '<div class="zm-pl p0"></div><div class="zm-st"></div><div class="zm-pl p1"></div>') + '</div><div class="zm-tip" role="status"></div><div class="zp-lay" hidden></div></div>');
      if (r.spectator) { var sayButton = $('[data-m="say"]'); if (sayButton) sayButton.remove(); }
      else if (me.arenaVersion >= 1) { var top = $('.zm-g .zp-top'); var controls = D.createElement('span'); controls.innerHTML = (r.order.length === 2 ? '<button class="zp-b" data-m="draw">申請平手</button>' : '') + '<button class="zp-b" data-m="resign">投降</button>'; top.appendChild(controls); }
      var ui = r.ui = { my: r.spectator ? 0 : r.order.indexOf(me.uid) }, api = { stage: $('.zm-st'), img: im, sfx: X.sfx, move: move, act: function (t, f) { ui.act = f; ui.at = t; tip(); }, room: function () { var tb = $('.zm-tb'), b = tb.getBoundingClientRect(), pls = $('.zm-pls'); if (pls) return [b.width - 16, b.height - pls.offsetHeight - 34]; var side = getComputedStyle(tb).gridTemplateColumns.split(' ').length > 1, h0 = $('.p0').offsetHeight, h1 = $('.p1').offsetHeight; return side ? [b.width - 2 * (b.height < 420 ? 130 : 196) - 40, b.height - 16] : [b.width - 16, b.height - Math.max(h0, 64) - Math.max(h1, 64) - 42]; } };
      panel(); ui.inst = DEF[g.id].create(api); board(); ui.inst.fit(); W.AM.enter('arena', 'arena-' + g.id); X.sfx('go');
    }).catch(function (e) { r.loading = ''; if (R === r) { X.toast('遊戲載入失敗：' + e.message + '，重新連線中'); setTimeout(soon, 2000); } });
  }
  function rule() { return { size: R.size || 15, team: R.team || null, bots: R.bots || {} }; }
  function replay() { var A = [], i = 0; while (R.acts[i]) A.push(R.acts[i++]); return W.MP_R[R.meta.gameId].replay(R.order || [], A, rule(), { trust: 1 }); }
  function board() {
    var m = R.meta, u = R.ui; if (!u || !u.inst || !R.order) return; var S = R.S = replay(); u.can = !R.spectator && m.status === 'playing' && !m.paused && !S.over && net && R.turn && R.turn.uid === me.uid && !R.outMap[me.uid] && R.turn.n === S.n && (S.n > 0 || now() >= R.turn.at) && !R.sent; if (u.can && !u.was) X.sfx('turn'); u.was = u.can; u.inst.update(S, { can: u.can, my: u.my }); panel(); tip();
    if (!R.spectator && S.over && m.status === 'playing' && !R.t.judge0) { R.t.judge0 = 1; var l = R.acts[S.n - 1]; if (l && l.by === me.uid) judge(); } if (m.status === 'finished') { if (!R.endAt) R.endAt = Date.now(); after(); } else R.endAt = 0;
  }
  function left() { return R.turn ? Math.ceil((R.turn.at + R.meta.turnSec * 1000 - now()) / 1000) : 0; }
  function html(e, h) { if (e && e._h !== h) { e._h = h; e.innerHTML = h; } }
  function panel() {
    var m = R.meta, o = R.ui, live = m.status === 'playing' && !(R.S && R.S.over), L = R.order.length;
    for (var i = 0; i < L; i++) { var k = (o.my + i) % L, u = R.order[k], p = R.players[u], b = $('.zm-pl.p' + i); if (!b) continue; var bot = p && p.bot, t = live && R.turn && R.turn.uid === u, out = R.outMap && R.outMap[u], gone = !bot && !online(p) && u !== me.uid && !out, s = left(), keep = p ? Math.max(0, KEEP - Math.floor((now() - p.off) / 1000)) : 0;
      b.className = 'zm-pl p' + i + (t && !gone && !out ? ' turn' : '') + (gone ? ' gone' : '') + (out ? ' out' : ''); if (p) (R.nm = R.nm || {})[u] = p; p = p || R.nm && R.nm[u] || { n: '玩家', ch: 'explorer' };
      var col = o.inst && o.inst.color ? o.inst.color(k) : null, stone = !o.inst ? '' : (col ? '<i class="zm-stone" style="background:' + col + '"></i>' : '<img src="' + BASE + m.gameId + '/img/' + o.inst.icon(k) + '.webp?v=' + game(m.gameId).v + '" alt="">') + o.inst.info(k);
      html(b, saying(u) + X.face(p.ch) + '<span class="nm"><b>' + esc(p.n) + '</b><span class="s">' + stone + (R.team && m.mode === 'team' ? '・第 ' + ((R.team[k] || 0) + 1) + ' 隊' : '') + (bot ? '・電腦' : '') + (u === me.uid ? '（我）' : '') + '</span></span><span class="c' + (t && s <= 5 && !gone ? ' low' : '') + '">' + (out ? '<small>出局</small>' : live && gone ? '<small>斷線中</small><small>保留 ' + keep + ' 秒</small>' : t && !m.paused ? Math.max(0, Math.min(m.turnSec, s)) : '') + '</span>'); }
  }
  function tip() {
    var m = R.meta, u = R.ui, S = R.S || {}, b = $('.zm-tip'), t = ''; if (!b || !R.turn) return; var L = R.order.length, mine = R.turn.uid === me.uid, last = S.n && R.acts[S.n - 1], nm = function (x) { return esc((R.players[x] || (R.nm || {})[x] || {}).n || '玩家'); };
    var foes = R.order.filter(function (x) { return x !== me.uid && !R.outMap[x] && !(R.players[x] && R.players[x].bot); }), off = foes.filter(function (x) { return !online(R.players[x]); });
    if (R.spectator) { html(b, '<span>' + (m.status === 'finished' ? '觀戰結束' : '觀戰中・不能落子或發送訊息') + '</span>'); return; }
    if (R.draw && R.draw.by !== me.uid && R.draw.match === m.matchId && R.draw.expires > now() && m.status === 'playing') { html(b, '<span>對方申請平手</span><button class="zp-b" data-m="draw-accept">同意</button><button class="zp-b" data-m="draw-decline">拒絕</button>'); return; }
    if (m.status === 'finished') t = '對局結束'; else if (!net) t = '網路中斷，重新連線中…座位會保留 120 秒'; else if (m.paused) t = '老師暫停了對局'; else if (S.over) t = '結算中…'; else if (!S.n && now() < R.turn.at) t = '準備開始…你是' + (u.inst ? u.inst.info(u.my) : ''); else if (off.length) t = off.map(nm).join('、') + ' 斷線了，等回來；超過 120 秒就出局';
    else t = (last && last.m === 'pass' ? (last.uid === me.uid ? '你逾時，跳過一手。' : nm(last.uid) + ' 逾時，跳過一手。') : '') + (mine ? (u.at ? '確定下在這裡？' : '輪到你了！') : '等 ' + nm(R.turn.uid) + ' 下棋…'); html(b, '<span>' + t + '</span>' + (mine && u.at && u.can ? '<button class="zp-b big" data-m="act">' + esc(u.at) + '</button>' : ''));
  }
  /* 送出一手：動作、棋盤、換人三個位置同時寫入，任何一個不符合規則就全部不成立 */
  function send(mv, quiet) {
    var r = R, n = r.turn.n, u = r.turn.uid, p = 'rooms/' + r.id + '/', o = {}; if (r.sent) return; r.sent = 1; o[p + 'actions/' + n] = { uid: u, by: me.uid, m: mv, at: TS() }; if (mv !== 'pass' && W.MP_R[r.meta.gameId].board) o[p + 'state/board/' + mv] = n; o[p + 'state/turn'] = { uid: r.order[(n + 1) % r.order.length], n: n + 1, at: TS() };
    ref().update(o).then(function () { r.sent = 0; if (R === r) soon(); }).catch(function () { r.sent = 0; if (R === r) { if (mv !== 'pass' && !quiet) X.toast('這一手沒有成立，請再試一次'); soon(); } });
  }
  function move(m) { if (R && R.ui && R.ui.can) { R.ui.can = false; send(m); } }
  function every(k, ms) { var t = Date.now(); if (R.t[k] && t - R.t[k] < ms) return false; R.t[k] = t; return true; }
  function judge() { var r = R; if (r.spectator || r.judging || !every('judge', 15000)) return; r.judging = true; X.api('mpEnd', { room: r.id }).catch(function (e) { if (R === r && e.no) X.toast(why(e)); }).finally(function(){r.judging=false;}); } // 只在結束／斷線事件結算；失敗至少等 15 秒，不同時重複請求
  function tick() {
    var n = $('.zm-net'); if (n) netUI(n); if (!R || !R.meta || !net) { if (R && R.view === 'game' && R.ui) { board(); } return; } var m = R.meta, L = seats(), up = L.filter(function (u) { return online(R.players[u]); }), t = now();
    if (R.spectator) { if (R.ui && R.ui.inst) board(); return; }
    if (m.status !== 'playing') {
      if (m.status === 'waiting' && R.view === 'room') { var mine = R.players[me.uid]; if (m.hostUid === me.uid) { if (!mine.ready && every('rd', 3000)) ready(true); if (L.length === 2 && (m.quick || m.matchId) && up.length === 2 && L.every(function (u) { return R.players[u].ready; }) && every('go', 6000)) X.api('mpStart', { room: R.id }).catch(function () { }); } render(); }
      var bad = L.some(function (u) { var p = R.players[u], s = online(p) ? 0 : t - p.off; return s > (u === m.hostUid ? 21000 : KEEP * 1000 + 1000); }) || !R.players[m.hostUid] && L.length; if (bad && m.status === 'waiting' && up[0] === me.uid && every('chk', 10000)) X.api('mpCheck', { room: R.id }).catch(function () { }); return;
    }
    if (R.view !== 'game' || !R.turn || !R.order || !R.ui || !R.ui.inst) return; board(); if (!R || m.paused) return; if (R.S.over) { if (t - R.turn.at > 4000) judge(); return; } if (R.S.bad) return judge();
    var h = R.players[R.turn.uid], late = t - R.turn.at - m.turnSec * 1000, s = left(); if (R.turn.uid === me.uid && s <= 5 && s > 0 && R.ts !== s) { R.ts = s; X.sfx('count'); }
    if (R.outMap && R.outMap[R.turn.uid]) { if (every('skip', 800)) send('pass', 1); return; } // 出局玩家的回合立刻跳過
    if (h && h.bot && R.turn.uid !== me.uid && every('bot', 1200)) { var bm = W.MP_R[m.gameId].ai(R.S, R.order, rule(), R.order.indexOf(R.turn.uid)); return send(bm == null || bm < 0 ? 'pass' : String(bm), 1); } // 電腦玩家：用同一套 AI 幫它下，雲端會重算驗證；沒有合法落點就跳過
    if (R.ui && R.ui.can && R.S && R.S.canPass) return send('pass'); // 輪到自己但沒有合法落點（黑白棋）：自己送出 pass，雲端重播確認
    if (late > (R.turn.uid === me.uid ? 1700 : 3500) && (online(h) || h && h.bot || late > KEEP * 1000 + 1700) && every('pass', 2500)) send('pass');
    if (R.order.some(function (u) { var p = R.players[u]; return u !== me.uid && !(p && p.bot) && !R.outMap[u] && (!p || !online(p) && t - p.off > KEEP * 1000 + 1500); })) judge();
  }
  function after() { // 結果：等最後一顆棋子看清楚再顯示
    var m = R.meta, l = $('.zm-g > .zp-lay'), x = R.result || R.last, w = Date.now() - (R.endAt || 0); if (!l || !x) return; R.last = x; if (m.status === 'finished' && w < 1500) { if (!R.tm) R.tm = setTimeout(function () { R && (R.tm = 0); soon(); }, 1600 - w); return; }
    var wns = x.wins && x.wins.length ? x.wins : (x.win ? [x.win] : []), wname = function (u) { return esc(((R.players[u] || (R.nm || {})[u] || {}).n) || '玩家'); };
    if (R.spectator) { l.hidden = false; html(l, '<div class="zp-pn"><h3>對局結束</h3><p>' + (wns.length ? (x.team >= 0 ? '第 ' + (x.team + 1) + ' 隊' : wns.map(wname).join('、')) + ' 獲勝' : '平手或對局取消') + '</p><button class="zp-b" data-m="leave">回競技場</button></div>'); return; }
    var win = wns.indexOf(me.uid) >= 0, v = x.why === 'void', d = !wns.length && !v, W2 = R.ui.inst.why[x.why], here = R.ord.filter(function (u) { return u !== me.uid && R.players[u]; }).length, t = { agreed: ['雙方同意平手', '雙方同意平手'], resign: ['對方投降', '你已投降'], leave: ['對方離開了對局', '你離開了對局'], gone: ['對方斷線超過 120 秒', '你斷線超過 120 秒'], timeout: ['對方連續 3 次逾時', '你連續 3 次逾時'], void: ['這一局不計勝負', '這一局不計勝負'] }[x.why] || W2 || ['', ''];
    var sub = t[win || d || v ? 0 : 1]; if (!win && !d && !v && wns.length) sub = (x.team >= 0 ? '第 ' + (x.team + 1) + ' 隊獲勝' : wns.map(wname).join('、') + ' 獲勝');
    var ser = x.series || (m.series && m.series.games ? m.series : null), serT = ser && ser.bo > 1 ? '第 ' + ser.games + ' 局・' + Object.keys(ser.pts || {}).map(function (k) { return (k.charAt(0) === 't' ? '第 ' + (+k.slice(1) + 1) + ' 隊' : wname(k)) + ' ' + ser.pts[k] + ' 勝'; }).join('　') + (ser.done ? '・積分賽結束' : '') : '';
    if (!R.ended) { R.ended = 1; R.order0 = 1; W.AM.enter('arena', 'arena-result'); X.sfx(win ? 'win' : d || v ? 'draw' : 'lose'); } var p = (x.pts || {})[me.uid] || 0, c = (x.coin || {})[me.uid] || 0; l.hidden = false;
    html(l, '<div class="zp-pn"><p class="zm-rt' + (win ? '' : ' l') + '">' + (win ? (x.team >= 0 ? '你的隊伍贏了！' : '你贏了！') : v ? '對局取消' : d ? '平手' : '這局輸了') + '</p><p>' + sub + '</p>' + (serT ? '<p class="zm-ser">' + serT + '</p>' : '') + (v || !c && !p ? '' : '<p class="zp-get"><img src="' + BASE + 'shared/img/coin.webp" alt="">+' + c + ' 遊樂幣　<small>積分 ' + (p > 0 ? '+' : '') + p + '</small></p>') + (!m.arenaVersion && !v && (x.n < 10 || x.sec < 40) ? '<p>太短的對局不計獎勵和積分。</p>' : '') + (m.status === 'waiting' && here ? '<p class="zp-nb">對方想再來一局！</p>' : !here ? '<p>其他玩家已經離開房間。</p>' : '') + '<div class="zp-act"><button class="zp-b" data-m="leave">回大廳</button><button class="zp-b" data-m="look">看棋盤</button><button class="zp-b big" data-m="again">' + (here ? (ser && !ser.done ? '下一局' : '再來一局') : '等新對手') + '</button></div></div>');
    if (R.look) l.hidden = true; if (R.look) html($('.zm-tip'), '<span>對局結束</span><button class="zp-b big" data-m="look">看結果</button>');
  }
  function ready(v) { var r = R; ref('rooms/' + r.id + '/players/' + me.uid + '/ready').set(v).catch(function () { }); }
  function hostDo(a, d, t) { var id = R.id; wait(function () { return X.api(a, Object.assign({ room: id }, d)); }, t).catch(err); }

  function click(a, v, b) {
    if (a === 'arena-practice') { if (me && me.lock) return X.toast(me.lock); return W.AstraArena.openPractice(v, X).catch(err); }
    if (a === 'watch' && !arenaReady()) return X.toast('觀戰尚未開放，仍可使用快速配對、建立房間或人機練習。');
    if (a === 'arena-select') { var selected = game(v); if (!selected) return; if (me && me.lock) return X.toast(me.lock); gid = v; cache = {}; return modal('<h3>' + esc(selected.name) + '</h3><p>選擇對戰方式</p><div class="zp-act col"><button class="zp-b big" data-m="practice">與電腦練習</button><button class="zp-b" data-m="quick">線上快速配對</button><button class="zp-b" data-m="make">建立房間邀請朋友</button></div>'); }
    if (a === 'practice') { if (me && me.lock) return X.toast(me.lock); if (dlg) modal(null); return W.AstraArena.openPractice(gid, X).catch(err); }
    if (a === 'friend') return make(true);
    if (a === 'watch') return wait(function () { return X.api('mpWatch', { room: v }); }, '準備觀戰…').then(function(j){ enter(j.room, true); }).catch(err);
    if (a === 'close') return close(); if (a === 'retry') { ov.hidden = true; return open(gid); } if (a === 'shut') return modal(null); if (a === 'yes') { var f = yes; yes = null; modal(null); return f && f(); } if (a === 'tab') return show(v); if (a === 'opt') { b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); if (b.parentNode.dataset.k === 'max') { var n = +v, sz = $('[data-k="size"]'), mo = $('[data-k="mode"]'); if (sz) sz.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x.dataset.v === (n > 2 ? '19' : '15')); }); if (mo) { mo.style.opacity = n === 4 ? '' : '.45'; if (n !== 4) mo.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x.dataset.v === 'ffa'); }); } } return; }
    if (a === 'quick') return wait(function () { return X.api('mpQuick', matchPayload()); }, '尋找對手中…').then(function (j) { enter(j.room); R.msg = j.matched ? '' : arenaReady() ? '休閒配對中，有人加入後自動開始。沿用星光遊樂幣與每日上限。' : '配對中，有人加入後自動開始。沿用原五子棋對戰規則。'; }).catch(err);
    if (a === 'make') return make(); if (a === 'create') { var o = matchPayload({ type: $('[data-k="type"] .on').dataset.v, sec: +$('[data-k="sec"] .on').dataset.v }); var mx = $('[data-k="max"] .on'), md = $('[data-k="mode"] .on'), sz = $('[data-k="size"] .on'), bs = $('[data-k="bo"] .on'); if (mx) o.max = +mx.dataset.v; if (md && o.max === 4) o.mode = md.dataset.v; if (sz) o.size = +sz.dataset.v; if (bs) o.bo = +bs.dataset.v; return wait(function () { return X.api('mpCreate', o); }, '建立房間中…').then(function (j) { enter(j.room); }).catch(err); }
    if (a === 'join') return join({ room: v }); if (a === 'no') { ref('invites/' + me.uid + '/' + v).remove().catch(function () { }); delete invs[v]; return inv(); } if (a === 'ok') { var i = invs[v]; if (!i) return; delete invs[v]; inv(); return wait(function () { return X.api('mpJoin', { room: i.room, inv: v }); }, '加入房間中…').then(function (j) { enter(j.room); }).catch(function (e) { if (db) ref('invites/' + me.uid + '/' + v).remove().catch(function () { }); err(e); }); }
    if (!R) return; if (a === 'leave') return leave(); if (a === 'copy') { var c = R.meta.roomCode, bad = function () { X.toast('房間代碼：' + c); }; try { navigator.clipboard.writeText(c).then(function () { X.toast('已複製房間代碼'); }, bad); } catch (e) { bad(); } return; }
    if (R.spectator && a !== 'help') return;
    if (a === 'resign') return ask('確定投降？這一局會算你落敗。', '確認投降', function(){ hostDo('mpResign', {}, '結算中…'); });
    if (a === 'draw' || a === 'draw-accept' || a === 'draw-decline') return hostDo('mpDraw', { op: a === 'draw' ? 'request' : a === 'draw-accept' ? 'accept' : 'decline' });
    if (a === 'invite') return people('friend'); if (a === 'who') return people(v); if (a === 'send') { b.disabled = true; b.textContent = '邀請中'; return X.api('mpInvite', { room: R.id, uid: v }).then(function () { b.textContent = '已邀請'; setTimeout(function () { b.disabled = false; b.textContent = '再邀請'; }, 20000); }).catch(function (e) { b.disabled = false; b.textContent = '邀請'; err(e); }); }
    if (a === 'ready') return ready(!R.players[me.uid].ready); if (a === 'kick') { var kp = R.players[v]; return ask(kp && kp.bot ? '移除這位電腦玩家？' : '請「' + (kp && kp.n) + '」離開房間？', kp && kp.bot ? '移除' : '請他離開', function () { hostDo('mpKick', { uid: v }); }); } if (a === 'bot') return hostDo('mpBot', { add: 1 }, '召喚電腦…'); if (a === 'team') return hostDo('mpTeam', { uid: v }, '換隊中…'); if (a === 'sec') return hostDo('mpSet', { sec: +v }); if (a === 'mset') { var d = {}; d[b.dataset.k] = b.dataset.k === 'mode' ? v : +v; return hostDo('mpSet', d); } if (a === 'type') return hostDo('mpSet', { type: v }); if (a === 'start') { R.t.go = Date.now(); return hostDo('mpStart', {}, '對局開始…'); }
    if (a === 'say') return modal('<h3>快捷訊息</h3><div class="zm-say">' + SAY.map(function (t, i) { return '<button data-m="said" data-v="' + i + '">' + t + '</button>'; }).join('') + '</div>'); if (a === 'said') { modal(null); if (!every('say', 1800)) return X.toast('慢一點，等一下再送'); return ref('rooms/' + R.id + '/players/' + me.uid + '/msg').set({ k: +v, at: TS() }).catch(function () { X.toast('訊息沒有送出'); }); }
    if (a === 'help') { var g = game(R.meta.gameId); return modal('<h3>' + esc(g.name) + '</h3><ul class="zp-how">' + g.how.map(function (x) { return '<li><b>' + x[0] + '</b><span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>' + X.volUI().replace(/<label><span>音樂[\s\S]*?<\/label>/, '') + '<div class="zp-act"><button class="zp-b big" data-m="shut">返回</button></div>'); }
    if (a === 'act') return R.ui && R.ui.act && R.ui.act(); if (a === 'look') { R.look = !R.look; return after(); } if (a === 'again') { var r = R; r.look = 0; return wait(function () { return X.api('mpAgain', { room: r.id }); }).then(function () { if (R === r) { r.back = 1; r.last = null; r.endAt = 0; soon(); } }).catch(err); }
  }
  W.ZMulti = { accept: accept, playing: function () { return !!(R && !R.spectator && R.meta && R.meta.status === 'playing'); }, open: open, close: close, isOpen: function () { return !!(ov && !ov.hidden); }, define: function (id, d) { DEF[id] = d; }, _t: { room: function () { return R; }, me: function () { return me; }, db: function () { return db; } } };
})();
