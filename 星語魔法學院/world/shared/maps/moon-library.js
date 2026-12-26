/* 月光圖書城：第二張地圖（5 級以上）。格式和 star-forest.js 相同，改完執行 node tests/world.check.cjs */
(function (root, map) { if (typeof module === 'object' && module.exports) module.exports = map; else { var A = root.AW = root.AW || {}; (A.maps = A.maps || {})[map.id] = map; } })(this, {
  id: 'moon-library', name: '月光圖書城', w: 4200, h: 1500, spawn: [230, 1260], lv: 5, tile: 'tile2', rock: 'rock2', mood: 'library',
  bg: [{ img: 'bg-library', rate: .12 }],
  solids: [[0, 1260, 4200, 240], [1200, 1180, 360, 80], [2900, 1160, 420, 100]],
  plats: [
    { x1: 520, x2: 920, y: 1150 }, { x1: 820, x2: 1240, y: 1040 }, { x1: 420, x2: 780, y: 930 }, { x1: 1300, x2: 1900, y: 960 }, { x1: 900, x2: 1500, y: 700 }, { x1: 1560, x2: 1960, y: 620 },
    { x1: 1640, x2: 2100, y: 1110 }, { x1: 1980, x2: 2500, y: 850 }, { x1: 2200, x2: 2720, y: 1150 }, { x1: 2560, x2: 3060, y: 740 }, { x1: 2680, x2: 3120, y: 1040 }, { x1: 3160, x2: 3700, y: 930 }, { x1: 3420, x2: 3900, y: 1150 }, { x1: 3760, x2: 4100, y: 820 }
  ],
  ladders: [
    { x: 700, y1: 930, y2: 1150, type: 'ladder' }, { x: 1000, y1: 700, y2: 1040, type: 'ladder' }, { x: 1800, y1: 620, y2: 960, type: 'rope' }, { x: 2860, y1: 740, y2: 1040, type: 'ladder' }, { x: 3600, y1: 930, y2: 1150, type: 'rope' }
  ],
  portals: [{ id: 'lib-in', x: 110, y: 1260, map: 'star-forest', to: 'gate-lib' }, { id: 'lib-a', x: 4100, y: 1260, to: 'lib-b' }, { id: 'lib-b', x: 1420, y: 700, to: 'lib-a' }],
  npcs: [{ id: 'lumi', x: 340, y: 1260, shop: ['pot-hp', 'pot-mp', 'pot-hp2', 'pot-mp2', 'book-3', 'shield-2', 'crown-2'] }, { id: 'owl', x: 470, y: 1260 }],
  spawns: [
    { mob: 'flybook', x1: 860, x2: 1220, y: 980 }, { mob: 'flybook', x1: 1340, x2: 1860, y: 900 }, { mob: 'flybook', x1: 960, x2: 1460, y: 650 }, { mob: 'flybook', x1: 2020, x2: 2460, y: 790 }, { mob: 'flybook', x1: 2600, x2: 3020, y: 680 },
    { mob: 'mimic', x1: 700, x2: 1160, y: 1260 }, { mob: 'mimic', x1: 1600, x2: 2200, y: 1260 }, { mob: 'mimic', x1: 1680, x2: 2060, y: 1110 }, { mob: 'mimic', x1: 2240, x2: 2680, y: 1150 },
    { mob: 'gargoyle', x1: 2300, x2: 2860, y: 1260 }, { mob: 'gargoyle', x1: 3200, x2: 3660, y: 930 }, { mob: 'gargoyle', x1: 3800, x2: 4060, y: 820 },
    { mob: 'knight', x1: 3360, x2: 3980, y: 1260 }
  ],
  decor: [{ img: 'crystal', x: 1380, y: 1180, h: 150 }, { img: 'chest', x: 620, y: 1260, h: 80 }, { img: 'chest', x: 1860, y: 620, h: 80 }, { img: 'crystal', x: 3110, y: 1160, h: 160 }, { img: 'chest', x: 4000, y: 820, h: 80 }, { img: 'crystal', x: 2300, y: 850, h: 130 }]
});
