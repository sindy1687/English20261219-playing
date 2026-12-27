/* 主程式：讀檔、時間、輸入、自動存檔。存檔在 localStorage 的 cafe_test_<帳號>，不會跟著學院存檔上傳，也不會讀寫學院錢包。 */
(function () {
  'use strict';
  var C = window.CAFE, F = C.cfg, M = C.sim, D = document, S = null, acc = 0, last = 0, uiT = 0, svT = 0, stopT = '', tab = Math.random().toString(36).slice(2), qs = new URLSearchParams(location.search), user = 'guest', K, P = {}, moved = 0, pinch = 0, hold = null;
  function $(s) { return D.querySelector(s); }
  try { var s = JSON.parse(localStorage.getItem('zodiac_session') || 'null'); if (s && s.username) user = String(s.username); } catch (e) { } K = 'cafe_test_' + user;
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } } function write(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function save() { if (!S || stopT) return; S.wall = Date.now(); if (!write(K, C.save.dump(S))) C.ui.tip('這台裝置的儲存空間滿了，進度沒有存下來', 1); }
  function load() {
    var t = read(K); if (t) try { return C.save.load(t); } catch (e) { write(K + '_bad', t); setTimeout(function () { C.ui.modal('存檔讀不出來', '<p class="hint">' + C.ui.esc(e.message) + '。原本的存檔已經另外保留，這次先用新的咖啡館開始。</p>', '', '<button class="b go" data-a="shut">知道了</button>'); }, 500); }
    return C.save.fresh((Date.now() ^ Math.random() * 1e9) >>> 0);
  }
  /* 離線收益：離開超過 5 分鐘才算。現在用裝置時間，只供本機測試；第三階段改用伺服器時間 */
  function away() { if (!S.wall) { S.wall = Date.now(); return; } var sec = (Date.now() - S.wall) / 1000, r; S.wall = Date.now(); if (sec < F.off.min) return; r = C.offline.apply(S, sec); r.asked = Math.min(sec, F.off.max) - 1; if (r.n) { save(); C.ui.away(r); C.snd.play('pay'); } else if (r.why === 'loss' || r.why === 'ing') C.ui.tip('離線的時候沒有營業：' + C.offline.WHY[r.why]); }
  function freeze(t) { stopT = t; D.body.classList.add('frozen'); $('#gate').hidden = false; $('#gate').innerHTML = '<div><h1>咖啡館暫停了</h1><p>' + t + '</p><button class="b go" onclick="location.reload()">在這裡繼續</button></div>'; C.snd.music(false); }
  /* ---------- 時間：固定步伐；短暫切走會補上，離開太久就暫停 ---------- */
  function frame(t) {
    requestAnimationFrame(frame); if (stopT) return; var dt = Math.max(0, (t - last) / 1000); last = t; if (dt > F.hiddenMax) { if (S.day.st !== 'closed') C.ui.tip('你離開的時候，咖啡館暫停營業'); dt = 0; away(); }
    var pause = /^(day|away|owe)$/.test(C.ui.open()) || !$('#modal').hidden && /^(set)$/.test(C.ui.open()); if (!pause) { acc += dt; while (acc >= F.tick) { acc -= F.tick; M.step(S); } }
    C.events().forEach(function (e) { var k = e[0], o = e[1]; C.view.event(k, o); if (!/^(slv|stock)$/.test(k)) C.snd.play(k === 'short' ? 'no' : k === 'drop' ? 'no' : k === 'day' ? 'lv' : k); if (k === 'short') C.ui.tip(C.dish[o.dish].name + '的食材不夠，請先補貨', 1); if (k === 'drop') C.ui.tip('客人等不及，餐點浪費了', 1); if (k === 'lv') { var un = C.econ.unlocks(o).map(function (u) { return u[2]; }); C.ui.tip('店鋪升到 ' + o + ' 級！' + (un.length ? '解鎖：' + un.slice(0, 3).join('、') + (un.length > 3 ? ' 等 ' + un.length + ' 項' : '') : '')); } if (k === 'slv') C.ui.tip(C.job[o.k].name + o.name + '升到 ' + o.lv + ' 級，工作更快了'); if (k === 'stock') C.ui.tip('店長補好貨了'); if (k === 'closing') C.ui.tip('打烊了，招待完店裡的客人就結算'); if (k === 'day') { save(); C.build.stop(); C.ui.day(o); C.snd.music(false); } });
    C.view.draw(S, Math.min(dt, .1), C.build.on()); C.build.place(); if ((uiT += dt) > .2) { uiT = 0; S.wall = Date.now(); C.ui.tick(S, C.build.on()); if (C.build.on()) C.build.draw(); } if ((svT += dt) > F.autosave) { svT = 0; save(); }
  }
  /* ---------- 工作 ---------- */
  function doIt(id) { // id：客人、設備 e…、桌子 d…、髒汙 s…
    var g = M.guest(S, id), o, e = null; if (/^e/.test(id)) { o = S.eq[id.slice(1)] && S.orders[S.eq[id.slice(1)].o]; if (o && o.st === 'ready') e = M.addJob(S, 'serve', o.id, 'me'); } else if (/^d/.test(id)) e = M.addJob(S, 'clean', id.slice(1), 'me'); else if (/^i/.test(id) && S.dirty[id.slice(1)]) e = M.addJob(S, 'clean', id.slice(1), 'me'); else if (/^s/.test(id)) e = M.addJob(S, 'sweep', id, 'me');
    else if (g) { o = S.orders[g.o]; if (g.st === 'pay') e = M.addJob(S, 'pay', g.id, 'me'); else if (o && o.st === 'new') e = Object.keys(C.dish[o.dish].use).some(function (k) { return C.econ.have(S, k) < C.dish[o.dish].use[k]; }) ? C.dish[o.dish].name + '的食材不夠' : M.addJob(S, 'cook', o.id, 'me'); else if (o && o.st === 'ready') e = M.addJob(S, 'serve', o.id, 'me'); }
    if (e === null) return false; if (e) C.ui.tip(e, 1); else C.snd.play('tap'); uiT = 1; return true;
  }
  function next() { // 最急的一件：上菜 → 收款 → 製作 → 清桌 → 掃地，同類先做耐心最少的
    var L = [], has = function (r) { return S.jobs.some(function (j) { return j.ref === r; }); }; S.guests.forEach(function (g) { var o = S.orders[g.o], p = g.st === 'pay' ? 1 : o && o.st === 'ready' ? 0 : o && o.st === 'new' ? 2 : -1; if (p >= 0 && !has(p === 1 ? g.id : o.id)) L.push([p, g.pat, g.id]); }); Object.keys(S.dirty).forEach(function (k) { if (!has(k)) L.push([3, 0, 'd' + k]); }); S.spots.forEach(function (s) { if (!has(s.id)) L.push([4, 0, s.id]); });
    L.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); if (L.length) doIt(L[0][2]); else C.ui.tip('目前沒有需要處理的事');
  }
  function floor(sx, sy) { var c = C.view.cell(sx, sy), w = S.workers[0]; if (!w.job && C.grid.free(S, c[0], c[1])) { w.st = 'idle'; M.go(S, w, c[0], c[1]); } }
  function start(sure) { C.build.stop(); if (sure !== true && C.staff.plan(S) > S.coin && C.grid.check(S).ok) return C.ui.warn(S); var e = M.open(S); if (e) return C.ui.tip('還不能營業：' + e, 1); C.snd.music(true); uiT = 1; save(); }
  function staff(a, v, k) { // 員工、背包、補助
    var W = C.staff, w = W.get(S, v), x = '', ok = ''; if (a === 'hire') { x = W.hire(S, v, k); ok = '歡迎 ' + k + ' 加入！'; } else if (a === 'ads') { x = W.refresh(S); ok = '換了一批應徵者'; } else if (a === 'fire') { var p = w && W.due(w) + w.owe; if (!w || !confirm('確定要解僱' + C.job[w.k].name + '「' + w.name + '」嗎？' + (p ? '要先付清薪水 ' + p + ' 咖啡幣。' : '') + '等級不會保留。')) return; x = W.fire(S, v); ok = w.name + '離開了'; }
    else if (a === 'duty') x = W.duty(S, v, !w.duty); else if (a === 'task') x = W.task(S, v, k); else if (a === 'bonus') { x = W.bonus(S, v); ok = w.name + '很開心！'; } else if (a === 'owe') { x = W.settle(S, v); ok = '薪水補發了'; } else if (a === 'auto') { S.auto.on = S.auto.on ? 0 : 1; } else if (a === 'keep') S.auto.keep = Math.max(F.auto.min, Math.min(F.auto.max, S.auto.keep + +k)); else if (a === 'bagup') { x = C.econ.bagUp(S, +v); ok = '背包變大了'; } else if (a === 'aid') { x = C.econ.aid(S); ok = '領到學院補助'; }
    if (x) C.ui.tip(x, 1); else { if (ok) { C.ui.tip(ok); C.snd.play('pay'); } save(); } C.ui.show(a === 'bagup' ? 'bag' : a === 'aid' ? 'shop' : 'staff');
  }
  /* ---------- 按鈕 ---------- */
  function click(e) {
    var b = e.target.closest('[data-a]'); if (!b) return; if (b.disabled) return; var a = b.dataset.a, v = b.dataset.v, x; if (!/^(do|next|put|zoom)$/.test(a)) C.snd.play('tap');
    if (a === 'exit') { save(); location.href = '../index.html'; } else if (a === 'soon') C.ui.tip('「' + b.textContent.trim() + '」還在製作中，之後的階段會開放'); else if (a === 'panel') C.ui.show(v, ''); else if (a === 'sub') C.ui.show(C.ui.open(), v); else if (a === 'shut') C.ui.shut(); else if (a === 'fold') D.body.classList.toggle('fold-' + v);
    else if (a === 'do') doIt(v); else if (a === 'next') next(); else if (a === 'open') start(); else if (a === 'close') { if (confirm('現在打烊嗎？不會再有新客人，招待完店裡的客人就結算。')) M.close(S); }
    else if (a === 'zoom') { if (v === '0') look(); else C.view.zoomTo(C.view.zoom() * (v === '1' ? 1.25 : .8), innerWidth / 2, innerHeight / 2); }
    else if (a === 'cart') C.ui.addCart(v, +b.dataset.n); else if (a === 'fill') C.ui.fill(+b.dataset.n); else if (a === 'buy') { x = C.econ.buyIng(S, C.ui.cart()); if (x) C.ui.tip(x, 1); else { C.ui.clearCart(); C.snd.play('pay'); C.ui.tip('食材已經放進背包'); C.ui.show('shop'); save(); } }
    else if (a === 'openany') { C.ui.shut(); start(true); } else if (/^(hire|ads|fire|duty|task|bonus|owe|auto|keep|bagup|aid)$/.test(a)) staff(a, v, b.dataset.n);
    else if (a === 'sellbag') { x = C.econ.sell(S, v); if (x) C.ui.tip(x, 1); C.ui.show('bag'); save(); } else if (a === 'menu') { var i = S.menu.indexOf(v); if (i < 0) S.menu.push(v); else if (S.menu.length < 2) C.ui.tip('菜單至少要有一道料理', 1); else S.menu.splice(i, 1); C.ui.show('dish'); save(); } else if (a === 'claim') { x = C.econ.claim(S, v); if (x) C.ui.tip(x, 1); else { C.snd.play('pay'); save(); } C.ui.show('quest'); }
    else if (a === 'expand') { x = C.econ.nextLand(S); if (!x || !confirm('確定花 ' + C.ui.n(x[1]) + ' 咖啡幣，把店面擴建到 ' + x[0] + '×' + x[0] + ' 嗎？')) return; x = C.econ.expand(S, +v); if (x) C.ui.tip(x, 1); else { save(); C.ui.shut(); C.snd.play('lv'); C.ui.tip('擴建完成！店面現在是 ' + S.W + '×' + S.H); C.build.redraw(); look(); } }
    else if (a === 'rename') { x = $('#nm').value.replace(/\s+/g, ' ').trim().slice(0, F.nameMax); if (!x) return C.ui.tip('請輸入店名', 1); S.name = x; save(); C.ui.shut(); } else if (a === 'reset') { if (confirm('要清除這台裝置上的測試進度，重新開店嗎？')) { S = C.save.fresh((Date.now() ^ Math.random() * 1e9) >>> 0); C.ui.shut(); save(); C.app.S = S; C.ui.tip('已經重新開店'); } }
    else if (a === 'build') { if (C.build.on()) C.build.stop(); else C.build.start(S); look(); } else if (a === 'bend') { C.build.stop(); look(); } else if (a === 'bcat') C.build.cat(v); else if (a === 'pick') C.build.pick(v); else if (a === 'skin') C.build.skin(v); else if (a === 'turn') C.build.turn(); else if (a === 'drop') C.build.drop(); else if (a === 'put') C.build.put(); else if (a === 'store' || a === 'sell') C.build.act(a);
    else if (a === 'clear') { if (confirm('請店裡的客人先離開嗎？還沒完成的訂單會取消，已經開始做的食材不會退回。')) { M.clear(S); C.build.draw(); } } uiT = 1;
  }
  /* ---------- 場景操作：拖曳、縮放、點選 ---------- */
  function down(e) { P[e.pointerId] = [e.clientX, e.clientY]; if (Object.keys(P).length === 1) { moved = 0; hold = null; if (C.build.on() && C.build.holding()) { var g = C.build.state(), c = C.fu[g.k].wall ? C.view.wallCell(e.clientX, e.clientY) : null, q = c ? [c.x, c.y] : C.view.cell(e.clientX, e.clientY), s = C.fuSize(g.k, g.d); if (q[0] >= g.x - (c ? 0 : 1) && q[0] <= g.x + s[0] && q[1] >= g.y - (c ? 0 : 1) && q[1] <= g.y + s[1]) hold = 1; } } else { moved = 99; pinch = gap(); } try { $('#view').setPointerCapture(e.pointerId); } catch (x) { } }
  function gap() { var k = Object.keys(P); return Math.hypot(P[k[0]][0] - P[k[1]][0], P[k[0]][1] - P[k[1]][1]); }
  function drag(e) {
    var p = P[e.pointerId]; if (!p) return; var dx = e.clientX - p[0], dy = e.clientY - p[1], k = Object.keys(P); moved += Math.abs(dx) + Math.abs(dy); if (moved < 8) return; P[e.pointerId] = [e.clientX, e.clientY];
    if (k.length > 1) { var g = gap(), a = P[k[0]], b = P[k[1]]; C.view.pan(dx / 2, dy / 2); if (pinch > 10) C.view.zoomTo(C.view.zoom() * g / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = g; } else if (hold) C.build.move(e.clientX, e.clientY); else C.view.pan(dx, dy);
  }
  function up(e) { if (!P[e.pointerId]) return; delete P[e.pointerId]; if (moved >= 8 || e.type === 'pointercancel' || Object.keys(P).length) return; if (C.build.on()) return C.build.tap(e.clientX, e.clientY); var id = C.view.pick(e.clientX, e.clientY); if (!id || !doIt(id)) floor(e.clientX, e.clientY); }
  function look() { var r = D.body.classList.contains('fold-right') ? 0 : $('#right').offsetWidth, b = C.build.on() ? $('#build').offsetHeight + 6 : $('#bottom').offsetHeight + 10; C.view.fit({ t: $('#top').offsetHeight + 8, b: b, l: innerWidth > 700 ? 80 : 0, r: innerWidth > 1000 ? r : 0 }); }
  function bind() {
    D.addEventListener('click', click); D.addEventListener('input', function (e) { if (e.target.dataset.vol) C.snd.set(e.target.dataset.vol, +e.target.value); }); $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') C.ui.shut(); }); var v = $('#view'); v.addEventListener('pointerdown', down); v.addEventListener('pointermove', drag); v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); v.addEventListener('wheel', function (e) { e.preventDefault(); C.view.zoomTo(C.view.zoom() * (e.deltaY < 0 ? 1.12 : .89), e.clientX, e.clientY); }, { passive: false }); D.addEventListener('contextmenu', function (e) { e.preventDefault(); if (C.build.on()) C.build.turn(); });
    window.addEventListener('keydown', function (e) { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; var k = e.key.toLowerCase(); if (k === 'escape') { if (!$('#modal').hidden) C.ui.shut(); else if (C.build.holding()) C.build.drop(); else if (C.build.on()) { C.build.stop(); look(); } } else if (k === ' ' && S.day.st !== 'closed' && !C.build.on() && $('#modal').hidden) { e.preventDefault(); next(); } else if (k === 'r') C.build.turn(); else if (k === 'enter' && C.build.holding() && !e.target.closest('button')) C.build.put(); });
    window.addEventListener('pagehide', save); D.addEventListener('visibilitychange', function () { if (D.hidden) { save(); C.snd.music(false); } else if (S.day.st === 'open') C.snd.music(true); }); window.addEventListener('storage', function (e) { if (e.key === K + '_tab' && e.newValue && e.newValue !== tab) freeze('你在另一個分頁打開了咖啡館。同一時間只能在一個地方經營，避免進度互相蓋掉。'); }); var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(look, 150); });
  }
  /* ---------- 開始 ---------- */
  if (!window.Phaser) { $('#gateMsg').textContent = '遊戲程式下載失敗，請檢查網路後重新整理。'; return; }
  S = load(); write(K + '_tab', tab); var ch = qs.get('ch') || ''; if (!/^[a-z]{3,12}$/.test(ch)) ch = 'explorer';
  C.app = { S: S, save: save, look: look, doIt: doIt, next: next, start: start };
  C.view.boot(S, ch, function (miss) { if (miss.length > 8) { $('#gate').innerHTML = '<div><h1>圖片沒有載入成功</h1><p>有 ' + miss.length + ' 張圖片下載失敗。請檢查網路後再試一次；如果剛更新網站，請確認 cafe/img 資料夾也有上傳。</p><button class="b go" onclick="location.reload()">再試一次</button></div>'; return; } C.ui.init(S); $('#hud').hidden = false; C.ui.tick(S, false); bind(); look(); $('#gate').hidden = true; last = performance.now(); requestAnimationFrame(frame); if (S.day.st !== 'closed') C.ui.tip('繼續上次的營業'); away(); C.app.ready = true; });
})();
