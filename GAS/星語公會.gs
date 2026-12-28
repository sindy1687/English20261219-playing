/**
 * 星辰公會（Astra Guild）後端　第一階段（2026/12/26）
 * ---------------------------------------------------------------
 * 資料放在 Firebase Firestore，但網頁端完全不能直接讀寫（firestore.rules 全部拒絕）：
 *   網頁 → Apps Script（檢查登入憑證、職位、等級、冷卻時間）→ 用服務帳戶以「交易」寫入 Firestore。
 * 這個網站的帳號是 Apps Script 自己驗證的，還沒有改用 Firebase Authentication，
 * 所以玩家唯一識別碼（uid）使用雲端發的「星語 ID」。日後改用 Firebase 登入時，可以用同一個值簽發自訂憑證。
 *
 * 指令碼屬性（Apps Script → 專案設定 → 指令碼屬性）：
 *   GUILD_SA       Firebase 服務帳戶的 JSON 全文（私密金鑰只放這裡，不要貼到 GitHub 或聊天室）
 *   GUILD_MODE     live＝正式模式；其他或沒有設定＝測試模式（集合名稱加上 test_、建立公會不扣金幣）
 *   GUILD_TESTERS  測試模式可以使用的帳號，用逗號分開；*＝全部玩家；沒有設定＝沒有人
 *
 * 集合（測試模式前面都加 test_）：
 *   guilds/{公會編號}                 公會本體（職位名單 leader／vice／elder 也在這裡，權限只看這裡）
 *   guilds/{公會編號}/members/{uid}    成員
 *   guilds/{公會編號}/applications/{uid} 入會申請
 *   guilds/{公會編號}/logs/{id}        公會紀錄
 *   guildMemberships/{uid}            玩家目前的公會、冷卻時間、自己的申請與收到的邀請
 *   guildNames/{名稱}                  公會名稱登記（保證不重複）
 *   guildConfig/main                  開放條件（沒有就用 GD_DEF）
 * 不存玩家帳號、真實姓名、電子郵件；只存星語 ID 和角色名稱。
 *
 * 這個檔案要和「星語魔法學院雲端.gs」放在同一個 Apps Script 專案。貼上後先執行 guildSetupCheck，再執行 guildSelfTest。
 */
var GD_DEF = { on: true, minJoin: 5, minCreate: 10, cost: 30000, coolH: 24, maxApps: 5, invDays: 7, inviteMax: 10 };
var GD_CAP = [[1, 20], [3, 25], [5, 30], [8, 35], [10, 40], [15, 45], [20, 50]]; // 等級 → 成員上限
var GD_ROLE_MAX = { vice: 2, elder: 4 };
var GD_ROLE_N = { leader: '會長', vice: '副會長', elder: '長老', member: '一般成員' };
var GD_PERM = { review: ['leader', 'vice', 'elder'], notice: ['leader', 'vice', 'elder'], invite: ['leader', 'vice', 'elder'], kick: ['leader', 'vice'], edit: ['leader'], role: ['leader'], transfer: ['leader'], dissolve: ['leader'] };
var GD_JOIN = ['free', 'apply', 'invite'];
var GD_EMBLEMS = 24, GD_FRAMES = 5, GD_CERTS = 5;
var GD_PREFIX = null; // 自我測試時改成另一組集合

/* ---------- 設定與連線 ---------- */
function gdProp(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function gdLive() { return gdProp('GUILD_MODE') === 'live'; }
function gdC(name) { return (GD_PREFIX !== null ? GD_PREFIX : gdLive() ? '' : 'test_') + name; }
function gdSa() {
  var o = parse(gdProp('GUILD_SA'));
  return o && o.client_email && o.private_key && o.project_id ? o : null;
}
function gdToken(fresh) {
  var c = txCache(), hit = !fresh && c ? c.get('gd_token') : null; if (hit) return hit;
  var sa = gdSa(); if (!sa) throw new Error('公會系統還沒有設定 Firebase（GUILD_SA）');
  var now = Math.floor(Date.now() / 1000), enc = function (o) { return Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, ''); };
  var head = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(head, sa.private_key)).replace(/=+$/, '');
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + sig }, muteHttpExceptions: true });
  var o = parse(r.getContentText()) || {};
  if (r.getResponseCode() !== 200 || !o.access_token) throw new Error('Firebase 服務帳戶登入失敗（' + r.getResponseCode() + '）');
  if (c) try { c.put('gd_token', o.access_token, 3000); } catch (e) { }
  return o.access_token;
}
function gdRetryErr(m) { var e = new Error(m); e.gdRetry = true; return e; }
function gdDocName(path) { return 'projects/' + gdSa().project_id + '/databases/(default)/documents' + (path ? '/' + path : ''); }
/** 呼叫 Firestore REST；verb 例如 ':commit'、'/guilds/123456:runQuery' */
function gdCall(verb, body) {
  if (!gdSa()) throw new Error('公會系統還沒有設定 Firebase（GUILD_SA）');
  for (var i = 0; i < 2; i++) {
    var r;
    try {
      if (typeof fbuHit === 'function') fbuHit(verb.indexOf('runQuery') >= 0 ? 'fsr' : 'fs');
      r = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/' + encodeURI(gdDocName('')) + encodeURI(verb), { method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + gdToken(i > 0) }, payload: JSON.stringify(body), muteHttpExceptions: true });
    } catch (e) { if (/GUILD_SA|服務帳戶/.test(String(e.message))) throw e; throw gdRetryErr('連不上公會資料庫，請稍後再試'); }
    var code = r.getResponseCode(), o = parse(r.getContentText());
    if (code === 200) return o;
    if (code === 401 && !i) continue; // 憑證過期：換一張再試一次
    var er = o && (o.error || (o[0] && o[0].error)) || {};
    if (code === 409 || code === 429 || code >= 500 || er.status === 'ABORTED') throw gdRetryErr('現在使用公會的人比較多，請再試一次');
    throw new Error('公會資料庫錯誤（' + code + ' ' + String(er.status || '') + '）');
  }
}

/* ---------- Firestore 欄位格式 ---------- */
function gdEnc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Math.floor(v) === v ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(gdEnc) } };
  if (typeof v === 'object') return { mapValue: { fields: gdFields(v) } };
  return { stringValue: String(v) };
}
function gdFields(o) { var f = {}; Object.keys(o).forEach(function (k) { if (o[k] !== undefined) f[k] = gdEnc(o[k]); }); return f; }
function gdDec(v) {
  if ('integerValue' in v) return +v.integerValue;
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('stringValue' in v) return v.stringValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(gdDec);
  if ('mapValue' in v) return gdObj(v.mapValue.fields);
  return null;
}
function gdObj(f) { var o = {}; Object.keys(f || {}).forEach(function (k) { o[k] = gdDec(f[k]); }); return o; }

/* ---------- 交易：讀到的文件在送出前被別人改過，整筆會重做 ---------- */
function GdTx() { this.id = ''; this.w = {}; this.order = []; }
GdTx.prototype._opt = function (b) { if (this.id) b.transaction = this.id; else b.newTransaction = { readWrite: {} }; return b; };
GdTx.prototype.get = function (paths) { // 回傳和 paths 同順序的物件（不存在＝null）
  var base = gdDocName('') + '/', out = {}, me = this;
  (gdCall(':batchGet', this._opt({ documents: paths.map(function (p) { return base + p; }) })) || []).forEach(function (x) {
    if (x.transaction) me.id = x.transaction;
    if (x.found) out[x.found.name.slice(base.length)] = gdObj(x.found.fields);
  });
  return paths.map(function (p) { return out[p] || null; });
};
GdTx.prototype.query = function (parent, q) {
  var me = this, out = [];
  (gdCall((parent ? '/' + parent : '') + ':runQuery', this._opt({ structuredQuery: q })) || []).forEach(function (x) {
    if (x.transaction) me.id = x.transaction;
    if (x.document) { var o = gdObj(x.document.fields); o._id = x.document.name.split('/').pop(); out.push(o); }
  });
  return out;
};
GdTx.prototype._put = function (path, w) { if (!this.w[path]) this.order.push(path); this.w[path] = w; };
GdTx.prototype.set = function (path, o) { this._put(path, { t: 'set', o: o }); };
GdTx.prototype.del = function (path) { this._put(path, { t: 'del' }); };
GdTx.prototype.update = function (path, o) { // 只改這些欄位（值是 undefined＝刪掉欄位）；同一份文件多次修改會合併
  var w = this.w[path]; if (w && w.t === 'del') return;
  if (w) Object.keys(o).forEach(function (k) { w.o[k] = o[k]; }); else this._put(path, { t: 'upd', o: Object.assign({}, o) });
};
GdTx.prototype.commit = function () {
  if (!this.order.length) return this.rollback();
  var me = this, base = gdDocName('') + '/', b = { writes: this.order.map(function (p) {
    var w = me.w[p];
    if (w.t === 'del') return { delete: base + p };
    var x = { update: { name: base + p, fields: gdFields(w.o) } };
    if (w.t === 'upd') { x.updateMask = { fieldPaths: Object.keys(w.o) }; x.currentDocument = { exists: true }; }
    return x;
  }) };
  if (this.id) b.transaction = this.id;
  gdCall(':commit', b); this.id = '';
};
GdTx.prototype.rollback = function () { if (this.id) try { gdCall(':rollback', { transaction: this.id }); } catch (e) { } this.id = ''; };
function gdRun(fn) { // fn 要能重複執行（連線中斷時不確定有沒有寫入，會重新檢查狀態再做一次）
  for (var i = 0; ; i++) {
    var T = new GdTx();
    try { var out = fn(T); T.commit(); return out; } catch (e) {
      T.rollback();
      if (!e.gdRetry || i >= 5) throw e;
      Utilities.sleep(Math.round(100 * Math.pow(2, i) + Math.random() * 150));
    }
  }
}
function gdRead(paths) { // 單純讀取（不開交易）
  var base = gdDocName('') + '/', out = {};
  (gdCall(':batchGet', { documents: paths.map(function (p) { return base + p; }) }) || []).forEach(function (x) { if (x.found) out[x.found.name.slice(base.length)] = gdObj(x.found.fields); });
  return paths.map(function (p) { return out[p] || null; });
}
function gdQuery(parent, q) {
  return (gdCall((parent ? '/' + parent : '') + ':runQuery', { structuredQuery: q }) || []).filter(function (x) { return x.document; }).map(function (x) { var o = gdObj(x.document.fields); o._id = x.document.name.split('/').pop(); return o; });
}
function gdQ(coll, order, desc, limit) { return { from: [{ collectionId: coll }], orderBy: [{ field: { fieldPath: order }, direction: desc ? 'DESCENDING' : 'ASCENDING' }], limit: limit }; }

/* ---------- 規則 ---------- */
function gdCfg() {
  var c = txCache(), k = 'gd_cfg_' + gdC(''), hit = c && c.get(k), o = hit ? parse(hit) : null;
  if (!o) { o = gdRead([gdC('guildConfig') + '/main'])[0] || {}; if (c) try { c.put(k, JSON.stringify(o), 300); } catch (e) { } }
  var r = {}; Object.keys(GD_DEF).forEach(function (n) { r[n] = typeof o[n] === typeof GD_DEF[n] ? o[n] : GD_DEF[n]; }); return r;
}
function gdCap(lv) { var n = 20; GD_CAP.forEach(function (x) { if (lv >= x[0]) n = x[1]; }); return n; }
function gdExpNeed(lv) { return lv >= 20 ? 0 : 500 * lv * lv; } // 升到下一級需要的經驗
function gdRole(g, uid) { return g.leader === uid ? 'leader' : (g.vice || []).indexOf(uid) >= 0 ? 'vice' : (g.elder || []).indexOf(uid) >= 0 ? 'elder' : 'member'; }
function gdCan(role, act) { return (GD_PERM[act] || []).indexOf(role) >= 0; }
function gdG(gid) { return gdC('guilds') + '/' + gid; }
function gdM(uid) { return gdC('guildMemberships') + '/' + uid; }
function gdNameKey(n) { return String(n).normalize('NFKC').toLowerCase(); }
function gdName(n) {
  n = String(n == null ? '' : n).normalize('NFKC').trim();
  var len = Array.from(n).length;
  if (len < 2 || len > 12) throw new Error('公會名稱要 2～12 個字');
  if (!/^[A-Za-z0-9\u3400-\u9fff\uf900-\ufaff・·]+$/.test(n)) throw new Error('公會名稱只能用中文、英文、數字和「・」');
  if (gmNameBad(n) || socFilter(n, socCfg())) throw new Error('這個公會名稱不能使用，請換一個');
  return n;
}
function gdText(t, max, what) {
  t = cleanTxt(t, max * 2).trim(); if (Array.from(t).length > max) throw new Error(what + '最多 ' + max + ' 個字');
  var bad = t && socFilter(t, socCfg()); if (bad) throw new Error(what + '：' + bad.replace('訊息裡', '內容裡').replace('，為了安全不能傳送', ''));
  return t;
}
function gdInt(v, lo, hi, d) { v = Math.floor(+v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; }
function gdSettings(x, C) {
  x = x || {};
  return { em: gdInt(x.em, 1, GD_EMBLEMS, 1), fr: gdInt(x.fr, 1, GD_FRAMES, 1), desc: gdText(x.desc, 100, '公會介紹'), minLv: gdInt(x.minLv, C.minJoin, 200, C.minJoin), minPw: gdInt(x.minPw, 0, 10000000, 0), join: GD_JOIN.indexOf(x.join) >= 0 ? x.join : 'apply' };
}
function gdRk(g) { return (g.lv || 1) * 1e9 + Math.min(999999999, g.exp || 0); } // 排行與搜尋用；沒有這個欄位的公會不會出現在清單
function gdLog(T, gid, k, who, txt) { T.set(gdG(gid) + '/logs/' + Date.now() + '-' + uid(), { t: Date.now(), k: k, who: who, txt: txt }); }
function gdDrop() { var c = txCache(); if (c) try { c.remove('gd_top_' + gdC('')); } catch (e) { } }

/* 動作的核心：me ＝ { uid, cn 角色名稱, lv, pw }，已經驗證過身分 */
function gdFree(mem, gid, now) { // 可以加入 gid 嗎（沒有公會、不在冷卻時間）
  if (mem && mem.gid) throw new Error('每位玩家同時只能加入一個公會');
  if (mem && mem.cool > now) throw new Error('退出公會後 24 小時內不能加入其他公會（還剩 ' + Math.ceil((mem.cool - now) / 3600000) + ' 小時）');
}
function gdDropApps(T, mem, uid) { // 加入或建立公會後，取消其他申請
  var ids = Object.keys((mem && mem.apps) || {}); if (!ids.length) return;
  var gs = T.get(ids.map(gdG)), as = T.get(ids.map(function (id) { return gdG(id) + '/applications/' + uid; }));
  ids.forEach(function (id, i) { if (!as[i]) return; T.del(gdG(id) + '/applications/' + uid); if (gs[i]) T.update(gdG(id), { appN: Math.max(0, (gs[i].appN || 0) - 1) }); });
}
function gdMember(who, now) { return { cn: who.cn, lv: who.lv, pw: who.pw || 0, at: now, up: now, day: 0, week: 0, total: 0 }; }
function gdAdd(T, gid, g, who, mem, now) {
  if (g.n >= gdCap(g.lv)) throw new Error('這個公會的成員已經滿了');
  T.set(gdG(gid) + '/members/' + who.uid, gdMember(who, now));
  gdDropApps(T, mem, who.uid);
  T.update(gdG(gid), { n: g.n + 1 });
  T.set(gdM(who.uid), { gid: gid, at: now, cool: 0, apps: {}, inv: {} });
  gdLog(T, gid, 'join', who.cn, '加入公會');
}
function gdActor(T, me, act) { // 讀出操作者的公會並檢查職位（在交易裡讀，職位剛被改掉也擋得住）
  var mem = T.get([gdM(me.uid)])[0]; if (!mem || !mem.gid) throw new Error('你目前沒有加入公會');
  var g = T.get([gdG(mem.gid)])[0]; if (g && g.st === 'stop') throw new Error('這個公會目前被管理員停權'); if (!g || g.st !== 'ok') throw new Error('找不到這個公會');
  var role = gdRole(g, me.uid);
  if (act && !gdCan(role, act)) throw new Error('你的職位（' + GD_ROLE_N[role] + '）不能使用這個功能');
  return { gid: mem.gid, g: g, role: role, mem: mem };
}
function gdTarget(T, A, id) { // 同公會的另一位成員
  id = String(id || ''); if (!/^\d{6}$/.test(id)) throw new Error('找不到這位成員');
  var m = T.get([gdG(A.gid) + '/members/' + id])[0]; if (!m) throw new Error('這位玩家不是公會成員'); return m;
}
function gdPickId(me, txid, i) { return String(100000 + parseInt(hash('guild', me.uid + '|' + txid + '|' + i).slice(0, 8), 16) % 900000); }
/** 建立公會本體。charge＝true 時先標成「待付款」，扣款後才公開。同一個 txid 重送只會有一個公會 */
function gdCreateCore(me, x, txid, charge) {
  var C = gdCfg(), name = gdName(x.name), key = gdNameKey(name), S = gdSettings(x, C), notice = gdText(x.notice, 200, '公會公告');
  if (me.lv < C.minCreate) throw new Error('玩家 Lv.' + C.minCreate + ' 才能建立公會');
  return gdRun(function (T) {
    var now = Date.now(), mem = T.get([gdM(me.uid)])[0], gid = '', old = null;
    for (var i = 0; i < 6 && !gid; i++) {
      var id = gdPickId(me, txid, i), e = T.get([gdG(id)])[0];
      if (e && e.tx === txid && e.maker === me.uid) { if (e.st === 'gone') throw new Error('這次建立已經取消，請重新操作'); return { gid: id, st: e.st }; }
      if (!e) gid = id;
    }
    if (!gid) throw gdRetryErr('請再試一次');
    gdFree(mem, gid, now);
    old = T.get([gdC('guildNames') + '/' + key])[0]; if (old) throw new Error('「' + name + '」已經有人使用，請換一個名稱');
    var g = Object.assign({ name: name, key: key, lv: 1, exp: 0, fund: 0, n: 1, appN: 0, leader: me.uid, leadN: me.cn, vice: [], elder: [], notice: notice, noticeAt: notice ? now : 0, st: charge ? 'pay' : 'ok', tx: txid, maker: me.uid, at: now }, S);
    if (!charge) g.rk = gdRk(g);
    T.set(gdG(gid), g); T.set(gdC('guildNames') + '/' + key, { gid: gid, at: now });
    T.set(gdG(gid) + '/members/' + me.uid, gdMember(me, now)); gdDropApps(T, mem, me.uid);
    T.set(gdM(me.uid), { gid: gid, at: now, cool: 0, apps: {}, inv: {} });
    gdLog(T, gid, 'create', me.cn, '建立公會「' + name + '」');
    return { gid: gid, st: g.st };
  });
}
function gdPaid(gid) { gdRun(function (T) { var g = T.get([gdG(gid)])[0]; if (g && g.st === 'pay') T.update(gdG(gid), { st: 'ok', rk: gdRk(g) }); }); gdDrop(); }
function gdWipe(T, gid, g) { // 解散：成員全部離開、名稱釋放；公會本體與紀錄保留給 GM 查
  var ms = T.query(gdG(gid), { from: [{ collectionId: 'members' }], limit: 60 }), as = T.query(gdG(gid), { from: [{ collectionId: 'applications' }], limit: 200 });
  ms.forEach(function (m) { T.del(gdG(gid) + '/members/' + m._id); T.update(gdM(m._id), { gid: '' }); });
  as.forEach(function (a) { T.del(gdG(gid) + '/applications/' + a._id); });
  T.del(gdC('guildNames') + '/' + g.key);
  T.update(gdG(gid), { st: 'gone', n: 0, appN: 0, goneAt: Date.now(), rk: undefined });
}
function gdJoinCore(me, gid) {
  var C = gdCfg(); gid = String(gid || ''); if (!/^\d{6}$/.test(gid)) throw new Error('公會編號不正確');
  return gdRun(function (T) {
    var now = Date.now(), r = T.get([gdM(me.uid), gdG(gid)]), mem = r[0], g = r[1];
    if (mem && mem.gid === gid) return { joined: true, already: true };
    if (!g || g.st !== 'ok') throw new Error('找不到這個公會');
    gdFree(mem, gid, now);
    if (me.lv < C.minJoin) throw new Error('玩家 Lv.' + C.minJoin + ' 才能加入公會');
    var inv = mem && mem.inv && mem.inv[gid]; if (inv && inv.at + C.invDays * 86400000 < now) inv = null;
    if (inv) { gdAdd(T, gid, g, me, mem, now); return { joined: true }; } // 有邀請：不受加入方式與公會門檻限制
    if (g.join === 'invite') throw new Error('這個公會只接受邀請加入');
    if (me.lv < g.minLv) throw new Error('這個公會需要玩家 Lv.' + g.minLv);
    if ((me.pw || 0) < g.minPw) throw new Error('這個公會需要隊伍戰力 ' + g.minPw + '（你的紀錄是 ' + (me.pw || 0) + '，剛提升的話請先存檔）');
    if (g.join === 'free') { gdAdd(T, gid, g, me, mem, now); return { joined: true }; }
    var apps = Object.assign({}, (mem && mem.apps) || {}); if (apps[gid]) return { applied: true, already: true };
    if (g.n >= gdCap(g.lv)) throw new Error('這個公會的成員已經滿了');
    if (Object.keys(apps).length >= C.maxApps) throw new Error('最多同時申請 ' + C.maxApps + ' 個公會，請先取消其他申請');
    if ((g.appN || 0) >= 100) throw new Error('這個公會的申請太多了，請稍後再試');
    apps[gid] = { at: now, name: g.name };
    T.set(gdG(gid) + '/applications/' + me.uid, { cn: me.cn, lv: me.lv, pw: me.pw || 0, at: now });
    T.update(gdG(gid), { appN: (g.appN || 0) + 1 });
    if (mem) T.update(gdM(me.uid), { apps: apps }); else T.set(gdM(me.uid), { gid: '', at: 0, cool: 0, apps: apps, inv: {} });
    return { applied: true };
  });
}
function gdCancelCore(me, gid) { // 取消自己的申請，或婉拒邀請
  gid = String(gid || ''); if (!/^\d{6}$/.test(gid)) throw new Error('公會編號不正確');
  return gdRun(function (T) {
    var r = T.get([gdM(me.uid), gdG(gid), gdG(gid) + '/applications/' + me.uid]), mem = r[0]; if (!mem) return {};
    var apps = Object.assign({}, mem.apps || {}), inv = Object.assign({}, mem.inv || {}); delete apps[gid]; delete inv[gid];
    T.update(gdM(me.uid), { apps: apps, inv: inv });
    if (r[2]) { T.del(gdG(gid) + '/applications/' + me.uid); if (r[1]) T.update(gdG(gid), { appN: Math.max(0, (r[1].appN || 0) - 1) }); }
    return {};
  });
}
function gdAnswerCore(me, id, ok) { // 審核入會申請
  id = String(id || ''); if (!/^\d{6}$/.test(id)) throw new Error('找不到這筆申請');
  return gdRun(function (T) {
    var A = gdActor(T, me, 'review'), p = gdG(A.gid) + '/applications/' + id, r = T.get([p, gdM(id)]), a = r[0], mem = r[1], now = Date.now();
    if (!a) throw new Error('這筆申請已經處理過或取消了');
    var gone = (mem && mem.gid) ? '對方已經加入其他公會' : mem && mem.cool > now ? '對方還在退出公會的冷卻時間' : '';
    if (ok && !gone) { gdAdd(T, A.gid, A.g, { uid: id, cn: a.cn, lv: a.lv, pw: a.pw }, mem, now); return { ok: true, cn: a.cn }; }
    T.del(p); T.update(gdG(A.gid), { appN: Math.max(0, (A.g.appN || 0) - 1) });
    if (mem) { var apps = Object.assign({}, mem.apps || {}); delete apps[A.gid]; T.update(gdM(id), { apps: apps }); }
    return { ok: false, cn: a.cn, gone: ok ? gone : '' };
  });
}
function gdInviteCore(me, to) {
  var C = gdCfg();
  return gdRun(function (T) {
    var A = gdActor(T, me, 'invite'), mem = T.get([gdM(to.uid)])[0], now = Date.now();
    if (to.lv < C.minJoin) throw new Error('對方還沒有到 Lv.' + C.minJoin);
    if (mem && mem.gid) throw new Error(mem.gid === A.gid ? '對方已經是公會成員' : '對方已經加入其他公會');
    if (A.g.n >= gdCap(A.g.lv)) throw new Error('公會成員已經滿了');
    var inv = {}; Object.keys((mem && mem.inv) || {}).forEach(function (k) { if (mem.inv[k].at + C.invDays * 86400000 > now) inv[k] = mem.inv[k]; });
    if (!inv[A.gid] && Object.keys(inv).length >= C.inviteMax) throw new Error('對方收到的邀請太多了，請稍後再試');
    inv[A.gid] = { at: now, name: A.g.name, by: me.cn };
    if (mem) T.update(gdM(to.uid), { inv: inv }); else T.set(gdM(to.uid), { gid: '', at: 0, cool: 0, apps: {}, inv: inv });
    return {};
  });
}
function gdOut(T, gid, g, id, coolTo) { // 把一位成員移出公會
  var no = function (x) { return x !== id; };
  T.del(gdG(gid) + '/members/' + id); T.update(gdM(id), { gid: '', cool: coolTo || 0 });
  T.update(gdG(gid), { n: Math.max(0, g.n - 1), vice: (g.vice || []).filter(no), elder: (g.elder || []).filter(no) });
}
function gdLeaveCore(me) {
  var C = gdCfg();
  return gdRun(function (T) {
    var mem = T.get([gdM(me.uid)])[0]; if (!mem || !mem.gid) return { already: true };
    var A = gdActor(T, me); if (A.role === 'leader') throw new Error(A.g.n > 1 ? '會長要先把會長轉讓給其他成員，才能退出' : '公會只剩你一個人，請改用「解散公會」');
    gdOut(T, A.gid, A.g, me.uid, Date.now() + C.coolH * 3600000); gdLog(T, A.gid, 'leave', me.cn, '退出公會'); return {};
  });
}
function gdKickCore(me, id) {
  return gdRun(function (T) {
    var A = gdActor(T, me, 'kick'); if (String(id) === me.uid) throw new Error('不能移除自己');
    var m = gdTarget(T, A, id), r = gdRole(A.g, String(id));
    if (r === 'leader' || (A.role === 'vice' && r !== 'member')) throw new Error('副會長只能移除一般成員');
    gdOut(T, A.gid, A.g, String(id), 0); gdLog(T, A.gid, 'kick', me.cn, '將 ' + m.cn + ' 移出公會'); return { cn: m.cn };
  });
}
function gdRoleCore(me, id, to) {
  if (['vice', 'elder', 'member'].indexOf(to) < 0) throw new Error('沒有這個職位');
  return gdRun(function (T) {
    var A = gdActor(T, me, 'role'); id = String(id); if (id === me.uid) throw new Error('要換會長請使用「轉讓會長」');
    var m = gdTarget(T, A, id), no = function (x) { return x !== id; }, v = (A.g.vice || []).filter(no), e = (A.g.elder || []).filter(no);
    if (gdRole(A.g, id) === to) return { cn: m.cn };
    var L = to === 'vice' ? v : to === 'elder' ? e : null;
    if (L) { if (L.length >= GD_ROLE_MAX[to]) throw new Error(GD_ROLE_N[to] + '最多 ' + GD_ROLE_MAX[to] + ' 人'); L.push(id); }
    T.update(gdG(A.gid), { vice: v, elder: e }); gdLog(T, A.gid, 'role', me.cn, '將 ' + m.cn + ' 設為' + GD_ROLE_N[to]); return { cn: m.cn };
  });
}
function gdTransferCore(me, id) {
  return gdRun(function (T) {
    var A = gdActor(T, me, 'transfer'); id = String(id); if (id === me.uid) throw new Error('你已經是會長了');
    var m = gdTarget(T, A, id), no = function (x) { return x !== id; };
    T.update(gdG(A.gid), { leader: id, leadN: m.cn, vice: (A.g.vice || []).filter(no), elder: (A.g.elder || []).filter(no) });
    gdLog(T, A.gid, 'role', me.cn, '將會長轉讓給 ' + m.cn); return { cn: m.cn };
  });
}
function gdEditCore(me, x) {
  var C = gdCfg(), S = gdSettings(x, C);
  return gdRun(function (T) { var A = gdActor(T, me, 'edit'); T.update(gdG(A.gid), S); gdLog(T, A.gid, 'edit', me.cn, '修改公會設定'); return {}; });
}
function gdNoticeCore(me, t) {
  t = gdText(t, 200, '公會公告');
  return gdRun(function (T) { var A = gdActor(T, me, 'notice'); T.update(gdG(A.gid), { notice: t, noticeAt: Date.now() }); gdLog(T, A.gid, 'notice', me.cn, t ? '更新公會公告' : '清除公會公告'); return {}; });
}
function gdDissolveCore(me, name) {
  return gdRun(function (T) {
    var A = gdActor(T, me, 'dissolve'); if (gdNameKey(String(name || '').trim()) !== A.g.key) throw new Error('輸入的公會名稱不一樣，沒有解散');
    gdLog(T, A.gid, 'dissolve', me.cn, '解散公會'); gdWipe(T, A.gid, A.g); return {};
  });
}

/* ---------- 給網頁看的資料 ---------- */
function gdPub(g, gid) { return { gid: gid, name: g.name, em: g.em, fr: g.fr, desc: g.desc, lv: g.lv, n: g.n, cap: gdCap(g.lv), minLv: g.minLv, minPw: g.minPw, join: g.join, lead: g.leadN || '', cert: g.cert || 0 }; }
function gdFull(g, gid, uid) { return Object.assign(gdPub(g, gid), { exp: g.exp || 0, need: gdExpNeed(g.lv), fund: g.fund || 0, notice: g.notice || '', noticeAt: g.noticeAt || 0, at: g.at, role: gdRole(g, uid), appN: gdCan(gdRole(g, uid), 'review') ? g.appN || 0 : 0 }); }
function gdTop() { // 前 50 名公會（快取 60 秒）
  var c = txCache(), k = 'gd_top_' + gdC(''), hit = c && c.get(k), L = hit ? parse(hit) : null; if (L) return L;
  L = gdQuery('', gdQ(gdC('guilds'), 'rk', true, 50)).filter(function (g) { return g.st === 'ok'; }).map(function (g) { return gdPub(g, g._id); });
  if (c) try { c.put(k, JSON.stringify(L), 60); } catch (e) { } return L;
}
function gdSearch(q) {
  q = gdNameKey(String(q || '').trim()).slice(0, 12); if (!q) return [];
  if (/^\d{6}$/.test(q)) { var g = gdRead([gdG(q)])[0]; if (g && g.st === 'ok') return [gdPub(g, q)]; }
  var Q = gdQ(gdC('guilds'), 'key', false, 20), f = function (op, v) { return { fieldFilter: { field: { fieldPath: 'key' }, op: op, value: { stringValue: v } } }; };
  Q.where = { compositeFilter: { op: 'AND', filters: [f('GREATER_THAN_OR_EQUAL', q), f('LESS_THAN', q + '\uf8ff')] } };
  var seen = {}, out = gdQuery('', Q).filter(function (g) { return g.st === 'ok'; }).map(function (g) { return gdPub(g, g._id); });
  out.forEach(function (g) { seen[g.gid] = 1; }); // 名稱開頭符合的排前面，再加上前 50 名裡名稱包含這些字的
  return out.concat(gdTop().filter(function (g) { return !seen[g.gid] && gdNameKey(g.name).indexOf(q) >= 0; }));
}

/* ---------- 動作入口 ---------- */
function gdPower(name) { // 隊伍最高戰力：遊戲存檔裡的紀錄（遊戲端計算，雲端沒有重算）
  var c = txCache(), hit = c && c.get('gd_pw_' + name); if (hit) return +hit;
  var p = parse((loadSave(name).data || {})['zodiac_cg_prog_' + name] || '') || {}, v = Math.max(0, Math.floor(+((p.ts || {}).pw) || 0));
  if (c) try { c.put('gd_pw_' + name, String(v), 600); } catch (e) { } return v;
}
function gdOffFor(name) { // 不能使用公會的原因（空字串＝可以用）
  if (!gdSa()) return 'setup';
  if (!gdLive()) { var t = gdProp('GUILD_TESTERS').split(/[,，\s]+/); if (t.indexOf('*') < 0 && t.indexOf(name) < 0) return 'soon'; }
  return '';
}
function gdWho(u, ctx) {
  var x = ctx.U[u.name]; if (!x) throw new Error('找不到玩家資料');
  var o = rankFind(u.name), ch = o && o.d && o.d.ch;
  return { name: u.name, uid: x.sid, cn: cleanTxt((ch && ch.name) || x.cn || '冒險者', 16), lv: o ? o.lv : x.lv, pw: 0 };
}
/** 建立公會：先建立（待付款）→ 記交易、扣款 → 公開。中途斷線時，下次打開公會會從斷掉的地方接著做，不會重複扣款 */
function gdCreateAct(u, me, b) {
  var txid = String(b.txid || ''); if (!/^[\w-]{8,60}$/.test(txid)) throw new Error('交易編號不正確');
  if (!gdLive()) { gdCreateCore(me, b.g || {}, txid, false); gdDrop(); return {}; }
  return withLock(function () {
    if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
    var C = gdCfg(); if (me.lv < C.minCreate) throw new Error('玩家 Lv.' + C.minCreate + ' 才能建立公會');
    if (!gdTxRow(u.name, txid) && walletOf(getWallet(u.name)).starCoin < C.cost) throw new Error('金幣不夠：建立公會需要 ' + C.cost + ' 金幣');
    var r = gdCreateCore(me, b.g || {}, txid, true);
    return r.st === 'pay' ? gdSettle(u, r.gid, txid) : gdWal(u);
  });
}
function gdWal(u) { var w = getWallet(u.name); return { wallet: walletOf(w), at: w ? w.at : 0 }; }
function gdTxRow(name, txid) { return rows('tx').some(function (r) { return String(r[8]) === txid && String(r[1]) === name; }); }
function gdSettle(u, gid, txid) { // 在鎖裡呼叫
  var C = gdCfg();
  if (!gdTxRow(u.name, txid)) {
    var w = getWallet(u.name), wl = walletOf(w);
    if (wl.starCoin < C.cost) { gdRun(function (T) { var g = T.get([gdG(gid)])[0]; if (g && g.st === 'pay') gdWipe(T, gid, g); }); throw new Error('金幣不夠，公會沒有建立，也沒有扣款'); }
    wl.starCoin -= C.cost; var at = Math.max(Date.now(), w ? w.at + 1 : 0);
    txAdd(u.name, 'guild', '建立公會 ' + gid, 1, C.cost, 'starCoin', '', txid, { success: true, gid: gid }); // 先記交易再扣款：中斷時寧可少扣，不會扣兩次
    putWallet(u.name, wl, at, w, '建立公會', txid, '公會編號 ' + gid);
  }
  gdPaid(gid); return gdWal(u);
}
function gdMeView(u, me, light) {
  var mem = gdRead([gdM(me.uid)])[0] || { gid: '', apps: {}, inv: {}, cool: 0 }, now = Date.now(), C = gdCfg(), g = null, wal = null, stop = false;
  if (mem.gid) {
    g = gdRead([gdG(mem.gid)])[0];
    if (g && g.st === 'pay' && g.maker === me.uid && !light) { try { wal = withLock(function () { return gdSettle(u, mem.gid, g.tx); }); g = gdRead([gdG(mem.gid)])[0]; } catch (e) { g = null; } }
    if (g && g.st === 'stop') stop = true;
    if (g && g.st !== 'ok') g = null;
  }
  var inv = Object.keys(mem.inv || {}).filter(function (k) { return !g && mem.inv[k].at + C.invDays * 86400000 > now; });
  if (stop) return { success: true, off: 'stop' };
  if (light) return { success: true, in: !!g, app: g ? gdFull(g, mem.gid, me.uid).appN : 0, noticeAt: g ? g.noticeAt || 0 : 0, inv: inv.length };
  var out = { success: true, mode: gdLive() ? 'live' : 'test', now: now, cfg: { minJoin: C.minJoin, minCreate: C.minCreate, cost: C.cost, coolH: C.coolH }, me: { uid: me.uid, cn: me.cn, lv: me.lv, pw: gdPower(me.name) },
    cool: mem.cool > now ? mem.cool : 0, guild: g ? gdFull(g, mem.gid, me.uid) : null, coin: 0,
    apps: g ? [] : Object.keys(mem.apps || {}).map(function (k) { return { gid: k, name: mem.apps[k].name, at: mem.apps[k].at }; }), inv: inv.map(function (k) { return { gid: k, name: mem.inv[k].name, by: mem.inv[k].by, at: mem.inv[k].at }; }) };
  if (g) {
    var mp = gdG(mem.gid) + '/members/' + me.uid, m = gdRead([mp])[0];
    if (m) { out.total = m.total || 0; if (m.pw !== out.me.pw || m.lv !== me.lv || m.cn !== me.cn) gdRun(function (T) { if (T.get([mp])[0]) T.update(mp, { pw: out.me.pw, lv: me.lv, cn: me.cn, up: now }); }); }
    var ss = Object.keys(gdSids(mem.gid)), on = {}; ss.length && (on = socOnline(ss)); out.online = Object.keys(on).length;
  }
  if (wal) { out.wallet = wal.wallet; out.at = wal.at; }
  return out;
}
function gdSids(gid, ctx) { // 公會成員的帳號（只在後端用；快取 2 分鐘，算線上人數）
  var c = txCache(), k = 'gd_mb_' + gdC('') + gid, hit = c && c.get(k), o = hit ? parse(hit) : null; if (o) return o;
  ctx = ctx || socUsers(); o = {}; gdQuery(gdG(gid), { from: [{ collectionId: 'members' }], limit: 60 }).forEach(function (m) { if (ctx.S[m._id]) o[ctx.S[m._id]] = m._id; });
  if (c) try { c.put(k, JSON.stringify(o), 120); } catch (e) { } return o;
}
function gdMyGuild(me) { var mem = gdRead([gdM(me.uid)])[0]; if (!mem || !mem.gid) throw new Error('你目前沒有加入公會'); var g = gdRead([gdG(mem.gid)])[0]; if (!g || g.st !== 'ok') throw new Error('找不到這個公會'); return { gid: mem.gid, g: g, role: gdRole(g, me.uid) }; }
function gdMembersView(me, ctx) {
  var A = gdMyGuild(me), L = gdQuery(gdG(A.gid), { from: [{ collectionId: 'members' }], limit: 60 }), last = {}, prof = {};
  rows('user').forEach(function (r) { last[String(r[11] || '')] = dmTime(r[6]); });
  socProfiles(L.map(function (m) { return ctx.S[m._id]; }).filter(Boolean), ctx).forEach(function (p) { prof[p.sid] = p; });
  return { success: true, role: A.role, list: L.map(function (m) { var p = prof[m._id] || {}; return { uid: m._id, cn: p.name || m.cn, ch: p.ch || '', title: p.title || '', lv: p.lv || m.lv, pw: m.pw || 0, role: gdRole(A.g, m._id), day: m.day || 0, week: m.week || 0, total: m.total || 0, online: !!p.online, last: last[m._id] || 0, at: m.at, gone: !prof[m._id] }; }) };
}
function guildAct(b) {
  var u = auth(b), op = String(b.op || 'me');
  if (PERMS[u.role]) throw new Error('管理員帳號不能加入公會');
  var off = gdOffFor(u.name); if (off) { if (op === 'me' || op === 'badge') return { success: true, off: off }; throw new Error('公會系統目前還沒有開放'); }
  if (op !== 'badge' && !gdCfg().on) { if (op === 'me') return { success: true, off: 'closed' }; throw new Error('公會系統目前暫停開放'); }
  socSeen(u.name);
  var ctx = socUsers(), me = gdWho(u, ctx), r = {};
  switch (op) {
    case 'badge': return gdMeView(u, me, true);
    case 'me': return gdMeView(u, me);
    case 'list': return { success: true, list: gdTop() };
    case 'search': return { success: true, list: gdSearch(b.q) };
    case 'members': return gdMembersView(me, ctx);
    case 'apps': var A = gdMyGuild(me); if (!gdCan(A.role, 'review')) throw new Error('你的職位不能審核申請'); return { success: true, list: gdQuery(gdG(A.gid), gdQ('applications', 'at', false, 100)).map(function (a) { return { uid: a._id, cn: a.cn, lv: a.lv, pw: a.pw, at: a.at }; }) };
    case 'logs': return { success: true, list: gdQuery(gdG(gdMyGuild(me).gid), gdQ('logs', 't', true, 60)).map(function (x) { return { t: x.t, k: x.k, who: x.who, txt: x.txt }; }) };
    case 'create': me.pw = gdPower(u.name); r = gdCreateAct(u, me, b); break;
    case 'join': me.pw = gdPower(u.name); r = gdJoinCore(me, b.gid); break;
    case 'cancel': r = gdCancelCore(me, b.gid); break;
    case 'answer': r = gdAnswerCore(me, b.uid, b.ok === true); break;
    case 'invite': var n = ctx.S[String(b.uid || '').trim()]; if (!n) throw new Error('找不到這個星語 ID'); if (n === u.name) throw new Error('不能邀請自己'); if (socBlocked(socBlocks(), u.name, n)) throw new Error('不能邀請這位玩家'); r = gdInviteCore(me, gdWho({ name: n }, ctx)); break;
    case 'leave': r = gdLeaveCore(me); break;
    case 'kick': r = gdKickCore(me, b.uid); break;
    case 'role': r = gdRoleCore(me, b.uid, String(b.to || '')); break;
    case 'transfer': r = gdTransferCore(me, b.uid); break;
    case 'edit': r = gdEditCore(me, b.g); break;
    case 'notice': r = gdNoticeCore(me, b.text); break;
    case 'dissolve': r = gdDissolveCore(me, b.name); break;
    default: throw new Error('沒有這個公會功能');
  }
  gdDrop(); var c = txCache(); if (c) try { var mm = gdRead([gdM(me.uid)])[0]; if (mm && mm.gid) c.remove('gd_mb_' + gdC('') + mm.gid); } catch (e) { }
  return Object.assign({ success: true }, r);
}

/* ---------- GM 管理中心：公會管理（只有超級GM；每次修改都寫進操作紀錄） ---------- */
function gdAdmGet(T, gid) { gid = String(gid || ''); if (!/^\d{6}$/.test(gid)) throw new Error('公會編號不正確'); var g = T.get([gdG(gid)])[0]; if (!g || (g.st !== 'ok' && g.st !== 'stop')) throw new Error('這個公會不存在或已經解散'); return g; }
function adminGuildAct(b) {
  var u = gm(b, 'content'); superOnly(u, '公會管理');
  var op = String(b.op || 'get'), P = PropertiesService.getScriptProperties(), c = txCache(), why = cleanTxt(b.reason, 200).trim(), gid = String(b.gid || ''), id = String(b.uid || ''), r;
  if (op === 'check') return { success: true, out: guildSetupCheck() };
  if (op === 'test') return { success: true, out: guildSelfTest() };
  if (op === 'testers') { var t = String(b.t || '').split(/[,，\s]+/).filter(String).slice(0, 200), ctx0 = socUsers(), no = t.filter(function (n) { return n !== '*' && !ctx0.U[n]; }); if (no.length) throw new Error('找不到這些玩家帳號：' + no.slice(0, 5).join('、')); var o0 = gdProp('GUILD_TESTERS'); P.setProperty('GUILD_TESTERS', t.join(',')); gmLog(u, '修改公會測試名單', '公會系統', why, o0, t.join(',')); return { success: true }; }
  if (op === 'mode') { if (b.live === true) { gdToken(true); gdRead([gdC('guildConfig') + '/main']); } var was = gdLive(); P.setProperty('GUILD_MODE', b.live === true ? 'live' : 'test'); gmLog(u, '切換公會模式', '公會系統', why, was ? '正式模式' : '測試模式', b.live === true ? '正式模式' : '測試模式'); return { success: true }; }
  if (op === 'get') {
    var out = { success: true, mode: gdLive() ? 'live' : 'test', testers: gdProp('GUILD_TESTERS'), cfg: Object.assign({}, GD_DEF), list: [], err: '' };
    try { out.cfg = gdCfg(); out.list = gdQuery('', { from: [{ collectionId: gdC('guilds') }], limit: 500 }).map(function (g) { return { gid: g._id, name: g.name, lead: g.leadN || '', lv: g.lv, n: g.n, cap: gdCap(g.lv), fund: g.fund || 0, st: g.st, at: g.at, cert: g.cert || 0 }; }).sort(function (x, y) { return (y.st === 'ok') - (x.st === 'ok') || y.at - x.at; }); } catch (e) { out.err = e.message; }
    return out;
  }
  if (op === 'info') {
    if (!/^\d{6}$/.test(gid)) throw new Error('公會編號不正確'); var g0 = gdRead([gdG(gid)])[0]; if (!g0) throw new Error('找不到這個公會');
    var ctx = socUsers(), cls = clsOfAll(), ord = { leader: 0, vice: 1, elder: 2, member: 3 };
    return { success: true, g: { gid: gid, name: g0.name, desc: g0.desc || '', notice: g0.notice || '', lv: g0.lv, exp: g0.exp || 0, need: gdExpNeed(g0.lv), fund: g0.fund || 0, st: g0.st, cert: g0.cert || 0, certAt: g0.certAt || 0 },
      mem: gdQuery(gdG(gid), { from: [{ collectionId: 'members' }], limit: 60 }).map(function (m) { var n = ctx.S[m._id] || ''; return { uid: m._id, name: n, cn: m.cn, cls: n ? cls[n] || '' : '', lv: m.lv, pw: m.pw || 0, total: m.total || 0, role: gdRole(g0, m._id) }; }).sort(function (x, y) { return ord[x.role] - ord[y.role]; }),
      logs: gdQuery(gdG(gid), gdQ('logs', 't', true, 60)).map(function (x) { return { t: x.t, who: x.who, txt: x.txt }; }) };
  }
  if (op === 'cool') {
    var cx = socUsers(), nm = String(b.name || ''), sid = cx.U[nm] ? cx.U[nm].sid : cx.S[nm] ? nm : ''; if (!sid) throw new Error('找不到這位玩家');
    r = gdRun(function (T) { var m = T.get([gdM(sid)])[0]; if (!m || !(m.cool > Date.now())) throw new Error('這位玩家沒有在冷卻時間'); T.update(gdM(sid), { cool: 0 }); return m.cool; }); gmLog(u, '解除公會冷卻', cx.S[sid] || nm, why, new Date(r).toISOString(), ''); return { success: true };
  }
  if (!why) throw new Error('要填寫原因');
  if (op === 'cfg') {
    var x = b.cfg || {}, old = gdCfg(), N = { on: x.on === true, minJoin: gdInt(x.minJoin, 1, 200, old.minJoin), minCreate: gdInt(x.minCreate, 1, 200, old.minCreate), cost: gdInt(x.cost, 0, 10000000, old.cost), coolH: gdInt(x.coolH, 0, 720, old.coolH) };
    gdRun(function (T) { var p = gdC('guildConfig') + '/main', o = T.get([p])[0]; T.set(p, Object.assign({}, o || {}, N)); }); if (c) c.remove('gd_cfg_' + gdC('')); gmLog(u, '修改公會開放條件', '公會系統', why, old, N); return { success: true };
  }
  var gmTxt = function (T, txt) { gdLog(T, gid, 'gm', 'GM', txt); };
  if (op === 'set') {
    var v = b.v || {}, name = gdName(v.name), key = gdNameKey(name), S = { name: name, key: key, desc: gdText(v.desc, 100, '公會介紹'), lv: gdInt(v.lv, 1, 20, 1), fund: gdInt(v.fund, 0, 1e12, 0) }, nt = gdText(v.notice, 200, '公會公告'); S.exp = gdInt(v.exp, 0, Math.max(0, gdExpNeed(S.lv) - 1), 0);
    r = gdRun(function (T) {
      var g = gdAdmGet(T, gid), B0 = {}, A0 = {}, D = Object.assign({}, S);
      if (key !== g.key) { var p = gdC('guildNames') + '/' + key; if (T.get([p])[0]) throw new Error('「' + name + '」已經有人使用'); T.del(gdC('guildNames') + '/' + g.key); T.set(p, { gid: gid, at: Date.now() }); }
      if (nt !== (g.notice || '')) { D.notice = nt; D.noticeAt = Date.now(); }
      Object.keys(D).forEach(function (k) { if (k !== 'noticeAt' && k !== 'key' && D[k] !== (g[k] || (typeof D[k] === 'number' ? 0 : ''))) { B0[k] = g[k]; A0[k] = D[k]; } });
      if (!Object.keys(A0).length) throw new Error('沒有任何修改');
      D.rk = g.st === 'ok' ? gdRk(D) : undefined; T.update(gdG(gid), D); gmTxt(T, 'GM 修改公會資料'); return { b: B0, a: A0, n: g.name };
    });
  } else if (op === 'stop') {
    r = gdRun(function (T) { var g = gdAdmGet(T, gid), to = b.on === true ? 'stop' : 'ok'; T.update(gdG(gid), { st: to, rk: to === 'ok' ? gdRk(g) : undefined }); gmTxt(T, to === 'stop' ? '公會被停權' : '解除停權'); return { b: g.st, a: to, n: g.name }; });
  } else if (op === 'cert') { // 官方認證章：只有 GM 能頒發或收回，會長改不到這個欄位
    r = gdRun(function (T) { var g = gdAdmGet(T, gid), was = g.cert || 0, to = b.on === true ? gdInt(b.k, 1, GD_CERTS, 1) : 0, nm = function (k) { return k ? '第 ' + k + ' 款' : '未認證'; }; if (was === to) throw new Error(to ? '這個公會已經是這一款認證章了' : '這個公會沒有認證章'); T.update(gdG(gid), { cert: to, certAt: !to ? 0 : was ? g.certAt || Date.now() : Date.now() }); gmTxt(T, !to ? '官方認證章已收回' : was ? '官方認證章更換款式' : '公會獲得官方認證章'); return { b: nm(was), a: nm(to), n: g.name }; });
  } else if (op === 'dissolve') {
    r = gdRun(function (T) { var g = gdAdmGet(T, gid); gmTxt(T, 'GM 解散公會'); gdWipe(T, gid, g); return { b: { 等級: g.lv, 成員: g.n, 資金: g.fund }, a: '已解散', n: g.name }; });
  } else if (op === 'kick' || op === 'role') {
    r = gdRun(function (T) {
      var g = gdAdmGet(T, gid), m = gdTarget(T, { gid: gid }, id), rl = gdRole(g, id), to = String(b.to || ''), not = function (z) { return z !== id; }; if (rl === 'leader') throw new Error('請先把會長換成其他成員');
      if (op === 'kick') { gdOut(T, gid, g, id, 0); gmTxt(T, 'GM 將 ' + m.cn + ' 移出公會'); return { b: GD_ROLE_N[rl], a: '移出公會', n: g.name + '：' + m.cn }; }
      if (!GD_ROLE_N[to]) throw new Error('沒有這個職位'); var vi = (g.vice || []).filter(not), el = (g.elder || []).filter(not), D = { vice: vi, elder: el }, L = to === 'vice' ? vi : to === 'elder' ? el : null;
      if (L) { if (L.length >= GD_ROLE_MAX[to]) throw new Error(GD_ROLE_N[to] + '最多 ' + GD_ROLE_MAX[to] + ' 人'); L.push(id); } if (to === 'leader') { D.leader = id; D.leadN = m.cn; }
      T.update(gdG(gid), D); gmTxt(T, 'GM 將 ' + m.cn + ' 設為' + GD_ROLE_N[to]); return { b: GD_ROLE_N[rl], a: GD_ROLE_N[to], n: g.name + '：' + m.cn };
    });
  } else throw new Error('沒有這個功能');
  gdDrop(); if (c) c.remove('gd_mb_' + gdC('') + gid);
  gmLog(u, { set: '修改公會資料', stop: b.on === true ? '停權公會' : '解除公會停權', cert: b.on === true ? '頒發或更換公會認證章' : '收回公會認證章', dissolve: '強制解散公會', kick: '移除公會成員', role: '修改公會職位' }[op], r.n + '（' + gid + '）', why, r.b, r.a);
  return { success: true };
}

/* ---------- 在 Apps Script 編輯器執行 ---------- */
/** 檢查設定：服務帳戶、Firestore 連線、目前模式 */
function guildSetupCheck() {
  var sa = gdSa(), L = [];
  L.push(sa ? '✅ GUILD_SA 已設定（專案 ' + sa.project_id + '）' : '❌ 還沒有設定 GUILD_SA，或內容不是完整的 JSON');
  if (sa) try { gdToken(true); L.push('✅ 服務帳戶登入成功'); gdRead([gdC('guildConfig') + '/main']); L.push('✅ Firestore 可以讀取'); } catch (e) { L.push('❌ ' + e.message + '　請確認 Firebase 主控台已建立 Firestore 資料庫（預設名稱）'); }
  L.push(gdLive() ? '🟢 正式模式' : '🧪 測試模式，可以使用的帳號：' + (gdProp('GUILD_TESTERS') || '（沒有）'));
  Logger.log(L.join('\n')); return L;
}
/** 自我測試：在另一組集合（selftest_…）用假玩家跑一遍，結束後刪除，不會碰到真正的公會、錢包或玩家資料 */
function guildSelfTest() {
  var tag = Date.now().toString(36), out = [], ids = [], ok = function (n, v) { out.push((v ? '✅ ' : '❌ ') + n); }, bad = function (fn, re) { try { fn(); return false; } catch (e) { return re.test(e.message); } };
  var P = function (i, lv) { return { uid: String(900000 + i), cn: '測試' + i, lv: lv || 20, pw: 5000 }; }, a = P(1), b = P(2), c = P(3), d = P(4), low = P(5, 4), nm = '測試' + tag.slice(-6);
  GD_PREFIX = 'selftest_' + tag + '_';
  try {
    ok('等級不足不能建立', bad(function () { gdCreateCore(low, { name: nm }, 'tx-low-0001', false); }, /Lv/));
    var g = gdCreateCore(a, { name: nm, join: 'apply' }, 'tx-aaaa-0001', false).gid; ids.push(g);
    ok('同一筆建立重送，不會多出公會', gdCreateCore(a, { name: nm, join: 'apply' }, 'tx-aaaa-0001', false).gid === g);
    ok('公會名稱不能重複', bad(function () { gdCreateCore(b, { name: nm }, 'tx-bbbb-0001', false); }, /已經有人使用/));
    ok('審核制：申請後還不是成員', gdJoinCore(b, g).applied && !gdRead([gdM(b.uid)])[0].gid);
    ok('申請人不能自己審核', bad(function () { gdAnswerCore(b, b.uid, true); }, /沒有加入公會/));
    ok('會長同意後加入', gdAnswerCore(a, b.uid, true).ok && gdRead([gdG(g)])[0].n === 2);
    ok('一般成員不能踢人、改設定、解散', bad(function () { gdKickCore(b, a.uid); }, /不能使用/) && bad(function () { gdEditCore(b, {}); }, /不能使用/) && bad(function () { gdDissolveCore(b, nm); }, /不能使用/));
    gdEditCore(a, { join: 'free' }); ok('自由加入', gdJoinCore(c, g).joined); gdRoleCore(a, b.uid, 'vice'); gdRoleCore(a, c.uid, 'elder');
    ok('副會長不能移除長老與會長', bad(function () { gdKickCore(b, c.uid); }, /只能移除/) && bad(function () { gdKickCore(b, a.uid); }, /只能移除/));
    ok('會長不能直接退出', bad(function () { gdLeaveCore(a); }, /轉讓/));
    gdLeaveCore(c); ok('退出後 24 小時內不能加入', bad(function () { gdJoinCore(c, g); }, /24 小時/));
    gdEditCore(a, { join: 'invite' }); ok('邀請制擋下沒有邀請的人', bad(function () { gdJoinCore(d, g); }, /邀請/)); gdInviteCore(b, d); ok('有邀請可以加入', gdJoinCore(d, g).joined);
    gdTransferCore(a, b.uid); ok('轉讓後原會長沒有權限', bad(function () { gdRoleCore(a, d.uid, 'elder'); }, /不能使用/));
    gdDissolveCore(b, nm); ok('解散後成員都離開、名稱釋放', !gdRead([gdM(a.uid)])[0].gid && !gdRead([gdC('guildNames') + '/' + gdNameKey(nm)])[0]);
  } catch (e) { out.push('❌ 中途停止：' + e.message); }
  try { // 清掉測試資料
    gdRun(function (T) {
      ids.forEach(function (g) { ['members', 'applications', 'logs'].forEach(function (k) { T.query(gdG(g), { from: [{ collectionId: k }], limit: 100 }).forEach(function (x) { T.del(gdG(g) + '/' + k + '/' + x._id); }); }); T.del(gdG(g)); });
      [a, b, c, d, low].forEach(function (p) { T.del(gdM(p.uid)); }); T.del(gdC('guildNames') + '/' + gdNameKey(nm));
    });
  } catch (e) { out.push('⚠️ 測試資料沒有清乾淨：' + GD_PREFIX); }
  GD_PREFIX = null; Logger.log(out.join('\n')); return out;
}

(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { ACTIONS.guild = function (b) { return guildAct(b); }; ACTIONS.adminGuild = function (b) { return adminGuildAct(b); }; } } catch (e) { } })();
