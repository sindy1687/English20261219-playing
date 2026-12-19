/* Supplied PNG artwork, aligned on a shared 1024 canvas. */
(function () {
 'use strict';
 const PALETTE = ['#ece7fa','#b8a1dc','#724b9a','#382858','#d98ca8','#af444e','#f2d17a','#b78354','#5c3934','#6a9ac8','#51968c','#7c9e5e'];
 const COLOR_NAMES = ['銀白','薰衣草','紫羅蘭','午夜紫','玫瑰粉','莓果紅','暖金','栗棕','深棕','冰藍','青綠','草綠'];
 const SKIN = ['#fff0e3','#f9dfc4','#edc49e','#dbab86','#c38e69','#a56e51','#82533e','#5f3c30'];
 const CATEGORIES = [
  ['body','基礎身體',['男生','女生'],'◇'],['face','臉型',['圓臉','瓜子臉','方臉'],'○'],
  ['skin','膚色',SKIN.map((_,i)=>'膚色 '+(i+1)),'◐'],['eyes','眼睛',['圓眼','杏眼','細長眼','大圓眼','上揚眼','柔和眼'],'◉'],
  ['brows','眉毛',['平眉','彎眉','細眉','濃眉','短眉','上揚眉'],'⌒'],['mouth','嘴巴',['淺笑','微笑','小嘴','開心','抿嘴','圓嘴'],'◡'],
  ['frontHair','前髮',['側分短瀏海','齊瀏海','中分瀏海','斜瀏海','碎瀏海','捲瀏海','蓬鬆瀏海','兩側長瀏海','精靈瀏海','星形瀏海','少年側分','少年碎蓋','少年中分','刺刺短髮','魔法少年髮'],'✂'],
  ['backHair','後髮',['俐落短髮','及肩髮','及腰長髮','雙馬尾','單馬尾','波浪長髮','低雙辮','短捲髮','長直髮','高雙髻','短髮後腦','狼尾','低馬尾','少年中長髮'],'♧'],
  ['hair','髮色',COLOR_NAMES,'◈'],['top','上衣',['學院外套','魔法長袍','短袖上衣','高領上衣','星紋背心','長袖襯衫','冒險護甲','蝴蝶結上衣','少年學院外套','魔法師長袍','冒險者皮甲','休閒連帽衫'],'♙'],
  ['bottom','下裝',['百褶裙','長褲','短褲','蓬蓬裙','及膝裙','冒險長褲','星紋裙','短裙','學院長褲','冒險短褲','束口魔法褲'],'▱'],
  ['shoes','鞋子',['學院短靴','長靴','圓頭鞋','繫帶鞋','冒險靴','魔法鞋','少年學院皮鞋','冒險長靴'],'♧'],
  ['cape','披風',['無披風','短披風','長披風','星光披風','雙層披風','旅行斗篷','少年披風'],'△'],
  ['headwear','頭飾',['無頭飾','星星髮夾','月牙髮夾','花冠','蝴蝶結','魔法帽','小皇冠','貓耳髮箍','學院帽','羽毛髮飾'],'♕'],
  ['earrings','耳飾',['無耳飾','圓珠耳飾','星星耳飾','月形耳飾','水滴耳飾','長鏈耳飾'],'♢'],
  ['weapon','手持武器',['無武器','星語權杖','月光法杖','魔法書','學院短劍','花枝法杖','水晶法杖','星燈'],'✧'],
  ['wings','背部翅膀',['無翅膀','精靈翅膀','天使翅膀','蝴蝶翅膀','小龍翅膀','星光翅膀'],'⋈'],
  ['expression','表情',['微笑','開心','平靜','驚訝','眨眼','害羞'],'☺']
 ].map(([key,label,options,icon])=>({key,label,options,icon}));
 const DEFAULT = { name:'星語冒險者', parts:{body:1,face:0,skin:1,eyes:0,brows:1,mouth:0,frontHair:0,backHair:2,top:0,bottom:0,shoes:0,cape:1,headwear:1,earrings:0,weapon:1,wings:0,expression:0}, colors:{hair:1,eyes:2,brows:8,mouth:4,top:3,bottom:2,shoes:3,cape:2,headwear:6,earrings:6,weapon:6,wings:1,face:1,body:1,backHair:1,frontHair:1,expression:4} };
 const AVAILABLE={body:[0,1],face:[0,1,2],skin:[1],eyes:[0,3],brows:[1],mouth:[0,3],frontHair:[0,1,2,4,7,9,10,11,12,13,14],backHair:[0,1,2,3,4,9,10,11,12,13],hair:[],top:[0,1,2,3,4,5,6,7,8,9,10,11],bottom:[2,0,8,9,10],shoes:[0,1,6,7],cape:[0,1,6],headwear:[0,1],earrings:[0,1],weapon:[0],wings:[0,1],expression:[0]};
 const MALE_ONLY={frontHair:[10,11,12,13,14],backHair:[10,11,12,13],top:[8,9,10,11],bottom:[8,9,10],shoes:[6,7],cape:[6]};
 const MALE_WEAR={top:{8:'m-top-10',9:'m-top-11',10:'m-top-12',11:'m-top-13'},bottom:{8:'m-bottom-10',9:'m-bottom-11',10:'m-bottom-12'},shoes:{6:'m-shoes-10',7:'m-shoes-11'},cape:{6:'m-cape-10'}};
 const FEMALE_ONLY={frontHair:[1,2,3,4,5,6,7,8,9],backHair:[1,2,3,4,5,6,7,8,9],top:[1,2,3,4,5,6,7],bottom:[0,1,3,4,5,6,7],shoes:[1,2,3,4,5],cape:[1,2,3,4,5],headwear:[1,2,3,4,5,6,7,8,9],earrings:[1,2,3,4,5],weapon:[1,2,3,4,5,6,7],wings:[1,2,3,4,5]};
 const MALE_HAIR={frontHair:10,backHair:10};
 const genderBlocked=(body,key,i)=>((body===0?FEMALE_ONLY:MALE_ONLY)[key]||[]).includes(i);
 const LABELS={frontHair:'無前髮',backHair:'無後髮',top:'原圖內搭',bottom:'原圖短褲',shoes:'原圖赤腳',expression:'微笑'};
 const OPT_ART={face:{0:'face-00',1:'face-01',2:'face-02'},eyes:{0:'eyes-00',3:'eyes-03'},mouth:{0:'mouth-00',3:'mouth-03'},frontHair:{1:'front-hair-01',2:'front-hair-02',4:'front-hair-04',7:'front-hair-07',9:'front-hair-09',10:'m-front-hair-10',11:'m-front-hair-11',12:'m-front-hair-12',13:'m-front-hair-13',14:'m-front-hair-14'},top:{1:'top-01',2:'top-02',3:'top-03',4:'top-04',5:'top-05',6:'top-06',7:'top-07'},backHair:{1:'back-hair-01',2:'back-hair-02',3:'back-hair-03',4:'back-hair-04',9:'back-hair-09',10:'m-back-hair-10',11:'m-back-hair-11',12:'m-back-hair-12',13:'m-back-hair-13'}};
 const OPT_LABEL={backHair:{2:'鮑伯短髮'},frontHair:{2:'齊瀏海'},top:{3:'魔法長袍'}};
 const OPT_THUMB={mouth:{0:'thumb-mouth-00',3:'thumb-mouth-03'},frontHair:{2:'thumb-front-hair-02',4:'thumb-front-hair-04',7:'thumb-front-hair-07',9:'thumb-front-hair-09',10:'thumb-m-front-hair-10',11:'thumb-m-front-hair-11',12:'thumb-m-front-hair-12',13:'thumb-m-front-hair-13',14:'thumb-m-front-hair-14'},top:{2:'thumb-top-02',3:'thumb-top-03',4:'thumb-top-04',5:'thumb-top-05',6:'thumb-top-06',7:'thumb-top-07'},backHair:{2:'thumb-back-hair-02',3:'thumb-back-hair-03',4:'thumb-back-hair-04',9:'thumb-back-hair-09',10:'thumb-m-back-hair-10',11:'thumb-m-back-hair-11',12:'thumb-m-back-hair-12',13:'thumb-m-back-hair-13'}};
 for(const k in MALE_WEAR){OPT_THUMB[k]=OPT_THUMB[k]||{};for(const i in MALE_WEAR[k])OPT_THUMB[k][i]='thumb-'+MALE_WEAR[k][i];}
 const THUMBS={face:'face-00',eyes:'eyes-00',brows:'brows-01',mouth:'mouth-00',frontHair:'front-hair-01',backHair:'back-hair-01',top:'top-01',shoes:'shoes-01',cape:'cape-01',bottom:'thumb-bottom-00',headwear:'thumb-headwear-01',earrings:'thumb-earrings-01',wings:'thumb-wings-01'};
 const clone = x=>JSON.parse(JSON.stringify(x));
 const esc = x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clamp = (v,n,f=0)=>Number.isInteger(Number(v)) && Number(v)>=0 && Number(v)<n ? Number(v) : f;
 function normalize(raw) {
  raw=raw||{}; const d=clone(DEFAULT);
  d.name=String(raw.name||DEFAULT.name).slice(0,12); d.zodiac=typeof raw.zodiac==='string'?raw.zodiac:'aries';
  CATEGORIES.filter(c=>!['skin','hair'].includes(c.key)).forEach(c=>d.parts[c.key]=clamp(raw.parts?.[c.key],c.options.length,d.parts[c.key]));
  d.parts.skin=clamp(raw.parts?.skin,8,1);
  Object.keys(d.colors).forEach(k=>d.colors[k]=clamp(raw.colors?.[k],12,d.colors[k]));
  for(const [key,values] of Object.entries(AVAILABLE))if(key!=='hair'&&!values.includes(d.parts[key]))d.parts[key]=values[0];
  for(const k of new Set([...Object.keys(MALE_ONLY),...Object.keys(FEMALE_ONLY)]))if(genderBlocked(d.parts.body,k,d.parts[k]))d.parts[k]=d.parts.body===0?(MALE_HAIR[k]??AVAILABLE[k][0]):DEFAULT.parts[k];
  return d;
 }
 function savedLooks(raw) { return Array.from({length:5},(_,i)=>raw?.looks?.[i]?.parts?normalize(raw.looks[i]):null); }
 function svg(raw,portrait=false) {
  const d=normalize(raw),male=d.parts.body===0,art=window.AvatarArt;
  if(!art) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><text x="512" y="512" text-anchor="middle">素材尚未載入</text></svg>';
  const img=(key,transform='')=>'<image href="'+art[key]+'" width="1024" height="1024"'+(transform?' transform="'+transform+'"':'')+'/>';
  const hairTransform=male?'translate(-66 -26) scale(1.13)':'';
  const outfitTransform=male?'translate(-51 22) scale(1.1)':'';
  const faceKey=OPT_ART.face[d.parts.face]||'face-00',eyeKey=OPT_ART.eyes[d.parts.eyes]||'eyes-00',mouthKey=OPT_ART.mouth[d.parts.mouth]||'mouth-00';
  const face=male?(d.parts.face?img(faceKey,'translate(-127.9 -45.25) scale(1.25)'):''):img(faceKey);
  const eyeFit=eyeKey==='eyes-03'?' translate(512 511) scale(.88) translate(-512 -511)':'';
  const eyes=male?'translate(294.4 104.675) scale(.425)':'translate(337.92 118.94) scale(.34)';
  const brows=male?'translate(225.28 38.36) scale(.56)':'translate(286.72 66.64) scale(.44)';
  const mouth=male?'translate(128 128.875) scale(.75)':'translate(179.2 123.625) scale(.65)';
  const view=portrait?(male?'325 65 374 410':'350 85 324 354'):'0 0 1024 1024';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'" role="img" aria-label="自創角色外觀">'+
   (d.parts.wings===1?img('wings-01',outfitTransform):'')+(d.parts.cape===1?img('cape-01',outfitTransform):'')+(MALE_WEAR.cape[d.parts.cape]?img(MALE_WEAR.cape[d.parts.cape]):'')+(OPT_ART.backHair[d.parts.backHair]?img(OPT_ART.backHair[d.parts.backHair],MALE_ONLY.backHair.includes(d.parts.backHair)?'':hairTransform):'')+
   '<g data-layer="04-body">'+img(male?'body-male':'body-female')+'</g>'+
   (d.parts.bottom===0?img('bottom-00',outfitTransform):'')+(MALE_WEAR.bottom[d.parts.bottom]?img(MALE_WEAR.bottom[d.parts.bottom]):'')+(d.parts.shoes===1?img('shoes-01',male?'translate(-71 0) scale(1.14 1)':''):'')+(MALE_WEAR.shoes[d.parts.shoes]?img(MALE_WEAR.shoes[d.parts.shoes]):'')+(MALE_WEAR.top[d.parts.top]?img(MALE_WEAR.top[d.parts.top],'translate(512 0) scale(.88 1) translate(-512 0)')+img(MALE_WEAR.top[d.parts.top]):'')+(OPT_ART.top[d.parts.top]?img(OPT_ART.top[d.parts.top],male&&[2,5,7].includes(d.parts.top)?'translate(-87 22) scale(1.17 1.1)':outfitTransform):'')+(d.parts.cape===1?img('cape-front-01',outfitTransform):'')+
   '<g data-layer="08-face">'+face+'</g>'+
   '<g data-layer="09-eyes">'+img(eyeKey,eyes+eyeFit)+'</g>'+
   '<g data-layer="10-brows">'+img('brows-01',brows)+'</g>'+
   '<g data-layer="11-mouth">'+img(mouthKey,mouth)+'</g>'+(OPT_ART.frontHair[d.parts.frontHair]?img(OPT_ART.frontHair[d.parts.frontHair],MALE_ONLY.frontHair.includes(d.parts.frontHair)?'':hairTransform):'')+(d.parts.earrings===1?img('earrings-01',hairTransform):'')+(d.parts.headwear===1?img('headwear-01',hairTransform):'')+'</svg>';
 }
 const image=(d,head=false)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg(d,head));
 function current() { try { const d=JSON.parse(localStorage.getItem('zodiac_character_'+window.ASTRA.user())||'null'); return d?.parts && (d.type==='custom'||d.kind==='custom')?d:null; } catch(_){return null;} }
 let active=null;
 function open(config) {
  if(active)return; const previousFocus=document.activeElement;
  let draft=normalize(config.value),looks=savedLooks(config.value),category='body',busy=false;
  const initial=JSON.stringify({draft,looks});
  const dialog=document.createElement('dialog');active=dialog;dialog.id='avatarEditor';dialog.setAttribute('aria-labelledby','aeTitle');
  const previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
  dialog.innerHTML=`<header class="ae-header"><div><span class="ae-eyebrow">MAGIC ACADEMY · CHARACTER STUDIO</span><h1 id="aeTitle">星語造型室 <span>✦</span></h1></div><p>打造你的專屬冒險者</p><div class="ae-header-actions"><button data-action="save" class="ae-gold">儲存</button><button data-action="close" class="ae-close" aria-label="關閉編輯器">×</button></div></header>
   <div class="ae-workspace"><nav class="ae-categories" aria-label="外觀部位">${CATEGORIES.map(c=>`<button data-category="${c.key}" aria-pressed="false"><span aria-hidden="true">${c.icon}</span>${c.label}</button>`).join('')}</nav>
   <section class="ae-center" aria-label="角色預覽"><div class="ae-body-toggle"><button data-body="0">男生</button><button data-body="1">女生</button></div><label class="ae-name">冒險者名稱<input id="aeName" maxlength="12" value="${esc(draft.name)}" autocomplete="off"></label><div class="ae-stage"><div class="ae-orbit"></div><div class="ae-figure"></div><span class="ae-preview-note">圖片素材預覽</span></div><section class="ae-looks" aria-label="收藏造型"><header><b>我的造型</b><span>最多 5 套 · 儲存後保留</span></header><div class="ae-slots"></div></section></section>
   <section class="ae-options-panel"><header><div><span class="ae-eyebrow">魔法衣櫃</span><h2 id="aeCategoryTitle"></h2></div><span class="ae-count"></span></header><div class="ae-options" role="group" aria-labelledby="aeCategoryTitle"></div><section class="ae-color-panel"><header><b class="ae-color-title">顏色</b><span class="ae-color-name"></span></header><div class="ae-swatches"></div></section><p class="ae-wardrobe-note">已套用你提供的身體、五官、髮型與服裝。其餘款式待素材，可隨時免費修改。</p></section></div>
   <footer class="ae-footer"><div><span class="ae-footer-note">✦ 外觀不影響戰鬥能力</span><p class="ae-status" role="status" aria-live="polite"></p></div><div class="ae-actions"><button data-action="random">⚄ 隨機</button><button data-action="reset">↺ 重設</button><button data-action="save" class="ae-gold">儲存造型</button></div></footer>`;
  const $=q=>dialog.querySelector(q),all=q=>[...dialog.querySelectorAll(q)];
  const status=t=>{$('.ae-status').textContent=t;};
  function colorKey() { return ['frontHair','backHair','hair'].includes(category)?'hair':category; }
  function paintPreview() {$('.ae-figure').innerHTML=svg(draft);all('[data-body]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.body===draft.parts.body)));}
  function paintSlots() {$('.ae-slots').innerHTML=looks.map((v,i)=>`<div class="ae-slot"><button data-look="${i}" aria-label="${v?'套用':'收藏目前外觀到'}造型 ${i+1}">${v?svg(v,true):'<span>＋</span>'}<small>造型 ${i+1}</small></button>${v?`<button class="ae-slot-update" data-update-look="${i}" aria-label="以目前外觀覆蓋造型 ${i+1}">更新</button>`:''}</div>`).join('');}
  function paintOptions() {
   const cat=CATEGORIES.find(c=>c.key===category);$('#aeCategoryTitle').textContent=cat.label;$('.ae-count').textContent=cat.options.length+' 款';
   all('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)));
   const selected=category==='hair'?draft.colors.hair:draft.parts[category];
   const gBody=draft.parts.body;
   $('.ae-options').innerHTML=cat.options.map((label,i)=>{
    if(genderBlocked(gBody,category,i))return '';
    const ready=AVAILABLE[category].includes(i),key=category==='body'?(i===0?'body-male':'body-female'):((['frontHair','backHair','top','shoes','cape','headwear','earrings','wings'].includes(category)&&i===0)||(category==='bottom'&&i===2)?null:((OPT_THUMB[category]||{})[i]||(OPT_ART[category]||{})[i]||THUMBS[category]));
    const art=ready&&key?'<img src="assets/avatar/'+key+'.png" alt="">':'<span class="ae-pending">'+(ready?'✓':'待素材')+'</span>';
    return '<button class="ae-option" data-option="'+i+'" '+(!ready?'disabled':'')+' aria-pressed="'+(ready&&selected===i)+'">'+art+'<span>'+(ready&&(OPT_LABEL[category]||{})[i]?OPT_LABEL[category][i]:ready&&i===1&&['frontHair','backHair','top','shoes','cape'].includes(category)?({frontHair:'銀紫前髮',backHair:'銀紫長髮',top:'紫金學院外套',shoes:'學院短靴',cape:'紫金披風'}[category]):ready&&LABELS[category]&&(category==='bottom'?i===2:i===0)?LABELS[category]:label)+'</span><small>'+(ready?'已提供':'待素材')+'</small></button>';
   }).join('');
   {const blk=i=>genderBlocked(gBody,category,i);$('.ae-count').textContent=AVAILABLE[category].filter(i=>!blk(i)).length+' / '+cat.options.filter((_,i)=>!blk(i)).length+' 款可用';}
   $('.ae-color-title').textContent='原圖配色';
   $('.ae-color-name').textContent='保留原圖色彩；變色素材尚未提供';
   $('.ae-swatches').innerHTML='';
  }
  function close(force=false) {
   if(busy)return;
   if(!force&&JSON.stringify({draft,looks})!==initial&&!window.confirm('尚未儲存這次修改，確定離開嗎？'))return;
   dialog.close();dialog.remove();active=null;document.body.style.overflow=previousOverflow;previousFocus?.focus();config.onClose?.();
  }
  async function save() {
   if(busy)return;draft.name=$('#aeName').value.trim();if(!draft.name){status('請先輸入角色名稱。');$('#aeName').focus();return;}
   busy=true;all('button,input').forEach(b=>b.disabled=true);status('正在儲存造型…');
   try { await config.onSave({...clone(draft),type:'custom',kind:'custom',version:1,looks:clone(looks),updatedAt:new Date().toISOString()});busy=false;close(true); }
   catch(err){busy=false;all('button,input').forEach(b=>b.disabled=false);paintOptions();status(err.message||'儲存失敗，請再試一次。');}
  }
  dialog.addEventListener('input',e=>{if(e.target.id==='aeName')draft.name=e.target.value;});
  dialog.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b||b.disabled||busy)return;
   if(b.dataset.category){category=b.dataset.category;paintOptions();return;}
   if(b.dataset.body!==undefined){draft.parts.body=+b.dataset.body;Object.assign(draft.parts,normalize(draft).parts);paintPreview();paintOptions();return;}
   if(b.dataset.option!==undefined){const n=+b.dataset.option;if(category==='hair')draft.colors.hair=n;else draft.parts[category]=n;paintPreview();paintOptions();return;}
   if(b.dataset.color!==undefined){const n=+b.dataset.color;if(['skin','face','body'].includes(category))draft.parts.skin=n;else {draft.colors[colorKey()]=n;if(category==='expression')draft.colors.mouth=n;}paintPreview();paintOptions();return;}
   if(b.dataset.look!==undefined){const i=+b.dataset.look;if(looks[i]){const name=draft.name;draft=normalize(looks[i]);draft.name=name;status('已試穿造型 '+(i+1)+'，按儲存即可套用。');}else{looks[i]=clone(draft);status('已加入造型 '+(i+1)+'，按儲存即可保留。');}paintPreview();paintOptions();paintSlots();return;}
   if(b.dataset.updateLook!==undefined){const i=+b.dataset.updateLook;if(window.confirm('用目前外觀取代造型 '+(i+1)+'？')){looks[i]=clone(draft);paintSlots();status('收藏已更新，按儲存即可保留。');}return;}
   if(b.dataset.action==='close')return close();if(b.dataset.action==='save')return save();
   if(b.dataset.action==='reset'){if(!window.confirm('將外觀重設為預設造型？名稱與收藏會保留。'))return;const name=draft.name;draft=normalize({name});status('已恢復預設造型。');}
   if(b.dataset.action==='random'){CATEGORIES.forEach(c=>{const values=AVAILABLE[c.key].filter(i=>!genderBlocked(draft.parts.body,c.key,i));if(c.key!=='hair'&&values.length)draft.parts[c.key]=values[Math.floor(Math.random()*values.length)];});status('新造型準備好了！');}
   paintPreview();paintOptions();
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  document.body.appendChild(dialog);paintPreview();paintOptions();paintSlots();dialog.showModal();$('.ae-close').focus();
 }
 window.AvatarEditor={open,svg,image,current,normalize,categories:CATEGORIES,palette:PALETTE,available:AVAILABLE,defaults:normalize(DEFAULT)};
 document.dispatchEvent(new Event('avatar-editor-ready'));
})();


