(function(){
 'use strict';
 const names={starCoin:'金幣',starGem:'星鑽',wishTicket:'星願召喚券'},icons={starCoin:'assets/cg/icon-coin.png',starGem:'assets/cg/icon-diamond.png',wishTicket:'assets/cg/icon-ticket.png'};
 const art={starCoin:'assets/星座/c1263cf1-1957-4322-adfe-2bb82059e1db.webp',starGem:'assets/星座/9997c12f-2a37-42a7-a3ed-dc6fbbf19b9a.webp',wishTicket:'assets/星座/3328692b-1fdb-41da-80f9-0d075b66452f.webp'};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>Number(n||0).toLocaleString('en-US');
 const A=()=>window.ASTRA, api=async(action,data)=>{const j=await A().cloud.api(action,data);if(!j?.success){const e=new Error(j?.message||'雲端讀取失敗');e.definitive=true;throw e;}return j;};
 let dialog,info,tab='gold',quantity=10,product='',busy=false,timer,refreshing=false,previousFocus;
 const pendingKey=()=> 'currency_exchange_pending_'+A().user();
 function pending(){try{return JSON.parse(localStorage.getItem(pendingKey())||'null');}catch(_){return null;}}
 function wallet(){return A()?.wallet.get()||{};}
 function balances(){return Object.keys(names).map(k=>`<span><img src="${icons[k]}" alt="">${names[k]} <b data-wallet="${k}">${fmt(wallet()[k])}</b></span>`).join('');}
 function broadcast(){window.dispatchEvent(new CustomEvent('zwallet',{detail:wallet()}));}
 function updateBalances(){document.querySelectorAll('[data-wallet]').forEach(el=>el.textContent=fmt(wallet()[el.dataset.wallet]));const w=wallet();for(const [id,k] of [['pfCoin','starCoin'],['pfGem','starGem']]){const el=document.getElementById(id);if(el)el.textContent=fmt(w[k]);}
  document.querySelectorAll('.mk-coin b').forEach(el=>el.textContent=fmt(w.starCoin));
  document.querySelectorAll('.sx-wallet span,.wsx-wallet span').forEach(el=>{const src=el.querySelector('img')?.src||'',k=src.includes('ticket')?'wishTicket':src.includes('diamond')?'starGem':src.includes('coin')?'starCoin':null;if(!k)return;let b=el.querySelector('b');if(!b){[...el.childNodes].filter(n=>n.nodeType===3).forEach(n=>n.remove());b=document.createElement('b');el.append(b);}b.textContent=fmt(w[k]);});
 }
 function say(s){if(dialog)dialog.querySelector('.ex-message').textContent=s;}
 async function refresh(){if(busy||refreshing||!dialog||dialog.querySelector('.ex-custom input')===document.activeElement)return;refreshing=true;const user=A().user();try{const next=await api('exchangeInfo');if(!dialog)return;if(user!==A().user()){close();return;}const changed=info&&next.config.version!==info.config.version;info=next;if(!A().cloud.walletPending?.())A().cloud.setWallet(next.wallet,next.at);render();if(changed)say('GM 已更新設定，請確認新的價格與額度。');}catch(e){say(e.message.includes('未知的動作')?'兌換所雲端尚未部署，暫不開放兌換。':e.message);}finally{refreshing=false;}}
 function limits(r){const u=info.usage[r.id]||{},w=wallet();return Math.max(0,Math.min(r.max,Math.floor((w[r.from]||0)/r.effectiveRate),r.daily?Math.max(0,r.daily-(u.daily||0)):Infinity,r.weekly?Math.max(0,r.weekly-(u.weekly||0)):Infinity));}
 function render(){if(!dialog)return;const host=dialog.querySelector('.ex-content');dialog.querySelector('.ex-balances').innerHTML=balances();dialog.querySelectorAll('[data-ex-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.exTab===tab)));
  if(tab==='gold'){host.innerHTML='<div class="ex-learning"><h2>累積金幣，從學習開始</h2><p>透過英文答題、冒險、任務與交易取得金幣。沒有現金儲值，也不提供反向兌換。</p><button data-learn>前往學習冒險與今日任務</button></div>';return;}
  if(!info){const to=tab==='tickets'?'wishTicket':'starGem',from=tab==='tickets'?'starGem':'starCoin';host.innerHTML=exchangeStage(from,to,null,null)+exchangeControls(null);return;}
  const r=info.config.rates.find(x=>x.id===tab),u=info.usage[tab]||{},mx=limits(r),cost=quantity*r.effectiveRate,w=wallet();
  const valid=Number.isSafeInteger(quantity)&&quantity>=r.min&&quantity<=mx;
  const quota=Math.min(r.daily?Math.max(0,r.daily-(u.daily||0)):Infinity,r.weekly?Math.max(0,r.weekly-(u.weekly||0)):Infinity);
  host.innerHTML=exchangeStage(r.from,r.to,cost,quantity)+exchangeControls({r,u,mx,cost,w,valid,quota});
 }
 function exchangeControls(data){
  const {r,u,mx,cost,w,valid,quota}=data||{};
  return `<div class="ex-controls"><div class="ex-toolbar"><div class="ex-rate"><span>兌換匯率 <b>${data?fmt(r.effectiveRate)+' : 1':'—'}</b></span><span>剩餘額度 <b>${data?(Number.isFinite(quota)?fmt(quota):'不限'):'—'}</b></span></div><div class="ex-custom"><button data-step="-1" aria-label="減少數量" ${!data||busy?'disabled':''}>−</button><input type="number" min="${data?r.min:1}" max="${data?r.max:1}" step="1" value="${quantity}" aria-label="自訂兌換數量" ${!data||busy?'disabled':''}><button data-step="1" aria-label="增加數量" ${!data||busy?'disabled':''}>＋</button><button data-max ${!data||busy?'disabled':''}>最大</button></div></div><p class="ex-validation" role="status">${!data?'◌　正在讀取雲端匯率與額度…':busy?'◌　正在確認雲端交易…':!r.on?'此兌換路線暫未開放':!valid?'餘額或額度不足，或數量未符合限制':'✧　每份 '+fmt(r.effectiveRate)+' '+names[r.from]+'，取得 1 '+names[r.to]}</p><button class="ex-confirm" data-confirm ${!data||busy||!r.on||!valid?'disabled':''}>✧　確認兌換　✧</button>${data?`<details class="ex-packages"><summary>兌換明細與快捷組合</summary><div class="ex-more"><div class="ex-quota">今日 ${fmt(u.daily)} / ${r.daily?fmt(r.daily):'不限'} ・ 本週 ${fmt(u.weekly)} / ${r.weekly?fmt(r.weekly):'不限'}<small>每日 00:00、每週一 00:00 重設（台灣時間）；限額按取得數量計算。</small></div><div class="ex-summary">兌換後 ${names[r.from]}：${fmt(Math.max(0,(w[r.from]||0)-cost))}　${names[r.to]}：${fmt((w[r.to]||0)+quantity)}<br>目前最多可兌換 ${fmt(mx)} 份</div><div class="ex-products">${info.config.products.filter(p=>p.route===tab&&p.on).map(p=>`<button class="ex-product" data-product="${esc(p.id)}" ${busy||!r.on||p.quantity<r.min||p.quantity>mx?'disabled':''}><img src="${esc(p.image)}" alt=""><strong>${esc(p.name)}</strong><b>${names[r.to]} ×${fmt(p.quantity)}</b><span>${fmt(p.quantity*r.effectiveRate)} ${names[r.from]}</span></button>`).join('')}</div>${pending()?'<button data-retry>查詢／重試上次交易（不重複扣款）</button>':''}</div></details>`:''}</div>`;
 }

 function exchangeStage(from,to,cost,gain){return `<div class="ex-stage"><section class="ex-currency"><img src="${art[from]}" alt=""><div><h2>支付${names[from]}</h2><strong>${cost===null?'—':fmt(cost)}</strong></div></section><span class="ex-arrow" aria-hidden="true">➜</span><section class="ex-currency"><img src="${art[to]}" alt=""><div><h2>獲得${names[to]}</h2><strong>${gain===null?'—':fmt(gain)}</strong></div></section></div>`;}
 function close(){if(busy)return;clearInterval(timer);window.StarAudio?.leave('exchange');window.removeEventListener('resize',fitExchange);dialog?.close();dialog?.remove();dialog=null;previousFocus?.focus();}
 async function execute(retry){if(busy)return;let request=pending();if(!retry&&request){say('上一筆交易結果尚未確認，請先查詢／重試。');return;}
  if(!request){const r=info.config.rates.find(x=>x.id===tab);if(!window.confirm(`確認花費 ${fmt(quantity*r.effectiveRate)} ${names[r.from]}，取得 ${quantity} ${names[r.to]}？`))return;
   request={txid:crypto.randomUUID(),route:tab,quantity,product,version:info.config.version,rate:r.effectiveRate};
  }
  busy=true;render();say('正在確認雲端交易，請稍候…');const user=A().user();
  try{await A().cloud.flush();if(A().cloud.walletPending?.())throw new Error('錢包仍有未同步變動，請稍後再試');localStorage.setItem(pendingKey(),JSON.stringify(request));
   const j=await api('exchangeExecute',request);if(A().user()!==user)throw new Error('帳號已切換，請回原帳號查詢交易');
   localStorage.removeItem(pendingKey());A().cloud.setWallet(j.wallet,j.at);broadcast();say(`兌換成功：${fmt(j.quantity)} ${names[info.config.rates.find(r=>r.id===j.route).to]}`);
  }catch(e){if(e.definitive)localStorage.removeItem(pendingKey());say(e.message+(pending()?'；可重試同一筆交易。':''));}
  finally{busy=false;await refresh();}
 }
 function fitExchange(){if(!dialog)return;const v=window.visualViewport;const scale=Math.min((v?.width||window.innerWidth)/1672,(v?.height||window.innerHeight)/940)*.98;dialog.style.setProperty('--ex-scale',scale);}
 function open(which='gold'){
  if(!A()?.cloud.on){A()?.toast('兌換需要連線雲端，不會在本機直接加減貨幣。');return;}
  if(dialog){tab=which;render();return;}previousFocus=document.activeElement;tab=which;info=null;product='';quantity=which==='tickets'?1:10;
  dialog=document.createElement('dialog');dialog.className='ex-dialog';dialog.setAttribute('aria-label','星辰貨幣兌換所');dialog.innerHTML=`<header><div><small>ASTRA EXCHANGE</small><h1>星辰貨幣兌換所</h1></div><button data-close aria-label="關閉">×</button></header><div class="ex-balances">${balances()}</div><nav>${[['gold','金幣取得'],['gems','星鑽兌換'],['tickets','星願券兌換']].map(([id,n])=>`<button data-ex-tab="${id}"><img src="${icons[({gold:'starCoin',gems:'starGem',tickets:'wishTicket'})[id]]}" alt="">${n}</button>`).join('')}</nav><p class="ex-message" role="status"></p><div class="ex-content"></div><footer>僅限遊戲虛擬貨幣 ・ 不提供真實金錢儲值或現金兌換</footer>`;
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled||busy)return;
   if(b.hasAttribute('data-close'))return close();if(b.dataset.exTab){tab=b.dataset.exTab;product='';quantity=tab==='tickets'?1:10;render();return;}
   if(b.hasAttribute('data-learn')){close();document.querySelector('.learn')?.focus();A().toast('請選擇首頁學習冒險，或完成右側今日任務。');return;}
   if(b.dataset.product){const p=info.config.products.find(p=>p.id===b.dataset.product);quantity=p.quantity;product=p.id;}
   if(b.dataset.step){quantity=Math.max(1,quantity+Number(b.dataset.step));product='';}
   if(b.hasAttribute('data-max')){quantity=limits(info.config.rates.find(r=>r.id===tab));product='';}
   if(b.hasAttribute('data-confirm'))return execute(false);if(b.hasAttribute('data-retry'))return execute(true);render();
  });dialog.addEventListener('change',e=>{if(e.target.type==='number'){quantity=Number(e.target.value);product='';render();}});
  document.body.append(dialog);fitExchange();window.addEventListener('resize',fitExchange);dialog.showModal();window.StarAudio?.enter('exchange','exchange');render();refresh();timer=setInterval(refresh,10000);
 }
 function install(){if(!A())return;
  const existing=document.getElementById('coinVal');if(!existing)return;
  const strip=document.createElement('div');strip.className='ex-home-wallet';strip.setAttribute('role','group');strip.setAttribute('aria-label','遊戲資源與兌換');strip.innerHTML=Object.entries(names).map(([key,n])=>`<button class="ex-resource" type="button" title="${n}・點擊取得與兌換" aria-label="${n}取得與兌換" data-open-ex="${({starCoin:'gold',starGem:'gems',wishTicket:'tickets'})[key]}"><img src="${icons[key]}" alt=""><b data-wallet="${key}"></b></button>`).join('');
  const musicButton=document.createElement('button');musicButton.className='ex-audio-toggle';musicButton.type='button';
  musicButton.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M9 3v12.2A4 4 0 1 0 11 19V7l9-2v8.2A4 4 0 1 0 22 17V0L9 3z"/></svg><span>音樂</span><i aria-hidden="true"></i>';
  const syncMusicButton=()=>{const s=window.StarAudio?.musicState?.()||{enabled:false,status:'idle'};const labels={idle:'點一下播放音樂',blocked:'點一下播放音樂',loading:'音樂載入中',playing:'音樂播放中',synth:'配樂播放中',fallback:'原音檔載入失敗，正在播放備用配樂',muted:'音樂已關閉',paused:'音樂暫停中',silent:'這個畫面沒有音樂'};musicButton.dataset.state=s.status;musicButton.setAttribute('aria-pressed',String(s.enabled));musicButton.title=(labels[s.status]||labels.idle)+(s.title?'：'+s.title:'')+'（點一下打開音量設定）';musicButton.setAttribute('aria-label',musicButton.title);};
  musicButton.addEventListener('click',()=>{window.AM?.panel();syncMusicButton();});syncMusicButton();window.addEventListener('focus',syncMusicButton);window.addEventListener('astra-audio',syncMusicButton);
  existing.parentElement.style.display='none';document.getElementById('gemVal').parentElement.style.display='none';existing.parentElement.parentElement.append(strip,musicButton);
  strip.addEventListener('click',e=>{const b=e.target.closest('[data-open-ex]');if(b)open(b.dataset.openEx);});updateBalances();
  window.addEventListener('zwallet',updateBalances);setInterval(updateBalances,2000);
  document.addEventListener('click',e=>{const plus=e.target.closest('.sx-wallet i');if(!plus)return;const parent=plus.parentElement;const pic=parent.querySelector('img')?.src||'';open(pic.includes('diamond')?'gems':pic.includes('ticket')?'tickets':'gold');});
 }
 async function admin(host){if(!host)return;host.classList.add('ex-admin');host.innerHTML='<p>讀取雲端兌換設定…</p>';const call=window.ZTeacher.call;
  try{const j=await call('exchangeAdmin');if(!j.success)throw new Error(j.message);const c=j.config;
   host.innerHTML=`<h2>星辰貨幣兌換所</h2><p>所有額度以「取得數量」計算，0 表示不限。只提供三條單向路線。圖片可使用素材路徑或 HTTPS 網址；上傳圖片請使用左側「圖片管理」。</p><form><div class="ex-admin-rates">${c.rates.map(r=>`<fieldset data-route="${r.id}"><legend>${esc(r.label)}</legend>${[['rate','每份花費'],['min','最低數量'],['max','單次上限'],['daily','每日上限'],['weekly','每週上限'],['activityRate','活動每份花費（0 停用）']].map(([k,n])=>`<label>${n}<input data-key="${k}" type="number" min="0" step="1" value="${r[k]}"></label>`).join('')}<label>活動開始（含時區）<input data-key="start" placeholder="2026-12-20T00:00:00+08:00" value="${esc(r.start)}"></label><label>活動結束（不含）<input data-key="end" value="${esc(r.end)}"></label><label><input type="checkbox" data-key="on" ${r.on?'checked':''}>啟用路線</label></fieldset>`).join('')}</div><div class="ex-admin-products">${c.products.map(p=>`<fieldset data-product="${p.id}"><legend>${esc(p.id)}</legend><label>名稱<input data-key="name" value="${esc(p.name)}"></label><label>取得數量<input type="number" data-key="quantity" min="1" value="${p.quantity}"></label><label>圖片路徑／網址<input data-key="image" value="${esc(p.image)}"></label><label><input type="checkbox" data-key="on" ${p.on?'checked':''}>上架</label></fieldset>`).join('')}</div><button type="button" data-add-product>新增商品</button><button type="submit">發布設定至全服</button><p class="ex-admin-status" role="status"></p></form><h3>最近 200 筆兌換紀錄</h3><input data-log-filter placeholder="搜尋帳號或交易編號"><div class="ex-log-table"><table><thead><tr><th>時間</th><th>帳號</th><th>路線</th><th>數量</th><th>花費</th><th>交易編號</th></tr></thead><tbody>${j.logs.map(l=>`<tr><td>${esc(new Date(l.at).toLocaleString())}</td><td>${esc(l.user)}</td><td>${esc(l.route)}</td><td>${l.quantity}</td><td>${l.cost}</td><td>${esc(l.txid)}</td></tr>`).join('')}</tbody></table></div>`;
   host.querySelector('[data-log-filter]').oninput=e=>host.querySelectorAll('tbody tr').forEach(tr=>tr.hidden=!tr.textContent.includes(e.target.value));
   host.querySelector('[data-add-product]').onclick=()=>{const id='custom-'+Date.now();const p={id,route:'gems',name:'新商品',quantity:10,on:false,image:icons.starGem};c.products.push(p);const f=document.createElement('fieldset');f.dataset.product=id;f.innerHTML=`<legend>${id}</legend><label>路線<select data-key="route"><option value="gems">星鑽</option><option value="tickets">星願券</option></select></label><label>名稱<input data-key="name" value="新商品"></label><label>數量<input data-key="quantity" type="number" value="10"></label><label>圖片<input data-key="image" value="${icons.starGem}"></label><label><input data-key="on" type="checkbox">上架</label>`;host.querySelector('.ex-admin-products').append(f);};
   host.querySelector('form').onsubmit=async e=>{e.preventDefault();const msg=host.querySelector('.ex-admin-status'),btn=host.querySelector('[type=submit]');
    for(const group of ['rates','products'])for(const entry of c[group]){const field=host.querySelector(`[data-${group==='rates'?'route':'product'}="${entry.id}"]`);field.querySelectorAll('[data-key]').forEach(i=>entry[i.dataset.key]=i.type==='checkbox'?i.checked:i.type==='number'?Number(i.value):i.value);}
    if(!window.confirm('確認發布兌換設定？已開啟兌換所的玩家會自動更新。'))return;btn.disabled=true;try{const result=await call('exchangePublish',{version:c.version,config:c});if(!result.success)throw new Error(result.message);c.version=result.version;msg.textContent='已發布；玩家會在下次更新時取得新設定，交易會立即使用新版本。';}catch(err){msg.textContent=err.message;}finally{btn.disabled=false;}
   };
  }catch(e){host.innerHTML='<p>'+esc(e.message||'兌換所雲端尚未部署')+'</p>';}
 }
 window.CurrencyExchange={open,admin};window.WalletService={get:()=>({gold:wallet().starCoin||0,starGems:wallet().starGem||0,summonTickets:wallet().wishTicket||0}),exchange:open};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();
