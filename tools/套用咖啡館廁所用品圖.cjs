/* 把「廁所用品」（4 欄 × 2 列、透明底）切成遊戲用的圖，存到 cafe/img/：垃圾桶三種狀態（空、半滿、全滿）和清潔用品小圖。清潔劑的圖取自「廁所清潔工具」的噴瓶。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館廁所用品圖.cjs [輸出資料夾]
 * 芳香劑（aroma）先切好，等廁所第 3 期才用 */
const sharp = require('sharp'), path = require('path'), { cell } = require('./套用咖啡館物流圖.cjs'), { piece } = require('./套用咖啡館新家具料理.cjs'), OUT = process.argv[2] || path.join(__dirname, '..', 'cafe', 'img');
const BIN = 64, UP = 14, ICON = 128; // 垃圾桶在畫面上的寬（一格＝128）、占地中心比圖底高幾點、小圖邊長
(async () => {
  const put = (s, n) => s.webp({ quality: 92, alphaQuality: 95 }).toFile(path.join(OUT, n + '.webp')); let k = 0;
  for (const i of [0, 1, 2]) { const g = await cell('廁所用品', i, 4, .5, 0); k = k || BIN / (await sharp(g).metadata()).width; const b = await piece(g, k, UP, 1), n = (i ? 'fw-wc-bin-' + i : 'fu-wc-bin') + '-'; await put(sharp(b), n + 'se'); await put(sharp(b).flop(), n + 'sw'); }
  for (const [f, i, c, id] of [['廁所用品', 3, 4, 'full'], ['廁所用品', 4, 4, 'tp'], ['廁所用品', 5, 4, 'soap'], ['廁所用品', 6, 4, 'bag'], ['廁所用品', 7, 4, 'aroma'], ['廁所清潔工具', 4, 3, 'det']]) await put(sharp(await cell(f, i, c, c === 3 ? .53 : .5, 0)).resize({ width: ICON - 8, height: ICON - 8, fit: 'inside' }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: '#0000' }), 'sp-' + id);
  console.log('完成：垃圾桶 6 張、用品 6 張 → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
