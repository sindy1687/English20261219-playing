const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..'),ctx={window:{},document:{dispatchEvent(){}},Event:class{}};vm.createContext(ctx);
for(const file of ['avatar-art.js','avatar-editor.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
const a=ctx.window.AvatarEditor;assert.equal(Object.keys(ctx.window.AvatarArt).length,82);
assert.notEqual(a.svg({parts:{body:0}}),a.svg({parts:{body:1}}));
assert.equal(a.normalize({parts:{eyes:5,cape:3}}).parts.eyes,0);
assert.equal(a.normalize({parts:{cape:3}}).parts.cape,0);
assert(a.svg({}).includes('data:image/png;base64,'));
fs.writeFileSync(path.join(root,'portrait-check.html'),`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="avatar-editor.css"><script src="avatar-art.js"></script><script src="avatar-editor.js"></script><script>
document.write('<body>');AvatarEditor.open({onSave:async d=>{if(d.type!=='custom')throw Error('save');}});
const dialog=document.querySelector('dialog');
if(dialog.querySelectorAll('[data-category]').length!==18)throw Error('categories');
dialog.querySelector('[data-category="eyes"]').click();
if(dialog.querySelectorAll('[data-option]:not(:disabled)').length!==2)throw Error('availability');
dialog.querySelector('[data-body="0"]').click();
if(!dialog.querySelector('.ae-figure').innerHTML.includes('scale(.425)'))throw Error('male');
dialog.querySelector('[data-body="1"]').click();
dialog.querySelector('[data-category="body"]').click();
for(const key of ['frontHair','backHair','top','shoes','cape']){dialog.querySelector('[data-category='+key+']').click();dialog.querySelectorAll('[data-option]')[1].click();} document.title='AVATAR PASS';</script>`);
console.log('PASS: supplied art, male/female alignment, pending selections, PNG embedding.');



