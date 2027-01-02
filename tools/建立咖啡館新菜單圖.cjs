/* 2027-01-02 的新圖：蛋糕 6 張（6×2，上排整顆、下排切片）→ cafe/img/gd-kw_、gd-ks_；餅乾、麵包、飲料、各國料理（4×4）→ cafe/img/di-。都是 128×128 透明底。
 * 每一列的高度不平均，所以照內容分：先找出每一塊，再依重心分欄、分列。執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/建立咖啡館新菜單圖.cjs */
const sharp = require('sharp'), path = require('path'), R = path.join(__dirname, '..');
const cake = (f, s) => [f, 6, 2, s.split(' ').map(k => 'gd-kw_' + k).concat(s.split(' ').map(k => 'gd-ks_' + k))], dish = (f, p, s) => [f, 4, 4, s.split(' ').map(k => 'di-' + p + '_' + k)];
const L = [
  ['商品-生活雜貨', 4, 3, 'rag brush broom bucket basket box hanger umbrella pan pillow clock can'.split(' ').map(k => 'gd-q_' + k)],
  cake('蛋糕-01新口味', 'orange velvet tiramisu caramel rose sea'), cake('蛋糕-04魔法學院', 'blackcat rabbit rainbow forest2 royal sunset'), cake('蛋糕-05水果', 'mango peach grape kiwi cherry pine'), cake('蛋糕-06茶香堅果派', 'earl sesame bean pumpkin apple peanut'), cake('蛋糕-07動物', 'shiba panda frog chick penguin owl'), cake('蛋糕-08四季節日', 'sakura melon maple snow lantern wreath'),
  dish('餅乾-01經典-無盤子', 'ck', 'choc double swirl oat matcha velvet lemon straw sand peanut tile check window caramel finger palm'),
  dish('餅乾-02造型', 'ck', 'ginger cat bear bunny paw moon cloud rainbow witch book potion key crown sakura snow pumpkin'),
  dish('麵包-01台式日式', 'br', 'pine onion floss bean crumb dog corn cust curry salt taro matcha shell mexico cream straw'),
  dish('麵包-02歐式造型', 'br', 'rustic walnut foca bagel bluebag pretzel scone brioche braid rye stick danish cat bear hedge moon'),
  dish('飲料-01茶咖啡熱飲', 'dr', 'earl matcha brown thai ginger jasmine osman marsh white pump black cappu redbean taro apple cham'),
  dish('料理-義式一', 'it', 'bolo carbo pesto marina aglio squid bow penne mac lasa ravi gnoc saff pumpris pearis tomris'),
  dish('料理-義式二', 'it', 'marg pepp four hawaii vegp calz caprese brus melon mozz mines ball parm lemfish grillveg aranc'),
  dish('料理-美式一', 'us', 'burger twin bacon chick dog chili club philly lob chzfry fry ring pop nacho taco burrito'),
  dish('料理-美式二', 'us', 'pancake waffle french morning bene cereal rib bucket wing turkey toma skillet chow chiliB caesar corn'),
  dish('料理-法式一', 'fr', 'onion bouil mush vichy quiche croque madame omel galette nicoise goat terrine snail mussel baguet plate'),
  dish('料理-法式二', 'fr', 'beef fricas duck orange rata sole frites lamb welli dauph scallop thermi brulee suzette souffle croquem'),
  dish('料理-日式一', 'jp', 'nigiri salmon tamago maki ikura inari kaisen oyako katsudon gyudon unagi tendon katsucurry tonkatsu tempura karaage'),
  dish('料理-日式二', 'jp', 'tonkotsu miso shoyu ebiudon kitsune soba yakisoba sukiyaki oden misosoup tako okono yakitori chawan dango taiyaki')
];
(async () => {
  let n = 0; for (const [f, cols, rows, names] of L) { if (process.argv[2] && !f.includes(process.argv[2])) continue;
    const src = path.join(R, '_原始素材/咖啡館家具料理', f + '.webp'), { data: d, info: { width: W, height: H } } = await sharp(src).resize(1800).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), id = new Int32Array(W * H), B = [];
    for (let s = 0; s < W * H; s++) { if (id[s] || d[s * 4 + 3] <= 60) continue; const b = { n: 0, x0: W, y0: H, x1: 0, y1: 0, id: B.length + 1 }, q = [s]; B.push(b); id[s] = b.id; while (q.length) { const p = q.pop(), x = p % W, y = (p - x) / W; b.n++; b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const r = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && !id[r] && d[r * 4 + 3] > 60) { id[r] = b.id; q.push(r); } } } }
    const big = B.slice().sort((a, b) => b.n - a.n).filter(b => b.n > B.reduce((m, q) => Math.max(m, q.n), 0) * .12); let M = big; // 先合併上下左右重疊的大塊（例如疊在一起但沒有相連的兩片餅乾）
    for (let go = 1; go;) { go = 0; for (let i = 0; i < M.length && !go; i++) for (let j = i + 1; j < M.length && !go; j++) { const a = M[i], b = M[j], ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0), cx = Math.abs(a.x0 + a.x1 - b.x0 - b.x1) / 2, cy = Math.abs(a.y0 + a.y1 - b.y0 - b.y1) / 2; if (ox > -8 && oy > -8 || cx < W / cols * .55 && cy < (H / rows) * .45) { M.splice(j, 1); M[i] = { ids: (a.ids || [a.id]).concat(b.ids || [b.id]), x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), n: a.n + b.n }; go = 1; } } }
    if (M.length !== cols * rows) throw Error(f + ' 找到 ' + M.length + ' 個，應該是 ' + cols * rows); M.sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1); const S = []; for (let r = 0; r < rows; r++) S.push(...M.slice(r * cols, (r + 1) * cols).sort((a, b) => a.x0 + a.x1 - b.x0 - b.x1));
    for (const b of B) { if (S.some(m => (m.ids || [m.id]).includes(b.id)) || b.n < 30) continue; const c = S.map(m => [Math.max(m.x0 - b.x1, b.x0 - m.x1, 0) + Math.max(m.y0 - b.y1, b.y0 - m.y1, 0), m]).sort((p, q) => p[0] - q[0])[0]; if (c[0] < 24) { const m = c[1]; m.ids = (m.ids || [m.id]).concat(b.id); m.x0 = Math.min(m.x0, b.x0); m.y0 = Math.min(m.y0, b.y0); m.x1 = Math.max(m.x1, b.x1); m.y1 = Math.max(m.y1, b.y1); } } // 旁邊的小碎塊（例如醬料碟）
    for (const [i, k] of names.entries()) { if (k === '-') continue; const m = S[i], keep = new Set(m.ids || [m.id]), x0 = Math.max(0, m.x0 - 1), y0 = Math.max(0, m.y0 - 1), w = Math.min(W - 1, m.x1 + 1) - x0 + 1, h = Math.min(H - 1, m.y1 + 1) - y0 + 1, o = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * W + x + x0; if (keep.has(id[p]) || !id[p] && d[p * 4 + 3]) d.copy(o, (y * w + x) * 4, p * 4, p * 4 + 4); }
      await sharp(o, { raw: { width: w, height: h, channels: 4 } }).resize(124, 124, { fit: 'contain', position: cols === 6 ? 'bottom' : 'centre', background: '#0000' }).extend({ top: 2, bottom: 2, left: 2, right: 2, background: '#0000' }).webp({ quality: 84, alphaQuality: 90 }).toFile(path.join(R, 'cafe/img', k + '.webp')); n++; }
  } console.log('完成：' + n + ' 張');
})().catch(e => { console.error(e); process.exit(1); });
