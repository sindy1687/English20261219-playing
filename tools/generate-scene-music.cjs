// Original eight-bar loops. Run with Node; no network or external samples.
const fs=require('fs'),path=require('path');
const tracks={
 home:{title:'星光學院',root:60,beat:.52,melody:[0,4,7,12,11,7,4,2,0,7,9,12,14,11,7,4]},
 treasury:{title:'星辰寶庫',root:65,beat:.43,melody:[0,7,9,12,7,4,2,7,9,12,14,16,14,9,7,4]},
 library:{title:'月光書頁',root:62,beat:.68,melody:[0,2,7,4,9,7,4,2,0,4,11,9,7,4,2,7]},
 forge:{title:'星火工坊',root:57,beat:.38,melody:[0,3,7,12,10,7,5,3,0,7,10,14,12,10,7,3],minor:true},
 team:{title:'並肩的星光',root:60,beat:.47,melody:[0,7,4,9,7,12,11,7,4,7,12,16,14,12,7,4]},
 collection:{title:'星願珍藏',root:67,beat:.60,melody:[0,4,7,11,14,11,7,4,2,7,9,12,11,9,7,4]}
};
const rate=22050,out=path.resolve(__dirname,'../bgm/generated');fs.mkdirSync(out,{recursive:true});
for(const [key,t] of Object.entries(tracks)){
 const duration=t.beat*32,size=Math.round(duration*rate),samples=new Float64Array(size);
 function note(midi,at,len,vol,pad=false){
  const freq=440*2**((midi-69)/12),first=Math.floor(at*rate),count=Math.ceil(len*rate);
  for(let i=0;i<count;i++){
   const time=i/rate,x=i/count,phase=2*Math.PI*freq*time;
   const env=pad?Math.sin(Math.PI*x)**2:Math.min(1,time/.008)*Math.exp(-4*x)*(1-x);
   const tone=pad?Math.sin(phase):Math.sin(phase)+.22*Math.sin(phase*2)*Math.exp(-6*x)+.06*Math.sin(phase*3)*Math.exp(-10*x);
   const index=(first+i)%size;samples[index]+=tone*env*vol;
   // Short stereo-free echoes wrap at the loop boundary for seamless repeats.
   if(!pad){samples[(index+Math.round(rate*.19))%size]+=tone*env*vol*.15;samples[(index+Math.round(rate*.37))%size]+=tone*env*vol*.07;}
  }
 }
 for(let bar=0;bar<8;bar++){
  const root=t.root+[0,-3,-5,-7,0,-3,-5,-7][bar],at=bar*t.beat*4,third=t.minor?3:4;
  for(const n of [root-12,root+third,root+7])note(n,at,t.beat*4,.025,true);
  for(let j=0;j<4;j++){
   note(root+12+t.melody[(bar*4+j)%16],at+j*t.beat,t.beat*2,.10);
   note(root-12+(j%2?7:0),at+j*t.beat,t.beat*.95,.085);
   note(root+[0,third,7,third][j],at+(j+.5)*t.beat,t.beat*.85,.035);
  }
 }
 const peak=Math.max(...Array.from({length:32},(_,j)=>{let max=0;for(let i=j;i<size;i+=32)max=Math.max(max,Math.abs(samples[i]));return max;}));
 const wav=Buffer.alloc(44+size*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(size*2,40);
 for(let i=0;i<size;i++)wav.writeInt16LE(Math.round(samples[i]/Math.max(1,peak/.65)*32767),44+i*2);
 fs.writeFileSync(path.join(out,key+'.wav'),wav);
 console.log(key+': '+t.title+' · '+duration.toFixed(2)+' seconds');
}
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(tracks,null,2)+'\n');
