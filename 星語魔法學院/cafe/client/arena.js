/* 競賽、排行榜、活動的畫面。競賽：大家拿到同一間店，各自經營，時間到把動作交給雲端重算；Firebase 只用來看誰在線上、準備好了沒、目前幾分（參考用）。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, Q = F.race, L = C.cloud, D = document, W = window, FB = '../js/vendor/firebase-', FBV = '-compat.js?v=13.5.1', KEY = 'cafe_race_';
  var hub = null, err = '', busy = false, app = null, db = null, me = '', root = '', off = 0, R = null, V = null, off_ = false, rank = {}, rk = 'inc', form = { kind: 'solo', sec: Q.sec[0], type: 'public' }, linking = null, who = '';
  function $(s) { return D.querySelector(s); } function esc(s) { return C.ui.esc(s); } function n(x) { return C.ui.n(x); }
  function show(k) { if (C.ui.open() === k) C.ui.show(k); }
  function now() { return Date.now() + off; }
  function no() { return !L.on() ? '這裡要登入帳號、連上雲端才能使用。現在是本機測試。' : ''; }
  function key() { try { var s = JSON.parse(localStorage.getItem('zodiac_session') || '{}'); return KEY + (s.username || ''); } catch (e) { return KEY; } }
  function note(o) { try { if (o) localStorage.setItem(key(), JSON.stringify(o)); else localStorage.removeItem(key()); } catch (e) { } } function noted() { try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch (e) { return null; } }
  /* ---------- 連線 ---------- */
  function script(u) { return new Promise(function (ok, bad) { if (script[u]) return ok(); var e = D.createElement('script'); e.src = u; e.onload = function () { script[u] = 1; ok(); }; e.onerror = function () { bad(new Error('多人連線的程式下載失敗，請檢查網路')); }; D.head.appendChild(e); }); }
  function say(e) { var c = String(e.code || ''); return /configuration-not-found|operation-not-allowed|admin-restricted/.test(c) ? '多人連線的登入功能還沒有開啟，請通知老師。' : /custom-token|invalid-credential/.test(c) ? '登入憑證沒有通過，請通知老師檢查設定。' : /network/.test(c) ? '網路不穩，沒有連上多人連線的伺服器。' : e.message; }
  function link(op) { // op：races 或 coop。第一次進多人房間才下載 Firebase、登入
    if (db) return L.ask({ op: op }); if (linking) return linking.then(function () { return L.ask({ op: op }); }); var got = null;
    linking = (W.firebase && W.firebase.auth && W.firebase.database ? [] : ['app', 'auth', 'database']).reduce(function (p, x) { return p.then(function () { return script(FB + x + FBV); }); }, Promise.resolve()).then(function () { return L.ask({ op: op, auth: true }); }).then(function (j) {
      got = j; me = j.uid; root = j.root; var Z = W.ZODIAC_CLOUD || {}, f = W.firebase, a, d; if (!Z.rtdb || !Z.firebase) throw new Error('多人連線還沒有設定完成'); app = f.initializeApp(Object.assign({}, Z.firebase, { databaseURL: Z.rtdb }), 'cf' + Date.now()); d = app.database();
      if (Z.emu) { d.useEmulator(Z.emu.host, Z.emu.port, { mockUserToken: { sub: me, cf: root.split('/')[1] } }); return d; } // 只給自動測試用的本機模擬器
      a = app.auth(); return a.setPersistence(f.auth.Auth.Persistence.NONE).then(function () { return a.signInWithCustomToken(j.token); }).then(function (u) { if (u.user.uid !== me) throw new Error('登入身分不一致'); return d; });
    }).then(function (d) { db = d; linking = null; db.ref('.info/serverTimeOffset').on('value', function (s) { off = +s.val() || 0; }); db.ref('.info/connected').on('value', function (s) { if (s.val() === true && R) seat(); }); return got; }, function (e) { linking = null; if (app) try { app.delete(); } catch (x) { } app = null; throw new Error(say(e)); });
    return linking;
  }
  /* Firebase 全站只有 100 條連線：離開房間 20 秒後就斷開這一條，要用時再接上 */
  var asleep = false, quietT = 0; function wake() { quietT = Date.now(); if (db && asleep) { asleep = false; db.goOnline(); } return db; }
  setInterval(function () { if (R || linking || C.co && C.co.inside()) quietT = Date.now(); else if (db && !asleep && Date.now() - quietT > 20000) { asleep = true; db.goOffline(); } }, 5000);
  function ref(p) { return wake().ref(root + '/rooms/' + R.id + (p ? '/' + p : '')); }
  function mine(p) { return ref('players/' + me + '/' + p); }
  function TS() { return W.firebase.database.ServerValue.TIMESTAMP; }
  function seat() { var r = R, c = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), old = r.cid; r.cid = c; if (old) mine('conn/' + old).remove().catch(function () { }); var o = mine('conn/' + c).onDisconnect(); o.remove().then(function () { if (R === r && r.cid === c) return mine('conn/' + c).set(TS()); }).catch(function () { }); }
  function enter(id) {
    leaveUI(); R = { id: id, meta: null, players: {} }; var r = R; r.f = ref().on('value', function (s) { if (R !== r) return; var v = s.val(); if (!v || !v.meta) return gone('房間已經關閉'); if (r.meta && v.meta.rev < r.meta.rev) return; r.meta = v.meta; r.players = v.players || {}; turn(); }, function () { if (R === r) gone(r.meta ? '你已經離開這個房間' : '沒辦法進入房間：安全規則還沒有更新，請通知老師。'); }); seat();
  }
  function leaveUI() { if (!R) return; var r = R; try { ref().off('value', r.f); if (r.cid && r.meta) { mine('conn/' + r.cid).onDisconnect().cancel(); mine('conn/' + r.cid).remove().catch(function () { }); } } catch (e) { } R = null; dot(false); }
  function gone(t) { leaveUI(); note(null); if (V) stop(); hub = null; C.ui.tip(t, 1); show('race'); }
  function dot(on) { var b = $('#bottom [data-v="race"]'); if (b) b.classList.toggle('dot', on); }
  /* ---------- 房間狀態改變 ---------- */
  function turn() {
    var m = R.meta, p = R.players[me] || {}; dot(true);
    if (m.st === 'play' && !p.fin && !(V && V.race.no === m.no) && now() < m.end + Q.late * 1000) start(); if (m.st !== 'play' && V) stop(); // 房主或老師結束了
    if (m.st === 'done' && R.seen !== m.no) { R.seen = m.no; note(null); var x = res().filter(function (r) { return r.u === me; })[0]; if (x) { C.snd.play(x.rk === 1 && !x.out ? 'lv' : 'pay'); if (x.coin) C.town.dot(true); } if (!C.ui.open() || C.ui.open() === 'race') C.ui.show('race', ''); else C.ui.tip('競賽結果出來了，到「競賽」查看'); }
    if (m.st === 'play' && p.fin) late(); show('race');
  }
  function res() { try { return JSON.parse(R.meta.res || '[]'); } catch (e) { return []; } }
  function late() { var r = R, no = r.meta.no; clearTimeout(r.t); r.t = setTimeout(function () { if (R === r && r.meta.st === 'play' && r.meta.no === no) L.ask({ op: 'raceEnd', room: r.id }).catch(function () { late(); }); }, Math.max(3000, r.meta.end + Q.late * 1000 - now() + 1500 + Math.random() * 3000)); }
  /* ---------- 比賽 ---------- */
  function start() {
    var m = R.meta, s = noted(), S = C.race.make(m.kind, m.seed), k = s && s.id === R.id && s.no === m.no ? s : null; V = { S: S, log: [], steps: 0, race: { id: R.id, no: m.no, start: m.start, end: m.end, n: C.race.steps(m.sec), kind: m.kind }, sent: 0 };
    if (k) try { C.replay(S, k.steps, k.log); V.log = k.log; V.steps = k.steps; } catch (e) { V.S = C.race.make(m.kind, m.seed); V.log = []; V.steps = 0; }
    keep(); C.ui.shut(); C.app.visit(V); bar(); C.app.look(); C.ui.tip(k ? '回到比賽' : Q.kinds[m.kind].tip);
  }
  function stop() { V = null; $('#visit').hidden = true; D.body.classList.remove('visiting'); C.app.visit(null); C.app.look(); }
  function keep() { if (V) note({ id: V.race.id, no: V.race.no, end: V.race.end, log: V.log, steps: V.steps }); }
  function at(v) { return Math.max(0, Math.min(v.race.n, Math.floor((now() - v.race.start) / 1000 / F.tick))); } // 現在應該走到第幾步：斷線或切走時店裡照常營業
  function send() { var v = V, r = v.race, tries = 0; v.done = 1; keep(); (function go() { L.ask({ op: 'raceFin', room: r.id, no: r.no, n: r.n, a: v.log }).then(function () { note(null); if (V === v) { stop(); C.ui.show('race', ''); } }, function (e) { if ((e.net || /時間還沒到/.test(e.message)) && ++tries < 12) return setTimeout(go, 1500 + tries * 700); note(null); C.ui.tip('成績沒有交出去：' + e.message, 1); if (V === v) { stop(); C.ui.show('race', ''); } }); })(); }
  function bar() {
    if (!V || !R) return; var r = V.race, left = Math.max(0, r.end - Math.max(now(), r.start)), wait = r.start - now(), s = C.race.score(V.S), sec = Math.ceil(left / 1000), P = R.players; if (V.steps - (V.kept || 0) > 30 || V.log.length !== V.kl) { V.kept = V.steps; V.kl = V.log.length; keep(); }
    if (V.steps >= r.n && !V.done) send(); if (!V.done && V.steps && now() - V.sent > 3000) { V.sent = now(); mine('live').set({ s: s.score, d: s.sold, at: TS() }).catch(function () { }); }
    C.ui.html('#visit', '<header class="ra"><div class="tm' + (sec <= 30 ? ' hot' : '') + '"><small>' + (wait > 0 ? '準備開始' : '剩下') + '</small><b>' + (wait > 0 ? Math.ceil(wait / 1000) : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')) + '</b></div><ol>' + Object.keys(P).map(function (u) { var p = P[u]; return { u: u, n: p.n, v: u === me ? s.score : p.live ? p.live.s : 0, c: p.conn, f: p.fin }; }).sort(function (a, b) { return b.v - a.v; }).map(function (p) { return '<li class="' + (p.u === me ? 'me' : '') + (p.c || p.f ? '' : ' gone') + '"><span>' + esc(p.n) + '</span><b>' + n(p.v) + '</b></li>'; }).join('') + '</ol><button class="pill shut" data-a="ar-quit">放棄</button></header><footer><div class="hp"><b>' + Q.kinds[r.kind].name + '</b><small>' + (V.done ? '時間到！正在交成績…' : '完成 ' + s.sold + ' 單・失敗 ' + s.fail + '・滿意度 ' + s.sat + '%') + '</small></div><div class="bt"><button class="b go" data-a="next"' + (V.done || wait > 0 ? ' disabled' : '') + '>做下一件<kbd>空白鍵</kbd></button></div></footer>');
  }
  /* ---------- 競賽面板 ---------- */
  function load(force) { if (busy || !force && hub) return; busy = true; err = ''; link('races').then(function (j) { hub = j; if (j.room && !R) enter(j.room); }, function (e) { err = e.message; }).then(function () { busy = false; show('race'); }); }
  function seg(k, L) { return '<div class="tabs">' + L.map(function (x) { return '<button data-a="ar-set" data-n="' + k + '" data-v="' + x[0] + '"' + (String(form[k]) === String(x[0]) ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>'; }
  function panel() {
    var m = no() || (off_ ? '競賽目前關閉中，老師開放後就能參加。' : ''), h; if (m) return { t: '競賽', h: '<p class="hint">' + m + '</p>', c: '', sub: '' }; if (R && R.meta) return room(); if (!hub && !err) load(); if (!hub || busy && !hub) return { t: '競賽', h: err ? '<p class="no">' + esc(err) + '</p><button class="b" data-a="ar-re">再試一次</button>' : '<p class="hint">連線中…</p>', c: '', sub: '' };
    h = '<p class="hint">2～4 人同時經營一模一樣的店，時間到分數最高的人獲勝。比賽時自己的店會暫停。今天有獎勵的場次 ' + hub.day + '／' + Q.day + '。</p>' + (err ? '<p class="no">' + esc(err) + '</p>' : '') + '<div class="rq"><button class="b go" data-a="ar-quick">快速加入</button><label class="fd"><span>房間代碼</span><input id="arc" maxlength="8" autocomplete="off" placeholder="6 個字"></label><button class="b" data-a="ar-code">加入</button></div><h3>公開房間 <button class="lk" data-a="ar-re">重新整理</button></h3><div class="li tw">' + (hub.list.map(function (x) { return '<article><img src="' + A.ui.race + '" alt=""><div><b>' + esc(x.host) + '的房間</b><small>' + Q.kinds[x.kind].name + '・' + x.sec / 60 + ' 分鐘・' + x.n + '／' + Q.max + ' 人</small></div><button class="b go" data-a="ar-join" data-v="' + x.id + '">加入</button></article>'; }).join('') || '<p class="hint">現在沒有等待中的公開房間。</p>') + '</div><h3>建立房間</h3>' + seg('kind', Object.keys(Q.kinds).map(function (k) { return [k, Q.kinds[k].name]; })) + '<p class="hint">' + Q.kinds[form.kind].tip + '</p>' + seg('sec', Q.sec.map(function (s) { return [s, s / 60 + ' 分鐘']; })) + seg('type', [['public', '公開'], ['private', '私人（用代碼加入）']]) + '<button class="b go" data-a="ar-new">建立房間</button>';
    return { t: '競賽', h: h, c: 'wide', sub: '' };
  }
  function room() {
    var m = R.meta, P = R.players, U = Object.keys(P).sort(function (a, b) { return P[a].no - P[b].no; }), host = m.host === me, h, f = '', all = U.length > 1 && U.every(function (u) { return u === m.host || P[u].ready; });
    if (m.st === 'done') { h = '<ol class="rs2">' + res().map(function (x) { return '<li class="' + (x.u === me ? 'me' : '') + '"><b class="k">' + (x.out ? '－' : x.rk) + '</b><div><b>' + esc(x.n) + '</b><small>' + (x.out ? '沒有完成比賽' : '營業額 ' + n(x.inc) + '・完成 ' + x.sold + ' 單・失敗 ' + x.fail + '・滿意度 ' + x.sat + '%') + '</small>' + (x.u === me && x.no && !x.out ? '<small class="no">' + esc(x.no) + '</small>' : '') + '</div><div class="v"><b>' + n(x.score) + '</b><small>' + (x.coin ? C.ui.coin(x.coin) + ' 積分 ＋' + x.pts : '') + '</small></div></li>'; }).join('') + '</ol>' + (res().some(function (x) { return x.u === me && x.coin; }) ? '<p class="hint">獎勵放在「好友 → 信箱」，收下就會入帳。</p>' : ''); f = '<button class="b" data-a="ar-leave">離開房間</button>' + (host ? '<button class="b go" data-a="ar-again">再比一場</button>' : '<span class="sum">等房主再開一場</span>'); return { t: '比賽結果', h: h, c: '', f: f, sub: '' }; }
    h = '<p class="cd"><small>房間代碼</small><b>' + esc(m.code) + '</b><small>' + Q.kinds[m.kind].name + '・' + m.sec / 60 + ' 分鐘・' + (m.type === 'public' ? '公開' : '私人') + '</small></p><p class="hint">' + (m.st === 'play' ? '你的成績已經交出，等其他人比完。' : Q.kinds[m.kind].tip + '。每個人的店和客人都一樣，比的是手腳和順序。') + '</p><ul class="pl">' + U.map(function (u) { var p = P[u]; return '<li class="' + (p.conn ? '' : 'gone') + '"><div><b>' + esc(p.n) + (u === me ? '（我）' : '') + '</b><small>' + esc(p.shop) + '・Lv.' + p.lv + '</small></div><i>' + (!p.conn ? '斷線' : m.st === 'play' ? p.fin ? '已完成' : '比賽中 ' + (p.live ? n(p.live.s) : '') : u === m.host ? '房主' : p.ready ? '準備好了' : '還沒準備') + '</i>' + (host && u !== me && m.st === 'wait' ? '<button class="lk" data-a="ar-kick" data-v="' + u + '">移除</button>' : '') + '</li>'; }).join('') + '</ul>';
    if (m.st === 'wait') f = '<button class="b" data-a="ar-leave">離開房間</button>' + (host ? '<button class="b go" data-a="ar-go"' + (all ? '' : ' disabled') + '>' + (U.length < 2 ? '等其他人加入' : all ? '開始比賽' : '等大家準備好') + '</button>' : '<button class="b go" data-a="ar-ready">' + ((P[me] || {}).ready ? '取消準備' : '準備好了') + '</button>'); return { t: '競賽房間', h: h, c: '', f: f, sub: '' };
  }
  /* ---------- 排行榜 ---------- */
  var BD = { inc: ['本週營業額', function (x) { return C.ui.coin(x.v); }], lv: ['店鋪等級', function (x) { return 'Lv.' + x.v; }], rate: ['商業街評價', function (x) { return x.v.toFixed(1) + '★（' + x.x + ' 則）'; }], race: ['競賽積分', function (x) { return x.v + ' 分'; }] };
  function ranks(S, sub) {
    var m = no(), k = BD[sub] ? sub : 'inc', j = rank[k], h; if (m) return { t: '排行榜', h: '<p class="hint">' + m + '</p>', c: '', sub: k }; if (!j || Date.now() - j.t > 6e4 && !j.w) { rank[k] = j = Object.assign(j || {}, { w: 1, t: Date.now() }); L.ask({ op: 'rank', board: k }).then(function (r) { r.t = Date.now(); rank[k] = r; }, function (e) { rank[k] = { t: Date.now(), e: e.message }; }).then(function () { show('rank'); }); }
    h = C.ui.tabs(Object.keys(BD).map(function (b) { return [b, BD[b][0]]; }), k); if (j.e) h += '<p class="no">' + esc(j.e) + '</p>'; else if (!j.list) h += '<p class="hint">讀取中…</p>'; else {
      var l = j.last, w = l.my.reduce(function (s, x) { return s + x.coin; }, 0); if (l.my.length) h += '<div class="pay au"><b>上週名次</b><span>' + l.my.map(function (x) { return (x.b === 'inc' ? '營業額' : '競賽') + '第 ' + x.rk + ' 名'; }).join('、') + '</span><button class="b go" data-a="ar-prize"' + (l.got || !w ? ' disabled' : '') + '>' + (l.got ? '已領取' : '領取 ' + C.ui.coin(w)) + '</button></div>';
      h += '<p class="hint">' + (j.my ? '我是第 <b>' + j.my.rk + '</b> 名，' + BD[k][1](j.my) : k === 'rate' ? '我還沒上榜：至少要有 ' + F.rank.rev + ' 則評價' : k === 'race' ? '我這週還沒有積分' : '我這週還沒有營業額') + '。' + (k === 'inc' || k === 'race' ? '每週一重新計算，前 ' + F.rank.coin.length + ' 名有獎勵。' : '') + '每 10 分鐘更新。</p>' + (j.list.length ? '<ol class="rs2">' + j.list.map(function (x, i) { return '<li class="' + (x.me ? 'me' : '') + '"><b class="k">' + (i + 1) + '</b><div><b>' + esc(x.shop) + '</b><small>' + esc(x.n) + '・Lv.' + x.lv + '</small></div><div class="v"><b>' + BD[k][1](x) + '</b></div></li>'; }).join('') + '</ol>' : '<p class="hint">還沒有人上榜。</p>');
      if (l.inc.length && (k === 'inc' || k === 'race')) h += '<p class="hint">上週' + BD[k][0].replace('本週', '') + '前三名：' + (l[k].map(esc).join('、') || '沒有') + '</p>'; }
    return { t: '排行榜', h: h, c: 'wide', sub: k };
  }
  /* ---------- 活動 ---------- */
  var CAT = { sweet: '甜點', drink: '飲料', bake: '烘焙', meal: '餐點' };
  function when(t) { return new Date(t).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); }
  function events(S) {
    var m = no(), t = L.now(), E = S.ev || []; if (m) return { t: '活動', h: '<p class="hint">' + m + '</p>', c: '', sub: '' };
    return { t: '活動', c: '', sub: '', h: E.map(function (e) { var st = t < e.from ? '即將開始' : t < e.to ? '進行中' : '已結束', c = (S.evp || {})[e.id] || 0, B = [['inc', '售價'], ['exp', '經驗'], ['guest', '客人']].filter(function (x) { return e[x[0]] > 1; }).map(function (x) { return '<em>' + x[1] + ' ×' + e[x[0]] + '</em>'; }).join(''); return '<section class="evt"><h3>' + esc(e.name) + '<i class="' + (st === '進行中' ? 'on' : '') + '">' + st + '</i></h3><p>' + when(e.from) + ' ～ ' + when(e.to) + '</p><p class="mx">' + B + '</p>' + (st === '進行中' && B && S.day.st !== 'closed' && !(S.day.ev && S.day.ev.ids.indexOf(e.id) >= 0) ? '<p class="hint">今天開店時活動還沒開始，下一個營業日才有加成。</p>' : '') + (e.goals.length ? '<div class="gl">' + e.goals.map(function (g, i) { var got = (S.evg || {})[e.id + '/' + i]; return '<div><span>活動營業中賣出 ' + g[0] + ' 份' + (CAT[e.cat] || '料理') + '</span><i class="bar"><u style="width:' + Math.min(100, c / g[0] * 100) + '%"></u></i><small>' + Math.min(c, g[0]) + '／' + g[0] + '</small><button class="b go" data-a="evget" data-v="' + e.id + '" data-n="' + i + '"' + (got || c < g[0] ? ' disabled' : '') + '>' + (got ? '已領取' : C.ui.coin(g[1])) + '</button></div>'; }).join('') + '</div>' : '') + '</section>'; }).join('') || '<p class="hint">目前沒有活動。</p>' };
  }
  function ready(S) { return (S.ev || []).some(function (e) { return e.goals.some(function (g, i) { return ((S.evp || {})[e.id] || 0) >= g[0] && !(S.evg || {})[e.id + '/' + i]; }); }); }
  /* ---------- 按鈕 ---------- */
  var lock = false; function run(o, ok) { if (lock) return; lock = true; D.body.classList.add('wait'); L.ask(o).then(ok).catch(function (e) { C.ui.tip(e.message, 1); if (/房間已經關閉|不在這個房間/.test(e.message) && R) gone(e.message); }).then(function () { lock = false; D.body.classList.remove('wait'); show('race'); show('rank'); }); }
  function into(j) { err = ''; enter(j.room); }
  function click(a, v, b) {
    if (a === 'ar-re') { hub = db ? hub : null; load(true); show('race'); } else if (a === 'ar-set') { var c = $('#arc').value; form[b.dataset.n] = b.dataset.n === 'sec' ? +v : v; C.ui.show('race'); $('#arc').value = c; }
    else if (a === 'ar-new') run({ op: 'raceNew', kind: form.kind, sec: form.sec, type: form.type }, into); else if (a === 'ar-join') run({ op: 'raceJoin', room: v }, into); else if (a === 'ar-quick') run({ op: 'raceJoin', quick: true }, into);
    else if (a === 'ar-code') { var t = $('#arc').value.trim(); if (!t) return C.ui.tip('請輸入房間代碼', 1); run({ op: 'raceJoin', code: t }, into); }
    else if (a === 'ar-leave') run({ op: 'raceLeave', room: R.id }, function () { leaveUI(); hub = null; }); else if (a === 'ar-quit') { if (V && !V.done && confirm('放棄這場比賽嗎？會算成沒有完成。')) run({ op: 'raceLeave', room: R.id }, function () { note(null); leaveUI(); if (V) stop(); hub = null; C.ui.tip('已經離開比賽'); }); }
    else if (a === 'ar-ready') mine('ready').set(!(R.players[me] || {}).ready).catch(function () { C.ui.tip('沒有送出，請再按一次', 1); }); else if (a === 'ar-kick') run({ op: 'raceKick', room: R.id, uid: v }, function () { }); else if (a === 'ar-go') run({ op: 'raceGo', room: R.id }, function () { }); else if (a === 'ar-again') run({ op: 'raceAgain', room: R.id }, function () { });
    else if (a === 'ar-prize') run({ op: 'rankGet' }, function (j) { C.snd.play('lv'); C.ui.tip('領到 ' + j.coin + ' 咖啡幣，放在「好友 → 信箱」'); C.town.dot(true); Object.keys(rank).forEach(function (k) { if (rank[k].last) rank[k].last.got = true; }); });
  }
  C.panels.race = panel; C.panels.rank = ranks; C.panels.event = events;
  C.arena = { net: { link: link, db: wake, me: function () { return me; }, root: function () { return root; }, now: now }, click: click, bar: bar, at: at, ready: ready, bye: keep, racing: function () { return !!V; }, opened: function (r) { off_ = r.race === false; var s = noted(); if (s && !R && !off_) { if (Date.now() < s.end + Q.late * 1000) load(true); else note(null); } } };
})();
