/**
 * 星辰公會（Astra Guild）後端　（2026/12/29；公會魔王在「星語公會魔王.gs」，守護獸、研究、寶箱、稱號在「星語公會養成.gs」，排行、每週結算、GM 數值設定在「星語公會排行.gs」）
 * ---------------------------------------------------------------
 * 資料放在 Firebase Firestore，但網頁端完全不能直接讀寫（firestore.rules 全部拒絕）：
 *   網頁 → Apps Script（檢查登入憑證、職位、等級、冷卻時間）→ 用服務帳戶以「交易」寫入 Firestore。
 * 這個網站的帳號是 Apps Script 自己驗證的，還沒有改用 Firebase Authentication，
 * 所以玩家唯一識別碼（uid）使用雲端發的「星語 ID」。日後改用 Firebase 登入時，可以用同一個值簽發自訂憑證。
 *
 * 指令碼屬性（Apps Script → 專案設定 → 指令碼屬性）：
 *   GUILD_SA       Firebase 服務帳戶的 JSON 全文（私密金鑰只放這裡，不要貼到 GitHub 或聊天室）
 *   GUILD_MODE     live＝正式模式；其他或沒有設定＝測試模式（集合名稱加上 test_、建立公會、捐獻、商店都不動真正的貨幣）
 *   GUILD_TESTERS  測試模式可以使用的帳號，用逗號分開；*＝全部玩家；沒有設定＝沒有人
 *
 * 集合（測試模式前面都加 test_）：
 *   guilds/{公會編號}                 公會本體（職位名單 leader／vice／elder 也在這裡，權限只看這裡）
 *   guilds/{公會編號}/members/{uid}    成員
 *   guilds/{公會編號}/applications/{uid} 入會申請
 *   guilds/{公會編號}/logs/{id}        公會紀錄
 *   guilds/{公會編號}/announcements/main 公告清單（最多 10 則；大廳顯示的那一則同時放在公會本體）
 *   guilds/{公會編號}/says/{id}        快捷訊息（只能選固定的句子）
 *   guildMemberships/{uid}            玩家目前的公會、冷卻時間、自己的申請與收到的邀請
 *   guildPlayers/{uid}                個人貢獻幣、今日進度、限購（第二階段，詳細說明在下面「第二階段」）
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
var GD_PERM = { review: ['leader', 'vice', 'elder'], notice: ['leader', 'vice', 'elder'], invite: ['leader', 'vice', 'elder'], kick: ['leader', 'vice'], edit: ['leader'], role: ['leader'], transfer: ['leader'], dissolve: ['leader'], boss: ['leader', 'vice'], research: ['leader', 'vice'] };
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
/** 不急的事（發稱號）：1 秒內拿不到全站鎖就下次再做，讓捐獻、購買、領獎先用 */
function gdSoft(fn) {
  if (LOCK_DEPTH) return fn(); var l = LockService.getScriptLock(); if (!l.tryLock(1000)) return false; LOCK_DEPTH++;
  try { return fn(); } finally { LOCK_DEPTH--; l.releaseLock(); }
}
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
function gdCapOf(g) { return g.cls ? 50 : gdCap(g.lv); } // 班級專屬公會固定 50 人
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
  if (g.cls && who.cls !== undefined && who.cls !== g.cls) throw new Error('這是班級專屬公會，只有這個班級的學生可以加入');
  if (g.n >= gdCapOf(g)) throw new Error('這個公會的成員已經滿了');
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
  T.del(gdC('guildNames') + '/' + g.key); T.del(gdC('guildBossRank') + '/' + gid);
  T.update(gdG(gid), { st: 'gone', n: 0, appN: 0, goneAt: Date.now(), rk: undefined });
}
function gdJoinCore(me, gid) {
  var C = gdCfg(); gid = String(gid || ''); if (!/^\d{6}$/.test(gid)) throw new Error('公會編號不正確');
  return gdRun(function (T) {
    var now = Date.now(), r = T.get([gdM(me.uid), gdG(gid)]), mem = r[0], g = r[1];
    if (mem && mem.gid === gid) return { joined: true, already: true };
    if (!g || g.st !== 'ok') throw new Error('找不到這個公會');
    gdFree(mem, gid, now); if (g.cls && me.cls !== g.cls) throw new Error('這是班級專屬公會，只有這個班級的學生可以加入');
    if (me.lv < C.minJoin) throw new Error('玩家 Lv.' + C.minJoin + ' 才能加入公會');
    var inv = mem && mem.inv && mem.inv[gid]; if (inv && inv.at + C.invDays * 86400000 < now) inv = null;
    if (inv) { gdAdd(T, gid, g, me, mem, now); return { joined: true }; } // 有邀請：不受加入方式與公會門檻限制
    if (g.join === 'invite') throw new Error('這個公會只接受邀請加入');
    if (me.lv < g.minLv) throw new Error('這個公會需要玩家 Lv.' + g.minLv);
    if ((me.pw || 0) < g.minPw) throw new Error('這個公會需要隊伍戰力 ' + g.minPw + '（你的紀錄是 ' + (me.pw || 0) + '，剛提升的話請先存檔）');
    if (g.join === 'free') { gdAdd(T, gid, g, me, mem, now); return { joined: true }; }
    var apps = Object.assign({}, (mem && mem.apps) || {}); if (apps[gid]) return { applied: true, already: true };
    if (g.n >= gdCapOf(g)) throw new Error('這個公會的成員已經滿了');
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
    if (A.g.cls && to.cls !== A.g.cls) throw new Error('這是班級專屬公會，只能邀請同班同學');
    if (mem && mem.gid) throw new Error(mem.gid === A.gid ? '對方已經是公會成員' : '對方已經加入其他公會');
    if (A.g.n >= gdCapOf(A.g)) throw new Error('公會成員已經滿了');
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
/* ----- 公告（最多 10 則，可以置頂、編輯、刪除）與快捷訊息 ----- */
var GD_NOTE_MAX = 10, GD_SAY_DAY = 10, GD_SAY_GAP = 20000; // 快捷訊息：每人每天 10 次、間隔 20 秒
var GD_QUICK = ['大家一起加油！', '今日任務完成！', '一起挑戰公會魔王！', '謝謝大家的貢獻！', '歡迎新朋友加入！', '記得餵守護獸喔！', '今天也要學英文！', '太厲害了！'];
function gdNoteP(gid) { return gdG(gid) + '/announcements/main'; }
function gdNoteList(g, d) { return d ? d.L || [] : g.notice ? [{ id: 'old', t: g.noticeAt || 0, by: '', txt: g.notice, pin: false }] : []; } // 還沒有清單的公會：把原本的公告當成第一則
function gdNoteSave(T, gid, g, L, fresh) { // 大廳顯示置頂的；沒有置頂就顯示最新的
  L.sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.t - a.t; }); T.set(gdNoteP(gid), { L: L }); T.update(gdG(gid), { notice: L.length ? L[0].txt : '', noticeAt: fresh ? Date.now() : L.length ? g.noticeAt || 0 : 0 });
}
function gdNoticeCore(me, t, x) { // x.id＝編輯這一則；x.pin＝置頂。沒有 id 又沒有內容＝清除全部
  t = gdText(t, 200, '公會公告'); x = x || {};
  return gdRun(function (T) {
    var A = gdActor(T, me, 'notice'), L = gdNoteList(A.g, T.get([gdNoteP(A.gid)])[0]), id = String(x.id || ''), o = id && gdById(L, id); if (id && !o) throw new Error('這則公告已經被刪除了'); if (id && !t) throw new Error('公告不能是空白的，要移除請按刪除');
    if (!t) { gdNoteSave(T, A.gid, A.g, []); gdLog(T, A.gid, 'notice', me.cn, '清除公會公告'); return {}; }
    if (!o && L.length >= GD_NOTE_MAX) throw new Error('最多 ' + GD_NOTE_MAX + ' 則公告，請先刪除舊的');
    if (x.pin === true) L.forEach(function (y) { y.pin = false; }); var fresh = !o || o.txt !== t;
    if (o) { o.txt = t; o.by = fresh ? me.cn : o.by; if (typeof x.pin === 'boolean') o.pin = x.pin; } else L.push({ id: 'n' + uid(), t: Date.now(), by: me.cn, txt: t, pin: x.pin === true });
    gdNoteSave(T, A.gid, A.g, L, fresh); gdLog(T, A.gid, 'notice', me.cn, !o ? '發布公會公告' : fresh ? '修改公會公告' : x.pin ? '置頂公會公告' : '取消公告置頂'); return {};
  });
}
function gdNoticeDel(me, id) {
  return gdRun(function (T) { var A = gdActor(T, me, 'notice'), L = gdNoteList(A.g, T.get([gdNoteP(A.gid)])[0]), n = L.filter(function (x) { return x.id !== String(id || ''); }); if (n.length === L.length) return { already: true }; gdNoteSave(T, A.gid, A.g, n); gdLog(T, A.gid, 'notice', me.cn, '刪除公會公告'); return {}; });
}
function gdNoticeView(me) {
  var A = gdMyGuild(me), r = gdRead([gdNoteP(A.gid), gdP(me.uid)]);
  return { success: true, can: gdCan(A.role, 'notice'), max: GD_NOTE_MAX, list: gdNoteList(A.g, r[0]), quick: GD_QUICK, left: Math.max(0, GD_SAY_DAY - (gdDaily(r[1], gdDay()).say || 0)), says: gdQuery(gdG(A.gid), gdQ('says', 't', true, 20)).map(function (x) { return { t: x.t, uid: x.uid, cn: x.cn, txt: GD_QUICK[x.k] || '' }; }) };
}
function gdSayAct(me, k) {
  k = Math.floor(+k); if (!(k >= 0 && k < GD_QUICK.length)) throw new Error('沒有這句快捷訊息');
  return gdRun(function (T) {
    var A = gdMine(T, me), day = gdDay(), D = Object.assign({}, gdDaily(A.p, day)), now = Date.now(); if ((D.say || 0) >= GD_SAY_DAY) throw new Error('今天已經傳了 ' + GD_SAY_DAY + ' 次快捷訊息，明天再來'); if (now - (A.p.sayAt || 0) < GD_SAY_GAP) throw new Error('傳得太快了，請等 20 秒');
    D.say = (D.say || 0) + 1; T.set(gdP(me.uid), Object.assign({}, A.p, { day: day, daily: D, sayAt: now })); T.set(gdG(A.gid) + '/says/' + now + '-' + me.uid, { t: now, uid: me.uid, cn: me.cn, k: k }); return {};
  });
}
function gdDissolveCore(me, name) {
  return gdRun(function (T) {
    var A = gdActor(T, me, 'dissolve'); if (gdNameKey(String(name || '').trim()) !== A.g.key) throw new Error('輸入的公會名稱不一樣，沒有解散');
    gdLog(T, A.gid, 'dissolve', me.cn, '解散公會'); gdWipe(T, A.gid, A.g); return {};
  });
}

/* ---------- 給網頁看的資料 ---------- */
function gdPub(g, gid) { return { gid: gid, name: g.name, em: g.em, fr: g.fr, desc: g.desc, lv: g.lv, n: g.n, cap: gdCapOf(g), minLv: g.minLv, minPw: g.minPw, join: g.join, lead: g.leadN || '', cert: g.cert || 0, cls: g.cls ? 1 : 0 }; } // cls 只說明是班級公會，不公開班級名稱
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
function gdHasBoss() { return typeof GD_BOSS === 'object' && !!GD_BOSS && typeof gdBossAct === 'function'; } // 有沒有安裝「星語公會魔王.gs」
function gdHasGrow() { return typeof GD_RES === 'object' && !!GD_RES && typeof gdGrowAct === 'function'; } // 有沒有安裝「星語公會養成.gs」
function gdHasRank() { return typeof GD_RANK === 'object' && !!GD_RANK && typeof gdTune === 'function' && gdHasGrow(); } // 有沒有安裝「星語公會排行.gs」
function gdPower(name, fresh) { // 隊伍最高戰力：遊戲存檔裡的紀錄（遊戲端計算，雲端沒有重算）
  var c = txCache(), hit = !fresh && c && c.get('gd_pw_' + name); if (hit) return +hit;
  var p = parse((loadSave(name).data || {})['zodiac_cg_prog_' + name] || '') || {}, v = Math.max(0, Math.floor(+((p.ts || {}).pw) || 0));
  if (c) try { c.put('gd_pw_' + name, String(v), 600); } catch (e) { } return v;
}
function gdOffFor(name) { // 不能使用公會的原因（空字串＝可以用）
  if (!gdSa()) return 'setup';
  if (!gdLive()) { var t = gdProp('GUILD_TESTERS').split(/[,，\s]+/); if (t.indexOf('*') < 0 && t.indexOf(name) < 0) return 'soon'; }
  return '';
}
function gdWho(u, ctx, quick) { // quick：2 分鐘內用上次的角色資料，不用每次讀整張玩家表和排行表。會檢查等級或班級的動作不能用
  var c = txCache(), k = 'gd_who_' + u.name, hit = quick && c ? parse(c.get(k)) : null; if (hit) return Object.assign({ name: u.name, pw: 0 }, hit);
  var x = (ctx || socUsers()).U[u.name]; if (!x) throw new Error('找不到玩家資料');
  var o = rankFind(u.name), ch = o && o.d && o.d.ch, w = { uid: x.sid, cn: cleanTxt((ch && ch.name) || x.cn || '冒險者', 16), lv: o ? o.lv : x.lv, cls: (o && o.cls) || '' };
  if (c) try { c.put(k, JSON.stringify(w), 120); } catch (e) { } return Object.assign({ name: u.name, pw: 0 }, w);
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
  var mem = gdRead([gdM(me.uid)])[0] || { gid: '', apps: {}, inv: {}, cool: 0 }, now = Date.now(), C = gdCfg(), g = null, pl = null, wal = null, stop = false, due = 0, chest = 0, rank = 0, grow = null;
  if (mem.gid) {
    var two = gdRead([gdG(mem.gid), gdP(me.uid)].concat(gdHasBoss() ? gdBossDuePaths(mem.gid, me.uid) : []).concat(gdHasGrow() ? gdChestPaths(mem.gid, me.uid) : [])); g = two[0]; pl = two[1]; if (gdHasBoss() && g && g.lv >= GD_BOSS_LV) due = gdBossDuePick(two.slice(2)).length;
    if (gdHasGrow() && g && g.st === 'ok') { chest = gdChestDue(mem.gid, pl, two.slice(-4)).length; if (gdHasRank()) { if (light) try { gdRankSettle(); } catch (e0) { } var rd = gdRankDue(mem.gid, pl, two[two.length - 1]); rank = rd && !rd.got ? 1 : 0; } }
    if (g && g.st === 'pay' && g.maker === me.uid && !light) { try { wal = withLock(function () { return gdSettle(u, mem.gid, g.tx); }); g = gdRead([gdG(mem.gid)])[0]; } catch (e) { g = null; } }
    if (g && g.st === 'stop') stop = true;
    if (g && g.st !== 'ok') g = null;
  }
  var inv = Object.keys(mem.inv || {}).filter(function (k) { return !g && mem.inv[k].at + C.invDays * 86400000 > now; });
  if (stop) return { success: true, off: 'stop' };
  if (light) return { success: true, in: !!g, app: g ? gdFull(g, mem.gid, me.uid).appN : 0, noticeAt: g ? g.noticeAt || 0 : 0, inv: inv.length, quest: g && g.lv >= GD_LV.quest ? gdReady(pl) : 0, boss: g ? due : 0, chest: chest, rank: rank, bonus: g && gdHasGrow() ? gdBonusUse(g) : null };
  if (g && gdHasGrow()) grow = gdTitleRun(u, me, mem.gid, g, pl);
  var out = { success: true, mode: gdLive() ? 'live' : 'test', now: now, cfg: { minJoin: C.minJoin, minCreate: C.minCreate, cost: C.cost, coolH: C.coolH }, me: { uid: me.uid, cn: me.cn, lv: me.lv, pw: gdPower(me.name) },
    cool: mem.cool > now ? mem.cool : 0, guild: g ? gdFull(g, mem.gid, me.uid) : null, coin: (pl || {}).coin || 0, quest: g && g.lv >= GD_LV.quest ? gdReady(pl) : 0, boss: g ? due : 0, chest: chest, rank: rank, lvs: { quest: GD_LV.quest, shop: GD_LV.shop, boss: gdHasBoss() ? GD_BOSS_LV : 5, pet: gdHasGrow() ? GD_PET_LV : 4, research: gdHasGrow() ? GD_RES_LV : 6 }, bonus: g && gdHasGrow() ? gdBonusUse(g) : null, stats: grow && grow.stats, titles: grow ? grow.got : [], grow: gdHasGrow(),
    apps: g ? [] : Object.keys(mem.apps || {}).map(function (k) { return { gid: k, name: mem.apps[k].name, at: mem.apps[k].at }; }), inv: inv.map(function (k) { return { gid: k, name: mem.inv[k].name, by: mem.inv[k].by, at: mem.inv[k].at }; }) };
  if (g) {
    var mp = gdG(mem.gid) + '/members/' + me.uid, m = gdRead([mp])[0];
    if (m) { out.total = m.total || 0; if (m.pw !== out.me.pw || m.lv !== me.lv || m.cn !== me.cn) gdRun(function (T) { if (T.get([mp])[0]) T.update(mp, { pw: out.me.pw, lv: me.lv, cn: me.cn, up: now }); }); }
    var ss = Object.keys(gdSids(mem.gid)), on = {}; ss.length && (on = socOnline(ss)); out.online = Object.keys(on).length;
  }
  if (wal) { out.wallet = wal.wallet; out.at = wal.at; }
  return out;
}
/* ---------- 第二階段（2026/12/28）：捐獻、公會任務、貢獻幣、公會商店 ----------
   guildPlayers/{uid}                個人資產：貢獻幣 coin、累積貢獻 total、今天的進度 daily、本週已領 wk、限購 buy、處理中的交易 pending。退出或解散公會都不會刪
   guildPlayers/{uid}/receipts/{tx}  交易收據：同一個交易編號只會成立一次
   guilds/{公會}/donations/{tx}       捐獻紀錄
   guilds/{公會}/quests/{週一日期}     本週共同任務：鎖定的目標人數 base、已發過公會經驗的任務 paid
   guilds/{公會}/quests/{週}/who/{uid} 每位成員這一週的累積量（全公會的總和用加總，不搶同一份文件）

   會動到星語錢包的交易分三步：① 先在 Firestore 留下 pending ② 錢包和「交易標記」（錢包表第 9 欄）用同一次寫入改好
   ③ Firestore 發貢獻幣、記限購、寫收據。中途斷線時，下次打開公會會從斷掉的地方接著做；看標記就知道扣過了沒有，所以不會重複扣款或重複發貨。
   全站共用的鎖只包住 ②（讀寫錢包和信箱）；① 和 ③ 由 Firestore 交易保證只成立一次，所以很多人同時領獎時不用互相等。
   測試模式：不扣也不發金幣、星鑽、星願券、碎片，不寄信；貢獻幣和次數照算（在 test_ 集合）。
   進度來源：守護戰（交易紀錄）、閱讀（閱讀紀錄）讀雲端已有的紀錄；單字、文法、發音由遊戲回報次數，雲端只能檢查速度和每日上限。 */
var GD_DON = [
  { id: 'coin', name: '基礎捐獻', cur: 'starCoin', cost: 1000, coin: 30, exp: 50, fund: 100 },
  { id: 'coin2', name: '進階捐獻', cur: 'starCoin', cost: 5000, coin: 100, exp: 200, fund: 500 },
  { id: 'gem', name: '星鑽捐獻', cur: 'starGem', cost: 50, coin: 150, exp: 300, fund: 750 },
  { id: 'shard', name: '星辰捐獻', cur: 'starShard', cost: 20, coin: 80, exp: 150, fund: 350 },
  { id: 'know', name: '知識捐獻', cur: '', cost: 0, coin: 50, exp: 100, fund: 200 }
];
var GD_DON_MAX = 3, GD_KNOW = { n: 15, need: 10, min: 30, tries: 20 }; // 知識捐獻：雲端出 15 題，一次答對 10 題以上；30 分鐘內交卷
var GD_DAILY = [ // 最後一項：公會 Lv.5 且這週的魔王可以挑戰時是「公會魔王」；其他時候依規格用「通關 1 次星座關卡」代替
  { id: 'word', name: '單字練習', need: 20, unit: '個', coin: 50 }, { id: 'grammar', name: '文法關卡', need: 2, unit: '次', coin: 60 },
  { id: 'read', name: '閱讀探索', need: 1, unit: '篇', coin: 80 }, { id: 'pron', name: '發音練習', need: 10, unit: '個', coin: 50 },
  { id: 'win', name: '星辰守護戰', need: 3, unit: '次', coin: 40 }, { id: 'isle', name: '通關星座關卡', need: 1, unit: '次', coin: 60 }
];
var GD_ALL = { coin: 100, ticket: 20, exp: 200 };
var GD_WEEKLY = [ // need：以 20 位有效成員為基準。規格沒有寫每週任務的獎勵，數字在 GD_WEEK_RW
  { id: 'word', name: '單字知識之塔', need: 1000, unit: '個單字' }, { id: 'grammar', name: '文法魔法研究', need: 100, unit: '次文法關卡' },
  { id: 'read', name: '星辰圖書館', need: 50, unit: '篇閱讀' }, { id: 'pron', name: '聲音魔法石', need: 300, unit: '次發音' },
  { id: 'win', name: '討伐森林魔物', need: 200, unit: '次通關' }, { id: 'star', name: '星座遠征', need: 150, unit: '顆星星' },
  { id: 'login', name: '公會齊心協力', need: 100, unit: '人次登入' }, { id: 'boss', name: '魔王討伐令', need: 10000000, unit: '點傷害', lv: 5 } // 目標不會超過這週魔王的血量，選初級也打得完
];
var GD_WEEK_RW = { coin: 80, exp: 200 }, GD_BASE = [5, 50]; // 每週任務：每位有貢獻的成員領的貢獻幣、公會第一次達成的經驗；目標人數的下限與上限
var GD_LEARN = { word: [30, 600], grammar: [2, 40], pron: [15, 300] }; // 遊戲回報的學習次數：[每分鐘最多, 每天最多]
var GD_LEARNQ = { word: 1, grammar: 1, read: 1, pron: 1 }; // 算進「公會學習任務」的項目
var GD_LV = { quest: 2, shop: 3 };
var GD_SHOP = [ // per：day 每日、week 每週、month 每月、once 永久；lv：公會等級；grow：要安裝「星語公會養成.gs」才開賣
  { id: 'ticket', name: '星願券 ×10', cost: 100, per: 'day', lim: 3, w: { wishTicket: 10 } },
  { id: 'gem', name: '星鑽 ×50', cost: 300, per: 'week', lim: 3, w: { starGem: 50 } },
  { id: 'coin', name: '金幣 ×5,000', cost: 150, per: 'day', lim: 2, w: { starCoin: 5000 } },
  { id: 'shard', name: '星辰碎片 ×20', cost: 250, per: 'week', lim: 5, w: { starShard: 20 } },
  { id: 'fruit', name: '星光果實 ×1', cost: 80, per: 'day', lim: 5, lv: 4, fruit: 1, grow: 1 },
  { id: 'srbox', name: 'SR 卡牌寶箱 ×1', cost: 2000, per: 'month', lim: 1, lv: 8, mail: 'SR' },
  { id: 'ssrfrag', name: 'SSR 卡牌碎片 ×1', cost: 1500, per: 'week', lim: 1, lv: 8, mail: 'SSR' },
  { id: 'badge', name: '公會專屬徽章', cost: 3000, per: 'once', lim: 1, lv: 7, own: 'badge' },
  { id: 'title', name: '傳說公會稱號', cost: 5000, per: 'once', lim: 1, lv: 8, own: 'title', grow: 1 }
];
function gdP(id) { return gdC('guildPlayers') + '/' + id; }
function gdDayOf(t) { return Utilities.formatDate(new Date(t), 'Asia/Taipei', 'yyyy-MM-dd'); }
function gdDay() { return gdDayOf(Date.now()); }
function gdWeekOf(day) { var d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); }
function gdWeek() { return gdWeekOf(gdDay()); }
function gdPer(per) { return per === 'day' ? gdDay() : per === 'week' ? 'W' + gdWeek() : per === 'month' ? gdDay().slice(0, 7) : 'once'; }
function gdById(L, id) { return L.filter(function (x) { return x.id === id; })[0]; }
function gdDaily(p, day) { return p && p.day === day && p.daily ? p.daily : {}; }
function gdCharge() { return gdLive() && GD_PREFIX === null; } // 會不會真的動到錢包和信箱
function gdTxOk(t) { t = String(t || ''); if (!/^[\w-]{8,60}$/.test(t)) throw new Error('交易編號不正確'); return t; }
function gdDayOk(d) { if (d !== gdDay()) throw new Error('日期已經換了，請重新打開這一頁'); }
function gdUpgrade(T, gid, g, exp, fund) { // 加公會經驗與資金；超出的經驗保留到下一級
  var was = g.lv; g.exp = (g.exp || 0) + exp; g.fund = (g.fund || 0) + fund;
  while (g.lv < 20 && g.exp >= gdExpNeed(g.lv)) { g.exp -= gdExpNeed(g.lv); g.lv++; }
  if (g.lv >= 20) g.exp = 0;
  T.update(gdG(gid), { lv: g.lv, exp: g.exp, fund: g.fund, rk: g.st === 'ok' ? gdRk(g) : undefined });
  if (g.lv > was) gdLog(T, gid, 'level', g.name, '公會升到 Lv.' + g.lv + '！');
}
function gdContrib(T, gid, id, m, n) { // 貢獻＝捐獻和任務拿到的貢獻幣
  var day = gdDay(), wk = gdWeek();
  T.update(gdG(gid) + '/members/' + id, { dayKey: day, weekKey: wk, day: (m.dayKey === day ? m.day || 0 : 0) + n, week: (m.weekKey === wk ? m.week || 0 : 0) + n, total: (m.total || 0) + n });
}
function gdTs(p, o) { var s = p.ts = Object.assign({}, p.ts || {}); Object.keys(o).forEach(function (k) { s[k] = (s[k] || 0) + o[k]; }); } // 公會稱號用的累積次數：q 公會任務、l 學習任務、fd 餵食、bc 挑戰魔王、bk 完成討伐
function gdMine(T, me) { // 操作者的公會、個人資產、成員資料（都在交易裡讀）
  var A = gdActor(T, me), r = T.get([gdP(me.uid), gdG(A.gid) + '/members/' + me.uid]); if (!r[1]) throw new Error('找不到公會成員資料');
  A.p = r[0] || {}; A.m = r[1]; return A;
}

/* ----- 會動到錢包或信箱的交易 ----- */
/** prep(A)：檢查條件，回傳這筆交易要做的事 { kind, item, name, w 錢包增減, mail 信件獎勵, coin 貢獻幣增減, exp, fund, con 貢獻, don 算一次捐獻, q 任務, buy 限購, own 擁有, fruit 星光果實, ts 稱號次數, log } */
function gdTrade(u, me, tx, b, prep) {
    var pp = gdP(me.uid), rp = pp + '/receipts/' + tx, bal = null; if (b.push) withLock(function () { if (!gdRead([rp])[0]) walletPush(u, b.push.wallet, b.push.at, b.push.log); });
    var d = gdRun(function (T) {
      if (T.get([rp])[0]) return null; // 收據也在交易裡讀：同一個編號同時送兩次，只會成立一次
      var A = gdMine(T, me); if (A.p.pending && A.p.pending.tx === tx) return A.p.pending; if (A.p.pending) throw new Error('上一筆公會交易還在處理，請再試一次');
      var x = Object.assign(prep(A), { tx: tx, gid: A.gid, mAt: A.m.at, day: gdDay(), cn: me.cn, ch: gdCharge(), sq: gdSeq(A.p) });
      Object.keys(x.w || {}).forEach(function (k) { if (!x.ch || x.w[k] >= 0) return; bal = bal || walletOf(getWalletSheet(u.name)); if (bal[k] < -x.w[k]) throw new Error(RES_NAMES[k] + '不夠'); }); // 真正扣款時會在鎖裡再檢查一次
      if ((x.coin || 0) < 0 && (A.p.coin || 0) < -x.coin) throw new Error('貢獻幣不夠');
      T.set(pp, Object.assign({}, A.p, { pending: x, sq: x.sq })); return x;
    });
    if (!d) return b.push ? Object.assign({ already: true }, gdWal(u)) : { already: true };
    gdFinish(u, me, d); return b.push || d.w ? gdWal(u) : {};
}
function gdSeq(p) { return Math.max((p.sq || 0) + 1, Date.now()); } // 交易序號：同一位玩家一定越來越大（玩家資料被清掉也一樣）
/** 在鎖裡呼叫；可以重複執行。錢包第 9 欄記著最後一筆公會交易「gd:序號:編號」（取消的是 gx）：
 * 序號比它小＝早就處理完了；相同＝這筆扣過了；比較大才扣款。這樣鎖裡不用再連 Firestore，全班同時領獎也不會卡住 */
function gdPay(u, me, d) {
  var pp = gdP(me.uid); if (!d.sq || d.mail) { var s = gdRead([pp])[0]; if (!s || !s.pending || s.pending.tx !== d.tx) return; } // 沒有序號的舊交易、有信件的交易照原本的方式確認
  if (d.ch && d.w) {
    var w = getWalletSheet(u.name), sh = sheet('wallet'), mark = 'gd:' + (d.sq ? d.sq + ':' : '') + d.tx, last = /^(gd|gx):(\d+):/.exec(w && w.mark || ''), gone = last && d.sq === +last[2] && last[1] === 'gx';
    if (d.sq && last && +last[2] > d.sq) return;
    if (!w || w.mark !== mark) {
      var wl = walletOf(w), low = gone || Object.keys(d.w).some(function (k) { return wl[k] + d.w[k] < 0; });
      if (low) { // 還沒扣款，餘額卻不夠了：取消這一筆，什麼都沒有扣、也沒有給
        if (d.sq && w && !gone) { sh.getRange(w.row, 9).setValue('gx:' + d.sq + ':' + d.tx); SpreadsheetApp.flush(); } // 先記下取消，晚到的重送不會再扣
        gdRun(function (T) { var p = T.get([pp])[0]; if (p && p.pending && p.pending.tx === d.tx) T.update(pp, { pending: undefined }); });
        var e = new Error('餘額不夠，這筆交易已經取消，沒有扣款'); e.gdCancel = true; throw e;
      }
      Object.keys(d.w).forEach(function (k) { wl[k] += d.w[k]; });
      var at = Math.max(Date.now(), w ? w.at + 1 : 0), row = walletRow(u.name, wl, at).concat([mark]);
      if (w) sh.getRange(w.row, 1, 1, 9).setValues([row]); else sh.appendRow(row); // 金額和標記同一次寫入
      var c = txCache(); if (c) try { c.put('wat_' + u.name, String(at), 21600); } catch (e2) { }
      ledgSafe(function () { ledgWallet(u.name, w, wl, '星辰公會', d.tx, d.name + '（公會 ' + d.gid + '）'); });
      SpreadsheetApp.flush();
      if (typeof dsMirror === 'function') dsMirror('wallet', u.name, { w: wl, at: at });
    }
  }
  if (d.ch && d.mail) {
    var id = 'gd' + hash('gdmail', me.uid + '|' + d.tx).slice(0, 18);
    if (!rows('mail').some(function (r) { return String(r[0]) === id; })) { mailAdd([id, u.name, '🏰 公會商店：' + d.name, '親愛的冒險者：\n\n這是你在公會商店用貢獻幣換到的「' + d.name + '」，請收下。', JSON.stringify(d.mail), '', new Date(), '公會商店']); SpreadsheetApp.flush(); }
  }
}
function gdFinish(u, me, d) { // 可以重複執行
  var pp = gdP(me.uid); if (d.ch && (d.w || d.mail)) withLock(function () { gdPay(u, me, d); });
  gdRun(function (T) {
    var r = T.get([pp, pp + '/receipts/' + d.tx, gdG(d.gid), gdG(d.gid) + '/members/' + me.uid]), p = r[0], g = r[2], m = r[3], now = Date.now();
    if (r[1] || !p || !p.pending || p.pending.tx !== d.tx) return;
    p = Object.assign({}, p); delete p.pending;
    p.coin = Math.max(0, (p.coin || 0) + (d.coin || 0)); if (d.con) p.total = (p.total || 0) + d.con;
    if ((d.don || d.q) && !(p.day > d.day)) { // 過了午夜才補完的交易，不要蓋掉今天的進度
      var D = gdDaily(p, d.day); if (d.don) D.don = (D.don || 0) + 1; if (d.q) { D.q = D.q || {}; D.q[d.q] = 1; }
      p.day = d.day; p.daily = D;
    }
    if (d.buy) { var B = p.buy = p.buy || {}, o = B[d.item]; B[d.item] = { p: d.buy, n: (o && o.p === d.buy ? o.n : 0) + 1 }; }
    if (d.own) { p.own = p.own || {}; p.own[d.own] = now; }
    if (d.fruit) p.fruit = (p.fruit || 0) + d.fruit; if (d.ts) gdTs(p, d.ts);
    if (d.know) delete p.know;
    T.set(pp, p);
    T.set(pp + '/receipts/' + d.tx, { kind: d.kind, item: d.item, gid: d.gid, day: d.day, coin: d.coin || 0, at: now });
    if (d.don) T.set(gdG(d.gid) + '/donations/' + d.tx, { t: now, uid: me.uid, cn: d.cn, item: d.item, cur: d.cur || '', cost: d.cost || 0, coin: d.coin, exp: d.exp, fund: d.fund });
    if (g && (g.st === 'ok' || g.st === 'stop')) { if (d.exp || d.fund) gdUpgrade(T, d.gid, g, d.exp || 0, d.fund || 0); if (d.log) gdLog(T, d.gid, d.kind, d.cn, d.log); }
    if (d.con && m && m.at === d.mAt) gdContrib(T, d.gid, me.uid, m, d.con);
  });
}
function gdResume(u, me) { // 上次中斷的交易：先接著做完
  var p = gdRead([gdP(me.uid)])[0], d = p && p.pending; if (!d) return {};
  try { gdFinish(u, me, d); } catch (e) { if (!e.gdCancel) throw e; }
  return d.w && d.ch ? gdWal(u) : {};
}

/* ----- 捐獻 ----- */
function gdDonateAct(u, me, b) {
  var x = gdById(GD_DON, String(b.item || '')); if (!x || x.id === 'know') throw new Error('沒有這個捐獻方案'); gdDayOk(b.day); if (b.price !== undefined && +b.price !== x.cost) throw new Error('捐獻的費用已經更新，請重新打開這一頁');
  return gdTrade(u, me, gdTxOk(b.txid), b, function (A) { var w = {}; w[x.cur] = -x.cost; return Object.assign(gdDonDo(A, x), { w: w, cur: x.cur, cost: x.cost, log: x.name + '：' + x.cost + ' ' + RES_NAMES[x.cur] }); });
}
function gdDonDo(A, x) {
  if ((gdDaily(A.p, gdDay()).don || 0) >= GD_DON_MAX) throw new Error('今天已經捐獻 ' + GD_DON_MAX + ' 次了，明天再來');
  return { kind: 'donate', item: x.id, name: x.name, coin: x.coin, exp: x.exp, fund: x.fund, con: x.coin, don: 1 };
}
function gdKnowStart(me, lv) { // 知識捐獻：雲端出題，答案只留在雲端
  lv = lv === 'junior' ? 'junior' : 'elem';
  var B = wbBank(), ids = crsShuffle(B.list.filter(function (w) { return w.lv === lv && !w.off && w.n; }).map(function (w) { return w.id; })).slice(0, GD_KNOW.n);
  var qs = crsQuiz({ ids: ids }, B.list, B.by).slice(0, GD_KNOW.n), id = 'kn-' + uid(), day = gdDay(); if (qs.length < GD_KNOW.n) throw new Error('題庫的單字不夠出題');
  gdRun(function (T) {
    var A = gdMine(T, me), D = gdDaily(A.p, day);
    if ((D.don || 0) >= GD_DON_MAX) throw new Error('今天已經捐獻 ' + GD_DON_MAX + ' 次了，明天再來');
    if ((D.kn || 0) >= GD_KNOW.tries) throw new Error('今天挑戰知識捐獻太多次了，明天再來');
    D.kn = (D.kn || 0) + 1; T.set(gdP(me.uid), Object.assign({}, A.p, { day: day, daily: D, quiz: { id: id, at: Date.now(), qs: JSON.stringify(qs) } }));
  });
  return { success: true, id: id, need: GD_KNOW.need, min: GD_KNOW.min, qs: qs.map(function (q) { return q.t === 'spell' ? { t: q.t, q: q.q, pat: q.pat } : { t: q.t, q: q.q, o: q.o }; }) };
}
function gdKnowEnd(u, me, b) { // 交卷：同一份考卷只能用一次
  var id = String(b.quiz || ''), tx = gdTxOk(id), pp = gdP(me.uid), x = gdById(GD_DON, 'know');
  if (gdRead([pp + '/receipts/' + tx])[0]) return { already: true, pass: true };
  var g = gdRun(function (T) {
    var p = gdMine(T, me).p, q = p.quiz; if (q && q.id === id && q.res) return parse(q.res); // 已經改過：回傳同一個結果
    if (!q || q.id !== id) throw new Error('找不到這份題目，請重新開始');
    var late = Date.now() - q.at > (GD_KNOW.min + 1) * 60000, r = crsGrade(parse(q.qs) || [], [].concat(b.ans || []).slice(0, GD_KNOW.n)), n = Object.assign({}, p);
    var out = { ok: r.ok, n: r.n, need: GD_KNOW.need, rv: r.rv, late: late, pass: !late && r.ok >= GD_KNOW.need };
    n.quiz = { id: id, res: JSON.stringify(out) }; if (out.pass) n.know = id; T.set(pp, n); return out;
  });
  if (g.pass) gdTrade(u, me, tx, {}, function (A) { if (A.p.know !== id) throw new Error('這份題目已經用過了'); return Object.assign(gdDonDo(A, x), { know: 1, log: x.name + '：答對 ' + GD_KNOW.need + ' 題以上' }); });
  return g;
}
function gdDonView(me) {
  var A = gdMyGuild(me), p = gdRead([gdP(me.uid)])[0] || {}, day = gdDay();
  return { success: true, day: day, coin: p.coin || 0, used: gdDaily(p, day).don || 0, max: GD_DON_MAX, know: { n: GD_KNOW.n, need: GD_KNOW.need, min: GD_KNOW.min }, items: GD_DON,
    list: gdQuery(gdG(A.gid), gdQ('donations', 't', true, 20)).map(function (d) { return { t: d.t, cn: d.cn, name: (gdById(GD_DON, d.item) || {}).name || d.item, coin: d.coin, exp: d.exp, fund: d.fund }; }) };
}

/* ----- 公會任務 ----- */
function gdTail(k, n, since) { // 從試算表最下面往上讀，讀到 since 以前就停（第一欄是時間）
  var sh = sheet(k), end = sh.getLastRow(), out = [];
  while (end >= 2) {
    var from = Math.max(2, end - 999), v = sh.getRange(from, 1, end - from + 1, n).getValues();
    for (var i = v.length - 1; i >= 0; i--) { var t = dmTime(v[i][0]); if (t && t < since - 3600000) return out; if (t >= since) out.push({ t: t, r: v[i] }); }
    end = from - 1;
  }
  return out;
}
function gdProof(name, joined) { // 雲端已有的紀錄：今天和本週（加入公會以後）的戰鬥與閱讀。每次重新計算，不會重複累加
  var day = gdDay(), ws = Date.parse(gdWeek() + 'T00:00:00+08:00'), from = Math.max(ws, joined || 0), D = { win: 0, isle: 0, read: 0, quiz: 0 }, qz = {}, W = { win: 0, star: 0, read: 0 }, dr = {}, wr = {};
  gdTail('tx', 8, ws).forEach(function (x) { // 練習模式不會回報；標成「⚠異常」的不算
    if (String(x.r[1]) !== name) return;
    if (String(x.r[2]) === 'course') { var m = /^(\S+) (\d+)分/.exec(String(x.r[3])); if (m && +m[2] >= CRS_PASS && gdDayOf(x.t) === day) qz[m[1]] = 1; return; } // 正式小測驗：同一單元一天只算一次
    if (String(x.r[2]) !== 'battle' || String(x.r[7])) return;
    var isle = /^isle:/.test(String(x.r[3])), s = Math.max(1, Math.min(3, +x.r[4] || 1));
    if (gdDayOf(x.t) === day) { D.win++; if (isle) D.isle++; }
    if (x.t >= from) { W.win++; if (isle) W.star += s; }
  });
  gdTail('rlog', 5, ws).forEach(function (x) { // 同一篇一天只算一次，60 分以上才算完成
    if (String(x.r[1]) !== name || !(+x.r[4] >= 60)) return; var d = gdDayOf(x.t), id = String(x.r[2]);
    if (d === day) dr[id] = 1; if (x.t >= from) wr[d + '|' + id] = 1;
  });
  D.quiz = Object.keys(qz).length; D.read = Object.keys(dr).length; W.read = Object.keys(wr).length; return { D: D, W: W };
}
function gdWeekDoc(gid, wk, n) { // 每週第一次使用時，依上週有參加的人數鎖定目標；之後退出公會不會降低目標
  var path = gdG(gid) + '/quests/' + wk, w = gdRead([path])[0]; if (w) return w;
  var last = gdWeekOf(new Date(Date.parse(wk + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10)), act = gdWho7(gid, last).length, base = Math.max(GD_BASE[0], Math.min(GD_BASE[1], act || n));
  return gdRun(function (T) { var o = T.get([path])[0]; if (o) return o; o = { base: base, at: Date.now(), paid: {} }; T.set(path, o); return o; });
}
function gdWho7(gid, wk) { return gdQuery(gdG(gid) + '/quests/' + wk, { from: [{ collectionId: 'who' }], limit: 300 }); }
function gdSyncAct(u, me, b) { // 更新我的任務進度（打開公會任務、登入、學習告一段落時呼叫）
  var A0 = gdMyGuild(me), now = Date.now(), day = gdDay(), wk = gdWeek(), mp = gdG(A0.gid) + '/members/' + me.uid, m0 = gdRead([mp])[0]; if (!m0) throw new Error('找不到公會成員資料');
  var E = gdProof(u.name, m0.at), R = b.rep && typeof b.rep === 'object' ? b.rep : null; if (R && (!/^[\w-]{8,60}$/.test(String(R.id)) || R.day !== day)) R = null;
  gdWeekDoc(A0.gid, wk, A0.g.n); if (gdHasRank()) gdRankTouch(A0.gid, A0.g); var bm = gdHasBoss() && A0.g.lv >= GD_BOSS_LV && gdBossNeed(u.name, A0.gid, wk);
  return gdRun(function (T) {
    var A = gdMine(T, me), p = A.p, was = JSON.stringify(p), D = Object.assign({}, gdDaily(p, day)), add = {}, seq = p.seq || []; if (A.gid !== A0.gid) throw new Error('公會已經變更，請重新打開');
    if (R && seq.indexOf(R.id) < 0) {
      var mins = Math.max(1, (now - Math.max(p.repAt || 0, Date.parse(day + 'T00:00:00+08:00'))) / 60000);
      Object.keys(GD_LEARN).forEach(function (k) { var L = GD_LEARN[k], n = Math.min(gdInt(R[k], 0, L[1], 0), Math.ceil(L[0] * mins), L[1] - (D[k] || 0)); if (n > 0) { add[k] = n; D[k] = (D[k] || 0) + n; } });
      seq = seq.concat([R.id]).slice(-20); p = Object.assign({}, p, { repAt: now });
    }
    ['win', 'isle', 'read', 'quiz'].forEach(function (k) { if (E.D[k] > (D[k] || 0)) D[k] = E.D[k]; }); if (bm) D.m = 1; else delete D.m; if (gdHasGrow()) gdPetLearn(T, A, me, D);
    p = Object.assign({}, p, { day: day, daily: D, seq: seq }); if (JSON.stringify(p) !== was) T.set(gdP(me.uid), p);
    var low = A.g.lv < GD_LV.quest; if (low && !gdHasGrow()) return {};
    var wp = gdG(A.gid) + '/quests/' + wk + '/who/' + me.uid, W = T.get([wp])[0] || {}, w0 = JSON.stringify(W); W = Object.assign({}, W, { cn: me.cn, days: Object.assign({}, W.days || {}) });
    W.days[day] = 1; W.login = Object.keys(W.days).length; if (gdHasGrow()) gdActDay(W, D, day); if (!low) Object.keys(add).forEach(function (k) { W[k] = (W[k] || 0) + add[k]; });
    if (!low) ['win', 'star', 'read'].forEach(function (k) { W[k] = Math.max(W[k] || 0, E.W[k]); });
    if (JSON.stringify(W) !== w0) T.set(wp, W);
    return {};
  });
}
function gdSum(L, k) { return L.reduce(function (a, x) { return a + (x[k] || 0); }, 0); }
function gdGoal(q, base, hp) { var n = Math.ceil(q.need * base / 20); return q.id === 'boss' && hp ? Math.min(n, hp) : n; }
function gdQn(D, x) { return x.id !== 'isle' ? D[x.id] || 0 : D.boss ? D.boss : D.m ? 0 : D.isle || 0; } // D.m＝今天這一項要打公會魔王
function gdBossHp(gid, wk) { var b = gdHasBoss() ? gdRead([gdB(gid, wk)])[0] : null; return b ? b.hp0 : 0; }
function gdQuestView(me) {
  var A = gdMyGuild(me), day = gdDay(), wk = gdWeek(), p = gdRead([gdP(me.uid)])[0] || {}, D = gdDaily(p, day), q = D.q || {}, out = { success: true, day: day, week: wk, lv: A.g.lv, bossLv: gdHasBoss() ? GD_BOSS_LV : 5, open: A.g.lv >= GD_LV.quest, need: GD_LV.quest, coin: p.coin || 0, all: { coin: GD_ALL.coin, ticket: GD_ALL.ticket, exp: GD_ALL.exp, got: !!q.all }, weekRw: GD_WEEK_RW, weekly: [] };
  out.daily = GD_DAILY.map(function (x) { return { id: x.id, name: x.id === 'isle' && (D.m || D.boss) ? '公會魔王' : x.name, need: x.need, unit: x.unit, coin: x.coin, n: Math.min(x.need, gdQn(D, x)), got: !!q[x.id] }; });
  if (!out.open) return out;
  var w = gdWeekDoc(A.gid, wk, A.g.n), L = gdWho7(A.gid, wk), mine = L.filter(function (x) { return x._id === me.uid; })[0] || {}, got = p.wk && p.wk.k === wk ? p.wk.q || {} : {};
  var bh = gdHasBoss() && A.g.lv >= GD_BOSS_LV ? gdBossHp(A.gid, wk) : 0; out.base = w.base; out.weekly = GD_WEEKLY.filter(function (x) { return A.g.lv >= (x.lv || 0) && (x.id !== 'boss' || gdHasBoss()); }).map(function (x) { return { id: x.id, name: x.name, unit: x.unit, goal: gdGoal(x, w.base, bh), n: gdSum(L, x.id), mine: mine[x.id] || 0, got: !!got[x.id] }; });
  return out;
}
function gdDailyDone(D) { return GD_DAILY.every(function (x) { return gdQn(D, x) >= x.need; }); }
function gdReady(p) { // 現在有幾個每日任務獎勵可以領（紅點用，看上次更新的進度）
  var D = gdDaily(p, gdDay()), q = D.q || {}; return GD_DAILY.filter(function (x) { return gdQn(D, x) >= x.need && !q[x.id]; }).length + (gdDailyDone(D) && !q.all ? 1 : 0);
}
function gdQuestAct(u, me, b) {
  var id = String(b.item || ''), x = gdById(GD_DAILY, id), lock = function (g) { if (g.lv < GD_LV.quest) throw new Error('公會 Lv.' + GD_LV.quest + ' 開放公會任務'); }; gdDayOk(b.day); if (!x && id !== 'all') throw new Error('沒有這個公會任務');
  if (id === 'all') return gdTrade(u, me, 'all-' + b.day + '-' + me.uid, b, function (A) {
    lock(A.g); var D = gdDaily(A.p, b.day); if ((D.q || {}).all) throw new Error('今天已經領過了'); if (!gdDailyDone(D)) throw new Error('還有任務沒完成');
    return { kind: 'quest', item: 'all', name: '每日任務全部完成', w: { wishTicket: GD_ALL.ticket }, coin: GD_ALL.coin, con: GD_ALL.coin, exp: GD_ALL.exp, q: 'all', log: '完成今天全部的公會任務' };
  });
  return gdRun(function (T) {
    var A = gdMine(T, me), D = gdDaily(A.p, b.day); lock(A.g); D.q = D.q || {}; if (D.q[id]) return { already: true };
    if (gdQn(D, x) < x.need) throw new Error('這個任務還沒完成'); D.q[id] = 1;
    var p = Object.assign({}, A.p, { day: b.day, daily: D, coin: (A.p.coin || 0) + x.coin, total: (A.p.total || 0) + x.coin }); gdTs(p, { q: 1, l: GD_LEARNQ[id] ? 1 : 0 }); T.set(gdP(me.uid), p);
    if (gdHasGrow()) gdPetAdd(T, A.gid, A.g, me, GD_PET_EXP.quest);
    gdContrib(T, A.gid, me.uid, A.m, x.coin); return { coin: x.coin };
  });
}
function gdWeekAct(me, b) { // 每週共同任務：公會達標，而且自己有貢獻才能領；換公會也不能再領同一項
  var x = gdById(GD_WEEKLY, String(b.item || '')), wk = gdWeek(); if (!x) throw new Error('沒有這個共同任務'); if (b.week !== wk) throw new Error('已經換到新的一週了，請重新打開這一頁');
  var A0 = gdMyGuild(me), w0 = gdWeekDoc(A0.gid, wk, A0.g.n), L = gdWho7(A0.gid, wk); // 一週內的累積只會增加，所以先在交易外加總
  if (!L.some(function (y) { return y._id === me.uid && y[x.id] > 0; })) throw new Error('你這週還沒有參與這個任務');
  if (A0.g.lv < (x.lv || 0)) throw new Error('公會 Lv.' + x.lv + ' 開放這個任務');
  if (gdSum(L, x.id) < gdGoal(x, w0.base, x.id === 'boss' ? gdBossHp(A0.gid, wk) : 0)) throw new Error('公會還沒有達成這個目標');
  return gdRun(function (T) {
    var A = gdMine(T, me), qp = gdG(A.gid) + '/quests/' + wk, w = T.get([qp])[0], K = A.p.wk && A.p.wk.k === wk ? A.p.wk : { k: wk, q: {} }; if (A.gid !== A0.gid) throw new Error('公會已經變更，請重新打開');
    if (A.g.lv < GD_LV.quest) throw new Error('公會 Lv.' + GD_LV.quest + ' 開放公會任務'); if (K.q[x.id]) return { already: true }; K.q[x.id] = 1;
    var p = Object.assign({}, A.p, { wk: K, coin: (A.p.coin || 0) + GD_WEEK_RW.coin, total: (A.p.total || 0) + GD_WEEK_RW.coin }); gdTs(p, { q: 1, l: GD_LEARNQ[x.id] ? 1 : 0 }); T.set(gdP(me.uid), p);
    if (!(w.paid || {})[x.id]) { var paid = Object.assign({}, w.paid || {}); paid[x.id] = 1; T.update(qp, { paid: paid }); gdUpgrade(T, A.gid, A.g, GD_WEEK_RW.exp, 0); if (gdHasGrow()) gdPetAdd(T, A.gid, A.g, null, GD_PET_EXP.quest); gdLog(T, A.gid, 'quest', A.g.name, '達成每週任務「' + x.name + '」'); }
    gdContrib(T, A.gid, me.uid, A.m, GD_WEEK_RW.coin); return { coin: GD_WEEK_RW.coin };
  });
}

/* ----- 公會商店 ----- */
function gdLeft(p, s) { var o = (p.buy || {})[s.id]; return Math.max(0, s.lim - (o && o.p === gdPer(s.per) ? o.n : 0)); }
function gdSoon(s) { return s.grow && !gdHasGrow() ? 4 : 0; }
function gdShopView(me) {
  var A = gdMyGuild(me), p = gdRead([gdP(me.uid)])[0] || {};
  return { success: true, lv: A.g.lv, open: A.g.lv >= GD_LV.shop, need: GD_LV.shop, coin: p.coin || 0, items: GD_SHOP.filter(function (s) { return !s.off; }).map(function (s) { return { id: s.id, name: s.name, cost: s.cost, per: s.per, lim: s.lim, left: gdLeft(p, s), lv: s.lv || GD_LV.shop, soon: gdSoon(s) }; }) };
}
function gdBuyAct(u, me, b) {
  var s = gdById(GD_SHOP, String(b.item || '')); if (!s) throw new Error('沒有這個公會商品'); if (s.off) throw new Error('這個商品目前沒有上架'); if (gdSoon(s)) throw new Error('這個商品還沒有開放'); if (+b.cost !== s.cost) throw new Error('價格已經更新，請重新打開商店');
  return gdTrade(u, me, gdTxOk(b.txid), b, function (A) {
    var need = s.lv || GD_LV.shop; if (A.g.lv < need) throw new Error('公會 Lv.' + need + ' 才能購買'); if (!gdLeft(A.p, s)) throw new Error('這個商品的限購次數已經用完了');
    var e = Math.floor(Math.random() * 5) * 10, rw = s.mail === 'SR' ? [{ k: 'card:' + (e + 6 + Math.floor(Math.random() * 3)), n: 1 }] : s.mail === 'SSR' ? [{ k: 'cf:' + (e + 9 + Math.floor(Math.random() * 2)), n: 1 }] : null; // 卡號：每個屬性 10 張，第 6～8 張是 SR、第 9～10 張是 SSR（和 cardgame.js 一致）
    var x = { kind: 'shop', item: s.id, name: s.name, coin: -s.cost, buy: gdPer(s.per) }; if (s.w) x.w = s.w; if (rw) x.mail = rw; if (s.own) x.own = s.own; if (s.fruit) x.fruit = s.fruit; return x;
  });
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
  var day = gdDay(), wk = gdWeek(), own = L.length ? gdRead(L.map(function (m) { return gdP(m._id); })) : [], bdg = {}; L.forEach(function (m, i) { bdg[m._id] = !!(own[i] && own[i].own && own[i].own.badge); });
  socProfiles(L.map(function (m) { return ctx.S[m._id]; }).filter(Boolean), ctx).forEach(function (p) { prof[p.sid] = p; });
  return { success: true, role: A.role, list: L.map(function (m) { var p = prof[m._id] || {}; return { uid: m._id, cn: p.name || m.cn, ch: p.ch || '', fr: p.fr || '', title: p.title || '', lv: p.lv || m.lv, pw: m.pw || 0, role: gdRole(A.g, m._id), day: m.dayKey === day ? m.day || 0 : 0, week: m.weekKey === wk ? m.week || 0 : 0, total: m.total || 0, bdg: bdg[m._id], online: !!p.online, last: last[m._id] || 0, at: m.at, gone: !prof[m._id] }; }) };
}
function guildAct(b) {
  var u = auth(b), op = String(b.op || 'me');
  if (PERMS[u.role]) throw new Error('管理員帳號不能加入公會');
  var off = gdOffFor(u.name); if (off) { if (op === 'me' || op === 'badge') return { success: true, off: off }; throw new Error('公會系統目前還沒有開放'); }
  if (op !== 'badge' && !gdCfg().on) { if (op === 'me') return { success: true, off: 'closed' }; throw new Error('公會系統目前暫停開放'); }
  socSeen(u.name); if (gdHasRank()) gdTune();
  var ctx = null, users = function () { return ctx || (ctx = socUsers()); }, me = gdWho(u, null, ['create', 'join', 'cancel'].indexOf(op) < 0), r = {};
  if (['me', 'sync', 'quests', 'donates', 'shop', 'donate', 'know', 'knowEnd', 'questClaim', 'weekClaim', 'buy', 'boss', 'bossStart', 'bossEnd', 'bossClaim', 'pet', 'feed', 'treasure', 'chest', 'ranking', 'rankClaim', 'leave', 'dissolve'].indexOf(op) >= 0) r = gdResume(u, me);
  switch (op) {
    case 'badge': return gdMeView(u, me, true);
    case 'me': return Object.assign({}, r, gdMeView(u, me));
    case 'sync': gdSyncAct(u, me, b); return { success: true, quest: gdReady(gdRead([gdP(me.uid)])[0]), bonus: gdHasGrow() ? gdBonusUse(gdMyGuild(me).g) : null };
    case 'quests': gdSyncAct(u, me, b); return gdQuestView(me);
    case 'donates': return gdDonView(me);
    case 'shop': return gdShopView(me);
    case 'donate': r = gdDonateAct(u, me, b); break;
    case 'know': return gdKnowStart(me, b.lv);
    case 'knowEnd': r = gdKnowEnd(u, me, b); break;
    case 'questClaim': r = gdQuestAct(u, me, b); break;
    case 'weekClaim': r = gdWeekAct(me, b); break;
    case 'buy': r = gdBuyAct(u, me, b); break;
    case 'boss': case 'bossRank': if (!gdHasBoss()) throw new Error('公會魔王還沒有安裝'); return Object.assign({}, r, gdBossAct(op, u, me, b));
    case 'bossOpen': case 'bossStart': case 'bossEnd': case 'bossClaim': if (!gdHasBoss()) throw new Error('公會魔王還沒有安裝'); r = gdBossAct(op, u, me, b); break;
    case 'pet': case 'research': case 'treasure': if (!gdHasGrow()) throw new Error('這項公會功能還沒有安裝'); return Object.assign({}, r, gdGrowAct(op, u, me, b));
    case 'feed': case 'resUp': case 'chest': if (!gdHasGrow()) throw new Error('這項公會功能還沒有安裝'); r = gdGrowAct(op, u, me, b); break;
    case 'ranking': if (!gdHasRank()) return { success: true, none: true }; return Object.assign({}, r, gdRankAct(op, u, me, b));
    case 'rankIn': if (!gdHasRank()) throw new Error('這項公會功能還沒有安裝'); return gdRankAct(op, u, me, b);
    case 'rankClaim': if (!gdHasRank()) throw new Error('這項公會功能還沒有安裝'); r = gdRankAct(op, u, me, b); break;
    case 'notices': return gdNoticeView(me);
    case 'say': return Object.assign({ success: true }, gdSayAct(me, b.k));
    case 'list': return { success: true, list: gdTop() };
    case 'search': return { success: true, list: gdSearch(b.q) };
    case 'members': return gdMembersView(me, users());
    case 'apps': var A = gdMyGuild(me); if (!gdCan(A.role, 'review')) throw new Error('你的職位不能審核申請'); return { success: true, list: gdQuery(gdG(A.gid), gdQ('applications', 'at', false, 100)).map(function (a) { return { uid: a._id, cn: a.cn, lv: a.lv, pw: a.pw, at: a.at }; }) };
    case 'logs': return { success: true, list: gdQuery(gdG(gdMyGuild(me).gid), gdQ('logs', 't', true, 60)).map(function (x) { return { t: x.t, k: x.k, who: x.who, txt: x.txt }; }) };
    case 'create': me.pw = gdPower(u.name); r = gdCreateAct(u, me, b); break;
    case 'join': me.pw = gdPower(u.name); r = gdJoinCore(me, b.gid); break;
    case 'cancel': r = gdCancelCore(me, b.gid); break;
    case 'answer': r = gdAnswerCore(me, b.uid, b.ok === true); break;
    case 'invite': var n = users().S[String(b.uid || '').trim()]; if (!n) throw new Error('找不到這個星語 ID'); if (n === u.name) throw new Error('不能邀請自己'); if (socBlocked(socBlocks(), u.name, n)) throw new Error('不能邀請這位玩家'); r = gdInviteCore(me, gdWho({ name: n }, ctx)); break;
    case 'leave': r = gdLeaveCore(me); break;
    case 'kick': r = gdKickCore(me, b.uid); break;
    case 'role': r = gdRoleCore(me, b.uid, String(b.to || '')); break;
    case 'transfer': r = gdTransferCore(me, b.uid); break;
    case 'edit': r = gdEditCore(me, b.g); break;
    case 'notice': r = gdNoticeCore(me, b.text, b); break;
    case 'noticeDel': r = gdNoticeDel(me, b.id); break;
    case 'dissolve': r = gdDissolveCore(me, b.name); break;
    default: throw new Error('沒有這個公會功能');
  }
  gdDrop(); var c = txCache(); if (c) try { var mm = gdRead([gdM(me.uid)])[0]; if (mm && mm.gid) c.remove('gd_mb_' + gdC('') + mm.gid); } catch (e) { }
  if (typeof ntGuild === 'function') try { ntGuild(op, me, b, r || {}); } catch (e) { } // 即時通知：公告、邀請、申請、職位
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
  if (gdHasRank()) try { gdTune(); } catch (eT) { }
  if (gdHasRank()) { r = gdAdmRead(op, b); if (r) return r; }
  if (op === 'get') {
    var out = { success: true, tune: null, cls: [], mode: gdLive() ? 'live' : 'test', testers: gdProp('GUILD_TESTERS'), cfg: Object.assign({}, GD_DEF), boss: null, list: [], err: '' };
    try { out.cfg = gdCfg(); if (gdHasBoss()) out.boss = gdBossCfg(); if (gdHasRank()) { out.tune = gdTuneView(); var cl = clsOfAll(), cs = {}; Object.keys(cl).forEach(function (n) { if (cl[n]) cs[cl[n]] = (cs[cl[n]] || 0) + 1; }); out.cls = Object.keys(cs).sort().map(function (k) { return { k: k, n: cs[k] }; }); } out.list = gdQuery('', { from: [{ collectionId: gdC('guilds') }], limit: 500 }).map(function (g) { return { gid: g._id, name: g.name, lead: g.leadN || '', lv: g.lv, n: g.n, cap: gdCapOf(g), fund: g.fund || 0, st: g.st, at: g.at, cert: g.cert || 0, cls: g.cls || '', norank: !!g.norank }; }).sort(function (x, y) { return (y.st === 'ok') - (x.st === 'ok') || y.at - x.at; }); } catch (e) { out.err = e.message; }
    return out;
  }
  if (op === 'info') {
    if (!/^\d{6}$/.test(gid)) throw new Error('公會編號不正確'); var g0 = gdRead([gdG(gid)])[0]; if (!g0) throw new Error('找不到這個公會');
    var ctx = socUsers(), cls = clsOfAll(), ord = { leader: 0, vice: 1, elder: 2, member: 3 };
    return { success: true, boss: gdHasBoss() ? gdBossAdm(gid) : null, g: { gid: gid, name: g0.name, desc: g0.desc || '', notice: g0.notice || '', lv: g0.lv, exp: g0.exp || 0, need: gdExpNeed(g0.lv), fund: g0.fund || 0, st: g0.st, cert: g0.cert || 0, certAt: g0.certAt || 0, cls: g0.cls || '', norank: !!g0.norank, hasRank: gdHasRank(), notes: gdNoteList(g0, gdRead([gdNoteP(gid)])[0]), dons: gdQuery(gdG(gid), gdQ('donations', 't', true, 60)).map(function (d) { return { t: d.t, uid: d.uid, cn: d.cn, name: (gdById(GD_DON, d.item) || {}).name || d.item, cost: d.cost || 0, cur: d.cur ? RES_NAMES[d.cur] || d.cur : '', coin: d.coin, exp: d.exp, fund: d.fund }; }), grow: gdHasGrow() ? { pet: g0.pet || 1, stage: GD_PET_STAGE[gdPetStage(g0.pet || 1)][1], open: g0.lv >= GD_PET_LV, res: GD_RES.map(function (x) { return x.name + ' Lv.' + gdResLv(g0, x.id); }) } : null },
      mem: gdQuery(gdG(gid), { from: [{ collectionId: 'members' }], limit: 60 }).map(function (m) { var n = ctx.S[m._id] || ''; return { uid: m._id, name: n, cn: m.cn, cls: n ? cls[n] || '' : '', lv: m.lv, pw: m.pw || 0, total: m.total || 0, role: gdRole(g0, m._id) }; }).sort(function (x, y) { return ord[x.role] - ord[y.role]; }),
      logs: gdQuery(gdG(gid), gdQ('logs', 't', true, 60)).map(function (x) { return { t: x.t, who: x.who, txt: x.txt }; }) };
  }
  if (op === 'cool') {
    var cx = socUsers(), nm = String(b.name || ''), sid = cx.U[nm] ? cx.U[nm].sid : cx.S[nm] ? nm : ''; if (!sid) throw new Error('找不到這位玩家');
    r = gdRun(function (T) { var m = T.get([gdM(sid)])[0]; if (!m || !(m.cool > Date.now())) throw new Error('這位玩家沒有在冷卻時間'); T.update(gdM(sid), { cool: 0 }); return m.cool; }); gmLog(u, '解除公會冷卻', cx.S[sid] || nm, why, new Date(r).toISOString(), ''); return { success: true };
  }
  if (!why) throw new Error('要填寫原因');
  if (gdHasRank()) { r = gdAdmMore(op, u, b, why, gid); if (r) return r; }
  if (op === 'bossCfg') { if (!gdHasBoss()) throw new Error('還沒有安裝「星語公會魔王.gs」'); return gdBossSave(u, b.cfg, why); }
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
      var nd = nt !== (g.notice || '') ? gdNoteList(g, T.get([gdNoteP(gid)])[0]) : null;
      Object.keys(D).forEach(function (k) { if (k !== 'noticeAt' && k !== 'key' && D[k] !== (g[k] || (typeof D[k] === 'number' ? 0 : ''))) { B0[k] = g[k]; A0[k] = D[k]; } });
      if (!Object.keys(A0).length) throw new Error('沒有任何修改');
      D.rk = g.st === 'ok' ? gdRk(D) : undefined; T.update(gdG(gid), D); gmTxt(T, 'GM 修改公會資料');
      if (nd) { nd = nd.filter(function (y) { return y.txt !== g.notice; }); if (nt) { nd.forEach(function (y) { y.pin = false; }); nd.push({ id: 'n' + uid(), t: Date.now(), by: 'GM', txt: nt, pin: true }); } gdNoteSave(T, gid, g, nd, true); } return { b: B0, a: A0, n: g.name };
    });
  } else if (op === 'noteDel') { // 刪除違規公告
    r = gdRun(function (T) { var g = gdAdmGet(T, gid), L = gdNoteList(g, T.get([gdNoteP(gid)])[0]), o = gdById(L, String(b.id || '')); if (!o) throw new Error('這則公告已經刪除了'); gdNoteSave(T, gid, g, L.filter(function (y) { return y !== o; })); gmTxt(T, 'GM 刪除一則公告'); return { b: o.txt, a: '已刪除', n: g.name }; });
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
  gmLog(u, { set: '修改公會資料', noteDel: '刪除公會公告', stop: b.on === true ? '停權公會' : '解除公會停權', cert: b.on === true ? '頒發或更換公會認證章' : '收回公會認證章', dissolve: '強制解散公會', kick: '移除公會成員', role: '修改公會職位' }[op], r.n + '（' + gid + '）', why, r.b, r.a);
  return { success: true };
}

/* ---------- 在 Apps Script 編輯器執行 ---------- */
/** 檢查設定：服務帳戶、Firestore 連線、目前模式 */
function guildSetupCheck() {
  var sa = gdSa(), L = [];
  L.push(sa ? '✅ GUILD_SA 已設定（專案 ' + sa.project_id + '）' : '❌ 還沒有設定 GUILD_SA，或內容不是完整的 JSON');
  if (sa) try { gdToken(true); L.push('✅ 服務帳戶登入成功'); gdRead([gdC('guildConfig') + '/main']); L.push('✅ Firestore 可以讀取'); } catch (e) { L.push('❌ ' + e.message + '　請確認 Firebase 主控台已建立 Firestore 資料庫（預設名稱）'); }
  L.push(gdHasBoss() ? '✅ 公會魔王已安裝' : '⚠️ 還沒有新增「星語公會魔王」指令碼，公會魔王不能使用');
  L.push(gdHasGrow() ? '✅ 守護獸、研究、寶箱、稱號已安裝' : '⚠️ 還沒有新增「星語公會養成」指令碼，守護獸、研究、寶箱、稱號不能使用');
  L.push(gdHasRank() ? '✅ 排行、每週結算、GM 數值設定已安裝' : '⚠️ 還沒有新增「星語公會排行」指令碼（也需要「星語公會養成」），排行結算和 GM 數值設定不能使用');
  if (gdHasGrow() && !ttDefs().gd_new) L.push('❌ 「星語魔法學院雲端」還是舊版，沒有公會稱號，請更新');
  L.push(gdLive() ? '🟢 正式模式' : '🧪 測試模式，可以使用的帳號：' + (gdProp('GUILD_TESTERS') || '（沒有）'));
  Logger.log(L.join('\n')); return L;
}
/** 自我測試：在另一組集合（selftest_…）用假玩家跑一遍，結束後刪除，不會碰到真正的公會、錢包或玩家資料 */
function guildSelfTest() {
  var tag = Date.now().toString(36), out = [], ids = [], ok = function (n, v) { out.push((v ? '✅ ' : '❌ ') + n); }, bad = function (fn, re) { try { fn(); return false; } catch (e) { return re.test(e.message); } };
  var P = function (i, lv) { return { uid: String(900000 + i), cn: '測試' + i, lv: lv || 20, pw: 5000 }; }, a = P(1), b = P(2), c = P(3), d = P(4), low = P(5, 4), nm = '測試' + tag.slice(-6);
  GD_PREFIX = 'selftest_' + tag + '_'; if (gdHasRank()) gdTuneUse({}); // 用預設數值測，不受 GM 修改影響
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
    var U = { name: '（公會自我測試）', role: 'player' }, don = function (i) { return gdDonateAct(U, b, { item: 'coin2', day: gdDay(), txid: 'tx-self-don' + i }); }; // 自我測試不會動到錢包
    don(1); don(1); don(2); don(3); var gg = gdRead([gdG(g)])[0], pb = gdRead([gdP(b.uid)])[0];
    ok('捐獻：重送不重複、超出的經驗保留並升級', gg.lv === 2 && gg.exp === 100 && gg.fund === 1500 && pb.coin === 300 && !pb.pending);
    ok('捐獻：每天最多 3 次', bad(function () { don(4); }, /3 次/)); ok('任務沒完成不能領', bad(function () { gdQuestAct(U, b, { item: 'word', day: gdDay() }); }, /還沒完成/)); ok('公會等級不足不能買', bad(function () { gdBuyAct(U, b, { item: 'ticket', cost: 100, txid: 'tx-self-buy1' }); }, /Lv\.3/));
    if (gdHasBoss()) {
      var pw0 = gdPower; gdPower = function () { return 5000; };
      try {
        ok('公會等級不足不能開啟魔王', bad(function () { gdBossOpen(b, 0); }, /Lv\.5/)); gdRun(function (T) { T.update(gdG(g), { lv: 5, exp: 0 }); });
        ok('一般成員不能開啟魔王', bad(function () { gdBossOpen(d, 0); }, /不能使用/)); gdBossOpen(b, 0);
        var s1 = gdBossStart(U, b, { txid: 'tx-self-boss1' }); ok('魔王：同一筆開始重送是同一場，不能同時開第二場', gdBossStart(U, b, { txid: 'tx-self-boss1' }).id === s1.id && bad(function () { gdBossStart(U, b, { txid: 'tx-self-boss2' }); }, /還沒有結算/));
        gdRun(function (T) { var p = T.get([gdP(b.uid)])[0]; p.bt.at -= 60000; T.set(gdP(b.uid), p); }); var end = { id: s1.id, dmg: 1e12, turns: 10, combo: 5 }, e1 = gdBossEnd(U, b, end), e2 = gdBossEnd(U, b, end), bb = gdRead([gdB(g, gdWeek())])[0];
        ok('魔王：傷害有上限、重送不重複扣血與發獎', e1.dmg === 5000 * gdBossCfg().k * 10 && e2.already && bb.hp === bb.hp0 - e1.dmg && gdRead([gdP(b.uid)])[0].coin === 350); ok('魔王：還沒擊敗不能領獎', bad(function () { gdBossClaim(U, b, { week: gdWeek() }); }, /還沒有被擊敗/));
      } finally { gdPower = pw0; }
    }
    if (gdHasGrow()) gdGrowTest(g, b, d, U, ok, bad); if (gdHasRank()) gdRankTest(g, b, d, U, ok, bad);
    gdNoticeCore(b, '第一則', { pin: true }); gdNoticeCore(b, '第二則'); ok('公告：大廳顯示置頂的那一則，一般成員不能發', gdRead([gdG(g)])[0].notice === '第一則' && bad(function () { gdNoticeCore(d, 'x'); }, /不能使用/)); gdSayAct(d, 0); ok('快捷訊息：不能連續傳', bad(function () { gdSayAct(d, 0); }, /太快/));
    var kp = gdRead([gdP(b.uid)])[0].coin; gdDissolveCore(b, nm); ok('解散後貢獻幣保留', kp >= 300 && gdRead([gdP(b.uid)])[0].coin === kp); ok('解散後成員都離開、名稱釋放', !gdRead([gdM(a.uid)])[0].gid && !gdRead([gdC('guildNames') + '/' + gdNameKey(nm)])[0]);
  } catch (e) { out.push('❌ 中途停止：' + e.message); }
  try { // 清掉測試資料
    gdRun(function (T) {
      ids.forEach(function (g) { var bk = gdG(g) + '/bosses/' + gdWeek(); ['who', 'records'].forEach(function (k) { T.query(bk, { from: [{ collectionId: k }], limit: 100 }).forEach(function (x) { T.del(bk + '/' + k + '/' + x._id); }); }); T.del(bk); if (gdHasGrow()) gdGrowClean(T, g); T.del(gdG(g) + '/quests/' + gdWeek()); T.query(gdG(g) + '/quests/' + gdWeek(), { from: [{ collectionId: 'who' }], limit: 100 }).forEach(function (x) { T.del(gdG(g) + '/quests/' + gdWeek() + '/who/' + x._id); }); T.del(gdC('guildBossRank') + '/' + g); ['announcements', 'says', 'members', 'applications', 'logs', 'donations'].forEach(function (k) { T.query(gdG(g), { from: [{ collectionId: k }], limit: 100 }).forEach(function (x) { T.del(gdG(g) + '/' + k + '/' + x._id); }); }); T.del(gdG(g)); });
      [a, b, c, d, low].forEach(function (p) { T.del(gdM(p.uid)); T.query(gdP(p.uid), { from: [{ collectionId: 'receipts' }], limit: 50 }).forEach(function (x) { T.del(gdP(p.uid) + '/receipts/' + x._id); }); T.del(gdP(p.uid)); }); T.del(gdC('guildNames') + '/' + gdNameKey(nm));
    });
  } catch (e) { out.push('⚠️ 測試資料沒有清乾淨：' + GD_PREFIX); }
  GD_PREFIX = null; if (gdHasRank()) try { gdTune(); } catch (e) { } Logger.log(out.join('\n')); return out;
}

(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { ACTIONS.guild = function (b) { return guildAct(b); }; ACTIONS.adminGuild = function (b) { return adminGuildAct(b); }; } } catch (e) { } })();
