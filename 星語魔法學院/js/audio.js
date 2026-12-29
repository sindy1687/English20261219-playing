/* 星語音訊管理（window.AM）：全站唯一的聲音出口。首頁、咖啡館、星語大陸共用這個檔案。
 *   背景音樂 BGM、音效 SFX、環境音 Ambient、語音 Voice、通知 Notification 五個聲道，全部接在同一個 AudioContext。
 *   每個畫面用哪一首寫在 audio-manifest.json；這裡只負責「現在在哪個畫面 → 播哪一首」。
 *   場景來源：AM.base（所在頁面）、AM.enter / leave（程式指定）、manifest 的 sel（畫面上看得到就算）、AM.battle（戰鬥）；取 priority 最高、最晚打開的。
 *   同一時間只有一首主要音樂（切換時最多兩首短暫交疊）；聲音只在自己的裝置播放，不會傳到任何地方。
 * 音檔缺少或讀取失敗：改播備用曲目；備用也沒有就安靜，不影響遊戲。 */
(function () {
  'use strict';
  var W = window, D = document; if (W.AM) return;
  var src = (D.currentScript && D.currentScript.getAttribute && D.currentScript.getAttribute('src')) || 'js/audio.js', BASE = src.replace(/js\/audio\.js.*$/, ''), VER = '2';
  var FILE = location.protocol === 'file:', IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || /Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1;
  var DEF = { v: 1, master: .8, bgm: .35, sfx: .6, amb: .2, voice: 1, note: .7, on: { bgm: true, sfx: true, amb: true, voice: true, note: true }, mute: false, auto: true, quiet: false, quiz: false, duck: 'low', hide: 'pause' };
  var CH = ['bgm', 'sfx', 'amb', 'voice', 'note'], DBG = false;

  function clamp(n, d) { n = Number(n); return isFinite(n) ? Math.max(0, Math.min(1, n)) : d; }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function parse(s) { try { return JSON.parse(s || 'null'); } catch (e) { return null; } }
  function user() { try { if (W.ASTRA && W.ASTRA.user) return W.ASTRA.user() || ''; } catch (e) { } var s = parse(get('zodiac_session')); return s && s.username || ''; }

  /* ================= 設定：這台裝置 zodiac_audio；登入後另存 zodiac_audio_{帳號}，跟著雲端存檔走 ================= */
  var P = null, raw = '', who = null;
  function clean(o) {
    var p = JSON.parse(JSON.stringify(DEF)); o = o || {};
    ['master'].concat(CH).forEach(function (k) { if (o[k] != null) p[k] = clamp(o[k], DEF[k]); });
    CH.forEach(function (k) { if (o.on && typeof o.on[k] === 'boolean') p.on[k] = o.on[k]; });
    ['mute', 'auto', 'quiet', 'quiz'].forEach(function (k) { if (typeof o[k] === 'boolean') p[k] = o[k]; });
    if (o.duck === 'pause') p.duck = 'pause'; if (o.hide === 'low') p.hide = 'low'; return p;
  }
  function old() { // 第一次使用：把舊版「已經關掉」的選擇帶過來，音量用新的預設值
    var z = parse(get('zodiac_sound')), o = { on: {} }; if (z) { if (z.sfx === false) o.on.sfx = o.on.bgm = false; if (z.vMusic === 0) o.on.bgm = false; if (z.vSfx === 0) o.on.sfx = false; if (z.vVoice === 0) o.on.voice = false; } return o;
  }
  function load() { who = user(); raw = (who && get('zodiac_audio_' + who)) || get('zodiac_audio') || ''; P = clean(parse(raw) || old()); }
  function save() { raw = JSON.stringify(P); put('zodiac_audio', raw); if (who) put('zodiac_audio_' + who, raw); }
  function same() { // 換帳號、雲端存檔還原、別的分頁改了設定：重新套用
    var u = user(), r = (u && get('zodiac_audio_' + u)) || get('zodiac_audio') || ''; if (u === who && r === raw) return; load(); vols(); paint();
  }
  function set(k, v) {
    if (k.slice(0, 3) === 'on.') P.on[k.slice(3)] = !!v; else if (typeof DEF[k] === 'number') P[k] = clamp(v, DEF[k]); else P[k] = v;
    save(); if (k === 'auto' && v) swap(); vols(); paint(); return P[k];
  }
  function reset() { P = clean({}); save(); swap(); vols(); paint(); }

  /* ================= 聲道 ================= */
  var ctx = null, B = {}, unlocked = false, noise = null;
  function AC() { // 只在玩家第一次操作後才建立
    if (!unlocked) return null;
    if (!ctx) {
      var K = W.AudioContext || W.webkitAudioContext; if (!K) return null; try { ctx = new K(); } catch (e) { return null; }
      var g = function (to) { var x = ctx.createGain(); x.gain.value = 0; x.connect(to); return x; };
      B.master = g(ctx.destination); ['bgm', 'theme', 'sfx', 'amb', 'note'].forEach(function (k) { B[k] = g(B.master); });
      var len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate); // 殘響：合成的衰減雜訊
      for (var c = 0; c < 2; c++) { var d = ir.getChannelData(c); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      var rev = ctx.createConvolver(); rev.buffer = ir; var wet = g(B.master); wet.gain.value = .32; rev.connect(wet); B.sfx.connect(rev); B.synth = g(B.bgm); B.synth.gain.value = 1; B.synth.connect(rev); B.rev = rev;
      busSet(true);
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') { var p = ctx.resume(); // iPhone 來電、鎖定螢幕後是 interrupted
      if (p && p.catch) p.catch(function () { }); }
    return ctx;
  }
  function busSet(now) {
    if (!ctx) return; var s = function (k, v) { var g = B[k].gain; if (now) g.value = v; else g.setTargetAtTime(v, ctx.currentTime, .04); };
    s('master', P.mute ? 0 : P.master); s('bgm', P.on.bgm ? P.bgm : 0); s('sfx', P.on.sfx ? P.sfx * (hushed() ? .5 : 1) : 0); s('amb', P.on.amb ? P.amb * (mic || hushed() ? 0 : duckN() ? .4 : 1) : 0); s('note', P.on.note && !mic ? P.note : 0);
    s('theme', P.on.bgm && !mic ? P.bgm * (duckN() ? .1 : 1) * 1.2 : 0);
  }
  function vols() { busSet(); ensure(); ambRun(); kick(); report(); }

  /* ================= 誰需要音樂小聲或停下來 ================= */
  var ducks = {}, holds = {}, mic = 0, hidden = !!D.hidden;
  function duckN() { return Object.keys(ducks).length; }
  function duck(why, on) { if (on) ducks[why] = Date.now(); else delete ducks[why]; busSet(); kick(); }
  function hold(why, on) { if (on) holds[why] = 1; else delete holds[why]; ensure(); kick(); report(); }
  function hushed() { var s = SC(cid); return P.quiet || P.quiz && !!(s && s.quiet); } // 安靜模式：音樂、環境音停，音效減半，語音照常
  function mulT() { // 背景音樂現在該有的比例
    if (P.mute || !P.on.bgm || !P.bgm || !P.master || mic || Object.keys(holds).length || hushed() || hidden && P.hide === 'pause') return 0;
    var s = SC(cid), m = hidden ? .3 : 1; if (duckN()) { var v = Object.keys(ducks).some(function (k) { return k !== 'sting'; }); m *= v ? P.duck === 'pause' ? 0 : s && s.ducking >= 0 ? s.ducking : .1 : .3; } return m;
  }

  /* ================= 配置檔 ================= */
  var M = { tracks: {}, scenes: {}, sfx: {} }, ready = false;
  function SC(id) { return id && M.scenes[id] || null; }
  function use(j) { if (j && j.scenes && j.tracks) M = { tracks: j.tracks, scenes: j.scenes, sfx: j.sfx || {} }; ready = true; doms = Object.keys(M.scenes).filter(function (k) { return M.scenes[k].sel; }); scan(); resolve(true); }
  var MINI = { tracks: { 'home-valentine': { title: '學院的午後', file: 'bgm/atlasaudio-valentines-day-647989.mp3' } }, scenes: { home: { name: '首頁', bgm: 'home-valentine', priority: 1 } } }; // 讀不到配置檔（例如直接開檔案）：首頁照常，其他畫面用合成配樂
  function guess(id) { return SC(id) || (M.scenes[id] = { name: '', bgm: 'syn-' + id, priority: /^battle/.test(id) ? 80 : 10, mood: /^battle/.test(id) ? 'b-star' : 'calm' }); }
  function track(k) { var t = M.tracks[k]; if (t) return t; var m = /^v:([^:]+):(.*)$/.exec(k); return m ? { title: '', synth: { mood: m[1], seed: m[2] } } : /^syn-/.test(k) ? (M.tracks[k] = { title: '星語配樂', synth: { mood: guess(k.slice(4)).mood || 'calm', seed: k } }) : null; }

  /* ================= 場景 ================= */
  var act = {}, seq = 0, cid = '', cvar = '', doms = [], swT = 0;
  function on(key, id, v) { var a = act[key]; if (a && a.id === id && a.v === (v || '')) return; act[key] = { id: id, v: v || '', at: ++seq, pick: Math.random() }; if (id && !SC(id) && ready) guess(id); }
  function off(key) { delete act[key]; }
  function top() { var L = Object.keys(act).map(function (k) { return act[k]; }).filter(function (a) { return SC(a.id); }); L.sort(function (a, b) { return (SC(b.id).priority || 0) - (SC(a.id).priority || 0) || b.at - a.at; }); return L[0] || null; }
  function scan() { // 畫面上打開了哪些功能（配置檔的 sel）；一般彈窗沒有設定，所以不會動到音樂
    doms.forEach(function (id) { var e = null; try { e = D.querySelector(M.scenes[id].sel); } catch (x) { } if (e && e.getClientRects().length) on('dom:' + id, id); else off('dom:' + id); });
  }
  function resolve(now) {
    if (!ready) return; var t = top(), id = t ? t.id : '', v = t ? t.v + '#' + t.pick : ''; if (id === cid && v === cvar) return;
    if (id !== cid) { var s = SC(id), e = s && s.enter; if (e) fx(e); } cid = id; cvar = v; ambRun(); clearTimeout(swT); if (now) swap(); else swT = setTimeout(swap, 150); // 連續切換：只處理最後一個
    busSet(); report();
  }
  function choose() { // 這個場景要播的曲目；讀不到的跳過
    var t = top(), s = t && SC(t.id); if (!s) return ''; var b = s.bgm, L = Array.isArray(b) ? [b[Math.floor(t.pick * b.length)]].concat(b) : [b]; if (t.v) { var k = track(L[0]); if (k && k.synth) L = ['v:' + k.synth.mood + ':' + k.synth.seed + ':' + t.v]; }
    L.push(s.fallbackBgm); for (var i = 0; i < L.length; i++) { var x = L[i] && track(L[i]); if (x && !(x.file && failed[x.file])) return L[i]; } return '';
  }

  /* ================= 背景音樂 ================= */
  var slots = [], pool = [], cur = null, mul = 0, tickT = 0, lastT = 0, failed = {}, pos = {}, status = 'idle', errT = '';
  function swap() {
    clearTimeout(swT); if (!ready) return; var t = top(), s = t && SC(t.id), k = s ? choose() : ''; if (!P.auto && cur && k) k = cur.key; // 關掉自動換曲：一直播同一首
    if (cur && cur.key === k) { cur.vol = vOf(s); cur.tgt = 1; ensure(); kick(); return report(); }
    var fo = Math.max(.2, cur && cur.fo || 1.6); if (cur) { cur.tgt = 0; cur.spd = 1 / fo; } cur = null;
    if (k) {
      cur = slots.filter(function (x) { return x.key === k; })[0]; // 又切回來：把正在淡出的那一首拉回來
      if (!cur) { slots.sort(function (a, b) { return b.lvl - a.lvl; }); while (slots.length > 1) kill(slots.pop()); cur = { key: k, tr: track(k), lvl: 0, vol: 1, run: false }; slots.push(cur); }
      if (cur.run) status = cur.tr.synth ? 'synth' : cur.ok ? 'playing' : 'loading'; cur.vol = vOf(s); cur.tgt = 1; cur.spd = 1 / Math.max(.2, s.fadeIn || 1.8); cur.fo = s.fadeOut; cur.loop = s.loop !== false;
    }
    ensure(); kick(); report();
  }
  function vOf(s) { return s && s.volume >= 0 ? s.volume : 1; }
  function el() { // 播放器最多 3 個，重複使用
    var e = pool.filter(function (x) { return !x._s; })[0]; if (e) return e; if (pool.length >= 3 || typeof Audio !== 'function') return null; e = new Audio(); e.preload = 'auto'; pool.push(e);
    e.addEventListener('playing', function () { if (e._s) { e._s.ok = true; if (e._s === cur) { status = 'playing'; report(); } } }); e.addEventListener('waiting', function () { if (e._s === cur && cur) { status = 'loading'; report(); } });
    e.addEventListener('error', function () { if (e._s && e._u) fail(e._s); }); e.addEventListener('loadedmetadata', function () { var p = pos[e._u]; if (p && e.duration > p + 2) try { e.currentTime = p; } catch (x) { } });
    e._ios = IOS && !FILE; if (e._ios && AC()) try { e._g = ctx.createGain(); e._g.gain.value = 0; ctx.createMediaElementSource(e).connect(e._g); e._g.connect(B.bgm); } catch (x) { e._g = null; } // iPhone / iPad 不能直接調播放器音量
    return e;
  }
  function run(s) {
    if (s.run) return; if (!unlocked) { status = 'blocked'; return; } s.run = true;
    if (s.tr.synth) { if (!AC()) { s.run = false; return; } s.node = ctx.createGain(); s.node.gain.value = 0; s.node.connect(B.synth); s.bar = 0; s.next = ctx.currentTime + .08; var th = theme(s.tr.synth.mood, s.tr.synth.seed); tune(s, th); s.iv = setInterval(function () { tune(s, th); }, 100); if (s === cur) status = 'synth'; return; }
    var e = s.el || el(); if (!e) { s.run = false; return; } s.el = e; e._s = s; e.loop = s.loop !== false; var u = BASE + s.tr.file; if (e._u !== u) { e._u = u; e.src = u; } if (s === cur) status = 'loading'; level(s);
    var p = e.play(); if (p && p.catch) p.catch(function (x) { if (e._s !== s) return; s.run = false; if (x && x.name === 'NotAllowedError') { unlocked = ctx && ctx.state === 'running'; again = true; status = 'blocked'; return report(); } if (x && x.name === 'AbortError') return; fail(s); });
  }
  var again = false;
  function rest(s) { // 暫停（保留位置）
    if (!s.run) return; s.run = false; if (s.iv) { clearInterval(s.iv); s.iv = 0; } if (s.node) { var n = s.node; s.node = null; n.gain.setTargetAtTime(0, ctx.currentTime, .03); setTimeout(function () { n.disconnect(); }, 300); }
    if (s.el) { if (isFinite(s.el.currentTime)) pos[s.el._u] = s.el.currentTime; s.el.pause(); }
  }
  function kill(s) { rest(s); if (s.el) { s.el._s = null; s.el = null; } slots = slots.filter(function (x) { return x !== s; }); if (cur === s) cur = null; }
  function fail(s) { if (s.dead) return; s.dead = true; failed[s.tr.file] = true; errT = '「' + (s.tr.title || s.tr.file) + '」讀取失敗'; if (W.console) console.warn('[星語音訊] ' + errT + '：' + s.tr.file); var c = s === cur; kill(s); if (c) swap(); }
  function ensure() { // 該響的才載入、才播放
    if (!cur) return; if (mulT() > 0) run(cur); else if (hidden) { slots.slice().forEach(function (s) { if (s === cur) rest(s); else kill(s); }); mul = 0; }
  }
  function level(s) { var v = mul * s.lvl * s.lvl * s.vol * (s.tr.gain || 1); if (s.node) s.node.gain.setTargetAtTime(v, ctx.currentTime, .03); else if (s.el) { if (s.el._g) { s.el._g.gain.setTargetAtTime(v, ctx.currentTime, .03); } else s.el.volume = clamp(P.mute ? 0 : v * P.bgm * P.master, 0); } }
  function kick() { if (!tickT) { lastT = performance.now(); tickT = setInterval(tick, 40); } }
  function tick() {
    var n = performance.now(), dt = Math.min(1, (n - lastT) / 1000), t = mulT(), busy = false; lastT = n;
    if (mul !== t) { mul = t < mul ? Math.max(t, mul - dt * 6) : Math.min(t, mul + dt * 2); busy = true; }
    slots.slice().forEach(function (s) { if (s.lvl !== s.tgt) { if (s.tgt && s.el && !s.ok) { busy = true; } else s.lvl = s.tgt < s.lvl ? Math.max(0, s.lvl - dt * s.spd) : Math.min(1, s.lvl + dt * s.spd); busy = true; } level(s); if (!s.tgt && s.lvl <= 0) kill(s); });
    if (!mul && !t && cur) { rest(cur); cur.lvl = 1; } if (!busy) { clearInterval(tickT); tickT = 0; }
  }
  function report() { if (W.dispatchEvent && typeof CustomEvent === 'function') W.dispatchEvent(new CustomEvent('astra-audio')); if (box) now(); }
  function state() {
    var s = SC(cid), st = P.mute || !P.on.bgm || !P.bgm || !P.master ? 'muted' : !unlocked || status === 'blocked' ? 'blocked' : !cur ? 'silent' : !mulT() ? 'paused' : cur.tr.synth ? 'synth' : status, k = s && (Array.isArray(s.bgm) ? s.bgm[0] : s.bgm), fb = !!(cur && s && s.fallbackBgm === cur.key && k !== cur.key && P.auto);
    return { enabled: st !== 'muted', status: fb && /playing|synth/.test(st) ? 'fallback' : st, error: fb ? errT : '', scene: cid, name: s && s.name || '', title: cur ? cur.tr.title || (s && !Array.isArray(s.bgm) && (M.tracks[s.bgm] || {}).title) || '星語配樂' : '', key: cur ? cur.key : '', time: cur && cur.el ? cur.el.currentTime : 0, contextState: ctx ? ctx.state : 'idle' };
  }

  /* ================= 合成配樂：曲風＋種子 → 每個場景固定一首，彼此不同 ================= */
  var MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], PEN = [0, 2, 4, 7, 9], DOR = [0, 2, 3, 5, 7, 9, 10], LYD = [0, 2, 4, 6, 7, 9, 11], MIX = [0, 2, 4, 5, 7, 9, 10], PHR = [0, 1, 4, 5, 7, 8, 10], HAR = [0, 2, 3, 5, 7, 8, 11];
  var MOOD = { // 主音、音階、每拍秒數、鼓（0 沒有～3 最重）、主奏音色、休止比例
    calm: [0, PEN, .56, .68, 0, 'bell', .4], study: [5, LYD, .54, .64, 0, 'soft', .42], playful: [7, MAJ, .34, .42, 1, 'pluck', .26], mystic: [-2, DOR, .58, .70, 0, 'bell', .36], royal: [3, MAJ, .44, .52, 1, 'brass', .32], market: [5, MIX, .38, .46, 1, 'pluck', .24], night: [-3, MIN, .62, .76, 0, 'flute', .4], social: [2, MAJ, .46, .54, 0, 'flute', .3], tense: [-4, PHR, .46, .56, 2, 'soft', .36], race: [0, MIX, .28, .33, 3, 'pluck', .2],
    'b-forest': [5, PEN, .34, .40, 1, 'flute', .28], 'b-water': [2, DOR, .36, .44, 1, 'bell', .28], 'b-ice': [7, LYD, .38, .46, 1, 'bell', .3], 'b-fire': [2, PHR, .30, .36, 2, 'brass', .18], 'b-dark': [-3, MIN, .30, .38, 2, 'soft', .18], 'b-light': [0, MAJ, .32, .40, 1, 'brass', .26], 'b-star': [4, LYD, .33, .41, 1, 'pluck', .24], 'b-elite': [-1, DOR, .27, .32, 2, 'brass', .18], 'b-boss': [-2, HAR, .24, .29, 3, 'brass', .18], 'b-rage': [-5, HAR, .20, .24, 3, 'soft', .1]
  }, themes = {};
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rand(x) { return function () { x = (x + 0x6D2B79F5) | 0; var t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function theme(mood, seed) {
    var key = mood + ':' + seed; if (themes[key]) return themes[key]; var m = MOOD[mood] || MOOD.calm, r = rand(hash(key)), n = m[1].length, pick = function (a) { return a[Math.floor(r() * a.length)]; }, mel = [], deg = Math.floor(r() * 3) + 2, i;
    for (i = 0; i < 16; i++) { if (r() < m[6]) { mel.push(null); continue; } deg = Math.max(0, Math.min(n + 4, deg + pick([-2, -1, -1, 1, 1, 2, 0, 3]))); mel.push(deg); }
    var b = mel.slice(8).concat(mel.slice(0, 8)).map(function (x, j) { return x == null ? (j % 4 ? null : 2) : x + (j % 3 ? 1 : -1); });
    return themes[key] = { tonic: 48 + m[0] + Math.floor(r() * 5) - 2, beat: m[2] + (m[3] - m[2]) * r(), scale: m[1], drums: m[4], lead: m[5], prog: [0, pick([3, 4, 5]), pick([1, 3, 5]), pick([4, 4, 6])].map(function (d) { return d % n; }), mel: mel.concat(mel.map(function (x, j) { return j === 7 || j === 15 ? 0 : x; }), b, mel), // A A' B A
      bass: pick(m[4] ? [[1, 0, 0, 1, 1, 0, 1, 0], [1, 0, 1, 0, 1, 0, 1, 1], [1, 1, 0, 1, 1, 0, 1, 0], [1, 0, 0, 0, 1, 0, 1, 0]] : [[1, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 0, 0, 0, 0]]), kick: pick([[1, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 1, 0, 0, 1, 0], [1, 0, 1, 0, 1, 0, 0, 1]]), arp: r() < .6 };
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function osc(type, f, t, d, v, to, a, lp) { var o = ctx.createOscillator(), g = ctx.createGain(), n = o; o.type = type; o.frequency.setValueAtTime(f, t); if (lp) { n = ctx.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = lp; o.connect(n); } g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (a || .008)); g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(d, (a || .008) + .02)); n.connect(g); g.connect(to); o.start(t); o.stop(t + d + .05); return o; }
  function nbuf() { if (!noise) { var n = ctx.sampleRate * 2; noise = ctx.createBuffer(1, n, ctx.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } return noise; }
  function hit(t, d, f, v, to, type) { var s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nbuf(); q.type = type || 'bandpass'; q.frequency.value = f; q.Q.value = 1.2; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(q); q.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + d + .02); }
  function lead(k, m, t, d, v, to) {
    var f = hz(m); if (k === 'bell') { osc('sine', f, t, d, v, to); osc('sine', f * 2, t, d * .55, v * .32, to); osc('sine', f * 3, t, d * .3, v * .12, to); }
    else if (k === 'flute') { var o = osc('triangle', f, t, d * 1.1, v * 1.1, to, .05), l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = 5; g.gain.value = f * .008; l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + d * 1.1); }
    else if (k === 'pluck') osc('triangle', f, t, d * .8, v * 1.4, to, .004, 3200); else if (k === 'soft') { osc('square', f, t, d, v * .5, to, .03, 1100); osc('sine', f, t, d, v * .6, to, .03); } else { osc('sawtooth', f, t, d * .9, v * .75, to, .02, 1900); osc('sawtooth', f * 1.006, t, d * .9, v * .5, to, .02, 1500); }
  }
  function tune(s, th) { // 每次排一小節（4 拍、8 個八分音符）
    if (!s.node || !ctx) return; var c = ctx.currentTime, ah = D.hidden ? 1.6 : .35; if (s.next < c) s.next = c + .05;
    while (s.next < c + ah) {
      var bar = s.bar++, e = th.beat / 2, sc = th.scale, n = sc.length, t0 = s.next, to = s.node, dg = function (i) { return sc[((i % n) + n) % n] + 12 * Math.floor(i / n); }, cd = th.prog[bar % 4], ch = [cd, cd + 2, cd + 4].map(function (i) { return th.tonic + dg(i); }), G = [7.5, 6.2, 4.8, 3.7][th.drums]; // 音量對齊音檔
      ch.forEach(function (m) { osc('sine', hz(m + 12), t0, th.beat * 4, .016 * G, to, th.beat * 1.4); });
      for (var k = 0; k < 8; k++) {
        var t = t0 + k * e, m = th.mel[(bar % 8) * 8 + k]; if (m != null) lead(th.lead, th.tonic + 24 + dg(m), t, e * (th.drums ? 1.7 : 2.6), .034 * G, to);
        if (th.arp && k % 2) lead('bell', ch[(k >> 1) % 3] + 24, t, e * .9, .011 * G, to); if (th.bass[k]) osc('triangle', hz(th.tonic - 12 + dg(cd)), t, e * (th.drums ? .95 : 3), (th.drums >= 2 ? .09 : .06) * G, to, .01, 900);
        if (th.drums && th.kick[k]) { var o = osc('sine', 140, t, .26, [0, .1, .16, .2][th.drums] * G, to, .003); o.frequency.exponentialRampToValueAtTime(42, t + .16); }
        if (th.drums >= 2 && (k === 2 || k === 6)) hit(t, .14, 1800, .07 * G, to); if (th.drums) hit(t, .05, 8000, (k % 2 ? .016 : .024) * G, to, 'highpass'); if (th.drums >= 3 && k % 2) hit(t + e / 2, .04, 9000, .014 * G, to, 'highpass');
      }
      s.next += th.beat * 4;
    }
  }

  /* ================= 環境音（即時合成；離開場景就淡出並清掉） ================= */
  var AMB = { // 濾波頻率、Q、音量、起伏秒數、點綴音
    wind: [420, .8, .5, 7], water: [700, .5, .5, 4.5], fire: [300, .5, .45, 2.2, 'crackle'], forest: [2600, .6, .12, 9, 'bird'], night: [3800, 6, .06, 6, 'cricket'], snow: [1300, 1.4, .3, 8], cave: [160, 1, .7, 11, 'drop'], cafe: [520, .6, .35, 5, 'cup'], shimmer: [5200, 2, .05, 6, 'star']
  }, amb = null;
  function ambRun() {
    var s = SC(cid), id = s && s.ambient || '', want = id && AMB[id] && unlocked && !P.mute && P.on.amb && P.amb && P.master && !mic && !hushed() && !hidden ? id : ''; if ((amb ? amb.id : '') === want) return;
    if (amb) { var o = amb; amb = null; clearInterval(o.iv); o.g.gain.setTargetAtTime(0, ctx.currentTime, .4); setTimeout(function () { try { o.s.stop(); o.l.stop(); } catch (e) { } o.g.disconnect(); }, 1800); }
    if (!want || !AC()) return; var a = AMB[want], g = ctx.createGain(), q = ctx.createBiquadFilter(), n = ctx.createBufferSource(), l = ctx.createOscillator(), lg = ctx.createGain(), v = ctx.createGain(); n.buffer = nbuf(); n.loop = true; q.type = 'bandpass'; q.frequency.value = a[0]; q.Q.value = a[1]; v.gain.value = a[2] * .6; l.frequency.value = 1 / a[3]; lg.gain.value = a[2] * .35; l.connect(lg); lg.connect(v.gain);
    n.connect(q); q.connect(v); v.connect(g); g.gain.value = 0; g.gain.setTargetAtTime(1, ctx.currentTime, .6); g.connect(B.amb); n.start(); l.start(); amb = { id: want, g: g, s: n, l: l, iv: 0 };
    if (a[4]) amb.iv = setInterval(function () { var t = ctx.currentTime + .05, r = Math.random; if (a[4] === 'crackle') { for (var i = 0; i < 3; i++) hit(t + r() * .7, .03, 2500 + r() * 3000, .25 * r(), g, 'highpass'); } else if (r() > .45) return; else if (a[4] === 'bird') { var f = 2200 + r() * 1400; [0, .1, .19].forEach(function (d, i) { osc('sine', f * (1 + i * .08), t + d, .09, .1, g); }); } else if (a[4] === 'cricket') for (i = 0; i < 5; i++) osc('sine', 4300, t + i * .06, .04, .05, g); else if (a[4] === 'drop') osc('sine', 900 + r() * 500, t, .25, .16, g); else if (a[4] === 'cup') { osc('sine', 2600 + r() * 700, t, .16, .08, g); osc('sine', 4100, t + .01, .1, .04, g); } else osc('sine', hz(96 + PEN[Math.floor(r() * 5)]), t, 1.2, .08, g); }, 800);
  }

  /* ================= 音效：同時最多 10 個，同名太密集就合併 ================= */
  var live = [], lastFx = {}, bufs = {}, regs = {};
  var T = { // [頻率, 秒, 波形, 音量, 延遲, 滑到]
    'ui-click': [[880, .05, 'sine', .09], [1320, .06, 'sine', .05, .02]], level: [[523, .1, 'triangle', .2], [659, .1, 'triangle', .2, .1], [784, .1, 'triangle', .2, .2], [1047, .5, 'triangle', .24, .3], [1319, .6, 'sine', .12, .36]], reward: [[1047, .09, 'triangle', .16], [1319, .09, 'triangle', .16, .08], [1568, .3, 'triangle', .16, .16]], 'item-get': [[988, .08, 'sine', .16], [1319, .2, 'sine', .15, .07]],
    'wave-clear': [[659, .12, 'triangle', .18], [880, .3, 'triangle', .18, .1]], 'wave-next': [[196, .5, 'sawtooth', .07, 0, 392], [98, .6, 'triangle', .18]], 'foe-mob': [[220, .16, 'triangle', .22, 0, 330], [330, .2, 'triangle', .16, .12, 262]], 'foe-elite': [[165, .3, 'sawtooth', .12, 0, 247], [247, .4, 'sawtooth', .12, .22, 185]], 'foe-boss': [[62, 1.1, 'triangle', .4], [93, .9, 'sawtooth', .1, .1, 70], [311, .8, 'sawtooth', .06, .35, 233]], 'foe-rage': [[82, .9, 'sawtooth', .2, 0, 165], [440, .6, 'sawtooth', .07, .15, 880], [55, 1.2, 'triangle', .4, .3]],
    join: [[659, .08, 'sine', .18], [880, .14, 'sine', .18, .08]], leave: [[659, .08, 'sine', .14], [440, .16, 'sine', .14, .08]], turn: [[784, .09, 'triangle', .16], [1047, .16, 'triangle', .16, .09]], draw: [[587, .16, 'triangle', .16], [587, .3, 'triangle', .14, .2]]
  };
  function tones(L, to, k) { if (!ctx) return; L.forEach(function (t) { var o = osc(t[2] || 'sine', t[0], ctx.currentTime + .005 + (t[4] || 0), t[1], t[3] * (k || 1), to || B.sfx, .006); if (t[5]) o.frequency.exponentialRampToValueAtTime(t[5], ctx.currentTime + (t[4] || 0) + t[1]); }); }
  function can(name, dur, big) { // 可以出聲嗎？（登記一個音效）
    if (P.mute || !P.on.sfx || !P.sfx || !P.master || hidden || !AC() || ctx.state === 'closed') return false; var n = Date.now(); if (n - (lastFx[name] || 0) < 35) return false; live = live.filter(function (x) { return x > n; }); if (live.length >= 10 && !big) return false; lastFx[name] = n; live.push(n + (dur || .5) * 1000); return true;
  }
  function buf(k) { // 音檔音效：第一次用到才下載，之後重複使用
    var m = M.sfx[k]; if (!m || !m.file || !ctx || !W.fetch) return Promise.resolve(null); return bufs[k] || (bufs[k] = fetch(BASE + m.file).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (a) { return new Promise(function (y, n) { ctx.decodeAudioData(a, y, n); }); }).catch(function () { return null; }));
  }
  function shot(k, v, rate, at) { buf(k).then(function (b) { if (!b || !ctx) return; var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate || 1; g.gain.value = v == null ? .8 : v; s.connect(g); g.connect(B.sfx); s.start(ctx.currentTime + (at || 0)); }); }
  function fx(name, o) { if (regs[name]) return regs[name](o); if (!can(name, .6)) return; if (T[name]) return tones(T[name]); if (M.sfx[name]) shot(name); }
  /* 怪物攻擊：每一隻各自計時（who），彼此不會互相吃掉；音高跟著怪物走，同時出手的依序響 */
  var foeT = {}, FEL = { fire: ['sawtooth', 180, 90], water: ['sine', 520, 180], wood: ['triangle', 240, 150], light: ['triangle', 880, 660], dark: ['sawtooth', 120, 60] };
  function foe(id, i, el, kind) {
    var n = Date.now(); if (n - (foeT[id] || 0) < 120 || !can('foe:' + id, .4, true)) return false; foeT[id] = n; var h = hash(String(id)), r = .8 + (h % 9) * .06, at = Math.min(i || 0, 6) * .11, e = FEL[el] || ['triangle', 200, 100];
    shot(kind === 'skill' ? 'foe-skill' : kind === 'big' ? 'foe-hit' : kind === 'guard' ? 'foe-guard' : 'foe-attack', .75, kind === 'big' ? r * .75 : r, at); tones([[e[1] * r, kind === 'big' ? .4 : .22, e[0], .12, at, e[2] * r]]); return true;
  }
  /* 勝利、失敗、升級、獎勵：背景音樂讓出幾秒 */
  var stT = 0; function sting(name, sec, o) { duck('sting', true); clearTimeout(stT); stT = setTimeout(function () { duck('sting', false); }, (sec || 2.5) * 1000); fx(name, o); }

  /* ================= 通知 ================= */
  var NT = { dm: [[880, .16, 'triangle', .2], [1175, .28, 'triangle', .2, .09]], friend: [[784, .12, 'sine', .22], [988, .12, 'sine', .22, .1], [1175, .3, 'sine', .22, .2]], game: [[659, .1, 'square', .07], [784, .1, 'square', .07, .11], [988, .1, 'square', .07, .22], [1319, .3, 'square', .08, .33]], guild: [[523, .22, 'sawtooth', .07], [659, .22, 'sawtooth', .07, .12], [784, .45, 'sawtooth', .08, .24]], mail: [[1047, .2, 'sine', .2], [1319, .45, 'sine', .2, .14]], sys: [[988, .3, 'triangle', .2], [784, .3, 'triangle', .2, .18], [988, .5, 'triangle', .2, .36]] }, nAny = 0, nType = {};
  function note(t, test) { // 冷卻：任何兩聲至少隔 1.2 秒，同一類至少隔 3 秒
    var n = Date.now(); if (!NT[t] || P.mute || !P.on.note || !P.note || !P.master || mic || !AC()) return false; if (!test && (n - nAny < 1200 || n - (nType[t] || 0) < 3000)) return false; nAny = nType[t] = n; if (!test) heard.push(t); tones(NT[t], B.note); return true;
  }
  var heard = [];

  /* ================= 語音：朗讀時音樂降到 10%（或暫停）；錄音時全部安靜 ================= */
  function vVol() { return P.mute || !P.on.voice ? 0 : clamp(P.voice * P.master, 1); }
  var spk = 0, SS = W.speechSynthesis;
  if (SS && SS.speak) try {
    var sp = SS.speak, cn = SS.cancel, end = function (n) { return function () { if (n === spk) duck('voice', false); }; };
    SS.speak = function (u) { try { u.volume = clamp((u._v == null ? (u._v = u.volume) : u._v) * vVol(), 1); var n = ++spk, f = end(n); duck('voice', true); if (u.addEventListener) { u.addEventListener('end', f); u.addEventListener('error', f); } } catch (e) { } return sp.call(SS, u); };
    SS.cancel = function () { duck('voice', false); return cn.apply(SS, arguments); };
  } catch (e) { }
  function voice(a, v) { // 語音音檔（有聲書、自己的錄音）
    var key = 'v' + (++seq), f = function () { duck(key, false); }; a._v = v == null ? 1 : v; a.volume = clamp(a._v * vVol(), 1); a.addEventListener('play', function () { a.volume = clamp(a._v * vVol(), 1); duck(key, true); }); ['pause', 'ended', 'error', 'emptied'].forEach(function (e) { a.addEventListener(e, f); }); return a;
  }
  var recs = {}, streams = [];
  function record(why, on) { if (on) recs[why] = 1; else delete recs[why]; var m = Object.keys(recs).length ? 1 : 0; if (m === mic) return; mic = m; busSet(m); ambRun(); if (m) { mul = 0; slots.slice().forEach(function (s) { if (s === cur) rest(s); else kill(s); }); } else ensure(); kick(); report(); }
  ['SpeechRecognition', 'webkitSpeechRecognition'].forEach(function (k) { // 語音辨識：開始就安靜，結束就恢復
    var R = W[k]; if (!R || !R.prototype || !R.prototype.start || R.prototype._am) return; var st = R.prototype.start; try { R.prototype._am = true; R.prototype.start = function () { var id = this._amId || (this._amId = 'sr' + (++seq)), f = function () { record(id, false); }; record(id, true); if (this.addEventListener && !this._amOn) { this._amOn = true; this.addEventListener('end', f); this.addEventListener('error', f); } try { return st.apply(this, arguments); } catch (e) { f(); throw e; } }; } catch (e) { }
  });
  var MD = navigator.mediaDevices; if (MD && MD.getUserMedia) try {
    var gum = MD.getUserMedia; MD.getUserMedia = function (c) { if (!c || !c.audio) return gum.call(MD, c); record('mic', true); return gum.call(MD, c).then(function (s) { streams.push(s); return s; }, function (e) { micChk(); throw e; }); };
    var tp = W.MediaStreamTrack && W.MediaStreamTrack.prototype, ts = tp && tp.stop; if (ts) tp.stop = function () { var r = ts.apply(this, arguments); setTimeout(micChk, 0); return r; };
  } catch (e) { }
  function micChk() { streams = streams.filter(function (s) { return s.getTracks().some(function (t) { return t.readyState === 'live'; }); }); if (!streams.length) record('mic', false); }

  /* ================= 第一次操作、切換分頁、每 0.4 秒看一次畫面 ================= */
  function unlock() { if (unlocked && !again && ctx && ctx.state === 'running') return; unlocked = true; AC(); if (again || status === 'blocked') { again = false; status = 'idle'; } if (IOS && !prime.d) prime(); ensure(); ambRun(); kick(); report(); }
  function prime() { prime.d = 1; var L = [el(), null, null]; if (!L[0]) return; L[0]._s = L[0]._s || {}; L[1] = el(); if (L[1]) { L[1]._s = {}; L[2] = el(); } for (var i = 0; i < 3; i++) { var e = L[i]; if (!e) continue; e.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; e._u = ''; var p = e.play(); if (p && p.catch) p.catch(function () { }); e._s = null; } } // iPhone：每個播放器都要在點擊時先啟動過
  ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'].forEach(function (e) { D.addEventListener(e, unlock, { capture: true, passive: true }); });
  function vis() { hidden = !!D.hidden; if (!hidden && ctx) AC(); ensure(); ambRun(); if (hidden) { mul = mulT(); slots.forEach(level); } else same(); kick(); report(); }
  D.addEventListener('visibilitychange', vis);
  W.addEventListener('storage', function (e) { if (/^zodiac_audio/.test(e.key || '')) same(); });
  var MUTEUI = '.zp-ov,#cgRoot,#cgBattle,#wqBattle,.sms,.zl-say,[data-say],[data-no-sfx]';
  D.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('button,[role=button],[data-todo],a[href],summary'); if (b && !b.disabled && !BASE && !b.closest(MUTEUI)) fx('ui-click'); setTimeout(look, 0); setTimeout(look, 90); }, true);
  function look() { if (!ready) return; scan(); resolve(); }
  var sl = 0; setInterval(function () {
    same(); if (D.hidden) return; look(); if (streams.length) micChk(); if (mulT() > 0 && cur && !cur.run && unlocked && !again) { ensure(); kick(); }
    if (ducks.voice && SS && !SS.speaking && !SS.pending) { if (++sl > 3) { sl = 0; duck('voice', false); } } else sl = 0; // 有些瀏覽器不會通知朗讀結束
  }, 400);

  /* ================= 設定面板 ================= */
  var box = null, back = null, ROW = [['master', '🔊', '總音量'], ['bgm', '🎵', '背景音樂'], ['sfx', '✨', '音效'], ['amb', '🍃', '環境音'], ['voice', '🗣️', '英文語音'], ['note', '🔔', '通知音']];
  var ST = { blocked: '點一下畫面就會開始播放', loading: '載入中…', playing: '播放中', synth: '播放中（即時合成）', fallback: '播放備用曲目', muted: '已關閉', paused: '暫停中', silent: '這個畫面沒有音樂', idle: '準備中' };
  function dnd() { return W.ZNotify && W.ZNotify.prefs ? W.ZNotify.prefs().dnd : null; }
  function css() { if (D.getElementById('amCss')) return; var l = D.createElement('link'); l.id = 'amCss'; l.rel = 'stylesheet'; l.href = BASE + 'css/audio.css?v=' + VER; D.head.appendChild(l); }
  function panel() {
    if (box) return close(); css(); back = D.activeElement; box = D.createElement('div'); box.className = 'am-ov'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '音樂與音效設定');
    var sw = function (k, t, s) { return '<button type="button" class="am-sw" data-am="' + k + '" role="switch"><i></i><span>' + t + '<small>' + s + '</small></span></button>'; }, two = function (k, t, a, b) { return '<div class="am-two"><span>' + t + '</span><div><button type="button" data-am="' + k + '" data-v="' + a[0] + '">' + a[1] + '</button><button type="button" data-am="' + k + '" data-v="' + b[0] + '">' + b[1] + '</button></div></div>'; };
    box.innerHTML = '<div class="am-pn"><header><h3>♪ 音樂與音效設定</h3><button type="button" class="am-x" data-am="x" aria-label="關閉">✕</button></header><div class="am-now"><i aria-hidden="true"><u></u><u></u><u></u></i><div><small></small><b></b><em></em></div><button type="button" class="am-mute" data-am="mute" role="switch"></button></div>' +
      '<div class="am-vols">' + ROW.map(function (r) { return '<div class="am-v" data-row="' + r[0] + '"><label for="am-' + r[0] + '">' + r[1] + ' ' + r[2] + '</label><input id="am-' + r[0] + '" type="range" min="0" max="100" step="1" data-am="' + r[0] + '"><output></output>' + (r[0] === 'master' ? '<span></span>' : '<button type="button" class="am-on" role="switch" data-am="on.' + r[0] + '" aria-label="' + r[2] + '開關"></button>') + '</div>'; }).join('') + '</div>' +
      '<div class="am-sws">' + sw('auto', '場景自動換曲', '每個畫面播自己的音樂') + sw('quiet', '安靜模式', '停止音樂和環境音，音效減半') + sw('quiz', '測驗時自動安靜', '小測驗、閱讀與有聲書測驗') + sw('dnd', '勿擾模式', '一般通知只顯示紅點') + '</div>' +
      two('duck', '播放英文語音時', ['low', '音樂降到 10%'], ['pause', '音樂暫停']) + two('hide', '切換到其他分頁時', ['pause', '音樂暫停'], ['low', '音樂降低']) + '<footer><button type="button" data-am="reset">恢復預設值</button><button type="button" class="am-ok" data-am="x">完成</button></footer></div>';
    box.addEventListener('click', function (e) { if (e.target === box) return close(); var b = e.target.closest('button[data-am]'); if (b) press(b.dataset.am, b.dataset.v); }); box.addEventListener('input', function (e) { if (e.target.dataset.am) set(e.target.dataset.am, e.target.value / 100); });
    box.addEventListener('change', function (e) { var k = e.target.dataset.am; if (k === 'sfx' || k === 'master') fx('item-get'); if (k === 'note') note('dm', true); }); D.addEventListener('keydown', key, true); D.body.appendChild(box); paint(); box.querySelector('.am-x').focus();
  }
  function key(e) { if (!box) return; if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Tab') { var L = box.querySelectorAll('button,input'), a = L[0], z = L[L.length - 1]; if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); } } }
  function close() { if (!box) return; box.remove(); box = null; D.removeEventListener('keydown', key, true); if (back && back.focus) back.focus(); }
  function press(k, v) { if (k === 'x') return close(); if (k === 'reset') return reset(); if (k === 'dnd') { if (dnd() !== null) W.ZNotify.setPref('dnd', !dnd()); return paint(); } if (v) return set(k, v); if (k.slice(0, 3) === 'on.') { var c = k.slice(3); set(k, !P.on[c]); if (P.on[c] && !P[c]) set(c, DEF[c]); return; } set(k, !P[k]); }
  function paint() {
    if (!box) return; ROW.forEach(function (r) { var d = box.querySelector('[data-row="' + r[0] + '"]'), i = d.querySelector('input'), n = Math.round(P[r[0]] * 100), o = d.querySelector('.am-on'); if (+i.value !== n) i.value = n; i.style.setProperty('--v', n + '%'); d.querySelector('output').textContent = n + '%'; if (o) { o.setAttribute('aria-checked', P.on[r[0]]); o.textContent = P.on[r[0]] ? '開' : '關'; } d.classList.toggle('off', P.mute || !!o && !P.on[r[0]]); });
    ['auto', 'quiet', 'quiz', 'dnd'].forEach(function (k) { var b = box.querySelector('.am-sw[data-am="' + k + '"]'), v = k === 'dnd' ? dnd() : P[k]; b.hidden = v === null; b.setAttribute('aria-checked', !!v); }); box.querySelectorAll('[data-v]').forEach(function (b) { b.setAttribute('aria-pressed', P[b.dataset.am] === b.dataset.v); });
    var m = box.querySelector('.am-mute'); m.setAttribute('aria-checked', P.mute); m.textContent = P.mute ? '🔇 已全部靜音' : '🔊 全部靜音'; now();
  }
  function now() { var s = state(), n = box.querySelector('.am-now'), t = function (q, x) { var e = n.querySelector(q); if (e.textContent !== x) e.textContent = x; }; n.dataset.state = s.status; t('small', '目前場景：' + (s.name || '—')); t('b', s.title || '（沒有音樂）'); t('em', s.error && s.status === 'fallback' ? s.error + '，' + ST.fallback : ST[s.status] || ''); }

  /* ================= 對外 ================= */
  load();
  var AM = W.AM = {
    get: function (k) { return k.slice(0, 3) === 'on.' ? P.on[k.slice(3)] : P[k]; }, set: set, reset: reset, prefs: function () { return clean(P); }, panel: panel, closePanel: close, state: state,
    base: function (id, v) { if (id) on('base', id, v); else off('base'); resolve(); }, enter: function (key, id, v) { on('in:' + key, id || key, v); resolve(); }, leave: function (key) { off('in:' + key); resolve(); },
    battle: function (id, v, fresh) { if (!id) { off('battle'); off('phase'); } else { if (fresh) off('battle'); on('battle', id, v); } resolve(); }, phase: function (id) { if (id) on('phase', id); else off('phase'); resolve(); }, // phase：狂暴等階段，蓋過一般戰鬥音樂
    clear: function () { act = {}; resolve(); }, hold: hold, duck: duck, record: record, voice: voice, fx: fx, foe: foe, sting: sting, note: note, tones: function (L, k, name) { if (can(name || 'tone', .4)) tones(L, B.sfx, k); }, can: can, reg: function (n, f) { regs[n] = f; }, ctx: AC, bus: function (k) { return AC() && B[k]; }, unlocked: function () { return unlocked; },
    music: function () { P.mute = false; P.on.bgm = true; if (!P.bgm) P.bgm = DEF.bgm; if (!P.master) P.master = DEF.master; failed = {}; save(); unlock(); vols(); paint(); }, look: look, manifest: function () { return M; },
    _t: { slots: function () { return slots; }, pool: pool, heard: heard, amb: function () { return amb && amb.id; }, act: function () { return act; }, mul: function () { return mul; }, bus: function () { return B; }, theme: theme, failed: failed, foes: foeT }
  };
  /* 舊程式用的介面 */
  W.StarAudio = {
    home: function () { AM.base('home'); }, stop: AM.clear, enter: function (k, id) { AM.enter(k, id); }, leave: AM.leave, focus: function (k, on) { if (SC(k)) on ? AM.enter(k) : AM.leave(k); else hold(k, on); }, play: fx, on: function () { return P.on.sfx && !P.mute; }, toggle: function () { set('on.sfx', !P.on.sfx); return P.on.sfx; },
    startMusic: AM.music, toggleMusic: function () { if (P.on.bgm && !P.mute && unlocked) set('on.bgm', false); else AM.music(); }, musicState: state
  };
  if (FILE || !W.fetch) use(MINI); else fetch(BASE + 'audio-manifest.json?v=' + VER).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(use).catch(function () { if (W.console) console.warn('[星語音訊] 讀不到 audio-manifest.json，改用合成配樂'); use(MINI); });
})();
