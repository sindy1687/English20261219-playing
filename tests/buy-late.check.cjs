// 購買、召喚的「副本稍後補寫」：載入真正的主程式＋存檔中心＋星語雲端資料庫，試算表、雲端硬碟都用記憶體模擬。
// 執行：node tests/buy-late.check.cjs　不會連線到任何正式資料。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
function world(o = {}) {
  const h = require('./save-hub.lib.cjs')(), { ctx, G, props } = h, D = { ops: 0, down: 0, hook: null, f: {} }; let n = 0;
  const op = (k, id) => { D.ops++; if (D.down) throw Error('Drive 服務暫時無法使用'); if (D.hook) D.hook(k, id); };
  const it = L => { let i = 0; return { hasNext: () => i < L.length, next: () => L[i++] }; };
  const mk = (nm, dir, t) => { const id = 'f' + (++n), x = { id, nm, t, L: [], trash: false, getId: () => id, getName: () => nm, isTrashed: () => x.trash, setTrashed() { x.trash = true; return x; }, setSharing() { return x; }, getUrl: () => '', getSize: () => { op('size', id); return Buffer.byteLength(x.t || ''); }, setContent(s) { op('write', id); x.t = s; return x; },
    getBlob: () => ({ getDataAsString: () => { op('read', id); return x.t; } }), createFile: (m, s) => { op('create'); const y = mk(m, false, s); x.L.push(y); return y; }, createFolder: m => { op('create'); const y = mk(m, true); x.L.push(y); return y; }, getFilesByName: m => it(x.L.filter(y => y.nm === m && y.t !== undefined)), getFoldersByName: m => it(x.L.filter(y => y.nm === m && y.t === undefined)), getFiles: () => it(x.L.filter(y => y.t !== undefined)), getFolders: () => it(x.L.filter(y => y.t === undefined)) }; D.f[id] = x; return x; };
  const home = mk('home', true); ctx.DriveApp = { Access: { PRIVATE: 1 }, Permission: { NONE: 1 }, getFileById: i => D.f[i], getFolderById: i => D.f[i], getRootFolder: () => home }; ctx.__home = home;
  const src = f => fs.readFileSync(path.join(root, 'GAS', f), 'utf8'); h.vm.runInContext(o.ds || src('星語雲端資料庫.gs'), h.ctx, { filename: 'ds.gs' });
  if (o.main) h.vm.runInContext(o.main, h.ctx, { filename: 'main-old.gs' });
  G('homeFolder = function () { return __home; }'); G("subFolder = function (p, m) { var i = p.getFoldersByName(m); return i.hasNext() ? i.next() : p.createFolder(m); }");
  G("dsUsers = function () { var L = rows('user').map(function (r) { return String(r[0]); }), by = {}; L.forEach(function (x) { by[x] = 1; }); return { list: L, by: by }; }");
  G("dsYm = function (d) { return new Date(+(d || new Date()) + 288e5).toISOString().slice(0, 7).replace('-', ''); }"); // 模擬的 formatDate 不看格式
  const fresh = () => G('DS_MEM = {}; DS_LATE = typeof DS_LATE === "undefined" ? undefined : null; LOCK_DEPTH = 0'), post = h.post; h.post = (...a) => { fresh(); return post(...a); };
  h.D = D; h.fresh = fresh; h.run = c => { fresh(); return G(c); };
  try { G("writeItems([{ tab: '道具', item: 'wq_potion', n: 1, price: 200, cur: 'coin' }, { tab: '特價', item: 'exp_s', n: 5, price: 900, cur: 'coin', limit: 'day', max: 1 }, { tab: '星願券', item: 'tix', n: 1, price: 2000, cur: 'coin' }])"); } catch (e) { if (!/insertCheckboxes/.test(e.message)) throw e; }
  h.add = u => { h.user(u, 30, 100000); G("putWallet('" + u + "', Object.assign(walletOf(getWallet('" + u + "')), { wishTicket: 50, starGem: 9000 }), Date.now(), getWallet('" + u + "'))"); };
  h.on = us => { us.forEach(h.add); h.run("dsFolder('ROOT', true); dsFolder('SYS', true); dsFolder('PLY', true); dsFolder('BAK', true)"); props.DS_MIRROR = '1'; props.DS_READ = 'on'; us.forEach(u => { h.run("dsMigOne('" + u + "')"); }); D.ops = 0; };
  h.pot = (u, id, x) => h.post(u, 'buy', Object.assign({ tab: '道具', item: 'wq_potion', n: 1, price: 200, cur: 'coin', qty: 1, txid: id }, x));
  h.sheet = u => G("getWalletSheet('" + u + "')").wallet; h.doc = u => { fresh(); return G("dsReadFresh(dsPlayer('" + u + "', false), 'wallet')").data.bal; }; h.led = u => { fresh(); const e = "dsPlayer('" + u + "', false)"; return G('dsLedgerDocs(' + e + ').reduce(function (a, d) { return a.concat(dsReadFresh(' + e + ', d).data.list); }, [])'); };
  h.q = u => props['DSL_' + u] && JSON.parse(props['DSL_' + u]); h.stale = u => !!JSON.parse(props.DS_STALE || '{}')[u]; h.chk = u => { fresh(); return G("dsCheckOne('" + u + "')").filter(x => !/^帳號紀錄/.test(x)); }; // 稱號、在線、交易紀錄這些分頁本來就只在重新同步時複製
  return h;
}
module.exports = world; if (require.main !== module) return;
let pass = 0, fail = 0; const ok = (n, v, x) => { v ? pass++ : fail++; if (!v) console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); };
const id = (() => { let i = 0; return () => 'ws' + String(++i).padStart(12, 'x'); })();
{ const h = world(); h.on(['amy', 'bob']); const { props, D, G } = h; ok('準備：搬移後比對一致', !h.chk('amy').length, h.chk('amy'));
  h.pot('amy', id()); D.ops = 0; let t = id(), r = h.pot('amy', t); ok('購買成功，金幣當場扣', r.success && r.got === 1 && r.wallet.starCoin === 99600 && h.sheet('amy').starCoin === 99600, r);
  ok('購買時完全不碰雲端硬碟', D.ops === 0, D.ops); ok('排隊中：記下待辦並改讀試算表', h.q('amy') && !h.q('amy').p && h.stale('amy') && h.doc('amy').starCoin === 100000);
  ok('排隊中讀錢包：是最新的', h.post('amy', 'getWallet').wallet.starCoin === 99600);
  r = h.pot('amy', t); ok('同一筆重送：不重複扣款，餘額最新', r.dup && r.wallet.starCoin === 99600 && h.sheet('amy').starCoin === 99600, r);
  h.post('amy', 'syncCheck'); ok('剛買完先不補寫', !!h.q('amy')); h.tick(31000); h.post('amy', 'syncCheck');
  ok('停手 30 秒後補寫：副本、紀錄都和試算表一致', !h.q('amy') && !h.stale('amy') && h.doc('amy').starCoin === 99600 && !h.chk('amy').length, [h.q('amy'), h.chk('amy')]);
  r = h.pot('amy', id(), { price: 1 }); ok('價格不對：不扣款也不排隊', !r.success && r.changed && !h.q('amy') && !h.stale('amy'), r);
  r = h.pot('amy', id(), { qty: 99 }); r = h.pot('amy', id(), { qty: 99 }); r = h.pot('amy', id(), { qty: 99 }); r = h.pot('amy', id(), { qty: 99 }); r = h.pot('amy', id(), { qty: 99 }); r = h.pot('amy', id(), { qty: 99 });
  ok('餘額不足：擋下，之前的排隊還在', !r.success && /不足/.test(r.message) && h.sheet('amy').starCoin === 600 && !h.q('amy').p, r);
  // 帶著還沒上傳的金幣
  r = h.pot('amy', id(), { push: { wallet: { ...h.sheet('amy'), starCoin: 1600, m: { id: 'aaaaaaaa1', b: h.sheet('amy'), t: [] } }, at: h.now(), log: [{ k: 'starCoin', d: 1000, src: '戰鬥' }] } }); ok('和剛賺的金幣一起送：一次算對', r.success && r.wallet.starCoin === 1400 && r.wpush, r);
  h.tick(31000); h.post('amy', 'syncCheck'); ok('補寫後比對一致（含戰鬥收入）', !h.q('amy') && !h.chk('amy').length && h.led('amy').some(x => x.src === '戰鬥' && x.d === 1000), h.chk('amy'));
  // 限購、星願券
  const lim = () => h.post('amy', 'buy', { tab: '特價', item: 'exp_s', n: 5, price: 900, cur: 'coin', qty: 1, txid: id() }); r = lim(); const r2 = lim(); ok('限購照舊', r.success && r.left === 0 && !r2.success && /上限/.test(r2.message), [r, r2]);
  // 查詢
  t = id(); r = h.post('bob', 'buyCheck', { txid: t }); ok('查詢沒買過的：不扣款', r.success && r.found === false && h.sheet('bob').starCoin === 100000 && !h.q('bob'), r);
  h.pot('bob', t, { qty: 3 }); h.pot('bob', id()); r = h.post('bob', 'buyCheck', { txid: t }); ok('查詢買過的：回道具數量和最新餘額', r.found && r.got === 3 && r.wallet.starCoin === 99200 && h.sheet('bob').starCoin === 99200, r);
  Object.keys(h.cache.m || h.cache).forEach(k => { if (/^tx_/.test(k)) delete (h.cache.m || h.cache)[k]; }); if (h.cache.clear) h.cache.clear(); r = h.post('bob', 'buyCheck', { txid: t }); ok('快取過期後也查得到', r.found && r.got === 3 && h.sheet('bob').starCoin === 99200, r);
  r = h.post('amy', 'buyCheck', { txid: t }); ok('查不到別人的購買', r.success && !r.found, r); ok('編號格式不對：擋下', !h.post('bob', 'buyCheck', { txid: 'x' }).success);
  // 召喚
  G('cfgPub()'); D.ops = 0; r = h.post('bob', 'summon', { n: 10, txid: 'sm1' }); ok('召喚也不等雲端硬碟，扣 10 張', r.success && r.pulls.length === 10 && h.sheet('bob').wishTicket === 40 && D.ops === 0, [r.message, D.ops]);
  // 離線的玩家由別人順便補寫
  h.tick(400000); G('txCache().remove("dsl_chk")'); h.post('amy', 'syncCheck'); G('txCache().remove("dsl_chk")'); h.post('amy', 'syncCheck'); ok('玩家離線：別人同步時補寫', !h.q('bob') && !h.chk('bob').length, [h.q('bob'), h.chk('bob')]);
  h.pot('bob', id()); h.tick(61000); h.run('rwdTick()'); ok('定時工作也會補寫', !h.q('bob') && !h.chk('bob').length);
  // 雲端硬碟壞掉
  D.down = 1; r = h.pot('bob', id()); ok('雲端硬碟壞掉：照樣買得到', r.success); h.tick(31000); r = h.post('bob', 'syncCheck'); ok('補寫失敗：同步正常、留著重試', r.success && h.q('bob').n === 1 && h.stale('bob') && h.post('bob', 'getWallet').wallet.starCoin === h.sheet('bob').starCoin);
  D.down = 0; h.post('bob', 'syncCheck'); ok('恢復後補寫成功', !h.q('bob') && !h.stale('bob') && !h.chk('bob').length, h.chk('bob'));
  D.down = 1; h.pot('bob', id()); for (let i = 0; i < 6; i++) { h.tick(31000); h.post('bob', 'syncCheck'); } D.down = 0; ok('一直失敗：停止重試，維持讀試算表', !h.q('bob') && h.stale('bob') && h.post('bob', 'getWallet').wallet.starCoin === h.sheet('bob').starCoin);
  h.run("dsMigOne('bob'); dsStaleSet('bob', false)"); ok('GM 重新同步後恢復', !h.chk('bob').length);
  // 紀錄寫到一半斷掉
  h.pot('bob', id()); h.tick(31000); const n0 = h.led('bob').length; const done = G('dsLateDone'); h.run('dsLateDone = function () { throw new Error("中斷") }'); h.post('bob', 'syncCheck'); ctxSet(h, 'dsLateDone', done); ok('（模擬）紀錄已寫、但沒來得及清掉排隊', h.led('bob').length === n0 + 1 && h.q('bob') && h.q('bob').f === 1, h.q('bob'));
  h.post('bob', 'syncCheck'); ok('再補寫一次：紀錄不會重複', !h.q('bob') && h.led('bob').length === n0 + 1 && !h.chk('bob').length, [h.led('bob').length, n0]);
  // 執行到一半整個當掉
  h.pot('bob', id()); h.tick(31000); h.post('bob', 'syncCheck'); const end = G('dsLateEnd'); h.run('dsLateEnd = function () { }'); h.pot('bob', id()); ctxSet(h, 'dsLateEnd', end); ok('當掉：讀到的還是正確餘額', h.q('bob').p === 1 && h.stale('bob') && h.post('bob', 'getWallet').wallet.starCoin === h.sheet('bob').starCoin);
  h.pot('bob', id()); h.tick(31000); h.post('bob', 'syncCheck'); ok('當掉後補寫錢包，但維持讀試算表等重新同步', !h.q('bob') && h.stale('bob') && h.doc('bob').starCoin === h.sheet('bob').starCoin); h.run("dsMigOne('bob'); dsStaleSet('bob', false)");
  // GM 重新同步、比對時還在排隊
  h.pot('bob', id()); h.run("dsMigOne('bob')"); ok('排隊中重新同步：不會多寫一次', !h.q('bob') && !h.stale('bob') && !h.chk('bob').length, h.chk('bob')); h.pot('bob', id()); ok('排隊中比對：先補寫再比', !h.chk('bob').length && !h.q('bob'));
  // 累積太多
  for (let i = 0; i < 60; i++) h.pot('amy', id(), { qty: 1, push: { wallet: { ...h.sheet('amy'), starCoin: h.sheet('amy').starCoin + 500, m: { id: 'z' + String(i).padStart(9, '0'), b: h.sheet('amy'), t: [] } }, at: h.now(), log: [{ k: 'starCoin', d: 500, src: '單字冒險通關獎勵' }] } }); ok('連買 60 次：待辦不會塞爆，最後一致', !h.q('amy') || JSON.stringify(h.q('amy')).length < 8000); h.tick(31000); h.post('amy', 'syncCheck'); ok('連買後比對一致', !h.chk('amy').length && !h.q('amy'), h.chk('amy'));
  ok('錢包讀不到時不會寫成 0', (() => { h.pot('bob', id()); h.tick(31000); const g = G('getWalletSheet'); h.run('getWalletSheet = function (n) { return n === "bob" ? null : null }'); h.run("dsLateDo('bob')"); ctxSet(h, 'getWalletSheet', g); return h.q('bob') && h.doc('bob').starCoin > 0; })());
}
function ctxSet(h, k, v) { h.ctx.__v = v; h.G(k + ' = __v'); }
{ // 沒有打開同步寫入、或雲端資料庫檔案還是舊版：照常
  const h = world(); h.add('amy'); let r = h.pot('amy', id()); ok('沒開同步寫入：照常購買，沒有排隊', r.success && !h.q('amy') && r.wallet.starCoin === 99800, r);
}
{ // 隨機：購買、召喚、賺錢、同步、雲端硬碟偶爾壞掉、還有人同時在買
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, h = world(), U = ['amy', 'bob', 'cat']; h.on(U); const want = {}; U.forEach(u => want[u] = 100000); let bad = 0, wrong = 0;
  for (let i = 0; i < 700; i++) { const u = U[Math.floor(rnd() * 3)], x = rnd(); h.D.down = rnd() < .05 ? 1 : 0; h.tick(1000 + rnd() * 9000);
    if (x < .35) { const t = id(), a = h.pot(u, t); if (a.success) want[u] -= 200; if (rnd() < .3) h.pot(u, t); } else if (x < .45) h.post(u, 'summon', { n: 1, txid: 's' + i });
    else if (x < .65) { const w = h.sheet(u), a = h.post(u, 'saveWallet', { wallet: { ...w, starCoin: w.starCoin + 150, m: { id: 'q' + String(i).padStart(9, '0'), b: w, t: [] } }, at: h.now(), log: [{ k: 'starCoin', d: 150, src: '戰鬥' }] }); if (a.success) want[u] += 150; } else h.post(u, 'syncCheck');
    if (h.sheet(u).starCoin !== want[u]) bad++; if (h.post(u, 'getWallet').wallet.starCoin !== want[u]) wrong++; }
  h.D.down = 0; h.tick(400000); h.run('dsLateRun(0)'); ok('隨機 700 步：正式餘額一分不差', !bad, bad); ok('隨機 700 步：每次讀到的都是最新餘額', !wrong, wrong);
  const left = Object.keys(h.props).filter(k => /^DSL_/.test(k)); ok('最後沒有留下排隊', !left.length, left); U.forEach(u => ok(u + '：副本一致，或仍標記改讀試算表', !h.chk(u).length || h.stale(u), h.chk(u)));
}
console.log((fail ? '❌ ' : '✅ ') + '購買副本稍後補寫：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
