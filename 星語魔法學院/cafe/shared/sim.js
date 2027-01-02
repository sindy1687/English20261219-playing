/* 營業模擬：客人、訂單、工作佇列、計時。S 全部是單純資料，可以直接存檔，也可以從中間繼續。
 * 訂單 st：new 等製作 → cook 製作中 → ready 做好了 → carry 端著 → served 用餐 → paid 完成；cancel 還沒做就取消、fail 做了但沒賣出。後三種是終點，只會進入一次。
 * 坐著加點（規則 18）：g.m＝這次來店的停留期限 end、最多幾份 mx、預算 bud、是不是會久坐 long；g.tab＝桌帳，吃完還沒付錢的訂單編號，離開前一次付清，每張訂單各自入帳。rest 坐著休息、call 等人來桌邊點餐（g.wd＝想點什麼）。g.id 每次來店都不同，就是這次來店的編號。
 * 客人 st：enter 進店、wait 等座位、seat 走向座位、think 點餐、food 等料理、eat 用餐、pay 結帳、review 評價、toilet 走向洗手間、wc 在裡面、basin 走向洗手台、wash 洗手、leave 離開、angry 不滿離開。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, E = C.econ, R = C.grid, W = C.staff, D_ = C.ware, END = { paid: 1, cancel: 1, fail: 1 }, EV = [];
  function ev(k, o) { EV.push([k, o]); }                                      // 給畫面用的事件（音效、飄字），不影響結果
  C.events = function () { var e = EV; EV = []; return e; };
  function rnd(S) { var a = S.rng = (S.rng + 0x6D2B79F5) >>> 0, t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function between(S, a) { return a[0] + rnd(S) * (a[1] - a[0]); }
  function pick(S, L, w) { var s = 0, r; L.forEach(function (x) { s += w(x); }); r = rnd(S) * s; for (var i = 0; i < L.length; i++) { r -= w(L[i]); if (r < 0) return L[i]; } return L[L.length - 1]; }
  function G_(S, id) { return S.guests.filter(function (g) { return g.id === id; })[0]; }
  function item(S, id) { return R.get(S).id[id]; }

  /* ---------- 顧客意見（規則 19）：只記錄真的發生過的事，不改滿意度，也不用亂數，所以營業結果和沒有這個功能時完全一樣 ----------
   * g.ev＝這次來店遇到的事 [[代號, 地點（家具編號）, 秒數或商品]…]，每種最多一次；g.rs＝已付款的滿意度總和 s、次數 n、餐點 i。
   * 代號 好：q 品質好、f 上菜快、d 布置漂亮、r 加點有人服務。不好：w 等餐久、p 排隊久、s 等座位、c 沒人來點餐、o 賣完、k 缺貨、m 髒亂、t 洗手間排太久、x 沒買東西就走。
   * 洗手間（規則 24）：n 很乾淨；b 有點髒、h 很髒、e 沒有衛生紙、l 沒有洗手乳、a 有異味。
   * 自助（規則 34）：v 種類豐富、u 自助很方便；g 包裝好漂亮；z 想坐下吃但找不到座位。
   * S.rev＝評論 [客人編號, 客人種類, 滿意度, 第幾天, 第幾秒, 桌子, [餐點…], 事件, 1＝有付錢, 1＝已處理]；S.day.s.rv＝當天統計 {v: 1～5 星各幾筆, e: 事件次數, l: 沒付錢離開的原因} */
  var WASH = { scrub: 1, mop: 1, supply: 1, empty: 1 }, GOOD = { q: 1, f: 1, d: 1, r: 1, n: 1, v: 1, u: 1, i: 1, y: 1, g: 1, B: 1, V: 1, G: 1 };
  function star(v) { var L = F.rev.star, i; for (i = 0; i < 4; i++) if (v >= L[i]) return 5 - i; return 1; }
  function note(S, g, c, at, v, quiet) { if (!F.rev || !g.ev || g.ev.some(function (e) { return e[0] === c; })) return; g.ev.push(v === undefined ? at ? [c, at] : [c] : [c, at || '', typeof v === 'number' ? Math.round(v) : v]); C.mind.hit(S, g, c); if (!quiet) ev('note', { id: g.id, c: c }); }
  function scene(S, g, at, d, c) { if (c < F.rev.clean) note(S, g, 'm', at); return d >= F.rev.deco; }
  function rated(g, v, L) { if (!F.rev || !g.ev) return; var r = g.rs = g.rs || { s: 0, n: 0, i: [] }; r.s += v; r.n++; r.i = r.i.concat(L).slice(0, F.rev.items); }
  function why(S, g, say) { // 沒付錢就離開的原因
    var t = R.get(S).id[g.seat]; t = t ? R.tableOf(S, t) : null; if (g.bd && g.st !== 'pay') return ['j']; if (g.buy) return g.st === 'pay' ? ['p', S.regOf && S.regOf[g.id], g.t] : g.buy.miss ? ['k', g.buy.at, g.buy.k] : ['x']; if (g.st === 'pay') return ['p', S.regOf && S.regOf[g.id], g.t]; if (g.st === 'food') return ['w', t && t.id, g.t]; if (g.st === 'think') return ['o', t && t.id]; if (g.st === 'enter' || g.st === 'wait') return g.st === 'wait' ? ['s', '', g.t] : ['s']; return null;
  }
  function review(S, g) { // 離店時寫一筆；同一次來店只會寫一次
    if (!F.rev || !g.ev) return; var r = g.rs, y = r ? null : why(S, g), L, v = r ? Math.round(r.s / r.n) : F.angry, d = S.day.s, q, i, n; if (y) note(S, g, y[0], y[1], y[2], 1);
    L = r ? r.i : g.buy ? g.buy.cart.map(function (c) { return c[0]; }) : bills(S, g).map(function (o) { return o.dish; }); q = d.rv = d.rv || { v: [0, 0, 0, 0, 0], e: {}, l: {} }; q.v[star(v) - 1]++; g.ev.forEach(function (e) { q.e[e[0]] = (q.e[e[0]] || 0) + 1; }); if (!r) { n = y ? y[0] : 'x'; q.l[n] = (q.l[n] || 0) + 1; }
    i = C.soc.before(S, g); C.reg.part(S, g, v, r ? 1 : 0, r ? r.i : []); C.soc.add(S, g, v, r ? 1 : 0, L, i); S.rev = S.rev || []; S.rev.push([g.id, g.k, v, S.day.no, Math.round(S.day.t), g.at || '', L.slice(0, F.rev.items), g.ev, r ? 1 : 0, 0].concat(g.rg || [])); delete g.ev; delete g.rs;
    while (S.rev.length > F.rev.keep) { n = S.rev.filter(held).length > F.rev.hold; for (i = 0; i < S.rev.length - 1; i++) if (held(S.rev[i]) === n) break; S.rev.splice(i, 1); } // 先刪最舊的好評和已處理的
  }
  function held(r) { return !r[9] && star(r[2]) < 3; } // 還沒處理的差評
  function handle(S, id, on) { var r = F.rev && (S.rev || []).filter(function (q) { return q[0] === id; })[0]; if (!r) return '找不到這則評論'; r[9] = on === 1 ? 1 : 0; return ''; }
  function revFit(S) { if (S.rev === undefined) return; S.rev = (Array.isArray(S.rev) ? S.rev : []).filter(function (r) { return Array.isArray(r) && (r.length === 10 || r.length === 11 && typeof r[10] === 'string') && typeof r[0] === 'string' && C.guest[r[1]] && typeof r[2] === 'number' && Array.isArray(r[6]) && Array.isArray(r[7]); }); if (!S.rev.length) delete S.rev; }

  /* ---------- 洗手間清潔（規則 20）：不影響滿意度和收入，比賽不啟用 ----------
   * S.hy＝{家具編號: 清潔度 0～99}，沒有記錄＝100（乾淨）；S.hx＝{洗手間編號: 1} 暫停使用；地上的水漬是 S.spots 裡 w＝1 的那幾筆。
   * 工作名稱沿用「清桌 clean」和「掃地 sweep」（合作模式的安全規則只認得原本的名稱），佇列裡的種類是 scrub、mop：先去清潔用品架拿工具，再走過去打掃；j.nr＝1 是店裡沒有用品架。
   * 有人在用或已經走過來：等他用完。開始處理以後，新的客人不會再進去，隊伍留著、耐心暫停。 */
  function HY(S) { return !S.race && F.wc.hy; }
  function parts(S) { return R.role(S, 'wc').concat(R.role(S, 'basin')); }
  function part(S, id) { return parts(S).filter(function (it) { return it.id === id; })[0]; }
  function lvl(S, id) { return S.hy && S.hy[id] !== undefined ? S.hy[id] : 100; }
  function soil(S, id, n) { S.hy = S.hy || {}; S.hy[id] = Math.max(0, lvl(S, id) - n); }
  function forget(S, id) { if (S.wst && S.wst.o && S.wst.o[id]) own_(S, id, ''); ['hy', 'hx', 'wl', 'bn', 'wa'].forEach(function (k) { if (!S[k]) return; delete S[k][id]; if (!Object.keys(S[k]).length) delete S[k]; }); }
  function wet(S, id) { return S.spots.filter(function (s) { return s.w && s.id === id; })[0]; }
  function used(S, id) { return S.guests.some(function (g) { return g.wc === id; }); }
  function scrubbing(S, id) { return S.jobs.some(function (j) { return (j.k === 'scrub' || j.k === 'supply') && j.by && fac(j) === id; }); } // 有人在打掃或補用品
  function shut(S, id) { return !!(S.hx && S.hx[id]) && R.role(S, 'wc').some(function (it) { return !S.hx[it.id]; }); }
  function block(S, id) { return !!HY(S) && (shut(S, id) || scrubbing(S, id)); } // 現在不讓新的客人進去
  function target(S, j) { return j.k === 'supply' ? (scent(j.ref) ? !aro(S, fac(j)) : left(S, fac(j)) < F.wc.sup.cap) && part(S, fac(j)) : j.k === 'empty' ? trash(S, j.ref) > 0 && item(S, j.ref) : j.k === 'mop' ? wet(S, j.ref) : lvl(S, j.ref) < 100 && part(S, j.ref); }
  function goal(S, j, at) { var t = target(S, j); return t && R.near(S, at[0], at[1], j.k === 'mop' ? [[t.x, t.y]] : R.spots(S, t)); }
  function rack(S, at) { var L = []; S.items.forEach(function (it) { if (it.k === 'wc-rack') L = L.concat(R.spots(S, it)); }); return R.near(S, at[0], at[1], L); }
  function rackBy(S, a) { var b = null, bd = 2; S.items.forEach(function (it) { var d = Math.abs(it.x - a.x) + Math.abs(it.y - a.y); if (it.k === 'wc-rack' && d < bd) { bd = d; b = it; } }); return b; }
  /* 清潔用品（規則 23）：S.sp＝{tp 衛生紙, soap 洗手乳, det 清潔劑, bag 垃圾袋} 的庫存；S.wl＝{洗手間或洗手台: 剩幾份}，沒有記錄＝滿的；S.bn＝{垃圾桶: 垃圾 %}，沒有記錄＝空的。
   * 補用品的工作對象是「家具編號-s」，種類 supply；倒垃圾是 empty。都沿用「清桌 clean」的名稱。
   * 開始動手時把用品記在工作上（j.n 份、j.det＝1），完成才真的扣；預留量由還沒完成的工作計算，所以取消就等於還回去，不會多扣也不會變負數。 */
  function SP(S) { return HY(S) && F.wc.sup && S.sp ? F.wc.sup : 0; }
  function fac(j) { return j.k === 'supply' ? j.ref.slice(0, -2) : j.ref; }
  function left(S, id) { return S.wl && S.wl[id] !== undefined ? S.wl[id] : F.wc.sup.cap; }
  function trash(S, id) { return S.bn && S.bn[id] || 0; }
  function what(S, id) { return R.role(S, 'wc').some(function (it) { return it.id === id; }) ? 'tp' : 'soap'; } // 這件設施要補什麼
  function spare(S, k) { var n = S.sp[k] || 0; S.jobs.forEach(function (j) { if (!j.by) return; if (k === 'det') n -= j.det || 0; else if (k === 'bag') n -= j.k === 'empty' ? 1 : 0; else if (j.k === 'supply' && good_(S, j.ref) === k) n -= j.n || 0; }); return Math.max(0, n); } // 還沒被預留的
  function put_(S, m, id, v, none) { S[m] = S[m] || {}; if (v === none) delete S[m][id]; else S[m][id] = v; if (!Object.keys(S[m]).length) delete S[m]; }
  function spend(S, id) { if (!SP(S)) return; var n = left(S, id); if (n > 0) { put_(S, 'wl', id, n - 1, F.wc.sup.cap); tally(S, what(S, id)); } }
  /* 洗手間意見、芳香劑、設定（規則 24）：S.wa＝{洗手間: 芳香劑還能用幾次}，沒有記錄＝沒有；S.wst＝調整過的設定 {c 打掃、s 補用品、b 倒垃圾的門檻、o: {洗手間: 負責的清潔員}}，沒有記錄＝預設。
   * 補芳香劑的工作對象是「家具編號-a」。g.wj＝這次用洗手間看到的事 [洗手間, 最低清潔度, 代號…]，離開洗手間時結算一次：說一句最嚴重的，滿意度加總記在 g.wf，付款時才算進去；付完錢才去的只留意見。
   * S.day.s.wc＝當天統計 {u 使用、c 打掃、g 好評、x 抱怨、m 用品花費、tp… 各用掉幾份}。 */
  function OP(S) { return SP(S) && F.wc.op ? F.wc.op : 0; }
  function scent(ref) { return /-a$/.test(ref); }
  function aro(S, id) { return S.wa && S.wa[id] || 0; }
  function good_(S, ref) { return scent(ref) ? 'aroma' : what(S, ref.slice(0, -2)); } // 這件補充工作要用哪一種用品
  function conf(S, k) { return OP(S) ? S.wst && S.wst[k] !== undefined ? S.wst[k] : F.wc.op.set[k][3] : k === 'c' ? F.wc.hy.low : k === 's' ? F.wc.sup.low : F.wc.sup.full; }
  function owner(S, id) { var i = OP(S) && S.wst && S.wst.o && S.wst.o[id], w = i && W.get(S, i); return w && w.k === 'cleaner' ? w : null; }
  function busyBy(S, id, w) { var o = owner(S, id); return !!o && o !== w && W.on(o) && !o.off.clean; } // 有別人負責，而且他在上班
  function own_(S, id, who) { var q = S.wst = S.wst || {}; q.o = q.o || {}; if (who) q.o[id] = who; else delete q.o[id]; if (!Object.keys(q.o).length) delete q.o; if (!Object.keys(q).length) delete S.wst; }
  function tally(S, k, n) { if (!OP(S)) return; var q = S.day.s.wc = S.day.s.wc || {}; q[k] = (q[k] || 0) + (n || 1); }
  function binOf(S, id) { var a = item(S, id), b = null, bd = 1e9; if (a) R.role(S, 'bin').forEach(function (it) { var d = Math.abs(it.x - a.x) + Math.abs(it.y - a.y); if (d < bd) { bd = d; b = it; } }); return b; } // 離這間最近的垃圾桶
  function look(S, g, sink) { // 用完的那一刻看到什麼；要在扣清潔度和用品之前呼叫
    if (!OP(S)) return; var v = lvl(S, g.wc), j; if (sink) { j = g.wj; if (!j) return; j[1] = Math.min(j[1], v); if (!left(S, g.wc)) { j.push('l'); j[2] = g.wc; } return; }
    var b = binOf(S, g.wc), full = b && trash(S, b.id) >= 100; j = g.wj = [g.wc, v, '']; if (!left(S, g.wc)) j.push('e'); if (full && !aro(S, g.wc)) j.push('a'); if (full) j.push('-'); if (aro(S, g.wc)) { j.push('+'); put_(S, 'wa', g.wc, aro(S, g.wc) - 1, 0); } tally(S, 'u');
  }
  function judge(S, g) { // 離開洗手間：說一句，滿意度加總一次
    var j = g.wj, Q = OP(S), L, n = 0, c, late = !g.rt || g.rt.st === 'leave'; delete g.wj; if (!j || !Q) return; L = j.slice(3).filter(function (x) { return Q.sat[x]; }); if (j[1] < F.wc.hy.hot) L.push('h'); else if (j[1] < F.wc.hy.low) L.push('b'); if (!L.length && j[1] >= Q.good && j.indexOf('-') < 0) L.push('n');
    if (!L.length) return; L.forEach(function (x) { n += Q.sat[x]; }); if (L[0] === 'n' && j.indexOf('+') > 0) n += Q.nice; c = L.sort(function (a, b) { return Q.sat[a] - Q.sat[b] || 'eblan'.indexOf(a) - 'eblan'.indexOf(b); })[0]; tally(S, c === 'n' ? 'g' : 'x'); note(S, g, c, c === 'l' ? j[2] : j[0]); if (!late) g.wf = Math.max(Q.lim[0], Math.min(Q.lim[1], n));
  }
  function feel(S, g) { C.mind.heal(S, g, 'Q'); var e = C.mind.ease(g); if (e) g.sat = Math.max(0, Math.min(100, g.sat + e)); if (!g.wf) return; g.sat = Math.max(0, Math.min(100, g.sat + g.wf)); delete g.wf; } // 付款時把洗手間的感受算進去，只算一次
  function setAct(S, k, v) { var q = OP(S) && Object.prototype.hasOwnProperty.call(F.wc.op.set, k) && F.wc.op.set[k]; if (!q || typeof v !== 'number' || v !== Math.floor(v) || v < q[0] || v > q[1] || (v - q[0]) % q[2]) return '不正確的設定'; S.wst = S.wst || {}; if (v === q[3]) delete S.wst[k]; else S.wst[k] = v; if (!Object.keys(S.wst).length) delete S.wst; return ''; }
  function ownAct(S, id, who) { if (!OP(S)) return '雲端還沒更新，暫時不能使用'; if (!R.role(S, 'wc').some(function (it) { return it.id === id; })) return '找不到這間洗手間'; var w = who && W.get(S, who); if (who && !w) return '找不到這位員工'; if (w && w.k !== 'cleaner') return '只能指定清潔員'; own_(S, id, who || ''); return ''; }
  function trimWc(S) { if (!F.wc.op) return; S.hist.slice(0, -F.wc.op.days).forEach(function (h) { delete h.wc; }); } // 統計只留最近幾個營業日
  function litter(S, id) { // 用完洗手間：最近的、還沒滿的垃圾桶增加一點垃圾
    var Q = SP(S), a, b = null, bd = 1e9, L; if (!Q) return; L = R.role(S, 'bin'); a = item(S, id); if (!L.length || !a) return; L.forEach(function (it) { var d = Math.abs(it.x - a.x) + Math.abs(it.y - a.y); if (trash(S, it.id) < 100 && d < bd) { bd = d; b = it; } }); if (b) put_(S, 'bn', b.id, Math.min(100, trash(S, b.id) + Q.bin[0] + Math.floor(rnd(S) * (Q.bin[1] - Q.bin[0] + 1))), 0);
  }
  function canSupply(S, ref) { if (scent(ref)) { var w = ref.slice(0, -2); return !!OP(S) && R.role(S, 'wc').some(function (it) { return it.id === w; }) && !aro(S, w) && spare(S, 'aroma') > 0; } var id = /-s$/.test(ref) && SP(S) ? ref.slice(0, -2) : ''; return !!id && !!part(S, id) && left(S, id) < F.wc.sup.cap && spare(S, what(S, id)) > 0; }
  function canEmpty(S, id) { return !!SP(S) && R.role(S, 'bin').some(function (it) { return it.id === id; }) && trash(S, id) > 0 && spare(S, 'bag') > 0; }
  function hold_(S, j) { // 開始動手：預留用品
    delete j.n; delete j.det; delete j.slow; if (!SP(S)) return; if (j.k === 'supply' && scent(j.ref)) j.n = 1; else if (j.k === 'supply') j.n = Math.min(F.wc.sup.cap - left(S, fac(j)), spare(S, what(S, fac(j)))); else if (j.k !== 'empty') { if (spare(S, 'det') > 0) j.det = 1; else j.slow = 1; }
  }
  function supBuy(S, k, n) { var Q = SP(S), b = Q && Object.prototype.hasOwnProperty.call(Q.buy, k) && Q.buy[k]; if (!b || n !== Math.floor(n) || n < 1 || n > 20) return '不正確的動作'; if (S.sp[k] + b[0] * n > Q.max) return '每種最多放 ' + Q.max + ' 份'; if (!E.post(S, E.tx(S, 'sup'), 'sup', -b[1] * n, k)) return '咖啡幣不夠'; S.day.s.other += b[1] * n; tally(S, 'm', b[1] * n); S.sp[k] += b[0] * n; return ''; }
  function packs(S, k) { var Q = SP(S), b = Q && Object.prototype.hasOwnProperty.call(Q.buy, k) && Q.buy[k]; return b && F.daily && C.goods['k_' + k] ? Math.max(0, Math.floor((spare(S, k) - Q.keep[k]) / b[0])) : 0; } // 店內用的最多可以搬幾包去賣：自動補貨的最低量和正在用的要留著
  function supMove(S, k, n) { // 整包搬（規則 43）：n＞0 店內用 → 成品倉庫去賣，n＜0 搬回來用。店內用品買的時候已經記成開銷，所以搬去賣的成本是 0；搬回來的把進價記成開銷，不會記兩次
    var Q = SP(S), b = Q && Object.prototype.hasOwnProperty.call(Q.buy, k) && Q.buy[k], g = 'k_' + k, P = C.shop, i, c = 0; if (!F.daily) return '雲端還沒更新，暫時不能使用'; if (!b || !C.goods[g] || typeof n !== 'number' || n !== Math.floor(n) || !n || Math.abs(n) > 20) return '不正確的動作'; if (S.lv < C.biz.lvG(S, g)) return C.goods[g].name + '要 ' + C.goods[g].lv + ' 級才能賣';
    if (n > 0) { if (packs(S, k) < n) return '店內要留 ' + Q.keep[k] + ' 份自己用，不夠搬'; if (P.left(S) < n) return '成品倉庫放不下'; S.sp[k] -= b[0] * n; P.put(S, g, n, 0); return ''; }
    n = -n; if (P.have(S, g) < n) return '成品倉庫沒有這麼多包'; if (S.sp[k] + b[0] * n > Q.max) return '每種最多放 ' + Q.max + ' 份'; for (i = 0; i < n; i++) c += P.out(S, g); S.sp[k] += b[0] * n; if (c > 0) { S.day.s.other += c; tally(S, 'm', c); } return '';
  }
  function supAuto(S, keep) { var Q = SP(S), n = 0; if (!Q) return 0; Object.keys(Q.buy).forEach(function (k) { if (S.sp[k] < Q.keep[k] && C.pur.most(S, keep, Q.buy[k][1], 1) && !supBuy(S, k, 1)) { n++; C.pur.spend(S, Q.buy[k][1]); } }); return n; }
  function chores(S, w, pro, best) { // 要補的用品、要倒的垃圾；有清潔員時，其他人只處理用光和滿出來的
    var Q = SP(S), ls = conf(S, 's'), lb = conf(S, 'b'); if (!Q) return; parts(S).forEach(function (it) { var n = left(S, it.id), o = busyBy(S, it.id, w); if (OP(S) && !o && !(pro && owner(S, it.id) !== w) && !aro(S, it.id) && canSupply(S, it.id + '-a')) best('clean', it.id + '-a', 1.9); if (n <= (o || pro && owner(S, it.id) !== w ? 0 : ls) && canSupply(S, it.id + '-s') && !(n && used(S, it.id))) best('clean', it.id + '-s', n ? .8 : -.5); }); R.role(S, 'bin').forEach(function (it) { var v = trash(S, it.id); if (v >= (pro ? 100 : lb) && canEmpty(S, it.id)) best('clean', it.id, v < 100 ? .9 : -.4); });
  }
  function dirtyWc(S, w, best) { // 有上班的清潔員時，其他人只幫忙很髒的
    var Q = F.wc.hy, lo = conf(S, 'c'), pro = w.k !== 'cleaner' && S.workers.some(function (x) { return x.k === 'cleaner' && W.on(x) && !x.off.clean; }); parts(S).forEach(function (it) { var v = lvl(S, it.id); if (v >= lo || v >= Q.hot && (pro || used(S, it.id) || busyBy(S, it.id, w))) return; best('clean', it.id, v < Q.hot ? -1 : 1 + v / 100); }); chores(S, w, pro, best);
  }
  function wipe(S, w, j) {
    var Q = F.wc.hy, at = [Math.round(w.x), Math.round(w.y)], t = target(S, j), p; if (!w.step) { if (!j.nr && w.t < Q.get || (j.k === 'scrub' || j.k === 'supply') && used(S, fac(j))) return; p = goal(S, j, at); if (!p) return done(S, w); w.step = 1; w.st = 'go'; w.t = 0; w.tx = null; go(S, w, p[0], p[1]); return; }
    if (w.t < wipeSec(S, j)) return; if (j.det) { S.sp.det = Math.max(0, S.sp.det - 1); tally(S, 'det'); }
    if (j.k === 'supply' && scent(j.ref)) { S.sp.aroma = Math.max(0, S.sp.aroma - 1); put_(S, 'wa', fac(j), F.wc.op.life, 0); tally(S, 'aroma'); } else if (j.k === 'supply') { var id = fac(j), n = Math.min(j.n, F.wc.sup.cap - left(S, id)), q = what(S, id); S.sp[q] = Math.max(0, S.sp[q] - n); put_(S, 'wl', id, left(S, id) + n, F.wc.sup.cap); } else if (j.k === 'empty') { S.sp.bag = Math.max(0, S.sp.bag - 1); tally(S, 'bag'); put_(S, 'bn', j.ref, 0, 0); } else if (j.k === 'mop') S.spots = S.spots.filter(function (s) { return s !== t; }); else { delete S.hy[j.ref]; if (!Object.keys(S.hy).length) delete S.hy; } if (j.k === 'scrub' || j.k === 'mop') tally(S, 'c'); S.tot.clean++; ev('clean', w); ev('shine', { x: t.x, y: t.y, id: j.k === 'mop' ? '' : fac(j) }); did(S, w); done(S, w);
  }
  function wipeSec(S, j) { var Q = F.wc.hy, t = target(S, j); return t ? (j.k === 'supply' ? F.wc.sup.sec : j.k === 'empty' ? F.wc.sup.empty : Q.sec[j.k === 'mop' ? 'mop' : C.fu[t.k].role] * (j.slow ? F.wc.sup.slow : 1)) * (j.nr ? Q.bare : 1) : 0; }
  function hyAct(S, op, id, who) {
    var w, j, k, e, n = 0, L; if (!HY(S)) return '雲端還沒更新，暫時不能使用'; if (op === 'buy') return SP(S) ? supBuy(S, id, who) : '雲端還沒更新，暫時不能使用'; if (op === 'move') return supMove(S, id, who); if (op === 'set') return setAct(S, id, who); if (op === 'own') return ownAct(S, id, who); if (op === 'off' || op === 'on') { if (!R.role(S, 'wc').some(function (it) { return it.id === id; })) return '找不到這間洗手間'; if (op === 'on') { if (S.hx) { delete S.hx[id]; if (!Object.keys(S.hx).length) delete S.hx; } return ''; } if (!R.role(S, 'wc').some(function (it) { return it.id !== id && !(S.hx && S.hx[it.id]); })) return '至少要留一間開放'; S.hx = S.hx || {}; S.hx[id] = 1; return ''; }
    if (op === 'all') { L = parts(S).filter(function (it) { return lvl(S, it.id) < 100; }).sort(function (a, b) { return lvl(S, a.id) - lvl(S, b.id); }).concat(S.spots.filter(function (s) { return s.w; })); if (SP(S)) L = L.concat(parts(S).filter(function (it) { return left(S, it.id) <= F.wc.sup.cap / 2 && canSupply(S, it.id + '-s'); }).map(function (it) { return { id: it.id + '-s' }; }), parts(S).filter(function (it) { return canSupply(S, it.id + '-a'); }).map(function (it) { return { id: it.id + '-a' }; }), R.role(S, 'bin').filter(function (it) { return trash(S, it.id) >= 50 && canEmpty(S, it.id); })); if (!L.length) return '洗手間很乾淨'; L.forEach(function (t) { var r = hyAct(S, 'do', t.id, who); if (r) e = e || r; else n++; }); return n ? '' : e; }
    if (op !== 'do' || typeof id !== 'string') return '不正確的動作'; k = wet(S, id) ? 'sweep' : 'clean'; if (who) { w = W.get(S, who); if (!w) return '找不到這位員工'; if (!W.on(w)) return w.name + '現在沒有上班'; if (C.job[w.k].can.indexOf(k) < 0) return C.job[w.k].name + '不會做這個工作'; } who = w ? w.id : 'me';
    j = S.jobs.filter(function (x) { return x.key === k + ':' + id && !x.by && x.want !== who; })[0]; if (j) { S.jobs.splice(S.jobs.indexOf(j), 1); e = addJob(S, k, id, who); if (e) S.jobs.push(j); return e; } return addJob(S, k, id, who); // 還沒動手的可以換人做
  }
  function opFit(S) { // 芳香劑、設定、負責人
    var Q = F.wc.op, o; if (!Q) return; o = S.wa; if (o !== undefined) { if (!o || typeof o !== 'object' || Array.isArray(o)) delete S.wa; else { Object.keys(o).forEach(function (id) { var it = part(S, id), v = o[id]; if (!it || C.fu[it.k].role !== 'wc' || !(typeof v === 'number' && v > 0 && v <= Q.life && v === Math.floor(v))) delete o[id]; }); if (!Object.keys(o).length) delete S.wa; } }
    o = S.wst; if (o === undefined) return; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete S.wst; return; } Object.keys(o).forEach(function (k) { // 只刪不搬：欄位順序變了，前後端比對會不一樣
      var t = Object.prototype.hasOwnProperty.call(Q.set, k) && Q.set[k], v = o[k]; if (k === 'o' && v && typeof v === 'object' && !Array.isArray(v)) { Object.keys(v).forEach(function (id) { var it = part(S, id), w = S.workers.filter(function (x) { return x.id === v[id]; })[0]; if (!it || C.fu[it.k].role !== 'wc' || !w || w.k !== 'cleaner') delete v[id]; }); if (!Object.keys(v).length) delete o.o; }
      else if (!t || typeof v !== 'number' || v !== Math.floor(v) || v < t[0] || v > t[1] || (v - t[0]) % t[2] || v === t[3]) delete o[k]; }); if (!Object.keys(o).length) delete S.wst;
  }
  function hyFit(S) { // 看不懂的清潔資料不要，不影響其他資料
    if (S.sp !== undefined && F.wc.sup) { var Q = F.wc.sup, sp = S.sp && typeof S.sp === 'object' ? S.sp : {}; S.sp = {}; Object.keys(Q.gift).forEach(function (k) { var v = sp[k]; if (k === 'aroma' && v === undefined) return; S.sp[k] = typeof v === 'number' && v >= 0 && v === Math.floor(v) ? Math.min(Q.max, v) : 0; }); [['wl', Q.cap], ['bn', 101]].forEach(function (m) { var o = S[m[0]]; if (o === undefined) return; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete S[m[0]]; return; } Object.keys(o).forEach(function (id) { var v = o[id], it = S.items.filter(function (q) { return q.id === id; })[0], r = it && C.fu[it.k].role; if (!(m[0] === 'wl' ? r === 'wc' || r === 'basin' : r === 'bin') || !(typeof v === 'number' && v >= 0 && v < m[1] && v === Math.floor(v))) delete o[id]; }); if (!Object.keys(o).length) delete S[m[0]]; }); }
    opFit(S); ['hy', 'hx'].forEach(function (k) { var o = S[k]; if (o === undefined) return; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete S[k]; return; } Object.keys(o).forEach(function (id) { var v = o[id], it = part(S, id); if (!it || (k === 'hx' ? v !== 1 || C.fu[it.k].role !== 'wc' : !(typeof v === 'number' && v >= 0 && v < 100 && v === Math.floor(v)))) delete o[id]; }); if (!Object.keys(o).length) delete S[k]; });
  }

  /* ---------- 出餐櫃（規則 22）：店裡有走得到的出餐櫃時，做好的餐點先端到櫃子，再由服務生送；沒有就和以前一樣。比賽不啟用 ----------
   * 訂單在櫃子上：st＝ready、o.ct＝哪一座、o.sl＝第幾格（從 0 開始）、o.r＝放上去的時間；還在設備上的是 o.eq。o.pri＝1 優先送。
   * 端去櫃子的工作沿用「製作 cook」的名稱，佇列裡的種類是 put；開始動手時用 j.ct、j.sl 預留格子，所以同一格不會有兩份，工作取消也會自動空出來。餐點端在手上時 st＝carry，不會同時出現在兩個地方。 */
  function PS(S) { return !S.race && F.pass && R.role(S, 'pass').length > 0; }
  function side(S, it, back) { // 背面給廚師放、正面給服務生拿；那一面走不到就共用另一面
    return R.memo(S, 'ps' + it.id + (back ? 1 : 0), function () { var e = R.entry(S), m = R.dist(S, e[0], e[1]), v = R.V[it.d], A = [[], []]; R.cells(it).forEach(function (c) { [1, -1].forEach(function (n, i) { var x = c[0] + v[0] * n, y = c[1] + v[1] * n; if (R.free(S, x, y) && m[y * S.W + x] >= 0) A[i].push([x, y]); }); }); return A[back ? 1 : 0].length ? A[back ? 1 : 0] : A[back ? 0 : 1]; });
  }
  function counters(S) { return !PS(S) ? [] : R.memo(S, 'pass', function () { return R.role(S, 'pass').filter(function (it) { return side(S, it, 0).length; }); }); }
  function onIt(S, id) { return Object.keys(S.orders).map(function (i) { return S.orders[i]; }).filter(function (o) { return o.ct === id; }); } // 放在這座櫃子上的訂單
  function gap(S, it) { var u = {}, i; onIt(S, it.id).forEach(function (o) { u[o.sl] = 1; }); S.jobs.forEach(function (j) { if (j.by && j.ct === it.id) u[j.sl] = 1; }); for (i = 0; i < hold(S, it); i++) if (!u[i]) return i; return -1; } // 第一個空格；-1＝滿了
  function open_(S) { return counters(S).filter(function (it) { return gap(S, it) >= 0; }); }
  function held_(S, id, k) { return S.jobs.some(function (j) { return j.by && j.o === id && (!k || j.k === k); }); } // 已經有人在處理這一份
  function canPut(S, o) { return !!o && o.st === 'ready' && !o.ct && !!o.eq && counters(S).length > 0 && !held_(S, o.id); }
  function cooks(S, o) { var r = C.md[o.dish].eq; return S.workers.some(function (w) { return w.k && w.k !== 'manager' && W.on(w) && !w.off[r] && C.job[w.k].can.indexOf(r) >= 0; }); } // 只有店長的店：店長什麼都要做，照原本的方式直接送比較快
  function direct(S, o) { return !!o.ct || !!o.sk || !counters(S).length || !cooks(S, o) || open_(S).length > 0 && S.now - (o.r || 0) >= F.pass.late; } // 服務生現在能不能送這一份：在櫃子上，或是沒有人能把它端到櫃子
  function steps(S, it) { var b = -1; ['oven', 'bar', 'stove'].forEach(function (r) { R.role(S, r).forEach(function (q) { R.spots(S, q).forEach(function (p) { var D = R.dist(S, p[0], p[1]); side(S, it, 1).forEach(function (c) { var d = D[c[1] * S.W + c[0]]; if (d >= 0 && (b < 0 || d < b)) b = d; }); }); }); }); return b; } // 離最近的設備幾步
  function passAt(S, id) { var o = PS(S) && S.orders[id]; return o && o.st === 'ready' && o.eq ? item(S, o.eq) : null; }
  function first(S, id, on) { var o = PS(S) && S.orders[id]; if (!o || !/^(new|cook|ready)$/.test(o.st)) return '這份餐點已經送出去了'; if (on === 1) o.pri = 1; else delete o.pri; return ''; }
  function passFit(S) { // 讀檔：格子不對的餐點換到別的空格，真的放不下就取消，不會憑空多出一份
    var u = {}; Object.keys(S.orders || {}).forEach(function (i) { var o = S.orders[i], it, k, n; if (o.ct === undefined) return; it = S.items.filter(function (q) { return q.id === o.ct; })[0]; n = it && C.fu[it.k].role === 'pass' ? hold(S, it) : 0; if (o.st === 'ready' && !o.eq && o.sl === Math.floor(o.sl) && o.sl >= 0 && o.sl < n && !u[o.ct + '/' + o.sl]) { u[o.ct + '/' + o.sl] = 1; return; }
      if (o.st === 'ready' && !o.eq) for (k = 0; k < n; k++) if (!u[o.ct + '/' + k] && !Object.keys(S.orders).some(function (q) { return S.orders[q].ct === o.ct && S.orders[q].sl === k; })) { o.sl = k; u[o.ct + '/' + k] = 1; return; } delete o.ct; delete o.sl; if (o.st === 'ready' && !o.eq) finish(S, o, 'fail'); });
    S.workers.forEach(function (w) { if (w.tray === undefined) return; var s = {}; s[w.carry] = 1; w.tray = (Array.isArray(w.tray) ? w.tray : []).filter(function (i) { var o = typeof i === 'string' && S.orders[i]; if (!o || o.st !== 'carry' || s[i]) return false; return s[i] = 1; }); if (!w.tray.length || !w.job) delete w.tray; }); purge(S);
  }
  /* ---------- 出餐櫃的設定、托盤（規則 25） ----------
   * S.pcs[櫃子編號]＝{ c 負責放餐的員工, w 負責取餐的員工, t 負責的餐桌, h＝0 不讓別人支援, m 出餐模式（1 同桌一起送、2 快沒耐心的先送；沒有＝先做好先送） }，沒設定就沒有這一筆。
   * 訂單 o.wt＝指定誰送、o.wa＝什麼時候指定的。員工 w.tray＝托盤上還沒送的其他訂單；手上正在送的那一份仍然是 w.carry，同一筆送餐工作送完一份再換下一份。 */
  function TW(S) { return PS(S) && F.pass.two || null; }
  function hold(S, it) { var f = C.fu[it.k]; return F.pass && F.pass.two && f.cap ? f.cap[E.gear(S, it.id) - 1] || f.hold : f.hold; } // 幾格
  function pc(S, id, k) { var o = S.pcs && S.pcs[id]; return o ? o[k] : undefined; }
  function able(w, k, eq) { return !!w && !!w.k && (k === 'w' ? ['serve'] : eq ? [eq] : ['oven', 'bar', 'stove']).some(function (t) { return C.job[w.k].can.indexOf(t) >= 0 && !w.off[t]; }); }
  function team(S, id, k, eq) { return (pc(S, id, k) || []).filter(function (i) { var w = W.get(S, i); return able(w, k, eq) && W.on(w) && !w.rest; }); } // 負責而且現在能做的人；一個都沒有就當作沒設定，才不會卡住
  function tabOf(S, o) { var g = G_(S, o.g), c = g && item(S, g.seat), t = c && R.tableOf(S, c); return t ? t.id : ''; }
  function rank(S, w, it, o) { // 這位員工能不能把這一份放到這座櫃子：-1 不行、0 負責這一桌、1 都可以、2 支援
    if (!TW(S)) return 1; var far = w.k && !(pc(S, it.id, 'h') !== 0 && S.now - (o.r || S.now) >= F.pass.two.help), L = team(S, it.id, 'c', C.md[o.dish].eq), t = tabOf(S, o); if (w.k && L.length && L.indexOf(w.id) < 0 && far) return -1; if ((pc(S, it.id, 't') || []).indexOf(t) >= 0) return 0;
    return pc(S, it.id, 't') && counters(S).some(function (q) { return (pc(S, q.id, 't') || []).indexOf(t) >= 0; }) ? far ? -1 : 2 : 1;
  }
  function spare_(S, w, o) { return open_(S).some(function (it) { return rank(S, w, it, o) >= 0; }); } // 有沒有放得下、也輪得到他放的櫃子
  function mayTake(S, w, o) { // 輪不輪得到這位員工送這一份；自己送不受限制
    var Q = TW(S), a, L; if (!Q || !w.k || o.wt === w.id) return true; a = o.wt && W.get(S, o.wt); if (able(a, 'w') && W.on(a) && S.now - Math.max(o.r || 0, o.wa || 0) < Q.want) return false; if (!o.ct) return true; L = team(S, o.ct, 'w'); return !L.length || L.indexOf(w.id) >= 0 || pc(S, o.ct, 'h') !== 0 && S.now - o.r >= Q.help;
  }
  function stayOn(S, o) { // 同桌一起送：同一桌還有餐點沒做好，先等一下；櫃子滿了就不等
    var Q = TW(S), t; if (!Q || !o.ct || o.pri || pc(S, o.ct, 'm') !== 1 || S.now - o.r >= Q.wait || gap(S, item(S, o.ct)) < 0) return false; t = tabOf(S, o); return !!t && Object.keys(S.orders).some(function (i) { var q = S.orders[i]; return q !== o && !q.ct && (/^(new|cook|ready)$/.test(q.st) || q.st === 'carry' && held_(S, i, 'put')) && tabOf(S, q) === t; });
  }
  function urge(S, w, o) { return (TW(S) && o.ct && pc(S, o.ct, 'm') !== 2 ? 100 - (S.now - o.r) : G_(S, o.g).pat) - (o.pri ? 1e4 : 0) - C.vip.rush(S, G_(S, o.g), S.now - o.t) * 1e3 - (TW(S) && o.wt === w.id ? 5e3 : 0); } // 越小越先送
  function tray(S, w) { var Q = TW(S), n = 1; if (!Q) return 1; if (!w.k) return Q.me; Q.tray.forEach(function (a) { if (w.lv >= a[0]) n = a[1]; }); return n; } // 一次最多端幾份
  function extra(S, w, o) { // 同一座櫃子上可以順便拿的：先同一桌，再來是附近的桌子
    var n = tray(S, w) - 1, t = tabOf(S, o), p, D, ar = C.area.custom(S, w), c = item(S, G_(S, o.g).seat); if (n < 1 || !o.ct || !t) return []; p = R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, item(S, t)).concat(R.spots(S, c))); if (!p) return []; D = R.dist(S, p[0], p[1]);
    return onIt(S, o.ct).map(function (q) { var u = tabOf(S, q), it = u && item(S, u), d = u === t ? -1 : 1e9, v; if (q === o || q.st !== 'ready' || !it || held_(S, q.id) || S.jobs.some(function (j) { return j.key === 'serve:' + q.id && j.want !== w.id; }) || !mayTake(S, w, q)) return null; if (d > 0) { R.spots(S, it).forEach(function (s) { var x = D[s[1] * S.W + s[0]]; if (x >= 0 && x < d) d = x; }); if (d > F.pass.two.near || w.k && stayOn(S, q)) return null; }
      if (ar && q.wt !== w.id) { v = C.area.tier(S, w, 'serve', it); if (!C.area.may(w, v, S.now - q.r)) return null; } return [d, q.pri ? 0 : 1, u, q.r, q]; }).filter(Boolean).sort(function (a, b) { return a[0] - b[0] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0) || a[1] - b[1] || a[3] - b[3] || (a[4].id < b[4].id ? -1 : 1); }).slice(0, n).map(function (a) { return a[4]; });
  }
  function lift(S, o) { delete o.sk; delete o.si; delete o.ct; delete o.sl; delete o.wt; delete o.wa; o.st = 'carry'; }
  function wrapUp(S, w, j) { // 送餐結束：手上有要放回去的成品（規則 39），走去倉庫取貨點放好；沒有就收工
    var p; if (!w.box || !w.box.length) return done(S, w); delete w.tray; w.carry = ''; j.k = 'haul'; j.o = ''; j.ref = 'back'; j.key = 'haul:back-' + j.id; w.hl = 1; w.step = 1; w.st = 'go'; w.t = 0; w.tx = null; p = C.shop.depot(S); if (!go(S, w, p[0], p[1])) done(S, w);
  }
  function toTable(S, w, o) { var it = item(S, G_(S, o.g).seat), at = [Math.round(w.x), Math.round(w.y)], p = R.near(S, at[0], at[1], R.spots(S, R.tableOf(S, it)).concat(R.spots(S, it))) || at; w.step = 1; w.st = 'go'; w.tx = null; go(S, w, p[0], p[1]); }
  function onward(S, w, j) { // 托盤上還有：同一筆工作換成下一份；沒有就回傳 false
    while (w.tray) { var id = w.tray.shift(), o = S.orders[id]; if (!w.tray.length) delete w.tray; if (!o || o.st !== 'carry') continue; j.ref = j.o = id; j.key = 'serve:' + id; w.carry = id; toTable(S, w, o); return true; } return false;
  }
  function purge(S) { // 不在了的櫃子、員工、餐桌從設定拿掉。只刪不搬：欄位順序變了，前後端比對會不一樣
    var P = S.pcs; if (P === undefined) return; if (!P || typeof P !== 'object' || Array.isArray(P)) { delete S.pcs; return; } var its = {}; S.items.forEach(function (it) { its[it.id] = C.fu[it.k].role; });
    Object.keys(P).forEach(function (id) { var o = P[id]; if (its[id] !== 'pass' || !o || typeof o !== 'object' || Array.isArray(o)) { delete P[id]; return; } Object.keys(o).forEach(function (k) { var L = o[k], i, s = {}; if (k === 'h' ? L === 0 : k === 'm' ? L === 1 || L === 2 : false) return; if (!/^[cwt]$/.test(k) || !Array.isArray(L)) { delete o[k]; return; } for (i = 0; i < L.length; i++) if (typeof L[i] !== 'string' || s['#' + L[i]] || (k === 't' ? its[L[i]] !== 'table' : !job_(W.get(S, L[i]), k))) L.splice(i--, 1); else s['#' + L[i]] = 1; if (!L.length) delete o[k]; }); if (!Object.keys(o).length) delete P[id]; }); if (!Object.keys(P).length) delete S.pcs;
  }
  function job_(w, k) { return !!w && (k === 'w' ? ['serve'] : ['oven', 'bar', 'stove']).some(function (t) { return C.job[w.k].can.indexOf(t) >= 0; }); } // 這個職業會不會做
  function edit(S, op, id, v) {
    if (!F.pass || !F.pass.two) return '雲端還沒更新，暫時不能使用'; var BAD = '不正確的動作', o, w, it, L, i;
    if (op === 'who') { o = Object.prototype.hasOwnProperty.call(S.orders, id) && S.orders[id]; if (!o || !/^(new|cook|ready)$/.test(o.st)) return '這份餐點已經送出去了'; if (v === '') { delete o.wt; delete o.wa; return ''; } w = typeof v === 'string' && W.get(S, v); if (!job_(w, 'w')) return BAD; if (!W.on(w) || w.off.serve) return w.name + '現在不能送餐'; o.wt = w.id; o.wa = S.now; return ''; }
    it = S.items.filter(function (q) { return q.id === id; })[0]; if (!it || C.fu[it.k].role !== 'pass') return '找不到這座出餐櫃'; if (op === 'clear') { if (S.pcs) { delete S.pcs[id]; if (!Object.keys(S.pcs).length) delete S.pcs; } return ''; }
    if (op === 'mode' ? v !== 0 && v !== 1 && v !== 2 : op === 'help' ? v !== 0 && v !== 1 : !/^[cwt]$/.test(op) || typeof v !== 'string' || (op === 't' ? !S.items.some(function (q) { return q.id === v && C.fu[q.k].role === 'table'; }) : !job_(W.get(S, v), op))) return BAD;
    S.pcs = S.pcs || {}; o = S.pcs[id] = S.pcs[id] || {}; if (op === 'mode') { if (v) o.m = v; else delete o.m; } else if (op === 'help') { if (v) delete o.h; else o.h = 0; } else { L = o[op] = o[op] || []; i = L.indexOf(v); if (i < 0) L.push(v); else L.splice(i, 1); } purge(S); return '';
  }

  /* ---------- 走路 ---------- */
  function go(S, a, x, y) { // 從目前所在（或正要踏上）的格子出發
    if (a.tx === x && a.ty === y) return true; var c = a.p && a.p.length ? a.p[0] : [Math.round(a.x), Math.round(a.y)], p = R.path(S, c[0], c[1], x, y); if (!p) return false;
    a.p = a.p && a.p.length ? [c].concat(p) : p; a.tx = x; a.ty = y; return true;
  }
  function walk(a, v, dt) { // 走到了＝true
    var left = v * dt; while (a.p && a.p.length) { var t = a.p[0], dx = t[0] - a.x, need; if (R.floor(t[0]) !== R.floor(a.x)) { need = F.floors.climb - (a.up || 0); if (left < need) { a.up = (a.up || 0) + left; return false; } left -= need; delete a.up; a.x = t[0]; a.y = t[1]; a.p.shift(); continue; } if (a.up) delete a.up; /* 走樓梯：花的時間和走 climb 格一樣 */ var dy = t[1] - a.y, d = Math.abs(dx) + Math.abs(dy); if (d > 1e-6) a.d = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 0 : 2 : dy > 0 ? 1 : 3; if (d > left) { a.x += dx / d * left; a.y += dy / d * left; return false; } a.x = t[0]; a.y = t[1]; left -= d; a.p.shift(); } return true;
  }
  function face(a, x, y) { var dx = x - a.x, dy = y - a.y; a.d = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 0 : 2 : dy > 0 ? 1 : 3; }

  /* ---------- 庫存與菜單 ---------- */
  function reserved(S) { var u = {}; Object.keys(S.orders).forEach(function (i) { var o = S.orders[i]; if (o.st === 'new') Object.keys(C.md[o.dish].use).forEach(function (k) { u[k] = (u[k] || 0) + C.md[o.dish].use[k]; }); }); return u; }
  function canMake(S, id, res) { var u = C.dish[id].use; res = res || reserved(S); return Object.keys(u).every(function (k) { return E.have(S, k) - (res[k] || 0) >= u[k]; }); }
  function servings(S, id) { var u = C.dish[id].use, r = reserved(S); return Math.max(0, Math.min.apply(null, Object.keys(u).map(function (k) { return Math.floor((E.have(S, k) - (r[k] || 0)) / u[k]); }))); }
  function menu(S) { return !C.biz.food(S) ? [] : S.menu.filter(function (k) { return C.dish[k] && S.lv >= C.dish[k].lv && R.role(S, C.dish[k].eq).length && !C.sw.off(S, 'make', k) && C.stk.mode(S, k) !== 2; }); }
  function offer(S, res) { var L = menu(S), on = C.stk.on(S) && C.biz.food(S); return (on ? S.menu : L).filter(function (k) { return on && C.stk.any(S, k) || (!on || L.indexOf(k) >= 0) && canMake(S, k, res); }); } // 客人現在點得到的：有成品可以供餐，或是現在做得出來
  // 沒有設備、設定成不製作的料理不會出現在菜單上

  /* ---------- 客流與滿意度 ---------- */
  function cleanScore(S) { return Math.max(0, 100 - (F.rep && !C.biz.food(S) ? [] : R.role(S, 'table')).filter(function (t) { return S.dirty[t.id]; }).length * F.clean.table - S.spots.filter(function (s) { return !s.w; }).length * F.clean.spot); }
  function decorScore(S) { return Math.min(100, Math.round(E.deco(S) / (F.decor.base + F.decor.perLv * S.lv) * 100)); }
  function speedScore(wait, sec) { return Math.max(0, Math.min(100, 100 - (wait - sec - F.speed.free) / F.speed.span * 100)); }
  function satisfy(S, o, wait) { var w = F.weight, p = { food: F.quality[o.q][3], speed: speedScore(wait, C.md[o.dish].sec), decor: decorScore(S), clean: cleanScore(S) }; p.all = Math.round(p.food * w.food + p.speed * w.speed + p.decor * w.decor + p.clean * w.clean); return p; }
  function perMin(S) { if (!C.biz.food(S)) return 0; var t = F.traffic, r = t.rateMin + (t.rateMax - t.rateMin) * (S.rate - 1) / 4; return Math.min(t.maxPerMin, R.seats(S).length * t.perSeat * r * Math.min(t.lvMax, 1 + (S.lv - 1) * t.lv) * (S.boost || 1) * (S.day.ev ? S.day.ev.guest : 1)); }
  function rate(S, sat) { C.land.rated(S, sat); S.day.s.sat += sat; S.day.s.satN++; S.rate = Math.max(1, Math.min(5, S.rate + (1 + sat / 25 - S.rate) * F.rateStep)); }

  /* ---------- 訂單：終點只有一個入口 ---------- */
  function finish(S, o, st) {
    if (!o || END[o.st]) return false; var s = S.day.s;
    if (st === 'cancel' && o.st !== 'new') st = 'fail'; if (st !== 'paid' && C.stk.back(S, o)) o.cost = 0;
    if (st === 'paid') { var v = worth(S, o); if (o.st !== 'served' || !E.post(S, 'pay-' + o.id, 'sale', v, o.dish)) return false; o.got = v; C.vip.paid(S, o, v); C.land.earn(S, v); C.reg.spend(S, o.g, v); s.inc += v; s.ing += o.cost; s.sold++; S.tot.sold++; C.rep.dish(S, o, v); C.sw.note(S, o.dish, 0); C.event.sold(S, o.dish); }
    else { s.fail++; s.waste += o.cost; C.rep.add(S, 'cafe', 'w', o.cost); }
    if (o.dw) { var dg = o.st === 'served' && G_(S, o.g), dc = dg && item(S, dg.seat), dt = dc && R.tableOf(S, dc); D_.eaten(S, o, dt ? dt.id : ''); if (dt) S.dirty[dt.id] = 1; }
    o.st = st; if (o.eq && S.eq[o.eq] && S.eq[o.eq].o === o.id) delete S.eq[o.eq];
    S.jobs = S.jobs.filter(function (j) { return j.o !== o.id || j.by; }); delete S.orders[o.id]; return true;
  }
  function worth(S, o) { return Math.round(o.price * F.quality[o.q][2] * (S.day.ev ? S.day.ev.inc : 1) * (o.vf ? 1 + o.vf / 100 : 1)); }
  function bills(S, g) { return (g.tab || []).concat(g.o || []).map(function (i) { return S.orders[i]; }).filter(Boolean); } // 這位客人還沒付錢的訂單
  function newOrder(S, g, want) {
    var L = offer(S, reserved(S)), like = C.guest[g.k].like; if (!L.length) return null;
    var k = want || C.mind.usual(S, g, L) || pick(S, L, function (x) { return C.md[x].cat === like ? 2 : 1; }), o = { id: 'o' + S.day.no + '-' + (++S.seq), g: g.id, dish: k, price: C.md[k].price, cost: 0, st: 'new', q: 0, t: S.now, eq: '' }; if (g.vf) o.vf = g.vf; S.orders[o.id] = o; g.o = o.id; C.stk.claim(S, o); return o;
  }

  /* ---------- 客人 ---------- */
  function spawn(S) {
    var L = Object.keys(C.guest).filter(function (k) { return S.lv >= C.guest[k].lv; }), k = pick(S, L, function (x) { return C.guest[x].w; }), pat = F.guest.patience * C.guest[k].pat * (0.85 + rnd(S) * 0.3);
    var g = { id: 'g' + (++S.seq), k: k, x: R.entry(S)[0] - 1, y: S.door, d: 0, p: [R.entry(S)], tx: R.entry(S)[0], ty: S.door, st: 'enter', t: 0, pat: pat, max: pat, seat: '', o: '', sat: 0 }; S.guests.push(g); S.day.s.guests++; C.reg.come(S, g); ev('in', g);
  }
  function seatFree(S) { var used = {}; S.guests.forEach(function (g) { if (g.seat) used[g.seat] = 1; }); return R.seats(S).filter(function (c) { return !used[c.id] && !S.dirty[R.tableOf(S, c).id]; }); }
  function setPat(g, m) { g.max = g.max0 = g.max0 || g.max; g.max *= m; g.pat = g.max; }
  function standBy(S, g, cx, cy, i, avoid) { // 排隊：離 (cx, cy) 第 i 近的空格
    var L = R.memo(S, 'q' + cx + ',' + cy, function () { var m = R.dist(S, cx, cy), L = []; for (var k = 0; k < m.length; k++) if (m[k] > 0 && !avoid[k]) L.push([m[k], k]); return L.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); }); if (!L.length) return; var c = L[Math.min(i, L.length - 1)][1]; go(S, g, c % S.W, Math.floor(c / S.W));
  }
  function avoid(S) { return R.memo(S, 'avoid', function () { return avoid_(S); }); }
  function avoid_(S) { var a = {}, e = R.entry(S); a[e[1] * S.W + e[0]] = 1; ['oven', 'bar', 'stove', 'register'].forEach(function (r) { R.role(S, r).forEach(function (it) { R.spots(S, it).concat(r === 'register' ? R.staffSpots(S, it).slice(0, 1) : []).forEach(function (p) { a[p[1] * S.W + p[0]] = 1; }); }); }); ['stair', 'wc', 'basin', 'pass', 'sink', 'back', 'ware', 'micro', 'self'].forEach(function (r) { R.role(S, r).forEach(function (it) { R.spots(S, it).forEach(function (p) { a[p[1] * S.W + p[0]] = 1; }); }); }); if (F.queue) { var q = R.lines(S); Object.keys(q).forEach(function (k) { q[k].forEach(function (p) { a[p[1] * S.W + p[0]] = 1; }); }); } R.wcLine(S).forEach(function (p) { a[p[1] * S.W + p[0]] = 1; }); return a; }
  function off(S, g) { if (g.seat) { var c = item(S, g.seat); if (c) { if (g.ate) { var t = R.tableOf(S, c); if (t) S.dirty[t.id] = 1; } stand(S, g, c); } g.seat = ''; } } // 真的不坐了：空出座位，吃過的桌子要清
  function leave(S, g, st, say) {
    C.want.quit(S, g); review(S, g); bills(S, g).forEach(function (o) { finish(S, o, 'cancel'); }); delete g.tab; C.shop.back(S, g); C.line.out(S, g); g.st = st; g.t = 0; g.say = say || ''; if (g.wc) g.wc = ''; S.payq = S.payq.filter(function (i) { return i !== g.id; }); unline(S, g); delete g.rt; off(S, g);
    if (st === 'angry') { rate(S, F.angry); ev('angry', g); } var e = R.entry(S); g.tx = null; if (!go(S, g, e[0], e[1])) { g.p = []; } g.out = 0;
  }
  function sit(S, g) { var c = item(S, g.seat); g.x = c.x; g.y = c.y; g.d = c.d; g.p = []; g.sit = 1; g.tx = null; }
  function stand(S, g, c) { var L = R.spots(S, c), e = R.entry(S), p = R.near(S, e[0], e[1], L); if (p && g.sit) { g.x = p[0]; g.y = p[1]; g.p = []; g.sit = 0; } } // 從椅子站起來
  function takeSeat(S, g) {
    var L = C.vip.fit(S, g, seatFree(S)), at = R.here(S, g); if (!L.length) return false; var b = null, bd = 1e9, bp = null;
    L.forEach(function (c) { var p = R.near(S, at[0], at[1], R.spots(S, c)); if (!p) return; var d = R.dist(S, p[0], p[1])[at[1] * S.W + at[0]] + rnd(S) * 3; if (d < bd) { bd = d; b = c; bp = p; } });
    if (!b) return false; if (F.rev && g.st === 'wait' && (g.qn ? g.wt : g.t) > F.rev.seat) note(S, g, 's', '', g.t); C.mind.heal(S, g, 'T'); g.seat = b.id; C.vip.take(S, g, b); g.st = 'seat'; go(S, g, bp[0], bp[1]); return true;
  }
  function guest(S, g, dt, qi, av) {
    var v = F.guest.speed, o; g.t += dt; if (F.rev && g.st === 'enter' && !g.ev && !S.race) { g.ev = []; C.mind.begin(S, g); } if (g.buy && C.shop.guest(S, g, dt, qi, av)) return;
    if (F.wc.line && g.tn === undefined && g.st === 'enter' && R.role(S, 'wc').length) g.tn = rnd(S) < F.wc.rate ? 1 + Math.floor(rnd(S) * 3) : 0; // 這次來店什麼時候會想去洗手間：1 等餐、2 用餐後、3 付完錢、0 不去
    if (g.cd !== undefined) { C.line.late(S, g); if (g.cd === undefined && g.st !== 'seat' && g.st !== 'wait') return; }
    if (g.st === 'enter') { if (C.line.on(S)) { if (walk(g, v, dt)) C.line.come(S, g); } else if (walk(g, v, dt) && !takeSeat(S, g)) { if (S.guests.filter(function (x) { return x.st === 'wait'; }).length >= F.traffic.wait) return leave(S, g, 'leave', C.say.bad[2]); g.st = 'wait'; g.t = 0; setPat(g, F.guest.seatPat); } }
    else if (g.st === 'wait' && g.qn) { if (C.line.step(S, g, dt, av, qi)) return; C.mind.half(S, g, 'T'); if ((g.pat -= dt * C.line.rate(S, g)) <= 0) leave(S, g, 'angry', C.say.bad[0]); }
    else if (g.st === 'wait') { if (!qi.w || C.vip.on(S)) { if (takeSeat(S, g)) return; } var e = R.entry(S); standBy(S, g, e[0], e[1], qi.w++, av); walk(g, v, dt); C.mind.half(S, g, 'T'); if ((g.pat -= dt) <= 0) leave(S, g, 'angry', C.say.bad[0]); }
    else if (g.st === 'seat') { if (walk(g, v, dt)) { sit(S, g); if (F.mind && C.fu[item(S, g.seat).k].deco >= F.mind.seat) C.mind.hit(S, g, 'S'); C.vip.sit(S, g); g.st = 'think'; g.t = 0; g.wait = between(S, F.guest.think); } }
    else if (g.st === 'think') { if (g.t >= g.wait) { if (!newOrder(S, g)) { S.day.s.out = (S.day.s.out || 0) + 1; return leave(S, g, 'angry', C.say.sold[0]); } stay(S, g); g.st = 'food'; g.t = 0; setPat(g, 1); ev('order', g); } }
    else if (g.st === 'food') { if (g.tn && g.t >= F.wc.line.wait && trip(S, g, 1, { st: 'food', t: g.t })) return; g.pat -= dt; C.mind.half(S, g, 'W'); if (g.tab && g.tab.length) { o = S.orders[g.o]; if (g.pat <= 0 || C.mind.giveUp(S, g, o) || S.day.st !== 'open' && o && o.st === 'new') { finish(S, o, 'cancel'); g.o = ''; rise(S, g); } } else if (g.pat <= 0 || C.mind.giveUp(S, g, S.orders[g.o])) leave(S, g, 'angry', C.say.bad[0]); }
    else if (g.st === 'eat') { if (g.t >= g.wait) { if (!g.m || !F.more) return rise(S, g); g.ate = 1; g.tab = (g.tab || []).concat([g.o]); g.o = ''; g.st = 'rest'; g.t = 0; g.wait = between(S, F.more.ev); } }
    else if (g.st === 'rest') { // 休息：該走了就結帳，不然每隔一陣子考慮要不要加點
      if (!F.more || S.day.st !== 'open' || F.mind && g[C.mind.key()] < F.mind.bye || S.now >= g.m.end || g.tab.length >= g.m.mx || !g.m.long && S.guests.some(function (x) { return x.st === 'wait'; })) return rise(S, g); if (g.tn && trip(S, g, 2, { st: 'rest', w: g.wait })) return; if (g.t < g.wait) return;
      if (rnd(S) >= F.more.p * C.mind.again(g)) { g.t = 0; g.wait = between(S, F.more.ev); return; } o = choose(S, g); if (!o) return rise(S, g); g.wd = o; g.st = 'call'; g.t = 0; ev('call', g);
    }
    else if (g.st === 'call') { if (!F.more || !g.busy && (g.t >= F.more.pat || S.day.st !== 'open')) { if (F.more && S.day.st === 'open') { g.sat = Math.max(0, g.sat - F.more.cut); note(S, g, 'c', g.at, g.t); C.want.add(S, g.wd, 8, 1); } rise(S, g); } } // 沒有人來點餐：不點了，去結帳
    else if (g.st === 'busw' || g.st === 'bus') C.bus.step(S, g, dt, av); // 自己收碗盤（規則 50）
    else if (g.st === 'pay') {
      var rg = regOf(S, g), i = S.payq.filter(function (x) { return S.regOf[x] === rg.id; }).indexOf(g.id), f = R.spots(S, rg)[0], ql = F.queue ? R.lines(S)[rg.id] : null, qn = ql ? ql.length : 1, at;
      if (ql && i < qn) go(S, g, ql[i][0], ql[i][1]); else if (!i) go(S, g, f[0], f[1]); else standBy(S, g, ql ? ql[qn - 1][0] : f[0], ql ? ql[qn - 1][1] : f[1], i - qn, av); at = walk(g, v, dt); g.ready = at && !i ? rg.id : ''; if (g.ready) face(g, rg.x, rg.y); else if (at && ql && i < qn) face(g, ql[i - 1][0], ql[i - 1][1]); // 隊伍：第 i 位站第 i 格，前面的人結完帳就往前走一格；排滿了在隊伍後面等
      if (C.fu[rg.k].role === 'self') { g.busy = g.ready ? 1 : 0; if (g.ready) { g.sp = Math.round(((g.sp || 0) + dt) * 10) / 10; if (g.sp >= C.conv.scan(S, g, rg.id)) { delete g.sp; ring(S, g); } return; } } // 自助結帳：客人自己掃描，不用店員
      C.mind.half(S, g, 'Q'); if (!g.busy && (g.pat -= dt) <= 0) leave(S, g, 'angry', C.say.bad[1]);
    }
    else if (g.st === 'review') { if (g.t >= F.guest.review && !(F.wc.line ? trip(S, g, 3, { st: 'leave' }) : S.day.st === 'open' && R.role(S, 'wc').length && rnd(S) < F.wc.rate && visit(S, g, 'wc', 'toilet'))) leave(S, g, 'leave', ''); }
    else if (g.st === 'wq') { // 排隊：輪到了而且有空的才登記，登記完再走過去
      var wi = (S.wcq || []).indexOf(g.id), wl = R.wcLine(S), ws = wl[Math.min(wi, wl.length - 1)]; if (wi < 0 || !ws) return resume(S, g); if (!wi && visit(S, g, 'wc', 'toilet')) return unline(S, g); go(S, g, ws[0], ws[1]); if (walk(g, v, dt)) { if (wi && wi < wl.length) face(g, wl[wi - 1][0], wl[wi - 1][1]); } if (HY(S) && R.role(S, 'wc').some(function (it) { return scrubbing(S, it.id); })) return; if ((g.wp -= dt) <= 0) { var w0 = R.role(S, 'wc')[0]; note(S, g, 't', w0 && w0.id, F.wc.line.pat); unline(S, g); resume(S, g); }
    }
    else if (g.st === 'bq') { // 洗手台客滿：在附近等一下，等不到就不洗了
      if (visit(S, g, 'basin', 'basin')) return; var bs = R.role(S, 'basin')[0], bp = bs && R.spots(S, bs)[0]; if (!bp || g.t >= F.wc.line.sink) return resume(S, g); standBy(S, g, bp[0], bp[1], S.guests.filter(function (x) { return x.st === 'bq'; }).indexOf(g), av); walk(g, v, dt);
    }
    else if (g.st === 'back') { if (!walk(g, v, dt)) return; o = S.orders[g.o]; if (g.rt.st === 'rest' && item(S, g.seat)) { sit(S, g); g.st = 'rest'; g.t = 0; g.wait = g.rt.w; delete g.rt; return; } if (!o || !item(S, g.seat)) return leave(S, g, 'leave', ''); sit(S, g); if (o.st === 'served') { g.st = 'eat'; g.t = 0; g.wait = between(S, F.guest.eat); } else { g.st = 'food'; g.t = g.rt.t || 0; } delete g.rt; }
    else if (g.wc && !item(S, g.wc)) resume(S, g);
    else if (g.st === 'toilet' || g.st === 'basin') { if (walk(g, v, dt)) { var w = item(S, g.wc), b = g.st === 'basin', c = w.x + C.fuSize(w.k, w.d)[0] - 1, q = w.y + C.fuSize(w.k, w.d)[1] - 1; face(g, Math.max(w.x, Math.min(c, g.x)), Math.max(w.y, Math.min(q, g.y))); g.st = b ? 'wash' : 'wc'; g.t = 0; g.wait = between(S, b ? (F.wc.line || F.wc).wash : (F.wc.line || F.wc).use); } }
    else if (g.st === 'wc') { if (g.t >= g.wait && HY(S)) { look(S, g); soil(S, g.wc, F.wc.hy.use); spend(S, g.wc); litter(S, g.wc); } if (g.t >= g.wait && !visit(S, g, 'basin', 'basin')) { if (F.wc.line && R.role(S, 'basin').length) { g.wc = ''; g.st = 'bq'; g.t = 0; } else resume(S, g); } }
    else if (g.st === 'wash') { if (g.t >= g.wait) { if (HY(S)) { look(S, g, 1); soil(S, g.wc, F.wc.hy.wash); spend(S, g.wc); if (rnd(S) < F.wc.hy.drop) spot(S, item(S, g.wc), 1); } resume(S, g); } }
    else if (walk(g, v, dt)) { if (g.out) return void (g.gone = 1); g.out = 1; g.p = [[R.entry(S)[0] - 1, S.door]]; }
  }
  function stay(S, g) { // 第一次點餐時決定這次來店坐多久、最多點幾份、預算多少
    var Q = F.more; if (!Q || S.race) return; g.m = { end: Math.round((S.now + between(S, Q.stay)) * 10) / 10, mx: Q.max[g.k] || 2, bud: Math.round(S.orders[g.o].price * between(S, Q.bud)), long: rnd(S) < Q.long ? 1 : 0 };
  }
  function kind(k) { var c = C.md[k].cat; return c === 'drink' || c === 'sweet' ? c : 'other'; }
  function choose(S, g) { // 想加點什麼：買得起、現在做得出來的；剛喝完飲料可能續同一杯。沒有就回傳空字串
    var Q = F.more, left = g.m.bud - bills(S, g).reduce(function (s, o) { return s + o.price; }, 0), L = offer(S, reserved(S)).filter(function (k) { return C.md[k].price <= left; }), last = S.orders[g.tab[g.tab.length - 1]], by = {}, like = C.guest[g.k].like, t; if (!L.length) return '';
    if (last && kind(last.dish) === 'drink' && L.indexOf(last.dish) >= 0 && rnd(S) < Q.again) return last.dish; L.forEach(function (k) { (by[kind(k)] = by[kind(k)] || []).push(k); }); t = pick(S, Object.keys(by), function (c) { return Q.cat[c]; }); return pick(S, by[t], function (k) { return C.md[k].cat === like ? 2 : 1; });
  }
  function rise(S, g) { var ch = item(S, g.seat), tb = R.tableOf(S, ch), bu = C.bus.ask(S, g, tb); if (bu < 0) return; g.ate = 1; if (g.busy) g.busy = 0; delete g.wd; if (!bu) { S.dirty[tb.id] = 1; bills(S, g).forEach(function (o) { if (o.st === 'served') D_.eaten(S, o, tb.id); }); } stand(S, g, ch); g.seat = ''; if (!bu) after(S, g); if (rnd(S) < F.clean.trash) spot(S, ch); } // 吃飽了：空出座位去結帳
  function after(S, g) { if (!trip(S, g, 2, { st: 'pay' })) toPay(S, g); } // 離開座位以後：洗手間或結帳
  function toPay(S, g) { g.st = 'pay'; g.t = 0; setPat(g, F.guest.payPat); S.payq.push(g.id); }
  function unline(S, g) { if (!S.wcq) return; S.wcq = S.wcq.filter(function (i) { return i !== g.id; }); if (!S.wcq.length) delete S.wcq; }
  /* 想去洗手間：有空的就直接去，沒有就排隊；隊伍滿了過一會兒再試。at＝現在是哪個時機，rt＝去完要接著做的事。座位、餐點、購物籃都留著 */
  function trip(S, g, at, rt) {
    var Q = F.wc.line, h, L; if (!Q || !g.tn || at < g.tn || S.day.st !== 'open' || S.now < (g.ta || 0)) return false; h = R.here(S, g); if (g.sit) { L = item(S, g.seat); h = R.entry(S); h = L && R.near(S, h[0], h[1], R.spots(S, L)); if (!h) return false; } if (!R.role(S, 'wc').some(function (it) { return !(HY(S) && shut(S, it.id)) && R.near(S, h[0], h[1], R.spots(S, it)); })) { g.tn = 0; return false; }
    L = S.wcq || []; var open = !L.length && R.role(S, 'wc').some(function (it) { return !S.guests.some(function (x) { return x.wc === it.id; }) && !block(S, it.id) && R.near(S, h[0], h[1], R.spots(S, it)); }); if (!open && L.length >= R.wcLine(S).length) { g.ta = S.now + Q.again; return false; }
    g.tn = 0; g.rt = rt; if (g.sit) { stand(S, g, item(S, g.seat)); } g.p = []; g.tx = null; g.t = 0; if (open && visit(S, g, 'wc', 'toilet')) return true; g.wp = Q.pat; g.st = 'wq'; S.wcq = L.concat([g.id]); return true;
  }
  function resume(S, g) { // 回去做原本的事
    if (g.wj) judge(S, g); var r = g.rt, c, p, h; g.wc = ''; g.t = 0; delete g.wp; g.tx = null; if (!r || r.st === 'leave') return leave(S, g, 'leave', ''); if (r.st === 'food' || r.st === 'rest') { c = item(S, g.seat); h = R.here(S, g); p = c && R.near(S, h[0], h[1], R.spots(S, c)); if (!p) return leave(S, g, 'leave', ''); g.st = 'back'; go(S, g, p[0], p[1]); return; } delete g.rt; if (r.st === 'pay') toPay(S, g); else g.st = r.st;
  }
  function visit(S, g, r, st) { // 去最近的一間空的洗手間（或洗手台）；沒有就回傳 false
    var at = R.here(S, g), b = null, bd = 1e9, bp = null; R.role(S, r).forEach(function (it) { if (S.guests.some(function (x) { return x !== g && x.wc === it.id; }) || block(S, it.id)) return; var p = R.near(S, at[0], at[1], R.spots(S, it)), d = p ? R.dist(S, p[0], p[1])[at[1] * S.W + at[0]] : -1; if (d >= 0 && d < bd) { bd = d; b = it; bp = p; } });
    if (!b) return false; g.wc = b.id; g.st = st; g.t = 0; go(S, g, bp[0], bp[1]); return true;
  }
  function regOf(S, g) { S.regOf = S.regOf || {}; var L = C.cake.desks(S, g), k = S.regOf[g.id]; if (k && item(S, k)) return item(S, k); var n = function (r) { return S.payq.filter(function (x) { return S.regOf[x] === r.id; }).length; }, full = function (r) { return F.queue && n(r) >= R.lines(S)[r.id].length ? 1 : 0; }; k = L.slice().sort(function (a, b) { return full(a) - full(b) || n(a) - n(b); })[0]; S.regOf[g.id] = k.id; return k; }
  function spot(S, c, w) { // 地上的髒汙：椅子附近的空格
    var L = R.spots(S, c).filter(function (p) { return !S.spots.some(function (s) { return s.x === p[0] && s.y === p[1]; }); }); if (L.length) { var p = L[Math.floor(rnd(S) * L.length)]; S.spots.push({ id: 's' + (++S.seq), x: p[0], y: p[1] }); if (w) S.spots[S.spots.length - 1].w = 1; }
  }

  /* ---------- 工作佇列：同一個目標只會有一筆工作，也只會有一個人處理 ---------- */
  function addJob(S, k, ref, by) {
    var key = k + ':' + ref, had = S.jobs.filter(function (j) { return j.key === key; })[0], hw = had && had.want !== by && W.get(S, had.want); if (had) return hw ? C.job[hw.k].name + hw.name + '正在處理' : '已經在處理了'; if (S.jobs.filter(function (j) { return j.want === by; }).length >= F.worker.queue) return '手上的工作太多了';
    var o = S.orders[ref]; if (k === 'serve' && o && o.st === 'carry' && held_(S, ref, 'put')) return '正在端去出餐櫃，放好就可以送了';
    if (k === 'cook' && (!o || o.st !== 'new' && !canPut(S, o)) || k === 'serve' && (o ? o.st !== 'ready' : !(G_(S, ref) && G_(S, ref).st === 'call')) || k === 'clean' && !S.dirty[ref] && !(HY(S) && lvl(S, ref) < 100 && part(S, ref)) && !canSupply(S, ref) && !canEmpty(S, ref) && !D_.can(S, ref) || k === 'sweep' && !S.spots.some(function (s) { return s.id === ref; }) || k === 'pay' && !(G_(S, ref) && G_(S, ref).st === 'pay' && !C.conv.self(S, G_(S, ref))) || k === 'fill' && !C.shop.lack(S, ref).length && !C.shop.canHaul(S, ref) || k === 'batch' && !C.shop.canBatch(S, ref) || k === 'slice' && !C.cake.can(S, ref) || k === 'tray' && !C.shop.ready(S, ref)) return '現在不需要這個工作';
    if (k === 'cook' && C.slice(o.dish)) return '切片賣完了，到蛋糕裝飾台切'; if (k === 'cook' && o.st === 'new' && D_.miss(S, o)) return '缺少乾淨的' + F.ware.list[D_.miss(S, o)][0] + '，洗好就能做'; if (k === 'serve' && o && o.sk && D_.miss(S, o)) return '缺少乾淨的' + F.ware.list[D_.miss(S, o)][0] + '，洗好就能送'; if (k === 'clean' && S.dirty[ref] && D_.full(S, ref)) return '髒餐具回收櫃滿了，先去洗碗';
    if (k === 'serve' && !o) k = 'ask'; // 桌邊點餐：和送餐是同一種工作，對象是客人（合作模式的安全規則只認得原本的工作名稱）
    if (k === 'clean' && !S.dirty[ref]) k = D_.can(S, ref) ? 'wash' : canSupply(S, ref) ? 'supply' : canEmpty(S, ref) ? 'empty' : 'scrub'; else if (k === 'sweep' && HY(S) && wet(S, ref)) k = 'mop';
    if (k === 'fill' && C.shop.canHaul(S, ref)) k = 'haul'; // 搬接收區的貨：和補貨是同一種工作
    if (k === 'cook' && o.st === 'ready') k = 'put'; // 端去出餐櫃：和製作是同一種工作
    S.jobs.push({ id: 'j' + (++S.seq), key: key, k: k, ref: ref, o: k === 'cook' || k === 'serve' || k === 'put' ? ref : '', want: by, by: '' }); return '';
  }
  function freeEq(S, role) { return R.role(S, role).filter(function (q) { return !S.eq[q.id] && !S.jobs.some(function (x) { return x.by && x.eq === q.id; }); }); }
  function next(S, w) { // 指派下一件做得到的工作；目前做不到的（設備滿了、客人還沒走到）先留著
    for (var i = 0; i < S.jobs.length; i++) {
      var j = S.jobs[i], o = S.orders[j.ref], P = null, it, at = [Math.round(w.x), Math.round(w.y)]; if (j.by || j.want !== w.id) continue;
      if (j.k === 'cook') { if (!o || o.st !== 'new') { S.jobs.splice(i--, 1); continue; } if (D_.miss(S, o)) continue; var L = C.area.eqs(S, w, C.md[o.dish].eq, freeEq(S, C.md[o.dish].eq), S.now - o.t), b = 1e9; L.forEach(function (q) { var p = R.near(S, at[0], at[1], R.spots(S, q)), d = p ? R.dist(S, p[0], p[1])[at[1] * S.W + at[0]] : 1e9; if (d < b) { b = d; P = p; it = q; } }); if (P) j.eq = it.id; }
      else if (j.k === 'put') { // 從設備端到出餐櫃：挑離設備最近、有空格的那一座；都滿了就先留在設備上
        if (!o || o.st !== 'ready' || !o.eq) { S.jobs.splice(i--, 1); continue; } if (held_(S, o.id)) continue; it = item(S, o.eq); P = R.near(S, at[0], at[1], R.spots(S, it)); var D = P && R.dist(S, P[0], P[1]), cb = null, cd = 1e9; if (!P) continue;
        open_(S).forEach(function (q) { var rk = rank(S, w, q, o); if (rk < 0) return; side(S, q, 1).forEach(function (p) { var d = D[p[1] * S.W + p[0]]; if (d >= 0 && (d += (rk - 1) * 1e4) < cd) { cd = d; cb = q; } }); }); if (!cb) continue; j.ct = cb.id; j.sl = gap(S, cb);
      }
      else if (j.k === 'serve') { if (o && o.st === 'carry' && held_(S, o.id, 'put') || o && o.st === 'ready' && held_(S, o.id)) continue; if (!o || o.st !== 'ready') { S.jobs.splice(i--, 1); continue; } if (o.sk) { if (D_.miss(S, o)) continue; P = o.sk === 'wh' ? C.shop.depot(S) : R.near(S, at[0], at[1], R.spots(S, item(S, o.sk))); } else { it = item(S, o.ct || o.eq); P = R.near(S, at[0], at[1], o.ct ? side(S, it, 0) : R.spots(S, it)); } }
      else if (j.k === 'ask') { var q = G_(S, j.ref); if (!q || q.st !== 'call') { S.jobs.splice(i--, 1); continue; } it = item(S, q.seat); P = R.near(S, at[0], at[1], R.spots(S, R.tableOf(S, it)).concat(R.spots(S, it))); }
      else if (j.k === 'pay') { var g = G_(S, j.ref); if (!g || g.st !== 'pay' || C.conv.self(S, g)) { S.jobs.splice(i--, 1); continue; } if (!g.ready) continue; it = item(S, g.ready); P = R.near(S, at[0], at[1], R.staffSpots(S, it).slice(0, 1)) || R.near(S, at[0], at[1], R.staffSpots(S, it)); }
      else if (j.k === 'clean') { it = item(S, j.ref); if (!it || !S.dirty[j.ref]) { S.jobs.splice(i--, 1); continue; } if (D_.full(S, j.ref)) continue; P = R.near(S, at[0], at[1], R.spots(S, it)); }
      else if (j.k === 'wash') { if (!D_.can(S, j.ref)) { S.jobs.splice(i--, 1); continue; } P = D_.near(S, w, 'back'); P = P && P[1]; }
      else if (WASH[j.k]) { if (!target(S, j) || j.k === 'supply' && !canSupply(S, j.ref) || j.k === 'empty' && !canEmpty(S, j.ref)) { S.jobs.splice(i--, 1); continue; } P = goal(S, j, at) && (rack(S, at) || at); if (P === at) j.nr = 1; else delete j.nr; }
      else if (j.k === 'batch') { it = item(S, j.ref.split('/')[0]); if (!it || !C.shop.canBatch(S, j.ref)) { S.jobs.splice(i--, 1); continue; } P = R.near(S, at[0], at[1], R.spots(S, it)); j.eq = it.id; }
      else if (j.k === 'slice') { if (!C.cake.can(S, j.ref)) { S.jobs.splice(i--, 1); continue; } if (C.cake.busy(S, j)) continue; it = item(S, j.ref.split('/')[0]); P = R.near(S, at[0], at[1], R.spots(S, it)); j.eq = it.id; }
      else if (j.k === 'tray') { it = C.shop.ready(S, j.ref); if (!it) { S.jobs.splice(i--, 1); continue; } P = R.near(S, at[0], at[1], R.spots(S, it)); }
      else if (j.k === 'haul') { if (!C.shop.canHaul(S, j.ref)) { S.jobs.splice(i--, 1); continue; } P = R.near(S, at[0], at[1], R.spots(S, C.shop.dock(S))); }
      else if (j.k === 'fill') { if (!C.shop.lack(S, j.ref).length) { S.jobs.splice(i--, 1); continue; } P = R.near(S, at[0], at[1], R.spots(S, item(S, j.ref))) && C.shop.depot(S); var rk = P && C.shop.source(S, j.ref, w); if (rk) { j.rk = rk; P = R.near(S, at[0], at[1], R.spots(S, item(S, rk))); } else delete j.rk; }
      else { it = S.spots.filter(function (s) { return s.id === j.ref; })[0]; if (!it) { S.jobs.splice(i--, 1); continue; } P = [it.x, it.y]; }
      if (!P || !go(S, w, P[0], P[1])) continue; if (WASH[j.k]) hold_(S, j); j.by = w.id; w.job = j.id; w.st = 'go'; w.step = 0; w.t = 0; return;
    }
  }
  function nearCell(it, a) { var s = C.fuSize(it.k, it.d); return { x: Math.max(it.x, Math.min(it.x + s[0] - 1, a.x)), y: Math.max(it.y, Math.min(it.y + s[1] - 1, a.y)) }; }
  function done(S, w) { C.shop.unbox(S, w); D_.drop(S, w); C.area.did(S, w.job); S.jobs = S.jobs.filter(function (j) { return j.id !== w.job; }); w.job = ''; w.st = 'idle'; w.t = 0; w.carry = ''; delete w.tray; w.tx = null; }
  /* 某一種工作現在有哪些可以做：對每一件呼叫 best(種類, 對象, 急不急)，數字越小越急 */
  function each(S, w, t, late, old, best, free) {
    if (t === 'oven' || t === 'bar' || t === 'stove') { if (PS(S) && (w.k !== 'manager' || S.workers.some(function (x) { return x.k === 'chef' || x.k === 'barista'; })) && open_(S).length) Object.keys(S.orders).forEach(function (x) { var o = S.orders[x]; if (canPut(S, o) && C.md[o.dish].eq === t && old(o.r) && (!F.pass.two || spare_(S, w, o))) best('cook', x, G_(S, o.g).pat - 1e4 - C.vip.rush(S, G_(S, o.g), S.now - o.t) * 1e3); }); if (!free(S, t).length) return; Object.keys(S.orders).forEach(function (x) { var o = S.orders[x], g = o.st === 'new' && C.md[o.dish].eq === t && old(o.t) && G_(S, o.g); if (g && !D_.miss(S, o) && Object.keys(C.md[o.dish].use).every(function (q) { return E.have(S, q) >= C.md[o.dish].use[q]; })) best('cook', x, g.pat - C.vip.rush(S, g, S.now - o.t) * 1e3); }); }
    else if (t === 'serve') Object.keys(S.orders).forEach(function (x) { var o = S.orders[x]; if (o.st === 'ready' && !(o.sk && D_.miss(S, o)) && (!late || S.now - (o.r || 0) >= late) && (!PS(S) || !held_(S, x) && direct(S, o) && mayTake(S, w, o) && !stayOn(S, o))) best('serve', x, urge(S, w, o)); }), F.more && S.guests.forEach(function (g) { if (g.st === 'call' && g.t >= late) best('serve', g.id, 1000 - g.t - C.vip.rush(S, g, 0) * 500); });
    else if (t === 'pay') S.guests.forEach(function (g) { if (g.st === 'pay' && g.ready && g.t >= late && !C.conv.self(S, g)) best('pay', g.id, g.pat); });
    else if (t === 'batch') { C.bday.list(S, w).forEach(function (x) { best('slice', x[0], x[1]); }); C.cake.list(S, w).forEach(function (x) { best('slice', x[0], x[1]); }); C.shop.batches(S, w, free).forEach(function (x) { best('batch', x[0], x[1]); }); } else if (t === 'tray') C.shop.trays(S, w).forEach(function (x) { best('tray', x, 0); });
    else if (t === 'clean') { Object.keys(S.dirty).forEach(function (x) { if (!D_.full(S, x)) best('clean', x, 0); }); var du = D_.due(S, w); if (du) D_.fac(S, 'sink').forEach(function (x) { best('clean', x.id, du > 1 ? -1.5 : .5); }); if (HY(S)) dirtyWc(S, w, best); } else if (t === 'fill') { var hd = C.shop.held(S, w); C.shop.list(S).forEach(function (x) { if (!C.rset.turn(S, w, x.id)) return; var p = C.shop.rank(S, x.id), u = C.shop.under(S, x.id); if ((p < C.rset.due(S, x.id) || u) && C.shop.lack(S, x.id, w, hd).length) best('fill', x.id, (u ? Math.min(p, 0) : p) + (C.rset.shut(S, x.id) ? 3 : 0) - (C.rset.mine(S, w, x.id) ? 2 : 0)); }); C.shop.hauls(S).forEach(function (x) { best('fill', x[0], x[1]); }); } else S.spots.forEach(function (s) { best('sweep', s.id, 0); });
  }
  /* 員工找工作：依職業的順序找第一件做得到的。玩家排隊但還沒動手的工作，也可以接過去 */
  function find(S, w) {
    var own = {}, can = C.job[w.k].can, late = w.k === 'manager' ? F.staff.bossLate : 0, i, t, b = null, bp = 1e9, off = function (key) { var j = own[key], p = j && !j.by && S.workers.filter(function (x) { return !x.k && x.id === j.want; })[0]; return j && !(p && p.job); }, old = function (o) { return S.now - o >= late; }; S.jobs.forEach(function (j) { own[j.key] = j; });
    if (C.area.custom(S, w)) return C.area.scan(S, w, can, function (t, cb) { each(S, w, t, late, old, cb, function (S, r) { return C.area.eqs(S, w, r, freeEq(S, r), 1e9); }); }, off, function (k, ref) { var q = k + ':' + ref, had = own[q], was = had && had.want; if (had) had.want = w.id; else if (addJob(S, k, ref, w.id)) return false; next(S, w); if (w.job) return true; if (had) had.want = was; else S.jobs = S.jobs.filter(function (j) { return j.key !== q; }); return false; });
    for (i = 0; i < can.length; i++) {
      t = can[i]; if (w.off[t]) continue; b = null; bp = 1e9; var best = function (k, ref, p) { if (p < bp && !off(k + ':' + ref)) { bp = p; b = [k, ref]; } };
      each(S, w, t, late, old, best, freeEq);
      if (b) { var had = own[b[0] + ':' + b[1]], was = had && had.want; if (had) had.want = w.id; else if (addJob(S, b[0], b[1], w.id)) continue; next(S, w); if (w.job) return; if (had) had.want = was; else S.jobs = S.jobs.filter(function (j) { return j.key !== b[0] + ':' + b[1]; }); }
    }
  }
  /* 沒事做的時候站的位置：廚師在爐邊、咖啡師在吧台、收銀員在櫃台後面，其他人散在門口附近 */
  function home(S, w) {
    if (F.stand) return C.stand.home(S, w, avoid); var L = S.workers.filter(function (x) { return x.k && W.on(x) && (x.k === w.k || C.job[x.k].can[0] === 'serve' && C.job[w.k].can[0] === 'serve'); }), i = L.indexOf(w), az = C.area.home(S, w, avoid); if (az) return az; return R.memo(S, 'h' + w.k + i, function () {
      var a = [], put = function (r) { R.role(S, r).forEach(function (it) { a = a.concat(r === 'register' ? R.staffSpots(S, it).slice(0, 1) : R.spots(S, it)); }); }; if (w.k === 'chef') { put('stove'); put('oven'); } else if (w.k === 'barista') put('bar'); else if (w.k === 'cashier') put('register'); if (i < a.length) return a[i];
      var e = R.entry(S), av = avoid(S), m = R.dist(S, e[0], e[1]), c = [], q, n = w.k === 'cleaner' ? 5 : w.k === 'manager' ? 3 : 2; for (q = 0; q < m.length; q++) if (m[q] >= n && !av[q] && !R.role(S, 'chair').some(function (s) { return Math.abs(s.x - q % S.W) + Math.abs(s.y - Math.floor(q / S.W)) < 2; })) c.push([m[q], q]); c.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; }); if (!c.length) return e; q = c[Math.min(c.length - 1, (i - a.length) * 3)][1]; return [q % S.W, Math.floor(q / S.W)];
    });
  }
  function helper(S, w, dt) { // 員工的一步；回傳 false＝這一步不工作
    var P = F.staff, D = S.day, h; if (D.st !== 'closed' && w.duty && !w.owe) w.sec = Math.min(F.daySec, w.sec + dt); if (w.job) return true; if (!W.on(w)) return false;
    if (w.rest) { w.en = Math.min(100, w.en + P.rest * dt); if (w.en >= P.wake) w.rest = 0; } else if (w.en < P.low) { w.rest = 1; w.mood = Math.max(0, w.mood + P.mood.tired); }
    if (!w.rest && HY(S) && S.jobs.some(function (j) { return j.want === w.id && !j.by; })) { next(S, w); if (w.job) return true; } // 店主指派的打掃
    if (!w.rest && (w.think -= dt) <= 0) { w.think = P.think; find(S, w); if (w.job) return true; } h = home(S, w); if (h) go(S, w, h[0], h[1]); return true;
  }
  function did(S, w) { if (!w.k && S.help >= 0) S.help++; if (w.u && S.co) S.co[w.u] = (S.co[w.u] || 0) + 1; var l = W.did(S, w); if (l) ev('slv', w); }
  function worker(S, w, dt) {
    if (w.k && !helper(S, w, dt)) return; var K = F.worker, V = K.speed * W.walkFx(S, w), X = W.workFx(S, w), j = w.job && S.jobs.filter(function (x) { return x.id === w.job; })[0], o, g, it; if (w.job && !j) done(S, w); if (!w.job && !w.k) next(S, w); if (!w.job) { walk(w, V, dt); return; }
    j = S.jobs.filter(function (x) { return x.id === w.job; })[0]; o = j.o && S.orders[j.o];
    if (w.tray && w.tray.some(function (i) { return !S.orders[i]; })) { if (!w.box) ev('drop', w); w.tray = w.tray.filter(function (i) { return S.orders[i]; }); if (!w.tray.length) delete w.tray; } if (j.o && !o) { if (w.carry && !w.box) ev('drop', w); if (!onward(S, w, j)) wrapUp(S, w, j); return; } // 客人等不到、訂單已經結束
    if (j.k === 'clean' && !S.dirty[j.ref] && !w.dw || j.k === 'pay' && (!(g = G_(S, j.ref)) || g.st !== 'pay') || j.k === 'ask' && (!(g = G_(S, j.ref)) || g.st !== 'call')) return done(S, w);
    var hy = WASH[j.k]; if (hy && !target(S, j)) return done(S, w);
    if (w.st === 'go') { if (!walk(w, V, dt)) return; w.st = 'do'; w.t = 0; it = hy ? w.step ? j.k !== 'mop' && nearCell(item(S, fac(j)), w) : !j.nr && rackBy(S, w) : j.k === 'wash' || j.k === 'clean' && w.step ? (D_.near(S, w, j.k === 'clean' || !w.step ? 'back' : w.step < 2 ? 'sink' : 'ware') || [])[0] : j.k === 'sweep' ? null : j.k === 'tray' ? w.step ? item(S, w.to) : C.shop.ready(S, j.ref) : j.k === 'batch' || j.k === 'slice' ? item(S, j.eq) : j.k === 'haul' ? w.step ? null : C.shop.dock(S) : j.k === 'fill' ? w.step ? item(S, j.ref) : j.rk ? item(S, j.rk) : null : j.k === 'cook' ? item(S, j.eq) : j.k === 'put' ? nearCell(item(S, w.step ? j.ct : o.eq), w) : j.k === 'serve' ? w.step ? item(S, G_(S, o.g).seat) : o.ct ? nearCell(item(S, o.ct), w) : item(S, o.sk || o.eq) : j.k === 'ask' ? item(S, g.seat) : j.k === 'pay' ? item(S, g.ready || S.regOf[g.id]) : item(S, j.ref); if (it) face(w, it.x, it.y); if (j.k === 'pay' || j.k === 'ask') g.busy = 1; return; }
    w.t += dt * X; if (hy) return wipe(S, w, j); if (j.k === 'slice') { o = C.cake.work(S, w, j); if (o === 'did') did(S, w); if (o) done(S, w); return; } if (j.k === 'fill' || j.k === 'haul' || j.k === 'tray' || j.k === 'batch') { o = C.shop[j.k === 'fill' ? 'work' : j.k === 'haul' ? 'haul' : j.k === 'tray' ? 'tray' : 'start'](S, w, j, w.t); if (o === 'did') did(S, w); if (o) done(S, w); return; }
    if (j.k === 'wash') return rinse(S, w, j); if (j.k === 'clean' && w.step) { if (!D_.on(S) || w.t >= F.ware.put) { did(S, w); done(S, w); } return; }
    if (j.k === 'clean' && w.dw && !S.dirty[j.ref]) { if (!head(S, w, 'back', 1)) done(S, w); return; } // 順路要收的那一桌已經不用收了
    if (j.k === 'cook' && w.t >= K.cook) {
      if (D_.on(S) && S.dw.c[D_.of(o.dish)] < 1) return done(S, w); var c = E.takeIng(S, C.dish[o.dish].use); if (c < 0) { if (!w.k) ev('short', o); return done(S, w); } o.cost = c; D_.take(S, o); o.st = 'cook'; o.eq = j.eq; o.q = quality(S, o.dish, w); S.eq[j.eq] = { o: o.id, t: 0, sec: Math.round(C.dish[o.dish].sec * E.gearFx(S, j.eq) * 10) / 10 }; ev('cook', o); did(S, w); done(S, w);
    } else if (j.k === 'put' && !w.step && w.t >= F.pass.plate) {
      var ci = item(S, j.ct), cp = ci && R.near(S, Math.round(w.x), Math.round(w.y), side(S, ci, 1)); if (!cp) return done(S, w); delete S.eq[o.eq]; o.eq = ''; o.st = 'carry'; w.carry = o.id; w.step = 1; w.st = 'go'; w.tx = null; go(S, w, cp[0], cp[1]);
    } else if (j.k === 'put' && w.step && w.t >= K.give) {
      o.st = 'ready'; o.r = S.now; o.ct = j.ct; o.sl = j.sl; ev('put', o); done(S, w); // 放好了才空出手；不算一次工作量，體力和經驗跟以前一樣
    } else if (j.k === 'serve' && !w.step && w.t >= K.take) {
      var ex = extra(S, w, o); if (ex.length && w.t < K.take + F.pass.two.more * ex.length) return; if (o.sk) { if (D_.on(S) && S.dw.c[D_.of(o.dish)] < 1) return done(S, w); D_.take(S, o); } else if (!o.ct) delete S.eq[o.eq]; o.eq = ''; lift(S, o); w.carry = o.id; if (ex.length) { w.tray = ex.map(function (q) { lift(S, q); S.jobs = S.jobs.filter(function (x) { return x.key !== 'serve:' + q.id; }); return q.id; }); } ev('take', w); toTable(S, w, o);
    } else if (j.k === 'serve' && w.step && w.t >= K.give) {
      g = G_(S, o.g); o.st = 'served'; o.sat = satisfy(S, o, S.now - o.t); g.sat = o.sat.all; if (F.rev && g.ev) { served(S, g, o); C.vip.serve(S, g, w, S.now - o.t); } if (!g.rt) { g.st = 'eat'; g.t = 0; g.wait = between(S, F.guest.eat); } if (o.gi) S.day.s.sv = (S.day.s.sv || 0) + 1; ev('serve', g); did(S, w); if (!onward(S, w, j)) wrapUp(S, w, j);
    } else if (j.k === 'ask') {
      if (w.t < F.more.take) return; var x = offer(S, reserved(S)).indexOf(g.wd) >= 0 ? g.wd : choose(S, g); if (x) { newOrder(S, g, x); note(S, g, 'r', g.at); delete g.wd; g.busy = 0; g.st = 'food'; g.t = 0; setPat(g, 1); ev('order', g); } else rise(S, g); did(S, w); done(S, w);
    } else if (j.k === 'pay' && g.buy) {
      if (w.t < (K.pay + F.shop.pay * g.buy.cart.length + C.cake.slow(g)) * E.gearFx(S, g.ready || S.regOf[g.id])) return; if (ring(S, g)) did(S, w); done(S, w);
    } else if (j.k === 'pay' && w.t >= K.pay * E.gearFx(S, g.ready || S.regOf[g.id])) {
      feel(S, g); var L = bills(S, g), up = 0, sum = 0, top = 0, c0 = 0; L.forEach(function (x) { if (!finish(S, x, 'paid')) return; if (c0++) { S.day.s.more = (S.day.s.more || 0) + 1; } if (x !== L[L.length - 1]) rate(S, x.sat.all); rated(g, x !== L[L.length - 1] ? x.sat.all : g.sat, [x.dish]); up = E.addExp(S, Math.round(E.gain(S, x.dish) * (S.day.ev ? S.day.ev.exp : 1))) || up; sum += x.got; top = Math.max(top, x.q); });
      if (c0) { C.rep.add(S, 'cafe', 'g', 1); C.rep.add(S, 'cafe', 's', g.sat); if (F.rev && g.t > F.rev.pay) note(S, g, 'p', S.regOf[g.id], g.t, 1); if (g.m && F.more) S.ar = Math.round(((S.ar || 1) + (c0 - (S.ar || 1)) * F.more.ema) * 1e4) / 1e4; paid(S, g); delete g.tab; ev('pay', { g: g, v: sum, q: top, t: c0 }); if (up) ev('lv', S.lv); did(S, w); } done(S, w);
    } else if (j.k === 'clean' && w.t >= K.clean) { if (D_.full(S, j.ref)) return done(S, w); delete S.dirty[j.ref]; S.tot.clean++; ev('clean', w); if (D_.clear(S, w, j.ref)) { if (pick2(S, w, j)) return; if (head(S, w, 'back', 1)) return; } did(S, w); done(S, w); }
    else if (j.k === 'sweep' && w.t >= K.sweep) { S.spots = S.spots.filter(function (s) { return s.id !== j.ref; }); S.tot.clean++; ev('clean', w); did(S, w); done(S, w); }
  }
  function ring(S, g) { // 買商品的客人付款：收銀員和自助結帳機共用，同一位客人只會成功一次
    var cart = g.buy.cart.map(function (c) { return c[0]; }), me = C.conv.self(S, g), r = C.shop.checkout(S, g), u2; g.busy = 0; if (!r) { leave(S, g, 'leave', ''); return false; }
    C.reg.spend(S, g.id, r.v); if (me) C.conv.count(S, 's'); feel(S, g); if (F.rev && g.ev) { if (g.t > F.rev.pay) note(S, g, 'p', S.regOf[g.id], g.t, 1); if (scene(S, g, '', decorScore(S), cleanScore(S))) note(S, g, 'd'); if (C.rset.rich(S, cart)) note(S, g, 'v'); if (g.buy.wp > 1) note(S, g, 'g'); C.bday.paid(S, g, r.v); rated(g, g.sat, cart); }
    u2 = E.addExp(S, r.exp); paid(S, g); ev('pay', { g: g, v: r.v, q: 0, n: r.n }); if (u2) ev('lv', S.lv); return true;
  }
  function head(S, w, r, step) { var q = D_.near(S, w, r); if (!q) return false; w.step = step; w.st = 'go'; w.tx = null; go(S, w, q[1][0], q[1][1]); return true; } // 端著餐具走到下一座設備
  function pick2(S, w, j) { // 順路再收一桌：同一份工作換成那一桌
    var t = D_.more(S, w), p = t && R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, item(S, t))); if (!p) return false; did(S, w); S.jobs = S.jobs.filter(function (x) { return x.ref !== t; }); j.ref = t; j.key = 'clean:' + t; w.st = 'go'; w.t = 0; w.tx = null; go(S, w, p[0], p[1]); return true;
  }
  function rinse(S, w, j) { // 洗碗：回收櫃拿一批 → 洗碗台洗 → 端回餐具櫃。中途設備不見了就把手上的放回去
    if (!D_.on(S)) return done(S, w); if (!w.step) { if (w.t < F.ware.put) return; if (!D_.load(S, w)) return done(S, w); var it = item(S, j.ref), p = it && R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, it)); if (!p) return done(S, w); w.step = 1; w.st = 'go'; w.tx = null; go(S, w, p[0], p[1]); return; }
    if (w.step < 2) { if (w.t < D_.sec(w)) return; w.dc = 1; ev('rinse', { x: w.x, y: w.y, id: j.ref }); if (!head(S, w, 'ware', 2)) done(S, w); return; } if (w.t < F.ware.put) return; did(S, w); done(S, w);
  }
  function served(S, g, o) { // 上菜時能確定的事；不好的先記，氣泡才會先說
    var Q = F.rev, c = item(S, g.seat), t = c && R.tableOf(S, c), w = S.now - o.t, nice, q; g.at = t ? t.id : ''; if (F.want && !S.race) { q = S.day.s.wt = S.day.s.wt || [0, 0]; q[0] += Math.round(w); q[1]++; } if (w > Q.wait) note(S, g, 'w', g.at, w); C.mind.heal(S, g, 'W'); if (F.mind && o.sat.clean >= F.mind.clean) C.mind.hit(S, g, 'C'); nice = scene(S, g, g.at, o.sat.decor, o.sat.clean); if (o.q >= Q.fine) note(S, g, 'q', g.at, o.dish); if (w <= Q.fast) note(S, g, 'f', g.at, w); if (nice) note(S, g, 'd');
  }
  function paid(S, g) { rate(S, g.sat); g.st = 'review'; g.t = 0; g.o = ''; g.busy = 0; g.say = pick(S, C.say[g.sat >= 75 ? 'good' : g.sat >= 50 ? 'ok' : 'bad'], function () { return 1; }); S.payq = S.payq.filter(function (i) { return i !== g.id; }); }
  function grade(S, dish) { var L = F.qOdds[E.mlv(S, dish)]; return pick(S, [0, 1, 2, 3, 4], function (i) { return L[i]; }); } // 成品的品質：看這道料理的熟練度，不算員工能力
  function quality(S, dish, w) { var L = F.qOdds[E.mlv(S, dish)], q = pick(S, [0, 1, 2, 3, 4], function (i) { return L[i]; }); if (w && w.k && L[q + 1] && rnd(S) < w.ab * F.staff.fine) q++; S.mast[dish] = (S.mast[dish] || 0) + 1; if (q > 1) S.tot.fine++; return q; }

  /* ---------- 一步 ---------- */
  function step(S) {
    var dt = F.tick, D = S.day; S.now = Math.round((S.now + dt) * 10) / 10;
    if (D.st === 'open') {
      D.t += dt; if (D.t >= F.daySec) close(S);
      else if (!S.hold && passable(S) && (S.next -= dt) <= 0) { var m = perMin(S); if (F.more && !S.race && S.ar) m /= 1 + (S.ar - 1) * F.more.drag; if (m > 0) { if (S.guests.filter(function (g) { return !g.buy && (!g.wc || g.rt); }).length < R.seats(S).length + F.traffic.wait + C.line.more(S) + 3) spawn(S); S.next = 60 / m * (0.55 + rnd(S) * 0.9); } else S.next = 5; }
    }
    C.land.step(S, dt); C.shop.step(S, dt); C.bday.step(S);
    Object.keys(S.eq).forEach(function (k) { var q = S.eq[k], o = S.orders[q.o]; if (!o) { delete S.eq[k]; return; } if (o.st === 'cook' && (q.t += dt) >= q.sec) { o.st = 'ready'; o.r = S.now; ev('ready', o); } });
    if (S.guests.length) { var qi = { w: 0 }, av = avoid(S); S.guests.slice().forEach(function (g) { R.as(S, g, function () { guest(S, g, dt, qi, av); }); }); if (S.guests.some(function (g) { return g.gone; })) { S.guests = S.guests.filter(function (g) { if (g.gone && S.regOf) delete S.regOf[g.id]; return !g.gone; }); } }
    S.workers.forEach(function (w) { worker(S, w, dt); }); if (S.workers.some(function (w) { return w.bye && !w.job; })) S.workers = S.workers.filter(function (w) { return !w.bye || w.job; }); // 要離開的合作玩家，做完手上的事才走
    if (S.auto.on && D.st !== 'closed' && Math.round(S.now * 10) % (F.auto.every * 10) === 0 && W.has(S, 'manager') && E.restock(S, S.auto.keep, W.plan(S))) ev('stock');
    if (S.auto.goods && D.st !== 'closed' && Math.round(S.now * 10) % (F.auto.every * 10) === 20 && W.has(S, 'manager') && C.shop.restock(S, W.plan(S)) + C.cake.restock(S, W.plan(S)) + C.bday.restock(S, W.plan(S))) ev('stock');
    if (S.auto.on && SP(S) && D.st !== 'closed' && Math.round(S.now * 10) % (F.auto.every * 10) === 30 && W.has(S, 'manager') && supAuto(S, W.plan(S))) ev('stock');
    if (HY(S) && Math.round(S.now * 10) % 10 === 0 && S.jobs.some(function (j) { return !j.by && /^w/.test(j.want); })) S.jobs = S.jobs.filter(function (j) { var w = W.get(S, j.want); return j.by || !/^w/.test(j.want) || w && W.on(w); }); // 指派的人下班或離職：取消
    if (D.st === 'closing' && !S.guests.length) { endDay(S); }
  }
  /* 現在卡在哪裡：回傳 pay、ready、eq:設備、cook、dirty 或空字串 */
  function jam(S) {
    var J = F.jam, n = 0, r = 0, full = {}, e; if (S.payq.length > J.pay) return 'pay'; Object.keys(S.orders).forEach(function (k) { var o = S.orders[k]; if (o.st === 'ready') r++; else if (o.st === 'new') { n++; full[C.md[o.dish].eq] = (full[C.md[o.dish].eq] || 0) + 1; } }); if (r > J.ready || Object.keys(full).some(function (q) { return R.role(S, q).every(function (it) { var p = S.eq[it.id]; return p && S.orders[p.o] && S.orders[p.o].st === 'ready'; }); })) return 'ready'; // 有人點餐，但能用的設備全被做好的餐點佔著
    if (D_.on(S)) { e = {}; Object.keys(S.orders).forEach(function (k) { var o = S.orders[k], q = o.st === 'new' && D_.miss(S, o); if (q) e[q] = (e[q] || 0) + 1; }); e = Object.keys(e).sort(function (a, b) { return e[b] - e[a]; })[0]; if (e && n > 1) return 'ware:' + e; if (Object.keys(S.dirty).some(function (t) { return D_.full(S, t); })) return 'back'; }
    if (n > J.cook) { e = Object.keys(full).sort(function (a, b) { return full[b] - full[a]; })[0]; return freeEq(S, e).length ? 'cook' : 'eq:' + e; } return Object.keys(S.dirty).length > J.dirty ? 'dirty' : '';
  }
  function passable(S) { return R.memo(S, 'ok', function () { return R.check(S).ok; }); } // 營業中改了配置又走不通：先不接新客人，改好就恢復
  function open(S) { var c = R.check(S); if (!c.ok) return c.err[0].t; if (S.day.st !== 'closed') return '已經在營業了'; S.day = { no: S.day.no + 1, st: 'open', t: 0, s: Object.assign(E.stat(), keep(S.day)) }; var b = C.event.boost(S); if (b) S.day.ev = b; S.next = 2; S.hold = false; ev('open'); return ''; }
  function keep(d) { return d.st === 'closed' && !d.done ? { other: d.s.other, buy: d.s.buy, wage: d.s.wage } : {}; } // 開店前買的家具和食材算在當天
  function close(S) { if (S.day.st !== 'open') return; S.day.st = 'closing'; ev('closing'); }
  function endDay(S) { C.bday.night(S); C.shop.spoil(S); var D = S.day, owe = W.payday(S); D.st = 'closed'; D.done = 1; S.tot.days++; E.toCal(S, D.s); W.market(S); S.hist.push(Object.assign({ owe: owe, no: D.no, at: S.wall || 0, sec: Math.round(D.t), rate: Math.round(S.rate * 100) / 100 }, D.s)); if (S.hist.length > F.keepDays) S.hist.shift(); trimWc(S); C.rep.trim(S); C.want.trim(S); C.rset.trim(S); C.news.run(S); delete S.seen; S.day = { no: D.no, st: 'closed', t: 0, s: E.stat() }; ev('day', S.hist[S.hist.length - 1]); }
  function clear(S) { // 立刻清場：進行中的訂單照規則取消，不影響評價
    S.guests.slice().forEach(function (g) { bills(S, g).forEach(function (o) { finish(S, o, 'cancel'); }); C.bus.back(S, g); C.shop.back(S, g); if (g.ate || g.st === 'eat') { var c = g.seat && item(S, g.seat), t = c && R.tableOf(S, c); if (t) S.dirty[t.id] = 1; } });
    S.guests = []; delete S.wcq; S.payq = []; S.regOf = {}; S.eq = {}; S.jobs = []; S.workers.forEach(function (w) { done(S, w); w.p = []; w.x = Math.round(w.x); w.y = Math.round(w.y); }); if (S.day.st === 'closing') endDay(S);
  }
  function settleWorkers(S) { S.workers.forEach(function (w) { var x = Math.round(w.x), y = Math.round(w.y); w.p = []; w.tx = null; if (!R.free(S, x, y)) { var e = R.entry(S), m = R.dist(S, e[0], e[1]), b = 1e9; for (var i = 0; i < m.length; i++) if (m[i] >= 0) { var d = Math.abs(i % S.W - x) + Math.abs(Math.floor(i / S.W) - y); if (d < b) { b = d; w.x = i % S.W; w.y = Math.floor(i / S.W); } } } else { w.x = x; w.y = y; } }); S.spots = S.spots.filter(function (s) { return R.free(S, s.x, s.y); }); } // 建造後，人不能站在家具裡
  C.stand.of = function (S, w) { return home(S, w); }; C.hy = { on: HY, parts: parts, lvl: lvl, wet: wet, used: used, cleaning: scrubbing, shut: shut, sec: wipeSec, act: hyAct, packs: packs, fit: hyFit, sup: SP, left: left, trash: trash, what: what, spare: spare, fac: fac, canSupply: canSupply, canEmpty: canEmpty, forget: forget, op: OP, aro: aro, conf: conf, owner: owner, scent: scent, kind: good_, unown: function (S, who) { var o = S.wst && S.wst.o; if (o) Object.keys(o).forEach(function (id) { if (o[id] === who) own_(S, id, ''); }); } };
  C.pass = { on: PS, list: counters, side: side, orders: onIt, gap: gap, open: open_, busy: held_, direct: direct, at: passAt, canPut: canPut, first: first, steps: steps, fit: passFit, hold: hold, conf: pc, team: team, tray: tray, edit: edit, purge: purge, knows: job_, table: tabOf, two: function () { return !!F.pass && !!F.pass.two; } };
  C.rev = { GOOD: GOOD, star: star, held: held, handle: handle, fit: revFit };
  C.sim = { offer: offer, kit: { grade: grade, note: note, ev: ev, rnd: rnd, between: between, pick: pick, go: go, walk: walk, face: face, spawn: spawn, setPat: setPat, standBy: standBy, leave: leave, trip: trip, off: off, takeSeat: takeSeat, seatFree: seatFree, avoid: avoid, stand: stand, sit: sit, rise: rise, after: after }, step: step, passable: passable, open: open, close: close, clear: clear, settle: settleWorkers, addJob: addJob, guest: G_, go: go, home: home, jam: jam, menu: menu, canMake: canMake, servings: servings, clean: cleanScore, decor: decorScore, perMin: perMin, finish: finish, bills: bills, worth: worth, spawn: spawn, satisfy: satisfy, speed: speedScore };
})(typeof window !== 'undefined' ? window : globalThis);
