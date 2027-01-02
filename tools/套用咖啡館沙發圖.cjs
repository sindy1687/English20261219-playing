/* 等候 1（2027-01-02）：把 10 張長椅、沙發圖（2048×512、四格、透明底）切成遊戲用的圖，存到 cafe/img/。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館沙發圖.cjs <原圖資料夾> [輸出資料夾]
 * 原圖很大，不放進專案。每張圖四格的順序不一樣，所以寫明方向：se 朝右下、sw 朝左下、nw 朝左上、ne 朝右上。L 型沙發只有「開口朝下、開口朝上」兩種。 */
const sharp = require('sharp'), fs = require('fs'), path = require('path'), RAW = process.argv[2], OUT = process.argv[3] || path.join(__dirname, '..', 'cafe', 'img');
/* [代號, 檔名開頭, 幾人座（0＝L 型，占 2×2）, 寬, 占地中心比圖底高幾點, { 方向: 第幾格 }] */
const N = { se: 0, sw: 1, nw: 2, ne: 3 }, B = { se: 0, sw: 1, nw: 3, ne: 2 }, L = [
  ['bench-wood', 'a59449c9', 3, 250, 62, B], ['sofa-love', 'bd3c1801', 2, 192, 44, B], ['sofa-love2', '36157d41', 2, 192, 44, N], ['bench-plush', 'e961c14d', 3, 250, 62, B], ['bench-royal', '68487167', 2, 192, 48, B],
  ['sofa-red', '2766c415', 3, 250, 60, B], ['sofa-red2', 'd42f1137', 3, 250, 60, N], ['sofa-star', '92aab649', 3, 250, 60, B], ['sofa-corner', '114d4abc', 0, 262, 0, { se: 0, sw: 2 }], ['sofa-long', '6ed95443', 5, 376, 92, { se: 1, sw: 0, nw: 3, ne: 2 }]
];
async function cell(f, i) { const b = await sharp(f).ensureAlpha().extract({ left: i * 512 + 5, top: 2, width: 502, height: 508 }).raw().toBuffer(); for (let q = 3; q < b.length; q += 4) if (b[q] < 24) b[q] = 0; return sharp(await sharp(b, { raw: { width: 502, height: 508, channels: 4 } }).png().toBuffer()).trim({ background: '#0000', threshold: 1 }).png().toBuffer(); }
(async () => {
  if (!RAW) throw Error('請寫原圖資料夾'); const all = fs.readdirSync(RAW); let n = 0;
  for (const [id, head, seats, w, up0, M] of L) for (const d in M) {
    const sum = seats ? seats + 1 : 4, im = await sharp(await cell(path.join(RAW, all.find(x => x.startsWith(head))), M[d])).resize({ width: w }).png().toBuffer({ resolveWithObject: true }), h = im.info.height, up = seats ? up0 : d === 'se' ? 34 : 58, below = sum * 16 + 16, W = sum * 64 + 40, H = Math.max(below + h - up + 6, below + 40), cx = W / 2, cy = H - below;
    const long = d === 'se' || d === 'nw', p = (a, b) => (cx + (a - b) * 64) + ',' + (cy + (a + b) * 32), x = seats ? (long ? .42 : seats / 2 - .08) : .92, y = seats ? (long ? seats / 2 - .08 : .42) : .92;
    const shade = '<svg width="' + W + '" height="' + H + '"><filter id="b"><feGaussianBlur stdDeviation="6"/></filter><polygon filter="url(#b)" fill="#1a0a28" fill-opacity=".36" points="' + (seats ? [p(-x, -y), p(x, -y), p(x, y), p(-x, y)] : d === 'se' ? [p(-x, -y), p(x, -y), p(x, 0), p(0, 0), p(0, x), p(-x, y)] : [p(x, -y), p(x, y), p(-x, y), p(-x, 0), p(0, 0), p(0, -y)]).join(' ') + '"/></svg>';
    await sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } }).composite([{ input: Buffer.from(shade) }, { input: im.data, left: Math.round(cx - w / 2), top: Math.round(cy + up - h) }]).webp({ quality: 90, alphaQuality: 95 }).toFile(path.join(OUT, 'fu-' + id + '-' + d + '.webp')); n++;
  }
  console.log('完成：' + n + ' 張 → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
