/* 星光森林：測試地圖。格式說明見 文件/星語大陸開發說明.md。改完執行 node tests/world.check.cjs，會檢查平台跳不跳得到、出生點有沒有懸空 */
(function (root, map) { if (typeof module === 'object' && module.exports) module.exports = map; else { var A = root.AW = root.AW || {}; (A.maps = A.maps || {})[map.id] = map; } })(this, {
  id: 'star-forest', name: '星光森林', w: 4800, h: 1580, spawn: [260, 1340], lv: 1, tile: 'tile', rock: 'rock', mood: 'forest',
  // 視差背景：由遠到近，rate 越小動得越慢
  bg: [{ img: 'bg-far', rate: .12 }],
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
  decor: [{ img: 'tree', x: 330, y: 1340, h: 230 }, { img: 'crystal', x: 1770, y: 1260, h: 150 }, { img: 'tree', x: 2560, y: 1340, h: 250 }, { img: 'crystal', x: 3540, y: 1230, h: 160 }, { img: 'tree', x: 4100, y: 820, h: 210 }]
});
