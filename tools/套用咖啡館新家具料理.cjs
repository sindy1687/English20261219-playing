/* 把老師放進來的「家具圖」「料理圖」（5 欄 × 2 列、透明底）切成遊戲用的圖，存到 cafe/img/。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/套用咖啡館新家具料理.cjs [輸出資料夾]
 * 會自動清掉去背留下的碎點；每件家具左右翻面，正面、背面兩張就能做出四個方向。要加新的一張圖：在 SHEETS 加一筆。 */
const sharp = require('sharp'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), RAW = path.join(ROOT, '_原始素材', '咖啡館家具料理'), OUT = process.argv[2] || path.join(ROOT, 'cafe', 'img');
/* 每張圖：split＝上下兩列的分界；soft＝要不要擦掉淡黃色光點；front／back＝上排、下排畫的是哪個方向（另一個方向由左右翻面得到）；沒有 front＝十件都不同、只有一個方向。
 * 每件：[代號, 畫面上的寬（一格＝128）, 占地中心比圖底高幾點（沒寫＝寬的四分之一，方形底座用）]；null＝不使用 */
const SHEETS = [
  { f: '家具-2026-12', soft: 1, split: 360, only: 'se', L: [null, null, ['table-grand', 226, 0, 2], null, ['sofa', 122, 26, 1, 'sw'], ['register-star', 122, 0, 1, 'sw'], null, null, null, ['pot-star', 80, 16]] },
  { f: '家具-桌子', split: 388, only: 'se', L: [['table-round', 104, 12], ['table-marble', 104, 21], ['table-square', 116], ['table-violet', 116], ['table-astro', 102, 13], ['table-stump', 104, 16], ['table-moon', 104, 12], ['table-crystal', 104, 16], ['table-petal', 104, 12], ['table-star', 104, 13]] },
  { f: '家具-椅子', split: 395, front: 'se', back: 'ne', L: [['chair-wood', 76, 18], ['chair-velvet', 92, 19], ['chair-rose', 80, 18], ['chair-rattan', 90, 18], ['chair-moon', 78, 18]] },
  { f: '家具-飲料機', split: 388, front: 'se', back: 'nw', L: [['bar', 122], ['bar-boba', 122], ['bar-juice', 122], ['bar-soda', 122], ['bar-tea', 122]] },
  { f: '家具-烤箱爐台', split: 392, front: 'sw', back: 'ne', L: [['oven-cream', 120], ['oven', 120], ['stove', 120], ['oven-waffle', 120], ['stove-cauldron', 120]] },
  { f: '家具-櫃台', split: 385, front: 'se', back: 'nw', L: [['register', 120], ['case-cake', 120], ['sink', 120], ['fridge', 120], ['pantry', 120]] },
  { f: '家具-裝飾', split: 392, only: 'se', L: [['pot-lily', 84, 12], ['plant', 88, 12], ['lamp', 62, 14, 1, 0, 1], ['board-menu', 84, 15, 1, 'flip'], ['bookcase', 112, 25, 1, 'flip'], ['flower', 104, 15], ['gramophone', 84, 16, 1, 'flip'], ['telescope', 84, 15, 1, 'sw'], ['fountain', 218, 55, 2], ['cat-statue', 74, 11, 1, 'flip']] }
], FLIP = { se: 'sw', sw: 'se', ne: 'nw', nw: 'ne' }, DI = ['cookie', 'bubbletea', 'cocoa', 'croissant', 'shortcake', 'starfizz', 'pudding', 'macaron', 'parfait', 'nightcake'];
async function grid(f, soft, split) { // 切成十格，每格只留主體
  const { data: d, info: { width: w, height: h } } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), o = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
    const x0 = Math.round(c * w / 5), y0 = r ? split : 0, W = Math.round((c + 1) * w / 5) - x0, H = (r ? h : split) - y0, b = Buffer.alloc(W * H * 4); for (let y = 0; y < H; y++) d.copy(b, y * W * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + W) * 4); clean(b, W, H, soft === 1 || soft && soft[r * 5 + c]); o.push(await sharp(b, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer().then(p => sharp(p).trim({ threshold: 1 }).png().toBuffer()));
  } return o;
}
async function crop(f, x0, y0, x1, y1, soft) { // 直接指定範圍（以 1344 寬的圖為準），清碎點、裁掉空白
  const { data: d, info: { width: w, height: h } } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), k = w / 1344; [x0, y0, x1, y1] = [x0, y0, x1, y1].map(v => Math.round(v * k)); x1 = Math.min(x1, w); y1 = Math.min(y1, h); const W = x1 - x0, H = y1 - y0, b = Buffer.alloc(W * H * 4); for (let y = 0; y < H; y++) d.copy(b, y * W * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x1) * 4); clean(b, W, H, soft);
  return sharp(await sharp(b, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer();
}
/* 把平的圖貼到斜面：inv(x, y) 回傳原圖位置 [0～1, 0～1] */
async function warp(png, W, H, inv) {
  const { data: d, info: { width: w, height: h } } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), o = Buffer.alloc(W * H * 4), N = 5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let R = [0, 0, 0], A = 0; for (let q = 0; q < N * N; q++) { const [u, v] = inv(x + (q % N + .5) / N, y + ((q / N | 0) + .5) / N); if (u < 0 || v < 0 || u >= 1 || v >= 1) continue; const k = ((v * h | 0) * w + (u * w | 0)) * 4, a = d[k + 3]; A += a; for (let c = 0; c < 3; c++) R[c] += d[k + c] * a; } const k = (y * W + x) * 4; if (A) for (let c = 0; c < 3; c++) o[k + c] = R[c] / A; o[k + 3] = A / N / N; }
  return sharp(o, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}
function comp(m, w, h) { const id = new Int32Array(w * h), n = [0]; for (let i = 0; i < w * h; i++) { if (id[i] || !m[i]) continue; const k = n.length, q = [i]; id[i] = k; let c = 0; while (q.length) { const p = q.pop(), x = p % w; c++; for (const j of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (j >= 0 && j < w * h && !id[j] && m[j]) { id[j] = k; q.push(j); } } n.push(c); } return { id, n }; }
function clean(b, w, h, soft) {
  /* 淡黃色的光點：亮、偏黃橘、沒有深色輪廓，而且連到透明的地方才清掉（從外面往內擦） */
  const N = w * h, pale = i => { const r = b[i * 4], g = b[i * 4 + 1], u = b[i * 4 + 2]; return r > 225 && g > 170 && u > 70 && r - u > 38 && g - u > 18; }, out = new Uint8Array(N), q = []; const a = i => b[i * 4 + 3];
  if (soft) { for (let i = 0; i < N; i++) if (a(i) < 40) { out[i] = 1; q.push(i); } while (q.length) { const p = q.pop(), x = p % w; for (const j of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (j >= 0 && j < N && !out[j] && pale(j)) { out[j] = 1; q.push(j); } } for (let i = 0; i < N; i++) if (out[i]) b[i * 4 + 3] = 0; }
  /* 縮一圈再找最大的一塊，才不會被碎點連在一起；再往外長回來 */
  let m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = a(i) > 60 ? 1 : 0; const near = (s, v) => { const o = new Uint8Array(N); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let c = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h && s[Y * w + X]) c++; } o[y * w + x] = c >= v ? 1 : 0; } return o; };
  const core = near(m, 8), { id, n } = comp(core, w, h), big = Math.max(...n); let k = new Uint8Array(N); for (let i = 0; i < N; i++) k[i] = n[id[i]] >= big * .012 && id[i] ? 1 : 0; for (let t = 0; t < 2; t++) { const g = near(k, 1); for (let i = 0; i < N; i++) k[i] = g[i] && m[i] ? 1 : 0; } const sm = near(k, 4); for (let i = 0; i < N; i++) if (!k[i] || !sm[i]) b[i * 4 + 3] = 0;
}
/* 圖寬＝占地寬＋邊；占地中心離底部 (長＋寬)×16＋16；底下墊一層淡淡的影子 */
async function piece(png, k, up, cell) {
  const im = await sharp(png).resize({ width: Math.round((await sharp(png).metadata()).width * k) }).png().toBuffer({ resolveWithObject: true }), w = im.info.width, h = im.info.height, below = cell * 32 + 16, CW = Math.max(cell * 128 + 40, w + 8), H = Math.max(below + h - up + 4, below + 20), rx = cell * 128 * .5 * (up < 24 ? .72 : .98);
  return sharp({ create: { width: CW, height: H, channels: 4, background: '#0000' } }).composite([{ input: Buffer.from(`<svg width="${CW}" height="${H}"><defs><radialGradient id="g"><stop offset=".45" stop-color="#1a0a28" stop-opacity=".34"/><stop offset="1" stop-color="#1a0a28" stop-opacity="0"/></radialGradient></defs><ellipse cx="${CW / 2}" cy="${H - below}" rx="${rx}" ry="${rx / 2}" fill="url(#g)"/></svg>`) }, { input: im.data, left: Math.round((CW - w) / 2), top: Math.round(H - below + up - h) }]).png().toBuffer();
}
module.exports = { clean, piece };
if (require.main === module) (async () => {
  const find = n => path.join(RAW, n + '.webp'), put = (s, n) => s.webp({ quality: 92, alphaQuality: 95 }).toFile(path.join(OUT, n + '.webp')); let n = 0;
  const D = await grid(find('料理-2026-12'), 1, 360); for (let i = 0; i < 10; i++) await put(sharp(D[i]).resize(128, 128, { fit: 'contain', background: '#0000' }), 'di-' + DI[i]);
  await Promise.all(SHEETS.map(async q => {
    const G = await grid(find(q.f), q.soft || q.L.map(o => o && o[5]), q.split);
    for (let i = 0; i < q.L.length; i++) { const o = q.L[i]; if (!o) continue; const [id, w, u, cell = 1, two] = o, k = w / (await sharp(G[i]).metadata()).width, up = u || Math.round(w / 4), one = async (p, d, flip) => { const b = await piece(p, k, up, cell); await put(sharp(b), 'fu-' + id + '-' + d); if (flip) await put(sharp(b).flop(), 'fu-' + id + '-' + FLIP[d]); n++; };
      if (two === 'flip') await one(G[i], 'sw', 1); else if (q.only) await one(G[i], q.only, two); else { await one(G[i], q.front, 1); await one(G[i + 5], q.back, 1); } }
  }));
  /* 長家具（占 1×2 格）：原圖長邊在右側＝正面朝右下。back：櫃子比一格薄，往背後的牆靠幾點 */
  const LG = find('家具-長家具'), long = async (box, w, up, id, d, bx) => {
    const im = await sharp(await crop(LG, ...box)).resize({ width: w }).png().toBuffer({ resolveWithObject: true }), h = im.info.height, W = 232, H = Math.max(64 + h - up + 12, 128), cx = 116, cy = H - 64, p = (a, b) => (cx + (a - b) * 64) + ',' + (cy + (a + b) * 32), sh = Buffer.from('<svg width="' + W + '" height="' + H + '"><filter id="b"><feGaussianBlur stdDeviation="7"/></filter><polygon filter="url(#b)" fill="#1a0a28" fill-opacity=".38" points="' + [p(-.4, -.9), p(.44, -.9), p(.44, .92), p(-.4, .92)].join(' ') + '"/></svg>'),
      b = await sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } }).composite([{ input: sh }, { input: im.data, left: Math.round(cx - w / 2 + bx), top: Math.round(cy + up - h + bx / 2) }]).png().toBuffer(); await put(sharp(b), 'fu-' + id + '-' + d); await put(sharp(b).flop(), 'fu-' + id + '-' + FLIP[d]); n++;
  };
  await long([10, 80, 336, 383], 184, 41, 'table-long', 'se', 0); await long([10, 440, 336, 756], 195, 44, 'table-linen', 'se', 0);
  await long([345, 20, 672, 383], 162, 41, 'cabinet', 'se', -9); await long([345, 400, 672, 756], 162, 41, 'cabinet', 'nw', 9); await long([700, 5, 1000, 383], 166, 41, 'books', 'se', -9); await long([700, 385, 1000, 756], 166, 41, 'books', 'nw', 9);
  for (const [box, id, w, up] of [[[1040, 30, 1330, 383], 'globe', 104, 11], [[1040, 410, 1330, 756], 'hourglass', 74, 13]]) { const p = await crop(LG, ...box); await put(sharp(await piece(p, w / (await sharp(p).metadata()).width, up, 1)), 'fu-' + id + '-se'); n++; }
  /* 地毯：圓的壓扁一半；長的鋪在 1×2 格 */
  const RG = find('地毯'); for (const [box, id, w] of [[[20, 200, 360, 550], 'rug-star', 176], [[362, 190, 712, 560], 'rug-night', 182]]) { await put(sharp(await sharp({ create: { width: 296, height: 160, channels: 4, background: '#0000' } }).composite([{ input: await sharp(await crop(RG, ...box)).resize(w, w >> 1, { fit: 'fill' }).png().toBuffer(), left: 148 - (w >> 1), top: 80 - (w >> 2) }]).png().toBuffer()), 'fu-' + id + '-se'); n++; }
  for (const [box, id] of [[[713, 110, 1016, 650], 'rug-long'], [[1017, 100, 1330, 655], 'rug-flower']]) { const b = await warp(await crop(RG, ...box), 232, 128, (x, y) => { const a = (x - 116) / 64, c = (y - 64) / 32; return [(a + c) / 2 / .94 + .5, (c - a) / 2 / 1.84 + .5]; }); await put(sharp(b), 'fu-' + id + '-se'); await put(sharp(b).flop(), 'fu-' + id + '-sw'); n++; }
  /* 牆飾：[範圍, 代號, 寬, 中心高度（格）, 擦光暈]；大門固定在左牆 */
  const WD = find('牆飾大門'); for (const [box, id, w, z, soft] of [[[291, 60, 530, 440], 'window', 60, 1.75], [[535, 90, 845, 380], 'painting', 64, 1.78], [[846, 30, 1095, 445], 'banner', 52, 1.74], [[1096, 60, 1344, 445], 'sconce', 38, 1.6, 1], [[40, 470, 270, 700], 'clock', 48, 1.9], [[270, 460, 520, 720], 'wreath', 54, 1.8], [[525, 500, 818, 670], 'shelf-cup', 66, 1.62], [[819, 450, 1098, 725], 'window-drape', 68, 1.72], [[1099, 470, 1330, 700], 'star-chart', 48, 1.85]]) {
    const p = await crop(WD, ...box, soft), m = await sharp(p).metadata(), h = w * m.height / m.width * 1.225, W = 168, H = 312, cx = 84 + 29.4, cy = H - 48 - 14.7 - z * 78.4, b = await warp(p, W, H, (x, y) => [(x - cx) / w + .5, (y - cy - (x - cx) / 2) / h + .5]); await put(sharp(b), 'fu-' + id + '-se'); await put(sharp(b).flop(), 'fu-' + id + '-sw'); n++; }
  { const w = 78, h = 178, cx = 54, cy = 316 - 48 - 15.4 - h / 2, p = await crop(WD, 30, 30, 291, 445); await put(sharp(await warp(p, 168, 316, (x, y) => [(x - cx) / w + .5, (y - cy + (x - cx) / 2) / h + .5])), 'mi-door'); n++; }
  /* 廚房工具：放在小方桌上當擺設；平底鍋、打蛋器、擀麵棍掛在牆上；托盤給服務生用 */
  const TL = await grid(find('工具'), 0, 390), DESK = (await grid(find('家具-桌子'), 0, 388))[2], at = async (p, w) => { const b = await sharp(p).resize({ width: w }).png().toBuffer({ resolveWithObject: true }); return { b: b.data, w: b.info.width, h: b.info.height }; };
  for (const [i, id, w] of [[0, 'desk-bowl', 58], [4, 'desk-grinder', 50], [5, 'desk-teapot', 60], [6, 'desk-shaker', 30], [7, 'desk-board', 66], [8, 'desk-scale', 44]]) {
    const d = await at(DESK, 92), t = await at(TL[i], w), top = Math.round(d.h * .23), pad = Math.max(0, t.h - top - 9), b = await sharp({ create: { width: d.w, height: d.h + pad, channels: 4, background: '#0000' } }).composite([{ input: d.b, left: 0, top: pad }, { input: t.b, left: Math.round((d.w - t.w) / 2), top: Math.max(0, pad + top + (i === 7 ? 17 : 10) - t.h) }]).png().toBuffer(); await put(sharp(await piece(b, 1, 23, 1)), 'fu-' + id + '-se'); n++;
  }
  { const W = 4, bar = '<rect x="4" y="6" width="248" height="26" rx="9" fill="#8a5230" stroke="#4a2716" stroke-width="6"/><rect x="14" y="12" width="228" height="5" rx="2" fill="#c98a56"/>' + [44, 128, 212].map(x => '<circle cx="' + x + '" cy="34" r="8" fill="#f0c25a" stroke="#6b4413" stroke-width="4"/>').join(''), hang = async (i, h, r) => sharp(await sharp(TL[i]).rotate(r, { background: '#0000' }).png().toBuffer()).trim().resize({ height: h }).png().toBuffer({ resolveWithObject: true }), P = [await hang(2, 200, -45), await hang(3, 180, -48), await hang(1, 200, -45)];
    const flat = await sharp({ create: { width: 256, height: 250, channels: 4, background: '#0000' } }).composite([{ input: Buffer.from('<svg width="256" height="250">' + bar + '</svg>') }, ...P.map((p, i) => ({ input: p.data, left: Math.max(0, Math.min(256 - p.info.width, [44, 128, 212][i] - (p.info.width >> 1))), top: 38 }))]).raw().toBuffer(), CW = 168, H = 312, o = Buffer.alloc(CW * H * 4), w = 62, h = 62, cx = 84 + 29.4, cy = H - 48 - 14.7 - 1.72 * 78.4; // 和畫框掛在同一個位置；牆面往右下斜，斜度一半
    for (let y = 0; y < H; y++) for (let x = 0; x < CW; x++) { let R = [0, 0, 0, 0]; for (let q = 0; q < 16; q++) { const X = x + (q % 4 + .5) / W, Y = y + ((q >> 2) + .5) / W, u = (X - cx) / w + .5, v = (Y - cy - (X - cx) / 2) / h + .5; if (u < 0 || v < 0 || u >= 1 || v >= 1) continue; const k = ((v * 250 | 0) * 256 + (u * 256 | 0)) * 4, a = flat[k + 3]; R[3] += a; for (let c = 0; c < 3; c++) R[c] += flat[k + c] * a; } const k = (y * CW + x) * 4; if (R[3]) for (let c = 0; c < 3; c++) o[k + c] = R[c] / R[3]; o[k + 3] = R[3] / 16; }
    const img = () => sharp(o, { raw: { width: CW, height: H, channels: 4 } }); await put(img(), 'fu-rack-tools-se'); await put(img().flop(), 'fu-rack-tools-sw'); n++; }
  await put(sharp(TL[9]).resize(94, 94, { fit: 'contain', background: '#0000' }).extend({ top: 17, bottom: 17, left: 17, right: 17, background: '#0000' }), 'mi-tray');
  /* 地板：一塊畫好的正方形鋪滿 4×4 格，輸出 16 個菱形；壁紙：一格寬的牆，往右下斜 */
  const px = async f => { const r = await sharp(find(f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: r.data, w: r.info.width, h: r.info.height }; }, pick = (I, x, y, R) => { x = Math.max(0, Math.min(I.w - 1.001, x)); y = Math.max(0, Math.min(I.h - 1.001, y)); const a = x | 0, b = y | 0, p = x - a, q = y - b; for (let c = 0; c < 3; c++) { const g = (i, j) => I.d[((b + j) * I.w + a + i) * 4 + c]; R[c] += (g(0, 0) * (1 - p) + g(1, 0) * p) * (1 - q) + (g(0, 1) * (1 - p) + g(1, 1) * p) * q; } };
  const FLR = await px('地板'), fk = FLR.w / 1248; for (const [i, id] of ['fl-oak', 'fl-violet', 'fl-marble', 'fl-herring', 'fl-night', 'fl-checker'].entries()) {
    const X0 = ([83, 457, 831][i % 3] + 2) * fk, Y0 = ([60, 440][i / 3 | 0] + 2) * fk, A = 330 * fk, o = Buffer.alloc(512 * 256 * 4);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) { const R = [0, 0, 0]; let m = 0; for (let q = 0; q < 9; q++) { const a = (x % 128 + (q % 3 + .5) / 3 - 64) / 64, b = (y % 64 + ((q / 3 | 0) + .5) / 3) / 32, u = (a + b) / 2, v = (b - a) / 2; if (u < 0 || v < 0 || u > 1 || v > 1) continue; m++; pick(FLR, X0 + ((x >> 7) + u) / 4 * A, Y0 + ((y >> 6) + v) / 4 * A, R); } const k = (y * 512 + x) * 4; if (m) for (let c = 0; c < 3; c++) o[k + c] = R[c] / m; o[k + 3] = m / 9 * 255; }
    await put(sharp(o, { raw: { width: 512, height: 256, channels: 4 } }), id); }
  const WP = await px('壁紙'), wk = WP.w / 1344, HH = 454; for (const [i, id] of ['wl-plum', 'wl-night', 'wl-cream', 'wl-mint', 'wl-rose'].entries()) {
    const X0 = ([25, 290, 555.5, 821, 1087][i] + 1) * wk, w = 116 * wk, vy = v => (v < .06 ? 43 + v / .06 * 28 : v < .65 ? 73 + (v - .06) / .59 * 199 : 506 + (v - .65) / .35 * 206) * wk, // 花紋每 116 點重複一次：只取半條放大，花紋才看得清楚；護牆板壓矮一點
      o = Buffer.alloc(128 * (HH + 64) * 4);
    for (let y = 0; y < HH + 64; y++) for (let x = 0; x < 128; x++) { const R = [0, 0, 0]; let m = 0; for (let q = 0; q < 9; q++) { const a = x + (q % 3 + .5) / 3, b = y + ((q / 3 | 0) + .5) / 3 - a / 2; if (b < 0 || b >= HH) continue; m++; pick(WP, X0 + a / 128 * w, vy(b / HH), R); } const k = (y * 128 + x) * 4, t = (y - x / 2) / HH, sh = 1 - .2 * Math.max(0, 1 - t / .22); if (m) for (let c = 0; c < 3; c++) o[k + c] = R[c] / m * sh; o[k + 3] = m / 9 * 255; }
    await put(sharp(o, { raw: { width: 128, height: HH + 64, channels: 4 } }), id); }
  console.log('完成：家具 ' + n + ' 張原圖、料理 10 種、地板 6 種、壁紙 5 種 → ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
