/* 食材：id: { name, price 進貨單價 }。圖片在 assets.js 的 ing。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.ing = {
    flour: { name: '麥粉', price: 2 }, sugar: { name: '星砂糖', price: 1 }, butter: { name: '奶油', price: 4 }, milk: { name: '鮮奶', price: 4 },
    tea: { name: '茶葉', price: 3 }, honey: { name: '蜂蜜', price: 5 }, cocoa: { name: '可可豆', price: 5 }, bread: { name: '吐司', price: 5 }, star: { name: '星光粉', price: 4 },
    coffee: { name: '咖啡豆', price: 6 }, egg: { name: '雞蛋', price: 4 }, lemon: { name: '檸檬', price: 4 }, rice: { name: '白米', price: 3 }, veg: { name: '鮮蔬', price: 4 }, herb: { name: '香草', price: 5 }, pearl: { name: '黑珍珠', price: 4 },
    berry: { name: '莓果', price: 6 }, orange: { name: '柳橙', price: 5 }, mush: { name: '森林菇', price: 7 }, nut: { name: '栗子', price: 8 }, meat: { name: '鮮肉', price: 12 }, fish: { name: '溪魚', price: 12 }, moon: { name: '月露珠', price: 16 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
