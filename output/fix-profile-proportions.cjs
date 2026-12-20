const fs=require('fs');
for(const p of ['cardgame.js','星語魔法學院/cardgame.js']){
 let s=fs.readFileSync(p,'utf8');
 s=s.replace("const english=document.createElement('b');english.textContent=d.sentence;words.append(english);","const english=document.createElement('b');const line=CardVoice.lines(d,'greet');english.textContent=line[0];words.append(english);");
 s=s.replace("meaning.textContent=d.sentenceZh||d.sentenceCN||d.word;","meaning.textContent=line[1]||'';");
 s=s.replace("say.onclick=()=>CG.speak(d.sentence);","say.onclick=()=>CG.talk(d.id);");
 s=s.replace("  const [evolve,enhance,reset]=find('.pr-footer').children;",`  const fit=()=>{const scale=Math.min(innerWidth/1672,innerHeight/941);find('.cv-wrap').style.transform='translate(-50%,-50%) scale('+scale+')'};
  fit();const observer=new ResizeObserver(fit);observer.observe(document.documentElement);
  const cleanup=new MutationObserver(()=>{if(!ov.isConnected){observer.disconnect();cleanup.disconnect()}});cleanup.observe(document.body,{childList:true});
  reader.scrollTop=0;
  const [evolve,enhance,reset]=find('.pr-footer').children;`);
 s=s.replace("    if (host.matches('.cv-art')) host = host.parentElement;",`    if (host.matches('.cv-art')) host = host.parentElement;
    var quote=host.querySelector('.pr-quote');
    if(quote){quote.querySelector('b').textContent=ln[0];quote.querySelector('small').textContent=ln[1]||'';return null;}`);
 fs.writeFileSync(p,s);
}
