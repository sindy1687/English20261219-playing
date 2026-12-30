const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

for (const file of ['js/cardgame.js', '星語魔法學院/js/cardgame.js']) {
  const source = require('./cg-src.cjs')(file);
  const context = vm.createContext({console});
  // Execute the actual battle rules without starting the browser application.
  const rules = source.slice(source.indexOf('var ORB_CD ='), source.indexOf('function heroRole('));
  const levels = source.slice(source.indexOf('var ENEMY_LEVEL ='), source.indexOf('function initAttackClock('));
  const func = name => {
    const start = source.indexOf('function ' + name + '(');
    assert.ok(start >= 0, name);
    const next = source.indexOf('\nfunction ', start + 1);
    return source.slice(start, next);
  };
  vm.runInContext(`var BCFG={diffHp:[.5,1,2.5],diffAtk:[.5,1,1.8]};
    var BT={opt:{lv:1,diff:1},foe:{units:[]}};
    var MOSS_UNITS={slime:['史萊姆','water',1200,180,3,'黏液','mon-slime'],
      bat:['蝙蝠','dark',1500,320,2,'吸血','mon-dark'],
      guard:['守衛','wood',9000,480,3,'震地','mon-golem-moss']};
    ${rules}\n${func('foeType')}\n${levels}\n${func('diffIdx')}\n${func('enemyUnit')}\n${func('mossUnit')}
    var DIFFS=[0,1,2]; function bossMech(){return [];}`, context);
  const run = code => vm.runInContext(code, context);
  const value = code => JSON.parse(JSON.stringify(run(code)));
  assert.deepEqual(value('enemyStats(1,"mob",1)'), {hp:1000,atk:100,rec:50});
  assert.deepEqual(value('enemyStats(5,"mob",1)'), {hp:2000,atk:160,rec:90});
  assert.deepEqual(value('enemyStats(10,"mob",1)'), {hp:3250,atk:235,rec:140});
  assert.deepEqual(value('enemyStats(5,"heavy",1)'), {hp:3000,atk:256,rec:45});
  assert.deepEqual(value('enemyStats(5,"mob",2)'), {hp:5000,atk:288,rec:90});
  assert.equal(run('enemyLevel(Infinity)'), 1);
  for (const [lv, cd] of [[1,3],[4,3],[5,2],[14,2],[15,2],[150,2]]) {
    assert.equal(run(`enemyUnit(['怪物',0,[],${lv}]).cd`), cd);
  }
  assert.equal(run('enemyUnit(["治療師",0,[],10,"healer"]).healCd0'), 3);
  assert.equal(run('mossUnit("bat",5).cd'), 2);
  assert.equal(run('mossUnit("guard",3).max'), 6000);
  run(`function showMoss(){} function drawBoard(){}
    ${func('mossWave')}
    BT.opt.lv=7; BT.opt.waves=[['slime','bat']]; mossWave(0);`);
  assert.deepEqual(value('BT.foe.units.map(function(u){return u.lv;})'), [7,7], 'wave array indices must not become enemy levels');
  run('BT.opt.lv=1;');
  run('var boss=enemyUnit(["BOSS",4,[],5]); boss.hp=boss.max*.49; foePhase(boss);');
  assert.equal(run('boss.cd0'), 2);
  run('boss.hp=boss.max; foePhase(boss);');
  assert.equal(run('boss.cd0'), 2, 'healing must not cancel rage');
  run('boss.hp=boss.max*.24; foePhase(boss);');
  assert.equal(run('boss.aoe'), true);
  run('var fastBoss=enemyUnit(["BOSS",4,[],15]); fastBoss.hp=1; foePhase(fastBoss);');
  assert.equal(run('fastBoss.cd0'), 1);
  run('var healer=enemyUnit(["治療師",0,[],5,"healer"]); healer.hp=100; BT.foe.units=[healer];');
  run('enemyRecoveryTurn(); enemyRecoveryTurn(); enemyRecoveryTurn();');
  assert.equal(run('healer.hp'), 100);
  run('enemyRecoveryTurn();');
  assert.equal(run('healer.hp'), 460);
  assert.equal(run('healer.healCd'), 4);
  run('healer.hp=healer.max; healer.healCd=1; enemyRecoveryTurn();');
  assert.equal(run('healer.hp'), run('healer.max'));
  assert.equal(run('healer.healCd'), 4, 'full health still consumes skill CD');
  run('var dead=enemyUnit(["倒下",0,[]]); dead.hp=0; healer.skills=["群體治療"]; healer.hp=1; healer.healCd=1; BT.foe.units=[healer,dead]; enemyRecoveryTurn();');
  assert.equal(run('dead.hp'), 0);
  assert.equal(run('healer.hp'), 181);
  run('var ordinary=enemyUnit(["小怪",0,[]]); ordinary.hp=1; BT.foe.units=[ordinary]; for(var i=0;i<8;i++) enemyRecoveryTurn();');
  assert.equal(run('ordinary.hp'), 1, 'REC does not grant passive healing');
  // Actual strike uses damage after shields, and respects the REC cap.
  run(`var strikeDamage=50;
    function pickTarget(){return 0;} function orbAnimIn(){} function foeNode(){return null;} var Sfx={foe(){},play(){},rage(){}};
    function hitParty(){return strikeDamage;} function logStrike(){} function attackFX(){}
    function $(){return {children:[{}]};} BT.party=[{name:'玩家',hp:9999}];
    ${func('foeStrike')}
    var bat=mossUnit('bat',1); bat.hp=100; foeStrike(bat,0,100);`);
  assert.equal(run('bat.hp'), 110);
  run('strikeDamage=99999; foeStrike(bat,0,99999);');
  assert.equal(run('bat.hp'), 160, 'L1 swift REC 25 caps lifesteal at 50');
  run(`var hits=0; function hitParty(){hits++; return 50;} function fmt(n){return String(n);}
    function showWave(){BT.foe.hp=BT.foe.units.reduce(function(n,u){return n+u.hp;},0);}
    var Sfx={play:function(){},foe:function(){},rage:function(){}};
    ${func('unitAttack')}
    ${func('enemyTurn')}
    BT.hp=9999; BT.opt.waves=[[]];
    var fighter=enemyUnit(['戰士',0,[],5]); BT.foe.units=[fighter];
    enemyTurn();`);
  assert.equal(run('hits'), 0);
  assert.equal(run('fighter.cd'), 1);
  run('enemyTurn();');
  assert.equal(run('hits'), 1);
  assert.equal(run('fighter.cd'), 2, 'attack resets its independent clock');
  // 同一波的初始 CD 錯開；頭目的 CD 保留；整波不會都是 CD 1。
  const wave = specs => value(`(function(){var u=${JSON.stringify(specs)}.map(enemyUnit); staggerCd(u); return u.map(function(x){return [x.cdInit,x.cd,x.cd0];});})()`);
  assert.deepEqual(wave([['a',0,[],1],['b',0,[],1],['c',0,[],1]]), [[3,3,3],[1,1,3],[2,2,3]]);
  assert.deepEqual(wave([['a',2,[],15],['b',2,[],15],['c',2,[],15]]), [[4,4,2],[2,2,2],[3,3,2]], '菁英的初始 CD 在 2～4');
  assert.deepEqual(wave([['a',0,[],1,null,{cd:1,cdAuto:1,fix:1}],['b',0,[],1,null,{cd:1,cdAuto:1,fix:1}]]).map(x=>x[2]), [1,2]);
  const mixed = wave([['王',4,[],1,'boss',{cd:2,cd1:3,fix:1}],['b',0,[],1]]);
  assert.deepEqual(mixed[0], [3,3,2]); assert.notEqual(mixed[1][0], 3);
  run('var f1=enemyUnit(["甲",0,[],1]), f2=enemyUnit(["乙",0,[],1]); f2.fresh=true; f1.cd=1; BT.foe.units=[f1,f2]; hits=0; enemyTurn();');
  assert.deepEqual(value('[hits,f1.cd,f2.cd]'), [1,3,3], 'attack resets only its own CD; a summoned unit does not tick on arrival');
  console.log(file + ': enemy levels, CD, phases, healing and lifesteal passed');
}
