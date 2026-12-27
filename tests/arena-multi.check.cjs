// 2～4 人多人和 2 對 2 團隊戰後端測試：真正的 GAS 程式＋記憶體 RTDB/Firestore，不連正式專案。
const fs=require('fs'),path=require('path'),assert=require('assert');
const source=fs.readFileSync(path.join(__dirname,'multi-backend.check.cjs'),'utf8').split('const duel =')[0];
const api=new Function('require','__dirname','process','module',source+';return {M,post,R,set,get,conn,rdy,mv};')(require,__dirname,process,{exports:{}});
const {M,post,R,set,get,conn,rdy}=api,{user,ctx,vm,props,keys,SID,tick}=M;
vm.runInContext(fs.readFileSync('GAS/星辰對戰競技場.gs','utf8'),ctx);
props.FB_SECRET='SEC';props.FB_URL='https://demo-guild.asia.firebasedatabase.app';props.GUILD_SA=JSON.stringify({client_email:'a@b',private_key:keys.privateKey,project_id:'demo-guild'});
['amy','bob','cat','dan','eve'].forEach(u=>user(u));
const names={};Object.keys(SID).forEach(u=>names[SID[u]]=u);
/* 依 state.L 寫一手（和瀏覽器 multi.js 的送法一樣：actions、board、turn 三個位置一起寫） */
const mv=(id,m,by)=>{const s=R(id).state,n=s.turn.n,u=s.turn.uid,L=s.L||2;set('multiplayer/rooms/'+id+'/actions/'+n,{uid:u,by:by||u,m:String(m),at:M.now()});if(m!=='pass')set('multiplayer/rooms/'+id+'/state/board/'+m,n);set('multiplayer/rooms/'+id+'/state/turn',{uid:s.order[(n+1)%L],n:n+1,at:M.now()});};
const seat=u=>{const b={n:'星辰AI・'+u,ch:'cat',seat:0,ready:true,bot:true};return b;};
const room=(a,extra)=>{const x=post(a,'mpCreate',Object.assign({g:'gomoku',arena:1,type:'public'},extra));assert(x.success,JSON.stringify(x));return x;};
const roomG=(a,extra)=>{const x=post(a,'mpCreate',Object.assign({g:'reversi',arena:1,type:'public'},extra));assert(x.success,JSON.stringify(x));return x;};
const join=(id,u)=>{const j=post(u,'mpJoin',{room:id});assert(j.success,u+':'+JSON.stringify(j));conn(id,u);rdy(id,u);};
const play=id=>{const s=post(R(id).meta.hostUid===SID.amy?'amy':names[R(id).meta.hostUid],'mpStart',{room:id});assert(s.success,JSON.stringify(s));tick(5000);};
const playN=(id,cells,sec)=>cells.forEach(c=>{tick((sec||5)*1000);mv(id,c);});

/* 一、房間設定：合法人數 2/3/4，其他拒絕 */
assert(post('amy','mpCreate',{g:'gomoku',arena:1,max:5}).success===false);
assert(post('amy','mpCreate',{g:'gomoku',arena:1,mode:'team',max:3}).success===false,'team needs 4');
assert(post('amy','mpCreate',{g:'gomoku',arena:1,size:17}).success===false);
assert(post('amy','mpCreate',{g:'gomoku',arena:1,bo:2}).success===false);
let x=room('amy',{max:3});assert.equal(R(x.room).meta.maxPlayers,3);assert.equal(R(x.room).meta.size,19);assert.equal(R(x.room).meta.mode,'ffa');
assert(post('amy','mpLeave',{room:x.room}).success);
x=room('amy',{max:4,mode:'team'});assert.equal(R(x.room).meta.mode,'team');assert.equal(R(x.room).meta.size,19);
assert(post('amy','mpLeave',{room:x.room}).success);

/* 二、三人混戰：座位依加入順序、19×19、輪流 A→B→C */
x=room('amy',{max:3});conn(x.room,'amy');rdy(x.room,'amy');join(x.room,'bob');join(x.room,'cat');
assert.equal(post('dan','mpJoin',{room:x.room}).success,false,'滿了');
assert.equal(R(x.room).meta.roomType,'public');assert(get('multiplayer/lobby/'+x.room)===null,'滿了就不在清單');
play(x.room);let s=R(x.room).state;assert.equal(s.L,3);assert.equal(s.size,19);assert.deepEqual(s.order,[SID.amy,SID.bob,SID.cat]);
mv(x.room,180);assert.equal(R(x.room).state.turn.uid,SID.bob);mv(x.room,20);assert.equal(R(x.room).state.turn.uid,SID.cat);mv(x.room,200);assert.equal(R(x.room).state.turn.uid,SID.amy,'輪回流轉回第一位');
/* 中途離開：遊戲暫停一拍、出局者保留座位、之後輪到一律跳過 */
let r=post('cat','mpLeave',{room:x.room});assert.equal(r.over,false);assert.equal(R(x.room).state.out[SID.cat],'leave');
assert.equal(get('multiplayer/who/'+SID.cat),null,'出局的人不綁房間');
assert.equal(post('cat','mpCreate',{g:'gomoku'}).success,true,'出局的人可以開新房間');post('cat','mpLeave',{room:post('cat','mpAuth').room});
mv(x.room,'pass');mv(x.room,181);mv(x.room,'pass',SID.amy); // amy 跳過、bob 落子、輪到出局中的 cat 由別人代送跳過
assert.equal(R(x.room).state.turn.uid,SID.amy);
/* 組一局確定的五連：order[0] 在第一列連五 */
const RQ=ctx.MP_R.gomoku;let s0o=R(x.room).state.order;
set('multiplayer/rooms/'+x.room+'/actions',null);set('multiplayer/rooms/'+x.room+'/state/board',null);set('multiplayer/rooms/'+x.room+'/state/turn',{uid:s0o[0],n:0,at:M.now()});
playN(x.room,[0,100,101,1,110,111,2,120,121,3,130,131,4,140,141]);
r=post('bob','mpEnd',{room:x.room});assert(r.over);assert.equal(r.result.win,SID.amy);assert.equal(r.result.why,'five');assert.deepEqual(r.result.wins,[SID.amy]);
assert.equal(r.result.coin[SID.amy],15);assert.equal(r.result.coin[SID.bob],6);assert.equal(r.result.coin[SID.cat],0,'中途離開的人沒有獎勵');
assert.equal(R(x.room).meta.series.games,1);assert.equal(R(x.room).meta.series.pts[SID.amy],1);assert.equal(R(x.room).meta.series.done,true,'單局賽一局定勝負');
['amy','bob'].forEach(u=>post(u,'mpLeave',{room:x.room}));

/* 三、三人混戰：一人斷線 120 秒出局、最後一人獲勝；長對局有獎勵 */
x=room('amy',{max:3});conn(x.room,'amy');rdy(x.room,'amy');join(x.room,'bob');join(x.room,'cat');play(x.room);
const s0=R(x.room).state.order;
playN(x.room,[200,201,203,207,10,25,40,71,90,113].concat([0,1,2])); // 13 手散棋
conn(x.room,'cat',0);tick(121e3);r=post('amy','mpEnd',{room:x.room});
assert.equal(r.over,false);assert.equal(R(x.room).state.out[SID.cat],'gone');assert.equal(R(x.room).meta.paused,false,'出局不影響其他人繼續');
assert.equal(post('cat','mpAuth').room,'','斷線出局的人不再有對局');
conn(x.room,'bob',0);tick(121e3);r=post('amy','mpEnd',{room:x.room});
assert(r.over);assert.equal(r.result.win,SID.amy);assert.equal(r.result.why,'gone');
assert.equal(r.result.coin[SID.amy],15);assert.equal(r.result.coin[SID.bob],0);assert.equal(r.result.coin[SID.cat],0,'斷線出局沒有獎勵');
assert.equal(r.result.coin[SID.eve],undefined,'場外的人沒有獎勵');
assert.equal(r.result.pts[SID.amy]>0,true);assert.equal(r.result.pts[SID.bob]<0,true);assert.equal(r.result.pts[SID.cat]<0,true);
assert.equal(r.result.team,-1);
['amy','bob'].forEach(u=>post(u,'mpLeave',{room:x.room}));

/* 四、三次逾時出局 */
x=room('amy',{max:3});conn(x.room,'amy');rdy(x.room,'amy');join(x.room,'bob');join(x.room,'cat');play(x.room);
// 讓第一位玩家連續逾時三次：其他人代送 pass（規則上需等到逾時，這裡直接寫紀錄）
const ord0=R(x.room).state.order;
for(let i=0;i<12;i++){mv(x.room,R(x.room).state.turn.uid===ord0[0]?'pass':300+i);tick(31e3);}
r=post('bob','mpEnd',{room:x.room});assert.equal(r.over,false);assert.equal(R(x.room).state.out[R(x.room).state.order[0]],'timeout');
for(let i=0;i<9;i++){mv(x.room,'pass');tick(31e3);}
r=post('bob','mpEnd',{room:x.room});assert(r.over);assert.equal(r.result.why,'timeout');assert.equal(r.result.win,R(x.room).state.order[2]);
['amy','bob'].forEach(u=>post(u,'mpLeave',{room:x.room}));post('cat','mpLeave',{room:x.room});

/* 五、2 對 2：分隊、同色五連全隊隊獲勝、戰績獨立 */
x=room('amy',{max:4,mode:'team'});conn(x.room,'amy');rdy(x.room,'amy');join(x.room,'bob');join(x.room,'cat');
assert.equal(R(x.room).players[SID.amy].team,0);assert.equal(R(x.room).players[SID.bob].team,1);assert.equal(R(x.room).players[SID.cat].team,0,'自動平衡分隊');
assert(post('cat','mpTeam',{room:x.room}).success,'開局前可以換隊');assert.equal(R(x.room).players[SID.cat].team,1);assert.equal(R(x.room).players[SID.bob].ready,false,'換隊後重新準備');
assert.equal(post('bob','mpTeam',{room:x.room,uid:SID.cat}).success,false,'不能幫別人換隊');
join(x.room,'dan');assert.equal(R(x.room).players[SID.dan].team,0);
assert.equal(post('eve','mpJoin',{room:x.room}).success,false);
assert.equal(post('cat','mpTeam',{room:x.room}).success,false,'另一隊滿了不能換');
['amy','bob','cat','dan'].forEach(u=>rdy(x.room,u));
play(x.room);s=R(x.room).state;assert.deepEqual(s.team,[0,1,0,1]);assert.deepEqual(s.order,[SID.amy,SID.bob,SID.dan,SID.cat],'隊伍交替輪流');
assert.equal(post('amy','mpTeam',{room:x.room}).success,false,'開始後不能換隊');
playN(x.room,[0,100,110,120,1,101,111,121,2,102,112,122,3,103,113,123,4]);r=post('bob','mpEnd',{room:x.room});
assert(r.over);assert.equal(r.result.team,0);assert.deepEqual(r.result.wins,[SID.amy,SID.dan],'任一隊員五連、全隊獲勝');
const stats=post('dan','mpMine').stats;assert.equal(stats.filter(q=>q.g==='gomoku.team').length,1,'2 對 2 獨立戰績');assert.equal(stats.filter(q=>q.g==='gomoku').length,0,'不算進雙人經典');
assert.equal(post('eve','mpRank',{g:'gomoku',mode:'team'}).list.length>=4,true);
['amy','bob','cat','dan'].forEach(u=>post(u,'mpLeave',{room:x.room}));

/* 六、電腦補位：人數不夠可加 AI；電腦的每一手雲端用同一套 AI 重算 */
x=room('amy',{max:3});conn(x.room,'amy');rdy(x.room,'amy');join(x.room,'bob');
assert(post('amy','mpBot',{room:x.room,add:1}).success);assert.equal(R(x.room).players.bot1.bot,true);assert.equal(R(x.room).players.bot1.ready,true);
assert.equal(post('amy','mpBot',{room:x.room,add:1}).success,false,'滿了不能再補');
assert.equal(post('bob','mpBot',{room:x.room,add:1}).success,false,'只有房主能補');
play(x.room);s=R(x.room).state;assert(s.bots&&s.bots.bot1);
let order=s.order,rule={size:19,team:null,bots:s.bots};
// 依 AI 替電腦下：先查輪到誰，電腦就幫它下 ai() 算出的位置
const aiMove=id=>{const st=R(id).state,n=st.turn.n,u=st.turn.uid,S2=RQ.replay(st.order,Object.keys(R(id).actions||{}).sort((a,b)=>a-b).map(k=>R(id).actions[k]),rule,{trust:1});const m=RQ.ai(S2,st.order,rule,st.order.indexOf(u));mv(id,m,SID.amy);};
// amy 的第一手：輪到誰就誰下
for(let i=0;i<6;i++){const st=R(x.room).state;if(st.turn.uid==='bot1')aiMove(x.room);else mv(x.room,50+i*3);}
r=post('bob','mpEnd',{room:x.room});assert.equal(r.over,false);
// 故意替電腦亂下：重播不合法 → 整局不計
for(let i=0;i<6;i++){const st=R(x.room).state;if(st.turn.uid==='bot1')mv(x.room,300+i,SID.amy);else mv(x.room,60+i*3);}
r=post('bob','mpEnd',{room:x.room});assert(r.over);assert.equal(r.result.why,'void','替電腦亂下，雲端重算抓得到');
['amy','bob'].forEach(u=>post(u,'mpLeave',{room:x.room}));

/* 七、只有一位真人＋電腦：不發獎勵 */
x=room('amy',{max:2});conn(x.room,'amy');rdy(x.room,'amy');post('amy','mpBot',{room:x.room,add:1});play(x.room);
r=post('amy','mpResign',{room:x.room});assert(r.over);assert.equal(r.result.win,'bot1','真人投降，只剩電腦獲勝');
assert.equal(r.result.coin[SID.amy]||0,0,'真人不到兩位不發獎勵');
post('amy','mpLeave',{room:x.room});

/* 八、三局積分賽：輪替先手、率先兩勝結束 */
x=room('amy',{max:3,bo:3});conn(x.room,'amy');rdy(x.room,'amy');join(x.room,'bob');join(x.room,'cat');play(x.room);
const first=R(x.room).state.order;
const winFive=(id,uid)=>{for(let c=0,f=300,i=0;c<5&&i<40;i++){mv(id,R(id).state.turn.uid===uid?c++:f++);}};
winFive(x.room,first[0]);r=post('amy','mpEnd',{room:x.room});
assert.equal(R(x.room).meta.series.games,1);assert.equal(R(x.room).meta.series.done,false);assert.equal(R(x.room).meta.series.pts[first[0]],1);
post('bob','mpAgain',{room:x.room});rdy(x.room,'amy');rdy(x.room,'cat');
play(x.room);const second=R(x.room).state.order;
assert.notDeepEqual(second,first,'每局輪替先手');assert.equal(second[0],first[1]);
winFive(x.room,first[0]);r=post('amy','mpEnd',{room:x.room});
assert.equal(R(x.room).meta.series.games,2);assert.equal(R(x.room).meta.series.done,true,'同一方兩勝：積分賽結束');assert.equal(R(x.room).meta.series.pts[first[0]],2);
['amy','bob','cat'].forEach(u=>post(u,'mpLeave',{room:x.room}));

/* 九、觀戰與結算防護沿用 */
x=room('amy',{max:4});conn(x.room,'amy');rdy(x.room,'amy');join(x.room,'bob');join(x.room,'cat');join(x.room,'dan');play(x.room);
assert(post('eve','mpWatch',{room:x.room}).success,'公開房可觀戰');assert.equal(post('eve','mpDraw',{room:x.room,op:'request'}).success,false,'觀戰不能平手');
assert.equal(post('amy','mpDraw',{room:x.room,op:'request'}).success,false,'四人房沒有雙方平手申請');
mv(x.room,0);r=post('eve','mpEnd',{room:x.room});assert.equal(r.success,false,'觀戰不能要求結算');
conn(x.room,'amy',0);conn(x.room,'bob',0);conn(x.room,'cat',0);conn(x.room,'dan',0);tick(121e3);
r=post('amy','mpEnd',{room:x.room});assert(r.over);assert.equal(r.result.why,'void','全部斷線：不計勝負');
['amy','bob','cat','dan'].forEach(u=>post(u,'mpLeave',{room:x.room}));

/* 十、魔法黑白棋：雙人、重播驗證合法落子、棋子數結算、獨立戰績 */
x=roomG('amy',{});conn(x.room,'amy');rdy(x.room,'amy');join(x.room,'bob');play(x.room);
s=R(x.room).state;assert.equal(s.L,2);const RV=ctx.MP_R.reversi;
assert(RV&&RV.min===2,'黑白棋規則已注入');
for(let guard=0;guard<200;guard++){const rm=R(x.room),st=rm.state,AL=[];for(let i=0;rm.actions&&rm.actions[i]!==undefined;i++)AL.push(rm.actions[i]);
  const RS=RV.replay(st.order,AL,{bots:{}},{trust:1});if(RS.over)break;
  const k=RS.n%2,m2=RS.canPass?'pass':RV.ai(RS,st.order,{},k);mv(x.room,m2);}
r=post('amy','mpEnd',{room:x.room});assert(r.over,'黑白棋應該打完');assert.equal(r.result.why,'count');
assert(r.result.wins.length<=1&&r.result.n>=4,'棋子數結算');
const rl=post('amy','mpMine',{});assert(rl.stats&&rl.stats.some(v=>v.g==='reversi'),'黑白棋有獨立戰績');
['amy','bob'].forEach(u=>post(u,'mpLeave',{room:x.room}));
/* 黑白棋被跳過不算逾時、有步可走卻跳過算逾時 */
let t=RV.replay(['11','22'],[{uid:'11',m:'pass'}],{});assert.equal((t.miss||{})['11'],1,'有步可下卻跳過＝記一次逾時');
assert.equal(t.out['11'],undefined);let t2=RV.replay(['11','22'],[{uid:'11',m:'pass'},{uid:'22',m:'pass'},{uid:'11',m:'pass'},{uid:'22',m:'pass'},{uid:'11',m:'pass'}],{});assert(t2.out['11'],'連續三次跳過出局');
console.log('PASS: 3p rotation/leave/timeout, 4p teams and independent stats, bots verified by replay, series rotation and scoring, spectator guards, daily rewards, reversi online');
