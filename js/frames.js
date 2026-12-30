/* 頭像框（window.ZF）：遊樂園兌換商店換到的外框，套在各畫面的圓形頭像上。純外觀，沒有能力。
   擁有、使用都由雲端決定（GAS/星辰遊樂園.gs 的 pkShop／pkBuy／pkFrame），這裡只負責顯示；目前使用的框由 titleInfo 帶回來。
   新增一個框：圖放 assets/frames/<代號>.webp（中間挖空、圓洞約佔圖寬 64% 且置中），這裡和 PK_FRAMES 各加一行。 */
(function () {
  'use strict';
  var L = { fr_sea: ['深海星框', '稀有'], fr_leaf: ['森語翠框', '稀有'], fr_rose: ['玫瑰星框', '稀有'], fr_fire: ['烈焰星框', '史詩'], fr_ice: ['霜雪銀框', '史詩'], fr_night: ['永夜金框', '傳說'], fr_rain: ['虹光星框', '傳說'] };
  var HOME = 'assets/cg/frame-avatar-gold.png';
  function has(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(L, id); }
  function src(id) { return 'assets/frames/' + id + '.webp?v=1'; }
  function user() { return window.ASTRA && ASTRA.user && ASTRA.user() || ''; }
  function mine() { var v = ''; try { v = localStorage.getItem('zfr_' + user()) || ''; } catch (e) { } return has(v) ? v : ''; }
  function home() { var e = document.getElementById('homeFrame'), id = mine(), s = id ? src(id) : HOME; if (e && e.getAttribute('src') !== s) e.src = s; }
  window.ZF = {
    has: has, mine: mine, home: home,
    name: function (id) { return has(id) ? L[id][0] : ''; }, rar: function (id) { return has(id) ? L[id][1] : ''; },
    set: function (id) { try { localStorage.setItem('zfr_' + user(), has(id) ? id : ''); } catch (e) { } home(); },
    /* 頭像外層要加的 class、臉的包法、外框圖；沒有框時全部是空字串，畫面和原本一樣 */
    cls: function (id) { return has(id) ? ' zf-on' : ''; },
    face: function (img, id) { return has(id) ? '<span>' + img + '</span>' : img; },
    img: function (id) { return has(id) ? '<img class="zf-fr" alt="" src="' + src(id) + '">' : ''; }
  };
})();
