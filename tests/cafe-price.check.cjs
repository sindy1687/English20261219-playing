// 一起改價：只用原本的單件改價，降價只會變便宜、恢復、復原、上下限、雲端重算一致。執行：node tests/cafe-price.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const fs = require('fs'), path = require('path'), ROOT = process.argv[2], P = C.shop, J = JSON.stringify; globalThis.window = globalThis;
  const S = C.save.fresh(7); S.lv = 40; S.coin = 1e6; S.W = S.H = 14; S.lay++; const must = (...a) => { const e = C.act(S, a); if (e) throw Error(J(a) + ' ' + e); };
  const acts = []; let tip = '', view = [], role = 'host'; C.app = { S, vis: () => null, act: (...a) => { acts.push(a); return C.act(S, a); }, save() {} }; C.co = { role: () => role }; C.ui = { tip: t => { tip = t; }, show: (...a) => view.push(a) }; C.snd = { play() {} }; C.assets = Object.assign({ goods: k => k }, C.assets);
  (0, eval)(fs.readFileSync(path.join(ROOT, 'cafe/client/price.js'), 'utf8')); const Z = C.price, go = (a, v) => Z.click('pz-' + a, v), pr = k => P.price(S, k);
  ok('沒有商品：只有提示', /還沒有商品/.test(Z.panel(S)[0]) && !Z.panel(S)[1]);
  must('place', 'sh-small', 5, 5, 0); const id = S.items.find(i => i.k === 'sh-small').id; must('shset', id, 0, 'teabag'); must('shset', id, 1, 'jam'); must('stock', { milkbox: 3, teabag: 2 });
  ok('範圍：貨架上的、全部、分類', Z.goods(S, 'on').sort().join() === 'jam,teabag' && Z.goods(S, 'all').sort().join() === 'jam,milkbox,teabag' && Z.goods(S, 'drink').join() === 'milkbox');
  const b = J(Object.assign({}, S, { shop: Object.assign({}, S.shop, { price: 0 }) })), coin = S.coin; go('sc', 'all'); go('cut', '80'); ok('預覽不會改資料', acts.length === 0 && /3 件改成 8 折/.test(Z.panel(S)[1])); go('go'); ok('8 折：三件都改', pr('teabag') === 29 && pr('jam') === 70 && pr('milkbox') === 27, [pr('teabag'), pr('jam'), pr('milkbox')]);
  ok('只改售價，錢和庫存不變', S.coin === coin && J(Object.assign({}, S, { shop: Object.assign({}, S.shop, { price: 0 }) })) === b && acts.every(a => a[0] === 'shprice') && acts.length === 3);
  go('cut', '90'); ok('已經更便宜的不會被調高', Z.plan(S, 'all', 90).length === 0 && /disabled/.test(Z.panel(S)[1])); go('undo'); ok('復原', pr('teabag') === 36 && pr('jam') === 88 && !S.shop.price.jam);
  must('shprice', 'jam', 60); go('cut', '80'); go('go'); ok('自己訂得更低的那件不動', pr('jam') === 60 && pr('teabag') === 29); go('undo'); ok('復原只還原剛剛改的', pr('jam') === 60 && pr('teabag') === 36);
  must('shprice', 'teabag', 60); go('cut', '100'); go('go'); ok('恢復建議售價：高的低的都回來', pr('teabag') === 36 && pr('jam') === 88 && !Object.keys(S.shop.price).length);
  go('cut', '50'); ok('低於成本會提醒', /低於成本/.test(Z.panel(S)[0])); go('go'); ok('5 折不會低於下限', Z.goods(S, 'all').every(k => pr(k) >= P.limit(k)[0])); ok('每種商品、每種折扣都在可以訂的範圍', Object.keys(C.goods).every(k => [95, 90, 85, 80, 70, 60, 50, 100].every(c => { const l = P.limit(k), v = Math.max(l[0], Math.min(l[1], Math.round(C.goods[k].price * c / 100))); return C.act(S, ['shprice', k, v]) === '' && (v <= C.goods[k].price); })) && Object.keys(C.goods).every(k => Z.cost(k) > 0)); ok('一次全部改也在雲端每批上限內', Object.keys(C.goods).length < 4000);
  role = 'staff'; ok('沒有權限的合作角色只能看', !Z.panel(S)[1]); role = 'mate'; ok('合夥人可以改', !!Z.panel(S)[1]); const r0 = pr('jam'), A0 = C.app.act; C.app.act = () => '不行'; go('cut', '90'); go('go'); ok('被拒絕：停下、回報、不假裝成功', tip === '不行' && pr('jam') === r0); C.app.act = A0;
  const h = fs.readFileSync(path.join(ROOT, 'cafe/index.html'), 'utf8'); ok('網頁有載入，順序在貨架面板前面', h.indexOf('client/price.js') > 0 && h.indexOf('client/price.js') < h.indexOf('client/store.js'));
  console.log((fail ? '❌' : '✅') + ' 一起改價：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
}
