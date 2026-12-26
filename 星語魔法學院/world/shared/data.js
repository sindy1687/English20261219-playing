/* 星語大陸：怪物、道具、技能、等級。伺服器用它判定，網頁只用來顯示。 */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else (root.AW = root.AW || {}).data = make(); })(this, function () {
  'use strict';
  var MAX_LV = 30, BAG = 32, STACK = 99, BAR = 6;
  // gold 是打倒後得到的晨星幣（最少、最多）；晨星幣只在星語大陸使用，和學院的金幣無關
  // ai：walk 走路、fly 飛行；sight 0＝不主動攻擊；wind 出手前的準備時間；cd 攻擊間隔；時間單位毫秒，距離單位像素
  var MOBS = {
    slime: { name: '晨露史萊姆', lv: 1, hp: 45, atk: 11, def: 0, exp: 9, ai: 'walk', speed: 55, sight: 0, range: 52, wind: 380, cd: 2200, respawn: 7000, w: 62, h: 50, drops: [['dew', .6], ['pot-hp', .22], ['pot-mp', .1], ['book-1', .03]], gold: [2, 4] },
    bee: { name: '星蜜蜂', lv: 3, hp: 85, atk: 19, def: 2, exp: 20, ai: 'fly', speed: 105, sight: 230, range: 64, wind: 300, cd: 1700, respawn: 10000, w: 60, h: 58, drops: [['honey', .55], ['pot-mp', .25], ['pot-hp', .15], ['shield-1', .05]], gold: [4, 8] },
    treant: { name: '沉睡樹靈', lv: 6, hp: 320, atk: 34, def: 6, exp: 70, ai: 'walk', speed: 38, sight: 170, range: 105, wind: 650, cd: 3200, respawn: 20000, w: 92, h: 112, area: true, drops: [['seed', .8], ['pot-hp', .5], ['crown-1', .08], ['book-2', .06]], gold: [14, 24] },
    flybook: { name: '飛頁魔法書', lv: 8, hp: 380, atk: 44, def: 8, exp: 95, ai: 'fly', speed: 118, sight: 240, range: 70, wind: 320, cd: 1700, respawn: 11000, w: 78, h: 72, drops: [['page', .6], ['pot-mp2', .15], ['pot-hp2', .12]], gold: [14, 22] },
    mimic: { name: '貪吃寶箱', lv: 10, hp: 620, atk: 58, def: 12, exp: 150, ai: 'walk', speed: 70, sight: 120, range: 74, wind: 380, cd: 2000, respawn: 15000, w: 84, h: 78, drops: [['key', .55], ['pot-hp2', .25], ['shield-2', .03]], gold: [30, 50] },
    gargoyle: { name: '星眼石像', lv: 12, hp: 780, atk: 70, def: 14, exp: 190, ai: 'walk', speed: 62, sight: 210, range: 84, wind: 420, cd: 2100, respawn: 17000, w: 88, h: 92, drops: [['gem', .55], ['pot-hp2', .25], ['book-3', .03], ['crown-2', .03]], gold: [28, 40] },
    knight: { name: '月光守護騎士', lv: 15, hp: 1900, atk: 92, def: 20, exp: 520, ai: 'walk', speed: 52, sight: 210, range: 125, wind: 700, cd: 3000, respawn: 45000, w: 96, h: 122, area: true, drops: [['medal', 1], ['pot-hp2', .6], ['pot-mp2', .6], ['core-1', .08]], gold: [90, 140] }
  };
  var ITEMS = {
    dew: { name: '晨露結晶', type: 'etc', sell: 3, desc: '晨露史萊姆留下的結晶。' }, honey: { name: '星蜜', type: 'etc', sell: 6, desc: '帶著星光的花蜜。' }, seed: { name: '樹靈種子', type: 'etc', sell: 15, desc: '樹靈睡著時掉落的種子。' },
    page: { name: '魔法書頁', type: 'etc', sell: 14, desc: '從飛頁魔法書掉下來的書頁。' }, key: { name: '古老鑰匙', type: 'etc', sell: 22, desc: '貪吃寶箱吞下去的鑰匙。' }, gem: { name: '月光紫晶', type: 'etc', sell: 26, desc: '石像眼睛裡的光凝成的水晶。' }, medal: { name: '守護騎士徽章', type: 'etc', sell: 70, desc: '打敗月光守護騎士的證明。' },
    'pot-hp': { name: '生命水晶', type: 'use', price: 20, hp: 60, desc: '恢復 60 HP。' }, 'pot-mp': { name: '魔力水晶', type: 'use', price: 20, mp: 35, desc: '恢復 35 MP。' },
    'pot-hp2': { name: '大生命水晶', type: 'use', price: 70, hp: 200, desc: '恢復 200 HP。' }, 'pot-mp2': { name: '大魔力水晶', type: 'use', price: 70, mp: 110, desc: '恢復 110 MP。' },
    'book-1': { name: '見習魔法書', type: 'weapon', lv: 1, price: 60, atk: 5, desc: '攻擊 +5。' }, 'book-2': { name: '森林魔法書', type: 'weapon', lv: 6, price: 600, atk: 14, desc: '攻擊 +14，6 級可以使用。' },
    'book-3': { name: '月光魔法書', type: 'weapon', lv: 10, price: 1800, atk: 24, desc: '攻擊 +24，10 級可以使用。' }, 'core-1': { name: '星芒魔法核', type: 'weapon', lv: 14, price: 4800, atk: 36, mp: 30, desc: '攻擊 +36、MP +30，14 級可以使用。' },
    'shield-1': { name: '星紋護盾', type: 'armor', lv: 3, price: 300, def: 4, hp: 25, desc: '防禦 +4、HP +25，3 級可以使用。' }, 'shield-2': { name: '月光護盾', type: 'armor', lv: 10, price: 1600, def: 11, hp: 80, desc: '防禦 +11、HP +80，10 級可以使用。' },
    'crown-1': { name: '星光小冠', type: 'head', lv: 5, price: 450, atk: 3, def: 2, mp: 20, desc: '攻擊 +3、防禦 +2、MP +20，5 級可以使用。' }, 'crown-2': { name: '月桂星冠', type: 'head', lv: 11, price: 1700, atk: 8, def: 5, mp: 45, desc: '攻擊 +8、防禦 +5、MP +45，11 級可以使用。' }
  };
  var SKILLS = {
    hit: { name: '普通攻擊', lv: 1, mp: 0, cd: 480, range: 95, high: 70, max: 1, mul: 1 },
    moon: { name: '月光斬', lv: 1, mp: 8, cd: 2500, range: 150, high: 85, max: 3, mul: 1.6, desc: '攻擊前方最多 3 隻怪物。' },
    leaf: { name: '星葉治癒', lv: 2, mp: 14, cd: 9000, heal: .3, desc: '恢復自己 30% HP。' },
    meteor: { name: '流星術', lv: 4, mp: 18, cd: 6000, range: 400, high: 150, max: 1, mul: 3, desc: '攻擊前方遠處的 1 隻怪物。' }
  };
  var SLOTS = { weapon: '武器', armor: '防具', head: '頭飾' }, FIRST = { bag: [['pot-hp', 5], ['pot-mp', 5], ['book-1', 1]], bar: ['s:moon', 's:leaf', 's:meteor', 'i:pot-hp', 'i:pot-mp', ''] };
  // 人物
  var NPCS = { lumi: { name: '露米', hello: '歡迎！需要補給嗎？打怪撿到的東西也可以賣給我。' }, owl: { name: '貓頭鷹教授', hello: '冒險和學習一樣，一步一步來就好。' } };
  /* 主線任務：依順序進行。kill [怪物, 數量]／item [道具, 數量]（交出去）／map 到達那張地圖；npc 是接任務和回報的人，at 是回報時所在的地圖 */
  var QUESTS = [
    { name: '森林的第一課', npc: 'owl', lv: 1, kill: ['slime', 5], text: '晨露史萊姆太多了，請打倒 5 隻，順便熟悉你的魔法。', rw: { exp: 30, gold: 40, items: [['pot-hp', 3]] } },
    { name: '收集晨露', npc: 'lumi', lv: 1, item: ['dew', 5], text: '我想用晨露做藥水，可以帶 5 顆晨露結晶給我嗎？', rw: { exp: 45, gold: 60, items: [['pot-mp', 3]] } },
    { name: '星蜜蜂的騷動', npc: 'owl', lv: 2, kill: ['bee', 6], text: '星蜜蜂最近很不安。請到樹上的平台，讓 6 隻冷靜下來。', rw: { exp: 120, gold: 100, items: [] } },
    { name: '甜甜的星蜜', npc: 'lumi', lv: 3, item: ['honey', 5], text: '星蜜蛋糕還缺 5 份星蜜，拜託你了！', rw: { exp: 140, gold: 120, items: [['pot-hp', 5]] } },
    { name: '喚醒樹靈', npc: 'owl', lv: 4, kill: ['treant', 3], text: '森林深處的樹靈睡著時會亂揮手。請喚醒 3 位樹靈，牠們會一起攻擊附近的人，找同伴比較安全。', rw: { exp: 300, gold: 200, items: [['book-2', 1]] } },
    { name: '前往月光圖書城', npc: 'owl', lv: 5, map: 'moon-library', text: '走到森林最右邊，那座傳送門通往月光圖書城。我在那裡等你。', rw: { exp: 150, gold: 150, items: [['pot-hp', 5]] } },
    { name: '飛走的書', npc: 'owl', lv: 6, kill: ['flybook', 8], text: '圖書城的書長出翅膀飛走了。請把 8 本飛頁魔法書帶回來。', rw: { exp: 700, gold: 300, items: [] } },
    { name: '修補書頁', npc: 'lumi', lv: 7, item: ['page', 6], text: '我會修補書本，不過需要 6 張魔法書頁。', rw: { exp: 800, gold: 350, items: [['shield-2', 1]] } },
    { name: '寶箱的真面目', npc: 'owl', lv: 9, kill: ['mimic', 6], text: '有些寶箱會咬人。請打開 6 個貪吃寶箱，看看裡面藏了什麼。', rw: { exp: 1200, gold: 500, items: [['pot-hp2', 5]] } },
    { name: '石像的眼睛', npc: 'lumi', lv: 10, item: ['gem', 6], text: '石像眼睛裡的光很適合做飾品，請帶 6 顆月光紫晶給我。', rw: { exp: 1500, gold: 600, items: [['crown-2', 1]] } },
    { name: '月光守護騎士', npc: 'owl', lv: 12, kill: ['knight', 1], text: '最後的考驗：打敗月光守護騎士。建議和隊伍一起挑戰。', rw: { exp: 3000, gold: 1000, items: [['core-1', 1]] } }
  ];
  /* 每日任務：每天 3 項。any 打倒任何怪物、pick 撿道具、kill 指定怪物（依等級挑選） */
  function daily(lv, day) { var L = Object.keys(MOBS).filter(function (k) { return MOBS[k].lv <= lv + 1 && k !== 'knight'; }).slice(-3), h = 0; String(day).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 9973; }); return [['any', '', 25], ['pick', '', 10], ['kill', L[h % L.length], 12]].map(function (x) { return x.concat(0, 0); }); } // [種類, 對象, 需要, 目前, 已領取]
  function dailyRw(lv) { return { exp: Math.round(20 + need(lv) * .12), gold: 50 + lv * 10 }; }
  function dailyName(q) { return q[0] === 'any' ? '打倒任何怪物' : q[0] === 'pick' ? '撿起掉落的道具' : '打倒' + MOBS[q[1]].name; }
  function sell(k) { var i = ITEMS[k]; return i.sell || Math.floor((i.price || 0) * .25); }
  var TEAM = 4, NEAR = 1000, GOLD = 9999999; // 隊伍人數上限；距離多近才一起分經驗；晨星幣上限
  // 快捷訊息：和學院通訊錄的常用語相同
  var PHRASES = [['Hello!', '你好！'], ['Thank you!', '謝謝你！'], ["You're welcome!", '不客氣！'], ["Let's play together!", '我們一起玩吧！'], ['Can you help me?', '你可以幫我嗎？'], ['Good job!', '做得好！'], ['Are you ready?', '你準備好了嗎？'], ['Follow me!', '跟我來！'], ['Wait for me!', '等等我！'], ["Don't give up!", '不要放棄！'], ['Congratulations!', '恭喜你！'], ['See you later!', '待會見！']];
  function need(lv) { return Math.floor(40 * Math.pow(lv, 1.7)); }
  function stats(lv, eq) { var s = { hp: 82 + lv * 18, mp: 34 + lv * 6, atk: 9 + lv * 3, def: 1 + lv }; Object.keys(eq || {}).forEach(function (k) { var i = ITEMS[eq[k]]; if (i) ['hp', 'mp', 'atk', 'def'].forEach(function (n) { s[n] += i[n] || 0; }); }); return s; }
  return { MAX_LV: MAX_LV, BAG: BAG, STACK: STACK, BAR: BAR, MOBS: MOBS, ITEMS: ITEMS, SKILLS: SKILLS, SLOTS: SLOTS, FIRST: FIRST, NPCS: NPCS, QUESTS: QUESTS, PHRASES: PHRASES, TEAM: TEAM, NEAR: NEAR, GOLD: GOLD, daily: daily, dailyRw: dailyRw, dailyName: dailyName, sell: sell, need: need, stats: stats, CHARS: ['explorer', 'wizard', 'cat', 'owl', 'knight', 'elf', 'alchemist', 'bunny', 'dragon', 'singer'] };
});
