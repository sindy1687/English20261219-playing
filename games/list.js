/* 星辰遊樂園：遊戲清單。新增遊戲時在這裡加一筆，再建立 games/<id>/ 資料夾，最後執行 node tools/同步遊樂園規則.cjs
 * check：replay＝雲端用種子和操作紀錄重玩一次來算分；limit＝動作遊戲，雲端檢查時間、分數上限後才收
 * cat：分類代號看下面 PARK_CATS；modes：難度或關卡 [代號, 名稱]；diff：modes 是簡單／普通／困難
 * stars：1／2／3 星的分數（replay 遊戲可由規則自己算星數）；min：最短遊玩秒數；rate：每秒最多幾分；cap：單局分數上限；sum：排行榜用各關最佳成績加總
 */
var DIF = [['e', '簡單'], ['n', '普通'], ['h', '困難']]; // 動作遊戲的難度：分數分別 ×0.7、×1、×1.4
window.PARK_GAMES = [
  { id: 'merge', v: 1, art: 'merge', name: '星辰合成', cat: 'puzzle', check: 'replay', diff: 1, modes: [['e', '簡單・5×5 棋盤'], ['n', '普通・4×4 棋盤'], ['h', '困難・每次多兩顆']], stars: [800, 3000, 9000], min: 5, quit: 1, tag: '2048 合成',
    desc: '把兩個一樣的星物推在一起，合成更高階的寶物，最後變成星辰王冠！',
    how: [['電腦', '方向鍵或 WASD 推動全部方塊'], ['手機', '在棋盤上往上、下、左、右滑動'], ['目標', '同樣的方塊相撞會合成；棋盤塞滿又不能合成就結束']] },
  { id: 'memory', v: 1, art: 'memory', name: '單字翻翻牌', cat: 'english', check: 'replay', stars: [1, 1, 1], min: 4, tag: '圖文配對', modes: [['a', '入門・6 對'], ['b', '普通・8 對'], ['c', '進階・10 對'], ['d', '大師・15 對']],
    desc: '一張是圖、一張是英文，翻開兩張找到同一個單字，邊玩邊記單字。',
    how: [['電腦', '滑鼠點牌；也可用方向鍵移動、空白鍵翻牌'], ['手機', '點一下牌就會翻開'], ['目標', '翻錯越少、越快完成，分數越高']] },
  { id: 'mines', v: 1, art: 'mines', name: '暗影探測', cat: 'puzzle', check: 'replay', stars: [1, 1, 1], min: 1, tag: '踩地雷', modes: [['a', '初級・8 隻'], ['b', '中級・15 隻'], ['c', '高級・28 隻']],
    desc: '草地下躲著暗影小獸。看數字推理牠們的位置，把安全的格子全部翻開。',
    how: [['電腦', '左鍵翻開、右鍵插盾牌'], ['手機', '點一下翻開；長按，或切到「盾牌」再點，插上盾牌'], ['目標', '數字代表周圍 8 格有幾隻；第一下一定安全']] },
  { id: 'sokoban', v: 1, art: 'sokoban', name: '魔法推箱子', cat: 'puzzle', check: 'replay', stars: [1, 1, 1], min: 1, sum: 1, tag: '推箱子', modes: [['1', '第 1 關'], ['2', '第 2 關'], ['3', '第 3 關'], ['4', '第 4 關'], ['5', '第 5 關'], ['6', '第 6 關'], ['7', '第 7 關'], ['8', '第 8 關'], ['9', '第 9 關'], ['10', '第 10 關'], ['11', '第 11 關'], ['12', '第 12 關']],
    desc: '帶著你的角色把寶箱推到魔法陣上。只能推、不能拉，先想好再走！',
    how: [['電腦', '方向鍵或 WASD 移動，Z 退一步'], ['手機', '用畫面下方的方向鈕，或在棋盤上滑動'], ['目標', '所有寶箱都推到魔法陣；步數越接近最佳步數，星星越多']] },
  { id: 'whack', v: 1, name: '單字打地鼠', cat: 'english', check: 'limit', stars: [150, 400, 750], min: 55, rate: 40, cap: 2600, tag: '反應＋單字', modes: [['e', '國小單字'], ['j', '國中單字']],
    desc: '看中文，敲出拿著正確英文的小怪！連續答對會有連擊加分。',
    how: [['電腦', '滑鼠點擊，或按數字鍵 1～9（左上到右下）'], ['手機', '直接點小怪'], ['目標', '60 秒內答對越多越好，敲錯會扣分並中斷連擊']] },
  { id: 'runner', v: 1, name: '星辰酷跑', cat: 'action', check: 'limit', diff: 1, modes: DIF, stars: [900, 2600, 5500], min: 3, rate: 120, cap: 90000, quit: 1, tag: '橫向跑酷',
    desc: '在魔法森林裡一直往前跑！跳過地上的怪物、滑過空中的飛怪，收集星星。',
    how: [['電腦', '空白鍵或 ↑ 跳（可二段跳），↓ 滑行'], ['手機', '點右半邊跳，點左半邊滑行'], ['目標', '3 顆心用完就結束，跑越遠速度越快']] },
  { id: 'catch', v: 1, name: '星星接接樂', cat: 'casual', check: 'limit', diff: 1, modes: DIF, stars: [500, 1300, 2600], min: 3, rate: 140, cap: 12600, quit: 1, tag: '接東西',
    desc: '流星、寶石從天上掉下來了！移動角色接住它們，小心混在裡面的暗影小獸。',
    how: [['電腦', '← → 或 A D 移動，也可以用滑鼠帶著走'], ['手機', '手指按住畫面左右拖曳'], ['目標', '90 秒內接到越多越好；連續接到會加倍，碰到壞東西扣一顆心']] },
  { id: 'survivor', v: 1, name: '星辰生存戰', cat: 'action', check: 'limit', diff: 1, modes: DIF, stars: [700, 3000, 7000], min: 5, rate: 170, cap: 60000, quit: 1, tag: '動作 RPG',
    desc: '四面八方都是魔物！自動施放魔彈，升級時挑選新能力，撐到最後打敗深淵龍。',
    how: [['電腦', 'WASD 或方向鍵移動，空白鍵放星爆'], ['手機', '左邊拖曳搖桿移動，右下按鈕放星爆'], ['目標', '撿經驗寶石升級、三選一強化；第 5 分鐘打倒深淵龍就過關']] },
  { id: 'breakout', v: 1, art: 'breakout', name: '水晶打磚塊', cat: 'casual', check: 'limit', diff: 1, modes: DIF, stars: [600, 1800, 4200], min: 5, rate: 200, cap: 20000, quit: 1, tag: '打磚塊',
    desc: '用魔法板彈回星球，敲碎所有元素水晶。五個關卡，還有會亂跑的史萊姆！',
    how: [['電腦', '滑鼠或 ← → 移動，點擊或空白鍵發球'], ['手機', '手指左右拖曳移動，點一下發球'], ['目標', '接住掉下來的魔法道具；3 顆心用完就結束']] },
  { id: 'jump', v: 1, name: '星光小貓跳高高', cat: 'casual', check: 'limit', diff: 1, modes: DIF, stars: [600, 1800, 4000], min: 3, rate: 160, cap: 90000, quit: 1, tag: '往上跳',
    desc: '踩著雲朵一直往高塔上跳！彈簧雲會飛很高，黑雲踩一次就會散掉。',
    how: [['電腦', '← → 或 A D 左右移動（會自動跳）'], ['手機', '按住畫面左半邊或右半邊移動'], ['目標', '跳越高越好；可以從上面踩怪物，碰到側面會受傷']] },
  { id: 'fruit', v: 1, name: '魔法水果合成', cat: 'casual', check: 'limit', diff: 1, modes: DIF, stars: [800, 2500, 5000], min: 5, rate: 90, cap: 40000, quit: 1, tag: '丟水果合成',
    desc: '把水果泡泡丟進箱子，兩顆一樣的碰在一起就會變成更大的水果，一路合成到西瓜！',
    how: [['電腦', '滑鼠左右瞄準、點一下丟下；也可以用 ← → 和空白鍵，Z 搖一搖'], ['手機', '手指左右拖曳瞄準，放開就丟下'], ['目標', '連續合成有連鎖加分；水果堆過虛線太久就結束，「搖一搖」可以用 2 次']] },
  { id: 'link', v: 1, name: '魔法連連看', cat: 'puzzle', check: 'replay', stars: [1, 1, 1], min: 3, tag: '圖案配對', modes: [['a', '入門・18 對'], ['b', '普通・32 對'], ['c', '困難・40 對'], ['d', '大師・消除後會往下掉']],
    desc: '找出兩個一樣的圖案，用轉彎不超過兩次的線把它們連起來，全部消光就過關！',
    how: [['電腦', '點兩個一樣的圖案；也可以用方向鍵移動、空白鍵選取、Z 提示'], ['手機', '依序點兩個一樣的圖案'], ['目標', '線可以繞過棋盤外圍；越快消完星星越多，用提示會扣分，而且拿不到三顆星']] },
  { id: 'stack', v: 1, name: '星辰疊疊塔', cat: 'casual', check: 'limit', diff: 1, modes: DIF, stars: [200, 600, 1300], min: 3, rate: 160, cap: 30000, tag: '抓準時機',
    desc: '方塊左右滑過來，抓準時機放下！沒對齊的部分會被切掉，看你能把塔蓋到幾層。',
    how: [['電腦', '按空白鍵或點滑鼠放下方塊'], ['手機', '點一下畫面放下方塊'], ['目標', '完全對齊有「完美」加分，連續 5 次完美塔會變寬；整塊沒放到就結束']] }
];
/* 大廳：art＝使用 games/shared/img/lobby/g-<art>.webp 當封面；PARK_SHOW＝排在最前面的順序，沒寫到的接在後面；PARK_SOON＝製作中的遊戲，做好後移到上面的 PARK_GAMES */
window.PARK_SHOW = ['merge', 'memory', 'mines', 'sokoban', 'breakout', 's-race', 's-board', 's-farm', 'fruit', 'link', 'stack'];
window.PARK_SOON = [
  { id: 's-race', soon: 1, art: 'race', name: '星辰賽車聯盟', cat: 'race' },
  { id: 's-board', soon: 1, art: 'board', name: '魔法棋盤大冒險', cat: 'board' },
  { id: 's-farm', soon: 1, art: 'farm', name: '星光農場物語', cat: 'tycoon' }
];
window.PARK_CATS = [['casual', '休閒遊戲'], ['action', '動作冒險'], ['puzzle', '益智解謎'], ['race', '競速運動'], ['tycoon', '經營養成'], ['board', '棋盤遊戲'], ['party', '多人同樂'], ['english', '英文挑戰'], ['math', '數學挑戰'], ['event', '限時活動']];
/* 線上多人遊戲：真人對戰，規則在 games/<id>/rules.js、畫面在 games/<id>/online.js */
window.PARK_MULTI = [
  { id: 'gomoku', v: 3, name: '星辰五子棋', ppl: '2～4 人', tag: '真人對戰', turn: [15, 30, 60], cap: { ppl: [2, 3, 4], mode: ['ffa', 'team'], size: [15, 19], bo: [1, 3, 5] }, desc: '輪流在棋盤放上星石，先連成五顆的人獲勝！支援 2～4 人與 2 對 2 組隊。',
    how: [['電腦', '點棋盤的交叉點落子'], ['手機', '點一下選位置，再點一次或按「落子」確定'], ['規則', '橫、直、斜先連成五顆獲勝；時間到會自動跳過，連續 3 次逾時出局'], ['多人', '依座位輪流落子；2 對 2 時任一隊員五連，全隊獲勝']] },
  { id: 'reversi', v: 1, svg: 1, name: '魔法黑白棋', ppl: '2 人', tag: '真人對戰', turn: [15, 30, 60], cap: { ppl: [2], bo: [1, 3, 5] }, desc: '夾住對手的棋子翻轉成自己的顏色，棋盤下滿時棋子比較多的人獲勝！',
    how: [['電腦', '點有提示光點的格子落子'], ['手機', '點一下選位置，再點一次或按「落子」確定'], ['規則', '夾住對手棋子就翻成你的顏色；沒有能下的地方會自動跳過'], ['多人', '雙方輪流落子，棋盤下滿或雙方都不能下時，棋子多的人獲勝']] }
];
/* 星語同樂會：主持人帶大家一起玩（js/party.js、games/party/） */
/* 星語大陸：獨立的多人冒險（world/） */
window.PARK_WORLD = { v: 1, name: '星語大陸', tag: '多人冒險　測試中', desc: '和同學一起走進星光森林，打怪、升級、撿寶物！' };
/* 星語魔法咖啡館：獨立的經營遊戲（cafe/）。staff: 1＝還在測試，只有管理員看得到 */
window.PARK_CAFE = { v: 1, name: '星語魔法咖啡館', tag: '模擬經營', desc: '經營自己的魔法咖啡館：佈置店面、做料理、招待客人！' };
/* 星光農場物語：獨立的種田遊戲（farm/）。能不能進入由 GM 管理中心「星光農場」決定（測試／正式開放／暫停）。要暫時收起入口：加上 staff: 1，學生就會看到 PARK_SOON 的「製作中」 */
window.PARK_FARM = { v: 1, soon: 's-farm', name: '星光農場物語', tag: '種田經營', desc: '選種子、澆水、收成，把小小的田變成星光農場！' };
window.PARK_PARTY = { v: 1, name: '星語同樂會', tag: '主持人帶玩　2～50 人', desc: '主持人出題，全班一起搶答，還能分隊比賽！' };
/* 其他學習網站：只開新分頁過去，不搬移程式和圖片，也不會帶帳號密碼 */
window.PARK_LINKS = [
  { cat: 'english', name: '英打世界', tag: '另一個網站', desc: '英文單字、打字、卡牌和希臘神話冒險', url: 'https://sindy1687.github.io/gameplays-Engilsh/', img: 'games/shared/img/link-type.webp' },
  { cat: 'math', name: '數學小森林', tag: '另一個網站', desc: '解題、過關、收集葉子幣', url: 'https://sindy1687.github.io/math-palaying/', img: 'games/shared/img/link-math.webp' }
];
/* 角色動畫：目前用一張立繪做程式動畫。之後有分格動作圖時，在對應角色加 sheet 即可，所有遊戲都會一起換：
 * explorer: { sheet: { img: 'games/shared/sheet-explorer.webp', cols: 6, rows: 4, fps: 10, anims: { idle: [0, 4], run: [1, 6], jump: [2, 2], attack: [3, 4] } } }  // [第幾列, 幾格]
 */
window.PARK_CHARS = {};
/* 出場角色（兌換商店換到後使用，純外觀）：圖在 shared/img/skins/，由 tools/建立遊樂園角色.cjs 產生；n＝分格圖有幾格，anims＝每個動作播放哪幾格。
 * 名稱要和 GAS/星辰遊樂園.gs 的 PK_SKINS 一致。 */
window.PARK_SKINS = {
  sk_bunny: { name: '跳跳兔', rar: '稀有', n: 8, anims: { idle: [0], run: [1, 2, 3, 4], jump: [2, 3], fall: [4], slide: [5], hurt: [5], win: [7, 3], dead: [6] } },
  sk_lamb: { name: '綿綿羊', rar: '稀有', n: 8, anims: { idle: [0], run: [1, 2, 3, 4], jump: [4], fall: [3], slide: [5], hurt: [6], win: [4, 0], dead: [7] } },
  sk_kitty: { name: '小橘貓', rar: '稀有', n: 6, anims: { idle: [0], run: [0, 1, 0, 5], jump: [1], fall: [2], slide: [3], hurt: [3], win: [1, 5], dead: [4] } },
  sk_pup: { name: '綠葉小狗', rar: '稀有', n: 4, anims: { idle: [0], run: [0, 1, 2, 1], jump: [1], fall: [1], slide: [3], hurt: [3], win: [1, 0], dead: [3] } },
  sk_fox: { name: '小狐狸', rar: '史詩', n: 9, anims: { idle: [0], run: [1, 2, 3, 4], jump: [2], fall: [4], slide: [5], hurt: [6], win: [7, 8], dead: [5] } },
  sk_snow: { name: '冰晶雪狐', rar: '史詩', n: 4, anims: { idle: [0], run: [1, 2, 0, 2], jump: [2], fall: [0], slide: [1], hurt: [3], win: [2, 0], dead: [3] } },
  sk_owl: { name: '夜翼梟', rar: '史詩', n: 4, anims: { idle: [0], run: [1, 2, 3, 2], jump: [2], fall: [1], slide: [0], hurt: [1], win: [2, 1], dead: [0] } },
  sk_wolf: { name: '迷霧狼', rar: '傳說', n: 4, anims: { idle: [0], run: [0, 1, 2, 1], jump: [2], fall: [1], slide: [1], hurt: [1], win: [0, 3], dead: [1] } },
  sk_wave: { name: '水波精靈', rar: '傳說', n: 4, anims: { idle: [0], run: [0, 1, 2, 3], jump: [1], fall: [0], slide: [0], hurt: [0], win: [2, 1], dead: [0] } },
  sk_golem: { name: '岩心巨石', rar: '傳說', n: 4, anims: { idle: [0], run: [0, 1, 2, 3], jump: [1], fall: [2], slide: [2], hurt: [2], win: [1, 0], dead: [2] } },
  /* 走路角色（up: 1＝沒有趴下和睡著的圖，滑行、倒下用程式動畫） */
  sk_wrabbit: { name: '花園小白兔', rar: '稀有', up: 1, n: 6, anims: { idle: [0], run: [1, 2, 3, 4], jump: [1], fall: [3], slide: [2], hurt: [0], win: [0, 5], dead: [0] } },
  sk_wgray: { name: '圍裙小灰兔', rar: '稀有', up: 1, n: 6, anims: { idle: [0], run: [1, 2, 3, 4], jump: [1], fall: [3], slide: [2], hurt: [0], win: [0, 5], dead: [0] } },
  sk_wfox: { name: '郵差狐狸', rar: '史詩', up: 1, n: 6, anims: { idle: [0], run: [1, 2, 3, 4], jump: [1], fall: [3], slide: [2], hurt: [0], win: [0, 5], dead: [0] } },
  sk_wcoon: { name: '浣熊旅行家', rar: '史詩', up: 1, n: 6, anims: { idle: [0], run: [1, 2, 3, 4], jump: [1], fall: [3], slide: [2], hurt: [0], win: [0, 5], dead: [0] } },
  sk_wowl: { name: '斗篷貓頭鷹', rar: '史詩', up: 1, n: 6, anims: { idle: [0], run: [1, 2, 3, 4], jump: [1], fall: [3], slide: [2], hurt: [0], win: [0, 5], dead: [0] } },
  sk_wchef: { name: '刺蝟主廚', rar: '傳說', up: 1, n: 6, anims: { idle: [0], run: [1, 2, 3, 4], jump: [1], fall: [3], slide: [2], hurt: [0], win: [0, 5], dead: [0] } },
  sk_wdeer: { name: '紅斗篷小鹿', rar: '傳說', up: 1, n: 6, anims: { idle: [0], run: [1, 2, 3, 4], jump: [1], fall: [3], slide: [2], hurt: [0], win: [0, 5], dead: [0] } }
};
