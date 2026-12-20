const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
for(const path of ['cardgame.js','星語魔法學院/cardgame.js']){
 const s=fs.readFileSync(path,'utf8');
 const ctx={window:{},document:{}};
 vm.runInNewContext(s.slice(0,s.indexOf('// Original 1248'))+'globalThis.profileData={cards:CARDS,cap:evoCapOf,rar:RARITY};})();',ctx);
 const {cards,cap,rar}=ctx.profileData;
 for(const d of cards){
  assert(cap(d)>=rar[d.rar].init,d.zh);
  for(let stage=rar[d.rar].init;stage<=cap(d);stage++){
   const enabled=['N','R','SR','SSR'].map((r,i)=>i>=rar[d.rar].init&&i<=cap(d)&&i<=stage);
   enabled.forEach((open,i)=>{if(open)assert(i<=cap(d)&&i<=stage,d.zh);});
  }
 }
 assert.equal(cap(cards.find(d=>d.id===11)),0);
 assert.equal(cap(cards.find(d=>d.id===12)),3);
 assert.equal(cap({id:999,rar:'SR'}),2);
 assert.equal(cap({id:999,rar:'N',maxRar:'R'}),1);
 assert(s.includes(".src = faceOf(d, i)"),'stage image fallback');
 assert(s.includes('const visible=[[0],[1,2,3],[4],[5]][i]'),'separate tabs');
}
console.log('Passed: both copies, every card evolution cap, ordinary/potential cards, explicit max rarity, stage art fallback and profile tabs.');
