/* 家具 1（2027-01-02）：把四方向家具圖（2048×512、四格、透明底）切成遊戲用的圖，存到 cafe/img/。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館家具1圖.cjs <原圖資料夾> [輸出資料夾]
 * 原圖很大，不放進專案，只放切好的小圖。每張圖四格的順序不一樣，所以一格一格寫明方向；沒有的方向用左右翻面補。
 * 方向：se 朝右下、sw 朝左下、nw 朝左上（看到背面在右邊）、ne 朝右上（看到背面在左邊） */
const sharp = require('sharp'), fs = require('fs'), path = require('path'), { piece } = require('./套用咖啡館新家具料理.cjs'), { long } = require('./套用咖啡館物流圖.cjs'), RAW = process.argv[2], OUT = process.argv[3] || path.join(__dirname, '..', 'cafe', 'img'), FLIP = { se: 'sw', sw: 'se', nw: 'ne', ne: 'nw' };
/* [代號, 檔名開頭, 寬（一格＝128）, 占地中心比圖底高幾點, { 方向: 第幾格 }, 種類]  種類：long＝1×2 桌子、span＝跨兩格的屏風、arch＝拱門、rail＝一格的矮欄杆 */
const L = [
  ['chair-vip', 'fb9bb9e9', 88, 21, { se: 0, sw: 1, ne: 2 }], ['chair-crown', '2309e2e5', 88, 21, { se: 0, sw: 1, nw: 3, ne: 2 }], ['sofa-plush', 'c45f702d', 104, 25, { se: 0, sw: 1, nw: 2, ne: 3 }],
  ['table-jade', '0c8fabfa', 106, 17, { se: 0 }], ['table-ivory', '942a9582', 124, 20, { se: 0 }], ['table-lace', '9993d77b', 186, 42, { se: 1 }, 'long'], ['table-gala', 'ed15f7c7', 196, 42, { se: 1 }, 'long'],
  ['wc-royal', '50b1ae3d', 92, 24, { se: 0, sw: 1 }], ['ar-royal', '98b67ef2', 0, 0, { se: 1, sw: 0 }, 'arch'], ['sc-star', '706e1e10', 0, 0, { se: 0, sw: 1 }, 'span'], ['sc-zodiac', 'e229de36', 0, 0, { se: 1, sw: 0 }, 'span'], ['pt-rope', '99836bbf', 0, 0, { se: 1, sw: 0 }, 'rail'],
  ['mag-rack', '5d2d950f', 108, 26, { se: 0, sw: 1, nw: 2, ne: 3 }], ['tv-crystal', '6821bb6e', 110, 27, { se: 1, sw: 0, nw: 3, ne: 2 }], ['toy-table', '6f1b6a9d', 118, 30, { se: 0, sw: 1, nw: 2, ne: 3 }], ['musicbox', '546cb295', 84, 21, { se: 0, sw: 1, nw: 2, ne: 3 }], ['sign-gold', '472ebd54', 76, 14, { se: 0, sw: 1, nw: 3, ne: 2 }]
];
async function cell(f, i) { // 格子邊緣有分隔線，先去掉；再去掉很淡的雜點
  const b = await sharp(f).ensureAlpha().extract({ left: i * 512 + 5, top: 2, width: 502, height: 508 }).raw().toBuffer(); for (let q = 3; q < b.length; q += 4) if (b[q] < 24) b[q] = 0;
  return sharp(await sharp(b, { raw: { width: 502, height: 508, channels: 4 } }).png().toBuffer()).trim({ background: '#0000', threshold: 1 }).png().toBuffer();
}
/* 兩根腳（或屏風兩端）落在地上的位置：左右兩側最外面那一段的最低點 */
async function feet(png) { const { data: d, info: { width: w, height: h } } = await sharp(png).raw().toBuffer({ resolveWithObject: true }), low = (a, b) => { for (let y = h - 1; y >= 0; y--) for (let x = a; x < b; x++) if (d[(y * w + x) * 4 + 3] > 120) return y; }; return { w, h, l: low(0, Math.round(w * .2)), r: low(Math.round(w * .8), w) }; }
async function stand(png, W, below, want, lift, base) { // want：畫面上的寬；below：占地中心離圖底多高；lift：腳的厚度
  const q = await feet(png), k = want / q.w, im = await sharp(png).resize({ width: Math.round(want) }).png().toBuffer({ resolveWithObject: true }), up = im.info.height - Math.round((q.l + q.r) / 2 * k) + lift, H = Math.max(below + im.info.height - up + 4, below + 20), bot = below - up; if (bot < 0) throw Error('圖底超出：' + bot);
  const s = base ? '<filter id="b"><feGaussianBlur stdDeviation="5"/></filter><line filter="url(#b)" x1="' + (W / 2 - want * .42) + '" y1="' + (H - below + want * .21 * base) + '" x2="' + (W / 2 + want * .42) + '" y2="' + (H - below - want * .21 * base) + '" stroke="#1a0a28" stroke-opacity=".4" stroke-width="13"/>' : '';
  return sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } }).composite([{ input: Buffer.from('<svg width="' + W + '" height="' + H + '">' + s + '</svg>') }, { input: im.data, left: Math.round(W / 2 - im.info.width / 2), top: H - below - im.info.height + up }]).png().toBuffer();
}
(async () => {
  if (!RAW) throw Error('請寫原圖資料夾'); const all = fs.readdirSync(RAW); let n = 0;
  for (const [id, head, w, up, M, kind] of L) {
    const f = path.join(RAW, all.find(x => x.startsWith(head))), put = (b, d) => { n++; return sharp(b).webp({ quality: 90, alphaQuality: 95 }).toFile(path.join(OUT, 'fu-' + id + '-' + d + '.webp')); }, make = async d => {
      const c = await cell(f, M[d]), s = d === 'se' ? 1 : -1; if (kind === 'long') return long(c, w, up); if (kind === 'arch') return stand(c, 232, 64, 172, 9, 0); if (kind === 'span') return stand(c, 232, 64, 140, 4, s); if (kind === 'rail') return stand(c, 104, 48, 82, 6, s);
      return piece(c, w / (await sharp(c).metadata()).width, up, 1);
    }, one = Object.keys(M).length === 1 && kind !== 'long';
    for (const d in M) { const b = await make(d); await put(b, d); if (!one && M[FLIP[d]] === undefined) await put(await sharp(b).flop().png().toBuffer(), FLIP[d]); }
  }
  console.log('完成：' + n + ' 張 → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
