/* 單字打地鼠：單字來自網站題庫 WORDBANK */
ZPark.define('whack', {
  imgs: ['bg', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6'],
  create: function (z) {
    if (typeof WORDBANK === 'undefined' || !WORDBANK.length) throw new Error('單字題庫沒有載入');
    var zh = function (w) { return w.s[0][1]; }, L = WORDBANK.filter(function (w) { return w.spell && w.ans.length >= 2 && w.ans.length <= 11 && w.s && w.s[0] && zh(w).length <= 8 && (w.lv === 'elem') === (z.mode === 'e'); }), TOT = 60, combo = 0, max = 0, sc = 0, good = 0, bad = [], q = null, H = [], left = 0, hot = false;
    var w = z.el('div', 'gw-w', '<div class="gw-q" role="status"><small>找出</small><b></b></div><div class="gw-g">' + Array(10).join('<button type="button" class="gw-h"><i class="d"></i><span class="gw-m"><img alt=""><b></b></span><i class="g"></i></button>') + '</div>'); z.bg('bg'); z.stage.appendChild(w);
    w.querySelectorAll('.gw-h').forEach(function (b, i) { H.push({ b: b, m: b.querySelector('.gw-m'), im: b.querySelector('img'), t: b.querySelector('b'), w: null }); b.addEventListener('pointerdown', z.guard(function (e) { e.preventDefault(); hit(i); })); });
    function hud() { z.hud('<span>剩 ' + Math.max(0, Math.ceil(TOT - z.time())) + ' 秒</span><span class="' + (combo > 2 ? 'gw-c' : '') + '">連擊 ' + combo + '</span>'); }
    function ask() {
      var n = z.time() > 35 ? 5 : z.time() > 15 ? 4 : 3, a = z.pick(L), S = [a], k = 0; while (S.length < n && k++ < 200) { var x = z.pick(L); if (S.every(function (y) { return y.ans !== x.ans && zh(y) !== zh(x) && zh(x).indexOf(zh(a)) < 0 && zh(a).indexOf(zh(x)) < 0; })) S.push(x); }
      var P = pkShuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], z.rand), M = pkShuffle([1, 2, 3, 4, 5, 6], z.rand); q = a; w.querySelector('.gw-q b').textContent = zh(a);
      H.forEach(function (h) { h.w = null; h.b.className = 'gw-h'; }); S.forEach(function (x, i) { var h = H[P[i]]; h.w = x; h.im.src = z.img['m' + M[i]].src; h.t.textContent = x.ans; h.t.className = x.ans.length > 7 ? 's' : ''; h.b.className = 'gw-h up'; }); left = Math.max(2.6, 5 - z.time() / 28); hot = true;
    }
    function next(s) { hot = false; z.after(s, function () { H.forEach(function (h) { h.b.classList.remove('up'); h.w = null; }); z.after(.16, function () { if (z.playing()) ask(); }); }); }
    function hit(i) {
      var h = H[i]; if (!z.playing() || !hot || !h || !h.w) return;
      if (h.w === q) { combo++; good++; max = Math.max(max, combo); sc += 10 + Math.min(combo - 1, 5) * 2; h.b.classList.add('ok'); z.sfx('good'); next(.3); }
      else { combo = 0; sc = Math.max(0, sc - 5); h.b.classList.add('no'); h.w = null; if (bad.indexOf(q) < 0) bad.push(q); z.sfx('bad'); } z.score(sc); hud();
    }
    z.onKey(function (k) { if (/[1-9]/.test(k)) hit(k - 1); }); ask(); hud();
    z.tick(function (dt) {
      if (!z.playing()) return; hud(); if (z.time() >= TOT) { hot = false; return z.over({ win: good >= 10, extra: '<p><b>答對 ' + good + ' 題，最高連擊 ' + max + '</b></p>' + (bad.length ? '<p>再看一次這些單字：</p><ul class="gw-r">' + bad.slice(0, 20).map(function (x) { return '<li><b>' + z.esc(x.ans) + '</b> ' + z.esc(zh(x)) + '</li>'; }).join('') + '</ul>' : '<p>沒有答錯，太厲害了！</p>') }); }
      if (hot && (left -= dt) <= 0) { combo = 0; if (bad.indexOf(q) < 0) bad.push(q); H.forEach(function (h) { if (h.w === q) h.b.classList.add('sh'); }); z.sfx('bounce'); next(.7); }
    }); return {};
  }
});
