const fs=require('fs'),vm=require('vm'),assert=require('assert');
(async()=>{
 for(const file of ['js/cardgame.js','星語魔法學院/js/cardgame.js']){
  const source=require('./cg-src.cjs')(file),storage=new Map(),wallets={},locks=new Map();
  let user='alice',now=Date.parse('2026-12-20T15:59:59Z'),awards=[];
  const ctx={S:{user:'',inv:null},Date:class extends Date{static now(){return now;}},JSON,
   A:{user:()=>user,wallet:{add(k,n){(wallets[user]||=( {}))[k]=(wallets[user]?.[k]||0)+n;awards.push({user,k,n});}},toast(){}},
   key:n=>'zodiac_cg_'+n+'_'+user,localStorage:{getItem:k=>storage.get(k)||null},setTimeout(){},
   window:{navigator:{locks:{request(key,fn){const p=(locks.get(key)||Promise.resolve()).then(fn);locks.set(key,p.catch(()=>{}));return p;}}}}
  };
  ctx.load=()=>{ctx.S.user=user;ctx.S.inv=JSON.parse(storage.get(ctx.key('inv'))||'{}');};
  ctx.save=()=>storage.set(ctx.key('inv'),JSON.stringify(ctx.S.inv));
  vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('function dailySignIn()'),source.indexOf('function open(page)')),ctx);
  await Promise.all([ctx.dailySignIn(),ctx.dailySignIn(),ctx.dailySignIn()]);
  assert.equal(awards.length,1);assert.equal(wallets.alice.wishTicket,1);
  ctx.S.inv=null;await ctx.dailySignIn();assert.equal(awards.length,1,'refresh does not duplicate rewards');
  now+=1000;await ctx.dailySignIn();assert.equal(wallets.alice.starGem,20,'Taipei midnight starts the odd-day gem reward');
  await ctx.dailySignIn();assert.equal(awards.length,2);
  user='bob';storage.set(ctx.key('inv'),JSON.stringify({signDay:'2026-12-21'}));await ctx.dailySignIn();
  assert.equal(awards.length,2,'legacy claims remain claimed after upgrade');
  now=Date.parse('2026-12-22T00:00:00+08:00');await ctx.dailySignIn();assert.equal(wallets.bob.wishTicket,1,'accounts have independent claims');
  const count=awards.length;user='';await ctx.dailySignIn();assert.equal(awards.length,count,'no guest rewards');
  new vm.Script(source);console.log('PASS '+file+': daily reward types, midnight, repeated/concurrent claims, refresh, migration and account isolation');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
