// VIP 1（規則 52）：會員等級、VIP 區資格、付費入場、服務費只收一次、優先順序和一般客人的等待上限、V 號碼、心情、沒設定照舊。執行：node tests/cafe-vip52.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const M = C.sim, R = C.grid, V = C.vip, L = C.line, F = C.cfg, fs = require('fs'), path = require('path'), act = (S, ...a) => C.act(S, a), must = (S, ...a) => { const e = C.act(S, a); if (e) throw Error(JSON.stringify(a) + ' ' + e); }, J = JSON.stringify;
  const shop = (seed, tables = [6, 10]) => { const S = C.save.fresh(seed); S.lv = 40; S.coin = 1e7; S.bag.max = 999; S.W = S.H = 14; S.items = []; S.lay++; for (const a of [['register', 2, 12, 1], ['oven', 7, 0, 1], ['bar', 9, 0, 1], ['stove', 11, 0, 1], ['wc-wood', 13, 5, 1]]) must(S, 'place', ...a); for (const y of tables) for (const a of [['chair-wood', 9, y, 0], ['table-round', 10, y, 0], ['chair-wood', 11, y, 2]]) must(S, 'place', ...a); S.day.no = 3; S.day.st = 'open'; S.hold = true; return S; };
  const zone = (S, r = [8, 5, 5, 3], o = {}) => { must(S, 'area', 'new', r); const a = S.areas[S.areas.length - 1]; must(S, 'area', 'wait', a.id, 2); for (const k in o) must(S, 'area', k, a.id, o[k]); return a; };
  const DT = (() => { const S = shop(1), a = S.now; M.step(S); return S.now - a; })();
  const run = (S, sec, f) => { for (let i = 0; i < sec / DT; i++) { M.step(S); if (f && f()) return true; } return false; };
  let no = 0; const one = (S, v) => { M.spawn(S); const g = S.guests[S.guests.length - 1]; delete g.rg; delete g.buy; g.tn = 0; g.pat = g.max = 1e6; if (v !== undefined) { const id = 't' + (++no); S.reg = S.reg || {}; S.reg[id] = Object.assign(J(S.reg) !== '{}' ? JSON.parse(J(S.reg[Object.keys(S.reg)[0]])) : {}, { v }); g.rg = id; } return g; };
  const fit = (S, g) => V.fit(S, g, M.kit.seatFree(S)).map(c => c.y);
  const fillUp = (S, y) => { for (const c of R.seats(S)) if (y === undefined || c.y === y) { const g = one(S); Object.assign(g, { st: 'rest', seat: c.id, x: c.x, y: c.y, d: c.d, sit: 1, p: [], tx: null, wait: 1e9, tab: [], m: { end: 1e9, mx: 99, bud: 0, long: 1 }, ev: [] }); } };

  /* 1. 會員等級 */
  ok('會員門檻', J([0, 299, 300, 999, 1000, 2500, 6000, 12000, 1e6].map(V.level)) === J([0, 0, 1, 1, 2, 3, 4, 5, 5]) && V.name(2) === '白銀會員' && V.name(0) === '');

  /* 2. 設定 */
  { const S = shop(2), a = zone(S); ok('預設：白銀、10%、不開放付費入場', V.low(a) === 2 && V.fee(a) === 10 && !a.vo && V.on(S)); ok('預設由員工收碗盤', C.bus.mode(S, S.items.find(i => i.k === 'table-round')) === 0);
    const bads = [['vlv', 0], ['vlv', 6], ['vlv', 1.5], ['vlv', '2'], ['vfee', -5], ['vfee', 7], ['vfee', 25], ['vfee', null], ['vopen', 2], ['wait', 3]], b = J(S); ok('奇怪的設定不收', bads.every(x => act(S, 'area', x[0], a.id, x[1])) && J(S) === b);
    must(S, 'area', 'vlv', a.id, 4); must(S, 'area', 'vfee', a.id, 20); must(S, 'area', 'vopen', a.id, 1); const Z = C.save.load(C.save.dump(S)); ok('存檔讀回來一樣', J(Z.areas) === J(S.areas) && Z.areas[0].vl === 4 && Z.areas[0].vf === 20 && Z.areas[0].vo === 1);
    must(S, 'area', 'wait', a.id, 1); ok('改成等候區：VIP 設定清掉', a.w === 1 && a.vl === undefined && a.vf === undefined && a.vo === undefined && !V.on(S) && act(S, 'area', 'vlv', a.id, 3)); must(S, 'area', 'wait', a.id, 2); must(S, 'area', 'wait', a.id, 0); ok('改回一般', a.w === undefined && !V.on(S));
    Object.assign(a, { w: 2, vl: 9, vf: 7, vo: 5 }); const Y = C.save.load(C.save.dump(S)).areas[0]; ok('看不懂的設定拿掉', Y.w === 2 && Y.vl === undefined && Y.vf === undefined && Y.vo === undefined); }

  /* 3. 資格 */
  { const S = shop(3), a = zone(S); ok('會員先坐 VIP 區', fit(S, one(S, 1000)).every(y => y === 6)); ok('累積不夠、不是常客：只有普通座位', fit(S, one(S, 999)).every(y => y === 10) && fit(S, one(S)).every(y => y === 10));
    fillUp(S, 10); ok('普通座位滿了，VIP 空著也不能進', !fit(S, one(S)).length && !fit(S, one(S, 400)).length && fit(S, one(S, 5000)).length === 2);
    must(S, 'area', 'vopen', a.id, 1); const t = f => { must(S, 'area', 'vfee', a.id, f); let n = 0; for (let i = 0; i < 400; i++) n += fit(S, { id: 'g' + (i + 500) }).length ? 1 : 0; return n / 400; }, p = [0, 5, 10, 15, 20].map(t); ok('付費入場：服務費越高，願意的人越少', p.every((x, i) => Math.abs(x - F.vip.will[i]) < 0.08), p); must(S, 'area', 'vfee', a.id, 0); const g = one(S); g.buy = { money: 9 }; ok('買完商品的客人不付費入場', !fit(S, g).length); }
  { const S = shop(4), a = zone(S); fillUp(S, 10); must(S, 'area', 'vfee', a.id, 20); ok('服務費太高：會員先坐普通座位，滿了才坐', fit(S, one(S, 3000)).every(y => y === 6)); S.guests = S.guests.filter(g => g.st !== 'rest'); ok('　普通有空位就坐普通', fit(S, one(S, 3000)).every(y => y === 10)); }
  { const S = shop(5); zone(S); const p = R.entry(S); ok('不擋路：VIP 區照樣可以走過去', R.free(S, 8, 5) && R.check(S).ok); void p; }

  /* 4. 服務費：和餐費一起、只收一次、入座後改設定不影響 */
  { const S = shop(6), a = zone(S); for (const k of ['chef', 'barista', 'waiter', 'cashier']) must(S, 'hire', k, S.hire.find(x => x.k === k).name); for (const k in C.ing) S.bag.ing[k] = [9999, 9999]; const g = one(S, 2000); let o = null, seat = 0; const c0 = S.coin; run(S, 30, () => g.seat); ok('入座時記下服務費', g.va === a.id && g.vf === 10 && !g.vp); must(S, 'area', 'vfee', a.id, 20); const got = {}; run(S, 400, () => { for (const k in S.orders) if (S.orders[k].g === g.id) { o = S.orders[k]; got[k] = Object.assign({}, o); } return !S.guests.includes(g); });
    const P = Object.values(got).filter(o => o.got !== undefined || o.st === 'served' || o.st === 'paid'), want = P.reduce((n, o) => n + Math.round(o.price * F.quality[o.q][2] * (S.day.ev ? S.day.ev.inc : 1) * 1.1), 0); ok('每份都是 10%，改設定不影響已經坐下的客人', P.length && Object.values(got).every(o => o.vf === 10), got); ok('收入＝餐費＋服務費，只收一次', S.day.s.inc === want && S.day.s.vi[0] === 1 && S.day.s.vi[1] === 0, [S.day.s.inc, want, S.day.s.vi]); ok('服務費統計對得上', Math.abs(S.day.s.vi[2] - want / 11) <= P.length, [S.day.s.vi, want]); const n = S.day.s.inc; for (const k in got) if (S.orders[k]) M.kit && run(S, 1); ok('離開後不再入帳', S.day.s.inc === n); void c0; void seat; }

  /* 5. 優先順序 */
  { const S = shop(7); zone(S); const g = one(S), v = one(S, 2000); v.va = 'a1'; ok('VIP 先、等 40 秒的一般客人排最前面', V.rush(S, g, 10) === 0 && V.rush(S, v, 10) === 1 && V.rush(S, g, 40) === 2 && V.rush(S, v, 50) === 2); S.areas = []; ok('沒有 VIP 區：沒有優先', V.rush(S, v, 50) === 0); }

  /* 6. 號碼和排隊 */
  { const S = shop(8), a = zone(S, [8, 5, 5, 3]); must(S, 'area', 'new', [0, 0, 7, 9]); must(S, 'area', 'wait', S.areas[1].id, 1); fillUp(S); const g1 = one(S), v1 = one(S, 2000), g2 = one(S); run(S, 12); ok('會員領 V001，一般照樣 A001、A002', [g1, v1, g2].map(L.no).join() === 'A001,V001,A002', [g1, v1, g2].map(x => [x.st, x.qn, x.qv]));
    S.guests = S.guests.filter(g => !(g.st === 'rest' && g.y === 6)); run(S, 2); ok('空出 VIP 座位：叫 V001，一般客人繼續等', v1.seat && !g1.seat && !g2.seat); const w = one(S); run(S, 15); ok('VIP 還有空位，後來的一般客人也不能插隊', !w.seat && !g1.seat); const v2 = one(S, 1500); run(S, 15); ok('後來的會員可以直接坐空著的 VIP 座位', v2.va === a.id && !!v2.seat); S.guests = S.guests.filter(g => g.st !== 'rest'); run(S, 3); ok('空出普通座位：照號碼叫 A001、A002', g1.seat && g2.seat && !w.seat); }

  /* 7. 心情和意見 */
  { const S = shop(9), a = zone(S), w = { k: 'waiter', z1: a.id }, mk = f => { const g = one(S, 2000); g.ev = []; g.va = a.id; if (f) g.vf = f; return g; }, has = (g, c) => J(g.ev).includes('"' + c); let g = mk(10); V.serve(S, g, w, 20); ok('專屬服務生送餐：稱讚', has(g, 'G') && !has(g, 'H')); g = mk(10); V.serve(S, g, { k: 'waiter' }, 20); ok('不是專屬的：沒有', !has(g, 'G')); g = mk(10); V.serve(S, g, w, 46); ok('付了服務費等太久：抱怨', has(g, 'H') && !has(g, 'G')); g = mk(0); V.serve(S, g, w, 46); ok('沒收服務費：不抱怨這一項', !has(g, 'H')); g = one(S); g.ev = []; V.serve(S, g, w, 46); V.sit(S, g); ok('一般座位：不會有 VIP 的意見', !/"[VGH]/.test(J(g.ev))); }

  /* 8. 整天營業 */
  const day = (seed, on, set, n = 1) => { const keep = F.vip; if (!on) F.vip = 0; const S = shop(seed, [3, 6, 10]); S.day.st = 'closed'; S.hold = false; if (set) set(S); for (const k of ['chef', 'barista', 'waiter', 'waiter', 'cashier', 'cleaner']) must(S, 'hire', k, S.hire.find(x => x.k === k && !S.workers.some(w => w.name === x.name)).name); for (let d = 0; d < n; d++) { for (const k in C.ing) S.bag.ing[k] = [9999, 9999]; const e = M.open(S); if (e) throw Error(e); let t = 0; while (S.day.st !== 'closed' && t++ < 20000) { M.step(S); if (on && set) for (const g of S.guests) { const c = g.seat && R.get(S).id[g.seat], a = c && V.at(S, c); if (a && V.tier(S, g) < V.low(a) && !g.vp && g.va !== a.id) throw Error('資格不夠坐進 VIP 區'); } } } F.vip = keep; return S; };
  for (const seed of [51, 52, 53]) { const S = day(seed, 1, S => zone(S, [8, 5, 5, 3], { vopen: 1, vlv: 1 }), 2), h = S.hist[S.hist.length - 1]; ok('整天 ' + seed + '：打得了烊、有付費入場、數字合理', S.day.st === 'closed' && h.vi && h.vi[1] > 0 && h.vi[2] > 0 && h.vi[2] < h.inc * 0.1, [h.vi, h.inc]); }
  { const set = S => must(S, 'area', 'new', [0, 0, 5, 5]); ok('沒設 VIP 區：和關掉功能完全相同', J(day(54, 1, set)) === J(day(54, 0, set))); }
  { const keep = F.vip; F.vip = 0; const S = shop(55); must(S, 'area', 'new', [0, 0, 5, 5]); ok('雲端沒更新：不能設定', /還沒更新/.test(act(S, 'area', 'wait', S.areas[0].id, 2))); F.vip = keep; const Z = shop(56); zone(Z); Z.race = { a: 1 }; ok('比賽不啟用', !V.on(Z)); }
  ok('雲端沒更新時關掉', /rv < 52\) C\.cfg\.vip = 0;/.test(fs.readFileSync(path.join(process.argv[2], 'cafe/client/cloud.js'), 'utf8')));
  console.log((fail ? '❌' : '✅') + ' VIP 區：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
}
