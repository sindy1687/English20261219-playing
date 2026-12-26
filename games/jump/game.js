/* 雲端跳跳 */
ZPark.define('jump', {
  imgs: ['m1', 'm2', 'm3', 'star', 'gem', 'heart', 'bg'],
  create: function (z) {
    var V = z.canvas({ w: [400, 400], h: [560, 780] }), F = z.parts(), I = z.img, W = 400, x = 200, y = 40, vx = 0, vy = 760, cam = 0, top = 0, bonus = 0, hp = 3, inv = 0, face = 0, P = [], C = [], M = [], gen = 0, hurtT = 0, side = 0; z.bg('bg'); // y 往上為正
    function hud() { z.hud(z.hearts(hp, 3) + '<span>高度 ' + Math.floor(top / 20) + '</span>'); } hud();
    for (var i = 0; i < 9; i++) P.push({ x: i * 50, y: 10, k: 0, w: 70 }); gen = 90;
    function make() {
      var l = Math.min(1, gen / [24000, 14000, 8000][z.d]), gap = 62 + l * 62 + z.rand() * 22, px = 44 + z.rand() * (W - 88), r = z.rand(), k = r < .08 ? 2 : r < .08 + l * .34 ? 1 : 0; P.push({ x: px, y: gen, k: k, w: 78 - l * 16, v: k === 1 ? (z.rand() < .5 ? -1 : 1) * (45 + l * 60) : 0 }); // 0 一般、1 會動、2 彈簧、3 黑雲（只當多餘的踏點，不擋路）
      if (l > .12 && z.rand() < .3) P.push({ x: 44 + z.rand() * (W - 88), y: gen + gap * .5, k: 3, w: 70, v: 0 }); if (z.rand() < .34) C.push({ x: px, y: gen + 44, k: 'star' }); else if (z.rand() < .06) C.push({ x: 40 + z.rand() * 320, y: gen + 60, k: 'gem' }); if (hp < 3 && z.rand() < .025) C.push({ x: 40 + z.rand() * 320, y: gen + 60, k: 'heart' });
      if (gen > 1300 && z.rand() < .07 + l * .1) M.push({ x: 60 + z.rand() * 280, y: gen + 92, k: 'm' + z.ri(1, 3), v: (z.rand() < .5 ? -1 : 1) * (35 + l * 55), h: 52 }); gen += gap;
    }
    z.onPtr(function (t, px) { side = t === 'up' ? 0 : px < V.w / 2 ? -1 : 1; });
    z.loop(function (dt) {
      F.update(dt); if (z.done()) return; while (gen < cam + V.h + 200) make(); var a = z.axis().x || (z.touch || side ? side : 0); vx += (a * 330 - vx) * Math.min(1, dt * 9); x += vx * dt; if (x < -20) x = W + 20; if (x > W + 20) x = -20; if (Math.abs(vx) > 20) face = vx < 0; var oy = y; vy -= 1500 * dt; y += vy * dt; inv = Math.max(0, inv - dt);
      for (var i = P.length; i--;) { var p = P[i]; if (p.y < cam - 40) { P.splice(i, 1); continue; } if (p.v) { p.x += p.v * dt; if (p.x < 40 || p.x > W - 40) { p.v *= -1; p.x = z.clamp(p.x, 40, W - 40); } } if (vy < 0 && oy >= p.y && y <= p.y && Math.abs(x - p.x) < p.w / 2 + 15) { y = p.y; if (p.k === 2) { vy = 1240; z.sfx('spring'); F.burst(x, V.h - (y - cam), '#ffd75e', 12); } else { vy = 770; z.sfx('jump'); } if (p.k === 3) { P.splice(i, 1); F.burst(p.x, V.h - (p.y - cam), '#6b5a94', 12); } else p.b = .2; } if (p.b) p.b = Math.max(0, p.b - dt); }
      for (i = C.length; i--;) { var c = C[i]; if (c.y < cam - 30) { C.splice(i, 1); continue; } if (Math.abs(c.x - x) < 36 && c.y > y - 16 && c.y < y + 82) { C.splice(i, 1); if (c.k === 'heart') { hp = Math.min(3, hp + 1); z.sfx('power'); } else { var n = c.k === 'gem' ? 60 : 15; bonus += n; z.sfx(c.k === 'gem' ? 'star' : 'coin'); F.text(c.x, V.h - (c.y - cam), '+' + n, '#ffe08a'); } } }
      for (i = M.length; i--;) { var m = M[i]; if (m.y < cam - 60) { M.splice(i, 1); continue; } m.x += m.v * dt; if (m.x < 30 || m.x > W - 30) { m.v *= -1; m.x = z.clamp(m.x, 30, W - 30); } if (Math.abs(m.x - x) < 36 && y < m.y + 46 && y + 70 > m.y) { if (vy < 0 && oy > m.y + 22) { M.splice(i, 1); vy = 860; bonus += 40; z.sfx('pop'); F.burst(m.x, V.h - (m.y + 26 - cam), '#ffd75e', 14); F.text(m.x, V.h - (m.y + 50 - cam), '+40', '#ffe08a'); } else if (!inv) { lose(); vy = Math.min(vy, 200); inv = 1.6; if (z.done()) return; } } }
      if (y > top) top = y; cam = Math.max(cam, y - V.h * .5); if (y < cam - 70) { lose(); if (z.done()) return; y = cam + 10; vy = 1120; inv = 1.6; F.text(200, V.h - 130, '泡泡救援！', '#a5e8ff'); z.sfx('spring'); } z.score(top / 10 + bonus); hud();
    }, function (g, w, h) {
      var t = z.time(), s = Math.max(w / I.bg.width, (h + 260) / I.bg.height), k = Math.min(1, cam / 30000); g.drawImage(I.bg, (w - I.bg.width * s) * .72, h - I.bg.height * s + k * (I.bg.height * s - h), I.bg.width * s, I.bg.height * s); g.fillStyle = 'rgba(20,8,60,.34)'; g.fillRect(0, 0, w, h); var Y = function (v) { return h - (v - cam); };
      P.forEach(function (p) { var a = p.x, b = Y(p.y) + (p.b ? 5 : 0), r = p.w / 2; g.fillStyle = ['#ffffff', '#bfe3ff', '#ffe08a', '#594a80'][p.k]; g.beginPath(); g.ellipse(a, b + 8, r, 10, 0, 0, 7); g.arc(a - r * .45, b + 3, 11, 0, 7); g.arc(a + r * .1, b, 14, 0, 7); g.arc(a + r * .5, b + 4, 10, 0, 7); g.fill(); g.fillStyle = 'rgba(90,60,160,.22)'; g.beginPath(); g.ellipse(a, b + 13, r * .85, 5, 0, 0, 7); g.fill(); if (p.k === 2) { g.strokeStyle = '#d9771a'; g.lineWidth = 3; g.beginPath(); for (var i = 0; i < 4; i++) { g.moveTo(a - 11, b - 10 + i * 5); g.lineTo(a + 11, b - 12 + i * 5); } g.stroke(); } });
      C.forEach(function (c) { z.sprite(g, I[c.k], c.x, Y(c.y) + Math.sin(t * 4 + c.x) * 3, c.k === 'star' ? 30 : 38); }); M.forEach(function (m) { z.sprite(g, I[m.k], m.x, Y(m.y + 26) + Math.sin(t * 7) * 3, m.h, { flip: m.v > 0 }); });
      z.hero.draw(g, x, Y(y), 82, z.done() ? 'dead' : vy > 0 ? 'jump' : 'fall', t, { flip: face, shadow: 0, blink: inv > 0 && !z.done() }); F.draw(g); if (t < 3.5) z.text(g, z.touch ? '按住左邊或右邊移動' : '← → 移動，會自動跳', w / 2, h * .3, 21, '#ffe9a8');
    });
    function lose() { hp--; hud(); z.sfx('hurt'); F.burst(x, V.h - (Math.max(y, cam + 20) - cam) - 30, '#ff6b81', 14); if (hp <= 0) z.over({ score: top / 10 + bonus }); }
    return { dbg: function () { return { P: P, M: M, x: x, y: y, vy: vy, cam: cam, W: W }; } };
  }
});
