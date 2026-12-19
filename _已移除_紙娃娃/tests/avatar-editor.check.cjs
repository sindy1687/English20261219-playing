const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..');
const data=new Map();let who='one';
const ctx={window:{ASTRA:{user:()=>who}},document:{dispatchEvent(){}},Event:class {},localStorage:{getItem:k=>data.get(k)||null}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'avatar-editor.js'),'utf8'),ctx);
const a=ctx.window.AvatarEditor;
assert.equal(a.categories.length,18);
const def=a.normalize();assert.equal(def.parts.body,1);assert.equal(def.colors.hair,1);
assert.equal(a.normalize({parts:{body:900,top:-5},colors:{hair:999}}).parts.top,0);
assert.equal(a.normalize({parts:{body:900},colors:{hair:999}}).colors.hair,1);
for(const cat of a.categories){
 const results=new Set();
 for(let i=0;i<cat.options.length;i++){const d=a.normalize();if(cat.key==='hair')d.colors.hair=i;else d.parts[cat.key]=i;const art=a.svg(d);assert(!art.includes('undefined')&&!art.includes('NaN'),cat.key+' invalid SVG');results.add(art);}
 assert.equal(results.size,cat.options.length,cat.key+' options must produce distinct artwork');
}
data.set('zodiac_character_one',JSON.stringify({...def,type:'custom'}));assert(a.current());who='two';assert.equal(a.current(),null);
assert(a.image(def).startsWith('data:image/svg+xml'));assert(a.svg(def,true).includes('300 65 424 424'));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(match[1].trim())new vm.Script(match[1]);
const bootstrap=`<script>localStorage.setItem('zodiac_session',JSON.stringify({username:'avatar_integration_test',token:'local-test'}));for(const k of Object.keys(localStorage))if(k.endsWith('_avatar_integration_test'))localStorage.removeItem(k);</script>`;
const fixture=html.replace('<head>','<head>'+bootstrap).replace('</body>','<script src="tests/avatar-editor.integration.js"></script></body>');
fs.writeFileSync(path.join(root,'portrait-check.html'),fixture);
console.log('PASS: all option counts and distinct SVGs, data validation, account isolation, avatar crop, inline JS syntax. Browser fixture ready.');
