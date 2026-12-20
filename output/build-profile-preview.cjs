const fs=require('fs'),vm=require('vm');const s=fs.readFileSync('cardgame.js','utf8');const c={window:{},document:{}};
vm.runInNewContext(s.slice(0,s.indexOf('// Original 1248'))+'globalThis.data={cards:CARDS,rar:RARITY,el:ELEMENTS,items:ITEMS};})();',c);
const one=n=>s.slice(s.indexOf('function '+n+'('),s.indexOf('\n',s.indexOf('function '+n+'(')));
const range=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const script=`const data=${JSON.stringify(c.data)};var CARDS=data.cards,RARITY=data.rar,ELEMENTS=data.el,ITEMS=data.items,CG={},S={support:[]},cardSheets=new Map();
var RAR_STAGE={N:0,R:1,SR:2,SSR:3,'SSR+':4},STAGE_RAR=['N','R','SR','SSR','SSR+'],EVO_CAP={};
const A={},fmt=n=>Number(n||0).toLocaleString('en-US'),XP_NEED=n=>80*n;
const cardDef=id=>CARDS.find(d=>d.id===id),findInst=uid=>null,curRar=i=>STAGE_RAR[i.stage];
const instStats=i=>({stage:i.stage,stars:i.stage+2,starMax:i.stage+2,cap:i.stage===2?60:99,hp:1358,atk:734,rec:560});
const cardPower=i=>3225,itemCnt=k=>0,itemFace=k=>'assets/cg/star-gem.png',vocabDesc=v=>v.name;
const itemUseHtml=()=>'',closeInfo=()=>{},applyExtra=()=>{};
const CardMusic={info:()=>({name:'角色主題曲',secs:60}),play:()=>{},stop:()=>{},current:()=>null};
const CardVoice={muted:true,lines:d=>d.id===9?['The Starfire Phoenix rises from the ashes, brighter than before.','星火鳳凰從灰燼中重生，綻放更耀眼的光芒。']:['May the light guide your studies.','願光芒指引你的學習之路。'],greet:()=>{}};
${one('esc')}
${one('starsHtml')}
${one('fxHtml')}
${range('function tierOf(','function avatarOf(')}
${range('function evoCapOf(','function enhCap(')}
${range('function applyProfileArt(','CG.cardInfo =')}
${range('CG.cardInfo =','function itemUseHtml(')}
CG.cardInfo(Number(new URLSearchParams(location.search).get('id'))||8);
setTimeout(()=>{let errors=[];let ov=document.querySelector('.cv-ov'),reader=ov.querySelector('.pr-reader');
if(reader.scrollHeight>reader.clientHeight+2)errors.push('basic panel scrolls '+reader.scrollHeight+'/'+reader.clientHeight);
for(const sel of ['.pr-quote','.cv-tiers','.pr-type','.pr-footer']){let e=ov.querySelector(sel),r=e.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)errors.push(sel+' clipped');if(e.scrollHeight>e.clientHeight+3)errors.push(sel+' overflow');}
document.title=errors.length?'FAIL '+errors.join(';'):'PASS profile geometry';document.body.dataset.errors=JSON.stringify(errors);},500);
`;
fs.writeFileSync('output/profile-preview.html','<!doctype html><html><meta charset="utf-8"><base href="../"><link rel="stylesheet" href="cardgame.css"><link rel="stylesheet" href="profile.css"><link rel="stylesheet" href="card-art.css"><link rel="stylesheet" href="profile-reference.css"><body><script>'+script.replace(/<\/script/gi,'<\\/script')+'</script></body></html>');
