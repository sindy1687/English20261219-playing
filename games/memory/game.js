/* 單字翻翻牌：畫面與操作（規則在 rules.js、單字在 words.js） */
ZPark.define('memory', {
  imgs: ['bg', 'back'], load: function (js) { return js('words.js'); },
  create: function (z) {
    var P = PK_R.memory, S = P.init(z.seed, z.mode), log = '', n = S.d.length, box = z.el('div', 'gy-b n' + n), C = [], lock = 0, cur = -1; z.bg('bg'); z.stage.appendChild(box);
    S.d.forEach(function (v, i) { var w = PK_WORDS[S.w[v >> 1]], b = z.el('button', 'gy-c', '<span class="gy-i"><i class="k"><img alt="" src="' + z.img.back.src + '"></i><i class="f' + (v & 1 ? ' w' : '') + '">' + (v & 1 ? '<b>' + w[0] + '</b>' : '<img alt="" src="games/memory/img/w-' + w[0] + '.webp">') + '</i></span>'); b.type = 'button'; b.setAttribute('aria-label', '第 ' + (i + 1) + ' 張牌'); b.addEventListener('click', z.guard(function () { flip(i); })); box.appendChild(b); C.push(b); });
    function hud() { z.hud('<span>配對 ' + S.got + ' / ' + S.n + '</span><span>翻錯 ' + S.miss + '</span>'); } hud(); z.log(function () { return log; });
    function say(w) { try { if (!window.speechSynthesis) return; var u = new SpeechSynthesisUtterance(w); u.lang = 'en-US'; u.rate = .9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } }
    function flip(i) {
      if (!z.playing() || lock || !P.step(S, P.K[i])) return; log += P.K[i]; C[i].classList.add('up'); z.sfx('flip'); var L = S.last; if (!L) return;
      var w = PK_WORDS[S.w[S.d[i] >> 1]]; lock = 1;
      if (L[2]) z.after(.35, function () { [L[0], L[1]].forEach(function (k) { C[k].classList.add('ok'); C[k].querySelector('.f').insertAdjacentHTML('beforeend', '<small>' + (S.d[k] & 1 ? w[1] : w[0]) + '</small>'); }); z.sfx('good'); say(w[0]); z.score(S.got * 10); hud(); lock = 0; if (S.got === S.n) z.over({ win: 1, log: log }); });
      else z.after(.9, function () { C[L[0]].classList.remove('up'); C[L[1]].classList.remove('up'); hud(); lock = 0; });
    }
    z.onKey(function (k) { var c = Math.round(box.clientWidth / C[0].offsetWidth); if (k === 'a') { if (cur >= 0) flip(cur); return; } var d = { left: -1, right: 1, up: -c, down: c }[k]; if (!d) return; cur = cur < 0 ? 0 : z.clamp(cur + d, 0, n - 1); C.forEach(function (e, i) { e.classList.toggle('cur', i === cur); }); }); return {};
  }
});
