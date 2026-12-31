/**
 * 星語魔法學院・雲端後台（Google Apps Script）
 * ---------------------------------------------------------------
 * 功能：玩家帳號（註冊／登入／存檔）、錢包與統一資源紀錄、星願商店商品、寄訊息與獎勵（含領取紀錄）、公告、GM 降臨與世界廣播、全服在線人數、
 *       GM 管理中心（gm.html）：權限分級、玩家管理、操作紀錄、備份與還原、維護模式
 * 玩家存檔：試算表所在資料夾 / 玩家存檔 / <帳號> / 存檔.json
 * 安裝步驟請看 GAS/雲端設定說明.md
 *
 * ★ 第一次使用前，先把下面的老師密碼改掉，再執行 setup
 */
var TEACHER_ACCOUNTS = ['teacher'];          // 超級GM 帳號（玩家不能註冊這些名稱；setup 會把它設成超級GM）
var TEACHER_PASSWORD = '請改成老師密碼';     // setup 時用這個密碼建立老師帳號（至少 6 個字）
var DATA_FOLDER = '玩家存檔';  // 玩家存檔放在「試算表所在資料夾」裡的這個子資料夾
var BACKUP_FOLDER = '備份';     // 備份檔、已刪除玩家的封存檔放在這裡
var AUTO_BACKUP_KEEP = 30;      // 自動備份保留幾份

/* ---------- 權限 ---------- */
var ROLES = { super: '超級GM', teacher: '教師', art: '美術管理員', player: '一般玩家' };
var PERMS = {   // 每種管理員身分可以用的功能（後端檢查，前端只用來顯示選單）
  super: ['dash', 'players', 'playerDelete', 'shop', 'content', 'study', 'learn', 'images', 'layout', 'mail', 'news', 'staff', 'logs', 'backup', 'settings', 'support'],
  teacher: ['dash', 'players', 'study', 'learn', 'mail', 'news', 'logs', 'support'],
  art: ['dash', 'images', 'layout']
};

var SH = { user: '帳號', item: '商品', mail: '訊息', news: '公告', wallet: '錢包', claim: '領取紀錄', log: '操作紀錄', setting: '系統設定', tx: '交易紀錄', txa: '交易封存', rank: '排行資料', rwd: '獎勵發放', friend: '好友', block: '封鎖名單', dm: '密語', dma: '密語封存', report: '社交檢舉', mkt: '交易上架', mbox: '交易信箱', mtx: '交易成交', bagw: '背包紀錄', want: '交易求購', bc: '世界廣播', onl: '在線紀錄', ledg: '資源紀錄', ledga: '資源紀錄封存', tk: '客服回報', tkm: '客服訊息', mdel: '信件刪除', tw: '試煉塔紀錄', tdef: '稱號設定', pt: '玩家稱號', tlog: '稱號紀錄', teq: '稱號佩戴', ld: '每日學習', rd: '閱讀紀錄', rdm: '閱讀星數獎勵', rart: '閱讀文章', rlog: '閱讀作答紀錄', rnote: '讀後心得', rch: '班級閱讀挑戰', ral: '課文朗讀', rps: '閱讀護照', rcl: '共讀喜歡', rev: '主題閱讀活動', revc: '閱讀活動領取', rrv: '智慧複習', rwl: '分享牆喜歡', rdq: '閱讀闖關紀錄', qa: '正式測驗', lp: '課程成績', asg: '班級任務', asr: '任務成績', cmt: '學習評語', tcls: '教師班級', ms: '素材關卡首通' };
var HEAD = {
  user: ['帳號', 'salt', 'hash', 'token', '身分', '建立時間', '最後登入', '角色名稱', '等級', '存檔時間', '存檔版本', '星語ID', '登入裝置'],
  item: ['分頁', '道具', '數量', '價格', '貨幣', '原價', '限購', '上限', '標籤', '開始', '結束', '上架'],
  mail: ['id', '收件人', '標題', '內容', '獎勵', '期限', '寄出時間', '寄件人'],
  news: ['id', '標題', '內容', '開始', '結束', '登入跳出', '發布時間', '對象', '發布者'],
  wallet: ['帳號', '星願券', '星辰碎片', '金幣', '星鑽', '保底計數', '版本', '更新時間'],
  claim: ['帳號', '訊息id', '領取時間'],
  log: ['時間', '操作帳號', '身分', '動作', '對象', '原因', '修改前', '修改後'],
  setting: ['設定', '值', '說明'],
  tx: ['時間', '帳號', '種類', '內容', '數量', '花費', '貨幣', '期間', '交易編號', '結果'],
  txa: ['時間', '帳號', '種類', '內容', '數量', '花費', '貨幣', '期間', '交易編號'],
  rank: ['帳號', '公開', '班級', '稱號', '等級', '總經驗', '卡片種類', '通關數', '最高連擊', '最後進步', '資料', '審核'],
  friend: ['邀請人', '對象', '狀態', '時間'],
  block: ['帳號', '封鎖對象', '時間'],
  dm: ['id', '時間', '寄件人', '收件人', '種類', '內容', '已讀'],
  dma: ['id', '時間', '寄件人', '收件人', '種類', '內容', '已讀'],
  report: ['id', '時間', '檢舉人', '被檢舉人', '訊息id', '原因', '狀態', '處理人', '處理時間', '前後訊息'],
  mkt: ['id', '時間', '賣家', '物品', '剩餘數量', '單價', '狀態', '原數量', '更新時間', '說明', '指定買家'],
  mbox: ['id', '時間', '帳號', '種類', '物品', '數量', '說明', '領取時間'],
  mtx: ['id', '時間', '上架id', '賣家', '買家', '物品', '數量', '單價', '總額', '手續費', '賣家收入'],
  bagw: ['帳號', '可交易物品', '審核', '更新時間', '遊戲獲得額度'],
  want: ['id', '時間', '買家', '物品', '剩餘數量', '單價', '狀態', '原數量', '更新時間', '說明'],
  bc: ['id', '建立時間', '發送時間', '種類', '標題', '內容', '對象', '顏色', '秒數', '音效', '特效', '獎勵', '保留紀錄', '狀態', '發送人', '顯示名稱', '獎勵信id'],
  onl: ['日期', '帳號', '在線秒數', '學習秒數', '戰鬥秒數', '最後活動', '最後狀態', '更新時間'],
  ledg: ['時間', '帳號', '資源', '變動', '來源', '變動後餘額', '交易編號', '備註'],
  ledga: ['時間', '帳號', '資源', '變動', '來源', '變動後餘額', '交易編號', '備註'],
  rwd: ['編號', '結算編號', '時間', '類型', '排行榜', '期間', '名次', '玩家', '角色', '獎勵', '稱號', '狀態', '說明'],
  tk: ['回報編號', '建立時間', '更新時間', '帳號', '角色名稱', '分類', '標題', '狀態', '負責GM', '重要', '玩家未讀', 'GM未讀', '附件', '處理結果', '班級'],
  tkm: ['id', '回報編號', '時間', '寄件帳號', '身分', '內容', '附件', '顯示名稱'],
  mdel: ['帳號', '訊息id', '刪除時間', '標題', '有附件'],
  tw: ['帳號', '樓層', '時間', '來源', '金幣', '星鑽', '星願券', '星辰碎片', '稱號', '卡片', '交易編號'],
  tdef: ['稱號id', '設定', '更新時間', '更新者'],
  pt: ['帳號', '稱號id', '稱號', '取得時間', '到期時間', '來源', '狀態', '已通知', '原因', '操作者'],
  tlog: ['時間', '帳號', '稱號id', '稱號', '動作', '來源', '原因', '操作者'],
  teq: ['帳號', '稱號id', '顯示', '時間'],
  ld: ['帳號', '日期', '已領取', '金幣', '星鑽', '更新時間'],
  rd: ['帳號', '篇章', '第一次完成', '已發金幣', '最高星數', '三星獎勵', '更新時間'],
  rdm: ['帳號', '累積星數獎勵', '領取時間'],
  rart: ['篇章id', '標題', '難度', '狀態', '設定', '對象班級', '建立者', '更新時間', '更新者'],
  rlog: ['時間', '帳號', '篇章', '篇名', '分數', '星數', '答對', '題數', '秒數', '錯題', '題型'],
  rdq: ['帳號', '種類', '期間', '星幣', '星鑽', '時間'],
  rnote: ['id', '時間', '帳號', '班級', '篇章', '篇名', '內容', '讚', '老師評語', '回覆老師', '回覆時間', '學生已讀', '願意分享', '分享牆', '核准者', '核准時間'],
  rch: ['挑戰id', '班級', '標題', '目標篇數', '開始', '結束', '獎勵', '狀態', '建立者', '建立時間', '發放時間', '發放人數', '共讀篇章'],
  ral: ['時間', '帳號', '篇章', '篇名', '辨識成功', '部分辨識', '句數'],
  rps: ['帳號', '主題', '頁', '時間'],
  rcl: ['挑戰id', '帳號', '篇章', '時間'],
  rev: ['活動id', '名稱', '主題', '目標篇數', '開始', '結束', '班級', '獎勵', '稱號', '狀態', '建立者', '建立時間'],
  revc: ['活動id', '帳號', '時間', '篇數'],
  rrv: ['帳號', '日期', '題數', '答對', '時間'],
  rwl: ['心得id', '帳號', '時間'],
  qa: ['測驗編號', '帳號', '單元', '開始時間', '題目（含答案，不會傳給玩家）', '交卷時間', '分數', '狀態／評等', '結果'],
  lp: ['帳號', '單元', '最高分', '最佳評等', '已領評等', '已發金幣', '已發星鑽', '作答次數', '通過次數', '更新時間'],
  asg: ['任務編號', '建立時間', '建立者', '狀態', '任務名稱', '種類', '對象', '設定', '更新時間', '更新者'],
  asr: ['任務編號', '帳號', '狀態', '作答次數', '首次分數', '最高分', '錯題', '紀錄', '已發獎勵', '更新時間', '確認者'],
  cmt: ['id', '時間', '老師', '學生', '內容', '已讀'],
  tcls: ['教師帳號', '負責班級（用逗號分開）', '更新時間', '更新者'],
  ms: ['帳號', '關卡', '難度', '首通時間', '交易編號']
};
var TX_KEEP_DAYS = 35; // 「交易紀錄」只留最近幾天（要涵蓋每週限購），更早的每天凌晨搬到「交易封存」
var SETTING_ROWS = [['維護模式', false, '打勾後一般玩家不能登入，已登入的玩家 1 分鐘內會看到維護畫面；管理員不受影響'],
  ['維護訊息', '星語魔法學院正在維護中，請稍後再回來喔！', '維護時玩家看到的文字']];
var WALLET_KEYS = ['wishTicket', 'starShard', 'starCoin', 'starGem', 'pityCount'];
function walletColumn(k) { return WALLET_KEYS.indexOf(k) + 1; }
function walletRow(name,w,at) { return [name,w.wishTicket||0,w.starShard||0,w.starCoin||0,w.starGem||0,w.pityCount||0,at,new Date(at).toISOString()]; }
var WALLET_WARN = { wishTicket: 30, starShard: 5000, starCoin: 30000, starGem: 2000 }; // 玩家錢包一次增加超過這些數字，會在操作紀錄留下「錢包異常增加」提醒
var SUMMON_BASE = { rate: { N: 0.5, R: 0.35, SR: 0.12, SSR: 0.03 }, ratio: { SSR: 0.2, SR: 0.4, R: 0.5, N: 0.6 }, pity: 50, gem: 50 }; // 和 cardgame.js 內建的召喚設定相同
var SUMMON_SHARD = { p: 0.3, n: { N: 5, R: 5, SR: 10, SSR: 20 }, need: { N: 20, R: 30, SR: 50, SSR: 100 } }; // 抽到道具時有 30% 改成「角色卡片碎片」（雲端決定片數，遊戲依亂數挑角色、放進背包；不是星辰碎片）；和 cardgame.js 的 SUMMON_SHARD 相同
var ITEM_KEYS = ['tab', 'item', 'n', 'price', 'cur', 'was', 'limit', 'max', 'tag', 'start', 'end', 'on'];

/* ================= 入口 ================= */
var SAVE_MAIN_VER = 5; // 存檔功能版本：「星語存檔中心」會核對，兩個檔案不是同一版就不讓備份、切換
function doGet(e) { // 星願商店讀商品清單；?cfg=1 讀遊戲設定（卡牌／道具／召喚）；?ver=1 看目前部署的是哪一版
  if (e && e.parameter && e.parameter.ver) return json({ success: true, main: SAVE_MAIN_VER, hub: typeof SV_VER === 'number' ? SV_VER : 0, park: typeof PK_VER === 'number' ? PK_VER : 0, chat: 2, mkt: 2, bak: 1, buy: typeof dsLate === 'function' ? 2 : 1, key: typeof fbHide === 'function' ? 1 : 0, acc: 2, src: typeof bagLost === 'function' ? 5 : 4, lock: { main: 1, hub: typeof svNil === 'function' ? 2 : typeof svKeepSlot === 'function' ? 1 : 0, xw: typeof XW_LOCK === 'number' ? XW_LOCK : 0 }, fast: { main: 2, hub: typeof SV_FAST2 === 'number' ? 1 : 0, ev: typeof evDue === 'function' ? 1 : 0, wb: typeof wbDue === 'function' ? 1 : 0 }, missing: typeof svDeps === 'function' ? svDeps() : ['星語存檔中心'] });
  if (e && e.parameter && e.parameter.cfg) return json({ success: true, cfg: cfgPub() });
  return json({ success: true, items: readItems() });
}
function doPost(e) {
  var b = {}; WP_OUT = null;
  try { b = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json({ success: false, message: '資料格式錯誤' }); }
  LK_ACT = String(b.action || '');
  try { if (typeof svReq === 'function') svReq(b); } catch (x) { } // 存檔中心：記下這次是哪台裝置
  try {
    var fn = ACTIONS[b.action];
    if (!fn) return json({ success: false, message: '未知的動作：' + b.action });
    try { FB_IN_POST = true; } catch (x) { }
    try { fbuHit('api_' + fbuGroup(b.action)); } catch (x) { }
    var out = fn(b);
    try { if (typeof fbFlush === 'function') fbFlush(); } catch (x) { } // 即時層：離開鎖之後才推送到 Firebase
    try { if (typeof socFlush === 'function') socFlush(); } catch (x) { } // 通訊錄即時層：同樣離開鎖才送，不讓 REST 佔著鎖
    return json(wpReply(out));
  } catch (err) {
    try { if (typeof socFlush === 'function') socFlush(); } catch (x) { } // 失敗路徑排的不通過標記（socVeto）也要送出去
    return json(wpReply({ success: false, message: noKey(err.message || err) })); // 動作失敗但錢包可能已經收下：一樣要告訴玩家端
  }
}
function xwNeed() { if (typeof xwLink !== 'function') throw new Error('跨站世界還沒有安裝：請在 Apps Script 新增一個指令碼檔案，貼上「星語跨站世界.gs」'); return true; }
function exNeed() { if (typeof exchangeInfo !== 'function') throw new Error('貨幣兌換所還沒有安裝：請在 Apps Script 新增一個指令碼檔案，貼上 currency-exchange.gs'); return true; }
/** 遮掉錯誤訊息裡的密鑰：連不上 Firebase 時，Apps Script 的錯誤會附上完整網址（?auth=密鑰） */
function noKey(s) { return String(s == null ? '' : s).replace(/([?&]auth=)[^&\s"'\\]*/g, '$1（已隱藏）'); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

var ACTIONS = {
  // 貨幣兌換所（另一個檔案「currency-exchange.gs」；包一層：那個檔案還沒貼上時，其他功能照常運作）
  exchangeInfo: function (b) { return exNeed() && exchangeInfo(b); }, exchangeExecute: function (b) { return exNeed() && exchangeExecute(b); },
  exchangeAdmin: function (b) { return exNeed() && exchangeAdmin(b); }, exchangePublish: function (b) { return exNeed() && exchangePublish(b); },
  // 星語雲端資料庫（另一個檔案「星語雲端資料庫.gs」；用包一層的寫法，不管檔案載入順序都能用）
  // 星語跨站世界（另一個檔案「星語跨站世界.gs」：和數學世界共用帳號、貨幣）
  xwLink: function (b) { return xwNeed() && xwLink(b); }, xwSync: function (b) { return xwNeed() && xwSync(b); }, xwFind: function (b) { return xwNeed() && xwFind(b); }, xwMine: function (b) { return xwNeed() && xwMine(b); }, adminXw: function (b) { return xwNeed() && adminXw(b); },
  xwQuests: function (b) { return xwNeed() && xwQuests(b); }, xwQuestClaim: function (b) { return xwNeed() && xwQuestClaim(b); }, // 跨世界任務（第五階段）
  dsMe: function (b) { return dsMe(b); }, dsLoad: function (b) { return dsLoad(b); }, dsSave: function (b) { return dsSave(b); }, adminDs: function (b) { return dsAdmin(b); },
  ping: function (b) {
    var u = findUser(b.username), ok = !!(u && hasToken(u, b.token)), r = ok ? (u.role || 'player') : '';
    return { success: true, mode: 'cloud', role: r, perms: PERMS[r] || [], teacher: !!PERMS[r] };
  },
  register: register,
  login: login,
  logout: function (b) { var u = findUser(b.username); if (u && hasToken(u, b.token)) lkBye(u, b.token); return { success: true }; }, // 登出：這台裝置的登入憑證幾分鐘後失效
  changePassword: function (b) { // 玩家、管理員改自己的密碼：要先輸入目前的密碼（和登入共用猜錯次數的限制）
    var u = auth(b), pw = String(b.password || ''), c = txCache(), k = 'pwtx_' + u.name, tx = /^pw[a-z0-9]{8,30}$/.test(String(b.txid || '')) ? String(b.txid) : '';
    if (tx && c && c.get(k) === tx) return { success: true, dup: true }; // 上次已經改好，只是回覆沒有送到
    lgAuth({ username: u.name, password: b.old, dv: b.dv }, '目前的密碼不正確');
    var bad = pwBad(u, pw); if (bad) throw new Error(bad); if (pw === String(b.old)) throw new Error('新密碼和目前的密碼一樣');
    lkSetPw(u, pw, b.token); if (tx && c) try { c.put(k, tx, 900); } catch (e) { }
    try { gmLog({ name: u.name, role: u.role || 'player' }, '自己修改密碼', u.name, '', '', '已設定新密碼（紀錄不保存密碼）'); } catch (e) { }
    return { success: true };
  },
  upload: function (b) { // 存檔版本比玩家手上的新（老師改過）：不覆蓋，回傳雲端版本給玩家
    var q = typeof svFast === 'function' ? svFast(b, false) : null; if (q) return q; // Firestore 為主：快速存檔（排行榜、稱號、備份之後再做）
    var u = auth(b);
    return withLock(function () {
      if (b.wallet) walletPush(u, b.wallet, b.at, b.log); // 登出時錢包和存檔一起送，不用跑兩趟
      var cur = loadSave(b.username), base = b.rev == null || b.rev === '' ? cur.rev : +b.rev;
      if (cur.rev > base) return { success: true, conflict: true, rev: cur.rev, sq: cur.sq || 0, data: cur.data };
      var data = {}; Object.keys(b.data || {}).forEach(function (k) { if (ownKey(k, b.username)) data[k] = String(b.data[k]); });
      var stop = typeof svGuard === 'function' ? svGuard(u, b, cur, data) : null; if (stop) return stop;
      return saveCommit(u, b, cur, data);
    });
  },
  uploadPatch: function (b) { // 第三階段：只上傳有變動的欄位。合併後要和玩家手上的整份資料一模一樣（雜湊碼相同）才存，不一樣就請玩家改傳整份
    var q = typeof svFast === 'function' ? svFast(b, true) : null; if (q) return q;
    var u = auth(b);
    return withLock(function () {
      if (b.wallet) walletPush(u, b.wallet, b.at, b.log);
      var cur = loadSave(b.username), base = b.rev == null || b.rev === '' ? cur.rev : +b.rev;
      if (cur.rev > base) return { success: true, conflict: true, rev: cur.rev, sq: cur.sq || 0, data: cur.data };
      var stop = typeof svGuard === 'function' ? svGuard(u, b, cur, null) : null; if (stop) return stop; // 別台裝置存過：先合併，不覆蓋
      var data = {}, set = b.set && typeof b.set === 'object' ? b.set : {};
      Object.keys(cur.data).forEach(function (k) { data[k] = String(cur.data[k]); });
      Object.keys(set).forEach(function (k) { if (ownKey(k, b.username)) data[k] = String(set[k]); });
      [].concat(b.del || []).forEach(function (k) { if (ownKey(k, b.username)) delete data[String(k)]; });
      if (saveHash(data) !== String(b.h || '')) return { success: true, full: true };
      stop = typeof svGuard === 'function' ? svGuard(u, b, cur, data) : null; if (stop) return stop;
      return saveCommit(u, b, cur, data);
    });
  },
  download: function (b) { // h：玩家瀏覽器記住的雲端存檔雜湊碼；一樣就不用再傳整份
    auth(b); var sv = loadSave(b.username);
    if (b.h && saveHash(sv.data) === String(b.h)) return { success: true, same: true, rev: sv.rev, sq: sv.sq || 0 };
    return { success: true, data: sv.data, rev: sv.rev, sq: sv.sq || 0 };
  },
  syncCheck: function (b) { // 玩家定時檢查：老師有沒有改過存檔或錢包
    var u = auth(b); try { if (typeof svLateDo === 'function' && u.sid) svLateDo(u.sid); } catch (e) { } // 快速存檔留下的排行榜、稱號、錢包：趁這個不擋玩家的時候補做
    try { if (typeof dsLateSync === 'function') dsLateSync(u.name); } catch (e) { } // 購買、召喚留下的雲端硬碟副本
    var w = getWallet(u.name), v = sheet('user').getRange(u.row, 11).getValue(), st = readSettings();
    var tt = ttFlag(u.name); var soc = null, mkt = null, bc = null, me = null; if (!PERMS[u.role]) { try { socSeen(u.name); soc = socBadge(u.name); } catch (e) { } try { mkt = mktBadge(u.name); } catch (e) { } }
    try { if (PERMS[u.role] && b.game) me = gmBeat(u); bc = bcSync(u, b); } catch (e) { } // GM 降臨、世界廣播
    var mailN = null; try { var mc = txCache(), mk = 'mailn_' + u.name, mv = mc && mc.get(mk); if (mv === null || mv === undefined) { mailN = liveMails(u.name).length; if (mc) mc.put(mk, String(mailN), 180); } else mailN = +mv; } catch (e) { } // 信箱紅點：3 分鐘快取，不用每次掃三張表
    var tk = null; try { tk = tkBadge(u); } catch (e) { } // GM 聯絡中心：玩家看未讀回覆、GM 看待處理數量
    return { success: true, rev: +v || 0, wallet: w ? w.wallet : null, walletAt: w ? w.at : 0, cfgVer: cfgVer(), tt: tt, maint: st.maint && !PERMS[u.role] ? st.msg : '', soc: soc, mkt: mkt,
      bc: bc ? bc.bc : null, bcAt: bc ? bc.bcAt : 0, gms: bc ? bc.gms : null, gmMe: me ? { st: me.st, disp: me.disp } : null, mail: mailN, tk: tk };
  },
  inbox: function (b) {
    auth(b);
    var ch = []; try { ch = bcChannel(b.username); } catch (e) { }
    var u0 = findUser(b.username), myc = u0 && PERMS[u0.role] ? null : socClass(b.username);
    return { success: true, mails: liveMails(b.username), news: readNews().filter(function (n) { return inRange(n) && (myc === null || newsFor(n, myc)); }), got: Object.keys(gotSet(b.username)), bc: ch };
  },
  newsIn: function (b) { // 信箱即時層模式：只給公告＋系統通知（信件本體走 Firebase mail/，不用再掃三張表）
    auth(b);
    var ch = []; try { ch = bcChannel(b.username); } catch (e) { }
    var u0 = findUser(b.username), myc = u0 && PERMS[u0.role] ? null : socClass(b.username);
    return { success: true, news: readNews().filter(function (n) { return inRange(n) && (myc === null || newsFor(n, myc)); }), bc: ch };
  },
  mailSync: function (b) { // 信箱即時層：自己的信箱節點還沒建時叫一次，補建後 Firebase 監聽就會收到
    var u = auth(b); if (PERMS[u.role]) return { success: true };
    if (!socReady()) throw new Error('即時層還沒有設定完成');
    mailFbOne(u.name);
    return { success: true };
  },
  saveSync: function (b) { // 存檔 Firestore 鏡像：自己的鏡像還沒建時叫一次，補建後下次就能直接讀
    var u = auth(b); if (PERMS[u.role]) return { success: true };
    return { success: true, ok: fsSaveOne(u.name) };
  },
  /* ----- 星語稱號殿堂 ----- */
  titleInfo: function (b) { var u = auth(b); return withLock(function () { return ttInfo(u); }); },
  titleSeen: function (b) { // 看過取得通知
    var u = auth(b);
    return withLock(function () {
      var ids = [].concat(b.ids || []).map(String).slice(0, 100), sh = sheet('pt');
      ttRowsOf(u.name).forEach(function (r) { if (ids.indexOf(r.id) >= 0 && !r.seen) sh.getRange(r.row, TC.seen + 1).setValue(true); });
      return { success: true };
    });
  },
  titleEquip: function (b) { // 佩戴／取消佩戴／要不要讓其他玩家看到（只能戴自己擁有、還在有效期間的稱號）
    var u = auth(b);
    return withLock(function () {
      var id = String(b.id || ''), show = b.show !== false;
      if (id && !ttRowsOf(u.name).some(function (r) { return r.id === id && r.st === '有效'; })) throw new Error('你還沒有這個稱號（或已經到期）');
      ttEqSet(u.name, id, show); ttRankSync(u.name);
      return { success: true, eq: id, show: show };
    });
  },
  adminTitles: function (b) { // GM：稱號設定、持有人數、最近的發放紀錄、玩家與班級清單
    var g = gm(b, ['players', 'content']), S = scopeCtx(g);
    var cnt = {}; rows('pt').forEach(function (r) { if (String(r[TC.st]) === '有效' && (!S || S.has(r[0]))) cnt[String(r[TC.id])] = (cnt[String(r[TC.id])] || 0) + 1; });
    var log = rows('tlog').filter(function (r) { return !S || S.has(r[1]) || String(r[7]) === g.name; }).slice(-200).reverse().map(function (r) { return { at: iso(r[0]), name: String(r[1]), id: String(r[2]), t: String(r[3]), act: String(r[4]), src: String(r[5]), why: String(r[6]), by: String(r[7]) }; });
    var cls = {}; rankRead().forEach(function (o) { cls[o.name] = o.cls; });
    var players = rows('user').filter(function (r) { return r[0] && !PERMS[String(r[4] || 'player')] && (!S || S.has(r[0])); }).map(function (r) { return { name: String(r[0]), cls: cls[String(r[0])] || '' }; });
    return { success: true, custom: ttCustom(), counts: cnt, log: log, players: players };
  },
  adminTitleSave: function (b) { // GM：新增或修改稱號（遊戲內建的也可以改名稱、條件、外觀，或停用）
    var g = gm(b, 'content');
    return withLock(function () {
      var c = ttCleanDef(b.def); if (!c) throw new Error('稱號需要名稱');
      var id = String(b.id || '').trim(); if (id && !/^[a-z0-9_]{2,30}$/i.test(id)) throw new Error('稱號 id 不正確');
      if (!id) id = 'c_' + Date.now().toString(36);
      var defs = ttDefs(); if (Object.keys(defs).some(function (k) { return k !== id && defs[k].name === c.name && defs[k].on !== false; })) throw new Error('已經有同名的稱號「' + c.name + '」');
      var sh = sheet('tdef'), v = sh.getDataRange().getValues(), row = [id, JSON.stringify(c), new Date(), g.name], at = 0;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) at = i + 1;
      var before = at ? parse(String(v[at - 1][1])) : (defs[id] || '');
      if (at) sh.getRange(at, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
      var cc = txCache(); if (cc) try { cc.remove('tt_custom'); } catch (e) { }
      ttLog('—', id, c.name, before ? '修改稱號' : '新增稱號', 'GM', b.reason, g.name);
      gmLog(g, before ? '修改稱號' : '新增稱號', c.name, b.reason || '', before || '', c);
      return { success: true, id: id, custom: ttCustom() };
    });
  },
  adminTitleGrant: function (b) { // GM：指定玩家／班級／全部玩家發放；可預約時間、指定期限
    var g = gm(b, ['players', 'content']);
    return withLock(function () {
      var defs = ttDefs(), id = String(b.id || ''); if (!defs[id]) throw new Error('找不到這個稱號');
      var why = cleanTxt(b.reason, 100).trim(); if (!why) throw new Error('請填寫發放原因');
      var all = rows('user').filter(function (r) { return r[0] && !PERMS[String(r[4] || 'player')]; }).map(function (r) { return String(r[0]); }), to;
      if (b.to === '*') to = all;
      else if (b.cls) { var cs = [].concat(b.cls); to = rankRead().filter(function (o) { return cs.indexOf(o.cls) >= 0; }).map(function (o) { return o.name; }); }
      else to = [].concat(b.to || []).map(function (n) { return String(n).trim(); }).filter(function (n) { return all.indexOf(n) >= 0; });
      var S = scopeCtx(g); if (S) { // 教師：只發給自己班上的學生（「全部玩家」＝自己班上的全部學生）
        if (b.cls && [].concat(b.cls).some(function (c) { return S.cls.indexOf(String(c)) < 0; })) throw new Error('只能發給你負責的班級');
        if (b.to !== '*' && !b.cls && to.some(function (n) { return !S.has(n); })) throw new Error('只能發給你負責班級的學生');
        to = to.filter(S.has);
      }
      if (!to.length) throw new Error('沒有符合的玩家');
      if (to.length > 500) throw new Error('一次最多發給 500 位玩家');
      var at = b.at ? ttTime(b.at) : 0; if (b.at && !at) throw new Error('預約時間不正確');
      var exp = b.exp === undefined || b.exp === null || b.exp === '' ? undefined : ttExpAt(b.exp, at || Date.now()), n = 0;
      to.forEach(function (name) { if (ttGive(name, id, 'GM發放', { defs: defs, at: at || 0, exp: exp, why: why, by: g.name })) n++; });
      gmLog(g, at > Date.now() ? '預約發放稱號' : '發放稱號', defs[id].name, why, '', { 對象: b.to === '*' ? '全部玩家' : b.cls ? '班級：' + [].concat(b.cls).join('、') : to.join('、'), 人數: to.length, 預約: at ? iso(new Date(at)) : '' });
      return { success: true, n: n, skip: to.length - n, sched: at > Date.now() };
    });
  },
  adminTitleRevoke: function (b) { // GM：回收稱號（錯誤發放等）；佩戴中的一併取消；紀錄保留
    var g = gm(b, ['players', 'content']);
    return withLock(function () {
      var name = String(b.name || ''), id = String(b.id || ''), why = cleanTxt(b.reason, 100).trim();
      if (!why) throw new Error('請填寫回收原因');
      needIn(scopeCtx(g), name);
      var r = ttRowsOf(name).filter(function (x) { return x.id === id && (x.st === '有效' || x.st === '預約'); })[0]; if (!r) throw new Error('這位玩家沒有這個稱號');
      sheet('pt').getRange(r.row, TC.st + 1, 1, 4).setValues([['回收', true, why, g.name]]);
      var e = ttEq(name); if (e && e.id === id) ttEqSet(name, '', e.show);
      ttOwnCache(name, null); ttRankSync(name);
      var t = (ttDefs()[id] || {}).name || id; ttLog(name, id, t, '回收', 'GM', why, g.name); gmLog(g, '回收稱號', name, why, t, '');
      return { success: true };
    });
  },
  adminTitleHolders: function (b) { // GM：某個稱號的持有人
    var S = scopeCtx(gm(b, ['players', 'content'])), id = String(b.id || '');
    return { success: true, list: rows('pt').filter(function (r) { return String(r[TC.id]) === id && (!S || S.has(r[0])); }).map(function (r) { return { name: String(r[0]), at: iso(r[TC.at]), exp: r[TC.exp] ? iso(r[TC.exp]) : '', src: String(r[TC.src]), st: String(r[TC.st]) }; }) };
  },
  /* ----- 星座試煉塔：通關進度與首通獎勵都由雲端驗證、發放、記錄（同一層首通獎勵只發一次） ----- */
  dailyInfo: function (b) { // 我的學習：今天（台灣時間）已經領過哪些每日學習獎勵
    var u = auth(b), day = ldDay(), r = ldRow(u.name, day);
    return { success: true, day: day, claimed: r ? r.claimed : [], rw: LD_RW };
  },
  dailyClaim: function (b) { // 我的學習：領取每日學習計畫獎勵。每天每項只能領一次；寶箱要先領完 5 項。金額由雲端決定
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var day = ldDay(), k = String(b.item || '');
      if (b.day && String(b.day) !== day) throw new Error('日期已經換了，請重新整理頁面');
      if (!LD_RW[k]) throw new Error('沒有這個任務');
      var r = ldRow(u.name, day), got = r ? r.claimed.slice() : [], w = getWallet(u.name), wl = walletOf(w);
      if (got.indexOf(k) >= 0) return { success: true, already: true, item: k, claimed: got, wallet: wl, at: w ? w.at : 0 };
      if (k === 'chest' && LD_ITEMS.some(function (x) { return got.indexOf(x) < 0; })) throw new Error('先完成並領取 5 項任務獎勵，才能打開寶箱');
      var rw = LD_RW[k], tb = PERMS[u.role] ? 0 : ttBonus(u.name, k === 'word' ? ['dailyCoin', 'lcoin', 'wordCoin'] : ['dailyCoin', 'lcoin']);
      if (tb) rw = [Math.round(rw[0] * (1 + tb)), rw[1]]; // 稱號：每日學習任務／學習金幣（只加金幣）
      wl.starCoin += rw[0]; wl.starGem += rw[1];
      var at = Math.max(Date.now(), w ? w.at + 1 : 0);
      putWallet(u.name, wl, at, w, '每日學習計畫', b.txid, k === 'chest' ? '今日學習寶箱' : LD_NAME[k]);
      got.push(k);
      var coin = (r ? r.coin : 0) + rw[0], gem = (r ? r.gem : 0) + rw[1], row = [u.name, "'" + day, got.join(','), coin, gem, new Date()]; // 日期存成文字，避免試算表時區把日期換掉
      if (r) sheet('ld').getRange(r.row, 1, 1, row.length).setValues([row]); else sheet('ld').appendRow(row);
      var res = { success: true, item: k, rw: rw, claimed: got, wallet: wl, at: at };
      txAdd(u.name, 'daily', (k === 'chest' ? '今日學習寶箱' : LD_NAME[k]) + ' ' + day, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  readClaim: function (b) { // 閱讀探索：完成一篇。第一次完成發首通獎勵、第一次三星發三星獎勵（各一次）；雲端用自己的答案表核對選擇題
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var id = rdId(b.id != null ? b.id : b.unit), inf = rdInfoOf(id, u.name, u.role), key = inf.key, a = b.ans, star = Math.max(1, Math.min(3, Math.floor(+b.star) || 1));
      if (!key) throw new Error('沒有這一篇');
      if (!Array.isArray(a) || a.length !== key.length || a.some(function (x, i) { return 'ABCD'.charAt(+x) !== key.charAt(i); })) throw new Error('閱讀測驗的答案不對，請重新完成這一篇');
      var r = rdRow(u.name, id), first = !r, three = star === 3 && !(r && r.p3), w = getWallet(u.name), wl = walletOf(w), now = new Date();
      if (!first && !three) {
        if (star > r.s) sheet('rd').getRange(r.row, 5, 1, 3).setValues([[star, r.p3 || '', now]]);
        return { success: true, already: true, id: id, had: { first: true, three: !!r.p3 }, wallet: wl, at: w ? w.at : 0 };
      }
      var coin = (first ? inf.rw.first[0] : 0) + (three ? inf.rw.three[0] : 0), tb = PERMS[u.role] ? 0 : ttBonus(u.name, ['readCoin', 'lcoin']);
      if (tb) coin = Math.round(coin * (1 + tb)); // 稱號：閱讀金幣／學習金幣
      wl.starCoin += coin;
      var at = Math.max(Date.now(), w ? w.at + 1 : 0), what = '閱讀探索 ' + id + (first ? ' 首通' : '') + (three ? ' 三星' : '');
      putWallet(u.name, wl, at, w, '閱讀探索', b.txid, what);
      var row = [u.name, id, r ? r.at : now, (r ? r.coin : 0) + coin, Math.max(star, r ? r.s : 0), three ? now : (r && r.p3) || '', now];
      if (r) sheet('rd').getRange(r.row, 1, 1, row.length).setValues([row]); else sheet('rd').appendRow(row);
      var res = { success: true, id: id, rw: [coin, 0], first: first, three: three, wallet: wl, at: at };
      res.titles = rdTitles(u);
      txAdd(u.name, 'read', what, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  readInfo: function (b) { // 閱讀探索：各篇最高星數、三星獎勵、已領的累積星數獎勵（換裝置時對齊）
    var u = auth(b), o = {};
    rdRows(u.name).forEach(function (r) { o[r.id] = { s: r.s, p3: !!r.p3 }; });
    return { success: true, units: o, mile: rows('rdm').filter(function (r) { return String(r[0]) === u.name; }).map(function (r) { return +r[1]; }), stamp: rows('rps').filter(function (r) { return String(r[0]) === u.name; }).map(function (r) { return String(r[1]) + (+r[2]); }) };
  },
  readMile: function (b) { // 閱讀探索：累積閱讀星數獎勵（星數由雲端的閱讀紀錄計算；獎勵寄到信箱，稱號直接發放）
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      var k = Math.floor(+b.k), m = RD_MILE.filter(function (x) { return x[0] === k; })[0]; if (!m) throw new Error('沒有這個獎勵');
      if (rows('rdm').some(function (r) { return String(r[0]) === u.name && +r[1] === k; })) return { success: true, already: true, k: k };
      var tot = rdRows(u.name).reduce(function (n, r) { return n + r.s; }, 0);
      if (tot < k) throw new Error('閱讀星數還不夠（目前 ' + tot + ' 顆）');
      sheet('rdm').appendRow([u.name, k, new Date()]);
      if (m[2].length) mailAdd([uid(), u.name, '📚 閱讀星數獎勵（' + k + ' 顆星）', '親愛的冒險者：\n\n恭喜你在魔法圖書館累積了 ' + k + ' 顆閱讀星星！這是你的獎勵，請收下。', JSON.stringify(cleanRw(m[2])), '', new Date(), '魔法圖書館']);
      var title = m[3] ? ttGive(u.name, m[3], '閱讀星數 ' + k, { why: '閱讀探索累積 ' + k + ' 顆星', by: '系統' }) : false;
      var res = { success: true, k: k, mail: m[2].length > 0, title: !!title };
      txAdd(u.name, 'read', '閱讀星數獎勵 ' + k, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  readArts: function (b) { // 閱讀探索：GM／教師上架的文章（只給看得到的班級）、內建篇章的上架和獎勵設定
    var u = auth(b), cls = socClass(u.name), staff = !!PERMS[u.role], all = rartAll();
    return { success: true, arts: all.filter(function (a) { return rdSee(a, cls, staff); }).map(rdPub), ov: rdOv(all), def: RD_DEF };
  },
  readLog: function (b) { // 讀完一篇：記下分數、時間、答錯的題目（給老師看閱讀統計、確認閱讀任務；不影響獎勵）
    var u = auth(b), id = rdId(b.id), inf = rdInfoOf(id, u.name, u.role);
    var n = rdNum(b.n, [1, 40], 1), ok = rdNum(b.ok, [0, n], 0), wr = [].concat(b.wrong || []).slice(0, 40).map(function (x) { x = x || {}; return { t: rdT(x.t, 8), q: rdT(x.q, 160) }; });
    var sh = sheet('rlog'); if (!sh.getRange(1, 11).getValue()) sh.getRange(1, 11).setValue('題型'); // 舊的分頁補上欄位名稱
    sh.appendRow([new Date(), u.name, id, safe(inf.t), Math.round(ok / n * 100), rdNum(b.star, [1, 3], 1), ok, n, rdNum(b.sec, [0, 7200], 0), JSON.stringify(wr), JSON.stringify(rdTy(b.ty))]);
    return { success: true, titles: rdTitles(u) };
  },
  readQuest: function (b) { // 閱讀闖關：連續閱讀天數、每日閱讀獎勵、本週任務（進度用雲端的閱讀作答紀錄計算）
    var u = auth(b), c = rqCalc(rlogRows(function (n) { return n === u.name; })), P = rqPaid(u.name);
    return { success: true, day: c.day, week: c.week, streak: c.streak, today: c.today, daily: { coin: c.coin, paid: !!P['day|' + c.day] },
      wk: RQ_WK.map(function (q) { return { k: q[0], t: q[1], need: q[2], have: c.have[q[0]], rw: q[3], paid: !!P[q[0] + '|' + c.week] }; }) };
  },
  readQuestClaim: function (b) { // 領每日閱讀／週任務獎勵：雲端重新計算是否完成，每天（每週）只能領一次
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能領閱讀闖關獎勵');
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var k = String(b.k || ''), c = rqCalc(rlogRows(function (n) { return n === u.name; })), P = rqPaid(u.name), rw, per;
      if (k === 'day') { if (!c.today) throw new Error('今天還沒有讀完文章'); per = c.day; rw = [{ k: 'starCoin', n: c.coin }]; }
      else { var q = RQ_WK.filter(function (x) { return x[0] === k; })[0]; if (!q) throw new Error('沒有這個任務'); if (c.have[k] < q[2]) throw new Error('任務還沒完成（' + c.have[k] + ' / ' + q[2] + '）'); per = c.week; rw = q[3]; }
      var w = getWallet(u.name), wl = walletOf(w);
      if (P[k + '|' + per]) return { success: true, already: true, k: k, wallet: wl, at: w ? w.at : 0 };
      rw.forEach(function (r) { wl[r.k] = (wl[r.k] || 0) + r.n; });
      var at = Math.max(Date.now(), w ? w.at + 1 : 0), what = k === 'day' ? '每日閱讀 ' + per + '（連續 ' + c.streak + ' 天）' : '閱讀週任務 ' + k + ' ' + per;
      putWallet(u.name, wl, at, w, '閱讀闖關', b.txid, what);
      sheet('rdq').appendRow([u.name, k, "'" + per, rw.filter(function (r) { return r.k === 'starCoin'; }).reduce(function (t, r) { return t + r.n; }, 0), rw.filter(function (r) { return r.k === 'starGem'; }).reduce(function (t, r) { return t + r.n; }, 0), new Date()]);
      var res = { success: true, k: k, rw: rw, streak: c.streak, wallet: wl, at: at };
      txAdd(u.name, 'read', what, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  readNote: function (b) { // 讀後一句話：讀完文章寫一句英文心得（只有自己和負責的老師看得到）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不用寫讀後心得');
    var id = rdId(b.id), inf = rdInfoOf(id, u.name, u.role), t = rnClean(b.text);
    if (!t) throw new Error('請用英文寫一句話（3～120 個字）');
    var bad = socFilter(t, socCfg()); if (bad) throw new Error(bad.replace('訊息', '心得'));
    return withLock(function () {
      var day = asgDay(), n = 0, dup = false;
      rows('rnote').forEach(function (r) { if (String(r[2]) === u.name && asgDay(dmTime(r[1])) === day) { n++; if (String(r[4]) === id) dup = true; } });
      if (dup) throw new Error('今天已經寫過這篇的心得了');
      if (n >= RN_DAY_MAX) throw new Error('今天寫的心得已經很多了，明天再寫吧！');
      rnHead(); sheet('rnote').appendRow(['N' + uid(), new Date(), u.name, socClass(u.name), id, safe(cleanTxt(b.title, 40) || inf.t), safe(t), false, '', '', '', false, !!b.share, '', '', '']);
      return { success: true };
    });
  },
  readNotes: function (b) { // 我的讀後心得和老師的回饋（只讀自己的）；有新回饋的標成已讀
    var u = auth(b), sh = sheet('rnote'), v = sh.getDataRange().getValues(), out = [], WL = rwlAll();
    for (var i = v.length - 1; i >= 1 && out.length < 30; i--) {
      var r = v[i]; if (String(r[2]) !== u.name) continue;
      var fb = r[7] === true || String(r[7]) === 'TRUE' || !!String(r[8] || ''), fresh = fb && !(r[11] === true || String(r[11]) === 'TRUE');
      out.push({ id: String(r[0]), at: iso(r[1]), title: String(r[5] || ''), text: String(r[6] || ''), like: r[7] === true || String(r[7]) === 'TRUE', cmt: String(r[8] || ''), fresh: fresh, share: rnOn(r[12]), pub: String(r[13] || '') === '上牆', likes: rwlN(WL, String(r[0])) });
      if (fresh) sh.getRange(i + 1, 12).setValue(true);
    }
    return { success: true, list: out };
  },
  adminReadNotes: function (b) { // 讀後心得：教師只看得到自己負責班級學生的心得
    var g = gm(b, 'learn'), st = stuList(tScope(g)), M = {}, out = [], v = rows('rnote'), WL = rwlAll();
    st.forEach(function (x) { M[x.name] = x; });
    for (var i = v.length - 1; i >= 0 && out.length < 300; i--) {
      var r = v[i], s = M[String(r[2])]; if (!s) continue;
      out.push({ id: String(r[0]), at: iso(r[1]), name: s.name, cn: s.cn, cls: s.cls, aid: String(r[4]), title: String(r[5] || ''), text: String(r[6] || ''), like: r[7] === true || String(r[7]) === 'TRUE', cmt: String(r[8] || ''), by: String(r[9] || ''), cat: iso(r[10]), read: r[11] === true || String(r[11]) === 'TRUE', share: rnOn(r[12]), pub: String(r[13] || ''), pby: String(r[14] || ''), likes: rwlN(WL, String(r[0])) });
    }
    return { success: true, list: out };
  },
  adminReadNoteDo: function (b) { // 讀後心得：按讚、寫評語（記錄老師帳號）
    var g = gm(b, 'learn'), id = String(b.id || '');
    return withLock(function () {
      var sh = sheet('rnote'), v = sh.getDataRange().getValues(), at = -1;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) { at = i; break; }
      if (at < 0) throw new Error('找不到這則心得');
      var r = v[at]; stuIn(g, String(r[2])); // 學生要在老師負責的班級
      if (b.pub !== undefined) { // 班級分享牆：學生同意分享的心得，老師核准才上牆；隨時可以下架
        if (b.pub && !rnOn(r[12])) throw new Error('學生沒有同意分享這則心得，不能放上分享牆');
        rnHead(); sh.getRange(at + 1, 14, 1, 3).setValues([[b.pub ? '上牆' : '下架', g.name, new Date()]]);
        gmLog(g, b.pub ? '心得放上分享牆' : '心得從分享牆下架', String(r[2]), '', '', { 篇名: String(r[5] || ''), 心得: String(r[6] || '') });
        return { success: true, pub: b.pub ? '上牆' : '下架' };
      }
      var like = b.like === undefined ? (r[7] === true || String(r[7]) === 'TRUE') : !!b.like, cmt = b.cmt === undefined ? String(r[8] || '') : asgTxt(b.cmt, 150);
      sh.getRange(at + 1, 8, 1, 5).setValues([[like, safe(cmt), g.name, new Date(), false]]);
      gmLog(g, '讀後心得回饋', String(r[2]), '', '', { 篇名: String(r[5] || ''), 讚: like ? '是' : '否', 評語: cmt });
      return { success: true, like: like, cmt: cmt };
    });
  },
  readAloud: function (b) { // 課文朗讀挑戰：讀完文章後逐句跟讀（瀏覽器語音辨識，只回傳辨識的文字，不錄音、不存聲音）；只記完成紀錄，不發金幣
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不用記朗讀紀錄');
    var id = rdId(b.id), inf = rdInfoOf(id, u.name, u.role), n = rdNum(b.n, [1, 80], 0), ok = rdNum(b.ok, [0, n], 0), mid = rdNum(b.mid, [0, n - ok], 0);
    if (!n) throw new Error('朗讀資料不完整');
    if (ok + mid < Math.ceil(n * RA_PASS)) throw new Error('還沒有完成朗讀（要唸好 ' + Math.ceil(n * RA_PASS) + ' 句）');
    return withLock(function () {
      var day = asgDay(), dup = rows('ral').some(function (r) { return String(r[1]) === u.name && rdId(r[2]) === id && asgDay(dmTime(r[0])) === day; });
      if (!dup) sheet('ral').appendRow([new Date(), u.name, id, safe(inf.t), ok, mid, n]);
      return { success: true, already: dup, titles: rdTitles(u) };
    });
  },
  readStamp: function (b) { // 閱讀護照：同一個主題讀完 5 篇集滿一頁，每頁領一次獎勵（寄到信箱）；篇數用雲端的閱讀紀錄計算
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能領閱讀護照獎勵');
    var th = String(b.th || ''), pg = Math.floor(+b.pg), T = RP_TH.filter(function (x) { return x[0] === th; })[0];
    if (!T || !(pg >= 1 && pg <= RP_PG.length)) throw new Error('沒有這一頁護照');
    return withLock(function () {
      if (rows('rps').some(function (r) { return String(r[0]) === u.name && String(r[1]) === th && +r[2] === pg; })) return { success: true, already: true, th: th, pg: pg };
      var have = rpCount(u.name)[th] || 0, need = pg * RP_PER;
      if (have < need) throw new Error('「' + T[2] + '」還差 ' + (need - have) + ' 篇才能集滿第 ' + pg + ' 頁');
      var rw = cleanRw(RP_PG[pg - 1]);
      sheet('rps').appendRow([u.name, th, pg, new Date()]);
      mailAdd([uid(), u.name, '🛂 閱讀護照：' + T[2] + ' 第 ' + pg + ' 頁集滿', '親愛的冒險者：\n\n恭喜你在「' + T[2] + '」主題讀完 ' + need + ' 篇文章，集滿了閱讀護照第 ' + pg + ' 頁！這是你的獎勵。', JSON.stringify(rw), '', new Date(), '魔法圖書館']);
      return { success: true, th: th, pg: pg, rw: rw, titles: rdTitles(u) };
    });
  },
  readCoLike: function (b) { // 班級共讀：讀完共讀文章後投一顆「喜歡」星星（每篇一次；不開放留言）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能投喜歡');
    var cls = socClass(u.name), id = rdId(b.id), now = Date.now();
    return withLock(function () {
      var c = rchAll().filter(function (x) { return x.id === String(b.cid || ''); })[0];
      if (!c || c.st === '已刪除' || !c.ids.length || !cls || c.cls !== cls) throw new Error('找不到這個共讀活動');
      if (now < c.start || now >= c.end + 864e5 * 3) throw new Error('這個共讀活動不在進行中');
      if (c.ids.indexOf(id) < 0) throw new Error('這篇不是共讀文章');
      if (!rdRow(u.name, id)) throw new Error('先讀完這篇文章才能投喜歡');
      var L = rclAll().filter(function (x) { return x.cid === c.id && x.id === id; });
      if (L.some(function (x) { return x.name === u.name; })) return { success: true, already: true, n: L.length };
      sheet('rcl').appendRow([c.id, u.name, id, new Date()]);
      return { success: true, n: L.length + 1 };
    });
  },
  readEvents: function (b) { // 主題閱讀活動：我可以參加的活動和進度（進度用雲端的閱讀作答紀錄計算）
    var u = auth(b); if (PERMS[u.role]) return { success: true, list: [] };
    var cls = socClass(u.name), now = Date.now(), E = revAll().filter(function (e) { return revOpen(e, now) && revSee(e, cls); });
    if (!E.length) return { success: true, list: [] };
    var A = rdThMap(), L = rlogRows(function (n) { return n === u.name; }), C = revcAll(), defs = ttDefs();
    return { success: true, list: E.map(function (e) { var o = revPub(e, revProg(e, L, A, u.name), C.some(function (x) { return x.eid === e.id && x.name === u.name; })); o.ttn = e.tt && defs[e.tt] ? defs[e.tt].name : ''; o.tti = e.tt && defs[e.tt] ? defs[e.tt].icon : ''; return o; }) };
  },
  readEvReward: function (b) { // 主題閱讀活動：讀完指定篇數後領獎（每個活動一次；獎勵寄到信箱，限定稱號由伺服器發放，記錄建立活動的管理員）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能領活動獎勵');
    return withLock(function () {
      var e = revAll().filter(function (x) { return x.id === String(b.id || ''); })[0], now = Date.now(), cls = socClass(u.name);
      if (!e || e.st === '已刪除' || !revSee(e, cls)) throw new Error('找不到這個活動');
      if (now < e.start) throw new Error('活動還沒開始');
      if (now >= e.end + 864e5 * 3) throw new Error('活動已經結束，領獎期限也過了');
      if (revcAll().some(function (x) { return x.eid === e.id && x.name === u.name; })) return { success: true, already: true };
      var n = revProg(e, rlogRows(function (x) { return x === u.name; }), rdThMap(), u.name);
      if (n < e.goal) throw new Error('還差 ' + (e.goal - n) + ' 篇才能完成這個活動');
      var rw = cleanRw(e.rw), defs = ttDefs(), tg = false;
      sheet('revc').appendRow([e.id, u.name, new Date(), n]);
      if (rw.length) mailAdd([uid(), u.name, '🌟 主題閱讀活動完成：' + e.title, '親愛的冒險者：\n\n恭喜你在活動期間讀完 ' + n + ' 篇文章，完成了主題閱讀活動「' + e.title + '」！這是你的獎勵。', JSON.stringify(rw), '', new Date(), '魔法圖書館']);
      if (e.tt && defs[e.tt] && defs[e.tt].on !== false) tg = ttGive(u.name, e.tt, '閱讀活動', { defs: defs, why: '完成主題閱讀活動「' + e.title + '」', by: e.by });
      return { success: true, rw: rw, tt: tg ? defs[e.tt].name : '', n: n, titles: rdTitles(u) };
    });
  },
  readReview: function (b) { // 智慧複習：記錄今天複習了幾題、第一次就答對幾題（只記錄，不發獎勵）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不用記複習紀錄');
    var n = rdNum(b.n, [0, 200], 0), ok = rdNum(b.ok, [0, n], 0); if (!n) throw new Error('複習資料不完整');
    return withLock(function () {
      var day = asgDay(), sh = sheet('rrv'), v = sh.getDataRange().getValues();
      for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === u.name && rrvDay(v[i][1]) === day) { sh.getRange(i + 1, 3, 1, 3).setValues([[Math.max(n, +v[i][2] || 0), Math.max(ok, +v[i][3] || 0), new Date()]]); return { success: true, titles: rdTitles(u) }; }
      sh.appendRow([u.name, "'" + day, n, ok, new Date()]);
      return { success: true, titles: rdTitles(u) };
    });
  },
  readWallLike: function (b) { // 班級分享牆：對同學的心得按一次「喜歡」（不能留言，也不能按自己的）
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能按喜歡');
    var cls = socClass(u.name), id = String(b.id || '');
    return withLock(function () {
      var r = rows('rnote').filter(function (x) { return String(x[0]) === id; })[0];
      if (!r || String(r[13] || '') !== '上牆' || !cls || socClass(String(r[2])) !== cls) throw new Error('找不到這則心得');
      if (String(r[2]) === u.name) throw new Error('不能幫自己的心得按喜歡');
      var WL = rwlAll(), n = rwlN(WL, id);
      if (WL.some(function (x) { return x.nid === id && x.name === u.name; })) return { success: true, already: true, n: n };
      sheet('rwl').appendRow([id, u.name, new Date()]);
      return { success: true, n: n + 1 };
    });
  },
  readClass: function (b) { // 班級閱讀：本週同班同學的閱讀排行（只顯示角色名稱）和進行中的班級挑戰
    var u = auth(b), cls = socClass(u.name);
    if (!cls) return { success: true, cls: '', rank: [], ch: [] };
    var st = stuList([cls]), M = {}, wk = rdWeek(), now = Date.now();
    st.forEach(function (x) { M[x.name] = { cn: x.cn || '同學', ids: {}, me: x.name === u.name }; });
    var L = rlogRows(function (n) { return !!M[n]; });
    L.forEach(function (x) { if (x.at >= wk) { var o = M[x.name].ids; o[x.id] = Math.max(o[x.id] || 0, x.s); } });
    var rank = Object.keys(M).map(function (n) { var o = M[n], k = Object.keys(o.ids); return { cn: o.cn, n: k.length, s: k.reduce(function (t, id) { return t + o.ids[id]; }, 0), me: o.me }; })
      .filter(function (x) { return x.n || x.me; }).sort(function (p, q) { return q.s - p.s || q.n - p.n; });
    var LK = rclAll(), ch = rchAll().filter(function (c) { return c.cls === cls && c.st !== '已刪除' && now >= c.start && now < c.end + 864e5 * 3; }).map(function (c) { var p = rchProg(c, L, M), o = rchPub(c, p, u.name); return c.ids.length ? rcoPut(o, rcoInfo(c, LK, L, u.name)) : o; });
    var WL = rwlAll(), wall = [];
    rows('rnote').forEach(function (r) { var n = String(r[2]), id = String(r[0]); if (String(r[13] || '') !== '上牆' || !M[n]) return; wall.push({ id: id, cn: M[n].cn, title: String(r[5] || ''), text: String(r[6] || ''), like: rwlN(WL, id), my: WL.some(function (x) { return x.nid === id && x.name === u.name; }), me: n === u.name, at: iso(r[15] || r[1]) }); }); // 只顯示角色名稱
    return { success: true, cls: cls, week: asgDay(wk), rank: rank.slice(0, 30), ch: ch, wall: wall.slice(-40).reverse() };
  },
  /* ----- 班級閱讀挑戰（教師後台）：教師只能為自己負責的班級建立、發放 ----- */
  adminReadCh: function (b) {
    var g = gm(b, 'learn'), sc = tScope(g), list = rchAll().filter(function (c) { return c.st !== '已刪除' && inScope(sc, c.cls); });
    var cls = {}; list.forEach(function (c) { cls[c.cls] = 1; });
    var st = stuList(Object.keys(cls)), M = {}; st.forEach(function (x) { M[x.name] = { cn: x.cn, cls: x.cls }; });
    var L = rlogRows(function (n) { return !!M[n]; }), LK = rclAll();
    return { success: true, my: { all: sc === null, classes: sc === null ? clsNames() : sc }, list: list.map(function (c) { var p = rchProg(c, L, M); var o = rchPub(c, p, ''); if (c.ids.length) rcoPut(o, rcoInfo(c, LK, L.filter(function (x) { return M[x.name].cls === c.cls; }), '')); o.by = c.by; o.paidAt = c.paidAt; o.paidN = c.paidN; o.mine = sc === null || c.by === g.name; o.n = st.filter(function (x) { return x.cls === c.cls; }).length; return o; }) };
  },
  adminReadChSave: function (b) {
    var g = gm(b, 'learn');
    return withLock(function () {
      var c = rchClean(b.c), sc = tScope(g), now = new Date(), o = null;
      if (sc !== null && sc.indexOf(c.cls) < 0) throw new Error('「' + c.cls + '」不是你負責的班級');
      c.ids.forEach(function (x) { if (!rdCoOk(x, c.cls)) throw new Error('共讀文章「' + x + '」不能用（已經下架，或「' + c.cls + '」看不到這篇）'); });
      var shc = sheet('rch'); if (!shc.getRange(1, 13).getValue()) shc.getRange(1, 13).setValue('共讀篇章'); // 舊的分頁補上欄位名稱
      if (b.id) { o = rchAll().filter(function (x) { return x.id === String(b.id); })[0]; if (!o || o.st === '已刪除') throw new Error('找不到這個挑戰'); if (o.st === '已發放') throw new Error('已經發放獎勵的挑戰不能修改'); if (sc !== null && o.by !== g.name) throw new Error('只能修改自己建立的挑戰'); }
      var id = o ? o.id : 'C' + uid().replace(/-/g, ''), row = [id, c.cls, safe(c.title), c.goal, new Date(c.start), new Date(c.end), JSON.stringify(c.rw), '進行中', o ? o.by : g.name, o ? o.at : now, '', '', JSON.stringify(c.ids)];
      if (o) sheet('rch').getRange(o.row, 1, 1, row.length).setValues([row]); else sheet('rch').appendRow(row);
      gmLog(g, (o ? '修改' : '新增') + (c.ids.length ? '班級共讀' : '班級閱讀挑戰'), c.cls + '：' + c.title, b.reason || '', '', { 目標篇數: c.goal, 期間: asgDay(c.start) + '～' + asgDay(c.end), 獎勵: c.rw, 共讀篇章: c.ids.join('、') });
      return { success: true, id: id };
    });
  },
  adminReadChDel: function (b) {
    var g = gm(b, 'learn');
    return withLock(function () {
      var o = rchAll().filter(function (x) { return x.id === String(b.id || ''); })[0], sc = tScope(g);
      if (!o || o.st === '已刪除' || !inScope(sc, o.cls)) throw new Error('找不到這個挑戰');
      if (sc !== null && o.by !== g.name) throw new Error('只能刪除自己建立的挑戰');
      sheet('rch').getRange(o.row, 8).setValue('已刪除'); gmLog(g, '刪除班級閱讀挑戰', o.cls + '：' + o.title, b.reason || '', { 狀態: o.st }, '');
      return { success: true };
    });
  },
  adminReadChPay: function (b) { // 全班達成目標：獎勵寄到有參加（挑戰期間讀完至少 1 篇）的學生信箱，只發一次
    var g = gm(b, 'learn');
    return withLock(function () {
      var o = rchAll().filter(function (x) { return x.id === String(b.id || ''); })[0], sc = tScope(g);
      if (!o || o.st === '已刪除' || !inScope(sc, o.cls)) throw new Error('找不到這個挑戰');
      if (o.st === '已發放') throw new Error('這個挑戰的獎勵已經發過了');
      var st = stuList([o.cls]), M = {}; st.forEach(function (x) { M[x.name] = { cn: x.cn, cls: x.cls }; });
      var p = rchProg(o, rlogRows(function (n) { return !!M[n]; }), M);
      if (p.n < o.goal) throw new Error('全班還沒達成目標（' + p.n + ' / ' + o.goal + ' 篇）');
      var rw = cleanRw(o.rw), now = new Date();
      var co = o.ids.length > 0;
      if (rw.length) p.who.forEach(function (n) { mailAdd([uid(), n, (co ? '📖 班級共讀達成：' : '🏆 班級閱讀挑戰達成：') + o.title, '恭喜！' + o.cls + '一起完成了' + (co ? '共讀活動' : '閱讀挑戰') + '「' + o.title + '」（' + o.goal + ' 篇）。謝謝你的參與，這是你的獎勵。', JSON.stringify(rw), '', now, co ? '班級共讀' : '班級閱讀挑戰']); });
      sheet('rch').getRange(o.row, 8).setValue('已發放'); sheet('rch').getRange(o.row, 11, 1, 2).setValues([[now, p.who.length]]);
      gmLog(g, '發放班級閱讀挑戰獎勵', o.cls + '：' + o.title, b.reason || '', '', { 學生: p.who.join('、'), 獎勵: rw });
      return { success: true, n: p.who.length };
    });
  },
  /* ----- 主題閱讀活動（GM／教師後台）：教師只能為自己負責的班級辦活動；限定稱號只有超級GM 能設定 ----- */
  adminReadEv: function (b) {
    var g = gm(b, 'learn'), sc = tScope(g), defs = ttDefs();
    var list = revAll().filter(function (e) { return e.st !== '已刪除' && (sc === null || e.by === g.name || !e.cls.length || e.cls.some(function (c) { return sc.indexOf(c) >= 0; })); });
    var st = stuList(sc), M = {}, LN = {}, A = rdThMap(), C = revcAll();
    st.forEach(function (x) { M[x.name] = x; LN[x.name] = []; });
    rlogRows(function (n) { return !!M[n]; }).forEach(function (x) { LN[x.name].push(x); });
    return { success: true, my: { role: g.role, all: sc === null, classes: sc === null ? clsNames() : sc },
      tts: sc === null ? Object.keys(defs).filter(function (k) { var d = defs[k]; return d.on !== false && d.cat === 'event' && d.cond && d.cond[0] === 'gm'; }).map(function (k) { return { id: k, name: defs[k].name, icon: defs[k].icon }; }) : [],
      list: list.map(function (e) {
        var who = st.filter(function (x) { return revSee(e, x.cls); }), done = 0;
        who.forEach(function (x) { if (revProg(e, LN[x.name], A, x.name) >= e.goal) done++; });
        var o = revPub(e, 0, false); o.cls = e.cls; o.by = e.by; o.mine = sc === null || e.by === g.name; o.stu = who.length; o.done = done; o.got = C.filter(function (x) { return x.eid === e.id && !!M[x.name]; }).length; o.ttn = e.tt && defs[e.tt] ? defs[e.tt].name : ''; return o;
      }) };
  },
  adminReadEvSave: function (b) { // 新增／修改／刪除主題閱讀活動（記錄管理員帳號）
    var g = gm(b, 'learn');
    return withLock(function () {
      var sc = tScope(g), o = null, now = new Date(), defs = ttDefs();
      if (b.id) { o = revAll().filter(function (x) { return x.id === String(b.id); })[0]; if (!o || o.st === '已刪除') throw new Error('找不到這個活動'); if (sc !== null && o.by !== g.name) throw new Error('只能修改自己建立的活動'); }
      if (b.del) { if (!o) throw new Error('找不到這個活動'); sheet('rev').getRange(o.row, 10).setValue('已刪除'); gmLog(g, '刪除主題閱讀活動', o.title, b.reason || '', '', ''); return { success: true }; }
      var e = revClean(b.e);
      if (sc !== null) { if (!e.cls.length) throw new Error('請選擇班級（教師只能為自己負責的班級辦活動）'); e.cls.forEach(function (c) { if (sc.indexOf(c) < 0) throw new Error('「' + c + '」不是你負責的班級'); }); }
      if (e.tt) { superOnly(g, '活動限定稱號'); var d = defs[e.tt]; if (!d || d.on === false || d.cat !== 'event' || !d.cond || d.cond[0] !== 'gm') throw new Error('這個稱號不能當活動獎勵（只能用「活動」類、由 GM 發放的稱號）'); }
      var id = o ? o.id : 'E' + uid().replace(/-/g, ''), row = [id, safe(e.title), e.th, e.goal, new Date(e.start), new Date(e.end), JSON.stringify(e.cls), JSON.stringify(e.rw), e.tt, '進行中', o ? o.by : g.name, o ? o.at : now];
      if (o) sheet('rev').getRange(o.row, 1, 1, row.length).setValues([row]); else sheet('rev').appendRow(row);
      gmLog(g, (o ? '修改' : '新增') + '主題閱讀活動', e.title, b.reason || '', '', { 主題: e.th || '全部主題', 目標篇數: e.goal, 期間: asgDay(e.start) + '～' + asgDay(e.end), 班級: e.cls.length ? e.cls.join('、') : '全部班級', 獎勵: e.rw, 稱號: e.tt ? defs[e.tt].name : '' });
      return { success: true, id: id };
    });
  },
  /* ----- 閱讀管理（GM／教師後台）：教師新增的文章只發給自己負責的班級；內建 40 課的設定只有超級GM 能改 ----- */
  adminReadList: function (b) {
    var g = gm(b, ['learn', 'content']), sc = tScope(g), all = rartAll();
    var arts = all.filter(function (a) { return !rdBuiltin(a.id) && a.st !== '已刪除' && (sc === null || a.by === g.name || !a.cls.length || a.cls.some(function (c) { return sc.indexOf(c) >= 0; })); });
    return { success: true, arts: arts.map(function (a) { var p = rdPub(a); p.on = a.on; p.cls = a.cls; p.by = a.by; p.up = a.up; p.upBy = a.upBy; p.mine = sc === null || a.by === g.name; return p; }),
      ov: rdOv(all), def: RD_DEF, my: { role: g.role, all: sc === null, classes: sc === null ? clsNames() : sc } };
  },
  adminReadSave: function (b) { // 新增／修改文章，或修改內建篇章的上架、獎勵、適用年級
    var g = gm(b, ['learn', 'content']), id = String(b.id || '');
    return withLock(function () {
      var now = new Date(), sc = tScope(g), o = null, row;
      if (rdBuiltin(id)) {
        superOnly(g, '內建閱讀篇章');
        var c = rdClean(b.a, true, false), r = rartGet(id), st = b.a && b.a.on === false ? '下架' : '上架';
        row = [id, 'Unit ' + id.slice(1), 1, st, JSON.stringify(c), '', r ? r.by : g.name, now, g.name];
        if (r) sheet('rart').getRange(r.row, 1, 1, row.length).setValues([row]); else sheet('rart').appendRow(row);
        gmLog(g, '修改內建閱讀篇章', 'Unit ' + id.slice(1), b.reason || '', r ? { 上架: r.st, 獎勵: r.rw, 年級: r.gr } : '', { 上架: st, 獎勵: c.rw, 年級: c.gr });
        return { success: true, id: id };
      }
      var a = rdClean(b.a, false, false), cls = rdCls((b.a || {}).cls), on = !(b.a && b.a.on === false), st2 = on ? '上架' : '下架';
      if (sc !== null) {
        if (!sc.length) throw new Error('你還沒有負責的班級，請超級GM 在「班級學習管理 → 教師班級」設定');
        cls.forEach(function (x) { if (sc.indexOf(x) < 0) throw new Error('「' + x + '」不是你負責的班級'); });
        if (!cls.length) cls = sc.slice(); // 教師的文章：只發給自己負責的班級
      }
      if (id) {
        o = rartGet(id); if (!o || o.st === '已刪除') throw new Error('找不到這篇文章');
        if (sc !== null && o.by !== g.name) throw new Error('只能修改自己新增的文章');
      } else id = 'r' + uid().replace(/-/g, '');
      var js = JSON.stringify(a); if (js.length > 48000) throw new Error('文章太長了，請縮短內容');
      row = [id, safe(a.zt), a.lv, st2, js, cls.join(','), o ? o.by : g.name, now, g.name];
      if (o) sheet('rart').getRange(o.row, 1, 1, row.length).setValues([row]); else sheet('rart').appendRow(row);
      gmLog(g, o ? '修改閱讀文章' : '新增閱讀文章', a.zt + '（' + id + '）', b.reason || '', o ? { 上架: o.st, 難度: o.lv, 對象: o.cls.join('、') } : '', { 上架: st2, 難度: a.lv, 年級: a.gr, 句數: a.tr.length, 題數: a.q.length, 對象: cls.join('、') || '全部學生', 獎勵: a.rw });
      return { success: true, id: id };
    });
  },
  adminReadDel: function (b) {
    var g = gm(b, ['learn', 'content']);
    return withLock(function () {
      var o = rartGet(b.id); if (!o || o.st === '已刪除' || rdBuiltin(o.id)) throw new Error('找不到這篇文章');
      if (tScope(g) !== null && o.by !== g.name) throw new Error('只能刪除自己新增的文章');
      sheet('rart').getRange(o.row, 4).setValue('已刪除'); sheet('rart').getRange(o.row, 8, 1, 2).setValues([[new Date(), g.name]]);
      gmLog(g, '刪除閱讀文章', o.zt + '（' + o.id + '）', b.reason || '', { 上架: o.st }, '');
      return { success: true };
    });
  },
  adminReadCover: function (b) { // 文章封面（遊戲端先縮成 480×320 以內再上傳）
    var g = gm(b, ['learn', 'content']), ext = IMG_MIME[b.mime], data = String(b.data || ''), bytes, warn = '';
    if (!ext || !/^image\/(png|jpeg|webp)$/.test(b.mime)) throw new Error('封面只能用 PNG、JPG、WebP 圖片');
    if (!data || data.length > 1400000) throw new Error('封面圖片太大了（最多 1MB）');
    try { bytes = Utilities.base64Decode(data); } catch (e) { throw new Error('圖片資料錯誤'); }
    var name = '閱讀封面_' + cleanTxt(b.name || 'cover', 40).replace(/[\\/:*?"|]/g, '_').replace(/\.[a-z0-9]+$/i, '') + '.' + ext;
    var f = imgFolder().createFile(Utilities.newBlob(bytes, b.mime, name));
    try { f.setDescription(g.name); } catch (e) { }
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { warn = '雲端硬碟不允許「知道連結的人都能查看」，學生可能看不到封面：請到雲端硬碟把「遊戲設定/圖片」資料夾設成知道連結的人都能查看'; }
    gmLog(g, '上傳閱讀封面', name, '', '', { 檔案: name, 大小: Math.round(bytes.length / 1024) + ' KB' });
    return { success: true, url: imgUrl(f.getId()), warn: warn };
  },
  adminReadStats: function (b) { // 閱讀統計：每位學生的閱讀時間、正確率、錯題（教師只看得到自己負責班級的學生）
    var g = gm(b, 'learn'), sc = tScope(g), st = stuList(sc), M = {}, stars = {};
    st.forEach(function (x) { M[x.name] = 1; });
    rows('rd').forEach(function (r) { var n = String(r[0]); if (M[n]) stars[n] = (stars[n] || 0) + Math.max(1, Math.min(3, +r[4] || 1)); });
    var L = rlogRows(function (n) { return !!M[n]; }).slice(-6000);
    return { success: true, students: st, stars: stars, logs: L, al: ralRows(function (n) { return !!M[n]; }).slice(-6000), rv: rrvRows(function (n) { return !!M[n]; }).slice(-6000), day: asgDay() };
  },
  courseInfo: function (b) { // 我的課程：各單元正式測驗的最高分、評等、已領獎勵的評等（只有雲端改過分的才算）
    var u = auth(b); return { success: true, best: crsBest(u.name), rw: CRS_RW, pass: CRS_PASS, n: CRS_N, min: CRS_MIN };
  },
  quizStart: function (b) { // 開始正式測驗：雲端出題，只送題目和選項（答案留在雲端）
    var u = auth(b), c = txCache(), dk = 'qzn_' + u.name + '_' + ldDay(), used = c ? +c.get(dk) || 0 : 0;
    if (used >= QA_DAY_MAX) throw new Error('今天開始的正式測驗太多次了，明天再來吧！');
    var B = wbBank(), unit = crsUnitOf(B, b.unit); if (!unit) throw new Error('找不到這個單元');
    var qs = crsQuiz(unit, B.list, B.by); if (qs.length < CRS_N) throw new Error('這個單元的單字不夠出題');
    var id = 'q' + uid(), now = new Date(), row = 0;
    withLock(function () { var sh = sheet('qa'); sh.appendRow([id, u.name, unit.id, now, JSON.stringify(qs), '', '', '作答中', '']); row = sh.getLastRow(); });
    if (c) try { c.put(dk, String(used + 1), 90000); c.put('qa_' + id, String(row), 21600); } catch (e) { }
    return { success: true, id: id, unit: unit.id, name: unit.name, min: CRS_MIN, at: now.getTime(),
      qs: qs.map(function (q) { return q.t === 'spell' ? { t: q.t, q: q.q, pat: q.pat } : { t: q.t, q: q.q, o: q.o }; }) };
  },
  quizSubmit: function (b) { // 交卷：雲端改分、記錄最高成績；評等比已經領過的好才補發差額（同一份考卷只改一次）
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var x = qaFind(String(b.id || '')); if (!x || x.name !== u.name || x.unit.indexOf('asg:') === 0) throw new Error('找不到這份考卷，請重新開始測驗');
      if (x.res) { var r0 = parse(x.res); if (r0) { r0.dup = true; delete r0.wallet; return r0; } }
      if (x.st !== '作答中') throw new Error('這份考卷已經失效，請重新開始測驗');
      if (Date.now() - x.at > (CRS_MIN + 3) * 60000) { sheet('qa').getRange(x.row, 6, 1, 3).setValues([[new Date(), '', '逾時']]); throw new Error('作答時間超過 ' + CRS_MIN + ' 分鐘，這份考卷已經失效，請重新開始測驗'); }
      var qs = parse(x.qs) || []; if (!qs.length) throw new Error('考卷資料錯誤，請重新開始測驗');
      var g = crsGrade(qs, [].concat(b.ans || []).slice(0, qs.length)), lp = lpRow(u.name, x.unit), staff = !!PERMS[u.role];
      var pay = staff ? [0, 0] : crsPay(lp ? lp.paid : '', g.grade), paid = pay[0] || pay[1] ? g.grade : (lp ? lp.paid : '');
      if (pay[0]) { var qb = ttBonus(u.name, ['quizCoin', 'lcoin']); if (qb) pay = [Math.round(pay[0] * (1 + qb)), pay[1]]; } // 稱號：正式小測驗金幣（不影響分數與評等）
      var best = lp && lp.grade && lp.score >= g.score ? { score: lp.score, grade: lp.grade } : { score: g.score, grade: g.grade };
      var res = { success: true, id: x.id, unit: x.unit, score: g.score, grade: g.grade, pass: g.pass, ok: g.ok, n: g.n, rv: g.rv, pay: pay, best: best, paid: paid };
      if (pay[0] || pay[1]) {
        var w = getWallet(u.name), wl = walletOf(w), at = Math.max(Date.now(), w ? w.at + 1 : 0);
        wl.starCoin += pay[0]; wl.starGem += pay[1];
        putWallet(u.name, wl, at, w, '課程正式測驗', b.txid, x.unit + ' ' + g.grade);
        res.wallet = wl; res.at = at;
      }
      var row = [u.name, x.unit, best.score, best.grade, paid || '', (lp ? lp.coin : 0) + pay[0], (lp ? lp.gem : 0) + pay[1], (lp ? lp.n : 0) + 1, (lp ? lp.pass : 0) + (g.pass ? 1 : 0), new Date()];
      if (lp) sheet('lp').getRange(lp.row, 1, 1, row.length).setValues([row]); else sheet('lp').appendRow(row);
      var keep = JSON.parse(JSON.stringify(res)); delete keep.wallet; delete keep.at;
      sheet('qa').getRange(x.row, 6, 1, 4).setValues([[new Date(), g.score, g.grade, JSON.stringify(keep)]]);
      txAdd(u.name, 'course', x.unit + ' ' + g.score + '分 ' + g.grade, 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  /* ----- 班級任務（學生） ----- */
  asgList: function (b) { // 我的班級任務、我的成績、老師的評語
    var u = auth(b), m = asgMine(u), R = {};
    asrAll().forEach(function (x) { if (x.name === u.name) R[x.id] = x; });
    return { success: true, cls: m.cls, day: asgDay(), list: m.list.map(function (a) { var p = asgPub(a); p.me = asrPub(R[a.id] || null); return p; }), cmts: cmtOf(u.name) };
  },
  asgStart: function (b) { // 開始任務測驗：雲端出題，只送題目（答案留在雲端）
    var u = auth(b), c = txCache(), dk = 'qzn_' + u.name + '_' + ldDay(), used = c ? +c.get(dk) || 0 : 0;
    if (used >= QA_DAY_MAX) throw new Error('今天開始的測驗太多次了，明天再來吧！');
    var m = asgMine(u), a = m.list.filter(function (x) { return x.id === String(b.id || ''); })[0]; if (!a) throw new Error('找不到這個任務');
    var r = asrFind(a.id, u.name), why = asgCanStart(a, r, Date.now()); if (why) throw new Error(why);
    var B = wbBank(), qs = asgQuiz(a, B.list, B.by); if (qs.length < a.n) throw new Error('這個任務的單字不夠出題，請找老師');
    var id = 'q' + uid(), now = new Date(), row = 0;
    withLock(function () {
      var sh = sheet('qa'); sh.appendRow([id, u.name, 'asg:' + a.id, now, JSON.stringify(qs), '', '', '作答中', '']); row = sh.getLastRow();
      var r2 = asrFind(a.id, u.name); if (!r2) { r2 = asgRow0(); r2.st = 'doing'; asrPut(a.id, u.name, r2); } else if (r2.st === 'todo') { r2.st = 'doing'; asrPut(a.id, u.name, r2); }
    });
    if (c) try { c.put(dk, String(used + 1), 90000); c.put('qa_' + id, String(row), 21600); } catch (e) { }
    return { success: true, id: id, asg: a.id, name: a.title, min: a.min, pass: a.pass, at: now.getTime(), left: asgLeft(a, r) - 1,
      qs: qs.map(function (q) { return q.t === 'spell' ? { t: q.t, q: q.q, pat: q.pat } : { t: q.t, q: q.q, o: q.o }; }) };
  },
  asgSubmit: function (b) { // 任務測驗交卷：雲端改分；完成任務時發老師設定的獎勵（只發一次）
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var x = qaFind(String(b.id || '')); if (!x || x.name !== u.name || x.unit.indexOf('asg:') !== 0) throw new Error('找不到這份考卷，請重新開始測驗');
      if (x.res) { var r0 = parse(x.res); if (r0) { r0.dup = true; delete r0.wallet; return r0; } }
      if (x.st !== '作答中') throw new Error('這份考卷已經失效，請重新開始測驗');
      var a = asgGet(x.unit.slice(4)); if (!a || !a.on) throw new Error('老師已經刪除這個任務');
      if (Date.now() - x.at > (a.min + 3) * 60000) { sheet('qa').getRange(x.row, 6, 1, 3).setValues([[new Date(), '', '逾時']]); throw new Error('作答時間超過 ' + a.min + ' 分鐘，這份考卷已經失效，請重新開始測驗'); }
      var qs = parse(x.qs) || []; if (!qs.length) throw new Error('考卷資料錯誤，請重新開始測驗');
      var g = crsGrade(qs, [].concat(b.ans || []).slice(0, qs.length)), r = asrFind(a.id, u.name), staff = !!PERMS[u.role];
      if (r && r.st === 'done') throw new Error('這個任務已經完成了');
      var t = asgAfter(a, r, g, Date.now()), res = { success: true, id: x.id, asg: a.id, score: g.score, grade: g.grade, pass: t.pass, ok: g.ok, n: g.n, rv: g.rv, st: t.r.st, best: t.r.best, first: t.r.first, left: asgLeft(a, t.r), pay: [0, 0] };
      if (t.pay && !staff && (a.rw[0] || a.rw[1])) { var p = asgPay(u.name, a, b.txid); res.wallet = p.wallet; res.at = p.at; res.pay = a.rw.slice(); }
      if (t.pay) t.r.paid = true;
      asrPut(a.id, u.name, t.r);
      var keep = JSON.parse(JSON.stringify(res)); delete keep.wallet; delete keep.at;
      sheet('qa').getRange(x.row, 6, 1, 4).setValues([[new Date(), g.score, g.grade, JSON.stringify(keep)]]);
      txAdd(u.name, 'asg', a.title + ' ' + g.score + '分', 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  asgFix: function (b) { // 訂正完成
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var a = asgMine(u).list.filter(function (x) { return x.id === String(b.id || ''); })[0]; if (!a) throw new Error('找不到這個任務');
      var t = asgFixed(a, asrFind(a.id, u.name)), res = { success: true, asg: a.id, st: t.r.st, pay: [0, 0] };
      if (t.pay && !PERMS[u.role] && (a.rw[0] || a.rw[1])) { var p = asgPay(u.name, a, b.txid); res.wallet = p.wallet; res.at = p.at; res.pay = a.rw.slice(); }
      if (t.pay) t.r.paid = true;
      asrPut(a.id, u.name, t.r); txAdd(u.name, 'asg', a.title + ' 訂正完成', 1, 0, '', '', b.txid, res);
      return res;
    });
  },
  asgReport: function (b) { // 練習／發音任務做完（獎勵等老師確認後才發）
    var u = auth(b);
    return withLock(function () {
      var a = asgMine(u).list.filter(function (x) { return x.id === String(b.id || ''); })[0]; if (!a) throw new Error('找不到這個任務');
      var r = asrFind(a.id, u.name); if (asgSt(a, r, Date.now()) === 'late') throw new Error('已經過了繳交期限');
      var t = asgReported(a, r, a.kind === 'read' && !(r && (r.st === 'done' || r.st === 'wait')) ? rdAsgRep(u.name, a) : b.rep); if (!t.already) asrPut(a.id, u.name, t.r);
      return { success: true, asg: a.id, st: t.r.st, already: !!t.already };
    });
  },
  cmtRead: function (b) { // 看過老師的評語
    var u = auth(b), ids = [].concat(b.ids || []).map(String), sh = sheet('cmt'), v = sh.getDataRange().getValues();
    for (var i = 1; i < v.length; i++) if (String(v[i][3]) === u.name && ids.indexOf(String(v[i][0])) >= 0 && v[i][5] !== true) sh.getRange(i + 1, 6).setValue(true);
    return { success: true };
  },
  /* ----- 班級學習管理（教師後台）：教師只看得到自己負責班級的學生 ----- */
  adminClass: function (b) {
    var g = gm(b, 'learn'), sc = tScope(g), cm = clsOfAll(), st = stuList(sc, cm), names = {}, all = {};
    st.forEach(function (s) { names[s.name] = 1; });
    Object.keys(cm).forEach(function (n) { if (cm[n]) all[cm[n]] = 1; });
    var tc = tclsMap(); Object.keys(tc).forEach(function (t) { tc[t].forEach(function (c) { all[c] = 1; }); });
    var asg = asgAll().filter(function (a) { return a.on && (sc === null || a.to.cls.some(function (c) { return sc.indexOf(c) >= 0; }) || a.to.users.some(function (n) { return names[n]; })); });
    var ids = {}; asg.forEach(function (a) { ids[a.id] = 1; });
    var res = asrAll().filter(function (x) { return ids[x.id] && names[x.name]; }).map(function (x) { var p = asrPub(x); p.id = x.id; p.name = x.name; p.by = x.by; return p; });
    var lp = lpSum(), on = onlStudy(7), extra = {};
    st.forEach(function (s) { extra[s.name] = { crs: lp[s.name] || null, study: on[s.name] || null }; });
    var out = { success: true, my: { role: g.role, all: sc === null, classes: sc === null ? Object.keys(all).sort() : sc, staff: (PERMS[g.role] || []).indexOf('staff') >= 0 },
      students: st, extra: extra, asgs: asg.map(function (a) { var p = asgPub(a); p.to = a.to; p.by = a.by; p.mine = g.role === 'super' || a.by === g.name; return p; }), res: res, day: asgDay() };
    if (out.my.staff) out.tcls = { map: tc, teachers: rows('user').filter(function (r) { return r[4] === 'teacher'; }).map(function (r) { return String(r[0]); }) };
    return out;
  },
  adminAsgSave: function (b) { // 新增或修改班級任務
    var g = gm(b, 'learn');
    return withLock(function () {
      var a = asgClean(b.a, wbBank().by, b.a && b.a.kind === 'read' ? rdAsgIds() : null), now = new Date(); asgTargetsOk(g, a);
      if (b.id) {
        var o = asgGet(b.id); asgEditable(g, o);
        sheet('asg').getRange(o.row, 3, 1, 8).setValues([[o.by, '進行中', safe(a.title), a.kind, JSON.stringify(a.to), asgCfg(a), now, g.name]]);
        gmLog(g, '修改班級任務', a.title, b.reason || '', '', { 對象: a.to, 種類: ASG_KINDS[a.kind], 單字: a.ids.length, 期限: a.due, 獎勵: a.rw });
        return { success: true, id: o.id };
      }
      var id = 'A' + uid(); sheet('asg').appendRow([id, now, g.name, '進行中', safe(a.title), a.kind, JSON.stringify(a.to), asgCfg(a), now, g.name]);
      gmLog(g, '新增班級任務', a.title, b.reason || '', '', { 對象: a.to, 種類: ASG_KINDS[a.kind], 單字: a.ids.length, 期限: a.due, 獎勵: a.rw });
      return { success: true, id: id };
    });
  },
  adminAsgDel: function (b) {
    var g = gm(b, 'learn');
    return withLock(function () { var o = asgGet(b.id); asgEditable(g, o); sheet('asg').getRange(o.row, 4).setValue('已刪除'); sheet('asg').getRange(o.row, 9, 1, 2).setValues([[new Date(), g.name]]); gmLog(g, '刪除班級任務', o.title, b.reason || '', '', ''); return { success: true }; });
  },
  adminAsgConfirm: function (b) { // 確認練習／發音任務（發獎勵），或退回重做
    var g = gm(b, 'learn'), back = !!b.back, names = [].concat(b.names || []).map(String), done = [];
    withLock(function () {
      var a = asgGet(b.id); if (!a || !a.on) throw new Error('找不到這個任務');
      names.forEach(function (n) {
        var s; try { s = stuIn(g, n); } catch (e) { return; }
        if (!asgFor(a, n, s.cls)) return;
        var r = asrFind(a.id, n); if (!r || r.st !== 'wait') return;
        if (back) { r.st = 'doing'; r.rep = null; }
        else { r.st = 'done'; if (!r.paid && (a.rw[0] || a.rw[1])) { asgPay(n, a, 'asg-' + a.id + '-' + n); } r.paid = true; }
        asrPut(a.id, n, r, g.name); done.push(n);
      });
      if (done.length) gmLog(g, back ? '退回班級任務' : '確認班級任務', a.title, b.reason || '', '', { 學生: done.join('、'), 獎勵: back ? '' : a.rw });
    });
    return { success: true, names: done };
  },
  adminStudent: function (b) { // 一位學生的學習紀錄：課程成績、任務、評語、常錯的字
    var g = gm(b, 'learn'), s = stuIn(g, String(b.name || '')), n = s.u.name, A = {};
    asgAll().forEach(function (a) { A[a.id] = a; });
    var L = learnOf(n), weak = [];
    Object.keys(L.words || {}).forEach(function (id) { var r = L.words[id] || {}; if (r.bad) weak.push({ id: id, bad: +r.bad || 0, ok: +r.ok || 0 }); });
    weak.sort(function (x, y) { return y.bad - x.bad || x.ok - y.ok; });
    return { success: true, name: n, cls: s.cls, crs: crsBest(n), cmts: cmtOf(n), weak: weak.slice(0, 40), study: (onlStudy(14)[n] || null), read: rdStuSum(n), pron: prnSum(L.pron), xw: (function () { try { return typeof xwOf === 'function' ? xwOf(n) : null; } catch (e) { return null; } })(),
      asg: asrAll().filter(function (x) { return x.name === n && A[x.id]; }).map(function (x) { var p = asrPub(x); p.id = x.id; p.title = A[x.id].title; p.kind = A[x.id].kind; p.on = A[x.id].on; return p; }) };
  },
  adminCmt: function (b) { // 給學生的學習建議
    var g = gm(b, 'learn'), s = stuIn(g, String(b.name || '')), t = asgTxt(b.text, 300);
    if (!t) throw new Error('請輸入評語');
    sheet('cmt').appendRow(['C' + uid(), new Date(), g.name, s.u.name, safe(t), false]);
    gmLog(g, '學習評語', s.u.name, '', '', t);
    return { success: true };
  },
  adminClsSet: function (b) { // 學生分班：超級GM 可以設定任何學生；教師只能在自己負責的班級之間調整
    var g = gm(b, 'learn'), sc = tScope(g), cls = asgTxt(b.cls, 20), names = [].concat(b.names || []).map(String), done = [];
    if (sc !== null && !inScope(sc, cls)) throw new Error('只能分到你負責的班級');
    withLock(function () {
      names.forEach(function (n) {
        var u = findUser(n); if (!u || PERMS[u.role]) return;
        var o = rankFind(u.name) || rankUpdate(u, loadSave(u.name).data, true); if (!o) return;
        if (sc !== null && !inScope(sc, o.cls)) return;
        o.cls = cls; rankWrite(o); done.push(u.name);
      });
    });
    if (!done.length) throw new Error('沒有可以設定的學生');
    rankBump(); gmLog(g, '設定班級', done.join(','), b.reason || '', '', { 班級: cls });
    return { success: true, names: done };
  },
  adminTeachCls: function (b) { // 超級GM：設定教師負責的班級
    var g = gm(b, 'staff'), u = findUser(b.name); if (!u || u.role !== 'teacher') throw new Error('只能設定教師帳號');
    var cls = [].concat(b.cls || []).map(function (c) { return asgTxt(c, 20); }).filter(String).filter(function (c, i, L) { return L.indexOf(c) === i; }).slice(0, 30);
    withLock(function () {
      var sh = sheet('tcls'), v = sh.getDataRange().getValues(), row = 0, before = '';
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === u.name) { row = i + 1; before = String(v[i][1] || ''); }
      var val = [u.name, cls.join(','), new Date(), g.name];
      if (row) sh.getRange(row, 1, 1, 4).setValues([val]); else sh.appendRow(val);
      gmLog(g, '設定教師班級', u.name, b.reason || '', before, cls.join(','));
    });
    return { success: true, cls: cls };
  },
  towerInfo: function (b) { // 打開試煉塔時讀進度；舊存檔的最高樓層第一次登記為「舊紀錄」（只解鎖樓層，不發獎勵）
    var u = auth(b);
    return withLock(function () {
      var st = twState(u.name), lg = Math.round(+b.legacy || 0);
      if (!st.rows && lg >= 1) { lg = Math.min(100, lg); sheet('tw').appendRow([u.name, lg, new Date(), '舊紀錄', 0, 0, 0, 0, '', '', '']); st = twState(u.name); }
      return { success: true, best: st.best, got: Object.keys(st.got).map(Number), titles: twTitlesOf(st.best) };
    });
  },
  towerClear: function (b) { // 通關回報：雲端檢查樓層開放、是否依序挑戰、是否已領過首通，再把獎勵加進雲端錢包
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var n = Math.round(+b.floor || 0); if (!(n >= 1 && n <= 100)) throw new Error('樓層不正確');
      var f = twFloorCfg(n), st = twState(u.name);
      if (f.off) throw new Error('這一層暫停開放中');
      if (n > st.best + 1) throw new Error('請先通過第 ' + (st.best + 1) + ' 層');
      var first = !st.got[n], r = first ? f.rw : f.rep, w = getWallet(u.name), wl = walletOf(w);
      wl.starCoin += r[0]; wl.starGem += r[1]; wl.wishTicket += r[2]; wl.starShard += r[3];
      var at = Math.max(Date.now(), w ? w.at + 1 : 0);
      if (r.some(function (x) { return x > 0; })) putWallet(u.name, wl, at, w, first ? '星座試煉塔首通' : '星座試煉塔重複通關', b.txid, n + 'F');
      if (first) { sheet('tw').appendRow([u.name, n, new Date(), '首通', r[0], r[1], r[2], r[3], f.title, f.card || '', String(b.txid || '')]); st.got[n] = 1; }
      var best = Math.max(st.best, n);
      var res = { success: true, first: first, floor: n, rw: r, best: best, got: Object.keys(st.got).map(Number), wallet: wl, at: at,
        title: first ? f.title : '', card: first ? f.card : 0, titles: twTitlesOf(best) };
      txAdd(u.name, 'tower', n + 'F ' + (first ? '首通' : '重複通關'), 1, 0, '', '', b.txid, res);
      if (first) ttSafe(u, null); // 試煉塔稱號
      return res;
    });
  },
  mailDeleted: function (b) { var u = auth(b); return { success: true, deleted: Object.keys(delSet(u.name)) }; },
  mailDel: function (b) { // 玩家刪除自己的信：獎勵沒領的不能刪；只記在「信件刪除」表（不影響其他玩家，原本的信和領取紀錄都保留，GM 查得到）
    auth(b);
    return withLock(function () {
      var mails = myMails(b.username), got = gotSet(b.username), del = delSet(b.username), gone = [], was = [], now = new Date(), add = [];
      [].concat(b.ids || []).slice(0, 200).forEach(function (id) {
        id = String(id); var m = mails.filter(function (x) { return x.id === id; })[0];
        if (!m) return; if (del[id]) { if (was.indexOf(id) < 0 && gone.indexOf(id) < 0) was.push(id); return; } if (m.rewards.length && !got[id]) return; // was：之前就刪掉了（回應遺失後重送、另一台裝置已經刪）
        del[id] = 1; gone.push(id); add.push([b.username, id, now, m.title, m.rewards.length ? '是' : '否']);
      });
      if (!gone.length && was.length) return { success: true, deleted: was };
      if (!gone.length) throw new Error('沒有可以刪除的信件（獎勵還沒領取的信不能刪）');
      var sh = sheet('mdel'); sh.getRange(sh.getLastRow() + 1, 1, add.length, add[0].length).setValues(add);
      try { mailFbDel(b.username, gone); } catch (e) { }
      if (typeof ntMailDeleted === 'function') try { ntMailDeleted(b.username, gone); } catch (e) { }
      return { success: true, deleted: gone.concat(was) };
    });
  },
  getWallet: function (b) { var u0 = auth(b); if (typeof svLateWallet === 'function') svLateWallet(u0); var w = getWallet(b.username); return { success: true, wallet: w ? w.wallet : null, at: w ? w.at : 0 }; },
  saveWallet: function (b) {
    var u = auth(b); if (typeof svLateWallet === 'function') svLateWallet(u);
    return withLock(function () { return walletPush(u, b.wallet, b.at, b.log); });
  },
  claim: function (b) { // 領取信件獎勵：雲端確認沒領過，貨幣直接加進雲端錢包
    auth(b);
    return withLock(function () {
      var mails = myMails(b.username), got = gotSet(b.username), done = [], rws = [], now = new Date();
      [].concat(b.ids || []).forEach(function (id) {
        id = String(id);
        var m = mails.filter(function (x) { return x.id === id; })[0];
        if (!m || got[id] || !m.rewards.length) return;
        got[id] = 1; done.push(id); rws = rws.concat(m.rewards);
        sheet('claim').appendRow([b.username, id, now]);
      });
      if (!done.length) throw new Error('沒有可以領取的獎勵（可能已經領過了）');
      var w = getWallet(b.username), base = w ? w.wallet : (b.wallet || {}), out = {};
      WALLET_KEYS.forEach(function (k) { out[k] = Math.max(0, Math.round(+base[k] || 0)); });
      rws.forEach(function (r) { if (WALLET_KEYS.indexOf(r.k) >= 0) out[r.k] += Math.max(0, Math.round(+r.n || 0)); });
      var at = Math.max(Date.now(), w ? w.at + 1 : 0);
      putWallet(b.username, out, at, w, '郵件獎勵', done.join(','));
      mktAllowAdd(b.username, rws.reduce(function (t, r) { var k = String(r.k || ''), n = Math.max(0, Math.round(+r.n || 0)); return t + (MKT_BASE.hasOwnProperty(k) && k !== 'ex' && k.indexOf('dup_') !== 0 ? n * MKT_BASE[k][0] : /^card:\d+$/.test(k) ? n * MKT_ALLOW.pull.SSR : 0); }, 0)); // 信件寄來的道具不算可疑增加
      try { mailFbGot(b.username, done); } catch (e) { }
      return { success: true, claimed: done, rewards: rws, wallet: out, at: at };
    });
  },
  buy: function (b) { // 星願商店購買：雲端重新確認商品、價格、上架時間、限購次數和餘額後才扣款
    var u = auth(b);
    return withLock(function () { return txLate(u.name, function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; var nw = getWallet(u.name); if (nw) { old.wallet = walletOf(nw); old.at = nw.at; } return old; } // 重送：道具照上次的結果，餘額給最新的
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log); // 玩家還沒上傳的錢包變動，先存起來再扣款
      var tab = String(b.tab || '').trim(), item = String(b.item || '').trim(), n = Math.round(+b.n || 0), price = Math.round(+b.price || 0), cur = shopCur(b.cur), q = Math.round(+b.qty || 0);
      if (!(q >= 1 && q <= 99)) throw new Error('購買數量要在 1～99 之間');
      var p = readItems().filter(function (r) { return String(r.tab || '').trim() === tab && String(r.item || '').trim() === item && Math.max(1, Math.round(+r.n || 1)) === n && Math.round(+r.price || 0) === price && shopCur(r.cur) === cur; })[0];
      if (!p || !(price > 0)) return { success: false, changed: true, message: '商品內容已經更新，請重新選擇' };
      var td = ymd(new Date());
      if (p.on === false || /^(false|否|no|n|0|下架)$/i.test(String(p.on == null ? '' : p.on).trim())) return { success: false, changed: true, message: '這個商品已經下架了' };
      if ((p.start && td < dstr(p.start)) || (p.end && td > dstr(p.end))) return { success: false, changed: true, message: '這個商品不在販售期間' };
      var lim = shopLimit(p.limit), per = lim ? shopPer(lim) : '', key = tab + '｜' + item + '｜' + n, max = lim ? Math.max(1, Math.round(+p.max || 1)) : 0, used = 0;
      if (lim) {
        rows('tx').forEach(function (r) { if (String(r[1]) === u.name && r[2] === 'buy' && String(r[3]) === key && String(r[7]) === per) used += +r[4] || 0; });
        if (used + q > max) throw new Error(used >= max ? (lim === 'once' ? '這個商品已經買過了' : lim === 'day' ? '今天已經買到上限了' : '這週已經買到上限了') : '限購還剩 ' + (max - used) + ' 次');
      }
      var w = getWallet(u.name), wl = walletOf(w), ck = cur === 'gem' ? 'starGem' : 'starCoin', cost = price * q;
      if (wl[ck] < cost) throw new Error((cur === 'gem' ? '星鑽' : '金幣') + '不足（需要 ' + cost + '，目前 ' + wl[ck] + '）');
      wl[ck] -= cost;
      var tix = /^(tix|星願券)$/i.test(item); if (tix) wl.wishTicket += n * q; // 星願券直接加進雲端錢包；其他道具由遊戲放進背包
      var at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, at, w, '商店購買：' + (tab || '商品'), b.txid, item + ' ×' + n * q);
      var res = { success: true, wallet: wl, at: at, qty: q, got: n * q, tix: tix, per: per, left: lim ? max - used - q : null };
      txAdd(u.name, 'buy', key, q, cost, cur === 'gem' ? '星鑽' : '金幣', per, b.txid, res);
      if (!tix && MKT_BASE.hasOwnProperty(item)) mktAllowAdd(u.name, n * q * MKT_BASE[item][0]); // 商店買的道具不算可疑增加
      return res;
    }); });
  },
  buyCheck: function (b) { // 購買時斷線或關掉網頁：只查那一筆有沒有成功，絕對不會扣款
    var u = auth(b), id = String(b.txid || ''); if (!/^ws[a-z0-9]{10,30}$/.test(id)) throw new Error('購買編號不正確');
    return withLock(function () { return txLate(u.name, function () {
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var r = txFind(u.name, id); if (!r) rows('tx').forEach(function (x) { if (String(x[8]) === id && String(x[1]) === u.name && String(x[2]) === 'buy') r = parse(String(x[9])); }); // 快取只留 6 小時：再查交易紀錄
      var w = getWallet(u.name), out = { success: true, found: !!r }; if (r) { out.got = r.got; out.tix = !!r.tix; out.left = r.left; }
      if (w) { out.wallet = walletOf(w); out.at = w.at; } return out;
    }); });
  },
  summonQ: function (b) { // 召喚預抽：接下來 SQ_N 抽要用的亂數（只給本人；種子不外流，所以最多只看得到接下來 SQ_N 抽）
    var u = auth(b);
    return withLock(function () { var sq = sqState(u.name); return { success: true, k: sq.k, next: sqTuples(sq, SQ_N) }; });
  },
  summon: function (b) { // 召喚：雲端扣星願券（不足用星鑽補）、決定稀有度和保底，遊戲只負責依結果顯示是哪一張卡
    var u = auth(b);
    return withLock(function () { return txLate(u.name, function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var n = +b.n; if (n !== 1 && n !== 10) throw new Error('召喚次數只能是 1 或 10');
      var s = cfgPub().summon || {}, rate = {}, ratio = {}, pity = +s.pity > 0 ? Math.round(+s.pity) : SUMMON_BASE.pity, gem = +s.gem > 0 ? Math.round(+s.gem) : SUMMON_BASE.gem;
      RARS.forEach(function (k) { rate[k] = s.rate && +s.rate[k] >= 0 ? +s.rate[k] : SUMMON_BASE.rate[k]; ratio[k] = s.ratio && +s.ratio[k] >= 0 ? +s.ratio[k] : SUMMON_BASE.ratio[k]; });
      var w = getWallet(u.name), wl = walletOf(w), gems = 0;
      if (wl.wishTicket < n) {
        var lack = n - wl.wishTicket; gems = lack * gem;
        if (!b.useGem) throw new Error('星願券不足');
        if (wl.starGem < gems) throw new Error('星鑽不足，需要 ' + gems + ' 星鑽');
        wl.starGem -= gems; wl.wishTicket += lack;
      }
      wl.wishTicket -= n;
      var sq = sqState(u.name), rl = sumRoll(sqTuples(sq, n), n, wl.pityCount, rate, ratio, pity), pulls = rl.pulls; // 預抽：用雲端保存的亂數序列（遊戲先看到同一串亂數，可以馬上翻牌；結果仍由雲端計算）
      sq.k += n; sqPut(u.name, sq);
      wl.pityCount = rl.p;
      var at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, at, w, '星願召喚', b.txid, n + ' 連');
      mktAllowAdd(u.name, pulls.reduce(function (t, x) { var a = MKT_ALLOW.pull[x.rar] || 0; return t + (x.sh ? Math.ceil(a * x.sh / (SUMMON_SHARD.need[x.rar] || 20)) : a); }, 0)); // 召喚抽到的道具、重複卡不算可疑增加；角色碎片集滿合成的重複卡也照比例算進額度
      var res = { success: true, pulls: pulls, wallet: wl, at: at, gems: gems, k: sq.k, next: sqTuples(sq, SQ_N), same: +b.k === sq.k - n };
      txAdd(u.name, 'summon', n + ' 連：' + pulls.map(function (x) { return x.rar; }).join(' '), n, gems ? gems : n, gems ? '星鑽' : '星願券', '', b.txid, res);
      return res;
    }); });
  },
  cardStar: function (b) { // 卡片升星：星數、等級、材料都由雲端用存檔檢查；扣一種材料升一星，同一個交易編號只會執行一次
    var u = auth(b), kind = String(b.kind || ''), id = String(b.uid || '');
    if (['dup', 'star_s', 'star_l', 'frag'].indexOf(kind) < 0) throw new Error('升星材料不正確');
    if (!/^st[a-z0-9]{8,30}$/.test(String(b.txid || ''))) throw new Error('升星編號不正確，請重新整理網頁');
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; if (old.wallet) { var nw = getWallet(u.name); old.wallet = walletOf(nw); old.at = nw ? nw.at : old.at; } return old; }
      var s = mktSync(u, b); if (s.conflict) return s; // 別台裝置存過、老師改過：先同步，不升星也不扣材料
      var data = s.data, bad = typeof svGuard === 'function' ? svGuard(u, b, s.cur, data) : null; if (bad) throw new Error('這台裝置的存檔不完整，請重新整理網頁後再試');
      var k = 'zodiac_cg_cards_' + u.name, L = parse(data[k] || ''), c = Array.isArray(L) ? L.filter(function (x) { return x && x.uid === id; })[0] : null;
      if (!c || String(c.cid) !== String(b.cid)) throw new Error('找不到這張卡片，請重新整理網頁');
      var r = stRule(c), to = r.star + 1;
      if (r.star !== Math.round(+b.from)) throw new Error('卡片目前是 ' + r.star + '★，請重新整理網頁後再試');
      if (r.star > ST_TOP) throw new Error('這張卡超過 ' + ST_TOP + '★，資料已保留，請告訴老師');
      if (r.star >= r.max) throw new Error(r.max < ST_TOP ? '已達目前稀有度的星數上限，進化後才能繼續升星' : '已經 ' + ST_TOP + '★ 滿星');
      if ((+c.lv || 1) < r.lv) throw new Error('需先升到 Lv.' + r.lv + ' 才能升星');
      if (kind === 'star_s' && to > 4) throw new Error('這個升星道具只能升到 4★ 以內');
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var key = kind === 'dup' ? 'dup:' + c.cid : kind, cost = 1, left = 0, w = null, wl = null, at = 0, before = data[k], keep = Object.assign({}, data);
      if (kind === 'frag') {
        cost = stFrag(to); w = getWallet(u.name); wl = walletOf(w); if (wl.starShard < cost) throw new Error('星辰碎片不足，需要 ' + cost + '（目前 ' + wl.starShard + '）');
        wl.starShard -= cost; left = wl.starShard; at = Math.max(Date.now(), w ? w.at + 1 : 0);
      } else { var have = mktGet(data, u.name, key); if (have < 1) throw new Error('升星材料不足'); left = have - 1; mktPut(data, u.name, key, left); }
      c.star = to; data[k] = JSON.stringify(L);
      var rev = s.rev + 1; writeSave(u.name, { rev: rev, data: data });
      if (wl) try { putWallet(u.name, wl, at, w, '卡片升星', b.txid, c.cid + '：' + r.star + '★→' + to + '★'); }
        catch (e) { writeSave(u.name, { rev: rev + 1, data: keep }); throw e; } // 碎片沒扣成功：星數還原，不留下只成功一半的結果
      else ledgSafe(function () { ledgAdd([{ name: u.name, k: 'item:' + key, d: -1, src: '卡片升星', bal: left, tx: b.txid }]); });
      var res = { success: true, rev: rev, uid: id, cid: c.cid, from: r.star, star: to, kind: kind, cost: cost, left: left }; if (wl) { res.wallet = wl; res.at = at; }
      txAdd(u.name, 'star', '卡片 ' + c.cid + '：' + r.star + '★→' + to + '★', 1, cost, kind === 'frag' ? '星辰碎片' : key, '', b.txid, res);
      try { mktBagUpdate(u, data, true); } catch (e) { } rankSafe(u, data, false);
      return res;
    });
  },
  cardStarReport: function (b) { // 發現超過 10★ 的卡：只記在管理日誌，不改玩家資料
    var u = auth(b), L = parse(loadSave(u.name).data['zodiac_cg_cards_' + u.name] || ''), over = (Array.isArray(L) ? L : []).filter(function (c) { return c && +c.star > ST_TOP; }).map(cardBrief);
    if (over.length) gmLog({ name: '系統', role: '' }, '卡片星數超過上限', u.name, over.length + ' 張卡超過 ' + ST_TOP + '★：資料保留，請確認來源', '', over);
    return { success: true, n: over.length };
  },
  battle: function (b) { // 戰鬥結果回報：雲端檢查數值合理範圍並記錄稽核（異常標記供 GM 查看；真正防作弊需在伺服器重播戰鬥）
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var kind = String(b.kind || '').slice(0, 10), stage = String(b.stage || '').slice(0, 40), lv = Math.round(+b.lv || 0),
        diff = Math.round(b.diff == null ? 1 : +b.diff), stars = Math.round(+b.stars || 0), turns = Math.round(+b.turns || 0), combo = Math.round(+b.combo || 0);
      if (!(stars >= 1 && stars <= 3)) throw new Error('星數不正確');
      if (!(diff >= 0 && diff <= 5)) throw new Error('難度不正確');
      if (!(lv >= 0 && lv <= 999)) throw new Error('等級不正確');
      var flag = (turns < 1 || turns > 500 || combo > 80 || combo < 0) ? '⚠異常' : '';
      var res = { success: true, flag: flag };
      txAdd(u.name, 'battle', kind + ':' + stage + ' D' + diff, stars, turns, '回合', flag, b.txid, res);
      if (!flag) mktAllowAdd(u.name, MKT_ALLOW.battle); // 戰鬥掉落的素材不算可疑增加
      return res;
    });
  },
  /* ----- 星語通訊錄 ----- */
  socBadge: function (b) { var u = auth(b); if (PERMS[u.role]) return { success: true, soc: null }; socSeen(u.name); return { success: true, soc: socBadge(u.name) }; },
  fbAuth: function (b) { // 統一 Firebase 登入：一次簽發所有即時功能共用的憑證，玩家一個分頁只佔一條連線
    return fbAuthOut(auth(b));
  },
  socAuth: function (b) { // Firebase 登入憑證：通訊錄即時層用（uid 是星語 ID，不是暱稱）
    var u = socMe(b), ctx = socUsers(), p = ctx.U[u.name];
    if (!socReady()) throw new Error('通訊錄即時層還沒有設定完成：需要指令碼屬性 FB_SECRET 和 GUILD_SA');
    var c = txCache();
    if (c && !c.get('soc_m_ok')) { try { socMbSync(ctx); c.put('soc_m_ok', '1', 21600); } catch (e) { } } // 第一次連線順便把好友關係同步到即時層
    return { success: true, token: socToken(p.sid), uid: p.sid, now: Date.now(), feat: { mail: fbFeat('mail') } };
  },
  socInfo: function (b) { // 打開通訊錄：好友、邀請、封鎖、設定
    var u = socMe(b), ctx = socUsers(), F = socFriendRows(), B = socBlocks(), cfg = socCfg(), me = ctx.U[u.name];
    var fr = [], inq = [], outq = [], bl = [];
    F.forEach(function (f) {
      if (f.st === '好友' && (f.a === u.name || f.b === u.name)) fr.push(f.a === u.name ? f.b : f.a);
      else if (f.st === '邀請中' && f.b === u.name) inq.push(f.a);
      else if (f.st === '邀請中' && f.a === u.name) outq.push(f.b);
    });
    B.forEach(function (x) { if (x.a === u.name) bl.push(x.b); });
    var badge = socBadge(u.name), c = txCache(), used = c ? +c.get('cnt_' + u.name + '_' + ymd(new Date())) || 0 : 0;
    var friends = socProfiles(fr, ctx); var last = {}; dmRows().forEach(function (m) { var o = m.from === u.name ? m.to : m.to === u.name ? m.from : ''; if (o) last[o] = { x: m.text.slice(0, 40), at: dmTime(m.at), me: m.from === u.name }; });
    friends.forEach(function (p) { p.unread = badge.by[p.sid] || 0; p.last = last[ctx.S[p.sid]] || null; });
    return { success: true, me: { sid: me.sid, name: socProfiles([u.name], ctx)[0].name, cls: socClass(u.name) }, friends: friends, inReq: socProfiles(inq, ctx), outReq: socProfiles(outq, ctx), blocks: socProfiles(bl, ctx),
      cfg: { free: !!cfg.free, scope: cfg.scope, cap: +cfg.cap || 0, used: used, quiet: socQuietNow(cfg), quietText: cfg.quiet || '', muted: !!socMutes()[u.name] },
      phrases: SOC_PHRASES, emoji: SOC_EMOJI, stk: stOf(u.name), badge: badge };
  },
  socSearch: function (b) { // 找玩家：星語 ID 或角色名稱；沒輸入就列出同班同學
    var u = socMe(b), ctx = socUsers(), cfg = socCfg(), q = String(b.q || '').trim().toLowerCase(), myCls = socClass(u.name), rk = {}, F = socFriendRows(), B = socBlocks();
    rankRead().forEach(function (o) { rk[o.name] = o; });
    var cand = Object.keys(ctx.U).filter(function (n) {
      if (n === u.name || socBlocked(B, u.name, n)) return false;
      var cls = rk[n] ? rk[n].cls : '';
      if (cfg.scope === 'class' && (!myCls || cls !== myCls)) return false;
      if (!q) return !!myCls && cls === myCls;
      var nm = String(((rk[n] && rk[n].d.ch) || {}).name || ctx.U[n].cn || '').toLowerCase();
      return ctx.U[n].sid === q || (q.length >= 1 && nm.indexOf(q) >= 0);
    }).slice(0, 30);
    var list = socProfiles(cand, ctx); list.forEach(function (p) { var f = socRel(F, u.name, ctx.S[p.sid]); p.rel = !f ? '' : f.st === '好友' ? 'friend' : f.a === u.name ? 'out' : 'in'; });
    return { success: true, list: list, cls: myCls, scope: cfg.scope };
  },
  friendAdd: function (b) {
    var u = socMe(b);
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid), F = socFriendRows(), cfg = socCfg();
      if (t === u.name) throw new Error('不能加自己為好友');
      if (socBlocked(socBlocks(), u.name, t)) throw new Error('沒辦法加這位玩家為好友');
      if (cfg.scope === 'class') { var c1 = socClass(u.name), c2 = socClass(t); if (!c1 || c1 !== c2) throw new Error('目前只能加同班同學為好友'); }
      var f = socRel(F, u.name, t);
      if (f && f.st === '好友') throw new Error('你們已經是好友了');
      if (f && f.a === u.name) throw new Error('已經送出邀請，等對方回覆');
      var mine = F.filter(function (x) { return x.st === '好友' && (x.a === u.name || x.b === u.name); }).length;
      if (mine >= SOC_MAX_FRIENDS) throw new Error('好友最多 ' + SOC_MAX_FRIENDS + ' 位');
      var myName = socProfiles([u.name], ctx)[0].name;
      if (f) { sheet('friend').getRange(f.row, 3, 1, 2).setValues([['好友', new Date()]]); socDrop([u.name, t]); socMb(ctx, u.name, t, true); socSig(ctx, t, { t: 'acc', s: ctx.U[u.name].sid, n: myName }); if (typeof ntPush === 'function') ntFriend(ctx, u.name, t, 'acc'); return { success: true, friend: true }; } // 對方也邀請過我：直接成為好友
      if (F.filter(function (x) { return x.st === '邀請中' && x.a === u.name; }).length >= SOC_MAX_OUT) throw new Error('等待回覆的邀請太多了，請等對方回覆後再邀請');
      sheet('friend').appendRow([u.name, t, '邀請中', new Date()]); socDrop(t); socSig(ctx, t, { t: 'req', s: ctx.U[u.name].sid, n: myName }); if (typeof ntPush === 'function') ntFriend(ctx, u.name, t, 'req');
      return { success: true, sent: true };
    });
  },
  friendAnswer: function (b) {
    var u = socMe(b);
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid), f = socRel(socFriendRows(), u.name, t);
      if (!f || f.st !== '邀請中' || f.b !== u.name) throw new Error('這個邀請已經不存在了');
      var myName = socProfiles([u.name], ctx)[0].name;
      if (b.ok) { sheet('friend').getRange(f.row, 3, 1, 2).setValues([['好友', new Date()]]); socMb(ctx, u.name, t, true); socSig(ctx, t, { t: 'acc', s: ctx.U[u.name].sid, n: myName }); if (typeof ntPush === 'function') ntFriend(ctx, u.name, t, 'acc'); }
      else { sheet('friend').deleteRow(f.row); socSig(ctx, t, { t: 'rej', s: ctx.U[u.name].sid }); }
      socDrop([u.name, t]); return { success: true };
    });
  },
  friendRemove: function (b) { // 刪除好友，或取消自己送出的邀請
    var u = socMe(b);
    return withLock(function () { var ctx = socUsers(), t = socTarget(ctx, b.sid), f = socRel(socFriendRows(), u.name, t); if (f) sheet('friend').deleteRow(f.row); socDrop([u.name, t]); socMb(ctx, u.name, t, false); socSig(ctx, t, { t: 'cut', s: ctx.U[u.name].sid }); return { success: true }; });
  },
  socBlock: function (b) { // 封鎖：對方不能再傳訊息、不能再邀請；也會刪除好友
    var u = socMe(b);
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid), sh = sheet('block'), v = sh.getDataRange().getValues();
      for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === u.name && String(v[i][1]) === t) sh.deleteRow(i + 1);
      if (b.on) { sh.appendRow([u.name, t, new Date()]); var f = socRel(socFriendRows(), u.name, t); if (f) { sheet('friend').deleteRow(f.row); socMb(ctx, u.name, t, false); socSig(ctx, t, { t: 'cut', s: ctx.U[u.name].sid }); } }
      socDrop([u.name, t]); return { success: true };
    });
  },
  dmSend: function (b) { // 即時層模式：前端已把訊息送到 Firebase（b.id＝RTDB 推送鍵），這裡驗證＋存檔；不通過就把即時層那則改成「未通過審核」
    var u = socMe(b), cfg = socCfg(), kind = ['text', 'phrase', 'emoji'].indexOf(b.kind) >= 0 ? b.kind : 'text', text = String(b.text || '').replace(/[<>]/g, '').trim(), id = /^[\w-]{6,40}$/.test(String(b.id || '')) ? String(b.id) : uid();
    var tc = txCache(), dup = b.id && tc && parse(tc.get('dmid_' + id) || ''); if (dup && dup.u === u.name) return { success: true, dup: true, msg: dup.m, used: dup.n }; // 回應遺失後重送：同一則只存一次
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.to), res;
      try {
        if (socMutes()[u.name]) throw new Error('老師暫停了你的密語功能');
        if (socQuietNow(cfg)) throw new Error('現在是上課時間，下課後再聊天吧！');
        if (!text) throw new Error('請輸入訊息');
        if (kind === 'phrase' && !SOC_PHRASES.some(function (p) { return p[0] === text; })) throw new Error('沒有這個短句');
        if (kind === 'emoji' && SOC_EMOJI.indexOf(text) < 0 && !stOk(u.name, text)) throw new Error(/^【貼圖】/.test(text) ? '你還沒有這張貼圖' : '沒有這個表情');
        if (kind === 'text') {
          if (!cfg.free) throw new Error('老師目前只開放英文短句和表情');
          if (text.length > DM_MAX_LEN) throw new Error('訊息太長了（最多 ' + DM_MAX_LEN + ' 個字）');
          var bad = socFilter(text, cfg); if (bad) throw new Error(bad);
        }
        var c = txCache(), ck = 'cnt_' + u.name + '_' + ymd(new Date()), last = c ? +c.get('last_' + u.name) || 0 : 0;
        if (Date.now() - last < 1000) throw new Error('傳太快了，休息一下再傳');
        var f = socRel(socFriendRows(), u.name, t);
        if (!f || f.st !== '好友') throw new Error('要先成為好友才能傳密語');
        if (socBlocked(socBlocks(), u.name, t)) throw new Error('沒辦法傳訊息給這位玩家');
        var used = c ? c.get(ck) : null;
        if (used === null) { var td = ymd(new Date()); used = dmRows().filter(function (m) { return m.from === u.name && m.at && typeof m.at.getTime === 'function' && ymd(m.at) === td; }).length; }
        used = +used || 0;
        if (+cfg.cap > 0 && used >= +cfg.cap) throw new Error('今天的訊息已經傳到上限（' + cfg.cap + ' 則），明天再聊吧！');
        var at = new Date();
        sheet('dm').appendRow([id, at, u.name, t, kind, safe(text), false]);
        if (c) try { c.put(ck, String(used + 1), 90000); c.put('last_' + u.name, String(Date.now()), 60); } catch (e) { }
        socDrop(t);
        res = { success: true, msg: { id: id, me: true, kind: kind, text: text, at: at.getTime() }, used: used + 1 };
        if (c) try { c.put('dmid_' + id, JSON.stringify({ u: u.name, m: res.msg, n: res.used }), 900); } catch (e) { }
      } catch (e) { socVeto(ctx, u.name, t, id); throw e; }
      socEnsure(ctx, u.name, t, { id: id, k: kind, x: text, at: Date.now() }); // 對方分頁沒連上即時層時補一份
      if (typeof ntPush === 'function') ntDm(ctx, u.name, t, res.msg);
      return res;
    });
  },
  dmPoll: function (b) { // 讀和一位好友的對話（since：只要這個時間以後的）；順便把對方傳來的標成已讀
    var u = socMe(b), ctx = socUsers(), t = socTarget(ctx, b.with), since = +b.since || 0, sh = sheet('dm'), unread = [], seen = Array.isArray(b.read) ? b.read.slice(0, 200).map(String) : null; // seen：畫面上真的顯示過的訊息；舊版網頁沒有這個欄位，照原本的方式全部標成已讀
    var L = dmRows().filter(function (m) { return (m.from === u.name && m.to === t) || (m.from === t && m.to === u.name); });
    L.forEach(function (m) { if (m.to === u.name && !m.read && (!seen || seen.indexOf(m.id) >= 0)) unread.push(m.row); });
    unread.forEach(function (r) { sh.getRange(r, 7).setValue(true); });
    if (unread.length) socDrop(u.name);
    var out = L.filter(function (m) { return dmTime(m.at) > since; }).slice(-80).map(function (m) { return { id: m.id, me: m.from === u.name, kind: m.kind, text: m.text, at: dmTime(m.at) }; });
    return { success: true, msgs: out, online: !!socOnline([t])[t], friend: (socRel(socFriendRows(), u.name, t) || {}).st === '好友' };
  },
  dmReport: function (b) { // 檢舉：老師只會看到這則訊息和前後 5 句
    var u = socMe(b), reason = cleanTxt(b.reason, 100).trim() || '不適當的訊息';
    return withLock(function () {
      var L = dmRows(), m = L.filter(function (x) { return x.id === String(b.id); })[0], near, from = '';
      if (m) {
        if (m.to !== u.name) throw new Error('只能檢舉別人傳給你的訊息');
        var conv = L.filter(function (x) { return (x.from === m.from && x.to === m.to) || (x.from === m.to && x.to === m.from); }), i = conv.indexOf(m);
        near = conv.slice(Math.max(0, i - 5), i + 6).map(function (x) { return { id: x.id, from: x.from, text: x.text, at: iso(x.at), hit: x.id === m.id }; });
        from = m.from;
      } else { // 即時層模式：訊息可能還在 Firebase、還沒寫進試算表
        var ctx = socUsers(), t = socTarget(ctx, b.peer), pair = socPairKey(ctx, u.name, t), all = pair ? socFb('get', 'dm/' + pair) || {} : {}, ks = Object.keys(all).sort(function (x, y) { return (+all[x].at || 0) - (+all[y].at || 0); }), hit = String(b.id);
        if (!all[hit] || all[hit].f !== ctx.U[t].sid) throw new Error('只能檢舉別人傳給你的訊息');
        near = ks.slice(Math.max(0, ks.indexOf(hit) - 5), ks.indexOf(hit) + 6).map(function (k) { return { id: k, from: ctx.S[all[k].f] || all[k].f, text: all[k].x, at: new Date(+all[k].at || 0).toISOString(), hit: k === hit }; });
        from = t; m = { id: hit };
      }
      if (rows('report').some(function (r) { return String(r[4]) === m.id; })) return { success: true, dup: true };
      sheet('report').appendRow([uid(), new Date(), u.name, from, m.id, safe(reason), '待處理', '', '', JSON.stringify(near)]);
      return { success: true };
    });
  },
  adminSocial: function (b) { // 老師的社交管理：設定、檢舉、禁言名單、好友關係（看不到一般密語）
    var S = scopeCtx(gm(b, 'players')), ok = function (n) { return !S || S.has(n); };
    var ctx = socUsers(), nm = function (n) { return ctx.U[n] ? ctx.U[n].cn || n : n; }, mutes = socMutes(), td = ymd(new Date()), F = socFriendRows().filter(function (f) { return ok(f.a) || ok(f.b); });
    var reps = rows('report').filter(function (r) { return ok(String(r[2])) || ok(String(r[3])); }).map(function (r) { return { id: String(r[0]), at: iso(r[1]), by: String(r[2]), byName: nm(String(r[2])), who: String(r[3]), whoName: nm(String(r[3])), msg: String(r[4]), reason: String(r[5]), st: String(r[6]), doneBy: String(r[7] || ''), doneAt: iso(r[8]), near: parse(String(r[9] || '')) || [] }; }).reverse();
    var today = 0; dmRows().forEach(function (m) { if (m.at && typeof m.at.getTime === 'function' && ymd(m.at) === td && (ok(m.from) || ok(m.to))) today++; });
    return { success: true, cfg: socCfg(), reports: reps, scoped: !!S,
      mutes: Object.keys(mutes).filter(ok).map(function (n) { return { name: n, charName: nm(n), by: mutes[n].by, at: mutes[n].at, reason: mutes[n].reason }; }),
      pairs: F.map(function (f) { return { a: f.a, an: nm(f.a), b: f.b, bn: nm(f.b), st: f.st, at: iso(f.at) }; }),
      players: Object.keys(ctx.U).filter(ok).map(function (n) { return { name: n, charName: ctx.U[n].cn, sid: ctx.U[n].sid }; }),
      stats: { pairs: F.filter(function (f) { return f.st === '好友'; }).length, pending: F.filter(function (f) { return f.st !== '好友'; }).length, today: today, open: reps.filter(function (r) { return r.st === '待處理'; }).length } };
  },
  adminSocialSet: function (b) {
    var g = gm(b, 'players'); superOnly(g, '社交設定');
    var old = socCfg(), c = b.cfg || {}, nw = {
      free: !!c.free, scope: c.scope === 'class' ? 'class' : 'all', cap: Math.max(0, Math.min(1000, Math.round(+c.cap || 0))),
      quiet: cleanTxt(c.quiet, 200).trim(), words: cleanTxt(c.words, 1000).trim(), act: c.act !== false };
    if (nw.quiet && nw.quiet.split(/[,，、\s]+/).some(function (r) { return !/^\d{1,2}:\d\d[-~－～]\d{1,2}:\d\d$/.test(r); })) throw new Error('禁止聊天時段的格式要像 08:00-12:00, 13:00-16:00');
    PropertiesService.getScriptProperties().setProperty('SOC_CFG', JSON.stringify(nw));
    socCfgFb(nw);
    gmLog(g, '修改社交設定', '星語通訊錄', b.reason, old, nw);
    return { success: true, cfg: nw };
  },
  adminSocialMute: function (b) {
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    return withLock(function () {
      var m = socMutes(); if (b.on) m[u.name] = { by: g.name, at: new Date().toISOString(), reason: cleanTxt(b.reason, 100) }; else delete m[u.name];
      PropertiesService.getScriptProperties().setProperty('SOC_MUTE', JSON.stringify(m));
      try { var ctx = socUsers(); if (ctx.U[u.name]) { var sid = ctx.U[u.name].sid; socDefer(function () { socFb('put', 'ban/' + sid, b.on ? true : null); }); socSig(ctx, u.name, { t: 'mute' }); } } catch (e) { }
      gmLog(g, b.on ? '暫停玩家密語' : '恢復玩家密語', u.name, b.reason, '', '');
      return { success: true };
    });
  },
  adminReportDo: function (b) { // 處理檢舉：done 已處理、hide 移除這則訊息、reopen 重新打開
    var g = gm(b, 'players');
    return withLock(function () {
      var sh = sheet('report'), v = sh.getDataRange().getValues(), row = 0;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(b.id)) row = i + 1;
      if (!row) throw new Error('找不到這筆檢舉');
      var r = v[row - 1], S = scopeCtx(g); if (S && !S.has(r[2]) && !S.has(r[3])) throw new Error('這筆檢舉和你負責的班級無關');
      if (b.act === 'hide') {
        var L = dmRows(), m = L.filter(function (x) { return x.id === String(r[4]); })[0];
        if (m) {
          sheet('dm').getRange(m.row, 5, 1, 2).setValues([['hidden', '（這則訊息已被老師移除）']]);
          try { var ctx = socUsers(), pair = socPairKey(ctx, m.from, m.to); if (pair) socDefer(function () { socFb('patch', 'dm/' + pair + '/' + m.id, { k: 'hidden', x: '（這則訊息已被老師移除）' }); }); } catch (e) { }
        }
        var near = parse(String(r[9] || '')) || []; near.forEach(function (x) { if (x.hit) x.hidden = true; }); sh.getRange(row, 10).setValue(JSON.stringify(near));
      }
      sh.getRange(row, 7, 1, 3).setValues([[b.act === 'reopen' ? '待處理' : '已處理', b.act === 'reopen' ? '' : g.name, b.act === 'reopen' ? '' : new Date()]]);
      gmLog(g, b.act === 'hide' ? '移除被檢舉的訊息' : b.act === 'reopen' ? '重新處理檢舉' : '處理檢舉', String(r[3]), b.reason || '', { 檢舉人: r[2], 原因: r[5] }, '');
      return { success: true };
    });
  },
  adminFriendCut: function (b) { // 解除好友關係或取消邀請
    var g = gm(b, 'players');
    return withLock(function () {
      var f = socRel(socFriendRows(), String(b.a), String(b.b)); if (!f) throw new Error('找不到這段好友關係');
      var S = scopeCtx(g); if (S && !S.has(f.a) && !S.has(f.b)) throw new Error('這段好友關係和你負責的班級無關');
      sheet('friend').deleteRow(f.row); socDrop([f.a, f.b]);
      try { var ctx = socUsers(); socMb(ctx, f.a, f.b, false); socSig(ctx, f.a, { t: 'cut', s: ctx.U[f.b] ? ctx.U[f.b].sid : '' }); socSig(ctx, f.b, { t: 'cut', s: ctx.U[f.a] ? ctx.U[f.a].sid : '' }); } catch (e) { }
      gmLog(g, f.st === '好友' ? '解除好友關係' : '取消好友邀請', f.a + ' ↔ ' + f.b, b.reason, '', '');
      return { success: true };
    });
  },
  adminSocSync: function (b) { // 通訊錄即時層：把好友關係、禁言名單、社交設定、信箱整個重建到 Firebase（部署後跑一次或要修復時用）
    var g = gm(b, 'players'); superOnly(g, '通訊錄即時層');
    if (!socReady()) throw new Error('通訊錄即時層還沒有設定完成：需要指令碼屬性 FB_SECRET 和 GUILD_SA');
    var n = socMbSync(socUsers()), mn = mailFbRebuild(), fn = 0;
    if (typeof ntPush === 'function') ntFrSync(socUsers());
    try { fn = fsSaveRebuild(); } catch (e) { }
    gmLog(g, '通訊錄即時層同步', '', '好友 ' + n + ' 對、信箱 ' + mn + ' 人、存檔 ' + fn + ' 份', '', '');
    return { success: true, pairs: n, mails: mn, saves: fn };
  },
  adminFb: function (b) { // Firebase 用量監控（網站內估算，正式計費數據以 Firebase 主控台為準）
    var g = gm(b, 'settings'); superOnly(g, 'Firebase 用量');
    var p = PropertiesService.getScriptProperties(), op = String(b.op || 'get');
    if (op === 'feat') { // 高耗用功能暫停開關（約 1 分鐘內全體生效）
      var all = fbFeatAll(); ['pub', 'soc', 'mail', 'save'].forEach(function (k) { if (b.feat && k in b.feat) all[k] = !!b.feat[k]; });
      p.setProperty('FB_FEAT', JSON.stringify(all)); fbFeatReset();
      gmLog(g, 'Firebase 功能開關', '', JSON.stringify(all), '', '');
      return { success: true, feat: all };
    }
    var days = [], ks = p.getKeys().filter(function (x) { return x.slice(0, 4) === 'FBU_'; }).sort().slice(-14);
    ks.forEach(function (k) { var o = parse(p.getProperty(k)) || {}; o.d = k.slice(4); days.push(o); });
    var c = fbProps(), conns = -1, seen = {};
    try { // 在線人數＝通訊錄即時層 presence ＋ 多人遊戲 presence 的聯集（每個 uid 算一人）
      [['/presence', ''], ['/multiplayer/presence', '']].forEach(function (pp) {
        var r = UrlFetchApp.fetch(c.url + pp[0] + '.json?auth=' + encodeURIComponent(c.secret) + '&shallow=true', { muteHttpExceptions: true });
        if (r.getResponseCode() === 200) Object.keys(parse(r.getContentText()) || {}).forEach(function (k) { seen[k] = 1; });
      });
      conns = Object.keys(seen).length;
    } catch (e) { }
    return { success: true, on: typeof fbProps === 'function' && typeof gdSa === 'function' && !!c.secret && !!gdSa(), url: c.url, days: days, conns: conns, feat: fbFeatAll() };
  },
  /* ----- 星辰交易所（玩家之間用金幣買賣道具） ----- */
  mktInfo: function (b) { // 打開交易所：市場上的商品、求購、好友交易、我的攤位、交易信箱、紀錄、規則
    var u = mktMe(b), cfg = mktCfg(), ctx = socUsers(), rk = {}, B = socBlocks(), scope = socCfg().scope, bans = mktBans();
    rankRead().forEach(function (o) { rk[o.name] = o; });
    var myCls = rk[u.name] ? rk[u.name].cls : '', list = [], mine = [], offers = [], wants = [], myWants = [], T = mtxRows(), avg = {}, cnt = {};
    var see = function (who, key) { return ctx.U[who] && !bans[who] && !socBlocked(B, u.name, who) && mktRule(cfg, key).ok && (scope !== 'class' || (myCls && (rk[who] || {}).cls === myCls)); };
    mktRows().forEach(function (x) {
      if (x.st !== '販售中') return;
      if (x.seller === u.name) return mine.push(mktPub(x, ctx, rk, true));
      if (x.to && x.to !== u.name) return; // 指定給別人的好友交易
      if (!see(x.seller, x.key)) return;
      (x.to ? offers : list).push(mktPub(x, ctx, rk, false));
    });
    wantRows().forEach(function (x) {
      if (x.st !== '求購中') return;
      if (x.buyer === u.name) return myWants.push(wantPub(x, ctx, rk, true));
      if (see(x.buyer, x.key)) wants.push(wantPub(x, ctx, rk, false));
    });
    for (var i = T.length - 1; i >= 0; i--) { var t = T[i]; if ((cnt[t.key] || 0) >= 10) continue; cnt[t.key] = (cnt[t.key] || 0) + 1; avg[t.key] = (avg[t.key] || 0) + t.price; }
    Object.keys(avg).forEach(function (k) { avg[k] = Math.round(avg[k] / cnt[k]); });
    var nm = function (n) { var o = rk[n]; return (o && o.d && o.d.ch && o.d.ch.name) || (ctx.U[n] || {}).cn || '冒險者'; };
    var hist = T.filter(function (t) { return t.seller === u.name || t.buyer === u.name; }).slice(-40).reverse().map(function (t) {
      var sell = t.seller === u.name; return { at: dmTime(t.at), key: t.key, n: t.n, price: t.price, total: t.total, fee: sell ? t.fee : 0, inc: sell ? t.inc : 0, side: sell ? 'sell' : 'buy', who: nm(sell ? t.buyer : t.seller), want: t.lid.indexOf('w:') === 0 };
    });
    var box = mboxRows().filter(function (m) { return m.name === u.name && !m.got; }).map(function (m) { return { id: m.id, at: dmTime(m.at), kind: m.kind, key: m.key, n: m.n, note: m.note }; });
    var bw = mktBagRow(u.name), rules = {};
    Object.keys(MKT_BASE).forEach(function (k) { rules[k] = mktRule(cfg, k); });
    var friends = mktFriends(u.name).filter(function (n) { return ctx.U[n] && !socBlocked(B, u.name, n); }).map(function (n) { return { sid: ctx.U[n].sid, name: nm(n) }; });
    var sdat = (b.data && b.data['zodiac_cg_words_' + u.name] != null) ? b.data : loadSave(u.name).data; // 玩家送來的即時存檔優先，掌握單字數才同步
    return { success: true, list: list.reverse(), mine: mine.reverse(), offers: offers.reverse(), wants: wants.reverse(), myWants: myWants.reverse(), friends: friends,
      box: box, hist: hist, avg: avg, rules: rules, stall: mktStall(u.name, sdat), stalls: MKT_STALLS,
      cfg: { on: !!cfg.on, fee: cfg.fee, daily: cfg.daily, used: mktToday(u.name), scope: scope, cls: myCls, ban: !!bans[u.name], review: bw ? bw.review : '', wantMax: MKT_WANT_MAX } };
  },
  mktSell: function (b) { // 上架：先把玩家的存檔存上雲端，再由雲端從存檔扣掉物品，放進保管區
    var u = mktMe(b), cfg = mktCfg(), key = String(b.key || ''), n = Math.round(+b.n || 0), price = Math.round(+b.price || 0), rule = mktRule(cfg, key);
    mktOpen(cfg, u);
    if (!rule.ok) throw new Error('這個物品不能在交易所販售');
    if (!(n >= 1 && n <= MKT_ITEM_MAX)) throw new Error('上架數量要在 1～' + MKT_ITEM_MAX + ' 之間');
    if (price < rule.min || price > rule.max) throw new Error('單價要在 ' + rule.min + '～' + rule.max + ' 金幣之間');
    return withLock(function () {
      var to = '';
      if (b.to) { // 好友交易：只有這位好友看得到、買得到
        var ctx = socUsers(); to = socTarget(ctx, b.to);
        if ((socRel(socFriendRows(), u.name, to) || {}).st !== '好友') throw new Error('只能指定給好友');
        if (socBlocked(socBlocks(), u.name, to) || mktBans()[to]) throw new Error('沒辦法和這位玩家交易');
      }
      var s = mktSync(u, b); if (s.conflict) return s;
      var data = s.data; rankSafe(u, data, false);
      var bw = mktBagUpdate(u, data, false) || mktBagRow(u.name);
      if (bw && bw.review) throw new Error(bw.review === '待審核' ? '你的背包最近一次增加很多道具，老師確認前暫時不能上架' : '老師暫停了你的上架功能');
      var st = mktStall(u.name, data), act = mktRows().filter(function (x) { return x.seller === u.name && x.st === '販售中'; }).length;
      if (!st.slots) throw new Error('掌握 ' + MKT_STALLS[1][0] + ' 個單字就能開攤位（目前掌握 ' + st.words + ' 個），去單字冒險練習吧！');
      if (act >= st.slots) throw new Error('你的攤位只有 ' + st.slots + ' 格，已經放滿了');
      if (cfg.daily > 0 && mktToday(u.name) >= cfg.daily) throw new Error('今天的交易次數已經到上限（' + cfg.daily + ' 次），明天再來吧！');
      var have = mktGet(data, u.name, key); if (have < n) throw new Error('背包裡的數量不夠（目前 ' + have + ' 個）');
      mktPut(data, u.name, key, have - n); ledgSafe(function () { ledgAdd([{ name: u.name, k: 'item:' + key, d: -n, src: b.to ? '好友交易（送出）' : '交易所上架', bal: have - n }]); });
      var rev = s.rev + 1; writeSave(u.name, { rev: rev, data: data }); mktBagUpdate(u, data, true);
      var id = uid(), now = new Date();
      mktHeadFix('mkt').appendRow([id, now, u.name, key, n, price, '販售中', n, now, '', to]);
      if (to) mktDrop(to);
      return { success: true, rev: rev, id: id, key: key, n: n, left: have - n, to: !!to };
    });
  },
  mktCancel: function (b) { // 取消上架：剩下的物品放回交易信箱
    var u = mktMe(b);
    return withLock(function () {
      var x = mktFind(b.id); if (!x || x.seller !== u.name) throw new Error('找不到這個上架商品');
      if (x.st !== '販售中') throw new Error('這個商品已經賣完或下架了');
      mktSetSt(x, '已取消', x.n, ''); mboxAdd(u.name, 'item', x.key, x.n, '取消上架，退回物品'); if (x.to) mktDrop(x.to);
      return { success: true };
    });
  },
  mktBuy: function (b) { // 購買：雲端確認商品還在、價格沒變、金幣夠，才扣款；物品和賣家收入都放進交易信箱
    var u = mktMe(b), cfg = mktCfg(); mktOpen(cfg, u);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var x = mktFind(b.id), q = Math.round(+b.qty || 0);
      if (!x || x.st !== '販售中') return { success: false, changed: true, message: '這個商品已經賣完或下架了' };
      if (x.seller === u.name) throw new Error('不能買自己上架的商品');
      if (x.to && x.to !== u.name) return { success: false, changed: true, message: '這個商品已經賣完或下架了' };
      if (x.price !== Math.round(+b.price || 0)) return { success: false, changed: true, message: '價格已經改變，請重新確認' };
      if (q > x.n) return { success: false, changed: true, message: '剩下的數量不夠（只剩 ' + x.n + ' 個）' };
      if (!(q >= 1)) throw new Error('購買數量不對');
      if (!mktRule(cfg, x.key).ok || mktBans()[x.seller]) return { success: false, changed: true, message: '這個商品目前不能購買' };
      if (!mktScopeOk(socCfg().scope, u.name, x.seller)) throw new Error('目前只能和同班同學交易');
      if (socBlocked(socBlocks(), u.name, x.seller)) throw new Error('沒辦法和這位玩家交易');
      if (cfg.daily > 0 && mktToday(u.name) >= cfg.daily) throw new Error('今天的交易次數已經到上限（' + cfg.daily + ' 次），明天再來吧！');
      var w = getWallet(u.name), wl = walletOf(w), total = x.price * q;
      if (wl.starCoin < total) throw new Error('金幣不足（需要 ' + total + '，目前 ' + wl.starCoin + '）');
      wl.starCoin -= total;
      var at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, at, w, '交易所購買', b.txid, x.key + ' ×' + q);
      var fee = Math.floor(total * cfg.fee / 100), inc = total - fee, left = x.n - q;
      mktSetSt(x, left ? '販售中' : '已售完', left, '');
      mboxAdd(u.name, 'item', x.key, q, '在交易所購買');
      mboxAdd(x.seller, 'coin', x.key, inc, (x.to ? '好友交易：' : '') + '賣出 ' + q + ' 個（' + total + ' 金幣，手續費 ' + fee + '）'); if (x.to) mktDrop(u.name);
      sheet('mtx').appendRow([uid(), new Date(), x.id, x.seller, u.name, x.key, q, x.price, total, fee, inc]);
      var res = { success: true, wallet: wl, at: at, qty: q, total: total, key: x.key, left: left };
      txAdd(u.name, 'market', '交易所購買 ' + x.key, q, total, '金幣', '', b.txid, res);
      return res;
    });
  },
  mktDecline: function (b) { // 拒絕好友送來的交易：物品退回賣家的交易信箱
    var u = mktMe(b);
    return withLock(function () {
      var x = mktFind(b.id); if (!x || x.to !== u.name) throw new Error('找不到這筆好友交易');
      if (x.st !== '販售中') throw new Error('這筆交易已經結束了');
      mktSetSt(x, '已拒絕', x.n, ''); mboxAdd(x.seller, 'item', x.key, x.n, '好友沒有接受交易，退回物品'); mktDrop(u.name);
      return { success: true };
    });
  },
  mktWant: function (b) { // 發布求購：雲端先把金幣扣下來保管，有人賣給你時用這筆錢付款
    var u = mktMe(b), cfg = mktCfg(), key = String(b.key || ''), n = Math.round(+b.n || 0), price = Math.round(+b.price || 0), rule = mktRule(cfg, key);
    mktOpen(cfg, u);
    if (!rule.ok) throw new Error('這個物品不能在交易所交易');
    if (!(n >= 1 && n <= 99)) throw new Error('求購數量要在 1～99 之間');
    if (price < rule.min || price > rule.max) throw new Error('單價要在 ' + rule.min + '～' + rule.max + ' 金幣之間');
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      if (wantRows().filter(function (x) { return x.buyer === u.name && x.st === '求購中'; }).length >= MKT_WANT_MAX) throw new Error('同時最多 ' + MKT_WANT_MAX + ' 筆求購，先取消或等完成再發布');
      if (cfg.daily > 0 && mktToday(u.name) >= cfg.daily) throw new Error('今天的交易次數已經到上限（' + cfg.daily + ' 次），明天再來吧！');
      var w = getWallet(u.name), wl = walletOf(w), total = n * price;
      if (wl.starCoin < total) throw new Error('金幣不足（需要 ' + total + '，目前 ' + wl.starCoin + '）');
      wl.starCoin -= total;
      var at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, at, w, '交易所求購（保管）', b.txid, key + ' ×' + n);
      var id = uid(), now = new Date();
      sheet('want').appendRow([id, now, u.name, key, n, price, '求購中', n, now, '']);
      var res = { success: true, wallet: wl, at: at, id: id, key: key, n: n, total: total };
      txAdd(u.name, 'market', '交易所求購 ' + key, n, total, '金幣', '', b.txid, res);
      return res;
    });
  },
  mktWantCancel: function (b) { // 取消求購：還沒用掉的金幣退回交易信箱
    var u = mktMe(b);
    return withLock(function () {
      var x = wantFind(b.id); if (!x || x.buyer !== u.name) throw new Error('找不到這筆求購');
      if (x.st !== '求購中') throw new Error('這筆求購已經結束了');
      wantSetSt(x, '已取消', x.n, ''); if (x.n) mboxAdd(u.name, 'coin', x.key, x.n * x.price, '取消求購，退回保管的金幣');
      return { success: true };
    });
  },
  mktFill: function (b) { // 賣給求購：和上架一樣先存檔，雲端從存檔扣掉物品；物品給求購的人、金幣（扣手續費）給賣家，都放進交易信箱
    var u = mktMe(b), cfg = mktCfg(); mktOpen(cfg, u);
    return withLock(function () {
      var x = wantFind(b.id), q = Math.round(+b.qty || 0);
      if (!x || x.st !== '求購中') return { success: false, changed: true, message: '這筆求購已經結束了' };
      if (x.buyer === u.name) throw new Error('不能賣給自己的求購');
      if (x.price !== Math.round(+b.price || 0)) return { success: false, changed: true, message: '求購價格已經改變，請重新確認' };
      if (!(q >= 1)) throw new Error('數量不對');
      if (q > x.n) return { success: false, changed: true, message: '對方只要再買 ' + x.n + ' 個' };
      if (!mktRule(cfg, x.key).ok || mktBans()[x.buyer]) return { success: false, changed: true, message: '這筆求購目前不能交易' };
      if (!mktScopeOk(socCfg().scope, u.name, x.buyer)) throw new Error('目前只能和同班同學交易');
      if (socBlocked(socBlocks(), u.name, x.buyer)) throw new Error('沒辦法和這位玩家交易');
      var s = mktSync(u, b); if (s.conflict) return s;
      var data = s.data; rankSafe(u, data, false);
      var bw = mktBagUpdate(u, data, false) || mktBagRow(u.name);
      if (bw && bw.review) throw new Error(bw.review === '待審核' ? '你的背包最近一次增加很多道具，老師確認前暫時不能賣出' : '老師暫停了你的上架功能');
      var stl = mktStall(u.name, data); if (!stl.slots) throw new Error('掌握 ' + MKT_STALLS[1][0] + ' 個單字開了攤位才能賣東西（目前掌握 ' + stl.words + ' 個）');
      if (cfg.daily > 0 && mktToday(u.name) >= cfg.daily) throw new Error('今天的交易次數已經到上限（' + cfg.daily + ' 次），明天再來吧！');
      var have = mktGet(data, u.name, x.key); if (have < q) throw new Error('背包裡的數量不夠（目前 ' + have + ' 個）');
      mktPut(data, u.name, x.key, have - q); ledgSafe(function () { ledgAdd([{ name: u.name, k: 'item:' + x.key, d: -q, src: '賣給求購', bal: have - q }]); });
      var rev = s.rev + 1; writeSave(u.name, { rev: rev, data: data }); mktBagUpdate(u, data, true);
      var total = x.price * q, fee = Math.floor(total * cfg.fee / 100), inc = total - fee, left = x.n - q;
      wantSetSt(x, left ? '求購中' : '已完成', left, '');
      mboxAdd(x.buyer, 'item', x.key, q, '求購成功（向同學買到）');
      mboxAdd(u.name, 'coin', x.key, inc, '賣給求購 ' + q + ' 個（' + total + ' 金幣，手續費 ' + fee + '）');
      sheet('mtx').appendRow([uid(), new Date(), 'w:' + x.id, u.name, x.buyer, x.key, q, x.price, total, fee, inc]);
      return { success: true, rev: rev, key: x.key, n: q, inc: inc, left: left };
    });
  },
  mktPrice: function (b) { // 行情：某個物品最近 30 天每天的成交價（平均、最低、最高）和最近幾筆成交
    mktMe(b); var key = String(b.key || ''), cut = Date.now() - 30 * 864e5, days = {}, recent = [];
    mtxRows().forEach(function (t) {
      if (t.key !== key) return; var at = dmTime(t.at); if (at < cut) return;
      var d = ymd(new Date(at)), o = days[d] = days[d] || { d: d, sum: 0, n: 0, lo: t.price, hi: t.price };
      o.sum += t.price * t.n; o.n += t.n; o.lo = Math.min(o.lo, t.price); o.hi = Math.max(o.hi, t.price);
      recent.push({ at: at, n: t.n, price: t.price });
    });
    var list = Object.keys(days).sort().map(function (d) { var o = days[d]; return { d: d, avg: Math.round(o.sum / o.n), lo: o.lo, hi: o.hi, n: o.n }; });
    return { success: true, key: key, days: list, recent: recent.slice(-12).reverse(), rule: mktRule(mktCfg(), key) };
  },
  mktClaim: function (b) { // 領取交易信箱：物品由雲端寫進存檔（背包滿 999 個的部分留在信箱），金幣加進雲端錢包
    var u = mktMe(b);
    return withLock(function () {
      if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
      var box = mboxRows().filter(function (m) { return m.name === u.name && !m.got; }), out = { success: true, items: {}, coin: 0 }, mb = sheet('mbox');
      var items = box.filter(function (m) { return m.kind === 'item'; }), coins = box.filter(function (m) { return m.kind === 'coin'; });
      if (items.length) {
        var s = mktSync(u, b); if (s.conflict) return s;
        var data = s.data, changed = false; rankSafe(u, data, false); mktBagUpdate(u, data, false);
        items.forEach(function (m) {
          var have = mktGet(data, u.name, m.key), add = Math.min(m.n, MKT_ITEM_MAX - have);
          if (add <= 0) { out.full = true; return; }
          mktPut(data, u.name, m.key, have + add); out.items[m.key] = (out.items[m.key] || 0) + add; changed = true;
          ledgSafe(function () { ledgAdd([{ name: u.name, k: 'item:' + m.key, d: add, src: '交易信箱領取', bal: have + add }]); });
          if (add < m.n) { mb.getRange(m.row, 6).setValue(m.n - add); out.full = true; } else mb.getRange(m.row, 8).setValue(new Date());
        });
        if (changed) { out.rev = s.rev + 1; writeSave(u.name, { rev: out.rev, data: data }); mktBagUpdate(u, data, true); }
      }
      if (coins.length) {
        var w = getWallet(u.name), wl = walletOf(w);
        coins.forEach(function (m) { wl.starCoin += m.n; out.coin += m.n; mb.getRange(m.row, 8).setValue(new Date()); });
        out.at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, out.at, w, '交易信箱領取'); out.wallet = wl;
      }
      mktDrop(u.name);
      return out;
    });
  },
  adminMarket: function (b) { // 老師的交易管理：設定、上架、成交、異常、停權、攤位、資源流向
    var S = scopeCtx(gm(b, 'players')), ok = function (n) { return !S || S.has(n); };
    var ctx = socUsers(), nm = function (n) { return ctx.U[n] ? ctx.U[n].cn || n : n; }, L = mktRows().filter(function (x) { return ok(x.seller); }), W = wantRows().filter(function (x) { return ok(x.buyer); }), T = mtxRows().filter(function (t) { return ok(t.seller) || ok(t.buyer); }), td = ymd(new Date()), cfg = mktCfg(), bans = mktBans(), set = mktStallSet();
    var flows = {}, fl = function (n) { return !ok(n) ? {} : flows[n] = flows[n] || { name: n, charName: nm(n), buyN: 0, spent: 0, sellN: 0, income: 0, fee: 0 }; };
    T.forEach(function (t) { var a = fl(t.buyer); a.buyN += t.n; a.spent += t.total; var s = fl(t.seller); s.sellN += t.n; s.income += t.inc; s.fee += t.fee; });
    var wk = Date.now() - 7 * 864e5, pair = {}, flags = [];
    T.forEach(function (t) { if (dmTime(t.at) < wk) return; var k = t.seller + '>' + t.buyer, p = pair[k] = pair[k] || { seller: t.seller, sellerName: nm(t.seller), buyer: t.buyer, buyerName: nm(t.buyer), n: 0, total: 0 }; p.n++; p.total += t.total; });
    Object.keys(pair).forEach(function (k) { var p = pair[k]; if (p.n >= MKT_FLAG_PAIR || p.total >= cfg.warn) flags.push(p); });
    var box = mboxRows().filter(function (m) { return ok(m.name); }), today = T.filter(function (t) { return t.at && typeof t.at.getTime === 'function' && ymd(t.at) === td; });
    var bags = rows('bagw').filter(function (r) { return r[2] && ok(String(r[0])); }).map(function (r) { return { name: String(r[0]), charName: nm(String(r[0])), review: String(r[2]), at: iso(r[3]), counts: parse(String(r[1] || '')) || {} }; });
    return { success: true, cfg: cfg, base: MKT_BASE, stalls: MKT_STALLS, flags: flags, bags: bags,
      listings: L.slice(-400).reverse().map(function (x) { return { id: x.id, at: iso(x.at), seller: x.seller, sellerName: nm(x.seller), key: x.key, n: x.n, n0: x.n0, price: x.price, st: x.st, note: x.note, to: x.to, toName: x.to ? nm(x.to) : '' }; }),
      wants: W.slice(-400).reverse().map(function (x) { return { id: x.id, at: iso(x.at), buyer: x.buyer, buyerName: nm(x.buyer), key: x.key, n: x.n, n0: x.n0, price: x.price, st: x.st, note: x.note }; }),
      trades: T.slice(-500).reverse().map(function (t) { return { at: iso(t.at), seller: t.seller, sellerName: nm(t.seller), buyer: t.buyer, buyerName: nm(t.buyer), key: t.key, n: t.n, price: t.price, total: t.total, fee: t.fee, inc: t.inc }; }),
      flows: Object.keys(flows).map(function (k) { return flows[k]; }).sort(function (a, c) { return (c.spent + c.income) - (a.spent + a.income); }),
      bans: Object.keys(bans).filter(ok).map(function (n) { return { name: n, charName: nm(n), by: bans[n].by, at: bans[n].at, reason: bans[n].reason }; }),
      stallSet: Object.keys(set).filter(ok).map(function (n) { return { name: n, charName: nm(n), lv: set[n] }; }),
      players: Object.keys(ctx.U).filter(ok).map(function (n) { return { name: n, charName: ctx.U[n].cn, sid: ctx.U[n].sid }; }), scoped: !!S,
      stats: { open: L.filter(function (x) { return x.st === '販售中'; }).length, wants: W.filter(function (x) { return x.st === '求購中'; }).length, today: today.length, todayTotal: today.reduce(function (s, t) { return s + t.total; }, 0),
        fee: T.reduce(function (s, t) { return s + t.fee; }, 0), box: box.filter(function (m) { return !m.got; }).length, review: bags.filter(function (x) { return x.review === '待審核'; }).length } };
  },
  adminMarketSet: function (b) {
    var g = gm(b, 'players'); superOnly(g, '交易所設定');
    var old = mktCfg(), c = b.cfg || {}, it = c.items || {}, nw = { on: !!c.on, fee: Math.max(0, Math.min(30, Math.round(+c.fee || 0))),
      daily: Math.max(0, Math.min(500, Math.round(+c.daily || 0))), warn: Math.max(1000, Math.min(10000000, Math.round(+c.warn || 0))), items: {} };
    Object.keys(MKT_BASE).forEach(function (k) {
      var o = it[k] || {}, d = MKT_BASE[k], r = { on: o.on !== false, ref: Math.round(+o.ref || d[0]), min: Math.round(+o.min || d[1]), max: Math.round(+o.max || d[2]) };
      if (!(r.ref >= 1 && r.min >= 1 && r.max <= 10000000)) throw new Error('價格要是 1 以上的整數');
      if (r.min > r.max) throw new Error(k + ' 的最低價不能高於最高價');
      nw.items[k] = r;
    });
    PropertiesService.getScriptProperties().setProperty('MKT_CFG', JSON.stringify(nw));
    gmLog(g, '修改交易所設定', '星辰交易所', b.reason, old, nw);
    return { success: true, cfg: nw };
  },
  adminMarketDown: function (b) { // 下架違規商品：剩下的物品退回賣家的交易信箱
    var g = gm(b, 'players'), reason = cleanTxt(b.reason, 100).trim(); if (!reason) throw new Error('請填寫下架原因');
    return withLock(function () {
      var x = mktFind(b.id), S = scopeCtx(g);
      if (!x) { // 求購：保管的金幣退回求購的人
        var w = wantFind(b.id); if (!w) throw new Error('找不到這個上架商品'); needIn(S, w.buyer);
        if (w.st !== '求購中') throw new Error('這筆求購已經結束了');
        wantSetSt(w, '已下架', w.n, '老師下架：' + reason); if (w.n) mboxAdd(w.buyer, 'coin', w.key, w.n * w.price, '老師下架求購，退回金幣（' + reason + '）');
        gmLog(g, '下架交易所求購', w.buyer, reason, { 物品: w.key, 數量: w.n, 單價: w.price }, '');
        return { success: true };
      }
      needIn(S, x.seller); if (x.st !== '販售中') throw new Error('這個商品已經不在販售中了');
      if (x.to) mktDrop(x.to);
      mktSetSt(x, '已下架', x.n, '老師下架：' + reason); mboxAdd(x.seller, 'item', x.key, x.n, '老師下架，退回物品（' + reason + '）');
      gmLog(g, '下架交易所商品', x.seller, reason, { 物品: x.key, 數量: x.n, 單價: x.price }, '');
      return { success: true };
    });
  },
  adminMarketBan: function (b) { // 暫停或恢復玩家的交易權限（暫停時他上架的商品別人看不到也買不到）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    return withLock(function () {
      var m = mktBans(); if (b.on) m[u.name] = { by: g.name, at: new Date().toISOString(), reason: cleanTxt(b.reason, 100) }; else delete m[u.name];
      PropertiesService.getScriptProperties().setProperty('MKT_BAN', JSON.stringify(m));
      gmLog(g, b.on ? '暫停玩家交易' : '恢復玩家交易', u.name, b.reason, '', '');
      return { success: true };
    });
  },
  adminMarketStall: function (b) { // 指定玩家的攤位等級（空白：恢復依掌握單字數計算）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    var lv = b.lv === '' || b.lv == null ? null : Math.round(+b.lv);
    if (lv !== null && !(lv >= 0 && lv < MKT_STALLS.length)) throw new Error('攤位等級要在 0～' + (MKT_STALLS.length - 1) + ' 之間');
    var m = mktStallSet(); if (lv === null) delete m[u.name]; else m[u.name] = lv;
    PropertiesService.getScriptProperties().setProperty('MKT_STALL', JSON.stringify(m));
    gmLog(g, '設定攤位等級', u.name, b.reason, '', lv === null ? '依掌握單字數' : 'Lv.' + lv + ' ' + MKT_STALLS[lv][1]);
    return { success: true };
  },
  adminMarketBag: function (b) { // 背包審核：通過就可以上架；不通過就不能上架（之後還可以再通過）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    return withLock(function () {
      var sh = sheet('bagw'), v = sh.getDataRange().getValues(), row = 0;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === u.name) row = i + 1;
      if (!row) throw new Error('找不到這位玩家的背包紀錄');
      sh.getRange(row, 3).setValue(b.ok ? '' : '不通過');
      gmLog(g, b.ok ? '背包審核通過' : '背包審核不通過', u.name, b.reason || '', '', parse(String(v[row - 1][1] || '')) || '');
      return { success: true };
    });
  },
  /* ----- GM 降臨與世界廣播 ----- */
  gmStatus: function (b) { // GM 切換自己的狀態、顯示名稱（每位管理員都可以）
    var g = gm(b, 'dash');
    return withLock(function () {
      var m = gmStAll(), o = gmStOf(m, g.name), st = GM_STS[b.st] ? b.st : o.st, disp = b.disp != null ? cleanTxt(b.disp, 12).trim() || g.name : o.disp, now = Date.now();
      var online = now - o.seen < GM_ONLINE_MS, was = !!GM_SHOWN[o.st], will = !!GM_SHOWN[st], seen = o.seen;
      if (st !== o.st) {
        if (st === 'off' && was && online) bcAuto('gm_off', g.name, disp, '✦ 星辰管理者離開 ✦', GM_TITLE + ' ' + disp + ' 已離開學院，下次見！', 'purple');
        else if (st === 'maint') { var t = gmText('maint', disp); bcAuto('maint', g.name, disp, t[0], t[1], t[2]); }
        else if (will && was && online) { var t2 = gmText(st, disp); bcAuto('gm_st', g.name, disp, st === 'public' ? '✦ 星辰管理者 ✦' : t2[0], st === 'event' ? 'GM・' + disp + ' 開始主持活動囉！' : st === 'teach' ? 'GM・' + disp + ' 開始進行教學囉！' : 'GM・' + disp + ' 正在學院裡，歡迎各位冒險者！', t2[2]); }
        else if (will && !was) seen = 0; // 從隱身／離線改成公開：下一次在遊戲裡心跳時發登場通知
      }
      m[g.name] = { st: st, disp: disp, seen: seen, at: now }; gmStPut(m);
      if (st !== o.st || disp !== o.disp) gmLog(g, '切換 GM 狀態', g.name, '', { 狀態: GM_STS[o.st], 名稱: o.disp }, { 狀態: GM_STS[st], 名稱: disp });
      return { success: true, me: gmStOf(m, g.name), online: now - seen < GM_ONLINE_MS };
    });
  },
  adminBroadcasts: function (b) { // 世界廣播管理：紀錄、在線 GM、班級、玩家
    var g = gm(b, 'news'), S = scopeCtx(g), m = gmStAll(), now = Date.now(), cls = {}, names = {};
    if (S) S.cls.forEach(function (c) { cls[c] = 1; }); else rankRead().forEach(function (o) { if (o.cls) cls[o.cls] = 1; });
    rows('user').forEach(function (r) { if (!PERMS[r[4]] && (!S || S.has(r[0]))) names[String(r[0])] = String(r[7] || ''); });
    var v = bcSheet().getDataRange().getValues(), L = [];
    for (var i = Math.max(1, v.length - 300); i < v.length; i++) if (v[i][0] !== '') {
      var r = v[i], send = dmTime(r[2]) || dmTime(r[1]);
      if (S && String(r[14]) !== g.name) continue; // 教師只看自己發的廣播
      L.push({ id: String(r[0]), at: iso(r[1]), send: send, kind: String(r[3]), title: String(r[4]), body: String(r[5]), to: String(r[6]), color: String(r[7]), secs: +r[8] || 5,
        rw: parse(String(r[11] || '')) || [], keep: r[12] === true || String(r[12]).toUpperCase() === 'TRUE', st: String(r[13]) === '已取消' ? '已取消' : send > now ? '預約中' : '已發送', by: String(r[14]), byName: String(r[15]) });
    }
    return { success: true, list: L.reverse(), me: gmStOf(m, g.name), sts: GM_STS, title: GM_TITLE,
      gms: Object.keys(m).map(function (n) { var o = gmStOf(m, n); return { name: n, disp: o.disp, st: o.st, online: now - o.seen < GM_ONLINE_MS, seen: o.seen }; }),
      classes: Object.keys(cls).sort(), players: Object.keys(names).map(function (n) { return { name: n, charName: names[n] }; }), scoped: !!S };
  },
  adminBroadcast: function (b) { // 發送（或預約）世界廣播
    var g = gm(b, 'news'), c = b.bc || {}, title = cleanTxt(c.title, 40).trim(), body = cleanTxt(c.body, 300).trim(), to = '*';
    if (!title) throw new Error('請填寫廣播標題');
    if (c.target === 'cls') { var cl = [].concat(c.list || []).map(function (x) { return cleanTxt(x, 20).trim(); }).filter(String); if (!cl.length) throw new Error('請選擇班級'); to = 'cls:' + cl.join(','); }
    else if (c.target === 'users') { var us = [].concat(c.list || []).map(String).filter(function (n) { var u = findUser(n); return u && !PERMS[u.role]; }); if (!us.length) throw new Error('請選擇玩家'); to = 'u:' + us.join(','); }
    else if (c.target === 'guild') throw new Error('公會功能還沒有開放');
    var S = scopeCtx(g); if (S) { // 教師：只能發給自己負責的班級和學生；「全部玩家」＝自己負責的全部班級
      if (!S.cls.length) throw new Error('你還沒有負責的班級，請超級GM 先設定');
      if (to === '*') to = 'cls:' + S.cls.join(',');
      else if (to.indexOf('cls:') === 0 && to.slice(4).split(',').some(function (x) { return S.cls.indexOf(x) < 0; })) throw new Error('只能發給你負責的班級');
      else if (to.indexOf('u:') === 0 && to.slice(2).split(',').some(function (n) { return !S.has(n); })) throw new Error('只能發給你負責班級的學生');
    }
    var kind = BC_KINDS.indexOf(c.kind) >= 4 ? c.kind : 'msg', color = BC_COLORS.indexOf(c.color) >= 0 ? c.color : 'purple', secs = Math.max(3, Math.min(30, Math.round(+c.secs || 5)));
    var rw = [].concat(c.rewards || []).map(function (r) { return { k: String(r.k || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30), n: Math.max(0, Math.min(1000000, Math.round(+r.n || 0))) }; }).filter(function (r) { return r.k && r.n > 0; }).slice(0, 10);
    if (rw.length && !(PERMS[g.role] || []).some(function (p) { return p === 'mail'; })) throw new Error('你的身分不能附加獎勵');
    var now = new Date(), send = now;
    if (c.at) { send = new Date(c.at); if (isNaN(send.getTime())) throw new Error('預約時間格式不對'); if (send.getTime() < now.getTime() - 60000) throw new Error('預約時間已經過了'); if (send.getTime() > now.getTime() + 60 * 864e5) throw new Error('最多只能預約 60 天內'); }
    var disp = gmStOf(gmStAll(), g.name).disp, id = uid();
    withLock(function () { bcSheet().appendRow([id, now, send, kind, safe(title), safe(body), to, color, secs, !!c.sound, !!c.fx, rw.length ? JSON.stringify(rw) : '', c.keep !== false, '有效', g.name, safe(disp), '']); bcDrop(); });
    if (rw.length && send <= now) bcDue();
    if (send <= now) try { if (typeof fbBc === 'function') fbBc({ id: id, kind: kind, at: send }); } catch (e) { } // 即時層：老師寫的廣播只送訊號
    gmLog(g, send > now ? '預約世界廣播' : '發送世界廣播', to === '*' ? '全部玩家' : to, b.reason || '', '', { 標題: title, 內容: body, 時間: iso(send), 獎勵: rw });
    return { success: true, id: id, scheduled: send > now };
  },
  adminBroadcastCancel: function (b) { // 取消預約的廣播，或把已發送的廣播從系統頻道收回
    var g = gm(b, 'news');
    return withLock(function () {
      var v = bcSheet().getDataRange().getValues(), row = 0;
      for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(b.id)) row = i + 1;
      if (!row) throw new Error('找不到這則廣播');
      var r = v[row - 1]; if (String(r[13]) === '已取消') throw new Error('這則廣播已經取消了');
      if (String(r[14]) !== g.name && tScope(g) !== null) throw new Error('只能取消自己發的廣播');
      if (String(r[16] || '') && String(r[16]) !== '-') throw new Error('這則廣播的獎勵信已經寄出，請到「郵件與獎勵」收回信件後再取消');
      bcSheet().getRange(row, 14).setValue('已取消'); bcDrop();
      gmLog(g, '取消世界廣播', String(r[4]), b.reason || '', { 標題: r[4], 時間: iso(r[2]) }, '');
      return { success: true };
    });
  },
  /* ----- 全服在線人數 ----- */
  pres: function (b) { // 心跳：每個分頁每 15 秒一次；離開網頁時送 off
    var u = prAuth(b); if (!PERMS[u.role]) prBeat(u, b);
    if (b.off) return { success: true };
    var s = prSummary(), c = txCache(), wat = c ? +c.get('wat_' + u.name) || 0 : 0;
    return { success: true, on: s.n, reg: s.reg, gms: gmOnline(), wAt: wat };
  },
  onList: function (b) { // 在線冒險者名單：全部在線、我的好友（含離線和收到的邀請）、同班玩家
    var u = prAuth(b), s = prSummary(), dir = prDir(), staff = !!PERMS[u.role], cfg = socCfg(), scope = cfg.scope, act = cfg.act !== false, myCls = (dir[u.name] || {}).cls || '', B = socBlocks(), F = staff ? [] : socFriendRows(), onm = {};
    s.on.forEach(function (x) { onm[x.n] = x; });
    var vis = function (n) { return dir[n] && (n === u.name || (!socBlocked(B, u.name, n) && (staff || scope !== 'class' || (myCls && dir[n].cls === myCls)))); };
    var relOf = function (n) { var f = staff ? null : socRel(F, u.name, n); return !f ? '' : f.st === '好友' ? 'friend' : f.a === u.name ? 'out' : 'in'; };
    var card = function (n) { var d = dir[n], x = onm[n]; return { sid: d.sid, name: d.name, lv: d.lv, ch: d.ch, fr: frOf(n), cls: d.cls, title: d.title, on: !!x, st: !x ? 'off' : x.st === 'away' ? 'away' : act && x.pub ? x.st : 'on', me: n === u.name, rel: relOf(n) }; };
    var ord = function (a, c) { return (c.me ? 1 : 0) - (a.me ? 1 : 0) || (c.on ? 1 : 0) - (a.on ? 1 : 0) || (a.rel === 'in' ? -1 : 0) - (c.rel === 'in' ? -1 : 0) || (a.rel === 'friend' ? -1 : 0) - (c.rel === 'friend' ? -1 : 0) || c.lv - a.lv; };
    var list = s.on.filter(function (x) { return vis(x.n); }).map(function (x) { return card(x.n); }).sort(ord), friends = [], mates = [];
    if (!staff) {
      F.forEach(function (f) { if (f.a !== u.name && f.b !== u.name) return; var o = f.a === u.name ? f.b : f.a; if (!dir[o] || socBlocked(B, u.name, o)) return; if (f.st === '好友' || f.b === u.name) friends.push(card(o)); });
      if (myCls) Object.keys(dir).forEach(function (n) { if (n !== u.name && dir[n].cls === myCls && !socBlocked(B, u.name, n)) mates.push(card(n)); });
    }
    var mine = prRecs([u.name])[u.name];
    return { success: true, on: s.n, reg: s.reg, list: list.slice(0, 200), friends: friends.sort(ord), mates: mates.sort(ord).slice(0, 100), myCls: myCls, gms: gmOnline(), scope: scope, act: act, staff: staff, pub: !mine || mine.pub !== false };
  },
  socReportUser: function (b) { // 從在線名單檢舉玩家（沒有訊息內容）
    var u = socMe(b), reason = cleanTxt(b.reason, 100).trim() || '不適當的行為';
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid);
      if (t === u.name) throw new Error('不能檢舉自己');
      if (rows('report').some(function (r) { return String(r[2]) === u.name && String(r[3]) === t && !String(r[4] || '') && String(r[6]) === '待處理'; })) return { success: true, dup: true };
      sheet('report').appendRow([uid(), new Date(), u.name, t, '', safe(reason), '待處理', '', '', '[]']);
      return { success: true };
    });
  },
  adminOnline: function (b) { // GM 在線監控
    var S = scopeCtx(gm(b, 'players'));
    var s = prSummary(true), dir = prDir(), names = Object.keys(dir).filter(function (n) { return !S || S.has(n); }), R = prRecs(names), now = Date.now(), td = ymd(new Date()), rows0 = {}, cls = {};
    rows('onl').forEach(function (r) { if (dstr(r[0]) === td) rows0[String(r[1])] = { on: +r[2] || 0, study: +r[3] || 0, battle: +r[4] || 0, la: dmTime(r[5]) }; });
    var login = {}; rows('user').forEach(function (r) { if (!PERMS[r[4]] && (!S || S.has(r[0])) && r[6] instanceof Date && ymd(r[6]) === td) login[String(r[0])] = 1; });
    var players = names.map(function (n) {
      var d = dir[n], r = R[n], st = prLive(r, now), acc = r && r.day === td && r.acc ? r.acc : rows0[n] || { on: 0, study: 0, battle: 0 }, ss = r ? Object.keys(r.ss || {}).filter(function (k) { return now - r.ss[k].at <= PR_OFF_MS; }).length : 0;
      var c = d.cls || '（未分班）'; cls[c] = cls[c] || { cls: c, on: 0, total: 0, study: 0, battle: 0 }; cls[c].total++; if (st) { cls[c].on++; if (st === 'study') cls[c].study++; if (st === 'battle') cls[c].battle++; }
      return { name: n, charName: d.name, cls: d.cls, lv: d.lv, st: st || 'off', pub: !r || r.pub !== false, tabs: ss, la: (r && r.la) || (rows0[n] || {}).la || 0, today: { on: Math.round(acc.on), study: Math.round(acc.study), battle: Math.round(acc.battle) }, login: !!login[n] };
    }).sort(function (a, c) { return (c.st !== 'off') - (a.st !== 'off') || c.la - a.la; });
    var ON = S ? s.on.filter(function (x) { return S.has(x.n); }) : s.on, cnt = function (k) { return ON.filter(function (x) { return x.st === k; }).length; };
    return { success: true, scoped: !!S, stats: { on: S ? ON.length : s.n, reg: S ? names.length : s.reg, login: Object.keys(login).length, peak: S ? '—' : s.peak, peakDay: S ? '' : s.peakDay, study: cnt('study'), battle: cnt('battle'), shop: cnt('shop'), away: cnt('away') },
      classes: Object.keys(cls).sort().map(function (k) { return cls[k]; }), players: players, gms: (function () { var m = gmStAll(); return Object.keys(m).map(function (n) { var o = gmStOf(m, n); return { name: n, disp: o.disp, st: o.st, online: now - o.seen < GM_ONLINE_MS }; }); })(), sts: PR_STS, beat: 15, off: PR_OFF_MS / 1000 };
  },
  /* ----- 貨幣管理（GM） ----- */
  adminEconomy: function (b) { // 全部玩家的資源、經濟儀表板
    var S = scopeCtx(gm(b, 'players')), ok = function (n) { return !S || S.has(n); };
    var ws = {}, tot = {}, rk = {}, td = ymd(new Date()), wk = Date.now() - 7 * 864e5;
    Object.keys(RES_NAMES).forEach(function (k) { tot[k] = 0; });
    rows('wallet').forEach(function (r) { var w = {}; WALLET_KEYS.forEach(function (k, j) { w[k] = +r[walletColumn(k)] || 0; }); ws[String(r[0])] = w; });
    rankRead().forEach(function (o) { rk[o.name] = o; });
    var players = rows('user').filter(function (r) { return !PERMS[r[4]] && ok(String(r[0])); }).map(function (r) {
      var n = String(r[0]), w = ws[n] || {}, o = rk[n]; Object.keys(RES_NAMES).forEach(function (k) { tot[k] += +w[k] || 0; });
      return { name: n, charName: String(r[7] || ''), lv: (o && o.lv) || +r[8] || 1, cls: o ? o.cls : '', last: iso(r[6]), wallet: w, hasWallet: !!ws[n] };
    });
    var L = ledgRows(7).filter(function (x) { return ok(x.name); }), today = {}, src = {}, srcT = {}, odd = [];
    L.forEach(function (x) {
      var isT = ymd(new Date(x.at)) === td, s = x.src.split('・')[0];
      if (isT) { var t = today[x.k] = today[x.k] || { k: x.k, plus: 0, minus: 0 }; if (x.d > 0) t.plus += x.d; else t.minus -= x.d; }
      if (RES_NAMES[x.k]) { var key = x.k + '｜' + s, a = (isT ? srcT : src); [src, isT ? srcT : null].forEach(function (m) { if (!m) return; var o = m[key] = m[key] || { k: x.k, src: s, plus: 0, minus: 0, n: 0 }; if (x.d > 0) o.plus += x.d; else o.minus -= x.d; o.n++; }); }
      if (x.src === '未標示來源' && RES_NAMES[x.k] && x.d > (WALLET_WARN[x.k] || 1e9)) odd.push({ at: x.at, name: x.name, what: RES_NAMES[x.k] + ' +' + x.d, why: '未標示來源的大量增加' });
    });
    rows('log').forEach(function (r) { var t = dmTime(r[0]); if (t > wk && ok(String(r[4])) && ['錢包異常增加', '背包可疑增加', '排行榜可疑變動'].indexOf(String(r[3])) >= 0) odd.push({ at: t, name: String(r[4]), what: String(r[5]).slice(0, 120), why: String(r[3]) }); });
    var shop = {}; rows('tx').forEach(function (r) { if (String(r[2]) !== 'buy' || dmTime(r[0]) < wk || !ok(String(r[1]))) return; var k = String(r[3]), o = shop[k] = shop[k] || { what: k, q: 0, n: 0, cost: 0, cur: String(r[6]) }; o.q += +r[4] || 0; o.n++; o.cost += +r[5] || 0; });
    var T = mtxRows().filter(function (t) { return ok(t.seller) || ok(t.buyer); }), mk = { today: 0, todayTotal: 0, week: 0, weekTotal: 0, fee: 0 };
    T.forEach(function (t) { var at = dmTime(t.at); if (at > wk) { mk.week++; mk.weekTotal += t.total; mk.fee += t.fee; } if (ymd(new Date(at)) === td) { mk.today++; mk.todayTotal += t.total; } });
    var cards = { players: 0, total: 0 }; rankRead().forEach(function (o) { if (o.cards && ok(o.name)) { cards.players++; cards.total += o.cards; } });
    var sort = function (m) { return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, c) { return (c.plus + c.minus) - (a.plus + a.minus); }); };
    return { success: true, names: RES_NAMES, players: players, totals: tot, today: Object.keys(today).map(function (k) { return today[k]; }), sources: sort(src).slice(0, 40), sourcesToday: sort(srcT).slice(0, 40),
      shop: Object.keys(shop).map(function (k) { return shop[k]; }).sort(function (a, c) { return c.q - a.q; }).slice(0, 20), market: mk, odd: odd.sort(function (a, c) { return c.at - a.at; }).slice(0, 60), cards: cards,
      classes: Object.keys(players.reduce(function (m, p) { if (p.cls) m[p.cls] = 1; return m; }, {})).sort(), online: prSummary().on.filter(function (x) { return ok(x.n); }).length, scoped: !!S };
  },
  adminSrc: function (b) { // 貨幣來源檢查：玩家端回報的增加，每人每天加總（只看，不改任何資料）
    var S = scopeCtx(gm(b, 'players')), staff = {}; rows('user').forEach(function (r) { if (PERMS[r[4]]) staff[String(r[0])] = 1; });
    var days = Math.max(1, Math.min(30, Math.round(+b.days || 7)));
    var ok = function (n) { return !staff[n] && (!S || S.has(n)); };
    return Object.assign({ success: true, days: days, kind: b.kind === 'bag' ? 'bag' : '' }, (b.kind === 'bag' ? bagReport(ledgRows(days), days, ok) : srcReport(ledgRows(days), ok)));
  },
  adminLedger: function (b) { // 一位玩家（或全部）的資源紀錄、交易和消費紀錄
    var S = scopeCtx(gm(b, 'players'));
    var name = String(b.name || ''), k = String(b.k || ''), days = Math.max(1, Math.min(LEDG_KEEP_DAYS, Math.round(+b.days || 30)));
    if (name) needIn(S, name);
    var L = ledgRows(days).filter(function (x) { return (!name || x.name === name) && (!S || S.has(x.name)) && (!k || x.k === k || (k === 'item' && /^(item:|cards|card:|star$)/.test(x.k))); }).slice(0, 800);
    var out = { success: true, rows: L.map(function (x) { return { at: x.at, name: x.name, k: x.k, d: x.d, src: x.src, bal: x.bal, tx: x.tx, note: x.note, undo: /^GM調整/.test(x.src) && x.note.indexOf('（已撤銷）') < 0 && !!x.tx }; }) };
    if (name) {
      out.tx = txOf(name, 100);
      out.trades = mtxRows().filter(function (t) { return t.seller === name || t.buyer === name; }).slice(-60).reverse().map(function (t) { return { at: dmTime(t.at), side: t.seller === name ? '賣出' : '買入', key: t.key, n: t.n, price: t.price, total: t.total, fee: t.fee }; });
      var w = getWallet(name); out.wallet = w ? w.wallet : null;
    }
    return out;
  },
  adminWalletAdj: function (b) { // GM 增加、扣除或設定玩家的貨幣（一定要寫原因）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    var k = String(b.k || ''), mode = ['add', 'sub', 'set'].indexOf(b.mode) >= 0 ? b.mode : '', n = Math.round(+b.n), reason = cleanTxt(b.reason, 200).trim();
    if (!RES_NAMES[k]) throw new Error('沒有這種貨幣');
    if (!mode) throw new Error('請選擇增加、扣除或設定');
    if (!(n >= 0 && n <= 100000000) || (mode !== 'set' && !n)) throw new Error('數量要是 1 以上的整數');
    if (!reason) throw new Error('請填寫原因');
    return withLock(function () {
      var w = getWallet(u.name), wl = walletOf(w), before = wl[k];
      wl[k] = mode === 'add' ? before + n : mode === 'sub' ? before - n : n;
      if (wl[k] < 0) throw new Error('扣除後會變成負數（' + RES_NAMES[k] + '目前只有 ' + before + '）');
      if (wl[k] === before) throw new Error('數值沒有改變');
      var tx = 'gm' + uid(), at = Math.max(Date.now(), w ? w.at + 1 : 0), bo = {}, ao = {};
      putWallet(u.name, wl, at, w, 'GM調整・' + g.name, tx, reason);
      bo[RES_NAMES[k]] = before; ao[RES_NAMES[k]] = wl[k]; ao['交易編號'] = tx;
      gmLog(g, 'GM調整貨幣', u.name, reason, bo, ao);
      return { success: true, tx: tx, before: before, after: wl[k], wallet: wl };
    });
  },
  adminWalletUndo: function (b) { // 撤銷一筆 GM 調整（玩家已經用掉、餘額不夠時不能撤銷）
    var g = gm(b, 'players'), tx = String(b.tx || ''), reason = cleanTxt(b.reason, 200).trim();
    if (!tx) throw new Error('找不到這筆紀錄'); if (!reason) throw new Error('請填寫撤銷原因');
    return withLock(function () {
      var x = ledgRows(LEDG_KEEP_DAYS).filter(function (r) { return r.tx === tx && /^GM調整/.test(r.src); })[0];
      if (!x) throw new Error('找不到這筆 GM 調整（只能撤銷 ' + LEDG_KEEP_DAYS + ' 天內的）');
      if (x.note.indexOf('（已撤銷）') >= 0) throw new Error('這筆已經撤銷過了');
      needIn(scopeCtx(g), x.name);
      var w = getWallet(x.name), wl = walletOf(w), before = wl[x.k]; wl[x.k] = before - x.d;
      if (wl[x.k] < 0) throw new Error('玩家已經用掉一部分了，' + RES_NAMES[x.k] + '餘額不夠撤銷（目前 ' + before + '）');
      var tx2 = 'undo' + uid(), at = Math.max(Date.now(), w ? w.at + 1 : 0), bo = {}, ao = {};
      putWallet(x.name, wl, at, w, 'GM撤銷・' + g.name, tx2, reason + '（撤銷 ' + tx + '）');
      sheet('ledg').getRange(x.row, 8).setValue(safe(x.note + '（已撤銷）'));
      bo[RES_NAMES[x.k]] = before; ao[RES_NAMES[x.k]] = wl[x.k]; ao['撤銷的交易編號'] = tx;
      gmLog(g, '撤銷GM調整', x.name, reason, bo, ao);
      return { success: true, tx: tx2, after: wl[x.k] };
    });
  },
  adminGrant: function (b) { // 批量發放：全部玩家、目前在線、指定班級、指定玩家；用系統郵件送，每人只能領一次
    var g = gm(b, 'mail'), c = b.grant || {}, rw = cleanRw(c.rewards), reason = cleanTxt(b.reason, 200).trim();
    if (!rw.length) throw new Error('請設定要發放的獎勵');
    var to = grantTargets(c.target, c.list), S = scopeCtx(g);
    if (S) { // 教師：只發給自己負責班級的學生（「全部玩家」＝自己班上的全部學生）
      if (c.target === 'cls' && [].concat(c.list || []).some(function (x) { return S.cls.indexOf(String(x)) < 0; })) throw new Error('只能發給你負責的班級');
      if (c.target === 'users' && to.some(function (n) { return !S.has(n); })) throw new Error('只能發給你負責班級的學生');
      to = (to === '*' ? Object.keys(S.names) : to).filter(S.has);
    }
    if (to !== '*' && !to.length) throw new Error('沒有符合的玩家' + (c.target === 'online' ? '（目前沒有玩家在線）' : ''));
    var from = g.role === 'super' ? gmMailFrom(g.name) : GM_TITLE + '・' + gmStOf(gmStAll(), g.name).disp;
    var title = cleanTxt(c.title, 40).trim() || '🎁 ' + from + ' 的禮物', body = cleanTxt(c.body, 500).trim() || from + ' 送給你一份禮物，請收下！';
    var row = [uid(), to === '*' ? '*' : to.join(','), safe(title), safe(body), JSON.stringify(rw), c.end ? dstr(c.end) : '', new Date(), safe(from)];
    withLock(function () { mailAdd(row); });
    var n = to === '*' ? Object.keys(socUsers().U).length : to.length;
    gmLog(g, '批量發放獎勵', { all: '全部玩家', online: '在線玩家', cls: '班級：' + [].concat(c.list || []).join('、'), users: '指定玩家' }[c.target] || c.target, reason, '', { 信件id: row[0], 人數: n, 標題: title, 獎勵: rw, 對象: to === '*' ? '全部' : to });
    return { success: true, id: row[0], n: n };
  },
  adminGrants: function (b) { // 發放紀錄：每封獎勵信有多少人領了
    var S = scopeCtx(gm(b, ['mail', 'players']));
    var got = {}; rows('claim').forEach(function (r) { var id = String(r[1]); got[id] = (got[id] || 0) + 1; });
    var all = Object.keys(socUsers().U).length;
    return { success: true, me: S ? '' : gmMailFrom(b.username), list: readMails().filter(function (m) { return m.rewards.length && mailIn(S, m); }).slice(0, 100).map(function (m) { return { id: m.id, title: m.title, at: m.at, from: m.fromName, rewards: m.rewards, to: m.to === '*' ? '*' : m.to.length, got: got[m.id] || 0, total: m.to === '*' ? all : m.to.length, end: m.end }; }) };
  },
  /* ================= GM 管理中心 ================= */
  /* ----- 排行榜 ----- */
  rank: function (b) { // 玩家看排行榜：前 100 名＋自己的名次
    var u = auth(b), cat = RANK_CATS.indexOf(b.cat) >= 0 ? b.cat : 'level', per = ['week', 'month'].indexOf(b.per) >= 0 ? b.per : 'all', key = rankKey(per);
    try { rankRewards(); } catch (e) { }
    var list = rankCached(cat, per, key), mine = rankFind(u.name), cls = mine ? mine.cls : '';
    if (b.cls === 'mine') {
      var r = 0, last = null;
      list = !cls ? [] : list.filter(function (x) { return x.cls === cls; }).map(function (x, i) {
        var y = {}; Object.keys(x).forEach(function (k) { y[k] = x[k]; });
        if (!last || y.v !== last.v || y.v2 !== last.v2) r = i + 1; y.r = r; last = y; return y;
      });
    }
    var at = -1; list.forEach(function (x, i) { if (x.n === u.name) at = i; });
    var me = { staff: !!PERMS[u.role], pub: mine ? mine.pub : true, review: mine ? mine.review : '', cls: cls, title: mine ? mine.title : '', r: 0, v: 0, v2: 0, gap: 0 };
    if (at >= 0) {
      var x = list[at], up = at > 0 ? list[at - 1] : null;
      me.r = x.r; me.v = x.v; me.v2 = x.v2; me.name = x.name;
      if (up) me.gap = cat === 'level' && per === 'all' ? up.v2 - x.v2 : up.v - x.v;
    } else if (mine) { var v = rankVal(mine, cat, per, key); me.v = v[0]; me.v2 = v[1]; }
    return { success: true, cat: cat, per: per, key: key, total: list.length, me: me,
      list: list.slice(0, RANK_TOP).map(function (x) { var y = rankPublicRow(x); if (x.n === u.name) y.me = true; return y; }) };
  },
  rankPublic: function (b) { // 玩家自己決定要不要出現在排行榜
    var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不會出現在排行榜');
    return withLock(function () {
      var o = rankFind(u.name) || rankUpdate(u, loadSave(u.name).data, true);
      o.pub = !!b.on; rankWrite(o); rankBump();
      return { success: true, pub: o.pub };
    });
  },
  adminRank: function (b) { // 老師看排行榜：包含未公開、待審核的玩家，可以依班級篩選
    var S = scopeCtx(gm(b, 'players')), ok = function (n) { return !S || S.has(n); };
    var cat = RANK_CATS.indexOf(b.cat) >= 0 ? b.cat : 'level', per = ['week', 'month'].indexOf(b.per) >= 0 ? b.per : 'all', key = rankKey(per);
    var list = rankList(cat, per, key, true).filter(function (x) { return ok(x.n); }), rr = rankRead().filter(function (o) { return ok(o.name); }), cls = {}, names = {};
    rows('user').forEach(function (r) { if (!PERMS[r[4]] && ok(String(r[0]))) names[String(r[0])] = String(r[7] || ''); });
    if (S) S.cls.forEach(function (c) { cls[c] = 1; }); else rr.forEach(function (o) { if (o.cls) cls[o.cls] = 1; });
    if (b.cls) list = list.filter(function (x) { return x.cls === b.cls; });
    var have = {}; rr.forEach(function (o) { have[o.name] = o; });
    return { success: true, cat: cat, per: per, key: key, list: list, classes: Object.keys(cls).sort(),
      players: Object.keys(names).map(function (n) { var o = have[n]; return { n: n, name: names[n], cls: o ? o.cls : '', title: o ? o.title : '', pub: o ? o.pub : true, review: o ? o.review : '', lv: o ? o.lv : '' }; }),
      pending: rr.filter(function (o) { return o.review; }).map(function (o) { return { n: o.name, name: rankCharName(o, names), review: o.review, lv: o.lv, cards: o.cards, clear: o.clear, combo: o.combo, at: iso(new Date(o.at)) }; }),
      paid: { week: PropertiesService.getScriptProperties().getProperty('RANK_PAID_W') || '', month: PropertiesService.getScriptProperties().getProperty('RANK_PAID_M') || '' } };
  },
  adminRankReview: function (b) { // 待審核：通過就上榜；不通過就不上榜（之後還可以再通過）
    var g = gm(b, 'players');
    return withLock(function () {
      var o = rankFind(b.name); if (!o) throw new Error('找不到這位玩家的排行資料'); needIn(scopeCtx(g), o.name);
      var before = o.review; o.review = b.ok ? '' : '不上榜'; rankWrite(o); rankBump();
      gmLog(g, b.ok ? '排行榜審核通過' : '排行榜審核不通過', o.name, b.reason || '', { 狀態: before || '正常' }, { 狀態: o.review || '正常', 等級: o.lv, 卡片: o.cards, 通關: o.clear, 連擊: o.combo });
      return { success: true, review: o.review };
    });
  },
  adminRankSet: function (b) { // 設定班級或稱號（可以一次設定多位玩家）；沒有給的欄位不變
    var g = gm(b, 'players'), names = [].concat(b.names || b.name || []), done = [], sc = b.cls != null ? tScope(g) : null, S0 = scopeCtx(g);
    withLock(function () {
      names.forEach(function (n) {
        var u = findUser(n); if (!u || PERMS[u.role]) return;
        if (S0 && !S0.has(u.name)) return; // 教師只能設定自己班上的學生（班級、稱號都一樣）
        var o = rankFind(u.name) || rankUpdate(u, loadSave(u.name).data, true); if (!o) return;
        if (b.cls != null && sc !== null && (!inScope(sc, o.cls) || !inScope(sc, cleanTxt(b.cls, 20).trim()))) return; // 教師只能在自己負責的班級之間調整
        if (b.cls != null) o.cls = cleanTxt(b.cls, 20).trim();
        if (b.title != null) o.title = cleanTxt(b.title, 24).trim();
        rankWrite(o); done.push(u.name);
      });
    });
    if (!done.length) throw new Error('沒有可以設定的玩家');
    rankBump();
    gmLog(g, b.title != null ? '設定排行榜稱號' : '設定班級', done.join(','), b.reason || '', '', { 班級: b.cls, 稱號: b.title });
    return { success: true, names: done };
  },
  /* ----- 排行榜獎勵中心 ----- */
  adminRwd: function (b) {
    superOnly(gm(b, 'players'), '排行榜獎勵');
    var cfg = rwdCfg();
    return { success: true, cfg: cfg, auto: rwdTrigOn(), classes: rwdClasses(), cats: RANK_CATS, catNames: RANK_NAMES,
      next: cfg.sched.map(function (s) { return s.on && s.mode !== 'paused' ? (s.next || rwdNext(s) || '') : ''; }),
      keys: { wPrev: rwdPrevKey('week'), mPrev: rwdPrevKey('month'), wCur: rwdCurKey('week'), mCur: rwdCurKey('month') },
      records: rows('rwd').slice(-300).reverse().map(function (r) {
        return { id: String(r[0]), sid: String(r[1]), at: iso(r[2]), type: String(r[3]), cat: String(r[4]), key: String(r[5]), r: +r[6] || 0, n: String(r[7]), name: String(r[8]), rw: parse(String(r[9])) || [], title: String(r[10] || ''), st: String(r[11]), note: String(r[12] || '') };
      }) };
  },
  adminRwdSave: function (b) {
    var g = gm(b, 'players'); superOnly(g, '排行榜獎勵');
    var c = rwdCfg(), nw = b.cfg || {};
    withLock(function () {
      if (nw.rewards) c.rewards = nw.rewards;
      if (nw.cats) Object.keys(nw.cats).forEach(function (k) { c.cats[k] = Object.assign(c.cats[k] || {}, nw.cats[k] || {}); });
      if (nw.sched) c.sched = [].concat(nw.sched).map(function (s, i) { s.id = s.id || 's' + uid() + i; return s; });
      if (nw.titles) Object.assign(c.titles, nw.titles);
      if (nw.tpl) Object.assign(c.tpl, nw.tpl);
      if (nw.method === 'mail' || nw.method === 'wallet') c.method = nw.method;
      if (nw.titleDays !== undefined) c.titleDays = +nw.titleDays || 0;
      if (nw.minV !== undefined) c.minV = Math.max(0, +nw.minV || 0);
      if (nw.allowMulti !== undefined) c.allowMulti = nw.allowMulti !== false;
      rwdCfgSave(c);
      if (typeof nw.trig === 'boolean') rwdSetTrig(nw.trig);
      else if (c.sched.some(function (s) { return s.on && s.mode !== 'paused'; }) && !rwdTrigOn()) rwdSetTrig(true);
    });
    gmLog(g, '修改排行榜獎勵設定', '', b.reason || '', '', { 排程數: c.sched.length, 方式: c.method === 'wallet' ? '自動入帳' : '信箱領取', 雲端排程: rwdTrigOn() });
    return { success: true, cfg: c, auto: rwdTrigOn() };
  },
  adminRwdRun: function (b) { // 立即發放／預覽（dry 不實際發）；kind='settle' 正式結算同一期只發一次、'extra' 額外活動獎勵
    var g = gm(b, 'players'); superOnly(g, '排行榜獎勵');
    var per = ['week', 'month', 'all'].indexOf(b.per) >= 0 ? b.per : 'week';
    var key = per === 'all' ? '' : b.which === 'cur' ? rwdCurKey(per) : rwdPrevKey(per);
    var o = { cat: RANK_CATS.indexOf(b.cat) >= 0 ? b.cat : 'all', per: per, key: key, scope: b.scope || '',
      sid: b.kind === 'extra' ? 'x|' + uid() : 's|' + per + '|' + key, type: b.kind === 'extra' ? 'extra' : 'manual',
      lo: +b.lo || 0, hi: +b.hi || 0, dry: !!b.dry, titleOn: b.kind !== 'extra' };
    if (Array.isArray(b.rw) && b.rw.length) o.rw = [{ lo: o.lo || 1, hi: o.hi || 99, rw: b.rw }];
    var out = b.dry ? rwdRun(o, g) : withLock(function () { return rwdRun(o, g); });
    return { success: true, dry: !!b.dry, list: out.filter(function (x) { return x.r; }), skipped: out.filter(function (x) { return !x.r; }), key: key };
  },
  adminRwdRetry: function (b) { // 補發失敗的紀錄（同一筆重新寄信）
    var g = gm(b, 'players'); superOnly(g, '排行榜獎勵');
    var ids = [].concat(b.ids || b.id || []), sh = sheet('rwd'), v = sh.getDataRange().getValues(), n = 0;
    withLock(function () {
      for (var i = v.length - 1; i >= 1; i--) {
        if (ids.indexOf(String(v[i][0])) < 0 || String(v[i][11]) !== '失敗') continue;
        var rw = (parse(String(v[i][9])) || []).filter(function (r) { return r.k !== 'title'; });
        mailAdd([uid(), v[i][7], '🏆 排行榜獎勵（補發）', '親愛的冒險者：\n\n這是之前沒有順利送達的排行榜獎勵，現在補發給你，請收下！', JSON.stringify(rw), '', new Date(), '排行榜']);
        if (v[i][10]) rwdTitleGive(String(v[i][7]), String(v[i][10]), 'manual', +rwdCfg().titleDays || 0, null);
        sh.getRange(i + 1, 12, 1, 2).setValues([['補發成功', iso(new Date())]]); n++;
      }
    });
    if (n) { gmLog(g, '補發排行榜獎勵', ids.join(','), b.reason || '', '', { 補發: n }); rankBump(); }
    return { success: true, done: n };
  },
  adminList: function (b) {
    var S = scopeCtx(gm(b, ['shop', 'mail', 'news']));
    return { success: true, items: readItems(), mails: readMails().filter(function (m) { return mailIn(S, m); }), scoped: !!S, cls: S ? S.cls : rwdClasses(),
      news: readNews().filter(function (n) { return !S || n.to === '*' || n.cls.some(function (c) { return S.cls.indexOf(c) >= 0; }); }).map(function (n) { n.edit = newsIn(S, n); return n; }) };
  },
  adminSaveItems: function (b) {
    var g = gm(b, 'shop'), before = readItems();
    writeItems(b.items || []);
    gmLog(g, '修改商店商品', '星願商店', b.reason, { 商品數: before.length, 商品: before }, { 商品數: (b.items || []).length, 商品: readItems() });
    return { success: true };
  },
  adminSendMail: function (b) {
    var g = gm(b, 'mail'), m = b.mail || {}, S = scopeCtx(g);
    if (S) { // 教師：「全部玩家」＝自己班上的全部學生；收件人都要在自己負責的班級
      var tl = m.to === '*' ? Object.keys(S.names) : [].concat(m.to || []).map(String);
      if (tl.some(function (n) { return !S.has(n); })) throw new Error('只能寄給你負責班級的學生');
      if (!tl.length) throw new Error('你負責的班級還沒有學生');
      m.to = tl;
    }
    var row = [uid(), m.to === '*' ? '*' : [].concat(m.to || []).join(','), safe(m.title), safe(m.body), JSON.stringify(m.rewards || []), m.end || '', new Date(), g.role === 'super' ? safe(gmMailFrom(g.name)) : '老師'];
    withLock(function () { mailAdd(row); });
    var mo = mailObj(row);
    gmLog(g, '寄出訊息', m.to === '*' ? '全部玩家' : row[1], b.reason, '', mo);
    return { success: true, mail: mo };
  },
  adminSaveNews: function (b) {
    var g = gm(b, 'news'), n = b.news || {}, S = scopeCtx(g), cl = [].concat(n.cls || []).map(function (c) { return cleanTxt(c, 20).trim(); }).filter(String).filter(function (c, i, L) { return L.indexOf(c) === i; }).slice(0, 30);
    if (S) { // 教師：只能發給自己負責的班級（沒有選＝自己負責的全部班級）
      if (!S.cls.length) throw new Error('你還沒有負責的班級，請超級GM 先設定');
      if (!cl.length) cl = S.cls.slice();
      if (cl.some(function (c) { return S.cls.indexOf(c) < 0; })) throw new Error('只能發給你負責的班級');
    }
    if (n.to === 'cls' && !cl.length) throw new Error('請選擇班級');
    var to = S || n.to === 'cls' ? 'cls:' + cl.join(',') : '*';
    if (n.id) { var old = readNews().filter(function (x) { return x.id === String(n.id); })[0]; if (old && !newsIn(S, old)) throw new Error('這則公告不是只發給你負責的班級，只有超級GM 可以修改'); }
    var row = [n.id || uid(), safe(n.title), safe(n.body), n.start || '', n.end || '', !!n.pop, new Date(), to, g.name];
    withLock(function () { removeById('news', row[0]); mktHeadFix('news').appendRow(row); });
    var no = newsObj(row); if (!n.id && typeof ntPush === 'function') try { ntNews(newsObj(row)); } catch (e) { } no.edit = true;
    gmLog(g, '發布公告', n.title || '', b.reason, '', no);
    return { success: true, news: no };
  },
  adminDelete: function (b) {
    var k = b.kind === 'mails' ? 'mail' : b.kind === 'news' ? 'news' : '';
    if (!k) throw new Error('不能刪除這種資料');
    var g = gm(b, k), old = (k === 'mail' ? readMails() : readNews()).filter(function (x) { return x.id === String(b.id); })[0];
    if (k === 'mail' && old && !mailIn(scopeCtx(g), old)) throw new Error('這封信也寄給了其他班級的玩家，只有超級GM 可以收回');
    if (k === 'news' && old && !newsIn(scopeCtx(g), old)) throw new Error('這則公告不是只發給你負責的班級，只有超級GM 可以刪除');
    withLock(function () { removeById(k, b.id); });
    if (k === 'mail' && old) try { mailFbPull(old); } catch (e) { }
    gmLog(g, k === 'mail' ? '收回訊息' : '刪除公告', old ? old.title : b.id, b.reason, old || '', '');
    return { success: true };
  },
  adminStats: function (b) {
    var g = gm(b, 'dash'), S = scopeCtx(g);
    var today = ymd(new Date()), wk = Date.now() - 7 * 864e5, isDay = function (d) { return d instanceof Date && ymd(d) === today; };
    var us = rows('user').filter(function (r) { return !PERMS[r[4]] && (!S || S.has(r[0])); }), names = {}, sum = {};
    us.forEach(function (r) { names[String(r[0])] = 1; });
    WALLET_KEYS.forEach(function (k) { sum[k] = 0; });
    rows('wallet').forEach(function (r) { if (names[String(r[0])]) WALLET_KEYS.forEach(function (k, j) { sum[k] += +r[walletColumn(k)] || 0; }); });
    var st = readSettings();
    return { success: true, stats: {
      players: us.length,
      newToday: us.filter(function (r) { return isDay(r[5]); }).length,
      loginToday: us.filter(function (r) { return isDay(r[6]); }).length,
      active7: us.filter(function (r) { return r[6] instanceof Date && r[6].getTime() > wk; }).length,
      savedToday: us.filter(function (r) { return isDay(r[9]); }).length,
      claimsToday: rows('claim').filter(function (r) { return isDay(r[2]) && (!S || names[String(r[0])]); }).length,
      txToday: rows('tx').filter(function (r) { return isDay(r[0]) && (!S || names[String(r[1])]); }).length,
      liveNews: readNews().filter(inRange).length, mails: S ? readMails().filter(function (m) { return mailIn(S, m); }).length : rows('mail').length, wallet: sum
    }, settings: st, logs: S ? logsIn(g, S, 8) : readLogs(8), lastBackup: S ? '' : lastBackup(), scoped: !!S, myCls: S ? S.cls : null };
  },
  adminPlayers: function (b) {
    var S = scopeCtx(gm(b, 'players'));
    var ws = {}; rows('wallet').forEach(function (r) { var w = {}; WALLET_KEYS.forEach(function (k, j) { w[k] = +r[walletColumn(k)] || 0; }); ws[String(r[0])] = w; });
    return { success: true, scoped: !!S, players: rows('user').filter(function (r) { return !S || S.has(r[0]); }).map(function (r) {
      return { name: String(r[0]), role: r[4] || 'player', created: iso(r[5]), last: iso(r[6]), charName: String(r[7] || ''), lv: r[8] || '', saved: iso(r[9]), wallet: ws[String(r[0])] || null };
    }) };
  },
  adminPlayer: function (b) {
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家'); needIn(scopeCtx(g), u.name);
    var sv = loadSave(u.name), w = getWallet(u.name), pf = playerFolder(u.name, false);
    return { success: true, name: u.name, role: u.role, data: sv.data, rev: sv.rev, at: sv.at, wallet: w ? w.wallet : null,
      claims: rows('claim').filter(function (r) { return String(r[0]) === u.name; }).length, folder: pf ? pf.getUrl() : '', tx: txOf(u.name, 30) };
  },
  adminSavePlayer: function (b) { // 修改玩家：一定要寫原因；存檔版本 +1，玩家下次檢查時會改用這份
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
    var reason = String(b.reason || '').trim(); if (!reason) throw new Error('請填寫修改原因'); needIn(scopeCtx(g), u.name);
    return withLock(function () {
      var sv = loadSave(u.name), set = {}, w0 = getWallet(u.name), old0 = JSON.parse(JSON.stringify(sv.data));
      Object.keys(b.set || {}).forEach(function (k) { if (ownKey(k, u.name)) set[k] = b.set[k] === null ? null : String(b.set[k]); });
      var d = diffSave(u.name, sv.data, set);
      if (b.wallet) {
        var ow = w0 ? w0.wallet : {}, nb = {}, na = {};
        WALLET_KEYS.forEach(function (k) { var o = Math.round(+ow[k] || 0), n = Math.max(0, Math.round(+b.wallet[k] || 0)); if (o !== n) { nb[k] = o; na[k] = n; } });
        if (Object.keys(nb).length) { d.before.wallet = nb; d.after.wallet = na; d.n++; }
      }
      if (!d.n) return { success: true, rev: sv.rev, nochange: true };
      Object.keys(set).forEach(function (k) { if (set[k] === null) delete sv.data[k]; else sv.data[k] = set[k]; });
      sv.rev = (sv.rev || 0) + 1; writeSave(u.name, sv); rankSafe(u, sv.data, true); mktBagSafe(u, sv.data, true);
      if (d.after.wallet) putWallet(u.name, b.wallet, Math.max(Date.now(), (w0 || { at: 0 }).at + 1), w0, 'GM修改玩家・' + g.name, '', reason);
      ledgSafe(function () { ledgItems(u.name, old0, sv.data, 'GM修改玩家・' + g.name, '', true); });
      gmLog(g, '修改玩家資料', u.name, reason, d.before, d.after);
      return { success: true, rev: sv.rev };
    });
  },
  adminResetPassword: function (b) {
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
    if (u.name === g.name) throw new Error('自己的密碼請按右上角的「改密碼」');
    if (PERMS[u.role] && g.role !== 'super') throw new Error('只有超級GM 可以重設管理員的密碼');
    if (!PERMS[u.role]) needIn(scopeCtx(g), u.name);
    var pw = String(b.password || ''); if (pw.length < 6) throw new Error('密碼至少需要 6 個字元');
    lkSetPw(u, pw, ''); lgClear(u); // 清掉登入：玩家要用新密碼重新登入
    gmLog(g, '重設密碼', u.name, b.reason, '', '已設定新密碼（紀錄不保存密碼）');
    return { success: true };
  },
  adminLoginUnlock: function (b) { // 玩家連續輸錯密碼被暫停：GM 直接解除（不改密碼）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
    if (PERMS[u.role] && g.role !== 'super') throw new Error('只有超級GM 可以解除管理員的登入限制');
    if (!PERMS[u.role]) needIn(scopeCtx(g), u.name);
    var was = lgClear(u); if (was) gmLog(g, '解除登入限制', u.name, b.reason, '', '');
    return { success: true, was: was };
  },
  adminDeletePlayer: function (b) { // 不直接刪掉：先把帳號、錢包、存檔封存到「備份/已刪除玩家」
    var g = gm(b, 'playerDelete'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
    if (PERMS[u.role]) throw new Error('管理員帳號請先在「帳號權限」改成一般玩家再刪除');
    var file;
    withLock(function () {
      var w = getWalletSheet(u.name), sv = loadSaveSheet(u.name), ur = sheet('user').getRange(u.row, 1, 1, HEAD.user.length).getValues()[0];
      var arc = { 封存時間: new Date().toISOString(), 操作: g.name, 原因: b.reason || '', account: { name: u.name, role: u.role, created: iso(ur[5]), last: iso(ur[6]), charName: ur[7], lv: ur[8] },
        wallet: w ? w.wallet : null, claims: Object.keys(gotSet(u.name)), save: sv };
      file = subFolder(backupFolder(), '已刪除玩家').createFile(u.name + '_' + stamp() + '.json', JSON.stringify(arc), MimeType.PLAIN_TEXT);
      if (w) sheet('wallet').deleteRow(w.row);
      var sh = sheet('claim'), v = sh.getDataRange().getValues();
      for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === u.name) sh.deleteRow(i + 1);
      sheet('user').deleteRow(findUser(u.name).row); removeById('rank', u.name); try { txCache().remove('au_' + u.name); } catch (e) { }
      mktGone(u.name);
      ['friend', 'block'].forEach(function (k) { var s2 = sheet(k), v2 = s2.getDataRange().getValues(); for (var j = v2.length - 1; j >= 1; j--) if (String(v2[j][0]) === u.name || String(v2[j][1]) === u.name) s2.deleteRow(j + 1); });
      var pf = playerFolder(u.name, false); if (pf) pf.setTrashed(true);
      if (typeof dsMirror === 'function') dsMirror('gone', u.name); // 星語雲端資料庫：資料保留，只標記帳號已刪除
      gmLog(g, '刪除玩家帳號', u.name, b.reason, { 角色: ur[7], 等級: ur[8], 錢包: arc.wallet, 封存檔: file.getName() }, '');
    });
    return { success: true, archive: file.getUrl() };
  },
  /* ----- 帳號權限 ----- */
  adminStaff: function (b) {
    gm(b, 'staff');
    return { success: true, roles: ROLES, perms: PERMS, staff: rows('user').filter(function (r) { return PERMS[r[4]]; }).map(function (r) {
      return { name: String(r[0]), role: r[4], created: iso(r[5]), last: iso(r[6]) };
    }) };
  },
  adminSetRole: function (b) {
    var g = gm(b, 'staff'), u = findUser(b.name), role = String(b.role || '');
    if (!u) throw new Error('找不到這個帳號');
    if (!ROLES[role]) throw new Error('沒有這種身分');
    if (u.name === g.name) throw new Error('不能修改自己的身分');
    if (u.role === 'super' && role !== 'super' && rows('user').filter(function (r) { return r[4] === 'super'; }).length < 2) throw new Error('至少要保留一位超級GM');
    var old = u.role || 'player';
    sheet('user').getRange(u.row, 5).setValue(role);
    try { txCache().removeAll(['au_' + u.name, 'pr_dir', 'pr_sum']); } catch (e) { }
    gmLog(g, '修改身分', u.name, b.reason, ROLES[old] || old, ROLES[role]);
    return { success: true };
  },
  adminCreateStaff: function (b) {
    var g = gm(b, 'staff'), name = String(b.name || '').trim(), pw = String(b.password || ''), role = String(b.role || '');
    if (!validName(name)) throw new Error('帳號需為 2-16 字（英文、數字、底線或中文）');
    if (pw.length < 6) throw new Error('密碼至少需要 6 個字元');
    if (!PERMS[role]) throw new Error('請選擇管理員身分');
    return withLock(function () {
      if (findUser(name)) throw new Error('此帳號已被使用');
      var salt = Utilities.getUuid();
      sheet('user').appendRow([name, salt, pwNew(salt, pw), '', role, new Date(), '']);
      gmLog(g, '建立管理員帳號', name, b.reason, '', ROLES[role]);
      return { success: true };
    });
  },
  adminPw: function (b) { return pwAdmin(b); }, // 密碼保護（檢查、試轉、開啟、暫停）
  /* ----- 操作紀錄 ----- */
  adminLogs: function (b) { var g = gm(b, 'logs'), S = scopeCtx(g); return { success: true, scoped: !!S, logs: S ? logsIn(g, S, +b.limit || 500) : readLogs(+b.limit || 500) }; },
  /* ----- 備份與還原 ----- */
  adminBackup: function (b) {
    var g = gm(b, 'backup'), f = makeBackup(g.name, 'manual');
    gmLog(g, '手動備份', f.getName(), b.reason, '', { 檔案: f.getName(), 大小: f.getSize() });
    return { success: true, backup: fileInfo(f) };
  },
  adminBackups: function (b) {
    gm(b, 'backup');
    var out = [], it = backupFolder().getFiles();
    while (it.hasNext()) { var f = it.next(); if (/\.json$/.test(f.getName())) out.push(fileInfo(f)); }
    out.sort(function (x, y) { return y.name.replace(/^\D+/, '').localeCompare(x.name.replace(/^\D+/, '')); });
    return { success: true, backups: out, auto: autoBackupOn() };
  },
  adminBackupInfo: function (b) { // 讀出備份裡有哪些玩家，給還原視窗用
    gm(b, 'backup'); var snap = readBackup(b.id);
    return { success: true, at: snap.at, by: snap.by, players: Object.keys(snap.saves || {}), items: (snap.sheets.item || []).length - 1, news: (snap.sheets.news || []).length - 1, mails: (snap.sheets.mail || []).length - 1 };
  },
  adminRestore: function (b) { // 只還原選擇的部分；全服設定還原不會動到玩家的存檔與學習紀錄
    var g = gm(b, 'backup'), snap = readBackup(b.id), part = String(b.part || ''), reason = String(b.reason || '').trim();
    if (!reason) throw new Error('請填寫還原原因');
    var SHEET_PART = { shop: ['item', '商店商品'], news: ['news', '公告'], mail: ['mail', '訊息'], settings: ['setting', '系統設定'] };
    return withLock(function () {
      if (SHEET_PART[part]) {
        var k = SHEET_PART[part][0], vals = (snap.sheets[k] || []).slice(1), before = rows(k).length;
        replaceRows(k, vals.map(reviveRow));
        gmLog(g, '從備份還原' + SHEET_PART[part][1], snap.name || b.id, reason, { 筆數: before }, { 筆數: vals.length, 備份時間: snap.at });
        return { success: true };
      }
      if (part === 'player') {
        var name = String(b.name || ''), u = findUser(name), from = (snap.saves || {})[name];
        if (!u) throw new Error('目前沒有「' + name + '」這個帳號（已刪除的玩家請看「已刪除玩家」封存檔）');
        if (!from) throw new Error('這份備份裡沒有「' + name + '」的存檔');
        if (!from.data || !Object.keys(from.data).length) throw new Error('這份備份裡「' + name + '」的存檔是空白的，不能用來還原');
        var cur = typeof svCurFix === 'function' ? svCurFix(name) : loadSave(name), w0 = getWallet(name), wrow = (snap.sheets.wallet || []).filter(function (r) { return String(r[0]) === name; })[0];
        if (Object.keys(cur.data || {}).length) subFolder(backupFolder(), '復原前保留').createFile(name + '_' + stamp() + '.json', JSON.stringify({ rev: cur.rev, sq: cur.sq, at: cur.at, data: cur.data, wallet: w0 ? w0.wallet : null }), MimeType.PLAIN_TEXT); // 覆蓋前先留一份目前的存檔和錢包；留不成就丟錯，不會往下覆蓋
        writeSave(name, { rev: (cur.rev || 0) + 1, data: from.data || {}, keep: '還原前：' + reason.slice(0, 40) });
        var nw = null;
        if (wrow) { nw = {}; WALLET_KEYS.forEach(function (k, j) { nw[k] = +wrow[walletColumn(k)] || 0; }); putWallet(name, nw, Math.max(Date.now(), (w0 || { at: 0 }).at + 1), w0, '從備份還原・' + g.name, '', reason); }
        gmLog(g, '從備份還原玩家', name, reason, { 存檔時間: cur.at, 錢包: w0 ? w0.wallet : null }, { 備份時間: snap.at, 存檔時間: from.at, 錢包: nw });
        return { success: true };
      }
      throw new Error('請選擇要還原的項目');
    });
  },
  /* ----- 遊戲設定（卡牌／道具／召喚）：草稿 → 確認發布 → 玩家自動讀取 ----- */
  adminTower: function (b) { // GM：試煉塔玩家紀錄與排行榜（最高樓層高者在前；同樓層先到者在前）
    var S = scopeCtx(gm(b, ['content', 'players']));
    var by = {};
    rows('tw').forEach(function (r) {
      if (S && !S.has(r[0])) return;
      var nm = String(r[0]), o = by[nm] = by[nm] || { name: nm, best: 0, got: 0, at: '', coin: 0, gem: 0 }, fl = +r[1] || 0, src = String(r[3]);
      if (src === 'GM設定') { if (fl !== o.best) o.at = iso(r[2]); o.best = fl; }
      else if (fl > o.best) { o.best = fl; o.at = iso(r[2]); }
      if (src === '首通') { o.got++; o.coin += +r[4] || 0; o.gem += +r[5] || 0; }
    });
    var list = Object.keys(by).map(function (k) { var o = by[k]; o.titles = twTitlesOf(o.best); return o; })
      .sort(function (a, c) { return c.best - a.best || (a.at < c.at ? -1 : a.at > c.at ? 1 : 0); });
    return { success: true, list: list };
  },
  adminTowerSet: function (b) { // GM：改玩家的最高樓層（已領過的首通獎勵仍記錄為已領，不會重複發）
    var u = gm(b, ['content', 'players']);
    return withLock(function () {
      var name = String(b.name || '').trim(), n = Math.round(+b.best);
      if (!name || !findUser(name)) throw new Error('找不到這個玩家');
      needIn(scopeCtx(u), name);
      if (!(n >= 0 && n <= 100)) throw new Error('樓層要在 0～100 之間');
      var before = twState(name).best;
      sheet('tw').appendRow([name, n, new Date(), 'GM設定', 0, 0, 0, 0, '', '', '']);
      gmLog(u, '試煉塔紀錄', name, cleanTxt(b.reason || '調整最高樓層', 100), { best: before }, { best: n });
      return { success: true, best: n };
    });
  },
  adminCfgGet: function (b) { gm(b, CFG_PERMS); return { success: true, draft: cfgRead('草稿.json'), pub: cfgPub(), hist: cfgHist() }; },
  adminCfgSave: function (b) {
    var u = gm(b, CFG_PERMS), d = cleanCfg(b.draft);
    if (studyOnly(u)) d = mergeStudy(cleanCfg(cfgRead('草稿.json') || cfgPub()), d, u); // 只能改自己負責的部分（教師：教材題庫；美術：圖片版面）
    d.savedAt = new Date().toISOString(); d.savedBy = b.username;
    cfgWrite('草稿.json', d); return { success: true, draft: d };
  },
  adminCfgPublish: function (b) {
    var g = gm(b, CFG_PERMS), reason = String(b.reason || '').trim();
    if (!reason) throw new Error('請填寫發布原因');
    return withLock(function () {
      var old = cfgPub(), nw = cleanCfg(b.draft || cfgRead('草稿.json'));
      if (studyOnly(g)) nw = mergeStudy(cleanCfg(old), nw, g); // 只會發布自己負責的部分
      var d = cfgDiff(old, nw);
      if (!d.n) throw new Error('草稿和目前的正式版一樣，沒有需要發布的修改');
      nw.ver = Math.max(Date.now(), (+old.ver || 0) + 1); nw.at = new Date().toISOString(); nw.by = g.name; nw.reason = reason;
      var dr = studyOnly(g) ? mergeStudy(cleanCfg(cfgRead('草稿.json') || nw), nw, g) : nw;
      cfgWrite('正式.json', nw); cfgWrite('草稿.json', dr);
      var hf = subFolder(cfgFolder(), '歷史');
      hf.createFile('正式版_' + stamp() + '.json', JSON.stringify(nw), MimeType.PLAIN_TEXT);
      var list = [], it = hf.getFiles(); while (it.hasNext()) list.push(it.next());
      list.sort(function (x, y) { return y.getName().localeCompare(x.getName()); });
      list.slice(100).forEach(function (x) { x.setTrashed(true); });
      PropertiesService.getScriptProperties().setProperty('CFG_VER', String(nw.ver));
      try { CacheService.getScriptCache().remove('cfgpub'); } catch (e) { }
      gmLog(g, '發布遊戲設定', d.n + ' 項修改', reason, d.before, d.after);
      return { success: true, pub: nw, draft: dr };
    });
  },
  /* ----- 圖片管理：上傳到「遊戲設定/圖片」，任何人都能用網址看（遊戲要顯示） ----- */
  adminImgList: function (b) {
    gm(b, 'images'); var out = [], it = imgFolder().getFiles();
    while (it.hasNext()) { var f = it.next(); if (!f.isTrashed || !f.isTrashed()) out.push(imgInfo(f)); }
    out.sort(function (x, y) { return String(y.at).localeCompare(String(x.at)); });
    return { success: true, images: out };
  },
  adminImgUpload: function (b) {
    var g = gm(b, 'images'), ext = IMG_MIME[b.mime], data = String(b.data || '');
    if (!ext) throw new Error('只能上傳 PNG、JPG、WebP、GIF 圖片');
    if (!data || data.length > 11000000) throw new Error('圖片太大了（最多 8MB）');
    var name = cleanTxt(b.name || 'image', 60).replace(/[\\/:*?"|]/g, '_').replace(/\.[a-z0-9]+$/i, '') + '.' + ext, bytes;
    try { bytes = Utilities.base64Decode(data); } catch (e) { throw new Error('圖片資料錯誤'); }
    var f = imgFolder().createFile(Utilities.newBlob(bytes, b.mime, name)), warn = '';
    try { f.setDescription(g.name); } catch (e) { }
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { warn = '雲端硬碟不允許「知道連結的人都能查看」，玩家可能看不到這張圖：請到雲端硬碟手動把「遊戲設定/圖片」資料夾設成知道連結的人都能查看'; }
    gmLog(g, '上傳圖片', name, '', '', { 檔案: name, 大小: Math.round(bytes.length / 1024) + ' KB' });
    return { success: true, image: imgInfo(f), warn: warn };
  },
  adminImgDelete: function (b) {
    var g = gm(b, 'images'), f;
    try { f = DriveApp.getFileById(String(b.id)); } catch (e) { throw new Error('找不到這張圖片'); }
    if (!inImgFolder(f)) throw new Error('這個檔案不在圖片資料夾裡');
    var used = imgUsedIn(f.getId()); if (used.length) throw new Error('這張圖片還在' + used.join('和') + '裡使用，請先改掉再刪除');
    var nm = f.getName(); f.setTrashed(true);
    gmLog(g, '刪除圖片', nm, '', { 檔案: nm }, '');
    return { success: true };
  },
  adminLearn: function (b) { // 學習紀錄：全部玩家（或一位）的單字熟練度和星數
    var g = gm(b, 'learn'), sc = tScope(g), cm = sc === null ? null : clsOfAll(); // 教師只看得到自己負責班級的學生
    var list = rows('user').filter(function (r) { return (!PERMS[r[4]] || r[4] === 'player') && (sc === null || inScope(sc, cm[String(r[0])])); }).map(function (r) { return { name: String(r[0]), charName: String(r[7] || ''), last: iso(r[6]) }; });
    if (b.name) list = list.filter(function (x) { return x.name === String(b.name); });
    return { success: true, players: list.map(function (x) { var l = learnOf(x.name); l.charName = x.charName; l.last = x.last; return l; }) };
  },
  adminCfgHist: function (b) { // 讀出某一個歷史版本（載入到編輯器當草稿，按發布才會生效）
    gm(b, CFG_PERMS); var f;
    try { f = DriveApp.getFileById(String(b.id)); } catch (e) { throw new Error('找不到這個版本'); }
    var ps = f.getParents(), hid = subFolder(cfgFolder(), '歷史').getId(), ok = false;
    while (ps.hasNext()) if (ps.next().getId() === hid) ok = true;
    if (!ok) throw new Error('這個檔案不是遊戲設定的歷史版本');
    return { success: true, cfg: parse(f.getBlob().getDataAsString()) };
  },
  /* ----- 系統設定 ----- */
  adminSettings: function (b) { gm(b, 'settings'); return { success: true, settings: readSettings(), auto: autoBackupOn(), roles: ROLES, perms: PERMS }; },
  adminSaveSettings: function (b) {
    var g = gm(b, 'settings'), old = readSettings(), s = b.settings || {};
    var nw = { maint: !!s.maint, msg: String(s.msg || old.msg).slice(0, 200) };
    var mr = findSettingRow('維護模式'), tr = findSettingRow('維護訊息');
    if (mr) sheet('setting').getRange(mr, 2).setValue(nw.maint);
    if (tr) sheet('setting').getRange(tr, 2).setValue(safe(nw.msg));
    if (typeof s.auto === 'boolean' && s.auto !== autoBackupOn()) setAutoBackup(s.auto);
    gmLog(g, '修改系統設定', '系統設定', b.reason, { 維護模式: old.maint, 維護訊息: old.msg }, { 維護模式: nw.maint, 維護訊息: nw.msg, 自動備份: autoBackupOn() });
    return { success: true, settings: readSettings(), auto: autoBackupOn() };
  }
};

/* ================= 帳號 ================= */
function validName(u) { return /^[A-Za-z0-9_一-鿿]{2,16}$/.test(String(u || '')); }
function hash(salt, pw) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pw, Utilities.Charset.UTF_8).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
function findUser(name) {
  var v = sheet('user').getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) return { row: i + 1, name: String(v[i][0]), salt: v[i][1], hash: v[i][2], token: v[i][3], role: v[i][4], sid: String(v[i][11] || ''), dev: String(v[i][12] || '').split(' ').filter(String) };
  return null;
}
/* ---------- 限制猜密碼（2026/12/31） ----------
   同一個帳號連續輸錯 LG_MAX 次要等 1 分鐘；之後每再錯 LG_MORE 次，延長成 5 分鐘、15 分鐘（最多 15 分鐘）。登入成功就重新計算，6 小時沒有再輸錯也會歸零。
   登入成功過的裝置各自計算，其他裝置合在一起算：同學在別台電腦故意輸錯，不會鎖住玩家平常用的裝置。
   次數只放在快取，不改玩家的存檔、錢包和密碼。登入和跨站綁定（星語跨站世界.gs）都用 lgAuth */
var LG_MAX = 5, LG_MORE = 3, LG_WAIT = [60, 300, 900], LG_KEEP = 21600, LG_DEV = 8, LG_COL = 13;
function lgKey(name, dv) { return 'lg_' + (dv || 'x') + '_' + String(name).slice(0, 60); }
function lgDv(b) { var d = String(b.dv || ''); return /^[a-z0-9]{6,24}$/.test(d) ? d : ''; }
function lgGet(k) { var c = txCache(), h = c && c.get(k); return h ? parse(h) : null; }
function lgLeft(k) { var o = lgGet(k); return o ? Math.max(0, (+o.u || 0) - Date.now()) : 0; }
function lgMsg(ms) { return '密碼輸入錯誤太多次，請等 ' + (ms > 60000 ? Math.ceil(ms / 60000) + ' 分鐘' : Math.ceil(ms / 1000) + ' 秒') + '後再試。忘記密碼請告訴老師'; }
function lgFail(name, k, real) { // 記一次輸錯，回傳 { n：連續幾次, ms：要等多久 }
  var c = txCache(), l = null, ok = false, o = { n: 0, u: 0 }; if (!c) return { n: 0, ms: 0 };
  try { l = LockService.getUserLock(); ok = l.tryLock(1500); } catch (e) { } // 同時送很多次也要一次一次算；不用全站鎖，不會擋到別人存檔
  try {
    o = lgGet(k) || o; o.n = (+o.n || 0) + 1; var over = o.n - LG_MAX;
    if (over >= 0 && over % LG_MORE === 0) o.u = Date.now() + LG_WAIT[Math.min(LG_WAIT.length - 1, over / LG_MORE)] * 1000;
    c.put(k, JSON.stringify(o), LG_KEEP);
  } catch (e) { } finally { if (ok) l.releaseLock(); }
  if (real && o.n === LG_MAX + LG_MORE * (LG_WAIT.length - 1)) try { gmLog({ name: '系統', role: '' }, '登入連續失敗', name, '連續輸錯 ' + o.n + ' 次密碼，暫停 15 分鐘', '', ''); } catch (e) { }
  return { n: o.n, ms: Math.max(0, o.u - Date.now()) };
}
/** 檢查帳號密碼：正確回傳帳號，錯誤就丟錯。帳號不存在也一樣計算，不讓人用這個分辨帳號存不存在 */
function lgAuth(b, msg) {
  var name = String(b.username || '').trim(), u = findUser(name), d = lgDv(b), k = lgKey(name, u && u.dev.indexOf(d) >= 0 ? d : ''), left = lgLeft(k);
  if (left > 0) throw new Error(lgMsg(left));
  if (u && pwOk(u, String(b.password || ''))) { try { txCache().remove(k); } catch (e) { } try { pwPass(u); } catch (e) { } return u; } // 轉換失敗不影響登入，下次再轉
  var f = lgFail(name, k, !!u); if (f.ms > 0) throw new Error(lgMsg(f.ms));
  throw new Error(msg + (f.n >= LG_MAX - 2 && f.n < LG_MAX ? '（再錯 ' + (LG_MAX - f.n) + ' 次就要等 1 分鐘）' : ''));
}
function lgLearn(u, b) { // 登入成功：記住這台裝置（隨機編號，不含個資），最多 LG_DEV 台
  var d = lgDv(b); if (!d || u.dev.indexOf(d) >= 0) return; var sh = sheet('user');
  if (sh.getMaxColumns && sh.getMaxColumns() < LG_COL) sh.insertColumnsAfter(sh.getMaxColumns(), LG_COL - sh.getMaxColumns());
  if (!sh.getRange(1, LG_COL).getValue()) sh.getRange(1, LG_COL).setValue(HEAD.user[LG_COL - 1]);
  sh.getRange(u.row, LG_COL).setValue([d].concat(u.dev).slice(0, LG_DEV).join(' '));
}
function lgClear(u) { // 解除限制；回傳原本有沒有被限制
  var ks = [''].concat(u.dev).map(function (d) { return lgKey(u.name, d); }), was = ks.some(function (k) { return lgLeft(k) > 0; }); try { txCache().removeAll(ks); } catch (e) { } return was;
}
function register(b) {
  var u = String(b.username || '').trim(), pw = String(b.password || '');
  if (!validName(u)) throw new Error('帳號需為 2-16 字（英文、數字、底線或中文）');
  if (pw.length < 6) throw new Error('密碼至少需要 6 個字元');
  if (TEACHER_ACCOUNTS.indexOf(u) >= 0) throw new Error('此帳號名稱不能使用');
  var st = readSettings(); if (st.maint) throw new Error('🛠 ' + st.msg);
  return withLock(function () {
    if (findUser(u)) throw new Error('此帳號已被使用');
    var salt = Utilities.getUuid(), token = Utilities.getUuid();
    sheet('user').appendRow([u, salt, pwNew(salt, pw), lkNew(token), 'player', new Date(), new Date()]);
    try { socUsers(); } catch (e) { } // 發星語 ID
    try { txCache().removeAll(['pr_dir', 'pr_sum']); } catch (e) { } // 註冊人數馬上更新
    return { success: true, username: u, token: token };
  });
}
function login(b) {
  var t0 = Date.now();
  var u = lgAuth(b, '帳號或密碼錯誤');
  if (!PERMS[u.role]) { var st = readSettings(); if (st.maint) throw new Error('🛠 ' + st.msg); }
  var token = Utilities.getUuid();
  lkEdit(u, 400, false, function (L, row, sh) { sh.getRange(row, 7).setValue(new Date()); return [lkNew(token)].concat(lkNorm(L, u.role)).slice(0, LK_MAX); }); // 最多 5 台裝置同時登入
  try { lgLearn(u, b); } catch (e) { } // 記不住也不能影響登入
  var title = ''; try { title = (rankFind(u.name) || {}).title || ''; } catch (e) { }
  var out = { success: true, username: u.name, token: token, role: u.role || 'player', perms: PERMS[u.role] || [], title: title };
  if (b.pack === 1 && !PERMS[u.role]) loginPack(u, out, b.bg === 1); // 新版網頁：錢包和 Firebase 憑證一起帶回去，少跑兩趟
  try { fbuHit('lg_n'); fbuHit('lg_ms', Date.now() - t0); } catch (e) { }
  return out;
}
/** 登入時順便準備好的東西。任何一項拿不到就不放，網頁會照原本的方式另外要；絕對不能因此登入失敗，也不能把「讀不到」當成沒有錢包 */
function loginPack(u, out, bg) { // bg：網頁會在進入遊戲後自己呼叫 fbAuth 做好友整理
  try { // 上次登出送來、還沒記進試算表的錢包變動要先算進去；全站鎖忙碌就不等，讓網頁之後再讀
    var k = 'SVL_' + u.sid, late = typeof svLateWallet === 'function' && u.sid && svLateKeys().some(function (x) { return x === k || x.indexOf(k + '_') === 0; });
    if (!late || withLockTry(1500, function () { svLateWallet(u); return true; })) { var w = getWallet(u.name); if (w && w.wallet) out.w = { wallet: w.wallet, at: w.at }; }
  } catch (e) { }
  try { // 好友關係每 6 小時要整份整理一次，比較久：不在登入時做。新版網頁先拿憑證（sync＝進入遊戲後再請雲端整理），舊版網頁照原本的方式呼叫 fbAuth
    var tc = txCache(), done = !!(tc && tc.get(typeof ntPush === 'function' ? 'soc_m_ok2' : 'soc_m_ok'));
    if (done || bg) { var f = fbAuthOut(u, true); if (!done && f.claims.soc) f.sync = 1; out.fb = f; }
  } catch (e) { }
}
/* ---------- 登入憑證（2026/12/31） ----------
   「帳號」分頁第 4 欄：每台裝置一筆，用空格隔開。只存雜湊碼，看得到試算表也不能拿去登入。
     #雜湊碼~d天數    使用中；天數＝最後使用日（1970 年起算的第幾天，台北時間），一天最多改一次。太久沒用就失效：玩家 LK_DAYS 天、管理員 LK_STAFF 天
     #雜湊碼~x分鐘    已經登出；過了這個時間才失效（LK_BYE 分鐘），讓登出前還在路上的存檔送得完
     沒有 # 的        更新前留下的憑證：照樣可以用，下次使用時換成新格式 */
var LK_DAYS = 30, LK_STAFF = 7, LK_BYE = 10, LK_MAX = 5;
function lkHash(t) { return '#' + hash('tok', t).slice(0, 32); }
function lkDay() { return Math.floor((Date.now() + 288e5) / 864e5); }
function lkNew(t) { return lkHash(t) + '~d' + lkDay(); }
function lkLive(e, role) { // 這筆憑證還有沒有效
  if (e.charAt(0) !== '#') return true; var m = /~([dx])(\d+)$/.exec(e); if (!m) return false;
  return m[1] === 'x' ? Date.now() / 60000 < +m[2] : lkDay() - +m[2] <= (role && PERMS[role] ? LK_STAFF : LK_DAYS);
}
function lkFind(u, t) { // 找出這個憑證在表上的那一筆；沒有或失效就回傳 ''
  t = String(t || ''); if (!t || t.charAt(0) === '#') return ''; // 不能直接拿表上的雜湊碼當憑證
  var L = String(u.token || '').split(' ').filter(String), h = ''; if (L.indexOf(t) >= 0) return t;
  for (var i = 0; i < L.length; i++) if (L[i].charAt(0) === '#') { h = h || lkHash(t); if (L[i].split('~')[0] === h) return lkLive(L[i], u.role) ? L[i] : ''; }
  return '';
}
function lkNorm(L, role) { // 丟掉失效的、舊格式換新；使用中的排前面
  L = L.filter(function (e) { return lkLive(e, role); }).map(function (e) { return e.charAt(0) === '#' ? e : lkNew(e); });
  var bye = function (e) { return /~x\d+$/.test(e); }; return L.filter(function (e) { return !bye(e); }).concat(L.filter(bye));
}
/** 改第 4 欄：拿一把小鎖（不占全站鎖），重讀最新的內容再改，兩台裝置同時登入不會互相蓋掉。need：拿不到鎖就不改 */
function lkEdit(u, ms, need, fn) {
  var l = null, ok = false; try { l = LockService.getUserLock(); ok = l.tryLock(ms); } catch (e) { } if (need && !ok) return false;
  try {
    var sh = sheet('user'), row = u.row, r = sh.getRange(row, 1, 1, 4).getValues()[0];
    if (String(r[0]) !== u.name) { var v = findUser(u.name); if (!v) return false; row = v.row; r = [v.name, v.salt, v.hash, v.token]; } // 前面有帳號被刪除，列數變了
    var L = fn(String(r[3] || '').split(' ').filter(String), row, sh, r); if (L) sh.getRange(row, 4).setValue(L.join(' '));
    SpreadsheetApp.flush(); try { txCache().remove('au_' + u.name); } catch (e) { } return true;
  } finally { if (ok) l.releaseLock(); }
}
function lkMark(u, t, ms, need, to) { var h = lkHash(t); return lkEdit(u, ms, need, function (L) { return L.map(function (e) { return (e === t || e.split('~')[0] === h) && !/~x\d+$/.test(e) ? to : e; }); }); }
function lkBye(u, t) { t = String(t); return lkMark(u, t, 3000, false, lkHash(t) + '~x' + (Math.floor(Date.now() / 60000) + LK_BYE)); }
function lkSetPw(u, pw, keep) { // 換密碼：只留 keep 這台裝置的登入，其他裝置都要重新登入
  var salt = Utilities.getUuid(); if (!lkEdit(u, 3000, false, function (L, row, sh) { sh.getRange(row, 2, 1, 3).setValues([[salt, pwNew(salt, pw), keep ? lkNew(keep) : '']]); })) throw new Error('找不到這個帳號');
}
/* ---------- 密碼保護（2026/12/31） ----------
   「帳號」分頁第 3 欄有兩種格式，兩種都能登入：
     舊：SHA-256(salt:密碼)
     新：v2$密鑰編號$HMAC-SHA256(舊的雜湊碼, 密鑰)　密鑰只在指令碼屬性 PW_KEY 和私人雲端硬碟，試算表外洩也很難用它猜密碼
   預設不開（PW_MODE 不是 on）：一律照舊格式寫。開啟後，玩家登入、改密碼時才逐一換成新格式；暫停後已轉換的照樣能登入。
   已經有人轉換後，不能換回看不懂新格式的舊程式。私人雲端硬碟的「PW_DIRN」資料夾不能刪除或分享。 */
var PW_DIRN = '星語密碼保護（請勿分享或刪除）', PW_KEYF = '密鑰備份.json', PW_DAY = 864e5, PW_KM = '';
function pwProps() { return PropertiesService.getScriptProperties(); }
function pwIs2(h) { return String(h).slice(0, 3) === 'v2$'; }
function pwKid(key) { return hash('pwk', key).slice(0, 8); }
function pwHmac(h, key) { return Utilities.computeHmacSha256Signature(String(h), key).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
function pwMode() { return pwProps().getProperty('PW_MODE') === 'on'; }
function pwSt() { return parse(pwProps().getProperty('PW_ST')) || {}; }
function pwStSet(o) { pwProps().setProperty('PW_ST', JSON.stringify(Object.assign(pwSt(), o))); }
function pwDir(make) { // 雲端硬碟最外層的私人資料夾（不放在試算表旁邊，免得跟著一起被分享）
  var p = pwProps(), id = p.getProperty('PW_DIR'); if (id) try { var d = DriveApp.getFolderById(id); if (!d.isTrashed()) return d; } catch (e) { }
  var it = DriveApp.getRootFolder().getFoldersByName(PW_DIRN), f = it.hasNext() ? it.next() : make ? DriveApp.getRootFolder().createFolder(PW_DIRN) : null; if (f) p.setProperty('PW_DIR', f.getId()); return f;
}
function pwPrivate(x) { return String(x.getSharingAccess()) === String(DriveApp.Access.PRIVATE) && !x.getEditors().length && !x.getViewers().length; }
function pwKeyFile() { var d = pwDir(false), it = d && d.getFilesByName(PW_KEYF); while (it && it.hasNext()) { var o = parse(it.next().getBlob().getDataAsString()); if (o && /^[0-9a-f]{64}$/.test(o.key)) return o.key; } return ''; }
/** 取密鑰。kid：要哪一把。指令碼屬性不見時，從私人雲端硬碟的備份自動補回來；找不到就回傳 '' */
function pwKey(kid) {
  if (PW_KM && (!kid || pwKid(PW_KM) === kid)) return PW_KM;
  var p = pwProps(), k = p.getProperty('PW_KEY') || ''; if (k && (!kid || pwKid(k) === kid)) return (PW_KM = k);
  if (!kid) return ''; try { var f = pwKeyFile(); if (f && pwKid(f) === kid) { if (!k) p.setProperty('PW_KEY', f); return (PW_KM = f); } } catch (e) { } return '';
}
function pwSeal(h, kid) { var key = pwKey(kid); return key ? 'v2$' + pwKid(key) + '$' + pwHmac(h, key) : ''; } // 舊的雜湊碼 → 新格式
function pwOk(u, pw) { // 密碼對不對（兩種格式）
  var h = hash(u.salt, pw), s = String(u.hash); if (!pwIs2(s)) return h === s;
  var x = pwSeal(h, s.split('$')[1]); if (!x) throw new Error('密碼保護的密鑰暫時讀不到，請告訴老師。你的密碼和遊戲進度都沒有遺失'); return x === s;
}
function pwNew(salt, pw) { var h = hash(salt, pw); return pwMode() ? pwSeal(h) || h : h; } // 新密碼要寫進表的內容
function pwUp(u) { // 把一個帳號換成新格式（密碼不變）。重讀最新的內容，剛好被改過就不動
  if (pwIs2(u.hash)) return true; var x = pwSeal(u.hash), done = false; if (!x) return false;
  lkEdit(u, 1500, true, function (L, row, sh, r) { if (String(r[2]) === String(u.hash) && String(r[1]) === String(u.salt)) { sh.getRange(row, 3).setValue(x); done = true; } }); return done;
}
function pwPass(u) { // 密碼正確之後
  if (pwIs2(u.hash)) { if (/^test_/.test(u.name)) { var s = pwSt(); if (s.test === u.name && !s.testOk) pwStSet({ testOk: Date.now() }); } return; }
  if (pwMode()) pwUp(u);
}
function pwUsers() { var v = sheet('user').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (String(v[i][0])) out.push({ row: i + 1, name: String(v[i][0]), salt: String(v[i][1]), hash: String(v[i][2]), role: String(v[i][4] || 'player'), sid: String(v[i][11] || '') }); return out; }
function pwBkRead() { var id = pwSt().bk; if (!id) return null; var o = parse(DriveApp.getFileById(id).getBlob().getDataAsString()); if (!o || !Array.isArray(o.list)) throw new Error('帳號備份讀不出來'); return o; }
/** 備份「帳號」分頁的密碼欄位到私人資料夾，讀回來核對。已經轉換的帳號，從上一份備份帶著原本的雜湊碼（還原用） */
function pwBackup() {
  var L = pwUsers(), P = {}, prev = L.some(function (x) { return pwIs2(x.hash); }) ? pwBkRead() : null; if (prev) prev.list.forEach(function (x) { P[x.name] = x; });
  var o = { at: new Date().toISOString(), note: '密碼欄位備份：只有原本的雜湊碼，沒有密碼。請勿分享', list: L.map(function (x) { var q = P[x.name], old = pwIs2(x.hash) ? q && q.salt === x.salt && q.old && pwSeal(q.old, x.hash.split('$')[1]) === x.hash ? q.old : '' : x.hash; return { name: x.name, role: x.role, sid: x.sid, salt: x.salt, hash: x.hash, old: old }; }) };
  var s = JSON.stringify(o), f = pwDir(true).createFile('帳號備份_' + stamp() + '.json', s, MimeType.PLAIN_TEXT); if (f.getBlob().getDataAsString() !== s) throw new Error('帳號備份讀回來不一致'); if (!pwPrivate(f)) throw new Error('帳號備份不是私人檔案');
  pwStSet({ bk: f.getId(), bkAt: Date.now(), bkN: o.list.length }); return o.list.length;
}
function pwCheck() { // 檢查與備份：每一項都通過才能往下做。不會改任何帳號
  var out = [], good = true, step = function (t, fn) { var r; try { r = fn(); } catch (e) { r = '失敗：' + noKey(e.message || e); } var ok = r === true || r && r.ok; if (!ok) good = false; out.push([!!ok, t + (r && r.ok ? '：' + r.ok : r === true ? '' : '：' + (r || '沒有通過'))]); return ok; }, p = pwProps();
  step('加密計算正確', function () { return pwHmac('what do ya want for nothing?', 'Jefe') === '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843'; });
  step('跨站世界是新版', function () { return typeof XW_LOCK === 'number' && XW_LOCK >= 2 || '請更新「星語跨站世界」'; });
  step('私人資料夾', function () { return pwPrivate(pwDir(true)) || '資料夾被分享了，請改成只有自己看得到'; });
  step('密鑰', function () { return withLock(function () {
    var k = p.getProperty('PW_KEY') || '', f = pwKeyFile(), used = pwUsers().filter(function (x) { return pwIs2(x.hash); });
    if (!k && f) p.setProperty('PW_KEY', k = f); if (!k) { if (used.length) return '找不到原本的密鑰，不能重新產生'; k = hash(Utilities.getUuid() + Utilities.getUuid(), Utilities.getUuid() + Utilities.getUuid()); p.setProperty('PW_KEY', k); }
    PW_KM = ''; if (f && f !== k) return '雲端硬碟的備份和目前的密鑰不同'; if (!f) pwDir(true).createFile(PW_KEYF, JSON.stringify({ note: '密碼保護的密鑰備份。請勿分享或刪除', at: new Date().toISOString(), key: k }), MimeType.PLAIN_TEXT);
    if (pwKeyFile() !== k || p.getProperty('PW_KEY') !== k) return '密鑰讀回來不一致'; var it = pwDir(false).getFilesByName(PW_KEYF); if (!pwPrivate(it.next())) return '密鑰備份不是私人檔案'; return used.every(function (x) { return x.hash.split('$')[1] === pwKid(k); }) || '有帳號用的是另一把密鑰';
  }); });
  if (good) step('帳號備份', function () { return { ok: withLock(pwBackup) + ' 個帳號，已讀回核對' }; });
  pwStSet({ ok: good ? Date.now() : 0 }); return { ok: good, list: out };
}
function pwAdmin(b) {
  var g = gm(b, 'staff'), op = String(b.op || 'get'), s = pwSt(), now = Date.now(), fresh = s.ok && now - s.ok < PW_DAY, r = { success: true }; if (g.role !== 'super') throw new Error('只有超級GM 可以使用');
  if (op === 'check') { Object.assign(r, pwCheck()); gmLog(g, '密碼保護：檢查與備份', '', '', '', r.ok ? '通過' : '沒有通過'); }
  else if (op === 'test') {
    var u = /^test_/.test(String(b.name || '')) ? findUser(b.name) : null; if (!u) throw new Error('請輸入 test_ 開頭的測試帳號'); if (PERMS[u.role]) throw new Error('請用一般玩家的測試帳號'); if (!fresh) throw new Error('請先做「檢查與備份」');
    if (!pwUp(u)) throw new Error('帳號正在使用中，請再按一次'); pwStSet({ test: u.name, testOk: 0 }); gmLog(g, '密碼保護：轉換測試帳號', u.name, '', '', '');
  } else if (op === 'on') {
    if (b.confirm !== '開啟') throw new Error('請輸入「開啟」確認'); if (!fresh) throw new Error('請先重新做「檢查與備份」'); if (!s.testOk) throw new Error('請先用測試帳號重新登入一次，確認正常'); var c = pwCheck(); if (!c.ok) throw new Error('檢查沒有通過，沒有開啟：' + c.list.filter(function (x) { return !x[0]; })[0][1]);
    pwProps().setProperty('PW_MODE', 'on'); if (!s.onAt) pwStSet({ onAt: now }); gmLog(g, '密碼保護：開啟', '', '', '', '');
  } else if (op === 'off') { pwProps().deleteProperty('PW_MODE'); gmLog(g, '密碼保護：暫停', '', '', '', ''); }
  else if (op === 'batch') { // 轉換還沒登入過的帳號：一次做 20 秒，由網頁接著叫
    if (!pwMode()) throw new Error('要先開啟才能轉換其他帳號'); if (b.confirm !== '全部轉換') throw new Error('請輸入「全部轉換」確認'); if (!+b.more) { withLock(pwBackup); gmLog(g, '密碼保護：轉換其餘帳號', '', '', '', ''); }
    r.done = 0; pwUsers().filter(function (x) { return !pwIs2(x.hash) && /^[0-9a-f]{64}$/.test(x.hash); }).every(function (x) { if (pwUp(x)) r.done++; return Date.now() - now < 20000; });
  } else if (op === 'rollback') { // 還原成舊格式（要退回舊程式之前用）：密碼沒改過的帳號原封不動還原；開啟後才改過密碼的沒有舊格式可以還原，列出來
    if (pwMode()) throw new Error('請先暫停'); if (b.confirm !== '還原') throw new Error('請輸入「還原」確認'); var B = {}, bk = pwBkRead(); if (!bk) throw new Error('找不到帳號備份'); bk.list.forEach(function (x) { B[x.name] = x; }); r.done = 0; r.left = [];
    pwUsers().forEach(function (x) { if (!pwIs2(x.hash)) return; var q = B[x.name], ok = q && q.old && q.salt === x.salt && pwSeal(q.old, x.hash.split('$')[1]) === x.hash, hit = false; if (ok) lkEdit(x, 3000, true, function (L, row, sh, c) { if (String(c[2]) === x.hash) { sh.getRange(row, 3).setValue(q.old); hit = true; } }); if (hit) r.done++; else r.left.push(x.name); }); gmLog(g, '密碼保護：還原舊格式', r.done + ' 個', '', '', r.left.length ? '沒有還原：' + r.left.slice(0, 30).join('、') : '');
  } else if (op !== 'get') throw new Error('沒有這個操作');
  var U = pwUsers(); s = pwSt(); r.st = { on: pwMode(), n: U.length, v2: U.filter(function (x) { return pwIs2(x.hash); }).length, ok: !!(s.ok && now - s.ok < PW_DAY), at: s.ok || 0, bkAt: s.bkAt || 0, bkN: s.bkN || 0, test: s.test || '', testOk: s.testOk || 0, onAt: s.onAt || 0 }; return r; // 不回傳密鑰、備份位置
}
var PW_COMMON = ['123456', '1234567', '12345678', '123456789', '1234567890', '654321', '123123', '123321', '112233', 'password', 'password1', 'qwerty', 'qwerty123', 'abc123', 'abcdef', 'abc12345', 'a123456', 'a12345678', 'iloveyou', '1qaz2wsx'];
function pwBad(u, pw) { // 新密碼的規則；可以用就回傳 ''
  var n = PERMS[u.role] ? 8 : 6; if (pw.length < n) return '新密碼至少需要 ' + n + ' 個字元'; if (pw.length > 64) return '新密碼最多 64 個字元'; if (pw !== pw.trim()) return '新密碼的開頭和結尾不能有空格';
  if (pw.toLowerCase() === u.name.toLowerCase()) return '新密碼不能和帳號一樣'; if (PW_COMMON.indexOf(pw.toLowerCase()) >= 0 || /^(.)\1+$/.test(pw)) return '這個密碼太常見，很容易被猜到，請換一個'; return '';
}
function hasToken(u, t) { return !!lkFind(u, t); }
function auth(b) {
  var u = findUser(b.username), e = u ? lkFind(u, b.token) : ''; if (!e) throw new Error('登入已過期，請重新登入');
  if (e.charAt(0) !== '#' || /~d\d+$/.test(e) && +e.split('~d')[1] !== lkDay()) try { lkMark(u, String(b.token), 200, true, lkNew(String(b.token))); } catch (x) { } // 今天第一次使用：記下日期（忙碌就下次再記）
  return u;
}
function gm(b, perm) { // 檢查管理權限：perm 可以是一個或一組（任一符合即可）
  var u = auth(b), have = PERMS[u.role];
  if (!have) throw new Error('只有管理員帳號可以使用');
  if (![].concat(perm).some(function (p) { return have.indexOf(p) >= 0; })) throw new Error('你的身分（' + ROLES[u.role] + '）不能使用這個功能');
  return u;
}

/* ================= 玩家存檔（雲端硬碟） ================= */
/* 存檔資料夾：放在試算表所在的雲端資料夾底下（第一次會自動建立，之後記住它的 ID） */
function folder() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('DATA_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* 被刪掉了：重新建立 */ } }
  var home = homeFolder(), it = home.getFoldersByName(DATA_FOLDER), f = it.hasNext() ? it.next() : home.createFolder(DATA_FOLDER);
  props.setProperty('DATA_FOLDER_ID', f.getId());
  return f;
}
function homeFolder() { var ps = DriveApp.getFileById(book().getId()).getParents(); return ps.hasNext() ? ps.next() : DriveApp.getRootFolder(); }
function subFolder(parent, name) { var it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
var SAVE_FILE = '存檔.json';
function playerFolder(name, create) {
  var root = folder(), it = root.getFoldersByName(String(name));
  if (it.hasNext()) return it.next();
  return create ? root.createFolder(String(name)) : null;
}
function loadSave(name) { if (typeof svFire === 'function' && svFire(name)) return svLoad(name); return typeof dsReadPick === 'function' ? dsReadPick('save', name, loadSaveSheet) : loadSaveSheet(name); } // 讀取切換：沒有拿鎖的讀取可以改讀雲端資料庫（星語雲端資料庫.gs）
function loadSaveSheet(name) { // 永遠讀正式的玩家存檔（要修改前、搬移、比對用）：存檔中心切到 Firestore 後就是 Firestore，否則是雲端硬碟
  if (typeof svFire === 'function' && svFire(name)) return svLoad(name);
  var sv = loadSaveDrive(name); if (typeof SV_SEEN !== 'undefined') SV_SEEN[name] = Object.assign({}, sv, { data: Object.assign({}, sv.data) }); return sv;
}
function loadSaveDrive(name) { // 雲端硬碟的那一份。檔案壞掉要丟錯：回傳空白會讓空的存檔蓋掉正常存檔
  var pf = playerFolder(name, false), it, o;
  if (pf) { it = pf.getFilesByName(SAVE_FILE); if (it.hasNext()) { o = parse(it.next().getBlob().getDataAsString()); if (!o || !o.data || typeof o.data !== 'object') throw new Error('雲端硬碟的存檔檔案損壞，請老師從備份還原'); return { rev: +o.rev || 0, sq: +o.sq || 0, dv: o.dv || '', at: o.at || '', data: o.data }; } }
  it = folder().getFilesByName(name + '.json'); // 舊版：存檔直接放在「玩家存檔」裡
  if (it.hasNext()) { o = parse(it.next().getBlob().getDataAsString()); if (!o || !o.data || typeof o.data !== 'object') throw new Error('雲端硬碟的舊版存檔檔案損壞，請老師從備份還原'); return { rev: 0, sq: 0, dv: '', at: o.at || '', data: o.data }; }
  var r = rows('user').filter(function (x) { return String(x[0]) === String(name); })[0]; // 完全沒有檔案：只有從來沒存過檔的帳號才是真的空白
  if (r && r[9]) throw new Error('雲端硬碟找不到這位玩家的存檔檔案（以前存過），請老師復原');
  return { rev: 0, sq: 0, dv: '', at: '', data: {} };
}
function writeSave(name, sv) {
  var at = new Date(), hub = typeof svFire === 'function', prev = hub ? SV_SEEN[name] || loadSaveSheet(name) : {}, fire = hub && svFire(name);
  sv = { rev: sv.rev || 0, sq: (prev.sq || 0) + 1, dv: hub && SV_REQ && SV_REQ.u === String(name) ? SV_REQ.dv : '', at: at.toISOString(), data: sv.data, keep: sv.keep }; // sq：每存一次 +1，用來發現別台裝置存過
  if (fire) svWrite(name, sv, sv.keep ? { keep: sv.keep } : null); else {
    if (sv.keep && prev.data && Object.keys(prev.data).length) subFolder(backupFolder(), '復原前保留').createFile(name + '_' + stamp() + '.json', JSON.stringify(prev), MimeType.PLAIN_TEXT); // 強制覆蓋、復原前先留一份
    writeSaveDrive(name, sv); if (hub) SV_SEEN[name] = sv;
  }
  saveUserRow(name, sv, at);
  if (fire) return; // Firestore 為主：雲端硬碟由存檔中心每小時補一份，這裡不用等它
  if (typeof dsMirror === 'function') dsMirror('save', name, { rev: sv.rev || 0, at: at.toISOString(), data: sv.data }); // 星語雲端資料庫：同步寫入（第二階段）
  if (typeof fsSavePush === 'function') fsSavePush(name, { rev: sv.rev || 0, sq: sv.sq, dv: sv.dv, at: at.toISOString(), data: sv.data }); // Firestore 存檔鏡像：離開鎖才打，失敗不影響存檔
}
function saveUserRow(name, sv, at, chk) { // 「帳號」分頁：角色名稱、等級、存檔時間、版本。chk：sv 是拿鎖之前讀的，表上如果已經有更新的一份就不寫，回傳 false
  var u = findUser(name); if (!u) return;
  if (chk) { var r = sheet('user').getRange(u.row, 10, 1, 2).getValues()[0], t = r[0] && typeof r[0].getTime === 'function' ? r[0].getTime() : Date.parse(r[0]) || 0; if ((+r[1] || 0) > (+sv.rev || 0) || t > at.getTime() + 999) return false; }
  var c = parse(sv.data['zodiac_character_' + name]) || {}, st = parse(sv.data['zodiac_stats_' + name]) || {};
  sheet('user').getRange(u.row, 8, 1, 4).setValues([[gmNameBad(c.name) && !PERMS[u.role] ? '冒險者' : c.name || c.id || '', st.lv || 1, at, sv.rev || 0]]);
}
function writeSaveDrive(name, sv) {
  var pf = playerFolder(name, true), it = pf.getFilesByName(SAVE_FILE), str = JSON.stringify({ at: sv.at || new Date().toISOString(), rev: sv.rev || 0, sq: sv.sq || 0, dv: sv.dv || '', data: sv.data });
  if (it.hasNext()) it.next().setContent(str); else pf.createFile(SAVE_FILE, str, MimeType.PLAIN_TEXT);
}
/** 存檔上傳後要做的事（整份上傳、只傳變動都一樣） */
function saveCommit(u, b, cur, data) {
  writeSave(b.username, { rev: cur.rev, data: data, keep: b.force === 1 ? '玩家選擇保留這台裝置的進度' : '' });
  try { if (typeof svReport === 'function') svReport(b, u.name); } catch (e) { }
  ledgSafe(function () { ledgItems(u.name, cur.data, data, cleanTxt(b.src, 30).trim() || '遊戲進度同步'); });
  rankSafe(u, data, false); // 順便更新排行榜摘要
  ttSafe(u, data); // 稱號：達成條件自動解鎖
  mktBagSafe(u, data, false); // 交易所：記下可交易物品的數量（一次暴增會列入待審核）
  var out = { success: true, rev: cur.rev }; if (typeof svReply === 'function') { out.sq = (SV_SEEN[u.name] || {}).sq || 0; Object.assign(out, svReply()); } return out;
}
/** 存檔的雜湊碼（和 index.html 的 saveHash 一模一樣）：欄位照名稱排序，用 cyrb53 算 */
function saveHash(data) {
  var ks = Object.keys(data || {}).sort(), s = ks.map(function (k) { return k + '\u0001' + String(data[k]); }).join('\u0002');
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ('0000000' + (h2 >>> 0).toString(16)).slice(-8) + ('0000000' + (h1 >>> 0).toString(16)).slice(-8) + ':' + ks.length;
}
function parse(str) { try { return JSON.parse(str); } catch (e) { return null; } }
function ownKey(k, name) { k = String(k); name = String(name); return k.indexOf('zodiac_') === 0 && k.slice(-(name.length + 1)) === '_' + name && k.indexOf('zodiac_role_') !== 0 && k.indexOf('zodiac_session') !== 0; }

/* ================= 商品 ================= */
function readItems() {
  var v = sheet('item').getDataRange().getValues(), head = v.shift().map(String), out = [];
  v.forEach(function (row) {
    if (!row.join('')) return;
    var o = {};
    head.forEach(function (h, i) { var k = ITEM_KEYS[HEAD.item.indexOf(h.trim())], x = row[i]; if (!k || x === '' || x === null) return; o[k] = x instanceof Date ? ymd(x) : x; });
    out.push(o);
  });
  return out;
}
function writeItems(items) {
  var LIM = { day: '每天', week: '每週', once: '一次' };
  var data = items.map(function (r) {
    return [r.tab || '', r.item || '', r.n || 1, r.price || 0, r.cur === 'gem' ? '星鑽' : '金幣', r.was || '', LIM[r.limit] || '', r.limit ? (r.max || 1) : '', r.tag || '', r.start || '', r.end || '', r.on !== false];
  });
  withLock(function () {
    var sh = sheet('item'), last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, HEAD.item.length).clearContent().clearDataValidations();
    if (!data.length) return;
    sh.getRange(2, 1, data.length, HEAD.item.length).setValues(data);
    sh.getRange(2, 12, data.length, 1).insertCheckboxes();
    sh.getRange(2, 12, data.length, 1).setValues(data.map(function (r) { return [r[11]]; }));
    itemRules(sh);
  });
}
function itemRules(sh) {
  var dv = function (list) { return SpreadsheetApp.newDataValidation().requireValueInList(list, true).build(); };
  sh.getRange('E2:E500').setDataValidation(dv(['金幣', '星鑽']));
  sh.getRange('G2:G500').setDataValidation(dv(['每天', '每週', '一次']));
}

/* ================= 錢包與領取紀錄 ================= */
/* ---------- 我的學習：每日學習計畫獎勵（和 learning.js 的 PLAN、CHEST 相同） ---------- */
/* 閱讀探索（Boyo Reading elementary 40 課）：每課兩題閱讀測驗的答案（和遊戲網站 reading-data.js 一致），第一次完成每課發 RD_COIN 金幣 */
var RD_KEY = 'CBBDADDACDADBDCBDBDACDACBACBDBCAACDADBDDCBBACBBBABCBAADABACDDBAABDABDABCDDACAACD';
var RD_MILE = [[10, '星鑽 ×5', [{ k: 'starGem', n: 5 }]], [30, '閱讀寶箱', [{ k: 'starCoin', n: 300 }, { k: 'starGem', n: 10 }]], [60, '經驗書（中）×3', [{ k: 'exp_m', n: 3 }]], [90, '魔法圖書館員', [{ k: 'starGem', n: 20 }], 't_lib'], [120, '經驗書（大）×2', [{ k: 'exp_l', n: 2 }, { k: 'starGem', n: 30 }]]]; // 和 reading.js 的 MILE 一致
function rnClean(x) { // 讀後一句話：整理空白、拿掉 < >，最多 120 字；一定要有英文
  var t = String(x == null ? '' : x).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return t.length >= 3 && /[a-z]{2,}/i.test(t) ? t : '';
}
var RN_DAY_MAX = 10; // 每位學生每天最多寫 10 則讀後心得；同一篇每天 1 則
function rdId(x) { x = String(x == null ? '' : x).trim(); return /^\d+$/.test(x) ? 'b' + (+x) : x.slice(0, 40); }
function rdKeyOf(id) { var m = /^b(\d+)$/.exec(id); if (m && +m[1] >= 1 && +m[1] <= RD_KEY.length / 2) return RD_KEY.substr((+m[1] - 1) * 2, 2); return ''; }
function rdRows(name) { // 這位玩家的閱讀紀錄（舊版的課次數字也換成 b<課次>）
  var v = sheet('rd').getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) out.push({ row: i + 1, id: rdId(v[i][1]), at: v[i][2], coin: +v[i][3] || 0, s: Math.max(1, Math.min(3, +v[i][4] || 1)), p3: v[i][5] || '' });
  return out;
}
function rdRow(name, id) { return rdRows(name).filter(function (r) { return r.id === id; })[0] || null; }
/* ===== 閱讀管理：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
var RD_DEF = { first: [100, 30], three: [50, 20] }; // 預設獎勵 [金幣, 冒險經驗值]：第一次完成、第一次三星
var RD_LIM = { coin: [0, 500], coin3: [0, 300], exp: [0, 200], exp3: [0, 100] };
var RD_W5 = ['Who', 'What', 'Where', 'When', 'Why', 'How'];
function rdT(x, n) { return String(x == null ? '' : x).replace(/[<>]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim().slice(0, n); }
function rdNum(v, L, d) { v = Math.round(+v); return isNaN(v) ? d : Math.max(L[0], Math.min(L[1], v)); }
function rdRwClean(rw) { rw = rw || {}; var f = rw.first || [], t = rw.three || []; return { first: [rdNum(f[0], RD_LIM.coin, RD_DEF.first[0]), rdNum(f[1], RD_LIM.exp, RD_DEF.first[1])], three: [rdNum(t[0], RD_LIM.coin3, RD_DEF.three[0]), rdNum(t[1], RD_LIM.exp3, RD_DEF.three[1])] }; }
var RD_QT = ['tf', 'fill', 'order', 'seq', 'cloze', 'match']; // 系統從課文自動出的題型（GM 可以每篇選要哪幾種；選擇題一定有）
function rdQt(x) { if (!Array.isArray(x)) return RD_QT.slice(); var o = RD_QT.filter(function (k) { return x.indexOf(k) >= 0; }); return o.length ? o : RD_QT.slice(); }
var RD_TH = 'AFSFADFFFSAFFSFHAFDHFFDAHFSHHFFHHFHDDSSS'; // 閱讀護照：內建第 n 課的主題＝第 n 個字
var RP_TH = [['A', '🐾', '動物寵物'], ['F', '🏠', '家人家庭'], ['S', '🎒', '學校朋友'], ['H', '🎨', '興趣嗜好'], ['D', '🍎', '食物健康'], ['N', '🔬', '自然科學'], ['W', '🌏', '世界文化'], ['X', '📚', '綜合閱讀']];
var RP_PER = 5; // 閱讀護照：同一個主題讀完 5 篇集滿一頁
var RP_PG = [[{ k: 'starCoin', n: 100 }], [{ k: 'starCoin', n: 150 }, { k: 'starGem', n: 2 }], [{ k: 'starCoin', n: 200 }, { k: 'starGem', n: 3 }], [{ k: 'starCoin', n: 300 }, { k: 'starGem', n: 5 }]]; // 第 1～4 頁集滿的獎勵
function rpTh(id, th) { var m = /^b(\d+)$/.exec(String(id)); if (m && +m[1] >= 1 && +m[1] <= RD_TH.length) return RD_TH.charAt(+m[1] - 1); return RP_TH.some(function (x) { return x[0] === th; }) ? th : 'X'; }
var RA_PASS = 0.6; // 課文朗讀：「辨識成功」加「部分辨識」的句子達到 60% 就算完成
function rdClean(a, builtin, dataOk) { // 老師填的文章 → 存起來的格式（不合規定就丟出錯誤訊息）；builtin：內建篇章只能改獎勵和年級
  a = a || {};
  var o = { rw: rdRwClean(a.rw), gr: rdT(a.gr, 30), qt: rdQt(a.qt) };
  if (builtin) return o;
  var c = String(a.c || '');
  o.t = rdT(a.t, 80); o.zt = rdT(a.zt, 30); o.lv = rdNum(a.lv, [1, 5], 1); o.th = rpTh('', a.th);
  o.c = /^https:\/\/[^\s"'<>]+$/.test(c) && c.length < 500 ? c : dataOk && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(c) && c.length < 400000 ? c : '';
  o.tr = []; [].concat(a.tr || []).slice(0, 80).forEach(function (x) { x = x || []; var en = rdT(x[1], 300), zh = rdT(x[0], 200); if (en) o.tr.push([zh, en]); });
  o.v = []; [].concat(a.v || []).slice(0, 40).forEach(function (x) { x = x || []; var en = rdT(x[0], 40), zh = rdT(x[1], 40); if (en && zh) o.v.push([en, zh]); });
  var p = o.tr.map(function (x) { return x[1]; }).join(' ');
  o.w = []; [].concat(a.w || []).slice(0, 6).forEach(function (x) {
    x = x || {}; var opt = [].concat(x.o || []).map(function (t) { return rdT(t, 80); }), e = rdT(x.e, 300);
    if (RD_W5.indexOf(x.k) < 0 || !rdT(x.q, 150) || opt.length !== 3 || opt.some(function (t) { return !t; })) return;
    o.w.push({ k: x.k, q: rdT(x.q, 150), z: rdT(x.z, 80), o: opt, e: e && p.indexOf(e) >= 0 ? e : '' });
  });
  o.q = []; [].concat(a.q || []).slice(0, 20).forEach(function (x) {
    x = x || {}; var opt = [].concat(x.o || []).map(function (t) { return rdT(t, 120); }), k = Math.floor(+x.a);
    if (!rdT(x.q, 200) || opt.length !== 4 || opt.some(function (t) { return !t; }) || !(k >= 0 && k <= 3)) return;
    o.q.push({ q: rdT(x.q, 200), o: opt, a: k });
  });
  if (!o.t || !o.zt) throw new Error('請輸入英文標題和中文標題');
  if (o.tr.length < 2) throw new Error('英文原文至少要 2 句');
  if (o.tr.some(function (x) { return !x[0]; })) throw new Error('每一句英文都要有中文翻譯（第 ' + (o.tr.map(function (x) { return !x[0]; }).indexOf(true) + 1) + ' 句沒有）');
  if (!o.q.length) throw new Error('請至少新增 1 題完整的閱讀理解選擇題（題目和 4 個選項都要填）');
  return o;
}
/* ===== 閱讀管理共用規則結束 ===== */

/* ---------- 閱讀管理（雲端）：文章表 rart（id＝r…：GM／教師新增；id＝b<課次>：內建篇章的上架、獎勵、年級設定）、作答紀錄 rlog ---------- */
function rdN() { return RD_KEY.length / 2; }
function rdBuiltin(id) { var m = /^b(\d+)$/.exec(String(id)); return !!m && +m[1] >= 1 && +m[1] <= rdN(); }
function rartAll() {
  return sheet('rart').getDataRange().getValues().slice(1).map(function (r, i) {
    if (r[0] === '') return null; var c = parse(String(r[4] || '')) || {};
    c.id = String(r[0]); c.st = String(r[3] || ''); c.on = c.st === '上架'; c.cls = String(r[5] || '').split(/[,，]/).map(function (x) { return x.trim(); }).filter(String);
    c.by = String(r[6] || ''); c.up = dmTime(r[7]); c.upBy = String(r[8] || ''); c.row = i + 2; return c;
  }).filter(Boolean);
}
function rartGet(id) { return rartAll().filter(function (a) { return a.id === String(id || ''); })[0] || null; }
function rdSee(a, cls, staff) { return a.on && !rdBuiltin(a.id) && (staff || !a.cls.length || (!!cls && a.cls.indexOf(cls) >= 0)); }
function rdPub(a) { return { id: a.id, t: a.t, zt: a.zt, lv: a.lv, gr: a.gr, c: a.c, tr: a.tr, v: a.v, w: a.w, q: a.q, rw: a.rw, qt: a.qt || null, th: a.th || '' }; }
function rdOv(all) { var o = {}; all.forEach(function (a) { if (rdBuiltin(a.id)) o[a.id] = { on: a.st !== '下架', rw: a.rw || RD_DEF, gr: a.gr || '', qt: a.qt || null }; }); return o; }
function rdInfoOf(id, name, role) { // 這一篇的答案和獎勵（玩家看不到的篇章就丟出錯誤）
  var r = rartGet(id);
  if (rdBuiltin(id)) { if (r && r.st === '下架') throw new Error('這一篇已經下架'); return { key: rdKeyOf(id), rw: r && r.rw ? r.rw : RD_DEF, t: 'Unit ' + id.slice(1) }; }
  if (!r || !rdSee(r, socClass(name), !!PERMS[role])) throw new Error('沒有這一篇');
  return { key: r.q.map(function (q) { return 'ABCD'.charAt(q.a); }).join(''), rw: r.rw || RD_DEF, t: r.zt };
}
function rdAsgIds() { var o = {}, ov = {}; rartAll().forEach(function (a) { if (rdBuiltin(a.id)) ov[a.id] = a.st === '下架'; else if (a.on) o[a.id] = 1; }); for (var i = 1; i <= rdN(); i++) if (!ov['b' + i]) o['b' + i] = 1; return o; }
function rdCls(x) { return [].concat(x || []).map(function (c) { return rdT(c, 20); }).filter(String).filter(function (c, i, L) { return L.indexOf(c) === i; }).slice(0, 30); }
function clsNames() { var all = {}, cm = clsOfAll(), tc = tclsMap(); Object.keys(cm).forEach(function (n) { if (cm[n]) all[cm[n]] = 1; }); Object.keys(tc).forEach(function (t) { tc[t].forEach(function (c) { all[c] = 1; }); }); return Object.keys(all).sort(); }
function rlogRows(want) { // 閱讀作答紀錄（只讀最後 20000 列）
  var sh = sheet('rlog'), last = sh.getLastRow(), out = []; if (last < 2) return out;
  var from = Math.max(2, last - 19999);
  sh.getRange(from, 1, last - from + 1, 11).getValues().forEach(function (r) {
    var n = String(r[1] || ''); if (!n || (want && !want(n))) return;
    out.push({ at: dmTime(r[0]), name: n, id: rdId(r[2]), title: String(r[3] || ''), sc: +r[4] || 0, s: +r[5] || 1, ok: +r[6] || 0, n: +r[7] || 0, sec: +r[8] || 0, w: parse(String(r[9] || '')) || [], ty: rdTy(parse(String(r[10] || ''))) });
  });
  return out;
}
function rdAsgRep(name, a) { // 閱讀任務：用雲端的作答紀錄確認每一篇都在派任務之後讀完了
  var best = {}, sec = 0, n3 = 0;
  rlogRows(function (n) { return n === name; }).forEach(function (x) { if (x.at < a.at || a.ids.indexOf(x.id) < 0) return; sec += x.sec; var o = best[x.id]; if (!o || x.sc > o.sc) best[x.id] = { sc: x.sc, s: x.s }; });
  var miss = a.ids.filter(function (id) { return !best[id]; }); if (miss.length) throw new Error('還有 ' + miss.length + ' 篇還沒讀完');
  a.ids.forEach(function (id) { if (best[id].s >= 3) n3++; });
  return { n: a.ids.length, ok: n3, sec: sec, avg: Math.round(a.ids.reduce(function (t, id) { return t + best[id].sc; }, 0) / a.ids.length) };
}
function rqPaid(name) { var o = {}; rows('rdq').forEach(function (r) { if (String(r[0]) === name) o[String(r[1]) + '|' + dstr(r[2])] = 1; }); return o; } // 已經領過的每日／每週獎勵
/* ===== 閱讀闖關與閱讀能力：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
var RQ_DAY = [20, 5, 7]; // 每日閱讀獎勵：星幣 20＋連續閱讀天數×5（最多算 7 天）
var RQ_WK = [['w3', '本週讀完 3 篇不同的文章', 3, [{ k: 'starCoin', n: 60 }]], ['s2', '本週有 2 篇拿到三顆星', 2, [{ k: 'starCoin', n: 80 }]], ['d5', '本週有 5 天讀完文章', 5, [{ k: 'starGem', n: 2 }]]];
var RD_AB = [['mc', '細節理解'], ['tf', '是非判斷'], ['fill', '字詞語境'], ['order', '句子結構'], ['w5', '5W1H 找線索'], ['seq', '故事順序'], ['cloze', '克漏字'], ['match', '句意配對']];
function rqDay(t) { return new Date((t || Date.now()) + 8 * 3600000).toISOString().slice(0, 10); } // 台灣日期
function rqWeek(t) { var x = new Date((t || Date.now()) + 8 * 3600000); x.setUTCHours(0, 0, 0, 0); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.getTime() - 8 * 3600000; } // 本週一 0 點
function rqCalc(L, now) { // 連續閱讀天數（今天還沒讀就從昨天算起）、今天有沒有讀完、本週任務的進度
  now = now || Date.now();
  var D = {}, wk = rqWeek(now), today = rqDay(now), ids = {}, s3 = {}, wd = {};
  L.forEach(function (x) { var d = rqDay(x.at); D[d] = 1; if (x.at >= wk && x.at <= now) { ids[x.id] = 1; wd[d] = 1; if (x.s >= 3) s3[x.id] = 1; } });
  var st = 0, t = now; if (!D[today]) t -= 864e5;
  while (D[rqDay(t)]) { st++; t -= 864e5; }
  return { day: today, week: rqDay(wk), streak: st, today: !!D[today], coin: RQ_DAY[0] + RQ_DAY[1] * Math.min(st, RQ_DAY[2]), have: { w3: Object.keys(ids).length, s2: Object.keys(s3).length, d5: Object.keys(wd).length } };
}
function rdTy(t) { // 一篇的各題型：答對幾題／共幾題
  var o = {}; t = t || {};
  RD_AB.forEach(function (a) { var v = t[a[0]]; if (!Array.isArray(v)) return; var n = Math.max(0, Math.min(40, Math.floor(+v[1]) || 0)), ok = Math.max(0, Math.min(n, Math.floor(+v[0]) || 0)); if (n) o[a[0]] = [ok, n]; });
  return o;
}
function rdAbility(L) { // 很多篇加起來的各題型答對率（閱讀能力報告）
  var o = {}; RD_AB.forEach(function (a) { o[a[0]] = [0, 0]; });
  L.forEach(function (x) { var t = x.ty || {}; Object.keys(t).forEach(function (k) { if (o[k] && Array.isArray(t[k])) { o[k][0] += +t[k][0] || 0; o[k][1] += +t[k][1] || 0; } }); });
  return o;
}
/* ===== 閱讀闖關與閱讀能力共用規則結束 ===== */
function rdTitles(u) { // 讀完一篇之後判斷閱讀稱號（管理員不自動發）
  if (PERMS[u.role]) return [];
  try { return ttAuto(u.name, u.role, null); } catch (e) { return []; }
}
function rdWeek(now) { var d = new Date((now || Date.now()) + 8 * 3600000); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.getTime() - 8 * 3600000; } // 本週一 0 點（台灣時間）
function rchAll() {
  return sheet('rch').getDataRange().getValues().slice(1).map(function (r, i) {
    if (r[0] === '') return null;
    return { row: i + 2, id: String(r[0]), cls: String(r[1] || ''), title: String(r[2] || ''), goal: +r[3] || 1, start: dmTime(r[4]), end: dmTime(r[5]), rw: parse(String(r[6] || '')) || [], st: String(r[7] || '進行中'), by: String(r[8] || ''), at: r[9], paidAt: r[10] ? dmTime(r[10]) : 0, paidN: +r[11] || 0, ids: [].concat(parse(String(r[12] || '')) || []).map(String) };
  }).filter(Boolean);
}
function rchProg(c, L, M) { // 挑戰期間全班讀完的篇數（同一位學生同一篇只算一次）、有參加的學生
  var seen = {}, who = {}, top = {};
  L.forEach(function (x) { if (!M[x.name] || (M[x.name].cls !== undefined && M[x.name].cls !== c.cls) || x.at < c.start || x.at >= c.end + 864e5 || (c.ids && c.ids.length && c.ids.indexOf(x.id) < 0)) return; var k = x.name + '|' + x.id; if (!seen[k]) { seen[k] = 1; top[x.name] = (top[x.name] || 0) + 1; } who[x.name] = 1; });
  return { n: Object.keys(seen).length, who: Object.keys(who), top: top };
}
function rchPub(c, p, me) { return { id: c.id, cls: c.cls, title: c.title, goal: c.goal, start: asgDay(c.start), end: asgDay(c.end), rw: c.rw, st: c.st, ids: c.ids || [], prog: p.n, joined: p.who.length, mine: me ? (p.top[me] || 0) : undefined }; }
function rcoInfo(c, LK, L, me) { // 班級共讀：每篇的喜歡數、期間內讀完的人數；我讀完了哪幾篇、投過哪幾篇（LK：[{cid, name, id}]）
  var o = { likes: {}, done: {}, myLike: [], myDone: [] }, seen = {};
  (c.ids || []).forEach(function (id) { o.likes[id] = 0; o.done[id] = 0; });
  LK.forEach(function (x) { if (x.cid !== c.id || !(x.id in o.likes)) return; o.likes[x.id]++; if (x.name === me) o.myLike.push(x.id); });
  L.forEach(function (x) { if (!(x.id in o.done) || x.at < c.start || x.at >= c.end + 864e5) return; var k = x.name + '|' + x.id; if (seen[k]) return; seen[k] = 1; o.done[x.id]++; if (x.name === me) o.myDone.push(x.id); });
  return o;
}
function rcoPut(o, i) { o.likes = i.likes; o.done = i.done; o.myLike = i.myLike; o.myDone = i.myDone; return o; }
/* ===== 班級閱讀挑戰：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
var RCH_LIM = { goal: [1, 2000], coin: [0, 500], gem: [0, 10], days: 60 };
function rchClean(c) { // 老師填的挑戰 → 存起來的格式（日期用台灣時間；結束日當天也算）
  c = c || {};
  var sd = String(c.start || ''), ed = String(c.end || ''), coin = rdNum(c.coin, RCH_LIM.coin, 0), gem = rdNum(c.gem, RCH_LIM.gem, 0);
  var o = { cls: rdT(c.cls, 20), title: rdT(c.title, 40), goal: rdNum(c.goal, RCH_LIM.goal, 0), start: Date.parse(sd + 'T00:00:00+08:00'), end: Date.parse(ed + 'T00:00:00+08:00'), rw: [] };
  o.ids = [].concat(c.ids || []).map(function (x) { return rdT(x, 40); }).filter(String).filter(function (x, i, L) { return L.indexOf(x) === i; }).slice(0, 5); // 班級共讀：指定 1～5 篇（不指定＝一般閱讀挑戰，任何文章都算）
  if (coin) o.rw.push({ k: 'starCoin', n: coin });
  if (gem) o.rw.push({ k: 'starGem', n: gem });
  if (!o.cls) throw new Error('請選擇班級');
  if (!o.title) throw new Error('請輸入挑戰名稱');
  if (!o.goal) throw new Error('請輸入全班要讀完的篇數');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sd) || !/^\d{4}-\d{2}-\d{2}$/.test(ed) || isNaN(o.start) || isNaN(o.end)) throw new Error('請選擇開始和結束日期');
  if (o.end < o.start) throw new Error('結束日期不能早於開始日期');
  if (o.end - o.start > RCH_LIM.days * 864e5) throw new Error('挑戰期間最長 ' + RCH_LIM.days + ' 天');
  return o;
}
/* ===== 班級閱讀挑戰共用規則結束 ===== */
/* ===== 主題閱讀活動：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
var REV_LIM = { goal: [1, 30], coin: [0, 500], gem: [0, 10], days: 62 };
function revClean(c) { // GM／老師填的主題閱讀活動 → 存起來的格式（日期用台灣時間；結束日當天也算）
  c = c || {};
  var sd = String(c.start || ''), ed = String(c.end || ''), coin = rdNum(c.coin, REV_LIM.coin, 0), gem = rdNum(c.gem, REV_LIM.gem, 0), th = String(c.th || '');
  var o = { title: rdT(c.title, 40), th: RP_TH.some(function (x) { return x[0] === th; }) ? th : '', goal: rdNum(c.goal, REV_LIM.goal, 0), start: Date.parse(sd + 'T00:00:00+08:00'), end: Date.parse(ed + 'T00:00:00+08:00'), rw: [], tt: rdT(c.tt, 40) };
  o.cls = [].concat(c.cls || []).map(function (x) { return rdT(x, 20); }).filter(String).filter(function (x, i, L) { return L.indexOf(x) === i; }).slice(0, 30); // 不選＝全部班級（只有超級GM 可以）
  if (coin) o.rw.push({ k: 'starCoin', n: coin });
  if (gem) o.rw.push({ k: 'starGem', n: gem });
  if (!o.title) throw new Error('請輸入活動名稱');
  if (!o.goal) throw new Error('請輸入要讀完的篇數（' + REV_LIM.goal[0] + '～' + REV_LIM.goal[1] + ' 篇）');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sd) || !/^\d{4}-\d{2}-\d{2}$/.test(ed) || isNaN(o.start) || isNaN(o.end)) throw new Error('請選擇開始和結束日期');
  if (o.end < o.start) throw new Error('結束日期不能早於開始日期');
  if (o.end - o.start > REV_LIM.days * 864e5) throw new Error('活動期間最長 ' + REV_LIM.days + ' 天');
  if (!o.rw.length && !o.tt) throw new Error('請設定活動獎勵（星幣、星鑽或限定稱號）');
  return o;
}
function revSee(e, cls) { return !e.cls.length || (!!cls && e.cls.indexOf(cls) >= 0); } // 這個班級的學生可以參加嗎
function revOpen(e, now) { return e.st !== '已刪除' && now >= e.start && now < e.end + 864e5 * 3; } // 活動期間＋結束後 3 天內可以領獎
function revProg(e, L, A, me) { // 活動期間讀完幾篇這個主題的文章（同一篇只算一次）；L：[{name, id, at}]；A：老師文章的主題 { id: th }
  var seen = {};
  L.forEach(function (x) { if (x.name !== me || x.at < e.start || x.at >= e.end + 864e5) return; if (!rdBuiltin(x.id) && !(x.id in A)) return; if (e.th && rpTh(x.id, A[x.id]) !== e.th) return; seen[x.id] = 1; });
  return Object.keys(seen).length;
}
function revPub(e, n, got) { return { id: e.id, title: e.title, th: e.th, goal: e.goal, start: asgDay(e.start), end: asgDay(e.end), rw: e.rw, tt: e.tt, n: n, got: !!got, all: !e.cls.length }; }
/* ===== 主題閱讀活動共用規則結束 ===== */

function rdCoOk(id, cls) { var r = rartGet(id); if (rdBuiltin(id)) return !(r && r.st === '下架'); return !!r && rdSee(r, cls, false); } // 共讀文章：這個班級看得到
function rclAll() { return rows('rcl').map(function (r) { return { cid: String(r[0]), name: String(r[1]), id: String(r[2]) }; }); }
function ralRows(want) { return rows('ral').filter(function (r) { return !want || want(String(r[1])); }).map(function (r) { return { at: dmTime(r[0]), name: String(r[1]), id: rdId(r[2]), ok: +r[4] || 0, mid: +r[5] || 0, n: +r[6] || 0 }; }); } // 課文朗讀紀錄
function rpCount(name) { // 閱讀護照：各主題讀完幾篇（雲端的閱讀紀錄；老師的文章用文章設定的主題）
  var A = {}, o = {}; rartAll().forEach(function (a) { if (!rdBuiltin(a.id)) A[a.id] = a.th || ''; });
  rdRows(name).forEach(function (r) { if (!rdBuiltin(r.id) && !(r.id in A)) return; var t = rpTh(r.id, A[r.id]); o[t] = (o[t] || 0) + 1; });
  return o;
}
function revAll() { // 主題閱讀活動
  return sheet('rev').getDataRange().getValues().slice(1).map(function (r, i) {
    if (r[0] === '') return null;
    return { row: i + 2, id: String(r[0]), title: String(r[1] || ''), th: String(r[2] || ''), goal: +r[3] || 1, start: dmTime(r[4]), end: dmTime(r[5]), cls: parse(String(r[6] || '')) || [], rw: parse(String(r[7] || '')) || [], tt: String(r[8] || ''), st: String(r[9] || '進行中'), by: String(r[10] || ''), at: r[11] };
  }).filter(Boolean);
}
function revcAll() { return rows('revc').map(function (r) { return { eid: String(r[0]), name: String(r[1]) }; }); }
function rdThMap() { var A = {}; rartAll().forEach(function (a) { if (!rdBuiltin(a.id) && a.st !== '已刪除') A[a.id] = a.th || ''; }); return A; } // 老師文章的護照主題
function rrvDay(x) { return x instanceof Date ? asgDay(x.getTime()) : String(x || '').replace(/^'/, ''); }
function rrvRows(want) { return rows('rrv').filter(function (r) { return r[0] !== '' && (!want || want(String(r[0]))); }).map(function (r) { return { name: String(r[0]), day: rrvDay(r[1]), n: +r[2] || 0, ok: +r[3] || 0 }; }); } // 智慧複習紀錄（每人每天一列）
function rnHead() { var sh = sheet('rnote'); if (!sh.getRange(1, 13).getValue()) sh.getRange(1, 13, 1, 4).setValues([['願意分享', '分享牆', '核准者', '核准時間']]); } // 舊的分頁補上欄位名稱
function rnOn(x) { return x === true || String(x) === 'TRUE'; }
function rwlAll() { return rows('rwl').map(function (r) { return { nid: String(r[0]), name: String(r[1]) }; }); }
function rwlN(WL, id) { return WL.filter(function (x) { return x.nid === id; }).length; }
function rdStuSum(name) { // 一位學生的閱讀紀錄（學習紀錄頁用）
  var R = rdRows(name), L = rlogRows(function (n) { return n === name; }), AL = {};
  ralRows(function (n) { return n === name; }).forEach(function (x) { AL[x.id] = 1; });
  var RV = rrvRows(function (n) { return n === name; });
  return { rv: { days: RV.length, n: RV.reduce(function (t, x) { return t + x.n; }, 0), ok: RV.reduce(function (t, x) { return t + x.ok; }, 0), last: RV.length ? RV[RV.length - 1].day : '' }, al: Object.keys(AL).length, done: R.length, stars: R.reduce(function (t, r) { return t + r.s; }, 0), n: L.length, sec: L.reduce(function (t, x) { return t + x.sec; }, 0), avg: L.length ? Math.round(L.reduce(function (t, x) { return t + x.sc; }, 0) / L.length) : null, list: L.slice(-30).reverse(), ab: rdAbility(L), streak: rqCalc(L).streak };
}
var LD_ITEMS = ['word', 'grammar', 'pron', 'quiz', 'wrong'];
var LD_RW = { word: [200, 0], grammar: [200, 0], pron: [150, 0], quiz: [300, 0], wrong: [150, 0], chest: [500, 10] };
var LD_NAME = { word: '單字練習', grammar: '文法練習', pron: '發音練習', quiz: '小測驗', wrong: '錯題訂正' };
function ldDay() { return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd'); }
function ldRow(name, day) { // 每個玩家每天一列；新的資料在最下面，只看最後 3000 列
  var sh = sheet('ld'), last = sh.getLastRow(); if (last < 2) return null;
  var from = Math.max(2, last - 2999), v = sh.getRange(from, 1, last - from + 1, 5).getValues();
  for (var i = v.length - 1; i >= 0; i--) {
    var d = v[i][1] instanceof Date ? Utilities.formatDate(v[i][1], 'Asia/Taipei', 'yyyy-MM-dd') : String(v[i][1]);
    if (String(v[i][0]) === name && d === day) return { row: from + i, claimed: String(v[i][2] || '').split(',').filter(String), coin: +v[i][3] || 0, gem: +v[i][4] || 0 };
  }
  return null;
}
/* ===== 課程與正式測驗：共用規則（learning.js 和雲端 GAS 用完全相同的程式碼，單元內容才會一致） ===== */
var CRS_TERMS = ['三上', '三下', '四上', '四下', '五上', '五下', '六上', '六下', '七上', '七下', '八上', '八下', '九上'];
var CRS_RW = { C: [0, 0], B: [300, 0], A: [500, 3], S: [800, 6], SSS: [1000, 10] }; // 每個單元各評等的獎勵 [金幣, 星鑽]：只發一次，之後考到更好的評等補發差額
var CRS_ORD = ['C', 'B', 'A', 'S', 'SSS'], CRS_N = 20, CRS_PASS = 80, CRS_MIN = 40; // 每次 20 題、80 分及格、作答時間 40 分鐘
function crsLevels() { // 英文能力認證：基礎級 1–8（國小 400 字）、成長級 1–10（國中前 600 字）、進階級（國中最後 200 字）
  var o = [], i;
  for (i = 1; i <= 8; i++) o.push({ id: 'b' + i, name: '基礎級 ' + i, lv: 'elem', from: (i - 1) * 50 + 1, to: i * 50, size: 10 });
  for (i = 1; i <= 10; i++) o.push({ id: 'g' + i, name: '成長級 ' + i, lv: 'junior', from: (i - 1) * 60 + 1, to: i * 60, size: 10 });
  o.push({ id: 'a', name: '進階級', lv: 'junior', from: 601, to: 800, size: 20, adv: true });
  return o;
}
function crsUnits(B) { // B：{ words: [{id, lv, n, term, lesson, off}], stages: [{stage, lv, words}] } → 全部單元 [{id, c, g, name, ids, adv}]
  var out = [], live = B.words.filter(function (w) { return !w.off && w.n; });
  crsLevels().forEach(function (L) {
    var ids = live.filter(function (w) { return w.lv === L.lv && w.n >= L.from && w.n <= L.to; }).sort(function (a, b) { return a.n - b.n; }).map(function (w) { return w.id; });
    for (var i = 0, u = 1; i < ids.length; i += L.size, u++) out.push({ id: L.id + '-' + u, c: 'cert', g: L.id, name: L.name + '・第 ' + u + ' 單元', ids: ids.slice(i, i + L.size), adv: !!L.adv });
  });
  CRS_TERMS.forEach(function (t) { // 學校課程：依學期和課次；太少字（不到 5 個）的課和下一課合在一起
    var byL = {}, ls = [], groups = [], cur = null;
    live.forEach(function (w) { if (w.term !== t) return; if (!byL[w.lesson]) { byL[w.lesson] = []; ls.push(+w.lesson); } byL[w.lesson].push(w); });
    ls.sort(function (a, b) { return a - b; });
    ls.forEach(function (l) { if (!cur) cur = { ls: [], ws: [] }; cur.ls.push(l); cur.ws = cur.ws.concat(byL[l]); if (cur.ws.length >= 5) { groups.push(cur); cur = null; } });
    if (cur) { if (groups.length) { var g = groups[groups.length - 1]; g.ls = g.ls.concat(cur.ls); g.ws = g.ws.concat(cur.ws); } else groups.push(cur); }
    groups.forEach(function (g) {
      var a = g.ls[0], z = g.ls[g.ls.length - 1];
      out.push({ id: 's-' + t + '-' + a, c: 'school', g: t, name: t + '・Lesson ' + (a === z ? a : a + '–' + z), ids: g.ws.sort(function (x, y) { return x.n - y.n; }).map(function (w) { return w.id; }), adv: false });
    });
  });
  B.stages.forEach(function (s) { out.push({ id: 'f-' + s.stage, c: 'free', g: s.lv || '', name: '單字冒險・第 ' + s.stage + ' 關', ids: s.words.slice(), adv: false }); }); // 自由學習：自己選單字冒險的關卡
  return out;
}
function crsShuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function crsSpellOk(w) { return !!w.spell && /^[a-zA-Z][a-zA-Z' .-]*$/.test(w.ans) && w.ans.length <= 16; }
function crsNorm(t) { return String(t == null ? '' : t).toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim(); }
function crsGradeOf(score) { return score >= 100 ? 'SSS' : score >= 95 ? 'S' : score >= 90 ? 'A' : score >= CRS_PASS ? 'B' : 'C'; }
function crsQuiz(unit, list, by) { // 出 20 題正式測驗：英選中、中選英、拼字（進階級拼字比較多）。回傳的 a 是答案，雲端不會傳給玩家
  var ids = unit.ids.filter(function (id) { return by[id] && !by[id].off; }), order = [], qs = [];
  if (!ids.length) return [];
  while (order.length < CRS_N) order = order.concat(crsShuffle(ids));
  var T = unit.adv ? ['spell', 'e2z', 'spell', 'z2e'] : ['e2z', 'z2e', 'spell'];
  for (var i = 0; i < CRS_N; i++) {
    var w = by[order[i]], t = T[(i + Math.floor(i / ids.length)) % T.length];
    if (t === 'spell' && !crsSpellOk(w)) t = i % 2 ? 'e2z' : 'z2e';
    if (t === 'spell') { qs.push({ id: w.id, t: t, q: w.zh, pat: w.ans.charAt(0) + w.ans.slice(1).replace(/[a-zA-Z]/g, '_'), a: w.ans }); continue; }
    var key = t === 'e2z' ? 'zh' : 'en', seen = {}, opts = [w[key]];
    seen[w[key]] = 1;
    crsShuffle(list.filter(function (x) { return x.id !== w.id && x.lv === w.lv && !x.off && x.en !== w.en && x.zh !== w.zh; })).some(function (x) {
      if (!seen[x[key]]) { seen[x[key]] = 1; opts.push(x[key]); } return opts.length >= 4;
    });
    qs.push({ id: w.id, t: t, q: t === 'e2z' ? w.en : w.zh, o: crsShuffle(opts), a: w[key] });
  }
  return qs;
}
function crsGrade(qs, ans) { // 改考卷：回傳分數、評等、每題對錯
  var ok = 0, rv = qs.map(function (q, i) {
    var y = ans && ans[i] != null ? String(ans[i]).slice(0, 60) : '', r = q.t === 'spell' ? crsNorm(y) === crsNorm(q.a) && y !== '' : y === q.a;
    if (r) ok++;
    return { id: q.id, t: q.t, q: q.q, y: y, a: q.a, ok: r };
  });
  var score = qs.length ? Math.round(ok / qs.length * 100) : 0;
  return { ok: ok, n: qs.length, score: score, grade: crsGradeOf(score), pass: score >= CRS_PASS, rv: rv };
}
function crsPay(paid, grade) { // 這次評等比已經領過的好：補發差額
  var a = CRS_RW[paid] || CRS_RW.C, b = CRS_RW[grade] || CRS_RW.C;
  return CRS_ORD.indexOf(grade) > CRS_ORD.indexOf(paid || 'C') ? [Math.max(0, b[0] - a[0]), Math.max(0, b[1] - a[1])] : [0, 0];
}
/* ===== 共用規則結束 ===== */
/* ===== 班級任務：共用規則（classroom.js 和雲端 GAS 用完全相同的程式碼） ===== */
var ASG_KINDS = { quiz: '單字測驗', learn: '單字練習', pron: '發音練習', read: '閱讀探索' };
var ASG_ST = { todo: '未開始', doing: '進行中', fix: '待訂正', wait: '等老師確認', done: '已完成', late: '已過期' };
var ASG_LIM = { ids: 60, n: [5, 50, 20], min: [3, 60, 15], pass: [50, 100, 80], tries: [0, 10, 0], coin: [0, 2000, 0], gem: [0, 30, 0] }; // [最少, 最多, 預設]
function asgNum(v, L) { if (v === '' || v === null || v === undefined) return L[2]; v = Math.round(+v); return isNaN(v) ? L[2] : Math.max(L[0], Math.min(L[1], v)); }
function asgTxt(x, n) { return String(x == null ? '' : x).replace(/[<>]/g, '').trim().slice(0, n); }
function asgDay(t) { return new Date((t || Date.now()) + 8 * 3600000).toISOString().slice(0, 10); } // 台灣日期
function asgClean(a, by, rds) { // 老師填的任務 → 存起來的格式（不合規定就丟出錯誤訊息）；rds：閱讀任務可以選的篇章 { id: 1 }
a = a || {};
var o = { title: asgTxt(a.title, 40), kind: ASG_KINDS[a.kind] ? a.kind : 'quiz', note: asgTxt(a.note, 200), src: asgTxt(a.src, 40), ids: [],
  n: asgNum(a.n, ASG_LIM.n), min: asgNum(a.min, ASG_LIM.min), pass: asgNum(a.pass, ASG_LIM.pass), tries: asgNum(a.tries, ASG_LIM.tries), fix: !!a.fix,
  due: /^\d{4}-\d{2}-\d{2}$/.test(String(a.due || '')) ? String(a.due) : '', rw: [asgNum((a.rw || [])[0], ASG_LIM.coin), asgNum((a.rw || [])[1], ASG_LIM.gem)],
  to: { cls: [], users: [] } };
var isR = o.kind === 'read';
[].concat(a.ids || []).forEach(function (id) { id = String(id); if ((isR ? !!(rds && rds[id]) : by[id] && !by[id].off) && o.ids.indexOf(id) < 0 && o.ids.length < (isR ? 20 : ASG_LIM.ids)) o.ids.push(id); });
var to = a.to || {};
[].concat(to.cls || []).forEach(function (c) { c = asgTxt(c, 20); if (c && o.to.cls.indexOf(c) < 0 && o.to.cls.length < 30) o.to.cls.push(c); });
[].concat(to.users || []).forEach(function (u) { u = asgTxt(u, 30); if (u && o.to.users.indexOf(u) < 0 && o.to.users.length < 300) o.to.users.push(u); });
if (!o.title) throw new Error('請輸入任務名稱');
if (isR ? !o.ids.length : o.ids.length < 3) throw new Error(isR ? '請至少選 1 篇閱讀' : '請至少選 3 個單字');
if (!o.to.cls.length && !o.to.users.length) throw new Error('請選擇要指定給哪些班級或學生');
return o;
}
function asgFor(a, name, cls) { return a.to.users.indexOf(name) >= 0 || (!!cls && a.to.cls.indexOf(cls) >= 0); }
function asgLate(a, now) { return !!a.due && asgDay(now) > a.due; }
function asgLeft(a, r) { return a.tries ? Math.max(0, a.tries - (r ? r.n : 0)) : 99; }
function asgSt(a, r, now) { var s = r && r.st ? r.st : 'todo'; return s !== 'done' && s !== 'wait' && asgLate(a, now) ? 'late' : s; }
function asgRow0() { return { st: 'todo', n: 0, first: null, best: 0, wrong: [], h: [], ok: false, rep: null, paid: false }; }
function asgCanStart(a, r, now) { // 可以開始測驗嗎？可以就回傳空字串，不行就回傳原因
var s = asgSt(a, r, now);
if (a.kind !== 'quiz') return '這個任務不是測驗';
if (s === 'late') return '已經過了繳交期限';
if (s === 'done') return '這個任務已經完成了';
if (s === 'fix') return '請先訂正答錯的單字，再開始測驗';
if (!asgLeft(a, r)) return '測驗次數已經用完了，請找老師';
return '';
}
function asgQuiz(a, list, by) { // 任務測驗：用課程的出題規則，題數依老師設定
var u = { ids: a.ids, adv: false }, qs = [];
while (qs.length < a.n) { var q = crsQuiz(u, list, by); if (!q.length) break; qs = qs.concat(q); }
return qs.slice(0, a.n);
}
function asgAfter(a, r, g, now) { // 交卷後更新任務成績：通過且（不用訂正或全對）＝完成；要訂正的先變成「待訂正」
r = r || asgRow0();
var wrong = [], pass = g.score >= a.pass;
g.rv.forEach(function (x) { if (!x.ok && wrong.indexOf(x.id) < 0) wrong.push(x.id); });
r.n++; if (r.first === null || r.first === undefined || r.first === '') r.first = g.score;
r.best = Math.max(r.best || 0, g.score); r.h = (r.h || []).concat([[g.score, now]]).slice(-20); r.wrong = wrong;
if (pass) r.ok = true;
r.st = a.fix && wrong.length ? 'fix' : pass ? 'done' : 'doing';
return { r: r, pass: pass, pay: r.st === 'done' && !r.paid };
}
function asgFixed(a, r) { // 訂正完成：之前通過的話就完成任務，沒通過就可以再考
if (!r || r.st !== 'fix') throw new Error('現在沒有要訂正的單字');
r.st = r.ok ? 'done' : 'doing';
return { r: r, pay: r.st === 'done' && !r.paid };
}
function asgReported(a, r, rep) { // 練習／發音任務做完：有獎勵的等老師確認後才發；沒有獎勵的直接完成
r = r || asgRow0();
if (a.kind === 'quiz') throw new Error('測驗任務要用測驗完成');
if (r.st === 'done' || r.st === 'wait') return { r: r, pay: false, already: true };
rep = rep || {};
r.rep = { n: asgNum(rep.n, [0, 999, 0]), ok: asgNum(rep.ok, [0, 999, 0]), sec: asgNum(rep.sec, [0, 36000, 0]), avg: asgNum(rep.avg, [0, 100, 0]) };
var sc = a.kind === 'pron' || a.kind === 'read' ? r.rep.avg : (r.rep.n ? Math.round(r.rep.ok / r.rep.n * 100) : 0); // 發音、閱讀：平均分數；練習：第一次就答對的比例
r.n = (r.n || 0) + 1; if (r.first === null || r.first === undefined || r.first === '') r.first = sc;
r.best = Math.max(r.best || 0, sc);
r.st = a.rw[0] || a.rw[1] ? 'wait' : 'done';
return { r: r, pay: false };
}
/* ===== 班級任務共用規則結束 ===== */
/* ===== 班級任務（雲端）：任務、成績、評語、教師負責的班級 ===== */
// 教師只能看到、管理自己負責班級的學生；超級GM 可以看全部。負責的班級由超級GM 在「班級學習管理 → 教師班級」設定
function tclsMap() { var m = {}; rows('tcls').forEach(function (r) { m[String(r[0])] = String(r[1] || '').split(/[,，]/).map(function (x) { return x.trim(); }).filter(String); }); return m; }
function tScope(g) { return g.role === 'super' ? null : (tclsMap()[g.name] || []); } // null＝全部班級
function scopeCtx(g) { // 教師看得到的學生（每次重新讀，分班改了馬上生效）；超級GM 回傳 null＝不限制
  var sc = tScope(g); if (sc === null) return null;
  var cm = clsOfAll(), names = {};
  rows('user').forEach(function (r) { var n = String(r[0]); if (n && !PERMS[r[4]] && inScope(sc, cm[n])) names[n] = 1; });
  return { cls: sc, names: names, has: function (n) { return names.hasOwnProperty(String(n)); } };
}
function needIn(S, n) { if (S && !S.has(n)) throw new Error('這位玩家不在你負責的班級'); }
function superOnly(g, what) { if (tScope(g) !== null) throw new Error('「' + what + '」會影響全部玩家，只有超級GM 可以修改'); }
function logsIn(g, S, n) { // 教師：自己的操作，以及對象是自己班上學生的紀錄
  return rows('log').filter(function (r) { return String(r[1]) === g.name || String(r[4]).split(/[,，、\s]+/).some(S.has); }).slice(-n).reverse().map(function (r) {
    return { at: iso(r[0]), by: String(r[1]), role: String(r[2]), act: String(r[3]), target: String(r[4]), reason: String(r[5]), before: String(r[6]), after: String(r[7]) };
  });
}
function mailIn(S, m) { return !S || (m.to !== '*' && m.to.length > 0 && m.to.every(S.has)); } // 教師只看收件人全是自己班上學生的信
function inScope(sc, cls) { return sc === null || (!!cls && sc.indexOf(cls) >= 0); }
function clsOfAll() { var m = {}; rankRead().forEach(function (o) { m[o.name] = o.cls || ''; }); return m; }
function stuList(sc, cm) { // 範圍內的學生（不含管理員）
  cm = cm || clsOfAll();
  return rows('user').filter(function (r) { return !PERMS[r[4]] && inScope(sc, cm[String(r[0])]); }).map(function (r) { return { name: String(r[0]), cn: String(r[7] || ''), cls: cm[String(r[0])] || '', last: iso(r[6]) }; });
}
function stuIn(g, name) { // 這位學生在老師的範圍內嗎？是就回傳 { u, cls }
  var u = findUser(name); if (!u || PERMS[u.role]) throw new Error('找不到這位學生');
  var cls = socClass(u.name); if (!inScope(tScope(g), cls)) throw new Error('這位學生不在你負責的班級');
  return { u: u, cls: cls };
}
function asgObj(r, i) { var c = parse(String(r[7] || '')) || {}; c.id = String(r[0]); c.at = dmTime(r[1]); c.by = String(r[2] || ''); c.on = String(r[3]) !== '已刪除'; c.title = String(r[4] || ''); c.kind = ASG_KINDS[r[5]] ? String(r[5]) : 'quiz'; c.to = parse(String(r[6] || '')) || { cls: [], users: [] }; c.row = i + 2; c.up = dmTime(r[8]); c.ids = c.ids || []; c.rw = c.rw || [0, 0]; return c; }
function asgAll() { return sheet('asg').getDataRange().getValues().slice(1).map(function (r, i) { return r[0] === '' ? null : asgObj(r, i); }).filter(Boolean); }
function asgGet(id) { return asgAll().filter(function (a) { return a.id === String(id || ''); })[0] || null; }
function asgCfg(a) { return JSON.stringify({ ids: a.ids, src: a.src, n: a.n, min: a.min, pass: a.pass, tries: a.tries, fix: a.fix, due: a.due, rw: a.rw, note: a.note }); }
function asgPub(a) { return { id: a.id, title: a.title, kind: a.kind, ids: a.ids, src: a.src, n: a.n, min: a.min, pass: a.pass, tries: a.tries, fix: a.fix, due: a.due, rw: a.rw, note: a.note, at: a.at }; }
function asrObj(r, i) { var x = parse(String(r[7] || '')) || {}; return { row: i + 2, id: String(r[0]), name: String(r[1]), st: String(r[2] || 'todo'), n: +r[3] || 0, first: r[4] === '' ? null : +r[4], best: +r[5] || 0, wrong: String(r[6] || '').split(',').filter(String), h: x.h || [], ok: !!x.ok, rep: x.rep || null, paid: r[8] === true || String(r[8]).toUpperCase() === 'TRUE', up: dmTime(r[9]), by: String(r[10] || '') }; }
function asrAll() { return sheet('asr').getDataRange().getValues().slice(1).map(function (r, i) { return r[0] === '' ? null : asrObj(r, i); }).filter(Boolean); }
function asrFind(id, name) { return asrAll().filter(function (x) { return x.id === id && x.name === name; })[0] || null; }
function asrPut(id, name, r, by) {
  var row = [id, name, r.st, r.n, r.first === null || r.first === undefined ? '' : r.first, r.best || 0, (r.wrong || []).join(','), JSON.stringify({ h: r.h || [], ok: !!r.ok, rep: r.rep || null }), !!r.paid, new Date(), by || ''];
  if (r.row) sheet('asr').getRange(r.row, 1, 1, row.length).setValues([row]); else { sheet('asr').appendRow(row); r.row = sheet('asr').getLastRow(); }
}
function asrPub(r) { return r ? { st: r.st, n: r.n, first: r.first, best: r.best, wrong: r.wrong, h: r.h, ok: r.ok, rep: r.rep, paid: r.paid, up: r.up } : null; }
function asgPay(name, a, txid) { // 發任務獎勵（只發一次；成績列的「已發獎勵」打勾）
  var w = getWallet(name), wl = walletOf(w), at = Math.max(Date.now(), w ? w.at + 1 : 0);
  wl.starCoin += a.rw[0]; wl.starGem += a.rw[1];
  putWallet(name, wl, at, w, '班級任務', txid, a.title);
  return { wallet: wl, at: at };
}
function asgMine(u) { var cls = socClass(u.name); return { cls: cls, list: asgAll().filter(function (a) { return a.on && asgFor(a, u.name, cls); }) }; }
function cmtOf(name) { return rows('cmt').filter(function (r) { return String(r[3]) === name; }).slice(-30).reverse().map(function (r) { return { id: String(r[0]), at: dmTime(r[1]), by: String(r[2] || ''), text: String(r[4] || ''), read: r[5] === true || String(r[5]).toUpperCase() === 'TRUE' }; }); }
function onlStudy(days) { // 最近幾天每位玩家的學習秒數、最後學習日（只讀「在線紀錄」最後 6000 列）
  var sh = sheet('onl'), last = sh.getLastRow(), o = {}; if (last < 2) return o;
  var from = Math.max(2, last - 5999), v = sh.getRange(from, 1, last - from + 1, 4).getValues(), cut = asgDay(Date.now() - (days - 1) * 864e5);
  v.forEach(function (r) {
    var d = dstr(r[0]), n = String(r[1] || ''), s = +r[3] || 0; if (!n || !s) return;
    var x = o[n] = o[n] || { sec: 0, last: '' }; if (d >= cut) x.sec += s; if (d > x.last) x.last = d;
  });
  return o;
}
function lpSum() { var o = {}; rows('lp').forEach(function (r) { var n = String(r[0]), x = o[n] = o[n] || { units: 0, pass: 0, sum: 0 }; x.units++; if (+r[2] >= CRS_PASS) x.pass++; x.sum += +r[2] || 0; }); return o; }
function asgEditable(g, a) { // 自己建立的任務才能改；超級GM 都可以改
  if (!a || !a.on) throw new Error('找不到這個任務');
  if (g.role !== 'super' && a.by !== g.name) throw new Error('只能修改自己建立的任務');
}
function asgTargetsOk(g, a) { // 教師只能指定給自己負責的班級和學生
  var sc = tScope(g); if (sc === null) return;
  if (!sc.length) throw new Error('你還沒有負責的班級，請超級GM 在「班級學習管理 → 教師班級」設定');
  a.to.cls.forEach(function (c) { if (sc.indexOf(c) < 0) throw new Error('「' + c + '」不是你負責的班級'); });
  if (a.to.users.length) { var cm = clsOfAll(); a.to.users.forEach(function (n) { var u = findUser(n); if (!u || PERMS[u.role] || !inScope(sc, cm[n])) throw new Error('學生「' + n + '」不在你負責的班級'); }); }
}
/* ---------- 我的學習：課程與正式測驗（第三階段） ----------
   出題和改分都在雲端：quizStart 只把題目和選項送給玩家（不含答案），答案留在「正式測驗」表；
   quizSubmit 由雲端改分、記到「課程成績」，評等比之前好才補發獎勵差額。單字從遊戲網站的 wordbank.js 讀（雲端硬碟留一份副本）。 */
var WB_URL = 'https://sindy1687.github.io/English20261219-playing/wordbank.js'; // 換網址：指令碼屬性 WORDBANK_URL
var WB_FILE = '單字題庫.json', QA_KEEP_DAYS = 90, QA_DAY_MAX = 60;
function wbFetch() {
  var url = PropertiesService.getScriptProperties().getProperty('WORDBANK_URL') || WB_URL;
  var r = UrlFetchApp.fetch(url + (url.indexOf('?') < 0 ? '?t=' : '&t=') + Date.now(), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('網站回應 ' + r.getResponseCode());
  var w = [], st = [];
  r.getContentText('UTF-8').split('\n').forEach(function (ln) {
    ln = ln.trim().replace(/,$/, '');
    if (/^\{"id":/.test(ln)) { var o = parse(ln); if (o) w.push([o.id, o.lv, +o.n || 0, o.term || '', +o.lesson || 0, o.en, o.ans, o.spell ? 1 : 0, o.s]); }
    else if (/^\{"stage":/.test(ln)) { var s = parse(ln); if (s) st.push([s.stage, s.lv, s.words]); }
  });
  if (w.length < 100 || !st.length) throw new Error('單字題庫格式不對');
  return { at: Date.now(), w: w, st: st };
}
function wbRaw() { // 先看快取，再看雲端硬碟的副本（1 天內），太舊才重新去網站讀；網站讀不到就用舊副本
  var c = txCache(), hit = wbCacheGet(c); if (hit) return hit;
  var it = cfgFolder().getFilesByName(WB_FILE), f = it.hasNext() ? it.next() : null, old = f ? parse(f.getBlob().getDataAsString()) : null;
  if (!old || Date.now() - (+old.at || 0) > 864e5) {
    try { var nw = wbFetch(), s = JSON.stringify(nw); if (f) f.setContent(s); else cfgFolder().createFile(WB_FILE, s, MimeType.PLAIN_TEXT); old = nw; }
    catch (e) { if (!old) throw new Error('讀不到單字題庫（' + (e.message || e) + '），請稍後再試'); }
  }
  wbCachePut(c, old);
  return old;
}
function wbCachePut(c, o) { // 快取每個值最多 100KB：切成幾段存
  if (!c) return; try { var s = JSON.stringify(o), m = {}, n = Math.ceil(s.length / 25000); for (var i = 0; i < n; i++) m['wb_raw_' + i] = s.slice(i * 25000, (i + 1) * 25000); m.wb_raw_n = String(n); c.putAll(m, 21600); } catch (e) { }
}
function wbCacheGet(c) {
  if (!c) return null; try { var n = +c.get('wb_raw_n') || 0; if (!n) return null; var ks = []; for (var i = 0; i < n; i++) ks.push('wb_raw_' + i); var h = c.getAll(ks), s = ''; for (i = 0; i < n; i++) { if (h[ks[i]] == null) return null; s += h[ks[i]]; } return parse(s); } catch (e) { return null; }
}
function wbBank() { // 套用 GM 在「教材題庫」改過的單字、新增的單字和關卡（規則和遊戲的 wordApply 相同）
  var raw = wbRaw(), W = (cfgPub() || {}).words || {}, ed = W.edit || {}, by = {}, list = [];
  var zh = function (s) { return (s || []).map(function (x) { return x[1]; }).join('；'); };
  raw.w.forEach(function (r) {
    var e = ed[r[0]] || {}, w = { id: r[0], lv: r[1], n: r[2], term: r[3], lesson: r[4], en: cleanTxt(e.en, 40).trim() || r[5], ans: cleanTxt(e.ans, 40).trim() || r[6], spell: typeof e.spell === 'boolean' ? e.spell : !!r[7], off: e.off === true };
    w.zh = zh(cleanMeans(e.s) || r[8]); by[w.id] = w; list.push(w);
  });
  (Array.isArray(W.add) ? W.add : []).forEach(function (a) {
    if (!a || !/^c\d{1,5}$/.test(a.id) || by[a.id]) return;
    var en = cleanTxt(a.en, 40).trim(); if (!en) return;
    var ans = cleanTxt(a.ans, 40).trim() || en, w = { id: a.id, lv: a.lv === 'junior' ? 'junior' : 'elem', n: 0, term: '', lesson: 0, en: en, ans: ans, spell: a.spell !== false && /^[A-Za-z]+$/.test(ans), off: a.off === true };
    w.zh = zh(cleanMeans(a.s) || [['n', '（還沒有中文）']]); by[w.id] = w; list.push(w);
  });
  var stages = raw.st.map(function (s) {
    var ov = (W.stages || {})[s[0]], ids = Array.isArray(ov) ? ov.filter(function (id, j, L) { return by[id] && L.indexOf(id) === j; }) : s[2].slice();
    ids = ids.filter(function (id) { return by[id] && !by[id].off; });
    if (ids.length < 4) ids = s[2].filter(function (id) { return by[id] && !by[id].off; });
    return { stage: s[0], lv: s[1], words: ids.slice(0, 40) };
  });
  return { list: list, by: by, stages: stages };
}
function crsUnitOf(B, id) { id = String(id || ''); return crsUnits({ words: B.list, stages: B.stages }).filter(function (u) { return u.id === id; })[0] || null; }
function lpRow(name, unit) {
  var v = sheet('lp').getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === name && String(v[i][1]) === unit) return { row: i + 1, score: +v[i][2] || 0, grade: String(v[i][3] || ''), paid: String(v[i][4] || ''), coin: +v[i][5] || 0, gem: +v[i][6] || 0, n: +v[i][7] || 0, pass: +v[i][8] || 0 };
  return null;
}
function crsBest(name) { var o = {}; rows('lp').forEach(function (r) { if (String(r[0]) === name) o[String(r[1])] = { score: +r[2] || 0, grade: String(r[3] || ''), paid: String(r[4] || ''), n: +r[7] || 0 }; }); return o; }
function qaFind(id) { // 找考卷：先用快取記住的列號，找不到再從最下面往上找
  if (!id) return null; var sh = sheet('qa'), last = sh.getLastRow(); if (last < 2) return null;
  var pick = function (r, row) { return { row: row, id: String(r[0]), name: String(r[1]), unit: String(r[2]), at: dmTime(r[3]), qs: String(r[4] || ''), res: String(r[8] || ''), st: String(r[7] || '') }; };
  var c = txCache(), hint = c ? +c.get('qa_' + id) || 0 : 0;
  if (hint >= 2 && hint <= last) { var v0 = sh.getRange(hint, 1, 1, 9).getValues()[0]; if (String(v0[0]) === id) return pick(v0, hint); }
  var from = Math.max(2, last - 4999), v = sh.getRange(from, 1, last - from + 1, 9).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (String(v[i][0]) === id) return pick(v[i], from + i);
  return null;
}
/** 把 QA_KEEP_DAYS 天以前的考卷刪掉（成績留在「課程成績」，每次交卷也記在「交易紀錄」）。每天自動備份後執行 */
function archiveQa() {
  return withLock(function () {
    var sh = sheet('qa'), last = sh.getLastRow(); if (last < 2) return 0;
    var cut = Date.now() - QA_KEEP_DAYS * 864e5, v = sh.getRange(2, 4, last - 1, 1).getValues(), n = 0;
    while (n < v.length && dmTime(v[n][0]) && dmTime(v[n][0]) < cut) n++;
    if (n) sh.deleteRows(2, n);
    return n;
  });
}
function getWallet(name) { return typeof dsReadPick === 'function' ? dsReadPick('wallet', name, getWalletSheet) : getWalletSheet(name); } // 讀取切換：鎖裡面（會改錢的動作）一定讀試算表
function getWalletSheet(name) {
  var v = sheet('wallet').getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) {
    var w = {}; WALLET_KEYS.forEach(function (k, j) { w[k] = +v[i][walletColumn(k)] || 0; });
    return { row: i + 1, wallet: w, at: +v[i][6] || 0, mark: String(v[i][8] === undefined ? '' : v[i][8]) }; // mark：最後一筆公會交易（星語公會.gs 的 gdPay）
  }
  return null;
}
function putWallet(name, w, at, old, src, tx, note) { // old：剛讀過的錢包（有就不用再讀一次試算表）；src：寫進資源紀錄的來源
  var row = walletRow(name,w,at);
  old = old === undefined ? getWalletSheet(name) : old; var sh = sheet('wallet'), wr = old && old.row ? old.row : 0;
  if (old && !wr) { var hit = getWalletSheet(name); wr = hit ? hit.row : 0; } // 從雲端資料庫讀到的錢包沒有列號：到試算表找
  if (wr) sh.getRange(wr, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
  var c = txCache(); if (c) try { c.put('wat_' + name, String(at), 21600); } catch (e) { } // 在線心跳用：錢包有沒有更新
  if (src) ledgSafe(function () { ledgWallet(name, old, w, src, tx, note); });
  if (typeof dsMirror === 'function') dsMirror('wallet', name, { w: w, at: at }); // 星語雲端資料庫：同步寫入（第二階段）
}
/* ----- 錢包合併：斷線或兩台裝置同時玩，只把「這台裝置增減多少」加到雲端，不用舊餘額整個蓋掉 -----
   wallet.m = { id: 這次上傳的編號, b: 上次和雲端對過的餘額, t: [{ id, w }] 之前送出但沒收到回應的上傳 }
   「錢包」分頁第 10 欄記住最近處理過的編號：回應遺失後重送，不會重複加 */
var WP_OUT = null, WP_COL = 10, WP_KEEP = 40;
function wpReply(o) { if (o && typeof o === 'object' && !Array.isArray(o)) { o.wv = 1; if (WP_OUT) o.wpush = WP_OUT; } return o; }
function wpNum(w, k) { var n = Math.round(+((w || {})[k])); return isFinite(n) ? n : 0; }
function walletMerge(u, wallet, at, log, m) {
  var hit = getWalletSheet(u.name), old = hit || getWallet(u.name), ap = [], find = function (id) { return ap.filter(function (x) { return x[0] === id; })[0]; };
  if (hit) try { ap = JSON.parse(sheet('wallet').getRange(hit.row, WP_COL).getValue() || '[]'); if (!Array.isArray(ap)) ap = []; } catch (e) { ap = []; }
  var me = find(m.id); // [編號, 最後一筆紀錄的時間, 1＝已經併入後來的上傳]
  if (old && me) { WP_OUT = { id: m.id, wallet: old.wallet, at: old.at }; if (me[2]) WP_OUT.skip = 1; return { success: true, at: old.at, wallet: old.wallet }; }
  var ref = m.b, seen = 0, tries = [].concat(m.t || []).slice(-30).filter(function (t) { return t && /^[a-z0-9]{8,24}$/.test(t.id) && t.w; });
  tries.forEach(function (t) { var x = find(t.id); if (x && !x[2]) { ref = t.w; seen = +x[1] || 0; } });
  var nw = {}; WALLET_KEYS.forEach(function (k) { nw[k] = Math.max(0, old ? wpNum(old.wallet, k) + wpNum(wallet, k) - wpNum(ref, k) : wpNum(wallet, k)); });
  at = Math.min(+at || Date.now(), Date.now() + 60000); if (old) at = Math.max(at, old.at + 1);
  log = [].concat(log || []).filter(function (x) { return x && !(+x.at <= seen); });
  walletSave(u, old, nw, at, log);
  tries.forEach(function (t) { if (!find(t.id)) ap.push([t.id, 0, 1]); });
  ap.push([m.id, log.reduce(function (a, x) { return Math.max(a, +x.at || 0); }, seen), 0]);
  if (!hit) hit = getWalletSheet(u.name); if (hit) sheet('wallet').getRange(hit.row, WP_COL).setValue(JSON.stringify(ap.slice(-WP_KEEP)));
  WP_OUT = { id: m.id, wallet: nw, at: at };
  return { success: true, at: at, wallet: nw };
}
function walletPush(u, wallet, at, log) { // 玩家上傳錢包：保底計數只認雲端；一次增加太多會留下提醒；舊版網頁（沒有 m）維持雲端比較新就不收
  var m = wallet && wallet.m; if (m && m.b && /^[a-z0-9]{8,24}$/.test(m.id)) return walletMerge(u, wallet, at, log, m);
  var old = getWallet(u.name); at = Math.min(+at || Date.now(), Date.now() + 60000); // 時間不能比現在晚太多（避免永遠蓋過雲端）
  if (old && old.at > at) return { success: true, stale: true, wallet: old.wallet, at: old.at };
  var nw = {}; WALLET_KEYS.forEach(function (k) { nw[k] = Math.max(0, Math.round(+(wallet || {})[k] || 0)); });
  walletSave(u, old, nw, at, log);
  return { success: true, at: at, wallet: nw };
}
function walletSave(u, old, nw, at, log) {
  if (old) {
    nw.pityCount = old.wallet.pityCount;
    var up = {}; Object.keys(WALLET_WARN).forEach(function (k) { var d = nw[k] - (+old.wallet[k] || 0); if (d > WALLET_WARN[k]) up[k] = d; });
    if (Object.keys(up).length && !PERMS[u.role]) gmLog({ name: u.name, role: 'player' }, '錢包異常增加', u.name, '一次增加：' + JSON.stringify(up), old.wallet, nw);
  }
  putWallet(u.name, nw, at, old);
  ledgSafe(function () { ledgPush(u.name, old ? old.wallet : null, nw, log); });
}
function walletOf(w) { var o = {}; WALLET_KEYS.forEach(function (k) { o[k] = Math.max(0, Math.round(+((w || {}).wallet || {})[k] || 0)); }); return o; }
function shopCur(c) { return /gem|鑽/i.test(String(c || '')) ? 'gem' : 'coin'; }
function shopLimit(l) { l = String(l || '').trim(); return /day|天|日/i.test(l) ? 'day' : /week|週|周/i.test(l) ? 'week' : /once|一次|永久/i.test(l) ? 'once' : ''; }
function dstr(x) { if (x instanceof Date) return ymd(x); var m = String(x || '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/); return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : String(x); }
function shopPer(lim) { // 限購的計算期間：每天、每週（週一換）、一次
  var t = ymd(new Date()); if (lim === 'day') return t; if (lim === 'once') return 'once';
  var d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return 'W' + d.toISOString().slice(0, 10);
}
/** 購買、召喚：雲端硬碟的副本稍後再寫，玩家不用等（星語雲端資料庫.gs 的 dsLate；那個檔案還是舊版就照原本的方式當場寫） */
function txLate(name, fn) { return typeof dsLate === 'function' ? dsLate(name, fn) : fn(); }
function txCache() { try { return CacheService.getScriptCache(); } catch (e) { return null; } }
function txFind(name, txid) { // 同一個交易編號只會執行一次（網路重送時回傳上次的結果）
  if (!txid) return null; txid = String(txid);
  var c = txCache(); if (c) { var hit = c.get('tx_' + name + '_' + txid); return hit ? parse(hit) : null; } // 先查快取（重送都在幾秒內），不用每次讀整張交易紀錄
  var v = rows('tx'); for (var i = v.length - 1; i >= 0; i--) if (String(v[i][8]) === txid && String(v[i][1]) === String(name)) return parse(String(v[i][9]));
  return null;
}
function txAdd(name, kind, what, q, cost, cur, per, txid, res) {
  var s = JSON.stringify(res); sheet('tx').appendRow([new Date(), name, kind, safe(what), q, cost, cur, per, String(txid || uid()), s]);
  var c = txCache(); if (c && txid) try { c.put('tx_' + name + '_' + txid, s, 21600); } catch (e) { }
}
function txOf(name, n) {
  return rows('tx').filter(function (r) { return String(r[1]) === String(name); }).slice(-n).reverse().map(function (r) {
    return { at: iso(r[0]), kind: String(r[2]), what: String(r[3]), q: +r[4] || 0, cost: +r[5] || 0, cur: String(r[6]) };
  });
}
function gotSet(name) { var g = {}; rows('claim').forEach(function (r) { if (String(r[0]) === String(name)) g[String(r[1])] = 1; }); return g; }
function myMails(name) { return readMails().filter(function (m) { return (m.to === '*' || m.to.indexOf(name) >= 0) && inRange(m); }); }
function delSet(name) { var g = {}; rows('mdel').forEach(function (r) { if (String(r[0]) === String(name)) g[String(r[1])] = 1; }); return g; }
function liveMails(name) { var del = delSet(name); return myMails(name).filter(function (m) { return !del[m.id]; }); } // 玩家自己刪掉的信不再顯示

/* ----- 卡片升星規則（和 js/cardgame.js 同一套；tests/card-star.check.cjs 會核對兩邊一致，遊戲新增卡片時這裡也要加編號） ----- */
var ST_TOP = 10, ST_STAGE_MAX = [2, 3, 4, 5, 6], ST_LV = [0, 20, 40, 60, 80, 100, 100], ST_LV_STAGE = [20, 40, 60, 99, 100], ST_FRAG = [0, 0, 100, 200, 400, 800, 1600];
var ST_CARDS = { // 初始稀有度-最終稀有度（0 N、1 R、2 SR、3 SSR）：卡號；L＝等級上限固定 100（新年、世界王）
  '0-1': [1, 2, 22, 41, 42, 94, 95, 96, 97, 98, 99],
  '1-2': [3, 4, 5, 14, 15, 23, 24, 33, 34, 35, 43, 44, 45, 74, 77, 80, 83, 87],
  '2-3': [6, 16, 26, 36, 46, 51, 53, 55, 57, 59],
  '2-2': [7, 8, 17, 18, 27, 28, 37, 38, 47, 48, 75, 79, 81, 84, 85],
  '3-3': [9, 10, 19, 20, 29, 30, 39, 40, 49, 50, 52, 54, 56, 58, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72],
  '0-0': [11, 32],
  '0-3': [12, 21, 31],
  '1-3': [13],
  '1-1': [25],
  '0-2': [73, 76, 78, 82, 86, 88],
  '3-3-L': [89, 90, 91, 92, 93, 901, 902, 903, 904, 905, 906, 907]
};
var ST_EVO = { 11: 1, 32: 1, 25: 1, 12: 1, 21: 1, 31: 1, 13: 1, 6: 1, 16: 1, 26: 1, 36: 1, 46: 1, 51: 1, 53: 1, 55: 1, 57: 1, 59: 1, 73: 1, 76: 1, 78: 1, 82: 1, 86: 1, 88: 1 }; // 遊戲裡有指定進化路線的卡：GM 改稀有度時沿用原本的最終稀有度
var ST_MAP = null;
function stFrag(star) { return ST_FRAG[star] || ST_FRAG[6] * Math.pow(2, star - 6); }
function stDef(cid, cfg) { // cfg：一次查很多張時先讀好 cfgPub() 傳進來，不要每張都重讀。 卡片的最終稀有度；GM 在「卡牌管理」改過稀有度、新增的卡片也算
  if (!ST_MAP) { ST_MAP = {}; Object.keys(ST_CARDS).forEach(function (k) { var p = k.split('-'); ST_CARDS[k].forEach(function (i) { ST_MAP[i] = { i: +p[0], e: +p[1], L: p[2] === 'L' }; }); }); }
  var g = cfg || cfgPub(), add = (g.added || []).filter(function (a) { return +a.id === +cid; })[0], base = ST_MAP[add ? +add.from : +cid]; if (!base) throw new Error('雲端還沒有這張卡片的資料，請告訴老師');
  var o = add || (g.cards || {})[cid] || {}, R = { N: 0, R: 1, SR: 2, SSR: 3 }, i = R[o.rar] != null ? R[o.rar] : base.i, m = o.maxRar === 'SSR+' ? 4 : R[o.maxRar];
  var e = m != null ? Math.max(i, m) : o.rar && ST_EVO[+cid] == null && !base.L ? (i >= 2 ? i : i + 1) : Math.max(i, base.e);
  return { i: i, e: e, L: base.L };
}
function stRule(c) { // 這張卡現在的星數、星數上限、升星需要的等級
  var d = stDef(c.cid), g = Math.max(0, Math.min(4, c.stage == null ? d.i : Math.round(+c.stage) || 0)), star = Math.round(+c.star) || ST_STAGE_MAX[g];
  var lv = ST_LV[Math.max(1, Math.min(6, star))]; return { star: star, max: d.L || g >= d.e ? ST_TOP : ST_STAGE_MAX[g], lv: d.L ? Math.min(100, lv) : Math.min(lv, ST_LV_STAGE[g]) };
}
function stUp(oldData, newData, name) { // 存檔上傳時，星數比雲端多、又不是走 cardStar 的卡：記進資源紀錄給 GM 查，不擋存檔
  var a = parse((oldData || {})['zodiac_cg_cards_' + name] || ''), b = parse(newData['zodiac_cg_cards_' + name] || ''), m = {}, out = []; if (!Array.isArray(a) || !Array.isArray(b)) return out;
  a.forEach(function (c) { if (c) m[c.uid] = Math.round(+c.star) || 0; });
  b.forEach(function (c) { var o = c && m[c.uid], n = c && Math.round(+c.star) || 0; if (o && n > o) out.push({ cid: c.cid, from: o, to: n }); }); return out;
}

/* ================= 訊息與公告 ================= */
function mailObj(r) {
  var rw = []; try { rw = JSON.parse(r[4] || '[]'); } catch (e) { }
  var to = String(r[1] || '').trim();
  return { id: String(r[0]), to: to === '*' ? '*' : to.split(/[,，\s]+/).filter(String), title: String(r[2] || ''), body: String(r[3] || ''), rewards: rw,
    end: r[5] instanceof Date ? ymd(r[5]) : String(r[5] || ''), at: iso(r[6]), fromName: r[7] || '老師' };
}
function newsObj(r) {
  return { id: String(r[0]), title: String(r[1] || ''), body: String(r[2] || ''), start: r[3] instanceof Date ? ymd(r[3]) : String(r[3] || ''),
    end: r[4] instanceof Date ? ymd(r[4]) : String(r[4] || ''), pop: r[5] === true || String(r[5]).toUpperCase() === 'TRUE', at: iso(r[6]),
    to: /^cls:/.test(String(r[7] || '')) ? 'cls' : '*', cls: /^cls:/.test(String(r[7] || '')) ? String(r[7]).slice(4).split(',').filter(String) : [], by: String(r[8] || '') };
}
function newsFor(n, cls) { return n.to === '*' || (!!cls && n.cls.indexOf(cls) >= 0); } // 全服公告，或發給這個班級的公告
function newsIn(S, n) { return !S || (n.to !== '*' && n.cls.length > 0 && n.cls.every(function (c) { return S.cls.indexOf(c) >= 0; })); } // 教師只能改、刪只發給自己班級的公告
function readMails() { return rows('mail').map(mailObj).reverse(); }
function readNews() { return rows('news').map(newsObj).reverse(); }
function inRange(x) {
  var now = new Date(), a = x.start ? new Date(x.start + 'T00:00:00') : null, b = x.end ? new Date(x.end + 'T23:59:59') : null;
  return !(a && now < a) && !(b && now > b);
}
function removeById(k, id) { var sh = sheet(k), v = sh.getDataRange().getValues(); for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === String(id)) sh.deleteRow(i + 1); }

/* ================= 工具 ================= */
function book() { // 後台試算表：程式綁在試算表上就用那一份；獨立的 Apps Script 專案用 setup 建立的那一份
  var a = SpreadsheetApp.getActive(); if (a) return a;
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  throw new Error('雲端後台還沒設定好：請在 Apps Script 選擇 setup 按「執行」');
}
function sheet(k) {
  var ss = book(), sh = ss.getSheetByName(SH[k]);
  if (!sh) { sh = ss.insertSheet(SH[k]); sh.getRange(1, 1, 1, HEAD[k].length).setValues([HEAD[k]]).setFontWeight('bold').setBackground('#e8dcff'); sh.setFrozenRows(1); }
  return sh;
}
function rows(k) { var v = sheet(k).getDataRange().getValues(); v.shift(); return v.filter(function (r) { return r[0] !== '' && r[0] !== null; }); }
function safe(x) { x = String(x == null ? '' : x); return /^[=+\-@]/.test(x) ? "'" + x : x; } // 避免文字被試算表當成公式
var LOCK_DEPTH = 0; // 已經拿到鎖時再呼叫 withLock 就直接執行（同一次執行不重複拿鎖）
function withLock(fn) {
  if (LOCK_DEPTH) return fn();
  var l = LockService.getScriptLock(), t0 = Date.now(), t1; try { l.waitLock(20000); } catch (e) { lkNote(Date.now() - t0, 0, 1); throw e; } t1 = Date.now(); LOCK_DEPTH++;
  try { return fn(); } finally { LOCK_DEPTH--; l.releaseLock(); lkNote(t1 - t0, Date.now() - t1); if (!LOCK_DEPTH && typeof socFlush === 'function') try { socFlush(); } catch (e) { } } // 排程觸發（沒有 doPost）也要把排隊的即時層寫入送出去
}
function withLockTry(ms, fn) { // 只等一下下；拿不到鎖就回傳 null，由呼叫端決定之後再做
  if (LOCK_DEPTH) return fn();
  var l = LockService.getScriptLock(), t0 = Date.now(), t1; if (!l.tryLock(ms)) return null; t1 = Date.now(); LOCK_DEPTH++;
  try { return fn(); } finally { LOCK_DEPTH--; l.releaseLock(); lkNote(t1 - t0, Date.now() - t1); if (!LOCK_DEPTH && typeof socFlush === 'function') try { socFlush(); } catch (e) { } }
}
/* 全站鎖的統計（GM「雲端存檔」頁）：只記等超過 1 秒、占住超過 1 秒、逾時的，平常不多寫任何東西。是估算值，不影響功能 */
var LK_ACT = '', LK_M = null;
function lkNote(wait, hold, bad) { if (wait < 1000 && hold < 1000 && !bad) return; (LK_M = LK_M || []).push([LK_ACT || '其他排程', wait, hold, bad ? 1 : 0]); }
function lkFlush() { // 屬性 LKU：{ d 日期, h: { 動作: [占住次數, 占住毫秒合計, 最久] }, w: [等待次數, 合計, 最久], to: { 動作: 逾時次數 } }
  if (!LK_M) return; var L = LK_M; LK_M = null;
  try {
    var p = PropertiesService.getScriptProperties(), d = ymd(new Date()), o = parse(p.getProperty('LKU')) || {}; if (o.d !== d) o = { d: d, h: {}, w: [0, 0, 0], to: {} };
    L.forEach(function (x) { var a = String(x[0]).slice(0, 24), h; if (x[2] >= 1000) { h = o.h[a] = o.h[a] || [0, 0, 0]; h[0]++; h[1] += x[2]; h[2] = Math.max(h[2], x[2]); } if (x[1] >= 1000) { o.w[0]++; o.w[1] += x[1]; o.w[2] = Math.max(o.w[2], x[1]); } if (x[3]) o.to[a] = (o.to[a] || 0) + 1; });
    var ks = Object.keys(o.h).sort(function (a, b) { return o.h[b][1] - o.h[a][1]; }); ks.slice(40).forEach(function (k) { delete o.h[k]; }); ks = Object.keys(o.to).sort(function (a, b) { return o.to[b] - o.to[a]; }); ks.slice(40).forEach(function (k) { delete o.to[k]; });
    p.setProperty('LKU', JSON.stringify(o));
  } catch (e) { }
}
function uid() { return Utilities.getUuid().slice(0, 12); }
function ymd(d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function iso(d) { return d instanceof Date ? d.toISOString() : String(d || ''); }

/* ================= 第一次安裝 ================= */
/** 建立工作表、超級GM 帳號、每日自動備份，並放入預設商品（已經有商品的話不會覆蓋） */
function setup() {
  if (!TEACHER_PASSWORD || TEACHER_PASSWORD === '請改成老師密碼' || TEACHER_PASSWORD.length < 6) throw new Error('請先把程式最上面的 TEACHER_PASSWORD 改成你的老師密碼（至少 6 個字）');
  if (!SpreadsheetApp.getActive() && !PropertiesService.getScriptProperties().getProperty('SHEET_ID')) { // 獨立專案：自動建立資料夾和後台試算表
    var home = DriveApp.createFolder('星語魔法學院雲端'), nb = SpreadsheetApp.create('星語魔法學院後台');
    DriveApp.getFileById(nb.getId()).moveTo(home);
    PropertiesService.getScriptProperties().setProperty('SHEET_ID', nb.getId());
    Logger.log('已建立雲端資料夾「星語魔法學院雲端」和試算表：' + nb.getUrl());
  }
  ['user', 'item', 'mail', 'news', 'wallet', 'claim', 'log', 'setting', 'tx', 'rank', 'rwd', 'friend', 'block', 'dm', 'report', 'mkt', 'mbox', 'mtx', 'bagw', 'want', 'bc', 'onl', 'ledg', 'tk', 'tkm', 'mdel', 'tw', 'tdef', 'pt', 'tlog', 'teq', 'ld', 'rd', 'rdm', 'rart', 'rlog', 'rnote', 'rch', 'ral', 'rps', 'rcl', 'rev', 'revc', 'rrv', 'rwl', 'rdq', 'qa', 'lp', 'asg', 'asr', 'cmt', 'tcls', 'ms'].forEach(sheet);
  var sst = sheet('setting'), have = rows('setting').map(function (r) { return String(r[0]); });
  SETTING_ROWS.forEach(function (r) { if (have.indexOf(r[0]) < 0) sst.appendRow(r); });
  var mr = findSettingRow('維護模式'); if (mr) sst.getRange(mr, 2).insertCheckboxes();
  sheet('user').getRange(1, 1, 1, HEAD.user.length).setValues([HEAD.user]).setFontWeight('bold').setBackground('#e8dcff'); // 舊版試算表補上新欄位
  TEACHER_ACCOUNTS.forEach(function (name) { // 老師帳號：沒有就建立，有就重設密碼
    var salt = Utilities.getUuid(), u = findUser(name);
    if (u) sheet('user').getRange(u.row, 2, 1, 4).setValues([[salt, hash(salt, TEACHER_PASSWORD), '', 'super']]);
    else sheet('user').appendRow([name, salt, hash(salt, TEACHER_PASSWORD), '', 'super', new Date(), '']);
  });
  var sh = sheet('item');
  if (sh.getLastRow() <= 1) {
    var data = [["特價","exp_m",2,1200,"金幣",2000,"每天",1,"","","",true],["特價","exp_l",1,2100,"金幣",3500,"每天",1,"","","",true],["特價","enh",2,960,"金幣",1600,"每天",1,"","","",true],["特價","star_s",1,900,"金幣",1500,"每天",1,"","","",true],["特價","star_l",1,3000,"金幣",5000,"每天",1,"","","",true],["特價","wq_feather",3,360,"金幣",600,"每天",1,"","","",true],["特價","wq_charm",2,360,"金幣",600,"每天",1,"","","",true],["特價","wq_potion",3,360,"金幣",600,"每天",1,"","","",true],["特價","exp_s",5,900,"金幣",1500,"每天",1,"","","",true],["道具","exp_s",1,300,"金幣","","","","","","",true],["道具","exp_m",1,1000,"金幣","","","","熱賣","","",true],["道具","exp_l",1,3500,"金幣","","","","","","",true],["道具","enh",1,800,"金幣","","","","","","",true],["道具","star_s",1,1500,"金幣","","","","","","",true],["道具","wq_potion",1,200,"金幣","","","","","","",true],["道具","wq_feather",1,200,"金幣","","","","","","",true],["道具","wq_hourglass",1,250,"金幣","","","","","","",true],["道具","wq_charm",1,300,"金幣","","","","","","",true],["星願券","tix",1,2000,"金幣","","每週",5,"","","",true],["星願券","tix",10,450,"星鑽",500,"","","九折","","",true],["星鑽","rename",1,500,"星鑽","","","","","","",true],["星鑽","star_l",1,400,"星鑽","","","","","","",true],["星鑽","exp_l",3,300,"星鑽","","","","","","",true],["星鑽","evo_l",1,600,"星鑽","","每週",2,"","","",true]];
    sh.getRange(2, 1, data.length, HEAD.item.length).setValues(data);
    sh.getRange(2, 12, data.length, 1).insertCheckboxes();
    sh.getRange(2, 12, data.length, 1).setValue(true);
    itemRules(sh);
  }
  sheet('user').hideColumns(2, 2); // 隱藏 salt / hash
  folder(); backupFolder(); cfgFolder();
  setAutoBackup(true); rwdSetTrig(true); // 排行榜獎勵的雲端排程（每 10 分鐘檢查）
  Logger.log('玩家存檔資料夾：' + folder().getUrl());
  Logger.log('備份資料夾：' + backupFolder().getUrl() + '（每天凌晨 3 點自動備份）');
  Logger.log('完成！接著請「部署」→「新增部署作業」→ 網頁應用程式（執行身分：我／存取：所有人）');
}

/* ================= 排行榜 ================= */
// 玩家上傳存檔時，順便算出等級／卡片／通關／連擊的摘要存到「排行資料」；排行榜只讀這張表（有快取），不會每次去讀每位玩家的存檔
var RANK_CATS = ['level', 'cards', 'clear', 'combo'];
var RANK_NAMES = { level: '等級榜', cards: '收藏榜', clear: '通關榜', combo: '連擊榜' };
var RANK_WARN = { lv: 5, cards: 30, clear: 10, combo: 40 }; // 一次上傳增加超過這些數字：先列入「待審核」，老師確認前不會上榜
var RANK_REWARD = { week: [300, 200, 100], month: [1000, 600, 300] }; // 週榜、月榜前三名的星鑽獎勵（月榜第 1 名另外得到限定稱號）
var RANK_TOP = 100, RANK_CACHE_SEC = 180;
var RC = { name: 0, pub: 1, cls: 2, title: 3, lv: 4, tx: 5, cards: 6, clear: 7, combo: 8, at: 9, data: 10, review: 11 };
function rankWk(d) { var x = new Date(ymd(d || new Date()) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); }
function rankMo(d) { return ymd(d || new Date()).slice(0, 7); }
function rankKey(per, d) { return per === 'week' ? rankWk(d) : per === 'month' ? rankMo(d) : ''; }
function rankSum(data, name) { // 從存檔算出排行用的數字（和玩家畫面上看到的一致）
  var g = function (k) { var o = parse(data['zodiac_' + k + '_' + name]); return o && typeof o === 'object' ? o : null; };
  var n = function (x) { x = Math.floor(+x || 0); return x > 0 ? x : 0; };
  var pos = function (a) { return Array.isArray(a) ? a.filter(function (x) { return +x > 0; }).length : 0; };
  var st = g('stats') || {}, lv = Math.max(1, n(st.lv)), xp = n(st.xp), seen = {};
  var cards = g('cg_cards'); (Array.isArray(cards) ? cards : []).forEach(function (c) { if (c && c.cid != null) seen[String(c.cid)] = 1; });
  var p = g('cg_prog') || {}, wq = p.wq || {}, cb = p.combo || {}, ch = g('character') || {};
  var clear = pos(p.forest) + (p.mossClear ? 1 : 0) + n(p.tower) + pos(wq.stars); // 素材場可以重複刷，不算通關
  if (isObj(p.adv)) Object.keys(p.adv).forEach(function (k) { clear += pos(p.adv[k]); });
  return { lv: lv, xp: xp, tx: (lv - 1) * 1800 + xp, cards: Object.keys(seen).length, clear: clear, combo: n(cb.all),
    cw: { k: String(cb.wk || ''), v: n(cb.wv) }, cm: { k: String(cb.mo || ''), v: n(cb.mv) },
    ch: { id: cleanTxt(ch.id, 20), name: gmNameBad(ch.name) ? '冒險者' : cleanTxt(ch.name, 16) } };
}
function rankRead() { // 讀整張排行資料（每列：欄位 + 解析好的資料）
  var sh = sheet('rank'), v = sh.getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) if (v[i][0] !== '' && v[i][0] !== null) {
    var r = v[i];
    out.push({ row: i + 1, name: String(r[RC.name]), pub: r[RC.pub] !== false && String(r[RC.pub]).toUpperCase() !== 'FALSE', cls: String(r[RC.cls] || ''), title: String(r[RC.title] || ''),
      lv: +r[RC.lv] || 1, tx: +r[RC.tx] || 0, cards: +r[RC.cards] || 0, clear: +r[RC.clear] || 0, combo: +r[RC.combo] || 0,
      at: r[RC.at] && typeof r[RC.at].getTime === 'function' ? r[RC.at].getTime() : +r[RC.at] || 0, d: parse(String(r[RC.data] || '')) || {}, review: String(r[RC.review] || '') });
  }
  return out;
}
function rankRowVals(o) {
  return [o.name, o.pub, safe(o.cls), safe(o.title), o.lv, o.tx, o.cards, o.clear, o.combo, new Date(o.at || Date.now()), JSON.stringify(o.d), o.review];
}
function rankWrite(o) { var sh = sheet('rank'); if (o.row) sh.getRange(o.row, 1, 1, HEAD.rank.length).setValues([rankRowVals(o)]); else { sh.appendRow(rankRowVals(o)); o.row = sh.getLastRow(); } }
function rankFind(name) { return rankRead().filter(function (o) { return o.name === String(name); })[0] || null; }
function rankPeriod(old, key, cur, now) { // 週／月的起點：換期時用上一次的數字當起點；第一次出現的玩家從現在開始算
  var base = { tx: cur.tx, cards: cur.cards, clear: cur.clear };
  if (old && old.k === key) return { k: key, b: old.b, e: { tx: cur.tx, cards: cur.cards, clear: cur.clear }, cb: old.cb || 0, at: old.at || 0 };
  if (old && old.e) base = old.e;
  return { k: key, b: base, e: { tx: cur.tx, cards: cur.cards, clear: cur.clear }, cb: 0, at: 0 };
}
function rankGain(p) { var o = {}; ['tx', 'cards', 'clear'].forEach(function (k) { o[k] = Math.max(0, ((p.e || {})[k] || 0) - ((p.b || {})[k] || 0)); }); return o; }
function rankUpdate(u, data, trusted, extra) { // 存檔上傳或老師修改後更新排行資料；trusted：老師改的，不列入審核
  if (PERMS[u.role]) return null; // 管理員帳號不上榜
  var s = rankSum(data, u.name), o = rankFind(u.name), now = Date.now(), isNew = !o;
  if (!o) o = { name: u.name, pub: true, cls: '', title: '', lv: 1, tx: 0, cards: 0, clear: 0, combo: 0, at: now, d: {}, review: '' };
  var d = o.d || {}, wk = rankWk(), mo = rankMo(), oldW = d.w, oldM = d.m;
  var has = Object.keys(data || {}).some(function (k) { return /^zodiac_(stats|cg_cards|cg_prog)_/.test(k); });
  var fresh = isNew || !d.up; // 第一次收到真正的存檔（老師先分班時建立的空白資料不算）：不審核，週／月從現在開始算
  if (fresh) { oldW = null; oldM = null; delete d.pw; delete d.pm; }
  if (has) d.up = 1;
  var up = s.tx > o.tx || s.cards > o.cards || s.clear > o.clear || s.combo > o.combo;
  if (!fresh && !trusted && !o.review) {
    var jump = [];
    if (s.lv - o.lv > RANK_WARN.lv) jump.push('等級 +' + (s.lv - o.lv));
    if (s.cards - o.cards > RANK_WARN.cards) jump.push('卡片 +' + (s.cards - o.cards));
    if (s.clear - o.clear > RANK_WARN.clear) jump.push('通關 +' + (s.clear - o.clear));
    if (s.combo - o.combo > RANK_WARN.combo) jump.push('連擊 +' + (s.combo - o.combo));
    if (jump.length) { o.review = '待審核'; gmLog({ name: '系統', role: '' }, '排行榜可疑變動', u.name, jump.join('、'), { 等級: o.lv, 卡片: o.cards, 通關: o.clear, 連擊: o.combo }, { 等級: s.lv, 卡片: s.cards, 通關: s.clear, 連擊: s.combo }); }
  }
  d.w = rankPeriod(oldW, wk, s, now); d.m = rankPeriod(oldM, mo, s, now);
  if (oldW && oldW.k !== wk) d.pw = oldW; if (oldM && oldM.k !== mo) d.pm = oldM; // 上一期的最後成績（發獎時用）
  d.w.cb = s.cw.k === wk ? s.cw.v : 0; d.m.cb = s.cm.k === mo ? s.cm.v : 0;
  [['w', oldW], ['m', oldM]].forEach(function (x) { // 這一期有進步就記下時間（同分時先達成的排前面）
    var p = d[x[0]], q = x[1] && x[1].k === p.k ? x[1] : null, g1 = rankGain(p), g0 = q ? rankGain(q) : { tx: 0, cards: 0, clear: 0 };
    if (g1.tx > g0.tx || g1.cards > g0.cards || g1.clear > g0.clear || p.cb > (q ? q.cb || 0 : 0)) p.at = now; else p.at = q ? q.at || 0 : 0;
  });
  d.ch = s.ch; d.xp = s.xp;
  o.lv = s.lv; o.tx = s.tx; o.cards = s.cards; o.clear = s.clear; o.combo = s.combo; o.d = d;
  if (up || isNew) o.at = now;
  if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
  rankWrite(o);
  return o;
}
function rankSafe(u, data, trusted) { try { rankUpdate(u, data, trusted); } catch (e) { try { gmLog({ name: '系統', role: '' }, '排行資料更新失敗', u.name, String(e && e.message || e), '', ''); } catch (e2) { } } }
function rankVal(o, cat, per, key) { // 這位玩家在某個榜、某一期的成績：[主要數字, 次要數字, 達成時間]
  if (!per || per === 'all') {
    if (cat === 'level') return [o.lv, o.tx, o.at];
    return [o[cat] || 0, 0, o.at];
  }
  var d = o.d || {}, ps = per === 'week' ? [d.w, d.pw] : [d.m, d.pm], p = ps[0] && ps[0].k === key ? ps[0] : ps[1] && ps[1].k === key ? ps[1] : null;
  if (!p) return [0, 0, 0];
  if (cat === 'combo') return [p.cb || 0, 0, p.at || 0];
  var g = rankGain(p);
  return [cat === 'level' ? g.tx : g[cat], 0, p.at || 0];
}
function rankCharName(o, names) { return (o.d && o.d.ch && o.d.ch.name) || names[o.name] || o.name; }
function rankList(cat, per, key, all, pre) { // 排好名次的名單；all：老師看的（包含未公開、待審核）；pre：一次算很多榜時，先讀好的帳號和排行資料（rankPre）
  pre = pre || rankPre(); var names = pre.names, sids = pre.sids;
  var list = pre.rr.filter(function (o) { return names.hasOwnProperty(o.name) && (all || (o.pub && !o.review)); }).map(function (o) {
    var v = rankVal(o, cat, per, key);
    return { n: o.name, sid: sids[o.name] || '', name: rankCharName(o, names), v: v[0], v2: v[1], at: v[2], cls: o.cls, title: o.title, ch: (o.d.ch || {}).id || '', lv: o.lv, cards: o.cards, clear: o.clear, combo: o.combo, pub: o.pub, review: o.review };
  }).filter(function (x) { return x.v > 0; });
  list.sort(function (a, b) { return b.v - a.v || b.v2 - a.v2 || (a.at || 9e15) - (b.at || 9e15) || (a.n < b.n ? -1 : 1); });
  var r = 0, last = null;
  list.forEach(function (x, i) { if (!last || x.v !== last.v || x.v2 !== last.v2) r = i + 1; x.r = r; last = x; }); // 同分同名次
  return list;
}
function rankPre() { var names = {}, sids = {}; rows('user').forEach(function (r) { names[String(r[0])] = String(r[7] || ''); sids[String(r[0])] = String(r[11] || ''); }); return { names: names, sids: sids, rr: rankRead() }; }
function rankVer() { return +PropertiesService.getScriptProperties().getProperty('RANK_VER') || 0; }
function rankBump() { PropertiesService.getScriptProperties().setProperty('RANK_VER', String(rankVer() + 1)); }
function rankCached(cat, per, key) {
  var c = txCache(), ck = 'rank_' + cat + '_' + per + '_' + key + '_' + rankVer(), hit = c && c.get(ck);
  if (hit) { var o = parse(hit); if (o) return o; }
  var list = null; try { if (typeof dsRankSnap === 'function') list = dsRankSnap(cat, per, key); } catch (e) { list = null; } // 第三階段：排行榜每 10 分鐘先算好
  if (!list) list = rankList(cat, per, key, false);
  if (c) try { c.put(ck, JSON.stringify(list), RANK_CACHE_SEC); } catch (e) { } // 太大放不進快取就算了
  return list;
}
function rankPublicRow(x) { return { r: x.r, sid: x.sid, name: x.name, v: x.v, v2: x.v2, cls: x.cls, title: x.title, ch: x.ch, fr: frOf(x.n), lv: x.lv, cards: x.cards, clear: x.clear, combo: x.combo }; }
/** 舊入口（每天自動備份、玩家打開排行榜時）：改由排行榜獎勵中心補跑漏掉的週榜／月榜結算 */
function rankRewards() { try { ttSweepAll(); } catch (e) { } try { return rwdTick(); } catch (e) { return 0; } }

/* ================= 排行榜獎勵中心 ================= */
/* 自動結算週榜／月榜（還有自訂排程、指定日期、立即發放），獎勵寄到信箱或貨幣直接入帳。
   設定存在指令碼屬性 RWD_CFG；雲端觸發器 rwdTick 每 10 分鐘檢查一次（GM 關掉電腦也會發放），
   每天凌晨的自動備份也會再補跑一次。每一期結算有唯一編號，重複執行不會重複發。 */
var RWD_PROP = 'RWD_CFG', RWD_DONE_PROP = 'RWD_DONE', RWD_TKEEP_PROP = 'RWD_TKEEP';
var RWD_BASE = {
  method: 'mail',      // 'mail' 信箱領取 ｜ 'wallet' 貨幣直接入帳（道具、卡片、稱號仍寄信）
  allowMulti: true,    // 同一位玩家可以同時領好幾種榜的獎勵
  minV: 1,             // 最低參與條件：這一期成績至少要這麼多才發
  titleDays: 0,        // 稱號期限：0=到下次同類結算、-1=永久、其他=天數
  tpl: {
    title: '🏆 星語排行榜・{per}{cat}第 {r} 名',
    body: '親愛的冒險者：\n\n恭喜你在{period}的{cat}獲得第 {r} 名！\n\n你的努力獲得了星辰的祝福，請收下本次冒險獎勵。{titleTxt}'
  },
  rewards: { // 名次區間獎勵表（每個榜可以另外設定自己的表格；沒有設定就用這個）
    week: [{ lo: 1, hi: 1, rw: [{ k: 'starGem', n: 300 }] }, { lo: 2, hi: 2, rw: [{ k: 'starGem', n: 200 }] }, { lo: 3, hi: 3, rw: [{ k: 'starGem', n: 100 }] }],
    month: [{ lo: 1, hi: 1, rw: [{ k: 'starGem', n: 1000 }] }, { lo: 2, hi: 2, rw: [{ k: 'starGem', n: 600 }] }, { lo: 3, hi: 3, rw: [{ k: 'starGem', n: 300 }] }]
  },
  cats: { level: { on: true }, cards: { on: true }, clear: { on: true }, combo: { on: true } }, // week/month：這個榜自己的獎勵表（沒有就用上面共用的）
  titles: { level: '星辰至尊', cards: '星界收藏大師', clear: '傳說冒險者', combo: '星辰連擊之王' }, // 月榜第一名的限定稱號
  sched: [ // mode：weekly 每週結算上一週｜monthly 每月結算上個月｜daily 每天結算當期排名｜interval 每隔 N 天｜date 指定日期一次
    { id: 's_week', name: '週榜自動結算', on: true, mode: 'weekly', per: 'week', cat: 'all', scope: '', dow: 1, at: '00:00' },
    { id: 's_month', name: '月榜自動結算', on: true, mode: 'monthly', per: 'month', cat: 'all', scope: '', dom: 1, at: '00:00' }
  ]
};
var RWD_PER_ZH = { week: '週榜', month: '月榜', all: '總榜' };
function rwdCfg() {
  var o = parse(PropertiesService.getScriptProperties().getProperty(RWD_PROP) || '') || {}, c = JSON.parse(JSON.stringify(RWD_BASE));
  ['method', 'minV', 'titleDays'].forEach(function (k) { if (o[k] !== undefined) c[k] = o[k]; });
  c.allowMulti = o.allowMulti !== false;
  if (o.tpl) Object.keys(o.tpl).forEach(function (k) { c.tpl[k] = o.tpl[k]; });
  if (o.rewards) c.rewards = o.rewards;
  if (o.cats) Object.keys(o.cats).forEach(function (k) { Object.assign(c.cats[k], o.cats[k] || {}); });
  if (o.titles) Object.assign(c.titles, o.titles);
  if (Array.isArray(o.sched)) c.sched = o.sched;
  return c;
}
function rwdCfgSave(c) { PropertiesService.getScriptProperties().setProperty(RWD_PROP, JSON.stringify(c)); }
function rwdDoneSet() { // 已結算過的編號；舊系統發過的期間也算進來，升級後不會重複發
  var pr = PropertiesService.getScriptProperties(), d = parse(pr.getProperty(RWD_DONE_PROP) || '') || {};
  ['RANK_PAID_W', 'RANK_PAID_M'].forEach(function (p, i) {
    var k = pr.getProperty(p); if (!k) return;
    RANK_CATS.forEach(function (cat) { d['s|' + (i ? 'month' : 'week') + '|' + k + '|' + cat + '|'] = 1; });
  });
  return d;
}
function rwdDoneAdd(list) { var pr = PropertiesService.getScriptProperties(), d = parse(pr.getProperty(RWD_DONE_PROP) || '') || {}; list.forEach(function (s) { d[s] = 1; }); var ks = Object.keys(d); if (ks.length > 800) { var d2 = {}; ks.slice(-600).forEach(function (k) { d2[k] = 1; }); d = d2; } pr.setProperty(RWD_DONE_PROP, JSON.stringify(d)); }
function rwdPrevKey(per, now) { // 最近一次「已經結束」的期間代碼（週結算上一週、月結算上個月）
  now = now || new Date();
  var d = new Date((per === 'month' ? rankMo(now) + '-01' : rankWk(now)) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1);
  return per === 'month' ? rankMo(d) : rankWk(d);
}
function rwdCurKey(per) { return per === 'month' ? rankMo() : per === 'week' ? rankWk() : ''; }
/* 排程時間一律用台灣時間（Asia/Taipei），不受 Apps Script 專案時區影響；時間用 'yyyy-MM-dd HH:mm' 字串比較 */
function rwdTz(d, f) { return Utilities.formatDate(d, 'Asia/Taipei', f); }
function rwdTzDay(s) { return String(s).slice(0, 10); }
function rwdTzShift(day, n) { var d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function rwdTzDow(day) { return new Date(day + 'T12:00:00Z').getUTCDay(); }
function rwdHm(s) { var m = /^(\d{1,2}):(\d{2})$/.exec(s.at || '0:00'); return ('0' + (m ? +m[1] : 0)).slice(-2) + ':' + (m ? m[2] : '00'); }
function rwdLastFire(s, nowS) { // 最近一次「應該已經執行」的發放時間（台灣時間 'yyyy-MM-dd HH:mm'）
  var hm = rwdHm(s), day = rwdTz(new Date(), 'yyyy-MM-dd'), i;
  if (s.mode === 'weekly') { for (i = 0; i < 8; i++) { if (rwdTzDow(day) === (+s.dow || 0) && day + ' ' + hm <= nowS) return day + ' ' + hm; day = rwdTzShift(day, -1); } return null; }
  if (s.mode === 'monthly') { for (i = 0; i < 32; i++) { if (+day.slice(8, 10) === (+s.dom || 1) && day + ' ' + hm <= nowS) return day + ' ' + hm; day = rwdTzShift(day, -1); } return null; }
  return null;
}
function rwdNext(s, fromS) { // 下一次發放時間（台灣時間 'yyyy-MM-dd HH:mm'）
  fromS = fromS || rwdTz(new Date(), 'yyyy-MM-dd HH:mm'); var hm = rwdHm(s), day = rwdTzDay(fromS), i;
  if (s.mode === 'date') return s.date ? s.date + ' ' + hm : null;
  if (s.mode === 'daily') { var t = day + ' ' + hm; return t > fromS ? t : rwdTzShift(day, 1) + ' ' + hm; }
  if (s.mode === 'interval') { var t2 = (s.last ? rwdTzDay(s.last) : day) + ' ' + hm; while (t2 <= fromS) t2 = rwdTzShift(rwdTzDay(t2), Math.max(1, +s.days || 1)) + ' ' + hm; return t2; }
  if (s.mode === 'weekly' || s.mode === 'monthly') { // 往後逐日找下一個符合的星期幾／日期
    for (i = 0; i < 40; i++) { var ok = s.mode === 'weekly' ? rwdTzDow(day) === (+s.dow || 0) : +day.slice(8, 10) === (+s.dom || 1); if (ok && day + ' ' + hm > fromS) return day + ' ' + hm; day = rwdTzShift(day, 1); }
  }
  return null;
}
function rwdClasses() { var c = {}; rankRead().forEach(function (o) { if (o.cls) c[o.cls] = 1; }); return Object.keys(c).sort(); }
function rwdZh(k) { var M = { starCoin: '金幣', starGem: '星鑽', wishTicket: '星願券', starShard: '星辰碎片' }; if (M[k]) return M[k]; if (k === 'title') return '限定稱號'; if (/^card:\d+$/.test(k)) return '指定卡片'; return k; }
function rwdZhList(rw) { return (rw || []).map(function (r) { return rwdZh(r.k) + '×' + r.n + (r.k === 'title' ? '「' + (r.t || '') + '」' : ''); }).join('、'); }
function rwdRanges(cfg, cat, per, ovw) { // 這個榜、這一期的名次區間表（自訂覆寫 → 這個榜自己的 → 共用的）
  if (ovw) return ovw;
  var own = (cfg.cats[cat] || {})[per]; if (Array.isArray(own) && own.length) return own;
  return cfg.rewards[per] || [];
}
function rwdPeriod(per, key) { return per === 'week' ? key + ' 那一週' : per === 'month' ? key.replace('-', ' 年 ') + ' 月' : '歷史累積'; }
function rwdFill(tpl, m) { return String(tpl || '').replace(/\{(\w+)\}/g, function (a, k) { return m[k] !== undefined ? m[k] : a; }); }
function rwdTkeep() { return parse(PropertiesService.getScriptProperties().getProperty(RWD_TKEEP_PROP) || '') || {}; }
function rwdTkeepSave(o) { PropertiesService.getScriptProperties().setProperty(RWD_TKEEP_PROP, JSON.stringify(o)); }
function rwdTitleGive(name, title, per, keepDays, rec) { // 發稱號並記得何時收回
  var o = rankFind(name); if (!o) return false;
  o.title = title; var d = o.d || {}; d.rwdt = title; o.d = d; rankWrite(o);
  var keep = rwdTkeep(); keep[name] = { t: title, per: per, exp: keepDays > 0 ? Date.now() + keepDays * 864e5 : keepDays < 0 ? 'forever' : 'next' };
  if (rec) rec[name] = 1; rwdTkeepSave(keep); return true;
}
function rwdTitleSweep(per, keepNames) { // 稱號到期收回：'next' 模式在下次同類結算時收回；有天數的看時間到沒
  var keep = rwdTkeep(), now = Date.now(), changed = false;
  Object.keys(keep).forEach(function (n) {
    var k = keep[n], due = k.exp === 'forever' ? false : k.exp === 'next' ? (per && k.per === per && !(keepNames && keepNames[n])) : +k.exp <= now;
    if (!due) return;
    var o = rankFind(n); if (o && o.title === k.t) { o.title = ''; var d = o.d || {}; delete d.rwdt; o.d = d; rankWrite(o); }
    delete keep[n]; changed = true;
  });
  if (changed) rwdTkeepSave(keep);
}
/** 結算一份排行榜發獎；o：{cat, per, key, scope, sid, type, rw, dry, titleOn}，回傳每個得獎者的紀錄（dry 只試算不發） */
function rwdRun(o, by) {
  var cfg = rwdCfg(), now = new Date(), done = rwdDoneSet(), out = [], paidSids = [], titleGot = {}, multi = {};
  var cats = o.cat === 'all' ? RANK_CATS.filter(function (c) { return (cfg.cats[c] || {}).on !== false; }) : [o.cat];
  var scopes = o.scope === 'each' ? rwdClasses() : [String(o.scope || '')];
  cats.forEach(function (cat) {
    scopes.forEach(function (cls) {
      var sid = o.sid + '|' + cat + '|' + cls;
      if (done[sid]) { out.push({ cat: cat, cls: cls, status: '跳過', note: '這一期已經發放過（結算編號相同）' }); return; }
      var list = rankList(cat, o.per === 'all' ? '' : o.per, o.key, false).filter(function (y) { return (!cls || y.cls === cls) && y.v >= (+cfg.minV || 0); });
      if (o.lo || o.hi) list = list.filter(function (y) { return y.r >= (+o.lo || 1) && y.r <= (+o.hi || 999); });
      var rows = [];
      list.forEach(function (y) {
        var rw = rwdRanges(cfg, cat, o.per, o.rw).filter(function (t) { return y.r >= (+t.lo || 1) && y.r <= (+t.hi || 99); });
        if (!rw.length) return;
        var parts = []; rw.forEach(function (t) { (t.rw || []).forEach(function (r) { if (r.k && +r.n > 0 || r.k === 'title') parts.push(r); }); });
        if (!parts.length) return;
        if (!cfg.allowMulti && multi[y.n]) return;
        multi[y.n] = 1;
        var ttId = o.titleOn !== false && !cls && o.type !== 'extra' && o.per !== 'all' ? ttRankId(o.per, cat, y.r) : '', ttName = ttId ? ((ttDefs()[ttId] || {}).on !== false ? (ttDefs()[ttId] || {}).name || '' : '') : '';
        var xt = ''; (parts.filter(function (r) { return r.k === 'title'; })).forEach(function (r) { if (r.t) xt = r.t; }); // GM 在獎勵表另外加的自訂稱號（舊方式）
        var title = [ttName, xt].filter(Boolean).join('、');
        var note = '', st = '成功';
        if (!o.dry) {
          try {
            var mailRw = parts.filter(function (r) { return r.k !== 'title'; });
            if (cfg.method === 'wallet') { // 貨幣直接入帳；道具、卡片仍寄信
              var wk = mailRw.filter(function (r) { return WALLET_KEYS.indexOf(r.k) >= 0 && r.k !== 'pityCount'; });
              mailRw = mailRw.filter(function (r) { return WALLET_KEYS.indexOf(r.k) < 0; });
              if (wk.length) { var old = getWallet(y.n), w = old ? old.wallet : {}; wk.forEach(function (r) { w[r.k] = (+w[r.k] || 0) + (+r.n || 0); }); putWallet(y.n, w, Date.now(), old, '排行榜獎勵', '', RANK_NAMES[cat] + ' 第 ' + y.r + ' 名'); }
            }
            var label = rwdPeriod(o.per, o.key);
            var body = rwdFill(cfg.tpl.body, { per: RWD_PER_ZH[o.per] || '', cat: RANK_NAMES[cat], r: y.r, period: label, rw: rwdZhList(parts), titleTxt: title ? '\n另外獲得限定稱號「' + title + '」。' : '', name: y.name });
            if (mailRw.length || cfg.method !== 'wallet') mailAdd([uid(), y.n, rwdFill(cfg.tpl.title, { per: RWD_PER_ZH[o.per] || '', cat: RANK_NAMES[cat], r: y.r, period: label }), body, JSON.stringify(mailRw), '', new Date(), '排行榜']);
            else if (title) mailAdd([uid(), y.n, rwdFill(cfg.tpl.title, { per: RWD_PER_ZH[o.per] || '', cat: RANK_NAMES[cat], r: y.r, period: label }), body, '[]', '', new Date(), '排行榜']);
            if (ttName) ttRankGrant(y.n, o.per, ttId, by); // 稱號殿堂：週榜 7 天、月榜到下次結算
            if (xt) rwdTitleGive(y.n, xt, o.per, +cfg.titleDays || 0, titleGot);
          } catch (e) { st = '失敗'; note = String(e && e.message || e); }
        }
        rows.push([uid(), sid, new Date(), o.type || 'auto', RANK_NAMES[cat] + (cls ? '（' + cls + '）' : ''), o.per === 'all' ? '總榜' : o.key, y.r, y.n, y.name, JSON.stringify(parts), title, o.dry ? '預覽' : st, note]);
        out.push({ cat: cat, cls: cls, r: y.r, n: y.n, name: y.name, v: y.v, rw: parts, title: title, status: o.dry ? '預覽' : st, note: note });
      });
      if (!o.dry && rows.length) { sheet('rwd').getRange(sheet('rwd').getLastRow() + 1, 1, rows.length, HEAD.rwd.length).setValues(rows); paidSids.push(sid); }
      if (!o.dry && !rows.length) paidSids.push(sid); // 沒有人得獎也記住，不要每次重算
    });
  });
  if (!o.dry) {
    if (paidSids.length) rwdDoneAdd(paidSids);
    if (o.sid.indexOf('s|') === 0) { var pr = PropertiesService.getScriptProperties(); if (o.per === 'week') pr.setProperty('RANK_PAID_W', o.key); else if (o.per === 'month') pr.setProperty('RANK_PAID_M', o.key); } // 排行榜頁的「上次發獎」標記
    if (o.type !== 'extra') rwdTitleSweep(o.per, titleGot); // 「至下次結算」的稱號只被正式結算收回
    if (out.length) rankBump();
    gmLog(by, o.type === 'extra' ? '發放額外活動獎勵' : o.type === 'manual' ? '立即結算排行榜獎勵' : '自動結算排行榜獎勵', (o.cat === 'all' ? '全部排行榜' : RANK_NAMES[o.cat]) + '・' + (o.per === 'all' ? '總榜' : rwdPeriod(o.per, o.key)) + (o.scope === 'each' ? '（各班分別）' : o.scope ? '（' + o.scope + '）' : ''), '', '', { 得獎: out.filter(function (x) { return x.status === '成功'; }).length, 失敗: out.filter(function (x) { return x.status === '失敗'; }).length });
  }
  return out;
}
/** 雲端排程入口：每 10 分鐘檢查；同時補跑漏掉的週榜／月榜正式結算。時間一律台灣時間 */
function rwdTick() {
  LK_ACT = LK_ACT || 'rwdTick'; try { if (typeof dsLateRun === 'function') dsLateRun(60000); } catch (e) { }
  return withLock(function () {
    var cfg = rwdCfg(), nowS = rwdTz(new Date(), 'yyyy-MM-dd HH:mm'), n = 0;
    cfg.sched.forEach(function (s) {
      if (!s.on || s.mode === 'paused') return;
      try {
        var per = s.mode === 'monthly' ? 'month' : 'week';
        if (s.mode === 'daily' || s.mode === 'interval' || s.mode === 'date') per = s.per === 'month' || s.per === 'all' ? s.per : 'week';
        if (s.mode === 'weekly' || s.mode === 'monthly') { // 正式期間結算：到點就結算上一期；漏掉也會在這裡補跑
          var fire = rwdLastFire(s, nowS); if (!fire) return;
          var key = rwdPrevKey(per, new Date(fire.replace(' ', 'T') + ':00+08:00')), sid = 's|' + per + '|' + key;
          var done = rwdDoneSet(), cats = s.cat === 'all' ? RANK_CATS : [s.cat];
          var scopes = s.scope === 'each' ? rwdClasses() : [String(s.scope || '')];
          if (!cats.some(function (c) { return scopes.some(function (cl) { return !done[sid + '|' + c + '|' + cl]; }); })) return;
          n += rwdRun({ cat: s.cat, per: per, key: key, scope: s.scope, sid: sid, type: 'auto' }, { name: '系統', role: '' }).filter(function (x) { return x.status === '成功'; }).length;
          s.last = nowS;
        } else { // 每日／自訂週期／指定日期：結算當期排名快照；同一天只發一次
          var nx = s.next || rwdNext(s, nowS);
          if (!nx || nx > nowS) { if (!s.next && nx) s.next = nx; return; }
          var key2 = per === 'all' ? '' : rwdCurKey(per);
          n += rwdRun({ cat: s.cat, per: per, key: key2, scope: s.scope, sid: 'x|' + s.id + '|' + per + '|' + key2 + '|' + rwdTzDay(nowS), type: 'auto' }, { name: '系統', role: '' }).filter(function (x) { return x.status === '成功'; }).length;
          s.last = nowS; s.next = s.mode === 'date' ? '' : rwdNext(s, nowS); if (s.mode === 'date') s.on = false;
        }
      } catch (e) { try { gmLog({ name: '系統', role: '' }, '排行榜獎勵排程失敗', s.name || s.id, String(e && e.message || e), '', ''); } catch (e2) { } }
    });
    rwdTitleSweep('', null);
    rwdCfgSave(cfg);
    return n;
  });
}
function rwdTrigOn() { return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'rwdTick'; }); }
function rwdSetTrig(on) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'rwdTick') ScriptApp.deleteTrigger(t); });
  if (on) ScriptApp.newTrigger('rwdTick').timeBased().everyMinutes(10).create();
}

/* ================= 星語通訊錄（好友、密語） ================= */
// 玩家之間只用「星語 ID」和角色名稱互相辨認，不會看到登入帳號。老師在管理中心只看得到「被檢舉的訊息和前後幾句」。
var SOC_DEFAULT = { free: true, scope: 'all', cap: 100, quiet: '', words: '', act: true }; // 自由輸入、好友範圍（all 全校／class 同班）、每天最多幾則、禁止聊天時段、額外過濾字詞
var DM_KEEP_DAYS = 180;  // 密語保留天數，更早的每天凌晨搬到「密語封存」
var SOC_MAX_FRIENDS = 100, SOC_MAX_OUT = 30, DM_MAX_LEN = 100;
var SOC_PHRASES = [['Hello!', '你好！'], ['Good morning!', '早安！'], ['Thank you!', '謝謝你！'], ["You're welcome!", '不客氣！'], ["Let's play together!", '我們一起玩吧！'],
  ['Can you help me?', '你可以幫我嗎？'], ['Good job!', '做得好！'], ["Let's trade!", '我們來交易吧！'], ['Are you ready?', '你準備好了嗎？'], ['See you later!', '待會見！'],
  ['Congratulations!', '恭喜你！'], ["Don't give up!", '不要放棄！'], ['Nice to meet you!', '很高興認識你！'], ['Good night!', '晚安！']];
var SOC_EMOJI = ['✨', '🌟', '🌙', '🔥', '💧', '🌿', '⚡', '🎉', '👍', '😊', '😂', '😢', '😮', '🦉', '💜', '🙏'];
var SOC_BAD = ['白痴', '白癡', '智障', '去死', '幹你', '靠北', '廢物', '垃圾人', '賤', 'fuck', 'shit', 'bitch', 'asshole', 'dick'];
function socCfg() { var o = parse(PropertiesService.getScriptProperties().getProperty('SOC_CFG') || '') || {}; Object.keys(SOC_DEFAULT).forEach(function (k) { if (o[k] === undefined) o[k] = SOC_DEFAULT[k]; }); return o; }
function socMutes() { return parse(PropertiesService.getScriptProperties().getProperty('SOC_MUTE') || '') || {}; }
function socQuietNow(cfg) { // 禁止聊天時段（只在週一到週五）
  var q = String(cfg.quiet || '').trim(); if (!q) return false;
  var now = new Date(), wd = new Date(ymd(now) + 'T00:00:00Z').getUTCDay(); if (wd === 0 || wd === 6) return false;
  var hm = Utilities.formatDate(now, Session.getScriptTimeZone(), 'HH:mm');
  return q.split(/[,，、\s]+/).some(function (r) { var m = r.match(/^(\d{1,2}):(\d\d)[-~－～](\d{1,2}):(\d\d)$/); if (!m) return false; var a = ('0' + m[1]).slice(-2) + ':' + m[2], b = ('0' + m[3]).slice(-2) + ':' + m[4]; return hm >= a && hm < b; });
}
function socFilter(text, cfg) { // 擋下網址、聯絡方式、不適當的字詞；回傳錯誤訊息（沒問題就回傳空字串）
  var t = String(text).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); }).replace(/[Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); });
  var flat = t.replace(/[\s\-_.。,，*＊]/g, '').toLowerCase();
  if (/(https?:|www\.|\.(com|net|org|tw|io|me|cc|xyz|app|gg|ly|co)\b)/i.test(t) || /[\w.+-]+@[\w-]+\.\w+/.test(t) || /@[a-z0-9_.]{3,}/i.test(t)) return '訊息裡不能有網址或帳號，為了安全不能傳送';
  if (/\d[\d\s\-－()（）]{6,}\d/.test(t) || /\d{7,}/.test(flat)) return '訊息裡不能有電話號碼或一長串數字，為了安全不能傳送';
  if (/(line|賴|instagram|\big\b|facebook|\bfb\b|discord|telegram|wechat|微信|whatsapp|電話|手機號|地址|住址)/i.test(t)) return '不能在遊戲裡交換聯絡方式喔，為了安全不能傳送';
  var bad = SOC_BAD.concat(String(cfg.words || '').split(/[,，、\s]+/).filter(String));
  if (bad.some(function (w) { return flat.indexOf(String(w).toLowerCase().replace(/\s/g, '')) >= 0; })) return '訊息裡有不適當的字詞，請換個說法';
  return '';
}
function socUsers() { // 全部玩家（不含管理員）：帳號 → 資料；沒有星語 ID 的順便發一個
  var sh = sheet('user'), v = sh.getDataRange().getValues(), U = {}, S = {}, used = {}, miss = [];
  for (var i = 1; i < v.length; i++) { var s = String(v[i][11] || ''); if (s) used[s] = 1; }
  for (i = 1; i < v.length; i++) {
    var r = v[i], n = String(r[0]); if (!n || PERMS[r[4]]) continue;
    var sid = String(r[11] || '');
    if (!sid) { do { sid = String(100000 + Math.floor(Math.random() * 900000)); } while (used[sid]); used[sid] = 1; miss.push([i + 1, sid]); }
    U[n] = { name: n, sid: sid, cn: String(r[7] || ''), lv: +r[8] || 1 }; S[sid] = n;
  }
  miss.forEach(function (m) { sh.getRange(m[0], 12).setValue(m[1]); });
  return { U: U, S: S };
}
function socOnline(names) { var c = txCache(), out = {}; if (!c || !names.length) return out; try { var h = c.getAll(names.map(function (n) { return 'on_' + n; })); names.forEach(function (n) { if (h['on_' + n]) out[n] = 1; }); } catch (e) { } return out; }
function socSeen(name) { var c = txCache(); if (c) try { c.put('on_' + name, '1', 150); } catch (e) { } }
function frOf(name) { try { return typeof pkFr === 'function' ? pkFr(String(name)) : ''; } catch (e) { return ''; } } // 使用中的頭像框（遊樂園兌換商店）；沒有或讀不到就是空字串
function socProfiles(names, ctx) { // 玩家給別人看的資料
  var rk = {}, on = socOnline(names); rankRead().forEach(function (o) { rk[o.name] = o; });
  return names.filter(function (n) { return ctx.U[n]; }).map(function (n) {
    var u = ctx.U[n], o = rk[n], d = o ? o.d || {} : {};
    return { sid: u.sid, name: (d.ch && d.ch.name) || u.cn || '冒險者', lv: o ? o.lv : u.lv, ch: (d.ch && d.ch.id) || '', cls: o ? o.cls : '', title: o ? o.title : '', fr: frOf(n), online: !!on[n] };
  });
}
function socFriendRows() { var v = sheet('friend').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, a: String(v[i][0]), b: String(v[i][1]), st: String(v[i][2]), at: v[i][3] }); return out; }
function socRel(F, me, other) { for (var i = 0; i < F.length; i++) { var f = F[i]; if ((f.a === me && f.b === other) || (f.a === other && f.b === me)) return f; } return null; }
function socBlocks() { return rows('block').map(function (r) { return { a: String(r[0]), b: String(r[1]) }; }); }
function socBlocked(B, a, b) { return B.some(function (x) { return (x.a === a && x.b === b) || (x.a === b && x.b === a); }); }
function stOf(name) { try { return typeof pkSt === 'function' ? pkSt(String(name)) : null; } catch (e) { return null; } } // 換到的聊天貼圖（遊樂園兌換商店）；沒有安裝或讀不到是 null，網頁就不顯示貼圖按鈕
function stOk(name, text) { try { return typeof pkStOk === 'function' && pkStOk(String(name), text); } catch (e) { return false; } }
function socDrop(names) { var c = txCache(); if (c) try { c.removeAll([].concat(names).map(function (n) { return 'sb_' + n; })); } catch (e) { } }
function socBadge(name) { // 首頁紅點：未讀密語（依好友分開）、收到的好友邀請
  var c = txCache(), hit = c && c.get('sb_' + name); if (hit) { var o = parse(hit); if (o) return o; }
  var ctx = { U: {} }, by = {}, u = 0, r = 0, S = {};
  rows('user').forEach(function (x) { S[String(x[0])] = String(x[11] || ''); });
  rows('dm').forEach(function (m) { if (String(m[3]) === name && m[6] !== true && String(m[6]).toUpperCase() !== 'TRUE') { var s = S[String(m[2])] || ''; by[s] = (by[s] || 0) + 1; u++; } });
  var fn = 0; socFriendRows().forEach(function (f) { if (f.b === name && f.st === '邀請中') r++; if (f.st === '好友' && (f.a === name || f.b === name)) fn++; });
  var res = { u: u, by: by, r: r, f: fn };
  if (c) try { c.put('sb_' + name, JSON.stringify(res), 600); } catch (e) { }
  return res;
}
function socMe(b) { var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能使用星語通訊錄'); socSeen(u.name); return u; }
function socTarget(ctx, sid) { var n = ctx.S[String(sid || '')]; if (!n) throw new Error('找不到這位玩家'); return n; }
function socClass(name) { var o = rankFind(name); return o ? o.cls : ''; }

/* ---------- 通訊錄即時層（Firebase RTDB 的 /soc；密語和訊號即時送達，試算表仍是正式紀錄） ---------- */
var SOC_Q = [];
function socDefer(f) { // 跟 fbMark 同一招：鎖裡面只排隊，doPost 結尾離開鎖才打 REST，信箱、領獎等其他請求不用排隊等
  if ((typeof FB_IN_POST !== 'undefined' && FB_IN_POST) || LOCK_DEPTH) { SOC_Q.push(f); return; }
  try { f(); } catch (e) { }
}
function socFlush() { var q = SOC_Q; SOC_Q = []; for (var i = 0; i < q.length; i++) try { q[i](); } catch (e) { } try { fbuFlush(); } catch (e) { } }
/* ---------- Firebase 用量估算＋高耗用開關（管理中心「Firebase 用量」頁；正式數據以 Firebase 主控台為準） ---------- */
var FBU_M = null; // 同一次執行先記在記憶體，結尾一次寫進屬性（多打一次屬性讀寫而已，不拖慢每個請求）
function fbuHit(k, n) { try { (FBU_M = FBU_M || {})[k] = (+FBU_M[k] || 0) + (n || 1); } catch (e) { } }
function fbuSet(k, v) { try { (FBU_M = FBU_M || {})['=' + k] = v; } catch (e) { } }
function fbuFlush() {
  lkFlush();
  if (!FBU_M) return; var m = FBU_M; FBU_M = null;
  var p = PropertiesService.getScriptProperties(), k = 'FBU_' + ymd(new Date()), o = parse(p.getProperty(k)) || {};
  Object.keys(m).forEach(function (x) { if (x[0] === '=') o[x.slice(1)] = m[x]; else o[x] = (+o[x] || 0) + m[x]; }); // = 開頭：記最近一次的數字，不累加
  p.setProperty(k, JSON.stringify(o));
  if (Math.random() < 0.05) { var ks = p.getKeys().filter(function (x) { return x.slice(0, 4) === 'FBU_' && x < k; }).sort(); ks.slice(0, Math.max(0, ks.length - 45)).forEach(function (x) { p.deleteProperty(x); }); } // 留最近 45 天
}
function fbFeatAll() { var d = { pub: true, soc: true, mail: true, save: true }, f = parse(PropertiesService.getScriptProperties().getProperty('FB_FEAT')) || {}; Object.keys(d).forEach(function (k) { if (k in f) d[k] = !!f[k]; }); return d; }
function fbFeat(k) { var c = txCache(), hit = c && c.get('fbfeat'), all = hit ? parse(hit) || fbFeatAll() : fbFeatAll(); if (!hit && c) try { c.put('fbfeat', JSON.stringify(all), 60); } catch (e) { } return all[k] !== false; }
function fbFeatReset() { var c = txCache(); if (c) try { c.remove('fbfeat'); } catch (e) { } }
function fbuGroup(a) { // 動作分桶：用量頁按功能顯示
  var t = String(a || ''), m = [['dm', 'soc'], ['soc', 'soc'], ['friend', 'soc'], ['inbox', 'mail'], ['mail', 'mail'], ['newsIn', 'mail'], ['claim', 'mail'], ['mkt', 'mkt'], ['mp', 'mp'], ['party', 'party'], ['xw', 'xw'], ['cafe', 'cafe'], ['guild', 'guild'], ['tk', 'tk'], ['read', 'learn'], ['daily', 'learn'], ['syncCheck', 'sync'], ['login', 'auth'], ['fbAuth', 'auth'], ['socAuth', 'auth'], ['mpAuth', 'auth'], ['ptAuth', 'auth'], ['admin', 'admin'], ['save', 'save']];
  for (var i = 0; i < m.length; i++) if (t.indexOf(m[i][0]) === 0) return m[i][1]; return 'other';
}
function socReady() { return typeof fbProps === 'function' && typeof gdSa === 'function' && !!fbProps().secret && !!gdSa() && fbFeat('soc'); }
function socFb(verb, path, body, q) {
  var c = fbProps(), r = UrlFetchApp.fetch(c.url + '/soc' + (path ? '/' + path : '') + '.json?auth=' + encodeURIComponent(c.secret) + (q ? '&' + String(q).replace(/^[?&]+/, '') : ''), { method: verb, contentType: 'application/json', payload: body === undefined ? undefined : JSON.stringify(body), muteHttpExceptions: true });
  fbuHit('rtdb'); if (r.getResponseCode() !== 200) throw new Error('通訊錄即時層連線失敗（' + r.getResponseCode() + '）：' + String(r.getContentText() || '').slice(0, 160)); return parse(r.getContentText());
}
/** 替這位玩家簽發 Firebase 登入憑證；claims 由呼叫端依各功能狀態決定（和多人遊戲的 mpToken 同一種做法） */
function fbToken(sid, claims) {
  var sa = gdSa(), now = Math.floor(Date.now() / 1000), enc = function (o) { return Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, ''); };
  var head = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({ iss: sa.client_email, sub: sa.client_email, aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit', iat: now, exp: now + 3600, uid: sid, claims: claims });
  return head + '.' + Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(head, sa.private_key)).replace(/=+$/, '');
}
/** 簽發 Firebase 憑證（fbAuth 和登入共用）。u 是已經驗證過的帳號 */
function fbAuthOut(u, quick) { // quick：不做好友整理
  var ctx = socUsers(), p = ctx.U[u.name];
  if (!p || !p.sid) throw new Error('這個帳號還沒有星語 ID');
  if (PERMS[u.role]) throw new Error('管理員帳號請用各功能原本的登入');
  var c = fbProps(); if (!c.secret || !gdSa()) throw new Error('Firebase 還沒有設定完成');
  var cl = {}, feat = fbFeatAll();
  if (feat.soc) cl.soc = true;
  if (typeof mpReady === 'function' && mpReady()) cl.mp = true;
  if (typeof ptCfg === 'function') { var pc = ptCfg(); if (pc && pc.on && (pc.mode === 'live' || (pc.testers || []).indexOf(u.name) >= 0)) { cl.pt = true; var ck = typeof ptCk === 'function' ? ptCk(socClass(u.name)) : ''; if (ck) cl.cls = ck; } }
  if (typeof cfCfg === 'function') { var cc = cfCfg(); if (cc && cc.open) cl.cf = cc.live ? 'live' : 'test'; }
  var tc = txCache();
  var sk = typeof ntPush === 'function' ? 'soc_m_ok2' : 'soc_m_ok'; if (!quick && cl.soc && tc && !tc.get(sk)) { try { socMbSync(ctx); if (sk === 'soc_m_ok2') ntFrSync(ctx); tc.put(sk, '1', 21600); } catch (e) { } } // 第一次連線順便把好友關係同步到即時層
  return { success: true, token: fbToken(p.sid, cl), uid: p.sid, claims: cl, feat: Object.assign({ nt: typeof ntPush === 'function' }, feat), now: Date.now() };
}
function socToken(sid) { return fbToken(sid, { soc: true }); }
function socPairKey(ctx, a, b) { var x = ctx.U[a], y = ctx.U[b]; if (!x || !y || !x.sid || !y.sid) return ''; var p = [String(x.sid), String(y.sid)].sort(); return p[0] + '/' + p[1]; }
function socMb(ctx, a, b, on) { // 好友關係鏡像到 soc/m（安全規則依它決定能不能讀寫對話）
  socDefer(function () {
    if (!socReady()) return;
    var p = socPairKey(ctx, a, b); if (!p) return; var o = {}; o['m/' + p] = on ? true : null; socFb('patch', '', o);
  });
  if (typeof ntPush === 'function') ntFr(ctx, a, b, on);
}
function socSig(ctx, name, x) { // 即時訊號：邀請、接受、解除好友、被禁言——對方馬上知道，不用等 30 秒輪詢
  socDefer(function () { if (!socReady()) return; var p = ctx.U[name]; if (p && p.sid) socFb('post', 'in/' + p.sid, Object.assign({ at: Date.now() }, x)); });
}
function socCfgFb(cfg) { socDefer(function () { if (socReady()) socFb('put', 'cfg', { free: !!cfg.free, act: cfg.act !== false, quiet: String(cfg.quiet || ''), words: String(cfg.words || '') }); }); }
function socVeto(ctx, from, to, id) { // 即時層的訊息先到了但驗證沒過：把那則改成「未通過審核」，未讀計數扣回
  socDefer(function () {
    if (!socReady()) return;
    var p = socPairKey(ctx, from, to); if (!p || !id) return;
    var cur = socFb('get', 'dm/' + p + '/' + id); if (!cur || cur.f !== ctx.U[from].sid) return;
    socFb('patch', 'dm/' + p + '/' + id, { k: 'hidden', x: '（這則訊息未通過審核）' });
    var un = socFb('get', 'un/' + ctx.U[to].sid + '/' + ctx.U[from].sid);
    if (un && +un.n > 1) socFb('patch', 'un/' + ctx.U[to].sid + '/' + ctx.U[from].sid, { n: +un.n - 1 }); else socFb('delete', 'un/' + ctx.U[to].sid + '/' + ctx.U[from].sid);
  });
}
function socEnsure(ctx, from, to, m) { // 傳訊息的人分頁沒連上即時層（或舊版網頁）：由雲端補寫這則
  socDefer(function () {
    if (!socReady()) return;
    var p = socPairKey(ctx, from, to); if (!p || !m.id) return;
    if (!socFb('get', 'dm/' + p + '/' + m.id)) socFb('put', 'dm/' + p + '/' + m.id, { f: ctx.U[from].sid, k: m.k, x: m.x, at: m.at });
  });
}
/* ---------- 信箱即時層（RTDB 的 /mail/{星語ID}/{信id}：信件鏡像，玩家直接讀不掃表；試算表仍是正式紀錄） ---------- */
function mailFbObj(m, got) { var o = { title: m.title, body: m.body, rewards: m.rewards || [], end: m.end || '', at: m.at || '', fromName: m.fromName || '老師' }; if (got) o.got = true; return o; }
function mailFbSid(ctx, name) { var p = ctx.U[name]; return p ? String(p.sid || '') : ''; }
function mailFbTargets(ctx, to) { return (to === '*' ? Object.keys(ctx.U) : [].concat(to || [])).map(function (n) { return mailFbSid(ctx, n); }).filter(String); }
function mailFbPatch(o) { if (Object.keys(o).length) socFb('patch', '', o); }
function mailFbPush(mo) { // 寄出一封信：扇出到各收件人節點（一次 PATCH 寫完）
  socDefer(function () { if (!socReady() || !fbFeat('mail')) return; var o = {}; mailFbTargets(socUsers(), mo.to).forEach(function (s) { o['mail/' + s + '/' + mo.id] = mailFbObj(mo, false); }); mailFbPatch(o); });
}
function mailFbPull(mo) { // 收回一封信：從各收件人節點移除
  socDefer(function () { if (!socReady() || !fbFeat('mail')) return; var o = {}; mailFbTargets(socUsers(), mo.to).forEach(function (s) { o['mail/' + s + '/' + mo.id] = null; }); mailFbPatch(o); });
}
function mailFbGot(name, ids) { // 領取獎勵：標記 got（前端看到就會把領取鈕變成已領）
  socDefer(function () { if (!socReady() || !fbFeat('mail')) return; var s = mailFbSid(socUsers(), name); if (!s) return; var o = {}; [].concat(ids).forEach(function (id) { o['mail/' + s + '/' + id + '/got'] = true; }); mailFbPatch(o); });
}
function mailFbDel(name, ids) { // 玩家刪除自己的信
  socDefer(function () { if (!socReady()) return; var s = mailFbSid(socUsers(), name); if (!s) return; var o = {}, mirror = fbFeat('mail'); [].concat(ids).forEach(function (id) {
    if (mirror) o['mail/' + s + '/' + id] = null;
    o['nt/' + s + '/ml-' + id] = null;
    o['seen/' + s + '/d/' + id] = true; // 後端管理的刪除記錄；本人唯讀，用於跨裝置及歷史通知過濾
  }); mailFbPatch(o); });
}
function mailAdd(row) { // 寄信統一走這裡：寫試算表＋排鏡像（都做完才回，REST 排在鎖外）
  sheet('mail').appendRow(row); try { mailFbPush(mailObj(row)); } catch (e) { }
  if (typeof ntPush === 'function') try { ntMail(mailObj(row)); } catch (e) { }
}
function mailFbOne(name) { // 重建單人節點（mailSync 自癒用，同步執行）
  var ctx = socUsers(), s = mailFbSid(ctx, name); if (!s || !fbFeat('mail')) return;
  var got = gotSet(name), o = {}; liveMails(name).forEach(function (m) { o[m.id] = mailFbObj(m, got[m.id]); });
  socFb('put', 'mail/' + s, o);
}
function mailFbRebuild() { // 全部玩家的信箱節點重建：整表只掃一次，一次 PATCH（adminSocSync、每日修剪用）
  if (!socReady() || !fbFeat('mail')) return 0;
  var ctx = socUsers(), gotBy = {}, delBy = {};
  rows('claim').forEach(function (r) { var n = String(r[0]); (gotBy[n] = gotBy[n] || {})[String(r[1])] = 1; });
  rows('mdel').forEach(function (r) { var n = String(r[0]); (delBy[n] = delBy[n] || {})[String(r[1])] = 1; });
  var mails = readMails().filter(inRange), o = {}, cnt = 0;
  Object.keys(ctx.U).forEach(function (n) {
    var s = mailFbSid(ctx, n); if (!s) return; cnt++;
    var del = delBy[n] || {}, got = gotBy[n] || {}, node = {};
    mails.forEach(function (m) { if ((m.to === '*' || m.to.indexOf(n) >= 0) && !del[m.id]) node[m.id] = mailFbObj(m, got[m.id]); });
    o['mail/' + s] = node;
  });
  mailFbPatch(o);
  return cnt;
}
/* ---------- Firestore 存檔鏡像：players/{星語ID}；前端讀存檔走 Firebase，正式資料仍是 Drive 存檔 ---------- */
function fsReady() { return typeof gdCall === 'function' && !!gdSa() && fbFeat('save'); }
function fsSaveFields(sv) { return { rev: sv.rev || 0, at: sv.at || '', h: saveHash(sv.data), data: JSON.stringify(sv.data || {}) }; }
function fsSavePush(name, sv) { // 存檔驗證寫入後鏡像到 Firestore；失敗不影響存檔本身（離開鎖才打 REST）
  socDefer(function () {
    if (!fsReady()) return;
    if (typeof svMirror === 'function') { try { svMirror(name, sv); } catch (e) { svErr(name, 'Firestore 鏡像：' + e.message); } return; }
    var p = socUsers().U[name]; if (!p || !p.sid) return;
    gdCall(':commit', { writes: [{ update: { name: gdDocName('players/' + p.sid), fields: gdFields(fsSaveFields(sv)) } }] });
  });
}
function fsSaveOne(name, ctx) { // 立刻重鏡一位玩家（補建、自癒、整建用；會打一次 REST）
  if (!fsReady()) return false; if (typeof svFire === 'function' && svFire(name)) return true; // Firestore 本身就是正式存檔
  var p = (ctx || socUsers()).U[name]; if (!p || !p.sid) return false;
  var sv = loadSaveSheet(name); if (typeof svMirror === 'function') { try { txCache().remove('svm_' + p.sid); } catch (e) { } return svMirror(name, sv); }
  gdCall(':commit', { writes: [{ update: { name: gdDocName('players/' + p.sid), fields: gdFields(fsSaveFields(sv)) } }] });
  return true;
}
function fsSaveRebuild() { // 全部玩家的存檔鏡像整建（adminSocSync）；一人一個 commit，跳過失敗的
  if (!fsReady()) return 0;
  var ctx = socUsers(), n = 0;
  Object.keys(ctx.U).forEach(function (name) { try { if (fsSaveOne(name, ctx)) n++; } catch (e) { } });
  return n;
}
function socMbSync(ctx) { // 把 friend 試算表的「好友」關係整個重建到 soc/m；回傳好友對數（socAuth 第一次連線和管理員手動同步都用）
  if (!socReady()) throw new Error('通訊錄即時層還沒有設定完成');
  var want = {}; socFriendRows().forEach(function (f) { if (f.st !== '好友' || !ctx.U[f.a] || !ctx.U[f.b]) return; var p = [String(ctx.U[f.a].sid), String(ctx.U[f.b].sid)].sort(); want[p[0] + '/' + p[1]] = true; });
  var cur = socFb('get', 'm', null, '&shallow=true') || {}, o = {};
  Object.keys(want).forEach(function (p) { var xy = p.split('/'); if (!(cur[xy[0]] && cur[xy[0]][xy[1]])) o['m/' + p] = true; });
  Object.keys(cur).forEach(function (a) { var bs = cur[a]; if (bs && typeof bs === 'object') Object.keys(bs).forEach(function (b) { if (!want[a + '/' + b]) o['m/' + a + '/' + b] = null; }); });
  if (Object.keys(o).length) socFb('patch', '', o);
  socCfgFb(socCfg());
  var ban = {}, mts = socMutes(); Object.keys(mts).forEach(function (n) { if (ctx.U[n]) ban[ctx.U[n].sid] = true; });
  var curB = socFb('get', 'ban', null, '&shallow=true') || {}, o2 = {};
  Object.keys(ban).forEach(function (s) { if (!curB[s]) o2['ban/' + s] = true; });
  Object.keys(curB).forEach(function (s) { if (!ban[s]) o2['ban/' + s] = null; });
  if (Object.keys(o2).length) socFb('patch', '', o2);
  return Object.keys(want).length;
}
/** 每天自動備份後執行：即時層只留最近 100 則／聊天室；舊訊號留 7 天。正式紀錄都在試算表，這裡只是推送用 */
function socDmPrune() {
  if (!socReady()) return 0;
  if (typeof ntPush === 'function') try { ntPrune(); } catch (e) { }
  try { mailFbRebuild(); } catch (e) { } // 順便清掉過期的信件節點、補上漏掉的鏡像
  var n = 0, tops = socFb('get', 'dm', null, '&shallow=true') || {};
  Object.keys(tops).slice(0, 80).forEach(function (a) {
    var bs; try { bs = socFb('get', 'dm/' + a, null, '&shallow=true') || {}; } catch (e) { return; }
    Object.keys(bs).forEach(function (b) {
      var ks; try { ks = Object.keys(socFb('get', 'dm/' + a + '/' + b, null, '&shallow=true') || {}).sort(); } catch (e) { return; }
      if (ks.length > 100) { var o = {}; ks.slice(0, ks.length - 100).forEach(function (k) { o['dm/' + a + '/' + b + '/' + k] = null; }); try { socFb('patch', '', o); n += ks.length - 100; } catch (e) { } }
    });
  });
  var cut = Date.now() - 7 * 864e5, ins = socFb('get', 'in', null, '&shallow=true') || {};
  Object.keys(ins).slice(0, 80).forEach(function (uid2) {
    var o; try { o = socFb('get', 'in/' + uid2) || {}; } catch (e) { return; }
    var del = {}; Object.keys(o).forEach(function (k) { if ((o[k] && +o[k].at || 0) < cut) del['in/' + uid2 + '/' + k] = null; });
    if (Object.keys(del).length) try { socFb('patch', '', del); } catch (e) { }
  });
  return n;
}
function dmRows() { var v = sheet('dm').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, id: String(v[i][0]), at: v[i][1], from: String(v[i][2]), to: String(v[i][3]), kind: String(v[i][4]), text: String(v[i][5]), read: v[i][6] === true || String(v[i][6]).toUpperCase() === 'TRUE' }); return out; }
function dmTime(x) { return x && typeof x.getTime === 'function' ? x.getTime() : +new Date(x) || 0; }
/** 把 DM_KEEP_DAYS 天以前的密語搬到「密語封存」。每天自動備份後執行 */
function archiveDm() {
  return withLock(function () {
    var sh = sheet('dm'), last = sh.getLastRow(); if (last < 2) return 0;
    var cut = Date.now() - DM_KEEP_DAYS * 864e5, v = sh.getRange(2, 1, last - 1, HEAD.dm.length).getValues(), n = 0;
    while (n < v.length && v[n][1] && typeof v[n][1].getTime === 'function' && v[n][1].getTime() < cut) n++;
    if (!n) return 0;
    var ar = sheet('dma'); ar.getRange(ar.getLastRow() + 1, 1, n, HEAD.dm.length).setValues(v.slice(0, n));
    sh.deleteRows(2, n);
    gmLog({ name: '系統', role: '' }, '封存密語', n + ' 則', DM_KEEP_DAYS + ' 天以前的密語搬到「密語封存」', '', '');
    return n;
  });
}

/* ================= 星辰交易所 ================= */
// 背包存在玩家的瀏覽器裡、再上傳到雲端，所以交易所這樣防止複製物品：
//   上架時雲端先把玩家的存檔存起來，從「雲端存檔」扣掉物品（存檔版本 +1，舊裝置的舊存檔不能再蓋過來）；
//   買到的物品、賣出的金幣都先放進交易信箱，領取時由雲端寫進存檔／錢包。
//   另外雲端記住每個人可交易物品的數量（背包紀錄），一次暴增太多就列入「待審核」，老師確認前不能上架。
var MKT_BASE = { // 可以交易的物品：[參考價, 最低價, 最高價]（金幣）。商店有賣的，最高價不超過商店價
  exp_s: [300, 150, 300], exp_m: [1000, 500, 1000], exp_l: [3500, 1750, 3500], enh: [800, 400, 800], star_s: [1500, 750, 1500], star_l: [5000, 2500, 5000],
  evo: [4000, 2000, 6000], evo_l: [12000, 6000, 18000], mat_fire: [3000, 1500, 4500], mat_water: [3000, 1500, 4500], mat_wood: [3000, 1500, 4500],
  mat_light: [3000, 1500, 4500], mat_dark: [3000, 1500, 4500], ex: [3000, 1500, 4500], // ex：角色專屬素材（每個角色一種，價格規則共用）
  dup_N: [300, 150, 600], dup_R: [1000, 500, 2000], dup_SR: [4000, 2000, 8000], dup_SSR: [12000, 6000, 24000] }; // dup：重複卡（升星用的分身），依卡牌稀有度
var MKT_MAT = { mat_fire: 'fire', mat_water: 'water', mat_wood: 'wood', mat_light: 'light', mat_dark: 'dark' };
var MKT_DEFAULT = { on: true, fee: 5, daily: 20, warn: 60000, items: {} };
/* 一般遊戲獲得的額度：雲端確認過的召喚、商店購買、轉珠戰鬥，加上距離上次存檔的時間（單字冒險、任務等雲端看不到的獎勵），
   都先從「背包增加的價值」扣掉，剩下的超過 warn 才列入待審核 */
var MKT_ALLOW = { pull: { N: 1000, R: 3500, SR: 5000, SSR: 12000 }, battle: 5000, perHour: 5000, hours: 24, max: 300000 }; // 開放、手續費 %、每人每天交易次數（上架＋購買）、背包一次增加超過多少金幣價值要審核
var MKT_STALLS = [[0, '還沒有攤位', 0], [20, '星光小攤', 5], [50, '見習商人', 8], [100, '魔法商人', 12], [200, '星辰商人', 16], [350, '星域商隊', 20], [500, '星光貿易家', 25], [800, '傳說商人', 30]]; // [掌握單字數, 名稱, 上架格數]
var MKT_ITEM_MAX = 999, MKT_FLAG_PAIR = 3, MKT_WANT_MAX = 5, MKT_CARD_RAR = ['N', 'N', 'R', 'R', 'R', 'SR', 'SR', 'SR', 'SSR', 'SSR']; // 背包上限；同一對玩家 7 天內成交幾次以上列入異常
function mktCfg() {
  var o = parse(PropertiesService.getScriptProperties().getProperty('MKT_CFG') || '') || {};
  Object.keys(MKT_DEFAULT).forEach(function (k) { if (o[k] === undefined) o[k] = MKT_DEFAULT[k]; });
  return o;
}
function mktRule(cfg, key) {
  key = String(key);
  var k = /^ex:\d{1,5}$/.test(key) ? 'ex' : /^dup:\d{1,5}$/.test(key) ? 'dup_' + mktCardRar(+key.slice(4)) : /:/.test(key) ? '' : key; // ex:<卡號> 角色專屬素材、dup:<卡號> 重複卡
  var d = k && MKT_BASE.hasOwnProperty(k) ? MKT_BASE[k] : null;
  if (!d) return { ok: false, ref: 0, min: 0, max: 0 };
  var o = (cfg.items || {})[k] || {};
  return { ok: o.on !== false, ref: +o.ref || d[0], min: +o.min || d[1], max: +o.max || d[2] };
}
var MKT_RAR_MEMO = null;
function mktCardRar(cid) { // 卡牌稀有度須和 cardgame.js 的內建卡一致；停用或沒有這張卡回傳空字串
  if (!MKT_RAR_MEMO) {
    var c = cfgPub() || {}, m = {}, cards = c.cards || {};
    for (var i = 1; i <= 50; i++) m[i] = MKT_CARD_RAR[(i - 1) % 10];
    for (var el = 51; el <= 60; el++) m[el] = el % 2 ? 'SR' : 'SSR';
    for (var z = 61; z <= 72; z++) m[z] = 'SSR'; // 十二星座
    var side = ['N', 'R', 'SR', 'N', 'R', 'N', 'SR', 'R', 'SR', 'N', 'R', 'SR', 'SR', 'N', 'R', 'N'];
    side.forEach(function (rar, j) { m[73 + j] = rar; }); // 星座眷屬
    for (var ny = 89; ny <= 93; ny++) m[ny] = 'SSR'; // 新年星使
    for (var pet = 94; pet <= 99; pet++) m[pet] = 'N'; // 新年眷屬（小熊貓至小海豹）
    for (var wb = 901; wb <= 907; wb++) m[wb] = 'SSR'; // 世界王限定角色
    Object.keys(cards).forEach(function (id) { if (!m[id]) return; if (cards[id].off) m[id] = ''; else if (RARS.indexOf(cards[id].rar) >= 0) m[id] = cards[id].rar; });
    (c.added || []).forEach(function (a) { m[a.id] = a.off ? '' : RARS.indexOf(a.rar) >= 0 ? a.rar : m[a.from] || ''; });
    MKT_RAR_MEMO = m;
  }
  return MKT_RAR_MEMO[cid] || '';
}
function mktBans() { return parse(PropertiesService.getScriptProperties().getProperty('MKT_BAN') || '') || {}; }
function mktStallSet() { return parse(PropertiesService.getScriptProperties().getProperty('MKT_STALL') || '') || {}; }
function mktMe(b) { var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能使用星辰交易所'); return u; }
function mktOpen(cfg, u) { if (!cfg.on) throw new Error('星辰交易所目前暫停開放'); if (mktBans()[u.name]) throw new Error('老師暫停了你的交易功能'); }
function mktSync(u, b) { // 交易前先把玩家手上的存檔存到雲端（和上傳存檔一樣）；雲端比較新（老師改過）就回傳雲端版本
  var cur = loadSave(u.name), base = b.rev == null || b.rev === '' ? cur.rev : +b.rev;
  if (cur.rev > base) return { success: true, conflict: true, rev: cur.rev, sq: cur.sq || 0, data: cur.data };
  if (typeof svGuard === 'function') { var gd = svGuard(u, b, cur, null); if (gd) { gd.conflict = true; return gd; } } // 別台裝置存過：先合併再交易
  var data = {}; Object.keys(b.data || {}).forEach(function (k) { if (ownKey(k, u.name)) data[k] = String(b.data[k]); });
  if (!Object.keys(data).length) data = cur.data;
  else { if (typeof svGuard === 'function' && svGuard(u, b, cur, data)) throw new Error('這台裝置的存檔不完整，請重新整理網頁後再試'); ledgSafe(function () { ledgItems(u.name, cur.data, data, '遊戲進度同步'); }); }
  return { rev: cur.rev, data: data, cur: cur };
}
function mktObj(data, k) { var o = parse(data[k] || ''); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
function mktGet(data, name, key) { // 存檔裡某個物品的數量
  var n; key = String(key);
  if (/^ex:\d+$/.test(key)) n = (mktObj(data, 'zodiac_cg_inv_' + name).ex || {})[key.slice(3)];
  else if (/^dup:\d+$/.test(key)) n = (mktObj(data, 'zodiac_cg_inv_' + name).dup || {})[key.slice(4)];
  else if (MKT_MAT[key]) n = (mktObj(data, 'zodiac_cg_inv_' + name).mats || {})[MKT_MAT[key]];
  else n = mktObj(data, 'zodiac_items_' + name)[key];
  n = Math.floor(+n || 0); return n > 0 ? n : 0;
}
function mktPut(data, name, key, n) {
  key = String(key);
  if (/^(ex|dup):\d+$/.test(key) || MKT_MAT[key]) {
    var k = 'zodiac_cg_inv_' + name, inv = mktObj(data, k), f = MKT_MAT[key] ? 'mats' : key.slice(0, key.indexOf(':')), id = MKT_MAT[key] || key.slice(key.indexOf(':') + 1);
    if (!isObj(inv[f])) inv[f] = {}; inv[f][id] = n; data[k] = JSON.stringify(inv);
  } else { var k2 = 'zodiac_items_' + name, it = mktObj(data, k2); it[key] = n; data[k2] = JSON.stringify(it); }
}
function mktBagCounts(data, name) {
  var o = {};
  Object.keys(MKT_BASE).forEach(function (k) { if (k !== 'ex' && k.indexOf('dup_') !== 0) { var n = mktGet(data, name, k); if (n) o[k] = n; } });
  var inv = mktObj(data, 'zodiac_cg_inv_' + name);
  ['ex', 'dup'].forEach(function (f) { Object.keys(isObj(inv[f]) ? inv[f] : {}).forEach(function (id) { if (!/^\d{1,5}$/.test(id)) return; var n = mktGet(data, name, f + ':' + id); if (n) o[f + ':' + id] = n; }); });
  return o;
}
function mktBagRow(name) {
  var v = sheet('bagw').getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) return { row: i + 1, counts: parse(String(v[i][1] || '')) || {}, review: String(v[i][2] || ''),
    at: v[i][3] && typeof v[i][3].getTime === 'function' ? v[i][3].getTime() : +new Date(v[i][3]) || 0, allow: Math.max(0, +v[i][4] || 0) };
  return null;
}
function mktAllowAdd(name, n) { // 雲端確認過的遊戲獲得：加進額度（沒有背包紀錄的玩家不用記，第一次存檔不會審核）
  n = Math.round(+n || 0); if (!(n > 0)) return;
  try { var old = mktBagRow(name); if (old) sheet('bagw').getRange(old.row, 5).setValue(Math.min(MKT_ALLOW.max, old.allow + n)); } catch (e) { }
}
function mktBagUpdate(u, data, trusted) { // 記下可交易物品的數量；trusted：雲端或老師改的，不審核
  if (PERMS[u.role]) return null;
  if (!data.hasOwnProperty('zodiac_items_' + u.name) && !data.hasOwnProperty('zodiac_cg_inv_' + u.name)) return null; // 沒有背包資料的上傳不算
  var cfg = mktCfg(), now = mktBagCounts(data, u.name), old = mktBagRow(u.name), rv = old ? old.review : '', left = 0;
  if (old) {
    var up = 0, down = 0, what = [];
    Object.keys(now).forEach(function (k) { var d = now[k] - (old.counts[k] || 0); if (d > 0) { up += d * mktRule(cfg, k).ref; what.push(k + ' +' + d); } });
    if (!trusted) Object.keys(old.counts).forEach(function (k) { var d = (old.counts[k] || 0) - (now[k] || 0); if (d > 0) down += d * mktRule(cfg, k).ref; }); // 遊戲自己減少的物品（用掉、或另一個分頁／裝置傳了比較舊的存檔）：之後再變回來不算可疑增加
    var hrs = old.at ? Math.max(0, Math.min(MKT_ALLOW.hours, (Date.now() - old.at) / 3600000)) : 0, credit = Math.min(MKT_ALLOW.max, old.allow + down + Math.round(hrs * MKT_ALLOW.perHour));
    if (!trusted && !rv && up - credit > cfg.warn) { rv = '待審核'; gmLog({ name: '系統', role: '' }, '背包可疑增加', u.name, '一次增加約 ' + up + ' 金幣價值的可交易物品（扣掉一般遊戲獲得額度 ' + credit + '）：' + what.join('、'), old.counts, now); }
    left = trusted ? credit : Math.max(0, credit - up); // 額度用掉多少扣多少，剩下的留著
  }
  var s = JSON.stringify(now);
  if (old && s === JSON.stringify(old.counts) && rv === old.review) return { review: rv, counts: now };
  var vals = [u.name, s, rv, new Date(), left], sh = sheet('bagw');
  if (old) sh.getRange(old.row, 1, 1, 5).setValues([vals]); else sh.appendRow(vals);
  return { review: rv, counts: now };
}
function mktBagSafe(u, data, trusted) { try { mktBagUpdate(u, data, trusted); } catch (e) { } }
function mktWords(data, name) { // 「掌握」的單字數：單字冒險裡答對過 1 次以上的單字（不限題型、不限天數）
  var w = mktObj(data, 'zodiac_cg_words_' + name), n = 0;
  Object.keys(w).forEach(function (id) { var r = w[id] || {}; if ((+r.ok || 0) >= 1) n++; });
  return n;
}
function mktStall(name, data) {
  var words = mktWords(data || {}, name), lv = 0, set = mktStallSet();
  MKT_STALLS.forEach(function (s, i) { if (words >= s[0]) lv = i; });
  var fixed = set.hasOwnProperty(name); if (fixed) lv = Math.max(0, Math.min(MKT_STALLS.length - 1, +set[name] || 0));
  var nx = MKT_STALLS[lv + 1];
  return { lv: lv, name: MKT_STALLS[lv][1], slots: MKT_STALLS[lv][2], words: words, next: nx ? nx[0] : 0, nextName: nx ? nx[1] : '', fixed: fixed };
}
function mktRows() { var v = sheet('mkt').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, id: String(v[i][0]), at: v[i][1], seller: String(v[i][2]), key: String(v[i][3]), n: +v[i][4] || 0, price: +v[i][5] || 0, st: String(v[i][6]), n0: +v[i][7] || 0, note: String(v[i][9] || ''), to: String(v[i][10] || '') }); return out; }
function mktHeadFix(k) { var sh = sheet(k); if (sh.getLastColumn() < HEAD[k].length) sh.getRange(1, 1, 1, HEAD[k].length).setValues([HEAD[k]]).setFontWeight('bold').setBackground('#e8dcff'); return sh; } // 舊的工作表補上新欄位
function wantRows() { var v = sheet('want').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, id: String(v[i][0]), at: v[i][1], buyer: String(v[i][2]), key: String(v[i][3]), n: +v[i][4] || 0, price: +v[i][5] || 0, st: String(v[i][6]), n0: +v[i][7] || 0, note: String(v[i][9] || '') }); return out; }
function wantFind(id) { return wantRows().filter(function (x) { return x.id === String(id); })[0] || null; }
function wantSetSt(x, st, n, note) { var sh = sheet('want'); sh.getRange(x.row, 5).setValue(n); sh.getRange(x.row, 7).setValue(st); sh.getRange(x.row, 9, 1, 2).setValues([[new Date(), safe(note || '')]]); }
function mktFriends(name) { var out = []; socFriendRows().forEach(function (f) { if (f.st === '好友' && (f.a === name || f.b === name)) out.push(f.a === name ? f.b : f.a); }); return out; }
function mktScopeOk(scope, a, b) { if (scope !== 'class') return true; var c1 = socClass(a); return !!c1 && c1 === socClass(b); }
function mktFind(id) { return mktRows().filter(function (x) { return x.id === String(id); })[0] || null; }
function mktSetSt(x, st, n, note) { var sh = sheet('mkt'); sh.getRange(x.row, 5).setValue(n); sh.getRange(x.row, 7).setValue(st); sh.getRange(x.row, 9, 1, 2).setValues([[new Date(), safe(note || '')]]); }
function mktPub(x, ctx, rk, mine) {
  var o = rk[x.seller], u = ctx.U[x.seller] || {}, r = { id: x.id, key: x.key, n: x.n, n0: x.n0, price: x.price, at: dmTime(x.at), sid: u.sid || '', seller: (o && o.d && o.d.ch && o.d.ch.name) || u.cn || '冒險者', cls: o ? o.cls : '', mine: !!mine };
  if (x.to) { var t = rk[x.to], tu = ctx.U[x.to] || {}; r.to = (t && t.d && t.d.ch && t.d.ch.name) || tu.cn || '冒險者'; }
  return r;
}
function wantPub(x, ctx, rk, mine) { var o = rk[x.buyer], u = ctx.U[x.buyer] || {}; return { id: x.id, key: x.key, n: x.n, n0: x.n0, price: x.price, at: dmTime(x.at), sid: u.sid || '', buyer: (o && o.d && o.d.ch && o.d.ch.name) || u.cn || '冒險者', cls: o ? o.cls : '', mine: !!mine }; }
function mboxRows() { var v = sheet('mbox').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, id: String(v[i][0]), at: v[i][1], name: String(v[i][2]), kind: String(v[i][3]), key: String(v[i][4]), n: +v[i][5] || 0, note: String(v[i][6] || ''), got: !!v[i][7] }); return out; }
function mboxAdd(name, kind, key, n, note) { sheet('mbox').appendRow([uid(), new Date(), name, kind, key, n, safe(note), '']); mktDrop(name); }
function mtxRows() { var v = sheet('mtx').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ id: String(v[i][0]), at: v[i][1], lid: String(v[i][2]), seller: String(v[i][3]), buyer: String(v[i][4]), key: String(v[i][5]), n: +v[i][6] || 0, price: +v[i][7] || 0, total: +v[i][8] || 0, fee: +v[i][9] || 0, inc: +v[i][10] || 0 }); return out; }
function mktToday(name) { // 今天的交易次數：上架、發布求購、購買、賣給求購
  var td = ymd(new Date()), isTd = function (d) { return d && typeof d.getTime === 'function' && ymd(d) === td; };
  return mktRows().filter(function (x) { return x.seller === name && isTd(x.at); }).length + wantRows().filter(function (x) { return x.buyer === name && isTd(x.at); }).length +
    mtxRows().filter(function (t) { var w = t.lid.indexOf('w:') === 0; return isTd(t.at) && (w ? t.seller === name : t.buyer === name); }).length;
}
function mktBadge(name) { // 首頁紅點：交易信箱裡還沒領的數量＋好友送來、還沒回覆的交易
  var c = txCache(), hit = c && c.get('mb_' + name); if (hit !== null && hit !== undefined && hit !== '') return +hit || 0;
  var n = 0; rows('mbox').forEach(function (r) { if (String(r[2]) === name && !r[7]) n++; });
  mktRows().forEach(function (x) { if (x.to === name && x.st === '販售中') n++; });
  if (c) try { c.put('mb_' + name, String(n), 600); } catch (e) { }
  return n;
}
function mktDrop(names) { var c = txCache(); if (c) try { c.removeAll([].concat(names).map(function (n) { return 'mb_' + n; })); } catch (e) { } }
function mktGone(name) { // 刪除玩家時：他的上架商品下架、交易信箱和背包紀錄刪掉（呼叫的地方已經上鎖）
  mktRows().forEach(function (x) {
    if (x.st !== '販售中') return;
    if (x.seller === name) mktSetSt(x, '已下架', x.n, '玩家帳號已刪除');
    else if (x.to === name) { mktSetSt(x, '已取消', x.n, '對方帳號已刪除'); mboxAdd(x.seller, 'item', x.key, x.n, '好友帳號已刪除，退回物品'); }
  });
  wantRows().forEach(function (x) { if (x.buyer === name && x.st === '求購中') wantSetSt(x, '已下架', x.n, '玩家帳號已刪除'); });
  ['mbox', 'bagw'].forEach(function (k) { var sh = sheet(k), v = sh.getDataRange().getValues(), col = k === 'mbox' ? 2 : 0; for (var i = v.length - 1; i >= 1; i--) if (String(v[i][col]) === name) sh.deleteRow(i + 1); });
}

/* ================= GM 降臨與世界廣播 ================= */
// 雲端沒辦法主動推送，玩家每 1 分鐘 syncCheck 時順便帶回：新的廣播、在線的 GM（隱身的不列出）。
// GM 的名稱、稱號、狀態都存在雲端，只有管理員帳號能改；玩家的角色名稱不能冒充 GM。
var GM_STS = { public: '公開上線', hidden: '隱身模式', event: '活動主持', teach: '教學模式', maint: '維護模式', off: '離線' };
var GM_SHOWN = { public: 1, event: 1, teach: 1, maint: 1 }; // 玩家看得到在線的狀態
var GM_ONLINE_MS = 150000;   // 多久沒有心跳就算離開（syncCheck 每 60 秒一次）
var GM_AWAY_MS = 600000;     // 離開超過 10 分鐘再回來才會再發一次登場通知（重新整理、多個分頁、短暫斷線都不會重複）
var GM_TITLE = '星辰管理者';
var BC_COLORS = ['gold', 'purple', 'blue', 'green', 'red'];
var BC_KINDS = ['gm_on', 'gm_off', 'gm_st', 'maint', 'msg', 'notice', 'reward', 'event', 'shop', 'summon', 'guild', 'boss', 'task'];
var BC_LIVE_MS = 600000;     // 剛登入的玩家：10 分鐘內的廣播還會跳出來
function gmStAll() { return parse(PropertiesService.getScriptProperties().getProperty('GM_ST') || '') || {}; }
function gmStPut(m) { PropertiesService.getScriptProperties().setProperty('GM_ST', JSON.stringify(m)); }
function gmStOf(m, name) { var o = m[name] || {}; return { st: GM_STS[o.st] ? o.st : 'public', disp: o.disp || name, seen: +o.seen || 0, at: +o.at || 0 }; }
function gmText(st, disp) {
  var who = 'GM・' + disp;
  if (st === 'event') return ['✦ 星辰管理者降臨 ✦', who + ' 已進入星語魔法學院，正在主持活動，快來參加吧！', 'gold'];
  if (st === 'teach') return ['✦ 星辰管理者降臨 ✦', who + ' 已進入星語魔法學院，正在進行教學，一起來學英文吧！', 'blue'];
  if (st === 'maint') return ['🛠 系統維護通知', GM_TITLE + ' ' + disp + ' 即將進行系統維護，請先把進度存好喔！', 'red'];
  return ['✦ 星辰管理者降臨 ✦', who + ' 已進入星語魔法學院，歡迎各位冒險者！', 'gold'];
}
function bcAuto(kind, name, disp, title, body, color) { // 系統自動發的廣播（登場、離開、狀態改變）
  var now = new Date();
  var id = uid(); bcSheet().appendRow([id, now, now, kind, safe(title), safe(body), '*', color, 6, true, true, '', true, '有效', name, safe(disp), '']);
  bcDrop();
  try { if (typeof fbBc === 'function') fbBc({ id: id, kind: kind, title: safe(title), body: safe(body), color: color, secs: 6, sound: true, fx: true, at: now, keep: true, gm: safe(disp) }); } catch (e) { } // 即時層
}
function gmBeat(u) { // GM 在遊戲裡的心跳：從不在線變成在線、而且狀態是公開時，發一次登場通知
  var m = gmStAll(), o = gmStOf(m, u.name), now = Date.now();
  var away = now - o.seen > GM_AWAY_MS, shown = o.st === 'public' || o.st === 'event' || o.st === 'teach';
  if (away && shown) {
    return withLock(function () { // 多個分頁同時心跳：上鎖後再確認一次，只會發一次
      m = gmStAll(); o = gmStOf(m, u.name); now = Date.now();
      if (now - o.seen > GM_AWAY_MS) { var t = gmText(o.st, o.disp); bcAuto('gm_on', u.name, o.disp, t[0], t[1], t[2]); }
      m[u.name] = { st: o.st, disp: o.disp, seen: now, at: o.at }; gmStPut(m);
      return gmStOf(m, u.name);
    });
  }
  if (now - o.seen > 30000) { m[u.name] = { st: o.st, disp: o.disp, seen: now, at: o.at }; gmStPut(m); }
  return o;
}
function gmOnline() { // 玩家看得到的在線 GM
  var m = gmStAll(), now = Date.now(), out = [];
  Object.keys(m).forEach(function (n) { var o = gmStOf(m, n); if (GM_SHOWN[o.st] && now - o.seen < GM_ONLINE_MS) out.push({ name: o.disp, title: GM_TITLE, st: o.st }); });
  return out;
}
function bcSheet() { return mktHeadFix('bc'); }
function bcRowsAll() {
  var c = txCache(), hit = c && c.get('bc_rows'); if (hit) { var o = parse(hit); if (o) return o.map(function (x) { x.send = +x.send; return x; }); }
  var v = bcSheet().getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) if (v[i][0] !== '') {
    var r = v[i];
    out.push({ row: i + 1, id: String(r[0]), at: dmTime(r[1]), send: dmTime(r[2]) || dmTime(r[1]), kind: String(r[3] || 'msg'), title: String(r[4] || ''), body: String(r[5] || ''), to: String(r[6] || '*'),
      color: String(r[7] || 'purple'), secs: +r[8] || 5, sound: r[9] === true || String(r[9]).toUpperCase() === 'TRUE', fx: r[10] === true || String(r[10]).toUpperCase() === 'TRUE',
      rw: parse(String(r[11] || '')) || [], keep: r[12] === true || String(r[12]).toUpperCase() === 'TRUE', st: String(r[13] || '有效'), by: String(r[14] || ''), byName: String(r[15] || ''), mail: String(r[16] || '') });
  }
  if (c) try { var s = JSON.stringify(out.filter(function (x) { return x.send > Date.now() - 31 * 864e5 || x.send > Date.now(); })); if (s.length < 90000) c.put('bc_rows', s, 300); } catch (e) { }
  return out;
}
function bcDrop() { var c = txCache(); if (c) try { c.remove('bc_rows'); } catch (e) { } }
function bcTarget(to) { // '*'、'cls:A班,B班'、'u:帳號1,帳號2'
  to = String(to || '*');
  if (to === '*') return { kind: 'all', list: [] };
  var m = to.match(/^(cls|u):(.*)$/); if (!m) return { kind: 'all', list: [] };
  return { kind: m[1] === 'cls' ? 'cls' : 'users', list: m[2].split(',').filter(String) };
}
function bcFor(x, name, clsOf) { var t = bcTarget(x.to); return t.kind === 'all' || (t.kind === 'users' ? t.list.indexOf(name) >= 0 : t.list.indexOf(clsOf()) >= 0); }
function bcPub(x) { return { id: x.id, kind: x.kind, title: x.title, body: x.body, color: x.color, secs: x.secs, sound: x.sound, fx: x.fx, at: x.send, keep: x.keep, gm: x.byName || '', rw: x.rw.length > 0 }; }
function bcMine(name, since, until) { // 這位玩家在 since～until 之間收到的廣播
  var cls = null, clsOf = function () { if (cls === null) { var c = txCache(), k = 'cls_' + name, h = c && c.get(k); cls = h !== null && h !== undefined ? h : socClass(name); if (c && (h === null || h === undefined)) try { c.put(k, cls, 600); } catch (e) { } } return cls; };
  return bcRowsAll().filter(function (x) { return x.st === '有效' && x.send > since && x.send <= until && bcFor(x, name, clsOf); });
}
function bcDue() { // 到了發送時間、有附獎勵但還沒寄信的廣播：寄出獎勵信（排程的廣播在第一位玩家檢查時寄出）
  var now = Date.now(), need = bcRowsAll().filter(function (x) { return x.st === '有效' && x.rw.length && !x.mail && x.send <= now; });
  if (!need.length) return;
  withLock(function () {
    bcDrop();
    bcRowsAll().filter(function (x) { return x.st === '有效' && x.rw.length && !x.mail && x.send <= Date.now(); }).forEach(function (x) {
      var t = bcTarget(x.to), to = '*';
      if (t.kind === 'users') to = t.list.join(',');
      else if (t.kind === 'cls') to = rankRead().filter(function (o) { return t.list.indexOf(o.cls) >= 0; }).map(function (o) { return o.name; }).join(',');
      var id = to ? uid() : '-', by = x.by ? findUser(x.by) : null;
      if (to) mailAdd([id, to, safe(x.title), safe(x.body), JSON.stringify(x.rw), '', new Date(), by && by.role === 'super' ? safe(gmMailFrom(by.name)) : GM_TITLE + (x.byName ? '・' + x.byName : '')]);
      bcSheet().getRange(x.row, 17).setValue(id);
    });
    bcDrop();
  });
}
function bcSync(u, b) { // syncCheck 帶回去的廣播資料
  var now = Date.now(), at = +b.bcAt || 0, since = at > now - 864e5 ? at - 5000 : now - BC_LIVE_MS; // 多往前 5 秒（玩家端用 id 去掉重複的）
  try { bcDue(); } catch (e) { }
  return { bc: bcMine(u.name, since, now).map(bcPub), bcAt: now, gms: gmOnline() };
}
function bcChannel(name) { // 系統頻道：保留紀錄的廣播（最近 30 天）
  return bcMine(name, Date.now() - 30 * 864e5, Date.now()).filter(function (x) { return x.keep; }).map(bcPub).reverse().slice(0, 60);
}
/* 信件的寄件者：超級GM 用角色資訊卡上的名稱（玩家存檔裡的 zodiac_character_，和畫面同一份資料，規則同 index.html 的 charName）。只看登入的帳號，不收網頁送來的名稱；寄出時寫進信件，之後改名不影響舊信 */
var CHAR_ZH = { explorer: '星際探險家', wizard: '星語法師', cat: '月光小貓', owl: '星塵學者', knight: '星辰騎士', elf: '月光精靈', alchemist: '星砂煉金師', bunny: '星兔信使', dragon: '小星龍', singer: '極光歌姬' }; // 沒有自訂名稱時的角色原名（index.html 的 PRESETS）
function gmMailFrom(name) {
  var c = null, n = ''; try { c = parse(loadSaveSheet(name).data['zodiac_character_' + name]); } catch (e) { }
  if (c && typeof c === 'object') { var pre = (c.kind || c.type) === 'preset'; n = (pre && cleanTxt(c.name, 20).trim()) || (pre && CHAR_ZH[c.id]) || CHAR_ZH.explorer; }
  if (!n) { var r = rows('user').filter(function (x) { return String(x[0]) === String(name); })[0]; n = r ? cleanTxt(r[7], 20).trim() : ''; n = CHAR_ZH[n] || n; } // 存檔暫時讀不到：用上次存檔時記下的角色名稱
  return n || '星語魔法學院'; // 還沒有角色：不能露出登入帳號
}
function gmNameBad(nm) { return /(^|[^a-z])gm([^a-z]|$)|星辰管理者|管理員|管理者|官方|老師/i.test(String(nm || '')); } // 玩家的角色名稱不能冒充 GM

/* ================= 全服在線人數 ================= */
// 每個分頁有自己的 sessionId，每 15 秒送一次心跳（pres）；60 秒沒收到就算離線。同一個帳號開好幾個分頁或裝置只算一個人。
// 心跳只寫快取（CacheService），不寫試算表；「在線紀錄」表只在累積滿 1 分鐘時更新一次（今天的在線、學習、戰鬥秒數）。
var PR_STS = { on: '在線', study: '英文學習中', battle: '冒險中', shop: '商店購物中', guild: '公會活動中', away: '暫時離開' };
var PR_RANK = { battle: 5, study: 4, shop: 3, guild: 2, on: 1, away: 0 };
var PR_OFF_MS = 60000, PR_MAX_DT = 30000, PR_SUM_SEC = 10;
function prAuth(b) { // 心跳很頻繁：登入檢查先看快取（5 分鐘）
  var c = txCache(), k = 'au_' + b.username, h = c && c.get(k), o = h ? parse(h) : null;
  if (o && b.token && lkFind({ token: o.t, role: o.r }, b.token)) return { name: o.n, role: o.r, sid: o.s || '' };
  var u = auth(b); if (c) try { c.put(k, JSON.stringify({ n: u.name, r: u.role, t: String(u.token || ''), s: u.sid }), 300); } catch (e) { }
  return u;
}
function prDir() { // 全部玩家（不含管理員）給在線名單用的資料，快取 5 分鐘
  var c = txCache(), h = c && c.get('pr_dir'); if (h) { var o = parse(h); if (o) return o; }
  var ctx = socUsers(), rk = {}, d = {}; rankRead().forEach(function (x) { rk[x.name] = x; });
  Object.keys(ctx.U).forEach(function (n) { var u = ctx.U[n], r = rk[n], dd = r ? r.d || {} : {}; d[n] = { sid: u.sid, name: (dd.ch && dd.ch.name) || (gmNameBad(u.cn) ? '冒險者' : u.cn) || '冒險者', lv: r ? r.lv : u.lv, ch: (dd.ch && dd.ch.id) || '', cls: r ? r.cls : '', title: r ? r.title : '' }; });
  if (c) try { c.put('pr_dir', JSON.stringify(d), 300); } catch (e) { }
  return d;
}
function prRecs(names) { var c = txCache(), out = {}; if (!c || !names.length) return out; try { var h = c.getAll(names.map(function (n) { return 'pr_' + n; })); names.forEach(function (n) { var o = parse(h['pr_' + n] || ''); if (o) out[n] = o; }); } catch (e) { } return out; }
function prLive(r, now) { var ss = (r && r.ss) || {}, best = null; Object.keys(ss).forEach(function (s) { var x = ss[s]; if (now - x.at <= PR_OFF_MS && (!best || PR_RANK[x.st] > PR_RANK[best])) best = x.st; }); return best; } // 這位玩家目前的狀態（離線回傳 null）
function prSummary(force) { // 在線人數（快取 10 秒）；順便記錄歷史最高在線
  var c = txCache(), h = !force && c && c.get('pr_sum'); if (h) { var o = parse(h); if (o) return o; }
  var dir = prDir(), names = Object.keys(dir), R = prRecs(names), now = Date.now(), on = [], props = PropertiesService.getScriptProperties();
  names.forEach(function (n) { var s = prLive(R[n], now); if (s) on.push({ n: n, st: s, pub: R[n].pub !== false }); });
  var peak = parse(props.getProperty('PR_PEAK') || '') || { n: 0, at: 0 }, td = ymd(new Date()), pd = parse(props.getProperty('PR_PEAK_D') || '') || {};
  if (on.length > peak.n) { peak = { n: on.length, at: now }; props.setProperty('PR_PEAK', JSON.stringify(peak)); }
  if (pd.d !== td || on.length > (pd.n || 0)) { pd = { d: td, n: Math.max(on.length, pd.d === td ? pd.n || 0 : 0), at: pd.d === td && on.length <= pd.n ? pd.at : now }; props.setProperty('PR_PEAK_D', JSON.stringify(pd)); }
  var sum = { n: on.length, reg: names.length, on: on, peak: peak, peakDay: pd, at: now };
  if (c) try { c.put('pr_sum', JSON.stringify(sum), PR_SUM_SEC); } catch (e) { }
  return sum;
}
function prDayRow(td, name) {
  var v = sheet('onl').getDataRange().getValues();
  for (var i = v.length - 1; i >= 1; i--) if (dstr(v[i][0]) === td && String(v[i][1]) === name) return { row: i + 1, acc: { on: +v[i][2] || 0, study: +v[i][3] || 0, battle: +v[i][4] || 0 } };
  return null;
}
function prFlush(name, r) { // 把今天累積的秒數寫進「在線紀錄」
  withLock(function () {
    var sh = sheet('onl'), vals = [r.day, name, Math.round(r.acc.on), Math.round(r.acc.study), Math.round(r.acc.battle), r.la ? new Date(r.la) : '', PR_STS[r.ust] || '', new Date()];
    if (!r.row) { var x = prDayRow(r.day, name); r.row = x ? x.row : 0; }
    if (r.row) sh.getRange(r.row, 1, 1, vals.length).setValues([vals]); else { sh.appendRow(vals); r.row = sh.getLastRow(); }
  });
  r.fl = { on: r.acc.on, study: r.acc.study, battle: r.acc.battle };
}
function prBeat(u, b) { // 一次心跳：更新這個分頁的狀態、累積今天的時間
  var c = txCache(); if (!c) return;
  var k = 'pr_' + u.name, r = parse(c.get(k) || '') || { ss: {} }, now = Date.now(), td = ymd(new Date()), sid = String(b.sid || 'x').replace(/[^\w-]/g, '').slice(0, 40) || 'x';
  var was = prLive(r, now), wasPub = r.pub;
  if (r.day !== td) r = { ss: r.ss || {}, pub: r.pub, la: r.la || 0, last: 0, ust: r.ust, day: td };
  if (!r.acc) { var x = prDayRow(td, u.name); r.acc = x ? x.acc : { on: 0, study: 0, battle: 0 }; r.fl = { on: r.acc.on, study: r.acc.study, battle: r.acc.battle }; r.row = x ? x.row : 0; }
  Object.keys(r.ss).forEach(function (s) { if (now - r.ss[s].at > PR_OFF_MS) delete r.ss[s]; });
  var ct = +b.ct || 0, gone = r.gone || {}; Object.keys(gone).forEach(function (s) { if (now - gone[s].at > 120000) delete gone[s]; }); r.gone = gone;
  if (b.off) { delete r.ss[sid]; gone[sid] = { ct: ct, at: now }; }
  else if (gone[sid] && ct && ct <= gone[sid].ct) { } // 比「離開」還早送出、卻比較晚到的心跳：不要把關掉的分頁加回來
  else {
    var st = PR_STS[b.st] ? b.st : 'on', dt = r.last && now - r.last <= PR_OFF_MS ? Math.min(now - r.last, PR_MAX_DT) / 1000 : 0; // 好幾個分頁一起心跳也只算一次時間
    if (dt > 0) { r.acc.on += dt; if (r.ust === 'study') r.acc.study += dt; if (r.ust === 'battle') r.acc.battle += dt; }
    r.ss[sid] = { at: now, st: st }; r.last = now; socSeen(u.name); r.pub = b.pub !== false; if (st !== 'away') r.la = now;
    r.ust = prLive(r, now);
  }
  var now2 = prLive(r, now);
  if (b.off || (r.acc.on - r.fl.on) >= 60) try { prFlush(u.name, r); } catch (e) { }
  try { c.put(k, JSON.stringify(r), 21600); if (!was !== !now2 || (!b.off && wasPub !== r.pub)) c.remove('pr_sum'); } catch (e) { }
}

/* ================= 統一資源紀錄（資源流水帳） ================= */
// 每一筆貨幣、道具、卡牌的增加或減少都寫進「資源紀錄」：時間、玩家、資源、變動、來源、變動後餘額、交易編號。
// 雲端做的（商店、召喚、交易所、郵件、GM）直接記；遊戲裡的變動由玩家端標好來源，跟錢包一起上傳，雲端核對後記下（對不上的差額記成「未標示來源」）。
var RES_NAMES = { starCoin: '金幣', starGem: '星鑽', wishTicket: '星願券', starShard: '星辰碎片' };
var LEDG_KEEP_DAYS = 90; // 「資源紀錄」保留天數，更早的每天凌晨搬到「資源紀錄封存」
function ledgAdd(list) {
  list = (list || []).filter(function (x) { return x && x.d; }); if (!list.length) return;
  var sh = sheet('ledg'), now = new Date();
  sh.getRange(sh.getLastRow() + 1, 1, list.length, HEAD.ledg.length).setValues(list.map(function (x) { return [x.at ? new Date(x.at) : now, x.name, x.k, x.d, safe(x.src || '未標示來源'), x.bal == null ? '' : x.bal, x.tx || '', safe(x.note || '')]; }));
  if (typeof dsMirror === 'function') { // 星語雲端資料庫：同步寫入（第二階段）
    var by = {}; list.forEach(function (x) { (by[x.name] = by[x.name] || []).push({ id: 'imp|' + (x.tx || (x.at ? new Date(x.at) : now).toISOString()), at: (x.at ? new Date(x.at) : now).toISOString(), k: String(x.k), d: x.d, src: String(x.src || '未標示來源'), b: x.bal == null || x.bal === '' ? null : +x.bal, tx: String(x.tx || ''), note: String(x.note || ''), imp: 1 }); });
    Object.keys(by).forEach(function (n) { dsMirror('ledg', n, by[n]); });
  }
}
function ledgWallet(name, old, nw, src, tx, note) { // old：getWallet() 的結果或錢包物件
  var o = old && old.wallet ? old.wallet : old || {}, L = [];
  Object.keys(RES_NAMES).forEach(function (k) { var a = Math.max(0, Math.round(+nw[k] || 0)), d = a - Math.round(+o[k] || 0); if (d) L.push({ name: name, k: k, d: d, src: src, bal: a, tx: tx, note: note }); });
  ledgAdd(L);
}
function ledgPush(name, old, nw, log) { // 玩家上傳錢包：依玩家端標的來源分開記，對不上的差額記成「未標示來源」
  if (!old) return ledgWallet(name, {}, nw, '開始使用雲端錢包（原有餘額）', '', LS_TAG);
  var by = {}, L = [], tm = {}; // tm：每個來源有幾筆、分布在哪幾天（離線很多天再上傳看得出來）
  [].concat(log || []).slice(0, 500).forEach(function (x) {
    if (!x || !RES_NAMES[x.k]) return; var d = Math.round(+x.d || 0); if (!d) return;
    var src = cleanTxt(x.src, 30).trim() || '遊戲內', g = by[x.k] = by[x.k] || {}; g[src] = (g[src] || 0) + d;
    var t = tm[x.k + '|' + src] = tm[x.k + '|' + src] || { n: 0, d: {} }; t.n++; if (+x.at > 0) t.d[Math.floor((+x.at + 288e5) / 864e5)] = 1;
  });
  var tag = function (k, s) { var t = tm[k + '|' + s], c = t ? Object.keys(t.d).length : 0; return LS_TAG + (t ? '・' + t.n + ' 筆' + (c > 1 ? '・跨 ' + c + ' 天' : '') : ''); };
  Object.keys(RES_NAMES).forEach(function (k) {
    var cur = Math.round(+old[k] || 0), end = Math.max(0, Math.round(+nw[k] || 0)), diff = end - cur, g = by[k] || {}, sum = 0;
    Object.keys(g).forEach(function (s) { sum += g[s]; });
    if (sum !== diff) { // 對不上（例如有一部分已經被雲端記過）：只記得上的部分，剩下的記成未標示來源
      if (!diff) return;
      if (Math.sign(sum) !== Math.sign(diff) || Math.abs(sum) > Math.abs(diff)) g = {};
    }
    sum = 0;
    Object.keys(g).forEach(function (s) { if (!g[s]) return; cur += g[s]; sum += g[s]; L.push({ name: name, k: k, d: g[s], src: s, bal: cur, note: tag(k, s) }); });
    if (diff - sum) L.push({ name: name, k: k, d: diff - sum, src: '未標示來源', bal: end, note: LS_TAG });
  });
  ledgAdd(L);
}
/* 貨幣來源檢查（只觀察，不阻擋、不扣錢）：玩家端回報的紀錄在備註寫「玩家端」，雲端自己發放的沒有；GM 打開頁面時才加總，不影響存檔和登出 */
var LS_TAG = '玩家端';
var LS_CLOUD = /^(郵件獎勵|每日學習計畫|閱讀探索|閱讀闖關|閱讀星數獎勵|閱讀護照|主題閱讀活動|課程正式測驗|班級任務|有聲書圖書館|星座試煉塔|星辰素材關卡|商店購買|星願召喚|卡片升星|交易所|交易信箱|排行榜獎勵|建立公會|星辰公會|星辰貨幣兌換所|數學世界|英打世界|GM|從備份還原)/; // 這些獎勵由雲端發放，玩家端不應該自己回報增加
var LS_GAME = /^(卡牌遊戲：|星辰守護戰|星辰交易所|單字|第 \d+ 關|星辰迷宮|遊戲內|每日簽到|重複卡分解|開始使用雲端錢包)/; // 目前遊戲裡由玩家端回報的來源
function dayMemo() { var m = {}; return function (t) { var h = Math.floor(t / 36e5); return m[h] || (m[h] = ymd(new Date(t))); }; } // 同一個小時只換算一次日期
function srcReport(L, ok) { // L：ledgRows() 的結果。每人每天一列，可疑的排前面
  var by = {}, since = 0, all = {}, dayOf = dayMemo();
  L.forEach(function (x) {
    if (!RES_NAMES[x.k] || !(x.d > 0) || x.note.indexOf(LS_TAG) !== 0) return; if (x.at && (!since || x.at < since)) since = x.at; if (!ok(x.name)) return;
    var day = dayOf(x.at), o = by[day + '|' + x.name] = by[day + '|' + x.name] || { day: day, name: x.name, sum: {}, src: {}, span: 1, up: 0 }, s = o.src[x.k + '|' + x.src] = o.src[x.k + '|' + x.src] || { k: x.k, src: x.src, d: 0, n: 0 }, m = /跨 (\d+) 天/.exec(x.note);
    o.sum[x.k] = (o.sum[x.k] || 0) + x.d; s.d += x.d; s.n++; o.up++; if (m) o.span = Math.max(o.span, +m[1]);
  });
  var rowsOut = Object.keys(by).map(function (id) {
    var o = by[id], F = []; o.src = Object.keys(o.src).map(function (k) { return o.src[k]; }).sort(function (a, c) { return c.d - a.d; });
    Object.keys(o.sum).forEach(function (k) { (all[k] = all[k] || []).push(o.sum[k]); if (o.sum[k] > WALLET_WARN[k]) F.push([2, RES_NAMES[k] + '一天增加 ' + o.sum[k] + '，超過參考值 ' + WALLET_WARN[k]]); });
    o.src.forEach(function (s) { var t = RES_NAMES[s.k] + ' +' + s.d; if (s.src === '未標示來源') F.push([1, t + ' 沒有標示來源']); else if (LS_CLOUD.test(s.src)) F.push([2, t + ' 自稱「' + s.src + '」，但不是雲端發放的']); else if (!LS_GAME.test(s.src)) F.push([1, t + ' 的來源「' + s.src + '」不在名單裡']); });
    o.lv = F.reduce(function (a, f) { return Math.max(a, f[0]); }, 0); o.why = F.sort(function (a, c) { return c[0] - a[0]; }).map(function (f) { return f[1]; }); return o;
  }).sort(function (a, c) { return c.lv - a.lv || (c.day > a.day ? 1 : c.day < a.day ? -1 : 0) || (c.sum.starCoin || 0) - (a.sum.starCoin || 0); });
  var stat = Object.keys(RES_NAMES).map(function (k) { var v = (all[k] || []).sort(function (a, c) { return a - c; }), at = function (p) { return v.length ? v[Math.min(v.length - 1, Math.ceil(v.length * p) - 1)] : 0; }; return { k: k, n: v.length, mid: at(.5), p95: at(.95), max: at(1), ref: WALLET_WARN[k] }; });
  return { rows: rowsOut.slice(0, 300), total: rowsOut.length, bad: rowsOut.filter(function (o) { return o.lv === 2; }).length, warn: rowsOut.filter(function (o) { return o.lv === 1; }).length, stat: stat, since: since };
}
/* 卡片、道具、星數來源檢查（只觀察）：存檔比較時記下多了哪張卡；GM 打開頁面時和召喚、信件、試煉塔、商店的雲端紀錄比對 */
var LS_SRV = /^(GM|卡片升星|好友交易|交易所|賣給求購|交易信箱|郵件|從備份還原)/; // 雲端自己改存檔時寫的來源
var LS_BAG = { value: 120000, count: 100, shop: { SR: 400, SSR: 1200 } }; // 參考值：一天增加的可交易物品價值（和背包審核的遊戲額度一樣）、不能交易的道具一天的數量；shop＝碎片商店的角色價格
function cardList(data, name) { var a = parse((data || {})['zodiac_cg_cards_' + name] || ''); return Array.isArray(a) ? a.filter(function (c) { return c && /^\d{1,5}$/.test(String(c.cid)); }) : null; }
function cardDiff(oldData, newData, name) { // → [[卡號, 增減張數]]
  var a = cardList(oldData, name), b = cardList(newData, name), m = {}; if (!a || !b) return [];
  b.forEach(function (c) { m[c.cid] = (m[c.cid] || 0) + 1; }); a.forEach(function (c) { m[c.cid] = (m[c.cid] || 0) - 1; });
  return Object.keys(m).filter(function (k) { return m[k]; }).map(function (k) { return [k, m[k]]; });
}
function stNew(oldData, newData, name) { // 新卡的星數比初始高、同一張卡的卡號被換掉（升星一定走 cardStar，雲端會先存下初始星數）
  var a = cardList(oldData, name), b = cardList(newData, name), m = {}, out = [], C = null; if (!a || !b) return out; a.forEach(function (c) { m[c.uid] = c; });
  b.forEach(function (c) {
    var o = m[c.uid], s = Math.round(+c.star) || 0, i; if (o) { if (String(o.cid) !== String(c.cid)) out.push({ d: 1, to: s, t: o.cid + ' 被換成卡片 ' + c.cid + '，沒有經過雲端驗證' }); return; }
    try { i = ST_STAGE_MAX[stDef(c.cid, C = C || cfgPub()).i] - 1; } catch (e) { return; } if (s > i) out.push({ d: s - i, to: s, t: c.cid + '：新卡直接是 ' + s + '★，初始應該是 ' + i + '★' });
  }); return out;
}
/* 實際增加：從最低點到之後最高點。兩台裝置（或新舊存檔）輪流上傳時，同一批東西會反覆減少又增加，不能每次都加總 */
function bagRun(o, d) { o = o || { s: 0, lo: 0, r: 0, u: 0 }; o.s += d; if (o.s < o.lo) o.lo = o.s; if (o.s - o.lo > o.r) o.r = o.s - o.lo; if (d > 0) o.u += d; return o; }
/* 存檔曾經大量減少：角色卡張數變少（遊戲裡沒有會讓角色卡消失的功能），或同一次存檔有 5 種以上道具變成 0（重複卡可以分解，不算）。L：從舊到新 */
function bagLost(L, ok) {
  var G = {}, out = {}, open = {};
  L.forEach(function (x) { if (!ok(x.name) || LS_SRV.test(x.src) || !(x.k === 'cards' || /^item:/.test(x.k)) || x.bal === '' || x.bal == null) return; var id = x.name + '|' + x.at, g = G[id] = G[id] || { name: x.name, at: x.at, rows: [] }; g.rows.push({ k: x.k, d: x.d, bal: +x.bal || 0 }); });
  Object.keys(G).forEach(function (id) {
    var g = G[id], n = g.name, c = null, zero = 0, want = {}; g.rows.forEach(function (r) { if (r.k === 'cards' && r.d < 0) c = [r.bal - r.d, r.bal]; if (r.d < 0 && r.bal === 0 && !/^item:dup:/.test(r.k)) zero += r.k === 'cards' ? 0 : 1; });
    (open[n] || []).forEach(function (e) { g.rows.forEach(function (r) { if (r.bal >= e.want[r.k]) delete e.want[r.k]; }); if (!e.want.cards && Object.keys(e.want).length <= e.all * 0.2) e.back = e.back || g.at; });
    if (!c && zero < 5) return; g.rows.forEach(function (r) { if (r.d < 0) want[r.k] = r.bal - r.d; });
    var e = { at: g.at, cards: c, items: zero, back: 0, want: want, all: Object.keys(want).length }; (out[n] = out[n] || []).push(e); (open[n] = (open[n] || []).filter(function (q) { return !q.back; })).push(e);
  });
  Object.keys(out).forEach(function (n) { out[n] = out[n].map(function (e) { return { at: e.at, cards: e.cards, items: e.items, back: e.back }; }); }); return out;
}
function bagReport(L, days, ok) { // L：ledgRows() 的結果（新的在前）。每人一列
  var P = {}, K = {}, since = 0, RN = ['N', 'R', 'SR', 'SSR'], C = cfgPub() || {}, RM = {}, rar = function (c) { if (RM[c] == null) try { RM[c] = RN[stDef(c, C).i]; } catch (e) { RM[c] = ''; } return RM[c]; }, dayOf = dayMemo(), cfg = mktCfg(), from = Date.now() - (days + 3) * 864e5; // 來源多看 3 天：抽到的卡可能隔天才上傳
  var who = function (n) { return P[n] = P[n] || { name: n, at: 0, ev: {}, star: [], item: {}, day: {}, run: {}, ids: {}, cf: {}, shard: 0 }; }, src = function (n) { return K[n] = K[n] || { card: {}, sh: {}, cf: {}, item: {}, val: 0, lost: 0 }; }, plus = function (o, k, n) { o[k] = (o[k] || 0) + n; };
  var UP = L.slice().reverse(), LOST = bagLost(UP, ok); // 從舊到新
  UP.forEach(function (x) {
    var c = /^(?:item:)?(card|dup|cf):(\d+)$/.exec(x.k), it = /^item:(.+)$/.exec(x.k); if (!ok(x.name)) return;
    if (x.k === 'starShard' && x.d < 0 && x.note.indexOf(LS_TAG) === 0) { who(x.name).shard -= x.d; return; } // 用碎片在遊戲的商店換角色
    if (LS_SRV.test(x.src) || !c && !it && x.k !== 'star') return; var p = who(x.name); p.at = Math.max(p.at, x.at);
    if (c && c[1] === 'card' && (!since || x.at < since)) since = x.at;
    if (x.k === 'star') return p.star.push(x.src.replace(/^[^（]*（|）$/g, ''));
    if (c) { var e = p.ev[x.at + '|' + c[2]] = p.ev[x.at + '|' + c[2]] || { id: c[2], at: x.at, card: 0, dup: 0, cf: 0 }; e[c[1]] += x.d; return; }
    p.item[it[1]] = bagRun(p.item[it[1]], x.d); var d = dayOf(x.at); p.day[d] = p.day[d] || {}; p.day[d][it[1]] = bagRun(p.day[d][it[1]], x.d);
  });
  var mails = {}; readMails().forEach(function (m) { mails[m.id] = m; });
  rows('claim').forEach(function (r) {
    var n = String(r[0]); if (dmTime(r[2]) < from || !P[n]) return; var s = src(n), m = mails[String(r[1])]; if (!m) return s.lost++;
    m.rewards.forEach(function (w) { var k = String(w.k || ''), q = Math.max(0, Math.round(+w.n || 0)), c = /^(card|cf):(\d+)$/.exec(k); if (c) return c[1] === 'card' ? plus(s.card, rar(c[2]), q) : plus(s.cf, c[2], q); if (WALLET_KEYS.indexOf(k) < 0) plus(s.item, k, q); });
  });
  rows('tx').forEach(function (r) {
    var n = String(r[1]), kind = String(r[2]); if (!P[n] || ['summon', 'tower', 'buy', 'matst'].indexOf(kind) < 0 || dmTime(r[0]) < from) return; var s = src(n), o = parse(String(r[9])) || {};
    if (kind === 'summon') (o.pulls || []).forEach(function (x) { if (x.item) s.val += MKT_ALLOW.pull[x.rar] || 0; else if (x.sh) plus(s.sh, x.rar, x.sh); else plus(s.card, x.rar, 1); });
    else if (kind === 'tower') { if (+o.card) plus(s.card, rar(o.card), 1); }
    else if (kind === 'buy') { if (!o.tix) plus(s.item, String(r[3]).split('｜')[1] || '', +o.got || 0); }
    else (o.drops || []).forEach(function (x) { plus(s.item, x.k, +x.n || 0); });
  });
  var out = Object.keys(P).map(function (n) {
    var p = P[n], s = src(n), F = p.star.map(function (t) { return [2, '星數：卡片 ' + t.replace(/^卡片 /, '')]; }), got = {}, cf = {}, ids = {}, shard = p.shard, unk = {}, up = 0, real = 0;
    Object.keys(p.ev).forEach(function (k) { // 碎片變少又多一張：集滿合成；重複卡變成角色卡：一加一減剛好抵銷
      var e = p.ev[k], q = e.card + e.dup; if (e.cf) p.cf[e.id] = bagRun(p.cf[e.id], e.cf); if (e.card) p.ids[e.id] = bagRun(p.ids[e.id], e.card); if (q && !(q > 0 && e.cf < 0)) p.run[e.id] = bagRun(p.run[e.id], q);
    });
    Object.keys(p.run).forEach(function (i) { var o = p.run[i], r = rar(i); up += o.u; real += o.r; if (!o.r) return; if (r) plus(got, r, o.r); else unk[i] = 1; }); Object.keys(p.cf).forEach(function (i) { if (p.cf[i].r) plus(cf, rar(i), p.cf[i].r); }); Object.keys(p.ids).forEach(function (i) { if (p.ids[i].r) ids[i] = p.ids[i].r; });
    Object.keys(p.item).forEach(function (k) { up += p.item[k].u; real += p.item[k].r; });
    Object.keys(unk).forEach(function (i) { F.push([2, '卡片：雲端沒有編號 ' + i + ' 的資料']); });
    var cards = RN.filter(function (r) { return got[r]; }).map(function (r) {
      var kn = (s.card[r] || 0) + Math.ceil((s.sh[r] || 0) / SUMMON_SHARD.need[r]), left = got[r] - kn; while (left > 0 && shard >= LS_BAG.shop[r]) { shard -= LS_BAG.shop[r]; left--; kn++; }
      if (left > 0) F.push([s.lost ? 1 : 2, r + ' 卡增加 ' + got[r] + ' 張，查得到來源的只有 ' + kn + ' 張' + (s.lost ? '（有信件已被刪除，可能查不到）' : '')]); return { r: r, n: got[r], ok: kn };
    });
    RN.forEach(function (r) { var kn = (s.sh[r] || 0) + Object.keys(s.cf).reduce(function (a, i) { return a + (rar(i) === r ? s.cf[i] : 0); }, 0); if ((cf[r] || 0) > kn) F.push([1, r + ' 角色碎片增加 ' + cf[r] + ' 片，查得到來源的只有 ' + kn + ' 片']); });
    var ref = function (k) { return mktRule(cfg, k).ref || 0; }, known = s.val + Object.keys(s.item).reduce(function (a, k) { return a + s.item[k] * ref(k); }, 0), top = 0, much = {};
    Object.keys(p.day).forEach(function (d) { var v = 0; Object.keys(p.day[d]).forEach(function (k) { var q = p.day[d][k].r, f = ref(k); v += q * f; if (!f) much[k] = Math.max(much[k] || 0, q - (s.item[k] || 0)); }); top = Math.max(top, v - known); });
    if (top > LS_BAG.value) F.push([1, '道具：一天增加約 ' + top + ' 金幣的價值，超過參考值 ' + LS_BAG.value]);
    Object.keys(much).forEach(function (k) { if (much[k] > LS_BAG.count) F.push([1, '道具：' + k + ' 一天增加 ' + much[k] + ' 個，超過參考值 ' + LS_BAG.count, k]); });
    F.sort(function (a, c) { return c[0] - a[0]; }); var it = Object.keys(p.item).map(function (k) { return { k: k, n: p.item[k].r, ok: s.item[k] || 0 }; }).filter(function (x) { return x.n > 0; }).sort(function (a, c) { return c.n * (ref(c.k) || 1) - a.n * (ref(a.k) || 1); });
    return { name: n, at: p.at, lv: F.length ? F[0][0] : 0, why: F.map(function (f) { return f[1]; }).slice(0, 20), cards: cards, ids: Object.keys(ids).map(function (i) { return { id: +i, n: ids[i] }; }).slice(0, 60), items: it.slice(0, 15), more: Math.max(0, it.length - 15), lost: (LOST[n] || []).filter(function (e) { return !e.back; }).slice(-5).reverse(), back: (LOST[n] || []).filter(function (e) { return e.back; }).length, flip: up > 100 && up > real * 3 ? up : 0 }; // flip：累計增加遠大於實際增加＝同一批東西反覆增減
  }).filter(function (o) { return o.at; }).sort(function (a, c) { return (c.lost.length ? 1 : 0) - (a.lost.length ? 1 : 0) || c.lv - a.lv || c.at - a.at; });
  return { rows: out.slice(0, 300), total: out.length, lost: out.filter(function (o) { return o.lost.length; }).length, bad: out.filter(function (o) { return o.lv === 2; }).length, warn: out.filter(function (o) { return o.lv === 1; }).length, since: since };
}
function resCounts(data, name) { // 存檔裡的道具、素材、卡牌數量
  var o = {}, it = mktObj(data, 'zodiac_items_' + name), inv = mktObj(data, 'zodiac_cg_inv_' + name);
  Object.keys(it).forEach(function (k) { var n = Math.floor(+it[k] || 0); if (n > 0 && /^[a-z0-9_]{1,30}$/.test(k)) o[k] = n; });
  Object.keys(MKT_MAT).forEach(function (k) { var n = mktGet(data, name, k); if (n) o[k] = n; });
  ['ex', 'dup'].forEach(function (f) { Object.keys(isObj(inv[f]) ? inv[f] : {}).forEach(function (id) { if (/^\d{1,5}$/.test(id)) { var n = mktGet(data, name, f + ':' + id); if (n) o[f + ':' + id] = n; } }); });
  Object.keys(isObj(inv.cfrag) ? inv.cfrag : {}).forEach(function (id) { var n = Math.floor(+inv.cfrag[id] || 0); if (n > 0 && /^\d{1,5}$/.test(id)) o['cf:' + id] = n; }); // 角色卡片碎片
  var cards = parse(data['zodiac_cg_cards_' + name] || ''); if (Array.isArray(cards)) o.cards = cards.length;
  return o;
}
function ledgItems(name, oldData, newData, src, tx, own) { ledgAdd(ledgDiff(name, oldData, newData, src, tx, own)); } // 存檔前後比較：道具、素材、卡牌的增減
function ledgDiff(name, oldData, newData, src, tx, own) { // own：雲端自己改的。玩家上傳的不能自稱是雲端或 GM
  if (!own && LS_SRV.test(src)) src = '遊戲進度同步';
  if (!['zodiac_items_', 'zodiac_cg_inv_', 'zodiac_cg_cards_'].some(function (p) { return newData.hasOwnProperty(p + name); })) return [];
  if (!['zodiac_items_', 'zodiac_cg_inv_', 'zodiac_cg_cards_'].some(function (p) { return (oldData || {}).hasOwnProperty(p + name); })) return []; // 第一次上傳：沒有可以比較的
  var a = resCounts(oldData, name), b = resCounts(newData, name), L = [], seen = {};
  Object.keys(a).concat(Object.keys(b)).forEach(function (k) { if (seen[k]) return; seen[k] = 1; var d = (b[k] || 0) - (a[k] || 0); if (d) L.push({ name: name, k: k === 'cards' ? 'cards' : 'item:' + k, d: d, src: src, bal: b[k] || 0, tx: tx }); });
  cardDiff(oldData, newData, name).forEach(function (x) { L.push({ name: name, k: 'card:' + x[0], d: x[1], src: src, tx: tx }); });
  if (!own) stNew(oldData, newData, name).forEach(function (x) { L.unshift({ name: name, k: 'star', d: x.d, src: src + '（卡片 ' + x.t + '）', bal: x.to, tx: tx }); });
  if (!own) stUp(oldData, newData, name).forEach(function (x) { L.unshift({ name: name, k: 'star', d: x.to - x.from, src: src + '（卡片 ' + x.cid + '：' + x.from + '★→' + x.to + '★，升星沒有經過雲端驗證）', bal: x.to, tx: tx }); });
  return L.slice(0, 200);
}
function ledgSafe(fn) { try { fn(); } catch (e) { } }
function ledgRows(days) { // 最近幾天的資源紀錄
  var sh = sheet('ledg'), last = sh.getLastRow(); if (last < 2) return [];
  var v = sh.getRange(2, 1, last - 1, HEAD.ledg.length).getValues(), cut = Date.now() - (days || 7) * 864e5, out = [];
  for (var i = v.length - 1; i >= 0; i--) { var t = dmTime(v[i][0]); if (t < cut) break; out.push({ row: i + 2, at: t, name: String(v[i][1]), k: String(v[i][2]), d: +v[i][3] || 0, src: String(v[i][4]), bal: v[i][5], tx: String(v[i][6] || ''), note: String(v[i][7] || '') }); }
  return out; // 新的在前面
}
function grantTargets(t, list) { // 批量發放的對象 → 帳號清單（'*' 代表全部）
  var ctx = socUsers();
  if (t === 'all') return '*';
  if (t === 'online') return prSummary(true).on.map(function (x) { return x.n; }).filter(function (n) { return ctx.U[n]; });
  if (t === 'cls') { var cl = [].concat(list || []).map(String); return rankRead().filter(function (o) { return cl.indexOf(o.cls) >= 0 && ctx.U[o.name]; }).map(function (o) { return o.name; }); }
  if (t === 'users') return [].concat(list || []).map(String).filter(function (n, i, a) { return ctx.U[n] && a.indexOf(n) === i; });
  if (t === 'guild') throw new Error('公會功能還沒有開放');
  throw new Error('請選擇發放對象');
}
function cleanRw(list) {
  return [].concat(list || []).map(function (r) { return { k: String(r.k || '').slice(0, 30), n: Math.max(0, Math.min(1000000, Math.round(+r.n || 0))) }; })
    .filter(function (r) { return r.n > 0 && (RES_NAMES[r.k] || /^card:\d{1,5}$/.test(r.k) || /^[a-z0-9_]{1,30}$/.test(r.k)); }).slice(0, 10);
}
/** 把 LEDG_KEEP_DAYS 天以前的資源紀錄搬到「資源紀錄封存」。每天自動備份後執行 */
function archiveLedg() {
  return withLock(function () {
    var sh = sheet('ledg'), last = sh.getLastRow(); if (last < 2) return 0;
    var cut = Date.now() - LEDG_KEEP_DAYS * 864e5, v = sh.getRange(2, 1, last - 1, HEAD.ledg.length).getValues(), n = 0;
    while (n < v.length && dmTime(v[n][0]) && dmTime(v[n][0]) < cut) n++;
    if (!n) return 0;
    var ar = sheet('ledga'); ar.getRange(ar.getLastRow() + 1, 1, n, HEAD.ledg.length).setValues(v.slice(0, n));
    sh.deleteRows(2, n);
    return n;
  });
}

/* ================= 系統設定 ================= */
function findSettingRow(name) { var v = sheet('setting').getDataRange().getValues(); for (var i = 1; i < v.length; i++) if (String(v[i][0]) === name) return i + 1; return 0; }
function readSettings() {
  var o = {}; rows('setting').forEach(function (r) { o[String(r[0])] = r[1]; });
  var m = o['維護模式'];
  return { maint: m === true || String(m).toUpperCase() === 'TRUE', msg: String(o['維護訊息'] || SETTING_ROWS[1][1]) };
}

/* ================= 操作紀錄 ================= */
function gmLog(u, act, target, reason, before, after) {
  var cut = function (o) {
    if (o === undefined || o === null || o === '') return '';
    var s = noKey(typeof o === 'string' ? o : JSON.stringify(o));
    return safe(s.length > 45000 ? s.slice(0, 45000) + '…（太長，已截斷）' : s);
  };
  sheet('log').appendRow([new Date(), u.name, ROLES[u.role] || u.role || '', act, safe(target), safe(noKey(reason)), cut(before), cut(after)]);
}
function readLogs(n) {
  return rows('log').slice(-n).reverse().map(function (r) {
    return { at: iso(r[0]), by: String(r[1]), role: String(r[2]), act: String(r[3]), target: String(r[4]), reason: String(r[5]), before: String(r[6]), after: String(r[7]) };
  });
}
/* 比較修改前後：只記下真的有變的部分（卡片用 uid 比對，道具／素材逐項比對） */
function diffSave(name, old, set) {
  var before = {}, after = {}, n = 0, tail = '_' + name;
  Object.keys(set).forEach(function (k) {
    var ov = old[k], nv = set[k] === null ? undefined : set[k];
    if (ov === nv) return;
    var key = k.replace(/^zodiac_/, ''); key = key.slice(0, key.length - tail.length);
    var po = parse(ov), pn = parse(nv), bb, aa;
    if (Array.isArray(po) && Array.isArray(pn) && po.concat(pn).every(function (x) { return x && typeof x === 'object' && x.uid != null; })) {
      var byId = function (L) { var m = {}; L.forEach(function (x) { m[x.uid] = x; }); return m; }, mo = byId(po), mn = byId(pn);
      bb = po.filter(function (x) { return !mn[x.uid]; }).map(cardBrief);
      aa = pn.filter(function (x) { return !mo[x.uid]; }).map(cardBrief);
      po.forEach(function (x) { var y = mn[x.uid]; if (y && JSON.stringify(x) !== JSON.stringify(y)) { bb.push(cardBrief(x)); aa.push(cardBrief(y)); } });
      if (!bb.length && !aa.length) return;
    } else if (isObj(po) && isObj(pn)) {
      bb = {}; aa = {};
      Object.keys(po).concat(Object.keys(pn)).forEach(function (x) {
        if (JSON.stringify(po[x] || 0) !== JSON.stringify(pn[x] || 0)) { bb[x] = po[x] === undefined ? 0 : po[x]; aa[x] = pn[x] === undefined ? 0 : pn[x]; }
      });
      if (!Object.keys(bb).length) return;
    } else {
      if (po !== null && JSON.stringify(po) === JSON.stringify(pn)) return;
      bb = ov === undefined ? '（無）' : (po !== null ? po : ov);
      aa = nv === undefined ? '（刪除）' : (pn !== null ? pn : nv);
    }
    before[key] = bb; after[key] = aa; n++;
  });
  return { before: before, after: after, n: n };
}
function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
function cardBrief(c) { return { uid: c.uid, cid: c.cid, lv: c.lv || 1, star: c.star || 0 }; }

/* ================= 備份與還原 ================= */
function backupFolder() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('BACKUP_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* 被刪掉了：重新建立 */ } }
  var f = subFolder(homeFolder(), BACKUP_FOLDER);
  props.setProperty('BACKUP_FOLDER_ID', f.getId());
  return f;
}
function stamp() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HHmmss'); }
/** 備份：商品、訊息、公告、錢包、領取紀錄、系統設定，加上每位玩家的存檔（不含密碼） */
function makeBackup(by, kind) {
  var bad = [], snap = { app: '星語魔法學院', ver: 1, at: new Date().toISOString(), by: by, kind: kind, sheets: {}, accounts: [], saves: {}, gameCfg: cfgPub() };
  ['item', 'mail', 'news', 'wallet', 'claim', 'setting', 'tx', 'rank', 'friend', 'block', 'report', 'mkt', 'mbox', 'mtx', 'bagw', 'want', 'bc', 'onl', 'ledg'].forEach(function (k) { snap.sheets[k] = sheet(k).getDataRange().getValues(); });
  rows('user').forEach(function (r) {
    var n = String(r[0]);
    snap.accounts.push({ name: n, role: r[4] || 'player', created: iso(r[5]), last: iso(r[6]), charName: r[7], lv: r[8] });
    try { var sv = loadSave(n); if (Object.keys(sv.data).length) snap.saves[n] = sv; } catch (e) { bad.push(n + '：' + String(e && e.message || e).slice(0, 80)); } // 一位玩家的存檔壞掉，不能讓其他人都沒有備份
  });
  if (bad.length) { snap.failed = bad; gmLog({ name: '系統', role: '' }, '備份時有存檔讀不到', bad.length + ' 位', bad.slice(0, 20).join('\n'), '', ''); }
  var bf = backupFolder(), f = bf.createFile((kind === 'auto' ? '自動備份_' : '手動備份_') + stamp() + '.json', JSON.stringify(snap), MimeType.PLAIN_TEXT);
  if (kind === 'auto') { // 自動備份只留最近幾份；手動備份不會自動刪除
    var list = [], it = bf.getFiles();
    while (it.hasNext()) { var x = it.next(); if (/^自動備份_/.test(x.getName())) list.push(x); }
    list.sort(function (a, b) { return b.getName().localeCompare(a.getName()); });
    list.slice(AUTO_BACKUP_KEEP).forEach(function (x) { x.setTrashed(true); });
  }
  return f;
}
/** 每天自動執行（setup 會設定好；也可以在 GM 管理中心「系統設定」開關） */
function dailyBackup() {
  LK_ACT = LK_ACT || 'dailyBackup';
  var f = makeBackup('系統', 'auto'); gmLog({ name: '系統', role: '' }, '自動備份', f.getName(), '每日自動備份', '', '');
  archiveTx();
  try { archiveDm(); } catch (e) { gmLog({ name: '系統', role: '' }, '密語封存失敗', '', String(e && e.message || e), '', ''); }
  try { socDmPrune(); } catch (e) { }
  try { archiveLedg(); } catch (e) { gmLog({ name: '系統', role: '' }, '資源紀錄封存失敗', '', String(e && e.message || e), '', ''); }
  try { archiveQa(); } catch (e) { }
  try { rankRewards(); } catch (e) { gmLog({ name: '系統', role: '' }, '排行榜獎勵發放失敗', '', String(e && e.message || e), '', ''); }
}
/** 把 TX_KEEP_DAYS 天以前的交易紀錄搬到「交易封存」（不刪除，只是不再每次讀取）。每天自動備份後執行，也可以手動執行 */
function archiveTx() {
  return withLock(function () {
    var sh = sheet('tx'), last = sh.getLastRow(); if (last < 2) return 0;
    var cut = Date.now() - TX_KEEP_DAYS * 864e5, v = sh.getRange(2, 1, last - 1, HEAD.tx.length).getValues(), n = 0;
    while (n < v.length && v[n][0] && typeof v[n][0].getTime === 'function' && v[n][0].getTime() < cut) n++; // 交易紀錄是依時間往下加的
    if (!n) return 0;
    var ar = sheet('txa'), keep = v.slice(0, n).map(function (r) { return r.slice(0, HEAD.txa.length); });
    ar.getRange(ar.getLastRow() + 1, 1, n, HEAD.txa.length).setValues(keep);
    sh.deleteRows(2, n);
    gmLog({ name: '系統', role: '' }, '封存交易紀錄', n + ' 筆', TX_KEEP_DAYS + ' 天以前的交易搬到「交易封存」', '', { 筆數: n, 最舊: iso(v[0][0]), 最新: iso(v[n - 1][0]) });
    return n;
  });
}
function autoBackupOn() { return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'dailyBackup'; }); }
function setAutoBackup(on) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dailyBackup') ScriptApp.deleteTrigger(t); });
  if (on) ScriptApp.newTrigger('dailyBackup').timeBased().everyDays(1).atHour(3).create();
}
function fileInfo(f) { var n = f.getName(); return { id: f.getId(), name: n, url: f.getUrl(), size: f.getSize(), at: iso(f.getDateCreated()), kind: /^自動/.test(n) ? 'auto' : 'manual' }; }
function lastBackup() {
  var best = null, it = backupFolder().getFiles();
  while (it.hasNext()) { var f = it.next(); if (/備份_.*\.json$/.test(f.getName()) && (!best || f.getDateCreated() > best.getDateCreated())) best = f; }
  return best ? fileInfo(best) : null;
}
function readBackup(id) {
  var f; try { f = DriveApp.getFileById(String(id)); } catch (e) { throw new Error('找不到這份備份'); }
  var ps = f.getParents(), bid = backupFolder().getId(), ok = false;
  while (ps.hasNext()) if (ps.next().getId() === bid) ok = true;
  if (!ok) throw new Error('這個檔案不在備份資料夾裡');
  var snap = parse(f.getBlob().getDataAsString()); if (!snap || !snap.sheets) throw new Error('備份檔格式不對');
  snap.name = f.getName(); return snap;
}
function reviveRow(r) { return (r || []).map(function (x) { return typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(x) ? new Date(x) : x; }); }
function replaceRows(k, vals) {
  var sh = sheet(k), w = HEAD[k].length, last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, w).clearContent().clearDataValidations();
  vals = vals.filter(function (r) { return r && r.join('') !== ''; }).map(function (r) { r = r.slice(0, w); while (r.length < w) r.push(''); return r; });
  if (!vals.length) return;
  sh.getRange(2, 1, vals.length, w).setValues(vals);
  if (k === 'item') {
    sh.getRange(2, 12, vals.length, 1).insertCheckboxes();
    sh.getRange(2, 12, vals.length, 1).setValues(vals.map(function (r) { return [r[11] === true || String(r[11]).toUpperCase() === 'TRUE']; }));
    itemRules(sh);
  }
  if (k === 'setting') { var mr = findSettingRow('維護模式'); if (mr) { var on = readSettings().maint; sh.getRange(mr, 2).insertCheckboxes(); sh.getRange(mr, 2).setValue(on); } }
}

/* ================= 遊戲設定（卡牌／道具／召喚） ================= */
var CFG_FOLDER = '遊戲設定';
var EL_KEYS = ['fire', 'water', 'wood', 'light', 'dark'], RARS = ['N', 'R', 'SR', 'SSR'];
function cfgFolder() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('CFG_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = subFolder(homeFolder(), CFG_FOLDER); props.setProperty('CFG_FOLDER_ID', f.getId()); return f;
}
function cfgRead(name) { var it = cfgFolder().getFilesByName(name); return it.hasNext() ? parse(it.next().getBlob().getDataAsString()) : null; }
function cfgWrite(name, o) { var f = cfgFolder(), it = f.getFilesByName(name), s = JSON.stringify(o); if (it.hasNext()) it.next().setContent(s); else f.createFile(name, s, MimeType.PLAIN_TEXT); }
function cfgPub() { // 玩家每次開遊戲都會讀：先找快取
  var cache = null; try { cache = CacheService.getScriptCache(); var c = cache.get('cfgpub'); if (c) return JSON.parse(c); } catch (e) { cache = null; }
  var o = cfgRead('正式.json') || { ver: 0 };
  try { var s = JSON.stringify(o); if (cache && s.length < 90000) cache.put('cfgpub', s, 21600); } catch (e) { }
  return o;
}
function cfgVer() { return +PropertiesService.getScriptProperties().getProperty('CFG_VER') || 0; }
function cfgHist() {
  var out = [], it = subFolder(cfgFolder(), '歷史').getFiles();
  while (it.hasNext()) { var f = it.next(); out.push({ id: f.getId(), name: f.getName(), at: iso(f.getDateCreated()), size: f.getSize() }); }
  return out.sort(function (x, y) { return y.name.localeCompare(x.name); });
}
function cleanTxt(x, n) { return String(x == null ? '' : x).replace(/[<>]/g, '').slice(0, n); }
function cleanPath(x) { x = String(x || ''); return x.length < 500 && /^(assets\/[^"'<>\s]+|https:\/\/[^"'<>\s]+)$/.test(x) ? x : ''; }
function cleanCard(o) {
  var d = {}; o = o || {};
  ['zh', 'en', 'race', 'job', 'skillName', 'leadName', 'word'].forEach(function (k) { if (o[k]) d[k] = cleanTxt(o[k], 40); });
  ['sentence', 'skillDesc', 'leadDesc'].forEach(function (k) { if (o[k]) d[k] = cleanTxt(o[k], 400); });
  if (o.story) d.story = cleanTxt(o.story, 3000);
  if (EL_KEYS.indexOf(o.el) >= 0) d.el = o.el;
  if (RARS.indexOf(o.rar) >= 0) d.rar = o.rar;
  [['hpM', 1, 999999], ['atkM', 1, 999999], ['recM', 1, 999999], ['cd', 1, 30], ['leadMult', 1, 10]].forEach(function (x) {
    var v = +o[x[0]]; if (v >= x[1] && v <= x[2]) d[x[0]] = x[0] === 'leadMult' ? Math.round(v * 100) / 100 : Math.round(v);
  });
  if (cleanPath(o.art)) d.art = cleanPath(o.art);
  if (cleanPath(o.avatar)) d.avatar = cleanPath(o.avatar);
  if (o.off) d.off = true;
  return d;
}
/** 檢查並整理 GM 送來的遊戲設定：只留下認得的欄位，數值超出範圍就不接受 */
/* ================= 星語稱號殿堂（2026/12/24） =================
   稱號設定：遊戲內建 48 個（TT_BASE，和 titles.js 相同）＋ GM 在「稱號設定」表新增／修改的。
   玩家稱號：「玩家稱號」表，一位玩家一個稱號一列（到期、回收後再得到會重新啟用同一列，不會重複發放）。
   佩戴：「稱號佩戴」表；佩戴的稱號名稱同步寫進排行資料的「稱號」欄，排行榜、好友、在線名單都讀這一欄。
   稱號只是外觀，GM／教師稱號不給任何權限（權限一律看帳號身分 PERMS）。 */
var TT_BASE = [["t_new","學院新生","learn","N","🎓","完成角色創建",["create",1]],
  ["t_ok50","單字新星","learn","N","✨","累積答對 50 題",["ok",50]],
  ["t_ok100","單字學徒","learn","N","📘","累積答對 100 題",["ok",100]],
  ["t_ok500","單字魔法師","learn","R","🪄","累積答對 500 題",["ok",500]],
  ["t_ok1k","英語探索者","learn","R","🧭","累積答對 1,000 題",["ok",1000]],
  ["t_ok3k","單字大師","learn","SR","📚","累積答對 3,000 題",["ok",3000]],
  ["t_ok10k","英語傳奇","learn","SSR","🌟","累積答對 10,000 題",["ok",10000]],
  ["t_acc","精準施法者","learn","R","🎯","單字冒險單場至少 20 題，且首次答題正確率 90% 以上",["a20",1]],
  ["t_perf","完美魔法師","learn","SR","💯","累積 10 次單場至少 20 題的全對挑戰",["p20",10]],
  ["t_d7","勤學冒險者","learn","R","📅","連續 7 天完成學習任務（今日任務：單字答對 10 題）",["streak",7]],
  ["t_d30","星光學者","learn","SR","🌙","連續 30 天完成學習任務",["streak",30]],
  ["t_d100","智慧之星","learn","SSR","💡","累積 100 天完成學習任務",["days",100]],
  ["a_first","初階冒險者","adv","N","🗡️","首次通關冒險關卡",["clear",1]],
  ["a_forest","森林守護者","adv","R","🌲","通關星光森林（主線第 1 章）全部 7 關",["forest",7]],
  ["a_c5","元素操控者","adv","R","🔥","轉珠戰鬥累積達成 50 次 5 Combo 以上",["c5",50]],
  ["a_c10","連擊達人","adv","SR","⚡","單回合達成 10 Combo",["combo",10]],
  ["a_isle","星域征服者","adv","SR","🌌","完成任一星座的全部 10 關",["isle",1]],
  ["a_isle12","十二星域守護者","adv","SSR","🪐","通關十二星域全部 120 關",["isles",120]],
  ["a_tw10","星光挑戰者","adv","R","🗼","通過星座試煉塔 10F",["tower",10]],
  ["a_tw30","元素征服者","adv","R","🔮","通過星座試煉塔 30F",["tower",30]],
  ["a_tw50","星塔守護者","adv","SR","🏰","通過星座試煉塔 50F",["tower",50]],
  ["a_tw70","星辰支配者","adv","SR","🌠","通過星座試煉塔 70F",["tower",70]],
  ["a_tw90","神域征服者","adv","SSR","⚜️","通過星座試煉塔 90F",["tower",90]],
  ["a_tw100","星辰試煉之王","adv","SSR","👑","通過星座試煉塔 100F",["tower",100]],
  ["c_10","星卡收藏家","adv","N","🃏","收藏 10 種不同卡片",["cards",10],0,"card"],
  ["c_30","魔法收藏家","adv","R","🎴","收藏 30 種不同卡片",["cards",30],0,"card"],
  ["c_60","星願鑑賞家","adv","SR","💫","收藏 60 種不同卡片",["cards",60],0,"card"],
  ["c_ssr","傳說收藏家","adv","SSR","💎","收藏 20 種不同 SSR 卡片",["ssr",20],0,"card"],
  ["c_evo","進化研究者","adv","SR","🧪","完成 10 次卡片進化",["evo",10],0,"card"],
  ["c_pw","星辰戰團","adv","SSR","🛡️","隊伍戰力達到 100,000",["power",100000],0,"card"],
  ["r_w3","星光菁英","rank","R","🥉","任一週榜正式結算第 3 名（有效 7 天）",["rank","w3"],"week"],
  ["r_w2","星辰英傑","rank","R","🥈","任一週榜正式結算第 2 名（有效 7 天）",["rank","w2"],"week"],
  ["r_w1","本週之星","rank","SR","🥇","任一週榜正式結算第 1 名（有效 7 天）",["rank","w1"],"week"],
  ["r_mlv","月榜霸主","rank","SSR","👑","月榜等級榜第 1 名（有效至下次月榜結算）",["rank","m_level"],"month"],
  ["r_mcard","幻卡收藏王","rank","SSR","🃏","月榜收藏榜第 1 名（有效至下次月榜結算）",["rank","m_cards"],"month"],
  ["r_mclear","星域冒險王","rank","SSR","🗺️","月榜通關榜第 1 名（有效至下次月榜結算）",["rank","m_clear"],"month"],
  ["r_mcombo","無雙連擊王","rank","SSR","⚡","月榜連擊榜第 1 名（有效至下次月榜結算）",["rank","m_combo"],"month"],
  ["r_m5","榮耀傳奇","rank","SSR","🏆","累積獲得 5 次月榜冠軍（永久保留）",["rank","m5"]],
  ["e_xmas","聖誕星光使者","event","LTD","🎄","完成聖誕活動任務",["gm",0]],
  ["e_cny","新春迎福者","event","LTD","🧧","完成新年活動任務",["gm",0]],
  ["e_moon","月兔祈願者","event","LTD","🌕","完成中秋限定活動",["gm",0]],
  ["e_hw","南瓜魔法師","event","LTD","🎃","完成萬聖節活動",["gm",0]],
  ["e_anniv","星語週年守護者","event","LTD","🎂","完成學院週年慶活動",["gm",0]],
  ["e_coop","星願同行者","event","LTD","🌟","完成指定全服合作活動",["gm",0]],
  ["s_creator","星語創世者","special","LTD","🌌","GM 專屬（僅最高管理者）",["role","super"]],
  ["s_teacher","學院導師","special","SR","🧑‍🏫","教師專屬（驗證教師帳號）",["role","teacher"]],
  ["s_guard","星光守護使","special","SR","✨","由 GM 頒發給具有特殊貢獻的冒險者",["gm",0]],
  ["s_legend","星語傳奇","special","LTD","💠","由 GM 指定發放的特殊榮譽獎勵",["gm",0]],
  ["t_lib","魔法圖書館員","learn","SR","📚","閱讀探索累積 90 顆星（領取閱讀星數獎勵時發放）",["gm",0]],
  ["t_rd1","小小讀者","learn","N","📖","在魔法圖書館讀完 1 篇文章",["rdn",1]],
  ["t_rd10","閱讀小達人","learn","R","📗","讀完 10 篇不同的文章",["rdn",10]],
  ["t_rd40","圖書館探險家","learn","SR","🗺️","讀完 40 篇不同的文章",["rdn",40]],
  ["t_rd3s","三星閱讀家","learn","SR","🌟","10 篇文章拿到三顆星",["rd3",10]],
  ["t_rdd7","每日閱讀者","learn","R","📅","累積 7 天在魔法圖書館讀完文章",["rdd",7]],
  ["t_rdd30","閱讀不停歇","learn","SSR","🔥","累積 30 天在魔法圖書館讀完文章",["rdd",30]],
  ["t_pr10","發音小學徒","learn","N","🎙️","跟讀練習 10 個不同的單字",["prn",10]],
  ["t_pr50","清晰發音家","learn","R","🗣️","跟讀練習 50 個不同的單字",["prn",50]],
  ["t_prd7","天天開口說","learn","SR","📢","累積 7 天練滿 5 個不同單字的發音",["prd",7]],
  ["t_ral5","朗讀新星","learn","N","🎤","完成 5 篇不同文章的課文朗讀挑戰",["ral",5]],
  ["t_ral20","故事朗讀家","learn","R","🎙️","完成 20 篇不同文章的課文朗讀挑戰",["ral",20]],
  ["t_rps3","護照收藏家","learn","R","🛂","閱讀護照集滿 3 頁",["rps",3]],
  ["t_rrv7","複習小達人","learn","N","🧠","完成 7 天的智慧複習",["rrv",7]],
  ["t_rev3","主題閱讀家","learn","R","🌟","完成 3 次主題閱讀活動",["rev",3]],
  ["x_link","雙界旅人","learn","N","🌀","用星語帳號綁定數學世界的角色",["xwl",1]],
  ["x_cl30","森林小探險家","learn","R","🍃","在數學世界過 30 關（綁定後由數學世界回報）",["xwc",30]],
  ["x_st90","數學星光使","learn","SR","⭐","數學世界累積 90 顆星（綁定後由數學世界回報）",["xws",90]],
  ["x_st300","森林智者","learn","SSR","🌳","數學世界累積 300 顆星（綁定後由數學世界回報）",["xws",300]],
  ["x_q4","跨界學習者","learn","SR","🌈","完成 4 週「雙世界學習週」跨世界任務",["xwq",4]],
  ["x_q12","雙界守護者","learn","SSR","🌌","完成 12 週「雙世界學習週」跨世界任務",["xwq",12]],
  ["wb_c7","七曜龍皇收藏家","event","LTD","🌈","收集全部 7 張世界王限定角色卡（世界王寶箱、龍鱗碎片兌換）",["wbc",7]],
  ["wb_j10","討伐新星","event","R","🐲","世界王討伐累計參與 10 次",["wbj",10]],
  ["wb_j50","星界守衛者","event","SR","🛡️","世界王討伐累計參與 50 次",["wbj",50]],
  ["wb_k30","屠龍勇者","event","SR","🗡️","參與並成功討伐世界王 30 次",["wbk",30]],
  ["wb_l10","終焉一擊","event","SSR","💥","對世界王打出最後一擊 10 次",["wbl",10]],
  ["wb_d1e8","龍皇征服者","event","SSR","🐉","世界王傷害累計達 1 億",["wbd",100000000]],
  ["wb_t20","世界的支配者","event","LTD","👑","累計取得世界王傷害榜第 1 名 20 次",["wbt",20]],
  ["wb_rule","星辰討伐王","event","LTD","🏆","在世界王商店用 500 枚世界王徽章兌換的限定稱號",["gm",0]],
  ["gd_new","公會新星","guild","N","🏰","首次加入星辰公會",["gdj",1]],
  ["gd_star","星辰夥伴","guild","N","🤝","完成 10 次公會任務",["gdq",10]],
  ["gd_don","星光奉獻者","guild","R","💝","公會累積貢獻達 1,000",["gdc",1000]],
  ["gd_know","知識傳承者","guild","R","📖","完成 100 次公會學習任務（單字、文法、閱讀、發音）",["gdl",100]],
  ["gd_feed","幼龍照護員","guild","R","🍎","餵食公會守護獸 50 次",["gdf",50]],
  ["gd_guard","公會守護騎士","guild","SR","🛡️","挑戰公會魔王 30 次",["gdb",30]],
  ["gd_res","星辰研究者","guild","SR","🔬","有貢獻的公會把任一研究升到 Lv.10",["gdr",10]],
  ["gd_pact","龍之契約者","guild","SR","🐾","參與養成的公會守護獸達到 Lv.50",["gdp",50]],
  ["gd_conq","公會星域征服者","guild","SR","⚔️","參與完成 20 次公會魔王討伐",["gdk",20]],
  ["gd_hero","傳說公會英雄","guild","SSR","🏅","公會累積貢獻達 50,000",["gdc",50000]],
  ["gd_ever","永恆星龍使","guild","SSR","🐉","公會守護獸達到 Lv.100，而且自己累積養成 5,000 經驗",["gde",5000]],
  ["gd_king","星辰公會之王","guild","SSR","👑","領取公會週綜合排行第 1 名的獎勵（個人活躍要達標）",["gdt",1]],
  ["gd_legend","公會傳說","guild","SSR","🌟","在公會商店用 5,000 貢獻幣兌換的稱號",["gm",0]],
  ["pk_new","遊樂園小旅人","special","N","🎡","在遊樂園兌換商店用 200 星光遊樂幣兌換",["gm",0]],
  ["pk_fruit","水果合成師","special","R","🍉","在遊樂園兌換商店用 500 星光遊樂幣兌換",["gm",0]],
  ["pk_link","連線魔法師","special","R","🧩","在遊樂園兌換商店用 500 星光遊樂幣兌換",["gm",0]],
  ["pk_push","推箱小智者","special","R","📦","在遊樂園兌換商店用 500 星光遊樂幣兌換",["gm",0]],
  ["pk_run","酷跑旋風","special","R","💨","在遊樂園兌換商店用 500 星光遊樂幣兌換",["gm",0]],
  ["pk_mine","暗影探測員","special","SR","🔦","在遊樂園兌換商店用 1,200 星光遊樂幣兌換",["gm",0]],
  ["pk_cat","跳跳貓夥伴","special","SR","🐾","在遊樂園兌換商店用 1,200 星光遊樂幣兌換",["gm",0]],
  ["pk_tower","疊塔建築師","special","SR","🗼","在遊樂園兌換商店用 1,200 星光遊樂幣兌換",["gm",0]],
  ["pk_star","星光大玩家","special","SSR","🎠","在遊樂園兌換商店用 3,000 星光遊樂幣兌換",["gm",0]],
  ["pk_king","遊樂園傳說","special","SSR","🎪","在遊樂園兌換商店用 6,000 星光遊樂幣兌換",["gm",0]]];
var TT_RANK = { w1: 'r_w1', w2: 'r_w2', w3: 'r_w3', m_level: 'r_mlv', m_cards: 'r_mcard', m_clear: 'r_mclear', m_combo: 'r_mcombo' };
/* 稱號能力（與 titles.js 的 AB／AB_DEF 相同）：2＝轉珠戰鬥能力（可指定範圍 isle／tower）、1＝其他。
   雲端只計算雲端發的獎勵：每日學習計畫（dailyCoin／lcoin／wordCoin）、課程正式測驗（quizCoin／lcoin）；只加金幣，不加星鑽 */
var TT_AB = {"atk":2,"hp":2,"rec":2,"fire":2,"water":2,"wood":2,"light":2,"dark":2,"combo":2,"boss":2,"cut":2,"time":2,"pexp":1,"lexp":1,"wordXp":1,"advXp":1,"gramXp":1,"clearCoin":1,"lcoin":1,"wordCoin":1,"advCoin":1,"readCoin":1,"quizCoin":1,"dailyCoin":1,"advAtk":1,"enhExp":1,"evoCost":1};
var TT_AB_DEF = { t_lib: 'readCoin:8,gramXp:5', t_rd1: 'readCoin:2', t_rd10: 'readCoin:4', t_rd40: 'readCoin:6,gramXp:3', t_rd3s: 'gramXp:5', t_rdd7: 'readCoin:3', t_rdd30: 'readCoin:8,gramXp:6', t_pr10: 'wordXp:1', t_pr50: 'wordXp:3', t_prd7: 'wordCoin:3', t_ral5: 'readCoin:2', t_rrv7: 'readCoin:2', t_rev3: 'readCoin:3', t_ral20: 'readCoin:4,gramXp:2', t_rps3: 'readCoin:3', x_link: 'lcoin:1', x_cl30: 'lcoin:2', x_st90: 'dailyCoin:3', x_st300: 'lcoin:5,dailyCoin:3', x_q4: 'dailyCoin:4', x_q12: 'lcoin:6,dailyCoin:4', t_new: 'lexp:1', t_ok50: 'wordCoin:2', t_ok100: 'wordXp:2', t_ok500: 'advXp:4', t_ok1k: 'readCoin:4', t_ok3k: 'advCoin:7', t_ok10k: 'lexp:10', t_acc: 'advAtk:4', t_perf: 'quizCoin:7', t_d7: 'dailyCoin:4', t_d30: 'gramXp:7', t_d100: 'lexp:8,lcoin:5', a_first: 'hp:2', a_forest: 'wood:4', a_c5: 'fire:3,water:3,wood:3,light:3,dark:3', a_c10: 'combo:7:all:5', a_isle: 'atk:7:isle', a_isle12: 'atk:5,hp:5,rec:5', a_tw10: 'hp:4', a_tw30: 'fire:4,water:4,wood:4,light:4,dark:4', a_tw50: 'cut:5:tower', a_tw70: 'atk:7:tower', a_tw90: 'boss:10', a_tw100: 'atk:8,hp:8,time:0.5', r_w3: 'clearCoin:3', r_w2: 'clearCoin:4', r_w1: 'clearCoin:7', r_mlv: 'pexp:10', r_mcard: 'enhExp:10', r_mclear: 'atk:10', r_mcombo: 'combo:10:all:7', r_m5: 'pexp:5,clearCoin:5', c_10: 'enhExp:2', c_30: 'evoCost:4', c_60: 'enhExp:7', c_ssr: 'enhExp:10', c_evo: 'evoCost:7', c_pw: 'atk:8,rec:5', e_xmas: 'water:5,rec:5', e_cny: 'clearCoin:8', e_moon: 'light:8', e_hw: 'dark:8', e_anniv: 'hp:5,pexp:5', e_coop: 'rec:5,hp:5', s_creator: '', s_teacher: '', s_guard: 'hp:5,rec:5', s_legend: 'lexp:10,clearCoin:5' };
function ttCleanAb(list) {
  var out = [], seen = {};
  (Array.isArray(list) ? list : []).slice(0, 12).forEach(function (a) {
    a = a || {}; var k = String(a.k || ''), v = Math.round(+a.v * 10) / 10, max = k === 'time' ? 3 : 30;
    if (!TT_AB[k] || !(v > 0 && v <= max)) return;
    var o = { k: k, v: v };
    if (TT_AB[k] === 2 && (a.s === 'isle' || a.s === 'tower')) o.s = a.s;
    if (k === 'combo') o.n = Math.max(2, Math.min(20, Math.round(+a.n || 5)));
    var key = k + '|' + (o.s || '') + '|' + (o.n || ''); if (seen[key]) return; seen[key] = 1;
    out.push(o);
  });
  return out;
}
function ttAbOf(d) {
  if (Array.isArray(d.ab)) return ttCleanAb(d.ab);
  return String(TT_AB_DEF[d.id] || '').split(',').filter(String).map(function (p) { var a = p.split(':'); return { k: a[0], v: +a[1], s: a[2] && a[2] !== 'all' ? a[2] : '' }; });
}
function ttBonus(name, keys) { return ttWornBonus(name, keys) + (keys.indexOf('lcoin') >= 0 && typeof gdLcoin === 'function' ? gdLcoin(name) : 0); } // 稱號＋公會研究「黃金鍊金術」
function ttWornBonus(name, keys) { // 佩戴中（擁有、有效、未到期，稱號與能力都啟用）的稱號對指定種類的加成，0.07＝7%
  try {
    var e = ttEq(name); if (!e || !e.id) return 0;
    var now = Date.now(), ok = ttRowsOf(name).some(function (r) { return r.id === e.id && r.st === '有效' && (!r.exp || ttTime(r.exp) > now); });
    if (!ok) return 0;
    var d = ttDefs()[e.id]; if (!d || d.on === false || d.abOn === false) return 0;
    var s = 0; ttAbOf(d).forEach(function (a) { if (keys.indexOf(a.k) >= 0 && !a.s) s += +a.v || 0; });
    return Math.min(60, s) / 100;
  } catch (er) { return 0; }
}
var TT_CATS = { learn: 1, adv: 1, rank: 1, event: 1, guild: 1, special: 1 }, TT_RARS = { N: 1, R: 1, SR: 1, SSR: 1, LTD: 1 };
function ttBaseDefs() { var o = {}; TT_BASE.forEach(function (r, i) { o[r[0]] = { id: r[0], name: r[1], cat: r[2], rar: r[3], icon: r[4], desc: r[5], cond: r[6], exp: r[7] || 'forever', ord: i, on: true, hidden: false, fx: r[3] === 'LTD' }; }); return o; }
function ttCustom() { // GM 新增／修改的稱號設定（快取 10 分鐘，修改時清掉）
  var c = txCache(), hit = c && c.get('tt_custom'); if (hit) return parse(hit) || {};
  var o = {}; rows('tdef').forEach(function (r) { var v = parse(String(r[1] || '')); if (r[0] && v) o[String(r[0])] = v; });
  if (c) try { c.put('tt_custom', JSON.stringify(o), 600); } catch (e) { }
  return o;
}
function ttDefs() {
  var o = ttBaseDefs(), cu = ttCustom(), n = 1000;
  Object.keys(cu).forEach(function (id) {
    var v = cu[id], b = o[id] || { id: id, cat: 'special', rar: 'N', icon: '🏅', desc: '', cond: ['gm', 0], exp: 'forever', ord: n++, on: true, hidden: false, fx: false, custom: true };
    ['name', 'cat', 'rar', 'icon', 'desc', 'cond', 'exp', 'on', 'hidden', 'fx', 'img', 'ab', 'abOn'].forEach(function (k) { if (v[k] !== undefined) b[k] = v[k]; });
    if (b.name) o[id] = b;
  });
  return o;
}
function ttCleanDef(c) {
  c = c || {}; var name = cleanTxt(c.name, 12).trim(); if (!name) return null;
  var o = { name: name, cat: TT_CATS[c.cat] ? c.cat : 'special', rar: TT_RARS[c.rar] ? c.rar : 'N', icon: String(c.icon || '🏅').slice(0, 4), desc: cleanTxt(c.desc, 80), on: c.on !== false, hidden: !!c.hidden, fx: !!c.fx };
  o.exp = c.exp === 'week' || c.exp === 'month' ? c.exp : +c.exp > 0 ? Math.min(3650, Math.round(+c.exp)) : 'forever';
  if (Array.isArray(c.cond) && /^(create|ok|a20|p20|streak|days|clear|forest|c5|combo|isle|isles|tower|cards|ssr|evo|power|rdn|rd3|rdd|prn|prd|ral|rps|rrv|rev|xwl|xws|xwc|xwq|wbj|wbk|wbl|wbd|wbt|wbc|gdj|gdq|gdc|gdl|gdf|gdb|gdr|gdp|gdk|gde|gdt|gm|rank|role)$/.test(c.cond[0])) o.cond = [c.cond[0], c.cond[0] === 'rank' || c.cond[0] === 'role' ? cleanTxt(c.cond[1], 20) : Math.max(0, Math.round(+c.cond[1] || 0))];
  if (c.img && /^(https:\/\/|assets\/)[^\s"'<>()]{1,300}$/.test(c.img)) o.img = String(c.img);
  if (Array.isArray(c.ab)) o.ab = ttCleanAb(c.ab); // 稱號能力：GM 修改後同步給全部玩家
  if (c.abOn === false) o.abOn = false;
  return o;
}
/* 條件進度：和 titles.js 的 measure 相同（D：存檔裡的單字、進度、卡片、角色＋雲端的試煉塔樓層、帳號身分） */
function ttPos(a) { return Array.isArray(a) ? a.filter(function (x) { return +x > 0; }).length : 0; }
function ttMeasure(cond, D) {
  var t = cond[0], p = D.prog || {}, ts = p.ts || {}, n = function (x) { return Math.max(0, Math.floor(+x || 0)); };
  switch (t) {
    case 'create': return D.ch ? 1 : 0;
    case 'ok': var s = 0; Object.keys(D.words || {}).forEach(function (k) { s += n((D.words[k] || {}).ok); }); return s;
    case 'a20': return n(ts.a20); case 'p20': return n(ts.p20); case 'streak': return n(ts.ls); case 'days': return n(ts.dn);
    case 'c5': return n(ts.c5); case 'evo': return n(ts.evo); case 'ssr': return n(ts.ssr); case 'power': return n(ts.pw);
    case 'clear': var c = ttPos(p.forest) + (p.mossClear ? 1 : 0) + ttPos((p.wq || {}).stars);
      if (isObj(p.adv)) Object.keys(p.adv).forEach(function (k) { c += ttPos(p.adv[k]); });
      if (isObj(p.story)) Object.keys(p.story).forEach(function (k) { c += ttPos(p.story[k]); });
      return c;
    case 'forest': return ttPos(p.forest) + (p.mossClear && !(+((p.forest || [])[0]) > 0) ? 1 : 0);
    case 'combo': return n((p.combo || {}).all);
    case 'isle': var k1 = 0; if (isObj(p.adv)) Object.keys(p.adv).forEach(function (k) { if (ttPos(p.adv[k]) >= 10) k1++; }); return k1;
    case 'isles': var k2 = 0; if (isObj(p.adv)) Object.keys(p.adv).forEach(function (k) { k2 += Math.min(10, ttPos(p.adv[k])); }); return k2;
    case 'tower': return n(D.tower);
    case 'cards': var seen = {}; (Array.isArray(D.cards) ? D.cards : []).forEach(function (x) { if (x && x.cid != null) seen[x.cid] = 1; }); return Object.keys(seen).length;
    case 'role': return D.role === cond[1] ? 1 : 0;
    case 'prn': case 'prd': // 發音練習：跟讀過幾個不同的單字、有幾天練滿 5 個不同的字（存檔裡的 zodiac_pron_）
      var PR = D.pron || {}, PW = PR.w && typeof PR.w === 'object' ? PR.w : {}, PD = PR.days && typeof PR.days === 'object' ? PR.days : {};
      if (t === 'prn') return Object.keys(PW).filter(function (k) { return k.indexOf('s:') !== 0 && PW[k] && +PW[k].n > 0; }).length;
      return Object.keys(PD).filter(function (k) { return PD[k] && Array.isArray(PD[k].ids) && PD[k].ids.length >= 5; }).length;
    case 'ral': // 課文朗讀：完成朗讀的不同篇數（雲端的朗讀紀錄）
      if (!D.name) return 0; var ao = {}; ralRows(function (x) { return x === D.name; }).forEach(function (x) { ao[x.id] = 1; }); return Object.keys(ao).length;
    case 'rps': // 閱讀護照：集滿（領過）的頁數
      if (!D.name) return 0; return rows('rps').filter(function (r) { return String(r[0]) === D.name; }).length;
    case 'rrv': // 智慧複習：有完成複習的天數（雲端的複習紀錄）
      if (!D.name) return 0; return rrvRows(function (x) { return x === D.name; }).length;
    case 'rev': // 主題閱讀活動：完成（領過獎）的次數
      if (!D.name) return 0; return revcAll().filter(function (x) { return x.name === D.name; }).length;
    case 'wbj': case 'wbk': case 'wbl': case 'wbd': case 'wbt': case 'wbc': // 世界王討伐（星語世界王.gs）；wbc＝收藏幾種世界王角色卡
      return typeof wbMeasure === 'function' && D.name ? wbMeasure(t, D.name) : 0;
    case 'gdj': case 'gdq': case 'gdc': case 'gdl': case 'gdf': case 'gdb': case 'gdr': case 'gdp': case 'gdk': case 'gde': case 'gdt': return 0; // 公會稱號：由星語公會養成.gs 判斷和發放
    case 'xwl': case 'xws': case 'xwc': case 'xwq': // 跨世界成就（星語跨站世界.gs）
      return typeof xqMeasure === 'function' ? xqMeasure(t, D.name) : 0;
    case 'rdn': case 'rd3': case 'rdd': // 閱讀探索：用雲端的閱讀紀錄（讀完篇數、三星篇數、有讀完文章的天數）
      if (!D.name) return 0;
      if (!D.rd) D.rd = rdRows(D.name);
      if (t === 'rdn') return D.rd.length;
      if (t === 'rd3') return D.rd.filter(function (r) { return r.s >= 3; }).length;
      if (!D.rdays) { var dd = {}; rlogRows(function (x) { return x === D.name; }).forEach(function (x) { dd[asgDay(x.at)] = 1; }); D.rdays = Object.keys(dd).length; }
      return D.rdays;
  }
  return 0;
}
function ttAutoCond(c) { return c && c[0] !== 'rank' && c[0] !== 'gm'; }
function ttNeed(c) { return c[0] === 'role' ? 1 : Math.max(1, +c[1] || 1); }
function ttExpAt(exp, now) { // ''＝永久；week 7 天；month 到下個月 1 日中午（下次月榜結算之後）
  now = now || Date.now();
  if (exp === 'week') return new Date(now + 7 * 864e5);
  if (exp === 'month') { var d = new Date(now); return new Date(d.getFullYear(), d.getMonth() + 1, 1, 12); }
  if (+exp > 0) return new Date(now + +exp * 864e5);
  return '';
}
function ttTime(x) { return x instanceof Date ? x.getTime() : x ? new Date(x).getTime() || 0 : 0; }
var TC = { name: 0, id: 1, t: 2, at: 3, exp: 4, src: 5, st: 6, seen: 7, why: 8, by: 9 };
function ttRowsOf(name) { // 這位玩家的稱號列（含列號）
  var v = sheet('pt').getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) out.push({ row: i + 1, id: String(v[i][TC.id]), at: v[i][TC.at], exp: v[i][TC.exp], src: String(v[i][TC.src]), st: String(v[i][TC.st]), seen: v[i][TC.seen] === true || String(v[i][TC.seen]).toUpperCase() === 'TRUE' });
  return out;
}
function ttLog(name, id, t, act, src, why, by) { sheet('tlog').appendRow([new Date(), name, id, t, act, src, cleanTxt(why || '', 100), by || '系統']); }
function ttFlag(name, on) { var c = txCache(); if (!c) return false; try { if (on === undefined) return c.get('ttn_' + name) === '1'; if (on) c.put('ttn_' + name, '1', 21600); else c.remove('ttn_' + name); } catch (e) { } return false; }
function ttOwnCache(name, ids) { var c = txCache(); if (!c) return null; try { if (ids === undefined) { var h = c.get('tto_' + name); return h ? parse(h) : null; } if (ids === null) c.remove('tto_' + name); else c.put('tto_' + name, JSON.stringify(ids), 21600); } catch (e) { } return null; }
/** 發稱號：同一稱號只發一次；已經有的延長期限；回收／到期過的重新啟用。回傳 true＝新取得 */
function ttGive(name, id, src, opt) {
  opt = opt || {}; var defs = opt.defs || ttDefs(), d = defs[id]; if (!d || d.on === false) return false;
  var now = Date.now(), at = opt.at ? ttTime(opt.at) : now, exp = opt.exp !== undefined ? opt.exp : ttExpAt(d.exp, at), sched = at > now + 60000;
  var mine = opt.rows || ttRowsOf(name), x = mine.filter(function (r) { return r.id === id; })[0], sh = sheet('pt');
  if (x && (x.st === '有效' || x.st === '預約')) {
    var ox = ttTime(x.exp), nx = ttTime(exp);
    if (ox && (!nx || nx > ox)) { sh.getRange(x.row, TC.exp + 1).setValue(exp || ''); ttLog(name, id, d.name, '延長期限', src, opt.why, opt.by); }
    return false;
  }
  var row = [name, id, d.name, new Date(at), exp || '', src, sched ? '預約' : '有效', false, cleanTxt(opt.why || '', 100), opt.by || '系統'];
  if (x) sh.getRange(x.row, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
  ttLog(name, id, d.name, sched ? '預約發放' : '取得', src, opt.why, opt.by);
  ttOwnCache(name, null); if (!sched) ttFlag(name, true);
  return !sched;
}
function ttEq(name) { var v = rows('teq'); for (var i = 0; i < v.length; i++) if (String(v[i][0]) === String(name)) return { row: i + 2, id: String(v[i][1] || ''), show: !(v[i][2] === false || String(v[i][2]).toUpperCase() === 'FALSE') }; return null; }
function ttEqSet(name, id, show) {
  var e = ttEq(name), row = [name, id, show !== false, new Date()], sh = sheet('teq');
  if (e) sh.getRange(e.row, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
}
function ttRankSync(name, defs) { // 佩戴的稱號 → 排行資料「稱號」欄（排行榜、好友、在線名單會顯示）
  try {
    var o = rankFind(name); if (!o) return;
    var e = ttEq(name), d = e && e.id && (defs || ttDefs())[e.id], ok = d && ttRowsOf(name).some(function (r) { return r.id === e.id && r.st === '有效'; });
    var t = ok && e.show ? d.name : '';
    if (o.title !== t && (ok || ttIsCatalog(o.title, defs))) { o.title = t; rankWrite(o); rankBump(); }
  } catch (e2) { }
}
function ttIsCatalog(name, defs) { defs = defs || ttDefs(); return Object.keys(defs).some(function (k) { return defs[k].name === name; }); }
function ttSweep(name, mine) { // 預約時間到就生效、到期就收回（佩戴中的一併取消）
  var now = Date.now(), sh = sheet('pt'), e = null, changed = false;
  (mine || ttRowsOf(name)).forEach(function (r) {
    if (r.st === '預約' && ttTime(r.at) <= now) { sh.getRange(r.row, TC.st + 1).setValue('有效'); r.st = '有效'; ttFlag(name, true); changed = true; }
    if (r.st === '有效' && r.exp && ttTime(r.exp) && ttTime(r.exp) <= now) {
      sh.getRange(r.row, TC.st + 1).setValue('到期'); r.st = '到期'; changed = true; ttLog(name, r.id, r.id, '到期收回', '系統');
      e = e || ttEq(name); if (e && e.id === r.id) { ttEqSet(name, '', e.show); e.id = ''; }
    }
  });
  if (changed) { ttOwnCache(name, null); ttRankSync(name); }
  return changed;
}
/** 自動解鎖：存檔上傳、試煉塔通關、打開稱號殿堂時判斷（data：存檔；可省略只看身分與試煉塔） */
function ttAuto(name, role, data) {
  var defs = ttDefs(), u = String(name), D = { name: u, role: role === 'super' ? 'super' : role === 'teacher' ? 'teacher' : 'player', tower: 0 };
  if (data) { var g = function (k) { return parse(data['zodiac_' + k + '_' + u]); }; D.words = g('cg_words') || {}; D.prog = g('cg_prog') || {}; D.cards = g('cg_cards') || []; D.ch = data['zodiac_character_' + u] || ''; D.pron = g('pron') || {}; }
  try { D.tower = twState(u).best; } catch (e) { }
  var want = Object.keys(defs).filter(function (id) { var x = defs[id]; if (x.on === false || !ttAutoCond(x.cond)) return false; if (!data && !/^(role|tower|rdn|rd3|rdd|ral|rps|rrv|rev|xwl|xws|xwc|xwq|wbj|wbk|wbl|wbd|wbt|wbc)$/.test(x.cond[0])) return false; return ttMeasure(x.cond, D) >= ttNeed(x.cond); });
  if (!want.length) return [];
  var known = ttOwnCache(u); if (known && want.every(function (id) { return known.indexOf(id) >= 0; })) return [];
  var mine = ttRowsOf(u), got = [];
  want.forEach(function (id) { if (!mine.some(function (r) { return r.id === id && (r.st === '有效' || r.st === '預約'); }) && ttGive(u, id, '自動解鎖', { defs: defs, rows: mine })) got.push(id); });
  ttOwnCache(u, ttRowsOf(u).filter(function (r) { return r.st === '有效' || r.st === '預約'; }).map(function (r) { return r.id; }));
  return got;
}
function ttSafe(u, data) { try { if (!PERMS[u.role] || data) ttAuto(u.name, u.role, data); } catch (e) { try { gmLog({ name: '系統', role: '' }, '稱號判斷失敗', u.name, String(e && e.message || e), '', ''); } catch (e2) { } } }
/* 排行榜正式結算：週榜前三名、月榜各榜第一名；第 5 次月榜冠軍得到「榮耀傳奇」 */
function ttRankId(per, cat, r) {
  if (per === 'week' && r >= 1 && r <= 3) return TT_RANK['w' + r];
  if (per === 'month' && r === 1) return TT_RANK['m_' + cat] || '';
  return '';
}
function ttRankGrant(name, per, id, by) {
  var defs = ttDefs(); if (!defs[id] || defs[id].on === false) return;
  ttGive(name, id, per === 'month' ? '月榜冠軍' : '週榜結算', { defs: defs, by: by && by.name });
  if (per === 'month') {
    var n = rows('tlog').filter(function (r) { return String(r[1]) === String(name) && String(r[5]) === '月榜冠軍' && /^(取得|延長期限)$/.test(String(r[4])); }).length;
    if (n >= 5) ttGive(name, 'r_m5', '月榜冠軍 5 次', { defs: defs });
  }
}
function ttSweepAll() { // 排程（每 10 分鐘）：到期的稱號收回，佩戴中的取消（玩家離線也會從排行榜消失）
  var v = sheet('pt').getDataRange().getValues(), now = Date.now(), names = {};
  for (var i = 1; i < v.length; i++) { var st = String(v[i][TC.st]); if ((st === '有效' && v[i][TC.exp] && ttTime(v[i][TC.exp]) <= now) || (st === '預約' && ttTime(v[i][TC.at]) <= now)) names[String(v[i][0])] = 1; }
  Object.keys(names).forEach(function (n) { ttSweep(n); });
}
function ttInfo(u) { // 玩家打開稱號殿堂／登入時的資料
  var defs = ttDefs(), mine = ttRowsOf(u.name);
  if (ttSweep(u.name, mine)) mine = ttRowsOf(u.name);
  var c = txCache(), k = 'tta_' + u.name, data = null;
  if (!(c && c.get(k))) { try { data = loadSave(u.name).data; } catch (e) { } if (c) try { c.put(k, '1', 1800); } catch (e) { } } // 存檔判斷每 30 分鐘一次（平常由存檔上傳時判斷）
  if (ttAuto(u.name, u.role, data).length) mine = ttRowsOf(u.name);
  ttFlag(u.name, false);
  var own = mine.filter(function (r) { return r.st === '有效'; }), e = ttEq(u.name), cu = ttCustom();
  var legacy = ''; try { var ro = rankFind(u.name); if (ro && ro.title && !ttIsCatalog(ro.title, defs)) legacy = ro.title; } catch (e3) { }
  return { success: true, custom: cu, own: own.map(function (r) { return { id: r.id, at: iso(r.at instanceof Date ? r.at : new Date(r.at)), exp: r.exp ? iso(r.exp instanceof Date ? r.exp : new Date(r.exp)) : '', src: r.src }; }),
    unseen: own.filter(function (r) { return !r.seen; }).map(function (r) { return r.id; }), eq: e && own.some(function (r) { return r.id === e.id; }) ? e.id : '', show: e ? e.show : true, legacy: legacy, fr: frOf(u.name) };
}

/* 星座試煉塔：獎勵 [金幣, 星鑽, 星願券, 星辰碎片]，與遊戲裡的預設值相同；GM 可在「星座試煉塔管理」覆寫 */
var TW_RW = { normal: [1000, 10, 0, 1], elite: [3000, 30, 1, 3], boss: [10000, 100, 3, 10], f50: [50000, 500, 10, 50], f100: [100000, 1000, 20, 100] };
var TW_REP = { normal: [200, 0, 0, 0], elite: [500, 0, 0, 0], boss: [1500, 0, 0, 0], f50: [3000, 0, 0, 0], f100: [5000, 0, 0, 0] };
var TW_TITLE = { 10: '星光挑戰者', 30: '元素征服者', 50: '星塔守護者', 70: '星辰支配者', 90: '神域征服者', 100: '星辰試煉之王' };
var TW_SKILLS = ['燃燒', '回血', '冰凍', '火盾', '鎖定', '狂暴', '連擊盾', '召喚', '英文封印', '魔法封印', '第二形態', '高防禦', '反傷', '復活', '死限', '縮時', '中毒', '暗盤', '屬性盾', '回復盾', '噬能', '第三形態'];
function twRwKey(n) { return n === 50 ? 'f50' : n === 100 ? 'f100' : n % 10 === 0 ? 'boss' : n % 5 === 0 ? 'elite' : 'normal'; }
function twArr(a) { return Array.isArray(a) && a.length === 4 && a.every(function (x) { return +x >= 0 && +x <= 10000000; }) ? a.map(function (x) { return Math.round(+x); }) : null; }
function twFloorCfg(n) {
  var t = cfgPub().tower || {}, o = (t.floors || {})[n] || {}, k = twRwKey(n);
  return { off: o.off === true, rw: twArr(o.rw) || twArr((t.rw || {})[k]) || TW_RW[k], rep: twArr(o.rep) || twArr((t.rep || {})[k]) || TW_REP[k],
    title: o.title ? cleanTxt(o.title, 12) : TW_TITLE[n] || '', card: +o.card > 0 ? Math.round(+o.card) : 0 };
}
function twState(name) { // 依時間順序重算：首通／舊紀錄只會往上；GM設定直接指定。首通過的樓層永遠算已領
  var best = 0, got = {}, n = 0;
  rows('tw').forEach(function (r) {
    if (String(r[0]) !== String(name)) return; n++;
    var fl = Math.max(0, Math.min(100, +r[1] || 0)), src = String(r[3]);
    if (src === 'GM設定') best = fl; else best = Math.max(best, fl);
    if (src === '首通') got[fl] = 1;
  });
  return { best: best, got: got, rows: n };
}
function twTitlesOf(best) { var t = cfgPub().tower || {}, out = []; for (var n = 10; n <= best; n++) { var o = (t.floors || {})[n] || {}, v = o.title ? cleanTxt(o.title, 12) : TW_TITLE[n]; if (v) out.push(v); } return out; }
function cleanTower(t) {
  t = t || {}; var out = {}, fl = {};
  ['rw', 'rep'].forEach(function (k) { var o = {}; ['normal', 'elite', 'boss', 'f50', 'f100'].forEach(function (r) { var v = twArr((t[k] || {})[r]); if (v) o[r] = v; }); if (Object.keys(o).length) out[k] = o; });
  Object.keys(t.floors || {}).forEach(function (n) {
    if (!/^\d{1,3}$/.test(n) || +n < 1 || +n > 100) return; var o = t.floors[n] || {}, d = {};
    if (o.off === true) d.off = true;
    ['hp', 'atk'].forEach(function (f) { if (+o[f] >= 10 && +o[f] <= 1000) d[f] = Math.round(+o[f]); });
    if (+o.def > 0 && +o.def <= 80) d.def = Math.round(+o.def);
    ['min', 'rec'].forEach(function (f) { if (+o[f] >= 1 && +o[f] <= 99999999) d[f] = Math.round(+o[f]); });
    if (+o.waves >= 1 && +o.waves <= 12) d.waves = Math.round(+o.waves);
    if (Array.isArray(o.skills)) d.skills = o.skills.filter(function (k) { return TW_SKILLS.indexOf(k) >= 0; }).slice(0, 8);
    ['rw', 'rep'].forEach(function (f) { var v = twArr(o[f]); if (v) d[f] = v; });
    if (o.title) d.title = cleanTxt(o.title, 12);
    if (+o.card > 0 && +o.card < 100000) d.card = Math.round(+o.card);
    if (Object.keys(d).length) fl[n] = d;
  });
  if (Object.keys(fl).length) out.floors = fl;
  return out;
}
function cleanCfg(c) {
  c = c || {}; var out = { cards: {}, added: [], items: {}, summon: {} }, seen = {};
  Object.keys(c.cards || {}).forEach(function (id) { if (!/^\d{1,4}$/.test(id)) return; var d = cleanCard(c.cards[id]); if (Object.keys(d).length) out.cards[id] = d; });
  (c.added || []).slice(0, 300).forEach(function (a) {
    var id = Math.round(+a.id), from = Math.round(+a.from);
    if (!(id > 1000 && id < 100000) || seen[id] || !(from > 0)) return; seen[id] = 1;
    var d = cleanCard(a); d.id = id; d.from = from;
    if (!d.zh) throw new Error('新增的卡牌 #' + id + ' 需要名稱');
    out.added.push(d);
  });
  Object.keys(c.items || {}).forEach(function (k) {
    if (!/^[a-z0-9_]{1,30}$/.test(k)) return; var o = c.items[k] || {}, d = {};
    ['zh', 'en'].forEach(function (f) { if (o[f]) d[f] = cleanTxt(o[f], 40); });
    ['desc', 'sen'].forEach(function (f) { if (o[f]) d[f] = cleanTxt(o[f], 300); });
    if (RARS.indexOf(o.rar) >= 0) d.rar = o.rar;
    if (o.w !== undefined && o.w !== '' && o.w !== null && +o.w >= 0 && +o.w <= 10000) d.w = Math.round(+o.w);
    if (Object.keys(d).length) out.items[k] = d;
  });
  var s = c.summon || {};
  if (s.rate) {
    var r = {}, sum = 0;
    RARS.forEach(function (k) { var v = +s.rate[k]; if (!(v >= 0 && v <= 1)) throw new Error('召喚機率要在 0～100% 之間'); r[k] = Math.round(v * 10000) / 10000; sum += r[k]; });
    if (Math.abs(sum - 1) > 0.0005) throw new Error('四種稀有度的召喚機率加起來要等於 100%（目前 ' + Math.round(sum * 10000) / 100 + '%）');
    out.summon.rate = r;
  }
  if (s.ratio) { var q = {}; RARS.forEach(function (k) { var v = +s.ratio[k]; if (!(v >= 0 && v <= 0.9)) throw new Error('抽到道具的比例要在 0～90% 之間'); q[k] = Math.round(v * 1000) / 1000; }); out.summon.ratio = q; }
  if (+s.pity >= 10 && +s.pity <= 300) out.summon.pity = Math.round(+s.pity);
  if (+s.gem >= 1 && +s.gem <= 10000) out.summon.gem = Math.round(+s.gem);
  if (typeof s.ev === 'boolean') out.summon.ev = s.ev;
  out.images = cleanImages(c.images); out.layout = cleanLayout(c.layout);
  out.words = cleanWords(c.words); out.quiz = cleanQuiz(c.quiz);
  out.battle = cleanBattle(c.battle); out.stages = cleanStages(c.stages); out.monsters = cleanMonsters(c.monsters); out.tower = cleanTower(c.tower); out.matst = cleanMatst(c.matst);
  return out;
}
function cfgFlat(c) {
  var o = {}; c = c || {};
  ['cards', 'items'].forEach(function (sec) { Object.keys(c[sec] || {}).forEach(function (id) { Object.keys(c[sec][id]).forEach(function (f) { o[sec + '.' + id + '.' + f] = c[sec][id][f]; }); }); });
  (c.added || []).forEach(function (a) { Object.keys(a).forEach(function (f) { if (f !== 'id') o['added.' + a.id + '.' + f] = a[f]; }); });
  var s = c.summon || {};
  Object.keys(s).forEach(function (k) { if (s[k] && typeof s[k] === 'object') Object.keys(s[k]).forEach(function (r) { o['summon.' + k + '.' + r] = s[k][r]; }); else o['summon.' + k] = s[k]; });
  ['battle', 'stages', 'monsters', 'tower', 'matst', 'words', 'quiz', 'images', 'layout'].forEach(function (sec) { if (c[sec]) flatAny(sec, c[sec], o, 0); });
  return o;
}
function cfgDiff(a, b) {
  var fa = cfgFlat(a), fb = cfgFlat(b), be = {}, af = {}, n = 0;
  Object.keys(fa).concat(Object.keys(fb)).forEach(function (k) {
    if (k in be) return;
    if (JSON.stringify(fa[k]) !== JSON.stringify(fb[k])) { be[k] = fa[k] === undefined ? '（原本設定）' : fa[k]; af[k] = fb[k] === undefined ? '（原本設定）' : fb[k]; n++; }
  });
  return { before: be, after: af, n: n };
}

/* ================= 遊戲設定：關卡、怪物、戰鬥（第 5 階段） ================= */
var FOREST_SKILLS = ['燃燒', '回血', '冰凍', '火盾', '鎖定', '狂暴', '連擊盾', '召喚', '英文封印', '魔法封印', '第二形態'];
function numIn(v, lo, hi) { v = +v; return v === v && v >= lo && v <= hi; }
function numArr(v, n, lo, hi) { return Array.isArray(v) && v.length === n && v.every(function (x) { return numIn(x, lo, hi); }) ? v.map(Number) : null; }
function cleanBattle(b) {
  b = b || {}; var out = {}, o = b.orb || {}, q = b.wq || {}, oo = {}, qq = {};
  [['combo', 0, 2], ['advUp', 1, 5], ['advDown', .1, 1], ['foeHp', 1, 100000], ['bossHp', 0, 1000000], ['coin', 0, 1000]].forEach(function (x) { if (o[x[0]] !== undefined && numIn(o[x[0]], x[1], x[2])) oo[x[0]] = +o[x[0]]; });
  [['mobHp', 100000, 10000], ['mobAtk', 10000, 1000], ['foeAtk', 100000, 10000]].forEach(function (x) { if (o[x[0]] && Array.isArray(o[x[0]]) && o[x[0]].length === 2 && numIn(o[x[0]][0], 0, x[1]) && numIn(o[x[0]][1], 0, x[2])) oo[x[0]] = o[x[0]].map(Number); });
  if (Array.isArray(o.ranks) && o.ranks.length === 6 && o.ranks.every(function (r) { return numArr(r, 2, .1, 100); })) oo.ranks = o.ranks.map(function (r) { return r.map(Number); });
  if (Array.isArray(o.drops) && o.drops.length === 4 && o.drops.every(function (r) { return numArr(r, 9, 0, 100); })) oo.drops = o.drops.map(function (r) { return r.map(Number); });
  if (numArr(q.rankW, 5, .1, 50)) qq.rankW = q.rankW.map(Number);
  if (numArr(q.rankCd, 5, 2000, 60000)) qq.rankCd = q.rankCd.map(Number);
  if (numArr(q.rankHit, 5, .005, 1)) qq.rankHit = q.rankHit.map(Number);
  if (Array.isArray(q.power) && q.power.length === 2 && numIn(q.power[0], 1, 100000) && numIn(q.power[1], 0, 10000)) qq.power = q.power.map(Number);
  if (Array.isArray(q.atk) && q.atk.length === 2 && numIn(q.atk[0], 0, 100000) && numIn(q.atk[1], 0, 10000)) qq.atk = q.atk.map(Number);
  if (q.comboStep !== undefined && numIn(q.comboStep, 0, 1)) qq.comboStep = +q.comboStep;
  if (q.comboMax !== undefined && numIn(q.comboMax, 1, 10)) qq.comboMax = +q.comboMax;
  if (Object.keys(oo).length) out.orb = oo; if (Object.keys(qq).length) out.wq = qq;
  return out;
}
function cleanStages(s) {
  s = s || {}; var out = {}, f = {};
  Object.keys(s.forest || {}).forEach(function (i) {
    if (!/^\d{1,2}$/.test(i)) return; var o = s.forest[i] || {}, d = {};
    if (o.name) d.name = cleanTxt(o.name, 20);
    if (numIn(o.lv, 1, 200)) d.lv = Math.round(+o.lv); if (numIn(o.lvMax, 1, 200)) d.lvMax = Math.round(+o.lvMax);
    if (Array.isArray(o.reward) && /^[a-z0-9_]{1,30}$/.test(String(o.reward[0])) && numIn(o.reward[1], 1, 99)) d.reward = [String(o.reward[0]), Math.round(+o.reward[1])];
    if (numIn(o.floors, 3, 10)) d.floors = Math.round(+o.floors);
    if (Array.isArray(o.mobs)) d.mobs = o.mobs.slice(0, 6).map(function (n) { return cleanTxt(n, 20); }).filter(String);
    if (o.boss) d.boss = cleanTxt(o.boss, 20);
    if (EL_KEYS.indexOf(o.el) >= 0) d.el = o.el;
    if (Array.isArray(o.skills)) d.skills = o.skills.filter(function (k) { return FOREST_SKILLS.indexOf(k) >= 0; });
    if (Object.keys(d).length) f[i] = d;
  });
  if (Object.keys(f).length) out.forest = f;
  var is = {}; Object.keys(s.isles || {}).forEach(function (k) {
    if (!/^[a-z]{2,15}$/.test(k)) return; var o = s.isles[k] || {}, d = {};
    if (o.area) d.area = cleanTxt(o.area, 20); if (EL_KEYS.indexOf(o.el) >= 0) d.el = o.el;
    if (Object.keys(d).length) is[k] = d;
  });
  if (Object.keys(is).length) out.isles = is;
  if (Array.isArray(s.isleLv) && s.isleLv.length === 2 && numIn(s.isleLv[0], 1, 200) && numIn(s.isleLv[1], 0, 50)) out.isleLv = s.isleLv.map(Number);
  var ch = {}; Object.keys(s.wqCh || {}).forEach(function (i) { if (/^\d$/.test(i) && s.wqCh[i] && s.wqCh[i].name) ch[i] = { name: cleanTxt(s.wqCh[i].name, 20) }; });
  if (Object.keys(ch).length) out.wqCh = ch;
  return out;
}
function cleanMonsters(m) {
  m = m || {}; var out = {}, rn = {}, ar = {};
  Object.keys(m.rename || {}).slice(0, 300).forEach(function (n) { var v = cleanTxt(m.rename[n], 20).trim(); if (v && n.length <= 20) rn[cleanTxt(n, 20)] = v; });
  Object.keys(m.art || {}).slice(0, 300).forEach(function (n) { var v = String(m.art[n] || ''); if (/^[a-z0-9-]{2,40}$/.test(v) && n.length <= 20) ar[cleanTxt(n, 20)] = v; });
  if (Object.keys(rn).length) out.rename = rn; if (Object.keys(ar).length) out.art = ar;
  return out;
}
function flatAny(pre, v, o, d) { if (v && typeof v === 'object' && !Array.isArray(v) && d < 4) Object.keys(v).forEach(function (k) { flatAny(pre + '.' + k, v[k], o, d + 1); }); else o[pre] = v; }

/* ================= 遊戲設定：教材、題庫（第 6 階段） ================= */
var Q_TYPES = ['e2z', 'z2e', 'listen', 'spell', 'shoot', 'phantom', 'pairs', 'fix', 'cloze', 'order'];
function cleanMeans(s) {
  if (!Array.isArray(s)) return null;
  var o = s.slice(0, 6).filter(function (x) { return Array.isArray(x) && /^[a-z\/]{1,12}$/.test(String(x[0])) && cleanTxt(x[1], 40).trim(); }).map(function (x) { return [String(x[0]), cleanTxt(x[1], 40).trim()]; });
  return o.length ? o : null;
}
function cleanWord(o, isNew) {
  o = o || {}; var d = {};
  if (o.en) d.en = cleanTxt(o.en, 40).trim(); if (o.ans) d.ans = cleanTxt(o.ans, 40).trim();
  if (typeof o.spell === 'boolean') d.spell = o.spell; if (o.off === true) d.off = true;
  var s = cleanMeans(o.s); if (s) d.s = s;
  if (isNew) { d.id = String(o.id); d.lv = o.lv === 'junior' ? 'junior' : 'elem'; if (o.off === false) delete d.off; }
  return d;
}
function cleanWords(w) {
  w = w || {}; var out = {}, ed = {}, st = {}, se = {}, vb = {};
  Object.keys(w.edit || {}).slice(0, 3000).forEach(function (id) { if (!/^[ejc]\d{1,5}$/.test(id)) return; var d = cleanWord(w.edit[id]); if (Object.keys(d).length) ed[id] = d; });
  var add = (Array.isArray(w.add) ? w.add : []).filter(function (a) { return a && /^c\d{1,5}$/.test(String(a.id)) && cleanTxt(a.en, 40).trim(); }).slice(0, 2000).map(function (a) { return cleanWord(a, true); });
  Object.keys(w.stages || {}).forEach(function (n) {
    if (!/^\d{1,3}$/.test(n) || !Array.isArray(w.stages[n])) return;
    var L = w.stages[n].map(String).filter(function (id, i, a) { return /^[ejc]\d{1,5}$/.test(id) && a.indexOf(id) === i; }).slice(0, 40);
    if (L.length >= 4) st[n] = L;
  });
  Object.keys(w.sent || {}).slice(0, 3000).forEach(function (id) {
    if (!/^[ejc]\d{1,5}$/.test(id)) return; var v = w.sent[id];
    if (v === null) se[id] = null; else if (Array.isArray(v) && /\[[^\]]+\]/.test(String(v[0]))) se[id] = [cleanTxt(v[0], 160).trim(), cleanTxt(v[1], 80).trim()];
  });
  Object.keys(w.verbs || {}).slice(0, 400).forEach(function (b) {
    var o = w.verbs[b] || {}, d = {}; if (!/^[a-z\/]{1,30}$/.test(b)) return;
    if (/^[a-z\/]{1,30}$/.test(o.past)) d.past = o.past; if (/^[a-z\/]{1,30}$/.test(o.pp)) d.pp = o.pp;
    if (Object.keys(d).length) vb[b] = d;
  });
  if (Object.keys(ed).length) out.edit = ed; if (add.length) out.add = add; if (Object.keys(st).length) out.stages = st;
  if (Object.keys(se).length) out.sent = se; if (Object.keys(vb).length) out.verbs = vb;
  return out;
}
function cleanQuiz(q) {
  q = q || {}; var out = {}, ok = function (t) { return Q_TYPES.indexOf(t) >= 0; };
  if (Array.isArray(q.mix)) { var m = q.mix.filter(ok).slice(0, 20); if (m.length) out.mix = m; }
  var mu = {}; Object.keys(q.mult || {}).forEach(function (k) { if (ok(k) && numIn(q.mult[k], .5, 5)) mu[k] = +q.mult[k]; }); if (Object.keys(mu).length) out.mult = mu;
  if (Array.isArray(q.waves) && q.waves.length === 4 && q.waves.every(function (w) { return Array.isArray(w) && w.length >= 1 && w.length <= 3 && w.every(ok); })) out.waves = q.waves.map(function (w) { return w.slice(); });
  if (Array.isArray(q.counts) && q.counts.length === 5 && q.counts.every(function (n) { return numIn(n, 2, 20); })) out.counts = q.counts.map(function (n) { return Math.round(+n); });
  return out;
}
/* 遊戲設定每一部分由誰負責：沒有那個權限的人送來的修改會被忽略，沿用目前的版本 */
var SEC_PERM = { cards: 'content', added: 'content', items: 'content', summon: 'content', battle: 'content', stages: 'content', monsters: 'content', tower: 'content', matst: 'content', words: 'study', quiz: 'study', images: 'images', layout: 'layout' };
var CFG_PERMS = ['content', 'study', 'images', 'layout'];
function studyOnly(u) { var h = PERMS[u.role] || []; return Object.keys(SEC_PERM).some(function (k) { return h.indexOf(SEC_PERM[k]) < 0; }); }
function mergeStudy(base, mine, u) {
  var o = JSON.parse(JSON.stringify(base || {})), h = PERMS[u.role] || [];
  Object.keys(SEC_PERM).forEach(function (k) { if (h.indexOf(SEC_PERM[k]) < 0) return; if (mine && mine[k] !== undefined) o[k] = mine[k]; else delete o[k]; });
  return o;
}
function prnSum(o) { // 發音練習摘要（教師後台用）：練過幾個字、辨識成功幾個、需要加強的字、最近 14 天練習次數；不含任何聲音
  o = o && typeof o === 'object' ? o : {}; var W = o.w && typeof o.w === 'object' ? o.w : {}, D = o.days && typeof o.days === 'object' ? o.days : {}, ks = Object.keys(W).filter(function (k) { return k.indexOf('s:') !== 0; });
  var weak = ks.filter(function (k) { var r = W[k] || {}; return (r.sr || (r.b && r.b !== 60)) && (+r.b || 0) < 95; }).sort(function (a, b) { return (+W[a].b || 0) - (+W[b].b || 0); });
  var ds = Object.keys(D).sort().slice(-14), last = '';
  ks.forEach(function (k) { var d = String(W[k].d || ''); if (d > last) last = d; });
  if (!ks.length && !ds.length) return null;
  return { n: ks.length, sent: Object.keys(W).length - ks.length, ok: ks.filter(function (k) { return (+W[k].b || 0) >= 95; }).length, weak: weak.slice(0, 20), wn: weak.length, last: last,
    days: ds.map(function (d) { return { d: d, n: +(D[d] || {}).n || 0, u: Array.isArray((D[d] || {}).ids) ? D[d].ids.length : 0 }; }) };
}
function learnOf(name) { // 一位玩家的學習紀錄（單字熟練度、單字冒險星數）
  var sv = loadSave(name), d = sv.data || {}, p = parse(d['zodiac_cg_prog_' + name]) || {};
  return { name: name, at: sv.at, words: parse(d['zodiac_cg_words_' + name]) || {}, wq: p.wq || null, pron: parse(d['zodiac_pron_' + name]) || null };
}

/* ================= 遊戲設定：圖片、版面（第 7 階段） ================= */
var IMG_FOLDER = '圖片', IMG_MIME = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
function cleanImages(c) {
  c = c || {}; var out = {}, rep = {};
  Object.keys(c.replace || {}).slice(0, 2000).forEach(function (k) {
    var v = String(c.replace[k] || '');
    if (/^assets\/[^\s"'()<>\\]{1,200}$/.test(k) && k.indexOf('..') < 0 && /^https:\/\/[^\s"'()<>\\]{1,500}$/.test(v)) rep[k] = v;
  });
  if (Object.keys(rep).length) out.replace = rep;
  return out;
}
function cleanLayout(c) {
  c = c || {}; var out = {}, h = {};
  Object.keys(c.home || {}).slice(0, 150).forEach(function (k) {
    var o = c.home[k] || {}, d = {}; if (!/^[a-z0-9]{1,20}$/.test(k)) return;
    ['x', 'y'].forEach(function (f) { if (numIn(o[f], -2000, 4000)) d[f] = Math.round(+o[f]); });
    ['w', 'h'].forEach(function (f) { if (numIn(o[f], 0, 4000)) d[f] = Math.round(+o[f]); });
    if (d.x === undefined || d.y === undefined || d.w === undefined || d.h === undefined) return;
    d.hidden = o.hidden === true;
    if (numIn(o.fs, 8, 120)) d.fs = Math.round(+o.fs);
    if (o.txt !== undefined && o.txt !== null) d.txt = cleanTxt(o.txt, 60);
    h[k] = d;
  });
  if (Object.keys(h).length) out.home = h;
  return out;
}
function imgFolder() { return subFolder(cfgFolder(), IMG_FOLDER); }
function imgUrl(id) { return 'https://lh3.googleusercontent.com/d/' + id; }
function imgInfo(f) { return { id: f.getId(), name: f.getName(), url: imgUrl(f.getId()), size: f.getSize(), at: iso(f.getDateCreated()), by: f.getDescription ? String(f.getDescription() || '') : '' }; }
function inImgFolder(f) { var ps = f.getParents(), id = imgFolder().getId(); while (ps.hasNext()) if (ps.next().getId() === id) return true; return false; }
function imgUsedIn(id) { // 這張圖有沒有被正式版或草稿用到
  var where = [];
  [['正式版', cfgPub()], ['草稿', cfgRead('草稿.json')]].forEach(function (x) { if (x[1] && JSON.stringify(x[1]).indexOf(id) >= 0) where.push(x[0]); });
  if (rows('rart').some(function (r) { return String(r[3]) !== '已刪除' && String(r[4]).indexOf(id) >= 0; })) where.push('閱讀文章封面');
  return where;
}

/* ================= GM 聯絡中心（客服回報單） ================= */
// 玩家在首頁「聯絡 GM」送出回報單；GM 在管理中心「客服回報」回覆、改狀態、標記重要。
// 雲端沒辦法主動推送：玩家每 1 分鐘 syncCheck 帶回「未讀回覆數」，GM 帶回「待處理數」（有快取）。
// 權限：玩家只能讀寫自己的回報單（後端用登入憑證確認帳號）；GM 功能要有 'support' 權限（後端檢查，不看角色名稱）。
var TK_CATS = { game: '🎮 遊戲異常', card: '🃏 卡片問題', cur: '💎 貨幣問題', reward: '🎁 獎勵問題', learn: '📚 學習問題', account: '👤 帳號問題', report: '🛡️ 玩家檢舉', idea: '💡 遊戲建議', other: '✉️ 其他問題' };
var TK_ST = ['待處理', '處理中', '已回覆', '已完成'];
var TK_OPEN_MAX = 5;          // 一位玩家同時最多幾張還沒完成的回報單
var TK_DAY_MAX = 10;          // 一位玩家一天最多送出幾張
var TK_IMG_MAX = 1500000;     // 附加截圖最大位元組（玩家端會先壓縮）
var TK_FOLDER = '客服附件';   // 截圖放在試算表所在資料夾裡的這個子資料夾（不公開分享）
var TK_CACHE_SEC = 120;
function tkBool(x) { return x === true || String(x).toUpperCase() === 'TRUE'; }
function tkObj(r, row) {
  return { row: row, id: String(r[0]), at: dmTime(r[1]), up: dmTime(r[2]) || dmTime(r[1]), name: String(r[3]), cn: String(r[4] || ''), cat: TK_CATS[r[5]] ? String(r[5]) : 'other', title: String(r[6] || ''),
    st: TK_ST.indexOf(String(r[7])) >= 0 ? String(r[7]) : '待處理', gm: String(r[8] || ''), star: tkBool(r[9]), pu: +r[10] || 0, gu: +r[11] || 0, img: String(r[12] || ''), result: String(r[13] || ''), cls: String(r[14] || '') };
}
function tkRows() { var v = mktHeadFix('tk').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push(tkObj(v[i], i + 1)); return out; }
function tkFind(id) { return tkRows().filter(function (x) { return x.id === String(id || ''); })[0] || null; }
function tkPut(x) { sheet('tk').getRange(x.row, 1, 1, HEAD.tk.length).setValues([[x.id, new Date(x.at), new Date(x.up), x.name, safe(x.cn), x.cat, safe(x.title), x.st, x.gm, !!x.star, x.pu, x.gu, x.img, safe(x.result), x.cls]]); }
function tkMsgs(ids) { // ids：只讀這些回報單的訊息（物件）；不給就全部
  var v = mktHeadFix('tkm').getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) { var r = v[i]; if (r[0] === '' || (ids && !ids[String(r[1])])) continue;
    out.push({ id: String(r[0]), tk: String(r[1]), at: dmTime(r[2]), from: String(r[3]), role: String(r[4] || 'player'), text: String(r[5] || ''), img: String(r[6] || ''), disp: String(r[7] || '') }); }
  return out;
}
function tkMsgAdd(tkId, from, role, text, img, disp) { var m = [uid(), tkId, new Date(), from, role, safe(text), img || '', safe(disp || '')]; sheet('tkm').appendRow(m); }
function tkDrop() { var c = txCache(); if (c) try { c.remove('tk_cnt'); } catch (e) { } }
function tkCounts() { // { u: 帳號 → 未讀回覆數, open: GM 待處理數 }（快取 2 分鐘，寫入時清掉）
  var c = txCache(), hit = c && c.get('tk_cnt'); if (hit) { var o = parse(hit); if (o) return o; }
  var out = { u: {}, open: 0 };
  out.on = {}; tkRows().forEach(function (x) { if (x.pu) out.u[x.name] = (out.u[x.name] || 0) + x.pu; if (x.st === '待處理' || (x.gu && x.st !== '已完成')) { out.open++; out.on[x.name] = (out.on[x.name] || 0) + 1; } });
  if (c) try { c.put('tk_cnt', JSON.stringify(out), TK_CACHE_SEC); } catch (e) { }
  return out;
}
function tkBadge(u) {
  var have = PERMS[u.role];
  if (have) { // 教師只算自己班上學生的待處理回報
    if (have.indexOf('support') < 0) return null;
    var t = tkCounts(), S = u.role === 'super' ? null : scopeCtx(u);
    return { gm: S ? Object.keys(t.on || {}).filter(S.has).reduce(function (a, n) { return a + t.on[n]; }, 0) : t.open };
  }
  return { n: tkCounts().u[u.name] || 0 };
}
function tkImgSave(src, name) { // 玩家附加的截圖：存到雲端硬碟（不公開），回傳檔案 id
  if (!src) return '';
  var m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/.exec(String(src));
  if (!m) throw new Error('截圖格式不支援，請用 JPG 或 PNG');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > TK_IMG_MAX) throw new Error('截圖太大了，請換一張小一點的圖片');
  var f = subFolder(homeFolder(), TK_FOLDER).createFile(Utilities.newBlob(bytes, 'image/' + m[1], name + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1])));
  return f.getId();
}
function tkImgData(id) { var b = DriveApp.getFileById(id).getBlob(); return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()); }
function tkCleanText(x, n, min, what) { var t = cleanTxt(x, n).trim(); if (t.length < min) throw new Error(what); return t; }
function tkMe(b) { var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號請到「GM 管理中心 → 客服回報」處理回報'); return u; }
function tkMsgPub(m, gmView) { return { id: m.id, at: m.at, role: m.role, who: m.role === 'player' ? (gmView ? m.disp || m.from : '我') : m.role === 'gm' ? 'GM・' + (m.disp || '星辰管理者') : '系統通知', text: m.text, img: !!m.img }; }
function tkPub(x, msgs, gmView) {
  var o = { id: x.id, at: x.at, up: x.up, cat: x.cat, catName: TK_CATS[x.cat], title: x.title, st: x.st, unread: gmView ? x.gu : x.pu, result: x.result };
  if (gmView) { o.name = x.name; o.cn = x.cn; o.cls = x.cls; o.gm = x.gm; o.star = x.star; o.pu = x.pu; }
  if (msgs) o.msgs = msgs.filter(function (m) { return m.tk === x.id; }).sort(function (a, b) { return a.at - b.at; }).map(function (m) { return tkMsgPub(m, gmView); });
  return o;
}
function tkOwn(u, id) { var x = tkFind(id); if (!x || x.name !== u.name) throw new Error('找不到這張回報單'); return x; }

/* ----- 玩家 ----- */
function tkNew(b) {
  var u = tkMe(b);
  if (!TK_CATS[b.cat]) throw new Error('請選擇問題類型');
  var title = tkCleanText(b.title, 40, 2, '請填寫問題標題（至少 2 個字）'), text = tkCleanText(b.text, 1000, 5, '請描述遇到的問題（至少 5 個字）');
  return withLock(function () {
    var mine = tkRows().filter(function (x) { return x.name === u.name; }), today = ymd(new Date());
    if (mine.filter(function (x) { return x.st !== '已完成'; }).length >= TK_OPEN_MAX) throw new Error('你還有 ' + TK_OPEN_MAX + ' 張回報還沒處理完，請先等 GM 回覆，或在「我的回報」補充說明');
    if (mine.filter(function (x) { return ymd(new Date(x.at)) === today; }).length >= TK_DAY_MAX) throw new Error('今天已經送出 ' + TK_DAY_MAX + ' 張回報了，明天再來吧');
    var now = new Date(), day = Utilities.formatDate(now, 'Asia/Taipei', 'yyMMdd'), n = tkRows().filter(function (x) { return x.id.indexOf('GM' + day) === 0; }).length + 1;
    var id = 'GM' + day + '-' + ('00' + n).slice(-3), img = tkImgSave(b.img, id);
    var cn = String(sheet('user').getRange(u.row, 8).getValue() || ''), cls = ''; try { cls = socClass(u.name) || ''; } catch (e) { }
    sheet('tk').appendRow([id, now, now, u.name, safe(cn), b.cat, safe(title), '待處理', '', false, 0, 1, img, '', cls]);
    tkMsgAdd(id, u.name, 'player', text, img, cn);
    tkDrop();
    return { success: true, id: id };
  });
}
function tkMine(b) {
  var u = tkMe(b), list = tkRows().filter(function (x) { return x.name === u.name; }), ids = {};
  list.forEach(function (x) { ids[x.id] = 1; });
  var msgs = list.length ? tkMsgs(ids) : [];
  return { success: true, list: list.sort(function (a, c) { return c.up - a.up; }).map(function (x) { return tkPub(x, msgs, false); }), cats: TK_CATS, gms: gmOnline() };
}
function tkReply(b) {
  var u = tkMe(b), text = tkCleanText(b.text, 1000, 1, '請輸入要補充的內容');
  return withLock(function () {
    var x = tkOwn(u, b.id), img = tkImgSave(b.img, x.id + '-' + uid());
    tkMsgAdd(x.id, u.name, 'player', text, img, x.cn);
    x.gu++; x.up = Date.now(); if (x.st === '已回覆' || x.st === '已完成') x.st = '待處理';
    tkPut(x); tkDrop();
    return { success: true };
  });
}
function tkRead(b) {
  var u = tkMe(b);
  return withLock(function () { var x = tkOwn(u, b.id); if (x.pu) { x.pu = 0; tkPut(x); tkDrop(); } return { success: true }; });
}
function tkImg(b) { // 看截圖：回報單的主人或有客服權限的 GM
  var u = auth(b), m = tkMsgs().filter(function (y) { return y.id === String(b.mid || ''); })[0];
  if (!m || !m.img) throw new Error('找不到這張截圖');
  var x = tkFind(m.tk), have = PERMS[u.role];
  if (!x || (x.name !== u.name && !(have && have.indexOf('support') >= 0))) throw new Error('你不能查看這張截圖');
  if (x.name !== u.name) { var S = scopeCtx(u); if (S && !S.has(x.name)) throw new Error('你不能查看這張截圖'); }
  return { success: true, src: tkImgData(m.img) };
}

/* ----- GM 管理中心 ----- */
function adminTk(b) {
  var S = scopeCtx(gm(b, 'support'));
  var list = tkRows().filter(function (x) { return !S || S.has(x.name); }), cnt = {}; TK_ST.forEach(function (s) { cnt[s] = 0; });
  list.forEach(function (x) { cnt[x.st]++; });
  return { success: true, list: list.sort(function (a, c) { return c.up - a.up; }).map(function (x) { return tkPub(x, null, true); }), counts: cnt, cats: TK_CATS, sts: TK_ST };
}
function adminTkGet(b) {
  var u = gm(b, 'support'), x = tkFind(b.id); if (!x) throw new Error('找不到這張回報單'); needIn(scopeCtx(u), x.name);
  if (x.gu) withLock(function () { var y = tkFind(b.id); y.gu = 0; tkPut(y); tkDrop(); x.gu = 0; });
  var ids = {}; ids[x.id] = 1;
  var logs = rows('log').filter(function (r) { return String(r[4]) === x.name; }).slice(-15).reverse().map(function (r) { return { at: iso(r[0]), by: String(r[1]), act: String(r[3]), reason: String(r[5] || '') }; });
  var w = null; try { w = getWallet(x.name); } catch (e) { }
  return { success: true, ticket: tkPub(x, tkMsgs(ids), true), logs: logs, wallet: w ? w.wallet : null, me: u.name };
}
function adminTkReply(b) {
  var u = gm(b, 'support'), text = tkCleanText(b.text, 1000, 1, '請輸入回覆內容'), st = ['處理中', '已回覆', '已完成'].indexOf(b.st) >= 0 ? b.st : '已回覆';
  return withLock(function () {
    var x = tkFind(b.id); if (!x) throw new Error('找不到這張回報單'); needIn(scopeCtx(u), x.name);
    var before = { 狀態: x.st, 負責GM: x.gm };
    tkMsgAdd(x.id, u.name, 'gm', text, '', gmStOf(gmStAll(), u.name).disp);
    x.pu++; x.gu = 0; x.st = st; x.up = Date.now(); if (!x.gm) x.gm = u.name;
    if (st === '已完成' && b.result) x.result = cleanTxt(b.result, 300).trim();
    tkPut(x); tkDrop();
    gmLog(u, '回覆客服回報', x.name, x.id + '・' + x.title, before, { 狀態: x.st, 回覆: text.slice(0, 300) });
    return { success: true };
  });
}
function adminTkSet(b) { // 改狀態、標記重要、處理結果、負責 GM；改成「已完成」會通知玩家
  var u = gm(b, 'support');
  return withLock(function () {
    var x = tkFind(b.id); if (!x) throw new Error('找不到這張回報單'); needIn(scopeCtx(u), x.name);
    var before = { 狀態: x.st, 重要: x.star, 處理結果: x.result, 負責GM: x.gm };
    if (b.star !== undefined) x.star = !!b.star;
    if (b.result !== undefined) x.result = cleanTxt(b.result, 300).trim();
    if (b.assign !== undefined) x.gm = b.assign === 'me' ? u.name : '';
    if (b.st !== undefined && TK_ST.indexOf(b.st) >= 0 && b.st !== x.st) {
      x.st = b.st;
      if (x.st === '已完成') { tkMsgAdd(x.id, u.name, 'sys', '✅ 這個問題已經處理完成' + (x.result ? '：' + x.result : '') + '。如果還有問題，可以直接在這裡補充，GM 會再幫你看看。', '', ''); x.pu++; }
      if (!x.gm) x.gm = u.name;
    }
    x.up = Date.now(); tkPut(x); tkDrop();
    gmLog(u, '更新客服回報', x.name, x.id + '・' + x.title + (b.reason ? '（' + cleanTxt(b.reason, 100) + '）' : ''), before, { 狀態: x.st, 重要: x.star, 處理結果: x.result, 負責GM: x.gm });
    return { success: true };
  });
}
ACTIONS.tkNew = tkNew; ACTIONS.tkMine = tkMine; ACTIONS.tkReply = tkReply; ACTIONS.tkRead = tkRead; ACTIONS.tkImg = tkImg;
ACTIONS.adminTk = adminTk; ACTIONS.adminTkGet = adminTkGet; ACTIONS.adminTkReply = adminTkReply; ACTIONS.adminTkSet = adminTkSet;

/* ================= 星辰素材關卡（屬性素材採集＋元素族試煉） =================
   通關後遊戲送 matClear：雲端確認關卡今天有開放（台灣時間）、今天的挑戰次數、是否首通，掉落數量由雲端決定；
   素材由遊戲依回傳結果放進背包（和召喚一樣），首通的金幣、星鑽直接加進雲端錢包。設定和 cardgame.js 的 MS_DIFF 等相同，GM 可在「星辰素材關卡管理」覆寫（cfgPub().matst） */
var MS_DIFF = [['初級', 3000, 3, 1, 2, 100, 100, [500, 5]], ['中級', 8000, 5, 2, 4, 100, 100, [1000, 10]], ['高級', 18000, 5, 4, 6, 100, 100, [2000, 20]], ['超級', 30000, 7, 6, 10, 100, 100, [4000, 30]], ['地獄級', 50000, 10, 10, 15, 100, 100, [8000, 50]]];
var MS_HEART = [.05, .12, .25, .45, .8], MS_LIM = 10, MS_TDAYS = [1, 2, 3, 4, 5], MS_WK = [6, 0], MS_EL = ['fire', 'water', 'wood', 'light', 'dark'];
var MS_TNAME = { fire: '烈焰試煉', water: '潮汐試煉', wood: '森林試煉', light: '聖光試煉', dark: '幻影試煉' }, MS_MNAME = { fire: '火焰之羽', water: '海靈晶', wood: '碧靈花', light: '星晶石', dark: '月影之珠' };
function msNumG(v, lo, hi) { v = +v; return v === v && v >= lo && v <= hi ? v : null; }
function msCfg() { var c = cfgPub() || {}; return c.matst && typeof c.matst === 'object' ? c.matst : {}; }
function msDiffG(i, C) {
  var b = MS_DIFF[i], o = (C.diff || [])[i] || {}, lo = msNumG(o.lo, 0, 999), hi = msNumG(o.hi, 0, 999);
  if (lo === null || hi === null || lo > hi) { lo = b[3]; hi = b[4]; }
  var f = Array.isArray(o.first) && o.first.length === 2 && o.first.every(function (x) { return msNumG(x, 0, 1e7) !== null; }) ? o.first.map(Math.round) : b[7];
  return { name: b[0], lo: lo, hi: hi, first: f, heart: msNumG(o.heart, 0, 1) !== null ? +o.heart : MS_HEART[i] };
}
function msStageG(k, C) {
  var m = /^([mt])_(fire|water|wood|light|dark)$/.exec(String(k || '')); if (!m) return null;
  var trial = m[1] === 't', el = m[2], o = (C.st || {})[k] || {};
  return { k: k, el: el, trial: trial, off: !!o.off, name: cleanTxt(o.name, 20) || (trial ? MS_TNAME[el] : MS_MNAME[el]),
    day: trial ? (msNumG(o.day, 0, 6) !== null ? +o.day : MS_TDAYS[MS_EL.indexOf(el)]) : -1, drop: trial ? 'es_' + el : 'mat_' + el };
}
function msToday() { var d = new Date(); return { day: Utilities.formatDate(d, 'Asia/Taipei', 'yyyy-MM-dd'), dow: +Utilities.formatDate(d, 'Asia/Taipei', 'u') % 7 }; }
function msOpenG(s, dow, C) { var wk = Array.isArray(C.wk) ? C.wk : MS_WK; return !s.off && (!s.trial || s.day === dow || wk.indexOf(dow) >= 0); }
function msDblG(C, day) { var d = C.dbl, x = d && d.from <= day && day <= d.to ? (+d.x === 3 ? 3 : 2) : 1, ev = typeof evMatX === 'function' ? evMatX() : 1; return Math.max(x, ev); } // GM 雙倍設定＋活動中心「素材加倍」活動（取較大的）
function msUsed(name, day) { var o = {}; rows('tx').forEach(function (r) { if (String(r[1]) === name && String(r[2]) === 'matst' && dstr(r[7]) === day) { var k = String(r[3]).split(' ')[0]; o[k] = (o[k] || 0) + 1; } }); return o; }
function msFirsts(name) { return rows('ms').filter(function (r) { return String(r[0]) === name; }).map(function (r) { return String(r[1]) + '|' + (+r[2] || 0); }); }
function cleanMatst(m) {
  m = m || {}; var o = {}, st = {}, day = /^\d{4}-\d{2}-\d{2}$/;
  if (msNumG(m.lim, 1, 99) !== null) o.lim = Math.round(+m.lim);
  if (Array.isArray(m.wk)) o.wk = m.wk.map(Number).filter(function (d, i, L) { return d >= 0 && d <= 6 && d === Math.round(d) && L.indexOf(d) === i; });
  if (m.dbl && day.test(m.dbl.from) && day.test(m.dbl.to) && m.dbl.from <= m.dbl.to) o.dbl = { from: m.dbl.from, to: m.dbl.to, x: +m.dbl.x === 3 ? 3 : 2 };
  if (Array.isArray(m.diff)) {
    var D = [], any = false;
    for (var i = 0; i < 5; i++) {
      var x = m.diff[i] || {}, d = {};
      [['pw', 1, 99999999], ['fl', 1, 12], ['hp', 10, 1000], ['atk', 10, 1000]].forEach(function (f) { var v = msNumG(x[f[0]], f[1], f[2]); if (v !== null) d[f[0]] = Math.round(v); });
      var lo = msNumG(x.lo, 0, 999), hi = msNumG(x.hi, 0, 999); if (lo !== null && hi !== null && lo <= hi) { d.lo = Math.round(lo); d.hi = Math.round(hi); }
      if (Array.isArray(x.first) && x.first.length === 2 && x.first.every(function (v) { return msNumG(v, 0, 1e7) !== null; })) d.first = x.first.map(function (v) { return Math.round(+v); });
      var h = msNumG(x.heart, 0, 1); if (h !== null) d.heart = Math.round(h * 100) / 100;
      var cr = function (v) { return Array.isArray(v) && v.length === 2 && v.every(function (q) { return msNumG(q, 1, 9) !== null; }) && +v[0] <= +v[1] ? v.map(function (q) { return Math.round(+q); }) : null; }; // 怪物攻擊 CD 範圍
      if (cr(x.mcd)) d.mcd = cr(x.mcd); if (cr(x.ecd)) d.ecd = cr(x.ecd);
      if (x.boss && typeof x.boss === 'object') { var bo = {}; [['hp', 1, 1e8], ['atk', 1, 1e7], ['cd1', 1, 9], ['cd', 1, 9], ['sh', 0, 12], ['rh', 0, 90], ['rcd', 1, 9], ['scd', 0, 9]].forEach(function (q) { var v = msNumG(x.boss[q[0]], q[1], q[2]); if (v !== null) bo[q[0]] = Math.round(v); }); if (Object.keys(bo).length) d.boss = bo; }
      if (Object.keys(d).length) any = true; D.push(d);
    }
    if (any) o.diff = D;
  }
  Object.keys(m.st || {}).forEach(function (k) {
    if (!/^[mt]_(fire|water|wood|light|dark)$/.test(k)) return; var x = m.st[k] || {}, d = {};
    if (cleanTxt(x.name, 20).trim()) d.name = cleanTxt(x.name, 20).trim();
    if (cleanPath(x.img)) d.img = cleanPath(x.img);
    if (x.off === true) d.off = true;
    if (k.charAt(0) === 't' && msNumG(x.day, 0, 6) !== null) d.day = Math.round(+x.day);
    if (Array.isArray(x.skills)) d.skills = x.skills.filter(function (sk) { return TW_SKILLS.indexOf(sk) >= 0; }).slice(0, 8);
    if (Object.keys(d).length) st[k] = d;
  });
  if (Object.keys(st).length) o.st = st;
  return o;
}
ACTIONS.matInfo = function (b) { var u = auth(b), t = msToday(); return { success: true, day: t.day, used: msUsed(u.name, t.day), first: msFirsts(u.name) }; };
ACTIONS.matClear = function (b) {
  var u = auth(b);
  return withLock(function () {
    var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
    if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
    var C = msCfg(), s = msStageG(b.k, C), di = Math.round(+b.d), t = msToday();
    if (!s) throw new Error('沒有這個素材關卡');
    if (!(di >= 0 && di <= 4)) throw new Error('難度不正確');
    if (!msOpenG(s, t.dow, C)) throw new Error('這個關卡今天沒有開放');
    var used = msUsed(u.name, t.day), lim = msNumG(C.lim, 1, 99) !== null ? Math.round(+C.lim) : MS_LIM, n0 = used[s.k] || 0;
    if (n0 >= lim) throw new Error('今天這個關卡的挑戰次數已經用完了（每天 ' + lim + ' 次），明天 00:00 重置');
    var D = msDiffG(di, C), x = msDblG(C, t.day), drops = [], n = (D.lo + Math.floor(Math.random() * (D.hi - D.lo + 1))) * x;
    if (n > 0) drops.push({ k: s.drop, n: n });
    if (s.trial && Math.random() < D.heart) drops.push({ k: 'eh_' + s.el, n: x });
    var fk = s.k + '|' + di, first = msFirsts(u.name).indexOf(fk) < 0, res = { success: true, k: s.k, d: di, drops: drops, x: x, used: n0 + 1, lim: lim, first: null };
    if (first) {
      sheet('ms').appendRow([u.name, s.k, di, new Date(), String(b.txid || '')]); res.first = D.first;
      if (D.first[0] || D.first[1]) {
        var w = getWallet(u.name), wl = walletOf(w), at = Math.max(Date.now(), w ? w.at + 1 : 0);
        wl.starCoin += D.first[0]; wl.starGem += D.first[1];
        putWallet(u.name, wl, at, w, '星辰素材關卡首通', b.txid, s.name + ' ' + D.name); res.wallet = wl; res.at = at;
      }
    }
    mktAllowAdd(u.name, drops.reduce(function (a, d) { return a + (MKT_BASE[d.k] ? d.n * MKT_BASE[d.k][0] : 0); }, MKT_BASE.ex[0])); // 雲端發的素材（和可能掉的角色專屬素材）不算背包可疑增加
    txAdd(u.name, 'matst', s.k + ' ' + D.name, 1, 0, '', "'" + t.day, b.txid, res);
    return res;
  });
};

/* ---------- 召喚預抽（2026/12/25）：每位玩家一組雲端種子＋計數器，第 k 抽的亂數 = SHA-256(種子:k)。
 * 遊戲拿到「接下來 SQ_N 抽」的亂數後可以馬上自己算出結果並翻牌；同時送出召喚，雲端用同一串亂數重新計算、扣券、存檔。
 * 卡池機率或保底若剛好改變，以雲端結果為準（遊戲會修正畫面）。種子存在指令碼屬性，不會傳給遊戲。 */
var SQ_N = 10;
function sqKey(name) { return 'SQ_' + hash('sq', name).slice(0, 24); }
function sqState(name) {
  var p = PropertiesService.getScriptProperties(), v = p.getProperty(sqKey(name)), m = v ? String(v).split('|') : null;
  if (m && m.length === 2 && m[0] && +m[1] >= 0) return { s: m[0], k: +m[1] };
  var o = { s: Utilities.getUuid().replace(/-/g, ''), k: 0 }; sqPut(name, o); return o;
}
function sqPut(name, o) { PropertiesService.getScriptProperties().setProperty(sqKey(name), o.s + '|' + o.k); }
function sqTuple(seed, k) { // 7 個 0～1 的亂數：稀有度、十連保底、道具、碎片、挑卡 a/b/c
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed + ':' + k, Utilities.Charset.UTF_8), out = [];
  for (var i = 0; i < 7; i++) { var v = 0; for (var j = 0; j < 4; j++) v = v * 256 + ((d[i * 4 + j] + 256) % 256); out.push(Math.floor(v / 4294967296 * 1e6) / 1e6); }
  return out;
}
function sqTuples(sq, n) { var o = []; for (var i = 0; i < n; i++) o.push(sqTuple(sq.s, sq.k + i)); return o; }
/** 用亂數序列算出召喚結果（cardgame.js 的 sqRoll 用一模一樣的算法） */
function sumRoll(q, n, p, rate, ratio, pity) {
  var hi = false, pulls = [];
  for (var i = 0; i < n; i++) {
    var t = q[i], r = t[0], cum = 0, rar = 'N';
    ['SSR', 'SR', 'R', 'N'].forEach(function (k) { cum += rate[k]; if (r <= cum && rar === 'N') rar = k; });
    if (p >= pity - 1) rar = 'SSR'; // 保底
    else if (n === 10 && i === 9 && !hi) rar = t[1] < rate.SSR / (rate.SSR + rate.SR) ? 'SSR' : 'SR'; // 十連第 10 抽 SR 以上
    var isIt = t[2] < ratio[rar], sh = isIt && t[3] < SUMMON_SHARD.p ? SUMMON_SHARD.n[rar] : 0; // 角色卡片碎片
    if (sh) isIt = false;
    pulls.push({ rar: rar, item: isIt, sh: sh, a: t[4], b: t[5], c: t[6] });
    p = rar === 'SSR' ? 0 : p + 1; if (rar === 'SR' || rar === 'SSR') hi = true;
  }
  return { pulls: pulls, p: p };
}
