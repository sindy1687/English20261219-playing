const fs=require('fs'),vm=require('vm'),assert=require('assert');
let handler,updates=[],timers=new Map(),next=0;
function element(){return {isConnected:true,children:[],setAttribute(){},appendChild(e){this.children.push(e);},remove(){},focus(){},querySelector(){return element();},querySelectorAll(){return [];},addEventListener(){},removeEventListener(){}};}
const ctx={window:{},document:{body:element(),activeElement:element(),createElement:element,addEventListener(){},removeEventListener(){}},setTimeout:fn=>{timers.set(++next,fn);return next;},clearTimeout:id=>timers.delete(id),Promise,Object,Error,Array};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync('js/arena.js','utf8'),ctx);
ctx.AstraArena.register({gameId:'reversi',gameName:'test',playerCount:[2,2],initialState:()=>({n:0,turn:'human'}),validMoves:()=>[0],validateAction:(s,u)=>s.turn===u,applyAction:s=>({n:s.n+1,turn:s.n<2?'ai':'human'}),checkWinner:()=>({over:false}),serializeState:JSON.stringify,getAIMove:()=>0,renderGame:(_,fn)=>{handler=fn;return {update:s=>updates.push(s),destroy(){}};}});
(async()=>{
await ctx.AstraArena.openPractice('reversi',{script:()=>Promise.resolve(),esc:x=>x});handler(0);assert.equal(updates.at(-1).turn,'ai');assert.equal(timers.size,1);
function run(){const [id,fn]=timers.entries().next().value;timers.delete(id);fn();}
run();assert.equal(updates.at(-1).n,2);assert.equal(timers.size,1,'AI gets another turn after forced pass');run();assert.equal(updates.at(-1).turn,'human');assert.equal(timers.size,0);
handler(0);ctx.AstraArena.closePractice();assert.equal(timers.size,0,'closing cancels AI timer');
console.log('PASS: AI consecutive turns after automatic passes, return to human, timer cleanup');
})().catch(e=>{console.error(e);process.exitCode=1;});
