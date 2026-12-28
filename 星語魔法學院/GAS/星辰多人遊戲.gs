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
/* ppl：合法人數；modes：ffa 個人混戰、team 2 對 2；sizes：棋盤；score：win 勝局積分、place 名次積分（有明確名次的遊戲） */
var MP_GAMES = { gomoku: { name: '星辰五子棋', turn: [15, 30, 60], ppl: [2, 3, 4], modes: ['ffa', 'team'], sizes: [15, 19], score: 'win' }, reversi: { name: '魔法黑白棋', turn: [15, 30, 60], ppl: [2], score: 'win' } };
var MP_KEEP = 120000, MP_COIN = { win: 15, draw: 10, lose: 6 }, MP_PAIR = 5, MP_LOG_MAX = 6000; // 斷線保留毫秒、遊樂幣、同一組對手每天有獎勵的場數
var MP_BO = [1, 3, 5], MP_PLACE = [3, 2, 1, 0]; // 單局／三局／五局積分賽；名次積分：第 1～4 名
var MP_BOTS = [['bot1', '星辰AI・小貓', 'cat'], ['bot2', '星辰AI・貓頭鷹', 'owl'], ['bot3', '星辰AI・小龍', 'dragon']]; // 電腦補位（雲端會重算每一手，沒有人能替電腦亂下）
var MP_TIER = [[0, '見習'], [1000, '青銅'], [1080, '白銀'], [1160, '黃金'], [1250, '白金'], [1350, '鑽石'], [1500, '星辰']]; // 每款遊戲、每種模式各自的段位
/* mp-rules 開始：由 tools/同步遊樂園規則.cjs 從 games/ 產生，請不要手動修改 */
/* 星辰五子棋：規則（遊戲和雲端共用）。雙人經典 15×15；3、4 人預設 19×19。自己的同色棋子先連成五顆（或以上）獲勝，沒有禁手；2 對 2 時任一隊員完成同色五連，全隊獲勝 */
var MP_R = typeof MP_R === 'object' && MP_R ? MP_R : {};
MP_R.gomoku = {
  N: 15, min: 2, max: 4, miss: 3, sizes: [15, 19], board: 1, // board:1＝落子時要一起寫 state/board/{格}。連續 3 次逾時出局（雙人時就是判負）
  colors: ['赤焰紅', '冰晶藍', '森林綠', '月影紫'],
  /* 開局前確定的規則。n：人數；o.size：15／19；o.mode：ffa 個人混戰、team 2 對 2（只有 4 人可以） */
  conf: function (n, o) { o = o || {}; return { size: this.sizes.indexOf(+o.size) >= 0 ? +o.size : n > 2 ? 19 : 15, mode: n === 4 && o.mode === 'team' ? 'team' : 'ffa' }; },
  line: function (B, c, N) { // 這一顆有沒有連成五顆同色；回傳連成的格子
    N = N || this.N; var me = B[c], x = c % N, y = (c - x) / N, D = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (var d = 0; d < 4; d++) { var L = [c]; [1, -1].forEach(function (s) { for (var k = 1; k < N; k++) { var a = x + D[d][0] * k * s, b = y + D[d][1] * k * s; if (a < 0 || b < 0 || a >= N || b >= N || B[b * N + a] !== me) break; L.push(b * N + a); } }); if (L.length >= 5) return L; }
    return null;
  },
  /* 還在場上的玩家只剩一位（或只剩一隊）就結束。quit：雲端記錄的離開／投降／斷線出局 */
  end: function (S, order, T, quit) {
    var live = order.filter(function (u) { return !S.out[u] && !(quit && quit[u]); }), t = {};
    if (T) { live.forEach(function (u) { t[T[order.indexOf(u)]] = 1; }); var K = Object.keys(t); if (K.length > 1) return false; S.team = K.length ? +K[0] : -1; S.wins = K.length ? order.filter(function (u, j) { return T[j] === S.team; }) : []; }
    else { if (live.length > 1) return false; S.wins = live.slice(); }
    S.over = true; S.win = S.wins[0] || ''; return true;
  },
  /* 從頭重播一局。order：輪流順序；acts：每一手 {uid, m}；rule：開局時鎖定的 {size, team:[每個順位的隊伍], bots:{uid:1}}，
   * 沒有 rule＝原本的雙人 15×15。電腦的每一手必須和 ai() 算出來的一樣；opt.trust：前端顯示用，略過這項重算。紀錄不合理時 bad 有原因 */
  replay: function (order, acts, rule, opt) {
    rule = rule || {}; var L = order.length, N = rule.size || this.N, T = rule.team || null, bots = rule.bots || {}, check = !(opt && opt.trust), i, a, c, k;
    var S = { b: {}, n: 0, stones: 0, last: -1, over: false, win: '', wins: [], team: -1, why: '', line: null, miss: {}, out: {}, size: N, colors: L > 2 };
    for (i = 0; i < acts.length; i++) {
      k = i % L; a = acts[i]; if (!a || a.uid !== order[k]) { S.bad = '第 ' + (i + 1) + ' 手的玩家不對'; return S; }
      S.n = i + 1;
      if (a.m === 'pass') { if (!S.out[a.uid] && (S.miss[a.uid] = (S.miss[a.uid] || 0) + 1) >= this.miss) { S.out[a.uid] = true; if (this.end(S, order, T)) { S.why = 'timeout'; return S; } } continue; }
      c = +a.m; if (S.out[a.uid] || !(c >= 0 && c < N * N && c % 1 === 0) || S.b[c] !== undefined || bots[a.uid] && check && c !== this.ai(S, order, rule, k)) { S.bad = '第 ' + (i + 1) + ' 手的位置不對'; return S; }
      S.miss[a.uid] = 0; S.b[c] = k; S.stones++; S.last = c; S.line = this.line(S.b, c, N);
      if (S.line) { S.over = true; S.win = a.uid; S.team = T ? T[k] : -1; S.wins = T ? order.filter(function (u, j) { return T[j] === T[k]; }) : [a.uid]; S.why = 'five'; return S; }
      if (S.stones === N * N) { S.over = true; S.why = 'full'; return S; }
    }
    return S;
  },
  /* 電腦（順位 k）的下一手。固定演算法、沒有亂數：雲端會用同一份程式重算，確認沒有人替電腦亂下 */
  ai: function (S, order, rule, k) {
    rule = rule || {}; var N = S.size || rule.size || this.N, T = rule.team, B = S.b, L = order.length, near = {}, foe = [], cells, i, j, c, best = -1, top = -Infinity, D = [[1, 0], [0, 1], [1, 1], [1, -1]];
    if (!S.stones) return (N * N - 1) / 2;
    Object.keys(B).forEach(function (q) { q = +q; var x = q % N, y = (q - x) / N; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < N && b < N && B[b * N + a] === undefined) near[b * N + a] = 1; } });
    cells = Object.keys(near).map(Number).sort(function (x, y) { return x - y; });
    for (j = 1; j < L; j++) { var q = (k + j) % L; if (!S.out[order[q]] && !(T && T[q] === T[k])) foe.push(q); }
    var hit = function (side) { for (var n = 0; n < cells.length; n++) { B[cells[n]] = side; var w = MP_R.gomoku.line(B, cells[n], N); delete B[cells[n]]; if (w) return cells[n]; } return -1; };
    if ((c = hit(k)) >= 0) return c; // 先看自己能不能五連，再擋最快輪到的對手
    for (j = 0; j < foe.length; j++) if ((c = hit(foe[j])) >= 0) return c;
    for (i = 0; i < cells.length; i++) {
      c = cells[i]; var x = c % N, y = (c - x) / N, v = N - Math.abs(x - (N - 1) / 2) - Math.abs(y - (N - 1) / 2);
      for (var d = 0; d < 4; d++) [k].concat(foe).forEach(function (side, f) {
        var n = 0, open = 0; [1, -1].forEach(function (s) { for (var t = 1; t < 5; t++) { var a = x + D[d][0] * t * s, b = y + D[d][1] * t * s; if (a < 0 || b < 0 || a >= N || b >= N) break; var z = B[b * N + a]; if (z === side) n++; else { if (z === undefined) open++; break; } } });
        v += Math.pow(8, n) * (open || 0.1) * (f ? (f === 1 ? 1 : 0.8) : 1.1);
      });
      if (v > top) { top = v; best = c; }
    }
    return best;
  }
};
/* 魔法黑白棋：純規則，可在瀏覽器或可信任後端載入。0 黑、1 白、-1 空。 */
var RV_D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function rvFlips(board, cell, side) {
  if (!Number.isInteger(cell) || cell < 0 || cell >= 64 || board[cell] !== -1) return [];
  var out=[],x=cell%8,y=Math.floor(cell/8);
  RV_D.forEach(function(d){var line=[],a=x+d[0],b=y+d[1];while(a>=0&&a<8&&b>=0&&b<8&&board[b*8+a]===1-side){line.push(b*8+a);a+=d[0];b+=d[1];}if(line.length&&a>=0&&a<8&&b>=0&&b<8&&board[b*8+a]===side)out=out.concat(line);});
  return out;
}
function rvMoves(board, side) { var out=[];for(var i=0;i<64;i++)if(rvFlips(board,i,side).length)out.push(i);return out; }
function rvCounts(board) { var n=[0,0];board.forEach(function(x){if(x===0||x===1)n[x]++;});return n; }
(function (root) {
  'use strict';
  var directions = RV_D, flips = rvFlips, moves = rvMoves, counts = rvCounts;
  function initialState(players) {
    if(!Array.isArray(players)||players.length!==2||!players[0]||!players[1]||players[0]===players[1])throw new Error('黑白棋需要兩名不同玩家');
    var board=Array(64).fill(-1);board[27]=board[36]=1;board[28]=board[35]=0;
    return {players:players.slice(),board:board,turn:players[0],actions:[],over:false,winner:'',last:-1,passed:'',counts:[2,2]};
  }
  function validMoves(s) { return s.over?[]:moves(s.board,s.players.indexOf(s.turn)); }
  function validateAction(s,uid,cell) { return !!s&&!s.over&&s.turn===uid&&flips(s.board,cell,s.players.indexOf(uid)).length>0; }
  function applyAction(s,uid,cell) {
    if(!validateAction(s,uid,cell))throw new Error('請落在能夾住對方棋子的位置');
    var side=s.players.indexOf(uid),board=s.board.slice(),changed=flips(board,cell,side);board[cell]=side;changed.forEach(function(i){board[i]=side;});
    var next=1-side,passed='',over=false;
    if(!moves(board,next).length){passed=s.players[next];next=side;if(!moves(board,side).length)over=true;}
    var n=counts(board);
    return {players:s.players.slice(),board:board,turn:over?'':s.players[next],actions:s.actions.concat([{uid:uid,m:cell}]),over:over,winner:over&&n[0]!==n[1]?s.players[n[0]>n[1]?0:1]:'',last:cell,passed:over?'':passed,counts:n};
  }
  var rules={gameId:'reversi',gameName:'魔法黑白棋',playerCount:[2,2],initialState:initialState,validMoves:validMoves,validateAction:validateAction,applyAction:applyAction,checkWinner:function(s){return {over:s.over,winner:s.winner,reason:s.over?'no-moves':''};},serializeState:function(s){return JSON.stringify({version:1,gameId:'reversi',players:s.players,actions:s.actions});},flips:flips,moves:moves,counts:counts};
  if(typeof module==='object'&&module.exports)module.exports=rules;
  else {root.ArenaRules=root.ArenaRules||{};root.ArenaRules.reversi=rules;}
})(typeof window==='object'?window:globalThis);
/* 線上對戰介面：雲端用同一份程式重播整局判定勝負；每一手是 {uid, m}，m 是格子編號（0～63）或 'pass'。
   沒有合法落點時必須 'pass'（不算逾時）；有合法落點卻 pass 視為逾時跳過，連續 3 次出局。
   電腦的每一手必須和 ai() 算出來的一樣；opt.trust：前端顯示用，略過這項重算。 */
var MP_R = typeof MP_R === 'object' && MP_R ? MP_R : {};
MP_R.reversi = {
  min: 2, miss: 3,
  end: function (S, order, T, quit) {
    var live = order.filter(function (u) { return !S.out[u] && !(quit && quit[u]); });
    if (live.length > 1) return false; S.wins = live.slice(); S.over = true; S.win = S.wins[0] || ''; return true;
  },
  replay: function (order, acts, rule, opt) {
    var L = order.length, bots = rule && rule.bots || {}, check = !(opt && opt.trust), i, a, c, k;
    var B = []; for (i = 0; i < 64; i++) B[i] = -1; B[27] = B[36] = 1; B[28] = B[35] = 0;
    var S = { b: B, n: 0, stones: 0, last: -1, over: false, win: '', wins: [], team: -1, why: '', line: null, miss: {}, out: {}, counts: [2, 2], moves: [], canPass: false };
    if (L !== 2) { S.bad = '黑白棋是雙人遊戲'; return S; }
    for (i = 0; i < acts.length; i++) {
      k = i % 2; a = acts[i]; if (!a || a.uid !== order[k]) { S.bad = '第 ' + (i + 1) + ' 手的玩家不對'; return S; }
      S.n = i + 1;
      if (a.m === 'pass') { if (!S.out[a.uid] && rvMoves(B, k).length && (S.miss[a.uid] = (S.miss[a.uid] || 0) + 1) >= this.miss) { S.out[a.uid] = true; if (this.end(S, order, null)) { S.why = 'timeout'; return S; } } continue; }
      c = +a.m; var F = rvFlips(B, c, k);
      if (S.out[a.uid] || !(c >= 0 && c < 64 && c % 1 === 0) || !F.length || bots[a.uid] && check && c !== this.ai(S, order, rule, k)) { S.bad = '第 ' + (i + 1) + ' 手的位置不對'; return S; }
      S.miss[a.uid] = 0; B[c] = k; F.forEach(function (x) { B[x] = k; }); S.stones++; S.last = c; S.counts = rvCounts(B);
      if (!rvMoves(B, 0).length && !rvMoves(B, 1).length) { S.over = true; S.why = 'count'; S.win = S.counts[0] === S.counts[1] ? '' : order[S.counts[0] > S.counts[1] ? 0 : 1]; S.wins = S.win ? [S.win] : []; return S; }
    }
    S.moves = rvMoves(B, S.n % 2); S.canPass = !S.moves.length; return S;
  },
  /* 電腦的下一手：固定演算法、沒有亂數——雲端會用同一份程式重算，確認沒有人替電腦亂下。沒有合法落點回傳 -1，請送 'pass' */
  ai: function (S, order, rule, k) {
    var B = S.b, ms = rvMoves(B, k), best = -1, top = -Infinity, W8 = [100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10, -2, -1, -1, -1, -1, -2, 10, 5, -2, -1, -1, -1, -1, -2, 5, 5, -2, -1, -1, -1, -1, -2, 5, 10, -2, -1, -1, -1, -1, -2, 10, -20, -50, -2, -2, -2, -2, -50, -20, 100, -20, 10, 5, 5, 10, -20, 100];
    ms.forEach(function (c) {
      var b2 = B.slice(), F = rvFlips(b2, c, k); b2[c] = k; F.forEach(function (x) { b2[x] = k; });
      var foe = rvMoves(b2, 1 - k), corner = foe.some(function (x) { return [0, 7, 56, 63].indexOf(x) >= 0; });
      var sc = W8[c] + F.length * 3 - foe.length * 2 - (corner ? 60 : 0);
      if (sc > top) { top = sc; best = c; }
    });
    return best;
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
function mpBot(uid) { return /^bot[1-3]$/.test(String(uid)); }
function mpOnline(p) { return !!(p && (p.conn || p.bot)); }
function mpSeats(r) { return Object.keys(r.players).sort(function (a, b) { return r.players[a].seat - r.players[b].seat; }); }
function mpHumans(r) { return mpSeats(r).filter(function (u) { return !mpBot(u); }); }
function mpStatKey(m, n) { return n > 2 ? m.gameId + (m.mode === 'team' ? '.team' : '.ffa') : m.gameId; } // 雙人沿用原本的戰績；3、4 人混戰與 2 對 2 各自獨立
function mpTier(p) { var t = MP_TIER[0][1]; MP_TIER.forEach(function (x) { if (p >= x[0]) t = x[1]; }); return t; }
/** 開局前的規則：人數、模式、棋盤、局數。o：要改的欄位；m：房間目前的設定 */
function mpCfg(g, o, m) {
  var G = MP_GAMES[g], R = MP_R[g], cur = m || {}, ppl = G.ppl || [R.min], max = o.max != null && o.max !== '' ? +o.max : cur.maxPlayers || ppl[0];
  if (ppl.indexOf(max) < 0) throw new Error('這款遊戲可以 ' + ppl.join('、') + ' 人玩');
  var mode = o.mode ? String(o.mode) : cur.mode || 'ffa'; if ((G.modes || ['ffa']).indexOf(mode) < 0) throw new Error('對戰模式不正確');
  if (mode === 'team' && max !== 4) { if (o.mode) throw new Error('2 對 2 團隊戰需要 4 位玩家'); mode = 'ffa'; }
  var size = o.size ? +o.size : o.max != null && o.max !== '' && +o.max !== cur.maxPlayers || !cur.size ? 0 : cur.size; if (size && (G.sizes || []).indexOf(size) < 0) throw new Error('棋盤大小不正確'); if (!size && R.conf) size = R.conf(max, {}).size;
  var bo = o.bo ? +o.bo : cur.bo || 1; if (MP_BO.indexOf(bo) < 0) throw new Error('局數只能選單局、三局或五局');
  return { maxPlayers: max, mode: mode, size: size || null, bo: bo };
}
function mpIndex(r, o) { // 清單用的摘要；公開而且還在等人的房間才會出現在公開清單
  var m = r.meta, n = mpSeats(r).length, h = r.players[m.hostUid] || {}; o['index/' + r.id] = { g: m.gameId, type: m.roomType, st: m.status, n: n, max: m.maxPlayers, mode: m.mode || 'ffa', host: m.hostUid || '', hn: h.n || (m.teacher ? '老師的房間' : ''), hc: h.ch || '', cls: m.cls || '', gid: m.gid || '', code: m.roomCode, at: m.createdAt, up: Date.now(), tea: m.teacher || '', pz: !!m.paused, seats: r.seats || null };
  o['lobby/' + r.id] = m.roomType === 'public' && m.status === 'waiting' && n < m.maxPlayers && n > 0 ? { g: m.gameId, n: n, max: m.maxPlayers, mode: m.mode || 'ffa', size: m.size || 15, bo: m.bo || 1, hn: h.n, hc: h.ch, at: m.createdAt } : null; return o;
}
function mpDrop(r, o) { o['rooms/' + r.id] = null; o['index/' + r.id] = null; o['lobby/' + r.id] = null; if (r.meta) { o['codes/' + r.meta.roomCode] = null; Object.keys(r.players || {}).forEach(function (x) { o['who/' + x] = null; }); } return o; }
function mpSweep() { // 清掉放太久的房間（最多 5 分鐘做一次）
  var c = txCache(); if (c && c.get('mp_sweep')) return; if (c) c.put('mp_sweep', '1', 300); var ix = mpGet('index') || {}, now = Date.now(), o = {}, n = 0;
  Object.keys(ix).forEach(function (id) { var x = ix[id], age = now - (x.up || x.at || 0); if (age > (x.st === 'finished' ? 30 : x.st === 'waiting' ? (x.tea ? 180 : 60) : 240) * 60000 && n++ < 60) { o['rooms/' + id] = null; o['index/' + id] = null; o['lobby/' + id] = null; o['codes/' + x.code] = null; } }); if (n) mpPatch(o);
}
function mpSeat(me, seat) { return { n: me.n, ch: me.ch, t: me.t, seat: seat, ready: false, off: Date.now() }; }
function mpNewId() { return Utilities.getUuid().replace(/-/g, '').slice(0, 16); }
function mpCode() { var A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', s = ''; for (var i = 0; i < 6; i++) s += A.charAt(Math.floor(Math.random() * A.length)); return s; }
function mpBuild(g, type, sec, me, x) { var G = mpGame(g), id = mpNewId(), r = { id: id, meta: { roomId: id, gameId: g, roomCode: mpCode(), hostUid: me ? me.uid : '', roomType: type, maxPlayers: (G.ppl || [MP_R[g].min])[0], status: 'waiting', createdAt: Date.now(), gameVersion: 1, turnSec: G.turn.indexOf(+sec) >= 0 ? +sec : 30, chat: true, paused: false, matchId: '', series: {} }, players: {} }; Object.keys(x || {}).forEach(function (k) { r.meta[k] = x[k]; }); if (me) { r.players[me.uid] = mpSeat(me, 0); if (r.meta.mode === 'team') r.players[me.uid].team = 0; } return r; }
function mpSave(r, o) { var v = { meta: r.meta, players: r.players }; if (r.seats) v.seats = r.seats; o['rooms/' + r.id] = v; o['codes/' + r.meta.roomCode] = r.id; return mpIndex(r, o); }
/** 還在別的房間時：等待中就自動離開；對局中不能再開新的 */
function mpFree(me, o, keep) {
  var id = mpGet('who/' + me.uid); if (!id || id === keep) return; var r = null; try { r = mpLoad(id); } catch (e) { return; } if (!r.players[me.uid]) return;
  if (r.meta.status === 'playing') throw new Error('你還有一場進行中的對局，請先回到那一局'); mpOut(r, me.uid, o);
}
function mpOut(r, uid, o) { // 從等待中或已結束的房間離開；房主離開就轉給下一位
  delete r.players[uid]; var L = mpSeats(r), H = mpHumans(r); o['who/' + uid] = null; if (!L.length && !r.meta.teacher || !H.length) return mpDrop(r, o);
  if (r.meta.hostUid === uid) { r.meta.hostUid = (H.filter(function (x) { return mpOnline(r.players[x]); })[0] || H[0] || ''); o['rooms/' + r.id + '/meta/hostUid'] = r.meta.hostUid; } o['rooms/' + r.id + '/players/' + uid] = null; return mpIndex(r, o);
}
function mpCan(me, r, code) { // 能不能加入這個房間；不行就說明原因
  var m = r.meta, h = r.players[m.hostUid] ? me.ctx.S[m.hostUid] : ''; if (h && socBlocked(socBlocks(), me.name, h)) return '沒辦法加入這個房間';
  if (r.seats && !r.seats[me.uid]) return '這是老師指定學生的房間'; if (m.roomType === 'class' && (!me.cls || me.cls !== m.cls)) return '這是「' + m.cls + '」的班級房間';
    if (m.roomType === 'guild' && mpGid(me.uid) !== m.gid) return '這是公會房間，只有同公會的成員能加入';
    if (m.roomType === 'private' && !code) return '私人房間需要房間代碼或邀請';
    if (m.roomType === 'friend' && (!code || m.arenaVersion) && !(h && mpFriend(me, h))) return m.arenaVersion ? '這是好友限定房間，只有房主的好友可以加入' : '這是好友房間，請用房間代碼加入'; return '';
}
/* ---------- 動作 ---------- */
var MP_ACT = {
  /** 進入多人大廳：拿 Firebase 憑證、設定、還沒打完的房間 */
  mpAuth: function (b) {
    var me = mpMe(b), id = mpGet('who/' + me.uid), room = ''; if (id) { try { var r = mpLoad(id); if (r.players[me.uid]) room = id; } catch (e) { } }
    return { token: mpToken(me.uid), uid: me.uid, name: me.n, ch: me.ch, cls: me.cls, room: room, lock: me.lock, chat: me.rule.mpMsg !== false, now: Date.now(), arenaVersion: typeof arenaArchive === 'function' ? 1 : 0 };
  },
  mpCreate: function (b) {
    var me = mpMe(b, 1), type = String(b.type || 'public'), x = { chat: me.rule.mpMsg !== false }; mpGame(b.g, me); if (['public', 'private', 'friend', 'guild', 'class'].indexOf(type) < 0) throw new Error('房間種類不正確');
    if (b.ranked || b.mode === 'ranked') throw new Error('正式天梯尚未開放，不能透過自建房間建立排名賽');
    if (b.arena === 1) { x.arenaVersion = 1; x.spectate = type === 'public'; var c = mpCfg(b.g, b); x.maxPlayers = c.maxPlayers; x.mode = c.mode; x.size = c.size; x.bo = c.bo; }
    if (type === 'class') { if (!me.cls) throw new Error('你還沒有分配班級'); x.cls = me.cls; } if (type === 'guild') { x.gid = mpGid(me.uid); if (!x.gid) throw new Error('你還沒有加入公會'); }
    mpSweep(); return withLock(function () { var o = {}; mpFree(me, o); var r = mpBuild(String(b.g), type, b.sec, me, x); o['who/' + me.uid] = r.id; mpPatch(mpSave(r, o)); return { room: r.id, code: r.meta.roomCode }; });
  },
  mpJoin: function (b) {
    var me = mpMe(b, 1), code = String(b.code || '').toUpperCase().replace(/[^0-9A-Z]/g, ''), id = b.room; if (code) { id = mpGet('codes/' + code.slice(0, 8)); if (!id) throw new Error('找不到這個房間代碼'); }
    return withLock(function () {
      if (!b.inv) return mpEnter(me, mpLoad(id), !!code, b.inv);
      // 用邀請加入：在鎖裡重新確認邀請還在、沒有過期、是這個房間，進房時同時刪掉邀請，所以同一則不能接受兩次
      var ip = 'invites/' + me.uid + '/' + mpId(b.inv), iv = mpGet(ip);
      if (!iv) { var r0 = mpGet('rooms/' + mpId(id)); if (r0 && r0.players && r0.players[me.uid]) return mpEnter(me, mpLoad(id), true); throw new Error('這個邀請已經使用過或取消了'); }
      if (Date.now() > (+iv.exp || iv.at + MP_INV_MS)) { mpPatch(mpKV(ip, null)); throw new Error('這個邀請已經過期了，請對方再邀請一次'); }
      if (id && String(id) !== String(iv.room)) throw new Error('邀請和房間不一致');
      try { return mpEnter(me, mpLoad(iv.room), true, b.inv); } catch (e) { if (/關閉|已經開始|離開/.test(e.message)) mpPatch(mpKV(ip, null)); throw e; }
    });
  },
  /** 快速配對：找一個有人在等的公開房間，沒有就自己開一個等 */
  mpQuick: function (b) {
    var me = mpMe(b, 1), g = String(b.g || 'gomoku'); mpGame(g, me); mpSweep();
    if (b.ranked || b.mode === 'ranked') throw new Error('正式天梯尚未開放');
    return withLock(function () {
      var L = mpGet('lobby') || {}, B = socBlocks(), ids = Object.keys(L).filter(function (k) { return L[k].g === g; }).sort(function (x, y) { return L[x].at - L[y].at; }).slice(0, 8);
      var want = b.arena === 1 ? mpCfg(g, b) : null;
      for (var i = 0; i < ids.length; i++) { var r; try { r = mpLoad(ids[i]); } catch (e) { continue; } var h = r.players[r.meta.hostUid]; if (!!r.meta.arenaVersion !== (b.arena === 1) || r.players[me.uid] || r.meta.status !== 'waiting' || r.meta.mode === 'team' || want && (r.meta.maxPlayers !== want.maxPlayers || (r.meta.mode || 'ffa') !== want.mode) || !h || !mpOnline(h) && Date.now() - r.meta.createdAt > 15000 || !h.ready || socBlocked(B, me.name, me.ctx.S[r.meta.hostUid])) continue; var out = mpEnter(me, r, true); out.matched = true; mpPatchReady(out.room, me.uid); return out; }
      var o = {}; mpFree(me, o); var extras = { chat: me.rule.mpMsg !== false, quick: true }; if (want) { extras.arenaVersion = 1; extras.maxPlayers = want.maxPlayers; extras.mode = want.mode; extras.size = want.size; extras.bo = want.bo; extras.spectate = true; } var n = mpBuild(g, 'public', 30, me, extras); n.players[me.uid].ready = true; o['who/' + me.uid] = n.id; mpPatch(mpSave(n, o)); return { room: n.id, code: n.meta.roomCode };
    });
  },
  mpLeave: function (b) {
    var me = mpMe(b); return withLock(function () { var r; try { r = mpLoad(b.room); } catch (e) { if (mpGet('who/' + me.uid) === b.room) mpPatch(mpKV('who/' + me.uid, null)); return {}; } if (!r.players[me.uid]) return {}; if (r.meta.status === 'playing') { if (r.state && (r.state.out || {})[me.uid]) { mpPatch(mpKV('who/' + me.uid, null)); return {}; } return mpSettle(r, { leave: me.uid }); } mpPatch(mpOut(r, me.uid, {})); return {}; });
  },
  mpKick: function (b) { var me = mpMe(b); return withLock(function () { var r = mpHostOf(b, me), t = String(b.uid || ''); if (t === me.uid || !r.players[t]) throw new Error('找不到這位玩家'); if (mpBot(t)) { var o = {}; delete r.players[t]; o['rooms/' + r.id + '/players/' + t] = null; mpPatch(mpIndex(r, o)); } else mpPatch(mpOut(r, t, {})); return {}; }); },
  /** 房主補電腦玩家：等待中、還有空位才能補 */
  mpBot: function (b) {
    var me = mpMe(b); return withLock(function () {
      var r = mpHostOf(b, me), o = {}, i;
      if (b.add) { if (mpSeats(r).length >= r.meta.maxPlayers) throw new Error('房間已經滿了'); var used = {}; mpSeats(r).forEach(function (x) { used[r.players[x].seat] = 1; }); var s = 0; while (used[s]) s++; var c = [0, 0]; mpSeats(r).forEach(function (x) { c[r.players[x].team || 0]++; }); for (i = 0; i < MP_BOTS.length; i++) if (!r.players[MP_BOTS[i][0]]) { r.players[MP_BOTS[i][0]] = { n: MP_BOTS[i][1], ch: MP_BOTS[i][2], seat: s, ready: true, bot: true, team: r.meta.mode === 'team' ? (c[0] > c[1] ? 1 : 0) : 0 }; break; } o['rooms/' + r.id + '/players/' + MP_BOTS[i][0]] = r.players[MP_BOTS[i][0]]; }
      else { var t = String(b.uid || ''); if (!mpBot(t) || !r.players[t]) throw new Error('找不到這位電腦玩家'); delete r.players[t]; o['rooms/' + r.id + '/players/' + t] = null; }
      mpPatch(mpIndex(r, o)); return {};
    });
  },
  /** 等開局的 2 對 2 房間：玩家可以自己換隊，開始後不能換 */
  mpTeam: function (b) {
    var me = mpMe(b); return withLock(function () {
      var r = mpLoad(b.room), t = String(b.uid || me.uid), p = r.players[t]; if (r.meta.mode !== 'team' || r.meta.status !== 'waiting') throw new Error('這個房間不能換隊');
      if (!p) throw new Error('找不到這位玩家'); if (t !== me.uid && !(r.meta.hostUid === me.uid && mpBot(t))) throw new Error('只能幫自己或電腦玩家換隊');
      var c = mpSeats(r).filter(function (x) { return (r.players[x].team || 0) === (p.team ? 0 : 1); }).length; if (c >= 2) throw new Error('另一隊已經滿了');
      p.team = p.team ? 0 : 1; var o = {}; o['rooms/' + r.id + '/players/' + t + '/team'] = p.team; mpSeats(r).forEach(function (x) { if (!mpBot(x) && x !== me.uid) { r.players[x].ready = false; o['rooms/' + r.id + '/players/' + x + '/ready'] = false; } }); mpPatch(mpIndex(r, o)); return {};
    });
  },
  mpSet: function (b) { // 房主調整還沒開始的房間
    var me = mpMe(b); return withLock(function () {
      var r = mpHostOf(b, me), m = r.meta, o = {}, prefix = 'rooms/' + r.id + '/meta/';
      if (m.teacher) throw new Error('老師建立的房間不能修改設定');
      if (b.sec) { if (MP_GAMES[m.gameId].turn.indexOf(+b.sec) < 0) throw new Error('時間設定不正確'); m.turnSec = +b.sec; o[prefix + 'turnSec'] = m.turnSec; }
      if (m.arenaVersion && (b.max || b.mode || b.size || b.bo)) { // 人數、模式、棋盤、局數：開始前才改得動，每改一次大家重新準備
        var c = mpCfg(m.gameId, b, m); if (c.maxPlayers < mpSeats(r).length) throw new Error('房間裡的人已經超過這個人數');
        var oldMode = m.mode || 'ffa'; m.maxPlayers = c.maxPlayers; m.mode = c.mode; m.size = c.size; m.bo = c.bo;
        ['maxPlayers', 'mode', 'size', 'bo'].forEach(function (k) { o[prefix + k] = m[k]; });
        if (m.mode !== oldMode && m.mode === 'team') { var q = 0; mpSeats(r).forEach(function (x) { if (r.players[x].team == null) { r.players[x].team = q++ % 2; o['rooms/' + r.id + '/players/' + x + '/team'] = r.players[x].team; } }); }
        if (m.mode !== oldMode && m.mode !== 'team') mpSeats(r).forEach(function (x) { if (r.players[x].team != null) { delete r.players[x].team; o['rooms/' + r.id + '/players/' + x + '/team'] = null; } });
        m.series = {}; o[prefix + 'series'] = null; o[prefix + 'next'] = null;
      }
      if (b.type) {
        var types = m.arenaVersion ? ['public', 'private', 'friend'] : ['public', 'friend'];
        if (types.indexOf(String(b.type)) < 0 || types.indexOf(m.roomType) < 0) throw new Error('這個房間不能切換為指定種類');
        if (m.arenaVersion && b.type === 'friend' && mpSeats(r).some(function(uid){ return uid !== me.uid && !mpFriend(me, me.ctx.S[uid]); })) throw new Error('房間內有非好友，無法改為好友限定');
        m.roomType = String(b.type); o[prefix + 'roomType'] = m.roomType;
        if (m.arenaVersion) { m.spectate = m.roomType === 'public'; o[prefix + 'spectate'] = m.spectate; }
      }
      mpSeats(r).forEach(function (x) { if (x !== me.uid) { r.players[x].ready = false; o['rooms/' + r.id + '/players/' + x + '/ready'] = false; } }); mpPatch(mpIndex(r, o)); return {};
    });
  },
  mpStart: function (b) {
    var me = mpMe(b, 1); return withLock(function () {
      var r = mpHostOf(b, me), m = r.meta, R = MP_R[m.gameId], L = mpSeats(r), o = {}, p = 'rooms/' + r.id + '/'; if (L.length < R.min) throw new Error('人數還不夠');
      if (m.arenaVersion && L.length !== m.maxPlayers) throw new Error('還沒有坐滿，可以請其他人加入或用電腦補位'); L.forEach(function (x) { if (!r.players[x].ready) throw new Error('還有玩家沒有準備好'); if (!mpOnline(r.players[x])) throw new Error('「' + r.players[x].n + '」目前斷線，請稍等'); });
      var seat = L.slice(), ord, T = null;
      if (m.arenaVersion && m.mode === 'team') { var t0 = seat.filter(function (x) { return !r.players[x].team; }), t1 = seat.filter(function (x) { return r.players[x].team === 1; }); if (t0.length !== 2 || t1.length !== 2) throw new Error('兩隊都要各 2 位玩家'); ord = [t0[0], t1[0], t0[1], t1[1]]; T = [0, 1, 0, 1]; }
      else ord = m.arenaVersion ? seat : pkShuffle(L.slice(), Math.random);
      var next = +(m.next || 0); m.next = (next + 1) % ord.length; ord = ord.slice(next).concat(ord.slice(0, next)); if (T) T = T.slice(next).concat(T.slice(0, next));
      var now = Date.now(); m.status = 'playing'; m.matchId = mpNewId(); o[p + 'meta/status'] = 'playing'; o[p + 'meta/matchId'] = m.matchId; o[p + 'meta/startedAt'] = now; o[p + 'meta/paused'] = false; o[p + 'meta/next'] = m.next; o[p + 'draw'] = null; o[p + 'actions'] = null;
      var st = { order: ord, L: ord.length, turn: { uid: ord[0], n: 0, at: now + 4000 } };
      if (m.arenaVersion) { st.size = m.size || 15; st.colors = true; if (T) st.team = T; var B = {}; ord.forEach(function (u) { if (mpBot(u)) B[u] = 1; }); if (Object.keys(B).length) st.bots = B; }
      o[p + 'state'] = st; mpPatch(mpIndex(r, o)); return { match: m.matchId };
    });
  },
  /** 對局可能結束了（有人連成五顆、逾時、斷線太久）：雲端重播整局自己判定 */
  mpEnd: function (b) { var me = mpMe(b); return withLock(function () { var r = mpLoad(b.room); if (!r.players[me.uid]) throw new Error('你不在這個房間'); return mpSettle(r, {}); }); },
  mpWatchList: function (b) {
    var me = mpMe(b), ix = mpGet('index') || {}, out = [];
    Object.keys(ix).filter(function(id){ var x=ix[id]; return x.st==='playing' && x.type==='public' && (!b.g || x.g===String(b.g)); }).slice(0,30).forEach(function(id){
      var r=mpLoad(id); if(r.meta.spectate!==true)return;
      out.push({room:id,name:MP_GAMES[r.meta.gameId].name,players:mpSeats(r).map(function(uid){return r.players[uid].n;})});
    }); return {list:out};
  },
  mpWatch: function (b) { var me=mpMe(b),r=mpLoad(b.room); if(r.meta.roomType!=='public'||r.meta.spectate!==true||['playing','finished'].indexOf(r.meta.status)<0)throw new Error('這個房間未開放觀戰'); if(r.players[me.uid])throw new Error('你是本局玩家，請返回自己的對局'); return {room:r.id}; },
  mpResign: function (b) { var me=mpMe(b); return withLock(function(){ var r=mpLoad(b.room); if(!r.players[me.uid] || r.meta.status!=='playing')throw new Error('目前不能投降'); if (mpBot(me.uid)) throw new Error('目前不能投降'); return mpSettle(r,{resign:me.uid}); }); },
  mpDraw: function (b) { var me=mpMe(b); return withLock(function(){
    var r=mpLoad(b.room),m=r.meta,p='rooms/'+r.id+'/draw'; if(!r.players[me.uid]||m.status!=='playing'||m.paused)throw new Error('目前不能申請平手'); if ((r.state && r.state.L || 2) !== 2) throw new Error('三人以上沒有平手申請，可以用投降離開對局');
    if(b.op==='request') { if(r.draw && r.draw.expires>Date.now())throw new Error('已有平手申請，請等待回覆'); mpPatch(mpKV(p,{by:me.uid,match:m.matchId,expires:Date.now()+30000})); return {}; }
    if(!r.draw||r.draw.by===me.uid||r.draw.match!==m.matchId||r.draw.expires<=Date.now())throw new Error('沒有可回覆的平手申請');
    if(b.op==='decline'){mpPatch(mpKV(p,null));return {};}
    if(b.op!=='accept')throw new Error('平手操作不正確'); return mpSettle(r,{draw:true});
  }); },
  mpAgain: function (b) { // 再來一局：積分賽會保留戰績接著下一局；房間回到等待中
    var me = mpMe(b, 1); return withLock(function () { var r = mpLoad(b.room), m = r.meta, o = {}, p = 'rooms/' + r.id + '/'; if (!r.players[me.uid]) throw new Error('你不在這個房間'); if (m.status === 'waiting') { mpPatchReady(r.id, me.uid); return {}; } if (m.status !== 'finished') throw new Error('對局還沒有結束');
      var s = m.series || {}; if (s.done) { s = { games: 0, pts: {}, bo: m.bo || 1 }; o[p + 'meta/next'] = 0; } m.status = 'waiting'; o[p + 'meta/status'] = 'waiting'; o[p + 'state'] = null; o[p + 'actions'] = null; mpSeats(r).forEach(function (x) { var rd = x === me.uid || mpBot(x); r.players[x].ready = rd; o[p + 'players/' + x + '/ready'] = rd; }); mpPatch(mpIndex(r, o)); return {}; });
  },
  /** 等待中有人斷線太久：移出房間，房主斷線就換人 */
  mpCheck: function (b) { var me = mpMe(b); return withLock(function () { var r = mpLoad(b.room), o = {}, now = Date.now(); if (!r.players[me.uid] || r.meta.status !== 'waiting') return {}; var h = r.players[r.meta.hostUid];
    mpSeats(r).forEach(function (x) { var p = r.players[x]; if (p && !mpBot(x) && x !== me.uid && !mpOnline(p) && now - (p.off || 0) > MP_KEEP) mpOut(r, x, o); }); h = r.players[r.meta.hostUid]; if (!h || !mpOnline(h) && now - (h.off || 0) > 20000) { var nx = mpHumans(r).filter(function (x) { return mpOnline(r.players[x]); })[0]; if (nx) { r.meta.hostUid = nx; o['rooms/' + r.id + '/meta/hostUid'] = nx; mpIndex(r, o); } } if (Object.keys(o).length) mpPatch(o); return {}; }); },
  /** 可以邀請的人：好友、公會成員、同班同學 */
  mpPeople: function (b) {
    var me = mpMe(b), k = String(b.kind), N = [], B = socBlocks(); if (k === 'friend') N = socFriendRows().filter(function (f) { return f.st === '好友' && (f.a === me.name || f.b === me.name); }).map(function (f) { return f.a === me.name ? f.b : f.a; });
    else if (k === 'class') { if (me.cls) { var cm = clsOfAll(); N = Object.keys(cm).filter(function (n) { return cm[n] === me.cls; }); } } else if (k === 'guild') { var gid = mpGid(me.uid); if (gid) N = gdQuery(gdG(gid), { from: [{ collectionId: 'members' }], limit: 60 }).map(function (m) { return me.ctx.S[m._id]; }).filter(Boolean); } else throw new Error('請選擇好友、公會或班級');
    var on = mpFb('get', 'presence', undefined, '&shallow=true') || {}; N = N.filter(function (n, i) { return n !== me.name && N.indexOf(n) === i && !socBlocked(B, me.name, n); }).slice(0, 80); return { list: socProfiles(N, me.ctx).map(function (p) { return { uid: p.sid, n: cleanTxt(p.name, 16), ch: p.ch, on: on[p.sid] ? 2 : p.online ? 1 : 0 }; }).sort(function (x, y) { return y.on - x.on; }) };
  },
  mpInvite: function (b) {
    var me = mpMe(b, 1), r = mpLoad(b.room), t = String(b.uid || ''), n = me.ctx.S[t]; if (!r.players[me.uid] || r.meta.status !== 'waiting') throw new Error('現在不能邀請'); if (!n || t === me.uid) throw new Error('找不到這位玩家'); if (r.players[t]) throw new Error('對方已經在房間裡');
    if (socBlocked(socBlocks(), me.name, n)) throw new Error('沒辦法邀請這位玩家'); if (!mpFriend(me, n) && !(me.cls && socClass(n) === me.cls)) { var g = mpGid(me.uid); if (!g || mpGid(t) !== g) throw new Error('只能邀請好友、同公會成員或同班同學'); }
    var c = txCache(), k = 'mp_inv_' + me.uid + '_' + t; if (c && c.get(k)) throw new Error('剛剛邀請過了，請等一下'); if (c) c.put(k, '1', 20); var iv = mpInv({}, t, r, me.n, me.ch), key = Object.keys(iv)[0], o = iv[key]; mpPatch(iv);
    if (typeof ntPush === 'function') ntPush([t], { id: 'gi-' + key.split('/').pop(), t: 'game', s: me.uid, n: me.n, ch: me.ch, x: '邀請你一起玩「' + o.gn + '」', inv: key.split('/').pop(), room: o.room, g: o.g, gn: o.gn, c: o.c, m: o.m, exp: o.exp });
    return {};
  },
  /** 好友、公會、班級正在等人的房間 */
  mpRooms: function (b) { var me = mpMe(b), ix = mpGet('index') || {}, gid = null, F = socFriendRows(), out = []; Object.keys(ix).forEach(function (id) { var x = ix[id], w = ''; if (x.st !== 'waiting' || x.n >= x.max || !x.n && !x.tea) return; if (x.seats) { if (x.seats[me.uid]) w = 'class'; } else if (x.type === 'class') { if (me.cls && x.cls === me.cls) w = 'class'; } else if (x.type === 'guild') { if (gid === null) gid = mpGid(me.uid); if (gid && x.gid === gid) w = 'guild'; } else if (x.type === 'friend') { var f = socRel(F, me.name, me.ctx.S[x.host] || ''); if (f && f.st === '好友') w = 'friend'; } if (w) out.push({ room: id, g: x.g, n: x.n, max: x.max, hn: x.hn, hc: x.hc, type: w, tea: !!x.tea }); }); return { list: out.slice(0, 40) }; },
  /** 排行榜：只回傳角色名稱、頭像、積分 */
  mpRank: function (b) { var me = mpMe(b), g = String(b.g || 'gomoku'); mpGame(g); var gk = b.mode === 'ffa' ? g + '.ffa' : b.mode === 'team' ? g + '.team' : g, S = mpStaff(), L = rows('mps').filter(function (r) { return String(r[1]) === gk && !S[String(r[0])]; }).sort(function (x, y) { return y[4] - x[4]; }), my = 0; L.forEach(function (r, i) { if (String(r[0]) === me.name) my = i + 1; }); return { me: my, n: L.length, tier: MP_TIER, list: L.slice(0, 50).map(function (r, i) { return { r: i + 1, n: String(r[2]), ch: String(r[3]), p: +r[4], tier: mpTier(+r[4]), w: +r[5], l: +r[6], d: +r[7], me: String(r[0]) === me.name }; }) }; },
  /** 我的戰績與最近對局 */
  mpMine: function (b) { var me = mpMe(b), st = rows('mps').filter(function (r) { return String(r[0]) === me.name; }).map(function (r) { var O = parse(String(r[11])) || {}; return { g: String(r[1]), p: +r[4], tier: mpTier(+r[4]), w: +r[5], l: +r[6], d: +r[7], top: +r[8], n: +r[9], sec: +r[10], vs: Object.keys(O).map(function (k) { var x = O[k], n = me.ctx.S[k]; return { n: x.n, w: x.w, l: x.l, d: x.d, f: !!(n && mpFriend(me, n)) }; }).sort(function (x, y) { return y.w + y.l + y.d - x.w - x.l - x.d; }).slice(0, 20) }; });
    var sh = sheet('mpl'), last = sh.getLastRow(), from = Math.max(2, last - 799), v = last < 2 ? [] : sh.getRange(from, 1, last - from + 1, HEAD.mpl.length).getValues(), out = []; for (var i = v.length - 1; i >= 0 && out.length < 12; i--) { var P = parse(String(v[i][5])) || {}, X = parse(String(v[i][6])) || {}; if (!P[me.uid]) continue; out.push({ at: iso(v[i][1]), g: String(v[i][2]), vs: Object.keys(P).filter(function (k) { return k !== me.uid; }).map(function (k) { return P[k].n; }).join('、'), r: X.win ? (X.win === me.uid ? 'w' : 'l') : X.why === 'void' ? 'v' : 'd', why: X.why, c: (X.coin || {})[me.uid] || 0, p: (X.pts || {})[me.uid] || 0 }); } return { stats: st, recent: out }; }
};
function mpKV(k, v) { var o = {}; o[k] = v; return o; }
function mpStaff() { var S = {}; rows('user').forEach(function (r) { if (PERMS[r[4]]) S[String(r[0])] = 1; }); return S; }
function mpPatchReady(id, uid) { mpPatch(mpKV('rooms/' + id + '/players/' + uid + '/ready', true)); }
var MP_INV_MS = 180000; // 邀請 3 分鐘內有效
function mpInv(o, to, r, n, ch) { var t = Date.now(); o['invites/' + to + '/' + mpNewId()] = { n: n, ch: ch, room: r.id, g: r.meta.gameId, gn: (MP_GAMES[r.meta.gameId] || {}).name || '多人遊戲', type: r.meta.roomType, c: mpSeats(r).length, m: r.meta.maxPlayers || 2, at: t, exp: t + MP_INV_MS }; return o; }
function mpHostOf(b, me) { var r = mpLoad(b.room); if (r.meta.hostUid !== me.uid) throw new Error('只有房主可以這樣做'); if (r.meta.status !== 'waiting') throw new Error('對局已經開始'); return r; }
function mpEnter(me, r, code, inv) {
  var m = r.meta, o = {}; if (inv && /^[A-Za-z0-9]{8,24}$/.test(String(inv))) o['invites/' + me.uid + '/' + inv] = null; if (r.players[me.uid]) { mpFree(me, o, r.id); o['who/' + me.uid] = r.id; mpPatch(o); return { room: r.id, code: m.roomCode }; } mpGame(m.gameId, me);
  if (m.status !== 'waiting') throw new Error('這個房間的對局已經開始'); var no = mpCan(me, r, code); if (no) throw new Error(no);
  if (!m.teacher && !mpHumans(r).some(function (x) { return mpOnline(r.players[x]); }) && Date.now() - m.createdAt > 60000) { mpPatch(mpDrop(r, o)); throw new Error('房間裡的人已經離開，房間關閉了'); }
  if (mpSeats(r).length >= m.maxPlayers) throw new Error('房間已經滿了'); mpFree(me, o); var used = {}; mpSeats(r).forEach(function (x) { used[r.players[x].seat] = 1; }); var s = 0; while (used[s]) s++; r.players[me.uid] = mpSeat(me, s); if (m.mode === 'team') { var c = [0, 0]; mpSeats(r).forEach(function (x) { if (x !== me.uid) c[r.players[x].team || 0]++; }); r.players[me.uid].team = c[0] > c[1] ? 1 : 0; } if (!m.hostUid || !r.players[m.hostUid]) { m.hostUid = me.uid; o['rooms/' + r.id + '/meta/hostUid'] = me.uid; }
  o['rooms/' + r.id + '/players/' + me.uid] = r.players[me.uid]; o['who/' + me.uid] = r.id; mpPatch(mpIndex(r, o)); return { room: r.id, code: m.roomCode };
}
/* ---------- 結算 ---------- */
function mpActs(r) { var A = r.actions || {}, n = r.state && r.state.turn ? r.state.turn.n : 0, L = []; for (var i = 0; i < n; i++) L.push(A[i] || null); return L; }
function mpSettle(r, x) {
  var m = r.meta, ord = (r.state || {}).order || [], now = Date.now(); if (m.status === 'finished') return { over: true, result: (r.state || {}).result || null }; if (m.status !== 'playing') return { over: false };
  var saved = m.arenaVersion && typeof arenaReadMatch === 'function' ? arenaReadMatch(m.matchId) : null;
  var log = saved ? saved.result : mpFindLog(m.matchId), res, A = mpActs(r), st = r.state || {}, rule = { size: st.size || 15, team: st.team || null, bots: st.bots || {} }, S = MP_R[m.gameId].replay(ord, A, rule), sec = Math.max(0, Math.round((now - (m.startedAt || now)) / 1000)), quit = st.out || {}, p = 'rooms/' + r.id + '/', o = {};
  if (log) res = log; else {
    var win = '', why = '';
    if (S.bad) why = 'void'; else if (S.over) { win = S.win; why = S.why; }
    else if (x.close) why = 'void'; else if (m.paused && !x.leave && !x.resign) return { over: false, n: S.n }; else if (x.draw) why = 'agreed';
    else {
      var dead = {}; Object.keys(quit).forEach(function (k) { dead[k] = quit[k]; }); if (x.resign) dead[x.resign] = 'resign'; if (x.leave) dead[x.leave] = 'leave';
      ord.forEach(function (u) { if (!dead[u] && !mpBot(u) && !S.out[u]) { var pl = r.players[u]; if (!pl || !mpOnline(pl) && now - (pl.off || 0) > MP_KEEP) dead[u] = 'gone'; } });
      ord.forEach(function (u) { if (S.out[u]) dead[u] = 'timeout'; });
      var Q = Object.keys(dead); if (!Q.length) return { over: false, n: S.n };
      ord.forEach(function (u) { if (dead[u] && !quit[u]) { quit[u] = dead[u]; o[p + 'state/out/' + u] = dead[u]; o[p + 'players/' + u + '/conn'] = null; o['who/' + u] = null; r.players[u] = r.players[u] || {}; r.players[u].conn = null; } }); st.out = quit;
      var live = ord.filter(function (u) { return !S.out[u] && !dead[u]; });
      if (!live.length) why = 'void';
      else if (!MP_R[m.gameId].end(S, ord, rule.team, quit)) { mpPatch(o); return { over: false, n: S.n }; } // 有人出局但對局繼續：輪到他們的一律自動跳過，直到只剩一人或一隊
      else { win = S.win; why = dead[x.resign] ? 'resign' : dead[x.leave] ? 'leave' : 'gone'; }
    }
    res = mpPay(r, ord, S, win, why, sec, rule);
    if (m.arenaVersion && why !== 'void') { var ser = m.series || { games: 0, pts: {}, bo: m.bo || 1 }; ser.games++; (res.wins || []).forEach(function (u) { var t = rule.team ? 't' + rule.team[ord.indexOf(u)] : u; ser.pts[t] = (ser.pts[t] || 0) + 1; }); ser.bo = m.bo || 1; ser.done = Object.keys(ser.pts).some(function (k) { return ser.pts[k] > ser.bo / 2; }) || ser.games >= ser.bo; m.series = ser; res.series = ser; }
  }
  if (m.arenaVersion) { if (typeof arenaArchive !== 'function') throw new Error('競技場棋譜後端尚未部署，請更新星辰對戰競技場.gs'); arenaArchive(r, res); }
  m.status = 'finished'; o[p + 'meta/status'] = 'finished'; if (m.series) o[p + 'meta/series'] = m.series; o[p + 'state/result'] = res; if (x.leave) { r.players[x.leave].conn = null; mpOut(r, x.leave, o); if (o['rooms/' + r.id] === null) { mpPatch(o); return { over: true, result: res }; } } mpPatch(mpIndex(r, o)); return { over: true, result: res };
}
function mpFindLog(id) { var sh = sheet('mpl'), last = sh.getLastRow(); if (last < 2) return null; var from = Math.max(2, last - 499), v = sh.getRange(from, 1, last - from + 1, 7).getValues(); for (var i = v.length - 1; i >= 0; i--) if (String(v[i][0]) === id) return parse(String(v[i][6])); return null; } // 同一場只結算一次
function mpPay(r, ord, S, win, why, sec, rule) { // 寫戰績、發遊樂幣。先寫試算表再更新房間；中間斷掉時下次會讀到同一份結果，不會重複發
  var m = r.meta, ctx = socUsers(), res = { match: m.matchId, win: win, wins: S.wins && S.wins.length ? S.wins : (win ? [win] : []), team: S.team != null ? S.team : -1, why: why, coin: {}, pts: {}, n: S.stones, sec: sec, line: S.line || null }, P = {}, void_ = why === 'void', c = txCache(), st = {}, V = rows('mps'), sh = sheet('mps'), gk = mpStatKey(m, ord.length), T = rule && rule.team, bots = rule && rule.bots || {}, quit = (r.state || {}).out || {}, H = ord.filter(function (u) { return !bots[u]; }), real = S.stones >= 10 && sec >= 40 && H.length >= 2;
  ord.forEach(function (u) { var p = r.players[u] || {}, name = bots[u] ? '' : ctx.S[u] || '', i = -1; P[u] = { n: p.n || '玩家' }; V.forEach(function (v, k) { if (String(v[0]) === name && String(v[1]) === gk) i = k; }); var v = i >= 0 ? V[i] : [name, gk, '', '', 1000, 0, 0, 0, 1000, 0, 0, '{}', '']; st[u] = { name: name, row: i, v: v, p0: +v[4] || 1000, pl: p }; });
  if (!void_) ord.forEach(function (u) {
    var a = st[u]; if (!a.name) return; var mine = T ? res.wins.indexOf(u) >= 0 : res.wins.indexOf(u) >= 0, s = win ? (mine ? 1 : 0) : .5, dsum = 0, v = a.v.slice(), O = parse(String(v[11])) || {};
    var fo = H.filter(function (x) { return x !== u && !(T && T[ord.indexOf(x)] === T[ord.indexOf(u)]); });
    fo.forEach(function (f) { var z = st[f], sc = win ? (mine ? 1 : 0) : .5; dsum += real ? Math.round(24 * (sc - 1 / (1 + Math.pow(10, (z.p0 - a.p0) / 400)))) : 0; var k = O[f] || { w: 0, l: 0, d: 0 }; k.n = P[f].n; k[sc === 1 ? 'w' : sc === 0 ? 'l' : 'd']++; k.at = Date.now(); O[f] = k; });
    if (fo.length) dsum = Math.round(dsum / fo.length);
    v[0] = safe(a.name); v[2] = safe(a.pl.n || v[2]); v[3] = a.pl.ch || v[3]; v[4] = Math.max(0, a.p0 + dsum); v[s === 1 ? 5 : s === 0 ? 6 : 7]++; v[8] = Math.max(+v[8] || 0, v[4]); v[9]++; v[10] = (+v[10] || 0) + sec; var ks = Object.keys(O); if (ks.length > 60) delete O[ks.sort(function (x, y) { return O[x].at - O[y].at; })[0]]; v[11] = JSON.stringify(O); v[12] = new Date(); a.w = v; res.pts[u] = dsum;
    var q = findUser(a.name), rl = q && !PERMS[q.role] ? pkRule(q) : null; if (!rl) return; var w = pkRow(a.name), key = 'mp_pair_' + asgDay() + '_' + H.slice().sort().join('_'), t = c ? +c.get(key) || 0 : 0, dq = s === 0 && (quit[u] === 'leave' || quit[u] === 'gone' || quit[u] === 'timeout'), n = real && rl.reward && t < MP_PAIR && !dq ? Math.max(0, Math.min(MP_COIN[s === 1 ? 'win' : s === 0 ? 'lose' : 'draw'], PK_DAY - w.got)) : 0;
    w.sec += sec; w.coin += n; w.sum += n; w.got += n; if (!w.cn) w.cn = a.pl.n || ''; if (!w.ch) w.ch = a.pl.ch || ''; a.pk = w; res.coin[u] = n;
  });
  sheet('mpl').appendRow([m.matchId, new Date(), gk, m.roomType, safe(m.cls || ''), JSON.stringify(P), JSON.stringify(res), S.stones, sec, why, mpActs(r).map(function (a) { return a ? a.m === 'pass' ? '-' : a.m : '?'; }).join(',')]); var n = sheet('mpl').getLastRow() - 1; if (n > MP_LOG_MAX) sheet('mpl').deleteRows(2, 1000);
  ord.forEach(function (u) { var a = st[u]; if (a.w) { if (a.row >= 0) { var all = sh.getDataRange().getValues(); for (var i = 1; i < all.length; i++) if (String(all[i][0]) === a.name && String(all[i][1]) === gk) { sh.getRange(i + 1, 1, 1, a.w.length).setValues([a.w]); break; } } else sh.appendRow(a.w); } if (a.pk) pkPut(a.pk); });
  if (c && real && !void_) { var k = 'mp_pair_' + asgDay() + '_' + H.slice().sort().join('_'); c.put(k, String((+c.get(k) || 0) + 1), 21600); } return res;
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
