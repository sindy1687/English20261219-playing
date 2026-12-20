const fs=require('fs');
for(const base of ['', '星語魔法學院/']){
 const file=base+'cardgame.js';let s=fs.readFileSync(file,'utf8');
 const start=s.indexOf('      (d.tiers && d.tiers.filter(Boolean).length > 1 ?');
 const end=s.indexOf("      '<div class=\"cv-chips\"",start);
 if(start<0||end<0)throw Error('tiers boundary');
 s=s.slice(0,start)+`      '<div class="cv-tiers" aria-label="進化階段">' + ['N','R','SR','SSR'].map(function(t,i){
        var available=i>=RARITY[d.rar].init&&i<=evoCapOf(d), open=available&&i<=st.stage;
        return '<button type="button" class="'+(i===st.stage?'on':'')+(open?'':' lock')+'" '+(open?'':'disabled')+' onclick="CG.tierView(this,'+d.id+','+i+',1)" title="'+t+(available?(open?' 已解鎖':' 尚未解鎖'):' 不在此角色進化路線')+'"><img src="'+faceOf(d,i)+'" alt=""><b>'+t+'</b>'+(open?'':'<i>🔒</i>')+'</button>';
      }).join('')+'</div>' +
`+s.slice(end);
 s=s.replace("const visible=[[0,1,2],[1,3],[4],[5]][i];","const visible=[[0],[1,2,3],[4],[5]][i];");
 s=s.replace("  const crown=find('.profile-frame').cloneNode();",`  const quote=document.createElement('div');
  quote.className='pr-quote';
  const say=document.createElement('button');say.textContent='🔊';say.setAttribute('aria-label','朗讀角色例句');say.onclick=()=>CG.speak(d.sentence);
  const words=document.createElement('div');const english=document.createElement('b');english.textContent=d.sentence;words.append(english);
  const meaning=document.createElement('small');meaning.textContent=d.sentenceZh||d.sentenceCN||d.word;words.append(meaning);quote.append(say,words);
  find('.cv').append(quote);
  const crown=find('.profile-frame').cloneNode();`);
 s=s.replace("  let size=1;","  let size=0;");
 fs.writeFileSync(file,s);
 let html=fs.readFileSync(base+'index.html','utf8').replace(/profile.css\?v=\d+/,'profile.css?v=10').replace(/cardgame.js\?v=(\d+)/,(_,v)=>'cardgame.js?v='+(Number(v)+1));fs.writeFileSync(base+'index.html',html);
}
const preview='output/dex-layout/build-preview.cjs';let p=fs.readFileSync(preview,'utf8');p=p.replace('return source.slice(a,b);',"return name==='fxHtml'?source.slice(a,source.indexOf('\\n',a)):source.slice(a,b);");fs.writeFileSync(preview,p);
