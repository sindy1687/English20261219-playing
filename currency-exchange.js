(function(){
 'use strict';
 const names={starCoin:'金幣',starGem:'星鑽',wishTicket:'星願召喚券'},icons={starCoin:'assets/cg/icon-coin.png',starGem:'assets/cg/icon-diamond.png',wishTicket:'assets/cg/icon-ticket.png'};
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
 async function refresh(){if(busy||refreshing||!dialog||dialog.querySelector('.ex-custom input')===document.activeElement)return;refreshing=true;const user=A().user();try{const next=await api('exchangeInfo');if(user!==A().user()){close();return;}const changed=info&&next.config.version!==info.config.version;info=next;if(!A().cloud.walletPending?.())A().cloud.setWallet(next.wallet,next.at);render();if(changed)say('GM 已更新設定，請確認新的價格與額度。');}catch(e){say(e.message.includes('未知的動作')?'兌換所雲端尚未部署，暫不開放兌換。':e.message);}finally{refreshing=false;}}
 function limits(r){const u=info.usage[r.id]||{},w=wallet();return Math.max(0,Math.min(r.max,Math.floor((w[r.from]||0)/r.effectiveRate),r.daily?Math.max(0,r.daily-(u.daily||0)):Infinity,r.weekly?Math.max(0,r.weekly-(u.weekly||0)):Infinity));}
 function render(){if(!dialog)return;const host=dialog.querySelector('.ex-content');dialog.querySelector('.ex-balances').innerHTML=balances();dialog.querySelectorAll('[data-ex-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.exTab===tab)));
  if(tab==='gold'){host.innerHTML='<div class="ex-learning"><h2>累積金幣，從學習開始</h2><p>透過英文答題、冒險、任務與交易取得金幣。沒有現金儲值，也不提供反向兌換。</p><button data-learn>前往學習冒險與今日任務</button></div>';return;}
  if(!info){host.innerHTML='<p>正在讀取雲端匯率與額度…</p>';return;}
  const r=info.config.rates.find(x=>x.id===tab),u=info.usage[tab]||{},mx=limits(r),cost=quantity*r.effectiveRate,w=wallet();
  host.innerHTML=`<div class="ex-products">${info.config.products.filter(p=>p.route===tab&&p.on).map(p=>`<button class="ex-product" data-product="${esc(p.id)}" ${!r.on||p.quantity<r.min||p.quantity>mx?'disabled':''}><img src="${esc(p.image)}" alt=""><strong>${esc(p.name)}</strong><b>${names[r.to]} ×${fmt(p.quantity)}</b><span>${fmt(p.quantity*r.effectiveRate)} ${names[r.from]}</span><small>${p.quantity>mx?'餘額或額度不足':'選擇兌換'}</small></button>`).join('')}</div>
   <div class="ex-quota">今日 ${fmt(u.daily)} / ${r.daily?fmt(r.daily):'不限'}　・　本週 ${fmt(u.weekly)} / ${r.weekly?fmt(r.weekly):'不限'}<small>每日 00:00、每週一 00:00 重設（台灣時間）；限額按取得數量計算。</small></div>
   <div class="ex-custom"><label>自訂取得數量 <input type="number" min="${r.min}" max="${r.max}" step="1" value="${quantity}" aria-label="自訂兌換數量"></label><button data-step="-1">−</button><button data-step="1">＋</button><button data-max>最大 ${fmt(mx)}</button></div>
   <div class="ex-summary"><span>預計消耗 <b>${fmt(cost)} ${names[r.from]}</b></span><span>預計取得 <b>${fmt(quantity)} ${names[r.to]}</b></span><span>兌換後 ${names[r.from]}：${fmt((w[r.from]||0)-cost)}　${names[r.to]}：${fmt((w[r.to]||0)+quantity)}</span><span>目前最多可兌換 ${fmt(mx)}；每份 ${fmt(r.effectiveRate)} ${names[r.from]}</span></div>
   <button class="ex-confirm" data-confirm ${busy||!r.on||!Number.isSafeInteger(quantity)||quantity<r.min||quantity>mx?'disabled':''}>${r.on?'確認兌換':'此路線已停用'}</button>${pending()?'<button data-retry>查詢／重試上次交易（不重複扣款）</button>':''}`;
 }
 function close(){if(busy)return;clearInterval(timer);dialog?.close();dialog?.remove();dialog=null;previousFocus?.focus();}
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
 function open(which='gold'){
  if(!A()?.cloud.on){A()?.toast('兌換需要連線雲端，不會在本機直接加減貨幣。');return;}
  if(dialog){tab=which;render();return;}previousFocus=document.activeElement;tab=which;info=null;product='';quantity=which==='tickets'?1:10;
  dialog=document.createElement('dialog');dialog.className='ex-dialog';dialog.innerHTML=`<header><div><small>ASTRA EXCHANGE</small><h1>星辰貨幣兌換所</h1></div><button data-close aria-label="關閉">×</button></header><div class="ex-balances">${balances()}</div><nav>${[['gold','金幣取得'],['gems','星鑽兌換'],['tickets','星願券兌換']].map(([id,n])=>`<button data-ex-tab="${id}">${n}</button>`).join('')}</nav><p class="ex-message" role="status"></p><div class="ex-content"></div><footer>僅限遊戲虛擬貨幣 ・ 不提供真實金錢儲值或現金兌換</footer>`;
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled||busy)return;
   if(b.hasAttribute('data-close'))return close();if(b.dataset.exTab){tab=b.dataset.exTab;product='';quantity=tab==='tickets'?1:10;render();return;}
   if(b.hasAttribute('data-learn')){close();document.querySelector('.learn')?.focus();A().toast('請選擇首頁學習冒險，或完成右側今日任務。');return;}
   if(b.dataset.product){const p=info.config.products.find(p=>p.id===b.dataset.product);quantity=p.quantity;product=p.id;}
   if(b.dataset.step){quantity=Math.max(1,quantity+Number(b.dataset.step));product='';}
   if(b.hasAttribute('data-max')){quantity=limits(info.config.rates.find(r=>r.id===tab));product='';}
   if(b.hasAttribute('data-confirm'))return execute(false);if(b.hasAttribute('data-retry'))return execute(true);render();
  });dialog.addEventListener('change',e=>{if(e.target.type==='number'){quantity=Number(e.target.value);product='';render();}});
  document.body.append(dialog);dialog.showModal();render();refresh();timer=setInterval(refresh,10000);
 }
 function install(){if(!A())return;
  const existing=document.getElementById('coinVal');if(!existing)return;
  const strip=document.createElement('div');strip.className='ex-home-wallet';strip.innerHTML=Object.entries(names).map(([key,n])=>`<div title="${n}"><img src="${icons[key]}" alt="${n}"><b data-wallet="${key}"></b><button aria-label="${n}取得與兌換" data-open-ex="${({starCoin:'gold',starGem:'gems',wishTicket:'tickets'})[key]}">＋</button></div>`).join('');
  existing.parentElement.style.display='none';document.getElementById('gemVal').parentElement.style.display='none';existing.parentElement.parentElement.append(strip);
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
