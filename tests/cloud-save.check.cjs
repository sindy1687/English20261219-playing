const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
let calls=[],data={progress:1},status=[],stored={},session={username:'test',token:'token'},walletPending=false;
const elements=new Map();const el=id=>{if(!elements.has(id))elements.set(id,{disabled:false,value:'x',hidden:false,addEventListener(){}});return elements.get(id)};
const ctx={Promise,Error,JSON,Date,AbortController,Blob,setTimeout,clearTimeout,navigator:{sendBeacon:()=>true},API_URL:'test',PREVIEW:false,SESSION_KEY:'session',
$:el,cloudSession:()=>session,collectLocalGameData:()=>data,localRev:()=>1,expired:()=>false,afterUpload:()=>{},readWlog:()=>walletPending?[1]:[],flushWallet:()=>Promise.resolve(),
fetch:()=>new Promise((resolve,reject)=>calls.push({resolve:j=>resolve({json:()=>Promise.resolve(j)}),reject})),localStorage:{getItem:k=>stored[k],setItem:(k,v)=>stored[k]=v,removeItem:k=>delete stored[k]},toast:()=>{},showAuth:()=>ctx.loggedOut=true};
vm.createContext(ctx);vm.runInContext("let wPushT=0,wPushP=null,lastUp='',dataPushP=null,saveBusy=false;"+html.slice(html.indexOf('  function saveStatus('),html.indexOf('  function afterUpload'))+html.slice(html.indexOf('  async function saveOrLogout('),html.indexOf('\n  // 尚未開放')),ctx);
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
let p=ctx.uploadData(false);calls.shift().resolve({success:false});assert.equal(await p,false);assert(!stored.zodiac_syncok_test,'failed response must not record success');
p=ctx.uploadData(false);calls.shift().resolve({success:true});assert.equal(await p,true);assert(stored.zodiac_syncok_test);
data={progress:2};delete stored.zodiac_syncok_test;await ctx.uploadData(true);assert(!stored.zodiac_syncok_test,'beacon must not claim confirmation');
p=ctx.uploadData(false);assert.equal(calls.length,1,'beacon payload must be retried');calls.shift().resolve({success:true});assert.equal(await p,true);
data={progress:3};p=ctx.uploadData(false);data={progress:4};calls.shift().resolve({success:true});assert.equal(await p,false,'newer progress must remain pending');
stored.session='active';p=ctx.saveOrLogout(true);await tick();calls.shift().reject(Error('offline'));await p;assert.equal(stored.session,'active');assert(!ctx.loggedOut);assert.equal(el('logoutBtn').disabled,false);
p=ctx.saveOrLogout(true);await tick();assert(!ctx.loggedOut,'logout waits for server');calls.shift().resolve({success:true});await p;assert(ctx.loggedOut);assert(!stored.session);
ctx.loggedOut=false;stored.session='active';walletPending=true;p=ctx.saveOrLogout(true);await p;assert.equal(calls.length,0);assert(!ctx.loggedOut,'wallet failure blocks logout');
console.log('PASS: server rejection, retry, beacon confirmation, newer local changes, failed logout retention, confirmed logout, wallet failure');
})().catch(e=>{console.error(e);process.exitCode=1});
