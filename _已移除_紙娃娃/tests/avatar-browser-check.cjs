/* Headless Chrome via CDP pipe: exact viewport sizing, independent test profile. */
const cp=require('child_process'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const root=path.resolve(__dirname,'..'),width=Number(process.argv[2])||1920,height=Number(process.argv[3])||1080;
const chrome=cp.spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--no-first-run','--remote-debugging-pipe','--user-data-dir='+path.join(process.env.TEMP,'avatar-editor-cdp-check')],{stdio:['ignore','ignore','ignore','pipe','pipe']});
let count=0,buffer='',pending=new Map();
chrome.stdio[4].on('data',b=>{buffer+=b;let end;while((end=buffer.indexOf('\0'))>=0){const s=buffer.slice(0,end);buffer=buffer.slice(end+1);if(!s)continue;const m=JSON.parse(s),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}}});
const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++count;pending.set(id,{resolve,reject});chrome.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');});
const timeout=setTimeout(()=>{console.error('Browser test timed out');chrome.kill();process.exit(1);},30000);
(async()=>{try{
 const {targetId}=await call('Target.createTarget',{url:'about:blank'}),{sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sessionId);
 await call('Page.navigate',{url:pathToFileURL(path.join(root,'portrait-check.html')).href},sessionId);
 let result;
 for(let i=0;i<50;i++){await new Promise(r=>setTimeout(r,120));result=await call('Runtime.evaluate',{expression:'document.title',returnByValue:true},sessionId);if(String(result.result?.value).startsWith('AVATAR '))break;}
 if(result.result?.value!=='AVATAR PASS')throw Error('Integration: '+result.result?.value);
 const bounds=await call('Runtime.evaluate',{expression:`JSON.stringify({width:innerWidth,height:innerHeight,editorWidth:document.getElementById('avatarEditor').clientWidth,overflow:document.getElementById('avatarEditor').scrollWidth>innerWidth+1,footer:[...document.querySelectorAll('.ae-actions button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})})`,returnByValue:true},sessionId);
 const box=JSON.parse(bounds.result.value);if(box.overflow||!box.footer)throw Error('Layout '+JSON.stringify(box));
 const shot=await call('Page.captureScreenshot',{format:'png'},sessionId);fs.writeFileSync(path.join(root,'avatar-editor-preview-'+width+'.png'),Buffer.from(shot.data,'base64'));
 console.log('PASS',JSON.stringify(box));
 await call('Browser.close');
}catch(e){console.error(e.message);chrome.kill();process.exitCode=1;}finally{clearTimeout(timeout);}})();
