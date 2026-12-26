/* 星語大陸：移動規則。網頁先預測、伺服器做決定，兩邊跑的是同一份，結果才會一致。
 * 角色 b：x 中心、y 腳底、vx vy 速度、g 站在地上、c 正在爬第幾座梯子（0＝沒有）、d 穿下平台的剩餘格數、k 被擊退的剩餘格數、n 離開梯子後暫時不能再抓、f 朝向 1／-1 */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else (root.AW = root.AW || {}).phys = make(); })(this, function () {
  'use strict';
  var HZ = 60, DT = 1 / HZ, SPEED = 230, JUMP = 640, GRAV = 1750, FALL = 900, CLIMB = 150, W = 17, H = 62, K = { left: 1, right: 2, up: 4, down: 8, jump: 16 };
  function body(x, y) { return { x: x, y: y, vx: 0, vy: 0, g: 0, c: 0, d: 0, k: 0, n: 0, f: 1 }; }
  function solidAt(m, x, y0, y1) { for (var i = 0; i < m.solids.length; i++) { var s = m.solids[i]; if (x + W > s[0] && x - W < s[0] + s[2] && y1 > s[1] && y0 < s[1] + s[3]) return s; } return null; }
  function step(b, keys, m) {
    if (b.k > 0) { b.k--; keys = 0; } if (b.d > 0) b.d--; if (b.n > 0) b.n--;
    var dir = (keys & 2 ? 1 : 0) - (keys & 1 ? 1 : 0), up = keys & 4, down = keys & 8, jump = keys & 16, i, l;
    if (b.c) {
      l = m.ladders[b.c - 1]; b.vx = 0; b.vy = 0;
      if (jump && dir) { b.c = 0; b.n = 18; b.f = dir; b.vy = -JUMP * .6; } else {
        b.y += ((down ? 1 : 0) - (up ? 1 : 0)) * CLIMB * DT;
        if (b.y <= l.y1) { b.y = l.y1; b.c = 0; b.g = 1; } else if (b.y >= l.y2) { b.y = l.y2; b.c = 0; b.n = 6; }
        return b;
      }
    } else if (!b.k && !b.n && (up || down)) for (i = 0; i < m.ladders.length; i++) {
      l = m.ladders[i]; if (Math.abs(b.x - l.x) > 20) continue;
      if (up ? b.y > l.y1 + 2 && b.y <= l.y2 + 6 : b.g && !jump && Math.abs(b.y - l.y1) < 3) { b.c = i + 1; b.x = l.x; b.y = up ? Math.min(b.y, l.y2 - 1) : l.y1 + 4; b.vx = b.vy = 0; b.g = 0; return b; }
    }
    if (b.k) b.vx *= .94; else { b.vx = dir * SPEED; if (dir) b.f = dir; }
    if (jump && b.g) { if (down && onPlat(b, m)) { b.d = 10; b.y += 1; b.vy = 60; } else b.vy = -JUMP; b.g = 0; }
    // 左右：撞到實心方塊就貼齊
    var nx = Math.max(W, Math.min(m.w - W, b.x + b.vx * DT)), s = b.vx ? solidAt(m, nx, b.y - H, b.y - 1) : null; if (s) { nx = b.vx > 0 ? s[0] - W : s[0] + s[2] + W; } b.x = nx;
    // 上下：往下掉時才會站上平台，平台可以從下面跳上去
    b.vy = Math.min(FALL, b.vy + GRAV * DT); var ny = b.y + b.vy * DT, top = Infinity; b.g = 0;
    if (b.vy >= 0) {
      for (i = 0; i < m.solids.length; i++) { s = m.solids[i]; if (b.x + W > s[0] && b.x - W < s[0] + s[2] && b.y <= s[1] + 1 && ny >= s[1] && s[1] < top) top = s[1]; }
      if (!b.d) for (i = 0; i < m.plats.length; i++) { s = m.plats[i]; if (b.x + W * .6 > s.x1 && b.x - W * .6 < s.x2 && b.y <= s.y + .01 && ny >= s.y && s.y < top) top = s.y; }
      if (top < Infinity) { ny = top; b.vy = 0; b.g = 1; b.k = b.k > 8 ? 8 : b.k; }
    } else { s = solidAt(m, b.x, ny - H, b.y - 1); if (s && b.y - H >= s[1] + s[3] - 1) { ny = s[1] + s[3] + H; b.vy = 0; } }
    b.y = ny; return b;
  }
  function onPlat(b, m) { return m.plats.some(function (p) { return Math.abs(b.y - p.y) < 1 && b.x + W * .6 > p.x1 && b.x - W * .6 < p.x2; }); }
  function pack(b) { return [b.x, b.y, b.vx, b.vy, b.g, b.c, b.d, b.k, b.n, b.f]; }
  function unpack(a, b) { b = b || {}; b.x = a[0]; b.y = a[1]; b.vx = a[2]; b.vy = a[3]; b.g = a[4]; b.c = a[5]; b.d = a[6]; b.k = a[7]; b.n = a[8]; b.f = a[9]; return b; }
  function anim(b) { return b.c ? 3 : !b.g ? 2 : Math.abs(b.vx) > 5 && !b.k ? 1 : 0; } // 0 待機 1 移動 2 跳躍 3 攀爬（4 倒下由伺服器決定）
  return { HZ: HZ, DT: DT, W: W, H: H, K: K, body: body, step: step, pack: pack, unpack: unpack, anim: anim };
});
