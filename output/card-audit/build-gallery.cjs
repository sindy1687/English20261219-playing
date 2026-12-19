const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync('cardgame.js', 'utf8');
const context = { window: {}, document: {} };
vm.runInNewContext(source.slice(0, source.indexOf('// Original 1248')) + 'globalThis.cards=CARDS;})();', context);
const cards = context.cards;
fs.writeFileSync('output/card-audit/cards.json', JSON.stringify(cards, null, 2));
const stages = ['N','R','SR','SSR'];
let rows = [];
for (const card of cards) {
  for (let stage = 0; stage < (card.tiers ? card.tiers.length : 1); stage++) {
    const path = card.tiers ? card.tiers[stage] : card.art;
    if (!path) continue;
    rows.push({ id: card.id, name: card.zh, stage: card.tiers ? stages[stage] : card.rar, path });
  }
}
fs.writeFileSync('output/card-audit/gallery.html', `<!doctype html><meta charset="utf-8"><base href="../../"><title>卡片立繪檢查</title>
<link rel="stylesheet" href="cardgame.css"><link rel="stylesheet" href="profile.css"><link rel="stylesheet" href="card-art.css">
<style>body{margin:0;padding:20px;background:#211938;color:white;font:16px sans-serif}h1{font-size:22px}main{display:grid;grid-template-columns:repeat(6,180px);gap:18px}figure{margin:0}figcaption{height:42px;font-size:14px}.cv-ov.audit{position:relative;display:block;background:none;overflow:hidden;width:180px;height:250px}.cv-ov.audit .cv-art{inset:0;width:100%;height:100%;border-radius:0;background:#eee}.cv-ov.audit .cv-art img{animation:none}.mc2{width:180px}nav{margin:15px 0}a{color:#edcdff;margin-right:15px}</style>
<h1>卡片立繪檢查：88 位角色，各階段原圖／詳細頁／卡框</h1><nav id="nav"></nav><main id="grid"></main>
<script>const rows=${JSON.stringify(rows)};
const q=new URLSearchParams(location.search),page=Number(q.get('page')||0),mode=q.get('mode')||'profile';
const selected=q.has('all')?rows:q.has('changed')?rows.filter(r=>r.path.endsWith('-v2.png')||r.path.endsWith('zside-01-r.png')):q.has('ids')?rows.filter(r=>q.get('ids').split(',').map(Number).includes(r.id)):rows.slice(page*24,page*24+24);
document.querySelector('#nav').innerHTML=Array.from({length:Math.ceil(rows.length/24)},(_,i)=>'<a href="output/card-audit/gallery.html?page='+i+'&mode='+mode+'">'+(i+1)+'</a>').join('')+'<br>'+[['raw','原圖'],['profile','詳細頁裁切'],['card','卡框']].map(([m,label])=>'<a href="output/card-audit/gallery.html?page='+page+'&mode='+m+'">'+label+'</a>').join('')+'<a href="output/card-audit/gallery.html?changed=1&mode='+mode+'">重畫項目</a>';
document.querySelector('#grid').innerHTML=selected.map(r=>'<figure><figcaption>'+r.id+' '+r.name+' '+r.stage+'</figcaption>'+(mode==='raw'?'<img style="width:180px;height:250px;object-fit:contain;background:#eee" src="'+r.path+'">':mode==='card'?'<div class="mc2 r-'+r.stage+'"><div class="fw"><div class="pic"><img class="full" src="'+r.path+'"></div><img class="frm" src="assets/cg/frame3-'+r.stage.toLowerCase()+'.png"></div></div>':'<div class="cv-ov audit"><div class="cv-art"><img class="full" src="'+r.path+'"></div></div>')+'</figure>').join('');
Promise.all(Array.from(document.images).map(im=>im.decode().catch(()=>{}))).then(()=>{document.body.dataset.loaded='true';document.body.dataset.broken=Array.from(document.images).filter(im=>!im.naturalWidth).length;});</script>`);
console.log(`${cards.length} cards; ${rows.length} explicit stage/art references; missing: ${rows.filter(r=>!fs.existsSync(r.path)).map(r=>r.path).join(', ')}`);
