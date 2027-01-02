/* 商品、貨架、倉庫、批量烘焙、自助購物、補貨。
 * 四種庫存分開放，同一件商品同一時間只會在其中一處：
 *   原料倉庫  S.bag.ing（原本的背包）　成品倉庫  S.shop.goods[商品]＝[數量, 總成本]
 *   貨架      S.shop.shelf[家具編號].on[格位]＝[商品, 成本, 流水號]，空的是 0　　購物籃  客人的 g.buy.cart
 * S.shop 是第一次擺貨架時才建立的，所以舊存檔不用升級。整間店在同一個步伐裡依序計算，最後一件商品只會被一位客人拿走。
 * 逛貨架的客人 st：enter 進店 → pick 想要買什麼 → walk 走向貨架 → take 拿取 → want 等補貨 → pay 結帳（沿用原本的收銀）→ review → hold 等座位 / seat、eat 內用 → leave。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.shop, E = C.econ, R = C.grid, M = C.sim, X = M.kit; function no(S, t, k) { return C.sw.off(S, t, k); } function sold(S, it, k) { return C.sw.sold(S, it, k); } // 商品開關（在這個檔案最後面）
  function shut(S, id) { return C.rset.shut(S, id); } function canGet(S, it, k, g) { return sold(S, it, k) && C.rset.lets(S, it, k, g); } // shut：只給員工的備貨櫃；canGet：客人可以從這座拿這個商品（規則 34）
  C.goodsType = { cake: '蛋糕甜點', bread: '麵包餅乾', drink: '瓶裝飲料', snack: '小型商品', daily: '生活用品', gift: '禮盒', fresh: '生鮮蔬果', cold: '冷藏生鮮', flower: '花卉植物', magic: '魔法道具', hot: '熟食' };
  /* 向供應商進貨的商品：price 建議售價、cost 進貨價。圖片是 cafe/img/gd-<代號>.webp */
  C.goods = {
    teabag: { name: '香草茶包', type: 'snack', lv: 1, price: 36, cost: 21 }, lavender: { name: '薰衣草束', type: 'snack', lv: 1, price: 48, cost: 28 }, honeypot: { name: '蜂蜜罐', type: 'snack', lv: 2, price: 66, cost: 39 },
    jam: { name: '莓果果醬', type: 'snack', lv: 4, price: 88, cost: 52 }, notebook: { name: '香草手帳', type: 'snack', lv: 6, price: 128, cost: 77 }, charm: { name: '愛心吊飾', type: 'snack', lv: 9, price: 168, cost: 101 },
    milkbox: { name: '盒裝鮮奶', type: 'drink', lv: 1, price: 34, cost: 20 }, starwater: { name: '星露泉水', type: 'drink', lv: 2, price: 46, cost: 27 }, applefizz: { name: '青蘋果汽水', type: 'drink', lv: 5, price: 74, cost: 43 },
    giftcloth: { name: '布包禮盒', type: 'gift', lv: 5, price: 180, cost: 108 }, giftsweet: { name: '花漾點心禮盒', type: 'gift', lv: 10, price: 290, cost: 174 }, giftchest: { name: '星語寶盒', type: 'gift', lv: 18, price: 460, cost: 276 },
    /* 生鮮：keep＝進貨那天算起可以賣幾個營業日，過期會丟掉並算進浪費；img＝用食材的圖（in-<代號>.webp） */
    f_berry: { name: '晨摘莓果', type: 'fresh', lv: 20, price: 190, cost: 112, keep: 2, img: 'berry', nw: 5 }, f_orange: { name: '陽光柳橙', type: 'fresh', lv: 20, price: 150, cost: 92, keep: 3, img: 'orange', nw: 5 }, f_lemon: { name: '香檸檬', type: 'fresh', lv: 21, price: 160, cost: 98, keep: 4, img: 'lemon', nw: 5 },
    f_veg: { name: '田園鮮蔬', type: 'fresh', lv: 22, price: 210, cost: 124, keep: 2, img: 'veg', nw: 5 }, f_mush: { name: '森林菇籃', type: 'fresh', lv: 24, price: 250, cost: 148, keep: 3, img: 'mush', nw: 5 }, f_egg: { name: '牧場雞蛋', type: 'cold', lv: 20, price: 170, cost: 104, keep: 4, img: 'egg', nw: 5 },
    f_meat: { name: '鮮切肉品', type: 'cold', lv: 23, price: 320, cost: 188, keep: 2, img: 'meat', nw: 5 }, f_fish: { name: '溪流鮮魚', type: 'cold', lv: 25, price: 360, cost: 210, keep: 2, img: 'fish', nw: 5 },
    /* 杯麵 */
    n_miso: { name: '星空味噌杯麵', type: 'snack', lv: 8, price: 150, cost: 90, nw: 6 }, n_mush: { name: '森林菇菇杯麵', type: 'snack', lv: 12, price: 175, cost: 105, nw: 6 }, n_sea: { name: '月光海鮮杯麵', type: 'snack', lv: 16, price: 200, cost: 120, nw: 6 },
    n_chili: { name: '紅椒龍辣杯麵', type: 'snack', lv: 21, price: 225, cost: 135, nw: 6 }, n_curry: { name: '貓貓咖哩杯麵', type: 'snack', lv: 25, price: 245, cost: 147, nw: 6 }, n_cheese: { name: '貓頭鷹起司杯麵', type: 'snack', lv: 29, price: 265, cost: 159, nw: 6 },
    /* 瓶裝飲料 */
    d_star: { name: '藍星汽水', type: 'drink', lv: 8, price: 105, cost: 63, nw: 6 }, d_petal: { name: '花瓣汽水', type: 'drink', lv: 11, price: 125, cost: 75, nw: 6 }, d_herb: { name: '青草茶', type: 'drink', lv: 14, price: 145, cost: 87, nw: 6 },
    d_orange: { name: '陽光柳橙汁', type: 'drink', lv: 18, price: 170, cost: 102, nw: 6 }, d_grape: { name: '夜空葡萄汁', type: 'drink', lv: 24, price: 210, cost: 126, nw: 6 }, d_milk: { name: '月光奶茶', type: 'drink', lv: 30, price: 250, cost: 150, nw: 6 },
    /* 麵包、蛋糕、瓶裝飲料（進貨） */
    b_loaf: { name: '鮮奶吐司條', type: 'bread', lv: 3, price: 52, cost: 31, nw: 11 }, b_bun: { name: '奶油餐包', type: 'bread', lv: 5, price: 70, cost: 42, nw: 11 }, b_baguette: { name: '法國長棍', type: 'bread', lv: 7, price: 92, cost: 55, nw: 11 }, b_donut: { name: '草莓甜甜圈', type: 'bread', lv: 9, price: 112, cost: 67, nw: 11 }, b_choco: { name: '巧克力甜甜圈', type: 'bread', lv: 11, price: 126, cost: 76, nw: 11 }, b_roll: { name: '肉桂捲', type: 'bread', lv: 14, price: 145, cost: 87, nw: 11 }, b_muffin: { name: '藍莓馬芬', type: 'bread', lv: 17, price: 162, cost: 97, nw: 11 }, b_pain: { name: '巧克力可頌', type: 'bread', lv: 20, price: 182, cost: 109, nw: 11 }, b_star: { name: '星星麵包', type: 'bread', lv: 26, price: 222, cost: 133, nw: 11 },
    c_choco: { name: '巧克力蛋糕', type: 'cake', lv: 6, price: 105, cost: 63, nw: 11 }, c_matcha: { name: '抹茶栗子蛋糕', type: 'cake', lv: 10, price: 140, cost: 84, nw: 11 }, c_eclair: { name: '閃電泡芙', type: 'cake', lv: 13, price: 155, cost: 93, nw: 11 }, c_blue: { name: '藍莓起司蛋糕', type: 'cake', lv: 17, price: 185, cost: 111, nw: 11 }, c_crepe: { name: '彩虹千層', type: 'cake', lv: 23, price: 225, cost: 135, nw: 11 }, c_mousse: { name: '紫星慕斯', type: 'cake', lv: 31, price: 280, cost: 168, nw: 11 },
    d_lemon: { name: '蜂蜜檸檬飲', type: 'drink', lv: 4, price: 60, cost: 36, nw: 11 }, d_berry: { name: '草莓牛奶', type: 'drink', lv: 7, price: 90, cost: 54, nw: 11 }, d_coffee: { name: '冰拿鐵', type: 'drink', lv: 13, price: 138, cost: 83, nw: 11 }, d_night: { name: '紫夜汽水', type: 'drink', lv: 20, price: 182, cost: 109, nw: 11 }, d_moon: { name: '月夜藍莓飲', type: 'drink', lv: 27, price: 230, cost: 138, nw: 11 }, d_angel: { name: '彩虹天使飲', type: 'drink', lv: 34, price: 275, cost: 165, nw: 11 },
    /* 規則 13：零食、乾貨、禮盒、水果、蔬菜、香草花材、冷藏。圖由 tools/建立咖啡館進貨商品圖.cjs 切出來 */
    s_chips: { name: '月光洋芋片', type: 'snack', lv: 10, price: 155, cost: 93, nw: 13 }, s_gummy: { name: '草莓軟糖', type: 'snack', lv: 11, price: 170, cost: 102, nw: 13 }, s_cereal: { name: '星星玉米片', type: 'snack', lv: 12, price: 175, cost: 105, nw: 13 },
    s_candy: { name: '星星水果糖', type: 'snack', lv: 15, price: 195, cost: 117, nw: 13 }, s_bar: { name: '月亮巧克力磚', type: 'snack', lv: 17, price: 205, cost: 123, nw: 13 }, s_blue: { name: '藍莓果醬', type: 'snack', lv: 19, price: 215, cost: 129, nw: 13 },
    s_tea: { name: '星葉茶罐', type: 'snack', lv: 30, price: 270, cost: 162, nw: 13 }, s_beans: { name: '星月咖啡豆', type: 'snack', lv: 38, price: 340, cost: 204, nw: 13 }, r_flour: { name: '麥粉袋', type: 'snack', lv: 10, price: 160, cost: 96, nw: 13 },
    r_salt: { name: '海鹽罐', type: 'snack', lv: 11, price: 165, cost: 99, nw: 13 }, r_brown: { name: '紅糖袋', type: 'snack', lv: 13, price: 180, cost: 108, nw: 13 }, r_peanut: { name: '花生', type: 'snack', lv: 14, price: 190, cost: 114, nw: 13 },
    r_bean: { name: '紅豆', type: 'snack', lv: 15, price: 195, cost: 117, nw: 13 }, r_sugar: { name: '砂糖罐', type: 'snack', lv: 16, price: 200, cost: 120, nw: 13 }, r_green: { name: '綠茶葉', type: 'snack', lv: 18, price: 210, cost: 126, nw: 13 },
    r_almond: { name: '杏仁', type: 'snack', lv: 19, price: 215, cost: 129, nw: 13 }, r_maple: { name: '楓糖漿', type: 'snack', lv: 22, price: 230, cost: 138, nw: 13 }, r_hazel: { name: '榛果', type: 'snack', lv: 23, price: 235, cost: 141, nw: 13 },
    r_cinna: { name: '肉桂棒', type: 'snack', lv: 26, price: 250, cost: 150, nw: 13 }, r_matcha: { name: '抹茶粉', type: 'snack', lv: 28, price: 260, cost: 156, nw: 13 }, r_vanil: { name: '香草莢', type: 'snack', lv: 31, price: 280, cost: 168, nw: 13 },
    r_extract: { name: '香草精', type: 'snack', lv: 34, price: 305, cost: 183, nw: 13 },
    x_cookie: { name: '手工餅乾盒', type: 'gift', lv: 10, price: 260, cost: 156, nw: 13 }, x_star: { name: '星形禮盒', type: 'gift', lv: 12, price: 290, cost: 174, nw: 13 }, x_lav: { name: '薰衣草花罐', type: 'gift', lv: 13, price: 300, cost: 180, nw: 13 },
    x_maca: { name: '馬卡龍禮盒', type: 'gift', lv: 16, price: 340, cost: 204, nw: 13 }, x_choc: { name: '巧克力禮盒', type: 'gift', lv: 20, price: 380, cost: 228, nw: 13 }, x_tin: { name: '星空圓罐', type: 'gift', lv: 22, price: 360, cost: 216, nw: 13 },
    x_card: { name: '月花禮盒', type: 'gift', lv: 26, price: 400, cost: 240, nw: 13 }, x_night: { name: '星空禮盒', type: 'gift', lv: 30, price: 430, cost: 258, nw: 13 }, x_cups: { name: '星月對杯', type: 'gift', lv: 38, price: 510, cost: 306, nw: 13 },
    x_hamper: { name: '星語禮籃', type: 'gift', lv: 46, price: 610, cost: 366, nw: 13 },
    f_banana: { name: '香蕉', type: 'fresh', lv: 20, price: 150, cost: 90, keep: 3, nw: 13 }, f_red: { name: '紅蘋果', type: 'fresh', lv: 20, price: 155, cost: 93, keep: 4, nw: 13 }, f_green: { name: '青蘋果', type: 'fresh', lv: 21, price: 160, cost: 96, keep: 4, nw: 13 },
    f_pear: { name: '西洋梨', type: 'fresh', lv: 21, price: 165, cost: 99, keep: 3, nw: 13 }, f_kiwi: { name: '奇異果', type: 'fresh', lv: 22, price: 180, cost: 108, keep: 3, nw: 13 }, f_straw: { name: '草莓', type: 'fresh', lv: 22, price: 185, cost: 111, keep: 2, nw: 13 },
    f_peach: { name: '水蜜桃', type: 'fresh', lv: 23, price: 200, cost: 120, keep: 2, nw: 13 }, f_grape: { name: '葡萄', type: 'fresh', lv: 24, price: 215, cost: 129, keep: 2, nw: 13 }, f_blue: { name: '藍莓', type: 'fresh', lv: 25, price: 225, cost: 135, keep: 2, nw: 13 },
    f_melon: { name: '西瓜', type: 'fresh', lv: 26, price: 235, cost: 141, keep: 3, nw: 13 }, f_cherry: { name: '櫻桃', type: 'fresh', lv: 27, price: 245, cost: 147, keep: 2, nw: 13 }, f_pine: { name: '鳳梨', type: 'fresh', lv: 28, price: 250, cost: 150, keep: 3, nw: 13 },
    f_coco: { name: '椰子', type: 'fresh', lv: 30, price: 265, cost: 159, keep: 4, nw: 13 }, f_mango: { name: '芒果', type: 'fresh', lv: 32, price: 285, cost: 171, keep: 2, nw: 13 }, v_potato: { name: '馬鈴薯', type: 'fresh', lv: 20, price: 150, cost: 90, keep: 4, nw: 13 },
    v_carrot: { name: '紅蘿蔔', type: 'fresh', lv: 20, price: 155, cost: 93, keep: 4, nw: 13 }, v_onion: { name: '洋蔥', type: 'fresh', lv: 21, price: 160, cost: 96, keep: 4, nw: 13 }, v_lettuce: { name: '萵苣', type: 'fresh', lv: 21, price: 165, cost: 99, keep: 2, nw: 13 },
    v_tomato: { name: '番茄', type: 'fresh', lv: 22, price: 175, cost: 105, keep: 3, nw: 13 }, v_garlic: { name: '大蒜', type: 'fresh', lv: 23, price: 185, cost: 111, keep: 4, nw: 13 }, v_corn: { name: '玉米', type: 'fresh', lv: 23, price: 190, cost: 114, keep: 3, nw: 13 },
    v_broc: { name: '花椰菜', type: 'fresh', lv: 24, price: 210, cost: 126, keep: 3, nw: 13 }, v_pumpkin: { name: '南瓜', type: 'fresh', lv: 26, price: 235, cost: 141, keep: 4, nw: 13 }, e_mint: { name: '薄荷', type: 'fresh', lv: 22, price: 180, cost: 108, keep: 2, nw: 13 },
    e_basil: { name: '羅勒', type: 'fresh', lv: 23, price: 190, cost: 114, keep: 2, nw: 13 }, e_rosem: { name: '迷迭香', type: 'fresh', lv: 24, price: 205, cost: 123, keep: 3, nw: 13 }, e_cham: { name: '洋甘菊', type: 'fresh', lv: 26, price: 230, cost: 138, keep: 3, nw: 13 },
    e_violet: { name: '紫羅蘭', type: 'fresh', lv: 28, price: 250, cost: 150, keep: 2, nw: 13 }, e_rose: { name: '食用玫瑰', type: 'fresh', lv: 30, price: 270, cost: 162, keep: 2, nw: 13 }, e_pea: { name: '蝶豆花', type: 'fresh', lv: 33, price: 290, cost: 174, keep: 3, nw: 13 },
    o_butter: { name: '奶油', type: 'cold', lv: 20, price: 180, cost: 108, keep: 4, nw: 13 }, o_cream: { name: '鮮奶油', type: 'cold', lv: 22, price: 230, cost: 138, keep: 3, nw: 13 }, o_cheese: { name: '起司', type: 'cold', lv: 24, price: 300, cost: 180, keep: 4, nw: 13 },
    /* 食材雜貨 */
    g_rice: { name: '月光白米', type: 'snack', lv: 20, price: 190, cost: 114, nw: 6 }, g_tea: { name: '高山茶葉', type: 'snack', lv: 22, price: 210, cost: 126, nw: 6 }, g_honey: { name: '琥珀花蜜', type: 'snack', lv: 24, price: 230, cost: 138, nw: 6 },
    g_nut: { name: '森林栗子', type: 'snack', lv: 26, price: 250, cost: 150, nw: 6 }, g_cocoa: { name: '可可粉', type: 'snack', lv: 32, price: 290, cost: 174, nw: 6 }, g_coffee: { name: '莊園咖啡豆', type: 'snack', lv: 40, price: 360, cost: 216, nw: 6 },
    /* 生活用品 */
    h_soap: { name: '彩虹香皂', type: 'snack', lv: 13, price: 180, cost: 108, nw: 6 }, h_towel: { name: '緞帶毛巾', type: 'gift', lv: 19, price: 300, cost: 180, nw: 6 }, h_candle: { name: '星光蠟燭', type: 'gift', lv: 23, price: 330, cost: 198, nw: 6 },
    h_book: { name: '星語筆記本', type: 'gift', lv: 28, price: 390, cost: 234, nw: 6 }, h_pen: { name: '羽毛筆組', type: 'gift', lv: 36, price: 480, cost: 288, nw: 6 }, h_mug: { name: '貓咪馬克杯', type: 'gift', lv: 45, price: 580, cost: 348, nw: 6 },
    g_moon: { name: '月露珠', type: 'gift', lv: 50, price: 680, cost: 408, img: 'moon', nw: 6 },
    /* 雜貨（規則 43）：生活用品；k_ 是整包的清潔用品，sup＝和店內自己用的哪一種可以互相搬（H.move） */
    q_rag: { name: '抹布組', type: 'daily', lv: 3, price: 56, cost: 34, nw: 43 }, q_brush: { name: '木柄刷', type: 'daily', lv: 4, price: 64, cost: 38, nw: 43 }, q_bucket: { name: '水桶', type: 'daily', lv: 6, price: 98, cost: 59, nw: 43 }, q_broom: { name: '掃把畚箕組', type: 'daily', lv: 8, price: 145, cost: 87, nw: 43 }, q_basket: { name: '藤編收納籃', type: 'daily', lv: 11, price: 168, cost: 101, nw: 43 }, q_hanger: { name: '木衣架組', type: 'daily', lv: 12, price: 175, cost: 105, nw: 43 },
    q_umbrella: { name: '紫色雨傘', type: 'daily', lv: 14, price: 190, cost: 114, nw: 43 }, q_box: { name: '布面收納盒', type: 'daily', lv: 16, price: 202, cost: 121, nw: 43 }, q_pan: { name: '平底鍋', type: 'daily', lv: 18, price: 212, cost: 127, nw: 43 }, q_can: { name: '澆水壺', type: 'daily', lv: 21, price: 226, cost: 136, nw: 43 }, q_clock: { name: '雙鈴鬧鐘', type: 'daily', lv: 24, price: 240, cost: 144, nw: 43 }, q_pillow: { name: '星星抱枕', type: 'daily', lv: 28, price: 262, cost: 157, nw: 43 },
    k_tp: { name: '衛生紙（20 份）', type: 'daily', lv: 2, price: 34, cost: 20, sup: 'tp', nw: 43 }, k_soap: { name: '洗手乳（20 份）', type: 'daily', lv: 2, price: 34, cost: 20, sup: 'soap', nw: 43 }, k_det: { name: '清潔劑（10 份）', type: 'daily', lv: 3, price: 50, cost: 30, sup: 'det', nw: 43 }, k_aroma: { name: '芳香劑（5 份）', type: 'daily', lv: 5, price: 67, cost: 40, sup: 'aroma', nw: 43 }, k_bag: { name: '垃圾袋（10 份）', type: 'daily', lv: 6, price: 84, cost: 50, sup: 'bag', nw: 43 },
    /* 花店：切花有 keep，和生鮮一樣會過期；盆栽不會 */
    p_sprout: { name: '星苗小盆栽', type: 'flower', lv: 35, price: 260, cost: 156, nw: 7 }, p_daisy: { name: '雛菊花束', type: 'flower', lv: 35, price: 280, cost: 165, keep: 3, nw: 7 }, p_sun: { name: '向日葵花束', type: 'flower', lv: 36, price: 320, cost: 188, keep: 3, nw: 7 },
    p_rose: { name: '玫瑰花束', type: 'flower', lv: 38, price: 380, cost: 222, keep: 2, nw: 7 }, p_leaf: { name: '森語綠葉盆栽', type: 'flower', lv: 40, price: 400, cost: 240, nw: 7 }, p_pot: { name: '粉彩花盆', type: 'flower', lv: 42, price: 460, cost: 276, nw: 7 },
    p_tulip: { name: '虹彩鬱金香花束', type: 'flower', lv: 44, price: 520, cost: 305, keep: 2, nw: 7 }, p_lily: { name: '月牙百合花束', type: 'flower', lv: 48, price: 640, cost: 376, keep: 3, nw: 7 },
    /* 魔法道具：只是商品，沒有能力 */
    m_blue: { name: '藍月藥水', type: 'magic', lv: 35, price: 320, cost: 192, nw: 7 }, m_dust: { name: '星塵罐', type: 'magic', lv: 36, price: 360, cost: 216, nw: 7 }, m_scroll: { name: '魔法卷軸', type: 'magic', lv: 38, price: 420, cost: 252, nw: 7 },
    m_card: { name: '森林魔法牌', type: 'magic', lv: 40, price: 480, cost: 288, nw: 7 }, m_key: { name: '古銅星鑰', type: 'magic', lv: 42, price: 540, cost: 324, nw: 7 }, m_gem: { name: '紫晶簇', type: 'magic', lv: 45, price: 620, cost: 372, nw: 7 },
    m_star: { name: '星光藥水', type: 'magic', lv: 48, price: 720, cost: 432, nw: 7 }, m_lamp: { name: '月亮夜燈', type: 'magic', lv: 50, price: 860, cost: 516, nw: 7 }
  };
  /* 自己做的商品：代號、名稱、售價、圖片都和料理相同 */
  var MAKE = { cake: ['pudding', 'tart', 'shortcake', 'chestcake', 'macaron', 'parfait', 'cloudpudding', 'flowercake', 'nightcake'], bread: ['cookie', 'toast', 'croissant'], drink: ['lemonade', 'bubbletea', 'orangejuice', 'berryfizz', 'yogurt', 'starfizz', 'smoothie', 'moonpotion', 'nectar'] };
  Object.keys(MAKE).forEach(function (t) { MAKE[t].forEach(function (k) { var d = C.dish[k]; C.goods[k] = { name: d.name, type: t, lv: d.lv, price: d.price, dish: 1 }; }); });
  var MORE = { cake: ['choccake', 'matchacake', 'cheesecake', 'hazeleclair', 'crepecake', 'violetmousse'], bread: ['butterbun', 'berrydonut', 'garlicbread', 'chocdonut', 'cinnaroll', 'bluemuffin', 'chocpain', 'maplestar'] }; // 規則 28：其他甜點和麵包也可以放進櫃子
  Object.keys(MORE).forEach(function (t) { MORE[t].forEach(function (k) { var d = C.dish[k]; C.goods[k] = { name: d.name, type: t, lv: d.lv, price: d.price, dish: 1, nw: 28 }; }); });
  ['riceball', 'hamtoast', 'cornsoup', 'moonsand', 'pumpkin', 'gratin', 'skewer', 'drumstick'].forEach(function (k) { var d = C.dish[k]; C.goods[k] = { name: d.name, type: 'hot', lv: d.lv, price: d.price, dish: 1, keep: 2, nw: 35 }; }); // 規則 35：熟食，只能放保溫櫃；做好那天算起賣 2 個營業日
  /* 規則 42：點餐菜單上的料理全部都可以放進櫃子。麵包、餅乾放麵包架和一般貨架，甜點放蛋糕櫃，飲料放飲料櫃，熱食放保溫櫃，冷食放冷藏櫃；熱食、冷食一樣賣 2 個營業日 */
  var CHILL = {}; ['salad', 'it_bow', 'it_caprese', 'it_melon', 'us_cereal', 'us_caesar', 'fr_vichy', 'fr_nicoise', 'fr_goat', 'jp_nigiri', 'jp_salmon', 'jp_tamago', 'jp_maki', 'jp_ikura', 'jp_inari', 'jp_kaisen', 'jp_soba'].forEach(function (k) { CHILL[k] = 1; });
  Object.keys(C.dish).forEach(function (k) { if (C.goods[k]) return; var d = C.dish[k], t = CHILL[k] ? 'cold' : d.cat === 'meal' ? 'hot' : d.cat === 'drink' ? 'drink' : d.cat === 'bake' || d.cu === 'ck' ? 'bread' : 'cake'; C.goods[k] = { name: d.name, type: t, lv: d.lv, price: d.price, dish: 1, nw: 42 }; if (t === 'hot' || t === 'cold') C.goods[k].keep = 2; });
  /* 規則 36：整顆蛋糕和切片。不在點餐菜單上，所以做法寫在商品自己身上（用 C.rec 讀）。整顆用烤箱做、只能外帶；切片不能烤，只能在蛋糕裝飾台把倉庫裡的整顆切開。日期跟著整顆走 */
  var CAKE = {
    kw_straw: { name: '草莓蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 9, price: 480, dish: 1, whole: 1, keep: 3, sec: 24, eq: 'oven', exp: 96, use: { flour: 6, egg: 6, cream: 3, berry: 8, sugar: 6 }, nw: 36 }, ks_straw: { name: '草莓蛋糕切片', type: 'cake', cat: 'sweet', lv: 9, price: 88, dish: 1, cut: 'kw_straw', keep: 3, exp: 18, nw: 36 },
    kw_forest: { name: '黑森林蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 16, price: 540, dish: 1, whole: 1, keep: 3, sec: 26, eq: 'oven', exp: 108, use: { flour: 6, choc: 6, egg: 5, cream: 4, berry: 3 }, nw: 36 }, ks_forest: { name: '黑森林蛋糕切片', type: 'cake', cat: 'sweet', lv: 16, price: 100, dish: 1, cut: 'kw_forest', keep: 3, exp: 20, nw: 36 },
    kw_matcha: { name: '抹茶栗子蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 21, price: 620, dish: 1, whole: 1, keep: 3, sec: 28, eq: 'oven', exp: 124, use: { flour: 6, matcha: 6, nut: 4, cream: 4, egg: 4 }, nw: 36 }, ks_matcha: { name: '抹茶栗子蛋糕切片', type: 'cake', cat: 'sweet', lv: 21, price: 115, dish: 1, cut: 'kw_matcha', keep: 3, exp: 23, nw: 36 },
    kw_cheese: { name: '藍莓起司蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 29, price: 730, dish: 1, whole: 1, keep: 3, sec: 28, eq: 'oven', exp: 146, use: { cheese: 10, blue: 8, egg: 4, flour: 3 }, nw: 36 }, ks_cheese: { name: '藍莓起司蛋糕切片', type: 'cake', cat: 'sweet', lv: 29, price: 135, dish: 1, cut: 'kw_cheese', keep: 3, exp: 27, nw: 36 },
    kw_lemon: { name: '檸檬蛋白塔（整顆）', type: 'cake', cat: 'sweet', lv: 33, price: 780, dish: 1, whole: 1, keep: 3, sec: 28, eq: 'oven', exp: 156, use: { flour: 8, butter: 8, lemon: 12, egg: 10, sugar: 8 }, nw: 36 }, ks_lemon: { name: '檸檬蛋白塔切片', type: 'cake', cat: 'sweet', lv: 33, price: 145, dish: 1, cut: 'kw_lemon', keep: 3, exp: 29, nw: 36 },
    kw_star: { name: '星空蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 47, price: 1080, dish: 1, whole: 1, keep: 3, sec: 34, eq: 'oven', exp: 216, use: { flour: 6, egg: 8, cream: 8, violet: 8, star: 10 }, nw: 36 }, ks_star: { name: '星空蛋糕切片', type: 'cake', cat: 'sweet', lv: 47, price: 200, dish: 1, cut: 'kw_star', keep: 3, exp: 40, nw: 36 },
    /* 生日蛋糕（規則 38）：只接預約，不放貨架（沒有櫃子收 bday 這一類），不切片 */
    kb_bear: { name: '小熊生日蛋糕', type: 'bday', cat: 'sweet', lv: 14, price: 980, dish: 1, bday: 1, keep: 3, sec: 14.3, eq: 'oven', exp: 196, use: { flour: 10, egg: 10, cream: 6, berry: 12, sugar: 10 }, nw: 38 }, kb_star: { name: '星空雙層蛋糕', type: 'bday', cat: 'sweet', lv: 35, price: 1880, dish: 1, bday: 1, keep: 3, sec: 17.9, eq: 'oven', exp: 376, use: { flour: 10, egg: 12, cream: 12, violet: 12, star: 14 }, nw: 38 }
  };
  /* 規則 41：36 種新口味，做法和上面 6 種相同。每一筆「代號|名稱|等級|整顆售價|切片售價|烤的秒數|整顆的食譜」 */
  [
    'shiba|柴犬蛋糕|10|490|90|24|flour6 egg5 maple3 butter3 cream4',
    'orange|柳橙鮮奶油蛋糕|11|500|90|25|flour6 egg5 orange9 cream5 sugar4',
    'panda|熊貓蛋糕|12|510|95|25|flour6 egg5 choc4 cream7 sugar4',
    'chick|小雞蛋糕|13|510|95|25|flour6 egg7 lemon5 cream6 sugar4',
    'frog|青蛙蛋糕|14|520|95|25|flour6 egg5 matcha4 cream7 sugar4',
    'bean|紅豆牛奶蛋糕|15|530|100|26|flour6 egg5 milk8 bean10 cream4',
    'apple|蘋果肉桂派|17|560|105|26|flour8 butter6 apple10 cinna4 sugar4',
    'pine|鳳梨翻轉蛋糕|18|570|105|26|flour6 egg5 butter5 pine10 brown6',
    'pumpkin|南瓜派|19|590|110|27|flour8 butter6 pumpkin12 egg5 cream3',
    'velvet|紅絲絨蛋糕|20|600|110|27|flour6 egg6 cocoa4 berry5 cheese5',
    'rabbit|白兔棉花糖蛋糕|22|630|120|27|flour6 egg6 cream10 sugar8 vanil2',
    'sakura|春天櫻花蛋糕|23|650|120|28|flour6 egg5 cream8 straw8 sugar4',
    'peach|水蜜桃蛋糕|24|660|125|28|flour6 egg5 peach12 cream7',
    'peanut|花生巧克力蛋糕|25|680|125|28|flour6 egg5 peanut10 choc8 butter3',
    'mango|芒果蛋糕|26|690|130|28|flour6 egg5 mango12 cream7',
    'penguin|企鵝蛋糕|27|700|130|29|flour6 egg6 blue8 cream9',
    'sesame|黑芝麻蛋糕|28|720|135|29|flour6 egg7 hazel8 cream9 milk2',
    'tiramisu|提拉米蘇|30|740|140|30|coffee8 cheese8 egg6 cocoa6 cream3',
    'kiwi|奇異果優格蛋糕|31|760|140|30|flour6 egg5 kiwi14 milk8 cream7',
    'cherry|櫻桃格紋派|32|770|145|30|flour9 butter8 cherry12 sugar8',
    'melon|夏天西瓜蛋糕|34|800|150|31|flour6 egg6 melon16 cream9 matcha2',
    'maple|秋天楓葉蛋糕|35|820|155|31|flour6 egg6 maple10 butter8 cream5',
    'grape|葡萄蛋糕|36|840|155|31|flour6 egg6 grape15 cream9',
    'earl|伯爵茶蛋糕|37|870|160|31|flour6 egg6 tea14 lemon5 cream10 honey4',
    'caramel|海鹽焦糖杏仁蛋糕|38|890|165|32|flour6 egg6 almond9 butter10 brown8 salt4 cream3',
    'blackcat|黑貓巧克力蛋糕|39|910|170|32|flour6 egg6 choc15 cocoa5 cream4',
    'lantern|南瓜燈蛋糕|40|930|175|32|flour6 egg6 pumpkin18 butter8 cream8 cinna1',
    'owl|貓頭鷹蛋糕|41|950|175|32|flour6 egg6 hazel10 choc8 cream7',
    'rose|莓果玫瑰蛋糕|42|970|180|33|flour6 egg6 berry12 rose6 cream5',
    'forest2|森林蘑菇蛋糕|43|990|185|33|flour6 egg6 choc10 matcha7 cream7',
    'snow|冬天雪人蛋糕|44|1020|190|33|flour6 egg8 cream14 milk8 sugar10 vanil1',
    'wreath|聖誕花圈蛋糕|45|1040|190|33|flour6 egg7 berry9 cream10 matcha5',
    'rainbow|彩虹雲朵蛋糕|46|1060|195|34|flour6 egg8 cream11 berry4 lemon4 blue4 orange3',
    'sea|月光海洋蛋糕|49|1120|210|35|flour6 egg8 cream10 blue8 moon3',
    'sunset|夕陽鏡面蛋糕|52|1190|220|35|flour6 egg8 orange10 berry8 cream9 honey6',
    'royal|皇家紫金蛋糕|56|1270|235|36|flour6 egg10 cream12 violet10 star9'
  ].forEach(function (s) { var a = s.split('|'), u = {}; a[6].split(' ').forEach(function (x) { var m = /^([a-z]+)(\d+)$/.exec(x); u[m[1]] = +m[2]; }); CAKE['kw_' + a[0]] = { name: a[1] + '（整顆）', type: 'cake', cat: 'sweet', lv: +a[2], price: +a[3], dish: 1, whole: 1, keep: 3, sec: +a[5], eq: 'oven', exp: Math.round(a[3] / 5), use: u, nw: 41 }; CAKE['ks_' + a[0]] = { name: a[1] + '切片', type: 'cake', cat: 'sweet', lv: +a[2], price: +a[4], dish: 1, cut: 'kw_' + a[0], keep: 3, exp: Math.round(a[4] / 5), nw: 41 }; });
  Object.keys(CAKE).forEach(function (k) { C.goods[k] = CAKE[k]; });
  /* 規則 40：切片可以放上點餐菜單，只用現有的切片供餐，不請廚師現做。C.md＝點得到的東西：料理加上切片（查訂單用）；C.dish 仍然只有料理 */
  C.md = Object.create(C.dish); Object.keys(CAKE).forEach(function (k) { var g = CAKE[k]; if (g.cut) C.md[k] = { name: g.name, cat: g.cat, lv: g.lv, price: g.price, sec: F.slc.sec, eq: 'cut', use: {}, exp: g.exp }; });
  C.slice = function (k) { return !!F.slc && !!F.stk && !!F.cake && has(C.goods, k) && !!C.goods[k].cut; };
  C.sliced = function (S) { return S.menu.filter(function (k) { return C.slice(k) && S.lv >= C.goods[k].lv && C.stk.on(S) && C.biz.food(S); }); }; // 菜單上開著的切片
  var NONE = { wh: 0, goods: {}, shelf: {}, price: {}, bake: [], kept: {} };
  function get(S) { return S.shop || NONE; } // 只讀；還沒有貨架時是空的
  function make(S) { return S.shop = S.shop || { wh: 0, goods: {}, shelf: {}, price: {}, bake: [], kept: {}, next: 3 }; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function item(S, id) { var m = R.get(S).id; return has(m, id) ? m[id] : undefined; }
  function sh(S, id) { var it = item(S, id); return it && C.fu[it.k].shelf && has(get(S).shelf, id) ? get(S).shelf[id] : null; }
  function conf(S, id) { return C.fu[item(S, id).k].shelf; }
  function list(S) { return R.role(S, 'shelf').filter(function (it) { return has(get(S).shelf, it.id); }); }
  function from(t) { return Math.min.apply(null, Object.keys(C.fu).filter(function (k) { return C.fu[k].shelf && C.fu[k].shelf.take.indexOf(t) >= 0; }).map(function (k) { return C.fu[k].lv; })); } // 幾級才有貨架可以放這一類商品
  function size(f) { return f.n || f.rows * f.per; }                    // 這種貨架總共有幾格
  function cap(S, id) { return conf(S, id).cap[sh(S, id).lv - 1]; }        // 目前等級開放幾格
  /* 格位在貨架上的位置：y 左右、z 高度（單位是一格）。從最上層開始編號，商品都站在貨架的中線上 */

  /* ---------- 成品倉庫 ---------- */
  function room(S) { return Q.wh[get(S).wh][0]; }
  function total(S) { var g = get(S).goods, n = 0, k; for (k in g) n += g[k][0]; return n; }
  function ships(S) { return get(S).ship || []; } // 還在路上的貨
  function left(S) { return room(S) - total(S) - ships(S).reduce(function (s, x) { return s + x.n; }, 0) - C.stk.held(S) - S.workers.reduce(function (s, w) { return s + (w.hl && w.box ? w.box.length : 0); }, 0) - C.bday.held(S); } // 在路上的、留給預約客人的也先佔位子
  function today(S) { return S.day.no + (S.day.st === 'closed' ? 1 : 0); }
  function have(S, k) { var g = get(S).goods; return has(g, k) ? g[k][0] : 0; }
  /* 生鮮另外記每一批是哪天進的：S.shop.lots[商品]＝[[件數, 第幾天]…]，舊的在前面、先拿 */
  function put(S, k, n, cost, day) { var P = make(S), g = P.goods, b = g[k] = has(g, k) ? g[k] : [0, 0], L, i; b[0] += n; b[1] += cost; if (!C.goods[k].keep) return; if (!(day >= 0)) day = today(S); P.lots = P.lots || {}; L = P.lots[k] = P.lots[k] || []; for (i = 0; i < L.length && L[i][1] < day; i++); if (L[i] && L[i][1] === day) L[i][0] += n; else L.splice(i, 0, [n, day]); }
  var LOT = 0; // 剛剛從倉庫拿出來的那一件是第幾天進的
  function unit(k, c, seq) { var o = [k, c, seq]; if (C.goods[k].keep) o.push(LOT); return o; } // 放到貨架格子裡的一件
  function out(S, k) { // 取出一件，回傳成本；沒有＝-1
    var g = get(S).goods, b = has(g, k) && g[k], c; if (!b || b[0] < 1) return -1; c = Math.round(b[1] / b[0]); if (b[0] === 1) c = b[1]; b[0]--; b[1] -= c; if (!b[0]) delete g[k]; if (C.goods[k].keep) { var L = S.shop.lots && S.shop.lots[k]; LOT = L && L.length ? L[0][1] : today(S); if (L && L.length && !--L[0][0]) L.shift(); if (L && !L.length) delete S.shop.lots[k]; } return c;
  }
  function value(S) { // 成品的總成本：倉庫＋貨架＋購物籃＋補貨員手上＋還沒領的烘焙
    var P = get(S), v = 0, k; for (k in P.goods) v += P.goods[k][1]; for (k in P.shelf) P.shelf[k].on.forEach(function (o) { if (o) v += o[1]; }); P.bake.forEach(function (b) { v += b.cost; }); ships(S).forEach(function (x) { v += x.cost; });
    S.guests.forEach(function (g) { if (g.buy) g.buy.cart.forEach(function (c) { v += c[2]; }); }); S.workers.forEach(function (w) { (w.box || []).forEach(function (b) { v += b[1]; }); }); return v + (P.pk || 0) * (F.cake ? F.cake.wrap.cost : 0) + C.bday.value(S) + C.stk.value(S);
  }
  function count(S, k) { // 這個商品在各處有幾件
    var P = get(S), o = { wh: have(S, k), shelf: 0, cart: 0, box: 0, bake: 0, ship: ships(S).reduce(function (s, x) { return s + (x.cart[k] || 0); }, 0) }, i; for (i in P.shelf) P.shelf[i].on.forEach(function (x) { if (x && x[0] === k) o.shelf++; }); P.bake.forEach(function (b) { if (b.dish === k) o.bake += b.n - C.stk.booked(S, b.id); });
    S.guests.forEach(function (g) { if (g.buy) g.buy.cart.forEach(function (c) { if (c[0] === k) o.cart++; }); }); S.workers.forEach(function (w) { (w.box || []).forEach(function (b) { if (b[0] === k) o.box++; }); }); return o;
  }
  function stock(S, cart) { // 向供應商進貨；回傳錯誤訊息，成功＝''
    var K = Object.keys(cart), c = 0, n = 0, bad = ''; K.forEach(function (k) { var g = C.goods[k]; if (g.dish) bad = '這是自己做的商品'; else if (S.lv < C.biz.lvG(S, k)) bad = g.name + '要 ' + g.lv + ' 級才能進貨'; c += (g.cost || 0) * cart[k]; n += cart[k]; });
    if (bad) return bad; if (!n) return '沒有可以進貨的商品'; if (n > left(S)) return '成品倉庫放不下，還能放 ' + Math.max(0, left(S)) + ' 件'; if (!E.post(S, E.tx(S, 'goods'), 'ing', -c, K.map(function (k) { return k + '×' + cart[k]; }).join(' '))) return '咖啡幣不夠';
    K.forEach(function (k) { put(S, k, cart[k], cart[k] * C.goods[k].cost); }); S.day.s.buy += c; S.day.s.buyg = (S.day.s.buyg || 0) + c; return '';
  }
  /* ---------- 供應商：便宜，但是要等送貨 ---------- */
  function supplier(key) { return Q.sup.filter(function (s) { return s.key === key; })[0]; }
  function quote(key, cart) { return Math.round(bill(cart) * supplier(key).rate); }
  function order(S, key, cart) {
    var s = supplier(key), K = Object.keys(cart), n = 0, bad = '', c; if (!s) return '沒有這個供應商'; if (S.lv < s.lv) return '店鋪 ' + s.lv + ' 級才能向' + s.name + '訂貨'; K.forEach(function (k) { var g = C.goods[k]; if (g.dish || s.types.indexOf(g.type) < 0) bad = s.name + '沒有賣' + g.name; else if (S.lv < C.biz.lvG(S, k)) bad = g.name + '要 ' + g.lv + ' 級才能進貨'; n += cart[k]; });
    if (bad) return bad; if (n < s.min) return s.name + '一次至少要訂 ' + s.min + ' 件'; if (ships(S).filter(function (x) { return !x.ok; }).length >= Q.ships) return '已經有 ' + Q.ships + ' 批貨在路上'; if (n > left(S)) return '成品倉庫放不下，還能放 ' + Math.max(0, left(S)) + ' 件'; c = quote(key, cart); if (!E.post(S, E.tx(S, 'ship'), 'ing', -c, key + ' ' + K.map(function (k) { return k + '×' + cart[k]; }).join(' '))) return '咖啡幣不夠';
    var P = make(S), o = {}; K.forEach(function (k) { o[k] = cart[k]; }); P.ship = P.ship || []; P.ship.push({ id: 't' + (++S.seq), sup: key, cart: o, n: n, cost: c, t: 0, sec: s.sec }); S.day.s.buy += c; S.day.s.buyg = (S.day.s.buyg || 0) + c; return '';
  }
  /* 配送接收區（規則 30）：S.shop.rc＝當接收區的平板車。批發商的貨到了先留在 ship 裡（ok＝1，還沒進倉庫、不能賣），補貨員一趟一趟搬；t 之後的 w＝幾秒沒有人來搬 */
  function dock(S) { var P = S.shop, it = F.recv && P && P.rc && !P.view && item(S, P.rc); if (!it || it.k !== F.recv.k) return null; return R.reach(S, it, 0) ? it : null; } // 走不到就當作沒有
  function landed(S, id) { return ships(S).filter(function (x) { return x.ok && (!id || x.id === id); }); }
  function canHaul(S, id) { return !!dock(S) && landed(S, id).length > 0; }
  function hauls(S) { if (!canHaul(S)) return []; return landed(S).map(function (x) { var dry = list(S).some(function (it) { return gaps(S, it.id).some(function (i) { var k = sh(S, it.id).set[i]; return x.cart[k] && !have(S, k); }); }); return [x.id, dry ? -0.5 : 0.5]; }); } // 貨架正在等這批貨就先搬
  function lift(x) { var k = Object.keys(x.cart)[0], q = C.goods[k].cost, all = bill(x.cart), c = x.n === 1 ? x.cost : Math.round(x.cost * q / all); x.cart[k]--; if (!x.cart[k]) delete x.cart[k]; x.n--; x.cost -= c; return [k, c, x.day]; } // 拿一件，成本跟著走
  function haul(S, w, j, t) {
    var Q = F.recv, x = landed(S, j.ref)[0], n, p; if (!w.step) { if (!x || !dock(S)) return 'done'; n = Math.min(x.n, Q.box + Q.ab * (w.ab || 3)); if (t < Q.load + Q.each * n) return ''; w.box = []; w.hl = 1; while (n--) w.box.push(lift(x)); x.w = 0; if (!x.n) S.shop.ship.splice(S.shop.ship.indexOf(x), 1); p = depot(S); w.step = 1; w.st = 'go'; w.tx = null; if (!X.go(S, w, p[0], p[1])) return 'did'; return ''; }
    return t < Q.put ? '' : 'did'; // 手上的由 unbox 放進倉庫
  }
  function setDock(S, id) { if (!F.recv) return '雲端還沒更新，暫時不能使用'; var it = id && item(S, id), P; if (!id) { if (S.shop) delete S.shop.rc; return ''; } if (!it || it.k !== F.recv.k) return '只有' + C.fu[F.recv.k].name + '可以當接收區'; P = make(S); P.rc = id; return ''; }
  function ride(S, dt, away) { // 送貨時間往前走，到了就進倉庫
    var P = S.shop; if (!P || !P.ship || !P.ship.length) return 0; var n = 0; P.ship.forEach(function (x) { x.t += dt; }); var dk = !away && dock(S), busy = function (x) { return S.jobs.some(function (j) { return j.k === 'haul' && j.by && j.ref === x.id; }); }; P.ship = P.ship.filter(function (x) { if (x.t < x.sec) return true; if (dk) { if (!x.ok) { x.ok = 1; x.day = today(S); x.w = 0; X.ev('landed', { sup: x.sup, n: x.n }); return true; } x.w = busy(x) ? 0 : x.w + dt; if (x.w < F.recv.wait) return true; } var K = Object.keys(x.cart), full = bill(x.cart), rest = x.cost; K.forEach(function (k, i) { var c = i === K.length - 1 ? rest : Math.round(x.cost * C.goods[k].cost * x.cart[k] / full); rest -= c; put(S, k, x.cart[k], c, x.day); }); n += x.n; X.ev('arrive', { sup: x.sup, n: x.n }); return false; }); return n;
  }
  function pass(S, sec) { return sec > 0 ? ride(S, Math.floor(sec), 1) : 0; } // 離開遊戲的時間
  function restock(S, keep) { // 店長：貨架上設定要賣的商品，倉庫低於設定的件數就向街角批發補。keep＝要留下來的錢
    if (get(S).view) return 0; var want = {}, o = {}, n = 0, sp = left(S), U = C.pur, v = 0; list(S).forEach(function (it) { if (shut(S, it.id)) return; var s = sh(S, it.id), m = cap(S, it.id), i; for (i = 0; i < m; i++) if (s.set[i] && !C.goods[s.set[i]].dish && !no(S, 'buy', s.set[i]) && sold(S, it, s.set[i])) want[s.set[i]] = 1; });
    Object.keys(want).sort(function (a, b) { return have(S, a) - have(S, b); }).forEach(function (k) { var g = C.goods[k], a = count(S, k), r = U.line(S, 'goods', k, S.auto.gk || F.auto.goods), h = a.wh + a.ship + reserve(S, k), q; if (h >= r[0] || S.lv < C.biz.lvG(S, k) || sp < 1) return; q = U.most(S, keep, g.cost, Math.min(r[1] - h, sp), v); if (q < 1) return; o[k] = q; n += q; sp -= q; v += q * g.cost; }); if (!n || stock(S, o)) return 0; U.spend(S, v); return n;
  }
  function spoil(S) { // 打烊時丟掉過期的生鮮，成本算進浪費
    var P = S.shop, n = 0, v = 0, old = function (k, day) { return C.goods[k].keep && day + C.goods[k].keep - 1 <= S.day.no; }; if (!P || P.view) return 0;
    Object.keys(P.lots || {}).forEach(function (k) { while (P.lots[k] && old(k, P.lots[k][0][1])) { var w = out(S, k); v += w; n++; C.rep.add(S, C.rep.kind(S, k), 'w', w); } }); Object.keys(P.shelf).forEach(function (i) { P.shelf[i].on.forEach(function (o, a) { if (o && old(o[0], o[3])) { v += o[1]; n++; C.rep.add(S, C.rep.kind(S, o[0], item(S, i)), 'w', o[1]); P.shelf[i].on[a] = 0; } }); });
    if (n) { S.day.s.waste += v; S.day.s.spoil = (S.day.s.spoil || 0) + n; X.ev('spoil', { n: n }); } return n;
  }
  function last(k, day, S) { return C.goods[k].keep ? day + C.goods[k].keep - today(S) : 0; } // 還能賣幾天（含今天）
  function bill(cart) { return Object.keys(cart).reduce(function (s, k) { return s + (C.goods[k].cost || 0) * cart[k]; }, 0); }
  function whUp(S, n) { var i = get(S).wh + 1, w = Q.wh[i]; if (!w) return '倉庫已經是最大的'; if (n !== w[0]) return '倉庫已經更新，請再確認一次'; if (S.lv < w[2]) return w[2] + ' 級才能擴充'; if (!E.post(S, 'wh-' + w[0], 'fu', -w[1], '')) return '咖啡幣不夠'; S.day.s.other += w[1]; make(S).wh = i; return ''; }

  /* ---------- 貨架 ---------- */
  function fit(S) { if (S.shop) list(S).forEach(function (it) { var s = S.shop.shelf[it.id], n = size(C.fu[it.k].shelf); if (s) while (s.set.length < n) { s.set.push(''); s.on.push(0); } }); } // 貨架改成更多層時，舊存檔補上空格，原本的商品不動
  function add(S, it) { // 擺出貨架：收起來過的，等級會留著
    var P = make(S), f = C.fu[it.k].shelf, n = size(f), kept = P.kept[it.k], lv = 1; if (kept && kept.length) { kept.sort(function (a, b) { return b - a; }); lv = kept.shift(); if (!kept.length) delete P.kept[it.k]; }
    P.shelf[it.id] = { lv: lv, set: fillA(n, ''), on: fillA(n, 0) };
  }
  function fillA(n, v) { var a = []; while (n--) a.push(v); return a; }
  function busy(S, it) { // 收回或賣出之前：東西放得回倉庫嗎
    if (S.shop && S.shop.bake.some(function (b) { return b.eq === it.id; })) return '這裡還在烘焙，先領取成品'; var s = C.fu[it.k].shelf && sh(S, it.id); if (!s) return ''; if (s.on.filter(Boolean).length > left(S)) return '成品倉庫放不下貨架上的商品'; return '';
  }
  function drop(S, it) { var s = C.fu[it.k].shelf && sh(S, it.id), P = S.shop; if (P && P.rc === it.id) delete P.rc; if (P && P.by) Object.keys(P.by).forEach(function (k) { if (P.by[k] === it.id) noBy(P, k); }); if (!s) return; if (P.tg && has(P.tg, it.id)) noTg(P, it.id); C.rset.drop(P, it.id); s.on.forEach(function (o) { if (o) put(S, o[0], 1, o[1], o[3]); }); if (s.lv > 1) (P.kept[it.k] = P.kept[it.k] || []).push(s.lv); delete P.shelf[it.id]; }
  function ok(S, id, i) { return i === -1 || i >= 0 && i < cap(S, id); }
  function set(S, id, i, k) { // 第 i 格（-1＝全部）要賣什麼；k＝'' 清空。格子裡的舊商品先退回倉庫
    var s = sh(S, id), f = s && conf(S, id), g = k && C.goods[k], n = 0, a, m; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; if (k && !g) return '沒有這個商品'; if (g && f.take.indexOf(g.type) < 0) return C.fu[item(S, id).k].name + '不能放' + C.goodsType[g.type]; if (g && S.lv < C.biz.lvG(S, k)) return g.lv + ' 級解鎖';
    m = cap(S, id); for (a = 0; a < m; a++) if ((i < 0 || a === i) && s.on[a] && s.on[a][0] !== k) n++; var x = n > left(S); if (x && !(F.swap && k && have(S, k) >= n)) return '成品倉庫放不下原本的商品'; for (a = 0; a < m; a++) if (i < 0 || a === i) { if (s.on[a] && s.on[a][0] !== k) { put(S, s.on[a][0], 1, s.on[a][1], s.on[a][3]); s.on[a] = 0; if (x) s.on[a] = unit(k, out(S, k), ++S.seq); } s.set[a] = k; } trimTg(S, id); return ''; // x：倉庫滿了，換下一件就立刻拿一件新的上架，總數不變
  }
  function gaps(S, id) { var s = sh(S, id), o = [], i, m; if (!s) return o; m = cap(S, id); var u = C.stk.slots(S, id); for (i = 0; i < m; i++) if (s.set[i] && !s.on[i] && !(u && u[i])) o.push(i); return o; } // 有設定商品、但是空著的格子
  /* 最低、目標庫存（規則 28）：S.shop.tg＝{ 櫃子編號: {商品: [最低, 目標]} }，只記改過的；沒有記＝補到滿。S.shop.by＝{ 商品: 設備編號 }，自動製作只用那一台 */
  function slots(S, id, k) { var s = sh(S, id), n = 0, i, m; if (!s) return 0; m = cap(S, id); for (i = 0; i < m; i++) if (s.set[i] === k) n++; return n; } // 這座櫃子有幾格要放這個商品
  function own(S, id) { var P = S.shop; return !!F.tgt && !!P && !!P.tg && has(P.tg, id) ? P.tg[id] : null; }
  function aim(S, id, k) { var n = slots(S, id, k), o = own(S, id), r = o && has(o, k) && o[k], b; if (!r) return [n, n]; b = Math.min(n, r[1]); return [Math.min(b, r[0]), b]; } // [最低, 目標]
  function holes(S, id) { var s = sh(S, id), L = gaps(S, id), q = {}; return !own(S, id) ? L : L.filter(function (i) { var k = s.set[i]; if (!has(q, k)) q[k] = aim(S, id, k)[1] - (slots(S, id, k) - L.filter(function (a) { return s.set[a] === k; }).length); return q[k]-- > 0; }); } // 補到目標還空著的格子
  function under(S, id) { var o = own(S, id), s = sh(S, id), it = item(S, id), L; if (!o || !s) return false; L = gaps(S, id); return Object.keys(o).some(function (k) { return sold(S, it, k) && slots(S, id, k) - L.filter(function (i) { return s.set[i] === k; }).length < aim(S, id, k)[0]; }); } // 有商品低於最低庫存
  function noTg(P, id) { delete P.tg[id]; if (!Object.keys(P.tg).length) delete P.tg; }
  function noBy(P, k) { delete P.by[k]; if (!Object.keys(P.by).length) delete P.by; }
  function trimTg(S, id) { var P = S.shop; if (!P.tg || !has(P.tg, id)) return; Object.keys(P.tg[id]).forEach(function (k) { if (!slots(S, id, k)) delete P.tg[id][k]; }); if (!Object.keys(P.tg[id]).length) noTg(P, id); } // 不賣了就不用記
  function setTg(S, id, k, a, b) { // b＝0：恢復成補到滿
    if (!F.tgt) return '雲端還沒更新，暫時不能使用'; var n = slots(S, id, k), P = S.shop; if (!n) return '這座櫃子沒有賣這個商品'; if (b === 0) a = b = n; if (a < 1 || b < a || b > n) return '最低要在 1 到目標之間，目標最多 ' + n + ' 件';
    if (a === n) { if (P.tg && has(P.tg, id) && has(P.tg[id], k)) { delete P.tg[id][k]; if (!Object.keys(P.tg[id]).length) noTg(P, id); } return ''; } P.tg = P.tg || {}; if (!has(P.tg, id)) P.tg[id] = {}; P.tg[id][k] = [a, b]; return '';
  }
  function setBy(S, k, eq) { // eq＝''：哪一台空著就用哪一台
    if (!F.tgt) return '雲端還沒更新，暫時不能使用'; var g = C.goods[k], it = eq && item(S, eq), P; if (g.cut) return '切片不用烤，在蛋糕裝飾台切'; if (!g.dish) return '這個商品不能自己做'; if (!eq) { if (S.shop && S.shop.by && has(S.shop.by, k)) noBy(S.shop, k); return ''; } if (!it || C.fu[it.k].role !== C.rec(k).eq) return '需要' + C.eqName[C.rec(k).eq]; P = make(S); P.by = P.by || {}; P.by[k] = eq; return '';
  }
  function byOf(S, k) { var P = S.shop; return F.tgt && P && P.by && has(P.by, k) ? P.by[k] : ''; }
  function lack(S, id, w, hold) { var h = {}, it = item(S, id), f = w && w.k, z = shut(S, id); return sh(S, id) ? (f ? holes : gaps)(S, id).filter(function (i) { var k = sh(S, id).set[i]; if (f && (no(S, 'fill', k) || !z && !sold(S, it, k) || z && hungry(S, k))) return false; h[k] = h[k] || hold && hold[k] || 0; return have(S, k) + (z ? 0 : reserve(S, k)) > h[k]++; }) : []; }
  /* 備貨櫃（規則 34）：倉庫沒貨的時候，從這裡拿去補開放的櫃子。商品是真的搬過去，總數不變 */
  function back_(S, k) { return C.rset.any(S) ? list(S).filter(function (it) { return shut(S, it.id) && sh(S, it.id).on.some(function (o) { return o && o[0] === k; }) && reach(S, it); }) : []; }
  function reserve(S, k) { return back_(S, k).reduce(function (n, it) { return n + sh(S, it.id).on.filter(function (o) { return o && o[0] === k; }).length; }, 0); }
  function pull(S, k, id) { // 從備貨櫃拿一件（id＝指定哪一座），先進來的先拿；回傳成本，沒有＝-1
    var s = null, b = -1; back_(S, k).forEach(function (it) { if (id && it.id !== id) return; var q = sh(S, it.id); q.on.forEach(function (o, i) { if (o && o[0] === k && (!s || o[2] < s.on[b][2])) { s = q; b = i; } }); }); if (!s) return -1; var o = s.on[b]; s.on[b] = 0; if (o.length > 3) LOT = o[3]; return o[1];
  }
  function hungry(S, k) { return list(S).some(function (it) { return !shut(S, it.id) && sold(S, it, k) && reach(S, it) && (rank(S, it.id) < C.rset.due(S, it.id) || under(S, it.id)) && holes(S, it.id).some(function (i) { return sh(S, it.id).set[i] === k; }); }); } // 有開放的櫃子正等著補這個商品，備貨櫃先不拿
  function source(S, id, w) { var L = lack(S, id, w), s = sh(S, id), b; if (!L.length || shut(S, id) || L.some(function (i) { return have(S, s.set[i]) > 0; })) return ''; b = back_(S, s.set[L[0]])[0]; return b ? b.id : ''; } // 要去哪裡拿：倉庫＝''，不然是備貨櫃的編號
  function held(S, w) { // 其他人已經要去倉庫拿的件數：同一件不會派兩個人去拿
    var o = {}; if (F.tgt) S.workers.forEach(function (q) { var j; if (q === w || !q.job || q.step) return; j = S.jobs.filter(function (x) { return x.id === q.job; })[0]; if (j && j.k === 'fill') lack(S, j.ref, q).slice(0, F.shop.box + (q.ab || 3)).forEach(function (i) { var k = sh(S, j.ref).set[i]; o[k] = (o[k] || 0) + 1; }); }); return o;
  } // 倉庫有貨、可以補的格子；w＝員工自己去補的時候，關掉自動補貨或停售的不補
  function fill(S, id, i, n) { // 從倉庫補貨：i＝第幾格（-1＝整個貨架），n＝最多補幾件（0＝補滿）
    var s = sh(S, id), L, o = []; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; L = gaps(S, id).filter(function (a) { return i < 0 || a === i; });
    if (!L.length) return s.set.some(function (k, a) { return k && a < cap(S, id) && (i < 0 || a === i); }) ? '貨架已經滿了' : '先設定要賣的商品'; L.some(function (a) { var k = s.set[a], c = out(S, k); if (c < 0 && !shut(S, id)) c = pull(S, k); if (c >= 0) { s.on[a] = unit(k, c, ++S.seq); o.push(a); } return n && o.length >= n; });
    if (!o.length) return '成品倉庫沒有' + C.goods[s.set[L[0]]].name + '，請先進貨或製作'; X.ev('fill', { id: id, L: o }); return '';
  }
  function off(S, id, i) { var s = sh(S, id), n = 0, a; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; for (a = 0; a < s.on.length; a++) if (s.on[a] && (i < 0 || a === i)) n++; if (!n) return '沒有可以下架的商品'; if (n > left(S)) return '成品倉庫放不下'; for (a = 0; a < s.on.length; a++) if (s.on[a] && (i < 0 || a === i)) { put(S, s.on[a][0], 1, s.on[a][1], s.on[a][3]); s.on[a] = 0; } return ''; }
  function price(S, k) { var p = get(S).price; return has(p, k) ? p[k] : C.goods[k].price; }
  function limit(k) { var p = C.goods[k].price; return [Math.ceil(p * Q.price[0]), Math.floor(p * Q.price[1])]; }
  function setPrice(S, k, v) { var l = limit(k); if (v < l[0] || v > l[1]) return '售價要在 ' + l[0] + '～' + l[1] + ' 之間'; var p = make(S).price; if (v === C.goods[k].price) delete p[k]; else p[k] = v; return ''; }
  function upCost(S, id) { var s = sh(S, id); return s && s.lv < conf(S, id).cap.length ? Math.round(C.fu[item(S, id).k].price * Q.up[s.lv - 1]) : 0; }
  function up(S, id, lv) { // lv：玩家在畫面上看到要升到幾級，避免連點升兩次
    var s = sh(S, id), c = upCost(S, id), a; if (!s) return '找不到貨架'; if (!c) return '已經是最高等級'; if (lv !== s.lv + 1) return '貨架已經更新，請再確認一次'; if (!E.post(S, E.tx(S, 'shelf'), 'fu', -c, item(S, id).k)) return '咖啡幣不夠'; S.day.s.other += c; a = cap(S, id); s.lv++; for (; a < cap(S, id); a++) s.set[a] = s.set[a - 1] || ''; return '';
  }
  function info(S, id) { var s = sh(S, id), it = item(S, id), m = cap(S, id), n = 0, a = 0, z = 0, i; if (shut(S, id)) return { n: s.on.filter(Boolean).length, max: m, want: 0, sale: 0, low: false }; for (i = 0; i < m; i++) { if (s.on[i]) { n++; if (sold(S, it, s.on[i][0])) z++; } if (s.set[i] && sold(S, it, s.set[i])) a++; } var o = own(S, id), u; if (o) { Object.keys(o).forEach(function (k) { if (sold(S, it, k)) a -= slots(S, id, k) - aim(S, id, k)[1]; }); u = under(S, id); } return { n: n, max: m, want: a, sale: z, low: a > 0 && z < a * Q.low || !!u }; } // low＝庫存低於 25%

  /* ---------- 批量製作（蛋糕、麵包、飲料）：每台設備一次一批，不影響客人點的餐 ---------- */
  function bakeSec(k, n) { return Math.round(C.rec(k).sec * (Q.bake[0] + n * Q.bake[1])); }
  function most(k) { return C.goods[k].bday ? F.bday.max : C.goods[k].whole ? F.cake.batch : Q.batch; } // 一批最多幾份
  function bakeAt(S, id) { return get(S).bake.filter(function (b) { return b.eq === id; })[0]; }
  function bake(S, eq, k, n) {
    var it = item(S, eq), g = C.goods[k], u = {}, c; if (!g || !g.dish) return '這個商品不能自己做'; if (g.cut) return '切片不用烤，在蛋糕裝飾台切'; if (g.whole && !F.cake || g.bday && !F.bday) return '雲端還沒更新，暫時不能使用'; if (g.bday && n > C.bday.short(S, k)) return '只能做已經接單的數量'; if (no(S, 'make', k)) return g.name + '設定成不製作，到「商品設定」打開'; if (S.lv < g.lv) return g.lv + ' 級解鎖'; if (n < 1 || n > most(k)) return '一次可以做 1～' + most(k) + ' 份'; if (!it || C.fu[it.k].role !== C.rec(k).eq) return '需要' + C.eqName[C.rec(k).eq]; if (bakeAt(S, eq)) return '這台設備已經在製作了';
    Object.keys(C.rec(k).use).forEach(function (i) { u[i] = C.rec(k).use[i] * n; }); c = E.takeIng(S, u); if (c < 0) return '原料不夠'; var nb = { id: 'b' + (++S.seq), eq: eq, dish: k, n: n, cost: c, t: 0, sec: Math.round(bakeSec(k, n) * E.gearFx(S, eq)), ok: 0 }; if (g.keep) nb.day = today(S); make(S).bake.push(nb); X.ev('bake', { eq: eq }); return '';
  }
  function takeOne(b) { var c = b.n === 1 ? b.cost : Math.round(b.cost / b.n); b.n--; b.cost -= c; return c; }
  function aged(b) { return C.goods[b.dish].keep ? [b.day] : []; } // 會過期的商品，記下哪一天做的
  function bakeGet(S, id, to) { // to：1＝先放上貨架，放不下的進倉庫；0＝全部進倉庫。都放不下就留著等
    var P = S.shop, b = P && P.bake.filter(function (x) { return x.id === id; })[0], n; if (!b) return '已經領過了'; if (!b.ok) return '還沒有做好'; n = b.n;
    if (to) list(S).forEach(function (it) { var s = P.shelf[it.id], m = cap(S, it.id), i, o = [], t = C.goods[b.dish].type; if (conf(S, it.id).take.indexOf(t) < 0 || shut(S, it.id)) return; for (i = 0; i < m && b.n; i++) if (!s.on[i] && !(C.stk.slots(S, it.id) || {})[i] && (s.set[i] === b.dish || !s.set[i])) { s.set[i] = b.dish; s.on[i] = [b.dish, takeOne(b), ++S.seq].concat(aged(b)); o.push(i); } if (o.length) X.ev('fill', { id: it.id, L: o }); });
    while (b.n && left(S) > 0) put(S, b.dish, 1, takeOne(b), b.day); if (b.n === n) return '貨架和倉庫都滿了，先留在這裡'; if (!b.n) P.bake.splice(P.bake.indexOf(b), 1); return '';
  }

  /* ---------- 逛貨架的客人 ---------- */
  function reach(S, it) { return R.reach(S, it); } // 客人走得到正面才賣得出去；備貨櫃、裝飾台只要員工走得到
  function sells(S, g) { var o = {}; list(S).forEach(function (it) { if (!reach(S, it)) return; var s = S.shop.shelf[it.id], m = cap(S, it.id), i; for (i = 0; i < m; i++) { var k = s.set[i] || s.on[i] && s.on[i][0]; if (k && canGet(S, it, k, g)) o[k] = 1; } }); return Object.keys(o); }
  function crowd(S) { var o = Q.crowd[0]; Q.crowd.forEach(function (c) { if (S.lv >= c[0]) o = c; }); return o; } // 店鋪越高級，能同時招待的購物客人越多
  function flow(S) { // 每分鐘幾位：貨架越多、越滿，店鋪評價越高，來的人越多
    var n = 0, f = 0; list(S).forEach(function (it) { if (!reach(S, it) || C.rset.use(S, it.id) === 2) return; var i = info(S, it.id); if (i.want) f++; n += i.sale; }); return Math.min(crowd(S)[1], (f * Q.perShelf + n * Q.perItem) * (F.traffic.rateMin + (F.traffic.rateMax - F.traffic.rateMin) * (S.rate - 1) / 4) * (S.day.ev ? S.day.ev.guest : 1) * (C.biz.food(S) ? 1 : F.biz.flow));
  }
  var LIKE = { sweet: 'cake', bake: 'bread', drink: 'drink', meal: 'snack' };
  function spawn(S) {
    var L = sells(S), g, b, n; if (!L.length) return; X.spawn(S); g = S.guests[S.guests.length - 1]; b = Q.money[g.k] * (0.8 + X.rnd(S) * 0.5) * (1 + S.lv * 0.01);
    g.buy = { list: [], cart: [], money: Math.round(b), will: 1 + X.rnd(S) * Q.will, miss: 0, dear: 0, eat: X.rnd(S) < C.dine.share(S) ? 1 : 0, at: '', slot: -1 }; n = 1 + Math.floor(X.rnd(S) * Q.items); if (C.rset.any(S)) { L = sells(S, g); if (!L.length) return; }
    wish(S, g, L, n);
  }
  function wish(S, g, L, n) { // 從 L 裡挑 n 件放進想買的清單
    var w = function (x) { var p = price(S, x), q = C.goods[x], r = p / q.price; return p > g.buy.money ? 0.01 : C.biz.weight(S, x) * C.conv.weight(S, x) * (LIKE[C.guest[g.k].like] === q.type ? 2.2 : 1) * (q.type === 'daily' && F.daily ? F.daily.who[g.k] || 1 : 1) * Math.max(0.1, 2 - r); }; while (n-- > 0) g.buy.list.push(X.pick(S, L, w));
  }
  function pays(S, g, k) { var p = price(S, k); return p <= g.buy.money && p <= C.goods[k].price * g.buy.will; } // 買得起，也覺得值得
  function seek(S, id, g) { var s = sh(S, id), it = item(S, id), m = s ? cap(S, id) : 0, i; for (i = 0; i < m; i++) if (s.on[i] && canGet(S, it, s.on[i][0], g) && g.buy.list.indexOf(s.on[i][0]) >= 0 && pays(S, g, s.on[i][0])) return i; return -1; }
  function stand(S, g, it) { var h = R.here(S, g); return R.near(S, h[0], h[1], R.spots(S, it)); }
  function to(S, g, L) { // 走到最近的那一座
    var at = R.here(S, g), b = null, bd = 1e9, bp; L.forEach(function (it) { var p = stand(S, g, it), d; if (!p) return; d = R.dist(S, p[0], p[1])[at[1] * S.W + at[0]]; if (d < bd) { bd = d; b = it; bp = p; } }); if (!b || !X.go(S, g, bp[0], bp[1])) return false; g.buy.at = b.id; return true;
  }
  function liked(S, g) { // 架上有、買得起、還沒拿的，選最喜歡那一類裡最前面的
    var c = {}, L; g.buy.cart.forEach(function (o) { c[o[0]] = 1; }); L = sells(S, g).filter(function (k) { return !c[k] && pays(S, g, k) && list(S).some(function (it) { return canGet(S, it, k, g) && S.shop.shelf[it.id].on.some(function (o) { return o && o[0] === k; }); }); }); return L.filter(function (k) { return C.goods[k].type === LIKE[C.guest[g.k].like]; })[0] || L[0] || '';
  }
  function next(S, g) { // 下一個要去哪裡
    C.mind.basket(S, g); var b = g.buy, k, alt, L = list(S).filter(function (it) { return seek(S, it.id, g) >= 0; }); if (b.list.length && L.length && to(S, g, L)) { g.st = 'walk'; g.t = 0; return; }
    if (!b.list.length) return void (b.cart.length ? toPay(S, g) : none(S, g)); k = b.list[0]; L = sells(S, g); var any = list(S).some(function (it) { return canGet(S, it, k, g) && S.shop.shelf[it.id].on.some(function (o) { return o && o[0] === k; }); });
    if (any) { C.want.add(S, k, pays(S, g, k) ? 5 : 3); C.mind.hit(S, g, pays(S, g, k) ? 'A' : 'D'); b.list.shift(); b.dear++; return; } // 有貨，但是太貴
    alt = L.filter(function (x) { return x !== k && C.goods[x].type === C.goods[k].type && b.list.indexOf(x) < 0 && pays(S, g, x) && list(S).some(function (it) { return canGet(S, it, x, g) && S.shop.shelf[it.id].on.some(function (o) { return o && o[0] === x; }); }); });
    if (alt.length && X.rnd(S) < Q.swap) { C.want.add(S, k, 4); b.list[0] = X.pick(S, alt, function () { return 1; }); return; } // 改買同類的
    if (S.day.st === 'open' && pays(S, g, k) && to(S, g, list(S).filter(function (it) { return canGet(S, it, k, g) && S.shop.shelf[it.id].set.indexOf(k) >= 0; }))) { g.st = 'want'; g.t = 0; b.k = k; X.ev('out', { id: g.id, k: k, at: b.at }); return; }
    gone(S, g);
  }
  function gone(S, g) { C.want.add(S, g.buy.list[0], have(S, g.buy.list[0]) > 0 ? 2 : 1); C.rep.add(S, C.rep.kind(S, g.buy.list[0], item(S, g.buy.at)), 'm', 1); C.rset.miss(S, g); X.note(S, g, 'k', g.buy.at, g.buy.list[0]); g.buy.list.shift(); g.buy.miss++; S.day.s.miss = (S.day.s.miss || 0) + 1; }
  function none(S, g) { if (g.buy.miss) X.leave(S, g, 'angry', C.say.sold[0]); else { g.say = g.buy.dear || !C.rset.any(S) ? '有點貴，下次再說…' : '這裡的只能在店裡吃，下次再來！'; X.leave(S, g, 'leave', g.say); X.ev('say', g); } }
  function toPay(S, g) { g.st = 'pay'; g.t = 0; g.buy.t = S.now; X.setPat(g, F.guest.payPat); C.cake.ask(S, g); S.payq.push(g.id); }
  function guest(S, g, dt, qi, av) { // 回傳 true＝這一步處理完了；false＝交給原本的流程（結帳、內用、離開）
    if (g.bd && C.bday.guest(S, g, dt, qi, av)) return true; var b = g.buy, v = F.guest.speed, it, i, o; if (F.wc.line && g.tn === undefined && g.st === 'enter' && R.role(S, 'wc').length) g.tn = X.rnd(S) < F.wc.rate ? 2 + Math.floor(X.rnd(S) * 2) : 0; if (g.st === 'enter') { if (X.walk(g, v, dt) && !C.conv.fetch(S, g)) g.st = 'pick'; return true; } if (g.st === 'basket') { if (X.walk(g, v, dt)) C.conv.grab(S, g); return true; } if (g.st === 'mq' || g.st === 'heat') { C.conv.warm(S, g, dt, av); return true; } if (g.st === 'pick') { if (!(g.tn && b.cart.length && X.trip(S, g, 2, { st: 'pick' }))) next(S, g); return true; }
    if (g.st === 'walk') { it = item(S, b.at); if (!it) { g.st = 'pick'; return true; } if (!X.walk(g, v, dt)) return true; X.face(g, it.x, it.y); i = seek(S, b.at, g); if (i < 0) g.st = 'pick'; else { b.slot = i; g.st = 'take'; g.t = 0; } return true; } // 走到才發現被別人拿走了：重新找
    if (g.st === 'take') { if (g.t < Q.take) return true; o = sh(S, b.at); o = o && o.on[b.slot]; if (!o || b.list.indexOf(o[0]) < 0 || !canGet(S, item(S, b.at), o[0], g)) { g.st = 'pick'; return true; } i = price(S, o[0]); if (C.rset.mode(S, b.at) === 1) (b.tk = b.tk || []).push(o[2]); S.shop.shelf[b.at].on[b.slot] = 0; b.cart.push([o[0], i, o[1], b.at, b.slot, o[2]].concat(o.length > 3 ? [o[3]] : [])); b.money -= i; b.list.splice(b.list.indexOf(o[0]), 1); if (C.goods[o[0]].type === LIKE[C.guest[g.k].like]) C.mind.hit(S, g, 'F'); if (F.mind && i <= C.goods[o[0]].price * F.mind.cheap) C.mind.hit(S, g, '$'); X.ev('grab', { id: g.id, k: o[0], at: b.at, i: b.slot }); g.st = b.list.length ? 'walk' : 'pick'; g.t = 0; return true; }
    if (g.st === 'want') { X.walk(g, v, dt); if (seek(S, b.at, g) >= 0) { g.st = 'walk'; return true; } if (g.t >= Q.wait || S.day.st !== 'open') { gone(S, g); g.st = 'pick'; } return true; }
    if (g.st === 'review' && b.eat && (C.dine.on(S) ? b.eats : b.dish)) { if (g.t < F.guest.review || C.conv.heat(S, g)) return true; if (C.line.free(S) && C.dine.room(S) && X.takeSeat(S, g)) return true; g.st = 'hold'; g.t = 0; if (C.line.on(S)) C.line.join(S, g); return true; }
    if (g.st === 'hold') { if (g.qn) { if (C.line.step(S, g, dt, av, qi)) return true; } else if (C.line.free(S) && C.dine.room(S) && X.takeSeat(S, g)) return true; if ((g.qn ? g.wt : g.t) >= Q.hold) { b.eat = 0; C.dine.note(S, 'n'); if (C.rset.on(S)) X.note(S, g, 'z'); X.leave(S, g, 'leave', ''); return true; } if (g.qn) return true; o = R.entry(S); X.standBy(S, g, o[0], o[1], qi.w++, av); X.walk(g, v, dt); return true; } // 沒有座位：等一下，還是沒有就外帶
    if (g.st === 'seat') { if (!X.walk(g, v, dt)) return true; X.sit(S, g); g.st = 'eat'; g.t = 0; g.ate = 1; g.wait = C.dine.on(S) && b.eats ? C.dine.begin(S, g) : X.between(S, F.guest.eat); return true; } if (g.st === 'eat') { if (g.t >= g.wait) { if (g.tn) X.off(S, g); if (!X.trip(S, g, 3, { st: 'leave' })) X.leave(S, g, 'leave', ''); } return true; } return false;
  }
  function back(S, g) { // 沒有結帳就離開：放回原來的格子，格子不能放就退回倉庫
    if (!g.buy) return; g.buy.cart.forEach(function (c) { var s = sh(S, c[3]); if (s && !s.on[c[4]] && !(C.stk.slots(S, c[3]) || {})[c[4]] && s.set[c[4]] === c[0]) s.on[c[4]] = [c[0], c[2], c[5]].concat(c.length > 6 ? [c[6]] : []); else put(S, c[0], 1, c[2], c[6]); }); g.buy.cart = []; delete g.buy.tk; delete g.buy.bk;
  }
  /* 結帳：收入、成本、經驗都只在這裡記一次；同一位客人的流水編號固定，所以不可能收兩次 */
  function checkout(S, g) {
    var b = g.buy, s = S.day.s, V = S.day.ev, wr = C.cake.due(S, b), v = 0, c = 0, x = 0, r = 0, n = b.cart.length, sat; if (!n) return null; b.cart.forEach(function (o) { var q = C.goods[o[0]]; v += o[1]; c += o[2]; r += o[1] / q.price; x += q.dish ? E.gain(S, o[0]) * Q.exp : q.price * Q.expBuy; });
    v = Math.round(v * (V ? V.inc : 1)) + wr; if (!E.post(S, 'shop-' + S.day.no + '-' + g.id, 'sale', v, b.cart.map(function (o) { return o[0]; }).join(' '))) return null; c += C.cake.wrap(S, b);
    C.land.earn(S, v); s.inc += v; s.ing += c; s.sold++; s.shop = (s.shop || 0) + v; s.pcs = (s.pcs || 0) + n; S.tot.sold++; S.tot.shop = (S.tot.shop || 0) + n; b.cart.forEach(function (o) { C.sw.note(S, o[0], 1); if (C.goods[o[0]].dish) C.event.sold(S, o[0]); else C.event.sold(S, ''); if (!b.dish && C.goods[o[0]].dish && C.dine.can(o[0])) b.dish = o[0]; });
    sat = 100 - b.miss * 22 - b.dear * 8 - Math.max(0, r / n - 1) * 40 - Math.min(25, Math.max(0, S.now - b.t - 15) * 0.8); sat = Math.round(Math.max(0, Math.min(100, sat * 0.8 + M.decor(S) * 0.1 + M.clean(S) * 0.1))); C.rep.cart(S, b, v - wr, sat); C.cake.book(S, b, wr); C.conv.paid(S, g, n); C.dine.paid(S, b); b.cart = []; g.sat = sat; return { v: v, n: n, exp: Math.max(1, Math.round(x * (V ? V.exp : 1))) };
  }

  /* ---------- 補貨員：先到取貨點從倉庫拿商品，再走到貨架一件一件放 ---------- */
  function depot(S) { return R.as(S, 0, function () { return depot_(S); }); }
  function depot_(S) { return R.memo(S, 'depot', function () { var e = R.entry(S), L = S.items.filter(function (it) { return it.k === 'pantry'; }), i, p; for (i = 0; i < L.length; i++) { p = R.near(S, e[0], e[1], R.spots(S, L[i])); if (p) return p; } return e; }); } // 有食材層架就在那裡取貨，沒有就在門口
  function rank(S, id) { var i = info(S, id); return i.n ? i.n / i.max : -1; } // 越小越急：先補全空的，再補庫存低的
  function work(S, w, j, t) { // 走到定位之後的動作；回傳 done、did 或空字串（還沒做完）
    var s = sh(S, j.ref), P = F.shop, i, k, c, p; if (!s) return 'done';
    if (!w.step) { if (t < P.load) return ''; w.box = []; lack(S, j.ref, w).forEach(function (a) { if (w.box.length >= P.box + (w.ab || 3)) return; k = s.set[a]; c = j.rk ? pull(S, k, j.rk) : out(S, k); if (c >= 0) w.box.push(C.goods[k].keep ? [k, c, LOT] : [k, c]); }); if (!w.box.length) return 'done'; p = R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, item(S, j.ref))); if (!p) return 'done'; w.step = 1; w.st = 'go'; w.tx = null; X.go(S, w, p[0], p[1]); return ''; }
    if (t < P.lay) return ''; w.t = 0; var u = C.stk.slots(S, j.ref) || {}; for (i = 0; i < cap(S, j.ref); i++) if (!s.on[i] && !u[i]) for (k = 0; k < w.box.length; k++) if (w.box[k][0] === s.set[i]) { c = w.box.splice(k, 1)[0]; s.on[i] = [c[0], c[1], ++S.seq].concat(c.length > 2 ? [c[2]] : []); X.ev('fill', { id: j.ref, L: [i], by: w.id }); w.put = 1; return w.box.length ? '' : 'did'; } return w.put ? 'did' : 'done'; // 放不下的由 unbox 退回倉庫
  }
  function unbox(S, w) { if (!w.box) return; w.box.forEach(function (b) { put(S, b[0], 1, b[1], b[2]); }); delete w.box; delete w.put; delete w.to; delete w.hl; }

  /* ---------- 甜點師（廚師、咖啡師）：貨架缺自製商品時批量做，做好端去貨架 ---------- */
  function share(S, k) { // 每座櫃子還要幾件：倉庫、製作中、搬運中的成品先分給低於最低庫存的櫃子，每一件只分一次
    var c = count(S, k), pool = c.wh + c.bake + c.box + reserve(S, k), L = []; list(S).forEach(function (it, i) { var m = !shut(S, it.id) && sold(S, it, k) && reach(S, it) ? slots(S, it.id, k) : 0, a; if (!m) return; a = aim(S, it.id, k); L.push({ id: it.id, i: i, on: m - gaps(S, it.id).filter(function (x) { return sh(S, it.id).set[x] === k; }).length, min: a[0], max: a[1], get: 0, need: 0 }); });
    L.sort(function (x, y) { return (x.on - x.min) - (y.on - y.min) || x.i - y.i; }).forEach(function (x) { x.get = Math.max(0, Math.min(pool, x.max - x.on)); pool -= x.get; if (x.on + x.get < x.min) x.need = x.max - x.on - x.get; }); return L;
  }
  function short(S, k) { if (C.goods[k].bday) return C.bday.short(S, k); var n = short_(S, k), m = C.cake.more(S, k); return m ? Math.max(0, n) + m : n; } // 整顆蛋糕要再加上切片用掉的
  function short_(S, k) { if (F.tgt && S.shop && S.shop.tg) return share(S, k).reduce(function (s, x) { return s + x.need; }, 0); var n = 0, a; list(S).forEach(function (it) { if (!shut(S, it.id)) gaps(S, it.id).forEach(function (i) { if (sh(S, it.id).set[i] === k && sold(S, it, k) && reach(S, it)) n++; }); }); a = count(S, k); return n - a.wh - a.bake - a.box - reserve(S, k); } // 還要再做幾份才補得滿
  function makes(S) { // 貨架上設定要賣、自己會做、也有設備的商品。和點餐菜單無關
    if (!F.supply || get(S).view) return []; var o = {}; list(S).forEach(function (it) { if (!shut(S, it.id)) sh(S, it.id).set.slice(0, cap(S, it.id)).forEach(function (k) { if (k && C.goods[k].cut) { if (!sold(S, it, k) || no(S, 'auto', k) || !C.cake.able(S)) return; k = C.goods[k].cut; } else if (k && !sold(S, it, k)) return; if (k && C.goods[k].dish && !no(S, 'make', k) && !no(S, 'auto', k) && S.lv >= C.goods[k].lv && R.role(S, C.rec(k).eq).length) o[k] = 1; }); }); if (C.cake.able(S)) C.sliced(S).forEach(function (k) { var w = C.goods[k].cut; if (!no(S, 'auto', k) && !no(S, 'make', w) && !no(S, 'auto', w) && R.role(S, C.rec(w).eq).length) o[w] = 1; }); C.bday.wants(S).forEach(function (k) { o[k] = 1; }); return Object.keys(o);
  }
  function spare(S) { var o = {}; (F.supply ? C.sim.menu(S) : Object.keys(C.dish)).forEach(function (d) { Object.keys(C.dish[d].use).forEach(function (i) { o[i] = Q.spare; }); }); return o; } // 要留給點餐的原料；菜單用不到的不用留
  function amount(S, k) { var u = C.rec(k).use; if (!u) return 0; var n = Math.min(most(k), short(S, k)), lim = function (f) { return Object.keys(u).reduce(function (m, i) { return Math.min(m, Math.floor((E.have(S, i) - f(i)) / u[i])); }, n); }, lo, sp; if (n <= 0) return 0; lo = Math.max(0, lim(function () { return Q.spare; })); if (lo === Math.max(0, lim(function () { return 0; }))) return lo; sp = spare(S); return Math.max(0, lim(function (i) { return sp[i] || 0; })); } // 留不留都一樣多時，不必翻整張菜單
  function canBatch(S, ref) { var p = ref.split('/'), it = item(S, p[0]), g = has(C.goods, p[1]) && C.goods[p[1]]; return !!(it && g && g.dish && S.lv >= g.lv && !no(S, 'make', p[1]) && !no(S, 'auto', p[1]) && C.fu[it.k].role === C.rec(p[1]).eq && !bakeAt(S, p[0]) && amount(S, p[1]) > 0); }
  function batches(S, w, freeEq) { // [[設備/商品, 急不急]…]
    if (!S.shop || S.shop.view) return []; var o = [], seen = {}, see = function (k) { if (k && C.goods[k].cut) { if (no(S, 'auto', k)) return; k = C.goods[k].cut; } if (!k || seen[k] || !C.goods[k].dish || no(S, 'make', k) || no(S, 'auto', k)) return; seen[k] = 1; var r = C.rec(k).eq, q; if (C.job[w.k].can.indexOf(r) < 0 || w.off[r] || S.lv < C.goods[k].lv || !amount(S, k) || S.jobs.some(function (j) { return j.k === 'batch' && j.ref.split('/')[1] === k; })) return; q = freeEq(S, r).filter(function (e) { return !bakeAt(S, e.id) && (!byOf(S, k) || byOf(S, k) === e.id); })[0]; if (q) o.push([q.id + '/' + k, C.goods[k].bday ? -99 : -short(S, k)]); }; C.bday.wants(S).forEach(see); C.sliced(S).forEach(see); list(S).forEach(function (it) { if (!shut(S, it.id)) sh(S, it.id).set.slice(0, cap(S, it.id)).forEach(see); }); return o;
  }
  function start(S, w, j, t) { var p = j.ref.split('/'), n; if (t < Q.load * 2) return ''; n = canBatch(S, j.ref) ? amount(S, p[1]) : 0; return n && !bake(S, p[0], p[1], n) ? 'did' : 'done'; }
  function baked(S, id) { return get(S).bake.filter(function (b) { return b.id === id && b.ok; })[0]; }
  function ready(S, id) { var b = baked(S, id); return b ? item(S, b.eq) : null; } // 這批成品在哪台設備上
  function rackOf(S, w, k) { var b = null, bd = 1e9, h = R.here(S, w); if (no(S, 'fill', k)) return b; list(S).forEach(function (it) { var s = sh(S, it.id), p, d; if (shut(S, it.id) || !sold(S, it, k) || !holes(S, it.id).some(function (i) { return s.set[i] === k; })) return; p = R.near(S, h[0], h[1], R.spots(S, it)); if (!p) return; d = R.dist(S, p[0], p[1])[h[1] * S.W + h[0]]; if (C.area.custom(S, w)) { p = C.area.tier(S, w, 'tray', it); if (p > 2 || p === 2 && w.help === 0) return; p = R.near(S, h[0], h[1], R.spots(S, it)); d += C.area.tier(S, w, 'tray', it) * 1e5; } if (d < bd) { bd = d; b = [it.id, p]; } }); return b; }
  function trays(S, w) { return get(S).view ? [] : get(S).bake.filter(function (b) { return b.ok && C.job[w.k].can.indexOf(C.rec(b.dish).eq) >= 0 && !w.off[C.rec(b.dish).eq] && (left(S) > 0 || rackOf(S, w, b.dish)); }).map(function (b) { return b.id; }); }
  function tray(S, w, j, t) {
    var b, k, q, s, i, n; if (!w.step) { if (t < Q.load) return ''; b = baked(S, j.ref); if (!b) return 'done'; k = b.dish; n = Math.min(b.n, Q.box + (w.ab || 3)); q = rackOf(S, w, k); if (!q) n = Math.min(n, Math.max(0, left(S))); if (n < 1) return 'done'; w.box = []; while (n--) w.box.push([k, takeOne(b)].concat(aged(b))); if (!b.n) S.shop.bake.splice(S.shop.bake.indexOf(b), 1); if (!q) return 'did'; }
    else { if (t < Q.lay) return ''; w.t = 0; s = sh(S, w.to); k = w.box[0][0]; i = s ? holes(S, w.to).filter(function (a) { return s.set[a] === k; })[0] : undefined; if (i !== undefined) { b = w.box.pop(); s.on[i] = [b[0], b[1], ++S.seq].concat(b.length > 2 ? [b[2]] : []); X.ev('fill', { id: w.to, L: [i], by: w.id }); return w.box.length ? '' : 'did'; } q = rackOf(S, w, k); if (!q) return 'did'; } // 貨架都滿了，剩下的放倉庫
    w.to = q[0]; w.step = 1; w.st = 'go'; w.tx = null; X.go(S, w, q[1][0], q[1][1]); return '';
  }

  /* ---------- 每一步 ---------- */
  function step(S, dt) {
    var P = S.shop, n; if (!P) return; ride(S, dt); P.bake.forEach(function (b) { if (!b.ok && (b.t += dt) >= b.sec) { b.t = b.sec; b.ok = 1; X.ev('baked', { eq: b.eq, k: b.dish }); } }); C.stk.step(S);
    if (S.day.st !== 'open' || S.hold || P.view || !R.role(S, 'shelf').length || (P.next -= dt) > 0) return; P.next = 5; if (!M.passable(S)) return; n = flow(S); if (!(n > 0)) return; P.next = 60 / n * (0.55 + X.rnd(S) * 0.9); if (S.guests.filter(function (g) { return g.buy && (!g.wc || g.rt && g.rt.st === 'pick'); }).length < Math.min(crowd(S)[2], 3 + list(S).length * 2)) spawn(S);
  }
  function tidy(S) { // 讀檔：看不懂的目標庫存和指定設備拿掉
    var P = S.shop, obj = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); }, int = function (v) { return typeof v === 'number' && v >= 1 && v === Math.floor(v); }; if (!P) return; if (P.rc !== undefined && !S.items.some(function (i) { return i.id === P.rc && i.k === 'flatcart'; })) delete P.rc; if (P.pk !== undefined && !(F.cake && int(P.pk) && P.pk <= F.cake.wrap.max)) delete P.pk;
    if (P.tg !== undefined) { if (!obj(P.tg)) delete P.tg; else { Object.keys(P.tg).forEach(function (id) { var o = P.tg[id]; if (!obj(o) || !has(P.shelf, id)) { delete P.tg[id]; return; } Object.keys(o).forEach(function (k) { var v = o[k]; if (!has(C.goods, k) || !Array.isArray(v) || v.length !== 2 || !int(v[0]) || !int(v[1]) || v[0] > v[1]) delete o[k]; }); if (!Object.keys(o).length) delete P.tg[id]; }); if (!Object.keys(P.tg).length) delete P.tg; } }
    if (P.by !== undefined) { if (!obj(P.by)) delete P.by; else { Object.keys(P.by).forEach(function (k) { if (!has(C.goods, k) || !C.goods[k].dish || !S.items.some(function (i) { return i.id === P.by[k] && C.fu[i.k].role === C.rec(k).eq; })) delete P.by[k]; }); if (!Object.keys(P.by).length) delete P.by; } }
  }
  function view(S) { var P = get(S); return { wh: P.wh, goods: {}, shelf: JSON.parse(JSON.stringify(P.shelf)), price: Object.assign({}, P.price), bake: [], kept: {}, next: 1e9, view: 1 }; } // 參觀用：看得到貨架上的商品，但不會有人來買
  function valid(S) { // 讀檔時檢查；沒有貨架的舊存檔直接通過
    var P = S.shop, g = function (k) { return has(C.goods, k); }; if (!P) return true; if (P.ship && !(Array.isArray(P.ship) && P.ship.every(function (x) { return supplier(x.sup) && x.sec > 0 && x.n > 0 && Object.keys(x.cart).every(g); }))) return false; if (!Q.wh[P.wh] || !P.goods || !P.shelf || !P.price || !Array.isArray(P.bake) || !P.kept) return false;
    return Object.keys(P.goods).every(function (k) { return g(k) && P.goods[k][0] > 0 && P.goods[k][1] >= 0; }) && Object.keys(P.price).every(g) && P.bake.every(function (b) { return g(b.dish) && b.n > 0; }) && Object.keys(P.shelf).every(function (i) { var s = P.shelf[i]; return s && s.lv >= 1 && Array.isArray(s.set) && Array.isArray(s.on) && s.set.every(function (k) { return !k || g(k); }) && s.on.every(function (o) { return !o || g(o[0]); }); });
  }
  function onRack(S, k) { var b = null; list(S).forEach(function (it) { sh(S, it.id).on.forEach(function (o, i) { if (o && o[0] === k && (!b || o[3] < b[2])) b = [it.id, i, o[3]]; }); }); return b; } // 櫃子上最舊的一件：[櫃子, 第幾格, 哪一天做的]
  function slice(S, k, rack) { // 倉庫裡最舊的一顆換成切片：件數、成本、日期一次換好，不會有兩份。rack：倉庫沒有時可以拿櫃子上的（店主自己按的才可以）
    var w = C.goods[k].cut, c, b; if (left(S) < F.cake.cut - 1) return false; c = out(S, w); if (c < 0 && rack && (b = onRack(S, w)) && left(S) >= F.cake.cut) { var s = sh(S, b[0]); c = s.on[b[1]][1]; LOT = s.on[b[1]][3]; s.on[b[1]] = 0; } if (c < 0) return false; put(S, k, F.cake.cut, c, LOT); return true; // 一片一片拿的時候成本平均分，尾數留在最後一片
  }
  C.shop = { liked: liked, put: put, make: make, onRack: onRack, slice: slice, most: most, reserve: reserve, source: source, dock: dock, landed: landed, canHaul: canHaul, hauls: hauls, haul: haul, setDock: setDock, slots: slots, aim: aim, holes: holes, under: under, setTg: setTg, setBy: setBy, byOf: byOf, held: held, share: share, tidy: tidy, makes: makes, crowd: crowd, ships: ships, supplier: supplier, quote: quote, order: order, ride: ride, pass: pass, restock: restock, spoil: spoil, last: last, today: today, short: short, canBatch: canBatch, batches: batches, start: start, ready: ready, trays: trays, rackOf: rackOf, tray: tray, from: from, fit: fit, get: get, sh: sh, conf: conf, list: list, size: size, cap: cap, room: room, total: total, left: left, have: have, value: value, count: count, stock: stock, bill: bill, whUp: whUp, add: add, busy: busy, drop: drop, set: set, gaps: gaps, lack: lack, fill: fill, off: off, price: price, limit: limit, setPrice: setPrice, upCost: upCost, up: up, info: info, bakeSec: bakeSec, bakeAt: bakeAt, bake: bake, bakeGet: bakeGet, out: out, reach: reach, sells: sells, flow: flow, spawn: spawn, wish: wish, guest: guest, back: back, checkout: checkout, depot: depot, rank: rank, work: work, unbox: unbox, step: step, view: view, valid: valid };
})(typeof window !== 'undefined' ? window : globalThis);
/* 商品經營設定（規則 27）：每種商品各自的開關，互不影響。只記「關掉」的：S.sw＝{ 開關: {商品: 1} }，沒有記就是打開。
 * make 可以製作、disp 展示櫃販售、shelf 一般貨架販售、auto 自動製作、fill 自動補貨、buy 進貨商品自動進貨、ing 原料自動進貨。點餐菜單沿用 S.menu。
 * 任何販售開關都不會影響原料；關掉不會刪除庫存。S.gd＝{ no 第幾個營業日, k: {商品: [點餐賣出, 貨架賣出]} }，只留一天。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, KEY = ['make', 'disp', 'shelf', 'auto', 'fill', 'buy', 'ing'];
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function off(S, t, k) { return !!F.sw && !S.race && !!S.sw && has(S.sw, t) && has(S.sw[t], k); }
  function show(k) { var t = C.fu[k].shelf.take; return t.some(function (x) { return x === 'cake' || x === 'drink' || x === 'cold'; }) || t.length === 1 && (t[0] === 'bread' || t[0] === 'hot'); } // 展示櫃：蛋糕櫃、麵包展示架、熟食保溫櫃、冷藏櫃、冰台；其他是一般貨架
  function sold(S, it, k) { return !it || !off(S, show(it.k) ? 'disp' : 'shelf', k) && C.biz.sells(S, it, k); } // 這座貨架現在賣不賣這個商品
  function can(t, k) { // 這個商品有沒有這個開關
    if (t === 'ing') return has(C.ing, k); if (t === 'make') return has(C.dish, k) || has(C.goods, k) && !!C.goods[k].whole; var g = has(C.goods, k) && C.goods[k]; if (!g || g.bday) return false; if (t === 'auto') return !!g.dish; if (t === 'buy') return !g.dish; if (t === 'fill') return true;
    return (t === 'disp' || t === 'shelf') && Object.keys(C.fu).some(function (f) { return C.fu[f].shelf && show(f) === (t === 'disp') && C.fu[f].shelf.take.indexOf(g.type) >= 0; });
  }
  function rest(S, k) { return S.menu.some(function (d) { return d !== k && C.dish[d] && S.lv >= C.dish[d].lv && !off(S, 'make', d) && C.stk.mode(S, d) !== 2; }) || off(S, 'make', k); } // 沒有這一道，菜單上還有沒有能做的
  function set(S, t, k, v) {
    if (!F.sw) return '雲端還沒更新，暫時不能使用'; if (KEY.indexOf(t) < 0 || !can(t, k)) return '不正確的動作'; if (v) { if (off(S, t, k)) { delete S.sw[t][k]; if (!Object.keys(S.sw[t]).length) delete S.sw[t]; if (!Object.keys(S.sw).length) delete S.sw; } return ''; }
    if (off(S, t, k)) return ''; if (t === 'make' && S.menu.indexOf(k) >= 0 && !rest(S, k)) return '菜單至少要留一道可以製作的料理'; S.sw = S.sw || {}; S.sw[t] = has(S.sw, t) ? S.sw[t] : {}; S.sw[t][k] = 1; return '';
  }
  function note(S, k, i) { if (!F.sw || S.race) return; if (!S.gd || S.gd.no !== S.day.no) S.gd = { no: S.day.no, k: {} }; var q = S.gd.k; if (!has(q, k)) q[k] = [0, 0]; q[k][i]++; } // 付款完成才算賣出
  function today(S, k) { return S.gd && has(S.gd.k, k) ? S.gd.k[k] : [0, 0]; } // 打烊後顯示的是剛結束那一天
  function fit(S) { // 讀檔：看不懂的拿掉
    var obj = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); }, n = function (v) { return typeof v === 'number' && v >= 0 && v === Math.floor(v); }; if (S.sw !== undefined) { if (obj(S.sw)) Object.keys(S.sw).forEach(function (t) { var q = S.sw[t]; if (KEY.indexOf(t) < 0 || !obj(q)) { delete S.sw[t]; return; } Object.keys(q).forEach(function (k) { if (q[k] !== 1 || !can(t, k)) delete q[k]; }); if (!Object.keys(q).length) delete S.sw[t]; }); if (!obj(S.sw) || !Object.keys(S.sw).length) delete S.sw; }
    if (S.gd !== undefined) { if (!obj(S.gd) || !n(S.gd.no) || !obj(S.gd.k)) delete S.gd; else Object.keys(S.gd.k).forEach(function (k) { var v = S.gd.k[k]; if (!has(C.dish, k) && !has(C.goods, k) || !Array.isArray(v) || v.length !== 2 || !n(v[0]) || !n(v[1])) delete S.gd.k[k]; }); }
  }
  C.sw = { KEY: KEY, off: off, show: show, sold: sold, can: can, rest: rest, set: set, note: note, today: today, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* 自動進貨的門檻、預算、保留（規則 29）。只影響店長自動買，手動購買不受限制。只記改過的：
 * S.auto.li＝{原料: [低於幾份才買, 補到幾份]}、S.auto.lg＝{商品: 同上}，沒有記＝照統一數量；S.auto.bud 每個營業日的預算、S.auto.res 薪水以外再保留多少，沒有記＝不限、不保留。
 * S.day.au＝這個營業日自動買了多少錢、S.day.ad＝已經提醒過預算用完；新的營業日會重新計算。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, T = { ing: 'li', goods: 'lg' };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function can(t, k) { return t === 'ing' ? has(C.ing, k) : t === 'goods' && has(C.goods, k) && !C.goods[k].dish; }
  function own(S, t, k) { var o = F.pur && S.auto[T[t]]; return o && has(o, k) ? o[k] : null; }
  function line(S, t, k, n) { return own(S, t, k) || [n, n]; }        // [低於幾份才買, 補到幾份]；n＝統一數量
  function used(S) { return S.day.au || 0; }
  function left(S) { return F.pur && S.auto.bud ? Math.max(0, S.auto.bud - used(S)) : 1e15; } // 今天的預算還剩多少
  function most(S, keep, price, n, v) { // 現在最多可以自動買幾份；v＝同一批已經算進去的錢
    v = v || 0; var c = S.coin - keep - (F.pur && S.auto.res || 0) - v, b = left(S) - v, q = Math.min(n, Math.floor(c / price)); if (q > 0 && b < q * price) { q = Math.floor(b / price); if (!S.day.ad) { S.day.ad = 1; C.sim.kit.ev('budget', { n: S.auto.bud }); } } return Math.max(0, q);
  }
  function spend(S, c) { if (F.pur) S.day.au = used(S) + c; }
  function set(S, t, k, a, b) { // t：ing、goods 每一種的門檻（b＝0 恢復統一數量）；bud 預算、res 保留（金額放在 a）
    if (!F.pur) return '雲端還沒更新，暫時不能使用'; var A = S.auto, n = T[t]; if (t === 'bud' || t === 'res') { if (F.pur.step.indexOf(a) < 0) return '不正確的動作'; if (a) A[t] = a; else delete A[t]; if (t === 'bud') delete S.day.ad; return ''; }
    if (!n || typeof k !== 'string' || !can(t, k)) return '不正確的動作'; if (b === 0) { if (A[n]) { delete A[n][k]; if (!Object.keys(A[n]).length) delete A[n]; } return ''; } if (!(a >= 1 && b >= a && b <= F.pur[t])) return '「少於」要在 1 到「補到」之間，最多補到 ' + F.pur[t]; A[n] = A[n] || {}; A[n][k] = [a, b]; return '';
  }
  function fit(S) { // 讀檔：看不懂的拿掉
    var A = S.auto, Q = C.cfg.pur || { ing: 99, goods: 40, step: [] }, int = function (v) { return typeof v === 'number' && v >= 1 && v === Math.floor(v); }; ['bud', 'res'].forEach(function (t) { if (A[t] !== undefined && (!int(A[t]) || Q.step.length && Q.step.indexOf(A[t]) < 0)) delete A[t]; });
    Object.keys(T).forEach(function (t) { var n = T[t], o = A[n]; if (o === undefined) return; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete A[n]; return; } Object.keys(o).forEach(function (k) { var v = o[k]; if (!can(t, k) || !Array.isArray(v) || v.length !== 2 || !int(v[0]) || !int(v[1]) || v[0] > v[1] || v[1] > Q[t]) delete o[k]; }); if (!Object.keys(o).length) delete A[n]; });
  }
  C.pur = { own: own, line: line, used: used, left: left, most: most, spend: spend, set: set, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* 營業項目（規則 31）：一間店可以同時開好幾種。S.bz＝{ off: {關掉的項目: 1}, hot: 主打的項目 }，沒有記就是全部開著；工作區域的 b＝這一區是哪一種。
 * 一個商品可以屬於好幾種店，有一種開著就照賣。關掉只是客人不再買：商品、庫存、貨架、原料都不會動。關掉「咖啡館」＝不做餐飲，菜單留著但沒有人來點餐。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, T = C.bizType = {
    cafe: { name: '咖啡館', tip: '客人坐下點餐，要有廚房、座位和洗手間', on: 1 }, store: { name: '便利商店', tip: '零食、杯麵、熟食、飲料、麵包', on: 1 }, cake: { name: '蛋糕店', tip: '蛋糕和甜點', on: 1 }, grocery: { name: '雜貨店', tip: '生鮮、冷藏、食材和生活用品', on: 1 },
    fashion: { name: '服飾店', tip: '衣服、鞋帽和飾品' }, paper: { name: '文具店', tip: '手帳、筆記本和筆', on: 1 }, chinese: { name: '中式餐廳', tip: '中式料理和合菜' }, bake: { name: '烘焙坊', tip: '麵包和餅乾', on: 1 },
    drink: { name: '飲料店', tip: '瓶裝和自製飲料', on: 1 }, flower: { name: '花店', tip: '花束、盆栽和花草', on: 1 }, book: { name: '書店', tip: '繪本、故事書和圖鑑' }, gift: { name: '玩具禮品店', tip: '禮盒、吊飾和魔法道具', on: 1 }
  };
  var BY = { cake: ['cake'], bday: ['cake'], bread: ['bake', 'store'], drink: ['drink', 'store'], snack: ['store', 'grocery'], daily: ['grocery'], gift: ['gift'], fresh: ['grocery'], cold: ['grocery'], flower: ['flower'], magic: ['gift'], hot: ['store'] };
  var ONE = { lavender: ['flower'], x_lav: ['flower', 'gift'], notebook: ['paper'], h_book: ['paper', 'gift'], h_pen: ['paper', 'gift'], charm: ['gift'], honeypot: ['grocery'], jam: ['grocery'], s_blue: ['grocery'], h_towel: ['grocery', 'gift'], h_candle: ['grocery', 'gift'] };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function types(k) { if (has(ONE, k)) return ONE[k]; if (C.goods[k].type === 'cold' && C.goods[k].dish) return ['store']; if (C.goods[k].type === 'snack') { if (/^[rg]_/.test(k)) return ['grocery']; if (/^(n_|s_(chips|gummy|cereal|candy|bar)$)/.test(k)) return ['store']; } return BY[C.goods[k].type]; } // 這個商品算哪幾種店的
  function off(S, t) { return !!F.biz && !!S.bz && !!S.bz.off && has(S.bz.off, t); }
  function food(S) { return !off(S, 'cafe'); }
  function zone(S, it) { var L = S.areas || [], i; if (F.biz) for (i = 0; i < L.length; i++) if (L[i].b && C.area.over(L[i], it)) return L[i].b; return ''; } // 這座貨架在哪一種店的區域裡；沒有指定＝''
  function sells(S, it, k) { if (!F.biz || !S.bz || !S.bz.off) return true; var b = zone(S, it); return !(b && off(S, b)) && types(k).some(function (t) { return !off(S, t); }); }
  function weight(S, k) { var h = F.biz && S.bz && S.bz.hot; return h && types(k).indexOf(h) >= 0 ? F.biz.hot : 1; }
  /* 不做餐飲的店：前幾座基本貨架和基本商品 1 級就能買，價格不變 */
  function kit(S) { return !!F.biz && !food(S); }
  function racks(S) { var L = F.biz.kit.shelf; return S.items.filter(function (i) { return L.indexOf(i.k) >= 0; }).length + L.reduce(function (n, k) { return n + (S.bag.fu[k] || 0); }, 0); }
  function lvF(S, k) { return kit(S) && F.biz.kit.shelf.indexOf(k) >= 0 && racks(S) < F.biz.kit.n ? 1 : C.fu[k].lv; }
  function lvG(S, k) { return kit(S) && F.biz.kit.goods.indexOf(k) >= 0 ? 1 : C.goods[k].lv; }
  function stock(S) { return C.shop.total(S) + C.shop.ships(S).length + C.shop.list(S).reduce(function (n, it) { return n + C.shop.sh(S, it.id).on.filter(Boolean).length; }, 0); } // 還有沒有商品可以賣
  function open(S) { return Object.keys(T).filter(function (t) { return T[t].on && !off(S, t); }); }
  function trim(S) { if (S.bz.off && !Object.keys(S.bz.off).length) delete S.bz.off; if (!S.bz.hot) delete S.bz.hot; if (!Object.keys(S.bz).length) delete S.bz; }
  function set(S, op, v, on) {
    if (!F.biz) return '雲端還沒更新，暫時不能使用'; if (op === 'hot') { if (v && (!has(T, v) || !T[v].on || v === 'cafe')) return '不正確的動作'; if (v && off(S, v)) return '先打開「' + T[v].name + '」才能主打'; S.bz = S.bz || {}; S.bz.hot = v; trim(S); return ''; }
    if (op !== 'type' || on !== 0 && on !== 1 || !has(T, v)) return '不正確的動作'; if (!T[v].on) return '「' + T[v].name + '」還在準備中'; if (on === (off(S, v) ? 0 : 1)) return '';
    if (v === 'cafe' && (S.day.st !== 'closed' || S.guests.length)) return '打烊後才能改「咖啡館」'; if (!on && open(S).length < 2) return '至少要開一種'; S.bz = S.bz || {}; S.bz.off = S.bz.off || {};
    if (on) delete S.bz.off[v]; else { S.bz.off[v] = 1; if (S.bz.hot === v) delete S.bz.hot; } trim(S); return '';
  }
  function area(a, v) { if (!F.biz) return '雲端還沒更新，暫時不能使用'; if (v === '') { delete a.b; return ''; } if (typeof v !== 'string' || !has(T, v) || !T[v].on) return '不正確的動作'; a.b = v; return ''; }
  function fit(S) { // 讀檔：看不懂的拿掉
    (S.areas || []).forEach(function (a) { if (a.b !== undefined && !(typeof a.b === 'string' && has(T, a.b) && T[a.b].on)) delete a.b; }); if (S.bz === undefined) return; if (!obj(S.bz)) { delete S.bz; return; }
    Object.keys(S.bz).forEach(function (k) { if (k !== 'off' && k !== 'hot') delete S.bz[k]; }); if (!obj(S.bz.off)) delete S.bz.off; else Object.keys(S.bz.off).forEach(function (t) { if (S.bz.off[t] !== 1 || !has(T, t) || !T[t].on) delete S.bz.off[t]; }); if (!open(S).length) delete S.bz.off;
    var h = S.bz.hot; if (!(typeof h === 'string' && has(T, h) && T[h].on && h !== 'cafe' && !off(S, h))) delete S.bz.hot; trim(S);
  }
  C.biz = { types: types, off: off, food: food, zone: zone, sells: sells, weight: weight, kit: kit, racks: racks, lvF: lvF, lvG: lvG, stock: stock, open: open, set: set, area: area, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 各店報表（規則 32）：只記錄，不影響客人和收入 ----------
 * S.day.s.bz＝{店種: {i 收入、c 商品成本、n 件數、g 客人、s 滿意度總和、m 缺貨、w 報廢成本、q 結帳等候秒數、r 售價÷建議售價的百分比總和、f 料理品質總和、v 上菜速度總和、d 餐點數}}，沒有發生的不寫。
 * S.day.s.bi＝{店種: {商品: [件數, 收入]}}。每件商品只算一家店，所以各店收入加起來等於全店。薪水不另外存，顯示時才按收入比例分攤。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, T = C.bizType;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function kind(S, k, it) { var L = C.biz.types(k), z = it ? C.biz.zone(S, it) : '', h = S.bz && S.bz.hot; return z || (h && L.indexOf(h) >= 0 ? h : L.filter(function (t) { return !C.biz.off(S, t); })[0] || L[0]); } // 這件商品算哪家店：區域 → 主打 → 第一個開著的
  function add(S, t, k, v) { if (!F.rep || S.race || !v) return; var s = S.day.s, b = s.bz = s.bz || {}; b = b[t] = b[t] || {}; b[k] = (b[k] || 0) + v; }
  function item(S, t, k, v) { if (!F.rep || S.race) return; var s = S.day.s, b = s.bi = s.bi || {}; b = b[t] = b[t] || {}; if (!has(b, k)) b[k] = [0, 0]; b[k][0]++; b[k][1] += v; add(S, t, 'i', v); add(S, t, 'n', 1); }
  function dish(S, o, v) { C.want.add(S, o.dish, 0, 1); item(S, 'cafe', o.dish, v); add(S, 'cafe', 'c', o.cost); add(S, 'cafe', 'd', 1); if (o.sat) { add(S, 'cafe', 'f', o.sat.food); add(S, 'cafe', 'v', o.sat.speed); } }
  function cart(S, b, v, sat) { // 結帳的購物籃；活動加成四捨五入的尾數算在最後一件
    b.cart.forEach(function (o) { C.want.add(S, o[0], 0); }); if (!F.rep || S.race) return; var k = S.day.ev ? S.day.ev.inc : 1, left = v, seen = {}; b.cart.forEach(function (o, i) { var t = kind(S, o[0], R.get(S).id[o[3]]), x = i === b.cart.length - 1 ? left : Math.min(left, Math.round(o[1] * k)); left -= x; C.rset.count(S, o[3], 1, x); item(S, t, o[0], x); add(S, t, 'c', o[2]); add(S, t, 'r', Math.round(o[1] / C.goods[o[0]].price * 100)); seen[t] = 1; });
    Object.keys(seen).forEach(function (t) { add(S, t, 'g', 1); add(S, t, 's', sat); add(S, t, 'q', Math.max(0, Math.round(S.now - b.t))); });
  }
  function trim(S) { if (F.rep) S.hist.forEach(function (h, i) { var n = S.hist.length - i; if (n > F.rep.days) delete h.bz; if (n > F.rep.items) delete h.bi; }); }
  function split(s) { // 一個營業日的薪水按收入比例分給各店：尾數給收入最高的店，所以加起來一定等於全店。回傳 { w: {店種: 薪水}, left: 沒有分攤的 }
    var b = s.bz || {}, K = Object.keys(b).filter(function (t) { return b[t].i > 0; }), all = K.reduce(function (a, t) { return a + b[t].i; }, 0), o = {}, left = s.wage || 0, top; if (!all) return { w: o, left: left }; K.forEach(function (t) { o[t] = Math.floor((s.wage || 0) * b[t].i / all); left -= o[t]; if (!top || b[t].i > b[top].i) top = t; }); o[top] += left; return { w: o, left: 0 };
  }
  function sum(L) { // 好幾個營業日加總；只算有明細的日子
    var o = { days: 0, left: 0, inc: 0, wage: 0, t: {}, top: {} }; L.forEach(function (s) { if (!s || !s.bz) return; var q = split(s); o.days++; o.left += q.left; o.wage += s.wage || 0; o.inc += s.inc; Object.keys(s.bz).forEach(function (t) { var a = o.t[t] = o.t[t] || { i: 0, c: 0, n: 0, g: 0, s: 0, m: 0, w: 0, q: 0, r: 0, f: 0, v: 0, d: 0, p: 0 }; Object.keys(s.bz[t]).forEach(function (k) { a[k] += s.bz[t][k]; }); a.p += q.w[t] || 0; }); Object.keys(s.bi || {}).forEach(function (t) { var a = o.top[t] = o.top[t] || {}; Object.keys(s.bi[t]).forEach(function (k) { var x = a[k] = a[k] || [0, 0]; x[0] += s.bi[t][k][0]; x[1] += s.bi[t][k][1]; }); }); });
    Object.keys(o.t).forEach(function (t) { var a = o.t[t]; a.net = a.i - a.c - a.w - a.p; }); return o;
  }
  function now(S) { // 現在的貨架：每家店有幾格、放了幾件、幾種商品、占多大
    var o = {}, get = function (t) { return o[t] = o[t] || { cap: 0, on: 0, kind: {}, area: 0 }; }, Z = {}, P = C.shop; (S.areas || []).forEach(function (a) { if (a.b) a.r.forEach(function (r) { for (var x = r[0]; x < r[0] + r[2]; x++) for (var y = r[1]; y < r[1] + r[3]; y++) if (R.inside(S, x, y) && !has(Z, x + ',' + y)) Z[x + ',' + y] = a.b; }); }); Object.keys(Z).forEach(function (k) { get(Z[k]).area++; });
    var own = {}; Object.keys(o).forEach(function (t) { own[t] = 1; }); P.list(S).forEach(function (it) { var s = P.sh(S, it.id), m = P.cap(S, it.id), c = R.cells(it).length, i, k, t, n = 0, by = {}; for (i = 0; i < m; i++) { k = s.on[i] ? s.on[i][0] : s.set[i]; if (!k) continue; t = kind(S, k, it); n++; by[t] = (by[t] || 0) + 1; get(t).cap++; if (s.on[i]) { o[t].on++; o[t].kind[k] = 1; } } Object.keys(by).forEach(function (t) { if (!own[t]) o[t].area += c * by[t] / n; }); });
    if (!own.cafe && C.biz.food(S)) ['table', 'chair', 'oven', 'bar', 'stove'].forEach(function (r) { R.role(S, r).forEach(function (it) { get('cafe').area += R.cells(it).length; }); }); return o;
  }
  /* 商品需求（規則 44）：客人想要的每一件，最後怎麼了。只記錄，不影響客人和收入。
   * S.day.s.dm＝商品、S.day.s.dd＝餐點 {代號: [買到, 缺貨, 倉庫有貨但沒上架, 太貴, 改買別的, 走不到, 結帳等太久, 等太久沒做好, 想加點沒人來]}，後面的 0 不寫；S.day.s.wt＝[等餐秒數總和, 上菜份數]。 */
  function want(S, k, r, d) { if (!F.want || S.race || !k || !d && C.goods[k] && C.goods[k].bday) return; var s = S.day.s, o = d ? s.dd = s.dd || {} : s.dm = s.dm || {}, a = has(o, k) ? o[k] : o[k] = [0]; while (a.length <= r) a.push(0); a[r]++; }
  function quit(S, g) { // 沒付錢就離開：手上的商品、還沒上桌的餐點
    if (!F.want || S.race) return; if (g.st === 'pay' && g.buy) g.buy.cart.forEach(function (o) { want(S, o[0], 6); }); C.sim.bills(S, g).forEach(function (o) { want(S, o.dish, o.st === 'served' ? 6 : 7, 1); });
  }
  function all(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function wantFit(S) { // 打烊：每天只留最多人想要的幾種，過期的刪掉
    if (!F.want) return; var h = S.hist[S.hist.length - 1]; [['dm', F.want.goods], ['dd', F.want.dish]].forEach(function (q) { var o = h && h[q[0]]; if (o) Object.keys(o).sort(function (a, b) { return all(o[b]) - all(o[a]) || (a < b ? -1 : 1); }).slice(q[1]).forEach(function (k) { delete o[k]; }); }); S.hist.forEach(function (x, i) { if (S.hist.length - i > F.want.days) { delete x.dm; delete x.dd; } });
  }
  function wantSum(L, d) { var o = {}; L.forEach(function (s) { var q = s && s[d ? 'dd' : 'dm']; if (q) Object.keys(q).forEach(function (k) { var a = o[k] = o[k] || [0, 0, 0, 0, 0, 0, 0, 0, 0]; q[k].forEach(function (v, i) { a[i] += v; }); }); }); return o; }
  /* ---------- 常客（規則 45）：來的客人總數、種類、耐心、預算都照原本的，只決定「這一位是不是以前來過的人」，不用營業的亂數，所以收入不變 ----------
   * S.reg＝{常客編號: {k 客人種類, n 來店次數, a 第一次來的營業日, d 最近一次, v 累積消費, l 好感度 0～100, s 上次滿意度, b 上次最不滿的事, m 上次沒買到的商品, g {商品: 次數}, f {餐點: 次數}}}；編號就是第一次來店時的客人編號，造型由它決定。
   * 客人身上：g.rg 是哪位常客、g.fr 是哪位常客的朋友、g.pv 這次付了多少。S.pal＝下一位客人是誰的朋友。S.day.s.rg、rn＝今天回訪、新增的常客人數。 */
  function dice(a, b) { var h = Math.imul((a | 0) + 0x6D2B79F5, 0x9E3779B1) ^ Math.imul(b + 1, 0x85EBCA6B); h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); h = Math.imul(h ^ h >>> 12, 0x297A2D39); return ((h ^ h >>> 15) >>> 0) / 4294967296; }
  function ron(S) { return F.reg && !S.race && S.day.no > 0; }
  function come(S, g) { // 新來的客人：可能是常客、常客的朋友
    if (!ron(S)) return; var B = S.reg, r, L, i, here = {}; if (S.pal) { g.fr = S.pal; delete S.pal; return; } if (!B) return; S.guests.forEach(function (x) { if (x.rg) here[x.rg] = 1; });
    L = Object.keys(B).filter(function (k) { return B[k].k === g.k && B[k].d < S.day.no && !here[k]; }); if (!L.length) return; i = L[Math.floor(dice(S.seq, 1) * L.length)]; r = B[i]; if (dice(S.seq, 2) >= r.l / 100 * F.reg.back) return; g.rg = i; S.day.s.rg = (S.day.s.rg || 0) + 1; if (r.l >= F.reg.pal[0] && r.n >= F.reg.pal[1] && dice(S.seq, 3) < F.reg.pal[2]) { S.pal = i; g.pl = 1; }
  }
  function spend(S, id, v) { if (!F.reg || S.race) return; var g = S.guests.filter(function (x) { return x.id === id; })[0]; if (g) g.pv = (g.pv || 0) + v; }
  function part(S, g, v, ok, L) { // 離店：更新或加入常客。v 滿意度、ok 有付錢、L 買到的東西
    if (!ron(S)) return; var Q = F.reg, B = S.reg, r = g.rg && B && B[g.rg], bad = 0, n, i, miss = ''; (g.ev || []).forEach(function (e) { var p = 'jwpsckohetblamzxH'.indexOf(e[0]); if (p >= 0 && (!bad || p < bad[0])) bad = [p, e[0]]; if (e[0] === 'k' && typeof e[2] === 'string' && has(C.goods, e[2])) miss = e[2]; });
    if (!r) { if (g.rg || g.bd || !ok || v < Q.join[0] || dice(parseInt(g.id.slice(1), 10), 4) >= Q.join[1]) return; B = S.reg = B || {}; if (Object.keys(B).length >= Q.max && !room(S)) return; r = B[g.id] = { k: g.k, n: 0, a: S.day.no, d: 0, v: 0, l: Q.start }; S.day.s.rn = (S.day.s.rn || 0) + 1; }
    r.n++; r.d = S.day.no; r.v += Math.round(g.pv || 0); r.s = v; if (bad) r.b = bad[1]; else delete r.b; if (miss) r.m = miss; else delete r.m; for (i = 0; i < Q.love.length; i++) if (v >= Q.love[i][0]) { n = Q.love[i][1]; break; } r.l = Math.max(0, Math.min(100, r.l + (ok ? n : Q.quit)));
    if (ok) L.forEach(function (k) { var o = g.buy ? 'g' : 'f', q = r[o] = r[o] || {}, K; q[k] = (q[k] || 0) + 1; K = Object.keys(q); if (K.length > Q.top) delete q[K.filter(function (x) { return x !== k; }).sort(function (a, b) { return q[a] - q[b] || (a < b ? -1 : 1); })[0]]; }); if (r.l < Q.gone) { delete B[g.rg || g.id]; if (!Object.keys(B).length) delete S.reg; }
  }
  function room(S) { // 名單滿了：最久沒來的讓位
    var B = S.reg, L = Object.keys(B).filter(function (k) { return S.day.no - B[k].d >= (B[k].l < 50 ? F.reg.full[0] : F.reg.full[1]); }).sort(function (a, b) { return B[a].d - B[b].d || B[a].l - B[b].l || (a < b ? -1 : 1); }); if (!L.length) return false; delete B[L[0]]; return true;
  }
  function fav(r, o) { var q = r && r[o]; return q ? Object.keys(q).sort(function (a, b) { return q[b] - q[a] || (a < b ? -1 : 1); })[0] : ''; }
  function regFit(S) {
    var B = S.reg, num = function (v, a, b) { return typeof v === 'number' && v >= a && v <= b; }, obj = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); }; if (S.pal !== undefined && typeof S.pal !== 'string') delete S.pal; if (B === undefined) return; if (!obj(B)) { delete S.reg; return; }
    Object.keys(B).forEach(function (k) { var r = B[k]; if (!/^g\d+$/.test(k) || !obj(r) || !has(C.guest, r.k) || !num(r.n, 0, 1e6) || !num(r.a, 0, 1e9) || !num(r.d, 0, 1e9) || !num(r.v, 0, 1e12) || !num(r.l, 0, 100)) { delete B[k]; return; } [['g', C.goods], ['f', C.dish]].forEach(function (q) { if (r[q[0]] === undefined) return; if (!obj(r[q[0]])) { delete r[q[0]]; return; } Object.keys(r[q[0]]).forEach(function (x) { if (!has(q[1], x) || !num(r[q[0]][x], 1, 1e6)) delete r[q[0]][x]; }); }); if (r.m !== undefined && !(typeof r.m === 'string' && has(C.goods, r.m))) delete r.m; }); if (!Object.keys(B).length) delete S.reg;
  }
  /* ---------- 心情和個性（規則 46）----------
   * g.fe＝現在的心情 0～100；g.md＝{代號: 這件事加減了多少}，同一件事只算一次，所以不會一直扣。判斷用的機率由客人編號固定算出，不動用營業的亂數。 */
  function mk() { return F.mind && F.mind.key || 'fe'; } // 規則 47 以前存在 g.mo，和微波爐的排隊號碼撞名，所以改名；雲端還是舊規則時沿用舊名稱，兩邊才對得起來
  function moodOf(g) { var v = g.md && g[mk()]; return typeof v === 'number' && v >= 0 && v <= 100 && !(g.mw && mk() === 'mo') ? v : undefined; }
  function nature(S, g) { // 個性：由編號固定算出；常客來很多次就是忠實熟客
    var r = g.rg && S && S.reg && S.reg[g.rg], s = (g.rg || g.id) + g.k, h = 7, i, a; if (r && F.reg && r.n + 1 >= F.reg.loyal) return 'loyal'; a = (C.fit[g.k] || 'easy').split(' '); for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return a[((h ^ h >>> 9) >>> 0) % a.length];
  }
  function luck(g, n) { return dice(parseInt(g.id.slice(1), 10), n); }
  function begin(S, g) { if (!F.mind || S.race) return; var r = g.rg && S.reg && S.reg[g.rg]; g[mk()] = Math.round(F.mind.start + (r ? (r.l - 50) * F.mind.reg : 0)); g.md = {}; }
  function hit(S, g, c) { var Q = F.mind, v = Q && Q.hit[c], t; if (!v || !g.md || g[mk()] === undefined || has(g.md, c) || Q.same[c] && has(g.md, Q.same[c])) return; t = C.nature[nature(S, g)]; v = Math.round(v * (t.care.indexOf(c) >= 0 ? Q.care : Q.rest) * (v > 0 ? t.good || 1 : t.bad || 1)); g.md[c] = v; g[mk()] = Math.max(0, Math.min(100, g[mk()] + v)); }
  function heal(S, g, c) { if (!F.mind || !g.md || g[mk()] === undefined || !has(g.md, c) || g.md[c] >= 0) return; var v = Math.round(-g.md[c] * F.mind.back); g.md[c] += v; g[mk()] = Math.min(100, g[mk()] + v); } // 問題解決了，恢復一部分
  function ease(g) { return g[mk()] === undefined || !F.mind ? 0 : Math.round(Math.max(-F.mind.lim, Math.min(F.mind.lim, (g[mk()] - F.mind.mid) * F.mind.k))); } // 心情換成滿意度
  function again(g) { var i, L = F.mind && F.mind.more; if (!L || g[mk()] === undefined) return 1; for (i = 0; i < L.length; i++) if (g[mk()] >= L[i][0]) return L[i][1]; return 1; }
  function half(S, g, c) { if (g.md && g.pat < g.max * F.mind.half) hit(S, g, c); }
  function giveUp(S, g, o) { var Q = F.mind; if (!Q || !g.md || g[mk()] === undefined || g.nq || !o || o.st !== 'new' || g[mk()] >= Q.quit[0] || g.pat >= g.max * Q.quit[1]) return false; g.nq = 1; return luck(g, 5) < Q.quit[2]; } // 很不滿：取消還沒開始做的餐點（只考慮一次）
  function basket(S, g) { // 逛貨架：心情很好多買一件；不滿就放棄還沒拿的。各只考慮一次
    var Q = F.mind, b = g.buy, L; if (!Q || !g.md || g[mk()] === undefined || g.bd || !b.cart.length) return; if (b.list.length && g[mk()] < Q.drop[0] && !b.gv) { b.gv = 1; if (luck(g, 6) < Q.drop[1]) b.list = []; } if (!b.list.length && g[mk()] >= Q.plus[0] && !b.xt) { b.xt = 1; if (luck(g, 7) < Q.plus[1]) { L = C.shop.liked(S, g); if (L) b.list = [L]; } }
  }
  function usual(S, g, L) { var r = F.mind && g.rg && S.reg && S.reg[g.rg], k = fav(r, 'f'); return k && L.indexOf(k) >= 0 && luck(g, 8) < F.mind.fav ? k : ''; } // 常客：跟上次一樣
  C.mind = { of: moodOf, key: mk, nature: nature, begin: begin, hit: hit, heal: heal, ease: ease, again: again, half: half, giveUp: giveUp, basket: basket, usual: usual };
  C.reg = { dice: dice, come: come, spend: spend, part: part, fav: fav, fit: regFit };
  C.want = { add: want, quit: quit, trim: wantFit, sum: wantSum, all: all };
  C.rep = { kind: kind, add: add, dish: dish, cart: cart, trim: trim, split: split, sum: sum, now: now };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 買完坐下吃（規則 33）：付款後才決定桌上有什麼，坐下吃不再收錢；比賽不啟用 ----------
 * 客人 g.buy.eats＝付過錢、要在店裡吃的商品；g.buy.w＝坐下後每一樣吃幾秒（吃到第幾樣由 g.t 算，不另外存）。
 * S.dine＝想內用的比例（%），沒有＝預設；S.day.s.di＝{i 內用、o 外帶、n 想內用但沒有座位} 各幾位。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid;
  function on(S) { return !!F.dine && !S.race; }
  function can(k) { return !C.goods[k].whole && /^(cake|bread|drink|hot)$/.test(C.goods[k].type) || C.goods[k].type === 'cold' && !!C.goods[k].dish || /^(n_|s_(chips|gummy|candy|bar)$)/.test(k); } // 這個商品能不能在店裡吃
  function sec(k) { var t = C.goods[k].type, Q = F.dine.sec; return t === 'drink' ? Q.drink : /^n_/.test(k) ? Q.noodle : t === 'snack' ? Q.snack : Q.food; }
  function rate(S) { return S.dine === undefined ? F.dine.def : S.dine; }
  function share(S) { return on(S) ? rate(S) / 100 : F.shop.eat; }
  function note(S, k) { if (!on(S)) return; var d = S.day.s.di = S.day.s.di || { i: 0, o: 0, n: 0 }; d[k]++; }
  function room(S) { if (!on(S) || !C.biz.food(S)) return true; return S.guests.filter(function (g) { return g.buy && g.seat; }).length < Math.max(1, Math.floor(R.seats(S).length * F.dine.half)); } // 有餐飲的店：留一半座位給點餐的客人
  function paid(S, b) { if (!on(S)) return; var L = b.eat ? b.cart.filter(function (o) { return can(o[0]) && !(b.tk && b.tk.indexOf(o[5]) >= 0); }).map(function (o) { return o[0]; }) : []; delete b.tk; if (L.length) { b.eats = L; if (C.rset.on(S) && !b.miss && S.now - b.t <= F.rack.quick) b.ez = 1; } else note(S, 'o'); } // b.ez：沒遇到缺貨、很快結完帳
  function begin(S, g) { // 坐下：決定每一樣吃多久；加起來太久就等比例縮短
    var b = g.buy, w = b.eats.map(function (k) { return C.sim.kit.between(S, sec(k)); }), n = w.reduce(function (a, x) { return a + x; }, 0), k = Math.min(1, F.dine.max / n); b.w = w.map(function (x) { return Math.round(x * k * 10) / 10; }); note(S, 'i'); if (C.conv.cozy(S, b)) C.sim.kit.note(S, g, 'y'); if (b.ez) C.sim.kit.note(S, g, 'u'); return Math.round(b.w.reduce(function (a, x) { return a + x; }, 0) * 10) / 10;
  }
  function done(g) { var b = g.buy, t = g.t, i = 0; if (!b || !b.w || g.st !== 'eat') return 0; while (i < b.w.length && t >= b.w[i]) t -= b.w[i++]; return i; } // 已經吃完幾樣
  function set(S, v) { if (!F.dine) return '雲端還沒更新，暫時不能使用'; if (F.dine.set.indexOf(v) < 0) return '不正確的動作'; if (v === F.dine.def) delete S.dine; else S.dine = v; return ''; }
  function fit(S) { if (S.dine !== undefined && (!F.dine || F.dine.set.indexOf(S.dine) < 0 || S.dine === F.dine.def)) delete S.dine; }
  C.dine = { on: on, can: can, rate: rate, share: share, note: note, room: room, paid: paid, begin: begin, done: done, set: set, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 每座櫃子的設定（規則 34） ----------
 * S.shop.rs＝{ 櫃子編號: {s: 1 只給員工, e: 1 只能外帶／2 只能內用, w: 指定補貨員, m: 剩多少％以下才補} }，只記和預設不同的。
 * S.day.s.rk＝{ 櫃子編號: [件數, 收入, 缺貨次數, 家具代號] }，付款才算；打烊後每天只留收入最高的幾座。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function on(S) { return !!F.rack && !S.race; }
  function any(S) { return on(S) && !!S.shop && !!S.shop.rs; }
  function get(S, id) { return any(S) && has(S.shop.rs, id) ? S.shop.rs[id] : {}; }
  function shut(S, id) { return !!get(S, id).s; }
  function use(S, id) { return get(S, id).u || 0; } // 成品給誰（規則 39）：0 零售和內用點餐共用、1 只零售、2 只給內用點餐
  function mode(S, id) { return get(S, id).e || 0; }
  function lets(S, it, k, g) { if (!it || !any(S)) return true; return !shut(S, it.id) && use(S, it.id) !== 2 && !(mode(S, it.id) === 2 && g && g.buy && !g.buy.eat && C.dine.can(k)); } // 只能內用：想帶走的客人不會拿
  function due(S, id) { var m = get(S, id).m || F.rack && F.rack.def || 75; return m > 99 ? 2 : m / 100; } // 剩多少以下才補；有空格就補＝永遠成立
  function able(w) { return !!w.k && C.job[w.k].can.indexOf('fill') >= 0; }
  function who(S, id) { var i = get(S, id).w, w = i && C.staff.get(S, i); return w && able(w) ? w : null; }
  function works(S, id) { var w = who(S, id); return w && C.staff.on(w) && !w.off.fill ? w : null; } // 沒上班、關掉補貨工作：當作沒有指定
  function mine(S, w, id) { return any(S) && works(S, id) === w; }
  function turn(S, w, id) { if (!any(S)) return true; var q = works(S, id); return !q || q === w; } // 輪得到這位員工補嗎
  function eats(S, id) { var t = C.shop.conf(S, id).take; return Object.keys(C.goods).some(function (k) { return t.indexOf(C.goods[k].type) >= 0 && C.dine.can(k); }); } // 這座放得下可以在店裡吃的商品嗎
  function meals(S, id) { var t = C.shop.conf(S, id).take; return Object.keys(C.goods).some(function (k) { return t.indexOf(C.goods[k].type) >= 0 && C.stk.can(k); }); } // 這座放得下可以供餐的成品嗎
  function drop(P, id) { if (!P.rs || !has(P.rs, id)) return; delete P.rs[id]; if (!Object.keys(P.rs).length) delete P.rs; }
  function put(S, id, k, v) { var P = S.shop, q; if (!v) { if (P.rs && has(P.rs, id)) { delete P.rs[id][k]; if (!Object.keys(P.rs[id]).length) drop(P, id); } return; } P.rs = P.rs || {}; q = P.rs[id] = has(P.rs, id) ? P.rs[id] : {}; q[k] = v; }
  function set(S, id, k, v) {
    if (!F.rack) return '雲端還沒更新，暫時不能使用'; if (!C.shop.sh(S, id)) return '找不到貨架'; var w, q;
    if (k === 's' && (v === 0 || v === 1)) { put(S, id, k, v); return ''; }
    if (k === 'e' && (v === 0 || v === 1 || v === 2)) { if (v && !eats(S, id)) return '這座貨架放的商品本來就只能帶走'; put(S, id, k, v); return ''; }
    if (k === 'u' && (v === 0 || v === 1 || v === 2)) { if (!F.stk) return '雲端還沒更新，暫時不能使用'; if (v && !meals(S, id)) return '這座貨架放的商品不在點餐菜單上'; put(S, id, k, v); return ''; }
    if (k === 'm' && F.rack.due.indexOf(v) >= 0) { put(S, id, k, v === F.rack.def ? 0 : v); return ''; }
    if (k === 'w' && typeof v === 'string') { w = v && C.staff.get(S, v); if (v && !w) return '找不到這位員工'; if (v && !able(w)) return C.job[w.k].name + '不會補貨'; put(S, id, k, v); return ''; }
    if (k === 'all' && v === 1) { q = get(S, id); if (q.s) return '「只給員工」不能套用到全部，不然客人沒有東西可以拿'; q = [q.e || 0, q.m || 0, q.u || 0]; C.shop.list(S).forEach(function (it) { put(S, it.id, 's', 0); put(S, it.id, 'e', eats(S, it.id) ? q[0] : 0); put(S, it.id, 'm', q[1]); if (F.stk) put(S, it.id, 'u', meals(S, it.id) ? q[2] : 0); }); return ''; }
    return '不正確的動作';
  }
  function purge(S) { var P = S.shop; if (P && P.rs) Object.keys(P.rs).forEach(function (id) { if (P.rs[id].w && !C.staff.get(S, P.rs[id].w)) put(S, id, 'w', ''); }); } // 員工離職
  function row(S, id) { var it = C.grid.get(S).id[id], s = S.day.s, q; if (!on(S) || !it || !C.fu[it.k].shelf) return null; q = s.rk = s.rk || {}; return q[id] = has(q, id) ? q[id] : [0, 0, 0, it.k]; }
  function count(S, id, n, v) { var r = row(S, id); if (r) { r[0] += n; r[1] += v; } }
  function miss(S, g) { var s = on(S) && C.shop.sh(S, g.buy.at), r; if (!s || s.set.indexOf(g.buy.list[0]) < 0) return; r = row(S, g.buy.at); if (r) r[2]++; }
  function best(o) { return Object.keys(o).sort(function (a, b) { return o[b][1] - o[a][1] || o[b][0] - o[a][0] || o[b][2] - o[a][2] || (a < b ? -1 : 1); }); }
  function trim(S) { if (on(S)) S.hist.forEach(function (h, i) { if (!h.rk) return; if (S.hist.length - i > F.rack.days) { delete h.rk; return; } best(h.rk).slice(F.rack.top).forEach(function (id) { delete h.rk[id]; }); }); }
  function sum(L) { var o = {}; L.forEach(function (s) { if (s && s.rk) Object.keys(s.rk).forEach(function (id) { var a = s.rk[id], b = o[id] = o[id] || [0, 0, 0, a[3]]; b[0] += a[0]; b[1] += a[1]; b[2] += a[2]; }); }); return o; }
  function rich(S, L) { // 買了兩種以上，而且開放的櫃子上有很多種商品
    if (!on(S) || L.every(function (k) { return k === L[0]; })) return false; var o = {}; C.shop.list(S).forEach(function (it) { if (!shut(S, it.id)) C.shop.sh(S, it.id).on.forEach(function (x) { if (x) o[x[0]] = 1; }); }); return Object.keys(o).length >= F.rack.rich;
  }
  function fit(S) { // 讀檔：看不懂的拿掉
    var P = S.shop; if (!P || P.rs === undefined) return; if (!F.rack || !obj(P.rs)) { delete P.rs; return; }
    Object.keys(P.rs).forEach(function (id) { var q = P.rs[id]; if (!obj(q) || !C.shop.sh(S, id)) { delete P.rs[id]; return; } Object.keys(q).forEach(function (k) { var v = q[k]; if (!(k === 's' && v === 1 || k === 'u' && F.stk && (v === 1 || v === 2) && meals(S, id) || k === 'e' && (v === 1 || v === 2) && eats(S, id) || k === 'm' && F.rack.due.indexOf(v) >= 0 && v !== F.rack.def || k === 'w' && typeof v === 'string' && C.staff.get(S, v) && able(C.staff.get(S, v)))) delete q[k]; }); if (!Object.keys(q).length) delete P.rs[id]; }); if (!Object.keys(P.rs).length) delete P.rs;
  }
  C.rset = { use: use, meals: meals, on: on, any: any, get: get, shut: shut, mode: mode, lets: lets, due: due, who: who, works: works, able: able, mine: mine, turn: turn, eats: eats, drop: drop, set: set, purge: purge, count: count, miss: miss, best: best, trim: trim, sum: sum, rich: rich, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 便利商店設備（規則 35）：購物籃架、微波爐台、自助結帳機。沒有擺就和以前完全一樣；比賽不啟用 ----------
 * 客人 g.buy.bk＝手上的籃子是哪一座的（還剩幾個由它算出來，不另外存），付款或離開就還回去；g.buy.ht＝已經決定過要不要加熱、g.buy.warm＝有加熱；g.mw、g.mo＝用哪一台微波爐、第幾個來的；g.sp＝自助結帳掃描了幾秒。
 * 客人 st：enter 進店 → basket 去拿籃子 → pick 開始逛；付款後 review → mq 排微波爐 → heat 加熱 → review 找座位。S.day.s.cv＝{b 拿籃子的客人、h 加熱次數、s 自助結帳人數}。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, X = C.sim.kit;
  function on(S) { return !!F.conv && !S.race; }
  function item(S, id) { return R.get(S).id[id]; }
  function count(S, k) { if (!on(S)) return; var d = S.day.s.cv = S.day.s.cv || { b: 0, h: 0, s: 0 }; d[k]++; }
  function near(S, g, r, ok) { // 最近的一座走得到、用得了的設備：[設備, 站的位置]
    var at = R.here(S, g), b = null, bd = 1e9; R.role(S, r).forEach(function (it) { if (!ok(it)) return; var p = R.near(S, at[0], at[1], R.spots(S, it)), d = p ? R.dist(S, p[0], p[1])[at[1] * S.W + at[0]] : -1; if (d >= 0 && d < bd) { bd = d; b = [it, p]; } }); return b;
  }
  /* 購物籃 */
  function left(S, id) { var it = item(S, id); return it ? F.conv.rack[it.k] - S.guests.filter(function (g) { return g.buy && g.buy.bk === id; }).length : 0; } // 這座還有幾個籃子
  function fetch(S, g) { var q = on(S) && near(S, g, 'basket', function (it) { return left(S, it.id) > 0; }); if (!q || !X.go(S, g, q[1][0], q[1][1])) return false; g.buy.bk = q[0].id; g.st = 'basket'; g.t = 0; return true; } // 決定去拿就先留一個，不會兩個人拿同一個
  function grab(S, g) { var b = g.buy, it = item(S, b.bk), z, L; g.st = 'pick'; g.t = 0; if (!it) { delete b.bk; return; } X.face(g, it.x, it.y); count(S, 'b'); z = X.rnd(S); L = C.shop.sells(S, g); if (L.length) C.shop.wish(S, g, L, z < F.conv.more[1] ? 2 : z < F.conv.more[0] ? 1 : 0); }
  function paid(S, g, n) { if (!g.buy.bk) return; if (on(S) && n >= F.conv.many) X.note(S, g, 'i', g.buy.bk, n); delete g.buy.bk; }
  /* 微波爐 */
  function cup(k) { return /^n_/.test(k); }
  function weight(S, k) { return on(S) && cup(k) && R.role(S, 'micro').some(function (it) { return C.shop.reach(S, it); }) ? F.conv.micro.w : 1; }
  function line(S, id) { return S.guests.filter(function (g) { return g.mw === id && (g.st === 'mq' || g.st === 'heat'); }).sort(function (a, b) { return a.mo - b.mo; }); }
  function heat(S, g) { // 付完錢、要內用、有買杯麵：先去加熱；排滿了就直接找座位
    var b = g.buy, q; if (!on(S) || b.ht || !b.eats || !b.eats.some(cup) || !R.role(S, 'micro').length) return false; b.ht = 1; q = near(S, g, 'micro', function (it) { return line(S, it.id).length <= F.conv.micro.max; }); if (!q) return false; g.mw = q[0].id; g.mo = ++S.seq; g.st = 'mq'; g.t = 0; return true;
  }
  function warm(S, g, dt, av) {
    var it = item(S, g.mw), p = it && R.spots(S, it)[0], i, v = F.guest.speed, end = function () { delete g.mw; delete g.mo; g.st = 'review'; g.t = F.guest.review; }; if (!p) return end(); if (g.st === 'heat') { if (g.t >= F.conv.micro.sec) { g.buy.warm = 1; count(S, 'h'); end(); } return; }
    i = line(S, g.mw).indexOf(g); if (i > 0) { if (g.t >= F.conv.micro.wait) return end(); X.standBy(S, g, p[0], p[1], i - 1, av); X.walk(g, v, dt); return; } if (!X.go(S, g, p[0], p[1])) return end(); if (X.walk(g, v, dt)) { X.face(g, it.x, it.y); g.st = 'heat'; g.t = 0; }
  }
  function cozy(S, b) { return on(S) && (!!b.warm || b.eats.some(function (k) { return C.goods[k].type === 'hot'; })); } // 吃到熱的
  /* 自助結帳 */
  function self(S, g) { var k = g && g.buy && S.regOf && S.regOf[g.id], it = k && item(S, k); return !!it && C.fu[it.k].role === 'self'; } // 這位客人排的是自助結帳機
  function scan(S, g, id) { return (F.conv.self.sec + F.conv.self.each * g.buy.cart.length) * C.econ.gearFx(S, id); } // 要掃描幾秒
  function rate(S) { return on(S) ? R.role(S, 'self').reduce(function (n, it) { return n + 60 / ((F.conv.self.sec + F.conv.self.each * 2) * C.econ.gearFx(S, it.id)); }, 0) : 0; } // 離線：每分鐘可以結幾位
  C.conv = { on: on, count: count, left: left, fetch: fetch, grab: grab, paid: paid, weight: weight, line: line, heat: heat, warm: warm, cozy: cozy, self: self, scan: scan, rate: rate };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 蛋糕店（規則 36）：整顆切片、禮盒包裝。沒有擺蛋糕裝飾台和包裝台，就和以前完全一樣；比賽不啟用 ----------
 * 切片工作：jobs 的 k＝slice、ref＝裝飾台/切片代號。做完的那一刻才從倉庫拿 1 顆、放回 6 片，中途取消不會少東西。
 * S.shop.pk＝包裝盒有幾份；客人 g.buy.wp＝1 想包裝（已經留一份）、2 包好整顆的、3 包好其他蛋糕的。S.day.s.ck＝{c 切了幾顆、w 包裝幾份、v 包裝收入}。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, E = C.econ, R = C.grid, X = C.sim.kit;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function on(S) { return !!F.cake && !S.race; }
  function item(S, id) { return R.get(S).id[id]; }
  function count(S, k, n) { var d = S.day.s.ck = S.day.s.ck || { c: 0, w: 0, v: 0 }; d[k] += n; }
  /* 切片 */
  function able(S) { return on(S) && R.role(S, 'cut').some(function (it) { return C.shop.reach(S, it); }); } // 有走得到的裝飾台
  function parse(S, ref) { var p = ref.split('/'), it = item(S, p[0]), g = has(C.goods, p[1]) && C.goods[p[1]]; return on(S) && it && C.fu[it.k].role === 'cut' && g && g.cut ? { it: it, k: p[1], w: g.cut } : null; }
  function can(S, ref) { if (C.bday.mine(ref)) return C.bday.can(S, ref); var q = parse(S, ref); return !!q && !!S.shop && !S.shop.view && S.lv >= C.goods[q.k].lv && (C.shop.have(S, q.w) > 0 && C.shop.left(S) >= F.cake.cut - 1 || rack(ref) && !!C.shop.onRack(S, q.w) && C.shop.left(S) >= F.cake.cut); }
  function rack(ref) { return !!F.bday && ref.split('/')[2] === 's'; } // 裝飾台/切片/s：倉庫沒有整顆時，可以拿櫃子上的（規則 38）
  function busy(S, j) { var t = j.ref.split('/')[0]; return S.jobs.some(function (x) { return x !== j && x.k === 'slice' && x.by && x.ref.split('/')[0] === t; }); } // 一座一次切一顆
  function spare(S, w) { // 整顆先留給要賣整顆的櫃子，剩下的才能切
    var c = C.shop.count(S, w); return Math.max(0, c.wh + c.bake + c.box + C.shop.reserve(S, w) - C.shop.share(S, w).reduce(function (n, x) { return n + x.get; }, 0));
  }
  function need(S, k) { return C.sw.off(S, 'auto', k) ? 0 : Math.max(0, C.shop.short(S, k), C.sliced(S).indexOf(k) >= 0 ? F.slc.keep - C.stk.free(S, k) : 0); } // 櫃子缺幾片；放在點餐菜單上的，店裡至少留幾片
  function slices(w) { return Object.keys(C.goods).filter(function (k) { return C.goods[k].cut === w; }); }
  function more(S, w) { if (!C.goods[w].whole || !S.shop || !able(S)) return 0; var n = slices(w).reduce(function (a, k) { return a + Math.ceil(need(S, k) / F.cake.cut); }, 0); return n ? Math.max(0, n - spare(S, w)) : 0; } // 為了切片還要多烤幾顆
  function list(S, w) { // 廚師自動切：[[裝飾台/切片, 急不急]…]
    if (!on(S) || !S.shop || S.shop.view || C.job[w.k].can.indexOf('oven') < 0 || w.off.oven || C.shop.left(S) < F.cake.cut - 1) return []; var T = R.role(S, 'cut').filter(function (it) { return !S.jobs.some(function (j) { return j.k === 'slice' && j.ref.split('/')[0] === it.id; }); }), seen = {}, o = []; if (!T.length) return o;
    var see = function (k) { var n, g = k && C.goods[k]; if (!g || !g.cut || seen[k]) return; seen[k] = 1; if (S.lv < g.lv || !C.shop.have(S, g.cut) || S.jobs.some(function (j) { return j.k === 'slice' && j.ref.split('/')[1] === k; })) return; n = need(S, k); if (!n || Math.min(C.shop.have(S, g.cut), spare(S, g.cut)) < 1) return; T.forEach(function (t) { o.push([t.id + '/' + k, -n]); }); }; C.sliced(S).forEach(see); C.shop.list(S).forEach(function (it) { C.shop.sh(S, it.id).set.slice(0, C.shop.cap(S, it.id)).forEach(see); }); return o;
  }
  function work(S, w, j) { if (C.bday.mine(j.ref)) return C.bday.work(S, w, j); var q; if (w.t < F.cake.sec) return ''; q = can(S, j.ref) && parse(S, j.ref); if (!q || !C.shop.slice(S, q.k, rack(j.ref))) return 'done'; count(S, 'c', 1); X.ev('cut', { at: q.it.id, k: q.k }); return 'did'; }
  /* 包裝 */
  function wraps(S) { return on(S) && R.role(S, 'wrap').length > 0 && R.role(S, 'register').length > 0; }
  function boxes(S) { return S.shop && S.shop.pk || 0; }
  function free(S) { return boxes(S) - S.guests.filter(function (g) { return g.buy && g.buy.wp === 1; }).length; } // 扣掉已經答應客人的
  function ask(S, g) { // 選完商品、去排隊之前：決定要不要包裝
    var b = g.buy, W = F.cake && F.cake.wrap, w, c; if (!wraps(S) || free(S) < 1) return; w = b.cart.some(function (o) { return C.goods[o[0]].whole; }); c = b.cart.some(function (o) { return C.goods[o[0]].type === 'cake' && (!b.eat || b.tk && b.tk.indexOf(o[5]) >= 0); }); if (!w && !c) return; if (X.rnd(S) < (w ? W.whole : W.other)) b.wp = 1;
  }
  function desks(S, g) { var L = R.role(S, 'register'); return !g.buy || (g.buy.wp || g.bd) && L.length ? L : L.concat(R.role(S, 'self')); } // 這位客人可以去哪些地方結帳
  function slow(g) { return g.buy.wp === 1 ? F.cake.wrap.sec : 0; }
  function due(S, b) { return b.wp === 1 && boxes(S) > 0 ? F.cake.wrap.fee : 0; } // 要加收多少
  function wrap(S, b) { if (!due(S, b)) { delete b.wp; return 0; } if (!--S.shop.pk) delete S.shop.pk; b.wp = b.cart.some(function (o) { return C.goods[o[0]].whole; }) ? 2 : 3; count(S, 'w', 1); count(S, 'v', F.cake.wrap.fee); return F.cake.wrap.cost; } // 付款成功才用掉盒子；回傳盒子成本
  function book(S, b, v) { if (!v) return; var o = b.cart.filter(function (x) { return C.goods[x[0]].type === 'cake'; })[0], t = C.rep.kind(S, o[0], item(S, o[3])); C.rep.add(S, t, 'i', v); C.rep.add(S, t, 'c', F.cake.wrap.cost); } // 各店報表：算給賣蛋糕的那一家
  function buy(S, n) {
    var W = F.cake && F.cake.wrap, c, P; if (!W) return '雲端還沒更新，暫時不能使用'; if (n < 1 || n % W.lot) return '一次買 ' + W.lot + ' 份'; if (!R.role(S, 'wrap').length) return '先擺一座包裝台'; if (boxes(S) + n > W.max) return '包裝盒最多放 ' + W.max + ' 份'; c = n * W.cost; if (!E.post(S, E.tx(S, 'goods'), 'ing', -c, 'box×' + n)) return '咖啡幣不夠';
    if (!S.shop) S.shop = { wh: 0, goods: {}, shelf: {}, price: {}, bake: [], kept: {}, next: 3 }; P = S.shop; P.pk = (P.pk || 0) + n; S.day.s.buy += c; S.day.s.buyg = (S.day.s.buyg || 0) + c; return '';
  }
  function restock(S, keep) { var W = F.cake && F.cake.wrap; if (!wraps(S) || !S.shop || S.shop.view || boxes(S) >= W.low || C.pur.most(S, keep, W.cost, W.lot, 0) < W.lot || buy(S, W.lot)) return 0; C.pur.spend(S, W.lot * W.cost); return W.lot; } // 店長自動進貨
  C.cake = { on: on, able: able, can: can, busy: busy, spare: spare, more: more, list: list, work: work, wraps: wraps, boxes: boxes, free: free, ask: ask, desks: desks, slow: slow, due: due, wrap: wrap, book: book, buy: buy, restock: restock };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 生日蛋糕預約（規則 38） ----------
 * S.bd＝{ r 這個功能自己的亂數（不影響其他客人）, n 流水號, d 今天排過預約的營業日, p 今天預約出現的秒數, kit 生日用品幾份, q 預約單 }，第一次有預約時才有。
 * 預約單：{ id, k 哪一款, st ask 等店主回覆／ok 接單了／done 裝飾好、留給這位客人, day 哪一天來拿, at 那天第幾秒來, c 成本（done 才有）, g 來拿的客人（到店才有） }。
 * 蛋糕體用原本的烤爐、製作中、成品倉庫；裝飾好的那一刻從倉庫拿出 1 顆放進預約單，客人拿到手上就從預約單拿掉，同一顆只會在一個地方。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, E = C.econ, R = C.grid, X = C.sim.kit, K = ['kb_bear', 'kb_star'];
  function on(S) { return !!F.bday && !S.race; }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function int(v, a, b) { return typeof v === 'number' && v >= a && v <= b && v === Math.floor(v); }
  function book(S) { return S.bd && F.bday ? S.bd.q : []; }
  function rnd(S) { var b = S.bd; b.r = (Math.imul(b.r, 1664525) + 1013904223) >>> 0; return (b.r >>> 8) / 16777216; }
  function miss(S) { // 還缺什麼才會有人來預約
    if (S.lv < F.bday.lv) return '店鋪 ' + F.bday.lv + ' 級'; if (C.biz.off(S, 'cake')) return '打開「蛋糕店」'; if (!R.role(S, 'oven').length) return '烤爐'; if (!C.cake.able(S)) return '走得到的' + C.fu['table-icing'].name; return R.role(S, 'register').length ? '' : '收銀台';
  }
  function kinds(S) { return K.filter(function (k) { return S.lv >= C.goods[k].lv; }); }
  function open(S) { return book(S).filter(function (o) { return o.st !== 'ask'; }); }
  function held(S) { return book(S).filter(function (o) { return o.st === 'done'; }).length; } // 佔成品倉庫幾件
  function value(S) { return S.bd && F.bday ? book(S).reduce(function (n, o) { return n + (o.c || 0); }, 0) + S.bd.kit * F.bday.kit.cost : 0; }
  function todo(S, k) { return book(S).filter(function (o) { return o.st === 'ok' && o.k === k; }).sort(function (a, b) { return a.day - b.day || a.at - b.at; }); }
  function short(S, k) { if (!on(S)) return 0; var a = C.shop.count(S, k); return todo(S, k).length - a.wh - a.bake - a.box; } // 還要烤幾顆
  function wants(S) { return on(S) && S.bd ? kinds(S).filter(function (k) { return short(S, k) > 0; }) : []; }
  /* 裝飾：和切蛋糕同一種工作，ref＝裝飾台/蛋糕代號 */
  function mine(ref) { return K.indexOf(ref.split('/')[1]) >= 0; }
  function can(S, ref) { var p = ref.split('/'), it = R.get(S).id[p[0]]; return on(S) && !!S.bd && !!it && C.fu[it.k].role === 'cut' && S.bd.kit > 0 && C.shop.have(S, p[1]) > 0 && todo(S, p[1]).length > 0; }
  function list(S, w) {
    if (!on(S) || !S.bd || C.job[w.k].can.indexOf('oven') < 0 || w.off.oven) return []; var o = []; R.role(S, 'cut').forEach(function (t) { K.forEach(function (k) { if (can(S, t.id + '/' + k) && !S.jobs.some(function (j) { return j.k === 'slice' && (j.ref.split('/')[1] === k || j.ref.split('/')[0] === t.id); })) o.push([t.id + '/' + k, -999]); }); }); return o;
  }
  function work(S, w, j) {
    if (w.t < F.bday.deco) return ''; if (!can(S, j.ref)) return 'done'; var k = j.ref.split('/')[1], o = todo(S, k)[0], c = C.shop.out(S, k); if (c < 0) return 'done'; S.bd.kit--; o.c = c + F.bday.kit.cost; o.st = 'done'; X.ev('bddone', { id: o.id, k: k }); return 'did';
  }
  /* 店主的決定 */
  function act(S, op, id) {
    var B = S.bd, o, c, Q = F.bday && F.bday.kit; if (!Q) return '雲端還沒更新，暫時不能使用'; if (op === 'kit') { if (miss(S)) return '還需要' + miss(S); B = make(S); if (B.kit + Q.lot > Q.max) return '生日用品最多放 ' + Q.max + ' 份'; c = Q.lot * Q.cost; if (!E.post(S, E.tx(S, 'goods'), 'ing', -c, 'bday×' + Q.lot)) return '咖啡幣不夠'; B.kit += Q.lot; S.day.s.buy += c; S.day.s.buyg = (S.day.s.buyg || 0) + c; return ''; }
    o = book(S).filter(function (x) { return x.id === id; })[0]; if (!o) return '找不到這張預約';
    if (op === 'yes') { if (o.st !== 'ask') return '已經接單了'; if (open(S).length >= F.bday.max) return '最多同時接 ' + F.bday.max + ' 張'; o.st = 'ok'; o.day = S.day.no + 1; o.at = Math.round(F.daySec * (F.bday.day[0] + rnd(S) * (F.bday.day[1] - F.bday.day[0]))); return ''; }
    if (op === 'no') { if (o.st !== 'ask') return '已經接單了，要改按取消'; drop(S, o); return ''; }
    if (op === 'off') { if (o.st === 'ask') return '還沒有接單'; if (o.day <= S.day.no) return '今天就要來拿了，不能取消'; if (o.c) { S.day.s.waste += o.c; C.rep.add(S, C.rep.kind(S, o.k), 'w', o.c); } drop(S, o); return ''; } return '不正確的動作';
  }
  function drop(S, o) { S.bd.q.splice(S.bd.q.indexOf(o), 1); }
  function make(S) { return S.bd = S.bd || { r: S.rng >>> 0, n: 0, d: 0, p: [], kit: 0, q: [] }; }
  function restock(S, keep) { var Q = F.bday && F.bday.kit; if (!on(S) || !S.bd || S.bd.kit >= Q.low || !todo(S, K[0]).length && !todo(S, K[1]).length || C.pur.most(S, keep, Q.cost, Q.lot, 0) < Q.lot || act(S, 'kit')) return 0; C.pur.spend(S, Q.lot * Q.cost); return Q.lot; } // 店長自動進貨：有接單才買
  /* 每一步：排今天的預約、預約出現、客人來拿 */
  function step(S) {
    if (!on(S)) return; var B = S.bd, D = S.day, Q = F.bday, L, i; if (D.st === 'open' && (!B || B.d !== D.no) && !miss(S)) { B = make(S); B.d = D.no; B.p = []; for (i = S.lv >= Q.two ? 2 : 1; i > 0; i--) if (rnd(S) < Q.p) B.p.push(Math.round(F.daySec * (Q.ask[0] + rnd(S) * (Q.ask[1] - Q.ask[0])))); B.p.sort(function (a, b) { return a - b; }); }
    if (!B) return; if (D.st === 'open' && B.d === D.no && B.p.length && D.t >= B.p[0]) { B.p.shift(); if (!miss(S) && open(S).length < Q.max) { L = kinds(S); i = { id: 'y' + (++B.n), k: L[Math.floor(rnd(S) * L.length)], st: 'ask' }; B.q.push(i); X.ev('bdask', { id: i.id, k: i.k }); } }
    B.q.forEach(function (o) { if (o.g && !S.guests.some(function (g) { return g.id === o.g; })) { delete o.g; o.day = D.no + 1; } if (o.st !== 'ask' && !o.g && D.st === 'open' && o.day <= D.no && D.t >= o.at && R.role(S, 'register').length && C.sim.passable(S)) come(S, o); }); // 清場被請走的客人，下一個營業日再來
  }
  function come(S, o) { X.spawn(S); var g = S.guests[S.guests.length - 1]; g.buy = { list: [], cart: [], money: 0, will: 1, miss: 0, dear: 0, eat: 0, at: '', slot: -1 }; g.bd = o.id; g.tn = 0; o.g = g.id; X.ev('bdcome', { id: g.id, k: o.k, ok: o.st === 'done' ? 1 : 0 }); }
  function take(S, g) { // 做好了就拿到手上，去排隊付錢
    var o = book(S).filter(function (x) { return x.g === g.id; })[0]; if (!o || o.st !== 'done') return false; g.buy.cart.push([o.k, C.goods[o.k].price, o.c, '', -1, ++S.seq, C.shop.today(S)]); drop(S, o); g.st = 'pay'; g.t = 0; g.buy.t = S.now; X.setPat(g, F.guest.payPat); S.payq.push(g.id); return true;
  }
  function guest(S, g, dt, qi, av) {
    var v = F.guest.speed, e; if (g.st === 'enter') { if (X.walk(g, v, dt) && !take(S, g)) { g.st = 'await'; g.t = 0; } return true; } if (g.st !== 'await') return false; if (take(S, g)) return true;
    if (g.t >= F.bday.wait) { e = book(S).filter(function (x) { return x.g === g.id; })[0]; if (e) drop(S, e); stat(S, 'm', 1); X.note(S, g, 'j'); X.leave(S, g, 'angry', '我的生日蛋糕還沒好…'); return true; } e = R.entry(S); X.standBy(S, g, e[0], e[1], qi.w++, av); X.walk(g, v, dt); return true;
  }
  function stat(S, k, n) { var d = S.day.s.bd = S.day.s.bd || { n: 0, v: 0, m: 0 }; d[k] += n; }
  function paid(S, g, v) { if (!g.bd) return; stat(S, 'n', 1); stat(S, 'v', v); X.note(S, g, 'B'); }
  function night(S) { if (!S.bd || !F.bday) return; S.bd.q = S.bd.q.filter(function (o) { return o.st !== 'ask'; }); S.bd.p = []; S.bd.q.forEach(function (o) { delete o.g; if (o.day <= S.day.no) o.day = S.day.no + 1; }); } // 打烊：沒回覆的預約取消；提早打烊還沒來的，下一個營業日再來
  function fit(S) { // 讀檔：看不懂的拿掉
    if (S.bd === undefined || !F.bday) return; var B = S.bd, seen = {}; if (!obj(B) || !Array.isArray(B.q)) { delete S.bd; return; } if (!int(B.r, 0, 4294967295)) B.r = 1; if (!int(B.n, 0, 1e9)) B.n = B.q.length; if (!int(B.d, 0, 1e9)) B.d = 0; if (!int(B.kit, 0, F.bday.kit.max)) B.kit = 0; if (!Array.isArray(B.p) || !B.p.every(function (t) { return int(t, 0, F.daySec); })) B.p = [];
    B.q = B.q.filter(function (o) { if (!obj(o) || typeof o.id !== 'string' || seen[o.id] || K.indexOf(o.k) < 0 || ['ask', 'ok', 'done'].indexOf(o.st) < 0 || o.st !== 'ask' && !(int(o.day, 0, 1e9) && int(o.at, 0, F.daySec)) || o.st === 'done' && !int(o.c, 0, 1e6)) return false; seen[o.id] = 1; return true; });
  }
  C.bday = { K: K, on: on, miss: miss, book: book, open: open, held: held, value: value, todo: todo, short: short, wants: wants, mine: mine, can: can, list: list, work: work, act: act, restock: restock, step: step, guest: guest, paid: paid, night: night, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 成品優先供餐（規則 39） ----------
 * 客人點餐時，先把現成的成品留給這張訂單；都沒有才請廚師做。只有「點餐菜單和貨架都有」的料理才有成品。
 * 留給訂單的那一份，從倉庫數量或貨架格子移到訂單自己身上，所以別的客人、補貨員、廚師都看不到它，不會有兩份：
 *   o.gi＝[成本, 哪天做的（-1＝不會過期）, 流水號]、o.sk＝現在放在哪（wh 倉庫、貨架編號、設備編號）、o.si＝貨架第幾格。服務生拿起來之後 sk 拿掉，st＝carry。
 *   還在製作中的那一批：o.bk＝那一批的編號、st＝cook，做好的那一刻才從那一批拿出來。
 * 貨架那一格在服務生來拿之前不能補別的東西（slots）。S.sv＝{ 料理: 供餐模式 }，只記和預設不同的。S.day.s.sv＝今天用成品供餐幾份。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, P = C.shop, X = C.sim.kit;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function int(v, a) { return typeof v === 'number' && isFinite(v) && v >= a && v === Math.floor(v); }
  function on(S) { return !!F.stk && !S.race && !(S.shop && S.shop.view); }
  function can(k) { return has(C.goods, k) && (has(C.dish, k) || C.slice(k)); } // 有成品形式的料理
  function def(k) { return F.stk.def[C.goods[k].type] === 0 ? 0 : 1; }
  function mode(S, k) { return !on(S) || !can(k) ? 1 : C.slice(k) ? 2 : S.sv && has(S.sv, k) ? S.sv[k] : def(k); }
  function all(S) { return Object.keys(S.orders).map(function (i) { return S.orders[i]; }); }
  function booked(S, id) { var n = 0, i; for (i in S.orders) if (S.orders[i].bk === id) n++; return n; } // 這一批有幾份留給訂單了
  function slots(S, id) { var u = null, i, o; for (i in S.orders) { o = S.orders[i]; if (o.sk === id && o.si >= 0) (u = u || {})[o.si] = o; } return u; } // 這座貨架哪幾格的商品留給訂單了
  function held(S) { var n = 0, i; for (i in S.orders) if (S.orders[i].sk === 'wh') n++; return n; } // 還放在倉庫、留給訂單的
  function value(S) { var v = 0, i, o; for (i in S.orders) { o = S.orders[i]; if (o.gi && (o.sk || o.st === 'carry')) v += o.gi[0]; } return v; }
  function racks(S) { return P.list(S).filter(function (it) { return C.rset.use(S, it.id) !== 1 && C.rset.mode(S, it.id) !== 1 && R.reach(S, it, 0); }); } // 可以拿來供餐的（員工去拿）貨架：不是「只零售」也不是「只能外帶」
  function batch(S, k) { return P.get(S).bake.filter(function (b) { return b.dish === k && b.n > booked(S, b.id); }).sort(function (a, b) { return b.ok - a.ok || (a.sec - a.t) - (b.sec - b.t); })[0]; }
  function free(S, k) { // 現在有幾份可以供餐：倉庫、貨架、製作中還沒分配的
    if (!on(S) || !can(k)) return 0; var n = P.have(S, k); racks(S).forEach(function (it) { P.sh(S, it.id).on.forEach(function (o) { if (o && o[0] === k) n++; }); }); P.get(S).bake.forEach(function (b) { if (b.dish === k) n += b.n - booked(S, b.id); }); return n;
  }
  function any(S, k) { return mode(S, k) !== 1 && S.lv >= C.md[k].lv && free(S, k) > 0; }
  function give(S, o, sk, si, c, day, seq) { o.st = 'ready'; o.r = S.now; o.sk = sk; if (si >= 0) o.si = si; o.gi = [c, day >= 0 ? day : -1, seq]; o.cost = c; o.q = X.grade(S, o.dish); }
  function part(S, b) { var c = b.n === 1 ? b.cost : Math.round(b.cost / b.n); b.n--; b.cost -= c; return c; } // 從一批裡拿一份
  function sweep(S) { var B = S.shop.bake, i; for (i = 0; i < B.length; i++) if (B[i].n < 1) B.splice(i--, 1); } // 拿光的那一批收掉，設備就空出來
  function claim(S, o) { // 幫剛點的訂單留一份；回傳有沒有留到
    var k = o.dish, L, b, lot, c, s; if (!any(S, k)) return false; lot = S.shop && S.shop.lots && S.shop.lots[k]; L = P.have(S, k) > 0 ? [[lot && lot.length ? lot[0][1] : -1, 0, 0]] : [];
    racks(S).forEach(function (it) { P.sh(S, it.id).on.forEach(function (x, i) { if (x && x[0] === k) L.push([x.length > 3 ? x[3] : -1, 1, x[2], it.id, i]); }); }); b = L.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; })[0]; // 最早做的先拿；同一天的先拿倉庫的
    if (b && !b[1]) { c = P.out(S, k); give(S, o, 'wh', -1, c, b[0], 0); return true; } if (b) { s = P.sh(S, b[3]); c = s.on[b[4]]; s.on[b[4]] = 0; give(S, o, b[3], b[4], c[1], b[0], c[2]); return true; }
    b = batch(S, k); if (!b) return false; if (b.ok) { give(S, o, b.eq, -1, part(S, b), C.goods[k].keep ? b.day : -1, 0); sweep(S); } else { o.st = 'cook'; o.bk = b.id; } return true;
  }
  function step(S) { // 做好的那一批，先分給等它的訂單
    var i, o, L = S.shop && S.shop.bake, n = 0; if (F.slc) for (i in S.orders) if (S.orders[i].st === 'new' && C.slice(S.orders[i].dish) && claim(S, S.orders[i])) X.ev('ready', S.orders[i]); if (!L || !L.length) return; for (i in S.orders) { o = S.orders[i]; if (!o.bk) continue; var b = L.filter(function (x) { return x.id === o.bk; })[0]; if (b && !b.ok) continue; delete o.bk; if (b && b.n > 0) { give(S, o, b.eq, -1, part(S, b), C.goods[o.dish].keep ? b.day : -1, 0); X.ev('ready', o); n++; } else o.st = 'new'; } if (n) sweep(S);
  }
  function home(S, k, c, day) { P.put(S, k, 1, c, day >= 0 ? day : undefined); } // 放進成品倉庫
  function keeps(S, k) { return on(S) && can(k) && (mode(S, k) !== 1 || P.list(S).some(function (it) { return P.sh(S, it.id).set.indexOf(k) >= 0; })); } // 做好沒人要的，留著用得到嗎
  function back(S, o) { // 訂單取消：還用得到的成品放回去，回傳 true＝沒有浪費
    var k = o.dish, g = o.gi, s, w, q, c; if (o.st === 'served' || o.st === 'new') return false; if (o.bk) { delete o.bk; return true; }
    if (g && o.sk) { s = o.si >= 0 && P.sh(S, o.sk); if (s && !s.on[o.si] && s.set[o.si] === k) s.on[o.si] = [k, g[0], g[2]].concat(C.goods[k].keep ? [g[1]] : []); else if (o.sk !== 'wh' && !(o.si >= 0) && R.get(S).id[o.sk]) lay(S, o.sk, k, g[0], 1, 1, 1, g[1]); else home(S, k, g[0], g[1]); delete o.sk; delete o.si; return true; }
    if (!g && !keeps(S, k)) return false; c = o.cost; if (o.st === 'carry') { w = S.workers.filter(function (x) { return x.carry === o.id || x.tray && x.tray.indexOf(o.id) >= 0; })[0]; if (!g && P.left(S) < 1) return false; q = C.goods[k].keep ? [k, c, g ? g[1] : P.today(S)] : [k, c]; if (w) { w.hl = 1; (w.box = w.box || []).push(q); } else home(S, k, c, q[2]); return true; } // 已經端在手上：員工拿回倉庫
    if (o.st === 'cook') { q = S.eq[o.eq]; if (!q || q.o !== o.id) return false; lay(S, o.eq, k, c, q.t, q.sec, 0, P.today(S)); return true; } // 已經開始做：做完變成一般成品
    if (o.eq) { lay(S, o.eq, k, c, 1, 1, 1, P.today(S)); return true; } if (P.left(S) < 1) return false; home(S, k, c, P.today(S)); return true;
  }
  function lay(S, eq, k, c, t, sec, done, day) { var b = { id: 'b' + (++S.seq), eq: eq, dish: k, n: 1, cost: c, t: t, sec: sec, ok: done }; if (C.goods[k].keep) b.day = day; P.make(S).bake.push(b); } // 留在設備上，由員工端走
  function set(S, k, v) {
    if (!F.stk) return '雲端還沒更新，暫時不能使用'; if (!has(C.dish, k) || v < 0 || v > 2) return '不正確的動作'; if (!can(k)) return '這道料理只能現點現做'; if (v === 2 && S.menu.indexOf(k) >= 0 && !C.sw.rest(S, k)) return '菜單至少要留一道可以製作的料理';
    if (v === def(k)) { if (S.sv) { delete S.sv[k]; if (!Object.keys(S.sv).length) delete S.sv; } return ''; } S.sv = S.sv || {}; S.sv[k] = v; return '';
  }
  function info(S, k) { // 給畫面看：留給訂單的、等它做好的、等廚師做的
    var r = { hold: 0, wait: 0, todo: 0 }; all(S).forEach(function (o) { if (o.dish !== k) return; if (o.sk) r.hold++; else if (o.bk) r.wait++; else if (o.st === 'new') r.todo++; }); return r;
  }
  function fit(S) { // 讀檔：看不懂的設定拿掉；位置不對的成品放進倉庫，不會不見也不會多一份
    if (S.sv !== undefined) { if (!F.stk || !obj(S.sv)) delete S.sv; else { Object.keys(S.sv).forEach(function (k) { var v = S.sv[k]; if (!can(k) || C.slice(k) || v !== 0 && v !== 1 && v !== 2 || v === def(k)) delete S.sv[k]; }); if (!Object.keys(S.sv).length) delete S.sv; } }
    var seen = {}; all(S).forEach(function (o) {
      var g = o.gi, s, n; if (o.bk !== undefined) { var b = P.get(S).bake.filter(function (x) { return x.id === o.bk; })[0]; n = seen[o.bk] = (seen[o.bk] || 0) + 1; if (!F.stk || !can(o.dish) || o.st !== 'cook' || !b || b.dish !== o.dish || n > b.n) { seen[o.bk]--; delete o.bk; if (o.st === 'cook') o.st = 'new'; } }
      if (g !== undefined && !((can(o.dish) || has(C.goods, o.dish) && C.goods[o.dish].cut) && Array.isArray(g) && g.length === 3 && int(g[0], 0) && int(g[1], -1) && int(g[2], 0))) { delete o.gi; g = undefined; } if (o.sk === undefined) { delete o.si; return; }
      if (o.st !== 'ready' || !g) { delete o.sk; delete o.si; delete o.gi; if (o.st === 'ready') o.st = 'new'; return; } if (!F.stk || !can(o.dish)) { home(S, o.dish, g[0], g[1]); delete o.sk; delete o.si; delete o.gi; o.st = 'new'; o.cost = 0; return; }
      if (o.sk === 'wh') { delete o.si; return; } s = o.si !== undefined && P.sh(S, o.sk); n = o.sk + '/' + o.si; if (o.si === undefined ? S.items.some(function (i) { return i.id === o.sk; }) : s && int(o.si, 0) && o.si < s.on.length && !s.on[o.si] && !seen[n]) { seen[n] = 1; return; } o.sk = 'wh'; delete o.si;
    });
  }
  C.stk = { on: on, can: can, def: def, mode: mode, booked: booked, slots: slots, held: held, value: value, free: free, any: any, claim: claim, step: step, back: back, set: set, info: info, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 社群（規則 48）：客人離店後的評論和貼文 ----------
 * S.soc＝{ p: [貼文…], r: {哪種店: '最近的星級，新的在後面'}, n: {哪種店: [1～5 星各幾則，永久累計]} }
 * 貼文＝[代號, 客人種類, 滿意度, 第幾天, 第幾秒, 哪種店, [買到的東西…], 發生的事（代號連在一起）, 缺貨的商品, 常客編號, 改善了什麼, 店家回覆（0 沒有、1～7 快速回覆、文字＝自己寫的）]
 * 代號第一個字母是平台：g 星級指南、m 星語映像、t 星語短訊、f 星語食記。同一次來店最多一則評論和一則貼文。
 * 要不要發、發在哪都由客人編號固定算出，不動用營業的亂數；按讚、留言、閱讀數由畫面用公式算，不存檔。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, FOOD = { gourmet: 1, picky: 1, enjoy: 1, sweet: 1, tourist: 1, lord: 1 }, SHOW = { tourist: 1, couple: 1, collect: 1, sweet: 1, friends: 1, shopper: 1 }, WC = 'bhela';
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function on(S) { return !!(F.soc && F.rev && !S.race); }
  function dice(a, b) { return C.reg.dice(a, b); }
  function star(v) { return C.rev.star(v); }
  function before(S, g) { var r = on(S) && g.rg && S.reg && S.reg[g.rg]; return r && r.b || ''; } // 這位常客上次最不滿的事
  function shopOf(S, g, L) { var k = L[0]; return !k ? g.buy ? '' : 'cafe' : g.buy && C.goods[k] ? C.rep.kind(S, k) : 'cafe'; }
  function add(S, g, v, paid, L, was) {
    if (!on(S)) return; var Q = F.soc, u = parseInt(g.id.slice(1), 10), H = S.hist[S.hist.length - 1], n = H ? Math.max(20, H.guests) : 80, t = C.mind.nature(S, g), ev = g.ev || [], c = ev.map(function (e) { return e[0]; }).join(''), m = ev.filter(function (e) { return e[0] === 'k' && has(C.goods, e[2]); })[0], I = paid ? L.filter(function (k, i) { return L.indexOf(k) === i; }).slice(0, 3) : [], z = shopOf(S, g, I) || 'cafe', w, x, pf, D = S.day.s, B;
    if (!/^\d+$/.test(String(u))) return; x = was && paid && v >= 60 && c.indexOf(was) < 0 ? was : ''; B = S.soc = S.soc || { p: [], r: {}, n: {} };
    var put = function (f, w) { B.p.push([f + u, g.k, w, S.day.no, Math.round(S.day.t), z, I, c, m ? m[2] : '', g.rg || '', x, 0]); while (B.p.length > Q.keep) B.p.shift(); D.sc = D.sc || [0, 0, 0, 0]; if (f === 'g') D.sc[3]++; else { D.sc[0]++; if (w >= 75) D.sc[1]++; else if (w < 55) D.sc[2]++; } };
    if (paid && dice(u, 21) < Math.min(Q.rv[1], Q.rv[0] / n)) { w = Math.max(0, Math.min(100, Math.round(v + (t === 'easy' || t === 'loyal' ? 4 : t === 'picky' ? -4 : 0)))); put('g', w); B.r[z] = ((B.r[z] || '') + star(w)).slice(-Q.rate); B.n[z] = B.n[z] || [0, 0, 0, 0, 0]; B.n[z][star(w) - 1]++; }
    if (dice(u, 22) < Math.min(Q.po[1], Q.po[0] / n * (v < 55 || v >= 80 || x ? 1.5 : 0.8))) { w = dice(u, 23); pf = !paid ? 't' : z === 'cafe' && I.some(function (k) { return has(C.dish, k) || has(C.md, k); }) && w < (FOOD[t] ? 0.5 : 0.15) ? 'f' : I.length && v >= 65 && w < (SHOW[t] ? 0.95 : 0.7) ? 'm' : 't'; put(pf, v); }
  }
  /* 各店星級：只看最近的有效評論；太少時先不顯示 */
  function rate(S, z) { var s = S.soc && S.soc.r[z] || '', n = s.length, a = 0, i; for (i = 0; i < n; i++) a += +s[i]; return { n: n, ok: n >= F.soc.min, v: n ? a / n : 0, all: S.soc && S.soc.n[z] || [0, 0, 0, 0, 0] }; }
  function get(S, id) { return S.soc ? S.soc.p.filter(function (p) { return p[0] === id; })[0] : null; }
  /* 之後的客人還有沒有抱怨同一件事：要有足夠的人數，而且都沒有再遇到 */
  function since(S, p, cs) { var L = (S.rev || []).filter(function (r) { return r[3] > p[3] || r[3] === p[3] && r[4] > p[4]; }).slice(-F.soc.fix), bad = L.filter(function (r) { return r[7].some(function (e) { return cs.indexOf(e[0]) >= 0; }); }).length; return L.length < F.soc.fix ? '還要再接待 ' + (F.soc.fix - L.length) + ' 位客人，才看得出有沒有改善' : bad ? '最近 ' + F.soc.fix + ' 位客人裡還有 ' + bad + ' 位遇到同樣的問題' : ''; }
  /* 快速回覆能不能用；回傳不能用的原因，可以＝空字串。4 收銀、5 補貨、6 洗手間：真的解決了才能說 */
  function why(S, p, n) {
    var c = p[7], k = p[8], has1 = function (s) { return s.split('').some(function (x) { return c.indexOf(x) >= 0; }); };
    if (n === 1 || n === 2) return p[2] < 55 ? '這位客人不太滿意，換一句比較合適' : n === 2 && !p[6].length ? '這位客人沒有買東西' : ''; if (n === 3 || n === 7) return '';
    if (n === 4) return !has1('p') ? '這位客人沒有抱怨結帳' : since(S, p, 'p'); if (n === 6) return !has1(WC) ? '這位客人沒有抱怨洗手間' : since(S, p, WC);
    if (n === 5) { if (!k) return '這位客人沒有遇到商品缺貨'; return C.shop.list(S).some(function (it) { return C.shop.sh(S, it.id).on.some(function (o) { return o && o[0] === k; }); }) ? '' : '「' + C.goods[k].name + '」現在架上還沒有貨'; } return '沒有這個回覆';
  }
  function reply(S, id, v) {
    if (!on(S)) return '現在不能使用'; var p = get(S, id), e; if (!p) return '找不到這則貼文，可能已經太舊了'; if (v === 0) { p[11] = 0; return ''; } if (typeof v === 'number') { e = v % 1 === 0 && v > 0 && v < 8 ? why(S, p, v) : '沒有這個回覆'; if (e) return e; p[11] = v; return ''; }
    if (typeof v !== 'string') return '回覆格式不正確'; v = v.replace(/[<>\s]+/g, ' ').trim().slice(0, F.soc.say); if (!v) return '請輸入回覆內容'; p[11] = v; return '';
  }
  function fit(S) { // 讀檔：看不懂的拿掉
    var B = S.soc, T = C.bizType, num = function (v, a, b) { return typeof v === 'number' && v >= a && v <= b; }; if (B === undefined) return; if (!obj(B) || !Array.isArray(B.p) || !obj(B.r) || !obj(B.n)) { delete S.soc; return; }
    B.p = B.p.filter(function (p) { if (!Array.isArray(p) || p.length !== 12 || typeof p[0] !== 'string' || !/^[gmtf]\d+$/.test(p[0]) || !has(C.guest, p[1]) || !num(p[2], 0, 100) || !num(p[3], 0, 1e9) || !num(p[4], 0, 1e6) || !has(T, p[5]) || !Array.isArray(p[6])) return false; p[6] = p[6].filter(function (k) { return has(C.goods, k) || has(C.dish, k) || has(C.md, k); }); [7, 8, 9, 10].forEach(function (i) { if (typeof p[i] !== 'string') p[i] = ''; }); if (p[8] && !has(C.goods, p[8])) p[8] = ''; if (!(num(p[11], 0, 7) && p[11] % 1 === 0 || typeof p[11] === 'string' && p[11].length <= 60)) p[11] = 0; return true; }).slice(-120);
    Object.keys(B.r).forEach(function (z) { if (!has(T, z) || typeof B.r[z] !== 'string' || !/^[1-5]{1,50}$/.test(B.r[z])) delete B.r[z]; }); Object.keys(B.n).forEach(function (z) { var a = B.n[z]; if (!has(T, z) || !Array.isArray(a) || a.length !== 5 || !a.every(function (v) { return num(v, 0, 1e9) && v % 1 === 0; })) delete B.n[z]; });
  }
  C.soc = { on: on, before: before, add: add, rate: rate, get: get, why: why, reply: reply, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 新聞（規則 49）：打烊時依當天的統計寫報導 ----------
 * S.news＝{ p: [[代號, 第幾天, 對象, 數字, 數字2]…], o: {做過的里程碑: 1}, c: {類別: 上次第幾天}, g: 累計接待幾位客人 }
 * 里程碑：open 開幕、guest 接待人數、lv 升級、land 擴店、biz 新的經營類型、rev 營業額、star 星級指南推薦店；一輩子只報一次，永久保留。
 * 一般：hot 熱門商品、dish 餐點受好評、royal 貴賓到店、miss 長期缺貨、line 排隊嚴重、dirt 清潔不佳、fix 完成改善；有間隔天數。只讀統計，不改金幣、客人和亂數。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, BIG = { open: 1, guest: 1, lv: 1, land: 1, biz: 1, rev: 1, star: 1 }, ALL = { open: 1, guest: 1, lv: 1, land: 1, biz: 1, rev: 1, star: 1, hot: 1, dish: 1, royal: 1, miss: 1, line: 1, dirt: 1, fix: 1 }, DIRT = 'mbha';
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function cry(d, cs) { var o = 0; cs.split('').forEach(function (c) { o = Math.max(o, d.rv && d.rv.e[c] || 0); }); return o; } // 同一位客人可能抱怨好幾項，所以取最多人提到的那一項，不相加
  function many(d, cs) { return cry(d, cs) >= Math.max(F.news.bad[0], d.guests * F.news.bad[1]); }
  function few(d, cs) { return d.guests >= F.news.bad[0] && cry(d, cs) < Math.max(F.news.bad[0], d.guests * F.news.bad[1]) / 2; }
  function out(d, k) { var a = C.want.sum([d])[k]; return a ? (a[1] || 0) + (a[2] || 0) : 0; }
  function top(o, f) { return Object.keys(o).filter(function (k) { return f(k, o[k]); }).sort(function (a, b) { return o[b][0] - o[a][0] || (a < b ? -1 : 1); })[0]; }
  function deeds(S, d) { // 已經達成的里程碑 [記號, 代號, 對象, 數字]
    var Q = F.news, N = S.news, L = [], r = C.land.rev(S), fl = C.land.floors(S).length, own = S.land && S.land.own ? S.land.own.length : 0, i; if (S.tot.days >= 1) L.push(['open', 'open', '', d.guests]);
    Q.guest.forEach(function (n) { if (N.g >= n) L.push(['guest' + n, 'guest', '', n]); }); Q.rev.forEach(function (n) { if (r >= n) L.push(['rev' + n, 'rev', '', n]); }); for (i = Q.lv; i <= S.lv; i += Q.lv) L.push(['lv' + i, 'lv', '', i]);
    if (own) L.push(['land', 'land', '', 1]); for (i = 1; i <= fl; i++) L.push(['floor' + i, 'land', '', i + 1]); Object.keys(C.bizType).forEach(function (z) { if (d.bz && d.bz[z] && d.bz[z].i > 0) L.push(['biz-' + z, 'biz', z, Math.round(d.bz[z].i)]); var q = C.cfg.soc && C.soc.rate(S, z); if (q && q.n >= F.soc.rate && q.v >= 4.5) L.push(['star-' + z, 'star', z, Math.round(q.v * 10)]); }); return L;
  }
  function run(S) {
    if (!F.news || S.race) return; var Q = F.news, H = S.hist, d = H[H.length - 1], N = S.news, n0, put, ok, w, k, i, old, used = 0; if (!d || !d.guests && !N) return;
    if (!N) { N = S.news = { p: [], o: {}, c: {}, g: 0 }; n0 = function (L) { return L.reduce(function (a, x) { return a + (x.guests || 0); }, 0); }; N.g = Math.max(n0(H), n0(Object.keys(S.cal || {}).map(function (x) { return S.cal[x]; }))); if (S.tot.days > 1) { deeds(S, d).forEach(function (x) { N.o[x[0]] = 1; }); H.forEach(function (x) { Object.keys(x.bz || {}).forEach(function (z) { N.o['biz-' + z] = 1; }); }); } } else N.g += d.guests; // 已經開很久的店：以前達成的不補報
    put = function (c, a, x, y) { N.p.push([c, d.no, a || '', x || 0, y || 0]); used++; }; ok = function (c) { return used < Q.max && !(N.c[c] && d.no - N.c[c] < Q.gap[c]); };
    w = deeds(S, d); w.forEach(function (x, j) { if (/^(guest|rev|lv)$/.test(x[1]) && w[j + 1] && w[j + 1][1] === x[1]) N.o[x[0]] = 1; }); // 一次跨過好幾個里程碑，只報最高的
    w.forEach(function (x) { if (N.o[x[0]] || used >= Q.max) return; N.o[x[0]] = 1; put(x[1], x[2], x[3], x[1] === 'open' ? 0 : x[1] === 'guest' || x[1] === 'rev' ? S.tot.days : 0); }); // 一天放不下的，隔天再報
    /* 問題和改善 */
    [['line', 'p'], ['dirt', DIRT]].forEach(function (q) { var two = H.slice(-Q.fix); if (ok(q[0]) && many(d, q[1]) && (q[0] === 'line' || two.length === Q.fix && two.every(function (x) { return many(x, q[1]); }))) { put(q[0], '', cry(d, q[1]), d.guests); N.c[q[0]] = d.no; N.c['x-' + q[0]] = d.no; } else if (used < Q.max && N.c['x-' + q[0]] && d.no - N.c['x-' + q[0]] <= Q.late && d.no - N.c['x-' + q[0]] >= Q.fix && two.every(function (x) { return few(x, q[1]); })) { put('fix', q[0], cry(d, q[1]), d.guests); delete N.c['x-' + q[0]]; } });
    if (ok('miss') && H.length >= Q.miss[0]) { old = H.slice(-Q.miss[0]); w = C.want.sum([d]); k = Object.keys(w).filter(function (g) { return C.goods[g] && old.every(function (x) { return out(x, g) >= Q.miss[1]; }); }).sort(function (a, b) { return out(d, b) - out(d, a) || (a < b ? -1 : 1); })[0]; if (k) { put('miss', k, old.reduce(function (a, x) { return a + out(x, k); }, 0), Q.miss[0]); N.c.miss = d.no; } }
    /* 好消息 */
    w = C.want.sum([d]); k = top(w, function (g, a) { return C.goods[g] && a[0] >= Q.hot && !(N.c['h-' + g] && d.no - N.c['h-' + g] < Q.same); }); if (k && ok('hot')) { put('hot', k, w[k][0], 0); N.c.hot = d.no; N.c['h-' + k] = d.no; }
    i = d.rv && d.rv.e.q || 0; if (i >= Q.good && ok('dish')) { w = C.want.sum([d], 1); k = top(w, function (g, a) { return (C.dish[g] || C.md[g]) && a[0] > 0; }); if (k) { put('dish', k, i, w[k][0]); N.c.dish = d.no; } }
    i = (S.rev || []).filter(function (r) { return r[3] === d.no && r[1] === 'royal' && r[8] && r[2] >= 75; }); if (i.length && ok('royal')) { put('royal', i[0][6][0] || '', i.length, 0); N.c.royal = d.no; }
    Object.keys(N.c).forEach(function (x) { if (d.no - N.c[x] > 30) delete N.c[x]; }); i = N.p.filter(function (p) { return !BIG[p[0]]; }).length - Q.keep; if (i > 0) N.p = N.p.filter(function (p) { return BIG[p[0]] || i-- <= 0; });
  }
  function fit(S) { // 讀檔：看不懂的拿掉
    var N = S.news, num = function (v) { return typeof v === 'number' && v >= 0 && v <= 1e12; }, K; if (N === undefined) return; if (!obj(N) || !Array.isArray(N.p) || !obj(N.o) || !obj(N.c) || !num(N.g)) { delete S.news; return; }
    N.p = N.p.filter(function (p) { if (!Array.isArray(p) || p.length !== 5 || typeof p[0] !== 'string' || !has(ALL, p[0]) || !num(p[1]) || typeof p[2] !== 'string' || !num(p[3]) || !num(p[4])) return false; K = p[0]; return K === 'biz' || K === 'star' ? has(C.bizType, p[2]) : K === 'hot' || K === 'miss' ? has(C.goods, p[2]) : K === 'dish' ? has(C.dish, p[2]) || has(C.md, p[2]) : K === 'fix' ? p[2] === 'line' || p[2] === 'dirt' : K === 'royal' ? !p[2] || has(C.goods, p[2]) || has(C.md, p[2]) : true; }).slice(-160);
    Object.keys(N.o).forEach(function (k) { if (N.o[k] !== 1) delete N.o[k]; }); Object.keys(N.c).forEach(function (k) { if (!num(N.c[k])) delete N.c[k]; });
  }
  C.news = { run: run, fit: fit, big: function (c) { return !!BIG[c]; } };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 客人自己收碗盤（規則 50）----------
 * 工作區域 a.sv＝1 自助回收、2 混合、沒有＝員工收。看桌子在哪個區域，沒設定的照舊。
 * 客人 g.st＝'busw' 坐著等回收櫃有空位、'bus' 端著碗盤走過去；g.dw＝手上的 {餐具: 件數}（只有自己用過的，從自己的訂單 o.dw 移過來）、g.bt＝原本的桌子、g.bk＝去哪一座回收櫃、g.bn＝排隊順序、g.bs＝端了幾秒、g.bp＝正在放。
 * 手上端著的會先算進回收櫃的容量，所以走到一定放得下。員工只收桌上的（S.dw.t），不會和客人同時拿到同一份。S.day.s.bu＝[幾位自己收、幾件、等不到改由員工收的幾位]。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, D = C.ware, X = C.sim.kit;
  function mode(S, tb) { var L = (S.areas || []).filter(function (a) { return a.sv && C.area.over(a, tb); }), vp = C.vip.areas(S).filter(function (a) { return C.area.over(a, tb); })[0]; if (vp) L = vp.sv ? [vp] : []; return F.bus && D.on(S) && L.length ? L[0].sv : 0; } // 這張桌子怎麼收：0 員工、1 自助、2 混合
  function mine(S, g) { return C.sim.bills(S, g).filter(function (o) { return o.st === 'served' && o.dw; }); }
  function line(S, id) { return S.guests.filter(function (g) { return g.st === 'bus' && g.bk === id; }).sort(function (a, b) { return a.bn - b.bn; }); }
  function pick(S, h) { // 走過去最近、排隊最短的回收櫃
    var b = null, bd = 1e9; D.fac(S, 'back').forEach(function (it) { var p = R.near(S, h[0], h[1], D.spots(S, it)), d = p ? R.dist(S, p[0], p[1])[h[1] * S.W + h[0]] : -1; if (d < 0) return; d += line(S, it.id).length * F.bus.far; if (d < bd) { bd = d; b = it; } }); return b;
  }
  function stat(S, i, n) { var d = S.day.s.bu = S.day.s.bu || [0, 0, 0]; d[i] += n; }
  function from(S, g, tb) { var c = S.items.filter(function (i) { return i.id === g.seat; })[0], e = R.entry(S); return c && R.near(S, e[0], e[1], R.spots(S, c)) || null; } // 站起來以後的位置
  /* 要離開座位了。回傳 1＝碗盤端在手上、0＝照舊由員工收、-1＝先坐著等 */
  function ask(S, g, tb) {
    var m = tb ? mode(S, tb) : 0, L, n, it, h, late = g.st === 'busw' && g.t >= F.bus.wait, o = {}; if (!m) return 0; L = mine(S, g); n = L.length; if (!n) return 0; h = from(S, g, tb); it = h && pick(S, h); if (!it) return 0;
    if (m === 2 && (line(S, it.id).length >= F.bus.line || D.room(S) < n)) return 0; if (D.room(S) < n) { if (late || !D.sum(S.dw.r)) { stat(S, 2, 1); return 0; } if (g.st !== 'busw') { g.ate = 1; delete g.wd; if (g.busy) g.busy = 0; if (g.o) { g.tab = (g.tab || []).concat([g.o]); g.o = ''; } g.st = 'busw'; g.t = 0; } return -1; }
    L.forEach(function (q) { o[q.dw] = (o[q.dw] || 0) + 1; delete q.dw; }); g.dw = o; g.bt = tb.id; g.bk = it.id; g.bn = ++S.seq; g.bs = 0; g.st = 'bus'; g.t = 0; return 1;
  }
  function wipe(g) { ['dw', 'bt', 'bk', 'bn', 'bs', 'bp'].forEach(function (k) { delete g[k]; }); }
  function back(S, g) { // 沒辦法自己收了：放回原本的桌子給員工；桌子不在了就進回收櫃；餐具循環停用時直接歸位
    if (!g.dw) return; var on = D.on(S), t = S.items.some(function (i) { return i.id === g.bt; }) ? g.bt : ''; Object.keys(g.dw).forEach(function (k) { if (!on) S.dw.c[k] += g.dw[k]; else if (t) { S.dw.t[t] = S.dw.t[t] || {}; S.dw.t[t][k] = (S.dw.t[t][k] || 0) + g.dw[k]; S.dirty[t] = 1; } else D.dirty(S, k, g.dw[k]); }); wipe(g);
  }
  function step(S, g, dt, av) {
    if (g.st === 'busw') return X.rise(S, g); if (!g.dw) { wipe(g); return X.after(S, g); } var it = D.on(S) && S.items.filter(function (i) { return i.id === g.bk; })[0], h = R.here(S, g), p = it && R.near(S, h[0], h[1], D.spots(S, it)), i; g.bs += dt;
    if (!p) { it = D.on(S) && g.bs < F.bus.max && pick(S, h); if (it) { g.bk = it.id; g.bn = ++S.seq; delete g.bp; return; } } if (!p || g.bs >= F.bus.max) { stat(S, 2, 1); back(S, g); return X.after(S, g); }
    if (g.bp) { if (g.t < F.bus.put) return; i = D.sum(g.dw); Object.keys(g.dw).forEach(function (k) { D.dirty(S, k, g.dw[k]); }); stat(S, 0, 1); stat(S, 1, i); wipe(g); X.ev('bus', g); return X.after(S, g); }
    i = line(S, it.id).indexOf(g); p = D.spots(S, it)[0]; if (i > 0) { X.standBy(S, g, p[0], p[1], i - 1, av); X.walk(g, F.guest.speed, dt); return; } if (!X.go(S, g, p[0], p[1])) { g.bs = F.bus.max; return; } if (X.walk(g, F.guest.speed, dt)) { X.face(g, it.x, it.y); g.bp = 1; g.t = 0; }
  }
  C.bus = { mode: mode, ask: ask, step: step, back: back, line: line, pick: pick };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 現場候位區（規則 51）----------
 * 工作區域 a.w＝1 是等候區；a.wm＝玩家調低的人數上限；a.dn＝{椅子: 1} 區域裡改回用餐的椅子。其他椅子和沙發只用來等，不算用餐座位。
 * 客人 g.qn＝今天第幾號（畫面顯示 A001）、g.wo＝叫號順序、g.wz＝在哪一區（空的＝門口）、g.ws＝等候座位、g.wp＝站的格子、g.wt＝等了多久（坐著算得比較慢）、g.ss＝站了幾秒。
 * 先保留餐桌座位才叫號：叫到以後 g.cd＝最晚幾秒要到、g.cr＝提醒過了、g.cx＝已經重排過一次。
 * S.day.s.wl＝[領號, 叫到入座, 坐著等過, 客滿離開, 等不到離開, 叫號逾時, 總等候秒數, 最久幾秒]。沒有等候區、比賽：完全照舊。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, X = C.sim.kit;
  function zones(S) { return F.line && !S.race ? (S.areas || []).filter(function (a) { return a.w === 1; }) : []; }
  function on(S) { return zones(S).length > 0; }
  function zone(S, it) { return zones(S).filter(function (a) { return C.area.inn(a, it.x, it.y); })[0]; }
  function holds(S, c) { var a = zone(S, c); return !!a && !(a.dn && a.dn[R.base(c)]); } // 這張椅子是不是只用來等
  function reach(S, p) { var e = R.entry(S); return R.dist(S, e[0], e[1])[p[1] * S.W + p[0]] >= 0; }
  function places(S, a) { return R.as(S, 1, function () { return places_(S, a); }); }
  function places_(S, a) { // 這一區的座位和站的位置；站的人不會把路堵住
    return R.memo(S, 'wl' + a.id, function () {
      var seat = R.role(S, 'chair').filter(function (c) { return zone(S, c) === a && holds(S, c) && R.spots(S, c).some(function (p) { return reach(S, p); }); }), no = X.avoid(S), e = R.entry(S), m = R.dist(S, e[0], e[1]), L = [], out = [], bad = {}, all = 0, q, x, y; seat.forEach(function (c) { var p = R.spots(S, c)[0]; bad[p[1] * S.W + p[0]] = 1; });
      for (q = 0; q < m.length; q++) { if (m[q] >= 0) all++; x = q % S.W; y = Math.floor(q / S.W); if (m[q] > 1 && !no[q] && !bad[q] && C.area.inn(a, x, y)) L.push(q); } L.sort(function (p, n) { return m[n] - m[p] || p - n; });
      L.forEach(function (q) { if (out.length >= Math.min(F.line.max, Math.floor(L.length / 2)) || !open(S, e, out.concat([q]), all)) return; out.push(q); }); return { seat: seat, stand: out.map(function (q) { return [q % S.W, Math.floor(q / S.W)]; }) };
    });
  }
  function open(S, e, no, all) { // 這幾格站了人，其他地方還走不走得到
    var see = {}, Q = [e[1] * S.W + e[0]], h = 0, pt = R.port(S); no.forEach(function (q) { see[q] = 1; }); see[Q[0]] = 1; for (; h < Q.length; h++) { var c = Q[h], x = c % S.W, y = (c - x) / S.W; R.V.forEach(function (v) { var n = (y + v[1]) * S.W + x + v[0]; if (R.free(S, x + v[0], y + v[1]) && !see[n]) { see[n] = 1; Q.push(n); } }); if (pt[c] !== undefined && !see[pt[c]]) { see[pt[c]] = 1; Q.push(pt[c]); } } return Q.length + no.length >= all;
  }
  function most(S, a) { var p = places(S, a); return Math.min(F.line.max, p.seat.length + p.stand.length); }
  function cap(S, a) { var m = most(S, a); return a.wm === undefined ? m : Math.min(m, a.wm); }
  function list(S) { return S.guests.filter(function (g) { return g.qn && g.seat === '' && (g.st === 'wait' || g.st === 'hold'); }).sort(function (a, b) { return a.wo - b.wo; }); }
  function called(S) { return S.guests.filter(function (g) { return g.cd !== undefined && g.st === 'seat'; }); }
  function stat(S, i, n) { var d = S.day.s.wl = S.day.s.wl || [0, 0, 0, 0, 0, 0, 0, 0]; d[i] += n; }
  function cosy(S, a) { // 舒適 0～1：這一區的裝飾值；地上有髒汙就打折
    var n = R.memo(S, 'wc' + a.id, function () { var v = 0; S.items.forEach(function (it) { if (C.area.over(a, it)) v += C.fu[it.k].deco || 0; }); return Math.min(1, v / F.line.deco); }), d = S.spots.filter(function (s) { return C.area.inn(a, s.x, s.y); }).length; return Math.max(0, n * (1 - d * F.line.dirt));
  }
  function rate(S, g) { var a = g.sit && g.ws && C.area.get(S, g.wz); return a ? F.line.sit - (F.line.sit - 1 + F.line.cut) * cosy(S, a) : 1; } // 耐心減少的速度
  function place(S, g, no) { // 安排位置：先找坐的、再找站的、再到門口。回傳 false＝都滿了
    var L = list(S).filter(function (x) { return x !== g; }), h = R.here(S, g), b = null, bd = 1e9; zones(S).forEach(function (a) {
      var M = L.filter(function (x) { return x.wz === a.id; }), P = places(S, a); if (M.length >= cap(S, a)) return;
      if (!no) P.seat.forEach(function (c) { if (M.some(function (x) { return x.ws === c.id; })) return; var p = R.near(S, h[0], h[1], R.spots(S, c)), d = p ? R.dist(S, p[0], p[1])[h[1] * S.W + h[0]] : -1; if (d >= 0 && d < bd) { bd = d; b = [a.id, c.id]; } });
      P.stand.forEach(function (p, i) { if (M.some(function (x) { return x.wp && x.wp[0] === p[0] && x.wp[1] === p[1]; })) return; var d = R.dist(S, p[0], p[1])[h[1] * S.W + h[0]]; if (d < 0) return; d += 1000 + i * .01; if (d < bd) { bd = d; b = [a.id, '', p]; } });
    });
    if (!b) { if (L.filter(function (x) { return !x.wz; }).length >= F.traffic.wait) return false; g.wz = ''; g.ws = ''; delete g.wp; return true; } g.wz = b[0]; g.ws = b[1]; if (b[2]) g.wp = b[2].slice(); else delete g.wp; return true;
  }
  function join(S, g) { // 領號碼；店裡最多 F.line.max 位在等
    if (list(S).length >= F.line.max || !place(S, g)) { stat(S, 3, 1); return false; } stat(S, 0, 1); if (C.vip.member(S, g)) { g.qv = 1; g.qn = S.day.s.wv = (S.day.s.wv || 0) + 1; } else g.qn = S.day.s.wq = (S.day.s.wq || 0) + 1; g.wo = ++S.seq; g.wt = 0; g.ss = 0; return true;
  }
  function come(S, g) { // 走進店裡：前面沒有人在等就直接找座位
    if (free1(S) && X.takeSeat(S, g)) return; if (!join(S, g)) return X.leave(S, g, 'leave', C.say.bad[2]); g.st = 'wait'; g.t = 0; X.setPat(g, F.guest.seatPat);
  }
  function free1(S) { return !on(S) || !list(S).length || C.vip.on(S) && !first(S); } // 不會插隊：沒有人在等，或剩下的空位前面的人都不能坐（VIP 區）
  function first(S) { var r, v = C.vip.on(S); return list(S).filter(function (g) { return (g.st === 'wait' || (r === undefined ? r = C.dine.room(S) : r)) && (!v || C.vip.can(S, g)); })[0]; } // 輪到誰；想坐下吃剛買的商品的客人，要等留給他們的座位
  function up(S, g) { var c = g.ws && R.get(S).id[g.ws]; if (g.sit && c) X.stand(S, g, c); g.sit = 0; }
  function call(S, g) { // 先保留餐桌座位，成功了才叫號
    var w = g.t, e, sat = g.sit; if (!X.seatFree(S).length) return false; up(S, g); if (!X.takeSeat(S, g)) { if (sat) g.tx = null; return false; } e = R.near(S, Math.round(g.x), Math.round(g.y), R.spots(S, R.get(S).id[g.seat]));
    if (g.ws && sat && cosy(S, C.area.get(S, g.wz)) >= F.line.nice) C.mind.hit(S, g, 'Y'); g.cd = Math.round((S.now + (e ? R.dist(S, e[0], e[1])[Math.round(g.y) * S.W + Math.round(g.x)] / F.guest.speed : 0) + F.line.call) * 10) / 10; stat(S, 1, 1); stat(S, 6, Math.round(w)); S.day.s.wl[7] = Math.max(S.day.s.wl[7], Math.round(w)); free(g); X.ev('called', g); return true;
  }
  function free(g) { ['wz', 'ws', 'wp', 'ss'].forEach(function (k) { delete g[k]; }); }
  function wipe(g) { free(g); ['qn', 'wo', 'wt', 'cd', 'cr', 'cx', 'sd', 'qv'].forEach(function (k) { delete g[k]; }); }
  function step(S, g, dt, av, qi) { // 等候中。回傳 true＝叫到了，可以去坐
    if (first(S) === g && call(S, g)) return true; var a = g.wz && C.area.get(S, g.wz), P = a && a.w === 1 ? places(S, a) : null, c = g.ws && P && P.seat.filter(function (x) { return x.id === g.ws; })[0], p, h;
    if (g.wz && !(c || P && g.wp && P.stand.some(function (q) { return q[0] === g.wp[0] && q[1] === g.wp[1]; }))) { up(S, g); g.wz = g.ws = ''; delete g.wp; P = null; } // 區域改了、椅子搬走了：重新安排
    if (!g.ws && Math.floor(g.t) !== Math.floor(g.t - dt) && better(S, g)) { h = [g.wz, g.wp]; if (!place(S, g, behind(S, g))) { g.wz = h[0]; g.ws = ''; if (h[1]) g.wp = h[1]; } c = g.ws && R.get(S).id[g.ws]; } // 有人離開空出座位：站著的人補上
    if (g.ws && c) { if (!g.sit) { h = R.here(S, g); p = R.near(S, h[0], h[1], R.spots(S, c)); if (p) { X.go(S, g, p[0], p[1]); if (X.walk(g, F.guest.speed, dt)) { g.x = c.x; g.y = c.y; g.d = c.d; g.p = []; g.sit = 1; g.tx = null; if (!g.sd) { g.sd = 1; stat(S, 2, 1); } } } } }
    else if (g.wp) { X.go(S, g, g.wp[0], g.wp[1]); if (X.walk(g, F.guest.speed, dt)) { g.ss += dt; if (g.ss >= F.line.stand) C.mind.hit(S, g, 'Z'); } } else { h = R.entry(S); X.standBy(S, g, h[0], h[1], qi.w++, av); if (X.walk(g, F.guest.speed, dt)) { g.ss = (g.ss || 0) + dt; if (g.ss >= F.line.stand) C.mind.hit(S, g, 'Z'); } }
    g.wt += dt * rate(S, g); return false;
  }
  function behind(S, g) { var L = list(S), i = L.indexOf(g); return L.some(function (x, j) { return j < i && !x.ws; }); } // 前面還有人站著：空椅子先讓他
  function better(S, g) { // 有沒有更好的位置
    var L = list(S), ahead = behind(S, g); return zones(S).some(function (a) { var M = L.filter(function (x) { return x.wz === a.id; }), P = places(S, a); if (M.length - (g.wz === a.id ? 1 : 0) >= cap(S, a)) return false; return !g.wz && M.length < P.stand.length || !ahead && P.seat.some(function (c) { return !M.some(function (x) { return x.ws === c.id; }); }); });
  }
  function late(S, g) { // 叫到號、正在走過去：太久沒到就提醒一次，再不到就排到最後面；第二次就離開
    if (g.st !== 'seat') return wipe(g); if (S.now < g.cd) return; if (!g.cr) { g.cr = 1; g.cd = Math.round((S.now + F.line.more) * 10) / 10; X.ev('called', g); return; }
    stat(S, 5, 1); var x = g.cx, n = g.qn; g.seat = ''; g.tx = null; g.p = []; delete g.cd; delete g.cr; delete g.va; delete g.vf; delete g.vp; if (x || g.buy || list(S).length >= F.line.max || !place(S, g)) return X.leave(S, g, 'leave', ''); g.cx = 1; g.qn = n; g.wo = ++S.seq; g.ss = 0; g.st = 'wait'; g.t = 0;
  }
  function out(S, g) { if (g.qn === undefined) return; if (g.seat === '') { if (g.st !== 'seat') stat(S, 4, 1); up(S, g); } wipe(g); } // 離開店裡：座位、號碼都放掉
  function edit(S, a, op, v) { // 工作區域的設定
    if (!F.line) return '雲端還沒更新，暫時不能使用'; var it; if (op === 'wait') { if (v === 2) return C.vip.edit(S, a, 'on'); if (v !== 0 && v !== 1) return '不正確的動作'; ['w', 'wm', 'dn', 'vl', 'vf', 'vo'].forEach(function (k) { delete a[k]; }); if (v) a.w = 1; return ''; } if (a.w !== 1) return '這一區不是等候區';
    if (op === 'wcap') { if (typeof v !== 'number' || Math.floor(v) !== v || v < 1 || v > most(S, a)) return '人數超過這一區的空間'; if (v === most(S, a)) delete a.wm; else a.wm = v; return ''; }
    it = S.items.filter(function (i) { return i.id === v; })[0]; if (!it || C.fu[it.k].role !== 'chair' || !chairs(S, a).some(function (i) { return i.id === v; })) return '這張椅子不在這一區'; a.dn = a.dn || {}; if (a.dn[v]) delete a.dn[v]; else a.dn[v] = 1; if (!Object.keys(a.dn).length) delete a.dn; return '';
  }
  function chairs(S, a) { var o = {}; R.role(S, 'chair').forEach(function (c) { if (zone(S, c) === a) o[R.base(c)] = 1; }); return S.items.filter(function (i) { return o[i.id]; }); } // 這一區裡的椅子和沙發（一件算一筆）
  function sig(S) { return JSON.stringify(zones(S).map(function (a) { return [a.id, a.r, a.dn]; })); } // 會影響「哪些椅子能用餐」的設定
  function fit(a) { if (a.w !== 1) { if (a.w !== 2) delete a.w; delete a.wm; delete a.dn; return; } if (a.wm !== undefined && !(typeof a.wm === 'number' && Math.floor(a.wm) === a.wm && a.wm >= 1 && a.wm <= 12)) delete a.wm; if (a.dn !== undefined) { if (!a.dn || typeof a.dn !== 'object' || Array.isArray(a.dn)) delete a.dn; else { Object.keys(a.dn).forEach(function (k) { if (a.dn[k] !== 1) delete a.dn[k]; }); if (!Object.keys(a.dn).length) delete a.dn; } } }
  function more(S) { return on(S) ? Math.min(F.line.max - F.traffic.wait, zones(S).reduce(function (n, a) { return n + Math.min(places(S, a).seat.length, cap(S, a)); }, 0)) : 0; } // 有座位可以等，店裡就能多來幾位
  C.line = { more: more, on: on, zones: zones, holds: holds, places: places, most: most, cap: cap, list: list, called: called, first: first, cosy: cosy, rate: rate, join: join, come: come, step: step, late: late, out: out, edit: edit, chairs: chairs, sig: sig, fit: fit, free: free1, no: function (g) { return (g.qv ? 'V' : 'A') + ('00' + (g.qn === undefined ? g : g.qn)).slice(-3); } };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- VIP 區和會員（規則 52）----------
 * 工作區域 a.w＝2 是 VIP 區；a.vl＝最低會員等級 1～5（沒有＝白銀）；a.vf＝服務費 %（沒有＝10）；a.vo＝1 一般客人可以付服務費入場。收碗盤看 a.sv，沒有＝員工收。
 * 會員等級直接用常客名單的累積消費算，不另外存。只限制「坐下、點餐」，走路可以通過。
 * 客人 g.va＝坐在哪個 VIP 區、g.vf＝入座時的服務費（之後改設定不影響）、g.vp＝1 不是會員付費入場、g.qv＝1 領 V 號碼。訂單 o.vf＝服務費，和餐費同一筆交易，只收一次。
 * S.day.s.vi＝[坐進 VIP 區的會員, 付費入場的, 服務費收入]。沒有 VIP 區、比賽：完全照舊。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, X = C.sim.kit;
  function areas(S) { return F.vip && !S.race ? (S.areas || []).filter(function (a) { return a.w === 2; }) : []; }
  function on(S) { return areas(S).length > 0; }
  function at(S, c) { return c && !C.line.holds(S, c) && areas(S).filter(function (a) { return C.area.inn(a, c.x, c.y); })[0] || null; } // 這個座位屬於哪個 VIP 區
  function level(v) { var L = F.vip.tier, i; for (i = L.length; i > 0; i--) if (v >= L[i - 1]) return i; return 0; } // 累積消費 → 0 不是會員、1～5
  function tier(S, g) { var r = F.vip && g.rg && S.reg && S.reg[g.rg]; return r ? level(r.v) : 0; }
  function low(a) { return a.vl === undefined ? F.vip.vl : a.vl; }
  function fee(a) { return a.vf === undefined ? F.vip.fee : a.vf; }
  function member(S, g) { var t = tier(S, g); return areas(S).some(function (a) { return t >= low(a); }); }
  function fit(S, g, L) { // 這位客人可以坐哪些空位：會員先坐 VIP 區；一般客人先坐普通座位，都滿了而且覺得值得才付費入場；服務費太高時會員也先坐普通座位
    if (!on(S)) return L; var t = tier(S, g), v = [], n = [], p = []; L.forEach(function (c) { var a = at(S, c); if (!a) n.push(c); else if (t >= low(a)) (fee(a) > F.vip.high && !g.buy ? p : v).push(c); else if (a.vo && !g.buy && C.reg.dice(parseInt(g.id.slice(1), 10), 31) < F.vip.will[fee(a) / 5]) p.push(c); }); return v.length ? v : n.length ? n : p;
  }
  function can(S, g) { return fit(S, g, X.seatFree(S)).length > 0; }
  function stat(S, i, n) { var d = S.day.s.vi = S.day.s.vi || [0, 0, 0]; d[i] += n; }
  function take(S, g, c) { // 選好座位：記下服務費。買完商品坐下吃的已經付過錢，不收
    drop(g); var a = on(S) && at(S, c), m; if (!a) return; m = tier(S, g) >= low(a); g.va = a.id; if (!m) g.vp = 1; if (fee(a) && !g.buy) g.vf = fee(a);
  }
  function drop(g) { delete g.va; delete g.vf; delete g.vp; }
  function sit(S, g) { if (!g.va) return; var a = C.area.get(S, g.va); stat(S, g.vp ? 1 : 0, 1); if (!a) return; if (C.line.cosy(S, a) >= F.vip.nice) X.note(S, g, 'V'); if (g.vf > F.vip.high) C.mind.hit(S, g, 'I'); }
  function serve(S, g, w, sec) { if (!g.va) return; if (sec > F.vip.wait) { if (g.vf) X.note(S, g, 'H', g.at, sec); } else if (w && w.k && w.z1 === g.va) X.note(S, g, 'G'); } // 上菜：專屬服務生送的、付了服務費卻等太久
  function rush(S, g, sec) { return !on(S) || !g ? 0 : sec >= F.vip.fair ? 2 : g.va ? 1 : 0; } // 2 等太久（不分誰）、1 VIP、0 一般
  function paid(S, o, v) { if (!o.vf) return; stat(S, 2, v - Math.round(v / (1 + o.vf / 100))); }
  function edit(S, a, op, v) {
    if (!F.vip) return '雲端還沒更新，暫時不能使用'; if (op === 'on') { a.w = 2; ['wm', 'dn'].forEach(function (k) { delete a[k]; }); return ''; } if (a.w !== 2) return '這一區不是 VIP 區'; var int = typeof v === 'number' && Math.floor(v) === v;
    if (op === 'vlv') { if (!int || v < 1 || v > F.vip.tier.length) return '不正確的動作'; if (v === F.vip.vl) delete a.vl; else a.vl = v; return ''; }
    if (op === 'vfee') { if (!int || v < 0 || v > F.vip.max || v % 5) return '不正確的動作'; if (v === F.vip.fee) delete a.vf; else a.vf = v; return ''; }
    if (v !== 0 && v !== 1) return '不正確的動作'; if (v) a.vo = 1; else delete a.vo; return '';
  }
  function trim(a) { var ok = function (k, lo, hi) { var v = a[k]; if (v !== undefined && !(a.w === 2 && typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi) || k === 'vf' && v % 5) delete a[k]; }; ok('vl', 1, 5); ok('vf', 0, 20); ok('vo', 1, 1); }
  C.vip = { on: on, areas: areas, at: at, level: level, tier: tier, low: low, fee: fee, member: member, fit: fit, can: can, take: take, sit: sit, serve: serve, rush: rush, paid: paid, edit: edit, trim: trim, name: function (t) { return t ? F.vip.name[t - 1] : ''; } };
})(typeof window !== 'undefined' ? window : globalThis);
