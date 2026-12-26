/* 星語大陸：連線。自己的角色先在這裡預測，伺服器回覆後校正；別人和怪物只顯示伺服器給的位置。 */
(function () {
  'use strict';
  var A = window.AW, P = A.phys, room = null, L = null, hist = [], out = [], seq = 0, acc = 0, H = {}, err = { x: 0, y: 0 }, dead = false, ping = 0, pt = 0, tries = 0, tk = 0;
  var qs = new URLSearchParams(location.search), local = /^(localhost|127\.0\.0\.1|)$/.test(location.hostname), dev = local && qs.get('dev'), PX = [];
  function emit(k, v) { (H[k] || []).forEach(function (f) { f(v); }); } function on(k, f) { (H[k] = H[k] || []).push(f); }
  function session() { try { return JSON.parse(localStorage.getItem('zodiac_session') || 'null'); } catch (e) { return null; } }
  function api(action) { var s = session(), u = (window.ZODIAC_CLOUD || {}).url; if (!s || !s.token) return Promise.reject(new Error('請先回學院登入，再進入星語大陸。')); if (!u) return Promise.reject(new Error('星語大陸需要雲端模式。'));
    return fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, username: s.username, token: s.token }) }).then(function (r) { return r.json(); }, function () { throw new Error('網路不穩，連不上學院。'); }).then(function (j) { if (!j.success) throw new Error(/未知的動作/.test(j.message) ? '星語大陸還沒有開放。' : j.message || '現在不能進入。'); return j; });
  }
  function claim() { return dev ? Promise.reject(new Error('本機測試沒有學院獎勵。')) : api('awClaim'); }
  function ticket() { // 用學院的登入狀態換一張入場券；網頁這裡沒有任何金鑰
    if (dev) return Promise.resolve({ url: 'ws://127.0.0.1:' + (+qs.get('port') || 2567), ticket: 'dev:' + dev + ':' + (qs.get('ch') || 'explorer') }); return api('awTicket');
  }
  function enter(map, t) { return A.client.joinOrCreate('world', { ticket: t, map: map }); }
  function go(v) { // 換地圖（或上次離開時在別的地圖）：先離開，再用伺服器給的通行碼進入
    var my = ++tk, r = room; room = A.room = null; L = null; emit('wait', '正在前往' + A.maps[v.map].name + '…'); r.leave(); enter(v.map, v.ticket).then(function (n) { if (my !== tk) return n.leave(); bind(n); }).catch(function () { if (my === tk) emit('fail', '傳送沒有完成，請再試一次。'); });
  }
  function join() {
    var my = ++tk; emit('wait', '正在前往星語大陸…'); var slow = setTimeout(function () { if (my === tk && !room) emit('wait', '伺服器正在醒來，大約需要 1 分鐘…'); }, 6000);
    ticket().then(function (t) { if (my !== tk) return; A.client = new Colyseus.Client(t.url); return enter('star-forest', t.ticket); }).then(function (r) { if (!r) return; if (my !== tk) return r.leave(); bind(r); tries = 0; })
      .catch(function (e) { if (my === tk) emit('fail', e && e.message && !/fetch|network|offline|^\[object/i.test(e.message) ? e.message : '連不上遊戲伺服器，請稍後再試。'); }).then(function () { clearTimeout(slow); });
  }
  function bind(r) {
    room = r; A.room = r; PX = []; r.onMessage('hi', function (h) { if (room !== r) return; A.map = A.maps[h.map]; L = P.unpack(h.b); seq = h.seq; hist = []; out = []; err.x = err.y = 0; dead = false; emit('hi', h); }); r.onMessage('s', function (a) { if (room === r) server(a); }); r.onMessage('go', function (v) { if (room === r) go(v); }); r.onMessage('me', function (m) { if (room !== r) return; dead = m.dead >= 0; emit('me', m); });
    ['bag', 'fx', 'cd', 'tip', 'q', 'm', 'team', 'inv', 'ann', 'chatm'].forEach(function (k) { r.onMessage(k, function (v) { if (room === r) emit(k, v); }); }); r.onMessage('t', function (n) { ping = Math.round(performance.now() - n); });
    r.onStateChange(function () { var t = performance.now(), s = { t: t, p: {}, m: {} }; r.state.players.forEach(function (v, k) { s.p[k] = [v.x, v.y]; }); r.state.mobs.forEach(function (v, k) { s.m[k] = [v.x, v.y]; }); PX.push(s); while (PX.length > 12) PX.shift(); });
    r.onError(function () { }); if (r.onDrop) r.onDrop(function () { emit('drop'); }); if (r.onReconnect) r.onReconnect(function () { emit('back'); }); r.onLeave(function (code) { if (room !== r) return; room = A.room = null; L = null; emit('fail', code === 4409 ? '這個帳號在別的地方進入了星語大陸。' : code === 4410 ? '老師請你先離開星語大陸。' : '和伺服器斷線了。'); });
  }
  function server(a) { // [最後處理的按鍵編號, 角色狀態…]：從伺服器的狀態重跑還沒確認的按鍵
    if (!L) return; var ox = L.x + err.x, oy = L.y + err.y, ack = a[0]; while (hist.length && hist[0][0] <= ack) hist.shift(); P.unpack(a.slice(1), L); if (!dead) hist.forEach(function (h) { P.step(L, h[1], A.map); });
    err.x = ox - L.x; err.y = oy - L.y; if (Math.abs(err.x) > 130 || Math.abs(err.y) > 130) err.x = err.y = 0; A.fix = Math.max(A.fix || 0, Math.hypot(err.x, err.y));
  }
  function frame(dt, keys) {
    if (!room || !L) return; acc = Math.min(acc + dt, 200); while (acc >= 1000 * P.DT) { acc -= 1000 * P.DT; seq++; if (!dead) P.step(L, keys, A.map); hist.push([seq, keys]); out.push(keys); if (hist.length > 180) hist.shift(); if (out.length >= 3) { send('i', [seq].concat(out)); out = []; } }
    var k = Math.pow(.0005, dt / 1000); err.x *= k; err.y *= k; if ((pt += dt) > 2000) { pt = 0; send('t', performance.now()); }
  }
  function send(k, v) { try { if (room && room.connection.isOpen) room.send(k, v); } catch (e) { } }
  function pos(kind, id) { // 畫 110 毫秒前的位置，兩份資料之間平滑移動
    var t = performance.now() - 110, i = PX.length - 1; if (i < 0) return null; while (i > 0 && PX[i].t > t) i--; var a = PX[i][kind][id], n = PX[i + 1], b = n && n[kind][id]; if (!a) return b || (PX[PX.length - 1][kind][id] || null); if (!b || Math.abs(b[0] - a[0]) > 200 || Math.abs(b[1] - a[1]) > 200) return a; var q = Math.max(0, Math.min(1, (t - PX[i].t) / (n.t - PX[i].t || 1))); return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
  }
  A.net = { claim: claim, on: on, join: join, frame: frame, send: send, pos: pos, me: function () { return L && { x: L.x + err.x, y: L.y + err.y, b: L }; }, ping: function () { return ping; }, leave: function () { tk++; var r = room; room = A.room = null; L = null; if (r) return r.leave(); return Promise.resolve(); }, dev: dev };
  window.addEventListener('pagehide', function () { if (room) room.leave(); });
})();
