const fs = require('fs');
const margins = JSON.parse(fs.readFileSync('output/card-audit/margins.json','utf8').replace(/^\uFEFF/,''));
const adjustments = margins.filter(m=>m.top>.14).map(m=>({file:m.file,zoom:m.file==='zside-12-n.png'?1.55:Math.round(.90/(1-m.top)*100)/100,origin:m.file==='zside-12-n.png'?'10% 100%':m.file.startsWith('zside-14-')?'0% 100%':'50% 100%'}));
let css = `/* Per-art framing: keep the frame fixed while removing excess source-image headroom.
   Reviewed in card lists and character profiles. Values apply to individual tiers only. */
.mc2 .pic img.full[src*="/zside-"],
.cv-ov .cv-art > img.full[src*="/zside-"] {
  transform: scale(var(--card-art-zoom, 1));
  transform-origin: var(--card-art-origin, 50% 100%);
}
`;
for(const a of adjustments) css+=`img[src$="${a.file}"] { --card-art-zoom: ${a.zoom};${a.origin!=='50% 100%'?' --card-art-origin: '+a.origin+';':''} }\n`;
css+=`\n/* Wide creature silhouettes: keep the face visible in the narrow profile. */
.cv-ov .cv-art > img.full:is([src*="inferno-dragon-"], [src*="jade-deity-"], [src*="light-beast-"], [src*="abyss-beast-"]) { object-position: 0% 0; }
.cv-ov .cv-art > img.full[src*="starlight-unicorn-"] { object-position: 100% 0; }
`;
for(const root of ['', '星語魔法學院/']) {
  fs.writeFileSync(root+'card-art.css',css);
  const jsPath=root+'cardgame.js';
  let js=fs.readFileSync(jsPath,'utf8');
  for(const key of ['blaze','tide','verdant','starlight']) js=js.replaceAll(`art-${key}-elemental.jpg`,`art-${key}-elemental-v2.png`);
  const cleanedTiers = [
    ["setCardArt('世界樹守護者', 'world-tree');", "setCardArt('世界樹守護者', 'world-tree', ['n-v2','r-v2','sr','ssr']);"],
    ["setCardArt('太陽祭司', 'solar-priest');", "setCardArt('太陽祭司', 'solar-priest', ['n-v2','r','sr','ssr']);"],
    ["setCardArt('暗月祭司', 'dark-moon-priest');", "setCardArt('暗月祭司', 'dark-moon-priest', ['n-v2','r','sr','ssr']);"],
    ["setCardArt('聖光騎士', 'holy-knight', ['stage1','stage2','stage3','stage4']);", "setCardArt('聖光騎士', 'holy-knight', ['stage1','stage2','stage3-v2','stage4']);"],
    ["setCardArt('星語法師', 'star-word-mage', ['stage1','stage2','stage3','stage4']);", "setCardArt('星語法師', 'star-word-mage', ['stage1-v2','stage2','stage3','stage4']);"]
  ];
  for(const [oldValue,newValue] of cleanedTiers) js=js.replace(oldValue,newValue);
  fs.writeFileSync(jsPath,js);
  const indexPath=root+'index.html';
  let html=fs.readFileSync(indexPath,'utf8');
  if(!html.includes('href="card-art.css')) html=html.replace('<link rel="stylesheet" href="adventure-layout.css?v=9">','<link rel="stylesheet" href="adventure-layout.css?v=9"><link rel="stylesheet" href="card-art.css?v=1">');
  html=html.replace(/cardgame\.js\?v=\d+/g,'cardgame.js?v=195');
  fs.writeFileSync(indexPath,html);
}
fs.writeFileSync('output/card-audit/adjustments.json',JSON.stringify(adjustments,null,2));
console.log(`${adjustments.length} tier-specific framing settings applied to both site copies.`);
