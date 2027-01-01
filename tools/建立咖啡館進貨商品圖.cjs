/* 65 款進貨商品：把 _原始素材/咖啡館家具料理/商品-*.webp（每張 5×2）切成 cafe/img/gd-<代號>.webp（128×128，透明底）。- 代表遊戲裡已經有，不切。
 * 執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/建立咖啡館進貨商品圖.cjs */
const sharp = require('sharp'), path = require('path'), R = path.join(__dirname, '..');
const L = { '商品-精品禮盒': 's_beans x_tin s_tea x_lav x_card x_maca x_choc - x_cups x_hamper', '商品-零食包裝': 'x_cookie x_star s_chips s_gummy s_bar s_candy s_blue - s_cereal x_night', '商品-食材-烘焙': 'r_flour - - o_butter r_sugar o_cheese o_cream - r_salt r_brown', '商品-食材-飲品': '- - r_green - - r_maple r_hazel r_cinna r_vanil -',
  '商品-食材-水果一': 'f_straw f_blue f_red f_green - - f_peach f_grape f_banana f_mango', '商品-食材-水果二': 'f_cherry f_pine f_kiwi f_melon f_pear f_coco - r_almond r_peanut r_bean', '商品-食材-蔬菜': 'v_lettuce v_tomato v_carrot v_pumpkin - v_garlic v_onion v_potato v_corn v_broc', '商品-食材-香草花材': 'e_rose - e_pea e_violet e_cham e_mint e_basil e_rosem r_matcha r_extract' };
(async () => {
  let n = 0; for (const f in L) { const src = path.join(R, '_原始素材/咖啡館家具料理', f + '.webp'), { data: d, info: { width: W, height: H } } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [i, k] of L[f].split(' ').entries()) { if (k === '-') continue;
      const x0 = Math.round(i % 5 * W / 5), x1 = Math.round((i % 5 + 1) * W / 5), y0 = i < 5 ? 0 : H >> 1, y1 = i < 5 ? H >> 1 : H; let a = x1, b = x0, c = y1, e = y0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (d[(y * W + x) * 4 + 3] > 40) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); }
      if (a - x0 < 2 || x1 - b < 3 || c - y0 < 2 || y1 - e < 3) throw Error(k + ' 碰到格子邊緣，請檢查原圖');
      await sharp(src).extract({ left: a, top: c, width: b - a + 1, height: e - c + 1 }).resize(124, 124, { fit: 'contain', position: 'bottom', background: '#0000' }).extend({ top: 2, bottom: 2, left: 2, right: 2, background: '#0000' }).webp({ quality: 86, alphaQuality: 95 }).toFile(path.join(R, 'cafe/img/gd-' + k + '.webp')); n++;
    } } console.log('完成：' + n + ' 款商品');
})().catch(e => { console.error(e); process.exit(1); });
