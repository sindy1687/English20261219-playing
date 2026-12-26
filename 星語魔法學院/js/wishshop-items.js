/* =====================================================================
   星願商店・商品清單
   ---------------------------------------------------------------------
   ■ 上架：在 items 裡加一行；下架：刪掉那一行，或把 on 改成 false
   ■ 改完存檔，重新整理網頁就會生效
   ■ 之後改用 Google 試算表（GAS）：把網址填進 url，商品就會改從試算表讀取
     （試算表讀不到時，會自動用這個檔案裡的清單）

   每個商品的欄位：
     tab    分頁名稱。寫新的名稱就會自動多一個分頁（例如 '節日限定'）
            「特價」分頁：商品超過 dealCount 個時，每天隨機輪替顯示
     item   道具代碼或中文名稱（見最下面的代碼表），星願券寫 'tix'
     n      一次買到幾個（不寫＝1）
     price  價格
     cur    'coin' 星光幣、'gem' 星鑽（也可以寫中文「星光幣」「星鑽」）
     was    原價（有寫就會顯示折扣標籤，可不寫）
     limit  限購週期：'day' 每天、'week' 每週、'once' 永久只能買一次（不寫＝不限）
     max    每個週期可以買幾次（有寫 limit 才有用，不寫＝1）
     tag    角標文字，例如 '熱賣'、'新品'、'限定'（可不寫）
     start  開始販售日期，例如 '2026-12-24'（可不寫）
     end    最後販售日期，例如 '2026-12-31'（可不寫）
     on     false＝暫時下架（不寫＝上架）
   ===================================================================== */
window.WISH_SHOP = {
  url: '',        // Google Apps Script 網頁應用程式網址（留空＝只用這個檔案）
  dealCount: 3,   // 「特價」分頁每天顯示幾個

  items: [
    // ---------- 特價（每天輪替 3 個，每天限購 1 次） ----------
    { tab: '特價', item: 'exp_m',      n: 2, price: 1200, cur: 'coin', was: 2000, limit: 'day' },
    { tab: '特價', item: 'exp_l',      n: 1, price: 2100, cur: 'coin', was: 3500, limit: 'day' },
    { tab: '特價', item: 'enh',        n: 2, price: 960,  cur: 'coin', was: 1600, limit: 'day' },
    { tab: '特價', item: 'star_s',     n: 1, price: 900,  cur: 'coin', was: 1500, limit: 'day' },
    { tab: '特價', item: 'star_l',     n: 1, price: 3000, cur: 'coin', was: 5000, limit: 'day' },
    { tab: '特價', item: 'wq_feather', n: 3, price: 360,  cur: 'coin', was: 600,  limit: 'day' },
    { tab: '特價', item: 'wq_charm',   n: 2, price: 360,  cur: 'coin', was: 600,  limit: 'day' },
    { tab: '特價', item: 'wq_potion',  n: 3, price: 360,  cur: 'coin', was: 600,  limit: 'day' },
    { tab: '特價', item: 'exp_s',      n: 5, price: 900,  cur: 'coin', was: 1500, limit: 'day' },

    // ---------- 道具（星光幣，不限購） ----------
    { tab: '道具', item: 'exp_s',        n: 1, price: 300,  cur: 'coin' },
    { tab: '道具', item: 'exp_m',        n: 1, price: 1000, cur: 'coin', tag: '熱賣' },
    { tab: '道具', item: 'exp_l',        n: 1, price: 3500, cur: 'coin' },
    { tab: '道具', item: 'enh',          n: 1, price: 800,  cur: 'coin' },
    { tab: '道具', item: 'star_s',       n: 1, price: 1500, cur: 'coin' },
    { tab: '道具', item: 'wq_potion',    n: 1, price: 200,  cur: 'coin' },
    { tab: '道具', item: 'wq_feather',   n: 1, price: 200,  cur: 'coin' },
    { tab: '道具', item: 'wq_hourglass', n: 1, price: 250,  cur: 'coin' },
    { tab: '道具', item: 'wq_charm',     n: 1, price: 300,  cur: 'coin' },

    // ---------- 星願券 ----------
    { tab: '星願券', item: 'tix', n: 1,  price: 2000, cur: 'coin', limit: 'week', max: 5 },
    { tab: '星願券', item: 'tix', n: 10, price: 450,  cur: 'gem',  was: 500, tag: '九折' },

    // ---------- 星鑽 ----------
    { tab: '星鑽', item: 'rename', n: 1, price: 500, cur: 'gem' },
    { tab: '星鑽', item: 'star_l', n: 1, price: 400, cur: 'gem' },
    { tab: '星鑽', item: 'exp_l',  n: 3, price: 300, cur: 'gem' },
    { tab: '星鑽', item: 'evo_l',  n: 1, price: 600, cur: 'gem', limit: 'week', max: 2 },

    // ---------- 元素素材（元素族進化專用） ----------
    // 元素石：金幣購買・每日限購 3 次（試煉也會掉）
    { tab: '元素素材', item: 'es_fire',  n: 1, price: 600, cur: 'coin', limit: 'day', max: 3 },
    { tab: '元素素材', item: 'es_water', n: 1, price: 600, cur: 'coin', limit: 'day', max: 3 },
    { tab: '元素素材', item: 'es_wood',  n: 1, price: 600, cur: 'coin', limit: 'day', max: 3 },
    { tab: '元素素材', item: 'es_light', n: 1, price: 600, cur: 'coin', limit: 'day', max: 3 },
    { tab: '元素素材', item: 'es_dark',  n: 1, price: 600, cur: 'coin', limit: 'day', max: 3 },
    // 元素之心：星鑽購買・每週限購 1 次（高階素材）
    { tab: '元素素材', item: 'eh_fire',  n: 1, price: 300, cur: 'gem', limit: 'week', max: 1, tag: '稀有' },
    { tab: '元素素材', item: 'eh_water', n: 1, price: 300, cur: 'gem', limit: 'week', max: 1, tag: '稀有' },
    { tab: '元素素材', item: 'eh_wood',  n: 1, price: 300, cur: 'gem', limit: 'week', max: 1, tag: '稀有' },
    { tab: '元素素材', item: 'eh_light', n: 1, price: 300, cur: 'gem', limit: 'week', max: 1, tag: '稀有' },
    { tab: '元素素材', item: 'eh_dark',  n: 1, price: 300, cur: 'gem', limit: 'week', max: 1, tag: '稀有' }
  ],

  /* 學習兌換所：在單字冒險達成目標就能領星鑽
     key：stars 累積星星、ok 累積答對題數、best 最高連擊、cleared 通過關卡數
     steps：[[門檻, 星鑽], ...] 依序領取 */
  goals: [
    { key: 'stars',   name: '單字冒險累積星星', icon: '⭐', steps: [[10, 50], [30, 100], [60, 150], [120, 250], [216, 500]] },
    { key: 'ok',      name: '累積答對題數',     icon: '✅', steps: [[50, 50], [200, 100], [500, 200], [1000, 300], [2000, 500]] },
    { key: 'best',    name: '最高連擊',         icon: '🔥', steps: [[10, 30], [20, 60], [40, 100], [60, 150]] },
    { key: 'cleared', name: '通過關卡數',       icon: '🏰', steps: [[5, 30], [15, 80], [30, 150], [50, 250], [72, 500]] }
  ]
};

/* 道具代碼表（item 欄位可以寫代碼，也可以寫中文名稱）
   tix 星願券
   exp_s 經驗書（小）    exp_m 經驗書（中）      exp_l 經驗書（大）
   enh 強化素材          lim 限定強化素材
   star_s 升星道具（小） star_l 升星道具（大）
   evo 進化素材          evo_l 進化素材（大）
   mat_fire 火焰之羽     mat_water 海靈晶        mat_wood 碧靈花
   mat_light 星晶石      mat_dark 月影之珠
   wq_potion 回復藥水    wq_feather 提示羽毛     wq_hourglass 時光沙漏    wq_charm 守護護符
   es_fire 火焰元素石    es_water 潮汐元素石     es_wood 森林元素石       es_light 星光元素石   es_dark 暗月元素石
   eh_fire 炎獄之心      eh_water 深海之心       eh_wood 蒼森之心         eh_light 聖光之心     eh_dark 混沌之心
   rename 改名卡
*/
