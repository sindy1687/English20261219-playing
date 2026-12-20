const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const root=fs.readFileSync('cardgame.js','utf8');
const mirror=fs.readFileSync('星語魔法學院/cardgame.js','utf8');
const section=s=>s.slice(s.indexOf('function pgMenu()'),s.indexOf('/* ---------- 圖鑑 ---------- */',s.indexOf('function pgMenu()')));
assert.equal(section(root),section(mirror),'Lobby functions differ between copies');
const marker='/* Reference lobby: one 1024 x 576 composition, scaled as a single scene. */';
assert.equal(fs.readFileSync('cardgame.css','utf8').split(marker)[1],fs.readFileSync('星語魔法學院/cardgame.css','utf8').split(marker)[1]);
for(const prefix of ['', '星語魔法學院/']){
  const s=fs.readFileSync(prefix+'cardgame.js','utf8');
  const render=s.slice(s.indexOf('function render()'),s.indexOf('function bind()'));
  assert.ok(render.includes("r.classList.toggle('pg-menu', S.page === 'menu' || !fns[S.page])"));
  assert.ok(render.includes("if (r.classList.contains('pg-menu')) fitHub()"));
}
const html=fs.readFileSync('output/hub-layout/preview.html','utf8');
assert.equal((html.match(/class="hub-big"/g)||[]).length,6);
assert.equal((html.match(/class="hub-nbtn/g)||[]).length,7);
const routes=[];
for(const match of html.matchAll(/onclick="([^"]+)"/g)){
  vm.runInNewContext(match[1],{CG:{go:p=>routes.push(p),close:()=>{}}});
}
assert.deepEqual(routes,['adv','tower','team','summon','dex','mats','menu','cards','power','evolve','ascend','shop','col']);
for(const match of html.matchAll(/src="(assets\/[^"]+)"/g)){
  for(const prefix of ['', '星語魔法學院/'])assert.ok(fs.existsSync(prefix+match[1]),prefix+match[1]);
}
// Run geometry and actual image-decode checks in the browser preview too.
const check=`<script>
Promise.all(Array.from(document.images).map(im=>im.decode())).then(()=>{
 const errors=[],scene=document.querySelector('.hub-scene');
 const inside=(a,b)=>a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1;
 for(const [width,height] of [[1024,576],[1366,768],[390,844],[844,390]]){
  root.style.width=width+'px';root.style.height=height+'px';
  root.style.setProperty('--hub-scale',Math.min(width/1024,height/576));
  const boundary=scene.getBoundingClientRect();
  document.querySelectorAll('.hub-main,.hub-nav,.hub-gm,.hub-hero img,.cg-top').forEach(el=>{if(!inside(el.getBoundingClientRect(),boundary))errors.push(width+'x'+height+': '+el.className);});
  document.querySelectorAll('.hub-nbtn').forEach(el=>{if(!inside(el.querySelector('.ni').getBoundingClientRect(),el.getBoundingClientRect()))errors.push('Navigation icon escaped: '+el.textContent);});
 }
 root.style.width='';root.style.height='';fit();
 document.title=errors.length?'版面檢查失敗：'+errors.join(','):'版面驗證通過｜四種尺寸・圖片完整';
 document.body.dataset.layoutErrors=JSON.stringify(errors);
}).catch(error=>{document.title='圖片載入失敗：'+error.message;});
</script>`;
fs.writeFileSync('output/hub-layout/preview.html',html.replace(/<script>\nPromise\.all[\s\S]*?<\/script>/,'').replace('</html>',check+'</html>'));
console.log('Passed: 6 entry routes, 7 navigation routes, matching lobby sections, assets exist in both copies. Browser preview includes four viewport checks.');
