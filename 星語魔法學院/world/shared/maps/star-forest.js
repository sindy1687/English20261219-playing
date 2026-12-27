/* 星光森林：測試地圖。格式說明見 文件/星語大陸開發說明.md。改完執行 node tests/world.check.cjs，會檢查平台跳不跳得到、出生點有沒有懸空 */
(function (root, map) { if (typeof module === 'object' && module.exports) module.exports = map; else { var A = root.AW = root.AW || {}; (A.maps = A.maps || {})[map.id] = map; } })(this, {
  id: 'star-forest', name: '星光森林', w: 4800, h: 1580, spawn: [260, 1340], lv: 1, tile: 'gr-top', rock: 'gr-rock', look: 'grass', mood: 'forest', // look: 'grass' 用草皮石塊平台和藤蔓，不寫就用單張圖重複
  // 視差背景：由遠到近，rate 越小動得越慢
  bg: [{ img: 'bg-day', rate: .12 }],
  // 實心方塊 [左, 上, 寬, 高]：四面都擋住
  solids: [[0, 1340, 4800, 240], [1560, 1260, 420, 80], [3360, 1230, 360, 110]],
  // 單向平台：可以從下面跳上去，按 ↓＋跳 穿下去
  plats: [
    { x1: 520, x2: 960, y: 1230 }, { x1: 860, x2: 1320, y: 1120 }, { x1: 420, x2: 760, y: 1010 }, { x1: 900, x2: 1500, y: 880 },
    { x1: 1680, x2: 2280, y: 1060 }, { x1: 2140, x2: 2620, y: 1220 }, { x1: 1760, x2: 2200, y: 800 }, { x1: 2380, x2: 3100, y: 900 },
    { x1: 2860, x2: 3260, y: 1160 }, { x1: 3300, x2: 3900, y: 1000 }, { x1: 3240, x2: 3700, y: 680 }, { x1: 4000, x2: 4600, y: 1180 }, { x1: 3960, x2: 4640, y: 820 }
  ],
  // 梯子 ladder／繩索 rope：y1 上端（要貼齊平台）、y2 下端
  ladders: [
    { x: 1260, y1: 880, y2: 1120, type: 'ladder' }, { x: 1840, y1: 800, y2: 1060, type: 'rope' }, { x: 2480, y1: 900, y2: 1220, type: 'ladder' },
    { x: 3420, y1: 680, y2: 1000, type: 'rope' }, { x: 3840, y1: 1000, y2: 1340, type: 'ladder' }, { x: 4300, y1: 820, y2: 1180, type: 'rope' }
  ],
  // 傳送門：站在上面按 ↑，到 to 那一座；有 map 的會換到另一張地圖
  portals: [{ id: 'gate-a', x: 120, y: 1340, to: 'gate-b' }, { id: 'gate-b', x: 4560, y: 820, to: 'gate-a' }, { id: 'gate-c', x: 1420, y: 880, to: 'gate-d' }, { id: 'gate-d', x: 2960, y: 900, to: 'gate-c' }, { id: 'gate-lib', x: 4730, y: 1340, map: 'moon-library', to: 'lib-in' }],
  // 人物：站在旁邊按 ↑ 說話；shop 是在這裡賣的東西
  npcs: [{ id: 'lumi', x: 390, y: 1340, shop: ['pot-hp', 'pot-mp', 'book-1', 'shield-1', 'crown-1', 'book-2'] }, { id: 'owl', x: 510, y: 1340 }],
  // 怪物出生點：每一筆是一隻，各自計算重生；只在 x1～x2 之間活動
  spawns: [
    { mob: 'slime', x1: 640, x2: 1080, y: 1340 }, { mob: 'slime', x1: 900, x2: 1500, y: 1340 }, { mob: 'slime', x1: 560, x2: 920, y: 1230 }, { mob: 'slime', x1: 900, x2: 1280, y: 1120 }, { mob: 'slime', x1: 2020, x2: 2700, y: 1340 },
    { mob: 'bee', x1: 940, x2: 1400, y: 830 }, { mob: 'bee', x1: 1720, x2: 2240, y: 1000 }, { mob: 'bee', x1: 2180, x2: 2600, y: 1160 }, { mob: 'bee', x1: 2420, x2: 3060, y: 840 }, { mob: 'bee', x1: 3320, x2: 3860, y: 940 },
    { mob: 'treant', x1: 2740, x2: 3320, y: 1340 }, { mob: 'treant', x1: 3900, x2: 4460, y: 1340 }, { mob: 'treant', x1: 4050, x2: 4550, y: 1180 }
  ],
  decor: [
    { img: 'd-stall', x: 300, y: 1340, h: 200 }, { img: 'd-flower', x: 700, y: 1340, h: 85 }, { img: 'd-mush', x: 1130, y: 1340, h: 150 }, { img: 'd-mush', x: 1215, y: 1340, h: 85 }, { img: 'd-berry', x: 1400, y: 1340, h: 115 }, { img: 'd-rock', x: 1500, y: 1340, h: 80 },
    { img: 'd-berry', x: 580, y: 1230, h: 95 }, { img: 'd-mush', x: 890, y: 1230, h: 90 }, { img: 'd-flower', x: 1000, y: 1120, h: 90 }, { img: 'd-lamp', x: 500, y: 1010, h: 165 }, { img: 'd-mush', x: 690, y: 1010, h: 120 }, { img: 'd-berry', x: 1100, y: 880, h: 110 }, { img: 'd-board', x: 1220, y: 880, h: 125 },
    { img: 'crystal', x: 1770, y: 1278, h: 140 }, { img: 'd-flower', x: 1900, y: 1260, h: 85 }, { img: 'd-mush', x: 2140, y: 1340, h: 170 }, { img: 'd-berry', x: 2260, y: 1340, h: 110 }, { img: 'd-rock', x: 2540, y: 1340, h: 95 }, { img: 'd-flower', x: 2660, y: 1340, h: 90 },
    { img: 'd-berry', x: 1980, y: 1060, h: 110 }, { img: 'd-mush', x: 2200, y: 1060, h: 95 }, { img: 'd-lamp', x: 2130, y: 800, h: 165 }, { img: 'd-flower', x: 2360, y: 1220, h: 85 }, { img: 'd-mush', x: 2640, y: 900, h: 150 }, { img: 'd-flower', x: 2760, y: 900, h: 90 },
    { img: 'd-lamp', x: 2900, y: 1340, h: 175 }, { img: 'd-berry', x: 3120, y: 1340, h: 115 }, { img: 'd-mush', x: 3060, y: 1160, h: 110 }, { img: 'crystal', x: 3540, y: 1248, h: 150 }, { img: 'd-flower', x: 3640, y: 1230, h: 85 }, { img: 'd-berry', x: 3560, y: 1000, h: 110 }, { img: 'd-mush', x: 3560, y: 680, h: 130 },
    { img: 'd-mush', x: 4020, y: 1340, h: 165 }, { img: 'd-rock', x: 4170, y: 1340, h: 85 }, { img: 'd-berry', x: 4380, y: 1340, h: 115 }, { img: 'd-sign', x: 4600, y: 1340, h: 160 }, { img: 'd-flower', x: 4160, y: 1180, h: 90 }, { img: 'd-berry', x: 4480, y: 1180, h: 100 }, { img: 'd-arch', x: 4300, y: 820, h: 170 }, { img: 'd-flower', x: 4080, y: 820, h: 85 }
  ]
});
