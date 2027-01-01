/* 合作經營的連線和畫面。店主的裝置照常營業（規則都在店主這邊算），每秒把「走到第幾步、這段時間做了什麼」送到 Firebase；
 * 其他人先拿到整間店的副本，再照同樣的順序重做，所以看到的是同一間店。想做事時送出請求，由店主的裝置決定；
 * 搶工作用 claim/工作：資料庫只讓第一個人寫入。角色和房間由 GAS/星語咖啡館.gs 管理。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, Q = F.coop, K = C.coop, L = C.cloud, N = C.arena.net, D = document, KEY = 'cafe_coop_';
  var hub = null, err = '', busy = false, off_ = false, type = 'private', R = null, H = null, G = null, up = true, ch = 'explorer', mine = {}, tried = false;
  function $(s) { return D.querySelector(s); } function esc(s) { return C.ui.esc(s); }
  function show() { if (C.ui.open() === 'friend') C.ui.show('friend'); }
  function no() { return !L.on() ? '合作經營要登入帳號、連上雲端才能使用。現在是本機測試。' : off_ ? '合作經營目前關閉中，老師開放後就能使用。' : ''; }
  function key() { try { return KEY + (JSON.parse(localStorage.getItem('zodiac_session') || '{}').username || ''); } catch (e) { return KEY; } }
  function note(v) { try { if (v) localStorage.setItem(key(), v); else localStorage.removeItem(key()); } catch (e) { } } function noted() { try { return localStorage.getItem(key()) || ''; } catch (e) { return ''; } }
  function ref(p) { return N.db().ref(N.root() + '/rooms/' + R.id + (p ? '/' + p : '')); } function me() { return N.me(); } function TS() { return window.firebase.database.ServerValue.TIMESTAMP; }
  function on(p, ev, fn, bad) { var r = R, q = ref(p), f = q.on(ev, function (s) { if (R === r) fn(s); }, function () { if (R === r && bad) bad(); }); r.off.push(function () { q.off(ev, f); }); return r.off[r.off.length - 1]; }
  function role(u) { return R && R.P && R.P[u] ? R.P[u].role : ''; } function name(u) { return R && R.P && R.P[u] ? R.P[u].n : ''; }
  function quiet() { }
  /* ---------- 進出房間 ---------- */
  function seat() { // 連線標記：斷線時自動清掉，並留下離線時間
    var r = R, c = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), P = 'players/' + me() + '/', old = r.cid; r.cid = c; if (old) ref(P + 'conn/' + old).remove().catch(quiet);
    ref(P + 'off').onDisconnect().set(TS()).catch(quiet); ref(P + 'conn/' + c).onDisconnect().remove().then(function () { if (R !== r || r.cid !== c) return; ref(P + 'conn/' + c).set(TS()).catch(quiet); ref(P + 'off').remove().catch(quiet); ref(P + 'ch').set(ch).catch(quiet); }).catch(quiet);
  }
  function enter(id) {
    out(); R = { id: id, off: [], meta: null, P: null, claim: {}, tk: null }; var bad = function () { gone(R.meta ? '你已經離開這個合作房間' : '沒辦法進入房間：安全規則還沒有更新，請通知老師。'); };
    on('meta', 'value', function (s) { var m = s.val(); if (!m) return gone('合作經營結束了'); R.meta = m; go(); }, bad); on('players', 'value', function (s) { R.P = s.val() || {}; go(); }, bad);
    var c = N.db().ref('.info/connected'), f = c.on('value', function (s) { up = s.val() === true; if (!R) return; if (up) { seat(); if (H) H.fresh = 1; } }); R.off.push(function () { c.off('value', f); }); note(id);
  }
  function go() { // 房間和成員都讀到了，才決定自己是店主還是幫手
    if (!R.meta || !R.P) return; if (!R.P[me()] || R.P[me()].no === undefined) return gone('你已經離開這個合作房間'); if (!R.on) { R.on = 1; on('co/claim', 'value', function (s) { R.claim = s.val() || {}; if (H) take(); }); if (R.meta.host === me()) host(); else guest(); } pill(); show(); if (G) bar();
  }
  function out() { // 只收拾這台裝置，不通知雲端
    if (!R) return; var r = R, P = 'players/' + me() + '/'; r.off.forEach(function (f) { f(); }); try { if (r.cid) { ref(P + 'conn/' + r.cid).onDisconnect().cancel(); ref(P + 'conn/' + r.cid).remove().catch(quiet); } ref(P + 'off').onDisconnect().cancel(); } catch (e) { }
    if (H) { H = null; clean(); } R = null; mine = {}; pill(); if (G) { G = null; $('#visit').hidden = true; D.body.classList.remove('visiting', 'coop'); C.ui.shut(); C.app.visit(null); C.app.look(); }
  }
  function gone(t) { note(''); hub = null; out(); C.ui.tip(t); show(); }
  function clean() { C.app.S.workers.filter(function (w) { return w.u && !w.bye; }).forEach(function (w) { C.app.act('coleave', +w.id.slice(1)); }); } // 沒有開放合作時，店裡不該留著合作的人
  /* ---------- 店主 ---------- */
  function host() { H = { n: 0, v: 0, k: 0, q: [], ack: {}, del: {}, job: {}, hold: {}, t: 0, rt: 0, idle: 1, keep: Date.now(), sync: 0 }; on('co/req', 'child_added', function (s) { if (H) want(s.key, s.val() || {}); }); H.fresh = 1; }
  function lean() { var S = C.app.S, s = Object.assign({}, S, { led: [], hist: [], cal: {} }, S.rev ? { rev: [] } : {}); return JSON.stringify(s); } // 帳目和報表不送出去
  function sum(S) { return S.rng + '.' + S.coin + '.' + S.exp; } // 兩邊算的一不一樣
  function send(u) { Object.keys(H.ack).forEach(function (x) { u['ack/' + x] = H.ack[x]; }); Object.keys(H.del).forEach(function (x) { u[x] = null; }); H.ack = {}; H.del = {}; ref('co').update(u).catch(function () { if (H) H.fresh = 1; }); }
  function snap() { var u = { log: null }; H.v = Math.max(Date.now(), H.v + 1); H.k = 0; H.q = []; H.fresh = 0; H.base = H.n; u.snap = { v: H.v, n: H.n, s: lean() }; u.tick = { v: H.v, n: H.n, k: 0, h: sum(C.app.S) }; H.t = 0; send(u); }
  function flush() { var u = {}; H.q.forEach(function (s) { u['log/' + H.v + '/' + H.k++] = s; }); H.q = []; H.t = 0; u.tick = { v: H.v, n: H.n, k: H.k, h: sum(C.app.S) }; send(u); }
  function log(a) { if (H && !H.idle) H.q.push(JSON.stringify([H.n].concat(a))); }
  function step() { if (H) H.n++; }
  function tick(dt) { // 每一幀：整理成員，有動作就在 0.25 秒內送出，沒有就每秒報一次進度
    if (!H || !R || !R.on) return; H.t += dt; H.rt += dt; if (H.rt > .4) { H.rt = 0; seats(); } if (!R.P || !up) return;
    var alone = !Object.keys(R.P).some(function (u) { return u !== me() && R.P[u].conn; }); if (alone) { H.idle = 1; H.q = []; if (Object.keys(H.del).length) send({}); return; } if (H.idle || H.fresh || H.n - H.base > Q.snap || H.k > Q.logs) { H.idle = 0; return snap(); } if (H.q.length && H.t > .25 || H.t > 1) flush();
    if (Date.now() - H.keep > 12e5) { H.keep = Date.now(); L.ask({ op: 'coopKeep', room: R.id }).catch(quiet); }
  }
  function seats() { // 線上的成員進店，離開或斷線一陣子的先出去
    var S = C.app.S, now = Date.now(); Object.keys(R.P).forEach(function (u) { if (u === me() || !R.P[u].conn) return; delete H.hold[u]; var w = K.of(S, u), i; if (w && !w.bye) return; if (w) return C.app.act('cojoin', +w.id.slice(1), u); for (i = 1; i < 4; i++) if (!S.workers.some(function (x) { return x.id === 'p' + i; })) { if (!C.app.act('cojoin', i, u)) C.ui.tip(name(u) + '來幫忙了'); return; } });
    S.workers.forEach(function (w) { if (!w.u || w.bye) return; var p = R.P[w.u]; if (p && p.conn) return; if (p && !H.hold[w.u]) { H.hold[w.u] = now; return; } if (!p || now - H.hold[w.u] > Q.away * 1000) C.app.act('coleave', +w.id.slice(1)); });
    pill(); Object.keys(H.job).forEach(function (j) { var k = j.replace('_', ':'); if (!S.jobs.some(function (x) { return x.key === k; })) { delete H.job[j]; H.del['claim/' + j] = 1; } }); take();
  }
  function tell(u, t, k) { H.ack[u] = { t: t, k: k, i: Date.now() + Math.random() }; H.t = Math.max(H.t, .2); }
  function take() { // 有人搶到工作：交給這個人；做不了就退回
    var S = C.app.S; Object.keys(R.claim).forEach(function (j) { if (H.job[j] || H.del['claim/' + j]) return; var u = R.claim[j].u, w = K.of(S, u), i = j.indexOf('_'), e; if (!w) { if (!R.P[u] || !R.P[u].conn) H.del['claim/' + j] = 1; return; } e = K.can(role(u), 'job') ? C.app.act('cojob', +w.id.slice(1), j.slice(0, i), j.slice(i + 1)) : '你的角色不能做這件事'; if (e === '正在和雲端同步，請稍等') return; if (e) { H.del['claim/' + j] = 1; tell(u, e, 'job'); } else H.job[j] = u; });
  }
  function want(id, q) { // 走動、進貨、菜單、擺放：先看角色，再用店主自己的動作做
    H.del['req/' + id] = 1; var S = C.app.S, u = q.u, w = K.of(S, u), k = q.k, a, e = '', n = w && +w.id.slice(1), c = S.coin; try { a = JSON.parse(q.a); } catch (x) { } if (k === 'snap') { H.fresh = 1; return; } if (k === 'sync') { if (Date.now() - H.sync > 1e4 && L.on()) { H.sync = Date.now(); L.flush(S); } return; } if (!w || w.bye || !Array.isArray(a) || !R.P[u]) return;
    if (!K.can(role(u), k) || k === 'sw' && a[0] !== 'disp' && a[0] !== 'shelf') e = '你的角色不能做這件事'; else if (k === 'go') { C.app.act('cogo', n, a[0], a[1]); return; } else if (k === 'buy' || k === 'stock') e = C.app.act(k === 'buy' ? 'cobuy' : 'costock', n, a[0]); else if (k === 'place' && !(typeof a[0] === 'string' && Object.prototype.hasOwnProperty.call(S.bag.fu, a[0]) && S.bag.fu[a[0]] > 0)) e = '只能擺放背包裡的家具，買家具要請店主'; else e = C.app.act.apply(null, [k].concat(a.slice(0, 4)));
    tell(u, e, k); if (!e) { C.app.save(); if (k === 'buy' || k === 'stock') C.ui.tip(name(u) + '用店裡的咖啡幣進貨 ' + (c - S.coin)); else C.ui.tip(name(u) + (k === 'menu' ? '調整了菜單' : /^sh/.test(k) ? '整理了貨架' : /^bake/.test(k) ? '在幫忙烘焙' : '調整了店裡的家具')); C.build.redraw(); }
  }
  /* ---------- 幫手 ---------- */
  function guest() { // 等第一份副本
    on('co/snap', 'value', function (s) { var v = s.val(); if (v && v.v) load(v); }); on('co/tick', 'value', function (s) { R.tk = s.val(); if (G && R.tk) { G.tk = R.tk; G.at = performance.now(); } }); on('co/ack/' + me(), 'value', function (s) { var a = s.val(), first = !R.acked; R.acked = 1; if (first || !a) return; if (a.t) C.ui.tip(a.t, 1); else if (a.k === 'buy' || a.k === 'stock') { C.snd.play('pay'); C.ui.tip(a.k === 'buy' ? '食材已經放進店裡的背包' : '商品已經放進成品倉庫'); } else C.snd.play('put'); });
    var tm = setInterval(bar, 1000); R.off.push(function () { clearInterval(tm); }); D.body.classList.add('visiting', 'coop'); $('#visit').hidden = false; C.ui.shut();
  }
  function load(v) {
    var S; try { S = C.save.load(v.s); } catch (e) { return gone('合作的店讀不出來：' + e.message); } var g = G; if (g && g.un) g.un(); G = g || { co: 1, base: null, got: '', pay: 0 }; G.S = S; G.v = v.v; G.steps = v.n; G.to = v.n; G.L = []; G.i = 0; G.tk = R.tk && R.tk.v === v.v ? R.tk : null; G.acc = 0; G.at = performance.now(); var u = v.v;
    G.un = on('co/log/' + u, 'child_added', function (s) { if (G && G.v === u) try { G.L[+s.key] = JSON.parse(s.val()); } catch (e) { } });
    if (!g) { G.S0 = S.co && S.co[me()] || 0; C.app.visit(G); bar(); C.app.look(); C.ui.tip('開始合作！' + (role(me()) === 'guest' ? '你是訪客，可以逛逛、買料理。' : '點客人、髒桌子或訂單來幫忙。')); } else C.app.visit(G);
  }
  function replay() { // 執行到目前這一步為止的動作；回傳 false＝漏掉了
    var x; while ((x = G.L[G.i])) { if (x[0] > G.steps) return true; if (x[0] < G.steps) return false; C.act(G.S, x.slice(1)); G.i++; G.dirty = 1; } return true;
  }
  function lost() { var t = performance.now(); if (t - (G.ask || -1e9) < 5000) return; G.ask = t; req('snap', []); }
  function run(dt) { // 每一幀：追到店主的進度。落後一點就稍微加快，落後很多就直接補上
    if (!G) return; var t = G.tk, S = G.S, lim = 400; if (t && t.v === G.v && G.L.length >= t.k) { if (t.n > G.to) G.to = t.n; } if (!replay()) return lost(); var b = G.to - G.steps; G.acc += dt * (b > 40 ? 40 : b > 18 ? 1.6 : b > 12 ? 1.15 : 1); if (G.acc > 40) G.acc = 40;
    while (G.acc >= F.tick && G.steps < G.to && lim--) { G.acc -= F.tick; C.sim.step(S); G.steps++; if (!replay()) return lost(); } if (G.steps >= G.to) G.acc = Math.min(G.acc, F.tick);
    if (t && t.v === G.v && t.h && G.steps === t.n && G.i === t.k && G.chk !== t) { G.chk = t; if (t.h !== sum(S)) lost(); } if (G.dirty) { G.dirty = 0; if (/^(dish|shop|bag|store|shelf)$/.test(C.ui.open())) C.ui.show(C.ui.open()); C.build.redraw(); }
  }
  function req(k, a) { ref('co/req').push().set({ u: me(), k: k, a: JSON.stringify(a), at: TS() }).catch(function () { if (R && k !== 'snap' && k !== 'sync') C.ui.tip('你的角色不能做這件事', 1); }); }
  var gt = 0; function ask(a) { // 幫手按下的動作
    var k = a[0], r = role(me()), t = performance.now(); if (!G || !R) return '合作已經結束'; if (k === 'hold') return ''; if (!up) return '連線中斷，正在重新連線'; if (!K.can(r, k)) return Q.roles[r] ? Q.roles[r] + '不能做這件事' : '現在不能這樣做';
    if (k === 'job') { var j = a[1] + '_' + a[2]; if (R.claim[j]) return R.claim[j].u === me() ? '已經在處理了' : name(R.claim[j].u) + '已經接了這件工作'; if (G.S.jobs.some(function (x) { return x.key === a[1] + ':' + a[2]; })) return '已經有人在處理了'; var q = Object.keys(R.claim).filter(function (x) { return R.claim[x].u === me(); }).length; if (q >= F.worker.queue) return '手上的工作太多了'; ref('co/claim/' + j).set({ u: me(), at: TS() }).catch(function () { C.ui.tip('慢了一步，已經有人接了這件工作', 1); }); return ''; }
    if (k === 'go') { if (t - gt < 250) return ''; gt = t; } else if (k === 'place' && !G.S.bag.fu[a[1]]) return '只能擺放背包裡的家具，買家具要請店主'; else if (k === 'buy') { var c = 0; Object.keys(a[1]).forEach(function (x) { c += C.ing[x].price * a[1][x]; }); if (c > K.left(G.S)) return '超過今天的進貨額度，還剩 ' + K.left(G.S); } else if (k === 'stock' && C.shop.bill(a[1]) > K.left(G.S)) return '超過今天的進貨額度，還剩 ' + K.left(G.S);
    req(k, a.slice(1)); return '';
  }
  function taken(id) { return !!R && Object.keys(R.claim).some(function (j) { return j.slice(j.indexOf('_') + 1) === id; }); }
  function self(S) { return G ? K.of(S, me()) : S.workers[0]; }
  function pay() { // 做滿件數：請店主先存檔，再請雲端核對
    var n = done(); if (n < Q.jobs || G.got || Date.now() - G.pay < 12000) return; G.pay = Date.now(); req('sync', []); var g = G, h = R.meta.host; setTimeout(function () { L.ask({ op: 'coopPay', to: h }).then(function (j) { if (j.wait) return; g.got = j.coin ? '領到 ' + j.coin + ' 咖啡幣，放在「好友 → 信箱」' : j.no; if (j.coin) { C.snd.play('lv'); C.town.dot(true); C.ui.tip('合作滿 ' + Q.jobs + ' 件，' + g.got); } }, quiet); }, 6000);
  }
  function done() { return Math.max(0, (G.S.co && G.S.co[me()] || 0) - G.S0); }
  /* ---------- 畫面 ---------- */
  function face(w) { var u = w.u || (G && !w.k ? R.meta.host : ''), p = R && R.P && R.P[u]; return !u || u === me() ? '' : p && /^[a-z]{3,12}$/.test(p.ch || '') ? p.ch : 'explorer'; } // 要畫成哪個角色；空字串＝自己
  function label(w) { if (!R || !R.on || w.k) return ''; var u = w.u || (G ? R.meta.host : me()); return R.P[u] ? (u === me() ? '★ ' : '') + R.P[u].n : ''; }
  function people() { return Object.keys(R.P).filter(function (u) { return R.P[u].no !== undefined; }).sort(function (a, b) { return R.P[a].no - R.P[b].no; }); }
  function pill() { var p = $('#copill'), n = R && R.on && H ? people().filter(function (u) { return R.P[u].conn; }).length : 0; p.hidden = !n; if (!n) return; C.ui.html(p, '<b>合作中</b> ' + n + ' 人'); var t = $('#top'); p.style.top = t.offsetTop + t.offsetHeight + 6 + 'px'; }
  function bar() {
    if (!R || !R.on || H) return; if (!G) { C.ui.html('#visit', '<header><button class="pill" data-a="co-leave"><b>‹</b>離開</button><div><b>' + esc(R.P[R.meta.host] ? R.P[R.meta.host].shop : '') + '</b><small>正在進入店裡…' + (R.P[R.meta.host] && R.P[R.meta.host].conn ? '' : '店主目前不在線上') + '</small></div></header>'); end(); return; }
    var S = G.S, h = R.P[R.meta.host] || {}, r = role(me()), n = done(), w = r === 'mate' || r === 'staff', st = !h.conn ? '店主斷線，等他回來（剩 ' + Math.max(0, Math.ceil(Q.hold - (N.now() - (h.off || N.now())) / 1000)) + ' 秒）' : performance.now() - G.at > 6000 ? '店主的店暫停中…' : S.day.st === 'open' ? '營業中・剩 ' + Math.floor((F.daySec - S.day.t) / 60) + ' 分鐘' : S.day.st === 'closing' ? '準備打烊' : '還沒營業，等店主開店';
    C.ui.html('#visit', '<header><button class="pill" data-a="co-leave"><b>‹</b>離開</button><div><b>' + esc(S.name) + '</b><small>' + st + '</small></div><button class="pill" data-a="panel" data-v="comates">' + Q.roles[r] + '・' + people().filter(function (u) { return R.P[u].conn; }).length + ' 人</button></header><footer><div class="hp">' + (w ? '<b>合作 ' + Math.min(n, G.got ? n : Q.jobs) + (G.got ? ' 件' : '／' + Q.jobs) + '</b><i class="bar"><u style="width:' + Math.min(100, n / Q.jobs * 100) + '%"></u></i><small>' + (G.got ? esc(G.got) : n < Q.jobs ? '做滿就有 ' + Q.coin + ' 咖啡幣' : '核對中，等店主的進度存好') + '</small>' : '<b>參觀中</b><small>可以走走、買料理。想幫忙請店主改權限</small>') + '</div><div class="bt">' + (w ? '<button class="b go" data-a="next"' + (S.day.st === 'closed' && !Object.keys(S.dirty).length && !S.spots.length ? ' disabled' : '') + '>做下一件</button>' : '') + (r === 'mate' ? '<button class="b" data-a="panel" data-v="shop">進貨</button>' + (C.store.ready() ? '<button class="b" data-a="panel" data-v="store">貨架</button>' : '') + '<button class="b" data-a="panel" data-v="dish">菜單</button><button class="b" data-a="build">擺放</button>' : '') + '<button class="b" data-a="tw-lite" data-v="' + R.meta.host + '">買料理</button></div></footer>'); end(); if (w) pay();
  }
  function end() { var h = R.P[R.meta.host]; if (h && h.conn) { R.bye = 0; return; } if (h && h.off > 0 && N.now() - h.off > Q.hold * 1000 && Date.now() - (R.bye || 0) > 8000) { R.bye = Date.now(); L.ask({ op: 'coopEnd', room: R.id }).catch(quiet); } }
  function load_(force) { if (busy || !force && hub) return; busy = true; err = ''; (N.db() ? L.ask({ op: 'coop' }) : N.link('coop')).then(function (j) { hub = j; if (j.room && !R) enter(j.room); else if (!j.room && !R) { note(''); clean(); } }, function (e) { err = e.message; if (!R) clean(); }).then(function () { busy = false; show(); }); }
  function where(u) { var S = G ? G.S : C.app.S, w = u === R.meta.host ? S.workers[0] : K.of(S, u); return w && C.land.floors(S).length ? '・' + (C.grid.floor(w.x) + 1) + 'F' : ''; } // 在幾樓
  function mates() { // 成員名單；店主可以改權限、移除
    var hst = !!H; return '<ul class="pl co">' + people().map(function (u) { var p = R.P[u], x = u === R.meta.host; return '<li class="' + (p.conn ? '' : 'gone') + '"><div><b>' + esc(p.n) + (u === me() ? '（我）' : '') + '</b><small>' + (p.conn ? '在線上' + where(u) : '斷線') + '・' + esc(p.shop) + '・Lv.' + p.lv + '</small></div>' + (hst && !x ? '<span class="rl">' + ['mate', 'staff', 'guest'].map(function (k) { return '<button class="chip' + (p.role === k ? ' on' : '') + '" data-a="co-role" data-v="' + u + '" data-n="' + k + '" aria-pressed="' + (p.role === k) + '">' + Q.roles[k] + '</button>'; }).join('') + '</span><button class="lk" data-a="co-kick" data-v="' + u + '">移除</button>' : '<i>' + (Q.roles[p.role] || '') + '</i>') + '</li>'; }).join('') + '</ul><p class="hint"><b>員工</b>：製作、送餐、收銀、清潔、搬貨補貨。<b>合夥人</b>：另外可以管理貨架和烘焙、進貨（每個營業日最多用店裡 ' + Q.buy + ' 咖啡幣）、調整菜單、擺放背包裡的家具。<b>訪客</b>：只能走走、買料理。買賣家具、買土地、蓋樓層、僱用只有店主可以做。</p>';
  }
  function view() { // 「好友 → 合作經營」的內容
    var m = no(); if (m) return { h: '<p class="hint">' + m + '</p>' }; if (R && R.on) return { h: '<p class="cd"><small>房間代碼</small><b>' + esc(R.meta.code) + '</b><small>' + (R.meta.type === 'public' ? '公開' : '私人') + '</small></p>' + mates(), f: '<button class="b" data-a="co-leave">' + (H ? '結束合作' : '離開') + '</button>' }; if (!hub && !err) load_(); if (!hub) return { h: err ? '<p class="no">' + esc(err) + '</p><button class="b" data-a="co-re">再試一次</button>' : '<p class="hint">連線中…</p>' };
    return { h: '<p class="hint">最多 4 個人一起顧同一間店。收入都是店主的；幫手做滿 ' + Q.jobs + ' 件可以得到 ' + Q.coin + ' 咖啡幣，每天最多 ' + Q.day + ' 間店。去幫忙的時候，自己的店會暫停。</p>' + (err ? '<p class="no">' + esc(err) + '</p>' : '') + '<h3>請別人來我的店</h3><div class="rq"><div class="tabs">' + [['private', '用代碼加入'], ['public', '公開']].map(function (x) { return '<button data-a="co-type" data-v="' + x[0] + '"' + (type === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><button class="b go" data-a="co-new">開放合作</button></div><h3>去別人的店幫忙 <button class="lk" data-a="co-re">重新整理</button></h3><div class="rq"><label class="fd"><span>房間代碼</span><input id="coc" maxlength="8" autocomplete="off" placeholder="6 個字"></label><button class="b" data-a="co-code">加入</button></div><div class="li tw">' + (hub.list.map(function (x) { return '<article><img src="' + A.ui.friend + '" alt=""><div><b>' + esc(x.shop) + '<em>Lv.' + x.lv + '</em>' + (x.f ? '<em class="fr">好友</em>' : '') + '</b><small>店主 ' + esc(x.host) + '・' + x.n + '／4 人</small></div><button class="b go" data-a="co-join" data-v="' + x.id + '">加入</button></article>'; }).join('') || '<p class="hint">現在沒有公開的合作房間。</p>') + '</div>' };
  }
  C.panels.comates = function () { return R && R.on ? { t: '合作的成員', h: mates(), c: '', sub: '' } : { t: '合作的成員', h: '<p class="hint">合作已經結束。</p>', c: '', sub: '' }; };
  /* ---------- 按鈕 ---------- */
  var lock = false; function run_(o, ok) { if (lock) return; lock = true; D.body.classList.add('wait'); L.ask(o).then(ok).catch(function (e) { C.ui.tip(e.message, 1); if (/已經關閉|不在這個房間/.test(e.message) && R) gone(e.message); }).then(function () { lock = false; D.body.classList.remove('wait'); show(); }); }
  function into(j) { err = ''; enter(j.room); }
  function click(a, v, b) {
    if (a === 'co-re') { load_(true); show(); } else if (a === 'co-type') { type = v; show(); } else if (a === 'co-open') C.ui.show('friend', 'coop'); else if (a === 'co-new') run_({ op: 'coopNew', type: type }, function (j) { into(j); C.ui.tip('把代碼告訴朋友，他就能進來幫忙'); }); else if (a === 'co-join') run_({ op: 'coopJoin', room: v }, into);
    else if (a === 'co-code') { var t = $('#coc').value.trim(); if (!t) return C.ui.tip('請輸入房間代碼', 1); run_({ op: 'coopJoin', code: t }, into); }
    else if (a === 'co-leave') { if (!R || H && !confirm('結束合作嗎？大家都會離開你的店。')) return; run_({ op: 'coopLeave', room: R.id }, function () { gone(H ? '合作結束了，辛苦大家' : '已經離開，回到自己的店'); }); }
    else if (a === 'co-role') run_({ op: 'coopRole', room: R.id, uid: v, role: b.dataset.n }, quiet); else if (a === 'co-kick') { if (confirm('要把「' + name(v) + '」移出嗎？移出後不能再用這個代碼回來。')) run_({ op: 'coopKick', room: R.id, uid: v }, quiet); }
  }
  C.co = {
    on: function () { return !!R; }, hosting: function () { return !!H; }, role: function () { return G ? role(me()) : 'host'; }, view: view, click: click, log: log, step: step, tick: tick, run: run, ask: ask, bar: bar, face: face, label: label, self: self, taken: taken, init: function (c) { ch = c; }, fresh: function () { if (H) H.fresh = 1; }, _g: function () { return G; }, _raw: req, // 底線開頭的只給自動測試看狀態
    inside: function () { return !!R; },
    halt: function () { if (!R) return; try { N.db().goOffline(); } catch (e) { } }, // 這一頁停下來了：讓其他人看到店主斷線
    opened: function (r) { off_ = r.coop === false; if (!R && !tried) { tried = true; if (noted() && !off_) load_(true); else clean(); } }
  };
})();
