// 真正 GAS 程式、記憶體 RTDB/Firestore；不連正式專案。
const fs=require('fs'),path=require('path'),assert=require('assert');
const source=fs.readFileSync(path.join(__dirname,'multi-backend.check.cjs'),'utf8').split('const duel =')[0];
const api=new Function('require','__dirname','process','module',source+';return {M,post,R,set,get,conn,rdy,mv};')(require,__dirname,process,{exports:{}});
const {M,post,R,get,conn,rdy,mv}=api,{user,ctx,vm,props,keys,SID,tick}=M;
vm.runInContext(fs.readFileSync('GAS/星辰對戰競技場.gs','utf8'),ctx);
props.FB_SECRET='SEC';props.FB_URL='https://demo-guild.asia.firebasedatabase.app';props.GUILD_SA=JSON.stringify({client_email:'a@b',private_key:keys.privateKey,project_id:'demo-guild'});
['amy','bob','cat'].forEach(u=>user(u));
assert.equal(post('amy','mpAuth').arenaVersion,1);
assert(!post('amy','mpCreate',{g:'gomoku',arena:1,ranked:true}).success);
assert(!post('amy','mpQuick',{g:'gomoku',arena:1,mode:'ranked'}).success);
let room=post('amy','mpCreate',{g:'gomoku',arena:1,type:'private'});assert(room.success);assert(!get('multiplayer/lobby/'+room.room));
assert(!post('bob','mpJoin',{room:room.room}).success);assert(post('bob','mpJoin',{code:room.code}).success);assert(!post('cat','mpWatch',{room:room.room}).success);
['amy','bob'].forEach(u=>post(u,'mpLeave',{room:room.room}));
room=post('amy','mpCreate',{g:'gomoku',arena:1,type:'friend'});assert(!post('bob','mpJoin',{code:room.code}).success,'code cannot bypass arena friendship');post('amy','mpLeave',{room:room.room});
function start(){const x=post('amy','mpQuick',{g:'gomoku',arena:1});conn(x.room,'amy');const y=post('bob','mpQuick',{g:'gomoku',arena:1});assert.equal(x.room,y.room);conn(x.room,'bob');assert(post('amy','mpStart',{room:x.room}).success);tick(5000);return x.room;}
let id=start();assert(post('cat','mpWatch',{room:id}).success);assert(!post('amy','mpWatch',{room:id}).success);assert.equal(post('cat','mpWatchList',{g:'gomoku'}).list.length,1);
assert(!post('cat','mpResign',{room:id}).success);assert(!post('cat','mpDraw',{room:id,op:'request'}).success);
assert(post('amy','mpDraw',{room:id,op:'request'}).success);assert(!post('amy','mpDraw',{room:id,op:'accept'}).success);assert(post('bob','mpDraw',{room:id,op:'decline'}).success);
assert(post('amy','mpDraw',{room:id,op:'request'}).success);tick(31000);assert(!post('bob','mpDraw',{room:id,op:'accept'}).success);
assert(post('amy','mpDraw',{room:id,op:'request'}).success);let result=post('bob','mpDraw',{room:id,op:'accept'});assert(result.over);assert.equal(result.result.why,'agreed');
const archive=()=>ctx.gdRead(['arenaV1_matches/'+R(id).meta.matchId])[0];assert.equal(archive().rated,false);assert.equal(archive().gameId,'gomoku');
assert(!JSON.stringify(archive()).includes('tok-'));const archivedAt=archive().endedAt;tick(1000);post('amy','mpEnd',{room:id});assert.equal(archive().endedAt,archivedAt);
['amy','bob'].forEach(u=>post(u,'mpLeave',{room:id}));
id=start();for(const move of [200,201,203,207,10,25,40,71,90,113,0,100,1,102,2,104,3,106,4]){tick(5000);mv(id,move);}result=post('amy','mpEnd',{room:id});assert(result.over);assert.equal(result.result.why,'five');assert.equal(result.result.coin[result.result.win],15);assert.equal(Math.abs(result.result.pts[result.result.win]),12,'full games pay the shared 星光遊樂幣 and rating, capped daily');assert(archive().actions.length>=10);
['amy','bob'].forEach(u=>post(u,'mpLeave',{room:id}));
id=start();result=post('amy','mpResign',{room:id});assert(result.over);assert.equal(result.result.win,SID.bob);assert.equal(result.result.why,'resign');
console.log('PASS: arena quick match, private and friend permissions, spectators, no ranked bypass, draw consent and expiry, resignation, Firestore replay, idempotence, no casual ranked rewards');
