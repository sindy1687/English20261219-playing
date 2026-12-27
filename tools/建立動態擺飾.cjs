/* 把 assets/coffee 的 4 格動畫做成咖啡館的動態擺飾：fu-<id>-se.webp（第一格，商店和拖曳用）、fa-<id>.webp（橫排 4 格）。
 * 用法：node tools/建立動態擺飾.cjs [id…]（需要 sharp）。w＝在 2 倍圖裡的寬度，一格地板寬 128；base＝底座橢圓的半高，決定站在格子的哪裡。 */
const sharp = require('sharp'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'cafe/img');
const L = {
  ottercup: { w: 124, base: 20 }, teaset: { w: 128, base: 18 }, cloudpot: { w: 92, base: 13 }, fishbowl: { w: 108, base: 17 }, snowglobe: { w: 98, base: 17 }, mushdome: { w: 104, base: 19 },
  moonfirefly: { w: 92, base: 14 }, pearllamp: { w: 124, base: 20 }, lotusbox: { w: 122, base: 20 }, moonclock: { src: i => 'furn/moonclock-' + (i + 1), w: 112, base: 14 },
  lilyfount: { w: 218, base: 46, n: 2 }, crystalfall: { w: 224, base: 52, n: 2 }
};
async function make(id) {
  const o = L[id], F = await Promise.all([0, 1, 2, 3].map(i => sharp(path.join(ROOT, 'assets/coffee', (o.src ? o.src(i) : 'otp/' + id + '-' + i) + '.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  const W = F[0].info.width, H = F[0].info.height; let x0 = W, x1 = 0, y0 = H, y1 = 0; // 4 格用同一個範圍裁切，播放時才不會跳
  F.forEach(f => { if (f.info.width !== W || f.info.height !== H) throw Error(id + ' 四格大小不同'); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (f.data[(y * W + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, w = o.w, h = Math.round(ch * w / cw), n = o.n || 1, foot = n * 32 + 16, CW = Math.max(w + 8, n * 128), CH = h + 4 + foot - o.base; // 占地中心離圖片底部 foot
  const sh = Buffer.from(`<svg width="${CW}" height="${CH}"><defs><radialGradient id="g"><stop offset=".45" stop-color="#1e0832" stop-opacity=".42"/><stop offset="1" stop-color="#1e0832" stop-opacity="0"/></radialGradient></defs><ellipse cx="${CW / 2}" cy="${CH - foot + 2}" rx="${w * .5}" ry="${Math.min(foot - 4, o.base * 1.5)}" fill="url(#g)"/></svg>`);
  const im = await Promise.all(F.map(async f => sharp({ create: { width: CW, height: CH, channels: 4, background: '#0000' } }).composite([{ input: sh }, { input: await sharp(f.data, { raw: { width: W, height: H, channels: 4 } }).extract({ left: x0, top: y0, width: cw, height: ch }).resize(w, h).png().toBuffer(), left: Math.round((CW - w) / 2), top: 4 }]).png().toBuffer()));
  await sharp(im[0]).webp({ quality: 86 }).toFile(path.join(OUT, 'fu-' + id + '-se.webp')); const f = path.join(OUT, 'fa-' + id + '.webp');
  await sharp({ create: { width: CW * 4, height: CH, channels: 4, background: '#0000' } }).composite(im.map((b, i) => ({ input: b, left: i * CW, top: 0 }))).webp({ quality: 86 }).toFile(f); console.log(id, CW + '×' + CH, Math.round(fs.statSync(f).size / 1024) + ' KB');
}
(async () => { for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(L)) await make(id); })();
