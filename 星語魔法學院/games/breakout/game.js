/* 水晶打磚塊 */
ZPark.define('breakout', {
  imgs: ['c1', 'c2', 'c3', 'c4', 'c5', 'slime', 'p1', 'p2', 'p3', 'p4', 'p5', 'bg'],
  create: function (z) {
    var V = z.canvas({ w: [400, 400], h: [560, 760] }), F = z.parts(), I = z.img, W = 400, x = 200, pw = 88, wide = 0, slow = 0, fire = 0, sc = 0, hp = 3, lv = 0, B = [], K = [], P = [], SL = [], combo = 0, hold = true, msg = 1.6, act = 0, idle = 0; z.stage.style.background = 'url(' + I.bg.src + ') center / cover';
    var COL = ['', '#3b82f6', '#22c55e', '#ef4444', '#f5b51a', '#8b5cf6'], MAP = [['11111111', '22222222', '33333333', '44444444'], ['1.1.1.1.', '.2.2.2.2', '3.3.3.3.', '.4.4.4.4', '5.5.5.5.', '.1.1.1.1'], ['...44...', '..4554..', '.455554.', '..4334..', '...33...', '22....22'], ['5.5555.5', '5.3333.5', '..3443..', '11.44.11', '1111.111', '.2.22.2.'], ['44444444', '4555555.', '45333354', '.5322354', '4.3223.4', '44444444']], HARD = [0, 0, .12, .2, .3];
    function hud() { z.hud(z.hearts(hp, 3) + '<span>第 ' + (lv + 1) + ' / 5 關</span>'); } function py() { return V.h - 58; }
    function level() { K = []; SL = []; P = []; MAP[lv].forEach(function (r, j) { r.split('').forEach(function (c, i) { if (c !== '.') K.push({ x: 10 + i * 47.5, y: 62 + j * 30, w: 45, h: 27, c: +c, hp: z.rand() < HARD[lv] ? 2 : 1 }); }); }); for (var i = 0; i < [0, 1, 2, 2, 3][lv]; i++) SL.push({ x: 80 + i * 110, y: 262 + i * 22, v: (i % 2 ? -1 : 1) * (50 + lv * 10) }); serve(); msg = 1.6; hud(); }
    function serve() { hold = true; B = [{ x: x, y: py() - 9, vx: 0, vy: 0 }]; combo = 0; idle = 0; } function spd() { return (300 + lv * 22 + Math.min(70, z.time() * .35)) * [.8, 1, 1.18][z.d] * (slow > 0 ? .68 : 1); }
    function go() { if (hold && !z.done()) { hold = false; var a = (z.rand() - .5) * .7; B[0].vx = Math.sin(a); B[0].vy = -Math.cos(a); z.sfx('bounce'); } }
    z.onKey(function (k) { if (k === 'a' || k === 'up') go(); }); var tx = null, dn = null; z.onPtr(function (t, px, yy, id, ty) { if (ty === 'mouse') { tx = px; if (t === 'down') go(); return; } if (t === 'down') dn = [px, x, 0]; else if (dn) { if (t === 'move') { dn[2] = Math.max(dn[2], Math.abs(px - dn[0])); tx = dn[1] + (px - dn[0]) * 1.25; } else { if (dn[2] < 10) go(); dn = null; } } });
    function brk(k, i) { idle = 0; k.hp--; if (k.hp > 0) { z.sfx('hit'); return; } K.splice(i, 1); combo++; var p = 10 + Math.min(combo - 1, 10) * 2; sc += p; z.score(sc); z.sfx('pop'); F.burst(k.x + k.w / 2, k.y + k.h / 2, COL[k.c], 8, 130); if (combo > 3) F.text(k.x + k.w / 2, k.y, '+' + p, '#ffe08a'); if (z.rand() < .13) P.push({ x: k.x + k.w / 2, y: k.y, k: z.pick(['p1', 'p2', 'p2', 'p3', 'p5', hp < 3 ? 'p4' : 'p1']) }); }
    var NM = { p1: '加寬', p2: '三顆星球', p3: '慢速', p4: '補一顆心', p5: '火焰穿透' };
    function power(k) { z.sfx('power'); F.text(x, py() - 60, NM[k], '#ffe08a'); if (k === 'p1') wide = 15; if (k === 'p3') slow = 9; if (k === 'p5') fire = 7; if (k === 'p4') { hp = Math.min(3, hp + 1); hud(); } if (k === 'p2' && B.length < 7) { var b = B[0]; if (hold) { go(); } [.45, -.45].forEach(function (a) { B.push({ x: b.x, y: b.y, vx: b.vx * Math.cos(a) - b.vy * Math.sin(a), vy: b.vx * Math.sin(a) + b.vy * Math.cos(a) }); }); } }
    z.loop(function (dt) {
      F.update(dt); if (z.done()) return; msg = Math.max(0, msg - dt); wide = Math.max(0, wide - dt); slow = Math.max(0, slow - dt); fire = Math.max(0, fire - dt); pw += ((wide > 0 ? 132 : 88) - pw) * Math.min(1, dt * 8); var ox = x, a = z.axis().x; if (a) { x += a * 460 * dt; tx = null; } else if (tx !== null) x += z.clamp(tx - x, -1100 * dt, 1100 * dt); x = z.clamp(x, pw / 2, W - pw / 2); act = Math.abs(x - ox) > .4 ? 1 : 0;
      SL.forEach(function (s) { s.x += s.v * dt; if (s.x < 30 || s.x > W - 30) { s.v *= -1; s.x = z.clamp(s.x, 30, W - 30); } }); if (hold) { B[0].x = x; B[0].y = py() - 9; }
      else { idle += dt; var st = 3, d = spd() * dt / st; for (var n = 0; n < st; n++) for (var i = B.length; i--;) {
        var b = B[i], r = 8; b.x += b.vx * d; if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx); z.sfx('bounce'); } if (b.x > W - r) { b.x = W - r; b.vx = -Math.abs(b.vx); z.sfx('bounce'); } var hit = col(b, r); if (hit >= 0) { var k = K[hit]; if (!(fire > 0)) { b.vx *= -1; b.x += b.vx * d; } brk(k, hit); }
        b.y += b.vy * d; if (b.y < r + 40) { b.y = r + 40; b.vy = Math.abs(b.vy); z.sfx('bounce'); } hit = col(b, r); if (hit >= 0) { k = K[hit]; if (!(fire > 0)) { b.vy *= -1; b.y += b.vy * d; } brk(k, hit); }
        for (var j = SL.length; j--;) { var s = SL[j]; if (Math.hypot(b.x - s.x, b.y - s.y) < 27) { var g = Math.atan2(b.y - s.y, b.x - s.x); b.vx = Math.cos(g); b.vy = Math.sin(g); fixv(b); SL.splice(j, 1); sc += 50; z.score(sc); z.sfx('star'); F.burst(s.x, s.y, '#7dd3fc', 14); F.text(s.x, s.y, '+50', '#ffe08a'); } }
        if (b.vy > 0 && b.y > py() - r && b.y < py() + 12 && Math.abs(b.x - x) < pw / 2 + r) { g = z.clamp((b.x - x) / (pw / 2), -1, 1) * 1.05; b.vx = Math.sin(g); b.vy = -Math.cos(g); b.y = py() - r; combo = 0; z.sfx('bounce'); if (idle > 14) { idle = 0; b.vx += (z.rand() - .5) * .5; fixv(b); } }
        if (b.y > V.h + 20) B.splice(i, 1);
      } if (!B.length) { hp--; hud(); z.sfx('hurt'); wide = slow = fire = 0; if (hp <= 0) return z.over({ score: sc }); serve(); } }
      for (i = P.length; i--;) { var p = P[i]; p.y += 130 * dt; if (p.y > py() - 14 && p.y < py() + 24 && Math.abs(p.x - x) < pw / 2 + 14) { P.splice(i, 1); power(p.k); } else if (p.y > V.h + 20) P.splice(i, 1); }
      if (!K.length) { sc += 200; z.score(sc); if (lv >= 4) { sc += hp * 300; z.score(sc); return z.over({ score: sc, win: 1 }); } lv++; z.sfx('power'); level(); }
    }, function (g, w, h) {
      var t = z.time(), y = py(); g.fillStyle = 'rgba(24,8,58,.8)'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9b56a'; g.lineWidth = 4; g.strokeRect(2, 40, w - 4, h + 10);
      K.forEach(function (k) { g.fillStyle = COL[k.c]; g.fillRect(k.x, k.y, k.w, k.h); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(k.x, k.y, k.w, 5); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(k.x, k.y + k.h - 4, k.w, 4); z.sprite(g, I['c' + k.c], k.x + k.w / 2, k.y + k.h / 2, 24); if (k.hp > 1) { g.strokeStyle = '#ffe9a8'; g.lineWidth = 3; g.strokeRect(k.x + 1.5, k.y + 1.5, k.w - 3, k.h - 3); } });
      SL.forEach(function (s) { z.sprite(g, I.slime, s.x, s.y + Math.sin(t * 6 + s.x * .02) * 2, 38, { flip: s.v < 0 }); }); P.forEach(function (p) { z.sprite(g, I[p.k], p.x, p.y, 32); });
      z.hero.draw(g, x, y + 56, 62, z.done() ? (hp > 0 ? 'win' : 'dead') : act ? 'run' : 'idle', t, { shadow: 0 }); g.fillStyle = '#d9b56a'; rr(g, x - pw / 2, y, pw, 14, 7); g.fillStyle = '#7c3aed'; rr(g, x - pw / 2 + 3, y + 3, pw - 6, 8, 4);
      B.forEach(function (b) { g.fillStyle = fire > 0 ? '#ff7b2e' : '#ffd75e'; g.beginPath(); g.arc(b.x, b.y, fire > 0 ? 10 : 8, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x - 2, b.y - 2, 3.4, 0, 7); g.fill(); }); F.draw(g);
      if (msg > 0) z.text(g, '第 ' + (lv + 1) + ' 關', w / 2, h * .56, 34, '#ffe08a'); else if (hold && !z.done()) z.text(g, z.touch ? '點一下發球，左右拖曳移動' : '點擊或空白鍵發球', w / 2, h * .6, 20, '#ffe9a8');
    });
    function rr(g, a, b, w, h, r) { g.beginPath(); g.moveTo(a + r, b); g.arcTo(a + w, b, a + w, b + h, r); g.arcTo(a + w, b + h, a, b + h, r); g.arcTo(a, b + h, a, b, r); g.arcTo(a, b, a + w, b, r); g.fill(); }
    function fixv(b) { if (Math.abs(b.vy) < .22) b.vy = b.vy < 0 ? -.22 : .22; var l = Math.hypot(b.vx, b.vy); b.vx /= l; b.vy /= l; } // 不讓星球一直水平來回
    function col(b, r) { for (var i = 0; i < K.length; i++) { var k = K[i], a = z.clamp(b.x, k.x, k.x + k.w), c = z.clamp(b.y, k.y, k.y + k.h); if ((b.x - a) * (b.x - a) + (b.y - c) * (b.y - c) < r * r) return i; } return -1; }
    level(); return { dbg: function () { return { B: B, K: K, lv: lv, x: x, hold: hold, SL: SL }; } };
  }
});
