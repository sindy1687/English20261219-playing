const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('cardgame.js','utf8');
const ctx={window:{},document:{}};
vm.runInNewContext(source.slice(0,source.indexOf('// Original 1248'))+'globalThis.data={cards:CARDS,rarity:RARITY,elements:ELEMENTS,keys:EKEYS};})();',ctx);
function fn(name){const a=source.indexOf('function '+name+'('),b=source.indexOf('\nfunction ',a+1);if(a<0||b<0)throw Error(name);return name==='fxHtml'?source.slice(a,source.indexOf('\n',a)):source.slice(a,b);}
const view=fs.readFileSync('output/dex-layout/view-fragment.js','utf8'),actions=fs.readFileSync('output/dex-layout/actions-fragment.js','utf8');
const script=`var data=${JSON.stringify(ctx.data)},CARDS=data.cards,RARITY=data.rarity,ELEMENTS=data.elements,EKEYS=data.keys;
var S={cards:CARDS.slice(0,70).map(function(d,i){return {cid:d.id,uid:(1700000000000+i*1000)+'_preview',stage:RARITY[d.rar].init,star:Math.max(1,RARITY[d.rar].init+1),lv:i%25+1,locked:false};}),support:[]};
var dexF={el:'',rar:'',own:'',q:'',sort:'rar',page:0};
var CG={},A={isTeacher:()=>true};
var $=id=>document.getElementById(id),fmt=n=>Number(n||0).toLocaleString('en-US');
var W=()=>({wishTicket:90,starShard:184665,starCoin:225170,starGem:55970});
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function curRar(i){return ['N','R','SR','SSR','SSR'][i.stage]||'N';}
function instStats(i){return {stars:i.star||1,starMax:[2,3,4,5,6][i.stage]||2};}
function cardPower(i){var d=CARDS.find(c=>c.id===i.cid);return Math.round((d.hpM+d.atkM+d.recM)*(0.35+0.65*i.lv/100));}
${fn('tierOf')}\n${fn('tierArt')}\n${fn('faceOf')}\n${fn('fxHtml')}\n${fn('resHtml')}\n${fn('head')}\n${fn('myCell')}
${view}\n${actions}
CG.go=CG.close=function(){location.href=new URL('index.html',document.baseURI).href;};
CG.cardInfo=function(id,uid){var d=CARDS.find(c=>c.id===id),i=S.cards.find(c=>c.uid===uid);var m=document.createElement('div');m.className='preview-detail';m.innerHTML='<button onclick="this.parentNode.remove()" aria-label="關閉">✕</button><h2>'+esc(d.zh)+'</h2><p>'+(i?'Lv.'+i.lv:'尚未收藏')+'</p><img src="'+faceOf(d,i?i.stage:undefined)+'" alt="">';document.body.appendChild(m);};
function render(){var root=$('cgRoot');root.innerHTML=pgDex();fitDex();validate();}
function validate(){Promise.all(Array.from(document.images).map(im=>im.decode())).then(()=>{
 var root=$('cgRoot'),errors=[],scene=document.querySelector('.dex-scene');
 var inside=(a,b,t=1)=>a.left>=b.left-t&&a.top>=b.top-t&&a.right<=b.right+t&&a.bottom<=b.bottom+t;
 for(var size of [[1672,941],[1024,576],[390,844],[844,390]]){
  root.style.width=size[0]+'px';root.style.height=size[1]+'px';fitDex();
  var boundary=scene.getBoundingClientRect(),grid=document.querySelector('.dx-grid').getBoundingClientRect(),foot=document.querySelector('.dx-pagination').getBoundingClientRect();
  document.querySelectorAll('.cg-top,.dx-board,.dx-toolbar,.dx-filters,.dx-grid,.dx-pagination').forEach(el=>{if(!inside(el.getBoundingClientRect(),boundary))errors.push(size+': '+el.className);});
  document.querySelectorAll('.dx-grid .frm').forEach(el=>{if(!inside(el.getBoundingClientRect(),grid,6))errors.push('卡框超出卡片區域');});
  var groups=[...document.querySelectorAll('.dx-filter-group')].map(el=>el.getBoundingClientRect());
  for(var k=1;k<groups.length;k++)if(groups[k-1].right>groups[k].left+1)errors.push('篩選列重疊');
  if(grid.bottom>foot.top+1)errors.push('卡片與分頁重疊');
  var toolbar=document.querySelector('.dx-toolbar'),progress=toolbar.querySelector('.dx-progress').getBoundingClientRect(),search=toolbar.querySelector('.dx-search').getBoundingClientRect();
  if(progress.right>search.left+1)errors.push('進度與搜尋重疊');
 }
 root.style.width='';root.style.height='';fitDex();
 document.title=errors.length?'圖鑑版面檢查失敗：'+[...new Set(errors)].join(','):'圖鑑驗證通過｜6×2・四種尺寸・素材完整';
 document.body.dataset.errors=JSON.stringify(errors);
 }).catch(e=>{document.title='圖鑑素材載入失敗：'+e.message;});}
render();`;
const stamp=Date.now();
fs.writeFileSync('output/dex-layout/preview.html','<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="../../"><title>卡牌圖鑑版面預覽</title><link rel="stylesheet" href="cardgame.css?v='+stamp+'"><link rel="stylesheet" href="card-art.css?v='+stamp+'"><link rel="stylesheet" href="dex-reference.css?v='+stamp+'"><style>html,body{margin:0;background:#241032}.preview-detail{position:fixed;inset:7vh 30vw;z-index:100;overflow:auto;border:3px solid #edc47f;border-radius:20px;padding:20px;text-align:center;color:#fff1d0;background:#311544}.preview-detail>button{float:right}.preview-detail>img{max-height:60vh;max-width:100%}</style><div id="cgRoot" class="open pg-dex"></div><script>'+script.replace(/<\/script/gi,'<\\/script')+'</script></html>');
console.log('Created an interactive preview using actual catalogue/card rendering functions and a separate sample collection.');
