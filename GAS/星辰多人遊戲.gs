/**
 * 星辰遊樂園：線上多人遊戲（獨立檔案，排在「星語魔法學院雲端」「星語即時層」「星語公會」「星辰遊樂園」下面）
 *
 * 需要的設定都沿用現有的，沒有新的密鑰：
 *   FB_SECRET  星語即時層已經在用的資料庫密鑰：雲端用它寫房間資料
 *   GUILD_SA   星辰公會已經在用的服務帳戶：雲端用它替「每一位玩家」簽發自己的 Firebase 登入憑證（uid＝星語 ID）
 * 還要做兩件事（見 GAS/雲端設定說明.md）：Firebase 主控台開啟 Authentication；Realtime Database 規則貼上 firebase/database.rules.json。
 *
 * 分工：
 *   雲端（這裡）：建房、加入、踢人、換房主、開始、發牌、結算、戰績、獎勵、老師管理
 *   玩家直接寫 Firebase：準備、連線狀態、快捷訊息、每一手棋。每一筆都由資料庫規則檢查身分、輪次和格子
 *   勝負：雲端把整局重播一次才算數，不採用前端回報的結果
 */
var MP_GAMES = { gomoku: { name: '星辰五子棋', turn: [15, 30, 60] } };
var MP_KEEP = 120000, MP_COIN = { win: 15, draw: 10, lose: 6 }, MP_PAIR = 5, MP_LOG_MAX = 6000; // 斷線保留毫秒、遊樂幣、同一對手每天有獎勵的場數
/* mp-rules 開始：由 tools/同步遊樂園規則.cjs 從 games/ 產生，請不要手動修改 */
/* 星辰五子棋：規則（遊戲和雲端共用）。15×15，先連成五顆（或以上）的人獲勝，沒有禁手 */
var MP_R = typeof MP_R === 'object' && MP_R ? MP_R : {};
MP_R.gomoku = {
  N: 15, min: 2, max: 2, miss: 3, // 連續 3 次逾時判負
  line: function (B, c) { // 這一顆有沒有連成五顆；回傳連成的格子
    var N = this.N, me = B[c], x = c % N, y = (c - x) / N, D = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (var d = 0; d < 4; d++) { var L = [c]; [1, -1].forEach(function (s) { for (var k = 1; k < N; k++) { var a = x + D[d][0] * k * s, b = y + D[d][1] * k * s; if (a < 0 || b < 0 || a >= N || b >= N || B[b * N + a] !== me) break; L.push(b * N + a); } }); if (L.length >= 5) return L; }
    return null;
  },
  /* 從頭重播一局。order：先手、後手；acts：每一手 {uid, m}。回傳盤面和結果；紀錄不合理時 bad 有原因 */
  replay: function (order, acts) {
    var S = { b: {}, n: 0, stones: 0, last: -1, over: false, win: '', why: '', line: null, miss: {} }, i, a, c;
    for (i = 0; i < acts.length; i++) {
      a = acts[i]; if (!a || a.uid !== order[i % 2]) { S.bad = '第 ' + (i + 1) + ' 手的玩家不對'; return S; }
      S.n = i + 1;
      if (a.m === 'pass') { S.miss[a.uid] = (S.miss[a.uid] || 0) + 1; if (S.miss[a.uid] >= this.miss) { S.over = true; S.win = order[(i + 1) % 2]; S.why = 'timeout'; return S; } continue; }
      c = +a.m; if (!(c >= 0 && c < this.N * this.N && c % 1 === 0) || S.b[c] !== undefined) { S.bad = '第 ' + (i + 1) + ' 手的位置不對'; return S; }
      S.miss[a.uid] = 0; S.b[c] = i % 2; S.stones++; S.last = c; S.line = this.line(S.b, c);
      if (S.line) { S.over = true; S.win = a.uid; S.why = 'five'; return S; } if (S.stones === this.N * this.N) { S.over = true; S.why = 'full'; return S; }
    }
    return S;
  }
};
/* mp-rules 結束 */

function mpInit() {
  pkInit(); if (SH.mps) return;
  SH.mps = '多人戰績'; HEAD.mps = ['帳號', '遊戲', '角色名稱', '頭像', '積分', '勝', '敗', '平手', '最高分', '場次', '遊玩秒數', '對手', '更新時間'];
  SH.mpl = '多人對局紀錄'; HEAD.mpl = ['對局編號', '時間', '遊戲', '房間', '班級', '玩家', '結果', '手數', '秒數', '原因', '過程'];
}
/* ---------- Firebase ---------- */
function mpReady() { return !!fbProps().secret && !!gdSa(); }
function mpFb(verb, path, body, q, root) {
  var c = fbProps(), r = UrlFetchApp.fetch(c.url + '/' + (root || 'multiplayer') + (path ? '/' + path : '') + '.json?auth=' + encodeURIComponent(c.secret) + (q || ''), { method: verb, contentType: 'application/json', payload: body === undefined ? undefined : JSON.stringify(body), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('連不上多人遊戲伺服器（' + r.getResponseCode() + '），請稍後再試'); return parse(r.getContentText());
}
function mpGet(path) { return mpFb('get', path); }
function mpPatch(o) { var K = Object.keys(o); K.forEach(function (k) { if (K.some(function (p) { return k !== p && k.indexOf(p + '/') === 0; })) delete o[k]; }); return mpFb('patch', '', o); } // 一次更新多個位置：全部成功或全部失敗
var MP_TS = { '.sv': 'timestamp' };
/** 替這位玩家簽發 Firebase 登入憑證：先核對過星語帳號才會走到這裡；uid 是星語 ID，不是暱稱 */
function mpToken(uid, claims) {
  var sa = gdSa(), now = Math.floor(Date.now() / 1000), enc = function (o) { return Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, ''); };
  var head = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({ iss: sa.client_email, sub: sa.client_email, aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit', iat: now, exp: now + 3600, uid: uid, claims: claims || { mp: true } });
  return head + '.' + Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(head, sa.private_key)).replace(/=+$/, '');
}
/* ---------- 身分與權限 ---------- */
function mpMe(b, play) { // play：會開始或加入遊戲的動作，要檢查老師的開放設定
  mpInit(); var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能參加多人遊戲，請到 GM 管理中心的「遊樂園管理」管理房間');
  if (!mpReady()) throw new Error('多人遊戲還沒有設定完成');
  var ctx = socUsers(), p = socProfiles([u.name], ctx)[0], r = pkRule(u), no = r.mp === false ? '老師目前沒有開放多人遊戲' : pkLock(u, r, pkRow(u.name), '') || (r.cats.indexOf('party') >= 0 ? '老師目前沒有開放多人遊戲' : '');
  if (play && no) throw new Error(no); return { u: u, name: u.name, uid: p.sid, n: cleanTxt(p.name, 16), ch: /^[a-z]{2,12}$/.test(p.ch) ? p.ch : 'explorer', t: String(p.title || '').slice(0, 16), cls: String(socClass(u.name) || ''), ctx: ctx, rule: r, lock: no };
}
function mpGame(id, me) { id = String(id || ''); if (!Object.prototype.hasOwnProperty.call(MP_GAMES, id)) throw new Error('沒有這款多人遊戲'); if (me && me.rule.off.indexOf(id) >= 0) throw new Error('老師目前沒有開放這款遊戲'); return MP_GAMES[id]; }
function mpGid(uid) { try { var m = gdRead([gdM(uid)])[0]; return m && m.gid ? String(m.gid) : ''; } catch (e) { return ''; } }
function mpFriend(me, name) { var f = socRel(socFriendRows(), me.name, name); return !!(f && f.st === '好友'); }
function mpId(id) { id = String(id || ''); if (!/^[A-Za-z0-9]{8,24}$/.test(id)) throw new Error('房間編號不正確'); return id; }
function mpLoad(id) { var r = mpGet('rooms/' + mpId(id)); if (!r || !r.meta) throw new Error('這個房間已經關閉'); r.id = id; r.players = r.players || {}; return r; }
function mpOnline(p) { return !!(p && p.conn); }
function mpSeats(r) { return Object.keys(r.players).sort(function (a, b) { return r.players[a].seat - r.players[b].seat; }); }
function mpIndex(r, o) { // 清單用的摘要；公開而且還在等人的房間才會出現在公開清單
  var m = r.meta, n = mpSeats(r).length, h = r.players[m.hostUid] || {}; o['index/' + r.id] = { g: m.gameId, type: m.roomType, st: m.status, n: n, max: m.maxPlayers, host: m.hostUid || '', hn: h.n || (m.teacher ? '老師的房間' : ''), hc: h.ch || '', cls: m.cls || '', gid: m.gid || '', code: m.roomCode, at: m.createdAt, up: Date.now(), tea: m.teacher || '', pz: !!m.paused, seats: r.seats || null };
  o['lobby/' + r.id] = m.roomType === 'public' && m.status === 'waiting' && n < m.maxPlayers && n > 0 ? { g: m.gameId, n: n, max: m.maxPlayers, hn: h.n, hc: h.ch, at: m.createdAt } : null; return o;
}
function mpDrop(r, o) { o['rooms/' + r.id] = null; o['index/' + r.id] = null; o['lobby/' + r.id] = null; if (r.meta) { o['codes/' + r.meta.roomCode] = null; Object.keys(r.players || {}).forEach(function (x) { o['who/' + x] = null; }); } return o; }
function mpSweep() { // 清掉放太久的房間（最多 5 分鐘做一次）
  var c = txCache(); if (c && c.get('mp_sweep')) return; if (c) c.put('mp_sweep', '1', 300); var ix = mpGet('index') || {}, now = Date.now(), o = {}, n = 0;
  Object.keys(ix).forEach(function (id) { var x = ix[id], age = now - (x.up || x.at || 0); if (age > (x.st === 'finished' ? 30 : x.st === 'waiting' ? (x.tea ? 180 : 60) : 240) * 60000 && n++ < 60) { o['rooms/' + id] = null; o['index/' + id] = null; o['lobby/' + id] = null; o['codes/' + x.code] = null; } }); if (n) mpPatch(o);
}
function mpSeat(me, seat) { return { n: me.n, ch: me.ch, t: me.t, seat: seat, ready: false, off: Date.now() }; }
function mpNewId() { return Utilities.getUuid().replace(/-/g, '').slice(0, 16); }
function mpCode() { var A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', s = ''; for (var i = 0; i < 6; i++) s += A.charAt(Math.floor(Math.random() * A.length)); return s; }
function mpBuild(g, type, sec, me, x) { var G = mpGame(g), R = MP_R[g], id = mpNewId(), r = { id: id, meta: { roomId: id, gameId: g, roomCode: mpCode(), hostUid: me ? me.uid : '', roomType: type, maxPlayers: R.max, status: 'waiting', createdAt: Date.now(), gameVersion: 1, turnSec: G.turn.indexOf(+sec) >= 0 ? +sec : 30, chat: true, paused: false, matchId: '' }, players: {} }; Object.keys(x || {}).forEach(function (k) { r.meta[k] = x[k]; }); if (me) r.players[me.uid] = mpSeat(me, 0); return r; }
function mpSave(r, o) { var v = { meta: r.meta, players: r.players }; if (r.seats) v.seats = r.seats; o['rooms/' + r.id] = v; o['codes/' + r.meta.roomCode] = r.id; return mpIndex(r, o); }
/** 還在別的房間時：等待中就自動離開；對局中不能再開新的 */
function mpFree(me, o, keep) {
  var id = mpGet('who/' + me.uid); if (!id || id === keep) return; var r = null; try { r = mpLoad(id); } catch (e) { return; } if (!r.players[me.uid]) return;
  if (r.meta.status === 'playing') throw new Error('你還有一場進行中的對局，請先回到那一局'); mpOut(r, me.uid, o);
}
function mpOut(r, uid, o) { // 從等待中或已結束的房間離開；房主離開就轉給下一位
  delete r.players[uid]; var L = mpSeats(r); o['who/' + uid] = null; if (!L.length && !r.meta.teacher) return mpDrop(r, o);
  if (r.meta.hostUid === uid) { r.meta.hostUid = (L.filter(function (x) { return mpOnline(r.players[x]); })[0] || L[0] || ''); o['rooms/' + r.id + '/meta/hostUid'] = r.meta.hostUid; } o['rooms/' + r.id + '/players/' + uid] = null; return mpIndex(r, o);
}
function mpCan(me, r, code) { // 能不能加入這個房間；不行就說明原因
  var m = r.meta, h = r.players[m.hostUid] ? me.ctx.S[m.hostUid] : ''; if (h && socBlocked(socBlocks(), me.name, h)) return '沒辦法加入這個房間';
  if (r.seats && !r.seats[me.uid]) return '這是老師指定學生的房間'; if (m.roomType === 'class' && (!me.cls || me.cls !== m.cls)) return '這是「' + m.cls + '」的班級房間';
  if (m.roomType === 'guild' && mpGid(me.uid) !== m.gid) return '這是公會房間，只有同公會的成員能加入'; if (m.roomType === 'friend' && !code && !(h && mpFriend(me, h))) return '這是好友房間，請用房間代碼加入'; return '';
}
/* ---------- 動作 ---------- */
var MP_ACT = {
  /** 進入多人大廳：拿 Firebase 憑證、設定、還沒打完的房間 */
  mpAuth: function (b) {
    var me = mpMe(b), id = mpGet('who/' + me.uid), room = ''; if (id) { try { var r = mpLoad(id); if (r.players[me.uid]) room = id; } catch (e) { } }
    return { token: mpToken(me.uid), uid: me.uid, name: me.n, ch: me.ch, cls: me.cls, room: room, lock: me.lock, chat: me.rule.mpMsg !== false, now: Date.now() };
  },
  mpCreate: function (b) {
    var me = mpMe(b, 1), type = String(b.type || 'public'), x = { chat: me.rule.mpMsg !== false }; mpGame(b.g, me); if (['public', 'friend', 'guild', 'class'].indexOf(type) < 0) throw new Error('房間種類不正確');
    if (type === 'class') { if (!me.cls) throw new Error('你還沒有分配班級'); x.cls = me.cls; } if (type === 'guild') { x.gid = mpGid(me.uid); if (!x.gid) throw new Error('你還沒有加入公會'); }
    mpSweep(); return withLock(function () { var o = {}; mpFree(me, o); var r = mpBuild(String(b.g), type, b.sec, me, x); o['who/' + me.uid] = r.id; mpPatch(mpSave(r, o)); return { room: r.id, code: r.meta.roomCode }; });
  },
  mpJoin: function (b) {
    var me = mpMe(b, 1), code = String(b.code || '').toUpperCase().replace(/[^0-9A-Z]/g, ''), id = b.room; if (code) { id = mpGet('codes/' + code.slice(0, 8)); if (!id) throw new Error('找不到這個房間代碼'); }
    return withLock(function () { return mpEnter(me, mpLoad(id), !!code || !!b.inv && !!mpGet('invites/' + me.uid + '/' + mpId(b.inv)), b.inv); });
  },
  /** 快速配對：找一個有人在等的公開房間，沒有就自己開一個等 */
  mpQuick: function (b) {
    var me = mpMe(b, 1), g = String(b.g || 'gomoku'); mpGame(g, me); mpSweep();
    return withLock(function () {
      var L = mpGet('lobby') || {}, B = socBlocks(), ids = Object.keys(L).filter(function (k) { return L[k].g === g; }).sort(function (x, y) { return L[x].at - L[y].at; }).slice(0, 8);
      for (var i = 0; i < ids.length; i++) { var r; try { r = mpLoad(ids[i]); } catch (e) { continue; } var h = r.players[r.meta.hostUid]; if (r.players[me.uid] || r.meta.status !== 'waiting' || !h || !mpOnline(h) && Date.now() - r.meta.createdAt > 15000 || !h.ready || socBlocked(B, me.name, me.ctx.S[r.meta.hostUid])) continue; var out = mpEnter(me, r, true); out.matched = true; mpPatchReady(out.room, me.uid); return out; }
      var o = {}; mpFree(me, o); var n = mpBuild(g, 'public', 30, me, { chat: me.rule.mpMsg !== false, quick: true }); n.players[me.uid].ready = true; o['who/' + me.uid] = n.id; mpPatch(mpSave(n, o)); return { room: n.id, code: n.meta.roomCode };
    });
  },
  mpLeave: function (b) {
    var me = mpMe(b); return withLock(function () { var r; try { r = mpLoad(b.room); } catch (e) { if (mpGet('who/' + me.uid) === b.room) mpPatch(mpKV('who/' + me.uid, null)); return {}; } if (!r.players[me.uid]) return {}; if (r.meta.status === 'playing') return mpSettle(r, { leave: me.uid }); mpPatch(mpOut(r, me.uid, {})); return {}; });
  },
  mpKick: function (b) { var me = mpMe(b); return withLock(function () { var r = mpHostOf(b, me), t = String(b.uid || ''); if (t === me.uid || !r.players[t]) throw new Error('找不到這位玩家'); mpPatch(mpOut(r, t, {})); return {}; }); },
  mpSet: function (b) { // 房主調整還沒開始的房間
    var me = mpMe(b); return withLock(function () { var r = mpHostOf(b, me), m = r.meta, o = {}; if (m.teacher) throw new Error('老師建立的房間不能修改設定'); if (b.sec) { if (MP_GAMES[m.gameId].turn.indexOf(+b.sec) < 0) throw new Error('時間設定不正確'); m.turnSec = +b.sec; o['rooms/' + r.id + '/meta/turnSec'] = m.turnSec; } if (b.type) { if (['public', 'friend'].indexOf(String(b.type)) < 0 || ['public', 'friend'].indexOf(m.roomType) < 0) throw new Error('只能在公開和好友之間切換'); m.roomType = String(b.type); o['rooms/' + r.id + '/meta/roomType'] = m.roomType; } mpSeats(r).forEach(function (x) { if (x !== me.uid) { r.players[x].ready = false; o['rooms/' + r.id + '/players/' + x + '/ready'] = false; } }); mpPatch(mpIndex(r, o)); return {}; });
  },
  mpStart: function (b) {
    var me = mpMe(b, 1); return withLock(function () {
      var r = mpHostOf(b, me), m = r.meta, R = MP_R[m.gameId], L = mpSeats(r), o = {}, p = 'rooms/' + r.id + '/'; if (L.length < R.min) throw new Error('人數還不夠'); L.forEach(function (x) { if (!r.players[x].ready) throw new Error('還有玩家沒有準備好'); if (!mpOnline(r.players[x])) throw new Error('「' + r.players[x].n + '」目前斷線，請稍等'); });
      var ord = pkShuffle(L.slice(), Math.random), now = Date.now(); m.status = 'playing'; m.matchId = mpNewId(); o[p + 'meta/status'] = 'playing'; o[p + 'meta/matchId'] = m.matchId; o[p + 'meta/startedAt'] = now; o[p + 'meta/paused'] = false; o[p + 'actions'] = null; o[p + 'state'] = { order: ord, turn: { uid: ord[0], n: 0, at: now + 4000 } };
      mpPatch(mpIndex(r, o)); return { match: m.matchId };
    });
  },
  /** 對局可能結束了（有人連成五顆、逾時、斷線太久）：雲端重播整局自己判定 */
  mpEnd: function (b) { var me = mpMe(b); return withLock(function () { var r = mpLoad(b.room); if (!r.players[me.uid]) throw new Error('你不在這個房間'); return mpSettle(r, {}); }); },
  mpAgain: function (b) { // 再來一局：房間回到等待中
    var me = mpMe(b, 1); return withLock(function () { var r = mpLoad(b.room), m = r.meta, o = {}, p = 'rooms/' + r.id + '/'; if (!r.players[me.uid]) throw new Error('你不在這個房間'); if (m.status === 'waiting') { mpPatchReady(r.id, me.uid); return {}; } if (m.status !== 'finished') throw new Error('對局還沒有結束');
      m.status = 'waiting'; o[p + 'meta/status'] = 'waiting'; o[p + 'state'] = null; o[p + 'actions'] = null; mpSeats(r).forEach(function (x) { r.players[x].ready = x === me.uid; o[p + 'players/' + x + '/ready'] = x === me.uid; }); mpPatch(mpIndex(r, o)); return {}; });
  },
  /** 等待中有人斷線太久：移出房間，房主斷線就換人 */
  mpCheck: function (b) { var me = mpMe(b); return withLock(function () { var r = mpLoad(b.room), o = {}, now = Date.now(); if (!r.players[me.uid] || r.meta.status !== 'waiting') return {}; var h = r.players[r.meta.hostUid];
    mpSeats(r).forEach(function (x) { var p = r.players[x]; if (p && x !== me.uid && !mpOnline(p) && now - (p.off || 0) > MP_KEEP) mpOut(r, x, o); }); h = r.players[r.meta.hostUid]; if (!h || !mpOnline(h) && now - (h.off || 0) > 20000) { var nx = mpSeats(r).filter(function (x) { return mpOnline(r.players[x]); })[0]; if (nx) { r.meta.hostUid = nx; o['rooms/' + r.id + '/meta/hostUid'] = nx; mpIndex(r, o); } } if (Object.keys(o).length) mpPatch(o); return {}; }); },
  /** 可以邀請的人：好友、公會成員、同班同學 */
  mpPeople: function (b) {
    var me = mpMe(b), k = String(b.kind), N = [], B = socBlocks(); if (k === 'friend') N = socFriendRows().filter(function (f) { return f.st === '好友' && (f.a === me.name || f.b === me.name); }).map(function (f) { return f.a === me.name ? f.b : f.a; });
    else if (k === 'class') { if (me.cls) { var cm = clsOfAll(); N = Object.keys(cm).filter(function (n) { return cm[n] === me.cls; }); } } else if (k === 'guild') { var gid = mpGid(me.uid); if (gid) N = gdQuery(gdG(gid), { from: [{ collectionId: 'members' }], limit: 60 }).map(function (m) { return me.ctx.S[m._id]; }).filter(Boolean); } else throw new Error('請選擇好友、公會或班級');
    var on = mpFb('get', 'presence', undefined, '&shallow=true') || {}; N = N.filter(function (n, i) { return n !== me.name && N.indexOf(n) === i && !socBlocked(B, me.name, n); }).slice(0, 80); return { list: socProfiles(N, me.ctx).map(function (p) { return { uid: p.sid, n: cleanTxt(p.name, 16), ch: p.ch, on: on[p.sid] ? 2 : p.online ? 1 : 0 }; }).sort(function (x, y) { return y.on - x.on; }) };
  },
  mpInvite: function (b) {
    var me = mpMe(b, 1), r = mpLoad(b.room), t = String(b.uid || ''), n = me.ctx.S[t]; if (!r.players[me.uid] || r.meta.status !== 'waiting') throw new Error('現在不能邀請'); if (!n || t === me.uid) throw new Error('找不到這位玩家'); if (r.players[t]) throw new Error('對方已經在房間裡');
    if (socBlocked(socBlocks(), me.name, n)) throw new Error('沒辦法邀請這位玩家'); if (!mpFriend(me, n) && !(me.cls && socClass(n) === me.cls)) { var g = mpGid(me.uid); if (!g || mpGid(t) !== g) throw new Error('只能邀請好友、同公會成員或同班同學'); }
    var c = txCache(), k = 'mp_inv_' + me.uid + '_' + t; if (c && c.get(k)) throw new Error('剛剛邀請過了，請等一下'); if (c) c.put(k, '1', 20); mpPatch(mpInv({}, t, r, me.n, me.ch)); return {};
  },
  /** 好友、公會、班級正在等人的房間 */
  mpRooms: function (b) { var me = mpMe(b), ix = mpGet('index') || {}, gid = null, F = socFriendRows(), out = []; Object.keys(ix).forEach(function (id) { var x = ix[id], w = ''; if (x.st !== 'waiting' || x.n >= x.max || !x.n && !x.tea) return; if (x.seats) { if (x.seats[me.uid]) w = 'class'; } else if (x.type === 'class') { if (me.cls && x.cls === me.cls) w = 'class'; } else if (x.type === 'guild') { if (gid === null) gid = mpGid(me.uid); if (gid && x.gid === gid) w = 'guild'; } else if (x.type === 'friend') { var f = socRel(F, me.name, me.ctx.S[x.host] || ''); if (f && f.st === '好友') w = 'friend'; } if (w) out.push({ room: id, g: x.g, n: x.n, max: x.max, hn: x.hn, hc: x.hc, type: w, tea: !!x.tea }); }); return { list: out.slice(0, 40) }; },
  /** 排行榜：只回傳角色名稱、頭像、積分 */
  mpRank: function (b) { var me = mpMe(b), g = String(b.g || 'gomoku'); mpGame(g); var S = mpStaff(), L = rows('mps').filter(function (r) { return String(r[1]) === g && !S[String(r[0])]; }).sort(function (x, y) { return y[4] - x[4]; }), my = 0; L.forEach(function (r, i) { if (String(r[0]) === me.name) my = i + 1; }); return { me: my, n: L.length, list: L.slice(0, 50).map(function (r, i) { return { r: i + 1, n: String(r[2]), ch: String(r[3]), p: +r[4], w: +r[5], l: +r[6], d: +r[7], me: String(r[0]) === me.name }; }) }; },
  /** 我的戰績與最近對局 */
  mpMine: function (b) { var me = mpMe(b), st = rows('mps').filter(function (r) { return String(r[0]) === me.name; }).map(function (r) { var O = parse(String(r[11])) || {}; return { g: String(r[1]), p: +r[4], w: +r[5], l: +r[6], d: +r[7], top: +r[8], n: +r[9], sec: +r[10], vs: Object.keys(O).map(function (k) { var x = O[k], n = me.ctx.S[k]; return { n: x.n, w: x.w, l: x.l, d: x.d, f: !!(n && mpFriend(me, n)) }; }).sort(function (x, y) { return y.w + y.l + y.d - x.w - x.l - x.d; }).slice(0, 20) }; });
    var sh = sheet('mpl'), last = sh.getLastRow(), from = Math.max(2, last - 799), v = last < 2 ? [] : sh.getRange(from, 1, last - from + 1, HEAD.mpl.length).getValues(), out = []; for (var i = v.length - 1; i >= 0 && out.length < 12; i--) { var P = parse(String(v[i][5])) || {}, X = parse(String(v[i][6])) || {}; if (!P[me.uid]) continue; out.push({ at: iso(v[i][1]), g: String(v[i][2]), vs: Object.keys(P).filter(function (k) { return k !== me.uid; }).map(function (k) { return P[k].n; }).join('、'), r: X.win ? (X.win === me.uid ? 'w' : 'l') : X.why === 'void' ? 'v' : 'd', why: X.why, c: (X.coin || {})[me.uid] || 0, p: (X.pts || {})[me.uid] || 0 }); } return { stats: st, recent: out }; }
};
function mpKV(k, v) { var o = {}; o[k] = v; return o; }
function mpStaff() { var S = {}; rows('user').forEach(function (r) { if (PERMS[r[4]]) S[String(r[0])] = 1; }); return S; }
function mpPatchReady(id, uid) { mpPatch(mpKV('rooms/' + id + '/players/' + uid + '/ready', true)); }
function mpInv(o, to, r, n, ch) { o['invites/' + to + '/' + mpNewId()] = { n: n, ch: ch, room: r.id, g: r.meta.gameId, type: r.meta.roomType, at: Date.now() }; return o; }
function mpHostOf(b, me) { var r = mpLoad(b.room); if (r.meta.hostUid !== me.uid) throw new Error('只有房主可以這樣做'); if (r.meta.status !== 'waiting') throw new Error('對局已經開始'); return r; }
function mpEnter(me, r, code, inv) {
  var m = r.meta, o = {}; if (inv && /^[A-Za-z0-9]{8,24}$/.test(String(inv))) o['invites/' + me.uid + '/' + inv] = null; if (r.players[me.uid]) { mpFree(me, o, r.id); o['who/' + me.uid] = r.id; mpPatch(o); return { room: r.id, code: m.roomCode }; } mpGame(m.gameId, me);
  if (m.status !== 'waiting') throw new Error('這個房間的對局已經開始'); var no = mpCan(me, r, code); if (no) throw new Error(no);
  if (!m.teacher && !mpSeats(r).some(function (x) { return mpOnline(r.players[x]); }) && Date.now() - m.createdAt > 60000) { mpPatch(mpDrop(r, o)); throw new Error('房間裡的人已經離開，房間關閉了'); }
  if (mpSeats(r).length >= m.maxPlayers) throw new Error('房間已經滿了'); mpFree(me, o); var used = {}; mpSeats(r).forEach(function (x) { used[r.players[x].seat] = 1; }); var s = 0; while (used[s]) s++; r.players[me.uid] = mpSeat(me, s); if (!m.hostUid || !r.players[m.hostUid]) { m.hostUid = me.uid; o['rooms/' + r.id + '/meta/hostUid'] = me.uid; }
  o['rooms/' + r.id + '/players/' + me.uid] = r.players[me.uid]; o['who/' + me.uid] = r.id; mpPatch(mpIndex(r, o)); return { room: r.id, code: m.roomCode };
}
/* ---------- 結算 ---------- */
function mpActs(r) { var A = r.actions || {}, n = r.state && r.state.turn ? r.state.turn.n : 0, L = []; for (var i = 0; i < n; i++) L.push(A[i] || null); return L; }
function mpSettle(r, x) {
  var m = r.meta, ord = (r.state || {}).order || [], now = Date.now(); if (m.status === 'finished') return { over: true, result: (r.state || {}).result || null }; if (m.status !== 'playing') return { over: false };
  var log = mpFindLog(m.matchId), res, A = mpActs(r), S = MP_R[m.gameId].replay(ord, A), sec = Math.max(0, Math.round((now - (m.startedAt || now)) / 1000));
  if (log) res = log; else {
    var win = '', why = ''; if (S.bad) why = 'void'; else if (S.over) { win = S.win; why = S.why; } else if (x.close) why = 'void'; else if (m.paused && !x.leave) return { over: false, n: S.n }; else if (x.leave) { win = ord.filter(function (u) { return u !== x.leave; })[0]; why = 'leave'; }
    else { var gone = ord.filter(function (u) { var p = r.players[u]; return !p || !mpOnline(p) && now - (p.off || 0) > MP_KEEP; }); if (!gone.length) return { over: false, n: S.n }; if (gone.length === ord.length) why = 'void'; else { win = ord.filter(function (u) { return gone.indexOf(u) < 0; })[0]; why = 'gone'; } }
    res = mpPay(r, ord, S, win, why, sec); 
  }
  var p = 'rooms/' + r.id + '/', o = {}; m.status = 'finished'; o[p + 'meta/status'] = 'finished'; o[p + 'state/result'] = res; if (x.leave) { r.players[x.leave].conn = null; mpOut(r, x.leave, o); if (o['rooms/' + r.id] === null) { mpPatch(o); return { over: true, result: res }; } } mpPatch(mpIndex(r, o)); return { over: true, result: res };
}
function mpFindLog(id) { var sh = sheet('mpl'), last = sh.getLastRow(); if (last < 2) return null; var from = Math.max(2, last - 499), v = sh.getRange(from, 1, last - from + 1, 7).getValues(); for (var i = v.length - 1; i >= 0; i--) if (String(v[i][0]) === id) return parse(String(v[i][6])); return null; } // 同一場只結算一次
function mpPay(r, ord, S, win, why, sec) { // 寫戰績、發遊樂幣。先寫試算表再更新房間；中間斷掉時下次會讀到同一份結果，不會重複發
  var m = r.meta, ctx = socUsers(), res = { match: m.matchId, win: win, why: why, coin: {}, pts: {}, n: S.stones, sec: sec, line: S.line || null }, P = {}, void_ = why === 'void', c = txCache(), st = {}, V = rows('mps'), sh = sheet('mps'), real = S.stones >= 10 && sec >= 40;
  ord.forEach(function (u) { var p = r.players[u] || {}, name = ctx.S[u] || '', i = -1; P[u] = { n: p.n || '玩家' }; V.forEach(function (v, k) { if (String(v[0]) === name && String(v[1]) === m.gameId) i = k; }); var v = i >= 0 ? V[i] : [name, m.gameId, '', '', 1000, 0, 0, 0, 1000, 0, 0, '{}', '']; st[u] = { name: name, row: i, v: v, p0: +v[4] || 1000, pl: p }; });
  if (!void_) ord.forEach(function (u) {
    var a = st[u], f = ord.filter(function (x) { return x !== u; })[0], z = st[f], s = win ? (win === u ? 1 : 0) : .5, d = real ? Math.round(24 * (s - 1 / (1 + Math.pow(10, (z.p0 - a.p0) / 400)))) : 0, v = a.v.slice(), O = parse(String(v[11])) || {}, k = O[f] || { w: 0, l: 0, d: 0 };
    if (!a.name) return; v[0] = safe(a.name); v[2] = safe(a.pl.n || v[2]); v[3] = a.pl.ch || v[3]; v[4] = Math.max(0, a.p0 + d); v[s === 1 ? 5 : s === 0 ? 6 : 7]++; v[8] = Math.max(+v[8] || 0, v[4]); v[9]++; v[10] = (+v[10] || 0) + sec; k.n = P[f].n; k[s === 1 ? 'w' : s === 0 ? 'l' : 'd']++; k.at = Date.now(); O[f] = k; var ks = Object.keys(O); if (ks.length > 60) delete O[ks.sort(function (x, y) { return O[x].at - O[y].at; })[0]]; v[11] = JSON.stringify(O); v[12] = new Date(); a.w = v; res.pts[u] = d;
    var q = findUser(a.name), rule = q && !PERMS[q.role] ? pkRule(q) : null; if (!rule) return; var w = pkRow(a.name), key = 'mp_pair_' + asgDay() + '_' + [u, f].sort().join('_'), t = c ? +c.get(key) || 0 : 0, quit = s === 0 && (why === 'leave' || why === 'gone' || why === 'timeout'), n = real && rule.reward && t < MP_PAIR && !quit ? Math.max(0, Math.min(MP_COIN[s === 1 ? 'win' : s === 0 ? 'lose' : 'draw'], PK_DAY - w.got)) : 0;
    w.sec += sec; w.coin += n; w.sum += n; w.got += n; if (!w.cn) w.cn = a.pl.n || ''; if (!w.ch) w.ch = a.pl.ch || ''; a.pk = w; res.coin[u] = n;
  });
  sheet('mpl').appendRow([m.matchId, new Date(), m.gameId, m.roomType, safe(m.cls || ''), JSON.stringify(P), JSON.stringify(res), S.stones, sec, why, mpActs(r).map(function (a) { return a ? a.m === 'pass' ? '-' : a.m : '?'; }).join(',')]); var n = sheet('mpl').getLastRow() - 1; if (n > MP_LOG_MAX) sheet('mpl').deleteRows(2, 1000);
  ord.forEach(function (u) { var a = st[u]; if (a.w) { if (a.row >= 0) { var all = sh.getDataRange().getValues(); for (var i = 1; i < all.length; i++) if (String(all[i][0]) === a.name && String(all[i][1]) === m.gameId) { sh.getRange(i + 1, 1, 1, a.w.length).setValues([a.w]); break; } } else sh.appendRow(a.w); } if (a.pk) pkPut(a.pk); });
  if (c && real && !void_) { var k = 'mp_pair_' + asgDay() + '_' + ord.slice().sort().join('_'); c.put(k, String((+c.get(k) || 0) + 1), 21600); } return res;
}
/* ---------- 老師管理 ---------- */
function mpAdminAct(b) {
  mpInit(); var g = gm(b, 'learn'), sc = tScope(g), op = String(b.op || 'list'); if (!mpReady()) throw new Error('多人遊戲還沒有設定完成：需要指令碼屬性 FB_SECRET 和 GUILD_SA'); var ctx = socUsers(), cm = clsOfAll();
  var mine = function (r) { return sc === null || inScope(sc, r.meta.cls || '') || Object.keys(r.players).some(function (u) { return inScope(sc, cm[ctx.S[u]]); }); };
  if (op === 'pair') { // 指定學生兩兩配對，建立班級私人房間並送出邀請
    var c = String(b.cls || ''), L = (Array.isArray(b.users) ? b.users : []).map(String).filter(function (n, i, a) { return a.indexOf(n) === i; }); if (!c || !inScope(sc, c)) throw new Error('你沒有負責這個班級'); mpGame(b.g); if (L.length < 2 || L.length > 50 || L.length % 2) throw new Error('請選 2～50 位學生，而且人數要是雙數'); L.forEach(function (n) { if (!ctx.U[n] || cm[n] !== c) throw new Error('有學生不在這個班級'); });
    var o = {}, out = []; if (b.mix) pkShuffle(L, Math.random); for (var i = 0; i < L.length; i += 2) { var r = mpBuild(String(b.g), 'class', b.sec, null, { cls: c, teacher: g.name, chat: b.chat !== false }), s = {}; [L[i], L[i + 1]].forEach(function (n) { s[ctx.U[n].sid] = 1; }); r.seats = s; r.meta.hostUid = ''; mpSave(r, o); [L[i], L[i + 1]].forEach(function (n) { mpInv(o, ctx.U[n].sid, r, '老師', 'owl'); }); out.push([L[i], L[i + 1]]); } mpPatch(o); gmLog(g, '多人遊戲', c, '建立 ' + out.length + ' 個班級房間', '', JSON.stringify(out)); return { success: true, n: out.length };
  }
  if (op === 'close' || op === 'pause' || op === 'resume' || op === 'chat') return withLock(function () { var r = mpLoad(b.room), o = {}, p = 'rooms/' + r.id + '/'; if (!mine(r)) throw new Error('這個房間不是你負責的班級');
    if (op === 'close') { if (r.meta.status === 'playing') mpSettle(r, { close: 1 }); mpDrop(r, o); o[p.slice(0, -1)] = { meta: { status: 'closed', roomId: r.id, by: 'teacher' }, players: r.players }; o['index/' + r.id] = { st: 'finished', code: r.meta.roomCode, up: Date.now(), at: r.meta.createdAt, closed: 1 }; }
    else if (op === 'chat') o[p + 'meta/chat'] = !!b.on; else { if (r.meta.status !== 'playing') throw new Error('只有進行中的對局可以暫停'); r.meta.paused = op === 'pause'; o[p + 'meta/paused'] = r.meta.paused; if (op === 'resume') o[p + 'state/turn/at'] = Date.now(); mpIndex(r, o); } mpPatch(o); gmLog(g, '多人遊戲', r.id, { close: '關閉房間', pause: '暫停對局', resume: '繼續對局', chat: b.on ? '開啟快捷訊息' : '關閉快捷訊息' }[op], '', ''); return { success: true }; });
  var ix = mpGet('index') || {}, R = Object.keys(ix).filter(function (id) { return !ix[id].closed; }).slice(0, 60).map(function (id) { var r = null; try { r = mpLoad(id); } catch (e) { } return r && r.meta.gameId && mine(r) ? { room: id, g: r.meta.gameId, type: r.meta.roomType, cls: r.meta.cls || '', st: r.meta.status, pz: !!r.meta.paused, chat: r.meta.chat !== false, code: r.meta.roomCode, at: r.meta.createdAt, tea: r.meta.teacher || '', p: mpSeats(r).map(function (u) { return { n: r.players[u].n, a: ctx.S[u] || '', on: mpOnline(r.players[u]) }; }), wait: Object.keys(r.seats || {}).filter(function (u) { return !r.players[u]; }).map(function (u) { return ctx.S[u] || ''; }) } : null; }).filter(Boolean);
  var H = rows('mpl').slice(-300).reverse().map(function (v) { var P = parse(String(v[5])) || {}, X = parse(String(v[6])) || {}; return { at: iso(v[1]), g: String(v[2]), type: String(v[3]), cls: String(v[4]), p: Object.keys(P).map(function (u) { return { n: P[u].n, a: ctx.S[u] || '', w: X.win === u }; }), why: String(v[9]), n: +v[7], sec: +v[8] }; }).filter(function (h) { return sc === null || inScope(sc, h.cls) || h.p.some(function (x) { return inScope(sc, cm[x.a]); }); }).slice(0, 60);
  return { success: true, rooms: R, hist: H, stu: stuList(sc, cm).map(function (s) { return { name: s.name, cn: s.cn, cls: s.cls }; }) };
}
/** 檢查：在 Apps Script 選這個函式按「執行」，看執行紀錄。只會寫入並刪除一筆測試資料 */
function 多人遊戲檢查() {
  mpInit(); var L = [], ok = true, add = function (v, t, f) { L.push((v ? '✅ ' : '❌ ') + (v ? t : f)); if (!v) ok = false; }; sheet('mps'); sheet('mpl'); add(fbProps().secret, 'FB_SECRET 已設定', '還沒有設定 FB_SECRET（和星語即時層相同）'); add(gdSa(), 'GUILD_SA 已設定', '還沒有設定 GUILD_SA（和星辰公會相同）');
  if (ok) { try { mpPatch({ 'index/zzcheckzz': { st: 'finished', at: 1, up: 1, code: 'zz' } }); mpPatch({ 'index/zzcheckzz': null }); add(true, '資料庫可以寫入'); } catch (e) { add(false, '', e.message); }
    var url = fbProps().url, pid = gdSa().project_id; add(url.indexOf(pid) >= 0, '服務帳戶和資料庫是同一個專案', '服務帳戶的專案（' + pid + '）和資料庫網址不是同一個專案，玩家會登入失敗');
    var r = UrlFetchApp.fetch(url + '/multiplayer/index.json', { method: 'get', muteHttpExceptions: true }); add(r.getResponseCode() === 401, '沒登入的人讀不到房間資料', '沒登入的人也讀得到資料！請立刻貼上 firebase/database.rules.json 的規則'); var p = UrlFetchApp.fetch(url + '/pub.json?shallow=true', { method: 'get', muteHttpExceptions: true }); add(p.getResponseCode() === 200, '原本的即時層 /pub 仍可讀取', '/pub 讀不到，世界王和活動的即時更新會失效，請檢查規則'); }
  Logger.log(L.join('\n')); return ok;
}
/* ---------- 老師主持的文字問答（不共用五子棋的輪次或獎勵） ---------- */
function mqMe(b) {
  mpInit(); var u = auth(b);
  if (!mpReady()) throw new Error('多人遊戲還沒有設定完成');
  if (PERMS[u.role]) {
    var g = gm(b, 'learn'), key = 'MP_QUIZ_HOST_' + g.name, props = PropertiesService.getScriptProperties(), uid = props.getProperty(key);
    if (!uid) { uid = withLock(function () { var v = props.getProperty(key); if (!v) { v = 'teacher_' + mpNewId(); props.setProperty(key, v); } return v; }); }
    return { uid: uid, name: g.name, n: '老師', teacher: true, scope: tScope(g), u: g };
  }
  var p = mpMe(b, 1); mpGame('hostquiz', p); p.teacher = false; return p;
}
function mqLoad(id) {
  var r = mpGet('quizRooms/' + mpId(id)); if (!r || !r.meta) throw new Error('這個問答房間已經關閉');
  r.id = id; r.players = r.players || {}; r.state = r.state || { round: 0, phase: 'waiting' }; r.answers = r.answers || {}; return r;
}
function mqMember(me, r) { if (r.meta.hostUid !== me.uid && !r.players[me.uid]) throw new Error('你不在這個問答房間'); }
function mqHost(me, r) { if (!me.teacher || r.meta.hostUid !== me.uid) throw new Error('只有主持老師可以這樣做'); }
function mqText(value, max, name) { if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(name + '請填寫 1～' + max + ' 個字'); return value.trim(); }
function mqRound(r, b) { if (!Number.isInteger(+b.round) || +b.round !== r.state.round) throw new Error('題目已更新，請確認目前的題目'); }
function mqPending(r) { return Object.keys(r.answers).some(function (u) { return r.answers[u].round === r.state.round && r.answers[u].verdict == null; }); }
function mqActive(r) { if (r.meta.status === 'finished') throw new Error('這場問答已結束'); }
function mqClasses(me) {
  var cm = clsOfAll(), L = Object.keys(cm).map(function (n) { return cm[n]; }).filter(function (c, i, a) { return c && a.indexOf(c) === i && inScope(me.scope, c); }); return L.sort();
}
MP_GAMES.hostquiz = { name: '老師主持問答', turn: [30, 60, 120], hosted: true };
MP_ACT.mpQuizAuth = function (b) {
  var me = mqMe(b), id = mpGet('quizWho/' + me.uid), room = '';
  if (id) try { var r = mqLoad(id); mqMember(me, r); room = id; } catch (e) { }
  return { uid: me.uid, name: me.n, teacher: me.teacher, token: mpToken(me.uid), room: room, now: Date.now(), classes: me.teacher ? mqClasses(me) : [], all: me.teacher && me.scope === null };
};
MP_ACT.mpQuizCreate = function (b) {
  var me = mqMe(b); if (!me.teacher) throw new Error('只有老師可以建立主持問答房');
  var cls = String(b.cls || ''), title = mqText(b.title || '老師主持問答', 60, '房間名稱');
  if (cls ? !inScope(me.scope, cls) || mqClasses(me).indexOf(cls) < 0 : me.scope !== null) throw new Error('請選擇你負責的班級');
  return withLock(function () {
    var old = mpGet('quizWho/' + me.uid); if (old) try { var prev = mqLoad(old); if (prev.meta.status !== 'finished') return { room: old, code: prev.meta.code }; } catch (e) { }
    var id = mpNewId(), code; do { code = mpCode(); } while (mpGet('quizCodes/' + code));
    var r = { meta: { hostUid: me.uid, title: title, code: code, cls: cls, status: 'waiting', at: Date.now() }, state: { round: 0, phase: 'waiting' } }, o = {};
    o['quizRooms/' + id] = r; o['quizCodes/' + code] = id; o['quizWho/' + me.uid] = id; mpPatch(o); return { room: id, code: code };
  });
};
MP_ACT.mpQuizJoin = function (b) {
  var me = mqMe(b); if (me.teacher) throw new Error('老師請從遊樂園管理建立或返回自己的主持房');
  var code = String(b.code || '').trim().toUpperCase(); if (!/^[2-9A-HJKMNP-Z]{6}$/.test(code)) throw new Error('請輸入 6 碼房間代碼');
  return withLock(function () {
    var id = mpGet('quizCodes/' + code); if (!id) throw new Error('找不到這個問答房間代碼'); var r = mqLoad(id); mqActive(r);
    if (r.meta.cls && me.cls !== r.meta.cls) throw new Error('這是其他班級的問答房間');
    var old = mpGet('quizWho/' + me.uid); if (old && old !== id) { try { var other = mqLoad(old); if (other.players[me.uid] && other.meta.status !== 'finished') throw new Error('請先離開原本的問答房間'); } catch (e) { if (/先離開/.test(e.message)) throw e; } }
    if (!r.players[me.uid] && Object.keys(r.players).length >= 30) throw new Error('房間已滿（最多 30 位學生）');
    var o = {}; if (!r.players[me.uid]) o['quizRooms/' + id + '/players/' + me.uid] = { n: me.n, at: Date.now() };
    o['quizWho/' + me.uid] = id; mpPatch(o); return { room: id, code: code };
  });
};
MP_ACT.mpQuizAsk = function (b) {
  var me = mqMe(b), text = mqText(b.text, 500, '題目'), sec = +b.sec;
  if ([0, 30, 60, 120].indexOf(sec) < 0) throw new Error('作答時間請選不限時、30、60 或 120 秒');
  return withLock(function () {
    var r = mqLoad(b.room); mqHost(me, r); mqActive(r); mqRound(r, b);
    if (r.state.phase === 'open') throw new Error('請先結束目前題目的作答'); if (mqPending(r)) throw new Error('請先批改本題所有答案');
    if (!Object.keys(r.players).length) throw new Error('請先等學生加入'); if (r.state.round >= 50) throw new Error('每場最多 50 題，請結束後建立新房間');
    var n = r.state.round + 1, p = 'quizRooms/' + r.id + '/', o = {};
    o[p + 'state'] = { round: n, phase: 'open', text: text, at: Date.now(), deadline: sec ? Date.now() + sec * 1000 : 0, scores: r.state.scores || {}, eligible: Object.keys(r.players) };
    o[p + 'answers'] = null; o[p + 'meta/status'] = 'playing'; mpPatch(o); return { round: n };
  });
};
MP_ACT.mpQuizAnswer = function (b) {
  var me = mqMe(b); if (me.teacher) throw new Error('主持老師不參加作答'); var text = mqText(b.text, 500, '答案');
  return withLock(function () {
    var r = mqLoad(b.room); mqMember(me, r); mqActive(r); mqRound(r, b);
    var old = r.answers[me.uid]; if (old && old.round === r.state.round) return { submitted: true }; // 重送不改答案、不重複計分
    if (r.state.phase !== 'open' || r.state.deadline && Date.now() >= r.state.deadline) throw new Error('本題已停止收答案');
    if ((r.state.eligible || []).indexOf(me.uid) < 0) throw new Error('你在本題開始後加入，請等待下一題');
    var a = { round: r.state.round, text: text, n: me.n, at: Date.now() };
    mpPatch(mpKV('quizRooms/' + r.id + '/answers/' + me.uid, a)); return { submitted: true };
  });
};
MP_ACT.mpQuizStop = function (b) {
  var me = mqMe(b); return withLock(function () { var r = mqLoad(b.room); mqHost(me, r); mqActive(r); mqRound(r, b); if (r.state.phase !== 'open') return {};
    mpPatch(mpKV('quizRooms/' + r.id + '/state/phase', 'review')); return {};
  });
};
MP_ACT.mpQuizGrade = function (b) {
  var me = mqMe(b), verdict = b.correct; if (typeof verdict !== 'boolean') throw new Error('請選擇答對或答錯');
  return withLock(function () {
    var r = mqLoad(b.room); mqHost(me, r); mqActive(r); mqRound(r, b);
    if (r.state.phase !== 'review') throw new Error('請先停止收答案再批改');
    var uid = String(b.uid || ''), a = r.answers[uid]; if (!a || a.round !== r.state.round) throw new Error('找不到本題的答案');
    var score = (r.state.scores || {})[uid] || { n: a.n, points: 0, correct: 0, answered: 0 }, was = a.verdict;
    score.points += (verdict ? 10 : 0) - (was === true ? 10 : 0); score.correct += (verdict ? 1 : 0) - (was === true ? 1 : 0); if (was == null) score.answered++;
    var p = 'quizRooms/' + r.id + '/', o = {}; o[p + 'answers/' + uid + '/verdict'] = verdict; o[p + 'state/scores/' + uid] = score; mpPatch(o); return {};
  });
};
MP_ACT.mpQuizFinish = function (b) {
  var me = mqMe(b); return withLock(function () {
    var r = mqLoad(b.room); mqHost(me, r); mqRound(r, b); if (r.meta.status === 'finished') return {};
    if (r.state.phase === 'open') throw new Error('請先停止收答案'); if (mqPending(r)) throw new Error('請先批改所有已提交的答案');
    var p = 'quizRooms/' + r.id + '/', o = {}; o[p + 'meta/status'] = 'finished'; o[p + 'state/phase'] = 'finished'; mpPatch(o); return {};
  });
};
MP_ACT.mpQuizLeave = function (b) {
  var me = mqMe(b); return withLock(function () {
    var r; try { r = mqLoad(b.room); } catch (e) { return {}; } mqMember(me, r); var o = {};
    if (me.uid === r.meta.hostUid) { o['quizRooms/' + r.id] = null; o['quizCodes/' + r.meta.code] = null; o['quizWho/' + me.uid] = null; Object.keys(r.players).forEach(function (u) { o['quizWho/' + u] = null; }); }
    else { o['quizRooms/' + r.id + '/players/' + me.uid] = null; o['quizWho/' + me.uid] = null; }
    mpPatch(o); return {};
  });
};
/* ---------- 登記動作 ---------- */
(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { Object.keys(MP_ACT).forEach(function (k) { ACTIONS[k] = function (b) { var o = MP_ACT[k](b) || {}; o.success = true; return o; }; }); ACTIONS.mpAdmin = function (b) { return mpAdminAct(b); }; } } catch (e) { } })();
