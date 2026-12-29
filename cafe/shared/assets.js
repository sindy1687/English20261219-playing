/* 資源設定表：全站唯一寫圖片路徑的地方，路徑相對於 cafe/。換正式美術時只改這裡或直接覆蓋同名檔案。
 * who：sheet [欄, 列]＝分格圖，列的順序是正面、背面、左、右；anim＝有骨架的動作圖（tools/建立角色動作圖.cjs 烘出來的）；都沒有＝單張立繪，只會晃。h 是畫面上的身高（px）。
 * anim 的格式：每格 w×h，腳底在 foot，人物高 body，一列 cols 格；acts＝動作: [第幾格開始, 幾格, 每秒幾格]，size＝個別角色的大小倍率；walk 和 carry 的速度跟著移動距離走。
 * front：貨架疊在商品上面的前景和玻璃；goods：每種商品獨立的圖。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {}, I = 'img/', D = ['se', 'sw', 'nw', 'ne'], map = function (p, L) { var o = {}; L.forEach(function (k) { o[k] = I + p + k + '.webp'; }); return o; }, P = '../games/shared/img/char-';
  C.assets = {
    fu: function (k, d) { return C.fu[k] ? I + 'fu-' + k + '-' + D[d] + '.webp' : ''; }, live: function (k) { return I + 'fa-' + k + '.webp'; }, front: function (k, d) { return I + 'fs-' + k + '-' + D[d] + '.webp'; }, goods: function (k) { return I + (C.dish[k] ? 'di-' : 'gd-') + k + '.webp'; }, skin: function (k) { return I + k + '.webp'; },
    dish: map('di-', Object.keys(C.dish)), ing: map('in-', Object.keys(C.ing)), // 檔名就是代號：di-<料理>.webp、in-<食材>.webp
    who: {
      student: { img: I + 'ch-sprout.webp', sheet: [4, 4], anim: 'student', h: 76 }, resident: { img: I + 'ch-hedgehog.webp', sheet: [4, 4], anim: 'resident', h: 72 }, adventurer: { img: I + 'ch-deer.webp', sheet: [4, 4], anim: 'adventurer', h: 78 }, professor: { img: I + 'ch-owl.webp', sheet: [4, 4], anim: 'professor', h: 70 },
      merchant: { img: I + 'ch-fox.webp', sheet: [4, 4], anim: 'merchant', h: 74 }, noble: { img: I + 'ch-bunny.webp', sheet: [4, 4], anim: 'noble', h: 80 }, royal: { img: P + 'knight.webp', anim: 'royal', h: 84 }, spirit: { img: P + 'elf.webp', anim: 'spirit', h: 84 }, guardian: { img: P + 'dragon.webp', anim: 'guardian', h: 84 }
    },
    me: function (id) { return P + id + '.webp'; }, meH: 84,
    anim: { img: function (id) { return I + 'an-' + (this.look[id] || id) + '.webp'; }, look: { stocker: 'waiter' }, w: 272, h: 256, body: 212, foot: 246, cols: 8, stride: 52, size: { cat: .95 }, acts: { walk: [0, 8], carry: [8, 8], idle: [16, 12, 5], work: [28, 6, 9], clean: [34, 6, 10], give: [40, 6, 8], happy: [46, 6, 9], walkB: [52, 8], carryB: [60, 8], idleB: [68, 12, 5] },
      staff: ['chef', 'barista', 'waiter', 'cashier', 'cleaner', 'manager', 'stocker'], sacts: { walk: [0, 8], carry: [8, 8], idle: [16, 12, 5], work: [28, 6, 7], clean: [34, 6, 8], give: [40, 6, 8], happy: [46, 6, 9], walkB: [52, 8], carryB: [60, 8], idleB: [68, 12, 5], tired: [80, 8, 5] }, staffH: { chef: 80, barista: 76, waiter: 88, cashier: 80, cleaner: 80, manager: 90, stocker: 86 }, // 員工比主角多一種「擦汗休息」
      guests: ['student', 'resident', 'adventurer', 'professor', 'merchant', 'noble', 'royal', 'spirit', 'guardian'], seat: 200, gacts: { walk: [0, 8], walkB: [8, 8], idle: [16, 12, 5], idleB: [28, 12, 5], sit: [40, 12, 5], sitB: [52, 12, 5], eat: [64, 8, 5], order: [72, 6, 8], happy: [78, 6, 9], angry: [84, 6, 9] }, of: function (id) { return this.guests.indexOf(id) >= 0 ? this.gacts : this.staff.indexOf(id) >= 0 ? this.sacts : this.acts; }, // 客人用 gacts；seat＝坐姿圖的椅面在格子的第幾點
      two: { explorer: { carry: [34, -111], carryB: [49, -127] }, wizard: { carry: [37, -91], carryB: [49, -111] }, cat: { carry: [32, -75], carryB: [58, -103] }, owl: { carry: [40, -99], carryB: [62, -116] }, knight: { carry: [30, -95], carryB: [50, -111] }, elf: { carry: [30, -105], carryB: [56, -123] }, alchemist: { carry: [29, -98], carryB: [49, -115] }, bunny: { carry: [24, -67], carryB: [50, -86] }, dragon: { carry: [39, -79], carryB: [60, -101] }, singer: { carry: [26, -106], carryB: [52, -124] }, chef: { carry: [-2, -92], carryB: [60, -101], give: [-2, -92] }, barista: { carry: [1, -91], carryB: [49, -110], give: [1, -91] }, waiter: { carry: [31, -109], carryB: [48, -112], give: 0 }, stocker: { carry: [31, -109], carryB: [48, -112], give: 0 }, cashier: { carry: [15, -82], carryB: [55, -93], give: 0 }, cleaner: { carry: [18, -90], carryB: [49, -100], give: [18, -90] }, manager: { carry: [27, -102], carryB: [54, -119], give: [27, -102] } } }, // two：有背面圖的角色（*B 的動作）；數字是托盤中心離腳底多遠（人物高 body 時）；0＝圖裡已經畫了餐點，不另外畫
    ui: map('ui-', ['coin', 'order', 'staff', 'recipe', 'quest', 'report', 'build', 'shop', 'bag', 'dish', 'friend', 'street', 'rank', 'race', 'event', 'store']),
    misc: map('mi-', ['door', 'plate', 'spot', 'tray', 'bg', 'basket'])
  };
})(typeof window !== 'undefined' ? window : globalThis);
