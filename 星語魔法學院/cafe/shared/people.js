/* 客人：lv 幾級開始出現、w 出現比重、pat 耐心倍率、like 喜歡的料理分類（比較常點）。圖片在 assets.js 的 who。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.guest = {
    student: { name: '學生', lv: 1, w: 30, pat: 1.0, like: 'sweet' }, resident: { name: '居民', lv: 1, w: 30, pat: 1.15, like: 'bake' },
    adventurer: { name: '冒險者', lv: 2, w: 18, pat: 0.85, like: 'meal' }, professor: { name: '教授', lv: 4, w: 12, pat: 1.25, like: 'drink' },
    merchant: { name: '商人', lv: 6, w: 10, pat: 0.8, like: 'meal' }, noble: { name: '貴族', lv: 12, w: 6, pat: 0.75, like: 'sweet' },
    royal: { name: '皇家貴賓', lv: 25, w: 3, pat: 0.7, like: 'sweet' }, spirit: { name: '神秘星靈', lv: 40, w: 2, pat: 1.0, like: 'drink' }, guardian: { name: '星座守護者', lv: 60, w: 1, pat: 0.9, like: 'drink' }
  };
  /* 員工職業：lv 幾級能僱用、fee 介紹費、wage 每個營業日（20 分鐘）的薪水、can 會做的工作（越前面越優先，可以個別關掉） */
  C.job = {
    waiter: { name: '服務生', lv: 1, fee: 600, wage: 180, can: ['serve', 'clean'] }, cleaner: { name: '清潔員', lv: 1, fee: 500, wage: 150, can: ['clean', 'sweep'] },
    chef: { name: '廚師', lv: 2, fee: 900, wage: 240, can: ['stove', 'oven', 'tray', 'batch'] }, barista: { name: '咖啡師', lv: 2, fee: 900, wage: 240, can: ['bar', 'tray', 'batch'] },
    cashier: { name: '收銀員', lv: 3, fee: 700, wage: 170, can: ['pay', 'sweep'] }, manager: { name: '店長', lv: 6, fee: 2500, wage: 420, can: ['serve', 'pay', 'bar', 'stove', 'oven', 'clean', 'sweep', 'fill'] },
    stocker: { name: '補貨員', lv: 2, fee: 700, wage: 170, can: ['fill', 'sweep'], nw: 4 }
  };
  C.task = { serve: '送餐、點餐', clean: '清桌、洗碗、洗手間', sweep: '掃地', oven: '用烤爐', stove: '用爐台', bar: '調飲品', pay: '收銀', fill: '補貨', batch: '批量製作', tray: '成品上架' };
  C.staffName = ['小星', '月牙', '可可', '莓莓', '銀鈴', '棉花', '栗子', '薄荷', '阿波', '晨露', '小滿', '琥珀', '雲朵', '焦糖', '紫藤', '松果', '芝麻', '布丁', '流星', '楓糖', '小雨', '鈴蘭', '果凍', '暖暖'];
  C.staffName2 = ['麻糬', '小麥', '奶油', '花生', '豆豆', '小虎', '露露', '毛球', '丸子', '奶酪', '柚子', '小葵', '星塵', '夜羽', '鈴鐺', '小桃', '胡桃', '可頌', '杏仁', '糯米', '小柴', '綿綿', '咩咩', '鹿鹿', '圓圓', '小灰', '阿狼', '牛奶糖', '蘋果', '小草', '月見', '米香']; // 新員工的名字，不和上面重複
  C.crew = { waiter: '黑貓', cleaner: '小浣熊', chef: '小熊', barista: '水獺', cashier: '小松鼠', manager: '白狐', stocker: '柴犬', waiterb: '小綿羊', cleanerb: '小倉鼠', chefb: '小虎', baristab: '小鹿', cashierb: '小龍貓', managerb: '黑狼', stockerb: '小牛', waiterc: '綿羊女僕', baristac: '貓耳咖啡師', baristad: '藍貓飲料師', chefc: '兔耳甜點師', chefd: '松鼠烘焙師', chefe: '貓熊小廚師', stockerc: '柴犬送貨員' }; // 畫面上顯示是哪一位
  C.looks = { waiter: 2, barista: 3, chef: 4, stocker: 2 }; // 員工的 lk 最大到幾（規則 41）：0 原本那位、1＝b、2＝c、3＝d、4＝e；沒寫的職業只到 1
  C.staffName3 = ['可可豆', '草莓', '泡芙', '墨墨', '雪球', '藍藍', '小熊貓', '蜂蜜', '奶茶', '栗寶', '小湯圓', '芋圓', '波波', '蘇打', '麥穗', '小藍莓', '拿鐵', '桃桃', '阿柴', '橘子']; // 規則 41 新員工的名字，不和上面重複
  /* 18 種個性：care 在意的事（代號見 config.js 的 mind），good、bad 好事和壞事另外的倍率 */
  C.nature = {
    gourmet: { care: 'qy' }, worker: { care: 'fwpWQ' }, pupil: { care: '$Dd' }, lord: { care: 'drm', bad: 1.1 }, hero: { care: 'fkwWF' }, sweet: { care: 'qvF' }, collect: { care: 'vdF' }, shopper: { care: 'vikF' }, saver: { care: '$D' }, hygiene: { care: 'mnbhelaC' },
    enjoy: { care: 'Sd' }, family: { care: 'sTzmC' }, friends: { care: 'scrT' }, couple: { care: 'dS' }, tourist: { care: 'dvg' }, loyal: { care: 'r', good: 1.2, bad: 0.8 }, picky: { care: 'qm', good: 0.8, bad: 1.3 }, easy: { care: '', good: 1, bad: 0.5 }
  };
  C.fit = { student: 'pupil pupil sweet saver friends', resident: 'easy family hygiene saver shopper worker', adventurer: 'hero hero tourist gourmet', professor: 'picky enjoy collect hygiene', merchant: 'worker saver collect shopper', noble: 'lord enjoy gourmet couple', royal: 'lord lord picky gourmet', spirit: 'easy enjoy couple tourist', guardian: 'collect easy enjoy picky' };
  C.say = {
    good: ['太好喝了！', '下次還要來！', '這裡好漂亮！', '幸福的味道～'], ok: ['還不錯喔。', '謝謝招待。', '味道剛剛好。'], bad: ['等好久…', '我先走了。', '下次再來看看…'], sold: ['想吃的賣完了…']
  };
})(typeof window !== 'undefined' ? window : globalThis);
