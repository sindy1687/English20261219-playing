const fs = require('node:fs');
const vm = require('node:vm');
const functionText = `function pgMenu() {
  var main = [
    ['adv', 'menu-adv.webp', '冒險關卡', '星光森林'],
    ['tower', 'menu-tower.webp', '挑戰之塔', '100 層試煉'],
    ['team', 'menu-team.webp', '隊伍編成', '6 人隊伍'],
    ['summon', 'menu-summon.webp', '召喚（抽卡）', '獲得新卡牌'],
    ['dex', 'menu-dex.webp', '卡片圖鑑', '收藏進度'],
    ['mats', 'menu-mats.webp', '素材關卡', '進化素材']
  ];
  var nav = [
    ['menu', 'hub-castle.svg', '主頁'], ['cards', 'nav2-card.png', '卡片'],
    ['power', 'nav-power.png', '強化'], ['evolve', 'hub-gold-crystal.svg', '進化'],
    ['ascend', 'nav-evolve.png', '昇華'], ['shop', 'res-scroll.png', '兌換'],
    ['col', 'ico2-chest.png', '收藏']
  ];
  return '<div class="hub-scene">' + head('星辰守護戰', 'close') +
    '<div class="cg-body hub-body"><div class="hub-hero">' +
    '<img class="hub-boy" src="assets/cg/hub-boy.png" alt="星辰學徒">' +
    '<img class="hub-cat" src="assets/cg/hub-cat.png" alt="白貓星寵"></div>' +
    '<div class="hub-main">' + main.map(function (i) {
      return '<button class="hub-big" onclick="CG.go(\\\'' + i[0] + '\\\')">' +
        '<span class="hc-art"><img src="assets/cg/' + i[1] + '" alt=""></span>' +
        '<span class="hc-bar"><b>' + i[2] + '</b><small>✦　' + i[3] + '　✦</small></span></button>';
    }).join('') + '</div><nav class="hub-nav" aria-label="卡牌功能">' +
    nav.map(function (i) {
      return '<button class="hub-nbtn' + (i[0] === 'menu' ? ' on' : '') + '"' +
        (i[0] === 'menu' ? ' aria-current="page"' : '') + ' onclick="CG.go(\\\'' + i[0] + '\\\')">' +
        '<img class="ni" src="assets/cg/' + i[1] + '" alt=""><span>' + i[2] + '</span></button>';
    }).join('') + '</nav><a class="hub-gm" href="gm.html" target="_blank" rel="noopener">⚙ GM 管理中心</a>' +
    '</div></div>';
}
function fitHub() {
  var root = $('cgRoot');
  if (!root || !root.classList.contains('pg-menu')) return;
  root.style.setProperty('--hub-scale', Math.min(root.clientWidth / 1024, root.clientHeight / 576));
}
window.addEventListener('resize', fitHub);

`;
const css = `
/* Reference lobby: one 1024 x 576 composition, scaled as a single scene. */
#cgRoot.pg-menu { overflow:hidden; background:#201735 url(assets/cg/hub-bg.webp) center/cover no-repeat; }
#cgRoot .hub-scene { position:absolute; left:50%; top:50%; width:1024px; height:576px; transform:translate(-50%,-50%) scale(var(--hub-scale,1)); transform-origin:center; isolation:isolate; font-family:"Noto Serif TC","PMingLiU",serif; }
#cgRoot .hub-scene .hub-body { position:absolute; inset:0; display:block; padding:0; overflow:hidden; background:url(assets/cg/hub-bg.webp) center/100% 100% no-repeat; }
#cgRoot .hub-scene .cg-top { position:absolute; inset:0 0 auto; z-index:3; height:48px; display:grid; grid-template-columns:86px 174px minmax(0,1fr) 82px; align-items:center; gap:14px; padding:4px 14px 7px; border:0; border-bottom:1px solid #f8d997; background:linear-gradient(180deg,rgba(45,25,72,.95),rgba(30,17,52,.88)); box-shadow:0 2px 7px #211029; color:#fff0cb; }
#cgRoot .hub-scene .cg-top h2 { position:relative; margin:0; padding:0; background:none; color:#fff3d1; font:700 21px/32px "Noto Serif TC","PMingLiU",serif; letter-spacing:2px; text-shadow:0 2px 3px #28123f; border-top:1px solid #cba464; border-bottom:1px solid #cba464; }
#cgRoot .hub-scene .cg-top h2::before,#cgRoot .hub-scene .cg-top h2::after { content:""; position:absolute; top:-5px; width:35px; height:41px; background:url(assets/cg/hub-title-wing.svg) center/contain no-repeat; pointer-events:none; }
#cgRoot .hub-scene .cg-top h2::before { left:-15px; }
#cgRoot .hub-scene .cg-top h2::after { right:-15px; transform:scaleX(-1); }
#cgRoot .hub-scene .cg-back,#cgRoot .hub-scene .cg-close { min-width:0; width:100%; height:29px; margin:0; padding:0 6px; border:1px solid #ecc789; border-radius:18px; background:linear-gradient(#71518e,#352044); box-shadow:inset 0 0 0 2px #472e61,0 1px 4px #160c29; color:#fff4d4; font:700 15px/26px "Noto Serif TC","PMingLiU",serif; }
#cgRoot .hub-scene .cg-res { display:flex; flex-wrap:nowrap; align-items:center; justify-content:space-between; gap:16px; min-width:0; }
#cgRoot .hub-scene .cg-res > span { position:relative; display:flex; align-items:center; justify-content:center; gap:4px; min-width:0; flex:1 1 auto; padding:2px 7px; border:1px solid #c7a174; border-radius:15px; background:linear-gradient(#422c51,#281a34); font-size:14px; line-height:19px; white-space:nowrap; box-shadow:inset 0 1px 3px #a7779e44; }
#cgRoot .hub-scene .cg-res > span + span::before { content:"✦"; position:absolute; left:-14px; color:#eac78d; font-size:12px; }
#cgRoot .hub-scene .cg-res b { font-weight:600; color:#f7cf84; }
#cgRoot .hub-scene .res-ic { flex:none; width:23px; height:23px; margin:0; object-fit:contain; }
#cgRoot .hub-scene .hub-hero { position:absolute; inset:0; display:block; z-index:0; }
#cgRoot .hub-scene .hub-boy { position:absolute; left:15px; top:76px; width:260px; height:405px; object-fit:contain; margin:0; animation:none; filter:drop-shadow(0 4px 3px #34223b66); }
#cgRoot .hub-scene .hub-cat { position:absolute; left:185px; top:342px; width:100px; height:123px; margin:0; object-fit:contain; animation:none; filter:drop-shadow(0 3px 3px #34223b55); }
#cgRoot .hub-scene .hub-main { position:absolute; left:333px; top:72px; width:665px; height:365px; display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); grid-template-rows:repeat(2,minmax(0,1fr)); gap:10px 12px; }
#cgRoot .hub-scene .hub-big { min-width:0; min-height:0; padding:0; display:block; border:0; border-radius:16px; background:none; box-shadow:0 3px 6px #35213c88; overflow:hidden; }
#cgRoot .hub-scene .hc-art { display:block; width:100%; height:100%; aspect-ratio:auto; background:none; }
#cgRoot .hub-scene .hc-art img { width:100%; height:100%; display:block; object-fit:fill; }
#cgRoot .hub-scene .hc-bar { position:absolute; left:5px; right:5px; bottom:5px; height:47px; padding:1px 2px 3px; border:0; border-top:1px solid #e5c08499; border-radius:38% 38% 10px 10px / 10px 10px 10px 10px; background:linear-gradient(180deg,#382047db,#251231f2); }
#cgRoot .hub-scene .hc-bar b { font:700 24px/28px "Noto Serif TC","PMingLiU",serif; letter-spacing:1px; color:#fff1d2; text-shadow:0 2px 3px #25102d; }
#cgRoot .hub-scene .hc-bar small { display:block; color:#fff0c8; font-size:14px; line-height:15px; letter-spacing:1px; }
#cgRoot .hub-scene .hub-nav { position:absolute; left:108px; top:478px; width:788px; height:80px; max-width:none; margin:0; padding:3px 42px 6px; display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); align-items:stretch; gap:0; border:0; border-radius:0; background:url(assets/cg/hub-gold-frame.svg) center/100% 100% no-repeat; box-shadow:none; }
#cgRoot .hub-scene .hub-nbtn { position:relative; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; min-width:0; height:71px; margin:0; padding:0 0 5px; gap:0; border:0; background:none; color:#fff0c9; font:700 18px/21px "Noto Serif TC","PMingLiU",serif; text-shadow:0 2px 3px #271439; transition:filter .15s; }
#cgRoot .hub-scene .hub-nbtn + .hub-nbtn::before { content:"✦"; position:absolute; left:-5px; top:26px; color:#efcf91; font-size:12px; }
#cgRoot .hub-scene .hub-nbtn .ni { position:static; display:block; flex:0 0 42px; width:49px; height:42px; object-fit:contain; transform:none; filter:drop-shadow(0 2px 3px #1b0b35aa); }
#cgRoot .hub-scene .hub-nbtn span { display:block; min-width:74px; height:22px; line-height:21px; text-align:center; }
#cgRoot .hub-scene .hub-nbtn.on span { border:1px solid #e7c175; border-radius:16px; background:linear-gradient(#8a642e99,#4a2b2599); box-shadow:0 0 9px #f4cf76bb,inset 0 0 6px #f4cf7677; }
#cgRoot .hub-scene .hub-nbtn.on .ni { transform:none; filter:drop-shadow(0 0 5px #ffdc8bbb); }
#cgRoot .hub-scene .hub-nbtn:hover { transform:none; filter:brightness(1.2); }
#cgRoot .hub-scene .hub-big:focus-visible,#cgRoot .hub-scene .hub-nbtn:focus-visible { outline:2px solid #fff4bd; outline-offset:-4px; }
#cgRoot .hub-scene .hub-gm { position:absolute; right:13px; bottom:13px; z-index:2; padding:5px 10px; border:1px solid #d7b276; border-radius:16px; background:linear-gradient(#56356b,#291532); color:#fff0ca; text-decoration:none; font-size:13px; box-shadow:0 2px 4px #28163399; }
`;
for (const prefix of ['', '星語魔法學院/']) {
  const path=prefix+'cardgame.js'; let source=fs.readFileSync(path,'utf8');
  const start=source.indexOf('function pgMenu() {'), end=source.indexOf('/* ---------- 圖鑑 ---------- */',start);
  if(start<0||end<0)throw Error(path+': menu missing');
  source=source.slice(0,start)+functionText+source.slice(end);
  const anchor="  r.classList.toggle('pg-summon', S.page === 'summon');";
  if(!source.includes(anchor))throw Error('render missing');
  if(!source.includes("r.classList.toggle('pg-menu',"))source=source.replace(anchor,anchor+"\n  r.classList.toggle('pg-menu', S.page === 'menu' || !fns[S.page]);");
  if(!source.includes("if (r.classList.contains('pg-menu')) fitHub();"))source=source.replace("  if (S.page === 'summon') fitSummon();","  if (r.classList.contains('pg-menu')) fitHub();\n  if (S.page === 'summon') fitSummon();");
  fs.writeFileSync(path,source);
  let styles=fs.readFileSync(prefix+'cardgame.css','utf8');
  const marker='/* Reference lobby: one 1024 x 576 composition, scaled as a single scene. */';
  if(styles.includes(marker))styles=styles.slice(0,styles.indexOf(marker));
  fs.writeFileSync(prefix+'cardgame.css',styles+css);
  let index=fs.readFileSync(prefix+'index.html','utf8').replace(/cardgame\.(js|css)\?v=(\d+)/g,(_,ext,n)=>'cardgame.'+ext+'?v='+(Number(n)+1));
  fs.writeFileSync(prefix+'index.html',index);
}
const assets=['hub-gold-frame.svg','hub-title-wing.svg','hub-castle.svg','hub-gold-crystal.svg','hub-bg.webp','hub-boy.png','hub-cat.png','menu-adv.webp','menu-tower.webp','menu-team.webp','menu-summon.webp','menu-dex.webp','menu-mats.webp','nav2-card.png','nav-power.png','nav-evolve.png','res-scroll.png'];
for(const name of assets)fs.copyFileSync('assets/cg/'+name,'星語魔法學院/assets/cg/'+name);
// Render the actual menu and header functions in an isolated local preview.
const source=fs.readFileSync('cardgame.js','utf8');
function extract(name){const a=source.indexOf('function '+name+'('),b=source.indexOf('\nfunction ',a+1);return source.slice(a,b);}
const ctx={window:{addEventListener(){}},W:()=>({wishTicket:100,starShard:184665,starCoin:225170,starGem:55970}),fmt:n=>Number(n).toLocaleString('en-US')};
vm.createContext(ctx); vm.runInContext(extract('resHtml')+extract('head')+functionText+';globalThis.html=pgMenu();',ctx);
fs.writeFileSync('output/hub-layout/preview.html','<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="../../"><title>星辰守護戰版面預覽</title><link rel="stylesheet" href="cardgame.css?v=hub-reference"><style>html,body{margin:0;background:#201735}button{cursor:pointer}</style><div id="cgRoot" class="open pg-menu">'+ctx.html+'</div><script>const root=document.getElementById("cgRoot");function fit(){root.style.setProperty("--hub-scale",Math.min(innerWidth/1024,innerHeight/576));}addEventListener("resize",fit);fit();window.CG={go:p=>{document.title="導覽連結："+p},close:()=>{document.title="關閉按鈕正常"}};</script></html>');
console.log('Updated both menu layouts, copied required lobby assets, and built output/hub-layout/preview.html');
