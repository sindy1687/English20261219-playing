/* =====================================================================
   雲端設定（Google Apps Script）
   部署 GAS/星語魔法學院雲端.gs 之後，把「網頁應用程式網址」貼在 url 的引號裡。
   留空＝本機預覽模式：帳號、訊息、公告、商品都只存在這個瀏覽器。
   ===================================================================== */
window.ZODIAC_CLOUD = {
  url: 'https://script.google.com/macros/s/AKfycbwHLQ4Fehg_ZfncftW52UHGmAPKC4tpR5IXRUmwAtgJvEJ04OGW8y3gND90jQQApfr1pg/exec',
  // Firebase 即時層（只讀公開的 /pub：世界王血量、活動版本、GM 廣播）。留空＝不用即時層，照舊輪詢 Apps Script。
  rtdb: 'https://astra-learning-academy-d267e-default-rtdb.asia-southeast1.firebasedatabase.app',
  // Firebase 網頁設定（公開資訊，不是密碼；之後改用 Firebase 登入時才會用到）
  firebase: { apiKey: 'AIzaSyAk80DQ642mw0g0h_Gq67bET9aQA76TI60', authDomain: 'astra-learning-academy-d267e.firebaseapp.com', projectId: 'astra-learning-academy-d267e', storageBucket: 'astra-learning-academy-d267e.firebasestorage.app', messagingSenderId: '221612698291', appId: '1:221612698291:web:b4f261131764a7df845ec6' },
  // App Check（reCAPTCHA v3 站台金鑰；Firebase 主控台 → App Check → 註冊應用程式拿到。留空＝不啟用）
  appCheck: ''
};
