/* 魔法連連看：畫面與操作（規則在 rules.js） */
ZPark.define('link', {
  imgs: ['bg', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10', 'k11', 'k12', 'k13', 'k14', 'k15', 'k16', 'k17', 'k18', 'k19', 'k20'],
  create: function (z) {
    var P = PK_R.link, S = P.init(z.seed, z.mode), log = '', land = z.stage.clientWidth > z.stage.clientHeight && S.h !== S.w, C = 60, M = 44, cw = land ? S.h : S.w, ch = land ? S.w : S.h, W = cw * C + M * 2, H = ch * C + M * 2 + 8;
    var V = z.canvas({ w: [W, W], h: [H, H] }), F = z.parts(), sel = -1, cur = -1, line = null, gone = [], fall = {}, hint = null, bad = 0, badAt = [], mix = 0, LIM = 600; z.bg('bg'); z.log(function () { return log; }); z.score(0);
    function xy(x, y) { return land ? [M + y * C + C / 2, M + x * C + C / 2] : [M + x * C + C / 2, M + y * C + C / 2]; } function pos(i) { var x = i % S.w; return xy(x, (i - x) / S.w); } function b36(i) { return ('0' + i.toString(36)).slice(-2); }
    function hud() { z.hud('<span>剩 ' + (S.tot - S.n) + ' 對</span><span>' + Math.floor(z.time()) + ' 秒</span>'); } hud();
    z.pad({ always: true, bar: true, btn: [{ k: 'b', t: '提示', n: '提示一對' }] }); function btn() { var e = z.padEl.querySelector('.b-b'), n = P.HINT - S.hint; if (e) { e.innerHTML = '提示（剩 ' + n + '）'; e.disabled = !n; } } btn();
    function show() { if (hint || S.win || !P.step(S, 'zzzz')) return; log += 'zzzz'; hint = P.find(S); sel = -1; z.sfx('power'); btn(); }
    function tap(i) {
      if (!z.playing() || i < 0 || !S.b[i]) return; if (sel < 0 || sel === i) { sel = sel === i ? -1 : i; return z.sfx('flip'); } var c = b36(sel) + b36(i), k = S.b[i], same = S.b[sel] === k, a = pos(sel), b = pos(i);
      if (!P.step(S, c)) { if (same) { bad = .4; badAt = [sel, i]; z.sfx('bad'); F.text((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, '繞不過去', '#ffb0b8'); sel = -1; } else { sel = i; z.sfx('flip'); } return; }
      log += c; hint = null; line = { p: S.path.map(function (q) { var o = xy(q[0], q[1]); return [z.clamp(o[0], 16, W - 16), z.clamp(o[1], 16, H - 16)]; }), t: .38 }; gone.push([a[0], a[1], k, .3], [b[0], b[1], k, .3]); F.burst(a[0], a[1], '#ffd75e', 9); F.burst(b[0], b[1], '#ffd75e', 9); z.sfx(S.n % 5 ? 'coin' : 'star'); sel = -1; z.score(S.n * 10); fall = {}; if (S.mv && !S.mixed) for (var q in S.mv) fall[q] = S.mv[q] * C;
      if (S.mixed) { mix = 1.3; z.sfx('nova'); } hud(); if (S.win) z.over({ win: 1, log: log });
    }
    z.onPtr(function (t, x, y) { if (t !== 'down') return; var a = Math.floor((x - M) / C), b = Math.floor((y - M) / C); if (a < 0 || b < 0 || a >= cw || b >= ch) return; cur = -1; tap(land ? a * S.w + b : b * S.w + a); });
    z.onKey(function (k) { if (k === 'b') return show(); if (k === 'a') return tap(cur); var d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[k]; if (!d) return; if (land) d = [d[1], d[0]]; if (cur < 0) { cur = 0; return; } var x = (cur % S.w + d[0] + S.w) % S.w, y = (Math.floor(cur / S.w) + d[1] + S.h) % S.h; cur = y * S.w + x; });
    z.loop(function (dt) {
      F.update(dt); bad = Math.max(0, bad - dt); mix = Math.max(0, mix - dt); if (line && (line.t -= dt) <= 0) line = null; gone = gone.filter(function (o) { return (o[3] -= dt) > 0; }); for (var i in fall) if ((fall[i] -= 520 * dt) <= 0) delete fall[i];
      if (z.done()) return; hud(); if (z.time() > LIM) z.over({ log: log, extra: '時間到，下次再快一點！' });
    }, function (g) {
      g.fillStyle = 'rgba(255,248,232,.93)'; g.strokeStyle = '#d9b56a'; g.lineWidth = 5; rr(g, 4, 4, W - 8, H - 8, 22); g.fill(); g.stroke(); var t = z.time();
      for (var i = 0; i < S.b.length; i++) { var k = S.b[i]; if (!k) continue; var p = pos(i), x = p[0], y = p[1], hot = sel === i, tip = hint && hint.indexOf(i) >= 0; if (fall[i]) { if (land) x -= fall[i]; else y -= fall[i]; } if (bad && badAt.indexOf(i) >= 0) x += Math.sin(t * 60) * 4; if (hot) y -= 3;
        g.fillStyle = hot ? '#a9762c' : '#c5b0dd'; rr(g, x - 27, y - 24, 54, 54, 12); g.fill(); g.fillStyle = hot ? '#fff0b8' : tip ? (Math.sin(t * 8) > 0 ? '#d8ffd0' : '#fff') : '#ffffff'; rr(g, x - 27, y - 28, 54, 54, 12); g.fill(); g.lineWidth = hot || tip || cur === i ? 4 : 1.5; g.strokeStyle = hot ? '#f0a020' : tip ? '#35b04a' : cur === i ? '#7c3aed' : '#d8c8ea'; g.stroke(); pic(g, k, x, y - 1, 44); }
      gone.forEach(function (o) { g.globalAlpha = o[3] / .3; pic(g, o[2], o[0], o[1], 44 * (1.5 - o[3])); g.globalAlpha = 1; });
      if (line) { g.lineJoin = g.lineCap = 'round'; [[13, 'rgba(255,190,60,.45)'], [5, '#ff9d1c'], [2, '#fff']].forEach(function (s) { g.globalAlpha = Math.min(1, line.t * 5); g.lineWidth = s[0]; g.strokeStyle = s[1]; g.beginPath(); line.p.forEach(function (q, n) { if (n) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); }); g.globalAlpha = 1; }
      F.draw(g); if (mix) z.text(g, '沒有能連的了，重新洗牌！', W / 2, H / 2, 26, '#ffe08a');
    });
    function pic(g, k, x, y, s) { var im = z.img['k' + k]; z.sprite(g, im, x, y, Math.min(s, s * im.height / im.width)); }
    function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    return { dbg: function () { return { S: S, tap: tap, pos: pos, V: V, hint: function () { return hint; }, sel: function () { return sel; } }; } };
  }
});
