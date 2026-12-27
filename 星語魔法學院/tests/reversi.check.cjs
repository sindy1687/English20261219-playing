const fs=require('fs'),vm=require('vm'),assert=require('assert'),R=require('../games/reversi/rules.js');
let s=R.initialState(['human','ai']);assert.deepEqual(R.validMoves(s),[19,26,37,44]);assert.deepEqual(s.counts,[2,2]);assert(!R.validateAction(s,'ai',19));assert(!R.validateAction(s,'human','19'));assert(!R.validateAction(s,'human',27));assert(!R.validateAction(s,'human',0));
const original=JSON.stringify(s);s=R.applyAction(s,'human',19);assert.equal(s.board[27],0);assert.deepEqual(s.counts,[4,1]);assert.equal(s.turn,'ai');assert.equal(JSON.stringify(R.initialState(['human','ai'])),original);
const b=Array(64).fill(-1),center=27;for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){b[(3+dy)*8+3+dx]=1;b[(3+2*dy)*8+3+2*dx]=0;}assert.equal(R.flips(b,center,0).length,8);
const edge=Array(64).fill(-1);edge[7]=1;edge[6]=0;assert.deepEqual(R.flips(edge,8,0),[],'no horizontal wrap across row boundary');assert.throws(()=>R.applyAction(s,'human',20));
const ctx={window:{}};ctx.window=ctx;vm.createContext(ctx);for(const f of ['js/arena.js','games/reversi/rules.js','games/reversi/arena.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx);const game=ctx.AstraArena.get('reversi');assert(game);
let passed=0,early=0,seed=17;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
for(let match=0;match<100;match++){
  let state=R.initialState(['a','b']),steps=0;
  while(!state.over){const legal=R.validMoves(state);assert(legal.length,'automatic passes must leave an actionable turn');const cell=match<12?game.getAIMove(state,state.turn):legal[Math.floor(random()*legal.length)];assert(legal.includes(cell));const before=JSON.stringify(state);const next=R.applyAction(state,state.turn,cell);assert.equal(JSON.stringify(state),before);assert.equal(next.counts[0]+next.counts[1],state.counts[0]+state.counts[1]+1);if(next.passed)passed++;state=next;assert(++steps<=60);}
  assert.equal(R.moves(state.board,0).length,0);assert.equal(R.moves(state.board,1).length,0);assert.deepEqual(R.validMoves(state),[]);assert.equal(state.winner,state.counts[0]===state.counts[1]?'':state.players[state.counts[0]>state.counts[1]?0:1]);
  if(state.counts[0]+state.counts[1]<64)early++;
  const saved=JSON.parse(R.serializeState(state));const replay=saved.actions.reduce((st,a)=>R.applyAction(st,a.uid,a.m),R.initialState(saved.players));assert.deepEqual(replay,state);
}
assert(passed>0,'exercise forced passes');assert(early>0,'exercise endings before full board');
const tied={...R.initialState(['a','b']),board:Array.from({length:64},(_,i)=>i%2),counts:[32,32],over:true,winner:'',turn:''};assert.equal(R.checkWinner(tied).winner,'');assert.equal(game.getAIMove(tied,'a'),null);
console.log('PASS: opening moves, 8-direction flips, illegal actions, immutable state, 100 complete games, AI, '+passed+' automatic passes, '+early+' early endings, result counts and replay');
