/* 暗影探測：畫面與操作（規則在 rules.js） */
ZPark.define('mines', {
  imgs: ['bg', 'mine', 'flag'],
  create: function (z) {
    var P = PK_R.mines, S = P.init(z.seed, z.mode), log = '', F = {}, nf = 0, C = [], mode = 0, cur = -1, w = z.el('div', 'gn-w'); z.bg('bg'); z.stage.appendChild(w); w.style.setProperty('--c', S.w); w.style.setProperty('--r', S.h);
    w.innerHTML = '<div class="gn-b"></div><div class="gn-m"><button type="button" data-m="0" class="on">翻開</button><button type="button" data-m="1"><img alt="" src="' + z.img.flag.src + '">盾牌</button></div>'; var B = w.querySelector('.gn-b');
    w.querySelector('.gn-m').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; mode = +b.dataset.m; w.querySelectorAll('.gn-m button').forEach(function (x) { x.classList.toggle('on', x === b); }); z.sfx('click'); });
    for (var i = 0; i < S.w * S.h; i++) { var e = z.el('i', 'gn-c' + ((i % S.w + Math.floor(i / S.w)) % 2 ? ' o' : '')); e.dataset.i = i; B.appendChild(e); C.push(e); }
    function hud() { z.hud('<span>剩下 ' + (S.k - nf) + ' 隻</span><span>' + Math.floor(z.time()) + ' 秒</span>'); } hud(); z.tick(function () { if (z.playing()) hud(); }); z.log(function () { return log; });
    function flag(i) { if (!z.playing() || S.open[i]) return; if (F[i]) { delete F[i]; nf--; C[i].innerHTML = ''; } else { F[i] = 1; nf++; C[i].innerHTML = '<img alt="" src="' + z.img.flag.src + '">'; } z.sfx('flip'); hud(); }
    function dig(i) {
      if (!z.playing() || F[i]) return; var c = ('0' + i.toString(36)).slice(-2);
      if (S.open[i]) { // 點數字：周圍盾牌數量剛好時，自動翻開其他格
        var nb = P.nb(S, i); if (S.num[i] && nb.filter(function (j) { return F[j]; }).length === S.num[i]) nb.forEach(function (j) { if (!F[j] && !S.open[j]) dig(j); }); return;
      }
      if (!P.step(S, c)) return; log += c; if (S.dead >= 0) return boom(i);
      S.last.forEach(function (j) { if (F[j]) { delete F[j]; nf--; } var e = C[j], n = S.num[j]; e.className += ' up n' + n; e.innerHTML = n ? '<b>' + n + '</b>' : ''; }); z.sfx(S.last.length > 4 ? 'star' : 'pop'); z.score(S.n); hud(); if (S.win) { Object.keys(S.mine).forEach(function (j) { C[j].innerHTML = '<img alt="" src="' + z.img.flag.src + '">'; }); z.over({ win: 1, log: log }); }
    }
    function boom(i) { Object.keys(S.mine).forEach(function (j) { C[j].innerHTML = '<img alt="" src="' + z.img.mine.src + '">'; C[j].classList.add('mk'); }); C[i].classList.add('bm'); z.sfx('hurt'); z.over({ log: log }); }
    var hold = 0, down = -1, held = false; function at(e) { var c = e.target.closest('.gn-c'); return c ? +c.dataset.i : -1; }
    B.addEventListener('contextmenu', z.guard(function (e) { e.preventDefault(); if (held) return; var i = at(e); if (i >= 0) flag(i); }));
    B.addEventListener('pointerdown', z.guard(function (e) { if (e.button) return; down = at(e); held = false; clearTimeout(hold); if (e.pointerType !== 'mouse' && down >= 0) hold = setTimeout(z.guard(function () { held = true; flag(down); if (navigator.vibrate) navigator.vibrate(20); }), 380); }));
    B.addEventListener('pointerup', z.guard(function (e) { clearTimeout(hold); var i = at(e); if (!e.button && !held && i >= 0 && i === down) { if (mode && !S.open[i]) flag(i); else dig(i); } down = -1; setTimeout(function () { held = false; }, 60); })); B.addEventListener('pointercancel', function () { clearTimeout(hold); down = -1; });
    z.onKey(function (k) { if (k === 'a' && cur >= 0) return dig(cur); if (k === 'b' && cur >= 0) return flag(cur); var d = { left: -1, right: 1, up: -S.w, down: S.w }[k]; if (!d) return; if (getComputedStyle(B).gridAutoFlow === 'column') d = { left: -S.w, right: S.w, up: -1, down: 1 }[k]; cur = cur < 0 ? 0 : z.clamp(cur + d, 0, C.length - 1); C.forEach(function (e, i) { e.classList.toggle('cur', i === cur); }); });
    return { destroy: function () { clearTimeout(hold); } };
  }
});
