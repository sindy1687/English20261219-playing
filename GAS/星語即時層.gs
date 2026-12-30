/**
 * 星語即時層（Firebase Realtime Database）2026/12/25
 * ---------------------------------------------------------------
 * 目的：減少 50 位學生同時在線時對 Apps Script 的輪詢。
 *   - 雲端（這個 Apps Script）驗證、寫入正式資料之後，把「公開、不含個資」的最新狀態推到 Firebase /pub。
 *   - 網頁用 EventSource 監聽 /pub（不用載入 Firebase SDK），資料一變就收到，不必每幾秒問一次 Apps Script。
 *   - 學生端只能讀 /pub、完全不能寫；正式資料、驗證、發獎仍然全部在 Apps Script。
 *
 * /pub 內容（任何人都讀得到，所以只放不含個資的資料）：
 *   wb    世界王快照：日期、名稱、屬性、生命值、階段、參與人數、狀態、開放時間（不含玩家名字）
 *   ev    活動列表版本 { v, at }：網頁看到版本變了才重新讀活動
 *   bc    GM 登場／離開／維護等固定格式的廣播內容
 *   bcSig 老師自己寫的廣播只送「有新廣播」訊號 { at }，內容由網頁向 Apps Script 讀（避免內文有學生姓名被公開）
 *   ping  測試用
 *
 * 設定：Apps Script「專案設定 → 指令碼屬性」新增 FB_SECRET＝Firebase 資料庫密鑰
 *       （Firebase 主控台 → 專案設定 → 服務帳戶 → 資料庫密鑰 → 顯示）。沒有設定時這個檔案什麼都不做。
 *       資料庫網址用下面的 FB_DEF_URL；要換可以在指令碼屬性設 FB_URL。
 * 推送時機：每個請求處理完、離開鎖之後一次送出（doPost 結尾呼叫 fbFlush），不會讓鎖等更久。
 */
var FB_DEF_URL = 'https://astra-learning-academy-d267e-default-rtdb.asia-southeast1.firebasedatabase.app';
var FB_Q = null, FB_IN_POST = false; // doPost 會把 FB_IN_POST 設成 true：請求結束才送；排程觸發時直接送
function fbProps() { var p = PropertiesService.getScriptProperties(); return { url: String(p.getProperty('FB_URL') || FB_DEF_URL).replace(/\/+$/, ''), secret: p.getProperty('FB_SECRET') || '' }; }
/** 錯誤訊息不能帶出密鑰：網址裡的 ?auth=… 一律遮掉（存進 FB_ERR 之前、顯示之前都要經過這裡） */
function fbHide(s) { return String(s == null ? '' : s).replace(/([?&]auth=)[^&\s"'\\]*/g, '$1（已隱藏）'); }
function fbErr() { return fbHide(PropertiesService.getScriptProperties().getProperty('FB_ERR') || ''); }
function fbOn() { try { return !!fbProps().secret; } catch (e) { return false; } }
/** 排入待推送（同一個請求裡同一個 key 只送最後一次） */
function fbMark(key, val) { if (typeof fbFeat === 'function' && !fbFeat('pub')) return; if (!FB_Q) FB_Q = {}; FB_Q[key] = val; if (!FB_IN_POST) fbFlush(); }
/** 送出排隊的資料：一次 PATCH /pub（多個 key 一起送） */
function fbFlush() {
  var q = FB_Q; FB_Q = null; if (!q) return 0;
  var c = fbProps(); if (!c.secret) return 0;
  try {
    if (typeof fbuHit === 'function') fbuHit('pub', Object.keys(q).length);
    var r = UrlFetchApp.fetch(c.url + '/pub.json?auth=' + encodeURIComponent(c.secret), { method: 'patch', contentType: 'application/json', payload: JSON.stringify(q), muteHttpExceptions: true });
    var code = r.getResponseCode();
    if (code >= 300) PropertiesService.getScriptProperties().setProperty('FB_ERR', new Date().toISOString() + ' ' + code + ' ' + String(r.getContentText()).slice(0, 200));
    return code;
  } catch (e) { try { PropertiesService.getScriptProperties().setProperty('FB_ERR', new Date().toISOString() + ' ' + fbHide(e.message || e).slice(0, 200)); } catch (x) { } return 0; }
}

/* ---------- 各系統的快照 ---------- */
function fbWb(S) { // 世界王：不含玩家名字
  if (!S || !S.boss) return;
  var n = 0; Object.keys(S.players || {}).forEach(function (k) { if ((S.players[k].dmg || 0) > 0) n++; });
  fbMark('wb', { day: S.day, name: S.boss.name, el: S.boss.el, hp: S.hp, hp0: S.hp0, st: S.st, ph: wbPhase(S.hp, S.hp0), n: n, settled: !!S.settled,
    openAt: wbAt(S.day, S.open), closeAt: wbAt(S.day, S.close), at: Date.now() });
}
function fbEv(idx) { if (idx) fbMark('ev', { v: idx.v || 0, at: Date.now() }); }
var FB_BC_KINDS = ['gm_on', 'gm_off', 'gm_st', 'maint']; // 固定格式、不含學生資料的廣播
function fbBc(x) { // x：bcPub 格式
  if (FB_BC_KINDS.indexOf(x.kind) >= 0) fbMark('bc', { id: x.id, kind: x.kind, title: x.title, body: x.body, color: x.color, secs: x.secs, sound: !!x.sound, fx: !!x.fx, at: +new Date(x.at), keep: x.keep !== false, gm: x.gm || '', rw: false });
  else fbMark('bcSig', { at: Date.now() });
}

/* ---------- GM：狀態與測試（只有超級GM） ---------- */
function adminRtAct(b) {
  var g = gm(b, 'settings'); superOnly(g, '即時層');
  var c = fbProps(), p = PropertiesService.getScriptProperties(), op = String(b.op || 'get');
  if (op === 'get') return { success: true, on: !!c.secret, url: c.url, err: fbErr() };
  if (op === 'test') {
    if (!c.secret) throw new Error('還沒有設定 FB_SECRET（Apps Script → 專案設定 → 指令碼屬性）');
    var t = Date.now(); fbMark('ping', { at: t }); var code = fbFlush();
    if (code < 200 || code >= 300) throw new Error('寫入失敗（' + code + '）：' + (fbErr() || '請檢查密鑰'));
    var back = UrlFetchApp.fetch(c.url + '/pub/ping.json', { muteHttpExceptions: true }), bc = back.getResponseCode(), got = bc === 200 ? JSON.parse(back.getContentText() || 'null') : null;
    var pub = !!(got && got.at === t), priv = UrlFetchApp.fetch(c.url + '/.json?shallow=true', { muteHttpExceptions: true }).getResponseCode();
    p.deleteProperty('FB_ERR');
    var S = null; try { S = wbRead('day-' + wbDay()); } catch (e) { } if (S) { fbWb(S); fbFlush(); }
    try { var ix = evRead('index'); if (ix) { fbEv(ix); fbFlush(); } } catch (e) { }
    return { success: true, write: true, pubRead: pub, privLocked: priv === 401 || priv === 403, ms: Date.now() - t };
  }
  throw new Error('不認得的操作');
}

/** 在 Apps Script 編輯器選這個函式按「執行」：檢查密鑰、測試推送，結果看「執行紀錄」。不會改動任何遊戲資料 */
function fbCheck() {
  var c = fbProps();
  if (!c.secret) { Logger.log('❌ 還沒有設定 FB_SECRET：專案設定 → 指令碼屬性 → 新增屬性 FB_SECRET'); return; }
  var t = Date.now(); FB_IN_POST = true; fbMark('ping', { at: t }); var code = fbFlush(); FB_IN_POST = false;
  if (code < 200 || code >= 300) { Logger.log('❌ 寫入失敗（' + code + '）：' + (fbErr() || '請檢查密鑰')); return; }
  var pub = UrlFetchApp.fetch(c.url + '/pub/ping.json', { muteHttpExceptions: true }), priv = UrlFetchApp.fetch(c.url + '/.json?shallow=true', { muteHttpExceptions: true }).getResponseCode();
  Logger.log('✅ 寫入成功');
  Logger.log(pub.getResponseCode() === 200 && String(pub.getContentText()).indexOf(String(t)) >= 0 ? '✅ 公開資料可以讀取' : '❌ 讀不到 /pub：請檢查 Firebase 安全規則');
  Logger.log(priv === 401 || priv === 403 ? '✅ 其他資料已鎖住' : '⚠️ 根目錄可以被讀取：請改 Firebase 安全規則');
}

(function () {
  try { if (typeof ACTIONS === 'object' && ACTIONS) ACTIONS.adminRt = function (b) { return adminRtAct(b); }; } catch (e) { }
})();
