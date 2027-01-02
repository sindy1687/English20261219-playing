/* 把 2027-01-01 的桌椅、飲料機、料理設備（5 欄 × 2 列、透明底）切成遊戲用的圖，存到 cafe/img/。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館桌椅設備圖.cjs [輸出資料夾]
 * 每張圖：x＝每一欄的左右邊界；L：[第幾格, 代號, 畫面上的寬（一格＝128）, 占地中心比圖底高幾點, 種類]
 * 種類：0＝左右翻面成兩個方向、1＝只要一個方向、2＝四面都一樣（圓凳）、3＝占 1×2 格的長桌、{on: 寬}＝桌上型機器，放到木櫃上 */
const sharp = require('sharp'), path = require('path'), { piece } = require('./套用咖啡館新家具料理.cjs'), { cell, long, counter } = require('./套用咖啡館物流圖.cjs'), OUT = process.argv[2] || path.join(__dirname, '..', 'cafe', 'img');
const SHEETS = [
  { f: '家具-椅子-基本', x: [0, 581, 1091, 1638, 2153, 2720], L: [[0, 'chair-oak', 78, 18], [1, 'chair-walnut', 78, 18], [2, 'chair-gilt', 80, 18], [3, 'chair-cream', 78, 18], [4, 'chair-cane', 82, 18], [5, 'stool-wood', 62, 16, 2], [6, 'stool-gold', 56, 14], [7, 'sofa-cream', 104, 24], [8, 'chair-rock', 92, 21], [9, 'chair-leather', 78, 18]] },
  { f: '家具-椅子-魔法', x: [0, 567, 1091, 1643, 2139, 2720], L: [[0, 'chair-crest', 76, 18], [1, 'chair-crescent', 78, 18], [2, 'sofa-zodiac', 104, 24], [3, 'chair-amethyst', 82, 18], [4, 'chair-book', 86, 18], [5, 'chair-wing', 98, 23], [6, 'chair-galaxy', 94, 22], [7, 'stool-rune', 70, 17, 2], [8, 'chair-jade', 86, 20], [9, 'chair-angel', 94, 18]] },
  { f: '家具-椅子-皇家', x: [0, 552, 1105, 1643, 2182, 2720], L: [[0, 'chair-royal', 76, 18], [1, 'sofa-ivory', 104, 24], [3, 'chair-emerald', 76, 18], [4, 'chair-sapphire', 84, 20], [5, 'sofa-violet', 106, 25]] },
  { f: '家具-桌子-2027', x: [0, 544, 1082, 1635, 2170, 2720], L: [[0, 'table-cafe', 84, 12, 1], [1, 'table-luna', 112, 22, 1], [2, 'table-starry', 112, 24, 1], [3, 'table-oak', 116, 29, 1], [4, 'table-zodiac', 108, 16, 1], [5, 'table-oval', 184, 42, 3], [6, 'table-regal', 184, 44, 3], [7, 'table-farm', 184, 44, 3], [8, 'table-feast', 190, 42, 3], [9, 'table-banquet', 194, 44, 3]] },
  { f: '設備-飲料-2027', x: [0, 589, 1139, 1700, 2182, 2720], L: [[1, 'bar-pour', 124, 31], [2, 'bar-matcha', 124, 31], [3, 'bar-cocoa', 122, 31, { on: 150 }], [4, 'bar-blend', 122, 31, { on: 130 }], [5, 'bar-fizz', 122, 31, { on: 176 }], [6, 'bar-herb', 124, 31], [7, 'bar-milk', 122, 31, { on: 146 }], [8, 'bar-slush', 122, 31, { on: 160 }], [9, 'bar-nova', 112, 28]] },
  { f: '設備-料理-2027', x: [0, 547, 1088, 1652, 2153, 2720], L: [[0, 'oven-pizza', 122, 31], [1, 'stove-press', 126, 31], [2, 'stove-noodle', 122, 31], [3, 'oven-panini', 122, 31, { on: 184 }], [4, 'stove-soup', 122, 31], [5, 'stove-steam', 116, 29], [6, 'stove-risotto', 122, 31], [7, 'stove-plate', 126, 31], [8, 'stove-fry', 122, 31], [9, 'stove-brunch', 124, 31]] }
], FLIP = { se: 'sw', ne: 'nw', nw: 'ne' }, put = (s, n) => s.webp({ quality: 92, alphaQuality: 95 }).toFile(path.join(OUT, n + '.webp')), wide = async p => (await sharp(p).metadata()).width; let n = 0;
async function both(b, id, d) { await put(sharp(b), 'fu-' + id + '-' + d); await put(sharp(b).flop(), 'fu-' + id + '-' + FLIP[d]); n += 2; }
/* 義式咖啡機的四個狀態：待機、加熱、萃取、完成。蒸氣讓每張的寬高不一樣，所以照機器本體的左下角對齊，四張一樣大 */
async function states() {
  const G = []; for (let i = 0; i < 4; i++) { const p = await cell('設備-義式咖啡機-四狀態', i, 4, 1, 0); G.push({ p, m: await sharp(p).metadata() }); }
  const bw = G[0].m.width, side = Math.max(...G.map(g => g.m.width)) - bw, H = Math.max(...G.map(g => g.m.height)), W = bw + side * 2, dot = Buffer.from('<svg width="' + W + '" height="' + H + '"><rect width="2" height="2" fill="#fff" fill-opacity=".02"/><rect x="' + (W - 2) + '" width="2" height="2" fill="#fff" fill-opacity=".02"/></svg>');
  for (let i = 0; i < 4; i++) { const pad = await sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } }).composite([{ input: dot }, { input: G[i].p, left: side, top: H - G[i].m.height }]).png().toBuffer(), c = await counter(pad, 178 / bw, bw), b = await piece(c, 122 / 243, 31, 1); await put(sharp(b), (i ? 'fw-bar-espresso-' + i : 'fu-bar-espresso') + '-se'); await put(sharp(b).flop(), (i ? 'fw-bar-espresso-' + i : 'fu-bar-espresso') + '-sw'); n += 2; }
}
if (require.main === module) (async () => {
  await Promise.all(SHEETS.map(async q => { for (const [i, id, w, up, k] of q.L) {
    let g = await cell(q.f, i, 5, .505, 0, q.x); if (k && k.on) g = await counter(g, k.on / await wide(g)); const b = k === 3 ? await long(g, w, up) : await piece(g, w / await wide(g), up, 1);
    if (k === 1) { await put(sharp(b), 'fu-' + id + '-se'); n++; } else { await both(b, id, 'se'); if (k === 2) { await put(sharp(b), 'fu-' + id + '-nw'); await put(sharp(b).flop(), 'fu-' + id + '-ne'); n += 2; } }
  } }));
  { const g = await Promise.all([0, 2].map(i => cell('家具-紅絨王座-四方向', i, 4, 1, 0))), k = 96 / await wide(g[0]); await both(await piece(g[0], k, 22, 1), 'chair-throne', 'se'); await both(await piece(g[1], k, 22, 1), 'chair-throne', 'nw'); }
  await states(); console.log('完成：' + n + ' 張 → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
