/* ===== 星辰守護戰：轉珠戰鬥規則（消珠判定、天降、角色與敵人的攻擊倒數、敵人等級、傷害與護盾、星級能力、敵人回合） =====
   從 cardgame.js 拆出來的程式，要在 js/cardgame.js 之前載入；由 cardgame.js 把共用工具（K）交進來後才開始執行。
   K.名稱：會變動的共用變數（例如 K.BT＝正在進行的戰鬥），每次都讀最新的值。改了內容要把 index.html、gm.html 和 cardgame.js 裡的 ?v= 一起加 1。 */
window.CG_RULES = function (K) {
'use strict';
var CGD = K.CGD, cardDef = K.cardDef, BCFG = K.BCFG, Sfx = K.Sfx, diffIdx = K.diffIdx, ORBS = K.ORBS, instStats = K.instStats, leaderMatches = K.leaderMatches, starAb = K.starAb, STAR_AB = K.STAR_AB, fmt = K.fmt, livingFoes = K.livingFoes,
  pickFoe = K.pickFoe, elMult = K.elMult, foeHitPos = K.foeHitPos, hurtFoe = K.hurtFoe, dmgFloat = K.dmgFloat, hitFlash = K.hitFlash, syncFoeHp = K.syncFoeHp, updBars = K.updBars, bMs = K.bMs, $ = K.$, centerOf = K.centerOf, drawTeam = K.drawTeam,
  drawSkills = K.drawSkills, bSpd = K.bSpd, foeHitFx = K.foeHitFx, SHIELDS = K.SHIELDS, bossMech = K.bossMech, mechActive = K.mechActive, msShieldOn = K.msShieldOn, msCut = K.msCut, ELEMENTS = K.ELEMENTS, esc = K.esc, orbAnimIn = K.orbAnimIn, msCast = K.msCast,
  unitAttack = K.unitAttack, msConv = K.msConv, showWave = K.showWave, CD_COLOR = K.CD_COLOR, msWarn = K.msWarn, endDrag = K.endDrag;
/*@body*/
var CHAR_DROP = CGD.CHAR_DROP;
function mergeDrop() { // 隊伍被動加成＋主動技＋隊長天降加成
  var b = {};
  K.BT.members.forEach(function (c) { if (!c) return; var w = CHAR_DROP[cardDef(c.cid).zh]; if (w) Object.keys(w).forEach(function (k) { b[k] = (b[k] || 0) + w[k]; }); });
  if (live(0) && K.BT.leadEl && BCFG.skyLead) b[K.BT.leadEl] = (b[K.BT.leadEl] || 0) + BCFG.skyLead;
  return b;
}
function skyAssistP() {
  if (Sfx.get('extraSky') === false) return 0; // 暫停選單可關閉天降輔助
  var m = 1;
  K.BT.members.forEach(function (c) { if (c && cardDef(c.cid).zh === '星光精靈') m += .3; });
  return Math.min(1, (BCFG.skyAssist + BCFG.skyEvent) * m * (BCFG.diffSky[diffIdx()] || 1));
}
function skyFill(pos, rates, assist) { // 天降補珠：有機率生成「剛好連成三消」的符石（真的產生消除，不是假 Combo）
  if (assist > 0) {
    var b = K.BT.board, cand = {}, v;
    v = b[pos + 6]; if (v && v === b[pos + 12]) cand[v] = 1;                       // 下面兩顆相同 → 垂直三消
    if (pos % 6 >= 2) { v = b[pos - 1]; if (v && v === b[pos - 2]) cand[v] = 1; }   // 左邊兩顆相同
    if (pos % 6 >= 1 && pos % 6 <= 4) { v = b[pos - 1]; if (v && v === b[pos + 1]) cand[v] = 1; } // 左右夾一顆
    if (pos % 6 <= 3) { v = b[pos + 1]; if (v && v === b[pos + 2]) cand[ v] = 1; }  // 右邊兩顆相同（已存在的珠）
    var c = Object.keys(cand);
    if (c.length && Math.random() < assist) return c[Math.floor(Math.random() * c.length)];
  }
  return ORBS[weightedIndex(rates)];
}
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
  ORBS.forEach(function (o,i) { if (boost[o]) added += boost[o]; else free += BCFG.dropW[i]; });
  if (!added) return BCFG.dropW;
  var used = Math.min(free, added);
  return ORBS.map(function (o,i) {
    return boost[o] ? BCFG.dropW[i] + boost[o] * used / added : BCFG.dropW[i] * (1 - used / free);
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
/* 找出這一輪消珠的每一組，回傳 [{ el 屬性, n 顆數, cells 位置, shape 形狀, aoe 是否群攻 }]（傷害依「每組 0.25 + 0.25×顆數」計算） */
function matchGroups(hit) { // hit 只有真的連成一線的珠子，所以只是剛好相鄰、沒有消除的不會算進來；交會的珠子只算一次
  var seen = {}, out = [];
  Object.keys(hit).forEach(function (start) {
    if (seen[start]) return;
    var el = hit[start], cells = [], stack = [+start]; seen[start] = 1;
    while (stack.length) {
      var i = stack.pop(); cells.push(i);
      var near = [i - 6, i + 6];
      if (i % 6) near.push(i - 1);
      if (i % 6 < 5) near.push(i + 1);
      near.forEach(function (j) { if (hit[j] === el && !seen[j]) { seen[j] = 1; stack.push(j); } });
    }
    out.push({ el: el, n: cells.length, cells: cells, shape: groupShape(cells), aoe: el !== 'heal' && cells.length >= 5 });
  });
  return out;
}
/* 一組消珠的形狀：row 橫排、col 直排、cross 十字、T、L、square 九宮格、block 其他。只有角色技能指定時才有額外效果（fx.shape） */
function groupShape(cells) {
  var on = {}, best = 0, sq = false; cells.forEach(function (i) { on[i] = 1; });
  var arm = function (i, dc, dr) { var c = i % 6 + dc, r = Math.floor(i / 6) + dr, n = 0; while (c >= 0 && c < 6 && r >= 0 && r < 5 && on[r * 6 + c]) { n++; c += dc; r += dr; } return n; };
  cells.forEach(function (i) {
    if (i % 6 < 4 && i < 18 && [0, 1, 2, 6, 7, 8, 12, 13, 14].every(function (k) { return on[i + k]; })) sq = true;
    var a = [arm(i, -1, 0), arm(i, 1, 0), arm(i, 0, -1), arm(i, 0, 1)];
    if (a[0] + a[1] >= 2 && a[2] + a[3] >= 2) best = Math.max(best, a.filter(Boolean).length);
  });
  if (sq) return 'square';
  if (best) return best === 4 ? 'cross' : best === 3 ? 'T' : 'L';
  var r0 = Math.floor(cells[0] / 6), c0 = cells[0] % 6;
  return cells.every(function (i) { return Math.floor(i / 6) === r0; }) ? 'row' : cells.every(function (i) { return i % 6 === c0; }) ? 'col' : 'block';
}
/*@end*/
/*@body2*/
/* ======================================================================
   轉珠戰鬥 CD 規則（回合制）：每移動一次珠子算一回合
   - 2026-12-31 起 heroWait 關閉：角色消到自己屬性的珠子就一定攻擊，下面兩條的等待規則不生效；改回 true 就恢復
   - 攻擊 CD：角色攻擊後要等幾回合才能再攻擊；CD 0 = 就緒。與技能 CD 分開計算。
   - 就緒角色只有在自己屬性的珠子被消除時才攻擊；沒消到就保持就緒，不消耗 CD。
   - 攻擊目標：一組 3～4 顆打單體（鎖定的敵人優先，其次 CD 最短、再其次生命最少）；同一組 5 顆以上打全體，每隻都受完整傷害
   - 每一組消珠分開算傷害和範圍：兩組分開的 3 顆不會變成群攻；屬性、防禦、護盾每隻敵人各自計算
   - 回合結算：消珠→就緒角色攻擊並重設 CD→移除被擊倒的敵人→所有 CD −1→CD 0 的敵人由左到右攻擊→判定勝負
   ====================================================================== */
// 可調參數：之後調整數值只要改這張表
var ORB_CD = {
  heroWait: false, // 角色攻擊後要不要等待：false＝消到珠就攻擊
  roles: { // 角色定位：基礎攻擊 CD（回合）、傷害倍率
    atk:   { name: '攻擊型', cd: 2, mult: 1.0, note: '攻擊頻率高，傷害較低' },
    melee: { name: '近戰型', cd: 3, mult: 1.4, note: '攻擊頻率低，單次傷害高' },
    tank:  { name: '坦克型', cd: 3, mult: 0.8, note: '敵人優先攻擊坦克' },
    sup:   { name: '輔助型', cd: 4, mult: 0.6, note: '攻擊時回復全隊生命' }
  },
  jobs: { 法師: 'atk', 弓箭手: 'atk', 元素使: 'atk', 召喚師: 'atk', 騎士: 'melee', 戰士: 'melee', 刺客: 'melee', 守護者: 'tank', 祭司: 'sup', 學者: 'sup' },
  pet: 'sup',            // 白貓星寵的定位
  supHeal: 1.5,          // 輔助型攻擊時回復：回復力 × 1.5
  star: { from: 2, per: 1, min: 1 }, // 升星減 CD：2★ 為基準不減，之後每升一星減 1 回合（3★ −1、4★ −2…），最低 1；等級不影響 CD
  foes: { // 敵人類型：攻擊 CD、血量低於門檻時改用的 CD
    mob:   { name: '小怪', cd: 3, phases: [] },
    swift: { name: '迅捷型', cd: 2, phases: [] },
    heavy: { name: '重擊型', cd: 4, phases: [] },
    healer:{ name: '治療型', cd: 3, phases: [] },
    elite: { name: '精英怪', cd: 3, phases: [] },
    mini:  { name: '小 BOSS', cd: 4, phases: [[0.5, 3]] },
    boss:  { name: 'BOSS', cd: 4, phases: [[0.5, 3]], aoeBelow: 0.25 }
  },
  aoe: 0.5               // BOSS 範圍攻擊：主目標以外的成員各受 50% 傷害
};
function heroRole(c) {
  if (c.cid === 'pet') return ORB_CD.pet;
  return ORB_CD.jobs[cardDef(c.cid).job] || 'atk';
}
function heroCd(c, role) {
  if (!ORB_CD.heroWait) return 0;
  var star = instStats(c).stars, r = ORB_CD.star, cut = Math.max(0, star - r.from) * r.per;
  return Math.max(r.min, ORB_CD.roles[role].cd - cut);
}
function foeType(u) {
  if (K.BT.opt.moss) return u.key === 'guard' ? 'mini' : 'mob';
  if (u.rank != null) return u.rank >= 4 ? 'boss' : u.rank === 3 ? 'mini' : u.rank === 2 ? 'elite' : 'mob';
  return K.BT.opt.boss ? 'boss' : K.BT.opt.elite ? 'elite' : 'mob';
}
// 統一敵人等級與回復規則；難度仍使用 GM 戰鬥設定的倍率。
var ENEMY_LEVEL = {
  mob: [1, 1, 1], swift: [.8, .7, .5], heavy: [1.5, 1.6, .5], healer: [1, .6, 2],
  elite: [2, 1.3, 1.2], mini: [4, 1.6, 1.5], boss: [8, 2, 2]
};
function enemyLevel(lv) { lv = Number(lv); return Number.isFinite(lv) ? Math.max(1, Math.floor(lv)) : 1; }
function enemyStats(lv, type, difficulty) {
  lv = enemyLevel(lv); var m = ENEMY_LEVEL[type] || ENEMY_LEVEL.mob;
  var dh = BCFG.diffHp[difficulty] || 1, da = BCFG.diffAtk[difficulty] || 1;
  return {hp:Math.max(1, Math.round(1000 * (1 + .25 * (lv - 1)) * m[0] * dh)),
    atk:Math.max(1, Math.round(100 * (1 + .15 * (lv - 1)) * m[1] * da)),
    rec:Math.max(1, Math.round(50 * (1 + .2 * (lv - 1)) * m[2]))};
}
function enemyCdCut(lv) { return lv >= 15 ? 2 : lv >= 5 ? 1 : 0; }
function foeCdOf(type, base, lv) { // 等級減 CD：小怪／菁英最多減到 2，小 BOSS、BOSS 可以到 1
  return Math.max(type === 'mini' || type === 'boss' ? 1 : Math.min(2, base), base - enemyCdCut(lv));
}
/* 每隻怪物自己的倒數：cdInit 初始 CD、cd0 攻擊週期、cd 目前剩餘；特殊技能是 msb.scd0／msb.scd（週期／剩餘），治療是 healCd0／healCd。
   staggerCd 只錯開「首次」倒數（三隻 CD 3 的小怪 → 3、1、2），之後各自照自己的週期走。taken：場上其他怪物已占用的倒數。 */
var CD_TYPE_W = { swift: -1, mob: 0, healer: .2, elite: .5, heavy: 1 }; // 越小越先出手
function cdFirst(u, v) { return u.rank === 2 ? Math.max(2, Math.min(4, v)) : Math.max(1, Math.min(3, v)); } // 首次倒數的範圍：小怪 1～3、菁英 2～4
function staggerCd(units, taken) {
  var auto = units.filter(function (u) { return !u.cdLock; }), n = auto.length;
  auto.forEach(function (u) { u.cdInit = u.cd = cdFirst(u, u.cd); });
  if (!n || units.length + (taken ? taken.length : 0) < 2) return;
  if (units.length > 1 && units.every(function (u) { return u.cd0 <= 1; })) auto.forEach(function (u, i) { if (i || n < units.length) u.cd0 = 2; }); // 不讓整波都是每回合攻擊
  var used = (taken || []).concat(units.filter(function (u) { return u.cdLock; }).map(function (u) { return u.cd; }));
  var low = auto.every(function (u) { return u.rank === 2; }) ? 2 : 1, top = Math.max.apply(null, [n].concat(auto.map(function (u) { return cdFirst(u, u.cd0); }))), vals = [];
  for (var v = top; v >= low && vals.length < n; v--) if (used.indexOf(v) < 0) vals.unshift(v);
  for (v = top + 1; vals.length < n; v++) if (used.indexOf(v) < 0) vals.push(v);
  auto.map(function (u, i) { return { u: u, w: CD_TYPE_W[u.ftype] || 0, p: [2, 0, 1][i % 3] + 3 * Math.floor(i / 3) }; })
    .sort(function (a, b) { return a.w - b.w || a.p - b.p; })
    .forEach(function (x, i) { x.u.cdInit = x.u.cd = cdFirst(x.u, vals[i]); });
}
function prepareEnemy(u) {
  if (u.levelReady) return;
  u.id = 'e' + (K.BT.eid = (K.BT.eid || 0) + 1); // 這場戰鬥裡不重複，換波也不會沿用
  u.lv = enemyLevel(u.lv == null ? K.BT.opt.lv : u.lv);
  u.ftype = ORB_CD.foes[u.archetype] ? u.archetype : foeType(u);
  u.cdInit = u.cd0 = u.cd = foeCdOf(u.ftype, ORB_CD.foes[u.ftype].cd, u.lv);
  u.healCd0 = u.healCd = u.lv >= 10 ? 3 : 4;
  u.aoe = false; u.levelReady = true;
}
function foeCdText(type, lv) {
  var t = ORB_CD.foes[type], cd = foeCdOf(type, t.cd, enemyLevel(lv));
  return '每 ' + cd + ' 回合' + (t.phases.length ? '・半血後每 ' + Math.max(1, cd - 1) + ' 回合' : '') + (t.aoeBelow ? '・低於 25% 範圍攻擊' : '');
}
function enemies() { return K.BT.foe.units || [K.BT.foe]; }
function prepareEnemies() { enemies().forEach(prepareEnemy); }
function foePhase(u) {
  var t = ORB_CD.foes[u.ftype], ratio = u.hp / (u.max || u.hpM);
  if (u.fixCd) { if (t.aoeBelow && ratio < t.aoeBelow && !(u.msb && !u.msb.lite)) u.aoe = true; return; }
  var cd = foeCdOf(u.ftype, t.cd, u.lv);
  t.phases.forEach(function (p) { if (ratio < p[0]) cd = Math.min(cd, foeCdOf(u.ftype, p[1], u.lv)); });
  // 狂暴只會加速，不會因為治療恢復而解除。
  if (cd < u.cd0) { u.cd0 = cd; u.cd = Math.min(u.cd, cd); if (K.BT.foe.boss && !u._rage) { u._rage = 1; Sfx.rage(); } }
  if (t.aoeBelow && ratio < t.aoeBelow) u.aoe = true;
}
function enemyHeal(u, amount) {
  if (u.hp <= 0) return 0;
  var before = u.hp; u.hp = Math.min(u.max || u.hpM, u.hp + Math.max(0, Math.round(amount)));
  return u.hp - before;
}
function enemyRecoveryTurn() {
  enemies().forEach(function (u) {
    if (u.hp <= 0) return;
    var skills = u.skills || [];
    if (u.ftype !== 'healer' && !skills.includes('回血') && !skills.includes('群體治療')) return;
    u.healCd = Math.max(0, u.healCd - 1);
    if (u.healCd) return;
    u.healCd = u.healCd0;
    if (skills.includes('群體治療')) enemies().forEach(function (target) { enemyHeal(target, u.rec); });
    else enemyHeal(u, u.rec * 2);
  });
}
function ttAtkM(el, combo) { // 稱號攻擊倍率：只有消除該屬性珠、該屬性角色出手時才套用
  var t = K.BT && K.BT.tt; if (!t) return 1;
  var m = 1 + t.atk + (t.el[el] || 0), cm = 0;
  t.combo.forEach(function (c) { if (combo >= c[0]) cm += c[1]; });
  m *= 1 + cm;
  if (t.boss && (K.BT.opt.boss || (K.BT.foe && K.BT.foe.boss))) m *= 1 + t.boss;
  return m;
}
function initAttackClock() {
  K.BT.log = []; K.BT.barrier = 0; K.BT.target = 0; K.BT.rr = 0;
  K.BT.party = K.BT.members.map(function (c, i) {
    if (!c) return null;
    var d = cardDef(c.cid), stats = instStats(c), role = heroRole(c), cd = heroCd(c, role);
    var hm = 1, rm = 1; // 隊長技（同屬性生命/回復）＋元素族羈絆加成
    if (leaderMatches(d)) { hm *= K.BT.leadHp || 1; rm *= K.BT.leadRec || 1; }
    if (d.race === '元素族' && K.BT.bond) { hm *= 1 + K.BT.bond.hp; rm *= 1 + K.BT.bond.rec; }
    if (K.BT.tt) { hm *= 1 + K.BT.tt.hp; rm *= 1 + K.BT.tt.rec; } // 稱號：全隊生命／回復
    var hp = Math.round(stats.hp * hm);
    return { slot: i, name: d.zh, el: d.el, hp: hp, max: hp, atk: stats.atk, rec: Math.round(stats.rec * rm), role: role, acd0: cd, acd: 0, ab: starAb(stats.stars), kit: STAR_AB[role] };
  });
}
/* ---------- 星級能力：戰鬥效果 ---------- */
function abOn(role, k) { return K.BT.party.filter(function (p) { return p && p.hp > 0 && p.role === role && p.ab && p.ab[k]; }); } // 倒下的角色一律不生效
function starSum(role) { var L = abOn(role, 'p'), x = STAR_AB[role].p; return Math.min(x.cap, L.length * x.up); }
function starHealM() { return 1 + starSum('sup'); } // 輔助 3★：全隊獲得的治療
function starAwake(p) { return !!(p.ab.a && p.kit.a.every && K.BT.turn % p.kit.a.every === 0); }
function starAtkM(p, combo) { // 攻擊／近戰：自身消珠傷害（被動與覺醒相加，不連乘）
  var up = 0; if (!p.ab) return 1;
  if (p.role === 'atk' && p.ab.p && combo >= p.kit.p.combo) up += p.kit.p.up;
  if ((p.role === 'atk' || p.role === 'melee') && starAwake(p)) { up += p.kit.a.up; starFx(p, p.kit.a.n); }
  return 1 + up;
}
function starShield(n) { // 護盾累積；總量上限＝全隊最大生命的 40%
  var add = Math.max(0, Math.min(Math.round(n), Math.round(K.BT.hpM * STAR_AB.tank.s.cap) - K.BT.barrier)); K.BT.barrier += add; return add;
}
function starGuard() { abOn('tank', 's').forEach(function (p) { if (starShield(p.max * p.kit.s.v[p.ab.s - 1])) starFx(p, p.kit.s.n); }); } // 坦克 6★／8★
function starRain() { return abOn('sup', 's').reduce(function (n, p) { starFx(p, p.kit.s.n); return n + p.rec * p.kit.s.v[p.ab.s - 1]; }, 0); } // 輔助 6★／8★
function starAfterFoe() { // 敵人行動後：坦克與輔助的覺醒（每人每場 1 次）
  var out = []; if (K.BT.hp <= 0) return out;
  if (K.BT.hp < K.BT.hpM * STAR_AB.tank.a.below) { // 一次只用一位，留給下一次危急
    var t = abOn('tank', 'a').filter(function (p) { return !p.awk; })[0];
    if (t) { t.awk = 1; var add = starShield(t.max * t.kit.a.v), h = Math.min(t.max - t.hp, Math.round(t.max * t.kit.a.heal)); t.hp += h; K.BT.hp += h; starFx(t, t.kit.a.n); out.push(t.kit.a.n + '：護盾 +' + fmt(add) + '、回復 ' + fmt(h)); }
  }
  var down = K.BT.party.filter(function (p) { return p && p.hp <= 0; })[0], s = down && abOn('sup', 'a').filter(function (p) { return !p.awk; })[0];
  if (s) { s.awk = 1; down.hp = Math.round(down.max * s.kit.a.v); K.BT.hp += down.hp; starFx(s, s.kit.a.n); out.push(s.kit.a.n + '：' + down.name + ' 復活'); }
  return out;
}
async function starFollow(who, guards, wfb, atk) { // 攻擊／近戰 6★：消珠攻擊後的追擊；照樣套用屬性、護盾、減傷、反傷
  for (var i = 0; i < who.length; i++) {
    var p = who[i], lv = p.ab && p.hp > 0 && (p.role === 'atk' || p.role === 'melee') ? p.ab.s : 0; if (!lv) continue;
    var T = p.kit.s.aoe ? livingFoes() : [pickFoe()].filter(Boolean), sum = 0; if (!T.length) break;
    starFx(p, p.kit.s.n);
    T.forEach(function (u) {
      var g = guards[u.id], m = elMult(p.el, g ? g.el : u.el || K.BT.foe.el), node = foeNode(u), pos = foeHitPos(node);
      var n = g && g.aoeOnly && !p.kit.s.aoe ? 0 : hurtFoe(u, p.atk * p.kit.s.v[lv - 1] * m * (g ? g.cut * (p.el === 'fire' ? g.fire : 1) : 1));
      dmgFloat(pos, n, p.el, m); if (n) hitFlash(node); sum += n; atk.reflect += n * (g ? g.reflect : 0); if (u.hp <= 0) atk.killed = true; if (atk.hit.indexOf(u) < 0) atk.hit.push(u);
    });
    atk.total += sum; if (sum) logStrike(p.name + '・' + p.kit.s.n, false, T.length > 1 ? '敵方 ' + T.length + ' 隻' : T[0].name, sum);
    syncFoeHp(); updBars(); if (!await wfb(bMs(170))) return false;
  }
  return true;
}
function starFx(p, txt) { // 角色頭上的能力名稱
  var t = $('cgTeam'), at = t && centerOf(t.children[p.slot]); if (!at) return;
  var f = document.createElement('div'); f.className = 'cg-float star-ab'; f.textContent = '★ ' + txt.replace('星辰覺醒・', '覺醒・');
  f.style.left = at.x + 'px'; f.style.top = (at.y - 46) + 'px'; document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1100);
}
function live(i) { return K.BT.party[i] && K.BT.party[i].hp>0; }
function healParty(n) {
  n = Math.round(n * starHealM());
  K.BT.party.filter(function(p){return p && p.hp>0;}).sort(function(a,b){return a.hp/a.max-b.hp/b.max;}).forEach(function(p){
    var add = Math.min(n,p.max-p.hp); p.hp+=add; K.BT.hp+=add; n-=add;
  });
}
function hitParty(amount) {
  if (live(0) && K.BT.leadReduction) amount = Math.round(amount * (1 - K.BT.leadReduction));
  if (K.BT.tt && K.BT.tt.cut) amount = Math.round(amount * (1 - K.BT.tt.cut)); // 稱號：受到傷害降低
  var sg = starSum('tank'); if (sg) amount = Math.round(amount * (1 - sg)); // 坦克 3★
  var shield = Math.min(K.BT.barrier,amount);
  K.BT.barrier-=shield; amount-=shield;
  var dealt = 0;
  for (var k=0;k<K.BT.party.length && amount>0;k++) {
    var p = K.BT.party[(K.BT.target+k)%K.BT.party.length];
    if (!p || !p.hp) continue;
    var n = Math.min(amount,p.hp);
    p.hp-=n; K.BT.hp-=n; amount-=n; dealt+=n;
    if (!p.hp) { drawTeam(); drawSkills(); }
  }
  return dealt;
}
function foeNode(u) { return u && K.BT.foe.units ? document.querySelector('#cgStage .wave-unit[data-id="' + u.id + '"]:not(.vanish)') : document.querySelector('#cgStage .bs-boss'); }
function attackFX(from,to,damage) {
  if (!to) return;
  if (!Sfx.get('calm') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (from) from.animate([{filter:'brightness(2.8) drop-shadow(0 0 14px gold)'},{filter:'brightness(1)'}],380);
    to.animate([{translate:'-6px'},{translate:'6px'},{translate:'-4px'},{translate:'0px'}],260);
  }
  var rect=to.getBoundingClientRect(), pop=document.createElement('div');
  pop.className='cg-float rt-number'; pop.textContent=damage ? '−'+fmt(damage) : '抵擋';
  pop.style.left=(rect.left+rect.width*.36)+'px'; pop.style.top=(rect.top+rect.height*.25)+'px';
  document.body.appendChild(pop); setTimeout(function(){pop.remove();},900);
}
/* 回合攻擊演出：消到屬性珠的角色集氣 → 屬性彈幕飛向敵人 → 命中震動＋逐卡傷害數字。
   同屬性角色同時出手、不同屬性依序；scale 為護盾/封印等全域係數（0 時顯示「抵擋」）。 */
async function heroVolleys(vols, G, wfb) { // 回傳 { total 實際總傷害, killed 有沒有擊破, reflect 反彈量, hit 打到的敵人 }；戰鬥已結束回傳 null
  var team = $('cgTeam'), spd = bSpd(), simple = spd === 4, still = spd === 0 || simple || !team, div = spd || 1, out = { total: 0, killed: false, reflect: 0, hit: [] };
  for (var vi = 0; vi < vols.length; vi++) {
    var v = vols[vi], targets = v.aoe ? livingFoes() : [pickFoe()].filter(Boolean), shots = [], heroes = [];
    if (!targets.length) break; // 敵人已經全部倒下
    v.hits.forEach(function (h) { if (heroes.indexOf(h.i) < 0) heroes.push(h.i); });
    if (!still) {
      var ends = targets.map(function (u) { return centerOf(foeNode(u)); }).filter(Boolean);
      heroes.forEach(function (i, k) {
        var card = team.children[i], cp = centerOf(card); if (!cp) return;
        card.classList.add('casting', 'elc-' + v.el);
        var afx = (K.BT.members[i] ? cardDef(K.BT.members[i].cid).atkFx : null) || {}, nShots = v.aoe ? 1 : afx.n || 1;
        ends.forEach(function (tp) { for (var j = 0; j < nShots; j++) shots.push(heroShot(cp, tp, v.el, afx, (k * 70 + j * 90) / div, 340 / div)); });
      });
    }
    var ok = await wfb(spd === 0 ? 40 : simple ? 110 : (350 + heroes.length * 70) / div);
    shots.forEach(function (s) { s.remove(); });
    heroes.forEach(function (i) { var n = team && team.children[i]; if (n) n.classList.remove('casting', 'elc-' + v.el); });
    if (!ok) return null;
    var R = [], weak = false, hurt = false;
    v.hits.forEach(function (h) { // 每位角色 × 每一組消珠各結算一次；單體攻擊的目標倒下後，後面的攻擊自動換目標
      (v.aoe ? targets : [pickFoe()]).forEach(function (u) {
        if (!u || u.hp <= 0) return;
        var g = G[u.id], m = elMult(v.el, g.el), r = R.filter(function (x) { return x.u === u; })[0];
        if (!r) { var node = foeNode(u); R.push(r = { u: u, node: node, pos: foeHitPos(node), n: 0, m: m }); }
        var n = g.aoeOnly && !v.aoe ? 0 : hurtFoe(u, h.dmg * (h.low && u.hp < (u.max || u.hpM) * h.low[0] ? 1 + h.low[1] : 1) * m * g.cut * (v.el === 'fire' ? g.fire : 1));
        r.n += n; out.total += n; out.reflect += n * g.reflect; if (u.hp <= 0) out.killed = true;
      });
    });
    R.forEach(function (r) {
      dmgFloat(r.pos, r.n, v.el, r.m); if (r.n) { hurt = true; weak = weak || r.m > 1; hitFlash(r.node); foeHitFx(r.node, v.el, v.aoe); }
      if (out.hit.indexOf(r.u) < 0) out.hit.push(r.u);
    });
    if (hurt) { if (v.aoe) Sfx.aoe(v.el, weak); else Sfx.atk(v.el, weak); }
    syncFoeHp(); updBars();
    if (!await wfb(bMs(170))) return null;
  }
  return out;
}
function heroShot(cp, tp, el, afx, delay, ms) {
  var shot = document.createElement('div');
  shot.className = 'atk-shot el-' + el + (afx.cls ? ' v-' + afx.cls : '') + (afx.img ? ' v-img' : '');
  if (afx.img) shot.style.backgroundImage = 'url(' + afx.img + ')'; // 角色專屬攻擊特效圖
  shot.style.left = cp.x + 'px'; shot.style.top = cp.y + 'px';
  document.body.appendChild(shot);
  shot.animate([
    { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: .18 },
    { transform: 'translate(calc(-50% + ' + (tp.x - cp.x) + 'px), calc(-50% + ' + (tp.y - cp.y) + 'px)) scale(1)', opacity: 1 }
  ], { duration: ms, delay: delay, easing: 'cubic-bezier(.3,.4,.6,1)', fill: 'both' }).onfinish = function () { shot.remove(); };
  return shot;
}
/* 每隻敵人自己的護盾：回傳 [需要的 Combo, 沒達到時的傷害倍率]，沒有護盾回傳 null */
function foeShield(u) {
  var g = u.hp / u.max, n = K.BT.opt.shieldN || 5, sk = u.skills || [], has = function (k) { return sk.indexOf(k) >= 0; }, r = has('連擊盾') ? SHIELDS.森林守衛 : null;
  if (u.gbo && u.gbo.sh > 0) r = [u.gbo.sk.n, .5]; // 公會魔王的護盾技能
  if (bossMech(u).some(function (m) { return m.shield; })) r = mechActive(u).some(function (m) { return m.shield; }) ? [n, 0] : null;
  else if (has('連擊護盾') || has('夢海覺醒') || has('未來覺醒')) r = (has('連擊護盾') ? g <= .7 : g < .3) ? [n, 0] : null; // 守護魔王護盾：未達指定 Combo 傷害歸零
  if (u.msb && u.msb.sh) r = msShieldOn(u) ? [u.msb.sh, 0] : null; // 素材關卡 BOSS
  return r;
}
/* 每隻敵人這回合的減傷，在攻擊前算好，整回合不變。T：{ combo, by 各屬性消除顆數, heal 有沒有消心珠 } */
function foeGuard(u, T) {
  var sk = u.skills || [], has = function (k) { return sk.indexOf(k) >= 0; }, el = u.el || K.BT.foe.el, sh = foeShield(u), cut = 1 - (u.def || 0), rf = has('反傷') ? .15 : 0, need = 0;
  if (sh && T.combo < sh[0]) { need = sh[0]; cut *= sh[1]; }
  if (has('高防禦')) cut *= .5;
  if (has('夢境連結') && u.hp / u.max > .7) cut *= .6;
  mechActive(u).forEach(function (m) { if (m.cut) cut *= m.cut; if (m.need && !(m.need === 'heal' ? T.heal : T.by[m.need])) cut *= .5; rf += m.reflect || 0; }); // 星座守護魔王減傷／指定珠／反彈
  if (u.msb) cut *= msCut(u);
  if (has('屬性盾')) { // 消除敵人屬性的珠才能破盾；沒破盾傷害歸零
    if (!K.BT.foe.shieldDown && T.by[el]) { K.BT.foe.shieldDown = true; $('cgMsg').textContent = ELEMENTS[el].name + '屬性盾已解除！'; }
    if (!K.BT.foe.shieldDown) cut = 0;
  }
  if (has('回復盾') && !T.heal) cut *= .3; // 這回合沒消心珠，傷害打折
  if (u.key === 'guard' && K.BT.foe.stone) cut *= .5;
  if (K.BT.foe.english) cut = 0;
  return { el: el, cut: cut, fire: has('火盾') ? .5 : 1, reflect: rf, need: need };
}
/* 戰鬥階段：input 玩家操作 → match 消珠判定 → cascade 掉落連鎖 → attack 攻擊與回復 → enemy 敵人行動 → 回到 input 或 wave 換波 → over 結算。
   只有 input 可以轉珠、放技能、答題、換目標；moving 是舊名字，由這裡一起更新。 */
function setPhase(p, battle) { battle = battle || K.BT; if (!battle) return; battle.phase = p; battle.moving = p !== 'input'; }
/* 回復演出：隊伍血條上浮綠色 +n */
function healFx(n) {
  var pos = centerOf(document.querySelector('#cgStage .bs-hpbar.team'));
  if (!pos) return;
  var f = document.createElement('div');
  f.className = 'cg-float heal-num';
  f.textContent = '+' + fmt(n);
  f.style.left = pos.x + 'px'; f.style.top = (pos.y - 34) + 'px';
  document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1000);
}
function logStrike(who,enemy,target,n) {
  K.BT.log.unshift({turn:K.BT.turn,who:who,enemy:enemy,target:target,n:n});
  K.BT.log.length=Math.min(5,K.BT.log.length);
  $('attackLog').innerHTML=K.BT.log.map(function(e){
    return '<li class="'+(e.enemy?'hostile':'')+'"><time>T'+e.turn+'</time><span>'+esc(e.who)+' → '+esc(e.target)+'</span><b>'+fmt(e.n)+'</b></li>';
  }).join('');
}
function pickTarget() { // 坦克型優先承受攻擊，沒有坦克就輪流
  var tank = K.BT.party.findIndex(function (p) { return p && p.hp > 0 && p.role === 'tank'; });
  if (tank >= 0) return tank;
  for (var k = 0; k < K.BT.party.length; k++) {
    var i = (K.BT.rr + k) % K.BT.party.length;
    if (live(i)) { K.BT.rr = (i + 1) % K.BT.party.length; return i; }
  }
  return -1;
}
function foeStrike(u, i, base) {
  var t = pickTarget(); if (t < 0) return 0;
  K.BT.target = t;
  orbAnimIn(foeNode(u)); Sfx.foe(u, i, u.aoe ? 'big' : '');
  var n = hitParty(base), total = n;
  logStrike(u.name, true, K.BT.party[t].name, n);
  attackFX(foeNode(u), $('cgTeam').children[t], n);
  if (u.aoe) K.BT.party.forEach(function (p, k) {
    if (k === t || !p || !p.hp) return;
    K.BT.target = k; var m = hitParty(Math.round(base * ORB_CD.aoe)); total += m;
    attackFX(null, $('cgTeam').children[k], m);
  });
  if (u.key === 'bat' || (u.skills || []).includes('吸血')) enemyHeal(u, Math.min(total * .2, u.rec * 2));
  return total;
}
function tickHeroes() { K.BT.party.forEach(function (p) { if (p) p.acd = Math.max(0, p.acd - 1); }); }
// 一般關卡與森林波次的敵人回合（1-1 苔石守衛另見 mossTurn）
function enemyTurn() {
  prepareEnemies();
  var list = enemies().filter(function (u) { return u.hp > 0; }), dmg = 0, aoe = false;
  list = list.filter(function (u) { if (!u.fresh) return true; u.fresh = false; return false; }); // 本回合才登場的怪物不倒數
  list.forEach(function (u) { foePhase(u); u.cd = Math.max(0, u.cd - 1); });
  var cast = [];
  list.forEach(function (u, i) {
    if (K.BT.hp <= 0) return;
    var m = u.msb;
    if (m && m.scd0) { m.scd = Math.max(0, m.scd - 1); if (!m.scd) { m.scd = m.scd0; u.cd = u.cd0; var r = msCast(u, i); dmg += r.dmg; cast.push(r.n); return; } } // 特殊技能取代本回合普通攻擊，避免沒預警的雙重傷害
    if (u.cd) return;
    u.cd = u.cd0; aoe = aoe || u.aoe;
    dmg += foeStrike(u, i, u.skills ? unitAttack(u) : u.atk);
    if (m && m.conv) cast.push(msConv(u, m.conv));
  });
  if (K.BT.hp > 0) enemyRecoveryTurn();
  if (K.BT.opt.waves) showWave();
  if (dmg) Sfx.play('hurt');
  return cast.concat(dmg ? ['敵人攻擊' + (aoe ? '（範圍）' : '') + ' −' + fmt(dmg) + ' HP'] : []).join('・');
}
function waitText(p) { // 角色卡上的等待提示；攻擊演出中（CD 剛重設、還沒 −1）不顯示
  return !p || !p.hp || !p.acd || K.BT.phase === 'attack' ? '' : p.acd === 1 ? '下回合可攻擊' : p.acd + ' 回合後可攻擊';
}
function paintClocks() {
  var nearest=Infinity;
  K.BT.party.forEach(function(p,i){
    if (!p) return;
    var node=$('cgTeam').children[i];
    node.style.setProperty('--charge',p.hp ? (p.acd ? 1-p.acd/p.acd0 : 1)*360+'deg':'0deg');
    node.setAttribute('data-wait', waitText(p));
    node.style.setProperty('--health',100*p.hp/p.max+'%');
    node.querySelector('.rt-hp').textContent=p.hp ? fmt(p.hp) : '倒下';
  });
  enemies().forEach(function(u){
    if (!u.hp || u.cd == null) return;
    nearest=Math.min(u.cd,nearest);
    var node=foeNode(u); if (!node) return;
    var meter=node.querySelector('.foe-cd'), lv=Math.max(1,Math.min(4,u.cd)); // CD 1 紅、2 橘、3 藍、4 以上綠
    if (!meter) {meter=document.createElement('div'); node.appendChild(meter);}
    meter.className='foe-cd c'+lv; meter.style.setProperty('--cc', CD_COLOR[lv]);
    var tag=(u.aoe?'範圍':'')+(u.msb&&u.msb.scd0?(u.aoe?'・':'')+'技能 '+u.msb.scd:'')+(u.skTag?(u.aoe?'・':'')+u.skTag:''); // skTag：盤面干擾技能的預告
    if (u.skTag) meter.className += u.skNow ? ' sk sk1' : ' sk';
    meter.innerHTML='<b>'+u.cd+'</b><span>'+(u.cd<=1?'下回合攻擊':'回合後攻擊')+(tag?'<em>'+tag+'</em>':'')+'</span>';
    meter.title = 'L' + u.lv + '｜攻擊 ' + u.atk + '｜回復 ' + u.rec + '｜治療倒數 ' + u.healCd;
  });
  var panel = document.querySelector('#cgStage .enemy'), details = panel.querySelector('.enemy-level-details');
  if (!details) {
    details = document.createElement('details'); details.className = 'enemy-level-details';
    panel.appendChild(details);
  }
  details.innerHTML = '<summary>敵人等級與詳細能力</summary>' + enemies().map(function (u) {
    var skills = u.skills || [], healing = u.ftype === 'healer' || skills.includes('回血') || skills.includes('群體治療');
    return '<p><b>' + esc(u.name) + ' L' + u.lv + '</b><br>生命 ' + fmt(u.hp) + ' / ' + fmt(u.max || u.hpM) +
      '<br>攻擊 ' + (u.skills ? unitAttack(u) : u.atk) + ' · 回復 ' + u.rec +
      '<br>攻擊倒數 ' + u.cd + ' · 週期 ' + u.cd0 + ' 回合 · 初始 ' + (u.cdInit || u.cd0) +
      (u.msb && u.msb.scd0 ? '<br>技能倒數 ' + u.msb.scd + ' · 週期 ' + u.msb.scd0 + ' 回合' : '') +
      (u.skInfo ? '<br>' + u.skInfo : '') +
      (healing ? '<br>治療倒數 ' + u.healCd + ' · CD ' + u.healCd0 + ' 回合' : '') +
      (ORB_CD.foes[u.ftype].phases.length ? '<br>半血後加速，最低 CD 1' : '') + '</p>';
  }).join('');
  msWarn(panel);
  $('cgFoeCd').textContent=isFinite(nearest)?nearest:'—';
  $('cgFoeCd').className=isFinite(nearest)?'c'+Math.max(1,Math.min(4,nearest)):''; // 存活怪物中最快的攻擊倒數
  $('rtStatus').textContent=K.BT.barrier?'護盾 '+K.BT.barrier:'';
}
function startClock() { prepareEnemies(); paintClocks(); }
function cancelDrag() {
  if (K.drag) { K.drag.moved=false; endDrag(); }
}
function stopClock() {
  if (!K.BT) return;
  clearTimeout(K.BT.autoTimer); cancelDrag();
}
/*@end2*/
return {
  mergeDrop: mergeDrop, skyAssistP: skyAssistP, skyFill: skyFill, GRADES: GRADES, weightedIndex: weightedIndex, dropRates: dropRates, countGroups: countGroups, matchGroups: matchGroups, ORB_CD: ORB_CD, heroRole: heroRole, foeType: foeType, enemyLevel: enemyLevel,
  enemyStats: enemyStats, enemyCdCut: enemyCdCut, staggerCd: staggerCd, prepareEnemy: prepareEnemy, foeCdText: foeCdText, enemies: enemies, prepareEnemies: prepareEnemies, foePhase: foePhase, enemyHeal: enemyHeal, enemyRecoveryTurn: enemyRecoveryTurn, ttAtkM: ttAtkM, initAttackClock: initAttackClock,
  abOn: abOn, starHealM: starHealM, starAtkM: starAtkM, starShield: starShield, starGuard: starGuard, starRain: starRain, starAfterFoe: starAfterFoe, starFollow: starFollow, live: live, healParty: healParty, hitParty: hitParty, foeNode: foeNode,
  heroVolleys: heroVolleys, foeGuard: foeGuard, setPhase: setPhase, healFx: healFx, logStrike: logStrike, foeStrike: foeStrike, tickHeroes: tickHeroes, enemyTurn: enemyTurn, waitText: waitText, paintClocks: paintClocks, startClock: startClock, stopClock: stopClock
};
};
