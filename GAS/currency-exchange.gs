/* Requires advanced Google Sheets service v4. All monetary changes and the
   permanent receipt are committed by ONE atomic spreadsheets.batchUpdate. */
function exchangeDefaults() {
  return [
    {id:'gems',label:'星鑽兌換',from:'starCoin',to:'starGem',rate:500,min:1,max:500,daily:0,weekly:100,on:true},
    {id:'tickets',label:'星願券兌換',from:'starGem',to:'wishTicket',rate:100,min:1,max:10,daily:0,weekly:0,on:true}
  ].map(function(r){r.activityRate=0;r.start='';r.end='';return r;});
}
function exchangeProducts() {
  var sizes={gems:[10,50,100,500],tickets:[1,3,5,10]};
  var names={gems:['小型星鑽','中型星鑽','大型星鑽','星鑽寶箱'],tickets:['單次召喚券','星願券小禮包','星願券中禮包','星願券大禮包']};
  var out=[];Object.keys(sizes).forEach(function(k){sizes[k].forEach(function(n,i){out.push({id:k+'-'+n,route:k,name:names[k][i],quantity:n,on:true,image:k==='tickets'?'assets/cg/icon-ticket.png':'assets/cg/icon-diamond.png'});});});return out;
}
function exTable(name,head) {var b=book(),s=b.getSheetByName(name);if(!s){s=b.insertSheet(name);s.appendRow(head);}return s;}
function exSheets(){return {rates:exTable('currency_exchange_rates',['版本','JSON']),products:exTable('currency_exchange_products',['版本','JSON']),logs:exTable('currency_exchange_logs',['時間','帳號','交易編號','路線','數量','花費','扣款資源','入帳資源','日期','週別','結果'])};}
function exCells(a){return {values:a.map(function(v){return {userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v)}};})};}
function exUpdate(s,row,a){return {updateCells:{start:{sheetId:s.getSheetId(),rowIndex:row,columnIndex:0},rows:[exCells(a)],fields:'userEnteredValue'}};}
function exAppend(s,a){return {appendCells:{sheetId:s.getSheetId(),rows:[exCells(a)],fields:'userEnteredValue'}};}
function exAtomic(requests){if(typeof Sheets==='undefined')throw new Error('兌換所尚未啟用：請管理員啟用 Google Sheets API v4 服務');SpreadsheetApp.flush();Sheets.Spreadsheets.batchUpdate({requests:requests},book().getId());}
function exConfig(){var s=exSheets(),r=s.rates.getRange(2,1,1,2).getValues()[0],p=s.products.getRange(2,1,1,2).getValues()[0];
  if(!r[1]){var v=Date.now();exAtomic([exUpdate(s.rates,1,[v,JSON.stringify(exchangeDefaults())]),exUpdate(s.products,1,[v,JSON.stringify(exchangeProducts())])]);return {version:v,rates:exchangeDefaults(),products:exchangeProducts()};}
  return {version:+r[0],rates:JSON.parse(r[1]),products:JSON.parse(p[1])};
}
function exPeriod(now){var day=Utilities.formatDate(new Date(now),'Asia/Taipei','yyyy-MM-dd'),d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return {day:day,week:d.toISOString().slice(0,10)};}
function exLogs(){var v=exSheets().logs.getDataRange().getValues();return v.slice(1).filter(function(r){return !!r[1];});}
function exUsage(logs,name,route,now){var p=exPeriod(now),o={daily:0,weekly:0};logs.forEach(function(r){if(String(r[1])===name&&r[3]===route){if(r[8]===p.day)o.daily+=+r[4];if(r[9]===p.week)o.weekly+=+r[4];}});return o;}
function exRate(r,now){return r.activityRate&&r.start&&r.end&&now>=Date.parse(r.start)&&now<Date.parse(r.end)?r.activityRate:r.rate;}
function exQuote(r,q,w,usage,now){
  if(!r||!r.on)throw new Error('兌換商品已下架');
  if(!Number.isSafeInteger(q)||q<r.min||q>r.max)throw new Error('兌換數量不符合最低數量或單次上限');
  if((r.daily&&usage.daily+q>r.daily)||(r.weekly&&usage.weekly+q>r.weekly))throw new Error('已超過每日或每週兌換額度');
  var cost=q*exRate(r,now);if(!Number.isSafeInteger(cost)||cost<=0||!Number.isSafeInteger((+w[r.to]||0)+q))throw new Error('兌換金額無效');
  if((+w[r.from]||0)<cost)throw new Error('貨幣不足');return cost;
}
function exchangeInfo(b){var u=auth(b);return withLock(function(){var c=exConfig(),w=getWallet(u.name),logs=exLogs(),usage={};c.rates.forEach(function(r){usage[r.id]=exUsage(logs,u.name,r.id,Date.now());r.effectiveRate=exRate(r,Date.now());});return {success:true,config:c,usage:usage,wallet:walletOf(w),at:w?w.at:0,serverTime:Date.now()};});}
function exchangeExecute(b){var u=auth(b);return withLock(function(){
  if(!/^[a-zA-Z0-9_-]{16,100}$/.test(String(b.txid||'')))throw new Error('交易編號無效');
  var logs=exLogs(),hit=logs.filter(function(r){return r[1]===u.name&&r[2]===b.txid;})[0];
  if(hit){var receipt=JSON.parse(hit[10]);if(receipt.route!==b.route||receipt.quantity!==b.quantity||receipt.product!==(b.product||''))throw new Error('交易編號不可用於另一筆兌換');var latest=getWallet(u.name);receipt.wallet=walletOf(latest);receipt.at=latest?latest.at:0;receipt.duplicate=true;return receipt;}
  var c=exConfig(),r=c.rates.filter(function(x){return x.id===b.route;})[0],now=Date.now();
  if(c.version!==b.version)throw new Error('匯率設定已更新，請重新確認');
  if(b.product){var p=c.products.filter(function(x){return x.id===b.product&&x.route===b.route&&x.on;})[0];if(!p||p.quantity!==b.quantity)throw new Error('商品已變更，請重新確認');}
  if(!r||b.rate!==exRate(r,now))throw new Error('活動匯率已變更，請重新確認');
  var old=getWallet(u.name);if(!old)throw new Error('請先同步錢包');
  var w=walletOf(old),used=exUsage(logs,u.name,b.route,now),cost=exQuote(r,b.quantity,w,used,now);
  w[r.from]-=cost;w[r.to]+=b.quantity;var at=Math.max(now,old.at+1),per=exPeriod(now);
  var result={success:true,txid:b.txid,route:b.route,quantity:b.quantity,product:b.product||'',cost:cost,wallet:w,at:at};
  var ws=sheet('wallet'),s=exSheets();
  exAtomic([exUpdate(ws,old.row-1,walletRow(u.name,w,at)),exAppend(s.logs,[now,u.name,b.txid,b.route,b.quantity,cost,r.from,r.to,per.day,per.week,JSON.stringify(result)]),
    exAppend(sheet('ledg'),[new Date(now).toISOString(),u.name,r.from,-cost,'星辰貨幣兌換所',w[r.from],b.txid,'']),exAppend(sheet('ledg'),[new Date(now).toISOString(),u.name,r.to,b.quantity,'星辰貨幣兌換所',w[r.to],b.txid,''])]);
  if(typeof dsMirror==='function'){var iso=new Date(now).toISOString(),lg=function(k,d){return {id:'imp|'+b.txid,at:iso,k:k,d:d,src:'星辰貨幣兌換所',b:w[k],tx:String(b.txid),note:'',imp:1};};dsMirror('wallet',u.name,{w:w,at:at});dsMirror('ledg',u.name,[lg(r.from,-cost),lg(r.to,b.quantity)]);} // 星語雲端資料庫：同步寫入（兌換直接寫試算表，沒有經過 putWallet／ledgAdd）
  var cache=txCache();if(cache)try{cache.put('wat_'+u.name,String(at),21600);}catch(e){}return result;
});}
function exValidate(c){
  var base=exchangeDefaults();if(!c||!Array.isArray(c.rates)||c.rates.length!==base.length||!Array.isArray(c.products)||c.products.length>60)throw new Error('設定格式錯誤');
  c.rates=base.map(function(ref){var r=c.rates.filter(function(x){return x.id===ref.id;});if(r.length!==1)throw new Error('兌換路線不可重複或缺少');r=r[0];
    ['rate','min','max','daily','weekly','activityRate'].forEach(function(k){if(!Number.isSafeInteger(r[k])||r[k]<0||r[k]>100000000)throw new Error('設定必須是範圍內整數');});
    if(r.rate<1||r.min<1||r.max<r.min)throw new Error('匯率及數量設定錯誤');
    if(r.activityRate&&(!Number.isFinite(Date.parse(r.start))||!Number.isFinite(Date.parse(r.end))||Date.parse(r.end)<=Date.parse(r.start)))throw new Error('活動必須有有效的開始與結束時間');
    return Object.assign({},ref,{rate:r.rate,min:r.min,max:r.max,daily:r.daily,weekly:r.weekly,on:!!r.on,activityRate:r.activityRate,start:r.start||'',end:r.end||''});});
  var ids={};c.products=c.products.map(function(p){if(!/^[a-zA-Z0-9_-]{1,50}$/.test(p.id)||ids[p.id]||!base.some(function(r){return r.id===p.route;})||!Number.isSafeInteger(p.quantity)||p.quantity<1||p.quantity>100000000)throw new Error('商品設定錯誤');ids[p.id]=true;
    if(!/^(assets\/[a-zA-Z0-9_./-]+|https:\/\/[^\s"<>]+)$/.test(p.image))throw new Error('圖片需為素材路徑或 HTTPS 網址');return {id:p.id,route:p.route,name:String(p.name||'兌換商品').slice(0,60),quantity:p.quantity,image:p.image,on:!!p.on};});return c;
}
function exchangeAdmin(b){gm(b,'shop');return withLock(function(){return {success:true,config:exConfig(),logs:exLogs().slice(-200).reverse().map(function(r){return {at:r[0],user:r[1],txid:r[2],route:r[3],quantity:r[4],cost:r[5]};})};});}
function exchangePublish(b){var u=gm(b,'shop');return withLock(function(){var old=exConfig();if(b.version!==old.version)throw new Error('其他 GM 已發布新設定，請重新讀取');var c=exValidate(b.config),v=Math.max(Date.now(),old.version+1),s=exSheets();exAtomic([exUpdate(s.rates,1,[v,JSON.stringify(c.rates)]),exUpdate(s.products,1,[v,JSON.stringify(c.products)]),exAppend(sheet('log'),[new Date().toISOString(),u.name,u.role,'發布兌換設定','全服','',JSON.stringify(old),JSON.stringify(c)])]);return {success:true,version:v};});}
