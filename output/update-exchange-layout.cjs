const fs=require('fs');
let s=fs.readFileSync('currency-exchange.js','utf8');
s=s.replace("const esc=s=>", "const art={starCoin:'assets/星座/c1263cf1-1957-4322-adfe-2bb82059e1db.webp',starGem:'assets/星座/9997c12f-2a37-42a7-a3ed-dc6fbbf19b9a.webp',wishTicket:'assets/星座/3328692b-1fdb-41da-80f9-0d075b66452f.webp'};\n const esc=s=>");
const start=s.indexOf('  if(!info){host.innerHTML=');
// Replace only the player render section; cloud transaction logic is retained.
const a=s.indexOf('  if(!info){const to='),b=s.indexOf('\n function exchangeStage',a);
if(a<0||b<0)throw Error('render section missing');
s=s.slice(0,a)+`  if(!info){const to=tab==='tickets'?'wishTicket':'starGem',from=tab==='tickets'?'starGem':'starCoin';host.innerHTML=exchangeStage(from,to,null,null)+exchangeControls(null);return;}
  const r=info.config.rates.find(x=>x.id===tab),u=info.usage[tab]||{},mx=limits(r),cost=quantity*r.effectiveRate,w=wallet();
  const valid=Number.isSafeInteger(quantity)&&quantity>=r.min&&quantity<=mx;
  const quota=Math.min(r.daily?Math.max(0,r.daily-(u.daily||0)):Infinity,r.weekly?Math.max(0,r.weekly-(u.weekly||0)):Infinity);
  host.innerHTML=exchangeStage(r.from,r.to,cost,quantity)+exchangeControls({r,u,mx,cost,w,valid,quota});
 }
 function exchangeControls(data){
  const {r,u,mx,cost,w,valid,quota}=data||{};
  return \`<div class="ex-controls"><div class="ex-toolbar"><div class="ex-rate"><span>兌換匯率 <b>\${data?fmt(r.effectiveRate)+' : 1':'—'}</b></span><span>剩餘額度 <b>\${data?(Number.isFinite(quota)?fmt(quota):'不限'):'—'}</b></span></div><div class="ex-custom"><button data-step="-1" aria-label="減少數量" \${!data||busy?'disabled':''}>−</button><input type="number" min="\${data?r.min:1}" max="\${data?r.max:1}" step="1" value="\${quantity}" aria-label="自訂兌換數量" \${!data||busy?'disabled':''}><button data-step="1" aria-label="增加數量" \${!data||busy?'disabled':''}>＋</button><button data-max \${!data||busy?'disabled':''}>最大</button></div></div><p class="ex-validation" role="status">\${!data?'◌　正在讀取雲端匯率與額度…':busy?'◌　正在確認雲端交易…':!r.on?'此兌換路線暫未開放':!valid?'餘額或額度不足，或數量未符合限制':'✧　每份 '+fmt(r.effectiveRate)+' '+names[r.from]+'，取得 1 '+names[r.to]}</p><button class="ex-confirm" data-confirm \${!data||busy||!r.on||!valid?'disabled':''}>✧　確認兌換　✧</button>\${data?\`<details class="ex-packages"><summary>兌換明細與快捷組合</summary><div class="ex-more"><div class="ex-quota">今日 \${fmt(u.daily)} / \${r.daily?fmt(r.daily):'不限'} ・ 本週 \${fmt(u.weekly)} / \${r.weekly?fmt(r.weekly):'不限'}<small>每日 00:00、每週一 00:00 重設（台灣時間）；限額按取得數量計算。</small></div><div class="ex-summary">兌換後 \${names[r.from]}：\${fmt(Math.max(0,(w[r.from]||0)-cost))}　\${names[r.to]}：\${fmt((w[r.to]||0)+quantity)}<br>目前最多可兌換 \${fmt(mx)} 份</div><div class="ex-products">\${info.config.products.filter(p=>p.route===tab&&p.on).map(p=>\`<button class="ex-product" data-product="\${esc(p.id)}" \${busy||!r.on||p.quantity<r.min||p.quantity>mx?'disabled':''}><img src="\${esc(p.image)}" alt=""><strong>\${esc(p.name)}</strong><b>\${names[r.to]} ×\${fmt(p.quantity)}</b><span>\${fmt(p.quantity*r.effectiveRate)} \${names[r.from]}</span></button>\`).join('')}</div>\${pending()?'<button data-retry>查詢／重試上次交易（不重複扣款）</button>':''}</div></details>\`:''}</div>\`;
 }
`+s.slice(b);
s=s.replace('<img src="${icons[from]}"','<img src="${art[from]}"').replace('<img src="${icons[to]}"','<img src="${art[to]}"');
s=s.replace("clearInterval(timer);dialog?.close();", "clearInterval(timer);window.removeEventListener('resize',fitExchange);dialog?.close();");
s=s.replace(" function open(which='gold'){", " function fitExchange(){if(!dialog)return;const v=window.visualViewport;const scale=Math.min((v?.width||window.innerWidth)/1672,(v?.height||window.innerHeight)/940)*.98;dialog.style.setProperty('--ex-scale',scale);}\n function open(which='gold'){");
s=s.replace('dialog.innerHTML=`<header>', 'dialog.setAttribute(\'aria-label\',\'星辰貨幣兌換所\');dialog.innerHTML=`<header>');
s=s.replace('>${n}</button>`).join(\'\')}</nav>', '><img src="${icons[({gold:\'starCoin\',gems:\'starGem\',tickets:\'wishTicket\'})[id]]}" alt="">${n}</button>`).join(\'\')}</nav>');
s=s.replace('document.body.append(dialog);dialog.showModal();', "document.body.append(dialog);fitExchange();window.addEventListener('resize',fitExchange);dialog.showModal();");
s=s.replace("const next=await api('exchangeInfo');if(user!==A().user())", "const next=await api('exchangeInfo');if(!dialog)return;if(user!==A().user())");
fs.writeFileSync('currency-exchange.js',s);
// Replace the earlier approximation with one coherent fixed-aspect scene.
let css=fs.readFileSync('currency-exchange.css','utf8');css=css.slice(0,css.indexOf('/* 紫金魔法寶庫'));
fs.writeFileSync('currency-exchange.css',css);
