/* 星語魔法咖啡館：全部數值。規則程式只讀這裡，不要在別的檔案寫死數字。
 * cafe/shared 裡的檔案不碰畫面：網頁、Node 測試、（第三階段的）Apps Script 共用。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {};
  C.cfg = {
    rules: 3,                     // 內容版本；新增家具或料理時加 1，並在新項目寫 nw: 這個數字（雲端還沒更新時，網頁會先藏起來）
    ver: 2,                       // 存檔版本；改存檔格式時加 1，並在 save.js 加遷移
    tick: 0.1,                    // 模擬一步幾秒
    start: { lv: 1, coin: 5000, W: 8, H: 8, slots: 30, rate: 3.5 },
    maxLv: 100, maxLand: 30,
    land: [ // 擴建：邊長、價格、需要的店鋪等級（從 start.W 開始，一次擴一階）
      [10, 3000, 2], [12, 7000, 4], [14, 14000, 7], [16, 25000, 10], [18, 42000, 14], [20, 66000, 19], [22, 98000, 25], [24, 140000, 32], [26, 195000, 40], [28, 265000, 50], [30, 350000, 60]
    ],
    expBase: 100, expPow: 1.65,   // 升級經驗＝floor(expBase × 等級 ^ expPow)
    expLv: 0.035,                  // 店鋪每高一級，同一道料理多得幾成經驗（後期才不會升不動）
    bag: [[40, 1500, 3], [50, 3500, 6], [60, 7000, 10], [80, 16000, 18], [100, 36000, 30]], // 背包擴充：格數、價格、需要的店鋪等級
    aid: { below: 60, coin: 300 }, // 學院補助：咖啡幣低於 below，而且什麼都做不出來時，每個營業日可以領一次
    daySec: 1200,                 // 一個營業日 20 分鐘
    stack: { ing: 50, fu: 20 },   // 背包一格最多幾個
    sell: 0.5,                    // 家具販售拿回幾成
    weight: { food: 0.35, speed: 0.30, decor: 0.20, clean: 0.15 }, // 滿意度
    quality: [                    // 料理品質：代號、名稱、售價倍率、滿意度得分、需要的熟練等級
      ['n', '普通', 1.00, 60, 0], ['f', '精緻', 1.10, 74, 0], ['g', '優良', 1.25, 86, 1], ['p', '完美', 1.50, 95, 3], ['m', '魔幻', 2.00, 100, 5]
    ],
    qOdds: [ // 熟練等級 0～5：各品質的機率（%）
      [80, 20, 0, 0, 0], [60, 30, 10, 0, 0], [42, 35, 23, 0, 0], [28, 34, 28, 10, 0], [18, 30, 32, 20, 0], [10, 24, 34, 26, 6]
    ],
    master: [0, 10, 30, 80, 200, 500], // 做過幾份升到熟練等級 0～5
    speed: { free: 10, span: 60 },     // 上菜比製作時間多 free 秒以內滿分，之後 span 秒扣到 0
    decor: { base: 20, perLv: 4 },     // 裝飾值達到 base＋perLv×等級 就是滿分
    clean: { table: 12, spot: 10, trash: 0.22 }, // 每張髒桌、每處髒汙扣幾分；客人離開留下髒汙的機率
    traffic: { perSeat: 0.72, lv: 0.01, lvMax: 1.6, rateMin: 0.6, rateMax: 1.4, maxPerMin: 40, wait: 4 }, // 每個座位每分鐘幾位客人；wait：最多幾位在店裡等座位
    guest: { speed: 2.3, think: [1.6, 3.2], eat: [11, 17], review: 1.4, patience: 75, seatPat: 0.6, payPat: 0.8 }, // 耐心秒數、等座位和等結帳的耐心比例
    worker: { speed: 3.1, cook: 0.9, take: 0.35, give: 0.4, pay: 0.9, clean: 1.3, sweep: 1.0, queue: 8 },
    rateStep: 0.06,               // 每則評價影響店鋪評價多少
    angry: 12,                    // 生氣離開時的滿意度
    autosave: 10, hiddenMax: 60,  // 每幾秒存檔；離開畫面超過幾秒就暫停
    keepLedger: 400, keepDays: 60, keepCal: 100, tz: 8, // 流水、營業日、日曆日各保留幾筆；報表用台灣時間
    /* 員工。職業的薪水、介紹費在 people.js 的 job */
    staff: {
      max: [[1, 2], [3, 3], [4, 4], [5, 5], [7, 7], [9, 8], [11, 9], [14, 11], [18, 13], [23, 15], [30, 17], [40, 19], [52, 22]], // [店鋪等級, 最多幾位]
      ability: [1, 5], speed: [0.88, 1.2],       // 應徵者的能力（整數）和腳程倍率範圍
      abWork: 0.07, lvWork: 0.04, lvWage: 0.06, abWage: 0.09, // 能力、等級每高 1：工作快幾成；薪水多幾成
      fine: 0.05,                                // 廚師和咖啡師的能力每 1 點，品質升一級的機率（不會超過熟練度的上限）
      maxLv: 20, expBase: 30, expPow: 1.4,       // 員工升級需要做幾件工作＝expBase × 等級 ^ expPow
      drain: 0.55, low: 18, wake: 75, rest: 2.2, // 每件工作扣體力；低於 low 去休息，回到 wake 再上工；休息每秒恢復
      mood: { start: 80, paid: 4, owe: -30, tired: -0.15, bonus: 25, boss: 2, slow: 0.8, fast: 1.1 }, // 準時發薪、欠薪、每次累到休息、發獎金、有店長時每天多加；心情 0 和 100 時的速度倍率
      bonus: 0.3,                                // 獎金是日薪的幾成；每位每個營業日一次
      boss: 1.06, bossLate: 5,                   // 店長在場時全體速度倍率；工作放著超過幾秒，店長才去補位
      think: 0.3, refresh: 200                   // 幾秒找一次工作；換一批應徵者的價格（每個營業日結束會免費換）
    },
    jam: { pay: 5, ready: 3, cook: 4, dirty: 3, hold: 8 }, // 塞車提示：排隊結帳、等上菜、等製作、髒桌超過幾個，而且持續 hold 秒才提醒
    auto: { keep: 20, min: 5, max: 60, every: 5 }, // 店長自動進貨：預設補到幾份、可調範圍、幾秒檢查一次
    off: { min: 300, max: 28800, rate: 0.4, cook: 7, serve: 6, pay: 9, self: 3, dirty: 0.7, tired: 0.8 }, // 離線：最少和最多算幾秒、淨收益倍率；每位員工每分鐘能煮、送、收幾份；沒有收銀員時每分鐘收幾份；沒有清潔員的產能；休息造成的折扣
    net: { every: 240, max: 900, wait: 45 }, // 雲端：每幾秒送一批、最多累積幾秒沒送出就暫停（要小於 GAS 的 CF_BANK）、等回應幾秒
    /* 商業街。say：評價只能選固定的句子 */
    street: {
      need: 5, me: 80, owner: 50, day: 5, lv: 5, age: 7,   // 幫忙：做幾件算一次、幫忙的人和店主各得多少、每天幾次有獎勵、雙方店鋪至少幾級、帳號至少建立幾天
      cut: 0.3, dine: 10,                                  // 買料理：店主分到幾成、每天最多買幾份
      gift: 3, giftMax: 10, giftGet: 5,                    // 送食材：每天送幾次、每次最多幾份、每天最多收到幾次
      fav: 50, say: ['很好吃，還想再來！', '店裡好漂亮', '老闆很用心', '氣氛很舒服', '員工很親切', '座位再多一點會更好', '菜單再豐富一點會更好', '打掃再乾淨一點會更好']
    },
    /* 競賽。大家的店、食材、客人都一樣；add 是在新店之外多擺的家具 */
    race: {
      max: 4, sec: [180, 300], late: 60, sat: 0.3, fail: 15,          // 人數上限、可選秒數、結束後最多等幾秒交成績、每位客人滿意度 1 分加幾分、失敗一單扣幾分
      coin: [200, 140, 100, 70], pts: [10, 6, 4, 2], day: 5, pair: 3, // 各名次的咖啡幣、週積分；每天幾場有獎勵、同一位對手每天幾場有獎勵
      kinds: {
        solo: { name: '小店快手', tip: '沒有員工，全部自己來', lv: 5, size: 8, boost: 1.9, crew: [], menu: ['cookie', 'milktea', 'cocoa', 'toast', 'honeytea'], add: [['table-round', 2, 7, 0], ['chair-wood', 1, 7, 0], ['chair-wood', 3, 7, 2]] },
        crew: { name: '午茶尖峰', tip: '有廚師和咖啡師，你負責送餐、收銀、清潔', lv: 12, size: 10, boost: 2, crew: ['chef', 'barista'], menu: ['cookie', 'milktea', 'cocoa', 'toast', 'latte', 'pudding'], add: [['oven', 0, 2, 0], ['bar', 6, 0, 1], ['table-round', 2, 8, 0], ['chair-wood', 1, 8, 0], ['chair-wood', 3, 8, 2], ['table-round', 8, 5, 0], ['chair-wood', 8, 4, 1], ['chair-wood', 8, 6, 3], ['table-round', 6, 8, 0], ['chair-wood', 5, 8, 0], ['chair-wood', 7, 8, 2]] }
      }
    },
    /* 合作經營：2～4 人一起顧店主的店。jobs 件工作換一次 coin；同一間店每天一次、每人每天最多 day 次；buy：合夥人每個營業日可以用店裡多少咖啡幣進貨 */
    coop: { jobs: 20, coin: 150, day: 3, stay: 180, buy: 1500, hold: 120, away: 8, keep: 200, snap: 3000, logs: 400, roles: { host: '店主', mate: '合夥人', staff: '員工', guest: '訪客' } }, // stay：至少待幾秒才有獎勵；hold：店主斷線保留幾秒；away：合作的人斷線幾秒後先離開店面；keep：最多記幾個人；snap、logs：幾步或幾個動作後重發一次整間店
    /* 排行榜：每週營業額和競賽積分的前 10 名有獎勵 */
    rank: { top: 50, coin: [1000, 700, 500, 300, 300, 300, 300, 300, 300, 300], rev: 3 }, // rev：商業街至少幾則評價才上榜
    event: { inc: 3, exp: 3, guest: 2, goals: 5, coin: 5000 }, // 活動倍率、目標數、每個目標獎勵的上限
    nameMax: 12
  };
  C.need = function (lv) { return lv >= C.cfg.maxLv ? 0 : Math.floor(C.cfg.expBase * Math.pow(lv, C.cfg.expPow)); };
  /* 新手任務：k 對應 S.tot 的累計數字 */
  C.quests = [
    { id: 'q1', t: '招待 3 位客人', k: 'sold', n: 3, coin: 100 },
    { id: 'q2', t: '清理 5 次桌子或地板', k: 'clean', n: 5, coin: 100 },
    { id: 'q3', t: '擺放 3 件新家具', k: 'place', n: 3, coin: 200 },
    { id: 'q4', t: '做出 1 份優良以上的料理', k: 'fine', n: 1, coin: 200 },
    { id: 'q5', t: '完成 1 個營業日', k: 'days', n: 1, coin: 300 },
    { id: 'q6', t: '僱用第 1 位員工', k: 'hire', n: 1, coin: 400 },
    { id: 'q7', t: '員工完成 50 件工作', k: 'help', n: 50, coin: 500 },
    { id: 'q8', t: '招待 200 位客人', k: 'sold', n: 200, coin: 1000 },
    { id: 'q9', t: '到商業街幫忙別人的店 1 次', k: 'mate', n: 1, coin: 500 }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
