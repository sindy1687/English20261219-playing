/* ===== 星辰守護戰：轉珠戰鬥的流程和畫面（敵人與波次、轉珠操作、消除與結算、技能、答題、勝敗、世界王與公會魔王） =====
   從 cardgame.js 拆出來的程式，要在 js/cardgame.js 之前載入；由 cardgame.js 把共用工具（K）交進來後才開始執行。規則（傷害、倒數、星級能力）在 cardgame-rules.js，盤面機關在 cardgame-orbs.js。
   K.名稱：會變動的共用變數（例如進行中的戰鬥），或比這個檔案晚準備好的規則，每次都讀最新的值。改了內容要把 index.html、gm.html 和 cardgame.js 裡的 ?v= 一起加 1。
   body1 敵人與波次、body2 素材關卡魔王技能、body3 動畫與介面工具、body4 波次轉場、body5 戰鬥流程、結算、世界王與公會魔王 */
window.CG_BATTLE = function (K) {
'use strict';
var DIFFS = K.DIFFS, BCFG = K.BCFG, $ = K.$, BA_DIR = K.BA_DIR, ELEMENTS = K.ELEMENTS, ORBS = K.ORBS, Sfx = K.Sfx, S = K.S, A = K.A, WAVE_ART = K.WAVE_ART, ISLE_MECH = K.ISLE_MECH, ISLE_PH_NAME = K.ISLE_PH_NAME, RANKS = K.RANKS,
  MS_TRAIT = K.MS_TRAIT, MS_ESK = K.MS_ESK, BA = K.BA, COMBO_MULT = K.COMBO_MULT, CGD = K.CGD, ISLES = K.ISLES, MON_NAMES = K.MON_NAMES, MON_EMOJI = K.MON_EMOJI, STAR_AB = K.STAR_AB, MATS = K.MATS, TW_TH = K.TW_TH, MS_TH = K.MS_TH,
  msDiff = K.msDiff, fmt = K.fmt, ttBoost = K.ttBoost, giveGift = K.giveGift, storyWin = K.storyWin, save = K.save, bossMech = K.bossMech, esc = K.esc, isleGoalTxt = K.isleGoalTxt, twShift = K.twShift, rollLoot = K.rollLoot,
  mechActive = K.mechActive, rnd = K.rnd, curRar = K.curRar, cardDef = K.cardDef, mechVal = K.mechVal, sleep = K.sleep, activeTeam = K.activeTeam, go = K.go, findInst = K.findInst, teamStats = K.teamStats, skillCd = K.skillCd,
  newYearSet = K.newYearSet, elementalBond = K.elementalBond, ttLock = K.ttLock, ba = K.ba, cssUrl = K.cssUrl, instStats = K.instStats, teamPortrait = K.teamPortrait, tsAdd = K.tsAdd, leaderAttack = K.leaderAttack,
  skMaxOf = K.skMaxOf, skillLv = K.skillLv, skillLvTxt = K.skillLvTxt, starAbHtml = K.starAbHtml, skillFx = K.skillFx, noteCombo = K.noteCombo, grantLoot = K.grantLoot, cloudOn = K.cloudOn, cloudTx = K.cloudTx, load = K.load,
  teamPower = K.teamPower;
/*@body1*/
function diffIdx() { return Math.max(0, Math.min(DIFFS.length - 1, K.BT && K.BT.opt.diff != null ? K.BT.opt.diff : 1)); }
function enemyUnit(spec) {
  // 第四欄可指定個別等級，第五欄可指定 mob/swift/heavy/healer/elite/mini/boss。
  var rank = spec[1], lv = K.enemyLevel(spec[3] == null ? K.BT.opt.lv : spec[3]);
  var type = spec[4] || (rank >= 4 ? 'boss' : rank === 3 ? 'mini' : rank === 2 ? 'elite' : 'mob');
  var stats = K.enemyStats(lv, type, diffIdx());
  if (rank === 1 && type === 'mob') { stats.hp = Math.round(stats.hp * 1.5); stats.atk = Math.round(stats.atk * 1.3); }
  if (rank === 5) { stats.hp *= 2; stats.atk = Math.round(stats.atk * 1.5); }
  var ov = spec[5]; // 第六欄可直接指定 {hp, atk, cd}（星域守護魔王用；仍套用難度倍率）
  if (ov && ov.hp) stats.hp = Math.round(ov.hp * (BCFG.diffHp[diffIdx()] || 1));
  if (ov && ov.atk) stats.atk = Math.round(ov.atk * (BCFG.diffAtk[diffIdx()] || 1));
  if (K.BT.opt.hpX) stats.hp = Math.round(stats.hp * K.BT.opt.hpX); // 星域難度倍率
  if (K.BT.opt.atkX) stats.atk = Math.round(stats.atk * K.BT.opt.atkX);
  if (K.BT.opt.wb && ov) { stats.hp = ov.hp; stats.atk = ov.atk; } // 世界王：雲端鎖定的生命值與攻擊力
  var u = {name:spec[0], el:ov && ov.el || K.BT.opt.el, def:K.BT.opt.defCut || 0, rank:rank, skills:spec[2] || [], lv:lv, archetype:type, // el 可由第六欄 {el} 個別指定，沒有就用關卡屬性；def：減傷比例
    hp:stats.hp, max:stats.hp, atk:stats.atk, rec:stats.rec};
  K.prepareEnemy(u); if (ov && ov.cd) u.cd0 = u.cd = ov.cd;
  if (ov && ov.cd1) u.cd = ov.cd1;
  u.cdInit = u.cd; u.cdLock = rank >= 3 || !!(ov && ov.cd && !ov.cdAuto); // 頭目與關卡指定的 CD 不參與錯開
  if (ov && ov.fix) u.fixCd = true;
  if (ov && ov.name) { u.base = u.name; u.name = ov.name; }
  if (ov && ov.bph) u.bph = ov.bph; // 魔王階段
  if (ov && ov.bwall) u.bwall = ov.bwall; // 魔王護盾
  if (ov && ov.bsk) u.bsk = ov.bsk; // 盤面干擾技能（cardgame-orbs.js 的 SKILLS）
  if (ov && ov.msb) u.msb = JSON.parse(JSON.stringify(ov.msb));
  if (ov && ov.max) u.max = Math.max(u.hp, ov.max); // 公會魔王：血條用全公會共同的總血量
  if (ov && ov.gbo) u.gbo = JSON.parse(JSON.stringify(ov.gbo));
  if (ov && ov.face && /^(assets\/|https:\/\/)[^"'<>\s]+$/.test(ov.face)) u.face = ov.face; // 世界王：用專屬立繪
  return u;
}
function hasPower(name) { return K.BT.foe.skills && K.BT.foe.skills.indexOf(name) >= 0; }
// 1-1 森林入口：各單位獨立倒數，小怪在前，守衛最後受擊。
var MOSS_UNITS = {
  slime:['森林史萊姆','water',1200,180,3,'黏液','mon-slime'],
  spider:['荊棘蜘蛛','wood',1800,260,3,'纏絲','mon-spider'],
  bat:['暗影蝙蝠','dark',1500,320,2,'吸血','mon-dark'],
  guard:['苔石守衛','wood',9000,480,3,'震地','mon-golem-moss']
};
function mossUnit(key, level) {
  var spec = MOSS_UNITS[key], type = key === 'guard' ? 'mini' : key === 'bat' ? 'swift' : 'mob';
  var lv = K.enemyLevel(level == null ? K.BT.opt.lv : level), stats = K.enemyStats(lv, type, diffIdx());
  var u = {key:key,name:spec[0],el:spec[1],lv:lv,archetype:type,hp:stats.hp,max:stats.hp,
    atk:stats.atk,rec:stats.rec,skill:spec[5],art:spec[6],skills:[]};
  K.prepareEnemy(u);
  if (K.BT.opt.cdTier != null) { // 共用怪物 CD 系統（1-1 也依難度）
    var D = msDiff(K.BT.opt.cdTier), r = D.cd.m;
    if (key === 'guard') { u.cd0 = D.boss.cd; u.cd = D.boss.cd1; } else u.cd0 = u.cd = r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1));
    u.fixCd = true;
  }
  u.cdInit = u.cd; u.cdLock = key === 'guard';
  return u;
}
function mossWave(index) {
  var units = K.BT.opt.waves[index].map(function (key) { return mossUnit(key); });
  K.staggerCd(units);
  K.BT.wave = index; K.BT.aim = null;
  K.BT.foe = {units:units,age:0,boss:index===2,skills:[],web:false,stone:false};
  K.BT.foe.hpM = units.reduce(function (n,u) { return n+u.max; },0);
  showMoss(); drawBoard();
}
function mossFace(u) {
  if (ORB_ANIM[u.art]) return orbAnimImg(u.art);
  return /^[a-z]/.test(u.art) ? '<img src="assets/cg/' + u.art + '.png" alt="">' : '<span class="em">' + u.art + '</span>';
}
function showMoss() {
  if (!K.BT.foe.units.length) return; // 技能把整波清光：等換波後再畫
  var f = K.BT.foe, stage = $('cgStage'), current = f.units[0], focus = f.boss ? f.units[f.units.length-1] : current;
  f.name = focus.name; f.el = focus.el;
  f.hp = f.units.reduce(function (a,u) { return a+u.hp; },0);
  f.cd = Math.min.apply(null,f.units.map(function (u) { return u.cd; }));
  stage.classList.add('moss-stage');
  stage.classList.toggle('boss-wave',f.boss);
  stage.querySelector('.bs-bossbar span').textContent = '第 ' + (K.BT.wave+1) + ' 波 / 共 3 波　' + (f.boss ? '苔石守衛' : '森林入口');
  var badge = stage.querySelector('.bs-bossbar .bd');
  if (badge) badge.src = BA_DIR + 'badge-' + focus.el + '.png';
  stage.querySelector('.bs-boss').innerHTML = f.units.map(function (u) {
    var status = u.key === 'guard' ? (f.stone ? '🛡' : '⚡') : {slime:'💧',spider:'🕸',bat:'🩸'}[u.key];
    return foeUnitHtml(u, mossFace(u), status + ' <img alt="' + ELEMENTS[u.el].name + '" src="assets/battle/badge-' + u.el + '.png">' + u.name + ' L' + u.lv);
  }).join('');
  stage.querySelector('.enemy .pt').innerHTML = mossFace(focus);
  stage.querySelector('.enemy .row1 > div:last-child').innerHTML = '<b>' + f.name + ' L' + focus.lv + '</b><span>' + ELEMENTS[f.el].name + '屬性 · 攻擊 ' + focus.atk + ' · 回復 ' + focus.rec + '</span><span>' + (f.boss?'先清小怪 · 火傷 ×1.5':'消 5 顆以上打全體') + '</span>';
  var desc = {slime:'黏液 · 3 顆轉水',spider:'纏絲 · 封木珠 1 回合',bat:'吸血 · 實際傷害 20%，上限 REC ×2'};
  var rows = f.boss ? [['苔石震地 · ' + Math.round(focus.atk * 1.2) + ' 傷害',focus.cd],['召喚荊棘 · 上限 2 隻',4-f.age%4],['石化護盾 · 土珠破盾',5-f.age%5]] :
    f.units.map(function(u){return [desc[u.key],u.cd];});
  stage.querySelector('.enemy .sk').innerHTML = rows.map(function (r) {
    return '<div class="' + (r[1]===1?'urgent':'') + '">' + r[0] + '<b>' + r[1] + ' 回合</b></div>';
  }).join('');
  stage.querySelector('.wave-shield').textContent = (f.web?'木珠封鎖中　':'') + (f.stone?'減傷 50% · 消 3 土解除':f.boss?'消木珠使守衛回復 ' + focus.rec + ' HP':'');
  stage.querySelector('.cond').innerHTML = '<h4>星級條件</h4>' + ['8 回合內通關','生命至少 50%','不使用角色技能'].map(function (t,i) {
    return '<p><i>' + (mossGoals()[i]?'★':'☆') + '</i>' + t + '</p>';
  }).join('');
}
function mossGoals() { return [K.BT.turn<=8, K.BT.hp*2>=K.BT.hpM, !K.BT.usedSkill]; }
function mossIntro() { // 1-1 的登場說明（動畫由 waveIntro 統一播放）
  return K.BT.foe.boss ? '先清小怪，再擊破守衛。消除木珠會讓守衛回血。' : '';
}

function mossTurn() {
  var f = K.BT.foe, damage = 0, events = [];
  f.age++; f.web = false; f.stone = false;
  K.BT.board = K.BT.board.map(function(o){return o==='earth'?ORBS[K.weightedIndex(BCFG.dropW)]:o;});
  K.prepareEnemies();
  f.units.forEach(function(u) { K.foePhase(u); u.cd = Math.max(0, u.cd - 1); });
  f.units.forEach(function(u, i) {
    if (u.cd || K.BT.hp <= 0) return;
    u.cd = u.cd0; events.push(u.skill);
    damage += K.foeStrike(u, i, u.key === 'guard' ? Math.round(u.atk * 1.2) : u.atk);
    if (u.key==='slime') {
      var pool = K.BT.board.map(function(o,i){return o==='water'?-1:i;}).filter(function(i){return i>=0;});
      for (var k=0;k<3 && pool.length;k++) K.BT.board[pool.splice(Math.floor(Math.random()*pool.length),1)[0]]='water';
    }
    if (u.key==='spider') f.web = true;
  });
  if (f.boss && f.age%4===0 && f.units.filter(function(u){return u.key==='spider';}).length<2) {
    var guard = f.units.find(function (u) { return u.key === 'guard'; });
    var summoned = mossUnit('spider', guard ? guard.lv : K.BT.opt.lv);
    K.staggerCd([summoned], f.units.map(function (u) { return u.cd; }));
    f.units.unshift(summoned); f.hpM += summoned.max; events.push('召喚蜘蛛');
  }
  // 第 5、10… 個玩家回合開始時亮盾，土珠只留這一回合。
  if (f.boss && f.age%5===4) {
    f.stone = true; events.push('石化護盾');
    [13,15,16].forEach(function(i){K.BT.board[i]='earth';});
  }
  if (K.BT.hp > 0) K.enemyRecoveryTurn();
  if (damage) Sfx.play('hurt');
  showMoss(); drawBoard();
  $('cgMsg').textContent = events.length ? events.join('、') + (damage?' · −'+fmt(damage)+' HP':'') : '拖曳魔法珠 · ' + moveSeconds() + ' 秒';
}
function mossReward(stars) {
  var o = K.BT.opt, diff = o.diff != null ? o.diff : 1, normal = diff === 1 && !o.practice; // 只有普通難度（非練習）才算新手首通
  var first = normal && !S.prog.mossClear && !(S.prog.forest||[])[0], coins = ttBoost((first?500:200)+stars*100, 'clearCoin');
  var rewards = ['🪙+'+coins+'（含星級 +'+stars*100+'）'];
  A.coin.add(coins);
  if (first) rewards.push('首通 '+giveGift('exp_m',1),giveGift('enh',2));
  else rewards.push('重玩 '+giveGift('exp_s',1));
  if (K.BT.books) rewards.push('小怪 '+giveGift('exp_s',K.BT.books));
  if (normal) S.prog.mossClear = true;
  storyWin(0, 0, {stars:stars,rewards:rewards}, diff, o.practice); // 依難度分開記錄；練習模式不記錄
  save(); endBattle({stars:stars,rewards:rewards});
}
function enterWave(index) {
  if (K.BT.opt.moss) return mossWave(index);
  var units = K.BT.opt.waves[index].map(enemyUnit), first = units[0], cd = first.rank === 2 ? 2 : 3;
  K.staggerCd(units);
  K.BT.wave = index; K.BT.aim = null; // 換波清除鎖定
  K.BT.foe = { name:first.name, el:K.BT.opt.el, cd:cd, cd0:cd, age:0, units:units,
    boss:first.rank >= 3, skills:first.skills };
  if (first.gbo) gboApply(first);
  K.BT.foe.english = hasPower('英文封印');
  K.BT.foe.seal = hasPower('魔法封印') ? 1 : 0;
  K.BT.hazards = {};
  if (hasPower('冰凍')) Object.assign(K.BT.hazards, {8:'ice',21:'ice'});
  if (hasPower('燃燒')) Object.assign(K.BT.hazards, {7:'burn',22:'burn'});
  if (hasPower('鎖定')) Object.assign(K.BT.hazards, {9:'lock',19:'lock'});
  if (hasPower('暗盤')) { for (var dc = 0, tries = 0; dc < 8 && tries < 200; tries++) { var di = Math.floor(Math.random() * 30); if (!K.BT.hazards[di]) { K.BT.hazards[di] = 'dark'; dc++; } } }
  K.BT.foe.dead = hasPower('死限') ? 15 : 0;
  K.OB.enter(index); // 盤面機關（關卡有設定才會啟動）
  showWave(); drawBoard();
}
/* 星辰守護戰的 4 格動畫頭目：有影格的圖檔名放這裡（檔案為 名稱-1.png～名稱-4.png） */
var ORB_ANIM = { 'mon-forest-dragon': 4, 'boss-zod-aries': 4, 'boss-zod-taurus': 4, 'boss-zod-gemini': 4, 'boss-zod-cancer': 4, 'boss-zod-leo': 4, 'boss-zod-virgo': 4, 'boss-zod-libra': 4, 'boss-zod-scorpio': 4, 'boss-zod-sagittarius': 4, 'boss-zod-capricorn': 4, 'boss-zod-aquarius': 4, 'boss-zod-pisces': 4, 'boss-tower-fire': 4, 'boss-tower-water': 4, 'boss-tower-wood': 4, 'boss-tower-light': 4, 'boss-tower-dark': 4, 'mon-golem-moss': 4, 'mon-water-magic': 4, 'mon-mush-king': 4, 'mon-wolfking': 4, 'mon-tree-boss': 4, 'mon-ruin-guard': 4, 'mon-slime': 4, 'mon-slime-big': 4, 'mon-mush': 4, 'mon-mush-poison': 4, 'mon-bee': 4, 'mon-spider': 4, 'mon-wolf': 4, 'mon-dark': 4, 'mon-water-spirit': 4, 'mon-frog': 4, 'mon-vine': 4, 'mon-treant': 4, 'mon-golem': 4, 'mon-knight-forest': 4, 'mon-fire': 4, 'mon-water': 4, 'mon-light': 4, 'mon-wood': 4 }, orbAF = {}, orbAT = {};
function orbAnimImg(base, cls) {
  if (!ORB_ANIM[base]) return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="assets/cg/' + base + '.png" alt="">';
  for (var k = 1; k <= ORB_ANIM[base]; k++) new Image().src = 'assets/cg/' + base + '-' + k + '.png';
  return '<img' + (cls ? ' class="' + cls + '"' : '') + ' data-oanim="' + base + '" src="assets/cg/' + base + '-' + (orbAF[base] || 1) + '.png" alt="">';
}
function orbAnimPlay(base, loops, el) { // el：只播這一張（同波有兩隻一樣的怪時，只有出手的那隻動）
  if (!ORB_ANIM[base] || (el ? el._oat : orbAT[base])) return;
  var seq = [], step = 0;
  for (var l = 0; l < (loops || 1); l++) for (var k = 2; k <= ORB_ANIM[base]; k++) seq.push(k);
  seq.push(1);
  var t = setInterval(function () {
    var fr = seq[step++], on = step < seq.length; if (!el) orbAF[base] = fr;
    (el ? [el] : document.querySelectorAll('img[data-oanim="' + base + '"]')).forEach(function (im) { im.src = 'assets/cg/' + base + '-' + fr + '.png'; im.classList.toggle('anim-cast', on); });
    if (!on) { clearInterval(t); if (el) el._oat = 0; else orbAT[base] = 0; }
  }, 170);
  if (el) el._oat = t; else orbAT[base] = t;
}
function orbAnimIn(node, loops) { if (!node) return; var im = node.matches && node.matches('img[data-oanim]') ? node : node.querySelector('img[data-oanim]'); if (im) orbAnimPlay(im.getAttribute('data-oanim'), loops, im); }
function unitFace(u) {
  var src = WAVE_ART[u.base || u.name];
  if (u.face) { var fb = /^[a-z]/.test(src || '') ? 'assets/cg/' + (ORB_ANIM[src] ? src + '-1' : src) + '.png' : ''; return '<img class="face-art" src="' + u.face + '" alt=""' + (fb ? ' onerror="this.onerror=null;this.src=\'' + fb + '\'"' : '') + '>'; } // 世界王立繪（讀不到就用原本的怪物圖）
  if (ORB_ANIM[src]) return orbAnimImg(src);
  return /^[a-z]/.test(src) ? '<img src="assets/cg/' + src + '.png" alt="">' : '<span class="em">' + src + '</span>';
}
function unitAttack(u) {
  return Math.round(u.atk * (u.msAtkX || 1) * ((u.skills.includes('狂暴') || u.skills.includes('夢海覺醒') || u.skills.includes('未來覺醒') || bossMech(u).some(function (m) { return m.rage; })) && u.hp < u.max*.3 ? 1.5 : 1));
}
function wavePowers() {
  var f = K.BT.foe, labels = {連擊盾:'未滿 3 Combo 減傷 50%',火盾:'火傷減半',冰凍:'冰凍 1 回合',燃燒:'碰火扣 3% HP',鎖定:'答對解鎖',回血:'每 4 回合回復 REC ×2（L10 起每 3 回合）',狂暴:'低於 30% 攻擊 ×1.5',召喚:'半血召喚',英文封印:f.english?'答對破盾':'已破盾',魔法封印:f.seal?'封技 1 回合':'已解封',第二形態:f.phase?'第' + '二三'[f.phase - 1] + '形態':'多階段',第三形態:f.phase === 3 ? '最終形態' : '三階段',
    高防禦:'所受傷害減半',反傷:'反彈 15% 傷害',復活:f.revived?'已復活':'倒下後復活一次',死限:f.dead?'限 ' + f.dead + ' 回合內擊敗':'回合限制',縮時:'轉珠時間 −3 秒',中毒:'每回合隊伍 −5% HP',暗盤:'部分符石被隱藏',屬性盾:f.shieldDown?'屬性盾已解除':'消除' + ELEMENTS[f.el].name + '符石破盾',回復盾:'未消回復珠傷害 ×0.3',燃燒珠:'生命 70% 以上時每 3 回合產生 3 顆燃燒珠（消除每顆扣 2% 生命）',連擊護盾:(f.units && f.units[0] && f.units[0].hp <= f.units[0].max * .7 ? '護盾中：未達 ' + (K.BT.opt.shieldN || 5) + ' Combo 無法造成傷害' : '生命 70% 以下展開 ' + (K.BT.opt.shieldN || 5) + ' Combo 護盾'),
    夢境連結:'生命 70% 以上：受到傷害 −40%，每 3 回合 3 顆珠變水珠',潮汐輪轉:'生命 70%～30%：治癒潮（回復 5%）與幻夢潮（冰凍 3 珠）輪流',夢海覺醒:'生命 30% 以下：攻擊 ×1.5、CD 1、' + (K.BT.opt.shieldN || 5) + ' Combo 護盾',星河傾注:'生命 70% 以上：每 2 回合星霧遮住 5 顆珠',時空逆流:'生命 70% 以下：轉珠時間 −2 秒；70%～30% 每 3 回合回復 8% 生命',未來覺醒:'生命 30% 以下：攻擊 ×1.5、CD 1、' + (K.BT.opt.shieldN || 5) + ' Combo 護盾',噬能:'消除' + ELEMENTS[f.el].name + '符石回復 REC ×1，每回合一次'};
  return Array.from(new Set(f.units.flatMap(function(u){return u.skills;}))).map(function (k) { var m = ISLE_MECH[k]; return labels[k] || (m ? '生命 ' + ISLE_PH_NAME[m.ph] + '：' + m.d.replace('{s}', K.BT.opt.shieldN || 5) : undefined); }).concat(f.units.map(msDesc), f.units.map(gboDesc)).filter(Boolean).join(' · ');
}
function showWave() {
  if (K.BT.opt.moss) return showMoss();
  var f = K.BT.foe, wave = 'Wave ' + (K.BT.wave+1) + '/' + K.BT.opt.waves.length;
  var first = f.units[0], name = f.boss ? RANKS[first.rank][0] + ' ' + first.name : (K.BT.opt.squad || '敵方小隊') + ' ×' + f.units.length;
  f.hp = 0; f.hpM = 0; f.damage = 0;
  f.units.forEach(function (u) { f.hp += u.hp; f.hpM += u.max; f.damage += unitAttack(u); });
  var stage = $('cgStage');
  stage.classList.toggle('boss-wave',f.boss);
  stage.querySelector('.bs-bossbar span').textContent = wave + '　' + name;
  stage.querySelector('.bs-boss').innerHTML = f.units.map(function (u) {
    return foeUnitHtml(u, unitFace(u), (u.rank < 3 ? RANKS[u.rank][0] : '') + u.name + ' L' + u.lv);
  }).join('');
  stage.querySelector('.enemy .pt').innerHTML = unitFace(first);
  stage.querySelector('.enemy .row1 b').textContent = name + ' L' + first.lv;
  stage.querySelector('.enemy .row1 > div:last-child > span:last-child').textContent = '類型：' + RANKS[first.rank][0];
  stage.querySelector('.enemy .sk div').innerHTML = '<b>獨立普攻與回復</b><small>每隻敵人獨立計算等級、攻擊倒數及治療倒數</small>';
  stage.querySelector('.wave-shield').textContent = wavePowers();
  stage.querySelector('.cond').innerHTML = K.BT.opt.guide ? '<h4>破解方法</h4>' + K.BT.opt.guide.map(function (t) { return '<p><i>◆</i>' + esc(t) + '</p>'; }).join('') : K.BT.opt.wb ? '<h4>' + (K.BT.opt.wb.title || '世界王討伐') + '</h4><p><i>⚔</i>' + K.BT.opt.wb.turns + ' 回合內造成最多傷害</p><p><i>⚔</i>隊伍倒下或回合用完都會結算傷害</p><p><i>⚔</i>不能使用復活道具</p>' : K.BT.opt.goals ? '<h4>三星條件</h4>' + isleGoalTxt(K.BT.opt.goals).map(function (t) { return '<p><i>★</i>' + t + '</p>'; }).join('') :
    '<h4>關卡條件</h4><p><i>★</i>擊敗最終頭目</p><p><i>★</i>答對 1 題英文' + (K.BT.answers ? ' ✓' : '') + '</p><p><i>★</i>12 回合內或 3 Combo</p>';
}
function syncFoeHp() { var f = K.BT.foe; if (!f.units) return; f.units = f.units.filter(function (u) { return u.hp > 0; }); f.hp = f.units.reduce(function (n, u) { return n + u.hp; }, 0); }
function hurtFoe(u, amount) { // 一隻敵人受到一次傷害：回傳實際扣掉的生命；處理變身、復活、擊破。擊破後 u.hp 為 0，由 syncFoeHp 移出隊伍
  if (u.obSh) amount = K.OB.soak(u, amount); // 魔法護盾先吸收
  if (u.bph) amount = K.OB.phaseCap(u, amount); // 多階段魔王：先停在下一階段的門檻
  var f = K.BT.foe, sk = u.skills || [], dealt = Math.max(0, Math.min(u.hp, Math.round(amount)));
  if (!dealt) return 0;
  u.hp -= dealt; if (u.hp > 0) return dealt;
  if (sk.includes('第二形態') && !f.phase) {
    f.phase = 2; u.hp = u.max; u.atk = Math.round(u.atk*1.25); u.base = u.base || u.name;
    u.name = u.name.replace(/・覺醒$/, '') + '・覺醒'; $('cgMsg').textContent = u.name + ' · 第二形態';
    twShift(f);
    if (sk.includes('第三形態')) { // 三型態魔王：二階追加冰凍與技能封鎖
      f.skills = f.skills.concat(['冰凍', '魔法封印'].filter(function (k) { return f.skills.indexOf(k) < 0; }));
      f.seal = Math.max(f.seal, 1);
    }
    Sfx.play('magic-circle'); return dealt;
  }
  if (sk.includes('第三形態') && f.phase === 2) {
    f.phase = 3; u.hp = u.max; u.atk = Math.round(u.atk * 1.4); u.base = u.name;
    u.name = u.name.replace(/・(覺醒|混沌)$/, '') + '・混沌'; $('cgMsg').textContent = u.name + ' · 最終形態！10 回合內擊敗！';
    if (!f.skills.includes('死限')) f.skills = f.skills.concat('死限');
    if (!f.skills.includes('狂暴')) f.skills = f.skills.concat('狂暴');
    f.dead = 10; twShift(f);
    Sfx.play('magic-circle'); return dealt;
  }
  if (sk.includes('復活') && !u.revived) {
    u.revived = true; u.hp = Math.ceil(u.max * .3);
    $('cgMsg').textContent = u.name + ' 復活了！'; Sfx.play('magic-circle');
    return dealt;
  }
  var node = K.foeNode(u); if (K.BT.aim === u.id) K.BT.aim = null;
  if (K.BT.opt.moss) { if (u.key !== 'guard' && K.BT.books < 3) { K.BT.books++; if (node) node.classList.add('book-drop'); } } // 1-1 另有小怪獎勵
  else if (K.BT.opt.waves) rollLoot(u);
  if (f.units) foeVanish(node);
  return dealt;
}
function damageWave(amount, aoe) { // 主動技能的直接傷害：單體打鎖定的敵人，全體打每一隻
  var killed = false;
  (aoe ? livingFoes() : [pickFoe()]).forEach(function (u) {
    if (!u) return; var node = K.foeNode(u), pos = foeHitPos(node), n = hurtFoe(u, amount);
    dmgFloat(pos, n, '', 1); hitFlash(node); if (u.hp <= 0) killed = true;
  });
  syncFoeHp(); return killed;
}
/* ---------- 鎖定目標 ----------
   單體攻擊（一組 3～4 顆）優先打鎖定的敵人；沒有鎖定、或鎖定的敵人倒下時，改打 CD 最短的，CD 一樣就打剩餘生命最少的。 */
function livingFoes() { return K.enemies().filter(function (u) { return u.hp > 0; }); }
function pickFoe() {
  var L = livingFoes(), a = L.filter(function (u) { return u.id === K.BT.aim; })[0];
  return a || L.sort(function (x, y) { return x.cd - y.cd || x.hp - y.hp; })[0] || null;
}
CG.aim = function (id) { // 點敵人：鎖定／再點一次解除。只有操作階段可以換目標
  if (!K.BT || K.BT.phase !== 'input' || K.BT.paused || K.BT.casting || K.BT.settled) return;
  var u = livingFoes().filter(function (x) { return x.id === id; })[0]; if (!u) return;
  K.BT.aim = K.BT.aim === id ? null : id; Sfx.play(K.BT.aim ? 'aim' : 'aim-off'); paintAim();
};
function paintAim() {
  document.querySelectorAll('#cgStage .wave-unit').forEach(function (n) { var on = !!K.BT.aim && n.dataset.id === K.BT.aim; n.classList.toggle('aimed', on); n.setAttribute('aria-pressed', on); });
}
function foeUnitHtml(u, face, label) {
  return '<div class="wave-unit r' + (u.key === 'guard' ? 3 : u.rank || 0) + (K.BT.aim === u.id ? ' aimed' : '') + '" data-id="' + u.id + '" role="button" tabindex="0" aria-pressed="' + (K.BT.aim === u.id) + '" aria-label="鎖定' + esc(u.name) + '">' + face +
    '<small>' + label + '</small><div class="moss-hp"><i style="width:' + 100 * u.hp / u.max + '%"></i><b>' + fmt(u.hp) + ' / ' + fmt(u.max) + '</b></div><span class="aim-mark" aria-hidden="true"><b>鎖定</b></span></div>';
}
function paintFoeHp() { // 只更新血條，不重畫敵人（動畫不會中斷）
  if (!K.BT.foe.units) return;
  document.querySelectorAll('#cgStage .wave-unit').forEach(function (n) {
    var u = K.BT.foe.units.filter(function (x) { return x.id === n.dataset.id; })[0], hp = u ? u.hp : 0, bar = n.querySelector('.moss-hp'); if (!bar) return;
    bar.firstChild.style.width = (u ? 100 * hp / u.max : 0) + '%'; bar.lastChild.textContent = u ? fmt(hp) + ' / ' + fmt(u.max) : '0'; K.OB.paintFoe(n, u);
  });
}
function enemyEffects() {
  var f = K.BT.foe; f.age++; f.seal = Math.max(0,f.seal-1);
  if (hasPower('冰凍')) { // 每回合重新凍結 2 顆隨機符石
    Object.keys(K.BT.hazards).forEach(function (k) { if (K.BT.hazards[k] === 'ice') delete K.BT.hazards[k]; });
    for (var ic = 0, it = 0; ic < 2 && it < 100; it++) { var ii = Math.floor(Math.random() * 30); if (!K.BT.hazards[ii]) { K.BT.hazards[ii] = 'ice'; ic++; } }
  }
  if (hasPower('中毒')) { var pn = K.hitParty(Math.ceil(K.BT.hpM * .05)); if (pn) { updBars(); Sfx.play('hurt'); } }
  if (f.dead > 0 && --f.dead <= 0) { K.BT.doomed = true; }
  if (hasPower('燃燒珠') || hasPower('連擊護盾') || hasPower('夢境連結') || hasPower('星河傾注')) { // 星域守護魔王：第一階段每 3 回合產生 3 顆燃燒珠；第三階段攻擊 CD 縮為 1 回合
    var gu = f.units[0], gr = gu ? gu.hp / gu.max : 0;
    if (gu && hasPower('夢境連結')) { // 雙魚座：夢境連結（轉水珠）→ 潮汐輪轉（治癒潮／幻夢潮）→ 夢海覺醒
      (f.iceT || []).forEach(function (k) { if (K.BT.hazards[k] === 'ice') delete K.BT.hazards[k]; }); f.iceT = [];
      if (gr > .7 && f.age % 3 === 0) {
        var wc = K.BT.board.map(function (o, k) { return o && o !== 'water' && o !== 'heal' ? k : -1; }).filter(function (k) { return k >= 0; });
        for (var wn = 0; wn < 3 && wc.length; wn++) K.BT.board[wc.splice(Math.floor(Math.random() * wc.length), 1)[0]] = 'water';
        f.note = '夢境連結：3 顆珠變成水珠';
      } else if (gr > .3 && gr <= .7) {
        f.tide = !f.tide;
        if (f.tide) { var hh = K.enemyHeal(gu, gu.max * .05); f.note = '治癒潮：回復 ' + fmt(hh) + ' 生命'; }
        else { for (var ic2 = 0, it2 = 0; ic2 < 3 && it2 < 200; it2++) { var ii2 = Math.floor(Math.random() * 30); if (!K.BT.hazards[ii2]) { K.BT.hazards[ii2] = 'ice'; f.iceT.push(ii2); ic2++; } } f.note = '幻夢潮：冰凍 3 顆珠'; }
      }
    }
    if (gu && hasPower('星河傾注')) { // 水瓶座：星河傾注（星霧遮珠）→ 時空逆流（縮時＋時間回溯）→ 未來覺醒
      (f.darkT || []).forEach(function (k) { if (K.BT.hazards[k] === 'dark') delete K.BT.hazards[k]; }); f.darkT = [];
      if (gr > .7 && f.age % 2 === 0) { for (var dn = 0, dt = 0; dn < 5 && dt < 200; dt++) { var dk = Math.floor(Math.random() * 30); if (!K.BT.hazards[dk]) { K.BT.hazards[dk] = 'dark'; f.darkT.push(dk); dn++; } } f.note = '星河傾注：星霧遮住 5 顆珠'; }
      else if (gr > .3 && gr <= .7 && f.age % 3 === 0) { var th = K.enemyHeal(gu, gu.max * .08); f.note = '時間回溯：回復 ' + fmt(th) + ' 生命'; }
    }
    if (gu && hasPower('燃燒珠') && gr > .7 && f.age % 3 === 0) { for (var bc = 0, bt = 0; bc < 3 && bt < 200; bt++) { var bi = Math.floor(Math.random() * 30); if (!K.BT.hazards[bi]) { K.BT.hazards[bi] = 'burn'; bc++; } } }
    if (gu && gr < .3 && (hasPower('狂暴') || hasPower('夢海覺醒') || hasPower('未來覺醒'))) { gu.cd0 = 1; gu.cd = Math.min(gu.cd, 1); }
  }
  var mu = f.units && f.units[0];
  if (bossMech(mu).length) { // 星座守護魔王（共用機制表 ISLE_MECH）
    (f.mT || []).forEach(function (k) { if (['ice', 'lock', 'dark', 'burn'].includes(K.BT.hazards[k])) delete K.BT.hazards[k]; }); f.mT = [];
    var notes = [];
    mechActive(mu).forEach(function (m) {
      if (m.poison) { var pd = K.hitParty(Math.ceil(K.BT.hpM * m.poison)); if (pd) { updBars(); Sfx.play('hurt'); } }
      if (m.rage) { mu.cd0 = 1; mu.cd = Math.min(mu.cd, 1); }
      if (m.every && f.age % m.every !== 0) return;
      if (m.conv) { var cv = K.BT.board.map(function (o, k) { return o && o !== m.conv[0] && o !== 'heal' ? k : -1; }).filter(function (k) { return k >= 0; }); for (var cn = 0; cn < m.conv[1] && cv.length; cn++) K.BT.board[cv.splice(Math.floor(Math.random() * cv.length), 1)[0]] = m.conv[0]; }
      if (m.haz) { for (var hn = 0, ht = 0; hn < m.haz[1] && ht < 200; ht++) { var hk = Math.floor(Math.random() * 30); if (!K.BT.hazards[hk]) { K.BT.hazards[hk] = m.haz[0]; f.mT.push(hk); hn++; } } }
      if (m.heal) K.enemyHeal(mu, mu.max * m.heal);
      if (m.n) notes.push(m.n);
    });
    if (notes.length) f.note = notes.join('；');
  }
  msTick(f); gboTick(f);
  if (hasPower('召喚') && !f.summoned && f.units[0].hp <= f.units[0].max/2) {
    f.summoned = true;
    var pool = K.BT.opt.waves ? K.BT.opt.waves[K.BT.wave].map(function (w) { return w[0]; }) : ['樹精'];
    var su = enemyUnit([rnd(pool), 1, ['狂暴'], f.units[0].lv]); su.fresh = true;
    K.staggerCd([su], f.units.map(function (u) { return u.cd; })); f.units.push(su);
  }
  showWave(); drawBoard();
}
function bossIntro() { // 頭目登場說明（動畫由 waveIntro 統一播放）
  return ELEMENTS[K.BT.foe.el].name + '屬性　' + wavePowers();
}
function canMoveOrb(i) { return (!K.BT.hazards || !['ice','lock'].includes(K.BT.hazards[i])) && !K.OB.fixed(i); }
function touchOrb(i) {
  if (!K.BT.hazards || K.BT.hazards[i] !== 'burn' || hasPower('燃燒珠') || hasPower('烈日灼燒') || hasPower('流星箭雨')) return; // 燃燒珠改在消除時才灼傷
  delete K.BT.hazards[i]; K.hitParty(Math.ceil(K.BT.hpM*.03));
  Sfx.play('hurt'); updBars();
}
/*@end1*/
/*@body2*/
function msShieldOn(u) { var m = u.msb; return m.sh > 0 && (m.d < 4 || m.ph >= 2); } // 地獄級從第二階段（70% 以下）開始有護盾
function msCut(u) { var m = u.msb; return (m.guard > 0 ? .5 : 1) * (!m.lite && m.d >= 4 && m.ph >= 2 && MS_TRAIT[m.el][1] === 'cut' ? MS_TRAIT[m.el][2] : 1); }
function msHaz(type, n, t) { // 在空格放異常珠，t 回合後消失
  var f = K.BT.foe; f.msHz = f.msHz || [];
  for (var c = 0, tries = 0; c < n && tries < 300; tries++) { var k = Math.floor(Math.random() * 30); if (!K.BT.hazards[k]) { K.BT.hazards[k] = type; f.msHz.push([k, type, t]); c++; } }
}
function msConv(u, n) { // 中級：攻擊後把 n 顆符石轉成自己的屬性珠
  var el = u.msb.el, cv = K.BT.board.map(function (o, k) { return o && o !== el && o !== 'heal' ? k : -1; }).filter(function (k) { return k >= 0; });
  for (var c = 0; c < n && cv.length; c++) K.BT.board[cv.splice(Math.floor(Math.random() * cv.length), 1)[0]] = el;
  drawBoard(); return u.name + '把 ' + n + ' 顆符石變成' + ELEMENTS[el].name + '珠';
}
function msCast(u, i) {
  var m = u.msb, sk = m.sk === 'smash' ? ['毀滅重擊', 'hit', 2.5] : MS_ESK[m.sk], dmg = 0;
  msAlert(u.name + '・' + sk[0]); Sfx.foe(u, i, sk[1] === 'guard' ? 'guard' : 'skill');
  if (sk[1] === 'hit') dmg = K.foeStrike(u, i, Math.round(unitAttack(u) * sk[2]));
  else if (sk[1] === 'heal') K.enemyHeal(u, u.max * sk[2]);
  else if (sk[1] === 'guard') m.guard = sk[3];
  else msHaz(sk[1], sk[2], sk[3]);
  drawBoard();
  return { dmg: dmg, n: u.name + '發動「' + sk[0] + '」' };
}
function msTrait(u) {
  var t = MS_TRAIT[u.msb.el];
  if (t[1] === 'heal') K.enemyHeal(u, u.max * t[2]); else if (t[1] !== 'cut') msHaz(t[1], t[2], 1);
  return t[0];
}
function msTick(f) {
  (f.msHz || []).forEach(function (h) { if (--h[2] <= 0 && K.BT.hazards[h[0]] === h[1]) delete K.BT.hazards[h[0]]; });
  f.msHz = (f.msHz || []).filter(function (h) { return h[2] > 0; });
  (f.units || []).forEach(function (u) {
    var m = u.msb; if (!m || u.hp <= 0) return;
    if (m.guard > 0) m.guard--;
    if (m.lite) return;
    var g = u.hp / u.max, ph = m.d >= 4 ? (g <= .2 ? 4 : g <= .4 ? 3 : g <= .7 ? 2 : 1) : m.rh && g <= m.rh / 100 ? 2 : 1;
    var jumped = m.ph < ph;
    while (m.ph < ph) { // 階段只會往前，不會因回血退回；狂暴只觸發一次，倍率不疊加
      m.ph++;
      var cd = u.cd0, note;
      if (m.d >= 4) {
        if (m.ph === 2) { cd = Math.max(1, m.cd - 1); note = msTrait(u) + '・' + m.sh + ' Combo 護盾'; }
        if (m.ph === 3) { u.msAtkX = 1.5; note = '龍帝怒吼・攻擊 ×1.5'; }
        if (m.ph === 4) { cd = m.rcd; u.msAtkX = 1.8; note = '毀滅狂暴・攻擊 ×1.8・CD ' + m.rcd; Sfx.rage(); }
      } else { cd = m.rcd; u.msAtkX = 1.5; note = '狂暴・攻擊 ×1.5・CD ' + m.rcd; Sfx.rage(); }
      if (cd < u.cd0) { u.cd0 = cd; u.cd = Math.min(u.cd, cd); }
      msAlert(u.name + '・' + note); f.note = note;
    }
    if (!jumped && m.d >= 4 && m.ph >= 2 && f.age % 3 === 0) f.note = msTrait(u); // 切換階段那回合已放過特性，不重複
  });
}
function msAlert(txt) { // 階段切換／技能的警告字幕
  var st = $('cgStage'); if (!st) return;
  var a = document.createElement('div'); a.className = 'ms-alert'; a.textContent = '⚠ ' + txt; st.appendChild(a);
  stageShake(6); setTimeout(function () { a.remove(); }, 1800);
}
function msWarn(panel) { // 下回合會攻擊或技能蓄力中的怪物警告
  var w = panel.querySelector('.ms-warn'), live = K.enemies().filter(function (u) { return u.hp > 0; }), txt = '';
  var ch = live.filter(function (u) { return u.msb && u.msb.scd0 && u.msb.scd === 1; })[0], soon = live.filter(function (u) { return u.cd === 1; });
  if (ch) txt = '⚠ ' + ch.name + '正在蓄力「' + (ch.msb.sk === 'smash' ? '毀滅重擊（攻擊 ×2.5）' : MS_ESK[ch.msb.sk][0]) + '」';
  else if (soon.length && live.length > 1) txt = '⚠ ' + soon.sort(function (a, b) { return unitAttack(b) - unitAttack(a); })[0].name + '即將發動攻擊，建議優先擊倒！';
  if (!txt) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement('div'); w.className = 'ms-warn'; panel.appendChild(w); }
  w.textContent = txt;
}
function msDesc(u) { // BOSS 登場與敵人面板上的機制說明
  var m = u && u.msb; if (!m) return '';
  var a = ['攻擊 CD ' + m.cd];
  if (m.conv) a.push('攻擊後把 ' + m.conv + ' 顆符石變成' + ELEMENTS[m.el].name + '珠');
  if (m.sh) a.push(m.sh + ' Combo 護盾' + (m.d >= 4 ? '（70% 以下）' : ''));
  if (m.sk) a.push((m.sk === 'smash' ? '毀滅重擊：蓄力後攻擊 ×2.5' : MS_ESK[m.sk][0] + '：' + MS_ESK[m.sk][4]) + '（技能 CD ' + m.scd0 + '）');
  if (m.lite) return a.join('・');
  if (m.d >= 4) a.push('70% ' + MS_TRAIT[m.el][0] + '・40% 攻擊 ×1.5・20% 攻擊 ×1.8、CD ' + m.rcd);
  else if (m.rh) a.push('生命 ' + m.rh + '% 以下狂暴：攻擊 ×1.5、CD ' + m.rcd);
  return a.join('・');
}
/*@end2*/
/*@body3*/
/* 戰鬥速度：1/2/3 倍速、4=簡易（只有光束＋數字）、0=關閉動畫（直接顯示結果） */
var BSPD_LABEL = { 1: '×1', 2: '×2', 3: '×3', 4: '簡易', 0: '關閉' };
var BSPD_CYCLE = [1, 2, 3, 4, 0];
function bSpd() { var v = Sfx.get('bspd'); return v == null ? 1 : +v; }
function bMs(ms) { var s = bSpd(); return s === 0 ? 40 : s === 4 ? Math.max(30, ms * .45) : Math.max(40, ms / s); }
CG.battleSpeed = function () {
  var nx = BSPD_CYCLE[(BSPD_CYCLE.indexOf(bSpd()) + 1) % BSPD_CYCLE.length];
  Sfx.set('bspd', nx);
  var btn = $('cgSpd'); if (btn) btn.textContent = BSPD_LABEL[nx];
  if (K.BT) $('cgMsg').textContent = '動畫速度：' + BSPD_LABEL[nx];
};
function centerOf(node) { var r = node && node.getBoundingClientRect ? node.getBoundingClientRect() : null; return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }
function stageScale() { return Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1; }
function foeHitPos(node) { var r = node && node.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height * .3 } : null; } // 數字從敵人上半身往上飄，不蓋到血條和 CD
function dmgFloat(pos, dmg, el, m) { // dmg：實際扣掉的生命；m：屬性倍率
  if (!pos) return;
  var f = document.createElement('div'), k = Math.max(.5, stageScale());
  f.className = 'cg-float atk-num' + (el ? ' el-' + el : '') + (dmg > 0 && m > 1 ? ' weak' : dmg > 0 && m < 1 ? ' resist' : '');
  f.innerHTML = dmg > 0 ? (m > 1 ? '<small>弱點！</small>' : m < 1 ? '<small>抵抗</small>' : '') + '−' + fmt(Math.round(dmg)) : '抵擋';
  f.style.fontSize = Math.round((m > 1 ? 36 : m < 1 ? 27 : 32) * k) + 'px';
  f.style.left = (pos.x + (Math.random() * 24 - 12) * k) + 'px';
  f.style.top = (pos.y - Math.random() * 24 * k) + 'px';
  document.body.appendChild(f); setTimeout(function () { f.remove(); }, 950);
}
function fxCalm() { return bSpd() === 0 || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
function hitFlash(t) { // 敵人被打中：閃白光
  if (!K.BT || !t || fxCalm() || !t.animate) return;
  t.animate([{ filter: 'brightness(2.6) saturate(.3)' }, { filter: 'none' }], { duration: 220, easing: 'ease-out' });
}
function foeHitFx(t, el, aoe) { // 命中光圈：單體集中一點，全體是同時展開的大光環
  if (!t || fxCalm()) return;
  var d = document.createElement('i'); d.className = 'foe-hit el-' + el + (aoe ? ' aoe' : ''); t.appendChild(d); setTimeout(function () { d.remove(); }, 520);
}
function stageShake(power) { // 大傷害：整個戰鬥畫面震動（用 translate，不影響 fitStage 的縮放 transform）
  var st = $('cgStage'); if (!st || fxCalm() || !st.animate) return;
  var p = power || 8;
  st.animate([{ translate: '0 0' }, { translate: -p + 'px ' + p / 2 + 'px' }, { translate: p * .8 + 'px ' + -p * .6 + 'px' }, { translate: -p / 2 + 'px ' + p / 3 + 'px' }, { translate: '0 0' }], { duration: 340, easing: 'ease-out' });
}
function orbSrc(o) { var g = 'gem-' + (o === 'heal' ? 'heart' : o) + '.png'; return BA.bad[g] ? 'assets/cg/orb-' + o + '.png' : BA_DIR + g; } // 還沒預載完也直接用正式寶石圖，讀取失敗才用舊圖
function festCast(i, d, list, before) {
  var card = $('cgTeam') && $('cgTeam').children[i];
  if (fxCalm()) return orbConvFx(list);
  if (card) { card.classList.add('casting', 'elc-' + d.el); setTimeout(function () { card.classList.remove('casting', 'elc-' + d.el); }, 1400); }
  var st = $('cgStage'), ov = document.createElement('div');
  ov.className = 'ny-cast'; ov.style.setProperty('--ec', ELEMENTS[d.el].color);
  var fw = ''; for (var k = 0; k < 7; k++) fw += '<i class="fw" style="--x:' + (8 + Math.random() * 84) + '%;--y:' + (6 + Math.random() * 46) + '%;--d:' + (k * 110) + 'ms"></i>';
  ov.innerHTML = fw + '<img src="' + d.art + '" alt=""><b>' + esc(d.skill.name) + '</b>';
  if (st) st.appendChild(ov);
  setTimeout(function () { ov.remove(); }, 1900);
  // 盤面先顯示原本的珠，再一顆一顆翻成新屬性
  K.BT.casting = true;
  list.forEach(function (idx) { var o = document.querySelector('#cgBoard .cg-orb[data-i="' + idx + '"] img'); if (o) o.src = orbSrc(before[idx]); });
  list.forEach(function (idx, k) {
    setTimeout(function () {
      if (!K.BT) return;
      var n = document.querySelector('#cgBoard .cg-orb[data-i="' + idx + '"]'); if (!n) return;
      var im = n.querySelector('img'); if (im) im.src = orbSrc(K.BT.board[idx]);
      n.classList.add('conv'); setTimeout(function () { n.classList.remove('conv'); }, 800);
    }, 900 + k * 45);
  });
  setTimeout(function () { if (K.BT) K.BT.casting = false; }, 900 + list.length * 45 + 200);
}
function orbConvFx(list) { // 技能轉珠：被轉換的珠子翻轉並發出屬性光
  if (!list || !list.length || fxCalm()) return;
  list.forEach(function (i, k) {
    var o = document.querySelector('#cgBoard .cg-orb[data-i="' + i + '"]'); if (!o) return;
    o.style.animationDelay = (k * 35) + 'ms'; o.classList.add('conv');
    setTimeout(function () { o.classList.remove('conv'); o.style.animationDelay = ''; }, 900 + k * 35);
  });
}
function moveSeconds() {
  var s = (K.BT.opt.moveT || BCFG.diffTime[diffIdx()] || 8) + (K.live(0) && curRar(K.BT.members[0]) === 'SSR' && !cardDef(K.BT.members[0].cid).fest ? 1 : 0) + (K.live(0) ? K.BT.leadTime || 0 : 0) + (K.BT.bond ? K.BT.bond.time : 0) + K.BT.timeBonus + (K.BT.quizTime || 0) + (K.BT.opt.practice ? 5 : 0);
  if (K.BT.tt && K.BT.tt.time) s += K.BT.tt.time; // 稱號：轉珠時間
  if (K.BT.foe && hasPower('縮時')) s -= 3;
  if (K.BT.foe && K.BT.foe.units) mechVal('time').forEach(function (t) { s -= t; }); // 星座守護魔王縮短轉珠時間
  if (K.BT.foe && hasPower('時空逆流') && K.BT.foe.units[0] && K.BT.foe.units[0].hp <= K.BT.foe.units[0].max * .7) s -= 2; // 水瓶座魔王第二階段起
  s -= K.OB.timeCut(); // 怪物技能：縮短轉珠時間
  return Math.max(3, s);
}
function showCombo(n, extra, study) {
  var label = n ? n + ' Combo · ×' + COMBO_MULT(n).toFixed(2) + '<small>' + K.GRADES[Math.min(n,10)] + '</small>' : '';
  if (extra || study) label += '<small>' + (extra ? '天降 +' + extra : '') + (study ? ' 答題 +' + study : '') + '</small>';
  var box = $('cgCombo'); box.innerHTML = label;
  box.classList.toggle('c5', n >= 5); box.classList.toggle('c8', n >= 8);
  if (n && !fxCalm()) { box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); } // 每多 1 Combo 跳一下
}
var QUIZ = CGD.QUIZ;
var TIPS = ['消除 3 顆以上相同顏色的魔法珠，來發動隊伍的攻擊吧！', '連續消除可以累積 Combo，傷害會越來越高！', '屬性相剋：火剋木、木剋水、水剋火，光暗互剋。', '答對英文挑戰可以回復生命並縮短技能冷卻！', '頭像上的數字是攻擊 CD：變成金色「攻」才會攻擊喔！', '點一下敵人就能鎖定！連 3～4 顆會優先打牠，連成 5 顆以上打全部敵人。'];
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
  if (K.BT) K.BT.last=performance.now(); // 切到別的分頁時音樂怎麼處理，由 AM 決定
});
/*@end3*/
/*@body4*/
/* ---------- 波次轉場 ----------
   怪物全滅 → 星光消散 → WAVE CLEAR → WAVE X/Y＋下一波怪物 → 新怪物登場。
   轉場期間 BT.moving 與 BT.transition 都是 true：轉珠、技能、答題、自動戰鬥都會被擋下，怪物也不倒數；暫停時計時一起停。 */
var WAVE_MS = { clear: 700, mob: 1300, elite: 1500, boss: 2300, enter: 600 }; // 普通共 2 秒、菁英 2.2 秒、BOSS 3 秒
var WAVE_MS_CALM = { clear: 400, mob: 700, elite: 700, boss: 1200, enter: 0 };  // 減少動態效果／關閉動畫：只顯示文字
function waveCalm() { return fxCalm() || !!Sfx.get('calm'); }
function fxLow() { return (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4; } // 低效能裝置：減少星光數量
function waveKind(specs) {
  var rank = Math.max.apply(null, specs.map(function (x) { return Array.isArray(x) ? +x[1] || 0 : x === 'guard' ? 3 : 0; }));
  return rank >= 3 ? 'boss' : rank === 2 ? 'elite' : 'mob';
}
function waveNames() {
  var n = {}; K.BT.foe.units.forEach(function (u) { n[u.name] = (n[u.name] || 0) + 1; });
  return Object.keys(n).map(function (k) { return esc(k) + (n[k] > 1 ? ' ×' + n[k] : ''); }).join('、');
}
function starBurst(node) { // 在怪物的位置灑星光
  var st = $('cgStage'); if (!st || !node || waveCalm()) return;
  var a = node.getBoundingClientRect(), b = st.getBoundingClientRect(), k = b.width / 1920 || 1, n = fxLow() ? 5 : 10;
  var box = document.createElement('div'), h = '';
  box.className = 'star-burst';
  box.style.left = (a.left + a.width / 2 - b.left) / k + 'px'; box.style.top = (a.top + a.height * .42 - b.top) / k + 'px';
  for (var i = 0; i < n; i++) {
    var g = i / n * 6.28 + Math.random() * .5, d = 70 + Math.random() * 70;
    h += '<i style="--x:' + Math.round(Math.cos(g) * d) + 'px;--y:' + Math.round(Math.sin(g) * d - 30) + 'px;animation-delay:' + i % 3 * 50 + 'ms"></i>';
  }
  box.innerHTML = h; st.appendChild(box); setTimeout(function () { box.remove(); }, 950);
}
function foeVanish(node) { if (node) { node.classList.add('vanish'); starBurst(node); } }
async function waveHold(battle, ms) { // 等待 ms（暫停時不計時）；戰鬥已結束就回傳 false
  var last = performance.now();
  while (ms > 0 || battle.paused) {
    await sleep(Math.max(16, Math.min(50, ms)));
    if (K.BT !== battle) return false;
    var now = performance.now(); if (!battle.paused) ms -= now - last; last = now;
  }
  return K.BT === battle;
}
function waveVeil(kind) {
  var ov = document.createElement('div');
  ov.className = 'wave-trans k-' + kind + (waveCalm() ? ' calm' : '') + (fxLow() ? ' low' : '');
  ov.setAttribute('role', 'status');
  $('cgStage').appendChild(ov); return ov;
}
function waveReveal(delay) { // 新怪物登場（每一波只由這裡播一次）；delay：影格動畫延後播放，等圖片載入
  var st = $('cgStage'), battle = K.BT;
  st.classList.remove('wave-hold');
  if (!waveCalm()) {
    st.classList.add('wave-enter');
    st.querySelectorAll('.wave-unit').forEach(starBurst);
    setTimeout(function () { st.classList.remove('wave-enter'); }, 900);
  }
  setTimeout(function () { if (K.BT === battle) st.querySelectorAll('.bs-boss img[data-oanim]').forEach(function (im) { orbAnimIn(im); }); }, delay || 0);
}
async function waveIntro(battle, kind, ov) { // WAVE X/Y 字幕與登場，結束後移除字幕
  var T = waveCalm() ? WAVE_MS_CALM : WAVE_MS, note = battle.opt.moss ? mossIntro() : kind === 'boss' ? bossIntro() : '';
  $('cgStage').classList.add('wave-hold');
  ov.innerHTML = '<div class="wt-box">' + (kind === 'boss' ? '<em>⚠ BOSS WARNING ⚠</em>' : kind === 'elite' ? '<em>菁英來襲</em>' : '') +
    '<b>WAVE ' + (battle.wave + 1) + '/' + battle.opt.waves.length + '</b><strong>' + waveNames() + '</strong>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</div>';
  window.AM.fx('wave-next'); setTimeout(function () { if (K.BT === battle) window.AM.fx('foe-' + kind); }, 350);
  if (!await waveHold(battle, T[kind] - T.enter)) return false;
  ov.classList.add('out'); waveReveal();
  if (T.enter && !await waveHold(battle, T.enter)) return false;
  ov.remove(); return true;
}
async function nextWave(battle) {
  if (K.BT !== battle || battle.transition || battle.settled) return false; // 防止重複觸發
  battle.transition=true; K.setPhase('wave', battle); clearTimeout(battle.autoTimer);
  if (!battle.opt.waves || battle.wave+1===battle.opt.waves.length) { K.setPhase('over', battle); win(); return false; }
  var kind = waveKind(battle.opt.waves[battle.wave+1]), ov = waveVeil(kind);
  ov.innerHTML = '<div class="wt-box clear"><b>WAVE CLEAR</b></div>';
  $('cgMsg').textContent = ''; $('cgFoeCd').textContent = '—'; $('cgFoeCd').className = '';
  window.AM.fx('wave-clear');
  if (!await waveHold(battle, (waveCalm() ? WAVE_MS_CALM : WAVE_MS).clear)) return false;
  enterWave(battle.wave+1); K.prepareEnemies(); updBars(); K.paintClocks();
  Sfx.wave(kind);
  if (!await waveIntro(battle, kind, ov)) return false;
  battle.transition=false; return true;
}
async function skillClear(battle) { // 主動技能把整波清光：直接接下一波，不必再轉一次珠
  if (!battle || K.BT !== battle || battle.moving || !battle.opt.waves || battle.foe.units.length) return;
  K.setPhase('wave', battle); clearTimeout(battle.autoTimer);
  if (!await waveHold(battle, 550)) return;
  while (battle.casting) if (!await waveHold(battle, 100)) return;
  if (!await nextWave(battle)) return;
  K.setPhase('input', battle);
  $('cgMsg').textContent = '進入第 ' + (battle.wave + 1) + ' 波 · 轉珠 ' + moveSeconds() + ' 秒';
  drawTeam(); updBars(); drawSkills(); autoStep();
}
/*@end4*/
/*@body5*/
function startBattle(opt) { return (opt.wq || (opt.words && opt.words.length)) ? K.WQ.start(opt) : orbBattle(opt); }
function orbBattle(opt) {
  var t = activeTeam();
  if (!t) { A.toast('請先到「隊伍編成」安排隊伍'); return go('team'); }
  var members = t.slots.map(function (u) { return u ? findInst(u) : null; });
  var st = teamStats(t);
  var zIsle = opt.boss && opt.isle && ISLES.find(function (x) { return x[0] === opt.isle; });
  var tBoss = opt.boss && opt.tower && !zIsle;
  var dif = Math.max(0, Math.min(DIFFS.length - 1, opt.diff != null ? opt.diff : 1));
  var foe = { name: zIsle ? zIsle[1] + '守護者' : tBoss ? '試煉塔守護者・' + ELEMENTS[opt.el].name : opt.boss ? '星座守護者・' + MON_NAMES[opt.el] : MON_NAMES[opt.el], en: 'Lv.' + opt.lv, el: opt.el,
    emoji: MON_EMOJI[opt.el] };
  var foeStats = K.enemyStats(opt.lv, opt.boss ? 'boss' : opt.elite ? 'elite' : 'mob', dif);
  Object.assign(foe, {lv:K.enemyLevel(opt.lv), hp:foeStats.hp, hpM:foeStats.hp, atk:foeStats.atk, rec:foeStats.rec});
  var leadD = members[0] ? cardDef(members[0].cid).lead : {};
  K.BT = { opt: opt, members: members, foe: foe, hp: st.hp, hpM: st.hp, rec: st.rec, turn: 0, cds: members.map(function (c) { return c && !opt.ready ? skillCd(c) : 0; }),
    leadMult: leadD.mult || 1, leadEl: members[0] ? cardDef(members[0].cid).el : null,
    leadAll: leadD.all || 1, leadTime: leadD.time || 0, leadHp: leadD.hp || 1, leadRec: leadD.rec || 1,
    newYearMult:newYearSet(t), leadRace:leadD.race || null, leadReduction:leadD.reduction || 0,
    leadComboMin:leadD.comboMin || 0, leadComboMult:leadD.comboMult || 1,
    bond: elementalBond(t), maxCombo: 0, auto: false, paused: false, quizDone: false,
    tt: window.ZT && ZT.battle ? ZT.battle(opt.tower ? 'tower' : opt.isle ? 'isle' : '') : null }; // 進場時鎖定稱號能力
  ttLock(true);
  Object.assign(K.BT, {boost:{}, mode:'word', lessons:{word:[],grammar:[],read:[]},
    books:0, usedSkill:false, loot:{coins:0}, hazards:{}, answers:0, streak:0, timeBonus:0, studyCombo:0, grammar:false,
    elBoost:{}, selfBoost:{}, allBoost:1, shapeBoost:{}, aim:null, eid:0});
  K.initAttackClock();
  K.BT.hp = K.BT.hpM = K.BT.party.reduce(function (n, p) { return n + (p ? p.hp : 0); }, 0); // 隊長技/羈絆已加成後的隊伍總生命
  K.BT.rec = K.BT.party.reduce(function (n, p) { return n + (p ? p.rec : 0); }, 0);
  if (opt.wb) { // 世界王學習祝福（只在世界王戰鬥）：生命加成要加在每位隊員身上，總血量才會和隊員一致
    K.BT.leadAll *= opt.wb.atkX || 1;
    var hx = opt.wb.hpX || 1; if (hx !== 1) { K.BT.party.forEach(function (p) { if (p) { p.hp = Math.round(p.hp * hx); if (p.max) p.max = Math.round(p.max * hx); } }); K.BT.hp = K.BT.hpM = K.BT.party.reduce(function (n, p) { return n + (p ? p.hp : 0); }, 0); }
    K.BT.rec = Math.round(K.BT.rec * (opt.wb.recX || 1));
  } // 世界王學習祝福（只在世界王戰鬥）
  K.abOn('tank', 's').forEach(function (p) { K.starShield(p.max * p.kit.s.v[p.ab.s - 1]); }); // 坦克 6★：開戰護盾
  K.BT.board = [];
  for (var i = 0; i < 30; i++) K.BT.board.push(ORBS[K.weightedIndex(BCFG.dropW)]);
  var lead = members[0] ? cardDef(members[0].cid).lead : { name: '—', desc: '' };
  var oldB = $('cgBattle'); if (oldB) oldB.remove();
  var b = document.createElement('div'); b.id = 'cgBattle';
  var MON_IMG = { fire: 'mon-fire.png', water: 'mon-water.png', wood: 'mon-wood.png', light: 'mon-light.png', dark: 'mon-dark.png' };
  var face = zIsle ? orbAnimImg('boss-zod-' + opt.isle, 'mon zod')
    : tBoss ? orbAnimImg('boss-tower-' + opt.el, 'mon zod')
    : opt.boss
    ? '<img class="hue-' + foe.el + '" src="' + ba('boss-dragon-abyss.png', 'assets/cg/boss-dragon.png') + '" alt="">'
    : orbAnimImg(MON_IMG[foe.el].replace('.png', ''), 'mon');
  var bgBadge = BA.ok['badge-' + foe.el + '.png'] ? '<img class="bd" src="' + BA_DIR + 'badge-' + foe.el + '.png" alt="">' : '';
  b.innerHTML = '<div id="cgStage">' +
    '<div class="bs-title"><b>星辰守護戰</b><small>' + esc(opt.name) + '</small></div>' +
    '<div class="bs-panel cond cream"><h4>關卡條件</h4><p><i>★</i>通關關卡</p><p><i>★</i>12 回合內通關</p><p><i>★</i>6 回合內通關</p></div>' +
    '<div class="bs-tutor"><img src="assets/battle/tutor-witch.png" alt=""><div class="tt" id="cgTip">' + TIPS[0] + '</div></div>' +
    '<div class="bs-panel skills"><h4>主動技能</h4><div id="cgSkills"></div><div class="bs-lead"><img src="assets/battle/badge-leader.png" alt=""><b>隊長技能</b><small>' + esc(lead.name) + '</small></div></div>' +
    '<div class="bs-bossbar">' + bgBadge + '<span>' + (opt.boss ? 'BOSS ' : '') + esc(zIsle || tBoss ? foe.name : MON_NAMES[foe.el]) + ' Lv.' + opt.lv + '</span></div>' +
    '<div class="bs-hpbar foe"><div class="trk"><i id="cgFoeHp" style="width:100%"></i></div><span id="cgFoeHpT"></span></div>' +
    '<div class="bs-cd"><small>最快攻擊</small><b id="cgFoeCd">—</b><small>回合</small></div>' +
    '<div class="bs-boss' + (opt.boss ? '' : ' mini') + '">' + face + '</div>' +
    '<div class="bs-team" id="cgTeam"></div>' +
    '<div class="bs-hpbar team"><img class="hrt" src="assets/cg/heart-wing.png" alt=""><div class="trk"><i id="cgMyHp" style="width:100%"></i></div><span id="cgMyHpT"></span></div>' +
    '<div class="bs-timer"><i id="cgTimer" style="width:0%"></i></div>' +
    '<div class="bs-boardwrap"><div class="cg-board" id="cgBoard"></div></div>' +
    '<div id="cgCombo" class="bs-combo"></div><div id="cgMsg" class="bs-msg">拖曳魔法珠開始（限時 ' + moveSeconds() + ' 秒）</div>' +
    '<aside class="rt-log"><header>攻擊紀錄<small id="rtStatus"></small></header><ol id="attackLog"></ol></aside>' +
    '<div class="bs-round">回合 <b id="cgTurn">' + (opt.wb ? '0/' + opt.wb.turns : '0') + '</b></div>' +
    '<button class="bs-ib auto" id="cgAuto" onclick="CG.battleAuto()"><img src="assets/battle/btn-auto.png" alt="AUTO"></button>' +
    '<button class="bs-ib spd" id="cgSpd" title="攻擊動畫速度" onclick="CG.battleSpeed()">' + BSPD_LABEL[bSpd()] + '</button>' +
    '<button class="bs-ib pause" onclick="CG.pause(true)"><img src="assets/battle/btn-pause.png" alt="暫停"></button>' +
    '<button class="bs-ib gear" onclick="CG.pause(true)"><img src="assets/battle/btn-gear.png" alt="選單"></button>' +
    '<div class="bs-panel enemy"><h4>敵人資訊</h4><div class="row1"><div class="pt">' + face + '</div><div><b>' + esc(foe.name) + '</b><span>L' + foe.lv + '</span><span>屬性：' + ELEMENTS[foe.el].name + '</span><span>種族：' + (tBoss ? '試煉塔守護者' : opt.boss ? '星座守護者' : '魔物') + '</span></div></div>' +
    '<div class="mini"><i id="cgEnHp" style="width:100%"></i><span id="cgEnHpT"></span></div>' +
    '<h5>技能</h5><div class="sk"><img src="assets/battle/skill-abyss.png" alt=""><div><b>普攻・' + K.ORB_CD.foes[K.foeType(foe)].name + '</b><small>' + K.foeCdText(K.foeType(foe), foe.lv) + '・回復 ' + foe.rec + '・傷害 <span id="cgEnAtk"></span></small></div></div>' +
    (opt.boss ? '<div class="sk"><img src="assets/battle/skill-meteor.png" alt=""><div><b>守護者之力</b><small>生命值大幅提升</small></div></div>' : '') + '</div>' +
    '<div class="bs-panel quiz cream"><h4>英文挑戰</h4><div id="cgLessons"><button data-mode="word">單字</button><button data-mode="grammar">文法</button><button data-mode="read">閱讀</button></div><p id="cgProgress"></p><div class="qw" id="cgQW"></div><div id="cgQA"></div></div>' +
    '<div class="bs-pausebox" id="cgPause" hidden><div><h3>戰鬥暫停</h3>' +
    battleVolume('vMusic', '背景音樂') + battleVolume('vSfx', '音效') +
    '<label><input type="checkbox" id="battleSound"' + (Sfx.on() ? ' checked' : '') + '>啟用音效</label>' +
    '<label><input type="checkbox" id="extraSky"' + (Sfx.get('extraSky') !== false ? ' checked' : '') + '>天降輔助（提高天降連擊機率）</label><button class="cg-btn" onclick="CG.pause(false)">繼續</button> <button class="cg-btn alt" onclick="CG.flee()">撤退</button></div></div>' +
    '</div>';
  var BV = { bg: 'battle-bg.jpg', tile: 'board-tile.png', combo: 'combo-burst.png' };
  Object.keys(BV).forEach(function (k) { if (BA.ok[BV[k]]) { b.style.setProperty('--ba-' + k, cssUrl(BA_DIR + BV[k])); b.classList.add('ba-' + k); } });
  b.style.setProperty('--ba-bg', cssUrl('assets/wq/' + (opt.bg || 'bt-star') + '.jpg')); b.classList.add('ba-bg'); // 轉珠戰鬥背景：預設星辰聖殿，關卡可用 opt.bg 指定（試煉塔＝魔法圖書館）
  document.body.appendChild(b);
  fitStage();
  if (opt.waves) {
    $('cgStage').classList.add('story-battle');
    b.querySelector('.enemy').insertAdjacentHTML('beforeend','<div class="wave-shield"></div>');
    enterWave(0);
  } else { $('cgEnAtk').textContent = fmt(foe.atk); setTimeout(function () { if (K.BT) orbAnimIn(document.querySelector('#cgStage .bs-boss')); }, 1500); }
  drawTeam(); drawBoard(); drawSkills(); updBars(); newQuiz(); if (opt.tip) $('cgTip').textContent = opt.tip;
  b.addEventListener('pointerdown', orbDown);
  var aimAt = function (e) { var n = e.target.closest('.wave-unit'); if (n && (e.type === 'click' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); CG.aim(n.dataset.id); } };
  b.addEventListener('click', aimAt); b.addEventListener('keydown', aimAt);
  $('extraSky').onchange = function () { Sfx.set('extraSky', this.checked); };
  $('cgLessons').onclick = function (e) {
    if (!K.BT || K.BT.moving || K.BT.paused || K.BT.quizDone || drag || !e.target.dataset.mode) return;
    K.BT.mode = e.target.dataset.mode; showQuestion();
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
  K.startClock();
  var intro = opt.moss || opt.waves && waveKind(opt.waves[0]) === 'boss'; // 第一波就是魔王：先播 BOSS WARNING
  K.setPhase('input'); if (opt.waves && !intro) waveReveal(1300);
  Sfx.battle(true, opt); if (opt.waves) Sfx.wave(waveKind(opt.waves[0]));
  if (intro) {
    var opening = K.BT, kind = waveKind(opt.waves[0]);
    K.setPhase('wave'); opening.transition=true;
    waveIntro(opening, kind, waveVeil(kind)).then(function (ok) { if (ok) { K.setPhase('input', opening); opening.transition=false; opening.last=performance.now(); autoStep(); } });
  } else Sfx.play('card-rise');
}
var LESSONS = CGD.LESSONS;
function newQuiz() {
  if (!K.BT) return;
  K.BT.quizDone = false;
  K.BT.questions = {};
  showQuestion();
  $('cgTip').textContent = TIPS[K.BT.turn % TIPS.length];
}
function showQuestion() {
  var mode = K.BT.mode, lesson = K.BT.lessons[mode], bank = LESSONS[mode];
  if (!K.BT.questions[mode]) {
    var q = rnd(bank.filter(function (x) { return lesson.indexOf(x) < 0; }));
    var opts = q.slice(1);
    while (opts.length < 3) {
      var option = rnd(bank)[1]; if (opts.indexOf(option) < 0) opts.push(option);
    }
    K.BT.questions[mode] = {q:q, opts:opts.sort(function () { return Math.random() - .5; })};
  }
  var current = K.BT.questions[mode];
  K.BT.quiz = current.q;
  $('cgLessons').querySelectorAll('button').forEach(function (button) {
    button.classList.toggle('on', button.dataset.mode === mode);
    button.disabled = false;
  });
  $('cgProgress').textContent = (mode === 'read' ? '閱讀答對回血 20%' : (lesson.length + 1) + '/3 · 滿分' + (mode === 'word' ? '發動技能' : '攻擊 ×1.5')) + '　連對 ' + K.BT.streak;
  $('cgQW').textContent = K.BT.quiz[0];
  $('cgQW').className = 'qw ' + mode;
  $('cgQA').innerHTML = current.opts.map(function (answer,i) {
    return '<button class="ans" data-ok="' + (answer === K.BT.quiz[1] ? 1 : 0) + '" onclick="CG.ans(this)"><i>' + 'ABC'[i] + '</i>' + esc(answer) + '</button>';
  }).join('');
}
CG.ans = function (el) {
  if (!K.BT || K.BT.quizDone || K.BT.moving || K.BT.paused || drag) return;
  K.BT.quizDone = true;
  var ok = el.dataset.ok === '1', mode = K.BT.mode, lesson = K.BT.lessons[mode];
  if (window.ZLearn) try { window.ZLearn.ans(ok, false); } catch (e) { }
  $('cgLessons').querySelectorAll('button').forEach(function (b) { b.disabled = true; });
  Sfx.play(ok ? 'reveal-n' : 'miss');
  el.classList.add(ok ? 'right' : 'wrong');
  if (!ok) {
    K.BT.streak = 0; lesson.length = 0;
    document.querySelectorAll('#cgQA .ans').forEach(function (x) { if (x.dataset.ok === '1') x.classList.add('right'); });
    $('cgProgress').textContent = '連對 0 · 下一輪重新挑戰';
    $('cgMsg').textContent = '正解：' + K.BT.quiz[1] + ' · 轉珠 ' + moveSeconds() + ' 秒'; return;
  }
  if (K.BT.opt.waves) { K.BT.foe.english = false; if (hasPower('鎖定')) { K.BT.hazards = {}; drawBoard(); } }
  K.BT.answers++; K.BT.streak++; K.BT.quizTime = 1; // 答對 +1 秒，和技能加秒分開算，不會互相蓋掉
  if (window.DailyTasks) window.DailyTasks.record(mode === 'grammar' ? 'grammar' : mode === 'read' ? 'quiz' : 'word', 1, 'ans');
  if (K.BT.opt.waves && !K.BT.opt.moss) showWave();
  var milestone = K.BT.streak % 5;
  K.BT.studyCombo = milestone === 3 ? 1 : milestone === 0 ? 2 : 0;
  K.BT.cds = K.BT.cds.map(function (x) { return Math.max(0, x - 1); });
  var reward = '';
  if (mode === 'read') {
    K.healParty(Math.round(K.BT.hpM * .2));
    reward = '回血 20%';
  } else {
    K.healParty(Math.round(K.BT.hpM * .08));
    lesson.push(K.BT.quiz);
    if (lesson.length === 3) {
      lesson.length = 0;
      if (mode === 'word') {
        var index = K.BT.party.findIndex(function(p) { return p && p.hp>0; });
        if (K.BT.foe.seal) K.BT.foe.seal = 0;
        var previousCd = K.BT.cds[index];
        activateSkill(index); K.BT.cds[index] = previousCd; reward = '已發動' + cardDef(K.BT.members[index].cid).skill.name;
      } else { K.BT.grammar = true; reward = '攻擊 ×1.5'; }
    }
  }
  if (K.BT.opt.moss) showMoss();
  $('cgProgress').textContent = '連對 ' + K.BT.streak + ' · 時間 +1 秒' + (K.BT.studyCombo ? ' · Combo +' + K.BT.studyCombo : '');
  $('cgMsg').textContent = (reward || '答對！冷卻 -1') + ' · 轉珠 ' + moveSeconds() + ' 秒';
  updBars(); drawTeam(); drawSkills(); skillClear(K.BT);
};
CG.pause = function (on) { if (!K.BT || drag) return; K.BT.paused = on; $('cgStage').classList.toggle('paused', on); K.BT.last=performance.now(); Sfx.pause(on); $('cgPause').hidden = !on; if (!on) autoStep(); };
CG.battleAuto = function () { if (!K.BT) return; K.BT.auto = !K.BT.auto; $('cgAuto').classList.toggle('on', K.BT.auto); autoStep(); };
function autoStep() {
  if (!K.BT || !K.BT.auto || K.BT.moving || K.BT.paused) return;
  var battle = K.BT;
  clearTimeout(battle.autoTimer);
  battle.autoTimer = setTimeout(function () {
    if (K.BT !== battle || !K.BT.auto || K.BT.moving || K.BT.paused) return;
    if (drag) return autoStep();
    K.BT.members.forEach(function (c, i) { if (c && K.live(i) && K.BT.cds[i] <= 0) CG.skill(i); });
    if (K.BT !== battle || K.BT.moving) return; // 技能清光整波，正在轉場
    if (K.OB.wantPlan()) { // 有魔王護盾：找多步路線來達成條件
      var pl = K.OB.plan();
      if (pl) { pl.forEach(function (p) { var t = K.BT.board[p[0]]; K.BT.board[p[0]] = K.BT.board[p[1]]; K.BT.board[p[1]] = t; K.OB.swap(p[0], p[1]); }); drawBoard(); return resolve(); }
    }
    var best = null, bs = 0;
    for (var i = 0; i < 30; i++) [i + 1, i + 6].forEach(function (j) {
      if (j > 29 || !canMoveOrb(i) || !canMoveOrb(j) || (j === i + 1 && i % 6 === 5)) return;
      var tmp = K.BT.board[i]; K.BT.board[i] = K.BT.board[j]; K.BT.board[j] = tmp;
      var hits = findMatches(), n = K.countGroups(hits) * 31 + Object.keys(hits).length; if (n && K.OB.on()) n = Math.max(1, n + K.OB.gain(hits) * 12 + K.OB.spGain(hits) * 40 + K.OB.orbGain(hits)); // 有障礙時優先破解、優先引爆特殊珠
      tmp = K.BT.board[i]; K.BT.board[i] = K.BT.board[j]; K.BT.board[j] = tmp;
      if (n > bs) { bs = n; best = [i, j]; }
    });
    if (!best && K.OB.on()) { // 換一步消不到：照防卡死找到的路線拖過去
      (K.OB.path() || []).forEach(function (p) { var t = K.BT.board[p[0]]; K.BT.board[p[0]] = K.BT.board[p[1]]; K.BT.board[p[1]] = t; K.OB.swap(p[0], p[1]); });
      drawBoard(); return resolve();
    }
    if (!best) return resolve();
    touchOrb(best[0]); touchOrb(best[1]);
    if (K.BT.hp <= 0) return lose();
    var x = K.BT.board[best[0]]; K.BT.board[best[0]] = K.BT.board[best[1]]; K.BT.board[best[1]] = x; K.OB.swap(best[0], best[1]);
    drawBoard(); resolve();
  }, 900);
}
function drawSkills() {
  var rows = [];
  K.BT.members.forEach(function (c, i) {
    if (!c || !K.live(i)) return;
    var d = cardDef(c.cid), isReady = K.BT.cds[i] <= 0;
    rows.push('<div class="skr' + (isReady ? ' ready' : '') + '" onclick="CG.skillInfo(' + i + ')"><img src="' + BA_DIR + SK_ICON[d.el] + '" alt=""><b>' + esc(d.skill.name) + '</b><span class="cdr">' + (isReady ? '技' : K.BT.cds[i]) + '</span></div>');
  });
  var box = $('cgSkills'); box.innerHTML = rows.join(''); box.classList.toggle('many', rows.length > 4);
  paintTeamSkills();
}
CG.flee = function () { if (K.BT && K.BT.opt.wb) return wbEndBattle(false); K.stopClock(); Sfx.focus('battle', false); Sfx.battle(false); var b = $('cgBattle'); if (b) b.remove(); K.BT = null; ttLock(false); Sfx.scene(S.page); };
// 隊伍卡右上角顯示技能 CD；技能可發動時整張卡往上跳一點
function teamSkillReady(i) { return K.live(i) && K.BT.cds[i] <= 0 && !K.BT.foe.seal; }
function teamSkillClass(i) { return !K.live(i) ? ' fallen' : teamSkillReady(i) ? ' sk-ready' : ' sk-cd'; }
function teamSkillMark(i) { return teamSkillReady(i) ? '技' : K.BT.foe.seal ? '封' : K.BT.cds[i]; }
function paintTeamSkills() {
  var box = $('cgTeam'); if (!box || !K.BT) return;
  K.BT.members.forEach(function (c, i) {
    var n = box.children[i]; if (!c || !n) return;
    n.classList.remove('fallen', 'sk-ready', 'sk-cd'); n.classList.add(teamSkillClass(i).trim());
    var m = n.querySelector('.cdc'); if (m) m.textContent = teamSkillMark(i);
  });
}
function drawTeam() {
  $('cgTeam').innerHTML = K.BT.members.map(function (c, i) {
    if (!c) return '<div class="bs-card empty"><span>' + (i === 5 ? '支援' : '空位') + '</span></div>';
    var d = cardDef(c.cid), s = instStats(c);
    var inner = teamPortrait(d, c.stage);
    var E = ELEMENTS[d.el] || { name: '?', color: '#777' };
    var badge = '';
    var role = i === 0 ? '<img class="crown" src="' + BA_DIR + 'badge-leader.png" alt="隊長">' : i === 5 ? '<span class="sup">支援</span>' : '';
    return '<div class="bs-card' + teamSkillClass(i) + '" data-wait="' + K.waitText(K.BT.party[i]) + '" style="--ec:' + E.color + '" title="' + esc(d.zh + '｜' + E.name + '屬性｜技能 ' + d.skill.name + '（CD ' + skillCd(c) + ' 回合）：' + d.skill.desc) + '" onclick="CG.skillInfo(' + i + ')">' +
      '<i class="rt-ring"></i><span class="rt-hp">' + fmt(K.BT.party[i].hp) + '</span><div class="pic framed bsel-' + d.el + '"><div class="face">' + inner + '</div></div>' + badge + role +
      '<span class="cdc">' + teamSkillMark(i) + '</span><span class="role-tag" style="--ec:' + E.color + '"><b class="elc" style="--ec:' + E.color + '">' + E.name + '</b></span>' +
      '<div class="info"><div class="stars' + (s.stars > 6 ? ' n' : '') + '">' + (s.stars > 6 ? s.stars + '★' : '★'.repeat(s.stars)) + '</div><div class="lv">Lv.' + c.lv + '</div></div></div>';
  }).join('');
}
function waitFx(p) {
  var t = $('cgTeam'), at = t && centerOf(t.children[p.slot]); if (!at) return;
  var f = document.createElement('div'); f.className = 'cg-float wait-fx'; f.textContent = '還在等待';
  f.style.left = at.x + 'px'; f.style.top = (at.y - 46) + 'px'; document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1100);
}
function drawBoard() {
  $('cgBoard').innerHTML = K.BT.board.map(function (o, i) {
    if (o==='earth') return '<div class="cg-orb earth" data-i="' + i + '"><b>土</b></div>';
    return '<div class="cg-orb el-' + o + ' ' + (K.BT.hazards[i] || '') + '" data-i="' + i + '"><img src="' + orbSrc(o) + '" draggable="false" alt="">' + K.OB.layer(i) + '</div>';
  }).join('') + K.OB.frames();
}
function updBars() {
  $('cgFoeHp').style.width = Math.max(0, K.BT.foe.hp / K.BT.foe.hpM * 100) + '%';
  $('cgFoeHpT').textContent = fmt(Math.max(0, K.BT.foe.hp)) + ' / ' + fmt(K.BT.foe.hpM);
  paintFoeHp();
  $('cgMyHp').style.width = Math.max(0, K.BT.hp / K.BT.hpM * 100) + '%';
  $('cgMyHpT').textContent = fmt(Math.max(0, K.BT.hp)) + ' / ' + fmt(K.BT.hpM);
  if (K.BT.party && K.BT.foe.hp>0) { K.prepareEnemies(); K.paintClocks(); }
  $('cgEnHp').style.width = Math.max(0, K.BT.foe.hp / K.BT.foe.hpM * 100) + '%';
  $('cgEnHpT').textContent = fmt(Math.max(0, K.BT.foe.hp)) + ' / ' + fmt(K.BT.foe.hpM);
}
var drag = null, dragT = null;
function orbDown(e) {
  var el = e.target.closest('.cg-orb'); if (!el || drag || K.BT.moving || K.BT.paused || K.BT.casting || !canMoveOrb(+el.dataset.i)) return;
  e.preventDefault();
  drag = { i: +el.dataset.i, moved: false, pid: e.pointerId };
  el.classList.add('drag');
  var duration = moveSeconds() * 1000, t0 = Date.now(), bar = $('cgTimer');
  dragT = setInterval(function () {
    var left = Math.max(0, duration - (Date.now() - t0));
    bar.style.width = (left * 100 / duration) + '%';
    if (left <= 0) endDrag();
  }, 80);
  var boardEl = $('cgBoard');
  var move = function (ev) {
    if (ev.pointerId !== drag.pid) return; // 另一根手指不能搶走正在拖的珠子
    var r = boardEl.getBoundingClientRect();
    var c = Math.floor((ev.clientX - r.left) / r.width * 6), rw = Math.floor((ev.clientY - r.top) / r.height * 5);
    c = Math.max(0, Math.min(5, c)); rw = Math.max(0, Math.min(4, rw));
    var j = rw * 6 + c, changed = false;
    while (j !== drag.i) {
      var ci = drag.i % 6, ri = Math.floor(drag.i / 6), cj = j % 6, rj = Math.floor(j / 6);
      var nx = Math.abs(cj - ci) >= Math.abs(rj - ri) ? drag.i + (cj > ci ? 1 : -1) : drag.i + (rj > ri ? 6 : -6);
      if (!canMoveOrb(nx)) break;
      touchOrb(drag.i); touchOrb(nx);
      if (K.BT.hp <= 0) { drag.moved = false; endDrag(); return lose(); }
      var tmp = K.BT.board[drag.i]; K.BT.board[drag.i] = K.BT.board[nx]; K.BT.board[nx] = tmp; K.OB.swap(drag.i, nx);
      drag.i = nx; drag.moved = true; changed = true;
    }
    if (!changed) return;
    if (!drag.soundAt || performance.now() - drag.soundAt > 85) { Sfx.play('swap'); drag.soundAt = performance.now(); }
    drawBoard();
    document.querySelectorAll('.cg-orb').forEach(function (x) { if (+x.dataset.i === drag.i) x.classList.add('drag'); });
  };
  drag.move = move;
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
}
function endDrag(e) {
  if (e && drag && e.pointerId !== drag.pid) return;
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
  var hit = {}, off = function (i) { return K.BT.hazards[i] === 'lock' || K.OB.fixed(i); };
  for (var r = 0; r < 5; r++) for (var c = 0; c < 4; c++) {
    var i = r * 6 + c;
    if (!off(i) && !off(i + 1) && !off(i + 2) && K.BT.board[i] && K.BT.board[i] === K.BT.board[i + 1] && K.BT.board[i] === K.BT.board[i + 2]) { hit[i] = hit[i + 1] = hit[i + 2] = K.BT.board[i]; }
  }
  for (c = 0; c < 6; c++) for (r = 0; r < 3; r++) {
    i = r * 6 + c;
    if (!off(i) && !off(i + 6) && !off(i + 12) && K.BT.board[i] && K.BT.board[i] === K.BT.board[i + 6] && K.BT.board[i] === K.BT.board[i + 12]) { hit[i] = hit[i + 6] = hit[i + 12] = K.BT.board[i]; }
  }
  if (K.BT.foe.web) Object.keys(hit).forEach(function(k){if (hit[k]==='wood') delete hit[k];});
  return hit;
}
async function resolve() {
  if (!K.BT || K.BT.moving || K.BT.settled) return; K.setPhase('match');
  var battle = K.BT;
  K.BT.turn++; $('cgTurn').textContent = K.BT.turn + (K.BT.opt.wb ? '/' + K.BT.opt.wb.turns : '');
  $('cgMsg').textContent = '消除中…';
  async function waitForBattle(ms) {
    await sleep(ms);
    while (battle === K.BT && battle.paused) await sleep(100);
    return battle === K.BT;
  }
  var rates = K.dropRates(K.mergeDrop()), assist = K.skyAssistP(), guard = 0;
  showCombo(0);
  var combo = 0, dmgBy = {}, groups = [], heal = 0, burnN = 0;
  while (true) {
    var hit = findMatches(), keys = Object.keys(hit);
    if (!keys.length || ++guard > BCFG.skyCap) break; // 天降連鎖安全上限，防止極端盤面死循環
    combo += K.countGroups(hit); showCombo(combo);
    var elCount = {}; keys.forEach(function (k) { elCount[hit[k]] = (elCount[hit[k]] || 0) + 1; }); // 這一輪消最多的屬性決定音色
    Sfx.match(Object.keys(elCount).sort(function (a, b) { return (b !== 'heal') - (a !== 'heal') || elCount[b] - elCount[a]; })[0], combo);
    keys.forEach(function (k) { var o = hit[k]; if (o === 'heal') heal += 300; else dmgBy[o] = (dmgBy[o] || 0) + 1; });
    if (hasPower('燃燒珠') || hasPower('烈日灼燒') || hasPower('流星箭雨')) keys.forEach(function (k) { if (K.BT.hazards[k] === 'burn') { delete K.BT.hazards[k]; burnN++; } });
    var gNow = K.matchGroups(hit), boom = K.OB.batch(keys, gNow); // 盤面機關：生成特殊珠、破解障礙、連鎖爆炸（沒有機關的關卡什麼都不做）
    groups = groups.concat(gNow); // 每次消除的每一組各自記錄（屬性、顆數、形狀、是否群攻），包含掉落連鎖
    if (boom.booms > 1) $('cgMsg').textContent = '連鎖爆炸 ×' + boom.booms + '！';
    keys.filter(function (k) { return !boom.keep[k]; }).concat(boom.extra).forEach(function (k) { document.querySelector('.cg-orb[data-i="' + k + '"]') && document.querySelector('.cg-orb[data-i="' + k + '"]').classList.add('pop'); K.BT.board[k] = null; K.OB.clear(k); });
    if (!await waitForBattle(bMs(boom.booms ? 520 + Math.min(6, boom.booms) * 70 : 320))) return;
    K.setPhase('cascade');
    for (var c = 0; c < 6; c++) {
      var write = 4;
      for (var r = 4; r >= 0; r--) {
        var pos = r * 6 + c;
        if (K.BT.hazards[pos] === 'lock' || K.OB.fixed(pos)) { // 固定格：上面的珠子停在它上方，下方的空格直接補珠
          while (write > r) K.BT.board[write * 6 + c] = K.skyFill(write-- * 6 + c, rates, assist);
          write = r - 1;
        } else if (K.BT.board[pos]) { K.OB.move(pos, write * 6 + c); K.BT.board[write-- * 6 + c] = K.BT.board[pos]; }
      }
      while (write >= 0) K.BT.board[write * 6 + c] = K.skyFill(write-- * 6 + c, rates, assist);
    }
    K.OB.refill();
    drawBoard(); if (!await waitForBattle(bMs(160))) return;
  }
  if (burnN) { var bdm = K.hitParty(Math.ceil(K.BT.hpM * .02 * burnN)); Sfx.play('hurt'); updBars(); drawTeam(); $('cgMsg').textContent = '燃燒珠灼傷 ×' + burnN + ' −' + fmt(bdm) + ' HP'; }
  if (!combo) { $('cgMsg').textContent = '沒有消除，怪物回合'; }
  var extra = 0; // 天降 Combo 由天降輔助真實生成符石，不再加顯示數字
  if (combo) combo += K.BT.studyCombo;
  K.BT.maxCombo = Math.max(K.BT.maxCombo, combo); if (combo >= 5 && !K.BT.opt.practice) tsAdd('c5');
  K.setPhase('attack');
  /* 攻擊：每一組消珠分開結算（3 顆 1.00、4 顆 1.25、5 顆 1.50…每多 1 顆 +0.25；5 顆以上打全體）。
     vols＝動畫批次：同屬性、同攻擊範圍的組一起出手，傷害仍然一組一組算。 */
  var mult = COMBO_MULT(Math.max(1, combo)), attackers = [], vols = [], waiting = [], sam = {}; // sam：每位角色這回合的星級攻擊加成
  groups.forEach(function (g) {
    K.BT.members.forEach(function (c, i) {
      if (!c || !K.live(i)) return; var d = cardDef(c.cid); if (d.el !== g.el) return;
      var p = K.BT.party[i]; if (p.acd > 0) { if (waiting.indexOf(p) < 0) waiting.push(p); return; } // 攻擊 CD 中：這回合不攻擊，也不消耗 CD
      if (attackers.indexOf(p) < 0) attackers.push(p);
      var bondM = (d.race === '元素族' && K.BT.bond ? 1 + K.BT.bond.atk : 1) * K.ttAtkM(g.el, combo); // 元素族羈絆；稱號：全隊／屬性攻擊、Combo、BOSS 傷害
      var skillM = (K.BT.elBoost[g.el] || 1) * (K.BT.selfBoost[i] || 1) * (K.BT.allBoost || 1) * (K.BT.shapeBoost[g.shape] || 1); // 主動技能的本回合增益
      var dmg = instStats(c).atk * (.25 + .25 * g.n) * (BCFG.dmgScale || 1) * mult * leaderAttack(d, combo) * (K.BT.newYearMult || 1) * K.ORB_CD.roles[p.role].mult * skillM * bondM * (K.BT.grammar ? 1.5 : 1) * (sam[i] = sam[i] || K.starAtkM(p, combo));
      var v = vols.filter(function (x) { return x.el === g.el && x.aoe === g.aoe; })[0];
      if (!v) vols.push(v = { el: g.el, aoe: g.aoe, hits: [] });
      v.hits.push({ i: i, dmg: dmg, low: p.role === 'melee' && p.ab.p ? [p.kit.p.low, p.kit.p.up] : null }); // low：近戰 3★
    });
  });
  waiting.forEach(waitFx); // 消到珠子但還在等待的角色：頭上說明為什麼沒出手
  var supHeal = 0;
  attackers.forEach(function (p) { p.acd = p.acd0; if (p.role === 'sup') supHeal += p.rec * K.ORB_CD.supHeal; });
  if (dmgBy.earth >= 3) K.BT.foe.stone = false; // 1-1：消 3 顆土珠解除石化護盾
  var guards = {}, need = 0;
  livingFoes().forEach(function (u) { var g = guards[u.id] = K.foeGuard(u, { combo: combo, by: dmgBy, heal: heal }); need = Math.max(need, g.need); });
  K.OB.wallTurn(livingFoes(), guards, { combo: combo, by: dmgBy, groups: groups }); // 魔王護盾條件
  var atk = await K.heroVolleys(vols, guards, waitForBattle); if (!atk) return;
  if (!await K.starFollow(attackers, guards, waitForBattle, atk)) return;
  var total = atk.total, killed = atk.killed;
  if (total > 0) {
    var big = total >= (K.BT.foe.hpM || Infinity) * .25 || combo >= 6, st = $('cgStage').getBoundingClientRect(), k = stageScale();
    Sfx.impact(big, !!(K.BT.foe.boss || K.BT.opt.boss));
    var f = document.createElement('div');
    f.className = 'cg-float total-num' + (big ? ' big' : '');
    f.style.left = st.left + 520 * k + 'px'; f.style.top = st.top + 306 * k + 'px'; f.style.fontSize = Math.max(17, Math.round((big ? 48 : 40) * k)) + 'px'; // 放在 Combo 框下緣，不蓋住敵人的血條和 CD
    f.textContent = '−' + fmt(total);
    document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1300);
    if (big) stageShake(combo >= 8 ? 12 : 8);
    K.logStrike(attackers.length > 2 ? attackers[0].name + ' 等 ' + attackers.length + ' 人' : attackers.map(function (p) { return p.name; }).join('、'), false, atk.hit.length > 1 ? '敵方 ' + atk.hit.length + ' 隻' : atk.hit[0].name, total);
    var rf = atk.reflect ? K.hitParty(Math.round(atk.reflect)) : 0;
    if (rf > 0) { updBars(); drawTeam(); $('cgMsg').textContent = '傷害被反彈 −' + fmt(rf) + ' HP'; }
  }
  livingFoes().forEach(function (u) {
    if (dmgBy[u.el] && (u.skills || []).indexOf('噬能') >= 0) K.enemyHeal(u, u.rec); // 消除敵人屬性的珠反而幫敵人回血
    if (dmgBy.wood && u.key === 'guard') K.enemyHeal(u, u.rec); // 1-1：消木珠守衛回血
  });
  syncFoeHp();
  var healSum = Math.round(heal * (1 + K.BT.rec / 5000) * mult) + Math.round(supHeal) + Math.round(K.starRain()); // 回復珠＋支援型角色回復，攻擊結算後補血
  if (healSum) { Sfx.play('reveal-n'); K.healParty(healSum); K.healFx(Math.round(healSum * K.starHealM())); }
  if (K.OB.poisonHurt()) { updBars(); drawTeam(); if (K.BT.hp <= 0) return lose(); } // 毒珠：補血之後、敵人行動之前，一回合只結算一次
  if (K.BT.turn % STAR_AB.tank.s.every === 0) K.starGuard();
  showCombo(combo, extra, K.BT.studyCombo);
  updBars(); drawTeam();
  if (killed) { if (!await waitForBattle(bMs(550))) return; }
  var advance = K.BT.foe.hp <= 0, foeMsg = '';
  K.tickHeroes();
  if (advance) {
    if (!await nextWave(battle)) return;
  } else {
    K.setPhase('enemy');
    if (K.OB.phaseCheck()) { updBars(); if (!await waitForBattle(bMs(900))) return; } // 魔王換階段，只會觸發一次
    if (K.BT.opt.moss) mossTurn();
    else { if (K.BT.opt.waves) enemyEffects(); foeMsg = K.enemyTurn(); if (K.BT.hp > 0) K.OB.foeTurn(); }
    if (!K.BT.doomed) { var sa = K.starAfterFoe(); if (sa.length) foeMsg = [foeMsg].concat(sa).filter(Boolean).join(' · '); }
    if (K.BT.opt.wb && K.BT.hp > 0 && !K.BT.party.some(function (p) { return p && p.hp > 0; })) K.BT.hp = 0; // 世界王：隊員全部倒下＝結算
    if (K.BT.hp <= 0 || K.BT.doomed) { if (K.BT.doomed) $('cgMsg').textContent = '死亡倒數歸零…'; updBars(); drawTeam(); if (K.BT.opt.wb) $('cgMsg').textContent = '隊伍全部倒下，結算傷害…'; return lose(); }
  }
  if (K.BT.opt.wb && K.BT.turn >= K.BT.opt.wb.turns) { $('cgMsg').textContent = '回合用完，結算傷害…'; return lose(); } // 世界王：單次戰鬥回合上限
  K.BT.cds = K.BT.cds.map(function (x) { return Math.max(0, x - 1); });
  drawTeam(); updBars();
  K.BT.elBoost = {}; K.BT.selfBoost = {}; K.BT.allBoost = 1; K.BT.shapeBoost = {}; K.BT.studyCombo = 0; K.BT.timeBonus = 0; K.BT.quizTime = 0; K.BT.grammar = false;
  if (K.BT.foe.english) $('cgMsg').textContent = '英文封印 · 答對一題才能攻擊';
  else if (advance && K.BT.opt.moss) $('cgMsg').textContent = K.BT.foe.boss ? '先擊倒蝙蝠和蜘蛛，再攻擊守衛' : '注意纏絲與吸血';
  else if (advance) $('cgMsg').textContent = '進入第 ' + (K.BT.wave + 1) + ' 層 · 轉珠 ' + moveSeconds() + ' 秒';
  else if (need && combo) $('cgMsg').textContent = '護盾生效！需 ' + need + ' Combo';
  else if (!K.BT.opt.moss && combo) $('cgMsg').textContent = '拖曳魔法珠（限時 ' + moveSeconds() + ' 秒）';
  if (!advance && !K.BT.opt.moss && !K.BT.foe.english) {
    var note = [];
    if (waiting.length) note.push(waiting[0].name + (waiting.length > 1 ? ' 等 ' + waiting.length + ' 人' : '') + '還在等待，這回合沒有攻擊');
    if (K.BT.foe.note) { note.push(K.BT.foe.note); K.BT.foe.note = ''; }
    if (foeMsg) note.push(foeMsg);
    if (note.length) $('cgMsg').textContent = note.join(' · ');
  }
  var obMsg = K.OB.turnEnd(); if (obMsg) $('cgMsg').textContent = [foeMsg, obMsg].filter(Boolean).join('・');
  K.setPhase('input');
  newQuiz(); drawSkills(); autoStep();
}
CG.skill = function (i) {
  if (!K.BT || drag || K.BT.paused || K.BT.moving) return;
  var c = K.BT.members[i]; if (!c || !K.live(i)) return;
  var d = cardDef(c.cid);
  if (K.BT.foe.seal) { $('cgMsg').textContent = '魔法封印 · 本回合無法使用技能'; return; }
  if (K.BT.cds[i] > 0) { $('cgMsg').textContent = d.skill.name + '：冷卻 ' + K.BT.cds[i] + ' 回合'; return; }
  activateSkill(i); skillClear(K.BT);
};
// 點擊卡片/技能列：先看技能說明，再由「發動技能」按鈕施放
CG.skillInfo = function (i) {
  if (!K.BT || !K.BT.members[i]) return;
  var c = K.BT.members[i], d = cardDef(c.cid), p = K.BT.party[i], s = instStats(c);
  var stat = !K.live(i) ? '已倒下，無法發動' : K.BT.foe.seal ? '魔法封印中 · 本回合無法使用' : K.BT.cds[i] > 0 ? '冷卻中，還需 ' + K.BT.cds[i] + ' 回合' : (K.BT.paused || K.BT.moving) ? '稍後發動（轉珠結算中）' : '可以發動';
  var canCast = K.live(i) && !K.BT.foe.seal && K.BT.cds[i] <= 0 && !K.BT.paused && !K.BT.moving && !drag;
  if (canCast && d.skill.fx && d.skill.fx.selfMult && p.acd > 0) stat += '・注意：本角色攻擊 CD 還有 ' + p.acd + ' 回合，這回合不會出手，「自身攻擊加倍」會浪費';
  var ov = document.createElement('div'); ov.className = 'ci-ov sk-ov';
  ov.innerHTML = '<div class="pb sk-pop" role="dialog"><button class="ci-x" aria-label="關閉">✕</button>' +
    '<div class="sk-head"><div class="sk-face">' + teamPortrait(d, c.stage) + '</div><div><b>' + esc(d.zh) + '</b><small>' + esc(d.en) + '</small><span>' + esc(d.job + '・' + ELEMENTS[d.el].name + '屬性') + '</span></div></div>' +
    '<div class="sk-box"><div class="sk-tit"><em class="tag a">主動</em><b>' + esc(d.skill.name) + '</b><span class="cdr">' + (skMaxOf(d) ? '技能 Lv.' + skillLv(c) + '・' : '') + 'CD ' + skillCd(c) + '</span></div><p>' + esc(d.skill.desc) + (d.unseal ? '<br><b class="unseal">' + esc(K.OB.unsealText(d.unseal)) + '</b>' : '') + (skillLvTxt(d, skillLv(c)) ? '<br><small>技能 Lv.' + skillLv(c) + ' 加成：' + esc(skillLvTxt(d, skillLv(c))) + '</small>' : '') + '</p></div>' +
    starAbHtml(c, s.stars) + '<div class="sk-stat">' + esc(K.ORB_CD.roles[p.role].name + '・攻擊 ' + fmt(s.atk) + (p.acd0 ? '・攻擊 CD ' + p.acd0 + ' 回合' : '・消到自己屬性的珠就會攻擊')) + '</div>' +
    '<div class="sk-state' + (canCast ? ' ok' : '') + '">' + esc(stat) + '</div>' +
    '<button type="button" class="sk-cast"' + (canCast ? '' : ' disabled') + '>發動技能</button></div>';
  ov.querySelector('.sk-cast').onclick = function () { ov.remove(); CG.skill(i); };
  ov.querySelector('.ci-x').onclick = function () { ov.remove(); };
  ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov);
};
function activateSkill(i) {
  K.BT.usedSkill = true;
  var c = K.BT.members[i], d = cardDef(c.cid), fx = skillFx(d, skillLv(c)); // 套用技能等級（昇華）加成
  var msgs = [], un = K.OB.unseal(d.unseal); if (un) msgs.push(un); // 解封效果先發動，解開的珠子接著就能被技能轉換
  var fromSet = fx && fx.from ? (Array.isArray(fx.from) ? fx.from : [fx.from]) : null; // from:只轉指定屬性的珠（可含 heal）；未指定→隨機非自身非回復珠
  var conv = fx && fx.all ? 30 : fromSet ? (fx.fromN || 30) : fx ? (fx.orbs || 0) : 10;
  var others = K.BT.board.map(function (o, idx) { return { o: o, i: idx }; }).filter(function (x) { return fx && fx.all ? x.o !== d.el : canMoveOrb(x.i) && x.o !== 'earth' && x.o !== d.el && (fromSet ? fromSet.indexOf(x.o) >= 0 : x.o !== 'heal'); });
  var changed = [], before = K.BT.board.slice(); // 被技能轉換的珠子位置，畫面上播放翻轉動畫
  for (var k = 0, nConv = Math.min(conv, others.length); k < nConv; k++) { var x = others.splice(Math.floor(Math.random() * others.length), 1)[0]; K.BT.board[x.i] = d.el; changed.push(x.i); }
  if (fx && fx.healOrbs) { // 再把 N 顆可動的非回復珠轉為回復珠
    var rest = K.BT.board.map(function (o, idx) { return { o: o, i: idx }; }).filter(function (x) { return canMoveOrb(x.i) && x.o !== 'earth' && x.o !== 'heal' && x.o !== d.el; });
    for (var k2 = 0, nHeal = Math.min(fx.healOrbs, rest.length); k2 < nHeal; k2++) { x = rest.splice(Math.floor(Math.random() * rest.length), 1)[0]; K.BT.board[x.i] = 'heal'; changed.push(x.i); }
  }
  if (fx && fx.healPct) { var h = Math.round(K.BT.hpM * fx.healPct); K.healParty(h); h = Math.round(h * K.starHealM()); K.healFx(h); msgs.push('回復 ' + fmt(h)); }
  if (fx && fx.delay) { K.enemies().forEach(function (u) { if (u.cd != null) u.cd += fx.delay; }); msgs.push('敵方攻擊延遲 ' + fx.delay + ' 回合'); }
  if (fx && fx.time) { K.BT.timeBonus += fx.time; msgs.push('轉珠時間 +' + fx.time + ' 秒'); }
  if (fx && fx.selfMult) { K.BT.selfBoost[i] = Math.max(K.BT.selfBoost[i] || 1, fx.selfMult); msgs.push('自身攻擊 ×' + fx.selfMult + (K.BT.party[i] && K.BT.party[i].acd > 0 ? '（但本回合攻擊 CD 中，不會出手）' : '')); }
  if (fx && fx.elMult) { K.BT.elBoost[d.el] = Math.max(K.BT.elBoost[d.el] || 1, fx.elMult); msgs.push(ELEMENTS[d.el].name + '屬性攻擊 ×' + fx.elMult); }
  if (fx && fx.allMult) { K.BT.allBoost = Math.max(K.BT.allBoost || 1, fx.allMult); msgs.push('全隊攻擊 ×' + fx.allMult); }
  if (fx && fx.shape) { Object.assign(K.BT.shapeBoost, fx.shape); msgs.push('特殊形狀消珠強化'); } // 例：shape: { cross: 1.5 } ＝ 這回合十字消珠傷害 ×1.5
  if (fx && fx.cleanse) { K.BT.hazards = {}; K.OB.cleanse(); if (K.BT.foe.seal) K.BT.foe.seal = 0; msgs.push('異常狀態解除'); }
  if (fx && fx.dmg) { var nd = Math.round(instStats(c).atk * fx.dmg); damageWave(nd, !!fx.aoe); msgs.push('造成 ' + fmt(nd) + ' 傷害' + (fx.aoe ? '（全體）' : '')); }
  if (fx && fx.orb) { var made = K.OB.give(fx.orb[0], fx.orb[1] || 1); if (made.length) msgs.push('生成' + K.OB.SPS[fx.orb[0]].n + ' ×' + made.length); } // 例：orb: ['bomb', 2]
  K.OB.phaseCheck(); // 技能把魔王打到下一階段
  var obFix = K.OB.ensure(); if (obFix) msgs.push(obFix); // 技能改變盤面後也不能卡死
  Sfx.skill(d.el, changed.length); K.BT.cds[i] = skillCd(c);
  drawBoard(); drawTeam(); drawSkills();
  if (d.fest) festCast(i, d, changed.sort(function (a, b) { return a - b; }), before); else orbConvFx(changed);
  if (K.BT.opt.moss) showMoss();
  updBars();
  $('cgMsg').textContent = d.skill.name + (msgs.length ? ' · ' + msgs.join('・') : '');
}
/* 結算畫面：差幾顆星的提示、輸掉時的「差一點」、每關個人最佳紀錄 */
function starHint(r, stars) {
  if (stars >= 3) return '';
  var miss = [];
  if (r.opt.moss) {
    [[r.turn <= 8, '8 回合內通關'], [r.hp * 2 >= r.hpM, '生命保持 50% 以上'], [!r.usedSkill, '不使用技能']].forEach(function (g) { if (!g[0]) miss.push(g[1]); });
    return miss.length ? '再做到「' + miss.join('、') + '」就能拿 3★' : '';
  }
  if (r.opt.goals) {
    var gl = r.opt.goals, gt = isleGoalTxt(gl);
    if (!(r.turn <= gl[0])) miss.push(gt[1]);
    if (!(gl[1] === 'hp' ? r.hp * 2 >= r.hpM : r.maxCombo >= gl[1])) miss.push(gt[2]);
    return miss.length ? '下次' + miss.join('，再') + '，就能拿 3★' : '';
  }
  if (r.opt.waves) {
    if (!(r.answers > 0)) miss.push('答對 1 題英文題');
    if (!(r.turn <= 12 || r.maxCombo >= 3)) miss.push('12 回合內通關或單回合 3 Combo');
    return miss.length ? '下次' + miss.join('，再') + '，就能拿 3★' : '';
  }
  return r.turn > 6 ? '再快 ' + (r.turn - 6) + ' 回合（6 回合內通關）就能拿 3★' : '';
}
function nearMiss(r, comboBest) {
  var foe = r.foe || {}, pct = foe.hpM > 0 ? foe.hp / foe.hpM : 1, msg = '';
  var total = r.opt.waves ? r.opt.waves.length : 1, w = Math.max(0, r.wave || 0), lastWave = w >= total - 1;
  if (pct > 0 && pct <= .35) msg = '差一點！' + (lastWave ? '敵人' : '這一波') + '只剩 ' + Math.max(1, Math.round(pct * 100)) + '% 生命';
  else if (total > 1 && w > 0) msg = '已經打到第 ' + (w + 1) + ' / ' + total + ' 波' + (lastWave ? '（最後一波）' : '') + '，再試一次！';
  if (comboBest > 0 && r.maxCombo > comboBest) msg += (msg ? '　' : '') + '還打破了個人最高 Combo！';
  else if (comboBest > 0 && r.maxCombo > 0 && comboBest - r.maxCombo <= 2) msg += (msg ? '　' : '') + 'Combo 離個人紀錄只差 ' + (comboBest - r.maxCombo);
  return msg;
}
function noteStageBest(r, stars) { // 回傳 { first, news:[破紀錄項目], t:最佳回合 }；練習模式不記錄
  if (r.opt.practice || !S.prog) return null;
  var all = S.prog.best = S.prog.best || {}, key = r.opt.name, prev = all[key];
  if (!prev) { all[key] = { t: r.turn, c: r.maxCombo, s: stars }; return { first: true, news: [], t: r.turn }; }
  var news = [];
  if (r.turn < prev.t) { news.push('最少 ' + r.turn + ' 回合'); prev.t = r.turn; }
  if (r.maxCombo > prev.c) { news.push('最高 ' + r.maxCombo + ' Combo'); prev.c = r.maxCombo; }
  if (stars > (prev.s || 0)) prev.s = stars;
  return { first: false, news: news, t: prev.t };
}
function endBattle(winRes) {
  if (!K.BT) return;
  if (K.BT.opt.wb) return wbEndBattle(winRes);
  K.stopClock(); Sfx.focus('battle', false);
  Sfx.end(winRes);
  var result = K.BT, page = S.page;
  var comboBest = (S.prog && S.prog.combo && S.prog.combo.all) || 0;
  var hint = winRes ? starHint(result, winRes.stars) : nearMiss(result, comboBest);
  var rec = winRes ? noteStageBest(result, winRes.stars) : null;
  if (!result.opt.drill && noteCombo(result.maxCombo) || rec) save(); // 機關練習場不計連擊排行
  var next = winRes && result.opt.next ? result.opt.next() : null;
  var b = $('cgBattle'); if (b) b.remove(); K.BT = null; ttLock(false);
  var ov = document.createElement('dialog');
  ov.className = 'battle-result';
  ov.setAttribute('aria-labelledby', 'battleOutcome');
  var stars = '';
  if (winRes) {
    for (var i = 0; i < 3; i++) {
      stars += '<img class="' + (i < winRes.stars ? '' : 'dim') + '" src="assets/cg/star-gold.webp?v=2" alt="">';
    }
  }
  ov.innerHTML = '<div class="result-sheet"><h2 id="battleOutcome">' + (winRes ? '戰鬥勝利' : '戰鬥失敗') + '</h2>' +
    '<div class="result-stage">' + esc(result.opt.name) + '</div>' +
    (winRes ? '<div class="result-stars" role="img" aria-label="' + winRes.stars + ' 星">' + stars + '</div>' :
      '<p>' + esc(hint || '強化卡牌或調整隊伍後再挑戰吧！') + '</p>') +
    '<div class="result-stats">戰鬥回合 <b>' + result.turn + '</b>　｜　最大連擊 <b>' + result.maxCombo + '</b> Combo' +
      (rec && !rec.first ? '　｜　本關最佳 <b>' + rec.t + '</b> 回合' : '') + '</div>' +
    (winRes && (rec && rec.news.length || hint) ? '<div class="result-note">' +
      (rec && rec.news.length ? '<span class="rec-new">NEW RECORD!</span>' + esc(rec.news.join('、')) : '') +
      (rec && rec.news.length && hint ? '　' : '') + (hint ? '💡 ' + esc(hint) : '') + '</div>' : '') +
    (winRes ? '<div class="result-loot" aria-label="通關獎勵">' + winRes.rewards.map(function (text, i) {
      var icon = i===0 ? 'icon-coin' : i===1 && !result.opt.moss ? 'res-cluster' : '';
      return '<span>' + (icon ? '<img alt="" src="assets/cg/' + icon + '.png">' : '✦ ') +
        esc(i === 0 ? text.replace('🪙', '金幣 ') : text) + '</span>';
    }).join('') + '</div>' : '') +
    '<div class="result-btns"><button type="button" class="ok"' + (next ? '' : ' autofocus') + '>確定</button>' +
    (!winRes || winRes.stars < 3 ? '<button type="button" class="retry">' + (winRes ? '再挑戰拿 3★' : '重新挑戰') + '</button>' : '') +
    (next ? '<button type="button" class="next" autofocus>' + esc(next.label) + ' ▶</button>' : '') + '</div></div>';
  ov.querySelector('.ok').onclick = function () { ov.close(); };
  ov.querySelectorAll('.retry,.next').forEach(function (btn) { btn.onclick = function () { ov.close(btn.className); }; });
  ov.onclose = function () {
    ov.remove();
    var act = ov.returnValue;
    if (winRes) go(page); // 先更新關卡頁（星數、解鎖），再接著開下一場
    if (act === 'retry') startBattle(result.opt);
    else if (act === 'next') next.go();
  };
  document.body.appendChild(ov);
  ov.showModal();
}
function win() {
  if (!K.BT || K.BT.settled) return;
  var turns = K.BT.turn, stars = turns <= 6 ? 3 : turns <= 12 ? 2 : 1;
  if (K.BT.opt.waves) {
    if (K.BT.wave !== K.BT.opt.waves.length - 1 || K.BT.foe.units.length) return;
    K.BT.settled = true; // 獎勵只發一次
    if (K.BT.opt.moss) return mossReward(mossGoals().filter(Boolean).length);
    stars = 1 + Number(K.BT.answers > 0) + Number(turns <= 12 || K.BT.maxCombo >= 3);
    if (K.BT.opt.goals) { var gl = K.BT.opt.goals; stars = 1 + Number(turns <= gl[0]) + Number(gl[1] === 'hp' ? K.BT.hp * 2 >= K.BT.hpM : K.BT.maxCombo >= gl[1]); } // 星域關卡：各關自訂三星條件
  }
  K.BT.settled = true;
  if (K.BT.opt.drill) return endBattle({ stars: 3, rewards: [] }); // 機關練習場：不發任何獎勵
  if (K.BT.opt.wb) return endBattle({ stars: 0, rewards: [] }); // 世界王：不發一般關卡獎勵，傷害交給雲端
  var opt = K.BT.opt, coins = ttBoost(opt.waves ? K.BT.loot.coins : opt.lv * 30, 'clearCoin');
  var rewards = ['🪙+' + coins];
  A.coin.add(coins);
  S.inv.cry.s += 2; rewards.push('小型星光水晶×2');
  if (opt.mat) rewards.push(MATS[opt.mat] + '×1');
  if (opt.onWin) opt.onWin({ stars: stars, rewards: rewards });
  if (opt.waves) grantLoot(rewards);
  if (cloudOn() && !opt.practice) { // 戰鬥結果回報雲端稽核（背景執行，不影響結算畫面）
    try {
      cloudTx('battle', { kind: opt.isle ? 'isle' : opt.tower ? 'tower' : opt.mat || opt.ms ? 'mat' : opt.waves ? 'story' : 'orb',
        stage: opt.name, lv: opt.lv, diff: opt.diff != null ? opt.diff : 1, stars: stars, turns: turns, combo: K.BT.maxCombo }).catch(function () {});
    } catch (e) {}
  }
  save();
  endBattle({ stars: stars, rewards: rewards });
}
function lose() { if (!K.BT || K.BT.settled) return; K.BT.settled = true; K.setPhase('over'); endBattle(false); }
/* ---------- 星辰世界王討伐戰：用雲端開戰時鎖定的世界王數值打一場（傷害由 worldboss.js 送回雲端） ---------- */
function wbEndBattle(winRes) {
  K.stopClock(); Sfx.focus('battle', false); Sfx.end(winRes);
  var r = K.BT, foeLeft = Math.max(0, (r.foe.units || []).reduce(function (n, u) { return n + Math.max(0, u.hp); }, 0));
  var info = { win: !!winRes, turn: r.turn, combo: r.maxCombo, dmg: Math.max(0, Math.round(r.opt.wb.hp0 - foeLeft)), dead: r.hp <= 0 };
  if (noteCombo(r.maxCombo)) save();
  var b = $('cgBattle'); if (b) b.remove(); K.BT = null; ttLock(false);
  try { r.opt.wb.done(info); } catch (e) { A.toast('⚠️ ' + e.message); }
}
CG.wbBattle = function (P, done) {
  if (K.BT) return false;
  var t = activeTeam(); if (!t) { A.toast('請先到「隊伍編成」安排隊伍'); go('team'); return false; }
  var th = TW_TH[MS_TH[P.boss.el] || 5], B = P.boss;
  var spec = { el: B.el, d: B.ph >= 4 ? 3 : 2, sh: B.sh || 0, rh: 0, rcd: B.cd, cd: B.cd, scd0: B.scd || 0, scd: B.scd || 0, sk: B.sk || '', conv: 0, ph: 1, guard: 0, lite: 1 };
  var boss = [th[1], 4, [], null, 'boss', { hp: P.hp, atk: B.atk, cd: B.cd, cd1: B.cd1, fix: 1, name: B.name, msb: spec, face: B.face || B.art || '' }];
  startBattle({ name: '世界王・' + B.name, bg: 'bt-el-' + B.el, el: B.el, lv: 60, boss: true, waves: [[boss]], squad: '世界王', moveT: P.moveT,
    wb: { id: P.id, turns: P.turns, hp0: P.hp, atkX: P.atkX, hpX: P.hpX, recX: P.recX, done: done } });
  return true;
};
/* ---------- 星辰公會魔王：沿用上面的結算流程；血條是全公會共同血量，階段依總血量比例（70%／40%／20%）切換 ----------
   階段只往前不倒退；倍率直接指定，不會累乘：強化 ×1.3、狂暴 ×1.5 且 CD −1（最低 1）。 */
var GBO_PH = [null, ['普通階段', ''], ['覺醒階段', '開始施放屬性技能'], ['強化階段', '攻擊 ×1.3'], ['狂暴階段', '攻擊 ×1.5・CD −1']];
function gboPh(u) { var g = u.hp / u.max; return g <= .2 ? 4 : g <= .4 ? 3 : g <= .7 ? 2 : 1; }
function gboApply(u) {
  var m = u.gbo; m.ph = Math.max(m.ph || 1, gboPh(u)); u.msAtkX = m.ph === 4 ? 1.5 : m.ph === 3 ? 1.3 : 1;
  if (m.ph === 4) { u.cd0 = Math.max(1, m.cd - 1); u.cd = Math.min(u.cd, u.cd0); }
}
function gboCast(u) {
  var m = u.gbo, k = m.sk;
  if (k.k === 'heal') K.enemyHeal(u, Math.max(0, K.BT.opt.wb.hp0 - u.hp) * k.n); // 只回復這場受到的傷害，不會超過開戰時的血量
  else if (k.k === 'shield') { m.sh = k.t; }
  else msHaz(k.k, k.n, k.t);
  K.BT.foe.note = m.skill + '：' + m.desc;
}
function gboTick(f) {
  var u = f.units && f.units[0], m = u && u.gbo; if (!m || u.hp <= 0) return;
  if (m.sh > 0) m.sh--; // 護盾剩餘回合（效果在 foeShield）
  if (gboPh(u) > m.ph) { gboApply(u); m.n = 0; gboWake(u); return gboCast(u); }
  if (m.ph >= 2 && (m.n = (m.n || 0) + 1) % m.sk.every === 0) { msAlert(u.name + '・' + m.skill); gboCast(u); }
}
function gboWake(u) { // 進入新階段：魔王覺醒動畫＋技能提示
  var st = $('cgStage'), p = GBO_PH[u.gbo.ph]; if (!st) return; var old = st.querySelector('.gbo-wake'); if (old) old.remove();
  var d = document.createElement('div'); d.className = 'gbo-wake el-' + K.BT.foe.el; d.setAttribute('role', 'status');
  d.innerHTML = '<i></i>' + (u.face ? '<img src="' + u.face + '" alt="">' : '') + '<div><small>' + esc(u.name) + '</small><b>' + p[0] + '</b><span>' + p[1] + '・' + esc(u.gbo.skill) + '</span></div>';
  st.appendChild(d); if (u.gbo.ph >= 4) Sfx.rage(); else Sfx.play('magic-circle'); stageShake(10); setTimeout(function () { d.remove(); }, 2400);
}
function gboDesc(u) { var m = u && u.gbo; return m ? GBO_PH[m.ph || 1][0] + '・攻擊 CD ' + u.cd0 + '・' + m.skill + '（血量 70% 以下）：' + m.desc + '・40% 以下攻擊 ×1.3・20% 以下攻擊 ×1.5、CD −1' : ''; }
CG.guildBoss = function (P, done) {
  if (K.BT) return false;
  if (!activeTeam()) { A.toast('請先到「隊伍編成」安排隊伍'); go('team'); return false; }
  var B = P.boss, th = TW_TH[MS_TH[B.el] || 5];
  startBattle({ name: '公會魔王・' + B.name, bg: 'bt-el-' + B.el, el: B.el, lv: 60, boss: true, squad: '公會魔王',
    waves: [[[th[1], 4, [], null, 'boss', { hp: P.hp, max: P.hp0, atk: B.atk, cd: B.cd, fix: 1, name: B.name, face: B.face || '', gbo: { cd: B.cd, sk: B.sk, skill: B.skill, desc: B.desc } }]]],
    wb: { id: P.id, title: '公會魔王', turns: P.turns, hp0: P.hp, done: done } });
  return true;
};
CG.wbArt = function (el) { try { var th = TW_TH[MS_TH[el] || 5], art = WAVE_ART[th[1]]; return art && /^[a-z]/.test(art) ? 'assets/cg/' + art + '.png' : ''; } catch (e) { return ''; } };
function wbLoad() { if (!S.inv || S.user !== A.user()) load(); }
CG.wbReady = function () { try { wbLoad(); return !!activeTeam(); } catch (e) { return true; } };
CG.wbPower = function () { try { wbLoad(); return teamPower(activeTeam()) || 0; } catch (e) { return 0; } };

/*@end5*/
return {
  diffIdx: diffIdx, startBattle: startBattle, ORB_ANIM: ORB_ANIM, showWave: showWave, livingFoes: livingFoes, pickFoe: pickFoe, foeHitPos: foeHitPos, hurtFoe: hurtFoe, dmgFloat: dmgFloat, hitFlash: hitFlash, syncFoeHp: syncFoeHp,
  updBars: updBars, bMs: bMs, centerOf: centerOf, drawTeam: drawTeam, drawSkills: drawSkills, bSpd: bSpd, foeHitFx: foeHitFx, msShieldOn: msShieldOn, msCut: msCut, orbAnimIn: orbAnimIn, msCast: msCast, unitAttack: unitAttack,
  msConv: msConv, msWarn: msWarn, endDrag: endDrag, canMoveOrb: canMoveOrb, drawBoard: drawBoard, findMatches: findMatches,
  get drag() { return drag; },
  resolve: resolve, win: win, nextWave: nextWave, lose: lose, autoStep: autoStep, activateSkill: activateSkill, enterWave: enterWave // 這一行給自動測試用
};
};
