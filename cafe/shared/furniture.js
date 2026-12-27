/* 家具。size [長, 寬]＝朝向 0 時占的格數，轉 90 度會對調；dirs 可以轉幾個方向；role 功能；deco 裝飾值；seat 座位數；
 * use：使用時站的位置　front＝正面那一格、around＝四周任一格；flat 地毯（可以走過去）；wall 掛在牆上；one 至少要留一件；
 * live 動態擺飾每秒播幾格（圖片是 fa-<id>.webp，橫排 4 格）；glow 光暈的高度。
 * 長邊最多 2 格：再長會讓人物的前後順序出錯（測試會擋下來）。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.fu = {
    'table-round': { name: '圓木桌', cat: 'seat', price: 180, lv: 1, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 2 },
    'table-star': { name: '星辰圓桌', cat: 'seat', price: 520, lv: 3, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 6 },
    'table-long': { name: '雙人長桌', cat: 'seat', price: 420, lv: 2, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 4 },
    'chair-wood': { name: '木椅', cat: 'seat', price: 80, lv: 1, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 1 },
    'chair-velvet': { name: '紫絨椅', cat: 'seat', price: 260, lv: 2, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 4 },
    'oven': { name: '魔法烤爐', cat: 'kitchen', price: 900, lv: 1, size: [1, 1], dirs: 4, role: 'oven', use: 'front', deco: 1 },
    'bar': { name: '飲品吧台', cat: 'kitchen', price: 900, lv: 1, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 1 },
    'stove': { name: '魔法爐台', cat: 'kitchen', price: 1400, lv: 3, size: [1, 1], dirs: 4, role: 'stove', use: 'front', deco: 2 },
    'register': { name: '收銀台', cat: 'kitchen', price: 600, lv: 1, size: [1, 1], dirs: 4, role: 'register', use: 'front', deco: 1 },
    'cabinet': { name: '餐具櫃', cat: 'kitchen', price: 480, lv: 2, size: [1, 2], dirs: 4, deco: 6 },
    'plant': { name: '月光盆栽', cat: 'deco', price: 150, lv: 1, size: [1, 1], dirs: 1, deco: 4 },
    'flower': { name: '紫晶花台', cat: 'deco', price: 320, lv: 2, size: [1, 1], dirs: 1, deco: 8 },
    'lamp': { name: '水晶立燈', cat: 'deco', price: 280, lv: 1, size: [1, 1], dirs: 1, deco: 7, light: 1 },
    'books': { name: '魔法書櫃', cat: 'deco', price: 560, lv: 2, size: [1, 2], dirs: 4, deco: 12 },
    'globe': { name: '星象儀', cat: 'deco', price: 1200, lv: 5, size: [1, 1], dirs: 1, deco: 22, light: 1 },
    'fountain': { name: '許願噴泉', cat: 'deco', price: 2600, lv: 8, size: [2, 2], dirs: 1, deco: 45 },
    'cloudpot': { name: '小雲盆栽', cat: 'live', price: 360, lv: 2, size: [1, 1], dirs: 1, deco: 9, live: 3 },
    'moonfirefly': { name: '螢火蟲燈', cat: 'live', price: 420, lv: 1, size: [1, 1], dirs: 1, deco: 10, live: 2.5, light: 1, glow: 34 },
    'fishbowl': { name: '金魚缸', cat: 'live', price: 480, lv: 1, size: [1, 1], dirs: 1, deco: 11, live: 2.5 },
    'teaset': { name: '魔法茶壺', cat: 'live', price: 520, lv: 2, size: [1, 1], dirs: 1, deco: 12, live: 4 },
    'snowglobe': { name: '雪花水晶球', cat: 'live', price: 620, lv: 3, size: [1, 1], dirs: 1, deco: 14, live: 3 },
    'ottercup': { name: '水獺奶茶杯', cat: 'live', price: 680, lv: 2, size: [1, 1], dirs: 1, deco: 15, live: 2.5 },
    'mushdome': { name: '蘑菇玻璃罩', cat: 'live', price: 760, lv: 3, size: [1, 1], dirs: 1, deco: 17, live: 1.5, light: 1, glow: 40 },
    'lotusbox': { name: '蓮花音樂盒', cat: 'live', price: 880, lv: 4, size: [1, 1], dirs: 1, deco: 18, live: 3 },
    'pearllamp': { name: '珍珠貝燈', cat: 'live', price: 980, lv: 4, size: [1, 1], dirs: 1, deco: 20, live: 2, light: 1, glow: 30 },
    'moonclock': { name: '月亮擺鐘', cat: 'live', price: 1100, lv: 5, size: [1, 1], dirs: 1, deco: 21, live: 3 },
    'lilyfount': { name: '蓮花水池', cat: 'live', price: 2200, lv: 6, size: [2, 2], dirs: 1, deco: 40, live: 5 },
    'crystalfall': { name: '水晶瀑布', cat: 'live', price: 3200, lv: 9, size: [2, 2], dirs: 1, deco: 55, live: 6 },
    'rug-star': { name: '星星地毯', cat: 'deco', price: 240, lv: 1, size: [2, 2], dirs: 1, flat: 1, deco: 6 },
    'rug-long': { name: '紫金長毯', cat: 'deco', price: 160, lv: 1, size: [1, 2], dirs: 2, flat: 1, deco: 4 },
    'window': { name: '拱形窗', cat: 'wall', price: 220, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 5 },
    'painting': { name: '月夜畫框', cat: 'wall', price: 180, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 5 },
    'banner': { name: '學院旗幟', cat: 'wall', price: 260, lv: 2, size: [1, 1], dirs: 2, wall: 1, deco: 7 },
    'sconce': { name: '星光壁燈', cat: 'wall', price: 200, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 6, light: 1 }
  };
  C.fuCat = { seat: '桌椅', kitchen: '廚房', deco: '裝飾', live: '會動的', wall: '牆飾', skin: '地板牆面' };
  /* 地板與牆面：整間店一起換 */
  C.skin = {
    'fl-oak': { part: 'floor', name: '橡木地板', price: 0, lv: 1, deco: 0 }, 'fl-violet': { part: 'floor', name: '紫晶磚', price: 800, lv: 2, deco: 10 }, 'fl-marble': { part: 'floor', name: '星紋大理石', price: 1800, lv: 4, deco: 20 },
    'wl-plum': { part: 'wall', name: '梅紫壁紙', price: 0, lv: 1, deco: 0 }, 'wl-night': { part: 'wall', name: '星夜壁紙', price: 800, lv: 2, deco: 10 }, 'wl-cream': { part: 'wall', name: '奶油金壁紙', price: 1200, lv: 3, deco: 15 }
  };
  /* 新店的配置（8×8，2 組桌椅） */
  C.firstLayout = [
    ['oven', 2, 0, 1], ['bar', 4, 0, 1], ['register', 2, 5, 1],
    ['table-round', 5, 3, 0], ['chair-wood', 4, 3, 0], ['chair-wood', 6, 3, 2],
    ['table-round', 5, 6, 0], ['chair-wood', 4, 6, 0], ['chair-wood', 6, 6, 2],
    ['plant', 7, 0, 0], ['ottercup', 7, 2, 0], ['lamp', 0, 0, 0], ['window', 3, 0, 0], ['window', 6, 0, 0], ['painting', 0, 2, 1]
  ];
  C.firstStock = { flour: 24, sugar: 30, butter: 24, milk: 24, tea: 16, honey: 8, cocoa: 16, bread: 8, star: 8 };
  C.fuSize = function (k, d) { var s = C.fu[k].size; return d % 2 ? [s[1], s[0]] : [s[0], s[1]]; };
})(typeof window !== 'undefined' ? window : globalThis);
