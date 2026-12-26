(function (root) {
  'use strict';
  const types = {
    water:'水面波紋', mist:'水霧', lamp:'暖燈', chimney:'炊煙',
    petal:'飄落花瓣', leaf:'落葉', flag:'布旗', bug:'螢火蟲',
    sparkle:'晶石閃光', ripple:'噴泉波紋', reed:'蘆葦', chime:'風鈴'
  };
  const effect = (kind, x, y, size, label) => ({kind,x,y,size,label:label || types[kind]});
  const stages = [
    {id:'forest-square', name:'森林廣場',group:'村莊',effects:[effect('ripple',.35,.45,.085,'廣場噴泉'),effect('lamp',.50,.19,.045,'正門燈'),effect('lamp',.16,.15,.041,'左宅燈'),effect('lamp',.84,.16,.041,'右宅燈'),effect('lamp',.20,.83,.041,'左下宅燈'),effect('lamp',.83,.80,.041,'右下宅燈'),effect('petal',.30,.40,.22),effect('petal',.68,.72,.20)]},
    {id:'fishing-village',name:'溪畔漁村',group:'村莊',effects:[effect('water',.15,.40,.12,'左岸水紋'),effect('water',.50,.44,.12,'中央水紋'),effect('water',.82,.43,.11,'碼頭水紋'),effect('lamp',.756,.19,.041,'碼頭燈籠'),effect('lamp',.30,.18,.041,'左岸燈'),effect('chimney',.117,.075,.049),effect('chimney',.62,.09,.049,'右宅炊煙')]},
    {id:'forest-market',name:'森林市集',group:'村莊',effects:[effect('flag',.12,.30,.055,'左側布旗'),effect('flag',.50,.28,.055,'中央布旗'),effect('flag',.88,.30,.055,'右側布旗'),effect('lamp',.20,.52,.045,'左攤燈'),effect('lamp',.50,.56,.045,'中攤燈'),effect('lamp',.793,.393,.049,'右攤燈'),effect('petal',.35,.60,.19),effect('petal',.70,.62,.19)]},
    {id:'garden-kitchen',name:'花園廚房村',group:'村莊',effects:[effect('chimney',.25,.07,.06,'左宅炊煙'),effect('chimney',.60,.065,.065,'廚房炊煙'),effect('chimney',.87,.10,.055,'右宅炊煙'),effect('lamp',.531,.305,.055,'廚房門燈'),effect('lamp',.22,.35,.045,'左園燈'),effect('lamp',.80,.42,.045,'右園燈'),effect('leaf',.30,.45,.18),effect('leaf',.69,.43,.18)]},
    {id:'oak-workshop',name:'橡木工坊街',group:'村莊',effects:[effect('chimney',.237,.065,.065,'工坊炊煙'),effect('chimney',.70,.07,.06,'右宅炊煙'),effect('lamp',.287,.294,.053,'工坊爐光'),effect('lamp',.624,.284,.040,'木工店燈'),effect('lamp',.15,.55,.045,'左街燈'),effect('lamp',.85,.55,.045,'右街燈'),effect('leaf',.50,.62,.18)]},
    {id:'firefly-forest',name:'螢火苔光林',group:'冒險',effects:[effect('bug',.32,.54,.20,'林間螢火蟲'),effect('bug',.70,.37,.17,'林道螢火蟲'),effect('leaf',.53,.54,.22)]},
    {id:'mushroom-valley',name:'蘑菇谷',group:'冒險',effects:[effect('sparkle',.26,.52,.117,'菇傘微光'),effect('bug',.65,.49,.15,'孢子微光'),effect('petal',.55,.33,.22)]},
    {id:'reed-gorge',name:'蘆葦溪谷',group:'冒險',effects:[effect('water',.27,.31,.118,'上游水流'),effect('water',.73,.62,.105,'下游水流'),effect('mist',.176,.145,.052),effect('reed',.755,.709,.044)]},
    {id:'moon-cave',name:'月光石窟',group:'冒險',effects:[effect('sparkle',.075,.408,.095,'左洞晶光'),effect('sparkle',.905,.418,.09,'右洞晶光'),effect('lamp',.26,.13,.061,'左洞燈火'),effect('lamp',.765,.135,.061,'右洞燈火')]},
    {id:'wind-chime',name:'風鈴山徑',group:'冒險',effects:[effect('chime',.877,.126,.05),effect('leaf',.53,.37,.24),effect('mist',.67,.56,.12,'山間薄霧')]}
  ];
  const TAU = Math.PI * 2;
  const rand = n => {
    const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value) - .5;
  };
  const wave = v => (Math.sin(v)+1)*.5;
  const loop = (t,n) => ((t+n)%1+1)%1;
  const sparkle = (g,x,y,r) => {
    g.beginPath();
    g.moveTo(x-r,y); g.quadraticCurveTo(x,y,x,y-r);
    g.quadraticCurveTo(x,y,x+r,y); g.quadraticCurveTo(x,y,x,y+r);
    g.quadraticCurveTo(x,y,x-r,y); g.fill();
  };
  function glow(g,x,y,r, inner) {
    const grad=g.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,inner); grad.addColorStop(1,'#ffcf6000');
    g.fillStyle=grad; g.fillRect(x-r,y-r,r*2,r*2);
  }
  function draw(g, e, t, sequence) {
    const phase = sequence*1.59;
    g.save();
    g.translate(e.x*960, e.y*640);
    const s=e.size*960;
    g.scale(s,s);
    g.lineCap='round';
    if(e.kind==='lamp'){
      const pulse=wave(t*4+phase)*.14+wave(t*8.3)*.07+.61;
      g.globalAlpha=pulse; glow(g,0,0,1,'#ffe6a48f');
    } else if(e.kind==='water'||e.kind==='ripple'){
      for(let i=0;i<7;i++){
        const p=loop(t*(e.kind==='ripple'?.58:.23),i/7+sequence*.12);
        const y=(rand(i+7)*.36);
        g.globalAlpha=Math.sin(p*Math.PI)*.39;
        g.strokeStyle='#ecfbdf';g.lineWidth=.016;
        g.beginPath();
        if(e.kind==='ripple')g.ellipse(0,0,.04+p*.55,.025+p*.24,0,.13,4.85);
        else {
          const x=(p-.5)*1.55;
          g.moveTo(x-.19,y);g.quadraticCurveTo(x-.05,y-.075,x+.14,y-.02);
        }
        g.stroke();
      }
    } else if(e.kind==='chimney'||e.kind==='mist'){
      const mist=e.kind==='mist';
      for(let i=0;i<6;i++){
        const p=loop(t*(mist?.12:.33),i/6);
        g.globalAlpha=Math.sin(p*Math.PI)*(mist?.22:.44);
        const x=Math.sin(p*4.6+phase)*p*.3+p*.33, y=-p*(mist?.33:1.55);
        g.save();g.translate(x,y);g.scale(mist?2:.85,mist?.28:.59);
        glow(g,0,0,.23+p*.38,'#fff6e598');g.restore();
      }
    } else if(e.kind==='bug'||e.kind==='sparkle'){
      for(let i=0;i<8;i++){
        const n=i*7+sequence*83;
        const x=rand(n)*.88+Math.sin(t*.67+i)*.06;
        const y=rand(n+1)*.61+Math.cos(t*.82+i)*.055;
        const a=wave(t*2.5+i*2.89)**2;
        g.globalAlpha=a*.88;
        if(e.kind==='bug'){
          glow(g,x,y,.066,'#ffe18ba5');g.fillStyle='#fff0b7';g.beginPath();g.arc(x,y,.011,0,TAU);g.fill();
        }else {g.fillStyle='#faf0ff';sparkle(g,x,y,.014+a*.015);}
      }
    } else if(e.kind==='leaf'||e.kind==='petal'){
      for(let i=0;i<6;i++){
        const p=loop(t*.155,i/6+phase);
        const x=(p-.65)*1.05+rand(i+19)*.45;
        const y=p*.65+rand(i+24)*.49+Math.sin(t+i)*.04;
        g.save();g.translate(x,y);g.rotate(p*TAU+i);g.globalAlpha=Math.sin(p*Math.PI)*.72;
        g.fillStyle=e.kind==='petal'?'#f6b3ba':'#c5bc70';
        g.beginPath();g.ellipse(0,0,.023,.010,0,0,TAU);g.fill();g.restore();
      }
    } else {
      const swing=Math.sin(t*(e.kind==='flag'?3.2:2.3)+phase)*.13;
      g.rotate(swing);
      g.lineWidth=.030;g.strokeStyle='#5e4627';
      g.fillStyle=e.kind==='flag'?'#d29b4e':'#e2bc6d';
      if(e.kind==='flag'){
        g.beginPath();g.moveTo(0,-.32);g.lineTo(0,.57);g.stroke();
        g.beginPath();g.moveTo(.02,-.29);g.quadraticCurveTo(.29,-.22,.58,-.33);
        g.lineTo(.44,-.04);g.quadraticCurveTo(.26,.08,.02,.02);g.closePath();g.fill();g.stroke();
      } else if(e.kind==='chime'){
        g.beginPath();g.moveTo(0,-.34);g.lineTo(0,.35);g.stroke();
        g.beginPath();g.moveTo(-.16,.14);g.quadraticCurveTo(0,-.30,.16,.14);g.closePath();g.fill();g.stroke();
        g.fillStyle='#dc9f62';g.fillRect(-.07,.34,.14,.24);
      } else {
        for(let i=0;i<5;i++){
          const x=(i-2)*.12, bend=Math.sin(t*2.4+i*.57)*.09;
          g.strokeStyle='#73874b';g.beginPath();g.moveTo(x,.32);g.quadraticCurveTo(x,.02,x+bend,-.33+i*.028);g.stroke();
          g.beginPath();g.ellipse(x+bend,-.34+i*.028,.034,.12,-bend*3,0,TAU);g.fill();
        }
      }
    }
    g.restore();
  }
  function paint(g, effects, seconds) {
    const {width,height}=g.canvas;
    g.clearRect(0,0,width,height);
    g.save();g.scale(width/960,height/640);
    effects.forEach((e,i) => draw(g,e,seconds,i));
    g.restore();
  }
  const api={types,stages,paint};
  if(typeof module!=='undefined')module.exports=api; else root.ForestMapEffects=api;
})(globalThis);
