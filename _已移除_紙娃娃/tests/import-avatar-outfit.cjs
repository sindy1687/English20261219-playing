const fs=require('fs'),path=require('path'),rl=require('readline');
const source=process.argv[2],out=path.resolve(__dirname,'../assets/avatar/source');
(async()=>{let latest=[];for await(const line of rl.createInterface({input:fs.createReadStream(source)})){
 if(!line.includes('input_image'))continue;let msg;try{msg=JSON.parse(line);}catch{continue;}
 if(msg.type!=='response_item'||msg.payload?.role!=='user')continue;
 const pics=(msg.payload.content||[]).filter(c=>c.type==='input_image'&&c.image_url?.startsWith('data:image/'));
 if(pics.length===5)latest=pics.map(c=>c.image_url);
}if(latest.length!==5)throw Error('No six-image user upload found');
fs.mkdirSync(out,{recursive:true});
const names=['back-hair-01','front-hair-01','top-01','shoes-01','cape-01'];
latest.forEach((uri,i)=>{const b=Buffer.from(uri.split(',')[1],'base64');const ext=b.subarray(1,4).toString()==='PNG'?'.png':'.jpg';fs.writeFileSync(path.join(out,names[i]+ext),b);console.log(names[i]+ext,b.length);});})();

