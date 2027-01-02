// 20 種一般食材和 17 道料理（規則 14）：數字和確認過的表一致、舊料理不變、收入平衡、真正的後端。執行：node tests/cafe-food.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const fs = require('fs'), path = require('path'), ROOT = process.argv[2], D = C.dish, M = C.sim;
  /* 代號, 名稱, 設備, 等級, 售價, 秒數, 成本：確認過的表，45 級以上 6 道為了收入平衡調低售價 */
  const T = [["butterbun","現烤奶油餐包","oven",2,50,6,15],
    ["berrydonut","現做草莓甜甜圈","oven",3,68,7,16],
    ["garlicbread","香蒜法國長棍","oven",5,80,7,17],
    ["cornsoup","玉米濃湯","stove",6,90,10,19],
    ["chocdonut","現做巧克力甜甜圈","oven",8,100,8,23],
    ["cinnaroll","現烤肉桂捲","oven",13,138,9,26],
    ["choccake","現做巧克力蛋糕","oven",16,146,11,32],
    ["basilrice","羅勒奶油飯","stove",17,148,12,25],
    ["bluemuffin","現烤藍莓馬芬","oven",18,152,10,32],
    ["chocpain","現烤巧克力可頌","oven",19,160,9,32],
    ["matchacake","現做抹茶栗子蛋糕","oven",21,168,12,36],
    ["brocsoup","花椰菜濃湯","stove",23,180,12,30],
    ["maplestar","楓糖星星麵包","oven",25,178,11,33],
    ["cheesecake","現做藍莓起司蛋糕","oven",29,200,13,42],
    ["hazeleclair","榛果閃電泡芙","oven",33,212,12,39],
    ["crepecake","現做彩虹千層","oven",40,245,14,45],
    ["violetmousse","現做紫星慕斯","oven",48,295,15,50]];
  const G = { salt: 1, brown: 2, garlic: 3, cinna: 6, maple: 7, matcha: 7, vanil: 9, cream: 6, choc: 7, cheese: 8, straw: 6, blue: 7, almond: 7, hazel: 8, potato: 3, onion: 3, corn: 4, basil: 5, broc: 5, violet: 9 }, GN = Object.keys(C.ing).filter(k => C.ing[k].nw === 14);
  ok('20 種新食材，單價和確認過的表一致', GN.length === 20 && Object.keys(G).every(k => C.ing[k] && C.ing[k].nw === 14 && C.ing[k].price === G[k]) && Object.keys(C.ing).filter(k => !(C.ing[k].nw > 40)).length === 43); ok('食材名稱不重複、都有圖、都有料理用得到', new Set(Object.values(C.ing).map(i => i.name)).size === 59 && GN.every(k => fs.existsSync(path.join(ROOT, 'cafe/img/in-' + k + '.webp')) && Object.values(D).some(d => d.nw === 14 && d.use[k]))); ok('舊料理不會用到新食材', Object.values(D).every(d => d.nw === 14 || d.nw > 40 || !Object.keys(d.use).some(k => GN.includes(k)))); ok('雲端還沒更新時先藏起來', /C\.dish, C\.ing,/.test(fs.readFileSync(path.join(ROOT, 'cafe/client/cloud.js'), 'utf8')) && C.cfg.rules >= 14);
  const N = Object.keys(D).filter(k => D[k].nw === 14), O = Object.keys(D).filter(k => D[k].nw !== 14 && !(D[k].nw > 40));
  ok('17 道新料理、65 道舊料理', N.length === 17 && O.length === 65 && T.length === 17); const bad = T.filter(t => { const d = D[t[0]]; return !d || d.name !== t[1] || d.eq !== t[2] || d.lv !== t[3] || d.price !== t[4] || d.sec !== t[5] || C.dishCost(t[0]) !== t[6] || d.exp !== Math.round(t[4] / 5) || !Object.keys(d.use).every(i => C.ing[i]); }); ok('數字和確認過的表一致', !bad.length, bad);
  ok('名稱不重複', new Set(Object.values(D).map(d => d.name)).size === 290); ok('都有圖', N.every(k => fs.existsSync(path.join(ROOT, 'cafe/img/di-' + k + '.webp')))); ok('原本不是貨架商品；規則 28 起甜點和麵包可以放進櫃子，規則 35 起有熟食', N.every(k => !C.goods[k] || C.goods[k].nw === 28 || C.goods[k].type === 'hot')); const F = C.save.fresh(1); ok('新店菜單不變', !F.menu.some(k => N.includes(k)) && F.menu.length === 5); ok('等級不夠不能上架', /級解鎖/.test(C.act(F, ['menu', 'butterbun'])) && !F.menu.includes('butterbun')); F.lv = 2; ok('等級到了可以上架', C.act(F, ['menu', 'butterbun']) === '' && F.menu.includes('butterbun')); ok('存檔讀回來菜單還在', C.save.load(C.save.dump(F)).menu.includes('butterbun'));
  /* 同樣的店、同樣的客人，菜單只放舊料理／新舊都放：淨收入要差不多 */
  const day = (lv, seed, all, top) => { const S = C.save.fresh(seed); S.lv = lv; S.coin = 1e7; S.W = S.H = 14; S.lay++; [['stove', 6, 0, 1], ['oven', 8, 0, 1], ['bar', 10, 0, 1]].forEach(a => C.econ.place(S, ...a, 1)); for (const y of [3, 6, 9]) [['chair-wood', 9, y, 0], ['table-round', 10, y, 0], ['chair-wood', 11, y, 2]].forEach(a => C.econ.place(S, ...a, 1)); S.items.filter(i => C.fu[i.k].role === 'wc').length || C.act(S, ['place', 'wc-wood', 13, 12, 0]); for (const i in C.ing) S.bag.ing[i] = [99999, 99999 * C.ing[i].price]; for (const k of ['waiter', 'cashier', 'chef', 'barista']) { const q = S.hire.find(x => x.k === k); C.act(S, ['hire', k, q.name]); } S.menu = Object.keys(D).filter(k => D[k].lv <= lv && !(D[k].nw > 40) && (all || !N.includes(k))); { const by = {}; S.menu = S.menu.sort((x, y) => D[y].price - D[x].price).filter(k => (by[D[k].eq] = (by[D[k].eq] || 0) + 1) <= top); } const e = M.open(S); if (e) throw Error(e); for (let i = 0; i < 6000; i++) M.step(S); const s = S.day.s; return s.inc - s.ing; };
  const best = (lv, all) => Math.max(...[1, 2].map(top => { let s = 0; for (let i = 0; i < 16; i++) s += day(lv, 50 + i, all, top); return s; })); // 最會賺的菜單：三種設備各放最貴的 1～2 道，讓設備平均分工（只挑全店最貴的幾道會低估舊菜單）
  C.cfg.crew = 0; // 只比料理：應徵名單固定成原本的，亂數才不會跟著變
  for (const lv of [3, 8, 20, 30, 48, 75]) { const r = best(lv, 1) / best(lv, 0); console.log('  Lv.' + lv + ' 收入上限 有新料理／沒有 = ' + r.toFixed(3)); ok('Lv.' + lv + ' 收入上限沒有明顯變高', r < 1.15 && r > .85, r); }
  /* 真正的後端 */
  user('amy', 20, 100); user('gmgm', 1, 0, 0, 'super'); props.GUILD_SA = JSON.stringify({ client_email: 'x@demo', private_key: keys.privateKey, project_id: 'demo-guild' }); adm('gmgm', 'cfg', { cfg: { testers: ['amy'], open: true } }); let a = new Page('amy'); a.open(); const ge = a.act('menu', 'constructor'); ok('亂送的料理擋掉', ge !== ''); a.act('buy', { salt: 10, flour: 10, sugar: 6, tea: 6, milk: 6 }); a.act('open'); a.play(60, busy); let j = a.send(); ok('雲端重算一致', j.success && !j.state && !j.reject, j);
  const S1 = C.save.fresh(9); S1.lv = 20; S1.coin = 1e6; C.econ.place(S1, 'stove', 6, 0, 1, 1); for (const i in C.ing) S1.bag.ing[i] = [500, 500 * C.ing[i].price]; S1.menu = ['butterbun', 'cornsoup', 'chocpain']; C.cfg.wc.need = 0; M.open(S1); let made = {}; for (let i = 0; i < 6000; i++) { M.step(S1); if (i % 5 === 0) { const w = (...q) => C.act(S1, ['job', ...q]); for (const x of Object.values(S1.orders)) if (x.st === 'ready') w('serve', x.id); else if (x.st === 'new') w('cook', x.id); S1.guests.filter(g => g.st === 'pay').forEach(g => w('pay', g.id)); Object.keys(S1.dirty).forEach(k => w('clean', k)); } for (const x of Object.values(S1.orders)) if (x.st !== 'new') made[x.dish] = 1; } ok('新料理客人會點、做得出來、收得到錢', Object.keys(made).length === 3 && S1.day.s.inc > 0, [made, S1.day.s.inc]);
  console.log((fail ? '❌' : '✅') + ' 一般食材和新料理：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
}
