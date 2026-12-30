/* 把網站現有的圖做成聊天貼圖（240×240、去背）。原圖不會更動。
 *   靜態：assets/stickers/<代號>.webp　動態：再多一個 assets/stickers/<代號>-a.webp（裝置開啟「減少動態效果」時顯示靜態那張）
 * 執行：node tools/建立聊天貼圖.cjs（需要 sharp）。新增貼圖：這裡加一行，再加進 GAS/星辰遊樂園.gs 的 PK_STICKS 和 js/stickers.js。英文句子由網頁顯示，不要畫在圖上。 */
const path = require('path'), fs = require('fs'), sharp = require('sharp'), R = path.join(__dirname, '..'), OUT = path.join(R, 'assets/stickers'), NO = { r: 0, g: 0, b: 0, alpha: 0 };
const L = 'assets/line_stickers/', C = 'assets/coffee/', F = 'assets/rpg/forest-monsters-2d/monsters/';
const T = { st_bunny: L + '07.png', st_deer: L + 'tab.png', st_lamp: L + '08.png', st_book: L + '04.png', st_hero: L + '01.png', st_witch: L + '06.png', st_house: L + '03.png', st_castle: L + '05.png', st_cat: 'assets/char-cat.png', st_owl: 'assets/npc-owl-professor-old.png', st_knight: 'assets/char-knight.png', st_dragon: 'assets/char-dragon.png' };
const A = { // 動態：[原圖, 靜態時用第幾格, 左右各清掉幾 px（原圖分格時沾到隔壁格的碎屑）]
  st_hop: [C + '6a1d96085b1b.webp', 9], st_fox: [C + 'a407481ecd70.webp', 15], st_lamb: [C + 'f316ed4f7105.webp', 0], st_kitty: [C + 'pet-cat-anim.gif', 3],
  st_chick: [C + 'anim/chicken.webp', 3], st_cow: [C + 'anim/cow.webp', 2], st_pig: [C + 'anim/pig.webp', 3], st_sheep: [C + 'anim/sheep.webp', 3], st_pup: [F + 'wild-dog.webp', 2], st_snow: [F + 'snow-fox.webp', 2],
  st_fire: [C + 'anim/chick_mythic_anim.webp', 1, 4], st_star: [C + 'anim/chick_golden_anim.webp', 1, 4], st_rain: [C + 'anim/pig_mythic_anim.webp', 1, 10], st_dream: [C + 'anim/sheep_mythic_anim.webp', 2, 4]
};
const fit = b => b.resize(232, 232, { fit: 'contain', background: NO }).extend({ top: 4, bottom: 4, left: 4, right: 4, background: NO });
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const id in T) { const b = await sharp(path.join(R, T[id])).ensureAlpha().trim({ background: NO, threshold: 8 }).toBuffer(); await fit(sharp(b)).webp({ quality: 86, alphaQuality: 92 }).toFile(path.join(OUT, id + '.webp')); }
  for (const id in A) {
    const [src, still, cut = 0] = A[id], f = path.join(R, src), m = await sharp(f, { animated: true }).metadata(), W = m.width, H = m.pageHeight, fr = []; let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let k = 0; k < m.pages; k++) { const d = await sharp(f, { page: k }).ensureAlpha().raw().toBuffer(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (x < cut || x >= W - cut) d[i + 3] = 0; if (d[i + 3] > 12) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } fr.push(d); }
    const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }, out = []; // 所有格共用同一個範圍，動作才不會晃
    for (const d of fr) out.push(await fit(sharp(await sharp(d, { raw: { width: W, height: H, channels: 4 } }).extract(box).png().toBuffer())).raw().toBuffer());
    await sharp(out[still], { raw: { width: 240, height: 240, channels: 4 } }).webp({ quality: 86, alphaQuality: 92 }).toFile(path.join(OUT, id + '.webp'));
    await sharp(Buffer.concat(out), { raw: { width: 240, height: 240 * out.length, channels: 4, pageHeight: 240 } }).webp({ quality: 80, alphaQuality: 90, loop: 0, delay: m.delay }).toFile(path.join(OUT, id + '-a.webp'));
  }
  console.log('✅ 已建立 ' + Object.keys(T).length + ' 張靜態、' + Object.keys(A).length + ' 張動態貼圖');
})();
