/* 家具。size [長, 寬]＝朝向 0 時占的格數，轉 90 度會對調；dirs 可以轉幾個方向；role 功能；deco 裝飾值；seat 座位數；
 * use：使用時站的位置　front＝正面那一格、around＝四周任一格；flat 地毯（可以走過去）；wall 掛在牆上；one 至少要留一件；
 * live 動態擺飾每秒播幾格（圖片是 fa-<id>.webp，橫排 4 格）；glow 光暈的高度。
 * nw 第幾版內容才有的（見 config.js 的 rules）；top 桌面高度，沒寫就是一般桌子。
 * 長邊最多 2 格：再長會讓人物的前後順序出錯（測試會擋下來）。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.fu = {
    'table-round': { name: '圓木桌', cat: 'seat', price: 180, lv: 1, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 2, top: 0.98 },
    'table-star': { name: '星辰圓桌', cat: 'seat', price: 520, lv: 3, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 6, top: 0.98 },
    'table-long': { name: '雙人長桌', cat: 'seat', price: 420, lv: 2, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 4 },
    'chair-wood': { name: '木椅', cat: 'seat', price: 80, lv: 1, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 1 },
    'chair-velvet': { name: '紫絨椅', cat: 'seat', price: 260, lv: 2, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 4 },
    'table-square': { name: '星巾方桌', cat: 'seat', price: 300, lv: 2, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 4, nw: 2, top: 0.8 },
    'table-marble': { name: '白玉圓桌', cat: 'seat', price: 460, lv: 3, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 6, nw: 2, top: 0.92 },
    'table-stump': { name: '蘑菇樹樁桌', cat: 'seat', price: 540, lv: 4, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 7, nw: 2, top: 0.96 },
    'table-violet': { name: '紫絨方桌', cat: 'seat', price: 620, lv: 5, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 8, nw: 2, top: 0.8 },
    'table-petal': { name: '花瓣圓桌', cat: 'seat', price: 720, lv: 6, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 9, nw: 2, top: 0.98 },
    'table-moon': { name: '月牙圓桌', cat: 'seat', price: 860, lv: 8, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 11, nw: 2, top: 0.98 },
    'table-astro': { name: '星盤八角桌', cat: 'seat', price: 980, lv: 10, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 12, nw: 2, top: 0.98 },
    'table-crystal': { name: '紫水晶桌', cat: 'seat', price: 1500, lv: 14, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 17, nw: 2, top: 0.96 },
    'table-grand': { name: '星紋大方桌', cat: 'seat', price: 1100, lv: 4, size: [2, 2], dirs: 1, role: 'table', use: 'around', deco: 12, nw: 2, top: 1.02 },
    'chair-rattan': { name: '藤編椅', cat: 'seat', price: 200, lv: 2, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 3, nw: 2 },
    'sofa': { name: '紫絨小沙發', cat: 'seat', price: 480, lv: 4, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 7, nw: 2 },
    'chair-rose': { name: '玫瑰貴族椅', cat: 'seat', price: 420, lv: 5, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 6, nw: 2 },
    'chair-moon': { name: '月牙椅', cat: 'seat', price: 560, lv: 8, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 8, nw: 2 },
    'table-linen': { name: '星巾長桌', cat: 'seat', price: 660, lv: 3, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 7, nw: 3 },
    'oven': { name: '魔法烤爐', cat: 'kitchen', price: 900, lv: 1, size: [1, 1], dirs: 4, role: 'oven', use: 'front', deco: 1 },
    'bar': { name: '飲品吧台', cat: 'kitchen', price: 900, lv: 1, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 1 },
    'stove': { name: '魔法爐台', cat: 'kitchen', price: 1400, lv: 3, size: [1, 1], dirs: 4, role: 'stove', use: 'front', deco: 2 },
    'register': { name: '收銀台', cat: 'kitchen', price: 600, lv: 1, size: [1, 1], dirs: 4, role: 'register', use: 'front', deco: 1 },
    'cabinet': { name: '餐具櫃', cat: 'kitchen', price: 480, lv: 2, size: [1, 2], dirs: 4, deco: 6 },
    'bar-juice': { name: '鮮榨果汁台', cat: 'kitchen', price: 1200, lv: 3, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 5, nw: 2 },
    'bar-boba': { name: '珍珠奶茶台', cat: 'kitchen', price: 1500, lv: 5, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 7, nw: 2 },
    'bar-tea': { name: '銅壺茶台', cat: 'kitchen', price: 1800, lv: 7, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 9, nw: 2 },
    'bar-soda': { name: '星空汽水台', cat: 'kitchen', price: 2400, lv: 11, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 12, nw: 2 },
    'oven-cream': { name: '奶油白烤箱', cat: 'kitchen', price: 1300, lv: 3, size: [1, 1], dirs: 4, role: 'oven', use: 'front', deco: 6, nw: 2 },
    'oven-waffle': { name: '鬆餅工作台', cat: 'kitchen', price: 1700, lv: 6, size: [1, 1], dirs: 4, role: 'oven', use: 'front', deco: 8, nw: 2 },
    'stove-cauldron': { name: '魔法大釜', cat: 'kitchen', price: 2200, lv: 9, size: [1, 1], dirs: 4, role: 'stove', use: 'front', deco: 11, nw: 2 },
    'register-star': { name: '星紋收銀台', cat: 'kitchen', price: 1400, lv: 3, size: [1, 1], dirs: 2, role: 'register', use: 'front', deco: 7, nw: 2 },
    'sink': { name: '木製流理台', cat: 'kitchen', price: 620, lv: 4, size: [1, 1], dirs: 4, deco: 12, nw: 2 },
    'fridge': { name: '復古冰箱', cat: 'kitchen', price: 1400, lv: 7, size: [1, 1], dirs: 4, deco: 24, nw: 2 },
    'pantry': { name: '食材層架', cat: 'kitchen', price: 980, lv: 5, size: [1, 1], dirs: 4, deco: 18, nw: 2 },
    'case-cake': { name: '星光甜點櫃', cat: 'deco', price: 980, lv: 4, size: [1, 1], dirs: 4, deco: 19, nw: 2 },
    'desk-board': { name: '砧板小桌', cat: 'deco', price: 240, lv: 2, size: [1, 1], dirs: 1, deco: 6, nw: 2 },
    'desk-bowl': { name: '料理盆小桌', cat: 'deco', price: 260, lv: 2, size: [1, 1], dirs: 1, deco: 7, nw: 2 },
    'board-menu': { name: '菜單立牌', cat: 'deco', price: 260, lv: 2, size: [1, 1], dirs: 2, deco: 7, nw: 2 },
    'pot-lily': { name: '星百合盆栽', cat: 'deco', price: 300, lv: 2, size: [1, 1], dirs: 1, deco: 8, nw: 2 },
    'desk-grinder': { name: '磨豆機小桌', cat: 'deco', price: 320, lv: 3, size: [1, 1], dirs: 1, deco: 8, nw: 2 },
    'desk-scale': { name: '磅秤小桌', cat: 'deco', price: 380, lv: 4, size: [1, 1], dirs: 1, deco: 9, nw: 2 },
    'desk-teapot': { name: '星星茶壺小桌', cat: 'deco', price: 420, lv: 5, size: [1, 1], dirs: 1, deco: 10, nw: 2 },
    'desk-shaker': { name: '雪克杯小桌', cat: 'deco', price: 460, lv: 6, size: [1, 1], dirs: 1, deco: 11, nw: 2 },
    'bookcase': { name: '雕花書架', cat: 'deco', price: 640, lv: 4, size: [1, 1], dirs: 2, deco: 14, nw: 2 },
    'cat-statue': { name: '貓咪石像', cat: 'deco', price: 720, lv: 5, size: [1, 1], dirs: 2, deco: 15, nw: 2 },
    'gramophone': { name: '復古留聲機', cat: 'deco', price: 1300, lv: 6, size: [1, 1], dirs: 2, deco: 23, nw: 2 },
    'telescope': { name: '天文望遠鏡', cat: 'deco', price: 1500, lv: 8, size: [1, 1], dirs: 2, deco: 26, nw: 2 },
    'rack-tools': { name: '廚具掛架', cat: 'wall', price: 340, lv: 3, size: [1, 1], dirs: 2, deco: 8, wall: 1, nw: 2 },
    'pot-star': { name: '星星花盆栽', cat: 'deco', price: 380, lv: 2, size: [1, 1], dirs: 1, deco: 9, light: 1, glow: 40, nw: 2 },
    'plant': { name: '月光盆栽', cat: 'deco', price: 150, lv: 1, size: [1, 1], dirs: 1, deco: 4 },
    'flower': { name: '繁花花台', cat: 'deco', price: 320, lv: 2, size: [1, 1], dirs: 1, deco: 8 },
    'lamp': { name: '水晶立燈', cat: 'deco', price: 280, lv: 1, size: [1, 1], dirs: 1, deco: 7, light: 1, glow: 62 },
    'books': { name: '魔法書櫃', cat: 'deco', price: 560, lv: 2, size: [1, 2], dirs: 4, deco: 12 },
    'globe': { name: '星象儀', cat: 'deco', price: 1200, lv: 5, size: [1, 1], dirs: 1, deco: 22, light: 1 },
    'fountain': { name: '許願噴泉', cat: 'deco', price: 2600, lv: 8, size: [2, 2], dirs: 1, deco: 45 },
    'hourglass': { name: '星沙漏', cat: 'deco', price: 900, lv: 5, size: [1, 1], dirs: 1, deco: 17, nw: 3 },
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
    'rug-night': { name: '星空圓毯', cat: 'deco', price: 520, lv: 4, size: [2, 2], dirs: 1, flat: 1, deco: 11, nw: 3 },
    'rug-flower': { name: '花草長毯', cat: 'deco', price: 300, lv: 2, size: [1, 2], dirs: 2, flat: 1, deco: 7, nw: 3 },
    'window': { name: '拱形窗', cat: 'wall', price: 220, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 5 },
    'painting': { name: '月夜畫框', cat: 'wall', price: 180, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 5 },
    'banner': { name: '學院旗幟', cat: 'wall', price: 260, lv: 2, size: [1, 1], dirs: 2, wall: 1, deco: 7 },
    'wreath': { name: '薰衣草花環', cat: 'wall', price: 240, lv: 2, size: [1, 1], dirs: 2, wall: 1, deco: 7, nw: 3 },
    'clock': { name: '木框掛鐘', cat: 'wall', price: 280, lv: 2, size: [1, 1], dirs: 2, wall: 1, deco: 7, nw: 3 },
    'shelf-cup': { name: '茶杯層板', cat: 'wall', price: 360, lv: 3, size: [1, 1], dirs: 2, wall: 1, deco: 9, nw: 3 },
    'window-drape': { name: '紫簾窗', cat: 'wall', price: 480, lv: 4, size: [1, 1], dirs: 2, wall: 1, deco: 11, nw: 3 },
    'star-chart': { name: '星座盤', cat: 'wall', price: 620, lv: 5, size: [1, 1], dirs: 2, wall: 1, deco: 13, nw: 3 },
    'sconce': { name: '星光壁燈', cat: 'wall', price: 200, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 6, light: 1 },
    /* 物流設備：目前都是擺飾（圖由 tools/套用咖啡館物流圖.cjs 產生） */
    'box-small': { name: '小紙箱', cat: 'depot', price: 100, lv: 3, size: [1, 1], dirs: 2, deco: 2, nw: 8 },
    'box-large': { name: '大紙箱', cat: 'depot', price: 160, lv: 3, size: [1, 1], dirs: 2, deco: 3, nw: 8 },
    'crate': { name: '木箱', cat: 'depot', price: 240, lv: 4, size: [1, 1], dirs: 2, deco: 5, nw: 8 },
    'box-pile': { name: '紙箱堆', cat: 'depot', price: 260, lv: 5, size: [1, 1], dirs: 2, deco: 5, nw: 8 },
    'sacks': { name: '麻布袋堆', cat: 'depot', price: 280, lv: 5, size: [1, 1], dirs: 2, deco: 6, nw: 8 },
    'flatcart': { name: '平板車', cat: 'depot', price: 420, lv: 8, size: [1, 1], dirs: 4, deco: 9, nw: 8 },
    'handtruck': { name: '進貨推車', cat: 'depot', price: 480, lv: 8, size: [1, 1], dirs: 4, deco: 10, nw: 8 },
    'pallet': { name: '棧板貨堆', cat: 'depot', price: 640, lv: 10, size: [1, 1], dirs: 2, deco: 13, nw: 8 },
    'coolbox': { name: '冷藏保溫箱', cat: 'depot', price: 780, lv: 12, size: [1, 1], dirs: 4, deco: 16, nw: 8 },
    'depot-rack': { name: '倉庫層架', cat: 'depot', price: 900, lv: 10, size: [1, 2], dirs: 2, deco: 18, nw: 8 },
    /* 樓梯：蓋樓上時自動擺好，只能移動。st＝1 往上、-1 往下；上下兩座依樓層配對（grid.js 的 port） */
    'stair-up': { name: '往上的樓梯', cat: 'fix', price: 0, lv: 50, size: [2, 1], dirs: 2, role: 'stair', st: 1, use: 'front', deco: 0, nw: 6 },
    'stair-down': { name: '往下的樓梯', cat: 'fix', price: 0, lv: 50, size: [2, 1], dirs: 2, role: 'stair', st: -1, use: 'front', deco: 0, nw: 6 },
    /* 貨架。shelf：take 可以放哪些商品、rows 幾層、per 一層幾格、cap 各等級開放幾格、px 商品圖的大小；每一格的位置在 assets.js 的 rack */
    'sh-small': { name: '小型商品貨架', cat: 'shelf', price: 680, lv: 1, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 4, nw: 4, shelf: { take: ['snack', 'bread', 'gift'], rows: 4, per: 2, cap: [4, 6, 8], px: 14 } },
    'sh-tier': { name: '三層商品貨架', cat: 'shelf', price: 1200, lv: 3, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 8, nw: 4, shelf: { take: ['snack', 'bread', 'gift', 'fresh'], rows: 3, per: 4, cap: [8, 10, 12], px: 14 } },
    'sh-big': { name: '大型商品貨架', cat: 'shelf', price: 2200, lv: 6, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 12, nw: 4, shelf: { take: ['snack', 'bread', 'gift', 'fresh'], rows: 4, per: 4, cap: [12, 14, 16], px: 14 } },
    'sh-cake': { name: '蛋糕展示櫃', cat: 'shelf', price: 1100, lv: 2, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 8, nw: 4, shelf: { take: ['cake'], rows: 3, per: 2, cap: [4, 5, 6], px: 14 } },
    'sh-cakelux': { name: '豪華蛋糕展示櫃', cat: 'shelf', price: 3200, lv: 8, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 22, nw: 4, shelf: { take: ['cake'], rows: 3, per: 4, cap: [8, 10, 12], px: 14 } },
    'sh-bread': { name: '麵包展示架', cat: 'shelf', price: 900, lv: 2, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 7, nw: 4, shelf: { take: ['bread'], rows: 3, per: 4, cap: [8, 10, 12], px: 14 } },
    'sh-drink': { name: '冷藏飲料櫃', cat: 'shelf', price: 1500, lv: 3, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 8, nw: 4, shelf: { take: ['drink', 'cold'], rows: 4, per: 2, cap: [4, 6, 8], px: 14 } },
    'sh-gift': { name: '禮盒展示櫃', cat: 'shelf', price: 1600, lv: 5, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 14, nw: 4, shelf: { take: ['gift', 'snack'], rows: 2, per: 3, cap: [4, 5, 6], px: 16 } },
    'sh-flower': { name: '花藝展示架', cat: 'shelf', price: 4200, lv: 35, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 20, nw: 7, shelf: { take: ['flower'], rows: 3, per: 4, cap: [8, 10, 12], px: 16 } },
    'sh-magic': { name: '魔法道具櫃', cat: 'shelf', price: 5200, lv: 35, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 24, nw: 7, shelf: { take: ['magic'], rows: 3, per: 4, cap: [8, 10, 12], px: 15 } }
  };
  C.cfg.stages.forEach(function (s) { s.fu.forEach(function (k) { C.fu[k].lv = Math.max(C.fu[k].lv, s.lv); }); }); // 部門的設備要等店鋪發展到那個階段才買得到
  C.fuCat = { seat: '桌椅', kitchen: '廚房', shelf: '貨架', depot: '倉庫物流', deco: '裝飾', live: '會動的', wall: '牆飾', skin: '地板牆面' };
  /* 地板與牆面：整間店一起換 */
  C.skin = {
    'fl-oak': { part: 'floor', name: '橡木地板', price: 0, lv: 1, deco: 0 }, 'fl-violet': { part: 'floor', name: '紫晶磚', price: 800, lv: 2, deco: 10 }, 'fl-marble': { part: 'floor', name: '星紋大理石', price: 1800, lv: 4, deco: 20 },
    'fl-herring': { part: 'floor', name: '人字拼木地板', price: 1200, lv: 3, deco: 14, nw: 2 }, 'fl-checker': { part: 'floor', name: '奶油粉紫棋盤磚', price: 1500, lv: 4, deco: 17, nw: 2 }, 'fl-night': { part: 'floor', name: '星座磚', price: 2600, lv: 8, deco: 26, nw: 2 },
    'wl-plum': { part: 'wall', name: '梅紫壁紙', price: 0, lv: 1, deco: 0 }, 'wl-night': { part: 'wall', name: '星夜壁紙', price: 800, lv: 2, deco: 10 }, 'wl-cream': { part: 'wall', name: '奶油金壁紙', price: 1200, lv: 3, deco: 15 }, 'wl-mint': { part: 'wall', name: '薄荷花葉壁紙', price: 900, lv: 2, deco: 12, nw: 2 }, 'wl-rose': { part: 'wall', name: '玫瑰條紋壁紙', price: 1000, lv: 3, deco: 13, nw: 2 }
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
