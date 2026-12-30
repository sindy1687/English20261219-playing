/**
 * 星語雲端資料庫（第一階段：Google Drive JSON 儲存層；第二階段：從試算表搬移資料；第三階段：排行榜定時計算、每日備份與還原）
 * ---------------------------------------------------------------
 * 第一階段只「新增」儲存方式和 GM 自我測試，和原本的試算表並行。
 * 第二階段（檔案最下面）：把試算表的資料「複製」到雲端資料庫，並逐筆比對；
 *   - 試算表、玩家存檔資料夾都不刪、不改，搬移前先做一份試算表唯讀備份副本。
 *   - 搬移開始後「同步寫入」：遊戲存檔、錢包寫進試算表時，也同時寫一份到雲端資料庫。
 *   - 遊戲仍然讀試算表（第三階段才改讀雲端資料庫）。
 *   - 玩家用的動作（dsMe／dsLoad／dsSave）預設關閉，只有超級GM 可以測試。
 *
 * 資料夾（第一次執行時建立，之後用固定 ID 讀寫，不再搜尋資料夾）：
 *   試算表所在資料夾 / 星語雲端資料庫 /
 *     系統 / 索引.json         帳號 → 玩家 UID、UID → 每份文件的固定檔案 ID
 *     玩家 / <UID> /            profile.json、wallet.json、progress-<世界>.json、ledger-<年月>.json
 *     備份 /                    （第三階段：每日備份）
 *   所有資料夾和檔案都設成「只有擁有者（部署的人）看得到」，不開放分享。
 *
 * 讀取順序：同一次執行的記憶體 → CacheService（最多 6 小時）→ Google Drive 檔案。
 * 寫入：拿到鎖之後直接讀 Drive 上的最新版本，比對資料版本號，再寫入並更新快取。
 * 錢包：只有後端函式可以改（dsWalletApply），每筆都要有交易編號；同一個編號只會成功一次，並寫進每月交易紀錄。
 *
 * 這個檔案要和「星語魔法學院雲端.gs」放在同一個 Apps Script 專案（新增一個指令碼檔案貼上即可）。
 */
var DS_NAME = '星語雲端資料庫';
var DS_SUB = { SYS: '系統', PLY: '玩家', BAK: '備份' };
var DS_WORLDS = { astra: '星語魔法學院', typing: '英打世界', math: '數學世界' };
var DS_DOC_MAX = 250000;     // 一份文件最多約 250KB（超過就要分批或分檔）
var DS_LEDGER_ROLL = 200000; // 每月交易紀錄超過這個大小就開下一個分檔
var DS_TX_KEEP = 1000;       // 錢包裡保留最近幾個交易編號，用來擋重複發放
var DS_CACHE_SEC = 21600;    // CacheService 最長保存 6 小時
var DS_PATCH_MAX = 500;      // 一次批次寫入最多幾個欄位
var DS_TEST_NAME = '__ds_selftest__';
var DS_MEM = {};             // 同一次執行的記憶體快取（每次呼叫後端都會重新開始）

/* ---------- 共用小工具 ---------- */
function dsProps() { return PropertiesService.getScriptProperties(); }
function dsCache() { try { return CacheService.getScriptCache(); } catch (e) { return null; } }
function dsCacheGet(k) { var c = dsCache(); if (!c) return null; try { return c.get(k); } catch (e) { return null; } }
function dsCachePut(k, s) { var c = dsCache(); if (!c || !s || s.length > 95000) return; try { c.put(k, s, DS_CACHE_SEC); } catch (e) { } } // CacheService 一筆最多 100KB
function dsCacheDel(k) { var c = dsCache(); if (!c) return; try { c.remove(k); } catch (e) { } }
function dsPrivate(x) { try { x.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) { } return x; }
function dsIsPrivate(x) { try { return String(x.getSharingAccess()) === String(DriveApp.Access.PRIVATE); } catch (e) { return false; } }
function dsLocked(fn) { return withLock(fn); } // withLock 已經不會在同一次執行裡重複拿鎖
function dsOpen() { return dsProps().getProperty('DS_OPEN') === '1'; }
function dsDocOk(doc) { return /^(profile|wallet|progress-(astra|typing|math)|(save|learn|records)-astra|ledger-\d{6}(-\d{1,3})?)$/.test(String(doc)); }
function dsConflict(v) { var e = new Error('資料版本不一致：雲端已經是第 ' + v + ' 版，請重新讀取後再存'); e.code = 'conflict'; e.v = v; return e; }
function dsNewUid() { return 'u' + Utilities.getUuid().replace(/-/g, '').slice(0, 15); }
function dsYm(d) { return Utilities.formatDate(d || new Date(), 'Asia/Taipei', 'yyyyMM'); }

/* ---------- 資料夾：記住 ID，之後直接用 ID 開 ---------- */
function dsFolder(key, make) { // key：ROOT／SYS／PLY／BAK
  var p = dsProps(), id = p.getProperty('DS_' + key), f;
  if (id) {
    if (DS_MEM['f:' + id]) return DS_MEM['f:' + id];
    for (var i = 0; i < 3; i++) { try { f = DriveApp.getFolderById(id); if (!f.isTrashed()) return (DS_MEM['f:' + id] = f); break; } catch (e) { if (i < 2) Utilities.sleep(400 * (i + 1)); } } // Drive 暫時出錯：先重試；真的被刪掉才重新找／建立
  }
  if (!make) return null;
  f = dsPrivate(key === 'ROOT' ? subFolder(homeFolder(), DS_NAME) : subFolder(dsFolder('ROOT', true), DS_SUB[key]));
  p.setProperty('DS_' + key, f.getId());
  return (DS_MEM['f:' + f.getId()] = f);
}

/* ---------- 索引：帳號 → UID、UID → 文件檔案 ID ---------- */
/* 索引檔（2026/12/25 修正）：以前 Drive 暫時出錯時會直接建一個「空的」新索引，造成玩家對應全部不見。
 * 現在：已經有索引時只會重試，讀不到就報錯，絕不另建；只有完全沒有索引時才會先找同名檔案、真的沒有才建立。 */
function dsRegFile(make) {
  var p = dsProps(), id = p.getProperty('DS_REG'), f = null, err = null;
  if (DS_MEM.regF) return DS_MEM.regF;
  if (id) {
    for (var i = 0; i < 4 && !f; i++) {
      try { f = DriveApp.getFileById(id); } catch (e) { err = e; f = null; if (i < 3) Utilities.sleep(400 * (i + 1)); }
    }
    if (f && f.isTrashed()) { try { f.setTrashed(false); } catch (e) { } } // 被丟到垃圾桶：救回來繼續用
    if (f) return (DS_MEM.regF = f);
    throw new Error('暫時讀不到雲端資料庫索引（Google Drive 忙碌），請稍後再試' + (err ? '：' + (err.message || err) : ''));
  }
  var sys = dsFolder('SYS', make); if (!sys) return null;
  var it = sys.getFilesByName('索引.json'), best = null;
  while (it.hasNext()) { var x = it.next(); if (!x.isTrashed() && (!best || x.getSize() > best.getSize())) best = x; }
  if (!best && !make) return null;
  if (!best) best = sys.createFile('索引.json', JSON.stringify({ ver: 1, rv: 0, n: {}, u: {} }), MimeType.PLAIN_TEXT);
  dsPrivate(best); p.setProperty('DS_REG', best.getId());
  return (DS_MEM.regF = best);
}
function dsRegParse(s) { var o = parse(s) || {}; if (!o.n || typeof o.n !== 'object') o.n = {}; if (!o.u || typeof o.u !== 'object') o.u = {}; o.ver = 1; o.rv = +o.rv || 0; return o; }
function dsRegV() { return +(dsProps().getProperty('DS_REG_V') || 0); } // 索引的版本號存在指令碼屬性（立即一致），用來發現讀到的是舊檔案
/** 把被拆成好幾個的索引檔合併回一個（修正前 Drive 出錯時可能產生空白新索引）。同一個帳號有兩個 UID：留最早的，並標記這位玩家改讀試算表、等重新同步 */
function dsRegMerge() {
  return dsLocked(function () {
    var sys = dsFolder('SYS', false); if (!sys) return { files: 0 };
    var it = sys.getFilesByName('索引.json'), fs = [];
    while (it.hasNext()) { var x = it.next(); if (!x.isTrashed()) fs.push(x); }
    if (fs.length < 2) return { files: fs.length };
    var main = dsRegFile(true), reg = dsRegParse(main.getBlob().getDataAsString()), stale = [], added = 0;
    fs.forEach(function (x) {
      if (x.getId() === main.getId()) return;
      var o = dsRegParse(x.getBlob().getDataAsString());
      Object.keys(o.u).forEach(function (id) {
        var a = reg.u[id], b = o.u[id];
        if (!a) { reg.u[id] = b; added++; return; }
        a.d = a.d || {}; Object.keys(b.d || {}).forEach(function (k) { if (!a.d[k]) a.d[k] = b.d[k]; });
      });
      Object.keys(o.n).forEach(function (n) {
        var id = o.n[n], cur = reg.n[n];
        if (!cur) { reg.n[n] = id; return; }
        if (cur === id) return;
        var keep = String((reg.u[cur] || {}).at || '9') <= String((reg.u[id] || {}).at || '9') ? cur : id, drop = keep === cur ? id : cur;
        reg.n[n] = keep; if (reg.u[drop]) reg.u[drop].dup = keep; stale.push(n);
      });
      x.setName('索引_已合併_' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd_HHmmss') + '.json'); // 不刪，只改名留存
    });
    dsRegSave(reg);
    if (stale.length) dsStaleSet(stale, true);
    try { gmLog({ name: '系統', role: '' }, '合併雲端資料庫索引', '索引.json', '發現 ' + fs.length + ' 個索引檔', '', { 補回UID: added, 改讀試算表: stale.join('、') || '無' }); } catch (e) { }
    return { files: fs.length, added: added, stale: stale };
  });
}
function dsReg() { // 只讀：可以用快取
  if (DS_MEM.reg) return DS_MEM.reg;
  var s = dsCacheGet('ds_reg');
  if (!s) { var f = dsRegFile(false); s = f ? f.getBlob().getDataAsString() : ''; if (s) dsCachePut('ds_reg', s); }
  return (DS_MEM.reg = dsRegParse(s));
}
function dsRegFresh() { // 要修改前：一定讀最新版本（呼叫前要先拿到鎖）；Drive 偶爾會讀到剛寫入之前的舊內容，用版本號檢查並重試
  var want = dsRegV(), c = dsCacheGet('ds_reg'), o = c ? dsRegParse(c) : null;
  if (o && o.rv === want && want > 0) return (DS_MEM.reg = o); // 快取和最新版本一致
  var f = dsRegFile(true);
  for (var i = 0; i < 6; i++) {
    o = dsRegParse(f.getBlob().getDataAsString());
    if (o.rv >= want) return (DS_MEM.reg = o);
    Utilities.sleep(500 * (i + 1));
  }
  throw new Error('雲端資料庫索引還在同步中（讀到第 ' + o.rv + ' 版，最新是第 ' + want + ' 版），請稍後再試');
}
function dsRegSave(reg) {
  reg.rv = Math.max(+reg.rv || 0, dsRegV()) + 1;
  var s = JSON.stringify(reg);
  dsRegFile(true).setContent(s);
  dsProps().setProperty('DS_REG_V', String(reg.rv));
  DS_MEM.reg = reg;
  if (s.length > 95000) dsCacheDel('ds_reg'); else dsCachePut('ds_reg', s);
}
function dsEntryCache(name, e) { DS_MEM['n:' + name] = e; dsCachePut('ds_n_' + name, JSON.stringify(e)); }

/** 找玩家的 UID 和文件檔案 ID；make=true 時沒有就建立（每個帳號只會有一個 UID） */
function dsPlayer(name, make) {
  name = String(name || '');
  if (!name) throw new Error('沒有帳號');
  if (DS_MEM['n:' + name]) return DS_MEM['n:' + name];
  var s = dsCacheGet('ds_n_' + name), e = s ? parse(s) : null;
  if (!e) { var reg = dsReg(), id = reg.n[name]; if (id && reg.u[id]) e = { uid: id, f: reg.u[id].f, d: reg.u[id].d || {} }; }
  if (!e && make) e = dsLocked(function () {
    var reg = dsRegFresh(), id = reg.n[name];
    if (id && reg.u[id]) return { uid: id, f: reg.u[id].f, d: reg.u[id].d || {} };
    id = dsNewUid(); while (reg.u[id]) id = dsNewUid();
    var f = dsPrivate(dsFolder('PLY', true).createFolder(id));
    reg.n[name] = id; reg.u[id] = { n: name, f: f.getId(), d: {}, at: new Date().toISOString() };
    if (name === DS_TEST_NAME) reg.u[id].test = 1;
    dsRegSave(reg);
    return { uid: id, f: f.getId(), d: {} };
  });
  if (e) dsEntryCache(name, e);
  return e || null;
}
function dsNameOf(e) { var x = dsReg().u[e.uid]; return x ? x.n : ''; }

/* ---------- 文件 ---------- */
function dsZero() { var o = {}; WALLET_KEYS.forEach(function (k) { o[k] = 0; }); return o; }
function dsBlank(doc) { return { v: 0, at: '', data: doc === 'wallet' ? { bal: dsZero(), tx: [] } : /^ledger-/.test(doc) ? { list: [] } : {} }; }
function dsDocId(e, doc, make) {
  if (!dsDocOk(doc)) throw new Error('沒有這種資料：' + doc);
  if (e.d[doc]) return e.d[doc];
  if (!make) return '';
  return dsLocked(function () {
    var reg = dsRegFresh(), x = reg.u[e.uid];
    if (!x) throw new Error('找不到這位玩家的資料夾');
    x.d = x.d || {};
    if (!x.d[doc]) {
      var f = DriveApp.getFolderById(x.f).createFile(doc + '.json', JSON.stringify(dsBlank(doc)), MimeType.PLAIN_TEXT);
      x.d[doc] = f.getId(); dsRegSave(reg);
    }
    e.d = x.d; dsEntryCache(x.n, e);
    return x.d[doc];
  });
}
function dsParseDoc(s, doc) { var o = parse(s); if (!o || typeof o !== 'object' || !o.data) return dsBlank(doc); o.v = +o.v || 0; return o; }
/** 讀文件（可以用快取） */
function dsRead(e, doc) {
  var id = dsDocId(e, doc, false); if (!id) return dsBlank(doc);
  var k = 'd:' + id; if (DS_MEM[k]) return DS_MEM[k];
  var s = dsCacheGet('ds_d_' + id);
  if (!s) { s = DriveApp.getFileById(id).getBlob().getDataAsString(); dsCachePut('ds_d_' + id, s); }
  return (DS_MEM[k] = dsParseDoc(s, doc));
}
/** 讀 Drive 上的最新版本（要修改前用；呼叫前要先拿到鎖） */
function dsReadFresh(e, doc) {
  var id = dsDocId(e, doc, false); if (!id) return dsBlank(doc);
  return (DS_MEM['d:' + id] = dsParseDoc(DriveApp.getFileById(id).getBlob().getDataAsString(), doc));
}
/** 寫文件：baseV 不是 null 時要和雲端版本一樣才寫（避免舊資料蓋掉新資料）；呼叫前要先拿到鎖 */
function dsWrite(e, doc, data, baseV) {
  var id = dsDocId(e, doc, true), cur = dsReadFresh(e, doc);
  if (baseV !== null && baseV !== undefined && +baseV !== cur.v) throw dsConflict(cur.v);
  var o = { v: cur.v + 1, at: new Date().toISOString(), data: data }, s = JSON.stringify(o);
  if (s.length > (/^(save|learn|records)-/.test(doc) ? DS_BIG_MAX : DS_DOC_MAX)) throw new Error('資料太大（約 ' + Math.round(s.length / 1024) + 'KB），請分批儲存');
  DriveApp.getFileById(id).setContent(s);
  DS_MEM['d:' + id] = o; dsCachePut('ds_d_' + id, s);
  return o;
}

/* ---------- 各世界的進度：批次寫入 ---------- */
/** patch：{ 欄位: 值 }，值是 null 代表刪除；一次寫一份文件、只寫一次 Drive */
function dsProgressSave(name, world, patch, baseV) {
  if (!DS_WORLDS[world]) throw new Error('沒有這個世界：' + world);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('進度資料格式不對');
  var ks = Object.keys(patch);
  if (!ks.length) throw new Error('沒有要儲存的進度');
  if (ks.length > DS_PATCH_MAX) throw new Error('一次最多儲存 ' + DS_PATCH_MAX + ' 個欄位，請分批');
  ks.forEach(function (k) { if (!/^[\w.:-]{1,80}$/.test(k)) throw new Error('欄位名稱不對：' + String(k).slice(0, 20)); });
  return dsLocked(function () {
    var e = dsPlayer(name, true), doc = 'progress-' + world, cur = dsReadFresh(e, doc), d = {};
    if (baseV !== null && baseV !== undefined && +baseV !== cur.v) throw dsConflict(cur.v);
    Object.keys(cur.data || {}).forEach(function (k) { d[k] = cur.data[k]; });
    ks.forEach(function (k) { if (patch[k] === null) delete d[k]; else d[k] = patch[k]; });
    return dsWrite(e, doc, d, cur.v);
  });
}

/* ---------- 錢包：只有後端可以改，交易編號擋重複發放 ---------- */
function dsLedgerDoc(e, ym) { // 這個月正在用的交易紀錄分檔
  var base = 'ledger-' + ym, n = 1;
  while (e.d[base + '-' + (n + 1)]) n++;
  var doc = n === 1 ? base : base + '-' + n;
  if (e.d[doc]) { var id = e.d[doc], sz = 0; try { sz = DriveApp.getFileById(id).getSize(); } catch (x) { } if (sz > DS_LEDGER_ROLL) doc = base + '-' + (n + 1); }
  return doc;
}
/**
 * 改錢包。delta：{ starCoin: 100, starGem: -2, ... }（整數）。txid：這筆交易的唯一編號，例如「evr|E1|s1」。
 * 同一個 txid 第二次呼叫只會回傳 dup:true，不會再加一次；扣到負數會整筆取消。
 */
function dsWalletApply(name, delta, txid, kind, by) {
  txid = String(txid || '');
  if (!/^[\w:|.\-]{6,80}$/.test(txid)) throw new Error('交易編號格式不對');
  var ks = Object.keys(delta || {});
  if (!ks.length) throw new Error('沒有要改的貨幣');
  ks.forEach(function (k) {
    if (WALLET_KEYS.indexOf(k) < 0) throw new Error('沒有這種貨幣：' + k);
    var n = delta[k]; if (typeof n !== 'number' || !isFinite(n) || Math.round(n) !== n || Math.abs(n) > 1e7) throw new Error('數量不對：' + k);
  });
  return dsLocked(function () {
    var e = dsPlayer(name, true), w = dsReadFresh(e, 'wallet'), d = w.data || {}, bal = dsZero(), tx = Array.isArray(d.tx) ? d.tx.slice() : [];
    Object.keys(d.bal || {}).forEach(function (k) { if (WALLET_KEYS.indexOf(k) >= 0) bal[k] = +d.bal[k] || 0; });
    if (tx.indexOf(txid) >= 0) return { success: true, dup: true, bal: bal, v: w.v };
    var nb = {}; Object.keys(bal).forEach(function (k) { nb[k] = bal[k]; });
    ks.forEach(function (k) { nb[k] = bal[k] + delta[k]; if (nb[k] < 0) throw new Error('餘額不足（' + k + '）'); });
    tx.push(txid); if (tx.length > DS_TX_KEEP) tx = tx.slice(-DS_TX_KEEP);
    var at = new Date(), w2 = dsWrite(e, 'wallet', { bal: nb, tx: tx }, w.v);
    var lg = dsLedgerDoc(e, dsYm(at)), L = dsReadFresh(e, lg), list = ((L.data || {}).list || []).slice();
    list.push({ id: txid, at: at.toISOString(), k: String(kind || ''), by: String(by || ''), d: delta, b: nb, v: w2.v });
    dsWrite(e, lg, { list: list }, L.v);
    return { success: true, bal: nb, v: w2.v };
  });
}

/* ---------- 玩家用的動作（第一階段預設關閉，只有超級GM 能測試；只能讀寫自己的資料） ---------- */
function dsUser(b) {
  var u = auth(b);
  if (!dsOpen() && u.role !== 'super') throw new Error('雲端資料庫還在測試中，還沒有開放');
  if (!dsFolder('ROOT', false)) throw new Error('雲端資料庫還沒有建立，請超級GM 先在「備份與還原」按「建立／檢查」');
  return u;
}
function dsWorldOf(b) { var w = String(b.world || ''); if (!DS_WORLDS[w]) throw new Error('沒有這個世界：' + w); return w; }
function dsMe(b) {
  var u = dsUser(b), e = dsPlayer(u.name, true), w = dsRead(e, 'wallet'), vs = {};
  Object.keys(DS_WORLDS).forEach(function (k) { vs[k] = e.d['progress-' + k] ? dsRead(e, 'progress-' + k).v : 0; });
  return { success: true, uid: e.uid, wallet: (w.data || {}).bal || dsZero(), wv: w.v, worlds: vs };
}
function dsLoad(b) {
  var u = dsUser(b), e = dsPlayer(u.name, true), o = dsRead(e, 'progress-' + dsWorldOf(b));
  return { success: true, uid: e.uid, v: o.v, at: o.at, data: o.data || {} };
}
function dsSave(b) {
  var u = dsUser(b), w = dsWorldOf(b);
  try {
    var o = dsProgressSave(u.name, w, b.patch, b.v === undefined ? null : b.v);
    return { success: true, v: o.v, at: o.at };
  } catch (err) {
    if (err.code === 'conflict') return { success: false, conflict: true, v: err.v, message: err.message };
    throw err;
  }
}

/* ---------- GM：狀態、建立、自我測試（只有超級GM） ---------- */
function dsAdmin(b) {
  var g = gm(b, 'backup');
  if (g.role !== 'super') throw new Error('雲端資料庫只有超級GM 可以管理');
  var op = String(b.op || 'status');
  if (op === 'status') return dsStatus();
  if (op === 'init') {
    var st0 = dsStatus().ready;
    dsLocked(function () { dsFolder('ROOT', true); dsFolder('SYS', true); dsFolder('PLY', true); dsFolder('BAK', true); dsRegFile(true); });
    var st = dsStatus();
    gmLog(g, st0 ? '檢查雲端資料庫' : '建立雲端資料庫', DS_NAME, '第一階段：Google Drive JSON 儲存層', '', { 玩家: st.players, 不公開: st.private });
    return st;
  }
  if (DS_OPS2[op]) return DS_OPS2[op](g, b);
  if (op === 'selftest') {
    var r = dsSelfTest();
    dsProps().setProperty('DS_LAST_TEST', JSON.stringify({ at: r.at, ok: r.ok, ms: r.ms, by: g.name }));
    gmLog(g, '雲端資料庫自我測試', DS_NAME, r.ok ? '全部通過' : '有項目沒有通過', '', { 通過: r.pass + ' / ' + r.steps.length, 毫秒: r.ms });
    return r;
  }
  throw new Error('沒有這個動作');
}
function dsStatus() {
  var p = dsProps(), root = dsFolder('ROOT', false), out = { success: true, ready: !!root, open: dsOpen(), worlds: DS_WORLDS, players: 0, tests: 0, private: false, last: parse(p.getProperty('DS_LAST_TEST') || '') };
  if (!root) return out;
  var reg = dsReg(), bad = [];
  Object.keys(reg.u).forEach(function (k) { if (reg.u[k].test) out.tests++; else out.players++; });
  [['資料庫', root], ['系統', dsFolder('SYS', false)], ['玩家', dsFolder('PLY', false)], ['備份', dsFolder('BAK', false)], ['索引', dsRegFile(false)]].forEach(function (x) {
    if (!x[1]) bad.push(x[0] + '（還沒建立）'); else if (!dsIsPrivate(x[1])) bad.push(x[0]);
  });
  out.private = !bad.length; out.notPrivate = bad;
  out.url = root.getUrl();
  out.gone = Object.keys(reg.u).filter(function (k) { return reg.u[k].gone; }).length; out.players -= out.gone;
  try { dsStatus2(out); } catch (e) { out.err2 = String(e && e.message || e); }
  return out;
}

/**
 * 自我測試：用一個測試帳號（不是真的玩家）跑一遍建立、寫入、讀取、快取、版本衝突、批次寫入、錢包、重複交易、隱私，最後刪掉測試資料。
 * 不會讀寫任何真的玩家資料，也不會動到試算表（除了「對照」那一項只讀錢包分頁計時）。
 */
function dsSelfTest() {
  var steps = [], t0 = Date.now(), e = null;
  var step = function (name, fn) {
    var s = Date.now(), r = { name: name, ok: false, ms: 0, note: '' };
    try { var x = fn(); r.ok = x !== false; if (typeof x === 'string') r.note = x; } catch (err) { r.note = String(err && err.message || err); }
    r.ms = Date.now() - s; steps.push(r); return r.ok;
  };
  var forget = function () { DS_MEM = {}; };
  step('建立資料夾和索引', function () { dsFolder('ROOT', true); dsFolder('SYS', true); dsFolder('PLY', true); dsFolder('BAK', true); dsRegFile(true); return true; });
  step('檢查索引檔（有被拆開就自動合併）', function () { var m = dsRegMerge(); return m.files > 1 ? '發現 ' + m.files + ' 個索引檔，已合併' + (m.added ? '，補回 ' + m.added + ' 個玩家' : '') + (m.stale && m.stale.length ? '；' + m.stale.length + ' 位玩家先改讀試算表，請執行比對和重新同步' : '') : '只有 1 個索引檔，正常'; });
  step('建立測試玩家（發 UID、建立專屬資料夾）', function () { dsTestClean(); e = dsPlayer(DS_TEST_NAME, true); return /^u[0-9a-f]{15}$/.test(e.uid) ? 'UID ' + e.uid : false; });
  if (!e) return dsTestResult(steps, t0);
  step('同一個帳號再找一次（不會重複發 UID）', function () { forget(); var e2 = dsPlayer(DS_TEST_NAME, true); return e2.uid === e.uid; });
  step('寫入進度（第 1 版）', function () { var o = dsProgressSave(DS_TEST_NAME, 'astra', { lv: 3, stars: 12 }, 0); return o.v === 1; });
  step('讀取：CacheService 快取', function () { forget(); e = dsPlayer(DS_TEST_NAME, false); var o = dsRead(e, 'progress-astra'); return o.v === 1 && o.data.stars === 12 ? (dsCache() ? '' : '這個環境沒有 CacheService，改讀 Drive') : false; });
  step('讀取：直接讀 Google Drive 檔案（固定檔案 ID）', function () { forget(); e = dsPlayer(DS_TEST_NAME, false); dsCacheDel('ds_d_' + e.d['progress-astra']); var o = dsRead(e, 'progress-astra'); return o.v === 1 && o.data.lv === 3; });
  step('讀取：同一次執行的記憶體快取', function () { var s = Date.now(), o = dsRead(e, 'progress-astra'); return o.v === 1 && Date.now() - s < 50; });
  step('版本衝突：用舊版本號寫入會被擋下', function () { try { dsProgressSave(DS_TEST_NAME, 'astra', { lv: 1 }, 0); return false; } catch (err) { return err.code === 'conflict' ? '已擋下（雲端第 ' + err.v + ' 版）' : false; } });
  step('批次寫入：一次存 200 個欄位只寫一次檔案', function () { var p = {}; for (var i = 0; i < 200; i++) p['k' + i] = i; var o = dsProgressSave(DS_TEST_NAME, 'astra', p, 1); return o.v === 2 && Object.keys(o.data).length === 202; });
  step('三個世界的進度分開存', function () { dsProgressSave(DS_TEST_NAME, 'math', { leaf: 5 }, null); dsProgressSave(DS_TEST_NAME, 'typing', { wpm: 30 }, null); forget(); e = dsPlayer(DS_TEST_NAME, false); return dsRead(e, 'progress-math').data.leaf === 5 && dsRead(e, 'progress-typing').data.wpm === 30 && !dsRead(e, 'progress-astra').data.leaf; });
  step('錢包：後端加 100 星幣（交易編號 T1）', function () { var r = dsWalletApply(DS_TEST_NAME, { starCoin: 100 }, 'selftest|T1', '自我測試', '系統'); return !r.dup && r.bal.starCoin === 100; });
  step('錢包：同一個交易編號再送一次，不會重複發放', function () { var r = dsWalletApply(DS_TEST_NAME, { starCoin: 100 }, 'selftest|T1', '自我測試', '系統'); return r.dup === true && r.bal.starCoin === 100; });
  step('錢包：扣款超過餘額會整筆取消', function () { try { dsWalletApply(DS_TEST_NAME, { starCoin: -500 }, 'selftest|T2', '自我測試', '系統'); return false; } catch (err) { forget(); e = dsPlayer(DS_TEST_NAME, false); return dsRead(e, 'wallet').data.bal.starCoin === 100; } });
  step('交易紀錄：寫進本月交易紀錄', function () { forget(); e = dsPlayer(DS_TEST_NAME, false); var L = dsRead(e, 'ledger-' + dsYm()); return L.data.list.length === 1 && L.data.list[0].id === 'selftest|T1'; });
  step('隱私：資料庫、玩家資料夾、檔案都不公開', function () {
    var bad = [], chk = function (n, x) { if (!dsIsPrivate(x)) bad.push(n); };
    chk('資料庫', dsFolder('ROOT', false)); chk('玩家資料夾', DriveApp.getFolderById(e.f)); chk('錢包檔案', DriveApp.getFileById(e.d.wallet)); chk('索引', dsRegFile(false));
    if (bad.length) throw new Error('這些有開放分享：' + bad.join('、'));
    return true;
  });
  step('對照：讀一次試算表「錢包」分頁', function () { var n = rows('wallet').length; return '共 ' + n + ' 列（只讀，用來比較速度）'; });
  step('清除測試資料', function () { dsTestClean(); forget(); return !dsReg().n[DS_TEST_NAME]; });
  return dsTestResult(steps, t0);
}
function dsTestResult(steps, t0) {
  var pass = steps.filter(function (s) { return s.ok; }).length;
  return { success: true, ok: pass === steps.length, pass: pass, steps: steps, ms: Date.now() - t0, at: new Date().toISOString() };
}
function dsTestClean() { // 只刪標記為測試的帳號
  dsLocked(function () {
    var reg = dsRegFresh(), id = reg.n[DS_TEST_NAME], x = id && reg.u[id];
    if (!x || !x.test) return;
    try { DriveApp.getFolderById(x.f).setTrashed(true); } catch (e) { }
    Object.keys(x.d || {}).forEach(function (k) { dsCacheDel('ds_d_' + x.d[k]); });
    delete reg.u[id]; delete reg.n[DS_TEST_NAME]; dsRegSave(reg);
    dsCacheDel('ds_n_' + DS_TEST_NAME); delete DS_MEM['n:' + DS_TEST_NAME];
  });
}

/* ================= 第二階段：從試算表搬移資料（2026/12/25） =================
 * 只「複製」，不刪除、不修改試算表和玩家存檔資料夾：
 *   1. 開始搬移時先把整份試算表複製一份到「星語雲端資料庫/備份」（只有擁有者看得到，每個分頁都加上保護）。
 *   2. 打開「同步寫入」：之後遊戲存檔、錢包寫進試算表時，也同時寫一份到雲端資料庫。
 *   3. 一位一位搬（每次呼叫最多 DS_MIG_SEC 秒，GM 畫面會自動接著做）：
 *        profile.json        帳號資料（不含密碼、登入憑證）
 *        wallet.json         錢包餘額（保留雲端資料庫自己的交易編號紀錄）
 *        save-astra.json     星語魔法學院存檔（和「玩家存檔/<帳號>/存檔.json」相同）
 *        learn-astra.json    學習紀錄：閱讀、課程成績、每日學習、試煉塔、心得、班級任務、評語……
 *        records-astra.json  帳號紀錄：稱號、領取紀錄、交易紀錄、在線紀錄、背包紀錄……
 *        ledger-<年月>.json  資源紀錄（含封存），標記 imp:1
 *   4. 逐筆比對：重新從試算表算一次，和雲端資料庫的每一份文件比對；不一樣的可以「重新同步」。
 * 每位玩家搬移時會拿鎖，搬移中玩家剛好存檔也不會被舊資料蓋掉；重複搬移沒有變動的文件不會重寫。 */
var DS_BIG_MAX = 4000000; // 存檔、學習紀錄、帳號紀錄一份最多約 4MB
var DS_MIG_SEC = 50;      // 每次呼叫最多處理幾秒
var DS_LIST_MAX = 500;    // 進度檔裡最多記幾筆失敗／不一致
var DS_LEARN = { rd: 0, rdm: 0, rdq: 0, rps: 0, lp: 0, ld: 0, rlog: 1, ral: 1, rrv: 0, tw: 0, rnote: 2, revc: 1, rcl: 1, rwl: 1, asr: 1, cmt: 3 }; // 分頁 → 帳號在第幾欄
var DS_RECS = { pt: 0, teq: 0, tlog: 1, claim: 0, mdel: 0, tx: 1, txa: 1, onl: 1, bagw: 0 };

/* ---------- 小工具 ---------- */
function dsCell(x) { return x instanceof Date ? x.toISOString() : x; }
function dsStable(x) { // 固定欄位順序的 JSON（比對用）
  if (Array.isArray(x)) return '[' + x.map(dsStable).join(',') + ']';
  if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + dsStable(x[k]); }).join(',') + '}';
  return JSON.stringify(x === undefined ? null : x);
}
function dsSame(a, b) { return dsStable(a) === dsStable(b); }
function dsPut(e, doc, data) { var cur = dsReadFresh(e, doc); if (cur.v && dsSame(cur.data, data)) return cur; return dsWrite(e, doc, data, cur.v); } // 沒有變就不寫
function dsMemTrim(docsOnly) { Object.keys(DS_MEM).forEach(function (k) { if (k.indexOf('d:') === 0 || (!docsOnly && (k.indexOf('g:') === 0 || k === 'ur'))) delete DS_MEM[k]; }); } // 搬完一位就丟掉讀過的文件，省記憶體
function dsGroup(k, col) { // 一次讀整張分頁、依帳號分組（只讀，不會建立分頁）；同一次執行只讀一次
  var key = 'g:' + k; if (DS_MEM[key]) return DS_MEM[key];
  var g = {}, sh = book().getSheetByName(SH[k]), last = sh ? sh.getLastRow() : 0;
  if (last > 1) sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues().forEach(function (r) { var n = String(r[col] == null ? '' : r[col]); if (n) (g[n] = g[n] || []).push(r.map(dsCell)); });
  return (DS_MEM[key] = g);
}
function dsUsers() { // 試算表裡的帳號（照列的順序）
  if (DS_MEM.ur) return DS_MEM.ur;
  var v = sheet('user').getDataRange().getValues(), by = {}, list = [];
  for (var i = 1; i < v.length; i++) { var n = String(v[i][0] || ''); if (n && !by[n]) { by[n] = i + 1; list.push(n); } }
  return (DS_MEM.ur = { by: by, list: list });
}
function dsPrefetch() { ['rank', 'ledga', 'ledg'].forEach(function (k) { dsGroup(k, k === 'rank' ? 0 : 1); }); Object.keys(DS_LEARN).forEach(function (k) { dsGroup(k, DS_LEARN[k]); }); Object.keys(DS_RECS).forEach(function (k) { dsGroup(k, DS_RECS[k]); }); }

/* ---------- 從試算表組出一位玩家的資料 ---------- */
function dsProfileOf(name, cls) { // 帳號列直接讀最新的（不含 salt、hash、token）
  var u = findUser(name); if (!u) return null;
  var r = sheet('user').getRange(u.row, 1, 1, HEAD.user.length).getValues()[0];
  if (cls === undefined) { var o = rankFind(name); cls = o ? o.cls : ''; }
  return { name: String(r[0]), role: String(r[4] || 'player'), created: dsCell(r[5]), last: dsCell(r[6]), charName: String(r[7] || ''), lv: +r[8] || 1, saveAt: dsCell(r[9]), rev: +r[10] || 0, sid: String(r[11] || ''), cls: String(cls || '') };
}
function dsWalletOf(name) { var w = dsSheetWallet(name), bal = dsZero(); if (w) WALLET_KEYS.forEach(function (k) { bal[k] = +w.wallet[k] || 0; }); return { bal: bal, at: w ? w.at : 0, has: !!w }; }
function dsLedgOf(name) { // 資源紀錄（封存在前、照時間順序）
  return (dsGroup('ledga', 1)[name] || []).concat(dsGroup('ledg', 1)[name] || []).map(function (r) {
    return { id: 'imp|' + (r[6] || r[0]), at: String(r[0]), k: String(r[2]), d: +r[3] || 0, src: String(r[4]), b: r[5] === '' ? null : +r[5], tx: String(r[6] || ''), note: String(r[7] || ''), imp: 1 };
  });
}
function dsLedgKey(x) { return dsStable({ at: String(x.at).slice(0, 19), k: x.k, d: x.d, src: x.src, b: x.b, tx: x.tx, note: x.note }); } // 比對用（時間比到秒，順序不影響）
function dsLedgerAppend(e, list) { // 同步寫入：試算表新增的資源紀錄也加到雲端資料庫
  var by = {}; list.forEach(function (x) { (by[dsYm(new Date(x.at))] = by[dsYm(new Date(x.at))] || []).push(x); });
  Object.keys(by).forEach(function (ym) { var doc = dsLedgerDoc(e, ym), L = dsReadFresh(e, doc); dsWrite(e, doc, { list: ((L.data || {}).list || []).concat(by[ym]) }, L.v); });
}
function dsBuild(name) { // 存檔、錢包、帳號列每次重新讀；其他分頁用這次執行讀好的
  var pr = dsProfileOf(name, ((dsGroup('rank', 0)[name] || [])[0] || [])[2] || ''); if (!pr) return null;
  var sv = dsSheetSave(name), learn = {}, recs = {};
  Object.keys(DS_LEARN).forEach(function (k) { var x = dsGroup(k, DS_LEARN[k])[name]; if (x) learn[k] = x; });
  Object.keys(DS_RECS).forEach(function (k) { var x = dsGroup(k, DS_RECS[k])[name]; if (x) recs[k] = x; });
  return { profile: pr, wallet: dsWalletOf(name), save: { rev: +sv.rev || 0, at: String(sv.at || ''), data: sv.data || {} }, learn: learn, recs: recs, ledg: dsLedgOf(name) };
}

/* ---------- 寫進雲端資料庫 ---------- */
function dsWalletSheet(e, W) { // 錢包餘額跟試算表一樣；雲端資料庫自己的交易編號紀錄保留
  var cur = dsReadFresh(e, 'wallet'), tx = Array.isArray((cur.data || {}).tx) ? cur.data.tx : [];
  return dsPut(e, 'wallet', { bal: W.bal, tx: tx, src: 'sheet', at: +W.at || 0 });
}
function dsLedgerDocs(e) { // 這位玩家的交易紀錄文件（照年月、分檔順序）
  return Object.keys(e.d || {}).filter(function (k) { return /^ledger-\d{6}(-\d{1,3})?$/.test(k); }).sort(function (a, b) {
    var x = a.split('-'), y = b.split('-'); return x[1] !== y[1] ? (x[1] < y[1] ? -1 : 1) : (+x[2] || 1) - (+y[2] || 1);
  });
}
function dsLedgerImport(e, list) { // 匯入資源紀錄：每個月的分檔重寫成「匯入的＋雲端資料庫自己的」
  var by = {};
  list.forEach(function (x) { var t = new Date(x.at); var ym = isNaN(t.getTime()) ? '000000' : dsYm(t); (by[ym] = by[ym] || []).push(x); });
  dsLedgerDocs(e).forEach(function (d) { var ym = d.split('-')[1]; if (!by[ym]) by[ym] = []; });
  Object.keys(by).forEach(function (ym) {
    var docs = dsLedgerDocs(e).filter(function (d) { return d.split('-')[1] === ym; }), live = [], parts = [], cur = [], sz = 0;
    docs.forEach(function (d) { ((dsReadFresh(e, d).data || {}).list || []).forEach(function (x) { if (!x.imp) live.push(x); }); });
    by[ym].concat(live).forEach(function (x) { var s = JSON.stringify(x).length + 1; if (cur.length && sz + s > DS_LEDGER_ROLL * 0.9) { parts.push(cur); cur = []; sz = 0; } cur.push(x); sz += s; });
    if (cur.length) parts.push(cur);
    for (var i = 0; i < Math.max(parts.length, docs.length); i++) {
      var doc = 'ledger-' + ym + (i ? '-' + (i + 1) : ''), L = parts[i] || [];
      if (!L.length && !e.d[doc]) continue;
      dsPut(e, doc, { list: L });
    }
  });
}
/** 搬一位玩家（拿鎖：搬的時候玩家剛好存檔，也不會被舊資料蓋掉） */
function dsMigOne(name) {
  return dsLocked(function () {
    var B = dsBuild(name); if (!B) throw new Error('試算表裡沒有這個帳號');
    var e = dsPlayer(name, true);
    dsPut(e, 'profile', B.profile);
    dsWalletSheet(e, B.wallet);
    dsPut(e, 'save-astra', B.save);
    dsPut(e, 'learn-astra', B.learn);
    dsPut(e, 'records-astra', B.recs);
    dsLedgerImport(e, B.ledg);
    dsLateDrop(name); // 剛從試算表整份重建：排隊的副本不用再寫
    return e.uid;
  });
}
function dsMigLite(name) { // 不讀其他分頁的快速版（同步寫入用）
  return dsLocked(function () {
    var pr = dsProfileOf(name); if (!pr) return '';
    var e = dsPlayer(name, true), sv = dsSheetSave(name);
    dsPut(e, 'profile', pr); dsWalletSheet(e, dsWalletOf(name)); dsPut(e, 'save-astra', { rev: +sv.rev || 0, at: String(sv.at || ''), data: sv.data || {} });
    return e.uid;
  });
}
/** 比對一位玩家：回傳不一樣的項目（空陣列＝完全一樣） */
function dsCheckOne(name) {
  dsLateDo(name); // 有還沒補寫的副本：先寫好再比對
  var B = dsBuild(name), e = dsPlayer(name, false), bad = [];
  if (!B) return ['試算表裡沒有這個帳號'];
  if (!e) return ['還沒有搬移'];
  var rd = function (doc) { return dsReadFresh(e, doc).data || {}; }, P = rd('profile'), W = rd('wallet'), S = rd('save-astra');
  var p1 = {}, p2 = {}; Object.keys(B.profile).forEach(function (k) { if (k !== 'last') { p1[k] = B.profile[k]; p2[k] = P[k]; } }); // 最後登入時間每次登入都會變，不比對
  if (!dsSame(p1, p2)) bad.push('帳號資料');
  if (!dsSame(B.wallet.bal, W.bal) || +B.wallet.at !== +W.at) bad.push('錢包');
  if (B.save.rev !== +S.rev || !dsSame(B.save.data, S.data)) bad.push('存檔');
  var diffKeys = function (a, b) { return Object.keys(a).concat(Object.keys(b)).filter(function (k, i, L) { return L.indexOf(k) === i && !dsSame(a[k], b[k]); }).map(function (k) { return SH[k] || k; }); };
  var dl = diffKeys(B.learn, rd('learn-astra')), dr = diffKeys(B.recs, rd('records-astra'));
  if (dl.length) bad.push('學習紀錄：' + dl.join('、'));
  if (dr.length) bad.push('帳號紀錄：' + dr.join('、'));
  var imp = []; dsLedgerDocs(e).forEach(function (d) { (rd(d).list || []).forEach(function (x) { if (x.imp) imp.push(x); }); });
  if (!dsSame(B.ledg.map(dsLedgKey).sort(), imp.map(dsLedgKey).sort())) bad.push('資源紀錄（試算表 ' + B.ledg.length + ' 筆、雲端 ' + imp.length + ' 筆）');
  return bad;
}

/* ---------- 同步寫入：遊戲寫試算表時，順便寫一份到雲端資料庫（失敗不影響遊戲，記下來給 GM 看） ---------- */
function dsMirrorOn() { return dsProps().getProperty('DS_MIRROR') === '1'; }
function dsMirror(kind, name, x) {
  name = String(name || '');
  if (DS_LATE && DS_LATE.n === name && (kind === 'wallet' || kind === 'ledg')) { DS_LATE.w = 1; if (kind === 'ledg') DS_LATE.L = DS_LATE.L.concat(x); return; } // 購買、召喚：稍後補寫
  if (!name || name === DS_TEST_NAME || !dsMirrorOn()) return;
  try {
    dsLocked(function () {
      if (kind === 'gone') { dsProps().deleteProperty(dsLateKey(name)); return dsGone(name); }
      var e = dsPlayer(name, false);
      if (!e) { if (findUser(name)) dsMigLite(name); return; } // 還沒搬過（新玩家、或搬移還沒輪到）：先搬帳號、錢包、存檔；其他紀錄由搬移或重新同步補上
      if (kind === 'save') { dsPut(e, 'save-astra', { rev: +x.rev || 0, at: String(x.at || ''), data: x.data || {} }); var pr = dsProfileOf(name); if (pr) dsPut(e, 'profile', pr); }
      else if (kind === 'ledg') dsLedgerAppend(e, x);
      else if (kind === 'wallet') { var bal = dsZero(); WALLET_KEYS.forEach(function (k) { bal[k] = +(x.w || {})[k] || 0; }); dsWalletSheet(e, { bal: bal, at: +x.at || 0 }); }
    });
  } catch (err) {
    dsStaleSet(name, true); // 這位玩家的雲端資料可能是舊的：讀取切換時改讀試算表，等重新同步
    dsLateBad(name);
    try { var p = dsProps(), o = parse(p.getProperty('DS_MIR_ERR') || '') || {}; p.setProperty('DS_MIR_ERR', JSON.stringify({ c: (+o.c || 0) + 1, at: new Date().toISOString(), n: name, k: kind, m: String(err && err.message || err).slice(0, 200) })); } catch (e2) { }
  }
}
/* ---------- 稍後補寫：購買、召喚時不等雲端硬碟 ----------
 * 錢包、交易紀錄照樣當場寫進試算表（正式資料）；雲端硬碟的副本先記在屬性 DSL_帳號，之後由玩家每分鐘的同步、定時工作或每日備份補寫。
 * 排隊期間這位玩家標記在 DS_STALE，所有讀取都改讀試算表（舊版程式也認得這個標記，退回上一版不會讀到舊餘額）。
 * DSL_帳號：{ t0 第一筆時間, t 最近時間, L 還沒寫的資源紀錄, st 1＝排隊前就已經要改讀試算表, p 1＝正在處理, bad 1＝中途出過錯, f 1＝開始寫過, n 失敗次數 } */
var DS_LATE = null, DS_LATE_WAIT = 30000, DS_LATE_OLD = 300000, DS_LATE_BYTES = 8000, DS_LATE_USERS = 60;
function dsLateKey(name) { return 'DSL_' + name; }
function dsLateGet(name) { return parse(dsProps().getProperty(dsLateKey(name)) || ''); }
function dsLatePut(name, j) { var s = JSON.stringify(j); if (s.replace(/[^\x00-\x7f]/g, 'xxx').length > DS_LATE_BYTES) return false; dsProps().setProperty(dsLateKey(name), s); return true; }
/** 執行一筆交易（呼叫前已經拿到鎖）。先記下排隊再動錢包：中途斷掉也知道這位玩家的副本是舊的 */
function dsLate(name, fn) {
  name = String(name || ''); var j = null, first = false, use = false;
  if (DS_LATE || !name || name === DS_TEST_NAME || !dsMirrorOn()) return fn();
  try {
    DS_MEM.st = null; var st = dsStale(), was = !!(st['*'] || st[name]); j = dsLateGet(name); first = !j;
    if (was || Object.keys(st).length < DS_LATE_USERS) { // 太多人排隊就照原本的方式當場寫
      if (j && j.p) j.bad = 1; // 上一筆執行到一半就斷掉：副本可能少了紀錄，補寫後仍然讀試算表，等 GM 重新同步
      j = j || { t0: Date.now(), st: was ? 1 : 0, L: [] }; j.t = Date.now(); j.p = 1;
      if (dsLatePut(name, j)) { if (!was) dsStaleSet(name, true); st = dsStale(); use = !!(st['*'] || st[name]); if (!use && first) dsProps().deleteProperty(dsLateKey(name)); }
    }
  } catch (e) { use = false; }
  if (!use) return fn();
  DS_LATE = { n: name, L: [], w: 0 };
  try { return fn(); } finally { var q = DS_LATE; DS_LATE = null; dsLateEnd(name, j, q, first); }
}
function dsLateEnd(name, j, q, first) {
  try {
    j.p = 0; if (first && !q.w) return dsLateDone(name, j); // 餘額不足、重送：錢包沒有變，不用補寫
    j.L = j.L.concat(q.L); if (!dsLatePut(name, j)) dsLateFlush(name, j); // 累積太多：這次就寫
  } catch (e) { } // 記不起來：p 還是 1，讀取一直用試算表，下次補寫時處理
}
function dsLateDone(name, j) { dsProps().deleteProperty(dsLateKey(name)); if (!j.st && !j.bad && !j.p) dsStaleSet(name, false); }
function dsLateDrop(name) { var j = dsLateGet(name); if (!j) return; j.p = j.bad = 0; dsLateDone(name, j); }
function dsLateBad(name) { try { var j = dsLateGet(name); if (j && !j.bad) { j.bad = 1; dsLatePut(name, j); } } catch (e) { } }
function dsLateDo(name) { // 補寫一位玩家；回傳 true＝寫好了
  name = String(name || ''); if (!name || !dsLateGet(name)) return false;
  return dsLocked(function () { var j = dsLateGet(name); return j ? dsLateFlush(name, j) : false; });
}
function dsLateFlush(name, j) {
  try {
    var again = j.f, e = dsPlayer(name, false), w;
    if (!e) { if (findUser(name)) dsMigLite(name); }
    else {
      w = dsWalletOf(name); if (!w.has) throw new Error('試算表裡找不到錢包'); // 讀不到不能當成 0
      dsWalletSheet(e, w);
      if (j.L.length) { j.f = 1; dsLatePut(name, j); dsLedgerAppend(e, again ? dsLateNew(e, j.L) : j.L); } // 先記下「開始寫過」：中途斷掉，下次會先檢查哪些已經寫了
    }
    dsLateDone(name, j); return true;
  } catch (err) {
    try { var p = dsProps(), o = parse(p.getProperty('DS_MIR_ERR') || '') || {}; p.setProperty('DS_MIR_ERR', JSON.stringify({ c: (+o.c || 0) + 1, at: new Date().toISOString(), n: name, k: '補寫', m: String(err && err.message || err).slice(0, 200) })); } catch (e2) { }
    try { j.n = (+j.n || 0) + 1; if (j.n >= 5 || !dsLatePut(name, j)) { j.bad = 1; dsLateDone(name, j); } } catch (e3) { } // 一直失敗：不再重試，維持讀試算表，等 GM 重新同步
    return false;
  }
}
function dsLateNew(e, L) { // 去掉已經寫進雲端資料庫的紀錄
  var have = {}, ym = {}; L.forEach(function (x) { ym[dsYm(new Date(x.at))] = 1; });
  dsLedgerDocs(e).forEach(function (d) { if (ym[d.split('-')[1]]) ((dsReadFresh(e, d).data || {}).list || []).forEach(function (x) { have[dsLedgKey(x)] = 1; }); });
  return L.filter(function (x) { return !have[dsLedgKey(x)]; });
}
function dsLateRun(age) { // 定時工作：補寫所有排隊超過 age 毫秒的玩家
  var t0 = Date.now(), n = 0; dsProps().getKeys().forEach(function (k) {
    if (k.indexOf('DSL_') !== 0 || Date.now() - t0 > 100000) return; var name = k.slice(4), j = dsLateGet(name);
    if (j && Date.now() - (+j.t || 0) >= age) try { if (dsLateDo(name)) n++; } catch (e) { }
  }); return n;
}
function dsLateSync(name) { // 玩家每分鐘的同步：停手 30 秒後補寫自己的；順便幫一位已經離線的玩家補寫。鎖忙碌就下次再做
  var now = Date.now(), j = dsLateGet(name), who = j && (now - j.t >= DS_LATE_WAIT || now - j.t0 >= DS_LATE_OLD) ? name : '';
  if (!who) {
    if (dsCacheGet('dsl_chk')) return; try { dsCache().put('dsl_chk', '1', 120); } catch (e) { return; }
    who = dsProps().getKeys().filter(function (k) { if (k.indexOf('DSL_') !== 0) return false; var x = dsLateGet(k.slice(4)); return x && now - x.t >= DS_LATE_OLD; })[0]; if (!who) return; who = who.slice(4);
  }
  withLockTry(300, function () { return dsLateDo(who); });
}
function dsGone(name) { // 帳號被刪除：雲端資料保留，只標記；同名的新帳號會拿到新的 UID
  var reg = dsRegFresh(), id = reg.n[name]; if (!id || !reg.u[id]) return;
  reg.u[id].gone = new Date().toISOString(); delete reg.n[name]; dsRegSave(reg);
  dsCacheDel('ds_n_' + name); delete DS_MEM['n:' + name];
}

/* ---------- 試算表唯讀備份副本 ---------- */
function dsSnapshot() {
  var f = dsPrivate(DriveApp.getFileById(book().getId()).makeCopy('試算表唯讀備份_' + stamp(), dsFolder('BAK', true)));
  try { SpreadsheetApp.openById(f.getId()).getSheets().forEach(function (s) { var pt = s.protect(); pt.setDescription('唯讀備份：系統不會再使用這份資料，請不要修改'); pt.setWarningOnly(true); }); } catch (e) { }
  return { id: f.getId(), name: f.getName(), url: f.getUrl(), at: new Date().toISOString() };
}

/* ---------- 進度檔（系統/搬移進度.json）：一次一批，畫面自動接著做 ---------- */
function dsJobFile(make) {
  var p = dsProps(), id = p.getProperty('DS_JOB'), f;
  if (id) { try { f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (e) { } }
  if (!make) return null;
  f = dsPrivate(dsFolder('SYS', true).createFile('搬移進度.json', '{}', MimeType.PLAIN_TEXT)); p.setProperty('DS_JOB', f.getId());
  return f;
}
function dsJobs() { var f = dsJobFile(false); return (f && parse(f.getBlob().getDataAsString())) || {}; }
function dsJobsSave(o) { dsJobFile(true).setContent(JSON.stringify(o)); }
function dsJobPub(J) { return J ? { total: J.names.length, i: J.i, ok: J.ok, fail: J.fail, bad: J.bad || [], extra: J.extra || [], start: J.start, end: J.end || '', by: J.by, snap: J.snap || null } : null; }
function dsJobNew(g, kind) { return { kind: kind, names: dsUsers().list.slice(), i: 0, ok: 0, fail: [], bad: [], start: new Date().toISOString(), end: '', by: g.name }; }
function dsJobRun(g, J) {
  var t0 = Date.now(); if (J.i < J.names.length) dsPrefetch();
  while (J.i < J.names.length && Date.now() - t0 < DS_MIG_SEC * 1000) {
    var n = J.names[J.i];
    try {
      if (J.kind === 'mig') { dsMigOne(n); J.ok++; }
      else { var w = dsCheckOne(n); dsStaleSet(n, !!w.length); if (w.length) { if (J.bad.length < DS_LIST_MAX) J.bad.push({ n: n, w: w }); } else J.ok++; } // 比對不一致的玩家：讀取切換時改讀試算表
    } catch (err) { if (J.fail.length < DS_LIST_MAX) J.fail.push({ n: n, m: String(err && err.message || err).slice(0, 200) }); }
    J.i++; dsMemTrim(true);
  }
  if (J.i >= J.names.length && !J.end) {
    J.end = new Date().toISOString();
    if (J.kind !== 'mig' && !J.bad.length && !J.fail.length && dsStale()['*']) { dsProps().setProperty('DS_STALE', '{}'); DS_MEM.st = {}; } // 全部比對一致：清掉「全部改讀試算表」
    gmLog(g, J.kind === 'mig' ? '雲端資料庫搬移完成' : '雲端資料庫比對完成', DS_NAME, '第二階段', '', J.kind === 'mig' ? { 玩家: J.names.length, 成功: J.ok, 失敗: J.fail.length } : { 玩家: J.names.length, 一致: J.ok, 不一致: J.bad.length, 失敗: J.fail.length, 雲端多出: (J.extra || []).length });
  }
  return J;
}
function dsNeedReady() { if (!dsFolder('ROOT', false)) throw new Error('請先建立雲端資料庫並通過自我測試'); }
var DS_OPS2 = {
  migStart: function (g, b) { // 開始搬移：先做試算表唯讀備份、打開同步寫入
    dsNeedReady();
    var J = dsJobs(); if (J.mig && !J.mig.end && !b.force) throw new Error('搬移還在進行中，請按「繼續搬移」');
    var snap = dsSnapshot();
    dsProps().setProperty('DS_MIRROR', '1'); dsProps().setProperty('DS_MIR_AT', String(Date.now()));
    var M = dsJobNew(g, 'mig'); M.snap = snap; J.mig = M; dsJobsSave(J);
    gmLog(g, '開始搬移到雲端資料庫', DS_NAME, b.reason || '第二階段', '', { 玩家: M.names.length, 唯讀備份: snap.name });
    dsJobRun(g, M); dsJobsSave(J);
    return { success: true, job: dsJobPub(M) };
  },
  migStep: function (g) { var J = dsJobs(); if (!J.mig) throw new Error('還沒有開始搬移'); dsJobRun(g, J.mig); dsJobsSave(J); return { success: true, job: dsJobPub(J.mig) }; },
  chkStart: function (g) { // 逐筆比對（只讀，不會改任何資料）
    dsNeedReady();
    var J = dsJobs(), C = dsJobNew(g, 'chk'), reg = dsReg(), U = dsUsers().by;
    C.extra = Object.keys(reg.n).filter(function (n) { var x = reg.u[reg.n[n]]; return x && !x.test && !x.gone && !U[n]; }).slice(0, DS_LIST_MAX);
    J.chk = C; dsJobRun(g, C); dsJobsSave(J);
    return { success: true, job: dsJobPub(C) };
  },
  chkStep: function (g) { var J = dsJobs(); if (!J.chk) throw new Error('還沒有開始比對'); dsJobRun(g, J.chk); dsJobsSave(J); return { success: true, job: dsJobPub(J.chk) }; },
  resync: function (g, b) { // 重新同步指定的玩家（比對不一樣的）
    dsNeedReady();
    var names = [].concat(b.names || []).map(String).filter(function (n, i, L) { return n && L.indexOf(n) === i; }).slice(0, 30), ok = [], fail = [], t0 = Date.now();
    if (names.length) dsPrefetch();
    names.forEach(function (n) { if (Date.now() - t0 > DS_MIG_SEC * 1000) return fail.push({ n: n, m: '時間不夠，請再按一次' }); try { dsMigOne(n); ok.push(n); } catch (err) { fail.push({ n: n, m: String(err && err.message || err).slice(0, 200) }); } dsMemTrim(true); });
    if (ok.length) dsStaleSet(ok, false);
    var J = dsJobs(); if (J.chk && J.chk.bad) { J.chk.bad = J.chk.bad.filter(function (x) { return ok.indexOf(x.n) < 0; }); dsJobsSave(J); }
    gmLog(g, '雲端資料庫重新同步', ok.join('、') || '（沒有）', b.reason || '', '', { 成功: ok.length, 失敗: fail.length });
    return { success: true, ok: ok, fail: fail };
  },
  mirror: function (g, b) {
    dsNeedReady();
    var on = !!b.on; dsProps().setProperty('DS_MIRROR', on ? '1' : '0'); if (on) { dsProps().deleteProperty('DS_MIR_ERR'); dsProps().setProperty('DS_MIR_AT', String(Date.now())); }
    else if (dsReadMode() !== 'off') { dsProps().setProperty('DS_READ', 'off'); DS_MEM.rm = 'off'; gmLog(g, '雲端資料庫讀取切換', DS_NAME, '關閉同步寫入時自動改回讀試算表', DS_READ_MODES[dsReadMode()] || '', DS_READ_MODES.off); } // 不同步就不能讀雲端資料庫
    gmLog(g, on ? '打開雲端資料庫同步寫入' : '關閉雲端資料庫同步寫入', DS_NAME, b.reason || '', '', '');
    return { success: true, mirror: on };
  }
};
function dsStatus2(out) {
  out.mirror = dsMirrorOn(); out.mirErr = parse(dsProps().getProperty('DS_MIR_ERR') || '') || null;
  var J = dsJobs(); out.mig = dsJobPub(J.mig); out.chk = dsJobPub(J.chk);
  if (out.chk && out.chk.bad.length > 60) { out.chk.badN = out.chk.bad.length; out.chk.bad = out.chk.bad.slice(0, 60); }
  try { dsStatus3(out); } catch (e) { out.err3 = String(e && e.message || e); }
  try { dsStatus4(out); } catch (e) { out.err4 = String(e && e.message || e); }
}

/* ================= 第三階段：排行榜定時計算、雲端資料庫每日備份與還原（2026/12/25） =================
 * 1. 排行榜：每 10 分鐘把 4 個榜 × 總榜／週榜／月榜先算好，存成「系統/排行榜.json」；玩家看排行榜時直接讀。
 *    老師改了排行資料（分班、審核、公開設定）或超過 25 分鐘沒更新，就自動改回即時計算，不會看到錯的名次。
 * 2. 每日備份：每天清晨 4 點把每位玩家在雲端資料庫的所有文件壓縮備份到「星語雲端資料庫/備份/雲端資料庫備份_日期」，
 *    保留最近 DS_BAK_KEEP 份。玩家多、一次做不完時，1 分鐘後自動接著做。
 * 3. 還原：一次還原一位玩家。還原前先把他現在的資料另存一份「還原前_帳號_日期.json」，備份裡沒有的文件不會刪除。
 *    文件版本號會繼續往上加（不會倒回舊版本號），避免舊裝置用舊版本號蓋掉還原後的資料。
 * （存檔「只傳有變動的部分」在「星語魔法學院雲端.gs」的 uploadPatch 和 index.html。） */
var DS_RANK_MAXAGE = 25 * 60 * 1000; // 排行榜快照最久用多久
var DS_BAK_KEEP = 14;                // 每日備份保留幾份
var DS_BAK_PART = 8000000;           // 每個壓縮檔最多放約 8MB 的資料
var DS_BAK_STALE = 2 * 3600 * 1000;  // 備份做到一半超過 2 小時沒有完成：可以重新開始

function dsTrigOn(fn) { return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === fn; }); }
function dsTrigOff(fn) { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === fn) ScriptApp.deleteTrigger(t); }); }
function dsSysFile(prop, name, make) { // 系統資料夾裡用固定 ID 開的檔案
  var p = dsProps(), id = p.getProperty(prop), f;
  if (id) { try { f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (e) { } }
  if (!make) return null;
  f = dsPrivate(dsFolder('SYS', true).createFile(name, '{}', MimeType.PLAIN_TEXT)); p.setProperty(prop, f.getId());
  return f;
}

/* ---------- 排行榜定時計算 ---------- */
function dsRankBuild() {
  var t0 = Date.now(), out = { at: new Date().toISOString(), ver: rankVer(), k: { all: '', week: rankKey('week'), month: rankKey('month') }, lists: {} }, n = 0, pre = rankPre(); // 帳號和排行資料只讀一次，12 個榜共用
  RANK_CATS.forEach(function (cat) { ['all', 'week', 'month'].forEach(function (per) { var L = rankList(cat, per, out.k[per], false, pre); out.lists[cat + '|' + per] = L; n = Math.max(n, L.length); }); });
  var s = JSON.stringify(out);
  dsSysFile('DS_RANK', '排行榜.json', true).setContent(s);
  DS_MEM.rank = out;
  var c = txCache(); if (c) Object.keys(out.lists).forEach(function (k) { var x = k.split('|'); try { c.put('rank_' + x[0] + '_' + x[1] + '_' + out.k[x[1]] + '_' + out.ver, JSON.stringify(out.lists[k]), RANK_CACHE_SEC); } catch (e) { } });
  var info = { at: out.at, n: n, kb: Math.round(s.length / 1024), ms: Date.now() - t0 };
  dsProps().setProperty('DS_RANK_AT', JSON.stringify(info));
  return info;
}
/** 玩家看排行榜時用（星語魔法學院雲端.gs 的 rankCached 會先找這裡）；快照不能用就回傳 null，改回即時計算 */
function dsRankSnap(cat, per, key) {
  var S = DS_MEM.rank;
  if (!S) { var f = dsSysFile('DS_RANK', '', false); if (!f) return null; S = DS_MEM.rank = parse(f.getBlob().getDataAsString()) || {}; }
  if (S.ver !== rankVer() || !S.at || Date.now() - new Date(S.at).getTime() > DS_RANK_MAXAGE || (S.k || {})[per] !== key) return null;
  return (S.lists || {})[cat + '|' + per] || null;
}
function dsRankTick() { // 計時器每 10 分鐘執行
  try { dsLateRun(60000); } catch (e) { }
  try { dsRankBuild(); } catch (e) { try { gmLog({ name: '系統', role: '' }, '排行榜定時計算失敗', '', String(e && e.message || e), '', ''); } catch (e2) { } }
}

/* ---------- 雲端資料庫每日備份 ---------- */
function dsBakFolders() { var out = [], it = dsFolder('BAK', true).getFolders(); while (it.hasNext()) { var f = it.next(); if (/^雲端資料庫備份_/.test(f.getName())) out.push(f); } return out.sort(function (a, b) { return b.getName().localeCompare(a.getName()); }); }
function dsZipPut(folder, name, str) { return dsPrivate(folder.createFile(Utilities.zip([Utilities.newBlob(str, 'application/json', name)], name + '.zip'))); }
function dsZipGet(folder, name) {
  var it = folder.getFilesByName(name + '.zip'); if (!it.hasNext()) throw new Error('備份裡找不到 ' + name);
  return parse(Utilities.unzip(it.next().getBlob())[0].getDataAsString());
}
function dsBakNew(by) {
  var reg = dsRegFresh(), st = stamp(), f = dsPrivate(dsFolder('BAK', true).createFolder('雲端資料庫備份_' + st));
  dsZipPut(f, '索引.json', JSON.stringify(reg));
  return { stamp: st, fid: f.getId(), ids: Object.keys(reg.u).filter(function (k) { return !reg.u[k].test; }), i: 0, ok: 0, part: 0, who: {}, fail: [], start: new Date().toISOString(), end: '', by: by };
}
function dsBakRun(J, sec) {
  var t0 = Date.now(), reg = dsReg(), folder = DriveApp.getFolderById(J.fid), buf = [], len = 0;
  var flush = function () { if (!buf.length) return; J.part++; dsZipPut(folder, 'part-' + J.part + '.json', '{"players":{' + buf.join(',') + '}}'); buf = []; len = 0; };
  while (J.i < J.ids.length && Date.now() - t0 < sec * 1000) {
    var id = J.ids[J.i], x = reg.u[id];
    try {
      if (x) {
        var docs = {};
        dsLocked(function () { Object.keys(x.d || {}).forEach(function (doc) { docs[doc] = parse(DriveApp.getFileById(x.d[doc]).getBlob().getDataAsString()); }); }); // 同一位玩家的文件在鎖裡一起讀，錢包和交易紀錄才會對得上
        var s = JSON.stringify(id) + ':' + JSON.stringify({ n: x.n, gone: x.gone || '', docs: docs });
        buf.push(s); len += s.length; J.who[id] = [x.n, J.part + 1, x.gone ? 1 : 0]; J.ok++;
        if (len > DS_BAK_PART) flush();
      }
    } catch (err) { if (J.fail.length < DS_LIST_MAX) J.fail.push({ n: x ? x.n : id, m: String(err && err.message || err).slice(0, 200) }); }
    J.i++;
  }
  flush();
  if (J.i >= J.ids.length && !J.end) {
    J.end = new Date().toISOString();
    var man = { app: DS_NAME, at: J.end, start: J.start, by: J.by, players: J.ok, parts: J.part, who: J.who, fail: J.fail };
    dsPrivate(folder.createFile('完成.json', JSON.stringify(man), MimeType.PLAIN_TEXT));
    dsProps().setProperty('DS_BAK_LAST', JSON.stringify({ at: J.end, name: folder.getName(), players: J.ok, fail: J.fail.length, by: J.by }));
    dsBakFolders().slice(DS_BAK_KEEP).forEach(function (f) { f.setTrashed(true); }); // 只留最近幾份（丟到垃圾桶，30 天內還能救回）
    gmLog({ name: J.by, role: '' }, '雲端資料庫備份完成', folder.getName(), '第三階段', '', { 玩家: J.ok, 壓縮檔: J.part, 失敗: J.fail.length });
  }
  return J;
}
function dsBakPub(J) { return J ? { total: J.ids.length, i: J.i, ok: J.ok, fail: J.fail, start: J.start, end: J.end || '', by: J.by, name: '雲端資料庫備份_' + J.stamp } : null; }
function dsBakBusy(J) { return J && !J.end && Date.now() - new Date(J.start).getTime() < DS_BAK_STALE; }
/** 計時器：每天清晨 4 點 */
function dsDailyBak() {
  if (!dsFolder('ROOT', false)) return;
  try { dsLateRun(0); } catch (e) { } // 備份前先把排隊的副本寫好
  var J = dsJobs(); if (!dsBakBusy(J.bak)) { J.bak = dsBakNew('系統'); dsJobsSave(J); }
  dsBakCont(true);
}
function dsBakCont(first) {
  if (!first) dsTrigOff('dsBakCont');
  var J = dsJobs(); if (!J.bak || J.bak.end) return;
  try { dsBakRun(J.bak, 270); } finally { dsJobsSave(J); }
  if (!J.bak.end) ScriptApp.newTrigger('dsBakCont').timeBased().after(60000).create(); // 還沒做完：1 分鐘後接著做
}

/* ---------- 還原一位玩家 ---------- */
function dsBakOpen(id) {
  var f; try { f = DriveApp.getFolderById(String(id)); } catch (e) { throw new Error('找不到這份備份'); }
  var ps = f.getParents(), bid = dsFolder('BAK', true).getId(), ok = false;
  while (ps.hasNext()) if (ps.next().getId() === bid) ok = true;
  if (!ok || !/^雲端資料庫備份_/.test(f.getName())) throw new Error('這個資料夾不是雲端資料庫備份');
  var it = f.getFilesByName('完成.json'); if (!it.hasNext()) throw new Error('這份備份沒有完成，不能用來還原');
  var man = parse(it.next().getBlob().getDataAsString()); if (!man || !man.who) throw new Error('備份清單格式不對');
  return { f: f, man: man };
}
function dsBakFind(B, name) { // 同名的帳號：優先用還在的那一個
  var c = Object.keys(B.man.who).filter(function (k) { return B.man.who[k][0] === name; }).sort(function (a, b) { return B.man.who[a][2] - B.man.who[b][2]; })[0];
  if (!c) throw new Error('這份備份裡沒有「' + name + '」');
  var P = (dsZipGet(B.f, 'part-' + B.man.who[c][1] + '.json') || {}).players || {}, x = P[c];
  if (!x) throw new Error('備份檔裡讀不到「' + name + '」的資料');
  return x;
}
function dsDocBrief(o) { return o ? { v: +o.v || 0, at: o.at || '', kb: Math.round(JSON.stringify(o).length / 1024 * 10) / 10 } : null; }
function dsBakPeek(id, name) {
  var B = dsBakOpen(id), x = dsBakFind(B, name), e = dsPlayer(name, false), out = [];
  Object.keys(x.docs || {}).sort().forEach(function (doc) { out.push({ doc: doc, bak: dsDocBrief(x.docs[doc]), now: e && e.d[doc] ? dsDocBrief(dsRead(e, doc)) : null }); });
  return { success: true, name: name, at: B.man.at, gone: x.gone || '', docs: out };
}
function dsBakRestore(g, id, name, reason) {
  var B = dsBakOpen(id), x = dsBakFind(B, name), done = []; dsLateDo(name);
  var safe = dsLocked(function () {
    var e0 = dsPlayer(name, false), cur = {};
    if (e0) Object.keys(e0.d || {}).forEach(function (doc) { cur[doc] = dsReadFresh(e0, doc); });
    var sf = dsPrivate(dsFolder('BAK', true).createFile('還原前_' + name + '_' + stamp() + '.json', JSON.stringify({ app: DS_NAME, at: new Date().toISOString(), by: g.name, name: name, uid: e0 ? e0.uid : '', docs: cur }), MimeType.PLAIN_TEXT));
    var e = dsPlayer(name, true);
    Object.keys(x.docs || {}).forEach(function (doc) { var o = x.docs[doc]; if (!dsDocOk(doc) || !o || !o.data) return; dsPut(e, doc, o.data); done.push(doc); });
    return sf.getName();
  });
  dsStaleSet(name, true); // 雲端資料庫還原後和試算表不一樣：讀取切換時這位玩家改讀試算表
  gmLog(g, '還原雲端資料庫玩家資料', name, reason || '', { 備份: B.f.getName() }, { 還原的文件: done.join('、'), 還原前另存: safe });
  return { success: true, docs: done, safe: safe };
}

/* ---------- GM 動作與狀態 ---------- */
DS_OPS2.rankTrig = function (g, b) {
  dsNeedReady(); var on = !!b.on; dsTrigOff('dsRankTick');
  if (on) { ScriptApp.newTrigger('dsRankTick').timeBased().everyMinutes(10).create(); dsRankBuild(); }
  gmLog(g, on ? '打開排行榜定時計算' : '關閉排行榜定時計算', DS_NAME, b.reason || '', '', '');
  return { success: true, on: on };
};
DS_OPS2.rankNow = function (g) { dsNeedReady(); return { success: true, info: dsRankBuild() }; };
DS_OPS2.bakTrig = function (g, b) {
  dsNeedReady(); var on = !!b.on; dsTrigOff('dsDailyBak');
  if (on) ScriptApp.newTrigger('dsDailyBak').timeBased().everyDays(1).atHour(4).create();
  gmLog(g, on ? '打開雲端資料庫每日備份' : '關閉雲端資料庫每日備份', DS_NAME, b.reason || '', '', '');
  return { success: true, on: on };
};
DS_OPS2.bakStart = function (g) {
  dsNeedReady(); var J = dsJobs();
  if (dsBakBusy(J.bak)) throw new Error('備份還在進行中，請按「繼續備份」');
  J.bak = dsBakNew(g.name); dsBakRun(J.bak, DS_MIG_SEC); dsJobsSave(J);
  return { success: true, job: dsBakPub(J.bak) };
};
DS_OPS2.bakStep = function (g) { var J = dsJobs(); if (!J.bak) throw new Error('還沒有開始備份'); if (!J.bak.end) { dsBakRun(J.bak, DS_MIG_SEC); dsJobsSave(J); } return { success: true, job: dsBakPub(J.bak) }; };
DS_OPS2.bakList = function () {
  dsNeedReady();
  return { success: true, list: dsBakFolders().slice(0, 30).map(function (f) {
    var it = f.getFilesByName('完成.json'), man = it.hasNext() ? parse(it.next().getBlob().getDataAsString()) || {} : null, sz = 0, fs = f.getFiles();
    while (fs.hasNext()) sz += fs.next().getSize();
    return { id: f.getId(), name: f.getName(), at: man ? man.at : iso(f.getDateCreated()), done: !!man, players: man ? man.players : 0, fail: man ? (man.fail || []).length : 0, by: man ? man.by : '', size: sz, url: f.getUrl() };
  }) };
};
DS_OPS2.bakPeek = function (g, b) { dsNeedReady(); return dsBakPeek(b.id, String(b.name || '')); };
DS_OPS2.bakRestore = function (g, b) {
  dsNeedReady(); var name = String(b.name || ''); if (!name) throw new Error('請輸入要還原的帳號');
  if (!String(b.reason || '').trim()) throw new Error('請寫還原的原因');
  return dsBakRestore(g, b.id, name, String(b.reason).slice(0, 200));
};
function dsStatus3(out) {
  var J = dsJobs();
  out.p3 = { rankOn: dsTrigOn('dsRankTick'), rank: parse(dsProps().getProperty('DS_RANK_AT') || '') || null,
    bakOn: dsTrigOn('dsDailyBak'), bak: dsBakPub(J.bak), bakLast: parse(dsProps().getProperty('DS_BAK_LAST') || '') || null, keep: DS_BAK_KEEP };
}


/* ================= 讀取切換（2026/12/25） =================
 * 開關：指令碼屬性 DS_READ ＝ off（讀試算表）／shadow（試跑：照樣用試算表，另外讀雲端資料庫比對，不一樣就記下來）／on（正式：讀雲端資料庫）。
 * 只切換「沒有拿鎖的讀取」：玩家定時檢查、下載存檔、看錢包、老師查看資料等。
 * 會改到存檔或錢包的動作一定在鎖裡面，那些仍然讀試算表（試算表還是正式資料，雲端資料庫是同步寫入的副本），所以不會因為副本慢一步而算錯錢。
 * 以下情況自動改讀試算表：同步寫入關閉、這位玩家的同步寫入失敗過／比對不一致／從備份還原過（DS_STALE，重新同步或比對一致後恢復）、
 * 雲端資料庫還沒有這位玩家的資料、讀雲端資料庫時發生錯誤（記在 DS_READ_ERR）。
 * 「星語魔法學院雲端.gs」的 loadSave、getWallet 會呼叫 dsReadPick；loadSaveSheet、getWalletSheet 永遠讀試算表（搬移、比對用這兩個）。 */
var DS_READ_MODES = { off: '讀試算表', shadow: '試跑（讀試算表＋比對）', on: '讀雲端資料庫' };
var DS_STALE_MAX = 150; // 太多玩家要改讀試算表時，乾脆全部改讀試算表
function dsSheetSave(n) { return typeof loadSaveSheet === 'function' ? loadSaveSheet(n) : loadSave(n); }
function dsSheetWallet(n) { return typeof getWalletSheet === 'function' ? getWalletSheet(n) : getWallet(n); }
function dsReadMode() { if (DS_MEM.rm === undefined) { var m = dsProps().getProperty('DS_READ') || 'off'; DS_MEM.rm = DS_READ_MODES[m] ? m : 'off'; } return DS_MEM.rm; }
function dsStale() { if (!DS_MEM.st) DS_MEM.st = parse(dsProps().getProperty('DS_STALE') || '') || {}; return DS_MEM.st; }
function dsStaleSet(names, on) {
  try {
    var p = dsProps(), o = parse(p.getProperty('DS_STALE') || '') || {}, ch = false, now = new Date().toISOString();
    [].concat(names).forEach(function (n) { n = String(n || ''); if (!n) return; if (on && !o[n]) { o[n] = now; ch = true; } else if (!on && o[n]) { delete o[n]; ch = true; } });
    if (Object.keys(o).length > DS_STALE_MAX) { o = { '*': now }; ch = true; }
    if (ch) p.setProperty('DS_STALE', JSON.stringify(o));
    DS_MEM.st = o;
  } catch (e) { }
}
function dsDocAs(kind, o) { // 雲端資料庫的文件 → 和試算表一樣的格式；undefined＝沒辦法判斷（改讀試算表）
  if (!o || !o.v) return undefined;
  var d = o.data || {};
  if (kind === 'save') return { rev: +d.rev || 0, at: String(d.at || ''), data: d.data && typeof d.data === 'object' ? d.data : {} };
  if (!d.bal || typeof d.bal !== 'object') return undefined;
  if (!(+d.at > 0)) return null; // 試算表裡沒有錢包
  var w = {}; WALLET_KEYS.forEach(function (k) { w[k] = +d.bal[k] || 0; });
  return { row: 0, wallet: w, at: +d.at, ds: 1 }; // row 0：要寫入時 putWallet 會自己去試算表找列
}
function dsSameRead(kind, a, b) {
  if (kind === 'save') return !!a && !!b && (+a.rev || 0) === (+b.rev || 0) && saveHash(a.data || {}) === saveHash(b.data || {});
  if (!a || !b) return !a && !b;
  return +a.at === +b.at && WALLET_KEYS.every(function (k) { return (+a.wallet[k] || 0) === (+b.wallet[k] || 0); });
}
function dsReadNote(prop, o) { try { var p = dsProps(), x = parse(p.getProperty(prop) || '') || {}; x.c = (+x.c || 0) + 1; x.at = new Date().toISOString(); Object.keys(o).forEach(function (k) { x[k] = o[k]; }); p.setProperty(prop, JSON.stringify(x)); } catch (e) { } }
function dsReadCount(k) { var c = dsCache(); if (!c) return; try { var key = 'ds_rc_' + k + '_' + dsYm() + Utilities.formatDate(new Date(), 'Asia/Taipei', 'dd'); c.put(key, String((+c.get(key) || 0) + 1), DS_CACHE_SEC); } catch (e) { } }
function dsReadCounts() { var c = dsCache(), o = {}; if (!c) return o; var day = dsYm() + Utilities.formatDate(new Date(), 'Asia/Taipei', 'dd'); ['ds', 'sheet', 'shadow'].forEach(function (k) { try { o[k] = +c.get('ds_rc_' + k + '_' + day) || 0; } catch (e) { o[k] = 0; } }); return o; }
/** loadSave／getWallet 呼叫：kind＝save／wallet，sheetFn＝讀試算表的函式 */
function dsReadPick(kind, name, sheetFn) {
  var m = 'off';
  try { m = dsReadMode(); } catch (e) { }
  if (m === 'off' || (typeof LOCK_DEPTH !== 'undefined' && LOCK_DEPTH) || !name || String(name) === DS_TEST_NAME) return sheetFn(name);
  name = String(name);
  var doc = kind === 'save' ? 'save-astra' : 'wallet', ds, e;
  try {
    if (!dsMirrorOn()) return sheetFn(name);
    var st = dsStale(); if (st['*'] || st[name]) { dsReadCount('sheet'); return sheetFn(name); }
    e = dsPlayer(name, false); if (!e || !e.d || !e.d[doc]) { dsReadCount('sheet'); return sheetFn(name); }
    ds = dsDocAs(kind, dsRead(e, doc));
  } catch (err) { dsReadNote('DS_READ_ERR', { n: name, k: kind, m: String(err && err.message || err).slice(0, 200) }); return sheetFn(name); }
  if (ds === undefined) { dsReadCount('sheet'); return sheetFn(name); }
  if (m === 'on') { dsReadCount('ds'); return ds; }
  var sh = sheetFn(name); dsReadCount('shadow'); // 試跑：照樣回傳試算表的資料
  try {
    if (!dsSameRead(kind, sh, ds)) { // 可能剛好有人在寫：重新讀一次兩邊再比
      var sh2 = sheetFn(name), ds2 = dsDocAs(kind, dsReadFresh(e, doc));
      if (!dsSameRead(kind, sh2, ds2)) {
        dsStaleSet(name, true);
        var o = parse(dsProps().getProperty('DS_SHADOW') || '') || { since: new Date().toISOString(), bad: 0, last: [] };
        o.bad = (+o.bad || 0) + 1; o.last = [{ at: new Date().toISOString(), n: name, k: kind === 'save' ? '存檔' : '錢包', why: kind === 'save' ? '試算表第 ' + ((sh2 || {}).rev || 0) + ' 版、雲端第 ' + ((ds2 || {}).rev || 0) + ' 版' : '試算表 ' + ((sh2 || {}).at || 0) + '、雲端 ' + ((ds2 || {}).at || 0) }].concat(o.last || []).slice(0, 15);
        dsProps().setProperty('DS_SHADOW', JSON.stringify(o));
      }
      return sh2;
    }
  } catch (err) { dsReadNote('DS_READ_ERR', { n: name, k: kind, m: String(err && err.message || err).slice(0, 200) }); }
  return sh;
}
DS_OPS2.readMode = function (g, b) {
  dsNeedReady();
  var m = String(b.mode || 'off'), old = dsReadMode(), p = dsProps();
  if (!DS_READ_MODES[m]) throw new Error('沒有這個讀取方式');
  if (typeof loadSaveSheet !== 'function' || typeof getWalletSheet !== 'function') throw new Error('請先把最新的「星語魔法學院雲端.gs」貼進 Apps Script 並部署新版本，才能切換讀取');
  if (m !== 'off' && !dsMirrorOn()) throw new Error('請先打開同步寫入');
  if (m === 'on') {
    var C = dsJobs().chk, ma = +p.getProperty('DS_MIR_AT') || 0;
    if (!C || !C.end) throw new Error('請先完成一次逐筆比對');
    if (C.bad.length || C.fail.length) throw new Error('上次逐筆比對還有不一致或失敗的玩家：請先重新同步，再比對一次');
    if (new Date(C.start).getTime() < ma) throw new Error('同步寫入在上次比對之後重新打開過，請再執行一次逐筆比對');
    if (Date.now() - new Date(C.end).getTime() > 7 * 864e5) throw new Error('上次逐筆比對已經超過 7 天，請再執行一次');
    if (old !== 'on' && !dsPerfFresh()) throw new Error('請先在「✅ 發布前檢查」執行效能與一致性測試（3 天內、全部正常），再正式切換');
    var st = parse(p.getProperty('DS_STALE') || '') || {}; if (st['*']) { p.setProperty('DS_STALE', '{}'); DS_MEM.st = {}; } // 剛比對全部一致：清掉「全部改讀試算表」
  }
  if (m === 'shadow' && old !== 'shadow') p.setProperty('DS_SHADOW', JSON.stringify({ since: new Date().toISOString(), bad: 0, last: [] }));
  if (m !== old) p.deleteProperty('DS_READ_ERR');
  p.setProperty('DS_READ', m); DS_MEM.rm = m;
  gmLog(g, '雲端資料庫讀取切換', DS_NAME, b.reason || '', DS_READ_MODES[old], DS_READ_MODES[m]);
  return { success: true, mode: m };
};
function dsStatus4(out) {
  var p = dsProps(), st = parse(p.getProperty('DS_STALE') || '') || {};
  out.rd = { mode: dsReadMode(), modes: DS_READ_MODES, ready: typeof loadSaveSheet === 'function' && typeof getWalletSheet === 'function',
    shadow: parse(p.getProperty('DS_SHADOW') || '') || null, err: parse(p.getProperty('DS_READ_ERR') || '') || null,
    all: !!st['*'], stale: Object.keys(st).filter(function (k) { return k !== '*'; }).slice(0, 40), staleN: Object.keys(st).filter(function (k) { return k !== '*'; }).length, today: dsReadCounts() };
  try { dsRelease(out); } catch (e) { out.err7 = String(e && e.message || e); } // 第七階段：發布前檢查
}


/* ================= 第七階段：發布前檢查（效能＋資料一致性）（2026/12/25） =================
 * 「完成效能及資料一致性測試後才正式發布」：
 * 1. 效能測試（只讀）：平均抽最多 DS_PERF_N 位玩家，分別計時「讀試算表」和「讀雲端資料庫」（直接讀 Drive、讀快取）的存檔與錢包，
 *    同時比對兩邊內容是否一樣、交易編號有沒有重複、玩家資料夾和檔案有沒有被公開分享。結果存在指令碼屬性 DS_PERF。
 * 2. 發布檢查表：自我測試、搬移、同步寫入、逐筆比對、試跑、讀取錯誤、效能測試、每日備份、唯讀備份……逐項列出。
 * 3. 「正式切換」（DS_READ＝on）多一個條件：3 天內做過效能測試，而且沒有發現不一致、公開分享或重複交易編號。 */
var DS_PERF_N = 8;            // 效能測試抽幾位玩家
var DS_PERF_SEC = 40;         // 效能測試最多跑幾秒
var DS_PERF_KEEP = 3 * 864e5; // 效能測試結果幾天內有效（正式切換用）
function dsMs(fn) { var t = Date.now(), v = fn(); return { ms: Date.now() - t, v: v }; }
function dsPerfPick(list, n) { if (list.length <= n) return list.slice(); var out = []; for (var i = 0; i < n; i++) out.push(list[Math.floor(i * list.length / n)]); return out; } // 平均分散地抽
function dsPerfRun(g) {
  var t0 = Date.now(), S = { ss: [], sw: [], ds: [], dw: [], cs: [], cw: [] }, bad = [], dup = [], priv = [], miss = [], skip = 0;
  var chk = function (what, x) { if (!dsIsPrivate(x)) priv.push(what); };
  ['ROOT', 'SYS', 'PLY', 'BAK'].forEach(function (k) { var f = dsFolder(k, false); if (f) chk({ ROOT: '資料庫', SYS: '系統資料夾', PLY: '玩家資料夾', BAK: '備份資料夾' }[k], f); });
  var rf = dsRegFile(false); if (rf) chk('索引', rf);
  var RL = {}; rows('user').forEach(function (r) { RL[String(r[0])] = String(r[4] || 'player'); });
  var U = dsUsers().list.filter(function (n) { return RL[n] !== undefined && !PERMS[RL[n]]; }), pick = dsPerfPick(U, DS_PERF_N), done = 0;
  pick.forEach(function (n) {
    if (Date.now() - t0 > DS_PERF_SEC * 1000) { skip++; return; }
    var e = dsPlayer(n, false); if (!e || !e.d || !e.d['save-astra'] || !e.d.wallet) { miss.push(n); return; }
    dsLateDo(n); var a = dsMs(function () { return dsSheetSave(n); }), b = dsMs(function () { return dsSheetWallet(n); });
    var c = dsMs(function () { return dsReadFresh(e, 'save-astra'); }), d = dsMs(function () { return dsReadFresh(e, 'wallet'); });
    delete DS_MEM['d:' + e.d['save-astra']]; delete DS_MEM['d:' + e.d.wallet];
    var c2 = dsMs(function () { return dsRead(e, 'save-astra'); }), d2 = dsMs(function () { return dsRead(e, 'wallet'); });
    S.ss.push(a.ms); S.sw.push(b.ms); S.ds.push(c.ms); S.dw.push(d.ms); S.cs.push(c2.ms); S.cw.push(d2.ms); done++;
    [['save', '存檔', a.v, c.v], ['wallet', '錢包', b.v, d.v]].forEach(function (x) {
      if (dsSameRead(x[0], x[2], dsDocAs(x[0], x[3]))) return;
      var again = x[0] === 'save' ? dsSheetSave(n) : dsSheetWallet(n); // 可能剛好有人在寫：重新讀一次再比
      if (!dsSameRead(x[0], again, dsDocAs(x[0], dsReadFresh(e, x[0] === 'save' ? 'save-astra' : 'wallet')))) bad.push({ n: n, k: x[1] });
    });
    var tx = ((d.v || {}).data || {}).tx; if (Array.isArray(tx)) { var seen = {}, dd = 0; tx.forEach(function (t) { if (seen[t]) dd++; seen[t] = 1; }); if (dd) dup.push({ n: n, c: dd }); }
    try { chk(n + ' 的資料夾', DriveApp.getFolderById(e.f)); chk(n + ' 的錢包檔', DriveApp.getFileById(e.d.wallet)); chk(n + ' 的存檔檔', DriveApp.getFileById(e.d['save-astra'])); } catch (err) { priv.push(n + '（讀不到檔案：' + String(err && err.message || err).slice(0, 80) + '）'); }
    dsMemTrim(true);
  });
  var avg = function (L) { return L.length ? Math.round(L.reduce(function (s, x) { return s + x; }, 0) / L.length) : 0; }, mx = function (L) { return L.length ? Math.max.apply(null, L) : 0; };
  var R = { at: new Date().toISOString(), by: g.name, total: U.length, n: done, miss: miss.slice(0, 20), skip: skip, ms: Date.now() - t0,
    avg: { ss: avg(S.ss), sw: avg(S.sw), ds: avg(S.ds), dw: avg(S.dw), cs: avg(S.cs), cw: avg(S.cw) }, max: { ss: mx(S.ss), sw: mx(S.sw), ds: mx(S.ds), dw: mx(S.dw), cs: mx(S.cs), cw: mx(S.cw) },
    bad: bad.slice(0, 20), dup: dup.slice(0, 20), priv: priv.slice(0, 20) };
  R.ok = done > 0 && !bad.length && !dup.length && !priv.length;
  dsProps().setProperty('DS_PERF', JSON.stringify(R));
  if (bad.length) dsStaleSet(bad.map(function (x) { return x.n; }), true); // 不一致的玩家先改讀試算表，重新同步後恢復
  gmLog(g, '雲端資料庫效能與一致性測試', DS_NAME, R.ok ? '全部正常' : '有問題', '', { 測試玩家: done, 不一致: bad.length, 重複交易編號: dup.length, 公開分享: priv.length, 讀試算表毫秒: R.avg.ss + R.avg.sw, 讀雲端毫秒: R.avg.ds + R.avg.dw });
  return R;
}
DS_OPS2.perf = function (g) { dsNeedReady(); return { success: true, perf: dsPerfRun(g) }; };
function dsPerfFresh() { var R = parse(dsProps().getProperty('DS_PERF') || ''); return R && R.ok && Date.now() - new Date(R.at).getTime() <= DS_PERF_KEEP ? R : null; }
function dsRelease(out) {
  var p = dsProps(), J = dsJobs(), M = J.mig, C = J.chk, rd = out.rd || {}, now = Date.now(), list = [];
  var add = function (ok, t, d) { list.push({ ok: ok, t: t, d: d || '' }); }, ago = function (iso) { return iso ? now - new Date(iso).getTime() : Infinity; };
  var T = parse(p.getProperty('DS_LAST_TEST') || '');
  add(!!(T && T.ok), '雲端資料庫自我測試通過', T ? (T.ok ? '' : '上次沒有全部通過') + '（' + String(T.at).slice(0, 10) + '）' : '還沒有做過');
  add(!!(M && M.end && !M.fail.length), '試算表資料已搬移', !M ? '還沒有開始' : !M.end ? '還在進行中' : M.fail.length ? M.fail.length + ' 位失敗' : M.ok + ' 位');
  add(!!(M && M.snap), '試算表唯讀備份', M && M.snap ? M.snap.name : '搬移時會自動建立');
  var me = parse(p.getProperty('DS_MIR_ERR') || '');
  add(dsMirrorOn() ? (me ? 'warn' : true) : false, '同步寫入開啟', !dsMirrorOn() ? '目前關閉' : me ? '曾經寫入失敗 ' + (me.c || 1) + ' 次（那些玩家會自動改讀試算表，重新同步後恢復）' : '');
  var ma = +p.getProperty('DS_MIR_AT') || 0, cOk = !!(C && C.end && !C.bad.length && !C.fail.length && new Date(C.start).getTime() >= ma && ago(C.end) <= 7 * 864e5);
  add(cOk, '逐筆比對全部一致（7 天內）', !C || !C.end ? '還沒有完成比對' : C.bad.length || C.fail.length ? (C.bad.length + C.fail.length) + ' 位不一致或失敗' : new Date(C.start).getTime() < ma ? '比對之後重新打開過同步寫入，要再比對一次' : ago(C.end) > 7 * 864e5 ? '已經超過 7 天' : C.ok + ' 位一致');
  var sd = rd.shadow;
  add(!sd ? false : sd.bad ? false : rd.mode === 'on' || ago(sd.since) >= 864e5 ? true : 'warn', '試跑至少 1 天沒有發現不一樣', !sd ? '還沒有試跑' : sd.bad ? '發現 ' + sd.bad + ' 次不一樣' : '從 ' + String(sd.since).slice(0, 16).replace('T', ' ') + ' 開始' + (rd.mode !== 'on' && ago(sd.since) < 864e5 ? '（還不滿 1 天）' : ''));
  add(!rd.err, '讀雲端資料庫沒有錯誤', rd.err ? rd.err.c + ' 次，最近：' + rd.err.m : '');
  var P = parse(p.getProperty('DS_PERF') || ''), pOld = !P || ago(P.at) > DS_PERF_KEEP;
  add(P && P.ok && !pOld ? true : false, '效能與一致性測試通過（3 天內）', !P ? '還沒有測試' : !P.ok ? '上次測試發現問題' : pOld ? '已經超過 3 天，請再測一次' : '讀雲端約 ' + (P.avg.cs + P.avg.cw) + ' 毫秒（快取）／' + (P.avg.ds + P.avg.dw) + ' 毫秒（直接讀），讀試算表約 ' + (P.avg.ss + P.avg.sw) + ' 毫秒');
  var bl = parse(p.getProperty('DS_BAK_LAST') || '');
  add(dsTrigOn('dsDailyBak') ? (bl && ago(bl.at) <= 2 * 864e5 ? true : 'warn') : false, '雲端資料庫每日備份', !dsTrigOn('dsDailyBak') ? '每日備份沒有打開' : bl ? '最近一次 ' + String(bl.at).slice(0, 16).replace('T', ' ') : '還沒有完成第一次備份');
  add(dsTrigOn('dsRankTick') ? true : 'warn', '排行榜定時計算', dsTrigOn('dsRankTick') ? '' : '沒有打開（不影響資料，只是排行榜比較慢）');
  add(!!rd.ready, '主程式（星語魔法學院雲端.gs）是最新版', rd.ready ? '' : '請貼上最新的主程式並部署新版本');
  out.rel = { list: list, ready: list.every(function (x) { return x.ok !== false; }), perf: P || null, mode: rd.mode || 'off' };
}
