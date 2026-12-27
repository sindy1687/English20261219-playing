const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync('js/multi.js','utf8'),park=fs.readFileSync('js/park.js','utf8');
let calls=[],practice=0,onlineOpens=0,modal='';
const ctx={Promise,Object,Error,me:{uid:'old',cls:''},gid:'gomoku',R:null,cache:{},ov:{hidden:false},busy:0,dlg:null,
  X:{api:async(action,payload)=>{calls.push({action,payload});return {room:'room1234'};},toast:message=>{throw Error(message);}},
  W:{AstraArena:{openPractice:async()=>{practice++;}},ZPark:{_x:{}}},ZMulti:{open(){onlineOpens++;}},
  wait:fn=>fn(),enter:()=>{ctx.R={};},err:e=>{throw e;},modal:h=>{modal=h;},esc:x=>x,G:()=>({turn:[15,30,60]}),game:()=>({name:'gomoku'}),
  $:selector=>({dataset:{v:selector.includes('type')?'public':'30'}}),cloudOn:()=>false,toast(){},script:()=>Promise.resolve(),style:()=>Promise.resolve()};
vm.createContext(ctx);
vm.runInContext(source.slice(source.indexOf('  function arenaReady('),source.indexOf('  function now('))+source.slice(source.indexOf('  function make('),source.indexOf('  function inv('))+source.slice(source.indexOf('  function click('),source.indexOf('  W.ZMulti =')),ctx);
vm.runInContext(park.slice(park.indexOf('  function multi('),park.indexOf('  function party(')),ctx);
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
await ctx.click('quick');assert.equal(calls[0].action,'mpQuick');assert(!('arena' in calls[0].payload),'old backend quick match must remain usable');
ctx.make();assert(!modal.includes('data-v="private"'));assert(modal.includes('data-v="friend"'));
await ctx.click('create');assert.equal(calls[1].action,'mpCreate');assert(!('arena' in calls[1].payload));
ctx.me={uid:'new',arenaVersion:1};await ctx.click('quick');assert.equal(calls[2].payload.arena,1);ctx.make();assert(modal.includes('data-v="private"'));
ctx.click('arena-select','gomoku');assert(modal.includes('data-m="practice"'));assert(modal.includes('data-m="quick"'));
await ctx.click('create');assert.equal(calls[3].payload.arena,1);
ctx.me=null;await ctx.click('practice');assert.equal(practice,1,'practice works after auth failure');
ctx.multi('gomoku');await tick();assert.equal(practice,2,'local account can play AI without Firebase');assert.equal(onlineOpens,0);assert.equal(ctx.busy,0);
ctx.cloudOn=()=>true;ctx.multi('gomoku');await tick();assert.equal(onlineOpens,1);
console.log('PASS: legacy quick match and create, capability-specific room types, new backend payload, AI after auth failure, local-account AI, cloud entry');
})().catch(e=>{console.error(e);process.exitCode=1;});
