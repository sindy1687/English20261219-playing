/* 把「物流-箱子貨堆」「物流-推車層架」「招牌-分區」「招牌-促銷告示」「施工-圍籬鷹架」「施工-材料工具」切成遊戲用的圖，存到 cafe/img/（施工的檔名是 si-，不是家具）。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館物流圖.cjs [輸出資料夾]
 * 左右翻面做出另一個方向；倉庫層架前後都是通的，只用正面那張（背面那張頂板顏色不同，不使用）。 */
const sharp = require('sharp'), path = require('path'), { clean, piece } = require('./套用咖啡館新家具料理.cjs'), ROOT = path.join(__dirname, '..'), RAW = path.join(ROOT, '_原始素材', '咖啡館家具料理'), OUT = process.argv[2] || path.join(ROOT, 'cafe', 'img');
/* 每張圖：cols 幾欄、split 上下兩列的分界（占圖高幾成）；L：[第幾格, 代號, 方向, 畫面上的寬（一格＝128）, 占地中心比圖底高幾點] */
const SHEETS = [
  { f: '物流-箱子貨堆', cols: 3, split: .505, L: [[0, 'box-small', 'se', 66, 17], [1, 'box-large', 'se', 90, 23], [2, 'box-pile', 'se', 108, 27], [3, 'crate', 'se', 98, 25], [4, 'pallet', 'se', 120, 30], [5, 'sacks', 'se', 108, 22]] },
  { f: '物流-推車層架', cols: 4, split: .505, L: [[0, 'handtruck', 'se', 92, 22], [4, 'handtruck', 'nw', 92, 24], [1, 'flatcart', 'se', 116, 32], [5, 'flatcart', 'nw', 116, 32], [3, 'coolbox', 'se', 98, 27], [7, 'coolbox', 'nw', 98, 27], [2, 'depot-rack', 'se', 172, 43, 1]] },
  { f: '招牌-分區', cols: 5, split: .53, L: ['kitchen', 'dine', 'shop', 'depot', 'flower'].flatMap((k, i) => [[i, 'sign-' + k, 'se', 74, 19], [i + 5, 'sign-' + k, 'nw', 68, 19]]) },
  { f: '招牌-促銷告示', cols: 5, split: .5, L: [[0, 'sign-sale', 'se', 70, 19], [5, 'sign-sale', 'nw', 70, 19], [1, 'sign-pair', 'se', 84, 19], [6, 'sign-pair', 'nw', 84, 19], [2, 'sign-daily', 'se', 80, 19], [7, 'sign-daily', 'nw', 80, 19], [3, 'sign-open', 'sw', 104, 24], [8, 'sign-open', 'nw', 104, 24], [4, 'sign-hello', 'se', 94, 19], [9, 'sign-hello', 'nw', 94, 19]] } // 營業告示的正面畫成朝左下
  , { f: '施工-圍籬鷹架', cols: 2, split: .46, site: 1, L: [[0, 'fence'], [1, 'fence-star'], [2, 'sign', 'se', 84, 19], [3, 'tower', 'se', 186, 44, 1]] },
  { f: '施工-材料工具', cols: 3, split: .505, site: 1, L: [[0, 'wood', 'se', 118, 28], [1, 'brick', 'se', 98, 25], [2, 'toolbox', 'sw', 96, 24], [3, 'barrow', 'se', 122, 30], [4, 'paint', 'se', 106, 26], [5, 'lamp', 'se', 66, 17, 0, 1]] } // 工程箱畫成朝左下；提燈要擦掉光暈
], FLIP = { se: 'sw', sw: 'se', nw: 'ne' };
async function cell(f, i, cols, split, hard) {
  const { data: d, info: { width: w, height: h } } = await sharp(path.join(RAW, f + '.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), c = i % cols, r = i / cols | 0, s = Math.round(h * split), x0 = Math.round(c * w / cols), y0 = r ? s : 0, W = Math.round((c + 1) * w / cols) - x0, H = (r ? h : s) - y0, b = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) d.copy(b, y * W * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + W) * 4); if (hard) for (let q = 3; q < b.length; q += 4) if (b[q] < 215) b[q] = 0; clean(b, W, H, 0); return sharp(await sharp(b, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer();
}
async function long(png, w, up) { // 占 1×2 格，長邊在右側
  const im = await sharp(png).resize({ width: w }).png().toBuffer({ resolveWithObject: true }), h = im.info.height, W = 232, H = Math.max(64 + h - up + 12, 128), cx = 116, cy = H - 64, p = (a, b) => (cx + (a - b) * 64) + ',' + (cy + (a + b) * 32);
  return sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } }).composite([{ input: Buffer.from('<svg width="' + W + '" height="' + H + '"><filter id="b"><feGaussianBlur stdDeviation="7"/></filter><polygon filter="url(#b)" fill="#1a0a28" fill-opacity=".38" points="' + [p(-.4, -.9), p(.44, -.9), p(.44, .92), p(-.4, .92)].join(' ') + '"/></svg>') }, { input: im.data, left: Math.round(cx - w / 2), top: Math.round(cy + up - h) }]).png().toBuffer();
}
/* 圍籬：一段剛好接一格的邊（畫面上 64×32），拉成正確的斜度；兩根柱子的中心對齊格子的兩個角，占地中心在圖底往上 32 點 */
async function fence(png) {
  const { data: d, info: { width: w, height: h } } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), low = x => { for (let y = h - 1; y >= 0; y--) if (d[(y * w + x) * 4 + 3] > 128) return y; return 0; }, a = Math.round(w * .08), z = Math.round(w * .92), k = 64 / (z - a), H = 124, ya = low(a), s = (ya - low(z)) / (z - a), N = 5, W = 84, o = Buffer.alloc(W * H * 4); // a、z：左右柱子的中心
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const R = [0, 0, 0]; let A = 0; for (let q = 0; q < N * N; q++) { const X = (x + (q % N + .5) / N - W / 2) / k, u = Math.floor(X + (a + z) / 2), v = Math.floor((y + ((q / N | 0) + .5) / N - (H - 32)) / k + X * (.5 - s) + (ya + low(z)) / 2 - 3 / k); if (u < 0 || v < 0 || u >= w || v >= h) continue; const i = (v * w + u) * 4, al = d[i + 3]; A += al; for (let c = 0; c < 3; c++) R[c] += d[i + c] * al; } const i = (y * W + x) * 4; if (A) { for (let c = 0; c < 3; c++) o[i + c] = R[c] / A; o[i + 3] = A / (N * N); } }
  return sharp(o, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}
(async () => {
  const put = (s, n) => s.webp({ quality: 92, alphaQuality: 95 }).toFile(path.join(OUT, n + '.webp')); let n = 0;
  await Promise.all(SHEETS.flatMap(q => q.L.map(async ([i, id, d, w, up, lg, hard]) => { const g = await cell(q.f, i, q.cols, q.split, hard), b = !w ? await fence(g) : lg ? await long(g, w, up) : await piece(g, w / (await sharp(g).metadata()).width, up, 1); if (q.site) { await put(d === 'sw' ? sharp(b).flop() : sharp(b), 'si-' + id); n++; return; } await put(sharp(b), 'fu-' + id + '-' + d); await put(sharp(b).flop(), 'fu-' + id + '-' + FLIP[d]); n += 2; })));
  console.log('完成：物流設備、招牌和施工 ' + n + ' 張 → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
