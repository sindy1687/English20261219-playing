/* 料理：lv 解鎖等級、use 食譜 {食材: 數量}、price 基礎售價、sec 製作秒數、eq 需要的設備、exp 結帳得到的經驗。
 * 成本一律由食譜計算（C.dishCost），這裡不要另外寫成本。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.dish = {
    cookie: { name: '星光餅乾', cat: 'sweet', lv: 1, price: 25, sec: 5, eq: 'oven', exp: 5, use: { flour: 2, butter: 1, sugar: 1 } },
    milktea: { name: '星語奶茶', cat: 'drink', lv: 1, price: 45, sec: 8, eq: 'bar', exp: 9, use: { tea: 1, milk: 2, star: 1 } },
    cocoa: { name: '暖心可可', cat: 'drink', lv: 1, price: 48, sec: 8, eq: 'bar', exp: 9, use: { cocoa: 2, milk: 1, sugar: 2 } },
    toast: { name: '奶油吐司', cat: 'bake', lv: 1, price: 35, sec: 6, eq: 'oven', exp: 7, use: { bread: 1, butter: 2 } },
    honeytea: { name: '蜂蜜紅茶', cat: 'drink', lv: 1, price: 32, sec: 5, eq: 'bar', exp: 6, use: { tea: 1, honey: 1, sugar: 1 } }
  };
  C.dishCat = { sweet: '甜點', bake: '烘焙', drink: '飲品' };
  C.dishCost = function (id) { var u = C.dish[id].use, s = 0; Object.keys(u).forEach(function (k) { s += u[k] * C.ing[k].price; }); return s; };
})(typeof window !== 'undefined' ? window : globalThis);
