/* 把「設備-洗碗」「餐具-乾淨」「餐具-髒」（都是 5 欄 × 2 列）切成遊戲用的圖，存到 cafe/img/。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館洗碗餐具圖.cjs [輸出資料夾]
 * 家具 fu-dw-*；乾淨餐具 dw-<代號>、髒餐具 dd-<代號>（128×128）。「餐具-乾淨」是白底，從邊緣往內去掉白色，杯子把手裡面的白色也去掉。
 * 洗碗設備其他幾格（雙槽、三槽、洗碗機、烘乾櫃、推車）和刀叉、茶壺等後面幾期再用 */
const sharp = require('sharp'), path = require('path'), { cell } = require('./套用咖啡館物流圖.cjs'), { piece } = require('./套用咖啡館新家具料理.cjs'), ROOT = path.join(__dirname, '..'), RAW = path.join(ROOT, '_原始素材', '咖啡館家具料理'), OUT = process.argv[2] || path.join(ROOT, 'cafe', 'img');
const FU = [[0, 'dw-sink', 118, 30], [7, 'dw-rack', 112, 29], [8, 'dw-back', 116, 30]], KIND = ['cup', 'tea', 'glass', 'plate', 'sweet', 'soup', 'deep', 'ice'];
const put = (s, n) => s.webp({ quality: 92, alphaQuality: 95 }).toFile(path.join(OUT, n + '.webp'));
/* 一格裡面只留下最大的一塊（旁邊的雜點不要），再縮成小圖 */
async function icon(d, w, h, name) {
  const lab = new Int32Array(w * h), q = []; let best = 0, bn = 0, n = 0; for (let i = 0; i < w * h; i++) { if (lab[i] || d[i * 4 + 3] < 40) continue; n++; let c = 0; lab[i] = n; q.push(i); while (q.length) { const p = q.pop(), x = p % w; c++; for (const k of [p - w, p + w, x ? p - 1 : -1, x < w - 1 ? p + 1 : -1]) if (k >= 0 && k < w * h && !lab[k] && d[k * 4 + 3] >= 40) { lab[k] = n; q.push(k); } } if (c > bn) { bn = c; best = n; } }
  for (let i = 0; i < w * h; i++) if (lab[i] !== best) d[i * 4 + 3] = 0; const t = await sharp(await sharp(d, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()).trim({ background: '#0000', threshold: 1 }).png().toBuffer();
  await put(sharp(t).resize({ width: 120, height: 120, fit: 'contain', background: '#0000' }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: '#0000' }), name);
}
async function sheet(f, white, pre, split, cut) { // cut：每一欄的左右邊界
  const { data: d, info: { width: w, height: h } } = await sharp(path.join(RAW, f + '.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (white) { const ok = i => Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >= 244, seen = new Uint8Array(w * h); for (let s = 0; s < w * h; s++) { if (seen[s] || !ok(s)) continue; const L = [s]; let edge = 0, lo = 255; seen[s] = 1; for (let a = 0; a < L.length; a++) { const p = L[a], x = p % w, y = p / w | 0; if (!x || !y || x === w - 1 || y === h - 1) edge = 1; for (const k of [p - w, p + w, x ? p - 1 : -1, x < w - 1 ? p + 1 : -1]) if (k >= 0 && k < w * h && !seen[k] && ok(k)) { seen[k] = 1; L.push(k); } } if (edge || L.length > 120 && L.reduce((a, p) => a + d[p * 4 + 2], 0) / L.length > 252.5) for (const p of L) d[p * 4 + 3] = 0; } // 圍起來的純白＝把手裡面的背景
    for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] && [i - 1, i + 1, i - w, i + w].some(k => k >= 0 && k < w * h && !d[k * 4 + 3])) { const m = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); if (m > 150) d[i * 4 + 3] = Math.round(255 * (255 - m) / 105); } } // 邊緣的白邊變半透明
  for (let i = 0; i < 8; i++) { const c = i % 5, r = i / 5 | 0, x0 = cut ? cut[c] : Math.round(c * w / 5), x1 = cut ? cut[c + 1] : Math.round((c + 1) * w / 5), s = Math.round(h * split), y0 = r ? s : 0, y1 = r ? h : s, W = x1 - x0, H = y1 - y0, b = Buffer.alloc(W * H * 4); for (let y = 0; y < H; y++) d.copy(b, y * W * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x1) * 4); await icon(b, W, H, pre + KIND[i]); }
}
(async () => {
  for (const [i, id, w, up] of FU) { const g = await cell('設備-洗碗', i, 5, .5, 0), b = await piece(g, w / (await sharp(g).metadata()).width, up, 1), m = await sharp(b).metadata(); await put(sharp(b), 'fu-' + id + '-se'); await put(sharp(b).flop(), 'fu-' + id + '-sw'); console.log(id, m.width, m.height); }
  await sheet('餐具-乾淨', 1, 'dw-', .5, [0, 275, 575, 797, 1098, 1376]); await sheet('餐具-髒', 0, 'dd-', .52); console.log('完成：設備 6 張、餐具 16 張 → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
