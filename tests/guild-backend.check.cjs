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
for (const f of ['星語魔法學院雲端.gs', '星語公會.gs', '星語公會魔王.gs', '星語公會養成.gs']) vm.runInContext(fs.readFileSync(path.join(root, 'GAS', f), 'utf8'), ctx, { filename: f });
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
/* ---- 8. 第二階段：捐獻、任務、商店 ---- */
{
  props.GUILD_MODE = 'live'; cache.clear(); FS.hook = null; const wb = fs.readFileSync(path.join(root, 'wordbank.js'), 'utf8'), w0 = [], s0 = [];
  wb.split('\n').forEach(l => { l = l.trim().replace(/,$/, ''); if (/^\{"id":/.test(l)) { const o = JSON.parse(l); w0.push([o.id, o.lv, +o.n || 0, o.term || '', +o.lesson || 0, o.en, o.ans, o.spell ? 1 : 0, o.s]); } else if (/^\{"stage":/.test(l)) { const s = JSON.parse(l); s0.push([s.stage, s.lv, s.words]); } });
  ctx.__wb = { at: now, w: w0, st: s0 }; G('wbRaw = function () { return __wb; }; cfgPub = function () { return {}; };');
  const day = () => new Date(now + 288e5).toISOString().slice(0, 10), wal = n => { ctx.__a = n; return JSON.parse(G('JSON.stringify(walletOf(getWallet(__a)))')); }, P = n => doc('guildPlayers/' + SID[n]) || {}, setP = (n, o) => { ctx.__p = JSON.stringify(Object.assign(P(n), o)); put('guildPlayers/' + SID[n], JSON.parse(G('JSON.stringify(gdFields(JSON.parse(__p)))'))); }, setG = (g, o) => { ctx.__p = JSON.stringify(Object.assign(doc('guilds/' + g), o)); put('guilds/' + g, JSON.parse(G('JSON.stringify(gdFields(JSON.parse(__p)))'))); };
  const rich = n => { ctx.__a = n; G("putWallet(__a, { starCoin: 50000, starGem: 500, starShard: 100, wishTicket: 0 }, Date.now() + 1, undefined)"); }, act = (n, a, d) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: a, username: n, token: 'tok-' + n }, d)) } }));
  let k = 0; const tx = () => 'p2-tx-' + String(++k).padStart(5, '0'), give = (n, item, t, x) => call(n, 'donate', Object.assign({ item, day: day(), txid: t || tx() }, x));
  user('pa', 20, 0); user('pb', 20, 0); user('pc', 20, 0); rich('pa'); rich('pb'); rich('pc'); ctx.__a = 'pa'; G("putWallet(__a, { starCoin: 90000, starGem: 500, starShard: 100 }, Date.now() + 2, undefined)");
  create('pa', '二階公會', 'tx-pa-00001'); const g = call('pa', 'me').guild.gid; call('pb', 'join', { gid: g }); const D = () => doc('guilds/' + g);
  // 捐獻
  let r = give('pa', 'coin', 'don-pa-0001'); ok('捐獻：扣款、貢獻幣、經驗、資金', r.success && r.wallet.starCoin === 59000 && wal('pa').starCoin === 59000 && P('pa').coin === 30 && D().exp === 50 && D().fund === 100, [r, P('pa'), D()]);
  ok('捐獻：重送不重複', give('pa', 'coin', 'don-pa-0001').already && wal('pa').starCoin === 59000 && P('pa').coin === 30);
  ok('捐獻：成員的今日、本週、累積貢獻', (m => m.day === 30 && m.week === 30 && m.total === 30)(call('pb', 'members').list.find(m => m.uid === SID.pa)));
  ok('捐獻：夾帶的金額不採用', give('pb', 'gem', null, { cost: 0, coin: 99999, exp: 99999 }).success && wal('pb').starGem === 450 && P('pb').coin === 150 && D().exp === 350);
  ok('捐獻：奇怪的方案、日期、交易編號擋下', no(give('pb', 'know'), /方案/) && no(give('pb', 'constructor'), /方案/) && no(give('pb', 'coin', null, { day: '2020-01-01' }), /日期/) && no(give('pb', 'coin', 'x'), /編號/));
  ok('捐獻：升級並保留多的經驗、留下紀錄', give('pa', 'coin2').success && D().lv === 2 && D().exp === 50 && call('pa', 'logs').list.some(x => /Lv\.2/.test(x.txt)) && call('pa', 'donates').list.length === 3);
  ok('捐獻：每天 3 次', give('pa', 'shard').success && no(give('pa', 'coin'), /3 次/) && wal('pa').starShard === 80 && call('pa', 'donates').used === 3);
  now += 864e5; ok('捐獻：隔天重置，成員今日貢獻歸零', call('pa', 'donates').used === 0 && call('pb', 'members').list.every(m => m.day === 0) && call('pb', 'members').list.find(m => m.uid === SID.pa).total === 210);
  G("putWallet('pc', { starCoin: 999 }, Date.now() + 1, undefined)"); call('pc', 'join', { gid: g }); ok('捐獻：餘額不足不扣款、不留 pending', no(give('pc', 'coin'), /金幣不夠/) && wal('pc').starCoin === 999 && !P('pc').pending);
  // 中斷恢復
  G('var __gf = gdFinish; gdFinish = function () { throw new Error("斷線"); }'); const c0 = wal('pa').starCoin; ok('中斷①：還沒扣款', no(give('pa', 'coin', 'don-cut-0001'), /斷線/) && wal('pa').starCoin === c0 && P('pa').pending.tx === 'don-cut-0001'); G('gdFinish = __gf');
  call('pa', 'me'); ok('中斷①：下次打開補完一次', wal('pa').starCoin === c0 - 1000 && P('pa').coin === 240 && !P('pa').pending && give('pa', 'coin', 'don-cut-0001').already && wal('pa').starCoin === c0 - 1000);
  G('var __r = gdRun, __n = 0; gdRun = function (f) { if (++__n === 2) throw new Error("斷線"); return __r(f); }'); const f0 = D().fund; ok('中斷②：扣款後斷線', no(give('pa', 'coin', 'don-cut-0002'), /斷線/) && wal('pa').starCoin === c0 - 2000 && D().fund === f0); G('gdRun = __r');
  G("(function () { var w = getWallet('pa'), x = walletOf(w); x.starCoin += 7; putWallet('pa', x, w.at + 1, w); })()"); // 中間玩家又存了一次錢包
  now += 864e5; const f1 = D().fund; call('pa', 'me'); ok('中斷②：隔天恢復不會再扣一次，也不占隔天次數', wal('pa').starCoin === c0 - 1993 && D().fund === f1 + 100 && call('pa', 'donates').used === 0 && P('pa').coin === 270, [wal('pa'), c0, P('pa')]);
  G('gdFinish = function () { throw new Error("斷線"); }'); give('pb', 'coin', 'don-cut-0003'); G('gdFinish = __gf'); G("putWallet('pb', { starCoin: 5 }, getWallet('pb').at + 1, undefined)"); const pbc = P('pb').coin;
  ok('中斷③：恢復時餘額不夠就取消，公會仍可使用', call('pb', 'me').guild && !P('pb').pending && wal('pb').starCoin === 5 && P('pb').coin === pbc); rich('pb');
  FS.lostAck = 1; const l0 = wal('pb').starCoin; ok('寫入後回應遺失：只算一次', give('pb', 'coin').success && wal('pb').starCoin === l0 - 1000 && P('pb').coin === pbc + 30);
  // 知識捐獻
  const kn = call('pb', 'know', { lv: 'elem' }), key = () => JSON.parse(P('pb').quiz.qs).map(q => q.a); ok('知識捐獻：15 題，不含答案', kn.success && kn.qs.length === 15 && !kn.qs.some(q => 'a' in q || 'id' in q), kn);
  const bad = call('pb', 'knowEnd', { quiz: kn.id, ans: key().map((a, i) => i < 9 ? a : 'x') }); ok('知識捐獻：答對 9 題不算，不占次數、考卷失效', bad.success && !bad.pass && bad.ok === 9 && call('pb', 'donates').used === 1 && (a => !a.pass && a.ok === 9)(call('pb', 'knowEnd', { quiz: kn.id, ans: [] })) && no(call('pb', 'knowEnd', { quiz: 'kn-nonexist1', ans: [] }), /找不到/));
  const k2 = call('pb', 'know', { lv: 'junior' }), a2 = key(), cb = (FS.lostAck = 1, P('pb').coin), wb0 = JSON.stringify(wal('pb')), kr = call('pb', 'knowEnd', { quiz: k2.id, ans: a2 }); ok('知識捐獻：完成，錢包不變，重交不重複', kr.pass && P('pb').coin === cb + 50 && JSON.stringify(wal('pb')) === wb0 && call('pb', 'knowEnd', { quiz: k2.id, ans: a2 }).already && P('pb').coin === cb + 50 && call('pb', 'donates').used === 2, kr);
  const k3 = call('pb', 'know', {}); { const a = key(); now += 32 * 6e4; ok('知識捐獻：超過時間不算', call('pb', 'knowEnd', { quiz: k3.id, ans: a }).late === true); }
  // 任務
  while (new Date(now + 288e5).getUTCDay() !== 3 || new Date(now + 288e5).getUTCHours() !== 12) now += 36e5; rich('pa'); rich('pb'); // 週三中午
  const fight = (n, kind, stars, x) => act(n, 'battle', Object.assign({ kind, stage: '1-1 測試', lv: 5, diff: 1, stars, turns: 5, combo: 5, txid: tx() }, x)), rep = (id, o) => ({ rep: Object.assign({ id, day: day() }, o) }), Q = (n, d) => call(n, 'quests', d), qn = (v, id) => v.daily.find(x => x.id === id), wq = (v, id) => v.weekly.find(x => x.id === id);
  let q = Q('pa'); ok('任務：一開始都沒完成，不能領', q.daily.length === 6 && q.weekly.length === 7 && no(call('pa', 'questClaim', { item: 'word', day: day() }), /還沒完成/) && no(call('pa', 'questClaim', { item: 'all', day: day() }), /沒完成/), q);
  fight('pa', 'story', 3); fight('pa', 'story', 2); fight('pa', 'isle', 3); fight('pa', 'orb', 3, { turns: 0 }); act('pa', 'readLog', { id: 'x1', n: 10, ok: 9, star: 3 }); fight('pb', 'isle', 3);
  G("sheet('rlog')"); const rl = (n, id, sc) => { ctx.__a = [n, id, sc]; G("sheet('rlog').appendRow([new Date(), __a[0], __a[1], '', __a[2], 3, 9, 10, 60, '[]', '{}'])"); }; if (!tabs[G('SH.rlog')].some(x => x[1] === 'pa')) rl('pa', 'r1', 90); rl('pa', 'r9', 30);
  q = Q('pa', rep('rep-pa-0001', { word: 25, grammar: 2, pron: 12, win: 99, isle: 99 })); ok('任務：戰鬥、閱讀讀雲端紀錄；異常、低分、別人的、夾帶的不算', P('pa').daily.win === 3 && P('pa').daily.isle === 1 && P('pa').daily.read === 1 && wq(q, 'star').mine === 3, P('pa').daily);
  q = Q('pa', rep('rep-pa-0001', { word: 25, grammar: 2, pron: 12 })); ok('任務：同一批回報不重複累加', P('pa').daily.word === 25 && wq(q, 'word').mine === 25);
  Q('pa', { rep: { id: 'rep-pa-0002', day: '2020-01-01', word: 50 } }); ok('任務：別天的回報不收', P('pa').daily.word === 25);
  Q('pb', rep('rep-pb-0001', { word: 1e9, pron: -5, grammar: 'x' })); now += 6e4; Q('pb', rep('rep-pb-0002', { word: 500 })); ok('任務：回報超過每日上限與速度會被壓低', P('pb').daily.word === 600 && !P('pb').daily.pron && !P('pb').daily.grammar, P('pb').daily);
  Q('pc', rep('rep-pc-0001', { word: 10 })); now += 6e4; Q('pc', rep('rep-pc-0002', { word: 500 })); ok('任務：一分鐘最多 30 個單字', P('pc').daily.word === 40, P('pc').daily);
  ok('紅點：可以領的任務數', call('pa', 'badge').quest === 7); const pc0 = P('pa').coin, t0 = wal('pa').wishTicket, e0 = D();
  ok('任務：六項各領一次', ['word', 'grammar', 'read', 'pron', 'win', 'isle'].every(i => call('pa', 'questClaim', { item: i, day: day() }).coin > 0 && call('pa', 'questClaim', { item: i, day: day() }).already) && P('pa').coin === pc0 + 340);
  const al = call('pa', 'questClaim', { item: 'all', day: day() }); ok('任務：全部完成獎勵只領一次', al.wallet.wishTicket === t0 + 20 && P('pa').coin === pc0 + 440 && call('pa', 'questClaim', { item: 'all', day: day() }).already && wal('pa').wishTicket === t0 + 20 && call('pa', 'badge').quest === 0 && (D().lv - e0.lv || D().exp - e0.exp === 200), al);
  // 每週任務
  q = Q('pa'); ok('每週：以有效成員鎖定目標（下限 5 人）', q.base === 5 && wq(q, 'word').goal === 250 && wq(q, 'word').n === 665, q.weekly); ok('每週：達標且有參與才能領', no(call('pa', 'weekClaim', { item: 'pron', week: q.week }), /還沒有達成/) && no(call('pb', 'weekClaim', { item: 'pron', week: q.week }), /沒有參與/) && no(call('pa', 'weekClaim', { item: 'word', week: '2020-01-06' }), /新的一週/));
  const x0 = (d => d.exp + (d.lv - 1) * 1e6)(D()), wc = ['pa', 'pb', 'pa'].map(n => call(n, 'weekClaim', { item: 'word', week: q.week })), dl = D(); ok('每週：每人一次，公會經驗只發一次', wc[0].coin === 80 && wc[1].coin === 80 && wc[2].already && doc('guilds/' + g + '/quests/' + q.week).paid.word === 1 && call('pa', 'logs').list.filter(l => /單字知識之塔/.test(l.txt)).length === 1, [wc, x0, dl]);
  call('pb', 'leave'); ok('退出後不能領、不能捐獻，貢獻幣保留', no(call('pb', 'questClaim', { item: 'word', day: day() }), /沒有加入/) && no(call('pb', 'weekClaim', { item: 'word', week: q.week }), /沒有加入/) && no(give('pb', 'coin'), /沒有加入/) && P('pb').coin > 0 && doc('guilds/' + g + '/quests/' + q.week).base === 5);
  G("putWallet('pb', { starCoin: 90000 }, getWallet('pb').at + 1, undefined)"); now += 864e5 + 1; create('pb', '第二二階', 'tx-pb-00001'); const gb = call('pb', 'me').guild.gid; setG(gb, { lv: 2 }); Q('pb', rep('rep-pb-0003', { word: 400 })); ok('換公會：同一週的同一項不能再領', (v => v.success && wq(v, 'word').n >= wq(v, 'word').goal && call('pb', 'weekClaim', { item: 'word', week: v.week }).already)(Q('pb'))); ok('換公會：加入以前的戰鬥不算進新公會', !wq(Q('pb'), 'star').mine);
  now += 7 * 864e5; q = Q('pa'); ok('下週重置', q.weekly.every(x => !x.got && (x.id === 'login' ? x.n === 1 : x.n === 0)) && q.daily.every(x => x.n === 0 && !x.got), q);
  // 商店
  const buy = (n, item, t, x) => call(n, 'buy', Object.assign({ item, txid: t || tx(), cost: call(n, 'shop').items.find(i => i.id === item)?.cost }, x)), mails = n => tabs[G('SH.mail')].filter(m => m[1] === n && /公會商店/.test(m[2])); G("sheet('mail')"); setG(g, { lv: 2, exp: 0 }); setP('pa', { coin: 20000 });
  ok('商店：公會等級不足', no(buy('pa', 'ticket'), /Lv\.3/)); setG(g, { lv: 3 }); const t1 = wal('pa'); r = buy('pa', 'ticket', 'buy-pa-0001'); ok('商店：扣貢獻幣、發星願券，重送不重複', r.wallet.wishTicket === t1.wishTicket + 10 && P('pa').coin === 19900 && buy('pa', 'ticket', 'buy-pa-0001').already && wal('pa').wishTicket === t1.wishTicket + 10 && P('pa').coin === 19900, r);
  ok('商店：每日限購 3 次，隔天恢復', buy('pa', 'ticket').success && buy('pa', 'ticket').success && no(buy('pa', 'ticket'), /限購/) && (now += 864e5, buy('pa', 'ticket').success)); ok('商店：竄改價格、沒開放、進階商品', no(buy('pa', 'gem', null, { cost: 1 }), /價格/) && no(call('pa', 'buy', { item: 'fruitx', txid: 'buy-pa-none', cost: 1 }), /沒有這個/) && no(buy('pa', 'title'), /Lv\.8/) && no(buy('pa', 'srbox'), /Lv\.8/) && no(buy('pa', 'badge'), /Lv\.7/) && no(call('pa', 'buy', { item: 'toString', txid: tx() }), /沒有這個/));
  setG(g, { lv: 8 }); buy('pa', 'srbox', 'buy-pa-box1'); buy('pa', 'srbox', 'buy-pa-box1'); buy('pa', 'ssrfrag'); const ml = mails('pa').map(m => JSON.parse(m[4])[0].k); ok('商店：卡牌寄信箱，只寄一次；每月限購', ml.length === 2 && /^card:\d?[678]$/.test(ml[0]) && /^cf:(\d?9|\d0)$/.test(ml[1]) && no(buy('pa', 'srbox'), /限購/), ml);
  const mi = mails('pa')[0][0]; ok('商店：信件可以領取', act('pa', 'claim', { ids: [mi] }).rewards[0].k === ml[0] && !act('pa', 'claim', { ids: [mi] }).success);
  ok('商店：專屬徽章永久一次，顯示在成員名單', buy('pa', 'badge').success && no(buy('pa', 'badge'), /限購/) && call('pa', 'members').list.find(m => m.uid === SID.pa).bdg === true && call('pa', 'members').list.find(m => m.uid === SID.pc).bdg === false); setP('pa', { coin: 10 }); ok('商店：貢獻幣不夠', no(buy('pa', 'coin'), /貢獻幣不夠/) && P('pa').coin === 10);
  // 測試模式
  props.GUILD_MODE = 'test'; props.GUILD_TESTERS = 'pa'; cache.clear(); create('pa', '測試二階', 'tx-pa-test1'); const tw = JSON.stringify(wal('pa')), lp = JSON.stringify(P('pa')); ok('測試模式：不扣款，資料分開', give('pa', 'coin2').success && JSON.stringify(wal('pa')) === tw && JSON.stringify(P('pa')) === lp && doc('test_guildPlayers/' + SID.pa).coin === 100); props.GUILD_MODE = 'live'; cache.clear();
  // 50 人同時捐獻，互相插隊、偶爾斷線
  const N = [], gs = [g]; setG(g, { lv: 20, exp: 0, fund: 0 }); for (let i = 0; i < 49; i++) { user('w' + i, 10, 0); rich('w' + i); call('w' + i, 'join', { gid: g }); if (call('w' + i, 'me').guild) N.push('w' + i); }
  const base = N.length, cf = FS.conflicts; let dep = 0, boom = 0; const go = () => { const n = N[Math.floor(rnd() * N.length)], x = rnd(); if (dep < 2 && rnd() < .4) FS.hook = () => { dep++; const L = G('LOCK_DEPTH'); go(); dep--; }; if (rnd() < .05) FS.lostAck = 1; const r = x < .7 ? give(n, ['coin', 'coin2', 'gem', 'shard'][Math.floor(rnd() * 4)]) : Q(n, rep('rep-' + tx(), { word: 5 })); if (!r.success && !/3 次|再試|不夠/.test(r.message)) { boom++; console.log(r.message); } };
  for (let i = 0; i < 300; i++) go(); FS.hook = null; FS.lostAck = 0; N.forEach(n => call(n, 'me'));
  const dn = [...FS.docs.keys()].filter(x => x.startsWith('guilds/' + g + '/donations/')).map(doc).filter(d => N.some(n => SID[n] === d.uid)), sum = (L, f) => L.reduce((a, x) => a + f(x), 0); let badW = 0;
  N.forEach(n => { const L = dn.filter(d => d.uid === SID[n]), w = wal(n), sp = c => sum(L.filter(d => d.cur === c), d => d.cost); if (L.length > 3 || w.starCoin !== 50000 - sp('starCoin') || w.starGem !== 500 - sp('starGem') || w.starShard !== 100 - sp('starShard') || (P(n).coin || 0) !== sum(L, d => d.coin) || P(n).pending) badW++; });
  ok(base + ' 人隨機插隊捐獻：每個人的扣款、貢獻幣、次數和公會資金全部對得上', !boom && base >= 45 && dn.length > 60 && !badW && D().fund === sum(dn, d => d.fund) && FS.conflicts > cf, [boom, base, dn.length, badW, D().fund, FS.conflicts - cf]);
  ok('每週累積：總和等於每個人的紀錄', (v => wq(v, 'word').n === sum(N, n => (P(n).daily || {}).word || 0) && wq(v, 'word').n > 0)(Q('pa')));
}
/* ---- 9. 第三階段：公會魔王 ---- */
{
  props.GUILD_MODE = 'live'; cache.clear(); FS.hook = null; FS.lostAck = 0; while (new Date(now + 288e5).getUTCDay() !== 2 || new Date(now + 288e5).getUTCHours() !== 12) now += 36e5; // 週二中午
  const fl = (n, o) => { ctx.__p = JSON.stringify(o); put(n, JSON.parse(G('JSON.stringify(gdFields(JSON.parse(__p)))'))); }, wk = () => G('gdWeek()'), wal = n => { ctx.__a = n; return JSON.parse(G('JSON.stringify(walletOf(getWallet(__a)))')); }, P = n => doc('guildPlayers/' + SID[n]) || {};
  let k = 0; const tx = () => 'p3-tx-' + String(++k).padStart(5, '0'), start = (n, x) => call(n, 'bossStart', Object.assign({ txid: tx() }, x)), end = (n, id, dmg, x) => call(n, 'bossEnd', Object.assign({ id, dmg, turns: 15, combo: 6 }, x)), fight = (n, dmg, x) => { const s = start(n); if (!s.success) return s; now += 9e4; return end(n, s.id, dmg, x); };
  user('ka', 30, 0, 60000); user('kb', 30, 0, 60000); user('kc', 30, 0, 9000); user('kd', 30, 0, 500); user('ke', 30, 0, 60000);
  G("putWallet('ka', { starCoin: 90000 }, Date.now() + 2, undefined)"); create('ka', '魔王公會', 'tx-ka-00001'); const g = call('ka', 'me').guild.gid, setG = o => fl('guilds/' + g, Object.assign(doc('guilds/' + g), o)); ['kb', 'kc', 'kd', 'ke'].forEach(n => call(n, 'join', { gid: g })); call('ka', 'role', { uid: SID.kb, to: 'vice' }); call('ka', 'role', { uid: SID.kc, to: 'elder' });
  const B = w => doc('guilds/' + g + '/bosses/' + (w || wk())), view = n => call(n, 'boss'), rk = n => call(n, 'bossRank').list;
  ok('魔王：公會 Lv.5 以下不能開啟和挑戰', !view('ka').open && no(call('ka', 'bossOpen', { diff: 0 }), /Lv\.5/) && no(start('ka'), /Lv\.5/)); setG({ lv: 5, exp: 0 });
  let v = view('ka'); ok('魔王：還沒選難度，五種難度的數值', v.open && v.b === null && v.can && v.diffs.map(d => [d.hp, d.atk, d.pw].join()).join('|') === '5000000,3000,3000|15000000,6000,8000|50000000,10000,18000|150000000,18000,30000|500000000,30000,50000' && no(start('ka'), /還沒有選擇/), v);
  ok('魔王：長老和一般成員不能開啟', no(call('kc', 'bossOpen', { diff: 0 }), /職位/) && no(call('ke', 'bossOpen', { diff: 0 }), /職位/) && !view('kc').can); ok('魔王：奇怪的難度擋下', no(call('ka', 'bossOpen', { diff: 9 }), /難度/) && no(call('ka', 'bossOpen', { diff: '__proto__' }), /難度/));
  ok('魔王：還沒有人挑戰以前可以換難度', call('kb', 'bossOpen', { diff: 4, hp: 1 }).success && B().hp === 5e8 && call('ka', 'bossOpen', { diff: 1 }).success && B().hp === 15e6 && B().st === 'on');
  let q = call('ka', 'quests'); ok('任務：有魔王可以打時改成公會魔王，每週任務目標不超過魔王血量', q.daily[5].name === '公會魔王' && q.weekly.length === 8 && q.weekly.find(x => x.id === 'boss').goal === Math.min(15e6, 1e7 * q.base / 20), q);
  ok('任務：戰力不夠的人仍用星座關卡', call('kd', 'quests').daily[5].name === '通關星座關卡' && no(start('kd'), /戰力要 8000/));
  SAVES.kd['zodiac_cg_prog_kd'] = SAVES.ka['zodiac_cg_prog_ka']; ok('魔王：剛提升的戰力馬上算', start('kd').success);
  // 開始
  let s = start('ka', { txid: 'boss-ka-0001' }); ok('魔王：開始後鎖定難度、扣一次', s.success && s.hp === 15e6 && s.turns === 15 && s.left === 2 && s.boss.atk === 6000 && !!s.boss.sk && no(call('ka', 'bossOpen', { diff: 0 }), /不能再換/), s);
  ok('魔王：開始重送是同一場、不多扣', start('ka', { txid: 'boss-ka-0001' }).id === s.id && view('ka').left === 2); ok('魔王：同一人不能同時開兩場', no(start('ka'), /還沒有結算/) && view('ka').left === 2);
  ok('魔王：別人的編號不能用', no(end('kb', s.id, 100), /找不到這場/)); now += 9e4;
  let r = end('ka', s.id, 1000000, { gold: 9e9, hp: 0, coin: 9e9 }); const c1 = wal('ka').starCoin; ok('魔王：結算扣共同血量、發參與獎勵', r.dmg === 1e6 && r.hp === 14e6 && B().hp === 14e6 && P('ka').coin === 50 && c1 === 62000 && r.wallet.starCoin === c1, [r, c1]);
  ok('魔王：同一場重送不重複', end('ka', s.id, 9e6).already && B().hp === 14e6 && P('ka').coin === 50 && wal('ka').starCoin === c1 && doc('guilds/' + g + '/bosses/' + wk() + '/who/' + SID.ka).n === 1); ok('魔王：結算後同一筆開始不能再用', no(start('ka', { txid: 'boss-ka-0001' }), /已經結算/));
  ok('任務：公會魔王 1 次可以領', call('ka', 'badge').quest >= 1 && call('ka', 'questClaim', { item: 'isle', day: G('gdDay()') }).coin === 60 && call('ka', 'quests').weekly.find(x => x.id === 'boss').mine === 1e6);
  // 不可信的傷害
  r = fight('kc', 9e12); ok('魔王：傷害超過戰力上限只算到上限，留下可疑紀錄', r.dmg === 9000 * 40 * 15 && /超過上限/.test([...FS.docs.keys()].filter(x => x.includes('/records/')).map(doc).find(d => d.uid === SID.kc).flag), r);
  let h = B().hp; s = start('kc'); now += 3e3; r = end('kc', s.id, 5e5); ok('魔王：3 秒打完 15 回合不採計、沒有獎勵', r.dmg === 0 && /時間/.test(r.void) && B().hp === h && P('kc').coin === 50); r = fight('kc', 5e5, { turns: 99 }); ok('魔王：回合數超過上限不採計', r.dmg === 0 && B().hp === h && no(start('kc'), /3 次/));
  s = start('kb'); now += 9e4; r = end('kb', s.id, 0, { turns: 1 }); ok('魔王：沒有造成傷害就沒有參與獎勵', r.dmg === 0 && !P('kb').coin && view('kb').left === 2); r = fight('kb', -999); ok('魔王：負數傷害不會補血', r.dmg === 0 && B().hp === h);
  // 中斷
  s = start('ke'); now += 9e4; FS.lostAck = 1; r = end('ke', s.id, 1e5); ok('魔王：結算寫入後回應遺失，只算一次', r.success && B().hp === h - 1e5 && P('ke').coin === 50 && wal('ke').starCoin === 2000); h = B().hp;
  s = start('ke'); now += 9e4; G('var __gf = gdFinish; gdFinish = function () { throw new Error("斷線"); }'); ok('魔王：發獎前斷線', no(end('ke', s.id, 1e5), /斷線/) && B().hp === h - 1e5 && wal('ke').starCoin === 2000); G('gdFinish = __gf'); r = end('ke', s.id, 1e5); ok('魔王：重送時補發一次，血量不再扣', r.already && r.dmg === 1e5 && B().hp === h - 1e5 && P('ke').coin === 100 && wal('ke').starCoin === 4000 && !P('ke').pending, r);
  s = start('ke'); ok('魔王：放棄後次數不還，今天用完', no(start('ke'), /還沒有結算|3 次/) && view('ke').left === 0); now += 864e5; const s2 = start('ke', { drop: true }); ok('魔王：放棄上一場可以重新開始，舊的不能再交', s2.success && no(end('ke', s.id, 5), /找不到這場/) && s2.left === 2);
  // 先被別人擊敗
  fl('guilds/' + g + '/bosses/' + wk(), Object.assign(B(), { hp: 300000 })); const sb = start('kb'); now += 9e4; const kill = fight('ka', 4e5); ok('魔王：血量不會變負數，溢出的傷害不算', kill.kill && kill.dmg === 3e5 && B().hp === 0 && B().st === 'dead' && call('ka', 'logs').list.some(x => /最後一擊/.test(x.txt)), kill);
  r = end('kb', sb.id, 5e5); ok('魔王：已開始但魔王先被擊敗：傷害不算，仍有參與獎勵', r.success && r.dmg === 0 && r.late && r.gold === 2000 && B().hp === 0 && P('kb').coin === 50, r); ok('魔王：擊敗後不能再挑戰', no(start('ka'), /已經被擊敗/)); ok('任務：魔王已擊敗，沒打過的人改用星座關卡', (now += 864e5, call('ka', 'quests').daily[5].name === '通關星座關卡'));
  // 擊敗獎勵
  const mine = doc('guilds/' + g + '/bosses/' + wk() + '/who/' + SID.ka).dmg, w1 = wal('ka'), p1 = P('ka').coin, sh = mine / 15e6 * 1.5; ok('獎勵：有參與的成員看得到紅點', call('ka', 'badge').boss === 1 && call('ka', 'me').boss === 1 && view('ka').due.length === 1); r = call('ka', 'bossClaim', { week: wk() }); const w2 = wal('ka');
  ok('獎勵：擊敗獎勵與傷害占比獎勵', w2.starCoin - w1.starCoin === 10000 + Math.floor(20000 * sh) && w2.starGem - w1.starGem === 100 && w2.wishTicket - w1.wishTicket === 50 && w2.starShard - w1.starShard === 20 && P('ka').coin - p1 === 300 + Math.floor(500 * sh) && r.coin === P('ka').coin - p1, [w1, w2, r]);
  ok('獎勵：不能重複領', call('ka', 'bossClaim', { week: wk() }).already && JSON.stringify(wal('ka')) === JSON.stringify(w2) && call('ka', 'badge').boss === 0); user('kf', 30, 0, 60000); call('kf', 'join', { gid: g }); ok('獎勵：沒參與的人不能領', no(call('kf', 'bossClaim', { week: wk() }), /沒有參與/) && call('kf', 'badge').boss === 0);
  ok('獎勵：最後一擊沒有獨占，每位參與者都能領', call('kb', 'bossClaim', { week: wk() }).wallet.starGem === 100); call('kc', 'leave'); ok('獎勵：離開公會的人不能領', no(call('kc', 'bossClaim', { week: wk() }), /沒有加入/));
  v = view('kb'); ok('排行：公會內依有效傷害排序，合計等於血量', v.list[0].uid === SID.kc && v.list.every((x, i) => !i || v.list[i - 1].dmg >= x.dmg) && !/"k[a-f]"/.test(JSON.stringify(v)), v.list); ok('排行：跨公會本週傷害', rk('ka').length === 1 && rk('ka')[0].dmg === 15e6 && rk('ka')[0].kill && rk('ka')[0].name === '魔王公會');
  // 換週
  const lw = wk(), el = v.info.el; now += 7 * 864e5 - 864e5; cache.clear(); v = view('ke'); ok('換週：換屬性、要重新選、排行重置，上週獎勵還能領', v.week !== lw && v.info.el !== el && v.b === null && v.left === 3 && v.due.length === 1 && v.due[0].week === lw && rk('ka').length === 0 && call('ke', 'bossClaim', { week: lw }).success, v);
  call('ka', 'bossOpen', { diff: 0 }); while (new Date(now + 288e5).getUTCDay() !== 0 || new Date(now + 288e5).getUTCHours() !== 23) now += 36e5; const x1 = start('ka'), x2 = start('kb'), ow = wk(); now += 36e5 - 6e4; r = end('ka', x1.id, 1e5); call('ka', 'bossOpen', { diff: 0 }); ok('跨週：剛好過午夜的挑戰算在上週，不會打到新的魔王', wk() !== ow && r.dmg === 1e5 && B(ow).hp === 49e5 && B().hp === 5e6, r); now += 6e5; r = end('kb', x2.id, 1e5); ok('跨週：超過一小時不採計', r.dmg === 0 && /新的一週/.test(r.void) && B(ow).hp === 49e5); now += 14 * 864e5; ok('獎勵：太久以前的不能領', no(call('kd', 'bossClaim', { week: lw }), /過期/));
  // 離開後交卷、解散
  cache.clear(); call('ka', 'bossOpen', { diff: 0 }); s = start('ke'); call('ke', 'leave'); now += 9e4; ok('離開公會後不能結算', no(end('ke', s.id, 1e5), /沒有加入/) && B().hp === 5e6);
  // GM
  const adm = (n, d) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: 'adminGuild', username: n, token: 'tok-' + n }, d)) } })); const cfg = adm('boss', { op: 'get' }).boss; ok('GM：讀得到魔王數值，玩家不行', cfg.diff.length === 5 && cfg.cd.water === 4 && adm('ka', { op: 'get' }).success === false && adm('ka', { op: 'bossCfg', reason: 'x', cfg }).success === false);
  cfg.diff[0].hp = 8000000; cfg.diff[1].hp = -5; cfg.cd.fire = 99; cfg.tries = 2; ok('GM：修改後對下次開啟的魔王生效，已開啟的不變', !adm('boss', { op: 'bossCfg', cfg }).success && adm('boss', { op: 'bossCfg', cfg, reason: '調整' }).success && B().hp === 5e6 && (v = view('ka')).diffs[0].hp === 8e6 && v.diffs[1].hp === 1000 && v.tries === 2 && call('ka', 'bossOpen', { diff: 1 }).success === false); ok('GM：看得到這週的戰鬥紀錄', Array.isArray(adm('boss', { op: 'info', gid: g }).boss.recs)); FS.docs.delete('guildConfig/boss'); cache.clear();
  // 50 人同時挑戰
  setG({ lv: 20 }); const N = []; for (let i = 0; i < 48; i++) { user('v' + i, 10, 0, 30000); call('v' + i, 'join', { gid: g }); if (call('v' + i, 'me').guild) N.push('v' + i); } now += 7 * 864e5; cache.clear(); call('ka', 'bossOpen', { diff: 2 }); fl('guilds/' + g + '/bosses/' + wk(), Object.assign(B(), { hp: 2e7, hp0: 2e7 }));
  const bt = {}, cf = FS.conflicts; let dep = 0, boom = 0, neg = 0; const go = () => { const n = N[Math.floor(rnd() * N.length)]; if (dep < 2 && rnd() < .4) FS.hook = () => { dep++; go(); dep--; }; if (rnd() < .05) FS.lostAck = 1; let r; if (!bt[n]) { r = start(n); if (r.success) bt[n] = r.id; } else { const id = bt[n]; r = end(n, id, Math.floor(rnd() * 9e5)); if (r.success) { if (rnd() < .3) end(n, id, 9e5); delete bt[n]; } } now += 5e3; if (B().hp < 0) neg++; if (!r.success && !/3 次|再試|擊敗|還沒有結算|找不到/.test(r.message)) { boom++; console.log(r.message); } };
  now += 9e4; for (let i = 0; i < 420; i++) go(); FS.hook = null; FS.lostAck = 0; N.forEach(n => { if (bt[n]) { now += 1e4; end(n, bt[n], 5e5); } call(n, 'me'); });
  const D = B(), who = [...FS.docs.keys()].filter(x => x.startsWith('guilds/' + g + '/bosses/' + wk() + '/who/')).map(x => [x.split('/').pop(), doc(x)]), rec = [...FS.docs.keys()].filter(x => x.startsWith('guilds/' + g + '/bosses/' + wk() + '/records/')).map(doc), sum = (L, f) => L.reduce((a, x) => a + f(x), 0); let badN = 0; N.forEach(n => { const w = (who.find(x => x[0] === SID[n]) || [0, { n: 0, dmg: 0 }])[1]; if (w.n > 3 || wal(n).starCoin !== w.n * 2000 || (P(n).coin || 0) !== w.n * 50 || P(n).pending) { badN++; } });
  ok(N.length + ' 人隨機插隊挑戰：血量、每人傷害、紀錄、金幣、貢獻幣全部對得上', N.length >= 40 && !boom && !neg && !badN && rec.length > 60 && D.hp0 - D.hp === sum(who, x => x[1].dmg) && D.hp0 - D.hp === sum(rec, x => x.dmg) && D.hp === 0 && D.st === 'dead' && rec.filter(x => x.dmg).length > 10 && FS.conflicts > cf && rk('ka')[0].dmg === 2e7, [N.length, boom, neg, badN, rec.length, D.hp, D.hp0 - sum(who, x => x[1].dmg), FS.conflicts - cf]);
  ok('每週任務：魔王傷害合計等於每個人的紀錄', call('ka', 'quests').weekly.find(x => x.id === 'boss').n === 2e7); call('ka', 'dissolve', { name: '魔王公會' }); ok('解散後從魔王排行移除', !doc('guildBossRank/' + g));
}
/* ---- 10. 第四階段：守護獸、研究、寶箱、稱號 ---- */
{
  props.GUILD_MODE = 'live'; cache.clear(); FS.hook = null; FS.lostAck = 0; while (new Date(now + 288e5).getUTCDay() !== 2 || new Date(now + 288e5).getUTCHours() !== 10) now += 36e5; // 週二上午
  const fl = (n, o) => { ctx.__p = JSON.stringify(o); put(n, JSON.parse(G('JSON.stringify(gdFields(JSON.parse(__p)))'))); }, day = () => G('gdDay()'), wk = () => G('gdWeek()'), wal = n => { ctx.__a = n; return JSON.parse(G('JSON.stringify(walletOf(getWallet(__a)))')); }, P = n => doc('guildPlayers/' + SID[n]) || {}, setP = (n, o) => fl('guildPlayers/' + SID[n], Object.assign(P(n), o));
  let k = 0; const tx = () => 'p4-tx-' + String(++k).padStart(5, '0'), feed = (n, x) => call(n, 'feed', Object.assign({ txid: tx(), item: 'fruit' }, x)), rep = (id, o) => ({ rep: Object.assign({ id, day: day() }, o) }), act = (n, a, d) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: a, username: n, token: 'tok-' + n }, d)) } }));
  ['la', 'lb', 'lc', 'ld'].forEach(n => user(n, 30, 0, 60000)); G("putWallet('la', { starCoin: 90000 }, Date.now() + 2, undefined)"); create('la', '養成公會', 'tx-la-00001'); const g = call('la', 'me').guild.gid, D = () => doc('guilds/' + g), setG = o => fl('guilds/' + g, Object.assign(D(), o)), pet = () => doc('guilds/' + g + '/pets/main'), raise = n => (doc('guilds/' + g + '/pets/main/who/' + SID[n]) || {}).exp || 0;
  ['lb', 'lc', 'ld'].forEach(n => call(n, 'join', { gid: g })); call('la', 'role', { uid: SID.lb, to: 'vice' }); call('la', 'role', { uid: SID.lc, to: 'elder' });
  // 守護獸
  setP('la', { fruit: 5, coin: 9000 }); ok('守護獸：公會 Lv.4 以下不開放', call('la', 'pet').open === false && no(feed('la'), /Lv\.4/) && P('la').fruit === 5); setG({ lv: 4, exp: 0 });
  let v = call('la', 'pet'); ok('守護獸：從星辰之卵 Lv.1 開始', v.open && v.lv === 1 && v.next === 150 && v.name === '星辰之卵' && v.evo.lv === 10 && v.fruit === 5, v);
  let r = feed('la', { txid: 'feed-la-0001', n: 3 }); ok('守護獸：餵 3 顆升到 Lv.2，重送不重複', r.exp === 150 && feed('la', { txid: 'feed-la-0001', n: 3 }).already && pet().lv === 2 && pet().exp === 0 && P('la').fruit === 2 && P('la').ts.fd === 3 && D().pet === 2 && raise('la') === 150, pet());
  FS.lostAck = 1; ok('守護獸：餵食寫入後回應遺失，只算一次', feed('la').success && P('la').fruit === 1 && pet().exp === 50); ok('守護獸：果實不夠、奇怪的數量', no(feed('la', { n: 5 }), /不夠/) && feed('la', { n: -9 }).exp === 50 && P('la').fruit === 0 && no(feed('lb'), /不夠/));
  let e0 = pet().all; call('lb', 'sync', rep('p4-rep-0001', { word: 25, grammar: 2 })); ok('守護獸：學習經驗（25 個單字算 20、文法 2 次 40），重送不重複', pet().all === e0 + 60 && raise('lb') === 60 && (call('lb', 'sync', rep('p4-rep-0001', { word: 25, grammar: 2 })), pet().all === e0 + 60), [pet(), e0]);
  G("sheet('tx')"); const quiz = (unit, sc) => { ctx.__a = ['lb', unit + ' ' + sc + '分 ' + (sc >= 80 ? 'A' : 'C')]; G("txAdd(__a[0], 'course', __a[1], 1, 0, '', '', 'q' + Math.random(), { success: true })"); }; quiz('b1-1', 90); quiz('b1-1', 100); quiz('b1-2', 70); call('lb', 'sync'); ok('守護獸：小測驗及格才算，同一單元一天一次', pet().all === e0 + 90, pet().all - e0);
  now += 36e5; call('lb', 'sync', rep('p4-rep-0002', { word: 600, grammar: 30, quiz: 99 })); ok('守護獸：學習來源每人每天 200', P('lb').daily.pl === 200 && raise('lb') === 200 && pet().all === e0 + 200 && !(P('lb').daily.quiz > 1));
  e0 = pet().all; r = call('lb', 'questClaim', { item: 'word', day: day() }); ok('守護獸：完成公會任務 +100，重領不加', r.coin === 50 && call('lb', 'questClaim', { item: 'word', day: day() }).already && pet().all === e0 + 100 && P('lb').ts.q === 1 && P('lb').ts.l === 1, [r, pet().all - e0]);
  fl('guilds/' + g + '/pets/main', { lv: 9, exp: 540, all: 5000 }); setP('la', { fruit: 50 }); feed('la'); ok('守護獸：Lv.10 進化並寫進公會紀錄', pet().lv === 10 && pet().exp === 40 && call('la', 'logs').list.some(x => /進化成「星光幼龍」/.test(x.txt)) && call('la', 'pet').name === '星光幼龍');
  ok('守護獸：同種加成取最高、不累加', [1, 10, 49, 50, 79, 80, 100].map(l => JSON.stringify(G('gdPetBonus(' + l + ')'))).join() === '{},{"xp":2},{"xp":2,"gold":3,"atk":2,"hp":3},{"xp":5,"gold":3,"atk":2,"hp":3},{"xp":5,"gold":3,"atk":2,"hp":3,"drop":5},{"xp":5,"gold":3,"atk":5,"hp":5,"drop":5},{"xp":10,"gold":10,"atk":5,"hp":5,"drop":5}');
  fl('guilds/' + g + '/pets/main', { lv: 99, exp: 5049, all: 250000 }); feed('la'); const fr = P('la').fruit; ok('守護獸：滿級後不能再餵，不扣果實', pet().lv === 100 && pet().exp === 0 && no(feed('la'), /滿級/) && P('la').fruit === fr && call('la', 'pet').next === 0);
  v = call('ld', 'pet'); ok('守護獸：今天的餵食紀錄與養成排行，沒有帳號', v.feeds.length >= 4 && v.rank[0].exp >= v.rank[1].exp && !/"l[a-d]"/.test(JSON.stringify(v)), v.rank); now += 864e5; ok('守護獸：隔天餵食紀錄清空、等級不退', call('ld', 'pet').feeds.length === 0 && pet().lv === 100);
  // 商店
  const buy = (n, item) => { const s = call(n, 'shop').items.find(i => i.id === item); return call(n, 'buy', { item, txid: tx(), cost: s.cost }); }; setG({ lv: 3 }); ok('商店：星光果實要公會 Lv.4', no(buy('la', 'fruit'), /Lv\.4/)); setG({ lv: 8, exp: 0 }); const c0 = P('la').coin, f0 = P('la').fruit;
  ok('商店：星光果實每天 5 顆', [1, 2, 3, 4, 5].every(() => buy('la', 'fruit').success) && no(buy('la', 'fruit'), /限購/) && P('la').fruit === f0 + 5 && P('la').coin === c0 - 400);
  // 研究
  const up = (n, item, to) => call(n, 'resUp', { item, to }); setG({ lv: 5, fund: 1400 }); ok('研究：公會 Lv.6 開放', !call('la', 'research').open && no(up('la', 'atk', 1), /Lv\.6/)); setG({ lv: 6 });
  ok('研究：只有會長和副會長能升級', no(up('lc', 'atk', 1), /職位/) && no(up('ld', 'atk', 1), /職位/) && !call('lc', 'research').can && D().fund === 1400); ok('研究：費用 500 × 下一級，重送不重複扣', up('la', 'atk', 1).lv === 1 && up('la', 'atk', 1).already && D().fund === 900 && D().rs.atk === 1);
  ok('研究：不能跳級、資金不夠、奇怪的項目', no(up('lb', 'atk', 3), /重新打開/) && no(up('lb', 'atk', 2), /資金不夠/) && no(up('lb', '__proto__', 1), /沒有這項/) && no(up('lb', 'atk', 21), /最高/) && no(up('lb', 'atk', -1), /最高/) && D().fund === 900); FS.lostAck = 1; ok('研究：寫入後回應遺失，只扣一次', up('lb', 'gold', 1).success && D().fund === 400 && D().rs.gold === 1);
  let dep = 0; setG({ fund: 1000 }); FS.hook = () => { if (!dep++) up('lb', 'atk', 2); }; r = up('la', 'atk', 2); ok('研究：兩人同時升同一級，只扣一次資金', r.success && D().rs.atk === 2 && D().fund === 0, [r, D()]); FS.hook = null;
  setG({ rs: { atk: 20, hp: 20, rec: 20, xp: 20, gold: 20, drop: 20 }, fund: 0 }); v = call('la', 'me').bonus; ok('加成：守護獸＋研究相加，攻擊生命回復最高 20%', JSON.stringify(v) === '{"atk":15,"hp":15,"rec":10,"xp":30,"gold":30,"coin":20,"drop":15}' && call('ld', 'badge').bonus.atk === 15 && no(up('la', 'atk', 20), /./) === false, v);
  G('GD_RES[0].per = 5'); ok('加成：超過上限只算 20%', call('la', 'me').bonus.atk === 20); G('GD_RES[0].per = 0.5'); cache.clear(); ok('加成：雲端發的學習金幣 +20%，沒有公會的人沒有', G("ttBonus('la', ['quizCoin', 'lcoin'])") === .2 && G("ttBonus('la', ['quizCoin'])") === 0 && G("ttBonus('boss', ['lcoin'])") === 0); setG({ rs: {} });
  // 寶箱
  now += 7 * 864e5; while (new Date(now + 288e5).getUTCDay() !== 3) now += 864e5; const box = (n, item, w) => call(n, 'chest', { item, week: w || wk() }), T = n => call(n, 'treasure'), who = n => 'guilds/' + g + '/quests/' + wk() + '/who/' + SID[n], setA = (n, a) => fl(who(n), Object.assign(doc(who(n)) || { cn: n }, { act: a, av: { x: a } }));
  v = T('la'); ok('寶箱：登入 +10，目標依有效成員調整', v.mine === 10 && v.base === 5 && v.list.map(x => x.goal).join() === '125,375,750,1250,2500' && v.list.every(x => !x.got), v); G("putWallet('la', { starCoin: 90000 }, getWallet('la').at + 1, undefined)"); call('la', 'donate', { item: 'coin', day: day(), txid: tx() }); call('la', 'sync', rep('p4-rep-0003', { word: 25, grammar: 2 })); v = T('la'); ok('寶箱：完成任務 +10、捐獻 +5，同一天重算不重複', v.mine === 35 && T('la').mine === 35 && v.total === 35, v);
  setA('lb', 99); setA('lc', 100); ok('寶箱：全公會還沒達標不能領', no(box('lc', 'ch2'), /還沒有達到/)); ok('寶箱：個人活躍值不到 100 不能領', no(box('lb', 'ch1'), /要 100/) && call('lb', 'badge').chest === 0); cache.clear(); ok('寶箱：紅點', call('lc', 'badge').chest === 1);
  const w0 = wal('lc'); r = box('lc', 'ch1'); const w1 = wal('lc'); ok('寶箱：每人每週一次，獎勵正確', w1.starCoin === w0.starCoin + 1000 && w1.wishTicket === w0.wishTicket + 5 && box('lc', 'ch1').already && JSON.stringify(wal('lc')) === JSON.stringify(w1) && T('lc').list[0].got && call('lc', 'badge').chest === 0, [r, w0, w1]);
  setA('la', 3000); const cc = P('lc').coin || 0, w2 = wal('lc'); ['ch2', 'ch3', 'ch4', 'ch5'].forEach(i => box('lc', i)); const w3 = wal('lc'); ok('寶箱：五種合計', w3.starCoin - w2.starCoin === 3000 && w3.wishTicket - w2.wishTicket === 80 && w3.starGem - w2.starGem === 180 && w3.starShard - w2.starShard === 10 && P('lc').coin === cc + 200, [w2, w3]);
  ok('寶箱：紀錄每種只記第一次', (box('la', 'ch1'), call('la', 'logs').list.filter(x => /青銅寶箱/.test(x.txt)).length === 1)); ok('寶箱：奇怪的週次與項目', no(box('la', 'ch2', '2020-01-06'), /過期/) && no(box('la', 'ch9'), /沒有這個/));
  call('lc', 'leave'); now += 864e5 + 1; call('lc', 'join', { gid: g }); ok('寶箱：退出再加入不能重複領', box('lc', 'ch1').already === true);
  setA('lb', 500); const lw = wk(); now += 7 * 864e5; cache.clear(); v = T('lb'); ok('寶箱：下週重置，上週沒領的還能領一次', v.total === 10 && v.list.every(x => !x.got) && v.due.length === 5 && box('lb', 'ch1', lw).success && box('lb', 'ch1', lw).already && T('lb').due.length === 4 && !T('lb').list[0].got, v);
  // 稱號
  const own = n => tabs[G('SH.pt')].filter(x => x[0] === n).map(x => x[1]), ml = n => tabs[G('SH.mail')].filter(m => m[1] === n && /公會稱號/.test(m[2])); call('ld', 'me'); call('ld', 'me');
  ok('稱號：首次加入得到公會新星，只發一次、寄一封信', own('ld').filter(x => x === 'gd_new').length === 1 && ml('ld').length === 1 && /公會新星/.test(ml('ld')[0][2]) && act('ld', 'titleInfo').own.some(x => x.id === 'gd_new') && act('ld', 'titleEquip', { id: 'gd_new' }).success, own('ld'));
  setP('ld', { total: 999, ts: { q: 9, l: 99, fd: 49, bc: 29, bk: 19 } }); call('ld', 'me'); ok('稱號：差一次不會發', own('ld').join() === 'gd_new'); setP('ld', { total: 1000, ts: { q: 10, l: 100, fd: 50, bc: 30, bk: 20 } }); r = call('ld', 'me'); ok('稱號：達標後一次發齊', ['gd_star', 'gd_don', 'gd_know', 'gd_feed', 'gd_guard', 'gd_conq'].every(i => own('ld').includes(i)) && r.titles.length === 6 && own('ld').length === 7, own('ld'));
  ok('稱號：守護獸稱號要自己養過', !own('ld').includes('gd_pact')); setP('ld', { fruit: 1 }); fl('guilds/' + g + '/pets/main', { lv: 50, exp: 0, all: 9 }); feed('ld'); call('ld', 'me'); ok('稱號：龍之契約者', own('ld').includes('gd_pact') && !own('ld').includes('gd_ever'));
  fl('guilds/' + g + '/pets/main', { lv: 100, exp: 0, all: 9 }); fl('guilds/' + g + '/pets/main/who/' + SID.ld, { cn: 'x', exp: 5000 }); fl('guilds/' + g + '/members/' + SID.ld, Object.assign(doc('guilds/' + g + '/members/' + SID.ld), { total: 10 })); setG({ rs: { hp: 10 } }); setP('ld', { total: 50000 }); call('ld', 'me'); ok('稱號：研究者、傳說英雄、永恆星龍使；公會之王還不能取得', ['gd_res', 'gd_hero', 'gd_ever'].every(i => own('ld').includes(i)) && !own('ld').includes('gd_king'));
  setG({ lv: 8 }); setP('ld', { coin: 5000 }); r = buy('ld', 'title'); call('ld', 'me'); ok('稱號：商店兌換永久一次', r.success && P('ld').coin === 0 && own('ld').includes('gd_legend') && no(buy('ld', 'title'), /限購/)); ok('稱號：信件數和稱號數相同', ml('ld').length === own('ld').length && new Set(own('ld')).size === own('ld').length);
  setP('lb', { ts: { q: 10 } }); G('var __tg = ttGive; ttGive = function () { throw new Error("壞掉"); }'); ok('稱號：發放失敗不影響打開公會', call('lb', 'me').guild && !own('lb').includes('gd_star')); G('ttGive = __tg'); call('lb', 'me'); ok('稱號：下次補發', own('lb').includes('gd_star')); const tn = G("ttDefs()"), nm = Object.values(tn).map(x => x.name); ok('稱號：名稱沒有和舊稱號重複', new Set(nm).size === nm.length, nm.filter((x, i) => nm.indexOf(x) !== i));
  // 魔王接上守護獸與稱號
  setG({ lv: 5, rs: {} }); fl('guilds/' + g + '/pets/main', { lv: 1, exp: 0, all: 0 }); call('la', 'bossOpen', { diff: 0 }); const bp = 'guilds/' + g + '/bosses/' + wk(); fl(bp, Object.assign(doc(bp), { hp: 1000 })); const b1 = P('la').ts.bc || 0, s = call('la', 'bossStart', { txid: tx() }); now += 9e4; r = call('la', 'bossEnd', { id: s.id, dmg: 5000, turns: 10, combo: 5 }); call('la', 'bossEnd', { id: s.id, dmg: 5000, turns: 10, combo: 5 }); ok('魔王：擊敗時守護獸 +500 一次，記一次挑戰', r.kill && pet().all === 500 && P('la').ts.bc === b1 + 1, [r, pet()]); call('la', 'bossClaim', { week: wk() }); call('la', 'bossClaim', { week: wk() }); ok('魔王：討伐次數領獎時記一次', P('la').ts.bk === 1);
  // 測試模式
  props.GUILD_MODE = 'test'; props.GUILD_TESTERS = 'la'; cache.clear(); create('la', '測試四階', 'tx-la-test1'); const tg = call('la', 'me').guild.gid; fl('test_guilds/' + tg, Object.assign(doc('test_guilds/' + tg), { lv: 8, pet: 100 })); const o0 = own('la').length, m0 = ml('la').length, ww = JSON.stringify(wal('la')); v = call('la', 'me').bonus; ok('測試模式：只套用戰鬥加成，不發稱號、不動錢包', v.atk === 5 && v.xp === 0 && v.gold === 0 && v.drop === 0 && own('la').length === o0 && ml('la').length === m0 && JSON.stringify(wal('la')) === ww && G("ttBonus('la', ['lcoin'])") === 0, v); props.GUILD_MODE = 'live'; cache.clear();
  // 多人同時餵食、學習、升級研究
  setG({ lv: 20, exp: 0, fund: 200000, rs: {} }); fl('guilds/' + g + '/pets/main', { lv: 1, exp: 0, all: 0 }); [...FS.docs.keys()].filter(x => x.startsWith('guilds/' + g + '/pets/main/')).forEach(x => FS.docs.delete(x)); const N = ['la', 'lb', 'lc', 'ld']; for (let i = 0; i < 40; i++) { user('y' + i, 10, 0); call('y' + i, 'join', { gid: g }); if (call('y' + i, 'me').guild) N.push('y' + i); } N.forEach(n => setP(n, { fruit: 20 })); now += 864e5; const F0 = D().fund, cf = FS.conflicts; dep = 0; let boom = 0;
  const go = () => { const n = N[Math.floor(rnd() * N.length)], x = rnd(); if (dep < 2 && rnd() < .4) FS.hook = () => { dep++; go(); dep--; }; if (rnd() < .05) FS.lostAck = 1; const r = x < .5 ? feed(n, { n: 1 + Math.floor(rnd() * 3) }) : x < .85 ? call(n, 'sync', rep(tx(), { word: 30 })) : (i => up(['la', 'lb'][Math.floor(rnd() * 2)], i, ((D().rs || {})[i] || 0) + 1))(['atk', 'hp', 'xp'][Math.floor(rnd() * 3)]); if (!r.success && !/不夠|重新打開|再試|最高/.test(r.message)) { boom++; console.log(r); } };
  for (let i = 0; i < 350; i++) go(); FS.hook = null; FS.lostAck = 0; const L = [...FS.docs.keys()].filter(x => x.startsWith('guilds/' + g + '/pets/main/who/')).map(doc), fd = [...FS.docs.keys()].filter(x => x.startsWith('guilds/' + g + '/pets/main/feeds/')).map(doc), sum = (a, f) => a.reduce((s, x) => s + f(x), 0), spent = sum(Object.values(D().rs), l => 500 * l * (l + 1) / 2);
  let need = 0; for (let i = 1; i < pet().lv; i++) need += 100 + i * 50; ok(N.length + ' 人隨機插隊：守護獸經驗、每人養成、果實、研究資金全部對得上', !boom && N.length >= 35 && pet().all === sum(L, x => x.exp) && need + pet().exp === pet().all && sum(fd, x => x.n) === sum(N, n => 20 - P(n).fruit) && sum(fd, x => x.exp) + sum(N, n => (P(n).daily || {}).pl || 0) === pet().all && D().fund === F0 - spent && spent > 0 && FS.conflicts > cf, [boom, N.length, pet(), sum(L, x => x.exp), need, D().fund, F0 - spent]);
}
FS.down = 99; ok('資料庫中斷：回報失敗，不假裝成功', no(call('z1', 'list'), /再試/) || no(call('z1', 'me'), /再試/)); FS.down = 0; FS.tx.clear();
const st = G('guildSelfTest()'); ok('雲端自我測試全部通過且清除乾淨', st.every(s => s.startsWith('✅')) && ![...FS.docs.keys()].some(k => k.startsWith('selftest_')), [...st].join('\n'));
props.GUILD_MODE = 'live'; FS.calls = 0; call('amy', 'badge'); ok('登入時只有少量讀取', FS.calls <= 3, FS.calls); ok('鎖都有釋放', locks === 0);
const rules = fs.readFileSync(path.join(root, 'firebase', 'firestore.rules'), 'utf8'); const allow = rules.replace(/\/\/.*/g, '').replace(/\s+/g, ' ').match(/match \/(?!databases)[^{]*\{[^}]*\}[^{]*\{[^}]*\}/g) || [];
ok('Firestore 規則：網頁端全部拒絕，只有玩家能讀自己的存檔鏡像', allow.length === 2 && /^match \/\{document=\*\*\} \{ allow read, write: if false; \}$/.test(allow[0]) && /^match \/players\/\{uid\} \{ allow read: if request\.auth != null && request\.auth\.uid == uid; \}$/.test(allow[1]) && (rules.match(/allow /g) || []).length === 2, allow);
console.log(`公會後端：通過 ${pass}，失敗 ${fail}`); process.exit(fail ? 1 : 0);
