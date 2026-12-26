/* 星語大陸：怪物、道具、技能、等級。伺服器用它判定，網頁只用來顯示。 */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else (root.AW = root.AW || {}).data = make(); })(this, function () {
  'use strict';
  var MAX_LV = 30, BAG = 32, STACK = 99, BAR = 6;
  // ai：walk 走路、fly 飛行；sight 0＝不主動攻擊；wind 出手前的準備時間；cd 攻擊間隔；時間單位毫秒，距離單位像素
  var MOBS = {
    slime: { name: '晨露史萊姆', lv: 1, hp: 45, atk: 11, def: 0, exp: 9, ai: 'walk', speed: 55, sight: 0, range: 52, wind: 380, cd: 2200, respawn: 7000, w: 62, h: 50, drops: [['dew', .6], ['pot-hp', .22], ['pot-mp', .1], ['book-1', .03]] },
    bee: { name: '星蜜蜂', lv: 3, hp: 85, atk: 19, def: 2, exp: 20, ai: 'fly', speed: 105, sight: 230, range: 64, wind: 300, cd: 1700, respawn: 10000, w: 60, h: 58, drops: [['honey', .55], ['pot-mp', .25], ['pot-hp', .15], ['shield-1', .05]] },
    treant: { name: '沉睡樹靈', lv: 6, hp: 320, atk: 34, def: 6, exp: 70, ai: 'walk', speed: 38, sight: 170, range: 105, wind: 650, cd: 3200, respawn: 20000, w: 92, h: 112, area: true, drops: [['seed', .8], ['pot-hp', .5], ['crown-1', .08], ['book-2', .06]] }
  };
  var ITEMS = {
    dew: { name: '晨露結晶', type: 'etc', desc: '晨露史萊姆留下的結晶。' }, honey: { name: '星蜜', type: 'etc', desc: '帶著星光的花蜜。' }, seed: { name: '樹靈種子', type: 'etc', desc: '樹靈睡著時掉落的種子。' },
    'pot-hp': { name: '生命水晶', type: 'use', hp: 60, desc: '恢復 60 HP。' }, 'pot-mp': { name: '魔力水晶', type: 'use', mp: 35, desc: '恢復 35 MP。' },
    'book-1': { name: '見習魔法書', type: 'weapon', lv: 1, atk: 5, desc: '攻擊 +5。' }, 'book-2': { name: '森林魔法書', type: 'weapon', lv: 6, atk: 14, desc: '攻擊 +14，6 級可以使用。' },
    'shield-1': { name: '星紋護盾', type: 'armor', lv: 3, def: 4, hp: 25, desc: '防禦 +4、HP +25，3 級可以使用。' }, 'crown-1': { name: '星光小冠', type: 'head', lv: 5, atk: 3, def: 2, mp: 20, desc: '攻擊 +3、防禦 +2、MP +20，5 級可以使用。' }
  };
  var SKILLS = {
    hit: { name: '普通攻擊', lv: 1, mp: 0, cd: 480, range: 95, high: 70, max: 1, mul: 1 },
    moon: { name: '月光斬', lv: 1, mp: 8, cd: 2500, range: 150, high: 85, max: 3, mul: 1.6, desc: '攻擊前方最多 3 隻怪物。' },
    leaf: { name: '星葉治癒', lv: 2, mp: 14, cd: 9000, heal: .3, desc: '恢復自己 30% HP。' },
    meteor: { name: '流星術', lv: 4, mp: 18, cd: 6000, range: 400, high: 150, max: 1, mul: 3, desc: '攻擊前方遠處的 1 隻怪物。' }
  };
  var SLOTS = { weapon: '武器', armor: '防具', head: '頭飾' }, FIRST = { bag: [['pot-hp', 5], ['pot-mp', 5], ['book-1', 1]], bar: ['s:moon', 's:leaf', 's:meteor', 'i:pot-hp', 'i:pot-mp', ''] };
  function need(lv) { return Math.floor(40 * Math.pow(lv, 1.7)); }
  function stats(lv, eq) { var s = { hp: 82 + lv * 18, mp: 34 + lv * 6, atk: 9 + lv * 3, def: 1 + lv }; Object.keys(eq || {}).forEach(function (k) { var i = ITEMS[eq[k]]; if (i) ['hp', 'mp', 'atk', 'def'].forEach(function (n) { s[n] += i[n] || 0; }); }); return s; }
  return { MAX_LV: MAX_LV, BAG: BAG, STACK: STACK, BAR: BAR, MOBS: MOBS, ITEMS: ITEMS, SKILLS: SKILLS, SLOTS: SLOTS, FIRST: FIRST, need: need, stats: stats, CHARS: ['explorer', 'wizard', 'cat', 'owl', 'knight', 'elf', 'alchemist', 'bunny', 'dragon', 'singer'] };
});
