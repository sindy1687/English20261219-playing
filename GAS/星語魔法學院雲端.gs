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
var TEACHER_PASSWORD = 'gaga2244555';     // setup 時用這個密碼建立老師帳號（至少 6 個字）
var DATA_FOLDER = '玩家存檔';  // 玩家存檔放在「試算表所在資料夾」裡的這個子資料夾
var BACKUP_FOLDER = '備份';     // 備份檔、已刪除玩家的封存檔放在這裡
var AUTO_BACKUP_KEEP = 30;      // 自動備份保留幾份

/* ---------- 權限 ---------- */
var ROLES = { super: '超級GM', teacher: '教師', art: '美術管理員', player: '一般玩家' };
var PERMS = {   // 每種管理員身分可以用的功能（後端檢查，前端只用來顯示選單）
  super: ['dash', 'players', 'playerDelete', 'shop', 'content', 'study', 'learn', 'images', 'layout', 'mail', 'news', 'staff', 'logs', 'backup', 'settings'],
  teacher: ['dash', 'players', 'study', 'learn', 'mail', 'news', 'logs'],
  art: ['dash', 'images', 'layout']
};

var SH = { user: '帳號', item: '商品', mail: '訊息', news: '公告', wallet: '錢包', claim: '領取紀錄', log: '操作紀錄', setting: '系統設定', tx: '交易紀錄', txa: '交易封存', rank: '排行資料', rwd: '獎勵發放', friend: '好友', block: '封鎖名單', dm: '密語', dma: '密語封存', report: '社交檢舉', mkt: '交易上架', mbox: '交易信箱', mtx: '交易成交', bagw: '背包紀錄', want: '交易求購', bc: '世界廣播', onl: '在線紀錄', ledg: '資源紀錄', ledga: '資源紀錄封存' };
var HEAD = {
  user: ['帳號', 'salt', 'hash', 'token', '身分', '建立時間', '最後登入', '角色名稱', '等級', '存檔時間', '存檔版本', '星語ID'],
  item: ['分頁', '道具', '數量', '價格', '貨幣', '原價', '限購', '上限', '標籤', '開始', '結束', '上架'],
  mail: ['id', '收件人', '標題', '內容', '獎勵', '期限', '寄出時間', '寄件人'],
  news: ['id', '標題', '內容', '開始', '結束', '登入跳出', '發布時間'],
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
  rwd: ['編號', '結算編號', '時間', '類型', '排行榜', '期間', '名次', '玩家', '角色', '獎勵', '稱號', '狀態', '說明']
};
var TX_KEEP_DAYS = 35; // 「交易紀錄」只留最近幾天（要涵蓋每週限購），更早的每天凌晨搬到「交易封存」
var SETTING_ROWS = [['維護模式', false, '打勾後一般玩家不能登入，已登入的玩家 1 分鐘內會看到維護畫面；管理員不受影響'],
  ['維護訊息', '星語魔法學院正在維護中，請稍後再回來喔！', '維護時玩家看到的文字']];
var WALLET_KEYS = ['wishTicket', 'starShard', 'starCoin', 'starGem', 'pityCount'];
function walletColumn(k) { return WALLET_KEYS.indexOf(k) + 1; }
function walletRow(name,w,at) { return [name,w.wishTicket||0,w.starShard||0,w.starCoin||0,w.starGem||0,w.pityCount||0,at,new Date(at).toISOString()]; }
var WALLET_WARN = { wishTicket: 30, starShard: 5000, starCoin: 30000, starGem: 2000 }; // 玩家錢包一次增加超過這些數字，會在操作紀錄留下「錢包異常增加」提醒
var SUMMON_BASE = { rate: { N: 0.5, R: 0.35, SR: 0.12, SSR: 0.03 }, ratio: { SSR: 0.2, SR: 0.4, R: 0.5, N: 0.6 }, pity: 50, gem: 50 }; // 和 cardgame.js 內建的召喚設定相同
var ITEM_KEYS = ['tab', 'item', 'n', 'price', 'cur', 'was', 'limit', 'max', 'tag', 'start', 'end', 'on'];

/* ================= 入口 ================= */
function doGet(e) { // 星願商店讀商品清單；?cfg=1 讀遊戲設定（卡牌／道具／召喚）
  if (e && e.parameter && e.parameter.cfg) return json({ success: true, cfg: cfgPub() });
  return json({ success: true, items: readItems() });
}
function doPost(e) {
  var b = {};
  try { b = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json({ success: false, message: '資料格式錯誤' }); }
  try {
    var fn = ACTIONS[b.action];
    if (!fn) return json({ success: false, message: '未知的動作：' + b.action });
    return json(fn(b));
  } catch (err) {
    return json({ success: false, message: String(err.message || err) });
  }
}
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

var ACTIONS = {
  exchangeInfo: exchangeInfo, exchangeExecute: exchangeExecute, exchangeAdmin: exchangeAdmin, exchangePublish: exchangePublish,
  ping: function (b) {
    var u = findUser(b.username), ok = !!(u && hasToken(u, b.token)), r = ok ? (u.role || 'player') : '';
    return { success: true, mode: 'cloud', role: r, perms: PERMS[r] || [], teacher: !!PERMS[r] };
  },
  register: register,
  login: login,
  upload: function (b) { // 存檔版本比玩家手上的新（老師改過）：不覆蓋，回傳雲端版本給玩家
    var u = auth(b);
    return withLock(function () {
      var cur = loadSave(b.username), base = b.rev == null || b.rev === '' ? cur.rev : +b.rev;
      if (cur.rev > base) return { success: true, conflict: true, rev: cur.rev, data: cur.data };
      var data = {}; Object.keys(b.data || {}).forEach(function (k) { if (ownKey(k, b.username)) data[k] = String(b.data[k]); });
      writeSave(b.username, { rev: cur.rev, data: data });
      ledgSafe(function () { ledgItems(u.name, cur.data, data, cleanTxt(b.src, 30).trim() || '遊戲進度同步'); });
      rankSafe(u, data, false); // 順便更新排行榜摘要
      mktBagSafe(u, data, false); // 交易所：記下可交易物品的數量（一次暴增會列入待審核）
      return { success: true, rev: cur.rev };
    });
  },
  download: function (b) { auth(b); var sv = loadSave(b.username); return { success: true, data: sv.data, rev: sv.rev }; },
  syncCheck: function (b) { // 玩家定時檢查：老師有沒有改過存檔或錢包
    var u = auth(b), w = getWallet(u.name), v = sheet('user').getRange(u.row, 11).getValue(), st = readSettings();
    var soc = null, mkt = null, bc = null, me = null; if (!PERMS[u.role]) { try { socSeen(u.name); soc = socBadge(u.name); } catch (e) { } try { mkt = mktBadge(u.name); } catch (e) { } }
    try { if (PERMS[u.role] && b.game) me = gmBeat(u); bc = bcSync(u, b); } catch (e) { } // GM 降臨、世界廣播
    var mailN = null; try { mailN = myMails(u.name).length; } catch (e) { }
    return { success: true, rev: +v || 0, wallet: w ? w.wallet : null, walletAt: w ? w.at : 0, cfgVer: cfgVer(), maint: st.maint && !PERMS[u.role] ? st.msg : '', soc: soc, mkt: mkt,
      bc: bc ? bc.bc : null, bcAt: bc ? bc.bcAt : 0, gms: bc ? bc.gms : null, gmMe: me ? { st: me.st, disp: me.disp } : null, mail: mailN };
  },
  inbox: function (b) {
    auth(b);
    var ch = []; try { ch = bcChannel(b.username); } catch (e) { }
    return { success: true, mails: myMails(b.username), news: readNews().filter(inRange), got: Object.keys(gotSet(b.username)), bc: ch };
  },
  getWallet: function (b) { auth(b); var w = getWallet(b.username); return { success: true, wallet: w ? w.wallet : null, at: w ? w.at : 0 }; },
  saveWallet: function (b) {
    var u = auth(b);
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
      return { success: true, claimed: done, rewards: rws, wallet: out, at: at };
    });
  },
  buy: function (b) { // 星願商店購買：雲端重新確認商品、價格、上架時間、限購次數和餘額後才扣款
    var u = auth(b);
    return withLock(function () {
      var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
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
    });
  },
  summon: function (b) { // 召喚：雲端扣星願券（不足用星鑽補）、決定稀有度和保底，遊戲只負責依結果顯示是哪一張卡
    var u = auth(b);
    return withLock(function () {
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
      var p = wl.pityCount, hi = false, pulls = [];
      for (var i = 0; i < n; i++) {
        var r = Math.random(), cum = 0, rar = 'N';
        ['SSR', 'SR', 'R', 'N'].forEach(function (k) { cum += rate[k]; if (r <= cum && rar === 'N') rar = k; });
        if (p >= pity - 1) rar = 'SSR'; // 保底
        else if (n === 10 && i === 9 && !hi) rar = Math.random() < rate.SSR / (rate.SSR + rate.SR) ? 'SSR' : 'SR'; // 十連第 10 抽 SR 以上
        pulls.push({ rar: rar, item: Math.random() < ratio[rar], a: Math.random(), b: Math.random(), c: Math.random() });
        p = rar === 'SSR' ? 0 : p + 1; if (rar === 'SR' || rar === 'SSR') hi = true;
      }
      wl.pityCount = p;
      var at = Math.max(Date.now(), w ? w.at + 1 : 0); putWallet(u.name, wl, at, w, '星願召喚', b.txid, n + ' 連');
      mktAllowAdd(u.name, pulls.reduce(function (t, x) { return t + (MKT_ALLOW.pull[x.rar] || 0); }, 0)); // 召喚抽到的道具、重複卡不算可疑增加
      var res = { success: true, pulls: pulls, wallet: wl, at: at, gems: gems };
      txAdd(u.name, 'summon', n + ' 連：' + pulls.map(function (x) { return x.rar; }).join(' '), n, gems ? gems : n, gems ? '星鑽' : '星願券', '', b.txid, res);
      return res;
    });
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
    var friends = socProfiles(fr, ctx); friends.forEach(function (p) { p.unread = badge.by[p.sid] || 0; });
    return { success: true, me: { sid: me.sid, name: socProfiles([u.name], ctx)[0].name, cls: socClass(u.name) }, friends: friends, inReq: socProfiles(inq, ctx), outReq: socProfiles(outq, ctx), blocks: socProfiles(bl, ctx),
      cfg: { free: !!cfg.free, scope: cfg.scope, cap: +cfg.cap || 0, used: used, quiet: socQuietNow(cfg), quietText: cfg.quiet || '', muted: !!socMutes()[u.name] },
      phrases: SOC_PHRASES, emoji: SOC_EMOJI, badge: badge };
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
      if (f) { sheet('friend').getRange(f.row, 3, 1, 2).setValues([['好友', new Date()]]); socDrop([u.name, t]); return { success: true, friend: true }; } // 對方也邀請過我：直接成為好友
      if (F.filter(function (x) { return x.st === '邀請中' && x.a === u.name; }).length >= SOC_MAX_OUT) throw new Error('等待回覆的邀請太多了，請等對方回覆後再邀請');
      sheet('friend').appendRow([u.name, t, '邀請中', new Date()]); socDrop(t);
      return { success: true, sent: true };
    });
  },
  friendAnswer: function (b) {
    var u = socMe(b);
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid), f = socRel(socFriendRows(), u.name, t);
      if (!f || f.st !== '邀請中' || f.b !== u.name) throw new Error('這個邀請已經不存在了');
      if (b.ok) sheet('friend').getRange(f.row, 3, 1, 2).setValues([['好友', new Date()]]); else sheet('friend').deleteRow(f.row);
      socDrop([u.name, t]); return { success: true };
    });
  },
  friendRemove: function (b) { // 刪除好友，或取消自己送出的邀請
    var u = socMe(b);
    return withLock(function () { var ctx = socUsers(), t = socTarget(ctx, b.sid), f = socRel(socFriendRows(), u.name, t); if (f) sheet('friend').deleteRow(f.row); socDrop([u.name, t]); return { success: true }; });
  },
  socBlock: function (b) { // 封鎖：對方不能再傳訊息、不能再邀請；也會刪除好友
    var u = socMe(b);
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.sid), sh = sheet('block'), v = sh.getDataRange().getValues();
      for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === u.name && String(v[i][1]) === t) sh.deleteRow(i + 1);
      if (b.on) { sh.appendRow([u.name, t, new Date()]); var f = socRel(socFriendRows(), u.name, t); if (f) sheet('friend').deleteRow(f.row); }
      socDrop([u.name, t]); return { success: true };
    });
  },
  dmSend: function (b) {
    var u = socMe(b), cfg = socCfg(), kind = ['text', 'phrase', 'emoji'].indexOf(b.kind) >= 0 ? b.kind : 'text', text = String(b.text || '').replace(/[<>]/g, '').trim();
    if (socMutes()[u.name]) throw new Error('老師暫停了你的密語功能');
    if (socQuietNow(cfg)) throw new Error('現在是上課時間，下課後再聊天吧！');
    if (!text) throw new Error('請輸入訊息');
    if (kind === 'phrase' && !SOC_PHRASES.some(function (p) { return p[0] === text; })) throw new Error('沒有這個短句');
    if (kind === 'emoji' && SOC_EMOJI.indexOf(text) < 0) throw new Error('沒有這個表情');
    if (kind === 'text') {
      if (!cfg.free) throw new Error('老師目前只開放英文短句和表情');
      if (text.length > DM_MAX_LEN) throw new Error('訊息太長了（最多 ' + DM_MAX_LEN + ' 個字）');
      var bad = socFilter(text, cfg); if (bad) throw new Error(bad);
    }
    var c = txCache(), ck = 'cnt_' + u.name + '_' + ymd(new Date()), last = c ? +c.get('last_' + u.name) || 0 : 0;
    if (Date.now() - last < 1000) throw new Error('傳太快了，休息一下再傳');
    return withLock(function () {
      var ctx = socUsers(), t = socTarget(ctx, b.to), f = socRel(socFriendRows(), u.name, t);
      if (!f || f.st !== '好友') throw new Error('要先成為好友才能傳密語');
      if (socBlocked(socBlocks(), u.name, t)) throw new Error('沒辦法傳訊息給這位玩家');
      var used = c ? c.get(ck) : null;
      if (used === null) { var td = ymd(new Date()); used = dmRows().filter(function (m) { return m.from === u.name && m.at && typeof m.at.getTime === 'function' && ymd(m.at) === td; }).length; }
      used = +used || 0;
      if (+cfg.cap > 0 && used >= +cfg.cap) throw new Error('今天的訊息已經傳到上限（' + cfg.cap + ' 則），明天再聊吧！');
      var id = uid(), at = new Date();
      sheet('dm').appendRow([id, at, u.name, t, kind, safe(text), false]);
      if (c) try { c.put(ck, String(used + 1), 90000); c.put('last_' + u.name, String(Date.now()), 60); } catch (e) { }
      socDrop(t);
      return { success: true, msg: { id: id, me: true, kind: kind, text: text, at: at.getTime() }, used: used + 1 };
    });
  },
  dmPoll: function (b) { // 讀和一位好友的對話（since：只要這個時間以後的）；順便把對方傳來的標成已讀
    var u = socMe(b), ctx = socUsers(), t = socTarget(ctx, b.with), since = +b.since || 0, sh = sheet('dm'), unread = [];
    var L = dmRows().filter(function (m) { return (m.from === u.name && m.to === t) || (m.from === t && m.to === u.name); });
    L.forEach(function (m) { if (m.to === u.name && !m.read) unread.push(m.row); });
    unread.forEach(function (r) { sh.getRange(r, 7).setValue(true); });
    if (unread.length) socDrop(u.name);
    var out = L.filter(function (m) { return dmTime(m.at) > since; }).slice(-80).map(function (m) { return { id: m.id, me: m.from === u.name, kind: m.kind, text: m.text, at: dmTime(m.at) }; });
    return { success: true, msgs: out, online: !!socOnline([t])[t], friend: (socRel(socFriendRows(), u.name, t) || {}).st === '好友' };
  },
  dmReport: function (b) { // 檢舉：老師只會看到這則訊息和前後 5 句
    var u = socMe(b), reason = cleanTxt(b.reason, 100).trim() || '不適當的訊息';
    return withLock(function () {
      var L = dmRows(), m = L.filter(function (x) { return x.id === String(b.id); })[0];
      if (!m || m.to !== u.name) throw new Error('只能檢舉別人傳給你的訊息');
      if (rows('report').some(function (r) { return String(r[4]) === m.id; })) return { success: true, dup: true };
      var conv = L.filter(function (x) { return (x.from === m.from && x.to === m.to) || (x.from === m.to && x.to === m.from); }), i = conv.indexOf(m);
      var near = conv.slice(Math.max(0, i - 5), i + 6).map(function (x) { return { id: x.id, from: x.from, text: x.text, at: iso(x.at), hit: x.id === m.id }; });
      sheet('report').appendRow([uid(), new Date(), u.name, m.from, m.id, safe(reason), '待處理', '', '', JSON.stringify(near)]);
      return { success: true };
    });
  },
  adminSocial: function (b) { // 老師的社交管理：設定、檢舉、禁言名單、好友關係（看不到一般密語）
    gm(b, 'players');
    var ctx = socUsers(), nm = function (n) { return ctx.U[n] ? ctx.U[n].cn || n : n; }, mutes = socMutes(), td = ymd(new Date()), F = socFriendRows();
    var reps = rows('report').map(function (r) { return { id: String(r[0]), at: iso(r[1]), by: String(r[2]), byName: nm(String(r[2])), who: String(r[3]), whoName: nm(String(r[3])), msg: String(r[4]), reason: String(r[5]), st: String(r[6]), doneBy: String(r[7] || ''), doneAt: iso(r[8]), near: parse(String(r[9] || '')) || [] }; }).reverse();
    var today = 0; dmRows().forEach(function (m) { if (m.at && typeof m.at.getTime === 'function' && ymd(m.at) === td) today++; });
    return { success: true, cfg: socCfg(), reports: reps,
      mutes: Object.keys(mutes).map(function (n) { return { name: n, charName: nm(n), by: mutes[n].by, at: mutes[n].at, reason: mutes[n].reason }; }),
      pairs: F.map(function (f) { return { a: f.a, an: nm(f.a), b: f.b, bn: nm(f.b), st: f.st, at: iso(f.at) }; }),
      players: Object.keys(ctx.U).map(function (n) { return { name: n, charName: ctx.U[n].cn, sid: ctx.U[n].sid }; }),
      stats: { pairs: F.filter(function (f) { return f.st === '好友'; }).length, pending: F.filter(function (f) { return f.st !== '好友'; }).length, today: today, open: reps.filter(function (r) { return r.st === '待處理'; }).length } };
  },
  adminSocialSet: function (b) {
    var g = gm(b, 'players'), old = socCfg(), c = b.cfg || {}, nw = {
      free: !!c.free, scope: c.scope === 'class' ? 'class' : 'all', cap: Math.max(0, Math.min(1000, Math.round(+c.cap || 0))),
      quiet: cleanTxt(c.quiet, 200).trim(), words: cleanTxt(c.words, 1000).trim(), act: c.act !== false };
    if (nw.quiet && nw.quiet.split(/[,，、\s]+/).some(function (r) { return !/^\d{1,2}:\d\d[-~－～]\d{1,2}:\d\d$/.test(r); })) throw new Error('禁止聊天時段的格式要像 08:00-12:00, 13:00-16:00');
    PropertiesService.getScriptProperties().setProperty('SOC_CFG', JSON.stringify(nw));
    gmLog(g, '修改社交設定', '星語通訊錄', b.reason, old, nw);
    return { success: true, cfg: nw };
  },
  adminSocialMute: function (b) {
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家');
    return withLock(function () {
      var m = socMutes(); if (b.on) m[u.name] = { by: g.name, at: new Date().toISOString(), reason: cleanTxt(b.reason, 100) }; else delete m[u.name];
      PropertiesService.getScriptProperties().setProperty('SOC_MUTE', JSON.stringify(m));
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
      var r = v[row - 1];
      if (b.act === 'hide') {
        var L = dmRows(), m = L.filter(function (x) { return x.id === String(r[4]); })[0];
        if (m) sheet('dm').getRange(m.row, 5, 1, 2).setValues([['hidden', '（這則訊息已被老師移除）']]);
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
      sheet('friend').deleteRow(f.row); socDrop([f.a, f.b]);
      gmLog(g, f.st === '好友' ? '解除好友關係' : '取消好友邀請', f.a + ' ↔ ' + f.b, b.reason, '', '');
      return { success: true };
    });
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
    gm(b, 'players');
    var ctx = socUsers(), nm = function (n) { return ctx.U[n] ? ctx.U[n].cn || n : n; }, L = mktRows(), W = wantRows(), T = mtxRows(), td = ymd(new Date()), cfg = mktCfg(), bans = mktBans(), set = mktStallSet();
    var flows = {}, fl = function (n) { return flows[n] = flows[n] || { name: n, charName: nm(n), buyN: 0, spent: 0, sellN: 0, income: 0, fee: 0 }; };
    T.forEach(function (t) { var a = fl(t.buyer); a.buyN += t.n; a.spent += t.total; var s = fl(t.seller); s.sellN += t.n; s.income += t.inc; s.fee += t.fee; });
    var wk = Date.now() - 7 * 864e5, pair = {}, flags = [];
    T.forEach(function (t) { if (dmTime(t.at) < wk) return; var k = t.seller + '>' + t.buyer, p = pair[k] = pair[k] || { seller: t.seller, sellerName: nm(t.seller), buyer: t.buyer, buyerName: nm(t.buyer), n: 0, total: 0 }; p.n++; p.total += t.total; });
    Object.keys(pair).forEach(function (k) { var p = pair[k]; if (p.n >= MKT_FLAG_PAIR || p.total >= cfg.warn) flags.push(p); });
    var box = mboxRows(), today = T.filter(function (t) { return t.at && typeof t.at.getTime === 'function' && ymd(t.at) === td; });
    var bags = rows('bagw').filter(function (r) { return r[2]; }).map(function (r) { return { name: String(r[0]), charName: nm(String(r[0])), review: String(r[2]), at: iso(r[3]), counts: parse(String(r[1] || '')) || {} }; });
    return { success: true, cfg: cfg, base: MKT_BASE, stalls: MKT_STALLS, flags: flags, bags: bags,
      listings: L.slice(-400).reverse().map(function (x) { return { id: x.id, at: iso(x.at), seller: x.seller, sellerName: nm(x.seller), key: x.key, n: x.n, n0: x.n0, price: x.price, st: x.st, note: x.note, to: x.to, toName: x.to ? nm(x.to) : '' }; }),
      wants: W.slice(-400).reverse().map(function (x) { return { id: x.id, at: iso(x.at), buyer: x.buyer, buyerName: nm(x.buyer), key: x.key, n: x.n, n0: x.n0, price: x.price, st: x.st, note: x.note }; }),
      trades: T.slice(-500).reverse().map(function (t) { return { at: iso(t.at), seller: t.seller, sellerName: nm(t.seller), buyer: t.buyer, buyerName: nm(t.buyer), key: t.key, n: t.n, price: t.price, total: t.total, fee: t.fee, inc: t.inc }; }),
      flows: Object.keys(flows).map(function (k) { return flows[k]; }).sort(function (a, c) { return (c.spent + c.income) - (a.spent + a.income); }),
      bans: Object.keys(bans).map(function (n) { return { name: n, charName: nm(n), by: bans[n].by, at: bans[n].at, reason: bans[n].reason }; }),
      stallSet: Object.keys(set).map(function (n) { return { name: n, charName: nm(n), lv: set[n] }; }),
      players: Object.keys(ctx.U).map(function (n) { return { name: n, charName: ctx.U[n].cn, sid: ctx.U[n].sid }; }),
      stats: { open: L.filter(function (x) { return x.st === '販售中'; }).length, wants: W.filter(function (x) { return x.st === '求購中'; }).length, today: today.length, todayTotal: today.reduce(function (s, t) { return s + t.total; }, 0),
        fee: T.reduce(function (s, t) { return s + t.fee; }, 0), box: box.filter(function (m) { return !m.got; }).length, review: bags.filter(function (x) { return x.review === '待審核'; }).length } };
  },
  adminMarketSet: function (b) {
    var g = gm(b, 'players'), old = mktCfg(), c = b.cfg || {}, it = c.items || {}, nw = { on: !!c.on, fee: Math.max(0, Math.min(30, Math.round(+c.fee || 0))),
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
      var x = mktFind(b.id);
      if (!x) { // 求購：保管的金幣退回求購的人
        var w = wantFind(b.id); if (!w) throw new Error('找不到這個上架商品');
        if (w.st !== '求購中') throw new Error('這筆求購已經結束了');
        wantSetSt(w, '已下架', w.n, '老師下架：' + reason); if (w.n) mboxAdd(w.buyer, 'coin', w.key, w.n * w.price, '老師下架求購，退回金幣（' + reason + '）');
        gmLog(g, '下架交易所求購', w.buyer, reason, { 物品: w.key, 數量: w.n, 單價: w.price }, '');
        return { success: true };
      }
      if (x.st !== '販售中') throw new Error('這個商品已經不在販售中了');
      if (x.to) mktDrop(x.to);
      mktSetSt(x, '已下架', x.n, '老師下架：' + reason); mboxAdd(x.seller, 'item', x.key, x.n, '老師下架，退回物品（' + reason + '）');
      gmLog(g, '下架交易所商品', x.seller, reason, { 物品: x.key, 數量: x.n, 單價: x.price }, '');
      return { success: true };
    });
  },
  adminMarketBan: function (b) { // 暫停或恢復玩家的交易權限（暫停時他上架的商品別人看不到也買不到）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家');
    return withLock(function () {
      var m = mktBans(); if (b.on) m[u.name] = { by: g.name, at: new Date().toISOString(), reason: cleanTxt(b.reason, 100) }; else delete m[u.name];
      PropertiesService.getScriptProperties().setProperty('MKT_BAN', JSON.stringify(m));
      gmLog(g, b.on ? '暫停玩家交易' : '恢復玩家交易', u.name, b.reason, '', '');
      return { success: true };
    });
  },
  adminMarketStall: function (b) { // 指定玩家的攤位等級（空白：恢復依掌握單字數計算）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家');
    var lv = b.lv === '' || b.lv == null ? null : Math.round(+b.lv);
    if (lv !== null && !(lv >= 0 && lv < MKT_STALLS.length)) throw new Error('攤位等級要在 0～' + (MKT_STALLS.length - 1) + ' 之間');
    var m = mktStallSet(); if (lv === null) delete m[u.name]; else m[u.name] = lv;
    PropertiesService.getScriptProperties().setProperty('MKT_STALL', JSON.stringify(m));
    gmLog(g, '設定攤位等級', u.name, b.reason, '', lv === null ? '依掌握單字數' : 'Lv.' + lv + ' ' + MKT_STALLS[lv][1]);
    return { success: true };
  },
  adminMarketBag: function (b) { // 背包審核：通過就可以上架；不通過就不能上架（之後還可以再通過）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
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
    var g = gm(b, 'news'), m = gmStAll(), now = Date.now(), cls = {}, names = {};
    rankRead().forEach(function (o) { if (o.cls) cls[o.cls] = 1; });
    rows('user').forEach(function (r) { if (!PERMS[r[4]]) names[String(r[0])] = String(r[7] || ''); });
    var v = bcSheet().getDataRange().getValues(), L = [];
    for (var i = Math.max(1, v.length - 300); i < v.length; i++) if (v[i][0] !== '') {
      var r = v[i], send = dmTime(r[2]) || dmTime(r[1]);
      L.push({ id: String(r[0]), at: iso(r[1]), send: send, kind: String(r[3]), title: String(r[4]), body: String(r[5]), to: String(r[6]), color: String(r[7]), secs: +r[8] || 5,
        rw: parse(String(r[11] || '')) || [], keep: r[12] === true || String(r[12]).toUpperCase() === 'TRUE', st: String(r[13]) === '已取消' ? '已取消' : send > now ? '預約中' : '已發送', by: String(r[14]), byName: String(r[15]) });
    }
    return { success: true, list: L.reverse(), me: gmStOf(m, g.name), sts: GM_STS, title: GM_TITLE,
      gms: Object.keys(m).map(function (n) { var o = gmStOf(m, n); return { name: n, disp: o.disp, st: o.st, online: now - o.seen < GM_ONLINE_MS, seen: o.seen }; }),
      classes: Object.keys(cls).sort(), players: Object.keys(names).map(function (n) { return { name: n, charName: names[n] }; }) };
  },
  adminBroadcast: function (b) { // 發送（或預約）世界廣播
    var g = gm(b, 'news'), c = b.bc || {}, title = cleanTxt(c.title, 40).trim(), body = cleanTxt(c.body, 300).trim(), to = '*';
    if (!title) throw new Error('請填寫廣播標題');
    if (c.target === 'cls') { var cl = [].concat(c.list || []).map(function (x) { return cleanTxt(x, 20).trim(); }).filter(String); if (!cl.length) throw new Error('請選擇班級'); to = 'cls:' + cl.join(','); }
    else if (c.target === 'users') { var us = [].concat(c.list || []).map(String).filter(function (n) { var u = findUser(n); return u && !PERMS[u.role]; }); if (!us.length) throw new Error('請選擇玩家'); to = 'u:' + us.join(','); }
    else if (c.target === 'guild') throw new Error('公會功能還沒有開放');
    var kind = BC_KINDS.indexOf(c.kind) >= 4 ? c.kind : 'msg', color = BC_COLORS.indexOf(c.color) >= 0 ? c.color : 'purple', secs = Math.max(3, Math.min(30, Math.round(+c.secs || 5)));
    var rw = [].concat(c.rewards || []).map(function (r) { return { k: String(r.k || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30), n: Math.max(0, Math.min(1000000, Math.round(+r.n || 0))) }; }).filter(function (r) { return r.k && r.n > 0; }).slice(0, 10);
    if (rw.length && !(PERMS[g.role] || []).some(function (p) { return p === 'mail'; })) throw new Error('你的身分不能附加獎勵');
    var now = new Date(), send = now;
    if (c.at) { send = new Date(c.at); if (isNaN(send.getTime())) throw new Error('預約時間格式不對'); if (send.getTime() < now.getTime() - 60000) throw new Error('預約時間已經過了'); if (send.getTime() > now.getTime() + 60 * 864e5) throw new Error('最多只能預約 60 天內'); }
    var disp = gmStOf(gmStAll(), g.name).disp, id = uid();
    withLock(function () { bcSheet().appendRow([id, now, send, kind, safe(title), safe(body), to, color, secs, !!c.sound, !!c.fx, rw.length ? JSON.stringify(rw) : '', c.keep !== false, '有效', g.name, safe(disp), '']); bcDrop(); });
    if (rw.length && send <= now) bcDue();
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
    var card = function (n) { var d = dir[n], x = onm[n]; return { sid: d.sid, name: d.name, lv: d.lv, ch: d.ch, cls: d.cls, title: d.title, on: !!x, st: !x ? 'off' : x.st === 'away' ? 'away' : act && x.pub ? x.st : 'on', me: n === u.name, rel: relOf(n) }; };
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
    gm(b, 'players');
    var s = prSummary(true), dir = prDir(), names = Object.keys(dir), R = prRecs(names), now = Date.now(), td = ymd(new Date()), rows0 = {}, cls = {};
    rows('onl').forEach(function (r) { if (dstr(r[0]) === td) rows0[String(r[1])] = { on: +r[2] || 0, study: +r[3] || 0, battle: +r[4] || 0, la: dmTime(r[5]) }; });
    var login = {}; rows('user').forEach(function (r) { if (!PERMS[r[4]] && r[6] instanceof Date && ymd(r[6]) === td) login[String(r[0])] = 1; });
    var players = names.map(function (n) {
      var d = dir[n], r = R[n], st = prLive(r, now), acc = r && r.day === td && r.acc ? r.acc : rows0[n] || { on: 0, study: 0, battle: 0 }, ss = r ? Object.keys(r.ss || {}).filter(function (k) { return now - r.ss[k].at <= PR_OFF_MS; }).length : 0;
      var c = d.cls || '（未分班）'; cls[c] = cls[c] || { cls: c, on: 0, total: 0, study: 0, battle: 0 }; cls[c].total++; if (st) { cls[c].on++; if (st === 'study') cls[c].study++; if (st === 'battle') cls[c].battle++; }
      return { name: n, charName: d.name, cls: d.cls, lv: d.lv, st: st || 'off', pub: !r || r.pub !== false, tabs: ss, la: (r && r.la) || (rows0[n] || {}).la || 0, today: { on: Math.round(acc.on), study: Math.round(acc.study), battle: Math.round(acc.battle) }, login: !!login[n] };
    }).sort(function (a, c) { return (c.st !== 'off') - (a.st !== 'off') || c.la - a.la; });
    var cnt = function (k) { return s.on.filter(function (x) { return x.st === k; }).length; };
    return { success: true, stats: { on: s.n, reg: s.reg, login: Object.keys(login).length, peak: s.peak, peakDay: s.peakDay, study: cnt('study'), battle: cnt('battle'), shop: cnt('shop'), away: cnt('away') },
      classes: Object.keys(cls).sort().map(function (k) { return cls[k]; }), players: players, gms: (function () { var m = gmStAll(); return Object.keys(m).map(function (n) { var o = gmStOf(m, n); return { name: n, disp: o.disp, st: o.st, online: now - o.seen < GM_ONLINE_MS }; }); })(), sts: PR_STS, beat: 15, off: PR_OFF_MS / 1000 };
  },
  /* ----- 貨幣管理（GM） ----- */
  adminEconomy: function (b) { // 全部玩家的資源、經濟儀表板
    gm(b, 'players');
    var ws = {}, tot = {}, rk = {}, td = ymd(new Date()), wk = Date.now() - 7 * 864e5;
    Object.keys(RES_NAMES).forEach(function (k) { tot[k] = 0; });
    rows('wallet').forEach(function (r) { var w = {}; WALLET_KEYS.forEach(function (k, j) { w[k] = +r[walletColumn(k)] || 0; }); ws[String(r[0])] = w; });
    rankRead().forEach(function (o) { rk[o.name] = o; });
    var players = rows('user').filter(function (r) { return !PERMS[r[4]]; }).map(function (r) {
      var n = String(r[0]), w = ws[n] || {}, o = rk[n]; Object.keys(RES_NAMES).forEach(function (k) { tot[k] += +w[k] || 0; });
      return { name: n, charName: String(r[7] || ''), lv: (o && o.lv) || +r[8] || 1, cls: o ? o.cls : '', last: iso(r[6]), wallet: w, hasWallet: !!ws[n] };
    });
    var L = ledgRows(7), today = {}, src = {}, srcT = {}, odd = [];
    L.forEach(function (x) {
      var isT = ymd(new Date(x.at)) === td, s = x.src.split('・')[0];
      if (isT) { var t = today[x.k] = today[x.k] || { k: x.k, plus: 0, minus: 0 }; if (x.d > 0) t.plus += x.d; else t.minus -= x.d; }
      if (RES_NAMES[x.k]) { var key = x.k + '｜' + s, a = (isT ? srcT : src); [src, isT ? srcT : null].forEach(function (m) { if (!m) return; var o = m[key] = m[key] || { k: x.k, src: s, plus: 0, minus: 0, n: 0 }; if (x.d > 0) o.plus += x.d; else o.minus -= x.d; o.n++; }); }
      if (x.src === '未標示來源' && RES_NAMES[x.k] && x.d > (WALLET_WARN[x.k] || 1e9)) odd.push({ at: x.at, name: x.name, what: RES_NAMES[x.k] + ' +' + x.d, why: '未標示來源的大量增加' });
    });
    rows('log').forEach(function (r) { var t = dmTime(r[0]); if (t > wk && ['錢包異常增加', '背包可疑增加', '排行榜可疑變動'].indexOf(String(r[3])) >= 0) odd.push({ at: t, name: String(r[4]), what: String(r[5]).slice(0, 120), why: String(r[3]) }); });
    var shop = {}; rows('tx').forEach(function (r) { if (String(r[2]) !== 'buy' || dmTime(r[0]) < wk) return; var k = String(r[3]), o = shop[k] = shop[k] || { what: k, q: 0, n: 0, cost: 0, cur: String(r[6]) }; o.q += +r[4] || 0; o.n++; o.cost += +r[5] || 0; });
    var T = mtxRows(), mk = { today: 0, todayTotal: 0, week: 0, weekTotal: 0, fee: 0 };
    T.forEach(function (t) { var at = dmTime(t.at); if (at > wk) { mk.week++; mk.weekTotal += t.total; mk.fee += t.fee; } if (ymd(new Date(at)) === td) { mk.today++; mk.todayTotal += t.total; } });
    var cards = { players: 0, total: 0 }; rankRead().forEach(function (o) { if (o.cards) { cards.players++; cards.total += o.cards; } });
    var sort = function (m) { return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, c) { return (c.plus + c.minus) - (a.plus + a.minus); }); };
    return { success: true, names: RES_NAMES, players: players, totals: tot, today: Object.keys(today).map(function (k) { return today[k]; }), sources: sort(src).slice(0, 40), sourcesToday: sort(srcT).slice(0, 40),
      shop: Object.keys(shop).map(function (k) { return shop[k]; }).sort(function (a, c) { return c.q - a.q; }).slice(0, 20), market: mk, odd: odd.sort(function (a, c) { return c.at - a.at; }).slice(0, 60), cards: cards,
      classes: Object.keys(players.reduce(function (m, p) { if (p.cls) m[p.cls] = 1; return m; }, {})).sort(), online: prSummary().on.length };
  },
  adminLedger: function (b) { // 一位玩家（或全部）的資源紀錄、交易和消費紀錄
    gm(b, 'players');
    var name = String(b.name || ''), k = String(b.k || ''), days = Math.max(1, Math.min(LEDG_KEEP_DAYS, Math.round(+b.days || 30)));
    var L = ledgRows(days).filter(function (x) { return (!name || x.name === name) && (!k || x.k === k || (k === 'item' && /^(item:|cards)/.test(x.k))); }).slice(0, 800);
    var out = { success: true, rows: L.map(function (x) { return { at: x.at, name: x.name, k: x.k, d: x.d, src: x.src, bal: x.bal, tx: x.tx, note: x.note, undo: /^GM調整/.test(x.src) && x.note.indexOf('（已撤銷）') < 0 && !!x.tx }; }) };
    if (name) {
      out.tx = txOf(name, 100);
      out.trades = mtxRows().filter(function (t) { return t.seller === name || t.buyer === name; }).slice(-60).reverse().map(function (t) { return { at: dmTime(t.at), side: t.seller === name ? '賣出' : '買入', key: t.key, n: t.n, price: t.price, total: t.total, fee: t.fee }; });
      var w = getWallet(name); out.wallet = w ? w.wallet : null;
    }
    return out;
  },
  adminWalletAdj: function (b) { // GM 增加、扣除或設定玩家的貨幣（一定要寫原因）
    var g = gm(b, 'players'), u = findUser(b.name); if (!u || PERMS[u.role]) throw new Error('找不到這個玩家');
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
    var to = grantTargets(c.target, c.list); if (to !== '*' && !to.length) throw new Error('沒有符合的玩家' + (c.target === 'online' ? '（目前沒有玩家在線）' : ''));
    var disp = gmStOf(gmStAll(), g.name).disp, from = GM_TITLE + '・' + disp;
    var title = cleanTxt(c.title, 40).trim() || '🎁 ' + from + ' 的禮物', body = cleanTxt(c.body, 500).trim() || from + ' 送給你一份禮物，請收下！';
    var row = [uid(), to === '*' ? '*' : to.join(','), safe(title), safe(body), JSON.stringify(rw), c.end ? dstr(c.end) : '', new Date(), from];
    withLock(function () { sheet('mail').appendRow(row); });
    var n = to === '*' ? Object.keys(socUsers().U).length : to.length;
    gmLog(g, '批量發放獎勵', { all: '全部玩家', online: '在線玩家', cls: '班級：' + [].concat(c.list || []).join('、'), users: '指定玩家' }[c.target] || c.target, reason, '', { 信件id: row[0], 人數: n, 標題: title, 獎勵: rw, 對象: to === '*' ? '全部' : to });
    return { success: true, id: row[0], n: n };
  },
  adminGrants: function (b) { // 發放紀錄：每封獎勵信有多少人領了
    gm(b, ['mail', 'players']);
    var got = {}; rows('claim').forEach(function (r) { var id = String(r[1]); got[id] = (got[id] || 0) + 1; });
    var all = Object.keys(socUsers().U).length;
    return { success: true, list: readMails().filter(function (m) { return m.rewards.length; }).slice(0, 100).map(function (m) { return { id: m.id, title: m.title, at: m.at, from: m.fromName, rewards: m.rewards, to: m.to === '*' ? '*' : m.to.length, got: got[m.id] || 0, total: m.to === '*' ? all : m.to.length, end: m.end }; }) };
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
    gm(b, 'players');
    var cat = RANK_CATS.indexOf(b.cat) >= 0 ? b.cat : 'level', per = ['week', 'month'].indexOf(b.per) >= 0 ? b.per : 'all', key = rankKey(per);
    var list = rankList(cat, per, key, true), rr = rankRead(), cls = {}, names = {};
    rows('user').forEach(function (r) { if (!PERMS[r[4]]) names[String(r[0])] = String(r[7] || ''); });
    rr.forEach(function (o) { if (o.cls) cls[o.cls] = 1; });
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
      var o = rankFind(b.name); if (!o) throw new Error('找不到這位玩家的排行資料');
      var before = o.review; o.review = b.ok ? '' : '不上榜'; rankWrite(o); rankBump();
      gmLog(g, b.ok ? '排行榜審核通過' : '排行榜審核不通過', o.name, b.reason || '', { 狀態: before || '正常' }, { 狀態: o.review || '正常', 等級: o.lv, 卡片: o.cards, 通關: o.clear, 連擊: o.combo });
      return { success: true, review: o.review };
    });
  },
  adminRankSet: function (b) { // 設定班級或稱號（可以一次設定多位玩家）；沒有給的欄位不變
    var g = gm(b, 'players'), names = [].concat(b.names || b.name || []), done = [];
    withLock(function () {
      names.forEach(function (n) {
        var u = findUser(n); if (!u || PERMS[u.role]) return;
        var o = rankFind(u.name) || rankUpdate(u, loadSave(u.name).data, true); if (!o) return;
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
    gm(b, 'players');
    var cfg = rwdCfg();
    return { success: true, cfg: cfg, auto: rwdTrigOn(), classes: rwdClasses(), cats: RANK_CATS, catNames: RANK_NAMES,
      next: cfg.sched.map(function (s) { return s.on && s.mode !== 'paused' ? (s.next || rwdNext(s) || '') : ''; }),
      keys: { wPrev: rwdPrevKey('week'), mPrev: rwdPrevKey('month'), wCur: rwdCurKey('week'), mCur: rwdCurKey('month') },
      records: rows('rwd').slice(-300).reverse().map(function (r) {
        return { id: String(r[0]), sid: String(r[1]), at: iso(r[2]), type: String(r[3]), cat: String(r[4]), key: String(r[5]), r: +r[6] || 0, n: String(r[7]), name: String(r[8]), rw: parse(String(r[9])) || [], title: String(r[10] || ''), st: String(r[11]), note: String(r[12] || '') };
      }) };
  },
  adminRwdSave: function (b) {
    var g = gm(b, 'players'), c = rwdCfg(), nw = b.cfg || {};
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
    var g = gm(b, 'players'), per = ['week', 'month', 'all'].indexOf(b.per) >= 0 ? b.per : 'week';
    var key = per === 'all' ? '' : b.which === 'cur' ? rwdCurKey(per) : rwdPrevKey(per);
    var o = { cat: RANK_CATS.indexOf(b.cat) >= 0 ? b.cat : 'all', per: per, key: key, scope: b.scope || '',
      sid: b.kind === 'extra' ? 'x|' + uid() : 's|' + per + '|' + key, type: b.kind === 'extra' ? 'extra' : 'manual',
      lo: +b.lo || 0, hi: +b.hi || 0, dry: !!b.dry, titleOn: b.kind !== 'extra' };
    if (Array.isArray(b.rw) && b.rw.length) o.rw = [{ lo: o.lo || 1, hi: o.hi || 99, rw: b.rw }];
    var out = b.dry ? rwdRun(o, g) : withLock(function () { return rwdRun(o, g); });
    return { success: true, dry: !!b.dry, list: out.filter(function (x) { return x.r; }), skipped: out.filter(function (x) { return !x.r; }), key: key };
  },
  adminRwdRetry: function (b) { // 補發失敗的紀錄（同一筆重新寄信）
    var g = gm(b, 'players'), ids = [].concat(b.ids || b.id || []), sh = sheet('rwd'), v = sh.getDataRange().getValues(), n = 0;
    withLock(function () {
      for (var i = v.length - 1; i >= 1; i--) {
        if (ids.indexOf(String(v[i][0])) < 0 || String(v[i][11]) !== '失敗') continue;
        var rw = (parse(String(v[i][9])) || []).filter(function (r) { return r.k !== 'title'; });
        sheet('mail').appendRow([uid(), v[i][7], '🏆 排行榜獎勵（補發）', '親愛的冒險者：\n\n這是之前沒有順利送達的排行榜獎勵，現在補發給你，請收下！', JSON.stringify(rw), '', new Date(), '排行榜']);
        if (v[i][10]) rwdTitleGive(String(v[i][7]), String(v[i][10]), 'manual', +rwdCfg().titleDays || 0, null);
        sh.getRange(i + 1, 12, 1, 2).setValues([['補發成功', iso(new Date())]]); n++;
      }
    });
    if (n) { gmLog(g, '補發排行榜獎勵', ids.join(','), b.reason || '', '', { 補發: n }); rankBump(); }
    return { success: true, done: n };
  },
  adminList: function (b) { gm(b, ['shop', 'mail', 'news']); return { success: true, items: readItems(), mails: readMails(), news: readNews() }; },
  adminSaveItems: function (b) {
    var g = gm(b, 'shop'), before = readItems();
    writeItems(b.items || []);
    gmLog(g, '修改商店商品', '星願商店', b.reason, { 商品數: before.length, 商品: before }, { 商品數: (b.items || []).length, 商品: readItems() });
    return { success: true };
  },
  adminSendMail: function (b) {
    var g = gm(b, 'mail'), m = b.mail || {};
    var row = [uid(), m.to === '*' ? '*' : [].concat(m.to || []).join(','), safe(m.title), safe(m.body), JSON.stringify(m.rewards || []), m.end || '', new Date(), m.fromName || '老師'];
    withLock(function () { sheet('mail').appendRow(row); });
    var mo = mailObj(row);
    gmLog(g, '寄出訊息', m.to === '*' ? '全部玩家' : row[1], b.reason, '', mo);
    return { success: true, mail: mo };
  },
  adminSaveNews: function (b) {
    var g = gm(b, 'news'), n = b.news || {};
    var row = [n.id || uid(), safe(n.title), safe(n.body), n.start || '', n.end || '', !!n.pop, new Date()];
    withLock(function () { removeById('news', row[0]); sheet('news').appendRow(row); });
    gmLog(g, '發布公告', n.title || '', b.reason, '', newsObj(row));
    return { success: true, news: newsObj(row) };
  },
  adminDelete: function (b) {
    var k = b.kind === 'mails' ? 'mail' : b.kind === 'news' ? 'news' : '';
    if (!k) throw new Error('不能刪除這種資料');
    var g = gm(b, k), old = (k === 'mail' ? readMails() : readNews()).filter(function (x) { return x.id === String(b.id); })[0];
    withLock(function () { removeById(k, b.id); });
    gmLog(g, k === 'mail' ? '收回訊息' : '刪除公告', old ? old.title : b.id, b.reason, old || '', '');
    return { success: true };
  },
  adminStats: function (b) {
    gm(b, 'dash');
    var today = ymd(new Date()), wk = Date.now() - 7 * 864e5, isDay = function (d) { return d instanceof Date && ymd(d) === today; };
    var us = rows('user').filter(function (r) { return !PERMS[r[4]]; }), names = {}, sum = {};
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
      claimsToday: rows('claim').filter(function (r) { return isDay(r[2]); }).length,
      txToday: rows('tx').filter(function (r) { return isDay(r[0]); }).length,
      liveNews: readNews().filter(inRange).length, mails: rows('mail').length, wallet: sum
    }, settings: st, logs: readLogs(8), lastBackup: lastBackup() };
  },
  adminPlayers: function (b) {
    gm(b, 'players');
    var ws = {}; rows('wallet').forEach(function (r) { var w = {}; WALLET_KEYS.forEach(function (k, j) { w[k] = +r[walletColumn(k)] || 0; }); ws[String(r[0])] = w; });
    return { success: true, players: rows('user').map(function (r) {
      return { name: String(r[0]), role: r[4] || 'player', created: iso(r[5]), last: iso(r[6]), charName: String(r[7] || ''), lv: r[8] || '', saved: iso(r[9]), wallet: ws[String(r[0])] || null };
    }) };
  },
  adminPlayer: function (b) {
    gm(b, 'players'); var u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
    var sv = loadSave(u.name), w = getWallet(u.name), pf = playerFolder(u.name, false);
    return { success: true, name: u.name, role: u.role, data: sv.data, rev: sv.rev, at: sv.at, wallet: w ? w.wallet : null,
      claims: rows('claim').filter(function (r) { return String(r[0]) === u.name; }).length, folder: pf ? pf.getUrl() : '', tx: txOf(u.name, 30) };
  },
  adminSavePlayer: function (b) { // 修改玩家：一定要寫原因；存檔版本 +1，玩家下次檢查時會改用這份
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
    var reason = String(b.reason || '').trim(); if (!reason) throw new Error('請填寫修改原因');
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
      ledgSafe(function () { ledgItems(u.name, old0, sv.data, 'GM修改玩家・' + g.name); });
      gmLog(g, '修改玩家資料', u.name, reason, d.before, d.after);
      return { success: true, rev: sv.rev };
    });
  },
  adminResetPassword: function (b) {
    var g = gm(b, 'players'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
    if (u.name === g.name) throw new Error('自己的密碼請在 GAS 程式裡修改後重新執行 setup');
    if (PERMS[u.role] && g.role !== 'super') throw new Error('只有超級GM 可以重設管理員的密碼');
    var pw = String(b.password || ''); if (pw.length < 6) throw new Error('密碼至少需要 6 個字元');
    var salt = Utilities.getUuid();
    sheet('user').getRange(u.row, 2, 1, 3).setValues([[salt, hash(salt, pw), '']]); // 清掉登入：玩家要用新密碼重新登入
    try { txCache().remove('au_' + u.name); } catch (e) { }
    gmLog(g, '重設密碼', u.name, b.reason, '', '已設定新密碼（紀錄不保存密碼）');
    return { success: true };
  },
  adminDeletePlayer: function (b) { // 不直接刪掉：先把帳號、錢包、存檔封存到「備份/已刪除玩家」
    var g = gm(b, 'playerDelete'), u = findUser(b.name); if (!u) throw new Error('找不到這個玩家');
    if (PERMS[u.role]) throw new Error('管理員帳號請先在「帳號權限」改成一般玩家再刪除');
    var file;
    withLock(function () {
      var w = getWallet(u.name), sv = loadSave(u.name), ur = sheet('user').getRange(u.row, 1, 1, HEAD.user.length).getValues()[0];
      var arc = { 封存時間: new Date().toISOString(), 操作: g.name, 原因: b.reason || '', account: { name: u.name, role: u.role, created: iso(ur[5]), last: iso(ur[6]), charName: ur[7], lv: ur[8] },
        wallet: w ? w.wallet : null, claims: Object.keys(gotSet(u.name)), save: sv };
      file = subFolder(backupFolder(), '已刪除玩家').createFile(u.name + '_' + stamp() + '.json', JSON.stringify(arc), MimeType.PLAIN_TEXT);
      if (w) sheet('wallet').deleteRow(w.row);
      var sh = sheet('claim'), v = sh.getDataRange().getValues();
      for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === u.name) sh.deleteRow(i + 1);
      sheet('user').deleteRow(findUser(u.name).row); removeById('rank', u.name);
      mktGone(u.name);
      ['friend', 'block'].forEach(function (k) { var s2 = sheet(k), v2 = s2.getDataRange().getValues(); for (var j = v2.length - 1; j >= 1; j--) if (String(v2[j][0]) === u.name || String(v2[j][1]) === u.name) s2.deleteRow(j + 1); });
      var pf = playerFolder(u.name, false); if (pf) pf.setTrashed(true);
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
      sheet('user').appendRow([name, salt, hash(salt, pw), '', role, new Date(), '']);
      gmLog(g, '建立管理員帳號', name, b.reason, '', ROLES[role]);
      return { success: true };
    });
  },
  /* ----- 操作紀錄 ----- */
  adminLogs: function (b) { gm(b, 'logs'); return { success: true, logs: readLogs(+b.limit || 500) }; },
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
        var cur = loadSave(name), w0 = getWallet(name), wrow = (snap.sheets.wallet || []).filter(function (r) { return String(r[0]) === name; })[0];
        writeSave(name, { rev: (cur.rev || 0) + 1, data: from.data || {} });
        var nw = null;
        if (wrow) { nw = {}; WALLET_KEYS.forEach(function (k, j) { nw[k] = +wrow[walletColumn(k)] || 0; }); putWallet(name, nw, Math.max(Date.now(), (w0 || { at: 0 }).at + 1), w0, '從備份還原・' + g.name, '', reason); }
        gmLog(g, '從備份還原玩家', name, reason, { 存檔時間: cur.at, 錢包: w0 ? w0.wallet : null }, { 備份時間: snap.at, 存檔時間: from.at, 錢包: nw });
        return { success: true };
      }
      throw new Error('請選擇要還原的項目');
    });
  },
  /* ----- 遊戲設定（卡牌／道具／召喚）：草稿 → 確認發布 → 玩家自動讀取 ----- */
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
    gm(b, 'learn');
    var list = rows('user').filter(function (r) { return !PERMS[r[4]] || r[4] === 'player'; }).map(function (r) { return { name: String(r[0]), charName: String(r[7] || ''), last: iso(r[6]) }; });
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
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) return { row: i + 1, name: String(v[i][0]), salt: v[i][1], hash: v[i][2], token: v[i][3], role: v[i][4] };
  return null;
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
    sheet('user').appendRow([u, salt, hash(salt, pw), token, 'player', new Date(), new Date()]);
    try { socUsers(); } catch (e) { } // 發星語 ID
    try { txCache().removeAll(['pr_dir', 'pr_sum']); } catch (e) { } // 註冊人數馬上更新
    return { success: true, username: u, token: token };
  });
}
function login(b) {
  var u = findUser(String(b.username || '').trim());
  if (!u || hash(u.salt, String(b.password || '')) !== u.hash) throw new Error('帳號或密碼錯誤');
  if (!PERMS[u.role]) { var st = readSettings(); if (st.maint) throw new Error('🛠 ' + st.msg); }
  var token = Utilities.getUuid(), list = String(u.token || '').split(' ').filter(String);
  sheet('user').getRange(u.row, 4).setValue([token].concat(list).slice(0, 5).join(' ')); // 最多 5 台裝置同時登入
  sheet('user').getRange(u.row, 7).setValue(new Date());
  try { txCache().remove('au_' + u.name); } catch (e) { }
  var title = ''; try { title = (rankFind(u.name) || {}).title || ''; } catch (e) { }
  return { success: true, username: u.name, token: token, role: u.role || 'player', perms: PERMS[u.role] || [], title: title };
}
function hasToken(u, t) { return !!t && String(u.token || '').split(' ').indexOf(String(t)) >= 0; }
function auth(b) { var u = findUser(b.username); if (!u || !hasToken(u, b.token)) throw new Error('登入已過期，請重新登入'); return u; }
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
function loadSave(name) {
  var pf = playerFolder(name, false), it, o;
  if (pf) { it = pf.getFilesByName(SAVE_FILE); if (it.hasNext()) { o = parse(it.next().getBlob().getDataAsString()); if (o) return { rev: +o.rev || 0, at: o.at || '', data: o.data || {} }; } }
  it = folder().getFilesByName(name + '.json'); // 舊版：存檔直接放在「玩家存檔」裡
  if (it.hasNext()) { o = parse(it.next().getBlob().getDataAsString()); if (o) return { rev: 0, at: o.at || '', data: o.data || {} }; }
  return { rev: 0, at: '', data: {} };
}
function writeSave(name, sv) {
  var pf = playerFolder(name, true), it = pf.getFilesByName(SAVE_FILE), at = new Date();
  var str = JSON.stringify({ at: at.toISOString(), rev: sv.rev || 0, data: sv.data });
  if (it.hasNext()) it.next().setContent(str); else pf.createFile(SAVE_FILE, str, MimeType.PLAIN_TEXT);
  var u = findUser(name); if (!u) return;
  var c = parse(sv.data['zodiac_character_' + name]) || {}, st = parse(sv.data['zodiac_stats_' + name]) || {};
  sheet('user').getRange(u.row, 8, 1, 4).setValues([[gmNameBad(c.name) && !PERMS[u.role] ? '冒險者' : c.name || c.id || '', st.lv || 1, at, sv.rev || 0]]);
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
function getWallet(name) {
  var v = sheet('wallet').getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === String(name)) {
    var w = {}; WALLET_KEYS.forEach(function (k, j) { w[k] = +v[i][walletColumn(k)] || 0; });
    return { row: i + 1, wallet: w, at: +v[i][6] || 0 };
  }
  return null;
}
function putWallet(name, w, at, old, src, tx, note) { // old：剛讀過的錢包（有就不用再讀一次試算表）；src：寫進資源紀錄的來源
  var row = walletRow(name,w,at);
  old = old === undefined ? getWallet(name) : old; var sh = sheet('wallet');
  if (old) sh.getRange(old.row, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
  var c = txCache(); if (c) try { c.put('wat_' + name, String(at), 21600); } catch (e) { } // 在線心跳用：錢包有沒有更新
  if (src) ledgSafe(function () { ledgWallet(name, old, w, src, tx, note); });
}
function walletPush(u, wallet, at, log) { // 玩家上傳錢包：雲端比較新就不收；保底計數只認雲端；一次增加太多會留下提醒
  var old = getWallet(u.name); at = Math.min(+at || Date.now(), Date.now() + 60000); // 時間不能比現在晚太多（避免永遠蓋過雲端）
  if (old && old.at > at) return { success: true, stale: true, wallet: old.wallet, at: old.at };
  var nw = {}; WALLET_KEYS.forEach(function (k) { nw[k] = Math.max(0, Math.round(+(wallet || {})[k] || 0)); });
  if (old) {
    nw.pityCount = old.wallet.pityCount;
    var up = {}; Object.keys(WALLET_WARN).forEach(function (k) { var d = nw[k] - (+old.wallet[k] || 0); if (d > WALLET_WARN[k]) up[k] = d; });
    if (Object.keys(up).length && !PERMS[u.role]) gmLog({ name: u.name, role: 'player' }, '錢包異常增加', u.name, '一次增加：' + JSON.stringify(up), old.wallet, nw);
  }
  putWallet(u.name, nw, at, old);
  ledgSafe(function () { ledgPush(u.name, old ? old.wallet : null, nw, log); });
  return { success: true, at: at, wallet: nw };
}
function walletOf(w) { var o = {}; WALLET_KEYS.forEach(function (k) { o[k] = Math.max(0, Math.round(+((w || {}).wallet || {})[k] || 0)); }); return o; }
function shopCur(c) { return /gem|鑽/i.test(String(c || '')) ? 'gem' : 'coin'; }
function shopLimit(l) { l = String(l || '').trim(); return /day|天|日/i.test(l) ? 'day' : /week|週|周/i.test(l) ? 'week' : /once|一次|永久/i.test(l) ? 'once' : ''; }
function dstr(x) { if (x instanceof Date) return ymd(x); var m = String(x || '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/); return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : String(x); }
function shopPer(lim) { // 限購的計算期間：每天、每週（週一換）、一次
  var t = ymd(new Date()); if (lim === 'day') return t; if (lim === 'once') return 'once';
  var d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return 'W' + d.toISOString().slice(0, 10);
}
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

/* ================= 訊息與公告 ================= */
function mailObj(r) {
  var rw = []; try { rw = JSON.parse(r[4] || '[]'); } catch (e) { }
  var to = String(r[1] || '').trim();
  return { id: String(r[0]), to: to === '*' ? '*' : to.split(/[,，\s]+/).filter(String), title: String(r[2] || ''), body: String(r[3] || ''), rewards: rw,
    end: r[5] instanceof Date ? ymd(r[5]) : String(r[5] || ''), at: iso(r[6]), fromName: r[7] || '老師' };
}
function newsObj(r) {
  return { id: String(r[0]), title: String(r[1] || ''), body: String(r[2] || ''), start: r[3] instanceof Date ? ymd(r[3]) : String(r[3] || ''),
    end: r[4] instanceof Date ? ymd(r[4]) : String(r[4] || ''), pop: r[5] === true || String(r[5]).toUpperCase() === 'TRUE', at: iso(r[6]) };
}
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
function withLock(fn) { var l = LockService.getScriptLock(); l.waitLock(20000); try { return fn(); } finally { l.releaseLock(); } }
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
  ['user', 'item', 'mail', 'news', 'wallet', 'claim', 'log', 'setting', 'tx', 'rank', 'rwd', 'friend', 'block', 'dm', 'report', 'mkt', 'mbox', 'mtx', 'bagw', 'want', 'bc', 'onl', 'ledg'].forEach(sheet);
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
function rankList(cat, per, key, all) { // 排好名次的名單；all：老師看的（包含未公開、待審核）
  var names = {}, sids = {}; rows('user').forEach(function (r) { names[String(r[0])] = String(r[7] || ''); sids[String(r[0])] = String(r[11] || ''); });
  var list = rankRead().filter(function (o) { return names.hasOwnProperty(o.name) && (all || (o.pub && !o.review)); }).map(function (o) {
    var v = rankVal(o, cat, per, key);
    return { n: o.name, sid: sids[o.name] || '', name: rankCharName(o, names), v: v[0], v2: v[1], at: v[2], cls: o.cls, title: o.title, ch: (o.d.ch || {}).id || '', lv: o.lv, cards: o.cards, clear: o.clear, combo: o.combo, pub: o.pub, review: o.review };
  }).filter(function (x) { return x.v > 0; });
  list.sort(function (a, b) { return b.v - a.v || b.v2 - a.v2 || (a.at || 9e15) - (b.at || 9e15) || (a.n < b.n ? -1 : 1); });
  var r = 0, last = null;
  list.forEach(function (x, i) { if (!last || x.v !== last.v || x.v2 !== last.v2) r = i + 1; x.r = r; last = x; }); // 同分同名次
  return list;
}
function rankVer() { return +PropertiesService.getScriptProperties().getProperty('RANK_VER') || 0; }
function rankBump() { PropertiesService.getScriptProperties().setProperty('RANK_VER', String(rankVer() + 1)); }
function rankCached(cat, per, key) {
  var c = txCache(), ck = 'rank_' + cat + '_' + per + '_' + key + '_' + rankVer(), hit = c && c.get(ck);
  if (hit) { var o = parse(hit); if (o) return o; }
  var list = rankList(cat, per, key, false);
  if (c) try { c.put(ck, JSON.stringify(list), RANK_CACHE_SEC); } catch (e) { } // 太大放不進快取就算了
  return list;
}
function rankPublicRow(x) { return { r: x.r, sid: x.sid, name: x.name, v: x.v, v2: x.v2, cls: x.cls, title: x.title, ch: x.ch, lv: x.lv, cards: x.cards, clear: x.clear, combo: x.combo }; }
/** 舊入口（每天自動備份、玩家打開排行榜時）：改由排行榜獎勵中心補跑漏掉的週榜／月榜結算 */
function rankRewards() { try { return rwdTick(); } catch (e) { return 0; } }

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
        var title = ''; if (o.titleOn !== false && o.per === 'month' && y.r === 1 && cfg.titles[cat]) title = cfg.titles[cat];
        (parts.filter(function (r) { return r.k === 'title'; })).forEach(function (r) { if (r.t) title = r.t; });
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
            if (mailRw.length || cfg.method !== 'wallet') sheet('mail').appendRow([uid(), y.n, rwdFill(cfg.tpl.title, { per: RWD_PER_ZH[o.per] || '', cat: RANK_NAMES[cat], r: y.r, period: label }), body, JSON.stringify(mailRw), '', new Date(), '排行榜']);
            else if (title) sheet('mail').appendRow([uid(), y.n, rwdFill(cfg.tpl.title, { per: RWD_PER_ZH[o.per] || '', cat: RANK_NAMES[cat], r: y.r, period: label }), body, '[]', '', new Date(), '排行榜']);
            if (title) { rwdTitleGive(y.n, title, o.per, +cfg.titleDays || 0, titleGot); }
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
function socProfiles(names, ctx) { // 玩家給別人看的資料
  var rk = {}, on = socOnline(names); rankRead().forEach(function (o) { rk[o.name] = o; });
  return names.filter(function (n) { return ctx.U[n]; }).map(function (n) {
    var u = ctx.U[n], o = rk[n], d = o ? o.d || {} : {};
    return { sid: u.sid, name: (d.ch && d.ch.name) || u.cn || '冒險者', lv: o ? o.lv : u.lv, ch: (d.ch && d.ch.id) || '', cls: o ? o.cls : '', title: o ? o.title : '', online: !!on[n] };
  });
}
function socFriendRows() { var v = sheet('friend').getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) if (v[i][0] !== '') out.push({ row: i + 1, a: String(v[i][0]), b: String(v[i][1]), st: String(v[i][2]), at: v[i][3] }); return out; }
function socRel(F, me, other) { for (var i = 0; i < F.length; i++) { var f = F[i]; if ((f.a === me && f.b === other) || (f.a === other && f.b === me)) return f; } return null; }
function socBlocks() { return rows('block').map(function (r) { return { a: String(r[0]), b: String(r[1]) }; }); }
function socBlocked(B, a, b) { return B.some(function (x) { return (x.a === a && x.b === b) || (x.a === b && x.b === a); }); }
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
function mktCardRar(cid) { // 卡牌稀有度（和遊戲一樣：內建 50 張依編號、老師改過或新增的看遊戲設定）；停用或沒有這張卡回傳空字串
  if (!MKT_RAR_MEMO) {
    var c = cfgPub() || {}, m = {}, cards = c.cards || {};
    for (var i = 1; i <= 50; i++) m[i] = MKT_CARD_RAR[(i - 1) % 10];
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
  if (cur.rev > base) return { success: true, conflict: true, rev: cur.rev, data: cur.data };
  var data = {}; Object.keys(b.data || {}).forEach(function (k) { if (ownKey(k, u.name)) data[k] = String(b.data[k]); });
  if (!Object.keys(data).length) data = cur.data;
  else ledgSafe(function () { ledgItems(u.name, cur.data, data, '遊戲進度同步'); });
  return { rev: cur.rev, data: data };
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
  var cfg = mktCfg(), now = mktBagCounts(data, u.name), old = mktBagRow(u.name), rv = old ? old.review : '';
  if (old && !trusted && !rv) {
    var up = 0, what = [];
    Object.keys(now).forEach(function (k) { var d = now[k] - (old.counts[k] || 0); if (d > 0) { up += d * mktRule(cfg, k).ref; what.push(k + ' +' + d); } });
    var hrs = old.at ? Math.max(0, Math.min(MKT_ALLOW.hours, (Date.now() - old.at) / 3600000)) : 0, credit = old.allow + Math.round(hrs * MKT_ALLOW.perHour);
    if (up - credit > cfg.warn) { rv = '待審核'; gmLog({ name: '系統', role: '' }, '背包可疑增加', u.name, '一次增加約 ' + up + ' 金幣價值的可交易物品（扣掉一般遊戲獲得額度 ' + credit + '）：' + what.join('、'), old.counts, now); }
  }
  var s = JSON.stringify(now);
  if (old && s === JSON.stringify(old.counts) && rv === old.review) return { review: rv, counts: now };
  var vals = [u.name, s, rv, new Date(), 0], sh = sheet('bagw'); // 背包有變動：額度用掉，重新累積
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
  bcSheet().appendRow([uid(), now, now, kind, safe(title), safe(body), '*', color, 6, true, true, '', true, '有效', name, safe(disp), '']);
  bcDrop();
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
      var id = to ? uid() : '-';
      if (to) sheet('mail').appendRow([id, to, safe(x.title), safe(x.body), JSON.stringify(x.rw), '', new Date(), GM_TITLE + (x.byName ? '・' + x.byName : '')]);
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
function gmNameBad(nm) { return /(^|[^a-z])gm([^a-z]|$)|星辰管理者|管理員|管理者|官方|老師/i.test(String(nm || '')); } // 玩家的角色名稱不能冒充 GM

/* ================= 全服在線人數 ================= */
// 每個分頁有自己的 sessionId，每 15 秒送一次心跳（pres）；60 秒沒收到就算離線。同一個帳號開好幾個分頁或裝置只算一個人。
// 心跳只寫快取（CacheService），不寫試算表；「在線紀錄」表只在累積滿 1 分鐘時更新一次（今天的在線、學習、戰鬥秒數）。
var PR_STS = { on: '在線', study: '英文學習中', battle: '冒險中', shop: '商店購物中', guild: '公會活動中', away: '暫時離開' };
var PR_RANK = { battle: 5, study: 4, shop: 3, guild: 2, on: 1, away: 0 };
var PR_OFF_MS = 60000, PR_MAX_DT = 30000, PR_SUM_SEC = 10;
function prAuth(b) { // 心跳很頻繁：登入檢查先看快取（5 分鐘）
  var c = txCache(), k = 'au_' + b.username, h = c && c.get(k), o = h ? parse(h) : null;
  if (o && b.token && String(o.t).split(' ').indexOf(String(b.token)) >= 0) return { name: o.n, role: o.r };
  var u = auth(b); if (c) try { c.put(k, JSON.stringify({ n: u.name, r: u.role, t: String(u.token || '') }), 300); } catch (e) { }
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
}
function ledgWallet(name, old, nw, src, tx, note) { // old：getWallet() 的結果或錢包物件
  var o = old && old.wallet ? old.wallet : old || {}, L = [];
  Object.keys(RES_NAMES).forEach(function (k) { var a = Math.max(0, Math.round(+nw[k] || 0)), d = a - Math.round(+o[k] || 0); if (d) L.push({ name: name, k: k, d: d, src: src, bal: a, tx: tx, note: note }); });
  ledgAdd(L);
}
function ledgPush(name, old, nw, log) { // 玩家上傳錢包：依玩家端標的來源分開記，對不上的差額記成「未標示來源」
  if (!old) return ledgWallet(name, {}, nw, '開始使用雲端錢包（原有餘額）');
  var by = {}, L = [];
  [].concat(log || []).slice(0, 500).forEach(function (x) {
    if (!x || !RES_NAMES[x.k]) return; var d = Math.round(+x.d || 0); if (!d) return;
    var src = cleanTxt(x.src, 30).trim() || '遊戲內', g = by[x.k] = by[x.k] || {}; g[src] = (g[src] || 0) + d;
  });
  Object.keys(RES_NAMES).forEach(function (k) {
    var cur = Math.round(+old[k] || 0), end = Math.max(0, Math.round(+nw[k] || 0)), diff = end - cur, g = by[k] || {}, sum = 0;
    Object.keys(g).forEach(function (s) { sum += g[s]; });
    if (sum !== diff) { // 對不上（例如有一部分已經被雲端記過）：只記得上的部分，剩下的記成未標示來源
      if (!diff) return;
      if (Math.sign(sum) !== Math.sign(diff) || Math.abs(sum) > Math.abs(diff)) g = {};
    }
    sum = 0;
    Object.keys(g).forEach(function (s) { if (!g[s]) return; cur += g[s]; sum += g[s]; L.push({ name: name, k: k, d: g[s], src: s, bal: cur }); });
    if (diff - sum) L.push({ name: name, k: k, d: diff - sum, src: '未標示來源', bal: end });
  });
  ledgAdd(L);
}
function resCounts(data, name) { // 存檔裡的道具、素材、卡牌數量
  var o = {}, it = mktObj(data, 'zodiac_items_' + name), inv = mktObj(data, 'zodiac_cg_inv_' + name);
  Object.keys(it).forEach(function (k) { var n = Math.floor(+it[k] || 0); if (n > 0 && /^[a-z0-9_]{1,30}$/.test(k)) o[k] = n; });
  Object.keys(MKT_MAT).forEach(function (k) { var n = mktGet(data, name, k); if (n) o[k] = n; });
  ['ex', 'dup'].forEach(function (f) { Object.keys(isObj(inv[f]) ? inv[f] : {}).forEach(function (id) { if (/^\d{1,5}$/.test(id)) { var n = mktGet(data, name, f + ':' + id); if (n) o[f + ':' + id] = n; } }); });
  var cards = parse(data['zodiac_cg_cards_' + name] || ''); if (Array.isArray(cards)) o.cards = cards.length;
  return o;
}
function ledgItems(name, oldData, newData, src, tx) { // 存檔前後比較：道具、素材、卡牌的增減
  if (!['zodiac_items_', 'zodiac_cg_inv_', 'zodiac_cg_cards_'].some(function (p) { return newData.hasOwnProperty(p + name); })) return;
  if (!['zodiac_items_', 'zodiac_cg_inv_', 'zodiac_cg_cards_'].some(function (p) { return (oldData || {}).hasOwnProperty(p + name); })) return; // 第一次上傳：沒有可以比較的
  var a = resCounts(oldData, name), b = resCounts(newData, name), L = [], seen = {};
  Object.keys(a).concat(Object.keys(b)).forEach(function (k) { if (seen[k]) return; seen[k] = 1; var d = (b[k] || 0) - (a[k] || 0); if (d) L.push({ name: name, k: k === 'cards' ? 'cards' : 'item:' + k, d: d, src: src, bal: b[k] || 0, tx: tx }); });
  ledgAdd(L.slice(0, 200));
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
    var s = typeof o === 'string' ? o : JSON.stringify(o);
    return safe(s.length > 45000 ? s.slice(0, 45000) + '…（太長，已截斷）' : s);
  };
  sheet('log').appendRow([new Date(), u.name, ROLES[u.role] || u.role || '', act, safe(target), safe(reason), cut(before), cut(after)]);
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
  var snap = { app: '星語魔法學院', ver: 1, at: new Date().toISOString(), by: by, kind: kind, sheets: {}, accounts: [], saves: {}, gameCfg: cfgPub() };
  ['item', 'mail', 'news', 'wallet', 'claim', 'setting', 'tx', 'rank', 'friend', 'block', 'report', 'mkt', 'mbox', 'mtx', 'bagw', 'want', 'bc', 'onl', 'ledg'].forEach(function (k) { snap.sheets[k] = sheet(k).getDataRange().getValues(); });
  rows('user').forEach(function (r) {
    var n = String(r[0]);
    snap.accounts.push({ name: n, role: r[4] || 'player', created: iso(r[5]), last: iso(r[6]), charName: r[7], lv: r[8] });
    var sv = loadSave(n); if (Object.keys(sv.data).length) snap.saves[n] = sv;
  });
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
  var f = makeBackup('系統', 'auto'); gmLog({ name: '系統', role: '' }, '自動備份', f.getName(), '每日自動備份', '', '');
  archiveTx();
  try { archiveDm(); } catch (e) { gmLog({ name: '系統', role: '' }, '密語封存失敗', '', String(e && e.message || e), '', ''); }
  try { archiveLedg(); } catch (e) { gmLog({ name: '系統', role: '' }, '資源紀錄封存失敗', '', String(e && e.message || e), '', ''); }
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
  out.battle = cleanBattle(c.battle); out.stages = cleanStages(c.stages); out.monsters = cleanMonsters(c.monsters);
  return out;
}
function cfgFlat(c) {
  var o = {}; c = c || {};
  ['cards', 'items'].forEach(function (sec) { Object.keys(c[sec] || {}).forEach(function (id) { Object.keys(c[sec][id]).forEach(function (f) { o[sec + '.' + id + '.' + f] = c[sec][id][f]; }); }); });
  (c.added || []).forEach(function (a) { Object.keys(a).forEach(function (f) { if (f !== 'id') o['added.' + a.id + '.' + f] = a[f]; }); });
  var s = c.summon || {};
  Object.keys(s).forEach(function (k) { if (s[k] && typeof s[k] === 'object') Object.keys(s[k]).forEach(function (r) { o['summon.' + k + '.' + r] = s[k][r]; }); else o['summon.' + k] = s[k]; });
  ['battle', 'stages', 'monsters', 'words', 'quiz', 'images', 'layout'].forEach(function (sec) { if (c[sec]) flatAny(sec, c[sec], o, 0); });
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
var SEC_PERM = { cards: 'content', added: 'content', items: 'content', summon: 'content', battle: 'content', stages: 'content', monsters: 'content', words: 'study', quiz: 'study', images: 'images', layout: 'layout' };
var CFG_PERMS = ['content', 'study', 'images', 'layout'];
function studyOnly(u) { var h = PERMS[u.role] || []; return Object.keys(SEC_PERM).some(function (k) { return h.indexOf(SEC_PERM[k]) < 0; }); }
function mergeStudy(base, mine, u) {
  var o = JSON.parse(JSON.stringify(base || {})), h = PERMS[u.role] || [];
  Object.keys(SEC_PERM).forEach(function (k) { if (h.indexOf(SEC_PERM[k]) < 0) return; if (mine && mine[k] !== undefined) o[k] = mine[k]; else delete o[k]; });
  return o;
}
function learnOf(name) { // 一位玩家的學習紀錄（單字熟練度、單字冒險星數）
  var sv = loadSave(name), d = sv.data || {}, p = parse(d['zodiac_cg_prog_' + name]) || {};
  return { name: name, at: sv.at, words: parse(d['zodiac_cg_words_' + name]) || {}, wq: p.wq || null };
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
  return where;
}
