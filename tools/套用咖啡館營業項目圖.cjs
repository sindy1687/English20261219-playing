/* 把「商業-營業項目圖示」（4 欄 × 3 列）切成 cafe/img/bz-<代號>.webp（128×128）。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館營業項目圖.cjs [輸出資料夾] */
const sharp = require('sharp'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || path.join(ROOT, 'cafe', 'img');
const KEY = ['cafe', 'store', 'cake', 'grocery', 'fashion', 'paper', 'chinese', 'bake', 'drink', 'flower', 'book', 'gift'];
(async () => {
  const f = path.join(ROOT, '_原始素材', '咖啡館家具料理', '商業-營業項目圖示.webp'), { data: d, info: { width: w, height: h } } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  /* 依空白找出每一列、每一欄的界線，物品不會被切到 */
  const gaps = (n, len, sum) => { const o = [0]; for (let i = 1; i < n; i++) { const c = len * i / n, r = len / n * .3; let b = -1, v = 1e9; for (let p = Math.round(c - r); p < c + r; p++) { const s = sum(p) * 1000 + Math.abs(p - c); if (s < v) { v = s; b = p; } } if (v >= 1000) console.log('⚠ 第 ' + i + ' 條界線碰到物品'); o.push(b); } return o.concat(len); };
  const on = (x, y) => d[(y * w + x) * 4 + 3] > 40 ? 1 : 0, Y = gaps(3, h, p => { let s = 0; for (let x = 0; x < w; x++) s += on(x, p); return s; });
  for (let r = 0; r < 3; r++) { const X = gaps(4, w, p => { let s = 0; for (let y = Y[r]; y < Y[r + 1]; y++) s += on(p, y); return s; }); for (let c = 0; c < 4; c++) { const b = await sharp(await sharp(d, { raw: { width: w, height: h, channels: 4 } }).extract({ left: X[c], top: Y[r], width: X[c + 1] - X[c], height: Y[r + 1] - Y[r] }).png().toBuffer()).trim({ background: '#0000', threshold: 20 }).png().toBuffer(); await sharp(b).resize({ width: 120, height: 120, fit: 'contain', background: '#0000' }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: '#0000' }).webp({ quality: 92, alphaQuality: 95 }).toFile(path.join(OUT, 'bz-' + KEY[r * 4 + c] + '.webp')); } }
  console.log('完成 12 張');
})().catch(e => { console.error(e); process.exit(1); });
