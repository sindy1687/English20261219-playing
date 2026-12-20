const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const source=fs.readFileSync('cardgame.js','utf8');
const fragment=fs.readFileSync('output/summon-layout/menu-fragment.js','utf8');
const dataContext={window:{},document:{}};
vm.runInNewContext(source.slice(0,source.indexOf('// Original 1248'))+'globalThis.cards=CARDS;globalThis.rarities=RARITY;globalThis.items=ITEMS;globalThis.itemFace=itemFace;})();',dataContext);
const pools=source.slice(source.indexOf('var POOLS ='),source.indexOf('var poolIdx ='));
function fn(name){const start=source.indexOf('function '+name+'(');assert.ok(start>=0,name);const end=source.indexOf('\nfunction ',start+1);return source.slice(start,end);}
const sampleWallet={starCoin:225170,starGem:55970,wishTicket:100,starShard:184665,pityCount:37};
const context={window:{addEventListener(){}},document:{querySelector:()=>null},CG:{},A:{isTeacher:()=>true,toast(){}},
  cloudOn:()=>false,smPreload(){},S:{inv:{hist:[{n:'太陽祭司',r:'SR',t:Date.now()-7200000},{n:'獅子侍從',r:'R',t:Date.now()-7200000},{n:'經驗書（小）',r:'N',item:'exp_s',t:Date.now()-7200000}]}},
  CARDS:dataContext.cards,RARITY:dataContext.rarities,ITEMS:dataContext.items,itemFace:dataContext.itemFace,
  W:()=>sampleWallet,fmt:n=>Number(n||0).toLocaleString('en-US'),PITY_SSR:50,featPg:{},poolIdx:5,
  esc:s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
  modal(){},faceOf(d,stage){if(!d.tiers)return d.art;for(let i=stage;i>=0;i--)if(d.tiers[i])return d.tiers[i];return d.tiers.find(Boolean);}
};
vm.createContext(context);
vm.runInContext(pools+fn('histTxt')+fn('histFace')+fn('ago')+fragment,context);
const pages=[];
for(let i=0;i<6;i++){
  context.poolIdx=i;const html=vm.runInContext('pgSummon()',context);pages.push(html);
  assert.equal((html.match(/class="sm-pool(?: on)?"/g)||[]).length,6);
  assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1);
  assert.ok(html.includes('onclick="CG.pull(1)"'));
  assert.ok(html.includes('onclick="CG.pull(10)"'));
  assert.equal(html.includes('class="sm-standard-cast"'),i===0,'Group artwork must appear only in the standard pool');
  assert.equal(html.includes('class="sm-zodiac-cast"'),i===1,'Zodiac artwork must appear only in the zodiac pool');
  assert.equal(html.includes('class="sm-element-cast"'),i===2,'Element artwork must appear only in the element pool');
  if(i<=2){
    assert.ok(!html.includes('class="sm-ch knight"'),'Old trio must not remain behind pool artwork');
    assert.ok(!html.includes('class="sm-crystal"'),'Crystal must not cover the new group artwork');
    assert.ok(html.includes('summon-reference/crystal-emblem.webp'),'Keep the standard pool crystal icon');
  }
  for(const rate of ['3.00%','12.00%','35.00%','50.00%'])assert.ok(html.includes(rate));
  assert.ok(html.includes('再 <b>13</b> 抽內必得'));
  for(const match of html.matchAll(/src="(assets\/[^"]+)"/g)){
    for(const prefix of ['', '星語魔法學院/']){
      if(prefix && !fs.existsSync(prefix+match[1]) && process.argv.includes('--sync-assets')){
        fs.mkdirSync(require('node:path').dirname(prefix+match[1]),{recursive:true});
        fs.copyFileSync(match[1],prefix+match[1]);
        console.log('Copied missing mirror asset: '+match[1]);
      }
      assert.ok(fs.existsSync(prefix+match[1]),prefix+match[1]);
    }
  }
}
// Displayed rates and balances must follow live values, rather than the reference artwork.
context.RARITY.SSR.rate=.04;context.poolIdx=5;sampleWallet.pityCount=49;sampleWallet.wishTicket=7;
let changed=vm.runInContext('pgSummon()',context);assert.ok(changed.includes('4.00%'));assert.ok(changed.includes('再 <b>1</b> 抽內必得'));assert.ok(changed.includes('<b>7</b>'));
context.RARITY.SSR.rate=.03;sampleWallet.pityCount=37;sampleWallet.wishTicket=100;
context.S.inv.hist=[];assert.ok(vm.runInContext('pgSummon()',context).includes('還沒有召喚紀錄'));
const script=`const pages=${JSON.stringify(pages)},root=document.getElementById('cgRoot');
function fit(){root.style.setProperty('--summon-scale',Math.min(root.clientWidth/1672,root.clientHeight/941));}
function show(i){root.innerHTML=pages[i];fit();validate();}
window.CG={pool:show,featPage:()=>{},cardInfo:()=>{},go:()=>{},close:()=>{},summonNav:()=>{},summonTools:()=>{},rateHelp:()=>{},moreHist:()=>{},pull:()=>alert('此頁僅供版面預覽，請回原遊戲召喚。')};
addEventListener('resize',fit);
function validate(){Promise.all(Array.from(document.images).map(im=>im.decode())).then(()=>{
 const errors=[],scene=document.querySelector('.sm-scene');
 const inside=(a,b)=>a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1;
 for(const [w,h] of [[1672,941],[1024,576],[390,844],[844,390]]){
  root.style.width=w+'px';root.style.height=h+'px';fit();const bounds=scene.getBoundingClientRect();
  document.querySelectorAll('.sm-top,.sm-left,.sm-right,.sm-pulls,.sm-foot,.sm-gm').forEach(el=>{if(!inside(el.getBoundingClientRect(),bounds))errors.push(w+'x'+h+':'+el.className);});
  const header=document.querySelector('.sm-top').getBoundingClientRect();
  const left=document.querySelector('.sm-left').getBoundingClientRect(),right=document.querySelector('.sm-right').getBoundingClientRect(),pulls=document.querySelector('.sm-pulls').getBoundingClientRect();
  if(pulls.left<left.right||pulls.right>right.left)errors.push('召喚按鈕遮住側欄');
  if(left.top<header.bottom||right.top<header.bottom)errors.push('側欄遮住上方功能列');
 }
 root.style.width='';root.style.height='';fit();document.title=errors.length?'抽卡版面檢查失敗：'+errors.join(','):'抽卡版面驗證通過｜四種尺寸・素材完整';
 }).catch(e=>{document.title='圖片載入失敗：'+e.message;});}
show(5);`;
fs.writeFileSync('output/summon-layout/preview.html','<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="../../"><title>抽卡版面預覽</title><link rel="stylesheet" href="cardgame.css?v=summon-ref-1"><link rel="stylesheet" href="summon-reference.css?v=1"><style>html,body{margin:0;background:#24103d}</style><div id="cgRoot" class="open pg-summon"></div><script>'+script+'</script></html>');
const installed=s=>s.slice(s.indexOf('function summonWalletHtml()'),s.indexOf('CG.pool = function',s.indexOf('function summonWalletHtml()'))).trim();
assert.equal(installed(source),fragment.trim());
assert.equal(installed(fs.readFileSync('星語魔法學院/cardgame.js','utf8')),fragment.trim());
assert.ok(fs.readFileSync('summon-reference.css').equals(fs.readFileSync('星語魔法學院/summon-reference.css')));
console.log('Passed: all 6 pools, single/ten draw hooks, dynamic rates/pity/wallet, empty history, referenced assets, and both site copies. Created browser geometry preview.');
