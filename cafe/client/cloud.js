/* 雲端存檔。網頁照常自己模擬，同時記下「第幾步做了什麼」；每隔幾分鐘送一批，由 GAS/星語咖啡館.gs 重算並存檔。
 * 還沒送到的進度留在這台裝置（cafe_cloud_<帳號>），斷線、關掉網頁都會在下次補送；同一批重送不會算兩次。 */
(function () {
  'use strict';
  var C = window.CAFE, N = C.cfg.net, KEY = '', ses = null, on = false, sid = '', k = 0, oping = false, dt = 0, cur = null, out = null, busy = false, timer = 0, fails = 0, held = false, live = false, sync = 0, cb = {}, oid = '';
  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 12); }
  function now() { return Date.now() + dt; }
  function url() { return window.ZODIAC_CLOUD && window.ZODIAC_CLOUD.url || ''; }
  function body(o) { return JSON.stringify(Object.assign({ action: 'cafe', username: ses.username, token: ses.token }, o)); }
  function post(o) { // 失敗時 e.net＝連線問題（可以重送），否則是雲端拒絕
    var ac = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ac) ac.abort(); }, N.wait * 1000), net = function (m) { var e = new Error(m); e.net = 1; return e; };
    return fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body(o), signal: ac ? ac.signal : undefined }).then(function (r) { return r.json(); }).catch(function () { throw net('連不上雲端，請檢查網路。'); }).then(function (j) { clearTimeout(t); if (j && j.success) return j; var e = j && j.code === 'busy' ? net(j.message) : new Error(j && j.message || '雲端沒有正常回應'); e.code = j && j.code || (/未知的動作/.test(e.message) ? 'none' : ''); throw e; }, function (e) { clearTimeout(t); throw e; });
  }
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function keep() { if (!on && !held) return; try { localStorage.setItem(KEY, JSON.stringify({ sid: sid, out: out, cur: cur && (cur.n || cur.a.length) ? cur : null })); } catch (e) { cb.tip('這台裝置的儲存空間滿了，斷線時的進度可能無法保留', 1); } }
  /* 網頁已經有新家具、新料理，但雲端的規則還沒更新：先藏起來，免得買了之後被雲端退回 */
  function trim(rv) { C.rv = rv; if (rv < 53) C.cfg.back = 0; if (rv < 52) C.cfg.vip = 0; if (rv < 51) C.cfg.line = 0; if (rv < 50) C.cfg.bus = 0; if (rv < 49) C.cfg.news = 0; if (rv < 48) { C.cfg.soc = 0; if (C.cfg.mind) C.cfg.mind.key = 'mo'; } if (rv < 46) C.cfg.mind = 0; if (rv < 45) C.cfg.reg = 0; if (rv < 44) C.cfg.want = 0; if (rv < 43) C.cfg.daily = 0; if (rv < 41) C.cfg.crew2 = 0; if (rv < 40) C.cfg.slc = 0; if (rv < 39) C.cfg.stk = 0; if (rv < 38) C.cfg.bday = 0; if (rv < 37) C.cfg.stand = 0; if (rv < 36) { C.cfg.cake = 0; delete C.fu['table-icing'].role; delete C.fu['sc-wrap'].role; } if (rv < 35) { C.cfg.conv = 0; delete C.fu['sc-basket'].role; delete C.goodsType.hot; } if (rv < 34) C.cfg.rack = 0; if (rv < 33) C.cfg.dine = 0; if (rv < 32) C.cfg.rep = 0; if (rv < 31) C.cfg.biz = 0; if (rv < 30) C.cfg.recv = 0; if (rv < 29) C.cfg.pur = 0; if (rv < 28) C.cfg.tgt = 0; if (rv < 27) C.cfg.sw = 0; if (rv < 26) { C.cfg.ware = 0; C.cfg.supply = 0; C.task.clean = '清桌、洗手間'; } if (rv < 25 && C.cfg.pass) C.cfg.pass.two = 0; if (rv < 24) { C.cfg.wc.op = 0; ['buy', 'gift', 'keep'].forEach(function (k) { delete C.cfg.wc.sup[k].aroma; }); } if (rv < 23) { C.cfg.wc.sup = 0; C.cfg.swap = 0; } if (rv < 22) C.cfg.pass = 0; if (rv < 20) { C.cfg.wc.hy = 0; C.task.clean = '清桌'; } if (rv < 19) C.cfg.rev = 0; if (rv < 18) { C.cfg.more = 0; C.task.serve = '送餐'; } if (rv < 17) C.cfg.wc.line = 0; if (rv < 16) C.cfg.area = 0; if (rv < 15) C.cfg.queue = 0; if (rv < 13) C.cfg.crew = 0; if (rv < 12) C.cfg.tidy = 0; if (rv < 11) Object.keys(C.zones).forEach(function (q) { delete C.zones[q]; }); if (rv < 7) C.cfg.stages.forEach(function (s) { if (s.key === 'life') { s.dept = '禮品部'; s.tip = '禮盒展示櫃和魔法小物'; } }); [C.fu, C.dish, C.ing, C.skin, C.job, C.goods].forEach(function (L) { Object.keys(L).forEach(function (q) { if (L[q].nw > rv) delete L[q]; }); }); C.job.manager.can = C.job.manager.can.filter(function (t) { return t !== 'fill' || rv > 3; }); if (rv < 6) { C.cfg.shop.crowd = [[1, 14, 14]]; C.cfg.shop.wh = C.cfg.shop.wh.slice(0, 5); } if (rv < 5) ['chef', 'barista'].forEach(function (k) { C.job[k].can = C.job[k].can.filter(function (t) { return t !== 'batch' && t !== 'tray'; }); }); }
  function begin(S) { cur = { sid: sid, k: k + 1 + (out ? 1 : 0), n: 0, a: [], w: Math.floor(now()) }; S.wall = cur.w; }
  /* 進入或離開太久回來：補送 → 雲端算離線收益 → 拿到新的存檔 */
  function open(S) {
    if (S && cur) keep(); held = true; clearTimeout(timer); oid = oid || id(); var p = read() || {}, L = [p.out, p.cur].filter(Boolean);
    return post({ op: 'open', oid: oid, pend: L }).then(function (j) { trim(j.rv || 1); var s = C.save.load(j.state); sid = j.sid; k = 0; dt = j.now - Date.now(); live = !!j.live; out = null; busy = false; fails = 0; sync = Math.random() * N.every * .6; /* 全班同時進來時，之後的存檔時間會錯開 */ oid = ''; on = true; held = false; begin(s); keep(); return { S: s, off: j.off, lost: j.lost, built: j.built, made: j.made, mail: j.mail, street: j.street !== false, race: j.race !== false, coop: j.coop !== false }; });
  }
  function step() { cur.n++; }
  function log(L) { cur.a.push([cur.n].concat(L)); }
  function cut(S) { if (out || !cur || !cur.n && !cur.a.length) return; out = cur; out.h = C.hash(S); begin(S); keep(); }
  function send() {
    if (!out || busy || held || oping) return; busy = true; clearTimeout(timer); var mine = out;
    post({ op: 'sync', x: mine }).then(function (j) {
      busy = false; if (out !== mine || held) return; if (fails) cb.tip('已經重新連上雲端，進度都存好了'); fails = 0; out = null; k = mine.k;
      if (j.reject) { var s = C.save.load(j.state); cur = null; begin(s); keep(); cb.swap(s); return cb.tip('進度和雲端不一致，已經改用雲端的存檔', 1); }
      if (j.state) { var t = C.save.load(j.state); t.wall = cur.w; C.replay(t, cur.n, cur.a); cb.swap(t); } keep();
    }).catch(function (e) {
      busy = false; if (out !== mine || held) return; if (!e.net) { keep(); on = false; return cb.freeze(e.code === 'sid' || e.code === 'stop' ? e.message : e.message + '　還沒存到的進度留在這台裝置，重新進入時會補送。'); }
      if (fails++ === 1) cb.tip('連不上雲端，可以繼續玩，會自動重送', 1); timer = setTimeout(send, 1000 * Math.min(60, 5 * Math.pow(2, fails - 1)));
    });
  }
  function tick(S, sec) { if (!on || held) return; sync += sec; if (sync >= N.every && !oping) { sync = 0; cut(S); send(); } }
  function flush(S, bye) { // bye＝頁面要關了，用不等回應的方式送
    if (!on || held) return; cut(S); keep(); if (!bye) { sync = 0; return send(); } if (out && navigator.sendBeacon) try { navigator.sendBeacon(url(), new Blob([body({ op: 'sync', x: out })], { type: 'text/plain;charset=utf-8' })); } catch (e) { }
  }
  /* 商業街裡會改到自己存檔的動作：先把進度送完，再請雲端改；拿到新存檔後，把這段時間的動作接在後面重做 */
  function op(S, o) {
    if (!on || held) return Promise.reject(new Error('正在和雲端同步，請稍等')); if (oping) return Promise.reject(new Error('上一個動作還沒完成')); cut(S); send(); var t0 = Date.now(), n = 0, id_ = id();
    function wait() { return !out ? Promise.resolve() : !on || Date.now() - t0 > N.wait * 1000 ? Promise.reject(new Error('連不上雲端，請稍後再試')) : new Promise(function (r) { setTimeout(r, 120); }).then(wait); }
    function go() { return post(Object.assign({ sid: sid, oid: id_ }, o)).catch(function (e) { if (e.net && ++n < 4) return new Promise(function (r) { setTimeout(r, 1500 * n); }).then(go); throw e; }); } // 重送用同一個編號，雲端只做一次
    return wait().then(function () { if (oping) throw new Error('上一個動作還沒完成'); oping = true; return go(); }).then(function (j) { oping = false; if (held || !cur) return j.r; var s = C.save.load(j.state); s.wall = cur.w; C.replay(s, cur.n, cur.a); cb.swap(s); keep(); return j.r; }, function (e) { oping = false; if (e.code === 'sid' || e.code === 'stop') { keep(); on = false; cb.freeze(e.message); } throw e; });
  }
  C.cloud = {
    op: op, ask: post,
    init: function (s, h) { ses = s; cb = h; KEY = 'cafe_cloud_' + s.username; }, can: function (s) { return !!(url() && s && s.username && s.token && location.protocol !== 'file:'); }, open: open, quit: function () { on = false; held = false; }, step: step, log: log, tick: tick, flush: flush, keep: keep, now: now,
    reset: function () { return post({ op: 'reset' }).then(function () { on = false; held = true; try { localStorage.removeItem(KEY); } catch (e) { } }); },
    on: function () { return on; }, held: function () { return held; }, live: function () { return live; }, full: function () { return on && ((out ? out.n : 0) + (cur ? cur.n : 0)) * C.cfg.tick > N.max; }, // 太久沒送出去：先暫停，免得超過雲端能接受的時間
    state: function () { return !on ? '' : fails > 1 ? '連不上雲端，正在重試' : '雲端存檔'; }
  };
})();
