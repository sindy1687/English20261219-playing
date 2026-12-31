/* 主程式：讀檔、操作、存檔。有登入而且雲端裝好時用 cloud.js 存到雲端；雲端還沒安裝時，管理員可以用本機測試（localStorage 的 farm_test_<帳號>）。都不讀寫學院錢包。 */
(function () {
  'use strict';
  var F = window.FARM, R = F.R, L = F.cloud, D = document, S = null, user = '', K, seed = '', stop = '', tab = Math.random().toString(36).slice(2), swipe = null, uiT = 0;
  function $(s) { return D.querySelector(s); } function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } } function write(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  /* ---------- 聲音：播放和音量都在全站共用的 js/audio.js ---------- */
  var AM = window.AM, BUS = { s: 'sfx', m: 'bgm' }, SN = { tap: [[620, .05, 'triangle', .25]], plant: [[220, .09, 'triangle', .32], [330, .08, 'triangle', .22, .06]], water: [[900, .16, 'sine', .16, 0, 420], [1100, .16, 'sine', .13, .1, 520], [820, .2, 'sine', .12, .2, 380]], harvest: [[659, .08, 'triangle', .28], [880, .1, 'triangle', .28, .08], [1175, .2, 'triangle', .25, .17]], pay: [[988, .07, 'square', .1], [1319, .16, 'square', .1, .07]], land: [[190, .06, 'square', .07], [392, .12, 'triangle', .28, .1], [523, .12, 'triangle', .28, .22], [784, .4, 'triangle', .3, .34]], lv: [[523, .1, 'triangle', .3], [659, .1, 'triangle', .3, .1], [784, .1, 'triangle', .3, .2], [1047, .4, 'triangle', .32, .3]], no: [[200, .12, 'square', .12]] };
  F.snd = { play: function (n) { if (AM && SN[n]) AM.tones(SN[n], .9, 'farm-' + n); }, vol: function (k) { return AM && AM.get('on.' + BUS[k]) && !AM.get('mute') ? AM.get(BUS[k]) : 0; }, set: function (k, v) { if (!AM) return; if (v > 0) { AM.set('mute', false); AM.set(BUS[k], v); } AM.set('on.' + BUS[k], v > 0); } };
  function say(k) { try { if (!window.speechSynthesis) return F.ui.tip('這台裝置不能播放發音', 1); var u = new SpeechSynthesisUtterance(F.crop[k].en); u.lang = 'en-US'; u.rate = .9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } }
  /* ---------- 改變農場的唯一入口 ---------- */
  function now() { return Math.max(S ? S.now : 0, Math.floor(L.on() ? L.now() : Date.now())); }
  function save() { if (!S || stop || L.on()) return; if (!write(K, R.dump(S))) F.ui.tip('這台裝置的儲存空間滿了，進度沒有存下來', 1); }
  function act(a) { if (stop) return stop; if (L.full()) return '太久連不上雲端，請等連線恢復再繼續'; var lv = S.lv, t = now(), e = R.act(S, a, t); if (e) return e; if (L.on()) L.log(t, a); else save(); if (S.lv > lv) { F.snd.play('lv'); var un = Object.keys(F.crop).filter(function (k) { return F.crop[k].lv > lv && F.crop[k].lv <= S.lv; }).map(function (k) { return F.crop[k].zh; }); F.ui.tip('農場升到 ' + S.lv + ' 級！' + (un.length ? '可以種' + un.join('、') + '了' : '')); } return ''; }
  function draw() { F.view.draw(); F.ui.tick(S, seed); uiT = 0; }
  function doPlot(i, kind, quiet) { // 對一塊田做事；kind 由那塊田的狀況決定
    var c = S.plots[i] && S.plots[i].c, e = act(kind === 'plant' ? ['plant', i, seed] : [kind, i]), x; if (e) { if (!quiet) F.ui.tip(e, 1); return false; } x = kind === 'harvest' ? F.crop[c] : null; F.view.fx(kind, i, x ? x.zh + ' ' + x.en + ' +' + x.out : ''); F.snd.play(kind); return true;
  }
  function what(i) { var st = i < S.plots.length ? R.look(S, i, now()).st : 'lock'; return { empty: 'plant', dry: 'water', ripe: 'harvest', grow: 'info', lock: 'land' }[st]; }
  function tap(i) {
    var k = what(i); if (k === 'plant' && !seed) return F.ui.show('seed', seed); if (k === 'info') { F.snd.play('tap'); return F.ui.show('plot', i); }
    if (k === 'land') { var L = R.next(S); if (i !== S.plots.length || !L) return F.ui.tip('要先開墾前面的田', 1); if (S.lv < L[0]) return F.ui.tip('農場 ' + L[0] + ' 級才能開墾這塊田', 1); return F.ui.show('land'); } doPlot(i, k); draw();
  }
  function all(st, kind) { var n = 0, L = S.plots.map(function (p, i) { return i; }).filter(function (i) { return R.look(S, i, now()).st === st; }), er = ''; L.forEach(function (i) { var c = S.plots[i].c, e = act([kind, i]); if (e) { er = e; return; } n++; F.view.fx(kind, i, kind === 'harvest' ? F.crop[c].zh + ' +' + F.crop[c].out : ''); }); if (n) F.snd.play(kind); else F.ui.tip(er || (kind === 'water' ? '現在沒有要澆水的田' : '還沒有成熟的作物'), 1); draw(); }
  function click(e) {
    var b = e.target.closest('[data-a]'); if (!b || b.disabled || !S) { if (e.target.id === 'modal') F.ui.shut(); return; } var a = b.dataset.a, v = b.dataset.v, x; if (!/^(waterall|harvestall|sell|sellall|land|say)$/.test(a)) F.snd.play('tap');
    if (a === 'exit') { save(); b.disabled = true; if (L.on() && L.state() !== '已存到雲端') F.ui.tip('正在存檔…'); L.leave().then(function (ok) { if (!ok && !confirm('連不上雲端，最後幾個動作還沒存好。會先留在這台裝置，下次用這台裝置進入農場時自動補上。現在要離開嗎？')) { b.disabled = false; return L.send(); } location.href = '../index.html'; }); } else if (a === 'shut') F.ui.shut(); else if (a === 'seed') F.ui.show('seed', seed); else if (a === 'pick') { seed = v; F.ui.shut(); draw(); } else if (a === 'waterall') all('dry', 'water'); else if (a === 'harvestall') all('ripe', 'harvest');
    else if (/^(shop|book|set)$/.test(a)) F.ui.show(a); else if (a === 'say') say(v); else if (a === 'sell' || a === 'sellall') { var c0 = S.coin; x = ''; (a === 'sell' ? [[v, +b.dataset.n]] : Object.keys(S.bag).map(function (k) { return [k, S.bag[k]]; })).forEach(function (q) { x = act(['sell', q[0], q[1]]) || x; }); if (S.coin > c0) { F.snd.play('pay'); F.ui.tip('賣出，得到 ' + (S.coin - c0).toLocaleString() + ' 農場幣'); } else F.ui.tip(x, 1); draw(); F.ui.show('shop'); }
    else if (a === 'land') { var i = S.plots.length; x = act(['land']); if (x) return F.ui.tip(x, 1); F.ui.shut(); F.snd.play('land'); F.view.fx('land', i, '新的田！'); draw(); } else if (a === 'dig') { if (!confirm('要鏟掉這株作物嗎？種子的錢不會退回。')) return; x = act(['dig', +v]); if (x) F.ui.tip(x, 1); F.ui.shut(); draw(); }
    else if (a === 'reset') { if (!confirm(L.on() ? '要清除雲端的農場測試進度，重新開始嗎？' : '要清除這台裝置上的農場測試進度，重新開始嗎？')) return; if (L.on()) return L.leave().then(L.reset).then(function () { stop = 'reset'; location.reload(); }).catch(function (e) { F.ui.tip('沒有重新開始：' + e.message, 1); }); S = R.fresh(Date.now()); seed = ''; save(); F.ui.use(S); F.view.use(S); F.ui.shut(); draw(); F.ui.tip('已經重新開始'); }
  }
  /* ---------- 田地操作：點一下，或按住滑過好幾塊做同一件事 ---------- */
  function bind() {
    var v = $('#view'); D.addEventListener('click', click); D.addEventListener('input', function (e) { if (e.target.dataset.vol) F.snd.set(e.target.dataset.vol, +e.target.value); }); D.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    v.addEventListener('pointerdown', function (e) { if (swipe || e.button > 0) return; swipe = { id: e.pointerId, i: F.view.pick(e.clientX, e.clientY), k: '', n: 0, done: {} }; try { v.setPointerCapture(e.pointerId); } catch (x) { } });
    v.addEventListener('pointermove', function (e) { var s = swipe, i, k; if (!s || s.id !== e.pointerId || s.i < 0) return; i = F.view.pick(e.clientX, e.clientY); if (i < 0 || i === s.i && !s.n || s.done[i]) return; if (!s.n) { k = what(s.i); if (k === 'plant' && !seed || !/^(plant|water|harvest)$/.test(k)) { s.i = -1; return; } s.k = k; s.done[s.i] = 1; s.n++; if (!doPlot(s.i, k)) { s.i = -1; return draw(); } } s.done[i] = 1; if (what(i) === s.k && !doPlot(i, s.k)) s.i = -1; draw(); });
    v.addEventListener('pointerup', function (e) { var s = swipe; if (!s || s.id !== e.pointerId) return; swipe = null; if (!s.n && s.i >= 0 && F.view.pick(e.clientX, e.clientY) === s.i) tap(s.i); }); v.addEventListener('pointercancel', function (e) { if (swipe && swipe.id === e.pointerId) swipe = null; });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape') F.ui.shut(); }); window.addEventListener('pagehide', function () { save(); if (!stop) L.bye(); }); D.addEventListener('visibilitychange', function () { if (stop) return; if (D.hidden) { save(); L.bye(); } else draw(); });
    window.addEventListener('storage', function (e) { if (e.key === K + '_tab' && e.newValue && e.newValue !== tab) freeze('你在另一個分頁打開了農場。同一時間只能在一個地方操作，避免進度互相蓋掉。'); });
  }
  function freeze(m) { if (stop) return; stop = '農場暫停了'; gate(stop, m, '<button class="b go" onclick="location.reload()">在這裡繼續</button>'); }
  function gate(t, m, b) { $('#gate').hidden = false; $('#gate').innerHTML = '<div><h1>' + F.ui.esc(t) + '</h1><p>' + F.ui.esc(m) + '</p>' + (b || '') + '<a class="b" href="../index.html">回首頁</a></div>'; }
  var told = null; function start(s) {
    S = s; write(K + '_tab', tab); F.app = { now: now, act: act, get S() { return S; }, get seed() { return seed; } };
    F.view.boot(S, function (miss) { if (miss.length) return gate('圖片沒有載入成功', '有 ' + miss.length + ' 張圖片下載失敗，請檢查網路後再試一次。', '<button class="b go" onclick="location.reload()">再試一次</button>'); $('#hud').hidden = false; F.ui.tick(S, seed); bind(); F.view.fit(); $('#gate').hidden = true; F.app.ready = true; if (told) told(); setInterval(function () { if (!stop && !D.hidden) draw(); }, 500); });
  }
  /* ---------- 開始 ---------- */
  if (!window.Phaser) { $('#gateMsg').textContent = '遊戲程式下載失敗，請檢查網路後重新整理。'; return; }
  var ses = null, staff; try { ses = JSON.parse(read('zodiac_session') || 'null'); user = String(ses && ses.username || ''); } catch (e) { } K = 'farm_test_' + user;
  staff = !!user && (user === 'teacher' || ['super', 'teacher', 'art'].indexOf(read('zodiac_role_' + user)) >= 0); // 只決定能不能用本機測試；能不能進雲端農場由雲端檢查
  if (AM) AM.base('farm-home');
  if (!user) return gate('還沒有登入', '請先回首頁登入，再進入農場。'); L.init(ses, { tip: function (t, e) { F.ui.tip(t, e); }, freeze: freeze, show: function () { if (F.app && F.app.ready) F.ui.tick(S, seed); }, swap: function (s) { S = s; F.ui.use(s); F.view.use(s); F.ui.tick(S, seed); } });
  if (L.can(ses)) enter(0); else local();
  /* 能用雲端就用雲端。連不上或被擋下時停在這裡，不會偷偷換成本機，也不會建立空白農場 */
  function enter(tries) {
    $('#gateMsg').textContent = tries ? '連線比較慢，正在重試（第 ' + tries + ' 次）…' : '正在讀取雲端的農場…';
    L.open().then(function (r) { told = function () { if (r.lost) F.ui.tip('你在別的地方玩過，這台裝置有 ' + r.lost + ' 個還沒存到的動作已經作廢', 1); else if (r.made && staff && read(K)) F.ui.tip('雲端是新的農場，這台裝置的測試進度不會帶過去'); }; start(r.S); }).catch(function (e) { if (e.net && tries < 4) return setTimeout(function () { enter(tries + 1); }, 1500 * (tries + 1) + Math.random() * 1500); if (/^(none|setup)$/.test(e.code)) return local(); gate(e.code === 'soon' ? '農場還沒有開放' : e.code === 'stop' ? '農場暫停了' : '現在不能進入農場', e.message, e.code === 'soon' ? '' : '<button class="b go" onclick="location.reload()">再試一次</button>'); });
  }
  function local() {
  if (!staff) return gate('農場還在製作中', '目前只有管理員可以試玩，完成後會在星辰遊樂園開放。');
  var t = read(K); if (!t) return start(R.fresh(Date.now()));
  try { t = R.load(t); } catch (e) { gate('農場存檔讀不出來', e.message + '。原本的存檔還在，沒有被蓋掉。', '<button class="b go" onclick="location.reload()">再試一次</button><button class="b" id="anew">另外保留，重新開始</button>'); $('#anew').onclick = function () { if (!write(K + '_bad', t)) return; $('#gate').innerHTML = '<div><h1>星光農場物語</h1></div>'; start(R.fresh(Date.now())); save(); }; return; }
  start(t);
  }
})();
