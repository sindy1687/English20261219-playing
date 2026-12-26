// 星辰公會後端測試：載入真正的「星語魔法學院雲端.gs」＋「星語公會.gs」，試算表和 Firestore 用記憶體模擬。
// 執行：node tests/guild-backend.check.cjs [專案資料夾]　不會連線到任何正式資料。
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
for (const f of ['星語魔法學院雲端.gs', '星語公會.gs']) vm.runInContext(fs.readFileSync(path.join(root, 'GAS', f), 'utf8'), ctx, { filename: f });
const SAVES = {}; ctx.__saves = SAVES; vm.runInContext('loadSave = function (n) { return { data: __saves[n] || {} }; };', ctx);
const G = s => vm.runInContext(s, ctx);
let sidN = 200000; const SID = {}, HEADu = G('HEAD.user');
function user(n, lv, coin, pw, role) { const s = SID[n] = String(++sidN); G("sheet('user')"); const r = HEADu.map(() => ''); r[0] = n; r[3] = 'tok-' + n; r[4] = role || 'player'; r[6] = new D(); r[7] = '角色' + n; r[8] = lv; r[11] = s; tabs[G('SH.user')].push(r); ctx.__a = [n, coin]; G("sheet('wallet').appendRow(walletRow(__a[0], { starCoin: __a[1] }, Date.now()))"); SAVES[n] = { ['zodiac_cg_prog_' + n]: JSON.stringify({ ts: { pw: pw || 0 } }) }; }
const call = (n, op, d) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: 'guild', op, username: n, token: 'tok-' + n }, d)) } }));
const no = (r, re) => r.success === false && re.test(r.message), coin = n => { ctx.__a = n; return G('getWallet(__a).wallet.starCoin'); };
const doc = p => { const d = FS.docs.get(p); if (!d) return null; ctx.__f = JSON.stringify(d.f); return JSON.parse(G('JSON.stringify(gdObj(JSON.parse(__f)))')); };
const create = (n, name, tx, g) => call(n, 'create', { txid: tx, g: Object.assign({ name, join: 'free' }, g) });

/* ---- 1. 還沒設定、測試模式、管理員、沒登入 ---- */
user('amy', 12, 100000, 9000); user('bob', 6, 0, 500); user('cat', 12, 100, 0); user('dan', 4, 0, 0); user('boss', 50, 0, 0, 'super'); user('eve', 20, 60000, 9999);
ok('還沒設定 Firebase：回報未開放，不會出錯', call('amy', 'me').off === 'setup' && no(call('amy', 'list'), /沒有開放/));
props.GUILD_SA = JSON.stringify({ project_id: 'demo-guild', client_email: 'x@demo', private_key: keys.privateKey });
ok('測試模式沒有名單：任何玩家都不能用', call('amy', 'me').off === 'soon');
props.GUILD_TESTERS = 'amy';
ok('測試模式建立：不扣金幣、寫在 test_ 集合', create('amy', '測試公會', 'tx-test-001').success && coin('amy') === 100000 && [...FS.docs.keys()].every(k => k.startsWith('test_')) && call('amy', 'me').mode === 'test');
ok('不在名單的玩家擋下', no(create('eve', '星光', 'tx-test-002'), /沒有開放/));
props.GUILD_MODE = 'live'; cache.clear();
ok('切到正式模式：看不到測試公會', call('amy', 'me').guild === null && call('amy', 'list').list.length === 0);
ok('登入憑證錯誤', no(JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action: 'guild', op: 'me', username: 'amy', token: 'bad' }) } })), /登入/));
ok('管理員不能加入', no(call('boss', 'me'), /管理員/));

/* ---- 2. 建立 ---- */
ok('等級不足不能建立', no(create('bob', '小熊', 'tx-bob-0001'), /Lv\.10/));
ok('金幣不足不能建立，也沒有留下公會', no(create('cat', '貓咪', 'tx-cat-0001'), /金幣不夠/) && !doc('guildNames/貓咪'));
for (const [n, re] of [['a', /2～12/], ['一二三四五六七八九十一二三', /2～12/], ['有 空格', /只能用/], ['<b>', /只能用/], ['官方公會', /不能使用/], ['加line群', /只能用|不能使用/]]) ok('不合格名稱 ' + n, no(create('amy', n, 'tx-amy-bad0'), re));
const c1 = create('amy', '星辰騎士團', 'tx-amy-0001', { join: 'apply', minLv: 6, minPw: 400, desc: '一起學英文', notice: '歡迎', em: 99, lv: 20, fund: 999999, leader: SID.eve });
ok('建立成功扣 30000 一次', c1.success && c1.wallet.starCoin === 70000 && coin('amy') === 70000, c1);
const gid = call('amy', 'me').guild.gid, g0 = doc('guilds/' + gid);
ok('客戶端夾帶的等級、資金、會長不會被採用', g0.lv === 1 && g0.fund === 0 && g0.leader === SID.amy && g0.em <= 24);
ok('同一筆重送：不重複扣款、不重複建立', create('amy', '星辰騎士團', 'tx-amy-0001').success && coin('amy') === 70000);
ok('換新交易編號：已有公會', no(create('amy', '第二公會', 'tx-amy-0002'), /一個公會/) && coin('amy') === 70000);
ok('名稱重複（大小寫、全形）', create('eve', 'StarX', 'tx-eve-0001').success && no(call('cat', 'create', { txid: 'tx-cat-0009', g: { name: 'x' } }), /.*/) );
G("putWallet('cat', { starCoin: 90000 }, Date.now() + 1, undefined)"); ok('名稱重複擋下且不扣款', no(create('cat', 'ｓｔａｒｘ', 'tx-cat-0002'), /已經有人使用/) && coin('cat') === 90000);
FS.lostAck = 1; ok('寫入後回應遺失：自動重試，只有一個公會、只扣一次', create('cat', '貓咪公會', 'tx-cat-0003').success && coin('cat') === 60000 && [...FS.docs.values()].filter(d => val(d.f.name || { s: 0 }) === '貓咪公會').length === 1);
// 扣款前中斷 → 下次打開時接著完成
user('fay', 15, 50000, 0); G('var __s = gdSettle; gdSettle = function () { throw new Error("斷線"); }'); ok('建立到一半中斷', no(create('fay', '半途公會', 'tx-fay-0001'), /斷線/) && coin('fay') === 50000);
ok('未付款的公會不公開', !call('eve', 'list').list.some(g => g.name === '半途公會') && call('eve', 'search', { q: '半途' }).list.length === 0);
G('gdSettle = __s'); const f1 = call('fay', 'me'); ok('下次打開自動完成並扣款一次', f1.guild && f1.guild.name === '半途公會' && f1.wallet.starCoin === 20000 && call('fay', 'me').wallet === undefined && coin('fay') === 20000);

/* ---- 3. 搜尋、加入、審核 ---- */
cache.clear(); ok('列表含公會、沒有洩漏帳號', call('bob', 'list').list.length === 4 && !/"amy"|"eve"|leader|"tx"|maker/.test(JSON.stringify(call('bob', 'list'))));
ok('用名稱開頭、中間、編號都找得到', ['星辰', '騎士', gid].every(q => call('bob', 'search', { q }).list.some(g => g.gid === gid)));
ok('Lv.5 以下不能加入', no(call('dan', 'join', { gid }), /Lv\.5/));
user('low', 5, 0, 9999); ok('公會自訂等級', no(call('low', 'join', { gid }), /Lv\.6/)); user('weak', 9, 0, 10); ok('公會自訂戰力', no(call('weak', 'join', { gid }), /戰力/));
ok('審核制：送出申請，重送不重複', call('bob', 'join', { gid }).applied && call('bob', 'join', { gid }).already && doc('guilds/' + gid).appN === 1);
ok('申請人看不到申請名單、紀錄、成員', ['apps', 'logs', 'members'].every(o => no(call('bob', o), /沒有加入/)));
ok('外人不能審核、改設定、踢人', no(call('bob', 'answer', { uid: SID.bob, ok: true }), /沒有加入/) && no(call('eve', 'answer', { uid: SID.bob, ok: true }), /已經處理/));
ok('會長看得到申請紅點', call('amy', 'badge').app === 1 && call('amy', 'apps').list[0].cn === '角色bob');
ok('同意入會', call('amy', 'answer', { uid: SID.bob, ok: true }).ok && call('bob', 'me').guild.gid === gid && doc('guilds/' + gid).appN === 0 && no(call('amy', 'answer', { uid: SID.bob, ok: true }), /已經處理/));
ok('已有公會不能再加入', no(call('bob', 'join', { gid: call('eve', 'me').guild.gid }), /一個公會/));

/* ---- 4. 職位與權限 ---- */
const join = n => { call(n, 'join', { gid }); return call('amy', 'answer', { uid: SID[n], ok: true }); };
for (let i = 0; i < 8; i++) { user('m' + i, 10, 0, 5000); join('m' + i); }
for (const [op, d] of [['kick', { uid: SID.m1 }], ['role', { uid: SID.bob, to: 'vice' }], ['transfer', { uid: SID.bob }], ['edit', { g: { join: 'free' } }], ['notice', { text: '哈' }], ['dissolve', { name: '星辰騎士團' }], ['apps', {}], ['invite', { uid: SID.weak }], ['answer', { uid: SID.weak, ok: true }]]) ok('一般成員不能 ' + op, no(call('bob', op, d), /職位/));
ok('副會長最多 2、長老最多 4', call('amy', 'role', { uid: SID.m0, to: 'vice' }).success && call('amy', 'role', { uid: SID.m1, to: 'vice' }).success && no(call('amy', 'role', { uid: SID.m2, to: 'vice' }), /最多 2/) && [2, 3, 4, 5].every(i => call('amy', 'role', { uid: SID['m' + i], to: 'elder' }).success) && no(call('amy', 'role', { uid: SID.m6, to: 'elder' }), /最多 4/));
ok('不能直接指定會長', no(call('amy', 'role', { uid: SID.m6, to: 'leader' }), /沒有這個職位/));
ok('副會長：不能移除會長、副會長、長老，不能改設定', [['kick', { uid: SID.amy }], ['kick', { uid: SID.m1 }], ['kick', { uid: SID.m2 }]].every(x => no(call('m0', ...x), /只能移除/)) && no(call('m0', 'edit', { g: {} }), /職位/) && call('m0', 'kick', { uid: SID.m7 }).success);
ok('長老：可發公告，不能踢人', call('m2', 'notice', { text: '今天一起讀書' }).success && call('bob', 'me').guild.notice === '今天一起讀書' && no(call('m2', 'kick', { uid: SID.m6 }), /職位/));
ok('公告擋下聯絡方式', no(call('m2', 'notice', { text: '加我 line' }), /公告/));
ok('被移除的人不用冷卻', call('m7', 'join', { gid }).applied === true); call('m7', 'cancel', { gid }); ok('取消申請', doc('guilds/' + gid).appN === 0);
const mem = call('bob', 'members'); ok('成員名單不含帳號與電子郵件', mem.list.length === 9 && !/"(amy|bob|m0)"|token|@/.test(JSON.stringify(mem)), JSON.stringify(mem).slice(0, 200));

/* ---- 5. 退出、冷卻、邀請、轉讓、解散 ---- */
ok('會長不能直接退出', no(call('amy', 'leave'), /轉讓/)); ok('退出後 24 小時冷卻', call('bob', 'leave').success && no(call('bob', 'join', { gid }), /24 小時/) && call('bob', 'me').cool > now);
now += 86400001; call('amy', 'edit', { g: { join: 'invite' } }); ok('冷卻結束，但邀請制需要邀請', no(call('bob', 'join', { gid }), /邀請/)); ok('邀請後可直接加入', call('m2', 'invite', { uid: SID.bob }).success && call('bob', 'me').inv.length === 1 && call('bob', 'join', { gid }).joined);
ok('婉拒邀請', call('m2', 'invite', { uid: SID.weak }).success && call('weak', 'cancel', { gid }).success && no(call('weak', 'join', { gid }), /邀請/));
ok('轉讓會長', call('amy', 'transfer', { uid: SID.m0 }).success && call('amy', 'me').guild.role === 'member' && call('m0', 'me').guild.role === 'leader' && no(call('amy', 'edit', { g: {} }), /職位/));
ok('解散要輸入正確名稱', no(call('m0', 'dissolve', { name: '亂打' }), /不一樣/)); ok('解散：全員離開、名稱可再用、沒有冷卻', call('m0', 'dissolve', { name: '星辰騎士團' }).success && !call('bob', 'me').guild && !doc('guildNames/星辰騎士團') && create('amy', '星辰騎士團', 'tx-amy-0100').success);
ok('解散後的公會不能加入', no(call('bob', 'join', { gid }), /找不到/));

/* ---- 6. 同時操作 ---- */
const g2 = call('amy', 'me').guild.gid; for (let i = 0; i < 18; i++) { user('q' + i, 10, 0, 0); call('q' + i, 'join', { gid: g2 }); }
user('r1', 10, 0, 0); user('r2', 10, 0, 0); FS.hook = () => { call('r2', 'join', { gid: g2 }); }; const r1 = call('r1', 'join', { gid: g2 });
ok('最後一個名額兩人同時搶：只有一人成功', no(r1, /滿/) && doc('guilds/' + g2).n === 20 && FS.conflicts > 0, r1);
user('n1', 12, 30000, 0); user('n2', 12, 30000, 0); G('var __w = withLock; withLock = function (f) { return f(); }'); let o2; FS.hook = () => { o2 = create('n2', '同名公會', 'tx-n2-00001'); }; const o1 = create('n1', '同名公會', 'tx-n1-00001'); G('withLock = __w');
ok('兩人同時搶同一個名稱：一人成功、一人不扣款', o2.success && no(o1, /已經有人使用/) && coin('n1') === 30000 && coin('n2') === 0, [o1, o2]);
call('amy', 'role', { uid: SID.q1, to: 'vice' }); FS.hook = () => { call('amy', 'role', { uid: SID.q1, to: 'member' }); }; ok('踢人途中被降職：擋下', no(call('q1', 'kick', { uid: SID.q2 }), /職位/));
// 50 人在同一時間隨機加入／退出／踢人，彼此插隊
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; const names = []; for (let i = 0; i < 50; i++) { user('z' + i, 10, 0, 0); names.push('z' + i); }
const gs = [g2, call('eve', 'me').guild.gid, call('fay', 'me').guild.gid]; let depth = 0, crash = 0;
const step = () => { const n = names[Math.floor(rnd() * 50)], g = gs[Math.floor(rnd() * 3)], x = rnd(); if (depth < 3 && rnd() < .5) FS.hook = () => { depth++; step(); depth--; }; const r = x < .6 ? call(n, 'join', { gid: g }) : x < .9 ? call(n, 'leave') : call(['amy', 'eve', 'fay'][gs.indexOf(g)], 'kick', { uid: SID[n] }); if (!r.success && !/公會|小時|再試/.test(r.message)) { crash++; console.log(r.message); } if (rnd() < .1) now += 9e7; };
const cf0 = FS.conflicts; for (let i = 0; i < 1200; i++) step(); FS.hook = null;
ok('1200 次插隊操作：沒有異常錯誤，且真的發生過衝突', crash === 0 && FS.conflicts > cf0 + 20, FS.conflicts - cf0);
for (const g of gs) { const d = doc('guilds/' + g), ms = [...FS.docs.keys()].filter(k => k.startsWith('guilds/' + g + '/members/')); ok('人數與名單一致、不超過上限 ' + g, d.n === ms.length && d.n <= 20 && ms.every(k => doc('guildMemberships/' + k.split('/')[3]).gid === g), [d.n, ms.length]); }
/* ---- 7. GM 公會管理 ---- */
user('tea', 1, 0, 0, 'teacher'); const adm = (n, op, d) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: 'adminGuild', op, username: n, token: 'tok-' + n }, d)) } })), W = { reason: '測試' }, eg = call('eve', 'me').guild.gid, fg = call('fay', 'me').guild.gid;
ok('GM：玩家與教師不能使用', ['get', 'set', 'mode', 'cool'].every(o => no(adm('amy', o, W), /管理員/) && !adm('tea', o, W).success));
ok('GM：列表與成員帳號', adm('boss', 'get').list.some(g => g.gid === eg) && adm('boss', 'info', { gid: eg }).mem[0].name === 'eve');
G("sheet('log')"); const logN = () => tabs[G('SH.log')].length, l0 = logN(), ch = { name: '新名字', lv: 5, exp: 99999999, fund: 777, desc: '', notice: 'GM公告' };
ok('GM：沒有原因不能改', no(adm('boss', 'set', { gid: eg, v: ch }), /原因/) && logN() === l0);
ok('GM：修改名稱、等級、資金並留下前後紀錄', adm('boss', 'set', { gid: eg, v: ch, ...W }).success && doc('guilds/' + eg).lv === 5 && doc('guilds/' + eg).exp === 12499 && doc('guilds/' + eg).fund === 777 && !doc('guildNames/starx') && doc('guildNames/新名字').gid === eg && logN() === l0 + 1 && /starx/i.test(String(tabs[G('SH.log')].at(-1))));
ok('GM：名稱重複擋下', no(adm('boss', 'set', { gid: fg, v: ch, ...W }), /已經有人使用/));
ok('GM：停權後成員不能用、列表看不到，解除後恢復', adm('boss', 'stop', { gid: eg, on: true, ...W }).success && call('eve', 'me').off === 'stop' && no(call('eve', 'notice', { text: 'x' }), /停權/) && !call('amy', 'list').list.some(g => g.gid === eg) && adm('boss', 'stop', { gid: eg, on: false, ...W }).success && call('eve', 'me').guild.name === '新名字' && call('amy', 'list').list.some(g => g.gid === eg));
ok('GM：認證章只有 GM 能頒發與收回，會長改設定不影響', !adm('tea', 'cert', { gid: eg, on: true, ...W }).success && no(adm('boss', 'cert', { gid: eg, on: true }), /原因/) && (call('eve', 'edit', { g: { cert: true, join: 'free' } }), !call('eve', 'me').guild.cert) && adm('boss', 'cert', { gid: eg, on: true, ...W }).success && no(adm('boss', 'cert', { gid: eg, on: true, ...W }), /已經是/) && call('eve', 'edit', { g: { join: 'free' } }).success && call('eve', 'me').guild.cert === 1 && adm('boss', 'cert', { gid: eg, on: true, k: 4, ...W }).success && call('amy', 'list').list.find(g => g.gid === eg).cert === 4 && adm('boss', 'cert', { gid: eg, on: true, k: 99, ...W }).success && doc('guilds/' + eg).cert === 5 && adm('boss', 'cert', { gid: eg, on: false, ...W }).success && !call('amy', 'list').list.find(g => g.gid === eg).cert);
user('gmA', 12, 0, 0); user('gmB', 12, 0, 0); ['gmA', 'gmB'].forEach(n => { adm('boss', 'info', { gid: fg }); const d = doc('guilds/' + fg); if (d.n >= 20) adm('boss', 'kick', { gid: fg, uid: adm('boss', 'info', { gid: fg }).mem.find(m => m.role === 'member' && !/^gm/.test(m.name)).uid, ...W }); call('fay', 'edit', { g: { join: 'free' } }); call(n, 'join', { gid: fg }); });
ok('GM：不能直接移除會長，可換會長、移除成員', no(adm('boss', 'kick', { gid: fg, uid: SID.fay, ...W }), /會長/) && adm('boss', 'role', { gid: fg, uid: SID.gmA, to: 'leader', ...W }).success && call('gmA', 'me').guild.role === 'leader' && call('fay', 'me').guild.role === 'member' && adm('boss', 'kick', { gid: fg, uid: SID.gmB, ...W }).success && !call('gmB', 'me').guild);
call('fay', 'leave'); ok('GM：解除冷卻', call('fay', 'me').cool > 0 && adm('boss', 'cool', { name: 'fay' }).success && call('fay', 'me').cool === 0);
ok('GM：開放條件馬上生效', adm('boss', 'cfg', { cfg: { on: false, minJoin: 5, minCreate: 10, cost: 30000, coolH: 24 }, ...W }).success && call('fay', 'me').off === 'closed' && adm('boss', 'cfg', { cfg: { on: true, minJoin: 5, minCreate: 10, cost: 30000, coolH: 24 }, ...W }).success && !call('fay', 'me').off);
ok('GM：測試名單要是真的帳號', no(adm('boss', 'testers', { t: '沒有這人' }), /找不到/) && adm('boss', 'testers', { t: 'amy，bob' }).success && props.GUILD_TESTERS === 'amy,bob');
ok('GM：切換模式', adm('boss', 'mode', { live: false }).success && call('fay', 'me').off === 'soon' && adm('boss', 'mode', { live: true }).success && !call('fay', 'me').off);
ok('GM：強制解散', adm('boss', 'dissolve', { gid: fg, ...W }).success && !call('gmA', 'me').guild && no(adm('boss', 'set', { gid: fg, v: ch, ...W }), /解散/));
FS.down = 99; ok('資料庫中斷：回報失敗，不假裝成功', no(call('z1', 'list'), /再試/) || no(call('z1', 'me'), /再試/)); FS.down = 0; FS.tx.clear();
const st = G('guildSelfTest()'); ok('雲端自我測試全部通過且清除乾淨', st.every(s => s.startsWith('✅')) && ![...FS.docs.keys()].some(k => k.startsWith('selftest_')), [...st].join('\n'));
FS.calls = 0; call('amy', 'badge'); ok('登入時只有少量讀取', FS.calls <= 3, FS.calls); ok('鎖都有釋放', locks === 0);
const rules = fs.readFileSync(path.join(root, 'firebase', 'firestore.rules'), 'utf8'); ok('Firestore 規則沒有開放任何權限', /if false/.test(rules) && !/if (true|request)/.test(rules));
console.log(`公會後端：通過 ${pass}，失敗 ${fail}`); process.exit(fail ? 1 : 0);
