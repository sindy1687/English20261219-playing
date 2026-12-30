/* 把網站現有的動物動畫整理成遊樂園「出場角色」的分格圖：games/shared/img/skins/
 *   <代號>.webp 站立圖　<代號>-s.webp 一橫排分格圖　<代號>-a.webp 商店預覽動畫。原圖不會更動。
 * 每一格只留最大的一塊（去掉畫在圖裡的影子、速度線），腳底對齊、左右置中，全部面向右邊。
 * 執行：node tools/建立遊樂園角色.cjs（需要 sharp）。新增：這裡加一行並執行（會自動更新 games/list.js 的 PARK_SKINS 格寬），再加進 GAS 的 PK_SKINS。 */
const path = require('path'), fs = require('fs'), sharp = require('sharp'), R = path.join(__dirname, '..'), OUT = path.join(R, 'games/shared/img/skins'), NO = { r: 0, g: 0, b: 0, alpha: 0 };
const C = 'assets/coffee/', F = 'assets/rpg/forest-monsters-2d/monsters/', H = 240;
const K = { // 原圖, 原圖第幾格要用, 是否左右翻轉, 預覽播放哪幾格（分格圖的編號）
  sk_bunny: [C + '6a1d96085b1b.webp', [6, 5, 8, 9, 10, 2, 0, 7], 0, [1, 2, 3, 4]], sk_fox: [C + 'a407481ecd70.webp', [4, 8, 9, 10, 11, 0, 1, 13, 15], 0, [1, 2, 3, 4]],
  sk_lamb: [C + 'f316ed4f7105.webp', [3, 2, 4, 5, 6, 1, 7, 0], 0, [1, 2, 3, 4]], sk_kitty: [C + 'pet-cat-anim.gif', [0, 1, 2, 3, 4, 7], 0, [0, 1, 0, 5]],
  sk_pup: [F + 'wild-dog.webp', [1, 2, 3, 0], 1, [0, 1, 2, 1]], sk_snow: [F + 'snow-fox.webp', [3, 0, 1, 2], 1, [1, 2, 0, 2]], sk_wolf: [F + 'mist-wolf.webp', [0, 1, 2, 3], 1, [0, 1, 2, 1]],
  sk_owl: [F + 'nightwing.webp', [0, 1, 2, 3], 0, [1, 2, 3, 2]], sk_wave: [F + 'water-sprite.webp', [0, 1, 2, 3], 0, [0, 1, 2, 3]], sk_golem: [F + 'rock-beast.webp', [0, 1, 2, 3], 0, [0, 1, 2, 3]],
  /* 走路圖：4×4 格（正面、背面、向左、向右各 4 格），用正面第 1、3 格和向右 4 格 */
  sk_wrabbit: ['assets/char-bunny-walk.webp', [0, 12, 13, 14, 15, 2], 0, [1, 2, 3, 4], 4],
  sk_wgray: ['assets/char-sprout-walk.webp', [0, 12, 13, 14, 15, 2], 0, [1, 2, 3, 4], 4],
  sk_wfox: ['assets/char-fox-walk.webp', [0, 12, 13, 14, 15, 2], 0, [1, 2, 3, 4], 4],
  sk_wcoon: ['assets/char-raccoon-walk.webp', [0, 12, 13, 14, 15, 2], 0, [1, 2, 3, 4], 4],
  sk_wowl: ['assets/char-owl-walk.webp', [0, 12, 13, 14, 15, 2], 0, [1, 2, 3, 4], 4],
  sk_wchef: ['assets/char-hedgehog-walk.webp', [0, 12, 13, 14, 15, 2], 0, [1, 2, 3, 4], 4],
  sk_wdeer: ['assets/char-deer-walk.webp', [0, 12, 13, 14, 15, 2], 0, [1, 2, 3, 4], 4]
};
function biggest(d, W, Hh) { // 只留最大的相連區塊
  const id = new Int32Array(W * Hh), q = []; let n = 0, best = 0, bn = 0;
  for (let i = 0; i < id.length; i++) if (!id[i] && d[i * 4 + 3] > 40) { let c = 0; n++; q.push(i); id[i] = n; while (q.length) { const p = q.pop(), x = p % W; c++; for (const [j, ok] of [[p - 1, x > 0], [p + 1, x < W - 1], [p - W, p >= W], [p + W, p < W * (Hh - 1)]]) if (ok && !id[j] && d[j * 4 + 3] > 40) { id[j] = n; q.push(j); } } if (c > bn) { bn = c; best = n; } }
  const near = i => { const x = i % W; for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) { const j = i + a * W + b; if (x + b >= 0 && x + b < W && j >= 0 && j < id.length && id[j] === best) return true; } return false; }; // 邊緣的半透明像素要保留
  let x0 = W, y0 = Hh, x1 = 0, y1 = 0; for (let i = 0; i < id.length; i++) { if (id[i] === best || (id[i] === 0 && d[i * 4 + 3] && near(i))) { const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } else d[i * 4 + 3] = 0; }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const wide = {};
  for (const k in K) {
    const [src, use, flip, pre, grid] = K[k], f = path.join(R, src), m = await sharp(f, { animated: true }).metadata(), W = m.width / (grid || 1), Hh = (m.pageHeight || m.height) / (grid || 1), fr = [];
    for (const n of use) { const d = await (grid ? sharp(f).extract({ left: n % grid * W, top: Math.floor(n / grid) * Hh, width: W, height: Hh }) : sharp(f, { page: n })).ensureAlpha().raw().toBuffer(), b = biggest(d, W, Hh); let s = sharp(d, { raw: { width: W, height: Hh, channels: 4 } }).extract(b); if (flip) s = s.flop(); fr.push({ b, png: await s.png().toBuffer() }); }
    const z = (H - 8) / Math.max(...fr.map(x => x.b.height)), cw = Math.ceil(Math.max(...fr.map(x => x.b.width)) * z / 2) * 2 + 8, cell = [];
    for (const x of fr) { const w = Math.round(x.b.width * z), h = Math.min(H - 4, Math.round(x.b.height * z)); cell.push(await sharp({ create: { width: cw, height: H, channels: 4, background: NO } }).composite([{ input: await sharp(x.png).resize(w, h, { fit: 'fill' }).toBuffer(), left: Math.round((cw - w) / 2), top: H - 2 - h }]).raw().toBuffer()); }
    const raw = { width: cw, height: H, channels: 4 }, pic = await Promise.all(cell.map(c => sharp(c, { raw }).png().toBuffer()));
    await sharp(pic[0]).webp({ quality: 86 }).toFile(path.join(OUT, k + '.webp'));
    await sharp({ create: { width: cw * pic.length, height: H, channels: 4, background: NO } }).composite(pic.map((input, i) => ({ input, left: i * cw, top: 0 }))).webp({ quality: 86 }).toFile(path.join(OUT, k + '-s.webp'));
    await sharp(Buffer.concat(pre.map(i => cell[i])), { raw: { width: cw, height: H * pre.length, channels: 4, pageHeight: H } }).webp({ quality: 80, loop: 0, delay: pre.map(() => k === 'sk_kitty' ? 380 : 150) }).toFile(path.join(OUT, k + '-a.webp'));
    wide[k] = [cw, pic.length];
  }
  const lf = path.join(R, 'games/list.js'); let s = fs.readFileSync(lf, 'utf8'); for (const k in wide) s = s.replace(new RegExp('(' + k + ': \\{[^\\n]*?n: )\\d+'), '$1' + wide[k][1]); fs.writeFileSync(lf, s);
  console.log('✅ 已建立 ' + Object.keys(K).length + ' 個角色', JSON.stringify(wide));
})();
