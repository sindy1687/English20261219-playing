// 供應商頁面、自動進貨門檻、預算、保留（規則 29）。執行：node tests/cafe-purchase.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const M = C.sim, R = C.grid, P = C.shop, E = C.econ, U = C.pur, F = C.cfg, act = (S, ...a) => C.act(S, a), must = (S, ...a) => { const e = C.act(S, a); if (e) throw Error(JSON.stringify(a) + ' ' + e); };
  let pass = 0, fail = 0; const ok = (n, v, x) => { if (v) pass++; else { fail++; console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x)); } };
  const shop = seed => { const S = C.save.fresh(seed); S.lv = 40; S.coin = 1e5; S.bag.max = 100; S.W = S.H = 14; S.items = []; S.lay++; S.bag.ing = {}; for (const a of [['register', 2, 12, 1], ['oven', 7, 0, 1], ['bar', 9, 0, 1], ['stove', 11, 0, 1], ['wc-wood', 13, 5, 1], ['table-round', 7, 9, 0], ['chair-wood', 6, 9, 0], ['sh-tier', 2, 5, 1]]) must(S, 'place', ...a); S.menu = ['milktea', 'cocoa']; must(S, 'shset', P.list(S)[0].id, -1, 'teabag'); return S; };
  const hire = (S, ...L) => L.forEach(k => must(S, 'hire', k, S.hire.find(x => x.k === k).name)), start = S => { const e = M.open(S); if (S.day.st !== 'open') throw Error('沒有開店 ' + e); }, run = (S, n) => { for (let i = 0; i < n; i++) M.step(S); };
  const quiet = S => { S.day.st = 'open'; S.day.no = 9; S.hold = true; };

  /* 1. 設定的範圍 */
  { const S = shop(1), h = C.hash(S); ok('預設不多記', U.line(S, 'ing', 'milk', 20).join() === '20,20' && U.left(S) > 1e9); must(S, 'pur', 'ing', 'milk', 5, 60); must(S, 'pur', 'goods', 'teabag', 2, 30); must(S, 'pur', 'bud', '', 1000); must(S, 'pur', 'res', '', 500); const T = C.save.load(C.save.dump(S)); ok('重新整理後設定不變', C.hash(T) === C.hash(S) && T.auto.li.milk.join() === '5,60' && T.auto.bud === 1000); must(S, 'pur', 'ing', 'milk', 0, 0); must(S, 'pur', 'goods', 'teabag', 0, 0); must(S, 'pur', 'bud', '', 0); must(S, 'pur', 'res', '', 0); ok('恢復後和原本一樣', C.hash(S) === h); }
  { const S = shop(2); ok('不合理的設定會擋', [['ing', 'milk', 0, 5], ['ing', 'milk', 6, 5], ['ing', 'milk', 1, 100], ['ing', 'nope', 1, 5], ['goods', 'teabag', 1, 41], ['goods', 'tart', 1, 5], ['bud', '', 777], ['res', '', -1], ['zz', 'milk', 1, 2], ['ing', '__proto__', 1, 2], ['ing', 'milk', 1.5, 3]].every(a => act(S, 'pur', ...a) !== '')); }
  { const o = JSON.parse(C.save.dump(shop(3))); o.auto.li = { milk: [9, 2], nope: [1, 2] }; o.auto.lg = []; o.auto.bud = 777; o.auto.res = 'x'; const T = C.save.load(JSON.stringify(o)); ok('壞掉的設定讀檔時拿掉', ['li', 'lg', 'bud', 'res'].every(k => T.auto[k] === undefined), T.auto); }

  /* 2. 門檻 */
  { const S = shop(4); must(S, 'pur', 'ing', 'milk', 5, 40); S.bag.ing.milk = [5, 20]; E.restock(S, 20, 0); ok('還有 5 份（少於 5 才買）：不買', E.have(S, 'milk') === 5); S.bag.ing.milk = [4, 16]; E.restock(S, 20, 0); ok('剩 4 份：補到 40', E.have(S, 'milk') === 40); ok('其他原料照統一數量', E.have(S, 'tea') === 20); }
  { const S = shop(5); must(S, 'pur', 'goods', 'teabag', 3, 25); S.shop.goods.teabag = [3, 60]; P.restock(S, 0); ok('商品還有 3 件：不買', P.have(S, 'teabag') === 3); S.shop.goods.teabag = [2, 40]; P.restock(S, 0); ok('商品剩 2 件：補到 25', P.have(S, 'teabag') === 25, P.have(S, 'teabag')); }

  /* 3. 預算和保留 */
  { const S = shop(6), c0 = S.coin, cost = S => c0 - S.coin; must(S, 'pur', 'bud', '', 500); must(S, 'pur', 'ing', 'milk', 90, 99); must(S, 'pur', 'ing', 'star', 90, 99); must(S, 'pur', 'goods', 'teabag', 40, 40); E.restock(S, 20, 0); P.restock(S, 0); ok('原料加商品不超過預算', cost(S) <= 500 && cost(S) > 400 && U.used(S) === cost(S), [cost(S), U.used(S)]); const n = C.events().filter(e => e[0] === 'budget').length; E.restock(S, 20, 0); P.restock(S, 0); ok('預算用完只提醒一次', n === 1 && !C.events().some(e => e[0] === 'budget'), n); const c = S.coin; must(S, 'buy', { milk: 50 }); ok('自己買不受預算限制，也不算進預算', S.coin === c - 200 && U.used(S) <= 500); }
  { const S = shop(7); S.coin = 1500; must(S, 'pur', 'res', '', 1000); must(S, 'pur', 'ing', 'milk', 90, 99); must(S, 'pur', 'ing', 'star', 90, 99); E.restock(S, 20, 300); P.restock(S, 300); ok('薪水 300 和保留 1,000 都留下', S.coin >= 1300 && S.coin < 1320, S.coin); S.coin = 100; const t = S.coin; E.restock(S, 60, 300); ok('錢不夠保留時不買', S.coin === t); }
  { const S = shop(8); if (S.sp) { S.sp.tp = 0; must(S, 'pur', 'bud', '', 500); S.day.au = 490; S.auto.on = 1; quiet(S); hire(S, 'manager'); run(S, 200); ok('清潔用品也算在預算裡', U.used(S) <= 500 && S.sp.tp === 0, [U.used(S), S.sp]); } }
  { const S = shop(9); must(S, 'pur', 'bud', '', 500); must(S, 'pur', 'ing', 'milk', 99, 99); must(S, 'pur', 'ing', 'star', 99, 99); S.auto.on = 1; hire(S, 'manager', 'barista', 'waiter', 'cashier'); start(S); run(S, 600); const a = U.used(S); M.close(S); for (let i = 0; i < 20000 && S.day.st !== 'closed'; i++) M.step(S); const b = S.day.au; start(S); ok('新的營業日重新計算', a > 400 && a <= 500 && S.day.st === 'open' && b === undefined && U.used(S) === 0, [a, b, U.used(S)]); }
  { const S = shop(10); S.auto.on = 0; S.auto.goods = 0; must(S, 'pur', 'ing', 'milk', 50, 99); hire(S, 'manager'); quiet(S); const c = S.coin; run(S, 600); ok('沒有開自動進貨：一毛都不會扣', S.coin === c); }

  /* 4. 手動購買和販售開關無關 */
  { const S = shop(11); must(S, 'sw', 'ing', 'milk', 0); must(S, 'sw', 'make', 'milktea', 0); must(S, 'sw', 'shelf', 'teabag', 0); must(S, 'sw', 'buy', 'teabag', 0); ok('開關全關還是可以自己買', act(S, 'buy', { milk: 10 }) === '' && act(S, 'stock', { teabag: 5 }) === '' && (!S.sp || act(S, 'hy', 'buy', 'tp', 1) === '') && act(S, 'ware', 'cup', 1) === ''); E.restock(S, 20, 0); ok('關掉的原料不會自動買', E.have(S, 'milk') === 10); }

  /* 5. 合作、舊雲端、後端 */
  { const K = C.coop; ok('合夥人不能改自動進貨', ['mate', 'staff', 'guest'].every(r => !K.can(r, 'pur'))); const S = shop(12), v = F.pur; must(S, 'pur', 'bud', '', 500); must(S, 'pur', 'ing', 'milk', 5, 40); F.pur = 0; ok('雲端還沒更新：不能改，照統一數量', act(S, 'pur', 'bud', '', 1000) !== '' && U.line(S, 'ing', 'milk', 20).join() === '20,20' && U.left(S) > 1e9); F.pur = v; }
  { const X = shop(13); X.auto.on = 1; X.auto.goods = 1; hire(X, 'manager', 'barista', 'waiter', 'cashier', 'stocker'); start(X); const Y = [C.save.load(C.save.dump(X))], A = { 50: ['pur', 'ing', 'milk', 5, 40], 200: ['pur', 'bud', '', 1000], 700: ['pur', 'goods', 'teabag', 3, 12], 1200: ['pur', 'res', '', 2000] }; for (let i = 0; i < 2500; i++) { if (i === 900) Y[0] = C.save.load(C.save.dump(Y[0])); for (const S of [X, Y[0]]) { if (A[i]) must(S, ...A[i]); M.step(S); } } ok('中途重新讀檔，結果完全相同', C.hash(X) === C.hash(Y[0]) && U.used(X) > 0); }
  const sup = fs.readFileSync(path.join(process.argv[2], 'cafe/client/supply.js'), 'utf8'), L = [...sup.matchAll(/\['[^']+', '([a-z ]+)'\]/g)].flatMap(m => m[1].split(' ')); ok('43 種原料都剛好在一個分類', L.length === 43 && new Set(L).size === 43 && Object.keys(C.ing).every(k => L.includes(k)), L.length);
  const code = fs.readFileSync(path.join(process.argv[2], 'GAS/星語咖啡館.gs'), 'utf8').replace(/\r/g, ''), rule = fs.readFileSync(path.join(process.argv[2], 'cafe/shared/shop.js'), 'utf8').replace(/\r/g, ''); ok('後端已經放入同一份規則', code.includes(rule) && code.includes('rules: 39,'));
  console.log((fail ? '❌' : '✅') + ' 供應商與自動進貨：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
}
