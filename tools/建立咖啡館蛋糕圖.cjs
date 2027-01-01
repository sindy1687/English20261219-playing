/* 蛋糕店的圖：_原始素材/咖啡館家具料理/蛋糕-整顆切片.webp（6×2，上排整顆、下排切片）切成 cafe/img/gd-<代號>.webp；蛋糕-包裝生日.webp（4×3）的前兩格切成 mi-cakebox、mi-slicebox。都是 128×128 透明底。
 * 每一格依透明度找出最大的那一塊，碰到格子邊緣就往外找，不會切掉。執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/建立咖啡館蛋糕圖.cjs */
const sharp = require('sharp'), path = require('path'), R = path.join(__dirname, '..');
const L = [['蛋糕-整顆切片', 6, 2, 'gd-kw_straw gd-kw_forest gd-kw_matcha gd-kw_cheese gd-kw_star gd-kw_lemon gd-ks_straw gd-ks_forest gd-ks_matcha gd-ks_cheese gd-ks_star gd-ks_lemon'], ['蛋糕-包裝生日', 4, 3, 'mi-cakebox mi-slicebox mi-bdbox - - mi-bdkit - - gd-kb_bear gd-kb_star mi-bdnote']];
(async () => {
  let n = 0; for (const [f, cols, rows, names] of L) {
    const src = path.join(R, '_原始素材/咖啡館家具料理', f + '.webp'), { data: d, info: { width: W, height: H } } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), id = new Int32Array(W * H), B = []; // B：每一塊 [像素數, 左, 上, 右, 下, x 總和, y 總和]
    for (let s = 0; s < W * H; s++) { if (id[s] || d[s * 4 + 3] <= 40) continue; const b = [0, W, H, 0, 0, 0, 0], q = [s]; B.push(b); id[s] = B.length; while (q.length) { const p = q.pop(), x = p % W, y = (p - x) / W; b[0]++; b[1] = Math.min(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], x); b[4] = Math.max(b[4], y); b[5] += x; b[6] += y; for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const r = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && !id[r] && d[r * 4 + 3] > 40) { id[r] = B.length; q.push(r); } } } }
    for (const [i, k] of names.split(' ').entries()) { if (k === '-') continue;
      const mine = B.map((b, j) => [b, j + 1]).filter(([b]) => b[0] > 60 && Math.floor(b[5] / b[0] / W * cols) === i % cols && Math.floor(b[6] / b[0] / H * rows) === Math.floor(i / cols)), big = Math.max(...mine.map(m => m[0][0])), keep = new Set(mine.map(m => m[1])); if (!(big > 3000)) throw Error(k + ' 找不到圖'); if (big > W * H / cols / rows) throw Error(k + ' 和旁邊的圖連在一起');
      const x0 = Math.min(...mine.map(m => m[0][1])), y0 = Math.min(...mine.map(m => m[0][2])), x1 = Math.max(...mine.map(m => m[0][3])), y1 = Math.max(...mine.map(m => m[0][4])), w = x1 - x0 + 1, h = y1 - y0 + 1, o = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * W + x + x0; if (keep.has(id[p]) || !id[p] && d[p * 4 + 3]) d.copy(o, (y * w + x) * 4, p * 4, p * 4 + 4); }
      await sharp(o, { raw: { width: w, height: h, channels: 4 } }).resize(124, 124, { fit: 'contain', position: 'bottom', background: '#0000' }).extend({ top: 2, bottom: 2, left: 2, right: 2, background: '#0000' }).webp({ quality: 86, alphaQuality: 95 }).toFile(path.join(R, 'cafe/img', k + '.webp')); n++; console.log(k, w, h);
    }
  } console.log('完成：' + n + ' 張');
})().catch(e => { console.error(e); process.exit(1); });
