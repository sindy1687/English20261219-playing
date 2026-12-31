/* 星辰遊樂園：大廳＋共用遊戲引擎。
 * 遊戲放在 games/<id>/game.js，用 ZPark.define('<id>', { imgs, create: function (api) { … return { start, … } } }) 登記，進入遊戲時才下載。
 * 共用功能：載入、開始、暫停、重新開始、音量、說明、退出、結算、錯誤處理、鍵盤／滑鼠／觸控、角色動畫、音效。開發方式見 文件/星辰遊樂園開發說明.md */
(function () {
  'use strict';
  var D = document, W = window, BASE = 'games/', IMG = 'games/shared/img/', LISTV = 15, LB = IMG + 'lobby/';
  var DEF = {}, SC = {}, IMGS = {}, ov = null, run = null, R = null, cat = 'all', q = '', info = null, noCloud = '', sess = null, busy = 0;
  function A() { return W.ASTRA || {}; }
  function user() { return A().user ? A().user() : null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || ov).querySelector(s); }
  function el(t, c, h) { var e = D.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  function toast(m) { if (A().toast) A().toast(m); }
  function games() { return W.PARK_GAMES || []; }
  function game(id) { return games().filter(function (g) { return g.id === id; })[0]; }
  function cloudOn() { var c = A().cloud; return !!(c && (typeof c.on === 'function' ? c.on() : c.on)); }
  function api(a, d) { return A().cloud.api(a, d).then(function (j) { if (!j || !j.success) { var e = new Error(j && j.message || '雲端沒有回應'); e.no = 1; throw e; } return j; }); }
  function undep(e) { return /未知的動作/.test(e && e.message || ''); }
  /* ---------- 存檔：成績快取、最愛、最近玩（zodiac_ 開頭會跟著雲端存檔走，很小）；音量只存在這台裝置 ---------- */
  function key() { return 'zodiac_park_' + user(); }
  function load() { var o = {}; try { o = JSON.parse(localStorage.getItem(key()) || '{}') || {}; } catch (e) { } o.fav = o.fav || []; o.rec = o.rec || []; o.best = o.best || {}; return o; }
  function save(o) { try { localStorage.setItem(key(), JSON.stringify(o)); } catch (e) { } }
  var vol = { get s() { return W.AM.get('on.sfx') && !W.AM.get('mute') ? W.AM.get('sfx') : 0; }, get m() { return W.AM.get('on.bgm') && !W.AM.get('mute') ? W.AM.get('bgm') : 0; } }; // 音量和全站共用（js/audio.js）
  /* ---------- 載入 ---------- */
  function script(u) { if (!SC[u]) SC[u] = new Promise(function (ok, no) { var s = D.createElement('script'); s.src = u; s.onload = ok; s.onerror = function () { delete SC[u]; s.remove(); no(new Error('遊戲程式下載失敗')); }; D.head.appendChild(s); }); return SC[u]; }
  function style(u) { if (!SC[u]) SC[u] = new Promise(function (ok, no) { var s = el('link'); s.rel = 'stylesheet'; s.href = u; s.onload = ok; s.onerror = function () { delete SC[u]; s.remove(); no(new Error('遊戲樣式下載失敗')); }; D.head.appendChild(s); }); return SC[u]; }
  function image(u) { if (!IMGS[u]) IMGS[u] = new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { delete IMGS[u]; no(new Error('圖片下載失敗')); }; i.src = u; }); return IMGS[u]; }

  /* ================= 音效（即時合成，不用下載）與背景音樂 ================= */
  var SFX = {
    click: [[660, .05, 'triangle', .3]], flip: [[520, .06, 'triangle', .3], [780, .06, 'triangle', .2, .04]], move: [[240, .05, 'sine', .25]], merge: [[440, .08, 'triangle', .35], [660, .1, 'triangle', .3, .05]],
    coin: [[988, .07, 'square', .12], [1319, .14, 'square', .12, .06]], star: [[880, .08, 'triangle', .3], [1175, .08, 'triangle', .3, .06], [1568, .14, 'triangle', .25, .12]], jump: [[300, .14, 'sine', .4, 0, 640]], spring: [[260, .25, 'sine', .45, 0, 1100]],
    hit: [[200, .16, 'sawtooth', .25, 0, 70]], hurt: [[330, .22, 'square', .2, 0, 90]], bounce: [[420, .05, 'square', .12]], shoot: [[900, .07, 'triangle', .1, 0, 400]], pop: [[600, .07, 'sine', .3, 0, 1200]], bad: [[220, .12, 'square', .16], [165, .2, 'square', .16, .1]],
    good: [[659, .08, 'triangle', .35], [880, .14, 'triangle', .35, .07]], power: [[523, .08, 'triangle', .3], [659, .08, 'triangle', .3, .07], [784, .08, 'triangle', .3, .14], [1047, .2, 'triangle', .3, .21]], nova: [[120, .5, 'sawtooth', .25, 0, 900]],
    count: [[523, .1, 'triangle', .35]], go: [[1047, .3, 'triangle', .35]], win: [[523, .12, 'triangle', .35], [659, .12, 'triangle', .35, .12], [784, .12, 'triangle', .35, .24], [1047, .4, 'triangle', .4, .36]], lose: [[392, .18, 'triangle', .35], [330, .18, 'triangle', .35, .18], [262, .4, 'triangle', .35, .36]]
  };
  function actx() { return W.AM.ctx(); }
  function sfx(n) { if (SFX[n]) W.AM.tones(SFX[n], .8, 'park-' + n); else W.AM.fx(n); }
  function music(on, pause) { W.AM.hold('park-pause', !on && !!pause); } // 每款遊戲的音樂由場景決定，這裡只管暫停

  /* ================= 共用角色動畫 ================= */
  function charId() { var c = A().character && A().character(); return c && c.id || 'explorer'; }
  function charName() { var c = A().character && A().character(); return c && c.name || '小小冒險家'; }
  /* 用一張立繪做出呼吸、跑步、跳躍、受傷、攻擊、勝利；PARK_CHARS 有分格圖（sheet）時自動改用分格圖
   * draw(g, x, y, h, 動作, 時間, { flip, alpha, shadow, blink })：x 是中心、y 是腳底、h 是身高 */
  function Hero(im, sheet, cfg) {
    this.img = im; this.src = im.src;
    this.draw = function (g, x, y, h, a, t, o) {
      o = o || {}; var w = h * im.width / im.height, sx = 1, sy = 1, rot = 0, dy = 0, dx = 0, p;
      if (o.shadow !== 0) { g.save(); g.globalAlpha = .28; g.fillStyle = '#1a0838'; g.beginPath(); g.ellipse(x, (o.ground == null ? y : o.ground), h * .24, h * .055, 0, 0, 7); g.fill(); g.restore(); }
      if (a === 'run') { p = t * 13; dy = -Math.abs(Math.sin(p)) * h * .07; rot = .07 + Math.sin(p) * .06; sy = 1 + Math.cos(p * 2) * .035; sx = 2 - sy; }
      else if (a === 'jump') { sy = 1.07; sx = .94; rot = -.08; } else if (a === 'fall') { sy = .97; sx = 1.03; rot = .1; }
      else if (a === 'slide') { sy = .52; sx = 1.25; rot = 0; } else if (a === 'hurt') { rot = Math.sin(t * 40) * .1; dx = Math.sin(t * 60) * 3; }
      else if (a === 'attack') { p = Math.min(1, t * 6); rot = Math.sin(p * Math.PI) * .22; dx = Math.sin(p * Math.PI) * h * .08; }
      else if (a === 'win') { p = t * 7; dy = -Math.abs(Math.sin(p)) * h * .16; rot = Math.sin(p) * .08; } else if (a === 'dead') { rot = Math.min(1, t * 3) * 1.5; }
      else { sy = 1 + Math.sin(t * 2.6) * .018; sx = 2 - sy; }
      if (cfg && cfg.n && !cfg.up) { if (a === 'dead') rot = 0; else if (a === 'slide') { sy = .72; sx = 1.08; } else if (a === 'run') rot *= .4; } // 出場角色本身就有趴下、睡著的圖
      g.save(); g.translate(x + (o.flip ? -dx : dx), y + dy); if (o.flip) g.scale(-1, 1); g.rotate(rot); g.scale(sx, sy); if (o.alpha != null) g.globalAlpha = o.alpha; if (o.blink && Math.floor(t * 14) % 2) g.globalAlpha = .35;
      if (sheet && cfg.n) { var fl = cfg.anims[a] || cfg.anims.idle, cw2 = sheet.width / cfg.n, w2 = h * cw2 / sheet.height; g.drawImage(sheet, fl[Math.floor(t * (a === 'win' ? 4 : 9)) % fl.length] * cw2, 0, cw2, sheet.height, -w2 / 2, -h, w2, h); }
      else if (sheet) { var an = cfg.anims[a] || cfg.anims.idle || [0, 1], f = Math.floor(t * (cfg.fps || 10)) % an[1], cw = sheet.width / cfg.cols, ch = sheet.height / cfg.rows, ww = h * cw / ch; g.drawImage(sheet, f * cw, an[0] * ch, cw, ch, -ww / 2, -h, ww, h); }
      else g.drawImage(im, -w / 2, -h, w, h);
      g.restore();
    };
  }
  /* 出場角色：雲端決定使用哪一個，記在這台裝置只是讓離線時也看得到 */
  function skin() { var k = ''; try { k = localStorage.getItem('zsk_' + user()) || ''; } catch (e) { } return Object.prototype.hasOwnProperty.call(W.PARK_SKINS || {}, k) ? k : ''; }
  function setSkin(k) { if (typeof k !== 'string') return; try { localStorage.setItem('zsk_' + user(), k); } catch (e) { } }
  function skImg(k, s) { return IMG + 'skins/' + k + (s || '') + '.webp?v=1'; }
  function skPic(k, c) { return '<picture class="zs-p"><source media="(prefers-reduced-motion: reduce)" srcset="' + skImg(k) + '"><img class="' + c + '" alt="" loading="lazy" src="' + skImg(k, '-a') + '"></picture>'; }
  function hero(id) {
    var k = skin(); if (k) return Promise.all([image(skImg(k)), image(skImg(k, '-s'))]).then(function (a) { return new Hero(a[0], a[1], W.PARK_SKINS[k]); }).catch(function () { return hero0(id); }); return hero0(id); // 圖沒載到就用原本的角色，不影響遊戲
  }
  function hero0(id) {
    var cf = (W.PARK_CHARS || {})[id] || {}, u = IMG + 'char-' + id + '.webp';
    return image(u).catch(function () { return image(IMG + 'char-explorer.webp'); }).then(function (im) { return cf.sheet ? image(cf.sheet.img).then(function (s) { return new Hero(im, s, cf.sheet); }, function () { return new Hero(im); }) : new Hero(im); });
  }

  /* ================= 大廳 ================= */
  function stars(n) { return '<span class="zp-st" aria-label="' + n + ' 顆星">' + [1, 2, 3].map(function (i) { return '<i class="' + (i <= n ? 'on' : '') + '">★</i>'; }).join('') + '</span>'; }
  function best(id) { var c = info && info.best && info.best[id], l = load().best[id]; if (c) return { b: c.b, s: c.s, n: c.n, ms: c.ms || {} }; return l || { b: 0, s: 0, n: 0, ms: {} }; }
  function open(id) {
    if (!user()) return toast('請先登入');
    if (!ov) build(); ov.hidden = false; D.body.classList.add('zp-open'); if (W.StarAudio && StarAudio.enter) StarAudio.enter('park', 'park-lobby');
    info = null; noCloud = ''; q = ''; cat = 'all'; if (id && !/^[a-z]+$/.test(id)) id = ''; ov.innerHTML = '<div class="zp-msg">遊樂園開門中…</div>';
    script(BASE + 'list.js?v=' + LISTV).then(function () { draw(); sync(); if (id) detail(id); }).catch(function () { ov.innerHTML = '<div class="zp-msg">遊樂園沒有載入成功，請檢查網路。<button class="zp-b big" data-a="reopen">再試一次</button><button class="zp-b" data-a="close">回首頁</button></div>'; });
  }
  function sync() { // 雲端成績；連不上時清楚說明是練習模式
    if (!cloudOn()) { noCloud = '練習模式：目前沒有連上雲端，可以玩，但不會獲得遊樂幣，也不會上排行榜。'; note(); return Promise.resolve(); }
    return pend().then(function () { return api('pkInfo'); }).then(function (j) { info = j; setSkin(j.sk); noCloud = j.lock ? '現在不能玩：' + j.lock : j.rule && !j.rule.reward ? '老師目前關閉了遊樂幣獎勵，成績和排行榜照常。' : ''; if (ov && !ov.hidden && !R) draw(); else note(); }).catch(function (e) { noCloud = undep(e) ? '練習模式：遊樂園的雲端程式還沒有更新，可以玩，但暫時沒有遊樂幣和排行榜。' : '雲端暫時連不上（' + e.message + '），成績可能無法送出。'; note(); });
  }
  /* 老師設定的開放規則（雲端也會檢查，這裡只負責說明和不讓玩家白等） */
  function off(g) { var r = info && info.rule; return !!(r && !info.staff && (!r.on || r.cats.indexOf(g.cat) >= 0 || r.off.indexOf(g.id) >= 0)); }
  function note() { var n = ov && $('.zp-note'); if (n) { n.hidden = !noCloud; n.textContent = noCloud; } }
  function build() {
    ov = el('div', 'zp-ov'); ov.hidden = true; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '星辰遊樂園'); D.body.appendChild(ov);
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, v = b.dataset.v; if (!R) sfx('click');
      if (a === 'close') return close(); if (a === 'reopen') return open(); if (a === 'cat') { cat = v; return grid(); } if (a === 'game') return detail(v); if (a === 'multi') return multi(v); if (a === 'party') return party(); if (a === 'soon') return toast('「' + v + '」還在製作中，敬請期待！'); if (a === 'world') { location.href = 'world/index.html'; return; } if (a === 'farm') { location.href = 'farm/index.html'; return; } if (a === 'cafe') { location.href = 'cafe/index.html?ch=' + encodeURIComponent(charId()); return; }
      if (a === 'practice') return localPractice(v);
      if (a === 'fav') { var o = load(), i = o.fav.indexOf(v); if (i < 0) o.fav.push(v); else o.fav.splice(i, 1); save(o); D.querySelectorAll('.zp-fav[data-v="' + v + '"]').forEach(function (x) { x.classList.toggle('on', i < 0); x.setAttribute('aria-pressed', i < 0); }); if (cat === 'fav') grid(); return; }
      if (a === 'shop') return shop(); if (a === 'sget') { SH.ask = v; return shopDraw(); } if (a === 'sno') { SH.ask = ''; return shopDraw(); } if (a === 'sbuy') return shopBuy(v); if (a === 'stab') { SH.tab = v; SH.ask = ''; return shopDraw(); } if (a === 'fwear') return shopFrame(v); if (a === 'kwear') return shopSkin(v); if (a === 'swear') { if (W.ZT) ZT.equip(v); return; } if (a === 'shut') return modal(null); if (a === 'mode') { ov.querySelectorAll('.zp-md button').forEach(function (x) { x.classList.toggle('on', x === b); }); return; }
      if (a === 'play') { var m = $('.zp-md .on'); return play(v, m ? m.dataset.v : ''); } if (a === 'rank') return board(v); if (a === 'rtab') return boardTab(v);
      if (R) runClick(a, v);
    });
    ov.addEventListener('input', function (e) { if (e.target.id === 'zpQ') { q = e.target.value.trim().toLowerCase(); grid(); } if (e.target.dataset.vol) setVol(e.target); });
    ov.addEventListener('change', function (e) { if (e.target.id === 'zpRg') board(e.target.value); });
    W.addEventListener('keydown', onKey, true); W.addEventListener('keyup', onKey, true);
    D.addEventListener('visibilitychange', function () { if (D.hidden && R) pause(); }); W.addEventListener('blur', function () { if (R && R.on) { clearKeys(); if (R.canvas) pause(); } });
    W.addEventListener('resize', function () { if (R && R.fit) R.fit(); });
  }
  function close() { if (R) leave(); if (!ov) return; shopOn(false); ov.hidden = true; ov.innerHTML = ''; D.body.classList.remove('zp-open'); if (W.StarAudio && StarAudio.leave) StarAudio.leave('park'); }
  var HEART = '<svg viewBox="0 0 24 22" aria-hidden="true"><path fill="currentColor" d="M12 21C5 15.500 1 11.700 1 7.200 1 3.700 3.700 1 7 1c2 0 3.900 1 5 2.600C13.100 2 15 1 17 1c3.300 0 6 2.700 6 6.200 0 4.500-4 8.300-11 13.800z"/></svg>';
  function heart(id) { var f = load().fav.indexOf(id) >= 0; return '<button class="zp-fav zg-ht' + (f ? ' on' : '') + '" data-a="fav" data-v="' + id + '" aria-label="加入最愛" aria-pressed="' + f + '">' + HEART + '</button>'; }
  function cover(g) { return g.art ? LB + 'g-' + g.art + '.webp?v=1' : BASE + g.id + '/img/cover.webp?v=' + g.v; }
  function draw() {
    var id = charId(), nm = charName(), G = games(), sc = $('.zg-sc'), top = sc ? sc.scrollTop : 0, tot = G.reduce(function (t, g) { return t + best(g.id).s; }, 0), done = G.filter(function (g) { return best(g.id).n; }).length, left = info && info.rule && info.rule.mins ? Math.max(0, info.rule.mins - Math.floor(info.sec / 60)) : -1;
    var row = function (t, a, b, u) { return '<li><span>' + t + '<b>' + (a == null ? '—' : a + ' / ' + b + (u || '')) + '</b></span><i><u style="width:' + (a ? Math.min(100, a / b * 100) : 0) + '%"></u></i></li>'; }, bn = function (k, a, x, t, v) { return '<button data-a="' + a + '"' + (v ? ' data-v="' + v + '"' : '') + ' style="--x:' + x + '%"><img src="' + LB + 'b-' + k + '.webp" alt=""><b>' + t + '</b></button>'; };
    style('https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700;900&display=swap').catch(function () { }); // 沒有內建明體的平板和手機才看得到一樣的字；下載失敗就用裝置的字型
    ov.classList.add('zg-bg');
    ov.innerHTML = '<div class="zg"><header class="zg-hd"><button class="zg-pill" data-a="close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12H4M11 4.500 3.500 12l7.500 7.500"/></svg>返回</button><h2 class="zg-ti"><img src="' + LB + 'plaque.webp" alt=""><b>星辰遊樂園</b><small>Astra Game Arena</small></h2><button class="zg-pill zg-coin" data-a="shop" aria-label="星光遊樂幣，打開兌換商店"><img src="' + LB + 'coin.webp" alt=""><b>' + (info ? info.arcadeCoin : '—') + '</b><small>星光遊樂幣</small><em>兌換商店</em></button></header>' +
      '<aside class="zg-sd"><section class="zg-me"><img src="' + (skin() ? skImg(skin()) : IMG + 'char-' + esc(id) + '.webp') + '" alt=""><div><h3 style="--nf:calc(' + (nm.length > 12 ? 15 : nm.length > 6 ? 19 : 25) + ' * var(--u))">' + esc(nm) + '</h3><img class="zg-dv" src="' + LB + 'divider.webp" alt=""><ul>' + row('累積星星', tot, G.length * 3) + row('今日遊樂幣', info ? info.got : null, info ? info.max : 1) + (left >= 0 ? row('今日可玩', left, info.rule.mins, ' 分') : row('玩過的遊戲', done, G.length)) + '</ul></div></section><div class="zg-nv"><nav class="zg-nl" aria-label="遊戲分類"></nav></div></aside>' +
      '<div class="zg-mn" role="main"><div class="zg-sc"><p class="zp-note" role="status"' + (noCloud ? '' : ' hidden') + '>' + esc(noCloud) + '</p><div class="zg-bn">' + bn('multi', 'multi', 43, '對戰競技場') + bn('party', 'party', 47, '同樂會') + bn('rank', 'rank', 45, '排行榜', esc(load().rec.filter(game)[0] || G[0].id)) + '</div>' +
      '<div class="zg-se"><h3></h3><i></i><label><svg viewBox="0 0 24 24" fill="none" stroke="#5d4650" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15.500 15.500 6 6"/></svg><input id="zpQ" type="search" placeholder="搜尋遊戲" aria-label="搜尋遊戲" value="' + esc(q) + '"></label></div><div class="zg-gr"></div></div></div></div><div class="zp-mask" hidden></div>';
    grid(); if (top) $('.zg-sc').scrollTop = top;
  }
  function localPractice(id) {
    var g = (W.PARK_PRACTICE || []).filter(function(x){return x.id===id;})[0];
    if (!g || busy) return; if (off(g)) return toast('老師目前沒有開放這款遊戲'); busy = 1;
    Promise.all([script('js/arena.js?v=5-reversi'), style('css/arena.css?v=5-reversi')]).then(function(){
      if (ov && !ov.hidden) return W.AstraArena.openPractice(id, W.ZPark._x);
    }).catch(function(e){toast(e.message);}).finally(function(){busy=0;});
  }
  /* 線上多人：第一次進去才下載 */
  function accept(i) { // 從通知接受邀請（任何畫面都可以）：打開遊樂園 → 線上多人 → 進房
    if (!cloudOn()) return toast('線上多人需要登入雲端帳號'); if (window.ZMulti && ZMulti.accept && ZMulti.isOpen()) return ZMulti.accept(i); if (!ov || ov.hidden) open(); multi('', i);
  }
  function multi(g, i) {
    if (busy) return; busy = 1;
    var online = cloudOn(); toast(online ? '連線中…' : '正在開啟五子棋人機練習…');
    Promise.all([script('js/arena.js?v=5-reversi').then(function () { return script('js/multi.js?v=12-audio'); }), style('css/multi.css?v=3'), style('css/arena.css?v=5-reversi')]).then(function () {
      busy = 0; if (!ov || ov.hidden) return;
      if (online) return i ? ZMulti.accept(i) : ZMulti.open(g);
      return W.AstraArena.openPractice(g || 'gomoku', W.ZPark._x);
    }).catch(function (e) { busy = 0; toast(e.message); });
  }
  function party() { if (!cloudOn()) return toast('星語同樂會需要登入雲端帳號'); if (busy) return; busy = 1; toast('連線中…'); Promise.all([script('js/party.js?v=5-audio'), style('css/multi.css?v=3').then(function () { return style('css/party.css?v=1'); })]).then(function () { busy = 0; if (ov && !ov.hidden) ZParty.open(); }).catch(function (e) { busy = 0; toast(e.message); }); }
  function grid() { // 分類：多人和同樂會在上面的橫幅，這裡不重複放
    var o = load(), C = [['all', '全部遊戲']].concat(W.PARK_CATS.filter(function (c) { return c[0] !== 'party' && c[0] !== 'event'; }), [['fav', '我的最愛'], ['rec', '最近玩過']]), nav = $('.zg-nl'), P = W.PARK_PARTY, A = W.PARK_WORLD;
    if (!nav.children.length) nav.innerHTML = C.map(function (c) { return '<button data-a="cat" data-v="' + c[0] + '"><span><img src="' + LB + 'i-' + c[0] + '.webp" alt=""></span>' + c[1] + '</button>'; }).join('');
    nav.querySelectorAll('button').forEach(function (b) { var on = b.dataset.v === cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('.zg-se h3').textContent = C.filter(function (c) { return c[0] === cat; })[0][1];
    var hit = function (g) { return !q || (g.name + (g.tag || '') + (g.desc || '')).toLowerCase().indexOf(q) >= 0; }, at = function (g, c) { return hit(g) && (cat === 'all' || cat === c); };
    var card = function (go, img, name, tag, more, cls) { return '<article class="zg-cd' + (cls || '') + '"><' + go + ' class="zg-cg"><span class="zg-cv"><img loading="lazy" src="' + img + '" alt="">' + (tag ? '<em class="zg-tg">' + esc(tag) + '</em>' : '') + '</span><b><span>' + esc(name) + '</span></b></' + go.split(' ')[0] + '>' + (more || '') + '</article>'; };
    var fm = W.PARK_FARM; if (fm && fm.staff && !(W.ASTRA && W.ASTRA.isTeacher && W.ASTRA.isTeacher())) fm = null; // 測試中的農場：只有管理員看得到
    var L = cat === 'rec' ? o.rec.map(game).filter(Boolean) : games().concat(W.PARK_SOON || []).filter(function (g) { if (fm && g.id === fm.soon) return false; return cat === 'all' || (cat === 'fav' ? !g.soon && o.fav.indexOf(g.id) >= 0 : g.cat === cat); });
    if (cat !== 'rec') { var S = W.PARK_SHOW || [], ix = function (g) { var i = S.indexOf(g.id); return i < 0 ? 99 : i; }; L = L.map(function (g, i) { return [ix(g), i, g]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; }); }
    var h = L.filter(hit).map(function (g) { return g.soon ? card('button data-a="soon" data-v="' + esc(g.name) + '"', cover(g), g.name, '製作中') : card('button data-a="game" data-v="' + g.id + '"', cover(g), g.name, '', heart(g.id), off(g) ? ' off' : ''); }).join('');
    var K = W.PARK_CAFE, gm = W.ASTRA && W.ASTRA.isTeacher && W.ASTRA.isTeacher(); if (K && (!K.staff || gm) && at(K, 'tycoon')) h += card('button data-a="cafe"', 'cafe/img/cover.webp?v=' + K.v, K.name, K.staff ? '測試中' : ''); if (fm && at(fm, 'tycoon')) h += card('button data-a="farm"', LB + 'g-farm.webp?v=' + fm.v, fm.name, fm.staff ? '測試中' : '');
    if (A && at(A, 'action')) h += card('button data-a="world"', 'world/img/cover.webp?v=' + A.v, A.name, '多人');
    h += (W.PARK_MULTI || []).filter(function (g) { return at(g, 'board'); }).map(function (g) { return card('button data-a="multi" data-v="' + g.id + '"', BASE + g.id + '/img/cover.' + (g.svg ? 'svg' : 'webp') + '?v=' + g.v, g.name, '多人'); }).join('');
    h += (W.PARK_PRACTICE || []).filter(function(g){return at(g,'board');}).map(function(g){return card('button data-a="practice" data-v="'+g.id+'"',BASE+g.id+'/img/cover.svg',g.name,'人機對戰');}).join('');
    if (P && q && at(P, '')) h += card('button data-a="party"', BASE + 'party/img/cover.webp?v=' + P.v, P.name, '多人');
    h += (W.PARK_LINKS || []).filter(function (g) { return at(g, g.cat); }).map(function (g) { return card('a href="' + g.url + '" target="_blank" rel="noopener"', g.img, g.name, '另開網站'); }).join('');
    $('.zg-gr').innerHTML = h || '<p class="zp-none">' + (q ? '找不到符合的遊戲。' : cat === 'fav' ? '還沒有最愛的遊戲，點卡片右上角的愛心就能加入。' : cat === 'rec' ? '還沒有玩過遊戲，選一款開始吧！' : '這一類的遊戲還在製作中。') + '</p>';
  }
  function modal(h, cls) { var m = $('.zp-mask'); if (!m) return; shopOn(!!h && cls === 'zg-sh'); m.hidden = !h; m.innerHTML = h ? '<div class="zp-pn ' + (cls || '') + '" role="dialog"><button class="zp-x" data-a="shut" aria-label="關閉">✕</button>' + h + '</div>' : ''; if (h) { var f = m.querySelector('.big') || m.querySelector('button'); if (f) f.focus({ preventScroll: true }); } }
  function how(g) { return '<ul class="zp-how">' + g.how.map(function (x) { return '<li><b>' + x[0] + '</b><span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>'; }
  function detail(id) {
    var g = game(id); if (!g) return; var b = best(id), md = g.modes, def = 0; if (md) { md.forEach(function (m, i) { if (b.ms[m[0]] && g.sum) def = Math.min(md.length - 1, i + 1); }); if (g.diff) def = 1; }
    modal('<div class="zp-dt"><div class="zp-dcw"><img class="zp-dc" src="' + cover(g) + '" alt="">' + heart(id) + '</div><div><h3>' + esc(g.name) + '</h3><p>' + esc(g.desc) + '</p><p class="zp-dl">' + stars(b.s) + '<span>' + (g.sum ? '各關合計' : '最佳') + ' <b>' + b.b.toLocaleString() + '</b></span><span>玩過 <b>' + b.n + '</b> 次</span></p></div></div>' + how(g) +
      (md ? '<div class="zp-md' + (md.length > 6 ? ' many' : '') + '">' + md.map(function (m, i) { return '<button data-a="mode" data-v="' + m[0] + '" class="' + (i === def ? 'on' : '') + '">' + esc(m[1]) + (b.ms[m[0]] ? '<i>' + '★★★'.slice(0, b.ms[m[0]]) + '</i>' : '') + '</button>'; }).join('') + '</div>' : '') +
      '<p class="zp-rw">' + (g.diff && g.check === 'limit' ? '簡單／困難的分數會 ×0.7／×1.4。' : '') + (g.check === 'limit' ? '達到 ' + g.stars.map(function (x) { return x.toLocaleString(); }).join('／') + ' 分得 1／2／3 星。' : '') + '1／2／3 星可得 6／12／20 遊樂幣，每款遊戲每天第一次過關再加 10。</p>' +
      '<div class="zp-act"><button class="zp-b" data-a="rank" data-v="' + id + '">排行榜</button><button class="zp-b big" data-a="play" data-v="' + id + '">開始遊戲</button></div>', 'wide');
  }
  /* 兌換商店：清單、價格、扣幣和發放都由雲端決定（pkShop／pkBuy），這裡只顯示 */
  var SH = { on: false, tab: 't', j: null, err: '', ask: '', busy: false, tx: {} };
  function shopOn(on) { SH.on = on; D.body.classList.toggle('zp-shop', on); } // 讓「獲得新稱號」視窗顯示在商店上面
  function shop(tab) {
    if (tab === 's') SH.tab = 's';
    if (!ov || ov.hidden) { open(); var n = 0, t = setInterval(function () { if ($('.zp-mask')) { clearInterval(t); shop(); } else if (++n > 60 || ov.hidden) clearInterval(t); }, 200); return; } // 從稱號殿堂過來：等大廳載入
    if (R || busy) return; SH.j = null; SH.err = ''; SH.ask = ''; modal('<div class="zg-shb"></div>', 'zg-sh'); shopDraw();
    if (!cloudOn()) { SH.err = '兌換商店需要登入雲端帳號。'; return shopDraw(); } shopLoad();
  }
  function shopLoad() { SH.err = ''; return api('pkShop').then(function (j) { SH.j = j; coins(j.coin); shopDraw(); }).catch(function (e) { SH.err = undep(e) ? '兌換商店的雲端程式還沒有更新，請稍後再來。你的遊樂幣都還在。' : '讀取失敗：' + e.message; shopDraw(); }); }
  function coins(n) { if (info) info.arcadeCoin = n; var b = ov && $('.zg-coin b'); if (b) b.textContent = n; }
  function shopDraw() {
    var b = ov && $('.zg-shb'), j = SH.j; if (!b) return; var f = D.activeElement && b.contains(D.activeElement), top = b.querySelector('.zg-shl'), y = top ? top.scrollTop : 0, df = W.ZT ? ZT.defs() : {}, eq = W.ZT ? ZT.eq() : '', n = function (x) { return (+x || 0).toLocaleString(); }, tb = SH.tab, fm = tb === 'f', sm = tb === 's', km = tb === 'k', src = km ? j && j.skins : fm ? j && j.frames : sm ? j && j.sticks : j && j.list, rowsH;
    var h = '<h3>兌換商店</h3><p class="zg-shc"><img src="' + LB + 'coin.webp" alt="">我的星光遊樂幣<b>' + (j ? n(j.coin) : '—') + '</b></p>';
    if (SH.err) h += '<p class="zp-warn" role="alert">' + esc(SH.err) + '</p>' + (cloudOn() ? '<div class="zp-act"><button class="zp-b" data-a="shop">再試一次</button></div>' : '');
    else if (!j) h += '<p class="zp-wt">讀取商店中…</p>';
    else h += '<div class="zg-stb" role="group" aria-label="商品種類">' + [['t', '稱號'], ['f', '頭像框'], ['s', '貼圖'], ['k', '角色']].map(function (t) { return '<button class="zp-b' + (tb === t[0] ? ' big' : '') + '" data-a="stab" data-v="' + t[0] + '" aria-pressed="' + (tb === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div><p class="zg-sht">' + (fm ? '換到後永久保留。使用中的頭像框會顯示在首頁、排行榜、通訊錄、在線名單和公會，不增加能力。' : sm ? '換到後永久保留。到「星語通訊錄」和好友聊天時，按「貼圖」就能傳送。' : km ? '換到後永久保留。使用後，跑酷、跳躍等動作遊戲和推箱子會由牠代替你的角色出場，不影響分數。' : '稱號只改變外觀，沒有能力加成。換到後永久保留，也可以在「稱號殿堂」更換。') + '</p>' + (!src ? '<p class="zp-warn">' + (fm ? '頭像框' : km ? '出場角色' : '貼圖') + '的雲端程式還沒有更新，請稍後再來。</p>' : '') + '<ul class="zg-shl">' + (rowsH = (src || []).map(function (x) {
      var d = fm ? W.ZF && ZF.has(x.id) : sm ? W.ZS && ZS.has(x.id) : km ? (W.PARK_SKINS || {})[x.id] : df[x.id]; if (!d) return ''; var lack = x.cost - j.coin, ask = SH.ask === x.id && !x.own, act;
      if (x.own && (fm || km)) act = (fm ? j.fr : j.sk) === x.id ? '<button class="zp-b" data-a="' + (fm ? 'fwear' : 'kwear') + '" data-v=""' + (SH.busy ? ' disabled' : '') + '>' + (fm ? '取下' : '換回') + '</button>' : '<button class="zp-b big" data-a="' + (fm ? 'fwear' : 'kwear') + '" data-v="' + x.id + '"' + (SH.busy ? ' disabled' : '') + '>使用</button>';
      else if (x.own && sm) act = '<span class="ok">聊天可用</span>';
      else if (x.own) act = eq === x.id ? '<span class="ok">佩戴中</span>' : '<button class="zp-b" data-a="swear" data-v="' + x.id + '">佩戴</button>';
      else if (ask) act = '<p>兌換後剩 ' + n(-lack) + ' 遊樂幣</p><div><button class="zp-b" data-a="sno"' + (SH.busy ? ' disabled' : '') + '>取消</button><button class="zp-b big" data-a="sbuy" data-v="' + x.id + '"' + (SH.busy ? ' disabled' : '') + '>' + (SH.busy ? '兌換中…' : '確定兌換') + '</button></div>';
      else act = '<button class="zp-b' + (lack > 0 ? '' : ' big') + '" data-a="sget" data-v="' + x.id + '"' + (lack > 0 || SH.busy ? ' disabled' : '') + '>' + (lack > 0 ? '還差 ' + n(lack) : '兌換') + '</button>';
      return '<li class="' + (x.own ? 'own' : ask ? 'ask' : '') + '">' + (fm ? face(charId(), x.id) + '<div class="nm"><b>' + esc(ZF.name(x.id)) + '</b><small>' + ZF.rar(x.id) + '頭像框</small></div>' : sm ? ZS.img(x.id) + '<div class="nm"><b>' + esc(ZS.en(x.id)) + '</b><small>' + ZS.zh(x.id) + '・' + ZS.rar(x.id) + (ZS.anim(x.id) ? '動態' : '') + '貼圖</small></div>' : km ? skPic(x.id, 'zg-skp') + '<div class="nm"><b>' + esc(d.name) + '</b><small>' + d.rar + '出場角色</small></div>' : ZT.badge(d) + '<div class="nm">' + ZT.tag(d.name) + '<small>' + (ZT.RAR[d.rar] || [''])[0] + '稱號</small></div>') + (x.own ? '<span class="ct">' + ((fm && j.fr === x.id) || (km && j.sk === x.id) ? '使用中' : '已擁有') + '</span>' : '<span class="ct"><img src="' + LB + 'coin.webp" alt="遊樂幣">' + n(x.cost) + '</span>') + '<div class="ac">' + act + '</div></li>';
    }).join(''), rowsH || !src ? rowsH : '<li class="no">商店正在整理，請稍後再來。</li>') + '</ul>';
    b.innerHTML = h; var l = b.querySelector('.zg-shl'); if (l) l.scrollTop = y; if (f) { var g = b.querySelector('.ask .big') || b.querySelector('button:not([disabled])'); if (g) g.focus({ preventScroll: true }); }
  }
  function shopBuy(id) {
    var x = SH.j && SH.j.list.concat(SH.j.frames || [], SH.j.sticks || [], SH.j.skins || []).filter(function (y) { return y.id === id; })[0]; if (!x || SH.busy) return; SH.busy = true; shopDraw();
    var tx = SH.tx[id] = SH.tx[id] || 'pk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); // 同一次兌換重試用同一個編號
    api('pkBuy', { id: id, cost: x.cost, txid: tx }).then(function (j) { SH.busy = false; SH.ask = ''; delete SH.tx[id]; x.own = true; if (SH.j) SH.j.coin = j.coin; coins(j.coin); shopDraw(); sfx('win'); toast(j.had ? '你已經擁有這個項目，沒有再扣遊樂幣' : '兌換成功！'); if (W.ZT && !/^(fr|st|sk)_/.test(id)) ZT.sync(true).then(shopDraw); })
      .catch(function (e) { SH.busy = false; SH.ask = ''; toast(e.no ? '沒有兌換：' + e.message : '網路不穩，還不確定有沒有兌換成功，正在重新確認'); shopLoad(); });
  }
  function shopFrame(id) { // 使用或取下頭像框：雲端確認後才換
    if (SH.busy || !SH.j) return; SH.busy = true; shopDraw();
    api('pkFrame', { id: id }).then(function (j) { SH.busy = false; if (SH.j) SH.j.fr = j.fr; if (W.ZF) ZF.set(j.fr); toast(id ? '已換上「' + ZF.name(id) + '」' : '已取下頭像框'); shopDraw(); }).catch(function (e) { SH.busy = false; toast('沒有更換：' + e.message); shopDraw(); });
  }
  function shopSkin(id) { // 換上或換回原本的角色：雲端確認後才換
    if (SH.busy || !SH.j) return; SH.busy = true; shopDraw();
    api('pkSkin', { id: id }).then(function (j) { SH.busy = false; if (SH.j) SH.j.sk = j.sk; setSkin(j.sk); var m = $('.zg-me > img'); if (m) m.src = j.sk ? skImg(j.sk) : IMG + 'char-' + charId() + '.webp'; toast(id ? '「' + W.PARK_SKINS[id].name + '」會代替你出場' : '已換回原本的角色'); shopDraw(); }).catch(function (e) { SH.busy = false; toast('沒有更換：' + e.message); shopDraw(); });
  }
  W.addEventListener('zt-equip', function () { if (SH.on) shopDraw(); });
  /* 排行榜 */
  var RK = null, rtab = 'week', rgame = '';
  function face(ch, fr) { var F = window.ZF && ZF.has(fr) ? ZF : null; var p = (A().presets ? A().presets() : []).filter(function (x) { return x.id === ch; })[0], f = p && p.face || [.5, .25, 1.7, 1.4], id = p ? ch : 'explorer'; var im = '<img alt="" src="' + IMG + 'char-' + id + '.webp" style="width:' + f[2] * 100 + '%;left:' + (50 - f[0] * f[2] * 100) + '%;top:' + (50 - f[1] * f[2] * 100 * f[3]) + '%">'; return '<span class="zp-face' + (F ? F.cls(fr) : '') + '">' + (F ? F.face(im, fr) + F.img(fr) : im) + '</span>'; }
  function board(id) {
    if (!game(id)) id = games()[0].id; rgame = id; RK = null;
    var old = $('.zg-rl'), top = old ? old.scrollTop : -1;
    modal('<div class="zg-rb"><aside class="zg-rs"><img src="' + LB + 'r-hall.webp" alt=""><nav class="zg-rl" aria-label="選擇遊戲">' + games().map(function (g) { return '<button data-a="rank" data-v="' + g.id + '" class="' + (g.id === id ? 'on' : '') + '" aria-pressed="' + (g.id === id) + '"><img src="' + cover(g) + '" alt=""><span>' + esc(g.name) + '</span></button>'; }).join('') + '</nav></aside><div class="zg-rm"><h3>排行榜</h3><div class="zg-rt"><b>' + esc(game(id).name) + '</b><select id="zpRg" aria-label="選擇遊戲">' + games().map(function (g) { return '<option value="' + g.id + '"' + (g.id === id ? ' selected' : '') + '>' + esc(g.name) + '</option>'; }).join('') + '</select><button data-a="rtab" data-v="week">本週</button><button data-a="rtab" data-v="all">總榜</button></div><div class="zp-rl"></div></div></div>', 'zg-rk'); boardTab(rtab);
    var nl = $('.zg-rl'), on = nl.querySelector('.on'); nl.scrollTop = top >= 0 ? top : Math.max(0, on.offsetTop - nl.offsetTop - 60);
    if (!cloudOn()) { RK = { err: '沒有連上雲端，看不到排行榜。' }; return boardTab(rtab); }
    api('pkRank', { g: id }).then(function (j) { if (rgame === id) { RK = j; boardTab(rtab); } }).catch(function (e) { if (rgame === id) { RK = { err: undep(e) ? '遊樂園的雲端程式還沒有更新，排行榜暫時不能使用。' : '讀取失敗：' + e.message }; boardTab(rtab); } });
  }
  function boardTab(t) {
    rtab = t; var b = $('.zp-rl'); if (!b) return; ov.querySelectorAll('[data-a="rtab"]').forEach(function (x) { x.classList.toggle('on', x.dataset.v === t); });
    if (!RK) { b.innerHTML = '<p class="zp-none">讀取中…</p>'; return; } if (RK.err) { b.innerHTML = '<p class="zp-none">' + esc(RK.err) + '</p>'; return; } var v = RK[t];
    var pod = function (r) { var x = v.list[r - 1], c = x && (A().presets ? A().presets() : []).some(function (p) { return p.id === x.ch; }) ? x.ch : 'explorer'; return '<li class="p' + r + (x ? x.me ? ' me' : '' : ' no') + '">' + (x ? '<img src="' + IMG + 'char-' + c + '.webp" alt="">' : '') + '<div><i>' + r + '</i><span>' + (x ? esc(x.n) : '等你上榜') + '</span>' + (x ? '<b>' + x.s.toLocaleString() + '</b>' : '') + '</div></li>'; };
    b.innerHTML = '<ul class="zg-pd">' + pod(2) + pod(1) + pod(3) + '</ul>' + (v.list.length > 3 ? '<ol>' + v.list.slice(3).map(function (x) { return '<li class="' + (x.me ? 'me' : '') + '"><i>' + x.r + '</i>' + face(x.ch, x.fr) + '<span>' + esc(x.n) + '</span><b>' + x.s.toLocaleString() + '</b></li>'; }).join('') + '</ol>' : '<p class="zp-none">' + (v.list.length ? '還有很多空位，快來挑戰！' : t === 'week' ? '這週還沒有人上榜，來當第一名吧！' : '還沒有人上榜，來當第一名吧！') + '</p>') + '<p class="zp-mine">' + (v.me ? '我的名次：第 ' + v.me + ' 名（' + v.sc.toLocaleString() + '）' : info && info.rank === false ? '老師和管理員帳號不列入排行' : '我還沒有上榜') + '</p>';
  }

  /* ================= 遊戲執行 ================= */
  function play(id, mode) {
    var g = game(id); if (!g || busy) return; modal(null); busy = 1;
    if (R) destroy(); R = { g: g, mode: mode || '', on: false, st: 'load', t: 0, keys: {}, press: {}, ck: [], ptrs: [], score: 0, tm: [], stick: { x: 0, y: 0 }, touch: W.matchMedia && matchMedia('(pointer: coarse)').matches };
    if (!run || !run.isConnected) { run = el('div', 'zp-run'); ov.appendChild(run); } run.innerHTML = '<div class="zp-top"><button class="zp-pb" data-a="pause" aria-label="暫停">Ⅱ</button><b class="zp-nm">' + esc(g.name) + '</b><div class="zp-hud"></div><span class="zp-sc"><small>分數</small><b>0</b></span></div><div class="zp-stage"></div><div class="zp-pads"></div><div class="zp-lay"></div>';
    D.body.classList.add('zp-play'); if (W.StarAudio && StarAudio.enter) StarAudio.enter('park-run', 'park-' + id); actx();
    var me = R, o = load(); o.rec = [id].concat(o.rec.filter(function (x) { return x !== id; })).slice(0, 12); save(o);
    layer('<h3>' + esc(g.name) + '</h3><p>載入遊戲中…</p><div class="zp-bar"><i></i></div>', 'load');
    var bar = function (p) { var i = run.querySelector('.zp-bar i'); if (i) i.style.width = Math.round(p * 100) + '%'; }, dir = BASE + id + '/', v = '?v=' + g.v;
    var S = begin(id); S.catch(function () { }); var chain = script(BASE + 'shared/rng.js?v=1').then(function () { return g.check === 'replay' ? script(dir + 'rules.js' + v) : 0; }).then(function () { return Promise.all([script(dir + 'game.js' + v), style(dir + 'game.css' + v)]); });
    chain.then(function () {
      bar(.3); var d = DEF[id]; if (!d) throw new Error('遊戲程式不完整'); me.def = d; me.img = {}; var names = d.imgs || [], n = 0;
      return Promise.all(names.map(function (k) { return image(dir + 'img/' + k + '.webp' + v).then(function (im) { me.img[k] = im; bar(.3 + .6 * ++n / (names.length + 1)); }); }).concat(hero(charId()).then(function (h) { me.hero = h; }), d.load ? [d.load(function (f) { return script(dir + f + v); })] : []));
    }).then(function () { return S; }).then(function () { busy = 0; if (R !== me) return; bar(1); R.st = 'ready'; ready(); }).catch(function (e) { busy = 0; if (R === me) fail(e, 'load'); });
  }
  /* 向雲端拿這一局的編號和種子；拿不到就用練習模式玩 */
  function begin(id) {
    if (sess && sess.g === id && !sess.used && sess.sid && Date.now() - sess.at < 3 * 3600e3) return Promise.resolve(); // 上一局結算時雲端已經給了下一局的編號
    var loc = function (why) { sess = { g: id, seed: Math.floor(Math.random() * 4294967295), local: why, used: 0 }; };
    if (!cloudOn()) { loc('沒有連上雲端'); return Promise.resolve(); }
    var to = new Promise(function (ok) { setTimeout(function () { ok(null); }, 12000); });
    return Promise.race([api('pkStart', { g: id, used: spare() }), to]).then(function (j) { if (!j) return loc('雲端回應太慢'); spare(0); if (j.lock) throw Object.assign(new Error(j.lock), { lock: 1 }); sess = { g: id, sid: j.sid, seed: j.seed, used: 0, at: Date.now() }; }).catch(function (e) { if (e.lock) throw e; loc(undep(e) ? '雲端程式還沒有更新' : e.message); });
  }
  /* 沒有結算就離開的秒數，下次開局時一起回報，才能正確計算每天的遊玩時間 */
  function spare(add) { var k = 'zp_used_' + user(), n = +localStorage.getItem(k) || 0; if (add === undefined) return Math.floor(n); try { if (add) localStorage.setItem(k, n + add); else localStorage.removeItem(k); } catch (e) { } }
  function layer(h, cls) { var l = run.querySelector('.zp-lay'); l.className = 'zp-lay ' + (cls || ''); l.innerHTML = h ? '<div class="zp-pn">' + h + '</div>' : ''; l.hidden = !h; if (h) { var f = l.querySelector('.big'); if (f) f.focus({ preventScroll: true }); } }
  function volUI() { return '<div class="zp-vol"><label><span>音效</span><input type="range" min="0" max="100" step="5" data-vol="s" value="' + Math.round(vol.s * 100) + '"></label><label><span>音樂</span><input type="range" min="0" max="100" step="5" data-vol="m" value="' + Math.round(vol.m * 100) + '"></label></div>'; }
  function setVol(i) { var k = i.dataset.vol === 's' ? 'sfx' : 'bgm', v = i.value / 100; if (v) { W.AM.set('mute', false); W.AM.set(k, v); } W.AM.set('on.' + k, v > 0); if (k === 'sfx') sfx('click'); }
  function ready() { layer('<h3>' + esc(R.g.name) + modeName() + '</h3>' + how(R.g) + (sess.local ? '<p class="zp-warn">練習模式（' + esc(sess.local) + '）：不會獲得遊樂幣，也不會上排行榜。</p>' : '') + volUI() + '<div class="zp-act"><button class="zp-b" data-a="quit">回大廳</button><button class="zp-b big" data-a="start">開始</button></div>', 'ready'); }
  function modeName() { var m = (R.g.modes || []).filter(function (x) { return x[0] === R.mode; })[0]; return m ? '<small>' + esc(m[1]) + '</small>' : ''; }
  function runClick(a, v) {
    if (a === 'pause') { sfx('click'); return pause(); } if (a === 'resume') return resume(); if (a === 'start') return start(); if (a === 'quit') { leave(); return; }
    if (a === 'again') return again(R.mode); if (a === 'next') return again(v); if (a === 'finish') { resume(true); return R.api.over({ quit: 1 }); }
    if (a === 'retry') { var id = R.g.id, m = R.mode; sess = null; return play(id, m); } if (a === 'resend') return send(R.pend); if (a === 'help') return layer('<h3>操作說明</h3>' + how(R.g) + '<div class="zp-act"><button class="zp-b big" data-a="pback">返回</button></div>', 'pause'); if (a === 'pback') return pauseUI();
    if (a === 'pick' && R.pick) { var f = R.pick; R.pick = null; layer(''); R.on = true; f(+v); R.last = 0; }
  }
  function again(mode) { var g = R.g, me = R, id = g.id; if (sess && sess.sid && !sess.used && !R.done) sess = null; me.on = false; layer('<p>準備新的一局…</p>', 'load'); begin(id).catch(function (e) { if (R === me) fail(e, 'load'); throw e; }).then(function () { if (R !== me) return; var o = R; stop(); R = { g: g, mode: mode, on: false, st: 'ready', t: 0, keys: {}, press: {}, ck: [], ptrs: [], score: 0, tm: [], stick: { x: 0, y: 0 }, touch: o.touch, def: o.def, img: o.img, hero: o.hero }; start(); }).catch(function () { }); }
  function start() {
    layer(''); var st = run.querySelector('.zp-stage'); st.innerHTML = ''; st.style.cssText = ''; run.querySelector('.zp-hud').innerHTML = ''; run.querySelector('.zp-pads').innerHTML = ''; run.querySelector('.zp-sc b').textContent = '0';
    sess.used = 1; R.sess = sess; R.done = false; R.st = 'play'; R.on = true; R.api = makeApi(st); clearKeys();
    try { R.inst = R.def.create(R.api) || {}; if (R.fit) R.fit(); if (R.inst.start) R.inst.start(); } catch (e) { return fail(e, 'run'); }
    music(true); R.last = 0; loop();
  }
  function mul(g, m) { return g.diff && g.check === 'limit' ? { e: 0.7, h: 1.4 }[m] || 1 : 1; } // 難度倍率（和雲端 PK_MUL 一樣）
  function safeCall(f) { try { f(); return true; } catch (e) { fail(e, 'run'); return false; } }
  function loop() {
    var me = R; if (!me || me.raf) return;
    var tick = function (now) {
      if (R !== me || me.dead) return; me.raf = requestAnimationFrame(tick); if (!me.on) { me.last = 0; return; } if (!me.last) { me.last = now; return; }
      var dt = Math.min(.1, (now - me.last) / 1000); me.last = now; if (D.hidden) return; if (!advance(me, dt)) return;
      if (me.canvas) { me.slow = (me.slow || 0) * .95 + dt * .05; if (me.slow > .027 && me.t - (me.lowAt || 0) > 3 && me.dpr > 1) { me.dpr = Math.max(1, me.dpr - .5); me.lowAt = me.t; me.slow = 0; me.fit(); } } // 跑不動時自動降低解析度
    };
    me.raf = requestAnimationFrame(tick);
  }
  function advance(me, dt) { // 固定每秒 60 步，快慢裝置的遊戲速度都一樣
    if (me.upd) { me.acc = (me.acc || 0) + dt; var n = 0; while (me.acc >= 1 / 60 && n++ < 8 && me.on && R === me) { me.acc -= 1 / 60; me.t += 1 / 60; if (!safeCall(function () { me.upd(1 / 60); timers(1 / 60); })) return false; me.press = {}; } if (n > 8) me.acc = 0; if (me.drw && R === me && !me.dead) { if (!safeCall(me.drw)) return false; } }
    else { me.t += dt; if (!safeCall(function () { if (me.tick) me.tick(dt); timers(dt); })) return false; } return true;
  }
  function timers(dt) { var L = R.tm; if (!L.length) return; for (var i = 0; i < L.length; i++) L[i][0] -= dt; var due = L.filter(function (x) { return x[0] <= 0; }); if (due.length) { R.tm = L.filter(function (x) { return x[0] > 0; }); due.forEach(function (x) { x[1](); }); } }
  function pause() { if (!R || R.st !== 'play' || !R.on) return; R.on = false; clearKeys(); music(false, true); pauseUI(); }
  function pauseUI() { layer('<h3>暫停中' + modeName() + '</h3>' + volUI() + '<div class="zp-act col"><button class="zp-b big" data-a="resume">繼續遊戲</button><button class="zp-b" data-a="again">重新開始</button><button class="zp-b" data-a="help">操作說明</button>' + (R.g.quit ? '<button class="zp-b" data-a="finish">結束並結算</button>' : '') + '<button class="zp-b" data-a="quit">離開（不計成績）</button></div>', 'pause'); }
  function resume(quiet) { if (!R || R.st !== 'play') return; layer(''); R.on = true; R.last = 0; if (!quiet) music(true); }
  function stop() { if (!R) return; if (R.st === 'play' && !R.dead && R.t > 1) spare(R.t); try { if (W.speechSynthesis) speechSynthesis.cancel(); } catch (e) { } R.dead = 1; R.on = false; if (R.raf) cancelAnimationFrame(R.raf); if (R.off) R.off.forEach(function (f) { f(); }); try { if (R.inst && R.inst.destroy) R.inst.destroy(); } catch (e) { } }
  function destroy() { stop(); R = null; }
  function leave() { if (sess && sess.used) sess = null; destroy(); busy = 0; music(false); if (run) run.remove(); run = null; D.body.classList.remove('zp-play'); if (W.StarAudio && StarAudio.leave) StarAudio.leave('park-run'); if (ov && !ov.hidden) { draw(); } }
  function fail(e, w) { // 遊戲出錯：停下來、說清楚、可以重來
    if (!R) return; if (e.lock) { stop(); R.st = 'err'; return layer('<h3>現在不能玩</h3><p>' + esc(e.message) + '</p><div class="zp-act"><button class="zp-b big" data-a="quit">回大廳</button></div>', 'err'); } try { console.error('[星辰遊樂園]', R.g.id, e); } catch (x) { } if (w === 'run') stop(); R.on = false; R.st = 'err'; music(false);
    layer('<h3>' + (w === 'load' ? '遊戲沒有載入成功' : '遊戲發生問題，已經停止') + '</h3><p>' + (w === 'load' ? esc(e.message) + '，請檢查網路後再試一次。' : '這一局不會計分，其他資料不受影響。如果一直發生，請告訴老師是哪一款遊戲。') + '</p><p class="zp-err">' + esc(String(e && e.message || e).slice(0, 120)) + '</p><div class="zp-act"><button class="zp-b" data-a="quit">回大廳</button><button class="zp-b big" data-a="retry">再試一次</button></div>', 'err');
  }

  /* ---------- 結算 ---------- */
  function pkey() { return 'zp_pend_' + user(); } // 沒送出去的成績（只留最近一筆），下次進大廳自動補送；雲端不會重複發
  function pend() { var p = null; try { p = JSON.parse(localStorage.getItem(pkey()) || 'null'); } catch (e) { } if (!p || Date.now() - p.t > 6 * 3600e3 || !p.d) return Promise.resolve(); return api('pkEnd', p.d).then(function (j) { localStorage.removeItem(pkey()); if (j.coin) toast('補送上一局成績：獲得 ' + j.coin + ' 遊樂幣'); }).catch(function (e) { if (e.no && !undep(e)) localStorage.removeItem(pkey()); }); }
  function over(o) {
    if (!R || R.done || R.st !== 'play') return; o = o || {}; var g = R.g, S = R.sess; R.done = true; R.st = 'over'; clearKeys(); var dur = Math.max(1, Math.floor(R.t)), r = { score: Math.max(0, o.score != null ? Math.floor(o.score * mul(g, R.mode)) : R.score), win: !!o.win };
    if (g.check === 'replay') { try { var x = pkReplay(g.id, S.seed, R.mode, o.log != null ? o.log : R.logf ? R.logf() : '', dur); if (x) r = x; else r.bad = 1; } catch (e) { r.bad = 1; } }
    r.stars = r.stars != null ? r.stars : g.stars.filter(function (v) { return r.score >= v; }).length; R.res = r; R.extra = o.extra || ''; music(false); sfx(r.win || r.stars > 0 ? 'win' : 'lose');
    if (r.score > 0) keep(g, r);
    var data = { g: g.id, sid: S.sid, dur: dur, mode: R.mode, ch: charId() }; if (g.check === 'replay') data.log = o.log != null ? o.log : R.logf ? R.logf() : ''; else { data.score = r.score; data.win = r.win ? 1 : 0; }
    var me = R; setTimeout(function () { if (R !== me) return; R.on = false; if (S.local || dur < g.min || r.bad) { result(S.local ? '練習模式（' + S.local + '），這一局沒有遊樂幣，也不列入排行榜。' : dur < g.min ? '這一局太短，不列入成績。' : '這一局的紀錄不完整，不列入成績。'); } else send(data); }, o.quit ? 0 : 900);
  }
  function keep(g, r) { var o = load(), b = o.best[g.id] || { b: 0, s: 0, n: 0, m: {}, ms: {} }; b.m = b.m || {}; b.ms = b.ms || {}; b.n++; b.s = Math.max(b.s, r.stars); if (g.modes) b.ms[R.mode] = Math.max(b.ms[R.mode] || 0, r.stars); if (g.sum) { b.m[R.mode] = Math.max(b.m[R.mode] || 0, r.score); b.b = Object.keys(b.m).reduce(function (t, k) { return t + b.m[k]; }, 0); } else b.b = Math.max(b.b, r.score); o.best[g.id] = b; save(o); }
  function send(data) {
    var me = R; R.pend = data; try { localStorage.setItem(pkey(), JSON.stringify({ t: Date.now(), d: data })); } catch (e) { } result('', 1);
    api('pkEnd', data).then(function (j) {
      try { localStorage.removeItem(pkey()); } catch (e) { } if (info) { info.arcadeCoin = j.total; info.got = j.got; if (j.sec != null) info.sec = j.sec; if (j.rec) info.best[data.g] = j.rec; } if (j.next && (!sess || sess.used)) sess = { g: data.g, sid: j.next.sid, seed: j.next.seed, used: 0, at: Date.now() };
      if (R !== me || !R.done) return; R.res.score = j.score; R.res.stars = j.stars; R.res.cloud = j; result('');
    }).catch(function (e) { var no = e.no && !undep(e); if (no) try { localStorage.removeItem(pkey()); } catch (x) { } if (R !== me || !R.done) return; result(no ? '成績沒有列入：' + e.message : '成績還沒送出（' + e.message + '）。已經先存起來，可以按「重新送出」，或下次進遊樂園時自動補送。', 0, !no); });
  }
  function result(msg, wait, re) {
    var r = R.res, g = R.g, c = r.cloud, i = (g.modes || []).map(function (m) { return m[0]; }).indexOf(R.mode), nx = g.sum && r.win && g.modes[i + 1];
    layer('<h3>' + (r.win ? '過關成功！' : r.stars ? '挑戰完成！' : '再接再厲！') + modeName() + '</h3><p class="zp-rs">' + stars(r.stars) + '</p><p class="zp-rn">' + r.score.toLocaleString() + '<small> 分</small></p>' + (c && c.nb ? '<p class="zp-nb">新的最佳紀錄！</p>' : '') +
      (wait ? '<p class="zp-wt">成績送出中…</p>' : c ? '<p class="zp-get"><img src="' + IMG + 'coin.webp" alt="">遊樂幣 +' + c.coin + (c.first ? '<small>（含今日首次加成）</small>' : '') + '</p><p class="zp-wt">' + (c.off ? '老師目前關閉了遊樂幣獎勵，成績照樣計算。' : c.full ? '今天的遊樂幣已達上限 ' + c.max + '，成績照樣計算。' : '今日 ' + c.got + ' / ' + c.max + '，目前共有 ' + c.total) + '</p>' : '') + (msg ? '<p class="zp-warn">' + esc(msg) + '</p>' : '') + (R.extra ? '<div class="zp-ex">' + R.extra + '</div>' : '') +
      '<div class="zp-act"><button class="zp-b" data-a="quit">回大廳</button>' + (re ? '<button class="zp-b" data-a="resend">重新送出</button>' : '') + '<button class="zp-b' + (nx ? '' : ' big') + '" data-a="again">再玩一次</button>' + (nx ? '<button class="zp-b big" data-a="next" data-v="' + nx[0] + '">下一關</button>' : '') + '</div>', 'over');
  }

  /* ================= 提供給遊戲的功能 ================= */
  var KM = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ' ': 'a', Enter: 'a', z: 'b', Z: 'b', x: 'b', X: 'b', Shift: 'b' };
  function clearKeys() { if (R) { R.keys = {}; R.press = {}; R.stick = { x: 0, y: 0 }; if (R.ptr) R.ptr.down = false; } }
  function hitKey(k) { if (!R || !R.on || R.done) return; if (!R.keys[k]) R.press[k] = 1; R.keys[k] = 1; R.ck.slice().forEach(function (f) { safeCall(function () { f(k); }); }); }
  function onKey(e) {
    if (!ov || ov.hidden || W.ZMulti && ZMulti.isOpen() || W.ZParty && ZParty.isOpen()) return; var up = e.type === 'keyup';
    if (!R) { if (!up && e.key === 'Escape') { e.stopPropagation(); var m = $('.zp-mask'); if (m && !m.hidden) modal(null); else close(); } return; }
    e.stopPropagation(); if (!up && (e.key === 'Escape' || e.key === 'p' || e.key === 'P')) { e.preventDefault(); if (R.st === 'play' && !R.pick) { if (R.on) pause(); else resume(); } return; }
    if (R.st !== 'play' || !R.on || e.ctrlKey || e.metaKey || e.altKey) return; var k = KM[e.key] || (/^[1-9]$/.test(e.key) ? e.key : ''); if (!k) return; e.preventDefault(); if (up) { R.keys[k] = 0; return; } if (!e.repeat || R.rep) hitKey(k);
  }
  function makeApi(st) {
    var me = R, off = me.off = [], z = {
      stage: st, img: me.img, hero: me.hero, mode: me.mode, seed: me.sess.seed, touch: me.touch, sfx: sfx, esc: esc, el: el, font: getComputedStyle(D.body).fontFamily, rand: pkRng(me.sess.seed), keys: me.keys,
      ri: function (a, b) { return a + Math.floor(z.rand() * (b - a + 1)); }, pick: function (a) { return a[Math.floor(z.rand() * a.length)]; }, clamp: function (v, a, b) { return Math.max(a, Math.min(b, v)); },
      time: function () { return me.t; }, playing: function () { return me.on && !me.done; }, done: function () { return !!me.done; }, over: function (o) { if (R === me) over(o); },
      d: Math.max(0, 'enh'.indexOf(me.mode)), score: function (n) { me.score = Math.max(0, Math.floor(n * mul(me.g, me.mode))); var b = run.querySelector('.zp-sc b'); b.textContent = me.score.toLocaleString(); },
      hud: function (h) { var x = run.querySelector('.zp-hud'); if (x._h !== h) { x._h = h; x.innerHTML = h; } },
      hearts: function (n, m) { var s = ''; for (var i = 0; i < m; i++) s += '<img alt="" class="' + (i < n ? '' : 'off') + '" src="' + IMG + 'heart.webp">'; return '<span class="zp-ht" aria-label="剩下 ' + n + ' 顆心">' + s + '</span>'; },
      log: function (f) { me.logf = f; }, after: function (s, f) { me.tm.push([s, f]); }, onKey: function (f, rep) { me.ck.push(f); if (rep) me.rep = 1; }, tick: function (f) { me.tick = f; },
      key: function (k) { return !!me.keys[k]; }, hit: function (k) { return !!me.press[k]; },
      axis: function () { var x = (me.keys.right ? 1 : 0) - (me.keys.left ? 1 : 0) || me.stick.x, y = (me.keys.down ? 1 : 0) - (me.keys.up ? 1 : 0) || me.stick.y, l = Math.hypot(x, y); return l > 1 ? { x: x / l, y: y / l } : { x: x, y: y }; },
      bg: function (k) { st.style.background = 'url(' + me.img[k].src + ') center / cover'; },
      /* 畫布：w、h 是遊戲座標的 [最小, 最大]，會自動縮放到剛好放進畫面 */
      canvas: function (o) {
        var c = el('canvas', 'zp-cvs'), g = c.getContext('2d'), V = { cv: c, g: g, w: o.w[0], h: o.h[0], s: 1 }; st.appendChild(c); me.canvas = V; me.dpr = Math.min(2, W.devicePixelRatio || 1);
        me.fit = function () { var W1 = st.clientWidth || 360, H1 = st.clientHeight || 560, s = Math.min(W1 / o.w[0], H1 / o.h[0]); V.w = Math.min(o.w[1], W1 / s); V.h = Math.min(o.h[1], H1 / s); V.s = s; c.style.width = V.w * s + 'px'; c.style.height = V.h * s + 'px'; c.width = Math.round(V.w * s * me.dpr); c.height = Math.round(V.h * s * me.dpr); if (V.onfit) V.onfit(); if (me.drw && me.t > 0) safeCall(me.drw); };
        me.fit(); me.ptr = { x: V.w / 2, y: V.h / 2, down: false, used: false }; V.ptr = me.ptr;
        var ids = {}, at = function (e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) / V.s, (e.clientY - r.top) / V.s]; };
        var h = function (e) { if (!me.on || me.done) return; var p = at(e), t = e.type === 'pointerdown' ? 'down' : e.type === 'pointermove' ? 'move' : 'up'; if (e.pointerType !== 'mouse') me.touch = z.touch = true; if (t === 'down') { ids[e.pointerId] = 1; try { st.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); } if (t === 'up') delete ids[e.pointerId]; me.ptr.x = p[0]; me.ptr.y = p[1]; me.ptr.down = Object.keys(ids).length > 0; me.ptr.used = true; me.ptrs.slice().forEach(function (f) { safeCall(function () { f(t, p[0], p[1], e.pointerId, e.pointerType); }); }); };
        ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (n) { st.addEventListener(n, h); off.push(function () { st.removeEventListener(n, h); }); }); st.oncontextmenu = function (e) { e.preventDefault(); }; return V; // 接在整個遊戲區：手機橫拿時按在畫布兩側也有反應
      },
      onPtr: function (f) { me.ptrs.push(f); },
      loop: function (u, d) { me.upd = u; me.drw = function () { var V = me.canvas, g = V.g, k = V.s * me.dpr; g.setTransform(k, 0, 0, k, 0, 0); d(g, V.w, V.h); }; },
      cover: function (g, im, w, h, dx) { var s = Math.max(w / im.width, h / im.height); g.drawImage(im, (w - im.width * s) / 2 + (dx || 0), (h - im.height * s) / 2, im.width * s, im.height * s); },
      sprite: function (g, im, x, y, h, o) { var w = h * im.width / im.height; if (o && (o.rot || o.flip || o.alpha != null)) { g.save(); g.translate(x, y); if (o.flip) g.scale(-1, 1); if (o.rot) g.rotate(o.rot); if (o.alpha != null) g.globalAlpha = o.alpha; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); } else g.drawImage(im, x - w / 2, y - h / 2, w, h); },
      text: function (g, s, x, y, size, col, al) { g.font = '900 ' + size + 'px ' + z.font; g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.lineWidth = size / 5; g.strokeStyle = 'rgba(40,12,80,.85)'; g.lineJoin = 'round'; g.strokeText(s, x, y); g.fillStyle = col || '#fff'; g.fillText(s, x, y); },
      parts: function () { // 粒子與飄字（最多 160 個，手機也順）
        var P = [], T = []; return { burst: function (x, y, c, n, v) { for (var i = 0; i < n && P.length < 160; i++) { var a = Math.random() * 6.28, s = (v || 160) * (.3 + Math.random() * .7); P.push([x, y, Math.cos(a) * s, Math.sin(a) * s, .5 + Math.random() * .3, c, 2 + Math.random() * 3]); } }, text: function (x, y, s, c) { if (T.length < 24) T.push([x, y, s, c, .9]); },
          update: function (dt) { for (var i = P.length; i--;) { var p = P[i]; p[0] += p[2] * dt; p[1] += p[3] * dt; p[3] += 260 * dt; if ((p[4] -= dt) <= 0) P.splice(i, 1); } for (i = T.length; i--;) { T[i][1] -= 46 * dt; if ((T[i][4] -= dt) <= 0) T.splice(i, 1); } },
          draw: function (g) { P.forEach(function (p) { g.globalAlpha = Math.min(1, p[4] * 2.5); g.fillStyle = p[5]; g.beginPath(); g.arc(p[0], p[1], p[6], 0, 7); g.fill(); }); g.globalAlpha = 1; T.forEach(function (t) { g.globalAlpha = Math.min(1, t[4] * 2); z.text(g, t[2], t[0], t[1], 18, t[3]); }); g.globalAlpha = 1; } };
      },
      /* 觸控按鈕：[{k:'a', t:'跳'}…]；bar:true 放在畫面下方一排，不會蓋住遊戲 */
      pad: function (o) {
        var p = run.querySelector('.zp-pads'); p.className = 'zp-pads' + (me.touch || o.always ? ' on' : '') + (o.cross ? ' cross' : '') + (o.bar ? ' bar' : '');
        (o.btn || []).forEach(function (b) { var e = el('button', 'zp-pbtn b-' + b.k, b.t); e.type = 'button'; e.setAttribute('aria-label', b.n || b.t); var dn = function (ev) { ev.preventDefault(); hitKey(b.k); e.classList.add('dn'); clearInterval(e._i); if (o.rep) e._i = setInterval(function () { if (R === me && me.on) hitKey(b.k); }, 190); }, upf = function () { me.keys[b.k] = 0; e.classList.remove('dn'); clearInterval(e._i); }; e.addEventListener('pointerdown', dn); ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { e.addEventListener(n, upf); }); e.addEventListener('contextmenu', function (ev) { ev.preventDefault(); }); off.push(function () { clearInterval(e._i); }); p.appendChild(e); }); z.padEl = p;
      },
      stick: function () { // 浮動搖桿：按在畫面哪裡，哪裡就是中心
        var s = null; me.stk = function () { return s; }; z.onPtr(function (t, x, y, id, ty) { if (ty === 'mouse' && t !== 'up' && !(s && s.id === id)) { if (t !== 'down') return; } if (t === 'down' && !s) s = { id: id, x: x, y: y, cx: x, cy: y }; else if (s && s.id === id) { if (t === 'up') { s = null; me.stick = { x: 0, y: 0 }; return; } s.cx = x; s.cy = y; var dx = x - s.x, dy = y - s.y, l = Math.hypot(dx, dy); if (l > 60) { s.x = x - dx / l * 60; s.y = y - dy / l * 60; } var m = Math.min(1, l / 42); me.stick = l < 6 ? { x: 0, y: 0 } : { x: dx / l * m, y: dy / l * m }; } });
        return function (g) { if (!s) return; g.globalAlpha = .35; g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x, s.y, 50, 0, 7); g.fill(); g.globalAlpha = .75; g.fillStyle = '#7c3aed'; g.beginPath(); g.arc(s.x + me.stick.x * 38, s.y + me.stick.y * 38, 22, 0, 7); g.fill(); g.globalAlpha = 1; };
      },
      swipe: function (e, f) { var s = null; e.style.touchAction = 'none'; e.addEventListener('pointerdown', function (v) { s = [v.clientX, v.clientY]; }); var mv = function (v) { if (!s || !z.playing()) return; var dx = v.clientX - s[0], dy = v.clientY - s[1]; if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return; s = null; safeCall(function () { f(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'); }); }; e.addEventListener('pointermove', mv); e.addEventListener('pointerup', function (v) { mv(v); s = null; }); e.addEventListener('pointercancel', function () { s = null; }); },
      choose: function (title, L, f) { me.on = false; clearKeys(); me.pick = f; layer('<h3>' + esc(title) + '</h3><div class="zp-pk">' + L.map(function (x, i) { return '<button data-a="pick" data-v="' + i + '"><img alt="" src="' + x.img + '"><b>' + esc(x.t) + '</b><span>' + esc(x.d) + '</span></button>'; }).join('') + '</div>', 'pick'); var b = run.querySelector('.zp-pk button'); if (b) b.focus({ preventScroll: true }); },
      guard: function (f) { return function () { var a = arguments, me2 = this; if (R !== me) return; safeCall(function () { f.apply(me2, a); }); }; }
    }; return z;
  }
  W.ZPark = { _x: { esc: esc, el: el, face: face, sfx: sfx, actx: actx, volUI: volUI, setVol: setVol, toast: toast, api: api, undep: undep, image: image, script: script, style: style, user: user, sync: sync }, accept: accept, shop: shop, open: open, close: close, isOpen: function () { return !!(ov && !ov.hidden); }, define: function (id, d) { DEF[id] = d; }, play: play,
    _t: { R: function () { return R; }, step: function (s) { var me = R, n = Math.round(s * 60); for (var i = 0; i < n && R === me && me.on; i++) if (!advance(me, 1 / 60)) break; }, key: hitKey, up: function (k) { if (R) R.keys[k] = 0; }, over: over } }; // _t：自動測試用
})();
