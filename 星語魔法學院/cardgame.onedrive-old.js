/* ===== 星辰守護戰 Astral Guardians ===== */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var A = window.ASTRA || (function () { var w = { wishTicket: 3, starShard: 0, starCoin: 0, starGem: 0, pityCount: 0 };
  return { user: function () { return 'guest'; }, toast: function (t) { alert(t); }, coin: { get: function () { return w.starCoin; }, add: function (n) { w.starCoin = Math.max(0, w.starCoin + n); } },
    wallet: { get: function () { return Object.assign({}, w); }, set: function (k, v) { w[k] = Math.max(0, v); }, add: function (k, n) { w[k] = Math.max(0, (w[k] || 0) + n); } } }; })();
var W = function () { return A.wallet.get(); };
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }

/* ---------- 設定資料（教師可調整的數值集中在這裡） ---------- */
var ELEMENTS = {
  fire: { name: '火', color: '#e05a3a', orb: '🔥' },
  water: { name: '水', color: '#3b82f6', orb: '💧' },
  wood: { name: '木', color: '#34a853', orb: '🌿' },
  light: { name: '光', color: '#f6c445', orb: '⭐' },
  dark: { name: '暗', color: '#8b5cf6', orb: '🌙' }
};
var EKEYS = ['fire', 'water', 'wood', 'light', 'dark'];
var ORBS = EKEYS.concat(['heal']);
var BA_DIR = 'assets/battle/';
var BA_FILES = ['battle-bg.jpg', 'boss-dragon-abyss.png', 'board-tile.png', 'slot-frame.png', 'bar-boss-name.png', 'bar-hp-boss.png', 'bar-hp-team.png', 'badge-countdown.png', 'plate-turn.png', 'combo-burst.png',
  'gem-fire.png', 'gem-water.png', 'gem-wood.png', 'gem-light.png', 'gem-heart.png', 'gem-dark.png',
  'badge-fire.png', 'badge-water.png', 'badge-wood.png', 'badge-light.png', 'badge-dark.png'];
var BA = { ok: {}, probed: false };
function probeBattleAssets() {
  if (BA.probed) return; BA.probed = true;
  BA_FILES.forEach(function (f) { var im = new Image(); im.onload = function () { BA.ok[f] = true; }; im.src = BA_DIR + f; });
}
function ba(name, fallback) { return BA.ok[name] ? BA_DIR + name : fallback; }
var ORB_ICON = { fire: '🔥', water: '💧', wood: '🌿', light: '⭐', dark: '🌙', heal: '💗' };
var ADV = { fire: 'wood', wood: 'water', water: 'fire', light: 'dark', dark: 'light' };
function elMult(a, d) { return ADV[a] === d ? 1.5 : ADV[d] === a ? 0.75 : 1; }
var RARITY = { N: { init: 0, rate: .5, frag: 5, cost: 30 }, R: { init: 1, rate: .35, frag: 15, cost: 100 }, SR: { init: 2, rate: .12, frag: 40, cost: 400 }, SSR: { init: 3, rate: .03, frag: 120, cost: 1200 } };
var CARD_BACK = 'assets/cg/card-back.png'; // 抽卡卡背（沒有檔案時用 CSS 畫的卡背）
var PITY_SSR = 50, GEM_PER_TICKET = 50; // 連續 49 抽沒有 SSR → 第 50 抽必定 SSR；星願券不足時每張以 50 星鑽補足
var STAR_CAP = [2, 3, 4, 5, 6];
var LV_CAP = [25, 40, 60, 80, 99];
/* 星數與稀有度分開：stage＝稀有度（0 N、1 R、2 SR、3 SSR、4 SSR+），star＝目前星數（1～6） */
var RAR_STAR_MAX = [2, 3, 4, 5, 6];               // 各稀有度的星數上限（升滿才能進化）
var LV_BY_STAR = [0, 20, 25, 40, 60, 80, 99];     // 各星數的等級上限
var STAR_FRAG = [0, 0, 100, 200, 400, 800, 1600]; // 用星辰碎片升到該星數的價格
var ENH_MAX = 30, LIM_MAX = 5;                    // 強化素材每個 +1%（最多 +30%）；限定強化素材每個 +5%（SSR，最多 5 個）
function curRar(inst) { return ['N', 'R', 'SR', 'SSR', 'SSR'][inst.stage] || 'N'; }
var COMBO_MULT = function (c) { return 1 + (c - 1) * 0.25; };
var CRYSTALS = [['s', '小型星光水晶', 100], ['m', '中型星光水晶', 500], ['l', '大型星光水晶', 2000], ['x', '稀有星辰水晶', 10000], ['xx', '傳說星辰結晶', 50000]];
var MATS = { fire: '火焰之羽', water: '海靈晶', wood: '碧靈花', light: '星晶石', dark: '月影之珠', star: '星辰花朵', dragon: '龍之鱗片', holy: '神聖羽翼', fairy: '妖精之露', cosmos: '宇宙之心', ascend: '昇華結晶', book: '魔法技能書' };
var XP_NEED = function (lv) { return 80 * lv; };
/* ---------- 召喚道具（與角色共用抽卡按鈕與稀有度機率） ---------- */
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
  exp_l: { zh: '經驗書（大）', en: 'Big EXP Book', rar: 'SR', w: 30, cat: '經驗書', ic: '📕', el: 'fire', exp: 8000, desc: '增加卡片 8,000 經驗值', sen: 'A big book full of knowledge!' },
  star_l: { zh: '升星道具（大）', en: 'Grand Star Charm', rar: 'SR', w: 30, cat: '升星道具', ic: '🌟', el: 'light', desc: '升星時代替 1 張重複卡（所有星數）', sen: 'Shine like the brightest star!' },
  evo_l: { zh: '進化素材（大）', en: 'Grand Evolution Crystal', rar: 'SSR', w: 50, cat: '進化素材', ic: '💎', el: 'dark', desc: '進化時可代替 3 個屬性素材', sen: 'Great power is waiting inside.' },
  lim: { zh: '限定強化素材', en: 'Limited Star Core', rar: 'SSR', w: 50, cat: '強化素材', ic: '👑', el: 'fire', lim: true, desc: '限定活動取得，用於強化 SSR 卡片（每次 +5%，最多 5 次）', sen: 'A rare treasure for legendary heroes.' }
};
var ITEM_RATIO = { SSR: .2, SR: .4, R: .5, N: .6 }; // 各稀有度抽到「道具」的比例（其餘為角色）
var EVENT_LIMITED = true;                            // 活動期間：限定強化素材可抽到；活動結束改 false，已取得的數量保留
var ITEM_MAX = 999, ITEM_CATS = ['經驗書', '升星道具', '屬性素材', '進化素材', '強化素材'];
var ITEM_BG = { N: ['#eef1f8', '#9aa4bc'], R: ['#d6f0ff', '#3a8ae0'], SR: ['#f0e0ff', '#8a4ae0'], SSR: ['#fff4c8', '#e0a020'] };
function itemFace(k) { var it = ITEMS[k]; return it && it.mat ? 'assets/summon/mats/el-' + it.mat + '.png' : 'assets/summon/items/' + k + '.png'; } // 道具圖示（透明背景）
function itemD(k) { var it = ITEMS[k]; return { id: 0, ik: k, isItem: true, zh: it.zh, en: it.en, rar: it.rar, el: it.el, race: '道具', job: '道具', word: 'item' }; }
function itemCnt(k) { var it = ITEMS[k]; if (it && it.mat) return (S.inv && S.inv.mats && S.inv.mats[it.mat]) || 0; return (S.items && S.items[k]) || 0; } // 屬性素材與素材關卡共用 S.inv.mats
function addItem(k, n) { // 不轉碎片，直接疊加，上限 999
  S.items = S.items || {}; var before = itemCnt(k), after = Math.min(ITEM_MAX, before + n);
  if (ITEMS[k] && ITEMS[k].mat) S.inv.mats[ITEMS[k].mat] = after; else S.items[k] = after; return { got: after - before, capped: before + n > ITEM_MAX };
}

/* 角色專屬進化素材：依角色名稱指定；未指定的角色依職業自動產生（SSR 角色為 BOSS 掉落） */
var EX_SPEC = {
  '森林小鹿': ['森林之角', 'Forest Antler', 'antler', 1], '海洋龍神': ['海神鱗片', 'Sea God Scale', 'scale', 1], '星火鳳凰': ['鳳凰之翎', 'Phoenix Plume', 'phoenix', 1],
  '水晶騎士': ['水晶盾碎片', 'Crystal Shield Shard', 'crystal', 1], '月華九尾狐': ['九尾月珠', 'Nine-Tail Moon Pearl', 'foxorb', 1],
  '冰晶狐狸': ['冰晶耳墜', 'Frost Earring'], '水滴精靈': ['史萊姆凝膠', 'Slime Gel'], '冰霜法師': ['水晶法杖碎片', 'Crystal Staff Shard'],
  '火焰騎士': ['烈焰護腕', 'Flame Bracer'], '蘑菇精靈': ['菇王孢子', 'Mushroom King Spore'], '花語仙子': ['生命之葉', 'Leaf of Life'],
  '星光精靈': ['星塵砂', 'Stardust Sand'], '星語法師': ['粉星髮飾', 'Pink Star Hairpin'], '暗月法師': ['暗月徽章', 'Dark Moon Badge'],
  '暗影小貓': ['貓鈴鐺', 'Kitty Bell'], '暗黑幼龍': ['龍鱗碎片', 'Dragon Scale Shard']
};
var EX_JOB = { 守護者: ['守護徽章', 'Guardian Crest'], 戰士: ['戰魂徽記', 'Warrior Emblem'], 騎士: ['騎士盾章', 'Knight Badge'], 法師: ['魔導書頁', 'Spell Page'], 祭司: ['祈願念珠', 'Prayer Beads'],
  刺客: ['疾風羽飾', 'Wind Feather'], 學者: ['智慧書籤', 'Wisdom Bookmark'], 元素使: ['元素核心', 'Element Core'], 召喚師: ['召喚符文', 'Summon Rune'], 弓箭手: ['星羽箭簇', 'Star Arrowhead'] };
function exMat(d) {
  var sp = EX_SPEC[d.zh], j = EX_JOB[d.job] || ['紀念徽章', 'Keepsake Badge'];
  var m = sp ? { zh: sp[0], en: sp[1], ic: sp[2] ? 'assets/summon/mats/ex-' + sp[2] + '.png' : '', boss: !!sp[3] } : { zh: d.zh + '・' + j[0], en: d.en + ' ' + j[1], ic: '', boss: d.rar === 'SSR' };
  m.cid = d.id; m.src = ELEMENTS[d.el].name + '系' + (m.boss ? ' BOSS 掉落' : '關卡'); m.tip = '此素材只能用於 ' + d.zh + ' 的進化';
  return m;
}
function exIcon(d, cls) { var m = exMat(d); return m.ic ? '<img class="' + (cls || '') + '" src="' + m.ic + '" alt="">' : '<img class="' + (cls || '') + ' exf" src="' + faceOf(d) + '" alt="">'; }
function exCnt(cid) { return (S.inv.ex && S.inv.ex[cid]) || 0; }
function exAdd(cid, n) { S.inv.ex = S.inv.ex || {}; S.inv.ex[cid] = Math.min(ITEM_MAX, exCnt(cid) + n); }
/* 掉落：el 屬性中挑一個角色的專屬素材（boss=true 只挑 BOSS 掉落的；優先挑玩家擁有的角色） */
function exDrop(el, boss) {
  var pool = CARDS.filter(function (d) { return (!el || d.el === el) && exMat(d).boss === !!boss; });
  if (!pool.length) return null;
  var own = pool.filter(function (d) { return S.cards.some(function (c) { return c.cid === d.id; }); });
  var d = rnd(own.length && Math.random() < .7 ? own : pool); exAdd(d.id, 1);
  return exMat(d).zh + '×1';
}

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
var RAR_BY_IDX = ['N', 'N', 'R', 'R', 'R', 'SR', 'SR', 'SR', 'SSR', 'SSR'];
var VOCAB = {
  fire: ['flame', 'blaze', 'ember', 'phoenix', 'inferno'], water: ['tide', 'frost', 'crystal', 'ocean', 'abyss'],
  wood: ['forest', 'blossom', 'nature', 'jade', 'guardian'], light: ['star', 'holy', 'radiant', 'celestial', 'unicorn'],
  dark: ['shadow', 'phantom', 'lunar', 'gloom', 'abyss']
};
var SKILL_NAMES = { fire: '烈焰咆哮', water: '冰晶風暴', wood: '自然之怒', light: '星光祝福', dark: '月影魅惑' };
var LEAD_NAMES = { fire: '焰之引導', water: '海之引導', wood: '森之引導', light: '光之引導', dark: '星之引導' };

/* 產生 50 張卡牌定義 */
var CARDS = [];
(function () {
  var id = 1;
  EKEYS.forEach(function (el) {
    CARD_TABLE[el].forEach(function (c, i) {
      var rar = RAR_BY_IDX[i];
      var mult = { N: .8, R: 1, SR: 1.25, SSR: 1.55 }[rar];
      var hpM = Math.round((900 + i * 260) * mult), atkM = Math.round((420 + i * 150) * mult), recM = Math.round((120 + i * 40) * mult);
      var word = VOCAB[el][i % 5];
      CARDS.push({
        id: id++, zh: c[0], en: c[1], race: c[2], job: c[3], face: c[4], el: el, rar: rar,
        hpM: hpM, atkM: atkM, recM: recM, cd: 5 + RARITY[rar].init,
        skill: { name: SKILL_NAMES[el], desc: '將最多 10 顆其他屬性魔法珠轉為' + ELEMENTS[el].name + '珠，保留回復珠。本回合自身屬性掉落率依 N／R／SR／SSR 提高 1／3／5／8 個百分點。' },
        lead: { name: LEAD_NAMES[el], desc: ELEMENTS[el].name + '屬性成員攻擊力提升 ' + (1.5 + RARITY[rar].init * .5) + ' 倍。', mult: 1.5 + RARITY[rar].init * .5 },
        word: word, sentence: 'The ' + c[1] + ' guards the ' + { fire: 'Fire', water: 'Water', wood: 'Forest', light: 'Light', dark: 'Shadow' }[el] + ' realm.',
        get: rar === 'SSR' ? '星願召喚、碎片兌換' : '星願召喚、冒險掉落、碎片兌換',
        story: c[0] + '守護著' + ELEMENTS[el].name + '之星域，等待與學習者並肩作戰。'
      });
    });
  });
})();
CARDS[48].art = 'assets/cg/art-fox-moon.jpg'; // 月華九尾狐立繪
CARDS[19].art = 'assets/cg/art-ocean-dragon.jpg'; // 海洋龍神立繪
CARDS[19].fx = 'water';
CARDS[19].sentence = 'The Ocean Dragon God lights the way home across the dark sea.';
CARDS[19].story = '在月光沉入海底的夜晚，他是守護潮汐的龍神。千年來，他獨自聆聽每一道浪花，卻從來聽不懂人類的語言。直到某天，一個迷路的孩子站在岸邊，用顫抖又不熟練的英文喊著：「Help… the sea is so big.」他第一次浮出海面，用三叉戟點亮整片海，為孩子照出回家的路。孩子笑著對他說了一聲「Thank you」，那是他千年來第一次覺得不再孤單。從那天起，他來到星語魔法學院，努力學會說一句完整的「You are not alone.」——好讓每個在學習路上感到害怕的人，都能聽見大海溫柔的回應。';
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
CARDS.forEach(function (d) { if (STORIES[d.id]) d.story = STORIES[d.id]; });
(function (d) { // 水晶騎士：光屬性
  d.el = 'light';
  d.skill = { name: SKILL_NAMES.light, desc: d.skill.desc.replace(/水/g, '光') };
  d.lead = { name: LEAD_NAMES.light, desc: d.lead.desc.replace(/水/g, '光'), mult: d.lead.mult };
  d.sentence = 'The Crystal Knight shines like a star in the darkest night.';
})(CARDS[12]);
CARDS[8].art = 'assets/cg/art-phoenix.jpg'; // 星火鳳凰立繪
CARDS[8].fx = 'fire';
CARDS[8].sentence = 'The Starfire Phoenix rises from the ashes, brighter than before.';
CARDS[20].art = 'assets/cg/art-forest-fawn.jpg'; // 森林小鹿立繪
CARDS[20].fx = 'wood';
CARDS[20].sentence = 'The Forest Fawn plants a seed of hope wherever it walks.';
CARDS[30].art = 'assets/cg/art-star-elf.jpg'; // 星光精靈立繪
CARDS[30].fx = 'light';
CARDS[30].sentence = 'The Starlight Sprite holds a tiny star in each hand.';
CARDS[11].art = 'assets/cg/art-ice-fox.jpg'; // 冰晶狐狸立繪
CARDS[11].tiers = ['assets/cg/art-ice-fox-n.jpg', 'assets/cg/art-ice-fox-r.jpg', 'assets/cg/art-ice-fox-sr.jpg', 'assets/cg/art-ice-fox-ssr.jpg']; // 冰晶狐狸 N/R/SR/SSR 階段立繪
CARDS[11].fx = 'ice';
/* 階段立繪（null = 尚未提供，會自動用最接近的階段） */
CARDS[8].tiers = ['assets/cg/art-phoenix-n.jpg', null, null, 'assets/cg/art-phoenix.jpg'];          // 星火鳳凰
CARDS[19].tiers = ['assets/cg/art-ocean-dragon-n.jpg', null, null, 'assets/cg/art-ocean-dragon.jpg']; // 海洋龍神
CARDS[48].tiers = ['assets/cg/art-fox-moon-n.jpg', null, null, 'assets/cg/art-fox-moon.jpg'];       // 月華九尾狐
CARDS[12].art = 'assets/cg/art-crystal-knight-n.jpg';                                              // 水晶騎士
CARDS[12].tiers = ['assets/cg/art-crystal-knight-n.jpg', null, null, null];
CARDS[20].tiers = ['assets/cg/art-forest-fawn-n.jpg', null, 'assets/cg/art-forest-fawn.jpg', null];  // 森林小鹿
CARDS[30].tiers = ['assets/cg/art-star-elf-n.jpg', 'assets/cg/art-star-elf-r.jpg', 'assets/cg/art-star-elf-sr.jpg', 'assets/cg/art-star-elf-ssr.jpg']; // 星光精靈
CARDS[11].sentence = 'The Frost Fox melts the ice with a kind heart.';
function fxHtml(d) { return d.fx ? '<span class="fxl fx-' + d.fx + '"><i class="g1"></i><i class="g2"></i><i class="bb"></i></span>' : ''; }
CARDS[37].art = 'assets/cg/card-starspirit.png';   // 星辰祭司
CARDS.find(function (d) { return d.zh === '暗黑幼龍'; }).art = 'assets/cg/ic-dragon2.png';
// 小尺寸使用獨立頭像，卡面依進化階段選圖。
function setCardArt(name, key) {
  var d = CARDS.find(function (card) { return card.zh === name; });
  var base = 'assets/cg/' + key + '-';
  d.art = base + 'full.png';
  d.avatar = base + 'avatar.png';
  d.tiers = ['n','r','sr','ssr'].map(function (tier) { return base + tier + '.png'; });
}
setCardArt('蘑菇精靈', 'mushroom');
setCardArt('翡翠幼龍', 'jade-dragon');
setCardArt('赤焰龍神', 'inferno-dragon');
setCardArt('火焰小精靈', 'fire-pixie');
setCardArt('赤焰狐狸', 'fire-fox');
setCardArt('火焰騎士', 'fire-knight');
setCardArt('星光兔', 'star-bunny');
setCardArt('烈焰法師', 'flame-mage');
setCardArt('火羽鳥', 'fire-bird');
setCardArt('冰雪女王', 'ice-queen');
setCardArt('世界樹守護者', 'world-tree');
setCardArt('翡翠龍神', 'jade-deity');
setCardArt('星月獨角獸', 'starlight-unicorn');
setCardArt('星辰龍神', 'star-dragon');
setCardArt('深淵龍神', 'abyss-dragon');
setCardArt('赤焰幼龍', 'inferno-baby');
setCardArt('火山巨獸', 'volcano-behemoth');
setCardArt('太陽祭司', 'solar-priest');
setCardArt('冰晶幼龍', 'frost-baby');
setCardArt('深海巨獸', 'deepsea-behemoth');
setCardArt('月海祭司', 'lunar-sea-priest');
CARDS[40].art = 'assets/cg/card-cat.png';      // 暗影小貓
CARDS[47].art = 'assets/cg/card-mage.png';     // 暗月祭司
/* 階段立繪：d.tiers = [N, R, SR, SSR]，依卡片進化階段（stage 0→N、1→R、2→SR、3 以上→SSR）切換 */
var TIER_NAMES = ['N', 'R', 'SR', 'SSR'];
function tierOf(d, stage) { return Math.min(3, stage == null ? RARITY[d.rar].init : stage); }
function tierArt(d, stage) { // 該階段沒有立繪時，往下找最近的，再往上找
  var t = tierOf(d, stage), i;
  for (i = t; i >= 0; i--) if (d.tiers[i]) return d.tiers[i];
  for (i = t + 1; i < 4; i++) if (d.tiers[i]) return d.tiers[i];
}
function faceOf(d, stage) { if (d.tiers) return tierArt(d, stage); return d.art || (/獸/.test(d.race) ? 'assets/cg/face-cat.png' : 'assets/cg/face-' + d.el + '.png'); }
function avatarOf(d, stage) { return d.avatar || faceOf(d, stage); }
function faceImg(d, cls, stage) { return '<img class="art' + (cls ? ' ' + cls : '') + (d.art ? '' : ' baked') + '" src="' + faceOf(d, stage) + '" alt="">'; }
// 支援專用，不加入抽卡池與圖鑑。
var STAR_PET = {id:'pet',zh:'白貓星寵',el:'light',race:'獸族',rar:'N',art:'assets/cg/face-cat.png',
  hpM:1050,atkM:350,recM:160,cd:5,skill:{name:'星光祝福',desc:'轉換光珠，增加光珠掉落率。'}};
function cardDef(id) { if (id==='pet') return STAR_PET; return CARDS.find(function (c) { return c.id === id; }); }
function instStats(inst) {
  var d = cardDef(inst.cid), star = inst.star || STAR_CAP[inst.stage], cap = LV_BY_STAR[star];
  var f = .35 + .65 * Math.min(1, inst.lv / cap), asc = 1 + (inst.asc || 0) * .05;
  var sb = (1 + (star - 1) * .04) * (1 + (inst.stage - RARITY[d.rar].init) * .1); // 星數、進化加成
  var en = 1 + (inst.enh || 0) * .01, lm = (inst.lim || 0) * .05;                // 強化：攻擊・生命・回復 +1%／個；限定：攻擊・生命 +5%／個
  return { hp: Math.round(d.hpM * f * asc * sb * (en + lm)), atk: Math.round(d.atkM * f * asc * sb * (en + lm)), rec: Math.round(d.recM * f * asc * sb * en), cap: cap, stars: star, starMax: RAR_STAR_MAX[inst.stage], stage: inst.stage };
}

/* ---------- 玩家資料 ---------- */
var S = { cards: [], inv: null, teams: null, prog: null, page: 'menu', teamIdx: 0, slotSel: -1, support: [] };
function key(n) { return 'zodiac_cg_' + n + '_' + A.user(); }
function load() {
  try { S.cards = JSON.parse(localStorage.getItem(key('cards')) || '[]'); } catch (e) { S.cards = []; }
  try { S.inv = JSON.parse(localStorage.getItem(key('inv')) || 'null'); } catch (e) { S.inv = null; }
  if (!S.inv) S.inv = { tickets: 3, frag: 0, cry: { s: 3, m: 1, l: 0, x: 0, xx: 0 }, mats: {}, hist: [] };
  try { S.items = JSON.parse(localStorage.getItem('zodiac_items_' + A.user()) || '{}') || {}; } catch (e) { S.items = {}; }
  S.inv.dup = S.inv.dup || {};
  S.cards.forEach(function (c) { if (c.star == null) { c.star = STAR_CAP[c.stage]; c.enh = Math.min(ENH_MAX, (c.enh || 0) * 2); } });
  try { S.teams = JSON.parse(localStorage.getItem(key('teams')) || 'null'); } catch (e) { S.teams = null; }
  if (!S.teams) S.teams = Array.from({ length: 10 }, function (_, i) { return { name: '隊伍 ' + (i + 1), slots: [null, null, null, null, null, null] }; });
  try { S.prog = JSON.parse(localStorage.getItem(key('prog')) || 'null'); } catch (e) { S.prog = null; }
  if (!S.prog) S.prog = { adv: {}, tower: 0, matStages: {} };
  try { S.support = JSON.parse(localStorage.getItem(key('support')) || '[]'); } catch (e) { S.support = []; }
  bindWallet(S.inv);
}
/* 星願券、星辰碎片改由統一錢包（zodiac_wallet_<帳號>）保存；S.inv.tickets／S.inv.frag 只是錢包的捷徑 */
function bindWallet(inv) {
  W(); // 第一次會把舊的星願券／碎片搬進錢包
  [['tickets', 'wishTicket'], ['frag', 'starShard']].forEach(function (m) {
    delete inv[m[0]];
    Object.defineProperty(inv, m[0], { configurable: true, enumerable: false,
      get: function () { return W()[m[1]]; }, set: function (v) { A.wallet.set(m[1], v); } });
  });
}
function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function save() {
  ['cards', 'inv', 'teams', 'prog', 'support'].forEach(function (n) {
    try { localStorage.setItem(key(n), JSON.stringify(S[n])); } catch (e) { /* ignore */ }
  });
  try { localStorage.setItem('zodiac_items_' + A.user(), JSON.stringify(S.items || {})); } catch (e) { }
  syncRes();
}
function newInst(cid) { var d = cardDef(cid); return { uid: Date.now() + '_' + Math.random().toString(36).slice(2, 7), cid: cid, stage: RARITY[d.rar].init, star: RAR_STAR_MAX[RARITY[d.rar].init] - 1, enh: 0, lv: 1, xp: 0, asc: 0, locked: false }; }
function findInst(uid) { if (uid==='star-pet') return {uid:uid,cid:'pet',stage:0,star:1,lv:1}; return S.cards.find(function (c) { return c.uid === uid; }); }
function addCard(cid, silent) {
  var dup = S.cards.some(function (c) { return c.cid === cid; });
  if (dup) {
    var own = S.cards.find(function (c) { return c.cid === cid; });
    if ((own.star || 6) < 6) { S.inv.dup = S.inv.dup || {}; S.inv.dup[cid] = (S.inv.dup[cid] || 0) + 1; if (!silent) A.toast('重複卡片已保留，可用於升星'); return { dup: true, copy: true }; } // 重複卡留著升星
    S.inv.frag += RARITY[cardDef(cid).rar].frag; if (!silent) A.toast('重複卡片轉為星辰碎片'); return { dup: true };       // 已 6★：轉為碎片
  }
  var inst = newInst(cid); S.cards.push(inst); return { inst: inst };
}
function dupTxt(g, short) {
  if (g.dup) return short ? '重複 +1' : '重複取得 → 可用於升星（持有 ×' + ((S.inv.dup || {})[g.d.id] || 0) + '）';
  return short ? '碎片 +' + g.frag : '重複取得 → 星辰碎片 +' + g.frag;
}
function syncRes() { var r = $('cgRes'); if (r) r.innerHTML = resHtml(); }
function resHtml() {
  var w = W();
  return '<span><img class="res-ic" src="assets/cg/icon-ticket.png"> 星願券 <b>' + fmt(w.wishTicket) + '</b></span><span><img class="res-ic" src="assets/cg/ic-crystal2.png"> 星辰碎片 <b>' + fmt(w.starShard) + '</b></span>' +
    '<span><img class="res-ic" src="assets/cg/icon-coin.png"> 星光幣 <b>' + fmt(w.starCoin) + '</b></span><span><img class="res-ic" src="assets/cg/icon-diamond.png"> 星鑽 <b>' + fmt(w.starGem) + '</b></span>';
}

/* ---------- 介面骨架 ---------- */
function open(page) {
  if (!$('cgRoot')) { var r = document.createElement('div'); r.id = 'cgRoot'; document.body.appendChild(r); }
  load();
  if (S.inv.signDay !== today()) { // 每日簽到：星願券 +1
    S.inv.signDay = today(); A.wallet.add('wishTicket', 1); save();
    setTimeout(function () { A.toast('🌟 每日簽到獲得星願券 ×1'); }, 400);
  }
  syncRes(); probeBattleAssets();
  $('cgRoot').classList.add('open');
  go(page || 'menu');
}
function close() { $('cgRoot').classList.remove('open'); }
function go(page) { S.page = page; render(); }
function head(title, back) {
  return '<div class="cg-top"><button class="cg-back" onclick="CG.go(\'menu\')">← 返回</button><h2>' + title + '</h2><div class="cg-res" id="cgRes">' + resHtml() + '</div><button class="cg-close" onclick="CG.close()">✕ 關閉</button></div>';
}
function render() {
  var r = $('cgRoot');
  var fns = { menu: pgMenu, dex: pgDex, cards: pgCards, summon: pgSummon, team: pgTeam, power: pgForge, evolve: pgForge, ascend: pgAscend, adv: pgAdv, isles: pgIsles, tower: pgTower, mats: pgMats, shop: pgShop, col: pgCol };
  r.classList.toggle('pg-summon', S.page === 'summon');
  r.innerHTML = (fns[S.page] || pgMenu)();
  if (S.page === 'summon') fitSummon();
  bind();
}
function bind() { /* page-specific listeners via onclick=CG.* */ }

/* ---------- 卡片小元件 ---------- */
function starsHtml(n) { var h = ''; for (var i = 0; i < n; i++) h += '<img src="assets/cg/star-gem.png" alt="">'; return h; }
function cardCell(d, inst, opts) {
  opts = opts || {};
  var cls = 'cg-card fr r-' + d.rar + (opts.unowned ? ' unowned' : '');
  var lv = inst ? '<span class="lv">Lv.' + inst.lv + '</span>' : '';
  var lock = inst && inst.locked ? '<span class="lock">🔒</span>' : '';
  var st = inst ? instStats(inst) : { stars: RARITY[d.rar].init + 2 };
  var face = opts.sil ? '<img class="art" src="assets/cg/card-sil.png" alt="">' : faceImg(d, null, inst ? inst.stage : null);
  var bd = opts.sil ? '' : '<img class="elbd" src="assets/battle/badge-' + d.el + '.png" alt="">';
  return '<button class="' + cls + '" onclick="CG.cardInfo(' + d.id + (inst ? ',\'' + inst.uid + '\'' : '') + ')">' +
    '<div class="cf rf-' + d.rar + '"><div class="inner el-' + d.el + '">' + face + '</div>' + bd + lv + lock +
    '<div class="stars">' + starsHtml(st.stars) + '</div></div>' +
    '<div class="nm">' + (opts.sil ? '？？？' : esc(d.zh)) + '</div>' +
    '<div class="info">' + ELEMENTS[d.el].name + ' · ' + d.race + '</div></button>';
}
function modal(html) {
  var m = document.createElement('div');
  m.className = 'cg-modal'; m.innerHTML = '<div class="box">' + html + '</div>';
  m.addEventListener('click', function (e) { if (e.target === m) m.remove(); });
  document.body.appendChild(m); return m;
}
window.CG = { open: open, close: close, go: go };

/* ---------- 主選單 ---------- */
function pgMenu() {
  var main = [
    ['adv', '<img class="mi" src="assets/cg/ico2-shield.png" alt="">', '冒險關卡', '星光森林'], ['tower', '<img class="mi" src="assets/cg/ico2-crown.png" alt="">', '挑戰之塔', '100 層試煉'],
    ['team', '<img class="mi" src="assets/cg/ico2-party.png" alt="">', '隊伍編成', '6 人隊伍'],
    ['summon', '<img class="mi" src="assets/cg/ico2-crystal.png" alt="">', '召喚（抽卡）', '獲得新卡牌'],
    ['dex', '<img class="mi" src="assets/cg/ico2-book.png" alt="">', '卡片圖鑑', '收藏進度'],
    ['mats', '<img class="mi" src="assets/cg/res-chest.png" alt="">', '素材關卡', '進化素材']
  ];
  var nav = [['menu', '<img class="ni" src="assets/cg/ico-castle.png" alt="">', '主頁'], ['cards', '<img class="ni" src="assets/cg/ico-hero.png" alt="">', '卡片'], ['power', '<img class="ni" src="assets/cg/ico2-up.png" alt="">', '強化'], ['evolve', '<img class="ni" src="assets/cg/res-cluster.png" alt="">', '進化'], ['ascend', '<img class="ni" src="assets/cg/res-gem.png" alt="">', '昇華'], ['shop', '<img class="ni" src="assets/cg/res-ticket.png" alt="">', '兌換'], ['col', '<img class="ni" src="assets/cg/ico2-chest.png" alt="">', '收藏']];
  return head('星辰守護戰') + '<div class="cg-body hub-body"><div class="hub-main">' +
    main.map(function (i) {
      return '<button class="hub-big" onclick="CG.go(\'' + i[0] + '\')">' +
        (i[1].indexOf('<img') === 0 ? i[1] : '<span class="hub-ico">' + i[1] + '</span>') +
        '<b>' + i[2] + '</b><small>' + i[3] + '</small></button>';
    }).join('') + '</div><div class="hub-nav">' +
    nav.map(function (i) { return '<button class="hub-nbtn" onclick="CG.go(\'' + i[0] + '\')">' + i[1] + '<span>' + i[2] + '</span></button>'; }).join('') +
    '</div></div>';
}

/* ---------- 圖鑑 ---------- */
var dexF = { el: '', rar: '', own: '' };
function myCell(d, inst) {
  var rr = inst ? curRar(inst) : d.rar, fr = '<img class="frm" src="assets/cg/frame3-' + rr.toLowerCase() + '.png" alt="">';
  var elb = '<img class="elb" src="assets/battle/badge-' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '">';
  var sub = '<small class="sub">' + ELEMENTS[d.el].name + '・' + d.race + '</small>';
  if (!inst) {
    return '<button class="mc2 off r-' + d.rar + ' el-' + d.el + '" onclick="CG.dexTip(' + d.id + ')">' +
      '<div class="fw"><div class="pic"><img class="sil" src="assets/cg/card-sil.png" alt=""><b class="q">?</b></div>' + fr +
      '<span class="no">No.' + d.id + '</span>' + elb + '<span class="nm">？？？</span></div>' + sub + '</button>';
  }
  var st = instStats(inst), sup = S.support.indexOf(inst.uid) >= 0;
  return '<button class="mc2 r-' + rr + ' el-' + d.el + (d.fx ? ' has-fx fxc-' + d.fx : '') + '" onclick="CG.cardInfo(' + d.id + ',\'' + inst.uid + '\')" title="' + esc(d.zh) + '">' +
    '<div class="fw"><div class="pic"><img class="' + (d.art ? 'full' : 'baked') + '" src="' + faceOf(d, inst.stage) + '" alt="" loading="lazy">' + fxHtml(d) + '</div>' + fr +
    '<span class="lv">Lv.<b>' + inst.lv + '</b></span>' +
    (st.stars < st.starMax ? '<span class="xs">' + st.stars + '/' + st.starMax + '★</span>' : '') +
    (inst.locked ? '<i class="lk" title="已鎖定">🔒</i>' : '') + (sup ? '<i class="sp" title="學習支援隊">📖</i>' : '') +
    elb + '<span class="nm">' + esc(d.zh) + '</span></div>' + sub + '</button>';
}
function pgDex() {
  var owned = {};
  S.cards.forEach(function (c) { owned[c.cid] = true; });
  var have = CARDS.filter(function (d) { return owned[d.id]; }).length;
  var list = CARDS.filter(function (d) {
    return (!dexF.el || d.el === dexF.el) && (!dexF.rar || d.rar === dexF.rar) &&
      (!dexF.own || (dexF.own === 'y') === !!owned[d.id]);
  });
  var chip = function (k, v, label, n) { return '<button class="' + (dexF[k] === v ? 'on' : '') + '" onclick="CG.dexFilter(\'' + k + '\',\'' + v + '\')">' + label + (n != null ? '<i>' + n + '</i>' : '') + '</button>'; };
  var cntEl = function (e) { return CARDS.filter(function (d) { return d.el === e && owned[d.id]; }).length + '/' + CARDS.filter(function (d) { return d.el === e; }).length; };
  var pct = Math.round(have / CARDS.length * 100);
  return head('卡牌圖鑑（' + have + ' / ' + CARDS.length + '）') + '<div class="cg-body"><div class="mc-page">' +
    '<div class="dx-prog"><span>收藏進度</span><div class="bar"><i style="width:' + pct + '%"></i></div><b>' + have + ' / ' + CARDS.length + '（' + pct + '%）</b></div>' +
    '<div class="mc-bar"><div class="mc-chips">' + chip('el', '', '全部屬性') +
      EKEYS.map(function (e) { return chip('el', e, '<img src="assets/battle/badge-' + e + '.png" alt="">' + ELEMENTS[e].name, cntEl(e)); }).join('') + '</div></div>' +
    '<div class="mc-bar"><div class="mc-chips">' + chip('rar', '', '全部稀有度') + ['SSR', 'SR', 'R', 'N'].map(function (r) { return chip('rar', r, r); }).join('') + '</div>' +
      '<div class="mc-chips">' + chip('own', '', '全部') + chip('own', 'y', '已取得') + chip('own', 'n', '未取得') + '</div></div>' +
    (list.length ? '<div class="mc-grid">' + list.map(function (d) { return myCell(d, S.cards.find(function (c) { return c.cid === d.id; })); }).join('') + '</div>'
      : '<div class="mc-empty"><p>沒有符合條件的卡牌。</p></div>') + '</div></div>';
}
function sel(id, opts, cur, fn) {
  return '<select id="' + id + '" onchange="' + (fn || 'CG.dexFilter()') + '">' + opts.map(function (o) {
    return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>';
  }).join('') + '</select>';
}
CG.dexFilter = function (k, v) { dexF[k] = v; render(); };
CG.dexTip = function (id) { var d = cardDef(id); A.toast('No.' + id + ' 尚未取得（' + d.rar + '・' + ELEMENTS[d.el].name + '屬性），可透過' + d.get + '獲得'); };

/* ---------- 我的卡牌 ---------- */
var cardF = { el: '', sort: 'rar' };
function pgCards() {
  var RK = { SSR: 3, SR: 2, R: 1, N: 0 };
  var list = S.cards.slice().sort(function (a, b) {
    var da = cardDef(a.cid), db = cardDef(b.cid);
    if (cardF.sort === 'atk') return instStats(b).atk - instStats(a).atk;
    if (cardF.sort === 'hp') return instStats(b).hp - instStats(a).hp;
    if (cardF.sort === 'lv') return b.lv - a.lv;
    return RK[db.rar] - RK[da.rar] || da.id - db.id;
  }).filter(function (c) { return !cardF.el || cardDef(c.cid).el === cardF.el; });
  var cnt = {}; S.cards.forEach(function (c) { var e = cardDef(c.cid).el; cnt[e] = (cnt[e] || 0) + 1; });
  var chip = function (k, v, label, on, n) { return '<button class="' + (on ? 'on' : '') + '" onclick="CG.cardFilter(\'' + k + '\',\'' + v + '\')">' + label + (n != null ? '<i>' + n + '</i>' : '') + '</button>'; };
  return head('我的卡牌（' + S.cards.length + ' 張）') + '<div class="cg-body"><div class="mc-page cards"><i class="dc dc-ring"></i><img class="dc dc-castle" src="assets/lg-castle.png" alt=""><img class="dc dc-lantern" src="assets/lg-lantern.png" alt=""><img class="dc dc-crystal" src="assets/cg/ic-crystal2.png" alt="">' +
    '<div class="mc-bar"><div class="mc-chips">' + chip('el', '', '全部', !cardF.el, S.cards.length) +
      EKEYS.map(function (e) { return chip('el', e, '<img src="assets/cg/orb-' + e + '.png" alt="">' + ELEMENTS[e].name, cardF.el === e, cnt[e] || 0); }).join('') + '</div>' +
      '<div class="mc-sort"><span>排序</span>' + [['rar', '稀有度'], ['lv', '等級'], ['atk', '攻擊'], ['hp', '生命']].map(function (s) { return chip('sort', s[0], s[1], cardF.sort === s[0]); }).join('') + '</div></div>' +
    (list.length ? '<div class="mc-grid">' + list.map(function (c) { return myCell(cardDef(c.cid), c); }).join('') + '</div>'
      : '<div class="mc-empty"><img src="assets/cg/obj-cardback.png" alt=""><p>' + (S.cards.length ? '這個屬性還沒有卡牌。' : '還沒有卡牌，先去星願召喚吧！') + '</p>' +
        (S.cards.length ? '' : '<button class="ci-btn gold" onclick="CG.go(\'summon\')">前往星願召喚</button>') + '</div>') + '</div></div>';
}
CG.cardFilter = function (k, v) { cardF[k] = v; render(); };
$('cgRoot');

/* 卡片詳情 */
/* ---------- 角色主題曲（Web Audio 即時合成，每張卡依屬性、稀有度、編號產生專屬旋律） ---------- */
var CardMusic = (function () {
  var endT = null, ctx = null, master = null, verb = null, echo = null, timer = null, cur = null, ev = [], idx = 0, loopStart = 0, spb = .5, loopBeats = 32;
  var STYLE = {
    fire:  { scale: [0, 2, 4, 5, 7, 9, 11], root: 62, bpm: 124, lead: 'saw',   bass: 'drive', name: '烈焰進行曲' },
    water: { scale: [0, 2, 4, 6, 7, 9, 11], root: 65, bpm: 80,  lead: 'bell',  bass: 'wave',  name: '深海搖籃曲' },
    wood:  { scale: [0, 2, 4, 5, 7, 9, 11], root: 67, bpm: 96,  lead: 'flute', bass: 'walk',  name: '森林小調' },
    light: { scale: [0, 2, 4, 5, 7, 9, 11], root: 60, bpm: 104, lead: 'bell',  bass: 'pulse', name: '星光讚歌' },
    dark:  { scale: [0, 2, 3, 5, 7, 8, 11], root: 57, bpm: 72,  lead: 'soft',  bass: 'wave',  name: '月影夜曲' }
  };
  var PROG = [[0, 5, 3, 4], [0, 3, 4, 0], [0, 4, 5, 3], [5, 3, 0, 4], [0, 2, 3, 4], [0, 5, 1, 4]];
  var RHY = [[0, 1, 2, 3], [0, 1.5, 2, 3], [0, .5, 1, 2, 3], [0, 1, 1.5, 2.5, 3], [0, 2, 2.5, 3, 3.5], [0, .75, 1.5, 2, 3]];
  function rng(seed) { var s = seed * 9301 + 49297; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function init() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // 簡易殘響：衰減雜訊脈衝
    verb = ctx.createConvolver(); var len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) { var dd = ir.getChannelData(c); for (var i = 0; i < len; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    verb.buffer = ir; var vg = ctx.createGain(); vg.gain.value = .35; verb.connect(vg); vg.connect(master);
    echo = ctx.createDelay(1); var fb = ctx.createGain(); fb.gain.value = .32; var eg = ctx.createGain(); eg.gain.value = .3;
    echo.connect(fb); fb.connect(echo); echo.connect(eg); eg.connect(master);
    return true;
  }
  function voice(t, f, dur, kind, vol, wet) {
    var mix = ctx.createGain(), oscs = [], filt = null, a = .01, rel = .25;
    var mk = function (type, freq, gain) { var o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = freq; og.gain.value = gain; o.connect(og); og.connect(mix); oscs.push(o); return o; };
    var lp = function (fq) { filt = ctx.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = fq; };
    if (kind === "bell") { mk("sine", f, 1); mk("sine", f * 2.76, .25); mk("sine", f * 5.4, .08); a = .005; rel = dur * 1.6 + .6; }
    else if (kind === "pluck") { mk("triangle", f, 1); mk("sine", f * 2, .2); a = .005; rel = .5; }
    else if (kind === "flute") { var o = mk("triangle", f, 1); mk("sine", f * 2, .12); var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.value = f * .012; l.connect(lg); lg.connect(o.frequency); oscs.push(l); a = .06; rel = .3; }
    else if (kind === "saw") { mk("sawtooth", f, .5); mk("sawtooth", f * 1.005, .5); lp(2200); a = .02; rel = .18; }
    else if (kind === "soft") { mk("square", f, .35); mk("sine", f, .6); lp(1300); a = .04; rel = .4; }
    else if (kind === "pad") { mk("sawtooth", f, .25); mk("sawtooth", f * 1.008, .25); mk("sine", f / 2, .4); lp(900); a = .5; rel = 1.2; }
    else if (kind === "bass") { mk("triangle", f, 1); mk("sine", f / 2, .5); rel = .15; }
    else mk("sine", f, 1);
    var env = ctx.createGain();
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vol, t + a);
    env.gain.setTargetAtTime(vol * .7, t + a, dur * .4 + .05); env.gain.setTargetAtTime(0, t + dur, rel / 4);
    if (filt) { mix.connect(filt); filt.connect(env); } else mix.connect(env);
    env.connect(master); if (wet) { env.connect(verb); if (wet > 1) env.connect(echo); }
    oscs.forEach(function (o) { o.start(t); o.stop(t + dur + rel + .2); });
  }
  function compose(d) {
    var S0 = STYLE[d.el], r = rng(d.id * 7 + 3), rk = { N: 0, R: 1, SR: 2, SSR: 3 }[d.rar];
    var root = S0.root + Math.floor(r() * 5) - 2, bpm = S0.bpm + Math.floor(r() * 13) - 6, sc = S0.scale;
    var prog = PROG[Math.floor(r() * PROG.length)], rhy = [RHY[Math.floor(r() * RHY.length)], RHY[Math.floor(r() * RHY.length)]];
    var deg = function (n, oct) { var o = Math.floor(n / 7); return root + oct * 12 + o * 12 + sc[((n % 7) + 7) % 7] - 12; };
    var out = [], pos = 2 + Math.floor(r() * 3);
    var NB = Math.max(3, Math.min(5, Math.round(10 / (4 * 60 / bpm)))); // 約 10 秒
    for (var bar = 0; bar < NB; bar++) {
      var c = bar === NB - 1 ? 0 : prog[bar % 4], t0 = bar * 4, tones = [c, c + 2, c + 4];
      // 低音
      if (S0.bass === 'drive') for (var i = 0; i < 8; i++) out.push([t0 + i * .5, .4, hz(deg(c, -1)), 'bass', .22, 0]);
      else if (S0.bass === 'walk') [0, 1, 2, 3].forEach(function (b) { out.push([t0 + b, .8, hz(deg(c + [0, 2, 4, 2][b], -1)), 'bass', .2, 0]); });
      else if (S0.bass === 'pulse') [0, 2].forEach(function (b) { out.push([t0 + b, 1.6, hz(deg(c, -1)), 'bass', .22, 0]); });
      else out.push([t0, 3.6, hz(deg(c, -1)), 'bass', .2, 1]);
      // 和聲墊（R 以上）
      if (rk >= 1) tones.forEach(function (n) { out.push([t0, 3.9, hz(deg(n, 0)), 'pad', .05, 1]); });
      // 琶音（SR 以上）
      if (rk >= 2) for (var k = 0; k < 8; k++) out.push([t0 + k * .5, .45, hz(deg(tones[k % 3] + (k > 3 ? 7 : 0), 0)), 'pluck', .07, 2]);
      // 高音鈴光（SSR）
      if (rk >= 3) { out.push([t0, 2, hz(deg(tones[Math.floor(r() * 3)], 2)), 'bell', .06, 2]); if (bar % 2) out.push([t0 + 2.5, 1.5, hz(deg(tones[2], 2)), 'bell', .045, 2]); }
      // 旋律：隨機漫步、偏好和弦音；後半段變奏
      var pat = bar === NB - 1 ? [0, 1, 2] : rhy[bar >= Math.ceil(NB / 2) ? 1 : 0];
      pat.forEach(function (b, j) {
        var step = Math.floor(r() * 5) - 2; pos += step;
        if (j === 0 || r() < .45) { var near = tones.map(function (x) { return x + 7 * Math.round((pos - x) / 7); }); pos = near.reduce(function (p, q) { return Math.abs(q - pos) < Math.abs(p - pos) ? q : p; }); }
        pos = Math.max(-1, Math.min(10, pos));
        var nb = j + 1 < pat.length ? pat[j + 1] : 4, dur = (nb - b) * .92;
        if (bar === NB - 1 && j === pat.length - 1) { pos = 7; dur = 4 - b + 1.5; }
        out.push([t0 + b, dur, hz(deg(pos, 1)), S0.lead, S0.lead === 'saw' ? .09 : .14, d.el === 'water' ? 2 : 1]);
      });
    }
    // 結尾：主和弦長音＋鈴聲
    var te = (NB - 1) * 4 + 2;
    [0, 2, 4].forEach(function (n) { out.push([te, 3.5, hz(deg(n, 0)), 'pad', .06, 1]); });
    out.push([te, 3, hz(deg(7, 1)), 'bell', .08, 2]);
    out.sort(function (a, b) { return a[0] - b[0]; });
    return { ev: out, spb: 60 / bpm, name: S0.name, bpm: bpm, beats: NB * 4, secs: Math.round(NB * 4 * 60 / bpm * 10) / 10 };
  }
  function tick() {
    var ahead = ctx.currentTime + .35;
    while (true) {
      var e = ev[idx], t = loopStart + e[0] * spb;
      if (t > ahead) break;
      if (t >= ctx.currentTime - .05) voice(t, e[2], e[1] * spb, e[3], e[4], e[5]);
      idx++;
      if (idx >= ev.length) { clearInterval(timer); timer = null; var left = loopStart + loopBeats * spb - ctx.currentTime + 2.2; endT = setTimeout(function () { api.stop(); }, left * 1000); return; }
    }
  }
  var api = {
    muted: (function () { try { return localStorage.getItem('zodiac_cg_music') === 'off'; } catch (e) { return false; } })(),
    current: function () { return cur; },
    info: function (d) { var m = compose(d); return { name: m.name, bpm: m.bpm, secs: m.secs }; },
    play: function (d) {
      if (api.muted || !init()) return;
      if (cur === d.id && (timer || endT)) return;
      api.stop(true);
      var m = compose(d); ev = m.ev; spb = m.spb; loopBeats = m.beats; idx = 0; cur = d.id;
      if (ctx.state === 'suspended') ctx.resume();
      echo.delayTime.value = spb * .75;
      loopStart = ctx.currentTime + .12;
      master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime); master.gain.linearRampToValueAtTime(.5, ctx.currentTime + .8);
      timer = setInterval(tick, 90); tick();
      document.querySelectorAll('.cv-music').forEach(function (b) { b.classList.add('on'); });
    },
    stop: function (quick) {
      if (timer) { clearInterval(timer); timer = null; }
      if (endT) { clearTimeout(endT); endT = null; }
      if (ctx && master) { var t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + (quick ? .08 : .6)); }
      cur = null;
      document.querySelectorAll('.cv-music').forEach(function (b) { b.classList.remove('on'); });
    },
    duck: function (on) { if (ctx && master && cur) { var t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(on ? .12 : .5, t + .2); } }
  };
  return api;
})();
CG.music = function (cid) {
  if (CardMusic.current() === cid) { CardMusic.muted = true; CardMusic.stop(true); }
  else { CardMusic.muted = false; CardMusic.play(cardDef(cid)); }
  try { localStorage.setItem('zodiac_cg_music', CardMusic.muted ? 'off' : 'on'); } catch (e) { }
};
/* ---------- 角色配音（瀏覽器語音合成：英文台詞＋中英字幕） ---------- */
var CardVoice = (function () {
  var KEY = 'zodiac_cg_voice', lastGreet = { id: 0, t: 0 }, pokeN = {};
  var ELN = { fire: 'fire', water: 'water', wood: 'the forest', light: 'light', dark: 'shadow' };
  var ELZ = { fire: '火焰', water: '流水', wood: '森林', light: '星光', dark: '暗影' };
  var JOB = {
    騎士: ['I am the {en}. My shield is yours.', '我是{zh}，我的盾就是你的盾。'],
    戰士: ['{en}, ready for battle!', '{zh}，隨時準備出擊！'],
    法師: ['Words are magic. Let\'s learn together!', '文字就是魔法，我們一起學習吧！'],
    學者: ['Every new word is a little star. Let\'s collect them!', '每個新單字都是一顆小星星，一起收集吧！'],
    祭司: ['May the light guide your studies.', '願光芒指引你的學習之路。'],
    刺客: ['Quick and quiet... just like learning new words.', '又快又安靜……就像偷偷學會新單字一樣。'],
    弓箭手: ['Aim high, and never give up!', '目標放高，永不放棄！'],
    元素使: ['Feel the power of {el}!', '感受{elz}的力量吧！'],
    守護者: ['I will protect you on your journey.', '我會守護你的旅程。'],
    召喚師: ['Together, we can call the stars.', '只要在一起，我們就能召喚星辰。']
  };
  var RACE_POKE = {
    獸族: [['Hey, that tickles!', '嘿，好癢喔！'], ['Pat me again!', '再摸摸我嘛！']],
    幻獸族: [['Hehe, do you want to fly with me?', '嘻嘻，要跟我一起飛嗎？'], ['Hey, that tickles!', '嘿，好癢喔！']],
    龍族: [['Do not wake the dragon... unless you study first.', '別吵醒巨龍……除非你先念完書。'], ['A dragon never forgets a word. Can you?', '巨龍從不忘記單字，你也可以嗎？']],
    魔族: [['Ha! You are brave to touch me.', '哈！敢碰我，你膽子不小。'], ['Darkness is just a lesson you have not learned yet.', '黑暗只是你還沒學會的一課。']],
    神族: [['Patience, young one. Knowledge takes time.', '耐心點，孩子，知識需要時間。']],
    星靈族: [['Twinkle, twinkle! Did you see me shine?', '閃閃亮亮！你看到我在發光嗎？']],
    元素族: [['Whoosh! I can not stay still!', '咻！我一刻也停不下來！']],
    妖精族: [['Hehe, you found me!', '嘻嘻，被你找到了！']]
  };
  var CUSTOM = {
    49: { greet: ['Under the moon, every wish can come true.', '在月光下，每個願望都能實現。'],
          poke: [['Nine tails, one heart... do you like stories?', '九條尾巴，一顆心……你喜歡聽故事嗎？'], ['Shh... the moon is listening.', '噓……月亮正在聽呢。']],
          summon: ['The moon brought me to you. Shall we begin?', '是月亮帶我來到你身邊的，我們開始吧？'] },
    20: { greet: ['You are not alone. The sea is with you.', '你並不孤單，大海與你同在。'],
          poke: [['Listen... can you hear the waves? They say "Keep going."', '聽……你聽見海浪了嗎？它們在說「繼續前進」。'], ['Even the deepest sea has a shore. Never give up.', '再深的海也有岸，永遠別放棄。']],
          summon: ['From the deep ocean, I have come to guide you home.', '我從深海而來，引領你回家。'] },
    9: { greet: ['Even if you fall, rise again like fire!', '就算跌倒，也要像火焰一樣再次升起！'],
         poke: [['My feathers are warm, aren\'t they?', '我的羽毛很溫暖吧？'], ['Burn bright, little one!', '小傢伙，燃燒得更耀眼吧！']],
         summon: ['From the ashes, I rise for you!', '我從灰燼中為你重生！'] }
  };
  /* 各階段（N/R/SR/SSR）召喚台詞：階段越高句子越難 */
  var TIER_LINES = {
    21: [['Nice to meet you! I\'m the Forest Fawn.', '很高興認識你！我是森林小鹿。'], ['Let\'s explore the forest together!', '讓我們一起探索森林吧！'], ['I\'ll protect our forest with my magic.', '我會用魔法守護我們的森林。'], ['With the power of nature, we\'ll overcome every challenge!', '藉由大自然的力量，我們將克服每一項挑戰！']],
    12: [['Hello! I\'m your new friend.', '你好！我是你的新朋友。'], ['Let\'s make some ice magic!', '讓我們施展冰雪魔法吧！'], ['My crystal power will protect you.', '我的水晶力量將會保護你。'], ['The power of eternal frost is on our side!', '永恆冰霜的力量與我們同在！']],
    31: [['Hello! I\'m the Star Elf.', '你好！我是星光精靈。'], ['Follow the stars with me!', '跟著我一起追尋星星吧！'], ['May the starlight guide your way.', '願星光指引你的道路。'], ['Together, we\'ll illuminate the entire universe!', '讓我們一起照亮整個宇宙！']],
    49: [['Nice to meet you, adventurer.', '很高興認識你，冒險者。'], ['The moon is beautiful tonight.', '今晚的月亮真美。'], ['Let the moonlight protect your dreams.', '讓月光守護你的夢想。'], ['By the power of the moon, I shall stand beside you.', '憑藉月亮的力量，我將與你並肩同行。']]
  };
  var KIND_LINES = {
    dup: [['Hello again! I grow stronger with you.', '又見面了！和你在一起我變得更強了。'], ['We meet again! Let\'s keep learning together.', '我們又見面了！一起繼續學習吧！'], ['I\'m back, and I\'m ready for a new adventure!', '我回來了，準備好迎接新的冒險！']],
    evolve: [['I evolved! Thank you for believing in me.', '我進化了！謝謝你相信我。'], ['I feel a new power inside my heart!', '我感覺到心中湧出新的力量！'], ['Look! I\'m stronger than ever!', '你看！我比以前更強了！']],
    win: [['We did it! Great teamwork!', '我們成功了！合作得真好！'], ['Victory! Your English is getting better!', '勝利！你的英文越來越好了！'], ['Well done! Let\'s learn a new word next time.', '做得好！下次一起學新單字吧！']]
  };
  var LOW = /龍族|魔族/, HIGH = /星靈族|元素族|妖精族/;
  function fill(p, d) {
    var r = function (s) { return s.replace(/\{en\}/g, d.en).replace(/\{zh\}/g, d.zh).replace(/\{el\}/g, ELN[d.el]).replace(/\{elz\}/g, ELZ[d.el]).replace(/\{word\}/g, d.word); };
    return [r(p[0]), r(p[1])];
  }
  function lines(d, kind, tier) {
    var c = CUSTOM[d.id] || {};
    if (kind === 'summon' && tier != null && TIER_LINES[d.id]) return TIER_LINES[d.id][Math.max(0, Math.min(3, tier))];
    if (KIND_LINES[kind]) return fill(KIND_LINES[kind][d.id % KIND_LINES[kind].length], d);
    if (kind === 'greet') return fill(c.greet || JOB[d.job] || ['Hello! I am the {en}.', '你好！我是{zh}。'], d);
    if (kind === 'summon') return fill(c.summon || (d.rar === 'SSR' ? ['Finally, we meet! I am the {en}.', '終於見面了！我是{zh}。'] : d.rar === 'SR' ? ['The {en} has arrived!', '{zh}登場！'] : ['Nice to meet you! I\'m the {en}.', '很高興認識你！我是{zh}。']), d);
    var pool = (c.poke || RACE_POKE[d.race] || []).concat([['Today\'s word is {word}. Say it with me: {word}!', '今天的單字是 {word}，跟我一起念：{word}！']]);
    var n = pokeN[d.id] = ((pokeN[d.id] || 0) + 1) % pool.length;
    return fill(pool[n], d);
  }
  /* 角色聲線分類：child 童聲／male 男聲／female 女聲 */
  function cat(d) {
    if (d.id === 49 || d.id === 9) return 'female';
    if (d.id === 20) return 'male';
    if (HIGH.test(d.race) || (/獸族/.test(d.race) && (d.rar === 'N' || d.rar === 'R'))) return 'child';
    return (/騎士|戰士|守護者/.test(d.job) || LOW.test(d.race)) ? 'male' : 'female';
  }
  function params(d) {
    var p = 1, r = 1, c = cat(d);
    if (LOW.test(d.race)) { p = 0.7; r = 0.9; }
    else if (d.race === '神族') { p = 0.92; r = 0.88; }
    else if (c === 'child') { p = 1.25; r = 1.05; }
    else if (/獸族/.test(d.race)) { p = 1.15; r = 1.05; }
    if (d.id === 49) { p = 1.05; r = 0.9; }
    if (d.id === 20) { p = 0.7; r = 0.85; }
    if (d.id === 9) { p = 1.08; r = 1; }
    p += ((d.id * 37) % 7 - 3) * 0.025; r += ((d.id * 13) % 5 - 2) * 0.03; // 同類角色也略有不同（音高＋語速）
    return { pitch: Math.max(0.1, Math.min(2, p)), rate: r, cat: c };
  }
  var FEM = /female|aria|jenny|\bana\b|michelle|emma|ava|sonia|libby|maisie|natasha|clara|neerja|molly|emily|leah|luna|\byan\b|rosa|zira|susan|hazel|samantha|karen|victoria|elizabeth|nancy|sara|jane|amber|ashley|cora|monica|aoife|catherine|imani|ezinne/i;
  var MAL = /male|guy|christopher|eric|roger|steffan|andrew|brian|ryan|thomas|william|liam|connor|mitchell|prabhat|\bsam\b|wayne|davis|tony|jason|mark|david|george|james|ken|chilemba|abeo|elimu|luke|duncan|kenneth/i;
  var KID = /\bana\b|maisie/i, NAT = /natural|neural|online/i;
  var rankCache = null;
  function rankOf(d) { // 同類角色依序分配不同聲音
    if (!rankCache) { rankCache = {}; var cnt = {}; CARDS.slice().sort(function (a, b) { return ({ SSR: 0, SR: 1, R: 2, N: 3 })[a.rar] - ({ SSR: 0, SR: 1, R: 2, N: 3 })[b.rar] || a.id - b.id; }).forEach(function (x) { var c = cat(x); cnt[c] = cnt[c] || 0; rankCache[x.id] = cnt[c]++; }); }
    return rankCache[d.id] || 0;
  }
  function voicePool(c) {
    var vs = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter(function (v) { return /^en/i.test(v.lang); });
    var gen = function (v) { return KID.test(v.name) ? 'child' : FEM.test(v.name) ? 'female' : MAL.test(v.name) ? 'male' : ''; };
    var nat = vs.filter(function (v) { return NAT.test(v.name); }), base = nat.length >= 4 ? nat : vs;
    var pool = base.filter(function (v) { return gen(v) === c; });
    if (c === 'child') pool = pool.concat(base.filter(function (v) { return gen(v) === 'female'; })); // 童聲不足時用女聲＋高音
    if (!pool.length) pool = base.filter(function (v) { return gen(v) === (c === 'male' ? 'male' : 'female'); });
    if (!pool.length) pool = vs;
    pool.sort(function (a, b) { return (/en-US/i.test(b.lang) - /en-US/i.test(a.lang)) || (a.name < b.name ? -1 : 1); });
    return { pool: pool, natural: base === nat };
  }
  function pickVoice(d, pr) {
    var vp = voicePool(pr.cat); if (!vp.pool.length) return null;
    var v = vp.pool[rankOf(d) % vp.pool.length];
    if (vp.natural) pr.pitch = 1 + (pr.pitch - 1) * 0.5; // AI 自然語音音高微調即可，保持好聽
    return v;
  }
  if (window.speechSynthesis) try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = function () { }; } catch (e) { }
  function bubble(host, ln) {
    if (!host) return null;
    var old = host.querySelector('.cv-bubble'); if (old) old.remove();
    var b = document.createElement('div'); b.className = 'cv-bubble';
    b.innerHTML = '<b>' + esc(ln[0]) + '</b><small>' + esc(ln[1]) + '</small>';
    host.appendChild(b);
    return b;
  }
  var api = {
    muted: (function () { try { return localStorage.getItem(KEY) === '0'; } catch (e) { return false; } })(),
    lines: lines,
    speak: function (d, text, o) { // 任意英文句子用角色聲音唸：可慢速、逐字標示
      o = o || {}; if (api.muted && !o.force) return;
      try {
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text), pr = params(d), v = pickVoice(d, pr);
        u.lang = 'en-US'; if (v) u.voice = v; u.pitch = pr.pitch; u.rate = pr.rate * (o.slow ? .62 : 1); u.volume = Sfx.get('vVoice');
        CardMusic.duck(true); Sfx.duck(true);
        u.onstart = function () { if (o.onstart) o.onstart(); };
        u.onboundary = function (e) { if (e.name === 'word' && o.onword) o.onword(e.charIndex); };
        u.onend = u.onerror = function () { CardMusic.duck(false); Sfx.duck(false); if (o.onend) o.onend(); };
        speechSynthesis.speak(u);
      } catch (e) { if (o.onend) o.onend(); }
    },
    say: function (d, kind, host, force, tier) {
      var ln = lines(d, kind, tier), b = bubble(host, ln), done = false;
      var end = function () { if (done) return; done = true; CardMusic.duck(false); Sfx.duck(false); if (b) { b.classList.add('out'); setTimeout(function () { b.remove(); }, 600); } };
      if (api.muted && !force) { setTimeout(end, 3200); return; }
      try {
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(ln[0]), pr = params(d), v = pickVoice(d, pr);
        u.lang = 'en-US'; if (v) u.voice = v; u.pitch = pr.pitch; u.rate = pr.rate; u.volume = Sfx.get('vVoice');
        CardMusic.duck(true); Sfx.duck(true);
        u.onend = u.onerror = function () { setTimeout(end, 900); };
        speechSynthesis.speak(u);
        setTimeout(end, 9000); // 保險：語音沒回應時字幕也會消失
      } catch (e) { setTimeout(end, 3200); }
    },
    greet: function (d, host) {
      var now = Date.now();
      if (lastGreet.id === d.id && now - lastGreet.t < 60000) return; // 鎖定／支援隊重新開啟時不重複打招呼
      lastGreet = { id: d.id, t: now };
      setTimeout(function () { if (host && host.isConnected) api.say(d, 'greet', host); }, 900);
    }
  };
  return api;
})();
CG.voiceToggle = function (btn) {
  CardVoice.muted = !CardVoice.muted;
  try { localStorage.setItem('zodiac_cg_voice', CardVoice.muted ? '0' : '1'); } catch (e) { }
  if (CardVoice.muted) try { speechSynthesis.cancel(); } catch (e) { }
  if (btn) { btn.classList.toggle('off', CardVoice.muted); btn.textContent = CardVoice.muted ? '🔇' : '🗣️'; }
};
CG.talk = function (cid, kind) {
  var host = document.querySelector('.cv-ov .cv-art');
  CardVoice.say(cardDef(cid), kind || 'poke', host, true);
};
CG.cardInfo = function (cid, uid) {
  var d = cardDef(cid), inst = uid ? findInst(uid) : null;
  var st = instStats(inst || { cid: d.id, stage: RARITY[d.rar].init, lv: 1, asc: 0 });
  var power = Math.round(st.hp / 4 + st.atk + st.rec * 2);
  var code = d.rar + '-' + ('00' + d.id).slice(-3), mi = CardMusic.info(d);
  var q = function (s) { return esc(String(s).replace(/'/g, "\\'")); };
  var xpNeed = inst ? XP_NEED(inst.lv) : 0;
  var ov = document.createElement('div');
  ov.className = 'ci-ov cv-ov';
  ov.innerHTML = '<div class="cv-wrap" role="dialog" aria-label="' + esc(d.zh) + '">' +
    '<button class="ci-x" aria-label="關閉">✕</button>' +
    '<article class="cv r-' + d.rar + ' el-' + d.el + (d.fx ? ' has-fx fxc-' + d.fx : '') + '">' +
      '<div class="cv-art" onclick="if(!event.target.closest(\'.cv-vt\'))CG.talk(' + d.id + ')" title="點我說話"><button class="cv-vt' + (CardVoice.muted ? ' off' : '') + '" onclick="CG.voiceToggle(this)" title="角色配音 開／關" aria-label="角色配音開關">' + (CardVoice.muted ? '🔇' : '🗣️') + '</button><img class="' + (d.art ? 'full' : 'baked') + '" src="' + faceOf(d, st.stage) + '" alt="">' +
        '<i class="sp s1">✦</i><i class="sp s2">✧</i><i class="sp s3">✦</i>' + fxHtml(d) + '</div>' +
      '<div class="cv-rar">' + d.rar + '</div>' +
      '<div class="cv-cost"><b>' + st.stars + '</b><small>★</small></div>' +
      '<img class="cv-el" src="assets/battle/badge-' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '屬性">' +
      '<div class="cv-name"><i>✦</i><span><b>' + esc(d.zh) + '</b><small>' + esc(d.en) + '</small></span><i>✦</i></div>' +
      '<div class="cv-skills">' +
        '<div class="row"><em class="tag a">主動</em><span class="cd">' + d.cd + '</span><b>' + d.skill.name + '</b><p>' + d.skill.desc + '</p></div>' +
        '<div class="row"><em class="tag l">隊長</em><span class="ic">★</span><b>' + d.lead.name + '</b><p>' + d.lead.desc + '</p></div>' +
        '<div class="row"><em class="tag e">英文</em><button class="ic cv-say" onclick="CG.speak(\'' + q(d.word) + '\')" aria-label="唸單字">🔊</button><b class="en">' + esc(d.word) + '</b>' +
          '<p class="sen">' + esc(d.sentence) + ' <button class="cv-say2" onclick="CG.speak(\'' + q(d.sentence) + '\')" aria-label="唸例句">🔊</button></p></div>' +
      '</div>' +
      '<div class="cv-power"><span class="ico">✦</span><b>' + fmt(power) + '</b><small>戰力</small></div>' +
      '<div class="cv-stats"><span><i>❤</i>HP<b>' + fmt(st.hp) + '</b></span><span><i>⚔</i>ATK<b>' + fmt(st.atk) + '</b></span><span><i>✚</i>REC<b>' + fmt(st.rec) + '</b></span></div>' +
      '<div class="cv-code">' + code + '</div>' +
    '</article>' +
    '<aside class="cv-side">' +
      '<div class="cv-sh">角色資料</div>' +
      '<button class="cv-music" onclick="CG.music(' + d.id + ')" title="播放／暫停主題曲"><span class="eq"><i></i><i></i><i></i><i></i></span><span class="tx"><small>♪ 角色主題曲</small><b>' + esc(d.zh) + '・' + mi.name + '</b></span><span class="len">' + Math.round(mi.secs) + ' 秒</span><span class="pp"></span></button>' +
      (d.tiers && d.tiers.filter(Boolean).length > 1 ? '<div class="cv-tiers" aria-label="階段立繪">' + TIER_NAMES.map(function (t, i) {
        if (!d.tiers[i]) return '';
        var open = i <= tierOf(d, st.stage), now = d.tiers[i] === tierArt(d, st.stage);
        return '<button class="' + (now ? 'on' : '') + (open ? '' : ' lock') + '" onclick="CG.tierView(this,' + d.id + ',' + i + ',' + (open ? 1 : 0) + ')" title="' + t + ' 階段立繪"><img src="' + d.tiers[i] + '" alt="">' + '<b>' + t + '</b>' + (open ? '' : '<i>🔒</i>') + '</button>';
      }).join('') + '</div>' : '') +
      '<div class="cv-chips"><span class="el">' + ELEMENTS[d.el].orb + ' ' + ELEMENTS[d.el].name + '屬性</span><span>' + d.race + '</span><span>' + d.job + '</span></div>' +
      '<div class="cv-box grow" style="--emb:url(assets/battle/badge-' + d.el + '.png)">' +
        (inst ? '<div class="kv"><span>等級</span><b>Lv.' + inst.lv + '<small> / ' + st.cap + '</small></b></div>' +
            '<div class="xp"><i style="width:' + Math.min(100, inst.xp / xpNeed * 100) + '%"></i></div><small class="xpt">經驗 ' + fmt(inst.xp) + ' / ' + fmt(xpNeed) + '</small>'
          : '<div class="kv"><span>狀態</span><b class="no">尚未取得</b></div><small class="xpt">卡面數值為 Lv.1 基礎數值</small>') +
        '<div class="kv"><span>昇華</span><b class="asc">' + [1, 2, 3, 4].map(function (n) { return '<i class="' + (inst && inst.asc >= n ? 'on' : '') + '">◆</i>'; }).join('') + '<small>' + (inst ? inst.asc : 0) + ' / 4</small></b></div>' +
        (inst ? '<div class="kv"><span>強化</span><b class="asc">+' + ((inst.enh || 0) + (inst.lim || 0) * 5) + '%<small> 攻擊・生命・回復</small></b></div>' + itemUseHtml(inst, d) : '') +
        '<hr><div class="kv top"><span>取得</span><p>' + d.get + '</p></div>' +
        '<hr><div class="story"><span>📜 故事</span><p>' + d.story + '</p></div>' +
      '</div>' +
      '<div class="cv-acts' + (inst ? '' : ' one') + '"><button class="ci-btn" onclick="CG.talk(' + d.id + ')">🗣️ 說話</button>' +
        (inst ? '<button class="ci-btn" onclick="CG.lock(\'' + uid + '\')">' + (inst.locked ? '🔓 解鎖' : '🔒 鎖定') + '</button>' +
          '<button class="ci-btn" onclick="CG.toggleSupport(\'' + uid + '\')">' + (S.support.indexOf(uid) >= 0 ? '📖 移出支援隊' : '📖 加入支援隊') + '</button>' : '') +
        '<button class="ci-btn gold ci-close">關閉</button></div>' +
    '</aside></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.ci-x, .ci-close')) { ov.remove(); try { speechSynthesis.cancel(); } catch (x) { } if (!document.querySelector('.cv-ov')) CardMusic.stop(); } });
  document.body.appendChild(ov);
  CardMusic.play(d);
  CardVoice.greet(d, ov.querySelector('.cv-art'));
  if (CardMusic.current() === d.id) ov.querySelector('.cv-music').classList.add('on');
};
function itemUseHtml(inst, d) {
  var ks = ['exp_s', 'exp_m', 'exp_l', 'enh'].concat(d.rar === 'SSR' ? ['lim'] : []);
  return '<div class="cv-items"><span>使用道具</span><div>' + ks.map(function (k) {
    var it = ITEMS[k], n = itemCnt(k);
    return '<button class="' + (n ? '' : 'off') + '" ' + (n ? '' : 'disabled ') + 'onclick="CG.useItem(\'' + inst.uid + '\',\'' + k + '\')" title="' + esc(it.desc) + '"><img src="' + itemFace(k) + '" alt=""><b>' + it.zh + '</b><small>×' + n + '</small></button>';
  }).join('') + '</div><small class="hint">升星道具在「強化」頁升星時使用；屬性、專屬素材在「進化」時使用</small></div>';
}
CG.useItem = function (uid, k) {
  var c = findInst(uid), d = cardDef(c.cid), it = ITEMS[k];
  if (!c || itemCnt(k) <= 0) return;
  if (it.exp) {
    var st = instStats(c); if (c.lv >= st.cap) return A.toast('已達等級上限，請先升星');
    c.xp += it.exp; while (c.lv < st.cap && c.xp >= XP_NEED(c.lv)) { c.xp -= XP_NEED(c.lv); c.lv++; }
    if (c.lv >= st.cap) c.xp = Math.min(c.xp, XP_NEED(c.lv));
    A.toast(d.zh + ' 獲得 ' + fmt(it.exp) + ' 經驗值，目前 Lv.' + c.lv);
  } else if (k === 'enh') { if ((c.enh || 0) >= ENH_MAX) return A.toast('強化加成已達上限 +30%'); c.enh = (c.enh || 0) + 1; A.toast('強化成功！攻擊・生命・回復 +1%'); }
  else if (k === 'lim') { if (d.rar !== 'SSR') return A.toast('限定強化素材只能用於 SSR 卡片'); if ((c.lim || 0) >= 5) return A.toast('限定強化素材已用滿 5 次'); c.lim = (c.lim || 0) + 1; A.toast('限定強化成功！攻擊・生命 +5%'); }
  else return;
  S.items[k]--; save(); closeInfo(); render(); CG.cardInfo(c.cid, uid);
};
CG.itemBag = function () {
  var old = document.querySelector('.ib-ov'); if (old) old.remove();
  var ov = document.createElement('div'); ov.className = 'ci-ov ib-ov';
  ov.innerHTML = '<div class="pb ib" role="dialog" aria-label="道具背包"><button class="ci-x" aria-label="關閉">✕</button><header><b>🎒 道具背包</b><small>經驗書、強化素材可在卡片詳細資訊中使用；屬性、專屬素材與升星道具在「卡牌進化」中使用・同一道具最多 ' + ITEM_MAX + ' 個</small></header><div class="pb-list">' +
    ITEM_CATS.map(function (cat) {
      return '<h4>' + cat + '</h4>' + Object.keys(ITEMS).filter(function (k) { return ITEMS[k].cat === cat && (ITEMS[k].w > 0 || itemCnt(k) > 0); }).map(function (k) {
        var it = ITEMS[k];
        return '<div class="pb-row rr-' + it.rar + (itemCnt(k) ? '' : ' none') + '"><img src="' + itemFace(k) + '" alt=""><div class="tx"><b>' + it.zh + (it.lim ? ' <em class="lm">限定</em>' : '') + '</b><small>' + it.desc + (it.lim ? '・限定道具，活動期間限定取得' : '') + '</small><em>' + it.rar + '・' + it.en + '</em></div><span class="ib-n">×' + itemCnt(k) + '</span></div>';
      }).join('');
    }).join('') + '<h4>角色專屬素材</h4>' + (function () {
      var ids = Object.keys(S.inv.ex || {}).filter(function (id) { return exCnt(id) > 0; });
      if (!ids.length) return '<p class="ib-none">還沒有專屬素材。到各屬性關卡、素材關卡或 BOSS 關挑戰就有機會取得！</p>';
      return ids.map(function (id) {
        var d = cardDef(+id), m = exMat(d);
        return '<div class="pb-row rr-' + (m.boss ? 'SSR' : 'SR') + '">' + exIcon(d) + '<div class="tx"><b>' + m.zh + (m.boss ? ' <em class="lm">BOSS</em>' : '') + '</b><small>' + m.tip + '・來源：' + m.src + '</small><em>' + esc(m.en) + '</em></div><span class="ib-n">×' + exCnt(id) + '</span></div>';
      }).join('');
    })() + '</div></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.classList.contains('ci-x')) ov.remove(); });
  document.body.appendChild(ov);
};
CG.tierView = function (btn, cid, i, open) {
  var d = cardDef(cid), ov = btn.closest('.cv-ov');
  if (!open) return A.toast('進化到 ' + TIER_NAMES[i] + ' 階段即可解鎖這張立繪');
  ov.querySelector('.cv-art > img').src = d.tiers[i];
  ov.querySelectorAll('.cv-tiers button').forEach(function (b) { b.classList.toggle('on', b === btn); });
};
CG.speak = function (t) { try { var u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; CardMusic.duck(true); u.onend = u.onerror = function () { CardMusic.duck(false); }; speechSynthesis.speak(u); } catch (e) { } };
function closeInfo() { document.querySelectorAll('.ci-ov, .cg-modal').forEach(function (e) { e.remove(); }); }
CG.lock = function (uid) { var c = findInst(uid); c.locked = !c.locked; save(); closeInfo(); render(); CG.cardInfo(c.cid, uid); };
CG.toggleSupport = function (uid) {
  var i = S.support.indexOf(uid);
  if (i >= 0) S.support.splice(i, 1);
  else if (S.support.length >= 3) return A.toast('學習支援隊最多 3 張');
  else S.support.push(uid);
  save(); closeInfo(); render(); CG.cardInfo(findInst(uid).cid, uid);
};

/* ---------- 星願召喚 ---------- */
var POOLS = [['常駐召喚', '所有角色皆可獲得', '經典角色集合！', '隨時都能召喚的標準卡池！'], ['星座召喚', '十二星座限定角色', '星靈族機率提升！', '每期輪換星座主題！'], ['元素召喚', '特定屬性角色提升', '元素族機率提升！', '蒐集屬性夥伴的好機會！'], ['寵物召喚', '可愛夥伴與寵物', '獸族・幻獸族機率提升！', '把可愛夥伴帶回家！'], ['神獸召喚', '傳說神獸角色', '神族・龍族機率提升！', '傳說神獸在此降臨！'], ['節慶主題召喚', '期間限定角色', '期間限定登場！', '全卡池角色皆可獲得！']];
var poolIdx = 0;
function histTxt(h) { return typeof h === 'string' ? h : h.n + '（' + h.r + '）'; }
function histRar(h) { return ((typeof h === 'string' ? (h.match(/（(.+)）/) || [])[1] : h.r) || 'N').toLowerCase(); }
function ago(t) {
  if (!t) return '';
  var m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return '剛剛';
  if (m < 60) return m + '分鐘前';
  var h = Math.floor(m / 60);
  return h < 24 ? h + '小時前' : Math.floor(h / 24) + '天前';
}
var POOL_ICONS = ['pool2-0', 'pool2-1', 'ic-orbs4b', 'pool2-3', 'pool2-4', 'pool2-5'];
var RATE_ROWS = [['ssr', '傳說', 5, '3.00%'], ['sr', '史詩', 4, '12.00%'], ['r', '稀有', 3, '35.00%'], ['n', '普通', 2, '50.00%']];
function histFace(h) {
  if (h && h.item && ITEMS[h.item]) return itemFace(h.item);
  var n = typeof h === 'string' ? h.replace(/（.*$/, '') : h.n;
  var d = CARDS.find(function (c) { return c.zh === n; });
  return d ? faceOf(d) : 'assets/cg/card-sil.png';
}
function fitSummon() {
  var st = $('sxStage'); if (!st) return;
  var c = st.parentNode;
  st.style.setProperty('--sx', Math.min(c.clientWidth / 1672, c.clientHeight / 941));
}
window.addEventListener('resize', fitSummon);
function pgSummon() {
  var h3 = S.inv.hist.slice(-3).reverse();
  var feat = [[49, 'ssr-fox', '月華九尾狐'], [20, 'ssr-dragon', '海洋龍神'], [9, 'ssr-phoenix', '星火鳳凰']];
  var p = POOLS[poolIdx];
  var tk = '<img class="tk" src="assets/cg/icon-ticket.png" alt="星願券">';
  return '<div class="summon-canvas"><div class="sx" id="sxStage">' +
    '<div class="sx-logo"><b><i>★</i>星語魔法學院</b><small>Astra English Academy</small></div>' +
    '<nav class="sx-nav">' + [['home', '首頁', 'CG.close()'], ['quest', '任務', ''], ['bag', '背包', ''], ['card', '卡牌', 'CG.go(\'cards\')'], ['shop', '商店', 'CG.go(\'shop\')']].map(function (n) {
      return '<button' + (n[2] ? ' onclick="' + n[2] + '"' : '') + '><img src="assets/cg/nav2-' + n[0] + '.png" alt=""><span>' + n[1] + '</span></button>';
    }).join('') + '</nav>' +
    '<div class="sx-wallet"><span><img src="assets/cg/icon-coin.png" alt="星光幣"><b>' + fmt(A.coin.get()) + '</b><i>+</i></span>' +
      '<span><img src="assets/cg/icon-diamond.png" alt="星鑽"><b>' + fmt(W().starGem) + '</b><i>+</i></span>' +
      '<span><img src="assets/cg/icon-ticket.png" alt="星願券"><b>' + S.inv.tickets + '</b><i>+</i></span>' +
      '<button class="sx-gear" title="返回選單" onclick="CG.go(\'menu\')"><img src="assets/cg/icon-settings-gear.png" alt="設定"></button></div>' +
    '<aside class="sx-left"><div class="sx-ltitle">星願召喚</div>' +
      POOLS.map(function (pl, i) {
        var on = i === poolIdx, src = 'assets/cg/pool3-' + i + (i === 0 && !on ? '-off' : '') + '.png';
        return '<button class="sx-pool p' + i + (on ? ' on' : '') + '" onclick="CG.pool(' + i + ')"><img class="bgi" src="' + src + '" alt=""><span><b>' + pl[0] + '</b><small>' + pl[1] + '</small></span></button>';
      }).join('') + '</aside>' +
    '<div class="sx-title"><i>★</i>星願召喚<i>★</i></div>' +
    '<div class="sx-tabs">' + [[0, '常駐召喚'], [5, '主題召喚'], [3, '友情召喚']].map(function (t) {
      return '<button class="' + (poolIdx === t[0] ? 'on' : '') + '" onclick="CG.pool(' + t[0] + ')">' + t[1] + '</button>';
    }).join('') + '</div>' +
    '<img class="sx-trio" src="assets/cg/trio-main.png" alt="">' +
    '<img class="sx-altar" src="assets/cg/altar-new.png" alt="">' +
    '<img class="sx-orrery" src="assets/cg/pool2-1.png" alt="">' +
    '<div class="sx-desc"><div class="rb">' + p[0] + '</div><b>★ ' + p[2] + '</b><small>' + p[3] + '</small></div>' +
    '<button class="sx-sbtn dex" onclick="CG.go(\'dex\')"><img src="assets/cg/ic-book2.png" alt="">卡池圖鑑</button>' +
    '<button class="sx-sbtn ex" onclick="CG.go(\'shop\')"><img src="assets/cg/ic-star2.png" alt="">指定兌換</button>' +
    '<button class="sx-pull2 one" onclick="CG.pull(1)"><img src="assets/cg/btn-pull1.png" alt="單次召喚（星願券 ×1）"></button>' +
    '<button class="sx-pull2 ten" onclick="CG.pull(10)"><img src="assets/cg/btn-pull10.png" alt="十次召喚（星願券 ×10）"></button>' +
    '<div class="sx-res t" onclick="CG.ticketHelp()" title="收集星願券">持有星願券：' + tk + '<b>' + S.inv.tickets + '</b></div>' +
    '<div class="sx-res f">星辰碎片：<img class="tk" src="assets/cg/ic-crystal2.png" alt=""><b>' + fmt(S.inv.frag) + '</b></div>' +
    '<div class="sx-pity">十連第 10 抽必得 <b>SR↑</b>・再 <b>' + Math.max(1, PITY_SSR - W().pityCount) + '</b> 抽內必得 <b>SSR</b></div>' +
    '<button class="sx-shop" onclick="CG.go(\'shop\')"><i>⚖</i>碎片商店</button>' +
    '<section class="sx-panel sx-feat"><div class="sx-h">精選角色一覽</div><i class="ar l"></i><i class="ar r"></i><div class="cards">' +
      feat.map(function (f) { return '<button onclick="CG.cardInfo(' + f[0] + ')"><img class="bd" src="assets/cg/sm3-badge-ssr.png" alt="SSR"><img class="pt" src="assets/cg/sm-' + f[1] + '.png" alt=""><span>' + f[2] + '</span></button>'; }).join('') +
      '</div><div class="dots"><i class="on"></i><i></i><i></i><i></i></div></section>' +
    '<button class="sx-rates2" onclick="CG.rateHelp()" title="查看召喚機率"><img src="assets/cg/rate-panel.png" alt="召喚機率：SSR 3.00%、SR 12.00%、R 35.00%、N 50.00%"></button>' +
    '<section class="sx-panel sx-hist"><div class="sx-h">✦ 召喚紀錄 ✦</div>' +
      (h3.length ? h3.map(function (h) {
        return '<div class="row"><img src="' + histFace(h) + '" alt=""><span>' + esc(histTxt(h)) + '</span><small>' + ago(h.t) + '</small></div>';
      }).join('') : '<div class="empty">還沒有召喚紀錄，試試單次召喚吧！</div>') +
      '<button class="more" onclick="CG.moreHist()">查看更多</button><button class="more bk" onclick="CG.phraseBook()">📖 英文圖鑑</button><button class="more bk" onclick="CG.itemBag()">🎒 道具</button></section>' +
    '</div></div>';
}
CG.pool = function (i) { poolIdx = i; render(); };
CG.moreHist = function () {
  var hist = S.inv.hist, all = hist.slice(-50).reverse();
  var cnt = { SSR: 0, SR: 0, R: 0, N: 0 };
  hist.forEach(function (h) { var r = histRar(h).toUpperCase(); if (cnt[r] != null) cnt[r]++; });
  var ov = document.createElement('div');
  ov.className = 'ci-ov';
  ov.innerHTML = '<div class="ci hx" role="dialog" aria-label="召喚紀錄">' +
    '<button class="ci-x" aria-label="關閉">✕</button>' +
    '<header class="ci-head"><b>召喚紀錄</b><small>Summon History</small></header>' +
    '<div class="hx-sum"><div class="tot"><small>累計召喚</small><b>' + hist.length + '</b><small>次</small></div>' +
      ['SSR', 'SR', 'R', 'N'].map(function (r) { return '<div class="c"><em class="rb ' + r.toLowerCase() + '">' + r + '</em><b>' + cnt[r] + '</b></div>'; }).join('') + '</div>' +
    '<div class="hx-list">' + (all.length ? all.map(function (h) {
      var n = typeof h === 'string' ? h.replace(/（.*$/, '') : h.n, r = histRar(h);
      var d = CARDS.find(function (c) { return c.zh === n; });
      return '<button class="hx-row r-' + r + '"' + (d ? ' onclick="CG.cardInfo(' + d.id + ')"' : '') + '><img src="' + histFace(h) + '" alt=""><span class="nm"><b>' + esc(n) + '</b>' +
        (d ? '<small>' + esc(d.en) + '</small>' : '') + '</span><em class="rb ' + r + '">' + r.toUpperCase() + '</em><small class="t">' + (ago(h.t) || '—') + '</small></button>';
    }).join('') : '<div class="hx-empty">還沒有召喚紀錄，去試試單次召喚吧！</div>') + '</div>' +
    '<footer class="ci-acts"><small class="hx-note">' + (hist.length > 50 ? '只顯示最近 50 筆・' : '') + '點選角色可查看卡片詳情</small><button class="ci-btn gold ci-close">關閉</button></footer></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.ci-x, .ci-close')) ov.remove(); });
  document.body.appendChild(ov);
};
// 各道具的實際機率（依 RARITY、ITEM_RATIO、權重即時計算；活動結束後限定道具自動排除）
function itemRates() {
  var out = [];
  ['SSR', 'SR', 'R', 'N'].forEach(function (r) {
    var ks = Object.keys(ITEMS).filter(function (k) { return ITEMS[k].rar === r && ITEMS[k].w > 0 && (!ITEMS[k].lim || EVENT_LIMITED); });
    var tw = ks.reduce(function (t, k) { return t + ITEMS[k].w; }, 0);
    ks.forEach(function (k) { out.push({ k: k, p: RARITY[r].rate * ITEM_RATIO[r] * ITEMS[k].w / tw }); });
  });
  return out.sort(function (x, y) { return y.p - x.p; });
}
CG.rateHelp = function () {
  var pc = function (v) { return (v * 100).toFixed(2) + '%'; }, rs = ['SSR', 'SR', 'R', 'N'];
  var cT = 0, iT = 0;
  var rows = rs.map(function (r) {
    var c = RARITY[r].rate * (1 - ITEM_RATIO[r]), it = RARITY[r].rate * ITEM_RATIO[r]; cT += c; iT += it;
    return '<tr><td><em class="rb ' + r.toLowerCase() + '">' + r + '</em></td><td>' + pc(RARITY[r].rate) + '</td><td>' + Math.round((1 - ITEM_RATIO[r]) * 100) + '%</td><td>' + Math.round(ITEM_RATIO[r] * 100) + '%</td><td>' + pc(c) + '</td><td>' + pc(it) + '</td></tr>';
  }).join('');
  var ov = document.createElement('div');
  ov.className = 'sx-rateov';
  ov.innerHTML = '<div class="box" role="dialog" aria-label="召喚機率">' +
    '<img src="assets/cg/rate-panel.png" alt="召喚機率：SSR 3.00%、SR 12.00%、R 35.00%、N 50.00%">' +
    '<button class="x" aria-label="關閉"></button>' +
    '<p class="note rt-line">' + rs.map(function (r) { return r + ' ' + Math.round(RARITY[r].rate * 1000) / 10 + '%'; }).concat(['第 ' + PITY_SSR + ' 抽必出 SSR', '十連必含 SR 以上']).map(function (t) { return '<span>' + t + '</span>'; }).join('<i>｜</i>') + '</p>' +
    '<details class="rt-more"><summary>詳細機率（角色合計 ' + Math.round(cT * 1000) / 10 + '%，道具合計 ' + Math.round(iT * 1000) / 10 + '%）</summary>' +
      '<h4>角色與道具的實際機率</h4><table><tr><th>稀有度</th><th>機率</th><th>角色比例</th><th>道具比例</th><th>角色實際</th><th>道具實際</th></tr>' + rows +
      '<tr class="sum"><td>合計</td><td>100%</td><td>—</td><td>—</td><td>' + pc(cT) + '</td><td>' + pc(iT) + '</td></tr></table>' +
      '<h4>道具細項機率</h4><table class="it">' + itemRates().map(function (x) {
        var it = ITEMS[x.k];
        return '<tr><td><span class="nm"><img src="' + itemFace(x.k) + '" alt="">' + it.zh + (it.lim ? '<small>活動限定</small>' : '') + '</span></td><td><em class="rb ' + it.rar.toLowerCase() + '">' + it.rar + '</em></td><td>' + pc(x.p) + '</td></tr>';
      }).join('') + '</table>' +
      '<h4>保底規則</h4><ul><li><b>第 ' + PITY_SSR + ' 抽保底</b>：連續 ' + (PITY_SSR - 1) + ' 抽未出 SSR，第 ' + PITY_SSR + ' 抽必定為 SSR（角色或道具皆算）</li>' +
      '<li><b>十連保底</b>：十連中至少一個 SR 以上</li><li><b>保底重置</b>：抽到 SSR 後計數歸零（目前已累積 ' + W().pityCount + ' 抽）</li></ul>' +
      '<p class="fine">每次召喚獨立計算。限定卡池中，主題種族角色在同稀有度裡有 50% 機會優先出現；重複獲得的角色會轉為星辰碎片，道具則直接放入背包（最多 999 個）。</p>' +
    '</details></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.classList.contains('x')) ov.remove(); });
  document.body.appendChild(ov);
};
function rollCard(force) {
  var r = Math.random(), cum = 0, rar = 'N';
  ['SSR', 'SR', 'R', 'N'].forEach(function (k) { cum += RARITY[k].rate; if (r <= cum && rar === 'N') rar = k; });
  if (force) rar = force;
  var raceBoost = { 1: ['星靈族'], 2: ['元素族'], 3: ['獸族', '幻獸族'], 4: ['神族', '龍族'], 5: [] }[poolIdx] || [];
  var pool = CARDS.filter(function (d) { return d.rar === rar; });
  var boost = pool.filter(function (d) { return raceBoost.indexOf(d.race) >= 0; });
  return rnd(boost.length && Math.random() < .5 ? boost : pool);
}
function rollPull(force) {
  var r = Math.random(), cum = 0, rar = 'N';
  ['SSR', 'SR', 'R', 'N'].forEach(function (k) { cum += RARITY[k].rate; if (r <= cum && rar === 'N') rar = k; });
  if (force) rar = force;
  if (Math.random() < ITEM_RATIO[rar]) {
    var pool = Object.keys(ITEMS).filter(function (k) { return ITEMS[k].rar === rar && ITEMS[k].w > 0 && (!ITEMS[k].lim || EVENT_LIMITED); });
    if (pool.length) { var tw = pool.reduce(function (a, k) { return a + ITEMS[k].w; }, 0), x = Math.random() * tw; for (var i = 0; i < pool.length; i++) { x -= ITEMS[pool[i]].w; if (x <= 0) return { item: pool[i] }; } return { item: pool[pool.length - 1] }; }
  }
  return { card: rollCard(rar) };
}
/* ---------- 抽卡音效（Web Audio 即時合成，不需音檔；開關存在 zodiac_sound） ---------- */
var Sfx = (function () {
  /* 音樂盒・夢幻風格：所有聲音即時合成（音樂盒鈴聲＋豎琴刮奏＋星光閃爍＋殘響），不需要音檔 */
  var KEY = 'zodiac_sound', ctx = null, out = null, mus = null, bg = null, st = { sfx: true, vSfx: .8, vMusic: .5, vVoice: 1, calm: false }, ducked = false;
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }
  function C() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC();
      // 殘響：合成的衰減雜訊脈衝（約 2.6 秒），讓聲音有夢幻的空間感
      var len = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) { var dd = ir.getChannelData(ch); for (var i = 0; i < len; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      var rev = ctx.createConvolver(); rev.buffer = ir; var wet = ctx.createGain(); wet.gain.value = .32; rev.connect(wet); wet.connect(ctx.destination);
      out = ctx.createGain(); out.gain.value = st.vSfx; out.connect(ctx.destination); out.connect(rev);
      mus = ctx.createGain(); mus.gain.value = 0; mus.connect(ctx.destination); mus.connect(rev);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  var NOTE = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  /* 音樂盒鈴聲：基音＋泛音（高泛音衰減較快），起音極快 */
  var PARTS = [[1, 1, 1], [2, .32, .55], [3, .12, .3], [4.2, .06, .18]];
  function bell(m, at, dur, vol, dest, abs) {
    var c = C(); if (!c) return; var t = abs ? at : c.currentTime + at, f = NOTE(m);
    PARTS.forEach(function (p) {
      if (f * p[0] > 16000) return;
      var o = c.createOscillator(), g = c.createGain(), d = dur * p[2];
      o.type = 'sine'; o.frequency.value = f * p[0];
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * p[1], t + .004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(dest || out); o.start(t); o.stop(t + d + .05);
    });
  }
  /* 柔和鋪底（慢起音的正弦和弦） */
  function pad(ms, at, dur, vol, dest, abs) {
    var c = C(); if (!c) return; var t = abs ? at : c.currentTime + at;
    ms.forEach(function (m) {
      var o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = NOTE(m);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || out); o.start(t); o.stop(t + dur + .05);
    });
  }
  /* 空氣感閃光（高頻濾波雜訊，很輕） */
  function air(at, dur, f0, f1, vol) {
    var c = C(); if (!c) return; var t = c.currentTime + at, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(out); src.start(t); src.stop(t + dur + .05);
  }
  var PENTA = [0, 2, 4, 7, 9];
  function pent(i, base) { return (base || 72) + 12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5]; }
  /* 豎琴／音樂盒刮奏：五聲音階上行 */
  function gliss(at, from, n, gap, vol, base) { for (var i = 0; i < n; i++) bell(pent(from + i, base), at + i * gap, 1.2, vol * (1 - i / (n * 1.6))); }
  /* 星光閃爍：隨機高音鈴 */
  function sparkle(at, n, vol) { for (var i = 0; i < n; i++) bell(pent(10 + Math.floor(Math.random() * 7)), at + i * (.05 + Math.random() * .05), .5, vol * (.6 + Math.random() * .4)); }

  function chime(rar, at, soft) {
    var v = soft ? .55 : 1;
    if (rar === 'N') { bell(84, at, 1, .09 * v); bell(91, at + .12, 1.2, .08 * v); }
    else if (rar === 'R') { [79, 84, 88, 91].forEach(function (m, i) { bell(m, at + i * .08, 1.4, .085 * v); }); sparkle(at + .35, 3, .03 * v); }
    else if (rar === 'SR') {
      gliss(at, 0, 8, .045, .08 * v);
      [72, 76, 79, 83].forEach(function (m) { bell(m, at + .42, 2.2, .07 * v); }); pad([60, 67, 71], at + .3, 2.4, .025 * v);
      sparkle(at + .6, 5, .035 * v); air(at + .3, 1.2, 5000, 9000, .025 * v);
    } else { // SSR：兩個八度刮奏 → 大九和弦鈴聲 → 星光灑落
      gliss(at, -3, 12, .04, .09 * v);
      [72, 76, 79, 83, 86].forEach(function (m, i) { bell(m, at + .52 + i * .02, 2.8, .075 * v); });
      bell(48, at + .5, 3, .1 * v); pad([48, 55, 64, 71], at + .4, 3.4, .03 * v);
      sparkle(at + .9, 9, .04 * v); air(at + .5, 2, 4000, 11000, .04 * v);
    }
  }

  /* 背景音樂：音樂盒搖籃曲（3/4 拍，16 小節循環），旋律＋分解和弦＋柔和鋪底 */
  var BEAT = .52;
  var CH = { C: [48, 52, 55], G: [43, 47, 50], Am: [45, 48, 52], Em: [40, 43, 47], F: [41, 45, 48], Dm: [38, 41, 45] };
  var SONG = [
    ['C', [[76, 1], [79, 1], [84, 1]]], ['G', [[83, 2], [79, 1]]], ['Am', [[81, 1], [84, 1], [88, 1]]], ['Em', [[86, 2], [83, 1]]],
    ['F', [[81, 1], [77, 1], [81, 1]]], ['C', [[79, 2], [76, 1]]], ['Dm', [[77, 1], [81, 1], [79, 1]]], ['G', [[74, 1], [79, 2]]],
    ['F', [[77, 1], [81, 1], [84, 1]]], ['G', [[83, 1], [81, 1], [79, 1]]], ['Em', [[79, 1], [83, 1], [88, 1]]], ['Am', [[84, 3]]],
    ['Dm', [[86, 1], [84, 1], [81, 1]]], ['G', [[83, 1], [86, 1], [91, 1]]], ['C', [[88, 2], [86, 1]]], ['C', [[84, 3]]]
  ];
  function scheduleBar(bi, t0) {
    var bar = SONG[bi % SONG.length], ch = CH[bar[0]], bt = t0;
    bar[1].forEach(function (n) { bell(n[0], bt, 1.1 + n[1] * BEAT, .075, mus, true); bt += n[1] * BEAT; });          // 旋律
    bell(ch[0] + 12, t0, 2.2, .06, mus, true);                                                                          // 低音
    bell(ch[1] + 24, t0 + BEAT, 1.2, .03, mus, true); bell(ch[2] + 24, t0 + BEAT * 2, 1.2, .03, mus, true);              // 分解和弦
    pad([ch[1] + 12, ch[2] + 12], t0, BEAT * 3.4, .012, mus, true);                                                    // 鋪底
    if (bi % 4 === 3) bell(pent(11 + (bi % 3)), t0 + BEAT * 2.5, .8, .02, mus, true);                                  // 樂句尾的小星光
  }
  /* 背景音樂：優先播放音檔（bgm/），載入失敗時改用合成的音樂盒旋律 */
  var BGM_SRC = 'bgm/atlasaudio-piano-romantic-647563.mp3', au = null, auFail = false, auFade = null;
  function auVol() { return Math.max(0, Math.min(1, st.vMusic * (ducked ? .25 : 1))); }
  function auRamp(to, ms, then) {
    clearInterval(auFade); var from = au.volume, n = Math.max(1, Math.round(ms / 50)), i = 0;
    auFade = setInterval(function () { i++; au.volume = Math.max(0, Math.min(1, from + (to - from) * i / n)); if (i >= n) { clearInterval(auFade); if (then) then(); } }, 50);
  }
  function bgmOn() {
    if (!auFail) {
      if (!au) { au = new Audio(BGM_SRC); au.loop = true; au.preload = 'auto'; au.onerror = function () { auFail = true; au = null; if (wantBgm) synthOn(); }; }
      au.volume = 0; var p = au.play(); if (p && p.catch) p.catch(function () { });
      auRamp(auVol(), 1200); return;
    }
    synthOn();
  }
  var wantBgm = false;
  // 戰鬥配樂：八小節弦樂和弦、低音與鐘琴，四拍循環
  var battleChords = [[45,48,52],[41,45,48],[43,47,50],[40,43,47],[41,45,48],[38,41,45],[43,47,50],[40,44,47]];
  var battleMelody = [[76,81,83,84],[81,79,77,76],[74,79,83,81],[79,76,71,0],
    [72,77,81,84],[86,81,77,74],[79,83,86,88],[83,80,76,0]];
  function battleBar(i, t) {
    var boss = BT && BT.foe.boss;
    var ch = battleChords[i % 8], beat = boss ? .36 : .48;
    if (boss) {
      pad([ch[0]-12,ch[0],ch[2]],t,1.45,.055,mus,true);
      for (var k = 0; k < 8; k++) bell(ch[0] + (k%2 ? 7 : 0),t+beat*k/2,.29,.09,mus,true);
    }
    pad(ch.map(function (n) { return n + 12; }), t, 2.12, .027, mus, true);
    battleMelody[i % 8].forEach(function (n, j) {
      var at = t + beat * j;
      if (n) bell(n, at, 1.1, .047, mus, true);
      bell(ch[j % 2 ? 2 : 0], at, .74, .072, mus, true);
      bell(ch[(j + 1) % 3] + 12, at + beat / 2, .52, .032, mus, true);
    });
  }
  function synthOn(battle) {
    var c = C(); if (!c || bg) return;
    bg = { bar: 0, next: c.currentTime + .25 };
    bg.iv = setInterval(function () {
      if (!bg) return;
      if (bg.next < c.currentTime) bg.next = c.currentTime + .05;
      if (bg.next < c.currentTime + .6) {
        (battle ? battleBar : scheduleBar)(bg.bar++, bg.next);
        bg.next += battle ? (BT && BT.foe.boss ? 1.44 : 1.92) : BEAT * 3;
      }
    }, 120);
    mus.gain.cancelScheduledValues(c.currentTime); mus.gain.setTargetAtTime(st.vMusic * (ducked ? .25 : 1), c.currentTime, .6);
  }
  function bgmOff() {
    if (au) { var a = au; auRamp(0, 500, function () { if (!wantBgm) a.pause(); }); }
    if (!bg || !ctx) return; var b = bg; bg = null; clearInterval(b.iv);
    mus.gain.cancelScheduledValues(ctx.currentTime); mus.gain.setTargetAtTime(0, ctx.currentTime, .25);
  }
  var api = {
    on: function () { return st.sfx; },
    get: function (k) { return st[k]; },
    set: function (k, v) { st[k] = v; persist(); if (ctx) { if (k === 'vSfx') out.gain.value = v; if (k === 'vMusic' && au && wantBgm) { clearInterval(auFade); au.volume = auVol(); } if (k === 'vMusic' && bg) mus.gain.setTargetAtTime(v * (ducked ? .25 : 1), ctx.currentTime, .1); } },
    toggle: function () { st.sfx = !st.sfx; persist(); return st.sfx; },
    battle: function (on) {
      if (on && st.vMusic > 0 && !document.hidden) synthOn(true);
      else bgmOff();
    },
    bgm: function () { wantBgm = false; bgmOff(); }, // 召喚畫面不播放背景音樂（只保留音效與語音）
    duck: function (on) { ducked = on; if (au && wantBgm) auRamp(auVol(), 150); if (ctx && bg) mus.gain.setTargetAtTime(st.vMusic * (on ? .25 : 1), ctx.currentTime, .15); }, // 英文語音播放時降低背景音樂
    whoosh: function () { api.play('summon-start'); },
    flip: function (at) { if (st.sfx) { air(at, .14, 2500, 6000, .05); bell(91, at + .03, .5, .05); } },
    chime: function (rar, at, soft) { if (st.sfx) chime(rar, at, soft); },
    play: function (name, at, soft, k) {
      if (!st.sfx) return; at = at || 0;
      switch (name) {
        case 'swap': bell(72, 0, .15, .035); break;
        case 'match': gliss(0, Math.min(k, 7), 3, .055, .065, 67); break;
        case 'hit': air(0, .23, 1800, 110, .23); bell(40, .04, .38, .12); break;
        case 'hurt': air(0, .4, 680, 90, .25); bell(35, .08, .7, .14); break;
        case 'miss': bell(62, 0, .4, .065); bell(57, .14, .46, .06); break;
        case 'loss': [64,60,57,52].forEach(function (n,i) { bell(n,i*.22,1.6,.09); }); break;
        case 'summon-start': air(at, 1.2, 1500, 8000, .05); gliss(at + .1, 0, 6, .09, .07); break;
        case 'magic-circle': gliss(at, -5, 10, .06, .065, 72); pad([48, 55, 64], at, 2, .025); break;
        case 'card-rise': [79, 84, 88, 91, 96].forEach(function (m, i) { bell(m, at + i * .11, 1, .06); }); air(at, .9, 3000, 9000, .03); break;
        case 'card-deal': bell(pent(8 + Math.floor(Math.random() * 5)), at, .45, .035); air(at, .08, 3000, 5000, .025); break;
        case 'card-hover': bell(96, at, .5, .025); bell(100, at + .09, .5, .02); break;
        case 'card-flip': api.flip(at); break;
        case 'reveal-n': case 'reveal-r': case 'reveal-sr': case 'reveal-ssr': chime(name.slice(7).toUpperCase(), at, soft); break;
        case 'star-appear': bell(pent(7 + (k || 0)), at, .8, .06); break;
        case 'summon-complete': [[84, 0], [79, .16], [81, .32], [84, .48]].forEach(function (n) { bell(n[0], at + n[1], 1.4, .07); }); pad([60, 64, 67], at + .48, 2, .02); sparkle(at + .6, 4, .025); break;
      }
    }
  };
  return api;
})();
CG.sfxToggle = function (btn) { var on = Sfx.toggle(); document.querySelectorAll('.rv-snd').forEach(function (b) { b.textContent = on ? '🔊' : '🔇'; b.classList.toggle('off', !on); }); };
function sndBtn() { return '<button class="rv-snd' + (Sfx.on() ? '' : ' off') + '" onclick="event.stopPropagation();CG.sfxToggle(this)" title="音效 開／關" aria-label="音效開關">' + (Sfx.on() ? '🔊' : '🔇') + '</button>'; }
CG.pull = async function (n) {
  var w = W();
  if (w.wishTicket < n) { // 星願券不足：每張用 50 星鑽補足
    var lack = n - w.wishTicket, gems = lack * GEM_PER_TICKET;
    if (w.starGem < gems) return A.toast('星鑽不足，需要 ' + fmt(gems) + ' 星鑽');
    if (!confirm('星願券不足，可用星鑽補足（每張 ' + GEM_PER_TICKET + ' 星鑽）\n這次需要 ' + lack + ' 張 → 使用 ' + fmt(gems) + ' 星鑽，確定嗎？')) return;
    A.wallet.add('starGem', -gems); A.wallet.add('wishTicket', lack);
  }
  S.inv.tickets -= n;
  var got = [];
  var pity = W().pityCount, hiGot = false;
  for (var i = 0; i < n; i++) {
    var force = null;
    if (pity >= PITY_SSR - 1) force = 'SSR'; // 保底：前 49 抽沒有 SSR → 第 50 抽必定 SSR
    else if (n === 10 && i === 9 && !hiGot) force = Math.random() < RARITY.SSR.rate / (RARITY.SSR.rate + RARITY.SR.rate) ? 'SSR' : 'SR'; // 十連第 10 抽 SR 以上
    var pr = rollPull(force), d;
    if (pr.item) { // 道具：不轉碎片，直接疊加
      var ir = addItem(pr.item, 1); d = itemD(pr.item);
      got.push({ d: d, it: ITEMS[pr.item], ik: pr.item, qty: 1, capped: ir.capped, frag: 0 });
      S.inv.hist.push({ n: d.zh, r: d.rar, t: Date.now(), item: pr.item, k: n === 10 ? 'x10' : 'x1' });
    } else {
      d = pr.card; var res = addCard(d.id, true);
      got.push({ d: d, inst: res.inst, frag: res.dup && !res.copy ? RARITY[d.rar].frag : 0, dup: res.copy ? 1 : 0 });
      S.inv.hist.push({ n: d.zh, r: d.rar, t: Date.now(), id: d.id, k: n === 10 ? 'x10' : 'x1', dup: res.dup ? 1 : 0 });
    }
    pity = d.rar === 'SSR' ? 0 : pity + 1; // 角色、道具共用保底計數
    if (d.rar === 'SR' || d.rar === 'SSR') hiGot = true;
  }
  A.wallet.set('pityCount', pity);
  save(); // 結果在動畫開始前就已決定並存檔：中途離開、重新整理、跳過都不會改變結果
  got.forEach(function (g) { if (!g.inst && !g.it) g.inst = S.cards.find(function (c) { return c.cid === g.d.id; }); });
  Summon.run(got);
};
CG.pullOnce = CG.pull;
/* 星願券收集說明＋給券介面（每日任務／學習任務完成時呼叫 CG.rewardTickets(1)） */
CG.rewardTickets = function (n) { n = Math.max(1, Math.round(n || 1)); A.wallet.add('wishTicket', n); save(); A.toast('🌟 獲得星願券 ×' + n); if (S.page === 'summon') render(); };
CG.ticketHelp = function () {
  var ov = document.createElement('div'); ov.className = 'ci-ov tk-ov';
  ov.innerHTML = '<div class="tk-box" role="dialog" aria-label="收集星願券"><button class="ci-x" aria-label="關閉">✕</button><b class="tk-h">收集星願券</b><ul>' +
    '<li><i>📅</i>每日簽到獲得星願券 ×1</li><li><i>✅</i>完成今日任務，獲得星願券 ×1</li><li><i>📚</i>完成學習任務，獲得星願券 ×1</li>' +
    '<li><i>💠</i>用星辰碎片到碎片商店兌換星願券 ×5</li><li><i>💎</i>星願券不足，可用星鑽補足（每張 ' + GEM_PER_TICKET + ' 星鑽）</li></ul>' +
    '<button class="tk-go" onclick="this.closest(\'.tk-ov\').remove();CG.go(\'shop\')">前往碎片商店</button></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.classList.contains('ci-x')) ov.remove(); });
  document.body.appendChild(ov);
};

/* ================= 星願召喚動畫（獨立全畫面場景；背景／魔法陣／卡牌／光效／文字各自分層） ================= */
var SM_RK = { N: 0, R: 1, SR: 2, SSR: 3 };
var SM_FLIP = { N: [.8, 180], R: [1, 180], SR: [1.5, 540], SSR: [2.5, 900] }; // 翻牌秒數、旋轉角度（結束時一定是正面）
var SM_COL = { N: '#e6ecf8', R: '#6cc4ff', SR: '#c08cff', SSR: '#ffd36a' };
var SM_ELC = { fire: '#ff8a3d', water: '#5cc8ff', wood: '#7ddc6a', light: '#ffe58a', dark: '#b37dff' };
var SM_CIRCLE = { N: 'normal', R: 'rare', SR: 'epic', SSR: 'legend' };
var SM_GLOW = { N: 'white', R: 'blue', SR: 'purple', SSR: 'gold' };
var SM_RNAME = { N: '普通', R: '稀有', SR: '史詩', SSR: '傳說' };
var SM_ELNAME = { fire: 'Fire', water: 'Water', wood: 'Wood', light: 'Light', dark: 'Dark' };
/* 重要單字（對話框點單字可看解釋） */
var SM_VOCAB = { meet: '遇見', nice: '美好的', forest: '森林', explore: '探索', together: '一起', protect: '保護', magic: '魔法', nature: '大自然', power: '力量', overcome: '克服', every: '每一個', challenge: '挑戰', friend: '朋友', ice: '冰', crystal: '水晶', eternal: '永恆的', frost: '冰霜', side: '一邊；身旁', follow: '跟隨', star: '星星', stars: '星星', starlight: '星光', guide: '指引', way: '道路', illuminate: '照亮', entire: '整個的', universe: '宇宙', adventurer: '冒險者', moon: '月亮', moonlight: '月光', beautiful: '美麗的', tonight: '今晚', dreams: '夢想', dream: '夢想', shall: '將會', stand: '站立', beside: '在…旁邊', arrived: '抵達', finally: '終於', ashes: '灰燼', rise: '升起', deep: '深的', ocean: '海洋', home: '家', begin: '開始', stronger: '更強的', evolved: '進化了', believe: '相信', believing: '相信', teamwork: '團隊合作', shield: '盾牌', battle: '戰鬥', ready: '準備好的', learn: '學習', word: '單字', words: '單字', collect: '收集', again: '再一次', brought: '帶來（bring 的過去式）', light: '光', fire: '火', water: '水', shadow: '影子', hope: '希望', journey: '旅程', brave: '勇敢的', destiny: '命運', reveal: '揭開', new: '新的', listening: '正在聽', alone: '孤單的', waves: '海浪', feathers: '羽毛', warm: '溫暖的', bright: '明亮的', guard: '守護', wisdom: '智慧', courage: '勇氣', adventure: '冒險', thank: '感謝', win: '贏', did: '做到了', great: '很棒的', welcome: '歡迎', strong: '強壯的', grow: '成長', growing: '成長中', shine: '閃耀', heart: '心', glad: '高興的', promise: '承諾', blessing: '祝福', wish: '願望', wishes: '願望' };
/* 卡牌英文圖鑑：召喚時聽過的台詞自動收錄 */
function collectPhrase(d, ln) {
  var p = S.inv.phr || (S.inv.phr = []);
  if (p.some(function (x) { return x.en === ln[0]; })) return;
  p.push({ cid: d.id, en: ln[0], zh: ln[1], fav: 0, t: Date.now() }); save();
}
function favPhrase(en, on) {
  var p = (S.inv.phr || []).find(function (x) { return x.en === en; });
  if (p) { p.fav = on == null ? (p.fav ? 0 : 1) : (on ? 1 : 0); save(); return p.fav; }
  return 0;
}
CG.phraseBook = function (favOnly) {
  var old = document.querySelector('.pb-ov'); if (old) old.remove();
  var list = (S.inv.phr || []).slice().reverse().filter(function (x) { return !favOnly || x.fav; });
  var ov = document.createElement('div'); ov.className = 'ci-ov pb-ov';
  ov.innerHTML = '<div class="pb" role="dialog" aria-label="卡牌英文圖鑑"><button class="ci-x" aria-label="關閉">✕</button>' +
    '<header><b>📖 卡牌英文圖鑑</b><small>Card English Book・已收錄 ' + (S.inv.phr || []).length + ' 句</small></header>' +
    '<div class="pb-tabs"><button class="' + (favOnly ? '' : 'on') + '" data-f="0">全部句子</button><button class="' + (favOnly ? 'on' : '') + '" data-f="1">⭐ 收藏句子</button></div>' +
    '<div class="pb-list">' + (list.length ? list.map(function (x) {
      var d = cardDef(x.cid);
      return '<div class="pb-row rr-' + d.rar + '"><img src="' + avatarOf(d) + '" alt=""><div class="tx"><b>' + esc(x.en) + '</b><small>' + esc(x.zh) + '</small><em>' + esc(d.zh) + '・' + d.rar + '</em></div>' +
        '<button class="pl" data-en="' + esc(x.en) + '" data-c="' + d.id + '" aria-label="播放">🔊</button><button class="pl sl" data-en="' + esc(x.en) + '" data-c="' + d.id + '" aria-label="慢速播放">🐢</button>' +
        '<button class="fv' + (x.fav ? ' on' : '') + '" data-en="' + esc(x.en) + '" aria-label="收藏">' + (x.fav ? '⭐' : '☆') + '</button></div>';
    }).join('') : '<div class="pb-empty">' + (favOnly ? '還沒有收藏的句子，在召喚對話框按 ☆ 收藏。' : '召喚角色後，角色說的英文會自動收錄在這裡。') + '</div>') + '</div></div>';
  ov.addEventListener('click', function (e) {
    var t = e.target;
    if (t === ov || t.classList.contains('ci-x')) return ov.remove();
    if (t.dataset.f != null) return CG.phraseBook(t.dataset.f === '1');
    if (t.classList.contains('pl')) return CardVoice.speak(cardDef(+t.dataset.c), t.dataset.en, { slow: t.classList.contains('sl'), force: true });
    if (t.classList.contains('fv')) { var on = favPhrase(t.dataset.en); t.classList.toggle('on', !!on); t.textContent = on ? '⭐' : '☆'; }
  });
  document.body.appendChild(ov);
};

/* ---- 粒子（Canvas）：屬性決定種類、稀有度決定數量 ---- */
function SmFx(cv, calm) {
  var ctx = cv.getContext('2d'), P = [], BG = [], W0 = 0, H0 = 0, dpr = Math.min(2, window.devicePixelRatio || 1), alive = true, amb = null, nextShoot = 0, last = performance.now();
  function size() { W0 = cv.clientWidth; H0 = cv.clientHeight; cv.width = W0 * dpr; cv.height = H0 * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); BG = []; for (var i = 0; i < 140; i++) BG.push({ x: Math.random() * W0, y: Math.random() * H0, r: Math.random() * 1.4 + .3, p: Math.random() * 6.28, s: Math.random() * 2 + .5 }); }
  size(); window.addEventListener('resize', size);
  var R = Math.random;
  function add(o) { if (P.length < 700) P.push(o); }
  function make(kind, x, y, vx, vy, life, sz, col) { return { k: kind, x: x, y: y, vx: vx, vy: vy, life: life, max: life, s: sz, c: col, a: R() * 6.28, va: (R() - .5) * .15, g: 0 }; }
  /* 依屬性產生一顆粒子 */
  function elPart(el, x, y, spd, ice) {
    var a = R() * 6.28, v = spd * (.4 + R() * .8), vx = Math.cos(a) * v, vy = Math.sin(a) * v, p;
    if (el === 'fire') { p = make(R() < .25 ? 'feather' : 'ember', x, y, vx, vy - 1, 60 + R() * 60, 2 + R() * 3, R() < .5 ? '#ffb347' : '#ff6a2b'); p.g = -.03; if (p.k === 'feather') { p.s = 10 + R() * 8; p.c = '#ff8c3a'; } }
    else if (el === 'water') { p = make(ice ? (R() < .5 ? 'snow' : 'shard') : (R() < .5 ? 'bubble' : 'drop'), x, y, vx, vy, 70 + R() * 60, ice ? 5 + R() * 6 : 3 + R() * 5, ice ? '#d8f3ff' : '#8fd8ff'); p.g = ice ? .01 : .04; }
    else if (el === 'wood') { var pet = R() < .3; p = make(pet ? 'petal' : (R() < .75 ? 'leaf' : 'mote'), x, y, vx, vy, 80 + R() * 70, pet ? 5 + R() * 3 : 6 + R() * 6, pet ? '#ffd1e6' : (R() < .5 ? '#7ddc6a' : '#a8e85a')); p.g = .015; if (p.k === 'mote') { p.s = 2 + R() * 2; p.c = '#d6ff9a'; } }
    else if (el === 'light') { p = make(R() < .2 ? 'feather' : 'star4', x, y, vx, vy, 70 + R() * 60, R() < .2 ? 12 : 3 + R() * 5, '#fff1b8'); if (p.k === 'feather') { p.c = '#ffffff'; p.g = .02; } }
    else if (el === 'dark') { p = make(R() < .45 ? 'shard' : 'mote', x, y, vx, vy, 70 + R() * 60, 3 + R() * 5, R() < .5 ? '#b37dff' : '#7d4bd6'); p.g = -.01; }
    else p = make('star4', x, y, vx, vy, 60 + R() * 50, 2 + R() * 4, '#ffffff');
    return p;
  }
  function drawP(p, al) {
    ctx.save(); ctx.globalAlpha = al; ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.strokeStyle = p.c;
    var s = p.s;
    switch (p.k) {
      case 'ember': case 'mote': ctx.shadowColor = p.c; ctx.shadowBlur = s * 4; ctx.beginPath(); ctx.arc(0, 0, s, 0, 6.28); ctx.fill(); break;
      case 'star4': ctx.shadowColor = p.c; ctx.shadowBlur = s * 3; ctx.beginPath(); ctx.moveTo(0, -s * 2.2); ctx.quadraticCurveTo(0, 0, s * 2.2, 0); ctx.quadraticCurveTo(0, 0, 0, s * 2.2); ctx.quadraticCurveTo(0, 0, -s * 2.2, 0); ctx.quadraticCurveTo(0, 0, 0, -s * 2.2); ctx.fill(); break;
      case 'feather': ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * .55, 0, 0, s); ctx.quadraticCurveTo(-s * .55, 0, 0, -s); ctx.globalAlpha = al * .85; ctx.fill(); ctx.globalAlpha = al; ctx.lineWidth = .8; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s * 1.2); ctx.stroke(); break;
      case 'leaf': ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * .7, 0, 0, s); ctx.quadraticCurveTo(-s * .7, 0, 0, -s); ctx.fill(); ctx.strokeStyle = 'rgba(40,110,40,.6)'; ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke(); break;
      case 'petal': for (var i = 0; i < 5; i++) { ctx.rotate(1.2566); ctx.beginPath(); ctx.ellipse(0, -s * .55, s * .35, s * .55, 0, 0, 6.28); ctx.fill(); } ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(0, 0, s * .22, 0, 6.28); ctx.fill(); break;
      case 'bubble': ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, s, 0, 6.28); ctx.stroke(); ctx.globalAlpha = al * .5; ctx.beginPath(); ctx.arc(-s * .35, -s * .35, s * .25, 0, 6.28); ctx.fillStyle = '#fff'; ctx.fill(); break;
      case 'drop': ctx.beginPath(); ctx.moveTo(0, -s * 1.4); ctx.quadraticCurveTo(s, s * .3, 0, s); ctx.quadraticCurveTo(-s, s * .3, 0, -s * 1.4); ctx.fill(); break;
      case 'snow': ctx.lineWidth = 1.2; ctx.shadowColor = '#bfefff'; ctx.shadowBlur = 6; for (var j = 0; j < 3; j++) { ctx.rotate(1.047); ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.stroke(); } break;
      case 'shard': ctx.shadowColor = p.c; ctx.shadowBlur = 8; ctx.beginPath(); ctx.moveTo(0, -s * 1.6); ctx.lineTo(s * .55, 0); ctx.lineTo(0, s * 1.6); ctx.lineTo(-s * .55, 0); ctx.closePath(); ctx.fill(); break;
      case 'shoot': ctx.rotate(-p.a); var g = ctx.createLinearGradient(0, 0, -p.vx * 14, -p.vy * 14); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(180,150,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-p.vx * 14, -p.vy * 14); ctx.stroke(); break;
      case 'gather': ctx.shadowColor = p.c; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, 0, s, 0, 6.28); ctx.fill(); break;
    }
    ctx.restore();
  }
  function frame(now) {
    if (!alive) return;
    if (!cv.isConnected) { alive = false; window.removeEventListener('resize', size); return; }
    var dt = Math.min(3, (now - last) / 16.7); last = now;
    ctx.clearRect(0, 0, W0, H0);
    BG.forEach(function (b) { b.p += .03 * b.s * dt; ctx.globalAlpha = .35 + .35 * Math.sin(b.p); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.28); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (!calm && now > nextShoot) { nextShoot = now + 2200 + R() * 3000; add(make('shoot', W0 * (.2 + R() * .8), -10, -(4 + R() * 3), 3 + R() * 2, 70, 2, '#fff')); }
    if (amb && !calm) { amb.acc += amb.rate * dt / 60; while (amb.acc >= 1) { amb.acc--; var r0 = amb.box(); var pp = elPart(amb.el, r0.x + (R() - .5) * r0.w, r0.y + (R() - .5) * r0.h, .6, amb.ice); pp.vy -= .4; add(pp); } }
    for (var i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      if (p.k === 'gather') { var dx = p.tx - p.x, dy = p.ty - p.y; p.vx += dx * .004 * dt; p.vy += dy * .004 * dt; p.vx *= .93; p.vy *= .93; }
      else { p.vy += p.g * dt; p.vx *= .992; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; p.life -= dt;
      if (p.life <= 0 || p.y > H0 + 40 || p.x < -60) { P.splice(i, 1); continue; }
      drawP(p, Math.min(1, p.life / (p.max * .35)));
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    burst: function (x, y, el, rar, ice) { if (calm) return; var n = [14, 28, 55, 110][SM_RK[rar]], sp = [2.2, 3, 4, 5.5][SM_RK[rar]]; for (var i = 0; i < n; i++) add(elPart(el, x, y, sp, ice)); if (SM_RK[rar] >= 2) for (var j = 0; j < n / 2; j++) add(elPart('star', x, y, sp * 1.2)); },
    gather: function (x, y, n, col) { if (calm) return; for (var i = 0; i < n; i++) { var a = R() * 6.28, d = 300 + R() * 400, p = make('gather', x + Math.cos(a) * d, y + Math.sin(a) * d, 0, 0, 70 + R() * 30, 1.5 + R() * 2.5, col); p.tx = x; p.ty = y; add(p); } },
    ambient: function (el, rar, box, ice) { amb = { el: el, rate: [4, 9, 18, 34][SM_RK[rar]], box: box, acc: 0, ice: ice }; },
    stopAmbient: function () { amb = null; }
  };
}

/* ---- 魔法陣（SVG 分層：外圈順時針、內圈逆時針；稀有度決定圈數與顏色） ---- */
function smCircle(rar, el) {
  var rk = SM_RK[rar], runes = '✦ ASTRA ✧ STELLA ✦ LUMEN ✧ MAGIA ✦ ASTRA ✧ STELLA ✦ LUMEN ✧ MAGIA ✦ ';
  var star = function (n, r1, r2) { var s = ''; for (var i = 0; i < n * 2; i++) { var a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? r2 : r1; s += (i ? 'L' : 'M') + (200 + r * Math.cos(a)).toFixed(1) + ' ' + (200 + r * Math.sin(a)).toFixed(1); } return s + 'Z'; };
  var svg = '<svg viewBox="0 0 400 400" aria-hidden="true"><defs><path id="smrp" d="M200 200 m-176 0 a176 176 0 1 1 352 0 a176 176 0 1 1 -352 0"/></defs>' +
    '<g class="o">' + '<circle cx="200" cy="200" r="194" class="ln"/>' +
      (rk >= 1 ? '<circle cx="200" cy="200" r="186" class="ln th"/>' : '') +
      '<text class="rn"><textPath href="#smrp">' + runes + '</textPath></text>' +
      (rk >= 2 ? '<circle cx="200" cy="200" r="160" class="ln"/><path class="ln" d="' + star(12, 160, 146) + '"/>' : '') + '</g>' +
    '<g class="i">' + '<circle cx="200" cy="200" r="132" class="ln"/>' +
      (rk >= 1 ? '<path class="ln" d="' + star(4, 132, 54) + '"/><path class="ln" d="' + star(4, 132, 54).replace(/M|L/g, ' ') + '" style="display:none"/>' : '') +
      (rk >= 2 ? '<polygon class="ln" points="200,74 309,263 91,263"/><polygon class="ln" points="200,326 309,137 91,137"/>' : '') +
      (rk >= 3 ? '<circle cx="200" cy="200" r="104" class="ln th"/><path class="ln ec" d="' + star(8, 100, 30) + '"/>' : '') + '</g>' +
    '<g class="c"><path class="fill" d="' + star(4, rk >= 3 ? 70 : 52, 14) + '"/><circle cx="200" cy="200" r="' + (rk >= 3 ? 34 : 22) + '" class="ln ec"/></g></svg>';
  return '<div class="sms-circle rr-' + rar + '" style="--rc:' + SM_COL[rar] + ';--ec:' + (SM_ELC[el] || '#fff') + '">' +
    '<img src="assets/summon/circles/circle-' + SM_CIRCLE[rar] + '.webp" alt="" onload="this.parentNode.classList.add(\'has-img\')" onerror="this.remove()">' + svg + '</div>';
}
function smBack() { // 卡背：優先使用 assets/summon/cards/card-back.webp，其次 assets/cg/card-back.png，都沒有時用 CSS 畫的星辰羅盤
  return '<div class="sc-back"><i class="cb"><b>✦</b></i><img src="assets/summon/cards/card-back.png" alt="" onload="this.parentNode.classList.add(\'has-img\')" onerror="this.remove()"></div>';
}
function smCard(g, i) {
  var d = g.d, rar = d.rar, f = SM_FLIP[rar], face = g.it ? itemFace(g.ik) : faceOf(d, g.inst ? g.inst.stage : null);
  return '<button class="sc rr-' + rar + '" data-i="' + i + '" style="--fd:' + f[0] + 's;--rot:' + f[1] + 'deg;--rc:' + SM_COL[rar] + ';--ec:' + (SM_ELC[d.el] || '#fff') + ';--i:' + i + '" aria-label="第 ' + (i + 1) + ' 張卡，點擊翻牌">' +
    '<i class="sc-aura"></i><i class="sc-rays"></i>' +
    '<div class="sc-in">' + smBack() +
      '<div class="sc-front mc2 r-' + rar + (g.it ? ' itm' : '') + ' el-' + d.el + (d.fx ? ' has-fx fxc-' + d.fx : '') + '"><div class="fw"><div class="pic"><img class="' + (d.art || g.it ? 'full' : 'baked') + '" src="' + face + '" alt="">' + fxHtml(d) + '</div>' +
      '<img class="frm" src="assets/cg/frame3-' + rar.toLowerCase() + '.png" alt="">' +
      (g.it ? '' : '<span class="lv">Lv.<b>' + (g.inst ? g.inst.lv : 1) + '</b></span>') +
      (g.it ? '<img class="elb sv-eli" src="' + face + '" alt="">' : '<img class="elb" src="assets/battle/badge-' + d.el + '.png" alt="">') + '<span class="nm">' + esc(d.zh) + '</span></div></div>' +
    '</div>' +
    '<i class="sc-burst"><img src="assets/summon/effects/glow-' + SM_GLOW[rar] + '.webp" alt="" onerror="this.remove()"></i>' +
    (g.it ? '<span class="sc-tag qty">' + (g.capped ? '已達上限' : '×' + g.qty) + '</span>' : (g.frag || g.dup) ? '<span class="sc-tag dup">' + dupTxt(g, 1) + '</span>' : '<span class="sc-tag new"><img src="assets/summon/ui/ribbon-new.png" alt=""><b>NEW</b></span>') + '</button>';
}
var Summon = (function () {
  var ov, stage, fx, got, multi, state, flipped, talkT, hlT, rec, curI = -1, showZh = true, timers = [];
  function T(fn, ms) { var t = setTimeout(function () { if (ov && ov.isConnected) fn(); }, ms); timers.push(t); return t; }
  function calm() { return Sfx.get('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function setState(s) { state = s; ov.dataset.state = s; }
  function fit() {
    if (!ov || !ov.isConnected) return window.removeEventListener('resize', fit);
    var port = innerWidth < innerHeight * .9; ov.classList.toggle('port', port);
    var W0 = port ? 1080 : 1920, H0 = port ? 1920 : 1080;
    stage.style.setProperty('--k', Math.min(innerWidth / W0, innerHeight / H0));
  }
  function cardEl(i) { return ov.querySelector('.sc[data-i="' + i + '"]'); }
  function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }
  function close(toPage) {
    timers.forEach(clearTimeout); clearInterval(talkT); clearTimeout(hlT); try { speechSynthesis.cancel(); } catch (e) { } try { rec && rec.abort(); } catch (e) { }
    Sfx.bgm(false); ov.classList.add('out'); var o = ov; setTimeout(function () { o.remove(); }, 350);
    if (toPage) CG.go(toPage); else render();
  }
  /* ---------- 進場：星空 → 魔法陣 → 卡背升起 ---------- */
  function run(list) {
    got = list; multi = got.length > 1; flipped = got.map(function () { return false; }); curI = -1;
    var top = got.reduce(function (a, g) { return SM_RK[g.d.rar] > SM_RK[a.d.rar] ? g : a; }, got[0]);
    var old = document.querySelector('.sms'); if (old) old.remove();
    ov = document.createElement('div');
    ov.className = 'sms ' + (multi ? 'multi' : 'single') + ' top-' + top.d.rar + (calm() ? ' calm' : '');
    ov.innerHTML = '<div class="sms-bg"><i class="img" style="background-image:url(assets/summon/backgrounds/summon-bg.jpg)"></i><i class="neb"></i></div>' +
      '<i class="sms-dim"></i><canvas class="sms-cv"></canvas>' +
      '<div class="sms-stage">' +
        '<div class="sv-brand"><img src="assets/summon/ui/title-frame.png" alt=""><b>星願召喚</b></div>' +
        '<div class="sms-altar"><img class="sms-floor" src="assets/summon/circles/circle-glow.png" alt="">' + smCircle(top.d.rar, top.d.el) + '<i class="sms-pillar" style="--rc:' + SM_COL[top.d.rar] + '"></i>' +
          '<div class="sms-cards">' + got.map(smCard).join('') + '</div></div>' +
        '<div class="sms-title" aria-live="polite"></div>' +
        '<div class="sms-hint">點擊卡牌，揭開你的星願命運<small>Tap the card to reveal your destiny!</small></div>' +
        (multi ? '<div class="sms-bar"><button data-a="one">逐張翻牌</button><button data-a="all">全部翻開</button><button data-a="sum">查看召喚結果</button><button data-a="back">返回召喚殿</button></div>' : '') +
        (multi ? '<div class="sv-witch"><img src="assets/summon/ui/witch.png" alt=""></div><div class="sv-bub"><img src="assets/summon/ui/bubble.png" alt=""><p></p></div>' +
          '<div class="sv-res"><button data-a="again" class="ag"><i>⟳</i><span>再抽一次<small>（消耗 10 張星願券）</small></span></button><button data-a="back" class="hm"><i>⌂</i><span>返回召喚殿</span></button><button data-a="dex" class="bk"><i>📖</i><span>查看收藏</span></button></div>' : '') +
        '<div class="sms-panel"></div><div class="sms-sum"></div>' +
        '<button class="sms-skip">跳過動畫 ▶▶</button>' +
        '<div class="sms-tools"><button class="sms-snd" aria-label="音效開關">' + (Sfx.on() ? '🔊' : '🔇') + '</button><button class="sms-set" aria-label="音量設定">⚙</button></div>' +
      '</div><i class="sms-flash"></i>';
    document.body.appendChild(ov);
    stage = ov.querySelector('.sms-stage');
    fit(); window.addEventListener('resize', fit);
    fx = SmFx(ov.querySelector('.sms-cv'), calm());
    bind();
    setState('entering'); Sfx.play('summon-start'); Sfx.bgm(true);
    T(function () { setState('circle-activation'); Sfx.play('magic-circle'); var c = center(ov.querySelector('.sms-circle')); fx.gather(c.x, c.y, [20, 35, 60, 100][SM_RK[top.d.rar]], SM_COL[top.d.rar]); }, calm() ? 50 : 500);
    T(function () { setState('card-rising'); Sfx.play('card-rise'); if (multi) got.forEach(function (g, i) { T(function () { Sfx.play('card-deal'); }, i * 120); }); }, calm() ? 100 : 1200);
    T(function () { setState('waiting-for-flip'); Sfx.play('card-hover'); }, calm() ? 400 : (multi ? 1300 + got.length * 120 + 500 : 2000));
  }
  /* ---------- 翻牌 ---------- */
  function flip(i, quick) {
    if (flipped[i] || state === 'entering' || state === 'circle-activation') return Promise.resolve();
    flipped[i] = true;
    var g = got[i], d = g.d, el = cardEl(i), rar = d.rar, rk = SM_RK[rar], f = SM_FLIP[rar], cm = calm();
    var dur = cm ? .45 : quick ? Math.min(.6, f[0]) : f[0];
    el.style.setProperty('--fd', dur + 's'); el.style.setProperty('--rot', (cm || quick ? 180 : f[1]) + 'deg');
    if (!multi) setState('card-flipping'); else ov.classList.add('anyflip');
    var pre = 0;
    if (rar === 'SSR' && !quick && !cm) { // 傳說：畫面變暗→光環聚集→緩慢升高→旋轉
      pre = 700; ov.classList.add('ssr-go'); var c0 = center(el); fx.gather(c0.x, c0.y, 90, '#ffe08a'); Sfx.play('magic-circle');
    }
    return new Promise(function (done) {
      T(function () {
        el.classList.add('tilt'); Sfx.play('card-flip');
        T(function () {
          el.classList.remove('tilt'); el.classList.add('flipping', 'flipped');
          T(function () { // 翻到正面瞬間：稀有度光效＋音效
            el.classList.remove('flipping'); el.classList.add('shown', 'pop'); if (rar === 'SSR') ov.classList.remove('ssr-go');
            var c = center(el); fx.burst(c.x, c.y, d.el, rar, d.fx === 'ice');
            Sfx.play('reveal-' + rar.toLowerCase(), 0, multi && rk < 2);
            if (rar === 'SSR' && !cm) { ov.classList.add('flash'); T(function () { ov.classList.remove('flash'); }, 700); }
            if (!multi) reveal(i); else { if (!g.it) { if (rk >= 2 && !quick) CardVoice.say(d, (g.frag || g.dup) ? 'dup' : 'summon', null, false, tierOf(d, g.inst && g.inst.stage)); collectPhrase(d, lineOf(g)); } if (flipped.every(Boolean)) T(function () { summary(); }, quick ? 500 : 1100); }
            done();
          }, dur * 1000);
        }, cm || quick ? 0 : 160);
      }, pre);
    });
  }
  function lineOf(g) { if (g.it) return ['You got ' + (/^[AEIOU]/.test(g.it.en) ? 'an ' : 'a ') + g.it.en + '!', '獲得 ' + g.it.zh + ' ×' + g.qty]; return CardVoice.lines(g.d, (g.frag || g.dup) ? 'dup' : 'summon', tierOf(g.d, g.inst && g.inst.stage)); }
  /* ---------- 單抽：角色揭曉＋資訊＋對話框 ---------- */
  function reveal(i) {
    var g = got[i], d = g.d, rk = SM_RK[d.rar];
    setState('card-revealed');
    var title = ov.querySelector('.sms-title');
    if (d.rar === 'SSR') title.innerHTML = '<b>傳說召喚成功！</b><small>LEGENDARY SUMMON!</small>';
    else if (d.rar === 'SR') title.innerHTML = '<b>史詩召喚成功！</b><small>EPIC SUMMON!</small>';
    else title.innerHTML = '<b>召喚成功！</b><small>SUMMON SUCCESS!</small>';
    title.className = 'sms-title rr-' + d.rar;
    var box = center(cardEl(i).querySelector('.sc-in'));
    fx.ambient(d.el, d.rar, function () { var b = center(cardEl(i).querySelector('.sc-in')); return { x: b.x, y: b.y, w: b.w * 1.3, h: b.h * 1.1 }; }, d.fx === 'ice');
    panel(i, true);
    T(function () { setState('dialogue'); }, 300);
  }
  function panel(i, auto) {
    curI = i;
    var g = got[i], d = g.d, rk = SM_RK[d.rar], stars = rk + 2, ln = lineOf(g), cm = calm();
    var p = ov.querySelector('.sms-panel');
    p.className = 'sms-panel on rr-' + d.rar + ' pel-' + d.el;
    if (g.it) { stars = 0; }
    var itemMeta = g.it ? '<div class="sv-meta"><span><img class="sv-ii" src="' + itemFace(g.ik) + '" alt="">' + g.it.cat + '</span><span>' + (g.it.lim ? '限定道具' : '道具') + '</span></div>' : '';
    if (!multi && g.it) p.innerHTML =
      '<div class="sv-ladder">' + ['SSR', 'SR', 'R', 'N'].map(function (r) { return '<span class="pl rr-' + r + (r === d.rar ? ' on' : '') + '"><img src="assets/summon/ui/plate-' + r.toLowerCase() + '.png" alt=""><b>' + r + '</b><small>' + SM_RNAME[r] + '</small></span>'; }).join('') + '</div>' +
      '<div class="sv-name"><img src="assets/summon/ui/name-panel.png" alt=""><b>' + esc(d.zh) + '</b><span>' + esc(d.en) + '</span></div>' + itemMeta +
      '<div class="sv-lv"><img src="assets/summon/ui/bar-cream.png" alt=""><b>持有 ×' + itemCnt(g.ik) + '</b></div>' +
      '<div class="sv-get ' + (g.capped ? 'dup' : 'new') + '">' + (g.capped ? '道具已達上限 999' : '獲得 ' + esc(d.zh) + ' ×' + g.qty) + '</div>' +
      '<div class="sv-dlg"><img class="frame" src="assets/summon/ui/dialogue-panel.png" alt=""><div class="ava itm"><img src="' + itemFace(g.ik) + '" alt=""></div>' +
        '<button data-t="play" class="spk" aria-label="播放"><img src="assets/summon/ui/btn-speaker.png" alt=""></button>' +
        '<div class="txt"><div class="en" lang="en"></div><div class="zh">' + esc(ln[1]) + '</div></div><div class="pn-tip"></div>' +
        '<div class="tools"><button data-t="zh" class="' + (showZh ? 'on' : '') + '">中文 ' + (showZh ? '顯示' : '隱藏') + '</button></div>' +
        '<div class="ctl"><button data-t="slow" class="ic" aria-label="慢速播放"><img src="assets/summon/ui/btn-speaker.png" alt=""><i>慢速</i></button><button data-t="play" class="sv-rp"><img src="assets/summon/ui/btn-replay.png" alt="">重播</button><button data-t="go" class="cont">繼續 ▶</button></div></div>' +
      '<button class="sv-side voc" data-t="bag"><i>🎒</i><b>道具背包</b></button>';
    else if (!multi) p.innerHTML =
      '<div class="sv-ladder">' + ['SSR', 'SR', 'R', 'N'].map(function (r) { return '<span class="pl rr-' + r + (r === d.rar ? ' on' : '') + '"><img src="assets/summon/ui/plate-' + r.toLowerCase() + '.png" alt=""><b>' + r + '</b><small>' + SM_RNAME[r] + '</small></span>'; }).join('') + '</div>' +
      '<div class="sv-name"><img src="assets/summon/ui/name-panel.png" alt=""><b>' + esc(d.zh) + '</b><span>' + esc(d.en) + '</span></div>' +
      '<div class="sv-meta"><span><img src="assets/summon/elements/icon-' + d.el + '.png" alt="">' + ELEMENTS[d.el].name + '屬性</span><span><img src="assets/summon/ui/badge-butterfly.png" alt="">' + esc(d.race) + '</span></div>' +
      '<div class="sv-stars pn-stars">' + Array.from({ length: stars }, function (_, k) { return '<i style="--k:' + k + '">★</i>'; }).join('') + '</div>' +
      '<div class="sv-lv"><img src="assets/summon/ui/bar-cream.png" alt=""><b>Lv.' + (g.inst ? g.inst.lv : 1) + '</b></div>' +
      '<div class="sv-get ' + ((g.frag || g.dup) ? 'dup' : 'new') + '">' + ((g.frag || g.dup) ? dupTxt(g) : 'NEW 首次取得') + '</div>' +
      '<div class="sv-dlg"><img class="frame" src="assets/summon/ui/dialogue-panel.png" alt=""><div class="ava"><img src="' + avatarOf(d, g.inst && g.inst.stage) + '" alt=""></div>' +
        '<button data-t="play" class="spk" aria-label="播放"><img src="assets/summon/ui/btn-speaker.png" alt=""></button>' +
        '<div class="txt"><div class="en" lang="en"></div><div class="zh">' + esc(ln[1]) + '</div></div><div class="pn-tip"></div>' +
        '<div class="tools"><button data-t="zh" class="' + (showZh ? 'on' : '') + '">中文 ' + (showZh ? '顯示' : '隱藏') + '</button><button data-t="echo">🎤 跟讀</button></div>' +
        '<div class="ctl"><button data-t="slow" class="ic" aria-label="慢速播放"><img src="assets/summon/ui/btn-speaker.png" alt=""><i>慢速</i></button><button data-t="play" class="sv-rp"><img src="assets/summon/ui/btn-replay.png" alt="">重播</button><button data-t="go" class="cont">繼續 ▶</button></div></div>' +
      '<button class="sv-side fav' + (isFav(ln[0]) ? ' on' : '') + '" data-t="fav"><i>📖</i><b>' + (isFav(ln[0]) ? '已收藏' : '句子收藏') + '</b></button>' +
      '<button class="sv-side voc" data-t="voc"><i>📚</i><b>單字學習</b></button>';
    else if (g.it) p.innerHTML = '<button class="pn-x" aria-label="關閉">✕</button>' +
      '<div class="pn-info"><span class="pn-rar rr-' + d.rar + '">' + d.rar + '<small>' + SM_RNAME[d.rar] + '</small></span><b class="pn-zh">' + esc(d.zh) + '</b><span class="pn-en">' + esc(d.en) + '</span>' +
        '<div class="pn-chips"><span class="ch"><img src="' + itemFace(g.ik) + '" alt="">' + g.it.cat + '</span>' + (g.it.lim ? '<span class="ch dup">限定道具，活動期間限定取得</span>' : '') + '<span class="ch new">' + (g.capped ? '道具已達上限 999' : '獲得 ' + esc(d.zh) + ' ×' + g.qty) + '</span><span class="ch">持有 ×' + itemCnt(g.ik) + '</span></div></div>' +
      '<div class="pn-talk"><div class="en" lang="en"></div><div class="zh">' + esc(ln[1]) + '</div><div class="pn-tip"></div>' +
        '<div class="pn-btns"><button data-t="play">▶ 播放</button><button data-t="slow">🐢 慢速</button><button data-t="bag">🎒 道具背包</button></div></div>';
    else p.innerHTML = (multi ? '<button class="pn-x" aria-label="關閉">✕</button>' : '') +
      '<div class="pn-info"><span class="pn-rar rr-' + d.rar + '">' + d.rar + '<small>' + SM_RNAME[d.rar] + '</small></span>' +
        '<span class="pn-stars">' + Array.from({ length: stars }, function (_, k) { return '<i style="--k:' + k + '">★</i>'; }).join('') + '</span>' +
        '<b class="pn-zh">' + esc(d.zh) + '</b><span class="pn-en">' + esc(d.en) + '</span>' +
        '<div class="pn-chips"><span class="ch el"><img src="assets/battle/badge-' + d.el + '.png" alt="">' + ELEMENTS[d.el].name + '屬性・' + SM_ELNAME[d.el] + '</span><span class="ch">' + esc(d.race) + '</span><span class="ch">初始 Lv.' + (g.inst ? g.inst.lv : 1) + '</span>' +
        ((g.frag || g.dup) ? '<span class="ch dup">' + dupTxt(g) + '</span>' : '<span class="ch new">NEW 首次取得</span>') + '</div></div>' +
      '<div class="pn-talk"><div class="en" lang="en"></div><div class="zh">' + esc(ln[1]) + '</div>' +
        '<div class="pn-tip"></div>' +
        '<div class="pn-btns"><button data-t="play">▶ 播放</button><button data-t="slow">🐢 慢速</button><button data-t="zh" class="' + (showZh ? 'on' : '') + '">中文 ' + (showZh ? '顯示' : '隱藏') + '</button>' +
        '<button data-t="echo">🎤 跟讀</button><button data-t="fav">' + (isFav(ln[0]) ? '⭐ 已收藏' : '☆ 收藏句子') + '</button>' +
        (multi ? '' : '<button data-t="go" class="pn-go">繼續 ▶</button>') + '</div></div>';
    p.querySelector('.zh').classList.toggle('hide', !showZh);
    if (!g.it) collectPhrase(d, ln);
    else { var tip0 = p.querySelector('.pn-tip'); if (tip0) tip0.innerHTML = (g.capped ? '<b>道具已達上限 999</b>　' : '') + (g.it.lim ? '<b>限定道具，活動期間限定取得</b>　' : '') + g.it.desc + '<small>' + (g.it.mat || g.it.cat === '進化素材' || g.it.cat === '升星道具' ? '素材已放入背包，可在「卡牌進化」中使用' : '道具已放入背包，可在卡片詳細資訊中使用') + '</small>'; }
    // 星星依序出現
    p.querySelectorAll('.pn-stars i').forEach(function (s, k) { T(function () { s.classList.add('on'); Sfx.play('star-appear', 0, false, k); }, (cm ? 0 : 250) + k * (cm ? 0 : 180)); });
    // 英文逐字（逐詞）顯示，中文直接顯示
    var en = p.querySelector('.en'), words = ln[0].split(/\s+/), k = 0;
    en.innerHTML = words.map(function (w, j) { var key = w.toLowerCase().replace(/[^a-z']/g, '').replace(/'s$/, ''); return '<span class="w' + (SM_VOCAB[key] ? ' vk' : '') + '" data-w="' + esc(key) + '" data-j="' + j + '">' + esc(w) + '</span>'; }).join(' ');
    var ws = en.querySelectorAll('.w');
    clearInterval(talkT);
    if (cm) ws.forEach(function (w) { w.classList.add('in'); });
    else talkT = setInterval(function () { if (!ov.isConnected || k >= ws.length) return clearInterval(talkT); ws[k++].classList.add('in'); }, 110);
    if (auto) T(function () { speak(false); }, cm ? 200 : 600);
  }
  function isFav(en) { return (S.inv.phr || []).some(function (x) { return x.en === en && x.fav; }); }
  function speak(slow) {
    if (curI < 0) return; var g = got[curI], ln = lineOf(g), p = ov.querySelector('.sms-panel'), ws = p.querySelectorAll('.en .w');
    ws.forEach(function (w) { w.classList.add('in'); w.classList.remove('hl'); }); clearInterval(talkT); clearTimeout(hlT);
    // 句子逐字標示：有 boundary 事件用事件，沒有就依語速估算
    var starts = [], pos = 0; ln[0].split(/\s+/).forEach(function (w) { pos = ln[0].indexOf(w, pos); starts.push(pos); pos += w.length; });
    var gotB = false, t0 = 0;
    function mark(j) { ws.forEach(function (w, q) { w.classList.toggle('hl', q === j); }); }
    function est(j) { if (gotB || j >= ws.length || !ov.isConnected) return; mark(j); hlT = setTimeout(function () { est(j + 1); }, (220 + ws[j].textContent.length * 55) * (slow ? 1.6 : 1)); }
    CardVoice.speak(g.d, ln[0], { slow: slow, force: true,
      onstart: function () { est(0); },
      onword: function (ci) { gotB = true; clearTimeout(hlT); var j = 0; starts.forEach(function (s, q) { if (s <= ci) j = q; }); mark(j); },
      onend: function () { clearTimeout(hlT); mark(-1); } });
  }
  function echo(btn) { // 跟讀練習：只做回饋，不影響已取得的卡片
    var g = got[curI], ln = lineOf(g), tip = ov.querySelector('.pn-tip'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { tip.innerHTML = '這個瀏覽器不支援語音辨識，請改用 Chrome 或 Edge 練習跟讀。'; return; }
    try { speechSynthesis.cancel(); } catch (e) { }
    rec = new SR(); rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
    btn.classList.add('rec'); btn.textContent = '🎙️ 請唸出句子…'; tip.innerHTML = '請對著麥克風唸：<b>' + esc(ln[0]) + '</b>';
    var norm = function (s) { return s.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean); };
    rec.onresult = function (e) {
      var target = norm(ln[0]), best = 0, heard = '';
      for (var a = 0; a < e.results[0].length; a++) { var h = norm(e.results[0][a].transcript), hit = target.filter(function (w) { return h.indexOf(w) >= 0; }).length / target.length; if (hit > best) { best = hit; heard = e.results[0][a].transcript; } }
      var pc = Math.round(best * 100);
      tip.innerHTML = (pc >= 80 ? '🌟 太棒了！' : pc >= 50 ? '👍 很不錯，再試一次會更好！' : '💪 加油，先聽一次再跟著唸！') + ' 跟讀相似度 <b>' + pc + '%</b><small>我聽到：' + esc(heard || '（沒有聽清楚）') + '</small>';
    };
    rec.onerror = function () { tip.innerHTML = '沒有聽到聲音，請確認已允許使用麥克風後再試一次。'; };
    rec.onend = function () { btn.classList.remove('rec'); btn.textContent = '🎤 跟讀'; };
    try { rec.start(); } catch (e) { rec.onend(); }
  }
  /* ---------- 十連：結果總覽 ---------- */
  function summary() {
    setState('result'); fx.stopAmbient(); Sfx.play('summon-complete');
    var cnt = { SSR: 0, SR: 0, R: 0, N: 0 }, shard = 0, nw = 0, ni = 0;
    got.forEach(function (g) { cnt[g.d.rar]++; shard += g.frag; if (g.it) ni++; else if (!g.frag && !g.dup) nw++; });
    ov.querySelector('.sms-panel').className = 'sms-panel';
    var tt = ov.querySelector('.sms-title'); tt.className = 'sms-title ten'; tt.innerHTML = '<b>十連召喚結果</b>';
    ov.querySelector('.sv-bub p').innerHTML = '<span>' + (cnt.SSR ? '太棒了！' : cnt.SR ? '好厲害！' : '召喚完成！') + '</span><span>' + (cnt.SSR || cnt.SR ? '這次召喚獲得了' : '這次收集到') + '</span><em>' + (cnt.SSR ? cnt.SSR + ' 個 SSR！' : cnt.SR ? cnt.SR + ' 個 SR！' : nw + ' 位新角色！') + '</em>' + '<small>新角色 ' + nw + ' 名，道具 ' + ni + ' 件，碎片 +' + shard + '</small>';
    ov.querySelector('.sms-skip').style.display = 'none';
    return;
    var s = ov.querySelector('.sms-sum'); s.className = 'sms-sum on';
    s.innerHTML = '<div class="sum-box"><b class="sum-h">✦ 召喚結果 ✦<small>Summon Results</small></b>' +
      '<div class="sum-cnt">' + ['SSR', 'SR', 'R', 'N'].map(function (r) { return '<span class="rr-' + r + '"><em>' + r + '</em>×' + cnt[r] + '</span>'; }).join('') + '</div>' +
      '<div class="sum-grid">' + got.map(function (g, i) { return '<button class="rr-' + g.d.rar + '" data-i="' + i + '"><img src="' + faceOf(g.d, g.inst && g.inst.stage) + '" alt=""><b>' + esc(g.d.zh) + '</b><small class="' + ((g.frag || g.dup) ? 'dup' : 'new') + '">' + (g.frag ? '碎片 +' + g.frag : 'NEW') + '</small></button>'; }).join('') + '</div>' +
      '<p class="sum-note">新角色 <b>' + nw + '</b> 位・星辰碎片 <b>+' + shard + '</b>・角色台詞已收錄到「卡牌英文圖鑑」</p>' +
      '<div class="sum-btns"><button data-a="cards2">再看卡片</button><button data-a="back">返回召喚殿</button><button data-a="dex">查看收藏</button><button data-a="book">📖 英文圖鑑</button></div></div>';
    ov.querySelector('.sms-skip').style.display = 'none';
  }
  async function flipAll() {
    ov.querySelector('.sms-panel').className = 'sms-panel';
    for (var i = 0; i < got.length; i++) if (!flipped[i]) { flip(i, true); await new Promise(function (r) { T(r, calm() ? 60 : 180); }); }
  }
  function skip() {
    timers.forEach(clearTimeout); timers = [];
    ov.classList.add('skipped'); setState('waiting-for-flip');
    got.forEach(function (g, i) { var el = cardEl(i); flipped[i] = true; el.style.setProperty('--fd', '0s'); el.style.setProperty('--rot', '180deg'); el.classList.add('flipped', 'shown'); });
    if (multi) { got.forEach(function (g) { if (!g.it) collectPhrase(g.d, lineOf(g)); }); summary(); }
    else { Sfx.play('reveal-' + got[0].d.rar.toLowerCase()); reveal(0); }
    ov.querySelector('.sms-skip').style.display = 'none';
  }
  function bind() {
    ov.addEventListener('click', function (e) {
      var t = e.target, b;
      if (t.closest('.sms-skip')) return skip();
      if (t.closest('.sms-snd')) { var on = Sfx.toggle(); t.closest('.sms-snd').textContent = on ? '🔊' : '🔇'; if (!on) Sfx.bgm(false); else Sfx.bgm(true); return; }
      if (t.closest('.sms-set')) return settings();
      if (t.closest('.sms-setbox')) return;
      if ((b = t.closest('.pn-x'))) { ov.querySelector('.sms-panel').className = 'sms-panel'; return; }
      if ((b = t.closest('.sms-panel .w'))) { var w = b.dataset.w, tip = ov.querySelector('.pn-tip'); CardVoice.speak(got[curI].d, w, { force: true, slow: true }); tip.innerHTML = '<b>' + esc(b.textContent.replace(/[^A-Za-z']/g, '')) + '</b>' + (SM_VOCAB[w] ? '：' + SM_VOCAB[w] : '：（點播放聽整句）'); return; }
      if ((b = t.closest('.sms-panel button[data-t]'))) {
        var k = b.dataset.t, g = got[curI], ln = lineOf(g);
        if (k === 'play') speak(false); else if (k === 'slow') speak(true);
        else if (k === 'zh') { showZh = !showZh; ov.querySelector('.sms-panel .zh').classList.toggle('hide', !showZh); b.classList.toggle('on', showZh); b.textContent = '中文 ' + (showZh ? '顯示' : '隱藏'); }
        else if (k === 'echo') echo(b);
        else if (k === 'fav') { collectPhrase(g.d, ln); var on2 = favPhrase(ln[0]); if (b.classList.contains('sv-side')) { b.classList.toggle('on', !!on2); b.querySelector('b').textContent = on2 ? '已收藏' : '句子收藏'; } else b.textContent = on2 ? '⭐ 已收藏' : '☆ 收藏句子'; }
        else if (k === 'voc') { var tp = ov.querySelector('.pn-tip'), seen = {}, ws2 = ln[0].split(/\s+/).map(function (w) { return w.toLowerCase().replace(/[^a-z']/g, '').replace(/'s$/, ''); }).filter(function (w) { if (!SM_VOCAB[w] || seen[w]) return false; return (seen[w] = 1); });
          tp.innerHTML = ws2.length ? '<b>單字學習</b> ' + ws2.map(function (w) { return '<span class="w in vk" data-w="' + esc(w) + '">' + esc(w) + '</span> ' + SM_VOCAB[w]; }).join('　') : '這句沒有需要特別學的單字，試著跟讀整句吧！'; }
        else if (k === 'bag') CG.itemBag();
        else if (k === 'go') { setState('completed'); Sfx.play('summon-complete'); close(); }
        return;
      }
      if ((b = t.closest('.sum-grid button'))) { ov.querySelector('.sms-sum').className = 'sms-sum'; setState('waiting-for-flip'); panel(+b.dataset.i, true); return; }
      if ((b = t.closest('[data-a]'))) {
        var a = b.dataset.a;
        if (a === 'one') { var n0 = flipped.indexOf(false); if (n0 >= 0) flip(n0); }
        else if (a === 'all') flipAll();
        else if (a === 'sum') { if (flipped.every(Boolean)) summary(); else flipAll(); }
        else if (a === 'back') { setState('completed'); close(); }
        else if (a === 'again') { setState('completed'); close(); setTimeout(function () { CG.pull(10); }, 380); }
        else if (a === 'dex') { setState('completed'); close('cards'); }
        else if (a === 'book') CG.phraseBook();
        else if (a === 'cards2') { ov.querySelector('.sms-sum').className = 'sms-sum'; setState('waiting-for-flip'); }
        return;
      }
      if ((b = t.closest('.sc'))) {
        var i = +b.dataset.i;
        if (!flipped[i]) flip(i);
        else if (multi && b.classList.contains('shown')) panel(i, true);
        else if (!multi && (state === 'dialogue' || state === 'card-revealed')) speak(false);
      }
    });
    ov.addEventListener('keydown', function (e) { if (!multi && (e.key === 'Enter' || e.key === ' ') && !flipped[0] && e.target === ov) { e.preventDefault(); flip(0); } });
  }
  function settings() {
    var old = ov.querySelector('.sms-setbox'); if (old) return old.remove();
    var box = document.createElement('div'); box.className = 'sms-setbox';
    var row = function (k, label) { return '<label>' + label + '<input type="range" min="0" max="100" value="' + Math.round(Sfx.get(k) * 100) + '" data-k="' + k + '"><output>' + Math.round(Sfx.get(k) * 100) + '</output></label>'; };
    box.innerHTML = '<b>音量設定</b>' + row('vSfx', '✨ 音效') + row('vVoice', '🗣️ 英文語音') +
      '<label class="ck"><input type="checkbox" data-k="calm"' + (Sfx.get('calm') ? ' checked' : '') + '>減少動態效果</label>';
    box.addEventListener('input', function (e) { var k = e.target.dataset.k; if (!k) return; if (k === 'calm') { Sfx.set('calm', e.target.checked); ov.classList.toggle('calm', e.target.checked); } else { Sfx.set(k, e.target.value / 100); e.target.nextElementSibling.textContent = e.target.value; } });
    stage.appendChild(box);
  }
  return { run: run };
})();

/* ---------- 碎片兌換 ---------- */
/* 碎片商店：指定角色每週輪換（SR ×3、SSR ×2），每日商品每天 0 點刷新、各限購 1 次 */
var SHOP_PRICE = { SR: 400, SSR: 1200, mat: 150, tix: 300 };
function weekNo() { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return Math.floor(d.getTime() / 6048e5); } // 每週一換
function seeded(list, seed, n) {
  return list.map(function (x) { var h = Math.sin((x.id + 1) * 9301 + seed * 49297) * 233280; return { x: x, k: h - Math.floor(h) }; })
    .sort(function (p, q) { return p.k - q.k; }).slice(0, n).map(function (o) { return o.x; });
}
function shopWeek() { var w = weekNo(); return seeded(CARDS.filter(function (d) { return d.rar === 'SR'; }), w, 3).concat(seeded(CARDS.filter(function (d) { return d.rar === 'SSR'; }), w, 2)); }
function shopDay() {
  if (!S.inv.shop || S.inv.shop.day !== today()) S.inv.shop = { day: today(), tix: 0, mat: 0 };
  var n = new Date(); n = Math.floor((n.getTime() - n.getTimezoneOffset() * 6e4) / 864e5);
  return { s: S.inv.shop, el: EKEYS[n % EKEYS.length] }; // 今日進化素材屬性每天輪替
}
function pgShop() {
  var shard = S.inv.frag, day = shopDay(), mat = MATS[day.el];
  var weekCards = shopWeek().map(function (d) {
    var owned = S.cards.some(function (c) { return c.cid === d.id; }), price = SHOP_PRICE[d.rar], can = !owned && shard >= price;
    return '<div class="sh-item ch r-' + d.rar + '"><button class="sh-face" onclick="CG.cardInfo(' + d.id + ')" title="查看角色">' + faceImg(d) +
      '<span class="rb">' + d.rar + '</span><img class="elb" src="assets/battle/badge-' + d.el + '.png" alt=""></button>' +
      '<b>' + esc(d.zh) + '</b><small>' + ELEMENTS[d.el].name + '・' + d.race + '</small>' +
      '<button class="sh-buy"' + (owned ? ' disabled>已擁有' : (can ? '' : ' disabled') + ' onclick="CG.buy(\'ch\',' + d.id + ')"><img src="assets/cg/ic-crystal2.png" alt="">' + fmt(price)) + '</button></div>';
  }).join('');
  var daily = [
    ['tix', '<img src="assets/cg/icon-ticket.png" alt="">', '星願券 ×5', '可進行 5 次單抽', SHOP_PRICE.tix, day.s.tix],
    ['mat', '<span class="emo">' + ELEMENTS[day.el].orb + '</span>', mat + ' ×2', '今日素材・R 進化到 SR 所需', SHOP_PRICE.mat, day.s.mat]
  ].map(function (it) {
    var sold = it[5] >= 1, can = !sold && shard >= it[4];
    return '<div class="sh-item dl"><div class="sh-ico">' + it[1] + '</div><b>' + it[2] + '</b><small>' + it[3] + '</small>' +
      '<button class="sh-buy"' + (sold ? ' disabled>今日已購買' : (can ? '' : ' disabled') + ' onclick="CG.buy(\'' + it[0] + '\')"><img src="assets/cg/ic-crystal2.png" alt="">' + fmt(it[4])) + '</button><em>每日限購 1</em></div>';
  }).join('');
  return head('碎片兌換商店') + '<div class="cg-body"><div class="cg-panel sh-page">' +
    '<div class="sh-top"><span class="sh-bal"><img src="assets/cg/ic-crystal2.png" alt="">星辰碎片 <b>' + fmt(shard) + '</b></span>' +
      '<small>重複抽到的角色會自動轉成碎片：N 5・R 15・SR 40・SSR 120</small></div>' +
    '<h3 class="sh-h">⭐ 本週指定角色<small>每週一輪換</small></h3><div class="sh-row">' + weekCards + '</div>' +
    '<h3 class="sh-h">🕛 每日商品<small>每天 0 點刷新</small></h3><div class="sh-row">' + daily + '</div>' +
  '</div></div>';
}
CG.buy = function (kind, cid) {
  var day = shopDay(), price, label;
  if (kind === 'ch') {
    var d = cardDef(cid); price = SHOP_PRICE[d.rar]; label = '「' + d.zh + '」（' + d.rar + '）';
    if (shopWeek().indexOf(d) < 0) return A.toast('這個角色不在本週商店');
    if (S.cards.some(function (c) { return c.cid === cid; })) return A.toast('已經擁有這個角色');
  } else if (kind === 'tix' || kind === 'mat') {
    if (day.s[kind] >= 1) return A.toast('今天已經買過了，明天再來吧！');
    price = SHOP_PRICE[kind]; label = kind === 'tix' ? '星願券 ×5' : MATS[day.el] + ' ×2';
  } else return;
  if (S.inv.frag < price) return A.toast('星辰碎片不足（需要 ' + fmt(price) + '）');
  if (!confirm('用 ' + fmt(price) + ' 星辰碎片兌換 ' + label + '？')) return;
  S.inv.frag -= price;
  if (kind === 'ch') S.cards.push(newInst(cid));
  else if (kind === 'tix') { S.inv.tickets += 5; day.s.tix++; }
  else { S.inv.mats[day.el] = (S.inv.mats[day.el] || 0) + 2; day.s.mat++; }
  save(); A.toast('兌換成功：' + label); render();
};

/* ---------- 隊伍編成 ---------- */
function teamPortrait(d, stage) {
  var src = avatarOf(d, stage);
  var crop = (!d.art || src === 'assets/cg/ic-dragon2.png') ? 'portrait-square' : src.indexOf('assets/cg/card-') === 0 ? 'portrait-card' : 'portrait-art';
  return '<img class="team-portrait ' + crop + '" src="' + src + '" alt="">';
}
function teamElement(d) { return '<img class="team-element" src="assets/battle/badge-' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '屬性" title="' + ELEMENTS[d.el].name + '屬性">'; }
function pgTeam() {
  var t = S.teams[S.teamIdx];
  var used = {};
  S.teams.forEach(function (tm) { tm.slots.forEach(function (u) { if (u) used[u] = (used[u] || 0) + 1; }); });
  var stats = teamStats(t);
  var combos = teamCombos(t);
  return head('隊伍編成') + '<div class="cg-body"><div class="cg-panel">' +
    '<div class="cg-teamtabs">' + S.teams.map(function (tm, i) {
      return '<button class="' + (i === S.teamIdx ? 'on' : '') + '" onclick="CG.team(' + i + ')">' + esc(tm.name) + '</button>';
    }).join('') + '</div>' +
    '<div class="cg-filters"><input id="tName" value="' + esc(t.name) + '" onchange="CG.rename(this.value)"><button onclick="CG.auto()">自動編成</button><button onclick="CG.starPet()">白貓星寵支援</button><button onclick="CG.clearTeam()">清空</button></div>' +
    '<div class="cg-slots">' + t.slots.map(function (u, i) {
      var c = u ? findInst(u) : null, d = c ? cardDef(c.cid) : null;
      return '<div class="cg-slot' + (c ? ' fill' : '') + (i === S.slotSel ? ' sel' : '') + '" onclick="CG.slot(' + i + ')">' +
        '<div class="info">' + (i === 0 ? '隊長' : i === 5 ? '支援' : '隊員') + '</div>' +
        (c ? teamElement(d) +
          '<div class="cg-face el-' + d.el + '">' + teamPortrait(d, c.stage) + '</div><div class="nm">' + esc(d.zh) + '</div><div class="info">Lv.' + c.lv + '</div>' : '＋') + '</div>';
    }).join('') + '</div>' +
    '<div class="cg-stats"><span>隊伍HP <b>' + fmt(stats.hp) + '</b></span><span>攻擊 <b>' + fmt(stats.atk) + '</b></span><span>回復 <b>' + fmt(stats.rec) + '</b></span>' +
    (stats.lead ? '<span>隊長技 <b>' + esc(stats.lead) + '</b></span>' : '') + '</div>' +
    (combos.length ? '<div class="cg-stats">' + combos.map(function (c) { return '<span>✦ ' + c + '</span>'; }).join('') + '</div>' : '') +
    '<h3>點選位置後，再點選卡片加入</h3><div class="cg-grid">' +
    S.cards.map(function (c) {
      var dd = cardDef(c.cid);
      return '<button class="cg-card r-' + dd.rar + '" onclick="CG.pick(\'' + c.uid + '\')">' + teamElement(dd) + '<div class="cg-face el-' + dd.el + '">' + teamPortrait(dd, c.stage) + '</div><div class="nm">' + esc(dd.zh) + '</div><div class="info">Lv.' + c.lv + '</div></button>';
    }).join('') + '</div></div></div>';
}
function teamStats(t) {
  var hp = 0, atk = 0, rec = 0, lead = '';
  t.slots.forEach(function (u, i) {
    var c = u ? findInst(u) : null; if (!c) return;
    var st = instStats(c), d = cardDef(c.cid);
    hp += st.hp; rec += st.rec;
    atk += Math.round(st.atk * (i === 0 ? 1 : 1));
    if (i === 0) lead = d.lead.name + '（' + d.lead.desc + (curRar(c) === 'SSR' ? '轉珠時間 +1 秒' : '') + '）';
  });
  return { hp: hp, atk: atk, rec: rec, lead: lead };
}
function teamCombos(t) {
  var els = {}, races = {}, out = [];
  t.slots.forEach(function (u) { var c = u ? findInst(u) : null; if (!c) return; var d = cardDef(c.cid); els[d.el] = 1; races[d.race] = (races[d.race] || 0) + 1; });
  var n = t.slots.filter(Boolean).length;
  if (n >= 3) {
    var keys = Object.keys(els);
    if (keys.length === 1) {
      var e = keys[0];
      out.push(ELEMENTS[e].name === '木' ? '全木屬性：回復力 +30%' : ELEMENTS[e].name === '光' ? '全光屬性：護盾效果 +30%' : ELEMENTS[e].name === '暗' ? '全暗屬性：暴擊 +15%' : '全' + ELEMENTS[e].name + '屬性：攻擊力 +30%');
    } else if (keys.length === 5) out.push('五屬性齊全：全隊能力 +20%');
    ['龍族', '妖精族', '神族', '星靈族'].forEach(function (r) {
      if (races[r] === n && n >= 3) out.push('全' + r + '：' + ({ 龍族: '最大生命值 +40%', 妖精族: '回復效果 +40%', 神族: '技能冷卻 -2', 星靈族: '星座聯合技能' })[r]);
    });
  }
  return out;
}
CG.team = function (i) { S.teamIdx = i; S.slotSel = -1; render(); };
CG.rename = function (v) { S.teams[S.teamIdx].name = v || '隊伍'; save(); };
CG.starPet = function () {
  var t=S.teams[S.teamIdx];
  t.slots[5]=t.slots[5]==='star-pet' ? null : 'star-pet';
  S.slotSel=-1; save(); render();
};
CG.slot = function (i) { S.slotSel = i; render(); };
CG.pick = function (uid) {
  if (S.slotSel < 0) return A.toast('請先點選一個位置');
  var t = S.teams[S.teamIdx];
  var old = t.slots.indexOf(uid);
  if (old >= 0) t.slots[old] = null;
  t.slots[S.slotSel] = uid; S.slotSel = -1; save(); render();
};
CG.auto = function () {
  var sorted = S.cards.slice().sort(function (a, b) { return instStats(b).atk - instStats(a).atk; });
  var t = S.teams[S.teamIdx]; t.slots = [null, null, null, null, null, null];
  sorted.slice(0, 6).forEach(function (c, i) { t.slots[i] = c.uid; }); save(); render();
};
CG.clearTeam = function () { S.teams[S.teamIdx].slots = [null, null, null, null, null, null]; save(); render(); };

/* ---------- 強化 ---------- */
var pwUid = null;
function pgPower() {
  var inst = pwUid ? findInst(pwUid) : null, d = inst ? cardDef(inst.cid) : null, st = inst ? instStats(inst) : null;
  return head('卡牌強化') + '<div class="cg-body"><div class="cg-panel">' +
    (inst ? '<h3>' + esc(d.zh) + ' Lv.' + inst.lv + ' / ' + st.cap + '（EXP ' + fmt(inst.xp) + ' / ' + fmt(XP_NEED(inst.lv)) + '）</h3>' +
      '<p>點選下方水晶進行強化：</p><div class="cg-acts">' +
      CRYSTALS.map(function (c) { return '<button class="cg-btn alt" ' + (S.inv.cry[c[0]] <= 0 ? 'disabled' : '') + ' onclick="CG.power(\'' + c[0] + '\')">' + c[1] + ' ×' + S.inv.cry[c[0]] + '<br><small>+' + c[2] + ' EXP</small></button>'; }).join('') +
      ['exp_s', 'exp_m', 'exp_l'].map(function (k) { var it = ITEMS[k]; return '<button class="cg-btn alt" ' + (itemCnt(k) <= 0 ? 'disabled' : '') + ' onclick="CG.useItem(pwUid,\'' + k + '\');closeInfo()"><img class="pw-ii" src="' + itemFace(k) + '" alt=""> ' + it.zh + ' ×' + itemCnt(k) + '<br><small>+' + fmt(it.exp) + ' EXP</small></button>'; }).join('') + '</div>' +
      '<div class="cg-acts"><button class="cg-btn" onclick="CG.unsel()">重新選擇卡片</button></div>'
      : '<p>選擇要強化的卡片：</p><div class="cg-grid">' + S.cards.map(function (c) {
        var dd = cardDef(c.cid);
        return '<button class="cg-card r-' + dd.rar + '" onclick="CG.selPower(\'' + c.uid + '\')"><div class="cg-face el-' + dd.el + '">' + faceImg(dd, null, c.stage) + '</div><div class="nm">' + esc(dd.zh) + '</div><div class="info">Lv.' + c.lv + '</div></button>';
      }).join('') + '</div>') + '</div></div>';
}
CG.selPower = function (u) { pwUid = u; render(); };
CG.unsel = function () { pwUid = null; render(); };
CG.power = function (k) {
  var inst = findInst(pwUid); if (!inst || S.inv.cry[k] <= 0) return;
  var c = CRYSTALS.find(function (x) { return x[0] === k; });
  var st = instStats(inst);
  if (inst.lv >= st.cap) return A.toast('已達等級上限，請先升星');
  var gain = c[2] * (cardDef(inst.cid).el && false ? 1.5 : 1); // 同屬性加成預留
  S.inv.cry[k]--; inst.xp += gain;
  while (inst.lv < st.cap && inst.xp >= XP_NEED(inst.lv)) { inst.xp -= XP_NEED(inst.lv); inst.lv++; }
  if (inst.lv >= st.cap) inst.xp = Math.min(inst.xp, XP_NEED(inst.lv));
  save(); render();
};

/* ---------- 進化 ---------- */
function pgEvolve() {
  return head('卡牌進化') + '<div class="cg-body"><div class="cg-panel"><div class="cg-grid">' +
    S.cards.map(function (c) {
      var d = cardDef(c.cid), st = instStats(c);
      var maxed = c.stage >= 4, can = !maxed && c.lv >= st.cap;
      var req = evoReq(c);
      return '<button class="cg-card r-' + d.rar + '" onclick="CG.evoView(\'' + c.uid + '\')">' +
        '<div class="cg-face el-' + d.el + '">' + faceImg(d, null, c.stage) + '</div><div class="stars">' + '★'.repeat(st.stars) + '</div>' +
        '<div class="nm">' + esc(d.zh) + '</div><div class="info">' + (maxed ? '已達最終階段' : can ? '可進化 → ' + STAR_CAP[c.stage + 1] + '★' : 'Lv.' + c.lv + '/' + st.cap + '・需 ' + req) + '</div></button>';
    }).join('') + '</div></div></div>';
}
var STAGE_LBL = ['N', 'R', 'SR', 'SSR', 'SSR+'];
var EVO_COST = { '0-1': [2, 0], '1-2': [3, 1], '2-3': [4, 2], '3-4': [5, 3], '0-2': [5, 1], '0-3': [8, 3] }; // [屬性素材, 專屬素材]
function evoRoutes(c) { return c.stage >= 4 ? [] : c.stage === 0 ? [1, 2, 3] : [c.stage + 1]; }
function evoPlan(c, to) { // 屬性素材不足時用萬用進化素材補（1 個／大 3 個）；星數需先升到目前稀有度的上限
  to = to || c.stage + 1;
  var d = cardDef(c.cid), cost = EVO_COST[c.stage + '-' + to] || [c.stage + 1, 0];
  var need = cost[0], exNeed = cost[1], have = S.inv.mats[d.el] || 0;
  var mat = Math.min(have, need), lack = need - mat, evo = Math.min(itemCnt('evo'), lack); lack -= evo;
  var evoL = Math.min(itemCnt('evo_l'), Math.ceil(lack / 3)); lack -= evoL * 3;
  var star = c.star || STAR_CAP[c.stage], starNeed = RAR_STAR_MAX[c.stage];
  var coin = 0; for (var s2 = c.stage; s2 < to; s2++) coin += 500 * (s2 + 1);
  return { to: to, need: need, exNeed: exNeed, mat: mat, evo: evo, evoL: evoL, okMat: lack <= 0, okEx: exCnt(c.cid) >= exNeed,
    okStar: star >= starNeed, starNeed: starNeed, coin: coin, okCoin: A.coin.get() >= coin };
}
function evoReq(c) {
  var d = cardDef(c.cid), p = evoPlan(c);
  return MATS[d.el] + '×' + p.need + (p.exNeed ? '・專屬×' + p.exNeed : '') + ' + 🪙' + fmt(p.coin);
}
function evoApply(c, pl) { // 扣除素材並更新稀有度；等級、經驗、星數都保留
  var d = cardDef(c.cid);
  S.inv.mats[d.el] = (S.inv.mats[d.el] || 0) - pl.mat; S.items.evo = itemCnt('evo') - pl.evo; S.items.evo_l = itemCnt('evo_l') - pl.evoL;
  if (pl.exNeed) S.inv.ex[d.id] = exCnt(d.id) - pl.exNeed;
  A.coin.add(-pl.coin);
  c.stage = pl.to; save();
}
CG.evoView = function (uid, to) { closeInfo(); pwUid = uid; fgTo = to || null; CG.go('evolve'); };
CG.evoDo = function (uid, to) { pwUid = uid; fgTo = to || null; CG.fgEvolve(); };

/* ---------- 強化／進化頁（設計畫布 1672×941，依視窗等比縮放） ---------- */
var fgSel = {}, fgTo = null, fgAnim = null;
var FG_SLOTS = ['exp_s', 'exp_m', 'exp_l', 'enh', 'lim'];
function fgCards() {
  return S.cards.slice().sort(function (a, b) { return b.stage - a.stage || (b.star || 0) - (a.star || 0) || b.lv - a.lv; });
}
function fitForge() {
  var st = $('fgStage'); if (!st) return;
  var c = st.parentNode;
  var active = st.querySelector('.fz-av.on');
  if (active) active.parentNode.scrollTop = active.offsetTop - 200;
  st.style.setProperty('--fk', Math.min(c.clientWidth / 1672, c.clientHeight / 941));
}
window.addEventListener('resize', fitForge);
function fgHave(k) { var cr = /^cry_(.+)$/.exec(k); return cr ? (S.inv.cry[cr[1]] || 0) : itemCnt(k); }
function fgExpOf(k) { var cr = /^cry_(.+)$/.exec(k); if (cr) { var c = CRYSTALS.find(function (x) { return x[0] === cr[1]; }); return c ? c[2] : 0; } return (ITEMS[k] && ITEMS[k].exp) || 0; }
/* 模擬：把已選素材全部用上後的等級、經驗與強化加成 */
function fgSim(inst) {
  var st = instStats(inst), lv = inst.lv, xp = inst.xp, gain = 0;
  Object.keys(fgSel).forEach(function (k) { gain += fgExpOf(k) * (fgSel[k] || 0); });
  xp += gain; while (lv < st.cap && xp >= XP_NEED(lv)) { xp -= XP_NEED(lv); lv++; }
  if (lv >= st.cap) xp = Math.min(xp, XP_NEED(lv));
  return { lv: lv, xp: xp, gain: gain, enh: Math.min(ENH_MAX, (inst.enh || 0) + (fgSel.enh || 0)), lim: Math.min(LIM_MAX, (inst.lim || 0) + (fgSel.lim || 0)) };
}
function fgList(inst, x) {
  return '<div class="fz-list" style="left:' + x + 'px"><button class="fz-chev up" onclick="this.nextElementSibling.scrollBy({top:-240,behavior:\'smooth\'})" aria-label="上一頁">︿</button><div class="fz-ls">' +
    fgCards().map(function (c) {
      var d = cardDef(c.cid);
      return '<button class="fz-av r-' + curRar(c) + (c.uid === inst.uid ? ' on' : '') + '" onclick="CG.fgPick(\'' + c.uid + '\')" title="' + esc(d.zh) + '"><img src="' + avatarOf(d, c.stage) + '" alt=""><em>' + curRar(c) + '</em><small>Lv.' + c.lv + '</small></button>';
    }).join('') + '</div><button class="fz-chev dn" onclick="this.previousElementSibling.scrollBy({top:240,behavior:\'smooth\'})" aria-label="下一頁">﹀</button></div>';
}
function fgTabs(evo) {
  return '<div class="fz-tabs"><button class="' + (evo ? '' : 'on') + '" onclick="CG.go(\'power\')">✦ 強化</button><button class="' + (evo ? 'on' : '') + '" onclick="CG.go(\'evolve\')">✦ 進化</button></div>';
}
function fgStars(n, max) { var h = ''; for (var i = 1; i <= max; i++) h += '<i class="' + (i <= n ? 'on' : '') + '">★</i>'; return '<span class="fz-st">' + h + '</span>'; }
function fgStatRows(hp, atk, rec, hp2, atk2, rec2) {
  function row(n, a, b) { return '<div class="fz-r"><span>' + n + '</span><b>' + fmt(a) + '</b>' + (b != null ? '<i>→</i><b class="' + (b > a ? 'up' : '') + '">' + fmt(b) + '</b>' : '') + '</div>'; }
  return row('生命', hp, hp2) + row('攻擊', atk, atk2) + row('回復', rec, rec2);
}
function pgForge() {
  var evo = S.page === 'evolve';
  if (!S.cards.length) return head(evo ? '卡牌進化' : '卡牌強化') + '<div class="cg-body"><div class="cg-panel"><p>還沒有卡片，先去星願召喚吧！</p></div></div>';
  var inst = (pwUid && findInst(pwUid)) || fgCards()[0]; pwUid = inst.uid;
  setTimeout(fitForge, 0);
  return head(evo ? '卡牌進化' : '卡牌強化') + '<div class="fz-canvas"><div class="fz ' + (evo ? 'evo' : 'enh') + '" id="fgStage">' + (evo ? fgEvo(inst) : fgEnh(inst)) + '</div></div>';
}

/* ===== 畫面一：強化頁 ===== */
function fgEnh(inst) {
  var d = cardDef(inst.cid), st = instStats(inst), sim = fgSim(inst), rar = curRar(inst);
  var atCap = inst.lv >= st.cap, canStar = st.stars < st.starMax;
  var pv = instStats(Object.assign({}, inst, { lv: sim.lv, enh: sim.enh, lim: sim.lim }));
  var need = XP_NEED(inst.lv), pct = atCap ? 100 : Math.min(100, inst.xp / need * 100);
  var pct2 = sim.lv > inst.lv ? 100 : atCap ? 100 : Math.min(100, sim.xp / need * 100);
  var any = Object.keys(fgSel).some(function (k) { return fgSel[k] > 0; });
  var bonus = sim.enh + sim.lim * 5;
  var attrs = [['atk','攻擊','sword'], ['hp','生命','heart'], ['rec','回復','heal']];
  function rows(after, bonuses) {
    return attrs.map(function (attr) {
      var key = attr[0], value = (after ? pv : st)[key], up = after && value > st[key];
      return '<div class="attribute"><i class="' + attr[2] + '"></i>' + attr[1] +
        (bonuses ? '加成<b>+' + (key === 'rec' ? sim.enh : bonus) + '%' :
          '<b class="' + (up ? 'raised' : '') + '">' + fmt(value) + (up ? '↑' : '')) + '</b></div>';
    }).join('');
  }
  return fgList(inst, 31) +
    '<div class="fz-card">' + myCell(d, inst) + '</div>' +
    '<div class="fz-main"></div>' + fgTabs(false) +
    '<div class="fz-head"><div class="ava"><img src="' + avatarOf(d, inst.stage) + '" alt=""></div>' +
    '<div class="fz-nb" title="' + esc(d.en) + '"><img src="assets/battle/badge-' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '"><b>' + esc(d.zh) + '</b></div></div>' +
    '<div class="fz-stat"><div class="bx"><h5>強化前</h5>' + rows(false) + '</div>' +
    '<img class="arw" src="assets/forge/arrow.png" alt=""><div class="bx nx"><h5>強化後</h5>' + rows(true) + '</div></div>' +
    '<div class="forge-level">Lv. <b id="fzLv">' + inst.lv + '</b> / ' + st.cap + '</div>' +
    '<div class="fz-exp"><div class="tr"><b class="fl"><i class="pv" style="width:' + pct2 + '%"></i><i class="cur" style="width:' + pct + '%"></i></b></div>' +
    '<span>' + (atCap ? '已達等級上限' : fmt(inst.xp) + ' / ' + fmt(need) + (sim.gain ? '  +' + fmt(sim.gain) : '')) + '</span></div>' +
    '<div class="fz-prev" title="強化素材 ' + sim.enh + '/' + ENH_MAX + (rar === 'SSR' ? '・限定 ' + sim.lim + '/' + LIM_MAX : '') + '">' +
    '<h5>強化加成</h5><div class="big">+' + bonus + '%</div><div class="medals"><i class="sword"></i><i class="heart"></i><i class="heal"></i></div>' +
    rows(false, true) + '</div>' +
    '<div class="fz-slots">' + FG_SLOTS.map(function (k) {
      var it = ITEMS[k], have = itemCnt(k), sel = fgSel[k] || 0, isExp = !!it.exp, lock = '';
      if (isExp && atCap) lock = '需升星';
      else if (k === 'enh' && (inst.enh || 0) >= ENH_MAX) lock = '已達上限';
      else if (k === 'lim' && d.rar !== 'SSR') lock = '限 SSR';
      else if (k === 'lim' && (inst.lim || 0) >= LIM_MAX) lock = '已達上限';
      return '<div class="fz-slot rr-' + it.rar + (have <= 0 && !lock ? ' lack' : '') + (lock ? ' lock' : '') + (sel ? ' sel' : '') + '" onclick="CG.fgAdd(\'' + k + '\',1)" title="' + esc(it.desc) + '">' +
        '<img src="' + itemFace(k) + '" alt=""><b class="nm">' + it.zh + '</b><small class="hv">×' + have + '</small>' +
        (sel ? '<em class="cnt">×' + sel + '</em><button class="mi" onclick="event.stopPropagation();CG.fgAdd(\'' + k + '\',-1)" aria-label="減少">−</button>' : '') +
        (lock ? '<span class="lk">' + lock + '</span>' : have <= 0 ? '<span class="lk red">材料不足</span>' : '') +
        '<button class="pl" onclick="event.stopPropagation();CG.fgAdd(\'' + k + '\',1)" aria-label="增加">+</button></div>';
    }).join('') + '</div>' +
    '<details class="crystal-menu"><summary>星光水晶 ▾</summary><div class="fz-cry">' + CRYSTALS.map(function (c) {
      var k = 'cry_' + c[0], have = S.inv.cry[c[0]] || 0, sel = fgSel[k] || 0;
      return '<button class="' + (sel ? 'sel' : '') + (have <= 0 ? ' off' : '') + '" onclick="CG.fgAdd(\'' + k + '\',1)" oncontextmenu="event.preventDefault();CG.fgAdd(\'' + k + '\',-1)" title="+' + fmt(c[2]) + ' EXP（右鍵減少）">' + c[1].replace('星光水晶', '').replace('星辰水晶', '').replace('星辰結晶', '') + ' ' + have + (sel ? '<b>−' + sel + '</b>' : '') + '</button>';
    }).join('') + '</div></details>' +
    '<button class="fz-btn star" onclick="' + (canStar ? 'CG.fgStar()' : 'CG.go(\'evolve\')') + '"><i>⌃</i>' + (canStar ? '升星' : inst.stage >= 4 ? '星數已滿' : '前往進化') + '</button>' +
    '<button class="fz-btn go' + (any ? '' : ' dim') + '" onclick="CG.fgEnhance()"><i>✦</i>強化</button>' +
    '<button class="fz-btn rs" onclick="CG.fgReset()"><i>↻</i>重置</button>';
}
CG.fgPick = function (uid) { pwUid = uid; fgSel = {}; fgTo = null; render(); };
CG.fgReset = function () { fgSel = {}; render(); };
CG.fgAdd = function (k, n) {
  var inst = findInst(pwUid); if (!inst) return;
  var d = cardDef(inst.cid), st = instStats(inst), have = fgHave(k), cur = fgSel[k] || 0, nx = cur + n;
  if (n > 0) {
    if (have <= cur) return A.toast(have <= 0 ? '材料不足，可到關卡或商店取得' : '已選完持有的數量');
    if (fgExpOf(k)) { var sim = fgSim(inst); if (sim.lv >= st.cap) return A.toast(inst.lv >= st.cap ? '已達等級上限，需升星' : '經驗已足夠升到等級上限'); }
    if (k === 'enh' && (inst.enh || 0) + nx > ENH_MAX) return A.toast('強化加成最多 +30%');
    if (k === 'lim') { if (d.rar !== 'SSR') return A.toast('限定強化素材只能用於 SSR 卡片'); if ((inst.lim || 0) + nx > LIM_MAX) return A.toast('限定強化素材最多 5 個'); }
  }
  fgSel[k] = Math.max(0, nx); Sfx.play('card-hover'); render();
  if (k.indexOf('cry_') === 0) {
    var menu = document.querySelector('#fgStage .crystal-menu');
    if (menu) menu.open = true;
  }
};
CG.fgEnhance = function () {
  var inst = findInst(pwUid); if (!inst) return;
  var ks = Object.keys(fgSel).filter(function (k) { return fgSel[k] > 0; });
  if (!ks.length) return A.toast('請先點選下方素材');
  var sim = fgSim(inst), d = cardDef(inst.cid), e0 = (inst.enh || 0) + (inst.lim || 0) * 5, e1 = sim.enh + sim.lim * 5;
  var res = [];
  if (sim.gain) res.push('EXP +' + fmt(sim.gain));
  if (sim.lv > inst.lv) res.push('Lv.' + inst.lv + ' → Lv.' + sim.lv);
  if (e1 > e0) res.push('強化加成 +' + e0 + '% → +' + e1 + '%');
  modal('<div class="fz-cfm2" role="dialog" aria-modal="true" aria-label="確認強化・' + esc(d.zh) + '">' +
    '<p class="hd">將消耗以下素材：</p><div class="ls">' + ks.map(function (k) {
      var cr = /^cry_(.+)$/.exec(k), nm = cr ? CRYSTALS.find(function (x) { return x[0] === cr[1]; })[1] : ITEMS[k].zh;
      return '<div class="pill">' + (cr ? '<span class="em">💎</span>' : '<img src="' + itemFace(k) + '" alt="">') + '<b>' + nm + ' ×' + fgSel[k] + '</b></div>';
    }).join('') + '</div>' +
    (res.length ? '<div class="gain">' + res.map(function (t) { return '<span>' + t + '</span>'; }).join('') + '</div>' : '') +
    '<div class="bt"><button class="ok" onclick="CG.fgEnhanceDo()">確認強化</button><button class="no" onclick="this.closest(\'.cg-modal\').remove()">取消</button></div></div>');
};
CG.fgEnhanceDo = function () {
  var inst = findInst(pwUid); if (!inst) return;
  var sim = fgSim(inst), lv0 = inst.lv;
  Object.keys(fgSel).forEach(function (k) {
    var n = fgSel[k] || 0; if (!n) return; var cr = /^cry_(.+)$/.exec(k);
    if (cr) S.inv.cry[cr[1]] -= n; else S.items[k] = itemCnt(k) - n;
  });
  inst.lv = sim.lv; inst.xp = sim.xp; inst.enh = sim.enh; inst.lim = sim.lim;
  fgSel = {}; save();
  var m = document.querySelector('.cg-modal'); if (m) m.remove();
  render();
  if (inst.lv > lv0) { // 等級數字跳動＋升級音效
    Sfx.play('reveal-r'); var el = $('fzLv'), v = lv0;
    if (el) { el.classList.add('pop'); var iv = setInterval(function () { v++; el.textContent = v; if (v >= inst.lv) { clearInterval(iv); setTimeout(function () { el.classList.remove('pop'); }, 400); } }, Math.max(40, 600 / (inst.lv - lv0))); el.textContent = lv0; }
    A.toast('升級！Lv.' + lv0 + ' → Lv.' + inst.lv);
  } else { Sfx.play('reveal-n'); A.toast('強化完成！'); }
};
/* 升星：重複卡、升星道具或星辰碎片（擇一），需先升到目前星數的等級上限 */
CG.fgStar = function () {
  var inst = findInst(pwUid); if (!inst) return;
  var d = cardDef(inst.cid), st = instStats(inst), to = st.stars + 1;
  if (st.stars >= st.starMax) return A.toast(inst.stage >= 4 ? '星數已滿' : '已達星數上限，請前往進化');
  var okLv = inst.lv >= st.cap, dup = (S.inv.dup || {})[d.id] || 0, price = STAR_FRAG[to];
  var opts = [['dup', '重複卡', d.zh + ' ×1', dup, dup > 0, avatarOf(d, inst.stage)],
    ['star_s', ITEMS.star_s.zh, '升到 4★ 以內可用', itemCnt('star_s'), to <= 4 && itemCnt('star_s') > 0, itemFace('star_s')],
    ['star_l', ITEMS.star_l.zh, '所有星數皆可用', itemCnt('star_l'), itemCnt('star_l') > 0, itemFace('star_l')],
    ['frag', '星辰碎片', '×' + fmt(price), fmt(S.inv.frag), S.inv.frag >= price, 'assets/cg/ic-crystal2.png']];
  modal('<h3>升星・' + esc(d.zh) + '</h3><div class="fz-su">' + fgStars(st.stars, st.starMax) + '<i>→</i>' + fgStars(to, st.starMax) + '</div>' +
    '<p class="fz-su-t">等級上限 ' + st.cap + ' → <b>' + LV_BY_STAR[to] + '</b>' + (okLv ? '' : '<br><span class="red">需先升到 Lv.' + st.cap + ' 才能升星（目前 Lv.' + inst.lv + '）</span>') + '</p>' +
    '<p class="fz-su-h">選擇一種升星方式：</p><div class="fz-su-o">' + opts.map(function (o) {
      var ok = okLv && o[4];
      return '<button ' + (ok ? '' : 'disabled ') + 'onclick="CG.fgStarDo(\'' + o[0] + '\')"><img src="' + o[5] + '" alt=""><b>' + o[1] + '</b><small>' + o[2] + '</small><em>持有 ' + o[3] + '</em></button>';
    }).join('') + '</div><div class="cg-acts"><button class="cg-btn alt" onclick="this.closest(\'.cg-modal\').remove()">取消</button></div>');
};
CG.fgStarDo = function (kind) {
  var inst = findInst(pwUid); if (!inst) return;
  var d = cardDef(inst.cid), st = instStats(inst), to = st.stars + 1;
  if (inst.lv < st.cap || st.stars >= st.starMax) return;
  if (kind === 'dup') { if (!(S.inv.dup[d.id] > 0)) return; S.inv.dup[d.id]--; }
  else if (kind === 'frag') { if (S.inv.frag < STAR_FRAG[to]) return; S.inv.frag -= STAR_FRAG[to]; }
  else { if (itemCnt(kind) <= 0 || (kind === 'star_s' && to > 4)) return; S.items[kind]--; }
  inst.star = to; save();
  var box = document.querySelector('.cg-modal .box'); // 星星依序點亮
  if (box) {
    box.innerHTML = '<h3>升星成功！</h3><div class="fz-su big">' + fgStars(st.stars, st.starMax) + '</div><p class="fz-su-t">等級上限提高到 <b>' + LV_BY_STAR[to] + '</b></p>';
    var stars = box.querySelectorAll('.fz-st i');
    for (var i = 0; i < to; i++) (function (i) { setTimeout(function () { stars[i].classList.add('on', 'lit'); Sfx.play('star-appear', 0, 0, i); }, 200 + i * 180); })(i);
    setTimeout(function () { var m = document.querySelector('.cg-modal'); if (m) m.remove(); render(); }, 400 + to * 180 + 900);
  } else render();
};

/* ===== 畫面二：進化頁 ===== */
function fgEvo(inst) {
  var d = cardDef(inst.cid), st = instStats(inst), routes = evoRoutes(inst), rar = curRar(inst);
  if (fgTo && routes.indexOf(fgTo) < 0) fgTo = null;
  var to = fgTo || routes[0], maxed = !routes.length, pl = maxed ? null : evoPlan(inst, to), ex = exMat(d);
  var after = maxed ? inst : Object.assign({}, inst, { stage: to }), sa = instStats(after), rar2 = curRar(after);
  function slot(icon, name, have, need, ok, tip, k) {
    return '<button class="fz-eslot' + (need != null && !ok ? ' lack' : '') + (need == null ? ' sub' : '') + '" onclick="CG.fgSlotTip(' + (ok ? 1 : 0) + ',\'' + k + '\')" title="' + esc(tip) + '">' + icon +
      '<b>' + name + '</b><small class="' + (need != null && !ok ? 'red' : '') + '">' + (need != null ? have + ' / ' + need : '持有 ' + have) + '</small></button>';
  }
  var row1 = maxed ? '' : slot('<img src="assets/summon/mats/el-' + d.el + '.png" alt="">', MATS[d.el], fmt(S.inv.mats[d.el] || 0), pl.need, pl.okMat, ELEMENTS[d.el].name + '屬性角色進化用的共通素材', 'mat') +
    slot('<img src="' + itemFace('evo') + '" alt="">', '進化素材', itemCnt('evo') + (pl.evo ? '（用 ' + pl.evo + '）' : ''), null, true, '萬用素材：可代替 1 個屬性素材', 'evo') +
    slot('<img src="' + itemFace('evo_l') + '" alt="">', '進化素材（大）', itemCnt('evo_l') + (pl.evoL ? '（用 ' + pl.evoL + '）' : ''), null, true, '萬用素材：可代替 3 個屬性素材', 'evo_l');
  var row2 = maxed ? '' : (pl.exNeed ? slot(exIcon(d), ex.zh, exCnt(d.id), pl.exNeed, pl.okEx, ex.tip + '・來源：' + ex.src, 'ex') : '<div class="fz-eslot none"><b>專屬素材</b><small>這條路線不需要</small></div>') +
    slot('<img src="assets/cg/icon-coin.png" alt="">', '星光幣', fmt(A.coin.get()), fmt(pl.coin), pl.okCoin, '進化費用', 'coin') +
    slot('<span class="si">★</span>', '星數條件', st.stars + '★', pl.starNeed + '★', pl.okStar, '需先把星數升到 ' + rar + ' 的上限', 'star');
  var can = !maxed && pl.okStar;
  return fgList(inst, 22) + fgTabs(true) +
    '<div class="fz-banner"><b>進化</b><small>' + esc(d.zh) + '</small>' + (routes.length > 1 ? '<div class="fz-routes">' + routes.map(function (t) {
      return '<button class="' + (t === to ? 'on' : '') + '" onclick="CG.fgRoute(' + t + ')">' + STAGE_LBL[inst.stage] + ' → ' + STAGE_LBL[t] + (t - inst.stage > 1 ? '<em>跳級</em>' : '') + '</button>';
    }).join('') + '</div>' : !maxed ? '<div class="fz-routes"><button class="on">' + STAGE_LBL[inst.stage] + ' → ' + STAGE_LBL[to] + '</button></div>' : '') + '</div>' +
    '<img class="fz-arrow a1" src="assets/forge/arrow.png" alt=""><img class="fz-arrow a2" src="assets/forge/arrow.png" alt="">' +
    '<div class="fz-card fz-before"><div class="in">' + myCell(d, inst) + '</div></div>' +
    '<div class="fz-card fz-after"><div class="in">' + myCell(d, after) + '</div><img class="laurel" src="assets/forge/laurel.png" alt=""></div>' +
    '<div class="fz-mp"><h6 class="h1">屬性素材</h6><div class="row r1">' + row1 + '</div><h6 class="h2">專屬素材・條件</h6><div class="row r2">' + row2 + '</div>' + (maxed ? '<p class="mx">已達最終階段<br><small>這張卡已經是最高稀有度</small></p>' : '') + '</div>' +
    '<div class="fz-core"><i class="halo"></i><img src="assets/summon/ui/crystal.png" alt=""></div>' +
    '<div class="fz-sp l"><h5>進化前 <em class="rb r-' + rar + '">' + STAGE_LBL[inst.stage] + '</em></h5><div class="cap">星數 ' + fgStars(st.stars, st.starMax) + '　Lv.' + inst.lv + ' / ' + st.cap + '</div>' + fgStatRows(st.hp, st.atk, st.rec) + '</div>' +
    '<div class="fz-sp r"><h5>進化後 <em class="rb r-' + rar2 + '">' + STAGE_LBL[after.stage] + '</em></h5><div class="cap">星數上限 <b class="up">' + sa.starMax + '★</b>　保留等級、經驗與星數</div>' + fgStatRows(st.hp, st.atk, st.rec, sa.hp, sa.atk, sa.rec) + '</div>' +
    '<button class="fz-btn e1" onclick="CG.fgGuide()"><i>📖</i>圖鑑</button>' +
    '<button class="fz-btn e2' + (can ? '' : ' dim') + '" onclick="CG.fgEvolve()"><i>⌃</i>' + (maxed ? '已達最終階段' : pl.okStar ? (to - inst.stage > 1 ? '跳級進化' : '進化') : '需先升到 ' + pl.starNeed + ' 星') + '</button>' +
    '<button class="fz-btn e3" onclick="CG.fgSynth()"><i>⚒</i>碎片合成</button>';
}
CG.fgRoute = function (t) { fgTo = t; render(); };
CG.fgSlotTip = function (ok, k) {
  var inst = findInst(pwUid), d = cardDef(inst.cid);
  if (k === 'star') return A.toast(ok ? '星數條件已達成' : '需先在「強化」頁升星到上限');
  if (k === 'ex') return A.toast(ok ? exMat(d).tip : '素材不足，可到關卡或商店取得（' + exMat(d).src + '）');
  if (!ok) return A.toast('素材不足，可到關卡或商店取得');
};
/* 進化動畫（約 4 秒，點擊可跳過；設定中關閉動畫則直接顯示結果） */
CG.fgEvolve = function () {
  var inst = findInst(pwUid); if (!inst || inst.stage >= 4) return;
  var to = fgTo || evoRoutes(inst)[0], pl = evoPlan(inst, to), d = cardDef(inst.cid);
  if (!pl.okStar) return A.toast('需先升到 ' + pl.starNeed + ' 星才能進化');
  if (!pl.okMat || !pl.okEx) return A.toast('素材不足，可到關卡或商店取得');
  if (!pl.okCoin) return A.toast('星光幣不足');
  evoApply(inst, pl); fgTo = null;
  var done = function () { if (!fgAnim) return; fgAnim.t.forEach(clearTimeout); fgAnim = null; render(); A.toast(d.zh + ' 進化為 ' + STAGE_LBL[inst.stage] + '！'); CardVoice.say(d, 'evolve', null, false, tierOf(d, inst.stage)); };
  var stg = $('fgStage');
  fgAnim = { t: [] };
  if (!stg || Sfx.get('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) { Sfx.play('reveal-sr'); return done(); }
  var ov = document.createElement('div'); ov.className = 'fz-anim'; ov.title = '點擊跳過'; ov.onclick = done; stg.appendChild(ov);
  stg.classList.add('anim');
  var T = function (ms, fn) { fgAnim.t.push(setTimeout(fn, ms)); };
  stg.querySelector('.fz-core').classList.add('charge'); Sfx.play('magic-circle');                        // 1. 水晶充能
  T(1000, function () {                                                                                     // 2. 素材飛入水晶
    var core = stg.querySelector('.fz-core'), cr = core.getBoundingClientRect(), k = cr.width / 250;
    stg.querySelectorAll('.fz-mp .fz-eslot:not(.none) img, .fz-mp .fz-eslot .si').forEach(function (ic, i) {
      var r = ic.getBoundingClientRect(), f = ic.cloneNode(true); f.className = 'fz-fly';
      f.style.left = r.left + 'px'; f.style.top = r.top + 'px'; f.style.width = r.width + 'px'; f.style.height = r.height + 'px';
      document.body.appendChild(f); fgAnim.t.push(setTimeout(function () { f.remove(); }, 1300));
      T(i * 150, function () { f.style.transform = 'translate(' + (cr.left + cr.width / 2 - r.left - r.width / 2) + 'px,' + (cr.top + cr.height / 2 - r.top - r.height / 2) + 'px) scale(.2)'; f.style.opacity = '0'; });
      T(i * 150 + 450, function () { Sfx.play('star-appear', 0, 0, i); });
    });
  });
  T(2000, function () { stg.querySelector('.fz-before').classList.add('gold'); stg.querySelector('.fz-after').classList.add('wreath'); Sfx.play('card-rise'); }); // 3. 銀框變金框、花環展開
  T(3000, function () {                                                                                     // 4. 新卡出現、星星點亮
    var a = stg.querySelector('.fz-after'); a.classList.add('born'); Sfx.play(inst.stage >= 3 ? 'reveal-ssr' : 'reveal-sr');
    stg.querySelectorAll('.fz-sp.r .fz-st i').forEach(function (s, i) { T(i * 120, function () { s.classList.add('lit'); }); });
  });
  T(4300, done);
};
CG.fgGuide = function () {
  var inst = findInst(pwUid), d = cardDef(inst.cid), ex = exMat(d);
  var rows = [['0-1', 'N → R'], ['1-2', 'R → SR'], ['2-3', 'SR → SSR'], ['3-4', 'SSR → SSR+'], ['0-2', 'N → SR（跳級）'], ['0-3', 'N → SSR（跳級）']];
  modal('<h3>進化圖鑑・' + esc(d.zh) + '</h3><div class="fz-gd">' +
    '<div class="m"><img src="assets/summon/mats/el-' + d.el + '.png" alt=""><div><b>屬性素材：' + MATS[d.el] + '</b><small>取得方式：抽卡道具池、' + ELEMENTS[d.el].name + '系關卡、素材關卡、碎片商店／碎片合成</small></div></div>' +
    '<div class="m">' + exIcon(d) + '<div><b>專屬素材：' + ex.zh + '</b><small>' + ex.tip + '・取得方式：' + ex.src + '（不能用碎片兌換）</small></div></div>' +
    '<table><tr><th>路線</th><th>星數條件</th><th>' + MATS[d.el] + '</th><th>' + ex.zh + '</th><th>星光幣</th></tr>' + rows.map(function (r) {
      var c = EVO_COST[r[0]], f = +r[0][0], t = +r[0][2], coin = 0; for (var s2 = f; s2 < t; s2++) coin += 500 * (s2 + 1);
      return '<tr class="' + (inst.stage === f ? 'cur' : '') + '"><td>' + r[1] + '</td><td>' + RAR_STAR_MAX[f] + '★</td><td>' + c[0] + '</td><td>' + c[1] + '</td><td>' + fmt(coin) + '</td></tr>';
    }).join('') + '</table><p class="nt">進化後等級、經驗與星數都會保留，星數上限提高。</p></div>' +
    '<div class="cg-acts"><button class="cg-btn alt" onclick="this.closest(\'.cg-modal\').remove()">關閉</button></div>');
};
/* 碎片合成：用星辰碎片補足屬性素材或重複卡（價格與碎片商店相同）；專屬素材只能從關卡取得 */
CG.fgSynth = function () {
  var inst = findInst(pwUid), d = cardDef(inst.cid), ex = exMat(d), cp = SHOP_PRICE[d.rar] || RARITY[d.rar].cost;
  var old = document.querySelector('.cg-modal'); if (old) old.remove();
  modal('<h3>碎片合成</h3><p class="fz-sy-h">持有星辰碎片 <b>' + fmt(S.inv.frag) + '</b></p><div class="fz-sy">' +
    '<div class="it"><img src="assets/summon/mats/el-' + d.el + '.png" alt=""><div><b>' + MATS[d.el] + ' ×2</b><small>持有 ' + (S.inv.mats[d.el] || 0) + '</small></div><button ' + (S.inv.frag >= SHOP_PRICE.mat ? '' : 'disabled ') + 'onclick="CG.fgBuy(\'mat\')">💠 ' + SHOP_PRICE.mat + '</button></div>' +
    '<div class="it"><img class="exf" src="' + avatarOf(d, inst.stage) + '" alt=""><div><b>重複卡：' + esc(d.zh) + ' ×1</b><small>用於升星・持有 ' + ((S.inv.dup || {})[d.id] || 0) + '</small></div><button ' + (S.inv.frag >= cp ? '' : 'disabled ') + 'onclick="CG.fgBuy(\'dup\')">💠 ' + fmt(cp) + '</button></div>' +
    '<div class="it off">' + exIcon(d) + '<div><b>專屬素材：' + ex.zh + '</b><small>只能從關卡取得（' + ex.src + '）</small></div><button disabled>不可合成</button></div>' +
    '</div><div class="cg-acts"><button class="cg-btn alt" onclick="this.closest(\'.cg-modal\').remove()">關閉</button></div>');
};
CG.fgBuy = function (kind) {
  var inst = findInst(pwUid), d = cardDef(inst.cid), price = kind === 'mat' ? SHOP_PRICE.mat : (SHOP_PRICE[d.rar] || RARITY[d.rar].cost);
  if (S.inv.frag < price) return A.toast('星辰碎片不足');
  S.inv.frag -= price;
  if (kind === 'mat') S.inv.mats[d.el] = (S.inv.mats[d.el] || 0) + 2; else { S.inv.dup = S.inv.dup || {}; S.inv.dup[d.id] = (S.inv.dup[d.id] || 0) + 1; }
  save(); Sfx.play('reveal-n'); A.toast('合成成功！'); render(); CG.fgSynth();
};

/* ---------- 昇華（英文挑戰） ---------- */
function pgAscend() {
  return head('卡牌昇華') + '<div class="cg-body"><div class="cg-panel"><p>昇華需完成英文挑戰：I 單字、II 拼字、III 朗讀、IV 文法。</p><div class="cg-grid">' +
    S.cards.map(function (c) {
      var d = cardDef(c.cid);
      return '<button class="cg-card r-' + d.rar + '" onclick="CG.ascQuiz(\'' + c.uid + '\')"><div class="cg-face el-' + d.el + '">' + faceImg(d, null, c.stage) + '</div><div class="nm">' + esc(d.zh) + '</div><div class="info">昇華 ' + 'ⅠⅡⅢⅣ'.slice(0, c.asc) + '（' + c.asc + '/4）</div></button>';
    }).join('') + '</div></div></div>';
}
CG.ascQuiz = function (uid) {
  var c = findInst(uid), d = cardDef(c.cid);
  if (c.asc >= 4) return A.toast('已完成全部昇華');
  var lv = c.asc + 1, ans;
  if (lv === 1 || lv === 2) {
    ans = prompt('昇華 ' + 'ⅠⅡⅢⅣ'[c.asc] + '：請拼出「' + d.zh + '」的專屬英文單字\n提示：' + d.word[0] + '＿'.repeat(d.word.length - 1));
    if (ans === null) return;
    if (ans.trim().toLowerCase() === d.word) ok(); else A.toast('拼字錯誤，正確答案是 ' + d.word);
  } else {
    var pick = prompt('昇華 ' + 'ⅠⅡⅢⅣ'[c.asc] + '：例句「' + d.sentence + '」的意思是？\n1) ' + d.zh + '守護著' + ELEMENTS[d.el].name + '星域\n2) ' + d.zh + '喜歡吃蘋果\n3) ' + d.zh + '在睡覺');
    if (pick === null) return;
    if (pick.trim() === '1') ok(); else A.toast('答錯了，再想想看');
  }
  function ok() { c.asc++; save(); A.toast('昇華成功！全能力 +' + (c.asc * 5) + '%'); render(); }
};

/* ---------- 冒險 ---------- */
var ISLES = [
  ['aries', '牡羊座', '赤焰森林', 'fire'], ['taurus', '金牛座', '翡翠山谷', 'wood'], ['gemini', '雙子座', '雙子書城', 'light'],
  ['cancer', '巨蟹座', '月光海灣', 'water'], ['leo', '獅子座', '太陽王城', 'fire'], ['virgo', '處女座', '星塵花園', 'wood'],
  ['libra', '天秤座', '平衡之都', 'light'], ['scorpio', '天蠍座', '幻影洞穴', 'dark'], ['sagittarius', '射手座', '星際荒原', 'fire'],
  ['capricorn', '摩羯座', '冰晶高塔', 'water'], ['aquarius', '水瓶座', '未來星城', 'light'], ['pisces', '雙魚座', '夢境海域', 'water']];
var MON_EMOJI = { fire: '🐺', water: '🦈', wood: '🐗', light: '👻', dark: '🦇' };
var MON_NAMES = { fire: '焰爪魔狼', water: '怒潮鯊', wood: '荊棘野豬', light: '聖骸靈', dark: '噬影蝠' };
var advIsle = null;
// 主線獨立保存星數，不改動十二星域的既有存檔。
var CHAPTERS = [
  ['星光森林',7,'3～10'], ['冰晶洞窟',6,'3～4'], ['烈焰火山',6,'4'], ['月影幽谷',7,'4～5'],
  ['神聖天空城',8,'5'], ['星辰魔法塔',8,'5～6'], ['遠古龍神殿',10,'6～7'], ['混沌星界',10,'7～10']
];
var SHIELDS = {
  森林守衛:[3,.5], 冰晶巨獸:[4,.5], 烈焰守護者:[5,.25], 暗影魔王:[6,0], 遠古龍神:[7,0], 終極星神:[8,0]
};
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
var RANKS = [
  ['普通',1,1],['強化',1.5,1.3],['精英',2.5,1.8],['小 BOSS',5,2.5],['大 BOSS',10,3.5],['世界 BOSS',20,5]
];
var WAVE_ART = {
  史萊姆:'ic-slime',小蘑菇:'ic-mush',巨型史萊姆:'ic-slime2',毒菇怪:'ic-mush2',森林蜜蜂:'🐝',蘑菇王:'ic-mush',
  水精靈:'ic-elf',水晶蛙:'🐸',魔法水精靈:'ic-elf2',暗影蝙蝠:'🦇',森林狼:'🐺',暗影狼王:'🐺',
  藤蔓怪:'🌿',樹精:'🌳',遠古樹妖:'char-forest-elf',石像怪:'🗿',森林騎士:'ic-knight',遺跡守衛:'ic-knight2',遠古森林巨龍:'boss-star-dragon'
};
function forestWaves(stage) {
  if (stage === FOREST[0]) return [['slime','slime'],['bat','spider','slime'],['bat','spider','guard']];
  var count = stage[4], names = stage[5];
  return Array.from({length:count},function (_,i) {
    if (i === count-1) return [[stage[6], count === 10 ? 4 : 3, stage[8]]];
    if (count === 10 && i === 8) return [['遺跡守衛',3,FOREST[5][8]]];
    var ranks = count === 3 ? [[0,0],[0,1]][i] : [[0,0,0],[0,0,1],[2,2],[2,2,2]][Math.min(3,i)];
    return ranks.map(function (rank,j) {
      return [names[(i+j)%names.length],rank,rank === 2 ? ['狂暴','回血'] : rank ? ['狂暴'] : []];
    });
  });
}
var DROP_ITEMS = ['exp_s','exp_m','exp_l','enh','star_s','material','exclusive','shard','ticket'];
var ENEMY_DROPS = [
  [25,5,0,10,1,2,0,5,0], [45,15,3,30,5,8,1,15,1],
  [100,40,15,60,20,30,10,50,3], [100,80,35,100,50,60,25,100,10]
];
function rollLoot(unit) {
  var loot = BT.loot, rates = ENEMY_DROPS[Math.max(0,unit.rank-1)];
  loot.coins += BT.opt.lv * (unit.rank+1) * 5;
  DROP_ITEMS.forEach(function (key,i) {
    if (Math.random()*100 >= rates[i]) return;
    if (key === 'material') key = 'mat_' + BT.opt.el;
    if (key === 'exclusive') {
      var pool = CARDS.filter(function (d) { return d.el === BT.opt.el; });
      key = 'ex_' + rnd(pool).id;
    }
    loot[key] = (loot[key] || 0) + 1;
  });
}
function grantLoot(rewards) {
  Object.keys(BT.loot).forEach(function (key) {
    var n = BT.loot[key];
    if (key === 'coins') return;
    if (key === 'shard') { S.inv.frag += n; rewards.push('星辰碎片 ×' + n); }
    else if (key.indexOf('ex_') === 0) {
      var id = Number(key.slice(3)), before = exCnt(id);
      exAdd(id,n); rewards.push(exMat(cardDef(id)).zh + ' ×' + (exCnt(id)-before));
    } else rewards.push(giveGift(key,n));
  });
}
var STAR_GIFTS = [[5,'exp_m',3],[10,'enh',5],[15,'ticket',2]];
function giftText(key,n) {
  return (key === 'ticket' ? '星願召喚券' : key === 'wood' ? '木屬性進化素材' : ITEMS[key].zh) + ' ×' + n;
}
function giveGift(key,n) {
  if (key === 'ticket') S.inv.tickets += n;
  else if (key === 'wood') S.inv.mats.wood = (S.inv.mats.wood || 0) + n;
  else n = addItem(key,n).got;
  return giftText(key,n) + (n ? '' : '（已滿）');
}
function forestStars() {
  return (S.prog.forest || []).reduce(function (sum,v) { return sum + v; }, 0);
}
function forestWin(i,res) {
  var scores = S.prog.forest = S.prog.forest || [], before = forestStars();
  if (i && !scores[i]) res.rewards.push((i === FOREST.length - 1 ? '章節首通 ' : '首通 ') + giveGift.apply(null,FOREST[i][3]));
  scores[i] = Math.max(scores[i] || 0,res.stars);
  STAR_GIFTS.forEach(function (g) {
    if (before < g[0] && forestStars() >= g[0]) res.rewards.push(g[0] + '★ ' + giveGift(g[1],g[2]));
  });
}
function pgAdv() {
  var stars = forestStars(), scores = S.prog.forest || [];
  return head('星辰守護戰') + '<div class="cg-body"><section class="story-map">' +
    '<header><div><small>第一章　✦　7 關</small><h2>星光森林</h2></div><strong>★ ' + stars + ' / 21</strong></header>' +
    '<div class="story-gifts">' + STAR_GIFTS.map(function (g) {
      return '<span class="' + (stars >= g[0] ? 'earned' : '') + '">' + g[0] + '★　' + giftText(g[1],g[2]) + (stars >= g[0] ? ' ✓' : '') + '</span>';
    }).join('') + '</div><p>1-1　8 回合內、生命至少 50%、未使用技能，各得 1 星。每星加 100 星光幣。<br>1-2 起　通關、答對 1 題、12 回合內通關或達成 3 Combo，各得 1 星。</p>' +
    FOREST.map(function (stage,i) {
      var locked = i > 0 && !scores[i-1] && !(i===1 && S.prog.mossClear), rank = scores[i] || 0;
      return '<button class="story-stage" ' + (locked ? 'disabled' : 'onclick="CG.forest(' + i + ')"') +
        '><b>1-' + (i+1) + '　' + stage[0] + '</b><span>' + stage[4] + ' 層 · 建議 Lv.' + stage[1] + '～' + stage[2] +
        '</span><span>' + (i ? (rank ? '已領取' : '首通') + '　' + giftText.apply(null,stage[3]) : rank || S.prog.mossClear ? '重玩 200 幣、經驗書（小）' : '首通 500 幣、中經驗書、強化素材 ×2') +
        '</span><strong>' + (locked ? '尚未解鎖' : rank || (!i && S.prog.mossClear) ? '★'.repeat(rank) + '☆'.repeat(3-rank) : '挑戰 ›') + '</strong></button>';
    }).join('') + '<details><summary>後續章節 · 尚未開放</summary>' +
    CHAPTERS.slice(1).map(function (c,i) { return '<p>第 ' + (i+2) + ' 章　' + c[0] + '　' + c[1] + ' 關 · 每關 ' + c[2] + ' 層</p>'; }).join('') +
    '</details><footer><button onclick="CG.go(\'isles\')">十二星域</button><button onclick="CG.go(\'tower\')">試煉塔</button><button onclick="CG.go(\'mats\')">元素試煉</button></footer></section></div>';
}
CG.forest = function (i) {
  if (BT || !FOREST[i] || (i && !(S.prog.forest || [])[i-1] && !(i===1 && S.prog.mossClear))) return;
  var stage = FOREST[i];
  startBattle({name:'1-' + (i+1) + ' ' + stage[0], el:stage[7], lv:stage[1], moss:i===0, waves:forestWaves(stage),
    onWin:function (res) { forestWin(i,res); }});
};
function enemyUnit(spec) {
  var rank = spec[1], hp = Math.round((330 + BT.opt.lv*95)*RANKS[rank][1]);
  return {name:spec[0], rank:rank, skills:spec[2], hp:hp, max:hp, atk:Math.round((28+BT.opt.lv*6)*RANKS[rank][2])};
}
function hasPower(name) { return BT.foe.skills && BT.foe.skills.indexOf(name) >= 0; }
// 1-1 森林入口：各單位獨立倒數，小怪在前，守衛最後受擊。
var MOSS_UNITS = {
  slime:['森林史萊姆','water',1200,180,3,'黏液','ic-slime'],
  spider:['荊棘蜘蛛','wood',1800,260,3,'纏絲','🕷️'],
  bat:['暗影蝙蝠','dark',1500,320,2,'吸血','🦇'],
  guard:['苔石守衛','wood',9000,480,3,'震地','moss-guard.svg']
};
function mossUnit(key) {
  var spec = MOSS_UNITS[key];
  return {key:key,name:spec[0],el:spec[1],hp:spec[2],max:spec[2],atk:spec[3],cd:spec[4],period:spec[4],skill:spec[5],art:spec[6]};
}
function mossWave(index) {
  var units = BT.opt.waves[index].map(mossUnit);
  BT.wave = index;
  BT.foe = {units:units,age:0,boss:index===2,skills:[],web:false,stone:false};
  BT.foe.hpM = units.reduce(function (n,u) { return n+u.max; },0);
  showMoss(); drawBoard();
}
function mossFace(u) {
  if (u.key==='guard') return '<img src="assets/cg/moss-guard.svg" alt="">';
  return u.art.startsWith('ic-') ? '<img src="assets/cg/' + u.art + '.png" alt="">' : '<span class="em">' + u.art + '</span>';
}
function showMoss() {
  var f = BT.foe, stage = $('cgStage'), current = f.units[0], focus = f.boss ? f.units[f.units.length-1] : current;
  f.name = focus.name; f.el = focus.el;
  f.hp = f.units.reduce(function (a,u) { return a+u.hp; },0);
  f.cd = Math.min.apply(null,f.units.map(function (u) { return u.cd; }));
  stage.classList.add('moss-stage');
  stage.classList.toggle('boss-wave',f.boss);
  stage.querySelector('.bs-bossbar span').textContent = '第 ' + (BT.wave+1) + ' 波 / 共 3 波　' + (f.boss ? '苔石守衛' : '森林入口');
  var badge = stage.querySelector('.bs-bossbar .bd');
  if (badge) badge.src = BA_DIR + 'badge-' + focus.el + '.png';
  stage.querySelector('.bs-boss').innerHTML = f.units.map(function (u) {
    var status = u.key === 'guard' ? (f.stone ? '🛡' : f.units.length>1 ? '🔒' : '⚡') : {slime:'💧',spider:'🕸',bat:'🩸'}[u.key];
    return '<div class="wave-unit">' + mossFace(u) + '<b class="moss-cd' + (u.cd===1?' urgent':'') + '">' + status + ' 技' + u.cd + '</b>' +
      '<small><img alt="' + ELEMENTS[u.el].name + '" src="assets/battle/badge-' + u.el + '.png">' + u.name + '</small>' +
      '<div class="moss-hp"><i style="width:' + 100*u.hp/u.max + '%"></i><b>' + fmt(u.hp) + ' / ' + fmt(u.max) + '</b></div></div>';
  }).join('');
  stage.querySelector('.enemy .pt').innerHTML = mossFace(focus);
  stage.querySelector('.enemy .row1 > div:last-child').innerHTML = '<b>' + f.name + '</b><span>' + ELEMENTS[f.el].name + '屬性 · 攻擊 ' + focus.atk + '</span><span>' + (f.boss?'先清小怪 · 火傷 ×1.5':'由左到右攻擊') + '</span>';
  var desc = {slime:'黏液 · 3 顆轉水',spider:'纏絲 · 封木珠 1 回合',bat:'吸血 · 回復 10%'};
  var rows = f.boss ? [['苔石震地 · 576 傷害',focus.cd],['召喚荊棘 · 上限 2 隻',4-f.age%4],['石化護盾 · 土珠破盾',5-f.age%5]] :
    f.units.map(function(u){return [desc[u.key],u.cd];});
  stage.querySelector('.enemy .sk').innerHTML = rows.map(function (r) {
    return '<div class="' + (r[1]===1?'urgent':'') + '">' + r[0] + '<b>' + r[1] + ' 回合</b></div>';
  }).join('');
  stage.querySelector('.wave-shield').textContent = (f.web?'木珠封鎖中　':'') + (f.stone?'減傷 50% · 消 3 土解除':f.boss?'消木珠使守衛回復 450 HP':'');
  stage.querySelector('.cond').innerHTML = '<h4>星級條件</h4>' + ['8 回合內通關','生命至少 50%','不使用角色技能'].map(function (t,i) {
    return '<p><i>' + (mossGoals()[i]?'★':'☆') + '</i>' + t + '</p>';
  }).join('');
}
function mossGoals() { return [BT.turn<=8, BT.hp*2>=BT.hpM, !BT.usedSkill]; }
function mossIntro() {
  var stage = $('cgStage'), alert = document.createElement('div');
  alert.className = 'wave-alert moss-alert';
  alert.innerHTML = '<b>第 ' + (BT.wave+1) + ' 波來襲！</b>' + (BT.foe.boss ? '<strong>苔石守衛 · 木屬性</strong><small>先清小怪，再擊破守衛。消除木珠會讓守衛回血。</small>' : '');
  Sfx.play(BT.foe.boss?'magic-circle':'card-rise');
  stage.appendChild(alert); stage.classList.add('moss-flash');
  var ms = Sfx.get('calm') ? 350 : BT.foe.boss ? 1700 : 950;
  alert.style.animationDuration = ms + 'ms';
  setTimeout(function(){ alert.remove(); stage.classList.remove('moss-flash'); },ms);
  return ms;
}
function mossAttack(power, matches, direct) {
  var f = BT.foe, targets = document.querySelectorAll('.wave-unit'), left = 1, total = 0;
  if (matches.earth >= 3) f.stone = false;
  f.units.forEach(function(u,i) {
    if (!left) return;
    var potential = Object.keys(power).reduce(function(n,el) { return n + power[el]*elMult(el,u.el); },0);
    if (u.key === 'guard' && f.stone) potential *= .5;
    var dealt = direct || Math.min(u.hp,Math.round(potential*left));
    total += dealt; u.hp -= dealt;
    if (u.hp) { left = 0; return; }
    left = direct ? 0 : Math.max(0,left-dealt/potential);
    targets[i].classList.add('vanish');
    if (u.key !== 'guard' && BT.books<3) { BT.books++; targets[i].classList.add('book-drop'); }
  });
  f.units = f.units.filter(function(u){return u.hp>0;});
  var guard = f.units.find(function(u){return u.key==='guard';});
  if (guard && matches.wood) guard.hp = Math.min(guard.max,guard.hp+450);
  f.hp = f.units.reduce(function(n,u){return n+u.hp;},0);
  return total;
}
function mossTurn() {
  var f = BT.foe, damage = 0, events = [];
  f.age++; f.web = false; f.stone = false;
  BT.board = BT.board.map(function(o){return o==='earth'?ORBS[weightedIndex(DROP_BASE)]:o;});
  f.units.forEach(function(u) {
    if (--u.cd) return;
    u.cd = u.period; if (u.key==='guard') damage += Math.round(u.atk*1.2);
    events.push(u.skill);
    if (u.key==='slime') {
      var pool = BT.board.map(function(o,i){return o==='water'?-1:i;}).filter(function(i){return i>=0;});
      for (var k=0;k<3 && pool.length;k++) BT.board[pool.splice(Math.floor(Math.random()*pool.length),1)[0]]='water';
    }
    if (u.key==='spider') f.web = true;
    if (u.key==='bat') u.hp = Math.min(u.max,u.hp+150);
  });
  if (f.boss && f.age%4===0 && f.units.filter(function(u){return u.key==='spider';}).length<2) {
    f.units.unshift(mossUnit('spider')); f.hpM += 1800; events.push('召喚蜘蛛');
  }
  // 第 5、10… 個玩家回合開始時亮盾，土珠只留這一回合。
  if (f.boss && f.age%5===4) {
    f.stone = true; events.push('石化護盾');
    [13,15,16].forEach(function(i){BT.board[i]='earth';});
  }
  if (damage) { hitParty(damage); Sfx.play('hurt'); }
  showMoss(); drawBoard();
  $('cgMsg').textContent = events.length ? events.join('、') + (damage?' · −'+damage+' HP':'') : '拖曳魔法珠 · ' + moveSeconds() + ' 秒';
}
function mossReward(stars) {
  var first = !S.prog.mossClear && !(S.prog.forest||[])[0], coins = (first?500:200)+stars*100;
  var rewards = ['🪙+'+coins+'（含星級 +'+stars*100+'）'];
  A.coin.add(coins);
  if (first) rewards.push('首通 '+giveGift('exp_m',1),giveGift('enh',2));
  else rewards.push('重玩 '+giveGift('exp_s',1));
  if (BT.books) rewards.push('小怪 '+giveGift('exp_s',BT.books));
  S.prog.mossClear = true;
  forestWin(0,{stars:stars,rewards:rewards});
  save(); endBattle({stars:stars,rewards:rewards});
}
function enterWave(index) {
  if (BT.opt.moss) return mossWave(index);
  var units = BT.opt.waves[index].map(enemyUnit), first = units[0], cd = first.rank === 2 ? 2 : 3;
  BT.wave = index;
  BT.foe = { name:first.name, el:BT.opt.el, cd:cd, cd0:cd, age:0, units:units,
    boss:first.rank >= 3, skills:first.skills, shield:first.skills.includes('連擊盾') ? SHIELDS.森林守衛 : null };
  BT.foe.english = hasPower('英文封印');
  BT.foe.seal = hasPower('魔法封印') ? 1 : 0;
  BT.hazards = {};
  if (hasPower('冰凍')) BT.hazards = {8:'ice',21:'ice'};
  if (hasPower('燃燒')) BT.hazards = {7:'burn',22:'burn'};
  if (hasPower('鎖定')) BT.hazards = {9:'lock',19:'lock'};
  showWave(); drawBoard();
}
function unitFace(u) {
  var src = WAVE_ART[u.name];
  return /^[a-z]/.test(src) ? '<img src="assets/cg/' + src + '.png" alt="">' : '<span class="em">' + src + '</span>';
}
function unitAttack(u) {
  return Math.round(u.atk * (u.skills.includes('狂暴') && u.hp < u.max*.3 ? 1.5 : 1));
}
function wavePowers() {
  var f = BT.foe, labels = {連擊盾:'未滿 3 Combo 減傷 50%',火盾:'火傷減半',冰凍:'冰凍 1 回合',燃燒:'碰火扣 3% HP',鎖定:'答對解鎖',回血:'每 3 回合回血 5%',狂暴:'低於 30% 攻擊 ×1.5',召喚:'半血召喚',英文封印:f.english?'答對破盾':'已破盾',魔法封印:f.seal?'封技 1 回合':'已解封',第二形態:f.phase?'第二形態':'二階段'};
  return Array.from(new Set(f.units.flatMap(function(u){return u.skills;}))).map(function (k) { return labels[k]; }).join(' · ');
}
function showWave() {
  if (BT.opt.moss) return showMoss();
  var f = BT.foe, wave = 'Wave ' + (BT.wave+1) + '/' + BT.opt.waves.length;
  var first = f.units[0], name = f.boss ? RANKS[first.rank][0] + ' ' + first.name : '森林小隊 ×' + f.units.length;
  f.hp = 0; f.hpM = 0; f.damage = 0;
  f.units.forEach(function (u) { f.hp += u.hp; f.hpM += u.max; f.damage += unitAttack(u); });
  var stage = $('cgStage');
  stage.classList.toggle('boss-wave',f.boss);
  stage.querySelector('.bs-bossbar span').textContent = wave + '　' + name;
  stage.querySelector('.bs-boss').innerHTML = f.units.map(function (u) {
    return '<div class="wave-unit">' + unitFace(u) + '<small>' + (u.rank < 3 ? RANKS[u.rank][0] : '') + u.name + ' ' + fmt(u.hp) + '</small></div>';
  }).join('');
  stage.querySelector('.enemy .pt').innerHTML = unitFace(first);
  stage.querySelector('.enemy .row1 b').textContent = name;
  stage.querySelector('.enemy .row1 > div:last-child > span:last-child').textContent = '類型：' + RANKS[first.rank][0];
  stage.querySelector('.enemy .sk div').innerHTML = '<b>獨立普攻</b><small>攻擊力 ' + f.units.map(unitAttack).join(' / ') + '</small>';
  stage.querySelector('.wave-shield').textContent = wavePowers();
  stage.querySelector('.cond').innerHTML = '<h4>關卡條件</h4><p><i>★</i>擊敗最終頭目</p><p><i>★</i>答對 1 題英文' + (BT.answers ? ' ✓' : '') + '</p><p><i>★</i>12 回合內或 3 Combo</p>';
}
function damageWave(amount) {
  var f = BT.foe, targets = document.querySelectorAll('.wave-unit'), killed = false;
  f.units.forEach(function (u,i) {
    if (!amount) return;
    var dealt = Math.min(u.hp,amount); amount -= dealt; u.hp -= dealt;
    if (u.hp) return;
    if (u.skills.includes('第二形態') && !f.phase) {
      f.phase = true; u.hp = u.max; u.atk = Math.round(u.atk*1.25);
      u.name = '遠古森林巨龍'; $('cgMsg').textContent = '巨龍覺醒 · 第二形態';
      Sfx.play('magic-circle'); amount = 0; return;
    }
    rollLoot(u); killed = true;
    targets[i].classList.add('vanish');
  });
  f.units = f.units.filter(function (u) { return u.hp > 0; });
  f.hp = f.units.reduce(function (n,u) { return n+u.hp; },0);
  return killed;
}
function enemyEffects() {
  var f = BT.foe; f.age++; f.seal = Math.max(0,f.seal-1);
  if (hasPower('冰凍')) BT.hazards = {};
  f.units.forEach(function (u) {
    if (u.skills.includes('回血') && f.age%3 === 0) u.hp = Math.min(u.max,u.hp + Math.ceil(u.max*.05));
  });
  if (hasPower('召喚') && !f.summoned && f.units[0].hp <= f.units[0].max/2) {
    f.summoned = true;
    f.units.push(enemyUnit(['樹精',1,['狂暴']]));
  }
  showWave(); drawBoard();
}
function bossIntro() {
  var f = BT.foe, stage = $('cgStage');
  Sfx.play('magic-circle');
  if (Sfx.get('calm') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  var intro = document.createElement('div');
  intro.className = 'wave-alert';
  intro.innerHTML = '<b>BOSS 即將登場</b><strong>' + f.name + ' · ' + ELEMENTS[f.el].name + '屬性</strong><small>' + wavePowers() + '</small>';
  stage.classList.add('entering-boss');
  stage.appendChild(intro);
  setTimeout(function () { intro.remove(); stage.classList.remove('entering-boss'); },2000);
  return 2000;
}
function canMoveOrb(i) { return !BT.hazards || !['ice','lock'].includes(BT.hazards[i]); }
function touchOrb(i) {
  if (!BT.hazards || BT.hazards[i] !== 'burn') return;
  delete BT.hazards[i]; hitParty(Math.ceil(BT.hpM*.03));
  Sfx.play('hurt'); updBars();
}
function pgIsles() {
  if (advIsle) return pgStageList();
  return head('星辰冒險・十二星域') + '<div class="cg-body"><div class="cg-panel"><div class="cg-maps">' +
    ISLES.map(function (m) {
      var stars = (S.prog.adv[m[0]] || []).reduce(function (a, b) { return a + b; }, 0);
      return '<button class="cg-mapcard el-' + m[3] + '" onclick="CG.isle(\'' + m[0] + '\')"><h4>' + m[1] + '・' + m[2] + '</h4><p>主要屬性：' + ELEMENTS[m[3]].name + '　⭐' + stars + ' / 30</p></button>';
    }).join('') + '</div></div></div>';
}
function pgStageList() {
  var m = ISLES.find(function (x) { return x[0] === advIsle; });
  var got = S.prog.adv[advIsle] || [];
  return head(m[1] + '・' + m[2]) + '<div class="cg-body"><div class="cg-panel"><div class="cg-stage-list">' +
    Array.from({ length: 10 }, function (_, i) {
      var kind = i < 6 ? '普通' : i < 9 ? '菁英' : '星座守護者 BOSS';
      return '<button class="cg-stage" onclick="CG.battle(\'' + advIsle + '\',' + i + ')"><b>' + (i + 1) + '.</b> ' + m[2] + '・' + kind + '<span class="st">' + '⭐'.repeat(got[i] || 0) + '</span></button>';
    }).join('') + '</div><div class="cg-acts"><button class="cg-btn alt" onclick="CG.isle(null)">返回星域</button></div></div></div>';
}
CG.isle = function (i) { advIsle = i; render(); };

/* ---------- 試煉塔 / 素材關 ---------- */
function pgTower() {
  var fl = S.prog.tower;
  return head('星座試煉塔（已達 ' + fl + ' 層）') + '<div class="cg-body"><div class="cg-panel"><div class="cg-stage-list" style="max-height:70vh;overflow:auto">' +
    Array.from({ length: 100 }, function (_, i) {
      var n = i + 1, locked = n > fl + 1;
      return '<button class="cg-stage" ' + (locked ? 'disabled style="opacity:.4"' : 'onclick="CG.tower(' + n + ')"') + '><b>' + n + 'F</b> ' + (n % 10 === 0 ? '⚠ BOSS 層' : '試煉層') + '<span class="st">' + (n <= fl ? '✓' : '') + '</span></button>';
    }).join('') + '</div></div></div>';
}
CG.tower = function (n) { startBattle({ name: '試煉塔 ' + n + 'F', el: rnd(EKEYS), lv: n * 2, boss: n % 10 === 0, onWin: function (res) { if (n === S.prog.tower + 1) { S.prog.tower = n; } var r = n % 10 === 0 && exDrop(null, true); if (r) res.rewards.push(r); } }); };
function pgMats() {
  return head('星辰素材關卡') + '<div class="cg-body"><div class="cg-panel"><div class="cg-stage-list">' +
    EKEYS.map(function (e) {
      var n = S.prog.matStages[e] || 0;
      return '<button class="cg-stage" onclick="CG.matStage(\'' + e + '\')"><b>' + ELEMENTS[e].name + '</b> ' + MATS[e] + '採集場（通關 ' + n + ' 次）<span class="st">掉落：' + MATS[e] + '</span></button>';
    }).join('') + '</div><h3 style="margin-top:12px">持有素材</h3><div class="cg-stats">' +
    Object.keys(MATS).map(function (k) { return '<span>' + MATS[k] + ' <b>' + (S.inv.mats[k] || 0) + '</b></span>'; }).join('') + '</div></div></div>';
}
CG.matStage = function (e) {
  startBattle({ name: ELEMENTS[e].name + '屬性素材場', el: e, lv: 10 + (S.prog.matStages[e] || 0) * 5, mat: e, onWin: function (res) { S.prog.matStages[e] = (S.prog.matStages[e] || 0) + 1; S.inv.mats[e] = (S.inv.mats[e] || 0) + 1; var r = Math.random() < .5 && exDrop(e, false); if (r) res.rewards.push(r); } });
};

/* ---------- 收藏 ---------- */
function pgCol() {
  var owned = {}; S.cards.forEach(function (c) { owned[c.cid] = true; });
  var sup = S.support.map(function (u) { var c = findInst(u); return c ? cardDef(c.cid).zh : ''; }).filter(Boolean);
  return head('我的收藏') + '<div class="cg-body"><div class="cg-panel">' +
    '<div class="cg-stats"><span>收藏率 <b>' + Object.keys(owned).length + ' / ' + CARDS.length + '</b></span><span>試煉塔 <b>' + S.prog.tower + 'F</b></span>' +
    '<span>召喚次數 <b>' + S.inv.hist.length + '</b></span></div>' +
    '<h3>英文學習支援隊（最多 3 張，僅用於練習及遊戲模式）</h3>' +
    (sup.length ? '<p>' + sup.join('、') + '</p>' : '<p>尚未設定。到我的卡牌點選卡片加入。</p>') +
    '<p class="info">支援效果：智慧之書（額外提示）、時間魔法（增加答題時間）、星光護盾（保護連勝）、月光祝福（學習經驗加成）。正式檢測與認證不適用。</p></div></div>';
}

/* ---------- 轉珠戰鬥 ---------- */
CG.battle = function (isle, idx) {
  var m = ISLES.find(function (x) { return x[0] === isle; });
  var boss = idx === 9, lv = 5 + idx * 4;
  startBattle({ name: m[2] + ' ' + (idx + 1), el: m[3], lv: lv, boss: boss, onWin: function (res) {
    var arr = S.prog.adv[isle] = S.prog.adv[isle] || [];
    arr[idx] = Math.max(arr[idx] || 0, res.stars);
    // 專屬素材：一般關 40%、菁英關 60%；BOSS 關必掉 BOSS 專屬素材＋一個關卡專屬素材
    var r1 = (boss || Math.random() < (idx >= 6 ? .6 : .4)) && exDrop(m[3], false); if (r1) res.rewards.push(r1);
    var r2 = boss && exDrop(m[3], true); if (r2) res.rewards.push(r2);
  } });
};
var BT = null;
// 戰鬥初始設定，掉落與額外連擊分開抽取。
var DROP_BASE = [17,17,17,17,17,15]; // ORBS 順序
var DROP_SKILL = { N:1, R:3, SR:5, SSR:8 };
var EXTRA_SKY = [55,25,12,5,2,1];
var GRADES = ['', '普通', 'Good', 'Nice', 'Great', 'Excellent', 'Amazing', 'Fantastic', 'Perfect', 'Legendary', '超級連擊'];
function weightedIndex(weights) {
  var roll = Math.random() * 100;
  for (var i = 0; i < weights.length - 1; i++) {
    roll -= weights[i]; if (roll < 0) return i;
  }
  return weights.length - 1;
}
// 同屬性取最高值，其他未加成符石按原權重分攤。
function dropRates(boost) {
  var free = 0, added = 0;
  ORBS.forEach(function (o,i) { if (boost[o]) added += boost[o]; else free += DROP_BASE[i]; });
  if (!added) return DROP_BASE;
  var used = Math.min(free, added);
  return ORBS.map(function (o,i) {
    return boost[o] ? DROP_BASE[i] + boost[o] * used / added : DROP_BASE[i] * (1 - used / free);
  });
}
function countGroups(hit) {
  var remaining = new Set(Object.keys(hit).map(Number)), groups = 0;
  remaining.forEach(function (start) {
    groups++;
    var stack = [start]; remaining.delete(start);
    while (stack.length) {
      var i = stack.pop(), near = [i - 6, i + 6];
      if (i % 6) near.push(i - 1);
      if (i % 6 < 5) near.push(i + 1);
      near.forEach(function (j) {
        if (hit[j] === hit[i] && remaining.delete(j)) stack.push(j);
      });
    }
  });
  return groups;
}
function moveSeconds() {
  return 8 + (live(0) && curRar(BT.members[0]) === 'SSR' ? 1 : 0) + BT.timeBonus;
}
function showCombo(n, extra, study) {
  var label = n ? n + ' Combo · ×' + COMBO_MULT(n).toFixed(2) + '<small>' + GRADES[Math.min(n,10)] + '</small>' : '';
  if (extra || study) label += '<small>' + (extra ? '天降 +' + extra : '') + (study ? ' 答題 +' + study : '') + '</small>';
  $('cgCombo').innerHTML = label;
}
var QUIZ = [['adventure', '冒險'], ['diary', '日記'], ['math', '數學'], ['forest', '森林'], ['crystal', '水晶'], ['dragon', '龍'], ['star', '星星'], ['castle', '城堡'], ['magic', '魔法'], ['library', '圖書館'], ['friend', '朋友'], ['moon', '月亮'], ['ocean', '海洋'], ['flower', '花朵'], ['teacher', '老師'], ['music', '音樂'], ['rainbow', '彩虹'], ['treasure', '寶藏'], ['journey', '旅程'], ['courage', '勇氣']];
var TIPS = ['消除 3 顆以上相同顏色的魔法珠，來發動隊伍的攻擊吧！', '連續消除可以累積 Combo，傷害會越來越高！', '屬性相剋：火剋木、木剋水、水剋火，光暗互剋。', '答對英文挑戰可以回復生命並縮短技能冷卻！'];
var SK_ICON = { fire: 'skill-fire.png', wood: 'skill-leaf.png', dark: 'skill-moon.png', water: 'badge-water.png', light: 'badge-light.png' };
function fitStage() {
  var st = $('cgStage'); if (!st) return;
  var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  st.style.transform = 'scale(' + s + ')';
  st.style.left = (window.innerWidth - 1920 * s) / 2 + 'px'; st.style.top = (window.innerHeight - 1080 * s) / 2 + 'px';
}
window.addEventListener('resize', fitStage);
function battleVolume(key, label) {
  var value = Math.round(Sfx.get(key) * 100);
  return '<label>' + label + '<input type="range" min="0" max="100" data-volume="' + key + '" value="' + value + '"><output>' + value + '%</output></label>';
}
document.addEventListener('visibilitychange', function () {
  if (BT) { BT.last=performance.now(); Sfx.battle(!BT.paused); }
});
// 普攻使用遊戲時間（毫秒）。冷卻到期依時間、陣營、欄位排序。
var ATTACK_MS = { fire:4000, water:5000, wood:6000, light:4500, dark:5500, pet:3500 };
var MOB_MS = { slime:6000, spider:4000, bat:3000, guard:8000, '暗影蝙蝠':3000 };
function enemies() { return BT.foe.units || [BT.foe]; }
function prepareEnemies() {
  enemies().forEach(function(u) {
    if (u.due != null) return;
    u.interval = MOB_MS[u.key || u.name] || (u.rank >= 3 || BT.opt.boss ? 8000 : u.rank === 2 ? 4000 : 6000);
    u.due = BT.clock + u.interval;
  });
}
function initAttackClock() {
  BT.clock = 0; BT.log = []; BT.barrier = 0; BT.target = 0;
  BT.speed = Number(Sfx.get('battleSpeed')) || 1;
  BT.party = BT.members.map(function(c,i) {
    if (!c) return null;
    var d = cardDef(c.cid), stats = instStats(c), interval = ATTACK_MS[c.cid==='pet'?'pet':d.el];
    return {slot:i, name:d.zh, el:d.el, hp:stats.hp, max:stats.hp, atk:stats.atk, rec:stats.rec, interval:interval, due:interval};
  });
}
function live(i) { return BT.party[i] && BT.party[i].hp>0; }
function healParty(n) {
  BT.party.filter(function(p){return p && p.hp>0;}).sort(function(a,b){return a.hp/a.max-b.hp/b.max;}).forEach(function(p){
    var add = Math.min(n,p.max-p.hp); p.hp+=add; BT.hp+=add; n-=add;
  });
}
function hitParty(amount) {
  var shield = Math.min(BT.barrier,amount);
  BT.barrier-=shield; amount-=shield;
  var dealt = 0;
  for (var k=0;k<BT.party.length && amount>0;k++) {
    var p = BT.party[(BT.target+k)%BT.party.length];
    if (!p || !p.hp) continue;
    var n = Math.min(amount,p.hp);
    p.hp-=n; BT.hp-=n; amount-=n; dealt+=n;
    if (!p.hp) { drawTeam(); drawSkills(); }
  }
  return dealt;
}
function enemyNode(i) {
  return BT.foe.units ? document.querySelectorAll('#cgStage .wave-unit:not(.vanish)')[i] : document.querySelector('#cgStage .bs-boss');
}
function attackFX(from,to,damage) {
  if (!from || !to) return;
  if (!Sfx.get('calm') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    from.animate([{filter:'brightness(2.8) drop-shadow(0 0 14px gold)'},{filter:'brightness(1)'}],380);
    to.animate([{translate:'-6px'},{translate:'6px'},{translate:'-4px'},{translate:'0px'}],260);
  }
  var rect=to.getBoundingClientRect(), pop=document.createElement('div');
  pop.className='cg-float rt-number'; pop.textContent=damage ? '−'+fmt(damage) : '抵擋';
  pop.style.left=(rect.left+rect.width*.36)+'px'; pop.style.top=(rect.top+rect.height*.25)+'px';
  document.body.appendChild(pop); setTimeout(function(){pop.remove();},900);
}
function logStrike(who,enemy,target,n) {
  BT.log.unshift({time:(BT.clock/1000).toFixed(1),who:who,enemy:enemy,target:target,n:n});
  BT.log.length=Math.min(5,BT.log.length);
  $('attackLog').innerHTML=BT.log.map(function(e){
    return '<li class="'+(e.enemy?'hostile':'')+'"><time>'+e.time+'s</time><span>'+esc(e.who)+' → '+esc(e.target)+'</span><b>'+fmt(e.n)+'</b></li>';
  }).join('');
}
function basicHero(p) {
  var victim=enemyNode(0), f=BT.foe,u=enemies()[0], pet=BT.members[p.slot].cid==='pet';
  var amount=p.atk*(pet ? .42:p.el==='water' ? .9:.7);
  if (f.english) amount=0;
  if (f.shield) amount*=f.shield[1];
  if (hasPower('火盾') && p.el==='fire') amount*=.5;
  var damage=Math.round(amount*elMult(p.el,u.el || f.el));
  if (BT.opt.moss && u.key==='guard' && f.stone) damage=Math.round(damage*.5);
  damage=Math.min(u.hp,damage);
  if (damage) {
    if (BT.opt.moss) mossAttack({}, {}, damage);
    else if (f.units) damageWave(damage);
    else f.hp-=damage;
  }
  if (p.el==='wood') healParty(Math.ceil(p.rec*.4));
  if (p.el==='light' && !pet) BT.barrier=Math.min(Math.ceil(BT.hpM*.12),BT.barrier+Math.ceil(p.max*.06));
  if (p.el==='dark') f.weakUntil=BT.clock+4000;
  if (f.units && f.units.length) {
    // 保留原目標的受擊及掉落動畫，避免數字跑到下一隻敵人上。
    if (victim && !u.hp) {
      var ghost=victim.cloneNode(true), stage=$('cgStage'), host=victim.parentNode;
      ghost.classList.add('rt-ghost');
      ghost.style.left=(host.offsetLeft+victim.offsetLeft)+'px';
      ghost.style.top=(host.offsetTop+victim.offsetTop)+'px';
      stage.appendChild(ghost); victim=ghost;
      setTimeout(function(){ghost.remove();},550);
    }
    showWave();
  }
  logStrike(p.name,false,u.name,damage);
  attackFX($('cgTeam').children[p.slot],u.hp ? enemyNode(0) : victim,damage);
}
function basicEnemy(u,i) {
  while (!live(BT.target)) BT.target=(BT.target+1)%BT.party.length;
  var p=BT.party[BT.target], base=u.skills ? unitAttack(u) : u.atk;
  var n=hitParty(Math.round(base*(BT.foe.weakUntil>BT.clock ? .8:1)));
  BT.target=(BT.target+1)%BT.party.length;
  if (BT.opt.moss) { var mark=document.querySelector('#cgStage .cond p:nth-of-type(2) i'); if(mark) mark.textContent=mossGoals()[1]?'★':'☆'; }
  logStrike(u.name,true,p.name,n);
  attackFX(enemyNode(i),$('cgTeam').children[p.slot],n);
}
function paintClocks() {
  var nearest=Infinity;
  BT.party.forEach(function(p,i){
    if (!p) return;
    var node=$('cgTeam').children[i];
    node.style.setProperty('--charge',p.hp ? Math.max(0,1-(p.due-BT.clock)/p.interval)*360+'deg':'0deg');
    node.style.setProperty('--health',100*p.hp/p.max+'%');
    node.querySelector('.rt-hp').textContent=p.hp ? fmt(p.hp) : '倒下';
  });
  enemies().forEach(function(u,i){
    var node=enemyNode(i); if (!node || !u.hp) return;
    var meter=node.querySelector('.rt-meter');
    if (!meter) {meter=document.createElement('div');meter.className='rt-meter'; node.appendChild(meter);}
    var left=Math.max(0,u.due-BT.clock);
    nearest=Math.min(left,nearest);
    meter.style.setProperty('--fill',100*(1-left/u.interval)+'%');
    meter.classList.toggle('soon',left<=1000);
    meter.textContent=(left/1000).toFixed(1)+'s';
  });
  $('cgFoeCd').textContent=isFinite(nearest)?(nearest/1000).toFixed(1)+'s':'—';
  $('rtStatus').textContent=[BT.speed+'×',BT.barrier?'護盾 '+BT.barrier:'',BT.foe.weakUntil>BT.clock?'敵攻 −20%':''].filter(Boolean).join(' · ');
}
function advanceClock(delta) {
  if (!BT || BT.paused || BT.transition || BT.foe.hp<=0 || document.hidden) return;
  prepareEnemies();
  var end=BT.clock+delta*BT.speed, changed=false;
  while (true) {
    var due=Math.min.apply(null,BT.party.concat(enemies()).filter(function(u){return u && u.hp>0;}).map(function(u){return u.due;}));
    if (due>end) break;
    BT.clock=due; changed=true;
    for (var p of BT.party) {
      if (!p || !p.hp || p.due!==due) continue;
      p.due+=p.interval; basicHero(p);
      if (BT.foe.hp<=0) {
        updBars();
        if (!BT.moving) finishTimedWave();
        return;
      }
    }
    var mobs=enemies();
    for (var i=0;i<mobs.length;i++) {
      var u=mobs[i];
      if (u.due!==due || !u.hp) continue;
      u.due+=u.interval; basicEnemy(u,i);
      if (BT.hp<=0) return lose();
    }
  }
  BT.clock=end;
  if (changed) updBars(); else paintClocks();
}
function startClock() {
  var battle=BT;
  $('rtSpeed').value=String(BT.speed);
  $('rtSpeed').onchange=function() { BT.speed=Number(this.value); Sfx.set('battleSpeed',BT.speed); };
  prepareEnemies(); paintClocks();
  battle.last=performance.now();
  battle.timer=setInterval(function(){
    if (BT!==battle) {clearInterval(battle.timer);return;}
    var now=performance.now(), elapsed=now-battle.last;
    battle.last=now;
    advanceClock(elapsed);
  },40);
}
function cancelDrag() {
  if (drag) { drag.moved=false; endDrag(); }
}
function stopClock() {
  if (!BT) return;
  clearInterval(BT.timer); clearTimeout(BT.autoTimer); cancelDrag();
}
async function nextWave(battle) {
  battle.transition=true;
  if (!battle.opt.waves || battle.wave+1===battle.opt.waves.length) { win(); return false; }
  enterWave(battle.wave+1); prepareEnemies(); updBars(); paintClocks();
  if (battle.foe.boss) {Sfx.battle(false); Sfx.battle(!battle.paused);}
  var delay=battle.opt.moss ? mossIntro() : battle.foe.boss ? bossIntro() : 0;
  if (delay) await sleep(delay); else Sfx.play('card-rise');
  if (BT!==battle) return false;
  battle.transition=false; battle.last=performance.now(); return true;
}
async function finishTimedWave() {
  var battle=BT;
  cancelDrag(); battle.moving=true; battle.transition=true;
  await sleep(500);
  while (BT===battle && battle.paused) await sleep(80);
  if (BT!==battle || !await nextWave(battle)) return;
  battle.moving=false; $('cgMsg').textContent='進入第 '+(battle.wave+1)+' 波'; autoStep();
}
function startBattle(opt) {
  function hasMember(x) { return x && x.slots.some(function (uid) { return uid && findInst(uid); }); }
  var t = hasMember(S.teams[S.teamIdx]) ? S.teams[S.teamIdx] : S.teams.find(hasMember);
  if (!t) { A.toast('請先到「隊伍編成」安排隊伍'); return go('team'); }
  var members = t.slots.map(function (u) { return u ? findInst(u) : null; });
  var st = teamStats(t);
  var foe = { name: opt.boss ? '星座守護者・' + MON_NAMES[opt.el] : MON_NAMES[opt.el], en: 'Lv.' + opt.lv, el: opt.el,
    hp: opt.lv * 900 + (opt.boss ? 8000 : 0), hpM: opt.lv * 900 + (opt.boss ? 8000 : 0), atk: opt.lv * 120 + 200, cd0: 3, cd: 3, emoji: MON_EMOJI[opt.el] };
  BT = { opt: opt, members: members, foe: foe, hp: st.hp, hpM: st.hp, rec: st.rec, turn: 0, cds: members.map(function (c) { return c ? cardDef(c.cid).cd : 0; }),
    leadMult: members[0] ? cardDef(members[0].cid).lead.mult : 1, leadEl: members[0] ? cardDef(members[0].cid).el : null, maxCombo: 0, auto: false, paused: false, quizDone: false };
  Object.assign(BT, {boost:{}, mode:'word', lessons:{word:[],grammar:[],read:[]},
    books:0, usedSkill:false, loot:{coins:0}, hazards:{}, answers:0, streak:0, timeBonus:0, studyCombo:0, grammar:false});
  initAttackClock();
  BT.board = [];
  for (var i = 0; i < 30; i++) BT.board.push(ORBS[weightedIndex(DROP_BASE)]);
  var lead = members[0] ? cardDef(members[0].cid).lead : { name: '—', desc: '' };
  var oldB = $('cgBattle'); if (oldB) oldB.remove();
  var b = document.createElement('div'); b.id = 'cgBattle';
  var MON_IMG = { fire: 'ic-fire2.png', water: 'ic-slime.png', wood: 'ic-mush.png', light: 'ic-star.png', dark: 'ic-dragon.png' };
  var face = opt.boss
    ? '<img class="hue-' + foe.el + '" src="' + ba('boss-dragon-abyss.png', 'assets/cg/boss-dragon.png') + '" alt="">'
    : '<img class="mon" src="assets/cg/' + MON_IMG[foe.el] + '" alt="">';
  var bgBadge = BA.ok['badge-' + foe.el + '.png'] ? '<img class="bd" src="' + BA_DIR + 'badge-' + foe.el + '.png" alt="">' : '';
  b.innerHTML = '<div id="cgStage">' +
    '<div class="bs-title"><b>星辰守護戰</b><small>' + esc(opt.name) + '</small></div>' +
    '<div class="bs-panel cond cream"><h4>關卡條件</h4><p><i>★</i>通關關卡</p><p><i>★</i>12 回合內通關</p><p><i>★</i>6 回合內通關</p></div>' +
    '<div class="bs-tutor"><img src="assets/battle/tutor-witch.png" alt=""><div class="tt" id="cgTip">' + TIPS[0] + '</div></div>' +
    '<div class="bs-panel skills"><h4>主動技能</h4><div id="cgSkills"></div><div class="bs-lead"><img src="assets/battle/badge-leader.png" alt=""><b>隊長技能</b><small>' + esc(lead.name) + '</small></div></div>' +
    '<div class="bs-bossbar">' + bgBadge + '<span>' + (opt.boss ? 'BOSS ' : '') + esc(MON_NAMES[foe.el]) + ' Lv.' + opt.lv + '</span></div>' +
    '<div class="bs-hpbar foe"><div class="trk"><i id="cgFoeHp" style="width:100%"></i></div><span id="cgFoeHpT"></span></div>' +
    '<div class="bs-cd"><small>敵方普攻</small><b id="cgFoeCd">3</b></div>' +
    '<div class="bs-boss' + (opt.boss ? '' : ' mini') + '">' + face + '</div>' +
    '<div class="bs-team" id="cgTeam"></div>' +
    '<div class="bs-hpbar team"><img class="hrt" src="assets/cg/heart-wing.png" alt=""><div class="trk"><i id="cgMyHp" style="width:100%"></i></div><span id="cgMyHpT"></span></div>' +
    '<div class="bs-timer"><i id="cgTimer" style="width:0%"></i></div>' +
    '<div class="bs-boardwrap"><div class="cg-board" id="cgBoard"></div></div>' +
    '<div id="cgCombo" class="bs-combo"></div><div id="cgMsg" class="bs-msg">拖曳魔法珠開始（限時 ' + moveSeconds() + ' 秒）</div>' +
    '<aside class="rt-log"><header>攻擊紀錄<small id="rtStatus"></small></header><ol id="attackLog"></ol></aside>' +
    '<div class="bs-round">回合 <b id="cgTurn">0</b></div>' +
    '<button class="bs-ib auto" id="cgAuto" onclick="CG.battleAuto()"><img src="assets/battle/btn-auto.png" alt="AUTO"></button>' +
    '<button class="bs-ib pause" onclick="CG.pause(true)"><img src="assets/battle/btn-pause.png" alt="暫停"></button>' +
    '<button class="bs-ib gear" onclick="CG.pause(true)"><img src="assets/battle/btn-gear.png" alt="選單"></button>' +
    '<div class="bs-panel enemy"><h4>敵人資訊</h4><div class="row1"><div class="pt">' + face + '</div><div><b>' + esc(foe.name) + '</b><span>Lv.' + opt.lv + '</span><span>屬性：' + ELEMENTS[foe.el].name + '</span><span>種族：' + (opt.boss ? '星座守護者' : '魔物') + '</span></div></div>' +
    '<div class="mini"><i id="cgEnHp" style="width:100%"></i><span id="cgEnHpT"></span></div>' +
    '<h5>技能</h5><div class="sk"><img src="assets/battle/skill-abyss.png" alt=""><div><b>普攻</b><small>每 ' + (opt.boss ? 8 : 6) + ' 秒造成 <span id="cgEnAtk"></span> 傷害</small></div></div>' +
    (opt.boss ? '<div class="sk"><img src="assets/battle/skill-meteor.png" alt=""><div><b>守護者之力</b><small>生命值大幅提升</small></div></div>' : '') + '</div>' +
    '<div class="bs-panel quiz cream"><h4>英文挑戰</h4><div id="cgLessons"><button data-mode="word">單字</button><button data-mode="grammar">文法</button><button data-mode="read">閱讀</button></div><p id="cgProgress"></p><div class="qw" id="cgQW"></div><div id="cgQA"></div></div>' +
    '<div class="bs-pausebox" id="cgPause" hidden><div><h3>戰鬥暫停</h3>' +
    '<label class="rt-speed">普攻速度<select id="rtSpeed"><option value="0.75">慢　0.75×</option><option value="1">中　1.0×</option><option value="1.5">快　1.5×</option></select></label>' +
    battleVolume('vMusic', '背景音樂') + battleVolume('vSfx', '音效') +
    '<label><input type="checkbox" id="battleSound"' + (Sfx.on() ? ' checked' : '') + '>啟用音效</label>' +
    '<label><input type="checkbox" id="extraSky"' + (Sfx.get('extraSky') ? ' checked' : '') + '>額外天降加成（消除後抽 0～5 Combo）</label><button class="cg-btn" onclick="CG.pause(false)">繼續</button> <button class="cg-btn alt" onclick="CG.flee()">撤退</button></div></div>' +
    '</div>';
  var BV = { bg: 'battle-bg.jpg', tile: 'board-tile.png', combo: 'combo-burst.png' };
  Object.keys(BV).forEach(function (k) { if (BA.ok[BV[k]]) { b.style.setProperty('--ba-' + k, 'url(' + BA_DIR + BV[k] + ')'); b.classList.add('ba-' + k); } });
  document.body.appendChild(b);
  fitStage();
  if (opt.waves) {
    $('cgStage').classList.add('story-battle');
    b.querySelector('.enemy').insertAdjacentHTML('beforeend','<div class="wave-shield"></div>');
    enterWave(0);
  } else $('cgEnAtk').textContent = fmt(foe.atk);
  drawTeam(); drawBoard(); drawSkills(); updBars(); newQuiz();
  b.addEventListener('pointerdown', orbDown);
  $('extraSky').onchange = function () { Sfx.set('extraSky', this.checked); };
  $('cgLessons').onclick = function (e) {
    if (!BT || BT.moving || BT.paused || BT.quizDone || drag || !e.target.dataset.mode) return;
    BT.mode = e.target.dataset.mode; showQuestion();
  };
  $('cgPause').addEventListener('input', function (e) {
    var input = e.target, key = input.dataset.volume;
    if (key) {
      Sfx.set(key, input.value / 100);
      input.nextElementSibling.textContent = input.value + '%';
    } else if (input.id === 'battleSound') Sfx.set('sfx', input.checked);
  });
  $('cgPause').addEventListener('change', function (e) {
    if (e.target.dataset.volume === 'vSfx' || e.target.id === 'battleSound') Sfx.play('reveal-n');
  });
  startClock();
  Sfx.battle(true);
  if (opt.moss) {
    var opening = BT;
    opening.moving = true; opening.transition=true;
    setTimeout(function () { if (BT === opening) { BT.moving = false; BT.transition=false; BT.last=performance.now(); autoStep(); } },mossIntro());
  } else Sfx.play('card-rise');
}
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
function newQuiz() {
  if (!BT) return;
  BT.quizDone = false;
  BT.questions = {};
  showQuestion();
  $('cgTip').textContent = TIPS[BT.turn % TIPS.length];
}
function showQuestion() {
  var mode = BT.mode, lesson = BT.lessons[mode], bank = LESSONS[mode];
  if (!BT.questions[mode]) {
    var q = rnd(bank.filter(function (x) { return lesson.indexOf(x) < 0; }));
    var opts = q.slice(1);
    while (opts.length < 3) {
      var option = rnd(bank)[1]; if (opts.indexOf(option) < 0) opts.push(option);
    }
    BT.questions[mode] = {q:q, opts:opts.sort(function () { return Math.random() - .5; })};
  }
  var current = BT.questions[mode];
  BT.quiz = current.q;
  $('cgLessons').querySelectorAll('button').forEach(function (button) {
    button.classList.toggle('on', button.dataset.mode === mode);
    button.disabled = false;
  });
  $('cgProgress').textContent = (mode === 'read' ? '閱讀答對回血 20%' : (lesson.length + 1) + '/3 · 滿分' + (mode === 'word' ? '發動技能' : '攻擊 ×1.5')) + '　連對 ' + BT.streak;
  $('cgQW').textContent = BT.quiz[0];
  $('cgQW').className = 'qw ' + mode;
  $('cgQA').innerHTML = current.opts.map(function (answer,i) {
    return '<button class="ans" data-ok="' + (answer === BT.quiz[1] ? 1 : 0) + '" onclick="CG.ans(this)"><i>' + 'ABC'[i] + '</i>' + esc(answer) + '</button>';
  }).join('');
}
CG.ans = function (el) {
  if (!BT || BT.quizDone || BT.moving || BT.paused || drag) return;
  BT.quizDone = true;
  var ok = el.dataset.ok === '1', mode = BT.mode, lesson = BT.lessons[mode];
  $('cgLessons').querySelectorAll('button').forEach(function (b) { b.disabled = true; });
  Sfx.play(ok ? 'reveal-n' : 'miss');
  el.classList.add(ok ? 'right' : 'wrong');
  if (!ok) {
    BT.streak = 0; lesson.length = 0;
    document.querySelectorAll('#cgQA .ans').forEach(function (x) { if (x.dataset.ok === '1') x.classList.add('right'); });
    $('cgProgress').textContent = '連對 0 · 下一輪重新挑戰';
    $('cgMsg').textContent = '正解：' + BT.quiz[1] + ' · 轉珠 ' + moveSeconds() + ' 秒'; return;
  }
  if (BT.opt.waves) { BT.foe.english = false; if (hasPower('鎖定')) { BT.hazards = {}; drawBoard(); } }
  BT.answers++; BT.streak++; BT.timeBonus = 1;
  if (BT.opt.waves && !BT.opt.moss) showWave();
  var milestone = BT.streak % 5;
  BT.studyCombo = milestone === 3 ? 1 : milestone === 0 ? 2 : 0;
  BT.cds = BT.cds.map(function (x) { return Math.max(0, x - 1); });
  var reward = '';
  if (mode === 'read') {
    healParty(Math.round(BT.hpM * .2));
    reward = '回血 20%';
  } else {
    healParty(Math.round(BT.hpM * .08));
    lesson.push(BT.quiz);
    if (lesson.length === 3) {
      lesson.length = 0;
      if (mode === 'word') {
        var index = BT.party.findIndex(function(p) { return p && p.hp>0; });
        if (BT.foe.seal) BT.foe.seal = 0;
        var previousCd = BT.cds[index];
        activateSkill(index); BT.cds[index] = previousCd; reward = '已發動' + cardDef(BT.members[index].cid).skill.name;
      } else { BT.grammar = true; reward = '攻擊 ×1.5'; }
    }
  }
  if (BT.opt.moss) showMoss();
  $('cgProgress').textContent = '連對 ' + BT.streak + ' · 時間 +1 秒' + (BT.studyCombo ? ' · Combo +' + BT.studyCombo : '');
  $('cgMsg').textContent = (reward || '答對！冷卻 -1') + ' · 轉珠 ' + moveSeconds() + ' 秒';
  updBars(); drawTeam(); drawSkills();
};
CG.pause = function (on) { if (!BT || drag) return; BT.paused = on; BT.last=performance.now(); Sfx.battle(!on); $('cgPause').hidden = !on; if (!on) autoStep(); };
CG.battleAuto = function () { if (!BT) return; BT.auto = !BT.auto; $('cgAuto').classList.toggle('on', BT.auto); autoStep(); };
function autoStep() {
  if (!BT || !BT.auto || BT.moving || BT.paused) return;
  var battle = BT;
  clearTimeout(battle.autoTimer);
  battle.autoTimer = setTimeout(function () {
    if (BT !== battle || !BT.auto || BT.moving || BT.paused) return;
    if (drag) return autoStep();
    BT.members.forEach(function (c, i) { if (c && live(i) && BT.cds[i] <= 0) CG.skill(i); });
    var best = null, bs = 0;
    for (var i = 0; i < 30; i++) [i + 1, i + 6].forEach(function (j) {
      if (j > 29 || !canMoveOrb(i) || !canMoveOrb(j) || (j === i + 1 && i % 6 === 5)) return;
      var tmp = BT.board[i]; BT.board[i] = BT.board[j]; BT.board[j] = tmp;
      var hits = findMatches(), n = countGroups(hits) * 31 + Object.keys(hits).length;
      tmp = BT.board[i]; BT.board[i] = BT.board[j]; BT.board[j] = tmp;
      if (n > bs) { bs = n; best = [i, j]; }
    });
    if (!best) return resolve();
    touchOrb(best[0]); touchOrb(best[1]);
    if (BT.hp <= 0) return lose();
    var x = BT.board[best[0]]; BT.board[best[0]] = BT.board[best[1]]; BT.board[best[1]] = x;
    drawBoard(); resolve();
  }, 900);
}
function drawSkills() {
  var rows = [];
  BT.members.forEach(function (c, i) {
    if (!c || !live(i) || rows.length >= 4) return;
    var d = cardDef(c.cid), isReady = BT.cds[i] <= 0;
    rows.push('<div class="skr' + (isReady ? ' ready' : '') + '" onclick="CG.skill(' + i + ')"><img src="' + BA_DIR + SK_ICON[d.el] + '" alt=""><b>' + esc(d.skill.name) + '</b><span class="cdr">' + (isReady ? '技' : BT.cds[i]) + '</span></div>');
  });
  $('cgSkills').innerHTML = rows.join('');
}
CG.flee = function () { stopClock(); Sfx.battle(false); var b = $('cgBattle'); if (b) b.remove(); BT = null; };
function drawTeam() {
  $('cgTeam').innerHTML = BT.members.map(function (c, i) {
    if (!c) return '<div class="bs-card empty"><span>' + (i === 5 ? '支援' : '空位') + '</span></div>';
    var d = cardDef(c.cid), s = instStats(c), isReady = BT.cds[i] <= 0;
    var inner = teamPortrait(d, c.stage);
    var badge = BA.ok['badge-' + d.el + '.png'] ? '<img class="elb" src="' + BA_DIR + 'badge-' + d.el + '.png" alt="">' : '';
    var role = i === 0 ? '<img class="crown" src="' + BA_DIR + 'badge-leader.png" alt="隊長">' : i === 5 ? '<span class="sup">支援</span>' : '';
    return '<div class="bs-card' + (!live(i) ? ' fallen' : isReady ? ' ready' : '') + '" title="' + esc(d.zh + '｜普攻 ' + (BT.party[i].interval/1000).toFixed(1) + ' 秒｜' + d.skill.name + '：' + d.skill.desc) + '" onclick="CG.skill(' + i + ')">' +
      '<i class="rt-ring"></i><span class="rt-hp">' + fmt(BT.party[i].hp) + '</span><div class="pic framed bsel-' + d.el + '"><div class="face">' + inner + '</div></div>' + badge + role +
      '<span class="cdc">' + (isReady ? '技' : BT.cds[i]) + '</span>' +
      '<div class="info"><div class="stars">' + '★'.repeat(s.stars) + '</div><div class="lv">Lv.' + c.lv + '</div></div></div>';
  }).join('');
}
function drawBoard() {
  $('cgBoard').innerHTML = BT.board.map(function (o, i) {
    if (o==='earth') return '<div class="cg-orb earth" data-i="' + i + '"><b>土</b></div>';
    return '<div class="cg-orb el-' + o + ' ' + (BT.hazards[i] || '') + '" data-i="' + i + '"><img src="' + ba('gem-' + (o === 'heal' ? 'heart' : o) + '.png', 'assets/cg/orb-' + o + '.png') + '" draggable="false" alt=""></div>';
  }).join('');
}
function updBars() {
  $('cgFoeHp').style.width = Math.max(0, BT.foe.hp / BT.foe.hpM * 100) + '%';
  $('cgFoeHpT').textContent = fmt(Math.max(0, BT.foe.hp)) + ' / ' + fmt(BT.foe.hpM);
  $('cgMyHp').style.width = Math.max(0, BT.hp / BT.hpM * 100) + '%';
  $('cgMyHpT').textContent = fmt(Math.max(0, BT.hp)) + ' / ' + fmt(BT.hpM);
  if (BT.timer && BT.foe.hp>0) { prepareEnemies(); paintClocks(); }
  $('cgEnHp').style.width = Math.max(0, BT.foe.hp / BT.foe.hpM * 100) + '%';
  $('cgEnHpT').textContent = fmt(Math.max(0, BT.foe.hp)) + ' / ' + fmt(BT.foe.hpM);
}
var drag = null, dragT = null;
function orbDown(e) {
  var el = e.target.closest('.cg-orb'); if (!el || drag || BT.moving || BT.paused || !canMoveOrb(+el.dataset.i)) return;
  e.preventDefault();
  drag = { i: +el.dataset.i, moved: false };
  el.classList.add('drag');
  var duration = moveSeconds() * 1000, t0 = Date.now(), bar = $('cgTimer');
  dragT = setInterval(function () {
    var left = Math.max(0, duration - (Date.now() - t0));
    bar.style.width = (left * 100 / duration) + '%';
    if (left <= 0) endDrag();
  }, 80);
  var boardEl = $('cgBoard');
  var move = function (ev) {
    var r = boardEl.getBoundingClientRect();
    var c = Math.floor((ev.clientX - r.left) / r.width * 6), rw = Math.floor((ev.clientY - r.top) / r.height * 5);
    c = Math.max(0, Math.min(5, c)); rw = Math.max(0, Math.min(4, rw));
    var j = rw * 6 + c, changed = false;
    while (j !== drag.i) {
      var ci = drag.i % 6, ri = Math.floor(drag.i / 6), cj = j % 6, rj = Math.floor(j / 6);
      var nx = Math.abs(cj - ci) >= Math.abs(rj - ri) ? drag.i + (cj > ci ? 1 : -1) : drag.i + (rj > ri ? 6 : -6);
      if (!canMoveOrb(nx)) break;
      touchOrb(drag.i); touchOrb(nx);
      if (BT.hp <= 0) { drag.moved = false; endDrag(); return lose(); }
      var tmp = BT.board[drag.i]; BT.board[drag.i] = BT.board[nx]; BT.board[nx] = tmp;
      drag.i = nx; drag.moved = true; changed = true;
    }
    if (!changed) return;
    if (!drag.soundAt || performance.now() - drag.soundAt > 85) { Sfx.play('swap'); drag.soundAt = performance.now(); }
    drawBoard();
    document.querySelectorAll('.cg-orb').forEach(function (x) { if (+x.dataset.i === drag.i) x.classList.add('drag'); });
  };
  drag.move = move;
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', endDrag, { once: true });
  document.addEventListener('pointercancel', endDrag, { once: true });
}
function endDrag() {
  if (dragT) clearInterval(dragT); dragT = null;
  document.removeEventListener('pointerup', endDrag);
  document.removeEventListener('pointercancel', endDrag);
  if (drag) document.removeEventListener('pointermove', drag.move);
  if ($('cgTimer')) $('cgTimer').style.width = '0%';
  var moved = drag && drag.moved; drag = null;
  document.querySelectorAll('.cg-orb.drag').forEach(function (x) { x.classList.remove('drag'); });
  if (moved) resolve();
}
function findMatches() {
  var hit = {};
  for (var r = 0; r < 5; r++) for (var c = 0; c < 4; c++) {
    var i = r * 6 + c;
    if (BT.hazards[i] !== 'lock' && BT.hazards[i+1] !== 'lock' && BT.hazards[i+2] !== 'lock' && BT.board[i] && BT.board[i] === BT.board[i + 1] && BT.board[i] === BT.board[i + 2]) { hit[i] = hit[i + 1] = hit[i + 2] = BT.board[i]; }
  }
  for (c = 0; c < 6; c++) for (r = 0; r < 3; r++) {
    i = r * 6 + c;
    if (BT.hazards[i] !== 'lock' && BT.hazards[i+6] !== 'lock' && BT.hazards[i+12] !== 'lock' && BT.board[i] && BT.board[i] === BT.board[i + 6] && BT.board[i] === BT.board[i + 12]) { hit[i] = hit[i + 6] = hit[i + 12] = BT.board[i]; }
  }
  if (BT.foe.web) Object.keys(hit).forEach(function(k){if (hit[k]==='wood') delete hit[k];});
  return hit;
}
async function resolve() {
  if (!BT || BT.moving) return; BT.moving = true;
  var battle = BT;
  BT.turn++; $('cgTurn').textContent = BT.turn;
  $('cgMsg').textContent = '消除中…';
  async function waitForBattle(ms) {
    await sleep(ms);
    while (battle === BT && battle.paused) await sleep(100);
    return battle === BT;
  }
  var rates = dropRates(BT.boost);
  showCombo(0);
  var combo = 0, dmgBy = {}, heal = 0;
  while (true) {
    var hit = findMatches(), keys = Object.keys(hit);
    if (!keys.length) break;
    combo += countGroups(hit); showCombo(combo); Sfx.play('match', 0, false, combo);
    keys.forEach(function (k) { var o = hit[k]; if (o === 'heal') heal += 300; else dmgBy[o] = (dmgBy[o] || 0) + 1; });
    keys.forEach(function (k) { document.querySelector('.cg-orb[data-i="' + k + '"]') && document.querySelector('.cg-orb[data-i="' + k + '"]').classList.add('pop'); BT.board[k] = null; });
    if (!await waitForBattle(320)) return;
    for (var c = 0; c < 6; c++) {
      var write = 4;
      for (var r = 4; r >= 0; r--) {
        var pos = r * 6 + c;
        if (BT.hazards[pos] === 'lock') {
          while (write > r) BT.board[write-- * 6 + c] = ORBS[weightedIndex(rates)];
          write = r - 1;
        } else if (BT.board[pos]) BT.board[write-- * 6 + c] = BT.board[pos];
      }
      while (write >= 0) BT.board[write-- * 6 + c] = ORBS[weightedIndex(rates)];
    }
    drawBoard(); if (!await waitForBattle(160)) return;
  }
  if (!combo) { $('cgMsg').textContent = '沒有消除，怪物回合'; }
  var extra = combo && Sfx.get('extraSky') ? weightedIndex(EXTRA_SKY) : 0;
  if (combo) combo += extra + BT.studyCombo;
  BT.maxCombo = Math.max(BT.maxCombo, combo);
  var mult = COMBO_MULT(Math.max(1, combo)), total = 0, power = {};
  Object.keys(dmgBy).forEach(function (el) {
    BT.members.forEach(function (c, i) {
      if (!c || !live(i)) return; var d = cardDef(c.cid); if (d.el !== el) return;
      var s = instStats(c), lead = live(0) && BT.leadEl === el ? BT.leadMult : 1;
      if (BT.opt.moss) { power[el] = (power[el] || 0) + s.atk * dmgBy[el] * mult * lead * (BT.grammar ? 1.5 : 1); return; }
      total += s.atk * dmgBy[el] * mult * elMult(el, BT.foe.el) * lead * (hasPower('火盾') && el === 'fire' ? .5 : 1);
    });
  });
  var shield = BT.foe.shield, blocked = shield && combo < shield[0];
  total = Math.round(total * (BT.grammar ? 1.5 : 1) * (blocked ? shield[1] : 1));
  if (BT.foe.english) total = 0;
  if (heal) { Sfx.play('reveal-n'); healParty(Math.round(heal * (1 + BT.rec / 5000) * mult)); }
  var killed = false;
  if (!BT.foe.hp) total=0;
  else if (BT.opt.moss) {
    var countBefore = BT.foe.units.length;
    total = mossAttack(power,dmgBy);
    killed = countBefore !== BT.foe.units.length;
  } else if (total > 0) {
    if (BT.opt.waves) killed = damageWave(total);
    else BT.foe.hp -= total;
  }
  if (total > 0) {
    Sfx.play('hit');
    var f = document.createElement('div'); f.className = 'cg-float';
    f.style.left = '50%'; f.style.top = '30%'; f.textContent = '-' + fmt(total) + (combo ? '　' + combo + ' COMBO' : '');
    document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1000);
  }
  showCombo(combo, extra, BT.studyCombo);
  updBars(); drawTeam();
  if (killed) { if (!await waitForBattle(550)) return; }
  var advance = BT.foe.hp <= 0;
  if (advance) {
    if (!await nextWave(battle)) return;
  } else if (BT.opt.moss) {
    mossTurn();
    if (!BT.hp) return lose();
  } else if (BT.opt.waves) enemyEffects();
  BT.cds = BT.cds.map(function (x) { return Math.max(0, x - 1); });
  drawTeam(); updBars();
  BT.boost = {}; BT.studyCombo = 0; BT.timeBonus = 0; BT.grammar = false;
  if (BT.foe.english) $('cgMsg').textContent = '英文封印 · 答對一題才能攻擊';
  else if (advance && BT.opt.moss) $('cgMsg').textContent = BT.foe.boss ? '先擊倒蝙蝠和蜘蛛，再攻擊守衛' : '注意纏絲與吸血';
  else if (advance) $('cgMsg').textContent = '進入第 ' + (BT.wave + 1) + ' 層 · 轉珠 ' + moveSeconds() + ' 秒';
  else if (blocked) $('cgMsg').textContent = '護盾生效！需 ' + shield[0] + ' Combo';
  else if (!BT.opt.moss && combo) $('cgMsg').textContent = '拖曳魔法珠（限時 ' + moveSeconds() + ' 秒）';
  BT.moving = false;
  newQuiz(); drawSkills(); autoStep();
}
CG.skill = function (i) {
  if (!BT || drag || BT.paused || BT.moving) return;
  var c = BT.members[i]; if (!c || !live(i)) return;
  var d = cardDef(c.cid);
  if (BT.foe.seal) { $('cgMsg').textContent = '魔法封印 · 本回合無法使用技能'; return; }
  if (BT.cds[i] > 0) { $('cgMsg').textContent = d.skill.name + '：冷卻 ' + BT.cds[i] + ' 回合'; return; }
  activateSkill(i);
};
function activateSkill(i) {
  BT.usedSkill = true;
  var c = BT.members[i], d = cardDef(c.cid);
  BT.boost[d.el] = Math.max(BT.boost[d.el] || 0, DROP_SKILL[curRar(c)]);
  var others = BT.board.map(function (o, idx) { return { o: o, i: idx }; }).filter(function (x) { return canMoveOrb(x.i) && x.o !== 'earth' && x.o !== d.el && x.o !== 'heal'; });
  for (var k = 0; k < Math.min(10, others.length); k++) { var x = others.splice(Math.floor(Math.random() * others.length), 1)[0]; BT.board[x.i] = d.el; }
  Sfx.play('magic-circle'); BT.cds[i] = cardDef(c.cid).cd;
  drawBoard(); drawTeam(); drawSkills();
  if (BT.opt.moss) showMoss();
  $('cgMsg').textContent = d.skill.name + ' · ' + ELEMENTS[d.el].name + '珠掉落 ' + dropRates(BT.boost)[ORBS.indexOf(d.el)].toFixed(1) + '%';
}
function endBattle(winRes) {
  stopClock();
  Sfx.battle(false); Sfx.play(winRes ? 'summon-complete' : 'loss');
  var result = BT, page = S.page;
  var b = $('cgBattle'); if (b) b.remove(); BT = null;
  var ov = document.createElement('dialog');
  ov.className = 'battle-result';
  ov.setAttribute('aria-labelledby', 'battleOutcome');
  var stars = '';
  if (winRes) {
    for (var i = 0; i < 3; i++) {
      stars += '<img class="' + (i < winRes.stars ? '' : 'dim') + '" src="assets/cg/star-gem.png" alt="">';
    }
  }
  ov.innerHTML = '<div class="result-sheet"><h2 id="battleOutcome">' + (winRes ? '戰鬥勝利' : '戰鬥失敗') + '</h2>' +
    '<div class="result-stage">' + esc(result.opt.name) + '</div>' +
    (winRes ? '<div class="result-stars" role="img" aria-label="' + winRes.stars + ' 星">' + stars + '</div>' :
      '<p>強化卡牌或調整隊伍後再挑戰吧！</p>') +
    '<div class="result-stats">戰鬥回合 <b>' + result.turn + '</b>　｜　最大連擊 <b>' + result.maxCombo + '</b> Combo</div>' +
    (winRes ? '<div class="result-loot" aria-label="通關獎勵">' + winRes.rewards.map(function (text, i) {
      var icon = i===0 ? 'icon-coin' : i===1 && !result.opt.moss ? 'res-cluster' : '';
      return '<span>' + (icon ? '<img alt="" src="assets/cg/' + icon + '.png">' : '✦ ') +
        esc(i === 0 ? text.replace('🪙', '星光幣 ') : text) + '</span>';
    }).join('') + '</div>' : '') +
    '<button type="button" autofocus>確定</button>' +
    (!winRes ? '<button type="button" class="retry">重新挑戰</button>' : '') + '</div>';
  ov.querySelector('button').onclick = function () { ov.close(); };
  if (!winRes) ov.querySelector('.retry').onclick = function () { ov.close('retry'); };
  ov.onclose = function () { ov.remove(); if (ov.returnValue === 'retry') startBattle(result.opt); else if (winRes) go(page); };
  document.body.appendChild(ov);
  ov.showModal();
}
function win() {
  var turns = BT.turn, stars = turns <= 6 ? 3 : turns <= 12 ? 2 : 1;
  if (BT.opt.waves) {
    if (BT.wave !== BT.opt.waves.length - 1 || BT.foe.units.length) return;
    if (BT.opt.moss) return mossReward(mossGoals().filter(Boolean).length);
    stars = 1 + Number(BT.answers > 0) + Number(turns <= 12 || BT.maxCombo >= 3);
  }
  var opt = BT.opt, coins = opt.waves ? BT.loot.coins : opt.lv * 30;
  var rewards = ['🪙+' + coins];
  A.coin.add(coins);
  S.inv.cry.s += 2; rewards.push('小型星光水晶×2');
  if (opt.mat) rewards.push(MATS[opt.mat] + '×1');
  if (opt.onWin) opt.onWin({ stars: stars, rewards: rewards });
  if (opt.waves) grantLoot(rewards);
  save();
  endBattle({ stars: stars, rewards: rewards });
}
function lose() { endBattle(false); }

/* ---------- 密技：opencards 解鎖所有卡片／money 抽卡資源 ---------- */
var CHEATS = ['opencards', 'money', 'momey'];
CG.cheat = function (code) {
  code = String(code).toLowerCase();
  if (CHEATS.indexOf(code) < 0) return false;
  var now = Date.now(); if (CG._lastCheat && now - CG._lastCheat < 1500) return true; CG._lastCheat = now; // 鍵盤與輸入框同時偵測時只觸發一次
  if (!S.inv) load();
  if (code === 'money' || code === 'momey') {
    S.inv.tickets += 100; S.inv.frag += 10000; A.coin.add(10000); A.wallet.add('starGem', 5000); save();
    A.toast('💰 密技啟動！獲得 星願券 ×100、星辰碎片 ×10,000、星光幣 ×10,000、星鑽 ×5,000');
    var rt = $('cgRoot'); if (rt && rt.classList.contains('open')) render();
    return true;
  }
  var n = 0;
  CARDS.forEach(function (d) { if (!S.cards.some(function (c) { return c.cid === d.id; })) { S.cards.push(newInst(d.id)); n++; } });
  save();
  A.toast(n ? '✨ 密技啟動！解鎖 ' + n + ' 張卡片，全部 ' + CARDS.length + ' 張已收集' : '✨ 所有卡片都已經解鎖囉');
  var root = $('cgRoot'); if (root && root.classList.contains('open')) render();
  return true;
};
(function () {
  var buf = '';
  document.addEventListener('keydown', function (e) {
    // 用實體按鍵（e.code）判斷，中文輸入法（注音、倉頡）開著也能觸發
    var m = /^Key([A-Z])$/.exec(e.code || ''), ch = m ? m[1].toLowerCase() : (e.key && e.key.length === 1 ? e.key.toLowerCase() : '');
    if (!ch) return;
    buf = (buf + ch).slice(-12);
    CHEATS.some(function (c) { if (buf.slice(-c.length) === c) { buf = ''; CG.cheat(c); return true; } });
  });
  document.addEventListener('input', function (e) { // 手機虛擬鍵盤：在任何輸入框打 opencards 也可以
    var t = e.target; if (!t || typeof t.value !== 'string') return;
    var m = t.value.match(/(opencards|money|momey)$/i);
    if (m) { t.value = t.value.slice(0, -m[1].length); CG.cheat(m[1]); }
  });
})();

/* ---------- 啟動 ---------- */
document.addEventListener('DOMContentLoaded', function () {
  var btn = $('cgEntry'); if (btn) btn.addEventListener('click', function () { open('menu'); });
  document.querySelectorAll('[data-cg]').forEach(function (b) {
    b.addEventListener('click', function () { open(b.dataset.cg); });
  });
});
})();
