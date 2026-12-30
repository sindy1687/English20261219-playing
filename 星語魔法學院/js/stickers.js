/* 聊天貼圖（window.ZS）：遊樂園兌換商店換到後，在星語通訊錄的密語使用。能不能傳由雲端決定（dmSend 會核對有沒有換過）。
   傳送的內容是「【貼圖】英文句子」，舊版網頁、通知、檢舉紀錄會直接看到這行文字。
   新增一張：圖放 assets/stickers/<代號>.webp（動態再加 <代號>-a.webp，由 tools/建立聊天貼圖.cjs 產生），這裡和 GAS/星辰遊樂園.gs 的 PK_STICKS 各加一行，句子要完全一樣。已經上架的句子不要改，舊訊息才找得到圖。 */
(function () {
  'use strict';
  var L = {
    st_bunny: ['Thank you!', '謝謝你！', '普通'], st_deer: ['Wait for me!', '等等我！', '普通'], st_lamp: ['Good night!', '晚安！', '普通'], st_book: ['Time to study!', '該讀書囉！', '普通'],
    st_hero: ['Let\'s go!', '出發吧！', '稀有'], st_witch: ['I got it!', '我懂了！', '稀有'], st_house: ['Come and visit!', '來玩吧！', '稀有'], st_castle: ['Dream big!', '勇敢作夢！', '稀有'],
    st_cat: ['Good job!', '做得好！', '史詩'], st_owl: ['You can do it!', '你做得到！', '史詩'], st_knight: ['I will help you!', '我來幫你！', '史詩'], st_dragon: ['Awesome!', '太厲害了！', '史詩'],
    /* 動態貼圖：最後的 1＝另有 <代號>-a.webp */
    st_hop: ['Good morning!', '早安！', '史詩', 1], st_fox: ['Let\'s play!', '一起玩吧！', '史詩', 1],
    st_lamb: ['I am so sleepy!', '我好想睡！', '史詩', 1], st_kitty: ['Take a break!', '休息一下！', '史詩', 1], st_chick: ['Hello there!', '嗨，你好！', '史詩', 1],
    st_cow: ['Yummy!', '好好吃！', '史詩', 1], st_pig: ['I am hungry!', '我肚子餓了！', '史詩', 1], st_sheep: ['See you!', '再見！', '史詩', 1],
    st_pup: ['Follow me!', '跟我來！', '史詩', 1], st_snow: ['It is so cold!', '好冷喔！', '史詩', 1],
    st_fire: ['Never give up!', '不要放棄！', '傳說', 1], st_star: ['You are a star!', '你最棒了！', '傳說', 1],
    st_rain: ['I am so happy!', '我好開心！', '傳說', 1], st_dream: ['Sweet dreams!', '祝你好夢！', '傳說', 1]
  }, P = '【貼圖】', BY = {};
  Object.keys(L).forEach(function (id) { BY[P + L[id][0]] = id; });
  function has(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(L, id); }
  window.ZS = {
    has: has, text: function (id) { return has(id) ? P + L[id][0] : ''; }, find: function (t) { return Object.prototype.hasOwnProperty.call(BY, t) ? BY[t] : ''; },
    en: function (id) { return has(id) ? L[id][0] : ''; }, zh: function (id) { return has(id) ? L[id][1] : ''; }, rar: function (id) { return has(id) ? L[id][2] : ''; },
    anim: function (id) { return has(id) && !!L[id][3]; },
    img: function (id) { // 動態貼圖：裝置開啟「減少動態效果」時改用靜態那張
      if (!has(id)) return ''; var s = 'assets/stickers/' + id, a = L[id][3];
      return (a ? '<picture class="zs-p"><source media="(prefers-reduced-motion: reduce)" srcset="' + s + '.webp?v=1">' : '') + '<img class="zs-im" alt="" loading="lazy" src="' + s + (a ? '-a' : '') + '.webp?v=1">' + (a ? '</picture>' : '');
    }
  };
})();
