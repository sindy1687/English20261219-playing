const fs=require('fs'),vm=require('vm'),assert=require('assert');
const ctx={window:{},console};ctx.window=ctx;vm.createContext(ctx);
for(const file of ['games/gomoku/rules.js','js/arena.js','games/gomoku/arena.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
const arena=ctx.AstraArena,g=arena.get('gomoku');
assert(g);assert.equal(arena.catalog.length,20);assert.equal(arena.catalog.filter(x=>x.available).length,2);assert.equal(arena.catalog.filter(x=>x.online).length,2);
assert.throws(()=>arena.register({gameId:'chess'}));
let state=g.initialState(['a','b']);assert.equal(g.validMoves(state).length,225);assert(!g.validateAction(state,'b',0));assert(!g.validateAction(state,'a',-1));assert(!g.validateAction(state,'a','0'));
const initial=g.serializeState(state);state=g.applyAction(state,'a',0);assert.equal(JSON.parse(initial).actions.length,0,'pure state transitions');assert(!g.validateAction(state,'b',0));
assert.throws(()=>g.applyAction(state,'b',0));
state=g.initialState(['a','b']);[0,100,1,102,2,104,3,106,4].forEach(move=>state=g.applyAction(state,state.turn,move));
assert.equal(g.checkWinner(state).winner,'a');assert.equal(g.validMoves(state).length,0);assert.equal(g.serializeState(state),JSON.stringify({version:1,gameId:'gomoku',players:['a','b'],rule:state.rule,actions:state.actions}));
let s=g.initialState(['human','ai']);[0,100,1,102,2,104,3].forEach(m=>s=g.applyAction(s,s.turn,m));assert.equal(g.getAIMove(s,'ai'),4,'AI blocks immediate win');
s=g.initialState(['ai','human']);[0,100,1,102,2,104,3,106].forEach(m=>s=g.applyAction(s,s.turn,m));assert.equal(g.getAIMove(s,'ai'),4,'AI takes immediate win');
for(let i=0;i<8;i++){s=g.initialState(['a','b']);for(let n=0;n<70&&!g.checkWinner(s).over;n++){const m=g.getAIMove(s,s.turn);assert(g.validateAction(s,s.turn,m));s=g.applyAction(s,s.turn,m);}}
const cards=arena.cards(x=>x,'gomoku');assert.equal((cards.match(/<article/g)||[]).length,20);assert.equal((cards.match(/<button/g)||[]).length,2,'only playable games have buttons');assert(cards.includes('data-m="arena-select" data-v="reversi"'));
console.log('PASS: module contract, 20-game catalog, preserved gomoku rules, legal and immutable moves, win, AI defense, AI self-play, serialization');
