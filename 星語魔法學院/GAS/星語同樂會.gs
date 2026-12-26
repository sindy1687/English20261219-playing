/**
 * 星語同樂會 Astra Party（獨立檔案，排在「星語魔法學院雲端」「星語即時層」「星語公會」「星辰遊樂園」「星辰多人遊戲」下面）
 *
 * 沒有新的密鑰：沿用 FB_SECRET（即時層）和 GUILD_SA（公會）。設定步驟見 GAS/雲端設定說明.md。
 *
 * 分工：
 *   Realtime Database  party/…：房間、題目、作答、搶答、分數。主持人和玩家直接連線，不經過這裡，也不輪詢
 *   Firestore          partyBanks 題庫、partyGames 每場紀錄、partyPlayers 玩家戰績（測試模式加上 test_）。網頁不能直接讀寫
 *   Apps Script（這裡） 身分、建房、加入、開始、結束、獎勵。獎勵依「雲端重新批改」的答對題數，不看主持人給的分數
 */
var PT_DEF = { on: true, mode: 'test', testers: [], host: 'all', own: true, cap: 60, right: 2, games: { quiz: true } };
var PT_GAMES = { quiz: '星語搶答王' }, PT_MAX = 50, PT_WATCH = 10, PT_QMAX = 100, PT_TYPES = ['mc', 'tf', 'fill', 'open', 'buzz'];
/* pt-rules 開始：由 tools/同步遊樂園規則.cjs 從 games/party/rules.js 產生，請不要手動修改 */
/* 星語同樂會：判分（網頁和雲端共用）。ans：選擇題是選項編號、是非題 0＝是 1＝否、填空題可用 / 分開多個答案；open（自由作答）和 buzz（搶答）由主持人評分 */
function ptNorm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s'’"“”.,!?，。！？、；：;:（）()\-]/g, ''); }
function ptJudge(type, ans, a) { // true／false；需要主持人評分的回傳 null
  if (type === 'open' || type === 'buzz') return null; if (a == null || a === '') return false; if (type === 'mc' || type === 'tf') return String(a) === String(ans);
  var x = ptNorm(a); return !!x && String(ans).split('/').some(function (k) { return ptNorm(k) === x; });
}
function ptPoints(pts, sec, left, speed) { // 答對的分數：開啟速度加成時，越快越高（最低一半）
  if (!speed) return pts; var r = Math.max(0, Math.min(1, left / (sec * 1000))); return Math.round(pts * (0.5 + 0.5 * r));
}
/* pt-rules 結束 */

/* ---------- 設定（指令碼屬性 PARTY_CFG） ---------- */
function ptCfg() { return ptCfgClean(parse(PropertiesService.getScriptProperties().getProperty('PARTY_CFG') || '') || {}); }
function ptCfgClean(o) {
  var n = function (v, a, b, d) { v = Math.floor(+v); return v >= a && v <= b ? v : d; };
  return { on: o.on !== false, mode: o.mode === 'live' ? 'live' : 'test', testers: (Array.isArray(o.testers) ? o.testers : []).map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, 60), host: o.host === 'staff' ? 'staff' : 'all', own: o.own !== false, cap: n(o.cap, 0, 200, PT_DEF.cap), right: n(o.right, 0, 10, PT_DEF.right), games: { quiz: !(o.games && o.games.quiz === false) } };
}
function ptC(name) { return (ptCfg().mode === 'live' ? '' : 'test_') + name; }
function ptGet(p) { return mpFb('get', p, undefined, '', 'party'); }
function ptPatch(o) { var K = Object.keys(o); K.forEach(function (k) { if (K.some(function (p) { return k !== p && k.indexOf(p + '/') === 0; })) delete o[k]; }); return mpFb('patch', '', o, '', 'party'); }
function ptHash(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8).slice(0, 8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function ptCk(cls) { return cls ? 'c' + ptHash('cls:' + cls) : ''; }
/* ---------- 身分 ---------- */
function ptMe(b, play) {
  mpInit(); var u = auth(b), c = ptCfg(), staff = !!PERMS[u.role] && PERMS[u.role].indexOf('learn') >= 0; if (PERMS[u.role] && !staff) throw new Error('這個身分不能使用同樂會');
  if (!mpReady()) throw new Error('同樂會還沒有設定完成'); if (!staff && (!c.on || c.mode !== 'live' && c.testers.indexOf(u.name) < 0)) throw new Error(c.on && c.mode !== 'live' ? '同樂會測試中，還沒有開放' : '同樂會目前沒有開放');
  if (staff) return { u: u, name: u.name, uid: 't' + ptHash('staff:' + u.name), n: ptStaffN(u.name), ch: 'owl', t: '老師', cls: '', staff: true, cfg: c, scope: tScope(u), rule: null };
  var m = mpMe(b, play); return { u: u, name: u.name, uid: m.uid, n: m.n, ch: m.ch, t: m.t, cls: m.cls, staff: false, cfg: c, lock: m.lock, rule: m.rule };
}
function ptStaffN(name) { var r = rows('user').filter(function (x) { return String(x[0]) === name; })[0]; return cleanTxt(r && r[7] || '老師', 16); }
function ptId(id) { id = String(id || ''); if (!/^[A-Za-z0-9]{8,24}$/.test(id)) throw new Error('房間編號不正確'); return id; }
function ptLoad(id) { var r = ptGet('rooms/' + ptId(id)); if (!r || !r.meta || r.meta.status === 'closed') throw new Error('這個房間已經關閉'); r.id = id; r.players = r.players || {}; return r; }
function ptMeta(id) { var m = ptGet('rooms/' + ptId(id) + '/meta'); if (!m || !m.roomId || m.status === 'closed') throw new Error('這個房間已經關閉'); return m; }
function ptHostMeta(b, me) { var m = ptMeta(b.room); if (m.hostUid !== me.uid) throw new Error('只有主持人可以這樣做'); return m; }
function ptList(m, n, o) { // 清單摘要：公開房間、班級房間各自一份；私人房間不列出
  var v = m.status === 'waiting' || m.status === 'playing' ? { hn: m.hostName, hc: m.hostCh, title: m.title, n: n, max: m.maxPlayers, st: m.status, at: m.createdAt } : null; o['index/' + m.roomId] = { code: m.roomCode, host: m.hostAcc || '', st: m.status, at: m.createdAt, up: Date.now(), type: m.roomType, cls: m.cls || '', title: m.title, hn: m.hostName, n: n, max: m.maxPlayers };
  if (m.roomType === 'public') o['lobby/' + m.roomId] = v; if (m.roomType === 'class') o['cls/' + ptCk(m.cls) + '/' + m.roomId] = v; return o;
}
function ptDrop(id, x, o) { o['rooms/' + id] = null; o['index/' + id] = null; o['lobby/' + id] = null; if (x.cls) o['cls/' + ptCk(x.cls) + '/' + id] = null; if (x.code) o['codes/' + x.code] = null; return o; }
function ptSweep() { var c = txCache(); if (c && c.get('pt_sweep')) return; if (c) c.put('pt_sweep', '1', 300); var ix = ptGet('index') || {}, o = {}, now = Date.now(); Object.keys(ix).slice(0, 80).forEach(function (id) { var x = ix[id]; if (now - (x.up || 0) > (x.st === 'finished' ? 1 : x.st === 'closed' ? .5 : 5) * 3600e3) ptDrop(id, x, o); }); if (Object.keys(o).length) ptPatch(o); }
function ptCount(P) { var n = 0; Object.keys(P || {}).forEach(function (u) { if (P[u].role === 'play') n++; }); return n; }
/* ---------- 題目 ---------- */
function ptQ(x) { // 整理一題；格式不對回傳 null
  if (!x || PT_TYPES.indexOf(x.type) < 0) return null; var t = function (v, n) { return String(v == null ? '' : v).replace(/[<>\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, n); }, q = { type: x.type, q: t(x.q, 300), o: '', ans: t(x.ans, 200), pts: Math.max(10, Math.min(1000, Math.round(+x.pts) || 100)), sec: Math.max(5, Math.min(600, Math.round(+x.sec) || 20)) }; if (!q.q) return null;
  if (x.type === 'mc') { var L = String(x.o || '').split('\n').map(function (s) { return t(s, 80); }).filter(Boolean).slice(0, 6); if (L.length < 2 || !(+q.ans >= 0 && +q.ans < L.length && +q.ans % 1 === 0) || q.ans === '') return null; q.o = L.join('\n'); q.ans = String(+q.ans); } else if (x.type === 'tf') { if (q.ans !== '0' && q.ans !== '1') return null; q.o = '是\n否'; } else if (x.type === 'fill' && !ptNorm(q.ans)) return null; return q;
}
function ptGen(o) { // 從學院單字庫出選擇題：英翻中、中翻英
  var B = wbBank(), lv = o.lv === 'junior' ? 'junior' : 'elem', a = Math.max(1, Math.floor(+o.from) || 1), z = Math.max(a, Math.floor(+o.to) || 60), ids = {}; B.stages.forEach(function (s) { if (s.lv === lv && s.stage >= a && s.stage <= z) s.words.forEach(function (w) { ids[w] = 1; }); });
  var W = Object.keys(ids).map(function (k) { return B.by[k]; }).filter(function (w) { return w && !w.off && w.zh && w.zh.length < 40; }); if (W.length < 6) throw new Error('這個範圍的單字不夠出題'); var n = Math.max(1, Math.min(50, Math.floor(+o.n) || 10)), P = pkShuffle(W.slice(), Math.random).slice(0, n), sec = +o.sec || 15;
  return P.map(function (w, i) { var zh = i % 2, f = function (x) { return zh ? x.en : x.zh; }, L = [f(w)], S = pkShuffle(W.slice(), Math.random); for (var k = 0; k < S.length && L.length < 4; k++) if (S[k].en !== w.en && S[k].zh !== w.zh && L.indexOf(f(S[k])) < 0) L.push(f(S[k])); pkShuffle(L, Math.random); return ptQ({ type: 'mc', q: zh ? '「' + w.zh + '」的英文是？' : '「' + w.en + '」是什麼意思？', o: L.join('\n'), ans: String(L.indexOf(f(w))), pts: 100, sec: sec }); }).filter(Boolean);
}
function ptBankCan(me, d, edit) { return !!d && (me.staff ? !edit || me.scope === null || d.by === me.name : !edit && d.open !== false); }
function ptBanks(me) { return gdQuery('', { select: { fields: ['title', 'by', 'byName', 'open', 'n', 'up'].map(function (f) { return { fieldPath: f }; }) }, from: [{ collectionId: 'partyBanks' }], orderBy: [{ field: { fieldPath: 'up' }, direction: 'DESCENDING' }], limit: 100 }).filter(function (d) { return ptBankCan(me, d); }).map(function (d) { return { id: d._id, title: d.title, by: d.byName || '', n: d.n, open: d.open !== false, up: d.up, edit: ptBankCan(me, d, 1) }; }); }
function ptPick(me, b) { // 取得要放進房間的題目
  if (b.gen) return ptGen(b.gen); if (!b.bank) return []; var d = gdRead(['partyBanks/' + ptId(b.bank)])[0]; if (!ptBankCan(me, d)) throw new Error('找不到這份題庫'); var L = (parse(d.items) || []).map(ptQ).filter(Boolean); if (b.mix) pkShuffle(L, Math.random); return L;
}
function ptAdd(id, L, o, have) { if (have + L.length > PT_QMAX) L = L.slice(0, Math.max(0, PT_QMAX - have)); var t = Date.now().toString(36); L.forEach(function (q, i) { o['rooms/' + id + '/bank/b' + t + ('00' + i).slice(-3)] = q; }); return L.length; }
/* ---------- 動作 ---------- */
var PT_ACT = {
  /** 進入同樂會：核對星語帳號，發給這個人自己的 Firebase 憑證 */
  ptAuth: function (b) {
    var me = ptMe(b), ck = ptCk(me.cls), cl = me.staff ? { pt: true, staff: true } : { pt: true }; if (ck) cl.cls = ck; var o = { token: mpToken(me.uid, cl), uid: me.uid, name: me.n, ch: me.ch, cls: me.cls, ck: ck, staff: me.staff, own: me.staff || me.cfg.own, lock: me.lock || '', host: me.staff || me.cfg.host === 'all', test: me.cfg.mode !== 'live', now: Date.now() };
    if (me.staff) { var cm = clsOfAll(), C = {}; Object.keys(cm).forEach(function (n) { if (cm[n] && inScope(me.scope, cm[n])) C[cm[n]] = 1; }); o.classes = Object.keys(C).sort(); } return o;
  },
  ptBanks: function (b) { var me = ptMe(b); if (!me.staff && me.cfg.host !== 'all') throw new Error('目前只有老師可以主持'); return { list: ptBanks(me) }; },
  ptCreate: function (b) {
    var me = ptMe(b, 1), c = me.cfg, type = String(b.type || 'public'); if (!me.staff && c.host !== 'all') throw new Error('目前只有老師可以主持'); if (!c.games.quiz) throw new Error('這款遊戲目前沒有開放'); if (['public', 'private', 'class'].indexOf(type) < 0) throw new Error('房間種類不正確');
    var cls = ''; if (type === 'class') { cls = me.staff ? String(b.cls || '') : me.cls; if (!cls || me.staff && !inScope(me.scope, cls)) throw new Error(me.staff ? '請選擇您負責的班級' : '你還沒有分配班級'); }
    ptSweep(); var ix = ptGet('index') || {}, mine = Object.keys(ix).filter(function (k) { return ix[k].host === me.name && (ix[k].st === 'waiting' || ix[k].st === 'playing'); }); if (mine.length >= 3) throw new Error('你已經開了 3 個房間，請先結束舊的房間');
    var L = ptPick(me, b), id = mpNewId(), code = '', i, o = {}; for (i = 0; i < 6 && !code; i++) { code = String(Math.floor(100000 + Math.random() * 900000)); if (ptGet('codes/' + code)) code = ''; } if (!code) throw new Error('暫時不能建立房間，請再試一次');
    var tm = Math.floor(+b.teams) || 0, m = { roomId: id, roomCode: code, gameId: 'quiz', hostUid: me.uid, hostName: me.n, hostCh: me.ch, staff: me.staff, own: me.staff || c.own, roomType: type, cls: cls, maxPlayers: Math.max(2, Math.min(PT_MAX, Math.floor(+b.max) || PT_MAX)), teams: tm >= 2 && tm <= 4 ? tm : 0, speed: b.speed !== false, title: me.staff && cleanTxt(b.title, 24).trim() || me.n + ' 的同樂會', status: 'waiting', createdAt: Date.now(), test: c.mode !== 'live', matchId: '' };
    o['rooms/' + id + '/meta'] = m; o['rooms/' + id + '/host'] = { off: Date.now() }; ptAdd(id, L, o, 0); o['codes/' + code] = id; m.hostAcc = me.name; ptList(m, 0, o); delete m.hostAcc; ptPatch(o); return { room: id, code: code, host: true };
  },
  /** 加入：不用全站的鎖，50 個人同時加入也不會排隊 */
  ptJoin: function (b) {
    var me = ptMe(b), id = b.room, code = String(b.code || '').replace(/\D/g, ''); if (code) { id = ptGet('codes/' + code.slice(0, 6)); if (!id) throw new Error('找不到這個房間代碼'); }
    var m = ptMeta(id), P = ptGet('rooms/' + id + '/players') || {}, old = P[me.uid]; if (m.hostUid === me.uid) return { room: id, code: m.roomCode, host: true }; if (old) return { room: id, code: m.roomCode, role: old.role };
    if (me.lock) throw new Error(me.lock); if (m.status === 'finished') throw new Error('這一場已經結束了'); if (m.roomType === 'class' && !me.staff && me.cls !== m.cls) throw new Error('這是「' + m.cls + '」的班級房間'); if (m.roomType === 'private' && !code) throw new Error('私人房間要輸入代碼');
    var n = ptCount(P), role = b.watch ? 'watch' : 'play', w = Object.keys(P).length - n; if (role === 'play' && n >= m.maxPlayers) role = 'watch'; if (role === 'watch' && w >= PT_WATCH) throw new Error('房間已經滿了');
    var T = [0, 0, 0, 0]; Object.keys(P).forEach(function (u) { if (P[u].role === 'play' && P[u].team) T[P[u].team - 1]++; }); var tm = m.teams && role === 'play' ? T.slice(0, m.teams).indexOf(Math.min.apply(null, T.slice(0, m.teams))) + 1 : 0, now = Date.now(), o = {}, p = 'rooms/' + id + '/players/' + me.uid;
    o[p] = { n: me.n, ch: me.ch, t: me.t, role: role, team: tm, ready: false, off: now, at: now }; ptPatch(o);
    P = ptGet('rooms/' + id + '/players') || {}; if (role === 'play' && ptCount(P) > m.maxPlayers) { var L = Object.keys(P).filter(function (u) { return P[u].role === 'play'; }).sort(function (x, y) { return P[x].at - P[y].at || (x < y ? -1 : 1); }); if (L.indexOf(me.uid) >= m.maxPlayers) { o = {}; o[p + '/role'] = role = 'watch'; o[p + '/team'] = 0; ptPatch(o); P[me.uid].role = 'watch'; } } // 同時擠進來超過人數：晚到的改成觀戰
    o = {}; o['index/' + id + '/n'] = ptCount(P); o['index/' + id + '/up'] = now; if (m.roomType === 'public') o['lobby/' + id + '/n'] = ptCount(P); if (m.roomType === 'class') o['cls/' + ptCk(m.cls) + '/' + id + '/n'] = ptCount(P); ptPatch(o); return { room: id, code: m.roomCode, role: role };
  },
  ptLeave: function (b) { var me = ptMe(b), id = ptId(b.room), m; try { m = ptMeta(id); } catch (e) { return {}; } if (m.hostUid === me.uid) return PT_ACT.ptClose(b); var o = {}; if (m.status !== 'waiting') return {}; o['rooms/' + id + '/players/' + me.uid] = null; ptPatch(o); return {}; }, // 開始後離開：保留分數，可以再回來
  /** 主持人：請離、換隊、改成觀戰 */
  ptSet: function (b) {
    var me = ptMe(b), m = ptHostMeta(b, me), p = 'rooms/' + m.roomId + '/players', P = ptGet(p) || {}, o = {}, t = String(b.uid || ''); if (m.status === 'finished') throw new Error('這一場已經結束了');
    if (b.shuffle) { if (!m.teams) throw new Error('這個房間沒有分隊'); pkShuffle(Object.keys(P).filter(function (u) { return P[u].role === 'play'; }), Math.random).forEach(function (u, i) { o[p + '/' + u + '/team'] = i % m.teams + 1; }); if (Object.keys(o).length) ptPatch(o); return {}; }
    if (!Object.prototype.hasOwnProperty.call(P, t)) throw new Error('找不到這位玩家'); if (b.kick) o[p + '/' + t] = null; else if (b.role) { if (b.role === 'play' && ptCount(P) >= m.maxPlayers) throw new Error('參賽人數已滿'); o[p + '/' + t + '/role'] = b.role === 'watch' ? 'watch' : 'play'; if (b.role === 'watch') o[p + '/' + t + '/team'] = 0; else if (m.teams) o[p + '/' + t + '/team'] = 1; } else if (b.team && m.teams >= +b.team && +b.team >= 1) o[p + '/' + t + '/team'] = Math.floor(+b.team); else throw new Error('設定不正確'); ptPatch(o); return {};
  },
  ptLoad: function (b) { var me = ptMe(b), m = ptHostMeta(b, me), o = {}; if (m.status === 'finished') throw new Error('這一場已經結束了'); var n = ptAdd(m.roomId, ptPick(me, b), o, Object.keys(ptGet('rooms/' + m.roomId + '/bank') || {}).length); if (!n) throw new Error('沒有加入題目，一場最多 ' + PT_QMAX + ' 題'); ptPatch(o); return { n: n }; },
  ptStart: function (b) {
    var me = ptMe(b, 1), m = ptHostMeta(b, me), o = {}, p = 'rooms/' + m.roomId + '/', P = ptGet(p + 'players') || {}, n = ptCount(P); if (m.status === 'playing') return { match: m.matchId }; if (m.status !== 'waiting') throw new Error('這一場已經結束了'); if (n < 1) throw new Error('還沒有玩家加入');
    m.status = 'playing'; m.matchId = mpNewId(); o[p + 'meta/status'] = 'playing'; o[p + 'meta/matchId'] = m.matchId; o[p + 'meta/startedAt'] = Date.now(); m.hostAcc = me.name; ptPatch(ptList(m, n, o)); return { match: m.matchId };
  },
  /** 結束：雲端重新批改、寫紀錄、發遊樂幣。重送只會回傳同一份結果 */
  ptEnd: function (b) { var me = ptMe(b); return withLock(function () { var r = ptLoad(b.room), m = r.meta; if (m.hostUid !== me.uid) throw new Error('只有主持人可以這樣做'); if (m.status === 'finished') return { result: r.result }; if (m.status !== 'playing') throw new Error('還沒有開始'); return { result: ptSettle(r, me.name) }; }); },
  ptClose: function (b) { var me = ptMe(b), m = ptHostMeta(b, me); return ptShut(m); },
  /** 我的戰績 */
  ptMine: function (b) { var me = ptMe(b), d = me.staff ? null : gdRead([ptC('partyPlayers') + '/' + me.uid])[0]; return { stat: d ? { games: d.games, wins: d.wins, right: d.right, total: d.total, best: d.best, coins: d.coins } : null, recent: d ? parse(d.recent) || [] : [] }; }
};
function ptShut(m) { var o = {}, id = m.roomId; ptDrop(id, { cls: m.cls, code: m.roomCode }, o); o['rooms/' + id] = { meta: { status: 'closed', roomId: id, hostUid: m.hostUid } , players: ptGet('rooms/' + id + '/players') || {} }; o['index/' + id] = { st: 'closed', up: Date.now(), at: m.createdAt, code: m.roomCode, cls: m.cls || '', type: m.roomType }; ptPatch(o); return {}; }
/* ---------- 結算 ---------- */
function ptGrade(r) { // 只用雲端自己算的答對題數決定獎勵；主持人出的題目和人工評分，只有老師主持時才算
  var m = r.meta, D = r.rounds || {}, A = r.answers || {}, G = r.grades || {}, out = {}, qs = [], K = Object.keys(D).sort(function (a, b) { return a.slice(1) - b.slice(1); }); Object.keys(r.players).forEach(function (u) { out[u] = { right: 0, ans: 0 }; });
  K.forEach(function (k) { var id = String(D[k].id), bank = (r.bank || {})[id], q = bank || (r.own || {})[id]; if (!q) return; var ok = 0, n = 0; Object.keys(out).forEach(function (u) { if (r.players[u].role !== 'play') return; var a = (A[k] || {})[u], g = (G[k] || {})[u], j = a ? ptJudge(q.type, q.ans, a.a) : false; if (a) { n++; out[u].ans++; } if (q.type === 'open' || q.type === 'buzz') j = m.staff && g > 0; else if (!bank && !m.staff) j = false; if (j) { ok++; out[u].right++; } }); qs.push({ q: q.q, type: q.type, o: q.o || '', ans: q.ans, n: n, ok: ok }); });
  return { by: out, qs: qs };
}
function ptSettle(r, host) {
  var m = r.meta, now = Date.now(), c = ptCfg(), g = ptGrade(r), S = r.scores || {}, ctx = socUsers(), U = {}, day = asgDay(), n = g.qs.length, sec = Math.max(0, Math.round((now - (m.startedAt || now)) / 1000)), live = c.mode === 'live' && !m.test, gp = ptC('partyGames') + '/' + m.matchId, pp = ptC('partyPlayers') + '/';
  rows('user').forEach(function (x) { U[String(x[0])] = x[4]; }); var cm = clsOfAll(), R = pkRules(), rule = function (nm) { var x = R[String(cm[nm] || '')] || R['*']; return pkClean(x && parse(String(x[1]))); };
  var L = Object.keys(r.players).filter(function (u) { return r.players[u].role === 'play'; }).map(function (u) { var p = r.players[u], a = ctx.S[u] || ''; return { u: u, a: a && !PERMS[U[a]] ? a : '', n: p.n, ch: p.ch, team: p.team || 0, s: Math.round(+S[u] || 0), right: g.by[u].right, ans: g.by[u].ans, coin: 0 }; }).sort(function (x, y) { return y.s - x.s || y.right - x.right; });
  L.forEach(function (x, i) { x.r = i && L[i - 1].s === x.s ? L[i - 1].r : i + 1; }); var T = []; if (m.teams) for (var t = 1; t <= m.teams; t++) T.push({ t: t, s: L.reduce(function (z, x) { return z + (x.team === t ? x.s : 0); }, 0) });
  var real = live && n >= 5 && sec >= 60 && L.length >= 2, coin = {}, W = {}; if (real && c.cap) { var v = sheet('pkp').getDataRange().getValues(); for (var i = 1; i < v.length; i++) W[String(v[i][0])] = pkRowOf(v[i], i + 1); }
  var res = gdRun(function (T0) { // 同一筆交易：這場紀錄＋每個人的戰績；這場已經結算過就直接回傳
    var P = L.filter(function (x) { return x.a; }), D = T0.get([gp].concat(P.map(function (x) { return pp + x.u; }))); if (D[0]) return { dup: 1, out: parse(D[0].result) }; coin = {};
    P.forEach(function (x, i) { var d = D[i + 1] || { games: 0, wins: 0, right: 0, total: 0, best: 0, coins: 0, day: '', got: 0, recent: '[]' }, got = d.day === day ? d.got : 0, w = W[x.a], k = 0; if (real && x.right > 0 && rule(x.a).reward) { k = Math.min(20, x.right * c.right) + (L.length >= 4 && x.r <= 3 ? [5, 3, 2][x.r - 1] : 0); k = Math.max(0, Math.min(k, c.cap - got, PK_DAY - (w ? w.got : 0))); } x.coin = coin[x.a] = k;
      var rc = parse(d.recent) || []; rc.unshift({ at: now, t: m.title, r: x.r, of: L.length, s: x.s, right: x.right, n: n, c: k }); T0.set(pp + x.u, { games: d.games + 1, wins: d.wins + (x.r === 1 && L.length > 1 ? 1 : 0), right: d.right + x.right, total: d.total + n, best: Math.max(d.best, x.s), coins: d.coins + k, day: day, got: got + k, recent: JSON.stringify(rc.slice(0, 15)), up: now, n: x.n }); });
    var out = { at: now, n: n, sec: sec, test: !live, list: L.map(function (x) { return { u: x.u, n: x.n, ch: x.ch, team: x.team, s: x.s, right: x.right, r: x.r, c: x.coin }; }), teams: T }; T0.set(gp, { at: now, game: m.gameId, title: m.title, host: host, hostName: m.hostName, staff: !!m.staff, type: m.roomType, cls: m.cls || '', room: m.roomCode, players: L.length, n: n, sec: sec, result: JSON.stringify(out), qs: JSON.stringify(g.qs) }); return { out: out };
  });
  if (!res.dup) { var sh = sheet('pkp'), add = []; L.forEach(function (x) { if (!x.a || !coin[x.a]) return; var w = W[x.a]; if (!w) { w = pkRowOf([x.a, x.n, x.ch], 0); add.push(w); } w.coin += coin[x.a]; w.sum += coin[x.a]; w.got += coin[x.a]; if (w.row) pkPut(w); }); add.forEach(function (w) { pkPut(w); }); } // 紀錄先寫、再發幣：中間斷掉時寧可少發，不會重複發
  var o = {}, p = 'rooms/' + m.roomId + '/'; m.status = 'finished'; o[p + 'meta/status'] = 'finished'; o[p + 'result'] = res.out; o[p + 'live'] = null; m.hostAcc = host; ptPatch(ptList(m, L.length, o)); return res.out;
}
function pkRowOf(r, row) { var t = asgDay(), same = pkDay(r[5]) === t; return { row: row, name: String(r[0]), cn: String(r[1] || ''), ch: String(r[2] || ''), coin: +r[3] || 0, sum: +r[4] || 0, day: t, got: same ? +r[6] || 0 : 0, best: parse(String(r[7] || '')) || {}, ses: parse(String(r[8] || '')) || {}, sec: same ? +r[10] || 0 : 0 }; }
/* ---------- GM 管理 ---------- */
function ptAdminAct(b) {
  mpInit(); var g = gm(b, 'learn'), sc = tScope(g), op = String(b.op || 'get'), me = { staff: true, scope: sc, name: g.name }, sup = sc === null; if (!mpReady()) throw new Error('同樂會還沒有設定完成：需要指令碼屬性 FB_SECRET 和 GUILD_SA');
  if (op === 'cfg') { if (!sup) throw new Error('只有超級GM 可以修改同樂會設定'); var old = ptCfg(), nw = ptCfgClean(b.cfg || {}), bad = nw.testers.filter(function (n) { return !findUser(n); }); if (bad.length) throw new Error('找不到測試帳號：' + bad.join('、')); PropertiesService.getScriptProperties().setProperty('PARTY_CFG', JSON.stringify(nw)); gmLog(g, '同樂會設定', '全站', old.mode !== nw.mode ? (nw.mode === 'live' ? '切換為正式模式' : '切換為測試模式') : '修改設定', JSON.stringify(old), JSON.stringify(nw)); return { success: true, cfg: nw }; }
  if (op === 'bank') { var d = gdRead(['partyBanks/' + ptId(b.id)])[0]; if (!d) throw new Error('找不到這份題庫'); return { success: true, title: d.title, open: d.open !== false, items: parse(d.items) || [], edit: ptBankCan(me, d, 1) }; }
  if (op === 'gen') return { success: true, items: ptGen(b.gen || {}) };
  if (op === 'bankSave') { var L = (Array.isArray(b.items) ? b.items : []), Q = L.map(ptQ), t = cleanTxt(b.title, 40).trim(), k = Q.indexOf(null); if (!t) throw new Error('請輸入題庫名稱'); if (!L.length || L.length > PT_QMAX) throw new Error('一份題庫要有 1～' + PT_QMAX + ' 題'); if (k >= 0) throw new Error('第 ' + (k + 1) + ' 題的內容或答案不完整'); var id = b.id ? ptId(b.id) : mpNewId(); gdRun(function (T) { var p = 'partyBanks/' + id, x = T.get([p])[0]; if (b.id && !x) throw new Error('找不到這份題庫'); if (x && !ptBankCan(me, x, 1)) throw new Error('只能修改自己建立的題庫'); T.set(p, { title: t, by: x ? x.by : g.name, byName: x ? x.byName : ptStaffN(g.name), open: b.open !== false, n: Q.length, up: Date.now(), items: JSON.stringify(Q) }); }); gmLog(g, '同樂會題庫', t, b.id ? '修改' : '新增', '', Q.length + ' 題'); return { success: true, id: id }; }
  if (op === 'bankDel') { gdRun(function (T) { var p = 'partyBanks/' + ptId(b.id), x = T.get([p])[0]; if (!x) return; if (!ptBankCan(me, x, 1)) throw new Error('只能刪除自己建立的題庫'); T.del(p); }); gmLog(g, '同樂會題庫', String(b.id), '刪除', '', ''); return { success: true }; }
  if (op === 'close') { var m = ptMeta(b.room), x = (ptGet('index/' + m.roomId) || {}); if (!sup && !(m.cls && inScope(sc, m.cls)) && x.host !== g.name) throw new Error('這個房間不是你負責的班級'); ptShut(m); gmLog(g, '同樂會房間', m.roomCode, '關閉房間', '', ''); return { success: true }; }
  if (op === 'game') { var q = gdRead([ptC('partyGames') + '/' + ptId(b.id)])[0]; if (!q || !ptSee(q, sc, g)) throw new Error('找不到這場紀錄'); var ctx = socUsers(), r = parse(q.result) || {}; (r.list || []).forEach(function (y) { y.a = ctx.S[y.u] || ''; }); return { success: true, result: r, qs: parse(q.qs) || [] }; }
  var ix = ptGet('index') || {}, H = gdQuery('', { select: { fields: ['at', 'title', 'host', 'hostName', 'type', 'cls', 'room', 'players', 'n', 'sec'].map(function (f) { return { fieldPath: f }; }) }, from: [{ collectionId: ptC('partyGames') }], orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }], limit: 60 }).filter(function (h) { return ptSee(h, sc, g); });
  return { success: true, sup: sup, cfg: ptCfg(), banks: ptBanks(me), rooms: Object.keys(ix).filter(function (k) { var x = ix[k]; return (x.st === 'waiting' || x.st === 'playing') && (sup || x.host === g.name || x.cls && inScope(sc, x.cls)); }).map(function (k) { var x = ix[k]; return { room: k, code: x.code, st: x.st, type: x.type, cls: x.cls, title: x.title, hn: x.hn, host: x.host, n: x.n, max: x.max, at: x.at }; }), hist: H.map(function (h) { return { id: h._id, at: h.at, title: h.title, host: h.hostName, type: h.type, cls: h.cls, p: h.players, n: h.n, sec: h.sec }; }) };
}
function ptSee(h, sc, g) { return sc === null || h.host === g.name || !!h.cls && inScope(sc, h.cls); }
/** 檢查：選這個函式按「執行」，看執行紀錄。只會寫入並刪除測試資料 */
function 同樂會檢查() {
  mpInit(); var L = [], ok = true, add = function (v, t, f) { L.push((v ? '✅ ' : '❌ ') + (v ? t : f)); if (!v) ok = false; }; add(mpReady(), 'FB_SECRET、GUILD_SA 已設定', '還沒有設定 FB_SECRET 或 GUILD_SA');
  if (ok) { try { ptPatch({ 'index/zzcheckzz': { st: 'closed', up: 1 } }); ptPatch({ 'index/zzcheckzz': null }); add(true, '即時資料庫可以寫入'); } catch (e) { add(false, '', e.message); } var r = UrlFetchApp.fetch(fbProps().url + '/party/index.json', { method: 'get', muteHttpExceptions: true }); add(r.getResponseCode() === 401, '沒登入的人讀不到房間', '沒登入的人也讀得到！請立刻貼上 firebase/database.rules.json'); try { gdRun(function (T) { T.set('test_partyGames/zzcheckzz', { at: 1 }); }); gdRun(function (T) { T.del('test_partyGames/zzcheckzz'); }); add(true, 'Firestore 可以寫入'); } catch (e) { add(false, '', 'Firestore：' + e.message); } L.push('目前是' + (ptCfg().mode === 'live' ? '正式模式' : '測試模式：只有老師和測試名單能進入，不發遊樂幣')); }
  Logger.log(L.join('\n')); return ok;
}
(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { Object.keys(PT_ACT).forEach(function (k) { ACTIONS[k] = function (b) { var o = PT_ACT[k](b) || {}; o.success = true; return o; }; }); ACTIONS.ptAdmin = function (b) { return ptAdminAct(b); }; } } catch (e) { } })();
