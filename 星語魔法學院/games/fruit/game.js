/* 魔法水果合成：圓形泡泡的物理（位置修正法，每步 4 小步），一樣的水果碰到就合成下一種 */
ZPark.define('fruit', {
  imgs: ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'bg'],
  create: function (z) {
    var RS = [18, 24, 31, 38, 46, 54, 64, 75, 87, 101], NAME = ['莓果', '檸檬', '葡萄', '柳橙', '西洋梨', '蘋果', '番茄', '水蜜桃', '香蕉', '西瓜'], COL = ['#ff5f7a', '#ffd84a', '#a06bff', '#ff9d3c', '#b6dc4a', '#ff5a4f', '#ff7043', '#ffa98f', '#ffe14d', '#4fc46a'];
    var V = z.canvas({ w: [400, 420], h: [620, 700] }), F = z.parts(), K = [.92, 1, 1.08][z.d], MAX = [4, 4, 5][z.d], L = [], sc = 0, x = V.w / 2, cool = 0, now = 0, nxt = 0, best = 0, chain = 0, ct = 0, shake = 2, quake = 0, warn = 0, landed = false, dropped = 0, nid = 0; z.bg('bg');
    function box() { return { l: 16, r: V.w - 16, t: 138, b: V.h - 22 }; } function rad(k) { return RS[k] * K; } function pick() { return Math.min(MAX - 1, Math.floor(z.rand() * Math.min(MAX, 2 + dropped / 4))); }
    now = pick(); nxt = pick(); function hud() { z.hud('<span>最大：' + NAME[best] + '</span>' + (chain > 1 ? '<span style="color:#ffd75e">連鎖 ×' + chain + '</span>' : '')); } hud();
    function aim(px) { var b = box(), r = rad(now); x = z.clamp(px, b.l + r, b.r - r); }
    function drop() { if (cool > 0 || z.done()) return; aim(x); var b = box(); L.push({ id: ++nid, k: now, x: x + (z.rand() - .5) * .6, y: b.t - 40, px: x, py: b.t - 44, r: rad(now), R: rad(now), a: 0, age: 0, pop: 0, over: 0 }); dropped++; now = nxt; nxt = pick(); cool = .5; landed = true; z.sfx('shoot'); aim(x); }
    function jolt() { if (!shake || !L.length || z.done()) return; shake--; quake = .5; L.forEach(function (o) { o.px = o.x - (z.rand() - .5) * 9; o.py = o.y + 2 + z.rand() * 5; }); z.sfx('nova'); btn(); }
    z.pad({ always: true, bar: true, btn: [{ k: 'b', t: '搖一搖', n: '搖晃箱子' }] }); function btn() { var e = z.padEl.querySelector('.b-b'); if (e) { e.innerHTML = '搖一搖（剩 ' + shake + '）'; e.disabled = !shake; } } btn();
    z.onKey(function (k) { if (k === 'a' || k === 'down') drop(); if (k === 'b') jolt(); });
    var hold = false; z.onPtr(function (t, px, py, id, ty) { if (t === 'down') { hold = true; aim(px); } else if (t === 'move') { if (hold || ty === 'mouse') aim(px); } else if (hold) { hold = false; aim(px); drop(); } }); V.onfit = function () { aim(x); };
    function merge(a, b) {
      var k = a.k, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, p; ct = 1.1; chain++; a.dead = b.dead = 1; F.burst(mx, my, COL[k], 10 + k, 120 + k * 16); if (navigator.vibrate && z.touch) navigator.vibrate(12);
      if (k >= RS.length - 1) { p = 400; F.text(mx, my, '西瓜大爆發！+' + p, '#ffe08a'); z.sfx('power'); } // 兩顆西瓜：一起消失，清出空間
      else { p = (k + 1) * (k + 2) / 2 * 2; if (chain > 1) p += Math.min(chain, 8) * 2; L.push({ id: ++nid, k: k + 1, x: mx, y: my, px: mx, py: my, r: a.r, R: rad(k + 1), a: (a.a + b.a) / 2, age: .06, pop: .22, over: 0 }); F.text(mx, my - 12, '+' + p, '#fff3c0'); z.sfx(k > 4 ? 'star' : 'merge'); if (k + 1 > best) { best = k + 1; if (best > 5) { F.text(V.w / 2, box().t + 60, '第一顆' + NAME[best] + '！', '#ffd75e'); z.sfx('power'); } } }
      sc += p; z.score(sc);
    }
    function sub(h) {
      var b = box(), i, j, n, o, q; for (i = 0; i < L.length; i++) { o = L[i]; var vx = (o.x - o.px) * .995, vy = (o.y - o.py) * .998, sp = Math.hypot(vx, vy), lim = 7; if (sp > lim) { vx *= lim / sp; vy *= lim / sp; } if (vy < -1.8) vy = -1.8; if (o.r < o.R) o.r = Math.min(o.R, o.r + 150 * h); o.px = o.x; o.py = o.y; o.x += vx; o.y += vy + 1500 * h * h; o.age += h; }
      for (n = 0; n < 5; n++) {
        for (i = 0; i < L.length; i++) { o = L[i]; if (o.dead) continue;
          for (j = i + 1; j < L.length; j++) { q = L[j]; if (q.dead) continue; var dx = q.x - o.x, dy = q.y - o.y, R = o.r + q.r, d2 = dx * dx + dy * dy; if (d2 >= R * R) continue; if (o.k === q.k && o.age > .05 && q.age > .05) { merge(o, q); break; }
            var d = Math.sqrt(d2) || .01, m1 = o.r * o.r, m2 = q.r * q.r, c = (R - d) * .5 / d, a = m2 / (m1 + m2) * 2; o.x -= dx * c * a; o.y -= dy * c * a; q.x += dx * c * (2 - a); q.y += dy * c * (2 - a); }
          if (o.dead) continue; if (o.x < b.l + o.r) o.x = b.l + o.r; if (o.x > b.r - o.r) o.x = b.r - o.r; if (o.y > b.b - o.r) { o.y = b.b - o.r; o.px += (o.x - o.px) * .12; } } // 貼地時有一點摩擦
      }
      L = L.filter(function (o) { return !o.dead; });
    }
    var BUB = []; function bub(k) { // 泡泡先畫好存起來，每一格不用重算漸層
      if (BUB[k]) return BUB[k]; var e = BUB[k] = document.createElement('canvas'), q = e.getContext('2d'), r = Math.min(150, Math.ceil(rad(k) * 1.6)), m = r * 1.05, c; e.width = e.height = Math.ceil(m * 2); c = q.createRadialGradient(m - r * .35, m - r * .4, r * .1, m, m, r); c.addColorStop(0, 'rgba(255,255,255,.95)'); c.addColorStop(.55, 'rgba(255,255,255,.55)'); c.addColorStop(1, COL[k]); q.fillStyle = c; q.beginPath(); q.arc(m, m, r, 0, 7); q.fill(); q.lineWidth = Math.max(1.5, r * .05); q.strokeStyle = COL[k]; q.stroke(); return e;
    }
    z.loop(function (dt) {
      F.update(dt); if (z.done()) return; var ax = z.axis().x; if (ax) aim(x + ax * 300 * dt); cool = Math.max(0, cool - dt); quake = Math.max(0, quake - dt); if (ct > 0 && (ct -= dt) <= 0) chain = 0;
      for (var i = 0; i < 4; i++) sub(dt / 4); var b = box(); warn = 0; L.forEach(function (o) { o.a += (o.x - o.px) * 4 / o.r; o.pop = Math.max(0, o.pop - dt); if (o.age > 1 && o.y - o.r < b.t && Math.abs(o.y - o.py) < .6) { o.over += dt; warn = Math.max(warn, o.over); } else o.over = Math.max(0, o.over - dt * 2); });
      hud(); if (warn > 2.2) { z.sfx('hurt'); F.burst(V.w / 2, b.t, '#ff4d6d', 30, 260); z.over({ score: sc, win: best >= 9, extra: '最大合成到：' + NAME[best] }); }
    }, function (g, w, h) {
      var b = box(), t = z.time(), i; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(40,18,90,.6)'; g.beginPath(); g.moveTo(8, 4); g.lineTo(300, 4); g.lineTo(300, 36); g.lineTo(8, 36); g.fill(); g.save(); // 背景透出後面整張大圖
      if (quake) g.translate(Math.sin(t * 70) * quake * 9, 0);
      g.fillStyle = 'rgba(255,246,226,.9)'; g.beginPath(); g.moveTo(b.l, b.t - 6); g.lineTo(b.l, b.b); g.lineTo(b.r, b.b); g.lineTo(b.r, b.t - 6); g.fill(); g.strokeStyle = '#8a5a2a'; g.lineWidth = 12; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(b.l - 5, b.t - 8); g.lineTo(b.l - 5, b.b + 6); g.lineTo(b.r + 5, b.b + 6); g.lineTo(b.r + 5, b.t - 8); g.stroke(); g.strokeStyle = '#e3b64f'; g.lineWidth = 5; g.stroke();
      g.setLineDash([9, 8]); g.lineWidth = 3; g.strokeStyle = warn > .3 ? 'rgba(232,50,80,' + (.6 + Math.sin(t * 16) * .4) + ')' : 'rgba(160,110,60,.45)'; g.beginPath(); g.moveTo(b.l + 6, b.t); g.lineTo(b.r - 6, b.t); g.stroke(); g.setLineDash([]);
      function ball(o, k, x, y, r, a) { var im = z.img['f' + k]; g.drawImage(bub(k), x - r * 1.05, y - r * 1.05, r * 2.1, r * 2.1); z.sprite(g, im, x, y, Math.min(r * 1.5, r * 1.62 * im.height / im.width), { rot: a }); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.5, r * .07); g.beginPath(); g.arc(x, y, r * .82, 3.6, 4.5); g.stroke(); }
      if (!z.done()) { var r = rad(now), y = b.t - 40; if (!cool) { g.setLineDash([3, 9]); g.strokeStyle = 'rgba(124,58,237,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + r); g.lineTo(x, b.b); g.stroke(); g.setLineDash([]); } g.globalAlpha = cool ? .4 : 1; ball(0, now, x, y, r, 0); g.globalAlpha = 1; }
      L.forEach(function (o) { ball(o, o.k, o.x, o.y, o.r * (1 + Math.sin(o.pop / .22 * 3.14) * .16), o.a); }); g.restore();
      z.text(g, '下一個', w - 70, 21, 14, '#ffe9a8'); g.fillStyle = 'rgba(255,246,226,.85)'; g.beginPath(); g.arc(w - 24, 21, 18, 0, 7); g.fill(); ball(0, nxt, w - 24, 21, Math.min(17, rad(nxt)), 0);
      var s = 11.5; for (i = 0; i < 10; i++) { g.globalAlpha = i <= best ? 1 : .4; ball(0, i, 18 + i * 28, 20, s, 0); } g.globalAlpha = 1; F.draw(g); if (dropped < 2 && t < 9) z.text(g, z.touch ? '拖曳瞄準，放開就丟下' : '滑鼠瞄準，點一下丟下', w / 2, h * .5, 20, '#ffe9a8');
    }); return { dbg: function () { return { L: L, best: best, x: x, box: box(), aim: aim, drop: drop, now: now, sc: sc, warn: warn, jolt: jolt }; } };
  }
});
