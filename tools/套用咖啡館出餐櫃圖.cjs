/* 把「家具-出餐櫃」（3 欄 × 2 列、透明底）切成遊戲用的圖，存到 cafe/img/。櫃子都占 1×2 格，左右翻面成兩個方向；餐點是另外疊上去的圖，不畫在這裡。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館出餐櫃圖.cjs [輸出資料夾]
 * L：[第幾格, 代號, 畫面上的寬（一格＝128）, 占地中心比圖底高幾點]。第 2、3 格（保溫、冷藏）等出餐第 3 期才開放 */
const sharp = require('sharp'), path = require('path'), { cell, long } = require('./套用咖啡館物流圖.cjs'), OUT = process.argv[2] || path.join(__dirname, '..', 'cafe', 'img');
const L = [[0, 'pass-basic', 178, 44], [1, 'pass-pro', 184, 43], [4, 'pass-royal', 188, 43], [5, 'pass-star', 188, 43]];
(async () => { for (const [i, id, w, up] of L) { const b = await long(await cell('家具-出餐櫃', i, 3, .5, 0), w, up), m = await sharp(b).metadata(), put = (s, d) => s.webp({ quality: 92, alphaQuality: 95 }).toFile(path.join(OUT, 'fu-' + id + '-' + d + '.webp')); await put(sharp(b), 'se'); await put(sharp(b).flop(), 'sw'); console.log(id, m.width, m.height); } })().catch(e => { console.error(e); process.exit(1); });
