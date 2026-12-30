/* 用首頁現有的頭像金框（assets/cg/frame-avatar-gold.png）換色，做出兌換商店的頭像框：assets/frames/<代號>.webp。原圖不會更動。
 * 執行：node tools/建立頭像框.cjs（需要 sharp）。之後有新畫的框圖：放進 assets/frames/，同樣去背、中間挖空，圓洞直徑約佔圖寬 65%、在正中央。 */
const path = require('path'), sharp = require('sharp'), R = path.join(__dirname, '..'), OUT = path.join(R, 'assets/frames');
const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const a = Math.max(r, g, b), i = Math.min(r, g, b), l = (a + i) / 2, d = a - i; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); return [(a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, s, l]; };
const rgb = (h, s, l) => { h = (h % 360 + 360) % 360; const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
const T = { // 每個框：紫色部分怎麼換（色相, 飽和倍率, 明暗位移, 對比）、金色部分怎麼換
  fr_sea: { p: h => [h - 72, 1.15, .02] }, fr_leaf: { p: h => [h - 128, .95, -.02] }, fr_rose: { p: h => [h + 72, 1.15, .06] },
  fr_fire: { p: h => [h + 102, 1.45, -.02], g: (h, s, l) => [h - 6, s * 1.1, l] }, fr_ice: { p: h => [h - 66, .75, .14], g: (h, s, l) => [212, s * .28, Math.min(1, l * 1.12 + .03)] },
  fr_night: { p: h => [h + 6, .75, -.26], g: (h, s, l) => [h + 2, s * 1.15, l] }, fr_rain: { p: (h, a) => [a, 1.25, .06] }
};
(async () => {
  const { data, info: { width: w, height: h } } = await sharp(path.join(R, 'assets/cg/frame-avatar-gold.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const id in T) {
    const t = T[id], o = Buffer.from(data);
    for (let i = 0; i < o.length; i += 4) { if (!o[i + 3]) continue; let [H, S, L] = hsl(o[i], o[i + 1], o[i + 2]); const pur = H > 215 && H < 335, n = i / 4, x = n % w - w / 2, y = (n - n % w) / w - h / 2; let c;
      if (pur) { const q = t.p(H, Math.atan2(y, x) * 180 / Math.PI + 270); c = [q[0], Math.min(1, S * q[1]), Math.max(0, Math.min(1, L + q[2] * (L > .92 ? .2 : 1)))]; } else if (t.g) c = t.g(H, S, L); else continue;
      const z = rgb(c[0], Math.min(1, c[1]), Math.max(0, Math.min(1, c[2]))); o[i] = z[0]; o[i + 1] = z[1]; o[i + 2] = z[2]; }
    await sharp(o, { raw: { width: w, height: h, channels: 4 } }).resize(400).webp({ quality: 86, alphaQuality: 92 }).toFile(path.join(OUT, id + '.webp'));
  }
  console.log('✅ 已建立 ' + Object.keys(T).length + ' 個頭像框');
})();
