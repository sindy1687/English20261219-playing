/* 星光農場物語：所有數值都在這裡。網頁和雲端（第 2 批）共用同一份，改數值只改這個檔案。
 * 農場幣只在農場使用，和金幣、星鑽、星願券、咖啡幣、遊樂幣完全分開。 */
(function (G) {
  'use strict';
  var F = G.FARM = G.FARM || {};
  F.cfg = {
    ver: 1,                 // 存檔版本；改存檔格式時加 1，並在 rules.js 的 MIGRATE 加遷移
    coin: 60,               // 新農場的農場幣
    maxLv: 20, expBase: 16, expPow: 2,  // 升級經驗＝floor(expBase × 等級 ^ expPow)
    waters: 2,              // 一輪要澆幾次水。每次讓作物長一段，沒澆就停在那裡，不會枯死
    zone: 6, open: 6,       // 一區幾塊田、一開始開放幾塊
    zones: ['A', 'B', 'C'],
    land: [[2, 60], [2, 90], [3, 130], [3, 180], [4, 240], [4, 320], [5, 420], [6, 540], [7, 700], [8, 900], [9, 1150], [10, 1500]], // 第 7～18 塊田：需要的等級、價格
    bagMax: 9999, coinMax: 1e9
  };
  /* lv 解鎖等級、sec 澆足水要長幾秒、seed 種子價格、out 收成幾個、price 一個賣多少、exp 收成經驗 */
  F.crop = {
    carrot:    { zh: '胡蘿蔔', en: 'Carrot',     lv: 1,  sec: 300,   seed: 4,  out: 2, price: 5,   exp: 4 },
    potato:    { zh: '馬鈴薯', en: 'Potato',     lv: 1,  sec: 900,   seed: 6,  out: 3, price: 6,   exp: 8 },
    berry:     { zh: '草莓',   en: 'Strawberry', lv: 2,  sec: 1800,  seed: 10, out: 4, price: 8,   exp: 14 },
    tomato:    { zh: '番茄',   en: 'Tomato',     lv: 3,  sec: 3600,  seed: 14, out: 4, price: 12,  exp: 22 },
    corn:      { zh: '玉米',   en: 'Corn',       lv: 4,  sec: 5400,  seed: 18, out: 3, price: 22,  exp: 30 },
    sunflower: { zh: '向日葵', en: 'Sunflower',  lv: 5,  sec: 7200,  seed: 24, out: 2, price: 44,  exp: 38 },
    pumpkin:   { zh: '南瓜',   en: 'Pumpkin',    lv: 6,  sec: 10800, seed: 32, out: 1, price: 125, exp: 52 },
    grape:     { zh: '葡萄',   en: 'Grape',      lv: 7,  sec: 14400, seed: 40, out: 5, price: 34,  exp: 68 },
    star:      { zh: '星光莓', en: 'Starberry',  lv: 8,  sec: 21600, seed: 60, out: 3, price: 84,  exp: 95 },
    moonlily:  { zh: '月牙百合', en: 'Moon Lily', lv: 10, sec: 28800, seed: 80, out: 2, price: 165, exp: 125 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
