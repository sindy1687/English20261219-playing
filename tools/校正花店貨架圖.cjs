/* 「貨架-花店魔法.webp」正面開口朝左下、斜度約橫 4 直 1，和其他貨架不同。這裡把正面左右翻面，再把長面和短面各自校正成橫 2 直 1，
 * 存成「貨架-花店魔法-校正.webp」（版面和其他貨架圖相同：上排正面、下排背面），之後交給 tools/套用咖啡館貨架圖.cjs 切。原圖不動。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/校正花店貨架圖.cjs */
const sharp = require('sharp'), path = require('path'), DIR = path.join(__dirname, '..', '_原始素材', '咖啡館家具料理'), W = 1344, H = 756, HK = .86, SHORT = 60, LONG = 178;
/* box＝原圖的一格；c＝轉角底部；l、r＝左右兩端底部；t＝頂板 [左前, 轉角前, 右前]；fill＝頂板取色的點；cut＝原本頂板的後緣（補平後變成中間的線，要去掉）；to＝輸出時轉角底部的位置 */
const J = [0, 1].flatMap(i => { const X = i * 642; return [
  { box: [X, 0, X + 672, 380], flip: 1, c: [X + 475, 368], l: [X + 180, 303, LONG], r: [X + 523, 345, SHORT], t: [[X + 177, 68], [X + 478, 137], [X + 525, 103]], fill: [X + 485, 112], cut: [[X + 177, 68, X + 228, 42], [X + 228, 42, X + 525, 103]], to: [i * 330 + 110, 356] },
  { box: [X, 384, X + 672, 756], c: [X + 245, 738], l: [X + 188, 716, SHORT], r: [X + 523, 662, LONG], t: [[X + 182, 477], [X + 243, 510], [X + 525, 437]], fill: [X + 262, 492], cut: [[X + 182, 477, X + 206, 467]], to: [i * 330 + 110, 734] }] });
(async () => {
  const { data: d } = await sharp(path.join(DIR, '貨架-花店魔法.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), out = Buffer.alloc(W * H * 4), N = 3;
  for (const j of J) {
    const [x0, y0, x1, y1] = j.box, w = x1 - x0, h = y1 - y0, m = new Int32Array(w * h), A = (x, y) => d[((y + y0) * W + x + x0) * 4 + 3]; let n = 0, best = 0, bi = 0; // 只留最大的一塊，碎點都去掉
    for (let i = 0; i < w * h; i++) { if (m[i] || A(i % w, i / w | 0) < 40) continue; const s = [i]; let z = 0; m[i] = ++n; while (s.length) { const p = s.pop(), a = p % w; z++; for (const q of [a ? p - 1 : -1, a < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && !m[q] && A(q % w, q / w | 0) >= 40) { m[q] = n; s.push(q); } } if (z > best) { best = z; bi = n; } }
    const px = (x, y) => { x = Math.round(x) - x0; y = Math.round(y) - y0; return x < 0 || y < 0 || x >= w || y >= h || m[y * w + x] !== bi ? null : ((y + y0) * W + x + x0) * 4; };
    const [cx, cy] = j.c, side = e => ({ a: e[2] / Math.abs(e[0] - cx), s: (e[1] - cy) / (e[0] - cx) }), L = side(j.l), R = side(j.r), sg = j.flip ? -1 : 1;
    const fwd = (x, y) => { const q = x < cx ? L : R, u = q.a * (x - cx); return [u, HK * (y - cy - q.s * (x - cx)) + (x < cx ? .5 : -.5) * u]; }, T = j.t.map(p => fwd(p[0], p[1])), B = [T[0][0] + T[2][0] - T[1][0], T[0][1] + T[2][1] - T[1][1]], top = [T[0], T[1], T[2], B];
    const inn = (u, v) => { let c = false; for (let i = 0, k = 3; i < 4; k = i++) { const [a, b] = top[i], [e, f] = top[k]; if (b > v !== f > v && u < (e - a) * (v - b) / (f - b) + a) c = !c; } return c; }, F = px(j.fill[0], j.fill[1]), lum = p => d[p] + d[p + 1] + d[p + 2], near = (x, y, e) => { const [a, b, c, f] = e, k = Math.hypot(c - a, f - b), t = ((x - a) * (c - a) + (y - b) * (f - b)) / k; return t > -2 && t < k + 2 && Math.abs((x - a) * (f - b) - (y - b) * (c - a)) / k < 5; }, rim = (u, v) => [[T[0], B], [B, T[2]]].some(([a, b]) => near2(u, v, a, b) < 1.5), near2 = (u, v, a, b) => Math.abs((u - a[0]) * (b[1] - a[1]) - (v - a[1]) * (b[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]), INK = [70, 42, 34];
    for (let Y = 0; Y < 378; Y++) for (let X = -80; X < 220; X++) {
      const Yo = (y0 ? 378 : 0) + Y, Xo = j.to[0] + X; if (Xo < 0) continue; let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < N * N; k++) { const u = (X + (k % N + .5) / N) * sg, v = Yo + ((k / N | 0) + .5) / N - j.to[1], q = u < 0 ? L : R, x = cx + u / q.a, y = cy + q.s * (x - cx) + (v - (u < 0 ? .5 : -.5) * u) / HK; let p = px(x, y); if (inn(u, v)) { if (p === null) { if (rim(u, v)) { r += INK[0] * 255; g += INK[1] * 255; b += INK[2] * 255; a += 255; continue; } p = F; } else if (lum(p) < lum(F) * .8 && j.cut.some(e => near(x, y, e)) && [3, 5, 7, 9].some(q => px(x, y - q) === null)) p = F; } if (p !== null) { const t = d[p + 3]; r += d[p] * t; g += d[p + 1] * t; b += d[p + 2] * t; a += t; } }
      if (a) { const o = (Yo * W + Xo) * 4; out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = a / (N * N); }
    }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toFile(path.join(DIR, '貨架-花店魔法-校正.webp')); console.log('完成');
})().catch(e => { console.error(e); process.exit(1); });
