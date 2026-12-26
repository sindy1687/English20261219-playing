/* 星夜大跑酷 */
ZPark.define('runner', {
  imgs: ['g1', 'g2', 'g3', 'g4', 'f1', 'f2', 'f3', 'star', 'gem', 'heart', 'bg'],
  create: function (z) {
    var V = z.canvas({ w: [480, 1000], h: [320, 1080] }), F = z.parts(), I = z.img, H = 92, X = 110, y = 0, vy = 0, jumps = 0, slide = 0, sp = 300, dist = 0, bonus = 0, hp = 3, inv = 0, O = [], C = [], DV = [.8, 1, 1.18][z.d], next = 620, magnet = 0, shake = 0; z.stage.style.background = '#1c3a2a';
    function gy() { return V.h > 560 ? V.h * .66 : V.h - 62; } function hud() { z.hud(z.hearts(hp, 3) + '<span>' + Math.floor(dist / 40) + ' 公尺</span>'); } hud();
    function jump() { if (jumps < 2) { vy = jumps ? 700 : 800; jumps++; slide = 0; z.sfx('jump'); F.burst(X, gy() - y, '#fff3b8', 6, 90); } } function duck() { if (y > 0) { vy = -900; slide = .5; } else { slide = .6; z.sfx('move'); } }
    z.onKey(function (k) { if (k === 'up' || k === 'a') jump(); else if (k === 'down' || k === 'b') duck(); }); z.onPtr(function (t, x, yy, id, ty) { if (t !== 'down') return; if (ty === 'mouse' || x > V.w / 2) jump(); else duck(); });
    function spawn() {
      var r = z.rand(), x = V.w + 80, lv = dist / [15000, 9000, 6000][z.d]; // 障礙一定留下看得到、來得及反應的距離
      if (r < .55 || lv < .25) { var two = lv > .5 && z.rand() < .3, k = 'g' + z.ri(1, 4); O.push({ x: x, y: 0, h: 58, k: k }); if (two) O.push({ x: x + 48, y: 0, h: 52, k: k }); arc(x, two ? 175 : 150); }
      else if (r < .85) { O.push({ x: x, y: 60, h: 56, k: 'f' + z.ri(1, 3), fly: 1, v: 40 }); for (var i = 0; i < 4; i++) C.push({ x: x - 60 + i * 40, y: 24, k: 'star' }); }
      else { O.push({ x: x, y: 150, h: 54, k: 'f' + z.ri(1, 3), fly: 1 }); for (i = 0; i < 5; i++) C.push({ x: x - 80 + i * 40, y: 30, k: 'star' }); }
      if (z.rand() < .16) C.push({ x: x + 210, y: 120, k: 'gem' }); if (hp < 3 && z.rand() < .07) C.push({ x: x + 250, y: 90, k: 'heart' }); next = sp * (1.05 + z.rand() * .7) + 60;
    }
    function arc(x, h) { for (var i = -2; i <= 2; i++) C.push({ x: x + i * 38, y: h - i * i * 14, k: 'star' }); }
    z.loop(function (dt) {
      F.update(dt); shake = Math.max(0, shake - dt); if (z.done()) return; sp = Math.min(620, 300 + z.time() * 3.2) * DV; var d = sp * dt; dist += d; inv = Math.max(0, inv - dt); slide = Math.max(0, slide - dt);
      if (y > 0 || vy > 0) { vy -= 2300 * dt * (z.key('up') || z.key('a') || vy < 0 ? 1 : 1.25); y += vy * dt; if (y <= 0) { y = 0; vy = 0; jumps = 0; } } if ((next -= d) <= 0) spawn();
      var hh = slide > 0 && y < 30 ? 42 : H, i, o;
      for (i = O.length; i--;) { o = O[i]; o.x -= d + (o.v || 0) * dt; if (o.x < -80) { O.splice(i, 1); continue; } var hw = o.h * .33; if (!inv && Math.abs(o.x - X) < hw + 17 && y < o.y + o.h * .78 && y + hh * .86 > o.y + o.h * .12) { hp--; inv = 1.5; shake = .25; z.sfx('hurt'); F.burst(X, gy() - y - 40, '#ff6b81', 16); hud(); if (hp <= 0) { F.text(X, gy() - 120, '跑了 ' + Math.floor(dist / 40) + ' 公尺', '#ffe08a'); return z.over({ score: dist / 10 + bonus }); } } }
      for (i = C.length; i--;) { o = C[i]; o.x -= d; if (o.x < -40) { C.splice(i, 1); continue; } if (Math.abs(o.x - X) < 38 && o.y + 18 > y && o.y - 18 < y + hh) { C.splice(i, 1); if (o.k === 'heart') { hp = Math.min(3, hp + 1); z.sfx('power'); } else { var p = o.k === 'gem' ? 60 : 10; bonus += p; z.sfx(o.k === 'gem' ? 'star' : 'coin'); F.text(o.x, gy() - o.y - 30, '+' + p, '#ffe08a'); } F.burst(o.x, gy() - o.y, '#ffd75e', 5, 110); } }
      z.score(dist / 10 + bonus); hud();
    }, function (g, w, h) {
      var G = gy(), im = I.bg, s = (G + 40) / im.height, bw = im.width * s, off = (dist * .25) % (bw * 2), t = z.time(); g.save(); if (shake) g.translate(Math.sin(t * 90) * 4, 0);
      for (var i = 0, x = -off; x < w; i++, x += bw) { if (x + bw < 0) continue; if (i % 2) { g.save(); g.translate(x + bw, 0); g.scale(-1, 1); g.drawImage(im, 0, 0, bw + 1, G + 40); g.restore(); } else g.drawImage(im, x, 0, bw + 1, G + 40); }
      g.fillStyle = '#5d8f3a'; g.fillRect(-10, G, w + 20, 14); g.fillStyle = '#7bb84c'; g.fillRect(-10, G - 3, w + 20, 7); g.fillStyle = '#5a3a22'; g.fillRect(-10, G + 14, w + 20, h); g.fillStyle = '#714a2c'; for (x = -(dist % 90); x < w; x += 90) { g.fillRect(x, G + 26, 46, 8); g.fillRect(x + 40, G + 48, 34, 7); }
      C.forEach(function (o) { z.sprite(g, I[o.k], o.x, G - o.y + Math.sin(t * 5 + o.x * .02) * 3, o.k === 'star' ? 30 : 38); });
      O.forEach(function (o) { var b = o.fly ? Math.sin(t * 9 + o.x * .01) * 4 : 0; if (!o.fly) { g.globalAlpha = .28; g.fillStyle = '#1a0838'; g.beginPath(); g.ellipse(o.x, G, o.h * .4, 5, 0, 0, 7); g.fill(); g.globalAlpha = 1; } z.sprite(g, I[o.k], o.x, G - o.y - o.h / 2 + b, o.h); });
      z.hero.draw(g, X, G - y, H, z.done() ? 'dead' : slide > 0 && y < 30 ? 'slide' : y > 0 ? (vy > 0 ? 'jump' : 'fall') : 'run', t, { ground: G, blink: inv > 0 && !z.done() }); F.draw(g);
      if (t < 4) z.text(g, z.touch ? '點右邊跳・點左邊滑行' : '空白鍵跳（可二段跳）・↓ 滑行', w / 2, 46, 20, '#ffe9a8'); g.restore();
    }); return { dbg: function () { return { O: O, y: y, X: X, hp: hp, sp: sp, jump: jump, duck: duck }; } };
  }
});
