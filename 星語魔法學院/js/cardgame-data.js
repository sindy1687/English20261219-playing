/* ===== 星辰守護戰：卡片、道具、關卡資料 =====
   只放資料，不放程式。要在 js/cardgame.js 之前載入；改了內容要把 index.html、gm.html 和 cardgame.js 開頭的 ?v= 一起加 1。
   新增卡片時，GAS 的 ST_CARDS 也要加編號（tests/card-star.check.cjs 會核對）。
   每張表前面的「@名稱」是測試用的記號，請不要刪除。 */
window.CG_DATA = (function () {
'use strict';

/* ==================== 卡片 ==================== */
/*@ELEMENTS*/
var ELEMENTS = {
  fire: { name: '火', color: '#e05a3a', orb: '🔥' },
  water: { name: '水', color: '#3b82f6', orb: '💧' },
  wood: { name: '木', color: '#34a853', orb: '🌿' },
  light: { name: '光', color: '#f6c445', orb: '⭐' },
  dark: { name: '暗', color: '#8b5cf6', orb: '🌙' }
};
/*@EKEYS*/
var EKEYS = ['fire', 'water', 'wood', 'light', 'dark'];
/*@RARITY*/
var RARITY = { N: { init: 0, rate: .5, frag: 5, cost: 30 }, R: { init: 1, rate: .35, frag: 15, cost: 100 }, SR: { init: 2, rate: .12, frag: 40, cost: 400 }, SSR: { init: 3, rate: .03, frag: 120, cost: 1200 } };
/*@STAR_AB*/
var STAR_AB = {
  atk:   { p: { n: '星辰銳擊', combo: 4, up: .08 }, s: { n: '星魂追擊', v: [1.2, 2.2] }, a: { n: '星辰覺醒・流星', every: 4, up: .35 } },
  melee: { p: { n: '破勢之刃', low: .5, up: .12 }, s: { n: '星魂裂空', v: [.8, 1.5], aoe: 1 }, a: { n: '星辰覺醒・終擊', every: 5, up: .5 } },
  tank:  { p: { n: '星盾守勢', up: .04, cap: .12 }, s: { n: '星魂護盾', v: [.15, .25], every: 4, cap: .4 }, a: { n: '星辰覺醒・不滅', below: .4, v: .4, heal: .3 } },
  sup:   { p: { n: '星光滋養', up: .06, cap: .18 }, s: { n: '星魂甘露', v: [1, 1.8] }, a: { n: '星辰覺醒・復甦', v: .3 } }
};
/*@EVO_CAP*/
/* 各角色的進化上限（最終階段）；沒列出的依初始稀有度預設：N→R、R→SR、SR→SR、SSR→SSR */
var EVO_CAP = {
  11: 0, 32: 0,                            // 水滴精靈・星光兔：普通型（不可進化）
  25: 1,                                   // 蘑菇精靈：最終 R
  12: 3, 21: 3, 31: 3,                     // 冰晶狐狸・森林小鹿・星光精靈：潛力型 N→SSR
  13: 3,                                   // 水晶騎士：R→SR→SSR
  6: 3, 16: 3, 26: 3, 36: 3, 46: 3,        // 五屬性幼龍：SR→SSR
  51: 3, 53: 3, 55: 3, 57: 3, 59: 3,       // 元素精靈：SR→SSR
  73: 2, 76: 2, 78: 2, 82: 2, 86: 2, 88: 2 // 星座眷屬（N 底）：N→R→SR
};
/*@EX_SPEC*/
/* 角色專屬進化素材：依角色名稱指定；未指定的角色依職業自動產生（SSR 角色為 BOSS 掉落） */
var EX_SPEC = {
  '森林小鹿': ['森林之角', 'Forest Antler', 'antler', 1], '海洋龍神': ['海神鱗片', 'Sea God Scale', 'scale', 1], '星火鳳凰': ['鳳凰之翎', 'Phoenix Plume', 'phoenix', 1],
  '水晶騎士': ['水晶盾碎片', 'Crystal Shield Shard', 'crystal', 1], '月華九尾狐': ['九尾月珠', 'Nine-Tail Moon Pearl', 'foxorb', 1],
  '冰晶狐狸': ['冰晶耳墜', 'Frost Earring'], '水滴精靈': ['史萊姆凝膠', 'Slime Gel'], '冰霜法師': ['水晶法杖碎片', 'Crystal Staff Shard'],
  '火焰騎士': ['烈焰護腕', 'Flame Bracer'], '蘑菇精靈': ['菇王孢子', 'Mushroom King Spore'], '花語仙子': ['生命之葉', 'Leaf of Life'],
  '星光精靈': ['星塵砂', 'Stardust Sand'], '星語法師': ['粉星髮飾', 'Pink Star Hairpin'], '暗月法師': ['暗月徽章', 'Dark Moon Badge'],
  '暗影小貓': ['貓鈴鐺', 'Kitty Bell'], '暗黑幼龍': ['龍鱗碎片', 'Dragon Scale Shard']
};
/*@EX_JOB*/
var EX_JOB = { 守護者: ['守護徽章', 'Guardian Crest'], 戰士: ['戰魂徽記', 'Warrior Emblem'], 騎士: ['騎士盾章', 'Knight Badge'], 法師: ['魔導書頁', 'Spell Page'], 祭司: ['祈願念珠', 'Prayer Beads'],
  刺客: ['疾風羽飾', 'Wind Feather'], 學者: ['智慧書籤', 'Wisdom Bookmark'], 元素使: ['元素核心', 'Element Core'], 召喚師: ['召喚符文', 'Summon Rune'], 弓箭手: ['星羽箭簇', 'Star Arrowhead'] };
/*@CARD_TABLE*/
/* 每屬性 10 張：[中名, 英名, 種族, 職業, emoji] */
var CARD_TABLE = {
  fire: [
    ['火焰小精靈', 'Flame Sprite', '元素族', '元素使', '🔥'], ['赤焰狐狸', 'Blazing Fox', '獸族', '刺客', '🦊'],
    ['火焰騎士', 'Flame Knight', '人族', '騎士', '🛡️'], ['烈焰法師', 'Blaze Mage', '人族', '法師', '🧙'],
    ['火羽鳥', 'Fireplume Bird', '幻獸族', '弓箭手', '🐦'], ['赤焰幼龍', 'Crimson Whelp', '龍族', '戰士', '🐉'],
    ['火山巨獸', 'Volcano Behemoth', '魔族', '守護者', '🌋'], ['太陽祭司', 'Solar Priest', '神族', '祭司', '☀️'],
    ['星火鳳凰', 'Starfire Phoenix', '幻獸族', '召喚師', '🦅'], ['赤焰龍神', 'Inferno Dragon God', '龍族', '戰士', '🐲']],
  water: [
    ['水滴精靈', 'Droplet Sprite', '元素族', '元素使', '💧'], ['冰晶狐狸', 'Frost Fox', '獸族', '刺客', '🦊'],
    ['水晶騎士', 'Crystal Knight', '人族', '騎士', '⚔️'], ['冰霜法師', 'Frost Mage', '人族', '法師', '❄️'],
    ['海洋水母', 'Sea Jellyfish', '幻獸族', '學者', '🪼'], ['冰晶幼龍', 'Frost Whelp', '龍族', '戰士', '🐉'],
    ['深海巨獸', 'Abyssal Behemoth', '魔族', '守護者', '🐋'], ['月海祭司', 'Lunar Sea Priest', '神族', '祭司', '🌊'],
    ['冰雪女王', 'Ice Queen', '神族', '法師', '👑'], ['海洋龍神', 'Ocean Dragon God', '龍族', '守護者', '🐲']],
  wood: [
    ['森林小鹿', 'Forest Fawn', '獸族', '守護者', '🦌'], ['花語仙子', 'Blossom Fairy', '妖精族', '祭司', '🌸'],
    ['森林騎士', 'Forest Knight', '人族', '騎士', '🗡️'], ['自然法師', 'Nature Mage', '妖精族', '法師', '🍃'],
    ['蘑菇精靈', 'Mushroom Sprite', '妖精族', '學者', '🍄'], ['翡翠幼龍', 'Jade Whelp', '龍族', '戰士', '🐉'],
    ['古木巨獸', 'Elderwood Behemoth', '獸族', '守護者', '🌳'], ['森林祭司', 'Forest Priest', '神族', '祭司', '🌿'],
    ['世界樹守護者', 'World Tree Guardian', '神族', '守護者', '🌲'], ['翡翠龍神', 'Jade Dragon God', '龍族', '守護者', '🐲']],
  light: [
    ['星光精靈', 'Starlight Sprite', '星靈族', '元素使', '⭐'], ['星光兔', 'Star Rabbit', '獸族', '刺客', '🐇'],
    ['聖光騎士', 'Holy Knight', '人族', '騎士', '🛡️'], ['星語法師', 'Astra Mage', '人族', '學者', '✨'],
    ['星塵貓頭鷹', 'Stardust Owl', '幻獸族', '學者', '🦉'], ['光明幼龍', 'Radiant Whelp', '龍族', '戰士', '🐉'],
    ['光之巨獸', 'Light Behemoth', '神族', '守護者', '🦁'], ['星辰祭司', 'Astral Priest', '神族', '祭司', '🌟'],
    ['星月獨角獸', 'Astral Unicorn', '幻獸族', '祭司', '🦄'], ['星辰龍神', 'Celestial Dragon God', '龍族', '守護者', '🐲']],
  dark: [
    ['暗影小貓', 'Shadow Kitten', '獸族', '刺客', '🐈'], ['幻影狐狸', 'Phantom Fox', '獸族', '刺客', '🦊'],
    ['暗夜騎士', 'Night Knight', '人族', '騎士', '⚔️'], ['暗月法師', 'Moonshadow Mage', '人族', '法師', '🌙'],
    ['幽影蝙蝠', 'Gloom Bat', '幻獸族', '刺客', '🦇'], ['暗黑幼龍', 'Umbral Whelp', '龍族', '戰士', '🐉'],
    ['深淵巨獸', 'Abyss Behemoth', '魔族', '守護者', '👁️'], ['暗月祭司', 'Nightmoon Priest', '魔族', '祭司', '🌘'],
    ['月華九尾狐', 'Lunar Nine-Tailed Fox', '妖精族', '法師', '🦊'], ['深淵龍神', 'Abyss Dragon God', '龍族', '守護者', '🐲']]
};
/*@VOCAB*/
var VOCAB = {
  fire: ['flame', 'blaze', 'ember', 'phoenix', 'inferno'], water: ['tide', 'frost', 'crystal', 'ocean', 'abyss'],
  wood: ['forest', 'blossom', 'nature', 'jade', 'guardian'], light: ['star', 'holy', 'radiant', 'celestial', 'unicorn'],
  dark: ['shadow', 'phantom', 'lunar', 'gloom', 'abyss']
};
/*@STORIES*/
/* 每張卡牌的故事 */
var STORIES = {
  1: '火焰小精靈是從學院壁爐裡誕生的一顆小火星。它好小好小，一陣風就能把它吹熄，所以它總是躲在燭台後面偷偷聽課。某個寒冷的冬夜，一個學生一邊發抖一邊背單字，小精靈鼓起勇氣飛到他手心，替他暖了一整晚。學生笑著說：「You are small, but you are warm.」從那天起，小精靈明白了——就算微小，也能成為別人的光。',
  2: '赤焰狐狸曾是森林裡最調皮的小偷，專偷旅人的火把來玩。直到有一天，牠偷走的火把是一位老教師唯一的照明，老教師在黑暗中迷了路。狐狸慌張地點燃自己的尾巴，一路領著老人走出森林。老人摸摸牠的頭說：「Thank you, little friend.」那句話比任何火把都溫暖。如今牠用那條燃燒的尾巴，為每個迷路的學習者照路。',
  3: '火焰騎士年輕時發誓要成為王國最強的戰士，卻在第一場戰役就弄丟了盾牌。被同伴嘲笑的那晚，他在營火旁遇見一個不識字的孩子，便用樹枝在地上一筆一畫教他寫下「brave」。孩子問他：「勇敢是什麼？」他想了很久才回答：「是害怕的時候，還願意站在前面。」從此，他的盾不是鐵做的，而是他守護他人的心。',
  4: '烈焰法師小時候說話結巴，咒語總是念錯，火球常常燒到自己的眉毛。師父從不責罵她，只是每天陪她慢慢念：「F-i-r-e, fire.」一千次失敗之後，她終於喚出了第一朵完美的火焰。後來師父離開了，她把那本被燒得焦黑的咒語本留在身邊。每當學生念錯單字低下頭時，她都會溫柔地說：「Again. Slowly. You can do it.」',
  5: '火羽鳥的羽毛會在牠開心時發光，但牠一直是族裡唯一飛不高的那隻。別的鳥兒衝上雲端時，牠只能在低空練習，一次又一次地墜落。有一天，牠發現每次摔倒時羽毛都會亮一點——原來每一次努力，都讓火焰更旺。終於，牠飛過了最高的山頂，在夕陽中拉出一道金紅色的弧線。牠總是對新生說：「Aim high, and never give up!」',
  6: '赤焰幼龍還不會噴出真正的火，每次用力只會打出一個冒煙的噴嚏。哥哥姊姊們都已經能點燃山谷，只有牠還在練習。牠偷偷跑到學院，看見學生們也在一遍遍練習發音，跟牠一樣努力又一樣笨拙。於是牠決定和大家一起長大。每當有人說出一個新單字，牠就跟著噴一小朵火花，像是在說：「Good job! Me too!」',
  7: '火山巨獸沉睡在熔岩深處千年，每次翻身都會引發地震，村民們都很怕牠。沒人知道，牠其實只是太孤單，翻來覆去睡不著。一個勇敢的小女孩爬上火山口，對著岩漿大聲唱了一首英文搖籃曲。巨獸第一次聽見這麼溫柔的聲音，安靜地睡了一整夜。從此牠用那巨大的身軀擋在學院前方，守護那個唱歌給牠聽的世界。',
  8: '太陽祭司每天清晨都會登上學院最高的鐘樓，迎接第一道陽光。她曾經失去光明，在漫長的黑暗中，是一位朋友每天在她耳邊念一句英文詩，陪她度過看不見的日子。當她重新睜開眼，第一眼看見的是朋友的笑臉。現在她把溫暖化為祝福：「The sun always rises again.」——提醒每個在低谷中的人，明天一定會亮起來。',
  9: '星火鳳凰誕生在一顆墜落的星星裡，每五百年便會在烈焰中燃盡，再從灰燼中重生。每一次重生，她都會忘記從前學會的一切，必須從第一個字母重新學起。曾經她為此哭泣，覺得所有努力都是白費。直到她發現，那些曾被她教過的孩子，都還記得她說過的話。原來知識從不會真正消失，它會在別人心裡繼續燃燒。她張開雙翼笑著說：「Even if you fall, rise again like fire!」',
  10: '赤焰龍神曾是令天地顫抖的戰神，一怒之下便能燒盡整片草原。在一場大戰後，他看著被自己燒毀的村莊，第一次感到後悔。一個倖存的孩子沒有逃跑，而是遞給他一朵焦黑的花，說：「Sorry is a magic word, too.」龍神從此收起怒火，把力量化為守護。他來到學院，要學會比火焰更強大的語言——原諒與溫柔。',
  11: '水滴精靈是第一滴落在學院屋頂上的雨。它從雲端旅行了好久，看過山川、看過大海，卻從沒有人跟它說過話。直到一個學生伸出手接住它，輕聲說：「Hello, little rain.」水滴精靈開心得閃閃發光，決定留下來。它最喜歡在學生的墨水瓶裡游泳，悄悄幫大家把字寫得更漂亮。',
  12: '冰晶狐狸住在終年飄雪的北境，身上的毛像玻璃一樣冰冷，誰都不敢靠近牠。牠以為自己天生就該孤獨。某天，一個迷路的旅人在暴風雪中凍得發抖，狐狸猶豫了好久，還是用身體替他擋住寒風。旅人醒來時，看見狐狸身上的冰霜竟然融化了一點。原來，溫暖別人的時候，自己也會變暖。',
  13: '水晶騎士的盔甲是用星光凝結成的水晶打造的，晶瑩剔透，卻也非常易碎。他曾經因為害怕盔甲碎裂而不敢上戰場，被稱為「玻璃騎士」。直到他看見一群孩子被怪物包圍，他毫不猶豫地衝了過去，盔甲碎了一地，孩子們卻平安無事。碎片在陽光下閃耀成一道彩虹。他明白了：真正的堅強，不是不會受傷，而是受傷了也不後退。',
  14: '冰霜法師總是冷著一張臉，學生們都說她很兇。其實她只是不擅長表達，說話總是結結巴巴，怕被人笑。每天晚上，她都會在雪地上一個字一個字練習寫英文信，寫給從來不敢開口道謝的老師。冬天結束時，雪融了，那些字卻被老師一一看見。老師回了她一句：「I always knew you cared.」那年春天，她第一次笑了。',
  15: '海洋水母在深海中漂流了好久好久，牠沒有眼睛，卻能用觸手感受海浪的聲音。牠收集了大海中每一種語言的回音，像一本會發光的字典。牠最喜歡把學到的單字變成一顆顆小光點，在漆黑的海底點亮一條路。「Every word is a little light.」牠說——只要不停地學，就再也不怕黑暗。',
  16: '冰晶幼龍出生時，蛋殼外面是一整片冰封的世界，牠的父母早已不在。牠孤零零地長大，每天對著冰牆練習說話，聽著自己的回聲當作有人陪伴。直到學院的學生們發現了牠，教牠說「friend」這個字。牠反覆念了一整天，念到冰牆都融化了。現在牠總是黏在大家身邊，好像要把這些年的孤單都補回來。',
  17: '深海巨獸的身軀大得像一座島嶼，牠游過的地方會掀起巨浪，因此被人類視為災難。但牠其實一直在海底守護著一座沉沒的圖書館，裡面收藏著古代所有的書。當學者們終於潛入海底，看見完好無缺的書頁時，都流下了眼淚。原來那些被誤會的浪花，是牠千百年來拚命守護知識的心跳。',
  18: '月海祭司每逢滿月便會在海邊祈禱，讓潮水帶走人們的悲傷。她曾在一場海難中失去了妹妹，從此每晚都對著大海說話，即使從未得到回應。某個夜晚，月光灑在海面上，浪花竟拼出了一句妹妹最愛說的話：「Don\'t cry, I\'m here.」從那天起，她把思念化為祝福，守護每一個在海邊哭泣的人。',
  19: '冰雪女王曾以為，只要把心冰封起來，就不會再受傷。她的王國一片寂靜，連鳥兒都不敢歌唱。直到一個不怕冷的小女孩闖進城堡，每天堅持對她說「Good morning」，就算從來得不到回答。第一百天，女王終於輕聲回了一句「Good morning」。那一刻，城堡外的雪開始融化，春天的第一朵花悄悄開了。',
  21: '森林小鹿出生在一場大火之後，牠的家只剩下一片焦黑的土地。小鹿每天叼著種子，一顆一顆埋進灰燼裡。其他動物都說這是白費力氣，牠卻從不放棄。三年後，那片焦土上長出了一整座新的森林。小鹿站在嫩綠的樹下，好像在說：「Little by little, a little becomes a lot.」——每天一點點，就能長成一片森林。',
  22: '花語仙子能聽懂每一朵花的心事。玫瑰說她害怕凋謝，向日葵說他總是追不到太陽。仙子便把這些心事翻譯成英文，寫在花瓣上送給學院的學生們。她相信，每個單字都是一顆種子：「Plant a word today, and it will bloom tomorrow.」直到現在，學院的花園裡仍開滿了寫著單字的花。',
  23: '森林騎士原本是個不會用劍的伐木工之子，卻在森林遭到侵略時挺身而出。他沒有盔甲，只有一把斧頭和對這片森林的熱愛。他擋在古老的大樹前，整整守了三天三夜。戰爭結束時，大樹低下枝葉，替他編了一副樹葉盔甲。從此，他成為森林選中的騎士，守護所有努力扎根成長的生命。',
  24: '自然法師的魔法不是來自咒語書，而是來自傾聽。她曾經什麼魔法也學不會，被趕出了魔法塔。她傷心地躲進森林，聽著風聲、雨聲、樹葉的低語，慢慢地，她發現大自然一直都在說話。原來學習不只是背誦，而是用心去聽。她回到學院時，指尖已經能讓花朵綻放：「Listen first, and the world will teach you.」',
  25: '蘑菇精靈住在學院圖書館最陰暗的角落，是一個超級愛看書的小傢伙。因為長得矮，牠總是搆不到高處的書，只好每天爬上書架，一本一本地讀。牠讀過的書比任何學者都多，卻從不炫耀。如果你在圖書館找不到想要的書，就輕聲說一句「Please help me」，第二天，那本書就會出現在你的桌上，旁邊還長著一朵小蘑菇。',
  26: '翡翠幼龍的鱗片像寶石一樣美麗，因此一出生就被盜賊盯上，從小東躲西藏。牠很怕人類，直到一個學生在雨中撐傘為牠遮雨，還分給牠半塊麵包。牠第一次知道，人類也有溫柔的一面。現在牠跟在那個學生身邊一起上課，雖然還是很害羞，但每次學生答對問題時，牠都會偷偷搖尾巴。',
  27: '古木巨獸是一座會走路的森林，背上長滿了千年古樹，數不清的鳥兒在牠身上築巢。牠走得很慢很慢，一步就要走上一天。年輕的動物都笑牠太慢，但牠只是微笑著說：「Slow is not wrong. Keep walking.」千年過去，那些跑得快的都停下了，只有牠，一步一步走遍了整片大陸，把種子帶到了世界每個角落。',
  28: '森林祭司守護著一棵會說話的古樹，每天聆聽古樹講述千年前的故事。他把這些故事翻譯成英文，教給每一個願意聆聽的孩子。有一年古樹生病了，葉子一片片枯黃，祭司日夜不停地為它祈禱，念著孩子們學會的每一個字。奇蹟般地，古樹重新長出嫩芽。原來那些被傳承下去的故事，就是讓生命延續的魔法。',
  29: '世界樹守護者已經守護世界樹一萬年了。他的身體與樹根相連，無法離開半步。萬年來，他只能透過樹葉的沙沙聲，聽見遠方世界的消息。直到星語魔法學院的學生們將寫滿英文單字的紙條綁在樹枝上，他才第一次「讀」到外面世界的模樣。他珍惜地收藏每一張紙條：「Every word you send me is a window to the world.」',
  30: '翡翠龍神是森林的創造者，傳說她一聲輕歎便能讓荒漠長出綠洲。然而在人類砍伐森林的那些年，她悲傷地沉睡了。一個孩子在她沉睡的山谷中種下了一棵小樹苗，每天為它澆水，對它說：「Grow, little tree. I believe in you.」當小樹長成大樹的那天，龍神醒了。她說，是那份相信喚醒了她。',
  31: '星光精靈是夜空中最小的一顆星星，小到人們從來看不見它。它好羨慕那些閃亮的大星星，每天都努力地發光，卻總是被月亮的光芒掩蓋。有一天，一個在夜裡迷路的孩子抬起頭，指著它說：「Look! I can see you!」那是它第一次被看見。從此它知道，就算是最小的光，也一定有人在等待。',
  32: '星光兔住在月亮旁邊的星星草原，跳得比流星還快。牠每晚都會從天上跳下來，偷偷把學生們掉在地上的鉛筆撿回書桌上。沒有人知道是誰幫的忙，直到有個學生熬夜讀書，看見一隻發光的兔子在窗邊對他眨眼。學生小聲說：「Thank you, star bunny!」兔子害羞地一蹦，消失在星光裡。',
  33: '聖光騎士曾是王國的英雄，卻在一場戰鬥中失去了視力。他以為自己再也無法守護任何人，便離開了王國。在流浪的日子裡，他學會用聲音、用心去感受世界。當學院遭到黑暗侵襲時，他循著學生們念誦英文咒語的聲音，準確地找到每一個敵人。他說：「I cannot see you, but I can hear your courage.」',
  34: '星語法師是星語魔法學院的創立者之一。她年輕時發現，世界上不同的語言就像夜空中不同的星座，各自閃耀，卻很少彼此相連。於是她創立了這座學院，希望讓每個孩子都能說出跨越國界的話語。她總是說：「A new language is a new pair of wings.」——學會一種新語言，就像長出一雙新的翅膀。',
  35: '星塵貓頭鷹是學院圖書館的夜間管理員，牠讀遍了館裡所有的書，卻有一個小秘密：牠其實很怕黑。每天晚上，牠都會點亮羽毛上的星塵，假裝自己很勇敢。有一天，一個怕黑的新生躲在書架後哭泣，貓頭鷹飛到他身邊說：「Me too. Let\'s be brave together.」兩個怕黑的小傢伙，從此一起守護著夜晚的圖書館。',
  36: '光明幼龍的鱗片會隨著心情發光，開心時是金色，難過時會變得黯淡。牠曾因為考試考砸了，整整一個星期都黑漆漆的。朋友們想盡辦法逗牠笑，有人畫圖、有人唱歌，還有人寫了一張紙條：「Mistakes help us grow.」看到這句話的瞬間，牠的鱗片亮了起來，比以前任何時候都還要耀眼。',
  37: '光之巨獸是黎明的化身，每天清晨用鬃毛點燃第一道曙光。千萬年來，牠從未遲到過一天。有一天牠病了，鬃毛的光芒微弱得幾乎看不見。學院的學生們一起點亮手中的燈，在山頂排成一個大大的字：「SUN」。那天的黎明，是人們為牠點亮的。巨獸感動地發出低吼，從此更加堅定地守護每一個早晨。',
  38: '星辰祭司能讀懂星星的語言，為迷途的旅人指引方向。她曾經只相信星象，覺得命運早已注定。直到她遇見一個被星象預言「學不會任何語言」的孩子，那孩子卻每天努力練習，最終說出了一口流利的英文。祭司第一次發現，星星會指路，但走路的永遠是自己。她從此祝福每個人：「Your future is written by you.」',
  39: '星月獨角獸的角能治癒一切傷痛，卻唯獨無法治癒自己的孤單。牠總是在月光下獨自奔跑，害怕靠近任何人會讓自己受傷。一個小女孩每晚都帶著一本圖畫書來到草原，大聲地念給遠處的牠聽。一天、兩天、一百天……終於，獨角獸慢慢走近，把頭輕輕靠在她的肩上。原來最好的治癒，是有人願意等你。',
  40: '星辰龍神是夜空的主宰，每一顆星星都是他親手點亮的。他擁有無盡的力量，卻一直有個遺憾：他點亮了千萬顆星，卻從來沒有人對他說過一聲謝謝。直到學院的孩子們在星空下齊聲朗讀：「Thank you for the stars.」古老的龍神第一次落下了淚，那滴淚化作一道流星，劃過整片夜空。',
  41: '暗影小貓總是躲在角落的陰影裡，因為牠全身漆黑，大家都說黑貓會帶來厄運。牠一直很難過，覺得自己不配擁有朋友。直到某個停電的夜晚，學生們在黑暗中找不到出口，是牠的金色眼睛在黑暗中閃閃發亮，帶領大家走向安全的地方。從那天起，再也沒有人說牠不吉利，只叫牠「our little hero」。',
  42: '幻影狐狸會變成任何人的模樣，卻漸漸忘記了自己原本的樣子。牠模仿過國王、騎士、學者，卻沒有一次是真正的自己。直到一個孩子對牠說：「I like the real you.」狐狸愣住了，牠早已忘了真正的自己長什麼樣子。牠開始一點一點地尋找，學著用自己的聲音說話。牠說，那是牠學過最難，卻也最重要的一課。',
  43: '暗夜騎士曾效忠於黑暗君主，執行過許多冷酷的命令。某天，他奉命摧毀一座學校，卻在廢墟中看見一本沒有燒完的英文課本，上面寫著孩子稚嫩的筆跡：「I want to be kind.」他跪在廢墟中良久，終於折斷了手中的劍。如今他守護在學院的夜裡，用餘生償還過去的罪，也學著成為一個溫柔的人。',
  44: '暗月法師的魔力來自月亮的陰影面，那是人們看不見的一面。她從小就被誤解為危險的人，因為她的魔法總是帶著黑暗。但她知道，陰影也有它的意義：沒有黑夜，就看不見星光。她在學院裡教導那些覺得自己「不夠好」的學生：「Your shadow is part of you. And it is beautiful.」',
  45: '幽影蝙蝠白天看不見東西，只能在夜裡飛行，靠著聲音辨別方向。牠的耳朵非常靈敏，能聽見最細微的聲響——包括學生們在夜裡小聲背單字的聲音。牠把聽到的每一個單字都牢牢記住，在每個月圓之夜飛遍學院，在每扇窗外輕聲複誦一遍。據說只要聽見牠的聲音，那些單字就再也不會忘記。',
  46: '暗黑幼龍一出生就被族人拋棄，因為牠的鱗片是不祥的黑色。牠在洞穴裡獨自長大，學會用憤怒保護自己，對每個靠近的人噴火。只有一位老教師不怕牠，每天在洞口放一本書和一塊麵包，然後安靜地離開。一年後，幼龍終於走出了洞穴，用沙啞的聲音說出牠學會的第一句話：「Thank you... teacher.」',
  47: '深淵巨獸來自世界的最底層，那裡沒有光，也沒有聲音。牠的眼睛看過世間所有的恐懼，因此被稱為恐懼之王。然而牠其實一直在吞噬人們的惡夢，好讓他們能安心入睡。沒有人知道牠的付出，直到一個孩子在夢中對牠說：「You ate my nightmare. Thank you.」那是千年來，第一個對牠道謝的人。',
  48: '暗月祭司在月蝕之夜出生，被預言會為世界帶來災厄。她從小被關在高塔裡，唯一的朋友是窗外的月亮。她每晚都對月亮說話，用從書中自學的英文，一句一句地練習。當月蝕再次來臨，她沒有帶來災厄，而是用溫柔的歌聲安撫了恐慌的人們。原來，命運從來不是別人說了算。',
  49: '月華九尾狐是月亮的守護者，每一條尾巴都承載著一個被遺忘的故事。千年來，她收集人們在月下許下的願望，卻從來不敢為自己許一個願。直到某個滿月之夜，一個學生問她：「What is your wish?」她愣了好久，才輕聲說：「I wish to have a friend.」那一夜，月光特別溫柔，九條尾巴同時亮了起來——她的願望，實現了。',
  50: '深淵龍神是黑暗的盡頭，也是光明的起點。傳說他曾吞噬整片天空，讓世界陷入永夜。但很少人知道，他是為了將一顆即將墜落的星星藏在黑暗中保護，才不得不這麼做。那顆星星，就是星語魔法學院的起源。如今他沉默地守護在學院底下，只有在學生們最需要勇氣的時候，才會低聲說：「Darkness is where stars are born.」'
};
/*@VOCAB_SKILLS*/
var VOCAB_SKILLS = {
  火焰小精靈: ['數字記憶', [['重來', 1]], 1],        赤焰狐狸: ['狐火一閃', [['提示', 1]], 1],
  火焰騎士: ['烈焰護衛', [['護盾', 1]], 2],          烈焰法師: ['烈焰衝刺', [['雙倍', 1]], 1],
  火羽鳥: ['火羽報時', [['延時', 3]], 2],            赤焰幼龍: ['龍息加速', [['雙倍', 1]], 2],
  火山巨獸: ['熔岩壁壘', [['護盾', 2]], 1],          太陽祭司: ['日光復甦', [['復原', 1]], 2],
  星火鳳凰: ['浴火重生', [['保連', 1], ['復原', 1]], 1], 赤焰龍神: ['龍神怒焰', [['雙倍', 2]], 1],
  水滴精靈: ['黏液回復', [['復原', 1]], 1],          冰晶狐狸: ['冰霜保護', [['護盾', 1]], 1],
  水晶騎士: ['盾擊', [['延時', 5]], 2],              冰霜法師: ['寒霜咒', [['提示', 1]], 2],
  海洋水母: ['水母觸鬚', [['補字', 1]], 2],          冰晶幼龍: ['冰晶低語', [['重播', 1], ['提示', 1]], 1],
  深海巨獸: ['深海壁壘', [['護盾', 2]], 1],          月海祭司: ['閃耀回聲', [['重播', 1]], 3],
  冰雪女王: ['冰封時光', [['延時', 8]], 2],          海洋龍神: ['潮汐護盾', [['護盾', 3]], 1],
  森林小鹿: ['林間回復', [['補字', 1]], 1],          花語仙子: ['自然回聲', [['重播', 1], ['延時', 3]], 2],
  森林騎士: ['指揮號令', [['延時', 3]], 1],          自然法師: ['綠葉提示', [['提示', 1]], 2],
  蘑菇精靈: ['孢子撒播', [['保連', 1]], 1],          翡翠幼龍: ['翡翠爪擊', [['提示', 2]], 1],
  古木巨獸: ['古木庇護', [['護盾', 2]], 1],          森林祭司: ['森林低語', [['例句', 1]], 2],
  世界樹守護者: ['生命之樹', [['復原', 2], ['保連', 1]], 1], 翡翠龍神: ['翡翠智慧', [['提示', 2], ['補字', 1]], 1],
  星光精靈: ['星光指引', [['提示', 1]], 1],          星光兔: ['翻書', [['例句', 1]], 2],
  聖光騎士: ['聖光盾', [['護盾', 1]], 2],            星語法師: ['咒語回想', [['重播', 1]], 2],
  星塵貓頭鷹: ['博學之眼', [['雙倍', 1]], 1],        光明幼龍: ['光明衝刺', [['雙倍', 1]], 2],
  光之巨獸: ['光之守護', [['保連', 2]], 1],          星辰祭司: ['學者筆記', [['例句', 1]], 2],
  星月獨角獸: ['探險地圖', [['主題', 1]], 2],        星辰龍神: ['星辰庇佑', [['保連', 2], ['雙倍', 1]], 1],
  暗影小貓: ['敏捷閃避', [['護盾', 1]], 1],          幻影狐狸: ['幻影迷蹤', [['重來', 1]], 1],
  暗夜騎士: ['夜幕壁壘', [['護盾', 1]], 2],          暗月法師: ['月影咒', [['延時', 3]], 2],
  幽影蝙蝠: ['超音波', [['重播', 1]], 2],            暗黑幼龍: ['暗影爪擊', [['提示', 1]], 2],
  深淵巨獸: ['深淵吞噬', [['雙倍', 1]], 2],          暗月祭司: ['月光回溯', [['復原', 1]], 2],
  月華九尾狐: ['迷霧提示', [['提示', 2]], 1],        深淵龍神: ['深淵契約', [['重來', 2], ['雙倍', 1]], 1],
  白貓星寵: ['貓咪直覺', [['重播', 1]], 2]
};
/*@ZODIAC_TABLE*/
/* 十二星座（星座族）：星座召喚限定，全部 SSR；正方大頭照為 assets/cg/zodiac-XX-avatar.png */
var ZODIAC_TABLE = [
  /* zh, en, job, face, el, rar, word, sentence, story */
  ['白羊座', 'Aries', '騎士', '♈', 'fire', 'SR', 'brave', 'Aries the brave knight charges forward!', '白羊星靈是十二星座裡最先舉劍的勇士。他相信答案永遠在前方，所以從不回頭。她常對學生說：「Say it loudly! Brave words travel far.」'],
  ['金牛座', 'Taurus', '守護者', '♉', 'wood', 'R', 'strong', 'Taurus stands strong like a mountain.', '金牛星靈的腳步很慢，但從不後退。他把每一個學過的單字都當作一顆種子，耐心澆水，直到它長成大樹。「Slow is fine. Strong is better.」'],
  ['雙子座', 'Gemini', '刺客', '♊', 'light', 'SR', 'twins', 'The Gemini twins share every secret.', '雙子星靈總是成雙出現——一個負責提問，一個負責回答。他們最愛的遊戲是接龍：你說一個英文單字，他們就還你兩個。'],
  ['巨蟹座', 'Cancer', '祭司', '♋', 'water', 'N', 'care', 'Cancer cares for every friend.', '巨蟹星靈把家背在殼上，也把每個朋友放在心上。誰念錯了單字，她總是第一個遞上小抄：「It\'s okay. Try again. I\'m here.」'],
  ['獅子座', 'Leo', '守護者', '♌', 'fire', 'SSR', 'courage', 'Leo the lion king has a brave heart.', '獅子星靈的鬃毛是星星織成的。他不怒吼的時候，其實很溫柔——他說真正的勇氣，是敢在全班面前開口說第一句英文。'],
  ['處女座', 'Virgo', '學者', '♍', 'wood', 'N', 'kind', 'Virgo keeps every promise, big or small.', '處女星靈有一本寫滿筆記的魔法書，每一頁都整整齊齊。她相信把小事做好，就是最大的魔法。「One word a day keeps the doubt away.」'],
  ['天秤座', 'Libra', '祭司', '♎', 'light', 'N', 'balance', 'Libra keeps the world in balance.', '天秤星靈的兩個盤子裡，一邊放努力，一邊放休息。她總是提醒大家：學習要公平對待自己，累了就停下來看看星星。'],
  ['天蠍座', 'Scorpio', '刺客', '♏', 'water', 'SSR', 'mystery', 'Scorpio guards the deepest secret.', '天蠍星靈住在最深的星海裡，守著一個沒人知道的秘密。有人猜那是寶藏，有人說是咒語——只有堅持學完一本單字書的人，他才會悄悄透露一個音節。'],
  ['射手座', 'Sagittarius', '弓箭手', '♐', 'fire', 'R', 'aim', 'Sagittarius aims for the farthest star.', '射手星靈的箭永遠射向最遠的那顆星。他說單字就像箭靶——瞄準了，一天射一支，總有一天會射中。「Aim high! Your words will fly far.」'],
  ['摩羯座', 'Capricorn', '守護者', '♑', 'wood', 'R', 'climb', 'Capricorn climbs higher every day.', '摩羯星靈是十二星座裡最會爬山的一位。別人坐飛毯，他偏要走樓梯——因為每一階都是他自己站過的地方。「Step by step. That is my magic.」'],
  ['水瓶座', 'Aquarius', '元素使', '♒', 'light', 'SSR', 'future', 'Aquarius pours out dreams of the future.', '水瓶星靈的瓶子裡裝的不是水，是還沒發生的明天。她把星光倒進每個孩子的夢裡，輕聲說：「The future is yours to write.」'],
  ['雙魚座', 'Pisces', '祭司', '♓', 'water', 'SR', 'dream', 'Pisces swims through a sea of dreams.', '雙魚星靈是兩條銜著彼此尾巴的小魚，在夢的海裡繞著圈圈游泳。睡不著的晚上，數數他們游過的波浪，就能夢見整片英語的星空。']
];
/*@ZSIDE_TABLE*/
/* 星座眷屬（星座族）：星座召喚限定的配角卡 16 張（N×6／R×5／SR×5），立繪 assets/cg/zside-NN-n/r/sr.png */
var ZSIDE_TABLE = [
  ['白羊侍童', 'Aries Squire', '侍從', '♈', 'fire', 'N', 'brave', 'The brave squire protects his king.', '白羊星靈的小侍童，木劍雖然是玩具，守護主人的心可是真的。他每天揮劍一百次，夢想有一天能為國王擋下所有流星。「A brave heart makes a real knight.」'],
  ['金牛牧者', 'Taurus Shepherd', '牧者', '♉', 'wood', 'R', 'gentle', 'The gentle shepherd guides the little stars.', '金牛星靈的牧羊小姑娘，牧杖一揮，迷路的小星星就會乖乖排好隊回家。她說溫柔不是軟弱——是讓別人願意跟著你走的力量。「Be gentle, and the stars will follow.」'],
  ['雙子星靈', 'Gemini Sprites', '精靈', '♊', 'light', 'SR', 'together', 'The twins always work together.', '雙子星靈座下的一對小精靈，一個記得昨天、一個看得見明天。兩人手牽手的時候，就能把「想說的話」變成星光送出去。「Two hearts are brighter together.」'],
  ['巨蟹廚娘', 'Cancer Cook', '廚師', '♋', 'water', 'N', 'cook', 'The little cook makes warm soup for everyone.', '巨蟹星靈家的小廚娘，戴著螃蟹帽、拿著比臉還大的湯勺。她的海鮮濃湯有一種魔力——喝一口，就想家了。「Warm soup, warm heart.」'],
  ['獅子侍從', 'Leo Page', '侍從', '♌', 'fire', 'R', 'proud', 'The proud page dreams of being a knight.', '獅子星靈的小侍從，頭上那頂黃銅皇冠是他用零用錢買的。他逢人就說：「有一天，我會戴上真正的王冠！」夢想很大，勇氣更大。「Dream big, little lion.」'],
  ['處女書記', 'Virgo Scribe', '書記', '♍', 'wood', 'N', 'write', 'The scribe writes down every shining word.', '處女星靈的小書記，眼鏡比臉大、羽毛筆永遠懸在半空。她把每個學過的英文單字都抄在星星冊裡，說是「替天空做筆記」。「Write it down, and it becomes yours.」'],
  ['天秤審判者', 'Libra Judge', '審判者', '♎', 'light', 'SR', 'fair', 'A fair judge listens to both sides.', '天秤星靈的小審判者，手上那架金天秤能量出「誠實的重量」。她蒙著眼，因為真正的公平不需要看外表。「Fairness sees with the heart.」'],
  ['天蠍學徒', 'Scorpio Trainee', '學徒', '♏', 'water', 'R', 'quiet', 'The quiet apprentice hides in the shadows.', '天蠍星靈的小學徒，斗篷永遠只穿一半——另一半還要留著長大。他的小蠍尾還不會螫人，只會在緊張的時候捲起來。「Quiet steps, sharp dreams.」'],
  ['射手弓士', 'Sagittarius Archer', '弓士', '♐', 'fire', 'SR', 'aim', 'The young archer aims at the brightest star.', '射手星靈的見習弓士，練習弓上的星星是師父幫他綁的。他說瞄準的時候要想著最遠的目標——就算射不中，箭也會飛得很高。「Aim for the farthest star.」'],
  ['摩羯登山者', 'Capricorn Climber', '登山者', '♑', 'wood', 'N', 'climb', 'The climber climbs higher step by step.', '摩羯星靈的小登山者，背包裡永遠有繩索和乾糧。他不羨慕會飛的人——因為山頂上的星星，只有爬上去的人才看得見。「Climb slowly, see more.」'],
  ['水瓶侍女', 'Aquarius Maiden', '侍女', '♒', 'light', 'R', 'pour', 'She pours starlight water into the river of dreams.', '水瓶星靈的小侍女，銀瓶裡裝的是會發光的星水。她每天把它倒進夢之河，說每一滴水最後都會變成某個孩子的願望。「Pour a little light every day.」'],
  ['雙魚夢者', 'Pisces Dreamer', '祭司', '♓', 'water', 'SR', 'dream', 'The dreamer dreams of swimming with the fish.', '雙魚星靈的小夢者，抱著枕頭也能睡著、走著路也會做夢。她的泡泡裡裝著整片星海——戳破一個，就會掉出一個新的英文單字。「Dreams are stars you can hold.」'],
  ['蛇夫星使', 'Ophiuchus Herald', '星使', '⛎', 'dark', 'SR', 'heal', 'The snake charmer can heal with starlight.', '傳說中的第十三星座——蛇夫座的星使。纏在他手臂上的金蛇不咬人，只會把傷口裡的壞運氣吸走。他說治療別人之前，要先學會治療自己。「Heal others, heal yourself.」'],
  ['星塵小狐', 'Stardust Fox', '星獸', '✦', 'light', 'N', 'sparkle', "The little fox's fur sparkles like the night sky.", '在星塵裡出生的小狐狸，尾巴一甩就掉出一把星星。牠最喜歡跟在背單字的孩子身後——據說被牠的尾巴掃到，單字就再也忘不掉。「Sparkle follows you home.」'],
  ['星宮燈使', 'Palace Lantern', '守門人', '✦', 'light', 'R', 'shine', 'Her lantern shines to guide lost travelers.', '十二星宮門口的守門小精靈，提著星盤形的燈籠替迷路的人引路。燈火往哪邊傾斜，好運就往哪邊走。「A small light can guide a long way.」'],
  ['星岩小怪', 'Star Golem', '魔像', '✦', 'wood', 'N', 'solid', 'The little golem is solid as a mountain.', '星宮後山的石頭小怪，身上的裂縫透出星座的光。他跑得慢、想得慢，但一旦答應了事情，就比山上的石頭還可靠。「Slow but solid.」']
];
/*@NEWYEAR_TABLE*/
/* 2027 星願新年：原生 SSR 人族，主動全盤轉珠 CD 10→6；五星啟元套裝全隊攻擊 ×1.25。 */
var NEWYEAR_TABLE = [
  /* zh, en, job, face, el, 技能名, word, sentence, story */
  ['燦焰星使・雷恩', 'Rain, New Year Flame Envoy', '魔法師', '🎆', 'fire', '新年焰火', 'celebrate', 'We celebrate the new year with red fireworks.', '除夕夜，他站在學院廣場正中央，法杖一舉，整片夜空就綻開赤紅色的煙火。他說每一朵煙火都是一個新年願望，而最亮的那一朵，要留給今年最努力的學習者。「Happy New Year! Make a wish and say it out loud!」'],
  ['冰華舞姬・艾琳', 'Eileen, Frost Blossom Dancer', '舞者', '❄️', 'water', '冰華星舞', 'wish', 'She dances and makes a wish for everyone.', '新年第一場雪落下時，她會拿著冰晶摺扇在噴泉旁起舞。每轉一圈，就有一片雪花帶著祝福飛向遠方。聽說在她跳舞時說出一句英文願望，那句話就會被雪花記住整整一年。「I wish you joy in every snowflake.」'],
  ['祈願星使・洛恩', 'Lorne, Wishing Star Envoy', '祭司', '🏮', 'wood', '萬木新生', 'grow', 'Little seeds grow into a bright new year.', '他提著一盞裝著新芽的金色燈籠，在新年夜裡巡守學院的花園。燈籠裡的小芽每聽到一個新單字，就會長出一片葉子。他總是溫柔地說：「Every new word helps a seed grow.」'],
  ['星曆守護者・奧瑞斯', 'Auris, Calendar Guardian', '時空法師', '⏳', 'light', '星曆重啟', 'begin', 'A new year begins with the first light.', '他掌管著學院大鐘與時之沙漏，負責在新年的第一道曙光落下時敲響鐘聲。他相信時間最公平——每個人都有同樣的 365 天，差別只在你用來學會了什麼。「Today is a new beginning.」'],
  ['午夜星姬・露娜', 'Luna, Midnight Star Princess', '魔法師', '🌙', 'dark', '午夜星宴', 'dream', 'Under the moon, every dream can come true.', '跨年夜的月亮最圓的時候，她會從湖畔城堡走出來，把紫色的星光撒進每個孩子的夢裡。她說新年的第一個夢最重要，所以要用英文把它說出來，夢才找得到回家的路。「Dream big this year, little star.」']
];
/*@NEWYEAR_LEADS*/
var NEWYEAR_LEADS = {
  fire: { name:'焰火盛典', desc:'人族攻擊力 ×2.5，生命力 ×1.3', race:'人族', mult:2.5, hp:1.3 },
  water: { name:'霜雪祝福', desc:'人族攻擊力 ×2.5，回復力 ×1.5', race:'人族', mult:2.5, rec:1.5 },
  wood: { name:'新年祈願', desc:'人族攻擊力 ×2.5，受到傷害減少 15%', race:'人族', mult:2.5, reduction:.15 },
  light: { name:'新紀元祝福', desc:'人族攻擊力 ×2.5，轉珠時間延長 3 秒', race:'人族', mult:2.5, time:3 },
  dark: { name:'午夜星辰', desc:'人族攻擊力 ×2.5，達成 6 Combo 時人族攻擊力額外 ×1.2', race:'人族', mult:2.5, comboMin:6, comboMult:1.2 }
};
/*@NEWYEAR_COMPANION_ART*/
/* Uploaded New Year companion artwork: existing N→R growth and default skills. */
var NEWYEAR_COMPANION_ART = [
  ['星火小熊貓', 'Sparkler Red Panda', 'fire', '獸族', '法師', '🦝', 'ny-red-panda', 'panda'],
  ['迎春火羽鳥', 'New Year Firebird', 'fire', '幻獸族', '法師', '🐤', 'ny-firebird', 'bird'],
  ['迎春小獅', 'New Year Lion Cub', 'fire', '獸族', '守護者', '🦁', 'ny-lion-cub', 'lion'],
  ['福運小錦鯉', 'Lucky New Year Koi', 'water', '幻獸族', '祭司', '🐟', 'ny-lucky-koi', 'fish'],
  ['冰雪小企鵝', 'Snow Festival Penguin', 'water', '獸族', '法師', '🐧', 'ny-snow-penguin', 'penguin'],
  ['柔雪小海豹', 'Snow Festival Seal', 'water', '獸族', '祭司', '🦭', 'ny-snow-seal', 'seal']
];
/*@WB_CARD_TABLE*/
var WB_CARD_TABLE = [
  /* id, 代號, zh, en, 屬性, 種族, 職業, face, 技能名, word, sentence */
  [901, 'fire', '焚天龍皇・伊格尼斯', 'Ignis, Blazing Dragon Emperor', 'fire', '龍族', '龍皇', '🔥', '焚天龍炎', 'blaze', 'The dragon breathes a great blaze of fire.'],
  [902, 'water', '深海神龍・利維亞', 'Livia, Abyssal Sea Dragon', 'water', '龍族', '龍皇', '🌊', '深海潮嘯', 'ocean', 'The sea dragon sleeps deep in the ocean.'],
  [903, 'wood', '森羅古神・蓋亞', 'Gaia, Ancient Forest God', 'wood', '元素族', '古神', '🌿', '森羅萬象', 'ancient', 'The ancient forest is full of life.'],
  [904, 'light', '聖日神獸・赫利歐斯', 'Helios, Holy Sun Beast', 'light', '神族', '神獸', '☀️', '聖日審判', 'shine', 'The sun will always shine on us.'],
  [905, 'dark', '星蝕龍皇・阿斯特洛斯', 'Astraeus, Eclipse Dragon Emperor', 'dark', '龍族', '龍皇', '🌑', '星蝕之影', 'shadow', 'A dark shadow covers the moon.'],
  [906, 'five', '五行元素帝王', 'Emperor of the Five Elements', 'light', '元素族', '帝王', '🌈', '五行共鳴', 'element', 'Fire and water are two different elements.'],
  [907, 'chaos', '混沌星神・創世之龍', 'Chaos, Dragon of Creation', 'dark', '神族', '星神', '🌌', '創世星界', 'galaxy', 'Our planet is in a very big galaxy.']
];
/*@STORY_MECH*/
/* 主線的盤面機關（只有「困難」以上，新手、普通完全不變）。產生方式見 cardgame-orbs.js 的 stageMech。
   每章一個陣列，一格是一關：
     s    開場與定期新增的障礙：ice 冰凍、lock 鎖鏈、stone 石化、vine 藤蔓的格數；seal 寫形狀（1、row、col、2x2、cross、3x3）
     k    怪物技能（每一波由最強的那隻輪流帶一種；頭目最多帶兩種）
     b    開場有幾顆炸彈，而且一次消 4 顆以上會做出特殊珠
     hp   這一關的耐久上限（不填就照難度）
     boss 最後一關的魔王：每個階段 { n 名稱, w 護盾, k 技能, o 進場時放一次的技能, el 屬性護盾要消的珠 }；困難、地獄用第一和最後一個階段，夢魘以上全部用
   把某一格改成 null，那一關就恢復成沒有機關。 */
var STORY_MECH = {
  cave: [{ s: { ice: 2 }, hp: 1 }, { s: { ice: 3 }, hp: 1 }, { s: { ice: 2 }, k: ['ice'], hp: 1 }, { s: { ice: 3 }, k: ['ice'] }, { s: { ice: 4 }, k: ['ice'], b: 1 },
    { s: { ice: 3 }, b: 1, boss: [{ n: '第一階段・冰封', w: 'combo', k: ['ice'] }, { n: '第二階段・寒潮', w: 'el', el: 'fire', k: ['ice'], o: 'ice' }, { n: '最終階段・猛獁怒吼', w: 'aoe', k: ['ice', 'time'], o: 'ice' }] }],
  volcano: [{ s: { stone: 1 }, b: 2, hp: 1 }, { s: { stone: 2 }, b: 1, hp: 1 }, { s: { stone: 1 }, k: ['stone'], b: 1 }, { s: { stone: 2 }, k: ['stone'], b: 1 }, { s: { stone: 2 }, k: ['stone', 'time'], b: 1 },
    { s: { stone: 2 }, b: 1, boss: [{ n: '第一階段・熔岩外殼', w: 'bomb', k: ['stone'] }, { n: '第二階段・烈焰', w: 'el', el: 'water', k: ['stone'], o: 'stone' }, { n: '最終階段・噴發', w: 'combo', k: ['stone', 'time'], o: 'stone' }] }],
  valley: [{ k: ['fog'] }, { k: ['fog'], b: 1 }, { k: ['curse'], b: 1 }, { k: ['fog', 'curse'], b: 1 }, { s: { stone: 1 }, k: ['curse'], b: 1 }, { k: ['curse', 'fog'], b: 1 },
    { b: 1, boss: [{ n: '第一階段・月影', w: 'el', el: 'light', k: ['fog'] }, { n: '第二階段・咒印', w: 'combo', k: ['curse'], o: 'fog' }, { n: '最終階段・暗月', w: 'five', k: ['curse', 'fog'], o: 'curse' }] }],
  sky: [{ s: { lock: 2 }, hp: 1 }, { s: { lock: 3 }, b: 1 }, { s: { seal: 'row' }, b: 1, hp: 1 }, { s: { seal: 'col' }, k: ['lock'], b: 1 }, { s: { lock: 2 }, k: ['lock'], b: 1 }, { s: { seal: '2x2' }, k: ['lock'], b: 1 }, { s: { lock: 2 }, k: ['seal', 'lock'], b: 1 },
    { s: { lock: 2 }, b: 1, boss: [{ n: '第一階段・聖城之鎖', w: 'combo', k: ['lock'] }, { n: '第二階段・聖印', w: 'seal', k: ['seal'], o: 'seal' }, { n: '最終階段・女王威光', w: 'el', el: 'dark', k: ['lock', 'shield'], o: 'lock' }] }],
  mage: [{ s: { seal: 'row' }, b: 1 }, { s: { seal: '2x2' }, b: 1, hp: 1 }, { s: { seal: 'col' }, k: ['time'], b: 1 }, { s: { seal: 'cross' }, b: 1, hp: 1 }, { s: { lock: 2 }, k: ['seal'], b: 1 }, { s: { seal: '2x2' }, k: ['shield', 'time'], b: 1 }, { s: { seal: 'row' }, k: ['seal', 'fog'], b: 1 },
    { s: { seal: '2x2' }, b: 1, boss: [{ n: '第一階段・魔法陣', w: 'seal', k: ['seal'] }, { n: '第二階段・魔力爆發', w: 'bomb', k: ['lock'], o: 'seal' }, { n: '最終階段・星辰魔導', w: 'five', k: ['seal', 'time'], o: 'seal' }] }],
  dragon: [{ s: { vine: 1 }, hp: 1, b: 1 }, { s: { vine: 2 }, b: 1 }, { s: { stone: 2 }, k: ['vine'], b: 1 }, { k: ['poison'], b: 1 }, { s: { vine: 1 }, k: ['poison'], b: 1 }, { s: { stone: 1 }, k: ['vine', 'shield'], b: 1 }, { s: { lock: 2 }, k: ['stone'], b: 1 }, { s: { vine: 2 }, k: ['heal', 'stone'], b: 1 }, { s: { stone: 2 }, k: ['poison', 'vine'], b: 1 },
    { s: { vine: 2 }, b: 1, boss: [{ n: '第一階段・龍鱗', w: 'bomb', k: ['stone'] }, { n: '第二階段・龍息', w: 'aoe', k: ['poison'], o: 'vine' }, { n: '最終階段・遠古龍威', w: 'combo', k: ['vine', 'poison'], o: 'stone' }] }],
  chaos: [{ k: ['fog', 'poison'], b: 1 }, { s: { ice: 2 }, k: ['curse'], b: 1 }, { s: { lock: 2 }, k: ['fog'], b: 1 }, { s: { seal: 'row' }, k: ['curse'], b: 1 }, { s: { stone: 2 }, k: ['time', 'fog'], b: 1 }, { s: { ice: 2 }, k: ['ice', 'curse'], b: 1 }, { s: { seal: '2x2' }, k: ['poison'], b: 1 }, { s: { lock: 2 }, k: ['curse', 'shield'], b: 1 }, { s: { ice: 2, stone: 1 }, k: ['fog', 'curse'], b: 1 },
    { s: { ice: 2 }, b: 2, boss: [{ n: '第一階段・混沌', w: 'el', el: 'light', k: ['fog'] }, { n: '第二階段・裂界', w: 'bomb', k: ['curse'], o: 'ice' }, { n: '最終階段・星龍降臨', w: 'combo', k: ['curse', 'fog'], o: 'fog' }] }],
  ruins: [{ s: { vine: 2 }, k: ['vine'], b: 1 }, { s: { vine: 2, stone: 1 }, k: ['vine'], b: 1 }, { s: { stone: 2 }, k: ['stone', 'poison'], b: 1 }, { s: { lock: 2 }, k: ['stone'], b: 1 }, { s: { seal: 'cross' }, k: ['vine'], b: 1 }, { s: { stone: 2 }, k: ['shield', 'vine'], b: 1 },
    { s: { vine: 2 }, b: 1, boss: [{ n: '第一階段・翡翠鱗甲', w: 'bomb', k: ['vine'] }, { n: '第二階段・古林', w: 'aoe', k: ['stone'], o: 'vine' }, { n: '最終階段・古龍覺醒', w: 'el', el: 'fire', k: ['vine', 'stone'], o: 'stone' }] }],
  temple: [{ s: { lock: 2 }, k: ['lock'], b: 1 }, { s: { seal: 'row' }, k: ['lock'], b: 1 }, { s: { lock: 2 }, k: ['heal', 'seal'], b: 1 }, { s: { seal: '2x2' }, k: ['shield'], b: 1 }, { s: { lock: 2, ice: 1 }, k: ['time', 'lock'], b: 1 }, { s: { seal: 'cross' }, k: ['curse', 'lock'], b: 1 },
    { s: { lock: 2 }, b: 1, boss: [{ n: '第一階段・神殿結界', w: 'seal', k: ['seal'] }, { n: '第二階段・審判', w: 'combo', k: ['lock'], o: 'lock' }, { n: '最終階段・神光', w: 'five', k: ['seal', 'lock'], o: 'seal' }] }],
  abyss: [{ k: ['curse', 'poison'], b: 1 }, { s: { stone: 2 }, k: ['fog', 'curse'], b: 1 }, { s: { lock: 2 }, k: ['curse'], b: 1 }, { s: { stone: 2 }, k: ['stone', 'poison'], b: 1 }, { s: { seal: '2x2' }, k: ['fog', 'poison'], b: 1 }, { s: { lock: 2 }, k: ['curse', 'seal'], b: 1 }, { s: { ice: 2, lock: 1 }, k: ['curse', 'time'], b: 1 },
    { s: { stone: 2 }, b: 2, boss: [{ n: '第一階段・深淵', w: 'el', el: 'light', k: ['poison'] }, { n: '第二階段・沉眠破碎', w: 'aoe', k: ['curse'], o: 'poison' }, { n: '最終階段・星龍怒焰', w: 'bomb', k: ['curse', 'poison'], o: 'stone' }] }],
  sanctum: [{ s: { ice: 2 }, k: ['ice', 'lock'], b: 1 }, { s: { lock: 2 }, k: ['seal'], b: 1 }, { s: { seal: 'cross' }, k: ['fog'], b: 1 }, { s: { stone: 2, vine: 1 }, k: ['poison', 'vine'], b: 1 }, { s: { ice: 2, lock: 1 }, k: ['time', 'ice'], b: 1 }, { s: { seal: '2x2' }, k: ['curse', 'shield'], b: 1 }, { s: { lock: 2 }, k: ['heal', 'seal'], b: 1 }, { s: { ice: 2, stone: 1 }, k: ['curse', 'fog'], b: 1 },
    { s: { seal: '2x2' }, b: 2, boss: [{ n: '第一階段・星界結界', w: 'seal', k: ['ice'] }, { n: '第二階段・星塵洗禮', w: 'bomb', k: ['seal'], o: 'lock' }, { n: '最終階段・終極星神', w: 'five', k: ['curse', 'ice'], o: 'ice' }] }]
};
/*@MECH_TIER*/
/* 各難度的機關強度（鍵是難度編號：2 困難、3 地獄、4 夢魘、5 星空傳說；沒有寫的難度就沒有機關）。操作時間用原本的 BCFG.diffTime。
   x 格數倍率、hp 耐久上限、all 盤面障礙總上限、orbs 特殊珠上限、every 每幾回合補一次障礙、cd 怪物技能間隔、p 技能成功率、
   cut 護盾還在時的傷害倍率（不會完全打不到）、combo Combo 護盾要幾組、need 封印與爆炸護盾要累計幾次、ph 魔王最多幾個階段 */
var MECH_TIER = {
  2: { x: 1, hp: 2, all: 6, orbs: 5, every: 5, cd: 4, p: .8, cut: .6, combo: 3, need: 2, ph: 2 },
  3: { x: 1.25, hp: 2, all: 7, orbs: 5, every: 4, cd: 4, p: .9, cut: .5, combo: 3, need: 2, ph: 2 },
  4: { x: 1.5, hp: 3, all: 9, orbs: 5, every: 4, cd: 3, p: 1, cut: .45, combo: 4, need: 3, ph: 3 },
  5: { x: 1.75, hp: 3, all: 10, orbs: 6, every: 3, cd: 3, p: 1, cut: .4, combo: 4, need: 3, ph: 3 }
};
/*@CARD_UNSEAL*/
/* 解封效果：加在角色原本的主動技能上，只有盤面有機關時才發動，原本的效果與數值不變。
   k 種類（說明見 cardgame-orbs.js 的 UNSEAL）、n 最多幾格、hp 每格少幾層、p 成功機率（不填就是一定成功）。每一種都有 N 卡。 */
var CARD_UNSEAL = {
  火焰小精靈: { k: 'ice', n: 3, hp: 2 }, 烈焰法師: { k: 'ice', n: 3, hp: 2 },
  星岩小怪: { k: 'lock', n: 3, hp: 2 }, 森林騎士: { k: 'lock', n: 3, hp: 2 },
  水滴精靈: { k: 'pure' }, 花語仙子: { k: 'pure' },
  星光精靈: { k: 'fog' }, 星宮燈使: { k: 'fog' },
  赤焰狐狸: { k: 'bomb', n: 1 }, 火山巨獸: { k: 'bomb', n: 1 },
  幻影狐狸: { k: 'shuffle' }, 星塵小狐: { k: 'shuffle' },
  森林小鹿: { k: 'all', hp: 1 }, 深海巨獸: { k: 'all', hp: 1 }
};
/*@CARD_SKILLS*/
var CARD_SKILLS = {
  /* ── 火系 ── */
  火焰小精靈: { name: '火苗轉化', desc: '將 5 顆水珠轉為火珠', fx: { from: 'water', fromN: 5 } },
  赤焰狐狸: { name: '狐火突襲', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  火焰騎士: { name: '炎騎突擊', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  烈焰法師: { name: '烈焰詠唱', desc: '將所有水珠轉為火珠', fx: { from: 'water' } },
  火羽鳥: { name: '火羽疾風', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } },
  赤焰幼龍: { name: '龍息噴射', desc: '對最前方敵人造成自身攻擊 2.5 倍傷害', fx: { dmg: 2.5 } },
  火山巨獸: { name: '熔岩咆哮', desc: '敵人攻擊延遲 1 回合', fx: { delay: 1 } },
  太陽祭司: { name: '日光復甦', desc: '恢復隊伍最大生命值的 30%', fx: { healPct: .3 } },
  星火鳳凰: { name: '浴火重生', desc: '將 6 顆暗珠轉為火珠，並恢復 20% 生命值', fx: { from: 'dark', fromN: 6, healPct: .2 } },
  赤焰龍神: { name: '龍神怒焰', desc: '對全體敵人造成自身攻擊 4 倍傷害', fx: { dmg: 4, aoe: 1 } },
  /* ── 水系 ── */
  水滴精靈: { name: '水滴轉化', desc: '將 5 顆火珠轉為水珠', fx: { from: 'fire', fromN: 5 } },
  冰晶狐狸: { name: '冰霜突襲', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  水晶騎士: { name: '聖光突擊', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  冰霜法師: { name: '冰晶風暴', desc: '將所有火珠轉為水珠', fx: { from: 'fire' } },
  海洋水母: { name: '洋流觀測', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } },
  冰晶幼龍: { name: '冰牙撕咬', desc: '對最前方敵人造成自身攻擊 2.5 倍傷害', fx: { dmg: 2.5 } },
  深海巨獸: { name: '深海咆哮', desc: '敵人攻擊延遲 2 回合', fx: { delay: 2 } },
  月海祭司: { name: '月海治癒', desc: '恢復隊伍最大生命值的 30%，並將 2 顆珠轉為回復珠', fx: { healPct: .3, healOrbs: 2 } },
  冰雪女王: { name: '冰封世界', desc: '敵人攻擊延遲 1 回合，並將 6 顆非水珠轉為水珠', fx: { delay: 1, orbs: 6 } },
  海洋龍神: { name: '海嘯龍吟', desc: '對全體敵人造成自身攻擊 4 倍傷害', fx: { dmg: 4, aoe: 1 } },
  /* ── 木系 ── */
  森林小鹿: { name: '林間跳躍', desc: '將 4 顆珠轉為回復珠', fx: { healOrbs: 4 } },
  花語仙子: { name: '花語祝福', desc: '恢復 25% 生命值，並將 2 顆珠轉為回復珠', fx: { healPct: .25, healOrbs: 2 } },
  森林騎士: { name: '森刃突擊', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  自然法師: { name: '自然之怒', desc: '將所有水珠轉為木珠', fx: { from: 'water' } },
  蘑菇精靈: { name: '孢子幻境', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } },
  翡翠幼龍: { name: '翡翠爪擊', desc: '對最前方敵人造成自身攻擊 2.5 倍傷害', fx: { dmg: 2.5 } },
  古木巨獸: { name: '古木咆哮', desc: '敵人攻擊延遲 1 回合', fx: { delay: 1 } },
  森林祭司: { name: '森林低語', desc: '恢復隊伍最大生命值的 30%', fx: { healPct: .3 } },
  世界樹守護者: { name: '生命之樹', desc: '恢復 40% 生命值，並將 3 顆珠轉為回復珠', fx: { healPct: .4, healOrbs: 3 } },
  翡翠龍神: { name: '蒼翠龍吟', desc: '對全體敵人造成自身攻擊 4 倍傷害', fx: { dmg: 4, aoe: 1 } },
  /* ── 光系 ── */
  星光精靈: { name: '星光轉化', desc: '將 5 顆暗珠轉為光珠', fx: { from: 'dark', fromN: 5 } },
  星光兔: { name: '月兔突襲', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  聖光騎士: { name: '聖光斬擊', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  星語法師: { name: '星語光輝', desc: '將所有暗珠轉為光珠', fx: { from: 'dark' } },
  星塵貓頭鷹: { name: '星空凝視', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } },
  光明幼龍: { name: '聖光爪擊', desc: '對最前方敵人造成自身攻擊 2.5 倍傷害', fx: { dmg: 2.5 } },
  光之巨獸: { name: '聖獸咆哮', desc: '敵人攻擊延遲 1 回合', fx: { delay: 1 } },
  星辰祭司: { name: '星光祈禱', desc: '恢復隊伍最大生命值的 30%', fx: { healPct: .3 } },
  星月獨角獸: { name: '星月奇蹟', desc: '解除異常狀態，並恢復 25% 生命值', fx: { cleanse: 1, healPct: .25 } },
  星辰龍神: { name: '星龍吐息', desc: '對全體敵人造成自身攻擊 4 倍傷害', fx: { dmg: 4, aoe: 1 } },
  /* ── 暗系 ── */
  暗影小貓: { name: '暗影突襲', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  幻影狐狸: { name: '幻影迷惑', desc: '敵人攻擊延遲 1 回合', fx: { delay: 1 } },
  暗夜騎士: { name: '夜幕突擊', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  暗月法師: { name: '月影魅惑', desc: '將所有光珠轉為暗珠', fx: { from: 'light' } },
  幽影蝙蝠: { name: '超音波擾', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } },
  暗黑幼龍: { name: '暗影爪擊', desc: '對最前方敵人造成自身攻擊 2.5 倍傷害', fx: { dmg: 2.5 } },
  深淵巨獸: { name: '深淵咆哮', desc: '敵人攻擊延遲 2 回合', fx: { delay: 2 } },
  暗月祭司: { name: '暗月治癒', desc: '恢復隊伍最大生命值的 30%', fx: { healPct: .3 } },
  月華九尾狐: { name: '九尾幻月', desc: '將所有光珠轉為暗珠，本回合自身攻擊 ×2', fx: { from: 'light', selfMult: 2 } },
  深淵龍神: { name: '深淵龍息', desc: '對全體敵人造成自身攻擊 4 倍傷害', fx: { dmg: 4, aoe: 1 } },
  /* ── 十二星座（全 SSR）── */
  白羊座: { name: '白羊衝鋒', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  金牛座: { name: '金牛守護', desc: '恢復隊伍最大生命值的 35%', fx: { healPct: .35 } },
  雙子座: { name: '雙子連擊', desc: '對最前方敵人造成自身攻擊 5 倍傷害', fx: { dmg: 5 } },
  巨蟹座: { name: '巨蟹包容', desc: '恢復 30% 生命值，並將 2 顆珠轉為回復珠', fx: { healPct: .3, healOrbs: 2 } },
  獅子座: { name: '王者咆哮', desc: '敵人攻擊延遲 1 回合，本回合自身攻擊 ×2', fx: { delay: 1, selfMult: 2 } },
  處女座: { name: '聖潔筆記', desc: '解除異常狀態，本回合延長轉珠時間 3 秒', fx: { cleanse: 1, time: 3 } },
  天秤座: { name: '天秤審判', desc: '本回合全隊攻擊 ×1.5', fx: { allMult: 1.5 } },
  天蠍座: { name: '毒蠍之尾', desc: '對最前方敵人造成自身攻擊 4 倍傷害', fx: { dmg: 4 } },
  射手座: { name: '流星一箭', desc: '對最前方敵人造成自身攻擊 3.5 倍傷害', fx: { dmg: 3.5 } },
  摩羯座: { name: '山羊毅力', desc: '本回合自身攻擊 ×2', fx: { selfMult: 2 } },
  水瓶座: { name: '未來之水', desc: '將所有暗珠轉為光珠，並將 3 顆珠轉為回復珠', fx: { from: 'dark', healOrbs: 3 } },
  雙魚座: { name: '夢境治癒', desc: '恢復隊伍最大生命值的 40%', fx: { healPct: .4 } },
  /* ── 星座眷屬 ── */
  白羊侍童: { name: '侍童之盾', desc: '恢復隊伍最大生命值的 20%', fx: { healPct: .2 } },
  金牛牧者: { name: '牧笛悠揚', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } },
  雙子星靈: { name: '雙星合鳴', desc: '將 5 顆暗珠轉為光珠', fx: { from: 'dark', fromN: 5 } },
  巨蟹廚娘: { name: '暖心濃湯', desc: '恢復 20% 生命值，並將 2 顆珠轉為回復珠', fx: { healPct: .2, healOrbs: 2 } },
  獅子侍從: { name: '侍從之誓', desc: '本回合自身攻擊 ×1.5', fx: { selfMult: 1.5 } },
  處女書記: { name: '星冊筆記', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } },
  天秤審判者: { name: '公正一擊', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } },
  天蠍學徒: { name: '毒尾一擊', desc: '對最前方敵人造成自身攻擊 2.5 倍傷害', fx: { dmg: 2.5 } },
  射手弓士: { name: '流星箭雨', desc: '對全體敵人造成自身攻擊 2 倍傷害', fx: { dmg: 2, aoe: 1 } },
  摩羯登山者: { name: '登山毅力', desc: '本回合自身攻擊 ×1.5', fx: { selfMult: 1.5 } },
  水瓶侍女: { name: '星水傾注', desc: '將 4 顆珠轉為回復珠', fx: { healOrbs: 4 } },
  雙魚夢者: { name: '夢境泡影', desc: '恢復 20% 生命值，本回合延長轉珠時間 2 秒', fx: { healPct: .2, time: 2 } },
  蛇夫星使: { name: '金蛇治療', desc: '恢復隊伍最大生命值的 35%', fx: { healPct: .35 } },
  星塵小狐: { name: '星塵搖尾', desc: '將 5 顆暗珠或木珠轉為光珠', fx: { from: ['dark', 'wood'], fromN: 5 } },
  星宮燈使: { name: '明燈引路', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } },
  星岩小怪: { name: '堅石衝撞', desc: '對最前方敵人造成自身攻擊 3 倍傷害', fx: { dmg: 3 } }
};
/*@STAR_PET*/
// 支援專用，不加入抽卡池與圖鑑。
var STAR_PET = {id:'pet',zh:'白貓星寵',el:'light',race:'獸族',rar:'N',
  tiers:['assets/cg/star-pet-n.png','assets/cg/star-pet-r.png','assets/cg/star-pet-sr.png','assets/cg/star-pet-ssr.png'],
  art:'assets/cg/star-pet-ssr.png',avatar:'assets/cg/star-pet-avatar.png',
  hpM:1050,atkM:350,recM:160,cd:5,skill:{name:'星光祝福',desc:'將最多 8 顆其他屬性魔法珠轉為光珠，保留回復珠。'}};
/*@ELE_BOND*/
/* 元素族隊伍羈絆：上陣 2 位以上觸發，只採用達成的最高一階（不累加） */
var ELE_BOND = [
  [2, '元素共鳴', .05, 0, 0, 0, '元素族攻擊 +5%'],
  [3, '魔力凝聚', .10, .10, 0, 0, '元素族攻擊及生命 +10%'],
  [4, '元素領域', .15, .15, .15, 0, '元素族攻擊、生命、回復 +15%'],
  [5, '元素覺醒', .20, .20, .20, 1, '元素族三圍 +20%，轉珠時間 +1 秒'],
  [6, '元素神域', .25, .25, .25, 2, '元素族三圍 +25%，轉珠時間 +2 秒']
];

/* ==================== 道具 ==================== */
/*@CRYSTALS*/
var CRYSTALS = [['s', '小型星光水晶', 100], ['m', '中型星光水晶', 500], ['l', '大型星光水晶', 2000], ['x', '稀有星辰水晶', 10000], ['xx', '傳說星辰結晶', 50000]];
/*@MATS*/
var MATS = { fire: '火焰之羽', water: '海靈晶', wood: '碧靈花', light: '星晶石', dark: '月影之珠', star: '星辰花朵', dragon: '龍之鱗片', holy: '神聖羽翼', fairy: '妖精之露', cosmos: '宇宙之心', ascend: '昇華結晶', book: '魔法技能書' };
/*@ITEMS*/
var ITEMS = {
  exp_s: { zh: '經驗書（小）', en: 'Small EXP Book', rar: 'N', w: 100, cat: '經驗書', ic: '📗', el: 'wood', exp: 500, desc: '增加卡片 500 經驗值', sen: 'This little book gives your card 500 EXP.' },
  exp_m: { zh: '經驗書（中）', en: 'EXP Book', rar: 'R', w: 40, cat: '經驗書', ic: '📘', el: 'water', exp: 2000, desc: '增加卡片 2,000 經驗值', sen: 'Read this book and grow stronger!' },
  enh: { zh: '強化素材', en: 'Power Stone', rar: 'R', w: 30, cat: '強化素材', ic: '💠', el: 'water', desc: '用於卡片強化，提升攻擊、生命、回復（每個 +1%，最多 +30%）', sen: 'Use this stone to make your card stronger.' },
  star_s: { zh: '升星道具（小）', en: 'Small Star Charm', rar: 'R', w: 30, cat: '升星道具', ic: '⭐', el: 'light', desc: '升星時代替 1 張重複卡（升到 4★ 以內）', sen: 'A little star helps you shine brighter.' },
  evo: { zh: '進化素材', en: 'Evolution Crystal', rar: 'SR', w: 0, cat: '進化素材', ic: '🔮', el: 'dark', desc: '萬用素材：進化時可代替 1 個屬性素材（已停止掉落，已持有的仍可使用）', sen: 'This crystal holds the power of change.' },
  mat_fire: { zh: '火焰之羽', en: 'Flame Feather', rar: 'SR', w: 8, cat: '屬性素材', mat: 'fire', el: 'fire', desc: '火屬性角色進化用的共通素材', sen: 'A feather that burns but never turns to ash.' },
  mat_water: { zh: '海靈晶', en: 'Sea Spirit Crystal', rar: 'SR', w: 8, cat: '屬性素材', mat: 'water', el: 'water', desc: '水屬性角色進化用的共通素材', sen: 'The crystal sings like the ocean.' },
  mat_wood: { zh: '碧靈花', en: 'Jade Spirit Flower', rar: 'SR', w: 8, cat: '屬性素材', mat: 'wood', el: 'wood', desc: '木屬性角色進化用的共通素材', sen: 'This flower blooms with the forest spirit.' },
  mat_light: { zh: '星晶石', en: 'Star Crystal', rar: 'SR', w: 8, cat: '屬性素材', mat: 'light', el: 'light', desc: '光屬性角色進化用的共通素材', sen: 'It shines like a star in your hand.' },
  mat_dark: { zh: '月影之珠', en: 'Moonshadow Pearl', rar: 'SR', w: 8, cat: '屬性素材', mat: 'dark', el: 'dark', desc: '暗屬性角色進化用的共通素材', sen: 'A pearl that holds the light of the moon.' },
  es_fire: { zh: '火焰元素石', en: 'Flame Element Stone', rar: 'SR', w: 0, cat: '屬性素材', el: 'fire', ic: '🔥', desc: '火系元素族進化用的基礎素材', sen: 'A stone that hums with elemental flame.' },
  es_water: { zh: '潮汐元素石', en: 'Tide Element Stone', rar: 'SR', w: 0, cat: '屬性素材', el: 'water', ic: '💧', desc: '水系元素族進化用的基礎素材', sen: 'A stone that carries the rhythm of the tides.' },
  es_wood: { zh: '森林元素石', en: 'Forest Element Stone', rar: 'SR', w: 0, cat: '屬性素材', el: 'wood', ic: '🌿', desc: '木系元素族進化用的基礎素材', sen: 'A stone warm with the breath of the forest.' },
  es_light: { zh: '星光元素石', en: 'Starlight Element Stone', rar: 'SR', w: 0, cat: '屬性素材', el: 'light', ic: '✨', desc: '光系元素族進化用的基礎素材', sen: 'A stone that holds a piece of starlight.' },
  es_dark: { zh: '暗月元素石', en: 'Moonshadow Element Stone', rar: 'SR', w: 0, cat: '屬性素材', el: 'dark', ic: '🌙', desc: '暗系元素族進化用的基礎素材', sen: 'A stone that whispers under the dark moon.' },
  eh_fire: { zh: '炎獄之心', en: 'Inferno Heart', rar: 'SSR', w: 0, cat: '進化素材', el: 'fire', ic: '❤️‍🔥', face: 'assets/summon/items/eh_fire.webp', desc: '火系元素族進化用的高階素材', sen: 'A heart that beats with eternal fire.' },
  eh_water: { zh: '深海之心', en: 'Abyss Heart', rar: 'SSR', w: 0, cat: '進化素材', el: 'water', ic: '💙', face: 'assets/summon/items/eh_water.webp', desc: '水系元素族進化用的高階素材', sen: 'A heart deep and silent as the ocean.' },
  eh_wood: { zh: '蒼森之心', en: 'Elderwood Heart', rar: 'SSR', w: 0, cat: '進化素材', el: 'wood', ic: '💚', face: 'assets/summon/items/eh_wood.webp', desc: '木系元素族進化用的高階素材', sen: 'A heart that keeps the forest alive.' },
  eh_light: { zh: '聖光之心', en: 'Radiant Heart', rar: 'SSR', w: 0, cat: '進化素材', el: 'light', ic: '💛', face: 'assets/summon/items/eh_light.webp', desc: '光系元素族進化用的高階素材', sen: 'A heart shining with holy light.' },
  eh_dark: { zh: '混沌之心', en: 'Chaos Heart', rar: 'SSR', w: 0, cat: '進化素材', el: 'dark', ic: '💜', face: 'assets/summon/items/eh_dark.webp', desc: '暗系元素族進化用的高階素材', sen: 'A heart born from the edge of chaos.' },
  exp_l: { zh: '經驗書（大）', en: 'Big EXP Book', rar: 'SR', w: 30, cat: '經驗書', ic: '📕', el: 'fire', exp: 8000, desc: '增加卡片 8,000 經驗值', sen: 'A big book full of knowledge!' },
  star_l: { zh: '升星道具（大）', en: 'Grand Star Charm', rar: 'SR', w: 30, cat: '升星道具', ic: '🌟', el: 'light', desc: '升星時代替 1 張重複卡（所有星數）', sen: 'Shine like the brightest star!' },
  evo_l: { zh: '進化素材（大）', en: 'Grand Evolution Crystal', rar: 'SSR', w: 50, cat: '進化素材', ic: '💎', el: 'dark', desc: '進化時可代替 3 個屬性素材', sen: 'Great power is waiting inside.' },
  lim: { zh: '限定強化素材', en: 'Limited Star Core', rar: 'SSR', w: 50, cat: '強化素材', ic: '👑', el: 'fire', lim: true, desc: '限定活動取得，用於強化 SSR 卡片（每次 +5%，最多 5 次）', sen: 'A rare treasure for legendary heroes.' }
};
/*@ITEM_BG*/
var ITEM_BG = { N: ['#eef1f8', '#9aa4bc'], R: ['#d6f0ff', '#3a8ae0'], SR: ['#f0e0ff', '#8a4ae0'], SSR: ['#fff4c8', '#e0a020'] };
/*@RECYCLE_REWARDS*/
/* 重複卡分解：不移除角色本體，沿用背包存檔及錢包同步。 */
var RECYCLE_REWARDS = { N: { coin: 100, mat: 1 }, R: { coin: 350, mat: 2 }, SR: { coin: 1200, mat: 4 }, SSR: { coin: 4000, mat: 8 } };

/* ==================== 關卡 ==================== */
/*@ISLES*/
var ISLES = [
  ['aries', '牡羊座', '赤焰森林', 'fire'], ['taurus', '金牛座', '翡翠山谷', 'wood'], ['gemini', '雙子座', '雙子書城', 'light'],
  ['cancer', '巨蟹座', '月光海灣', 'water'], ['leo', '獅子座', '太陽王城', 'fire'], ['virgo', '處女座', '星塵花園', 'wood'],
  ['libra', '天秤座', '平衡之都', 'light'], ['scorpio', '天蠍座', '幻影洞穴', 'dark'], ['sagittarius', '射手座', '星際荒原', 'fire'],
  ['capricorn', '摩羯座', '冰晶高塔', 'water'], ['aquarius', '水瓶座', '未來星城', 'light'], ['pisces', '雙魚座', '夢境海域', 'water']];
/*@ISLE_BG*/
var ISLE_BG = { aries: 'bt-isle-aries', taurus: 'bt-isle-taurus', gemini: 'bt-isle-gemini', cancer: 'bt-isle-cancer', virgo: 'bt-isle-virgo', libra: 'bt-isle-libra', scorpio: 'bt-isle-scorpio', capricorn: 'bt-isle-capricorn', pisces: 'bt-isle-pisces', leo: 'bt-isle-leo', sagittarius: 'bt-isle-sagittarius', aquarius: 'bt-isle-aquarius' };
/*@CHAPTERS*/
// 主線獨立保存星數，不改動十二星域的既有存檔。
var CHAPTERS = [
  ['星光森林',7,'3～10'], ['冰晶洞窟',6,'3～4'], ['烈焰火山',6,'4'], ['月影幽谷',7,'4～5'],
  ['神聖天空城',8,'5'], ['星辰魔法塔',8,'5～6'], ['遠古龍神殿',10,'6～7'], ['混沌星界',10,'7～10'],
  ['翡翠遺跡',7,'7～9'], ['天空神殿',7,'7～10'], ['深淵魔界',8,'8～10'], ['星界聖域',9,'9～12']
];
/*@FOREST*/
// 小關卡：名稱、建議等級、首通獎勵、層數、小怪、頭目、屬性、技能。
var FOREST = [
  ['森林入口',1,3,['exp_m',1],3,['森林史萊姆','荊棘蜘蛛','暗影蝙蝠'],'苔石守衛','wood',[]],
  ['蘑菇小徑',3,5,['enh',2],5,['毒菇怪','森林蜜蜂'],'蘑菇王','wood',['燃燒','回血']],
  ['精靈之泉',5,8,['exp_m',1],5,['水精靈','水晶蛙'],'魔法水精靈','water',['冰凍','火盾']],
  ['幽暗森林',8,10,['wood',1],5,['暗影蝙蝠','森林狼'],'暗影狼王','dark',['鎖定','狂暴']],
  ['古老神木',10,15,['ticket',1],7,['藤蔓怪','樹精'],'遠古樹妖','wood',['連擊盾','召喚']],
  ['森林遺跡',15,18,['star_s',1],7,['石像怪','森林騎士'],'遺跡守衛','light',['英文封印','魔法封印','狂暴']],
  ['森林守護神殿',18,22,['ticket',2],10,['小蘑菇','森林狼','樹精','森林騎士','暗影蝙蝠','水晶蛙'],'遠古森林巨龍','wood',['連擊盾','燃燒','狂暴','召喚','第二形態']]
];
/*@WAVE_ART*/
var WAVE_ART = {
  史萊姆:'mon-slime',小蘑菇:'mon-mush',巨型史萊姆:'mon-slime-big',毒菇怪:'mon-mush-poison',森林蜜蜂:'mon-bee',蘑菇王:'mon-mush-king',
  水精靈:'mon-water-spirit',水晶蛙:'mon-frog',魔法水精靈:'mon-water-magic',暗影蝙蝠:'mon-dark',森林狼:'mon-wolf',暗影狼王:'mon-wolfking',
  藤蔓怪:'mon-vine',樹精:'mon-treant',遠古樹妖:'mon-tree-boss',石像怪:'mon-golem',森林騎士:'mon-knight-forest',遺跡守衛:'mon-ruin-guard',遠古森林巨龍:'mon-forest-dragon',
  /* 主線第 2～8 章（沿用現有圖檔） */
  雪史萊姆:'mon-snow-slime',冰晶企鵝:'mon-snow-penguin',雪原飛狐:'mon-snow-fox',冰晶騎士:'mon-snow-knight',
  冰晶騎士長:'mon-snow-knight',冰晶企鵝王:'mon-snow-penguin',雪狐女王:'mon-snow-fox',寒冰巨像:'mon-golem',冰原猛獁王:'boss-snow-mammoth',
  熔岩史萊姆:'mon-des-slime',火掌仙人掌:'mon-des-cactus',沙漠毒蠍:'mon-des-scorp',火元素精靈:'mon-fire',
  仙人掌王:'mon-des-cactus',沙蠍王:'mon-des-scorp',熔岩巨像:'mon-golem',烈焰守護者:'mon-fire',火山斯芬克斯:'boss-des-sphinx',
  幽谷烏鴉:'mon-vil-crow',南瓜妖:'mon-vil-pumpkin',月影石像鬼:'mon-cas-gargoyle',
  南瓜王:'mon-vil-pumpkin',烏鴉首領:'mon-vil-crow',石像鬼王:'mon-cas-gargoyle',暗月魔導師:'boss-tower-dark',
  聖光元素:'mon-light',飛行魔法書:'mon-cas-book',寶箱怪:'mon-cas-mimic',聖城騎士:'mon-cas-knight',
  寶箱怪王:'mon-cas-mimic',魔導書守衛:'mon-cas-book',聖城騎士長:'mon-cas-knight',天空城女王:'boss-cas-queen',
  塔樓魔像:'mon-golem',塔樓魔像王:'mon-golem',遺跡守衛長:'mon-ruin-guard',魔導幻影:'mon-cas-book',星辰魔導龍:'boss-star-dragon',
  神殿守衛:'mon-ruin-guard',遠古石像:'mon-golem',神殿龍衛:'mon-knight-forest',海島巨龜:'boss-isl-turtle',遠古龍神:'boss-dragon',
  混沌魔影:'mon-dark',星界傀儡:'mon-ruin-guard',墮落聖騎:'mon-cas-knight',深淵魔像:'mon-golem',
  墮落聖騎士長:'mon-cas-knight',星界傀儡王:'mon-ruin-guard',深淵魔王:'boss-tower-dark',混沌星龍:'boss-star-dragon',
  /* 主線第 9～12 章（沿用現有圖檔） */
  翡翠石像:'mon-golem',遺跡藤蔓:'mon-vine',古代樹精:'mon-treant',遺跡守衛長:'mon-ruin-guard',
  翡翠巨像:'mon-golem',遺跡龍衛:'mon-knight-forest',翡翠古龍:'boss-star-dragon',
  雲翼飛狐:'mon-snow-fox',天穹守護者:'mon-cas-gargoyle',天空神殿主:'boss-cas-queen',
  混沌魔將:'mon-dark',深淵星龍:'boss-star-dragon',
  星塵妖精:'mon-water-spirit',聖域執事:'mon-cas-knight',星界龍衛:'mon-knight-forest',終極星神:'boss-star-dragon'
};
/*@BOSS_EXTRA*/
// 各章節魔王追加的挑戰機制（對應章節主題；GM 可用 stages.story.<key> 覆寫）
var BOSS_EXTRA = {
  volcano: ['燃燒', '反傷'], valley: ['暗盤', '縮時'], sky: ['屬性盾'], mage: ['回復盾', '暗盤'],
  dragon: ['噬能', '高防禦', '復活'], chaos: ['死限', '反傷', '中毒', '縮時', '暗盤', '屬性盾'],
  ruins: ['中毒', '高防禦', '復活'], temple: ['屬性盾', '回復盾', '縮時'],
  abyss: ['死限', '反傷', '暗盤', '噬能', '復活', '第三形態'], sanctum: ['死限', '屬性盾', '回復盾', '高防禦', '暗盤', '第三形態']
};
/*@ENEMY_DROPS*/
var ENEMY_DROPS = [
  [25,5,0,10,1,2,0,5,0], [45,15,3,30,5,8,1,15,1],
  [100,40,15,60,20,30,10,50,3], [100,80,35,100,50,60,25,100,10]
];
/*@DIFF_GIFT*/
// 各難度首次通關專屬獎勵（新手沿用關卡原本的首通禮物）
var DIFF_GIFT = { 2: [['exp_l', 1], ['enh', 3]], 3: [['exp_l', 2], ['star_s', 2]], 4: [['star_s', 3], ['ticket', 1]], 5: [['star_s', 5], ['ticket', 2]] };
/*@CH_IMG*/
var CH_IMG = ['assets/cg/story-bg.jpg', 'assets/cg/story/st-ban-02.jpg', 'assets/cg/story/st-ban-03.jpg', 'assets/cg/story/st-ban-04.jpg', 'assets/cg/story/st-ban-05.jpg', 'assets/cg/story/st-ban-06.jpg', 'assets/cg/story/st-ban-07.jpg', 'assets/cg/story/st-ban-08.jpg', 'assets/cg/story/st-ban-09.jpg', 'assets/cg/story/st-ban-10.jpg', 'assets/cg/story/st-ban-11.jpg', 'assets/cg/story/st-ban-12.jpg'];
/*@CH_BAN*/
var CH_BAN = { 1: 'st-ban-02.jpg', 2: 'st-ban-03.jpg', 3: 'st-ban-04.jpg', 4: 'st-ban-05.jpg', 5: 'st-ban-06.jpg', 6: 'st-ban-07.jpg', 7: 'st-ban-08.jpg', 8: 'st-ban-09.jpg', 9: 'st-ban-10.jpg', 10: 'st-ban-11.jpg', 11: 'st-ban-12.jpg' };
/*@ST_TH*/
var ST_TH = { 1: ['st-th-2.jpg', 'st-th-2b.jpg', 'st-th-2c.jpg', 'st-th-2d.jpg'], 2: ['st-th-3.jpg', 'st-th-3b.jpg', 'st-th-3c.jpg', 'st-th-3d.jpg'], 3: ['st-th-4.jpg', 'st-th-4b.jpg', 'st-th-4c.jpg', 'st-th-4d.jpg'], 4: ['st-th-5.jpg', 'st-th-5b.jpg', 'st-th-5c.jpg', 'st-th-5d.jpg'], 5: ['st-th-6.jpg', 'st-th-6b.jpg', 'st-th-6c.jpg', 'st-th-6d.jpg'], 6: ['st-th-7.jpg', 'st-th-7b.jpg', 'st-th-7c.jpg', 'st-th-7d.jpg'], 7: ['st-th-8.jpg', 'st-th-8b.jpg', 'st-th-8c.jpg', 'st-th-8d.jpg'], 8: ['st-th-9.jpg', 'st-th-9b.jpg', 'st-th-9c.jpg', 'st-th-9d.jpg'], 9: ['st-th-10.jpg', 'st-th-10b.jpg', 'st-th-10c.jpg', 'st-th-10d.jpg'], 10: ['st-th-11.jpg', 'st-th-11b.jpg', 'st-th-11c.jpg', 'st-th-11d.jpg'], 11: ['st-th-12.jpg', 'st-th-12b.jpg'] };
/*@ISLE_STAGES*/
var ISLE_STAGES = [
  ['普通', 3, 3000, 3750, [10, 3], 500, [['exp_s', 1]], 150],
  ['普通', 3, 3150, 3940, [10, 3], 650, [['el', 1]], 180],
  ['普通', 4, 3300, 4130, [12, 4], 900, [['exp_s', 3]], 220],
  ['普通', 4, 3450, 4320, [12, 4], 1200, [['exp_m', 1]], 300],
  ['小 BOSS', 5, 3750, 4690, [15, 5], 1500, [['ticket', 1]], 400],
  ['普通', 5, 3900, 4880, [15, 'hp'], 1800, [['el', 3]], 450],
  ['菁英', 5, 4200, 5250, [15, 5], 2200, [['exp_m', 2]], 550],
  ['菁英', 6, 4500, 5630, [18, 6], 2600, [['shard', 2]], 650],
  ['菁英', 6, 4800, 6000, [18, 'hp'], 3000, [['gem', 50]], 750],
  ['BOSS', 7, 5400, 6750, [20, 7], 5000, [['ticket', 3], ['gem', 100]], 1000]
];
/*@ISLE_NAMES*/
var ISLE_NAMES = { aquarius: ['星港入口', '霓光大道', '星軌車站', '星光迴廊', '時空鐘塔', '量子研究院', '星河水道', '天穹觀測台', '水瓶王城', '水瓶座守護聖殿'], pisces: ['夢境海岸', '珍珠小徑', '珊瑚花園', '水晶海谷', '潮汐祭壇', '幻夢深海', '星海守衛', '月影海宮', '雙魚王城', '雙魚座守護聖殿'], aries: ['赤焰森林入口', '火花小徑', '紅葉秘境', '赤晶古道', '烈焰祭壇', '熔火深谷', '赤焰守衛之路', '燃燒聖殿', '牡羊王城前殿', '牡羊座守護聖殿'] };
/*@ISLE_BOSS*/
var ISLE_BOSS = { aries: ['牡羊座・赤焰戰羊', '赤焰戰羊・阿瑞斯'], pisces: ['雙魚座・夢海雙星', '雙魚座・夢海雙星'], aquarius: ['水瓶座・星河執瓶者', '星河執瓶者・伽倪墨'],
  taurus: ['金牛座・翡翠巨牛', '翡翠巨牛・托洛斯'], gemini: ['雙子座・星辰雙子', '星辰雙子・卡斯托與波魯克斯'], cancer: ['巨蟹座・月光蟹皇', '月光蟹皇・卡奇諾斯'], leo: ['獅子座・烈陽獅王', '烈陽獅王・雷歐尼斯'],
  virgo: ['處女座・星塵聖女', '星塵聖女・阿斯特莉亞'], libra: ['天秤座・審判天秤', '平衡審判者・狄刻'], scorpio: ['天蠍座・幻影毒蠍', '幻影毒蠍・安塔瑞斯'], capricorn: ['摩羯座・冰晶山羊', '冰晶山羊・潘恩'], sagittarius: ['射手座・星弓獵手', '星弓獵手・凱隆'] };
/*@ISLE_BOSS_SK*/
// 星座守護魔王的專屬機制（技能名稱對應戰鬥程式）；沒填的星域用「連擊護盾＋狂暴」
var ISLE_BOSS_SK = { aries: ['燃燒珠', '連擊護盾', '狂暴'], pisces: ['夢境連結', '潮汐輪轉', '夢海覺醒'], aquarius: ['星河傾注', '時空逆流', '未來覺醒'],
  taurus: ['大地壁壘', '翡翠再生', '蠻牛衝撞'], gemini: ['雙生鏡像', '書頁亂流', '雙星覺醒'], cancer: ['硬殼防禦', '月潮湧動', '滿月狂潮'], leo: ['王者威壓', '烈日灼燒', '獅王咆哮'],
  virgo: ['花語結界', '聖花祈禱', '星塵審判'], libra: ['失衡反噬', '天平傾斜', '終審之刻'], scorpio: ['幻影潛行', '劇毒尾針', '致命毒刺'], capricorn: ['冰晶護甲', '極光凍結', '雪崩覺醒'], sagittarius: ['疾風步伐', '流星箭雨', '萬箭齊發'] };
/*@ISLE_MECH*/
var ISLE_MECH = {
  大地壁壘: { ph: 1, every: 3, cut: .65, haz: ['lock', 3], d: '受到傷害 −35%，每 3 回合石化 3 顆珠 1 回合（無法移動）', n: '大地壁壘：3 顆珠被石化' },
  翡翠再生: { ph: 2, every: 2, heal: .06, d: '每 2 回合回復 6% 生命', n: '翡翠再生：回復生命' },
  蠻牛衝撞: { ph: 3, rage: 1, shield: 1, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾' },
  雙生鏡像: { ph: 1, need: 'light', d: '本回合沒消除光珠，傷害 ×0.5' },
  書頁亂流: { ph: 2, every: 2, haz: ['dark', 6], d: '每 2 回合書頁遮住 6 顆珠 1 回合', n: '書頁亂流：6 顆珠被遮住' },
  雙星覺醒: { ph: 3, rage: 1, shield: 1, time: 1, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾，轉珠時間 −1 秒' },
  硬殼防禦: { ph: 1, cut: .5, d: '堅硬外殼：受到傷害 −50%' },
  月潮湧動: { ph: 2, every: 2, conv: ['water', 4], heal: .04, d: '每 2 回合把 4 顆珠變成水珠，並回復 4% 生命', n: '月潮湧動：4 顆珠變水珠並回復生命' },
  滿月狂潮: { ph: 3, rage: 1, shield: 1, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾' },
  王者威壓: { ph: 1, time: 2, d: '王者氣勢：轉珠時間 −2 秒' },
  烈日灼燒: { ph: 2, every: 2, haz: ['burn', 3], d: '每 2 回合產生 3 顆燃燒珠，消除每顆扣 2% 生命', n: '烈日灼燒：出現 3 顆燃燒珠' },
  獅王咆哮: { ph: 3, rage: 1, shield: 1, reflect: .1, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾，反彈 10% 傷害' },
  花語結界: { ph: 1, need: 'heal', d: '本回合沒消除回復珠，傷害 ×0.5' },
  聖花祈禱: { ph: 2, every: 1, heal: .03, d: '每回合回復 3% 生命', n: '聖花祈禱：回復生命' },
  星塵審判: { ph: 3, rage: 1, shield: 1, poison: .04, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾，每回合隊伍 −4% 生命' },
  失衡反噬: { ph: 1, reflect: .15, d: '反彈 15% 受到的傷害' },
  天平傾斜: { ph: 2, every: 2, haz: ['lock', 4], d: '每 2 回合石化 4 顆珠 1 回合（無法移動）', n: '天平傾斜：4 顆珠被石化' },
  終審之刻: { ph: 3, rage: 1, shield: 1, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾' },
  幻影潛行: { ph: 1, every: 2, cut: .7, haz: ['dark', 5], d: '受到傷害 −30%，每 2 回合隱藏 5 顆珠 1 回合', n: '幻影潛行：5 顆珠消失在幻影中' },
  劇毒尾針: { ph: 2, poison: .05, d: '每回合隊伍 −5% 生命' },
  致命毒刺: { ph: 3, rage: 1, shield: 1, poison: .03, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾，每回合隊伍 −3% 生命' },
  冰晶護甲: { ph: 1, cut: .6, d: '受到傷害 −40%' },
  極光凍結: { ph: 2, every: 2, haz: ['ice', 4], d: '每 2 回合冰凍 4 顆珠 1 回合', n: '極光凍結：冰凍 4 顆珠' },
  疾風步伐: { ph: 1, cut: .7, time: 1, d: '身手矯健：受到傷害 −30%，轉珠時間 −1 秒' },
  流星箭雨: { ph: 2, every: 2, haz: ['burn', 4], d: '每 2 回合降下 4 顆燃燒珠，消除每顆扣 2% 生命', n: '流星箭雨：降下 4 顆燃燒珠' },
  萬箭齊發: { ph: 3, rage: 1, shield: 1, poison: .04, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾，每回合隊伍 −4% 生命' },
  雪崩覺醒: { ph: 3, rage: 1, shield: 1, time: 2, d: '攻擊 ×1.5、CD 1 回合，{s} Combo 護盾，轉珠時間 −2 秒' }
};
/*@ISLE_DIFF*/
var ISLE_DIFF = [['普通', 1, 1, 1, 5, 10, 1], ['困難', 35000 / 23200, 1.5, 1.3, 6, 10, 1.5], ['夢魘', 55000 / 23200, 2.5, 1.8, 7, 9, 2.5], ['星座傳說', 85000 / 23200, 4, 2.5, 8, 8, 4]];
/*@ISLE_MOBS*/
// 各屬性星域的怪物：[[普通小怪×3], 菁英怪, 小 BOSS]（名稱要在 WAVE_ART 裡有圖）
var ISLE_MOBS = {
  fire: [['火焰史萊姆', '赤焰狐狸', '火羽鳥'], '赤晶巨人', '烈焰魔狼'],
  water: [['雪史萊姆', '水精靈', '水晶蛙'], '冰晶騎士', '魔法水精靈'],
  wood: [['史萊姆', '毒菇怪', '藤蔓怪'], '森林騎士', '遠古樹妖'],
  light: [['聖光元素', '飛行魔法書', '寶箱怪'], '聖城騎士', '聖城騎士長'],
  dark: [['暗影蝙蝠', '幽谷烏鴉', '南瓜妖'], '月影石像鬼', '暗影狼王']
};
/*@ISLE_MOBS_BY*/
// 個別星域專屬怪物：[[普通小怪…], [菁英怪…輪流出場], 小 BOSS]（優先於屬性預設）
var ISLE_MOBS_BY = {
  aries: [['火焰史萊姆', '赤焰狐狸', '火羽鳥'], '赤晶巨人', '烈焰小龍'],
  leo: [['烈陽史萊姆', '烈陽幼獅', '烈陽火鷹', '熔岩幼獸', '烈陽小火靈'], ['熔岩獅像', '獅心騎士', '炎鬃獅獸'], '黃金戰獅'],
  libra: [['天秤史萊姆', '天秤小雀', '天秤小仙子', '金角小鹿', '光翼天秤球'], ['審判石像', '天秤騎士', '天秤聖獸'], '白晶守護龍'],
  taurus: [['嫩芽史萊姆', '翡翠野豬', '花冠樹精', '葉片精靈'], ['苔石巨人', '森林斧兵', '岩甲犀牛', '翠鱗幼龍'], '翡翠小蠻牛'],
  gemini: [['飛翔魔法書', '金羽筆精', '學者貓頭鷹', '墨水瓶精', '雙子小妖精'], ['見習書記官', '書城騎士', '黃銅魔像'], '書城獅鷲'],
  cancer: [['月光水泡', '貝殼寄居蟹', '月光海豹', '月光水母'], ['潮汐守衛', '月之巫女', '水晶巨蟹', '月光海馬'], '潮汐幼龍'],
  virgo: [['花苞史萊姆', '紫藤花仙', '星塵小鹿', '花語小鳥', '花苞精靈'], ['花園騎士', '花語魔女', '花冠小貓'], '紫藤飛龍'],
  scorpio: [['紫晶史萊姆', '幻影蝙蝠', '紫晶小蠍', '幽影狼'], ['紫晶魔像', '幻影刺客', '毒晶蜘蛛', '暗晶蜥獸'], '暗晶幼龍'],
  sagittarius: [['流星火球', '熔岩火蜥', '星火鷹', '流星狐', '火焰小天使'], ['星際弓手', '隕石魔像', '烈焰戰馬'], '半人馬射手'],
  capricorn: [['雪花史萊姆', '雪山羊', '霜羽企鵝', '霜狐', '雪梟'], ['冰霜騎士', '冰晶巨人', '冰晶妖精'], '冰甲雪獸'],
  aquarius: [['光點精靈', '星光機器人', '星環光球', '機械星貓', '星光妖精'], ['星軌守衛', '天穹祭司', '光翼浮游球'], '時空星龍'],
  pisces: [['泡泡水精靈', '星光水母', '珍珠海馬'], ['夢境魔法師', '深海水晶巨人'], '潮汐魔龍']
};
/*@ISLE_BOX*/
var ISLE_BOX = [[5, [['exp_m', 3]]], [10, [['enh', 5]]], [15, [['coin', 5000]]], [20, [['gem', 100]]], [25, [['ticket', 3]]], [30, [['ticket', 5], ['gem', 200], ['badge', 1]]]];
/*@ISLE_PADS*/
// 地圖上 10 個關卡節點的位置（%，以地圖圖片 1400×787 為準，左上為 0,0）；沒設定 pads 的星域共用
var ISLE_PADS = [[10.7, 76], [21.9, 72], [33.2, 69], [44.4, 65], [53.7, 54], [42.5, 47], [32.2, 42], [47.2, 40], [37.8, 31], [54.7, 22]];
/*@ISLE_ART*/
// 各星域的地圖素材（assets/isles/）：沒有設定的星域用戰鬥背景與 CSS 徽章
// pads：該地圖的 10 個節點位置（%）；bossCss／miniCss：地圖上魔王、小 BOSS 立繪的位置；icon：右側面板的魔王小圖
var ISLE_ART = { aries: { map: 'assets/isles/map-aries.webp', emblem: 'assets/isles/emblem-aries.webp', boss: 'assets/isles/boss-aries.webp', mini: 'assets/isles/miniboss-aries.webp', bossCss: 'left:60.3%;top:10%;height:37%' },
  taurus: { map: 'assets/isles/map-taurus.webp', boss: 'assets/isles/boss-taurus.webp', emblem: 'assets/isles/emblem-taurus.webp', mini: 'assets/isles/miniboss-taurus.webp', plate: 'assets/isles/title-plate-taurus.webp', pads: [[6, 78], [20, 75], [34, 73], [49, 70], [64, 58], [48, 50], [30, 45], [17, 37], [33, 32], [49, 28]], bossCss: 'left:68%;top:4%;height:52%', miniCss: 'left:79%;top:58%;height:22%' },
  gemini: { map: 'assets/isles/map-gemini.webp', boss: 'assets/isles/boss-gemini.webp', pads: [[12, 72], [27, 77], [43, 78], [59, 76], [74, 68], [83, 54], [64, 52], [42, 55], [34, 40], [50, 37]], bossCss: 'left:1%;top:8%;height:50%', miniCss: 'left:80%;top:68%;height:16%' },
  cancer: { map: 'assets/isles/map-cancer.webp', boss: 'assets/isles/boss-cancer.webp', pads: [[8, 78], [24, 84], [42, 82], [62, 84], [82, 72], [80, 52], [62, 47], [44, 45], [28, 43], [52, 30]], bossCss: 'left:2%;top:2%;height:36%', miniCss: 'left:87%;top:58%;height:15%' },
  leo: { map: 'assets/isles/map-leo.webp', boss: 'assets/isles/boss-leo.webp', pads: [[12, 82], [28, 88], [46, 90], [64, 90], [86, 78], [78, 64], [56, 66], [44, 52], [30, 40], [52, 28]], bossCss: 'left:76%;top:6%;height:50%', miniCss: 'left:89%;top:58%;height:14%' },
  virgo: { map: 'assets/isles/map-virgo.webp', boss: 'assets/isles/boss-virgo.webp', pads: [[30, 90], [40, 76], [55, 73], [66, 62], [80, 68], [62, 50], [45, 48], [28, 44], [20, 34], [50, 28]], bossCss: 'left:74%;top:4%;height:48%', miniCss: 'left:88%;top:62%;height:16%' },
  libra: { map: 'assets/isles/map-libra.webp', boss: 'assets/isles/boss-libra.webp', pads: [[8, 76], [24, 74], [42, 72], [58, 70], [69, 58], [55, 51], [38, 51], [20, 46], [32, 36], [52, 28]], bossCss: 'left:76%;top:6%;height:52%', miniCss: 'left:80%;top:62%;height:15%' },
  scorpio: { map: 'assets/isles/map-scorpio.webp', boss: 'assets/isles/boss-scorpio.webp', pads: [[14, 74], [28, 78], [44, 78], [60, 74], [72, 62], [56, 55], [40, 52], [22, 44], [36, 36], [55, 30]], bossCss: 'left:74%;top:4%;height:42%', miniCss: 'left:84%;top:56%;height:16%' },
  capricorn: { map: 'assets/isles/map-capricorn.webp', boss: 'assets/isles/boss-capricorn.webp', pads: [[8, 78], [24, 77], [42, 76], [58, 70], [66, 60], [50, 55], [32, 53], [14, 46], [30, 40], [50, 32]], bossCss: 'left:75%;top:8%;height:50%', miniCss: 'left:80%;top:60%;height:15%' },
  sagittarius: { map: 'assets/isles/map-sagittarius.webp', boss: 'assets/isles/boss-sagittarius.webp', pads: [[10, 88], [24, 82], [38, 75], [52, 68], [66, 65], [78, 58], [66, 48], [51, 52], [40, 44], [28, 36]], bossCss: 'left:77%;top:2%;height:46%', miniCss: 'left:57%;top:72%;height:16%' },
  aquarius: { map: 'assets/isles/map-aquarius.webp', emblem: 'assets/isles/emblem-aquarius.webp', boss: 'assets/isles/boss-aquarius.webp', icon: 'assets/isles/boss-aquarius.webp', nodes: '-aquarius', plate: 'assets/isles/title-plate-aquarius.webp',
    chests: ['chest-wood-plain', 'chest-aquarius-2', 'chest-aquarius-3', 'chest-aquarius-4', 'chest-aquarius-5', 'chest-aquarius-6'], chestsGot: 'chest-aquarius-', // 寶箱：未領取／已領取（-got 圖自帶勾勾）
    pads: [[12.6, 72], [27.6, 74], [42.5, 74], [56.6, 71], [66.8, 60], [51.9, 54], [36, 54], [19.1, 46], [31.3, 37], [50, 27]], bossCss: 'left:60.3%;top:13%;height:47%', miniCss: 'left:75.3%;top:53%;height:15%' },
  pisces: { map: 'assets/isles/map-pisces.webp', emblem: 'assets/isles/emblem-pisces.webp', boss: 'assets/isles/boss-pisces.webp', icon: 'assets/isles/twinfish-pisces.webp', nodes: '-pisces', plate: 'assets/isles/title-plate-pisces.webp',
    pads: [[14.5, 86], [31.3, 88], [48.1, 87], [64, 83], [78.1, 68], [63.1, 60], [49.1, 57], [26.6, 55], [36.9, 41], [51.9, 25]], bossCss: 'left:4.2%;top:12%;height:44%', miniCss: 'left:82.7%;top:49%;height:15%' } };
/*@TW_TH*/
// [主題名, 第 10 層魔王, 魔王推薦戰力, 屬性（空白＝每層輪替）, 小怪, 菁英（第 5 層）, 魔王圖]
var TW_TH = [
  ['星光初階試煉', '星光守護者', 8000, 'light', ['史萊姆', '小蘑菇', '森林蜜蜂'], '石像怪', 'boss-tower-light'],
  ['赤焰試煉', '赤焰魔龍', 15000, 'fire', ['熔岩史萊姆', '火掌仙人掌', '火元素精靈'], '熔岩巨像', 'boss-tower-fire'],
  ['冰晶試煉', '極寒龍皇', 25000, 'water', ['雪史萊姆', '冰晶企鵝', '雪原飛狐'], '冰晶騎士', 'boss-tower-water'],
  ['翡翠試煉', '森林巨神', 38000, 'wood', ['藤蔓怪', '樹精', '森林狼'], '遠古樹妖', 'boss-tower-wood'],
  ['聖光試煉', '聖光天使', 55000, 'light', ['聖光元素', '飛行魔法書', '聖城騎士'], '聖城騎士長', 'boss-cas-queen'],
  ['暗影試煉', '暗夜魔王', 75000, 'dark', ['暗影蝙蝠', '幽谷烏鴉', '南瓜妖'], '石像鬼王', 'boss-tower-dark'],
  ['元素試煉', '五元素巨靈', 100000, '', ['火元素精靈', '水精靈', '藤蔓怪', '聖光元素', '暗影蝙蝠'], '魔導幻影', 'boss-dragon'],
  ['星座試煉', '十二星座守護神融合體', 130000, 'light', ['星塵妖精', '星界傀儡', '天穹守護者'], '星界龍衛', 'boss-star-dragon'],
  ['神域試煉', '星河創世神', 165000, 'light', ['聖域執事', '雲翼飛狐', '神殿守衛'], '神殿龍衛', 'boss-cas-queen'],
  ['終焉試煉', '混沌星辰龍皇', 200000, 'dark', ['混沌魔影', '墮落聖騎', '深淵魔像'], '混沌魔將', 'boss-star-dragon']
];
/*@TW_KIND*/
// 樓層種類：[名稱, 波數, 預設技能]
var TW_KIND = { normal: ['一般層', 3, []], elite: ['菁英試煉', 5, ['屬性盾', '連擊盾']], boss: ['BOSS', 7, ['第二形態', '暗盤', '鎖定']],
  high: ['BOSS', 8, ['第二形態', '屬性盾', '魔法封印', '暗盤']], final: ['終極魔王', 10, ['第二形態', '第三形態', '屬性盾', '狂暴']] };
/*@TW_MECH*/
var TW_MECH = { normal: ['屬性相剋', '基礎 Combo'], elite: ['屬性盾', 'Combo 盾'], boss: ['多階段技能', '轉珠干擾'], high: ['高階屬性盾', '技能封鎖', '多階段技能'], final: ['三階段變身', '屬性轉換', '狂暴'] };
/*@TW_RW*/
// 獎勵：[金幣, 星鑽, 星願券, 星辰碎片]；50F、100F 取代 BOSS 層獎勵（不疊加）
var TW_RW = { normal: [1000, 10, 0, 1], elite: [3000, 30, 1, 3], boss: [10000, 100, 3, 10], f50: [50000, 500, 10, 50], f100: [100000, 1000, 20, 100] };
/*@TW_REP*/
var TW_REP = { normal: [200, 0, 0, 0], elite: [500, 0, 0, 0], boss: [1500, 0, 0, 0], f50: [3000, 0, 0, 0], f100: [5000, 0, 0, 0] };
/*@TW_RWK*/
var TW_RWK = [['coin', '金幣', 'assets/tower/rw-coin.webp'], ['gem', '星鑽', 'assets/tower/rw-crystal.webp'], ['ticket', '星願券', 'assets/cg/res2-ticket.png'], ['shard', '星辰碎片', 'assets/cg/res2-shard.png']];
/*@MS_DIFF*/
// [名稱, 最低戰力, 層數, 掉落下限, 掉落上限, 敵人生命 %, 敵人攻擊 %, 首通獎勵 [金幣, 星鑽]]（和雲端 GAS 的 MS_DIFF 相同）
var MS_DIFF = [['初級', 3000, 3, 1, 2, 100, 100, [500, 5]], ['中級', 8000, 5, 2, 4, 100, 100, [1000, 10]], ['高級', 18000, 5, 4, 6, 100, 100, [2000, 20]], ['超級', 30000, 7, 6, 10, 100, 100, [4000, 30]], ['地獄級', 50000, 10, 10, 15, 100, 100, [8000, 50]]];
/*@MS_BOSS*/
var MS_BOSS = [ // 生命, 攻擊, 首次攻擊 CD, 普通攻擊 CD, Combo 護盾(0＝無), 狂暴血量 %, 狂暴後 CD, 技能 CD(0＝無)
  [15000, 800, 3, 3, 0, 0, 0, 0], [55000, 2200, 3, 3, 0, 0, 0, 0], [180000, 5500, 3, 2, 4, 0, 0, 4], [420000, 9500, 3, 2, 5, 30, 1, 4], [1250000, 18000, 3, 3, 6, 20, 1, 5]];
/*@MS_BNAME*/
var MS_BNAME = { fire: ['火焰史萊姆王', '赤焰妖狐', '熔岩守護巨獸', '不滅烈焰鳳凰', '焚天龍帝'], water: ['潮汐史萊姆王', '冰晶雪狐', '深海守護巨龜', '極寒冰晶鳳凰', '滄溟龍皇'],
  wood: ['森林史萊姆王', '翠葉靈狐', '古木守護巨像', '萬木青鸞', '蒼翠龍神'], light: ['星光史萊姆王', '聖輝天狐', '聖城守護巨像', '曙光聖鳳', '天穹聖龍'], dark: ['暗影史萊姆王', '幽冥夜狐', '黑曜守護魔像', '冥夜幻鳳', '永夜魔龍帝'] };
/*@MS_ESK*/
var MS_ESK = { // 屬性專屬技能（高級、超級 BOSS）：名稱, 種類, 數值, 持續回合
  fire: ['火焰吐息', 'hit', 1.5, 0, '攻擊 ×1.5'], water: ['冰晶封印', 'ice', 4, 2, '凍結 4 顆符石 2 回合'], wood: ['森林再生', 'heal', .1, 0, '回復最大生命 10%'],
  light: ['聖光護盾', 'guard', .5, 2, '受到傷害 −50%，持續 2 回合'], dark: ['暗影侵蝕', 'dark', 5, 2, '隱藏 5 顆符石 2 回合'] };
/*@MS_TRAIT*/
var MS_TRAIT = { // 地獄級第二階段起每 3 回合的屬性特性
  fire: ['焚燒大地', 'burn', 4, '產生 4 顆燃燒珠（碰到扣血）'], water: ['冰凍符石', 'ice', 4, '凍結 4 顆符石'], wood: ['森林再生', 'heal', .05, '回復 5% 生命'],
  light: ['聖光結界', 'cut', .7, '受到傷害 −30%'], dark: ['暗影侵蝕', 'dark', 5, '隱藏 5 顆符石'] };
/*@CHAR_DROP*/
// 戰鬥初始設定，掉落與額外連擊分開抽取。
// 特定角色在隊伍中時的天降掉落加成（權重點數；星光精靈另外提高天降輔助機率）
var CHAR_DROP = { '星火鳳凰': { fire: 5 }, '海洋龍神': { water: 5 }, '月華九尾狐': { dark: 5 }, '冰晶狐狸': { water: 4 }, '森林小鹿': { wood: 3, heal: 3 }, '水晶騎士': { heal: 4 } };
/*@QUIZ*/
var QUIZ = [['adventure', '冒險'], ['diary', '日記'], ['math', '數學'], ['forest', '森林'], ['crystal', '水晶'], ['dragon', '龍'], ['star', '星星'], ['castle', '城堡'], ['magic', '魔法'], ['library', '圖書館'], ['friend', '朋友'], ['moon', '月亮'], ['ocean', '海洋'], ['flower', '花朵'], ['teacher', '老師'], ['music', '音樂'], ['rainbow', '彩虹'], ['treasure', '寶藏'], ['journey', '旅程'], ['courage', '勇氣']];
/*@LESSONS*/
var LESSONS = {
  word: QUIZ,
  grammar: [
    ['She ___ a blue book.', 'has','have','are'], ['The cats ___ sleeping.', 'are','is','am'],
    ['I ___ a student.', 'am','is','are'], ['He ___ to school daily.', 'walks','walk','walking'],
    ['We ___ at home yesterday.', 'were','are','was'], ['I saw ___ owl.', 'an','a','two']
  ],
  read: [
    ['Mia has a red kite. What color is it?', 'Red','Blue','Green'],
    ['Tom feeds his cat at six. When does he feed it?', 'At six','At ten','At noon'],
    ['Leo lost his key in the park. What did he lose?', 'A key','A book','A ball'],
    ['A fox sleeps under a tree. Where is the fox?', 'Under a tree','On a roof','In a box']
  ]
};
/*@end*/
return {
  ELEMENTS: ELEMENTS, EKEYS: EKEYS, RARITY: RARITY, STAR_AB: STAR_AB, EVO_CAP: EVO_CAP, EX_SPEC: EX_SPEC, EX_JOB: EX_JOB, CARD_TABLE: CARD_TABLE, VOCAB: VOCAB, STORIES: STORIES, VOCAB_SKILLS: VOCAB_SKILLS, ZODIAC_TABLE: ZODIAC_TABLE, ZSIDE_TABLE: ZSIDE_TABLE, NEWYEAR_TABLE: NEWYEAR_TABLE, NEWYEAR_LEADS: NEWYEAR_LEADS, NEWYEAR_COMPANION_ART: NEWYEAR_COMPANION_ART, WB_CARD_TABLE: WB_CARD_TABLE, CARD_SKILLS: CARD_SKILLS, CARD_UNSEAL: CARD_UNSEAL, STORY_MECH: STORY_MECH, MECH_TIER: MECH_TIER, STAR_PET: STAR_PET, ELE_BOND: ELE_BOND,
  CRYSTALS: CRYSTALS, MATS: MATS, ITEMS: ITEMS, ITEM_BG: ITEM_BG, RECYCLE_REWARDS: RECYCLE_REWARDS,
  ISLES: ISLES, ISLE_BG: ISLE_BG, CHAPTERS: CHAPTERS, FOREST: FOREST, WAVE_ART: WAVE_ART, BOSS_EXTRA: BOSS_EXTRA, ENEMY_DROPS: ENEMY_DROPS, DIFF_GIFT: DIFF_GIFT, CH_IMG: CH_IMG, CH_BAN: CH_BAN, ST_TH: ST_TH, ISLE_STAGES: ISLE_STAGES, ISLE_NAMES: ISLE_NAMES, ISLE_BOSS: ISLE_BOSS, ISLE_BOSS_SK: ISLE_BOSS_SK, ISLE_MECH: ISLE_MECH, ISLE_DIFF: ISLE_DIFF, ISLE_MOBS: ISLE_MOBS, ISLE_MOBS_BY: ISLE_MOBS_BY, ISLE_BOX: ISLE_BOX, ISLE_PADS: ISLE_PADS, ISLE_ART: ISLE_ART, TW_TH: TW_TH, TW_KIND: TW_KIND, TW_MECH: TW_MECH, TW_RW: TW_RW, TW_REP: TW_REP, TW_RWK: TW_RWK, MS_DIFF: MS_DIFF, MS_BOSS: MS_BOSS, MS_BNAME: MS_BNAME, MS_ESK: MS_ESK, MS_TRAIT: MS_TRAIT, CHAR_DROP: CHAR_DROP, QUIZ: QUIZ, LESSONS: LESSONS
};
})();
