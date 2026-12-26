/* 流星收集者 */
ZPark.define('catch', {
  imgs: ['star', 'gem', 'crystal', 'chest', 'heart', 'bad1', 'bad2', 'bg'],
  create: function (z) {
    var V = z.canvas({ w: [400, 620], h: [560, 820] }), F = z.parts(), I = z.img, TOT = 90, x = V.w / 2, face = 0, L = [], sc = 0, hp = 3, combo = 0, inv = 0, next = .6, act = 0, HH = 104, DV = [.8, 1, 1.25][z.d], K = { star: [10, 40], gem: [25, 42], crystal: [40, 48], chest: [80, 52], heart: [0, 40], bad1: [0, 48], bad2: [0, 52] }; z.bg('bg');
    function mul() { return combo >= 30 ? 3 : combo >= 12 ? 2 : 1; } function hud() { z.hud(z.hearts(hp, 3) + '<span>' + Math.max(0, Math.ceil(TOT - z.time())) + ' 秒</span>' + (mul() > 1 ? '<span style="color:#ffd75e">×' + mul() + '</span>' : '')); } hud();
    var tx = null; z.onPtr(function (t, px, py, id, ty) { if (t === 'up') { tx = null; return; } if (ty === 'mouse' || z.touch) tx = px; }); V.onfit = function () { x = z.clamp(x, 34, V.w - 34); };
    function drop() { var t = z.time(), r = z.rand(), b = Math.min(.42, .16 + t * .003) * [.65, 1, 1.25][z.d], k = r < b ? (z.rand() < .5 ? 'bad1' : 'bad2') : r < b + .06 ? 'crystal' : r < b + .17 ? 'gem' : r < b + .195 ? 'chest' : hp < 3 && r > .975 ? 'heart' : 'star'; L.push({ k: k, x: 30 + z.rand() * (V.w - 60), y: -40, v: (170 + t * 2.4 + z.rand() * 90) * DV, r: 0, w: z.rand() * 6, s: z.rand() < .25 && t > 25 ? 60 : 0 }); next = Math.max(.24, .72 - t * .0056) * (.7 + z.rand() * .6); }
    z.loop(function (dt) {
      F.update(dt); if (z.done()) return; var a = z.axis().x, ox = x; if (a) { x += a * 430 * dt; tx = null; } else if (tx !== null) x += z.clamp(tx - x, -720 * dt, 720 * dt); x = z.clamp(x, 34, V.w - 34); act = Math.abs(x - ox) > .5 ? 1 : 0; if (act) face = x < ox ? 1 : 0; inv = Math.max(0, inv - dt); if ((next -= dt) <= 0) drop();
      var gy = V.h - 40; for (var i = L.length; i--;) {
        var o = L[i], c = K[o.k], bad = /^bad/.test(o.k); o.y += o.v * dt; o.r += dt * (bad ? 0 : 1.4); if (o.s) o.x = z.clamp(o.x + Math.sin(o.y * .02 + o.w) * o.s * dt * 2, 24, V.w - 24);
        if (Math.abs(o.x - x) < (bad ? 30 : 44) && o.y > gy - HH && o.y < gy - 10) { L.splice(i, 1);
          if (bad) { if (inv) continue; hp--; combo = 0; inv = 1.2; z.sfx('hurt'); F.burst(o.x, o.y, '#a855f7', 14); F.text(x, gy - HH - 14, '小心！', '#ff9aa8'); if (hp <= 0) { hud(); return z.over({ score: sc }); } }
          else if (o.k === 'heart') { hp = Math.min(3, hp + 1); z.sfx('power'); F.burst(o.x, o.y, '#ff7aa8', 12); } else { combo++; var p = c[0] * mul(); sc += p; z.score(sc); z.sfx(c[0] > 10 ? 'star' : 'coin'); F.burst(o.x, o.y, '#ffd75e', 7, 130); F.text(o.x, o.y - 16, '+' + p, '#ffe08a'); } }
        else if (o.y > gy + 14) { L.splice(i, 1); if (!bad && o.k !== 'heart' && combo) { if (combo > 11) F.text(o.x, gy - 20, '連擊中斷', '#cbb8f0'); combo = 0; } }
      } hud(); if (z.time() >= TOT) { z.over({ score: sc, win: 1 }); }
    }, function (g, w, h) {
      var gy = h - 40, t = z.time(); z.cover(g, I.bg, w, h); g.fillStyle = 'rgba(20,8,60,.28)'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(76,29,149,.85)'; g.fillRect(0, gy + 2, w, 40); g.fillStyle = '#d9b56a'; g.fillRect(0, gy, w, 3);
      L.forEach(function (o) { var bad = /^bad/.test(o.k), s = K[o.k][1]; if (!bad) { g.strokeStyle = 'rgba(255,236,170,.5)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(o.x, o.y - 20); g.lineTo(o.x, o.y - 64); g.stroke(); } else { g.globalAlpha = .45; g.fillStyle = '#ff4d6d'; g.beginPath(); g.arc(o.x, o.y, s * .62, 0, 7); g.fill(); g.globalAlpha = 1; } z.sprite(g, I[o.k], o.x, o.y, s, { rot: o.k === 'star' ? o.r : Math.sin(o.r * 3) * .15 }); });
      z.hero.draw(g, x, gy, HH, z.done() ? (hp > 0 ? 'win' : 'dead') : inv > .8 ? 'hurt' : act ? 'run' : 'idle', t, { flip: face, blink: inv > 0 && !z.done() }); F.draw(g); if (t < 3.5) z.text(g, z.touch ? '按住畫面左右拖曳' : '← → 或滑鼠移動', w / 2, h * .4, 22, '#ffe9a8');
    }); return { dbg: function () { return { L: L, x: x, hp: hp }; } };
  }
});
