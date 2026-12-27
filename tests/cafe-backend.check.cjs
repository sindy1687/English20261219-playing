// 咖啡館後端測試：載入真正的「星語魔法學院雲端.gs」「星語公會.gs」「星辰遊樂園.gs」「星語咖啡館.gs」，試算表和 Firestore 用記憶體模擬。
// 執行：node tests/cafe-backend.check.cjs　不會連線到任何正式資料。
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto'), root = process.argv[2] || path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (n, v, x) => { v ? pass++ : fail++; if (!v) console.log('❌', n, x === undefined ? '' : x); };

/* ---- Firestore REST 模擬：樂觀交易（讀過的文件在送出前被改過 → 409） ---- */
const BASE = 'projects/demo-guild/databases/(default)/documents/';
const FS = { docs: new Map(), ver: 0, tx: new Map(), n: 0, calls: 0, hook: null, down: 0, conflicts: 0, lostAck: 0 };
const put = (k, f) => FS.docs.set(k, { f, v: ++FS.ver });
const val = v => v === undefined ? undefined : 'integerValue' in v ? +v.integerValue : Object.values(v)[0];
function fsCall(url, body) {
  FS.calls++; if (FS.down > 0) { FS.down--; return [503, { error: { status: 'UNAVAILABLE' } }]; }
  const u = decodeURI(url.replace('https://firestore.googleapis.com/v1/', '')), m = /^(.*?documents)(?:\/(.*?))?:(\w+)$/.exec(u), op = m[3], parent = m[2] ? m[2] + '/' : '';
  let id = body.transaction, first = {}; if (body.newTransaction) { id = 'T' + (++FS.n); FS.tx.set(id, { r: new Map() }); first = { transaction: id }; }
  const T = id ? FS.tx.get(id) : null; if (id && !T) return [400, { error: { status: 'INVALID_ARGUMENT' } }];
  const seen = (k) => { if (T && !T.r.has(k)) T.r.set(k, FS.docs.has(k) ? FS.docs.get(k).v : 0); };
  if (op === 'batchGet') return [200, [Object.assign({}, first)].concat(body.documents.map(d => { const k = d.slice(BASE.length); seen(k); return FS.docs.has(k) ? { found: { name: d, fields: structuredClone(FS.docs.get(k).f) } } : { missing: d }; }))];
  if (op === 'runQuery') {
    const q = body.structuredQuery, c = parent + q.from[0].collectionId + '/', fl = q.where ? q.where.compositeFilter.filters : [], ord = (q.orderBy || [])[0];
    let L = [...FS.docs.keys()].filter(k => k.startsWith(c) && !k.slice(c.length).includes('/'));
    const g = (k, p) => val(FS.docs.get(k).f[p]);
    if (T) (T.q = T.q || []).push([c, L.slice().sort().join()]);
    L = L.filter(k => fl.every(x => { const a = g(k, x.fieldFilter.field.fieldPath), b = val(x.fieldFilter.value); return x.fieldFilter.op === 'LESS_THAN' ? a < b : a >= b; }));
    if (ord) { const p = ord.field.fieldPath, s = ord.direction === 'DESCENDING' ? -1 : 1; L = L.filter(k => g(k, p) !== undefined).sort((a, b) => (g(a, p) < g(b, p) ? -1 : g(a, p) > g(b, p) ? 1 : 0) * s); }
    L = L.slice(0, q.limit || 1e9); L.forEach(seen);
    return [200, [first].concat(L.map(k => ({ document: { name: BASE + k, fields: structuredClone(FS.docs.get(k).f) } })))];
  }
  if (op === 'rollback') { FS.tx.delete(id); return [200, {}]; }
  if (op !== 'commit') throw Error('mock op ' + op);
  if (FS.hook) { const h = FS.hook; FS.hook = null; h(); }
  if (T) { FS.tx.delete(id); for (const [k, v] of T.r) if ((FS.docs.has(k) ? FS.docs.get(k).v : 0) !== v) { FS.conflicts++; return [409, { error: { status: 'ABORTED' } }]; }
    for (const [c, s] of T.q || []) if ([...FS.docs.keys()].filter(k => k.startsWith(c) && !k.slice(c.length).includes('/')).sort().join() !== s) { FS.conflicts++; return [409, { error: { status: 'ABORTED' } }]; } }
  for (const w of body.writes) if (w.currentDocument && w.currentDocument.exists && !FS.docs.has(w.update.name.slice(BASE.length))) return [404, { error: { status: 'NOT_FOUND' } }];
  const names = body.writes.map(w => w.delete || w.update.name); if (new Set(names).size !== names.length || names.length > 500) throw Error('同一筆交易重複寫入同一份文件');
  for (const w of body.writes) {
    if (w.delete) { FS.docs.delete(w.delete.slice(BASE.length)); continue; }
    const k = w.update.name.slice(BASE.length); if (!w.updateMask) { put(k, structuredClone(w.update.fields)); continue; }
    const f = structuredClone(FS.docs.get(k).f); w.updateMask.fieldPaths.forEach(p => { if (w.update.fields[p] === undefined) delete f[p]; else f[p] = structuredClone(w.update.fields[p]); }); put(k, f);
  }
  if (FS.lostAck > 0) { FS.lostAck--; return [503, { error: { status: 'UNAVAILABLE' } }]; } // 已經寫入，但回應沒有送到
  return [200, {}];
}

/* ---- Apps Script 模擬 ---- */
const tabs = {}, props = {}, cache = new Map(); let locks = 0, now = Date.now();
function sheetOf(n) { const t = tabs[n]; const rng = (r, c, nr = 1, nc = 1) => { const o = { getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (t[r - 1 + i] || [])[c - 1 + j] ?? '')), setValues: v => { v.forEach((a, i) => { const row = t[r - 1 + i] = t[r - 1 + i] || []; a.forEach((x, j) => row[c - 1 + j] = typeof x === 'string' ? x.replace(/^'/, '') : x); }); return o; }, setValue: v => o.setValues([[v]]), getValue: () => o.getValues()[0][0], setFontWeight: () => o, setBackground: () => o, setNumberFormat: () => o }; return o; };
  return { getDataRange: () => rng(1, 1, t.length, Math.max(1, ...t.map(r => r.length))), getRange: rng, appendRow: r => t.push(r.map(x => typeof x === 'string' ? x.replace(/^'/, '') : x)), getLastRow: () => t.length, deleteRow: r => t.splice(r - 1, 1), deleteRows: (r, n) => t.splice(r - 1, n), getLastColumn: () => Math.max(...t.map(r => r.length)), setFrozenRows() { }, getName: () => n, getMaxColumns: () => 50 }; }
const book = { getSheetByName: n => tabs[n] ? sheetOf(n) : null, insertSheet: n => (tabs[n] = [], sheetOf(n)), getId: () => 'book', getSheets: () => Object.keys(tabs).map(sheetOf) };
const bytes = b => [...b].map(x => x > 127 ? x - 256 : x);
class D extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
const ctx = vm.createContext({ console, Logger: { log() { } }, Date: D,
  SpreadsheetApp: { getActiveSpreadsheet: () => book, getActive: () => book, openById: () => book, flush() { } },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; }, getProperties: () => ({ ...props }) }) },
  CacheService: { getScriptCache: () => ({ get: k => { const x = cache.get(k); return x && x.t > now ? x.v : null; }, put: (k, v, s) => { cache.set(k, { v: String(v), t: now + (s || 600) * 1000 }); }, getAll: ks => { const o = {}; ks.forEach(k => { const x = cache.get(k); if (x && x.t > now) o[k] = x.v; }); return o; }, remove: k => cache.delete(k), removeAll: ks => ks.forEach(k => cache.delete(k)), putAll: (o) => Object.keys(o).forEach(k => cache.set(k, { v: o[k], t: now + 6e5 })) }) },
  LockService: { getScriptLock: () => ({ waitLock() { locks++; }, tryLock: () => true, releaseLock() { locks--; }, hasLock: () => true }) },
  Session: { getScriptTimeZone: () => 'Asia/Taipei' },
  Utilities: { getUuid: () => crypto.randomUUID(), sleep: ms => { now += ms; }, Charset: { UTF_8: 1 }, DigestAlgorithm: { SHA_256: 1 }, computeDigest: (_, s) => bytes(crypto.createHash('sha256').update(s).digest()), base64EncodeWebSafe: x => Buffer.from(typeof x === 'string' ? x : Uint8Array.from(x)).toString('base64url'), computeRsaSha256Signature: (s, k) => bytes(crypto.createSign('RSA-SHA256').update(s).sign(k)), formatDate: d => new Date(d.getTime() + 288e5).toISOString().slice(0, 10) },
  UrlFetchApp: { fetch: (url, o) => { let r; if (/oauth2/.test(url)) { const [h, p, s] = o.payload.assertion.split('.'); r = crypto.createVerify('RSA-SHA256').update(h + '.' + p).verify(keys.publicKey, Buffer.from(s, 'base64url')) ? [200, { access_token: 'tok' }] : [400, {}]; } else { if (o.headers.Authorization !== 'Bearer tok') r = [401, {}]; else r = fsCall(url, JSON.parse(o.payload)); } return { getResponseCode: () => r[0], getContentText: () => JSON.stringify(r[1]) }; } },
  ContentService: { createTextOutput: t => ({ setMimeType: () => t }), MimeType: { JSON: 1 } }, DriveApp: {}, ScriptApp: {}, MailApp: {}, HtmlService: {} });
const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
for (const f of ['星語魔法學院雲端.gs', '星語公會.gs', '星辰遊樂園.gs', '星語咖啡館.gs']) vm.runInContext(fs.readFileSync(path.join(root, 'GAS', f), 'utf8'), ctx, { filename: f });
const SAVES = {}; ctx.__saves = SAVES; vm.runInContext('loadSave = function (n) { return { data: __saves[n] || {} }; };', ctx);
const G = s => vm.runInContext(s, ctx);
let sidN = 200000; const SID = {}, HEADu = G('HEAD.user');
function user(n, lv, coin, pw, role) { const s = SID[n] = String(++sidN); G("sheet('user')"); const r = HEADu.map(() => ''); r[0] = n; r[3] = 'tok-' + n; r[4] = role || 'player'; r[6] = new D(); r[7] = '角色' + n; r[8] = lv; r[11] = s; tabs[G('SH.user')].push(r); ctx.__a = [n, coin]; G("sheet('wallet').appendRow(walletRow(__a[0], { starCoin: __a[1] }, Date.now()))"); SAVES[n] = { ['zodiac_cg_prog_' + n]: JSON.stringify({ ts: { pw: pw || 0 } }) }; }
const raw = (n, d) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ username: n, token: 'tok-' + n }, d)) } })), call = (n, op, d) => raw(n, Object.assign({ action: 'cafe', op }, d)), adm = (n, op, d) => raw(n, Object.assign({ action: 'cafeAdmin', op }, d));
const no = (r, re) => r.success === false && re.test(r.message), coin = n => { ctx.__a = n; return G('getWallet(__a).wallet.starCoin'); };
const doc = p => { const d = FS.docs.get(p); if (!d) return null; ctx.__f = JSON.stringify(d.f); return JSON.parse(G('JSON.stringify(gdObj(JSON.parse(__f)))')); };


for (const f of ['config', 'ingredients', 'dishes', 'furniture', 'people', 'grid', 'econ', 'staff', 'sim', 'offline', 'save', 'act', 'street']) (0, eval)(fs.readFileSync(path.join(root, 'cafe/shared', f + '.js'), 'utf8'));
const C = globalThis.CAFE, copy = x => JSON.parse(JSON.stringify(x));
/* 模擬網頁：自己跑一份，記下動作 */
class Page {
  constructor(n) { this.n = n; this.oid = 'o' + Math.random(); }
  take(j) { this.sid = j.sid; this.k = 0; this.S = C.save.load(j.state); this.begin(); this.last = j; return j; }
  open(pend) { const j = call(this.n, 'open', { oid: 'o' + Math.random(), pend }); if (j.success) this.take(j); return j; }
  begin() { this.cur = { sid: this.sid, k: this.k + 1, n: 0, a: [], w: now }; this.S.wall = now; }
  act(...L) { this.cur.a.push([this.cur.n, ...L]); return C.act(this.S, L); }
  play(sec, f) { for (let i = 0; i < sec * 10; i++) { if (f) f(this, i); C.sim.step(this.S); this.cur.n++; } now += sec * 1000; C.events(); }
  cut() { this.cur.h = C.hash(this.S); return this.cur; }
  send(x) { const c = x || this.cut(), j = call(this.n, 'sync', { x: c }); if (j.success && !x) { this.k++; if (j.state) this.S = C.save.load(j.state); this.begin(); } return j; }
}
/* 像真人一樣：每半秒看一次有什麼可以做 */
const busy = (p, i) => { if (i % 5) return; const S = p.S; for (const o of Object.values(S.orders)) { if (o.st === 'ready') p.act('job', 'serve', o.id); else if (o.st === 'new') p.act('job', 'cook', o.id); } S.guests.filter(g => g.st === 'pay').forEach(g => p.act('job', 'pay', g.id)); Object.keys(S.dirty).forEach(k => p.act('job', 'clean', k)); if (i % 50 === 0) S.spots.forEach(s => p.act('job', 'sweep', s.id)); };
const P0 = 'test_cafes/', state = (n, pre) => { const d = doc((pre || P0) + (SID[n] || n)); return d && Object.assign(d, { S: JSON.parse(d.state) }); };

/* 1. 設定與權限 */
user('amy', 20, 7000); user('bob', 20, 7000); user('cat', 20, 7000); user('gmgm', 1, 0, 0, 'super'); user('tea', 1, 0, 0, 'teacher');
ok('沒有設定 GUILD_SA：回報 setup', call('amy', 'open').code === 'setup'); props.GUILD_SA = JSON.stringify({ client_email: 'x@demo', private_key: keys.privateKey, project_id: 'demo-guild' });
ok('測試模式：不在名單的學生進不去', no(call('amy', 'open'), /測試中/)); ok('憑證錯誤被擋', no(raw('amy', { action: 'cafe', op: 'open', token: 'zzz' }), /重新登入/)); ok('沒有這個功能', no(raw('gmgm', { action: 'cafe', op: 'constructor' }), /沒有這個功能/));
ok('學生不能用 GM 功能', no(adm('amy', 'get'), /管理員/)); ok('老師不能改全站設定', no(adm('tea', 'cfg', { cfg: { live: true } }), /超級GM/) && !props.CAFE_MODE); ok('名單帳號打錯會提醒', no(adm('gmgm', 'cfg', { cfg: { testers: ['nobody'] } }), /nobody/));
ok('超級GM 設定名單', adm('gmgm', 'cfg', { cfg: { testers: ['amy', 'bob', 'cat'], open: true } }).success);
/* 2. 開店、營業、重算 */
const a = new Page('amy'); let j = a.open(); ok('第一次進入：新的咖啡館 5000', j.success && j.made && a.S.coin === 5000 && !j.live && !j.off, j.message); ok('資料存在測試集合，文件不含帳號', !!state('amy') && !JSON.stringify(state('amy')).includes('"amy"') && !JSON.stringify(state('amy')).includes('tok-') && !FS.docs.has('cafes/' + SID.amy));
const coin0 = coin('amy'); a.act('buy', { flour: 10 }); a.act('open'); a.play(240, busy); j = a.send(); ok('4 分鐘的進度：雲端重算和網頁完全一樣', j.success && !j.state && !j.reject, j); ok('雲端存的就是重算結果', state('amy').state.length > 3000 && state('amy').S.day.s.sold > 0 && state('amy').coin === a.S.coin, [state('amy').S.day.s.sold]);
for (let i = 0; i < 5; i++) { a.play(240, busy); j = a.send(); if (j.state || j.reject) ok('第 ' + i + ' 批一致', false, j.reject); } ok('跨過打烊仍一致，營業日記在今天', state('amy').S.hist.length === 1 && Object.keys(state('amy').S.cal)[0] === new Date(now + 288e5).toISOString().slice(0, 10)); ok('完全不碰學院錢包', coin('amy') === coin0);
/* 3. 重送、逾時 */
a.act('open'); a.play(100, busy); const x1 = copy(a.cut()); j = a.send(); const c1 = state('amy').coin, r1 = state('amy').rev; j = call('amy', 'sync', { x: x1 }); ok('同一批重送：不會算兩次', j.success && j.dup && state('amy').coin === c1 && state('amy').rev === r1);
a.play(50, busy); FS.lostAck = 1; j = a.send(); ok('寫入成功但回應遺失：自動確認，不重複', j.success && !j.reject && state('amy').coin === a.S.coin && state('amy').rev === r1 + 1, [j, state('amy').rev, r1]);
a.play(30, busy); FS.down = 20; const x2 = copy(a.cut()); j = call('amy', 'sync', { x: x2 }); ok('資料庫壞掉：回報 busy，網頁可以重送', j.code === 'busy'); FS.down = 0; ok('恢復後重送成功', a.send().success && state('amy').coin === a.S.coin);
/* 4. 竄改 */
{ const keep = state('amy').state; a.S.coin += 99999; a.play(10); j = a.send(); ok('改本機的錢：雲端不採用，回傳正確的存檔', j.success && j.state && JSON.parse(j.state).coin < 90000 && a.S.coin < 90000);
  a.play(10); a.cur.n = 9000; j = a.send(); ok('加速遊戲時間：退回', j.reject === 'fast', j.reject || j); ok('退回會記錄給 GM 看', state('amy').bad === 1 && state('amy').badWhy === 'fast');
  const b0 = state('amy').S; const tries = [[['buy', { flour: -5 }]], [['buy', { flour: 1.5 }]], [['buy', { __proto__x: 1 }]], [['place', 'constructor', 1, 1, 0]], [['place', 'oven', 1e9, 0, 0]], [['hire', 'manager', '店長']], [['expand', 30]], [['bagup', 100]], [['claim', 'q8']], [['fire', 'me']], [['duty', 'nobody', 1]], [['menu', 'feast']], [['sellbag', 'oven']], [['job', '__proto__', 'x']], [['aid']], [['task', 'x', 'cook']]];
  let bad = 0; tries.forEach(L => { a.cur.a = L.map(q => [0, ...q]); a.cur.n = 0; a.cur.w = b0.wall; const before = state('amy').S.coin, r = a.send(); if (!r.success || state('amy').S.coin > before) { bad++; console.log(L, r.message); } }); ok('亂送動作：不會壞掉也不會變有錢', !bad);
  [[{ a: [[0, 'hack']] }, 'bad'], [{ a: [[5, 'open']], n: 1 }, 'bad'], [{ a: 'x' }, 'bad'], [{ n: 'NaN' }, 'bad'], [{ n: -5 }, 'bad'], [{ a: Array(5000).fill([0, 'close']) }, 'bad'], [{ n: .5 }, 'bad']].forEach(([o, w]) => { const r = a.send(Object.assign(copy(a.cur), { k: state('amy').k + 1 }, o)); ok('格式不正確：' + JSON.stringify(o).slice(0, 30), r.reject === w, r); }); a.open(); }
{ a.act('rename', '官方咖啡館'); j = a.send(); ok('冒充的店名不採用', j.state && a.S.name === '星語咖啡館'); a.act('rename', '艾咪<b>小店'); j = a.send(); ok('正常店名', !j.state && state('amy').name === '艾咪 b 小店', state('amy').name); }
{ const w = state('amy').S; a.S.wall = a.cur.w = now + 9e8; a.play(5); j = a.send(); ok('裝置日期亂調：改用伺服器日期', j.success && Math.abs(state('amy').S.wall - now) < 6e4); }
/* 5. 兩個分頁、兩台裝置 */
{ const p2 = new Page('amy'); a.play(20, busy); const left = copy(a.cut()); p2.open(); j = a.send(left); ok('另一個地方打開後，舊的那一頁不能再存', j.code === 'sid' && !j.success); const c = state('amy').state; const p3 = new Page('amy'); j = p3.open([left]); ok('舊分頁沒送到的進度作廢，並且告訴玩家', j.success && j.lost === 'sid'); a.open(); }
/* 6. 關掉網頁後補送 */
{ a.act('open'); a.play(60, busy); const p = [copy(a.cut())], c = a.S.coin; now += 3e4; j = a.open(p); ok('重新進入：先補算沒送到的進度', j.success && !j.lost && a.S.coin === c, [a.S.coin, c]); j = a.open(p); ok('補送過的不會再算', j.success && a.S.coin === c && !j.lost, j.lost);
  a.play(40, busy); const o1 = copy(a.cut()); a.k++; a.begin(); a.play(40, busy); const o2 = copy(a.cut()), c2 = a.S.coin; j = a.open([o1, o2]); ok('兩批都沒送到：照順序補算', j.success && !j.lost && a.S.coin === c2, [j.lost, a.S.coin, c2]);
  const oid = 'same-1', q1 = call('amy', 'open', { oid }), q2 = call('amy', 'open', { oid }); ok('進入的回應遺失再送一次：同一個場次', q1.sid === q2.sid && q1.sid.length > 5); a.take(q2); }
/* 7. 離線收益用伺服器時間 */
{ const b = new Page('bob'); b.open(); const P = P0 + SID.bob, d = state('bob'), S = d.S; S.lv = 12; S.coin = 50000; for (const k of ['waiter', 'chef', 'barista']) C.staff.hire(S, k, S.hire.find(h => h.k === k).name); C.econ.restock(S, 60, 0); FS.docs.get(P).f.state = { stringValue: JSON.stringify(S) }; b.open();
  const c0 = b.S.coin; now += 2e5; j = b.open(); ok('離開不到 5 分鐘：沒有離線收益', !j.off && b.S.coin === c0); now += 36e5; j = b.open(); ok('離開 1 小時：有離線收益', j.off && j.off.n > 0 && b.S.coin === c0 + j.off.coin, j.off); const c2 = b.S.coin; j = b.open(); ok('連續進入不會重複領', !j.off && b.S.coin === c2);
  b.act('open'); b.play(600); const p = [copy(b.cut())], c3 = b.S.coin; j = b.open(p); ok('剛才在玩的時間不算離線', !j.off && b.S.coin === c3, [j.off, j.lost]); now += 1e9; j = b.open(); ok('最多算 8 小時', j.off ? j.off.asked <= 28800 : true); b.act('open'); b.play(1); b.cur.n = 100 * 60 * 20; j = b.send(); ok('剛進入不能送出一大段進度', j.reject === 'fast'); }
/* 8. 老師 */
{ const g = new Page('gmgm'); j = g.open(); ok('老師可以測試，用另外的編號', j.success && [...FS.docs.keys()].some(k => /^test_cafes\/t[0-9a-f]{16}$/.test(k))); }
/* 9. GM */
{ j = adm('gmgm', 'get'); ok('GM 看得到全部店鋪，不含整份存檔', j.list.length === 3 && !JSON.stringify(j).includes('"state"') && j.list.some(x => x.a === 'amy')); j = adm('tea', 'get'); ok('老師只看得到自己班的學生', j.success && j.list.length === 0 && !j.cfg.testers.length, j); ok('老師不能看別班、不能改錢', no(adm('tea', 'look', { name: 'amy' }), /負責的班級/) && no(adm('tea', 'coin', { uid: SID.amy, amt: 5, why: 'x' }), /超級GM/)); j = adm('gmgm', 'look', { name: 'amy' }); ok('查看店鋪', j.d.led.length > 5 && j.d.name && j.back.length >= 1, j.message);
  const c = state('amy').coin; ok('調整要寫原因', no(adm('gmgm', 'coin', { uid: SID.amy, amt: 500 }), /原因/)); ok('調整咖啡幣', adm('gmgm', 'coin', { uid: SID.amy, amt: 500, why: '補償' }).success && state('amy').coin === c + 500); ok('正在玩的那一頁會停下來', a.play(1) || a.send().code === 'sid'); ok('不能扣到負數', no(adm('gmgm', 'coin', { uid: SID.amy, amt: -9999999, why: 'x' }), /不夠扣/)); ok('有操作紀錄', tabs[G('SH.log')].some(r => String(r[3]).includes('調整咖啡幣') && r[5] === '補償'));
  adm('gmgm', 'stop', { uid: SID.amy, on: true, why: '測試暫停' }); ok('暫停後不能進入', a.open().code === 'stop'); adm('gmgm', 'stop', { uid: SID.amy, on: false, why: '恢復' }); ok('恢復後可以進入，資料還在', a.open().success && a.S.coin === c + 500); adm('gmgm', 'reset', { uid: SID.amy, why: '重設' }); ok('重設成新店', state('amy').coin === 5000); adm('gmgm', 'restore', { uid: SID.amy, k: 'r', why: '還原' }); ok('還原備份', state('amy').coin === c + 500); ok('沒有的備份', no(adm('gmgm', 'restore', { uid: SID.amy, k: '9', why: 'x' }), /沒有這份備份/));
  ok('玩家在測試模式可以重新開店', call('amy', 'reset').success && state('amy').coin === 5000 && !!doc(P0 + SID.amy + '/backup/r')); }
/* 10. 正式與測試隔離 */
{ const t = state('bob').coin; adm('gmgm', 'cfg', { cfg: { live: true, open: true, testers: [] } }); const b = new Page('bob'); j = b.open(); ok('正式模式從新店開始，不帶測試資料', j.live && j.made && b.S.coin === 5000 && state('bob').coin === t && !!doc('cafes/' + SID.bob)); ok('正式模式不能自己重開', no(call('bob', 'reset'), /不能重新開店/)); adm('gmgm', 'cfg', { cfg: { live: true, open: false } }); ok('暫停開放：進不去也存不了，資料保留', no(b.open(), /暫停開放/) && no(call('bob', 'sync', { x: b.cur }), /暫停開放/) && !!doc('cafes/' + SID.bob)); adm('gmgm', 'cfg', { cfg: { live: false, open: true, testers: ['amy'] } }); }
/* 11. 舊版存檔、設定檢查 */
{ const P = P0 + SID.amy, S = state('amy').S; S.ver = 1; delete S.cal; delete S.auto; delete S.hire; FS.docs.get(P).f.state = { stringValue: JSON.stringify(S) }; ok('舊版本的雲端存檔會自動升級', a.open().success && a.S.ver === C.cfg.ver && a.S.hire.length === 6); ok('咖啡館檢查全部通過，而且不留資料', G('咖啡館檢查()').every(x => !x.startsWith('❌')) && ![...FS.docs.keys()].some(k => k.startsWith('selftest_'))); ok('大量存檔不會超過 Firestore 上限', state('bob').state.length < 9e5); }
/* 12. 商業街 */
{ const H = 'test_cafeHelp/', PUB = u => doc('test_cafePublic/' + SID[u]), day = () => new Date(now + 288e5).toISOString().slice(0, 10), inbox = n => [...FS.docs.keys()].filter(k => k.startsWith(P0 + SID[n] + '/inbox/')).length;
  for (const n of ['dan', 'eve', 'fay', 'gil', 'hal', 'ivy', 'jon', 'kim']) user(n, 20, 7000); adm('gmgm', 'cfg', { cfg: { live: false, open: true, street: true, testers: ['amy', 'bob', 'dan', 'eve', 'fay', 'gil', 'hal', 'ivy', 'jon', 'kim'] } });
  const old = n => tabs[G('SH.user')].find(r => r[0] === n)[5] = new D(now - 30 * 864e5), rich = (n, lv, o) => { const p = new Page(n); p.open(); const S = state(n).S; Object.assign(S, { lv: lv, coin: 20000 }, o); C.econ.restock(S, 40, 0); FS.docs.get(P0 + SID[n]).f.state = { stringValue: JSON.stringify(S) }; p.open(); return p; };
  ['dan', 'eve', 'gil', 'hal', 'ivy', 'jon', 'kim'].forEach(old); tabs[G('SH.user')].find(r => r[0] === 'fay')[5] = new D(now - 864e5); cache.clear();
  const p = {}; for (const n of ['dan', 'eve', 'fay', 'gil', 'hal', 'ivy', 'jon']) p[n] = rich(n, 8); p.kim = rich('kim', 2); const O = (n, op, o) => call(n, op, Object.assign({ sid: p[n].sid, oid: 'x' + crypto.randomUUID() }, o)), vis = (a, b) => call(a, 'visit', { to: SID[b] });
  /* 真的進店裡做事 */
  const work = (me, to, max) => { const v = vis(me, to); if (!v.success) return v; const V = C.save.load(v.state), a = []; let n = 0; const act = (...L) => { a.push([n, ...L]); C.act(V, L); }; while (V.help < (max || C.cfg.street.need) && n < 12000) { if (n % 5 === 0) { Object.values(V.orders).forEach(o => { if (o.st === 'ready') act('job', 'serve', o.id); else if (o.st === 'new') act('job', 'cook', o.id); }); V.guests.filter(g => g.st === 'pay').forEach(g => act('job', 'pay', g.id)); Object.keys(V.dirty).forEach(k => act('job', 'clean', k)); V.spots.forEach(s => act('job', 'sweep', s.id)); if (a.length > 480) a.splice(480); } C.sim.step(V); n++; } C.events(); now += n * 100; return { v, V, o: { vid: v.vid, n, a } }; };
  let L = call('dan', 'street'); ok('街道列出其他店，沒有自己，不含帳號和內部欄位', L.success && L.list.some(x => x.u === SID.eve) && !L.list.some(x => x.u === SID.dan) && !/"(eve|state|vis|rs|stop)"/.test(JSON.stringify(L.list)), L.message);
  let w = vis('dan', 'eve'), V = JSON.parse(w.state); ok('參觀：看得到配置，看不到店主的錢、背包、帳目', w.success && V.items.length === state('eve').S.items.length && V.coin === 0 && !V.led.length && !V.hist.length && Object.values(V.bag.ing).every(x => x[0] === 9999), w.message); ok('不能參觀自己的店、亂寫的店', no(vis('dan', 'dan'), /自己的店/) && no(call('dan', 'visit', { to: '../x' }), /找不到/) && no(call('dan', 'visit', { to: '999999' }), /找不到/));
  /* 買料理 */
  let dish = V.menu[0], c0 = state('dan').coin, e0 = state('eve'), oid = 'dine-same-1', r = O('dan', 'dine', { vid: w.vid, dish, oid }); ok('買料理：自己扣錢、得到經驗', r.success && state('dan').coin === c0 - C.dish[dish].price && r.r.exp > 0, r.message); ok('店主的存檔沒有被別人改到，只多一封信', state('eve').state === e0.state && state('eve').rev === e0.rev && inbox('eve') === 1);
  r = O('dan', 'dine', { vid: w.vid, dish, oid }); ok('同一次購買重送：只扣一次、只有一封信', r.success && state('dan').coin === c0 - C.dish[dish].price && inbox('eve') === 1); ok('沒賣的料理、別人的參觀編號', no(O('dan', 'dine', { vid: w.vid, dish: '__proto__' }), /沒有賣/) && no(O('gil', 'dine', { vid: w.vid, dish }), /重新進入/) && no(O('dan', 'dine', { vid: w.vid, dish, sid: 'zz' }), /別的地方/));
  FS.lostAck = 1; r = O('dan', 'dine', { vid: w.vid, dish }); ok('寫入成功但回應遺失：不會扣兩次', r.success && state('dan').coin === c0 - 2 * C.dish[dish].price && inbox('eve') === 2, [r.message, inbox('eve')]); for (let i = 0; i < 8; i++) O('dan', 'dine', { vid: w.vid, dish }); ok('每天最多買 10 份', no(O('dan', 'dine', { vid: w.vid, dish }), /10 份/) && inbox('eve') === 10);
  /* 收取 */
  ok('進店時知道有信', p.eve.open().mail === true); let j1 = call('eve', 'inbox'); ok('信箱內容', j1.list.length === 10 && j1.list[0].k === 'dine' && j1.list[0].n === '角色dan' && !JSON.stringify(j1).includes('"dan"')); const ec = state('eve').coin, one = j1.list[0].id; r = O('eve', 'take', { id: one, oid: 'take-same-1' }); O('eve', 'take', { id: one, oid: 'take-same-1' }); ok('收一封：入帳一次', state('eve').coin === ec + C.street.cut(dish)); ok('換編號再收同一封：擋下', no(O('eve', 'take', { id: one }), /已經收過/) && state('eve').coin === ec + C.street.cut(dish)); r = O('eve', 'take', {}); ok('全部收取；店主拿到的比客人付的少', r.r.n === 9 && inbox('eve') === 0 && state('eve').coin === ec + 10 * C.street.cut(dish)); ok('空信箱再收：沒有東西', O('eve', 'take', {}).r.n === 0 && state('eve').coin === ec + 10 * C.street.cut(dish));
  /* 正在玩的時候收取：進度不會掉 */
  { const q = p.eve; q.open(); q.act('open'); q.play(60, busy); O('gil', 'dine', { vid: vis('gil', 'eve').vid, dish }); ok('先送進度', q.send().success); const s = q.S.day.s.sold, before = q.S.coin; r = O('eve', 'take', {}); q.play(30, busy); const own = q.cur; const T = C.save.load(r.state); T.wall = own.w; C.replay(T, own.n, own.a); q.S = T; C.events(); const z = q.send(); ok('營業中收取：接著玩，雲端結果一致', z.success && !z.state && !z.reject && q.S.day.s.sold >= s && state('eve').coin === q.S.coin, [z, before]); }
  /* 幫忙 */
  let k = work('dan', 'gil'), a0 = state('dan').coin; ok('沒做滿就領：擋下', no(O('dan', 'help', { vid: k.v.vid, n: 5, a: [] }), /還沒做滿/)); ok('謊報時間、亂送動作', no(O('dan', 'help', { vid: k.v.vid, n: 35000, a: k.o.a }), /不正確/) && no(O('dan', 'help', { vid: k.v.vid, n: 10, a: [[0, 'buy', { flour: 1 }]] }), /不正確/) && no(O('dan', 'help', { vid: k.v.vid, n: 10, a: [[0, 'rename', 'x']] }), /不正確/) && no(O('dan', 'help', { vid: k.v.vid, n: 10, a: 'x' }), /不正確/) && state('dan').bad === 4 && state('dan').badWhy === 'help');
  const g0 = state('gil').state; r = O('dan', 'help', k.o); ok('做滿 5 件：幫忙的人得 80', r.success && r.r.coin === 80 && state('dan').coin === a0 + 80 && state('dan').S.tot.mate === 1, r.message || r.r); ok('店主的存檔不動，獎勵放信箱', state('gil').state === g0 && inbox('gil') === 1); r = O('dan', 'help', k.o); ok('同一份紀錄再領：沒有獎勵', r.success && r.r.coin === 0 && state('dan').coin === a0 + 80 && inbox('gil') === 1, r); k = work('gil', 'dan'); const gc = state('gil').coin; r = O('gil', 'help', k.o); ok('互刷：同一對玩家一天只有一次獎勵', r.r && r.r.coin === 0 && /互相幫忙過/.test(r.r.no) && state('gil').coin === gc && inbox('dan') === 0, r);
  { const v1 = work('hal', 'ivy'), hc = state('hal').coin; FS.hook = () => { O('hal', 'help', v1.o); }; r = O('hal', 'help', v1.o); ok('同時送兩次：只有一次獎勵', state('hal').coin === hc + 80 && inbox('ivy') === 1, [r.message, state('hal').coin - hc, inbox('ivy')]); }
  k = work('fay', 'eve'); r = O('fay', 'help', k.o); ok('新帳號（不到 7 天）：可以幫忙，沒有獎勵', r.success && r.r.coin === 0 && /7 天/.test(r.r.no), r); k = work('kim', 'eve'); r = O('kim', 'help', k.o); ok('自己的店不到 5 級：沒有獎勵', r.r.coin === 0 && /5 級/.test(r.r.no), r); k = work('jon', 'kim'); if (k.o) { r = O('jon', 'help', k.o); ok('對方的店不到 5 級：沒有獎勵', r.r.coin === 0 && /5 級/.test(r.r.no), r); }
  { FS.docs.get(H + day() + '_' + SID.jon) || G('1'); const q = H + day() + '_' + SID.jon; k = work('jon', 'hal'); O('jon', 'help', k.o); FS.docs.get(q).f.help = { integerValue: '5' }; k = work('jon', 'ivy'); const jc = state('jon').coin; r = O('jon', 'help', k.o); ok('每天 5 次之後沒有獎勵', r.r.coin === 0 && /領完/.test(r.r.no) && state('jon').coin === jc, r); }
  /* 評價 */
  ok('沒吃過也沒幫過：不能評價', no(call('ivy', 'rate', { to: SID.eve, s: 5, w: 0 }), /先買/)); ok('不能評價自己、亂給分', no(call('eve', 'rate', { to: SID.eve, s: 5, w: 0 }), /自己/) && no(call('dan', 'rate', { to: SID.eve, s: 9, w: 0 }), /選擇/) && no(call('dan', 'rate', { to: SID.eve, s: 5, w: 99 }), /選擇/)); r = call('dan', 'rate', { to: SID.eve, s: 5, w: 0 }); const r2 = call('dan', 'rate', { to: SID.eve, s: 2, w: 1 }), r3 = call('gil', 'rate', { to: SID.eve, s: 5, w: 2 }); ok('再評是修改，不會多一則', r.rn === 1 && r2.rn === 1 && r2.s === 2 && r3.rn === 2 && r3.s === 3.5 && PUB('eve').rn === 2, [r, r2, r3]);
  w = vis('dan', 'eve'); ok('參觀看得到評價和自己的', w.rev.filter(x => x.s).length === 2 && w.my.s === 2 && w.my.w === 1); p.eve.open(); p.eve.act('rename', '晨星小館'); p.eve.play(1); p.eve.send(); ok('改店名後名片更新，評價還在', PUB('eve').name === '晨星小館' && PUB('eve').rn === 2);
  /* 收藏、開放 */
  call('dan', 'fav', { to: SID.eve, on: true }); cache.clear(); ok('收藏', call('dan', 'street').list.find(x => x.u === SID.eve).v === 1); call('dan', 'fav', { to: SID.eve, on: false }); ok('取消收藏', !call('dan', 'street').list.find(x => x.u === SID.eve).v); call('eve', 'vis', { on: false }); ok('關閉參觀：列表消失、不能進去', !call('dan', 'street').list.some(x => x.u === SID.eve) && no(vis('dan', 'eve'), /不開放/)); p.eve.act('rename', '晨星小館二'); p.eve.play(1); p.eve.send(); ok('存檔不會把參觀又打開', PUB('eve').vis === false); call('eve', 'vis', { on: true });
  /* 送食材 */
  const ing = Object.keys(state('dan').S.bag.ing).find(i => state('dan').S.bag.ing[i][0] > 25), have = n => (state(n).S.bag.ing[ing] || [0])[0]; ok('不是好友不能送', no(O('dan', 'gift', { to: SID.eve, ing, q: 5 }), /好友/)); G('socFriendRows = function () { return [{ st: "好友", a: "dan", b: "eve" }, { st: "好友", a: "hal", b: "eve" }, { st: "申請中", a: "dan", b: "gil" }]; }'); ok('申請中不算好友', no(O('dan', 'gift', { to: SID.gil, ing, q: 5 }), /好友/)); const d0 = have('dan'), v0 = have('eve'); r = O('dan', 'gift', { to: SID.eve, ing, q: 5, oid: 'gift-same-1' }); O('dan', 'gift', { to: SID.eve, ing, q: 5, oid: 'gift-same-1' }); ok('送食材：先從自己背包扣，重送不會扣兩次', r.success && have('dan') === d0 - 5 && inbox('eve') === 1, r.message); ok('亂寫份數', [0, -5, 11, 'x', 1e9].every(q => no(O('dan', 'gift', { to: SID.eve, ing, q }), /一次可以送/)) && no(O('dan', 'gift', { to: SID.eve, ing: 'constructor', q: 1 }), /一次可以送/));
  const gid = call('eve', 'inbox').list[0].id; O('eve', 'take', { id: gid }); ok('收下：總數不變', have('eve') === v0 + 5 && have('dan') === d0 - 5 && inbox('eve') === 0); O('dan', 'gift', { to: SID.eve, ing, q: 3 }); const g2 = call('eve', 'inbox').list[0].id; ok('退回', call('eve', 'refuse', { id: g2 }).success && inbox('eve') === 0 && inbox('dan') === 1 && no(call('eve', 'refuse', { id: g2 }), /已經收過/)); O('dan', 'take', {}); ok('退回的食材拿得回來', have('dan') === d0 - 5); O('dan', 'gift', { to: SID.eve, ing, q: 1 }); ok('每天最多送 3 次', no(O('dan', 'gift', { to: SID.eve, ing, q: 1 }), /3 次/));
  { const S = state('eve').S; S.bag.up = 0; for (const i of Object.keys(C.ing)) S.bag.ing[i] = [500, 500]; FS.docs.get(P0 + SID.eve).f.state = { stringValue: JSON.stringify(S) }; r = O('eve', 'take', {}); ok('背包滿了：食材留在信箱，不會消失', r.success && r.r.full === 1 && inbox('eve') === 1, r); }
  /* 封鎖、暫停、關閉、隔離 */
  G('var _b = socBlocked; socBlocked = function (B, a, b) { return a === "ivy" && b === "dan"; }'); ok('封鎖：看不到也不能參觀', !call('ivy', 'street').list.some(x => x.u === SID.dan) && no(vis('ivy', 'dan'), /不能和這位/)); G('socBlocked = _b');
  adm('gmgm', 'stop', { uid: SID.gil, on: true, why: '測試' }); ok('GM 暫停的店：列表消失、不能參觀', !call('dan', 'street').list.some(x => x.u === SID.gil) && no(vis('dan', 'gil'), /暫停/), [vis('dan', 'gil').message, PUB('gil')]); adm('gmgm', 'stop', { uid: SID.gil, on: false, why: '恢復' }); ok('恢復後又出現', call('dan', 'street').list.some(x => x.u === SID.gil));
  j = adm('gmgm', 'look', { name: 'dan' }); ok('GM 看得到商業街紀錄和今天互動的人', j.d.st.help === 1 && j.d.st.who.join() === 'gil' && j.d.st.dine === 10 && j.back.every(x => /^[012r]$/.test(x.k)), j.d && j.d.st);
  ok('GM 清除評價；老師不行', no(adm('tea', 'unrate', { uid: SID.eve, why: 'x' }), /超級GM/) && adm('gmgm', 'unrate', { uid: SID.eve, why: '刷分' }).success && PUB('eve').rn === 0 && !doc(P0 + SID.eve + '/reviews/' + SID.dan)); adm('gmgm', 'cfg', { cfg: { live: false, open: true, street: false, testers: ['amy', 'dan', 'eve'] } }); ok('GM 可以只關商業街，自己的店照常', no(call('dan', 'street'), /關閉中/) && p.dan.open().success && p.dan.last.street === false, [call('dan', 'street').message, p.dan.last.street, props.CAFE_STREET]); adm('gmgm', 'cfg', { cfg: { live: true, open: true, street: true } }); const pl = new Page('dan'); pl.open(); ok('正式模式的街道看不到測試的店', call('dan', 'street').list.every(x => x.u !== SID.eve) && FS.docs.has('cafePublic/' + SID.dan)); ok('不碰學院錢包', coin('dan') === 7000 && coin('eve') === 7000); }
console.log((fail ? '❌' : '✅') + ' 咖啡館後端：通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
