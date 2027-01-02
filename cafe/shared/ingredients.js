/* 食材：id: { name, price 進貨單價 }（nw 的意思和料理一樣）。圖片在 assets.js 的 ing。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.ing = {
    flour: { name: '麥粉', price: 2 }, sugar: { name: '星砂糖', price: 1 }, butter: { name: '奶油', price: 4 }, milk: { name: '鮮奶', price: 4 },
    tea: { name: '茶葉', price: 3 }, honey: { name: '蜂蜜', price: 5 }, cocoa: { name: '可可豆', price: 5 }, bread: { name: '吐司', price: 5 }, star: { name: '星光粉', price: 4 },
    coffee: { name: '咖啡豆', price: 6 }, egg: { name: '雞蛋', price: 4 }, lemon: { name: '檸檬', price: 4 }, rice: { name: '白米', price: 3 }, veg: { name: '鮮蔬', price: 4 }, herb: { name: '香草', price: 5 }, pearl: { name: '黑珍珠', price: 4 },
    berry: { name: '莓果', price: 6 }, orange: { name: '柳橙', price: 5 }, mush: { name: '森林菇', price: 7 }, nut: { name: '栗子', price: 8 }, meat: { name: '鮮肉', price: 12 }, fish: { name: '溪魚', price: 12 }, moon: { name: '月露珠', price: 16 },
    /* 規則 14：一般食材。圖和進貨商品相同，但庫存分開 */
    salt: { name: '海鹽', price: 1, nw: 14 }, brown: { name: '紅糖', price: 2, nw: 14 }, garlic: { name: '大蒜', price: 3, nw: 14 }, cinna: { name: '肉桂', price: 6, nw: 14 }, maple: { name: '楓糖漿', price: 7, nw: 14 }, matcha: { name: '抹茶粉', price: 7, nw: 14 }, vanil: { name: '香草莢', price: 9, nw: 14 },
    cream: { name: '鮮奶油', price: 6, nw: 14 }, choc: { name: '巧克力', price: 7, nw: 14 }, cheese: { name: '起司', price: 8, nw: 14 }, straw: { name: '草莓', price: 6, nw: 14 }, blue: { name: '藍莓', price: 7, nw: 14 }, almond: { name: '杏仁', price: 7, nw: 14 }, hazel: { name: '榛果', price: 8, nw: 14 },
    potato: { name: '馬鈴薯', price: 3, nw: 14 }, onion: { name: '洋蔥', price: 3, nw: 14 }, corn: { name: '玉米', price: 4, nw: 14 }, basil: { name: '羅勒', price: 5, nw: 14 }, broc: { name: '花椰菜', price: 5, nw: 14 }, violet: { name: '紫羅蘭', price: 9, nw: 14 },
    /* 規則 41：新蛋糕和各國料理用的水果、蔬菜。圖和進貨商品相同，但庫存分開 */
    mango: { name: '芒果', price: 7, nw: 41 }, peach: { name: '水蜜桃', price: 6, nw: 41 }, grape: { name: '葡萄', price: 6, nw: 41 }, kiwi: { name: '奇異果', price: 5, nw: 41 }, cherry: { name: '櫻桃', price: 8, nw: 41 }, pine: { name: '鳳梨', price: 6, nw: 41 }, apple: { name: '蘋果', price: 5, nw: 41 }, pumpkin: { name: '南瓜', price: 4, nw: 41 }, bean: { name: '紅豆', price: 3, nw: 41 }, peanut: { name: '花生', price: 4, nw: 41 }, melon: { name: '西瓜', price: 4, nw: 41 }, rose: { name: '食用玫瑰', price: 8, nw: 41 }, tomato: { name: '番茄', price: 4, nw: 41 }, lettuce: { name: '萵苣', price: 3, nw: 41 }, carrot: { name: '紅蘿蔔', price: 3, nw: 41 }, cham: { name: '洋甘菊', price: 6, nw: 41 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
