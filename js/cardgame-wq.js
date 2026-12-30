/* ===== 星辰守護戰：單字冒險（英文作答戰鬥、題庫、熟練度、星辰迷宮） =====
   從 cardgame.js 拆出來的程式，要在 js/cardgame.js 之前載入；由 cardgame.js 把共用工具（K）交進來後才開始執行。
   K.名稱：會變動的共用變數，每次都讀最新的值。改了內容要把 index.html、gm.html 和 cardgame.js 裡的 ?v= 一起加 1。 */
window.CG_WQ = function (K) {
'use strict';
var S = K.S, today = K.today, render = K.render, esc = K.esc, isleGift = K.isleGift, save = K.save, A = K.A, modal = K.modal, fmt = K.fmt, isleRwIcon = K.isleRwIcon, head = K.head, startBattle = K.startBattle, MON_NAMES = K.MON_NAMES, ISLES = K.ISLES,
  ELEMENTS = K.ELEMENTS, skillLv = K.skillLv, $ = K.$, cardDef = K.cardDef, SKILL_NAMES = K.SKILL_NAMES, Sfx = K.Sfx, faceOf = K.faceOf, addItem = K.addItem, itemCnt = K.itemCnt, ITEMS = K.ITEMS, itemFace = K.itemFace, activeTeam = K.activeTeam, go = K.go, ttLock = K.ttLock,
  findInst = K.findInst, teamStats = K.teamStats, ttBonus = K.ttBonus, skillCd = K.skillCd, vocabDesc = K.vocabDesc, avatarOf = K.avatarOf, ttBoost = K.ttBoost, elMult = K.elMult, MATS = K.MATS, tsAdd = K.tsAdd, noteCombo = K.noteCombo, giveGift = K.giveGift, key = K.key;
/*@body*/
/* ======================================================================
   單字冒險 RPG：用英文作答取代轉珠
   第一期 - 題庫：wordbank.js（國小 400＋國中 800，每 20 字一關，共 60 關）
          - 5 波：英選中 → 中選英 → 聽音辨字 → 字母拼字 → BOSS 綜合；答對造成傷害，Combo 提高倍率
          - 熟練度：每個帳號各自記錄（S.words），弱字優先出題，答對後依等級間隔複習
   第二期 - BOSS 多階段：普通戰鬥 → 藤蔓護盾（拼字 3 題）→ 魔法封印（聽力 2 題，技能封印）→ 狂暴模式
          - 屬性輔助技能：首答正確幫全隊充能，點角色頭像發動；稀有度決定強弱，不會替學生作答
          - 魔法寶箱：勝利後英中配對開寶箱
   第三期 - 新題型：魔法射擊、幻影辨識、單字消除、字母修復、完成句子（強力攻擊）、句子魔法（強力攻擊）
          - 魔法防禦：怪物攻擊時跳出快問快答，答對擋下攻擊
          - 星辰迷宮：讀英文句子選對的門走出迷宮（sentences.js 國小 400 句）
   ====================================================================== */
var WQ = (function () {
  var BANK = window.WORDBANK || [], STAGES = window.STAGES || [], BY = {}, SENT = window.SENTENCES || {};
  BANK.forEach(function (w) { w.en = w.en.replace(/\s*\/\s*/g, '/'); BY[w.id] = w; });
  var POSZ = { n: '名', v: '動', adj: '形', adv: '副', pron: '代', prep: '介', conj: '連', art: '冠', aux: '助', int: '嘆' };
  /* 熟練度位元：1 認得中文、2 認得英文、4 聽得懂、8 拼得出。沒有位元的題型（字母修復、句子魔法）只算答對次數 */
  var BIT = { e2z: 1, z2e: 2, listen: 4, spell: 8,
    shoot: 2, phantom: 2, pairs: 1, cloze: 2, defend: 1 };
  var TYPE_NAME = { e2z: '英選中', z2e: '中選英', listen: '聽音辨字', spell: '字母拼字', mix: '綜合挑戰',
    shoot: '魔法射擊', phantom: '幻影辨識', pairs: '單字消除', fix: '字母修復', cloze: '完成句子', order: '句子魔法', defend: '魔法防禦' };
  var RIBBON = { e2z: ['選出正確的中文', '星光魔法彈'], z2e: ['選出正確的單字', '星光魔法彈'], listen: ['聽聽看，選出正確答案', '聆聽魔法'],
    spell: ['拼出正確的單字', '魔法書寫作戰'], fix: ['補上缺少的字母', '魔法書修復'], shoot: ['射中正確的英文', '流星魔法'],
    phantom: ['找出正確的拼字', '幻影破除'], pairs: ['把英文和中文配成一對', '記憶配對'], cloze: ['選出能完成句子的單字', '咒語填空'],
    order: ['組成正確的句子', '咒語對戰'] };
  var TYPE_MULT = { pairs: 1.5, cloze: 1.5, order: 2 };   // 強力攻擊：答對的傷害倍率
  var MIX = ['e2z', 'z2e', 'listen', 'spell', 'shoot', 'phantom', 'fix', 'cloze', 'order', 'cloze', 'order'];
  var DAY = 864e5, GAP = [0, 1, 1, 2, 4, 7];        // 各熟練度答對後，隔幾天再優先複習
  var LV_NAME = ['尚未學習', '初次認識', '基礎記憶', '聽力熟悉', '拼字熟悉', '完全掌握'];
  var FX = ['', '普通魔法', '藍色光芒', '星光粒子', '紫色光環', '魔法陣展開', '金色光芒', '元素光爆', '角色立繪登場', '大型魔法陣', '終極魔法'];
  var STAGE_EL = ['wood', 'water', 'fire', 'light', 'dark'];
  var RAR_NAME = ['N', 'R', 'SR', 'SSR', 'SSR+'];
  var canSpeak = !!window.speechSynthesis;
  var B = null;

  var WQC = { power: [800, 400], atk: [900, 180], comboStep: .2, comboMax: 3 }; // 答題戰鬥數值（GM 管理中心可以覆寫）
  function comboMult(n) { return n >= 10 ? WQC.comboMax : n <= 1 ? 1 : Math.min(WQC.comboMax, Math.round((1 + (n - 1) * WQC.comboStep) * 10) / 10); }
  function zhOf(w) { return w.s.map(function (s) { return s[1]; }).join('；'); }
  function posOf(w) { return w.s.map(function (s) { return s[0].split('/').map(function (p) { return POSZ[p] || p; }).join(''); }).filter(function (p, i, a) { return a.indexOf(p) === i; }).join('／'); }
  function spoken(w) { return w.en.replace(/\(.*?\)/g, '').replace(/\s*\/\s*/g, ' or ').trim(); }
  function labelOf(id) { return BY[id].en; }
  function say(w, slow) {
    if (!canSpeak) return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(typeof w === 'string' ? w : spoken(w));
      u.lang = 'en-US'; u.rate = slow ? .65 : .85;
      if (window.ZVoice) ZVoice.apply(u); else { var v = speechSynthesis.getVoices().filter(function (x) { return /^en[-_]US/i.test(x.lang); })[0]; if (v) u.voice = v; } // 好聽的發音（learning.js）
      speechSynthesis.speak(u);
    } catch (e) { }
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- 單字熟練度 ---------- */
  function rec(id) { return (S.words || {})[id]; }
  function level(id) { return levelOf(rec(id), id); } // 片語、縮寫不考拼字，聽力熟悉後直接算拼字熟悉；不同日期、無提示答對 3 次以上才算完全掌握
  function record(id, type, ok) {
    S.words = S.words || {};
    var isNew = !S.words[id], r = S.words[id] = S.words[id] || { f: 0, ok: 0, bad: 0, d: [], due: 0 }, before = level(id), now = Date.now();
    if (window.ZLearn) try { window.ZLearn.ans(ok, isNew); } catch (e) { } // 我的學習：答題數、正確率、有效學習時間
    var mb = mbGet(r);
    if (ok) {
      // 錯題本：到了複習時間再答對就前進一格（剛答錯的字要隔 10 分鐘以上才算訂正，同一場戰鬥裡馬上再答對不算）
      if (mb && !mb.done && mb.due <= now && (mb.s > 0 || now - (r.w || 0) > 6e5)) mbStep(r, now);
      r.f |= BIT[type]; r.ok++;
      var t = today(); if (r.d.indexOf(t) < 0) { r.d.push(t); if (r.d.length > 5) r.d.shift(); }
      r.due = now + GAP[level(id)] * DAY;
    } else {
      r.bad++; r.w = now; r.due = now;
      r.mb = { s: 0, due: now, add: mb && !mb.done ? mb.add : now, n: (mb && !mb.done ? mb.n || 0 : 0) + 1 }; // 答錯：放進錯題本（已在本子裡就重新開始排程）
    }
    return level(id) - before;
  }
  /* ---------- 智慧錯題本：答錯 → 訂正 → 第 1、3、7、14、30 天複習 → 已克服 ----------
   * r.mb = { s: 0 待訂正／1～5 等第幾次複習, base: 訂正時間, due: 下次複習時間, add: 加入時間, n: 答錯次數, done: 克服時間 } */
  var MB_DAYS = [1, 3, 7, 14, 30];
  function mbGet(r) { // 舊存檔：只有 r.w（答錯時間）和 r.fx（訂正時間）
    if (!r) return null;
    if (!r.mb && r.w) r.mb = r.fx >= r.w ? { s: 1, base: r.fx, due: r.fx + DAY, add: r.w, n: r.bad || 1 } : { s: 0, due: r.w, add: r.w, n: r.bad || 1 };
    return r.mb || null;
  }
  function mbStep(r, now) {
    var mb = mbGet(r); if (!mb || mb.done) return false;
    if (mb.s === 0) { mb.s = 1; mb.base = now; r.fx = now; }
    else mb.s++;
    if (mb.s > MB_DAYS.length) { mb.done = now; mb.due = 0; }
    else mb.due = Math.max(mb.base + MB_DAYS[mb.s - 1] * DAY, now + DAY / 2); // 晚複習的話，下一次至少隔半天
    if (window.DailyTasks) window.DailyTasks.record('wrong', 1); // 今日計畫「錯題訂正」
    return true;
  }
  function mbAdd(id) { // 翻卡時按「還不熟」：自己放進錯題本（不算答錯）
    S.words = S.words || {};
    var r = S.words[id] = S.words[id] || { f: 0, ok: 0, bad: 0, d: [], due: 0 }, mb = mbGet(r), now = Date.now();
    if (mb && !mb.done) return false;
    r.mb = { s: 0, due: now, add: now, n: 0, self: 1 }; r.w = r.w || now; return true;
  }
  function weight(id) { // 越小越先出：等級低、最近答錯、已到複習時間
    var r = rec(id), now = Date.now();
    return level(id) * 10 + (r && r.w && now - r.w < 3 * DAY ? -6 : 0) + (r && r.due > now ? 4 : 0) + Math.random();
  }
  function byPriority(ids) { var k = {}; ids.forEach(function (id) { k[id] = weight(id); }); return ids.slice().sort(function (a, b) { return k[a] - k[b]; }); }

  /* ---------- 關卡進度 ---------- */
  function prog() { S.prog.wq = S.prog.wq || { stars: [] }; return S.prog.wq; }
  function stars(n) { return prog().stars[n - 1] || 0; }
  function unlocked(n) { return n === 1 || n === 21 || stars(n - 1) > 0; } // 國小第 1 關、國中第 21 關一開始就能玩
  function stageEl(n) { return STAGE_EL[Math.floor((n - 1) / 4) % 5]; }
  function reviewPool() { // 其他冒險（星域、試煉塔、素材場）也用英文作答：從已通關的字挑最需要複習的 20 個
    var ids = [];
    STAGES.forEach(function (s) { if (stars(s.stage)) ids = ids.concat(s.words); });
    if (ids.length < 20) { var next = STAGES.find(function (s) { return !stars(s.stage) && unlocked(s.stage); }); if (next) ids = ids.concat(next.words); }
    return byPriority(ids).slice(0, 20);
  }

  /* ---------- 關卡地圖：每 10 關一章，沿著小路前進 ---------- */
  var CHAPTERS = [ // pads：地圖上石台的位置（%），沒有 pads 的章節沿著 PATH_W 畫小路
    { name: '星光村莊', from: 1, to: 10, band: '國小', ic: 'sprout', bg: 'map-village', fight: 'bt-meadow', pads: [[21, 84], [46, 85], [59, 75], [75, 64], [62, 45], [40, 57], [22, 59], [25, 29], [44, 19], [75, 35]] },
    { name: '花語森林', from: 11, to: 20, band: '國小', ic: 'book', bg: 'map-flower', fight: 'bt-forest', pads: [[35, 90], [45, 82], [41, 60], [67, 61], [81, 58], [86, 46], [71, 33], [66, 21], [52, 26], [35, 32]] },
    { name: '熱帶群島', from: 21, to: 30, band: '國中', ic: 'coin', bg: 'map-island', fight: 'bt-island', pads: [[30, 26], [37, 34], [27, 50], [42, 64], [37, 81], [56, 74], [66, 64], [82, 54], [77, 41], [83, 23]] },
    { name: '黃金沙漠', from: 31, to: 40, band: '國中', ic: 'gem', bg: 'map-desert', fight: 'bt-desert', pads: [[20, 33], [11, 46], [25, 53], [36, 62], [23, 78], [40, 81], [56, 73], [59, 57], [71, 42], [84, 26]] },
    { name: '冰晶雪原', from: 41, to: 50, band: '國中', ic: 'crystal', bg: 'map-snow', fight: 'bt-snow', pads: [[40, 90], [16, 84], [25, 70], [38, 66], [50, 57], [36, 49], [27, 38], [43, 33], [55, 23], [74, 25]] },
    { name: '星辰城堡', from: 51, to: 60, band: '國中', ic: 'key', bg: 'map-castle', fight: 'bt-castle', pads: [[31.7, 78.5], [53.6, 78.5], [77, 71.5], [73.9, 53.8], [54.5, 58], [36.4, 60.7], [21.7, 52.1], [35.7, 39.2], [54.4, 31.6], [81.8, 30]] }];
  var WORLD = [[20, 66], [40, 63], [53, 82], [79, 66], [45, 24], [15, 36]]; // 世界地圖（羊皮紙）上各章節的位置（%）
  var PATH_W = [[13, 84], [29, 90], [46, 86], [60, 77], [75, 73], [88, 62], [82, 47], [64, 47], [47, 52], [32, 45], [21, 33], [37, 30], [57, 34], [77, 31]];
  var PATH_T = [[34, 86], [70, 82], [76, 70], [44, 66], [20, 58], [40, 50], [72, 47], [82, 37], [56, 32], [26, 30]];
  var mapCh = -1, world = false;
  function chStages(c) {
    return STAGES.slice(c.from - 1, c.to).map(function (s) { return { n: s.stage, s: s, open: unlocked(s.stage), st: stars(s.stage), el: stageEl(s.stage), call: 'CG.wqStage(' + s.stage + ')' }; });
  }
  function along(pts, n) { // 在折線上平均取 n 個點
    var seg = [], total = 0, out = [];
    for (var i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); total += l; }
    for (var k = 0; k < n; k++) {
      var d = n === 1 ? 0 : total * k / (n - 1), j = 0;
      while (j < seg.length - 1 && d > seg[j]) { d -= seg[j]; j++; }
      var t = seg[j] ? Math.min(1, d / seg[j]) : 0;
      out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t]);
    }
    return out;
  }
  function curve(p) { // 經過每個點的平滑曲線（SVG path）
    var d = 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1);
    for (var i = 0; i < p.length - 1; i++) {
      var a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      d += ' C' + (b[0] + (c[0] - a[0]) / 6).toFixed(1) + ' ' + (b[1] + (c[1] - a[1]) / 6).toFixed(1) + ' ' + (c[0] - (e[0] - b[0]) / 6).toFixed(1) + ' ' + (c[1] - (e[1] - b[1]) / 6).toFixed(1) + ' ' + c[0].toFixed(1) + ' ' + c[1].toFixed(1);
    }
    return d;
  }
  function chOpen(i) { var c = CHAPTERS[i]; return unlocked(c.from); }
  function chLock(i) { var c = CHAPTERS[i]; return '🔒 通過第 ' + (c.from - 1) + ' 關解鎖'; } // 灰色章節：告訴玩家要先過哪一關
  function chStars(i) { return chStages(CHAPTERS[i]).reduce(function (a, x) { return a + x.st; }, 0); }
  function chapter(i) { if (CHAPTERS[i] && chOpen(i)) { mapCh = i; world = false; render(); } }
  function worldMap() { world = true; render(); }
  function worldScene() { // 世界地圖：七個章節在羊皮紙地圖上，點地點進入章節
    var cur = CHAPTERS.findIndex(function (h, i) { return chStages(h).some(function (x) { return x.open && !x.st; }); }); if (cur < 0) cur = CHAPTERS.length - 1;
    var marks = CHAPTERS.map(function (h, i) {
      var open = chOpen(i), m = chStages(h).length * 3, p = WORLD[i], txt = open ? '★ ' + chStars(i) + ' / ' + m : chLock(i);
      return '<button class="wq-wnode' + (open ? '' : ' locked') + (i === cur ? ' cur' : '') + '" style="--x:' + p[0] + '%;--y:' + p[1] + '%" ' + (open ? 'onclick="CG.wqCh(' + i + ')"' : 'disabled') +
        ' aria-label="' + esc(h.name + '，' + h.band + '，' + txt) + '"><span class="md"><img src="assets/wq/' + h.ic + '.png" alt=""></span><b>' + h.name + '</b><small>' + txt + '</small></button>';
    }).join('');
    return '<div class="wq-scene world" style="background-image:url(assets/wq/world-map.jpg)">' +
      '<svg class="wq-road w wd" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="' + curve(WORLD) + '"/></svg>' +
      '<div class="wq-title"><span>世界地圖</span><small>點地點進入章節</small></div>' + marks +
      '<img class="wq-hero" src="assets/wq/hero.png" alt="" style="--x:' + WORLD[cur][0] + '%;--y:' + WORLD[cur][1] + '%;--tx:' + WORLD[cur][0] + '%;--ty:' + WORLD[cur][1] + '%"></div>';
  }
  /* ---------- 星數里程碑寶箱：每一章 5／10／15／20／25／30 星各領一次（紀錄在 prog().box[章節]） ---------- */
  var BOX = [[5, 'coin', 1000], [10, 'exp_m', 2], [15, 'ticket', 1], [20, 'enh', 3], [25, 'shard', 5], [30, 'gem', 30]];
  var BOX_HUE = [200, 0, -40, 235, 35, 300]; // 寶箱顏色（同一張寶箱圖換色）
  var RW_NAME = { coin: '金幣', exp_m: '經驗書（中）', ticket: '星願券', enh: '強化素材', shard: '星辰碎片', gem: '星鑽' };
  function boxGot(ci) { var b = prog().box = prog().box || {}; return b[ci] = b[ci] || []; }
  function openBox(ci, k) {
    var m = BOX[k]; if (!CHAPTERS[ci] || !m || !chOpen(ci)) return;
    var got = boxGot(ci); if (got.indexOf(m[0]) >= 0 || chStars(ci) < m[0]) return;
    got.push(m[0]); var txt = isleGift(m[1], m[2]); save();
    A.toast('🎁 ' + CHAPTERS[ci].name + ' ' + m[0] + ' 星寶箱：' + txt); render();
  }
  var sel = 0, scrolledAt = null; // 右側面板正在看的關卡；上次自動捲動的章節
  function select(n) { if (!unlocked(n)) return; if (sel === n) return study(n); sel = n; render(); }
  function helpBox() {
    var counts = [0, 0, 0, 0, 0, 0];
    BANK.forEach(function (w) { if (!w.off) counts[level(w.id)]++; });
    modal('<div class="wq2-helpbox"><h3>玩法說明與單字熟練度</h3><ul class="wq-intro wq-tips">' +
      '<li><b>流程</b>每關 20 個單字：先看單字卡，再連打 5 波怪物（英選中 → 中選英 → 聽音辨字 → 字母拼字 → BOSS）</li>' +
      '<li><b>充能</b>首答正確幫隊伍充能，充滿後點角色頭像發動屬性技能</li>' +
      '<li><b>BOSS</b>會張開護盾、封印技能、進入狂暴，用拼字和聽力破解</li>' +
      '<li><b>星星</b>★ 通關　★ 首答正確率 ≥ 80%　★ 最大 Combo ≥ 10</li>' +
      '<li><b>寶箱</b>每一章累積 5、10、15、20、25、30 顆星，可以在地圖下方各領一次寶箱</li></ul>' +
      '<p class="wq-lv-cap"><b>單字熟練度</b>答對新題型逐級提升（選擇 → 聽音 → 拼字），分不同天累計答對 3 次＝完全掌握</p>' +
      '<div class="wq-lv">' + counts.map(function (k, i) { return '<span class="lv' + i + '">Lv.' + i + ' ' + LV_NAME[i] + ' <b>' + k + '</b></span>'; }).join('') + '</div>' +
      '<button class="wq2-hclose" onclick="this.closest(\'.cg-modal\').remove()">知道了</button></div>');
  }
  function page() {
    if (mapCh < 0) { mapCh = 0; for (var ci = 0; ci < CHAPTERS.length; ci++) if (chStages(CHAPTERS[ci]).some(function (x) { return x.open && !x.st; })) { mapCh = ci; break; } }
    var c = CHAPTERS[mapCh], list = chStages(c), n = list.length;
    var pw = c.pads && c.pads.length >= n ? c.pads.slice(0, n) : along(PATH_W, n), cur = list.findIndex(function (x) { return x.open && !x.st; });
    var heroAt = cur < 0 ? n - 1 : cur, got = chStars(mapCh), cleared = list.filter(function (x) { return x.st > 0; }).length;
    var si = list.findIndex(function (x) { return x.n === sel && x.open; }); if (si < 0) { si = heroAt; sel = list[si].n; }
    function pos(i) { return '--x:' + pw[i][0].toFixed(1) + '%;--y:' + pw[i][1].toFixed(1) + '%;--tx:' + pw[i][0].toFixed(1) + '%;--ty:' + pw[i][1].toFixed(1) + '%'; }
    function starRow(k, cls) { return [0, 1, 2].map(function (j) { return '<img class="' + (j < k ? '' : 'off') + '" src="assets/wq/star.png" alt="">'; }).join(''); }
    var nodes = list.map(function (x, i) {
      var known = x.s.words.filter(function (id) { return level(id) >= 4; }).length, boss = i === n - 1;
      var label = '第 ' + x.n + ' 關，' + x.s.terms + (x.open ? '，' + x.st + ' 顆星，熟練 ' + known + ' / ' + x.s.words.length : '，尚未解鎖');
      return '<button class="wq-node el-' + x.el + (x.st ? ' done' : '') + (x.open ? '' : ' locked') + (i === cur ? ' cur' : '') + (i === si ? ' sel' : '') + (boss ? ' boss' : '') + '" style="' + pos(i) + '" ' +
        (x.open ? 'onclick="CG.wqSel(' + x.n + ')"' : 'disabled') + ' aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
        (boss ? '<img class="kg" src="assets/wq/king-slime.webp" alt="">' : '') +
        '<span class="md"><b>' + x.n + '</b>' + (x.open ? '' : '<i class="lk2" aria-hidden="true"></i>') + '</span>' +
        (x.st ? '<span class="ns">' + starRow(x.st) + '</span>' : '') + '</button>';
    }).join('');
    var prev = mapCh > 0 ? mapCh - 1 : -1, next = mapCh + 1 < CHAPTERS.length && chOpen(mapCh + 1) ? mapCh + 1 : -1;
    var tabs = CHAPTERS.map(function (h, i) {
      var open = chOpen(i), m = chStages(h).length * 3;
      return '<button class="wq-ch' + (i === mapCh ? ' on' : '') + (open ? '' : ' locked') + '" ' + (open ? 'onclick="CG.wqCh(' + i + ')"' : 'disabled') + '>' +
        '<img src="assets/wq/' + h.ic + '.png" alt=""><b>' + h.name + '</b><small>' + h.band + '　' + h.from + '–' + h.to + ' 關</small>' +
        (open ? '<em>★ ' + chStars(i) + ' / ' + m + '</em>' : '<em class="lk">' + chLock(i) + '</em>') + '</button>';
    }).join('');
    setTimeout(function () { fitWq(); // 手機上地圖可以左右捲動：先捲到選取的關卡
      var sc = document.querySelector('.wq-scroll'), cn = sc && sc.querySelector('.wq-node.sel, .wq-wnode.cur');
      var at = mapCh + (world ? 'w' : ''); if (at === scrolledAt) return; scrolledAt = at; // 只有換章節時才自動捲動，點寶箱不會跳
      if (sc && cn && sc.scrollWidth > sc.clientWidth) sc.scrollLeft = cn.offsetLeft - sc.clientWidth / 2;
    }, 0);
    var scene = world ? worldScene() :
      '<div class="wq-scene pads' + (c.dark ? ' dark' : '') + '" style="background-image:url(assets/wq/' + c.bg + '.jpg)">' +
        '<div class="wq2-top"><div class="wq2-title"><button class="wq2-arw" ' + (prev >= 0 ? 'onclick="CG.wqCh(' + prev + ')"' : 'disabled') + ' aria-label="上一章">«</button>' +
        '<span>' + esc(c.name) + '</span><button class="wq2-arw" ' + (next >= 0 ? 'onclick="CG.wqCh(' + next + ')"' : 'disabled') + ' aria-label="下一章">»</button></div>' +
        '<div class="wq2-stat"><span><img src="assets/wq/star.png" alt="">' + got + ' / ' + n * 3 + '</span><span><i class="flag"></i>' + cleared + ' / ' + n + ' 關完成</span></div>' +
        '<button class="wq2-world" onclick="CG.wqWorld()">🗺 世界地圖</button></div>' +
        (next >= 0 ? '<button class="wq-portal" onclick="CG.wqCh(' + next + ')" aria-label="下一章：' + CHAPTERS[next].name + '"><img src="assets/wq/portal.png" alt=""><span>下一章 ›</span></button>' : '') +
        nodes + '<img class="wq-hero wq2-hero ' + heroSide(pw, heroAt) + '" src="assets/wq/hero-mage.webp" alt="" style="' + pos(heroAt) + '"></div>'; // 小魔法師站在「上一關」的另一側，不遮住關卡
    // 右側：選取關卡的資訊（關卡資料沿用原本的 STAGES，不另外編名字）
    var x = list[si], known = x.s.words.filter(function (id) { return level(id) >= 4; }).length, diff = Math.min(5, 1 + Math.floor((x.n - 1) / 12)), boss = si === n - 1;
    var rw = [['coin', '金幣 ×' + fmt(x.n * 30) + ' 起']];
    if (!x.st) rw.push(['exp_m', '首通 經驗書（中）']); else if (x.st < 3) rw.push(['enh', '首次三星 強化素材 ×2']); else rw.push(['crystal', '星光水晶 ×2']);
    var side = world ? '<div class="wq2-sttl"><b>世界地圖</b><small>選擇章節</small></div><div class="wq2-chlist">' + tabs + '</div>' :
      '<div class="wq2-sttl"><b>第 ' + x.n + ' 關</b><small>' + esc(c.name) + '・' + c.band + (boss ? '・魔王關' : '') + '</small></div>' +
      '<div class="wq2-card"><h4><i class="bk"></i>單字挑戰</h4><ul class="wq2-rows">' +
        '<li><i>📖</i><span>學習範圍</span><b>' + esc(x.s.terms) + '・' + x.s.words.length + ' 字</b></li>' +
        '<li><i>✏️</i><span>單字熟練</span><b>' + known + ' / ' + x.s.words.length + '</b></li>' +
        '<li><i>📶</i><span>難度</span><b class="wq2-diff">' + [1, 2, 3, 4, 5].map(function (k) { return '<img class="' + (k <= diff ? '' : 'off') + '" src="assets/wq/star.png" alt="">'; }).join('') + '</b></li></ul>' +
        '<p class="wq2-words">' + x.s.words.slice(0, 4).map(function (id) { return '<span>' + esc(BY[id] ? BY[id].en : id) + '</span>'; }).join('') + '<span class="more">…</span></p></div>' +
      '<div class="wq2-card"><h4>★ 三星目標</h4><ul class="wq2-goal">' + ['完成關卡', '首答正確率 ≥ 80%', '最大連擊 ≥ 10'].map(function (g, k) { return '<li class="' + (k < x.st ? 'on' : '') + '"><img src="assets/wq/star.png" alt="">' + g + '</li>'; }).join('') + '</ul></div>' +
      '<div class="wq2-card"><h4>🎁 通關獎勵</h4><div class="wq2-rw">' + rw.map(function (r) { return '<span><img src="' + isleRwIcon(r[0]) + '" alt="">' + r[1] + '</span>'; }).join('') + '</div></div>' +
      '<button class="wq2-start" onclick="CG.wqStage(' + x.n + ')"><span>✦</span>開始冒險<b>›</b></button>' +
      '<button class="wq2-help" onclick="CG.wqHelp()">ⓘ 玩法說明與單字熟練度</button>';
    var gotBox = boxGot(mapCh), maxS = n * 3;
    var boxes = '<div class="wq2-boxes"><div class="wq2-bxlb"><img src="assets/wq/star.png" alt=""><b>星星里程獎勵</b><small>' + esc(c.name) + '　' + got + ' / ' + maxS + '</small></div>' +
      '<div class="wq2-track"><i style="width:' + Math.min(100, got / maxS * 100).toFixed(1) + '%"></i>' + BOX.map(function (m, k) {
        var done = gotBox.indexOf(m[0]) >= 0, ready = !done && got >= m[0], st = done ? 'done' : ready ? 'ready' : 'locked';
        var txt = RW_NAME[m[1]] + ' ×' + fmt(m[2]);
        return '<button class="wq2-bx ' + st + '" style="--p:' + (m[0] / maxS * 100).toFixed(1) + '%;--h:' + BOX_HUE[k] + 'deg" ' + (ready ? 'onclick="CG.wqBox(' + mapCh + ',' + k + ')"' : 'disabled') +
          ' aria-label="' + m[0] + ' 星寶箱：' + txt + (done ? '（已領取）' : ready ? '（可以領取）' : '（還差 ' + (m[0] - got) + ' 顆星）') + '" title="' + txt + '">' +
          '<img class="ch" src="assets/wq/star-chest.webp" alt="">' + (done ? '<em class="ok">✓</em>' : ready ? '<em class="new">領取</em>' : '<em class="lk2"></em>') +
          '<span><img src="assets/wq/star.png" alt="">' + m[0] + '</span><small>' + txt + '</small></button>';
      }).join('') + '</div></div>';
    return head('單字冒險', 'close') + '<div class="cg-body wq2-body"><section class="wq-map wq2' + (world ? ' is-world' : '') + '"><div class="wq2-stage">' +
      '<div class="wq2-left"><div class="wq-scroll">' + scene + '</div>' + (world ? '' : boxes) + '</div>' +
      '<aside class="wq2-side" aria-label="關卡資訊">' + side + '</aside></div></section></div>';
  }
  function heroSide(pw, at) { // 小魔法師站在離其他關卡最遠的一側（左、右、左下、右下、左上、右上），不遮住關卡數字
    var c = pw[at], best = 'l', far = -1;
    [['l', -9, -4], ['r', 9, -4], ['bl', -8, 7], ['br', 8, 7], ['tl', -9, -12], ['tr', 9, -12]].forEach(function (o) {
      var hx = c[0] + o[1], hy = c[1] + o[2], d = hx < 4 || hx > 96 || hy < 8 || hy > 92 ? -1 : 1e9;
      pw.forEach(function (p, i) { if (i !== at && d >= 0) d = Math.min(d, Math.hypot(p[0] - hx, (p[1] - hy) * .5625)); });
      if (d > far + 1.5) { far = d; best = o[0]; }
    });
    return best;
  }
  function fitWq() { // 以 1920×1000 為設計基準，畫面夠寬就整個等比縮放，不用上下捲動；手機改成上下排列
    var r = document.querySelector('.wq2'), body = r && r.closest('.cg-body'); if (!r) return;
    var w = body.clientWidth, h = window.innerHeight - body.getBoundingClientRect().top;
    var fit = w >= 900 && w / Math.max(1, h) > 1.2;
    r.classList.toggle('fit', fit);
    if (fit) { var k = Math.min(w / 1920, h / 1000); r.style.setProperty('--k', k); r.style.height = Math.floor(1000 * k) + 'px'; }
    else { r.style.removeProperty('--k'); r.style.height = ''; }
  }
  window.addEventListener('resize', function () { if (document.querySelector('.wq2')) fitWq(); });

  /* ---------- 學習單字卡 ---------- */
  function sheet(title, sub, ids, go, extra, recommended) {
    if (B) return;
    var ov = document.createElement('div');
    ov.className = 'wq-study'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', title);
    ov.innerHTML = '<div class="wq-sheet"><header><b>' + esc(title) + '</b><small>' + esc(sub) + '・點卡片聽發音</small></header><div class="wq-cards">' +
      ids.map(function (id, i) {
        var w = BY[id], lv = level(id);
        return '<button class="wq-card" data-id="' + id + '"><em>' + (i + 1) + '</em>' +
          '<b>' + esc(w.en) + '</b><small>' + esc(posOf(w)) + '　' + esc(zhOf(w)) + '</small>' +
          '<i class="lv' + lv + '">Lv.' + lv + '</i></button>';
      }).join('') + '</div><footer><button class="wq-back">返回</button>' + (extra ? '<button class="wq-extra">' + esc(extra.label) + '</button>' : '') + '<button class="wq-go">開始戰鬥 ⚔</button></footer></div>';
    ov.addEventListener('click', function (e) {
      var c = e.target.closest('.wq-card');
      if (c) { say(BY[c.dataset.id]); c.classList.add('heard'); return; }
      if (e.target.closest('.wq-back')) ov.remove();
      if (e.target.closest('.wq-extra')) { ov.remove(); extra.fn(); }
      if (e.target.closest('.wq-go')) { ov.remove(); go(); }
    });
    document.body.appendChild(ov);
    if (recommended) { var note = document.createElement('p'); note.className = 'level-recommendation' + (plData().lv < recommended ? ' low' : ''); note.textContent = '建議等級 Lv.' + recommended; ov.querySelector('header').appendChild(note); }
    ov.querySelector('.wq-go').focus();
  }
  function study(n) {
    if (!unlocked(n) || !STAGES[n - 1]) return;
    var s = STAGES[n - 1];
    var mz = mazeReady(n);
    sheet('第 ' + n + ' 關　單字卡', s.terms, s.words, function () {
      startBattle({ name: '單字冒險 第 ' + n + ' 關', el: stageEl(n), lv: n, wq: n, words: s.words.slice() });
    }, mz ? { label: '✦ 星辰迷宮', fn: function () { maze(n); } } : null, n);
  }
  /* ---------- 戰鬥 ---------- */
  /* BOSS 階段：fight＝普通戰鬥（打到剩 until 比例的血）、shield＝藤蔓護盾、seal＝魔法封印、rage＝狂暴模式 */
  function bossPhases() {
    return [{ k: 'fight', until: .5 }, { k: 'shield', type: 'spell', n: 3 }, { k: 'seal', type: 'listen', n: 2 }, { k: 'rage', until: 0 }];
  }
  var PHASE_TXT = {
    fight: ['第一階段', '普通戰鬥', '正確回答單字題'],
    shield: ['第二階段', '藤蔓護盾', '完成 3 題拼字，打破護盾'],
    seal: ['第三階段', '魔法封印', '技能被封印了！完成 2 題聽力解除'],
    rage: ['第四階段', '狂暴模式', 'BOSS 攻擊變快變強，一口氣打倒它']
  };
  var WORD_WAVES = [
    [['e2z', 'shoot'], [['水滴史萊姆', 'mon-slime', 0], ['水滴史萊姆', 'mon-slime', 0]], 5],
    [['z2e', 'phantom'], [['蘑菇怪', 'mon-mush', 0], ['毒蘑菇怪', 'mon-mush-poison', 1]], 5],
    [['listen', 'pairs'], [['森林蜜蜂', 'mon-bee', 0], ['森林蜜蜂', 'mon-bee', 0], ['蜂后', 'mon-bee', 1]], 5],
    [['spell', 'fix'], [['暗影森林狼', 'mon-wolf', 1], ['暗影狼王', 'mon-wolfking', 2]], 5],
    ['mix', [['森林守護者', 'boss-wq-elf', 3]], 8, 'word']
  ];
  // 各章節專屬敵人（花語森林沿用 WORD_WAVES 的森林怪）
  // 每章：[小怪, 圖], [怪, 強化名, 圖], [群怪, 首領名, 圖], [精英, 精英首領, 圖], [頭目, 圖]
  var CH_FOES = {
    0: [['南瓜史萊姆', 'mon-vil-pumpkin'], ['稻草人', '大稻草人', 'mon-vil-scarecrow'], ['淘氣烏鴉', '烏鴉首領', 'mon-vil-crow'], ['地精小偷', '地精大盜', 'mon-vil-goblin'], ['風車魔像', 'boss-vil-golem']],
    2: [['椰子蟹', 'mon-isl-crab'], ['泡泡河豚', '大河豚', 'mon-isl-puffer'], ['熱帶鸚鵡', '鸚鵡首領', 'mon-isl-parrot'], ['海盜鯊', '海盜鯊船長', 'mon-isl-shark'], ['巨浪海龜王', 'boss-isl-turtle']],
    3: [['沙丘史萊姆', 'mon-des-slime'], ['仙人掌怪', '尖刺仙人掌', 'mon-des-cactus'], ['沙漠蠍', '蠍子首領', 'mon-des-scorp'], ['木乃伊貓', '木乃伊貓王', 'mon-des-mummy'], ['獅身人面獸', 'boss-des-sphinx']],
    4: [['雪球史萊姆', 'mon-snow-slime'], ['冰晶企鵝', '企鵝隊長', 'mon-snow-penguin'], ['冰霜狐', '狐群首領', 'mon-snow-fox'], ['雪人騎士', '雪人隊長', 'mon-snow-knight'], ['冰霜猛瑪王', 'boss-snow-mammoth']],
    5: [['飛行魔法書', 'mon-cas-book'], ['小石像鬼', '石像鬼首領', 'mon-cas-gargoyle'], ['寶箱怪', '黃金寶箱怪', 'mon-cas-mimic'], ['星光盔甲', '盔甲騎士長', 'mon-cas-knight'], ['暗星魔導女王', 'boss-cas-queen']]
  };
  function wordWaves(n) { // GM 管理中心可以改每一波的題型和題數
    var L = wordWaves0(n);
    return L.map(function (w, i) { w = w.slice(); if (QZ.waves && i < 4) w[0] = QZ.waves[i].length === 1 ? QZ.waves[i][0] : QZ.waves[i].slice(); if (QZ.counts) w[2] = QZ.counts[i]; return w; });
  }
  function wordWaves0(n) {
    var f = CH_FOES[Math.min(5, Math.floor((n - 1) / 10))];
    if (!f) return WORD_WAVES;
    return [
      [['e2z', 'shoot'], [[f[0][0], f[0][1], 0], [f[0][0], f[0][1], 0]], 5],
      [['z2e', 'phantom'], [[f[1][0], f[1][2], 0], [f[1][1], f[1][2], 1]], 5],
      [['listen', 'pairs'], [[f[2][0], f[2][2], 0], [f[2][0], f[2][2], 0], [f[2][1], f[2][2], 1]], 5],
      [['spell', 'fix'], [[f[3][0], f[3][2], 1], [f[3][1], f[3][2], 2]], 5],
      ['mix', [[f[4][0], f[4][1], 3]], 8, 'word']
    ];
  }
  var MON_ART = { fire: 'mon-fire', water: 'mon-water', wood: 'mon-wood', light: 'mon-light', dark: 'mon-dark' }; // 焰爪魔狼、怒潮鯊、荊棘野豬、聖骸靈、噬影蝠
  function otherWaves(opt) { // 星域、試煉塔、素材場：3 波（星座 BOSS 也有多階段）
    var m = MON_NAMES[opt.el], art = MON_ART[opt.el];
    return [[['e2z', 'shoot'], [[m, art, 0], [m, art, 0]], 4], [['listen', 'phantom'], [[m, art, 0], [m, art, 1]], 4],
      ['mix', [[opt.boss ? (opt.isle ? ISLES.find(function (x) { return x[0] === opt.isle; })[1] + '守護者' : opt.tower ? '試煉塔守護者・' + ELEMENTS[opt.el].name : '星座守護者・' + m) : m + '首領', opt.boss ? (opt.isle ? 'boss-zod-' + opt.isle : opt.tower ? 'boss-tower-' + opt.el : 'boss-star-dragon') : art, opt.boss ? 4 : 3]], opt.boss ? 8 : 6, opt.boss ? 'word' : 0]];
  }
  var RANK_W = [1, 1.5, 2.5, 5, 7], RANK_CD = [12000, 11000, 10000, 9000, 8000], RANK_HIT = [.05, .06, .08, .1, .12];
  function unitPower(lv) { return WQC.power[0] + lv * WQC.power[1]; } // 每次答對約造成的傷害（依隊伍攻擊力 ±）

  /* ---------- 屬性輔助技能 ---------- */
  var SK_SFX = { fire: 'hit', water: 'card-hover', wood: 'summon-complete', light: 'star-appear', dark: 'magic-circle' };
  function skillTier(inst) { return Math.min(4, inst.stage || 0); }
  /* 單字冒險技能數值：r = 進化階段（0～4），k = 技能等級 − 1（0～4，每昇華一階 +1）
     技能等級加成：火 傷害 +0.1／級；水 凍結 +1 秒／級；木 回復 +2%／級、Lv.4 起也擋下攻擊；光 Lv.5 多守護 1 次；暗 Lv.4 起多排除 1 個錯誤選項 */
  function wqK(inst) { return Math.max(0, skillLv(inst) - 1); }
  function wqSk(r, k) {
    return { fire: Math.round((1.5 + .25 * r + .1 * k) * 100) / 100, freeze: 6 + 2 * r + k, heal: 20 + 5 * r + 2 * k, block: r >= 2 || k >= 3,
      guard: (r >= 3 ? 2 : 1) + (k >= 4 ? 1 : 0), drop: (r >= 2 ? 2 : 1) + (k >= 3 ? 1 : 0) };
  }
  function skillDesc(el, r, k) {
    var p = wqSk(r, k || 0);
    return {
      fire: '下一次答對變成全體攻擊，傷害 ×' + p.fire,
      water: '凍結所有敵人的攻擊倒數 ' + p.freeze + ' 秒',
      wood: '回復 ' + p.heal + '% 生命' + (p.block ? '，並擋下下一次敵人攻擊' : ''),
      light: '接下來答錯 ' + p.guard + ' 次時，Combo 不歸零、怪物也不會提早攻擊',
      dark: '本題排除 ' + p.drop + ' 個錯誤選項（拼字題移除多餘字母）。這題答對不計熟練度'
    }[el] + (k ? '（技能 Lv.' + (k + 1) + ' 加成）' : '');
  }
  function skillReady(i) { return B.ch[i] >= B.cd[i]; }
  function paintSkills() {
    B.members.forEach(function (c, i) {
      var f = $q('.wqb-face[data-m="' + i + '"]'); if (!f) return;
      var ready = skillReady(i);
      f.style.setProperty('--p', Math.min(100, B.ch[i] / B.cd[i] * 100) + '%');
      f.classList.toggle('ready', ready && !B.sealed);
      f.classList.toggle('sealed', !!B.sealed);
    });
    var n = B.sealed ? 0 : B.members.filter(function (c, i) { return skillReady(i); }).length, sn = $('wqSkN'), sb = $q('.wqb-skillbtn');
    if (sn) { sn.textContent = n; sn.hidden = !n; } if (sb) sb.classList.toggle('ready', n > 0);
  }
  function useSkill(i) {
    var c = B.members[i], d = cardDef(c.cid), r = skillTier(c), sp = wqSk(r, wqK(c)), q = B.q, msg = SKILL_NAMES[d.el];
    if (B.sealed) return castNote('技能被封印了！先完成聽力題');
    if (!skillReady(i)) return castNote(d.zh + '：還需要首答正確 ' + (B.cd[i] - B.ch[i]) + ' 題');
    if (d.el === 'dark') {
      if (!q || B.lock || q.aided) return castNote('出題時才能使用' + msg);
      if (q.type === 'pairs' || q.type === 'order') { hintNext(); }
      else if (q.spell) {
        var left = q.gaps.slice(q.gi).map(function (k) { return q.ans.charAt(k); }).join('').toLowerCase();
        $q('.wqb-tiles').querySelectorAll('.wqb-tile:not(.used)').forEach(function (t) { if (left.indexOf(t.dataset.c) < 0) { t.disabled = true; t.classList.add('gone'); } });
        hintTile();
      } else {
        var wrong = shuffle(Array.prototype.filter.call($q('.wqb-opts').children, function (b) { return b.dataset.ok !== '1' && !b.disabled; }));
        wrong.slice(0, sp.drop).forEach(function (b) { b.disabled = true; b.classList.add('gone'); });
      }
      q.aided = true;
    } else if (d.el === 'fire') B.fire = Math.max(B.fire || 0, sp.fire);
    else if (d.el === 'water') { B.freeze = Math.max(B.freeze || 0, sp.freeze * 1000); paintClocks(); }
    else if (d.el === 'wood') {
      var heal = Math.round(B.hpM * sp.heal / 100); B.hp = Math.min(B.hpM, B.hp + heal); paintHp(); pop($q('.wqb-hp'), '+' + fmt(heal), 'heal');
      if (sp.block) B.block = Math.max(B.block || 0, 1);
    } else if (d.el === 'light') B.guard = (B.guard || 0) + sp.guard;
    B.ch[i] = 0; B.casts++;
    paintSkills(); paintBuffs();
    Sfx.play(SK_SFX[d.el] || 'magic-circle');
    var cast = $('wqCast');
    cast.className = 'wqb-cast el-' + d.el;
    cast.innerHTML = '<img class="mc" src="assets/summon/reveal/reveal_magic_circle.png" alt=""><img class="who" src="' + faceOf(d, c.stage) + '" alt=""><div><b>' + esc(msg) + '</b><small>' + esc(d.zh) + '・' + RAR_NAME[r] + '</small><span>' + esc(skillDesc(d.el, r, wqK(c))) + '</span></div>';
    cast.hidden = false; clearTimeout(B.castT);
    B.castT = setTimeout(function () { var x = $('wqCast'); if (x) x.hidden = true; }, 1600);
  }
  function castNote(t) { var n = $('wqHint'); if (n) n.textContent = t; }

  /* ---------- 單字技能（每張卡一個，每場有次數；只提供輔助，不改變正確答案） ---------- */
  var VS_NEED_Q = { 提示: 1, 重播: 1, 例句: 1, 補字: 1, 主題: 1 };
  function forgive() { // 重來：這次答錯不算
    if (!B.retry || B.q.tries) return false;
    B.retry--; paintBuffs();
    pop($q('.wqb-combo') || $q('.wqb-hp'), '↺ 重來', 'heal');
    $('wqHint').textContent = '這次不算，再試一次！';
    return true;
  }
  function answerText(q) { // 主題：答案的文字
    var w = BY[q.id];
    if (q.type === 'e2z' || q.type === 'listen') return zhOf(w);
    if (q.ans) return q.ans;
    return w.ans;
  }
  function vocabEffect(type, n, q, notes) {
    var w = q && BY[q.id];
    if (type === '延時') { B.enemies.forEach(function (e) { if (e.hp > 0) e.cd += n * 1000; }); paintClocks(); notes.push('敵人攻擊延後 ' + n + ' 秒'); }
    else if (type === '護盾') { B.block = (B.block || 0) + n; notes.push('護盾 ' + n + ' 次'); }
    else if (type === '保連') { B.guard = (B.guard || 0) + n; notes.push('Combo 守護 ' + n + ' 次'); }
    else if (type === '雙倍') { B.dbl += n; notes.push('下 ' + n + ' 次答對傷害 ×2'); }
    else if (type === '重來') { B.retry += n; notes.push('可以重來 ' + n + ' 次'); }
    else if (type === '復原') {
      var heal = Math.min(B.hpM - B.hp, (B.lastHit || Math.round(B.hpM * .15)) * n); B.hp += heal; paintHp();
      pop($q('.wqb-hp'), '+' + fmt(heal), 'heal'); notes.push('回復 ' + fmt(heal));
    } else if (type === '提示') {
      if (q.type === 'pairs' || q.type === 'order') { for (var k = 0; k < n; k++) hintNext(); }
      else if (q.spell) {
        var left = q.gaps.slice(q.gi).map(function (g) { return q.ans.charAt(g); }).join('').toLowerCase();
        Array.prototype.filter.call($q('.wqb-tiles').children, function (t) { return !t.disabled && left.indexOf(t.dataset.c) < 0; })
          .slice(0, n).forEach(function (t) { t.disabled = true; t.classList.add('gone'); });
        hintTile();
      } else {
        shuffle(Array.prototype.filter.call($('wqQ').querySelectorAll('.wqb-opt'), function (b) { return b.dataset.ok !== '1' && !b.disabled; }))
          .slice(0, n).forEach(function (b) { b.disabled = true; b.classList.add('gone'); });
      }
      q.aided = true; notes.push('排除錯誤答案');
    } else if (type === '補字') {
      for (var j = 0; j < n && q.gi < q.gaps.length; j++) {
        var need = q.ans.charAt(q.gaps[q.gi]).toLowerCase();
        var tl = Array.prototype.find.call($q('.wqb-tiles').children, function (x) { return !x.disabled && x.dataset.c === need; });
        q.aided = true; if (tl) tile(tl);
      }
      notes.push('補上字母');
    } else if (type === '重播') {
      var rv = $q('.reveal'); if (rv) rv.hidden = false;
      if (q.type === 'order' || q.type === 'cloze') say(sentText(q.id), true);
      else if (q.type === 'pairs') hintNext();
      else say(w, true);
      notes.push('唸出答案');
    } else if (type === '例句') {
      var ex = hasSent(q.id) && q.type !== 'cloze' && q.type !== 'order' ? sentText(q.id) + '（' + SENT[q.id][1] + '）' : '詞性：' + posOf(w) + '，開頭字母「' + w.ans.charAt(0) + '」';
      if (q.type === 'pairs' || q.type === 'order') { hintNext(); ex = '已標出下一步'; }
      $('wqHint').textContent = '📖 ' + ex; notes.push('顯示例句');
      return;
    } else if (type === '主題') {
      if (q.type === 'pairs' || q.type === 'order') { hintNext(); notes.push('標出下一步'); return; }
      var a = answerText(q);
      $('wqHint').textContent = '🗺 探險地圖：答案開頭是「' + a.charAt(0) + '」，共 ' + a.replace(/\s/g, '').length + ' 個字';
      notes.push('顯示答案開頭');
      return;
    }
  }
  function useVocab(i) {
    var c = B.members[i], d = cardDef(c.cid), v = d.vocab, q = B.q;
    if (!v) return;
    if (B.vs[i] <= 0) return castNote(v.name + '：這場戰鬥已經用完了');
    if (B.sealed) return castNote('技能被封印了！先完成聽力題');
    var needQ = v.effects.some(function (e) { return VS_NEED_Q[e.type]; });
    if (needQ && (!q || B.lock || B.def)) return castNote('出題時才能使用' + v.name);
    if (v.effects.some(function (e) { return e.type === '補字'; }) && !q.spell) return castNote(v.name + '只能在拼字題使用');
    var notes = [];
    v.effects.forEach(function (e) { vocabEffect(e.type, e.value, q, notes); });
    B.vs[i]--; B.vcasts++;
    var btn = $q('.wqb-vs[data-v="' + i + '"]');
    if (btn) { btn.querySelector('i').textContent = B.vs[i]; btn.classList.toggle('used', B.vs[i] <= 0); }
    paintBuffs();
    Sfx.play('star-appear');
    var cast = $('wqCast');
    cast.className = 'wqb-cast vocab el-' + d.el;
    cast.innerHTML = '<img class="mc" src="assets/summon/reveal/reveal_magic_circle.png" alt=""><img class="who" src="' + faceOf(d, c.stage) + '" alt=""><div><b>📖 ' + esc(v.name) + '</b><small>' + esc(d.zh) + '・單字技能・剩 ' + B.vs[i] + ' 次</small><span>' + esc(notes.join('，')) + '</span></div>';
    cast.hidden = false; clearTimeout(B.castT);
    B.castT = setTimeout(function () { var x = $('wqCast'); if (x) x.hidden = true; }, 1600);
  }
  /* ---------- 戰鬥背包：單字冒險的戰鬥道具（每場最多用 3 次，用的時候戰鬥暫停） ---------- */
  var BAG = ['wq_potion', 'wq_feather', 'wq_hourglass', 'wq_charm'], BAG_MAX = 3;
  function bagGift() { // 第一次進戰鬥送新手道具
    var p = prog(); if (p.bagGift) return false;
    BAG.forEach(function (k) { addItem(k, 3); }); p.bagGift = 1; save(); return true;
  }
  function bagDrop() { return BAG[Math.floor(Math.random() * BAG.length)]; }
  function paintBagN() {
    var n = BAG.reduce(function (a, k) { return a + itemCnt(k); }, 0), el = $('wqBagN');
    if (el) el.textContent = n; var b = $q('.wqb-bagbtn'); if (b) b.classList.toggle('spent', B.bagUsed >= BAG_MAX || !n);
    BAG.forEach(function (k) { var x = $q('.wqb-qi[data-k="' + k + '"]'); if (!x) return; x.querySelector('i').textContent = itemCnt(k); x.disabled = !itemCnt(k) || B.bagUsed >= BAG_MAX; });
  }
  function bagHtml(note) {
    var left = BAG_MAX - B.bagUsed;
    return '<header><b>🎒 背包</b><button class="wqb-bagx" aria-label="關閉背包">✕</button></header><p class="wqb-bagnote' + (note ? ' warn' : '') + '">' + esc(note || (left > 0 ? '戰鬥暫停中・這場還能用 ' + left + ' 個道具' : '這場戰鬥的道具已經用完了')) + '</p><div class="wqb-items">' + BAG.map(function (k) {
      var it = ITEMS[k], n = itemCnt(k);
      return '<button class="wqb-item" data-k="' + k + '"' + (n && left > 0 ? '' : ' disabled') + '><img src="' + itemFace(k) + '" alt=""><span><b>' + esc(it.zh) + '</b><small>' + esc(it.desc) + '</small></span><i>×' + n + '</i></button>';
    }).join('') + '</div><p class="wqb-bagtip">過關、打開魔法寶箱都有機會得到新道具</p>';
  }
  function bag(on) {
    if (!B || B.ended || B.bagOpen === on) return;
    var box = $('wqBag'); B.bagOpen = on; B.paused = on; box.hidden = !on;
    $q('.wqb-bagbtn').setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { try { speechSynthesis.cancel(); } catch (e) { } box.innerHTML = bagHtml(); (box.querySelector('.wqb-item:not([disabled])') || box.querySelector('.wqb-bagx')).focus(); }
    else { var f = B.def ? $q('.wqb-defopt:not([disabled])') : $q('.wqb-q button:not([disabled])'); if (f) f.focus({ preventScroll: true }); }
  }
  function bagNote(t) { if (!B.bagOpen) return pop($q('.wqb-quick'), t, 'hurt'); $('wqBag').innerHTML = bagHtml(t); }
  function useItem(k) {
    var q = B.q, it = ITEMS[k], notes = [];
    if (B.bagUsed >= BAG_MAX || itemCnt(k) <= 0) return;
    if (k === 'wq_potion') {
      if (B.hp >= B.hpM) return bagNote('生命值是滿的，先留著吧');
      var heal = Math.min(B.hpM - B.hp, Math.round(B.hpM * .3)); B.hp += heal; paintHp();
      pop($q('.wqb-hp'), '+' + fmt(heal), 'heal'); notes.push('回復 ' + fmt(heal) + ' 生命');
    } else if (k === 'wq_feather') {
      if (!q || B.lock || B.def) return bagNote('出題時才能使用提示羽毛');
      if (q.type === 'pairs' || q.type === 'order' || q.spell ? false : !Array.prototype.some.call($('wqQ').querySelectorAll('.wqb-opt'), function (b) { return b.dataset.ok !== '1' && !b.disabled; })) return bagNote('這題已經沒有可以排除的答案了');
      vocabEffect('提示', 2, q, notes);
    } else if (k === 'wq_hourglass') {
      if (!B.enemies.some(function (e) { return e.hp > 0; })) return bagNote('現在沒有敵人');
      vocabEffect('延時', 10, q, notes);
    } else if (k === 'wq_charm') { vocabEffect('護盾', 1, q, notes); vocabEffect('保連', 1, q, notes); }
    else return;
    S.items[k] = itemCnt(k) - 1; B.bagUsed++; save();
    paintBuffs(); paintBagN(); bag(false);
    Sfx.play('star-appear');
    var cast = $('wqCast');
    cast.className = 'wqb-cast vocab item';
    cast.innerHTML = '<img class="mc" src="assets/summon/reveal/reveal_magic_circle.png" alt=""><img class="who" src="' + itemFace(k) + '" alt=""><div><b>🎒 ' + esc(it.zh) + '</b><small>戰鬥道具・背包剩 ' + itemCnt(k) + ' 個・這場還能用 ' + (BAG_MAX - B.bagUsed) + ' 個</small><span>' + esc(notes.join('，')) + '</span></div>';
    cast.hidden = false; clearTimeout(B.castT);
    B.castT = setTimeout(function () { var x = $('wqCast'); if (x) x.hidden = true; }, 1600);
  }
  function paintBuffs() {
    var out = [];
    if (B.fire) out.push('<span class="fire">🔥 全體攻擊 ×' + B.fire + '</span>');
    if (B.freeze > 0) out.push('<span class="water">❄ 凍結 ' + Math.ceil(B.freeze / 1000) + ' 秒</span>');
    if (B.block) out.push('<span class="wood">🛡 擋下 ' + B.block + ' 次攻擊</span>');
    if (B.dbl) out.push('<span class="fire">⚔ 雙倍 ×' + B.dbl + '</span>');
    if (B.retry) out.push('<span class="light">↺ 重來 ×' + B.retry + '</span>');
    if (B.guard) out.push('<span class="light">✦ Combo 守護 ×' + B.guard + '</span>');
    if (B.sealed) out.push('<span class="dark">⛓ 技能封印中</span>');
    var el = $('wqBuffs'), h = out.join('');
    if (el && el.innerHTML !== h) el.innerHTML = h;
  }

  function start(opt) {
    if (B || K.BT) return;
    var t = activeTeam();
    if (!t) { A.toast('請先到「隊伍編成」安排隊伍'); return go('team'); }
    var words = (opt.words && opt.words.length ? opt.words : reviewPool()).filter(function (id) { return BY[id]; });
    if (words.length < 4) { A.toast('單字題庫尚未載入'); return; }
    ttLock(true); // 進入戰鬥：稱號鎖定到戰鬥結束
    var members = t.slots.map(function (u) { return u ? findInst(u) : null; }).filter(Boolean), st = teamStats(t);
    var lead = members[0] ? cardDef(members[0].cid) : null, U = unitPower(opt.lv);
    B = { opt: opt, words: byPriority(words), seen: {}, last: null, members: members, lead: lead,
      hp: st.hp, hpM: st.hp, power: U * Math.min(1.4, Math.max(.7, st.atk / U)), U: U, tAtk: 1 + ttBonus('advAtk'), // 稱號：單字冒險攻擊（進場時鎖定）
      plan: (opt.wq ? wordWaves(opt.wq) : otherWaves(opt)), wave: -1, enemies: [], combo: 0, maxCombo: 0,
      asked: 0, firstOk: 0, wrong: [], lvUp: 0, kills: 0, paused: false, lock: true, raf: 0, q: null, ended: false,
      ch: members.map(function () { return 0; }), cd: members.map(function (c) { return skillCd(c); }), casts: 0,
      vs: members.map(function (c) { var v = cardDef(c.cid).vocab; return v ? v.uses : 0; }), dbl: 0, retry: 0, lastHit: 0, vcasts: 0,
      fire: 0, freeze: 0, block: 0, guard: 0, bagUsed: 0, bagOpen: false, sealed: false, phases: null, ph: -1, advance: false, def: null, defs: 0, blocked: 0, wn: 0 };
    var ov = document.createElement('div');
    ov.id = 'wqBattle'; ov.className = 'wqb el-' + opt.el;
    var sign = opt.wq && STAGES[opt.wq - 1] ? '第 ' + opt.wq + ' 關　' + STAGES[opt.wq - 1].terms : opt.name;
    var chObj = opt.wq ? CHAPTERS[Math.min(5, Math.floor((opt.wq - 1) / 10))] : null;
    // 戰鬥背景：章節的戰鬥場景圖疊在章節地圖上面，場景圖還沒放進 assets/wq/ 時就自動顯示底下的章節地圖；其他冒險用花園
    var chBg = chObj ? [chObj.fight, chObj.bg].filter(Boolean) : ['bt-garden'];
    ov.style.backgroundImage = 'linear-gradient(rgba(20,10,50,.05), rgba(20,10,50,.15) 60%, rgba(20,10,50,.45)), ' + chBg.map(function (u) { return 'url(assets/wq/' + u + '.jpg)'; }).join(', ');
    var ttl = opt.wq ? '單字冒險　LV.' + opt.wq : opt.name, sub = opt.wq && STAGES[opt.wq - 1] ? STAGES[opt.wq - 1].terms + '・' : '';
    ov.innerHTML = '<header class="wqb-top">' + playerHtml(members[0]) +
      '<div class="wqb-sign" title="' + esc(sign) + '"><b class="ttl">' + esc(ttl) + '</b><span class="qn" id="wqQn"></span><small class="sub">' + esc(sub) + '<span id="wqWave"></span></small><div class="wqb-sstars" id="wqStars"></div></div>' +
      '<div class="wqb-prog"><div id="wqProg"></div></div>' +
      '<div class="wqb-tools"><button class="wqb-speed" aria-label="切換戰鬥速度" aria-pressed="false">×1</button><button class="wqb-snd" aria-label="音效開關"></button><button class="wqb-pause" aria-label="設定・暫停">⚙</button></div></header>' +
      '<section class="wqb-arena">' + heroHtml(members[0]) +
      '<div class="wqb-side"><div class="wqb-talk" id="wqBubble" aria-hidden="true" hidden></div><div class="wqb-bossbar" id="wqBoss" hidden></div><section class="wqb-foes" id="wqFoes"></section></div></section>' +
      '<div class="wqb-combo" id="wqCombo" aria-live="polite"></div>' +
      '<section class="wqb-team" id="wqTeam" role="dialog" aria-label="隊伍技能" hidden><header><b>✨ 隊伍技能</b><small>首答正確會幫技能充能，亮起來就能用</small><button class="wqb-teamx" aria-label="關閉技能">✕</button></header><div class="wqb-faces">' + members.map(function (c, i) {
        var d = cardDef(c.cid), r = skillTier(c);
        return '<div class="wqb-mem"><button class="wqb-face el-' + d.el + '" data-m="' + i + '" aria-label="' + esc(d.zh + '：' + SKILL_NAMES[d.el] + '。' + skillDesc(d.el, r, wqK(c))) + '" title="' + esc(SKILL_NAMES[d.el] + '｜' + skillDesc(d.el, r, wqK(c))) + '">' +
          '<img src="' + faceOf(d, c.stage) + '" alt=""><i class="ring"></i></button>' +
          (d.vocab ? '<button class="wqb-vs" data-v="' + i + '" aria-label="' + esc('單字技能 ' + d.vocab.name + '：' + vocabDesc(d.vocab)) + '" title="' + esc(d.vocab.name + '｜' + vocabDesc(d.vocab)) + '">' + esc(d.vocab.name) + '<i>' + d.vocab.uses + '</i></button>' : '') + '</div>';
      }).join('') + '</div></section><div class="wqb-buffs" id="wqBuffs"></div>' +
      '<div class="wqb-bagbox" id="wqBag" role="dialog" aria-label="背包" hidden></div>' +
      '<div class="wqb-dock"><div class="wqb-bar">' +
      '<button class="wqb-bagbtn" aria-expanded="false" aria-controls="wqBag" title="背包（戰鬥道具）"><img src="assets/wq/bag.png?v=2" alt=""><b>背包</b><i id="wqBagN"></i></button>' +
      '<button class="wqb-skillbtn" aria-expanded="false" aria-controls="wqTeam" title="隊伍技能"><img src="assets/wq/book.png" alt=""><b>技能</b><i id="wqSkN" hidden></i></button>' +
      '<div class="wqb-quick" id="wqQuick" aria-label="戰鬥道具">' + BAG.map(function (k) {
        return '<button class="wqb-qi" data-k="' + k + '" title="' + esc(ITEMS[k].zh + '：' + ITEMS[k].desc) + '"><img src="' + itemFace(k) + '" alt=""><span>' + esc(ITEMS[k].zh) + '</span><i>0</i></button>';
      }).join('') + '</div>' +
      '<button class="wqb-itembtn" aria-label="開啟戰鬥道具"><img src="' + itemFace('wq_potion') + '" alt=""><b>道具</b></button>' +
      '<button class="wqb-flee" title="撤退"><span class="fl">▶</span><b>離開</b></button>' +
      '</div>' +
      '<section class="wqb-q" id="wqQ" aria-live="polite"></section></div>' +
      '<div class="wqb-cast" id="wqCast" hidden></div><div class="wqb-burst" id="wqBurst" hidden></div>' +
      '<div class="wqb-def" id="wqDef" hidden></div>' +
      '<div class="wqb-banner" id="wqBanner" hidden></div>' +
      '<div class="wqb-pausebox" id="wqPause" hidden><div><h3>戰鬥暫停</h3><aside class="wqb-goals" id="wqGoals" aria-label="任務目標"></aside><button class="wq-resume">繼續</button> <button class="wq-flee">撤退</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onHide);
    Sfx.battle(true, Object.assign({}, opt, {bg: chBg[0]}));
    if (bagGift()) A.toast('🎒 新手禮物：背包裡放了回復藥水、提示羽毛、時光沙漏、守護護符各 3 個！');
    paintHp(); paintSkills(); paintBagN(); paintXp(); paintQn(); sndBtn();
    enterWave(0);
    loop();
  }
  function $q(sel) { var b = $('wqBattle'); return b && b.querySelector(sel); }
  function heroHtml(c) {
    var d = cardDef(c.cid);
    var appearance = window.AvatarEditor && window.AvatarEditor.current();
    var heroArt = appearance ? window.AvatarEditor.image(appearance) : 'assets/wq/hero.png';
    return '<div class="wqb-hero el-' + d.el + '"><div class="wqb-me"><img class="fig sprite" src="' + heroArt + '" alt="冒險者">' +
      '<div class="wqb-hpw"><div class="wqb-hp" title="隊伍生命"><i id="wqHp"></i></div><span class="hpt" id="wqHpT"></span></div></div>' +
      ['fairy', 'cat'].map(function (k) { return '<div class="wqb-ally ' + k + '"><img src="assets/cg/ally-' + k + '.png" alt=""><div class="wqb-hp"><i></i></div></div>'; }).join('') + '</div>';
  }
  // 冒險者等級：答對、過關都會得到經驗值（存在 S.prog）
  function plNeed(lv) { return Math.round(100 * Math.pow(lv, 1.3)); }
  function plData() { return window.PlayerLevel.get(); }
  function plGain(n) {
    var result = window.PlayerLevel.add(n), up = result.gained;
    paintXp();
    if (up) { window.AM.sting('level', 1.5); pop($q('.wqb-player'), '升級！Lv.' + result.lv, 'heal'); var badge = $('wqPLv'); if (badge && badge.animate) badge.animate([{transform:'scale(1)'},{transform:'scale(1.2)'},{transform:'scale(1)'}],{duration:400}); A.toast('🎉 冒險者升到 Lv.' + result.lv + ' 了！'); }
  }
  function playerHtml(c) {
    var d = cardDef(c.cid);
    var appearance = window.AvatarEditor && window.AvatarEditor.current();
    var playerArt = appearance ? window.AvatarEditor.image(appearance, true) : avatarOf(d, c.stage);
    return '<div class="wqb-player"><img class="av" src="' + playerArt + '" alt=""><div class="pi"><b>' + esc(appearance ? appearance.name : (A.character && A.character() ? A.character().name : '星語冒險者')) + '</b><span class="lv" id="wqPLv"></span>' +
      '<div class="xp" title="冒險者經驗值"><i id="wqXp"></i></div><small id="wqXpT"></small></div></div>';
  }
  function paintXp() {
    var d = plData(), x = $('wqXp'); if (!x) return;
    x.style.width = d.exp / d.need * 100 + '%'; $('wqXpT').textContent = 'EXP ' + fmt(d.exp) + ' / ' + fmt(d.need); $('wqPLv').textContent = 'Lv.' + d.lv;
  }
  function paintQn() {
    var el = $('wqQn'); if (!el) return;
    var T = B.plan.reduce(function (a, w) { return a + w[2]; }, 0), n = Math.max(1, B.asked);
    el.textContent = n <= T ? '第 ' + n + ' / ' + T + ' 題' : '第 ' + n + ' 題';
  }
  function sndBtn() { var b = $q('.wqb-snd'); if (!b) return; var on = Sfx.on(); b.textContent = on ? '🔊' : '🔇'; b.classList.toggle('off', !on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  function sndToggle() {
    var on = Sfx.toggle();
    window.AM.set('on.bgm', on);
    sndBtn();
  }
  function team(on) {
    if (!B || B.ended || !!B.teamOpen === on) return;
    B.teamOpen = on; B.paused = on; $('wqTeam').hidden = !on;
    $q('.wqb-skillbtn').setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) { try { speechSynthesis.cancel(); } catch (e) { } var f = $q('.wqb-face.ready') || $q('.wqb-teamx'); f.focus(); }
    else { var g = B.def ? $q('.wqb-defopt:not([disabled])') : $q('.wqb-q button:not([disabled])'); if (g) g.focus({ preventScroll: true }); }
  }
  function phase() { return B.phases ? B.phases[B.ph] : null; }
  function typeName(t) { return Array.isArray(t) ? t.map(function (x) { return TYPE_NAME[x]; }).join('／') : TYPE_NAME[t]; }
  function enterWave(i) {
    var w = B.plan[i], total = 0;
    var types = w[0] === 'mix' ? MIX : [].concat(w[0]);
    var avg = types.reduce(function (a, t) { return a + (TYPE_MULT[t] || 1); }, 0) / types.length;
    for (var j = 1; j <= w[2]; j++) total += B.U * comboMult(j) * avg; // 敵人血量依關卡計算，不隨玩家隊伍變強
    B.wave = i; B.type = w[0]; B.types = types; B.wn = 0;
    B.phases = w[3] ? bossPhases() : null; B.ph = B.phases ? 0 : -1;
    var foes = [w[1].slice().sort(function (a, b) { return b[2] - a[2]; })[0]]; // 每波只顯示一隻怪：取最強的那隻，血量＝整波總血量
    B.enemies = foes.map(function (e) {
      var hp = total, cd = RANK_CD[e[2]];
      return { name: e[0], art: e[1], rank: e[2], hp: hp, hpM: hp, cd: cd, cdM: cd, atk: Math.round((WQC.atk[0] + B.opt.lv * WQC.atk[1]) * RANK_HIT[e[2]]), boss: !!w[3] };
    });
    paintWave(); paintFoes();
    B.enemies.forEach(function (e) { if (ANIM_N[e.art]) animPreload(e.art); }); animBoss(1);
    var last = i === B.plan.length - 1;
    banner((last ? 'BOSS 登場！' : 'Wave ' + (i + 1) + '/' + B.plan.length) + '<small>' + (B.phases ? PHASE_TXT.fight[0] + '・' + PHASE_TXT.fight[2] : typeName(B.type)) + '</small>', function () { B.lock = false; nextQ(); });
    Sfx.wave(last ? 'boss' : 'mob'); if (i) window.AM.fx('wave-next'); setTimeout(function () { if (B) window.AM.fx(last ? 'foe-boss' : 'foe-mob'); }, 350);
  }
  function paintGoals() {
    var acc = B.asked ? B.firstOk / B.asked : 0, g = [B.ended && B.won, B.asked > 0 && acc >= .8, B.maxCombo >= 10];
    var el = $('wqGoals'); if (!el) return;
    el.innerHTML = '<h4>任務目標</h4><ul>' +
      '<li class="' + (g[0] ? 'ok' : '') + '">打倒魔王<small>' + (B.wave + 1) + ' / ' + B.plan.length + ' 波</small></li>' +
      '<li class="' + (g[1] ? 'ok' : '') + '">首答正確率 ≥ 80%<small>目前 ' + Math.round(acc * 100) + '%</small></li>' +
      '<li class="' + (g[2] ? 'ok' : '') + '">最大連擊 ≥ 10<small>' + Math.min(B.maxCombo, 10) + ' / 10</small></li></ul>';
    var n = g.filter(Boolean).length;
    $('wqStars').innerHTML = [0, 1, 2].map(function (k) { return '<img class="' + (k < n ? '' : 'off') + '" src="assets/wq/star.png" alt="">'; }).join('');
    $('wqStars').setAttribute('aria-label', '目前達成 ' + n + ' 個目標');
  }
  function paintProg() {
    var last = B.plan.length - 1;
    $('wqProg').innerHTML = B.plan.map(function (w, k) {
      return '<i class="' + (k < B.wave ? 'done' : k === B.wave ? 'cur' : '') + (k === last ? ' boss' : '') + '">' + (k < B.wave ? '✓' : k === last ? '♛' : '') + '</i>';
    }).join('');
  }
  function paintWave() {
    paintProg(); paintGoals();
    var p = phase(), t = 'Wave ' + (B.wave + 1) + '/' + B.plan.length + '　';
    t += p ? 'BOSS ' + PHASE_TXT[p.k][0] + '・' + PHASE_TXT[p.k][1] : typeName(B.type);
    $('wqWave').textContent = t;
  }
  function nextPhase() {
    B.ph++;
    var p = phase(), txt = PHASE_TXT[p.k], boss = B.enemies[0];
    p.left = p.n || 0;
    B.sealed = p.k === 'seal';
    if (p.k === 'rage' && boss) { boss.rage = true; boss.cdM = Math.round(boss.cdM * .6); boss.cd = Math.min(boss.cd, boss.cdM); boss.atk = Math.round(boss.atk * 1.5); }
    paintWave(); paintFoes(); paintSkills(); paintBuffs(); animBoss(2);
    if (p.k === 'rage') Sfx.rage(); else Sfx.play(p.k === 'seal' ? 'magic-circle' : 'card-rise');
    banner(txt[1] + '<small>' + txt[2] + '</small>', function () { B.lock = false; nextQ(); });
  }
  function banner(html, then) {
    var el = $('wqBanner'); el.innerHTML = html; el.hidden = false; B.lock = true;
    setTimeout(function () { if (!B) return; el.hidden = true; then && then(); }, 1300);
  }
  // 動畫頭目：4 張影格，平時停在第 1 張；登場、出手、換階段時播一輪
  var ANIM_N = { 'boss-wq-elf': 4, 'boss-wq-time': 4, 'boss-isl-turtle': 4, 'boss-des-sphinx': 4, 'boss-snow-mammoth': 4, 'boss-cas-queen': 4, 'boss-vil-golem': 4, 'mon-slime': 4, 'mon-slime-big': 4, 'mon-mush': 4, 'mon-mush-poison': 4, 'mon-bee': 4, 'mon-spider': 4, 'mon-wolf': 4, 'mon-dark': 4, 'mon-water-spirit': 4, 'mon-frog': 4, 'mon-vine': 4, 'mon-treant': 4, 'mon-golem': 4, 'mon-knight-forest': 4, 'mon-fire': 4, 'mon-water': 4, 'mon-light': 4, 'mon-wood': 4, 'mon-wolfking': 4, 'mon-vil-goblin': 4, 'mon-isl-shark': 4, 'mon-des-mummy': 4, 'mon-snow-knight': 4, 'mon-cas-knight': 4, 'mon-vil-pumpkin': 4, 'mon-vil-scarecrow': 4, 'mon-vil-crow': 4, 'mon-isl-crab': 4, 'mon-isl-puffer': 4, 'mon-isl-parrot': 4, 'mon-des-slime': 4, 'mon-des-cactus': 4, 'mon-des-scorp': 4, 'mon-snow-slime': 4, 'mon-snow-penguin': 4, 'mon-snow-fox': 4, 'mon-cas-book': 4, 'mon-cas-gargoyle': 4, 'mon-cas-mimic': 4 }, animF = {}, animT = {};
  function animPreload(base) { for (var k = 1; k <= ANIM_N[base]; k++) new Image().src = 'assets/cg/' + base + '-' + k + '.png'; }
  function animPlay(base, loops, sc) { // sc：只播放這個範圍內的圖（例如出手的那一隻），不給就整個畫面同圖一起播
    var key = base + (sc || '');
    if (!ANIM_N[base] || animT[key]) return;
    var n = ANIM_N[base], seq = [], step = 0;
    for (var l = 0; l < (loops || 1); l++) for (var k = 2; k <= n; k++) seq.push(k);
    seq.push(1);
    var set = function (fr, on) { if (!sc) animF[base] = fr; document.querySelectorAll((sc || '') + 'img[data-anim="' + base + '"]').forEach(function (im) { im.src = 'assets/cg/' + base + '-' + fr + '.png'; im.classList.toggle('anim-cast', on); }); };
    animT[key] = setInterval(function () { var fr = seq[step++]; set(fr, step < seq.length); if (step >= seq.length) { clearInterval(animT[key]); animT[key] = 0; } }, 170);
  }
  function animBoss(loops) { var e = B && B.enemies && B.enemies[0]; if (e && ANIM_N[e.art]) animPlay(e.art, loops); }
  function art(e) {
    if (ANIM_N[e.art]) return '<img data-anim="' + e.art + '" src="assets/cg/' + e.art + '-' + (animF[e.art] || 1) + '.png" alt="">';
    return /^[a-z]/.test(e.art) ? '<img src="assets/cg/' + e.art + '.png" alt="">' : '<span class="em">' + e.art + '</span>'; }
  function paintFoes() {
    var p = phase();
    $('wqFoes').innerHTML = B.enemies.map(function (e, i) {
      var badge = '';
      if (e.rage) badge = '<span class="wqb-phase rage">🔥 狂暴</span>';
      else if (e.boss && p && (p.k === 'shield' || p.k === 'seal')) badge = '<span class="wqb-phase ' + p.k + '">' + (p.k === 'shield' ? '🛡' : '⛓').repeat(Math.max(0, p.left)) + '</span>';
      return '<div class="wqb-foe r' + e.rank + (e.hp <= 0 ? ' dead' : '') + (e.rage ? ' rage' : '') + (e.boss && p && p.k === 'shield' ? ' shielded' : '') + (e.boss && p && p.k === 'seal' ? ' sealing' : '') + '" data-i="' + i + '" title="' + esc(e.name) + '"><div class="tag"><span class="cd" title="攻擊倒數">' + Math.ceil(e.cd / 1000) + '</span><span class="lv">Lv.' + B.opt.lv + '</span></div>' +
        '<div class="bar"><i style="width:' + Math.max(0, e.hp / e.hpM * 100) + '%"></i></div>' + art(e) +
        '<b>' + esc(e.name) + '</b>' + badge + '</div>';
    }).join('');
    var bb = $('wqBoss'), boss = B.enemies[0];
    bb.hidden = !(boss && boss.boss);
    if (boss && boss.boss) bb.innerHTML = '<b class="tag">BOSS</b><span class="nm">' + esc(boss.name) + '</span><div class="bar"><i style="width:' + Math.max(0, boss.hp / boss.hpM * 100) + '%"></i></div>' +
      '<small>' + fmt(Math.max(0, Math.round(boss.hp))) + ' / ' + fmt(boss.hpM) + '</small>';
    paintClocks();
  }
  function paintClocks() {
    $('wqFoes').classList.toggle('frozen', B.freeze > 0);
    B.enemies.forEach(function (e, i) {
      var n = $q('.wqb-foe[data-i="' + i + '"] .cd'); if (!n) return;
      var s = Math.max(0, Math.ceil(e.cd / 1000)); if (n.textContent !== String(s)) n.textContent = s;
      n.classList.toggle('urgent', e.hp > 0 && e.cd < 3000 && !(B.freeze > 0));
    });
  }
  function paintHp() {
    $('wqHp').style.width = Math.max(0, B.hp / B.hpM * 100) + '%';
    $('wqBattle').querySelectorAll('.wqb-ally .wqb-hp > i').forEach(function (x) { x.style.width = Math.max(0, B.hp / B.hpM * 100) + '%'; });
    $('wqHpT').textContent = 'HP ' + fmt(Math.max(0, B.hp)) + ' / ' + fmt(B.hpM);
  }
  function loop() {
    var last = performance.now(), me = B;
    function tick(now) {
      if (B !== me || me.ended) return;
      var dt = Math.min(100, now - last) * (B.speed || 1); last = now;
      if (B.def && !B.paused) { defTick(dt); if (B !== me || me.ended) return; }
      if (!B.paused && !B.lock) {
        if (B.freeze > 0) B.freeze = Math.max(0, B.freeze - dt);
        else B.enemies.forEach(function (e, i) {
          if (B !== me || e.hp <= 0) return;
          e.cd -= dt;
          if (e.cd <= 0) { e.cd = e.cdM; enemyHit(e, i); }
        });
        if (B !== me) return;
        paintClocks(); paintBuffs();
      }
      B.raf = requestAnimationFrame(tick);
    }
    B.raf = requestAnimationFrame(tick);
  }
  function enemyHit(e, i) {
    if (ANIM_N[e.art]) animPlay(e.art, 1, '.wqb-foe[data-i="' + i + '"] ');
    var ln = $q('.wqb-foe[data-i="' + i + '"]'); if (ln) { ln.classList.remove('lunge'); void ln.offsetWidth; ln.classList.add('lunge'); setTimeout(function () { ln.classList.remove('lunge'); }, 520); }
    if (B.block) { B.block--; pop($q('.wqb-hp'), '🛡 擋下攻擊', 'heal'); Sfx.play('card-hover'); paintBuffs(); return; }
    if (B.q && !B.def && B.words.length >= 3) return startDefend(e); // 魔法防禦：答對就擋下這次攻擊
    applyHit(e);
  }
  function applyHit(e) {
    B.hp -= e.atk; B.lastHit = e.atk; paintHp(); Sfx.foe(e, B.enemies.indexOf(e), e.rage ? 'big' : ''); Sfx.play('hurt');
    var b = $('wqBattle'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
    pop($q('.wqb-hp'), '-' + fmt(e.atk), 'hurt');
    if (B.hp <= 0) finish(false);
  }
  function pop(anchor, text, cls) {
    if (!anchor) return; var p = document.createElement('i'); p.className = 'wqb-pop ' + (cls || ''); p.textContent = text;
    anchor.appendChild(p); setTimeout(function () { p.remove(); }, 900);
  }

  /* ---------- 魔法防禦 ---------- */
  var DEF_MS = 6000;
  function startDefend(e) {
    var id = shuffle(B.words.slice(0, Math.min(B.words.length, 12)))[0], w = BY[id];
    var opts = options(id, 'zh').filter(function (o, i, a) { return o.ok || a.filter(function (x) { return !x.ok; }).indexOf(o) < 2; });
    B.def = { e: e, id: id, t: DEF_MS };
    B.lock = true;
    var box = $('wqDef');
    box.innerHTML = '<div class="wqb-defbox" role="alertdialog" aria-label="魔法防禦"><b>🛡 魔法防禦！</b><small>' + esc(e.name) + ' 要攻擊了！選出正確的中文擋下來</small>' +
      '<p class="w">' + esc(w.en) + ' <button class="wqb-say" aria-label="再聽一次">🔊</button></p><div class="wqb-defopts">' +
      opts.map(function (o, i) { return '<button class="wqb-defopt" data-ok="' + (o.ok ? 1 : 0) + '"><i>' + (i + 1) + '</i>' + esc(o.t) + '</button>'; }).join('') +
      '</div><div class="wqb-deftime"><i></i></div></div>';
    box.hidden = false;
    say(w);
    box.querySelector('.wqb-defopt').focus({ preventScroll: true });
  }
  function defTick(dt) {
    var d = B.def; d.t -= dt;
    var bar = $q('.wqb-deftime i'); if (bar) bar.style.width = Math.max(0, d.t / DEF_MS * 100) + '%';
    if (d.t <= 0) endDefend(false, null);
  }
  function defChoose(btn) { endDefend(btn.dataset.ok === '1', btn); }
  function endDefend(ok, btn) {
    var d = B.def; if (!d || d.done) return; d.done = true;
    var box = $('wqDef');
    box.querySelectorAll('.wqb-defopt').forEach(function (b) { b.disabled = true; if (b.dataset.ok === '1') b.classList.add('right'); });
    if (btn && !ok) btn.classList.add('wrong');
    record(d.id, 'defend', ok);
    if (!ok && B.wrong.indexOf(d.id) < 0) B.wrong.push(d.id);
    setTimeout(function () {
      if (!B || B.ended) return;
      box.hidden = true; box.innerHTML = ''; B.def = null; B.defs++;
      if (ok) { B.blocked++; pop($q('.wqb-hp'), '🛡 防禦成功', 'heal'); Sfx.play('card-hover'); }
      else applyHit(d.e);
      if (!B || B.ended) return;
      B.lock = false;
      var f = $q('.wqb-q button:not([disabled])'); if (f) f.focus({ preventScroll: true });
    }, ok ? 500 : 900);
  }

  /* ---------- 出題 ---------- */
  function hasSent(id) { return !!SENT[id]; }
  function sentText(id) { return SENT[id][0].replace(/[\[\]]/g, ''); }
  function sentWord(id) { return SENT[id][0].match(/\[([^\]]+)\]/)[1]; }
  function sentTokens(id) { // 句子魔法：依空白拆字，句尾標點固定在最後（a.m. 這類縮寫的點不拆）
    var t = sentText(id).split(' '), last = t[t.length - 1], end = '';
    if (/[?!]$/.test(last) || (/\.$/.test(last) && last.indexOf('.') === last.length - 1)) { end = last.slice(-1); t[t.length - 1] = last.slice(0, -1); }
    return { tokens: t, end: end };
  }
  function eligible(id, type) {
    var w = BY[id];
    if (type === 'spell') return w.spell;
    if (type === 'fix') return w.spell && w.ans.length >= 3;
    if (type === 'phantom') return w.spell && /^[a-z]{3,}$/i.test(w.ans);
    if (type === 'cloze' || type === 'order') return hasSent(id);
    return true;
  }
  function pick(type) {
    var best = null, bs = Infinity;
    B.words.forEach(function (id, rank) {
      if (id === B.last && B.words.length > 1) return;
      var s = (B.seen[id] || 0) * 100 + rank + (eligible(id, type) ? 0 : 1e4);
      if (s < bs) { bs = s; best = id; }
    });
    return best;
  }
  function options(id, key) { // 4 個選項：正解＋3 個同關卡干擾項（文字不重複）
    var w = BY[id], label = key === 'en' ? function (x) { return x.en; } : function (x) { return x.s[0][1]; };
    var out = [label(w)], pool = shuffle(B.words.filter(function (x) { return x !== id; }).map(function (x) { return BY[x]; }));
    if (pool.length < 6) pool = pool.concat(shuffle(BANK.filter(function (x) { return x.lv === w.lv && x.id !== id; })).slice(0, 12));
    for (var i = 0; i < pool.length && out.length < 4; i++) { var t = label(pool[i]); if (out.indexOf(t) < 0 && t !== label(w)) out.push(t); }
    return shuffle(out.map(function (t, i) { return { t: t, ok: i === 0 }; }));
  }
  /* 句中用的是變化形（hours、teaches、failed…）時，干擾項也套同樣字尾，免得只有正解長得不一樣 */
  function inflect(base, form, t) {
    var b = base.toLowerCase(), f = form.toLowerCase();
    if (f === b || !/^[a-z]+$/.test(t) || !/^[a-z]+$/.test(b)) return t;
    var k = /ed$/.test(f) && !/ed$/.test(b) ? 'ed' : (/s$/.test(f) && !/s$/.test(b) ? 's' : '');
    if (k === 's') return /(s|x|z|ch|sh)$/.test(t) ? t + 'es' : /[^aeiou]y$/.test(t) ? t.slice(0, -1) + 'ies' : t + 's';
    if (k === 'ed') return /e$/.test(t) ? t + 'd' : /[^aeiou]y$/.test(t) ? t.slice(0, -1) + 'ied' : t + 'ed';
    return t;
  }
  /* 完成句子／星辰迷宮的選項：正解是句中的字，干擾項優先挑同詞性的字 */
  function clozeOpts(id, n, ids) {
    var ans = sentWord(id), atStart = SENT[id][0].charAt(0) === '[', pos = BY[id].s[0][0].split('/')[0];
    var pool = shuffle((ids || []).filter(function (x) { return x !== id; }));
    if (pool.length < 8) pool = pool.concat(shuffle(BANK.filter(function (x) { return x.lv === BY[id].lv && x.id !== id; }).map(function (x) { return x.id; })).slice(0, 30));
    pool.sort(function (a, b) { return (BY[b].s[0][0].indexOf(pos) === 0) - (BY[a].s[0][0].indexOf(pos) === 0); });
    var out = [ans];
    pool.forEach(function (x) {
      if (out.length >= n) return;
      var t = inflect(BY[id].ans, ans, BY[x].ans); if (atStart) t = t.charAt(0).toUpperCase() + t.slice(1);
      if (out.every(function (o) { return o.toLowerCase() !== t.toLowerCase(); })) out.push(t);
    });
    return shuffle(out.map(function (t, i) { return { t: t, ok: i === 0 }; }));
  }
  function clozeHtml(id) {
    var parts = SENT[id][0].split(/\[[^\]]+\]/);
    return esc(parts[0]) + '<span class="blank">＿＿＿</span>' + esc(parts[1] || '');
  }
  /* 幻影辨識：做 3 個拼錯的字（相鄰字母對調、少一個字母、多一個字母、母音換錯） */
  function misspell(word) {
    var lw = word.toLowerCase(), out = [], V = { a: 'e', e: 'a', i: 'e', o: 'u', u: 'o', y: 'i' };
    for (var n = 0; n < 80 && out.length < 3; n++) {
      var a = lw.split(''), k = 1 + Math.floor(Math.random() * (a.length - 1)), op = Math.floor(Math.random() * 4);
      if (op === 0 && k < a.length - 1) { var t = a[k]; a[k] = a[k + 1]; a[k + 1] = t; }
      else if (op === 1 && a.length > 3) a.splice(k, 1);
      else if (op === 2) a.splice(k, 0, a[k]);
      else if (V[a[k]]) a[k] = V[a[k]];
      else continue;
      var f = a.join(''); if (word.charAt(0) !== lw.charAt(0)) f = f.charAt(0).toUpperCase() + f.slice(1);
      if (f.toLowerCase() !== lw && out.indexOf(f) < 0) out.push(f);
    }
    return out;
  }
  function nextQ() {
    if (!B || B.ended) return;
    var p = phase(), type;
    if (p && p.type) type = p.type;
    else if (B.type === 'mix') type = B.types[Math.floor(Math.random() * B.types.length)];
    else type = B.types[B.wn % B.types.length];
    B.wn++;
    var id = pick(type), w = BY[id];
    if (!eligible(id, type)) type = 'z2e';
    if (type === 'listen' && !canSpeak) type = 'e2z';
    B.seen[id] = (B.seen[id] || 0) + 1; B.last = id; B.asked++; paintQn();
    Sfx.focus('listening-question', type === 'listen');
    var q = B.q = { id: id, type: type, tries: 0, pos: 0, gi: 0, aided: false, spell: type === 'spell' || type === 'fix' };
    var rib = RIBBON[type] || [TYPE_NAME[type], ''], pe = PIC[w.ans] && /^(z2e|spell|fix|phantom|shoot)$/.test(type) ? PIC[w.ans] : '', bub = $('wqBubble');
    if (pe) rib = ['這個單字是什麼？', rib[1]];
    if (bub) { bub.hidden = !pe; if (pe && picSrc(w.ans)) bub.innerHTML = picFace(w.ans); else bub.textContent = pe; }
    var el = $('wqQ'), h = '<p class="wqb-rib"><span>' + rib[0] + '</span></p><p class="wqb-kind">' + (TYPE_MULT[type] ? '<em class="pow">強力攻擊 ×' + TYPE_MULT[type] + '</em>' : '') + (p && p.left ? '　<em>' + (p.k === 'shield' ? '破盾' : '解封') + '還差 ' + p.left + ' 題</em>' : '') + '</p>';
    var others = shuffle(B.words.filter(function (x) { return x !== id; }));
    var zhP = '<b>' + esc(zhOf(w)) + '</b><small>' + esc(posOf(w)) + '</small>';
    if (type === 'e2z') h += '<div class="wqb-prompt en"><button class="wqb-say" aria-label="再聽一次">🔊</button><b>' + esc(w.en) + '</b><button class="wqb-say slow" aria-label="慢慢唸一次">🔊</button></div>' + choiceHtml(options(id, 'zh'));
    else if (type === 'z2e') h += '<div class="wqb-prompt zh">' + zhP + '</div>' + choiceHtml(options(id, 'en'));
    else if (type === 'listen') h += '<div class="wqb-prompt listen"><button class="wqb-say big" aria-label="播放單字">🔊</button><small>聽聽看，是什麼意思？</small><b class="reveal" hidden>' + esc(w.en) + '</b></div>' + (function (po) { return po ? picHtml(po) : choiceHtml(options(id, 'zh')); })(picOpts(id));
    else if (type === 'shoot') h += '<div class="wqb-prompt zh">' + zhP + '<span class="ask">射中正確的英文！</span></div>' + skyHtml(options(id, 'en'));
    else if (type === 'phantom') h += '<div class="wqb-prompt zh">' + zhP + '<span class="ask">哪一個拼字是對的？</span></div>' +
      choiceHtml(shuffle([{ t: w.ans, ok: true }].concat(misspell(w.ans).map(function (t) { return { t: t }; }))));
    else if (type === 'pairs') {
      var ids = [id].concat(others.slice(0, 3)); q.ids = ids; q.done = 0;
      ids.slice(1).forEach(function (x) { B.seen[x] = (B.seen[x] || 0) + 1; });
      h += '<div class="wqb-prompt"><span class="ask">把英文和中文配成一對！</span></div><div class="wqb-pairs"><div>' +
        shuffle(ids.slice()).map(function (x) { return '<button class="wqb-pair" data-id="' + x + '" data-side="en">' + esc(BY[x].en) + '</button>'; }).join('') + '</div><div>' +
        shuffle(ids.slice()).map(function (x) { return '<button class="wqb-pair" data-id="' + x + '" data-side="zh">' + esc(zhOf(BY[x])) + '</button>'; }).join('') + '</div></div>';
    } else if (type === 'cloze') {
      q.ans = sentWord(id);
      h += '<div class="wqb-prompt sent"><p class="line">' + clozeHtml(id) + '</p><small class="tr">' + esc(SENT[id][1]) + '</small></div>' + choiceHtml(clozeOpts(id, 4, B.words));
    } else if (type === 'order') {
      var tk = sentTokens(id); q.tokens = tk.tokens;
      h += '<div class="wqb-prompt sent"><b class="tr-big">' + esc(SENT[id][1]) + '</b><button class="wqb-say" aria-label="聽句子">🔊</button></div>' +
        '<div class="wqb-line">' + tk.tokens.map(function () { return '<span></span>'; }).join('') + (tk.end ? '<em>' + esc(tk.end) + '</em>' : '') + '</div>' +
        '<div class="wqb-chips">' + shuffle(tk.tokens.slice()).map(function (t) { return '<button class="wqb-chip">' + esc(t) + '</button>'; }).join('') + '</div>';
    } else if (type === 'fix') {
      q.ans = w.ans;
      var cand = allIdx(q.ans).filter(function (k) { return k > 0 && /[a-z]/i.test(q.ans.charAt(k)); });
      q.gaps = shuffle(cand).slice(0, q.ans.length >= 6 ? 2 : 1).sort(function (a, b) { return a - b; });
      h += spellHtml(q.ans, zhP + '<span class="ask">補上缺少的字母</span><button class="wqb-say" aria-label="聽發音">🔊</button>', q.gaps);
    } else { q.ans = w.ans; q.gaps = allIdx(q.ans); h += spellHtml(q.ans, zhP + '<button class="wqb-say" aria-label="聽發音">🔊</button>', q.gaps); }
    h += '<p class="wqb-hint" id="wqHint"></p>' + (rib[1] ? '<p class="wqb-cap"><span>' + rib[1] + '・' + TYPE_NAME[type] + '</span></p>' : '');
    el.innerHTML = h; el.className = 'wqb-q t-' + type;
    if (type === 'e2z' || type === 'listen' || type === 'spell' || type === 'fix') say(w);
    var first = el.querySelector('.wqb-opt, .wqb-tile, .wqb-pair, .wqb-chip'); if (first) first.focus({ preventScroll: true });
  }
  function allIdx(s) { return s.split('').map(function (c, i) { return i; }); }
  /* 聽力圖片題：看得出來的具體名詞配一個圖示 */
  var PIC = { boy: '👦', girl: '👧', baby: '👶', father: '👨', mother: '👩', grandmother: '👵', grandfather: '👴', school: '🏫', student: '🧑‍🎓', teacher: '🧑‍🏫',
    book: '📖', chair: '🪑', desk: '🗄️', pen: '🖊️', pencil: '✏️', ruler: '📏', box: '📦', map: '🗺️', face: '🙂', eye: '👁️', nose: '👃', ear: '👂', mouth: '👄',
    hair: '💇', hand: '✋', leg: '🦵', cat: '🐱', dog: '🐶', bird: '🐦', bear: '🐻', duck: '🦆', chicken: '🐔', mouse: '🐭', pig: '🐷', rabbit: '🐰', fox: '🦊', lion: '🦁',
    tiger: '🐯', sheep: '🐑', monkey: '🐵', elephant: '🐘', horse: '🐴', frog: '🐸', ant: '🐜', bee: '🐝', snake: '🐍', doctor: '🧑‍⚕️', nurse: '👩‍⚕️', singer: '🎤',
    cook: '🧑‍🍳', farmer: '🧑‍🌾', worker: '👷', fruit: '🍇', apple: '🍎', pear: '🍐', peach: '🍑', grape: '🍇', banana: '🍌', water: '💧', milk: '🥛', juice: '🧃',
    coffee: '☕', tea: '🍵', egg: '🥚', cake: '🍰', fish: '🐟', rice: '🍚', music: '🎵', movie: '🎬', computer: '💻', bus: '🚌', car: '🚗', bike: '🚲', taxi: '🚕',
    train: '🚆', ship: '🚢', family: '👪', beef: '🥩', soup: '🍲', 'hot dog': '🌭', sandwich: '🥪', tomato: '🍅', orange: '🍊', vegetable: '🥦', bread: '🍞', pie: '🥧',
    pizza: '🍕', 'ice cream': '🍦', candy: '🍬', cookie: '🍪', hamburger: '🍔', game: '🎲', 'computer game': '🎮', card: '🃏', piano: '🎹', guitar: '🎸', song: '🎶',
    ball: '⚽', baseball: '⚾', basketball: '🏀', soccer: '⚽', kite: '🪁', doll: '🪆', spring: '🌸', summer: '🏖️', fall: '🍂', winter: '⛄', sun: '☀️', moon: '🌙', star: '⭐',
    rain: '🌧️', coat: '🧥', jacket: '🧥', pants: '👖', 'T-shirt': '👕', shorts: '🩳', skirt: '👗', shirt: '👔', dress: '👗', sock: '🧦', shoe: '👟', comb: '🪮', bag: '👜',
    hat: '👒', umbrella: '☂️', tooth: '🦷', lip: '👄', finger: '☝️', foot: '🦶', morning: '🌅', night: '🌃', time: '⏰', paper: '📄', picture: '🖼️', notebook: '📓',
    house: '🏠', kitchen: '🍳', bathroom: '🛁', door: '🚪', home: '🏡', bed: '🛏️', toy: '🧸', window: '🪟', TV: '📺', telephone: '☎️', sofa: '🛋️', key: '🔑', bowl: '🥣',
    chopsticks: '🥢', cup: '🥤', glass: '🥛', zoo: '🦒', park: '🏞️', farm: '🚜', store: '🏪', hospital: '🏥', bank: '🏦', library: '📚', flower: '🌷', tree: '🌳',
    dream: '💭', dollar: '💵', cellphone: '📱', scooter: '🛵', party: '🎉', gift: '🎁', koala: '🐨', hippo: '🦛', zebra: '🦓', kangaroo: '🦘', man: '👨', woman: '👩',
    Christmas: '🎄', bell: '🔔', turkey: '🦃', glasses: '👓', belt: '🎗️', tennis: '🎾', badminton: '🏸', rat: '🐀', hour: '⌛', noodle: '🍜', chocolate: '🍫',
    sugar: '🍬', bottle: '🍼', plate: '🍽️', money: '💰', idea: '💡', cow: '🐮', road: '🛣️', temple: '⛩️', museum: '🏛️', hotel: '🏨', snowman: '☃️', photo: '📷',
    turtle: '🐢', toe: '🦶', violin: '🎻', flute: '🪈', insect: '🐞', bat: '🦇', butterfly: '🦋', spider: '🕷️', whale: '🐳', hill: '⛰️', island: '🏝️', present: '🎁',
    art: '🎨', science: '🔬', holiday: '🏖️', boat: '⛵', frisbee: '🥏', garden: '🌻', grass: '🌱', refrigerator: '🧊', police: '👮', writer: '✍️', reporter: '🎙️',
    fisherman: '🎣', factory: '🏭', mail: '✉️', glove: '🧤', ring: '💍', rope: '🪢', medicine: '💊', fever: '🤒', drum: '🥁', goat: '🐐', rose: '🌹', honey: '🍯',
    birthday: '🎂', cap: '🧢', jeans: '👖', airplane: '✈️', motorcycle: '🏍️', city: '🏙️', theater: '🎭', station: '🚉', stamp: '📮', newspaper: '📰', sea: '🌊',
    camera: '📷', radio: '📻', video: '📼', watermelon: '🍉', lemon: '🍋', basket: '🧺', church: '⛪', tool: '🔧', letter: '✉️', envelope: '✉️', world: '🌍', seed: '🌱',
    restaurant: '🍽️', heart: '❤️', arm: '💪', candle: '🕯️', lamp: '💡', fire: '🔥', wind: '🌬️', rainbow: '🌈', wave: '🌊', rock: '🪨', mountain: '🏔️', beach: '🏖️',
    ice: '🧊', ticket: '🎫', cheese: '🧀', butter: '🧈', 'French fries': '🍟', lettuce: '🥬', steak: '🥩', spaghetti: '🍝', toast: '🍞', salad: '🥗', castle: '🏰',
    king: '🤴', queen: '👸', prince: '🤴', princess: '👸', soldier: '💂', dragon: '🐉', dictionary: '📕', bench: '🪑', office: '🏢', 'post office': '🏤', knife: '🔪',
    fork: '🍴', spoon: '🥄', circle: '⭕', goose: '🪿', bug: '🐛', hen: '🐔', Halloween: '🎃', lantern: '🏮', ghost: '👻', mask: '🎭', truck: '🚚', bridge: '🌉',
    airport: '🛫', postcard: '🖼️', chess: '♟️', salt: '🧂', popcorn: '🍿', bakery: '🥐', dumpling: '🥟', puppy: '🐶', cage: '🪤', planet: '🪐', typhoon: '🌀',
    magic: '🪄', dentist: '🦷', headache: '🤕', shark: '🦈', snack: '🍿', ham: '🍖', sky: '🌌', lake: '🏞️', river: '🏞️', mud: '🟤',
    sport: '🏅', gym: '🏋️', team: '👥', mop: '🧹', brush: '🖌️', clothes: '👚', light: '💡', earth: '🌏' };
  /* 有手繪圖的單字（assets/words/單字.png），其餘仍用 emoji */
  var PIC_ART = {}; 'Christmas|French fries|T-shirt|TV|airplane|ant|apple|arm|art|baby|badminton|bag|bakery|ball|banana|baseball|basket|basketball|bat|bathroom|beach|bear|bed|bee|beef|bell|belt|bench|bike|bird|birthday|boat|book|bottle|bowl|box|boy|bread|bug|bus|butter|butterfly|cage|cake|camera|candle|candy|cap|car|card|castle|cat|chair|cheese|chicken|chocolate|chopsticks|church|circle|city|clothes|coat|coffee|comb|computer|computer game|cook|cookie|cow|cup|dentist|desk|dictionary|doctor|dog|doll|door|dragon|dress|drum|duck|dumpling|ear|earth|egg|elephant|envelope|eye|face|factory|fall|family|farmer|father|fever|finger|fire|fish|fisherman|flute|foot|fork|fox|frisbee|frog|fruit|game|garden|girl|glass|glasses|glove|goat|goose|grandfather|grandmother|grape|grass|guitar|gym|hair|ham|hamburger|hand|hat|headache|heart|hen|hill|holiday|home|honey|horse|hot dog|hotel|hour|house|ice|ice cream|idea|insect|island|jacket|jeans|juice|kangaroo|key|king|kitchen|kite|knife|lake|lamp|leg|lemon|letter|lettuce|light|lion|lip|magic|mail|man|map|medicine|milk|money|monkey|moon|mop|morning|mother|motorcycle|mountain|mouse|mouth|movie|mud|museum|music|night|noodle|nose|notebook|nurse|office|orange|pants|paper|peach|pear|pen|pencil|photo|piano|picture|pie|pig|pizza|planet|plate|police|popcorn|post office|present|prince|princess|puppy|queen|rabbit|radio|rain|rainbow|rat|refrigerator|reporter|restaurant|rice|ring|river|road|rock|rope|rose|ruler|salad|salt|sandwich|school|science|sea|seed|shark|sheep|ship|shirt|shoe|shorts|singer|skirt|sky|snack|snake|snowman|soccer|sock|sofa|soldier|song|soup|spaghetti|spider|spoon|sport|spring|stamp|star|station|steak|student|sugar|summer|sun|taxi|tea|teacher|team|telephone|temple|tennis|theater|ticket|tiger|time|toast|toe|tomato|tool|tooth|toy|train|truck|turkey|turtle|typhoon|umbrella|vegetable|video|violin|water|watermelon|wave|whale|wind|window|winter|woman|worker|world|writer|zoo'.split('|').forEach(function (w) { PIC_ART[w] = 1; });
  var PIC_ZH = { present: '禮物' }; // 圖片題要配「看得到的」那個意思
  function picSrc(w) { return PIC_ART[w] ? 'assets/words/' + w.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png' : ''; }
  function picFace(w) { var s = picSrc(w); return s ? '<img src="' + s + '" alt="">' : PIC[w]; }
  function picZh(x) { return PIC_ZH[x.ans] || x.s[0][1]; }
  function picOpts(id) { // 聽力圖片題：正解和 3 個干擾項都要有不同的圖示
    var w = BY[id], e = PIC[w.ans]; if (!e) return null;
    var out = [{ t: picZh(w), pic: picFace(w.ans), ok: true }], seen = [e], zh = [picZh(w)];
    var pool = shuffle(B.words.filter(function (x) { return x !== id; }).map(function (x) { return BY[x]; }))
      .concat(shuffle(BANK.filter(function (x) { return x.lv === w.lv && x.id !== id; })));
    for (var i = 0; i < pool.length && out.length < 4; i++) {
      var x = pool[i], p = PIC[x.ans]; if (!p || seen.indexOf(p) >= 0 || zh.indexOf(picZh(x)) >= 0) continue;
      seen.push(p); zh.push(picZh(x)); out.push({ t: picZh(x), pic: picFace(x.ans) });
    }
    return out.length === 4 ? shuffle(out) : null;
  }
  function picHtml(opts) {
    return '<div class="wqb-opts wqb-pics">' + opts.map(function (o, i) { return '<button class="wqb-opt pic" data-ok="' + (o.ok ? 1 : 0) + '"><i>' + 'ABCD'.charAt(i) + '.</i><span class="em">' + o.pic + '</span><small>' + esc(o.t) + '</small></button>'; }).join('') + '</div>';
  }
  function choiceHtml(opts) {
    return '<div class="wqb-opts">' + opts.map(function (o, i) { return '<button class="wqb-opt" data-ok="' + (o.ok ? 1 : 0) + '"><i>' + 'ABCD'.charAt(i) + '</i>' + esc(o.t) + '</button>'; }).join('') + '</div>';
  }
  function skyHtml(opts) { // 魔法射擊：選項變成在天空中飛的星星泡泡
    return '<div class="wqb-opts wqb-sky">' + opts.map(function (o, i) {
      var dur = 7 + Math.random() * 3;
      return '<button class="wqb-opt wqb-bubble" style="--y:' + (6 + i * 24) + '%;--d:' + dur.toFixed(1) + 's;--o:-' + (dur * (.15 + i * .2)).toFixed(1) + 's;--x:' + (4 + (i % 2) * 48) + '%" data-ok="' + (o.ok ? 1 : 0) + '"><i>' + (i + 1) + '</i>' + esc(o.t) + '</button>';
    }).join('') + '</div>';
  }
  function spellHtml(ans, prompt, gaps) {
    var need = gaps.map(function (k) { return ans.charAt(k); }), abc = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(function (c) { return ans.toLowerCase().indexOf(c) < 0; });
    shuffle(abc); var letters = need.concat(abc.slice(0, need.length <= 2 ? 2 : need.length <= 7 ? 2 : 1));
    return '<div class="wqb-prompt zh">' + prompt + '</div>' +
      '<div class="wqb-slots">' + ans.split('').map(function (c, k) { return gaps.indexOf(k) < 0 ? '<span class="given">' + esc(c) + '</span>' : '<span class="gap"></span>'; }).join('') + '</div>' +
      '<div class="wqb-tiles">' + shuffle(letters).map(function (c) { return '<button class="wqb-tile" data-c="' + esc(c.toLowerCase()) + '">' + esc(c) + '</button>'; }).join('') + '</div>';
  }

  /* ---------- 作答 ---------- */
  function choose(btn) {
    var q = B.q, w = BY[q.id];
    if (btn.dataset.ok === '1') {
      btn.classList.add('right'); $('wqQ').classList.add('done');
      var rv = $q('.reveal'); if (rv) rv.hidden = false;
      if (q.type === 'cloze') { var bl = $q('.blank'); if (bl) { bl.textContent = q.ans; bl.classList.add('filled'); } say(sentText(q.id)); }
      else if (q.type === 'shoot' || q.type === 'phantom' || q.type === 'z2e') say(w);
      B.lock = true;
      if (!q.tries) correct(); else corrected();
      return;
    }
    btn.classList.add('wrong'); btn.disabled = true;
    if (forgive()) return;
    if (!q.tries) miss();
    q.tries++;
    var hint = $('wqHint');
    if (q.type === 'e2z') hint.textContent = '提示：這是「' + posOf(w) + '」，再選一次。';
    else if (q.type === 'z2e' || q.type === 'shoot') hint.textContent = '提示：開頭字母是「' + w.ans.charAt(0) + '」，再選一次。';
    else if (q.type === 'phantom') hint.textContent = '提示：一個字母一個字母慢慢看，聽聽它怎麼念。';
    else if (q.type === 'cloze') hint.textContent = '提示：看中文翻譯，答案開頭是「' + q.ans.charAt(0) + '」。';
    else { $q('.reveal').hidden = false; hint.textContent = '再聽一次，選出正確答案。'; }
    if (q.type !== 'cloze') say(w, true);
    if (q.tries >= 2) $q('.wqb-opt[data-ok="1"]').classList.add('hint');
  }
  function tile(btn) {
    var q = B.q, k = q.gaps[q.gi], need = q.ans.charAt(k).toLowerCase();
    if (btn.dataset.c === need) {
      btn.disabled = true; btn.classList.add('used');
      var slot = $q('.wqb-slots').children[k]; slot.textContent = q.ans.charAt(k); slot.className = q.tries ? 'fix' : 'ok';
      q.gi++;
      $q('.wqb-tiles').querySelectorAll('.hint').forEach(function (x) { x.classList.remove('hint'); });
      if (q.gi >= q.gaps.length) { B.lock = true; $('wqQ').classList.add('done'); say(BY[q.id]); if (!q.tries) correct(); else corrected(); }
      else if (q.aided) hintTile();
      return;
    }
    wrongLetter(btn);
  }
  function hintTile() {
    var q = B.q, need = q.ans.charAt(q.gaps[q.gi]).toLowerCase();
    var right = Array.prototype.find.call($q('.wqb-tiles').children, function (x) { return !x.disabled && x.dataset.c === need; });
    if (right) right.classList.add('hint');
  }
  function wrongLetter(btn) {
    var q = B.q;
    var shake = btn || $q('.wqb-slots'); shake.classList.remove('bounce'); void shake.offsetWidth; shake.classList.add('bounce');
    if (forgive()) return;
    if (!q.tries) miss();
    q.tries++;
    $('wqHint').textContent = '下一個字母是「' + q.ans.charAt(q.gaps[q.gi]) + '」';
    hintTile();
  }
  /* 單字消除：先點英文，再點中文；4 組全部配完才算答完這題 */
  function pairClick(btn) {
    var q = B.q, box = $q('.wqb-pairs');
    if (btn.dataset.side === 'en') {
      box.querySelectorAll('.sel').forEach(function (x) { x.classList.remove('sel'); });
      btn.classList.add('sel'); q.sel = btn.dataset.id; say(BY[q.sel]); return;
    }
    if (!q.sel) { bounce(btn); $('wqHint').textContent = '先點左邊的英文。'; return; }
    var en = box.querySelector('[data-side="en"][data-id="' + q.sel + '"]');
    if (btn.dataset.id === q.sel) {
      [btn, en].forEach(function (x) { x.disabled = true; x.classList.remove('sel', 'hint'); x.classList.add('paired'); });
      pairLine(box, en, btn); q.sel = null; q.done++; Sfx.play('match', 0, false, q.done); $('wqHint').textContent = '';
      if (q.done >= q.ids.length) { B.lock = true; $('wqQ').classList.add('done'); if (!q.tries) correct(); else corrected(); }
      else if (q.aided) hintNext();
      return;
    }
    bounce(btn);
    if (forgive()) return;
    var miss1 = !q.tries; q.tries++;
    if (miss1) { q.id = en.dataset.id; miss(); }
    else if (B.wrong.indexOf(en.dataset.id) < 0) B.wrong.push(en.dataset.id);
    $('wqHint').textContent = '「' + BY[en.dataset.id].en + '」不是這個意思，再找找看。';
  }
  /* 句子魔法：照順序點字卡，排出完整句子 */
  function chip(btn) {
    var q = B.q, need = q.tokens[q.pos];
    if (btn.textContent === need) {
      btn.disabled = true; btn.classList.add('used');
      var slot = $q('.wqb-line').children[q.pos]; slot.textContent = need; slot.className = q.tries ? 'fix' : 'ok';
      q.pos++;
      $q('.wqb-chips').querySelectorAll('.hint').forEach(function (x) { x.classList.remove('hint'); });
      if (q.pos >= q.tokens.length) { B.lock = true; $('wqQ').classList.add('done'); say(sentText(q.id)); if (!q.tries) correct(); else corrected(); }
      else if (q.aided) hintNext();
      return;
    }
    bounce(btn);
    if (forgive()) return;
    if (!q.tries) miss();
    q.tries++;
    $('wqHint').textContent = '下一個字是「' + need + '」';
    hintNext();
  }
  function hintNext() {
    var q = B.q;
    if (q.type === 'order') {
      var c = Array.prototype.find.call($q('.wqb-chips').children, function (x) { return !x.disabled && x.textContent === q.tokens[q.pos]; });
      if (c) c.classList.add('hint');
    } else if (q.type === 'pairs') {
      var en = $q('.wqb-pairs [data-side="en"]:not([disabled])'); if (!en) return;
      en.classList.add('hint'); $q('.wqb-pairs [data-side="zh"][data-id="' + en.dataset.id + '"]').classList.add('hint');
    }
  }
  function bounce(el) { el.classList.remove('bounce'); void el.offsetWidth; el.classList.add('bounce'); }
  function hitEnemy(target, dmg) {
    var p = phase();
    if (target.boss && p && (p.k === 'shield' || p.k === 'seal')) return;
    target.hp -= dmg;
    if (target.boss && p && p.until && target.hp <= target.hpM * p.until) { target.hp = Math.round(target.hpM * p.until); B.advance = true; }
    var node = $q('.wqb-foe[data-i="' + B.enemies.indexOf(target) + '"]');
    if (node) { node.classList.remove('hit'); void node.offsetWidth; node.classList.add('hit'); pop(node, '-' + fmt(dmg), 'dmg'); }
  }
  function correct() {
    var q = B.q, p = phase(), tm = TYPE_MULT[q.type] || 1;
    B.firstOk++; B.combo++; B.maxCombo = Math.max(B.maxCombo, B.combo); plGain(ttBoost(10, ['wordXp', 'lexp', 'pexp'])); // 稱號：單字練習／學習／玩家經驗
    if (!q.aided) { // 用了暗屬性技能的題目不計熟練度、不充能
      (q.ids || [q.id]).forEach(function (id) { B.lvUp += Math.max(0, record(id, q.type, true)); });
      B.ch = B.ch.map(function (c, i) { return Math.min(B.cd[i], c + 1); });
      paintSkills();
    }
    Sfx.play(tm > 1 ? 'reveal-sr' : 'reveal-n');
    showCombo();
    if (tm > 1) pop($q('.wqb-combo'), '強力攻擊！', 'dmg');
    var dmg = Math.round(B.power * (B.tAtk || 1) * comboMult(B.combo) * tm * (B.lead ? elMult(B.lead.el, B.opt.el) : 1));
    if (B.dbl) { B.dbl--; dmg *= 2; pop($q('.wqb-combo'), '⚔ 雙倍傷害！', 'dmg'); }
    var alive = B.enemies.filter(function (e) { return e.hp > 0; });
    if (p && (p.k === 'shield' || p.k === 'seal')) {
      p.left--;
      var bn = $q('.wqb-foe[data-i="0"]'); if (bn) pop(bn, p.k === 'shield' ? '🛡 護盾 -1' : '⛓ 封印 -1', 'dmg');
      Sfx.play(p.k === 'shield' ? 'hit' : 'card-flip');
      if (p.left <= 0) B.advance = true;
      setTimeout(function () { if (B) paintFoes(); }, 260);
    } else if (B.fire) {
      var m = B.fire; B.fire = 0; Sfx.play('hit');
      alive.forEach(function (e) { hitEnemy(e, Math.round(dmg * m)); });
    } else if (alive[0]) hitEnemy(alive[0], dmg);
    if (!(p && (p.k === 'shield' || p.k === 'seal'))) setTimeout(function () {
      if (!B) return;
      alive.forEach(function (e) { if (e.hp <= 0 && !e.counted) { e.counted = true; B.kills++; Sfx.play('hit'); } });
      paintFoes();
    }, 260);
    if (B.combo % 5 === 0) { var heal = Math.round(B.hpM * .15); B.hp = Math.min(B.hpM, B.hp + heal); paintHp(); pop($q('.wqb-hp'), '+' + fmt(heal), 'heal'); }
    paintBuffs();
    after(q.type === 'cloze' || q.type === 'order' ? 1500 : 900);
  }
  function corrected() { // 答錯後重新作答：只算訂正，不造成傷害、不計熟練度
    var q = B.q;
    $('wqHint').textContent = '訂正完成！' + (q.type === 'cloze' || q.type === 'order' ? '再念一次：' + sentText(q.id) : q.type === 'pairs' ? '全部配對完成。' : '記住它：' + labelOf(q.id));
    after(q.type === 'cloze' || q.type === 'order' ? 1800 : 1300);
  }
  function miss() {
    var q = B.q;
    record(q.id, q.type, false);
    if (B.wrong.indexOf(q.id) < 0) B.wrong.push(q.id);
    Sfx.play('miss');
    if (B.guard) { B.guard--; pop($q('.wqb-combo') || $q('.wqb-hp'), '✦ Combo 守護', 'heal'); paintBuffs(); return; } // 光屬性：Combo 不歸零
    B.combo = 0; showCombo();
    var front = B.enemies.find(function (e) { return e.hp > 0; });
    if (front) front.cd = Math.max(500, front.cd - 3000); // 答錯：怪物的攻擊提早 3 秒
  }
  function after(ms) {
    setTimeout(function () {
      if (!B || B.ended) return;
      if (B.enemies.every(function (e) { return e.hp <= 0; })) {
        B.sealed = false;
        if (B.wave + 1 < B.plan.length) return enterWave(B.wave + 1);
        return finish(true);
      }
      if (B.advance) { B.advance = false; return nextPhase(); }
      B.lock = false; nextQ();
    }, ms);
  }
  function showCombo() {
    var c = $('wqCombo'), n = B.combo, t = Math.min(10, n);
    if (n < 1) { c.className = 'wqb-combo'; c.innerHTML = ''; return; }
    c.className = 'wqb-combo t' + t;
    paintGoals();
    c.innerHTML = '<span class="combo-label">連續答對</span><b>' + n + '<small>連擊</small></b><span class="combo-damage">傷害 ×' + comboMult(n).toFixed(1) + '</span>';
    c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
    if (n === 3 || n % 5 === 0) c.classList.add('milestone');
  }
  function burst(n) { // 連擊達到 3、5、10、15… 時，畫面中間跳出大字
    var el = $('wqBurst'); if (!el) return;
    el.innerHTML = '<div><i>連擊</i><b>' + n + '</b></div><span>×' + comboMult(n).toFixed(1) + '</span>';
    el.hidden = true; void el.offsetWidth; el.hidden = false; clearTimeout(B.burstT);
    B.burstT = setTimeout(function () { var x = $('wqBurst'); if (x) x.hidden = true; }, 1100);
  }
  function pairLine(box, a, b) { // 配對成功：在英文和中文之間畫一條光線
    if (!box || !a || !b) return;
    var svg = box.querySelector('svg.wq-links');
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'wq-links'); svg.setAttribute('aria-hidden', 'true'); box.appendChild(svg); }
    var r = box.getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    if (ra.left > rb.left) { var t = ra; ra = rb; rb = t; }
    var x1 = ra.right - r.left, y1 = ra.top + ra.height / 2 - r.top, x2 = rb.left - r.left, y2 = rb.top + rb.height / 2 - r.top;
    svg.insertAdjacentHTML('beforeend', '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/><circle cx="' + x1 + '" cy="' + y1 + '" r="6"/><circle cx="' + x2 + '" cy="' + y2 + '" r="6"/>');
  }
  var RW_TAG = /^(?:(首通|首次三星|完美配對) )?(.+?) ?([×+][\d,]+)(（已滿）)?$/;
  function rewardIcon(name) {
    if (/金幣/.test(name)) return 'assets/item-star-coins.png';
    if (/冒險者經驗/.test(name)) return 'assets/wq/star.png';
    if (/星光水晶/.test(name)) return 'assets/item-crystal.png';
    for (var k in ITEMS) if (ITEMS[k].zh === name) return itemFace(k);
    for (var m in MATS) if (MATS[m] === name && /^(fire|water|wood|light|dark)$/.test(m)) return 'assets/matstage/mic-' + m + '.webp';
    return 'assets/item-chest.png';
  }
  function rewardCards(list) { // 通關獎勵：圖示卡
    return '<div class="wq-rws">' + list.map(function (r) {
      var m = RW_TAG.exec(r) || [r, '', r, '', ''];
      return '<div class="wq-rw">' + (m[1] ? '<em>' + esc(m[1]) + '</em>' : '') + '<img src="' + rewardIcon(m[2]) + '" alt=""><b>' + esc(m[3] || '') + '</b><small>' + esc(m[2]) + (m[4] ? '（已滿）' : '') + '</small></div>';
    }).join('') + '</div>';
  }

  /* ---------- 輸入 ---------- */
  function onClick(e) {
    if (!B) return;
    var t = e.target, q = B.q;
    if (t.closest('.wqb-speed')) { B.speed = B.speed === 2 ? 1 : 2; var sb = $q('.wqb-speed'); sb.textContent = '×' + B.speed; sb.setAttribute('aria-pressed', B.speed === 2 ? 'true' : 'false'); return; }
    if (t.closest('.wqb-snd')) return sndToggle();
    if (t.closest('.wqb-pause') || t.closest('.wqb-flee')) return pause(true);
    if (t.closest('.wqb-skillbtn')) { if (!B.paused || B.teamOpen) team(!B.teamOpen); return; }
    if (B.teamOpen) {
      var tv = t.closest('.wqb-vs'), tf = t.closest('.wqb-face');
      if (tv || tf) { team(false); return tv ? useVocab(+tv.dataset.v) : useSkill(+tf.dataset.m); }
      if (t.closest('.wqb-teamx') || !t.closest('.wqb-team')) team(false);
      return;
    }
    if (t.closest('.wq-resume')) return pause(false);
    if (t.closest('.wq-flee')) return finish(null);
    if (t.closest('.wqb-bagbtn') || t.closest('.wqb-itembtn')) { if (!B.paused || B.bagOpen) bag(!B.bagOpen); return; }
    if (B.bagOpen) {
      var itb = t.closest('.wqb-item'); if (itb && !itb.disabled) return useItem(itb.dataset.k);
      if (t.closest('.wqb-bagx') || !t.closest('.wqb-bagbox')) bag(false);
      return;
    }
    if (B.paused) return;
    var qi = t.closest('.wqb-qi'); if (qi && !qi.disabled) return useItem(qi.dataset.k);
    if (B.def) {
      if (t.closest('.wqb-say')) return say(BY[B.def.id]);
      var d = t.closest('.wqb-defopt'); if (d && !d.disabled) defChoose(d);
      return;
    }
    var vs = t.closest('.wqb-vs'); if (vs) return useVocab(+vs.dataset.v);
    var f = t.closest('.wqb-face'); if (f) return useSkill(+f.dataset.m);
    if (t.closest('.wqb-say') && q) {
      var big = t.closest('.wqb-say').classList.contains('big');
      if (q.type === 'order') return say(sentText(q.id), q.tries > 0);
      return say(BY[q.id], t.closest('.wqb-say').classList.contains('slow') || (big ? false : q.tries > 0));
    }
    if (B.lock) return;
    var b = t.closest('.wqb-opt'); if (b && !b.disabled) return choose(b);
    b = t.closest('.wqb-tile'); if (b && !b.disabled) return tile(b);
    b = t.closest('.wqb-pair'); if (b && !b.disabled) return pairClick(b);
    b = t.closest('.wqb-chip'); if (b && !b.disabled) return chip(b);
  }
  function onKey(e) {
    if (!B || !$('wqBattle') || document.querySelector('dialog[open]')) return;
    if (B.bagOpen) { if (e.key === 'Escape') { e.preventDefault(); bag(false); } return; }
    if (B.teamOpen) { if (e.key === 'Escape') { e.preventDefault(); team(false); } return; }
    if (e.key === 'Escape') { e.preventDefault(); return pause(!B.paused); }
    if (B.paused) return;
    if (B.def) {
      if (/^[1-3]$/.test(e.key)) { var x = $q('.wqb-defopts').children[+e.key - 1]; if (x && !x.disabled) { e.preventDefault(); defChoose(x); } }
      return;
    }
    if (B.lock || !B.q) return;
    if (B.q.spell && /^[a-z]$/i.test(e.key)) {
      e.preventDefault();
      var c = e.key.toLowerCase(), tiles = $q('.wqb-tiles').children;
      var hit = Array.prototype.find.call(tiles, function (x) { return !x.disabled && x.dataset.c === c; });
      if (hit) tile(hit); else wrongLetter(null);
      return;
    }
    var kk = /^[1-4]$/.test(e.key) ? +e.key : /^[a-d]$/i.test(e.key) ? 'abcd'.indexOf(e.key.toLowerCase()) + 1 : 0;
    if (kk) { var o = $q('.wqb-opts') && $q('.wqb-opts').children[kk - 1]; if (o && !o.disabled) { e.preventDefault(); choose(o); } }
  }
  function onHide() { if (document.hidden && B && !B.ended) pause(true); }
  function pause(on) {
    if (!B || B.ended) return;
    if (on && B.bagOpen) bag(false);
    if (on && B.teamOpen) team(false);
    B.paused = on; Sfx.pause(on); $('wqPause').hidden = !on; $('wqBattle').classList.toggle('paused', on);
    if (on) { try { speechSynthesis.cancel(); } catch (e) { } $q('.wq-resume').focus(); }
    else { var f = B.def ? $q('.wqb-defopt:not([disabled])') : $q('.wqb-q button:not([disabled])'); if (f) f.focus({ preventScroll: true }); }
  }
  function teardown() {
    if (!B) return;
    ttLock(false);
    Sfx.focus('battle', false); Sfx.focus('listening-question', false); Sfx.duck(false);
    B.ended = true; cancelAnimationFrame(B.raf); clearTimeout(B.castT);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onHide);
    try { speechSynthesis.cancel(); } catch (e) { }
    Sfx.battle(false);
    var b = $('wqBattle'); if (b) b.remove();
  }

  /* ---------- 星辰迷宮：讀英文句子，選對的門往前走 ---------- */
  var MAZE_STEPS = 8;
  function mazeIds(n) { return (STAGES[n - 1] ? STAGES[n - 1].words : []).filter(hasSent); }
  function mazeReady(n) { return stars(n) > 0 && mazeIds(n).length >= MAZE_STEPS; }
  function maze(n) {
    if (B || !mazeReady(n)) return;
    var all = mazeIds(n), steps = byPriority(all).slice(0, MAZE_STEPS), i = 0, hearts = 3, tries = 0, ov = document.createElement('div');
    Sfx.focus('maze', true);
    ov.className = 'wq-study wq-maze'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '星辰迷宮 第 ' + n + ' 關');
    document.body.appendChild(ov);
    function close() { Sfx.focus('maze', false); document.removeEventListener('keydown', onEsc, true); ov.remove(); try { speechSynthesis.cancel(); } catch (e) { } render(); }
    function onEsc(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }
    document.addEventListener('keydown', onEsc, true);
    function frame(body) {
      ov.innerHTML = '<div class="wq-sheet"><header><b>✦ 星辰迷宮　第 ' + n + ' 關</b><small>讀英文句子，對照中文意思，選出正確的道路前進</small>' +
        '<span class="wq-hearts" aria-label="剩下 ' + hearts + ' 顆愛心">' + '❤'.repeat(hearts) + '<i>' + '♡'.repeat(3 - hearts) + '</i></span></header>' +
        '<div class="wq-route" aria-label="第 ' + Math.min(i + 1, steps.length) + ' / ' + steps.length + ' 步">' + steps.map(function (s, k) {
          return '<span class="nd ' + (k < i ? 'done' : k === i ? 'here' : '') + '">' + (k < i ? '<img src="assets/wq/star.png" alt="">' : k === i ? '<img class="hero" src="assets/wq/hero.png" alt="">' : '?') + '</span>';
        }).join('') + '<span class="nd goal"><img src="assets/wq/portal.png" alt=""></span></div>' +
        body + '</div>';
    }
    function step() {
      if (i >= steps.length) return win();
      var id = steps[i]; tries = 0;
      frame('<p class="wq-mz-line">' + clozeHtml(id) + '</p><p class="wq-mz-tr">' + esc(SENT[id][1]) + '</p><div class="wq-doors"><svg class="wq-fork" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true"><path d="M150 0 C150 20 50 18 50 40"/><path d="M150 0 L150 40"/><path d="M150 0 C150 20 250 18 250 40"/></svg>' +
        clozeOpts(id, 3, all).map(function (o) { return '<button class="wq-door" data-ok="' + (o.ok ? 1 : 0) + '"><span>?</span><b>' + esc(o.t) + '</b></button>'; }).join('') +
        '</div><footer><button class="wq-back">離開迷宮</button></footer>');
      ov.querySelector('.wq-door').focus();
    }
    ov.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('.wq-back') || t.closest('.wq-ok')) return close();
      if (t.closest('.wq-again')) { i = 0; hearts = 3; steps = byPriority(all).slice(0, MAZE_STEPS); return step(); }
      var d = t.closest('.wq-door'); if (!d || d.disabled) return;
      var id = steps[i];
      if (d.dataset.ok === '1') {
        d.classList.add('open'); d.querySelector('span').textContent = '★'; ov.querySelectorAll('.wq-door').forEach(function (x) { x.disabled = true; });
        var bl = ov.querySelector('.blank'); bl.textContent = sentWord(id); bl.classList.add('filled');
        if (!tries) record(id, 'cloze', true);
        say(sentText(id)); Sfx.play('card-rise');
        i++; setTimeout(step, 1500);
      } else {
        d.classList.add('dead'); d.disabled = true; d.querySelector('span').textContent = '✕';
        if (!tries) record(id, 'cloze', false);
        tries++; hearts--; Sfx.play('miss');
        ov.querySelector('.wq-hearts').innerHTML = '❤'.repeat(hearts) + '<i>' + '♡'.repeat(3 - hearts) + '</i>';
        if (hearts <= 0) setTimeout(lose, 700);
      }
    });
    function lose() {
      save();
      frame('<div class="wq-mz-end"><b>迷路了…</b><p>愛心用完了。看看單字卡，再挑戰一次吧！</p></div><footer><button class="wq-again">再走一次</button><button class="wq-ok">離開</button></footer>');
      Sfx.play('loss');
    }
    function win() {
      var p = prog(); p.maze = p.maze || {};
      var first = p.maze[n] !== today(), got = [];
      if (first) { // 每關每天第一次走出迷宮才有獎勵
        var coins = ttBoost(n * 20 + 40, ['wordCoin', 'lcoin']); A.coin.add(coins); got.push('金幣 +' + fmt(coins));
        if (hearts === 3) { S.inv.cry.s += 1; got.push('零失誤 小型星光水晶 ×1'); }
        p.maze[n] = today();
      }
      save(); Sfx.play('summon-complete');
      frame('<div class="wq-mz-end"><b>走出星辰迷宮了！</b><p>' + '❤'.repeat(hearts) + '　剩下 ' + hearts + ' 顆愛心</p>' +
        (got.length ? '<div class="wq-loot">' + got.map(function (g) { return '<span>✦ ' + esc(g) + '</span>'; }).join('') + '</div>' : '<p class="wq-mz-note">今天已經領過這關的迷宮獎勵，明天再來吧！</p>') +
        '</div><footer><button class="wq-again">再走一次</button><button class="wq-ok">完成</button></footer>');
    }
    step();
  }

  /* ---------- 結算 ---------- */
  function finish(won) {
    if (!B || B.ended) return;
    var R = B, opt = R.opt, acc = R.asked ? R.firstOk / R.asked : 0;
    var ps = prog(); ps.stat = ps.stat || { asked: 0, ok: 0, best: 0 }; // 玩家資料：累計首答正確率與最高連擊
    if (R.asked >= 20 && won !== null) { if (R.firstOk / R.asked >= .9) tsAdd('a20'); if (R.firstOk === R.asked) tsAdd('p20'); }
    ps.stat.asked += R.asked || 0; ps.stat.ok += R.firstOk || 0; ps.stat.best = Math.max(ps.stat.best, R.maxCombo || 0); noteCombo(R.maxCombo);
    teardown(); B = null;
    if (won === null) { save(); render(); return; } // 撤退：熟練度照常保存，沒有獎勵
    var starN = won ? 1 + Number(acc >= .8) + Number(R.maxCombo >= 10) : 0, rewards = [];
    if (won) {
      if (window.DailyTasks) window.DailyTasks.record('word', R.asked || 0);
      var coins = ttBoost(opt.lv * 30 + R.kills * opt.lv * 5, ['advCoin', 'lcoin']); // 稱號：單字冒險／學習金幣
      A.coin.add(coins); rewards.push('金幣 +' + fmt(coins));
      var xp = ttBoost(30 + opt.lv * 5, ['advXp', 'lexp', 'pexp']); plGain(xp); rewards.push('冒險者經驗 +' + xp);
      S.inv.cry.s += 2; rewards.push('小型星光水晶 ×2');
      if (opt.mat) rewards.push(MATS[opt.mat] + ' ×1');
      rewards.push(giveGift(bagDrop(), 1));
      if (opt.wq) {
        var arr = prog().stars, n = opt.wq - 1, before = arr[n] || 0;
        if (!before) rewards.push('首通 ' + giveGift('exp_m', 1));
        if (starN === 3 && before < 3) rewards.push('首次三星 ' + giveGift('enh', 2));
        arr[n] = Math.max(before, starN);
      }
      if (opt.onWin) opt.onWin({ stars: starN, rewards: rewards });
    }
    save();
    window.AM.sting(won ? 'victory' : 'loss', 3);
    result(R, won, starN, acc, rewards);
  }
  function result(R, won, starN, acc, rewards) {
    var opt = R.opt, ov = document.createElement('dialog');
    var next = !won ? 0 : opt.wq ? (STAGES[opt.wq] && opt.wq !== 20 && unlocked(opt.wq + 1) ? opt.wq + 1 : 0) : 0;
    ov.className = 'wq-result'; ov.setAttribute('aria-labelledby', 'wqResT');
    ov.innerHTML = '<div class="wq-sheet"><h2 id="wqResT">' + (won ? '戰鬥勝利' : '戰鬥失敗') + '</h2><p class="wq-stage">' + esc(opt.name) + '</p>' +
      (won ? '<div class="wq-rstars" role="img" aria-label="' + starN + ' 星">' + [0, 1, 2].map(function (i) { return '<img class="' + (i < starN ? '' : 'dim') + '" src="assets/cg/star-gold.webp?v=2" alt="">'; }).join('') + '</div>' +
        '<ul class="wq-goals"><li class="ok">★ 通關</li><li class="' + (acc >= .8 ? 'ok' : '') + '">★ 首答正確率 ' + Math.round(acc * 100) + '%（≥80%）</li><li class="' + (R.maxCombo >= 10 ? 'ok' : '') + '">★ 最大 Combo ' + R.maxCombo + '（≥10）</li></ul>'
        : '<p>生命值歸零了。先複習下面的單字，再挑戰一次吧！</p>') +
      '<p class="wq-sum">作答 <b>' + R.asked + '</b> 題　首答正確 <b>' + R.firstOk + '</b> 題　熟練度提升 <b>' + R.lvUp + '</b> 級　發動技能 <b>' + R.casts + '</b> 次' + (R.defs ? '　魔法防禦 <b>' + R.blocked + ' / ' + R.defs + '</b>' : '') + '</p>' +
      (rewards.length ? '<div class="wq-loot"><p class="wq-loot-t"><span>通關獎勵</span></p>' + rewardCards(rewards) + '</div>' : '') +
      (won ? '<div class="wq-chest"><button class="wq-chest-open"><img src="assets/wq/chest2.png" alt="尚未打開的寶箱"><span><b>魔法寶箱</b><small>完成 5 組英中配對就能打開</small></span></button></div>' : '') +
      (R.wrong.length ? '<h3>錯題（' + R.wrong.length + '）</h3><div class="wq-wrong">' + R.wrong.map(function (id) {
        var w = BY[id]; return '<button data-id="' + id + '">🔊 <b>' + esc(labelOf(id)) + '</b> ' + esc(zhOf(w)) + '</button>';
      }).join('') + '</div><div class="wq-review" hidden></div>' : (won && R.asked ? '<p class="wq-perfect">全部第一次就答對，太厲害了！</p>' : '')) +
      '<footer>' + (R.wrong.length ? '<button class="wq-rv">錯題複習</button>' : '') +
      (won ? '' : '<button class="wq-retry">重新挑戰</button>') + (next ? '<button class="wq-next">下一關 ›</button>' : '') +
      '<button class="wq-ok">確定</button></footer></div>';
    ov.addEventListener('click', function (e) {
      var t = e.target, b = t.closest('.wq-wrong button');
      if (b) return say(BY[b.dataset.id]);
      if (t.closest('.wq-chest-open')) return chest(ov, R);
      if (t.closest('.wq-rv')) return review(ov, R.wrong.slice());
      if (t.closest('.wq-retry')) { ov.close(); return startBattle(opt); }
      if (t.closest('.wq-next')) { ov.close(); return study(next); }
      if (t.closest('.wq-ok')) ov.close();
    });
    ov.addEventListener('close', function () { ov.remove(); render(); });
    document.body.appendChild(ov); ov.showModal();
  }
  /* 魔法寶箱：從這場的單字挑 5 個（答錯的優先），英文和中文配對，全部配完打開寶箱。一場勝利只能開一次 */
  function chest(ov, R) {
    Sfx.focus('chest-game', true);
    ov.addEventListener('close', function () { Sfx.focus('chest-game', false); }, {once:true});
    var box = ov.querySelector('.wq-chest');
    var ids = R.wrong.slice(0, 5); byPriority(R.words).forEach(function (id) { if (ids.length < 5 && ids.indexOf(id) < 0) ids.push(id); });
    var lv = R.opt.lv, sel = null, done = 0, slips = 0;
    var en = shuffle(ids.slice()), zh = shuffle(ids.slice());
    box.innerHTML = '<p class="wq-chest-tip">先點英文，再點對應的中文</p><div class="wq-match"><div>' +
      en.map(function (id) { return '<button data-id="' + id + '" data-side="en">' + esc(BY[id].en) + '</button>'; }).join('') + '</div><div>' +
      zh.map(function (id) { return '<button data-id="' + id + '" data-side="zh">' + esc(zhOf(BY[id])) + '</button>'; }).join('') + '</div></div>';
    box.querySelectorAll('.wq-match button').forEach(function (b) {
      b.onclick = function () {
        if (b.disabled) return;
        if (b.dataset.side === 'en') {
          if (sel) sel.classList.remove('sel'); sel = b; b.classList.add('sel'); say(BY[b.dataset.id]); return;
        }
        if (!sel) { b.classList.remove('bounce'); void b.offsetWidth; b.classList.add('bounce'); return; }
        if (b.dataset.id === sel.dataset.id) {
          [b, sel].forEach(function (x) { x.disabled = true; x.classList.remove('sel'); x.classList.add('paired'); });
          pairLine(box.querySelector('.wq-match'), sel, b); sel = null; done++; Sfx.play('match', 0, false, done);
          if (done === ids.length) open();
        } else { slips++; Sfx.play('miss'); b.classList.remove('bounce'); void b.offsetWidth; b.classList.add('bounce'); }
      };
    });
    function open() {
      Sfx.focus('chest-game', false);
      var coins = ttBoost(lv * 15, ['wordCoin', 'lcoin']), got = ['金幣 +' + fmt(coins)];
      A.coin.add(coins);
      if (!slips) { S.inv.cry.s += 1; got.push('完美配對 小型星光水晶 ×1'); }
      got.push(giveGift(bagDrop(), 1));
      save();
      setTimeout(function () {
        box.innerHTML = '<div class="wq-chest-anim"><i class="rays"></i><img src="assets/cg/res-chest.png" alt=""></div>';
        window.AM.sting('reward', 1.5); Sfx.play('reveal-sr');
        setTimeout(function () {
          box.innerHTML = '<div class="wq-chest-done"><div class="wq-chest-pic"><i class="rays"></i><img src="assets/cg/res-chest.png" alt=""></div><div><b>寶箱打開了！</b>' +
            rewardCards(got) + (slips ? '<small>配錯 ' + slips + ' 次，全部配對正確可以多拿水晶</small>' : '') + '</div></div>';
        }, 1000);
      }, 450);
    }
    var first = box.querySelector('.wq-match button'); if (first) first.focus();
  }
  function review(ov, list) { // 錯題複習：逐字練習（不計熟練度、沒有獎勵）
    Sfx.focus('review-game', true);
    ov.addEventListener('close', function () { Sfx.focus('review-game', false); }, {once:true});
    var box = ov.querySelector('.wq-review'), i = 0;
    ov.querySelector('.wq-rv').hidden = true; box.hidden = false;
    function show() {
      if (i >= list.length) { Sfx.focus('review-game', false); box.innerHTML = '<p class="wq-perfect">複習完成 ✓　下次出題會優先練習這些字。</p>'; return; }
      var id = list[i], w = BY[id], ask, opts;
      ask = '<b>' + esc(zhOf(w)) + '</b>（' + esc(posOf(w)) + '）是哪一個？';
      opts = [{ t: w.en, ok: true }].concat(shuffle(BANK.filter(function (x) { return x.lv === w.lv && x.id !== id && x.en !== w.en; })).slice(0, 3).map(function (x) { return { t: x.en }; }));
      box.innerHTML = '<p>' + (i + 1) + ' / ' + list.length + '　' + ask + '</p><div class="wq-ropts">' +
        shuffle(opts).map(function (x) { return '<button data-ok="' + (x.ok ? 1 : 0) + '">' + esc(x.t) + '</button>'; }).join('') + '</div>';
      box.querySelectorAll('button').forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.ok === '1') { b.classList.add('right'); say(w); i++; setTimeout(show, 900); }
          else { b.classList.add('wrong'); b.disabled = true; }
        };
      });
    }
    show();
  }

  function profile() { // 玩家資料視窗用：直接讀存檔，不需要先開過卡牌遊戲
    var p = {}; try { p = JSON.parse(localStorage.getItem(key('prog')) || 'null') || {}; } catch (e) { }
    var wq = p.wq || {}, st = wq.stars || [], stat = wq.stat || {};
    return { cleared: st.filter(function (n) { return n > 0; }).length, stageTotal: STAGES.length,
      stars: st.reduce(function (a, n) { return a + (n || 0); }, 0), starMax: STAGES.length * 3,
      asked: stat.asked || 0, ok: stat.ok || 0, best: stat.best || 0 };
  }
  /* ---------- GM 遊戲設定：教材（單字、例句、關卡單字表）與題庫（題型設定） ---------- */
  var WB = null, QZ = { waves: null, counts: null };
  function wbSnap() {
    if (WB) return;
    WB = { words: {}, order: BANK.map(function (w) { return w.id; }), stages: STAGES.map(function (s) { return s.words.slice(); }), sent: JSON.parse(JSON.stringify(SENT)),
      mix: MIX.slice(), mult: JSON.parse(JSON.stringify(TYPE_MULT)),
      waves: WORD_WAVES.slice(0, 4).map(function (w) { return [].concat(w[0]); }), counts: WORD_WAVES.map(function (w) { return w[2]; }) };
    BANK.forEach(function (w) { WB.words[w.id] = { en: w.en, ans: w.ans, spell: w.spell, s: JSON.parse(JSON.stringify(w.s)), lv: w.lv }; });
  }
  var Q_TYPES = ['e2z', 'z2e', 'listen', 'spell', 'shoot', 'phantom', 'pairs', 'fix', 'cloze', 'order'];
  function cleanStr(x, n) { return String(x == null ? '' : x).replace(/[<>]/g, '').trim().slice(0, n); }
  function cleanS(s) {
    if (!Array.isArray(s) || !s.length) return null;
    var o = s.slice(0, 6).filter(function (x) { return Array.isArray(x) && /^[a-z\/]{1,12}$/.test(x[0]) && cleanStr(x[1], 40); }).map(function (x) { return [x[0], cleanStr(x[1], 40)]; });
    return o.length ? o : null;
  }
  function cleanSent(v) { return Array.isArray(v) && /\[[^\]]+\]/.test(v[0]) ? [cleanStr(v[0], 160), cleanStr(v[1], 80)] : null; }
  function wordApply(c) {
    wbSnap(); c = c || {};
    var W = c.words || {}, Q = c.quiz || {}, ed = W.edit || {};
    for (var i = BANK.length - 1; i >= 0; i--) if (!WB.words[BANK[i].id]) { delete BY[BANK[i].id]; BANK.splice(i, 1); } // 拿掉上次新增的單字
    BANK.forEach(function (w) {
      var b = WB.words[w.id], e = ed[w.id] || {};
      w.en = cleanStr(e.en, 40) || b.en; w.ans = cleanStr(e.ans, 40) || b.ans; w.spell = typeof e.spell === 'boolean' ? e.spell : b.spell;
      w.s = cleanS(e.s) || JSON.parse(JSON.stringify(b.s)); w.off = e.off === true;
    });
    (Array.isArray(W.add) ? W.add : []).forEach(function (a) {
      if (!a || !/^c\d{1,5}$/.test(a.id) || BY[a.id]) return;
      var en = cleanStr(a.en, 40); if (!en) return;
      var w = { id: a.id, lv: a.lv === 'junior' ? 'junior' : 'elem', en: en, ans: cleanStr(a.ans, 40) || en, spell: a.spell !== false && /^[A-Za-z]+$/.test(cleanStr(a.ans, 40) || en),
        s: cleanS(a.s) || [['n', '（還沒有中文）']], off: a.off === true, custom: true };
      BANK.push(w); BY[w.id] = w;
    });
    STAGES.forEach(function (s, i) {
      var ov = (W.stages || {})[s.stage], base = WB.stages[i];
      var ids = Array.isArray(ov) ? ov.filter(function (id, j, L) { return BY[id] && L.indexOf(id) === j; }) : base.slice();
      ids = ids.filter(function (id) { return !BY[id].off; });
      if (ids.length < 4) ids = base.filter(function (id) { return !BY[id].off; }); // 太少字沒辦法出題：用原本的單字表
      s.words = ids.slice(0, 40);
    });
    Object.keys(SENT).forEach(function (k) { delete SENT[k]; });
    Object.keys(WB.sent).forEach(function (k) { SENT[k] = WB.sent[k].slice(); });
    Object.keys(W.sent || {}).forEach(function (id) { var v = W.sent[id]; if (v === null) delete SENT[id]; else if ((v = cleanSent(v))) SENT[id] = v; });
    var mix = Array.isArray(Q.mix) ? Q.mix.filter(function (t) { return Q_TYPES.indexOf(t) >= 0; }) : [];
    MIX.length = 0; (mix.length ? mix : WB.mix).forEach(function (t) { MIX.push(t); });
    Object.keys(TYPE_MULT).forEach(function (k) { delete TYPE_MULT[k]; });
    Object.keys(WB.mult).forEach(function (k) { TYPE_MULT[k] = WB.mult[k]; });
    Object.keys(Q.mult || {}).forEach(function (k) { var v = +Q.mult[k]; if (Q_TYPES.indexOf(k) >= 0 && v >= .5 && v <= 5) TYPE_MULT[k] = v; });
    QZ.waves = Array.isArray(Q.waves) && Q.waves.length === 4 && Q.waves.every(function (w) { return Array.isArray(w) && w.length && w.every(function (t) { return Q_TYPES.indexOf(t) >= 0; }); }) ? Q.waves.map(function (w) { return w.slice(0, 3); }) : null;
    QZ.counts = Array.isArray(Q.counts) && Q.counts.length === 5 && Q.counts.every(function (n) { return n >= 2 && n <= 20; }) ? Q.counts.map(Math.round) : null;
  }
  function wordBase() { // GM 管理中心：原本的教材和題庫
    wbSnap();
    return JSON.parse(JSON.stringify({
      words: WB.order.map(function (id) { var w = WB.words[id], st = -1; WB.stages.forEach(function (s, i) { if (s.indexOf(id) >= 0) st = STAGES[i].stage; }); return { id: id, lv: w.lv, en: w.en, ans: w.ans, spell: w.spell, s: w.s, stage: st }; }),
      stages: STAGES.map(function (s, i) { return { stage: s.stage, lv: s.lv, terms: s.terms, words: WB.stages[i] }; }), sent: WB.sent,
      quiz: { types: Q_TYPES.map(function (t) { return { k: t, name: TYPE_NAME[t], bit: !!BIT[t] }; }), mix: WB.mix, mult: WB.mult, waves: WB.waves, counts: WB.counts },
      pos: POSZ, lvName: LV_NAME
    }));
  }
  function levelOf(r, id) { // 學習紀錄：用玩家的紀錄算熟練度（和 level() 同一套規則）
    var w = BY[id]; if (!r || !r.f || !w) return 0;
    var lv = r.f & 3 ? 1 : 0;
    if ((r.f & 3) === 3) lv = 2;
    if (lv === 2 && r.f & 4) lv = 3;
    if (lv === 3 && (r.f & 8 || !w.spell)) lv = 4;
    if (lv === 4 && (r.d || []).length >= 2 && r.ok >= 3) lv = 5;
    return lv;
  }

  /* ---------- GM 遊戲設定：答題戰鬥數值、章節名稱、怪物名稱與圖片（由 applyGameCfg 呼叫） ---------- */
  var WQ_BASE = null;
  function wqClone(o) { return JSON.parse(JSON.stringify(o)); }
  function wqSnap() {
    if (WQ_BASE) return;
    WQ_BASE = { rankW: RANK_W.slice(), rankCd: RANK_CD.slice(), rankHit: RANK_HIT.slice(), wqc: wqClone(WQC), ch: CHAPTERS.map(function (c) { return c.name; }),
      foes: wqClone(CH_FOES), word: wqClone(WORD_WAVES), monArt: wqClone(MON_ART) };
  }
  function wqFill(dst, src) { dst.length = 0; src.forEach(function (x) { dst.push(wqClone(x)); }); }
  function cfgApply(c, baseMon) {
    wqSnap(); c = c || {};
    var b = (c.battle || {}).wq || {}, st = c.stages || {}, mo = c.monsters || {}, rn = mo.rename || {}, ar = mo.art || {};
    [['rankW', RANK_W], ['rankCd', RANK_CD], ['rankHit', RANK_HIT]].forEach(function (x) { WQ_BASE[x[0]].forEach(function (d, i) { var v = b[x[0]] && +b[x[0]][i]; x[1][i] = v > 0 ? v : d; }); });
    WQC.power = Array.isArray(b.power) && b.power.length === 2 && b.power.every(function (x) { return +x >= 0; }) ? b.power.map(Number) : WQ_BASE.wqc.power.slice();
    WQC.atk = Array.isArray(b.atk) && b.atk.length === 2 && b.atk.every(function (x) { return +x >= 0; }) ? b.atk.map(Number) : WQ_BASE.wqc.atk.slice();
    WQC.comboStep = +b.comboStep >= 0 && b.comboStep !== undefined && b.comboStep !== '' ? +b.comboStep : WQ_BASE.wqc.comboStep;
    WQC.comboMax = +b.comboMax >= 1 ? +b.comboMax : WQ_BASE.wqc.comboMax;
    CHAPTERS.forEach(function (ch, i) { var o = (st.wqCh || {})[i]; ch.name = o && o.name ? String(o.name).replace(/[<>]/g, '') : WQ_BASE.ch[i]; });
    Object.keys(CH_FOES).forEach(function (k) { delete CH_FOES[k]; });
    Object.keys(WQ_BASE.foes).forEach(function (k) {
      CH_FOES[k] = wqClone(WQ_BASE.foes[k]).map(function (f) {
        var names = f.slice(0, -1), key = names.map(function (n) { return ar[n]; }).filter(Boolean)[0];
        return names.map(function (n) { return rn[n] || n; }).concat([key || f[f.length - 1]]);
      });
    });
    [[WORD_WAVES, WQ_BASE.word]].forEach(function (p) {
      wqFill(p[0], p[1]);
      p[0].forEach(function (w) { w[1].forEach(function (e) { if (ar[e[0]]) e[1] = ar[e[0]]; if (rn[e[0]]) e[0] = rn[e[0]]; }); });
    });
    Object.keys(WQ_BASE.monArt).forEach(function (el) { MON_ART[el] = (baseMon && ar[baseMon[el]]) || WQ_BASE.monArt[el]; });
    wordApply(c);
  }
  function cfgBase() { wqSnap(); return wqClone({ wq: { rankW: WQ_BASE.rankW, rankCd: WQ_BASE.rankCd, rankHit: WQ_BASE.rankHit, power: WQ_BASE.wqc.power, atk: WQ_BASE.wqc.atk, comboStep: WQ_BASE.wqc.comboStep, comboMax: WQ_BASE.wqc.comboMax },
    ch: WQ_BASE.ch, foes: WQ_BASE.foes, word: WQ_BASE.word, monArt: WQ_BASE.monArt }); }

  return { record: record, mbGet: mbGet, mbStep: mbStep, mbAdd: mbAdd, mbDays: MB_DAYS, pic: function (ans) { return PIC[ans] ? { src: picSrc(ans), emoji: PIC[ans] } : null; }, stars: stars, unlocked: unlocked, profile: profile, page: page, fit: fitWq, select: select, openBox: openBox, help: helpBox, study: study, maze: maze, start: start, level: level, chapter: chapter, world: worldMap, active: function () { return !!B; }, cfgApply: cfgApply, cfgBase: cfgBase, wordBase: wordBase, levelOf: levelOf,
    wordNow: function () { return { stages: STAGES.map(function (s) { return s.words.slice(); }), bank: BANK.length, mix: MIX.slice(), mult: JSON.parse(JSON.stringify(TYPE_MULT)), qz: JSON.parse(JSON.stringify(QZ)), waves: wordWaves(1).map(function (w) { return [w[0], w[2]]; }) }; },
    cfgNow: function () { return wqClone({ rankW: RANK_W, rankCd: RANK_CD, rankHit: RANK_HIT, wqc: WQC, ch: CHAPTERS.map(function (c) { return c.name; }), foes: CH_FOES, word: WORD_WAVES, monArt: MON_ART }); } };
})();
/*@end*/
return WQ;
};
