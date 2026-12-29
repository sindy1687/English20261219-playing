// 錢包合併（斷線、兩台裝置、回應遺失、亂序）：載入真正的雲端程式和首頁裡的錢包程式，用記憶體模擬。
// 執行：node tests/wallet-merge.check.cjs　不會連線到任何正式資料。
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(__dirname, 'guild-backend.check.cjs'), 'utf8').split('/* ---- 1. ')[0];
const M = new Function('require', 'process', '__dirname', src + '\nreturn {user,ctx,tabs,sync:()=>{now=Date.now()}}')(require, { argv: ['', '', root], exit() { } }, __dirname);
let pass = 0, fail = 0; const ok = (n, v, x) => { v ? pass++ : fail++; console.log((v ? '  ok ' : '❌ ') + n, v ? '' : JSON.stringify(x)); };
const P = o => { M.sync(); return JSON.parse(M.ctx.doPost({ postData: { contents: JSON.stringify(o) } })); };
const cloud = u => P({ action: 'getWallet', username: u, token: 'tok-' + u });
const save = (u, wallet, at, log) => P({ action: 'saveWallet', username: u, token: 'tok-' + u, wallet, at: at || Date.now(), log });
const W = (c, g) => ({ wishTicket: 0, starShard: 0, starCoin: c, starGem: g || 0, pityCount: 0 });
/* ---- 伺服器 ---- */
M.sync(); M.user('bob', 10, 1000, 50);
let r = save('bob', { ...W(1100, 50), m: { id: 'aaaaaaaa1', b: W(1000, 50), t: [] } }); ok('一般上傳', r.success && r.wallet.starCoin === 1100 && r.wpush.id === 'aaaaaaaa1' && r.wv === 1, r);
r = save('bob', { ...W(1050, 50), m: { id: 'bbbbbbbb1', b: W(1000, 50), t: [] } }, 5); ok('另一台拿舊餘額來：只加增減，時間比較舊也收', r.wallet.starCoin === 1150, r);
r = save('bob', { ...W(1050, 50), m: { id: 'bbbbbbbb1', b: W(1000, 50), t: [] } }); ok('同一個編號重送：不重複加', r.wallet.starCoin === 1150 && cloud('bob').wallet.starCoin === 1150, r);
r = save('bob', { ...W(1060, 50), m: { id: 'bbbbbbbb3', b: W(1000, 50), t: [{ id: 'bbbbbbbb1', w: W(1050, 50) }, { id: 'bbbbbbbb2', w: W(1055, 50) }] } }); ok('有一次成功但沒收到回應：只加後來的 10', r.wallet.starCoin === 1160, r);
r = save('bob', { ...W(1055, 50), m: { id: 'bbbbbbbb2', b: W(1000, 50), t: [] } }); ok('遲到的舊上傳：不再計算', r.wpush.skip === 1 && cloud('bob').wallet.starCoin === 1160, r);
r = save('bob', { ...W(0, 50), m: { id: 'cccccccc1', b: W(5000, 50), t: [] } }); ok('不會變成負數', r.wallet.starCoin === 0, r);
r = save('bob', W(777, 50), 5); ok('舊版網頁：雲端比較新就不收（維持原本）', r.stale === true && cloud('bob').wallet.starCoin === 0, r);
r = save('bob', W(777, 50), Date.now() + 5000); ok('舊版網頁：比較新就照收（維持原本）', r.wallet.starCoin === 777, r);
r = save('bob', { ...W(900, 50), pityCount: 40, m: { id: 'dddddddd1', b: W(777, 50), t: [] } }); ok('保底計數只認雲端', r.wallet.pityCount === 0 && r.wallet.starCoin === 900, r);
r = P({ action: 'saveWallet', username: 'bob', token: 'wrong', wallet: { ...W(9e6), m: { id: 'eeeeeeee1', b: W(0), t: [] } } }); ok('登入憑證不對：不能改', !r.success && cloud('bob').wallet.starCoin === 900, r);
/* ---- 首頁裡的錢包程式＋伺服器：隨機操作 ---- */
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw Error('找不到 ' + a); return html.slice(i, j); };
const code = "const PREVIEW=false;let currentUser='bob',patchOK=null;const RES_KEYS=['starCoin','starGem','wishTicket','starShard'];" + cut('  let wPushT = 0', '  function revKey(') + cut('  let srvMerge = false;', '  function expired(j)') + cut('  function pushWallet()', '  /* 每日簽到要等') + cut('  const WALLET_DEF', '  /* ----- 資源紀錄') + cut('  function wlogKey(', '  function walletSrc()') + cut('  function logWallet(', '  function renderStats()') + cut('  function walletAtKey(', '  function cloudSession()') +
  "this.T={add(n,k){const w=readWallet('bob');k=k||'starCoin';w[k]=Math.max(0,w[k]+n);writeWallet('bob',w,'測試')},get:()=>readWallet('bob'),push:()=>pushWallet(),pull:()=>pullWallet(true),reply:j=>walletReply('bob',j),pack:()=>walletPack('bob'),take:()=>takeWlog('bob'),set:(w,at)=>setWalletFromCloud('bob',w,at),base:()=>readWBase('bob')};";
let seed = 1; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
function device(net) {
  const m = new Map(), ls = { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
  const boot = () => { const c = { localStorage: ls, console, Promise, Error, setTimeout: () => 1, clearTimeout() { }, toast() { }, $: () => ({ hidden: true }), window: { dispatchEvent() { } }, CustomEvent: class { }, expired: () => false, readStats: () => ({}), walletSrc: () => '測試', cloudSession: () => ({ username: 'bob', token: 'tok-bob' }) };
    c.callApi = async p => { const j = net(p); if (!j) throw Error('斷線'); c.T.reply(j); return j; }; vm.createContext(c); vm.runInContext(code, c); return c; };
  let c = boot(); return { get T() { return c.T; }, reload() { c = boot(); } };
}
(async () => {
  let bad = 0, first = null, gone = 0, late = 0;
  for (let game = 1; game <= 150; game++) {
    seed = game * 7919; M.sync(); M.user('bob', 10, 100000, 100); const start = cloud('bob').wallet; let sum = 0, sumG = 0, calm = false, held = [];
    const net = p => { const x = rnd(); if (!calm && x < .2) { gone++; return null; } if (!calm && x < .3) { held.push(p); return null; } const j = P(p); if (!calm && x < .45) { gone++; return null; } return j; }; // 沒送到／遲到／送到但回應遺失
    const D = [device(net), device(net), device(net)]; for (const d of D) { calm = true; await d.T.pull(); calm = false; }
    for (let i = 0; i < 40; i++) {
      const d = D[Math.floor(rnd() * 3)], x = rnd();
      if (x < .4) { const n = Math.floor(rnd() * 200) - 60; d.T.add(n); sum += n; } else if (x < .5) { d.T.add(3, 'starGem'); sumG += 3; }
      else if (x < .75) await d.T.push(); else if (x < .85) await d.T.pull(); else if (x < .9) d.reload();
      else if (x < .95 && held.length) { P(held.splice(Math.floor(rnd() * held.length), 1)[0]); late++; }
      else { const j = net({ action: 'exchangeInfo', username: 'bob', token: 'tok-bob', push: null }), w = net({ action: 'getWallet', username: 'bob', token: 'tok-bob' }); if (w) { d.T.reply(w); d.T.set(w.wallet, w.at); } }
    }
    calm = true; for (let k = 0; k < 2; k++) for (const d of D) { await d.T.push(); held.splice(0).forEach(p => { P(p); late++; }); } for (const d of D) await d.T.pull();
    const e = cloud('bob').wallet, want = [start.starCoin + sum, start.starGem + sumG], got = [[e.starCoin, e.starGem]].concat(D.map(d => [d.T.get().starCoin, d.T.get().starGem])); if (got.some(g => g[0] !== want[0] || g[1] !== want[1])) { bad++; first = first || { game, want, got }; }
  }
  ok('隨機 150 局×40 步、三台裝置：最後餘額一分不差（遺失 ' + gone + ' 次、遲到 ' + late + ' 次）', !bad, { bad, first });
  { // 雲端後台還是舊版：和以前一樣能存能讀
    const strip = p => { if (p.wallet) delete p.wallet.m; const j = P(p); delete j.wv; delete j.wpush; return j; }; M.sync(); const z = cloud('bob').wallet.starCoin, d = device(strip); await d.T.pull(); d.T.add(20); await d.T.push(); ok('搭配舊版雲端：照常運作', cloud('bob').wallet.starCoin === z + 20 && d.T.get().starCoin === z + 20, cloud('bob')); }
  console.log((fail ? '❌ ' : '✅ ') + '錢包合併：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
