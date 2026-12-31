/* 30 道新料理：把 _原始素材/咖啡館家具料理/料理-咖啡、料理-茶飲、料理-餐點（每張 5×2）切成 cafe/img/di-<代號>.webp（128×128，透明底）。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/建立咖啡館新料理圖.cjs */
const sharp = require('sharp'), path = require('path'), R = path.join(__dirname, '..');
const L = { '料理-咖啡': 'macchiato nutlatte starlatte moonlatte mocha vienna nightcoffee roselatte auroralatte crowncoffee', '料理-茶飲': 'ambertea fruittea berryshake blueyogurt nighttea moonlemon rosetea jadefruit rainbowstar galaxycup', '料理-餐點': 'hamtoast moonsand salad starrice pumpkin mushpasta gratin seafood drumstick steak' };
(async () => {
  let n = 0; for (const f in L) { const src = path.join(R, '_原始素材/咖啡館家具料理', f + '.webp'), { data: d, info: { width: W, height: H } } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [i, k] of L[f].split(' ').entries()) {
      const x0 = Math.round(i % 5 * W / 5), x1 = Math.round((i % 5 + 1) * W / 5), y0 = i < 5 ? 0 : H >> 1, y1 = i < 5 ? H >> 1 : H; let a = x1, b = x0, c = y1, e = y0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (d[(y * W + x) * 4 + 3] > 40) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); }
      if (a - x0 < 2 || x1 - b < 3 || c - y0 < 2 || y1 - e < 3) throw Error(k + ' 碰到格子邊緣，請檢查原圖');
      await sharp(src).extract({ left: a, top: c, width: b - a + 1, height: e - c + 1 }).resize(124, 124, { fit: 'contain', background: '#0000' }).extend({ top: 2, bottom: 2, left: 2, right: 2, background: '#0000' }).webp({ quality: 88, alphaQuality: 95 }).toFile(path.join(R, 'cafe/img/di-' + k + '.webp')); n++;
    } } console.log('完成：' + n + ' 道料理');
})().catch(e => { console.error(e); process.exit(1); });
