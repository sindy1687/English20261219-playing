/* 等距場景：只負責畫，不改遊戲資料。一格 64×32；格子 (x, y) 的中心在 ((x−y)×32, (x+y)×16)。
 * 前後順序：每樣東西的深度＝占地中心的 (x+y)×10，人物再加一點。地板 → 牆 → 地毯 → 髒汙 → 家具與人物 → 泡泡。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, R = C.grid, TW = 32, TH = 16, ZP = Math.SQRT2 * 32 * Math.sqrt(.75), sc = null, cam = null, S = null, dpr = 1, V = {}, stat = [], lay = -1, skinK = '', ghost = null, sel = '', gridG = null, zoom = 1, T = 0, FX = [], miss = [], glow = [], mk = null, live = [], who = '';
  var FILE = location.protocol === 'file:'; // 直接從資料夾點開網頁：瀏覽器不准讀圖片的像素，要改用一般圖片載入和 2D 畫布
  function X(x, y) { return (x - y) * TW; } function Yy(x, y) { return (x + y) * TH; }
  function css(n) { return n * dpr; }
  function boot(state, meId, done) {
    S = state; dpr = Math.min(2, window.devicePixelRatio || 1);
    var g = new Phaser.Game({ type: FILE ? Phaser.CANVAS : Phaser.AUTO, loader: FILE ? { imageLoadType: 'HTMLImageElement' } : {}, parent: 'view', transparent: true, width: innerWidth * dpr, height: innerHeight * dpr, scale: { mode: Phaser.Scale.NONE }, input: { mouse: { preventDefaultWheel: true } }, audio: { noAudio: true }, banner: false, audio: { noAudio: true }, render: { antialias: true, powerPreference: 'high-performance' }, scene: {
      preload: function () {
        var L = this.load, one = function (k, u, n) { L.image(k, u + (FILE ? '' : '?v=' + (n || 2))); }; L.on('loaderror', function (f) { miss.push(f.key); });
        Object.keys(C.fu).forEach(function (k) { for (var d = 0; d < C.fu[k].dirs; d++) one('fu-' + k + '-' + d, A.fu(k, d)); if (C.fu[k].live) one('fa-' + k, A.live(k)); }); Object.keys(C.skin).forEach(function (k) { if (C.skin[k].part === 'floor') L.spritesheet(k, A.skin(k) + (FILE ? '' : '?v=2'), { frameWidth: 128, frameHeight: 64 }); else one(k, A.skin(k)); });
        Object.keys(A.dish).forEach(function (k) { one('di-' + k, A.dish[k]); }); ['door', 'plate', 'spot', 'tray'].forEach(function (k) { one('mi-' + k, A.misc[k]); }); one('coin', A.ui.coin); Object.keys(A.who).forEach(function (k) { one('wh-' + k, A.who[k].img); }); one('me', A.me(meId)); [meId].concat(Object.keys(A.who).map(function (k) { return A.who[k].anim; })).forEach(function (k, i, L) { if (k && L.indexOf(k) === i) one('an-' + k, A.anim.img(k), 7); }); who = meId;
      },
      create: function () {
        sc = this; cam = this.cameras.main; resize(this.game); Object.keys(A.who).forEach(function (k) { var w = A.who[k], t = sc.textures.get('wh-' + k), im = t.getSourceImage(); if (!w.sheet || miss.indexOf('wh-' + k) >= 0) return; var fw = im.width / w.sheet[0], fh = im.height / w.sheet[1]; for (var i = 0; i < w.sheet[0] * w.sheet[1]; i++) t.add(i, 0, (i % w.sheet[0]) * fw, Math.floor(i / w.sheet[0]) * fh, fw, fh); });
        sc.textures.getTextureKeys().forEach(function (k) { if (/^an-/.test(k)) frames(k); });
        Object.keys(C.fu).forEach(function (k) { if (!C.fu[k].live || !sc.textures.exists('fa-' + k)) return; var t = sc.textures.get('fa-' + k), im = t.getSourceImage(), w = im.width / 4; for (var i = 0; i < 4; i++) t.add(i, 0, i * w, 0, w, im.height); });
        tex(); gridG = sc.add.graphics().setDepth(-350); mk = sc.add.graphics().setDepth(-340); if (miss.length) console.warn('咖啡館缺少圖片：' + miss.join('、')); fit(); done(miss);
      }
    } }); window.addEventListener('resize', function () { if (!cam) return; resize(g); keep(); }); C.game = g;
  }
  function frames(k) { var t = sc.textures.get(k), F = A.anim, a, n = 0, K = F.of(k.slice(3)); for (a in K) if (!/B$/.test(a) || K === F.gacts || F.two[k.slice(3)]) n = Math.max(n, K[a][0] + K[a][1]); for (var i = 0; i < n; i++) t.add(i, 0, (i % F.cols) * F.w, Math.floor(i / F.cols) * F.h, F.w, F.h); } // 動作圖切成一格一格
  var asked = {}; function need(k) { // 員工的動作圖有僱用才下載；回傳可不可以畫了
    var key = 'an-' + k; if (sc.textures.exists(key) || asked[key] === 2) return true; if (asked[key]) return false; asked[key] = 1; sc.load.once('filecomplete-image-' + key, function () { frames(key); }); sc.load.once('loaderror', function (f) { if (f.key === key) asked[key] = 2; }); sc.load.image(key, A.anim.img(k) + (FILE ? '' : '?v=1')); sc.load.start(); return false;
  }
  function resize(g) { var a = g.canvas; dpr = Math.min(2, window.devicePixelRatio || 1); g.scale.resize(innerWidth * dpr, innerHeight * dpr); if (a) { a.style.width = innerWidth + 'px'; a.style.height = innerHeight + 'px'; } g.scale.refresh(); if (cam) cam.setZoom(zoom * dpr); }
  function tex() { // 程式畫的小圖：泡泡、光暈、白色圓點
    var b = function (n, w, h, f) { var c = sc.textures.createCanvas(n, w, h); f(c.getContext('2d')); c.refresh(); }, bub = function (n, a, bd) { b(n, 128, 144, function (g) { g.fillStyle = 'rgba(30,8,50,.28)'; g.beginPath(); g.ellipse(64, 70, 58, 58, 0, 0, 7); g.fill(); var k = g.createLinearGradient(0, 6, 0, 120); k.addColorStop(0, '#fffdf6'); k.addColorStop(1, a); g.fillStyle = k; g.strokeStyle = bd; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); g.arc(64, 62, 54, Math.PI * .62, Math.PI * 2.38); g.lineTo(64, 138); g.closePath(); g.fill(); g.stroke(); }); };
    bub('b0', '#f7e8cf', '#c79a44'); bub('b1', '#ffe39a', '#e08a1e'); bub('b2', '#ffc9c0', '#cf3d55'); bub('b3', '#d9f3c4', '#4f9a4a');
    b('glow', 256, 256, function (g) { var k = g.createRadialGradient(128, 128, 0, 128, 128, 116); k.addColorStop(0, 'rgba(255,214,130,.55)'); k.addColorStop(.4, 'rgba(255,190,120,.2)'); k.addColorStop(1, 'rgba(255,170,120,0)'); g.fillStyle = k; g.beginPath(); g.arc(128, 128, 116, 0, 7); g.fill(); });
    b('shade', 96, 48, function (g) { var k = g.createRadialGradient(48, 24, 0, 48, 24, 24); k.addColorStop(0, 'rgba(30,8,50,.5)'); k.addColorStop(1, 'rgba(30,8,50,0)'); g.setTransform(2, 0, 0, 1, -48, 0); g.fillStyle = k; g.fillRect(0, 0, 96, 48); });
    b('puff', 32, 32, function (g) { g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(16, 16, 14, 0, 7); g.fill(); }); b('steam', 48, 48, function (g) { var k = g.createRadialGradient(24, 24, 0, 24, 24, 24); k.addColorStop(0, 'rgba(255,255,255,.7)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 48, 48); });
    b('star', 48, 48, function (g) { g.translate(24, 24); g.fillStyle = '#ffd95e'; g.strokeStyle = '#a8661a'; g.lineWidth = 3; g.beginPath(); for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 20; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); });
  }
  /* ---------- 店面：配置改變時才重畫 ---------- */
  function fuImg(k, x, y, d) { var s = C.fuSize(k, d), im = sc.add.image(0, 0, 'fu-' + k + '-' + d).setScale(.5); im.setOrigin(.5, 1 - ((s[0] + s[1]) * 16 + 16) / im.height); return at(im, k, x, y, d); }
  function at(im, k, x, y, d) { var s = C.fuSize(k, d), f = C.fu[k], cx = x + (s[0] - 1) / 2, cy = y + (s[1] - 1) / 2; im.setPosition(X(cx, cy), Yy(cx, cy)); im.setDepth(f.wall ? -800 + (x + y) : f.flat ? -400 + (x + y) : (cx + cy) * 10); return im; }
  function rebuild() {
    stat.forEach(function (o) { o.destroy(); }); stat = []; glow = []; live = []; var W = S.W, H = S.H, x, y, g = sc.add.graphics().setDepth(-1000), add = function (o) { stat.push(o); return o; }; add(g);
    var a = [X(-.5, H - .5), Yy(-.5, H - .5)], b = [X(W - .5, H - .5), Yy(W - .5, H - .5)], c = [X(W - .5, -.5), Yy(W - .5, -.5)], t = 18, poly = function (col, p) { g.fillStyle(col); g.fillPoints(p.map(function (q) { return { x: q[0], y: q[1] }; }), true); };
    add(sc.add.image((a[0] + c[0]) / 2, (b[1] + c[1]) / 2 + 30, 'shade').setDisplaySize((c[0] - a[0]) * 1.5, (b[1] - c[1]) * 2.5).setDepth(-1001)); poly(0x6d4069, [a, b, [b[0], b[1] + t], [a[0], a[1] + t]]); poly(0x4c2a55, [b, c, [c[0], c[1] + t], [b[0], b[1] + t]]); g.lineStyle(3, 0xe2b75c); g.lineBetween(a[0], a[1] + 1, b[0], b[1] + 1); g.lineBetween(b[0], b[1] + 1, c[0], c[1] + 1); g.lineStyle(2, 0x2c1338); g.lineBetween(a[0], a[1] + t, b[0], b[1] + t); g.lineBetween(b[0], b[1] + t, c[0], c[1] + t);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) add(sc.add.image(X(x, y), Yy(x, y), S.skin.floor, (y % 4) * 4 + x % 4).setScale(.508).setDepth(-990));
    var wi = sc.textures.get(S.skin.wall).getSourceImage(), wk = 64 / wi.width, wh = (wi.height * wk - 32) / 2; for (x = 0; x < W; x++) add(sc.add.image(x * 32, (x - 1) * 16 - wh, S.skin.wall).setOrigin(0, 0).setScale(.508 * wk, .5 * wk).setDepth(-980)); for (y = 0; y < H; y++) add(sc.add.image(-y * 32, (y - 1) * 16 - wh, S.skin.wall).setOrigin(1, 0).setFlipX(true).setScale(.508 * wk, .5 * wk).setTint(0xdad3df).setDepth(-980));
    g = add(sc.add.graphics().setDepth(-970)); g.fillStyle(0xf0c869); [[0, -16, W * 32, W * 16 - 16], [0, -16, -H * 32, H * 16 - 16]].forEach(function (l) { g.fillPoints([{ x: l[0], y: l[1] - wh }, { x: l[2], y: l[3] - wh }, { x: l[2], y: l[3] - wh - 5 }, { x: l[0], y: l[1] - wh - 5 }], true); }); g.fillStyle(0xffffff, .5); g.fillRect(-1, -16 - wh, 2, wh); g.fillStyle(0x2a0f38, .25); g.fillRect(-4, -16 - wh, 8, wh);
    var dr = add(sc.add.image(X(0, S.door), Yy(0, S.door), 'mi-door').setScale(.5)); dr.setOrigin(.5, 1 - 48 / dr.height).setDepth(-810); var mat = add(sc.add.graphics().setDepth(-420)), p = function (u, v) { return { x: X(u, S.door + v), y: Yy(u, S.door + v) }; }; mat.fillStyle(0x5d2f92); mat.fillPoints([p(-.38, -.36), p(.3, -.36), p(.3, .36), p(-.38, .36)], true); mat.lineStyle(2, 0xe8bd5a); mat.strokePoints([p(-.38, -.36), p(.3, -.36), p(.3, .36), p(-.38, .36)], true, true);
    S.items.forEach(function (it) { var im = add(fuImg(it.k, it.x, it.y, it.d)); im.itemId = it.id; if (C.fu[it.k].live && sc.textures.exists('fa-' + it.k)) { im.setTexture('fa-' + it.k, 0); live.push({ im: im, n: C.fu[it.k].live, t: it.x * 1.3 + it.y * .7 }); } if (C.fu[it.k].light) { var gl = add(sc.add.image(im.x, im.y - (C.fu[it.k].wall ? 66 : C.fu[it.k].glow || (it.k === 'globe' ? 46 : 78)), 'glow').setBlendMode('SCREEN').setScale(1.1).setDepth(im.depth + 5)); glow.push(gl); } if (/^window(-drape)?$/.test(it.k)) { var wl = add(sc.add.image(im.x + (it.d ? 40 : -40), im.y + 24, 'glow').setBlendMode('SCREEN').setScale(1, .5).setAlpha(.5).setDepth(-399)); glow.push(wl); } });
    lay = S.lay; skinK = S.skin.floor + S.skin.wall + S.W; hot();
  }
  function hot() { stat.forEach(function (o) { if (o.itemId) { o.setAlpha(sel === o.itemId ? .35 : 1); } }); }
  /* ---------- 人物 ---------- */
  function person(id, key, h, sheet, an) {
    an = an && sc.textures.exists('an-' + an) ? 'an-' + an : ''; if (an) { key = an; sheet = null; } // 動作圖沒載到就退回單張立繪
    var v = V[id] = { c: sc.add.container(0, 0), sh: null, im: null, b: null, sheet: sheet, h: h, seen: 1 }; v.sh = sc.add.image(0, 0, 'shade').setScale(.5); v.im = sc.add.image(0, 0, key, sheet || an ? 0 : undefined).setOrigin(.5, an ? A.anim.foot / A.anim.h : 1); v.an = an; v.fx = 0; v.ph = 0; v.act = ''; v.k = h * (A.anim.size[an.slice(3)] || 1) / (an ? A.anim.body : v.im.height); v.im.setScale(v.k); v.c.add([v.sh, v.im]); v.t0 = (id.charCodeAt(id.length - 1) % 10) / 3; return v;
  }
  /* 有動作圖的人物：走路的格數跟著實際走的距離，腳才不會滑；轉身用 0.15 秒翻過去 */
  function play(v, a, mode, dt) {
    var F = A.anim, K = F.of(v.an.slice(3)), gu = K === F.gacts, im = v.im, sit = mode === 'sit', o = gu && sit && a.o && S.orders[a.o], act = gu && sit ? a.d > 1 || !o ? 'sit' : a.st === 'food' && a.t < 1.5 ? 'order' : a.st === 'eat' && C.dish[o.dish].cat === 'drink' ? 'eat' : 'sit' : gu && mode === 'angry' ? 'angry' : sit || mode === 'angry' ? 'idle' : mode === 'carry' && !v.mv ? 'idle' : mode, two = gu || F.two[v.an.slice(3)], q, to = a.d === 1 || a.d === 2 ? -1 : 1, y = 0, r = 0, i, go = Math.hypot(v.c.x - (v.lx === undefined ? v.c.x : v.lx), v.c.y - (v.ly || v.c.y)); v.lx = v.c.x; v.ly = v.c.y;
    v.still = act === 'idle' && !sit ? (v.still || 0) + dt : 0; if (two && a.d > 1 && (act !== 'idle' || v.still < 1.2) && K[act + 'B']) act += 'B'; q = K[act]; // 往畫面裡面走時用背面；站著不動一會兒就轉回來
    if (v.act !== act) { if (!(q[2] === undefined && /walk|carry/.test(v.act))) v.ph = /idle/.test(act) ? v.t0 * 3 : 0; v.act = act; } v.ph += q[2] ? dt * q[2] * (act === 'give' && v.fast ? 1.9 : 1) : go / F.stride * q[1]; i = Math.floor(v.ph) % q[1]; im.setFrame(q[0] + i);
    v.fx = v.fx ? Math.max(-1, Math.min(1, v.fx + (to > v.fx ? 1 : -1) * Math.min(dt * 13, Math.abs(to - v.fx)))) : to; var w = Math.abs(v.fx) < .6 ? .6 * to : v.fx;
    if (act === 'happy') y = -(1 - Math.cos(v.ph / q[1] * 6.283)) * 6; if (mode === 'angry') r = Math.sin(T * 30) * .05; if (sit && a.st === 'eat') r = Math.sin((T + v.t0) * 4) * .035;
    if (gu && sit) { im.setCrop(); y = (F.foot - F.seat) * v.k - 21 + (a.d < 2 ? 2 : 0); } else if (sit) { im.setCrop(0, 0, F.w, F.foot - F.body * .2); y = v.h * .2 - 21 + (a.d < 2 ? 2 : 0); } else im.setCrop(); im.setPosition(0, y).setRotation(r).setScale(v.k * w, v.k).setTint(mode === 'angry' ? 0xffb0a0 : 0xffffff); v.sh.setVisible(!sit);
  }
  function pose(v, a, mode, dt) {
    if (v.an) return play(v, a, mode, dt); if (mode === 'clean' || mode === 'give') mode = 'work'; // mode：walk idle sit work happy angry carry
    var t = T + v.t0, im = v.im, d = a.d, sit = mode === 'sit', mv = mode === 'walk' || mode === 'carry' && v.mv, y = 0, r = 0, sx = 1, sy = 1, row;
    if (v.sheet) { row = d === 0 && mv ? 3 : d === 1 && mv ? 2 : d < 2 ? 0 : 1; im.setFrame(row * v.sheet[0] + (mv ? Math.floor(t * 8) % v.sheet[0] : 0)); im.setFlipX(row === 1 && d === 3); if (mv) y = -Math.abs(Math.sin(t * 12)) * 2; }
    else { im.setFlipX(d === 1 || d === 2); if (mv) { y = -Math.abs(Math.sin(t * 11)) * 5; r = Math.sin(t * 11) * .06; } }
    if (!mv && !sit) { sy = 1 + Math.sin(t * 2.6) * .014; sx = 2 - sy; } if (mode === 'work') { y = -Math.abs(Math.sin(t * 9)) * 4; r = Math.sin(t * 9) * .07; } if (mode === 'happy') y = -Math.abs(Math.sin(t * 8)) * 9; if (mode === 'angry' && !mv) r = Math.sin(t * 30) * .05; if (sit && a.st === 'eat') { r = Math.sin(t * 4) * .035; sy = 1 + Math.sin(t * 8) * .012; }
    var hh = v.im.frame.height; if (sit) { im.setCrop(0, 0, v.im.frame.width, hh * .8); y = v.h * .2 - 21 + (d < 2 ? 2 : 0); } else im.setCrop(); im.setPosition(0, y).setRotation(r).setScale(v.k * sx, v.k * sy); v.sh.setVisible(!sit);
    im.setTint(mode === 'angry' ? 0xffb0a0 : 0xffffff);
  }
  function put(v, a, off) { v.c.setPosition(X(a.x, a.y), Yy(a.x, a.y)).setDepth((a.x + a.y) * 10 + (off || 1)); }
  function bubble(v, tx, key, f, top, big) { // f 耐心比例（−1＝不顯示）
    if (!v.b) { v.b = sc.add.container(0, 0); v.bg = sc.add.image(0, 0, 'b0').setOrigin(.5, 138 / 144); v.ic = sc.add.image(0, -76, key); v.br = sc.add.graphics(); v.b.add([v.bg, v.ic, v.br]); }
    v.bg.setTexture(tx); if (v.ic.texture.key !== key) v.ic.setTexture(key); v.ic.setScale((key === 'coin' ? 66 : key === 'mi-spot' ? 74 : 88) / Math.max(v.ic.width, v.ic.height)); v.br.clear(); if (f >= 0) { v.br.lineStyle(9, 0x3a1a50, .35); v.br.beginPath(); v.br.arc(0, -76, 60, 0, 6.283); v.br.strokePath(); v.br.lineStyle(9, f > .5 ? 0x5cb85a : f > .25 ? 0xf0a02a : 0xe0405a); v.br.beginPath(); v.br.arc(0, -76, 60, -1.571, -1.571 + 6.283 * Math.max(.02, f)); v.br.strokePath(); }
    var k = .37 * Math.max(.85, Math.min(1.5, 1 / zoom)) * (1 + (big ? Math.abs(Math.sin(T * 4)) * .1 : 0)); v.b.setVisible(true).setScale(k).setPosition(v.c.x, v.c.y - top).setDepth(9000 + v.c.y); v.hit = [v.c.x, v.c.y - top - 76 * k, 34 * Math.max(1, 1 / zoom)];
  }
  function noBub(v) { if (v.b) v.b.setVisible(false); v.hit = null; }
  function thing(id, key, x, y, dep, s) { var v = V[id] || (V[id] = { c: sc.add.container(0, 0), im: sc.add.image(0, 0, key) }); if (v.c.list && !v.c.list.length) v.c.add(v.im); if (v.im.texture.key !== key) v.im.setTexture(key); v.im.setScale(s / v.im.width); v.c.setPosition(x, y).setDepth(dep); v.seen = 1; return v; }
  function drop(v) { if (v.b) v.b.destroy(); v.c.destroy(); }
  /* ---------- 每一幀 ---------- */
  function draw(state, dt, build) {
    if (!sc || !cam) return; S = state; T += dt; if (lay !== S.lay || skinK !== S.skin.floor + S.skin.wall + S.W) rebuild(); Object.keys(V).forEach(function (k) { V[k].seen = 0; });
    var item = R.get(S).id;
    S.guests.forEach(function (g) {
      var w = A.who[g.k], v = V[g.id] || person(g.id, 'wh-' + g.k, w.h, w.sheet, w.anim), o = S.orders[g.o]; v.seen = 1; var mv = !!(g.p && g.p.length) && !g.sit, happy = g.st === 'review', off = 1;
      if (g.sit) off = g.d < 2 ? 1 : -1; put(v, g, off); pose(v, g, g.sit ? 'sit' : g.st === 'angry' ? mv ? 'walk' : 'angry' : happy ? 'happy' : mv ? 'walk' : 'idle', dt); v.c.setAlpha(Math.max(0, Math.min(1, (g.x + .95) / .7))); if (g.st === 'angry') v.im.setTint(0xffa898);
      var top = v.h + (g.sit ? 6 : 8), f = g.pat / g.max; if (g.st === 'food' && o) { if (o.st === 'ready') bubble(v, 'b3', 'di-' + o.dish, f, top, 1); else bubble(v, f < .3 ? 'b2' : o.st === 'new' ? 'b0' : 'b1', 'di-' + o.dish, f, top, f < .3); } else if (g.st === 'pay' && g.ready && !g.busy) bubble(v, f < .3 ? 'b2' : 'b0', 'coin', f, top, 1); else noBub(v);
      if (o && o.st === 'served' && g.seat) { var ch = item[g.seat], tb = ch && R.tableOf(S, ch); if (tb) dishOn('p' + g.id, 'di-' + o.dish, ch, tb, 32); }
    });
    Object.keys(S.dirty).forEach(function (k) { var t = item[k]; if (!t) return; var s = C.fuSize(t.k, t.d), cx = t.x + (s[0] - 1) / 2, cy = t.y + (s[1] - 1) / 2, v = thing('d' + k, 'mi-plate', X(cx, cy), Yy(cx, cy) - (C.fu[t.k].top || .77) * ZP, (cx + cy) * 10 + .6, 40); v.hit = [X(cx, cy), Yy(cx, cy) - 26, 24]; });
    S.spots.forEach(function (s) { var v = thing(s.id, 'mi-spot', X(s.x, s.y), Yy(s.x, s.y), -300, 46); v.hit = [X(s.x, s.y), Yy(s.x, s.y), 20]; });
    Object.keys(S.eq).forEach(function (k) { var q = S.eq[k], o = S.orders[q.o], it = item[k]; if (!o || !it) return; var v = thing('e' + k, 'di-' + o.dish, X(it.x, it.y), Yy(it.x, it.y) - 70, 0, 1), b; v.im.setVisible(false); if (o.st === 'ready') bubble(v, 'b3', 'di-' + o.dish, -1, 0, 1); else { bubble(v, 'b1', 'di-' + o.dish, q.t / q.sec, 0); if (Math.random() < dt * 5) steam(X(it.x, it.y), Yy(it.x, it.y) - 60, (it.x + it.y) * 10 + 3); v.hit = null; } });
    S.workers.forEach(function (w) { if (w.k && (!C.staff.on(w) && !w.job || !need(w.k))) return; var cf = w.k ? '' : C.co.face(w) || who, v = V[w.id], j; if (cf && !need(cf)) return; if (v && cf && v.cf !== cf) { drop(v); v = null; } if (!v) { v = person(w.id, 'me', w.k ? A.anim.staffH[w.k] : A.meH, null, w.k || cf); v.cf = cf; } tag(v, C.co.label(w)); j = S.jobs.filter(function (q) { return q.id === w.job; })[0]; v.seen = 1; v.mv = !!(w.p && w.p.length); put(v, w, 1.5); v.fast = j && j.k === 'serve'; var ck = w.k && w.st !== 'do' && !v.mv && !w.rest ? cooking(w) : -1; pose(v, ck < 0 ? w : Object.assign({}, w, { d: ck }), w.st === 'do' && j ? j.k === 'cook' ? 'work' : j.k === 'clean' || j.k === 'sweep' ? 'clean' : 'give' : v.mv ? w.carry ? 'carry' : 'walk' : v.joy > T ? 'happy' : w.rest ? 'tired' : ck >= 0 ? 'work' : 'idle', dt);
      var o = w.carry && S.orders[w.carry]; if (o) { if (!v.tr) { v.tr = sc.add.image(0, 0, 'mi-tray').setScale(.3); v.fd = sc.add.image(0, 0, 'di-' + o.dish); v.c.add([v.tr, v.fd]); } var s = v.an ? v.fx : w.d === 1 || w.d === 2 ? -1 : 1, hd = v.an && A.anim.two[v.an.slice(3)]; hd = hd && hd[v.act]; if (hd === 0) { v.tr.setVisible(false); v.fd.setVisible(false); } else if (hd) { v.tr.setVisible(false); v.fd.setVisible(true).setTexture('di-' + o.dish).setScale(24 / 128).setPosition(hd[0] * v.k * s, hd[1] * v.k - 7 + v.im.y); } else { v.tr.setVisible(true).setPosition(s * 20, -34 + v.im.y); v.fd.setVisible(true).setTexture('di-' + o.dish).setScale(26 / 128).setPosition(s * 20, -43 + v.im.y); } } else if (v.tr) { v.tr.setVisible(false); v.fd.setVisible(false); }
      v.c.setAlpha(build ? .4 : 1); if (j && w.st === 'do' && (j.k === 'clean' || j.k === 'sweep') && Math.random() < dt * 12) puff(v.c.x + (Math.random() - .5) * 40, v.c.y - 12, v.c.depth + 5); });
    Object.keys(V).forEach(function (k) { if (!V[k].seen) { drop(V[k]); delete V[k]; } }); live.forEach(function (o) { o.im.setFrame(Math.floor(T * o.n + o.t) % 4); }); glow.forEach(function (g, i) { g.alpha = (g.scaleX > 1.15 ? .4 : .75) + Math.sin(T * 1.7 + i * 2) * .1; });
    for (var i = FX.length - 1; i >= 0; i--) { var f = FX[i]; f.t += dt; var q = f.t / f.life; if (q >= 1) { f.o.destroy(); FX.splice(i, 1); continue; } f.o.x += (f.vx || 0) * dt; f.o.y += f.vy * dt; f.o.setAlpha(q < .15 ? q / .15 : 1 - Math.max(0, q - .6) / .4); if (f.g) f.o.setScale(f.s * (1 + q * f.g)); }
  }
  function cooking(w) { // 廚師、咖啡師站在正在做菜的設備前面＝要面對的方向，不是就回傳 -1。這裡不能改存檔裡的資料，雲端重算時會對不上
    var face = -1; return C.job[w.k].can.some(function (t) { return /^(oven|bar|stove)$/.test(t) && R.role(S, t).some(function (it) { var q = S.eq[it.id], o = q && S.orders[q.o], p = o && o.st === 'cook' && R.spots(S, it)[0]; if (!p || Math.abs(p[0] - w.x) + Math.abs(p[1] - w.y) > .1) return false; face = (it.d + 2) % 4; return true; }); }) ? face : -1;
  }
  function tag(v, t) { // 合作時在頭上顯示名字
    if (!t) { if (v.nm) v.nm.setVisible(false); return; } if (!v.nm) { v.nm = sc.add.text(0, 0, '', { fontFamily: '"Noto Sans TC","Microsoft JhengHei",sans-serif', fontSize: '14px', fontStyle: '700', color: '#fff6dc', stroke: '#3a1450', strokeThickness: 4, resolution: 2 * dpr }).setOrigin(.5, 1); v.c.add(v.nm); } if (v.nm.text !== t) { v.nm.setText(t); v.nm.setColor(t[0] === '★' ? '#ffe26a' : '#fff6dc'); } v.nm.setVisible(true).setScale(Math.max(.8, Math.min(1.5, 1 / zoom))).setPosition(0, -v.h - 6);
  }
  function dishOn(id, key, ch, tb, s) { var V4 = R.V[ch.d], cx = ch.x + V4[0] * .72, cy = ch.y + V4[1] * .72; thing(id, key, X(cx, cy), Yy(cx, cy) - (C.fu[tb.k].top || .77) * ZP - 6, (tb.x + tb.y) * 10 + (ch.d < 2 ? .7 : .8), s); }
  function fx(o, life, vy, vx, g) { o.setDepth(o.depth || 9900); FX.push({ o: o, t: 0, life: life, vy: vy, vx: vx || 0, g: g || 0, s: o.scaleX }); }
  function steam(x, y, d) { fx(sc.add.image(x + (Math.random() - .5) * 20, y, 'steam').setScale(.4).setDepth(d), 1.4, -26, 4, 1.2); } function puff(x, y, d) { fx(sc.add.image(x, y, 'puff').setScale(.25).setDepth(d), .6, -20, 0, 1.4); }
  function say(x, y, t, col, big) { var k = Math.max(.8, Math.min(1.5, 1 / zoom)); fx(sc.add.text(x, y, t, { fontFamily: '"Noto Serif TC","PMingLiU",serif', fontSize: (big ? 22 : 15) + 'px', fontStyle: '900', color: col || '#fff6dc', stroke: '#3a1450', strokeThickness: 5, resolution: 2 * dpr }).setOrigin(.5, 1).setScale(k), big ? 1.7 : 2, -22); }
  function event(k, o) { // 模擬送出的事件
    var v; if ((k === 'pay' || k === 'day') && V.me) V.me.joy = T + 1.3; if (k === 'slv' && V[o.id]) { V[o.id].joy = T + 1.6; say(V[o.id].c.x, V[o.id].c.y - V[o.id].h - 4, 'Lv.' + o.lv, '#ffe26a', 1); } if (k === 'pay') { v = V[o.g.id]; if (v) { say(v.c.x, v.c.y - v.h - 4, '+' + o.v + (o.q ? ' ' + C.cfg.quality[o.q][1] : ''), o.q > 1 ? '#ffe26a' : '#fff6dc', 1); say(v.c.x, v.c.y - v.h - 34, o.g.say); for (var i = 0; i < 4 + o.q * 2; i++) fx(sc.add.image(v.c.x + (Math.random() - .5) * 40, v.c.y - 40 - Math.random() * 30, 'star').setScale(.3), .9, -50 - Math.random() * 30, (Math.random() - .5) * 60); } }
    else if (k === 'angry') { v = V[o.id]; if (v) say(v.c.x, v.c.y - v.h - 4, o.say || '…', '#ffb3a8'); } else if (k === 'serve') { v = V[o.id]; if (v) fx(sc.add.image(v.c.x, v.c.y - v.h - 6, 'star').setScale(.45), .8, -30); }
  }
  /* ---------- 鏡頭 ---------- */
  var pad = { t: 60, b: 90, l: 0, r: 0 };
  function fit(p) { if (p) pad = p; if (!cam) return; var w = (S.W + S.H) * 32 + 40, h = (S.W + S.H) * 16 + 150, aw = innerWidth - pad.l - pad.r, ah = innerHeight - pad.t - pad.b; zoom = Math.max(.45, Math.min(1.7, Math.min(aw / w, ah / h))); cam.setZoom(zoom * dpr); var cx = X((S.W - 1) / 2, (S.H - 1) / 2) , cy = Yy((S.W - 1) / 2, (S.H - 1) / 2) - 52; cam.centerOn(cx - (pad.l - pad.r) / 2 / zoom, cy - (pad.t - pad.b) / 2 / zoom); }
  function keep() { cam.setZoom(zoom * dpr); var c = cam.midPoint, L = (S.W + S.H) * 17; cam.centerOn(Math.max(-L, Math.min(L, cam.scrollX + cam.width / 2)), Math.max(-120, Math.min(L, cam.scrollY + cam.height / 2))); }
  function pan(dx, dy) { cam.scrollX -= dx / zoom; cam.scrollY -= dy / zoom; keep(); }
  function zoomTo(z, sx, sy) { var a = world(sx, sy); zoom = Math.max(.4, Math.min(2.4, z)); cam.setZoom(zoom * dpr); cam.scrollX += a.x - world(sx, sy).x; cam.scrollY += a.y - world(sx, sy).y; keep(); }
  function world(sx, sy) { return { x: cam.scrollX + cam.width / 2 + (sx - innerWidth / 2) / zoom, y: cam.scrollY + cam.height / 2 + (sy - innerHeight / 2) / zoom }; }
  function screen(x, y, z) { var wx = X(x, y), wy = Yy(x, y) - (z || 0); return { x: (wx - cam.scrollX - cam.width / 2) * zoom + innerWidth / 2, y: (wy - cam.scrollY - cam.height / 2) * zoom + innerHeight / 2 }; }
  function cell(sx, sy) { var p = world(sx, sy), a = p.x / 32, b = p.y / 16; return [Math.round((a + b) / 2), Math.round((b - a) / 2)]; }
  function wallCell(sx, sy) { var p = world(sx, sy); return p.x >= 0 ? { x: Math.floor(p.x / 32), y: 0, d: 0 } : { x: 0, y: Math.floor(-p.x / 32), d: 1 }; } // 牆飾：看滑鼠在左牆還是右牆
  /* 點到什麼：泡泡 → 客人 → 設備 → 髒桌、髒汙 → 地板 */
  function pick(sx, sy) {
    var p = world(sx, sy), best = null, bd = 1e9; Object.keys(V).forEach(function (k) { var h = V[k].hit; if (!h) return; var d = Math.hypot(p.x - h[0], p.y - h[1]); if (d < h[2] && d < bd) { bd = d; best = k; } }); if (best) return best;
    S.guests.forEach(function (g) { var v = V[g.id]; if (v && Math.abs(p.x - v.c.x) < 24 && p.y < v.c.y + 4 && p.y > v.c.y - v.h - 4) best = g.id; }); if (best) return best; var it = itemAt(sx, sy); return it && !C.fu[it.k].flat && !C.fu[it.k].wall ? (S.eq[it.id] ? 'e' : 'i') + it.id : '';
  }
  function itemAt(sx, sy) { // 點在圖片不透明的地方才算，前面的優先
    var p = world(sx, sy), b = null; stat.forEach(function (o) { if (!o.itemId) return; var x = (p.x - o.x) / .5 + o.width * o.originX, y = (p.y - o.y) / .5 + o.height * o.originY; if (x < 0 || y < 0 || x >= o.width || y >= o.height) return; if (!solid(o, x, y, p)) return; if (!b || o.depth > b.depth) b = o; }); return b ? R.get(S).id[b.itemId] : null;
  }
  function solid(o, x, y, p) { if (!FILE) return sc.textures.getPixelAlpha(Math.floor(x), Math.floor(y), o.texture.key) >= 200; var it = R.get(S).id[o.itemId], f = C.fu[it.k], s = C.fuSize(it.k, it.d), dx = Math.abs(p.x - o.x), up = o.y - p.y; if (f.wall) return dx < 17 && up > 38 && up < 100; if (f.flat) return dx / 32 + Math.abs(up) / 16 < (s[0] + s[1]) / 2; return dx < (s[0] + s[1]) * 13 && up > -(s[0] + s[1]) * 6 && up < o.height * o.originY / 2 - 14; } // 讀不到像素時用大概的外框判斷
  /* ---------- 建造模式 ---------- */
  function overlay(on, bad) { gridG.clear(); if (!on) return; gridG.lineStyle(1.5, 0xfff3c4, .55); for (var i = 0; i <= S.W; i++) gridG.lineBetween(X(i - .5, -.5), Yy(i - .5, -.5), X(i - .5, S.H - .5), Yy(i - .5, S.H - .5)); for (i = 0; i <= S.H; i++) gridG.lineBetween(X(-.5, i - .5), Yy(-.5, i - .5), X(S.W - .5, i - .5), Yy(S.W - .5, i - .5)); (bad || []).forEach(function (id) { var it = R.get(S).id[id]; if (it) R.cells(it).forEach(function (c) { tile(gridG, c[0], c[1], 0xff4a5e, .6); }); }); }
  function tile(g, x, y, col, a) { g.fillStyle(col, a); g.fillPoints([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(function (o) { return { x: X(x + o[0], y + o[1]), y: Yy(x + o[0], y + o[1]) }; }), true); }
  function setGhost(g) { // {k,x,y,d,ok}
    mk.clear(); if (!g) { if (ghost) ghost.destroy(); ghost = null; return; } var key = 'fu-' + g.k + '-' + g.d; if (ghost && ghost.texture.key !== key) { ghost.destroy(); ghost = null; } if (!ghost) ghost = fuImg(g.k, g.x, g.y, g.d); at(ghost, g.k, g.x, g.y, g.d); ghost.setDepth(8000).setAlpha(.85).setTint(g.ok ? 0xffffff : 0xff8a8a); if (C.fu[g.k].wall) return;
    R.cells(g).forEach(function (c) { tile(mk, c[0], c[1], g.ok ? 0x6fe08a : 0xff4a5e, .5); }); var f = C.fu[g.k]; if (f.use === 'front' || f.role === 'chair') { var v = R.V[g.d]; tile(mk, g.x + v[0], g.y + v[1], 0xffd95e, .45); } // 黃色：正面，要留空或朝向桌子
  }
  C.view = { ghostH: function () { return ghost ? ghost.height * ghost.originY / 2 : 0; }, boot: boot, draw: draw, event: event, fit: fit, pan: pan, zoomTo: zoomTo, zoom: function () { return zoom; }, cell: cell, wallCell: wallCell, screen: screen, pick: pick, itemAt: itemAt, overlay: overlay, ghost: setGhost, select: function (id) { sel = id; hot(); }, say: say, X: X, Y: Yy, ready: function () { return !!cam; } };
})();
