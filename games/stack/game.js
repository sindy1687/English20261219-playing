/* 星辰疊疊塔：立體方塊來回移動，點一下放下；對不齊的部分會被切掉 */
ZPark.define('stack', {
  imgs: ['bg'],
  create: function (z) {
    var V = z.canvas({ w: [400, 560], h: [620, 760] }), F = z.parts(), BH = 30, B0 = 150, TOL = [9, 6, 4][z.d], SP = [150, 190, 235][z.d], T = [{ x: 0, y: 0, w: B0, d: B0 }], cut = [], m = null, sc = 0, combo = 0, top = 0, cam = 0, flash = 0, hop = 0, slip = 0; z.bg('bg');
    function hud() { z.hud('<span>第 ' + (T.length - 1) + ' 層</span>' + (combo > 1 ? '<span style="color:#ffd75e">完美 ×' + combo + '</span>' : '')); }
    function next() { var p = T[T.length - 1], n = T.length, ax = n % 2; m = { x: p.x, y: p.y, w: p.w, d: p.d, ax: ax, t: 0, dir: z.rand() < .5 ? -1 : 1 }; m.o = -m.dir * 175; } next(); hud();
    function off() { return m.o; }
    function drop() {
      if (!m || z.done()) return; var p = T[T.length - 1], o = off(), len = m.ax ? m.w : m.d, a = Math.abs(o), n; if (a <= TOL) { o = 0; combo++; } else combo = 0;
      if (a >= len) { cut.push(piece(m.ax ? p.x + o : p.x, m.ax ? p.y : p.y + o, m.w, m.d, T.length, o, m.ax)); m = null; z.sfx('hurt'); slip = 1; return z.over({ score: sc, win: T.length > 30, extra: '一共疊了 ' + (T.length - 1) + ' 層' }); }
      n = { x: p.x, y: p.y, w: p.w, d: p.d }; if (o) { var keep = len - a, s = o > 0 ? 1 : -1; if (m.ax) { n.x += o / 2; n.w = keep; cut.push(piece(p.x + s * (len / 2 + a / 2), p.y, a, p.d, T.length, o, 1)); } else { n.y += o / 2; n.d = keep; cut.push(piece(p.x, p.y + s * (len / 2 + a / 2), p.w, a, T.length, o, 0)); } z.sfx('hit'); }
      else { flash = .5; z.sfx(combo > 2 ? 'star' : 'good'); if (combo % 5 === 0) { n.w = Math.min(B0, n.w + 14); n.d = Math.min(B0, n.d + 14); F.text(V.w / 2, V.h * .34, '塔變寬了！', '#9ff0b0'); z.sfx('power'); } }
      T.push(n); hop = .35; var g = 10 + (o ? 0 : 10 + Math.min(combo, 8) * 5); sc += g; z.score(sc); F.text(V.w / 2, V.h * .4, o ? '+' + g : (combo > 1 ? '完美 ×' + combo + '　+' : '完美　+') + g, o ? '#fff' : '#ffe08a'); if ((T.length - 1) % 10 === 0) { F.text(V.w / 2, V.h * .26, (T.length - 1) + ' 層！', '#ffd75e'); z.sfx('power'); } next(); hud();
    }
    function piece(x, y, w, d, n, o, ax) { return { x: x, y: y, w: w, d: d, h: n * BH, v: 0, n: n, s: (o > 0 ? 1 : -1) * 60, ax: ax }; }
    z.onKey(function (k) { if (k === 'a' || k === 'down') drop(); }); z.onPtr(function (t) { if (t === 'down') drop(); });
    z.loop(function (dt) {
      F.update(dt); flash = Math.max(0, flash - dt); hop = Math.max(0, hop - dt); cam += ((T.length - 1) * BH - cam) * Math.min(1, dt * 5); cut.forEach(function (c) { c.v += 900 * dt; c.h -= c.v * dt; if (c.ax) c.x += c.s * dt; else c.y += c.s * dt; }); cut = cut.filter(function (c) { return c.h > cam - 700; });
      if (m && !z.done()) { var v = SP * (1 + Math.min(1.1, T.length * .016)); m.o += m.dir * v * dt; if (Math.abs(m.o) > 175) { m.o = 175 * m.dir; m.dir = -m.dir; } }
    }, function (g, w, h) {
      var t = z.time(), cx = w / 2, by = h * .74, im = z.img.bg, s = Math.max(w / im.width, h * 1.25 / im.height), k = Math.min(1, cam / 2400); full = g.canvas.clientWidth >= innerWidth - 4; g.clearRect(0, 0, w, h); if (full) { g.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) * (1 - k), im.width * s, im.height * s); g.fillStyle = 'rgba(20,8,60,' + (.22 + k * .2) + ')'; g.fillRect(0, 0, w, h); } // 橫向時直接用後面的整張背景，才不會有接縫
      function P(x, y, z0) { return [cx + (x - y) * .8, by + (x + y) * .4 - z0 + cam]; } function poly(L, c, line) { g.fillStyle = c; g.beginPath(); L.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 1.5; g.lineJoin = 'round'; g.stroke(); } }
      function box(x, y, W, D, z0, n, H) { var a = W / 2, b = D / 2, q = z0 + H, hue = 262 + Math.sin(n * .32) * 62, A = P(x - a, y - b, q), B = P(x + a, y - b, q), E = P(x + a, y + b, q), G = P(x - a, y + b, q), e2 = P(x + a, y + b, z0), b2 = P(x + a, y - b, z0), g2 = P(x - a, y + b, z0); if (e2[1] < -60 || A[1] > h + 60) return;
        poly([G, E, e2, g2], 'hsl(' + hue + ',52%,46%)'); poly([B, E, e2, b2], 'hsl(' + hue + ',55%,34%)'); poly([A, B, E, G], 'hsl(' + hue + ',68%,72%)', '#f3cf7a'); g.strokeStyle = '#e3b64f'; g.lineWidth = 3; g.beginPath(); g.moveTo(G[0], G[1] + 2); g.lineTo(E[0], E[1] + 2); g.lineTo(B[0], B[1] + 2); g.stroke(); return P(x, y, q); }
      box(0, 0, B0 + 34, B0 + 34, -BH - 70, 0, 70); var last = Math.max(0, T.length - 26), c; cut.forEach(function (c) { if (c.h < (T.length - 1) * BH - 40) box(c.x, c.y, c.w, c.d, c.h - BH, c.n, BH); }); for (var i = last; i < T.length; i++) c = box(T[i].x, T[i].y, T[i].w, T[i].d, (i - 1) * BH, i, BH); cut.forEach(function (c) { if (c.h >= (T.length - 1) * BH - 40) box(c.x, c.y, c.w, c.d, c.h - BH, c.n, BH); });
      var p = T[T.length - 1]; if (flash) { var a = p.w / 2 + 6, b = p.d / 2 + 6, q = (T.length - 1) * BH; g.globalAlpha = flash * 2; g.strokeStyle = '#fff6c8'; g.lineWidth = 5; g.beginPath(); [[-a, -b], [a, -b], [a, b], [-a, b], [-a, -b]].forEach(function (e, i) { var o = P(p.x + e[0], p.y + e[1], q); if (i) g.lineTo(o[0], o[1]); else g.moveTo(o[0], o[1]); }); g.stroke(); g.globalAlpha = 1; }
      var H = P(p.x, p.y, (T.length - 1) * BH), lift = m ? BH + 6 : 0; if (m) box(p.x + (m.ax ? off() : 0), p.y + (m.ax ? 0 : off()), m.w, m.d, (T.length - 1) * BH, T.length, BH); // 角色站在移動的方塊上，一起上升
      var hx = m ? P(p.x + (m.ax ? off() : 0), p.y + (m.ax ? 0 : off()), T.length * BH) : H; z.hero.draw(g, hx[0], hx[1] + 6 - Math.sin(hop / .35 * 3.14) * 26, 88, slip ? 'hurt' : hop ? 'jump' : 'idle', t, { flip: m && m.dir < 0 });
      F.draw(g); if (T.length < 3) z.text(g, z.touch ? '對齊時點一下畫面' : '對齊時按空白鍵或點滑鼠', w / 2, h * .16, 21, '#ffe9a8');
    }); return { dbg: function () { return { T: T, m: m, drop: drop, off: off, sc: sc, combo: combo, tol: TOL }; } };
  }
});
