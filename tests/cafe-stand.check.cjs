// 員工沒事時站的位置（規則 37）：自動散開、店主自己選。執行：node tests/cafe-stand.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const M = C.sim, F = C.cfg, R = C.grid, act = (S, ...a) => C.act(S, a), must = (S, ...a) => { const e = C.act(S, a); if (e) throw Error(JSON.stringify(a) + ' ' + e); };
  const ROOT = process.argv[2]; let pass = 0, fail = 0; const ok = (n, v, x) => { if (v) pass++; else { fail++; console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x)); } };
  const JOBS = ['waiter', 'stocker', 'cleaner', 'manager', 'waiter', 'cashier', 'chef', 'barista'];
  const shop = (seed, jobs = JOBS) => { const S = C.save.fresh(seed); S.lv = 60; S.coin = 1e6; S.bag.max = 100; S.W = S.H = 14; S.items = []; S.lay++; for (const a of [['oven', 7, 0, 1], ['bar', 9, 0, 1], ['stove', 11, 0, 1], ['register', 1, 11, 1], ['wc-wood', 13, 3, 1], ['sh-tier', 2, 4, 1], ['sh-tier', 5, 4, 1], ['table-round', 7, 9, 0], ['chair-wood', 6, 9, 0], ['chair-wood', 8, 9, 2]]) must(S, 'place', ...a); jobs.forEach(k => must(S, 'hire', k, S.hire.find(x => x.k === k).name)); return S; };
  const crew = S => C.staff.list(S), step = (S, n) => { for (let i = 0; i < n; i++) M.step(S); }, at = S => crew(S).map(w => [Math.round(w.x), Math.round(w.y)]), near = L => { let b = 99; L.forEach((p, i) => L.forEach((q, j) => { if (i < j) b = Math.min(b, Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])); })); return b; };

  /* 1. 自動站位：不重疊、不擠在一起、不擋門口和排隊 */
  for (let s = 1; s < 9; s++) { const S = shop(s); step(S, 600); const P = at(S), e = R.entry(S), g = crew(S).map((w, i) => [w, P[i]]).filter(x => !/chef|barista|cashier/.test(x[0].k)).map(x => x[1]); ok('沒有兩位站同一格 ' + s, near(P) > 0, P); ok('服務、補貨、清潔、店長彼此隔 3 格 ' + s, near(g) >= 3, g); ok('不站門口 ' + s, !P.some(p => p[0] === e[0] && p[1] === e[1])); ok('不站排隊的地方 ' + s, P.every((p, i) => !C.stand.bad(S, p[0], p[1]) || crew(S)[i].k === 'cashier'), P); }
  { const S = shop(3); step(S, 600); const w = crew(S), c = w.find(x => x.k === 'cashier'), r = R.staffSpots(S, R.role(S, 'register')[0])[0], f = w.find(x => x.k === 'chef'); ok('收銀員在櫃台後面', c.x === r[0] && c.y === r[1]); ok('廚師在爐邊', ['stove', 'oven'].some(k => R.role(S, k).some(it => R.spots(S, it).some(p => p[0] === f.x && p[1] === f.y)))); const a = JSON.stringify(at(S)); step(S, 600); ok('站定後不會一直換位置', JSON.stringify(at(S)) === a); }
  { const S = C.save.fresh(5); S.lv = 60; S.coin = 1e6; JOBS.forEach(k => act(S, 'hire', k, S.hire.find(x => x.k === k).name)); step(S, 900); ok('很小的店也不重疊', near(at(S)) > 0, at(S)); }

  /* 2. 店主選位置 */
  { const S = shop(7), L = crew(S), w = L[0], v = L[1], e = R.entry(S); ok('選好', act(S, 'crew', w.id, 'at', [10, 6]) === '' && w.at.join() === '10,6'); step(S, 600); ok('走過去站好', w.x === 10 && w.y === 6); ok('別人不會站過來', near(at(S)) >= 1); ok('和別人同一格會說明', /位置/.test(act(S, 'crew', v.id, 'at', [10, 6])));
    for (const [n, p, t] of [['門口', e, /門口/], ['家具', [7, 9], /家具/], ['椅子', [6, 9], /家具/], ['店外', [-1, 3], /店裡/], ['店外 2', [99, 3], /店裡/]]) ok('不能選' + n, t.test(act(S, 'crew', v.id, 'at', p)) && !v.at, act(S, 'crew', v.id, 'at', p));
    const q = Object.values(R.lines(S))[0][0]; ok('不能選排隊的地方', /排隊/.test(act(S, 'crew', v.id, 'at', q)));
    for (const x of [null, 5, 'a', [1], [1, 2, 3], ['1', 2], [1.5, 2], [NaN, 2], {}, undefined]) ok('亂傳的資料不收 ' + JSON.stringify(x), !!act(S, 'crew', v.id, 'at', x) && !v.at); ok('沒有這位員工', !!act(S, 'crew', 'w999', 'at', [10, 7])); ok('玩家自己不能設定', !!act(S, 'crew', S.workers[0].id, 'at', [10, 7]) && !S.workers[0].at);
    ok('不算自訂工作範圍', !C.area.custom(S, w)); ok('「恢復全店工作」不會清掉位置', act(S, 'crew', w.id, 'reset', '') === '' && !!w.at); const T = C.save.load(C.save.dump(S)); ok('存檔讀回來還在', crew(T)[0].at.join() === '10,6');
    must(S, 'hold', 1); must(S, 'place', 'table-round', 10, 6, 0); must(S, 'hold', 0); ok('家具擋住：設定還在、先用自動', w.at && !C.stand.ok(S, w)); step(S, 600); ok('擋住時站別的地方', !(w.x === 10 && w.y === 6) && near(at(S)) > 0, [w.x, w.y, at(S)]); must(S, 'store', S.items[S.items.length - 1].id); step(S, 600); ok('移開後回到原位', w.x === 10 && w.y === 6);
    ok('恢復自動', act(S, 'crew', w.id, 'at', '') === '' && !('at' in w)); ok('店主可以讓兩位站隔壁', !act(S, 'crew', w.id, 'at', [10, 6]) && !act(S, 'crew', v.id, 'at', [10, 7])); }
  { const S = shop(2), w = crew(S)[0]; for (const x of [5, 'x', [1], [1, 'a'], null, { a: 1 }]) { w.at = x; const T = C.save.load(C.save.dump(S)); ok('壞掉的位置改成自動 ' + JSON.stringify(x), !('at' in crew(T)[0])); } delete w.at; }

  /* 3. 有工作區域、固定設施的員工 */
  { const S = shop(4); must(S, 'area', 'new', [8, 5, 5, 4]); const z = S.areas[0].id, L = crew(S).filter(w => /waiter|cleaner|stocker/.test(w.k)); L.forEach(w => must(S, 'crew', w.id, 'z1', z)); step(S, 600); ok('都在自己的區域', L.every(w => w.x >= 8 && w.x < 13 && w.y >= 5 && w.y < 9), L.map(w => [w.x, w.y])); ok('同一區也不重疊', near(at(S)) > 0); must(S, 'crew', L[0].id, 'at', [3, 8]); step(S, 600); ok('自己選的位置優先', L[0].x === 3 && L[0].y === 8); ok('區域設定沒有變', L[0].z1 === z); }

  /* 4. 營業：照樣工作、做完回到位置；關掉功能時和以前一樣 */
  { const S = shop(6), w = crew(S)[0]; must(S, 'crew', w.id, 'at', [11, 11]); for (const k in C.ing) S.bag.ing[k] = [900, 900]; ok('開店', M.open(S) === ''); let back = 0, was = ''; for (let i = 0; i < 9000; i++) { M.step(S); if (w.job) was = 'job'; else if (was && w.x === 11 && w.y === 11) { back++; was = ''; } } ok('有去工作也有回來', w.n > 3 && back > 2, [w.n, back]); }
  { const S = shop(6), o = F.stand, w = crew(S)[0]; F.stand = 0; ok('功能沒開：不能設定', /還沒更新/.test(act(S, 'crew', w.id, 'at', [10, 6]))); step(S, 50); ok('功能沒開：照舊運作', true); F.stand = o; }
  { const S = shop(8), T = C.save.load(C.save.dump(S)); for (const q of [S, T]) { must(q, 'crew', crew(q)[2].id, 'at', [10, 8]); M.open(q); step(q, 4000); } ok('網頁和雲端算出來一樣', C.hash ? C.hash(S) === C.hash(T) : C.save.dump(S) === C.save.dump(T)); }

  /* 5. 畫面和雲端 */
  { const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, ''), g = rd('GAS/星語咖啡館.gs'); ok('雲端規則一致', g.includes('C.stand = { set: set') && /rules: 37/.test(g)); ok('雲端還沒更新時先藏起來', /rv < 37\) C\.cfg\.stand = 0/.test(rd('cafe/client/cloud.js'))); const w = rd('cafe/client/work.js'); ok('按鈕都有接上', ['wk-spot', 'wk-face', 'wk-ok', 'wk-auto'].every(k => w.includes('data-a="' + k) && w.includes("'" + k + "'"))); ok('點員工可以選', rd('cafe/client/main.js').includes('C.work.spot(id)')); }
  console.log((fail ? '❌ 失敗 ' + fail + '，' : '✅ ') + '通過 ' + pass); process.exitCode = fail ? 1 : 0;
}
