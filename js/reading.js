/* 閱讀探索｜魔法圖書館
 * 篇章：reading-data.js 的 window.ZREAD（Boyo Reading elementary 40 課，初階）＋ GM／教師在「閱讀管理」新增的文章（readArts 載入）。
 * GM 可以把內建篇章下架、改獎勵和適用年級（ov）；教師的文章只發給自己負責的班級（雲端過濾）。
 * 每篇流程：① 認識重點單字 → ② 故事閱讀（分段、朗讀、中文）→ ③ 5W1H 閱讀探索 → ④ 閱讀理解挑戰（選擇、是非、填空、句子排序）
 *          → ⑤ 錯題訂正（回到課文找答案）→ ⑥ 冒險結算。
 * 星數：⭐ 完成閱讀及測驗　⭐⭐ 測驗 80 分以上　⭐⭐⭐ 第一次作答就全部正確。
 * 第六階段：課文朗讀挑戰（不錄音）、新題型（故事排序、克漏字、句意配對）、我的書房（書架、閱讀護照）、班級共讀。
 * 紀錄：zodiac_read_<帳號>（會跟著存檔上傳）。首通／三星／累積星數獎勵：雲端模式由雲端（readClaim、readMile）核對後發放。
 */
(function () {
  'use strict';
  function A() { return window.ASTRA; }
  function ZL() { return window.ZLearn || {}; }
  function user() { return A() && A().user ? A().user() : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function toast(t) { if (A() && A().toast) A().toast(t); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function say(t) { if (ZL().say) ZL().say(t); }
  var RATE = [['slow', '慢', .65], ['normal', '正常', .9], ['fast', '快', 1.1]];
  function rate() { var k = localStorage.getItem('astra_readrate'); return RATE.filter(function (r) { return r[0] === k; })[0] || RATE[1]; } // 語速設定只存在這台裝置
  var TTS = { on: false, i: 0 };
  function voice(u) { try { if (window.ZVoice) ZVoice.apply(u); } catch (e) { } } // 好聽的發音（learning.js：沒有自己選就挑最自然的聲音）
  function vName(v) { var n = String(v.name).replace(/^Microsoft |^Google /, '').replace(/ Online \(Natural\)/, '').replace(/ - English.*| \(.*\)$/, ''), L = /GB/i.test(v.lang) ? '英' : /AU/i.test(v.lang) ? '澳' : /US/i.test(v.lang) ? '美' : /IN/i.test(v.lang) ? '印' : /CA/i.test(v.lang) ? '加' : ''; return n + (L ? '（' + L + '）' : ''); }
  function voiceSel() { // 朗讀聲音（存在「我的學習 → 發音練習」的同一個設定）
    var L = window.ZVoice ? ZVoice.list().slice(0, 14) : [], cur = ZL().voiceKey ? ZL().voiceKey() : '', b = window.ZVoice && ZVoice.best();
    if (!L.length) return '';
    if (cur && !L.some(function (v) { return v.name + '|' + v.lang === cur; })) cur = '';
    return '<label class="zr-vsel" title="朗讀的聲音">🗣️<select data-voice aria-label="朗讀的聲音"><option value="">✨ 自動' + (b ? '：' + esc(vName(b)) : '') + '</option>' + L.map(function (v) { var k = v.name + '|' + v.lang; return '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + (ZVoice.good(v) ? '⭐ ' : '') + esc(vName(v)) + '</option>'; }).join('') + '</select></label>';
  }
  try { if (window.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', function () { var b = document.querySelector('#zrOv [data-voice]'); if (b && b.options.length < 2 && isOpen()) paint(); }); } catch (e) { }
  function speak(t, end, r) { // 用選好的語速唸一段；end：唸完（或被停止）之後
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { toast('這個瀏覽器不支援語音播放'); return false; }
    try { var u = new SpeechSynthesisUtterance(String(t).replace(/\(.*?\)/g, '')); u.lang = 'en-US'; u.rate = r || rate()[2]; voice(u); if (end) { u.onend = end; u.onerror = end; } speechSynthesis.speak(u); return true; } catch (e) { return false; }
  }
  function ttsStop() { TTS.on = false; try { speechSynthesis.cancel(); } catch (e) { } ttsMark(-1); }
  function ttsMark(i) { document.querySelectorAll('#zrOv .zr-seg').forEach(function (el, k) { el.classList.toggle('speak', k === i); }); var b = document.querySelector('#zrOv [data-rall]'); if (b) b.textContent = i >= 0 ? '⏹ 停止朗讀' : '🔊 朗讀全文'; if (i >= 0) { var el = document.querySelectorAll('#zrOv .zr-seg')[i]; if (el && el.scrollIntoView) try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { } } }
  function ttsAll() { // 朗讀已經打開的段落，一段一段標亮
    if (TTS.on) return ttsStop();
    var S = V.S, a = S && art(S.id); if (!a) return;
    var G = segs(a).slice(0, Math.min(S.seg, segs(a).length)), tk = {}; try { speechSynthesis.cancel(); } catch (e) { }
    TTS = { on: true, i: 0, tk: tk };
    var go = function () {
      if (!TTS.on || TTS.tk !== tk || V.S !== S) return;
      if (TTS.i >= G.length) return ttsStop();
      ttsMark(TTS.i); var i = TTS.i;
      if (!speak(G[i].map(function (j) { return a.tr[j][1]; }).join(' '), function () { if (TTS.tk === tk && TTS.i === i) { TTS.i++; go(); } })) ttsStop();
    };
    go();
  }
  /* 跟讀：瀏覽器的語音辨識只回傳辨識出來的文字，用文字打分數；不錄音、不存聲音 */
  var SH = null;
  function shOK() { return !!(ZL().srOK && ZL().srOK() && ZL().scoreSent); }
  function shStop() { if (SH && SH.r) try { SH.r.abort(); } catch (e) { } SH = null; }
  function shadow(i, btn) {
    var S = V.S, a = S && art(S.id); if (!a || !shOK()) return;
    if (SH) { var was = SH.i; shStop(); paint(); if (was === i) return; }
    ttsStop();
    var en = segs(a)[i].map(function (j) { return a.tr[j][1]; }).join(' '), SRc = window.SpeechRecognition || window.webkitSpeechRecognition, r;
    try { r = new SRc(); } catch (e) { return toast('這個瀏覽器不能使用語音辨識'); }
    r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 4; r.continuous = false;
    SH = { i: i, r: r }; btn.classList.add('rec'); btn.textContent = '🎙️'; btn.setAttribute('aria-label', '聽你唸中…再按一次停止');
    r.onresult = function (e) {
      var alts = []; for (var k = 0; k < e.results.length; k++) for (var m = 0; m < e.results[k].length; m++) alts.push(e.results[k][m].transcript);
      var res = ZL().scoreSent(en, alts.length ? alts : ['']);
      if (V.S === S) { S.sh = S.sh || {}; S.sh[i] = { sc: res.score, hit: res.hit }; }
    };
    r.onerror = function (e) { if (e && e.error === 'not-allowed') toast('需要允許使用麥克風才能跟讀（不會錄音）'); else if (e && e.error === 'no-speech') toast('沒有聽到聲音，再試一次'); };
    r.onend = function () { if (SH && SH.r === r) SH = null; if (V.S === S && isOpen()) paint(); };
    try { r.start(); } catch (e) { SH = null; toast('語音辨識無法啟動'); }
  }
  function shHtml(en, R) { // 跟讀結果：唸到的字綠色、沒聽到的字灰色
    if (!R) return '';
    var ws = String(en).split(/\s+/).filter(String), k = 0, tw = [];
    var out = ws.map(function (w) { var t = w.toLowerCase().replace(/[^a-z0-9']/g, ''); if (!t) return esc(w); var on = R.hit ? R.hit[k] : false; k++; return '<i class="' + (on ? 'on' : '') + '">' + esc(w) + '</i>'; }).join(' ');
    return '<div class="zr-shr"><b class="' + (R.sc >= 80 ? 'good' : R.sc >= 60 ? 'ok' : '') + '">🎤 ' + R.sc + ' 分</b><span>' + (R.sc >= 90 ? '唸得非常好！' : R.sc >= 75 ? '唸得不錯！' : R.sc >= 60 ? '還可以，再唸清楚一點' : '先按 🔊 聽一次再跟著唸') + '</span><p>' + out + '</p></div>';
  }
  function cloudOn() { return ZL().cloudOn ? ZL().cloudOn() : false; }
  var UI = 'assets/read/ui/';

  /* ---------- 設定 ---------- */
  // 難度：[簡稱, 名稱, 題數, 文章長度, 學習重點]
  var LV = { 1: ['初階', '初階閱讀', 5, '20～50 字', '基礎單字、簡單句型', 'Starter'], 2: ['基礎', '基礎閱讀', 8, '50～100 字', '人物、時間、地點', 'Basic'], 3: ['中階', '中階閱讀', 10, '100～200 字', '5W1H、文章理解', 'Intermediate'], 4: ['進階', '進階閱讀', 15, '200～350 字', '文法、推論、主旨', 'Advanced'], 5: ['大師', '大師閱讀', 20, '350～500 字', '綜合閱讀能力', 'Master'] };
  var TABS = [['1', '初階閱讀', [1]], ['2', '基礎閱讀', [2]], ['3', '進階閱讀', [3, 4, 5]], ['wrong', '我的書房']];
  var RW = { first: [100, 30], three: [50, 20] }; // [金幣, 冒險經驗值]：第一次完成、第一次三星
  var MILE = [ // 累積閱讀星數獎勵：[星數, 說明, 寄到信箱的獎勵, 稱號]
    [10, '星鑽 ×5', [{ k: 'starGem', n: 5 }]],
    [30, '閱讀寶箱：金幣 300、星鑽 10', [{ k: 'starCoin', n: 300 }, { k: 'starGem', n: 10 }]],
    [60, '經驗書（中）×3', [{ k: 'exp_m', n: 3 }]],
    [90, '限定稱號「魔法圖書館員」、星鑽 20', [{ k: 'starGem', n: 20 }], 't_lib'],
    [120, '經驗書（大）×2、星鑽 30', [{ k: 'exp_l', n: 2 }, { k: 'starGem', n: 30 }]]
  ];
  var STEPS = [['📚', '認識單字'], ['📖', '故事閱讀'], ['🔍', '5W1H 探索'], ['✏️', '閱讀挑戰'], ['📕', '錯題訂正'], ['🏆', '冒險結算']];
  var W5 = { Who: ['WHO', '誰', '#7c3aed'], What: ['WHAT', '什麼', '#2563eb'], Where: ['WHERE', '哪裡', '#059669'], When: ['WHEN', '何時', '#d97706'], Why: ['WHY', '為什麼', '#db2777'], How: ['HOW', '如何', '#0891b2'] };
  var QT = { mc: '選擇題', tf: '是非題', fill: '填空題', order: '句子排序', seq: '故事排序', cloze: '克漏字', match: '句意配對' };
  /* 和雲端 GAS 相同的規則（題型設定、閱讀護照、朗讀完成門檻） */
  var RD_QT = ['tf', 'fill', 'order', 'seq', 'cloze', 'match']; // 系統從課文自動出的題型（GM 可以每篇選要哪幾種；選擇題一定有）
  function rdQt(x) { if (!Array.isArray(x)) return RD_QT.slice(); var o = RD_QT.filter(function (k) { return x.indexOf(k) >= 0; }); return o.length ? o : RD_QT.slice(); }
  var RD_TH = 'AFSFADFFFSAFFSFHAFDHFFDAHFSHHFFHHFHDDSSS'; // 閱讀護照：內建第 n 課的主題＝第 n 個字
  var RP_TH = [['A', '🐾', '動物寵物'], ['F', '🏠', '家人家庭'], ['S', '🎒', '學校朋友'], ['H', '🎨', '興趣嗜好'], ['D', '🍎', '食物健康'], ['N', '🔬', '自然科學'], ['W', '🌏', '世界文化'], ['X', '📚', '綜合閱讀']];
  var RP_PER = 5; // 閱讀護照：同一個主題讀完 5 篇集滿一頁
  var RP_PG = [[{ k: 'starCoin', n: 100 }], [{ k: 'starCoin', n: 150 }, { k: 'starGem', n: 2 }], [{ k: 'starCoin', n: 200 }, { k: 'starGem', n: 3 }], [{ k: 'starCoin', n: 300 }, { k: 'starGem', n: 5 }]]; // 第 1～4 頁集滿的獎勵
  function rpTh(id, th) { var m = /^b(\d+)$/.exec(String(id)); if (m && +m[1] >= 1 && +m[1] <= RD_TH.length) return RD_TH.charAt(+m[1] - 1); return RP_TH.some(function (x) { return x[0] === th; }) ? th : 'X'; }
  var RA_PASS = 0.6; // 課文朗讀：「辨識成功」加「部分辨識」的句子達到 60% 就算完成

  /* ---------- 篇章 ---------- */
  var extra = [], OV = {}; // GM／教師新增的文章、內建篇章的設定（上架、獎勵、適用年級）
  var _arts = null;
  function custom(x) { // 雲端的文章格式 → 遊戲用的格式（英文、中文一句一句對應）
    var tr = (x.tr || []).filter(function (t) { return t && t[1]; });
    return { id: String(x.id), n: 0, lv: Math.max(1, Math.min(5, +x.lv || 1)), t: x.t || '', zt: x.zt || '', p: tr.map(function (t) { return t[1]; }).join(' '), tz: tr.map(function (t) { return t[0]; }).join(''),
      v: x.v || [], q: x.q || [], tr: tr, g: '', w: x.w || [], c: x.c || '', gr: x.gr || '', rw: x.rw || null, qt: x.qt || null, th: rpTh(x.id, x.th), custom: 1 };
  }
  function arts() {
    if (_arts) return _arts.list;
    var list = (window.ZREAD || []).map(function (u) { var id = 'b' + u.n, o = OV[id] || {}; return o.on === false ? null : { id: id, n: u.n, lv: u.lv || 1, t: u.t, zt: u.zt, p: u.p, tz: u.tz, v: u.v || [], q: u.q || [], tr: u.tr || [], g: u.g || '', w: u.w || [], c: u.c || '', gr: o.gr || '', rw: o.rw || null, qt: o.qt || null, th: rpTh(id) }; }).filter(Boolean).concat(extra);
    _arts = { list: list, m: {} }; list.forEach(function (a) { _arts.m[a.id] = a; });
    return list;
  }
  function rwOf(a) { return a && a.rw && a.rw.first ? a.rw : RW; } // 這一篇的獎勵（GM 可以改）
  function setData(j) { extra = (j.arts || []).map(custom).filter(function (a) { return a.tr.length && a.q.length; }); OV = j.ov || {}; _arts = null; }
  function ckey() { return 'astra_readarts_' + user(); } // 不用 zodiac_ 開頭：不跟著存檔上傳
  function loadArts() { // 讀 GM／教師上架的文章；先用這台裝置上次的資料，背景更新
    var c = jget(ckey()); if (c && !_loaded) setData(c);
    var p = cloudOn() && A().cloud.api ? A().cloud.api('readArts', {}) : window.ZC && ZC.local ? Promise.resolve(ZC.local({ action: 'readArts', username: user() })) : Promise.resolve(null);
    return p.then(function (j) {
      if (!j || !j.success) return; var was = JSON.stringify([extra.map(function (a) { return a.id + a.zt + a.lv; }), OV]);
      setData(j); jset(ckey(), { arts: j.arts, ov: j.ov }); _loaded = 1;
      if (V.want && art(V.want) && isOpen() && !V.S) { var w = art(V.want); V.want = ''; V.tab = TABS.filter(function (t) { return inTab(w, t[0]); })[0][0]; V.sel = w.id; return paint(); }
      if (was !== JSON.stringify([extra.map(function (a) { return a.id + a.zt + a.lv; }), OV]) && isOpen() && !V.S) paint();
    }).catch(function () { });
  }
  var _loaded = 0;
  function art(id) { arts(); return _arts.m[id] || null; }
  function artW(w) { return art(w.id) || w.a || null; } // 錯題的文章：有聲書的錯題自己帶著線索句（w.a）
  function inTab(a, tab) { var t = TABS.filter(function (x) { return x[0] === tab; })[0]; return !!(t && t[2] && t[2].indexOf(a.lv) >= 0); }
  function words(a) { return String(a.p).split(/\s+/).filter(String).length; }
  function qCount(a) { return (LV[a.lv] || LV[1])[2]; }
  function mins(a) { return Math.max(3, Math.round(words(a) / 25 + qCount(a) * 0.5 + a.v.length * 0.2 + 1.5)); }

  /* ---------- 紀錄 ---------- */
  function key() { return 'zodiac_read_' + user(); }
  function rd() {
    var o = jget(key()) || {}; if (!o.u || typeof o.u !== 'object') o.u = {}; if (!Array.isArray(o.wrong)) o.wrong = []; if (!o.mile || typeof o.mile !== 'object') o.mile = {};
    Object.keys(o.u).forEach(function (k) { if (/^\d+$/.test(k)) { if (!o.u['b' + k]) o.u['b' + k] = o.u[k]; delete o.u[k]; } }); // 舊版用課次當 key
    if (typeof o.last === 'number') o.last = 'b' + o.last;
    return o;
  }
  function save(o) { jset(key(), o); }
  function rec(id) { return rd().u[id] || null; }
  function stars(id) { var r = rec(id); return r && r.c ? Math.max(1, Math.min(3, r.s || 1)) : 0; }
  function totalStars() { var o = rd(); return arts().reduce(function (a, x) { var r = o.u[x.id]; return a + (r && r.c ? Math.max(1, Math.min(3, r.s || 1)) : 0); }, 0); }
  function asgIds() { try { return ZL().asgReadIds ? ZL().asgReadIds() : []; } catch (e) { return []; } }
  function isOpenArt(a) { // 內建篇章：同一個難度裡依序解鎖（第一篇一定開放）；老師的文章、班級任務指定的篇章直接開放
    if (asgIds().indexOf(a.id) >= 0 || coIds().indexOf(a.id) >= 0 || (rec(a.id) && rec(a.id).c)) return true; // 老師指定、班級共讀、讀過的文章一定開放
    if (!lvOpen(a.lv)) return false; // 分級閱讀：前一級讀完 5 篇才開放下一級
    if (!a.n) return true;
    var same = arts().filter(function (x) { return x.lv === a.lv && x.n; }), i = same.indexOf(a);
    return i <= 0 || !!(rec(same[i - 1].id) && rec(same[i - 1].id).c);
  }
  function starHtml(k, cls) { var o = ''; for (var i = 1; i <= 3; i++) o += '<i class="' + (i <= k ? 'on' : '') + '">★</i>'; return '<span class="zr-st' + (cls ? ' ' + cls : '') + '">' + o + '</span>'; }

  /* ---------- 題目 ---------- */
  var STOP = 'a an the is are am be to of and in on at for with he she it they we i you his her its their our my your this that what who where when why how which do does did not dont doesnt very every day'.split(' ');
  function tok(s) { return String(s).toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(function (w) { return w && STOP.indexOf(w.replace(/'/g, '')) < 0; }); }
  function sents(a) { return a.tr.map(function (t) { return t[1]; }); }
  function evidence(a, text) { // 和這句話最有關係的課文句子（訂正時發光）
    var want = tok(text), best = 0, bi = 0;
    sents(a).forEach(function (s, i) { var have = tok(s), n = 0; want.forEach(function (w) { if (have.indexOf(w) >= 0 || have.indexOf(w.replace(/s$/, '')) >= 0) n++; }); if (n > best) { best = n; bi = i; } });
    return bi;
  }
  var NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  var SWAP = { big: 'small', small: 'big', long: 'short', tall: 'short', happy: 'sad', sad: 'happy', new: 'old', cute: 'ugly', busy: 'free', beautiful: 'ugly', delicious: 'terrible', quiet: 'noisy', shy: 'brave', great: 'bad', nice: 'bad', 'hard-working': 'lazy',
    black: 'white', white: 'black', red: 'blue', blue: 'red', yellow: 'green', green: 'yellow', pink: 'blue', purple: 'yellow', brown: 'white',
    apples: 'bananas', bananas: 'apples', milk: 'juice', water: 'milk', juice: 'milk', eggs: 'apples', toast: 'rice', cats: 'birds', dogs: 'fish', birds: 'dogs', rabbits: 'cats', pets: 'toys', animals: 'toys',
    doctor: 'teacher', doctors: 'teachers', teacher: 'doctor', teachers: 'doctors', nurse: 'cook', actor: 'singer', baker: 'doctor', singer: 'dancer', dancer: 'singer', cook: 'nurse', engineer: 'singer', students: 'teachers',
    music: 'sports', sports: 'music', movies: 'books', books: 'movies', basketball: 'baseball', baseball: 'basketball', tennis: 'basketball', math: 'English', English: 'math', Chinese: 'math', concerts: 'zoos', kites: 'balls',
    morning: 'night', night: 'morning', Saturday: 'Monday', Sunday: 'Monday', weekends: 'weekdays', weekdays: 'weekends', likes: 'hates', loves: 'hates', always: 'never', often: 'never',
    kitchen: 'bedroom', chicken: 'fish', pork: 'beef', cookies: 'cake', cakes: 'cookies', bus: 'bike', park: 'zoo', home: 'school', apartment: 'tent', breakfast: 'lunch', dinner: 'lunch', computer: 'piano', television: 'piano', sofa: 'piano', bed: 'piano' };
  function tfFalse(s) { // 換掉一個字，變成和故事不一樣的句子；有否定詞的句子不換（換了可能反而是對的）
    if (/\b(not|never|n't|no)\b|n't/i.test(s)) return '';
    var ws = s.split(' '), cand = [];
    ws.forEach(function (w, i) {
      var m = w.match(/^([A-Za-z0-9'-]+)(.*)$/); if (!m) return; var core = m[1], low = core.toLowerCase(), rep = '';
      if (SWAP[core]) rep = SWAP[core]; else if (SWAP[low] && i > 0) rep = SWAP[low];
      else if (NUMW.indexOf(low) >= 2) rep = NUMW[(NUMW.indexOf(low) + 3) % 9 + 2]; else if (/^\d+$/.test(core) && +core < 20) rep = String(+core + 2);
      if (rep) cand.push([i, rep + m[2]]);
    });
    if (!cand.length) return '';
    var c = cand[Math.floor(Math.random() * cand.length)], o = ws.slice(); o[c[0]] = c[1]; return o.join(' ');
  }
  function vocabPool() { var o = []; arts().forEach(function (a) { a.v.forEach(function (v) { if (/^[a-z]+$/i.test(v[0]) && o.indexOf(v[0].toLowerCase()) < 0) o.push(v[0].toLowerCase()); }); }); return o; }
  function makeQs(a) { // 選擇題（老師出的）＋系統從課文自動出的題型（GM 可以每篇選要哪幾種；第六階段加入故事排序、克漏字、句意配對）
    var n = qCount(a), out = [], used = {}, S = sents(a), once = {};
    a.q.forEach(function (q, i) { out.push({ t: 'mc', id: 'mc' + i, q: q.q, o: q.o.slice(), a: q.a, ev: evidence(a, q.q + ' ' + q.o[q.a]) }); });
    var pool = vocabPool(), vs = a.v.map(function (v) { return v[0]; }).filter(function (w) { return /^[a-z]+$/i.test(w); });
    var free = function (L) { return L.filter(function (i) { return !used[i]; }); }, all = S.map(function (s, i) { return i; });
    var G = {
      tf: function () { // 是非題：一半機率出「和故事不一樣」的句子
        var si = shuffle(free(all))[0]; if (si == null) return null;
        var s = S[si], f = Math.random() < 0.5 ? tfFalse(s) : ''; if (f && a.p.indexOf(f) >= 0) f = '';
        used[si] = 1; return { t: 'tf', id: 'tf' + si, q: f || s, a: f ? 1 : 0, ev: si, orig: s };
      },
      fill: function () { // 填空題：課文句子挖掉一個重點單字
        var L = shuffle(free(all));
        for (var k = 0; k < L.length; k++) {
          var si = L[k], s = S[si], hit = shuffle(vs).filter(function (w) { return new RegExp('\\b' + w + '\\b', 'i').test(s); })[0];
          if (!hit) hit = tok(s).filter(function (w) { return w.length > 3 && /^[a-z]+$/.test(w); })[0];
          if (!hit) continue;
          var m = s.match(new RegExp('\\b' + hit + '\\b', 'i')), ans = m[0], others = shuffle(pool.filter(function (w) { return w !== ans.toLowerCase() && !new RegExp('\\b' + w + '\\b', 'i').test(s); })).slice(0, 3);
          if (/^[A-Z]/.test(ans)) others = others.map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); });
          var opts = shuffle([ans].concat(others)); used[si] = 1;
          return { t: 'fill', id: 'fill' + si, q: s.replace(m[0], '_____'), o: opts, a: opts.indexOf(ans), ev: si, full: s };
        }
        return null;
      },
      order: function () { // 句子排序：看中文，把英文單字排成句子
        var L = a.tr.map(function (t, i) { return i; }).filter(function (i) { var c = a.tr[i][1].split(' ').length; return c >= 3 && c <= 11 && !once['ord' + i]; });
        var i = shuffle(free(L))[0]; if (i == null) i = shuffle(L)[0]; if (i == null) return null;
        var tk = a.tr[i][1].split(' ').filter(String); used[i] = 1; once['ord' + i] = 1;
        return { t: 'order', id: 'ord' + i, zh: a.tr[i][0], en: a.tr[i][1], tk: tk, tiles: scramble(tk), ev: i };
      },
      seq: function () { // 故事排序：把 3～4 句課文排回故事發生的順序
        if (once.seq || S.length < 3) return null; once.seq = 1;
        var k = Math.min(4, S.length), st = Math.floor(Math.random() * (S.length - k + 1)), tk = S.slice(st, st + k);
        if (tk.some(function (s, i) { return tk.indexOf(s) !== i; })) return null;
        return { t: 'seq', id: 'seq' + st, q: '故事排序：' + tk[0], tk: tk, tiles: scramble(tk), ev: st };
      },
      cloze: function () { // 克漏字：一小段課文挖掉 2～3 個字，從字庫選字依序填回去
        if (once.cloze) return null; once.cloze = 1;
        var want = a.lv >= 3 ? 3 : 2, best = null;
        shuffle(all).some(function (st) {
          var seg = S.slice(st, st + 2).join(' '), hits = [];
          vs.concat(tok(seg).filter(function (w) { return w.length > 3 && /^[a-z]+$/.test(w); })).forEach(function (w) {
            if (hits.length >= want || hits.some(function (h) { return h.w.toLowerCase() === w.toLowerCase(); })) return;
            var m = new RegExp('\\b' + w + '\\b', 'i').exec(seg); if (m && !hits.some(function (h) { return m.index <= h.i + h.w.length + 2 && h.i <= m.index + m[0].length + 2; })) hits.push({ w: m[0], i: m.index });
          });
          if (hits.length >= 2) { best = { st: st, seg: seg, hits: hits.sort(function (p, q) { return p.i - q.i; }) }; return true; }
          return false;
        });
        if (!best) return null;
        var parts = [], at = 0; best.hits.forEach(function (h) { parts.push(best.seg.slice(at, h.i)); at = h.i + h.w.length; }); parts.push(best.seg.slice(at));
        var tk = best.hits.map(function (h) { return h.w; }), lo = tk.map(function (w) { return w.toLowerCase(); });
        var dis = shuffle(pool.filter(function (w) { return lo.indexOf(w) < 0 && !new RegExp('\\b' + w + '\\b', 'i').test(best.seg); })).slice(0, 2);
        var opt = shuffle(tk.concat(dis)); used[best.st] = 1;
        return { t: 'cloze', id: 'clz' + best.st, q: parts.join('_____'), parts: parts, tk: tk, opt: opt, tiles: opt.map(function (x, i) { return i; }), ev: best.st, full: best.seg };
      },
      match: function () { // 句意配對：英文句子配中文意思（短句不夠就用重點單字）
        if (once.match) return null; once.match = 1;
        var zh = function (t) { return String(t).replace(/（[^）]*）|\([^)]*\)/g, '').trim(); }, sl, tk, ev = 0;
        var L = shuffle(a.tr.map(function (t, i) { return i; }).filter(function (i) { return a.tr[i][1].split(' ').length <= 9 && zh(a.tr[i][0]); })).slice(0, 3).sort(function (p, q) { return p - q; });
        if (L.length >= 3) { sl = L.map(function (i) { return a.tr[i][1]; }); tk = L.map(function (i) { return zh(a.tr[i][0]); }); ev = L[0]; }
        else { var V0 = shuffle(a.v.filter(function (v) { return v[0] && v[1]; })).slice(0, 4); if (V0.length < 3) return null; sl = V0.map(function (v) { return v[0]; }); tk = V0.map(function (v) { return v[1]; }); ev = evidence(a, sl.join(' ')); }
        if (tk.some(function (z, i) { return tk.indexOf(z) !== i; })) return null;
        var opt = shuffle(tk.slice());
        return { t: 'match', id: 'mat', q: '配對：' + sl.join(' / ').slice(0, 80), sl: sl, tk: tk, opt: opt, tiles: opt.map(function (x, i) { return i; }), ev: ev };
      }
    };
    var gens = shuffle(rdQt(a.qt)), want = Math.max(n, a.q.length) - out.length, k = 0;
    while (want > 0 && gens.length) { var t = gens[k % gens.length], q = G[t](); if (q) { out.push(q); want--; k++; } else gens.splice(k % gens.length, 1); } // 選到的題型輪流出題
    while (want > 0) { var q2 = G.order(); if (!q2) break; out.push(q2); want--; } // 題目還不夠：用句子排序補
    var mc = out.filter(function (q) { return q.t === 'mc'; }), rest = shuffle(out.filter(function (q) { return q.t !== 'mc'; }));
    return mc.concat(rest);
  }
  function scramble(tk) { var idx = tk.map(function (x, i) { return i; }), s = idx, k = 0; if (tk.length < 2) return idx; do { s = shuffle(idx); k++; } while (k < 8 && s.every(function (x, i) { return tk[x] === tk[i]; })); return s; }
  function w5Qs(a) { return (a.w || []).map(function (w) { var o = shuffle(w.o.map(function (t, i) { return { t: t, ok: i === 0 }; })); return { k: w.k, q: w.q, z: w.z, o: o, e: w.e }; }); }
  function segs(a) { // 故事分段：每段兩句（句子很短就三句）
    var S = a.tr, out = [], cur = [];
    S.forEach(function (t, i) { cur.push(i); var wl = cur.reduce(function (n, j) { return n + S[j][1].split(' ').length; }, 0); if (cur.length >= 3 || (cur.length >= 2 && wl >= 9)) { out.push(cur); cur = []; } });
    if (cur.length) { if (cur.length === 1 && out.length) out[out.length - 1].push(cur[0]); else out.push(cur); }
    return out;
  }
  function vocabHtml(a, text) { // 課文裡的重點單字可以點，看中文
    var vs = a.v.filter(function (v) { return /^[a-z' -]+$/i.test(v[0]); }).sort(function (x, y) { return y[0].length - x[0].length; }), t = esc(text);
    if (!vs.length) return t;
    var re = new RegExp('\\b(' + vs.map(function (v) { return v[0].replace(/[-]/g, '\\-').replace(/ /g, '\\s+'); }).join('|') + ')(s|es)?\\b', 'gi');
    return t.replace(re, function (all, w) { var v = vs.filter(function (x) { return x[0].toLowerCase() === w.toLowerCase().replace(/\s+/g, ' '); })[0]; return v ? '<button type="button" class="zr-vw" data-vw="' + esc(v[0]) + '" data-vz="' + esc(v[1]) + '">' + all + '</button>' : all; });
  }

  /* ---------- 畫面 ---------- */
  var V = { tab: '1', sel: '', S: null, from: '', want: '' };
  function isOpen() { var ov = document.getElementById('zrOv'); return !!(ov && !ov.hidden); }
  function open(opt) {
    if (!user()) return toast('請先登入');
    if (!(window.ZREAD || []).length) return toast('閱讀教材載入中，請稍後再試');
    opt = opt || {}; V.from = opt.from || ''; V.S = null;
    var o = rd(), last = (opt.sel && art(opt.sel)) || (o.last && art(o.last)); V.want = opt.sel && !art(opt.sel) ? opt.sel : ''; // 老師的文章還沒載入：載入後再選
    if (last) { V.tab = TABS.filter(function (t) { return inTab(last, t[0]); })[0][0]; V.sel = last.id; }
    if (!V.sel || !art(V.sel)) { V.tab = '1'; V.sel = firstTodo('1'); }
    var ov = document.getElementById('zrOv');
    if (!ov) { ov = document.createElement('div'); ov.id = 'zrOv'; ov.className = 'zr-ov'; document.body.appendChild(ov); }
    ov.hidden = false; document.body.classList.add('zr-open');
    paint(); sync(); loadArts(); loadCls(); loadEv();
  }
  function close(all) {
    var ov = document.getElementById('zrOv'); if (ov) { ov.hidden = true; ov.innerHTML = ''; }
    document.body.classList.remove('zr-open'); V.S = null;
    try { speechSynthesis.cancel(); } catch (e) { } TTS.on = false; shStop(); alStop();
    if (all && ZL().close) ZL().close();
    if (ZL().refresh) ZL().refresh();
  }
  function firstTodo(tab) { var l = arts().filter(function (a) { return inTab(a, tab); }); var t = l.filter(function (a) { return isOpenArt(a) && !stars(a.id); })[0]; return (t || l[0] || {}).id || ''; }
  function fit() {
    var ov = document.getElementById('zrOv'), stg = ov && ov.querySelector('.zr-stage'); if (!stg) return;
    var w = window.innerWidth, h = window.innerHeight, big = w >= 900 && w / h > 1.2;
    ov.classList.toggle('fit', big); stg.style.setProperty('--k', big ? Math.min(w / 1920, h / 1080) : 1);
  }
  window.addEventListener('resize', function () { if (isOpen()) fit(); });

  function paint() {
    var ov = document.getElementById('zrOv'); if (!ov || ov.hidden) return; ov.dataset.au = V.S ? 'read' : ''; // 音樂場景
    var tot = totalStars(), max = arts().length * 3, canMile = MILE.some(function (m) { return tot >= m[0] && !rd().mile[m[0]]; });
    var head = '<div class="zr-logo"><img src="' + UI + 'logo.webp" alt=""><b>星語魔法學院</b><small>Astra English Academy</small></div>' +
      '<button type="button" class="zr-back" data-zr="back"><img src="' + UI + 'back.webp" alt=""><span>返回</span></button>' +
      '<div class="zr-plq"><img src="' + UI + 'plaque.webp" alt=""><b>閱讀探索</b></div>' +
      '<button type="button" class="zr-stars" data-zr="mile" title="累積閱讀星數獎勵"><img src="' + UI + 'stars.webp" alt=""><span>閱讀星數 <b>' + tot + ' / ' + max + '</b></span>' + (canMile ? '<i class="zr-dot">!</i>' : '') + '</button>' +
      '<button type="button" class="zr-close" data-zr="close"><img src="' + UI + 'close.webp" alt=""><span>關閉</span></button>';
    var wn = rd().wrong.length + vocOf().filter(function (x) { return !x.m; }).length + psCan().length;
    var tabs = '<nav class="zr-tabs">' + TABS.map(function (t, i) {
      var on = V.tab === t[0];
      return '<button type="button" class="zr-tab t' + (i + 1) + (on ? ' on' : '') + '" data-tab="' + t[0] + '"><img src="' + UI + 'tab' + (i + 1) + '.webp" alt=""><span>' + t[1] + '</span>' + (t[0] === 'wrong' && wn ? '<i class="zr-dot">' + Math.min(99, wn) + '</i>' : '') + '</button>';
    }).join('') + '<button type="button" class="zr-tab t5" data-tab="book"><img src="' + UI + 'tab2.webp" alt=""><span>有聲書</span></button></nav>';
    var body = V.S ? (V.S.voc ? vocSessHtml() : V.S.aloud ? alSessHtml() : V.S.book ? bkHtml() : V.S.rv ? rvSessHtml() : sessHtml()) : V.tab === 'wrong' ? ({ shelf: shelfHtml, pass: passHtml, rv: rvHtml, voc: vocHtml, wrong: wrongHtml }[wtCur()] || shelfHtml)() : libHtml();
    ov.innerHTML = '<div class="zr-stage"><img class="zr-bg" src="' + UI + 'bg.webp" alt=""><img class="zr-frame" src="' + UI + 'frame.webp" alt="">' +
      '<header class="zr-hd">' + head + '</header>' + tabs + '<img class="zr-owl" src="' + UI + 'owl.webp" alt="">' + body + '</div>';
    bind(ov); fit();
    if (V.S) afterSess(ov);
  }

  /* 篇章圖鑑 */
  function libHtml() {
    var list = arts().filter(function (a) { return inTab(a, V.tab); });
    if (!list.length) {
      var lvs = TABS.filter(function (t) { return t[0] === V.tab; })[0][2], L0 = LV[lvs[0]];
      return '<section class="zr-c lp">' + cHead('選擇閱讀篇章', 0, 0) + pathHtml() + '<div class="zr-empty"><img src="' + UI + 'dragon.webp" alt=""><b>「' + esc(TABS.filter(function (t) { return t[0] === V.tab; })[0][1]) + '」的文章即將上架</b><p>老師可以在後台新增這個難度的文章。<br>先把「初階閱讀」的篇章都拿到三顆星吧！</p></div></section>' +
        '<aside class="zr-r"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>' + esc(TABS.filter(function (t) { return t[0] === V.tab; })[0][1]) + '</b><i>' + lvs.map(function (l) { return LV[l][5]; }).join(' · ') + ' Reading</i></div><ul class="zr-lvinfo">' +
        lvs.map(function (l) { var x = LV[l]; return '<li><b>' + x[1] + '</b><span>文章長度 ' + x[3] + '・' + x[2] + ' 題</span><small>學習重點：' + x[4] + '</small></li>'; }).join('') + '</ul></aside>';
    }
    if (!list.some(function (a) { return a.id === V.sel; })) V.sel = firstTodo(V.tab);
    var done = list.filter(function (a) { return stars(a.id); }).length;
    var cards = list.map(function (a) {
      var op = isOpenArt(a), s = stars(a.id);
      return '<button type="button" class="zr-card' + (a.id === V.sel ? ' on' : '') + (op ? '' : ' lock') + '" data-sel="' + a.id + '"><span class="zr-cv">' + (a.c ? '<img src="' + esc(a.c) + '" alt="" loading="lazy">' : '<i>📖</i>') + (a.n ? '<em>Unit ' + a.n + '</em>' : '') + (coIds().indexOf(a.id) >= 0 ? '<em class="zr-cot">共讀</em>' : evOf(a) && !stars(a.id) ? '<em class="zr-cot ev">🌟 活動</em>' : '') + '</span>' +
        '<span class="zr-ct"><b' + (a.zt.length > 6 ? ' class="long"' : '') + '>' + esc(a.zt) + '</b><i>' + esc(a.t) + '</i>' + (op ? starHtml(s) : '<span class="zr-lock">🔒</span>') + '</span></button>';
    }).join('');
    return '<section class="zr-c lp">' + cHead('選擇閱讀篇章', done, list.length, '學習進度') + pathHtml() + '<div class="zr-grid" id="zrGrid">' + dailyHtml() + coHtml() + evHtml() + cards + '</div></section>' + detailHtml(art(V.sel));
  }
  function cHead(title, n, tot, lab) {
    return '<div class="zr-ch"><img src="' + UI + 'chead.webp" alt=""><b>' + esc(title) + '</b>' + (tot ? '<span class="zr-pl">' + (lab || '進度') + ' <b>' + n + ' / ' + tot + '</b></span><span class="zr-pb"><i style="width:' + Math.round(n / tot * 100) + '%"></i></span>' : '') + '</div>';
  }
  function detailHtml(a) {
    if (!a) return '<aside class="zr-r"></aside>';
    var r = rec(a.id) || {}, s = stars(a.id), op = isOpenArt(a), cur = rd().cur, cont = cur && cur.id === a.id, n = qCount(a), need = Math.ceil(n * 0.8), RWa = rwOf(a), asg = asgIds().indexOf(a.id) >= 0;
    var goals = [['完成閱讀', s >= 1], ['答對 ' + need + ' 題', s >= 2], ['全部答對', s >= 3]];
    var lab = !op ? (lvOpen(a.lv) ? '先完成前一篇' : '還沒開放') : cont ? '繼續閱讀' : r.c ? '重新挑戰' : '開始閱讀';
    return '<aside class="zr-r"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>' + esc(a.zt) + '</b><i>' + esc(a.t) + '</i></div>' +
      '<div class="zr-cover">' + (a.c ? '<img src="' + esc(a.c) + '" alt="">' : '<i>📖</i>') + '<button type="button" class="zr-fav' + (favHas(a.id) ? ' on' : '') + '" data-fav="' + esc(a.id) + '" title="' + (favHas(a.id) ? '取消收藏' : '收藏到書架') + '">' + (favHas(a.id) ? '♥' : '♡') + '</button>' + (op ? '<button type="button" class="zr-bkb" data-book="' + esc(a.id) + '" title="整篇自動朗讀，唸到的字會亮起來">🎧 有聲書</button>' : '') + (asg ? '<em class="zr-cvtag">📌 老師指定</em>' : coIds().indexOf(a.id) >= 0 ? '<em class="zr-cvtag co">📖 班級共讀</em>' : a.custom ? '<em class="zr-cvtag t">🏫 老師的文章</em>' : '') + (a.gr ? '<em class="zr-cvgr">適用：' + esc(a.gr) + '</em>' : '') + '</div>' +
      '<div class="zr-chips">' + [['📖', '難度', LV[a.lv][0]], ['🔤', '單字', a.v.length + ' 個'], ['📝', '題數', n + ' 題'], ['⏱️', '預計', mins(a) + ' 分鐘']].map(function (c) { return '<div><small>' + c[0] + ' ' + c[1] + '</small><b>' + c[2] + '</b></div>'; }).join('') + '</div>' +
      '<div class="zr-goal"><h4>三星目標</h4><ul>' + goals.map(function (g) { return '<li class="' + (g[1] ? 'on' : '') + '"><i>★</i>' + g[0] + (g[1] ? '<em>✓</em>' : '') + '</li>'; }).join('') + '</ul>' +
      (r.c ? '<p class="zr-best">最佳成績 ' + (r.best || 0) + ' 分・挑戰 ' + (r.n || 1) + ' 次' + (alOf(a.id) ? '・🎤 朗讀 ' + '★'.repeat(alOf(a.id).s || 1) : '') + '</p>' : '<p class="zr-best">第一次完成：金幣 ' + RWa.first[0] + '・EXP ' + RWa.first[1] + '　三顆星再加：金幣 ' + RWa.three[0] + '</p>') + '</div>' +
      (op || lvOpen(a.lv) ? '' : '<p class="zr-lvlock">🔒 ' + esc(lvLockText(a.lv)) + '</p>') + '<button type="button" class="zr-go" data-zr="go"' + (op ? '' : ' disabled') + '><img src="' + UI + 'start.webp" alt=""><span>' + lab + '</span></button>' +
      (cont ? '<button type="button" class="zr-lnk" data-zr="restart">從頭開始</button>' : '') + '</aside>';
  }

  /* 我的錯題 */
  function wrongHtml() {
    var L = rd().wrong.filter(artW);
    var rows = L.length ? L.map(function (w, i) {
      var a = artW(w), q = w.q;
      return '<li>' + (a.c ? '<img src="' + esc(a.c) + '" alt="">' : '<i class="zr-noc">📖</i>') + '<div><small><em>' + QT[q.t] + '</em>' + esc(a.zt) + '・' + esc(a.t) + (w.fx ? '<span class="zr-fx">已訂正過</span>' : '') + '</small><b>' + esc(q.t === 'order' ? q.zh : q.q) + '</b></div><button type="button" class="zr-x1" data-wdel="' + i + '" title="移除">✕</button></li>';
    }).join('') : '';
    return '<section class="zr-c st">' + cHead('我的書房', 0, 0) + subTabs() + (L.length ? '<ul class="zr-wl">' + rows + '</ul>' : '<div class="zr-empty"><img src="' + UI + 'dragon.webp" alt=""><b>目前沒有錯題</b><p>閱讀挑戰答錯的題目會放在這裡，<br>回到課文找到答案、再答對一次就會移除。</p></div>') + '</section>' +
      '<aside class="zr-r"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>錯題訂正</b><i>Review</i></div><div class="zr-wsum"><b>' + L.length + '</b><span>題要訂正</span></div>' +
      '<ul class="zr-lvinfo"><li><b>📕 怎麼訂正？</b><small>每一題都會把答案所在的課文句子標出來，讀完再作答。</small></li><li><b>✅ 什麼時候移除？</b><small>第一次就答對的題目會從錯題裡移除。</small></li></ul>' +
      '<button type="button" class="zr-go" data-zr="wfix"' + (L.length ? '' : ' disabled') + '><img src="' + UI + 'start.webp" alt=""><span>開始訂正</span></button></aside>';
  }

  /* ---------- 分級閱讀：Lv1～Lv5 依序開放；依最近成績推薦適合的難度（第五階段） ---------- */
  var LV_NEED = 5; // 下一級開放：前面每一級（有文章的）讀完 5 篇（不到 5 篇就全部讀完）
  function lvList(l) { return arts().filter(function (a) { return a.lv === l; }); }
  function lvDone(l) { return lvList(l).filter(function (a) { return stars(a.id); }).length; }
  function lvOpen(l) { for (var k = 1; k < l; k++) { var n = lvList(k).length; if (n && lvDone(k) < Math.min(LV_NEED, n)) return false; } return true; }
  function lvRec() { // 推薦難度：最近 5 次閱讀的平均分數
    var lg = (rd().log || []).filter(function (x) { return x && art(x.id); }).slice(-5), has = [1, 2, 3, 4, 5].filter(function (l) { return lvList(l).length && lvOpen(l); });
    if (!has.length) return { lv: 1, why: '從初階閱讀開始吧！' };
    if (!lg.length) return { lv: has[0], why: '還沒有閱讀紀錄，先從最簡單的開始' };
    var av = Math.round(lg.reduce(function (t, x) { return t + (+x.sc || 0); }, 0) / lg.length), cur = art(lg[lg.length - 1].id).lv, i = has.indexOf(cur); if (i < 0) i = 0;
    if (av >= 85 && lg.length >= 3 && has[i + 1]) return { lv: has[i + 1], av: av, why: '最近 ' + lg.length + ' 篇平均 ' + av + ' 分，可以挑戰更難的文章了！' };
    if (av < 60 && i > 0) return { lv: has[i - 1], av: av, why: '最近平均 ' + av + ' 分，先回到簡單一點的文章打好基礎' };
    return { lv: has[i], av: av, why: '最近 ' + lg.length + ' 篇平均 ' + av + ' 分，這個難度剛剛好' };
  }
  function tabOfLv(l) { var t = TABS.filter(function (x) { return x[2] && x[2].indexOf(l) >= 0; })[0]; return t ? t[0] : '1'; }
  function pathHtml() { // 圖鑑上方：分級閱讀路線
    var R = lvRec();
    return '<div class="zr-path">' + [1, 2, 3, 4, 5].map(function (l) {
      var n = lvList(l).length, d = lvDone(l), op = lvOpen(l), on = tabOfLv(l) === V.tab;
      return '<button type="button" class="zr-lv' + (on ? ' on' : '') + (op ? '' : ' lock') + (n ? '' : ' none') + (R.lv === l ? ' rec' : '') + '" data-lvtab="' + l + '" title="' + esc(LV[l][1] + '：' + LV[l][3] + '・' + LV[l][4]) + '"><b>Lv' + l + ' <small>' + LV[l][0] + '</small></b><i>' + (!n ? '準備中' : !op ? '🔒' : d + ' / ' + n) + '</i>' + (R.lv === l ? '<em>推薦</em>' : '') + '</button>';
    }).join('<span class="zr-lva">›</span>') + '<p class="zr-lvwhy">💡 <b>推薦 Lv' + R.lv + ' ' + LV[R.lv][1] + '</b>：' + esc(R.why) + '</p></div>';
  }
  function lvLockText(l) { for (var k = 1; k < l; k++) { var n = lvList(k).length, need = Math.min(LV_NEED, n); if (n && lvDone(k) < need) return '先在「' + LV[k][1] + '」讀完 ' + need + ' 篇（還差 ' + (need - lvDone(k)) + ' 篇）'; } return ''; }

  /* ---------- 生字本：讀文章時收集不熟的單字，用單字卡、小測驗複習（第五階段；不發獎勵） ---------- */
  function vocOf() { var o = rd(); return Array.isArray(o.voc) ? o.voc : []; }
  function vocHas(w) { w = String(w).toLowerCase(); return vocOf().some(function (x) { return x.w.toLowerCase() === w; }); }
  function vocAdd(w, z, id) {
    w = String(w || '').trim().slice(0, 40); z = String(z || '').trim().slice(0, 40); if (!w) return false;
    var o = rd(); if (!Array.isArray(o.voc)) o.voc = [];
    if (o.voc.some(function (x) { return x.w.toLowerCase() === w.toLowerCase(); })) return false;
    o.voc.unshift({ w: w, z: z, id: id || '', at: Date.now(), ok: 0, bad: 0, m: 0 }); o.voc = o.voc.slice(0, 200); save(o); return true;
  }
  function vocDel(w) { var o = rd(); o.voc = (o.voc || []).filter(function (x) { return x.w !== w; }); save(o); }
  function vocMark(w, ok) { var o = rd(); (o.voc || []).forEach(function (x) { if (x.w !== w) return; if (ok) { x.ok = (x.ok || 0) + 1; if (x.ok >= 2) x.m = 1; } else { x.bad = (x.bad || 0) + 1; x.ok = 0; x.m = 0; } x.lt = Date.now(); }); save(o); }
  function vocBtn(w, z, id) { var has = vocHas(w); return '<button type="button" class="zr-vadd' + (has ? ' on' : '') + '" data-vadd="' + esc(w) + '" data-vz="' + esc(z) + '" data-vid="' + esc(id || '') + '" title="' + (has ? '已經在生字本' : '加到生字本') + '">' + (has ? '★' : '☆') + '</button>'; }
  function wtCur() { return V.wt || 'shelf'; }
  function subTabs() { var vn = vocOf().filter(function (x) { return !x.m; }).length, wn = rd().wrong.filter(artW).length; return '<div class="zr-sub">' + [['shelf', '📚 書架', 0], ['pass', '🛂 護照', psCan().length], ['rv', '🧠 複習', rvLeft()], ['voc', '📒 生字本', vn], ['wrong', '📕 錯題', wn]].map(function (t) { return '<button type="button" data-wt="' + t[0] + '"' + (wtCur() === t[0] ? ' class="on"' : '') + '>' + t[1] + (t[2] ? '<i>' + t[2] + '</i>' : '') + '</button>'; }).join('') + '</div>'; }
  function vocHtml() {
    var L = vocOf(), mm = L.filter(function (x) { return x.m; }).length;
    var rows = L.map(function (x) { var a = x.id && art(x.id); return '<li class="' + (x.m ? 'm' : '') + '"><button type="button" class="zr-say" data-say="' + esc(x.w) + '" aria-label="播放發音">🔊</button><div><b>' + esc(x.w) + '</b><span>' + esc(x.z) + '</span>' + (a ? '<small>出自《' + esc(a.zt) + '》</small>' : '') + '</div><em title="連續答對 2 次就算記住">' + (x.m ? '✅ 記住了' : '●'.repeat(Math.min(2, x.ok || 0)) + '○'.repeat(2 - Math.min(2, x.ok || 0))) + '</em><button type="button" class="zr-x1" data-vdel="' + esc(x.w) + '" title="移除">✕</button></li>'; }).join('');
    return '<section class="zr-c st">' + cHead('我的書房', 0, 0) + subTabs() + (L.length ? '<ul class="zr-voc">' + rows + '</ul>' : '<div class="zr-empty"><img src="' + UI + 'dragon.webp" alt=""><b>生字本還是空的</b><p>閱讀時點<u>畫底線</u>的單字，再按「☆ 加到生字本」；<br>認識單字時也可以按 ☆ 收集。</p></div>') + '</section>' +
      '<aside class="zr-r"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>生字本</b><i>My Words</i></div><div class="zr-wsum"><b>' + (L.length - mm) + '</b><span>個生字要複習</span></div><p class="zr-best">共 ' + L.length + ' 個・已記住 ' + mm + ' 個</p>' +
      '<ul class="zr-lvinfo"><li><b>🃏 單字卡</b><small>看英文想中文，翻面確認。</small></li><li><b>✏️ 生字小測驗</b><small>四選一；連續答對 2 次就算記住。</small></li></ul>' +
      '<button type="button" class="zr-btn wide" data-vgo="card"' + (L.length ? '' : ' disabled') + '>🃏 單字卡</button><button type="button" class="zr-go" data-vgo="quiz"' + (L.length >= 2 ? '' : ' disabled') + '><img src="' + UI + 'start.webp" alt=""><span>生字小測驗</span></button></aside>';
  }
  function vocStart(mode) {
    var L = vocOf(), todo = L.filter(function (x) { return !x.m; }); if (!todo.length) todo = L; todo = shuffle(todo).slice(0, 10); if (!todo.length) return;
    var pool = vocOf().map(function (x) { return x.z; }); arts().forEach(function (a) { a.v.forEach(function (v) { if (pool.indexOf(v[1]) < 0) pool.push(v[1]); }); });
    V.S = { voc: mode, i: 0, ok: 0, list: todo.map(function (x) { var wr = shuffle(pool.filter(function (z) { return z && z !== x.z; })).slice(0, 3); return { w: x.w, z: x.z, id: x.id, o: shuffle(wr.concat([x.z])) }; }) };
    paint(); var it = V.S.list[0]; if (it) say(it.w);
  }
  function vocSessHtml() {
    var S = V.S, it = S.list[S.i], ttl = S.voc === 'card' ? '單字卡' : '生字小測驗';
    var side = function (h) { return '<aside class="zr-r sess"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>' + ttl + '</b><i>My Words</i></div>' + h + '<button type="button" class="zr-go" data-zr="vback"><img src="' + UI + 'start.webp" alt=""><span>' + (it ? '先停在這裡' : '回到生字本') + '</span></button></aside>'; };
    if (!it) return '<section class="zr-c sess">' + cHead(ttl, S.list.length, S.list.length) + '<div class="zr-done"><img src="' + UI + 'dragon.webp" alt=""><b>複習完成！</b><p>' + (S.voc === 'card' ? '記得 ' + S.ok + ' / ' + S.list.length + ' 個單字' : '答對 ' + S.ok + ' / ' + S.list.length + ' 題') + '<br>還沒記住的字會留在生字本，明天再複習一次吧！</p></div></section>' + side('<div class="zr-wsum"><b>' + vocOf().filter(function (x) { return !x.m; }).length + '</b><span>個生字要複習</span></div>');
    var body = S.voc === 'card'
      ? '<div class="zr-fc' + (S.flip ? ' flip' : '') + '"><b>' + esc(it.w) + '</b>' + (S.flip ? '<span>' + esc(it.z) + '</span>' : '<small>想一想中文是什麼？</small>') + '<button type="button" class="zr-say" data-say="' + esc(it.w) + '" aria-label="播放發音">🔊</button></div>' +
        (S.flip ? '<div class="zr-ebtn"><button type="button" class="zr-btn" data-vc="0">😵 還不熟</button><button type="button" class="zr-btn gold" data-vc="1">😊 記住了</button></div>' : '<div class="zr-ebtn"><button type="button" class="zr-btn gold" data-vflip>翻面看中文</button></div>')
      : '<div class="zr-fc"><b>' + esc(it.w) + '</b><small>選出正確的中文</small><button type="button" class="zr-say" data-say="' + esc(it.w) + '" aria-label="播放發音">🔊</button></div><div class="zr-vopts">' + it.o.map(function (z, i) { return '<button type="button" data-vq="' + i + '"' + (it.bad && it.bad.indexOf(i) >= 0 ? ' class="wrong" disabled' : '') + '>' + esc(z) + '</button>'; }).join('') + '</div><p class="zr-fb" id="zrFb"></p>';
    return '<section class="zr-c sess">' + cHead(ttl, S.i, S.list.length, '第 ' + (S.i + 1) + ' 個') + '<div class="zr-vs">' + body + '</div></section>' + side('<div class="zr-wsum"><b>' + (S.list.length - S.i) + '</b><span>個要複習</span></div>');
  }

  /* ---------- 讀後一句話：讀完用英文寫一句心得，只有老師看得到；老師可以按讚、寫評語（第五階段） ---------- */
  var NOTES = null;
  function noteBox(a) {
    var o = rd(), sent = o.nt && o.nt[a.id] === tday();
    return '<div class="zr-note"><b>💬 讀後一句話<small>（選填・只有老師看得到）</small></b>' + (sent ? '<p class="zr-nok">✅ 今天已經寫過這篇的心得了，老師回覆後會出現在「💬 心得」</p>' :
      '<div class="zr-nrow"><input type="text" id="zrNote" maxlength="120" placeholder="用英文寫一句話，例如：I like the cat in this story." autocomplete="off"><button type="button" class="zr-btn" data-zr="note">送出</button></div><label class="zr-nsh"><input type="checkbox" id="zrNsh"> 🌈 願意讓老師把這句話放到班級分享牆（只顯示角色名稱）</label><small class="zr-nhint">請不要寫電話、地址、密碼或網址；最多 120 個字。</small>') + '</div>';
  }
  function noteSend(btn) {
    var a = V.S && art(V.S.id), inp = document.getElementById('zrNote'); if (!a || !inp) return;
    var t = inp.value.replace(/\s+/g, ' ').trim();
    if (t.length < 3 || !/[a-z]{2,}/i.test(t)) return toast('請用英文寫一句話');
    btn.disabled = true;
    var sh = document.getElementById('zrNsh');
    qApi('readNote', { id: a.id, title: a.zt, text: t, share: !!(sh && sh.checked) }).then(function () {
      var o = rd(); o.nt = o.nt || {}; Object.keys(o.nt).forEach(function (k) { if (o.nt[k] !== tday()) delete o.nt[k]; }); o.nt[a.id] = tday(); save(o); NOTES = null;
      toast('已經送給老師了！'); paint();
    }).catch(function (e) { btn.disabled = false; toast('⚠️ ' + e.message); });
  }
  function loadNotes() {
    if (NOTES && NOTES.busy) return; var me = {}; NOTES = { busy: 1 }; loadNotes.p = me;
    qApi('readNotes', {}).then(function (j) { if (loadNotes.p === me) NOTES = j; }).catch(function (e) { if (loadNotes.p === me) NOTES = { err: e.message }; }).then(function () { if (V.pt === 'note' && loadNotes.p === me) showMile('note', true); });
  }
  function noteHtml() {
    if (!NOTES) loadNotes();
    var h = '<h3 class="zr-ph">💬 我的讀後心得</h3>';
    if (!NOTES || NOTES.busy) return popWrap(h + '<p class="zr-ptip">讀取中…</p>');
    if (NOTES.err) return popWrap(h + '<p class="zr-ptip">⚠️ ' + esc(NOTES.err) + '</p>');
    var L = NOTES.list || [];
    return popWrap(h + '<p class="zr-ptip">讀完文章後寫的英文心得，只有你和老師看得到；勾選「願意分享」的心得，老師核准後會放上班級分享牆。</p>' + (L.length ? '<ul class="zr-nl">' + L.map(function (x) {
      return '<li class="' + (x.fresh ? 'new' : '') + '"><small>' + esc(x.at.slice(5, 10).replace('-', '/')) + '・《' + esc(x.title) + '》</small><p>' + esc(x.text) + '</p>' + (x.like || x.cmt ? '<div class="zr-nfb">' + (x.like ? '<span>👍 老師按讚</span>' : '') + (x.cmt ? '<b>🧑‍🏫 ' + esc(x.by || '老師') + '：</b>' + esc(x.cmt) : '') + (x.fresh ? '<em>NEW</em>' : '') + '</div>' : '<div class="zr-nfb wait">等待老師回覆</div>') + (x.pub ? '<div class="zr-nsw">🌈 已放上班級分享牆・⭐ ' + (x.likes || 0) + '</div>' : x.share ? '<div class="zr-nsw wait">🌈 同意分享，等老師核准</div>' : '') + '</li>';
    }).join('') + '</ul>' : '<div class="zr-empty sm"><b>還沒有心得</b><p>讀完一篇文章，在結算畫面寫一句英文心得吧！</p></div>'));
  }
  /* ---------- 課文朗讀挑戰：讀完文章後一句一句跟著唸（瀏覽器語音辨識只回傳文字，不錄音、不存聲音；不發金幣）（第六階段） ---------- */
  var AL = null, ALV = { ok: ['✅', '辨識成功'], mid: ['🟡', '部分辨識'], bad: ['🔁', '請重試'] };
  function alOf(id) { var o = rd(); return (o.al && o.al[id]) || null; }
  function alStop() { if (AL && AL.r) try { AL.r.abort(); } catch (e) { } AL = null; bkStop(); }
  function alStart(id) {
    var a = art(id); if (!a) return;
    if (!shOK()) return toast('這個瀏覽器不能語音辨識，請用 Chrome 或 Edge 開啟（不會錄音）');
    ttsStop(); shStop(); alStop();
    V.S = { aloud: id, i: 0, res: [], tries: 0, last: null }; paint(); alPlay(false);
  }
  function alPlay(slow) { var S = V.S, a = S && S.aloud && art(S.aloud), t = a && a.tr[S.i]; if (!t) return; try { speechSynthesis.cancel(); } catch (e) { } speak(t[1], null, slow ? .6 : 0); }
  function alMic() {
    var S = V.S, a = S && S.aloud && art(S.aloud); if (!a || !a.tr[S.i]) return;
    if (AL) { alStop(); return paint(); }
    try { speechSynthesis.cancel(); } catch (e) { }
    var en = a.tr[S.i][1], SRc = window.SpeechRecognition || window.webkitSpeechRecognition, r;
    try { r = new SRc(); } catch (e) { return toast('這個瀏覽器不能使用語音辨識'); }
    r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 4; r.continuous = false;
    AL = { r: r }; S.last = null; paint();
    r.onresult = function (e) {
      if (V.S !== S || !AL || AL.r !== r) return;
      var alts = []; for (var k = 0; k < e.results.length; k++) for (var m = 0; m < e.results[k].length; m++) alts.push(e.results[k][m].transcript);
      var R = ZL().scoreSent(en, alts.length ? alts : ['']), lv = R.score >= 90 ? 'ok' : R.score >= 60 ? 'mid' : 'bad'; // 和發音練習相同：90 以上辨識成功、60 以上部分辨識
      S.last = { lv: lv, hit: R.hit };
      if (lv === 'bad') S.tries++; else S.res[S.i] = lv;
    };
    r.onerror = function (e) { if (e && e.error === 'not-allowed') toast('需要允許使用麥克風才能朗讀（不會錄音）'); else if (e && e.error === 'no-speech') toast('沒有聽到聲音，再試一次'); };
    r.onend = function () {
      if (AL && AL.r === r) AL = null; if (V.S !== S || !isOpen()) return;
      paint();
      if (S.last && S.last.lv === 'bad') setTimeout(function () { if (V.S === S && !AL) alPlay(true); }, 500); // 請重試：不算次數，自動放慢速再聽一次
      else if (S.last) { var at = S.i; setTimeout(function () { if (V.S === S && S.i === at && !AL) alNext(false); }, 1300); }
    };
    try { r.start(); } catch (e) { AL = null; toast('語音辨識無法啟動'); paint(); }
  }
  function alNext(skip) {
    var S = V.S, a = art(S.aloud); alStop();
    if (skip) S.res[S.i] = 'bad';
    S.i++; S.tries = 0; S.last = null;
    if (S.i >= a.tr.length) return alDone();
    paint(); alPlay(false);
  }
  function alDone() {
    var S = V.S, a = art(S.aloud), n = a.tr.length, c = { ok: 0, mid: 0, bad: 0 };
    for (var i = 0; i < n; i++) c[S.res[i] || 'bad']++;
    var pass = c.ok + c.mid >= Math.ceil(n * RA_PASS), st = !pass ? 0 : c.ok === n ? 3 : c.ok + c.mid === n ? 2 : 1;
    S.sum = { ok: c.ok, mid: c.mid, bad: c.bad, n: n, pass: pass, s: st };
    if (pass) {
      var o = rd(), old; o.al = o.al || {}; old = o.al[a.id] || {};
      o.al[a.id] = { d: tday(), ok: c.ok, mid: c.mid, n: n, at: Date.now(), s: Math.max(st, old.s || 0), k: (old.k || 0) + 1 }; save(o);
      qApi('readAloud', { id: a.id, ok: c.ok, mid: c.mid, n: n }).then(function () { S.sum.sent = 1; rdTitleSync(); }).catch(function (e) { S.sum.err = e.message; }).then(function () { if (V.S === S) paint(); });
    }
    paint();
  }
  function alHit(en, hit) { var k = 0; return String(en).split(/\s+/).filter(String).map(function (w) { var t = w.toLowerCase().replace(/[^a-z0-9']/g, ''); if (!t) return esc(w); var on = hit ? hit[k] : false; k++; return '<i class="' + (on ? 'on' : '') + '">' + esc(w) + '</i>'; }).join(' '); }
  function alSessHtml() {
    var S = V.S, a = art(S.aloud), T = a.tr, n = T.length, it = T[S.i], cnt = { ok: 0, mid: 0, bad: 0 };
    S.res.forEach(function (x) { if (x) cnt[x]++; });
    var dots = '<div class="zr-aldots">' + T.map(function (t, i) { return '<i class="' + (S.res[i] || '') + (i === S.i ? ' now' : '') + '">' + (i + 1) + '</i>'; }).join('') + '</div>';
    var side = function (h) { return '<aside class="zr-r sess"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>課文朗讀挑戰</b><i>' + esc(a.t) + '</i></div>' + h + '<button type="button" class="zr-go" data-zr="alback"><img src="' + UI + 'start.webp" alt=""><span>' + (it ? '先停在這裡' : '回到圖書館') + '</span></button></aside>'; };
    var tally = '<ul class="zr-altl"><li class="ok"><b>' + cnt.ok + '</b>✅ 辨識成功</li><li class="mid"><b>' + cnt.mid + '</b>🟡 部分辨識</li><li class="bad"><b>' + cnt.bad + '</b>⏭️ 跳過</li></ul>';
    if (!it) {
      var R = S.sum || {}, best = alOf(a.id);
      return '<section class="zr-c sess">' + cHead('課文朗讀挑戰', n, n) + dots + '<div class="zr-done al"><img src="' + UI + 'dragon.webp" alt=""><b>' + (R.pass ? '朗讀完成！' : '再練習一次吧！') + '</b>' + (R.pass ? starHtml(R.s, 'big') : '') +
        '<p>' + n + ' 句裡：辨識成功 ' + (R.ok || 0) + ' 句、部分辨識 ' + (R.mid || 0) + ' 句' + (R.bad ? '、跳過 ' + R.bad + ' 句' : '') + '<br>' + (R.pass ? (R.sent ? '已經記到你的朗讀紀錄，老師看得到完成的篇數。' : R.err ? '⚠️ ' + esc(R.err) : '記錄中…') : '要有 ' + Math.ceil(n * RA_PASS) + ' 句「辨識成功」或「部分辨識」才算完成。') + '</p>' +
        '<p class="zr-alnote">朗讀星代表瀏覽器聽懂了幾句，不是發音分數；不會錄音，也不會存聲音。</p><div class="zr-ebtn"><button type="button" class="zr-btn gold" data-al="again">🔁 再唸一次</button></div></div></section>' +
        side(tally + (best ? '<p class="zr-best">這篇最好：' + starHtml(best.s || 1) + '・完成 ' + (best.k || 1) + ' 次</p>' : ''));
    }
    var L = S.last, lv = L ? ALV[L.lv] : null, rec = !!AL;
    return '<section class="zr-c sess">' + cHead('課文朗讀挑戰', S.i, n, '第 ' + (S.i + 1) + ' / ' + n + ' 句') + dots +
      '<div class="zr-al"><div class="zr-alcard' + (L ? ' ' + L.lv : '') + '"><p class="zr-alen">' + (L && L.hit ? alHit(it[1], L.hit) : esc(it[1])) + '</p>' + (S.zh ? '<p class="zr-alzh">' + esc(it[0]) + '</p>' : '') + '</div>' +
      '<div class="zr-albtn"><button type="button" class="zr-btn" data-al="play">🔊 聽一次</button><button type="button" class="zr-btn" data-al="slow">🐢 慢慢聽</button><button type="button" class="zr-btn" data-al="zh">' + (S.zh ? '隱藏中文' : '看中文') + '</button></div>' +
      '<button type="button" class="zr-almic' + (rec ? ' rec' : '') + '" data-al="mic">' + (rec ? '🎙️ 聽你唸中…（再按一次停止）' : '🎤 按這裡開始唸') + '</button>' +
      '<p class="zr-allv ' + (L ? L.lv : '') + '">' + (lv ? lv[0] + ' ' + lv[1] + (L.lv === 'bad' ? '：先聽慢速的發音，再唸一次' : L.lv === 'mid' ? '：有幾個字沒聽清楚，繼續下一句' : '：唸得很清楚！') : rec ? '請對著麥克風唸出上面的句子' : '先按 🔊 聽一次，再按 🎤 跟著唸') + '</p>' +
      (S.tries >= 2 && !rec ? '<button type="button" class="zr-lnk" data-al="skip">這句先跳過 ›</button>' : '') + '</div></section>' +
      side(tally + '<ul class="zr-lvinfo"><li><b>🎤 怎麼算完成？</b><small>' + Math.ceil(n * RA_PASS) + ' 句以上「辨識成功」或「部分辨識」就完成；「請重試」不算次數，會自動放慢速再聽一次。</small></li><li><b>🔒 會錄音嗎？</b><small>不會。只用瀏覽器的語音辨識把聲音變成文字，不錄音、不存聲音。</small></li></ul>');
  }

  /* ---------- 我的書房：書架（收藏、重讀、朗讀紀錄）和閱讀護照（主題集章，集滿一頁由雲端核對後寄獎勵）（第六階段） ---------- */
  function favOf() { var f = rd().fav; return Array.isArray(f) ? f : []; }
  function favHas(id) { return favOf().indexOf(id) >= 0; }
  function favTog(id) { var o = rd(), f = Array.isArray(o.fav) ? o.fav : [], i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else f.unshift(id); o.fav = f.slice(0, 60); save(o); return i < 0; }
  function shelfHtml() {
    var o = rd(), f = V.sf || 'all', AL0 = o.al || {};
    var done = arts().filter(function (a) { return stars(a.id); }).sort(function (p, q) { return ((rec(q.id) || {}).at || 0) - ((rec(p.id) || {}).at || 0); });
    var fav = favOf().map(art).filter(Boolean), L = f === 'fav' ? fav : f === 'al' ? done.filter(function (a) { return AL0[a.id]; }) : fav.filter(function (a) { return !stars(a.id); }).concat(done);
    var alStars = Object.keys(AL0).reduce(function (t, k) { return t + (+(AL0[k] || {}).s || 1); }, 0);
    var rows = L.map(function (a) {
      var r = rec(a.id) || {}, al = AL0[a.id], fv = favHas(a.id);
      return '<li>' + (a.c ? '<img src="' + esc(a.c) + '" alt="" loading="lazy">' : '<i class="zr-noc">📖</i>') + '<div><b>' + esc(a.zt) + '</b><small>' + esc(a.t) + '</small><small>' + (r.c ? starHtml(stars(a.id)) + ' 最佳 ' + (r.best || 0) + ' 分・讀 ' + (r.n || 1) + ' 次' : '還沒讀完') + (al ? '・🎤 朗讀 ' + '★'.repeat(al.s || 1) : '') + '</small></div>' +
        '<span class="zr-sha"><button type="button" class="zr-fav2' + (fv ? ' on' : '') + '" data-fav="' + esc(a.id) + '" title="' + (fv ? '取消收藏' : '收藏') + '">' + (fv ? '♥' : '♡') + '</button><button type="button" class="zr-btn" data-reread="' + esc(a.id) + '">' + (r.c ? '重讀' : '去讀') + '</button>' + (r.c ? '<button type="button" class="zr-btn" data-book="' + esc(a.id) + '" title="有聲書">🎧</button>' : '') + (r.c && shOK() ? '<button type="button" class="zr-btn" data-aloud="' + esc(a.id) + '">🎤 朗讀</button>' : '') + '</span></li>';
    }).join('');
    var chips = '<div class="zr-shf">' + [['all', '📚 全部'], ['fav', '♥ 收藏'], ['al', '🎤 朗讀過']].map(function (x) { return '<button type="button" data-sf="' + x[0] + '"' + (f === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>';
    var empty = { all: ['書架還是空的', '讀完的文章會自動放上書架；<br>喜歡的文章按 ♡ 收藏，隨時回來重讀。'], fav: ['還沒有收藏的文章', '在文章封面右上角按 ♡ 就能收藏。'], al: ['還沒有朗讀過的文章', '讀完文章後，在結算畫面按「🎤 課文朗讀挑戰」。'] }[f];
    return '<section class="zr-c st">' + cHead('我的書房', 0, 0) + subTabs() + chips + (L.length ? '<ul class="zr-wl zr-shl">' + rows + '</ul>' : '<div class="zr-empty sh"><img src="' + UI + 'dragon.webp" alt=""><b>' + empty[0] + '</b><p>' + empty[1] + '</p></div>') + '</section>' +
      '<aside class="zr-r"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>我的書架</b><i>My Bookshelf</i></div><ul class="zr-shs"><li><b>' + done.length + '</b>讀完的文章</li><li><b>' + fav.length + '</b>收藏</li><li><b>' + Object.keys(AL0).length + '</b>朗讀完成</li><li><b>' + alStars + '</b>朗讀星</li></ul>' +
      '<ul class="zr-lvinfo"><li><b>♥ 收藏</b><small>喜歡的文章收藏起來，之後從書架直接重讀。</small></li><li><b>🎤 課文朗讀</b><small>讀完文章後一句一句跟著唸；完成就會得到朗讀星，老師看得到完成篇數。</small></li></ul>' +
      '<button type="button" class="zr-go" data-zr="mynotes"><img src="' + UI + 'start.webp" alt=""><span>💬 我的讀後心得</span></button></aside>';
  }
  function psCount() { var o = {}; arts().forEach(function (a) { if (stars(a.id)) o[a.th] = (o[a.th] || 0) + 1; }); return o; }
  function psCan() { var C = psCount(), P = rd().ps || {}, out = []; RP_TH.forEach(function (t) { for (var pg = 1; pg <= RP_PG.length; pg++) if ((C[t[0]] || 0) >= pg * RP_PER && !P[t[0] + pg]) out.push(t[0] + pg); }); return out; }
  var PS_IMG = { A: 'pets', F: 'family', S: 'school', H: 'hobby', D: 'food', N: 'science', W: 'world', X: 'reading' }; // 護照主題印章圖片（assets/read/stamp/）
  function psImg(th) { return '<img src="assets/read/stamp/stamp-' + (PS_IMG[th] || 'reading') + '.webp" alt="" loading="lazy">'; }
  function passHtml() {
    var C = psCount(), P = rd().ps || {}, N = {}, tot = 0, got = Object.keys(P).length;
    arts().forEach(function (a) { N[a.th] = (N[a.th] || 0) + 1; });
    var cards = RP_TH.map(function (t) {
      var have = C[t[0]] || 0, all = N[t[0]] || 0, pg = 1, can = [];
      while (pg < RP_PG.length && P[t[0] + pg] && have >= pg * RP_PER) pg++; // 顯示第一個還沒領的頁（集滿但還沒領就停在那一頁）
      var full = !!P[t[0] + RP_PG.length], on = full ? RP_PER : Math.max(0, Math.min(RP_PER, have - (pg - 1) * RP_PER));
      if (!all && !have) return ''; // 還沒有這個主題的文章
      for (var k = 1; k <= RP_PG.length; k++) if (have >= k * RP_PER && !P[t[0] + k]) can.push(k);
      tot += have;
      var st = ''; for (var i = 0; i < RP_PER; i++) st += '<i class="' + (i < on ? 'on' : '') + '">' + (i < on ? psImg(t[0]) : '') + '</i>';
      return '<li class="zr-pp' + (can.length ? ' can' : '') + '"><div class="zr-pph"><b>' + psImg(t[0]) + t[2] + '</b><small>讀完 ' + have + ' / ' + all + ' 篇</small></div><div class="zr-pps">' + st + '</div><small class="zr-ppg">' + (full ? '四頁都集滿了！' : '第 ' + pg + ' 頁：' + on + ' / ' + RP_PER) + '・已領 ' + RP_PG.filter(function (x, k2) { return P[t[0] + (k2 + 1)]; }).length + ' 頁</small>' +
        (can.length ? '<button type="button" class="zr-btn gold" data-psc="' + t[0] + can[0] + '">🎁 領第 ' + can[0] + ' 頁獎勵</button>' : '') + '</li>';
    }).join('');
    return '<section class="zr-c st">' + cHead('我的書房', 0, 0) + subTabs() + '<ul class="zr-ppl">' + cards + '</ul></section>' +
      '<aside class="zr-r"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>閱讀護照</b><i>Reading Passport</i></div><div class="zr-wsum"><b>' + got + '</b><span>頁已集滿</span></div><p class="zr-best">共蓋了 ' + tot + ' 個章</p>' +
      '<ul class="zr-lvinfo"><li><b>🛂 怎麼蓋章？</b><small>每讀完一篇文章，就在那篇的主題頁蓋一個章；同一個主題蓋滿 ' + RP_PER + ' 個章就集滿一頁。</small></li><li><b>🎁 集滿的獎勵</b><small>' + RP_PG.map(function (rw, i) { return '第 ' + (i + 1) + ' 頁：' + rwText(rw); }).join('<br>') + '<br>每個主題每一頁領一次，寄到信箱。</small></li></ul></aside>';
  }
  function psClaim(k, btn) {
    var th = k.charAt(0), pg = +k.slice(1), T = RP_TH.filter(function (x) { return x[0] === th; })[0]; btn.disabled = true; btn.textContent = '領取中…';
    qApi('readStamp', { th: th, pg: pg }).then(function (j) {
      var o = rd(); o.ps = o.ps || {}; o.ps[k] = 1; save(o);
      toast(j.already ? '這一頁的獎勵已經領過了' : '🛂 ' + T[2] + ' 第 ' + pg + ' 頁集滿！' + (j.local ? '已領取 ' : '獎勵已寄到信箱：') + rwText(j.rw || RP_PG[pg - 1]));
      rdTitleSync(); paint();
    }).catch(function (e) { toast('⚠️ ' + e.message); btn.disabled = false; btn.textContent = '🎁 領第 ' + pg + ' 頁獎勵'; });
  }

  /* ---------- 班級共讀：老師指定的 1～5 篇文章，全班一起累積篇次；讀完可以投「喜歡」星星（不開放留言）（第六階段） ---------- */
  function coList() { return CLS && CLS.ch ? CLS.ch.filter(function (c) { return (c.ids || []).length && c.st !== '已刪除' && tday() <= c.end; }) : []; }
  function coIds() { var o = []; coList().forEach(function (c) { c.ids.forEach(function (id) { if (o.indexOf(id) < 0) o.push(id); }); }); return o; }
  function coHtml() {
    var c = coList()[0]; if (!c) return '';
    var dn = c.myDone || [], pct = Math.min(100, Math.round(c.prog / Math.max(1, c.goal) * 100));
    return '<div class="zr-co"><div class="zr-coh"><small>📖 班級共讀・到 ' + esc(String(c.end).slice(5).replace('-', '/')) + '</small><b>' + esc(c.title) + '</b><i class="zr-bar"><u style="width:' + pct + '%"></u></i><small>全班 ' + c.prog + ' / ' + c.goal + ' 篇次・我讀了 ' + dn.length + ' / ' + c.ids.length + ' 篇</small></div>' +
      '<div class="zr-coarts">' + c.ids.map(function (id) { var a = art(id), me = dn.indexOf(id) >= 0; return a ? '<button type="button" class="' + (me ? 'done' : '') + '" data-co="' + esc(id) + '">' + (me ? '✅ ' : '📖 ') + esc(a.zt) + '</button>' : ''; }).join('') + '<button type="button" class="lk" data-zr="co">⭐ 投喜歡</button></div></div>';
  }
  function coLi(c) {
    var pct = Math.min(100, Math.round(c.prog / Math.max(1, c.goal) * 100)), rw = (c.rw || []).map(function (r) { return (r.k === 'starGem' ? '💎 ' : '🪙 ') + r.n; }).join('　'), lk = c.myLike || [], dn = c.myDone || [];
    return '<li class="zr-chl co' + (c.st === '已發放' ? ' got' : pct >= 100 ? ' can' : '') + '"><span><strong>📖 共讀：' + esc(c.title) + '</strong><small>' + esc(c.start) + '～' + esc(c.end) + '・全班讀完 ' + c.goal + ' 篇次' + (rw ? '・獎勵 ' + rw : '') + '</small><i class="zr-bar"><u style="width:' + pct + '%"></u></i><small>全班 ' + c.prog + ' / ' + c.goal + ' 篇次・' + c.joined + ' 人參加・我讀了 ' + dn.length + ' / ' + c.ids.length + ' 篇</small>' +
      '<ul class="zr-col">' + c.ids.map(function (id) {
        var a = art(id), me = dn.indexOf(id) >= 0, my = lk.indexOf(id) >= 0, can = !!stars(id) && !my;
        return '<li><button type="button" class="zr-coa' + (me ? ' done' : '') + '" data-co="' + esc(id) + '">' + (me ? '✅ ' : '📖 ') + esc(a ? a.zt : '文章載入中') + '</button><small>' + ((c.done || {})[id] || 0) + ' 人讀完</small><button type="button" class="zr-colk' + (my ? ' on' : '') + '" data-colike="' + esc(c.id + '|' + id) + '"' + (can ? '' : ' disabled') + ' title="' + (my ? '你已經投過喜歡了' : stars(id) ? '喜歡這篇就投一顆星' : '讀完這篇才能投') + '">' + (my ? '⭐' : '☆') + ' ' + ((c.likes || {})[id] || 0) + '</button></li>';
      }).join('') + '</ul></span><em>' + (c.st === '已發放' ? '獎勵已寄出' : pct >= 100 ? '達成！等老師發獎勵' : '進行中') + '</em></li>';
  }
  function coLike(btn) {
    var k = btn.dataset.colike.split('|'), cid = k[0], id = k.slice(1).join('|'); btn.disabled = true;
    qApi('readCoLike', { cid: cid, id: id }).then(function (j) {
      var c = CLS && (CLS.ch || []).filter(function (x) { return x.id === cid; })[0];
      if (c) { c.likes = c.likes || {}; c.likes[id] = j.n; if ((c.myLike || []).indexOf(id) < 0) c.myLike = (c.myLike || []).concat([id]); }
      toast(j.already ? '你已經投過這篇了' : '⭐ 投了一顆喜歡星星！'); showMile('cls', true);
    }).catch(function (e) { btn.disabled = false; toast('⚠️ ' + e.message); });
  }
  /* ---------- 有聲書：整篇自動朗讀，唸到的句子和單字會亮起來；可以調速度、單句重複、聽力模式（第七階段） ---------- */
  var BK = null, BKR = [['vslow', '很慢', .5], ['slow', '慢', .7], ['normal', '正常', .9], ['fast', '快', 1.1]];
  function bkRate() { var k = localStorage.getItem('astra_bookrate') || 'normal'; return BKR.filter(function (r) { return r[0] === k; })[0] || BKR[2]; }
  function bkStop() { if (V.S && V.S.book) V.S.play = false; if (!BK) return; clearInterval(BK.tm); BK = null; try { speechSynthesis.cancel(); } catch (e) { } }
  function bkStart(id) { if (!art(id)) return; alStop(); ttsStop(); shStop(); V.S = { book: id, i: 0, loop: false, hide: false, zh: false, play: false }; paint(); }
  function bkWords(t) { var out = [], re = /\S+/g, m; while ((m = re.exec(t))) out.push([m.index, m[0]]); return out; }
  function bkMark() { // 不重畫整頁：只換亮起來的句子和單字
    var S = V.S; if (!S || !S.book) return; var a = art(S.book), n = a ? a.tr.length : 1;
    document.querySelectorAll('#zrOv .zr-bks').forEach(function (el, k) {
      el.classList.toggle('now', k === S.i);
      el.querySelectorAll('.zr-bkw').forEach(function (w, j) { var on = k === S.i && BK && BK.w === j; w.classList.toggle('on', !!on); w.classList.toggle('past', k === S.i && !!BK && j < BK.w); });
    });
    var cur = document.querySelectorAll('#zrOv .zr-bks')[S.i]; if (cur && cur.scrollIntoView) try { cur.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { }
    var pb = document.querySelector('#zrOv [data-bk="play"]'); if (pb) pb.textContent = S.play ? '⏸ 暫停' : '▶ 播放';
    var pl = document.querySelector('#zrOv .zr-c .zr-pl b'), pr = document.querySelector('#zrOv .zr-c .zr-pb i'); if (pl) pl.textContent = (S.i + 1) + ' / ' + n; if (pr) pr.style.width = Math.round((S.i + 1) / n * 100) + '%';
  }
  function bkPlay() {
    var S = V.S, a = S && S.book && art(S.book); if (!a) return;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return toast('這個瀏覽器不支援語音播放');
    bkStop(); S.play = true;
    var tk = {}, t = a.tr[S.i][1], W = bkWords(t), r = bkRate()[2], u;
    BK = { tk: tk, w: -1, tm: 0, bd: false };
    var mine = function () { return BK && BK.tk === tk && V.S === S; };
    var setW = function (k) { if (!mine()) return; BK.w = k; bkMark(); };
    try { u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = r; voice(u); } catch (e) { S.play = false; BK = null; return toast('語音播放失敗'); }
    u.onstart = function () { if (!mine()) return; setW(0); BK.tm = setInterval(function () { if (!mine() || BK.bd) { if (BK && BK.tk === tk) clearInterval(BK.tm); return; } if (BK.w < W.length - 1) setW(BK.w + 1); }, Math.round(360 / r)); }; // 不會回報單字位置的聲音：用估計的速度往前亮
    u.onboundary = function (e) { if (!mine() || (e.name && e.name !== 'word')) return; BK.bd = true; var ci = e.charIndex, k = 0; while (k < W.length - 1 && W[k + 1][0] <= ci) k++; setW(k); };
    var done = function () {
      if (!mine()) return; clearInterval(BK.tm); BK.w = W.length; bkMark();
      if (!S.play) return;
      if (!S.loop) S.i++;
      if (S.i >= a.tr.length) { S.i = a.tr.length - 1; S.play = false; BK = null; bkDone(a); return paint(); }
      setTimeout(function () { if (V.S === S && S.play && BK && BK.tk === tk) bkPlay(); }, S.loop ? 700 : 300);
    };
    u.onend = done; u.onerror = function (e) { if (e && /interrupted|canceled/.test(e.error)) return; done(); };
    bkMark(); speechSynthesis.speak(u);
  }
  function bkDone(a) { var o = rd(); o.bk = o.bk || {}; var x = o.bk[a.id] || {}; o.bk[a.id] = { n: (x.n || 0) + 1, at: Date.now() }; save(o); toast('🎧 整篇聽完了！'); }
  function bkHtml() {
    var S = V.S, a = art(S.book); if (!a) { V.S = null; return libHtml(); }
    var n = a.tr.length, rt = bkRate()[0], bk = (rd().bk || {})[a.id];
    var tools = '<div class="zr-bkt"><button type="button" class="zr-btn gold" data-bk="play">' + (S.play ? '⏸ 暫停' : '▶ 播放') + '</button><button type="button" class="zr-btn" data-bk="prev" title="上一句">⏮</button><button type="button" class="zr-btn" data-bk="next" title="下一句">⏭</button>' +
      '<button type="button" class="zr-btn' + (S.loop ? ' on' : '') + '" data-bk="loop">🔁 單句重複</button><button type="button" class="zr-btn' + (S.hide ? ' on' : '') + '" data-bk="hide">👂 聽力模式</button><button type="button" class="zr-btn' + (S.zh ? ' on' : '') + '" data-bk="zh">中文</button>' +
      '<span class="zr-rate" role="group" aria-label="朗讀速度">' + BKR.map(function (r) { return '<button type="button" data-bkr="' + r[0] + '"' + (r[0] === rt ? ' class="on"' : '') + '>' + r[1] + '</button>'; }).join('') + '</span>' + voiceSel() + '</div>';
    var body = '<div class="zr-bk' + (S.hide ? ' hide' : '') + '">' + a.tr.map(function (t, i) { return '<div class="zr-bks' + (i === S.i ? ' now' : '') + '" data-bs="' + i + '"><em>' + (i + 1) + '</em><p>' + bkWords(t[1]).map(function (w) { return '<span class="zr-bkw">' + esc(w[1]) + '</span>'; }).join(' ') + '</p>' + (S.zh ? '<small>' + esc(t[0]) + '</small>' : '') + '</div>'; }).join('') + '</div>';
    return '<section class="zr-c sess">' + cHead('🎧 有聲書', S.i + 1, n, '句子') + tools + body + '</section>' +
      '<aside class="zr-r sess"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>' + esc(a.zt) + '</b><i>' + esc(a.t) + '</i></div><div class="zr-cover sm">' + (a.c ? '<img src="' + esc(a.c) + '" alt="">' : '<i>📖</i>') + '</div>' +
      '<ul class="zr-lvinfo"><li><b>🎧 怎麼聽？</b><small>按「▶ 播放」整篇自動朗讀，唸到的字會亮起來；點任何一句就從那一句開始。</small></li><li><b>👂 聽力模式</b><small>把文字遮起來只用聽的；聽不懂再關掉聽力模式看文字。</small></li></ul>' +
      (bk ? '<p class="zr-best">這篇已經聽完 ' + bk.n + ' 次</p>' : '') + '<button type="button" class="zr-go" data-zr="bkback"><img src="' + UI + 'start.webp" alt=""><span>回到圖書館</span></button></aside>';
  }

  /* ---------- 智慧複習：錯題和生字依遺忘曲線複習；答對後 1、3、7 天再出現，答錯就提前到明天（只記錄，不發獎勵）（第七階段） ---------- */
  var RV_GAP = [1, 3, 7], RV_DAY = 5, RV_BOX = ['新題目', '1 天盒・1 天後再見', '3 天盒・3 天後再見', '7 天盒・7 天後再見'];
  function rvOf(o) { o = o || rd(); if (!o.rv || typeof o.rv !== 'object') o.rv = {}; if (!o.rv.it || typeof o.rv.it !== 'object') o.rv.it = {}; if (!o.rv.days || typeof o.rv.days !== 'object') o.rv.days = {}; return o.rv; }
  function dayAdd(n) { return tday(Date.now() + n * 864e5); }
  function rvAll() { // 可以複習的：錯題（文章還在）＋還沒記住的生字
    var o = rd(), R = rvOf(o), out = [];
    o.wrong.forEach(function (w) { if (artW(w)) out.push({ k: 'w', rk: 'w:' + w.key, w0: w, st: R.it['w:' + w.key] || {} }); });
    vocOf().forEach(function (x) { var k = 'v:' + String(x.w).toLowerCase(); if (!x.m) out.push({ k: 'v', rk: k, v0: x, st: R.it[k] || {} }); });
    return out;
  }
  function rvDue() { var t = tday(); return rvAll().filter(function (x) { return !x.st.due || x.st.due <= t; }).sort(function (p, q) { var a = p.st.due || '9', b = q.st.due || '9'; return a < b ? -1 : a > b ? 1 : 0; }); } // 到期的先複習，新題目排後面
  function rvToday() { return rvOf().days[tday()] || { n: 0, ok: 0 }; }
  function rvLeft() { return Math.min(rvDue().length, Math.max(0, RV_DAY - rvToday().n)); }
  function rvStreak() { var D = rvOf().days, st = 0, t = Date.now(); if (!(D[tday(t)] && D[tday(t)].n)) t -= 864e5; while (D[tday(t)] && D[tday(t)].n) { st++; t -= 864e5; } return st; }
  function rvQ(q) { return String(q.t === 'order' ? q.zh : q.q || q.zh || QT[q.t] || '').slice(0, 70); }
  function rvStart(more) {
    var D = rvDue(), L = D.slice(0, more ? RV_DAY : Math.max(1, RV_DAY - rvToday().n)); if (!L.length) return toast('今天沒有要複習的題目了');
    var pool = vocOf().map(function (x) { return x.z; }); arts().forEach(function (a) { a.v.forEach(function (v) { if (pool.indexOf(v[1]) < 0) pool.push(v[1]); }); });
    V.S = { rv: true, wrongMode: true, i: 0, ok: 0, list: L.map(function (x) {
      if (x.k === 'w') { var q = JSON.parse(JSON.stringify(x.w0.q)); q.bad = []; q.typed = []; if (q.tiles) q.tiles = q.opt ? shuffle(q.opt.map(function (y, i) { return i; })) : scramble(q.tk); return { k: 'w', rk: x.rk, key: x.w0.key, id: x.w0.id, q: q, bx: x.st.bx || 0 }; }
      var wr = shuffle(pool.filter(function (z) { return z && z !== x.v0.z; })).slice(0, 3); return { k: 'v', rk: x.rk, w: x.v0.w, z: x.v0.z, id: x.v0.id, o: shuffle(wr.concat([x.v0.z])), bx: x.st.bx || 0 };
    }) };
    paint(); var f = V.S.list[0]; if (f && f.k === 'v') say(f.w);
  }
  function rvMark(it, first) { // 答完一題：放進下一個記憶盒（答錯回到 1 天盒，明天再複習）；第 3 盒再答對就算記住了
    var o = rd(), R = rvOf(o), st = R.it[it.rk] || { bx: 0 }, t = tday(), d = R.days[t] = R.days[t] || { n: 0, ok: 0 };
    d.n++; if (first) { d.ok++; V.S.ok++; st.bx = (st.bx || 0) + 1; } else st.bx = 1;
    if (first && st.bx > RV_GAP.length) {
      delete R.it[it.rk]; it.gone = 1;
      if (it.k === 'w') o.wrong = o.wrong.filter(function (w) { return w.key !== it.key; });
      else (o.voc || []).forEach(function (x) { if (x.w === it.w) { x.m = 1; x.ok = Math.max(2, x.ok || 0); x.lt = Date.now(); } });
    } else { st.due = dayAdd(first ? RV_GAP[st.bx - 1] : 1); R.it[it.rk] = st; }
    Object.keys(R.days).sort().slice(0, -60).forEach(function (k) { delete R.days[k]; });
    save(o);
  }
  function rvFlush(S) { // 今天複習了幾題交給雲端（老師看得到；不發獎勵）
    var d = rvToday(); if (!d.n || (S && S.sent === d.n)) return; if (S) S.sent = d.n;
    qApi('readReview', { n: d.n, ok: d.ok }).then(function () { rdTitleSync(); }).catch(function () { });
  }
  function rvBoxes() { var A = rvAll(), c = [0, 0, 0, 0]; A.forEach(function (x) { c[Math.min(3, x.st.bx || 0)]++; }); return '<ul class="zr-rvb">' + c.map(function (n, i) { return '<li><b>' + n + '</b><small>' + ['新題目', '1 天盒', '3 天盒', '7 天盒'][i] + '</small></li>'; }).join('') + '</ul>'; }
  function rvHtml() {
    var D = rvDue(), td = rvToday(), left = rvLeft(), A = rvAll(), tm = dayAdd(1), nx = A.filter(function (x) { return x.st.due === tm; }).length, days = rvOf().days, tot = Object.keys(days).filter(function (k) { return days[k].n > 0; }).length;
    var rows = D.slice(0, 12).map(function (x) { var a = x.k === 'w' && art(x.w0.id); return '<li><i class="zr-rvi">' + (x.k === 'w' ? '📕' : '📒') + '</i><div><small>' + (x.k === 'w' ? '<em>' + QT[x.w0.q.t] + '</em>' + esc(a ? a.zt : '') : '<em>生字</em>' + esc(x.v0.z)) + '</small><b>' + esc(x.k === 'w' ? rvQ(x.w0.q) : x.v0.w) + '</b></div><span class="zr-rvbx">' + RV_BOX[Math.min(3, x.st.bx || 0)].split('・')[0] + '</span></li>'; }).join('');
    var go = left ? '<button type="button" class="zr-go" data-zr="rvgo"><img src="' + UI + 'start.webp" alt=""><span>開始今日複習</span></button>' : D.length ? '<button type="button" class="zr-go" data-zr="rvmore"><img src="' + UI + 'start.webp" alt=""><span>再複習 ' + Math.min(RV_DAY, D.length) + ' 題</span></button>' : '<button type="button" class="zr-go" disabled><img src="' + UI + 'start.webp" alt=""><span>今天沒有要複習的</span></button>';
    return '<section class="zr-c st">' + cHead('我的書房', 0, 0) + subTabs() + (D.length ? '<p class="zr-rvh">今天到期的題目（' + D.length + ' 題，先複習最早到期的）</p><ul class="zr-wl zr-rvl">' + rows + '</ul>' : '<div class="zr-empty"><img src="' + UI + 'dragon.webp" alt=""><b>' + (A.length ? '今天的題目都複習完了！' : '還沒有要複習的題目') + '</b><p>' + (A.length ? '明天有 ' + nx + ' 題要複習，記得回來喔。' : '閱讀挑戰答錯的題目、收進生字本的單字，<br>會依照遺忘曲線自動排進每天的複習。') + '</p></div>') + '</section>' +
      '<aside class="zr-r"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>智慧複習</b><i>Smart Review</i></div><div class="zr-wsum"><b>' + left + '</b><span>' + (left ? '題今天要複習' : td.n ? '今天完成了 ✅' : '題今天要複習') + '</span></div><p class="zr-best">今天複習 ' + td.n + ' 題・答對 ' + td.ok + ' 題・連續 ' + rvStreak() + ' 天・共 ' + tot + ' 天</p>' + rvBoxes() +
      '<ul class="zr-lvinfo"><li><b>🧠 記憶盒</b><small>每天 ' + RV_DAY + ' 題。第一次就答對會放進下一個盒子，1、3、7 天後再出現；答錯就回到 1 天盒，明天再複習。7 天盒再答對就算記住了。</small></li></ul>' + go + '</aside>';
  }
  function rvSessHtml() {
    var S = V.S, it = S.list[S.i], n = S.list.length;
    var side = function (h) { return '<aside class="zr-r sess"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>智慧複習</b><i>Smart Review</i></div>' + h + '<button type="button" class="zr-go" data-zr="rvback"><img src="' + UI + 'start.webp" alt=""><span>' + (it ? '先停在這裡' : '回到智慧複習') + '</span></button></aside>'; };
    if (!it) {
      if (!S.flushed) { S.flushed = 1; setTimeout(function () { rvFlush(S); }, 0); }
      var m = S.list.filter(function (x) { return x.gone; }).length;
      return '<section class="zr-c sess">' + cHead('智慧複習', n, n) + '<div class="zr-done"><img src="' + UI + 'dragon.webp" alt=""><b>複習完成！</b><p>第一次就答對 ' + S.ok + ' / ' + n + ' 題' + (m ? '，有 ' + m + ' 題已經完全記住了 🎉' : '') + '<br>答對的題目會在 1、3、7 天後再出現；答錯的明天再複習一次。</p></div></section>' + side(rvBoxes());
    }
    var body;
    if (it.k === 'w') { var a = artW(it), q = it.q; body = '<div class="zr-fix"><div class="zr-psg"><b>📕 錯題・《' + esc(a ? a.zt : '') + '》：答案藏在發光的句子裡</b><p>' + (a ? sents(a).map(function (s, i) { return i === q.ev ? '<mark id="zrEv">' + esc(s) + '</mark>' : esc(s); }).join(' ') : '') + '</p></div><div class="zr-q">' + qBody(q, 'fix') + '</div></div>'; }
    else body = '<div class="zr-vs"><div class="zr-fc"><b>' + esc(it.w) + '</b><small>📒 生字：選出正確的中文</small><button type="button" class="zr-say" data-say="' + esc(it.w) + '" aria-label="播放發音">🔊</button></div><div class="zr-vopts">' + it.o.map(function (z, i) { return '<button type="button" data-vq="' + i + '"' + (it.bad && it.bad.indexOf(i) >= 0 ? ' class="wrong" disabled' : '') + '>' + esc(z) + '</button>'; }).join('') + '</div><p class="zr-fb" id="zrFb"></p></div>';
    return '<section class="zr-c sess">' + cHead('智慧複習', S.i, n, '第 ' + (S.i + 1) + ' 題') + body + '</section>' + side('<div class="zr-wsum"><b>' + (n - S.i) + '</b><span>題要複習</span></div><p class="zr-best">這題在：' + RV_BOX[Math.min(3, it.bx)] + '</p>');
  }

  /* ---------- 主題閱讀活動：活動期間讀完指定主題的文章；進度和獎勵都由伺服器確認（第七階段） ---------- */
  var EV = null;
  function loadEv() {
    var me = {}; loadEv.p = me;
    qApi('readEvents', {}).then(function (j) { if (loadEv.p !== me) return; EV = j.list || []; if (EV.length && isOpen() && !V.S && V.tab !== 'wrong' && !document.querySelector('#zrOv .zr-pop')) { var g = document.getElementById('zrGrid'), y = g ? g.scrollTop : 0; paint(); var g2 = document.getElementById('zrGrid'); if (g2) g2.scrollTop = y; } }).catch(function () { if (loadEv.p === me) EV = []; });
  }
  function evList() { return (EV || []).filter(function (e) { return tday() <= e.end || (e.n >= e.goal && !e.got); }); }
  function evTh(th) { return RP_TH.filter(function (x) { return x[0] === th; })[0]; }
  function evOf(a) { return evList().filter(function (e) { return !e.got && e.n < e.goal && tday() <= e.end && !!e.th && e.th === a.th; /* 「全部主題」的活動不在每張卡上標 */ })[0] || null; }
  function evHtml() {
    return evList().map(function (e) {
      var T = evTh(e.th), pct = Math.min(100, Math.round(e.n / Math.max(1, e.goal) * 100)), can = e.n >= e.goal && !e.got;
      var rw = rwText(e.rw) + (e.ttn ? (e.rw.length ? '・' : '') + '🎖️ 稱號「' + esc(e.ttn) + '」' : '');
      return '<div class="zr-ev' + (can ? ' can' : e.got ? ' got' : '') + '">' + (T ? psImg(T[0]) : '<i class="zr-evi">🌟</i>') + '<div class="zr-evh"><small>🌟 主題閱讀活動・' + esc(String(e.start).slice(5).replace('-', '/')) + '～' + esc(String(e.end).slice(5).replace('-', '/')) + '</small><b>' + esc(e.title) + '</b><i class="zr-bar"><u style="width:' + pct + '%"></u></i><small>讀完 ' + (T ? '「' + T[2] + '」' : '任何主題的') + '文章 ' + Math.min(e.n, e.goal) + ' / ' + e.goal + ' 篇・獎勵 ' + rw + '</small></div>' +
        (e.got ? '<em>已領取</em>' : can ? '<button type="button" class="zr-btn gold" data-evc="' + esc(e.id) + '">🎁 領取</button>' : '<em class="go">加油！</em>') + '</div>';
    }).join('');
  }
  function evClaim(id, btn) {
    btn.disabled = true; btn.textContent = '領取中…';
    qApi('readEvReward', { id: id }).then(function (j) {
      var o = rd(); o.evg = o.evg || {}; o.evg[id] = 1; save(o);
      var e = (EV || []).filter(function (x) { return x.id === id; })[0]; if (e) e.got = true;
      toast(j.already ? '這個活動的獎勵已經領過了' : '🌟 活動完成！' + (j.rw && j.rw.length ? (j.local ? '已領取 ' : '獎勵已寄到信箱：') + rwText(j.rw) : '') + (j.tt ? '・獲得稱號「' + j.tt + '」' : ''));
      rdTitleSync(); paint();
    }).catch(function (e) { toast('⚠️ ' + e.message); btn.disabled = false; btn.textContent = '🎁 領取'; });
  }

  /* ---------- 班級分享牆：學生同意分享、老師核准的讀後一句話；同學只能按「喜歡」，不能留言（第七階段） ---------- */
  function wallHtml() {
    var h = '<h3 class="zr-ph">🌈 班級分享牆</h3>';
    if (!CLS || CLS.busy) { if (!CLS) loadCls(); return popWrap(h + '<p class="zr-pnote">載入中…</p>'); }
    if (CLS.err) return popWrap(h + '<p class="zr-pnote">⚠️ ' + esc(CLS.err) + '</p>');
    if (!CLS.cls) return popWrap(h + '<p class="zr-pnote">你還沒有加入班級。請老師把你加入班級後，就能看到班級分享牆。</p>');
    var L = CLS.wall || [];
    return popWrap(h + '<p class="zr-ptip">同學讀完文章寫的一句話（同學同意分享、老師核准後才會出現；只顯示角色名稱）。喜歡就按 ⭐，不開放留言。</p>' + (L.length ? '<ul class="zr-wall">' + L.map(function (x) {
      return '<li class="' + (x.me ? 'me' : '') + '"><small>' + esc(x.cn) + (x.me ? '（我）' : '') + '・《' + esc(x.title) + '》</small><p>' + esc(x.text) + '</p><button type="button" class="zr-colk' + (x.my ? ' on' : '') + '" data-wlk="' + esc(x.id) + '"' + (x.me || x.my ? ' disabled' : '') + ' title="' + (x.me ? '自己的心得不能按' : x.my ? '你已經按過喜歡了' : '喜歡這句話') + '">' + (x.my ? '⭐' : '☆') + ' ' + x.like + '</button></li>';
    }).join('') + '</ul>' : '<div class="zr-empty sm"><b>分享牆還是空的</b><p>寫讀後一句話時勾選「願意分享」，老師核准後就會出現在這裡。</p></div>'));
  }
  function wallLike(btn) {
    var id = btn.dataset.wlk; btn.disabled = true;
    qApi('readWallLike', { id: id }).then(function (j) {
      var x = CLS && (CLS.wall || []).filter(function (y) { return y.id === id; })[0]; if (x) { x.like = j.n; x.my = true; }
      toast(j.already ? '你已經按過喜歡了' : '⭐ 按了喜歡！'); showMile('wall', true);
    }).catch(function (e) { btn.disabled = false; toast('⚠️ ' + e.message); });
  }
  /* ---------- 閱讀流程 ---------- */
  function start(id, fresh) {
    var a = art(id); if (!a) return; if (!isOpenArt(a)) return toast('先完成前一篇');
    var o = rd(), cur = o.cur;
    if (!fresh && cur && cur.id === id && cur.qs && cur.qs.length) V.S = cur;
    else V.S = { id: id, step: 0, seg: 1, wi: 0, w5: w5Qs(a), qs: makeQs(a), qi: 0, res: [], fi: 0, zh: {}, t0: Date.now() };
    o.cur = V.S; o.last = id; save(o);
    if (ZL().setLast) ZL().setLast('read', '閱讀探索・' + a.zt);
    paint();
  }
  function keep() { if (!V.S || V.S.wrongMode || V.S.voc || V.S.aloud) return; var o = rd(); o.cur = V.S; save(o); }
  function goStep(n) { ttsStop(); shStop(); V.S.step = n; V.S.lock = false; keep(); paint(); }
  function sessHtml() {
    var S = V.S, a = S.wrongMode ? null : art(S.id);
    if (S.wrongMode) return wrongSessHtml();
    var c = ['stepVocab', 'stepRead', 'stepW5', 'stepQuiz', 'stepFix', 'stepEnd'][S.step];
    var cta = ctaOf(S, a);
    return '<section class="zr-c sess">' + ({ stepVocab: vocabStep, stepRead: readStep, stepW5: w5Step, stepQuiz: quizStep, stepFix: fixStep, stepEnd: endStep })[c](a, S) + '</section>' +
      '<aside class="zr-r sess"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>' + esc(a.zt) + '</b><i>' + esc(a.t) + '</i></div>' +
      '<ol class="zr-steps">' + STEPS.map(function (s, i) {
        var st = i < S.step ? 'done' : i === S.step ? 'now' : '';
        if (i === 4 && S.step > 4 && S.nofix) st = 'skip';
        return '<li class="' + st + '"><span>' + s[0] + '</span><b>' + (i + 1) + '. ' + s[1] + '</b>' + (st === 'done' ? '<em>✓</em>' : st === 'skip' ? '<em class="sk">全對免訂正</em>' : '') + '</li>';
      }).join('') + '</ol>' +
      '<button type="button" class="zr-go" data-zr="next"' + (cta[1] ? '' : ' disabled') + '><img src="' + UI + 'start.webp" alt=""><span' + (cta[0].length > 5 ? ' class="sm"' : '') + '>' + cta[0] + '</span></button>' +
      (S.step < 5 ? '<button type="button" class="zr-lnk" data-zr="quit">離開（會保留進度）</button>' : '<button type="button" class="zr-lnk" data-zr="lib">回到圖書館</button>') + '</aside>';
  }
  function ctaOf(S, a) {
    if (S.step === 0) return ['開始閱讀故事', 1];
    if (S.step === 1) { var n = segs(a).length; return S.seg < n ? ['下一段（' + S.seg + ' / ' + n + '）', 1] : ['開始 5W1H 探索', 1]; }
    if (S.step === 2) return S.wi >= S.w5.length ? ['開始閱讀挑戰', 1] : ['完成探索後繼續', 0];
    if (S.step === 3) return ['作答中 ' + Math.min(S.qi + 1, S.qs.length) + ' / ' + S.qs.length, 0];
    if (S.step === 4) return ['訂正中', 0];
    var nx = nextArt(a); return nx ? ['下一篇', 1] : ['回到圖書館', 1];
  }
  function nextArt(a) { if (!a.n) return null; var l = arts().filter(function (x) { return x.lv === a.lv && x.n; }), i = l.indexOf(a); return l[i + 1] && isOpenArt(l[i + 1]) ? l[i + 1] : null; }
  function next() {
    var S = V.S, a = art(S.id);
    if (S.step === 0) return goStep(1);
    if (S.step === 1) { if (S.seg < segs(a).length) { S.seg++; keep(); paint(); var g = document.querySelector('#zrOv .zr-segs'); if (g) g.scrollTop = g.scrollHeight; return; } return goStep(2); }
    if (S.step === 2 && S.wi >= S.w5.length) return goStep(3);
    if (S.step === 5) { var nx = nextArt(a); V.S = null; if (nx) { V.sel = nx.id; start(nx.id, true); } else paint(); }
  }

  /* ① 認識單字 */
  function vocabStep(a) {
    return cHead('認識重點單字', 0, 0) + '<p class="zr-tip">閱讀之前，先認識這篇文章的重點單字。按 🔊 聽發音，按 ☆ 收進生字本。</p><div class="zr-vg">' + a.v.map(function (v) {
      var w = v[0].split('/')[0].trim(), ex = sents(a).filter(function (s) { return new RegExp('\\b' + w.replace(/[-]/g, '\\-').replace(/ /g, '\\s+') + '(s|es)?\\b', 'i').test(s); })[0] || '';
      var exh = ex ? esc(ex).replace(new RegExp('\\b(' + w.replace(/[-]/g, '\\-').replace(/ /g, '\\s+') + '(s|es)?)\\b', 'i'), '<u>$1</u>') : '';
      return '<div class="zr-wc"><button type="button" class="zr-say" data-say="' + esc(v[0].replace(/\//g, ' ')) + '" aria-label="播放發音">🔊</button>' + vocBtn(v[0], v[1], a.id) + '<div><b>' + esc(v[0]) + '</b><span>' + esc(v[1]) + '</span>' + (exh ? '<p>' + exh + '</p>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  /* ② 故事閱讀 */
  function readStep(a, S) {
    var G = segs(a), n = Math.min(S.seg, G.length);
    var rt = rate()[0], sh = shOK();
    return cHead('故事閱讀', n, G.length, '段落') + '<div class="zr-rtools"><button type="button" class="zr-btn" data-rall>' + (TTS.on ? '⏹ 停止朗讀' : '🔊 朗讀全文') + '</button><span class="zr-rate" role="group" aria-label="朗讀速度">' + RATE.map(function (r) { return '<button type="button" data-rate="' + r[0] + '"' + (r[0] === rt ? ' class="on"' : '') + '>' + r[1] + '</button>'; }).join('') + '</span>' + voiceSel() + '<button type="button" class="zr-btn" data-zhall>' + (S.zhAll ? '隱藏全部中文' : '顯示全部中文') + '</button><span class="zr-vtip" id="zrVtip">點<u>畫底線</u>的單字看中文' + (sh ? '・按 🎤 跟著唸' : '') + '</span></div>' +
      '<div class="zr-segs">' + (a.c ? '<figure class="zr-rcv"><img src="' + esc(a.c) + '" alt=""><figcaption>' + esc(a.t) + '<small>' + esc(a.zt) + '</small></figcaption></figure>' : '') + G.slice(0, n).map(function (g, i) {
        var en = g.map(function (j) { return a.tr[j][1]; }).join(' '), zh = g.map(function (j) { return a.tr[j][0].replace(/（[^）]*）|\([^)]*\)/g, ''); }).join('');
        var show = S.zhAll || S.zh[i];
        return '<div class="zr-seg' + (i === n - 1 ? ' new' : '') + '"><em>' + (i + 1) + '</em><p>' + vocabHtml(a, en) + '</p><div class="zr-sbtn"><button type="button" class="zr-say" data-say="' + esc(en) + '" aria-label="朗讀這一段">🔊</button>' + (sh ? '<button type="button" class="zr-say zr-mic' + (SH && SH.i === i ? ' rec' : '') + '" data-sh="' + i + '" aria-label="跟著唸這一段">' + (SH && SH.i === i ? '🎙️' : '🎤') + '</button>' : '') + '<button type="button" class="zr-zh" data-zh="' + i + '">' + (show ? '隱藏中文' : '中文') + '</button></div>' + (show ? '<p class="zr-tz">' + esc(zh) + '</p>' : '') + shHtml(en, (S.sh || {})[i]) + '</div>';
      }).join('') + (a.g && n >= G.length ? '<div class="zr-gram"><b>文法補充站</b>' + esc(a.g).replace(/\n/g, '<br>') + '</div>' : '') + '</div>';
  }
  /* ③ 5W1H */
  function w5Step(a, S) {
    if (S.wi >= S.w5.length) return cHead('5W1H 閱讀探索', S.w5.length, S.w5.length) + '<div class="zr-done"><img src="' + UI + 'dragon.webp" alt=""><b>探索完成！</b><p>你已經找出故事裡的重要線索，<br>接下來挑戰閱讀理解吧！</p></div>';
    var w = S.w5[S.wi], K = W5[w.k] || W5.What;
    return cHead('5W1H 閱讀探索', S.wi, S.w5.length) + '<div class="zr-q"><span class="zr-w5" style="--c:' + K[2] + '"><b>' + K[0] + '</b>' + K[1] + '</span><h3>' + esc(w.q) + '</h3><p class="zr-zhq">' + esc(w.z) + '</p>' +
      '<div class="zr-opts one">' + w.o.map(function (o, i) { return '<button type="button" data-w5="' + i + '"' + (w.bad && w.bad.indexOf(i) >= 0 ? ' class="wrong" disabled' : '') + '>' + esc(o.t) + '</button>'; }).join('') + '</div>' +
      '<p class="zr-fb" id="zrFb"></p>' + (w.bad && w.bad.length ? clueHtml(a, w.e) : '') + '</div>';
  }
  function clueHtml(a, e) {
    var i = a.p.indexOf(e); if (i < 0) return '';
    return '<div class="zr-clue"><b>🔎 線索在這裡</b><p>' + esc(a.p.slice(0, i)) + '<mark>' + esc(e) + '</mark>' + esc(a.p.slice(i + e.length)) + '</p></div>';
  }
  /* ④ 閱讀挑戰 */
  function qBody(q, mode) { // mode：quiz（只答一次）／fix（訂正）
    var h = '<span class="zr-qt">' + QT[q.t] + '</span>';
    if (q.t === 'mc') h += '<h3>' + esc(q.q) + '</h3><div class="zr-opts">' + q.o.map(function (o, i) { return '<button type="button" data-qa="' + i + '"' + optState(q, i) + '><em>' + 'ABCD'[i] + '</em>' + esc(o) + '</button>'; }).join('') + '</div>';
    else if (q.t === 'tf') h += '<p class="zr-qh">根據故事，這句話對不對？</p><h3 class="zr-say1">「' + esc(q.q) + '」</h3><div class="zr-opts tf">' + ['⭕ 對（True）', '❌ 錯（False）'].map(function (o, i) { return '<button type="button" data-qa="' + i + '"' + optState(q, i) + '>' + o + '</button>'; }).join('') + '</div>';
    else if (q.t === 'fill') h += '<p class="zr-qh">根據故事，選出放進空格的字</p><h3>' + esc(q.q).replace('_____', '<u class="zr-blank">＿＿＿</u>') + '</h3><div class="zr-opts">' + q.o.map(function (o, i) { return '<button type="button" data-qa="' + i + '"' + optState(q, i) + '>' + esc(o) + '</button>'; }).join('') + '</div>';
    else h += tileBody(q, mode);
    return h + '<p class="zr-fb" id="zrFb"></p>';
  }
  function tTxt(q, i) { return (q.opt || q.tk)[i]; } // 字卡上的字（克漏字、配對的字庫和答案順序不同）
  function tileBody(q, mode) { // 句子排序、故事排序、克漏字、句意配對：按下面的字卡依序放上去
    q.typed = q.typed || [];
    var ty = q.typed, h, put = function (k) { return '<button type="button" class="zr-put" data-un="' + k + '">' + esc(tTxt(q, ty[k])) + '</button>'; };
    if (q.t === 'order') h = '<p class="zr-qh">看中文，把單字排成正確的英文句子</p><h3 class="zr-zhs">' + esc(q.zh) + '</h3><div class="zr-sline">' + (ty.length ? ty.map(function (i, k) { return '<button type="button" data-un="' + k + '">' + esc(q.tk[i]) + '</button>'; }).join('') : '<small>按下面的單字</small>') + '</div>';
    else if (q.t === 'seq') h = '<p class="zr-qh">把句子排回故事發生的順序（先按最早發生的）</p><ol class="zr-seql">' + q.tk.map(function (x, k) { return '<li class="' + (k === ty.length ? 'now' : '') + '">' + (k < ty.length ? put(k) : '<span>' + (k === ty.length ? '按下面的句子' : '') + '</span>') + '</li>'; }).join('') + '</ol>';
    else if (q.t === 'cloze') h = '<p class="zr-qh">從字庫選字，依序填進空格（按填好的字可以重填）</p><p class="zr-clz">' + q.parts.map(function (p, k) { return esc(p) + (k < q.tk.length ? (k < ty.length ? put(k) : '<u class="zr-blank' + (k === ty.length ? ' now' : '') + '">（' + (k + 1) + '）</u>') : ''); }).join('') + '</p>';
    else h = '<p class="zr-qh">由上往下，幫每一句英文選出中文意思</p><ul class="zr-mt">' + q.sl.map(function (s, k) { return '<li class="' + (k === ty.length ? 'now' : '') + '"><b>' + esc(s) + '</b><i>→</i>' + (k < ty.length ? put(k) : '<span>？</span>') + '</li>'; }).join('') + '</ul>';
    return h + '<div class="zr-tiles' + (q.t === 'seq' || q.t === 'match' ? ' col' : '') + '">' + q.tiles.map(function (i) { return '<button type="button" data-tl="' + i + '"' + (ty.indexOf(i) >= 0 ? ' disabled' : '') + '>' + esc(tTxt(q, i)) + '</button>'; }).join('') + '</div>' +
      '<div class="zr-obtn">' + (mode === 'fix' ? '<button type="button" class="zr-btn" data-hint>💡 提示</button>' : '') + '<button type="button" class="zr-btn" data-clr>' + (q.t === 'order' || q.t === 'seq' ? '重新排' : '重新選') + '</button></div>';
  }
  function ansHtml(q) { return q.t === 'order' ? esc(q.en) : q.t === 'seq' ? q.tk.map(function (s, i) { return (i + 1) + '. ' + esc(s); }).join('<br>') : q.t === 'cloze' ? esc(q.full) : q.sl.map(function (s, i) { return esc(s) + ' ＝ ' + esc(q.tk[i]); }).join('<br>'); }
  function sayTxt(q) { return q.t === 'order' ? q.en : q.t === 'fill' || q.t === 'cloze' ? q.full : q.t === 'tf' ? (q.orig || q.q) : q.t === 'seq' ? q.tk.join(' ') : q.t === 'mc' ? q.o[q.a] : ''; }
  function optState(q, i) { return q.bad && q.bad.indexOf(i) >= 0 ? ' class="wrong" disabled' : ''; }
  function quizStep(a, S) {
    var q = S.qs[S.qi]; if (!q) return '';
    return cHead('閱讀理解挑戰', S.qi, S.qs.length, '第 ' + (S.qi + 1) + ' 題') + '<div class="zr-q">' + qBody(q, 'quiz') + '</div><p class="zr-tip c">每題只能作答一次；答錯的題目等一下會回到課文訂正。</p>';
  }
  /* ⑤ 錯題訂正 */
  function fixList(S) { return S.res.map(function (r, i) { return r.ok ? -1 : i; }).filter(function (i) { return i >= 0; }); }
  function fixStep(a, S) {
    var L = fixList(S), qi = L[S.fi]; if (qi == null) return '';
    var q = S.qs[qi], ev = q.ev;
    return cHead('錯題訂正', S.fi, L.length, '第 ' + (S.fi + 1) + ' 題') + '<div class="zr-fix"><div class="zr-psg"><b>📖 答案藏在發光的句子裡</b><p>' + sents(a).map(function (s, i) { return i === ev ? '<mark id="zrEv">' + esc(s) + '</mark>' : esc(s); }).join(' ') + '</p></div>' +
      '<div class="zr-q">' + qBody(q, 'fix') + '</div></div>';
  }
  /* ⑥ 冒險結算 */
  function endStep(a, S) {
    var R = S.result || {}, n = S.qs.length, need = Math.ceil(n * 0.8);
    var goals = [['完成閱讀', R.star >= 1], ['答對 ' + need + ' 題（80 分）', R.star >= 2], ['第一次作答全部正確', R.star >= 3]];
    var tot = totalStars(), nm = MILE.filter(function (m) { return tot < m[0]; })[0];
    return cHead('冒險成果結算', 0, 0) + '<div class="zr-end"><img class="zr-dr" src="' + UI + 'dragon.webp" alt="">' + starHtml(R.star || 1, 'big') +
      '<p class="zr-score"><b>' + (R.score || 0) + '</b> 分<small>答對 ' + (R.ok || 0) + ' / ' + n + ' 題' + (R.best > R.score ? '・最佳 ' + R.best + ' 分' : '') + '</small></p>' +
      '<ul class="zr-goals">' + goals.map(function (g) { return '<li class="' + (g[1] ? 'on' : '') + '"><i>★</i>' + g[0] + '<em>' + (g[1] ? '✓' : '') + '</em></li>'; }).join('') + '</ul>' +
      '<p class="zr-rw" id="zrRw">' + (R.rwHtml || '') + '</p>' +
      (nm ? '<p class="zr-mile">⭐ 閱讀星數 ' + tot + ' 顆：再 ' + (nm[0] - tot) + ' 顆可以領「' + nm[1] + '」</p>' : '<p class="zr-mile">⭐ 閱讀星數 ' + tot + ' 顆</p>') +
      (R.unlock ? '<p class="zr-unl">🔓 下一篇「' + esc(R.unlock) + '」已經打開了！</p>' : '') +
      noteBox(a) + '<div class="zr-ebtn wrap"><button type="button" class="zr-btn" data-zr="again">再挑戰一次</button>' + (shOK() ? '<button type="button" class="zr-btn" data-aloud="' + esc(a.id) + '">🎤 課文朗讀挑戰</button>' : '') + '<button type="button" class="zr-btn" data-book="' + esc(a.id) + '">🎧 有聲書</button><button type="button" class="zr-btn" data-fav="' + esc(a.id) + '">' + (favHas(a.id) ? '♥ 已收藏' : '♡ 收藏') + '</button><button type="button" class="zr-btn gold" data-zr="cert">🎖️ 下載閱讀證書</button></div></div>';
  }
  function cert() { // 閱讀證書：在這台裝置畫成圖片下載，不上傳
    var S = V.S, a = S && art(S.id), R = S && S.result; if (!a || !R) return;
    var cv = document.createElement('canvas'), W = 1200, H = 850; cv.width = W; cv.height = H;
    var g = cv.getContext('2d'), ch = {}; try { ch = JSON.parse(localStorage.getItem('zodiac_character_' + user()) || '{}') || {}; } catch (e) { }
    var who = ch.name || user(), F = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
    var bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#fff8e6'); bg.addColorStop(1, '#f3e2bd'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#b8873b'; g.lineWidth = 14; g.strokeRect(30, 30, W - 60, H - 60); g.lineWidth = 3; g.strokeRect(54, 54, W - 108, H - 108);
    g.textAlign = 'center'; g.fillStyle = '#7a4b12';
    g.font = 'bold 30px ' + F; g.fillText('星語魔法學院・魔法圖書館', W / 2, 130);
    g.font = 'bold 72px ' + F; g.fillStyle = '#5b3408'; g.fillText('閱讀證書', W / 2, 225);
    g.font = '24px Georgia,serif'; g.fillStyle = '#9a6a2a'; g.fillText('Certificate of Reading', W / 2, 268);
    g.font = '32px ' + F; g.fillStyle = '#4a3218'; g.fillText('恭喜', W / 2, 345);
    g.font = 'bold 54px ' + F; g.fillStyle = '#2f5d8a'; g.fillText(who, W / 2, 415);
    g.font = '30px ' + F; g.fillStyle = '#4a3218'; g.fillText('完成了閱讀篇章', W / 2, 475);
    var t1 = String(a.t), t2 = String(a.zt); g.font = 'bold 40px Georgia,serif'; g.fillStyle = '#5b3408'; while (g.measureText(t1).width > W - 220 && t1.length > 4) t1 = t1.slice(0, -2) + '…'; g.fillText(t1, W / 2, 540);
    g.font = '30px ' + F; g.fillText('「' + t2 + '」', W / 2, 588);
    g.font = '64px serif'; for (var k = 0; k < 3; k++) { g.fillStyle = k < (R.star || 1) ? '#f2b705' : '#d9cbb0'; g.fillText('★', W / 2 - 90 + k * 90, 680); }
    g.font = '28px ' + F; g.fillStyle = '#4a3218'; g.fillText('閱讀測驗 ' + (R.score || 0) + ' 分（答對 ' + (R.ok || 0) + ' / ' + S.qs.length + ' 題）', W / 2, 735);
    var d = new Date(); g.font = '24px ' + F; g.fillStyle = '#8a6a3a'; g.fillText(d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日', W / 2, 778);
    try {
      var url = cv.toDataURL('image/png'), l = document.createElement('a'); l.href = url; l.download = '閱讀證書-' + String(a.zt).replace(/[\\/:*?"<>|]/g, '') + '.png'; document.body.appendChild(l); l.click(); l.remove();
      toast('🎖️ 閱讀證書已經下載');
    } catch (e) { toast('⚠️ 證書無法下載：' + e.message); }
  }
  function finish() {
    var S = V.S, a = art(S.id), n = S.qs.length, ok = S.res.filter(function (r) { return r.ok; }).length, score = Math.round(ok / n * 100);
    var star = ok === n ? 3 : score >= 80 ? 2 : 1, o = rd(), r = o.u[a.id] = o.u[a.id] || {}, first = !r.c, nx0 = nextArt(a);
    r.c = 1; r.s = Math.max(r.s || 0, star); r.best = Math.max(r.best || 0, score); r.n = (r.n || 0) + 1; r.at = Date.now();
    var sec = Math.max(30, Math.min(3600, Math.round((Date.now() - (S.t0 || Date.now())) / 1000))), wr = S.qs.filter(function (q, i) { return !(S.res[i] && S.res[i].ok); }).map(function (q) { return { t: q.t, q: q.t === 'order' ? q.zh : q.q }; });
    var ty = {}; S.qs.forEach(function (q, i) { var k = q.t; if (!ty[k]) ty[k] = [0, 0]; ty[k][1]++; if (S.res[i] && S.res[i].ok) ty[k][0]++; });
    if (S.w5 && S.w5.length) ty.w5 = [S.w5.filter(function (w) { return !(w.bad && w.bad.length); }).length, S.w5.length]; // 5W1H：第一次就選對
    var lg = { id: a.id, title: a.zt, sc: score, s: star, ok: ok, n: n, sec: sec, w: wr, ty: ty, at: Date.now() };
    o.log = (Array.isArray(o.log) ? o.log : []).concat([lg]).slice(-150); // 閱讀紀錄（老師的閱讀統計、班級任務用）
    o.cur = null; o.last = a.id; save(o);
    logUp(a, lg);
    var nx = nextArt(a);
    S.result = { star: star, score: score, ok: ok, best: r.best, unlock: first && nx && !nx0 ? nx.zt : '' };
    S.step = 5; S.lock = false;
    if (window.DailyTasks && DailyTasks.record) try { DailyTasks.record('grammar', 1, 'read'); } catch (e) { } // 每日學習計畫「文法／閱讀」
    paint();
    var need = !r.paid || (star === 3 && !r.p3);
    if (need) pay(a, star); else setRw('<small>這篇的首通' + (r.p3 ? '和三星' : '') + '獎勵已經領過了</small>');
  }
  function logUp(a, lg) { // 作答紀錄交給雲端（雲端用它確認閱讀任務）；之後檢查有沒有完成老師指定的閱讀任務
    var p = cloudOn() && A().cloud.api ? A().cloud.api('readLog', { id: a.id, n: lg.n, ok: lg.ok, star: lg.s, sec: lg.sec, wrong: lg.w, ty: lg.ty }) : Promise.resolve({ success: true });
    p.then(function (j) { if (j && j.success && ZL().readDone) ZL().readDone(a.id); rdTitleSync(); if (j && j.success) { autoDaily(); if (EV && EV.length) loadEv(); } }).catch(function () { });
  }
  /* ---------- 閱讀闖關：每日一篇、連續閱讀天數、週任務（獎勵由雲端用閱讀作答紀錄確認後發放） ---------- */
  function tday(t) { return new Date((t || Date.now()) + 8 * 3600000).toISOString().slice(0, 10); }
  function streakOf() { var D = {}; (rd().log || []).forEach(function (x) { if (x && x.at) D[tday(+x.at)] = 1; }); var st = 0, t = Date.now(); if (!D[tday(t)]) t -= 864e5; while (D[tday(t)]) { st++; t -= 864e5; } return { n: st, today: !!D[tday()], D: D }; }
  function dailyPick() { // 今日一篇：老師指定還沒讀的 → 還沒讀過的 → 還沒三星的；同一天固定同一篇
    var o = rd(), day = tday(); if (o.dp && o.dp.day === day && art(o.dp.id)) return o.dp.id;
    var A0 = arts().filter(isOpenArt), asg = asgIds(), c = A0.filter(function (a) { return asg.indexOf(a.id) >= 0 && !stars(a.id); });
    var rl = lvRec().lv, pref = function (L) { var p = L.filter(function (a) { return a.lv === rl; }); return p.length ? p : L; }; // 推薦難度的文章優先
    if (!c.length) c = pref(A0.filter(function (a) { return !stars(a.id); }));
    if (!c.length) c = A0.filter(function (a) { return stars(a.id) < 3; });
    if (!c.length) c = A0; if (!c.length) return '';
    var h = 0, k = user() + day; for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
    var id = c[h % Math.min(3, c.length)].id; o.dp = { day: day, id: id }; save(o); return id;
  }
  function dailyDone(id) { return (rd().log || []).some(function (x) { return x && x.id === id && tday(+x.at) === tday(); }); }
  function dailyHtml() {
    var id = dailyPick(), a = id && art(id), st = streakOf(); if (!a) return '';
    var dn = dailyDone(id);
    return '<button type="button" class="zr-daily' + (dn ? ' done' : '') + '" data-daily="' + esc(id) + '"><span class="zr-dcv">' + (a.c ? '<img src="' + esc(a.c) + '" alt="">' : '📖') + '</span><span class="zr-dt"><small>📅 今日一篇</small><b>' + esc(a.zt) + '</b><i>' + esc(a.t) + '</i></span>' +
      '<span class="zr-dst"><b>🔥 ' + st.n + '</b><small>連續天數</small></span><em>' + (dn ? '✅ 今天讀完了' : st.today ? '再讀一篇吧' : '讀完一篇領星幣') + '</em></button>';
  }
  function qApi(action, data) { // 雲端用交易（錢包會同步）；本機預覽用 classroom.js
    if (cloudOn() && ZL().tx && /Claim$/.test(action)) return ZL().tx(action, data);
    if (cloudOn() && A().cloud.api) return A().cloud.api(action, data).then(function (j) { if (!j || j.success === false) throw new Error((j && j.message) || '讀取失敗'); return j; });
    if (window.ZC && ZC.local) return Promise.resolve().then(function () { var j = ZC.local(Object.assign({ action: action, username: user() }, data)); if (!j || j.success === false) throw new Error((j && j.message) || '失敗'); return j; });
    return Promise.reject(new Error('目前不能使用'));
  }
  var QS = null;
  function loadQ() { QS = { busy: 1 }; var me = {}; loadQ.p = me; qApi('readQuest', {}).then(function (j) { if (loadQ.p === me) QS = j; }).catch(function (e) { if (loadQ.p === me) QS = { err: e.message }; }).then(function () { if (V.pt === 'day' && loadQ.p === me) showMile('day', true); }); }
  function rwText(rw) { return (rw || []).map(function (r) { return r.k === 'starGem' ? '💎 星鑽 ×' + r.n : '🪙 星幣 ×' + r.n; }).join('、'); }
  function dayHtml() {
    if (!QS || QS.busy) { if (!QS) loadQ(); return popWrap('<h3>📅 每日閱讀</h3><p class="zr-pnote">載入中…</p>'); }
    if (QS.err) return popWrap('<h3>📅 每日閱讀</h3><p class="zr-pnote">⚠️ ' + esc(QS.err) + '</p>');
    var st = streakOf(), id = dailyPick(), a = id && art(id), dn = a && dailyDone(id), cal = '';
    for (var i = 6; i >= 0; i--) { var t = Date.now() - i * 864e5, d = tday(t), on = st.D[d]; cal += '<li class="' + (on ? 'on' : '') + (i === 0 ? ' td' : '') + '"><b>' + (on ? '⭐' : '・') + '</b><small>' + (i === 0 ? '今天' : '日一二三四五六'.charAt(new Date(t + 8 * 3600000).getUTCDay())) + '</small></li>'; }
    var D0 = QS.daily || {}, dBtn = D0.paid ? '<em>已領取</em>' : QS.today ? '<button type="button" class="zr-btn gold" data-rq="day">領取</button>' : '<small>讀完任一篇就能領</small>';
    return popWrap('<h3>📅 每日閱讀</h3><p class="zr-pnote">連續閱讀 <b>' + (QS.streak || 0) + '</b> 天・每天讀完一篇文章就能領獎勵，連續越多天獎勵越多（最多算 7 天）。</p><ul class="zr-cal">' + cal + '</ul>' +
      (a ? '<div class="zr-dpick' + (dn ? ' done' : '') + '">' + (a.c ? '<img src="' + esc(a.c) + '" alt="">' : '<i>📖</i>') + '<span><small>今日一篇（依你的進度推薦）</small><b>' + esc(a.zt) + '</b><i>' + esc(a.t) + '</i></span>' + (dn ? '<em>✅ 讀完了</em>' : '<button type="button" class="zr-btn" data-daygo="' + esc(a.id) + '">去讀</button>') + '</div>' : '') +
      '<ul class="zr-ml"><li class="' + (D0.paid ? 'got' : QS.today ? 'can' : '') + '"><b class="zr-ai">🎁</b><span><strong>今日閱讀獎勵</strong><small>🪙 星幣 ×' + (D0.coin || 0) + '（連續 ' + Math.max(1, QS.today ? QS.streak : QS.streak + 1) + ' 天）</small></span>' + dBtn + '</li></ul>' +
      '<p class="zr-psub">本週任務<small>（' + esc(QS.week || '') + ' 起，週一重新開始）</small></p><ul class="zr-ml">' + (QS.wk || []).map(function (q) {
        var ok = q.have >= q.need, pct = Math.min(100, Math.round(q.have / Math.max(1, q.need) * 100));
        return '<li class="' + (q.paid ? 'got' : ok ? 'can' : '') + '"><b class="zr-ai">' + ({ w3: '📚', s2: '🌟', d5: '📆' }[q.k] || '🎯') + '</b><span><strong>' + esc(q.t) + '</strong><small>' + rwText(q.rw) + '</small><i class="zr-bar"><u style="width:' + pct + '%"></u></i></span>' +
          (q.paid ? '<em>已領取</em>' : ok ? '<button type="button" class="zr-btn gold" data-rq="' + esc(q.k) + '">領取</button>' : '<small>' + q.have + ' / ' + q.need + '</small>') + '</li>';
      }).join('') + '</ul>');
  }
  function rqClaim(k, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '領取中…'; }
    return qApi('readQuestClaim', { k: k }).then(function (j) {
      if (!j.already) toast((k === 'day' ? '📅 今日閱讀完成！連續 ' + (j.streak || 1) + ' 天，' : '🎯 週任務完成！') + rwText(j.rw));
      QS = null; if (V.pt === 'day' && document.querySelector('#zrOv .zr-pop')) showMile('day'); return j;
    }).catch(function (e) { toast('⚠️ ' + e.message); if (btn) { btn.disabled = false; btn.textContent = '領取'; } });
  }
  function autoDaily() { // 今天第一次讀完：自動領每日閱讀獎勵（雲端會確認今天真的有讀完）
    var o = rd(), d = tday(); if (o.dq === d) return;
    qApi('readQuestClaim', { k: 'day' }).then(function (j) { var o2 = rd(); o2.dq = d; save(o2); if (!j.already) toast('📅 今日閱讀完成！連續 ' + (j.streak || 1) + ' 天，' + rwText(j.rw)); QS = null; }).catch(function () { });
  }
  /* ---------- 閱讀能力報告（自己的作答紀錄；老師在後台看到的是雲端的同一份紀錄） ---------- */
  var AB = [['mc', '細節理解', '讀完一段先用中文說說發生了什麼，再回答細節題。'], ['tf', '是非判斷', '是非題要回到課文找「一模一樣」的說法，小心被換掉的一個字。'], ['fill', '字詞語境', '填空前先看空格前後的字，想想哪個字放進去句子最通順。'], ['order', '句子結構', '排句子先找「誰」和「做什麼」，再接上地點和時間。'], ['w5', '5W1H 找線索', '先看問題是 Who、Where、When 還是 Why，再到發光的線索句裡找答案。']];
  function abHtml() {
    var L = (rd().log || []).filter(function (x) { return x && x.at; }), T = L.filter(function (x) { return x.ty; }), O = {};
    AB.forEach(function (a) { O[a[0]] = [0, 0]; }); T.forEach(function (x) { Object.keys(x.ty).forEach(function (k) { if (O[k] && Array.isArray(x.ty[k])) { O[k][0] += +x.ty[k][0] || 0; O[k][1] += +x.ty[k][1] || 0; } }); });
    var avg = L.length ? Math.round(L.reduce(function (t, x) { return t + (+x.sc || 0); }, 0) / L.length) : 0, sec = L.length ? Math.round(L.reduce(function (t, x) { return t + (+x.sec || 0); }, 0) / L.length / 60) : 0;
    var have = AB.filter(function (a) { return O[a[0]][1] >= 3; }), rk = have.slice().sort(function (p, q) { return O[p[0]][0] / O[p[0]][1] - O[q[0]][0] / O[q[0]][1]; });
    var last = L.slice(-10);
    var bars = AB.map(function (a) {
      var v = O[a[0]], p = v[1] ? Math.round(v[0] / v[1] * 100) : 0, few = v[1] < 3;
      return '<li class="zr-abl' + (few ? ' few' : '') + '"><b>' + a[1] + '</b><i class="zr-bar big"><u style="width:' + (few ? 0 : p) + '%"></u></i><span>' + (few ? '資料不夠' : p + '%') + '<small>' + (v[1] ? '答對 ' + v[0] + ' / ' + v[1] + ' 題' : '還沒有作答') + '</small></span></li>';
    }).join('');
    var tip = rk.length ? '<div class="zr-tip2"><p>💪 最拿手：<b>' + rk[rk.length - 1][1] + '</b>（' + Math.round(O[rk[rk.length - 1][0]][0] / O[rk[rk.length - 1][0]][1] * 100) + '%）</p>' + (rk.length > 1 ? '<p>🎯 可以加強：<b>' + rk[0][1] + '</b>（' + Math.round(O[rk[0][0]][0] / O[rk[0][0]][1] * 100) + '%）— ' + rk[0][2] + '</p>' : '') + '</div>' : '<div class="zr-tip2"><p>再多讀幾篇，就能看出你最拿手和可以加強的地方。</p></div>';
    return popWrap('<h3>📊 閱讀能力報告</h3><p class="zr-pnote">讀完 <b>' + L.length + '</b> 次・平均 <b>' + avg + '</b> 分・每篇約 <b>' + sec + '</b> 分鐘</p>' +
      '<ul class="zr-abs">' + bars + '</ul>' + tip +
      (last.length ? '<p class="zr-psub">最近 ' + last.length + ' 次的分數</p><div class="zr-trend" role="img" aria-label="最近的閱讀分數">' + last.map(function (x) { var sc = +x.sc || 0; return '<span title="' + esc(x.title || '') + '：' + sc + ' 分"><i style="height:' + Math.max(6, sc) + '%"></i><small>' + sc + '</small></span>'; }).join('') + '</div>' : '') +
      (T.length < L.length ? '<p class="zr-pnote small">題型分析從這一版開始記錄（之前的 ' + (L.length - T.length) + ' 次只算在分數裡）。</p>' : ''));
  }
  function rdTitleSync() { if (window.ZT && ZT.sync) setTimeout(function () { try { ZT.sync(true); } catch (e) { } }, 600); }
  function setRw(h) { if (V.S && V.S.result) V.S.result.rwHtml = h; var el = document.getElementById('zrRw'); if (el) el.innerHTML = h; }
  function pay(a, star) {
    setRw('<small>獎勵發放中…</small>');
    var o0 = rd(), r0 = o0.u[a.id] || {}, wantFirst = !r0.paid, wantThree = star === 3 && !r0.p3, RWa = rwOf(a);
    var boost = function (n, k) { return window.ZT && ZT.boost ? ZT.boost(n, k) : n; };
    var p;
    if (cloudOn() && ZL().tx) p = ZL().tx('readClaim', { id: a.id, ans: a.q.map(function (q) { return q.a; }), star: star }).then(function (j) { return { coin: (j.rw || [0])[0], first: !!j.first, three: !!j.three, had: j.had || {} }; });
    else p = Promise.resolve().then(function () {
      var c = (wantFirst ? RWa.first[0] : 0) + (wantThree ? RWa.three[0] : 0); c = boost(c, ['readCoin', 'lcoin']);
      if (c) A().wallet.add('starCoin', c, '閱讀探索'); return { coin: c, first: wantFirst, three: wantThree };
    });
    p.then(function (res) {
      var o = rd(), r = o.u[a.id] = o.u[a.id] || {};
      if (res.first || (res.had && res.had.first)) r.paid = 1; if (res.three || (res.had && res.had.three)) r.p3 = 1; save(o);
      if (!res.first && !res.three) return setRw('<small>這篇的獎勵已經領過了</small>');
      var xp = boost((res.first ? RWa.first[1] : 0) + (res.three ? RWa.three[1] : 0), ['gramXp', 'lexp', 'pexp']);
      try { if (xp && window.PlayerLevel && PlayerLevel.add) PlayerLevel.add(xp); } catch (e) { }
      setRw((res.first ? '首通獎勵' : '') + (res.first && res.three ? '＋' : '') + (res.three ? '三星獎勵' : '') + '：<img src="assets/tower/rw-coin.webp" alt="">' + res.coin + '　EXP +' + xp);
    }).catch(function (e) { setRw('<small>⚠️ ' + esc(e.message) + '（下次完成這篇會再試一次）</small>'); });
  }

  /* 我的錯題：訂正模式 */
  function wrongStart() {
    var L = rd().wrong.filter(artW).slice(0, 10); if (!L.length) return;
    V.S = { wrongMode: true, list: L.map(function (w) { var q = JSON.parse(JSON.stringify(w.q)); q.bad = []; q.typed = []; if (q.tiles) q.tiles = q.opt ? shuffle(q.opt.map(function (x, i) { return i; })) : scramble(q.tk); return { id: w.id, a: w.a, key: w.key, q: q }; }), i: 0, ok: 0 };
    paint();
  }
  function wrongSessHtml() {
    var S = V.S, it = S.list[S.i];
    if (!it) return '<section class="zr-c sess">' + cHead('錯題訂正', S.list.length, S.list.length) + '<div class="zr-done"><img src="' + UI + 'dragon.webp" alt=""><b>訂正完成！</b><p>第一次就答對 ' + S.ok + ' 題，已從錯題移除。</p></div></section>' +
      '<aside class="zr-r sess"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>錯題訂正</b><i>Review</i></div><div class="zr-wsum"><b>' + rd().wrong.length + '</b><span>題還要訂正</span></div><button type="button" class="zr-go" data-zr="wback"><img src="' + UI + 'start.webp" alt=""><span>回到我的錯題</span></button></aside>';
    var a = artW(it), q = it.q;
    return '<section class="zr-c sess">' + cHead('錯題訂正', S.i, S.list.length, '第 ' + (S.i + 1) + ' 題') + '<div class="zr-fix"><div class="zr-psg"><b>📖 ' + esc(a.zt) + '：答案藏在發光的句子裡</b><p>' + sents(a).map(function (s, i) { return i === q.ev ? '<mark id="zrEv">' + esc(s) + '</mark>' : esc(s); }).join(' ') + '</p></div><div class="zr-q">' + qBody(q, 'fix') + '</div></div></section>' +
      '<aside class="zr-r sess"><div class="zr-rh"><img src="' + UI + 'rhead.webp" alt=""><b>錯題訂正</b><i>' + esc(a.t) + '</i></div><div class="zr-cover sm">' + (a.c ? '<img src="' + esc(a.c) + '" alt="">' : '<i>📖</i>') + '</div><div class="zr-wsum"><b>' + (S.list.length - S.i) + '</b><span>題要訂正</span></div>' +
      '<button type="button" class="zr-go" data-zr="wback"><img src="' + UI + 'start.webp" alt=""><span>先停在這裡</span></button></aside>';
  }
  function addWrong(a, q) {
    var o = rd(), k = a.id + ':' + q.id; o.wrong = o.wrong.filter(function (w) { return w.key !== k; });
    var c = JSON.parse(JSON.stringify(q)); delete c.bad; delete c.typed;
    var nw = { key: k, id: a.id, q: c, at: Date.now() }; if (a.ab) nw.a = a; o.wrong.unshift(nw); o.wrong = o.wrong.slice(0, 200); if (o.rv && o.rv.it) delete o.rv.it['w:' + k]; save(o);
  }
  function markFixed(k) { var o = rd(); o.wrong.forEach(function (w) { if (w.key === k) w.fx = 1; }); save(o); }
  function dropWrong(k) { var o = rd(); o.wrong = o.wrong.filter(function (w) { return w.key !== k; }); save(o); }

  /* ---------- 作答 ---------- */
  function curQ() {
    var S = V.S; if (!S) return null;
    if (S.wrongMode) return S.list[S.i] ? S.list[S.i].q : null;
    if (S.step === 3) return S.qs[S.qi];
    if (S.step === 4) { var L = fixList(S); return S.qs[L[S.fi]]; }
    return null;
  }
  function fb(t, cls) { var el = document.getElementById('zrFb'); if (el) { el.innerHTML = t; el.className = 'zr-fb ' + (cls || ''); } }
  function answer(ok, pickEl) { // 選擇／是非／填空／排序共用
    var S = V.S, q = curQ(); if (!q || S.lock) return;
    if (pickEl) pickEl.classList.add(ok ? 'right' : 'wrong');
    var mode = S.wrongMode ? 'w' : S.step === 3 ? 'quiz' : 'fix';
    if (mode === 'quiz') {
      S.lock = true; S.res[S.qi] = { ok: ok }; if (ZL().ans) ZL().ans(ok, false);
      if (!ok) addWrong(art(S.id), q);
      document.querySelectorAll('#zrOv [data-qa],#zrOv [data-tl],#zrOv [data-un],#zrOv [data-clr]').forEach(function (b) { b.disabled = true; });
      fb(ok ? '✨ 答對了！' : '答錯了，等一下回到課文訂正', ok ? 'ok' : 'bad'); if (ok && q.t !== 'mc' && sayTxt(q)) say(sayTxt(q));
      keep();
      setTimeout(function () {
        if (!V.S || V.S !== S) return; S.lock = false; S.qi++;
        if (S.qi >= S.qs.length) { var bad = fixList(S).length; S.nofix = !bad; if (bad) { S.fi = 0; goStep(4); } else finish(); }
        else { keep(); paint(); }
      }, ok ? 900 : 1300);
      return;
    }
    var first = !(q.bad && q.bad.length) && !q.hinted;
    if (!ok) {
      if (q.t !== 'order' && pickEl) { q.bad = (q.bad || []).concat(+pickEl.dataset.qa); pickEl.disabled = true; }
      fb('再讀一次發光的句子，找找看答案', 'bad'); return;
    }
    S.lock = true; if (ZL().ans) ZL().ans(first, false);
    fb('✨ 答對了！', 'ok'); if (sayTxt(q)) say(sayTxt(q));
    setTimeout(function () {
      if (!V.S || V.S !== S) return; S.lock = false;
      if (mode === 'w') { var it = S.list[S.i]; if (S.rv) rvMark(it, first); else if (first) { dropWrong(it.key); S.ok++; } S.i++; paint(); var nv = S.list[S.i]; if (S.rv && nv && nv.k === 'v') say(nv.w); return; }
      markFixed(S.id + ':' + q.id); S.fi++;
      if (S.fi >= fixList(S).length) finish(); else { keep(); paint(); }
    }, 1000);
  }
  function orderPlace(q, i) {
    var S = V.S; q.typed.push(i);
    if (q.typed.length < q.tk.length) { keep(); return paint(); }
    var ok = q.typed.map(function (x) { return tTxt(q, x); }).join('\u0001') === q.tk.join('\u0001');
    paint();
    if (ok || S.step === 3 && !S.wrongMode) return answer(ok, null);
    fb((q.t === 'order' ? '順序不對喔，正確的句子：' : '還不對喔，正確答案：') + '<b>' + ansHtml(q) + '</b><small>看清楚以後再' + (q.t === 'order' || q.t === 'seq' ? '排' : '選') + '一次</small>', 'bad'); q.bad = (q.bad || []).concat(-1);
    S.lock = true; setTimeout(function () { if (!V.S || curQ() !== q) return; S.lock = false; q.typed = []; var keepFb = document.getElementById('zrFb').innerHTML; paint(); fb(keepFb, 'bad'); }, 1500);
  }

  /* ---------- 累積星數獎勵 ---------- */
  var PT = [['day', '📅 每日'], ['mile', '⭐ 星數'], ['ach', '🏅 成就'], ['ab', '📊 能力'], ['cls', '🏆 班級'], ['wall', '🌈 分享牆'], ['note', '💬 心得']], CLS = null;
  function popTabs() { return '<div class="zr-ptab">' + PT.map(function (t) { return '<button type="button" data-ptab="' + t[0] + '"' + (V.pt === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>'; }).join('') + '</div>'; }
  function popWrap(h) { return '<div class="zr-pop"><div class="zr-popc"><button type="button" class="zr-x" data-zr="pclose" aria-label="關閉">✕</button>' + popTabs() + h + '</div></div>'; }
  function rdCount() { var o = rd(), U = o.u, ks = Object.keys(U).filter(function (k) { return U[k] && U[k].c; }), dd = {}; (o.log || []).forEach(function (x) { if (x && x.at) dd[new Date(+x.at + 8 * 3600000).toISOString().slice(0, 10)] = 1; }); return { rdn: ks.length, rd3: ks.filter(function (k) { return (U[k].s || 0) >= 3; }).length, rdd: Object.keys(dd).length, ral: Object.keys(o.al || {}).length, rps: Object.keys(o.ps || {}).length, rrv: Object.keys(rvOf(o).days).filter(function (k) { return o.rv.days[k] && o.rv.days[k].n > 0; }).length, rev: Object.keys(o.evg || {}).length }; }
  function achHtml() { // 閱讀稱號：條件和進度（這台裝置的紀錄）；取得與否以稱號殿堂（伺服器）為準
    var D = window.ZT && ZT.defs ? ZT.defs() : {}, C = rdCount(), U = { rdn: '篇', rd3: '篇三星', rdd: '天', ral: '篇朗讀', rps: '頁', rrv: '天複習', rev: '次活動' };
    var L = Object.keys(D).map(function (k) { return D[k]; }).filter(function (d) { return d && d.on !== false && (/^(rd|ral$|rps$|rrv$|rev$)/.test((d.cond || [])[0]) || d.id === 't_lib'); });
    var OR = { rdn: 1, rd3: 2, rdd: 3, ral: 4, rps: 5, rrv: 6, rev: 7, gm: 8 }; L.sort(function (p, q) { return (OR[p.cond[0]] || 9) - (OR[q.cond[0]] || 9) || (+p.cond[1] || 0) - (+q.cond[1] || 0); });
    return popWrap('<h3>🏅 閱讀成就</h3><p class="zr-pnote">讀完 <b>' + C.rdn + '</b> 篇・三星 <b>' + C.rd3 + '</b> 篇・閱讀 <b>' + C.rdd + '</b> 天・朗讀 <b>' + C.ral + '</b> 篇・護照 <b>' + C.rps + '</b> 頁。達成條件會自動放進稱號殿堂，可以佩戴。</p><ul class="zr-ml zr-ach">' +
      (L.length ? L.map(function (d) {
        var own = window.ZT && ZT.owns && ZT.owns(d.id), c = d.cond[0], need = +d.cond[1] || 0, have = d.id === 't_lib' ? totalStars() : C[c] || 0, goal = d.id === 't_lib' ? 90 : need, pct = Math.min(100, Math.round(have / Math.max(1, goal) * 100));
        var ab = ''; try { ab = window.ZT && ZT.abOf ? ZT.abLines(ZT.abOf(d)).map(function (x) { return x.t; }).join('、') : ''; } catch (e) { }
        return '<li class="' + (own ? 'got' : have >= goal ? 'can' : '') + '"><b class="zr-ai">' + esc(d.icon || '📖') + '</b><span><strong>' + esc(d.name) + '</strong><small>' + esc(d.desc) + '</small>' + (ab ? '<small class="zr-ab">' + esc(ab) + '</small>' : '') + '<i class="zr-bar"><u style="width:' + pct + '%"></u></i></span>' +
          (own ? '<em>已取得</em>' : '<small>' + Math.min(have, goal) + ' / ' + goal + (d.id === 't_lib' ? ' 顆星' : ' ' + (U[c] || '')) + '</small>') + '</li>';
      }).join('') : '<li><span>稱號資料載入中…</span></li>') + '</ul>');
  }
  function clsHtml() { // 班級閱讀：本週排行（只顯示角色名稱）、全班挑戰
    if (!CLS || CLS.busy) { if (!CLS) loadCls(); return popWrap('<h3>🏆 班級閱讀</h3><p class="zr-pnote">載入中…</p>'); }
    if (CLS.err) return popWrap('<h3>🏆 班級閱讀</h3><p class="zr-pnote">⚠️ ' + esc(CLS.err) + '</p>');
    if (!CLS.cls) return popWrap('<h3>🏆 班級閱讀</h3><p class="zr-pnote">你還沒有加入班級。請老師把你加入班級後，就能看到班級閱讀排行和挑戰。</p>');
    var ch = (CLS.ch || []).map(function (c) {
      if ((c.ids || []).length) return coLi(c);
      var pct = Math.min(100, Math.round(c.prog / Math.max(1, c.goal) * 100)), rw = (c.rw || []).map(function (r) { return (r.k === 'starGem' ? '💎 ' : '🪙 ') + r.n; }).join('　');
      return '<li class="zr-chl' + (c.st === '已發放' ? ' got' : pct >= 100 ? ' can' : '') + '"><span><strong>' + esc(c.title) + '</strong><small>' + esc(c.start) + '～' + esc(c.end) + '・全班讀完 ' + c.goal + ' 篇' + (rw ? '・獎勵 ' + rw : '') + '</small><i class="zr-bar"><u style="width:' + pct + '%"></u></i><small>全班 ' + c.prog + ' / ' + c.goal + ' 篇・' + c.joined + ' 人參加・我讀了 ' + (c.mine || 0) + ' 篇</small></span><em>' + (c.st === '已發放' ? '獎勵已寄出' : pct >= 100 ? '達成！等老師發獎勵' : '進行中') + '</em></li>';
    }).join('');
    var rk = (CLS.rank || []).map(function (r, i) { return '<tr class="' + (r.me ? 'me' : '') + '"><td>' + (r.n ? ['🥇', '🥈', '🥉'][i] || (i + 1) : '—') + '</td><td>' + esc(r.cn) + (r.me ? '（我）' : '') + '</td><td>' + r.n + '</td><td>⭐ ' + r.s + '</td></tr>'; }).join('');
    return popWrap('<h3>🏆 ' + esc(CLS.cls) + ' 閱讀</h3>' + (ch ? '<p class="zr-psub">全班閱讀挑戰・班級共讀</p><ul class="zr-ml">' + ch + '</ul>' : '<p class="zr-pnote">目前沒有進行中的班級挑戰。</p>') +
      '<p class="zr-psub">本週閱讀排行<small>（' + esc(CLS.week || '') + ' 起，每篇算最好的星數）</small></p>' + (rk ? '<table class="zr-rk"><thead><tr><th>名次</th><th>角色</th><th>篇數</th><th>星數</th></tr></thead><tbody>' + rk + '</tbody></table>' : '<p class="zr-pnote">這週還沒有人讀完文章，當第一個吧！</p>'));
  }
  function loadCls() {
    if (CLS && CLS.busy) return; CLS = null;
    var p = cloudOn() && A().cloud.api ? A().cloud.api('readClass', {}) : window.ZC && ZC.local ? Promise.resolve(ZC.local({ action: 'readClass', username: user() })) : Promise.resolve({ success: true, cls: '' });
    var me = {}; CLS = { busy: 1 }; loadCls.p = me;
    Promise.resolve(p).then(function (j) { if (loadCls.p !== me) return; if (!j || j.success === false) throw new Error((j && j.message) || '讀取失敗'); CLS = j; }).catch(function (e) { if (loadCls.p === me) CLS = { err: e.message }; }).then(function () { if (loadCls.p !== me) return; if ((V.pt === 'cls' || V.pt === 'wall') && document.querySelector('#zrOv .zr-pop')) showMile(V.pt, true); else if (isOpen() && !V.S && !document.querySelector('#zrOv .zr-pop') && coList().length) paint(); });
  }
  function mileHtml() {
    if (V.pt === 'ach') return achHtml();
    if (V.pt === 'wall') return wallHtml();
    if (V.pt === 'day') return dayHtml();
    if (V.pt === 'ab') return abHtml();
    if (V.pt === 'cls') return clsHtml();
    if (V.pt === 'note') return noteHtml();
    var tot = totalStars(), got = rd().mile;
    return '<div class="zr-pop"><div class="zr-popc"><button type="button" class="zr-x" data-zr="pclose" aria-label="關閉">✕</button>' + popTabs() + '<h3>⭐ 累積閱讀星數獎勵</h3><p class="zr-pnote">目前 <b>' + tot + '</b> 顆星。獎勵會寄到信箱（稱號直接放進稱號殿堂）。</p><ul class="zr-ml">' +
      MILE.map(function (m) {
        var can = tot >= m[0], did = got[m[0]];
        return '<li class="' + (did ? 'got' : can ? 'can' : '') + '"><b>⭐ ' + m[0] + '</b><span>' + esc(m[1]) + '</span>' + (did ? '<em>已領取</em>' : can ? '<button type="button" class="zr-btn gold" data-mile="' + m[0] + '">領取</button>' : '<small>還差 ' + (m[0] - tot) + ' 顆</small>') + '</li>';
      }).join('') + '</ul></div></div>';
  }
  function mileClaim(k, btn) {
    var m = MILE.filter(function (x) { return x[0] === k; })[0]; if (!m) return; btn.disabled = true; btn.textContent = '領取中…';
    var p;
    if (cloudOn() && ZL().tx) p = ZL().tx('readMile', { k: k });
    else p = Promise.resolve().then(function () { // 本機預覽：直接放進錢包／背包
      if (totalStars() < k) throw new Error('閱讀星數還不夠');
      m[2].forEach(function (r) { if (/^star(Coin|Gem)$/.test(r.k)) A().wallet.add(r.k, r.n, '閱讀星數獎勵'); else if (window.CG && CG.grantItem) CG.grantItem(r.k, r.n); });
      var t = m[3] && window.ZT && ZT.api ? ZT.api('readMileTitle', { k: k, id: m[3] }).catch(function () { }) : null;
      return Promise.resolve(t).then(function () { return { success: true, local: true }; });
    });
    p.then(function (j) {
      var o = rd(); o.mile[k] = 1; save(o);
      toast(j && j.already ? '這個獎勵已經領過了' : j && j.local ? '已領取「' + m[1] + '」' : '獎勵已寄到信箱：' + m[1] + (m[3] ? '（稱號已放進稱號殿堂）' : ''));
      if (m[3] && window.ZT && ZT.sync) try { ZT.sync(); } catch (e) { }
      paint(); showMile();
    }).catch(function (e) { toast('⚠️ ' + e.message); btn.disabled = false; btn.textContent = '領取'; });
  }
  function showMile(tab, keepData) { var st = document.querySelector('#zrOv .zr-stage'); if (!st) return; if (tab) V.pt = tab; if (!V.pt) V.pt = 'mile'; if ((V.pt === 'cls' || V.pt === 'wall') && !keepData && CLS && !CLS.busy) CLS = null; if (V.pt === 'day' && !keepData && QS && !QS.busy) QS = null; if (V.pt === 'note' && !keepData && NOTES && !NOTES.busy) NOTES = null; var x = st.querySelector('.zr-pop'); if (!x && tab && keepData) return; var y = x ? x.querySelector('.zr-popc').scrollTop : 0; if (x) x.remove(); st.insertAdjacentHTML('beforeend', mileHtml()); var c = st.querySelector('.zr-popc'); if (c && keepData) c.scrollTop = y; bindPop(st); }
  function bindPop(st) {
    var p = st.querySelector('.zr-pop'); if (!p) return;
    p.onclick = function (e) { if (e.target === p) p.remove(); };
    p.querySelector('[data-zr="pclose"]').onclick = function () { p.remove(); };
    p.querySelectorAll('[data-mile]').forEach(function (b) { b.onclick = function () { mileClaim(+b.dataset.mile, b); }; });
    p.querySelectorAll('[data-rq]').forEach(function (b) { b.onclick = function () { rqClaim(b.dataset.rq, b); }; });
    p.querySelectorAll('[data-co]').forEach(function (b) { b.onclick = function () { p.remove(); goDaily(b.dataset.co, false); }; });
    p.querySelectorAll('[data-colike]').forEach(function (b) { b.onclick = function () { coLike(b); }; });
    p.querySelectorAll('[data-wlk]').forEach(function (b) { b.onclick = function () { wallLike(b); }; });
    p.querySelectorAll('[data-daygo]').forEach(function (b) { b.onclick = function () { p.remove(); goDaily(b.dataset.daygo, true); }; });
    p.querySelectorAll('[data-ptab]').forEach(function (b) { b.onclick = function () { if (b.dataset.ptab === 'ach' && window.ZT && ZT.sync) ZT.sync().then(function () { if (V.pt === 'ach') showMile('ach', true); }); showMile(b.dataset.ptab); }; });
  }

  /* ---------- 雲端同步 ---------- */
  function sync() {
    if (!cloudOn() || !user() || !A().cloud.api) return;
    A().cloud.api('readInfo', {}).then(function (j) {
      if (!j || !j.success) return; var o = rd(), ch = 0;
      Object.keys(j.units || {}).forEach(function (id) { var x = j.units[id] || {}, r = o.u[id] = o.u[id] || {}; if (!r.c || (x.s || 0) > (r.s || 0) || !r.paid || (x.p3 && !r.p3)) { r.c = 1; r.s = Math.max(r.s || 0, x.s || 1); r.paid = 1; if (x.p3) r.p3 = 1; ch = 1; } });
      (j.mile || []).forEach(function (k) { if (!o.mile[k]) { o.mile[k] = 1; ch = 1; } });
      (j.stamp || []).forEach(function (k) { o.ps = o.ps || {}; if (!o.ps[k]) { o.ps[k] = 1; ch = 1; } }); // 閱讀護照：已經領過的頁
      if (ch) { save(o); if (isOpen() && !V.S) paint(); }
    }).catch(function () { });
  }

  /* ---------- 事件 ---------- */
  function bind(ov) {
    var on = function (sel, f) { ov.querySelectorAll(sel).forEach(function (b) { b.onclick = function (e) { f(b, e); }; }); };
    on('[data-zr]', function (b) {
      var k = b.dataset.zr;
      if (/^(back|close|quit|lib|alback|go|restart|bkback)$/.test(k)) alStop();
      if (k === 'back' && V.S && V.S.rv) rvFlush(V.S);
      if (k === 'alback') { V.S = null; return paint(); }
      if (k === 'co') return showMile('cls');
      if (k === 'mynotes') return showMile('note');
      if (k === 'back') { if (V.S && !V.S.wrongMode && V.S.step < 5) { keep(); V.S = null; return paint(); } if (V.S) { V.S = null; return paint(); } return close(false); }
      if (k === 'close') return close(true);
      if (k === 'mile') return showMile('mile');
      if (k === 'cert') return cert();
      if (k === 'go') return start(V.sel, false);
      if (k === 'restart') return start(V.sel, true);
      if (k === 'next') return next();
      if (k === 'quit' || k === 'lib') { keep(); V.S = null; return paint(); }
      if (k === 'again') { var id = V.S.id; V.S = null; return start(id, true); }
      if (k === 'wfix') return wrongStart();
      if (k === 'wback') { V.S = null; V.tab = 'wrong'; V.wt = 'wrong'; return paint(); }
      if (k === 'vback') { V.S = null; V.tab = 'wrong'; V.wt = 'voc'; return paint(); }
      if (k === 'note') return noteSend(b);
      if (k === 'bkback') { V.S = null; return paint(); }
      if (k === 'rvgo' || k === 'rvmore') return rvStart(k === 'rvmore');
      if (k === 'rvback') { if (V.S && V.S.rv) rvFlush(V.S); V.S = null; V.tab = 'wrong'; V.wt = 'rv'; return paint(); }
    });
    on('[data-tab]', function (b) { alStop(); if (b.dataset.tab === 'book') { if (V.S && !V.S.wrongMode && V.S.step < 5) keep(); ttsStop(); shStop(); V.S = null; if (window.ZBook) ZBook.open({ from: 'read' }); else toast('有聲書圖書館載入中，請稍後再試'); return; } if (V.S && !V.S.wrongMode && V.S.step < 5) keep(); V.S = null; V.tab = b.dataset.tab; if (V.tab !== 'wrong') V.sel = firstTodo(V.tab); paint(); });
    on('[data-sel]', function (b) { var a = art(b.dataset.sel); if (!a) return; if (!isOpenArt(a)) toast(lvOpen(a.lv) ? '先完成前一篇才能開始這一篇' : lvLockText(a.lv)); V.sel = a.id; var o = rd(); o.last = a.id; save(o); var g = document.getElementById('zrGrid'), y = g ? g.scrollTop : 0; paint(); var g2 = document.getElementById('zrGrid'); if (g2) g2.scrollTop = y; if (!ov.classList.contains('fit')) try { ov.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { ov.scrollTop = 0; } });
    on('[data-say]', function (b) { if (TTS.on) ttsStop(); shStop(); if (!b.dataset.say) return; try { speechSynthesis.cancel(); } catch (e) { } speak(b.dataset.say); });
    on('[data-rall]', function () { shStop(); ttsAll(); });
    on('[data-wt]', function (b) { V.wt = b.dataset.wt; paint(); });
    on('[data-lvtab]', function (b) { var l = +b.dataset.lvtab; if (!lvList(l).length) return toast('「' + LV[l][1] + '」的文章即將上架'); if (!lvOpen(l)) toast(lvLockText(l)); V.tab = tabOfLv(l); var f = lvList(l).filter(function (a) { return isOpenArt(a) && !stars(a.id); })[0] || lvList(l)[0]; V.sel = f ? f.id : firstTodo(V.tab); paint(); });
    bindVadd(ov);
    on('[data-vdel]', function (b) { if (!confirm('把「' + b.dataset.vdel + '」從生字本移除？')) return; vocDel(b.dataset.vdel); paint(); });
    on('[data-vgo]', function (b) { vocStart(b.dataset.vgo); });
    on('[data-vflip]', function () { V.S.flip = true; paint(); });
    on('[data-vc]', function (b) { var S = V.S, it = S.list[S.i], ok = b.dataset.vc === '1'; vocMark(it.w, ok); if (ok) S.ok++; S.i++; S.flip = false; paint(); var n = S.list[S.i]; if (n) say(n.w); });
    on('[data-vq]', function (b) {
      var S = V.S, it = S.list[S.i]; if (!it || S.lock) return; var z = it.o[+b.dataset.vq], ok = z === it.z;
      if (!ok) { if (!it.bad) { it.bad = []; if (!S.rv) vocMark(it.w, false); } it.bad.push(+b.dataset.vq); paint(); fb('再想想看', 'bad'); return; }
      if (S.rv) rvMark(it, !it.bad); else if (!it.bad) { vocMark(it.w, true); S.ok++; }
      b.classList.add('right'); S.lock = true; fb('✨ 答對了！', 'ok');
      setTimeout(function () { if (V.S !== S) return; S.lock = false; S.i++; paint(); var n = S.list[S.i]; if (n && n.w && (!S.rv || n.k === 'v')) say(n.w); }, 800);
    });
    on('[data-daily]', function (b) { goDaily(b.dataset.daily, false); });
    on('[data-co]', function (b) { goDaily(b.dataset.co, false); });
    on('[data-fav]', function (b) { var y = favTog(b.dataset.fav); toast(y ? '♥ 已收藏到書架' : '已取消收藏'); var g = document.getElementById('zrGrid'), top = g ? g.scrollTop : 0; paint(); var g2 = document.getElementById('zrGrid'); if (g2) g2.scrollTop = top; });
    on('[data-aloud]', function (b) { alStart(b.dataset.aloud); });
    on('[data-book]', function (b) { bkStart(b.dataset.book); });
    on('[data-bk]', function (b) { // 有聲書的按鈕
      var S = V.S, k = b.dataset.bk, a = S && S.book && art(S.book); if (!a) return;
      if (k === 'play') { if (S.play) { bkStop(); return bkMark(); } return bkPlay(); }
      if (k === 'prev' || k === 'next') { S.i = Math.max(0, Math.min(a.tr.length - 1, S.i + (k === 'next' ? 1 : -1))); if (S.play) return bkPlay(); return bkMark(); }
      if (k === 'loop' || k === 'hide' || k === 'zh') { S[k] = !S[k]; var pl = S.play, y = (document.querySelector('#zrOv .zr-bk') || {}).scrollTop || 0; if (k === 'loop') { b.classList.toggle('on', S.loop); return; } bkStop(); paint(); var bx = document.querySelector('#zrOv .zr-bk'); if (bx) bx.scrollTop = y; if (pl) bkPlay(); }
    });
    on('[data-bs]', function (b) { var S = V.S; if (!S || !S.book) return; S.i = +b.dataset.bs; bkPlay(); });
    on('[data-bkr]', function (b) { try { localStorage.setItem('astra_bookrate', b.dataset.bkr); } catch (e) { } ov.querySelectorAll('[data-bkr]').forEach(function (x) { x.classList.toggle('on', x === b); }); if (V.S && V.S.play) bkPlay(); });
    on('[data-evc]', function (b) { evClaim(b.dataset.evc, b); });
    on('[data-reread]', function (b) { goDaily(b.dataset.reread, true); });
    on('[data-sf]', function (b) { V.sf = b.dataset.sf; paint(); });
    on('[data-psc]', function (b) { psClaim(b.dataset.psc, b); });
    on('[data-al]', function (b) { // 課文朗讀的按鈕
      var k = b.dataset.al, S = V.S; if (!S || !S.aloud) return;
      if (k === 'play' || k === 'slow') { if (AL) { alStop(); paint(); } return alPlay(k === 'slow'); }
      if (k === 'zh') { S.zh = !S.zh; return paint(); }
      if (k === 'mic') return alMic();
      if (k === 'skip') return alNext(true);
      if (k === 'again') return alStart(S.aloud);
    });
    ov.querySelectorAll('[data-voice]').forEach(function (sel) { sel.onclick = function (e) { e.stopPropagation(); }; sel.onchange = function () { if (ZL().setVoice) ZL().setVoice(sel.value); ttsStop(); if (V.S && V.S.book) { bkStop(); bkMark(); } speak('Hello! Let\'s read a story together.'); }; });
    on('[data-rate]', function (b) { try { localStorage.setItem('astra_readrate', b.dataset.rate); } catch (e) { } ov.querySelectorAll('[data-rate]').forEach(function (x) { x.classList.toggle('on', x === b); }); });
    on('[data-sh]', function (b) { shadow(+b.dataset.sh, b); });
    on('[data-wdel]', function (b) { var o = rd(), L = o.wrong.filter(artW), w = L[+b.dataset.wdel]; if (!w || !confirm('把這題從錯題移除？')) return; o.wrong = o.wrong.filter(function (x) { return x.key !== w.key; }); save(o); paint(); });
    on('[data-vw]', function (b) { ov.querySelectorAll('.zr-vw.on').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); var t = document.getElementById('zrVtip'); if (t) { t.innerHTML = '<b>' + esc(b.dataset.vw) + '</b>　' + esc(b.dataset.vz) + ' ' + vocBtn(b.dataset.vw, b.dataset.vz, V.S && V.S.id).replace('>☆<', '>☆ 加到生字本<').replace('>★<', '>★ 已在生字本<'); bindVadd(t); } say(b.dataset.vw.replace(/\//g, ' ')); });
    on('[data-zh]', function (b) { V.S.zh[b.dataset.zh] = !V.S.zh[b.dataset.zh]; keep(); paint(); if (TTS.on) ttsMark(TTS.i); });
    on('[data-zhall]', function () { V.S.zhAll = !V.S.zhAll; keep(); paint(); if (TTS.on) ttsMark(TTS.i); });
    on('[data-w5]', function (b) {
      var S = V.S, w = S.w5[S.wi]; if (S.lock) return; var o = w.o[+b.dataset.w5];
      if (ZL().ans) ZL().ans(!!o.ok && !(w.bad && w.bad.length), false);
      if (!o.ok) { w.bad = (w.bad || []).concat(+b.dataset.w5); keep(); paint(); fb('再找找看，答案就在線索裡', 'bad'); return; }
      b.classList.add('right'); S.lock = true; fb('✨ 答對了！', 'ok'); say(o.t);
      setTimeout(function () { if (V.S !== S) return; S.lock = false; S.wi++; keep(); paint(); }, 900);
    });
    on('[data-qa]', function (b) { var q = curQ(); if (!q || V.S.lock) return; answer(+b.dataset.qa === q.a, b); });
    on('[data-tl]', function (b) { var q = curQ(); if (!q || V.S.lock || q.typed.indexOf(+b.dataset.tl) >= 0) return; orderPlace(q, +b.dataset.tl); });
    on('[data-un]', function (b) { var q = curQ(); if (!q || V.S.lock) return; q.typed.splice(+b.dataset.un); paint(); });
    on('[data-clr]', function () { var q = curQ(); if (!q || V.S.lock) return; q.typed = []; paint(); });
    on('[data-hint]', function () { // 提示：排好下一個正確的字（用了提示就不算第一次答對）
      var q = curQ(); if (!q || V.S.lock) return;
      var k = 0; while (k < q.typed.length && tTxt(q, q.typed[k]) === q.tk[k]) k++;
      q.typed = q.typed.slice(0, k); if (k >= q.tk.length) return;
      var pick = q.tiles.filter(function (i) { return q.typed.indexOf(i) < 0 && tTxt(q, i) === q.tk[k]; })[0];
      if (pick == null) return; q.hinted = 1; orderPlace(q, pick);
    });
  }
  function bindVadd(root) { root.querySelectorAll('[data-vadd]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); var w = b.dataset.vadd; if (vocHas(w)) { toast('「' + w + '」已經在生字本裡了'); return; } vocAdd(w, b.dataset.vz, b.dataset.vid); b.classList.add('on'); b.textContent = b.textContent.length > 2 ? '★ 已在生字本' : '★'; toast('已加到生字本：' + w); }; }); }
  function goDaily(id, go) { // 跳到今日一篇（在別的難度分頁就切過去）
    var a = art(id); if (!a) return;
    var t = TABS.filter(function (x) { return x[2] && x[2].indexOf(a.lv) >= 0; })[0]; if (t) V.tab = t[0];
    V.S = null; V.sel = id; var o = rd(); o.last = id; save(o);
    if (go && isOpenArt(a)) return start(id, false);
    paint();
  }
  function afterSess(ov) { var ev = ov.querySelector('#zrEv'); if (ev && ev.scrollIntoView) try { ev.scrollIntoView({ block: 'center' }); } catch (e) { } }

  function extDone(lg, cloud) { // 有聲書通過測驗：也算讀完一篇（連續天數、每日閱讀獎勵；雲端用自己的紀錄確認）
    var o = rd(); o.log = (Array.isArray(o.log) ? o.log : []).concat([lg]).slice(-150); save(o); if (cloud) { rdTitleSync(); autoDaily(); }
  }
  window.ZRead = { wrongAdd: addWrong, wrongFixed: markFixed, vocAdd: vocAdd, vocHas: vocHas, extDone: extDone, refresh: function () { if (isOpen() && !V.S) paint(); }, open: open, close: close, isOpen: isOpen, arts: arts, art: art, stars: stars, totalStars: totalStars, MILE: MILE, LV: LV, RW: RW, load: loadArts, logs: function () { return rd().log || []; } };
})();
