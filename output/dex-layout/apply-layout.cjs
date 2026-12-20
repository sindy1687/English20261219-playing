const fs=require('node:fs');
const view=fs.readFileSync('output/dex-layout/view-fragment.js','utf8');
const actions=fs.readFileSync('output/dex-layout/actions-fragment.js','utf8');
for(const prefix of ['', '星語魔法學院/']){
  const path=prefix+'cardgame.js'; let source=fs.readFileSync(path,'utf8');
  source=source.replace(/var dexF = \{[^\n]+\};/,"var dexF = {el:'',rar:'',own:'',q:'',sort:'rar',page:0};");
  let start=source.indexOf('function dexAcquiredAt(');
  if(start<0)start=source.indexOf('function pgDex()');
  const end=source.indexOf('function sel(',start);
  if(start<0||end<0)throw Error(path+': catalogue view markers missing');
  source=source.slice(0,start)+view+'\n'+source.slice(end);
  const actionStart=source.indexOf('CG.dexFilter = function'), actionEnd=source.indexOf('CG.dexTip = function',actionStart);
  if(actionStart<0||actionEnd<0)throw Error(path+': filter markers missing');
  source=source.slice(0,actionStart)+actions+'\n'+source.slice(actionEnd);
  const toggle="  r.classList.toggle('pg-summon', S.page === 'summon');";
  if(!source.includes("r.classList.toggle('pg-dex',")){
    if(!source.includes(toggle))throw Error(path+': render marker missing');
    source=source.replace(toggle,toggle+"\n  r.classList.toggle('pg-dex', S.page === 'dex');");
  }
  if(!source.includes("if (S.page === 'dex') fitDex();"))source=source.replace('  bind();',"  if (S.page === 'dex') fitDex();\n  bind();");
  fs.writeFileSync(path,source);
  let index=fs.readFileSync(prefix+'index.html','utf8').replace(/cardgame\.js\?v=(\d+)/g,(_,v)=>'cardgame.js?v='+(Number(v)+1));
  if(!index.includes('dex-reference.css'))index=index.replace('</head>','<link rel="stylesheet" href="dex-reference.css?v=1">\n</head>');
  else index=index.replace(/dex-reference\.css\?v=(\d+)/g,(_,v)=>'dex-reference.css?v='+(Number(v)+1));
  fs.writeFileSync(prefix+'index.html',index);
}
fs.copyFileSync('dex-reference.css','星語魔法學院/dex-reference.css');
for(const name of ['dex-lock.svg','dex-panel-frame.svg'])fs.copyFileSync('assets/cg/'+name,'星語魔法學院/assets/cg/'+name);
console.log('Installed catalogue view and actions in both site copies; preserved existing card renderer and game data.');
