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
