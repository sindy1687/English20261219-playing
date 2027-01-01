/* 員工：應徵、僱用、上班休假、薪水、體力心情、升級。S.workers[0] 是玩家自己（沒有 k）；其餘是員工。
 * 員工欄位：k 職業、lv 等級、exp 做過的工作、n 總工作數、ab 能力、sp 腳程、en 體力、mood 心情、wage 日薪、duty 上班中、off 關掉的工作、sec 今天上班幾秒、owe 欠薪、rest 休息中、gift 哪一天領過獎金、lk＝1 規則 13 的新員工（圖是 an-職業b；沒有這一欄就是原本的員工）。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, P = F.staff, E = C.econ;
  function rnd(S) { var a = S.rng = (S.rng + 0x6D2B79F5) >>> 0, t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function list(S) { return S.workers.filter(function (w) { return w.k; }); }
  function get(S, id) { return list(S).filter(function (w) { return w.id === id; })[0]; }
  function max(S) { var n = 0; P.max.forEach(function (m) { if (S.lv >= m[0]) n = m[1]; }); return n; }
  function need(lv) { return lv >= P.maxLv ? 0 : Math.floor(P.expBase * Math.pow(lv, P.expPow)); }
  function pay(k, lv, ab) { return Math.round(C.job[k].wage * (1 + (lv - 1) * P.lvWage + (ab - 3) * P.abWage)); }
  /* 應徵者：每種職業兩位（原本的和新員工），每個營業日換一批 */
  function roll(S, k, lk) { var ab = P.ability[0] + Math.floor(rnd(S) * (P.ability[1] - P.ability[0] + 1)), used = S.workers.concat(S.hire || []).map(function (w) { return w && w.name; }), c, L = (lk ? C.staffName2 : C.staffName).filter(function (n) { return used.indexOf(n) < 0; }); c = { k: k, name: L[Math.floor(rnd(S) * L.length)] || (lk ? '新' : '') + C.job[k].name, ab: ab, sp: Math.round((P.speed[0] + rnd(S) * (P.speed[1] - P.speed[0])) * 100) / 100, wage: pay(k, 1, ab), fee: C.job[k].fee }; if (lk) c.lk = 1; return c; }
  function market(S) { S.hire = []; Object.keys(C.job).forEach(function (k) { S.hire.push(roll(S, k)); }); join(S); }
  function refresh(S) { if (!E.post(S, E.tx(S, 'ad'), 'staff', -P.refresh, '')) return '咖啡幣不夠'; S.day.s.other += P.refresh; market(S); return ''; }
  /* 新員工（規則 13）：每種職業多一位應徵者，lk＝1。舊存檔讀進來時補上，網頁和雲端算出來的人一樣 */
  function join(S) { if (F.crew && S.hire.length && !S.hire.some(function (c) { return c.lk; })) Object.keys(C.job).forEach(function (k) { S.hire.push(roll(S, k, 1)); }); return S; }
  function look(w) { return w.k + (w.lk ? 'b' : ''); }
  function hire(S, k, name) { // name：玩家在畫面上看到的那一位，避免換人後誤按
    var c = S.hire.filter(function (x) { return x.k === k && x.name === name; })[0], e; if (!c) return '這位應徵者已經離開了'; if (S.lv < C.job[k].lv) return C.job[k].lv + ' 級才能僱用' + C.job[k].name; if (list(S).length >= max(S)) return '員工已經滿了，升級後可以僱用更多';
    if (!E.post(S, E.tx(S, 'hire'), 'staff', -c.fee, k)) return '咖啡幣不夠'; S.day.s.other += c.fee; e = C.grid.entry(S);
    S.workers.push({ id: 'w' + (++S.seq), k: k, name: c.name, lv: 1, exp: 0, n: 0, ab: c.ab, sp: c.sp, wage: c.wage, en: 100, mood: P.mood.start, duty: 1, off: {}, sec: 0, owe: 0, rest: 0, gift: -1, think: 0, x: e[0], y: e[1], d: 0, p: [], st: 'idle', t: 0, job: '', carry: '' }); if (c.lk) S.workers[S.workers.length - 1].lk = 1;
    S.hire[S.hire.indexOf(c)] = roll(S, k, c.lk); S.tot.hire = (S.tot.hire || 0) + 1; return '';
  }
  function due(w) { return Math.round(w.wage * Math.min(1, w.sec / F.daySec)); } // 今天到目前為止的薪水
  function plan(S) { return list(S).reduce(function (s, w) { return s + w.owe + (w.duty ? w.wage : due(w)); }, 0); } // 今天打烊時大約要付多少
  function owed(S) { return list(S).reduce(function (s, w) { return s + w.owe; }, 0); }
  function fire(S, id) { // 先付清欠薪和今天的薪水才能離職
    var w = get(S, id); if (!w) return '找不到這位員工'; if (w.job) return '等手上的工作做完再說'; var d = due(w), a = d + w.owe; if (a && !E.post(S, E.tx(S, 'bye'), 'wage', -a, w.k)) return '要先付清薪水 ' + a + ' 咖啡幣'; S.day.s.wage += d; S.workers.splice(S.workers.indexOf(w), 1); C.hy.unown(S, id); C.pass.purge(S); return '';
  }
  function duty(S, id, on) { var w = get(S, id); if (!w) return '找不到這位員工'; if (on && w.owe) return '要先補發欠薪'; w.duty = on ? 1 : 0; if (on && !w.job) { var e = C.grid.entry(S); w.x = e[0]; w.y = e[1]; w.p = []; w.tx = null; w.rest = 0; } return ''; }
  function task(S, id, t) { var w = get(S, id), L = w && C.job[w.k].can; if (!w || L.indexOf(t) < 0) return '這個職業不會做'; if (w.off[t]) delete w.off[t]; else { if (L.filter(function (x) { return !w.off[x]; }).length < 2) return '至少要留一項工作'; w.off[t] = 1; } return ''; }
  function bonus(S, id) { var w = get(S, id); if (!w) return '找不到這位員工'; if (w.gift === S.day.no) return '今天已經發過獎金了'; var v = Math.round(w.wage * P.bonus); if (!E.post(S, 'bonus-' + S.day.no + '-' + w.id, 'wage', -v, w.k)) return '咖啡幣不夠'; S.day.s.wage += v; w.gift = S.day.no; w.mood = clamp(w.mood + P.mood.bonus, 0, 100); return ''; }
  function settle(S, id) { var w = get(S, id); if (!w || !w.owe) return '沒有欠薪'; var v = w.owe; if (!E.post(S, E.tx(S, 'owe'), 'wage', -v, w.k)) return '咖啡幣不夠'; w.owe = 0; w.mood = clamp(w.mood - P.mood.owe / 2, 0, 100); return ''; }
  /* 打烊發薪：付不出來就記欠薪，下一個營業日罷工到補發為止 */
  function payday(S) {
    var boss = has(S, 'manager'), short = 0; list(S).forEach(function (w) { var v = due(w); w.sec = 0; w.rest = 0; w.en = 100; if (!v) return; S.day.s.wage += v; if (E.post(S, 'wage-' + S.day.no + '-' + w.id, 'wage', -v, w.k)) w.mood = clamp(w.mood + P.mood.paid + (boss ? P.mood.boss : 0), 0, 100); else { w.owe += v; w.mood = clamp(w.mood + P.mood.owe, 0, 100); short += v; } }); return short;
  }
  function strike(w) { return !!(w.k && w.owe > 0); }
  function on(w) { return !w.k || !!w.duty && !strike(w); }
  function has(S, k) { return S.workers.some(function (w) { return w.k === k && on(w); }); }
  function moodFx(w) { return P.mood.slow + (P.mood.fast - P.mood.slow) * w.mood / 100; }
  function workFx(S, w) { return w.k ? (1 + (w.ab - 1) * P.abWork + (w.lv - 1) * P.lvWork) * moodFx(w) * (has(S, 'manager') ? P.boss : 1) : 1; } // 工作快幾倍
  function walkFx(S, w) { return w.k ? w.sp * moodFx(w) * (has(S, 'manager') ? P.boss : 1) : 1; }
  function did(S, w) { // 做完一件工作
    if (!w.k) return 0; w.n++; w.exp++; w.en = Math.max(0, w.en - P.drain); S.tot.help = (S.tot.help || 0) + 1; if (need(w.lv) && w.exp >= need(w.lv)) { w.exp -= need(w.lv); w.lv++; w.wage = pay(w.k, w.lv, w.ab); return w.lv; } return 0;
  }
  C.staff = { look: look, join: join, list: list, get: get, max: max, need: need, pay: pay, market: market, refresh: refresh, hire: hire, due: due, plan: plan, owed: owed, fire: fire, duty: duty, task: task, bonus: bonus, settle: settle, payday: payday, strike: strike, on: on, has: has, workFx: workFx, walkFx: walkFx, did: did };
})(typeof window !== 'undefined' ? window : globalThis);
/* 工作區域（規則 16）：店主畫出區域，指定員工在哪裡接工作。只限制「接哪些工作」，不限制走路。沒有設定的員工＝全店工作，和以前一樣。
 * S.areas＝[{ id, n 名稱, c 顏色, r [[x, y, 寬, 長]…], p 重要程度（0 低、2 高；沒有＝普通）, t 這區不做的工作, z 從哪種分區地板帶入 }…]
 * 員工選填欄位：z1 主要區域、z2 備用區域、fx 固定設施、help＝0 不跨區支援、ord 工作順序。S.seen＝清潔、補貨這類工作從什麼時候開始等。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, E = C.econ, R = C.grid, W = C.staff, BAD = '不正確的動作';
  function has(o, k) { return !!o && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); }
  function int(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
  function get(S, id) { return id && (S.areas || []).filter(function (a) { return a.id === id; })[0]; }
  function item(S, id) { return R.get(S).id[id]; }
  function inn(a, x, y) { return a.r.some(function (z) { return x >= z[0] && y >= z[1] && x < z[0] + z[2] && y < z[1] + z[3]; }); }
  function over(a, it) { return it.k ? R.cells(it).some(function (c) { return inn(a, c[0], c[1]); }) : inn(a, it.x, it.y); } // 家具有一格在區域裡就算；髒污只有座標
  function fixed(S, w) { return (w.fx || []).filter(function (id) { return item(S, id); }); } // 收走的家具不算
  function custom(S, w) { return !!(F.area && w.k && (get(S, w.z1) || get(S, w.z2) || w.ord || w.fx && fixed(S, w).length)); }
  /* 這件工作對這位員工來說：0 自己的區域或固定設施、1 備用區域、2 別的區域、3 這一區規定不做 */
  function tier(S, w, t, it) { var a = get(S, w.z1), b = get(S, w.z2), f = fixed(S, w), no = 0; if (!a && !b && !f.length || it.id && f.indexOf(it.id) >= 0) return 0; if (a && over(a, it)) { if (!has(a.t, t)) return 0; no = 1; } if (b && over(b, it)) { if (!has(b.t, t)) return 1; no = 1; } return no ? 3 : 2; }
  function may(w, v, wait) { return v < 2 || v === 2 && w.help !== 0 && wait >= F.area.help; }
  function eqs(S, w, role, L, wait) { if (!w.k || !custom(S, w)) return L; var b = 9, T = L.map(function (q) { var v = tier(S, w, role, q); if (!may(w, v, wait)) v = 9; b = Math.min(b, v); return v; }); return b > 8 ? [] : L.filter(function (q, i) { return T[i] === b; }); } // 有自己區域的設備就不用別區的
  function order(w) { var c = C.job[w.k].can, o = (w.ord || []).filter(function (t) { return c.indexOf(t) >= 0; }); return o.concat(c.filter(function (t) { return o.indexOf(t) < 0; })); }
  function pri(S, it) { var v = 1; (S.areas || []).forEach(function (a) { if (a.p !== undefined && over(a, it)) v = a.p === 2 ? 2 : v === 2 ? 2 : 0; }); return v; }
  /* 工作在哪裡：送餐、清桌看桌子，製作看設備，收銀看收銀台，補貨看貨架 */
  function place(S, w, k, ref) {
    var o, g, c; if (k === 'serve') { o = S.orders[ref]; g = S.guests.filter(function (x) { return x.id === (o ? o.g : ref); })[0]; c = g && item(S, g.seat); return c && (R.tableOf(S, c) || c); }
    if (k === 'pay') { g = S.guests.filter(function (x) { return x.id === ref; })[0]; return g && item(S, g.ready || S.regOf[g.id]); } if (k === 'batch') return item(S, ref.split('/')[0]); if (k === 'sweep') return S.spots.filter(function (s) { return s.id === ref; }).map(function (s) { return { x: s.x, y: s.y }; })[0];
    if (k === 'tray') { g = S.shop.bake.filter(function (b) { return b.id === ref; })[0]; c = g && C.shop.rackOf(S, w, g.dish); return c ? item(S, c[0]) : g && item(S, g.eq); } return item(S, ref.replace(/-[sa]$/, ''));
  }
  function wait(S, k, ref) { // 等了幾秒。訂單和客人本來就有記；髒桌、髒污、補貨第一次被看到時開始算
    var o = S.orders[ref], g, q, s, n; if (k === 'cook' && o) return S.now - o.t; if (k === 'serve' && o) return S.now - (o.r || S.now); if (k === 'pay' || k === 'serve') { g = S.guests.filter(function (x) { return x.id === ref; })[0]; return g ? g.t : 0; }
    q = k + ':' + ref; S.seen = S.seen || {}; s = S.seen[q]; n = Math.round(S.now * 10) / 10; if (!s || n - s[1] > 15) S.seen[q] = [n, n]; else s[1] = n; return n - S.seen[q][0];
  }
  function did(S, id) { if (!S.seen || !id) return; var j = S.jobs.filter(function (x) { return x.id === id; })[0]; if (j) delete S.seen[j.key]; if (!Object.keys(S.seen).length) delete S.seen; }
  /* 找工作：先看自己的區域，再看備用區域，最後才是別區；同一層照工作順序，每等 10 秒往前一格 */
  function scan(S, w, can, each, off, take) {
    var L = [], A = F.area, x = Math.round(w.x), y = Math.round(w.y), i, K; order(w).forEach(function (t, n) {
      if (w.off[t]) return; each(t, function (k, ref, p) { if (off(k + ':' + ref)) return; var s = wait(S, k, ref), it, v; if (k === 'cook') { it = C.pass.at(S, ref) || C.area.eqs(S, w, t, freeOf(S, t), s)[0]; if (!it) return; } else it = place(S, w, k, ref); if (!it) return; v = tier(S, w, t, it); if (k === 'serve' && S.orders[ref] && S.orders[ref].wt === w.id) v = 0; if (!may(w, v, s)) return; L.push([v, n - Math.floor(s / A.age) + 1 - pri(S, it) - (k === 'serve' && S.orders[ref] && S.orders[ref].pri ? 20 : 0), p, Math.abs(it.x - x) + Math.abs(it.y - y), L.length, k, ref]); });
    });
    L.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3] || a[4] - b[4]; }); for (i = 0; i < L.length && i < 8; i++) if (take(L[i][5], L[i][6])) break;
    if (S.seen && (K = Object.keys(S.seen)).length > 60) K.forEach(function (q) { if (S.now - S.seen[q][1] > 15) delete S.seen[q]; });
  }
  function freeOf(S, r) { return R.role(S, r).filter(function (q) { return !S.eq[q.id] && !S.jobs.some(function (x) { return x.by && x.eq === q.id; }); }); }
  /* 沒事做的時候站在自己的區域或固定設施旁邊；找不到位置就照原本的 */
  var HOME = { chef: ['stove', 'oven'], barista: ['bar'], cashier: ['register'] };
  function home(S, w, avoid) {
    var a = get(S, w.z1), f = fixed(S, w), L; if (!F.area || !a && !f.length) return null; L = W.list(S).filter(function (q) { return W.on(q) && q.z1 === w.z1 && (q.fx || []).join() === (w.fx || []).join(); }); var i = L.indexOf(w); return R.memo(S, 'az' + w.k + i + '/' + (a ? JSON.stringify(a.r) : '') + '/' + f.join(), function () {
      var o = [], c = [], e = R.entry(S), m = R.dist(S, e[0], e[1]), av = avoid(S), q, x, y, put = function (it) { o = o.concat(C.fu[it.k].role === 'register' ? R.staffSpots(S, it).slice(0, 1) : R.spots(S, it)); }, near = f.map(function (id) { return item(S, id); });
      near.forEach(put); if (a && HOME[w.k]) HOME[w.k].forEach(function (r) { R.role(S, r).forEach(function (it) { if (over(a, it)) put(it); }); }); o = o.filter(function (p) { return m[p[1] * S.W + p[0]] >= 0; }); if ((HOME[w.k] || f.length) && i < o.length) return o[i];
      for (q = 0; q < m.length; q++) { x = q % S.W; y = Math.floor(q / S.W); if (m[q] > 1 && !av[q] && (!a || inn(a, x, y)) && !R.role(S, 'chair').some(function (s) { return Math.abs(s.x - x) + Math.abs(s.y - y) < 2; })) c.push([a ? 0 : Math.min.apply(null, near.map(function (it) { return Math.abs(it.x - x) + Math.abs(it.y - y); })), m[q], q]); }
      c.sort(function (p, n) { return p[0] - n[0] || p[1] - n[1] || p[2] - n[2]; }); if (!c.length) return null; q = c[Math.min(c.length - 1, i * 3)][2]; return [q % S.W, Math.floor(q / S.W)];
    });
  }
  /* ---------- 編輯區域 ---------- */
  function rect(S, z) { return Array.isArray(z) && z.length === 4 && E.rectOk(S, [''].concat(z)); }
  function name(t) { return typeof t === 'string' ? t.replace(/[<>&"'\s]+/g, ' ').trim().slice(0, F.area.name) : ''; }
  function fresh(S) { var n = 1, L = S.areas || []; while (L.some(function (a) { return a.n === '區域 ' + n; })) n++; return '區域 ' + n; }
  function color(S) { var u = F.area.color.map(function () { return 0; }), b = 0; (S.areas || []).forEach(function (a) { u[a.c]++; }); u.forEach(function (n, i) { if (n < u[b]) b = i; }); return b; } // 用得最少的顏色
  function edit(S, op, id, v, x) {
    var A = F.area, a, L, n; if (!A) return '雲端還沒更新，暫時不能使用'; L = S.areas || []; if (op === 'new') { if (L.length >= A.max) return '最多 ' + A.max + ' 個區域'; if (!rect(S, id)) return '這個範圍不能使用'; S.areas = L.concat([{ id: 'a' + (++S.seq), n: fresh(S), c: color(S), r: [id.slice()] }]); return ''; }
    if (op === 'zones') return zones(S); a = get(S, id); if (!a) return '找不到這個區域';
    if (op === 'add') { if (!rect(S, v)) return '這個範圍不能使用'; n = a.r.filter(function (z) { return !(z[0] >= v[0] && z[1] >= v[1] && z[0] + z[2] <= v[0] + v[2] && z[1] + z[3] <= v[1] + v[3]); }); if (n.length >= A.rect) return '一個區域最多 ' + A.rect + ' 塊'; a.r = n.concat([v.slice()]); return ''; }
    if (op === 'cut') { if (!int(v) || !a.r[v]) return BAD; if (a.r.length < 2) return del(S, a); a.r.splice(v, 1); return ''; }
    if (op === 'name') { v = name(v); if (!v) return '請輸入區域名稱'; a.n = v; return ''; } if (op === 'color') { if (!int(v) || !A.color[v]) return BAD; a.c = v; return ''; } if (op === 'pri') { if (v !== 0 && v !== 1 && v !== 2) return BAD; if (v === 1) delete a.p; else a.p = v; return ''; }
    if (op === 'task') { if (!has(C.task, v)) return BAD; a.t = a.t || {}; if (a.t[v]) delete a.t[v]; else a.t[v] = 1; if (!Object.keys(a.t).length) delete a.t; return ''; } if (op === 'del') return del(S, a);
    if (op === 'copy') { if (L.length >= A.max) return '最多 ' + A.max + ' 個區域'; var x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, b = JSON.parse(JSON.stringify(a)), d; a.r.forEach(function (z) { x0 = Math.min(x0, z[0]); y0 = Math.min(y0, z[1]); x1 = Math.max(x1, z[0] + z[2]); y1 = Math.max(y1, z[1] + z[3]); }); d = [[x1 - x0, 0], [0, y1 - y0], [x0 - x1, 0], [0, y0 - y1], [1, 0], [0, 1], [-1, 0], [0, -1], [0, 0]].map(function (m) { return a.r.map(function (z) { return [z[0] + m[0], z[1] + m[1], z[2], z[3]]; }); }).filter(function (r) { return r.every(function (z) { return rect(S, z); }); })[0]; if (!d) return '找不到地方可以複製'; b.id = 'a' + (++S.seq); b.r = d; b.n = (a.n.slice(0, A.name - 1)) + '2'; b.c = color(S); delete b.z; S.areas = L.concat([b]); return ''; }
    return BAD;
  }
  function del(S, a) { S.areas = S.areas.filter(function (q) { return q !== a; }); if (!S.areas.length) delete S.areas; W.list(S).forEach(function (w) { if (w.z1 === a.id) delete w.z1; if (w.z2 === a.id) delete w.z2; }); return ''; }
  var NAME = { kitchen: '廚房', depot: '倉庫', dine: '內用區', shop: '購物區', flower: '花店' };
  function zones(S) { // 從分區地板帶入；帶過的會更新範圍，不會重複
    var by = {}, n = 0, full = 0; (S.zones || []).forEach(function (z) { (by[z[0]] = by[z[0]] || []).push(z.slice(1)); }); if (!Object.keys(by).length) return '店裡還沒有鋪分區地板';
    Object.keys(by).forEach(function (k) { var L = S.areas || [], a = L.filter(function (q) { return q.z === k; })[0], r = by[k].slice(0, F.area.rect); if (a) { a.r = r; n++; } else if (L.length >= F.area.max) full = 1; else { S.areas = L.concat([{ id: 'a' + (++S.seq), n: NAME[k] || '區域', c: color(S), r: r, z: k }]); n++; } }); return n ? '' : full ? '最多 ' + F.area.max + ' 個區域' : BAD;
  }
  /* ---------- 設定員工 ---------- */
  function roleOk(w, it) { var f = C.fu[it.k], c = C.job[w.k].can, h = function (t) { return c.indexOf(t) >= 0; }; return f.shelf ? h('fill') || h('tray') : f.role === 'table' ? h('serve') || h('clean') : f.role === 'register' ? h('pay') : f.role === 'wc' || f.role === 'basin' || f.role === 'bin' ? !!F.wc.hy && h('clean') : (f.role === 'oven' || f.role === 'bar' || f.role === 'stove') && h(f.role); }
  function crew(S, id, k, v) {
    var w = W.get(S, id), L, i, it; if (!F.area) return '雲端還沒更新，暫時不能使用'; if (!w) return '找不到這位員工';
    if (k === 'z1' || k === 'z2') { if (v === '') { delete w[k]; if (k === 'z1' && w.z2) { w.z1 = w.z2; delete w.z2; } return ''; } if (!get(S, v)) return '找不到這個區域'; if (k === 'z2' && !w.z1) return '先選主要區域'; if (k === 'z2' && w.z1 === v) return '和主要區域一樣'; if (k === 'z1' && w.z2 === v) delete w.z2; w[k] = v; return ''; }
    if (k === 'help') { if (v === 0) w.help = 0; else delete w.help; return ''; }
    if (k === 'fx') { it = typeof v === 'string' && item(S, v); L = fixed(S, w); i = L.indexOf(v); if (i >= 0) L.splice(i, 1); else { if (!it) return '找不到這件家具'; if (!roleOk(w, it)) return C.job[w.k].name + '用不到這件家具'; if (L.length >= F.area.fx) return '最多指定 ' + F.area.fx + ' 件'; L.push(v); } if (L.length) w.fx = L; else delete w.fx; return ''; }
    if (k === 'ord') { L = order(w); i = L.indexOf(v); if (i < 1) return i ? BAD : ''; L.splice(i, 1); L.splice(i - 1, 0, v); if (L.join() === C.job[w.k].can.join()) delete w.ord; else w.ord = L; return ''; }
    if (k === 'reset') { ['z1', 'z2', 'fx', 'ord', 'help'].forEach(function (q) { delete w[q]; }); return ''; } return BAD;
  }
  /* 設定之後沒有人負責的工作：[[區域名稱, 工作, 1＝只有跨區支援的人會去]…]。只提醒「店裡有人會做，但是沒有人可以去」的情況 */
  function gaps(S) {
    var L = W.list(S).filter(function (w) { return w.duty; }), o = [], seen = {}; if (!F.area || !L.some(function (w) { return custom(S, w); })) return o;
    S.items.forEach(function (it) { var f = C.fu[it.k], T = f.shelf ? ['fill'] : f.role === 'table' ? ['serve', 'clean'] : f.role === 'register' ? ['pay'] : F.wc.hy && (f.role === 'wc' || f.role === 'basin') ? ['clean'] : f.role === 'oven' || f.role === 'bar' || f.role === 'stove' ? [f.role] : []; T.forEach(function (t) { var can = L.filter(function (w) { return C.job[w.k].can.indexOf(t) >= 0 && !w.off[t]; }); if (!can.length || can.some(function (w) { return !custom(S, w) || tier(S, w, t, it) < 2; })) return; var far = can.some(function (w) { return may(w, tier(S, w, t, it), 1e9); }) ? 1 : 0; var a = (S.areas || []).filter(function (q) { return over(q, it); })[0], n = a ? a.n : '沒有畫區域的地方'; if (!seen[n + t]) { seen[n + t] = 1; o.push([n, C.task[t], far]); } }); }); return o;
  }
  /* 讀檔：看不懂的區域和設定不要，不影響其他資料 */
  function fit(S) {
    if (S.areas) { var ids = {}; S.areas = (Array.isArray(S.areas) ? S.areas : []).filter(function (a) { if (!a || typeof a.id !== 'string' || ids[a.id] || !Array.isArray(a.r)) return false; a.r = a.r.filter(function (z) { return rect(S, z); }).slice(0, 6); if (!a.r.length) return false; ids[a.id] = 1; a.n = name(a.n) || '區域'; if (!int(a.c) || a.c < 0 || a.c > 7) a.c = 0; if (a.p !== 0 && a.p !== 2) delete a.p; if (a.t && typeof a.t !== 'object') delete a.t; return true; }).slice(0, 12); if (!S.areas.length) delete S.areas; }
    if (S.seen && typeof S.seen !== 'object') delete S.seen; W.list(S).forEach(function (w) { ['z1', 'z2'].forEach(function (k) { if (w[k] !== undefined && !get(S, w[k])) delete w[k]; }); ['fx', 'ord'].forEach(function (k) { if (w[k] !== undefined && !(Array.isArray(w[k]) && w[k].length && w[k].every(function (q) { return typeof q === 'string'; }))) delete w[k]; }); if (w.help !== undefined && w.help !== 0) delete w.help; });
  }
  C.area = { get: get, inn: inn, over: over, fixed: fixed, custom: custom, tier: tier, may: may, eqs: eqs, order: order, scan: scan, did: did, home: home, edit: edit, crew: crew, gaps: gaps, fit: fit, roleOk: roleOk };
})(typeof window !== 'undefined' ? window : globalThis);
