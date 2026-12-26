/* 星辰合成：規則（遊戲和雲端共用） */
PK_R.merge = {
  size: 1, pace: 0.05,
  M: { e: [5, 1, 0.5], n: [4, 1, 1], h: [4, 2, 1.6] }, // 棋盤邊長、每次出現幾顆、分數倍率
  init: function (seed, mode) { var m = this.M[mode]; if (!m) return null; var S = { n: m[0], add: m[1], mul: m[2], b: [], sc: 0, r: pkRng(seed), mv: [], nw: [], top: 0 }; for (var i = 0; i < S.n * S.n; i++) S.b.push(0); this.spawn(S); this.spawn(S); return S; },
  spawn: function (S) { var e = []; S.b.forEach(function (x, i) { if (!x) e.push(i); }); if (!e.length) return; var k = e[Math.floor(S.r() * e.length)]; S.nw.push(k); S.b[k] = S.r() < 0.9 ? 1 : 2; S.top = Math.max(S.top, S.b[k]); },
  slide: function (b, m, n) { // 回傳推完的盤面、得分、每個方塊的移動
    var o = [], sc = 0, mv = [], ch = false, i, k; for (i = 0; i < n * n; i++) o.push(0);
    for (i = 0; i < n; i++) {
      var at = -1, last = 0;
      for (k = 0; k < n; k++) {
        var from = m === 'L' ? i * n + k : m === 'R' ? i * n + n - 1 - k : m === 'U' ? k * n + i : (n - 1 - k) * n + i, v = b[from]; if (!v) continue;
        var pos = function (q) { return m === 'L' ? i * n + q : m === 'R' ? i * n + n - 1 - q : m === 'U' ? q * n + i : (n - 1 - q) * n + i; }, to, mg = 0;
        if (last === v) { to = pos(at); o[to] = v + 1; sc += Math.pow(2, v + 1); last = 0; mg = 1; } else { at++; to = pos(at); o[to] = v; last = v; }
        mv.push([from, to, v, mg]); if (from !== to || mg) ch = true;
      }
    }
    return { b: o, sc: sc, mv: mv, ch: ch };
  },
  step: function (S, m) { if ('LRUD'.indexOf(m) < 0) return false; var x = this.slide(S.b, m, S.n); if (!x.ch) return false; S.b = x.b; S.sc += x.sc; S.mv = x.mv; S.top = Math.max.apply(null, S.b); S.nw = []; for (var i = 0; i < S.add; i++) this.spawn(S); return true; },
  stuck: function (S) { var t = this; return !['L', 'R', 'U', 'D'].some(function (m) { return t.slide(S.b, m, S.n).ch; }); },
  end: function (S) { return { score: Math.floor(S.sc * S.mul), win: S.top >= 11 }; }
};
