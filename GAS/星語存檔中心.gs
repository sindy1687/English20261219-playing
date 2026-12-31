/**
 * 星語存檔中心（獨立檔案，和「星語魔法學院雲端」「星語公會」放在同一個 Apps Script 專案）
 *
 * 安裝：Apps Script 左上「＋」→ 指令碼 → 命名「星語存檔中心」→ 貼上這整份 → 儲存。主程式也要換成新版，再部署成新版本。
 * 沒有新的必要密鑰：沿用公會的 GUILD_SA。Cloudflare 備份是選用的，要用時才加指令碼屬性 CF_URL、CF_KEY。
 *
 * 兩種模式（指令碼屬性 SV_MODE，由 GM 管理中心「雲端存檔」切換）：
 *   drive（預設）正式存檔在 Google Drive，Firestore 是鏡像，和升級前一樣。
 *   fire         正式存檔在 Firestore；Drive 改成每小時補一份備份，Drive 壞掉不影響玩家存檔。
 *
 * Firestore：players/{星語ID}　at 時間、data 內容、h 雜湊、rev 版本（老師修改才 +1）＝原本的四個欄位
 *            新增：sq 存檔序號（每存一次 +1）、dv 最後存檔的裝置、un 帳號、sz 大小、pn 分段數、fv 格式版本、fm 哪一次切換後開始以 Firestore 為準
 *            players/{星語ID}/late/{編號}  登出時還沒記進試算表的錢包變動，處理完就刪除
 *            players/{星語ID}/parts/{0…}  存檔超過 900 KB 時分段；players/{星語ID}/hist/{d0～d6, r0～r4}  每天一份（留一週）和復原前的保留份
 * 玩家網頁只能讀自己的 players 文件，不能寫；所有寫入都經過這裡。錢包（金幣、星鑽…）不在存檔裡決定，仍由主程式的錢包合併處理。
 */
var SV_VER = 5, SV_NEED = 3; // SV_VER：這個檔案的版本；SV_NEED：主程式的 SAVE_MAIN_VER 至少要是這一版
var SV_FV = 2, SV_PART = 900000, SV_HARD = 9000000, SV_SEEN = {}, SV_REQ = null, SV_MODE_M = null, SV_SID_M = null, SV_SID_1 = {}, SV_BACK = false, SV_FAST2 = 1; // SV_BACK：這次執行正在退回 Drive
/** 存檔中心會用到、寫在其他檔案裡的函式。少一個（多半是主程式還是舊版）就停下來說清楚，不要做到一半才出現 is not defined */
function svDeps() {
  var T = {
    '星語魔法學院雲端': { loadSaveDrive: typeof loadSaveDrive, writeSaveDrive: typeof writeSaveDrive, loadSaveSheet: typeof loadSaveSheet, loadSave: typeof loadSave, writeSave: typeof writeSave, saveHash: typeof saveHash, parse: typeof parse, ownKey: typeof ownKey, rows: typeof rows, findUser: typeof findUser, playerFolder: typeof playerFolder, folder: typeof folder, subFolder: typeof subFolder, backupFolder: typeof backupFolder, stamp: typeof stamp, withLock: typeof withLock, getWalletSheet: typeof getWalletSheet, gm: typeof gm, superOnly: typeof superOnly, gmLog: typeof gmLog, socUsers: typeof socUsers, socOnline: typeof socOnline, txCache: typeof txCache, rankSafe: typeof rankSafe, mktBagSafe: typeof mktBagSafe, cleanTxt: typeof cleanTxt, iso: typeof iso, ymd: typeof ymd, fbuFlush: typeof fbuFlush, fbuHit: typeof fbuHit, fbuSet: typeof fbuSet, prAuth: typeof prAuth, walletPush: typeof walletPush, saveUserRow: typeof saveUserRow, ledgAdd: typeof ledgAdd, ledgDiff: typeof ledgDiff, ledgSafe: typeof ledgSafe, ttSafe: typeof ttSafe },
    '星語公會': { gdCall: typeof gdCall, gdRead: typeof gdRead, gdQuery: typeof gdQuery, gdFields: typeof gdFields, gdObj: typeof gdObj, gdDocName: typeof gdDocName, gdSa: typeof gdSa }
  }, out = [];
  Object.keys(T).forEach(function (f) { var L = Object.keys(T[f]).filter(function (k) { return T[f][k] !== 'function'; }); if (L.length) out.push(f + '：缺少 ' + L.join('、')); });
  var v = typeof SAVE_MAIN_VER === 'number' ? SAVE_MAIN_VER : 0; if (v < SV_NEED) out.push('主程式「星語魔法學院雲端」是' + (v ? '第 ' + v + ' 版' : '舊版') + '，存檔中心需要第 ' + SV_NEED + ' 版');
  return out;
}
function svNeed() { var L = svDeps(); if (L.length) throw new Error('Apps Script 的檔案版本不一致，已停止，沒有更動任何存檔（' + L.join('；') + '）。請貼上最新的主程式和存檔中心，再部署「新版本」'); }
function svProps() { return PropertiesService.getScriptProperties(); }
function svMode() { if (!SV_MODE_M) SV_MODE_M = svProps().getProperty('SV_MODE') === 'fire' ? 'fire' : 'drive'; return SV_MODE_M; }
function svEpoch() { return +svProps().getProperty('SV_EPOCH') || 0; }
function svSid(name) { // 帳號 → 星語 ID；同一次執行只讀一次試算表
  if (SV_SID_1[name]) return SV_SID_1[name]; if (!SV_SID_M) { SV_SID_M = {}; rows('user').forEach(function (r) { SV_SID_M[String(r[0])] = String(r[11] || ''); }); }
  if (!SV_SID_M[name] && Object.prototype.hasOwnProperty.call(SV_SID_M, name)) { var p = socUsers().U[name]; if (p) SV_SID_M[name] = p.sid; } // 新玩家：發一個
  return SV_SID_M[name] || '';
}
function svFire(name) { return svMode() === 'fire' && !!svSid(String(name)); }
function svReq(b) { SV_REQ = { u: String(b.username || ''), dv: /^[a-z0-9]{6,24}$/.test(String(b.dv || '')) ? String(b.dv) : '' }; SV_SEEN = {}; SV_MODE_M = null; SV_SID_M = null; SV_SID_1 = {}; }
function svBytes(s) { var n = 0, c; for (var i = 0; i < s.length; i++) { c = s.charCodeAt(i); n += c < 128 ? 1 : c < 2048 ? 2 : c >= 0xD800 && c < 0xDC00 ? (i++, 4) : 3; } return n; }
function svErr(name, m) { // 最近 40 筆存檔錯誤，GM 頁面看得到
  try { var p = svProps(), L = parse(p.getProperty('SV_ERR')) || []; L.push([Date.now(), String(name || ''), String(m || '').slice(0, 120)]); p.setProperty('SV_ERR', JSON.stringify(L.slice(-40))); } catch (e) { }
}
function svFsErr(e) { return new Error('存檔資料庫暫時忙碌，請稍後再試（' + String(e && e.message || e).replace(/公會/g, '').slice(0, 60) + '）'); }

/* ---------- 打包、讀取、寫入 ---------- */
function svPack(name, sv) { // 回傳 { doc, parts }；超過單一文件上限時依存檔項目分段
  var data = sv.data || {}, j = JSON.stringify(data), sz = svBytes(j), parts = [];
  if (sz > SV_HARD) throw new Error('存檔超過 9 MB，請聯絡老師');
  if (sz > SV_PART) {
    var cur = {}, n = 0; Object.keys(data).sort().forEach(function (k) {
      var b = svBytes(JSON.stringify(k)) + svBytes(JSON.stringify(data[k])) + 2; if (b > SV_PART) throw new Error('單一項目太大：' + k);
      if (n + b > SV_PART) { parts.push(JSON.stringify(cur)); cur = {}; n = 0; } cur[k] = data[k]; n += b;
    }); parts.push(JSON.stringify(cur));
  }
  return { doc: { rev: +sv.rev || 0, sq: +sv.sq || 0, at: String(sv.at || ''), h: saveHash(data), data: parts.length ? '' : j, pn: parts.length, sz: sz, dv: String(sv.dv || ''), un: String(name), fv: SV_FV, fm: +sv.fm || 0 }, parts: parts };
}
function svW(path, o) { return { update: { name: gdDocName(path), fields: gdFields(o) } }; }
function svWrites(sid, k, oldPn) { var P = 'players/' + sid, w = [svW(P, k.doc)], i; k.parts.forEach(function (s, n) { w.push(svW(P + '/parts/' + n, { data: s, h: k.doc.h })); }); for (i = k.parts.length; i < (oldPn || 0); i++) w.push({ delete: gdDocName(P + '/parts/' + i) }); return w; }
function svOpen(sid, d) { // 文件 → 存檔；內容和雜湊碼不合就丟錯，絕對不回傳壞掉或空白的存檔
  var data = null; if (+d.pn > 0) { var ps = []; for (var i = 0; i < d.pn; i++) ps.push('players/' + sid + '/parts/' + i); data = {}; gdRead(ps).forEach(function (x) { var o = x && x.h === d.h ? parse(x.data) : null; if (!o) throw new Error('存檔分段不完整'); Object.keys(o).forEach(function (k) { data[k] = o[k]; }); }); }
  else data = parse(d.data);
  if (!data || typeof data !== 'object' || (d.h && saveHash(data) !== d.h)) throw new Error('存檔內容和雜湊碼不一致');
  return { rev: +d.rev || 0, sq: +d.sq || 0, at: d.at || '', dv: d.dv || '', data: data, pn: +d.pn || 0, h: d.h || '', fm: +d.fm || 0, sz: +d.sz || 0 };
}
function svGet(sid) { // 讀一位玩家的文件，連同 Firestore 的更新時間（_ut）：寫入時用來確認「讀完之後沒有人改過」
  var x = (gdCall(':batchGet', { documents: [gdDocName('players/' + sid)] }) || []).filter(function (y) { return y.found; })[0]; if (!x) return null; var d = gdObj(x.found.fields); d._ut = x.found.updateTime; return d;
}
function svStale(e) { return /FAILED_PRECONDITION|ALREADY_EXISTS|NOT_FOUND/.test(String(e && e.message)); } // 讀完之後別人先寫了
function svLoad(name) { // fire 模式的讀取。還沒轉換的玩家（fm 不是這一次的編號）仍以 Drive 為準，第一次存檔時自動轉過來
  name = String(name); var sid = svSid(name), d;
  try { d = svGet(sid); } catch (e) { svErr(name, '讀取：' + e.message); throw svFsErr(e); }
  var sv = null; if (d && d.fm === svEpoch() && (!d.un || d.un === name)) { try { try { sv = svOpen(sid, d); } catch (e0) { if (!(d.pn > 0)) throw e0; /* 分段存檔讀到一半剛好有人存：重讀一次 */ d = svGet(sid); sv = svOpen(sid, d); } } catch (e) { svErr(name, e.message); throw new Error('雲端存檔需要老師修復（' + e.message + '），你的進度仍保留在這台裝置'); } }
  else { sv = loadSaveDrive(name); sv.pn = d && +d.pn || 0; }
  sv.ut = d ? d._ut : ''; // 空字串＝還沒有這份文件
  SV_SEEN[name] = sv; return Object.assign({}, sv, { data: Object.assign({}, sv.data) }); // 給呼叫端一份副本，改了也不會弄髒「存檔前的版本」
}
function svSlot(at) { return 'd' + new Date(Date.parse(at) + 8 * 3600e3).getUTCDay(); }
function svDayOf(at) { return new Date((typeof at === 'number' ? at : Date.parse(at) || 0) + 8 * 3600e3).toISOString().slice(0, 10); }
/** 復原、強制覆蓋前的保留份要放哪一格（r0～r4）：先用空的，都滿了才換掉最早留下的那一份。讀不到就用原本的算法，不影響備份 */
function svKeepSlot(sid, sq) {
  try {
    var base = gdDocName('players/' + sid + '/hist/'), ids = ['r0', 'r1', 'r2', 'r3', 'r4'], T = {}, got = 0;
    (gdCall(':batchGet', { documents: ids.map(function (i) { return base + i; }), mask: { fieldPaths: ['at'] } }) || []).forEach(function (y) { var n = y.found ? y.found.name : y.missing; if (!n) return; got++; T[String(n).split('/').pop()] = y.found ? Date.parse(y.found.updateTime) || 0 : -1; });
    if (got === ids.length) return ids.sort(function (a, b) { return T[a] - T[b] || (a < b ? -1 : 1); })[0];
  } catch (e) { }
  return 'r' + (sq % 5);
}
/** 存一份到 Firestore。o.keep＝先把目前的版本留在 r0～r4（復原、強制覆蓋前用） */
function svWrite(name, sv, o, again) {
  name = String(name); var sid = svSid(name), cur = SV_SEEN[name] || svLoad(name), k, w;
  sv.fm = svEpoch(); k = svPack(name, sv); w = svWrites(sid, k, cur.pn); if (cur.ut) w[0].currentDocument = { updateTime: cur.ut }; else if (cur.ut === '') w[0].currentDocument = { exists: false }; // 讀完之後別人先存了：Firestore 會整筆拒絕，不會互相覆蓋
  if (cur.at && Object.keys(cur.data).length) {
    var slot = o && o.keep ? svKeepSlot(sid, cur.sq || 0) : svDayOf(cur.at) !== svDayOf(sv.at) ? svSlot(cur.at) : '';
    if (slot) { try { var h = svPack(name, cur); if (!h.parts.length) w.push(svW('players/' + sid + '/hist/' + slot, Object.assign(h.doc, { why: o && o.keep || '每日保留' }))); else if (o && o.keep) subFolder(backupFolder(), '復原前保留').createFile(name + '_' + stamp() + '.json', JSON.stringify(cur), MimeType.PLAIN_TEXT); } catch (e) { if (o && o.keep) throw e; } }
  }
  if (o && o.more) w = w.concat(o.more); var rs; try { rs = gdCall(':commit', { writes: w }); } catch (e) {
    if (svStale(e)) { if (o && o.fast) { e.svStale = 1; throw e; } if ((again || 0) < 3 && svRebase(name, sv, cur, o)) return svWrite(name, sv, o, (again || 0) + 1); }
    svErr(name, '寫入：' + e.message); throw svFsErr(e);
  }
  SV_SEEN[name] = { rev: sv.rev, sq: sv.sq, at: sv.at, dv: sv.dv, data: sv.data, pn: k.parts.length, h: k.doc.h, fm: sv.fm, sz: k.doc.sz, ut: rs && rs.writeResults && rs.writeResults[0] && rs.writeResults[0].updateTime || undefined };
}
/** 老師發道具、交易、復原時，玩家剛好在同一秒存檔：讀最新的一份，把這次的修改套上去再寫，兩邊都不會不見。玩家自己的整份上傳（版本沒有 +1）不這樣做，請玩家端重試 */
function svRebase(name, sv, base, o) {
  var K = {}, diff; Object.keys(base.data).concat(Object.keys(sv.data)).forEach(function (k) { if (String(base.data[k]) !== String(sv.data[k])) K[k] = 1; }); diff = Object.keys(K); if (diff.length && !((+sv.rev || 0) > (+base.rev || 0))) return false;
  delete SV_SEEN[name]; var now = svLoad(name); if (now.rev !== (+base.rev || 0)) return false; sv.sq = (now.sq || 0) + 1; if (o && o.keep) return true; // 復原：以選定的那份為準，最新的進度會留在保留份
  diff.forEach(function (k) { if (sv.data[k] === undefined) delete now.data[k]; else now.data[k] = sv.data[k]; }); sv.data = now.data; return true;
}
/** drive 模式的鏡像（主程式離開鎖才呼叫）。同一位玩家已經有更新的一份就不寫，避免舊的蓋掉新的 */
function svMirror(name, sv) {
  var sid = svSid(name), c = txCache(), key = 'svm_' + sid, last = c && +c.get(key) || 0; if (!sid || (+sv.sq || 0) < last) return false;
  sv.fm = 0; var k = svPack(name, sv), old = 0; if (k.parts.length || c && c.get('svp_' + sid)) { var d = gdRead(['players/' + sid])[0]; old = d && +d.pn || 0; if (c) c.put('svp_' + sid, '1', 21600); }
  gdCall(':commit', { writes: svWrites(sid, k, old) }); if (c) c.put(key, String(+sv.sq || 0), 21600); return true;
}

/* ---------- 比對、損壞時的處理 ---------- */
function svCanon(d) { return JSON.stringify(Object.keys(d || {}).sort().map(function (k) { return [k, String(d[k])]; })); }
/** 比對兩份存檔：回傳不一樣的項目。d 是 Firestore 文件（有的話連玩家帳號、大小、雜湊碼一起核對） */
function svDiff(name, a, b, d) {
  var L = [], ha = saveHash(a.data); if ((+a.rev || 0) !== (+b.rev || 0)) L.push('版本'); if ((+a.sq || 0) !== (+b.sq || 0)) L.push('序號'); if (String(a.at || '') !== String(b.at || '')) L.push('存檔時間');
  if (ha !== saveHash(b.data)) L.push('雜湊碼'); if (svCanon(a.data) !== svCanon(b.data)) L.push('內容');
  if (d) { if (d.un !== name) L.push('玩家帳號'); if (d.h !== ha) L.push('記錄的雜湊碼'); if ((+d.sz || 0) !== svBytes(JSON.stringify(b.data))) L.push('大小'); }
  return L;
}
function svMine(name, data) { var K = Object.keys(data || {}); if (K.length && !K.some(function (k) { return ownKey(k, name); })) throw new Error('存檔內容不屬於這位玩家'); }
function svRaw(name) { // Drive 檔案的原始文字，不管有沒有壞
  var o = {}, pf = playerFolder(name, false), it; if (pf) { it = pf.getFilesByName(SAVE_FILE); if (it.hasNext()) o.file = it.next().getBlob().getDataAsString(); }
  it = folder().getFilesByName(name + '.json'); if (it.hasNext()) o.old = it.next().getBlob().getDataAsString(); return o;
}
/** 復原前讀目前的存檔。壞掉或不見時：先把原始內容留一份，再回傳可以往上加的版本，讓老師救得回來（連不上時照樣丟錯） */
function svCurFix(name) {
  name = String(name); SV_SEEN = {}; SV_REQ = null; try { return loadSaveSheet(name); } catch (e) {
    var fire = svFire(name), sid = svSid(name), r = rows('user').filter(function (x) { return String(x[0]) === name; })[0] || [], raw = {}, d = null, parts = [], i;
    try { raw = svRaw(name); } catch (x) { if (!fire) throw x; raw = { err: x.message }; }
    try { d = sid ? gdRead(['players/' + sid])[0] : null; if (d && +d.pn > 0) { for (i = 0; i < d.pn; i++) parts.push('players/' + sid + '/parts/' + i); parts = gdRead(parts); } } catch (x) { if (fire) throw e; }
    subFolder(backupFolder(), '復原前保留').createFile('損壞_' + name + '_' + stamp() + '.json', JSON.stringify({ name: name, sid: sid, error: e.message, drive: raw, firestore: d, parts: parts }), MimeType.PLAIN_TEXT);
    var o = parse(raw.file) || {}, cur = { rev: Math.max(+r[10] || 0, d && +d.rev || 0, +o.rev || 0), sq: Math.max(d && +d.sq || 0, +o.sq || 0), dv: '', at: '', data: {}, pn: d && +d.pn || 0, broken: e.message };
    SV_SEEN[name] = cur; return Object.assign({}, cur, { data: {} });
  }
}

/* ---------- 上傳的檢查（兩種模式都用） ---------- */
/** 回傳 null＝可以存；否則直接把回傳值給玩家端，存檔不會被改動 */
function svNil(v) { v = String(v == null ? '' : v); return v.length < 9 && /^\s*(\[\s*\]|\{\s*\}|null|"")?\s*$/.test(v); } // 沒有內容：缺少、空清單、空物件都算
function svGuard(u, b, cur, data) {
  var has = Object.keys(cur.data).length, same = function (o) { o.success = true; o.rev = cur.rev; o.sq = cur.sq || 0; return o; };
  if (has && b.sq != null && b.sq !== '' && (cur.sq || 0) > +b.sq && !(cur.dv && SV_REQ && cur.dv === SV_REQ.dv)) { // 別台裝置存過，這台還沒看過：不覆蓋，請玩家端合併
    if (data && saveHash(data) === saveHash(cur.data)) return same({ iv: svIv() });
    return same({ diverged: true, data: cur.data, at: cur.at });
  }
  if (!data || !has || b.force === 1) return null;
  var n = u.name, big = JSON.stringify(cur.data).length, now = JSON.stringify(data).length, lost = ['zodiac_character_', 'zodiac_cg_cards_', 'zodiac_cg_prog_'].filter(function (k) { return !svNil(cur.data[k + n]) && svNil(data[k + n]); });
  if (lost.length || (big > 3000 && now < big * 0.4)) { svErr(n, '擋下不完整的存檔（' + big + '→' + now + '）'); return same({ shrink: true, data: cur.data, at: cur.at, message: '這台裝置的存檔不完整，沒有覆蓋雲端' }); }
  return null;
}
function svIv() { // 告訴玩家端多久存一次（秒）。用量越高間隔越長；drive 模式維持原本的 10 分鐘
  if (svMode() !== 'fire') return 600; var p = svUse(); return p < 50 ? 45 : p < 75 ? 120 : p < 90 ? 300 : 600;
}
function svUse() { // 今天估算用量（%）：Firestore 寫入 20,000、Apps Script 對外連線 20,000，取高的
  var c = txCache(), h = c && c.get('sv_use'); if (h !== null && h !== undefined) return +h;
  var o = parse(svProps().getProperty('FBU_' + ymd(new Date()))) || {}, net = ['fs', 'fsr', 'rtdb', 'pub'].reduce(function (a, k) { return a + (+o[k] || 0); }, 0), p = Math.round(Math.max(+o.fs || 0, net) / 200);
  if (c) c.put('sv_use', String(p), 300); return p;
}
function svCfOn() { var p = svProps(), u = String(p.getProperty('CF_URL') || '').replace(/\/+$/, ''); return p.getProperty('SV_CF_OFF') !== '1' && /^https:\/\/[^\s]+$/.test(u) ? u : ''; }
function svReply(cur) { return { iv: svIv(), cf: svCfOn(), mode: svMode() }; }

/* ---------- 快速存檔（fire 模式）：只等 Firestore 確認就回覆，其他工作排隊之後做 ----------
   一次存檔原本要讀寫試算表十幾次（帳號、排行榜、稱號、交易所、資源紀錄），玩家登出時全部都要等。
   現在：檢查 → 寫 Firestore → 回覆。剩下的記在指令碼屬性 SVL_{星語ID}_{時間}，由玩家的每分鐘同步、或每 5 分鐘的排程 svLateRun 補做，關掉網頁也會做完。
   不拿全站鎖（那把鎖和世界王、結算、交易共用，實測平均要等 2.5 秒）：寫入時請 Firestore 確認「讀完之後沒有人改過」，有的話整筆不寫，重讀、重新檢查再存。
   登出時的錢包變動和存檔在「同一筆」Firestore 交易寫進 players/{ID}/late/{上傳編號}，之後照原本的錢包合併記進試算表（同一編號只算一次）。 */
function svHold() { return Date.now() - (+svProps().getProperty('SV_HOLD') || 0) < 600000; } // 正在退回 Drive
function svFast(b, patch) { // 回傳 null＝不適用，走原本的流程
  if (svMode() !== 'fire' || svHold()) return null; var t0 = Date.now(), u = prAuth(b), sid = u.sid, name = u.name; if (!sid || PERMS[u.role]) return null; SV_SID_1[name] = sid;
  var ta = Date.now(), T = { l: 0, r: 0, w: 0 }, r, i, t1; for (i = 0; ; i++) { t1 = Date.now(); try { r = svFastTry(b, patch, u, T); break; } catch (e) { if (!e.svStale) throw e; if (i >= 2) return null; T.l += Date.now() - t1; T.r = T.w = 0; } } // 被別人搶先：重來；連續 3 次就改走要排隊的流程
  if (!r) return null; try { if (!r.iv || r.diverged) { if (b.lf) svReport(b, name, b.pend); } else if (b.lf || r.same) svReport(b, name); svCount(b.pc); } catch (e) { }
  var t = Date.now(); r.pf = { a: ta - t0, l: T.l, r: T.r, w: T.w, t: t - t0 }; if (r.iv && !r.same && !r.diverged) { fbuHit('sv_n'); fbuHit('sv_ms', r.pf.t); fbuSet('sv_last', r.pf.t); fbuSet('sv_at', t); fbuHit('sv_rd', r.pf.r); fbuHit('sv_wr', r.pf.w); if (r.pf.l) fbuHit('sv_lk', r.pf.l); } return r;
}
function svFastTry(b, patch, u, T) {
  var sid = u.sid, name = u.name, tl = Date.now(); delete SV_SEEN[name]; var cur = svLoad(name), base = b.rev == null || b.rev === '' ? cur.rev : +b.rev; T.r = Date.now() - tl;
  if (cur.rev > base) return { success: true, conflict: true, rev: cur.rev, sq: cur.sq || 0, data: cur.data };
  var data = {}, stop; if (patch) {
    stop = svGuard(u, b, cur, null); if (stop) return stop; var set = b.set && typeof b.set === 'object' ? b.set : {};
    Object.keys(cur.data).forEach(function (k) { data[k] = String(cur.data[k]); }); Object.keys(set).forEach(function (k) { if (ownKey(k, name)) data[k] = String(set[k]); }); [].concat(b.del || []).forEach(function (k) { if (ownKey(k, name)) delete data[String(k)]; });
    if (saveHash(data) !== String(b.h || '')) return { success: true, full: true };
  } else Object.keys(b.data || {}).forEach(function (k) { if (ownKey(k, name)) data[k] = String(b.data[k]); });
  stop = svGuard(u, b, cur, data); if (stop) return stop;
  var m = b.wallet && b.wallet.m, wid = m && m.b && /^[a-z0-9]{8,24}$/.test(String(m.id)) ? m.id : '', more = wid ? [svW('players/' + sid + '/late/' + wid, { w: JSON.stringify(b.wallet), at: +b.at || Date.now(), log: JSON.stringify([].concat(b.log || []).slice(-500)), un: name })] : [];
  var same = b.force !== 1 && cur.fm === svEpoch() && saveHash(data) === cur.h && svCanon(data) === svCanon(cur.data), bye = b.bye || b.src === 'logout', now = Date.now(), L = same ? [] : ledgDiff(name, cur.data, data, cleanTxt(b.src, 30).trim() || '遊戲進度同步').map(function (y) { return [y.k, y.d, y.bal, y.src, now]; });
  var p = svProps(), big = JSON.stringify(L).length > 6000 ? L : null, key = !same || wid || bye ? 'SVL_' + sid + '_' + now + '_' + Math.random().toString(36).slice(2, 8) : '', j = { n: name, L: big ? [] : L, W: wid ? [wid] : [], s: same ? 0 : 1, c: bye ? 1 : 0, t: now };
  if (key) p.setProperty(key, JSON.stringify(Object.assign({ p: 1 }, j))); tl = Date.now(); // p＝還在寫入。每次存檔用自己的一格，不會和別人搶；先記再寫，程式中斷也有人接手
  try {
    if (!same) svWrite(name, { rev: cur.rev, sq: (cur.sq || 0) + 1, dv: SV_REQ && SV_REQ.u === name ? SV_REQ.dv : '', at: new Date().toISOString(), data: data }, { fast: 1, keep: b.force === 1 ? '玩家選擇保留這台裝置的進度' : '', more: more }); else if (more.length) gdCall(':commit', { writes: more });
  } catch (e) { if (key && e.svStale) p.deleteProperty(key); throw e; } // 其他錯誤不確定有沒有寫進去：留著，7 分鐘後由排程核對
  T.w = Date.now() - tl; if (key) p.setProperty(key, JSON.stringify(j)); if (big) ledgSafe(function () { withLock(function () { ledgAdd(svLedg(name, big)); }); });
  if (same) fbuHit('sv_dup'); var out = { success: true, rev: cur.rev, sq: (SV_SEEN[name] || cur).sq || 0 }; if (same) out.same = 1; if (wid) out.wq = wid; return Object.assign(out, svReply());
}
/** 把這位玩家每次存檔留下的排隊合成一份 SVL_{星語ID}（只有拿到鎖的程式會改它）。還在寫入的先不動 */
function svLateGather(sid) {
  var p = svProps(), key = 'SVL_' + sid, any = svLateKeys().filter(function (k) { return k === key || k.indexOf(key + '_') === 0; }).sort(); if (!any.length) return null; if (any.length === 1 && any[0] === key) return parse(p.getProperty(key));
  return withLock(function () {
    var j = parse(p.getProperty(key)), done = []; any.forEach(function (k) {
      var x = k === key ? null : parse(p.getProperty(k)); if (!x || (x.p && Date.now() - x.t < 420000)) return; j = j || { n: x.n, L: [], W: [], t: x.t }; j.n = x.n; if (x.s) j.s = 1; if (x.c) { j.c = 1; j.k = 0; } x.W.forEach(function (w) { if (j.W.indexOf(w) < 0) j.W.push(w); });
      if (x.p) x.L = []; j.L = j.L.concat(x.L); done.push(k); if (JSON.stringify(j.L).length > 6000) { var L = j.L; j.L = []; ledgSafe(function () { ledgAdd(svLedg(j.n, L)); }); }
    });
    if (done.length) { svLateSet(key, j); done.forEach(function (k) { p.deleteProperty(k); }); } return j;
  });
}
function svLedg(name, L) { return L.map(function (y) { return { name: name, k: y[0], d: y[1], bal: y[2], src: y[3], at: y[4] }; }); }
function svLateSet(key, j) { if (j.s || j.c || j.L.length || j.W.length) svProps().setProperty(key, JSON.stringify(j)); else svProps().deleteProperty(key); }
/** 把登出時一起送來的錢包變動記進試算表。讀錢包前一定先做，換裝置登入才不會少金幣。讀不到就留著，下次再做 */
function svLateWallet(u) {
  if (!u || !u.sid) return; var key = 'SVL_' + u.sid, j = svLateGather(u.sid); if (!j || !j.W.length) return;
  var pre = {}, ds = [], P0 = j.W.map(function (id) { return 'players/' + u.sid + '/late/' + id; }); gdRead(P0).forEach(function (d, i) { if (d) pre[P0[i]] = d; }); // 連 Firestore 的時間不占全站鎖
  withLock(function () {
    j = parse(svProps().getProperty(key)); if (!j || !j.W.length) return; var P = j.W.map(function (id) { return 'players/' + u.sid + '/late/' + id; }), D = P.map(function (x) { return pre[x] || gdRead([x])[0]; });
    D.forEach(function (d) { if (d && d.un === u.name) walletPush(u, parse(d.w), +d.at, parse(d.log) || []); });
    ds = P.filter(function (x, i) { return D[i]; }); j.W = []; svLateSet(key, j);
  });
  if (ds.length) try { gdCall(':commit', { writes: ds.map(function (x) { return { delete: gdDocName(x) }; }) }); } catch (e) { svErr(u.name, '清除已處理的錢包紀錄：' + e.message); } // 已經記進試算表，刪不掉也不會再算一次
}
/** 補做一位玩家排隊的工作。每一步各自拿鎖，不會讓別人的存檔等太久。cf＝排程執行：順便備份到 Cloudflare */
function svLateDo(sid, cf) {
  var p = svProps(), key = 'SVL_' + sid, j = svLateGather(sid); if (!j) return false; var name = j.n, u = findUser(name); if (!u || u.sid !== sid) { p.deleteProperty(key); return false; } // 帳號已刪除
  svLateWallet(u); if (j.s || j.L.length) {
    withLock(function () { j = parse(p.getProperty(key)); if (!j) return; var L = j.L; j.L = []; j.s = 0; ledgSafe(function () { ledgAdd(svLedg(name, L)); }); svLateSet(key, j); });
    var rd = function () { SV_SEEN = {}; return loadSaveSheet(name); }, sv = rd(); [function () { if (saveUserRow(name, sv, new Date(sv.at), true) === false) { sv = rd(); saveUserRow(name, sv, new Date(sv.at)); } }, /* 先讀好存檔再拿鎖；等鎖的時候有人存過才重讀 */ function () { rankSafe(u, sv.data, false); }, function () { ttSafe(u, sv.data); }, function () { mktBagSafe(u, sv.data, false); }].forEach(function (f) { withLock(f); }); svFailDone(name);
  }
  if (cf) { j = parse(p.getProperty(key)); if (j && j.c) { var er = ''; if (svCfOn() && p.getProperty('CF_KEY')) try { SV_SEEN = {}; svCfPut(name, loadSaveSheet(name), '登出後備份'); } catch (e) { er = e.message; svErr(name, 'Cloudflare 備份：' + er); }
    withLock(function () { j = parse(p.getProperty(key)); if (!j) return; j.k = (j.k || 0) + 1; if (!er || j.k >= 5) j.c = 0; svLateSet(key, j); }); } }
  return true;
}
function svLateKeys() { return svProps().getKeys().filter(function (k) { return k.slice(0, 4) === 'SVL_'; }); }
/** 每 5 分鐘的排程：處理已經登出或關掉網頁的玩家（還在線上的由自己的每分鐘同步處理） */
function svLateRun(all) { LK_ACT = LK_ACT || 'svLateRun'; var t0 = Date.now(), n = 0, seen = {}; svLateKeys().sort().forEach(function (k) { var sid = k.split('_')[1]; if (seen[sid] || Date.now() - t0 > 200000) return; var j = parse(svProps().getProperty(k)); if (!j || (all !== true && Date.now() - (j.t || 0) < 60000)) return; seen[sid] = 1; try { if (svLateDo(sid, true)) n++; } catch (e) { svErr(j.n, '存檔後續處理：' + e.message); } }); try { fbuFlush(); } catch (e) { } return n; }
function svLateTrig() { if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'svLateRun'; })) ScriptApp.newTrigger('svLateRun').timeBased().everyMinutes(5).create(); }
/** 玩家端回報的數字（只做統計，不影響存檔）：lo 登出毫秒、to 逾時次數、dp 重複存檔攔截、rt 存檔來回毫秒 */
function svCount(c) { if (!c || typeof c !== 'object') return; var n = function (k, mx) { return Math.max(0, Math.min(mx, Math.round(+c[k]) || 0)); }, a; if (a = n('lo', 600000)) { fbuHit('lo_n'); fbuHit('lo_ms', a); fbuSet('lo_last', a); fbuSet('lo_at', Date.now()); } if (a = n('li', 600000)) { fbuHit('li_n'); fbuHit('li_ms', a); fbuSet('li_last', a); } if (a = n('to', 50)) fbuHit('sv_to', a); if (a = n('dp', 200)) fbuHit('sv_dup', a); if (a = n('rt', 120000)) { fbuHit('rt_n'); fbuHit('rt_ms', a); fbuSet('rt_last', a); } }
function svPerf(b) { var u = prAuth(b); svCount(b.pc); if (+b.pend > 0) svReport({ lf: '保留本機進度後登出，等待補傳', pend: b.pend }, u.name, b.pend); return { success: true }; }
function svFailDone(name) { var p = svProps(), o = parse(p.getProperty('SV_FAIL')); if (o && o[name] && o[name].n) { o[name].n = 0; p.setProperty('SV_FAIL', JSON.stringify(o)); } }
function svPerfGet() { // GM 頁：今天和最近 7 天的平均
  var p = svProps(), S = {}, day = parse(p.getProperty('FBU_' + ymd(new Date()))) || {}, i, F = parse(p.getProperty('SV_FAIL')) || {}, wait = Object.keys(F).filter(function (n) { return F[n].n > 0; }).length, late = Object.keys(svLateKeys().reduce(function (o, k) { o[k.split('_')[1]] = 1; return o; }, {})).length;
  for (i = 0; i < 7; i++) { var o = parse(p.getProperty('FBU_' + ymd(new Date(Date.now() - i * 864e5)))) || {}; ['sv_n', 'sv_ms', 'sv_rd', 'sv_wr', 'sv_lk', 'sv_dup', 'sv_fail', 'sv_to', 'lo_n', 'lo_ms', 'rt_n', 'rt_ms', 'dr_n', 'dr_ms', 'cf_n', 'cf_ms', 'lg_n', 'lg_ms', 'li_n', 'li_ms'].forEach(function (k) { S[k] = (S[k] || 0) + (+o[k] || 0); }); ['sv_last', 'sv_at', 'lo_last', 'lo_at', 'rt_last', 'dr_last', 'cf_last', 'li_last'].forEach(function (k) { if (S[k] === undefined && o[k] !== undefined) S[k] = +o[k]; }); }
  return { week: S, day: { n: day.sv_n || 0, fail: day.sv_fail || 0, to: day.sv_to || 0, dup: day.sv_dup || 0 }, wait: wait, late: late, lk: (function (o) { return o && o.d === ymd(new Date()) ? o : null; })(parse(p.getProperty('LKU'))) };
}

/* ---------- 每小時把 Firestore 的新存檔補到 Drive（fire 模式） ---------- */
function svTick(ms) { // 用另一把鎖避免兩個備份同時跑；忙碌就留給下一次，不會漏（SV_DRV 沒有往前）
  if (ms === true) return svTickDo(ms); var l = LockService.getUserLock(); if (!l.tryLock(SV_BACK ? 60000 : 1000)) { if (SV_BACK) throw new Error('備份正在進行，請稍後再按一次'); return { n: 0, bad: 0, done: false }; }
  try { return svTickDo(ms); } finally { l.releaseLock(); }
}
function svTickDo(ms) {
  if (svMode() !== 'fire') return { n: 0, done: true }; var p = svProps(), t0 = Date.now(), n = 0, bad = 0; if (p.getProperty('SV_DRV_OFF') === '1' && ms !== true) return { n: 0, done: true, off: true };
  var lim = typeof ms === 'number' ? ms : 240000, ep = svEpoch();
  while (Date.now() - t0 < lim) {
    var from = p.getProperty('SV_DRV') || '2000-01-01T00:00:00.000Z', L = gdQuery('', { from: [{ collectionId: 'players' }], where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: { stringValue: from } } }, orderBy: [{ field: { fieldPath: 'at' }, direction: 'ASCENDING' }], limit: 5 });
    if (!L.length) return { n: n, bad: bad, done: true };
    for (var i = 0; i < L.length; i++) {
      if (!SV_BACK && svHold()) return { n: n, bad: bad, done: false }; // 正在退回 Drive：交給那一次做完，不要兩邊一起寫
      var d = L[i]; if (d.fm === ep && d.un) try { var sv = svOpen(d._id, d), t1 = Date.now(); svDriveCopy(d.un, sv); n++; t1 = Date.now() - t1; fbuHit('dr_n'); fbuHit('dr_ms', t1); fbuSet('dr_last', t1); } catch (e) { bad++; svErr(d.un, 'Drive 備份：' + e.message); if (ms === true) throw e; }
      p.setProperty('SV_DRV', String(d.at));
    }
  }
  return { n: n, bad: bad, done: false };
}
function svDriveCopy(name, sv) { // 一份要十幾秒，不拿全站鎖（會擋住全部玩家的錢包、商店、抽卡）。fire 模式只有備份會寫 Drive 存檔，由 svTick 避免兩個備份同時跑
  if (!findUser(name)) return; var old; try { old = loadSaveDrive(name); } catch (e) { subFolder(backupFolder(), '復原前保留').createFile('損壞_' + name + '_' + stamp() + '.json', JSON.stringify({ error: e.message, drive: svRaw(name) }), MimeType.PLAIN_TEXT); old = { rev: -1, sq: -1 }; } // Drive 那份壞了：原始內容先留著，再用檢查過的 Firestore 存檔補好
  if ((old.rev > sv.rev) || (old.rev === sv.rev && (old.sq || 0) >= sv.sq)) return; // Drive 已經是這一份
  writeSaveDrive(name, { rev: sv.rev, sq: sv.sq, dv: sv.dv, at: sv.at, data: sv.data }); if (typeof dsMirror === 'function') dsMirror('save', name, { rev: sv.rev, at: sv.at, data: sv.data });
}
function svTickRun() { try { svTick(); } catch (e) { svErr('', 'Drive 備份排程：' + e.message); } try { fbuFlush(); } catch (e) { } }
function svTrig(on) { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'svTickRun') ScriptApp.deleteTrigger(t); }); if (on) ScriptApp.newTrigger('svTickRun').timeBased().everyHours(1).create(); }

/* ---------- Cloudflare（選用） ---------- */
function svCf(path, body) {
  var p = svProps(), u = String(p.getProperty('CF_URL') || '').replace(/\/+$/, ''), key = p.getProperty('CF_KEY'); if (!u || !key) throw new Error('還沒有設定 Cloudflare（指令碼屬性 CF_URL、CF_KEY）');
  var r = UrlFetchApp.fetch(u + path, { method: body ? 'post' : 'get', contentType: 'application/json', headers: { Authorization: 'Bearer ' + key }, payload: body ? JSON.stringify(body) : undefined, muteHttpExceptions: true }), o = parse(r.getContentText()) || {};
  if (r.getResponseCode() !== 200 || !o.success) throw new Error('Cloudflare：' + String(o.message || r.getResponseCode()).slice(0, 80)); return o;
}
function svCfPut(name, sv, why) { // 推送後馬上讀回來比對，兩邊一樣才算成功
  svMine(name, sv.data); var t1 = Date.now(), k = JSON.stringify(sv.data), r = svCf('/admin/put', { uid: svSid(name), rev: sv.rev, sq: sv.sq || 0, at: sv.at, h: saveHash(sv.data), fv: SV_FV, data: k, why: why || 'GM 備份' }), L = svDiff(name, sv, svFrom(name, 'cf', '')); if (L.length) throw new Error('Cloudflare 讀回比對不一致：' + L.join('、')); t1 = Date.now() - t1; fbuHit('cf_n'); fbuHit('cf_ms', t1); fbuSet('cf_last', t1); return r;
}

/* ---------- GM 管理中心 ---------- */
function svNames() { if (rows('user').some(function (r) { return !r[11] && !PERMS[r[4]]; })) socUsers(); // 還沒有星語 ID 的玩家先發一個，才不會漏掉
  return rows('user').filter(function (r) { return String(r[0]) && r[11]; }).map(function (r) { return String(r[0]); }).sort(); }
/** 一批一批做，快到時間就停，回傳下一個位置，由網頁接著叫 */
function svBatch(from, fn) { var L = svNames(), i = Math.max(0, Math.floor(+from) || 0), t = Date.now(), ok = 0, skip = 0, bad = []; for (; i < L.length && Date.now() - t < 200000; i++) try { if (fn(L[i]) !== false) ok++; else skip++; } catch (e) { bad.push({ name: L[i], m: String(e.message || e).slice(0, 100) }); } return { success: true, next: i < L.length ? i : null, total: L.length, ok: ok, skip: skip, bad: bad }; }
function svNote(key, from, fn) { // 批次的累計結果；全部做完才算數。一開始就先作廢上一次的結果，中途出錯也不會被當成成功
  var p = svProps(); if (!+from) p.setProperty(key, JSON.stringify({ ok: 0, bad: 0, skip: 0, at: 0, ver: SV_VER })); var r = svBatch(from, fn), o = parse(p.getProperty(key)) || {}; o.skip = (o.skip || 0) + r.skip; o.ok = (o.ok || 0) + r.ok; o.bad = (o.bad || 0) + r.bad.length; o.n = r.total; o.at = r.next === null ? Date.now() : 0; p.setProperty(key, JSON.stringify(o)); r.sum = o; return r;
}
function svMeta(sids) { // 只讀中繼資料，不下載整份存檔
  var base = gdDocName('') + '/players/', out = {}, i; for (i = 0; i < sids.length; i += 200) (gdCall(':batchGet', { documents: sids.slice(i, i + 200).map(function (s) { return base + s; }), mask: { fieldPaths: ['rev', 'sq', 'at', 'h', 'sz', 'pn', 'fm', 'fv'] } }) || []).forEach(function (x) { if (x.found) out[x.found.name.slice(base.length)] = gdObj(x.found.fields); }); return out;
}
function svFrom(name, src, id) { // 取出某一個平台、某一個版本的完整存檔
  var sid = svSid(name); if (src === 'drive') return loadSaveDrive(name);
  if (src === 'cf') { var c = svCf('/admin/get?uid=' + encodeURIComponent(sid) + (id ? '&id=' + encodeURIComponent(id) : '')), dt = parse(c.data); if (!dt || saveHash(dt) !== c.h) throw new Error('Cloudflare 的備份內容不完整'); return { rev: c.rev, sq: c.sq, at: c.at, data: dt }; }
  if (src === 'hist' && !/^[dr][0-6]$/.test(id)) throw new Error('沒有這個版本'); var d = gdRead(['players/' + sid + (src === 'hist' ? '/hist/' + id : '')])[0]; if (!d) throw new Error('Firestore 沒有這一份'); return svOpen(sid, d);
}
function svSelfTest() {
  var L = [], add = function (ok, t) { L.push([!!ok, t]); }, id = 'svtest0', N = '_svtest', big = {}, i; SV_SID_M = {}; SV_SID_M[N] = id;
  try {
    var D = svDeps(); if (D.length) { D.forEach(function (x) { add(false, x); }); return L; } add(true, '主程式和存檔中心的版本相容（存檔中心第 ' + SV_VER + ' 版），需要的函式都在');
    if (!gdSa()) { add(false, '還沒有設定 GUILD_SA（Firebase 服務帳戶）'); return L; }
    var a = { rev: 1, sq: 3, at: new Date().toISOString(), data: { 'zodiac_x__svtest': '測試 🌟 "引號"\n' } }, k = svPack(N, a), t = Date.now(); gdCall(':commit', { writes: svWrites(id, k, 0) });
    var r = svOpen(id, gdRead(['players/' + id])[0]); add(r.sq === 3 && saveHash(r.data) === k.doc.h, 'Firestore 寫入再讀回，內容一致（' + (Date.now() - t) + ' 毫秒）');
    for (i = 0; i < 4; i++) big['zodiac_b' + i + '__svtest'] = new Array(130001).join('星'); k = svPack(N, { rev: 1, sq: 4, at: a.at, data: big }); gdCall(':commit', { writes: svWrites(id, k, 0) });
    r = svOpen(id, gdRead(['players/' + id])[0]); add(k.parts.length > 1 && saveHash(r.data) === k.doc.h, '超過 1 MB 的存檔會分成 ' + k.parts.length + ' 段，讀回一致');
    var w = [{ delete: gdDocName('players/' + id) }]; for (i = 0; i < k.parts.length; i++) w.push({ delete: gdDocName('players/' + id + '/parts/' + i) }); gdCall(':commit', { writes: w }); add(!gdRead(['players/' + id])[0], '測試資料已清除');
    try { folder(); var tf = subFolder(backupFolder(), '存檔中心測試').createFile('test.json', k.doc.h, MimeType.PLAIN_TEXT), same = tf.getBlob().getDataAsString() === k.doc.h; tf.setTrashed(true); add(same, 'Google Drive 寫入再讀回，內容一致'); } catch (e) { add(false, 'Google Drive：' + e.message); }
    if (svCfOn()) try { var c = svCf('/admin/usage'); add(true, 'Cloudflare 備份連線正常（已存 ' + c.players + ' 人）'); } catch (e) { add(false, e.message); }
  } catch (e) { add(false, e.message); } finally { SV_SID_M = null; }
  return L;
}
function svSwitch(to, g) {
  var p = svProps();
  if (to === 'fire') {
    var bk = parse(p.getProperty('SV_BK')) || {}, cm = parse(p.getProperty('SV_CMP')) || {}, st = parse(p.getProperty('SV_TEST')) || {};
    var n = svNames().length, old = function (o) { return !o.at || o.ver !== SV_VER || Date.now() - o.at > 2 * 864e5; }; if (svMode() === 'fire') throw new Error('目前已經以 Firestore 為主');
    if (!st.ok || old(st)) throw new Error('請先完成「① 自我測試」並全部通過'); if (old(bk) || bk.bad || bk.ok !== bk.n) throw new Error('請先完成「② 完整備份」，而且沒有失敗的玩家'); if (old(cm) || cm.bad || cm.ok + (cm.skip || 0) !== cm.n) throw new Error('請先完成「③ 複製並比對」，而且全部一致');
    if (cm.at < bk.at) throw new Error('完整備份之後，請再做一次「③ 複製並比對」'); if (bk.n < n || cm.n < n) throw new Error('備份之後有新玩家加入，請重新做 ② 和 ③');
    withLock(function () { p.setProperty('SV_EPOCH', String(svEpoch() + 1)); p.setProperty('SV_DRV', new Date(Date.now() - 60000).toISOString()); p.setProperty('SV_MODE', 'fire'); SV_MODE_M = null; }); svTrig(true); try { svLateTrig(); } catch (e) { svErr('', '排程建立失敗：' + e.message); }
  } else { SV_BACK = true; p.setProperty('SV_HOLD', String(Date.now())); svLateRun(true); // SV_HOLD：先讓新的存檔改走要排隊的流程。退回 Drive：先把 Firestore 的最新存檔全部補回 Drive，任何一份失敗就不切換
    var r = svTick(200000); if (r.bad) p.deleteProperty('SV_HOLD'); if (r.bad) throw new Error(r.bad + ' 位玩家還沒補回 Google Drive，為了安全先不切換。請看錯誤紀錄後再試'); if (!r.done) return { success: true, more: true };
    Utilities.sleep(30000); // 等已經在路上的快速存檔寫完，最後一次補份才不會漏
    try { withLock(function () { p.setProperty('SV_DRV', new Date(Date.parse(p.getProperty('SV_DRV') || 0) - 1000).toISOString()); if (!svTick(true).done) throw new Error('請再按一次'); p.setProperty('SV_MODE', 'drive'); SV_MODE_M = null; }); } finally { p.deleteProperty('SV_HOLD'); } svTrig(false);
  }
  gmLog(g, '存檔主要來源切換', '', to === 'fire' ? 'Google Drive → Firestore' : 'Firestore → Google Drive', '', ''); return { success: true };
}
function svAdmin(b) {
  var g = gm(b, 'backup'); superOnly(g, '雲端存檔管理'); var op = String(b.op || 'get'); if (!/^(get|test|clearErr)$/.test(op)) svNeed(); var p = svProps(), name = String(b.name || ''), u, from = b.from;
  if (/^(one|resync|restore|export|cfone)$/.test(op)) { u = findUser(name); if (!u) throw new Error('找不到這個玩家'); }
  if (op === 'test') { var T = svSelfTest(), good = T.every(function (x) { return x[0]; }); p.setProperty('SV_TEST', JSON.stringify({ ok: good, at: Date.now(), ver: SV_VER })); return { success: true, list: T, ok: good }; }
  if (op === 'backup') { // Drive 和 Firestore 兩邊都原樣存一份到「備份/存檔升級前備份」
    var root = subFolder(backupFolder(), '存檔升級前備份_' + ymd(new Date())); return svNote('SV_BK', from, function (n) {
      var sid = svSid(n), fire = svFire(n), d = gdRead(['players/' + sid])[0], dr = null, de = '', raw = null, fs = null, fe = '', w = getWalletSheet(n), sum = function (s) { return s && { rev: s.rev || 0, sq: s.sq || 0, at: s.at, h: saveHash(s.data), sz: svBytes(JSON.stringify(s.data)), n: Object.keys(s.data).length }; };
      try { dr = loadSaveDrive(n); svMine(n, dr.data); } catch (e) { de = e.message; raw = svRaw(n); } if (d) try { fs = svOpen(sid, d); } catch (e) { fs = d; fe = e.message; }
      var s = JSON.stringify({ name: n, sid: sid, at: new Date().toISOString(), mode: svMode(), check: { drive: de ? null : sum(dr), firestore: fe ? null : sum(fs) }, drive: dr, driveError: de, driveRaw: raw, firestore: fs, firestoreError: fe, wallet: w ? w.wallet : null });
      var f = root.createFile(n + '_' + stamp() + '.json', s, MimeType.PLAIN_TEXT); if (f.getBlob().getDataAsString() !== s) throw new Error('備份檔讀回不一致');
      if (fire && d && d.fm === svEpoch() ? fe : de) throw new Error((fire ? fe || de : de) + '（原始內容已保留在備份檔）'); // 正式存檔讀不到：不能算成功，也就不能切換
    }); }
  if (op === 'copy') { if (svMode() === 'fire') throw new Error('目前已經以 Firestore 為主，不需要複製'); return svNote('SV_CMP', from, function (n) { return withLock(function () { // 複製到 Firestore 後馬上讀回比對
    var sid = svSid(n), P = 'players/' + sid, sv = loadSaveDrive(n), d = gdRead([P])[0]; svMine(n, sv.data);
    if (d && d.un && d.un !== n) throw new Error('Firestore 的星語 ID ' + sid + ' 記錄的是別的帳號（' + d.un + '），請先查明');
    if (!Object.keys(sv.data).length) { if (d && (d.pn > 0 || String(d.data || '').length > 2)) throw new Error('Google Drive 沒有存檔，但 Firestore 有。請按「查看」決定要復原哪一份'); return false; } // 還沒玩過的新帳號
    if (d && String(d.at || '') > String(sv.at || '') && d.h !== saveHash(sv.data)) throw new Error('Firestore 的存檔比 Google Drive 新，沒有覆蓋。請按「查看」決定要復原哪一份');
    var c = txCache(); if (c) c.remove('svm_' + sid); svMirror(n, sv); d = gdRead([P])[0]; if (!d) throw new Error('寫入後讀不到'); var L = svDiff(n, sv, svOpen(sid, d), d); if (L.length) throw new Error('比對不一致：' + L.join('、'));
  }); }); }
  if (op === 'warm') { if (svMode() !== 'fire') throw new Error('目前以 Google Drive 為主'); return svBatch(from, function (n) { return withLock(function () { SV_SEEN = {}; var s = svLoad(n); if (s.fm === svEpoch() || !Object.keys(s.data).length) return false; svWrite(n, { rev: s.rev, sq: (s.sq || 0) + 1, at: new Date().toISOString(), dv: s.dv, data: s.data }); }); }); }
  if (op === 'switch') return svSwitch(b.to === 'fire' ? 'fire' : 'drive', g);
  if (op === 'drive') return Object.assign({ success: true }, svTick(200000));
  if (op === 'cfall') return svBatch(from, function (n) { var s = loadSaveSheet(n); if (!Object.keys(s.data).length) return false; svCfPut(n, s, 'GM 全部備份'); });
  if (op === 'cfone') { svCfPut(name, loadSaveSheet(name)); return { success: true }; }
  if (op === 'pause') { ['cf', 'drv'].forEach(function (k) { if (k in b) p.setProperty(k === 'cf' ? 'SV_CF_OFF' : 'SV_DRV_OFF', b[k] ? '1' : '0'); }); gmLog(g, '存檔同步開關', '', 'Cloudflare ' + (b.cf ? '暫停' : '開啟') + '、Drive 備份 ' + (b.drv ? '暫停' : '開啟'), '', ''); return { success: true }; }
  if (op === 'clearErr') { p.deleteProperty('SV_ERR'); return { success: true }; }
  if (op === 'resync') { return withLock(function () { SV_SEEN = {}; if (svMode() === 'fire') { var s = svLoad(name); writeSaveDrive(name, s); } else { var c = txCache(); if (c) c.remove('svm_' + svSid(name)); svMirror(name, loadSaveDrive(name)); } gmLog(g, '重新同步玩家存檔', name, '', '', ''); return { success: true }; }); }
  if (op === 'export') { var x = svFrom(name, String(b.src || (svMode() === 'fire' ? 'fs' : 'drive')), String(b.id || '')); gmLog(g, '匯出玩家存檔', name, String(b.src || ''), '', ''); return { success: true, file: { app: '星語魔法學院', name: name, sid: svSid(name), rev: x.rev, sq: x.sq || 0, at: x.at, h: saveHash(x.data), data: x.data } }; }
  if (op === 'one') { // 各平台比對＋歷史版本
    var sid = svSid(name), row = function (s) { return { rev: s.rev, sq: s.sq || 0, at: s.at, h: saveHash(s.data), sz: svBytes(JSON.stringify(s.data)), n: Object.keys(s.data).length }; }, o = { success: true, name: name, sid: sid, uid: sid, mode: svMode(), plat: {}, hist: [] };
    [['fs', 'fs'], ['drive', 'drive']].concat(svCfOn() ? [['cf', 'cf']] : []).forEach(function (k) { try { var s = svFrom(name, k[1], ''); o.plat[k[0]] = Object.keys(s.data).length ? row(s) : { none: 1 }; } catch (e) { o.plat[k[0]] = { err: String(e.message).slice(0, 100) }; } });
    var base = gdDocName('') + '/players/' + sid + '/hist/', ids = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'r0', 'r1', 'r2', 'r3', 'r4']; try { (gdCall(':batchGet', { documents: ids.map(function (i) { return base + i; }), mask: { fieldPaths: ['at', 'sq', 'rev', 'sz', 'why', 'un'] } }) || []).forEach(function (y) { if (y.found) { var h = gdObj(y.found.fields); if (h.un === name) o.hist.push({ src: 'hist', id: y.found.name.slice(base.length), at: h.at, sq: h.sq, rev: h.rev, sz: h.sz, why: h.why }); } }); } catch (e) { }
    if (svCfOn()) try { svCf('/admin/hist?uid=' + sid).list.forEach(function (h) { o.hist.push({ src: 'cf', id: h.id, at: h.at, sq: h.sq, rev: h.rev, sz: h.sz, why: 'Cloudflare 每日備份' }); }); } catch (e) { }
    o.hist.sort(function (a, c) { return a.at < c.at ? 1 : -1; }); return o;
  }
  if (op === 'restore') { // 復原：先留一份目前的，再寫入；rev +1 讓玩家的裝置改用這份
    var why = String(b.reason || '').trim(); if (!why) throw new Error('請填寫復原原因'); if (String(b.confirm) !== name) throw new Error('請輸入玩家帳號確認');
    var s = svFrom(name, String(b.src), String(b.id || '')); if (!Object.keys(s.data).length) throw new Error('這一份是空白的，不能用來復原'); svMine(name, s.data);
    return withLock(function () {
      var cur = svCurFix(name), f = subFolder(backupFolder(), '復原前保留').createFile(name + '_' + stamp() + '.json', JSON.stringify(cur), MimeType.PLAIN_TEXT);
      writeSave(name, { rev: Math.max(cur.rev || 0, s.rev || 0) + 1, data: s.data, keep: '復原前：' + why.slice(0, 40) }); var chk = loadSaveSheet(name); if (svCanon(chk.data) !== svCanon(s.data)) throw new Error('復原後讀回比對不一致，請再試一次（復原前的存檔已保留）'); try { rankSafe(u, s.data, true); mktBagSafe(u, s.data, true); } catch (e) { }
      gmLog(g, '復原玩家存檔', name, why, { 序號: cur.sq || 0, 時間: cur.at, 保留檔: f.getName() }, { 來源: b.src + ' ' + (b.id || ''), 時間: s.at }); try { if (svCfOn()) svCf('/admin/log', { uid: svSid(name), src: String(b.src), id: String(b.id || ''), by: g.name, why: why }); } catch (e) { }
      return { success: true };
    });
  }
  if (svMode() === 'fire') try { svLateTrig(); } catch (e) { svErr('', '排程建立失敗：' + e.message); } // 更新程式後第一次打開這頁就會建立
  var U = rows('user').filter(function (r) { return String(r[0]) && r[11]; }), sids = U.map(function (r) { return String(r[11]); }), M = {}, me = '', CF = {}, cu = null, ce = '', on = {}; try { M = svMeta(sids); } catch (e) { me = e.message; }
  if (svCfOn()) try { svCf('/admin/list').list.forEach(function (x) { CF[x.uid] = x; }); cu = svCf('/admin/usage'); } catch (e) { ce = e.message; }
  try { on = socOnline(U.map(function (r) { return String(r[0]); })); } catch (e) { }
  var E = parse(p.getProperty('SV_ERR')) || [], fl = parse(p.getProperty('SV_FAIL')) || {}, get = function (k) { return parse(p.getProperty(k)); };
  return { success: true, ver: SV_VER, deps: svDeps(), mode: svMode(), epoch: svEpoch(), err: me, errs: E.reverse(), test: get('SV_TEST'), bk: get('SV_BK'), cmp: get('SV_CMP'), drvAt: p.getProperty('SV_DRV') || '', cf: { url: svCfOn(), key: !!p.getProperty('CF_KEY'), off: p.getProperty('SV_CF_OFF') === '1', use: cu, err: ce }, drvOff: p.getProperty('SV_DRV_OFF') === '1', use: svUse(), iv: svIv(), perf: svPerfGet(),
    trig: ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'svTickRun'; }),
    list: U.map(function (r) { var n = String(r[0]), s = String(r[11]), m = M[s] || null, c = CF[s] || null, f = fl[n] || null; return { name: n, cn: String(r[7] || ''), sid: s, on: !!on[n], saved: iso(r[9]), fs: m ? { rev: m.rev, sq: m.sq || 0, at: m.at, sz: m.sz || 0, h: m.h, ok: m.fm === svEpoch() } : null, cf: c ? { sq: c.sq, at: c.bat, h: c.h, sz: c.sz } : null, fail: f }; }) };
}
/** 玩家端回報：上一次為什麼沒存成功、還有幾項（pend）沒同步（只給 GM 看，不影響存檔） */
function svReport(b, name, pend) { var m = cleanTxt(b.lf, 80).trim(), n = Math.max(0, Math.min(999, Math.floor(+pend) || 0)); if (!m) { if (!n) svFailDone(name); return; } /* pend 沒給＝這一次已經存好，沒有東西沒同步 */ fbuHit('sv_fail'); var p = svProps(), o = parse(p.getProperty('SV_FAIL')) || {}; o[name] = { m: m, n: n, at: Date.now() }; var k = Object.keys(o); if (k.length > 60) k.sort(function (a, c) { return o[a].at - o[c].at; }).slice(0, k.length - 60).forEach(function (x) { delete o[x]; }); p.setProperty('SV_FAIL', JSON.stringify(o)); }
/** 在 Apps Script 選這個函式按「執行」：檢查 Firestore、Drive、Cloudflare。只用測試文件，不會碰玩家存檔 */
function 存檔中心檢查() { var L = svSelfTest(); L.forEach(function (x) { Logger.log((x[0] ? '✅ ' : '❌ ') + x[1]); }); Logger.log('目前主要存檔：' + (svMode() === 'fire' ? 'Firestore' : 'Google Drive（尚未切換）')); return L.every(function (x) { return x[0]; }); }

(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { ACTIONS.adminSave = function (b) { return svAdmin(b); }; ACTIONS.savePf = function (b) { return svPerf(b); }; } } catch (e) { } })();
