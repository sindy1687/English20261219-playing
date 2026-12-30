/* ===== 星辰守護戰：星願召喚動畫（粒子、魔法陣、翻牌、SSR 展示）。抽卡計算在 cardgame.js，這裡只負責演出 =====
   從 cardgame.js 拆出來的程式，要在 js/cardgame.js 之前載入；由 cardgame.js 把共用工具（K）交進來後才開始執行。
   K.名稱：會變動的共用變數，每次都讀最新的值。改了內容要把 index.html、gm.html 和 cardgame.js 裡的 ?v= 一起加 1。 */
window.CG_SUMMON = function (K) {
'use strict';
var S = K.S, save = K.save, cardDef = K.cardDef, avatarOf = K.avatarOf, esc = K.esc, CardVoice = K.CardVoice, itemFace = K.itemFace, faceOf = K.faceOf, fxHtml = K.fxHtml, dupTxt = K.dupTxt, Sfx = K.Sfx, W = K.W, ELEMENTS = K.ELEMENTS, fmt = K.fmt,
  A = K.A, render = K.render, tierOf = K.tierOf, itemCnt = K.itemCnt, cfCnt = K.cfCnt, cfNeed = K.cfNeed;
/*@body*/
/* ================= 星願召喚動畫（獨立全畫面場景；背景／魔法陣／卡牌／光效／文字各自分層） ================= */
var SM_RK = { N: 0, R: 1, SR: 2, SSR: 3 };
var SM_FLIP = { N: [.45, 180], R: [.55, 180], SR: [.85, 540], SSR: [1.4, 720] }; // 翻牌秒數、旋轉角度（結束時一定是正面）
var SM_COL = { N: '#e6ecf8', R: '#6cc4ff', SR: '#c08cff', SSR: '#ffd36a' };
var SM_ELC = { fire: '#ff8a3d', water: '#5cc8ff', wood: '#7ddc6a', light: '#ffe58a', dark: '#b37dff' };
var SM_CIRCLE = { N: 'normal', R: 'rare', SR: 'epic', SSR: 'legend' };
var SM_GLOW = { N: 'white', R: 'blue', SR: 'purple', SSR: 'gold' };
var SM_RNAME = { N: '普通', R: '稀有', SR: '史詩', SSR: '傳說' };
var SM_ELNAME = { fire: 'Fire', water: 'Water', wood: 'Wood', light: 'Light', dark: 'Dark' };
/* 重要單字（對話框點單字可看解釋） */
var SM_VOCAB = { meet: '遇見', nice: '美好的', forest: '森林', explore: '探索', together: '一起', protect: '保護', magic: '魔法', nature: '大自然', power: '力量', overcome: '克服', every: '每一個', challenge: '挑戰', friend: '朋友', ice: '冰', crystal: '水晶', eternal: '永恆的', frost: '冰霜', side: '一邊；身旁', follow: '跟隨', star: '星星', stars: '星星', starlight: '星光', guide: '指引', way: '道路', illuminate: '照亮', entire: '整個的', universe: '宇宙', adventurer: '冒險者', moon: '月亮', moonlight: '月光', beautiful: '美麗的', tonight: '今晚', dreams: '夢想', dream: '夢想', shall: '將會', stand: '站立', beside: '在…旁邊', arrived: '抵達', finally: '終於', ashes: '灰燼', rise: '升起', deep: '深的', ocean: '海洋', home: '家', begin: '開始', stronger: '更強的', evolved: '進化了', believe: '相信', believing: '相信', teamwork: '團隊合作', shield: '盾牌', battle: '戰鬥', ready: '準備好的', learn: '學習', word: '單字', words: '單字', collect: '收集', again: '再一次', brought: '帶來（bring 的過去式）', light: '光', fire: '火', water: '水', shadow: '影子', hope: '希望', journey: '旅程', brave: '勇敢的', destiny: '命運', reveal: '揭開', new: '新的', listening: '正在聽', alone: '孤單的', waves: '海浪', feathers: '羽毛', warm: '溫暖的', bright: '明亮的', guard: '守護', wisdom: '智慧', courage: '勇氣', adventure: '冒險', thank: '感謝', win: '贏', did: '做到了', great: '很棒的', welcome: '歡迎', strong: '強壯的', grow: '成長', growing: '成長中', shine: '閃耀', heart: '心', glad: '高興的', promise: '承諾', blessing: '祝福', wish: '願望', wishes: '願望' };
/* 卡牌英文圖鑑：召喚時聽過的台詞自動收錄 */
function collectPhrase(d, ln) {
  var p = S.inv.phr || (S.inv.phr = []);
  if (p.some(function (x) { return x.en === ln[0]; })) return;
  p.push({ cid: d.id, en: ln[0], zh: ln[1], fav: 0, t: Date.now() }); save();
}
function favPhrase(en, on) {
  var p = (S.inv.phr || []).find(function (x) { return x.en === en; });
  if (p) { p.fav = on == null ? (p.fav ? 0 : 1) : (on ? 1 : 0); save(); return p.fav; }
  return 0;
}
CG.phraseBook = function (favOnly) {
  var old = document.querySelector('.pb-ov'); if (old) old.remove();
  var list = (S.inv.phr || []).slice().reverse().filter(function (x) { return !favOnly || x.fav; });
  var ov = document.createElement('div'); ov.className = 'ci-ov pb-ov';
  ov.innerHTML = '<div class="pb" role="dialog" aria-label="卡牌英文圖鑑"><button class="ci-x" aria-label="關閉">✕</button>' +
    '<header><b>📖 卡牌英文圖鑑</b><small>Card English Book・已收錄 ' + (S.inv.phr || []).length + ' 句</small></header>' +
    '<div class="pb-tabs"><button class="' + (favOnly ? '' : 'on') + '" data-f="0">全部句子</button><button class="' + (favOnly ? 'on' : '') + '" data-f="1">⭐ 收藏句子</button></div>' +
    '<div class="pb-list">' + (list.length ? list.map(function (x) {
      var d = cardDef(x.cid);
      return '<div class="pb-row rr-' + d.rar + '"><img src="' + avatarOf(d) + '" alt=""><div class="tx"><b>' + esc(x.en) + '</b><small>' + esc(x.zh) + '</small><em>' + esc(d.zh) + '・' + d.rar + '</em></div>' +
        '<button class="pl" data-en="' + esc(x.en) + '" data-c="' + d.id + '" aria-label="播放">🔊</button><button class="pl sl" data-en="' + esc(x.en) + '" data-c="' + d.id + '" aria-label="慢速播放">🐢</button>' +
        '<button class="fv' + (x.fav ? ' on' : '') + '" data-en="' + esc(x.en) + '" aria-label="收藏">' + (x.fav ? '⭐' : '☆') + '</button></div>';
    }).join('') : '<div class="pb-empty">' + (favOnly ? '還沒有收藏的句子，在召喚對話框按 ☆ 收藏。' : '召喚角色後，角色說的英文會自動收錄在這裡。') + '</div>') + '</div></div>';
  ov.addEventListener('click', function (e) {
    var t = e.target;
    if (t === ov || t.classList.contains('ci-x')) return ov.remove();
    if (t.dataset.f != null) return CG.phraseBook(t.dataset.f === '1');
    if (t.classList.contains('pl')) return CardVoice.speak(cardDef(+t.dataset.c), t.dataset.en, { slow: t.classList.contains('sl'), force: true });
    if (t.classList.contains('fv')) { var on = favPhrase(t.dataset.en); t.classList.toggle('on', !!on); t.textContent = on ? '⭐' : '☆'; }
  });
  document.body.appendChild(ov);
};

/* ---- 粒子（Canvas）：屬性決定種類、稀有度決定數量 ---- */
function SmFx(cv, calm) {
  var ctx = cv.getContext('2d'), P = [], BG = [], W0 = 0, H0 = 0, dpr = Math.min(2, window.devicePixelRatio || 1), alive = true, amb = null, nextShoot = 0, last = performance.now();
  function size() { W0 = cv.clientWidth; H0 = cv.clientHeight; cv.width = W0 * dpr; cv.height = H0 * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); BG = []; for (var i = 0; i < 140; i++) BG.push({ x: Math.random() * W0, y: Math.random() * H0, r: Math.random() * 1.4 + .3, p: Math.random() * 6.28, s: Math.random() * 2 + .5 }); }
  size(); window.addEventListener('resize', size);
  var R = Math.random;
  function add(o) { if (P.length < 700) P.push(o); }
  function make(kind, x, y, vx, vy, life, sz, col) { return { k: kind, x: x, y: y, vx: vx, vy: vy, life: life, max: life, s: sz, c: col, a: R() * 6.28, va: (R() - .5) * .15, g: 0 }; }
  /* 依屬性產生一顆粒子 */
  function elPart(el, x, y, spd, ice) {
    var a = R() * 6.28, v = spd * (.4 + R() * .8), vx = Math.cos(a) * v, vy = Math.sin(a) * v, p;
    if (el === 'fire') { p = make(R() < .25 ? 'feather' : 'ember', x, y, vx, vy - 1, 60 + R() * 60, 2 + R() * 3, R() < .5 ? '#ffb347' : '#ff6a2b'); p.g = -.03; if (p.k === 'feather') { p.s = 10 + R() * 8; p.c = '#ff8c3a'; } }
    else if (el === 'water') { p = make(ice ? (R() < .5 ? 'snow' : 'shard') : (R() < .5 ? 'bubble' : 'drop'), x, y, vx, vy, 70 + R() * 60, ice ? 5 + R() * 6 : 3 + R() * 5, ice ? '#d8f3ff' : '#8fd8ff'); p.g = ice ? .01 : .04; }
    else if (el === 'wood') { var pet = R() < .3; p = make(pet ? 'petal' : (R() < .75 ? 'leaf' : 'mote'), x, y, vx, vy, 80 + R() * 70, pet ? 5 + R() * 3 : 6 + R() * 6, pet ? '#ffd1e6' : (R() < .5 ? '#7ddc6a' : '#a8e85a')); p.g = .015; if (p.k === 'mote') { p.s = 2 + R() * 2; p.c = '#d6ff9a'; } }
    else if (el === 'light') { p = make(R() < .2 ? 'feather' : 'star4', x, y, vx, vy, 70 + R() * 60, R() < .2 ? 12 : 3 + R() * 5, '#fff1b8'); if (p.k === 'feather') { p.c = '#ffffff'; p.g = .02; } }
    else if (el === 'dark') { p = make(R() < .45 ? 'shard' : 'mote', x, y, vx, vy, 70 + R() * 60, 3 + R() * 5, R() < .5 ? '#b37dff' : '#7d4bd6'); p.g = -.01; }
    else p = make('star4', x, y, vx, vy, 60 + R() * 50, 2 + R() * 4, '#ffffff');
    return p;
  }
  function drawP(p, al) {
    ctx.save(); ctx.globalAlpha = al; ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.strokeStyle = p.c;
    var s = p.s;
    switch (p.k) {
      case 'ember': case 'mote': ctx.shadowColor = p.c; ctx.shadowBlur = s * 4; ctx.beginPath(); ctx.arc(0, 0, s, 0, 6.28); ctx.fill(); break;
      case 'star4': ctx.shadowColor = p.c; ctx.shadowBlur = s * 3; ctx.beginPath(); ctx.moveTo(0, -s * 2.2); ctx.quadraticCurveTo(0, 0, s * 2.2, 0); ctx.quadraticCurveTo(0, 0, 0, s * 2.2); ctx.quadraticCurveTo(0, 0, -s * 2.2, 0); ctx.quadraticCurveTo(0, 0, 0, -s * 2.2); ctx.fill(); break;
      case 'feather': ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * .55, 0, 0, s); ctx.quadraticCurveTo(-s * .55, 0, 0, -s); ctx.globalAlpha = al * .85; ctx.fill(); ctx.globalAlpha = al; ctx.lineWidth = .8; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s * 1.2); ctx.stroke(); break;
      case 'leaf': ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * .7, 0, 0, s); ctx.quadraticCurveTo(-s * .7, 0, 0, -s); ctx.fill(); ctx.strokeStyle = 'rgba(40,110,40,.6)'; ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke(); break;
      case 'petal': for (var i = 0; i < 5; i++) { ctx.rotate(1.2566); ctx.beginPath(); ctx.ellipse(0, -s * .55, s * .35, s * .55, 0, 0, 6.28); ctx.fill(); } ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(0, 0, s * .22, 0, 6.28); ctx.fill(); break;
      case 'bubble': ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, s, 0, 6.28); ctx.stroke(); ctx.globalAlpha = al * .5; ctx.beginPath(); ctx.arc(-s * .35, -s * .35, s * .25, 0, 6.28); ctx.fillStyle = '#fff'; ctx.fill(); break;
      case 'drop': ctx.beginPath(); ctx.moveTo(0, -s * 1.4); ctx.quadraticCurveTo(s, s * .3, 0, s); ctx.quadraticCurveTo(-s, s * .3, 0, -s * 1.4); ctx.fill(); break;
      case 'snow': ctx.lineWidth = 1.2; ctx.shadowColor = '#bfefff'; ctx.shadowBlur = 6; for (var j = 0; j < 3; j++) { ctx.rotate(1.047); ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.stroke(); } break;
      case 'shard': ctx.shadowColor = p.c; ctx.shadowBlur = 8; ctx.beginPath(); ctx.moveTo(0, -s * 1.6); ctx.lineTo(s * .55, 0); ctx.lineTo(0, s * 1.6); ctx.lineTo(-s * .55, 0); ctx.closePath(); ctx.fill(); break;
      case 'shoot': ctx.rotate(-p.a); var g = ctx.createLinearGradient(0, 0, -p.vx * 14, -p.vy * 14); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(180,150,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-p.vx * 14, -p.vy * 14); ctx.stroke(); break;
      case 'gather': ctx.shadowColor = p.c; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, 0, s, 0, 6.28); ctx.fill(); break;
    }
    ctx.restore();
  }
  function frame(now) {
    if (!alive) return;
    if (!cv.isConnected) { alive = false; window.removeEventListener('resize', size); return; }
    var dt = Math.min(3, (now - last) / 16.7); last = now;
    ctx.clearRect(0, 0, W0, H0);
    BG.forEach(function (b) { b.p += .03 * b.s * dt; ctx.globalAlpha = .35 + .35 * Math.sin(b.p); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.28); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (!calm && now > nextShoot) { nextShoot = now + 2200 + R() * 3000; add(make('shoot', W0 * (.2 + R() * .8), -10, -(4 + R() * 3), 3 + R() * 2, 70, 2, '#fff')); }
    if (amb && !calm) { amb.acc += amb.rate * dt / 60; while (amb.acc >= 1) { amb.acc--; var r0 = amb.box(); var pp = elPart(amb.el, r0.x + (R() - .5) * r0.w, r0.y + (R() - .5) * r0.h, .6, amb.ice); pp.vy -= .4; add(pp); } }
    for (var i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      if (p.k === 'gather') { var dx = p.tx - p.x, dy = p.ty - p.y; p.vx += dx * .004 * dt; p.vy += dy * .004 * dt; p.vx *= .93; p.vy *= .93; }
      else { p.vy += p.g * dt; p.vx *= .992; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; p.life -= dt;
      if (p.life <= 0 || p.y > H0 + 40 || p.x < -60) { P.splice(i, 1); continue; }
      drawP(p, Math.min(1, p.life / (p.max * .35)));
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    burst: function (x, y, el, rar, ice) { if (calm) return; var n = [14, 28, 55, 110][SM_RK[rar]], sp = [2.2, 3, 4, 5.5][SM_RK[rar]]; for (var i = 0; i < n; i++) add(elPart(el, x, y, sp, ice)); if (SM_RK[rar] >= 2) for (var j = 0; j < n / 2; j++) add(elPart('star', x, y, sp * 1.2)); },
    gather: function (x, y, n, col) { if (calm) return; for (var i = 0; i < n; i++) { var a = R() * 6.28, d = 300 + R() * 400, p = make('gather', x + Math.cos(a) * d, y + Math.sin(a) * d, 0, 0, 70 + R() * 30, 1.5 + R() * 2.5, col); p.tx = x; p.ty = y; add(p); } },
    ambient: function (el, rar, box, ice) { amb = { el: el, rate: [4, 9, 18, 34][SM_RK[rar]], box: box, acc: 0, ice: ice }; },
    stopAmbient: function () { amb = null; },
    meteor: function (x, y, vx, vy, col) { if (!calm) add(make('shoot', x, y, vx, vy, 80, 2, col || '#fff')); }
  };
}

/* ---- 魔法陣（SVG 分層：外圈順時針、內圈逆時針；稀有度決定圈數與顏色） ---- */
function smCircle(rar, el) {
  var rk = SM_RK[rar], runes = '✦ ASTRA ✧ STELLA ✦ LUMEN ✧ MAGIA ✦ ASTRA ✧ STELLA ✦ LUMEN ✧ MAGIA ✦ ';
  var star = function (n, r1, r2) { var s = ''; for (var i = 0; i < n * 2; i++) { var a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? r2 : r1; s += (i ? 'L' : 'M') + (200 + r * Math.cos(a)).toFixed(1) + ' ' + (200 + r * Math.sin(a)).toFixed(1); } return s + 'Z'; };
  var svg = '<svg viewBox="0 0 400 400" aria-hidden="true"><defs><path id="smrp" d="M200 200 m-176 0 a176 176 0 1 1 352 0 a176 176 0 1 1 -352 0"/></defs>' +
    '<g class="o">' + '<circle cx="200" cy="200" r="194" class="ln"/>' +
      (rk >= 1 ? '<circle cx="200" cy="200" r="186" class="ln th"/>' : '') +
      '<text class="rn"><textPath href="#smrp">' + runes + '</textPath></text>' +
      (rk >= 2 ? '<circle cx="200" cy="200" r="160" class="ln"/><path class="ln" d="' + star(12, 160, 146) + '"/>' : '') + '</g>' +
    '<g class="i">' + '<circle cx="200" cy="200" r="132" class="ln"/>' +
      (rk >= 1 ? '<path class="ln" d="' + star(4, 132, 54) + '"/><path class="ln" d="' + star(4, 132, 54).replace(/M|L/g, ' ') + '" style="display:none"/>' : '') +
      (rk >= 2 ? '<polygon class="ln" points="200,74 309,263 91,263"/><polygon class="ln" points="200,326 309,137 91,137"/>' : '') +
      (rk >= 3 ? '<circle cx="200" cy="200" r="104" class="ln th"/><path class="ln ec" d="' + star(8, 100, 30) + '"/>' : '') + '</g>' +
    '<g class="c"><path class="fill" d="' + star(4, rk >= 3 ? 70 : 52, 14) + '"/><circle cx="200" cy="200" r="' + (rk >= 3 ? 34 : 22) + '" class="ln ec"/></g></svg>';
  return '<div class="sms-circle rr-' + rar + '" style="--rc:' + SM_COL[rar] + ';--ec:' + (SM_ELC[el] || '#fff') + '">' +
    svg + '</div>'; // 光環用 SVG 畫（沒有 circle-*.webp 圖檔）
}
function smBack() { // 卡背：優先使用 assets/summon/cards/card-back.webp，其次 assets/cg/card-back.png，都沒有時用 CSS 畫的星辰羅盤
  return '<div class="sc-back"><i class="cb"><b>✦</b></i><img src="assets/summon/cards/card-back.png" alt="" onload="this.parentNode.classList.add(\'has-img\')" onerror="this.remove()"></div>';
}
function smCard(g, i) {
  var d = g.d, rar = d.rar, f = SM_FLIP[rar], face = g.it ? itemFace(g.ik) : faceOf(d, g.inst ? g.inst.stage : null);
  return '<button class="sc rr-' + rar + '" data-i="' + i + '" style="--fd:' + f[0] + 's;--rot:' + f[1] + 'deg;--rc:' + SM_COL[rar] + ';--ec:' + (SM_ELC[d.el] || '#fff') + ';--i:' + i + '" aria-label="第 ' + (i + 1) + ' 張卡，點擊翻牌">' +
    '<i class="sc-aura"></i><i class="sc-rays"></i>' +
    '<div class="sc-in">' + smBack() +
      '<div class="sc-front mc2 r-' + rar + (g.it ? ' itm' : '') + ' el-' + d.el + (d.fx ? ' has-fx fxc-' + d.fx : '') + '"><div class="fw"><div class="pic"><img class="' + (d.art || g.it ? 'full' : 'baked') + '" src="' + face + '" alt="">' + fxHtml(d) + '</div>' +
      '<img class="frm" src="assets/cg/frame3-' + rar.toLowerCase() + '.png" alt="">' +
      (g.it ? '' : '<span class="lv">Lv.<b>' + (g.inst ? g.inst.lv : 1) + '</b></span>') +
      (g.it ? '<img class="elb sv-eli" src="' + face + '" alt="">' : '<img class="elb" src="assets/battle/badge-' + d.el + '.png" alt="">') + '<span class="nm">' + esc(d.zh) + '</span></div></div>' +
    '</div>' +
    '<i class="sc-burst"></i>' + // 光芒用 CSS 畫（沒有 glow-*.webp 圖檔）
    (g.it ? '<span class="sc-tag qty">' + (g.capped ? '已達上限' : '×' + g.qty) + '</span>' : (g.frag || g.dup) ? '<span class="sc-tag dup">' + dupTxt(g, 1) + '</span>' : '<span class="sc-tag new"><img src="assets/summon/ui/ribbon-new.png" alt=""><b>NEW</b></span>') + '</button>';
}
function shatterFx(el, rar) { // 翻牌瞬間：擴散光環＋羽毛飄落（天界碎裂），SR 以上多一圈、SSR 羽毛更多
  var cols = ['', '_gold', '_purple', '_pink'], n = rar === 'SSR' ? 7 : rar === 'SR' ? 5 : 3;
  var h = '<i class="sv-ring"></i>' + (SM_RK[rar] >= 2 ? '<i class="sv-ring r2"></i>' : '');
  for (var i = 0; i < n; i++) {
    var a = Math.random() * 6.28, dx = Math.cos(a) * (70 + Math.random() * 160), dy = 50 + Math.random() * 170;
    h += '<img class="sv-fth" src="assets/summon/reveal/reveal_feather' + cols[Math.floor(Math.random() * cols.length)] + '.png" style="--dx:' + dx.toFixed(0) + 'px;--dy:' + dy.toFixed(0) + 'px;--r:' + (Math.random() * 320 - 160).toFixed(0) + 'deg;--t:' + (Math.random() * .35).toFixed(2) + 's" alt="">';
  }
  el.insertAdjacentHTML('beforeend', h);
  setTimeout(function () { if (el.isConnected) el.querySelectorAll('.sv-ring,.sv-fth').forEach(function (x) { x.remove(); }); }, 2600);
}
/* ---- SSR 角色展示畫面：抽到 SSR 角色時全螢幕展示，按「再抽一次」或「確定」才關閉 ----
   SsrShow.open(g, { n: 抽數, k: 第幾張, total: 本次 SSR 角色總數, instant: 直接顯示最終畫面, onOk, onAgain }) */
var SsrShow = (function () {
  var RD = 'assets/summon/reveal/', READY_MS = 2900, cur = null;
  // iPhone／iPad 上所有瀏覽器（含 Chrome）都是 WebKit：關掉 3D 翻牌、遮罩混色光芒，避免整個展示畫面畫不出來
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function snd(k) { try { Sfx.play(k); } catch (e) { } } // 音效失敗不可中斷展示流程
  function calm() { return Sfx.get('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function afford(n) { var w = W(); return w.wishTicket + Math.floor(w.starGem / K.GEM_PER_TICKET) >= n; }
  function close(ov, then) {
    if (cur && cur.ov === ov) { cur.timers.forEach(clearTimeout); clearInterval(cur.feathers); document.removeEventListener('keydown', cur.key, true); window.removeEventListener('resize', cur.fit); cur = null; }
    document.body.classList.remove('ssx-on');
    ov.classList.add('out'); setTimeout(function () { ov.remove(); }, 200); if (then) then();
  }
  function open(g, o) {
    if (cur) close(cur.ov);
    var d = g.d, n = o.n || 1, cm = calm(), name = d.zh, ok = afford(n);
    var ov = document.createElement('div');
    ov.className = 'ssx' + (cm ? ' calm done' : '') + (o.instant ? ' done' : '') + (IOS ? ' ios' : '');
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', '恭喜獲得 ' + name);
    var stars = ''; for (var i = 0; i < 5; i++) stars += '<img src="' + RD + 'reveal_star.png" alt="" style="--s:' + i + '">';
    // [橫式 x, y, 顏色, 延遲, 直式 x, y]
    var sparks = [[560, 250, 'gold', 0, 170, 330], [1330, 190, 'gold', .7, 860, 290], [470, 640, 'purple', 1.3, 120, 780], [1450, 690, 'gold', .4, 900, 820], [620, 860, 'purple', 1.8, 200, 1080], [1290, 880, 'gold', 1.1, 840, 1110]].map(function (s) {
      return '<img class="ssx-spark" src="' + RD + 'reveal_sparkle_' + s[2] + '.png" alt="" style="--x:' + s[0] + 'px;--y:' + s[1] + 'px;--px:' + s[4] + 'px;--py:' + s[5] + 'px;--t:' + s[3] + 's">'; }).join('');
    ov.innerHTML = '<div class="ssx-stage">' +
      '<img class="ssx-bg" src="' + RD + 'reveal_bg.png" alt=""><i class="ssx-mask"></i>' +
      '<img class="ssx-circle" src="' + RD + 'reveal_magic_circle.png" alt=""><i class="ssx-rays"></i>' + sparks +
      '<div class="ssx-card"><div class="ssx-flip">' +
        '<div class="ssx-back"><img src="assets/summon/cards/card-back.png" alt=""></div>' +
        '<div class="ssx-front"><div class="ssx-art"><img src="' + faceOf(d, g.inst ? g.inst.stage : null) + '" alt=""></div><img class="ssx-frame" src="' + RD + 'reveal_card_frame.png" alt=""></div>' +
      '</div>' +
        '<img class="ssx-emblem" src="' + RD + 'reveal_top_emblem.png" alt="SSR">' +
        '<img class="ssx-el" src="' + RD + 'reveal_element_' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '屬性">' +
        '<div class="ssx-stars" aria-label="5 星">' + stars + '</div>' +
        '<div class="ssx-name' + (name.length > 8 ? ' long' : '') + '"><img src="' + RD + 'reveal_name_plate.png" alt=""><b>' + esc(name) + '</b></div>' +
      '</div>' +
      '<div class="ssx-fox"><img src="' + RD + 'reveal_mascot_fox.png" alt=""></div>' +
      '<div class="ssx-side"><img src="' + RD + 'reveal_side_emblem.png" alt=""><b>超稀有角色！</b></div>' +
      '<div class="ssx-feathers"></div>' +
      '<div class="ssx-ribbon"><img src="' + RD + 'reveal_title_ribbon.png" alt=""><b>恭喜獲得</b></div>' +
      (o.total > 1 ? '<div class="ssx-prog">' + o.k + ' / ' + o.total + '</div>' : '') +
      '<div class="ssx-btns">' +
        '<button class="ssx-again' + (ok ? '' : ' poor') + '"' + (ok ? '' : ' aria-disabled="true"') + '><img src="' + RD + 'reveal_btn_purple.png" alt=""><span><b><i>↺</i>' + (ok ? '再抽一次' : '星鑽不足') + '</b><small>券 ×' + n + ' 或 星鑽 ' + fmt(n * K.GEM_PER_TICKET) + '</small></span></button>' +
        '<button class="ssx-ok"><img src="' + RD + 'reveal_btn_gold.png" alt=""><span><b>確定<i>✓</i></b></span></button>' +
      '</div><i class="ssx-flash"></i></div>';
    document.body.appendChild(ov); document.body.classList.add('ssx-on'); // 展示期間把底下的召喚畫面藏起來，減輕手機繪圖負擔
    var st = { ov: ov, timers: [], ready: false };
    cur = st;
    function T(fn, ms) { st.timers.push(setTimeout(fn, ms)); }
    st.fit = function () { // 手機直式：改用 1080×1920 直式版面，避免整個畫面縮成一小條
      var port = innerWidth < innerHeight * .9; ov.classList.toggle('port', port);
      ov.querySelector('.ssx-stage').style.setProperty('--k', port ? Math.min(innerWidth / 1080, innerHeight / 1920) : Math.min(innerWidth / 1920, innerHeight / 1080));
    };
    st.fit(); window.addEventListener('resize', st.fit);
    function ready() {
      if (st.ready) return; st.ready = true; ov.classList.add('ready'); chargeBtn(ov.querySelector('.ssx-again:not(.poor)'));
      if (!ov.classList.contains('done')) snd('card-hover');
      ov.querySelector('.ssx-ok').focus({ preventScroll: true });
    }
    function finish() { // 跳到最終畫面：按鈕立即可用
      if (ov.classList.contains('done') && st.ready) return;
      st.timers.forEach(clearTimeout); st.timers = [];
      if (!ov.classList.contains('done')) { ov.classList.add('done'); if (!st.played) { st.played = true; snd('reveal-ssr'); } }
      ready();
    }
    function again() {
      if (!st.ready) return;
      var ab = ov.querySelector('.ssx-again'); if (ab.classList.contains('charge')) return chargeNudge(ab);
      if (!afford(n)) { var w = W(); return A.toast('星鑽不足，需要 ' + fmt((n - w.wishTicket) * K.GEM_PER_TICKET) + ' 星鑽'); }
      close(ov, o.onAgain);
    }
    function okay() { if (st.ready) close(ov, o.onOk); }
    ov.addEventListener('click', function (e) {
      if (e.target.closest('.ssx-again')) return st.ready ? again() : finish();
      if (e.target.closest('.ssx-ok')) return st.ready ? okay() : finish();
      if (!st.ready) finish();
    });
    st.key = function (e) {
      if (!ov.isConnected) return;
      if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); if (!st.ready) finish(); else if (document.activeElement && document.activeElement.closest('.ssx-btns')) document.activeElement.click(); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); if (st.ready) { var a = document.activeElement; if (a && a.classList.contains('ssx-again')) again(); else okay(); } }
      else if (e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); var b = ov.querySelectorAll('.ssx-btns button'), i = Array.prototype.indexOf.call(b, document.activeElement); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus(); }
      else if (e.key === 'Escape') e.stopImmediatePropagation();
    };
    document.addEventListener('keydown', st.key, true);
    if (ov.classList.contains('done')) { st.played = true; snd('reveal-ssr'); ready(); }
    else {
      snd('summon-start');
      T(function () { snd('card-rise'); }, 600);
      T(function () { st.played = true; snd('reveal-ssr'); }, 2000);
      T(ready, READY_MS);
    }
    if (!cm) st.feathers = setInterval(function () { // 羽毛由上往下飄落
      if (!ov.isConnected) return clearInterval(st.feathers);
      var box = ov.querySelector('.ssx-feathers'); if (box.children.length > 10) return;
      var f = document.createElement('img'), kind = ['', '_pink', '_gold', '_purple'][Math.floor(Math.random() * 4)];
      f.src = RD + 'reveal_feather' + kind + '.png'; f.alt = '';
      f.style.cssText = 'left:' + Math.round(ov.classList.contains('port') ? 40 + Math.random() * 920 : 120 + Math.random() * 1680) + 'px;--dur:' + (6 + Math.random() * 4).toFixed(1) + 's;--sw:' + Math.round(40 + Math.random() * 80) + 'px;width:' + (kind ? 46 : 90) + 'px';
      f.addEventListener('animationend', function () { f.remove(); });
      box.appendChild(f);
    }, 900);
  }
  /* 診斷模式：網址加 ?ssrdebug=1 開啟，在畫面下方列出錯誤與展示畫面狀態（一般玩家看不到） */
  var DBG = /[?&]ssrdebug=1/.test(location.search);
  function dlog(msg) {
    if (!DBG) return;
    var box = document.getElementById('ssxDbg');
    if (!box) { box = document.createElement('pre'); box.id = 'ssxDbg'; box.style.cssText = 'position:fixed;left:4px;right:4px;bottom:4px;max-height:45vh;overflow:auto;z-index:2147483647;margin:0;padding:6px 8px;background:rgba(0,0,0,.88);color:#8f8;font:11px/1.35 monospace;white-space:pre-wrap;word-break:break-all;border-radius:6px'; document.body.appendChild(box); }
    box.textContent += msg + '\n'; box.scrollTop = box.scrollHeight;
  }
  if (DBG) {
    window.addEventListener('error', function (e) { dlog('ERR ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno); });
    window.addEventListener('unhandledrejection', function (e) { dlog('REJ ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)); });
    setTimeout(function () { dlog('ssrdebug ON  ' + navigator.userAgent); }, 1500);
  }
  function probe(tag) { // 回報展示畫面目前的狀態
    if (!DBG) return;
    try {
      var o = document.querySelector('.ssx');
      if (!o) return dlog(tag + ': 沒有 .ssx 元素');
      var r = o.getBoundingClientRect(), cs = getComputedStyle(o), stg = o.querySelector('.ssx-stage'), sr = stg.getBoundingClientRect(), sc = getComputedStyle(stg);
      var hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      dlog(tag + ': cls=' + o.className + ' rect=' + [r.left, r.top, r.width, r.height].map(Math.round) + ' op=' + cs.opacity + ' vis=' + cs.visibility + ' disp=' + cs.display + ' z=' + cs.zIndex +
        '\n  stage=' + [sr.left, sr.top, sr.width, sr.height].map(Math.round) + ' k=' + stg.style.getPropertyValue('--k') + ' tf=' + sc.transform +
        '\n  center=' + (hit ? hit.tagName + '.' + hit.className + (hit.closest('.ssx') ? ' (在SSR畫面內)' : ' (不在SSR畫面內)') : 'null') + ' bg=' + (o.querySelector('.ssx-bg').complete ? 'loaded' : 'loading') + ' view=' + innerWidth + 'x' + innerHeight);
    } catch (e) { dlog(tag + ' probe 失敗: ' + e.message); }
  }
  function safeOpen(g, o) {
    dlog('open ' + (g && g.d ? g.d.zh + ' rar=' + g.d.rar : '?') + ' ios=' + IOS + ' instant=' + !!o.instant);
    try { open(g, o); }
    catch (e) { // 展示畫面出錯：記錄下來並接回原流程，不讓召喚卡住
      dlog('EXC ' + e.message + '\n' + (e.stack || ''));
      try { if (cur) close(cur.ov); else document.body.classList.remove('ssx-on'); } catch (e2) { }
      if (o.onOk) o.onOk();
      return;
    }
    probe('t+0'); setTimeout(function () { probe('t+1.5s'); }, 1500); setTimeout(function () { probe('t+4s'); }, 4000);
  }
  return { open: safeOpen, isOpen: function () { return !!cur; }, log: dlog };
})();
/* 「再抽一次」充能：上一次召喚還在背景跟雲端確認時，按鈕外圈的星光慢慢填滿（看起來是星願回充的特效），確認回來才補滿亮起。
   用在十連結果頁和 SSR 展示頁的「再抽一次」；充能中按下去只會輕輕晃一下。 */
function chargeBtn(b) {
  if (!b || !CG._pulling || b.classList.contains('charge')) return;
  var sm = b.querySelector('small'), old = sm ? sm.textContent : '', t0 = Date.now(), ready = 0, p0 = 0;
  b.classList.add('charge'); if (sm) sm.textContent = '星願回充中…';
  function step() {
    if (!b.isConnected) return;
    var t = Date.now() - t0, p;
    if (!ready) p = p0 = 0.92 * (1 - Math.exp(-t / 1500)); // 一開始快、越來越慢，停在 92% 前等確認
    else { var k = Math.min(1, (Date.now() - ready) / 420); p = p0 + (1 - p0) * k; if (k >= 1) return lit(); }
    b.style.setProperty('--agp', (p * 100).toFixed(1) + '%');
    requestAnimationFrame(step);
  }
  function lit() {
    b.style.setProperty('--agp', '100%'); b.classList.remove('charge'); b.classList.add('lit'); if (sm) sm.textContent = old;
    try { Sfx.play('card-hover'); } catch (e) { }
    setTimeout(function () { b.classList.remove('lit'); }, 1100);
  }
  function done() { window.removeEventListener('zsqready', done); setTimeout(function () { ready = Date.now(); }, Math.max(0, 1100 - (Date.now() - t0))); } // 至少充能 1.1 秒，看起來是刻意的特效
  window.addEventListener('zsqready', done);
  requestAnimationFrame(step);
}
function chargeNudge(b) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); }
var Summon = (function () {
  var ov, stage, fx, got, multi, state, flipped, talkT, hlT, rec, curI = -1, showZh = true, timers = [], ssxDone = [], ssxSeen = 0, ssxBusy = false, dealt = true, want = '', waitT = 0;
  function T(fn, ms) { var t = setTimeout(function () { if (ov && ov.isConnected) fn(); }, ms); timers.push(t); return t; }
  function calm() { return Sfx.get('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function fast() { return Sfx.get('fast') === true; } // 快速召喚：玩家在設定裡自己打勾才開（預設播完整動畫）
  var scCur = 0;
  function scene(src) { // 六段式場景背景：兩層交叉淡入；'' = 淡出回星空
    if (!ov) return; var els = ov.querySelectorAll('.sms-scene i'); if (els.length < 2) return;
    var inEl = els[scCur ^ 1], outEl = els[scCur];
    if (src) { inEl.style.backgroundImage = 'url(' + src + ')'; inEl.classList.add('on'); }
    outEl.classList.remove('on'); scCur ^= 1;
  }
  var SM_SCENE = { 'entering': 1, 'circle-activation': 2, 'card-rising': 3, 'waiting-for-flip': 4 };
  function setState(s) {
    state = s; ov.dataset.state = s;
    if (!calm()) {
      if (SM_SCENE[s]) scene('assets/summon/summon-0' + SM_SCENE[s] + '.jpg');
      else if (s === 'dialogue' || s === 'result' || s === 'completed') scene('');
      if (s === 'card-rising') T(function () { if (state === 'card-rising' || state === 'waiting-for-flip') scene('assets/summon/summon-04.jpg'); }, 1400);
    }
    if (s === 'waiting-for-flip') T(function () { if (state !== 'waiting-for-flip' || !dealt) return; var h = ov.querySelector('.sms-hint'); if (h) h.innerHTML = '點擊卡牌，揭開你的星願命運<small>Tap the card to reveal your destiny!</small>'; }, calm() ? 800 : 3500);
  }
  /* SSR 角色展示：逐張翻到時立即展示；全部翻開／跳過時在結果前依序展示 */
  function isSsrChar(g) { return g.d.rar === 'SSR' && !g.it; }
  function ssrTotal() { return got.filter(isSsrChar).length; }
  function pendingSsr() { for (var i = 0; i < got.length; i++) if (isSsrChar(got[i]) && !ssxDone[i]) return i; return -1; }
  function showSsr(i, instant, then) {
    SsrShow.log('showSsr #' + i + ' multi=' + multi + ' state=' + state);
    ssxDone[i] = true; ssxSeen++; ssxBusy = true;
    SsrShow.open(got[i], { n: got.length, k: ssxSeen, total: ssrTotal(), instant: instant, onOk: function () { ssxBusy = false; then(); },
      onAgain: function () { var n = got.length; setState('completed'); close(); setTimeout(function () { CG.pull(n); }, 380); } });
  }
  function queueSsr(then) { if (ssxBusy) return; var i = pendingSsr(); // 已有展示在進行：由那條鏈接續，避免重複開啟
     if (i < 0) return then(); showSsr(i, false, function () { queueSsr(then); }); }
  function fit() {
    if (!ov || !ov.isConnected) return window.removeEventListener('resize', fit);
    var port = innerWidth < innerHeight * .9; ov.classList.toggle('port', port);
    var W0 = port ? 1080 : 1920, H0 = port ? 1920 : 1080;
    stage.style.setProperty('--k', Math.min(innerWidth / W0, innerHeight / H0));
  }
  function cardEl(i) { return ov.querySelector('.sc[data-i="' + i + '"]'); }
  function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }
  function close(toPage) {
    Sfx.focus('microphone', false); Sfx.duck(false);
    timers.forEach(clearTimeout); clearInterval(talkT); clearInterval(waitT); clearTimeout(hlT); try { speechSynthesis.cancel(); } catch (e) { } try { rec && rec.abort(); } catch (e) { }
    Sfx.bgm(false); ov.classList.add('out'); var o = ov; setTimeout(function () { o.remove(); }, 350);
    if (toPage) CG.go(toPage); else render();
  }
  /* ---------- 進場：星空 → 魔法陣 → 卡背升起 ---------- */
  function phCard(i) { // 雲端結果未回前的佔位卡背（不能翻）
    return '<button class="sc rr-N" data-i="' + i + '" style="--i:' + i + '" aria-label="星願凝聚中"><div class="sc-in">' + smBack() + '</div></button>';
  }
  function run(list, pend) {
    dealt = !pend; want = ''; clearInterval(waitT);
    got = list; multi = got.length > 1; flipped = got.map(function () { return false; }); curI = -1;
    ssxDone = got.map(function () { return false; }); ssxSeen = 0; ssxBusy = false;
    var top = got.reduce(function (a, g) { return SM_RK[g.d.rar] > SM_RK[a.d.rar] ? g : a; }, got[0]);
    var old = document.querySelector('.sms'); if (old) old.remove();
    ov = document.createElement('div');
    ov.className = 'sms ' + (multi ? 'multi' : 'single') + ' top-' + top.d.rar + (calm() ? ' calm' : '') + (fast() ? ' fast' : '');
    ov.innerHTML = '<div class="sms-bg"><i class="img" style="background-image:url(assets/summon/backgrounds/summon-bg.jpg)"></i><i class="neb"></i></div>' +
      '<div class="sms-scene"><i></i><i></i></div>' +
      '<i class="sms-dim"></i><canvas class="sms-cv"></canvas>' +
      '<div class="sms-stage">' +
        '<div class="sv-brand"><img src="assets/summon/ui/title-frame.png" alt=""><b>星願召喚</b></div>' +
        '<div class="sms-altar"><img class="sms-floor" src="assets/summon/circles/circle-glow.png" alt="">' + smCircle(top.d.rar, top.d.el) + '<i class="sms-pillar" style="--rc:' + SM_COL[top.d.rar] + '"></i>' +
          '<div class="sms-cards">' + got.map(function (g, i) { return pend ? phCard(i) : smCard(g, i); }).join('') + '</div></div>' +
        '<div class="sms-title" aria-live="polite"></div>' +
        '<div class="sms-hint">' + (pend ? '星願凝聚中…<small>Summoning your wish…</small>' : '') + '</div>' +
        (multi ? '<div class="sms-bar"><button data-a="one">逐張翻牌</button><button data-a="all">全部翻開</button><button data-a="sum">查看召喚結果</button><button data-a="back">返回召喚殿</button></div>' : '') +
        (multi ? '<div class="sv-witch"><img src="assets/summon/ui/witch.png" alt=""></div><div class="sv-bub"><img src="assets/summon/ui/bubble.png" alt=""><p></p></div>' +
          '<div class="sv-res"><button data-a="again" class="ag"><i>⟳</i><span>再抽一次<small>（消耗 10 張星願券）</small></span></button><button data-a="back" class="hm"><i>⌂</i><span>返回召喚殿</span></button><button data-a="dex" class="bk"><i>📖</i><span>查看收藏</span></button></div>' : '') +
        '<div class="sms-panel"></div><div class="sms-sum"></div>' +
        '<button class="sms-skip">跳過動畫 ▶▶</button>' +
        '<div class="sms-tools"><button class="sms-snd" aria-label="音效開關">' + (Sfx.on() ? '🔊' : '🔇') + '</button><button class="sms-set" aria-label="音量設定">⚙</button></div>' +
      '</div><i class="sms-flash"></i>';
    document.body.appendChild(ov);
    stage = ov.querySelector('.sms-stage');
    fit(); window.addEventListener('resize', fit);
    fx = SmFx(ov.querySelector('.sms-cv'), calm());
    bind();
    setState('entering'); Sfx.play('summon-start'); Sfx.bgm(true);
    ov.style.setProperty('--m', (got.length - 1) / 2);
    if (fast()) { // 快速召喚：不播開場，卡背直接出現（雲端請求在背景同時進行）
      T(function () { setState('waiting-for-flip'); Sfx.play('card-hover'); }, 60);
      return;
    }
    if (!calm()) for (var mi = 0; mi < 8; mi++) (function (k) { T(function () { fx.meteor(innerWidth * (.15 + Math.random() * .8), -20, -(4.5 + Math.random() * 3.5), 3.2 + Math.random() * 2, Math.random() < .5 ? '#ffe9a0' : '#d8c8ff'); }, 1400 + k * 160 + Math.random() * 120); })(mi);
    T(function () { setState('circle-activation'); Sfx.play('magic-circle'); var c = center(ov.querySelector('.sms-circle')); fx.gather(c.x, c.y, [20, 35, 60, 100][SM_RK[top.d.rar]], SM_COL[top.d.rar]); }, calm() ? 50 : 1300);
    T(function () { setState('card-rising'); Sfx.play('card-rise'); }, calm() ? 100 : 2300);
    T(function () { setState('waiting-for-flip'); Sfx.play('card-hover'); if (multi) got.forEach(function (g, i) { T(function () { Sfx.play('card-deal'); }, i * 120); }); }, calm() ? 400 : (multi ? 2400 + got.length * 120 + 500 : 3300));
  }
  /* ---------- 翻牌 ---------- */
  function flip(i, quick) {
    if (got[i] && isSsrChar(got[i])) SsrShow.log('flip SSR #' + i + ' dealt=' + dealt + ' flipped=' + flipped[i] + ' state=' + state + ' quick=' + !!quick + ' done=' + !!ssxDone[i]);
    if (!dealt || flipped[i] || state === 'entering' || state === 'circle-activation') return Promise.resolve();
    if (isSsrChar(got[i]) && !quick && !ssxDone[i]) { // SSR 角色：先播放展示畫面，按「確定」後卡牌在原位翻開，接回原流程
      flipped[i] = true; if (!multi) setState('card-flipping');
      return new Promise(function (done) { showSsr(i, false, function () { flipped[i] = false; flip(i, true).then(done); }); });
    }
    flipped[i] = true;
    var g = got[i], d = g.d, el = cardEl(i), rar = d.rar, rk = SM_RK[rar], cm = calm();
    var big = rar === 'SSR' && !g.it, f = SM_FLIP[rar === 'SSR' && g.it ? 'SR' : rar]; // SSR 道具：不播暗場、閃光，翻牌速度同 SR
    var fs = fast(), dur = cm ? .45 : fs ? (quick ? .25 : Math.min(.45, f[0])) : quick ? Math.min(.6, f[0]) : f[0];
    el.style.setProperty('--fd', dur + 's'); el.style.setProperty('--rot', (cm || quick || fs ? 180 : f[1]) + 'deg');
    if (!multi) setState('card-flipping'); else ov.classList.add('anyflip');
    var pre = 0;
    if (big && !quick && !cm && !fs) { // 傳說角色：畫面變暗→光環聚集→緩慢升高→旋轉
      pre = 700; ov.classList.add('ssr-go'); var c0 = center(el); fx.gather(c0.x, c0.y, 90, '#ffe08a'); // 這時還沒揭曉，不能出現不一樣的聲音
    }
    return new Promise(function (done) {
      T(function () {
        el.classList.add('tilt'); Sfx.play('card-flip');
        T(function () {
          el.classList.remove('tilt'); el.classList.add('flipping', 'flipped');
          T(function () { // 翻到正面瞬間：稀有度光效＋音效
            el.classList.remove('flipping'); el.classList.add('shown', 'pop'); if (rar === 'SSR') ov.classList.remove('ssr-go');
            var c = center(el); fx.burst(c.x, c.y, d.el, rar, d.fx === 'ice');
            if (!cm) shatterFx(el, rar);
            Sfx.reveal(rar, multi && rk < 2);
            if (big && !cm) { ov.classList.add('flash'); T(function () { ov.classList.remove('flash'); }, 700); }
            if (!multi) reveal(i); else { if (!g.it) { if (rk >= 2 && !quick) CardVoice.say(d, (g.frag || g.dup) ? 'dup' : 'summon', null, false, tierOf(d, g.inst && g.inst.stage)); collectPhrase(d, lineOf(g)); } if (flipped.every(Boolean)) T(function () { summary(); }, fs ? 250 : quick ? 400 : 700); }
            done();
          }, dur * 1000);
        }, cm || quick || fs ? 0 : 160);
      }, pre);
    });
  }
  function lineOf(g) { if (g.it) return ['You got ' + (/^[AEIOU]/.test(g.it.en) ? 'an ' : 'a ') + g.it.en + '!', '獲得 ' + g.it.zh + ' ×' + g.qty]; return CardVoice.lines(g.d, (g.frag || g.dup) ? 'dup' : 'summon', tierOf(g.d, g.inst && g.inst.stage)); }
  /* ---------- 單抽：角色揭曉＋資訊＋對話框 ---------- */
  function reveal(i) {
    var g = got[i], d = g.d, rk = SM_RK[d.rar];
    setState('card-revealed');
    var title = ov.querySelector('.sms-title');
    if (d.rar === 'SSR') title.innerHTML = '<b>傳說召喚成功！</b><small>LEGENDARY SUMMON!</small>';
    else if (d.rar === 'SR') title.innerHTML = '<b>史詩召喚成功！</b><small>EPIC SUMMON!</small>';
    else title.innerHTML = '<b>召喚成功！</b><small>SUMMON SUCCESS!</small>';
    title.className = 'sms-title rr-' + d.rar;
    var box = center(cardEl(i).querySelector('.sc-in'));
    fx.ambient(d.el, d.rar, function () { var b = center(cardEl(i).querySelector('.sc-in')); return { x: b.x, y: b.y, w: b.w * 1.3, h: b.h * 1.1 }; }, d.fx === 'ice');
    panel(i, true);
    T(function () { setState('dialogue'); }, 300);
  }
  function panel(i, auto) {
    curI = i;
    var g = got[i], d = g.d, rk = SM_RK[d.rar], stars = rk + 2, ln = lineOf(g), cm = calm();
    var p = ov.querySelector('.sms-panel');
    p.className = 'sms-panel on rr-' + d.rar + ' pel-' + d.el;
    if (g.it) { stars = 0; }
    var itemMeta = g.it ? '<div class="sv-meta"><span><img class="sv-ii" src="' + itemFace(g.ik) + '" alt="">' + g.it.cat + '</span><span>' + (g.it.lim ? '限定道具' : '道具') + '</span></div>' : '';
    if (!multi && g.it) p.innerHTML =
      '<div class="sv-ladder">' + ['SSR', 'SR', 'R', 'N'].map(function (r) { return '<span class="pl rr-' + r + (r === d.rar ? ' on' : '') + '"><img src="assets/summon/ui/plate-' + r.toLowerCase() + '.png" alt=""><b>' + r + '</b><small>' + SM_RNAME[r] + '</small></span>'; }).join('') + '</div>' +
      '<div class="sv-name"><img src="assets/summon/ui/name-panel.png" alt=""><b>' + esc(d.zh) + '</b><span>' + esc(d.en) + '</span></div>' + itemMeta +
      '<div class="sv-lv"><img src="assets/summon/ui/bar-cream.png" alt=""><b>持有 ×' + itemCnt(g.ik) + '</b></div>' +
      '<div class="sv-get ' + (g.capped ? 'dup' : 'new') + '">' + (g.capped ? '道具已達上限 999' : '獲得 ' + esc(d.zh) + ' ×' + g.qty) + '</div>' +
      '<div class="sv-dlg"><img class="frame" src="assets/summon/ui/dialogue-panel.png" alt=""><div class="ava itm"><img src="' + itemFace(g.ik) + '" alt=""></div>' +
        '<button data-t="play" class="spk" aria-label="播放"><img src="assets/summon/ui/btn-speaker.png" alt=""></button>' +
        '<div class="txt"><div class="en" lang="en"></div><div class="zh">' + esc(ln[1]) + '</div></div><div class="pn-tip"></div>' +
        '<div class="tools"><button data-t="zh" class="' + (showZh ? 'on' : '') + '">中文 ' + (showZh ? '顯示' : '隱藏') + '</button></div>' +
        '<div class="ctl"><button data-t="slow" class="ic" aria-label="慢速播放"><img src="assets/summon/ui/btn-speaker.png" alt=""><i>慢速</i></button><button data-t="play" class="sv-rp"><img src="assets/summon/ui/btn-replay.png" alt="">重播</button><button data-t="go" class="cont">繼續 ▶</button></div></div>' +
      '<button class="sv-side voc" data-t="bag"><i>🎒</i><b>道具背包</b></button>';
    else if (!multi) p.innerHTML =
      '<div class="sv-ladder">' + ['SSR', 'SR', 'R', 'N'].map(function (r) { return '<span class="pl rr-' + r + (r === d.rar ? ' on' : '') + '"><img src="assets/summon/ui/plate-' + r.toLowerCase() + '.png" alt=""><b>' + r + '</b><small>' + SM_RNAME[r] + '</small></span>'; }).join('') + '</div>' +
      '<div class="sv-name"><img src="assets/summon/ui/name-panel.png" alt=""><b>' + esc(d.zh) + '</b><span>' + esc(d.en) + '</span></div>' +
      '<div class="sv-meta"><span><img src="assets/summon/elements/icon-' + d.el + '.png" alt="">' + ELEMENTS[d.el].name + '屬性</span><span><img src="assets/summon/ui/badge-butterfly.png" alt="">' + esc(d.race) + '</span></div>' +
      '<div class="sv-stars pn-stars">' + Array.from({ length: stars }, function (_, k) { return '<i style="--k:' + k + '">★</i>'; }).join('') + '</div>' +
      '<div class="sv-lv"><img src="assets/summon/ui/bar-cream.png" alt=""><b>Lv.' + (g.inst ? g.inst.lv : 1) + '</b></div>' +
      '<div class="sv-get ' + ((g.frag || g.dup) ? 'dup' : 'new') + '">' + ((g.frag || g.dup) ? dupTxt(g) : 'NEW 首次取得') + '</div>' +
      '<div class="sv-dlg"><img class="frame" src="assets/summon/ui/dialogue-panel.png" alt=""><div class="ava"><img src="' + avatarOf(d, g.inst && g.inst.stage) + '" alt=""></div>' +
        '<button data-t="play" class="spk" aria-label="播放"><img src="assets/summon/ui/btn-speaker.png" alt=""></button>' +
        '<div class="txt"><div class="en" lang="en"></div><div class="zh">' + esc(ln[1]) + '</div></div><div class="pn-tip"></div>' +
        '<div class="tools"><button data-t="zh" class="' + (showZh ? 'on' : '') + '">中文 ' + (showZh ? '顯示' : '隱藏') + '</button><button data-t="echo">🎤 跟讀</button></div>' +
        '<div class="ctl"><button data-t="slow" class="ic" aria-label="慢速播放"><img src="assets/summon/ui/btn-speaker.png" alt=""><i>慢速</i></button><button data-t="play" class="sv-rp"><img src="assets/summon/ui/btn-replay.png" alt="">重播</button><button data-t="go" class="cont">繼續 ▶</button></div></div>' +
      '<button class="sv-side fav' + (isFav(ln[0]) ? ' on' : '') + '" data-t="fav"><i>📖</i><b>' + (isFav(ln[0]) ? '已收藏' : '句子收藏') + '</b></button>' +
      '<button class="sv-side voc" data-t="voc"><i>📚</i><b>單字學習</b></button>';
    else if (g.it) p.innerHTML = '<button class="pn-x" aria-label="關閉">✕</button>' +
      '<div class="pn-info"><span class="pn-rar rr-' + d.rar + '">' + d.rar + '<small>' + SM_RNAME[d.rar] + '</small></span><b class="pn-zh">' + esc(d.zh) + '</b><span class="pn-en">' + esc(d.en) + '</span>' +
        '<div class="pn-chips"><span class="ch"><img src="' + itemFace(g.ik) + '" alt="">' + g.it.cat + '</span>' + (g.it.lim ? '<span class="ch dup">限定道具，活動期間限定取得</span>' : '') + '<span class="ch new">' + (g.capped ? '道具已達上限 999' : '獲得 ' + esc(d.zh) + ' ×' + g.qty) + '</span><span class="ch">持有 ×' + itemCnt(g.ik) + '</span></div></div>' +
      '<div class="pn-talk"><div class="en" lang="en"></div><div class="zh">' + esc(ln[1]) + '</div><div class="pn-tip"></div>' +
        '<div class="pn-btns"><button data-t="play">▶ 播放</button><button data-t="slow">🐢 慢速</button><button data-t="bag">🎒 道具背包</button></div></div>';
    else p.innerHTML = (multi ? '<button class="pn-x" aria-label="關閉">✕</button>' : '') +
      '<div class="pn-info"><span class="pn-rar rr-' + d.rar + '">' + d.rar + '<small>' + SM_RNAME[d.rar] + '</small></span>' +
        '<span class="pn-stars">' + Array.from({ length: stars }, function (_, k) { return '<i style="--k:' + k + '">★</i>'; }).join('') + '</span>' +
        '<b class="pn-zh">' + esc(d.zh) + '</b><span class="pn-en">' + esc(d.en) + '</span>' +
        '<div class="pn-chips"><span class="ch el"><img src="assets/battle/badge-' + d.el + '.png" alt="">' + ELEMENTS[d.el].name + '屬性・' + SM_ELNAME[d.el] + '</span><span class="ch">' + esc(d.race) + '</span><span class="ch">初始 Lv.' + (g.inst ? g.inst.lv : 1) + '</span>' +
        ((g.frag || g.dup) ? '<span class="ch dup">' + dupTxt(g) + '</span>' : '<span class="ch new">NEW 首次取得</span>') + '</div></div>' +
      '<div class="pn-talk"><div class="en" lang="en"></div><div class="zh">' + esc(ln[1]) + '</div>' +
        '<div class="pn-tip"></div>' +
        '<div class="pn-btns"><button data-t="play">▶ 播放</button><button data-t="slow">🐢 慢速</button><button data-t="zh" class="' + (showZh ? 'on' : '') + '">中文 ' + (showZh ? '顯示' : '隱藏') + '</button>' +
        '<button data-t="echo">🎤 跟讀</button><button data-t="fav">' + (isFav(ln[0]) ? '⭐ 已收藏' : '☆ 收藏句子') + '</button>' +
        (multi ? '' : '<button data-t="go" class="pn-go">繼續 ▶</button>') + '</div></div>';
    p.querySelector('.zh').classList.toggle('hide', !showZh);
    if (!g.it) collectPhrase(d, ln);
    else if (g.cf) { var tipS = p.querySelector('.pn-tip'); if (tipS) tipS.innerHTML = '<b>' + esc(g.cd.zh) + '的碎片 +' + g.cf + '</b>　' + (g.mg ? '<b>集滿了！已合成「' + esc(g.cd.zh) + '」角色卡' + (g.mdup ? '（已經有這張卡，變成升星用的重複卡）' : '') + '</b>　' : '') + '<small>碎片進度 ' + cfCnt(g.cd.id) + ' / ' + cfNeed(g.cd) + '，集滿自動合成角色卡</small>'; }
    else { var tip0 = p.querySelector('.pn-tip'); if (tip0) tip0.innerHTML = (g.capped ? '<b>道具已達上限 999</b>　' : '') + (g.it.lim ? '<b>限定道具，活動期間限定取得</b>　' : '') + g.it.desc + '<small>' + (g.it.mat || g.it.cat === '進化素材' || g.it.cat === '升星道具' ? '素材已放入背包，可在「卡牌進化」中使用' : '道具已放入背包，可在卡片詳細資訊中使用') + '</small>'; }
    // 星星依序出現
    p.querySelectorAll('.pn-stars i').forEach(function (s, k) { T(function () { s.classList.add('on'); Sfx.play('star-appear', 0, false, k); }, (cm ? 0 : 250) + k * (cm ? 0 : 180)); });
    // 英文逐字（逐詞）顯示，中文直接顯示
    var en = p.querySelector('.en'), words = ln[0].split(/\s+/), k = 0;
    en.innerHTML = words.map(function (w, j) { var key = w.toLowerCase().replace(/[^a-z']/g, '').replace(/'s$/, ''); return '<span class="w' + (SM_VOCAB[key] ? ' vk' : '') + '" data-w="' + esc(key) + '" data-j="' + j + '">' + esc(w) + '</span>'; }).join(' ');
    var ws = en.querySelectorAll('.w');
    clearInterval(talkT);
    if (cm) ws.forEach(function (w) { w.classList.add('in'); });
    else talkT = setInterval(function () { if (!ov.isConnected || k >= ws.length) return clearInterval(talkT); ws[k++].classList.add('in'); }, 110);
    if (auto) T(function () { speak(false); }, cm ? 200 : 600);
  }
  function isFav(en) { return (S.inv.phr || []).some(function (x) { return x.en === en && x.fav; }); }
  function speak(slow) {
    if (curI < 0) return; var g = got[curI], ln = lineOf(g), p = ov.querySelector('.sms-panel'), ws = p.querySelectorAll('.en .w');
    ws.forEach(function (w) { w.classList.add('in'); w.classList.remove('hl'); }); clearInterval(talkT); clearTimeout(hlT);
    // 句子逐字標示：有 boundary 事件用事件，沒有就依語速估算
    var starts = [], pos = 0; ln[0].split(/\s+/).forEach(function (w) { pos = ln[0].indexOf(w, pos); starts.push(pos); pos += w.length; });
    var gotB = false, t0 = 0;
    function mark(j) { ws.forEach(function (w, q) { w.classList.toggle('hl', q === j); }); }
    function est(j) { if (gotB || j >= ws.length || !ov.isConnected) return; mark(j); hlT = setTimeout(function () { est(j + 1); }, (220 + ws[j].textContent.length * 55) * (slow ? 1.6 : 1)); }
    CardVoice.speak(g.d, ln[0], { slow: slow, force: true,
      onstart: function () { est(0); },
      onword: function (ci) { gotB = true; clearTimeout(hlT); var j = 0; starts.forEach(function (s, q) { if (s <= ci) j = q; }); mark(j); },
      onend: function () { clearTimeout(hlT); mark(-1); } });
  }
  function echo(btn) { // 跟讀練習：只做回饋，不影響已取得的卡片
    var g = got[curI], ln = lineOf(g), tip = ov.querySelector('.pn-tip'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { tip.innerHTML = '這個瀏覽器不支援語音辨識，請改用 Chrome 或 Edge 練習跟讀。'; return; }
    try { speechSynthesis.cancel(); } catch (e) { }
    rec = new SR(); rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
    Sfx.focus('microphone', true);
    btn.classList.add('rec'); btn.textContent = '🎙️ 請唸出句子…'; tip.innerHTML = '請對著麥克風唸：<b>' + esc(ln[0]) + '</b>';
    var norm = function (s) { return s.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean); };
    rec.onresult = function (e) {
      var target = norm(ln[0]), best = 0, heard = '';
      for (var a = 0; a < e.results[0].length; a++) { var h = norm(e.results[0][a].transcript), hit = target.filter(function (w) { return h.indexOf(w) >= 0; }).length / target.length; if (hit > best) { best = hit; heard = e.results[0][a].transcript; } }
      var pc = Math.round(best * 100);
      tip.innerHTML = (pc >= 80 ? '🌟 太棒了！' : pc >= 50 ? '👍 很不錯，再試一次會更好！' : '💪 加油，先聽一次再跟著唸！') + ' 跟讀相似度 <b>' + pc + '%</b><small>我聽到：' + esc(heard || '（沒有聽清楚）') + '</small>';
    };
    rec.onerror = function () { Sfx.focus('microphone', false); tip.innerHTML = '沒有聽到聲音，請確認已允許使用麥克風後再試一次。'; };
    rec.onend = function () { Sfx.focus('microphone', false); btn.classList.remove('rec'); btn.textContent = '🎤 跟讀'; };
    try { rec.start(); } catch (e) { rec.onend(); }
  }
  /* ---------- 十連：結果總覽 ---------- */
  function agCharge() { var b = ov && ov.querySelector('.sv-res .ag'); if (b) chargeBtn(b); }
  function summary() {
    if (pendingSsr() >= 0) return queueSsr(summary); // 還沒展示的 SSR 角色先逐張展示
    setState('result'); fx.stopAmbient(); Sfx.play('summon-complete'); agCharge();
    var cnt = { SSR: 0, SR: 0, R: 0, N: 0 }, shard = 0, cfn = 0, nw = 0, ni = 0;
    got.forEach(function (g) { cnt[g.d.rar]++; shard += g.frag; if (g.cf) cfn += g.cf; if (g.it) ni++; else if (!g.frag && !g.dup) nw++; });
    ov.querySelector('.sms-panel').className = 'sms-panel';
    var tt = ov.querySelector('.sms-title'); tt.className = 'sms-title ten'; tt.innerHTML = '<b>十連召喚結果</b>';
    ov.querySelector('.sv-bub p').innerHTML = '<span>' + (cnt.SSR ? '太棒了！' : cnt.SR ? '好厲害！' : '召喚完成！') + '</span><span>' + (cnt.SSR || cnt.SR ? '這次召喚獲得了' : '這次收集到') + '</span><em>' + (cnt.SSR ? cnt.SSR + ' 個 SSR！' : cnt.SR ? cnt.SR + ' 個 SR！' : nw + ' 位新角色！') + '</em>' + '<small>新角色 ' + nw + ' 名，道具 ' + ni + ' 件' + (cfn ? '，角色碎片 +' + cfn : '') + (shard ? '，星辰碎片 +' + shard : '') + '</small>';
    ov.querySelector('.sms-skip').style.display = 'none';
    return;
    var s = ov.querySelector('.sms-sum'); s.className = 'sms-sum on';
    s.innerHTML = '<div class="sum-box"><b class="sum-h">✦ 召喚結果 ✦<small>Summon Results</small></b>' +
      '<div class="sum-cnt">' + ['SSR', 'SR', 'R', 'N'].map(function (r) { return '<span class="rr-' + r + '"><em>' + r + '</em>×' + cnt[r] + '</span>'; }).join('') + '</div>' +
      '<div class="sum-grid">' + got.map(function (g, i) { return '<button class="rr-' + g.d.rar + '" data-i="' + i + '"><img src="' + faceOf(g.d, g.inst && g.inst.stage) + '" alt=""><b>' + esc(g.d.zh) + '</b><small class="' + ((g.frag || g.dup) ? 'dup' : 'new') + '">' + (g.it ? '×' + g.qty : (g.frag || g.dup) ? dupTxt(g, true) : 'NEW') + '</small></button>'; }).join('') + '</div>' +
      '<p class="sum-note">新角色 <b>' + nw + '</b> 位・星辰碎片 <b>+' + shard + '</b>・角色台詞已收錄到「卡牌英文圖鑑」</p>' +
      '<div class="sum-btns"><button data-a="cards2">再看卡片</button><button data-a="back">返回召喚殿</button><button data-a="dex">查看收藏</button><button data-a="book">📖 英文圖鑑</button></div></div>';
    ov.querySelector('.sms-skip').style.display = 'none';
  }
  async function flipAll() {
    ov.querySelector('.sms-panel').className = 'sms-panel';
    for (var i = 0; i < got.length; i++) if (!flipped[i]) { flip(i, true); await new Promise(function (r) { T(r, calm() || fast() ? 35 : 90); }); }
  }
  function skip() {
    timers.forEach(clearTimeout); timers = [];
    ov.classList.add('skipped'); setState('waiting-for-flip');
    if (!dealt) { want = 'skip'; waitHint(); return; } // 雲端結果還沒回來：先記下，結果一到直接顯示
    got.forEach(function (g, i) { var el = cardEl(i); flipped[i] = true; el.style.setProperty('--fd', '0s'); el.style.setProperty('--rot', '180deg'); el.classList.add('flipped', 'shown'); });
    if (multi) { got.forEach(function (g) { if (!g.it) collectPhrase(g.d, lineOf(g)); }); summary(); }
    else if (isSsrChar(got[0]) && !ssxDone[0]) { reveal(0); showSsr(0, true, function () { }); } // 跳過：直接顯示展示畫面的最終畫面
    else { Sfx.reveal(got[0].d.rar); reveal(0); }
    ov.querySelector('.sms-skip').style.display = 'none';
  }
  function bind() {
    ov.addEventListener('click', function (e) {
      var t = e.target, b;
      if (t.closest('.sms-skip')) return skip();
      if (t.closest('.sms-snd')) { var on = Sfx.toggle(); t.closest('.sms-snd').textContent = on ? '🔊' : '🔇'; if (!on) Sfx.bgm(false); else Sfx.bgm(true); return; }
      if (t.closest('.sms-set')) return settings();
      if (t.closest('.sms-setbox')) return;
      if ((b = t.closest('.pn-x'))) { ov.querySelector('.sms-panel').className = 'sms-panel'; return; }
      if ((b = t.closest('.sms-panel .w'))) { var w = b.dataset.w, tip = ov.querySelector('.pn-tip'); CardVoice.speak(got[curI].d, w, { force: true, slow: true }); tip.innerHTML = '<b>' + esc(b.textContent.replace(/[^A-Za-z']/g, '')) + '</b>' + (SM_VOCAB[w] ? '：' + SM_VOCAB[w] : '：（點播放聽整句）'); return; }
      if ((b = t.closest('.sms-panel button[data-t]'))) {
        var k = b.dataset.t, g = got[curI], ln = lineOf(g);
        if (k === 'play') speak(false); else if (k === 'slow') speak(true);
        else if (k === 'zh') { showZh = !showZh; ov.querySelector('.sms-panel .zh').classList.toggle('hide', !showZh); b.classList.toggle('on', showZh); b.textContent = '中文 ' + (showZh ? '顯示' : '隱藏'); }
        else if (k === 'echo') echo(b);
        else if (k === 'fav') { collectPhrase(g.d, ln); var on2 = favPhrase(ln[0]); if (b.classList.contains('sv-side')) { b.classList.toggle('on', !!on2); b.querySelector('b').textContent = on2 ? '已收藏' : '句子收藏'; } else b.textContent = on2 ? '⭐ 已收藏' : '☆ 收藏句子'; }
        else if (k === 'voc') { var tp = ov.querySelector('.pn-tip'), seen = {}, ws2 = ln[0].split(/\s+/).map(function (w) { return w.toLowerCase().replace(/[^a-z']/g, '').replace(/'s$/, ''); }).filter(function (w) { if (!SM_VOCAB[w] || seen[w]) return false; return (seen[w] = 1); });
          tp.innerHTML = ws2.length ? '<b>單字學習</b> ' + ws2.map(function (w) { return '<span class="w in vk" data-w="' + esc(w) + '">' + esc(w) + '</span> ' + SM_VOCAB[w]; }).join('　') : '這句沒有需要特別學的單字，試著跟讀整句吧！'; }
        else if (k === 'bag') CG.itemBag();
        else if (k === 'go') { setState('completed'); Sfx.play('summon-complete'); close(); }
        return;
      }
      if ((b = t.closest('.sum-grid button'))) { ov.querySelector('.sms-sum').className = 'sms-sum'; setState('waiting-for-flip'); panel(+b.dataset.i, true); return; }
      if ((b = t.closest('[data-a]'))) {
        var a = b.dataset.a;
        if (!dealt && (a === 'one' || a === 'all' || a === 'sum')) { want = a === 'one' ? (want || 'one') : 'all'; waitHint(); return; }
        if (a === 'one') { var n0 = flipped.indexOf(false); if (n0 >= 0) flip(n0); }
        else if (a === 'all') flipAll();
        else if (a === 'sum') { if (flipped.every(Boolean)) summary(); else flipAll(); }
        else if (a === 'back') { setState('completed'); close(); }
        else if (a === 'again' && b.classList.contains('charge')) chargeNudge(b);
        else if (a === 'again') { setState('completed'); close(); setTimeout(function () { CG.pull(10); }, 380); }
        else if (a === 'dex') { setState('completed'); close('cards'); }
        else if (a === 'book') CG.phraseBook();
        else if (a === 'cards2') { ov.querySelector('.sms-sum').className = 'sms-sum'; setState('waiting-for-flip'); }
        return;
      }
      if ((b = t.closest('.sc'))) {
        var i = +b.dataset.i;
        if (!dealt) { want = want || 'one'; waitHint(); return; }
        if (!flipped[i]) flip(i);
        else if (multi && b.classList.contains('shown')) panel(i, true);
        else if (!multi && (state === 'dialogue' || state === 'card-revealed')) speak(false);
      }
    });
    ov.addEventListener('keydown', function (e) { if (!multi && (e.key === 'Enter' || e.key === ' ') && !flipped[0] && e.target === ov) { e.preventDefault(); flip(0); } });
  }
  function settings() {
    var old = ov.querySelector('.sms-setbox'); if (old) return old.remove();
    var box = document.createElement('div'); box.className = 'sms-setbox';
    var row = function (k, label) { return '<label>' + label + '<input type="range" min="0" max="100" value="' + Math.round(Sfx.get(k) * 100) + '" data-k="' + k + '"><output>' + Math.round(Sfx.get(k) * 100) + '</output></label>'; };
    box.innerHTML = '<b>音量設定</b>' + row('vMusic', '🎵 背景音樂') + row('vSfx', '✨ 音效') + row('vVoice', '🗣️ 英文語音') +
      '<label class="ck"><input type="checkbox" data-k="calm"' + (Sfx.get('calm') ? ' checked' : '') + '>減少動態效果</label>' +
      '<label class="ck"><input type="checkbox" data-k="fast"' + (fast() ? ' checked' : '') + '>快速召喚（跳過開場、快速翻牌）</label>';
    box.addEventListener('input', function (e) { var k = e.target.dataset.k; if (!k) return; if (k === 'calm') { Sfx.set('calm', e.target.checked); ov.classList.toggle('calm', e.target.checked); } else if (k === 'fast') { Sfx.set('fast', e.target.checked); ov.classList.toggle('fast', e.target.checked); } else { Sfx.set(k, e.target.value / 100); e.target.nextElementSibling.textContent = e.target.value; } });
    stage.appendChild(box);
  }
  function waitHint() { // 雲端結果還沒回來：顯示等了幾秒，以及已經記下的動作
    var h = ov && ov.querySelector('.sms-hint'); if (!h || dealt) return;
    var sec = Math.floor((Date.now() - (+ov.dataset.t0 || Date.now())) / 1000), wt = { one: '結果一到就幫你翻第一張', all: '結果一到就全部翻開', skip: '結果一到就直接顯示' }[want] || '';
    h.innerHTML = '星願凝聚中…' + (sec >= 3 ? '（雲端處理中 ' + sec + ' 秒）' : '') + '<small>' + (wt || (sec >= 15 ? '網路比較慢，請稍候，不會重複扣星願券' : 'Summoning your wish…')) + '</small>';
  }
  /* ---------- 雲端抽卡：先播完金鑰祭壇進場，雲端結果回來才發牌 ---------- */
  function start(n) {
    var ph = [];
    for (var i = 0; i < (n || 1); i++) ph.push({ ph: 1, d: { id: '', rar: 'SR', el: 'light', zh: '', en: '', race: '' } });
    run(ph, true);
    ov.dataset.t0 = Date.now(); waitT = setInterval(waitHint, 1000);
    return {
      deal: function (list) {
        if (!ov || !ov.isConnected) return;
        got = list; multi = got.length > 1; dealt = true; clearInterval(waitT);
        flipped = got.map(function () { return false; });
        ssxDone = got.map(function () { return false; }); ssxSeen = 0; ssxBusy = false;
        var top = got.reduce(function (a, g) { return SM_RK[g.d.rar] > SM_RK[a.d.rar] ? g : a; }, got[0]);
        ov.className = 'sms ' + (multi ? 'multi' : 'single') + ' top-' + top.d.rar + (calm() ? ' calm' : '') + (ov.classList.contains('port') ? ' port' : '');
        ov.dataset.state = state;
        var old = ov.querySelector('.sms-circle'); if (old) { var tmp = document.createElement('div'); tmp.innerHTML = smCircle(top.d.rar, top.d.el); old.replaceWith(tmp.firstChild); }
        var pil = ov.querySelector('.sms-pillar'); if (pil) pil.style.setProperty('--rc', SM_COL[top.d.rar]);
        ov.querySelector('.sms-cards').innerHTML = got.map(smCard).join('');
        var h = ov.querySelector('.sms-hint'); if (h && state === 'waiting-for-flip') h.innerHTML = '點擊卡牌，揭開你的星願命運<small>Tap the card to reveal your destiny!</small>';
        if (state === 'waiting-for-flip') { try { Sfx.play('card-hover'); } catch (e) { } }
        if (want) { // 等待時按過的動作：結果一到馬上執行
          var wv = want; want = '';
          if (wv === 'skip') skip();
          else { timers.forEach(clearTimeout); timers = []; ov.classList.add('skipped'); setState('waiting-for-flip'); if (wv === 'all') flipAll(); else flip(0); }
        }
      },
      abort: function () { if (ov) close(); }
    };
  }
  return { run: run, start: start, close: function () { if (ov) close(); } };
})();
/*@end*/
return Summon;
};
