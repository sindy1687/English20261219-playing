/* Runs only in the generated local fixture, using an isolated test account. */
document.addEventListener('DOMContentLoaded',async()=>{
 const assert=(v,m)=>{if(!v)throw Error(m);},click=s=>{const e=document.querySelector(s);assert(e,'Missing '+s);e.click();},wait=()=>new Promise(r=>setTimeout(r,30));
 try {
  window.confirm=()=>true;
  assert(document.querySelectorAll('#cGrid .ccard').length===5,'Keep four presets and custom entry');
  click('#cGrid [data-id="custom"]');
  assert(document.querySelector('#avatarEditor')?.open,'Editor entry');
  assert(document.querySelectorAll('#avatarEditor [data-category]').length===18,'18 categories');
  const expected=[2,3,8,6,6,6,10,10,12,8,8,6,6,10,6,8,6,6];
  AvatarEditor.categories.forEach((cat,i)=>{
   click('[data-category="'+cat.key+'"]');
   assert(document.querySelectorAll('[data-option]').length===expected[i],cat.key+' count');
   click('[data-option="'+(expected[i]-1)+'"]');
   assert(document.querySelector('[data-option="'+(expected[i]-1)+'"]').getAttribute('aria-pressed')==='true',cat.key+' selected');
  });
  const before=document.querySelector('.ae-figure').innerHTML;
  click('[data-category="hair"]');click('[data-color="9"]');
  assert(document.querySelector('.ae-figure').innerHTML!==before,'Color preview changes');
  const key='zodiac_character_'+ASTRA.user();assert(!localStorage.getItem(key),'Preview does not save');
  window.confirm=()=>false;click('[data-action="reset"]');assert(document.querySelector('[data-color="9"]').getAttribute('aria-pressed')==='true','Reset cancellation');
  window.confirm=()=>true;click('[data-action="reset"]');
  assert(document.querySelector('[data-color="1"]').getAttribute('aria-pressed')==='true','Reset default color');
  const name=document.querySelector('#aeName');name.value='測試冒險者';name.dispatchEvent(new Event('input',{bubbles:true}));
  for(let i=0;i<5;i++){if(i)click('[data-action="random"]');click('[data-look="'+i+'"]');}
  click('[data-look="0"]');click('[data-action="save"]');await wait();
  const saved=JSON.parse(localStorage.getItem(key));assert(saved.type==='custom'&&saved.kind==='custom','Save schema');
  assert(saved.looks.length===5&&saved.looks.every(Boolean),'Five saved outfits');
  assert(document.querySelector('#homeView').hidden===false,'Returns to homepage');
  assert(document.querySelector('#avatarImg').src.startsWith('data:image/svg+xml'),'Avatar synchronized');
  assert(document.querySelector('.char-edit-preview img').src.startsWith('data:image/svg+xml'),'Full portrait synchronized');
  click('.char-edit-preview');assert(document.querySelector('#aeName').value==='測試冒險者','Reopen saved name');
  click('[data-action="random"]');click('[data-action="close"]');
  assert(localStorage.getItem(key)===JSON.stringify(saved),'Discard preserves saved appearance');
  click('#editChar');click('[data-preset="explorer"]');await wait();
  const preset=JSON.parse(localStorage.getItem(key));assert(preset.type==='preset'&&preset.looks.length===5,'Preset switch preserves outfits');
  assert(AvatarEditor.current()===null,'Preset does not use custom combat art');
  click('.char-edit-preview');click('[data-look="0"]');click('[data-action="save"]');await wait();
  const u=ASTRA.user();localStorage.setItem('zodiac_cg_cards_'+u,JSON.stringify([{uid:'test-card',cid:1,stage:0,star:2,lv:1,xp:0}]));
  localStorage.setItem('zodiac_cg_teams_'+u,JSON.stringify([{name:'Test',slots:['test-card',null,null,null,null,null]}]));
  CG.open('wq');CG.wqStage(1);click('.wq-go');
  assert(document.querySelector('.wqb-me img').src.startsWith('data:image/svg+xml'),'Combat uses custom body');
  assert(document.querySelector('.wqb-player .av').src.startsWith('data:image/svg+xml'),'Combat uses custom avatar');
  click('.wqb-pause');click('.wq-flee');await wait();
  assert(!localStorage.getItem('zodiac_character_other_avatar_test'),'Account isolation');
  AvatarEditor.open({value:JSON.parse(localStorage.getItem(key)),onSave:async()=>{throw Error('模擬儲存失敗');}});
  click('[data-action="save"]');await wait();assert(document.querySelector('#avatarEditor').open,'Save failure keeps editor');assert(document.querySelector('.ae-status').textContent.includes('失敗'),'Save failure message');
  click('[data-action="close"]');
  AvatarEditor.open({value:JSON.parse(localStorage.getItem(key)),onSave:async()=>{}});
  document.title='AVATAR PASS';document.documentElement.dataset.testResult='PASS';
 }catch(e){document.title='AVATAR FAIL '+e.message;document.documentElement.dataset.testResult=e.message;console.error(e);}
});
