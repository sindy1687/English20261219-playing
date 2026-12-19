const fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
function edit(p,f){const file=path.join(root,p);fs.writeFileSync(file,f(fs.readFileSync(file,'utf8')));}
edit('GAS/星語魔法學院雲端.gs',s=>{
 s=s.replace("var ACTIONS = {","var ACTIONS = {\n  exchangeInfo: exchangeInfo, exchangeExecute: exchangeExecute, exchangeAdmin: exchangeAdmin, exchangePublish: exchangePublish,");
 s=s.replace("'版本', '更新時間'],","'版本', '更新時間', '星幣'],");
 s=s.replace("var WALLET_KEYS = ['wishTicket', 'starShard', 'starCoin', 'starGem', 'pityCount'];","var WALLET_KEYS = ['wishTicket', 'starShard', 'starCoin', 'starGem', 'pityCount', 'starCoins'];\nfunction walletColumn(k) { return k === 'starCoins' ? 8 : WALLET_KEYS.indexOf(k) + 1; }\nfunction walletRow(name,w,at) { return [name,w.wishTicket||0,w.starShard||0,w.starCoin||0,w.starGem||0,w.pityCount||0,at,new Date(at).toISOString(),w.starCoins||0]; }");
 s=s.replaceAll('r[j + 1]','r[walletColumn(k)]').replaceAll('wrow[j + 1]','wrow[walletColumn(k)]').replaceAll('v[i][j + 1]','v[i][walletColumn(k)]');
 s=s.replace("var row = [name].concat(WALLET_KEYS.map(function (k) { return Math.max(0, Math.round(+w[k] || 0)); })).concat([at, new Date(at)]);","var row = walletRow(name,w,at);");
 s=s.replace('nw.pityCount = old.wallet.pityCount;',"nw.pityCount = old.wallet.pityCount;\n    nw.starCoins = old.wallet.starCoins || 0; // Server-owned new currency; old clients cannot erase it.");
 return s;
});
edit('index.html',s=>s.replace('starGem: 0, pityCount: 0','starGem: 0, starCoins: 0, pityCount: 0').replace("['starCoin', 'starGem', 'wishTicket', 'starShard']","['starCoin', 'starGem', 'wishTicket', 'starShard', 'starCoins']").replace('</head>','<link rel="stylesheet" href="currency-exchange.css?v=1">\n</head>').replace('</body>','<script src="currency-exchange.js?v=1" defer></script>\n</body>'));
edit('teacher.js',s=>s.replace("var REWARD = {", "var REWARD = { starCoins: '星幣',").replace("var REWARD_IC = {", "var REWARD_IC = { starCoins: 'assets/cg/ic-star.png',").replace("var ACT_PERM = {", "var ACT_PERM = { exchangeAdmin:'shop', exchangePublish:'shop',").replace("var TAB_PERM = {", "var TAB_PERM = { exchange:'shop',").replace("['shop', '🛍️', '商店管理']","['shop', '🛍️', '商店管理'], ['exchange', '💱', '貨幣兌換所']").replace('var P = { dash:',"var P = { exchange: function(){ window.CurrencyExchange.admin(el('tcBody')); }, dash:"));
edit('gm.html',s=>s.replace('</head>','<link rel="stylesheet" href="currency-exchange.css?v=1">\n</head>').replace('</body>','<script src="currency-exchange.js?v=1"></script>\n</body>'));
for(const p of ['index.html','cardgame.js','teacher.js','market.js','GAS/星語魔法學院雲端.gs'])edit(p,s=>s.replaceAll('星光幣','金幣'));
