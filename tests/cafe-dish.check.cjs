// 30 道新料理：數字和確認過的表一致、舊料理不變、收入平衡、真正的後端。執行：node tests/cafe-dish.check.cjs。不會連到任何正式資料。
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0]; if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')();', __filename);
function main() {
  const fs = require('fs'), path = require('path'), ROOT = process.argv[2], D = C.dish, M = C.sim;
  /* 代號, 名稱, 設備, 等級, 售價, 秒數, 成本：確認過的表，45 級以上 6 道為了收入平衡調低售價 */
  const T = [["macchiato","焦糖瑪奇朵","bar",4,66,8,18],
    ["nutlatte","堅果拿鐵","bar",8,82,8,24],
    ["starlatte","星芒拿鐵","bar",11,98,8,24],
    ["moonlatte","月光拿鐵","bar",15,116,8,25],
    ["mocha","黑巧克力摩卡","bar",19,138,9,30],
    ["vienna","蜂蜜維也納咖啡","bar",24,154,9,30],
    ["nightcoffee","紫夜冰咖啡","bar",30,168,7,28],
    ["roselatte","玫瑰拿鐵","bar",36,196,8,30],
    ["auroralatte","極光拿鐵","bar",45,220,9,40],
    ["crowncoffee","月冠特調咖啡","bar",60,290,9,51],
    ["ambertea","蜂巢琥珀茶","bar",6,74,6,20],
    ["fruittea","水果冰茶","bar",9,88,6,21],
    ["berryshake","草莓奶昔","bar",12,102,7,22],
    ["blueyogurt","藍莓優格飲","bar",17,130,7,28],
    ["nighttea","星夜漸層茶","bar",22,154,7,31],
    ["moonlemon","弦月檸檬氣泡","bar",26,152,6,27],
    ["rosetea","玫瑰花茶","bar",33,180,7,29],
    ["jadefruit","翡翠鮮果飲","bar",41,222,7,37],
    ["rainbowstar","彩虹星星飲","bar",50,240,8,40],
    ["galaxycup","銀河聖杯","bar",72,345,9,66],
    ["hamtoast","熱壓火腿吐司","oven",5,86,8,22],
    ["salad","花園沙拉","bar",6,82,7,20],
    ["moonsand","弦月可頌三明治","oven",7,104,9,30],
    ["starrice","星星蛋包飯","stove",10,124,12,29],
    ["pumpkin","金黃南瓜濃湯","stove",14,150,12,32],
    ["mushpasta","森林菇義大利麵","stove",20,178,14,38],
    ["gratin","黃金焗飯","oven",27,195,14,37],
    ["seafood","星海燉飯","stove",38,250,15,42],
    ["drumstick","香草烤雞腿","oven",55,300,17,54],
    ["steak","紫星牛排","stove",68,380,18,72]];
  const N = Object.keys(D).filter(k => D[k].nw === 11), O = Object.keys(D).filter(k => !(D[k].nw >= 11));
  ok('30 道新料理、35 道舊料理', N.length === 30 && O.length === 35 && T.length === 30); const bad = T.filter(t => { const d = D[t[0]]; return !d || d.name !== t[1] || d.eq !== t[2] || d.lv !== t[3] || d.price !== t[4] || d.sec !== t[5] || C.dishCost(t[0]) !== t[6] || d.exp !== Math.round(t[4] / 5) || !Object.keys(d.use).every(i => C.ing[i]); }); ok('數字和確認過的表一致', !bad.length, bad);
  ok('名稱不重複', new Set(Object.values(D).map(d => d.name)).size === Object.keys(D).length); ok('都有圖', N.every(k => fs.existsSync(path.join(ROOT, 'cafe/img/di-' + k + '.webp')))); ok('規則 35 的熟食、規則 42 起全部可以放進櫃子', N.every(k => C.goods[k] && (C.goods[k].nw === 35 || C.goods[k].nw === 42))); const F = C.save.fresh(1); ok('新店菜單不變', !F.menu.some(k => N.includes(k)) && F.menu.length === 5); ok('等級不夠不能上架', /級解鎖/.test(C.act(F, ['menu', 'macchiato'])) && !F.menu.includes('macchiato')); F.lv = 4; ok('等級到了可以上架', C.act(F, ['menu', 'macchiato']) === '' && F.menu.includes('macchiato')); ok('存檔讀回來菜單還在', C.save.load(C.save.dump(F)).menu.includes('macchiato'));
  /* 同樣的店、同樣的客人，菜單只放舊料理／新舊都放：淨收入要差不多 */
  const day = (lv, seed, all, top) => { const S = C.save.fresh(seed); S.lv = lv; S.coin = 1e7; S.W = S.H = 14; S.lay++; [['stove', 6, 0, 1], ['oven', 8, 0, 1], ['bar', 10, 0, 1]].forEach(a => C.econ.place(S, ...a, 1)); for (const y of [3, 6, 9]) [['chair-wood', 9, y, 0], ['table-round', 10, y, 0], ['chair-wood', 11, y, 2]].forEach(a => C.econ.place(S, ...a, 1)); S.items.filter(i => C.fu[i.k].role === 'wc').length || C.act(S, ['place', 'wc-wood', 13, 12, 0]); for (const i in C.ing) S.bag.ing[i] = [99999, 99999 * C.ing[i].price]; for (const k of ['waiter', 'cashier', 'chef', 'barista']) { const q = S.hire.find(x => x.k === k); C.act(S, ['hire', k, q.name]); } S.menu = Object.keys(D).filter(k => D[k].lv <= lv && !(D[k].nw > 11) && (all || !N.includes(k))); if (top) S.menu = S.menu.sort((x, y) => D[y].price - D[x].price).slice(0, top); const e = M.open(S); if (e) throw Error(e); for (let i = 0; i < 6000; i++) M.step(S); const s = S.day.s; return s.inc - s.ing; };
  const best = (lv, all) => Math.max(...[1, 2, 3, 4, 5, 6, 8, 10].map(top => { let s = 0; for (let i = 0; i < 16; i++) s += day(lv, 50 + i, all, top); return s; })); // 用最會賺的菜單能賺多少
  C.cfg.crew = 0; // 只比料理：應徵名單固定成原本的，亂數才不會跟著變（Lv.45 另外用 4 組、每組 64 天量過，是 1.07～1.10 倍）
  for (const lv of [20, 45, 60, 75]) { const r = best(lv, 1) / best(lv, 0); console.log('  Lv.' + lv + ' 收入上限 有新料理／沒有 = ' + r.toFixed(3)); ok('Lv.' + lv + ' 收入上限沒有明顯變高', r < 1.15 && r > .85, r); }
  /* 真正的後端 */
  user('amy', 20, 100); user('gmgm', 1, 0, 0, 'super'); props.GUILD_SA = JSON.stringify({ client_email: 'x@demo', private_key: keys.privateKey, project_id: 'demo-guild' }); adm('gmgm', 'cfg', { cfg: { testers: ['amy'], open: true } }); let a = new Page('amy'); a.open(); const ge = a.act('menu', 'constructor'); ok('亂送的料理擋掉', ge !== ''); a.act('buy', { flour: 10, sugar: 6, tea: 6, milk: 6 }); a.act('open'); a.play(60, busy); let j = a.send(); ok('雲端重算一致', j.success && !j.state && !j.reject, j);
  const S1 = C.save.fresh(9); S1.lv = 20; S1.coin = 1e6; for (const i in C.ing) S1.bag.ing[i] = [500, 500 * C.ing[i].price]; S1.menu = ['macchiato', 'hamtoast', 'salad']; C.cfg.wc.need = 0; M.open(S1); let made = {}; for (let i = 0; i < 6000; i++) { M.step(S1); if (i % 5 === 0) { const w = (...q) => C.act(S1, ['job', ...q]); for (const x of Object.values(S1.orders)) if (x.st === 'ready') w('serve', x.id); else if (x.st === 'new') w('cook', x.id); S1.guests.filter(g => g.st === 'pay').forEach(g => w('pay', g.id)); Object.keys(S1.dirty).forEach(k => w('clean', k)); } for (const x of Object.values(S1.orders)) if (x.st !== 'new') made[x.dish] = 1; } ok('新料理客人會點、做得出來、收得到錢', Object.keys(made).length === 3 && S1.day.s.inc > 0, [made, S1.day.s.inc]);
  console.log((fail ? '❌' : '✅') + ' 30 道新料理：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
}
