const fs = require('node:fs');
const fragment = fs.readFileSync('output/summon-layout/menu-fragment.js','utf8');
const assets={
  'standard-cast':'a9988faa-5798-409d-acf7-3108f5d088e0.webp',
  'zodiac-cast':'Gemini_Generated_Image_350bd3e237d13724.png',
  'element-cast':'Gemini_Generated_Image_795a7a2e42af64bf (1).png',
  knight:'76146c30-7d04-47aa-9804-e866736f0a50.webp',
  witch:'a0b2d3e1-a697-4635-afa6-21ec977663d9.webp',
  fairy:'f527477a-bc6d-4dd0-a187-48f77fb81f2d.webp',
  'crystal-emblem':'3cac11b3-a54c-49c8-b64c-c623b5e7d600.webp',
  zodiac:'c07d984b-f045-4d01-9e29-380af87a391d.webp',
  element:'66488c8c-251b-43ac-8f16-23a59b9f5145.webp',
  pet:'27b3a27f-6324-4adf-96be-216ff2b0830f.webp',
  beast:'7377ffcb-735b-49eb-b9a5-5ab27deea521.webp',
  festival:'c33b93c2-853f-4fcf-b210-d1d686a48035.webp',
  lotus:'a1527cf7-5cc9-4dfc-a594-f6dc591bfb30.webp'
};
for(const prefix of ['', '星語魔法學院/']) {
  const path=prefix+'cardgame.js'; let source=fs.readFileSync(path,'utf8');
  let start=source.indexOf('function summonWalletHtml()');
  if(start<0)start=source.indexOf('function fitSummon()');
  const end=source.indexOf('CG.pool = function',start);
  if(start<0||end<0)throw Error(path+': summon section missing');
  source=source.slice(0,start)+fragment+'\n'+source.slice(end);
  source=source.replace('var poolIdx = 0, featPg = {};','var poolIdx = 5, featPg = {}; // 初次開啟顯示節慶主題，與設計圖一致');
  const oldSync="function syncRes() { var r = $('cgRes'); if (r) r.innerHTML = resHtml(); }";
  const newSync="function syncRes() { var r = $('cgRes'); if (r) r.innerHTML = resHtml(); var sm = $('smWallet'); if (sm) sm.innerHTML = summonWalletHtml(); var shard = $('smShardCount'); if (shard) shard.textContent = fmt(W().starShard); }";
  if(!source.includes(newSync)){
    if(!source.includes(oldSync))throw Error(path+': wallet sync differs; inspect before replacing');
    source=source.replace(oldSync,newSync);
  }
  fs.writeFileSync(path,source);
  let index=fs.readFileSync(prefix+'index.html','utf8').replace(/cardgame\.js\?v=(\d+)/g,(_,n)=>'cardgame.js?v='+(Number(n)+1));
  if(!index.includes('summon-reference.css'))index=index.replace('</head>','<link rel="stylesheet" href="summon-reference.css?v=1">\n</head>');
  else index=index.replace(/summon-reference\.css\?v=(\d+)/g,(_,n)=>'summon-reference.css?v='+(Number(n)+1));
  fs.writeFileSync(prefix+'index.html',index);
  fs.mkdirSync(prefix+'assets/cg/summon-reference',{recursive:true});
  for(const [name,file] of Object.entries(assets))fs.copyFileSync('assets/星座/'+file,prefix+'assets/cg/summon-reference/'+name+require('node:path').extname(file));
}
fs.copyFileSync('summon-reference.css','星語魔法學院/summon-reference.css');
for(const name of ['summon-panel-frame.svg','summon-title-flourish.svg','summon-button-frame.svg'])fs.copyFileSync('assets/cg/'+name,'星語魔法學院/assets/cg/'+name);
fs.writeFileSync('output/summon-layout/asset-sources.json',JSON.stringify(assets,null,2));
console.log('Updated both summon pages; copied '+Object.keys(assets).length+' original assets from assets/星座 without altering them.');
