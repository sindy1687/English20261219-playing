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
