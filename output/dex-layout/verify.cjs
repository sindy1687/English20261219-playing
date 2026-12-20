const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const view=fs.readFileSync('output/dex-layout/view-fragment.js','utf8');
const actions=fs.readFileSync('output/dex-layout/actions-fragment.js','utf8');
const EKEYS=['fire','water','wood','light','dark'],RARS=['N','R','SR','SSR'];
const cards=Array.from({length:30},(_,i)=>({id:i+1,zh:'角色'+(i+1),en:'Hero '+(i+1),el:EKEYS[i%5],rar:RARS[i%4]}));
const instances=Array.from({length:19},(_,i)=>({cid:i+1,uid:(1700000000000+i*1000)+'_card',stage:i%4,lv:i+1,power:(i+1)*100}));
instances.push({cid:1,uid:'1800000000000_new',stage:3,lv:50,power:9999});
const context={window:{addEventListener(){}},document:{},CARDS:cards,S:{cards:instances,support:[]},CG:{},EKEYS,
  ELEMENTS:Object.fromEntries(EKEYS.map((e,i)=>[e,{name:['火','水','木','光','暗'][i]}])),
  curRar:i=>RARS[i.stage],cardPower:i=>i.power,faceOf:d=>'assets/cg/face-'+d.el+'.png',
  myCell:(d,i)=>'<button class="mc2 r-'+RARS[i.stage]+'" onclick="CG.cardInfo('+d.id+',\''+i.uid+'\')"><span>'+d.zh+'</span></button>',
  head:()=>'',A:{isTeacher:()=>false},esc:s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
  render(){context.renders++;},renders:0,$:()=>null,dexF:{el:'',rar:'',own:'',q:'',sort:'rar',page:0}};
vm.createContext(context); vm.runInContext(view+'\n'+actions,context);
const run=s=>vm.runInContext(s,context),ids=()=>Array.from(run('dexModel().list'),r=>r.d.id);
const original=JSON.stringify(context.S);
let model=run('dexModel()');assert.equal(model.total,30);assert.equal(model.have,19);assert.equal(model.items.length,12);assert.equal(model.pages,3);
assert.equal(model.all[0].inst.uid,'1800000000000_new','Display the strongest evolution rather than the first duplicate');
run("CG.dexFilter('rar','SSR')");assert.ok(Array.from(run('dexModel().list')).every(r=>r.rar==='SSR'));assert.ok(ids().includes(1),'Evolved N card must match its displayed SSR rarity');
run("CG.dexReset();CG.dexFilter('own','y')");assert.equal(run('dexModel().list.length'),19);assert.ok(!run('pgDex()').includes('dx-lock'));
run("CG.dexFilter('own','n')");assert.equal(run('dexModel().list.length'),11);assert.ok(run('pgDex()').includes('onclick="CG.cardInfo(20)"'),'Locked cards open details');
run("CG.dexFilter('el','fire')");assert.ok(Array.from(run('dexModel().list')).every(r=>r.d.el==='fire'&&!r.inst));
run("CG.dexReset();CG.dexPage(2)");assert.equal(run('dexModel().items.length'),6);assert.equal(run('dexModel().page'),2);
run("CG.dexFilter('el','water')");assert.equal(run('dexF.page'),0,'Filters reset pagination');
run('CG.dexPage(999)');assert.equal(run('dexModel().page'),0,'Clamp after filtering to fewer pages');
run("CG.dexReset();CG.dexFilter('sort','power')");assert.equal(ids()[0],1);assert.equal(run('dexModel().list[0].power'),9999);
run("CG.dexFilter('sort','lv')");assert.equal(ids()[0],1);assert.equal(run('dexModel().list[0].lv'),50);
run("CG.dexFilter('sort','time')");assert.equal(ids()[0],1,'Timestamped UID supports old saves');
assert.equal(run('dexAcquiredAt({acquiredAt:"2024-01-02T00:00:00Z"},0)'),Date.parse('2024-01-02T00:00:00Z'));
assert.equal(run('dexAcquiredAt({obtainedAt:1700000000},0)'),1700000000000);
run("CG.dexReset();CG.dexSearch({value:'Hero 30',selectionStart:7,selectionEnd:7},{isComposing:false})");assert.deepEqual(ids(),[30]);
run("CG.dexSearch({value:'角色2',selectionStart:3,selectionEnd:3},{isComposing:false})");assert.ok(Array.from(run('dexModel().list')).every(r=>r.d.zh.includes('角色2')));
const prior=context.dexF.q;run("CG.dexSearch({value:'組字中'},{isComposing:true})");assert.equal(context.dexF.q,prior,'Do not interrupt Chinese IME composition');
run("CG.dexSearch({value:'沒有這位角色'},{})");assert.equal(run('dexModel().list.length'),0);assert.equal(run('dexModel().page'),0);assert.equal(run('dexModel().pages'),1);assert.ok(run('pgDex()').includes('清除篩選'));
run("CG.dexSearch({value:'\"<script>'},{})");assert.ok(!run('pgDex()').includes('value=""<script>'));
run('CG.dexReset()');context.CARDS=[];assert.equal(run('dexModel().pct'),0);context.CARDS=cards;
assert.equal(JSON.stringify(context.S),original,'Viewing, filtering and sorting must not modify saved cards, levels or collection');
for(const prefix of ['', '星語魔法學院/']){
  const s=fs.readFileSync(prefix+'cardgame.js','utf8');assert.ok(s.includes(view.trim()));assert.ok(s.includes(actions.trim()));
  assert.ok(s.includes("r.classList.toggle('pg-dex', S.page === 'dex')"));assert.ok(s.includes("if (S.page === 'dex') fitDex()"));
}
assert.ok(fs.readFileSync('dex-reference.css').equals(fs.readFileSync('星語魔法學院/dex-reference.css')));
console.log('Passed: collection de-duplication, current-rarity filters, ownership filters, combined filters, 12-card pages, page reset/clamping, all sort modes, English/Chinese search, IME, empty results, escaping, read-only save data and both site copies.');
