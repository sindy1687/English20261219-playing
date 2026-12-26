/* 星辰合成：畫面與操作（規則在 rules.js） */
ZPark.define('merge', {
  imgs: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10', 't11', 'bg'],
  create: function (z) {
    var P = PK_R.merge, S = P.init(z.seed, z.mode), N0 = S.n, log = '', box = z.el('div', 'gm-w s' + N0), T = {}, lock = 0; z.bg('bg'); z.stage.appendChild(box);
    box.innerHTML = '<div class="gm-b">' + Array(N0 * N0 + 1).join('<i></i>') + '<div class="gm-l"></div></div><div class="gm-n"></div>'; var L = box.querySelector('.gm-l');
    function put(e, i) { e.style.transform = 'translate(' + i % N0 * 100 + '%,' + Math.floor(i / N0) * 100 + '%)'; }
    function tile(i, v, c) { var k = Math.min(v, 11), e = z.el('div', 'gm-t v' + k, '<span class="' + c + '"><img alt="" src="' + z.img['t' + k].src + '"><b>' + Math.pow(2, v) + '</b></span>'); put(e, i); L.appendChild(e); return e; }
    function next() { var h = ''; for (var i = 1; i <= 11; i++) h += '<span class="' + (i <= S.top ? 'on' : '') + '"><img alt="" src="' + z.img['t' + i].src + '"></span>'; box.querySelector('.gm-n').innerHTML = h; }
    S.b.forEach(function (v, i) { if (v) T[i] = tile(i, v, 'new'); }); next(); z.log(function () { return log; });
    function go(d) {
      if (!z.playing() || lock) return; var m = { left: 'L', right: 'R', up: 'U', down: 'D' }[d]; if (!m) return; var top = S.top, sc = S.sc; if (!P.step(S, m)) return z.sfx('bounce'); log += m; lock = 1; z.sfx('move');
      var N = {}, dead = []; S.mv.forEach(function (x) { var e = T[x[0]]; put(e, x[1]); if (N[x[1]]) dead.push(e, N[x[1]], x[1]); else N[x[1]] = e; }); T = N;
      z.after(.11, function () {
        for (var i = 0; i < dead.length; i += 3) { dead[i].remove(); dead[i + 1].remove(); T[dead[i + 2]] = tile(dead[i + 2], S.b[dead[i + 2]], 'pop'); } if (dead.length) z.sfx('merge');
        S.nw.forEach(function (i) { T[i] = tile(i, S.b[i], 'new'); }); z.score(S.sc * S.mul); if (S.sc > sc && S.top > top) { next(); z.sfx('power'); } lock = 0;
        if (P.stuck(S)) { box.classList.add('end'); z.over({ log: log }); }
      });
    }
    z.onKey(go); z.swipe(z.stage, go); return {};
  }
});
