/* 食材：id: { name, price 進貨單價 }。圖片在 assets.js 的 ing。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.ing = {
    flour: { name: '麥粉', price: 2 }, sugar: { name: '星砂糖', price: 1 }, butter: { name: '奶油', price: 4 }, milk: { name: '鮮奶', price: 4 },
    tea: { name: '茶葉', price: 3 }, honey: { name: '蜂蜜', price: 5 }, cocoa: { name: '可可豆', price: 5 }, bread: { name: '吐司', price: 5 }, star: { name: '星光粉', price: 4 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
