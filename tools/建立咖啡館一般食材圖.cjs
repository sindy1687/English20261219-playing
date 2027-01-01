/* 規則 14 的 20 種食材、17 道料理：全部用現成的圖，不用另外畫。
 * 食材和麵包蛋糕＝進貨商品的圖（cafe/img/gd-*.webp）直接複製；湯和飯＝assets/coffee/dish-*.webp，先清掉碗底的米色底漬和碗外的白煙。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/建立咖啡館一般食材圖.cjs */
const sharp = require('sharp'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), I = f => path.join(R, 'cafe/img', f + '.webp');
const ING = { salt: 'r_salt', brown: 'r_brown', garlic: 'v_garlic', cinna: 'r_cinna', maple: 'r_maple', matcha: 'r_matcha', vanil: 'r_vanil', cream: 'o_cream', choc: 's_bar', cheese: 'o_cheese', straw: 'f_straw', blue: 'f_blue', almond: 'r_almond', hazel: 'r_hazel', potato: 'v_potato', onion: 'v_onion', corn: 'v_corn', basil: 'e_basil', broc: 'v_broc', violet: 'e_violet' };
const DISH = { butterbun: 'b_bun', berrydonut: 'b_donut', garlicbread: 'b_baguette', chocdonut: 'b_choco', cinnaroll: 'b_roll', choccake: 'c_choco', bluemuffin: 'b_muffin', chocpain: 'b_pain', matchacake: 'c_matcha', maplestar: 'b_star', cheesecake: 'c_blue', hazeleclair: 'c_eclair', crepecake: 'c_crepe', violetmousse: 'c_mousse' };
const BOWL = { cornsoup: ['milletporridge', 119, 325, .34], brocsoup: ['soup', 151, 350], basilrice: ['riceball_plain', 0, 340] }; // [原圖, 這條線以上清白煙, 這條線以下清底漬]（以 500 為高），第 4 個是底漬的飽和度上限
(async () => {
  for (const k in ING) fs.copyFileSync(I('gd-' + ING[k]), I('in-' + k)); for (const k in DISH) fs.copyFileSync(I('gd-' + DISH[k]), I('di-' + k));
  for (const k in BOWL) {
    const [f, top, low, sat = .46] = BOWL[k], { data: d, info: { width: W, height: H } } = await sharp(path.join(R, 'assets/coffee/dish-' + f + '.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), seen = new Uint8Array(W * H), q = [];
    const pale = (i, lo) => { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], M = Math.max(r, g, b), m = Math.min(r, g, b); return M > (lo ? 85 : 120) && (M - m) / M < (lo ? sat : .3); }, zone = y => y < top * H / 500 || y > low * H / 500;
    const add = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; if (seen[i] || !(d[i * 4 + 3] < 40 || zone(y) && pale(i, y > H / 2))) return; seen[i] = 1; q.push(i); };
    for (let x = 0; x < W; x++) { add(x, 0); add(x, H - 1); } for (let y = 0; y < H; y++) { add(0, y); add(W - 1, y); } while (q.length) { const i = q.pop(), x = i % W, y = i / W | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(x + a, y + b); } for (let i = 0; i < W * H; i++) if (seen[i]) d[i * 4 + 3] = 0;
    /* 只留最大的一塊（碗），其他碎點清掉 */
    const id = new Int32Array(W * H); let n = 0, best = 0, size = 0; for (let s = 0; s < W * H; s++) if (d[s * 4 + 3] && !id[s]) { let c = 0; id[s] = ++n; q.push(s); while (q.length) { const i = q.pop(), x = i % W, y = i / W | 0; c++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, j = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && d[j * 4 + 3] && !id[j]) { id[j] = n; q.push(j); } } } if (c > size) { size = c; best = n; } }
    for (let i = 0; i < W * H; i++) if (id[i] !== best) d[i * 4 + 3] = 0;
    const t = await sharp(d, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(); await sharp(await sharp(t).trim({ threshold: 1 }).toBuffer()).resize(120, 120, { fit: 'contain', background: '#0000' }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: '#0000' }).webp({ quality: 88, alphaQuality: 95 }).toFile(I('di-' + k));
  } console.log('完成：食材 ' + Object.keys(ING).length + ' 種、料理 ' + (Object.keys(DISH).length + Object.keys(BOWL).length) + ' 道');
})().catch(e => { console.error(e); process.exit(1); });
