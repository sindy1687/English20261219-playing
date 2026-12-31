/* 農場畫面（Phaser）：只負責畫和找出點到哪一塊田，不改遊戲資料。座標用網頁的像素，鏡頭再放大成螢幕的解析度。 */
(function () {
  'use strict';
  var F = window.FARM, R = F.R, C = F.cfg, sc = null, cam = null, S = null, dpr = 1, bg = null, P = [], Z = [], miss = [], L = null, FILE = location.protocol === 'file:', HALF = {}, calm = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  function img(k) { return 'img/' + k + '.webp' + (FILE ? '' : '?v=1'); }
  var half = ['tomato', 'sunflower', 'grape', 'star', 'moonlily']; half.forEach(function (k) { HALF[k] = 1; }); // 有「半大」圖的作物；其他的用小苗放大
  function boot(state, done) {
    S = state; dpr = Math.min(2, window.devicePixelRatio || 1);
    var g = new Phaser.Game({ type: FILE ? Phaser.CANVAS : Phaser.AUTO, loader: FILE ? { imageLoadType: 'HTMLImageElement' } : {}, parent: 'view', backgroundColor: '#7cb52c', width: innerWidth * dpr, height: innerHeight * dpr, scale: { mode: Phaser.Scale.NONE }, audio: { noAudio: true }, banner: false, fps: { limit: 40 }, scene: {
      preload: function () { var l = this.load; l.on('loaderror', function (f) { miss.push(f.key); }); l.image('bg', img('bg')); ['a', 'b', 'c'].forEach(function (k) { l.image('z-' + k, img('z-' + k)); }); Object.keys(F.crop).forEach(function (k) { ['seed', 'sprout', 'half', 'ripe'].forEach(function (s) { if (s !== 'half' || HALF[k]) l.image('c-' + k + '-' + s, img('c-' + k + '-' + s)); }); }); },
      create: function () { sc = this; cam = sc.cameras.main; cam.setOrigin(0, 0); tex(); bg = sc.add.image(0, 0, 'bg').setDepth(-10); build(); fit(); done(miss); }
    } }), rt; F.game = g; window.addEventListener('resize', function () { if (!cam) return; clearTimeout(rt); rt = setTimeout(fit, 60); });
  }
  function tex() { // 程式畫的小圖：田、水滴、星星、鎖
    var b = function (n, w, h, f) { var c = sc.textures.createCanvas(n, w, h); f(c.getContext('2d')); c.refresh(); }, rr = function (g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    var bed = function (n, top, bot, line, rim) { b(n, 240, 150, function (g) { g.fillStyle = 'rgba(40,60,10,.35)'; rr(g, 6, 12, 228, 134, 34); g.fill(); g.fillStyle = rim; rr(g, 6, 4, 228, 134, 34); g.fill(); var k = g.createLinearGradient(0, 10, 0, 134); k.addColorStop(0, top); k.addColorStop(1, bot); g.fillStyle = k; rr(g, 14, 10, 212, 118, 28); g.fill(); g.save(); g.clip(); g.strokeStyle = line; g.lineWidth = 7; for (var i = 0; i < 4; i++) { g.beginPath(); for (var x = 0; x <= 240; x += 12) g.lineTo(x, 32 + i * 27 + Math.sin(x / 19 + i) * 3); g.stroke(); } g.restore(); }); };
    bed('bed', '#a8703f', '#8a5630', 'rgba(70,38,16,.35)', '#6d4424'); bed('wet', '#6f452a', '#543019', 'rgba(30,14,4,.45)', '#4a2c17'); bed('raw', 'rgba(120,170,50,.75)', 'rgba(90,140,35,.75)', 'rgba(50,90,20,.25)', 'rgba(60,95,25,.7)');
    b('drop', 96, 96, function (g) { g.fillStyle = '#fff'; g.strokeStyle = '#3a7fc4'; g.lineWidth = 5; g.beginPath(); g.arc(48, 48, 42, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#48aef0'; g.beginPath(); g.moveTo(48, 16); g.bezierCurveTo(74, 48, 72, 76, 48, 76); g.bezierCurveTo(24, 76, 22, 48, 48, 16); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(39, 57, 5, 10, .4, 0, 7); g.fill(); });
    b('dot', 24, 24, function (g) { g.fillStyle = '#6cc6ff'; g.beginPath(); g.arc(12, 12, 9, 0, 7); g.fill(); });
    b('spark', 64, 64, function (g) { g.translate(32, 32); g.fillStyle = '#fff3a8'; g.strokeStyle = '#e0a020'; g.lineWidth = 3; g.beginPath(); for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, r = i % 2 ? 8 : 27; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); });
    b('lock', 64, 72, function (g) { g.strokeStyle = '#e8e2d0'; g.lineWidth = 8; g.beginPath(); g.arc(32, 28, 15, Math.PI, 0); g.lineTo(47, 40); g.moveTo(17, 28); g.lineTo(17, 40); g.stroke(); g.fillStyle = '#e8b040'; g.strokeStyle = '#7a4e12'; g.lineWidth = 4; rr(g, 9, 34, 46, 34, 8); g.fill(); g.stroke(); g.fillStyle = '#7a4e12'; g.beginPath(); g.arc(32, 49, 5, 0, 7); g.fill(); g.fillRect(29.5, 49, 5, 11); });
  }
  function txt(size, col) { return sc.add.text(0, 0, '', { fontFamily: '"Noto Sans TC","Microsoft JhengHei",sans-serif', fontStyle: 'bold', fontSize: size + 'px', color: col || '#fff', stroke: '#3b2008', strokeThickness: 4, align: 'center' }).setOrigin(.5).setResolution(dpr); }
  function build() { for (var i = 0; i < R.max; i++) P.push({ bed: sc.add.image(0, 0, 'raw'), im: sc.add.image(0, 0, 'lock').setOrigin(.5, 1), mk: sc.add.image(0, 0, 'drop').setVisible(false), bar: sc.add.graphics(), tx: txt(14), k: '' }); Z = ['a', 'b', 'c'].map(function (k) { return sc.add.image(0, 0, 'z-' + k); }); }
  /* 排版：三種排法選田地最大的一種。[每區幾欄, 每區幾列, 橫排幾區, 直排幾區] */
  function fit() {
    var W = innerWidth, H = innerHeight, q = function (s) { var e = document.querySelector(s); return e && e.getBoundingClientRect(); }, t = q('#top'), b = q('#bottom'), hi = q('#hint'), y0 = Math.max((t && t.height ? t.bottom : 60) + 8, H * .13), y1 = (hi && hi.height ? hi.top : b && b.height ? b.top - 26 : H - 100) - 6, m = W > 700 ? W * .03 : 8, best = null, i, head = H < 480 ? 20 : 30, gap = H < 480 ? 12 : 16;
    dpr = Math.min(2, window.devicePixelRatio || 1); F.game.scale.resize(W * dpr, H * dpr); F.game.canvas.style.width = W + 'px'; F.game.canvas.style.height = H + 'px'; F.game.scale.refresh(); cam.setZoom(dpr);
    [[3, 2, 3, 1], [3, 2, 1, 3], [6, 1, 1, 3], [2, 3, 3, 1]].forEach(function (k) { var cw = Math.min((W - m * 2 - (k[2] - 1) * gap) / (k[0] * k[2]), (y1 - y0 - k[3] * head - (k[3] - 1) * (gap / 2)) / (k[1] * k[3]) / .72, 200); if (!best || cw > best.cw) best = { k: k, cw: cw }; });
    var k = best.k, cw = best.cw, ch = cw * .72, zw = k[0] * cw, zh = k[1] * ch + head, tw = zw * k[2] + gap * (k[2] - 1), th = zh * k[3] + gap / 2 * (k[3] - 1), ox = (W - tw) / 2, oy = y0 + Math.max(0, (y1 - y0 - th) / 2); L = { cw: cw, ch: ch, c: [] };
    for (i = 0; i < R.max; i++) { var z = Math.floor(i / C.zone), n = i % C.zone, zx = ox + (z % k[2]) * (zw + gap), zy = oy + Math.floor(z / k[2]) * (zh + gap / 2), x = zx + (n % k[0] + .5) * cw, y = zy + head + (Math.floor(n / k[0]) + .5) * ch; L.c.push([x, y]); if (!n) { var s = Z[z], hs = (head - 2) / s.height; s.setPosition(zx + zw / 2, zy + head / 2).setScale(hs).setDepth(5000); } }
    var sc0 = Math.max(W / bg.width, H / bg.height); bg.setScale(sc0).setPosition(W / 2, H / 2); P.forEach(function (p) { p.k = ''; p.tx.setResolution(dpr); }); draw(true);
  }
  /* ---------- 每秒更新幾次；田的狀況改變才換圖 ---------- */
  function time(s) { return s >= 3600 ? Math.floor(s / 3600) + ' 小時' + (Math.floor(s % 3600 / 60) ? ' ' + Math.floor(s % 3600 / 60) + ' 分' : '') : s >= 60 ? Math.floor(s / 60) + ' 分' + (s % 60 ? ' ' + s % 60 + ' 秒' : '') : s + ' 秒'; }
  function draw(now0) {
    if (!sc || !L) return; var now = F.app ? F.app.now() : Date.now(), nx = S.plots.length, land = R.next(S);
    P.forEach(function (p, i) {
      var c = L.c[i], x = c[0], y = c[1], cw = L.cw, ch = L.ch, open = i < nx, v = open ? R.look(S, i, now) : null, key = open ? v.st + v.pic + (v.c || '') : 'lock' + (i === nx) + (i === nx && land && S.lv >= land[0]), fs = Math.max(11, Math.min(15, cw * .125));
      if (p.k !== key) { var pop = p.k && !now0; p.k = key; if (p.tw) { p.tw.remove(); p.tw = null; } p.bed.setTexture(open ? v.st === 'grow' || v.st === 'ripe' ? 'wet' : 'bed' : 'raw').setPosition(x, y).setScale(cw * .97 / 240, ch * .97 / 150).setDepth(y); p.tx.setFontSize(fs).setPosition(x, y + ch * .36).setDepth(6000).setColor('#ffffff'); p.bar.clear().setDepth(5900);
        if (!open) p.im.setTexture('lock').setScale(ch * .4 / 72).setPosition(x, y + ch * (i === nx ? .06 : .2)).setDepth(y + 1).setVisible(true).setAlpha(i === nx ? 1 : .55).setAngle(0);
        else if (!v.c) p.im.setVisible(false);
        else { var use = v.pic === 'half' && !HALF[v.c] ? 'sprout' : v.pic, h = ch * { seed: .55, sprout: .7, half: .92, ripe: .98 }[v.pic]; p.im.setTexture('c-' + v.c + '-' + use).setVisible(true).setAlpha(1).setAngle(0); var sz = Math.min(h / p.im.height, cw * .86 / p.im.width); p.im.setScale(sz).setPosition(x, y + ch * .3).setDepth(y + 1); if (pop && !calm) { p.im.setScale(sz * .6); sc.tweens.add({ targets: p.im, scale: sz, duration: 320, ease: 'Back.easeOut' }); } if (v.st === 'ripe' && !calm) p.tw = sc.tweens.add({ targets: p.im, angle: { from: -2.5, to: 2.5 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 70 }); }
        p.mk.setVisible(!!(v && (v.st === 'dry' || v.st === 'ripe'))); if (p.mk.visible) { p.mk.setTexture(v.st === 'dry' ? 'drop' : 'spark').setScale(ch * .34 / 96 * (v.st === 'dry' ? 1 : 1.3)).setPosition(x + cw * .3, y - ch * .24).setDepth(y + 4); if (p.mt) p.mt.remove(); p.mt = calm ? null : sc.tweens.add({ targets: p.mk, y: y - ch * .32, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } }
      var t = !open ? (i === nx && land ? (S.lv >= land[0] ? '開墾 ' + land[1] : '農場 Lv.' + land[0]) : '') : v.st === 'grow' ? time(v.left) : v.st === 'dry' ? '要澆水' : v.st === 'ripe' ? '可以收成' : '點一下種植'; if (p.tx.text !== t) p.tx.setText(t).setColor(v && v.st === 'ripe' ? '#ffe98a' : v && v.st === 'dry' ? '#bfe6ff' : v && v.st === 'empty' ? '#f3dcc0' : '#ffffff');
      if (v && v.st === 'grow') { var w = cw * .6; p.bar.clear().fillStyle(0x1a0a30, .8).fillRoundedRect(x - w / 2, y + ch * .19, w, 6, 3).fillStyle(0x9be45a, 1).fillRoundedRect(x - w / 2, y + ch * .19, Math.max(6, w * v.f), 6, 3); }
    });
  }
  function pick(x, y) { if (!L) return -1; for (var i = 0; i < L.c.length; i++) if (Math.abs(x - L.c[i][0]) < L.cw / 2 && Math.abs(y - L.c[i][1]) < L.ch / 2) return i; return -1; }
  /* ---------- 動作效果 ---------- */
  function fx(kind, i, text) {
    if (!sc || !L) return; var c = L.c[i], x = c[0], y = c[1], n, o;
    if (text) { o = txt(18, '#ffe98a').setText(text).setPosition(x, y - L.ch * .3).setDepth(9999); sc.tweens.add({ targets: o, y: y - L.ch * .95, alpha: { from: 1, to: 0 }, duration: 1300, ease: 'Cubic.easeOut', onComplete: function (t, a) { a[0].destroy(); } }); } if (calm) return;
    if (kind === 'water') for (n = 0; n < 9; n++) { o = sc.add.image(x + (Math.random() - .5) * L.cw * .6, y - L.ch * .7, 'dot').setScale(.4 + Math.random() * .4).setDepth(9998); sc.tweens.add({ targets: o, y: y + L.ch * .15, alpha: .2, duration: 320 + Math.random() * 260, delay: n * 30, ease: 'Quad.easeIn', onComplete: function (t, a) { a[0].destroy(); } }); }
    if (kind === 'harvest' || kind === 'land') for (n = 0; n < 7; n++) { o = sc.add.image(x, y - L.ch * .2, 'spark').setScale(.2 + Math.random() * .3).setDepth(9998); sc.tweens.add({ targets: o, x: x + Math.cos(n * .9) * L.cw * .55, y: y - L.ch * .2 + Math.sin(n * .9) * L.ch * .5, angle: 180, alpha: 0, duration: 600, ease: 'Cubic.easeOut', onComplete: function (t, a) { a[0].destroy(); } }); }
  }
  F.view = { boot: boot, draw: draw, fit: fit, pick: pick, fx: fx, img: img, time: time, use: function (s) { S = s; if (sc) draw(true); }, at: function (i) { return L && L.c[i]; } };
})();
