/* 料理：lv 解鎖等級、use 食譜 {食材: 數量}、price 基礎售價、sec 製作秒數、eq 需要的設備、exp 結帳得到的經驗。
 * 成本一律由食譜計算（C.dishCost），這裡不要另外寫成本。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.dish = {
    cookie: { name: '星光餅乾', cat: 'sweet', lv: 1, price: 25, sec: 5, eq: 'oven', exp: 5, use: { flour: 2, butter: 1, sugar: 1 } },
    milktea: { name: '星語奶茶', cat: 'drink', lv: 1, price: 45, sec: 8, eq: 'bar', exp: 9, use: { tea: 1, milk: 2, star: 1 } },
    cocoa: { name: '暖心可可', cat: 'drink', lv: 1, price: 48, sec: 8, eq: 'bar', exp: 9, use: { cocoa: 2, milk: 1, sugar: 2 } },
    toast: { name: '奶油吐司', cat: 'bake', lv: 1, price: 35, sec: 6, eq: 'oven', exp: 7, use: { bread: 1, butter: 2 } },
    honeytea: { name: '蜂蜜紅茶', cat: 'drink', lv: 1, price: 32, sec: 5, eq: 'bar', exp: 6, use: { tea: 1, honey: 1, sugar: 1 } },
    latte: { name: '星語拿鐵', cat: 'drink', lv: 2, price: 58, sec: 8, eq: 'bar', exp: 12, use: { coffee: 2, milk: 2 } },
    pudding: { name: '焦糖布丁', cat: 'sweet', lv: 2, price: 62, sec: 10, eq: 'oven', exp: 12, use: { egg: 2, milk: 2, sugar: 3 } },
    lemonade: { name: '月光檸檬水', cat: 'drink', lv: 3, price: 52, sec: 5, eq: 'bar', exp: 10, use: { lemon: 3, sugar: 2 } },
    omelet: { name: '黃金歐姆蛋', cat: 'meal', lv: 3, price: 78, sec: 9, eq: 'stove', exp: 16, use: { egg: 3, butter: 1, veg: 1 } },
    riceball: { name: '月夜飯糰', cat: 'meal', lv: 4, price: 70, sec: 7, eq: 'stove', exp: 14, use: { rice: 4, herb: 1 } },
    croissant: { name: '金黃可頌', cat: 'bake', lv: 4, price: 76, sec: 6, eq: 'oven', exp: 15, use: { flour: 3, butter: 3 }, nw: 2 },
    bubbletea: { name: '珍珠奶茶', cat: 'drink', lv: 5, price: 76, sec: 8, eq: 'bar', exp: 15, use: { tea: 2, milk: 2, pearl: 2, sugar: 1 } },
    tart: { name: '莓果塔', cat: 'sweet', lv: 6, price: 96, sec: 12, eq: 'oven', exp: 19, use: { flour: 3, butter: 2, berry: 2 } },
    orangejuice: { name: '陽光柳橙汁', cat: 'drink', lv: 7, price: 72, sec: 5, eq: 'bar', exp: 14, use: { orange: 4 } },
    creamsoup: { name: '松露濃湯', cat: 'meal', lv: 8, price: 110, sec: 11, eq: 'stove', exp: 22, use: { mush: 3, milk: 2, butter: 1 } },
    shortcake: { name: '草莓鮮奶油蛋糕', cat: 'sweet', lv: 9, price: 126, sec: 10, eq: 'oven', exp: 24, use: { flour: 2, egg: 2, milk: 1, berry: 2, sugar: 2 }, nw: 2 },
    chestcake: { name: '栗子蜂蜜蛋糕', cat: 'sweet', lv: 10, price: 128, sec: 14, eq: 'oven', exp: 26, use: { flour: 2, egg: 2, honey: 1, nut: 2 } },
    curry: { name: '森林咖哩', cat: 'meal', lv: 12, price: 140, sec: 14, eq: 'stove', exp: 28, use: { rice: 2, meat: 1, veg: 3, herb: 1 } },
    macaron: { name: '星彩馬卡龍', cat: 'sweet', lv: 13, price: 138, sec: 10, eq: 'oven', exp: 27, use: { egg: 3, sugar: 4, nut: 1, berry: 1 }, nw: 2 },
    berryfizz: { name: '莓果氣泡飲', cat: 'drink', lv: 14, price: 108, sec: 6, eq: 'bar', exp: 22, use: { berry: 3, sugar: 2, lemon: 1 } },
    yogurt: { name: '草莓優格', cat: 'sweet', lv: 16, price: 122, sec: 6, eq: 'bar', exp: 24, use: { milk: 3, berry: 2, honey: 1 } },
    risotto: { name: '金黃燉飯', cat: 'meal', lv: 18, price: 168, sec: 14, eq: 'stove', exp: 34, use: { rice: 3, mush: 2, butter: 2, egg: 1 } },
    parfait: { name: '彩虹聖代', cat: 'sweet', lv: 20, price: 156, sec: 9, eq: 'bar', exp: 32, use: { milk: 3, berry: 2, orange: 1, honey: 1, star: 1 }, nw: 2 },
    cloudpudding: { name: '雲朵奶酪', cat: 'sweet', lv: 21, price: 158, sec: 12, eq: 'oven', exp: 32, use: { milk: 4, egg: 2, star: 1, honey: 1 } },
    stew: { name: '暖陽燉湯', cat: 'meal', lv: 24, price: 196, sec: 15, eq: 'stove', exp: 39, use: { meat: 2, veg: 3, herb: 1 } },
    starfizz: { name: '星空氣泡水', cat: 'drink', lv: 27, price: 150, sec: 6, eq: 'bar', exp: 30, use: { lemon: 2, star: 3, sugar: 2 } },
    flowercake: { name: '花漾糕', cat: 'sweet', lv: 30, price: 205, sec: 14, eq: 'oven', exp: 41, use: { flour: 3, egg: 2, berry: 2, star: 1 } },
    herbsoup: { name: '星草清湯', cat: 'meal', lv: 34, price: 225, sec: 13, eq: 'stove', exp: 45, use: { herb: 4, mush: 2, veg: 2 } },
    smoothie: { name: '楊桃冰沙', cat: 'drink', lv: 38, price: 205, sec: 7, eq: 'bar', exp: 41, use: { orange: 3, milk: 2, honey: 2, star: 1 } },
    grillfish: { name: '香烤溪魚', cat: 'meal', lv: 43, price: 280, sec: 16, eq: 'stove', exp: 56, use: { fish: 3, herb: 2, lemon: 1 } },
    nightcake: { name: '星夜蛋糕', cat: 'sweet', lv: 47, price: 300, sec: 16, eq: 'oven', exp: 60, use: { flour: 3, egg: 3, berry: 2, star: 3, moon: 1 }, nw: 2 },
    skewer: { name: '醬燒肉串', cat: 'meal', lv: 50, price: 320, sec: 16, eq: 'stove', exp: 64, use: { meat: 3, honey: 2, herb: 1 } },
    moonpotion: { name: '月露魔藥', cat: 'drink', lv: 57, price: 310, sec: 9, eq: 'bar', exp: 62, use: { moon: 2, star: 3, berry: 1 } },
    nectar: { name: '皇家蜜露', cat: 'drink', lv: 65, price: 360, sec: 9, eq: 'bar', exp: 72, use: { moon: 2, honey: 4, herb: 1 } },
    feast: { name: '豐收拼盤', cat: 'meal', lv: 75, price: 480, sec: 20, eq: 'stove', exp: 96, use: { meat: 2, fish: 1, bread: 2, berry: 3, moon: 1 } }
  };
  C.dishCat = { sweet: '甜點', bake: '烘焙', drink: '飲品', meal: '主餐' };
  C.eqName = { oven: '魔法烤爐', bar: '飲品吧台', stove: '魔法爐台' };
  C.dishCost = function (id) { var u = C.dish[id].use, s = 0; Object.keys(u).forEach(function (k) { s += u[k] * C.ing[k].price; }); return s; };
})(typeof window !== 'undefined' ? window : globalThis);
