const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
let calls=[],data={progress:1},status=[],stored={},session={username:'test',token:'token'},walletPending=false;
const elements=new Map();const el=id=>{if(!elements.has(id))elements.set(id,{disabled:false,value:'x',hidden:false,addEventListener(){}});return elements.get(id)};
const ctx={window:{},Promise,Error,JSON,Date,AbortController,Blob,setTimeout,clearTimeout,navigator:{sendBeacon:()=>true},API_URL:'test',PREVIEW:false,SESSION_KEY:'session',
$:el,cloudSession:()=>session,collectLocalGameData:()=>data,localRev:()=>1,expired:()=>false,afterUpload:()=>{},readWlog:()=>walletPending?[1]:[],flushWallet:()=>Promise.resolve(),
schedulePush:()=>{},walletPack:()=>({m:{id:'aaaaaaaa1'}}),walletAt:()=>1,takeWlog:()=>{const l=walletPending?[1]:[];walletPending=false;return l},giveBackWlog:(u,l)=>{if(l.length)walletPending=true},walletReply:()=>{},savePatch:()=>null,setBase:()=>{},fetch:()=>new Promise((resolve,reject)=>calls.push({resolve:j=>resolve({json:()=>Promise.resolve(j)}),reject})),localStorage:{getItem:k=>stored[k],setItem:(k,v)=>stored[k]=v,removeItem:k=>delete stored[k]},toast:()=>{},showAuth:()=>ctx.loggedOut=true};
vm.createContext(ctx);vm.runInContext("let currentUser='test',saveBase=null,wPushT=0,wPushP=null,lastUp='',dataPushP=null,saveBusy=false,patchOK=null;"+html.slice(html.indexOf('  function saveStatus('),html.indexOf('  function afterUpload')),ctx);
const tick=()=>new Promise(r=>setImmediate(r));
vm.runInContext(html.slice(html.indexOf('  async function saveOrLogout('),html.indexOf("  $('cloudSaveBtn').addEventListener")),ctx);
(async()=>{
let p=ctx.uploadData(false);calls.shift().resolve({success:false});assert.equal(await p,false);assert(!stored.zodiac_syncok_test,'failed response must not record success');
p=ctx.uploadData(false);calls.shift().resolve({success:true});assert.equal(await p,true);assert(stored.zodiac_syncok_test);
data={progress:2};delete stored.zodiac_syncok_test;await ctx.uploadData(true);assert(!stored.zodiac_syncok_test,'beacon must not claim confirmation');
p=ctx.uploadData(false);assert.equal(calls.length,1,'beacon payload must be retried');calls.shift().resolve({success:true});assert.equal(await p,true);
data={progress:3};p=ctx.uploadData(false);data={progress:4};calls.shift().resolve({success:true});assert.equal(await p,false,'newer progress must remain pending');


data={progress:5};p=ctx.saveNow();await tick();data={progress:6};calls.shift().resolve({success:true});await tick();assert.equal(calls.length,1,'automatically upload newer progress');calls.shift().resolve({success:true});assert.equal(await p,true);
ctx.navigator.onLine=false;p=ctx.uploadData(false,'offline',true);assert.equal(await p,false);assert.equal(calls.length,0);ctx.navigator.onLine=true;
p=ctx.uploadData(false,'retry',true);calls.shift().reject(Error('temporary'));await new Promise(r=>setTimeout(r,1100));assert.equal(calls.length,1,'retry transient network failure');calls.shift().resolve({success:true});assert.equal(await p,true);
p=ctx.uploadData(false,'session',true);calls.shift().reject(Error('temporary'));session=null;await new Promise(r=>setTimeout(r,1100));assert.equal(await p,false);assert.equal(calls.length,0,'do not retry after session changes');
session={username:'test',token:'token'};stored.session='active';data={progress:7};
p=ctx.saveOrLogout(true);await tick();assert(!ctx.loggedOut,'wait for cloud confirmation before logout');assert(el('logoutBtn').disabled);assert(stored.zodiac_unsynced_test);
calls.shift().resolve({success:false,message:'rejected'});await p;assert.equal(stored.session,'active');assert(!ctx.loggedOut);assert(stored.zodiac_unsynced_test);assert(!el('logoutBtn').disabled);
p=ctx.saveOrLogout(true);await tick();calls.shift().resolve({success:true});await p;assert(ctx.loggedOut);assert(!stored.session);assert(!stored.zodiac_unsynced_test);
ctx.loggedOut=false;stored.session='active';walletPending=true;p=ctx.saveOrLogout(true);await tick();assert.equal(calls.length,1,'wallet travels with the save');calls.shift().resolve({success:false,message:'x'});await p;assert(!ctx.loggedOut,'wallet failure keeps session');assert(walletPending,'wallet log returned');assert.equal(stored.session,'active');
p=ctx.saveOrLogout(true);await tick();calls.shift().resolve({success:true,wq:'aaaaaaaa1'});await p;assert(ctx.loggedOut,'queued wallet counts as saved');
ctx.loggedOut=false;stored.session='active';p=ctx.uploadData(false);calls.shift().resolve({success:true});await p;p=ctx.saveOrLogout(true);await p;assert(ctx.loggedOut,'nothing new: logout without any request');assert.equal(calls.length,0);
ctx.loggedOut=false;stored.session='active';data={progress:8};p=ctx.saveOrLogout(true);ctx.saveOrLogout(true);ctx.saveOrLogout(true);await tick();assert.equal(calls.length,1,'repeated clicks send once');calls.shift().resolve({success:true});await p;assert(ctx.loggedOut);
console.log('PASS: upload retry, offline, session guard, logout auto-save, confirmed logout, failed-save retention, wallet failure');
})().catch(e=>{console.error(e);process.exitCode=1});
