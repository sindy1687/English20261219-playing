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
