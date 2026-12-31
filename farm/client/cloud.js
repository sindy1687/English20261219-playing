/* 雲端存檔：網頁先照規則做出畫面，同時記下「什麼時候做了什麼」，停手約 5 秒送一批，兩批至少隔 45 秒；離開農場或切到別的程式會立刻送，由 GAS/星語農場.gs 重算並存檔。
 * 還沒送到的動作留在這台裝置（farm_cloud_<帳號>），斷線或關掉網頁，下次進入時補送；同一批重送不會算兩次。沒有動作就不連線。每批用掉 2 次 Apps Script 對外連線，每天 2 萬次和主存檔、咖啡館、公會共用，間隔不要改短（用量測試：tests/farm-load.check.cjs）。 */
(function () {
  'use strict';
  var F = window.FARM, R = F.R, WAIT = 25000, GAP = { idle: 5000, max: 30000, each: 45000 }, sent = 0, FULL = 350, KEY = '', ses = null, on = false, sid = '', n = 0, cur = [], out = null, busy = false, held = false, timer = 0, first = 0, fails = 0, dt = 0, live = false, cb = {}, oid = '';
  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 12); }
  function url() { return window.ZODIAC_CLOUD && window.ZODIAC_CLOUD.url || ''; }
  function body(o) { return JSON.stringify(Object.assign({ action: 'farm', username: ses.username, token: ses.token }, o)); }
  function post(o) { // 失敗時 e.net＝連線問題（可以重送），否則是雲端拒絕
    var ac = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ac) ac.abort(); }, WAIT), net = function (m) { var e = new Error(m); e.net = 1; return e; };
    return fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body(o), signal: ac ? ac.signal : undefined }).then(function (r) { return r.json(); }).catch(function () { throw net('連不上雲端，請檢查網路。'); }).then(function (j) { clearTimeout(t); if (j && j.success) return j; var e = !j || j.code === 'busy' ? net(j && j.message || '雲端沒有回應') : new Error(j.message || '雲端沒有正常回應'); e.code = j && j.code || (/未知的動作/.test(e.message) ? 'none' : ''); throw e; }, function (e) { clearTimeout(t); throw e; });
  }
  function clock(t) { var d = t - Date.now(); dt = Math.abs(d - dt) > 5000 ? d : Math.max(d, dt); } // 伺服器時間；回應在路上會晚一點，所以網頁的時間只會慢、不會快
  function now() { return Date.now() + dt; }
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function pend() { return [out, cur.length ? { sid: sid, n: n + (out ? 2 : 1), a: cur } : null].filter(Boolean); }
  function keep() { if (!sid) return; try { var L = pend(); if (L.length) localStorage.setItem(KEY, JSON.stringify(L)); else localStorage.removeItem(KEY); } catch (e) { cb.tip('這台裝置的儲存空間滿了，斷線時的動作可能無法保留', 1); } }
  function open() {
    held = true; clearTimeout(timer); oid = oid || id(); var L = read(); L = Array.isArray(L) ? L : [];
    return post({ op: 'open', oid: oid, pend: L }).then(function (j) { var S = R.load(j.state); dt = j.now - Date.now(); sid = j.sid; n = 0; cur = []; out = null; busy = false; fails = 0; oid = ''; live = !!j.live; on = true; held = false; keep(); return { S: S, lost: j.lost, made: j.made }; });
  }
  function plan() { clearTimeout(timer); var t = Date.now(); first = first || t; timer = setTimeout(send, Math.max(0, Math.min(GAP.idle, first + GAP.max - t), Math.min(GAP.each, sent + GAP.each - t))); }
  function log(t, a) { cur.push([t].concat(a)); keep(); if (!fails && !busy) plan(); show(); }
  function send() {
    if (!on || held || busy) return; if (!out) { if (!cur.length) return; out = { sid: sid, n: n + 1, a: cur }; cur = []; keep(); } busy = true; first = 0; sent = Date.now(); clearTimeout(timer); show(); var mine = out;
    post({ op: 'sync', x: mine }).then(function (j) {
      busy = false; if (out !== mine || !on) return; var S = R.load(j.state), bad = j.bad; clock(j.now); if (fails) cb.tip('已經重新連上雲端，進度都存好了'); fails = 0; n = mine.n; out = null; cur.forEach(function (a) { R.act(S, a.slice(1), a[0]); }); keep(); cb.swap(S); if (bad) cb.tip('有 ' + bad + ' 個動作雲端沒有採用，已經改用雲端的進度', 1); if (cur.length) plan(); show();
    }).catch(function (e) {
      busy = false; if (out !== mine || !on) return; if (!e.net) { on = false; keep(); return cb.freeze(e.message + (/^(sid|stop)$/.test(e.code) ? '' : '　還沒存到的動作留在這台裝置，重新進入時會補送。')); }
      if (fails++ === 1) cb.tip('連不上雲端，會自動重送', 1); timer = setTimeout(send, 1000 * Math.min(60, 4 * Math.pow(2, fails - 1))); show();
    });
  }
  function leave() { // 離開前把動作送完，最多等 5 秒；沒送到的會留在這台裝置
    if (!on || !out && !cur.length) return Promise.resolve(true); var t0 = Date.now(); fails = 0; send(); return new Promise(function (ok) { (function f() { if (!on || !out && !cur.length) return ok(true); if (Date.now() - t0 > 5000 || fails) return ok(false); if (!busy) send(); setTimeout(f, 100); })(); });
  }
  function bye() { keep(); if (!on || busy || !navigator.sendBeacon) return; if (!out && cur.length) { out = { sid: sid, n: n + 1, a: cur }; cur = []; keep(); } if (out) try { navigator.sendBeacon(url(), new Blob([body({ op: 'sync', x: out })], { type: 'text/plain;charset=utf-8' })); clearTimeout(timer); timer = setTimeout(send, 3000); } catch (e) { } } // 切到別的程式時也會送；回來後用同一個編號確認
  function state() { return !on ? '本機測試' : fails > 1 ? '連不上，重試中' : busy || out ? '儲存中…' : cur.length ? '稍後自動存檔' : '已存到雲端'; }
  function show() { if (cb.show) cb.show(); }
  F.cloud = { gap: GAP, init: function (s, h) { ses = s; cb = h; KEY = 'farm_cloud_' + s.username; }, can: function (s) { return !!(url() && s && s.username && s.token && location.protocol !== 'file:'); }, open: open, log: log, send: send, leave: leave, bye: bye, now: now, state: state, on: function () { return on; }, live: function () { return live; }, full: function () { return on && cur.length >= FULL; }, reset: function () { return post({ op: 'reset' }).then(function () { on = false; sid = ''; try { localStorage.removeItem(KEY); } catch (e) { } }); } };
})();
