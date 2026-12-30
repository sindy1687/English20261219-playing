/* 星語稱號殿堂：稱號收藏、佩戴、取得通知、其他畫面的稱號外觀（window.ZT）
   雲端模式：稱號設定、取得、佩戴、到期都由雲端判斷與記錄（titleInfo／titleEquip／titleSeen）；
   本機預覽：同樣的規則在這台電腦的瀏覽器裡模擬（資料放在 zodiac_cloud_preview.tt）。
   稱號能力：只有「佩戴中」的稱號生效（同時只能戴 1 個）。進入戰鬥時鎖定當下的稱號，戰鬥中不能更換。
   能力只加在指定的來源（戰鬥數值、通關／學習金幣、經驗、卡片養成），不影響抽卡機率、保底、星鑽與星願券，
   也不會改變考試分數、判定、及格門檻、關卡最低戰力與 BOSS 特殊機制。GM／教師稱號只是身分展示，不給任何管理權限。
   每日學習計畫、課程正式測驗的金幣加成由雲端計算（GAS ttBonus），其餘在遊戲中計算。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  var IMG = 'assets/titles/';
  // 48 個內建稱號的專屬徽章圖：名牌中心高度%、名牌高度%、圖高/圖寬%、1=深色名牌（字用淺色）
  var ART = 'assets/titles/badge/';
  var GART = { gd_new: '01', gd_star: '02', gd_don: '03', gd_know: '04', gd_feed: '05', gd_guard: '06', gd_res: '07', gd_pact: '08', gd_conq: '09', gd_hero: '10', gd_ever: '11', gd_king: '12' }; // 公會稱號用站長上傳的 assets/guild/guild-title-編號
  function artOf(id) { return GART[id] ? 'assets/guild/guild-title-' + GART[id] + '.webp' : ART + id + '.webp'; }
  var BAN = { gd_new: [50,50,47.1], gd_star: [51,55,40.6,1], gd_don: [47,55,37,1], gd_know: [55,50,41.1,1], gd_feed: [50,50,36.8], gd_guard: [49,48,38.6], gd_res: [50,40,44.6], gd_pact: [50,40,43.1,1], gd_conq: [50,32,46.1], gd_hero: [50,40,45.9,1], gd_ever: [50,38,45.4], gd_king: [50,36,50.9,1], t_new: [74.9,24.9,74], t_ok50: [74.6,25.6,74], t_ok100: [74.8,25.2,74], t_ok500: [71,21.8,78], t_ok1k: [70.5,22.2,74], t_ok3k: [69.8,21.3,77], t_ok10k: [78.5,16.7,81,1], t_acc: [78.5,19.9,75,1], t_perf: [79.4,17.9,78,1], t_d7: [80.9,17.5,83,1], t_d30: [79.5,17.9,78,1], t_d100: [79,14.1,79,1], a_first: [73.2,19.9,71], a_forest: [74.2,19.2,73], a_c5: [73.8,19.5,72], a_c10: [72.3,19.1,76], a_isle: [75.2,18.2,81], a_isle12: [71.4,14.7,94], a_tw10: [74,22.2,69,1], a_tw30: [75.6,21.1,73,1], a_tw50: [75.4,20.8,74,1], a_tw70: [76.4,19.6,81,1], a_tw90: [75,17.2,90,1], a_tw100: [75.5,15,89,1], r_w3: [70.5,24.6,74], r_w2: [70.1,23.6,73], r_w1: [70,21.8,75], r_mlv: [73.3,17.2,84], r_mcard: [72.5,19.7,82], r_mclear: [74.8,18.1,90], r_mcombo: [72.1,19.9,82], r_m5: [74.3,18.3,88], c_10: [76.7,26.4,69,1], c_30: [76.8,21.1,73,1], c_60: [75.9,17.5,75,1], c_ssr: [73.4,17.2,83,1], c_evo: [76.4,18.1,81,1], c_pw: [73.6,16.5,82,1], e_xmas: [76.3,16.9,79], e_cny: [72.8,16.4,84], e_moon: [76,17.2,76], e_hw: [72.7,17.9,77], e_anniv: [73.3,16.9,84], e_coop: [71.8,18.9,74], s_creator: [73.9,19,68], s_teacher: [77.9,18.9,65], s_guard: [73.4,19.9,67], s_legend: [70.8,19.8,65] };
  var RAR = { N: ['普通', '銀白色', 'rar-n'], R: ['稀有', '藍晶色', 'rar-r'], SR: ['史詩', '紫金色', 'rar-sr'], SSR: ['傳說', '黃金色', 'rar-ssr'], LTD: ['限定', '幻彩色', 'rar-ltd'] };
  var RAR_ORDER = { LTD: 5, SSR: 4, SR: 3, R: 2, N: 1 };
  var CATS = [['all', '全部'], ['learn', '學習'], ['adv', '冒險'], ['rank', '排行'], ['event', '活動'], ['guild', '公會'], ['special', '特殊']];
  var CAT_ZH = { learn: '學習', adv: '冒險', rank: '排行', event: '活動', guild: '公會', special: '特殊' };
  var EXP_ZH = { forever: '永久', week: '7 天', month: '至下次月榜結算' };
  /* ---------- 稱號能力 ----------
     AB：能力種類 → [名稱, 群組]；群組 b＝轉珠戰鬥（可指定範圍）、x＝經驗、c＝金幣、w＝單字冒險、k＝卡片養成
     數值：百分比（轉珠時間是秒）；evoCost 是「減少」的百分比。雲端 GAS 用同一份種類與預設值（TT_AB／TT_AB_DEF） */
  var AB = {
    atk: ['全隊攻擊', 'b'], hp: ['全隊生命', 'b'], rec: ['全隊回復', 'b'],
    fire: ['火屬性攻擊', 'b'], water: ['水屬性攻擊', 'b'], wood: ['木屬性攻擊', 'b'], light: ['光屬性攻擊', 'b'], dark: ['暗屬性攻擊', 'b'],
    combo: ['Combo 額外傷害', 'b'], boss: ['BOSS 傷害', 'b'], cut: ['受到傷害降低', 'b'], time: ['轉珠時間', 'b'],
    pexp: ['玩家經驗', 'x'], lexp: ['學習經驗', 'x'], wordXp: ['單字練習經驗', 'x'], advXp: ['單字冒險經驗', 'x'], gramXp: ['文法與閱讀經驗', 'x'],
    clearCoin: ['通關金幣', 'c'], lcoin: ['學習金幣', 'c'], wordCoin: ['單字練習金幣', 'c'], advCoin: ['單字冒險金幣', 'c'], readCoin: ['閱讀探索金幣', 'c'],
    quizCoin: ['正式小測驗金幣', 'c'], dailyCoin: ['每日學習任務金幣', 'c'],
    advAtk: ['單字冒險攻擊', 'w'], enhExp: ['卡片強化經驗', 'k'], evoCost: ['卡片進化金幣消耗', 'k']
  };
  var AB_ORDER = Object.keys(AB);
  var AB_SCOPE = { all: '所有轉珠關卡', isle: '十二星域關卡', tower: '星座試煉塔' };
  var AB_ELS = ['fire', 'water', 'wood', 'light', 'dark'];
  var AB_LATER = { gramXp: '目前作用在「閱讀探索」的經驗值；文法練習開放經驗值後也會生效' }; // 還有部分獎勵來源沒開放的能力
  /* 首批 48 個稱號的預設能力：'種類:數值[:範圍[:Combo 門檻]]'，多個用逗號分開；GM 可在後台修改 */
  var AB_DEF = {
    t_new: 'lexp:1', t_ok50: 'wordCoin:2', t_ok100: 'wordXp:2', t_ok500: 'advXp:4', t_ok1k: 'readCoin:4', t_ok3k: 'advCoin:7', t_ok10k: 'lexp:10',
    t_acc: 'advAtk:4', t_perf: 'quizCoin:7', t_d7: 'dailyCoin:4', t_d30: 'gramXp:7', t_d100: 'lexp:8,lcoin:5',
    a_first: 'hp:2', a_forest: 'wood:4', a_c5: 'fire:3,water:3,wood:3,light:3,dark:3', a_c10: 'combo:7:all:5', a_isle: 'atk:7:isle', a_isle12: 'atk:5,hp:5,rec:5',
    a_tw10: 'hp:4', a_tw30: 'fire:4,water:4,wood:4,light:4,dark:4', a_tw50: 'cut:5:tower', a_tw70: 'atk:7:tower', a_tw90: 'boss:10', a_tw100: 'atk:8,hp:8,time:0.5',
    r_w3: 'clearCoin:3', r_w2: 'clearCoin:4', r_w1: 'clearCoin:7', r_mlv: 'pexp:10', r_mcard: 'enhExp:10', r_mclear: 'atk:10', r_mcombo: 'combo:10:all:7', r_m5: 'pexp:5,clearCoin:5',
    c_10: 'enhExp:2', c_30: 'evoCost:4', c_60: 'enhExp:7', c_ssr: 'enhExp:10', c_evo: 'evoCost:7', c_pw: 'atk:8,rec:5',
    e_xmas: 'water:5,rec:5', e_cny: 'clearCoin:8', e_moon: 'light:8', e_hw: 'dark:8', e_anniv: 'hp:5,pexp:5', e_coop: 'rec:5,hp:5',
    t_lib: 'readCoin:8,gramXp:5', t_rd1: 'readCoin:2', t_rd10: 'readCoin:4', t_rd40: 'readCoin:6,gramXp:3', t_rd3s: 'gramXp:5', t_rdd7: 'readCoin:3', t_rdd30: 'readCoin:8,gramXp:6', t_pr10: 'wordXp:1', t_pr50: 'wordXp:3', t_prd7: 'wordCoin:3', t_ral5: 'readCoin:2', t_rrv7: 'readCoin:2', t_rev3: 'readCoin:3', t_ral20: 'readCoin:4,gramXp:2', t_rps3: 'readCoin:3', x_link: 'lcoin:1', x_cl30: 'lcoin:2', x_st90: 'dailyCoin:3', x_st300: 'lcoin:5,dailyCoin:3', x_q4: 'dailyCoin:4', x_q12: 'lcoin:6,dailyCoin:4', s_creator: '', s_teacher: '', s_guard: 'hp:5,rec:5', s_legend: 'lexp:10,clearCoin:5'
  };
  var AB_NOTE = { s_creator: 'GM 專屬皇冠、上線通知、專屬聊天名牌（身分展示，由伺服器驗證）', s_teacher: '教師專屬辨識標誌、班級聊天身分顯示（身分展示，由伺服器驗證）' };
  function abParse(str) {
    return String(str || '').split(',').filter(Boolean).map(function (p) { var a = p.split(':'), o = { k: a[0], v: +a[1] }; if (a[2] && a[2] !== 'all') o.s = a[2]; if (a[3]) o.n = +a[3]; return o; });
  }
  function abClean(list) { // GM 設定的能力：只收認得的種類、合理範圍的數值（雲端 ttCleanAb 同規則）
    var out = [], seen = {};
    (Array.isArray(list) ? list : []).slice(0, 12).forEach(function (a) {
      a = a || {}; var k = String(a.k || ''), v = Math.round(+a.v * 10) / 10, max = k === 'time' ? 3 : 30;
      if (!AB[k] || !(v > 0 && v <= max)) return;
      var o = { k: k, v: v };
      if (AB[k][1] === 'b' && AB_SCOPE[a.s] && a.s !== 'all') o.s = a.s;
      if (k === 'combo') o.n = Math.max(2, Math.min(20, Math.round(+a.n || 5)));
      var key = k + '|' + (o.s || '') + '|' + (o.n || ''); if (seen[key]) return; seen[key] = 1;
      out.push(o);
    });
    return out;
  }
  function abOf(d) { // 稱號的能力清單（GM 改過用 GM 的，否則用預設）
    if (!d) return [];
    if (Array.isArray(d.ab)) return abClean(d.ab);
    return abParse(AB_DEF[d.id]);
  }
  function abNum(v) { return (Math.round(v * 10) / 10).toString(); }
  function abText(a) { // 一條能力的中文說明
    var nm = AB[a.k] ? AB[a.k][0] : a.k, t;
    if (a.k === 'time') t = nm + '＋' + abNum(a.v) + ' 秒';
    else if (a.k === 'evoCost' || a.k === 'cut') t = nm + '－' + abNum(a.v) + '%';
    else if (a.k === 'combo') t = '達成 ' + (a.n || 5) + ' Combo 時，額外傷害＋' + abNum(a.v) + '%';
    else t = nm + '＋' + abNum(a.v) + '%';
    if (a.s && AB_SCOPE[a.s]) t = AB_SCOPE[a.s] + '・' + t;
    return t;
  }
  function abLines(list) { // 五種屬性數值一樣時合併成一行
    var out = [], els = list.filter(function (a) { return AB_ELS.indexOf(a.k) >= 0 && !a.s; });
    var same = els.length === 5 && els.every(function (a) { return a.v === els[0].v; });
    var mergedDone = false;
    list.forEach(function (a) {
      if (same && AB_ELS.indexOf(a.k) >= 0 && !a.s) { if (!mergedDone) { out.push({ t: '五種屬性攻擊＋' + abNum(a.v) + '%', a: a }); mergedDone = true; } return; }
      out.push({ t: abText(a), a: a, later: AB_LATER[a.k] });
    });
    return out;
  }
  /* 首批 48 個稱號：[id, 名稱, 分類, 稀有度, 圖示, 取得條件, [條件種類, 數量], 期限, 子分類]
     條件種類：create 建立角色｜ok 累積答對｜a20 20 題以上首答 90%｜p20 20 題以上全對｜streak 連續學習天數｜days 累積學習天數
              clear 冒險通關數｜forest 森林主線關卡｜c5 5 Combo 次數｜combo 單回合最高 Combo｜isle 完成 10 關的星域數｜isles 星域通關總數
              tower 試煉塔樓層｜cards 卡片種類｜ssr SSR 卡種類｜evo 進化次數｜power 隊伍戰力｜rank 排行榜正式結算｜role 身分｜gm GM 發放 */
  var BASE = [
    ['t_new', '學院新生', 'learn', 'N', '🎓', '完成角色創建', ['create', 1]],
    ['t_ok50', '單字新星', 'learn', 'N', '✨', '累積答對 50 題', ['ok', 50]],
    ['t_ok100', '單字學徒', 'learn', 'N', '📘', '累積答對 100 題', ['ok', 100]],
    ['t_ok500', '單字魔法師', 'learn', 'R', '🪄', '累積答對 500 題', ['ok', 500]],
    ['t_ok1k', '英語探索者', 'learn', 'R', '🧭', '累積答對 1,000 題', ['ok', 1000]],
    ['t_ok3k', '單字大師', 'learn', 'SR', '📚', '累積答對 3,000 題', ['ok', 3000]],
    ['t_ok10k', '英語傳奇', 'learn', 'SSR', '🌟', '累積答對 10,000 題', ['ok', 10000]],
    ['t_acc', '精準施法者', 'learn', 'R', '🎯', '單字冒險單場至少 20 題，且首次答題正確率 90% 以上', ['a20', 1]],
    ['t_perf', '完美魔法師', 'learn', 'SR', '💯', '累積 10 次單場至少 20 題的全對挑戰', ['p20', 10]],
    ['t_d7', '勤學冒險者', 'learn', 'R', '📅', '連續 7 天完成學習任務（今日任務：單字答對 10 題）', ['streak', 7]],
    ['t_d30', '星光學者', 'learn', 'SR', '🌙', '連續 30 天完成學習任務', ['streak', 30]],
    ['t_d100', '智慧之星', 'learn', 'SSR', '💡', '累積 100 天完成學習任務', ['days', 100]],
    ['a_first', '初階冒險者', 'adv', 'N', '🗡️', '首次通關冒險關卡', ['clear', 1]],
    ['a_forest', '森林守護者', 'adv', 'R', '🌲', '通關星光森林（主線第 1 章）全部 7 關', ['forest', 7]],
    ['a_c5', '元素操控者', 'adv', 'R', '🔥', '轉珠戰鬥累積達成 50 次 5 Combo 以上', ['c5', 50]],
    ['a_c10', '連擊達人', 'adv', 'SR', '⚡', '單回合達成 10 Combo', ['combo', 10]],
    ['a_isle', '星域征服者', 'adv', 'SR', '🌌', '完成任一星座的全部 10 關', ['isle', 1]],
    ['a_isle12', '十二星域守護者', 'adv', 'SSR', '🪐', '通關十二星域全部 120 關', ['isles', 120]],
    ['a_tw10', '星光挑戰者', 'adv', 'R', '🗼', '通過星座試煉塔 10F', ['tower', 10]],
    ['a_tw30', '元素征服者', 'adv', 'R', '🔮', '通過星座試煉塔 30F', ['tower', 30]],
    ['a_tw50', '星塔守護者', 'adv', 'SR', '🏰', '通過星座試煉塔 50F', ['tower', 50]],
    ['a_tw70', '星辰支配者', 'adv', 'SR', '🌠', '通過星座試煉塔 70F', ['tower', 70]],
    ['a_tw90', '神域征服者', 'adv', 'SSR', '⚜️', '通過星座試煉塔 90F', ['tower', 90]],
    ['a_tw100', '星辰試煉之王', 'adv', 'SSR', '👑', '通過星座試煉塔 100F', ['tower', 100]],
    ['c_10', '星卡收藏家', 'adv', 'N', '🃏', '收藏 10 種不同卡片', ['cards', 10], 0, 'card'],
    ['c_30', '魔法收藏家', 'adv', 'R', '🎴', '收藏 30 種不同卡片', ['cards', 30], 0, 'card'],
    ['c_60', '星願鑑賞家', 'adv', 'SR', '💫', '收藏 60 種不同卡片', ['cards', 60], 0, 'card'],
    ['c_ssr', '傳說收藏家', 'adv', 'SSR', '💎', '收藏 20 種不同 SSR 卡片', ['ssr', 20], 0, 'card'],
    ['c_evo', '進化研究者', 'adv', 'SR', '🧪', '完成 10 次卡片進化', ['evo', 10], 0, 'card'],
    ['c_pw', '星辰戰團', 'adv', 'SSR', '🛡️', '隊伍戰力達到 100,000', ['power', 100000], 0, 'card'],
    ['r_w3', '星光菁英', 'rank', 'R', '🥉', '任一週榜正式結算第 3 名（有效 7 天）', ['rank', 'w3'], 'week'],
    ['r_w2', '星辰英傑', 'rank', 'R', '🥈', '任一週榜正式結算第 2 名（有效 7 天）', ['rank', 'w2'], 'week'],
    ['r_w1', '本週之星', 'rank', 'SR', '🥇', '任一週榜正式結算第 1 名（有效 7 天）', ['rank', 'w1'], 'week'],
    ['r_mlv', '月榜霸主', 'rank', 'SSR', '👑', '月榜等級榜第 1 名（有效至下次月榜結算）', ['rank', 'm_level'], 'month'],
    ['r_mcard', '幻卡收藏王', 'rank', 'SSR', '🃏', '月榜收藏榜第 1 名（有效至下次月榜結算）', ['rank', 'm_cards'], 'month'],
    ['r_mclear', '星域冒險王', 'rank', 'SSR', '🗺️', '月榜通關榜第 1 名（有效至下次月榜結算）', ['rank', 'm_clear'], 'month'],
    ['r_mcombo', '無雙連擊王', 'rank', 'SSR', '⚡', '月榜連擊榜第 1 名（有效至下次月榜結算）', ['rank', 'm_combo'], 'month'],
    ['r_m5', '榮耀傳奇', 'rank', 'SSR', '🏆', '累積獲得 5 次月榜冠軍（永久保留）', ['rank', 'm5']],
    ['e_xmas', '聖誕星光使者', 'event', 'LTD', '🎄', '完成聖誕活動任務', ['gm', 0]],
    ['e_cny', '新春迎福者', 'event', 'LTD', '🧧', '完成新年活動任務', ['gm', 0]],
    ['e_moon', '月兔祈願者', 'event', 'LTD', '🌕', '完成中秋限定活動', ['gm', 0]],
    ['e_hw', '南瓜魔法師', 'event', 'LTD', '🎃', '完成萬聖節活動', ['gm', 0]],
    ['e_anniv', '星語週年守護者', 'event', 'LTD', '🎂', '完成學院週年慶活動', ['gm', 0]],
    ['e_coop', '星願同行者', 'event', 'LTD', '🌟', '完成指定全服合作活動', ['gm', 0]],
    ['s_creator', '星語創世者', 'special', 'LTD', '🌌', 'GM 專屬（僅最高管理者）', ['role', 'super']],
    ['s_teacher', '學院導師', 'special', 'SR', '🧑‍🏫', '教師專屬（驗證教師帳號）', ['role', 'teacher']],
    ['s_guard', '星光守護使', 'special', 'SR', '✨', '由 GM 頒發給具有特殊貢獻的冒險者', ['gm', 0]],
    ['s_legend', '星語傳奇', 'special', 'LTD', '💠', '由 GM 指定發放的特殊榮譽獎勵', ['gm', 0]],
    ['t_lib', '魔法圖書館員', 'learn', 'SR', '📚', '閱讀探索累積 90 顆星（領取閱讀星數獎勵時發放）', ['gm', 0]],
    ['t_rd1', '小小讀者', 'learn', 'N', '📖', '在魔法圖書館讀完 1 篇文章', ['rdn', 1]],
    ['t_rd10', '閱讀小達人', 'learn', 'R', '📗', '讀完 10 篇不同的文章', ['rdn', 10]],
    ['t_rd40', '圖書館探險家', 'learn', 'SR', '🗺️', '讀完 40 篇不同的文章', ['rdn', 40]],
    ['t_rd3s', '三星閱讀家', 'learn', 'SR', '🌟', '10 篇文章拿到三顆星', ['rd3', 10]],
    ['t_rdd7', '每日閱讀者', 'learn', 'R', '📅', '累積 7 天在魔法圖書館讀完文章', ['rdd', 7]],
    ['t_rdd30', '閱讀不停歇', 'learn', 'SSR', '🔥', '累積 30 天在魔法圖書館讀完文章', ['rdd', 30]],
    ['t_pr10', '發音小學徒', 'learn', 'N', '🎙️', '跟讀練習 10 個不同的單字', ['prn', 10]],
    ['t_pr50', '清晰發音家', 'learn', 'R', '🗣️', '跟讀練習 50 個不同的單字', ['prn', 50]],
    ['t_prd7', '天天開口說', 'learn', 'SR', '📢', '累積 7 天練滿 5 個不同單字的發音', ['prd', 7]],
    ['t_ral5', '朗讀新星', 'learn', 'N', '🎤', '完成 5 篇不同文章的課文朗讀挑戰', ['ral', 5]],
    ['t_ral20', '故事朗讀家', 'learn', 'R', '🎙️', '完成 20 篇不同文章的課文朗讀挑戰', ['ral', 20]],
    ['t_rps3', '護照收藏家', 'learn', 'R', '🛂', '閱讀護照集滿 3 頁', ['rps', 3]],
    ['t_rrv7', '複習小達人', 'learn', 'N', '🧠', '完成 7 天的智慧複習', ['rrv', 7]],
    ['t_rev3', '主題閱讀家', 'learn', 'R', '🌟', '完成 3 次主題閱讀活動', ['rev', 3]],
    ['x_link', '雙界旅人', 'learn', 'N', '🌀', '用星語帳號綁定數學世界的角色', ['xwl', 1]], // 跨世界成就：雲端判斷發放（星語跨站世界.gs）
    ['x_cl30', '森林小探險家', 'learn', 'R', '🍃', '在數學世界過 30 關（綁定後由數學世界回報）', ['xwc', 30]],
    ['x_st90', '數學星光使', 'learn', 'SR', '⭐', '數學世界累積 90 顆星（綁定後由數學世界回報）', ['xws', 90]],
    ['x_st300', '森林智者', 'learn', 'SSR', '🌳', '數學世界累積 300 顆星（綁定後由數學世界回報）', ['xws', 300]],
    ['x_q4', '跨界學習者', 'learn', 'SR', '🌈', '完成 4 週「雙世界學習週」跨世界任務', ['xwq', 4]],
    ['x_q12', '雙界守護者', 'learn', 'SSR', '🌌', '完成 12 週「雙世界學習週」跨世界任務', ['xwq', 12]],
    ['wb_c7', '七曜龍皇收藏家', 'event', 'LTD', '🌈', '收集全部 7 張世界王限定角色卡（世界王寶箱、龍鱗碎片兌換）', ['wbc', 7]],
    ['wb_j10', '討伐新星', 'event', 'R', '🐲', '世界王討伐累計參與 10 次', ['wbj', 10]],
    ['wb_j50', '星界守衛者', 'event', 'SR', '🛡️', '世界王討伐累計參與 50 次', ['wbj', 50]],
    ['wb_k30', '屠龍勇者', 'event', 'SR', '🗡️', '參與並成功討伐世界王 30 次', ['wbk', 30]],
    ['wb_l10', '終焉一擊', 'event', 'SSR', '💥', '對世界王打出最後一擊 10 次', ['wbl', 10]],
    ['wb_d1e8', '龍皇征服者', 'event', 'SSR', '🐉', '世界王傷害累計達 1 億', ['wbd', 100000000]],
    ['wb_t20', '世界的支配者', 'event', 'LTD', '👑', '累計取得世界王傷害榜第 1 名 20 次', ['wbt', 20]],
    ['wb_rule', '星辰討伐王', 'event', 'LTD', '🏆', '在世界王商店用 500 枚世界王徽章兌換的限定稱號', ['gm', 0]],
    ['gd_new', '公會新星', 'guild', 'N', '🏰', '首次加入星辰公會', ['gdj', 1]],
    ['gd_star', '星辰夥伴', 'guild', 'N', '🤝', '完成 10 次公會任務', ['gdq', 10]],
    ['gd_don', '星光奉獻者', 'guild', 'R', '💝', '公會累積貢獻達 1,000', ['gdc', 1000]],
    ['gd_know', '知識傳承者', 'guild', 'R', '📖', '完成 100 次公會學習任務（單字、文法、閱讀、發音）', ['gdl', 100]],
    ['gd_feed', '幼龍照護員', 'guild', 'R', '🍎', '餵食公會守護獸 50 次', ['gdf', 50]],
    ['gd_guard', '公會守護騎士', 'guild', 'SR', '🛡️', '挑戰公會魔王 30 次', ['gdb', 30]],
    ['gd_res', '星辰研究者', 'guild', 'SR', '🔬', '有貢獻的公會把任一研究升到 Lv.10', ['gdr', 10]],
    ['gd_pact', '龍之契約者', 'guild', 'SR', '🐾', '參與養成的公會守護獸達到 Lv.50', ['gdp', 50]],
    ['gd_conq', '公會星域征服者', 'guild', 'SR', '⚔️', '參與完成 20 次公會魔王討伐', ['gdk', 20]],
    ['gd_hero', '傳說公會英雄', 'guild', 'SSR', '🏅', '公會累積貢獻達 50,000', ['gdc', 50000]],
    ['gd_ever', '永恆星龍使', 'guild', 'SSR', '🐉', '公會守護獸達到 Lv.100，而且自己累積養成 5,000 經驗', ['gde', 5000]],
    ['gd_king', '星辰公會之王', 'guild', 'SSR', '👑', '領取公會週綜合排行第 1 名的獎勵（個人活躍要達標）', ['gdt', 1]],
    ['gd_legend', '公會傳說', 'guild', 'SSR', '🌟', '在公會商店用 5,000 貢獻幣兌換的稱號', ['gm', 0]],
    ['pk_new', '遊樂園小旅人', 'special', 'N', '🎡', '在遊樂園兌換商店用 200 星光遊樂幣兌換', ['gm', 0]],
    ['pk_fruit', '水果合成師', 'special', 'R', '🍉', '在遊樂園兌換商店用 500 星光遊樂幣兌換', ['gm', 0]],
    ['pk_link', '連線魔法師', 'special', 'R', '🧩', '在遊樂園兌換商店用 500 星光遊樂幣兌換', ['gm', 0]],
    ['pk_push', '推箱小智者', 'special', 'R', '📦', '在遊樂園兌換商店用 500 星光遊樂幣兌換', ['gm', 0]],
    ['pk_run', '酷跑旋風', 'special', 'R', '💨', '在遊樂園兌換商店用 500 星光遊樂幣兌換', ['gm', 0]],
    ['pk_mine', '暗影探測員', 'special', 'SR', '🔦', '在遊樂園兌換商店用 1,200 星光遊樂幣兌換', ['gm', 0]],
    ['pk_cat', '跳跳貓夥伴', 'special', 'SR', '🐾', '在遊樂園兌換商店用 1,200 星光遊樂幣兌換', ['gm', 0]],
    ['pk_tower', '疊塔建築師', 'special', 'SR', '🗼', '在遊樂園兌換商店用 1,200 星光遊樂幣兌換', ['gm', 0]],
    ['pk_star', '星光大玩家', 'special', 'SSR', '🎠', '在遊樂園兌換商店用 3,000 星光遊樂幣兌換', ['gm', 0]],
    ['pk_king', '遊樂園傳說', 'special', 'SSR', '🎪', '在遊樂園兌換商店用 6,000 星光遊樂幣兌換', ['gm', 0]]
  ];
  function baseDefs() {
    var o = {}; BASE.forEach(function (r, i) { o[r[0]] = { id: r[0], name: r[1], cat: r[2], rar: r[3], icon: r[4], desc: r[5], cond: r[6], exp: r[7] || 'forever', sub: r[8] || '', ord: i, on: true, hidden: false, fx: r[3] === 'LTD' }; });
    return o;
  }
  function mergeDefs(custom) { // 遊戲內建＋GM 新增／修改（custom：{id: 設定}）
    var o = baseDefs(), n = 1000;
    Object.keys(custom || {}).forEach(function (id) {
      var c = custom[id] || {}, b = o[id] || { id: id, cat: 'special', rar: 'N', icon: '🏅', desc: '', cond: ['gm', 0], exp: 'forever', sub: '', ord: n++, on: true, hidden: false, fx: false, custom: true };
      ['name', 'cat', 'rar', 'icon', 'desc', 'cond', 'exp', 'on', 'hidden', 'fx', 'img', 'ab', 'abOn'].forEach(function (k) { if (c[k] !== undefined) b[k] = c[k]; });
      if (b.name) o[id] = b;
    });
    return o;
  }
  /* ---------- 條件進度（雲端用同一套算法判斷：GAS ttMeasure） ---------- */
  function pos(a) { return Array.isArray(a) ? a.filter(function (x) { return +x > 0; }).length : 0; }
  function measure(cond, D) {
    var t = cond[0], p = D.prog || {}, ts = p.ts || {}, n = function (x) { return Math.max(0, Math.floor(+x || 0)); };
    switch (t) {
      case 'create': return D.ch ? 1 : 0;
      case 'ok': var s = 0; Object.keys(D.words || {}).forEach(function (k) { s += n((D.words[k] || {}).ok); }); return s;
      case 'a20': return n(ts.a20); case 'p20': return n(ts.p20); case 'streak': return n(ts.ls); case 'days': return n(ts.dn);
      case 'c5': return n(ts.c5); case 'evo': return n(ts.evo); case 'ssr': return n(ts.ssr); case 'power': return n(ts.pw);
      case 'clear': var c = pos(p.forest) + (p.mossClear ? 1 : 0) + pos((p.wq || {}).stars);
        if (p.adv && typeof p.adv === 'object') Object.keys(p.adv).forEach(function (k) { c += pos(p.adv[k]); });
        if (p.story && typeof p.story === 'object') Object.keys(p.story).forEach(function (k) { c += pos(p.story[k]); });
        return c;
      case 'forest': return pos(p.forest) + (p.mossClear && !(+((p.forest || [])[0]) > 0) ? 1 : 0);
      case 'combo': return n((p.combo || {}).all);
      case 'isle': var k1 = 0; if (p.adv && typeof p.adv === 'object') Object.keys(p.adv).forEach(function (k) { if (pos(p.adv[k]) >= 10) k1++; }); return k1;
      case 'isles': var k2 = 0; if (p.adv && typeof p.adv === 'object') Object.keys(p.adv).forEach(function (k) { k2 += Math.min(10, pos(p.adv[k])); }); return k2;
      case 'tower': return n(D.tower != null ? D.tower : p.tower);
      case 'cards': var seen = {}; (Array.isArray(D.cards) ? D.cards : []).forEach(function (x) { if (x && x.cid != null) seen[x.cid] = 1; }); return Object.keys(seen).length;
      case 'role': return D.role === cond[1] ? 1 : 0;
      case 'prn': case 'prd': // 發音練習：跟讀過幾個不同的單字、有幾天練滿 5 個不同的字（存檔裡的 zodiac_pron_）
        var PR = D.pron || {}, PW = PR.w && typeof PR.w === 'object' ? PR.w : {}, PD = PR.days && typeof PR.days === 'object' ? PR.days : {};
        if (t === 'prn') return Object.keys(PW).filter(function (k) { return k.indexOf('s:') !== 0 && PW[k] && +PW[k].n > 0; }).length;
        return Object.keys(PD).filter(function (k) { return PD[k] && Array.isArray(PD[k].ids) && PD[k].ids.length >= 5; }).length;
      case 'ral': return Object.keys((D.read || {}).al || {}).length; // 課文朗讀：完成朗讀的篇數（這台裝置的紀錄；雲端用朗讀紀錄判斷）
      case 'rps': return Object.keys((D.read || {}).ps || {}).length; // 閱讀護照：集滿（領過）的頁數
      case 'rrv': var RVd = ((D.read || {}).rv || {}).days || {}; return Object.keys(RVd).filter(function (k) { return RVd[k] && RVd[k].n > 0; }).length; // 智慧複習：有完成複習的天數（雲端用複習紀錄判斷）
      case 'rev': return Object.keys((D.read || {}).evg || {}).length; // 主題閱讀活動：完成（領過獎）的次數
      case 'gdj': case 'gdq': case 'gdc': case 'gdl': case 'gdf': case 'gdb': case 'gdr': case 'gdp': case 'gdk': case 'gde': case 'gdt': // 公會稱號：最近一次打開公會讀到的數字（只用來顯示進度；雲端判斷發放）
        return n(((window.ZGuild && ZGuild.stats && ZGuild.stats()) || {})[t]);
      case 'wbj': case 'wbk': case 'wbl': case 'wbd': case 'wbt': case 'wbc': // 世界王討伐：世界王畫面最近一次讀到的數字（只用來顯示進度；雲端判斷發放）
        return n(((window.ZWorldBoss && ZWorldBoss.stats && ZWorldBoss.stats()) || {})[t]);
      case 'xwl': case 'xws': case 'xwc': case 'xwq': // 跨世界成就：世界傳送門最近一次讀到的數字（只用來顯示進度；雲端判斷發放）
        var XW = D.xw || (window.ZWorldPortal && ZWorldPortal.xw && ZWorldPortal.xw()) || {}; return n(XW[t]);
      case 'rdn': case 'rd3': case 'rdd': // 閱讀探索（這台裝置的紀錄只用來顯示進度；雲端用閱讀紀錄判斷）
        var R = D.read || {}, U = R.u || {}, ks = Object.keys(U).filter(function (k) { return U[k] && U[k].c; });
        if (t === 'rdn') return ks.length;
        if (t === 'rd3') return ks.filter(function (k) { return (U[k].s || 0) >= 3; }).length;
        var dd = {}; (R.log || []).forEach(function (x) { if (x && x.at) dd[new Date(+x.at + 8 * 3600000).toISOString().slice(0, 10)] = 1; }); return Object.keys(dd).length;
    }
    return 0;
  }
  function autoCond(c) { return c && c[0] !== 'rank' && c[0] !== 'gm'; }
  function need(c) { return c[0] === 'role' ? 1 : Math.max(1, +c[1] || 1); }
  function expAt(exp, now) { // 取得時算出到期時間（''＝永久）
    now = now || Date.now();
    if (exp === 'week') return new Date(now + 7 * 864e5).toISOString();
    if (exp === 'month') { var d = new Date(now); return new Date(d.getFullYear(), d.getMonth() + 1, 1, 12).toISOString(); }
    if (+exp > 0) return new Date(now + +exp * 864e5).toISOString();
    return '';
  }

  /* ---------- 本機資料與快取 ---------- */
  function user() { return (A().user && A().user()) || ''; }
  function cloudOn() { var c = A().cloud; return !!(c && c.on && c.api); }
  function jget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function myData(u) {
    u = u || user();
    return { words: jget('zodiac_cg_words_' + u) || {}, prog: jget('zodiac_cg_prog_' + u) || {}, cards: jget('zodiac_cg_cards_' + u) || [], ch: localStorage.getItem('zodiac_character_' + u), read: jget('zodiac_read_' + u) || {}, pron: jget('zodiac_pron_' + u) || {} };
  }
  var st = { u: '', defs: baseDefs(), custom: {}, own: {}, eq: '', show: true, unseen: [], loaded: false, busy: null };
  function cacheKey() { return 'zt_cache_' + user(); }
  function loadCache() {
    var u = user(); if (st.u === u && st.loaded) return; st.u = u;
    var c = jget(cacheKey()) || {};
    st.custom = c.custom || {}; st.defs = mergeDefs(st.custom); st.own = c.own || {}; st.eq = c.eq || ''; st.show = c.show !== false; st.unseen = []; st.loaded = true;
  }
  function saveCache() { try { localStorage.setItem(cacheKey(), JSON.stringify({ custom: st.custom, own: st.own, eq: st.eq, show: st.show, at: Date.now() })); } catch (e) { } }
  function apply(j) { // titleInfo／titleEquip 的回傳
    if (!j) return;
    if (j.custom) { st.custom = j.custom; st.defs = mergeDefs(st.custom); }
    if (j.own) { var o = {}; j.own.forEach(function (x) { o[x.id] = x; }); st.own = o; }
    if (j.eq !== undefined) st.eq = j.eq || '';
    if (j.show !== undefined) st.show = j.show !== false;
    if (j.fr !== undefined && window.ZF) ZF.set(j.fr); // 使用中的頭像框
    if (j.legacy !== undefined) st.legacy = j.legacy || '';
    if (Array.isArray(j.unseen)) j.unseen.forEach(function (id) { if (st.unseen.indexOf(id) < 0) st.unseen.push(id); });
    saveCache(); homeSync();
  }
  function eqName() { var d = st.eq && st.own[st.eq] && st.defs[st.eq]; return d ? (st.show ? d.name : '') : (st.legacy || ''); } // legacy：GM 以前在排行榜手動設定的稱號
  function homeSync() { // 首頁資料卡、個人資料頁讀 zrank_title_ 這個快取
    try { localStorage.setItem('zrank_title_' + user(), eqName()); } catch (e) { }
    if (A().showTitle) A().showTitle();
    if (window.ZF) ZF.home();
  }

  /* ---------- 稱號能力：目前佩戴中的稱號（擁有、未到期、稱號與能力都啟用）才生效 ---------- */
  var locked = false; // 戰鬥中：鎖定稱號，不能更換
  function wornDef() {
    loadCache(); var id = st.eq; if (!id || !st.own[id]) return null;
    var x = st.own[id]; if (x.exp && new Date(x.exp).getTime() <= Date.now()) return null;
    var d = st.defs[id]; if (!d || d.on === false || d.abOn === false) return null;
    return d;
  }
  function guild(keys) { return window.ZGuild && ZGuild.bonus ? ZGuild.bonus(keys) : 0; } // 公會加成（守護獸、研究）：和稱號能力相加
  function bonus(keys, scope) { // 指定種類的加成合計（0.07＝7%）；scope：isle／tower（轉珠戰鬥用）
    keys = [].concat(keys); return worn(keys, scope) + guild(keys);
  }
  function worn(keys, scope) {
    var d = wornDef(), s = 0; if (!d) return 0;
    abOf(d).forEach(function (a) { if (keys.indexOf(a.k) >= 0 && (!a.s || a.s === scope)) s += a.v; });
    return Math.min(60, s) / 100;
  }
  function boost(n, keys, scope) { n = +n || 0; return n > 0 ? Math.round(n * (1 + bonus(keys, scope))) : n; }
  function battle(scope) { // 進入轉珠戰鬥時的稱號能力（鎖定這一份，整場不變）
    var d = wornDef(), o = { id: d ? d.id : '', name: d ? d.name : '', atk: 0, hp: 0, rec: 0, el: {}, combo: [], boss: 0, cut: 0, time: 0, drop: guild(['drop']) };
    ['atk', 'hp', 'rec'].forEach(function (k) { o[k] = guild([k]); }); // 公會加成也在這裡鎖定，戰鬥中升級研究不會突然變強
    if (!d) return o;
    abOf(d).forEach(function (a) {
      if (a.s && a.s !== scope) return;
      var v = a.v / 100;
      if (a.k === 'atk' || a.k === 'hp' || a.k === 'rec' || a.k === 'boss' || a.k === 'cut') o[a.k] += v;
      else if (AB_ELS.indexOf(a.k) >= 0) o.el[a.k] = (o.el[a.k] || 0) + v;
      else if (a.k === 'combo') o.combo.push([a.n || 5, v]);
      else if (a.k === 'time') o.time += a.v;
    });
    o.cut = Math.min(.5, o.cut);
    return o;
  }
  function setLock(on) { locked = !!on; if (window.ZGuild && ZGuild.lock) ZGuild.lock(locked); }

  /* ---------- 雲端／本機預覽 API ---------- */
  function api(action, data) {
    data = data || {};
    if (cloudOn()) return A().cloud.api(action, data).then(function (j) { if (!j || !j.success) throw new Error((j && j.message) || '雲端沒有回應'); return j; });
    return new Promise(function (ok, no) { var r = local(Object.assign({}, data, { action: action, username: user() })); if (r && r.success) ok(r); else no(new Error((r && r.message) || '發生錯誤')); });
  }
  function pvLoad() { try { return JSON.parse(localStorage.getItem('zodiac_cloud_preview') || '{}') || {}; } catch (e) { return {}; } }
  function pvSave(d) { try { localStorage.setItem('zodiac_cloud_preview', JSON.stringify(d)); } catch (e) { } }
  function pvRole(u) { return u === 'teacher' ? 'super' : (localStorage.getItem('zodiac_role_' + u) || 'player'); }
  function fail(m) { return { success: false, message: m }; }
  /** 本機預覽的稱號規則（teacher.js 的預覽後台也呼叫這裡）：d＝預覽資料、save＝存檔函式 */
  function local(b, d, save) {
    var mine = !d; d = d || pvLoad(); save = save || pvSave;
    var T = d.tt = d.tt || {}; T.custom = T.custom || {}; T.own = T.own || {}; T.eq = T.eq || {}; T.log = T.log || [];
    var defs = mergeDefs(T.custom), now = Date.now(), u = String(b.username || ''), dirty = false;
    var log = function (name, id, act, src, why, by) { T.log.unshift({ at: new Date().toISOString(), name: name, id: id, t: (defs[id] || T.custom[id] || {}).name || id, act: act, src: src, why: why || '', by: by || '系統' }); T.log = T.log.slice(0, 500); dirty = true; };
    var give = function (name, id, src, exp, at, by, why) { // 同一稱號只發一次；已有就延長期限
      var o = T.own[name] = T.own[name] || {}, x = o[id], d0 = defs[id]; if (!d0) return false;
      var e = exp !== undefined ? exp : expAt(d0.exp, at || now);
      if (x && x.st !== 'gone') { if (e && x.exp && e > x.exp) { x.exp = e; dirty = true; } else if (!e && x.exp) { x.exp = ''; dirty = true; } return false; }
      o[id] = { id: id, at: new Date(at || now).toISOString(), exp: e, src: src, st: at && at > now ? 'sched' : 'ok', seen: false };
      log(name, id, at && at > now ? '預約發放' : '取得', src, why, by); return true;
    };
    var sweep = function (name) { // 預約時間到就生效、到期就收回（同時取消佩戴）
      var o = T.own[name] || {};
      Object.keys(o).forEach(function (id) {
        var x = o[id];
        if (x.st === 'sched' && new Date(x.at).getTime() <= now) { x.st = 'ok'; dirty = true; }
        if (x.st === 'ok' && x.exp && new Date(x.exp).getTime() <= now) { x.st = 'gone'; x.why = '到期'; dirty = true; log(name, id, '到期收回', '系統'); if ((T.eq[name] || {}).id === id) T.eq[name].id = ''; }
      });
    };
    var auto = function (name) { // 只有這台電腦上有存檔的玩家才判斷（預覽）
      var D = myData(name); D.role = pvRole(name); if (!localStorage.getItem('zodiac_character_' + name) && D.role === 'player') return;
      Object.keys(defs).forEach(function (id) { var x = defs[id]; if (x.on !== false && autoCond(x.cond) && measure(x.cond, D) >= need(x.cond)) give(name, id, '自動解鎖'); });
    };
    var ownList = function (name) { var o = T.own[name] || {}; return Object.keys(o).filter(function (id) { return o[id].st === 'ok'; }).map(function (id) { return o[id]; }); };
    var isAdmin = /^adminTitle/.test(b.action), role = pvRole(u);
    if (isAdmin) {
      var need0 = b.action === 'adminTitleSave' ? 'content' : 'players', P = { super: 1, teacher: need0 === 'players' };
      if (!P[role]) return fail('你的身分不能使用這個功能');
    }
    var r;
    switch (b.action) {
      case 'titleInfo':
        sweep(u); auto(u);
        var unseen = ownList(u).filter(function (x) { return !x.seen; }).map(function (x) { return x.id; });
        r = { success: true, custom: T.custom, own: ownList(u), eq: (T.eq[u] || {}).id || '', show: (T.eq[u] || {}).show !== false, unseen: unseen }; break;
      case 'readMileTitle': // 本機預覽：閱讀探索累積星數獎勵的稱號（雲端模式由 readMile 發放）
        var rs = window.ZRead && ZRead.totalStars ? ZRead.totalStars() : 0, mk = (window.ZRead && ZRead.MILE || []).filter(function (m) { return m[0] === +b.k && m[3] === b.id; })[0];
        if (!mk || rs < mk[0]) return fail('閱讀星數還不夠');
        r = { success: true, got: give(u, b.id, '閱讀星數 ' + mk[0]) }; break;
      case 'readEvTitle': // 本機預覽：主題閱讀活動的限定稱號（classroom.js 檢查過活動進度才會呼叫；雲端模式由 readEvClaim 發放）
        if (!defs[b.id] || defs[b.id].cat !== 'event') return fail('這個稱號不能當活動獎勵');
        r = { success: true, got: give(u, b.id, '閱讀活動', undefined, 0, b.by, b.why) }; break;
      case 'titleSeen':
        [].concat(b.ids || []).forEach(function (id) { var x = (T.own[u] || {})[id]; if (x && !x.seen) { x.seen = true; dirty = true; } });
        r = { success: true }; break;
      case 'titleEquip':
        var id = String(b.id || ''), x0 = (T.own[u] || {})[id];
        if (id && !(x0 && x0.st === 'ok')) return fail('你還沒有這個稱號');
        T.eq[u] = { id: id, show: b.show !== false }; dirty = true;
        r = { success: true, eq: id, show: b.show !== false }; break;
      case 'adminTitles':
        var cnt = {}; Object.keys(T.own).forEach(function (n) { Object.keys(T.own[n]).forEach(function (k) { if (T.own[n][k].st === 'ok') cnt[k] = (cnt[k] || 0) + 1; }); });
        var us = jget('zodiac_users_preview') || {};
        r = { success: true, custom: T.custom, counts: cnt, log: T.log.slice(0, 200), players: Object.keys(us).map(function (n) { return { name: n, cls: (us[n] && us[n].cls) || '' }; }) }; break;
      case 'adminTitleSave':
        var c = cleanDef(b.def); if (!c) return fail('稱號需要名稱');
        var cid = String(b.id || '') || 'c_' + now.toString(36);
        T.custom[cid] = c; dirty = true; log('—', cid, b.id ? '修改稱號' : '新增稱號', 'GM', b.reason, u);
        r = { success: true, id: cid, custom: T.custom }; break;
      case 'adminTitleGrant':
        if (!defs[b.id]) return fail('找不到這個稱號');
        var uu = jget('zodiac_users_preview') || {}, to = b.to === '*' ? Object.keys(uu) : b.cls ? Object.keys(uu).filter(function (n) { return uu[n] && [].concat(b.cls).indexOf(uu[n].cls) >= 0; }) : [].concat(b.to || []).filter(function (n) { return uu[n]; });
        if (!to.length) return fail('請選擇要發放的玩家');
        var at = b.at ? new Date(b.at).getTime() : 0, e2 = b.exp === undefined || b.exp === null ? undefined : expAt(b.exp, at || now), got = 0;
        to.forEach(function (n) { if (give(n, b.id, 'GM發放', e2, at, u, b.reason)) got++; });
        r = { success: true, n: got, skip: to.length - got }; break;
      case 'adminTitleRevoke':
        var x1 = (T.own[b.name] || {})[b.id]; if (!x1 || x1.st === 'gone') return fail('這位玩家沒有這個稱號');
        x1.st = 'gone'; x1.why = '回收'; if ((T.eq[b.name] || {}).id === b.id) T.eq[b.name].id = '';
        log(b.name, b.id, '回收', 'GM', b.reason, u); r = { success: true }; break;
      case 'adminTitleHolders':
        var hl = []; Object.keys(T.own).forEach(function (n) { var x2 = T.own[n][b.id]; if (x2) hl.push({ name: n, at: x2.at, exp: x2.exp, src: x2.src, st: x2.st }); });
        r = { success: true, list: hl }; break;
      default: return fail('不支援的動作');
    }
    if (dirty) save(d);
    return r;
  }
  function cleanDef(c) {
    c = c || {}; var name = String(c.name || '').replace(/[<>]/g, '').trim().slice(0, 12); if (!name) return null;
    var o = { name: name, cat: CAT_ZH[c.cat] ? c.cat : 'special', rar: RAR[c.rar] ? c.rar : 'N', icon: String(c.icon || '🏅').slice(0, 4), desc: String(c.desc || '').replace(/[<>]/g, '').slice(0, 80),
      on: c.on !== false, hidden: !!c.hidden, fx: !!c.fx };
    o.exp = c.exp === 'week' || c.exp === 'month' ? c.exp : +c.exp > 0 ? Math.min(3650, Math.round(+c.exp)) : 'forever';
    if (Array.isArray(c.cond) && /^(create|ok|a20|p20|streak|days|clear|forest|c5|combo|isle|isles|tower|cards|ssr|evo|power|rdn|rd3|rdd|prn|prd|ral|rps|rrv|rev|xwl|xws|xwc|xwq|wbj|wbk|wbl|wbd|wbt|wbc|gdj|gdq|gdc|gdl|gdf|gdb|gdr|gdp|gdk|gde|gdt|gm|rank|role)$/.test(c.cond[0])) o.cond = [c.cond[0], c.cond[0] === 'rank' || c.cond[0] === 'role' ? String(c.cond[1]) : Math.max(0, Math.round(+c.cond[1] || 0))];
    if (c.img && /^(https:\/\/|assets\/)[^\s"'<>()]{1,300}$/.test(c.img)) o.img = c.img;
    if (Array.isArray(c.ab)) o.ab = abClean(c.ab);
    if (c.abOn === false) o.abOn = false;
    return o;
  }

  /* ---------- 同步：登入後、每 1 分鐘的同步檢查、打開面板時 ---------- */
  function sync(force) {
    if (!user()) return Promise.resolve();
    loadCache();
    if (st.busy && !force) return st.busy;
    st.busy = api('titleInfo', {}).then(function (j) { apply(j); st.busy = null; showNext(); return j; }, function (e) { st.busy = null; throw e; });
    return st.busy.catch(function () { });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function byName(name) { loadCache(); var ks = Object.keys(st.defs); for (var i = 0; i < ks.length; i++) if (st.defs[ks[i]].name === name) return st.defs[ks[i]]; return null; }
  /** 其他畫面用：依稱號名稱套上稀有度外觀 */
  function tagHtml(name, cls) {
    if (!name) return '';
    var d = byName(name);
    return '<span class="zt-tag zr-' + (d ? d.rar : 'X') + (d && d.fx ? ' fx' : '') + (cls ? ' ' + cls : '') + '" title="' + esc(d ? RAR[d.rar][0] + '稱號・' + d.desc : '稱號') + '">✦ ' + esc(name) + ' ✦</span>';
  }
  function badge(d, big, home) {
    var B = !d.img && BAN.hasOwnProperty(d.id) && BAN[d.id];
    if (B && home) { // 首頁頭頂徽章：圖片撐滿寬度，字較大（金白字、深紫描邊）
      var r1 = B[2] / 100, nm1 = String(d.name || ''), fs1 = Math.min(B[1] * r1 * 0.55, 62 / Math.max(3, nm1.length));
      return '<span class="zt-bd art home zr-' + d.rar + '"><span class="zt-art" style="aspect-ratio:100/' + B[2] + '">' +
        '<img src="' + artOf(d.id) + '" alt=""><em class="hm" style="top:' + B[0] + '%;font-size:' + fs1.toFixed(2) + 'cqw">' + esc(nm1) + '</em></span></span>';
    }
    if (B) {
      // 專屬徽章：圖片依比例放進固定的框，稱號名稱寫在名牌上（GM 改名也會跟著變）
      var r = B[2] / 100, nm = String(d.name || ''), w = Math.min(100, 75 / r);
      var fs = Math.min(B[1] * r * 0.5, 60 / Math.max(3, nm.length));
      return '<span class="zt-bd art zr-' + d.rar + (d.fx ? ' fx' : '') + (big ? ' big' : '') + '"><span class="zt-art" style="width:' + w.toFixed(1) + '%;aspect-ratio:100/' + B[2] + '">' +
        '<img src="' + artOf(d.id) + '" alt="" loading="lazy"><em class="' + (B[3] ? 'lt' : 'dk') + '" style="top:' + B[0] + '%;font-size:' + fs.toFixed(2) + 'cqw">' + esc(nm) + '</em></span></span>';
    }
    var img = d.img || IMG + RAR[d.rar][2] + '.webp';
    return '<span class="zt-bd zr-' + d.rar + (d.fx ? ' fx' : '') + (big ? ' big' : '') + '"><img src="' + esc(img) + '" alt=""><i>' + esc(d.icon || '🏅') + '</i></span>';
  }
  /* ---------- 首頁：主角立繪頭頂的浮空稱號徽章（index.html 的 #homeTtb） ---------- */
  function homeBadge() { // 沒有佩戴（或已到期）回傳 ''
    loadCache(); var id = st.eq, x = id && st.own[id], d = x && st.defs[id];
    if (!d || d.on === false || (x.exp && new Date(x.exp).getTime() <= Date.now())) return '';
    var art = !d.img && BAN.hasOwnProperty(d.id), L = abLines(abOf(d)), off = d.abOn === false;
    var tip = '<span class="zt-htip" role="tooltip"><b class="zt-rb zr-' + d.rar + '">' + (d.rar === 'LTD' ? '限定' : d.rar) + '</b><strong>' + esc(d.name) + '</strong>' +
      '<small>' + RAR[d.rar][0] + '・' + (CAT_ZH[d.cat] || '') + '稱號</small>' +
      '<span class="zt-hs"><i>專屬能力' + (off ? '（暫停中）' : '') + '</i>' + (L.length ? L.map(function (l) { return '<em>' + esc(l.t) + '</em>'; }).join('') : '<em>' + esc(AB_NOTE[d.id] || '外觀與榮譽展示') + '</em>') + '</span>' +
      '<span class="zt-hs"><i>取得條件</i><em>' + esc(d.desc) + '</em></span><span class="zt-hk">' + esc(expTxt(d, x)) + '・點一下打開稱號殿堂</span></span>';
    return '<button type="button" class="zt-home zr-' + d.rar + '" aria-label="佩戴中的稱號：' + esc(d.name) + '（打開星語稱號殿堂）">' +
      (art ? badge(d, true, true) : '<span class="zt-hold">' + badge(d, true) + tagHtml(d.name, 'lg') + '</span>') + tip + '</button>';
  }
  function fmtDate(s) { var d = new Date(s); return s && !isNaN(d) ? d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() : ''; }
  function expTxt(d, x) {
    if (x && x.exp) return '到期：' + fmtDate(x.exp);
    return '期限：' + (EXP_ZH[d.exp] || (+d.exp > 0 ? d.exp + ' 天' : '永久'));
  }

  /* ---------- 稱號殿堂面板 ---------- */
  var V = { cat: 'all', sel: '' };
  function visible() { // 停用的不顯示；隱藏稱號要取得後才顯示
    return Object.keys(st.defs).map(function (k) { return st.defs[k]; }).filter(function (d) { return d.on !== false && (!d.hidden || st.own[d.id]); })
      .sort(function (a, b) { return (st.own[b.id] ? 1 : 0) - (st.own[a.id] ? 1 : 0) || a.ord - b.ord; });
  }
  function progressOf(d) {
    if (!autoCond(d.cond)) return null;
    var D = myData(); D.role = A().isTeacher && A().isTeacher() ? 'teacher' : 'player';
    if (d.cond[0] === 'role') return null;
    return [Math.min(measure(d.cond, D), need(d.cond)), need(d.cond)];
  }
  function inPark(d) { return /^pk_/.test(d.id) && window.ZPark && ZPark.shop; } // 遊樂園兌換商店的稱號
  function goTo(d) { // 「前往挑戰」
    var c = d.cond[0], CG = window.CG; close();
    if (inPark(d)) return ZPark.shop();
    if (d.cat === 'guild' && window.ZGuild) return ZGuild.open();
    if (/^rd/.test(c) && window.ZRead) return ZRead.open({ from: 'home' });
    if (/^xw/.test(c) && window.ZWorldPortal) return ZWorldPortal.open();
    if (!CG || !CG.open) return;
    if (/^(ok|a20|p20|streak|days|create)$/.test(c)) { CG.open(); setTimeout(function () { if (CG.go) CG.go('wq'); }, 60); return; }
    CG.open();
    setTimeout(function () {
      if (!CG.go) return;
      if (c === 'tower') CG.go('tower'); else if (c === 'isle' || c === 'isles') CG.go('isles'); else if (c === 'cards' || c === 'ssr') CG.go('summon');
      else if (c === 'evo' || c === 'power') CG.go('team'); else if (c === 'forest' || c === 'clear') CG.go('adv'); else CG.go('menu');
    }, 60);
  }
  function close() { var o = document.getElementById('ztOv'); if (o) o.remove(); }
  function open(sel) {
    if (!user()) return;
    loadCache(); V.sel = sel || V.sel || st.eq || '';
    close();
    var ov = document.createElement('div'); ov.id = 'ztOv'; ov.className = 'zt-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '星語稱號殿堂');
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) {
      var t = e.target;
      if (t === ov || t.closest('.zt-x')) return close();
      var c = t.closest('[data-cat]'); if (c) { V.cat = c.dataset.cat; return paint(); }
      var it = t.closest('[data-tid]'); if (it) { V.sel = it.dataset.tid; return paint(); }
      if (t.closest('.zt-wear')) return equip(V.sel, st.show, 'wear');
      if (t.closest('.zt-off')) return equip('', st.show, 'off');
      if (t.closest('.zt-go')) { var d = st.defs[V.sel]; if (d) goTo(d); return; }
      if (t.closest('.zt-show')) { e.preventDefault(); return equip(st.eq, !st.show, 'show'); }
    });
    document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', k); } });
    paint();
    sync(true).then(function () { if (document.getElementById('ztOv')) paint(); });
  }
  function abPanel(d) { // 專屬能力＋佩戴後能力試算
    var list = abOf(d), off = d.abOn === false, note = AB_NOTE[d.id];
    var h = '<div class="zt-ab"><h5>專屬能力' + (off ? '<small>（GM 暫停中）</small>' : '') + '</h5>';
    if (!list.length) h += '<p class="zt-abn">' + esc(note || '沒有能力加成（外觀與榮譽展示）') + '</p>';
    else h += '<ul>' + abLines(list).map(function (l) { return '<li' + (off ? ' class="off"' : '') + '>' + esc(l.t) + (l.later ? '<small>' + esc(l.later) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
    if (note && list.length) h += '<p class="zt-abn">' + esc(note) + '</p>';
    var base = window.CG && CG.titleBase && CG.titleBase();
    if (list.length && base && !off) {
      var g = function (k) { var s = 0; list.forEach(function (a) { if (a.k === k && !a.s) s += a.v; }); return s / 100; };
      var rows = [['攻擊 ATK', base.atk, Math.round(base.atk * (1 + g('atk')))], ['生命 HP', base.hp, Math.round(base.hp * (1 + g('hp')))], ['回復 REC', base.rec, Math.round(base.rec * (1 + g('rec')))],
        ['通關金幣', 1000, Math.round(1000 * (1 + g('clearCoin')))], ['轉珠時間', base.time, Math.round((base.time + g('time') * 100) * 10) / 10]];
      h += '<div class="zt-sim"><h5>佩戴後能力試算<small>目前出戰隊伍・所有轉珠關卡</small></h5><table>' + rows.map(function (r) {
        var t = r[0] === '轉珠時間' ? function (v) { return v + ' 秒'; } : fmt;
        return '<tr><th>' + r[0] + '</th><td>' + t(r[1]) + '</td><td class="' + (r[2] > r[1] ? 'up' : '') + '">' + t(r[2]) + '</td></tr>';
      }).join('') + '</table></div>';
    }
    h += '<p class="zt-abr">只有佩戴中才生效・戰鬥中不能更換・不影響抽卡機率</p>';
    return h + '</div>';
  }
  function charHtml() {
    var c = A().character && A().character();
    return c ? '<img src="' + esc(c.img) + '" alt="">' : '<span class="zt-em">🧙</span>';
  }
  function paint() {
    var ov = document.getElementById('ztOv'); if (!ov) return;
    var all = visible(), list = all.filter(function (d) { return V.cat === 'all' || d.cat === V.cat; }), got = all.filter(function (d) { return st.own[d.id]; }).length;
    if (!V.sel || !st.defs[V.sel] || list.indexOf(st.defs[V.sel]) < 0) V.sel = (list[0] || {}).id || '';
    var d = st.defs[V.sel], x = d && st.own[d.id], eq = st.eq && st.own[st.eq] && st.defs[st.eq], ch = A().character && A().character();
    var pr = d && !x ? progressOf(d) : null;
    var right = d ? '<div class="zt-big">' + badge(d, true) + '</div><h3 class="zt-nm zr-' + d.rar + '">' + esc(d.name) + '</h3>' +
      '<p class="zt-rr"><b class="zt-rb zr-' + d.rar + '">' + (d.rar === 'LTD' ? '限定' : d.rar) + '</b>' + RAR[d.rar][0] + '・' + RAR[d.rar][1] + '・' + (CAT_ZH[d.cat] || '') + '</p>' +
      '<div class="zt-cond"><h5>取得條件</h5><p>' + esc(d.desc) + '</p>' +
      (pr ? '<div class="zt-bar"><i style="width:' + Math.round(pr[0] / pr[1] * 100) + '%"></i><em>' + fmt(pr[0]) + ' / ' + fmt(pr[1]) + '</em></div>' : '') +
      (x ? '<p class="zt-got">✔ 已收藏・' + fmtDate(x.at) + ' 取得</p>' : d.cond[0] === 'rank' ? '<p class="zt-hint">依排行榜正式結算結果發放</p>' : /^pk_/.test(d.id) ? '<p class="zt-hint">玩星辰遊樂園累積星光遊樂幣，就能兌換</p>' : d.cond[0] === 'gm' ? '<p class="zt-hint">由 GM 發放或活動完成後取得</p>' : d.cond[0] === 'role' ? '<p class="zt-hint">需由伺服器驗證身分</p>' : /^xw/.test(d.cond[0]) ? '<p class="zt-hint">跨世界成就：綁定數學世界後，由雲端確認後自動取得</p>' : '') +
      '<p class="zt-exp">' + expTxt(d, x) + '</p></div>' + abPanel(d) +
      '<div class="zt-act">' + (x ? (st.eq === d.id ? '<button type="button" class="zt-btn ghost zt-off">取消佩戴</button>' : '<button type="button" class="zt-btn zt-wear">佩戴稱號</button>')
        : autoCond(d.cond) && d.cond[0] !== 'role' ? '<button type="button" class="zt-btn alt zt-go">前往挑戰</button>' : inPark(d) ? '<button type="button" class="zt-btn alt zt-go">前往兌換商店</button>' : '<button type="button" class="zt-btn" disabled>尚未取得</button>') + '</div>'
      : '<p class="zt-hint">這個分類還沒有稱號</p>';
    ov.innerHTML = '<div class="zt-pn">' +
      '<header class="zt-hd"><div class="zt-plq"><b>星語稱號殿堂</b></div><div class="zt-count"><img src="' + IMG + 'medal.webp" alt=""><span>已收藏<b>' + got + '</b> / ' + all.length + '</span></div><button type="button" class="zt-x" aria-label="關閉">✕</button></header>' +
      '<nav class="zt-cats">' + CATS.map(function (c) { var n = c[0] === 'all' ? all.length : all.filter(function (t) { return t.cat === c[0]; }).length; return '<button type="button" data-cat="' + c[0] + '" class="' + (V.cat === c[0] ? 'on' : '') + '"><img src="' + (c[0] === 'guild' ? 'assets/guild/guild-icon-entry.webp' : IMG + 'cat-' + c[0] + '.webp') + '" alt=""><span>' + c[1] + '<small>' + n + '</small></span></button>'; }).join('') + '</nav>' +
      '<div class="zt-body">' +
        '<aside class="zt-me"><div class="zt-char">' + charHtml() + '</div><p class="zt-who">' + esc(ch ? ch.name : user()) + '</p>' +
          '<div class="zt-eq"><small>佩戴中的稱號</small>' + (eq ? tagHtml(eq.name, 'lg') : '<span class="zt-none">尚未佩戴</span>') + '</div>' +
          (eq ? '<button type="button" class="zt-btn ghost zt-off">取消佩戴</button>' : '') +
          '<label class="zt-show"><input type="checkbox"' + (st.show ? ' checked' : '') + ' tabindex="-1"><span>在排行榜、好友、在線名單顯示稱號</span></label>' +
          '<p class="zt-note">佩戴中的稱號能力才會生效（同時只能佩戴 1 個，免費更換、戰鬥中不能更換）。稱號不影響抽卡機率、保底及考試判定。</p></aside>' +
        '<section class="zt-grid">' + (list.length ? list.map(function (t) {
          var o = st.own[t.id];
          return '<button type="button" data-tid="' + t.id + '" class="zt-it zr-' + t.rar + (o ? ' got' : ' lock') + (t.id === V.sel ? ' on' : '') + (st.eq === t.id ? ' worn' : '') + (st.unseen.indexOf(t.id) >= 0 ? ' new' : '') + '">' + badge(t) +
            '<b>' + esc(t.name) + '</b><small>' + (o ? (st.eq === t.id ? '佩戴中' : '已收藏') : t.cond[0] === 'gm' ? '未取得' : '未解鎖') + '</small></button>';
        }).join('') : '<p class="zt-hint">還沒有稱號</p>') + '</section>' +
        '<aside class="zt-info">' + right + '</aside>' +
      '</div></div>';
    var cb = ov.querySelector('.zt-show input'); if (cb) cb.checked = st.show;
  }
  function equip(id, show, kind) {
    if (locked && kind !== 'show') { if (A().toast) A().toast('戰鬥中不能更換稱號，請在戰鬥結束後再更換'); return; }
    api('titleEquip', { id: id, show: show !== false }).then(function (j) {
      apply({ eq: j.eq, show: j.show }); try { window.dispatchEvent(new Event('zt-equip')); } catch (e) { }
      if (A().toast) A().toast(kind === 'show' ? (st.show ? '稱號會顯示給其他玩家' : '稱號已隱藏，其他玩家看不到') : id ? '✦ 已佩戴稱號「' + st.defs[id].name + '」' : '已取消佩戴稱號');
      paint();
    }).catch(function (e) { if (A().toast) A().toast('⚠️ ' + e.message); });
  }

  /* ---------- 獲得新稱號通知（多個依序顯示；離線取得的下次登入顯示） ---------- */
  var showing = false;
  function showNext() {
    if (showing || !st.unseen.length || document.getElementById('ztNew')) return;
    var id = st.unseen[0], d = st.defs[id];
    if (!d || !st.own[id]) { st.unseen.shift(); return showNext(); }
    showing = true;
    var box = document.createElement('div'); box.id = 'ztNew'; box.className = 'zt-new'; box.setAttribute('role', 'alertdialog');
    box.innerHTML = '<div class="zt-nc zr-' + d.rar + '"><p class="zt-spk">✦ ✧ ✦</p><h4>獲得新稱號</h4>' + badge(d, true) +
      '<b class="zt-rb zr-' + d.rar + '">' + (d.rar === 'LTD' ? '限定' : d.rar) + '</b><h3 class="zt-nm zr-' + d.rar + '">' + esc(d.name) + '</h3><p>' + esc(d.desc) + '</p>' +
      (st.unseen.length > 1 ? '<small>還有 ' + (st.unseen.length - 1) + ' 個新稱號</small>' : '') +
      '<div class="zt-act"><button type="button" class="zt-btn ghost" data-k="later">稱號已加入收藏・稍後佩戴</button><button type="button" class="zt-btn" data-k="wear">立即佩戴</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) {
      var k = e.target.closest('[data-k]'); if (!k) return;
      box.remove(); showing = false; st.unseen.shift();
      api('titleSeen', { ids: [id] }).catch(function () { });
      if (k.dataset.k === 'wear') equip(id, true, 'wear');
      setTimeout(showNext, 250);
    });
  }

  window.ZT = { open: open, close: close, sync: sync, api: api, tag: tagHtml, local: local, defs: function () { loadCache(); return st.defs; }, owns: function (id) { loadCache(); var x = st.own[id]; return !!(x && (!x.st || x.st === 'ok')); }, baseDefs: baseDefs, mergeDefs: mergeDefs,
    cleanDef: cleanDef, RAR: RAR, CATS: CATS, CAT_ZH: CAT_ZH, badge: badge, equip: function (id) { equip(id, true, id ? 'wear' : 'off'); }, eq: function () { loadCache(); return st.eq; }, measure: measure,
    AB: AB, AB_ORDER: AB_ORDER, AB_SCOPE: AB_SCOPE, AB_LATER: AB_LATER, abOf: abOf, abText: abText, abLines: abLines, abClean: abClean,
    homeBadge: homeBadge, bonus: bonus, boost: boost, battle: battle, lock: setLock, worn: function () { var d = wornDef(); return d ? d.id : ''; } };
  // 登入後同步一次；之後跟著每 1 分鐘的同步檢查（index.html syncCheck 回傳 tt 時）
  var lastU = '';
  function boot() { // 登入、換帳號時重新讀取（不用改 index.html 的登入流程）
    var u = user(); if (u === lastU) return; lastU = u; st.loaded = false;
    if (u) { loadCache(); homeSync(); sync(); }
  }
  setInterval(boot, 3000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1500); }); else setTimeout(boot, 1500);
})();
