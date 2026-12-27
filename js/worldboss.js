/* 星語魔法學院：星辰世界王討伐戰（畫面）
 * 世界王資料、挑戰次數、傷害、排名、獎勵、商店都由雲端（星語世界王.gs）決定；這裡負責顯示，戰鬥交給 cardgame.js 的 CG.wbBattle。
 * 戰鬥結束把傷害送回雲端；網路斷線時記在這台電腦，下次打開會用同一個戰鬥編號補送（雲端只會算一次）。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  var RES = { starCoin: ['金幣', '🪙'], starGem: ['星鑽', '💎'], wishTicket: ['星願券', '🎫'], starShard: ['星塵碎片', '✨'] };
  var ELN = { fire: ['火', '#ff6b4a'], water: ['水', '#4aa8ff'], wood: ['木', '#4ccf6a'], light: ['光', '#ffd34a'], dark: ['暗', '#b77bff'], '*': ['變換', '#f0abfc'] };
  var COND = { wbc: ['收藏世界王角色卡', '種'], wbj: ['累計參與', '次'], wbk: ['成功討伐', '次'], wbl: ['最後一擊', '次'], wbd: ['累計傷害', ''], wbt: ['傷害榜第 1 名', '次'] };
  var TNAME = { wb_c7: ['七曜龍皇收藏家', '🌈'], wb_j10: ['討伐新星', '🐲'], wb_j50: ['星界守衛者', '🛡️'], wb_k30: ['屠龍勇者', '🗡️'], wb_l10: ['終焉一擊', '💥'], wb_d1e8: ['龍皇征服者', '🐉'], wb_t20: ['世界的支配者', '👑'] };
  var DOW = ['日', '一', '二', '三', '四', '五', '六'];
  var IMG = 'assets/worldboss/', ART_KEYS = ['fire', 'water', 'wood', 'light', 'dark', 'five', 'chaos']; // 每隻王的立繪：assets/worldboss/boss-<代號>.webp；檔案還沒上傳時自動改用卡牌戰鬥的怪物圖
  function artOf(b) { var bk = bossKey(b); return b.art || (ART_KEYS.indexOf(bk) >= 0 ? IMG + 'boss-' + bk + '.webp' : ''); } // 王的新立繪（討伐畫面與戰鬥畫面共用）
  function bossKey(b) { var w = ((J && J.week) || []).filter(function (x) { return x.name === b.name; })[0]; return w ? w.key : b.el; } // 雲端今日資料沒有代號，用「本週世界王」清單的名字對回去
  var ZOD = '♈♉♊♋♌♍♎♏♐♑♒♓';
  function rnd(i, k) { var x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); } // 固定的亂數：每次重畫位置一樣
  function fxPanel(el) { // 背景特效（目前做火屬性）：底部火焰＋往上飄的火星
    if (el !== 'fire') return '';
    var h = '<i class="pf-glow"></i>';
    for (var i = 0; i < 16; i++) h += '<i class="pf-flame" style="left:' + (i * 6.6 - 3 + rnd(i, 1) * 3).toFixed(1) + '%;height:' + (70 + rnd(i, 2) * 90 | 0) + 'px;animation-delay:-' + (rnd(i, 3) * 2).toFixed(2) + 's;animation-duration:' + (1.2 + rnd(i, 4) * 1.2).toFixed(2) + 's"></i>';
    for (var k = 0; k < 34; k++) h += '<i class="pf-ember" style="left:' + (rnd(k, 5) * 100).toFixed(1) + '%;--dx:' + ((rnd(k, 6) - .5) * 120 | 0) + 'px;--s:' + (2 + rnd(k, 7) * 4).toFixed(1) + 'px;animation-delay:-' + (rnd(k, 8) * 9).toFixed(2) + 's;animation-duration:' + (6 + rnd(k, 9) * 6).toFixed(2) + 's"></i>';
    return h;
  }
  function fxRing(el) { // 魔法陣特效：外圈火焰（跟著魔法陣轉）＋中心火光
    if (el !== 'fire') return '';
    var h = '<span class="wb-fire-core"></span><span class="wb-fire-ring">';
    for (var i = 0; i < 20; i++) h += '<i style="transform:rotate(' + (i * 18) + 'deg)"><b style="animation-delay:-' + (rnd(i, 11) * 1.5).toFixed(2) + 's;height:' + (9 + rnd(i, 12) * 7).toFixed(1) + '%"></b></i>';
    return h + '</span>';
  }
  var pfxEl = null;
  function ring() { // 十二星座魔法陣（慢慢旋轉）
    var t = ''; for (var i = 0; i < 12; i++) { var a = (i * 30 - 90) * Math.PI / 180; t += '<text x="' + (100 + 86 * Math.cos(a)).toFixed(1) + '" y="' + (100 + 86 * Math.sin(a)).toFixed(1) + '" transform="rotate(' + (i * 30) + ' ' + (100 + 86 * Math.cos(a)).toFixed(1) + ' ' + (100 + 86 * Math.sin(a)).toFixed(1) + ')">' + ZOD[i] + '\uFE0E</text>'; }
    var tk = ''; for (var k = 0; k < 48; k++) { var b = k * 7.5 * Math.PI / 180, r1 = k % 4 ? 75 : 72; tk += 'M' + (100 + r1 * Math.cos(b)).toFixed(1) + ' ' + (100 + r1 * Math.sin(b)).toFixed(1) + 'L' + (100 + 78 * Math.cos(b)).toFixed(1) + ' ' + (100 + 78 * Math.sin(b)).toFixed(1); }
    var st = ''; for (var m = 0; m < 8; m++) { var c = m * 45 * Math.PI / 180, sx = (100 + 97 * Math.cos(c)).toFixed(1), sy = (100 + 97 * Math.sin(c)).toFixed(1); st += '<circle class="dot" cx="' + sx + '" cy="' + sy + '" r="' + (m % 2 ? 2.2 : 3.4) + '"/>'; }
    return '<svg class="wb-ring" viewBox="-4 -4 208 208" aria-hidden="true"><circle cx="100" cy="100" r="97"/><circle cx="100" cy="100" r="94" class="th"/><circle cx="100" cy="100" r="78"/><circle cx="100" cy="100" r="60" class="th"/><path d="' + tk + '"/>' +
      '<path class="th" d="M100 22L178 100L100 178L22 100Z"/><path class="th" d="M45 45H155V155H45Z"/><path class="th" d="M100 40L152 130H48ZM100 160L48 70H152Z"/><circle cx="100" cy="100" r="22" class="th"/>' + st + t + '</svg>';
  }
  var ov = null, J = null, off = 0, tab = 'rank', refT = 0, tickT = 0, busy = false, lastLoad = 0, rtOn = false;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(+n || 0).toLocaleString('en-US'); }
  function user() { return (A().user && A().user()) || ''; }
  function cloudOn() { return !!(A().cloud && A().cloud.on && A().cloud.api && user()); }
  function api(a, d) { return A().cloud.api(a, d || {}).then(function (j) { if (!j || j.success === false) throw new Error((j && (j.message || j.error)) || '雲端沒有回應'); return j; }); }
  function toast(m) { if (A().toast) A().toast(m); else alert(m); }
  function now() { return Date.now() + off; }
  function rwTxt(rw, b) { var t = (rw || []).map(function (r) { var k = RES[r.k]; return (k ? k[1] + k[0] : /^card:/.test(r.k) ? '🃏 角色卡' : '🎁 ' + itemName(r.k)) + ' ×' + fmt(r.n); }); if (b) t.push('🏅 世界王徽章 ×' + b); return t.join('、'); }
  function itemName(k) { var map = { exp_s: '經驗書（小）', exp_m: '經驗書（中）', exp_l: '經驗書（大）', es_fire: '火焰元素石', es_water: '潮汐元素石', es_wood: '森林元素石', es_light: '星光元素石', es_dark: '暗月元素石', eh_fire: '炎獄之心', eh_water: '深海之心', eh_wood: '蒼森之心', eh_light: '聖光之心', eh_dark: '混沌之心' }; return map[k] || k; }
  /* ---------- 世界王寶箱 ---------- */
  var BOXN = { star: ['星辰寶箱', '討伐成功的參與者'], dragon: ['龍皇寶箱', '傷害榜前 3 名'], end: ['終焉寶箱', '最後一擊'] };
  var RESN = { leg: ['傳說', '🌈'], epic: ['史詩', '💜'], rare: ['稀有', '💙'], com: ['普通', '🤍'] };
  function pct(v) { return (v / 10).toFixed(1).replace(/\.0$/, '') + '%'; }
  function boxTab() {
    var b = J.box || {}, L = b.list || [], legK = {}, staff = !!J.staff; (b.leg || []).forEach(function (x) { legK[x.k] = x; });
    var se = b.season || {}, soldOut = se.cap && se.n >= se.cap, pity = b.pity || 0, need = b.need || 40;
    var h = '<div class="wb-bxbar"><span>🐉 龍鱗碎片 <b>' + fmt(b.shard) + '</b></span><span class="wb-bxpity" title="連續沒開到史詩以上的次數，到 ' + need + ' 次必定史詩以上">保底 <b>' + pity + '</b> / ' + need + '<i style="width:' + Math.min(100, pity / need * 100) + '%"></i></span><span>🌈 ' + esc(se.s || '') + ' 全服傳說 <b>' + (se.n || 0) + '</b> / ' + (se.cap || '∞') + '</span></div>';
    h += '<h4>我的寶箱' + (L.length ? '（' + L.length + ' 個）' : '') + '</h4>';
    h += L.length ? '<div class="wb-bxs">' + L.slice(0, 24).map(function (x) { var n = BOXN[x.t] || BOXN.star, nm = (b.names || {})[x.k] || ''; return '<div class="wb-bx t-' + esc(x.t) + '"><img src="' + IMG + 'chest.webp" alt=""><b>' + n[0] + '</b><small>' + esc(nm) + '｜' + esc(String(x.day || '').replace(/^(\d{4})(\d\d)(\d\d)$/, '$2/$3')) + '</small><button type="button" class="wb-btn" data-open="' + esc(x.id) + '"' + (staff ? ' disabled' : '') + '>開啟</button></div>'; }).join('') + '</div>' + (L.length > 24 ? '<p class="wb-note">還有 ' + (L.length - 24) + ' 個寶箱，開完上面的會接著顯示。</p>' : '')
      : '<p class="wb-empty">目前沒有寶箱。世界王被擊倒時，有造成傷害的人得到「星辰寶箱」，傷害榜前 3 名再得到「龍皇寶箱」，最後一擊得到「終焉寶箱」。</p>';
    h += '<h4>世界王限定角色卡（' + Object.keys(legK).length + ' / 7）</h4><div class="wb-lcards">' + Object.keys(b.cards || {}).map(function (k) {
      var own = legK[k], nm = (b.names || {})[k] || k, can = !staff && !own && !soldOut && (b.shard || 0) >= b.exch;
      return '<div class="wb-lc' + (own ? ' own' : '') + '"><img src="' + IMG + 'boss-' + k + '.webp" alt="" onerror="this.style.visibility=\'hidden\'"><b>' + esc(nm) + '</b>' + (own ? '<span class="wb-sn">No.' + ('00' + own.no).slice(-3) + '</span>' : '<button type="button" class="wb-btn" data-exch="' + k + '"' + (can ? '' : ' disabled') + '>🐉 ' + b.exch + ' 兌換</button>') + '</div>';
    }).join('') + '</div>';
    h += '<h4>最近的傳說降臨</h4><ul class="wb-recent">' + ((b.recent || []).length ? b.recent.map(function (x) { return '<li><span class="wb-sn">No.' + ('00' + x.no).slice(-3) + '</span><b>' + esc(x.cn) + '</b>' + (x.by === 'exch' ? '兌換到' : '開出') + '<em>' + esc((b.names || {})[x.k] || x.k) + '</em></li>'; }).join('') : '<li class="none">本月還沒有人得到傳說角色卡。</li>') + '</ul>';
    var R = b.rates || {};
    h += '<h4>寶箱機率（雲端抽選）</h4><table class="wb-rates"><tr><th>寶箱</th><th>🌈 傳說</th><th>💜 史詩</th><th>💙 稀有</th><th>🤍 普通</th></tr>' + ['star', 'dragon', 'end'].map(function (t) { var r = R[t] || [0, 0, 0]; return '<tr><td>' + BOXN[t][0] + '<small>' + BOXN[t][1] + '</small></td><td>' + pct(r[0]) + '</td><td>' + pct(r[1]) + '</td><td>' + pct(r[2]) + '</td><td>' + pct(1000 - r[0] - r[1] - r[2]) + '</td></tr>'; }).join('') + '</table>';
    h += '<ul class="wb-rule"><li>🌈 傳說：當天世界王的限定角色卡（SSR），每張都有全服序號，全服每月限量 ' + (se.cap || '∞') + ' 張，發完的那個月開到傳說會改成史詩。</li><li>💜 史詩：屬性之心 ×1、星願券 ×1、龍鱗碎片 30、徽章 10；💙 稀有：元素石 ×3、經驗書（大）×1、龍鱗碎片 10、徽章 5；🤍 普通：經驗書（大）×1、龍鱗碎片 2、徽章 5～15。</li><li>連續 ' + need + ' 個寶箱沒開到史詩以上，下一個必定史詩以上。</li><li>已經擁有的限定卡再開到，改成龍鱗碎片 ' + (b.dup || 50) + '；龍鱗碎片 ' + (b.exch || 100) + ' 可以兌換一張還沒有的限定卡（也占用本月限量）。</li><li>收藏全部 7 張可獲得稱號「七曜龍皇收藏家」。</li>' + (staff ? '<li>管理員帳號只能查看，不能開寶箱或兌換。</li>' : '') + '</ul>';
    return h;
  }
  function openBox(id, btn) {
    if (busy) return; busy = true; btn.disabled = true;
    var t = ((J.box.list || []).filter(function (x) { return x.id === id; })[0] || {}).t || 'star';
    var d = document.createElement('div'); d.className = 'wb-res wb-open t-' + t; d.innerHTML = '<div class="wb-ocard"><div class="wb-orays"></div><img class="wb-ochest" src="' + IMG + 'chest.webp" alt=""><p class="wb-otxt">' + BOXN[t][0] + ' 開啟中…</p></div>'; document.body.appendChild(d);
    var t0 = Date.now();
    api('wbBox', { op: 'open', id: id }).then(function (r) {
      setTimeout(function () { J.box = r.box; reveal(d, r); busy = false; }, Math.max(0, 1600 - (Date.now() - t0)));
    }).catch(function (e) { busy = false; d.remove(); toast('⚠️ ' + e.message); load(true); });
  }
  function reveal(d, r) {
    var n = RESN[r.res] || RESN.com, nm = (J.box.names || {})[r.k] || '', c = d.querySelector('.wb-ocard'); d.classList.add('r-' + r.res, 'done');
    var body = r.res === 'leg' && r.no ? '<img class="wb-oart" src="' + IMG + 'boss-' + esc(r.k) + '.webp" alt=""><h3>' + esc(nm) + '</h3><p class="wb-sn big">全服 No.' + ('00' + r.no).slice(-3) + '</p><p>世界王限定角色卡已寄到星語信箱，領取後加入卡冊！</p>'
      : r.dupCard ? '<img class="wb-oart" src="' + IMG + 'boss-' + esc(r.k) + '.webp" alt=""><h3>' + esc(nm) + '</h3><p>你已經擁有這張卡，轉換成 🐉 龍鱗碎片 ×' + r.shard + '</p>'
        : '<p class="wb-orw">' + esc(rwTxt(r.rw, r.badge)) + '</p><p>🐉 龍鱗碎片 ×' + r.shard + '</p>' + (r.soldOut ? '<p class="wb-note">本月傳說卡已經發完，改為史詩獎勵。</p>' : '') + '<p class="wb-note">道具已寄到星語信箱。</p>';
    c.innerHTML = '<div class="wb-orays"></div><p class="wb-ores">' + n[1] + ' <span>' + n[0] + '</span></p>' + body + '<button type="button" class="wb-btn wb-go2">太好了！</button>';
    c.querySelector('button').onclick = function () { d.remove(); paint(); };
  }
  function exch(k, btn) {
    if (busy) return; var nm = (J.box.names || {})[k] || k;
    if (!confirm('用 ' + J.box.exch + ' 龍鱗碎片兌換「' + nm + '」？')) return;
    busy = true; btn.disabled = true; btn._tx = btn._tx || 'ex-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    api('wbBox', { op: 'exch', k: k, txid: btn._tx }).then(function (r) { busy = false; J.box = r.box; toast('🌈 兌換成功！「' + nm + '」全服 No.' + ('00' + r.no).slice(-3) + '，已寄到星語信箱'); paint(); })
      .catch(function (e) { busy = false; if (!/網路|連不上|逾時/.test(e.message)) btn._tx = ''; toast('⚠️ ' + e.message); btn.disabled = false; });
  }
  function left(ms) { ms = Math.max(0, ms); var h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3); return h ? h + ' 時 ' + m + ' 分' : m + ' 分 ' + ('0' + s).slice(-2) + ' 秒'; }
  function pendKey() { return 'zodiac_wbpend_' + user(); }
  function pendGet() { try { return JSON.parse(localStorage.getItem(pendKey()) || 'null'); } catch (e) { return null; } }
  function pendSet(o) { try { if (o) localStorage.setItem(pendKey(), JSON.stringify(o)); else localStorage.removeItem(pendKey()); } catch (e) { } }

  /* ---------- 畫面 ---------- */
  function shell() {
    if (ov) return ov;
    ov = document.createElement('div'); ov.className = 'wb-ov';
    ov.innerHTML = '<div class="wb-panel" role="dialog" aria-label="星辰世界王討伐戰"><div class="wb-pfx" aria-hidden="true"></div><i class="wb-cn tl"></i><i class="wb-cn tr"></i><i class="wb-cn bl"></i><i class="wb-cn br"></i><header><img class="wb-emb" src="' + IMG + 'emblem.webp" alt=""><h2>星辰世界王討伐戰</h2><span class="wb-st"></span><span class="wb-clock"></span><button type="button" class="wb-x" aria-label="關閉">✕</button></header><div class="wb-body"><p class="wb-wait">讀取世界王中…</p></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('.wb-x').onclick = close;
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && ov.classList.contains('on') && !document.querySelector('.wb-res')) close(); });
    return ov;
  }
  function open() {
    shell().classList.add('on');
    if (!cloudOn()) { ov.querySelector('.wb-body').innerHTML = '<p class="wb-wait">世界王討伐需要連線到雲端（請先登入雲端帳號）。</p>'; return; }
    var pd = pendGet(); if (pd) sendEnd(pd, true); else load();
    clearInterval(refT); refT = setInterval(function () { if (!ov.classList.contains('on') || busy || document.hidden) return; if (window.ZRT && ZRT.live() && Date.now() - lastLoad < 120000) return; load(true); }, 25000); // 有即時層：生命值即時推送，2 分鐘才完整重讀一次；沒有：25 秒輪詢
    rtHook();
    clearInterval(tickT); tickT = setInterval(clock, 1000);
  }
  function rtHook() { // 即時層：別人打出傷害時，血條直接更新（不用向 Apps Script 讀）
    if (rtOn || !window.ZRT) return; rtOn = true;
    ZRT.on('wb', function (x) {
      if (!x || !J || !ov || !ov.classList.contains('on') || x.day !== J.day || busy) return;
      var stCh = (x.st === 'dead') !== (J.st === 'dead') || (x.st === 'paused') !== (J.st === 'paused') || (!!x.settled !== !!J.settled);
      if (stCh) return load(true);
      if (x.hp > J.hp) return; // 舊資料：生命只會往下
      J.hp = x.hp; J.hp0 = x.hp0; J.ph = x.ph; J.participants = Math.max(J.participants, x.n || 0);
      var pct = J.hp0 ? J.hp / J.hp0 * 100 : 0, q = function (s) { return ov.querySelector(s); };
      if (q('.wb-hpbar i')) q('.wb-hpbar i').style.setProperty('--p', pct.toFixed(2)); if (q('.wb-hpbar span')) q('.wb-hpbar span').textContent = pct.toFixed(1) + '%';
      if (q('.wb-hpnum b')) q('.wb-hpnum b').textContent = pct.toFixed(1) + '%';
      if (q('.wb-hpnum small')) q('.wb-hpnum small').textContent = fmt(J.hp) + ' / ' + fmt(J.hp0);
      var kp = ov.querySelectorAll('.wb-kpis b'); if (kp[3]) kp[3].textContent = J.participants + ' 人';
      var ph = q('.wb-phs'); if (ph) ph.innerHTML = phases();
    });
  }
  function close() { if (ov) ov.classList.remove('on'); clearInterval(refT); clearInterval(tickT); }
  function load(quiet) {
    if (!quiet) ov.querySelector('.wb-body').innerHTML = '<p class="wb-wait">讀取世界王中…</p>';
    return api('wbInfo', {}).then(function (j) { J = j; lastLoad = Date.now(); off = j.now - Date.now(); paint(); }).catch(function (e) { if (!quiet) ov.querySelector('.wb-body').innerHTML = '<p class="wb-wait">⚠️ ' + esc(e.message) + '</p>'; });
  }
  var STN = { open: ['討伐開放中', '#34d399'], soon: ['尚未開放', '#a78bfa'], dead: ['已擊倒', '#fbbf24'], over: ['今日已結束', '#94a3b8'], paused: ['暫停中', '#f87171'], none: ['今天沒有世界王', '#94a3b8'] };
  function clock() {
    if (!J || !ov) return; var c = ov.querySelector('.wb-clock'), t = now();
    c.textContent = J.st === 'soon' ? '距離開放 ' + left(J.openAt - t) : J.st === 'open' ? '剩餘 ' + left(J.closeAt - t) : '開放時間 ' + J.open + '～' + J.close;
    if ((J.st === 'soon' && t >= J.openAt) || (J.st === 'open' && t >= J.closeAt)) { J.st = 'x'; load(true); }
  }
  function phases() { return (J.phases || []).slice(1).map(function (p, i) { return '<span class="wb-ph' + (J.ph === i + 1 ? ' on' : J.ph > i + 1 ? ' past' : '') + '" title="' + esc(p[1]) + '"><b>' + (i + 1) + '</b>' + esc(p[0]) + '</span>'; }).join(''); }
  function paint() {
    var j = J, b = j.boss, st = STN[j.st] || STN.none, el = b ? ELN[b.el] || ELN.dark : ELN.dark, pct = j.hp0 ? j.hp / j.hp0 * 100 : 0;
    var pn = ov.querySelector('.wb-panel'), bgk = b ? bossKey(b) : ''; // 每隻王的專屬背景 bg-<代號>.webp 疊在預設星空上；檔案還沒上傳時就只看到星空
    pn.style.backgroundImage = ['fire', 'water', 'wood', 'light'].indexOf(bgk) >= 0 ? 'url(' + IMG + 'bg-' + bgk + '.webp), url(' + IMG + 'bg.webp)' : '';
    var fxe = b ? (b.el === '*' ? '' : b.el) : ''; pn.dataset.el = fxe; // 屬性特效（CSS 依 data-el 換顏色與動畫）
    if (pfxEl !== fxe) { pfxEl = fxe; pn.querySelector('.wb-pfx').innerHTML = fxPanel(fxe); } // 只有換屬性才重建，動畫不會每次重畫都重來
    var sb = ov.querySelector('.wb-st'); sb.textContent = st[0]; sb.className = 'wb-st st-' + (STN[j.st] ? j.st : 'none'); clock();
    if (!b) { ov.querySelector('.wb-body').innerHTML = '<p class="wb-wait">今天沒有世界王，敬請期待！</p>'; return; }
    var R = j.rule, maxT = R.tries, leftT = Math.max(0, maxT - j.me.t), pw = window.CG && CG.wbPower ? CG.wbPower() : 0, ek = b.el === '*' ? 'dark' : b.el, bk = bossKey(b), fb = window.CG && CG.wbArt ? CG.wbArt(ek) : '', art = artOf(b) || fb;
    var canGo = j.st === 'open' && leftT > 0 && !j.staff && j.lv >= R.minLv && (!pw || pw >= R.minPw);
    var why = j.staff ? '管理員帳號只能觀看' : j.lv < R.minLv ? '需要等級 ' + R.minLv + '（目前 ' + j.lv + '）' : pw && pw < R.minPw ? '隊伍戰力需要 ' + fmt(R.minPw) + '（目前 ' + fmt(pw) + '）' : j.st === 'soon' ? j.open + ' 開放' : j.st === 'dead' ? '世界王已被擊倒' : j.st === 'over' ? '今日討伐已結束' : j.st === 'paused' ? '暫停中' : leftT <= 0 ? '今日次數已用完' : '';
    var claimN = j.earned.filter(function (x) { return !x.got; }).length;
    var h = '<div class="wb-top" style="--wbc:' + el[1] + '"><i class="wb-fc tl"></i><i class="wb-fc tr"></i><i class="wb-fc bl"></i><i class="wb-fc br"></i>' +
      '<div class="wb-boss">' + fxRing(ek) + ring() + (art ? '<img class="wb-art" src="' + esc(art) + '" alt="' + esc(b.name) + '" data-fb="' + esc(fb !== art ? fb : '') + '" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=\'\'}else this.remove()">' : '') + '</div>' +
      '<div class="wb-info"><h3>' + esc(b.name) + '</h3><p class="wb-tags"><em class="t-el" style="--c:' + el[1] + '">' + el[0] + '屬性</em>' + (b.race ? '<em class="t-race">' + esc(b.race) + '</em>' : '') + '<em class="t-gold">世界級 BOSS</em></p><p class="wb-desc">' + esc(b.desc || '') + '</p>' +
      '<div class="wb-hp"><div class="wb-hpbar" role="meter" aria-label="世界王剩餘生命" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct.toFixed(1) + '"><i style="--p:' + pct.toFixed(2) + '"></i><span>' + pct.toFixed(1) + '%</span></div><div class="wb-hpnum"><b>' + pct.toFixed(1) + '%</b><small>' + fmt(j.hp) + ' / ' + fmt(j.hp0) + '</small></div></div>' +
      '<div class="wb-phs">' + phases() + '</div>' +
      '<div class="wb-kpis"><span class="k-try"><small>今日挑戰</small><b>' + j.me.t + ' / ' + maxT + '</b></span><span class="k-dmg"><small>個人累積傷害</small><b>' + fmt(j.me.dmg) + '</b></span><span class="k-rank"><small>全服排名</small><b>' + (j.me.r ? '#' + j.me.r : '—') + '</b></span><span class="k-ppl"><small>參與人數</small><b>' + j.participants + ' 人</b></span></div>' +
      '<div class="wb-go"><button type="button" class="wb-gobtn" data-go' + (canGo ? '' : ' disabled') + '><b>⚔ 參與討伐</b><small>剩餘挑戰次數 ' + leftT + ' 次</small></button>' + (why ? '<span class="wb-why">' + esc(why) + '</span>' : pw && R.recPw && pw < R.recPw ? '<span class="wb-why soft">推薦戰力 ' + fmt(R.recPw) + ' 以上（目前 ' + fmt(pw) + '），低戰力也能參加拿參與獎勵！</span>' : '') +
      (j.killer ? '<span class="wb-kill">💥 最後一擊：' + esc(j.killer) + '</span>' : '') + '</div></div></div>' +
      '<nav class="wb-tabs">' + [['rank', '傷害排行'], ['rw', '討伐獎勵' + (claimN ? '<i>' + claimN + '</i>' : '')], ['bless', '學習祝福'], ['box', '寶箱' + (J.box && J.box.list && J.box.list.length ? '<i>' + J.box.list.length + '</i>' : '')], ['shop', '世界王商店'], ['title', '限定稱號'], ['week', '本週世界王'], ['rule', '規則']].map(function (t) { return '<button type="button" data-tab="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '"><img src="' + IMG + (t[0] === 'box' ? 'chest' : 'ti-' + t[0]) + '.webp" alt="">' + t[1] + '</button>'; }).join('') + '</nav><div class="wb-tab">' + tabHtml() + '</div>';
    var body = ov.querySelector('.wb-body'), sc = body.scrollTop; body.innerHTML = h; body.scrollTop = sc;
    body.querySelector('[data-go]').onclick = fight;
    body.querySelectorAll('[data-tab]').forEach(function (x) { x.onclick = function () { tab = x.dataset.tab; paint(); }; });
    body.querySelectorAll('[data-claim]').forEach(function (x) { x.onclick = function () { claim(x.dataset.claim, x); }; });
    body.querySelectorAll('[data-buy]').forEach(function (x) { x.onclick = function () { buy(x.dataset.buy, x); }; });
    body.querySelectorAll('[data-open]').forEach(function (x) { x.onclick = function () { openBox(x.dataset.open, x); }; });
    body.querySelectorAll('[data-exch]').forEach(function (x) { x.onclick = function () { exch(x.dataset.exch, x); }; });
  }
  function tabHtml() {
    var j = J;
    if (tab === 'rank') return '<ol class="wb-board">' + (j.board.length ? j.board.map(function (x) { return '<li class="' + (x.me ? 'me' : '') + '"><span class="r r' + x.r + '">' + x.r + '</span><b>' + esc(x.cn) + '</b><small>' + esc(x.cls || '') + '</small><em>' + fmt(x.dmg) + '</em></li>'; }).join('') : '<li class="none"><span>還沒有人造成傷害，快來當第一位討伐者！</span></li>') + '</ol>' +
      '<p class="wb-note">排名獎勵：' + j.rankRw.map(function (r) { return (r[0] === r[1] ? '第 ' + r[0] + ' 名' : r[1] >= 9999 ? '其他有效參與者' : '第 ' + r[0] + '～' + r[1] + ' 名') + ' ' + rwTxt(wb3(r), r[5]); }).join('；') + '。世界王被擊倒或開放時間結束時結算，自動寄到星語信箱。</p>';
    if (tab === 'rw') {
      var E = j.earned, can = E.filter(function (x) { return !x.got; });
      return '<div class="wb-rwbar"><span>🏅 世界王徽章：<b>' + fmt(j.badge) + '</b></span>' + (can.length && !j.staff ? '<button type="button" class="wb-btn gold" data-claim="*">全部領取（' + can.length + '）</button>' : '') + '</div>' +
        '<h4>每日參與獎勵</h4><ul class="wb-ms">' + j.joinRw.map(function (x, i) { return msRow('j' + i, '完成第 ' + x.n + ' 次討伐', (j.me.n || 0) >= x.n, rwTxt(x.rw, x.b)); }).join('') + '</ul>' +
        '<h4>個人傷害累積獎勵（今日）</h4><ul class="wb-ms">' + j.dmgRw.map(function (x, i) { return msRow('d' + i, '累積傷害 ' + fmt(x[0]), (j.me.dmg || 0) >= x[0], rwTxt(wb3([0, 0, x[1], x[2], 0]), x[3]), Math.min(100, (j.me.dmg || 0) / x[0] * 100)); }).join('') + '</ul>' +
        '<h4>全服討伐進度（至少參加 1 次）</h4><ul class="wb-ms">' + j.srvRw.map(function (x, i) { var p = j.hp0 ? (j.hp0 - j.hp) / j.hp0 * 100 : 0; return msRow('s' + i, '全服討伐 ' + x.p + '%', p >= x.p - 1e-9 && (j.me.n || 0) >= 1, rwTxt(x.rw), Math.min(100, p / x.p * 100)); }).join('') + '</ul>' +
        '<p class="wb-note">💥 最後一擊：世界王徽章 ×' + j.lastRw + '、稱號進度「終焉一擊」。結算後還沒領的獎勵會自動寄到星語信箱。</p>';
    }
    if (tab === 'bless') {
      var L = j.learn || {}, B = j.bless || {}, it = [['word', '每日學習「單字練習」', '討伐攻擊力 +5%'], ['grammar', '每日學習「文法練習」', '討伐生命值 +5%'], ['read', '完成閱讀測驗 1 篇', '討伐回復力 +5%'], ['pron', '每日學習「發音練習」', '轉珠時間 +1 秒'], ['type', '英打世界今天同步練習 3 次', '轉珠時間 +1 秒'], ['math', '數學世界今天獲得 20 金幣', '討伐攻擊力 +5%'], ['chest', '打開今日學習寶箱（全部完成）', '額外討伐機會 +1 次']];
      return '<p class="wb-note">學習可以讓你在世界王戰鬥中變強（每天重置，只在世界王戰鬥生效）。由雲端用你的學習紀錄判斷。</p><ul class="wb-bless">' + it.map(function (x) { return '<li class="' + (L[x[0]] ? 'on' : '') + '"><span>' + (L[x[0]] ? '✅' : '⬜') + '</span><b>' + x[1] + '</b><em>' + x[2] + '</em></li>'; }).join('') + '</ul>' +
        '<p class="wb-sum">目前加成：攻擊 ×' + (B.atkX || 1).toFixed(2) + (j.tb ? '（稱號 +' + Math.round(j.tb * 100) + '%）' : '') + '　生命 ×' + (B.hpX || 1).toFixed(2) + '　回復 ×' + (B.recX || 1).toFixed(2) + '　轉珠 +' + (B.time || 0) + ' 秒　挑戰次數 +' + (B.extra || 0) + '</p>';
    }
    if (tab === 'box') return boxTab();
    if (tab === 'shop') return '<div class="wb-rwbar"><span>🏅 世界王徽章：<b>' + fmt(j.badge) + '</b></span><small>徽章只能從世界王討伐取得，不販售</small></div><div class="wb-shop">' + j.shop.map(function (s) {
      var rest = s.lim ? s.lim - s.used : 99, can = !j.staff && rest > 0 && j.badge >= s.cost;
      return '<div class="wb-it' + (rest <= 0 ? ' sold' : '') + '"><b>' + esc(s.name) + '</b><span class="wb-cost">🏅 ' + fmt(s.cost) + '</span><small>' + (s.lim ? (s.per === 'ever' ? '限兌 ' : '每週限兌 ') + s.lim + ' 次（剩 ' + Math.max(0, rest) + '）' : '不限次數') + '</small>' +
        (rest > 0 ? '<span class="wb-buy">' + (s.pick ? '<select data-el="' + s.id + '" aria-label="選擇屬性">' + ['fire', 'water', 'wood', 'light', 'dark'].map(function (e) { return '<option value="' + e + '">' + ELN[e][0] + '屬性</option>'; }).join('') + '</select>' : '') + (s.title ? '' : '<input type="number" min="1" max="' + Math.min(rest, 99) + '" value="1" data-q="' + s.id + '" aria-label="數量">') + '<button type="button" class="wb-btn" data-buy="' + s.id + '"' + (can ? '' : ' disabled') + '>兌換</button></span>' : '<span class="wb-got">已兌換完畢</span>') + '</div>';
    }).join('') + '</div>';
    if (tab === 'title') return '<p class="wb-note">世界王限定稱號由雲端依你的討伐紀錄自動頒發。每擁有一個世界王稱號，世界王戰鬥攻擊 +1%（最多 +3%，只在世界王戰鬥有效）。</p><ul class="wb-titles">' + j.titles.map(function (t) {
      var n = TNAME[t.id] || [t.id, '🏅'], c = COND[t.cond] || ['', ''], done = t.v >= t.need;
      return '<li class="' + (done ? 'done' : '') + '"><span class="ic">' + n[1] + '</span><div><b>' + n[0] + '</b><small>' + c[0] + ' ' + fmt(t.need) + ' ' + c[1] + '</small><span class="wb-bar"><i style="width:' + Math.min(100, t.v / t.need * 100) + '%"></i></span></div><em>' + (done ? '✔ 已達成' : fmt(t.v) + ' / ' + fmt(t.need)) + '</em></li>';
    }).join('') + '</ul>';
    if (tab === 'week') { var d = new Date(now() + 8 * 36e5).getUTCDay(); return '<ul class="wb-week">' + j.week.map(function (w, i) { var e = ELN[w.el] || ELN['*']; return '<li class="' + (i === d ? 'on' : '') + '"><b>星期' + DOW[i] + '</b><em style="background:' + e[1] + '">' + e[0] + '</em><strong>' + esc(w.name) + '</strong><small>' + esc(w.race) + '｜' + esc(w.desc) + '</small></li>'; }).join('') + '</ul>'; }
    var R = j.rule;
    return '<ul class="wb-rules"><li>解鎖條件：' + (R.minLv > 0 ? '玩家 Lv.' + R.minLv + '、' : '不限等級、') + '隊伍戰力 ' + fmt(R.minPw) + ' 以上（推薦 ' + fmt(R.recPw) + '）</li><li>開放時間：每日 ' + j.open + '～' + j.close + '（台灣時間）</li><li>每日挑戰 ' + R.tries + ' 次（學習寶箱 +1）、單次戰鬥最多 ' + R.turns + ' 回合、基礎轉珠 ' + R.moveT + ' 秒</li>' +
      '<li>全服共用生命值，不需要同時在線；每場戰鬥以開始時的世界王階段為準。</li><li>隊伍被擊倒或回合用完都會結算這場的有效傷害；不能使用復活道具。</li><li>世界王被擊倒或開放時間結束時結算，獎勵自動寄到星語信箱。</li>' +
      '<li>階段：' + (j.phases || []).slice(1).map(function (p, i) { return (i + 1) + '. ' + p[0] + '（' + p[1] + '）'; }).join('；') + '</li></ul>';
  }
  function wb3(r) { var o = []; if (r[2]) o.push({ k: 'starCoin', n: r[2] }); if (r[3]) o.push({ k: 'starGem', n: r[3] }); if (r[4]) o.push({ k: 'wishTicket', n: r[4] }); return o; }
  function msRow(k, t, done, rw, pct) {
    var got = J.me.c && J.me.c[k];
    return '<li class="' + (done ? 'done' : '') + (got ? ' got' : '') + '"><div><b>' + esc(t) + '</b><small>' + esc(rw) + '</small>' + (pct != null && !done ? '<span class="wb-bar"><i style="width:' + pct.toFixed(1) + '%"></i></span>' : '') + '</div>' +
      (got ? '<span class="wb-got">✔ 已領取</span>' : done && !J.staff ? '<button type="button" class="wb-btn gold" data-claim="' + k + '">領取</button>' : '<span class="wb-todo">' + (done ? '達成' : '未達成') + '</span>') + '</li>';
  }

  /* ---------- 動作 ---------- */
  function fight() {
    if (busy) return;
    if (window.CG && CG.wbReady && !CG.wbReady()) { toast('請先到「隊伍編成」安排出戰隊伍（還沒扣挑戰次數）'); close(); if (CG.open) { CG.open(); setTimeout(function () { CG.go('team'); }, 200); } return; }
    busy = true;
    var b = ov.querySelector('[data-go]'); if (b) b.disabled = true;
    api('wbStart', {}).then(function (P) {
      if (P && P.boss && !P.boss.face) P.boss.face = artOf(P.boss); // 戰鬥畫面也用新立繪（圖還沒上傳時戰鬥會自動改回怪物圖）
      close();
      if (window.CG && CG.open) CG.open();
      setTimeout(function () {
        var ok = window.CG && CG.wbBattle && CG.wbBattle(P, function (info) {
          sendEnd({ id: P.id, dmg: info.dmg, turns: info.turn, combo: info.combo, dead: info.dead, win: info.win, name: P.boss.name });
        });
        if (!ok) { busy = false; toast('⚠️ 戰鬥沒有開始（這次挑戰次數已經用掉，請聯絡老師補回）'); }
      }, 120);
    }).catch(function (e) { busy = false; toast('⚠️ ' + e.message); load(true); });
  }
  function sendEnd(R, resume) {
    pendSet(R); busy = true;
    if (!ov || !ov.classList.contains('on')) { shell().classList.add('on'); clearInterval(tickT); tickT = setInterval(clock, 1000); }
    ov.querySelector('.wb-body').innerHTML = '<p class="wb-wait">正在把傷害送回雲端…</p>';
    api('wbEnd', { id: R.id, dmg: R.dmg, turns: R.turns, combo: R.combo }).then(function (r) {
      pendSet(null); busy = false; result(R, r, resume); load(true);
    }).catch(function (e) {
      busy = false;
      if (/找不到這場戰鬥/.test(e.message)) { pendSet(null); toast('⚠️ ' + e.message); return load(); }
      ov.querySelector('.wb-body').innerHTML = '<p class="wb-wait">⚠️ 傷害還沒送到雲端：' + esc(e.message) + '<br><small>已經記在這台電腦，下次打開世界王會自動補送（不會重複計算）</small><br><button type="button" class="wb-btn" id="wbRetry">再試一次</button></p>';
      var rb = document.getElementById('wbRetry'); if (rb) rb.onclick = function () { sendEnd(R, resume); };
    });
  }
  function result(R, r, resume) {
    var d = document.createElement('div'); d.className = 'wb-res';
    d.innerHTML = '<div class="wb-rcard' + (r.kill ? ' kill' : '') + '"><h3>' + (r.kill ? '💥 最後一擊！世界王討伐成功！' : resume ? '✔ 上次的討伐已補送' : R.dead ? '隊伍倒下了' : '討伐結束') + '</h3>' +
      '<p class="wb-rd">本次有效傷害<b>' + fmt(r.dmg) + '</b></p>' + (r.dmg < (R.dmg || 0) && !r.dup ? '<p class="wb-note">回報 ' + fmt(R.dmg) + '，超過上限或世界王剩餘生命的部分不計。</p>' : '') +
      '<p>今日累積傷害 <b>' + fmt(r.my) + '</b>　｜　全服排名 <b>' + (r.r ? '#' + r.r : '—') + '</b></p><p>世界王剩餘 <b>' + fmt(r.hp) + '</b> / ' + fmt(r.hp0) + '</p>' +
      (r.kill ? '<p class="wb-note">最後一擊獎勵：世界王徽章已入帳。排名獎勵已寄到星語信箱。</p>' : '') + '<button type="button" class="wb-btn big">確定</button></div>';
    document.body.appendChild(d);
    d.querySelector('button').onclick = function () { d.remove(); };
  }
  function claim(k, btn) {
    btn.disabled = true;
    api('wbClaim', { key: k }).then(function (r) { toast(r.got.length ? '🎉 領取成功！獎勵已寄到星語信箱' : '已經領過了'); return load(true); }).catch(function (e) { toast('⚠️ ' + e.message); btn.disabled = false; });
  }
  function buy(id, btn) {
    var s = J.shop.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    var q = ov.querySelector('[data-q="' + id + '"]'), n = s.title ? 1 : Math.max(1, Math.min(99, Math.round(+(q && q.value) || 1))), el = ov.querySelector('[data-el="' + id + '"]');
    if (!confirm('用 ' + fmt(s.cost * n) + ' 枚世界王徽章兌換「' + s.name + '」' + (n > 1 ? ' ×' + n : '') + '？')) return;
    btn.disabled = true; btn._tx = btn._tx || 'wb-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    api('wbBuy', { item: id, n: n, el: el ? el.value : '', txid: btn._tx }).then(function (r) { btn._tx = ''; toast(s.title ? '🎖️ 獲得限定稱號！' : '🛍️ 兌換成功！已寄到星語信箱（剩 ' + fmt(r.badge) + ' 枚徽章）'); return load(true); })
      .catch(function (e) { if (!/網路|連不上|逾時/.test(e.message)) btn._tx = ''; toast('⚠️ ' + e.message); btn.disabled = false; });
  }

  window.ZWorldBoss = { open: open, close: close, stats: function () { var s = (J && J.stats) || {}; return { wbj: s.j || 0, wbk: s.k || 0, wbl: s.l || 0, wbd: s.d || 0, wbt: s.t || 0, wbc: ((J && J.box && J.box.leg) || []).reduce(function (o, x) { if (o.k.indexOf(x.k) < 0) o.k.push(x.k); return o; }, { k: [] }).k.length }; } };
})();
