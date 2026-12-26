/* 暗影探測（踩地雷）：規則（遊戲和雲端共用） */
PK_R.mines = {
  size: 2, pace: 0.02, M: { a: [8, 8, 8, 500, 60, 150], b: [10, 10, 15, 1200, 150, 320], c: [10, 14, 28, 2600, 300, 600] }, // 寬、高、數量、分數、三星秒數、二星秒數
  init: function (seed, mode) { var m = this.M[mode]; if (!m) return null; return { w: m[0], h: m[1], k: m[2], m: m, seed: seed, mine: null, num: null, open: {}, n: 0, dead: -1, win: false, last: [] }; },
  nb: function (S, i) { var x = i % S.w, y = (i - x) / S.w, o = [], a, b; for (b = -1; b < 2; b++) for (a = -1; a < 2; a++) if ((a || b) && x + a >= 0 && x + a < S.w && y + b >= 0 && y + b < S.h) o.push((y + b) * S.w + x + a); return o; },
  lay: function (S, f) { // 第一下之後才放：最多試 80 次，找一個不用猜就能解的盤面
    var r = pkRng(S.seed), T = this, N = S.w * S.h, keep = {}; keep[f] = 1; T.nb(S, f).forEach(function (j) { keep[j] = 1; });
    for (var t = 0; t < 80; t++) {
      var c = [], i; for (i = 0; i < N; i++) if (!keep[i]) c.push(i); pkShuffle(c, r); S.mine = {}; c.slice(0, S.k).forEach(function (j) { S.mine[j] = 1; });
      S.num = []; for (i = 0; i < N; i++) S.num.push(T.nb(S, i).filter(function (j) { return S.mine[j]; }).length);
      if (T.solve(S, f)) { S.fair = 1; return; }
    }
  },
  flood: function (S, i, open) { var q = [i], o = []; while (q.length) { var c = q.pop(); if (open[c]) continue; open[c] = 1; o.push(c); if (!S.num[c]) this.nb(S, c).forEach(function (j) { if (!open[j]) q.push(j); }); } return o; },
  solve: function (S, f) { // 只用邏輯能不能解完
    var T = this, open = {}, flag = {}, N = S.w * S.h, go = true, i; T.flood(S, f, open);
    while (go) {
      go = false; var L = [];
      for (i = 0; i < N; i++) if (open[i] && S.num[i]) { var u = [], n = S.num[i]; T.nb(S, i).forEach(function (j) { if (flag[j]) n--; else if (!open[j]) u.push(j); }); if (!u.length) continue;
        if (n === 0) { u.forEach(function (j) { T.flood(S, j, open); }); go = true; } else if (n === u.length) { u.forEach(function (j) { flag[j] = 1; }); go = true; } else L.push([u, n, i]); }
      if (go) continue;
      for (var a = 0; a < L.length && !go; a++) for (var b = 0; b < L.length && !go; b++) { if (a === b || L[a][0].length >= L[b][0].length || Math.abs(L[a][2] - L[b][2]) > S.w * 2 + 2) continue;
        if (!L[a][0].every(function (j) { return L[b][0].indexOf(j) >= 0; })) continue; var d = L[b][0].filter(function (j) { return L[a][0].indexOf(j) < 0; }), k = L[b][1] - L[a][1];
        if (k === 0) { d.forEach(function (j) { T.flood(S, j, open); }); go = true; } else if (k === d.length) { d.forEach(function (j) { flag[j] = 1; }); go = true; } }
    }
    return Object.keys(open).length === N - S.k;
  },
  step: function (S, c) {
    var i = parseInt(c, 36); if (!(i >= 0 && i < S.w * S.h) || S.open[i] || S.dead >= 0 || S.win) return false;
    if (!S.mine) this.lay(S, i); if (S.mine[i]) { S.dead = i; S.last = []; return true; }
    S.last = this.flood(S, i, S.open); S.n += S.last.length; S.win = S.n === S.w * S.h - S.k; return true;
  },
  end: function (S, dur) { var m = S.m, p = S.n / (S.w * S.h - S.k); return { win: S.win, score: S.win ? Math.max(Math.round(m[3] * 0.5), Math.round(m[3] - dur * m[3] / 1200)) : Math.floor(m[3] * 0.2 * p), stars: !S.win ? 0 : dur <= m[4] ? 3 : dur <= m[5] ? 2 : 1 }; }
};
