/* 單字翻翻牌：規則（遊戲和雲端共用） */
PK_R.memory = {
  size: 1, pace: 0.2, N: 48, M: { a: [6, 500], b: [8, 800], c: [10, 1200], d: [15, 2200] }, K: 'abcdefghijklmnopqrstuvwxyz0123456789',
  init: function (seed, mode) {
    var m = this.M[mode], r = pkRng(seed), w = [], d = [], i; if (!m) return null;
    for (i = 0; i < this.N; i++) w.push(i); pkShuffle(w, r); w = w.slice(0, m[0]);
    for (i = 0; i < m[0] * 2; i++) d.push(i); pkShuffle(d, r); // d：偶數是圖、奇數是字，÷2 是第幾個單字
    return { w: w, d: d, ok: {}, n: m[0], base: m[1], got: 0, miss: 0, open: -1, last: null };
  },
  step: function (S, c) {
    var i = this.K.indexOf(c); if (i < 0 || i >= S.d.length || S.ok[i] || S.open === i) return false;
    if (S.open < 0) { S.open = i; S.last = null; return true; }
    var a = S.open, hit = (S.d[a] >> 1) === (S.d[i] >> 1); S.open = -1; S.last = [a, i, hit]; if (hit) { S.ok[a] = S.ok[i] = 1; S.got++; } else S.miss++; return true;
  },
  end: function (S, dur) { var w = S.got === S.n; return { win: w, score: w ? Math.max(Math.round(S.base * 0.3), Math.round(S.base - S.miss * S.base * 0.02 - dur * 2)) : 0, stars: !w ? 0 : S.miss <= S.n * 0.8 ? 3 : S.miss <= S.n * 1.6 ? 2 : 1 }; }
};
