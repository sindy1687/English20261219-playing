/* 星辰有聲書圖書館
 * 書單：data/audiobooks/index.json（打開圖書館才讀）；故事：data/audiobooks/<bookId>.json（點書才讀）；封面、插圖、音檔用到才載入。
 * 流程：預習 → 重點單字 → 有聲閱讀 → 逐句跟讀 → 故事理解（5W1H）→ 閱讀測驗 → 錯題訂正 → 學習結算。
 * 進度：zodiac_ab_<帳號>（跟著存檔上傳，換裝置會接上）；播放設定只存在這台裝置。
 * 測驗：雲端給亂數種子、批改、發獎勵（GAS/星語有聲書.gs）；錯題放進閱讀探索原本的「我的書房 → 錯題」，生字放進原本的生字本。
 * 跟讀：語音辨識只用來幫忙確認，不錄音、不存聲音。
 */
(function () {
  'use strict';
  /* ab-plan 開始：出題與批改（js/audiobook.js 和 GAS/星語有聲書.gs 要一模一樣；tools 的測試會比對） */
  var AB_REPS = 3, AB_PASS = 80, AB_THREE = 90; // 每句跟讀次數、及格分數、三星分數
  function abRng(seed) { var t = seed >>> 0; return function () { t = (t + 0x6D2B79F5) >>> 0; var r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  function abMix(a, R) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function abMixNo(n, R) { var id = [], i, s; for (i = 0; i < n; i++) id.push(i); for (var k = 0; k < 9; k++) { s = abMix(id, R); if (n < 2 || s.some(function (x, y) { return x !== y; })) break; } if (n > 1 && s.every(function (x, y) { return x === y; })) s = s.slice(1).concat(s[0]); return s; }
  function abPlan(b, seed, noVoice) { // 用同一個亂數種子，遊戲和雲端會排出一樣的題目；noVoice：這台裝置沒有英文語音，聽力題換成看字題
    var R = abRng(seed), S = b.sentences, V = b.vocabulary, Q = b.questions, out = [], voc = abMix(V.map(function (v, i) { return i; }), R), vn = 0, pools = {};
    var next = function () { return voc[vn++ % voc.length]; };
    var draw = function (k) { if (!pools[k]) pools[k] = abMix(Q[k].map(function (x, i) { return i; }), R); return pools[k].length ? pools[k].shift() : -1; };
    var pick = function (right, all) { var o = abMix([right].concat(abMix(all.filter(function (x) { return x !== right; }), R).slice(0, 3)), R); return { o: o, a: o.indexOf(right) }; };
    var G = {
      ez: function () { var i = next(), v = V[i], p = pick(v.zh, V.map(function (x) { return x.zh; })); return { id: 'ez' + i, t: 'ez', q: v.en, o: p.o, a: p.a, e: v.s, w: v.en }; },
      ze: function () { var i = next(), v = V[i], p = pick(v.en, V.map(function (x) { return x.en; })); return { id: 'ze' + i, t: 'ze', q: v.zh, o: p.o, a: p.a, e: v.s, w: v.en }; },
      lw: function () { if (noVoice) return G.ze(); var i = next(), v = V[i], p = pick(v.en, V.map(function (x) { return x.en; })); return { id: 'lw' + i, t: 'lw', q: v.zh, o: p.o, a: p.a, e: v.s, w: v.en, say: v.en }; },
      lf: function () {
        var i = next(), v = V[i], s = S[v.s], re = new RegExp('\\b' + v.en + '\\b', 'i'), m = re.exec(s.en)[0];
        var cap = function (w) { return /^[A-Z]/.test(m) ? w.charAt(0).toUpperCase() + w.slice(1) : w; };
        var p = pick(m, [m].concat(V.filter(function (x, k) { return k !== i && !new RegExp('\\b' + x.en + '\\b', 'i').test(s.en); }).map(function (x) { return cap(x.en); })));
        return { id: (noVoice ? 'rf' : 'lf') + i, t: noVoice ? 'rf' : 'lf', q: s.en.replace(re, '_____'), z: s.zh, o: p.o, a: p.a, e: v.s, full: s.en, say: noVoice ? '' : s.en };
      },
      q: function () { var i = draw('q'); if (i < 0) return null; var x = Q.q[i], p = pick(x.o[x.a], x.o); return { id: 'q' + i, t: 'q', q: x.q, o: p.o, a: p.a, e: x.e }; },
      w: function () { var i = draw('w'); if (i < 0) return null; var x = Q.w[i], p = pick(x.o[x.a], x.o); return { id: 'w' + i, t: 'w', k: x.k, q: x.q, z: x.z, o: p.o, a: p.a, e: x.e }; },
      tf: function () { var i = draw('tf'); if (i < 0) return null; var x = Q.tf[i]; return { id: 'tf' + i, t: 'tf', q: x.q, a: x.a, e: x.e }; },
      sq: function () { var i = draw('s'); if (i < 0) return null; var ix = Q.s[i].i; return { id: 'sq' + i, t: 'sq', q: '把事情照故事發生的順序排好', tk: ix.map(function (k) { return S[k].en; }), tiles: abMixNo(ix.length, R), e: ix[0] }; },
      od: function () {
        var L = S.map(function (s, i) { return i; }).filter(function (i) { var n = S[i].en.split(' ').length; return n >= 4 && n <= 10 && !/"/.test(S[i].en) && !out.some(function (q) { return q.id === 'od' + i; }); });
        if (!L.length) return null; var i = L[Math.floor(R() * L.length)], tk = S[i].en.split(' '); return { id: 'od' + i, t: 'od', q: S[i].zh, tk: tk, tiles: abMixNo(tk.length, R), e: i };
      },
      sa: function () { var i = draw('a'); if (i < 0) return null; var x = Q.a[i]; return { id: 'sa' + i, t: 'sa', q: x.q, ref: x.a, k: x.k, e: x.e }; }
    };
    var BASE = ['ez', 'ze', 'lw', 'lf', 'q', 'w', 'tf', 'sq', 'od', 'sa'], L = b.difficulty;
    var mix = L === 1 ? ['ez', 'lw', 'lf', 'q', 'tf', 'sq', 'od'].concat(abMix(['ze', 'w', 'sa'], R).slice(0, 1)) : BASE.concat(L >= 4 ? ['q', 'w'] : [], L >= 6 ? ['tf', 'lf'] : []);
    mix.forEach(function (k) { var q = G[k](); if (q) out.push(q); });
    return out.sort(function (x, y) { return BASE.indexOf(x.t === 'rf' ? 'lf' : x.t) - BASE.indexOf(y.t === 'rf' ? 'lf' : y.t); });
  }
  function abGrade(q, a) { // 一題有沒有答對。a：選項號碼；排序題是字卡號碼的順序；簡答題是文字
    if (q.t === 'sq' || q.t === 'od') return Array.isArray(a) && a.length === q.tk.length && a.slice().sort(function (x, y) { return x - y; }).every(function (x, i) { return x === i; }) && a.every(function (x, i) { return q.tk[x] === q.tk[i]; });
    if (q.t === 'sa') { var s = ' ' + String(a == null ? '' : a).toLowerCase().slice(0, 200).replace(/[^a-z0-9]+/g, ' ') + ' '; return q.k.some(function (k) { return s.indexOf(' ' + k) >= 0; }); }
    return typeof a === 'number' && a === q.a;
  }
  /* ab-plan 結束 */

  function A() { return window.ASTRA; }
  function ZL() { return window.ZLearn || {}; }
  function user() { return A() && A().user ? A().user() : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function toast(t) { if (A() && A().toast) A().toast(t); }
  function cloudOn() { return ZL().cloudOn ? ZL().cloudOn() : false; }
  function $(s) { var o = document.getElementById('zaOv'); return o ? o.querySelector(s) : null; }
  function $$(s) { var o = document.getElementById('zaOv'); return o ? [].slice.call(o.querySelectorAll(s)) : []; }
  function nw(s) { return String(s).split(/\s+/).filter(String).length; }
  function tday() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
  var UI = 'assets/read/ui/', DIR = 'data/audiobooks/';
  var LV = { 1: ['入門級', '30～60 字'], 2: ['基礎級', '60～120 字'], 3: ['成長級', '120～250 字'], 4: ['進階級', '250～400 字'], 5: ['挑戰級', '400～600 字'], 6: ['星辰級', '600～1,000 字'] };
  var RATES = [0.5, 0.75, 1, 1.25, 1.5], TXT = [['both', '中英對照'], ['en', '純英文'], ['off', '隱藏文字']];
  var STEPS = [['📖', '預習'], ['🔤', '重點單字'], ['🎧', '有聲閱讀'], ['🎤', '逐句跟讀'], ['🔍', '故事理解'], ['✏️', '閱讀測驗'], ['📕', '錯題訂正'], ['🏆', '學習結算']];
  var QN = { ez: '英文選中文', ze: '中文選英文', lw: '聽音辨字', lf: '聽力填空', rf: '看句填空', q: '閱讀理解', w: '5W1H', tf: '是非題', sq: '事件排序', od: '句子重組', sa: '簡短英文回答' };
  var FILT = [['rec', '✨ 推薦'], ['all', '📚 全部'], ['cont', '🎧 繼續收聽'], ['fav', '💜 我的收藏'], ['done', '🏅 已完成'], ['asg', '📋 教師指定']];

  /* ---------- 進度（一位玩家一份，記在記憶體，重要時間點才寫入） ---------- */
  var ST = null, dirty = 0;
  function key(u) { return 'zodiac_ab_' + u; }
  function read(u) { var o = jget(key(u)) || {}; if (!o.b || typeof o.b !== 'object') o.b = {}; if (!Array.isArray(o.fav)) o.fav = []; if (!o.t || typeof o.t !== 'object') o.t = {}; return o; }
  function st() { var u = user(); if (!ST || ST.u !== u) { if (ST) flush(); ST = { u: u, o: read(u) }; dirty = 0; } return ST.o; }
  function flush() { if (!ST || !dirty || !ST.u) return; dirty = 0; jset(key(ST.u), ST.o); }
  function touch(now) { dirty++; if (now || dirty >= 6) flush(); } // 不是每一句都寫：累積 6 次變動，或暫停、換步驟、離開時才寫
  function rec(id) { return st().b[id] || {}; }
  function recW(id) { var o = st(); return o.b[id] = o.b[id] || {}; }
  function heard(id) { return (rec(id).h || '').split('').filter(function (c) { return c === '1'; }).length; }
  function setHeard(id, i, n) { var r = recW(id), h = (r.h || '').padEnd(n, '0').slice(0, n); if (h.charAt(i) !== '1') r.h = h.slice(0, i) + '1' + h.slice(i + 1); else r.h = h; }
  function pct(b) { // 整本書的學習進度：聽讀 60%、跟讀 15%、理解 10%、測驗 15%
    var r = rec(b.id); if (r.s) return 100; var sn = b.sn || 1; return Math.min(99, Math.round(heard(b.id) / sn * 60 + (r.shd ? 15 : 0) + (r.cpd ? 10 : 0)));
  }
  function set() { var s = jget('astra_abset') || {}; return { rate: RATES.indexOf(s.rate) >= 0 ? s.rate : 1, acc: s.acc === 'gb' ? 'gb' : 'us', vol: s.vol >= 0 && s.vol <= 1 ? s.vol : 1, txt: s.txt || 'both', img: s.img !== false, auto: s.auto !== false, rep: !!s.rep }; }
  function setPut(k, v) { var s = set(); s[k] = v; jset('astra_abset', s); }

  /* ---------- 書單和故事 ---------- */
  var IDX = null, BOOKS = {}, loading = null;
  function getLocal(u) { // 直接點開 index.html（file://）：瀏覽器不准讀 .json，改載入同內容的 .js
    var n = u.replace(/^.*\//, '').replace(/\.json.*$/, ''); return new Promise(function (ok, no) {
      var e = document.createElement('script'); e.src = DIR + n + '.js'; e.onload = function () { e.remove(); var j = (window.ZABD || {})[n]; j ? ok(j) : no(new Error('資料格式不對')); }; e.onerror = function () { e.remove(); no(new Error('找不到檔案 ' + n + '.js')); }; document.head.appendChild(e);
    });
  }
  function getJson(u) {
    if (location.protocol === 'file:') return getLocal(u);
    return fetch(u).then(function (r) { if (!r.ok) throw new Error('網站回應 ' + r.status); return r.json(); }); }
  function loadIndex() { return loading || (loading = getJson(DIR + 'index.json?t=' + Math.floor(Date.now() / 600000)).then(function (j) { IDX = (j.books || []).filter(function (b) { return b.on !== false; }); return IDX; }).catch(function (e) { loading = null; throw e; })); }
  function meta(id) { return (IDX || []).filter(function (b) { return b.id === id; })[0] || null; }
  function loadBook(id) { var m = meta(id); if (!m) return Promise.reject(new Error('沒有這本書')); if (BOOKS[id]) return Promise.resolve(BOOKS[id]); return getJson(DIR + id + '.json?v=' + m.v).then(function (b) { return BOOKS[id] = b; }); }
  var synced = '';
  function sync() { // 和雲端對齊每本書的星數和領獎狀況（每次登入只讀一次）
    var u = user(); if (!cloudOn() || !u || synced === u || !A().cloud.api) return;
    A().cloud.api('abInfo', {}).then(function (j) {
      if (!j || !j.success || user() !== u) return; synced = u;
      Object.keys(j.books || {}).forEach(function (id) { var x = j.books[id], r = recW(id); r.s = Math.max(r.s || 0, x.s || 0); r.best = Math.max(r.best || 0, x.best || 0); r.n = Math.max(r.n || 0, x.n || 0); r.paid = x.paid; r.p3 = x.p3; });
      touch(1); if (isOpen() && !V.S) paint();
    }).catch(function () { });
  }

  /* ---------- 聲音：同一時間只有一個 ---------- */
  var P = { on: false, i: 0, tk: 0, el: null, t0: 0, once: null }, NOTE = '';
  function voices() { return window.ZVoice ? ZVoice.list() : []; }
  function hasTTS() { return !!(window.speechSynthesis && window.SpeechSynthesisUtterance); }
  function pickVoice(acc) { var L = voices(), re = acc === 'gb' ? /^en[-_]GB/i : /^en[-_]US/i, k = ZL().voiceKey ? ZL().voiceKey() : ''; return L.filter(function (v) { return re.test(v.lang) && v.name + '|' + v.lang === k; })[0] || L.filter(function (v) { return re.test(v.lang); })[0] || L[0] || null; }
  function waitVoices(fn) { // 有些瀏覽器要等一下才有語音清單
    if (!hasTTS() || voices().length) return fn(); var n = 0, iv = setInterval(function () { if (voices().length || ++n > 12) { clearInterval(iv); fn(); } }, 120); try { speechSynthesis.getVoices(); } catch (e) { }
  }
  function canSay(b) { return !!(b && b.audio) || (hasTTS() && voices().length > 0); }
  function noVoiceText() { return hasTTS() ? '這台裝置沒有可用的英文語音，所以沒有播出聲音。可以到裝置的「文字轉語音」設定下載英文語音，或改用 Chrome、Edge、Safari；也可以先看文字，讀完一句按「下一句」。' : '這個瀏覽器不支援語音播放。請改用 Chrome、Edge 或 Safari；也可以先看文字，讀完一句按「下一句」。'; }
  function note(t) { NOTE = t || ''; var n = $('#zaNote'); if (n) { n.hidden = !NOTE; n.textContent = NOTE ? '🔇 ' + NOTE : ''; } }
  function hush() { P.tk++; if (P.el) { try { P.el.pause(); P.el.removeAttribute('src'); } catch (e) { } P.el = null; } clearTimeout(P.wd); try { if (hasTTS()) speechSynthesis.cancel(); } catch (e) { } }
  /* 播一段聲音。cb(ok, 秒數)：ok＝真的播完；播不出來會顯示原因，不會當成播完 */
  function sound(text, src, cb, rate) {
    hush(); srStop(); var tk = P.tk, s = set(), t0 = 0, end = function (ok) { if (P.tk !== tk) return; clearTimeout(P.wd); P.tk++; P.el = null; cb && cb(ok, t0 ? (Date.now() - t0) / 1000 : 0); };
    var tts = function () {
      if (!hasTTS() || !voices().length) { note(noVoiceText()); return end(false); }
      var u = new SpeechSynthesisUtterance(text), v = pickVoice(s.acc); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
      u.rate = Math.max(.4, (rate || s.rate) * .95); u.volume = s.vol;
      u.onstart = function () { if (P.tk !== tk) return; t0 = Date.now(); clearTimeout(P.wd); note(v && !(s.acc === 'gb' ? /GB/i : /US/i).test(v.lang) ? '這台裝置沒有' + (s.acc === 'gb' ? '英式' : '美式') + '聲音，先用「' + v.name + '」播放。' : ''); };
      u.onend = function () { if (P.tk === tk && !t0) { note(noVoiceText()); return end(false); } end(true); };
      u.onerror = function (e) { if (P.tk !== tk) return; if (!/interrupted|canceled/.test(e && e.error || '')) note('語音播放失敗，請再按一次播放，或換一個瀏覽器。'); end(false); };
      P.u = u; // 留著參考，避免被瀏覽器提早回收
      P.wd = setTimeout(function () { if (P.tk !== tk || t0) return; try { speechSynthesis.cancel(); } catch (e) { } note('等了 5 秒還沒有聲音。' + noVoiceText()); end(false); }, 5000);
      try { speechSynthesis.speak(u); } catch (e) { note(noVoiceText()); end(false); }
    };
    if (!src) return tts();
    var a = P.el = new Audio(src); a.playbackRate = rate || s.rate; if (window.AM && AM.voice) AM.voice(a, s.vol); else a.volume = s.vol;
    a.onplaying = function () { if (!t0) t0 = Date.now(); note(''); }; a.onended = function () { end(true); };
    var bad = false, fall = function () { if (P.tk !== tk || bad) return; bad = true; P.el = null; tts(); }; // 音檔壞了或還沒放上來：改用語音合成
    a.onerror = fall; var p = a.play(); if (p && p.catch) p.catch(function (e) { if (e && e.name === 'NotAllowedError') { note('瀏覽器擋下了自動播放，請再按一次播放。'); return end(false); } fall(); });
  }
  function srcOf(b, i) { return b.audio ? b.audio.dir + (i + 1) + '.mp3' + (b.audio.v || '') : ''; }
  function sayText(t) { stopPlay(); sound(t, ''); }

  /* ---------- 有效學習時間：真的播完或讀完一句才算；同一句一天最多算 3 次，掛著不動不算 ---------- */
  var lastAct = Date.now();
  function credit(b, i, sec) {
    var o = st(), d = tday(), k = b.bookId + ':' + i; if (o.t.d !== d) o.t = { d: d, c: {}, s: 0, all: o.t.all || 0 };
    if ((o.t.c[k] || 0) >= 3 || document.hidden) return; o.t.c[k] = (o.t.c[k] || 0) + 1;
    sec = Math.max(0, Math.min(sec, nw(b.sentences[i].en) * 1.4 + 2)); if (!sec) return;
    o.t.s = Math.round((o.t.s + sec) * 10) / 10; o.t.all = Math.round(((o.t.all || 0) + sec) * 10) / 10; if (ZL().time) ZL().time(sec);
  }

  /* ---------- 播放器 ---------- */
  function playAt(i, one) {
    var S = V.S, b = S && S.b; if (!b) return; var n = b.sentences.length; i = Math.max(0, Math.min(n - 1, i)); P.on = true; P.i = i; S.shown = Date.now(); mark();
    var r = recW(b.bookId); r.i = i; r.at = Date.now(); touch();
    sound(b.sentences[i].en, srcOf(b, i), function (ok, sec) {
      if (V.S !== S || S.step !== 2) return;
      if (!ok) { P.on = false; return mark(); }
      setHeard(b.bookId, i, n); credit(b, i, sec); touch(); S.shown = Date.now();
      var s = set(); if (one) { P.on = false; return mark(); }
      if (Date.now() - lastAct > 600000) { P.on = false; touch(1); mark(); return toast('⏸ 已經 10 分鐘沒有操作，先幫你暫停。想繼續就按播放'); }
      if (s.rep) return gap(function () { playAt(i); }, S);
      if (!s.auto || i >= n - 1) { P.on = false; touch(1); mark(); if (i >= n - 1) toast('🎉 整個故事聽完了！'); return; }
      gap(function () { playAt(i + 1); }, S);
    });
  }
  function gap(fn, S) { var tk = P.tk; P.gp = setTimeout(function () { if (P.on && P.tk === tk && V.S === S) fn(); }, 350); }
  function stopPlay() { clearTimeout(P.gp); P.on = false; hush(); }
  function pause() { stopPlay(); touch(1); mark(); }
  function toggle() { var S = V.S; if (!S || S.step !== 2) return; if (P.on) return pause(); waitVoices(function () { if (V.S === S && S.step === 2) playAt(P.i); }); }
  function step1(d) { // 上一句／下一句。沒有聲音時，看完一句按下一句也算讀過（要停留夠久）
    var S = V.S, b = S.b, n = b.sentences.length, on = P.on, sec = (Date.now() - (S.shown || Date.now())) / 1000, w = nw(b.sentences[P.i].en);
    if (d > 0 && !on && sec >= w * .3) { setHeard(b.bookId, P.i, n); credit(b, P.i, Math.min(sec, w * .8)); }
    stopPlay(); P.i = Math.max(0, Math.min(n - 1, P.i + d)); S.shown = Date.now(); var r = recW(b.bookId); r.i = P.i; r.at = Date.now(); touch();
    if (on) playAt(P.i); else mark();
  }
  function mark() { // 只更新變動的地方，不重畫整頁
    var S = V.S; if (!S || S.step !== 2) return; var b = S.b, n = b.sentences.length, h = rec(b.bookId).h || '', hn = heard(b.bookId);
    $$('.za-s').forEach(function (el, k) { el.classList.toggle('on', k === P.i); el.classList.toggle('say', k === P.i && P.on); el.classList.toggle('hd', h.charAt(k) === '1'); });
    var c = $('.za-s.on'), box = $('#zaTxt'); if (c && box) { var y = c.offsetTop - box.clientHeight / 2 + c.offsetHeight / 2; if (Math.abs(box.scrollTop - y) > 30) box.scrollTo({ top: y, behavior: Math.abs(box.scrollTop - y) > 500 ? 'auto' : 'smooth' }); }
    var pb = $('#zaPlay'); if (pb) { pb.innerHTML = P.on ? '⏸<span>暫停</span>' : '▶<span>播放</span>'; pb.setAttribute('aria-label', P.on ? '暫停' : '播放'); }
    var rg = $('#zaRg'); if (rg) rg.value = P.i; var tx = $('#zaPos'); if (tx) tx.textContent = '第 ' + (P.i + 1) + ' / ' + n + ' 句';
    var need = Math.ceil(n * .8), nx = $('#zaNext2'); if (nx) { nx.disabled = hn < need; nx.textContent = hn < need ? '再聽 ' + (need - hn) + ' 句就能繼續' : '下一步：逐句跟讀 ›'; }
    var ci = chapOf(b, P.i), im = $('#zaScene'); if (im && +im.dataset.c !== ci) { im.dataset.c = ci; im.innerHTML = sceneHtml(b, ci); }
    var hp = $('#zaHp'); if (hp) hp.textContent = '已聽讀 ' + hn + ' / ' + n + ' 句';
  }
  function chapOf(b, i) { var c = 0; b.chapters.forEach(function (x, k) { if (i >= x.from) c = k; }); return c; }
  document.addEventListener('visibilitychange', function () { if (document.hidden && isOpen()) { if (P.on) { pause(); V.bg = 1; } else { hush(); } srStop(); flush(); } else if (V.bg) { V.bg = 0; toast('⏸ 離開畫面時已經暫停，按播放繼續'); } });
  window.addEventListener('pagehide', function () { hush(); srStop(); flush(); });
  ['pointerdown', 'keydown'].forEach(function (k) { document.addEventListener(k, function () { lastAct = Date.now(); }, true); });
  document.addEventListener('keydown', function (e) {
    if (!isOpen() || !V.S || V.S.step !== 2 || /INPUT|SELECT|TEXTAREA|BUTTON/.test((e.target || {}).tagName || '')) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); } else if (e.code === 'ArrowRight') { e.preventDefault(); step1(1); } else if (e.code === 'ArrowLeft') { e.preventDefault(); step1(-1); }
  });

  /* ---------- 語音辨識（跟讀輔助，不錄音） ---------- */
  var SR = null;
  function srOK() { return !!(ZL().srOK && ZL().srOK() && ZL().scoreSent && (window.SpeechRecognition || window.webkitSpeechRecognition)); }
  function srStop() { if (SR) { var r = SR; SR = null; try { r.abort(); } catch (e) { } } }
  function srGo(en, done) {
    hush(); srStop(); var C = window.SpeechRecognition || window.webkitSpeechRecognition, r, got = null, err = '';
    try { r = new C(); } catch (e) { return done(null, '這個瀏覽器不能使用語音辨識'); }
    r.lang = set().acc === 'gb' ? 'en-GB' : 'en-US'; r.interimResults = false; r.maxAlternatives = 4; r.continuous = false; SR = r;
    r.onresult = function (e) { var a = []; for (var k = 0; k < e.results.length; k++) for (var m = 0; m < e.results[k].length; m++) a.push(e.results[k][m].transcript); got = ZL().scoreSent(en, a.length ? a : ['']); };
    r.onerror = function (e) { err = e && e.error === 'not-allowed' ? '需要允許使用麥克風（不會錄音）；也可以按「我唸完了」' : e && e.error === 'no-speech' ? '沒有聽到聲音，再試一次' : e && e.error === 'aborted' ? '' : '語音辨識暫時不能用，可以按「我唸完了」'; };
    r.onend = function () { var me = SR === r; if (me) SR = null; done(got, me ? err : ''); };
    try { r.start(); } catch (e) { SR = null; done(null, '語音辨識無法啟動，可以按「我唸完了」'); }
  }

  /* ---------- 畫面：外框 ---------- */
  var V = { f: 'rec', lv: '', cat: '', q: '', S: null, from: '' };
  function isOpen() { var o = document.getElementById('zaOv'); return !!(o && !o.hidden); }
  function open(opt) {
    if (!user()) return toast('請先登入'); opt = opt || {};
    var o = document.getElementById('zaOv'); if (!o) { o = document.createElement('div'); o.id = 'zaOv'; o.className = 'za-ov'; document.body.appendChild(o); o.addEventListener('click', click); o.addEventListener('input', input); o.addEventListener('change', input); }
    try { if (hasTTS()) { speechSynthesis.cancel(); speechSynthesis.getVoices(); } } catch (e) { } // 停掉其他朗讀
    V.from = opt.from || ''; V.S = null; V.err = ''; o.hidden = false; document.body.classList.add('za-open'); st(); paint();
    loadIndex().then(function () { if (!isOpen()) return; sync(); if (opt.id && meta(opt.id)) return openBook(opt.id, opt.go); if (!V.S) paint(); }).catch(function () { V.err = '書單讀取失敗，請確認網路後再試一次'; if (isOpen()) paint(); });
  }
  function close() {
    leave(); V.S = null; var o = document.getElementById('zaOv'); if (o) { o.hidden = true; o.innerHTML = ''; } document.body.classList.remove('za-open');
    if (ZL().refresh) ZL().refresh(); if (window.ZRead && ZRead.refresh) ZRead.refresh();
  }
  function leave() { stopPlay(); srStop(); note(''); flush(); }
  function starH(n) { var h = ''; for (var i = 1; i <= 3; i++) h += '<i' + (i <= n ? ' class="on"' : '') + '>★</i>'; return '<span class="za-st" aria-label="' + n + ' 顆星">' + h + '</span>'; }
  function coverH(m, big) { // 還沒有封面圖：用文字封面
    return m.cv ? '<img src="' + esc(m.cv) + '" alt="" loading="lazy" decoding="async">' : '<span class="za-tc l' + m.lv + '"><small>' + LV[m.lv][0] + '</small><b>' + esc(m.t) + '</b><i>✦</i><em>' + esc(m.zt) + '</em></span>';
  }
  function paint() {
    var o = document.getElementById('zaOv'); if (!o || o.hidden) return; var S = V.S, tot = 0; Object.keys(st().b).forEach(function (k) { tot += st().b[k].s || 0; });
    o.innerHTML = '<div class="za-w' + (S ? ' s' + S.step : '') + '"><header class="za-hd"><button type="button" class="za-back" data-z="back"><img src="' + UI + 'back.webp" alt=""><span>返回</span></button><div class="za-plq"><img src="' + UI + 'plaque.webp" alt=""><b>有聲書圖書館</b></div>' +
      '<div class="za-tot" title="有聲書星數"><img src="' + UI + 'stars.webp" alt=""><span>' + tot + ' / ' + (IDX ? IDX.length * 3 : '—') + '</span></div></header>' +
      '<p class="za-note" id="zaNote" role="status"' + (NOTE ? '' : ' hidden') + '>' + (NOTE ? '🔇 ' + esc(NOTE) : '') + '</p>' +
      (V.err ? '<div class="za-pn za-msg"><p>⚠️ ' + esc(V.err) + '</p><button type="button" class="za-b" data-z="retry">再試一次</button></div>' : !IDX ? '<div class="za-pn za-msg"><p>書單載入中…</p></div>' : S ? bookHtml(S) : homeHtml()) + '</div>';
    o.dataset.au = S && S.step === 2 ? 'play' : ''; // 音樂場景
    if (S && S.step === 2) { mark(); }
  }

  /* ---------- 首頁 ---------- */
  function recLv() { // 推薦等級：最近通過的最高等級；平均 90 分以上就往上一級
    var L = (IDX || []).filter(function (b) { return rec(b.id).s; }); if (!L.length) return 1; var lv = Math.max.apply(null, L.map(function (b) { return b.lv; })), T = L.filter(function (b) { return b.lv === lv; });
    var av = T.reduce(function (a, b) { return a + (rec(b.id).best || 0); }, 0) / T.length; return av >= 90 && T.length >= 2 ? Math.min(6, lv + 1) : lv;
  }
  function going(b) { var r = rec(b.id); return !r.s && (heard(b.id) > 0 || r.st > 0); }
  function listOf() {
    var L = IDX.slice(), f = V.f, o = st(), lv = recLv(), q = V.q.trim().toLowerCase();
    if (f === 'rec' && !q && !V.lv && !V.cat) { L = L.filter(function (b) { return !rec(b.id).s && Math.abs(b.lv - lv) <= 1; }); L.sort(function (a, b) { return Math.abs(a.lv - lv) - Math.abs(b.lv - lv) || a.lv - b.lv; }); L = L.slice(0, 6); }
    if (f === 'cont') L = L.filter(going).sort(function (a, b) { return (rec(b.id).at || 0) - (rec(a.id).at || 0); });
    if (f === 'fav') L = L.filter(function (b) { return o.fav.indexOf(b.id) >= 0; });
    if (f === 'done') L = L.filter(function (b) { return rec(b.id).s; });
    if (f === 'asg') L = [];
    return L.filter(function (b) { return (!V.lv || b.lv === +V.lv) && (!V.cat || b.c === V.cat) && (!q || (b.t + ' ' + b.zt + ' ' + b.d + ' ' + b.c).toLowerCase().indexOf(q) >= 0); });
  }
  function cardH(b) {
    var r = rec(b.id), p = pct(b), fav = st().fav.indexOf(b.id) >= 0;
    return '<article class="za-card"><button type="button" class="za-cv" data-book="' + b.id + '" aria-label="' + esc(b.zt + ' ' + b.t) + '">' + coverH(b) + (p ? '<span class="za-cp"><i style="width:' + p + '%"></i></span>' : '') + '</button><button type="button" class="za-fav' + (fav ? ' on' : '') + '" data-fav="' + b.id + '" aria-label="' + (fav ? '取消收藏' : '收藏') + '">' + (fav ? '💜' : '🤍') + '</button>' +
      '<div class="za-ci" data-book="' + b.id + '"><b>' + esc(b.zt) + '</b><span class="en">' + esc(b.t) + '</span><small><em class="l' + b.lv + '">' + LV[b.lv][0] + '</em>' + b.wc + ' 字・約 ' + b.min + ' 分</small><p>' + starH(r.s || 0) + '<small>' + (r.s ? '最佳 ' + r.best + ' 分' : p ? '進度 ' + p + '%' : '還沒開始') + '</small></p></div></article>';
  }
  function emptyT() { return V.q || V.lv || V.cat ? '找不到符合的書，換個關鍵字或篩選試試。' : { rec: '這個程度的書都完成了！到「全部」挑戰更高的等級吧。', cont: '目前沒有聽到一半的書。', fav: '還沒有收藏。在書的封面右上角按愛心就能收藏。', done: '還沒有完成的書，從推薦的第一本開始吧！', asg: '教師指定功能會在下一個階段開放，現在還沒有指定的書。' }[V.f] || '目前沒有書。'; }
  function gridH() { var L = listOf(); return L.length ? L.map(cardH).join('') : '<p class="za-empty">' + emptyT() + '</p>'; }
  function homeHtml() {
    var o = st(), D = IDX.filter(function (b) { return rec(b.id).s; }), wc = D.reduce(function (a, b) { return a + b.wc; }, 0), c = IDX.filter(going).sort(function (a, b) { return (rec(b.id).at || 0) - (rec(a.id).at || 0); })[0], cats = IDX.map(function (b) { return b.c; }).filter(function (x, i, L) { return L.indexOf(x) === i; });
    var opt = function (v, t, cur) { return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    return '<div class="za-top"><section class="za-pn za-me"><h3>我的閱讀成果</h3><div>' + [[D.length + ' / ' + IDX.length, '完成的書'], [wc.toLocaleString(), '讀過的字'], [Math.round((o.t.all || 0) / 60), '聽讀分鐘'], [D.filter(function (b) { return rec(b.id).s === 3; }).length, '三星的書']].map(function (x) { return '<p><b>' + x[0] + '</b><small>' + x[1] + '</small></p>'; }).join('') + '</div></section>' +
      (c ? '<button type="button" class="za-pn za-con" data-book="' + c.id + '" data-go="1"><span class="za-mini">' + coverH(c) + '</span><span><small>🎧 繼續收聽</small><b>' + esc(c.zt) + '</b><i class="en">' + esc(c.t) + '</i><span class="za-bar"><i style="width:' + pct(c) + '%"></i></span><small>進度 ' + pct(c) + '%・停在第 ' + ((rec(c.id).i || 0) + 1) + ' 句</small></span></button>' : '<section class="za-pn za-con no"><span><small>🎧 繼續收聽</small><b>選一本書開始吧</b><small>聽到一半離開也沒關係，下次會從停下來的那一句接著聽。</small></span></section>') + '</div>' +
      '<section class="za-pn za-lib"><nav class="za-f">' + FILT.map(function (f) { return '<button type="button" data-f="' + f[0] + '"' + (V.f === f[0] ? ' class="on"' : '') + '>' + f[1] + '</button>'; }).join('') + '</nav><div class="za-q"><input type="search" id="zaQ" placeholder="搜尋英文或中文書名" value="' + esc(V.q) + '" aria-label="搜尋書名" maxlength="40"><select id="zaLv" aria-label="難度">' + opt('', '全部難度', V.lv) + [1, 2, 3, 4, 5, 6].map(function (l) { return opt(l, LV[l][0] + '（' + LV[l][1] + '）', V.lv); }).join('') + '</select><select id="zaCat" aria-label="主題">' + opt('', '全部主題', V.cat) + cats.map(function (x) { return opt(x, x, V.cat); }).join('') + '</select></div><div class="za-grid" id="zaGrid">' + gridH() + '</div></section>';
  }

  /* ---------- 書本流程 ---------- */
  function openBook(id, go) {
    var m = meta(id); if (!m) return; leave(); V.S = { id: id, m: m, step: 0, b: null }; var S = V.S; paint();
    loadBook(id).then(function (b) { if (V.S !== S) return; S.b = b; var r = rec(id); if (go && !r.s) return goStep(Math.max(1, Math.min(5, r.st || 1))); paint(); }).catch(function (e) { if (V.S === S) { S.err = e.message; paint(); } });
  }
  function maxStep(S) { var r = rec(S.id); return r.s ? 5 : Math.max(0, Math.min(5, r.st || 0)); } // 走到哪一步（完成過的書可以自由選步驟）
  function goStep(k) {
    var S = V.S; if (!S || !S.b) return; leave(); S.step = k; var r = recW(S.id); r.st = Math.max(r.st || 0, Math.min(5, k)); r.at = Date.now(); st().last = S.id; touch(1); if (ZL().setLast) ZL().setLast('ab', '有聲書：' + S.b.titleZh);
    if (k === 2) { P.i = Math.min(S.b.sentences.length - 1, r.i || 0); S.shown = Date.now(); if (heard(S.id) >= S.b.sentences.length && r.i >= S.b.sentences.length - 1) P.i = 0; waitVoices(function () { if (V.S === S && S.step === 2 && !canSay(S.b)) note(noVoiceText()); }); }
    if (k === 3) { S.si = shLeft(S); S.heardS = {}; S.rs = null; } if (k === 4) { S.ci = 0; S.cb = []; S.cp = []; S.cok = 0; } if (k === 5) S.Q = null;
    paint(); var o = document.getElementById('zaOv'); if (o) o.scrollTop = 0;
  }
  function bookHtml(S) {
    if (S.err) return '<div class="za-pn za-msg"><p>⚠️ 這本書讀取失敗：' + esc(S.err) + '</p><button type="button" class="za-b" data-book="' + S.id + '">再試一次</button></div>'; if (!S.b) return '<div class="za-pn za-msg"><p>翻開書本中…</p></div>';
    var mx = maxStep(S), busy = S.step === 5 && S.Q && S.Q.qs || S.step >= 6;
    return '<nav class="za-steps" aria-label="學習步驟">' + STEPS.map(function (x, i) { var can = !busy && i <= mx && i !== S.step && i < 6; return '<button type="button" data-step="' + i + '"' + (i === S.step ? ' class="on" aria-current="step"' : i < S.step || i < mx ? ' class="ok"' : '') + (can ? '' : ' disabled') + '><i>' + x[0] + '</i><span>' + x[1] + '</span></button>'; }).join('') + '</nav>' +
      [preH, vocH, playH, shH, cpH, quizH, fixH, endH][S.step](S);
  }
  function preH(S) {
    var b = S.b, m = S.m, r = rec(S.id), fav = st().fav.indexOf(S.id) >= 0, rw = m.rw;
    return '<section class="za-pn za-pre"><div class="za-pcv">' + coverH(m) + '<button type="button" class="za-fav' + (fav ? ' on' : '') + '" data-fav="' + S.id + '" aria-label="' + (fav ? '取消收藏' : '收藏') + '">' + (fav ? '💜' : '🤍') + '</button></div><div class="za-pi"><h2>' + esc(b.titleZh) + '</h2><p class="en">' + esc(b.titleEn) + '</p><p class="za-d">' + esc(b.description) + '</p>' +
      '<ul class="za-fx"><li><small>難度</small><b>' + LV[m.lv][0] + '</b></li><li><small>字數</small><b>' + m.wc + ' 字</b></li><li><small>預計</small><b>' + m.min + ' 分鐘</b></li><li><small>重點單字</small><b>' + m.vn + ' 個</b></li></ul>' +
      (b.chapters.length > 1 ? '<p class="za-chs">📑 ' + b.chapters.map(function (c, i) { return (i + 1) + '. ' + esc(c.zh); }).join('　') + '</p>' : '') +
      '<ul class="za-goal"><li class="' + (r.s >= 1 ? 'on' : '') + '">★ 測驗 80 分以上</li><li class="' + (r.s >= 2 ? 'on' : '') + '">★★ 測驗 90 分以上</li><li class="' + (r.s >= 3 ? 'on' : '') + '">★★★ 90 分以上，並完成指定跟讀和故事理解</li></ul>' +
      '<p class="za-rw">' + (r.paid ? '✅ 首次完成獎勵已領' : '首次完成：金幣 ' + rw.coin + '・EXP ' + rw.exp) + '<br>' + (r.p3 ? '✅ 首次三星獎勵已領' : '首次三星：星願券 ' + rw.ticket) + '</p>' +
      '<div class="za-act"><button type="button" class="za-b big" data-step="' + (r.s || !r.st ? 1 : Math.max(1, Math.min(5, r.st))) + '">' + (r.s ? '再學一次' : r.st ? '繼續學習' : '開始學習') + '</button>' + (r.s ? '<button type="button" class="za-b" data-step="2">🎧 只想聽故事</button>' : '') + '</div></div></section>';
  }
  function hasVoc(w) { return !!(window.ZRead && ZRead.vocHas && ZRead.vocHas(w)); }
  function addB(w, z) { var h = hasVoc(w); return '<button type="button" class="za-add' + (h ? ' on' : '') + '" data-add="' + esc(w) + '" data-zh="' + esc(z) + '"' + (h ? ' disabled' : '') + '>' + (h ? '✓ 已在單字卡' : '＋ 單字卡') + '</button>'; }
  function vocH(S) {
    return '<section class="za-pn"><h3>先認識 ' + S.b.vocabulary.length + ' 個重點單字<small>按喇叭聽發音；不熟的可以加入單字卡（在「我的書房 → 生字本」複習）</small></h3><div class="za-vg">' + S.b.vocabulary.map(function (v) { return '<div class="za-v"><button type="button" data-say="' + esc(v.en) + '" aria-label="播放 ' + esc(v.en) + '">🔊</button><p><b>' + esc(v.en) + '</b><span>' + esc(v.zh) + '</span></p>' + addB(v.en, v.zh) + '<small class="en">' + esc(S.b.sentences[v.s].en) + '</small></div>'; }).join('') + '</div><div class="za-act"><button type="button" class="za-b big" data-step="2">開始聽故事 ›</button></div></section>';
  }
  function sceneHtml(b, c) { var x = b.chapters[c] || {}; return (x.img ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : coverH(V.S.m)) + (b.chapters.length > 1 ? '<p><small>第 ' + (c + 1) + ' 章</small>' + esc(x.zh || '') + '</p>' : ''); }
  function wordsH(en) { return esc(en).replace(/[A-Za-z]+(?:(?:&#39;|-)[A-Za-z]+)*/g, function (w, k, all) { return /&[a-z#0-9]*$/.test(all.slice(0, k)) ? w : '<u data-w="' + w.replace(/&#39;/g, '’') + '">' + w + '</u>'; }); }
  function playH(S) {
    var b = S.b, s = set(), ch = {}; b.chapters.forEach(function (c) { if (b.chapters.length > 1) ch[c.from] = c; });
    return '<section class="za-pn za-pl t-' + s.txt + (s.img ? '' : ' noimg') + '"><div class="za-sc" id="zaScene" data-c="' + chapOf(b, P.i) + '">' + sceneHtml(b, chapOf(b, P.i)) + '</div><div class="za-tx" id="zaTxt">' +
      b.sentences.map(function (x, i) { return (ch[i] ? '<h4><span class="en">' + esc(ch[i].en) + '</span>' + esc(ch[i].zh) + '</h4>' : '') + '<div class="za-s" data-i="' + i + '"><button type="button" data-one="' + i + '" aria-label="從第 ' + (i + 1) + ' 句開始播放">' + (i + 1) + '</button><p class="en">' + wordsH(x.en) + '</p><p class="zh">' + esc(x.zh) + '</p></div>'; }).join('') + '<p class="za-hid">🙈 文字已隱藏，專心用耳朵聽。<br>想看文字時，在下面選「中英對照」或「純英文」。</p></div>' +
      '<div class="za-ct"><div class="za-pg"><span id="zaPos"></span><input type="range" id="zaRg" min="0" max="' + (b.sentences.length - 1) + '" value="' + P.i + '" aria-label="故事進度"><span id="zaHp"></span></div><div class="za-bt"><button type="button" data-z="prev" aria-label="上一句">⏮<span>上一句</span></button><button type="button" id="zaPlay" class="main" data-z="play">▶<span>播放</span></button><button type="button" data-z="stop" aria-label="停止">⏹<span>停止</span></button><button type="button" data-z="next" aria-label="下一句">⏭<span>下一句</span></button><button type="button" class="gear" data-z="gear" aria-label="播放設定">⚙️<span>設定</span></button></div>' +
      '<div class="za-op"><button type="button" data-tog="rep" class="tg' + (s.rep ? ' on' : '') + '" aria-pressed="' + s.rep + '">🔂 單句重複</button><button type="button" data-tog="auto" class="tg' + (s.auto ? ' on' : '') + '" aria-pressed="' + s.auto + '">⏩ 自動下一句</button><label>速度<select id="zaRate">' + RATES.map(function (r) { return '<option value="' + r + '"' + (r === s.rate ? ' selected' : '') + '>' + r + ' 倍</option>'; }).join('') + '</select></label><label>發音<select id="zaAcc"><option value="us"' + (s.acc === 'us' ? ' selected' : '') + '>美式</option><option value="gb"' + (s.acc === 'gb' ? ' selected' : '') + '>英式</option></select></label><label>文字<select id="zaTm">' + TXT.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === s.txt ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></label><label class="v">音量<input type="range" id="zaVol" min="0" max="1" step="0.1" value="' + s.vol + '"></label><button type="button" data-tog="img" class="tg' + (s.img ? ' on' : '') + '" aria-pressed="' + s.img + '">🖼️ 插圖</button></div><div class="za-nx"><button type="button" class="za-b" id="zaNext2" data-step="3" disabled></button></div></div></section>';
  }

  /* 逐句跟讀 */
  function shLeft(S) { var r = rec(S.id).sh || [], L = S.b.shadow, i = 0; while (i < L.length && (r[i] || 0) >= AB_REPS) i++; return i; }
  function shH(S) {
    var L = S.b.shadow, i = S.si, r = rec(S.id).sh || [];
    if (i >= L.length) return '<section class="za-pn za-one"><h3>指定跟讀完成！</h3><p class="za-big">🎤 ' + L.length + ' 句都唸了 ' + AB_REPS + ' 次</p><div class="za-act"><button type="button" class="za-b" data-z="shagain">再練一輪</button><button type="button" class="za-b big" data-step="4">下一步：故事理解 ›</button></div></section>';
    var x = S.b.sentences[L[i]], n = r[i] || 0, hd = S.heardS[i], R = S.rs;
    return '<section class="za-pn za-one"><h3>逐句跟讀　第 ' + (i + 1) + ' / ' + L.length + ' 句<small>先聽，再大聲唸出來，每句 ' + AB_REPS + ' 次</small></h3><p class="za-big en">' + (R && R.hit ? hitH(x.en, R.hit) : esc(x.en)) + '</p><p class="za-zh">' + esc(x.zh) + '</p><p class="za-dots" aria-label="已唸 ' + n + ' 次">' + [0, 1, 2].slice(0, AB_REPS).map(function (k) { return '<i' + (k < n ? ' class="on"' : '') + '></i>'; }).join('') + '<span>' + n + ' / ' + AB_REPS + ' 次</span></p>' +
      '<p class="za-fb" id="zaFb">' + (R ? esc(R.m) : hd ? '換你唸唸看！' : '先按「聽這一句」。') + '</p><div class="za-act"><button type="button" class="za-b" data-z="shplay">🔊 聽這一句</button><button type="button" class="za-b" data-z="shslow">🐢 慢慢聽</button>' + (srOK() ? '<button type="button" class="za-b big" id="zaMic" data-z="shmic">🎤 開始唸</button>' : '') + '<button type="button" class="za-b' + (srOK() ? '' : ' big') + '" data-z="shok">✓ 我唸完了</button></div>' +
      '<p class="za-tip">' + (srOK() ? '語音辨識只是幫忙確認有沒有唸到，不是發音評分。使用時，瀏覽器可能把聲音交給它的語音服務辨識；我們不會錄音，也不會保存你的聲音。' : '這個瀏覽器不能用語音辨識，唸完按「我唸完了」就可以。我們不會錄音。') + '</p><div class="za-act sm"><button type="button" class="za-lk" data-step="4">先跳過跟讀（這次最多 2 顆星）</button></div></section>';
  }
  function hitH(en, hit) { var k = 0; return en.split(/\s+/).map(function (w) { if (!/[a-z0-9]/i.test(w)) return esc(w); return '<span class="' + (hit[k++] ? 'hit' : 'mis') + '">' + esc(w) + '</span>'; }).join(' '); }
  function shPlay(rate) { var S = V.S, i = S.si, k = S.b.shadow[i]; waitVoices(function () { if (V.S !== S || S.step !== 3) return; sound(S.b.sentences[k].en, srcOf(S.b, k), function (ok, sec) { if (V.S !== S || S.step !== 3) return; if (ok) { S.heardS[i] = Date.now(); setHeard(S.id, k, S.b.sentences.length); credit(S.b, k, sec); var f = $('#zaFb'); if (f && S.si === i) f.textContent = '換你唸唸看！'; } }, rate); }); }
  function shAdd(m, R) { // 算一次。每次至少要隔「唸完這句需要的時間」，不能連點
    var S = V.S, i = S.si, en = S.b.sentences[S.b.shadow[i]].en, need = Math.max(1200, nw(en) * 280), now = Date.now();
    if (!S.heardS[i] && canSay(S.b)) { var f = $('#zaFb'); if (f) f.textContent = '先聽一次正確的發音，再唸。'; return; }
    if (now - Math.max(S.lastSh || 0, S.heardS[i] || 0) < need) { var g = $('#zaFb'); if (g) g.textContent = '太快了，把整句大聲唸完再按。'; return; }
    S.lastSh = now; hush(); var r = recW(S.id); r.sh = S.b.shadow.map(function (x, k) { return (r.sh || [])[k] || 0; }); r.sh[i] = Math.min(AB_REPS, r.sh[i] + 1); if (ZL().time) ZL().time(Math.min(8, nw(en) * .6));
    S.rs = { m: m, hit: R && R.hit };
    if (r.sh[i] >= AB_REPS) { try { if (window.DailyTasks) DailyTasks.record('pron', 1); } catch (e) { } S.si++; S.rs = null; while (S.si < S.b.shadow.length && r.sh[S.si] >= AB_REPS) S.si++; if (S.si >= S.b.shadow.length) r.shd = 1; touch(1); } else touch();
    paint();
  }
  function shMic() {
    var S = V.S, i = S.si, en = S.b.sentences[S.b.shadow[i]].en, mb = $('#zaMic'); if (SR) return srStop(); if (!S.heardS[i] && canSay(S.b)) { $('#zaFb').textContent = '先聽一次正確的發音，再唸。'; return; }
    if (mb) { mb.textContent = '🎙️ 聽你唸…（再按停止）'; mb.classList.add('rec'); }
    srGo(en, function (R, err) {
      if (V.S !== S || S.step !== 3 || S.si !== i) return;
      if (!R) { S.rs = err ? { m: err } : null; return paint(); }
      if (R.score >= 50) { S.lastSh = 0; S.heardS[i] = S.heardS[i] ? 1 : 0; return shAdd(R.score >= 85 ? '唸得很清楚！' : '聽到了，再把灰色的字唸清楚一點', R); }
      S.rs = { m: '大部分的字沒有聽清楚，再唸一次；如果你確定唸完了，也可以按「我唸完了」。', hit: R.hit }; paint();
    });
  }

  /* 故事理解（5W1H） */
  function cpH(S) {
    var W = S.b.questions.w, i = S.ci;
    if (i >= W.length) return '<section class="za-pn za-one"><h3>故事理解完成！</h3><p class="za-big">🔍 第一次就答對 ' + S.cok + ' / ' + W.length + ' 題</p><div class="za-act"><button type="button" class="za-b big" data-step="5">下一步：閱讀測驗 ›</button></div></section>';
    var q = W[i], bad = S.cb;
    return '<section class="za-pn za-one"><h3><span class="za-w5">' + q.k.toUpperCase() + '</span>第 ' + (i + 1) + ' / ' + W.length + ' 題<small>不記得就看下面的線索句</small></h3><p class="za-big en">' + esc(q.q) + '</p><p class="za-zh">' + esc(q.z) + '</p><div class="za-o">' + q.o.map(function (x, k) { return '<button type="button" class="en' + (bad.indexOf(k) >= 0 ? ' wrong' : '') + '" data-cp="' + k + '"' + (bad.indexOf(k) >= 0 ? ' disabled' : '') + '>' + esc(x) + '</button>'; }).join('') + '</div>' + (bad.length ? evH(S.b, q.e) : '') + '<p class="za-fb" id="zaFb">' + (bad.length ? '再想一想，答案藏在線索句裡。' : '') + '</p></section>';
  }
  function evH(b, e) { return '<div class="za-ev"><button type="button" data-say="' + esc(b.sentences[e].en) + '" aria-label="播放線索句">🔊</button><p><b class="en">' + esc(b.sentences[e].en) + '</b><span>' + esc(b.sentences[e].zh) + '</span></p></div>'; }
  function cpAns(k) {
    var S = V.S, q = S.b.questions.w[S.ci]; if (S.lock || !q) return; if (k !== q.a) { S.cb.push(k); if (ZL().ans) ZL().ans(false, false); return paint(); }
    S.lock = 1; if (!S.cb.length) S.cok++; if (ZL().ans) ZL().ans(!S.cb.length, false); S.cp[S.ci] = k; var b = $('[data-cp="' + k + '"]'), f = $('#zaFb'); if (b) b.classList.add('right'); if (f) f.textContent = '✨ 答對了！';
    setTimeout(function () { S.lock = 0; if (V.S !== S || S.step !== 4) return; S.ci++; S.cb = []; if (S.ci >= S.b.questions.w.length) { var r = recW(S.id); r.cp = S.cp.slice(); r.cpd = 1; touch(1); } paint(); }, 850);
  }

  /* ---------- 測驗 ---------- */
  function api(a, d) { return A().cloud.api(a, d); }
  function quizStart() {
    var S = V.S, Q = S.Q = { load: 1 }; paint();
    waitVoices(function () {
      if (V.S !== S || S.Q !== Q) return; var nv = canSay(null) ? 0 : 1; // 測驗要唸單字，只有故事音檔不夠
      var go = function (seed, mode, sid, why) { if (V.S !== S || S.Q !== Q) return; S.Q = { qs: abPlan(S.b, seed, nv), i: 0, ans: [], res: [], t0: Date.now(), mode: mode, sid: sid, why: why || '', tp: [], nv: nv }; paint(); autoSay(); }, rnd = Math.floor(Math.random() * 4294967296);
      if (!cloudOn()) return go(rnd, 'local');
      api('abStart', { id: S.id, v: S.m.v, nv: nv }).then(function (j) {
        if (j && j.success) return go(j.seed, 'cloud', j.sid);
        if (/未知的動作/.test((j && j.message) || '')) return go(rnd, 'try', '', '雲端還沒有安裝有聲書功能，這次只能練習，不會發獎勵。');
        throw new Error((j && j.message) || '雲端沒有回應');
      }).catch(function (e) { if (V.S !== S || S.Q !== Q) return; if (/未知的動作/.test(e.message)) return go(rnd, 'try', '', '雲端還沒有安裝有聲書功能，這次只能練習，不會發獎勵。'); S.Q = { err: /fetch|network/i.test(e.message) ? '連不上雲端，請確認網路後再試一次' : e.message }; paint(); });
    });
  }
  function autoSay() { var q = curQ(); if (q && q.say && V.S.step === 5) sound(q.say, ''); }
  function curQ() { var S = V.S; if (!S) return null; if (S.step === 5) return S.Q && S.Q.qs ? S.Q.qs[S.Q.i] : null; if (S.step === 6) return S.fx[S.fi] ? S.fx[S.fi].q : null; return null; }
  function qBody(q, T) { // T：{ bad, tp }
    var o = '';
    if (q.t === 'ez' || q.t === 'ze' || q.t === 'q' || q.t === 'w') o = '<p class="za-big' + (q.t === 'ze' ? '' : ' en') + '">' + esc(q.q) + '</p>' + (q.t === 'w' ? '<p class="za-zh">' + esc(q.z) + '</p>' : '');
    if (q.t === 'lw') o = '<p class="za-big"><button type="button" class="za-spk" data-z="qsay" aria-label="再聽一次">🔊</button></p><p class="za-zh">聽聲音，選出你聽到的單字</p>';
    if (q.t === 'lf') o = '<p class="za-big en"><button type="button" class="za-spk sm" data-z="qsay" aria-label="再聽一次">🔊</button>' + esc(q.q) + '</p>'; if (q.t === 'rf') o = '<p class="za-big en">' + esc(q.q) + '</p><p class="za-zh">' + esc(q.z) + '</p>';
    if (q.o) return o + '<div class="za-o' + (q.t === 'q' || q.t === 'w' ? '' : ' two') + '">' + q.o.map(function (x, k) { return '<button type="button" class="' + (q.t === 'ez' ? '' : 'en') + (T.bad.indexOf(k) >= 0 ? ' wrong' : '') + '" data-qa="' + k + '"' + (T.bad.indexOf(k) >= 0 ? ' disabled' : '') + '>' + esc(x) + '</button>'; }).join('') + '</div>';
    if (q.t === 'tf') return '<p class="za-big en">' + esc(q.q) + '</p><div class="za-o two">' + ['⭕ 正確', '❌ 錯誤'].map(function (x, k) { return '<button type="button" data-qa="' + k + '"' + (T.bad.indexOf(k) >= 0 ? ' class="wrong" disabled' : '') + '>' + x + '</button>'; }).join('') + '</div>';
    if (q.t === 'sa') return '<p class="za-big en">' + esc(q.q) + '</p><p class="za-zh">用英文簡單回答，寫幾個字就可以</p><div class="za-sa"><input type="text" id="zaSa" class="en" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="英文回答"><button type="button" class="za-b" data-z="saok">送出</button></div>';
    var L = q.t === 'sq'; return '<p class="za-zh">' + esc(q.q) + '</p><div class="za-put' + (L ? ' col' : '') + '" aria-label="你的答案">' + (T.tp.length ? T.tp.map(function (x, k) { return '<button type="button" class="en" data-un="' + k + '">' + (L ? '<i>' + (k + 1) + '</i>' : '') + esc(q.tk[x]) + '</button>'; }).join('') : '<small>照順序點下面的' + (L ? '句子' : '單字') + '，點錯可以再點一次拿回來</small>') + '</div><div class="za-tl' + (L ? ' col' : '') + '">' + q.tiles.map(function (x) { return T.tp.indexOf(x) >= 0 ? '' : '<button type="button" class="en" data-tl="' + x + '">' + esc(q.tk[x]) + '</button>'; }).join('') + '</div>' + (T.tp.length === q.tk.length ? '<div class="za-act"><button type="button" class="za-b big" data-z="ordok">確定</button></div>' : '');
  }
  function quizH(S) {
    var Q = S.Q, n = [0, 8, 10, 10, 12, 12, 14][S.b.difficulty], r = rec(S.id);
    if (!Q) return '<section class="za-pn za-one"><h3>閱讀測驗<small>' + n + ' 題・80 分及格・沒有時間限制</small></h3><ul class="za-ck"><li class="on">題目每次都會重新抽</li><li class="' + (shOk(S) ? 'on' : '') + '">' + (shOk(S) ? '指定跟讀完成' : '指定跟讀還沒完成（這次最多 2 顆星）') + '</li><li class="' + (r.cpd ? 'on' : '') + '">' + (r.cpd ? '故事理解完成' : '故事理解還沒完成（這次最多 2 顆星）') + '</li></ul><p class="za-tip">做到一半離開，要重新開始這份測驗；前面聽讀的進度會保留。</p><div class="za-act"><button type="button" class="za-b big" data-z="qstart">開始測驗</button></div></section>';
    if (Q.load) return '<div class="za-pn za-msg"><p>準備題目中…</p></div>'; if (Q.err) return '<div class="za-pn za-msg"><p>⚠️ ' + esc(Q.err) + '</p><button type="button" class="za-b" data-z="qstart">再試一次</button></div>';
    if (Q.i >= Q.qs.length) return '<div class="za-pn za-msg"><p>' + (Q.sendErr ? '⚠️ ' + esc(Q.sendErr) : '批改中…') + '</p>' + (Q.sendErr ? '<div class="za-act"><button type="button" class="za-b big" data-z="qsend">再送一次</button><button type="button" class="za-b" data-z="qstart">重新測驗</button></div>' : '') + '</div>';
    var q = Q.qs[Q.i];
    return '<section class="za-pn za-one za-qz"><h3><span class="za-w5">' + QN[q.t] + '</span>第 ' + (Q.i + 1) + ' / ' + Q.qs.length + ' 題</h3><span class="za-bar"><i style="width:' + Math.round(Q.i / Q.qs.length * 100) + '%"></i></span>' + (Q.why ? '<p class="za-warn">' + esc(Q.why) + '</p>' : '') + qBody(q, { bad: [], tp: Q.tp }) + '<p class="za-fb" id="zaFb" role="status"></p></section>';
  }
  function shOk(S) { var r = rec(S.id).sh || []; return !!rec(S.id).shd || S.b.shadow.every(function (x, i) { return (r[i] || 0) >= AB_REPS; }); }
  function ansText(q) { return q.t === 'tf' ? (q.a ? '錯誤' : '正確') : q.o ? q.o[q.a] : q.t === 'sa' ? q.ref : q.tk.join(q.t === 'sq' ? ' → ' : ' '); }
  function answer(a, el) {
    var S = V.S, q = curQ(); if (!q || S.lock) return; var ok = abGrade(q, a), f = $('#zaFb');
    if (S.step === 6) return fixAns(ok, a, el, q);
    var Q = S.Q; S.lock = 1; hush(); Q.ans[Q.i] = a; Q.res[Q.i] = ok; if (ZL().ans) ZL().ans(ok, false);
    if (el) el.classList.add(ok ? 'right' : 'wrong'); $$('.za-qz button,.za-qz input').forEach(function (b) { b.disabled = true; }); if (!ok && q.o) { var rb = $('[data-qa="' + q.a + '"]'); if (rb) rb.classList.add('right'); }
    if (f) { f.className = 'za-fb ' + (ok ? 'ok' : 'no'); f.innerHTML = ok ? '✨ 答對了！' + (q.t === 'sa' ? '參考答案：<b class="en">' + esc(q.ref) + '</b>' : '') : '正確答案：<b' + (q.t === 'ez' || q.t === 'tf' ? '' : ' class="en"') + '>' + esc(ansText(q)) + '</b>'; }
    setTimeout(function () { S.lock = 0; if (V.S !== S || S.Q !== Q) return; Q.i++; Q.tp = []; paint(); if (Q.i >= Q.qs.length) quizSend(); else autoSay(); }, ok ? (q.t === 'sa' ? 1600 : 850) : 2200);
  }
  function quizSend() { // 整份做完才交一次卷
    var S = V.S, Q = S.Q, n = Q.qs.length, sec = Math.round((Date.now() - Q.t0) / 1000); Q.sendErr = ''; paint();
    if (Q.mode !== 'cloud') return quizDone(local(S, Q, sec));
    var wait = Math.max(0, n * 4200 + 1500 - (Date.now() - Q.t0)); // 雲端規定每題至少 4 秒：太快就等一下再交
    setTimeout(function () {
      if (V.S !== S || S.Q !== Q) return; var r = rec(S.id);
      ZL().tx('abSubmit', { id: S.id, sid: Q.sid, ans: Q.ans, sh: S.b.shadow.map(function (x, i) { return r.shd ? AB_REPS : (r.sh || [])[i] || 0; }), cp: r.cp || [], sec: sec }).then(function (j) { if (V.S === S && S.Q === Q) quizDone(j); else apply(S, j, Q, true); }).catch(function (e) { if (V.S !== S || S.Q !== Q) return; Q.sendErr = e.message; paint(); });
    }, wait);
  }
  function local(S, Q) { // 沒有連雲端（本機模式）或雲端還沒安裝：在這台裝置批改
    var n = Q.qs.length, ok = Q.res.filter(Boolean).length, sc = Math.round(ok / n * 100), pass = sc >= AB_PASS, r = rec(S.id), W = S.b.questions.w, cpk = W.every(function (w, i) { return (r.cp || [])[i] === w.a; });
    var star = !pass ? 0 : sc >= AB_THREE && shOk(S) && cpk ? 3 : sc >= AB_THREE ? 2 : 1, pay = Q.mode === 'local', first = pay && pass && !r.paid, three = pay && star === 3 && !r.p3, rw = S.b.rewards, boost = function (x, k) { return window.ZT && ZT.boost ? ZT.boost(x, k) : x; };
    var o = { sc: sc, ok: ok, n: n, star: star, pass: pass, first: first, three: three, coin: first ? boost(rw.coin, ['readCoin', 'lcoin']) : 0, xp: first ? rw.exp : 0, ticket: three ? rw.ticket : 0, off: !pay, loc: 1 };
    if (o.coin) A().wallet.add('starCoin', o.coin, '有聲書圖書館'); if (o.ticket) A().wallet.add('wishTicket', o.ticket, '有聲書圖書館'); return o;
  }
  function apply(S, j, Q, quiet) { // 記下成績、錯題、每日任務、EXP
    var r = recW(S.id), b = S.b, id = S.id; if (j.pass || j.star) r.s = Math.max(r.s || 0, j.star); r.best = Math.max(r.best || 0, j.sc); r.n = (r.n || 0) + 1; if (j.first) r.paid = 1; if (j.three) r.p3 = 1; r.at = Date.now(); touch(1);
    var bad = Q.qs.filter(function (q, i) { return !Q.res[i]; }); if (window.ZRead && ZRead.wrongAdd) bad.forEach(function (q) { ZRead.wrongAdd(mini(b, q), toRd(b, q)); });
    if (j.pass) { try { if (window.DailyTasks) DailyTasks.record('grammar', 1, 'read'); } catch (e) { } if (window.ZRead && ZRead.extDone) ZRead.extDone({ id: id, title: '🎧 ' + b.titleZh, sc: j.sc, s: j.star, ok: j.ok, n: j.n, sec: Math.max(30, Math.round((Date.now() - Q.t0) / 1000)), w: [], at: Date.now() }, !j.loc); }
    if (j.xp && !j.dup) { var xp = window.ZT && ZT.boost ? ZT.boost(j.xp, ['gramXp', 'lexp', 'pexp']) : j.xp; j.xpG = xp; try { if (window.PlayerLevel && PlayerLevel.add) PlayerLevel.add(xp); } catch (e) { } }
    if (quiet) toast('🎧 《' + b.titleZh + '》測驗 ' + j.sc + ' 分' + (j.coin ? '，獲得金幣 ' + j.coin : ''));
  }
  function quizDone(j) { var S = V.S, Q = S.Q; apply(S, j, Q); S.R = j; S.fx = Q.qs.filter(function (q, i) { return !Q.res[i]; }).map(function (q) { return { q: q, bad: [], tp: [] }; }); S.fi = 0; S.lock = 0; S.step = S.fx.length ? 6 : 7; paint(); }
  /* 測驗的題目 → 閱讀探索錯題本的格式（在「我的書房」也能複習） */
  function toRd(b, q) {
    var o = { id: q.id, ev: 0 };
    if (q.o) { o.o = q.o.slice(); o.a = q.a; o.t = q.t === 'lf' || q.t === 'rf' ? 'fill' : 'mc'; o.q = q.t === 'ez' ? '「' + q.q + '」是什麼意思？' : q.t === 'ze' || q.t === 'lw' ? '「' + q.q + '」的英文是哪一個？' : q.q; if (o.t === 'fill') o.full = q.full; }
    else if (q.t === 'tf') { o.t = 'tf'; o.q = q.q; o.a = q.a; o.orig = b.sentences[q.e].en; }
    else if (q.t === 'sq') { o.t = 'seq'; o.q = '故事排序：' + q.tk[0]; o.tk = q.tk; o.tiles = q.tiles; }
    else { var en = q.t === 'sa' ? q.ref : q.tk.join(' '); o.t = 'order'; o.zh = q.t === 'sa' ? q.q + '（排出答案）' : q.q; o.en = en; o.tk = en.split(' '); o.tiles = abMixNo(o.tk.length, Math.random); }
    return o;
  }
  function mini(b, q) { var ix = q.t === 'sq' ? q.tk.map(function (t) { return b.sentences.map(function (s) { return s.en; }).indexOf(t); }) : [q.e].concat(q.e + 1 < b.sentences.length ? [q.e + 1] : []); return { id: b.bookId, zt: b.titleZh, t: b.titleEn, c: b.cover || '', lv: b.difficulty, v: [], tr: ix.map(function (i) { return [b.sentences[i].zh, b.sentences[i].en]; }), ab: 1 }; }

  /* 錯題訂正 */
  function fixH(S) {
    var x = S.fx[S.fi], q = x.q; return '<section class="za-pn za-one za-qz"><h3><span class="za-w5">' + QN[q.t] + '</span>錯題訂正　' + (S.fi + 1) + ' / ' + S.fx.length + '<small>答案藏在線索句裡，答對才會進下一題</small></h3>' + (q.t === 'sq' ? '<div class="za-ev"><p><b class="en">' + esc(q.tk[0]) + '</b><span>這是最先發生的事</span></p></div>' : q.t === 'od' ? '<div class="za-ev"><button type="button" data-say="' + esc(q.tk.join(' ')) + '" aria-label="播放正確句子">🔊</button><p><span>按喇叭聽正確的句子</span></p></div>' : evH(S.b, q.e)) + qBody(q, x) + '<p class="za-fb no" id="zaFb" role="status">' + esc(x.m || '') + '</p></section>';
  }
  function fixAns(ok, a, el, q) {
    var S = V.S, x = S.fx[S.fi]; if (!ok) { x.n = (x.n || 0) + 1; if (q.o || q.t === 'tf') x.bad.push(a); x.tp = []; x.m = x.n >= 2 || q.t === 'tf' ? '正確答案：' + ansText(q) : '還不對，再看一次線索。'; return paint(); }
    S.lock = 1; if (ZL().ans) ZL().ans(!x.n, false); if (el) el.classList.add('right'); var f = $('#zaFb'); if (f) { f.className = 'za-fb ok'; f.textContent = '✨ 訂正成功！'; } if (window.ZRead && ZRead.wrongFixed) ZRead.wrongFixed(S.id + ':' + q.id);
    setTimeout(function () { S.lock = 0; if (V.S !== S) return; S.fi++; if (S.fi >= S.fx.length) S.step = 7; paint(); }, 900);
  }

  /* 學習結算 */
  function endH(S) {
    var R = S.R, r = rec(S.id), nx = IDX.filter(function (b) { return !rec(b.id).s && b.id !== S.id && b.lv >= S.m.lv; })[0], need = [];
    if (R.star < 3) { if (R.sc < AB_THREE) need.push('測驗 90 分以上'); if (!shOk(S)) need.push('完成指定跟讀'); if (!r.cpd) need.push('完成故事理解'); }
    var rw = [R.coin ? '金幣 +' + R.coin : '', R.xp ? 'EXP +' + (R.xpG || R.xp) : '', R.ticket ? '星願券 ×' + R.ticket + (R.loc ? '' : '（已寄到星語信箱）') : ''].filter(String);
    return '<section class="za-pn za-one za-end"><h3>' + (R.pass ? '完成《' + esc(S.b.titleZh) + '》！' : '差一點點！') + '</h3><div class="za-sts">' + starH(R.star) + '</div><p class="za-sc2"><b>' + R.sc + '</b> 分<small>答對 ' + R.ok + ' / ' + R.n + ' 題</small></p>' +
      '<p class="za-rw2">' + (R.off ? '⚠️ 雲端還沒有安裝有聲書功能，這次不發獎勵。' : rw.length ? '🎁 ' + rw.join('　') : R.pass ? '這本書的' + (r.p3 ? '獎勵都' : '首次完成獎勵') + '已經領過了' : '80 分以上才算完成，再聽一次故事就會更熟！') + '</p>' + (need.length ? '<p class="za-tip">想拿到三顆星：' + need.join('、') + '</p>' : '') + (S.fx.length ? '<p class="za-tip">' + S.fx.length + ' 題錯題已放進「閱讀探索 → 我的書房 → 錯題」，之後可以再複習。</p>' : '') +
      '<div class="za-act">' + (R.star < 3 ? '<button type="button" class="za-b" data-step="' + (need.indexOf('完成指定跟讀') >= 0 ? 3 : !r.cpd ? 4 : 5) + '">' + (need.length && need[0] !== '測驗 90 分以上' ? '補完再挑戰' : '再測一次') + '</button>' : '') + '<button type="button" class="za-b" data-step="2">🎧 再聽一次</button>' + (nx && R.pass ? '<button type="button" class="za-b big" data-book="' + nx.id + '">下一本：' + esc(nx.zt) + ' ›</button>' : '<button type="button" class="za-b big" data-z="home">回圖書館</button>') + '</div></section>';
  }

  /* ---------- 點單字看翻譯 ---------- */
  var WB = null;
  function bankOf(w) { if (!WB) { WB = {}; (window.WORDBANK || []).forEach(function (x) { var k = String(x.ans || x.en || '').toLowerCase(); if (k && !WB[k]) WB[k] = x; }); } return WB[w]; }
  function look(w) { // 重點單字 → 網站單字題庫（含常見字尾變化）
    var l = w.toLowerCase().replace(/’/g, "'"), v = V.S.b.vocabulary.filter(function (x) { return x.en.toLowerCase() === l; })[0]; if (v) return { w: v.en, z: v.zh };
    var F = [l, l.replace(/'s$/, ''), l.replace(/s$/, ''), l.replace(/es$/, ''), l.replace(/ies$/, 'y'), l.replace(/ed$/, ''), l.replace(/d$/, ''), l.replace(/ied$/, 'y'), l.replace(/ing$/, ''), l.replace(/ing$/, 'e'), l.replace(/(.)\1(ed|ing)$/, '$1'), l.replace(/ly$/, '')];
    for (var i = 0; i < F.length; i++) { var x = F[i].length > (F[i] === l ? 0 : 1) && bankOf(F[i]); if (x) return { w: x.en, z: (x.s || []).map(function (s) { return s[1]; }).join('；'), base: F[i] !== l }; }
    return null;
  }
  function wordPop(el) {
    var w = el.dataset.w, i = +(el.closest('.za-s') || {}).dataset.i, L = look(w), old = $('.za-wp'); if (P.on) pause(); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'za-wp'; d.setAttribute('role', 'dialog'); d.innerHTML = '<button type="button" class="x" data-z="wpx" aria-label="關閉">✕</button><p><b class="en">' + esc(w) + '</b>' + (L && L.base ? '<small>原形 ' + esc(L.w) + '</small>' : '') + '</p><p class="z">' + (L ? esc(L.z) : '這個字還沒有單字翻譯，先看整句的意思：<br>' + esc(V.S.b.sentences[i].zh)) + '</p><div><button type="button" class="za-b" data-say="' + esc(w) + '">🔊 發音</button>' + (L ? addB(L.w, L.z.slice(0, 40)) : '') + '</div>'; $('.za-pl').appendChild(d);
  }

  /* ---------- 事件 ---------- */
  function click(e) {
    var t = e.target.closest('[data-z],[data-book],[data-fav],[data-f],[data-step],[data-say],[data-add],[data-one],[data-tog],[data-w],[data-cp],[data-qa],[data-tl],[data-un],.za-s'); if (!t || t.disabled) return; var D = t.dataset, S = V.S, z = D.z;
    if (D.fav) { var o = st(), k = o.fav.indexOf(D.fav); if (k >= 0) o.fav.splice(k, 1); else o.fav.unshift(D.fav); touch(1); $$('[data-fav="' + D.fav + '"]').forEach(function (b) { b.classList.toggle('on', k < 0); b.textContent = k < 0 ? '💜' : '🤍'; }); if (!S && V.f === 'fav') grid(); return; }
    if (D.book) return openBook(D.book, D.go);
    if (D.f) { V.f = D.f; $$('[data-f]').forEach(function (b) { b.classList.toggle('on', b === t); }); return grid(); }
    if (D.step) { if (S && S.step === 2 && +D.step === 3 && heard(S.id) < Math.ceil(S.b.sentences.length * .8) && !rec(S.id).s) return; return goStep(+D.step); }
    if (D.say) { var S0 = S; return waitVoices(function () { if (V.S === S0 && isOpen()) { var on = P.on; sayText(D.say); if (on) mark(); } }); }
    if (D.add) { if (window.ZRead && ZRead.vocAdd) { var ok = ZRead.vocAdd(D.add, D.zh, S ? S.id : ''); toast(ok ? '已加入單字卡：' + D.add : '這個字已經在單字卡裡'); t.textContent = '✓ 已在單字卡'; t.classList.add('on'); t.disabled = true; } return; }
    if (D.one) { stopPlay(); return waitVoices(function () { if (V.S === S && S.step === 2) playAt(+D.one); }); }
    if (D.w) return wordPop(t);
    if (D.tog) { var v = !set()[D.tog]; setPut(D.tog, v); t.classList.toggle('on', v); t.setAttribute('aria-pressed', v); if (D.tog === 'img') $('.za-pl').classList.toggle('noimg', !v); return; }
    if (D.cp) return cpAns(+D.cp);
    if (D.qa) return answer(+D.qa, t);
    if (D.tl || D.un) { if (S.lock) return; var T = S.step === 6 ? S.fx[S.fi] : S.Q; if (D.tl) T.tp.push(+D.tl); else T.tp.splice(+D.un, 1); return paint(); }
    if (z === 'back') { if (!S) return close(); if (S.step === 5 && S.Q && S.Q.qs && S.Q.i < S.Q.qs.length && S.Q.i > 0 && !confirm('測驗還沒做完，離開就要重新開始這份測驗。要離開嗎？')) return; leave(); if (S.step > 0 && S.step < 6 && S.b) { S.step = 0; S.Q = null; return paint(); } V.S = null; return paint(); }
    if (z === 'home') { leave(); V.S = null; return paint(); }
    if (z === 'retry') { V.err = ''; return open({ from: V.from }); }
    if (z === 'gear') return void $('.za-ct').classList.toggle('open');
    if (z === 'play') return toggle(); if (z === 'next') return step1(1); if (z === 'prev') return step1(-1); if (z === 'stop') { stopPlay(); P.i = 0; S.shown = Date.now(); recW(S.id).i = 0; touch(1); return mark(); }
    if (z === 'shplay') return shPlay(); if (z === 'shslow') return shPlay(.6); if (z === 'shmic') return shMic(); if (z === 'shok') { srStop(); return shAdd('很好，再唸一次！'); } if (z === 'shagain') { recW(S.id).sh = []; S.si = 0; S.heardS = {}; S.rs = null; touch(1); return paint(); }
    if (z === 'qstart') return quizStart(); if (z === 'qsend') return quizSend(); if (z === 'qsay') { var q = curQ(); return q && q.say && !S.lock ? sound(q.say, '') : null; }
    if (z === 'saok') { var i = $('#zaSa'); if (!i || !i.value.trim()) return i && i.focus(); return answer(i.value.trim()); }
    if (z === 'ordok') return answer((S.step === 6 ? S.fx[S.fi] : S.Q).tp.slice());
    if (z === 'wpx') { var p = $('.za-wp'); if (p) p.remove(); return; }
    if (t.classList.contains('za-s') && S && S.step === 2 && !window.getSelection().toString()) { var on2 = P.on; stopPlay(); P.i = +D.i; S.shown = Date.now(); if (on2) playAt(P.i); else mark(); }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.target && e.target.id === 'zaSa' && !e.repeat) { var b = $('[data-z="saok"]'); if (b && !b.disabled) b.click(); } });
  function grid() { var g = $('#zaGrid'); if (g) g.innerHTML = gridH(); }
  function input(e) {
    var t = e.target, id = t.id; if (id === 'zaQ') { V.q = t.value; return grid(); } if (id === 'zaLv') { V.lv = t.value; return grid(); } if (id === 'zaCat') { V.cat = t.value; return grid(); }
    if (id === 'zaRg') { if (e.type === 'input') { $('#zaPos').textContent = '第 ' + (+t.value + 1) + ' / ' + V.S.b.sentences.length + ' 句'; return; } var on = P.on; stopPlay(); P.i = +t.value; V.S.shown = Date.now(); recW(V.S.id).i = P.i; touch(); return on ? playAt(P.i) : mark(); }
    if (e.type !== 'change') return;
    if (id === 'zaRate') setPut('rate', +t.value); else if (id === 'zaAcc') setPut('acc', t.value); else if (id === 'zaVol') setPut('vol', +t.value); else if (id === 'zaTm') { setPut('txt', t.value); var p = $('.za-pl'); p.className = p.className.replace(/t-\w+/, 't-' + t.value); return mark(); } else return;
    if (P.on) playAt(P.i); // 播放中換設定：這一句用新的設定重新唸
  }

  /* 給其他頁面用：我的學習的「繼續收聽」 */
  function cont() { var u = user(); if (!u) return null; var o = st(), b = o.last && o.b[o.last]; if (!b) return { n: 0 }; var hs = (b.h || ''), n = hs.length || 1; return { id: o.last, done: !!b.s, pct: b.s ? 100 : Math.min(99, Math.round(hs.split('1').length - 1 ? (hs.split('1').length - 1) / n * 60 + (b.shd ? 15 : 0) + (b.cpd ? 10 : 0) : 0)) }; }
  window.ZBook = { open: open, close: close, isOpen: isOpen, cont: cont };
})();
