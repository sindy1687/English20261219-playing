/* 星語魔法咖啡館：建造列的分類、缺貨／補貨的條件。node tests/cafe-tabs.check.cjs。不連網、不碰任何存檔。 */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', 'cafe'); globalThis.window = globalThis; globalThis.document = { querySelector: () => null };
for (const f of ['config', 'ingredients', 'dishes', 'furniture', 'people', 'assets', 'grid', 'econ', 'land', 'staff', 'sim', 'shop', 'offline', 'save', 'act']) (0, eval)(fs.readFileSync(path.join(R, 'shared', f + '.js'), 'utf8')); (0, eval)(fs.readFileSync(path.join(R, 'client/build.js'), 'utf8'));
const C = globalThis.CAFE, B = C.build; let ok = 0, no = 0; const is = (v, t, x) => { v ? ok++ : (no++, console.log('❌ ' + t + (x === undefined ? '' : '　' + JSON.stringify(x)))); };
const of = t => Object.keys(C.fu).filter(k => B.group(k) === t).sort().join();
is(of('cake') === 'sh-cake,sh-cakelux', '蛋糕櫃', of('cake')); is(of('cool') === 'sh-drink', '冷藏櫃', of('cool')); is(of('till') === Object.keys(C.fu).filter(k => C.fu[k].role === 'register').sort().join() && of('till').includes('register'), '收銀台', of('till')); is(of('shelf') === 'sh-big,sh-bread,sh-flower,sh-gift,sh-magic,sh-small,sh-tier', '貨架', of('shelf'));
const hid = Object.keys(C.fu).filter(k => !B.tabs[B.group(k)]); is(hid.every(k => C.fu[k].cat === 'fix'), '除了樓梯，每件家具都找得到分類', hid); is(Object.keys(C.fuCat).every(k => B.tabs[k] === C.fuCat[k]), '原本的分類都還在');
{ const S = C.save.fresh(5); S.lv = 10; S.coin = 1e5; S.W = S.H = 14; S.lay++; is(C.act(S, ['place', 'sh-big', 9, 7, 0]) === '', '擺貨架'); const it = S.items[S.items.length - 1], s = C.shop.sh(S, it.id), set = (n, a) => { for (let i = 0; i < 12; i++) { s.set[i] = i < a ? 'jam' : 0; s.on[i] = i < n ? ['jam', 1, i] : 0; } const f = C.shop.info(S, it.id); return !f.low ? '' : f.n ? '補貨' : '缺貨'; };
  is([set(0, 0), set(0, 12), set(2, 12), set(3, 12), set(12, 12)].join() === ',缺貨,補貨,,', '沒設定不顯示、全空缺貨、低於四分之一補貨、足夠不顯示'); }
const src = fs.readFileSync(path.join(R, 'client/scene.js'), 'utf8'); is(/'tag-no'/.test(src) && /'tag-low'/.test(src) && /plate\(v, f\.n \? 'tag-low' : 'tag-no'/.test(src), '畫面用同一個條件選牌子');
console.log((no ? '❌' : '✅') + ' 分類和缺貨牌：通過 ' + ok + '，失敗 ' + no); process.exit(no ? 1 : 0);
