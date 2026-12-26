/* 寶箱歸位（推箱子）：規則與關卡（遊戲和雲端共用）
 * L：[最少步數, 地圖]；# 牆　$ 寶箱　. 魔法陣　@ 玩家　* 寶箱在陣上　+ 玩家在陣上。最少步數是用搜尋算出來的，每一關都保證有解。 */
PK_R.sokoban = {
  size: 1, pace: 0.02,
  L: [
    [10,"######/#   .#/#  #@#/#  $ #/#    #/######"],
    [18,"#######/#.#  ##/#   $ #/# $   #/#@  #.#/#######"],
    [26,"#######/#    .#/##$.  #/# @#  #/# $   #/# #   #/#######"],
    [34,"#######/#@ #.##/##$  .#/##    #/# $  ##/#     #/#######"],
    [42,"#######/# ##  #/# $  .#/#    $#/#  ## #/#   .@#/#######"],
    [50,"#######/#. # ##/#$  $ #/#  #. #/#     #/#    @#/#######"],
    [56,"########/#.   $ #/#  $#  #/##$   .#/##  #  #/#@  # .#/########"],
    [64,"########/#+# #  #/#.# #  #/# #  $$#/#    $.#/#      #/########"],
    [74,"########/# .    #/#  $ $##/##$## @#/#.  #  #/# #.   #/########"],
    [85,"########/#   ##@#/# #  $ #/# # # ##/# .$$. #/# .   ##/########"],
    [96,"########/#  .$  #/##  $  #/##.# $ #/#  . ###/#     @#/########"],
    [105,"########/###  . #/##  #  #/#  . $ #/#  $#$ #/###  +##/########"]
  ],
  init: function (seed, mode) {
    var l = this.L[+mode - 1]; if (!l) return null; var g = l[1].split('/'), S = { w: g[0].length, h: g.length, par: l[0], lv: +mode, wall: {}, goal: {}, box: [], p: 0, n: 0, win: false, push: null };
    g.join('').split('').forEach(function (c, i) { if (c === '#') S.wall[i] = 1; if ('.*+'.indexOf(c) >= 0) S.goal[i] = 1; if ('$*'.indexOf(c) >= 0) S.box.push(i); if ('@+'.indexOf(c) >= 0) S.p = i; });
    S.done = this.done; return S;
  },
  done: function () { var S = this; return S.box.every(function (i) { return S.goal[i]; }); },
  step: function (S, m) {
    if (S.win) return false; var d = { L: -1, R: 1, U: -S.w, D: S.w }[m], t = S.p + d, k; if (!d || S.wall[t]) return false; k = S.box.indexOf(t); S.push = null;
    if (k >= 0) { if (S.wall[t + d] || S.box.indexOf(t + d) >= 0) return false; S.box[k] = t + d; S.push = k; }
    S.p = t; S.n++; S.win = S.done(); return true;
  },
  end: function (S) { return { win: S.win, score: S.win ? S.lv * 20 + Math.round(100 * Math.min(1, S.par / S.n)) : 0, stars: !S.win ? 0 : S.n <= S.par * 1.15 ? 3 : S.n <= S.par * 1.6 ? 2 : 1 }; }
};
