const fs=require('fs'),vm=require('vm'),assert=require('assert');
// 真正通知模組；DOM、儲存與連線使用本機替身，不連正式資料。
const stored={},ctx={console,Promise,Date,JSON,Object,Array,Math,Error,location:{pathname:'/index.html'},document:{},ASTRA:{},addEventListener(){},setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},localStorage:{getItem:k=>stored[k]??null,setItem:(k,v)=>stored[k]=v},sessionStorage:{getItem:()=>null,setItem(){}}};ctx.window=ctx;
vm.createContext(ctx);vm.runInContext(fs.readFileSync('js/notify.js','utf8').replace('_t: { rang: log,','_t: { setState: function(s){S=s;}, rang: log,'),ctx);
const N=ctx.ZNotify,mail=(id,ref)=>({id,t:'mail',ref,n:'老師',at:1}),state=u=>({user:u,on:true,off:0,room:{},fr:{},ntr:{},nt:{'ml-a':mail('ml-a','a'),'ml-b':mail('ml-b','b'),dm:{id:'dm',t:'friend',at:1}},deletedMail:{}});
let s=state('amy');N._t.setState(s);assert.equal(N.list('mail').length,2);N.removeMails(['a'],'amy');assert.equal(N.list('mail').length,1);assert.equal(N.counts().mail,1);assert(N.hidden(mail('ml-a','a')),'history copies hidden by reference');assert(N.hidden(mail('ml-a')),'legacy copies hidden by ID');assert(!N.hidden({id:'ml-a',t:'friend',ref:'a'}));assert.equal(N.list('friend').length,1);
N.removeMails(['b'],'other');assert.equal(N.list('mail').length,1,'another account cannot affect current state');
s=state('amy');s.deletedMail=JSON.parse(stored.zntf_mdel_amy);N._t.setState(s);assert.equal(N.list('mail').length,1,'reload does not revive deleted mail');N._t.pop(mail('ml-a','a'));assert.equal(N._t.cards().length,0,'deleted mail cannot create a popup');
N._t.setState(state('bob'));assert.equal(N.list('mail').length,2,'recipient-specific deletion preserves another user');
// 真正刪信流程：只有成功回傳的 IDs 能移除通知；換帳號後不得套用。
let resolve,removed=[],painted=0,owner='amy';const ui={Promise,Array,Object,window:{ZNotify:{removeMails:(ids,u)=>removed.push({ids,u})}},box:{busy:false,mails:[{id:'a'},{id:'b'}],chk:{a:1,b:1},sel:'a'},user:()=>owner,paint:()=>painted++,toast(){},call:()=>new Promise(r=>resolve=r),refresh:()=>Promise.resolve()};ui.ZNotify=ui.window.ZNotify;vm.createContext(ui);
const teacher=fs.readFileSync('js/teacher.js','utf8');vm.runInContext(teacher.slice(teacher.indexOf('  function delMails('),teacher.indexOf('  function readAll()',teacher.indexOf('  function delMails('))),ui);
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
ui.delMails(['a','b']);resolve({deleted:['a']});await tick();assert.deepEqual(Array.from(removed[0].ids),['a']);assert.equal(ui.box.mails.length,1);assert.equal(ui.box.mails[0].id,'b');assert.equal(ui.box.busy,false);
ui.delMails(['b']);owner='bob';resolve({deleted:['b']});await tick();assert.equal(removed.length,1,'ignore deletion result after account change');
const h=require('./save-hub.lib.cjs')();h.user('amy',1,500);h.user('bob',1,500);h.user('gm',1,0,0,'super');
const a=h.post('gm','adminSendMail',{reason:'測試',mail:{to:['amy','bob'],title:'信件',body:'內容',rewards:[]}});assert(a.success);const id=a.mail.id;
assert(h.post('amy','mailDel',{ids:[id]}).success);assert(h.post('amy','mailDeleted').deleted.includes(id));assert.equal(h.post('bob','mailDeleted').deleted.length,0);assert(h.post('bob','inbox').mails.some(m=>m.id===id));
const again=h.post('amy','mailDel',{ids:[id,id]});assert(again.success&&again.deleted.length===1&&again.deleted[0]===id,'重送刪除：回報已刪除');assert.equal(h.tabs[h.G('SH.mdel')].filter(r=>String(r[1])===id).length,1,'不重複記錄');
const b=h.post('gm','adminSendMail',{reason:'測試',mail:{to:['amy'],title:'未領獎',body:'內容',rewards:[{k:'starCoin',n:1}]}});assert(b.success);assert(!h.post('amy','mailDel',{ids:[b.mail.id]}).success);assert(!h.post('amy','mailDeleted').deleted.includes(b.mail.id));
{const m2=['一','一'].map(()=>h.post('gm','adminSendMail',{reason:'測試',mail:{to:'*',title:'同名信',body:'內容',rewards:[]}}).mail.id),r=h.post('amy','mailDel',{ids:[m2[0],b.mail.id,'nope']});assert.deepEqual(r.deleted,[m2[0]],'批次：只回報真的刪掉的');assert(h.post('amy','inbox').mails.some(m=>m.id===m2[1]),'同名信件不受影響');assert(h.post('amy','inbox').mails.some(m=>m.id===b.mail.id),'未領獎的信還在');assert(h.post('bob','inbox').mails.some(m=>m.id===m2[0]),'全體信件：其他人還看得到');assert(h.tabs[h.G('SH.mail')].some(r=>r.includes(m2[0])),'GM 的寄信紀錄還在');}
let patches=[];h.ctx.socDefer=f=>f();h.ctx.socReady=()=>true;h.ctx.fbFeat=()=>true;h.ctx.mailFbPatch=p=>patches.push(p);h.ctx.mailFbDel('amy',[id]);const sid=h.ctx.socUsers().U.amy.sid,p=patches[0];assert.equal(p['nt/'+sid+'/ml-'+id],null);assert.equal(p['seen/'+sid+'/d/'+id],true);assert(!Object.keys(p).some(k=>k.includes('/all/')));
console.log('PASS: immediate deletion, unread count, history filter, popup suppression, reload persistence, account isolation, partial delete, unclaimed reward protection, server tombstones');
})().catch(e=>{console.error(e);process.exitCode=1;});
