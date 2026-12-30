/* =====================================================================
   GM 管理中心（gm.html，只有管理員帳號能用）＋ 玩家信箱／公告
   - 雲端模式：cloud-config.js 填了網址 → 所有資料走 GAS（GAS/星語魔法學院雲端.gs）
   - 本機預覽：沒填網址 → 存在這個瀏覽器的 zodiac_cloud_preview，方便先試用
   ===================================================================== */
(function () {
  'use strict';
  var PKEY = 'zodiac_cloud_preview';
  var REWARD = { starCoin: '金幣', starGem: '星鑽', wishTicket: '星願券', starShard: '星辰碎片' };
  var REWARD_IC = { starCoin: 'assets/cg/icon-coin.png', starGem: 'assets/mail/gem.webp', wishTicket: 'assets/cg/icon-ticket.png', starShard: 'assets/cg/ic-crystal2.png' };
  var SHOP_HEAD = [['tab', '分頁'], ['item', '道具'], ['n', '數量'], ['price', '價格'], ['cur', '貨幣'], ['was', '原價'], ['limit', '限購'], ['max', '上限'], ['tag', '標籤'], ['start', '開始'], ['end', '結束'], ['on', '上架']];

  var GM = !!window.ZGM;                       // gm.html：獨立的 GM 管理中心
  var GKEY = 'zodiac_gm_session';
  var ROLES = { super: '超級GM', teacher: '教師', art: '美術管理員', player: '一般玩家' };
  var PERMS = { // 和 GAS 的 PERMS 一樣（真正的檢查在後端）
    super: ['dash', 'players', 'playerDelete', 'shop', 'content', 'study', 'learn', 'images', 'layout', 'mail', 'news', 'staff', 'logs', 'backup', 'settings', 'support'],
    teacher: ['dash', 'players', 'study', 'learn', 'mail', 'news', 'logs', 'support'],
    art: ['dash', 'images', 'layout']
  };
  var CFGP = ['content', 'study', 'images', 'layout'];
  var SEC_PERM = { cards: 'content', added: 'content', items: 'content', summon: 'content', battle: 'content', stages: 'content', monsters: 'content', tower: 'content', matst: 'content', words: 'study', quiz: 'study', images: 'images', layout: 'layout' };
  var ACT_PERM = { adminTitles: ['players', 'content'], adminTitleSave: 'content', adminTitleGrant: ['players', 'content'], adminTitleRevoke: ['players', 'content'], adminTitleHolders: ['players', 'content'], adminTower: ['content', 'players'], adminTowerSet: ['content', 'players'], exchangeAdmin:'shop', exchangePublish:'shop', adminList: ['shop', 'mail', 'news'], adminSaveItems: 'shop', adminSendMail: 'mail', adminSaveNews: 'news', adminStats: 'dash',
    adminPlayers: 'players', adminPlayer: 'players', adminSavePlayer: 'players', adminResetPassword: 'players', adminDeletePlayer: 'playerDelete',
    adminStaff: 'staff', adminSetRole: 'staff', adminCreateStaff: 'staff', adminLogs: 'logs',
    adminBackup: 'backup', adminBackups: 'backup', adminDs: 'backup', adminBackupInfo: 'backup', adminRestore: 'backup', adminSettings: 'settings', adminSaveSettings: 'settings',
    adminCfgGet: CFGP, adminCfgSave: CFGP, adminCfgPublish: CFGP, adminCfgHist: CFGP, adminLearn: 'learn', adminImgList: 'images', adminImgUpload: 'images', adminImgDelete: 'images',
    adminRank: 'players', adminRankReview: 'players', adminRankSet: 'players',
    adminSocial: 'players', adminSocialSet: 'players', adminSocialMute: 'players', adminReportDo: 'players', adminFriendCut: 'players', adminSocSync: 'players',
    adminMarket: 'players', adminMarketSet: 'players', adminMarketDown: 'players', adminMarketBan: 'players', adminMarketStall: 'players', adminMarketBag: 'players',
    adminBroadcasts: 'news', adminBroadcast: 'news', adminBroadcastCancel: 'news', gmStatus: 'dash', adminOnline: 'players',
    adminEconomy: 'players', adminLedger: 'players', adminWalletAdj: 'players', adminWalletUndo: 'players', adminGrant: 'mail', adminGrants: ['mail', 'players'],
    adminXw: 'players', adminTk: 'support', adminTkGet: 'support', adminTkReply: 'support', adminTkSet: 'support',
    adminClass: 'learn', adminAsgSave: 'learn', adminAsgDel: 'learn', adminAsgConfirm: 'learn', adminStudent: 'learn', adminCmt: 'learn', adminClsSet: 'learn', adminTeachCls: 'staff',
    adminReadList: ['learn', 'content'], adminReadSave: ['learn', 'content'], adminReadDel: ['learn', 'content'], adminReadCover: ['learn', 'content'], adminReadStats: 'learn',
    adminEvList: 'content', adminEvGet: 'content', adminEvSave: 'content', adminEvSet: 'content', adminEvRun: 'content', adminWb: 'content', adminGuild: 'content', adminRt: 'settings', adminFb: 'settings' };
  var TAB_PERM = { events: 'content', wb: 'content', guild: 'content', save: 'backup', rt: 'settings', fb: 'settings', xw: 'players', titles: 'players', tk: 'support', exchange:'shop', econ: 'players', online: 'players', broadcast: 'news', rank: 'players', rwd: 'players', social: 'players', market: 'players', cards: 'content', items: 'content', summon: 'content', stages: 'content', tower: 'content', matst: 'content', battle: 'content', words: 'study', quiz: 'study', learn: 'learn', cls: 'learn', park: 'learn', party: 'learn', world: 'learn', cafe: 'learn', read: 'learn', images: 'images', layout: 'layout' };
  function canTab(t) { if (t === 'rwd' && isT()) return false; return can(TAB_PERM[t] || t); } // 排行榜獎勵會影響全部玩家：只有超級GM
  function isT() { return myRole() === 'teacher'; } // 教師的後台資料只有自己負責的班級（伺服器端過濾）
  function ALLW(s) { return isT() ? '我負責班級的全部學生' : (s || '全部玩家'); }
  function SRV(s) { return isT() ? '班上' : (s || '全服'); }

  function url() { return (window.ZODIAC_CLOUD && window.ZODIAC_CLOUD.url) || ''; }
  function A() { return window.ASTRA; }
  function user() { return GM ? (session().username || '') : A() ? A().user() : ''; }
  function toast(t) { if (GM) return gmToast(t); if (A()) A().toast(t); else alert(t); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function el(id) { return document.getElementById(id); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function session() { try { return JSON.parse(localStorage.getItem(GM ? GKEY : 'zodiac_session') || 'null') || {}; } catch (e) { return {}; } }
  function isTeacher() { return GM ? !!PERMS[session().role] : !!(A() && A().isTeacher && A().isTeacher()); }
  function myRole() { return GM ? session().role : pvRole(user()); }
  function can(p) { return (PERMS[myRole()] || []).indexOf(p) >= 0; }
  function pvRole(u) { return u === 'teacher' ? 'super' : (localStorage.getItem('zodiac_role_' + u) || 'player'); }
  function day(s, end) { if (!s) return null; var d = new Date(String(s).replace(/\//g, '-')); if (isNaN(d)) return null; if (end) d.setHours(23, 59, 59, 999); else d.setHours(0, 0, 0, 0); return d; }
  function pvFrom(u) { var c = pvRole(u) === 'super' && A() && A().character ? A().character() : null; return pvRole(u) === 'super' ? (c && c.name) || '星語魔法學院' : '老師'; } // 本機預覽：寄件者名稱，規則同雲端
  function pvSc(d, u) { return pvRole(u) === 'super' ? null : ((d.tcls || {})[u] || []); } // 本機預覽：教師負責的班級（null＝全部）
  function nwFor(n, c) { return !n.cls || !n.cls.length || n.to !== 'cls' ? true : !!c && n.cls.indexOf(c) >= 0; } // 全服公告，或發給這個班級的
  function nwIn(sc, n) { return sc === null || (n.to === 'cls' && (n.cls || []).length > 0 && n.cls.every(function (c) { return sc.indexOf(c) >= 0; })); }
  function inRange(x) { var now = new Date(), a = day(x.start), b = day(x.end, true); return !(a && now < a) && !(b && now > b); }
  function mailFor(m, u) { return (m.to === '*' || (Array.isArray(m.to) ? m.to : String(m.to || '').split(/[,，\s]+/)).indexOf(u) >= 0) && inRange(m); }
  function dstr(iso) { var d = new Date(iso); return isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  /* ---------- 雲端呼叫（或本機預覽） ---------- */
  function pvUsers() { return lj(localStorage.getItem('zodiac_users_preview')) || {}; }
  function pvOwn(k, u) { return k && k.indexOf('zodiac_') === 0 && k.slice(-(u.length + 1)) === '_' + u && k.indexOf('zodiac_role_') !== 0 && k.indexOf('zodiac_session') !== 0 && k.indexOf('zodiac_walletat_') !== 0; }
  function pvData(u) { var o = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (pvOwn(k, u)) o[k] = localStorage.getItem(k); } return o; }
  function pv() { var d; try { d = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { } d = d || {}; d.mails = d.mails || []; d.news = d.news || []; d.logs = d.logs || []; d.backups = d.backups || []; d.settings = d.settings || { maint: false, msg: '星語魔法學院正在維護中，請稍後再回來喔！' }; if (!('items' in d)) d.items = null; return d; }
  function pvSave(d) { localStorage.setItem(PKEY, JSON.stringify(d)); }
  function pvLog(d, b, act, target, reason, before, after) {
    var str = function (o) { return o === undefined || o === null || o === '' ? '' : typeof o === 'string' ? o : JSON.stringify(o); };
    d.logs.unshift({ at: new Date().toISOString(), by: b.username, role: ROLES[pvRole(b.username)] || '', act: act, target: target || '', reason: reason || '', before: str(before), after: str(after) });
    d.logs = d.logs.slice(0, 500);
  }
  function pvStamp() { var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
  function sha(s) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (buf) { return Array.from(new Uint8Array(buf)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }); }
  function fail(m) { return { success: false, message: m }; }
  function pvStudy(u) { var h = PERMS[pvRole(u)] || []; return Object.keys(SEC_PERM).some(function (k) { return h.indexOf(SEC_PERM[k]) < 0; }); }
  function pvMerge(base, mine, u) { var o = JSON.parse(JSON.stringify(base || {})), h = PERMS[pvRole(u)] || []; Object.keys(SEC_PERM).forEach(function (k) { if (h.indexOf(SEC_PERM[k]) < 0) return; if (mine && mine[k] !== undefined) o[k] = mine[k]; else delete o[k]; }); return o; }
  function local(b) {
    var d = pv();
    if (/^admin/.test(b.action)) {
      var need = b.action === 'adminDelete' ? (b.kind === 'mails' ? 'mail' : 'news') : ACT_PERM[b.action], have = PERMS[pvRole(b.username)];
      if (!have) return fail('只有管理員帳號可以使用');
      if (need && ![].concat(need).some(function (p) { return have.indexOf(p) >= 0; })) return fail('你的身分（' + ROLES[pvRole(b.username)] + '）不能使用這個功能');
    }
    var tkr = pvTk(d, b); if (tkr) return tkr; // GM 聯絡中心（本機預覽）
    if (/^(asg|cmtRead$|admin(Class|AsgSave|AsgDel|AsgConfirm|Student|Cmt|ClsSet|TeachCls|ReadList|ReadSave|ReadDel|ReadCover|ReadStats|ReadCh|ReadChSave|ReadChDel|ReadChPay|ReadNotes|ReadNoteDo|ReadEv|ReadEvSave)$)/.test(b.action)) return window.ZC ? ZC.local(b) : fail('讀不到班級任務（classroom.js），請重新整理頁面'); // 班級任務（本機預覽）
    if (/^(title|adminTitle)/.test(b.action) && window.ZT) return ZT.local(b, d, pvSave); // 星語稱號殿堂（本機預覽）
    var us, nm, w0;
    switch (b.action) {
      case 'ping': var r0 = pvRole(b.username); return { success: true, mode: 'preview', role: b.username ? r0 : '', teacher: !!PERMS[r0] };
      case 'inbox': var dl0 = ((d.del || {})[b.username]) || {}; return { success: true, mails: d.mails.filter(function (m) { return mailFor(m, b.username) && !dl0[m.id]; }), news: d.news.filter(function (n) { return inRange(n) && (PERMS[pvRole(b.username)] || nwFor(n, (d.clsOf || {})[b.username] || '')); }), got: Object.keys((d.got || {})[b.username] || {}), bc: d.bcLog || [] };
      case 'mailDel': // 玩家刪除自己的信：獎勵沒領的不能刪；只記在自己的刪除名單，不影響其他玩家，也不扣已領的獎勵
        d.del = d.del || {}; var dl = d.del[b.username] = d.del[b.username] || {}, gg = (d.got || {})[b.username] || {}, gone = [];
        (b.ids || []).forEach(function (id) { var m = d.mails.find(function (x) { return x.id === id; }); if (!m || dl[id] || !mailFor(m, b.username)) return; if ((m.rewards || []).length && !gg[id]) return; dl[id] = new Date().toISOString(); gone.push(id); });
        if (!gone.length) return fail('沒有可以刪除的信件（獎勵還沒領取的信不能刪）');
        pvSave(d); return { success: true, deleted: gone };
      case 'claim': // 領取紀錄：每封信每人只能領一次
        d.got = d.got || {}; var g = d.got[b.username] = d.got[b.username] || {}, done = [], rws = [];
        (b.ids || []).forEach(function (id) { var m = d.mails.find(function (x) { return x.id === id; }); if (!m || g[id] || !mailFor(m, b.username) || !(m.rewards || []).length) return; g[id] = 1; done.push(id); rws = rws.concat(m.rewards); });
        if (!done.length) return fail('沒有可以領取的獎勵（可能已經領過了）');
        pvSave(d); return { success: true, claimed: done, rewards: rws };
      case 'adminList': var lsc = pvSc(d, b.username), lc = {};
        if (lsc) lsc.forEach(function (c) { lc[c] = 1; }); else { Object.keys(d.clsOf || {}).forEach(function (k) { if (d.clsOf[k]) lc[d.clsOf[k]] = 1; }); Object.keys(d.tcls || {}).forEach(function (k) { d.tcls[k].forEach(function (c) { lc[c] = 1; }); }); }
        return { success: true, items: d.items, mails: d.mails, scoped: !!lsc, cls: Object.keys(lc).sort(),
          news: d.news.filter(function (n) { return !lsc || n.to !== 'cls' || (n.cls || []).some(function (c) { return lsc.indexOf(c) >= 0; }); }).map(function (n) { return Object.assign({}, n, { edit: nwIn(lsc, n) }); }) };
      case 'adminSaveItems':
        var bi = d.items || defaults(); d.items = b.items;
        pvLog(d, b, '修改商店商品', '星願商店', b.reason, { 商品數: bi.length, 商品: bi }, { 商品數: b.items.length, 商品: b.items }); pvSave(d); return { success: true };
      case 'adminSendMail': var m = Object.assign({}, b.mail, { id: uid(), at: new Date().toISOString(), from: b.username, fromName: pvFrom(b.username) }); d.mails.unshift(m);
        pvLog(d, b, '寄出訊息', m.to === '*' ? '全部玩家' : [].concat(m.to).join(','), b.reason, '', m); pvSave(d); return { success: true, mail: m };
      case 'adminSaveNews': var nsc = pvSc(d, b.username), ncl = [].concat(b.news.cls || []).filter(String);
        if (nsc) { if (!nsc.length) return fail('你還沒有負責的班級，請超級GM 先設定'); if (!ncl.length) ncl = nsc.slice(); if (ncl.some(function (c) { return nsc.indexOf(c) < 0; })) return fail('只能發給你負責的班級'); }
        if (b.news.to === 'cls' && !ncl.length) return fail('請選擇班級');
        var n = Object.assign({}, b.news, { id: b.news.id || uid(), at: new Date().toISOString(), to: nsc || b.news.to === 'cls' ? 'cls' : '*', cls: nsc || b.news.to === 'cls' ? ncl : [], by: b.username, edit: true }); d.news = [n].concat(d.news.filter(function (x) { return x.id !== n.id; }));
        pvLog(d, b, '發布公告', n.title, b.reason, '', n); pvSave(d); return { success: true, news: n };
      case 'adminDelete':
        var old = (d[b.kind] || []).find(function (x) { return x.id === b.id; });
        if (b.kind === 'news' && old && !nwIn(pvSc(d, b.username), old)) return fail('這則公告不是只發給你負責的班級，只有超級GM 可以刪除');
        d[b.kind] = (d[b.kind] || []).filter(function (x) { return x.id !== b.id; });
        pvLog(d, b, b.kind === 'mails' ? '收回訊息' : '刪除公告', old ? old.title : b.id, b.reason, old || '', ''); pvSave(d); return { success: true };
      case 'adminStats':
        var today = new Date().toDateString(), names = Object.keys(pvUsers()).filter(function (x) { return !PERMS[pvRole(x)]; }), sum = { wishTicket: 0, starShard: 0, starCoin: 0, starGem: 0 };
        names.forEach(function (x) { var w = lj(localStorage.getItem('zodiac_wallet_' + x)) || {}; Object.keys(sum).forEach(function (k) { sum[k] += +w[k] || 0; }); });
        var claims = 0; Object.keys(d.got || {}).forEach(function (x) { claims += Object.keys(d.got[x]).length; });
        return { success: true, stats: { players: names.length, newToday: names.filter(function (x) { return new Date(pvUsers()[x].createdAt || 0).toDateString() === today; }).length,
          loginToday: '—', active7: '—', savedToday: '—', claimsToday: claims, liveNews: d.news.filter(inRange).length, mails: d.mails.length, wallet: sum },
          settings: d.settings, logs: d.logs.slice(0, 8), lastBackup: d.backups[0] || null };
      case 'adminPlayers': return { success: true, players: Object.keys(pvUsers()).map(function (n) {
        var c = lj(localStorage.getItem('zodiac_character_' + n)) || {}, s2 = lj(localStorage.getItem('zodiac_stats_' + n)) || {};
        return { name: n, role: pvRole(n), created: pvUsers()[n].createdAt || '', last: '', charName: c.name || '', lv: s2.lv || 1, saved: '', wallet: lj(localStorage.getItem('zodiac_wallet_' + n)) };
      }) };
      case 'adminPlayer':
        if (!pvUsers()[b.name]) return fail('找不到這個玩家');
        return { success: true, name: b.name, role: pvRole(b.name), data: pvData(b.name), rev: 0, at: '', wallet: lj(localStorage.getItem('zodiac_wallet_' + b.name)), claims: Object.keys((d.got || {})[b.name] || {}).length, folder: '' };
      case 'adminSavePlayer':
        if (!String(b.reason || '').trim()) return fail('請填寫修改原因');
        var set = {}; Object.keys(b.set || {}).forEach(function (k) { if (pvOwn(k, b.name)) set[k] = b.set[k]; });
        var df = diffSave(b.name, pvData(b.name), set); w0 = lj(localStorage.getItem('zodiac_wallet_' + b.name)) || {};
        if (b.wallet) { var wb = {}, wa = {}; ['wishTicket', 'starShard', 'starCoin', 'starGem', 'pityCount'].forEach(function (k) { if ((+w0[k] || 0) !== (+b.wallet[k] || 0)) { wb[k] = +w0[k] || 0; wa[k] = +b.wallet[k] || 0; } }); if (Object.keys(wb).length) { df.before.wallet = wb; df.after.wallet = wa; df.n++; } }
        if (!df.n) return { success: true, nochange: true };
        Object.keys(set).forEach(function (k) { if (set[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, set[k]); });
        if (df.after.wallet) { localStorage.setItem('zodiac_wallet_' + b.name, JSON.stringify(b.wallet)); localStorage.setItem('zodiac_walletat_' + b.name, String(Date.now())); }
        pvLog(d, b, '修改玩家資料', b.name, b.reason, df.before, df.after); pvSave(d); return { success: true };
      case 'adminResetPassword':
        us = pvUsers(); var pw = String(b.password || ''), salt = (crypto.randomUUID ? crypto.randomUUID() : uid());
        if (!us[b.name]) return fail('找不到這個玩家');
        if (b.name === b.username) return fail('不能在這裡重設自己的密碼');
        if (pw.length < 6) return fail('密碼至少需要 6 個字元');
        return sha(salt + ':' + pw).then(function (h) {
          us[b.name].salt = salt; us[b.name].hash = h; localStorage.setItem('zodiac_users_preview', JSON.stringify(us));
          pvLog(d, b, '重設密碼', b.name, b.reason, '', '已設定新密碼（紀錄不保存密碼）'); pvSave(d); return { success: true };
        });
      case 'adminDeletePlayer':
        us = pvUsers(); if (!us[b.name] || PERMS[pvRole(b.name)]) return fail('不能刪除這個帳號');
        var arc = { 封存時間: new Date().toISOString(), 操作: b.username, account: { name: b.name }, wallet: lj(localStorage.getItem('zodiac_wallet_' + b.name)), save: { data: pvData(b.name) } };
        try { localStorage.setItem('zodiac_cloud_arc_' + b.name + '_' + pvStamp(), JSON.stringify(arc)); } catch (e) { return fail('瀏覽器空間不足，無法封存'); }
        Object.keys(pvData(b.name)).concat(['zodiac_wallet_' + b.name, 'zodiac_walletat_' + b.name]).forEach(function (k) { localStorage.removeItem(k); });
        delete us[b.name]; localStorage.setItem('zodiac_users_preview', JSON.stringify(us));
        pvLog(d, b, '刪除玩家帳號', b.name, b.reason, { 錢包: arc.wallet }, ''); pvSave(d); return { success: true };
      case 'adminStaff':
        return { success: true, staff: Object.keys(pvUsers()).filter(function (x) { return PERMS[pvRole(x)]; }).map(function (x) { return { name: x, role: pvRole(x), created: pvUsers()[x].createdAt || '', last: '' }; }) };
      case 'adminSetRole':
        nm = b.name; if (!pvUsers()[nm]) return fail('找不到這個帳號');
        if (!ROLES[b.role]) return fail('沒有這種身分');
        if (nm === b.username) return fail('不能修改自己的身分');
        if (nm === 'teacher') return fail('teacher 是預設的超級GM，不能修改');
        var oldR = pvRole(nm); localStorage.setItem('zodiac_role_' + nm, b.role);
        pvLog(d, b, '修改身分', nm, b.reason, ROLES[oldR], ROLES[b.role]); pvSave(d); return { success: true };
      case 'adminCreateStaff':
        us = pvUsers(); nm = String(b.name || '').trim();
        if (!/^[A-Za-z0-9_一-鿿]{2,16}$/.test(nm)) return fail('帳號需為 2-16 字（英文、數字、底線或中文）');
        if (String(b.password || '').length < 6) return fail('密碼至少需要 6 個字元');
        if (!PERMS[b.role]) return fail('請選擇管理員身分');
        if (us[nm]) return fail('此帳號已被使用');
        var s2 = crypto.randomUUID ? crypto.randomUUID() : uid();
        return sha(s2 + ':' + b.password).then(function (h) {
          us[nm] = { salt: s2, hash: h, data: {}, createdAt: new Date().toISOString() }; localStorage.setItem('zodiac_users_preview', JSON.stringify(us));
          localStorage.setItem('zodiac_role_' + nm, b.role); pvLog(d, b, '建立管理員帳號', nm, b.reason, '', ROLES[b.role]); pvSave(d); return { success: true };
        });
      case 'adminLogs': return { success: true, logs: d.logs };
      case 'adminBackups': return { success: true, backups: d.backups, auto: false };
      case 'adminXw': return fail('本機預覽模式沒有跨站世界：部署 GAS（含「星語跨站世界.gs」）後，在正式的 GM 管理中心查看');
      case 'xwQuests': return { success: true, preview: true, week: '', end: '', bound: false, staff: false, have: { ld: 0, st: 0, cl: 0 }, both: 0, list: [] };
      case 'xwQuestClaim': return fail('本機預覽模式沒有跨世界任務：部署 GAS（含「星語跨站世界.gs」）後才能領取');
      case 'xwMine': return { success: true, preview: true, worlds: { math: '數學世界', type: '英打世界' }, urls: { math: 'https://sindy1687.github.io/math-palaying/', type: 'https://sindy1687.github.io/gameplays-Engilsh/' }, list: [] };
      case 'adminDs': return fail('本機預覽模式沒有 Google 雲端硬碟：部署 GAS（含「星語雲端資料庫.gs」）後，在正式的 GM 管理中心測試');
      case 'adminBackup':
        var snap = { app: '星語魔法學院', at: new Date().toISOString(), by: b.username, kind: 'manual', sheets: { items: d.items, mails: d.mails, news: d.news, settings: d.settings }, saves: {}, wallets: {} };
        Object.keys(pvUsers()).forEach(function (x) { snap.saves[x] = { data: pvData(x) }; snap.wallets[x] = lj(localStorage.getItem('zodiac_wallet_' + x)); });
        var id = uid(), str = JSON.stringify(snap), info = { id: id, name: '手動備份_' + pvStamp() + '.json', url: '', size: str.length, at: snap.at, kind: 'manual' };
        try { localStorage.setItem('zodiac_cloud_bk_' + id, str); } catch (e) { return fail('瀏覽器空間不足，請先刪除舊備份'); }
        d.backups.unshift(info); d.backups.slice(5).forEach(function (x) { localStorage.removeItem('zodiac_cloud_bk_' + x.id); }); d.backups = d.backups.slice(0, 5);
        pvLog(d, b, '手動備份', info.name, b.reason, '', { 檔案: info.name, 大小: info.size }); pvSave(d); return { success: true, backup: info };
      case 'adminBackupInfo': case 'adminRestore':
        var sn = lj(localStorage.getItem('zodiac_cloud_bk_' + b.id)); if (!sn) return fail('找不到這份備份');
        if (b.action === 'adminBackupInfo') return { success: true, at: sn.at, by: sn.by, players: Object.keys(sn.saves || {}), items: (sn.sheets.items || []).length, news: (sn.sheets.news || []).length, mails: (sn.sheets.mails || []).length };
        if (!String(b.reason || '').trim()) return fail('請填寫還原原因');
        var PART = { shop: ['items', '商店商品'], news: ['news', '公告'], mail: ['mails', '訊息'], settings: ['settings', '系統設定'] };
        if (PART[b.part]) { d[PART[b.part][0]] = sn.sheets[PART[b.part][0]]; pvLog(d, b, '從備份還原' + PART[b.part][1], b.id, b.reason, '', { 備份時間: sn.at }); pvSave(d); return { success: true }; }
        if (b.part === 'player') {
          nm = b.name; if (!pvUsers()[nm]) return fail('目前沒有「' + nm + '」這個帳號'); if (!sn.saves[nm]) return fail('這份備份裡沒有「' + nm + '」的存檔');
          Object.keys(pvData(nm)).forEach(function (k) { localStorage.removeItem(k); });
          Object.keys(sn.saves[nm].data).forEach(function (k) { if (pvOwn(k, nm)) localStorage.setItem(k, sn.saves[nm].data[k]); });
          if (sn.wallets && sn.wallets[nm]) { localStorage.setItem('zodiac_wallet_' + nm, JSON.stringify(sn.wallets[nm])); localStorage.setItem('zodiac_walletat_' + nm, String(Date.now())); }
          pvLog(d, b, '從備份還原玩家', nm, b.reason, '', { 備份時間: sn.at }); pvSave(d); return { success: true };
        }
        return fail('請選擇要還原的項目');
      case 'adminTower': // 本機預覽：從這台電腦的玩家存檔讀試煉塔進度
        var twl = [];
        Object.keys(localStorage).forEach(function (k) {
          var mm = /^zodiac_cg_prog_(.+)$/.exec(k); if (!mm) return;
          try { var pg = JSON.parse(localStorage.getItem(k)) || {}, bt = Math.max(0, Math.min(100, +pg.tower || 0)); if (!bt && !pg.towerGot) return; twl.push({ name: mm[1], best: bt, got: Object.keys(pg.towerGot || {}).length, coin: 0, gem: 0, at: '', titles: [[10, '星光挑戰者'], [30, '元素征服者'], [50, '星塔守護者'], [70, '星辰支配者'], [90, '神域征服者'], [100, '星辰試煉之王']].filter(function (t) { return t[0] <= bt; }).map(function (t) { return t[1]; }) }); } catch (e) { }
        });
        twl.sort(function (a, c) { return c.best - a.best; });
        return { success: true, list: twl };
      case 'adminTowerSet':
        var twk = 'zodiac_cg_prog_' + String(b.name || ''), twp; try { twp = JSON.parse(localStorage.getItem(twk)); } catch (e) { twp = null; }
        if (!twp) return fail('找不到這個玩家的存檔');
        var twn = Math.round(+b.best); if (!(twn >= 0 && twn <= 100)) return fail('樓層要在 0～100 之間');
        twp.tower = twn; localStorage.setItem(twk, JSON.stringify(twp)); return { success: true, best: twn };
      case 'adminCfgGet': var cg = d.cfg || {}; return { success: true, draft: cg.draft || null, pub: cg.pub || { ver: 0 }, hist: (cg.hist || []).map(function (h) { return { id: h.id, name: h.name, at: h.at, size: JSON.stringify(h.data).length }; }) };
      case 'adminCfgSave': d.cfg = d.cfg || {}; d.cfg.draft = Object.assign({}, pvStudy(b.username) ? pvMerge(d.cfg.draft || d.cfg.pub, b.draft, b.username) : b.draft, { savedAt: new Date().toISOString(), savedBy: b.username }); pvSave(d); return { success: true, draft: d.cfg.draft };
      case 'adminImgList': return { success: true, images: (d.imgs || []).slice() };
      case 'adminImgUpload':
        if (!/^image\/(png|jpeg|webp|gif)$/.test(b.mime)) return fail('只能上傳 PNG、JPG、WebP、GIF 圖片');
        var im0 = { id: uid(), name: String(b.name || 'image').replace(/[<>]/g, '').slice(0, 60), url: 'data:' + b.mime + ';base64,' + b.data, size: Math.round(String(b.data).length * .75), at: new Date().toISOString(), by: b.username };
        d.imgs = [im0].concat(d.imgs || []); pvLog(d, b, '上傳圖片', im0.name, '', '', { 檔案: im0.name });
        try { pvSave(d); } catch (e) { d.imgs.shift(); return fail('這個瀏覽器的空間不夠了（本機預覽模式），請刪掉一些圖片或改用雲端模式'); }
        return { success: true, image: im0 };
      case 'adminImgDelete':
        var ix = (d.imgs || []).findIndex(function (x) { return x.id === b.id; }); if (ix < 0) return fail('找不到這張圖片');
        var iu = d.imgs[ix].url, used = [['正式版', (d.cfg || {}).pub], ['草稿', (d.cfg || {}).draft]].filter(function (x) { return x[1] && JSON.stringify(x[1]).indexOf(iu) >= 0; }).map(function (x) { return x[0]; });
        if (used.length) return fail('這張圖片還在' + used.join('和') + '裡使用，請先改掉再刪除');
        pvLog(d, b, '刪除圖片', d.imgs[ix].name, '', { 檔案: d.imgs[ix].name }, ''); d.imgs.splice(ix, 1); pvSave(d); return { success: true };
      case 'adminLearn': return { success: true, players: Object.keys(pvUsers()).filter(function (n) { return !PERMS[pvRole(n)] && (!b.name || b.name === n); }).map(function (n) {
        var c = lj(localStorage.getItem('zodiac_character_' + n)) || {}, pr = lj(localStorage.getItem('zodiac_cg_prog_' + n)) || {};
        return { name: n, charName: c.name || '', last: '', at: '', words: lj(localStorage.getItem('zodiac_cg_words_' + n)) || {}, wq: pr.wq || null };
      }) };
      case 'adminCfgPublish':
        if (!String(b.reason || '').trim()) return fail('請填寫發布原因');
        d.cfg = d.cfg || {}; var op = d.cfg.pub || { ver: 0 }, np = JSON.parse(JSON.stringify(b.draft || {})); delete np.savedAt; delete np.savedBy;
        var stOnly = pvStudy(b.username); if (stOnly) { np = pvMerge(op, np, b.username); delete np.ver; delete np.at; delete np.by; delete np.reason; }
        var cdf = cfDiff(op, np); if (!cdf.n) return fail('草稿和目前的正式版一樣，沒有需要發布的修改');
        var sc = sumCheck(np.summon); if (sc) return fail(sc);
        np.ver = Math.max(Date.now(), (+op.ver || 0) + 1); np.at = new Date().toISOString(); np.by = b.username; np.reason = b.reason;
        d.cfg.pub = np; d.cfg.draft = stOnly ? pvMerge(d.cfg.draft || np, np, b.username) : np; d.cfg.hist = [{ id: uid(), name: '正式版_' + pvStamp() + '.json', at: np.at, data: np }].concat(d.cfg.hist || []).slice(0, 20);
        pvLog(d, b, '發布遊戲設定', cdf.n + ' 項修改', b.reason, cdf.before, cdf.after);
        try { pvSave(d); } catch (e) { return fail('瀏覽器空間不足'); }
        return { success: true, pub: np, draft: d.cfg.draft };
      case 'adminCfgHist': var hh = ((d.cfg || {}).hist || []).find(function (h) { return h.id === b.id; }); return hh ? { success: true, cfg: hh.data } : fail('找不到這個版本');
      case 'adminSettings': return { success: true, settings: d.settings, auto: false };
      case 'adminSaveSettings':
        var os = d.settings; d.settings = { maint: !!b.settings.maint, msg: String(b.settings.msg || os.msg).slice(0, 200) };
        pvLog(d, b, '修改系統設定', '系統設定', b.reason, { 維護模式: os.maint, 維護訊息: os.msg }, { 維護模式: d.settings.maint, 維護訊息: d.settings.msg }); pvSave(d);
        return { success: true, settings: d.settings, auto: false };
      case 'adminSocial': case 'adminSocialSet': case 'adminSocialMute': case 'adminReportDo': case 'adminFriendCut': case 'adminSocSync': return fail('星語通訊錄要連上雲端後台才能使用');
      case 'adminMarket': case 'adminMarketSet': case 'adminMarketDown': case 'adminMarketBan': case 'adminMarketStall': case 'adminMarketBag': return fail('星辰交易所要連上雲端後台才能使用');
      case 'adminRank': case 'adminRankReview': case 'adminRankSet': return fail('排行榜要連上雲端後台才能使用（每位玩家的成績要集中在雲端比較）');
      case 'adminRwd': case 'adminRwdSave': case 'adminRwdRun': case 'adminRwdRetry': return fail('排行榜獎勵要連上雲端後台才能使用');
    }
    return fail('未知的動作');
  }
  /* 比較修改前後（和 GAS 的 diffSave 一樣） */
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function cardBrief(c) { return { uid: c.uid, cid: c.cid, lv: c.lv || 1, star: c.star || 0 }; }
  function diffSave(name, old, set) {
    var before = {}, after = {}, n = 0, tail = '_' + name;
    Object.keys(set).forEach(function (k) {
      var ov = old[k] == null ? undefined : old[k], nv = set[k] === null ? undefined : set[k];
      if (ov === nv) return;
      var key = k.replace(/^zodiac_/, ''); key = key.slice(0, key.length - tail.length);
      var po = lj(ov), pn = lj(nv), bb, aa;
      if (Array.isArray(po) && Array.isArray(pn) && po.concat(pn).every(function (x) { return x && typeof x === 'object' && x.uid != null; })) {
        var byId = function (L) { var m = {}; L.forEach(function (x) { m[x.uid] = x; }); return m; }, mo = byId(po), mn = byId(pn);
        bb = po.filter(function (x) { return !mn[x.uid]; }).map(cardBrief); aa = pn.filter(function (x) { return !mo[x.uid]; }).map(cardBrief);
        po.forEach(function (x) { var y = mn[x.uid]; if (y && JSON.stringify(x) !== JSON.stringify(y)) { bb.push(cardBrief(x)); aa.push(cardBrief(y)); } });
        if (!bb.length && !aa.length) return;
      } else if (isObj(po) && isObj(pn)) {
        bb = {}; aa = {};
        Object.keys(po).concat(Object.keys(pn)).forEach(function (x) { if (JSON.stringify(po[x] || 0) !== JSON.stringify(pn[x] || 0)) { bb[x] = po[x] === undefined ? 0 : po[x]; aa[x] = pn[x] === undefined ? 0 : pn[x]; } });
        if (!Object.keys(bb).length) return;
      } else {
        if (po !== null && JSON.stringify(po) === JSON.stringify(pn)) return;
        bb = ov === undefined ? '（無）' : (po !== null ? po : ov); aa = nv === undefined ? '（刪除）' : (pn !== null ? pn : nv);
      }
      before[key] = bb; after[key] = aa; n++;
    });
    return { before: before, after: after, n: n };
  }
  function call(action, data) {
    var s = session(), body = Object.assign({ action: action, username: s.username || user(), token: s.token || '' }, data || {});
    if (!url()) return Promise.resolve(local(body)).then(chk);
    return fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).then(chk);
    function chk(j) {
      if (!j || !j.success) {
        var msg = (j && j.message) || '雲端回應錯誤';
        if (GM && /登入已過期/.test(msg)) { localStorage.removeItem(GKEY); setTimeout(function () { gmLogin(msg); }, 0); }
        throw new Error(msg);
      }
      return j;
    }
  }

  /* ---------- 獎勵 ---------- */
  function rwName(k) { if (REWARD[k]) return REWARD[k]; if (/^cf:\d+$/.test(k)) return rwName('card:' + k.slice(3)).replace('卡牌：', '') + '的卡牌碎片'; var cm = /^card:(\d+)$/.exec(k); if (cm) { var cd = (window.CG && CG.cardList ? CG.cardList() : []).filter(function (x) { return String(x.id) === cm[1]; })[0]; return '卡牌：' + (cd ? cd.zh : '#' + cm[1]); } var it = itemList().find(function (x) { return x.k === k; }); return it ? it.zh : k; }
  function rwIcon(k) { return REWARD_IC[k] || (window.CG && CG.itemIcon ? CG.itemIcon(k) : ''); }
  function itemList() { return window.CG && CG.itemList ? CG.itemList() : []; }
  function rwHtml(list) {
    return (list || []).map(function (r) { var ic = rwIcon(r.k); return '<span class="mb-rw">' + (ic ? '<img src="' + ic + '" alt="">' : '🎁') + esc(rwName(r.k)) + ' ×' + fmt(r.n) + '</span>'; }).join('');
  }
  function grant(list) {
    (list || []).forEach(function (r) {
      var n = Math.max(0, parseInt(r.n, 10) || 0); if (!n) return;
      if (REWARD[r.k]) A().wallet.add(r.k, n, '郵件獎勵');
      else if (/^card:\d+$/.test(r.k)) { if (window.CG && CG.grantCard) CG.grantCard(r.k.slice(5), n); }
      else if (/^cf:\d+$/.test(r.k)) { if (window.CG && CG.grantFrag) CG.grantFrag(r.k.slice(3), n); }
      else if (window.CG && CG.grantItem) CG.grantItem(r.k, n);
    });
  }

  /* =====================================================================
     玩家：信箱 ＋ 公告
     ===================================================================== */
  var box = { mails: [], news: [], bc: [], got: {}, tab: 'mail', sel: null, loaded: false, err: '', busy: false, chk: {}, cfGo: null };
  function stKey() { return 'zodiac_mail_' + user(); }
  function st() { var s; try { s = JSON.parse(localStorage.getItem(stKey()) || 'null'); } catch (e) { } s = s || {}; s.read = s.read || {}; s.seen = s.seen || {}; s.bcs = s.bcs || {}; return s; }
  function stSave(s) { try { localStorage.setItem(stKey(), JSON.stringify(s)); } catch (e) { } seenPush(s); }
  /* 已讀跨裝置同步：/soc/seen/{自己}/m 信件、n 公告、b 系統；只有本人能讀寫 */
  var sy = { uid: '', done: {}, off: null };
  function seenPush(s) {
    if (GM || !sy.uid || !window.ZNotify || !ZNotify.live()) return; var o = {}, n = 0;
    [['m', s.read], ['n', s.seen], ['b', s.bcs]].forEach(function (p) { Object.keys(p[1]).forEach(function (id) { var k = p[0] + '/' + id; if (sy.done[k] || n >= 200 || !/^[\w-]{1,60}$/.test(id)) return; sy.done[k] = 1; o[k] = true; n++; if (p[0] !== 'b') ZNotify.read((p[0] === 'm' ? 'ml-' : 'nw-') + id); }); });
    if (n) ZNotify.state().db.ref('soc/seen/' + sy.uid).update(o).catch(function () { });
  }
  function seenSync(z) {
    if (sy.off) sy.off(); sy = { uid: '', done: {}, off: null }; if (z.old) return; var r = z.db.ref('soc/seen/' + z.uid), f = function (x) {
      var v = x.val() || {}, s = st(), ch = false; [['m', 'read'], ['n', 'seen'], ['b', 'bcs']].forEach(function (p) { Object.keys(v[p[0]] || {}).forEach(function (id) { sy.done[p[0] + '/' + id] = 1; if (!s[p[1]][id]) { s[p[1]][id] = 1; ch = true; } }); });
      sy.uid = z.uid; stSave(s); if (ch) { badge(); if (el('mbOv') && !el('mbOv').hidden) paint(); }
    }; r.on('value', f, function () { }); sy.off = function () { r.off('value', f); };
  }
  function unread() {
    var s = st();
    return box.mails.filter(function (m) { return !s.read[m.id] || (m.rewards && m.rewards.length && !box.got[m.id]); }).length +
      box.news.filter(function (n) { return !s.seen[n.id]; }).length + bcUnread(s);
  }
  function bcUnread(s) { return box.bc.filter(function (x) { return !/^gm_/.test(x.kind) && !s.bcs[x.id]; }).length; } // GM 上線／離線的通知不算未讀
  function bcFx() { return window.ZBroadcast ? window.ZBroadcast.prefs() : { anim: true, sound: true }; }
  function gmFrom(name) { return '<span class="mb-gmfrom">' + (window.ZBroadcast ? window.ZBroadcast.crown : '👑') + esc(name) + '</span>'; }
  function badge() {
    var b = document.querySelector('[data-todo="訊息"]'); if (!b) return;
    var n = user() ? unread() : 0, dot = b.querySelector('.mb-dot');
    if (!n) { if (dot) dot.remove(); return; }
    if (!dot) { dot = document.createElement('i'); dot.className = 'mb-dot'; b.appendChild(dot); }
    dot.textContent = n > 99 ? '99+' : n;
  }
  /* 信件即時層：連上 Firebase 時信件走 soc/mail/{星語ID} 即時推送，不用再叫 inbox 掃三張表；公告＋系統通知照樣走雲端 */
  var fbMail = { ref: null, uid: '', asked: false, deny: '' };
  function fbMailSt() { return !GM && window.ZSocial && ZSocial.fbState ? ZSocial.fbState() : null; }
  function mailOff() { if (fbMail.ref) { try { fbMail.ref.off(); } catch (e) { } } fbMail.ref = null; fbMail.uid = ''; }
  function mailOn(f) {
    if (fbMail.ref && fbMail.uid === f.uid) return;
    mailOff(); fbMail.uid = f.uid; fbMail.asked = false;
    var r = f.db.ref('soc/mail/' + f.uid); fbMail.ref = r;
    r.on('value', function (s) {
      var v = s.val(), mails = [], got = {}, now = Date.now();
      if (!v && !fbMail.asked) { fbMail.asked = true; call('mailSync', {}).catch(function () { }); } // 節點還沒建：叫雲端補建，建完監聽會再觸發
      Object.keys(v || {}).forEach(function (k) {
        var m = v[k] || {};
        var e = m.end ? day(m.end, true) : null; if (e && now > e.getTime()) return; // 過期的不顯示（跟雲端 liveMails 一樣）
        m.id = k; if (m.got) got[k] = 1; mails.push(m);
      });
      var keep = el('mbOv') && !el('mbOv').hidden && box.loaded ? box.mails.map(function (m) { return m.id; }) : null;
      mails.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      box.mails = mails; box.got = got;
      if (keep) box.mails.sort(function (a, b) { var ia = keep.indexOf(a.id), ib = keep.indexOf(b.id); return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib); });
      Object.keys(box.chk || {}).forEach(function (id) { if (!box.mails.some(function (m) { return m.id === id; })) delete box.chk[id]; });
      box.loaded = true; box.err = ''; badge();
      if (el('mbOv') && !el('mbOv').hidden) paint();
    }, function () { fbMail.deny = fbMail.uid; mailOff(); refresh(); }); // 安全規則擋下（還沒貼新規則）→ 退回 inbox 模式，這次連線不再重試
  }
  function refresh() {
    var u = user(); if (!u) { box.mails = []; box.news = []; box.bc = []; box.got = {}; mailOff(); badge(); return Promise.resolve(); }
    var f = fbMailSt(); if (f && (fbMail.deny === f.uid || (f.feat && f.feat.mail === false))) f = null; // 信箱鏡像被管理員暫停時退回 inbox
    if (f) { // 即時層模式：信走 Firebase，這裡只更新公告＋系統通知
      mailOn(f);
      return call('newsIn').then(function (j) {
        if (user() !== u) return;
        box.news = (j.news || []).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
        box.bc = j.bc || []; box.err = ''; badge(); popNews();
        if (el('mbOv') && !el('mbOv').hidden) paint();
      }).catch(function (e) { box.err = e.message; badge(); if (el('mbOv') && !el('mbOv').hidden) paint(); });
    }
    mailOff();
    if (window.ZSocial && ZSocial.fbReady) ZSocial.fbReady().then(function () { if (fbMailSt()) refresh(); }); // 連線還在路上，連好就換即時層模式
    return call('inbox').then(function (j) {
      if (user() !== u) return;
      var keep = el('mbOv') && !el('mbOv').hidden && box.loaded ? box.mails.map(function (m) { return m.id; }) : null; // 信箱開著時維持目前順序，新信放最上面，不會一直跳
      box.mails = (j.mails || []).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      box.news = (j.news || []).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      box.bc = j.bc || [];
      box.got = {}; (j.got || []).forEach(function (id) { box.got[id] = 1; });
      if (keep) box.mails.sort(function (a, b) { var ia = keep.indexOf(a.id), ib = keep.indexOf(b.id); return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib); }); else sortMails();
      Object.keys(box.chk || {}).forEach(function (id) { if (!box.mails.some(function (m) { return m.id === id; })) delete box.chk[id]; });
      box.loaded = true; box.err = ''; badge(); popNews();
      if (el('mbOv') && !el('mbOv').hidden) paint();
    }).catch(function (e) { box.err = e.message; badge(); if (el('mbOv') && !el('mbOv').hidden) paint(); });
  }
  function popNews() { // 標記「登入時跳出」的公告：每則只自動跳一次
    var s = st(), n = box.news.find(function (x) { return x.pop && !s.seen[x.id]; });
    if (!n || (el('mbOv') && !el('mbOv').hidden)) return;
    openBox('news', n.id);
  }
  /* 信箱畫面（紫金魔法學院＋羊皮紙書信）：信件可勾選、全選、一鍵領取、刪除已領取、單封刪除；
     獎勵還沒領的信不能刪；刪除記在雲端「信件刪除」表（只影響自己，GM 仍看得到寄送、領取、刪除紀錄）；公告與系統通知不能刪，可以全部標為已讀 */
  var MB_IMG = 'assets/mail/';
  function hasRw(m) { return !!(m && m.rewards && m.rewards.length); }
  function canDel(m) { return !!m && (!hasRw(m) || !!box.got[m.id]); }
  function isRank(m) { return /排行/.test((m.title || '') + (m.fromName || '')); }
  function sortMails() { // 未領取獎勵 → 未讀 → 新到舊
    var s = st();
    box.mails.sort(function (a, b) {
      var ka = (hasRw(a) && !box.got[a.id] ? 0 : 2) + (s.read[a.id] ? 1 : 0), kb = (hasRw(b) && !box.got[b.id] ? 0 : 2) + (s.read[b.id] ? 1 : 0);
      return ka - kb || String(b.at).localeCompare(String(a.at));
    });
  }
  function ensureBox() {
    if (el('mbOv')) return;
    var d = document.createElement('div'); d.id = 'mbOv'; d.className = 'mb-ov'; d.hidden = true;
    d.innerHTML = '<div class="mb-box mb2" role="dialog" aria-label="星語信箱"><span class="mb-sky" aria-hidden="true"></span><header class="mb-hd"><img class="mb-hdic" src="' + MB_IMG + 'mb-env.webp" alt=""><h3><img src="' + MB_IMG + 'mb-title.webp" alt="星語信箱"></h3>' +
      '<button class="mb-x" aria-label="關閉"></button></header>' +
      '<div class="mb-tabs"><button data-t="mail"></button><button data-t="news"></button><button data-t="sys"></button></div>' +
      '<div class="mb-frame"><div class="mb-main"><div class="mb-side"><div class="mb-tools"></div><div class="mb-lcol"><div class="mb-list"></div><div class="mb-foot"></div></div></div><div class="mb-view"></div></div></div>' +
      '<span class="mb-fr" aria-hidden="true"></span><span class="mb-orn t" aria-hidden="true"></span><span class="mb-orn b" aria-hidden="true"></span>' +
      '<div class="mb-cf" hidden></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('.mb-x')) return closeBox();
      if (e.target.closest('.mb-cf-no')) return cfClose();
      if (e.target.closest('.mb-cf-ok')) { var f = box.cfGo; cfClose(); if (f) f(); return; }
      if (e.target.closest('.mb-cf')) return;
      var t = e.target.closest('[data-t]'); if (t) { box.tab = t.dataset.t; box.sel = null; box.chk = {}; return paint(); }
      if (e.target.closest('.mb-ck')) return; // 勾選框由 change 事件處理
      var it = e.target.closest('[data-id]'); if (it) { box.sel = it.dataset.id; return paint(); }
      if (e.target.closest('.mb-claim')) return claim(box.sel);
      if (e.target.closest('.mb-all')) return claimAll();
      if (e.target.closest('.mb-delone')) return delAsk([box.sel]);
      if (e.target.closest('.mb-delsel')) return delAsk(Object.keys(box.chk));
      if (e.target.closest('.mb-delgot')) return delAsk(box.mails.filter(function (m) { return hasRw(m) && box.got[m.id]; }).map(function (m) { return m.id; }), true);
      if (e.target.closest('.mb-readall')) return readAll();
    });
    d.addEventListener('keydown', function (e) { var it = e.target.closest && e.target.closest('.mb-it[data-id]'); if (it && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('.mb-ck')) { e.preventDefault(); box.sel = it.dataset.id; paint(); } });
    d.addEventListener('change', function (e) {
      var k = e.target.dataset && e.target.dataset.fx; if (k && window.ZBroadcast) return window.ZBroadcast.setPref(k, e.target.checked);
      if (e.target.dataset.ck) { if (e.target.checked) box.chk[e.target.dataset.ck] = 1; else delete box.chk[e.target.dataset.ck]; return paint(); }
      if (e.target.hasAttribute('data-ckall')) { box.chk = {}; if (e.target.checked) box.mails.forEach(function (m) { if (canDel(m)) box.chk[m.id] = 1; }); return paint(); }
    });
  }
  /* 電腦版照站長設計圖的尺寸（1881×836）排版，再依視窗等比例縮放；比較方的視窗把信箱加高，900px 以下用手機版面（不縮放） */
  function mbFit() {
    var d = el('mbOv'); if (!d || d.hidden) return;
    var w = window.innerWidth, h = window.innerHeight, b = d.querySelector('.mb-box');
    if (w <= 900) { b.style.cssText = ''; return; }
    var z = Math.min(1.5, Math.max(.62, Math.min((w - 20) / 1881, (h - 20) / 836)));
    b.style.zoom = z; b.style.setProperty('--mw', Math.min(1881, (w - 20) / z) + 'px'); b.style.setProperty('--mh', Math.min(w / h < 1.6 ? 1040 : 836, (h - 20) / z) + 'px');
  }
  window.addEventListener('resize', mbFit);
  function mbFont() { // 標題用的明體字：第一次開信箱才載入；載不到就用電腦內建的字
    if (el('mbFont')) return;
    var l = document.createElement('link'); l.id = 'mbFont'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700&display=swap'; document.head.appendChild(l);
  }
  function openBox(tab, id) { ensureBox(); mbFont(); box.tab = tab || box.tab; box.sel = id || null; box.shown = null; box.chk = {}; cfClose(); sortMails(); el('mbOv').hidden = false; mbFit(); paint(); refresh(); }
  function closeBox() { if (el('mbOv')) el('mbOv').hidden = true; badge(); }
  function cfClose() { var c = el('mbOv') && el('mbOv').querySelector('.mb-cf'); if (c) { c.hidden = true; c.innerHTML = ''; } box.cfGo = null; }
  function delAsk(ids, gotOnly) { // 刪除確認視窗
    ids = ids.filter(function (id) { return canDel(box.mails.find(function (m) { return m.id === id; })); });
    if (!ids.length) return toast(gotOnly ? '沒有已領取的信件可以刪除' : '獎勵還沒領取的信件不能刪除');
    var c = el('mbOv').querySelector('.mb-cf');
    c.innerHTML = '<div class="mb-cfbox" role="alertdialog" aria-labelledby="mbCfT"><img src="' + MB_IMG + 'mb-env.webp" alt=""><h4 id="mbCfT">確認刪除信件</h4>' +
      '<p>確定要刪除' + (ids.length > 1 ? '這 ' + ids.length + ' 封' : '這封') + (gotOnly ? '已領取的' : '') + '信件嗎？</p><small>刪除後無法復原，已領取的獎勵不受影響。</small>' +
      '<div class="mb-cfbtn"><button class="mb-cf-no">取消</button><button class="mb-cf-ok">確認刪除</button></div></div>';
    c.hidden = false; box.cfGo = function () { delMails(ids); };
    c.querySelector('.mb-cf-no').focus();
  }
  function delMails(ids) {
    if (box.busy) return; var owner = user(); box.busy = true; paint();
    call('mailDel', { ids: ids }).then(function (j) {
      if(user() !== owner)return;
      var deleted = Array.isArray(j.deleted) ? j.deleted : [], gone = {}; deleted.forEach(function (id) { gone[id] = 1; delete box.chk[id]; });
      if(window.ZNotify && ZNotify.removeMails) ZNotify.removeMails(deleted, owner);
      box.mails = box.mails.filter(function (m) { return !gone[m.id]; });
      if (gone[box.sel]) box.sel = null;
      toast('🗑 已刪除 ' + Object.keys(gone).length + ' 封信件');
    }).catch(function (e) { toast('⚠️ ' + e.message); return refresh(); })
      .then(function () { box.busy = false; paint(); });
  }
  function readAll() {
    var s = st();
    if (box.tab === 'news') box.news.forEach(function (n) { s.seen[n.id] = 1; });
    else if (box.tab === 'sys') box.bc.forEach(function (x) { s.bcs[x.id] = 1; });
    else box.mails.forEach(function (m) { s.read[m.id] = 1; });
    stSave(s); paint(); toast('✓ 已全部標為已讀');
  }
  function tabCount(t, s) {
    return t === 'mail' ? box.mails.filter(function (m) { return !s.read[m.id] || (hasRw(m) && !box.got[m.id]); }).length : t === 'sys' ? bcUnread(s) : box.news.filter(function (x) { return !s.seen[x.id]; }).length;
  }
  function mdstr(iso) { return dstr(iso).split(' ')[0]; }
  function DOT(t) { return '<i class="mb-pt' + (t ? ' on" title="' + t + '" aria-label="' + t + '"' : '"') + '></i>'; }
  function mbHead(ic, title, from, at, extra) { // 閱讀區上方：圖示＋標題、寄件者＋日期
    return '<h4>' + ic + '<span>' + esc(title || '(無標題)') + '</span></h4><div class="mb-meta"><span class="fe" aria-hidden="true"></span><span class="fr">寄件者：' + from + '</span>' + (extra || '') + '<time title="' + dstr(at) + '">' + mdstr(at) + '</time></div>';
  }
  function paint() { // 同一封信重畫（領取、勾選、背景更新）時留在原本捲到的位置；換一封信才回到最上面
    var ov = el('mbOv'); if (!ov) return;
    var p = ov.querySelector('.mb-paper'), top = p ? p.scrollTop : 0, was = box.shown;
    paintBox(ov); box.shown = box.tab + ':' + box.sel;
    p = ov.querySelector('.mb-paper'); if (p && top && was === box.shown) p.scrollTop = top;
  }
  function mbFrom(m) { return m.fromName || '老師'; } // 信件列表和內頁都用這一個
  function paintBox(ov) {
    var s = st(), tab = box.tab, sys = tab === 'sys', mail = tab === 'mail', list = mail ? box.mails : sys ? box.bc : box.news;
    box.chk = box.chk || {};
    if (!box.sel && list.length) box.sel = list[0].id;
    var cur = list.find(function (x) { return x.id === box.sel; });
    if (cur) { if (mail) s.read[cur.id] = 1; else if (sys) s.bcs[cur.id] = 1; else s.seen[cur.id] = 1; stSave(s); }
    ov.querySelectorAll('.mb-tabs button').forEach(function (b) {
      var t = b.dataset.t, n = tabCount(t, s);
      b.className = tab === t ? 'on' : ''; b.innerHTML = '<span class="ti ti-' + t + '" aria-hidden="true"></span>' + (t === 'mail' ? '信件' : t === 'sys' ? '系統' : '公告') + (n ? '<i>' + n + '</i>' : '');
    });
    var nChk = Object.keys(box.chk).length, delAble = box.mails.filter(canDel), gotN = box.mails.filter(function (m) { return hasRw(m) && box.got[m.id]; }).length;
    var canAll = box.mails.some(function (m) { return hasRw(m) && !box.got[m.id]; });
    ov.querySelector('.mb-tools').innerHTML = mail ?
      '<label class="mb-ckall"><input type="checkbox" data-ckall' + (delAble.length && nChk === delAble.length ? ' checked' : '') + (delAble.length ? '' : ' disabled') + '>全選</label><i class="mb-sep"></i>' +
      '<button class="mb-tb mb-all"' + (canAll && !box.busy ? '' : ' disabled') + '><span class="tic dl"></span>一鍵領取</button>' +
      (nChk ? '<button class="mb-tb red mb-delsel"' + (box.busy ? ' disabled' : '') + '><span class="tic tr"></span>刪除選取（' + nChk + '）</button>' :
        '<button class="mb-tb mb-delgot"' + (gotN && !box.busy ? '' : ' disabled') + '><span class="tic tr"></span>刪除已領取</button>') :
      '<button class="mb-tb mb-readall"' + (tabCount(tab, s) ? '' : ' disabled') + '>✓ 全部標為已讀</button><span class="mb-tip">' + (sys ? '系統通知保留最近 30 天' : '全服公告不能刪除，可以標記為已讀') + '</span>';
    var Zb = window.ZBroadcast;
    ov.querySelector('.mb-list').innerHTML = list.length ? list.map(function (x) {
      var on = x.id === box.sel, newish = mail ? !s.read[x.id] : sys ? (!s.bcs[x.id] && !/^gm_/.test(x.kind)) : !s.seen[x.id], st0 = '', ic;
      if (mail) {
        st0 = hasRw(x) ? (box.got[x.id] ? '<img class="mb-ok" src="' + MB_IMG + 'check.webp" alt="已領取" title="已領取">' : DOT('獎勵還沒領取')) : DOT(newish && '未讀');
        ic = '<img class="ic" src="' + MB_IMG + 'mb-env.webp" alt="">';
      } else if (sys) { ic = '<span class="ic nb sb k-' + esc(String(x.kind || 'msg').replace(/[^a-z_]/g, '')) + '">' + (Zb ? Zb.icon(x.kind) : '📡') + '</span>'; st0 = !newish && /^gm_/.test(x.kind) ? '<em class="mb-st gmk">GM</em>' : DOT(newish && '未讀'); }
      else { ic = '<span class="ic nb' + (x.pop ? ' pin' : '') + '"><span class="ti ti-news"></span></span>'; st0 = DOT(newish && '未讀'); }
      return '<div class="mb-it' + (on ? ' on' : '') + (newish ? ' new' : '') + '" data-id="' + esc(x.id) + '" role="button" tabindex="0" aria-current="' + on + '">' +
        (mail ? '<label class="mb-ck" title="' + (canDel(x) ? '勾選' : '獎勵還沒領取，不能刪除') + '"><input type="checkbox" data-ck="' + esc(x.id) + '"' + (box.chk[x.id] ? ' checked' : '') + (canDel(x) ? '' : ' disabled') + ' aria-label="勾選：' + esc(x.title || '') + '"></label>' : '') +
        ic + '<span class="tx"><b>' + (sys && x.rw ? '<em class="mb-pin gift">獎勵</em>' : '') + (!mail && !sys && x.pop ? '<em class="mb-pin">重要</em>' : '') + esc(x.title || '(無標題)') + '</b><small title="' + dstr(x.at) + '">' + mdstr(x.at) + '</small>' + (mail ? '<span class="mb-from">' + esc(mbFrom(x)) + '</span>' : '') + '</span>' + st0 + '</div>';
    }).join('') : '<p class="mb-empty"><img src="' + MB_IMG + 'mb-env.webp" alt="">' + (box.err ? '⚠️ ' + esc(box.err) : box.loaded ? (mail ? '目前沒有信件' : sys ? '目前沒有系統通知' : '目前沒有公告') : '讀取中…') + '</p>';
    ov.querySelector('.mb-foot').innerHTML = '<span class="fe" aria-hidden="true"></span>共 ' + list.length + (mail ? ' 封信件' : sys ? ' 則通知' : ' 則公告');
    var v = ov.querySelector('.mb-view');
    if (sys) { paintSysView(v, cur); badge(); return; }
    if (!cur) { v.innerHTML = '<div class="mb-none"><img src="' + MB_IMG + 'mb-env.webp" alt=""><p>點左邊的信件來閱讀</p></div>'; badge(); return; }
    if (!mail) { paintNewsView(v, cur); badge(); return; }
    var got = !!box.got[cur.id], rw = mail && hasRw(cur), gm = /^星辰管理者/.test(cur.fromName || '');
    v.innerHTML = '<div class="mb-paper" tabindex="0" role="region" aria-label="信件閱讀區">' + mbHead('<img class="tro" src="' + MB_IMG + (isRank(cur) ? 'mb-trophy' : 'mb-env') + '.webp" alt="">', cur.title, gm ? gmFrom(mbFrom(cur)) : esc(mbFrom(cur)), cur.at, cur.end ? '<span class="due">期限到 ' + esc(cur.end) + '</span>' : '') +
      '<div class="mb-body">' + esc(cur.body || '').replace(/\n/g, '<br>') + '</div>' +
      (rw ? '<div class="mb-gift"><b><span class="tic gf"></span>附件獎勵</b><div class="mb-gl' + (cur.rewards.length > 2 ? ' many' : '') + '">' + mbRw(cur.rewards) + '</div></div>' : '') +
      '<div class="mb-vf">' + (!rw ? '' : got ? '<span class="mb-done"><img src="' + MB_IMG + 'check.webp" alt="">獎勵已領取</span>' : '<button class="mb-claim"' + (box.busy ? ' disabled>領取中…' : '>領取獎勵') + '</button>') +
      '<button class="mb-delone"' + (canDel(cur) ? (box.busy ? ' disabled' : '') : ' disabled title="獎勵還沒領取，不能刪除"') + '><span class="tic tr"></span>刪除信件</button></div></div>';
    badge();
  }
  function mbRw(list) { // 附件：圖示方框＋名稱 ×數量（星鑽、金幣用設計圖的圖示）
    var own = { starGem: 'mb-gem', starCoin: 'mb-coin' };
    return (list || []).map(function (r) { var ic = own[r.k] ? MB_IMG + own[r.k] + '.webp' : rwIcon(r.k); return '<span class="mb-rw"><i class="' + (own[r.k] ? 'own' : '') + '">' + (ic ? '<img src="' + ic + '" alt="">' : '🎁') + '</i>' + esc(rwName(r.k)) + ' ×' + fmt(r.n) + '</span>'; }).join('');
  }
  function paintNewsView(v, cur) { // 公告：羊皮紙＋活動期間（全服公告不能刪除，打開就算已讀）
    var td = new Date(), today = td.getFullYear() + '-' + String(td.getMonth() + 1).padStart(2, '0') + '-' + String(td.getDate()).padStart(2, '0');
    var st1 = cur.start && today < cur.start ? ['soon', '即將開始'] : cur.end && today > cur.end ? ['over', '已結束'] : ['on', '進行中'];
    v.innerHTML = '<div class="mb-paper" tabindex="0" role="region" aria-label="信件閱讀區">' + mbHead('<span class="nb big' + (cur.pop ? ' pin' : '') + '"><span class="ti ti-news"></span></span>', cur.title, '星語魔法學院', cur.at, cur.pop ? '<em class="mb-pin">重要公告</em>' : '') +
      '<div class="mb-body">' + esc(cur.body || '').replace(/\n/g, '<br>') + '</div>' +
      (cur.start || cur.end ? '<div class="mb-gift mb-period"><b><span class="cal" aria-hidden="true"></span>活動期間</b><div class="mb-grow"><span class="mb-rw">' + esc((cur.start || '即日起').replace(/-/g, '/')) + ' ～ ' + esc((cur.end || '另行通知').replace(/-/g, '/')) + '</span><i class="mb-gsep"></i><span class="mb-pst ' + st1[0] + '">' + st1[1] + '</span></div></div>' : '') +
      '<div class="mb-vf"><span class="mb-readmark"><img src="' + MB_IMG + 'check.webp" alt="">已讀・全服公告不能刪除</span></div></div>';
  }
  var SYS_KIND = { gm_on: 'GM 上線', gm_off: 'GM 離線', gm_st: 'GM 狀態', maint: '系統維護', msg: '世界廣播', notice: '公告', reward: '獎勵發送', event: '活動', shop: '商店', summon: '召喚', guild: '公會', boss: '魔王', task: '任務' };
  function paintSysView(v, cur) { // 系統頻道：GM 降臨、世界廣播的紀錄（最近 30 天）＋本機通知設定
    var Zb = window.ZBroadcast, fx = bcFx(), k = cur ? String(cur.kind || 'msg').replace(/[^a-z_]/g, '') : '';
    var set = '<div class="mb-gift mb-bcset2"><b><span class="ti ti-sys" aria-hidden="true"></span>通知設定</b><small class="mb-only">只影響這台裝置</small><div class="mb-sw">' +
      '<label><input type="checkbox" data-fx="anim"' + (fx.anim ? ' checked' : '') + '><span class="tg"></span>魔法動畫特效</label>' +
      '<label><input type="checkbox" data-fx="sound"' + (fx.sound ? ' checked' : '') + '><span class="tg"></span>提示音效</label></div></div>';
    v.innerHTML = '<div class="mb-paper" tabindex="0" role="region" aria-label="信件閱讀區">' + (cur ? mbHead('<span class="nb big sb k-' + k + '">' + (Zb ? Zb.icon(cur.kind) : '📡') + '</span>', cur.title, cur.gm ? gmFrom('星辰管理者・' + cur.gm) : '星語魔法學院', cur.at, '<em class="mb-kind">' + esc(SYS_KIND[k] || '系統通知') + '</em>') +
      '<div class="mb-bcbody c-' + esc(cur.color || 'purple') + '">' + esc(cur.body || '').replace(/\n/g, '<br>') + '</div>' +
      (cur.rw ? '<p class="mb-rwtip"><img src="' + MB_IMG + 'mb-env.webp" alt="">這則廣播的獎勵已經寄到「信件」，記得去領取喔！</p>' : '') :
      '<div class="mb-none"><img src="' + MB_IMG + 'mb-env.webp" alt=""><p>目前沒有系統通知</p></div>') + set + '</div>';
  }
  /* 領取：先把錢包同步到雲端，再由雲端確認沒領過、把貨幣加進雲端錢包；道具在本機發放（box.busy 防止連點重複領取） */
  function claimIds(ids) {
    ids = ids.filter(function (id) { var m = box.mails.find(function (x) { return x.id === id; }); return hasRw(m) && !box.got[id]; });
    if (!ids.length || box.busy) return;
    box.busy = true; paint();
    var c = A().cloud, cloud = !!(c && c.on);
    Promise.resolve(cloud ? c.flush() : null)
      .then(function () { return call('claim', { ids: ids, wallet: A().wallet.get() }); })
      .then(function (j) {
        var s = st(); (j.claimed || []).forEach(function (id) { box.got[id] = 1; s.read[id] = 1; }); stSave(s);
        var rws = j.rewards || [];
        if (cloud && j.wallet) c.setWallet(j.wallet, j.at); // 貨幣：雲端已經加好
        grant(rws.filter(function (r) { return !(cloud && j.wallet && REWARD[r.k]); }));
        if (cloud && c.upload) c.upload('郵件獎勵'); // 道具獎勵馬上存到雲端
        var n = (j.claimed || []).length;
        if (window.AM) AM.fx('reward'); toast(n > 1 ? '🎁 已領取 ' + n + ' 封信件的獎勵' : '🎁 領取成功：' + rws.map(function (r) { return rwName(r.k) + ' ×' + fmt(r.n); }).join('、'));
      })
      .catch(function (e) { toast('⚠️ ' + e.message); return refresh(); })
      .then(function () { box.busy = false; paint(); });
  }
  function claim(id) { claimIds([id]); }
  function claimAll() { claimIds(box.mails.map(function (m) { return m.id; })); }

  /* =====================================================================
     GM 管理中心
     ===================================================================== */
  var tc = { tab: 'dash', prefill: null, items: [], mails: [], news: [], rw: [], dirty: false, loaded: false };
  var NAV = [ // [分頁, 圖示, 名稱, 還沒做的話：第幾階段]
    ['總覽', [['dash', '📊', '儀表板'], ['online', '🟢', '在線監控']]],
    ['玩家', [['players', '👥', '玩家管理'], ['xw', '🌐', '跨站世界'], ['tk', '📮', '客服回報'], ['mail', '✉️', '郵件與獎勵'], ['news', '📢', '公告管理'], ['broadcast', '📡', '世界廣播'], ['econ', '💰', '貨幣管理'], ['rank', '🏆', '排行榜'], ['titles', '🎖️', '稱號管理'], ['rwd', '🎁', '排行榜獎勵'], ['social', '💬', '社交管理'], ['market', '🏪', '交易所管理']]],
    ['遊戲內容', [['shop', '🛍️', '商店管理'], ['exchange', '💱', '貨幣兌換所'], ['cards', '🃏', '卡牌管理'], ['items', '🎒', '道具管理'], ['summon', '🔮', '召喚管理'], ['stages', '🗺️', '關卡與怪物'], ['tower', '🗼', '星座試煉塔管理'], ['matst', '💎', '星辰素材關卡管理'], ['events', '🎉', '活動中心管理'], ['wb', '🐲', '世界王管理'], ['guild', '🏰', '公會管理'], ['battle', '⚔️', '戰鬥設定']]],
    ['學習', [['cls', '🏫', '班級學習管理'], ['words', '📖', '教材管理'], ['quiz', '📝', '題庫管理'], ['read', '📚', '閱讀管理'], ['park', '🎡', '遊樂園管理'], ['party', '🎤', '星語同樂會'], ['world', '🗺️', '星語大陸'], ['cafe', '☕', '魔法咖啡館'], ['learn', '📈', '學習紀錄']]],
    ['美術', [['images', '🖼️', '圖片管理'], ['layout', '📐', '版面管理']]],
    ['系統', [['staff', '🔐', '帳號權限'], ['logs', '📜', '操作紀錄'], ['backup', '💾', '備份與還原'], ['settings', '⚙️', '系統設定'], ['save', '☁️', '雲端存檔'], ['rt', '⚡', '即時層（Firebase）'], ['fb', '📈', 'Firebase 用量']]]
  ];
  function navName(t) { var n = ''; NAV.forEach(function (g) { g[1].forEach(function (x) { if (x[0] === t) n = x[1] + ' ' + x[2]; }); }); return n; }
  function ensureTc() {
    if (el('tcOv')) return;
    var d = document.createElement('div'); d.id = 'tcOv'; d.className = 'tc-ov gm'; d.hidden = true;
    d.innerHTML = '<aside class="gm-side"><div class="gm-brand"><img src="assets/cg/top-logo-emblem.png" alt=""><div><b>星語魔法學院</b><small>GM 管理中心</small></div></div><nav class="gm-nav"></nav></aside>' +
      '<main class="gm-main"><header class="gm-top"><h2 class="gm-title"></h2><span class="tc-mode"></span><span class="gm-who"></span><button class="gm-stpill" type="button" hidden title="切換 GM 狀態"></button>' +
      '<a class="gm-link" href="index.html" target="_blank" rel="noopener">🌐 預覽網站</a><button class="gm-out" type="button">登出</button></header><div class="tc-body"></div></main>';
    document.body.appendChild(d);
    d.querySelector('.gm-stpill').addEventListener('click', function () { var me = this._me; if (me) gmStPicker(me, function (m) { gmPill(m); if (tc.tab === 'broadcast') { bcs.j = null; tcPaint(); } }); });
    d.querySelector('.gm-out').addEventListener('click', function () { if ((tc.dirty || (pl.cur && pl.e && pl.e.dirty)) && !confirm('還沒儲存，確定要登出嗎？')) return; localStorage.removeItem(GKEY); d.remove(); gmLogin('已登出'); });
    d.querySelector('.gm-nav').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]'); if (!b) return;
      if (b.dataset.stage) return toast('「' + b.dataset.name + '」會在第 ' + b.dataset.stage + ' 階段加入');
      go(b.dataset.tab);
    });
    d.querySelector('.tc-body').addEventListener('click', function (e) { var g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); } });
  }
  function go(tab) {
    if ((tc.dirty || (pl.cur && pl.e && pl.e.dirty)) && !confirm('還沒儲存，確定要離開這一頁嗎？')) return;
    tc.dirty = false; if (pl.e) pl.e.dirty = false;
    if (tab !== 'players') pl.cur = null;
    tc.tab = tab; tcPaint();
  }
  function openTc(tab) {
    tab = typeof tab === 'string' ? tab : '';
    if (!GM) { // 遊戲裡：開啟獨立的 GM 管理中心（帶著目前的登入）
      if (!isTeacher()) return toast('只有管理員帳號可以使用');
      var s = session(); localStorage.setItem(GKEY, JSON.stringify({ username: s.username, token: s.token, role: pvRole(s.username) }));
      var w = window.open('gm.html' + (tab ? '#' + tab : ''), 'zodiac_gm'); if (!w) location.href = 'gm.html' + (tab ? '#' + tab : '');
      return;
    }
    ensureTc(); el('tcOv').hidden = false; tc.dirty = false; tc.loaded = false;
    el('tcOv').querySelector('.tc-mode').innerHTML = url() ? '<em class="on">☁️ 雲端模式</em>' : '<em>💻 本機預覽模式（只存在這個瀏覽器）</em>';
    el('tcOv').querySelector('.gm-who').textContent = '👤 ' + user() + '（' + (ROLES[myRole()] || '') + '）';
    if (url()) call('gmStatus', {}).then(function (j) { gmPill(j.me); }).catch(function () { });
    el('tcOv').querySelector('.gm-nav').innerHTML = NAV.map(function (g) {
      var its = g[1].filter(function (x) { return x[3] || canTab(x[0]); }); if (!its.length) return '';
      return '<div class="gm-grp">' + g[0] + '</div>' + its.map(function (x) {
        return '<button type="button" data-tab="' + x[0] + '"' + (x[3] ? ' data-stage="' + x[3] + '" data-name="' + x[2] + '" class="soon"' : '') + '><span>' + x[1] + '</span>' + x[2] + (x[3] ? '<i>第' + x[3] + '階段</i>' : '') + '</button>';
      }).join('');
    }).join('');
    if (GM && location.hash === '#tk' && canTab('tk')) tc.tab = 'tk'; // 首頁「客服回報」按鈕直接開這一頁
    if (!canTab(tc.tab)) tc.tab = 'dash';
    tcPaint();
  }
  function tcBody(h) { el('tcOv').querySelector('.tc-body').innerHTML = h; }
  function needList(fn) { // 商店／訊息／公告的資料：第一次進去時才讀
    if (tc.loaded) return fn();
    tcBody('<p class="tc-wait">讀取中…</p>');
    call('adminList').then(function (j) {
      tc.items = Array.isArray(j.items) && j.items.length ? j.items.map(normRow) : defaults();
      tc.mails = j.mails || []; tc.news = j.news || []; tc.ncls = j.cls || []; tc.nsc = !!j.scoped; tc.loaded = true; fn();
    }).catch(function (e) { tcBody('<p class="tc-err">⚠️ 讀取失敗：' + esc(e.message) + '</p>'); });
  }
  function defaults() { return ((window.WISH_SHOP && WISH_SHOP.items) || []).map(normRow); }
  function normRow(r) {
    var o = {}; SHOP_HEAD.forEach(function (h) { o[h[0]] = r[h[0]] == null ? '' : r[h[0]]; });
    o.cur = /gem|鑽/i.test(o.cur) ? 'gem' : 'coin';
    o.limit = /day|天|日/.test(o.limit) ? 'day' : /week|週|周/.test(o.limit) ? 'week' : /once|一次|永久/.test(o.limit) ? 'once' : '';
    o.on = !(r.on === false || /^(false|否|no|0|下架)$/i.test(String(r.on)));
    o.n = o.n || 1; return o;
  }
  function itemOptions(sel) {
    var opts = '<option value="tix"' + (sel === 'tix' ? ' selected' : '') + '>星願券</option>', cat = '';
    itemList().forEach(function (it) {
      if (it.cat !== cat) { opts += (cat ? '</optgroup>' : '') + '<optgroup label="' + esc(it.cat) + '">'; cat = it.cat; }
      opts += '<option value="' + it.k + '"' + (sel === it.k || sel === it.zh ? ' selected' : '') + '>' + esc(it.zh) + '</option>';
    });
    return opts + (cat ? '</optgroup>' : '');
  }
  function tcPaint() {
    var ov = el('tcOv');
    ov.querySelectorAll('.gm-nav [data-tab]').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === tc.tab); });
    ov.querySelector('.gm-title').textContent = navName(tc.tab);
    var P = { exchange: function(){ window.CurrencyExchange.admin(el('tcOv').querySelector('.tc-body')); }, dash: paintDash, players: paintPlayers, shop: paintShop, mail: paintMail, news: paintNews, staff: paintStaff, logs: paintLogs, backup: paintBackup, settings: paintSettings,
      cards: paintCards, items: paintItems, summon: paintSummon, stages: paintStages, tower: paintTower, matst: paintMatst, events: paintEvents, wb: paintWb, guild: function () { if (!url()) return tcBody('<p class="tc-err">⚠️ 公會管理需要雲端模式</p>'); window.GuildAdmin.paint(el('tcOv').querySelector('.tc-body'), call, toast); }, park: function () { if (!url()) return tcBody('<p class="tc-err">⚠️ 遊樂園管理需要雲端模式</p>'); window.ParkAdmin.paint(el('tcOv').querySelector('.tc-body'), call, toast); }, party: function () { if (!url()) return tcBody('<p class="tc-err">⚠️ 同樂會管理需要雲端模式</p>'); window.PartyAdmin.paint(el('tcOv').querySelector('.tc-body'), call, toast); }, world: function () { if (!url()) return tcBody('<p class="tc-err">⚠️ 星語大陸管理需要雲端模式</p>'); window.WorldAdmin.paint(el('tcOv').querySelector('.tc-body'), call, toast); }, cafe: function () { if (!url()) return tcBody('<p class="tc-err">⚠️ 咖啡館管理管理需要雲端模式</p>'); window.CafeAdmin.paint(el('tcOv').querySelector('.tc-body'), call, toast); }, save: function () { if (!url()) return tcBody('<p class="tc-err">⚠️ 雲端存檔管理需要雲端模式</p>'); window.SaveAdmin.paint(el('tcOv').querySelector('.tc-body'), call, toast); }, rt: paintRt, fb: paintFb, titles: paintTitles, battle: paintBattle, words: paintWords, quiz: paintQuiz, learn: paintLearn, cls: paintCls, read: paintRead, images: paintImages, layout: paintLayout, rank: paintRank, rwd: paintRwd, online: paintOnline, econ: paintEcon, xw: paintXw, tk: paintTk, social: paintSocial, market: paintMarket, broadcast: paintBroadcast };
    if (/^(shop|mail|news)$/.test(tc.tab)) needList(P[tc.tab]);
    else if (/^(cards|items|summon|stages|tower|matst|battle|words|quiz|images|layout)$/.test(tc.tab)) needCfg(P[tc.tab]);
    else if (tc.tab === 'learn') { if (!cf.base) cf.base = window.CG && CG.baseData ? CG.baseData() : {}; P.learn(); }
    else P[tc.tab]();
  }

  /* ----- 商品管理 ----- */
  function paintShop() {
    var tabs = []; tc.items.forEach(function (r) { if (r.tab && tabs.indexOf(r.tab) < 0) tabs.push(r.tab); });
    tcBody('<div class="tc-bar"><button class="tc-btn add">＋ 新增商品</button><button class="tc-btn ghost reset">↺ 載入預設清單</button>' +
      '<span class="tc-tip">分頁寫新名稱就會多一個分頁；「特價」分頁每天隨機顯示 3 個</span><button class="tc-btn save">💾 儲存並上架</button></div>' +
      '<datalist id="tcTabs">' + tabs.concat(['特價', '道具', '星願券', '星鑽']).filter(function (t, i, a) { return a.indexOf(t) === i; }).map(function (t) { return '<option value="' + esc(t) + '">'; }).join('') + '</datalist>' +
      '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th></th><th>上架</th><th>分頁</th><th>道具</th><th>數量</th><th>貨幣</th><th>價格</th><th>原價</th><th>限購</th><th>上限</th><th>標籤</th><th>開始</th><th>結束</th><th></th></tr></thead><tbody>' +
      tc.items.map(function (r, i) {
        var ic = r.item === 'tix' ? 'assets/cg/icon-ticket.png' : rwIcon(r.item);
        return '<tr data-i="' + i + '" class="' + (r.on ? '' : 'off') + '">' +
          '<td>' + (ic ? '<img src="' + ic + '" alt="">' : '') + '</td>' +
          '<td><input type="checkbox" data-f="on"' + (r.on ? ' checked' : '') + '></td>' +
          '<td><input data-f="tab" list="tcTabs" value="' + esc(r.tab) + '" class="w-tab"></td>' +
          '<td><select data-f="item">' + itemOptions(r.item) + '</select></td>' +
          '<td><input data-f="n" type="number" min="1" value="' + esc(r.n) + '" class="w-n"></td>' +
          '<td><select data-f="cur"><option value="coin"' + (r.cur === 'coin' ? ' selected' : '') + '>金幣</option><option value="gem"' + (r.cur === 'gem' ? ' selected' : '') + '>星鑽</option></select></td>' +
          '<td><input data-f="price" type="number" min="1" value="' + esc(r.price) + '" class="w-p"></td>' +
          '<td><input data-f="was" type="number" min="0" value="' + esc(r.was) + '" class="w-p" placeholder="—"></td>' +
          '<td><select data-f="limit"><option value="">不限</option><option value="day"' + (r.limit === 'day' ? ' selected' : '') + '>每天</option><option value="week"' + (r.limit === 'week' ? ' selected' : '') + '>每週</option><option value="once"' + (r.limit === 'once' ? ' selected' : '') + '>一次</option></select></td>' +
          '<td><input data-f="max" type="number" min="1" value="' + esc(r.max) + '" class="w-n"' + (r.limit ? '' : ' disabled') + '></td>' +
          '<td><input data-f="tag" value="' + esc(r.tag) + '" class="w-tag" placeholder="—"></td>' +
          '<td><input data-f="start" type="date" value="' + esc(r.start) + '"></td>' +
          '<td><input data-f="end" type="date" value="' + esc(r.end) + '"></td>' +
          '<td class="ops"><button data-op="up" title="上移">▲</button><button data-op="down" title="下移">▼</button><button data-op="copy" title="複製">⧉</button><button data-op="del" title="刪除" class="del">✕</button></td></tr>';
      }).join('') + '</tbody></table></div>');
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelector('.add').onclick = function () { tc.items.push({ tab: tc.items.length ? tc.items[tc.items.length - 1].tab : '道具', item: 'exp_s', n: 1, price: 100, cur: 'coin', was: '', limit: '', max: '', tag: '', start: '', end: '', on: true }); tc.dirty = true; paintShop(); var w = body.querySelector('.tc-table-wrap'); w.scrollTop = w.scrollHeight; };
    body.querySelector('.reset').onclick = function () { if (confirm('用 wishshop-items.js 的預設清單取代目前表格？（要按儲存才會生效）')) { tc.items = defaults(); tc.dirty = true; paintShop(); } };
    body.querySelector('.save').onclick = saveShop;
    body.querySelector('tbody').addEventListener('input', onCell);
    body.querySelector('tbody').addEventListener('change', onCell);
    body.querySelector('tbody').addEventListener('click', function (e) {
      var b = e.target.closest('[data-op]'); if (!b) return;
      var i = +b.closest('tr').dataset.i, op = b.dataset.op, L = tc.items;
      if (op === 'del') { if (!confirm('刪除這個商品？')) return; L.splice(i, 1); }
      else if (op === 'copy') L.splice(i + 1, 0, Object.assign({}, L[i]));
      else { var j = op === 'up' ? i - 1 : i + 1; if (j < 0 || j >= L.length) return; var t = L[i]; L[i] = L[j]; L[j] = t; }
      tc.dirty = true; paintShop();
    });
  }
  function onCell(e) {
    var f = e.target.dataset.f; if (!f) return;
    var tr = e.target.closest('tr'), r = tc.items[+tr.dataset.i];
    r[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; tc.dirty = true;
    if (f === 'on') tr.classList.toggle('off', !r.on);
    if (f === 'limit') { var mx = tr.querySelector('[data-f="max"]'); mx.disabled = !r.limit; if (r.limit && !r.max) { r.max = 1; mx.value = 1; } }
    if (f === 'item' && e.type === 'change') { var ic = r.item === 'tix' ? 'assets/cg/icon-ticket.png' : rwIcon(r.item); tr.cells[0].innerHTML = ic ? '<img src="' + ic + '" alt="">' : ''; }
  }
  function saveShop() {
    var bad = []; tc.items.forEach(function (r, i) { if (!String(r.tab).trim() || !(parseInt(r.price, 10) > 0)) bad.push(i + 1); });
    if (bad.length) return toast('第 ' + bad.join('、') + ' 列的分頁或價格沒填好');
    var items = tc.items.map(function (r) {
      var o = { tab: String(r.tab).trim(), item: r.item, n: parseInt(r.n, 10) || 1, price: parseInt(r.price, 10), cur: r.cur, on: !!r.on };
      if (parseInt(r.was, 10) > 0) o.was = parseInt(r.was, 10);
      if (r.limit) { o.limit = r.limit; o.max = parseInt(r.max, 10) || 1; }
      if (String(r.tag).trim()) o.tag = String(r.tag).trim();
      if (r.start) o.start = r.start; if (r.end) o.end = r.end; return o;
    });
    var btn = el('tcOv').querySelector('.save'); btn.disabled = true; btn.textContent = '儲存中…';
    call('adminSaveItems', { items: items }).then(function () {
      tc.dirty = false; try { localStorage.removeItem('zodiac_wishshop_cache'); } catch (e) { }
      toast('✅ 已儲存 ' + items.length + ' 個商品，星願商店已更新');
    }).catch(function (e) { toast('⚠️ 儲存失敗：' + e.message); })
      .then(function () { btn.disabled = false; btn.textContent = '💾 儲存並上架'; });
  }

  /* ----- 訊息與獎勵 ----- */
  function rwOptions(sel) {
    return Object.keys(REWARD).map(function (k) { return '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + REWARD[k] + '</option>'; }).join('') +
      '<optgroup label="道具">' + itemList().map(function (it) { return '<option value="' + it.k + '"' + (sel === it.k ? ' selected' : '') + '>' + esc(it.zh) + '</option>'; }).join('') + '</optgroup>';
  }
  function paintMail() {
    tcBody('<div class="tc-cols"><form class="tc-form" autocomplete="off"><h4>✉️ 寄出新訊息</h4>' +
      '<label>收件人</label><div class="tc-to"><label><input type="radio" name="to" value="*" checked> ' + ALLW() + '</label><label><input type="radio" name="to" value="some"> 指定帳號</label></div>' +
      '<input name="who" placeholder="帳號，用逗號或空白分開，例如：amy, ben" disabled>' +
      '<label>標題</label><input name="title" maxlength="40" placeholder="例如：聖誕節禮物" required>' +
      '<label>內容</label><textarea name="body" rows="4" maxlength="500" placeholder="想對玩家說的話…"></textarea>' +
      '<label>附件獎勵（可不放）</label><div class="tc-rw"></div><button type="button" class="tc-btn ghost addrw">＋ 加一項獎勵</button>' +
      '<label>領取期限（可不填）</label><input name="end" type="date">' +
      '<button class="tc-btn send">📮 寄出</button></form>' +
      '<div class="tc-sent"><h4>已寄出的訊息</h4>' + (tc.mails.length ? tc.mails.map(function (m) {
        return '<div class="tc-card"><div><b>' + esc(m.title) + '</b><small>' + (m.to === '*' ? '全部玩家' : '給 ' + esc([].concat(m.to).join(', '))) + '・' + dstr(m.at) + (m.end ? '・期限 ' + esc(m.end) : '') + '</small>' +
          (m.body ? '<p>' + esc(m.body) + '</p>' : '') + (m.rewards && m.rewards.length ? '<div>' + rwHtml(m.rewards) + '</div>' : '') + '</div>' +
          '<button class="tc-del" data-kind="mails" data-id="' + esc(m.id) + '">收回</button></div>';
      }).join('') : '<p class="tc-tip">還沒有寄出任何訊息</p>') + '</div></div>');
    var f = el('tcOv').querySelector('.tc-form'), rw = f.querySelector('.tc-rw');
    tc.rw = [];
    function paintRw() {
      rw.innerHTML = tc.rw.map(function (r, i) { return '<div class="tc-rwrow" data-i="' + i + '"><select>' + rwOptions(r.k) + '</select><input type="number" min="1" value="' + r.n + '"><button type="button">✕</button></div>'; }).join('');
    }
    rw.addEventListener('change', function (e) { var i = +e.target.closest('[data-i]').dataset.i; if (e.target.tagName === 'SELECT') tc.rw[i].k = e.target.value; else tc.rw[i].n = e.target.value; });
    rw.addEventListener('input', function (e) { if (e.target.tagName === 'INPUT') tc.rw[+e.target.closest('[data-i]').dataset.i].n = e.target.value; });
    rw.addEventListener('click', function (e) { if (e.target.tagName === 'BUTTON') { tc.rw.splice(+e.target.closest('[data-i]').dataset.i, 1); paintRw(); } });
    f.querySelector('.addrw').onclick = function () { tc.rw.push({ k: 'starCoin', n: 100 }); paintRw(); };
    f.querySelectorAll('[name=to]').forEach(function (r) { r.onchange = function () { f.who.disabled = f.to.value !== 'some'; if (!f.who.disabled) f.who.focus(); }; });
    if (tc.prefill) { f.querySelector('[name=to][value=some]').checked = true; f.who.disabled = false; f.who.value = tc.prefill; tc.prefill = null; f.elements.title.focus(); }
    f.onsubmit = function (e) {
      e.preventDefault();
      var who = f.to.value === '*' ? '*' : f.who.value.split(/[,，\s]+/).filter(Boolean);
      if (who !== '*' && !who.length) return toast('請輸入收件人帳號');
      if (!f.elements.title.value.trim()) return toast('請輸入標題');
      var rewards = tc.rw.map(function (r) { return { k: r.k, n: parseInt(r.n, 10) || 0 }; }).filter(function (r) { return r.n > 0; });
      var mail = { to: who, title: f.elements.title.value.trim(), body: f.body.value.trim(), rewards: rewards, end: f.end.value || '' }; // 寄件者名稱由雲端依登入身分決定
      if (!confirm('寄給「' + (who === '*' ? ALLW() : who.join(', ')) + '」？' + (rewards.length ? '\n附件：' + rewards.map(function (r) { return rwName(r.k) + ' ×' + r.n; }).join('、') : ''))) return;
      var b = f.querySelector('.send'); b.disabled = true;
      call('adminSendMail', { mail: mail }).then(function (j) { tc.mails.unshift(j.mail || mail); toast('📮 訊息已寄出'); paintMail(); })
        .catch(function (e2) { toast('⚠️ 寄出失敗：' + e2.message); b.disabled = false; });
    };
    bindDel();
  }
  function bindDel() {
    el('tcOv').querySelectorAll('.tc-del').forEach(function (b) {
      b.onclick = function () {
        if (!confirm(b.dataset.kind === 'mails' ? '收回這封訊息？（還沒領的玩家就看不到了）' : '刪除這則公告？')) return;
        call('adminDelete', { kind: b.dataset.kind, id: b.dataset.id }).then(function () {
          tc[b.dataset.kind] = tc[b.dataset.kind].filter(function (x) { return x.id !== b.dataset.id; }); toast('已刪除'); tcPaint();
        }).catch(function (e) { toast('⚠️ ' + e.message); });
      };
    });
  }

  /* ----- 公告 ----- */
  function paintNews() {
    tcBody('<div class="tc-cols"><form class="tc-form" autocomplete="off"><h4>📢 發布公告</h4>' +
      '<label>標題</label><input name="title" maxlength="40" placeholder="例如：星座挑戰賽開跑！" required>' +
      '<label>內容</label><textarea name="body" rows="6" maxlength="1000" placeholder="公告內容…"></textarea>' +
      '<div class="tc-2"><div><label>開始日期（可不填）</label><input name="start" type="date"></div><div><label>結束日期（可不填）</label><input name="end" type="date"></div></div>' +
      '<label>發布對象</label><div class="tc-to">' + (tc.nsc ? '' : '<label><input type="radio" name="nto" value="*" checked> 全部玩家</label>') +
        '<label><input type="radio" name="nto" value="cls"' + (tc.nsc ? ' checked' : '') + '> ' + (tc.nsc ? '我負責的班級' : '指定班級') + '</label></div>' +
      '<div class="tc-ncls"' + (tc.nsc ? '' : ' hidden') + '>' + ((tc.ncls || []).length ? (tc.ncls || []).map(function (c) { return '<label class="tc-chk"><input type="checkbox" name="ncls" value="' + esc(c) + '"' + (tc.nsc ? ' checked' : '') + '> ' + esc(c) + '</label>'; }).join('') : '<p class="tc-tip">' + (tc.nsc ? '你還沒有負責的班級，請超級GM 到「班級學習管理 → 教師班級」設定' : '還沒有任何班級') + '</p>') + '</div>' +
      '<label class="tc-chk"><input type="checkbox" name="pop" checked> 玩家登入時自動跳出（每人只跳一次）</label>' +
      '<button class="tc-btn send">📢 發布</button></form>' +
      '<div class="tc-sent"><h4>公告列表</h4>' + (tc.news.length ? tc.news.map(function (n) {
        var live = inRange(n);
        var who = n.to === 'cls' && (n.cls || []).length ? '🏫 ' + n.cls.join('、') : '🌐 全部玩家';
        return '<div class="tc-card' + (live ? '' : ' off') + '"><div><b>' + (n.pop ? '⭐ ' : '') + esc(n.title) + '</b><small>' + esc(who) + '・' + (live ? '顯示中' : '不在顯示期間') + '・' + (n.start || '即日起') + ' ～ ' + (n.end || '不限') + '</small>' +
          (n.body ? '<p>' + esc(n.body) + '</p>' : '') + '</div>' + (n.edit === false ? '<small class="tc-tip">只有超級GM 可以刪除</small>' : '<button class="tc-del" data-kind="news" data-id="' + esc(n.id) + '">刪除</button>') + '</div>';
      }).join('') : '<p class="tc-tip">還沒有公告</p>') + '</div></div>');
    var f = el('tcOv').querySelector('.tc-form'), nbox = f.querySelector('.tc-ncls');
    f.querySelectorAll('[name=nto]').forEach(function (r) { r.onchange = function () { nbox.hidden = r.value !== 'cls' || !r.checked; }; });
    f.onsubmit = function (e) {
      e.preventDefault();
      if (!f.elements.title.value.trim()) return toast('請輸入標題');
      if (f.start.value && f.end.value && f.end.value < f.start.value) return toast('結束日期不能早於開始日期');
      var nto = (f.querySelector('[name=nto]:checked') || {}).value || '*', ncls = [].map.call(f.querySelectorAll('[name=ncls]:checked'), function (x) { return x.value; });
      if (nto === 'cls' && !ncls.length) return toast('請選擇班級');
      var news = { title: f.elements.title.value.trim(), body: f.body.value.trim(), start: f.start.value || '', end: f.end.value || '', pop: f.pop.checked, to: nto, cls: nto === 'cls' ? ncls : [] };
      var b = f.querySelector('.send'); b.disabled = true;
      call('adminSaveNews', { news: news }).then(function (j) { tc.news.unshift(j.news || news); toast('📢 公告已發布'); paintNews(); })
        .catch(function (e2) { toast('⚠️ 發布失敗：' + e2.message); b.disabled = false; });
    };
    bindDel();
  }

  /* ----- 儀表板 ----- */
  function kpi(ic, name, v) { return '<div class="gm-kpi"><span>' + ic + '</span><b>' + (typeof v === 'number' ? fmt(v) : esc(v)) + '</b><small>' + name + '</small></div>'; }
  function paintDash() {
    tcBody('<p class="tc-wait">讀取中…</p>');
    call('adminStats').then(function (j) {
      if (tc.tab !== 'dash') return; // 已經切到別的分頁：不要蓋掉
      var s = j.stats || {}, w = s.wallet || {}, lb = j.lastBackup;
      tcBody((j.settings && j.settings.maint ? '<div class="gm-alert">🛠 維護模式開啟中：一般玩家目前不能登入。' + (can('settings') ? '<a href="#" data-go="settings">前往系統設定</a>' : '') + '</div>' : '') +
        '<div class="gm-kpis">' + kpi('👥', '玩家總數', s.players) + kpi('🌅', '今日登入', s.loginToday) + kpi('🔥', '7 天內活躍', s.active7) +
        kpi('🆕', '今日新註冊', s.newToday) + kpi('💾', '今日有存檔', s.savedToday) + kpi('🎁', url() ? '今日領獎' : '領獎次數', s.claimsToday) + (s.txToday != null ? kpi('🛒', '今日購買與召喚', s.txToday) : '') + '</div>' +
        '<div class="gm-row2"><section class="tc-sec"><h5>💰 ' + ALLW('全體玩家') + '持有貨幣</h5><div class="gm-chips">' +
        [['starCoin', '金幣'], ['starGem', '星鑽'], ['wishTicket', '星願券'], ['starShard', '星辰碎片']].map(function (x) { return '<span><img src="' + REWARD_IC[x[0]] + '" alt="">' + x[1] + '<b>' + fmt(w[x[0]]) + '</b></span>'; }).join('') + '</div></section>' +
        '<section class="tc-sec"><h5>📢 內容</h5><p class="gm-line">顯示中的公告 <b>' + fmt(s.liveNews) + '</b> 則・已寄出訊息 <b>' + fmt(s.mails) + '</b> 封</p>' +
        '<p class="gm-line">💾 最近一次備份：' + (lb ? '<b>' + tstr(lb.at) + '</b>' : '<b>還沒有備份</b>') + (can('backup') ? '　<a href="#" data-go="backup">前往備份</a>' : '') + '</p></section></div>' +
        (can('logs') ? '<section class="tc-sec"><h5>📜 最近的操作<small><a href="#" data-go="logs">查看全部</a></small></h5>' + logTable(j.logs || [], true) + '</section>' : ''));
      bindLogs(j.logs || []);
    }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
  }

  /* ----- 操作紀錄 ----- */
  var lg = { list: [], q: '', act: '' };
  var KEY_ZH = { items: '道具', cg_inv: '背包', mats: '素材', cg_cards: '卡片', cg_teams: '隊伍', cg_support: '支援', wallet: '錢包', stats: '等級資料', character: '角色',
    wishTicket: '星願券', starShard: '星辰碎片', starCoin: '金幣', starGem: '星鑽', pityCount: '保底計數',
    cards: '卡牌', added: '新增卡牌', summon: '召喚', rate: '召喚機率', ratio: '抽到道具比例', pity: '保底抽數', gem: '每張券補足星鑽', ev: '活動限定道具可抽',
    hpM: '生命', atkM: '攻擊', recM: '回復', cd: '技能CD', zh: '名稱', en: '英文名稱', el: '屬性', rar: '稀有度', race: '種族', job: '職業', w: '召喚權重', desc: '說明', sen: '英文句子',
    off: '停用', art: '立繪', avatar: '頭像', story: '故事', sentence: '例句', skillName: '主動技能', skillDesc: '主動技能說明', leadName: '隊長技能', leadDesc: '隊長技能說明', leadMult: '隊長倍率', from: '範本',
    N: '基礎', R: '進階', SR: '精良', SSR: '傳說',
    battle: '戰鬥設定', stages: '關卡', monsters: '怪物', orb: '轉珠戰鬥', wq: '答題戰鬥', combo: 'Combo 傷害加成', advUp: '屬性克制倍率', advDown: '被克制倍率',
    pwrW: '戰力權重（HP/攻擊/回復）', pwrK: '技能係數（N/R/SR/SSR 階段）', pwrGate: '戰力門檻曲線 a·Lv²+b·Lv+c', pwrRec: '推薦戰力倍率', dmgScale: '消珠組數傷害校準',
    pMin: '最低戰力（0＝自動）', pRec: '推薦戰力（0＝自動）',
    mobHp: '小怪生命公式', mobAtk: '小怪攻擊公式', foeHp: '敵人每級生命', bossHp: '頭目額外生命', foeAtk: '敵人攻擊公式', coin: '擊倒得幣', ranks: '階級倍率', drops: '掉落機率',
    rankW: '階級血量比重', rankCd: '階級攻擊間隔(毫秒)', rankHit: '階級攻擊力比例', power: '隊伍攻擊力公式', comboStep: '連續答對加成', comboMax: '連續答對最高倍率',
    skyAssist: '天降輔助機率', skyCap: '天降連鎖上限', skyLead: '隊長天降加成', skyEvent: '活動天降加成', dropW: '符石掉落權重',
    diffHp: '難度生命倍率', diffAtk: '難度攻擊倍率', diffSky: '難度天降倍率', diffTime: '難度轉珠秒數', diffCoin: '難度金幣倍率',
   
    lvHpCal: '等級生命校準', lvAtkCal: '等級攻擊校準',
    forest: '森林主線', isles: '十二星域', isleLv: '星域等級', wqCh: '單字冒險章節', name: '名稱', lv: '建議等級', lvMax: '建議等級上限', reward: '首通獎勵', floors: '層數',
    mobs: '小怪', boss: '頭目', skills: '頭目技能', area: '區域名稱', rename: '改名',
    words: '教材', quiz: '題庫', edit: '修改單字', sent: '例句', ans: '拼字答案', spell: '出拼字題', s: '中文詞義',
    add: '新增單字', images: '圖片', replace: '替換', layout: '版面', home: '首頁', hidden: '隱藏', fs: '字級', txt: '文字', mix: '綜合挑戰題型', mult: '答對傷害倍率', waves: '每波題型', counts: '每波題數' };
  function keyZh(k) {
    var it = {}; itemList().forEach(function (x) { it[x.k] = x.zh; if (x.mat) it[x.mat] = x.zh; });
    var cm = {}; (window.CG && CG.cardList ? CG.cardList() : []).forEach(function (c) { cm[c.id] = c.zh; });
    if (/^images\.replace\./.test(k)) return '圖片 › 替換 › ' + k.slice(15);
    var ps = String(k).split('.');
    if (ps[0] === 'layout' && ps[2] && typeof lidName === 'function') ps[2] = '\u0000' + lidName(ps[2]);
    return ps.map(function (p, i) {
      if (p.charAt(0) === '\u0000') return p.slice(1);
      if (ps[0] === 'layout' && i === 3 && /^[xywh]$/.test(p)) return { x: 'X', y: 'Y', w: '寬', h: '高' }[p];
      if (i === 2 && ps[0] === 'stages' && /^\d+$/.test(p)) return ps[1] === 'forest' ? '1-' + (+p + 1) : '第 ' + (+p + 1) + ' 章';
      if (ps[0] === 'stages' && ps[1] === 'story' && i >= 2) {
        var scl = cf.base && cf.base.b ? cf.base.b.stages.story || [] : [], scc = scl.filter(function (x) { return x.key === ps[2]; })[0], sci = scc ? scl.indexOf(scc) : -1;
        if (i === 2) return scc ? '主線・' + scc.name : p;
        if (i === 3) return p === 'stages' ? '關卡' : (KEY_ZH[p] || p);
        if (i === 4) return (sci + 2) + '-' + (+p + 1);
        return KEY_ZH[p] || p;
      }
      if (ps[0] === 'words' && i === 2) { if (ps[1] === 'stages') return '第 ' + p + ' 關'; var wi = (window.CG && CG.wordInfo ? CG.wordInfo(p) : null) || (cf.base && cf.draft ? wEff(p) : null); return p + (wi ? ' ' + wi.en : ''); }
      if (ps[0] === 'words' && ps[1] === 'add') return KEY_ZH[p] || p;
      if (i === 2 && ps[1] === 'isles') { var isl = cf.base && cf.base.b ? cf.base.b.stages.isles.filter(function (x) { return x.k === p; })[0] : null; return isl ? isl.star : p; }
      if (i === 2 && ps[0] === 'monsters') return p;
      return KEY_ZH[p] || it[p] || (/^\d+$/.test(p) ? '#' + p + (cm[p] ? ' ' + cm[p] : '') : p);
    }).join(' › ');
  }
  function flat(o, pre, out, depth) {
    out = out || {}; depth = depth || 0;
    if (o === null || o === undefined || o === '') return out;
    if (typeof o !== 'object' || Array.isArray(o) || depth >= 2) { out[pre || '內容'] = o; return out; }
    Object.keys(o).forEach(function (k) { flat(o[k], pre ? pre + '.' + k : k, out, depth + 1); });
    return out;
  }
  function val(v) {
    if (v === undefined) return '<span class="gm-none">—</span>';
    if (Array.isArray(v)) {
      if (!v.length) return '<span class="gm-none">（無）</span>';
      if (v.every(function (x) { return x && x.cid; })) { var cm = {}; (window.CG && CG.cardList ? CG.cardList() : []).forEach(function (c) { cm[c.id] = c.zh; }); return v.map(function (c) { return '<span class="gm-tag">' + esc(cm[c.cid] || c.cid) + ' Lv' + c.lv + (c.star ? ' ★' + c.star : '') + '</span>'; }).join(' '); }
      return '<details><summary>' + v.length + ' 筆</summary><pre>' + esc(JSON.stringify(v, null, 1)) + '</pre></details>';
    }
    if (v && typeof v === 'object') return '<pre>' + esc(JSON.stringify(v, null, 1)) + '</pre>';
    if (typeof v === 'boolean') return v ? '✅ 是' : '⬜ 否';
    return esc(typeof v === 'number' ? fmt(v) : v);
  }
  function lgDetail(x) {
    var b = lj(x.before), a = lj(x.after);
    if (b === null && x.before) b = x.before; if (a === null && x.after) a = x.after;
    var fb = flat(b), fa = flat(a), keys = Object.keys(fb).concat(Object.keys(fa)).filter(function (k, i, L) { return L.indexOf(k) === i; });
    if (!keys.length) return '<p class="tc-tip">沒有詳細資料</p>';
    return '<table class="gm-diff"><tr><th>項目</th><th>修改前</th><th>修改後</th></tr>' + keys.map(function (k) { return '<tr><td>' + esc(keyZh(k)) + '</td><td>' + val(fb[k]) + '</td><td>' + val(fa[k]) + '</td></tr>'; }).join('') + '</table>';
  }
  function logTable(L, compact) {
    if (!L.length) return '<p class="tc-tip">還沒有任何操作紀錄</p>';
    return '<table class="tc-table gm-log"><thead><tr><th>時間</th><th>操作帳號</th><th>動作</th><th>對象</th><th>原因</th><th></th></tr></thead><tbody>' + L.map(function (x, i) {
      var has = x.before || x.after;
      return '<tr><td>' + tstr(x.at) + '</td><td><b>' + esc(x.by) + '</b><small> ' + esc(x.role) + '</small></td><td>' + esc(x.act) + '</td><td>' + esc(x.target) + '</td><td class="gm-why">' + esc(x.reason || '—') + '</td>' +
        '<td>' + (has ? '<button class="tc-btn ghost gm-sm" data-lg="' + i + '">詳細</button>' : '') + '</td></tr><tr class="gm-det" hidden><td colspan="6"></td></tr>';
    }).join('') + '</tbody></table>';
  }
  function bindLogs(L) {
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelectorAll('[data-lg]').forEach(function (b) {
      b.onclick = function () {
        var tr = b.closest('tr').nextElementSibling, src = L;
        if (tr.hidden) tr.cells[0].innerHTML = lgDetail(src[+b.dataset.lg]);
        tr.hidden = !tr.hidden; b.textContent = tr.hidden ? '詳細' : '收起';
      };
    });
  }
  function lgFiltered() {
    var q = lg.q.trim().toLowerCase();
    return lg.list.filter(function (x) { return (!lg.act || x.act === lg.act) && (!q || [x.by, x.target, x.reason, x.act].join(' ').toLowerCase().indexOf(q) >= 0); });
  }
  function paintLogs() {
    tcBody('<p class="tc-wait">讀取中…</p>');
    call('adminLogs').then(function (j) { lg.list = j.logs || []; listLogs(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
  }
  function listLogs() {
    var acts = lg.list.map(function (x) { return x.act; }).filter(function (a, i, L) { return a && L.indexOf(a) === i; });
    tcBody('<div class="tc-bar"><input class="tc-search" placeholder="🔍 搜尋帳號、對象、原因" value="' + esc(lg.q) + '"><select class="gm-act"><option value="">全部動作</option>' +
      acts.map(function (a) { return '<option' + (a === lg.act ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select><span class="tc-tip gm-cnt"></span>' +
      '<button class="tc-btn ghost reload" style="margin-left:auto">↻ 重新整理</button></div><div class="tc-table-wrap gm-logwrap"></div>');
    var body = el('tcOv').querySelector('.tc-body');
    function draw() { var L = lgFiltered(); body.querySelector('.gm-cnt').textContent = '共 ' + L.length + ' 筆（最近 500 筆）'; body.querySelector('.gm-logwrap').innerHTML = logTable(L); bindLogs(L); }
    body.querySelector('.tc-search').addEventListener('input', function (e) { lg.q = e.target.value; draw(); });
    body.querySelector('.gm-act').onchange = function (e) { lg.act = e.target.value; draw(); };
    body.querySelector('.reload').onclick = paintLogs;
    draw();
  }

  /* ----- 帳號權限 ----- */
  var PERM_ZH = { dash: '儀表板', players: '玩家管理', playerDelete: '刪除玩家', shop: '商店管理', content: '卡牌・道具・召喚・關卡・戰鬥', study: '教材與題庫', learn: '學習紀錄', images: '圖片管理', layout: '版面管理', mail: '郵件與獎勵', news: '公告', staff: '帳號權限', logs: '操作紀錄', backup: '備份與還原', settings: '系統設定' };
  function roleSel(cur, withPlayer) {
    return ['super', 'teacher', 'art'].concat(withPlayer ? ['player'] : []).map(function (r) { return '<option value="' + r + '"' + (r === cur ? ' selected' : '') + '>' + ROLES[r] + '</option>'; }).join('');
  }
  function paintStaff() {
    tcBody('<p class="tc-wait">讀取中…</p>');
    call('adminStaff').then(function (j) {
      var me = user();
      tcBody('<div class="tc-cols"><div class="gm-stack"><form class="tc-form gm-new" autocomplete="off"><h4>➕ 建立管理員帳號</h4>' +
        '<label>帳號</label><input name="name" maxlength="16" placeholder="例如：teacher_lin">' +
        '<label>密碼（至少 6 個字）</label><input name="pw" type="text" maxlength="40">' +
        '<label>身分</label><select name="role">' + roleSel('teacher') + '</select>' +
        '<label>原因（會記在操作紀錄）</label><input name="reason" placeholder="例如：新來的英文老師">' +
        '<button class="tc-btn send">建立帳號</button></form>' +
        '<form class="tc-form gm-promote" autocomplete="off"><h4>⬆️ 把現有玩家設為管理員</h4><label>玩家帳號</label><input name="name">' +
        '<label>身分</label><select name="role">' + roleSel('teacher') + '</select><button class="tc-btn send">設定身分</button></form></div>' +
        '<div class="tc-sent"><h4>管理員列表</h4><div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>帳號</th><th>身分</th><th>建立時間</th><th>最後登入</th></tr></thead><tbody>' +
        (j.staff || []).map(function (s) {
          return '<tr><td><b>' + esc(s.name) + '</b>' + (s.name === me ? ' <small class="tc-tip">（你）</small>' : '') + '</td><td><select data-role="' + esc(s.name) + '"' + (s.name === me ? ' disabled' : '') + '>' + roleSel(s.role, true) + '</select></td><td>' + tstr(s.created) + '</td><td>' + tstr(s.last) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<h4 style="margin-top:16px">各身分可以使用的功能</h4><table class="tc-table gm-perm"><thead><tr><th>功能</th>' + ['super', 'teacher', 'art'].map(function (r) { return '<th>' + ROLES[r] + '</th>'; }).join('') + '</tr></thead><tbody>' +
        Object.keys(PERM_ZH).map(function (p) { return '<tr><td>' + PERM_ZH[p] + '</td>' + ['super', 'teacher', 'art'].map(function (r) { return '<td>' + (PERMS[r].indexOf(p) >= 0 ? '✅' : '—') + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table><p class="tc-tip">美術管理員的「圖片管理、版面管理」會在第 7 階段加入。權限由雲端後台檢查，改身分後下一次操作就生效。</p></div></div>');
      var body = el('tcOv').querySelector('.tc-body'), fn = body.querySelector('.gm-new'), fp = body.querySelector('.gm-promote');
      fn.onsubmit = function (e) {
        e.preventDefault();
        var d = { name: fn.elements.name.value.trim(), password: fn.pw.value, role: fn.role.value, reason: fn.reason.value.trim() };
        call('adminCreateStaff', d).then(function () { alert('已建立！\n帳號：' + d.name + '\n密碼：' + d.password + '\n身分：' + ROLES[d.role]); paintStaff(); }).catch(function (er) { toast('⚠️ ' + er.message); });
      };
      fp.onsubmit = function (e) { e.preventDefault(); setRole(fp.elements.name.value.trim(), fp.role.value); };
      body.querySelectorAll('[data-role]').forEach(function (s) { s.onchange = function () { setRole(s.dataset.role, s.value, s); }; });
    }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
  }
  function setRole(name, role, sel) {
    if (!name) return toast('請輸入帳號');
    var why = prompt('把「' + name + '」設為「' + ROLES[role] + '」\n請輸入原因（會記在操作紀錄）：');
    if (why == null) { if (sel) paintStaff(); return; }
    call('adminSetRole', { name: name, role: role, reason: why.trim() }).then(function () { toast('✅ 已把「' + name + '」設為' + ROLES[role]); paintStaff(); })
      .catch(function (er) { toast('⚠️ ' + er.message); paintStaff(); });
  }

  /* ----- 備份與還原 ----- */
  function bytes(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; } // 備份大小（位元組）；不要叫 kb：圖片管理另有一個 kb()（單位是 KB），同名會被蓋掉
  function paintBackup() {
    tcBody('<p class="tc-wait">讀取中…</p>');
    call('adminBackups').then(function (j) {
      var L = j.backups || [];
      tcBody('<div class="tc-bar"><button class="tc-btn mk">💾 立即備份</button><span class="tc-tip">' + (url() ? '自動備份：' + (j.auto ? '✅ 每天凌晨 3 點（保留最近 30 份）' : '未開啟，可以在「系統設定」開啟') : '本機預覽模式：最多保留 5 份，存在這個瀏覽器') + '</span></div>' +
        '<p class="tc-tip">備份內容：商店商品、訊息、公告、錢包、領取紀錄、系統設定，以及每位玩家的存檔（不含密碼）。還原時只會還原你選的那一項，不會把其他玩家的進度倒回去。</p>' +
        '<div class="gm-restore" hidden></div>' +
        '<div class="tc-table-wrap gm-bklist"><table class="tc-table"><thead><tr><th>備份時間</th><th>種類</th><th>檔案</th><th>大小</th><th></th></tr></thead><tbody>' +
        (L.length ? L.map(function (x) {
          return '<tr><td><b>' + tstr(x.at) + '</b></td><td>' + (x.kind === 'auto' ? '🕒 自動' : '✋ 手動') + '</td><td>' + esc(x.name) + '</td><td>' + bytes(x.size) + '</td><td class="gm-ops">' +
            (x.url ? '<a class="tc-btn ghost gm-sm" href="' + esc(x.url) + '" target="_blank" rel="noopener">開啟檔案</a>' : '<button class="tc-btn ghost gm-sm" data-dl="' + esc(x.id) + '" data-name="' + esc(x.name) + '">⬇ 匯出 JSON</button>') +
            '<button class="tc-btn ghost gm-sm" data-rs="' + esc(x.id) + '">↺ 還原…</button></td></tr>';
        }).join('') : '<tr><td colspan="5" class="tc-tip" style="text-align:center;padding:30px">還沒有備份，按「立即備份」建立第一份</td></tr>') + '</tbody></table></div><div class="gm-ds"></div>'); // 清單放在雲端資料庫區塊前面，才不會被長區塊壓扁或埋在最下面
      var body = el('tcOv').querySelector('.tc-body');
      body.querySelector('.mk').onclick = function () {
        var b = this; b.disabled = true; b.textContent = '備份中…（玩家多的話要等一下）';
        call('adminBackup').then(function () { toast('✅ 備份完成'); paintBackup(); }).catch(function (e) { toast('⚠️ ' + e.message); b.disabled = false; b.textContent = '💾 立即備份'; });
      };
      body.querySelectorAll('[data-dl]').forEach(function (b) {
        b.onclick = function () {
          var s = localStorage.getItem('zodiac_cloud_bk_' + b.dataset.dl); if (!s) return toast('找不到這份備份');
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' })); a.download = b.dataset.name; a.click();
        };
      });
      body.querySelectorAll('[data-rs]').forEach(function (b) { b.onclick = function () { restoreForm(b.dataset.rs, L.find(function (x) { return x.id === b.dataset.rs; })); }; });
      dsPanel(body.querySelector('.gm-ds'));
    }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
  }
  /* 星語雲端資料庫（第一階段：Google Drive JSON 儲存層，和試算表並行、還沒切換）：只有超級GM 看得到 */
  function dsPanel(box, res) {
    if (!box) return;
    var head = '<h5>🗄️ 星語雲端資料庫<small>第二階段：把試算表的資料複製到 Google Drive 並逐筆比對；第三階段：排行榜定時計算、每日備份與還原；讀取切換：只有讀取的地方改讀雲端資料庫。試算表和原本的玩家存檔都不會被刪除或修改</small></h5>';
    box.innerHTML = '<section class="tc-sec gm-dsb">' + head + '<p class="tc-wait">讀取狀態中…</p></section>';
    call('adminDs', { op: 'status' }).then(function (j) {
      var last = j.last ? (j.last.ok ? '✅ 全部通過' : '⚠️ 有項目沒通過') + '（' + tstr(j.last.at) + '・' + esc(j.last.by || '') + '・' + j.last.ms + ' 毫秒）' : '還沒有測試過';
      var rows = res ? '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th></th><th>測試項目</th><th>時間</th><th>說明</th></tr></thead><tbody>' + res.steps.map(function (s) { return '<tr><td>' + (s.ok ? '✅' : '❌') + '</td><td>' + esc(s.name) + '</td><td>' + s.ms + ' 毫秒</td><td><small>' + esc(s.note || '') + '</small></td></tr>'; }).join('') + '</tbody></table></div><p class="tc-tip">' + (res.ok ? '✅ ' : '⚠️ ') + '通過 ' + res.pass + ' / ' + res.steps.length + ' 項，共 ' + res.ms + ' 毫秒。測試用的是一個測試帳號，結束後已經刪除，不會碰到真的玩家資料。</p>' : '';
      var M = j.mig, C = j.chk, running = M && !M.end, crun = C && !C.end;
      var nameList = function (L, f) { return '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>帳號</th><th>' + f + '</th></tr></thead><tbody>' + L.map(function (x) { return '<tr><td>' + esc(x.n) + '</td><td><small>' + esc(x.w ? x.w.join('；') : x.m) + '</small></td></tr>'; }).join('') + '</tbody></table></div>'; };
      var migTxt = !M ? '還沒有開始' : running ? '⏳ 進行中 ' + M.i + ' / ' + M.total + ' 位（成功 ' + M.ok + '、失敗 ' + M.fail.length + '）' : '✅ 完成（' + tstr(M.end) + '・' + esc(M.by) + '）：' + M.total + ' 位，成功 ' + M.ok + '，失敗 ' + M.fail.length;
      var chkTxt = !C ? '還沒有比對過' : crun ? '⏳ 比對中 ' + C.i + ' / ' + C.total + ' 位' : (C.bad.length || C.fail.length ? '⚠️ ' : '✅ ') + tstr(C.end) + '：' + C.total + ' 位，一致 ' + C.ok + '，不一致 ' + (C.badN || C.bad.length) + '，失敗 ' + C.fail.length + (C.extra.length ? '，雲端多出 ' + C.extra.length + ' 個帳號（試算表裡已經沒有）' : '');
      var mir = j.mirror ? '🟢 開啟中' : '⚪ 關閉';
      var P3 = j.p3, BK = P3 && P3.bak, brun = BK && !BK.end, p3 = ''; // 第三階段
      if (j.ready && j.mirror !== undefined && !P3) p3 = '<h6>🗓 第三階段：排行榜定時計算、每日備份與還原</h6><p class="tc-tip">⚠️ 雲端後台還沒有更新到第三階段。請把最新的「星語雲端資料庫.gs」和「星語魔法學院雲端.gs」整份貼進 Apps Script，再按「部署 → 管理部署作業 → 編輯（鉛筆）→ 版本：新版本 → 部署」。' + (j.err3 ? '（' + esc(j.err3) + '）' : '') + '</p>';
      if (j.ready && P3) {
        var rk = P3.rank, bl = P3.bakLast;
        p3 = '<h6>🗓 第三階段：排行榜定時計算、每日備份與還原</h6>' +
          '<p class="gm-line">排行榜定時計算：<b>' + (P3.rankOn ? '🟢 每 10 分鐘' : '⚪ 關閉（玩家查詢時即時計算）') + '</b>　最近一次：<b>' + (rk ? tstr(rk.at) + '・最多 ' + rk.n + ' 位・' + rk.kb + ' KB・' + rk.ms + ' 毫秒' : '還沒有') + '</b></p>' +
          '<p class="gm-line">雲端資料庫每日備份：<b>' + (P3.bakOn ? '🟢 每天清晨 4 點（保留最近 ' + P3.keep + ' 份）' : '⚪ 關閉') + '</b>　' + (brun ? '<b>⏳ 備份中 ' + BK.i + ' / ' + BK.total + ' 位（' + tstr(BK.start) + ' 開始）</b>' : '最近一次：<b>' + (bl ? tstr(bl.at) + '・' + esc(bl.name) + '・' + bl.players + ' 位' + (bl.fail ? '・⚠️ ' + bl.fail + ' 位失敗' : '') : '還沒有') + '</b>') + '</p>' +
          '<div class="tc-bar"><button class="tc-btn ghost" data-p3="rank" data-on="' + (P3.rankOn ? '0' : '1') + '">' + (P3.rankOn ? '⏸ 關閉排行榜定時計算' : '▶️ 打開排行榜定時計算') + '</button>' +
          '<button class="tc-btn ghost" data-p3="rankNow">🏆 立即計算排行榜</button>' +
          '<button class="tc-btn ghost" data-p3="bak" data-on="' + (P3.bakOn ? '0' : '1') + '">' + (P3.bakOn ? '⏸ 關閉每日備份' : '▶️ 打開每日備份') + '</button>' +
          '<button class="tc-btn ghost" data-bk="1">' + (brun ? '▶️ 繼續備份' : '💾 立即備份雲端資料庫') + '</button>' +
          '<button class="tc-btn ghost" data-p3="list">📂 備份清單與還原</button></div>' +
          '<div class="gm-p3list"></div>' +
          '<p class="tc-tip">排行榜定時計算：每 10 分鐘先把 4 個榜的總榜、週榜、月榜算好，玩家看排行榜時直接讀，比較快；老師分班、審核或玩家改公開設定時會馬上改回即時計算，不會看到錯的名次。' +
          '每日備份：把每位玩家在雲端資料庫的所有文件壓縮存到「星語雲端資料庫/備份」（只有擁有者看得到）。還原一次只還原一位玩家，還原前會先把他現在的資料另存一份「還原前_帳號_日期.json」，備份裡沒有的文件不會被刪除。' +
          '目前遊戲仍然讀試算表，所以還原只會改雲端資料庫；試算表和原本的玩家存檔不受影響。玩家存檔現在只上傳有變動的部分（後台更新後自動生效）。</p>';
      }
      var RD = j.rd, p4 = ''; // 讀取切換
      if (j.ready && j.mirror !== undefined && !RD) p4 = '<h6>🔀 讀取切換</h6><p class="tc-tip">⚠️ 雲端後台還沒有更新到這一版。請把最新的「星語雲端資料庫.gs」和「星語魔法學院雲端.gs」整份貼進 Apps Script，再部署新版本。' + (j.err4 ? '（' + esc(j.err4) + '）' : '') + '</p>';
      if (j.ready && RD) {
        var sd = RD.shadow, tdy = RD.today || {}, modeIcon = { off: '⚪', shadow: '🟡', on: '🟢' };
        p4 = '<h6>🔀 讀取切換</h6>' +
          '<p class="gm-line">目前：<b>' + (modeIcon[RD.mode] || '') + ' ' + esc(RD.modes[RD.mode] || RD.mode) + '</b>　今天：<b>讀雲端資料庫 ' + (tdy.ds || 0) + ' 次、試跑比對 ' + (tdy.shadow || 0) + ' 次、改讀試算表 ' + (tdy.sheet || 0) + ' 次</b></p>' +
          (sd && RD.mode === 'shadow' ? '<p class="gm-line">試跑（' + tstr(sd.since) + ' 開始）：<b>' + (sd.bad ? '⚠️ 發現 ' + sd.bad + ' 次不一樣' : '✅ 目前沒有發現不一樣') + '</b></p>' + (sd.last && sd.last.length ? '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>時間</th><th>帳號</th><th>資料</th><th>說明</th></tr></thead><tbody>' + sd.last.map(function (x) { return '<tr><td>' + tstr(x.at) + '</td><td>' + esc(x.n) + '</td><td>' + esc(x.k) + '</td><td><small>' + esc(x.why) + '</small></td></tr>'; }).join('') + '</tbody></table></div>' : '') : '') +
          (RD.all ? '<p class="tc-tip">⚠️ 很多玩家的同步寫入出過問題，目前全部改讀試算表。請執行逐筆比對，全部一致後就會恢復。</p>' : RD.staleN ? '<p class="tc-tip">這些玩家暫時改讀試算表（同步寫入失敗過、比對不一致或從備份還原過；重新同步或比對一致後恢復）：' + RD.stale.map(esc).join('、') + (RD.staleN > RD.stale.length ? ' 等 ' + RD.staleN + ' 位' : '') + '</p>' : '') +
          (RD.err ? '<p class="tc-tip">⚠️ 讀雲端資料庫失敗過 ' + RD.err.c + ' 次（最近一次：' + tstr(RD.err.at) + '・' + esc(RD.err.n || '') + '・' + esc(RD.err.m || '') + '），那幾次已經自動改讀試算表，遊戲不受影響。</p>' : '') +
          (!RD.ready ? '<p class="tc-tip">⚠️ 「星語魔法學院雲端.gs」還是舊版，請貼上最新版並部署新版本後才能切換。</p>' : '') +
          '<div class="tc-bar">' + ['off', 'shadow', 'on'].map(function (m) { return '<button class="tc-btn ' + (m === RD.mode ? '' : 'ghost') + '" data-rdm="' + m + '"' + (m === RD.mode || !RD.ready ? ' disabled' : '') + '>' + modeIcon[m] + ' ' + { off: '讀試算表', shadow: '試跑', on: '正式切換' }[m] + '</button>'; }).join('') + '</div>' +
          '<p class="tc-tip">建議順序：先按「試跑」讓遊戲照常使用一兩天（遊戲仍然讀試算表，只是另外比對雲端資料庫），確認沒有發現不一樣，再執行一次逐筆比對，全部一致後按「正式切換」。' +
          '正式切換後，玩家定時檢查、下載存檔、看錢包、老師查看資料這些「只有讀取」的地方會改讀雲端資料庫；會改到錢或存檔的動作（購買、召喚、領獎勵、上傳存檔、GM 調整）仍然以試算表為準，所以不會因為副本慢一步而算錯。' +
          '試算表、原本的玩家存檔都照常寫入、不會刪除。關閉同步寫入時會自動改回讀試算表；請不要直接在試算表裡手動改錢包，要改請用「貨幣管理」，或改完執行逐筆比對。</p>';
      }
      var REL = j.rd ? j.rel : null, p7 = ''; // 第七階段：發布前檢查
      if (j.ready && j.rd && !REL) p7 = '<h6>✅ 發布前檢查</h6><p class="tc-tip">⚠️ 雲端後台還沒有更新到這一版，請貼上最新的「星語雲端資料庫.gs」並部署新版本。' + (j.err7 ? '（' + esc(j.err7) + '）' : '') + '</p>';
      if (j.ready && REL) {
        var PF = REL.perf, okIcon = function (o) { return o === true ? '✅' : o === 'warn' ? '🟡' : '❌'; };
        p7 = '<h6>✅ 發布前檢查</h6>' +
          '<p class="gm-line">結果：<b>' + (REL.ready ? '✅ 都通過了，可以正式切換' + (REL.mode === 'on' ? '（目前已經是正式切換）' : '') : '還有項目沒有通過') + '</b></p>' +
          '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th></th><th>項目</th><th>說明</th></tr></thead><tbody>' + REL.list.map(function (x) { return '<tr><td>' + okIcon(x.ok) + '</td><td>' + esc(x.t) + '</td><td><small>' + esc(x.d) + '</small></td></tr>'; }).join('') + '</tbody></table></div>' +
          (PF ? '<p class="gm-line">上次效能測試（' + tstr(PF.at) + '，' + PF.n + ' / ' + PF.total + ' 位玩家，花了 ' + Math.round(PF.ms / 100) / 10 + ' 秒）：</p>' +
            '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>讀取方式</th><th>存檔（平均／最慢）</th><th>錢包（平均／最慢）</th></tr></thead><tbody>' +
            [['試算表', 'ss', 'sw'], ['雲端資料庫（直接讀 Drive）', 'ds', 'dw'], ['雲端資料庫（快取）', 'cs', 'cw']].map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + PF.avg[r[1]] + '／' + PF.max[r[1]] + ' 毫秒</td><td>' + PF.avg[r[2]] + '／' + PF.max[r[2]] + ' 毫秒</td></tr>'; }).join('') + '</tbody></table></div>' +
            (PF.bad.length ? '<p class="tc-tip">⚠️ 內容不一樣（這些玩家已經先改讀試算表，請重新同步）：' + PF.bad.map(function (x) { return esc(x.n) + '（' + esc(x.k) + '）'; }).join('、') + '</p>' : '') +
            (PF.dup.length ? '<p class="tc-tip">⚠️ 錢包裡有重複的交易編號：' + PF.dup.map(function (x) { return esc(x.n) + '（' + x.c + ' 個）'; }).join('、') + '</p>' : '') +
            (PF.priv.length ? '<p class="tc-tip">⚠️ 這些有開放分享，請到雲端硬碟改回「限制」：' + PF.priv.map(esc).join('、') + '</p>' : '') +
            (PF.miss.length ? '<p class="tc-tip">雲端資料庫還沒有這些玩家的存檔或錢包（沒有計時，可以按重新同步）：' + PF.miss.map(esc).join('、') + '</p>' : '') +
            (PF.skip ? '<p class="tc-tip">時間不夠，有 ' + PF.skip + ' 位沒有測到。</p>' : '') : '') +
          '<div class="tc-bar"><button class="tc-btn ghost" data-dperf="1">⏱ 執行效能與一致性測試</button></div>' +
          '<p class="tc-tip">效能測試只讀資料，不會修改任何東西：平均抽最多 8 位玩家，分別計時讀試算表和讀雲端資料庫的存檔和錢包，同時比對內容是否一樣、錢包的交易編號有沒有重複、玩家資料有沒有被公開分享（大約 10～40 秒）。' +
          '「正式切換」需要 3 天內做過一次全部正常的效能測試。🟡 是提醒，不會擋住正式切換。</p>';
      }
      var mirErr = j.mirErr ? '<p class="tc-tip">⚠️ 同步寫入失敗過 ' + j.mirErr.c + ' 次（最近一次：' + tstr(j.mirErr.at) + '・' + esc(j.mirErr.n) + '・' + esc(j.mirErr.m) + '）。遊戲不受影響，請執行逐筆比對，再重新同步不一致的玩家。</p>' : '';
      box.innerHTML = '<section class="tc-sec gm-dsb">' + head +
        '<p class="gm-line">狀態：<b>' + (j.ready ? '✅ 已建立' : '還沒有建立') + '</b>' + (j.ready ? '　隱私：<b>' + (j.private ? '🔒 只有擁有者看得到' : '⚠️ 這些有開放分享，請到雲端硬碟改回「限制」：' + esc((j.notPrivate || []).join('、'))) + '</b>　玩家資料夾：<b>' + j.players + '</b> 個' + (j.gone ? '（另有 ' + j.gone + ' 個已刪除帳號的資料保留著）' : '') : '') + '</p>' +
        '<p class="gm-line">開放給玩家：<b>' + (j.open ? '已開放' : '還沒有（遊戲仍然讀試算表）') + '</b>　最近一次自我測試：<b>' + last + '</b></p>' +
        '<div class="tc-bar"><button class="tc-btn ghost" data-ds="init">' + (j.ready ? '🔍 檢查資料夾' : '📁 建立雲端資料庫') + '</button><button class="tc-btn ghost" data-ds="selftest">🧪 執行自我測試</button>' + (j.url ? '<a class="tc-btn ghost" href="' + esc(j.url) + '" target="_blank" rel="noopener">開啟資料夾</a>' : '') + '</div>' + rows +
        (j.ready && j.mirror === undefined ? '<h6>🚚 第二階段：搬移資料</h6><p class="tc-tip">⚠️ 雲端後台還是第一階段的版本，所以還不能搬移。請把最新的「星語雲端資料庫.gs」和「星語魔法學院雲端.gs」整份貼進 Apps Script，再按「部署 → 管理部署作業 → 編輯（鉛筆）→ 版本：新版本 → 部署」。只按儲存不會更新正在運作的網頁應用程式。</p>' : '') +
        (j.ready && j.mirror !== undefined ? '<h6>🚚 第二階段：搬移資料</h6>' +
          '<p class="gm-line">搬移：<b>' + migTxt + '</b>' + (M && M.snap ? '　唯讀備份：<a href="' + esc(M.snap.url) + '" target="_blank" rel="noopener">' + esc(M.snap.name) + '</a>' : '') + '</p>' +
          '<p class="gm-line">同步寫入：<b>' + mir + '</b>　逐筆比對：<b>' + chkTxt + '</b></p>' + mirErr +
          '<p class="gm-line gm-dsprog" hidden></p>' +
          '<div class="tc-bar">' + (running ? '<button class="tc-btn" data-dj="mig">▶️ 繼續搬移</button>' : '<button class="tc-btn" data-dj="mig">' + (M ? '🔁 重新搬移全部' : '🚚 開始搬移') + '</button>') +
          '<button class="tc-btn ghost" data-dj="chk"' + (M ? '' : ' disabled') + '>' + (crun ? '▶️ 繼續比對' : '🔎 逐筆比對') + '</button>' +
          (C && C.bad.length ? '<button class="tc-btn ghost" data-dre="1">🔁 重新同步不一致的玩家（' + (C.badN || C.bad.length) + ' 位）</button>' : '') +
          (M ? '<button class="tc-btn ghost" data-dmir="' + (j.mirror ? '0' : '1') + '">' + (j.mirror ? '⏸ 關閉同步寫入' : '▶️ 打開同步寫入') + '</button>' : '') + '</div>' +
          (M && M.fail.length ? '<p class="tc-tip">搬移失敗的帳號（可以按「重新同步」再試）：</p>' + nameList(M.fail, '原因') : '') +
          (C && C.fail.length ? '<p class="tc-tip">比對時發生錯誤的帳號：</p>' + nameList(C.fail, '原因') : '') +
          (C && C.bad.length ? '<p class="tc-tip">和試算表不一樣的地方' + (C.badN ? '（只列前 ' + C.bad.length + ' 位）' : '') + '：</p>' + nameList(C.bad, '不一樣的資料') : '') +
          (C && C.extra.length ? '<p class="tc-tip">雲端資料庫有、試算表已經沒有的帳號（不會自動刪除）：' + C.extra.map(esc).join('、') + '</p>' : '') +
          '<p class="tc-tip">按「開始搬移」會先把整份試算表複製一份唯讀備份到「星語雲端資料庫/備份」，打開同步寫入，再一位一位把帳號資料、錢包、存檔、學習紀錄、帳號紀錄和資源紀錄複製到每位玩家的 UID 資料夾（每批約 50 秒，畫面會自動接著做，請不要關掉這一頁；關掉了再按「繼續搬移」就好）。' +
          '同步寫入打開後，玩家存檔、錢包和資源紀錄寫進試算表時，也會同時寫一份到雲端資料庫。學習紀錄和帳號紀錄這一階段還是搬移當下的副本：搬移後有新紀錄的玩家，比對時會列出「學習紀錄：○○」，按重新同步就會補上。之後的階段才會改成遊戲直接讀寫雲端資料庫。</p>' : '') + p4 + p7 + p3 + '</section>';
      box.querySelectorAll('[data-ds]').forEach(function (b) {
        b.onclick = function () {
          var op = b.dataset.ds; b.disabled = true; b.textContent = op === 'init' ? '處理中…' : '測試中…（大約 10～30 秒）';
          call('adminDs', { op: op }).then(function (r) { toast(op === 'init' ? '✅ 雲端資料庫已建立／檢查完成' : r.ok ? '✅ 自我測試全部通過' : '⚠️ 自我測試有項目沒通過'); dsPanel(box, op === 'selftest' ? r : res); })
            .catch(function (e) { toast('⚠️ ' + e.message); dsPanel(box, res); });
        };
      });
      var prog = box.querySelector('.gm-dsprog'), busy = function () { box.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); prog.hidden = false; };
      var loop = function (stepOp, first, what) { // 一批一批做，直到完成（離開這一頁就停）
        busy(); prog.textContent = '⏳ ' + what + '中，第一批大約 1 分鐘…';
        var go = function (p) {
          p.then(function (r) {
            var J = r.job; prog.textContent = '⏳ ' + what + '中 ' + J.i + ' / ' + J.total + ' 位…（請不要關掉這一頁）';
            if (J.end || !document.body.contains(box)) { toast(J.end ? '✅ ' + what + '完成' : what + '暫停，回到這一頁按「繼續」'); dsPanel(box); return; }
            go(call('adminDs', { op: stepOp }));
          }).catch(function (e) { toast('⚠️ ' + e.message); dsPanel(box); });
        };
        go(first);
      };
      box.querySelectorAll('[data-dj]').forEach(function (b) {
        b.onclick = function () {
          var mig = b.dataset.dj === 'mig', cont = mig ? running : crun;
          if (mig && !cont && !confirm((M ? '重新搬移全部玩家？\n\n' : '開始搬移？\n\n') + '會先把整份試算表複製一份唯讀備份，打開同步寫入，再把每位玩家的資料複製到雲端資料庫（沒有變動的文件不會重寫）。\n試算表和原本的玩家存檔都不會被修改或刪除。\n\n搬移時請不要關掉這一頁。')) return;
          loop(mig ? 'migStep' : 'chkStep', call('adminDs', { op: cont ? (mig ? 'migStep' : 'chkStep') : (mig ? 'migStart' : 'chkStart'), force: mig && !!M }), mig ? '搬移' : '比對');
        };
      });
      var re = box.querySelector('[data-dre]');
      if (re) re.onclick = function () { // 30 位一批重新同步
        var names = C.bad.map(function (x) { return x.n; }), done = 0, fail = [];
        busy();
        var next = function () {
          if (!names.length || !document.body.contains(box)) { toast((fail.length ? '⚠️ ' : '✅ ') + '重新同步 ' + done + ' 位' + (fail.length ? '，' + fail.length + ' 位失敗：' + fail.map(function (x) { return x.n + '（' + x.m + '）'; }).join('、') : '') + '；可以再執行一次逐筆比對確認'); dsPanel(box); return; }
          prog.textContent = '⏳ 重新同步中，已完成 ' + done + ' 位，還有 ' + names.length + ' 位…';
          call('adminDs', { op: 'resync', names: names.splice(0, 30) }).then(function (r) { done += r.ok.length; fail = fail.concat(r.fail); next(); }).catch(function (e) { toast('⚠️ ' + e.message); dsPanel(box); });
        };
        next();
      };
      box.querySelectorAll('[data-p3]').forEach(function (b) {
        b.onclick = function () {
          var k = b.dataset.p3, on = b.dataset.on === '1';
          if (k === 'list') return p3List(box.querySelector('.gm-p3list'));
          if ((k === 'rank' || k === 'bak') && !on && !confirm(k === 'rank' ? '關閉排行榜定時計算？\n\n關閉後玩家看排行榜時會改回即時計算。' : '關閉雲端資料庫每日備份？\n\n已經做好的備份不會被刪除。')) return;
          busy();
          call('adminDs', k === 'rankNow' ? { op: 'rankNow' } : { op: k === 'rank' ? 'rankTrig' : 'bakTrig', on: on }).then(function (r) {
            toast(k === 'rankNow' ? '✅ 排行榜已重新計算（' + r.info.ms + ' 毫秒）' : (on ? '✅ 已打開' : '已關閉') + (k === 'rank' ? '排行榜定時計算' : '每日備份')); dsPanel(box);
          }).catch(function (e) { toast('⚠️ ' + e.message); dsPanel(box); });
        };
      });
      var bk = box.querySelector('[data-bk]');
      if (bk) bk.onclick = function () {
        if (!brun && !confirm('立即備份雲端資料庫？\n\n會把每位玩家在雲端資料庫的文件壓縮存一份到「星語雲端資料庫/備份」，不會修改任何資料。\n備份時請不要關掉這一頁（關掉了再按「繼續備份」就好）。')) return;
        loop('bakStep', call('adminDs', { op: brun ? 'bakStep' : 'bakStart' }), '備份');
      };
      box.querySelectorAll('[data-rdm]').forEach(function (b) {
        b.onclick = function () {
          var m = b.dataset.rdm, msg = { off: '改回讀試算表？\n\n遊戲全部改回讀試算表（同步寫入照常進行）。', shadow: '開始試跑？\n\n遊戲仍然讀試算表，另外讀一份雲端資料庫來比對，發現不一樣會記在這裡。玩家不會感覺到差別。', on: '正式切換？\n\n只有讀取的地方（玩家定時檢查、下載存檔、看錢包、老師查看資料）會改讀雲端資料庫。\n會改到錢或存檔的動作仍然以試算表為準，試算表也會繼續寫入。\n有問題可以隨時按「讀試算表」改回來。' }[m];
          if (!confirm(msg)) return;
          busy(); call('adminDs', { op: 'readMode', mode: m }).then(function () { toast({ off: '已改回讀試算表', shadow: '✅ 開始試跑', on: '✅ 已切換成讀雲端資料庫' }[m]); dsPanel(box); }).catch(function (e) { toast('⚠️ ' + e.message); dsPanel(box); });
        };
      });
      var pf = box.querySelector('[data-dperf]');
      if (pf) pf.onclick = function () {
        pf.disabled = true; pf.textContent = '測試中…（大約 10～40 秒）';
        call('adminDs', { op: 'perf' }).then(function (r) { toast(r.perf.ok ? '✅ 效能與一致性測試全部正常' : '⚠️ 測試發現問題，請看下面的說明'); dsPanel(box); }).catch(function (e) { toast('⚠️ ' + e.message); dsPanel(box); });
      };
      var mb = box.querySelector('[data-dmir]');
      if (mb) mb.onclick = function () {
        var on = mb.dataset.dmir === '1';
        if (!on && !confirm('關閉同步寫入？\n\n關閉後玩家的存檔、錢包只會寫進試算表，雲端資料庫會慢慢和試算表不一樣；之後打開時請再執行逐筆比對並重新同步。' + (j.rd && j.rd.mode !== 'off' ? '\n讀取也會自動改回讀試算表。' : ''))) return;
        busy(); call('adminDs', { op: 'mirror', on: on }).then(function () { toast(on ? '✅ 已打開同步寫入，建議接著執行逐筆比對' : '已關閉同步寫入'); dsPanel(box); }).catch(function (e) { toast('⚠️ ' + e.message); dsPanel(box); });
      };
    }).catch(function (e) { box.innerHTML = '<section class="tc-sec gm-dsb">' + head + '<p class="tc-tip">' + esc(e.message) + '</p></section>'; });
  }
  function p3List(box) { // 雲端資料庫備份清單：預覽、還原一位玩家
    if (!box) return;
    box.innerHTML = '<p class="tc-wait">讀取備份清單…</p>';
    call('adminDs', { op: 'bakList' }).then(function (j) {
      var L = j.list || [];
      box.innerHTML = !L.length ? '<p class="tc-tip">還沒有雲端資料庫備份。</p>' : '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>備份</th><th>時間</th><th>玩家</th><th>大小</th><th></th></tr></thead><tbody>' + L.map(function (x) {
        return '<tr><td><a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.name) + '</a></td><td>' + tstr(x.at) + (x.by ? '・' + esc(x.by) : '') + '</td><td>' + (x.done ? x.players + ' 位' + (x.fail ? '（⚠️ ' + x.fail + ' 位失敗）' : '') : '⏳ 沒有完成') + '</td><td>' + bytes(x.size) + '</td><td>' + (x.done ? '<button class="tc-btn ghost" data-bid="' + esc(x.id) + '">↺ 還原一位玩家</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="gm-p3rs"></div>';
      box.querySelectorAll('[data-bid]').forEach(function (b) {
        b.onclick = function () {
          var x = L.filter(function (y) { return y.id === b.dataset.bid; })[0], rs = box.querySelector('.gm-p3rs');
          rs.innerHTML = '<form class="tc-form"><h4>↺ 從「' + esc(x.name) + '」還原一位玩家</h4><label>帳號 <input name="who" required maxlength="16" autocomplete="off"></label> <button class="tc-btn ghost" type="button" data-peek="1">🔍 先看看備份內容</button><div class="gm-p3peek"></div>' +
            '<label>還原原因 <input name="why" required maxlength="200" placeholder="例如：玩家資料錯亂，還原到昨天"></label><div class="tc-bar"><button class="tc-btn" type="submit">↺ 還原</button></div>' +
            '<p class="tc-tip">只會改雲端資料庫裡這位玩家的文件；還原前會先另存一份他現在的資料。目前遊戲仍然讀試算表，所以玩家在遊戲裡看到的不會改變。</p></form>';
          var f = rs.querySelector('form'), who = function () { return f.who.value.trim(); };
          rs.querySelector('[data-peek]').onclick = function () {
            var pk = rs.querySelector('.gm-p3peek'); if (!who()) return toast('請先輸入帳號');
            pk.innerHTML = '<p class="tc-wait">讀取中…</p>';
            call('adminDs', { op: 'bakPeek', id: x.id, name: who() }).then(function (r) {
              var br = function (o) { return o ? '第 ' + o.v + ' 版・' + tstr(o.at) + '・' + o.kb + ' KB' : '（沒有）'; };
              pk.innerHTML = (r.gone ? '<p class="tc-tip">這個帳號在備份時已經被刪除（' + tstr(r.gone) + '）。</p>' : '') + '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>文件</th><th>備份裡（' + tstr(r.at) + '）</th><th>現在</th></tr></thead><tbody>' + r.docs.map(function (d) { return '<tr><td>' + esc(d.doc) + '</td><td><small>' + br(d.bak) + '</small></td><td><small>' + br(d.now) + '</small></td></tr>'; }).join('') + '</tbody></table></div>';
            }).catch(function (e) { pk.innerHTML = '<p class="tc-tip">⚠️ ' + esc(e.message) + '</p>'; });
          };
          f.onsubmit = function (ev) {
            ev.preventDefault();
            if (!confirm('把「' + who() + '」在雲端資料庫的資料還原成「' + x.name + '」的內容？\n\n還原前會先另存一份他現在的資料。')) return;
            var sb = f.querySelector('[type=submit]'); sb.disabled = true; sb.textContent = '還原中…';
            call('adminDs', { op: 'bakRestore', id: x.id, name: who(), reason: f.why.value.trim() }).then(function (r) {
              toast('✅ 已還原 ' + r.docs.length + ' 份文件；還原前的資料另存在「' + r.safe + '」'); rs.innerHTML = '';
            }).catch(function (e) { toast('⚠️ ' + e.message); sb.disabled = false; sb.textContent = '↺ 還原'; });
          };
        };
      });
    }).catch(function (e) { box.innerHTML = '<p class="tc-tip">⚠️ ' + esc(e.message) + '</p>'; });
  }
  function restoreForm(id, info) {
    var box = el('tcOv').querySelector('.gm-restore'); box.hidden = false; box.innerHTML = '<p class="tc-wait">讀取備份內容…</p>'; if (box.scrollIntoView) box.scrollIntoView({ block: 'start' });
    call('adminBackupInfo', { id: id }).then(function (j) {
      box.innerHTML = '<form class="tc-form"><h4>↺ 從「' + esc(info ? info.name : id) + '」還原</h4><p class="tc-tip">備份時間 ' + tstr(j.at) + '・建立者 ' + esc(j.by || '') + '</p>' +
        '<div class="gm-parts">' + [['shop', '🛍️ 商店商品（' + j.items + ' 筆）', j.items], ['news', '📢 公告（' + j.news + ' 則）', 1], ['mail', '✉️ 訊息（' + j.mails + ' 封）', 1], ['settings', '⚙️ 系統設定', 1], ['player', '👤 單一玩家的存檔與錢包（' + (j.players || []).length + ' 位）', (j.players || []).length]].map(function (p) {
          return '<label' + (p[2] > 0 ? '' : ' class="off" title="這份備份裡沒有資料"') + '><input type="radio" name="part" value="' + p[0] + '"' + (p[2] > 0 ? '' : ' disabled') + '> ' + p[1] + '</label>';
        }).join('') + '</div>' +
        '<select name="who" aria-label="要還原的玩家" hidden><option value="">請選擇玩家…</option>' + (j.players || []).map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select>' +
        '<label>還原原因（必填）</label><input name="reason" placeholder="例如：玩家誤刪卡片">' +
        '<p class="tc-tip">還原玩家前，系統會先把他目前的存檔和錢包另存到雲端硬碟「備份／復原前保留」；還原後，那位玩家的畫面會在 1 分鐘內自動更新。</p>' +
        '<div class="gm-btns"><button class="tc-btn send">確認還原</button><button type="button" class="tc-btn ghost cancel">取消</button></div></form>';
      var f = box.querySelector('form');
      f.querySelectorAll('[name=part]').forEach(function (r) { r.onchange = function () { f.who.hidden = f.part.value !== 'player'; }; });
      f.querySelector('.cancel').onclick = function () { box.hidden = true; };
      f.onsubmit = function (e) {
        e.preventDefault();
        var part = f.part.value, why = f.reason.value.trim();
        if (!part) return toast('請選擇要還原的項目');
        if (!why) return toast('請填寫還原原因');
        if (part === 'player' && !f.who.value) return toast('請選擇要還原的玩家');
        var label = f.querySelector('[name=part]:checked').parentNode.textContent.trim();
        if (!confirm('確定要把「' + (part === 'player' ? f.who.value + ' 的存檔' : label) + '」還原成備份時的樣子？\n目前的資料會被取代。')) return;
        call('adminRestore', { id: id, part: part, name: f.who.value, reason: why }).then(function () {
          tc.loaded = false; try { localStorage.removeItem('zodiac_wishshop_cache'); } catch (er) { }
          toast('✅ 已還原'); box.hidden = true;
        }).catch(function (er) { toast('⚠️ ' + er.message); });
      };
    }).catch(function (e) { box.innerHTML = '<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'; });
  }

  /* ----- 系統設定 ----- */
  function paintSettings() {
    tcBody('<p class="tc-wait">讀取中…</p>');
    call('adminSettings').then(function (j) {
      var s = j.settings || {};
      tcBody('<div class="tc-cols"><form class="tc-form" autocomplete="off"><h4>🛠 維護模式</h4>' +
        '<label class="tc-chk"><input type="checkbox" name="maint"' + (s.maint ? ' checked' : '') + '> 開啟維護模式</label>' +
        '<p class="tc-tip">開啟後一般玩家不能登入，已經在玩的玩家 1 分鐘內會看到維護畫面；管理員不受影響。</p>' +
        '<label>維護時顯示的訊息</label><textarea name="msg" rows="3" maxlength="200">' + esc(s.msg || '') + '</textarea>' +
        '<h4 style="margin-top:14px">💾 每日自動備份</h4>' +
        (url() ? '<label class="tc-chk"><input type="checkbox" name="auto"' + (j.auto ? ' checked' : '') + '> 每天凌晨 3 點自動備份（保留最近 30 份）</label>' : '<p class="tc-tip">本機預覽模式沒有自動備份，請到「備份與還原」手動備份。</p>') +
        '<label>修改原因（會記在操作紀錄）</label><input name="reason" placeholder="例如：更新商店前先維護">' +
        '<button class="tc-btn send">💾 儲存設定</button></form>' +
        '<div class="tc-cloud"><h4>☁️ Google 雲端（GAS）連線</h4>' +
        (url() ? '<p>目前連線網址：<code>' + esc(url()) + '</code></p>' : '<p>目前是 <b>本機預覽模式</b>：所有資料只存在這個瀏覽器，別台電腦看不到。</p>') +
        '<ol><li>依照 <code>GAS/雲端設定說明.md</code> 建立試算表、貼上 <code>GAS/星語魔法學院雲端.gs</code> 並部署。</li>' +
        '<li>把「網頁應用程式網址」貼到 <code>cloud-config.js</code> 的 <code>url</code>。</li>' +
        '<li>重新整理網頁，回到這裡按「測試連線」。</li></ol>' +
        '<button class="tc-btn ping">🔌 測試連線</button> <span class="tc-ping"></span></div></div>');
      var body = el('tcOv').querySelector('.tc-body'), f = body.querySelector('form');
      f.onsubmit = function (e) {
        e.preventDefault();
        var d = { maint: f.maint.checked, msg: f.msg.value.trim() }; if (f.auto) d.auto = f.auto.checked;
        if (d.maint && !s.maint && !confirm('開啟維護模式後，一般玩家會暫時不能玩。確定嗎？')) return;
        call('adminSaveSettings', { settings: d, reason: f.reason.value.trim() }).then(function () { toast('✅ 設定已儲存'); paintSettings(); }).catch(function (er) { toast('⚠️ ' + er.message); });
      };
      body.querySelector('.ping').onclick = function () {
        var o = body.querySelector('.tc-ping'); o.textContent = '連線中…';
        call('ping').then(function (p) { o.textContent = p.mode === 'preview' ? '✅ 本機預覽模式正常' : '✅ 雲端連線成功（' + (ROLES[p.role] || '未登入') + '）'; })
          .catch(function (er) { o.textContent = '⚠️ ' + er.message; });
      };
    }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
  }

  /* =====================================================================
     遊戲內容：卡牌／道具／召喚（草稿 → 確認發布 → 玩家自動讀取）
     ===================================================================== */
  var RAR_ZH = { N: '基礎', R: '進階', SR: '精良', SSR: '傳說' }, RARS = ['N', 'R', 'SR', 'SSR'];
  var cf = { base: null, draft: null, pub: null, hist: [], loaded: false, dirty: false, sel: {}, q: '', el: '', rar: '', st: '', sort: 'id' };
  function cfNorm(c) { c = c ? JSON.parse(JSON.stringify(c)) : {}; c.cards = c.cards || {}; c.added = c.added || []; c.items = c.items || {}; c.summon = c.summon || {}; c.battle = c.battle || {}; c.stages = c.stages || {}; c.monsters = c.monsters || {}; c.tower = c.tower || {}; c.matst = c.matst || {}; c.words = c.words || {}; c.quiz = c.quiz || {}; c.images = c.images || {}; c.layout = c.layout || {}; return c; }
  function cfFlat(c) {
    var o = {}; c = c || {};
    ['cards', 'items'].forEach(function (sec) { Object.keys(c[sec] || {}).forEach(function (id) { Object.keys(c[sec][id]).forEach(function (f) { o[sec + '.' + id + '.' + f] = c[sec][id][f]; }); }); });
    (c.added || []).forEach(function (a) { Object.keys(a).forEach(function (f) { if (f !== 'id') o['added.' + a.id + '.' + f] = a[f]; }); });
    var s = c.summon || {};
    Object.keys(s).forEach(function (k) { if (s[k] && typeof s[k] === 'object') Object.keys(s[k]).forEach(function (r) { o['summon.' + k + '.' + r] = s[k][r]; }); else o['summon.' + k] = s[k]; });
    ['battle', 'stages', 'monsters', 'tower', 'matst', 'words', 'quiz', 'layout'].forEach(function (sec) { if (c[sec]) flatAny(sec, c[sec], o, 0); });
    Object.keys((c.images || {}).replace || {}).forEach(function (p) { o['images.replace.' + p] = c.images.replace[p]; });
    return o;
  }
  function cfAll() { return Object.keys(SEC_PERM).every(function (k) { return can(SEC_PERM[k]); }); }
  function cfMine(c) { // 只看自己負責的部分（教師：教材題庫；美術：圖片版面）
    if (cfAll()) return c; var o = {};
    Object.keys(SEC_PERM).forEach(function (k) { if (can(SEC_PERM[k]) && c && c[k] !== undefined) o[k] = c[k]; });
    return o;
  }
  function flatAny(pre, v, o, d) { if (v && typeof v === 'object' && !Array.isArray(v) && d < 4) Object.keys(v).forEach(function (k) { flatAny(pre + '.' + k, v[k], o, d + 1); }); else o[pre] = v; }
  function cfDiff(a, b) {
    var fa = cfFlat(a), fb = cfFlat(b), be = {}, af = {}, n = 0;
    Object.keys(fa).concat(Object.keys(fb)).forEach(function (k) {
      if (k in be) return;
      if (JSON.stringify(fa[k]) !== JSON.stringify(fb[k])) { be[k] = fa[k] === undefined ? '（原本設定）' : fa[k]; af[k] = fb[k] === undefined ? '（原本設定）' : fb[k]; n++; }
    });
    return { before: be, after: af, n: n };
  }
  function needCfg(fn) {
    if (!cf.base) cf.base = window.CG && CG.baseData ? CG.baseData() : { cards: [], items: [], summon: { rate: {}, ratio: {} }, elements: [] };
    if (cf.loaded) return fn();
    tcBody('<p class="tc-wait">讀取遊戲設定中…</p>');
    call('adminCfgGet').then(function (j) {
      cf.pub = cfNorm(j.pub); cf.draft = cfNorm(j.draft || j.pub); cf.hist = j.hist || []; cf.loaded = true; cf.dirty = false; fn();
    }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
  }
  function cfTouch() { cf.dirty = true; var s = el('tcOv') && el('tcOv').querySelector('.gm-cfgst'); if (s) s.innerHTML = cfStatus(); }
  function cfStatus() {
    var n = cfDiff(cfMine(cf.pub), cfMine(cf.draft)).n, p = cf.pub || {};
    return '正式版：' + (p.ver ? '<b>' + tstr(p.at) + '</b>（' + esc(p.by || '') + '）' : '<b>遊戲原本設定</b>') +
      '・草稿：' + (n ? '<b class="gm-pend">' + n + ' 項修改還沒發布</b>' : '和正式版相同') + (cf.dirty ? '<b class="gm-unsaved">（有修改還沒存成草稿）</b>' : '');
  }
  function cfBar() {
    return '<div class="gm-cfgbar"><span class="gm-cfgst">' + cfStatus() + '</span>' +
      '<button class="tc-btn ghost gm-sm cf-hist">🕘 歷史版本</button><button class="tc-btn ghost gm-sm cf-drop">↩ 放棄未發布的修改</button>' +
      '<button class="tc-btn ghost cf-save">💾 儲存草稿</button><button class="tc-btn cf-pub">🚀 確認發布</button></div>';
  }
  function cfBind(repaint) {
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelector('.cf-save').onclick = function () {
      call('adminCfgSave', { draft: cf.draft }).then(function (j) { cf.draft = cfNorm(j.draft); cf.dirty = false; toast('💾 草稿已儲存（玩家還看不到）'); repaint(); })
        .catch(function (e) { toast('⚠️ ' + e.message); });
    };
    body.querySelector('.cf-pub').onclick = function () {
      var bad = sumCheck(cf.draft.summon); if (bad) return toast('⚠️ ' + bad);
      var d = cfDiff(cfMine(cf.pub), cfMine(cf.draft)); if (!d.n) return toast('草稿和正式版一樣，沒有需要發布的修改');
      var why = prompt('確認發布 ' + d.n + ' 項修改？\n發布後所有玩家會在 1 分鐘內（或下次開啟遊戲時）套用；正在戰鬥中的玩家會等戰鬥結束回到首頁才套用。\n\n請輸入發布原因：');
      if (why == null) return; if (!why.trim()) return toast('請填寫發布原因');
      call('adminCfgPublish', { draft: cf.draft, reason: why.trim() }).then(function (j) {
        cf.pub = cfNorm(j.pub); cf.draft = cfNorm(j.draft || j.pub); cf.dirty = false;
        cf.hist.unshift({ id: '', name: '正式版（剛剛發布）', at: j.pub.at }); toast('🚀 已發布！玩家會自動套用新設定'); repaint();
      }).catch(function (e) { toast('⚠️ ' + e.message); });
    };
    body.querySelector('.cf-drop').onclick = function () {
      if (!cfDiff(cfMine(cf.pub), cfMine(cf.draft)).n && !cf.dirty) return toast('沒有未發布的修改');
      if (!confirm(cfAll() ? '放棄所有還沒發布的修改，回到目前的正式版？' : '放棄你負責的部分還沒發布的修改，回到目前的正式版？')) return;
      if (cfAll()) cf.draft = cfNorm(cf.pub); else Object.keys(SEC_PERM).forEach(function (k) { if (can(SEC_PERM[k])) cf.draft[k] = JSON.parse(JSON.stringify(cf.pub[k] || (k === 'added' ? [] : {}))); });
      call('adminCfgSave', { draft: cf.draft }).then(function (j) { cf.draft = cfNorm(j.draft); cf.dirty = false; toast('已回到正式版'); repaint(); }).catch(function (e) { toast('⚠️ ' + e.message); });
    };
    body.querySelector('.cf-hist').onclick = function () { cfHistory(repaint); };
  }
  function gmModal(html, cls) {
    var m = document.createElement('div'); m.className = 'gm-modal'; m.innerHTML = '<div class="gm-mbox ' + (cls || '') + '"><button type="button" class="gm-mx">✕</button>' + html + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('.gm-mx')) m.remove(); });
    return m;
  }
  function cfHistory(repaint) {
    call('adminCfgGet').then(function (j) {
      cf.hist = j.hist || [];
      var m = gmModal('<h3>🕘 遊戲設定的歷史版本</h3><p class="tc-tip">載入後會變成草稿，檢查沒問題再按「確認發布」才會生效。</p>' +
        '<div class="gm-hlist">' + cf.hist.map(function (h) { return '<div><b>' + tstr(h.at) + '</b><span>' + esc(h.name) + '</span><button class="tc-btn ghost gm-sm" data-h="' + esc(h.id) + '">載入成草稿</button></div>'; }).join('') +
        (cf.hist.length ? '' : '<p class="tc-tip">還沒有發布過</p>') + '</div>' +
        '<div class="gm-hreset"><button class="tc-btn ghost danger gm-sm" data-h="__base">全部還原成遊戲原本設定（載入成草稿）</button></div>');
      m.querySelectorAll('[data-h]').forEach(function (b) {
        b.onclick = function () {
          var p = b.dataset.h === '__base' ? Promise.resolve({ cfg: {} }) : call('adminCfgHist', { id: b.dataset.h });
          p.then(function (r) { var c = cfNorm(r.cfg); delete c.ver; delete c.at; delete c.by; delete c.reason; cf.draft = c; cfTouch(); m.remove(); toast('已載入成草稿，確認後按「確認發布」'); repaint(); })
            .catch(function (e) { toast('⚠️ ' + e.message); });
        };
      });
    }).catch(function (e) { toast('⚠️ ' + e.message); });
  }

  /* ----- 卡牌管理 ----- */
  var CF_FIELDS = [['zh', '中文名稱', 'text'], ['en', '英文名稱', 'text'], ['el', '屬性', 'el'], ['rar', '初始稀有度', 'rar'], ['maxRar', '最高稀有度（進化上限）', 'maxrar'], ['race', '種族', 'text'], ['job', '職業', 'text'],
    ['hpM', '生命（Lv100）', 'num'], ['atkM', '攻擊（Lv100）', 'num'], ['recM', '回復（Lv100）', 'num'], ['cd', '主動技能 CD（回合）', 'num'],
    ['skillName', '主動技能名稱', 'text'], ['skillDesc', '主動技能說明', 'area'], ['leadName', '隊長技能名稱', 'text'], ['leadDesc', '隊長技能說明', 'area'], ['leadMult', '隊長技能倍率', 'num'],
    ['art', '立繪圖片（路徑）', 'path'], ['avatar', '頭像圖片（路徑）', 'path'], ['sentence', '英文例句', 'text'], ['story', '故事', 'area'], ['off', '停用（不會從召喚抽到，已持有的玩家照常使用）', 'chk']];
  function elName(k) { var e = (cf.base.elements || []).find(function (x) { return x.k === k; }); return e ? e.name : k; }
  function baseCard(id) { return cf.base.cards.find(function (c) { return c.id === +id; }); }
  function addedOf(id) { return cf.draft.added.find(function (a) { return a.id === +id; }); }
  function cardEff(id) {
    id = +id;
    if (id > 1000) { var a = addedOf(id), t = a && baseCard(a.from); if (!a || !t) return null; var e = Object.assign({}, t, a, { added: true, from: a.from }); e.img = a.avatar || a.art || t.img; e.art = a.art || t.art; return e; }
    var b = baseCard(id); if (!b) return null;
    var o = cf.draft.cards[id] || {}, r = Object.assign({}, b, o); r.img = o.avatar || o.art || b.img; r.art = o.art || b.art; r.mod = !!Object.keys(o).length; return r;
  }
  function allCards() { return cf.base.cards.map(function (c) { return cardEff(c.id); }).concat(cf.draft.added.map(function (a) { return cardEff(a.id); }).filter(Boolean)); }
  function setCard(id, patch) { // 只存跟原本不同的欄位
    id = +id;
    if (id > 1000) { // 新增卡：只存和範本不同的欄位（名稱一定要存）
      var a = addedOf(id), t = a && baseCard(a.from);
      if (a) Object.keys(patch).forEach(function (k) { if (patch[k] === '' || patch[k] === false || patch[k] == null || (k !== 'zh' && k !== 'art' && k !== 'avatar' && t && String(patch[k]) === String(t[k]))) delete a[k]; else a[k] = patch[k]; });
      return cfTouch();
    }
    var b = baseCard(id), o = Object.assign({}, cf.draft.cards[id] || {}, patch);
    Object.keys(o).forEach(function (k) { if (o[k] === '' || o[k] === false || o[k] == null || (k !== 'art' && k !== 'avatar' && String(o[k]) === String(b[k]))) delete o[k]; });
    if (Object.keys(o).length) cf.draft.cards[id] = o; else delete cf.draft.cards[id];
    cfTouch();
  }
  function lvStat(v) { return Math.round(v * (.35 + .65 / 100)); }
  function cfCardRows() {
    var q = cf.q.trim().toLowerCase(), L = allCards().filter(function (c) {
      return (!q || (c.zh + ' ' + c.en + ' ' + c.race + ' ' + c.job + ' ' + c.id).toLowerCase().indexOf(q) >= 0) && (!cf.el || c.el === cf.el) && (!cf.rar || c.rar === cf.rar) &&
        (!cf.st || (cf.st === 'mod' ? (c.mod || c.added) : cf.st === 'off' ? c.off : c.added));
    });
    var S2 = { id: function (a, b) { return a.id - b.id; }, rar: function (a, b) { return RARS.indexOf(b.rar) - RARS.indexOf(a.rar) || a.id - b.id; }, atk: function (a, b) { return b.atkM - a.atkM; }, hp: function (a, b) { return b.hpM - a.hpM; }, name: function (a, b) { return a.zh.localeCompare(b.zh, 'zh-Hant'); } };
    L.sort(S2[cf.sort]);
    return L.length ? L.map(function (c) {
      return '<tr class="tc-click' + (c.off ? ' off' : '') + (c.mod || c.added ? ' gm-mod' : '') + '" data-cid="' + c.id + '"><td><input type="checkbox" data-sel="' + c.id + '"' + (cf.sel[c.id] ? ' checked' : '') + '></td>' +
        '<td><img class="gm-face" src="' + esc(c.img) + '" alt=""></td><td>' + (c.added ? '<b class="gm-new">新</b> ' : '') + c.id + '</td><td><b>' + esc(c.zh) + '</b><br><small>' + esc(c.en) + '</small></td>' +
        '<td><span class="gm-el el-' + c.el + '">' + esc(elName(c.el)) + '</span></td><td><span class="gm-rar r-' + c.rar + '">' + RAR_ZH[c.rar] + '</span></td><td>' + esc(c.race) + '／' + esc(c.job) + '</td>' +
        '<td>' + fmt(c.hpM) + '</td><td>' + fmt(c.atkM) + '</td><td>' + fmt(c.recM) + '</td><td>' + c.cd + '</td>' +
        '<td>' + (c.off ? '⛔ 停用' : '✅ 啟用') + (c.mod ? '<br><small class="gm-modt">● 已修改</small>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="12" class="tc-tip" style="text-align:center;padding:30px">沒有符合的卡牌</td></tr>';
  }
  function paintCards() {
    var nsel = Object.keys(cf.sel).filter(function (k) { return cf.sel[k]; }).length;
    tcBody(cfBar() + '<div class="tc-bar"><input class="tc-search" placeholder="🔍 搜尋名稱、種族、職業、編號" value="' + esc(cf.q) + '">' +
      '<select class="f-el"><option value="">全部屬性</option>' + cf.base.elements.map(function (e) { return '<option value="' + e.k + '"' + (cf.el === e.k ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('') + '</select>' +
      '<select class="f-rar"><option value="">全部稀有度</option>' + RARS.map(function (r) { return '<option value="' + r + '"' + (cf.rar === r ? ' selected' : '') + '>' + RAR_ZH[r] + '</option>'; }).join('') + '</select>' +
      '<select class="f-st"><option value="">全部狀態</option>' + [['mod', '已修改'], ['off', '停用中'], ['new', '新增的卡']].map(function (x) { return '<option value="' + x[0] + '"' + (cf.st === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
      '<select class="f-sort">' + [['id', '依編號'], ['rar', '依稀有度'], ['atk', '依攻擊'], ['hp', '依生命'], ['name', '依名稱']].map(function (x) { return '<option value="' + x[0] + '"' + (cf.sort === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
      '<button class="tc-btn ghost add" style="margin-left:auto">＋ 新增卡牌</button></div>' +
      '<div class="gm-batch"' + (nsel ? '' : ' hidden') + '>已選 <b>' + nsel + '</b> 張：<button class="tc-btn ghost gm-sm" data-b="off">⛔ 停用</button><button class="tc-btn ghost gm-sm" data-b="on">✅ 啟用</button>' +
      '<button class="tc-btn ghost gm-sm" data-b="pct">📈 數值調整 %</button><button class="tc-btn ghost gm-sm" data-b="clr">取消選取</button></div>' +
      '<div class="tc-table-wrap"><table class="tc-table gm-cards"><thead><tr><th><input type="checkbox" class="selall"></th><th></th><th>編號</th><th>名稱</th><th>屬性</th><th>稀有度</th><th>種族／職業</th><th>生命</th><th>攻擊</th><th>回復</th><th>CD</th><th>狀態</th></tr></thead><tbody>' + cfCardRows() + '</tbody></table></div>');
    var body = el('tcOv').querySelector('.tc-body');
    cfBind(paintCards);
    var redraw = function () { body.querySelector('tbody').innerHTML = cfCardRows(); };
    body.querySelector('.tc-search').addEventListener('input', function (e) { cf.q = e.target.value; redraw(); });
    [['.f-el', 'el'], ['.f-rar', 'rar'], ['.f-st', 'st'], ['.f-sort', 'sort']].forEach(function (x) { body.querySelector(x[0]).onchange = function (e) { cf[x[1]] = e.target.value; redraw(); }; });
    body.querySelector('.selall').onchange = function (e) { body.querySelectorAll('[data-sel]').forEach(function (c) { cf.sel[c.dataset.sel] = e.target.checked; }); paintCards(); };
    body.querySelector('tbody').addEventListener('click', function (e) {
      var s = e.target.closest('[data-sel]'); if (s) { cf.sel[s.dataset.sel] = s.checked; return paintCards(); }
      var tr = e.target.closest('[data-cid]'); if (tr) editCard(+tr.dataset.cid);
    });
    body.querySelectorAll('[data-b]').forEach(function (b) {
      b.onclick = function () {
        var ids = Object.keys(cf.sel).filter(function (k) { return cf.sel[k]; }), op = b.dataset.b;
        if (op === 'clr') { cf.sel = {}; return paintCards(); }
        if (op === 'pct') {
          var p = prompt('把選取的 ' + ids.length + ' 張卡的生命、攻擊、回復調整成原本的幾 %？\n例如 110 = 提高 10%，90 = 降低 10%', '110'); if (p == null) return;
          p = parseFloat(p); if (!(p >= 10 && p <= 500)) return toast('請輸入 10～500 之間的數字');
          ids.forEach(function (id) { var c = cardEff(id); setCard(id, { hpM: Math.round(c.hpM * p / 100), atkM: Math.round(c.atkM * p / 100), recM: Math.round(c.recM * p / 100) }); });
        } else ids.forEach(function (id) { setCard(id, { off: op === 'off' }); });
        toast('已修改 ' + ids.length + ' 張（記得儲存草稿或發布）'); paintCards();
      };
    });
    body.querySelector('.add').onclick = function () {
      var m = gmModal('<h3>＋ 新增卡牌</h3><p class="tc-tip">新卡牌會複製一張現有的卡當範本（技能效果、單字技能沿用範本），再修改名稱、數值和圖片。</p>' +
        '<label class="gm-lb">範本</label><select class="gm-tpl">' + cf.base.cards.map(function (c) { return '<option value="' + c.id + '">#' + c.id + ' ' + esc(c.zh) + '（' + elName(c.el) + '・' + RAR_ZH[c.rar] + '）</option>'; }).join('') + '</select>' +
        '<div class="gm-btns" style="margin-top:14px"><button class="tc-btn send">建立並編輯</button></div>');
      m.querySelector('.send').onclick = function () {
        var from = +m.querySelector('.gm-tpl').value, t = baseCard(from), ids = cf.draft.added.concat(cf.pub.added).map(function (a) { return a.id; }), id = Math.max.apply(null, [1000].concat(ids)) + 1;
        cf.draft.added.push({ id: id, from: from, zh: t.zh + '（新）' }); cfTouch(); m.remove(); paintCards(); editCard(id);
      };
    };
  }
  function editCard(id) {
    var c = cardEff(id); if (!c) return;
    var b = c.added ? baseCard(c.from) : baseCard(id), inPub = c.added && cf.pub.added.some(function (a) { return a.id === id; });
    var arts = []; cf.base.cards.forEach(function (x) { [x.art, x.img].forEach(function (p) { if (p && arts.indexOf(p) < 0) arts.push(p); }); });
    var inp = function (f) {
      var k = f[0], v = k === 'art' ? (c.added ? (addedOf(id).art || '') : ((cf.draft.cards[id] || {}).art || '')) : k === 'avatar' ? (c.added ? (addedOf(id).avatar || '') : ((cf.draft.cards[id] || {}).avatar || '')) : c[k], ph = esc(b[k] == null ? '' : b[k]);
      if (f[2] === 'el') return '<select name="el">' + cf.base.elements.map(function (e) { return '<option value="' + e.k + '"' + (v === e.k ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('') + '</select>';
      if (f[2] === 'rar') return '<select name="rar">' + RARS.map(function (r) { return '<option value="' + r + '"' + (v === r ? ' selected' : '') + '>' + RAR_ZH[r] + '</option>'; }).join('') + '</select>';
      if (f[2] === 'maxrar') return '<select name="maxRar">' + ['N', 'R', 'SR', 'SSR', 'SSR+'].map(function (r) { return '<option value="' + r + '"' + (v === r ? ' selected' : '') + '>' + (RAR_ZH[r] || r) + '</option>'; }).join('') + '</select>';
      if (f[2] === 'area') return '<textarea name="' + k + '" rows="' + (k === 'story' ? 5 : 2) + '" placeholder="' + ph + '">' + esc(v) + '</textarea>';
      if (f[2] === 'chk') return '<label class="tc-chk"><input type="checkbox" name="off"' + (v ? ' checked' : '') + '> ' + f[1] + '</label>';
      if (f[2] === 'path') return '<input name="' + k + '" list="gmArts" value="' + esc(v) + '" placeholder="不填＝沿用原本圖片（' + esc(b.img ? '目前：' + (k === 'art' ? b.art : b.img) : '') + '）">';
      return '<input name="' + k + '"' + (f[2] === 'num' ? ' type="number" step="' + (k === 'leadMult' ? '0.1' : '1') + '" min="1"' : ' maxlength="' + (k === 'sentence' ? 400 : 40) + '"') + ' value="' + esc(v) + '" placeholder="' + ph + '">';
    };
    var m = gmModal('<h3>' + (c.added ? '🆕 新增卡牌 #' + id : '🃏 #' + id + ' ' + esc(b.zh)) + '</h3>' +
      '<datalist id="gmArts">' + arts.map(function (p) { return '<option value="' + esc(p) + '">'; }).join('') + '</datalist>' +
      '<div class="gm-edit"><aside class="gm-prev"><img class="gm-pimg" src="' + esc(c.art) + '" alt=""><img class="gm-pface" src="' + esc(c.img) + '" alt=""><div class="gm-pstat"></div>' +
      (c.added ? '<p class="tc-tip">範本：#' + b.id + ' ' + esc(b.zh) + '</p>' : '<p class="tc-tip">灰色字是原本的設定；清空欄位＝改回原本。</p>') + '</aside>' +
      '<form class="gm-cform">' + CF_FIELDS.map(function (f) { return f[2] === 'chk' ? '<div class="gm-full">' + inp(f) + '</div>' : '<div' + (f[2] === 'area' || f[2] === 'path' ? ' class="gm-full"' : '') + '><label>' + f[1] + '</label>' + inp(f) + '</div>'; }).join('') +
      '<p class="gm-full gm-warn" hidden>⚠️ 已經有玩家持有這張卡時，改稀有度會讓他們手上卡片的數值跟著變。</p></form></div>' +
      '<div class="gm-btns"><button class="tc-btn send">套用到草稿</button>' +
      (c.added ? (inPub ? '' : '<button class="tc-btn ghost danger rm">刪除這張新卡</button>') : '<button class="tc-btn ghost reset">還原成原本設定</button>') +
      '<button class="tc-btn ghost cancel">取消</button></div>', 'gm-wide');
    var f = m.querySelector('form');
    function prev() {
      var g = function (k) { return f.elements[k].value.trim(); }, hp = +g('hpM') || b.hpM, atk = +g('atkM') || b.atkM, rec = +g('recM') || b.recM;
      m.querySelector('.gm-pstat').innerHTML = '<b>' + esc(g('zh') || b.zh) + '</b><small>' + esc(elName(f.el.value)) + '・' + RAR_ZH[f.rar.value] + '</small>' +
        '<table><tr><th></th><th>Lv1</th><th>Lv100</th></tr><tr><td>生命</td><td>' + fmt(lvStat(hp)) + '</td><td>' + fmt(hp) + '</td></tr><tr><td>攻擊</td><td>' + fmt(lvStat(atk)) + '</td><td>' + fmt(atk) + '</td></tr><tr><td>回復</td><td>' + fmt(rec) + '</td><td>' + fmt(rec) + '</td></tr></table>' +
        '<small>未強化、未升星的數值</small>';
      var a = g('art'), v = g('avatar');
      m.querySelector('.gm-pimg').src = a || c.art; m.querySelector('.gm-pface').src = v || a || c.img;
      m.querySelector('.gm-warn').hidden = c.added || f.rar.value === b.rar;
    }
    f.addEventListener('input', prev); f.addEventListener('change', prev); prev();
    m.querySelector('.cancel').onclick = function () { m.remove(); };
    if (m.querySelector('.reset')) m.querySelector('.reset').onclick = function () { delete cf.draft.cards[id]; cfTouch(); m.remove(); paintCards(); toast('已改回原本設定（記得儲存草稿或發布）'); };
    if (m.querySelector('.rm')) m.querySelector('.rm').onclick = function () { if (!confirm('刪除這張還沒發布的新卡？')) return; cf.draft.added = cf.draft.added.filter(function (a) { return a.id !== id; }); cfTouch(); m.remove(); paintCards(); };
    m.querySelector('.send').onclick = function () {
      var p = {}, bad = '';
      CF_FIELDS.forEach(function (x) {
        var k = x[0], v = x[2] === 'chk' ? f.elements.off.checked : f.elements[k].value.trim();
        if (x[2] === 'num' && v !== '') { v = parseFloat(v); if (!(v > 0)) bad = x[1] + '要大於 0'; if (k === 'cd' && v > 30) bad = '技能 CD 最多 30'; if (k === 'leadMult' && v > 10) bad = '隊長技能倍率最多 10'; }
        if (x[2] === 'path' && v && !/^(assets\/[^"'<>\s]+|https:\/\/[^"'<>\s]+)$/.test(v)) bad = x[1] + '要是 assets/ 開頭的路徑或 https:// 網址';
        p[k] = v;
      });
      if (!p.zh) bad = '請填寫中文名稱';
      var EVO_ORD = { N: 0, R: 1, SR: 2, SSR: 3, 'SSR+': 4 };
      if (EVO_ORD[p.maxRar] < EVO_ORD[p.rar || b.rar]) bad = '最高稀有度不能低於初始稀有度';
      if (bad) return toast('⚠️ ' + bad);
      setCard(id, p); m.remove(); paintCards(); toast('已套用到草稿（記得儲存草稿或發布）');
    };
  }

  /* ----- 道具管理 ----- */
  function itemEff(it) { return Object.assign({}, it, cf.draft.items[it.k] || {}); }
  function sumOf(c) { var s = (c || {}).summon || {}, B = cf.base.summon; return { rate: s.rate || B.rate, ratio: s.ratio || B.ratio, pity: s.pity || B.pity, gem: s.gem || B.gem, ev: typeof s.ev === 'boolean' ? s.ev : B.ev }; }
  function itemProb(k) {
    var sm = sumOf(cf.draft), L = cf.base.items.map(itemEff), it = L.find(function (x) { return x.k === k; });
    if (!it || !(+it.w > 0) || (it.lim && !sm.ev)) return 0;
    var tw = L.filter(function (x) { return x.rar === it.rar && +x.w > 0 && (!x.lim || sm.ev); }).reduce(function (t, x) { return t + +x.w; }, 0);
    return sm.rate[it.rar] * sm.ratio[it.rar] * +it.w / tw;
  }
  function pc(p) { return p ? (Math.round(p * 10000) / 100).toFixed(2) + '%' : '—'; }
  function paintItems() {
    var cats = []; cf.base.items.forEach(function (it) { if (cats.indexOf(it.cat) < 0) cats.push(it.cat); });
    tcBody(cfBar() + '<p class="tc-tip">可以改名稱、說明、稀有度和召喚權重（權重 0＝不會從召喚抽到）。道具的效果是寫在程式裡的，所以這裡不能新增新種類的道具；商店的上架和價格請到「商店管理」。</p>' +
      '<div class="tc-table-wrap"><table class="tc-table gm-items"><thead><tr><th></th><th>代號</th><th>名稱</th><th>英文名稱</th><th>稀有度</th><th>召喚權重</th><th>召喚機率</th><th>說明</th><th>英文句子</th><th></th></tr></thead><tbody>' +
      cats.map(function (cat) {
        return '<tr class="gm-catrow"><td colspan="10">' + esc(cat) + '</td></tr>' + cf.base.items.filter(function (it) { return it.cat === cat; }).map(function (b) {
          var it = itemEff(b), mod = !!cf.draft.items[b.k];
          return '<tr data-k="' + b.k + '" class="' + (mod ? 'gm-mod' : '') + '"><td><img src="' + esc(b.ic) + '" alt=""></td><td><code>' + b.k + '</code>' + (b.lim ? '<br><small>活動限定</small>' : '') + '</td>' +
            '<td><input data-f="zh" value="' + esc(it.zh) + '" placeholder="' + esc(b.zh) + '" class="w-nm"></td><td><input data-f="en" value="' + esc(it.en) + '" placeholder="' + esc(b.en) + '" class="w-nm"></td>' +
            '<td><select data-f="rar">' + RARS.map(function (r) { return '<option value="' + r + '"' + (it.rar === r ? ' selected' : '') + '>' + RAR_ZH[r] + '</option>'; }).join('') + '</select></td>' +
            '<td><input data-f="w" type="number" min="0" max="10000" value="' + esc(it.w) + '" class="w-n"></td><td class="gm-prob">' + pc(itemProb(b.k)) + '</td>' +
            '<td><input data-f="desc" value="' + esc(it.desc) + '" placeholder="' + esc(b.desc) + '" class="w-desc"></td><td><input data-f="sen" value="' + esc(it.sen) + '" placeholder="' + esc(b.sen) + '" class="w-desc"></td>' +
            '<td class="ops">' + (mod ? '<button data-op="reset" title="還原成原本設定">↺</button>' : '') + '</td></tr>';
        }).join('');
      }).join('') + '</tbody></table></div>');
    var body = el('tcOv').querySelector('.tc-body'), tb = body.querySelector('tbody');
    cfBind(paintItems);
    var onIn = function (e) {
      var f = e.target.dataset.f; if (!f) return;
      var tr = e.target.closest('[data-k]'), k = tr.dataset.k, b = cf.base.items.find(function (x) { return x.k === k; }), o = Object.assign({}, cf.draft.items[k] || {});
      var v = e.target.value.trim(); if (f === 'w') v = v === '' ? '' : Math.max(0, Math.min(10000, parseInt(v, 10) || 0));
      if (v === '' || String(v) === String(b[f])) delete o[f]; else o[f] = v;
      if (Object.keys(o).length) cf.draft.items[k] = o; else delete cf.draft.items[k];
      tr.classList.toggle('gm-mod', !!cf.draft.items[k]); cfTouch();
      if (f === 'w' || f === 'rar') tb.querySelectorAll('[data-k]').forEach(function (r) { r.querySelector('.gm-prob').textContent = pc(itemProb(r.dataset.k)); });
    };
    tb.addEventListener('input', onIn); tb.addEventListener('change', onIn);
    tb.addEventListener('click', function (e) { var b = e.target.closest('[data-op=reset]'); if (!b) return; delete cf.draft.items[b.closest('[data-k]').dataset.k]; cfTouch(); paintItems(); });
  }

  /* ----- 召喚管理 ----- */
  function sumCheck(s) {
    if (!s || !s.rate) return '';
    var t = RARS.reduce(function (a, r) { return a + (+s.rate[r] || 0); }, 0);
    return Math.abs(t - 1) > 0.0005 ? '四種稀有度的召喚機率加起來要等於 100%（目前 ' + (Math.round(t * 10000) / 100) + '%）' : '';
  }
  function paintSummon() {
    var sm = sumOf(cf.draft), B = cf.base.summon;
    var row = function (r) {
      var cards = allCards().filter(function (c) { return c.rar === r && !c.off; }).length, rt = sm.rate[r], ri = sm.ratio[r];
      return '<tr><td><span class="gm-rar r-' + r + '">' + RAR_ZH[r] + '</span></td>' +
        '<td><input data-r="rate" data-k="' + r + '" type="number" step="0.01" min="0" max="100" value="' + Math.round(rt * 10000) / 100 + '" class="w-p"> %<br><small>原本 ' + Math.round(B.rate[r] * 10000) / 100 + '%</small></td>' +
        '<td><input data-r="ratio" data-k="' + r + '" type="number" step="1" min="0" max="90" value="' + Math.round(ri * 100) + '" class="w-n"> %<br><small>原本 ' + Math.round(B.ratio[r] * 100) + '%</small></td>' +
        '<td>' + pc(rt * (1 - ri)) + '</td><td>' + pc(rt * ri) + '</td><td>' + cards + ' 張</td><td>' + (cards ? pc(rt * (1 - ri) / cards) : '<b class="gm-bad">沒有可抽的卡</b>') + '</td></tr>';
    };
    var tot = RARS.reduce(function (a, r) { return a + sm.rate[r]; }, 0), bad = sumCheck({ rate: sm.rate });
    tcBody(cfBar() + '<div class="tc-cols gm-sumcols"><section class="tc-sec"><h5>🔮 稀有度機率與道具比例<small>改完會即時更新右邊的預覽</small></h5>' +
      '<table class="tc-table gm-sum"><thead><tr><th>稀有度</th><th>召喚機率</th><th>其中抽到道具</th><th>角色機率</th><th>道具機率</th><th>可抽到的卡</th><th>每張卡</th></tr></thead><tbody>' + RARS.slice().reverse().map(row).join('') +
      '<tr class="gm-total"><td>合計</td><td colspan="6"><b class="' + (bad ? 'gm-bad' : '') + '">' + Math.round(tot * 10000) / 100 + '%</b>' + (bad ? '　⚠️ 要等於 100% 才能發布' : '　✅') + '</td></tr></tbody></table>' +
      '<div class="gm-sumf"><label>保底：連續幾抽沒有傳說，下一抽必定傳說<input data-s="pity" type="number" min="10" max="300" value="' + sm.pity + '"></label>' +
      '<label>星願券不足時，每張用幾星鑽補足<input data-s="gem" type="number" min="1" max="10000" value="' + sm.gem + '"></label>' +
      '<label class="tc-chk"><input data-s="ev" type="checkbox"' + (sm.ev ? ' checked' : '') + '> 活動期間：「活動限定」道具可以抽到</label></div>' +
      '<button class="tc-btn ghost gm-sm sreset">↺ 召喚設定全部改回原本</button></section>' +
      '<section class="tc-sec"><h5>📋 玩家看到的機率表（預覽）</h5><p class="tc-tip">卡池的停用／新增卡牌在「卡牌管理」設定；道具權重在「道具管理」設定。十連第 10 抽保證精良以上。</p>' +
      '<div class="gm-pvlist">' + RARS.slice().reverse().map(function (r) {
        var cs = allCards().filter(function (c) { return c.rar === r && !c.off; }), per = cs.length ? sm.rate[r] * (1 - sm.ratio[r]) / cs.length : 0;
        var its = cf.base.items.map(itemEff).filter(function (x) { return x.rar === r && itemProb(x.k) > 0; });
        return '<details' + (r === 'SSR' ? ' open' : '') + '><summary><span class="gm-rar r-' + r + '">' + RAR_ZH[r] + '</span> ' + pc(sm.rate[r]) + '</summary><div class="gm-pvgrid">' +
          cs.map(function (c) { return '<span><img src="' + esc(c.img) + '" alt="">' + esc(c.zh) + '<b>' + pc(per) + '</b></span>'; }).join('') +
          its.map(function (x) { return '<span class="it"><img src="' + esc(x.ic) + '" alt="">' + esc(x.zh) + '<b>' + pc(itemProb(x.k)) + '</b></span>'; }).join('') + '</div></details>';
      }).join('') + '</div></section></div>');
    var body = el('tcOv').querySelector('.tc-body');
    cfBind(paintSummon);
    var timer;
    body.querySelectorAll('[data-r],[data-s]').forEach(function (i) {
      i.addEventListener('change', function () {
        var s = cf.draft.summon, cur = sumOf(cf.draft);
        if (i.dataset.r) {
          var o = Object.assign({}, cur[i.dataset.r]); o[i.dataset.k] = Math.max(0, parseFloat(i.value) || 0) / 100;
          if (RARS.every(function (r) { return Math.abs(o[r] - B[i.dataset.r][r]) < 1e-9; })) delete s[i.dataset.r]; else s[i.dataset.r] = o;
        } else {
          var v = i.type === 'checkbox' ? i.checked : parseInt(i.value, 10);
          if (v === B[i.dataset.s] || (i.type !== 'checkbox' && !(v > 0))) delete s[i.dataset.s]; else s[i.dataset.s] = v;
        }
        cfTouch(); clearTimeout(timer); timer = setTimeout(paintSummon, 50);
      });
    });
    body.querySelector('.sreset').onclick = function () { cf.draft.summon = {}; cfTouch(); paintSummon(); };
  }

  /* =====================================================================
     第 5 階段：關卡與怪物、戰鬥設定（一樣是草稿 → 確認發布）
     ===================================================================== */
  var stg = { sub: 'forest', q: '', w: '' };
  function B5() { return cf.base.b; }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function prune(o) { Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) { prune(o[k]); if (!Object.keys(o[k]).length) delete o[k]; } }); return o; }
  function sec(root, path) { var o = root; path.forEach(function (p) { o = o[p] = o[p] || {}; }); return o; }
  function setOv(o, k, v, base) { if (v === undefined || v === '' || same(v, base)) delete o[k]; else o[k] = v; }
  function elOpts(sel) { return cf.base.elements.map(function (e) { return '<option value="' + e.k + '"' + (e.k === sel ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join(''); }
  function monRn() { return (cf.draft.monsters || {}).rename || {}; }
  function monAr() { return (cf.draft.monsters || {}).art || {}; }
  function mName(n) { return monRn()[n] || n; }
  function rwOpts(sel) {
    var L = [['ticket', '星願召喚券']].concat(itemList().filter(function (x) { return x.k && !/^(ex_|mat_)/.test(x.k); }).map(function (x) { return [x.k, x.zh]; }))
      .concat(cf.base.elements.map(function (e) { return [e.k, e.name + '屬性進化素材']; }));
    return L.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === sel ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
  }
  function forestEff(i) { return Object.assign({}, B5().stages.forest[i], ((cf.draft.stages || {}).forest || {})[i] || {}); }
  function cfNorm5(c) { c.battle = c.battle || {}; c.stages = c.stages || {}; c.monsters = c.monsters || {}; return c; }
  function stageTouch(repaint) { prune(cf.draft); cfNorm5(cf.draft); cfTouch(); clearTimeout(stg.t); stg.t = setTimeout(repaint, 50); }

  function paintStages() {
    cfNorm5(cf.draft);
    var EL_IC = { fire: '🌋', water: '❄️', wood: '🌿', light: '☀️', dark: '🌙' },
      subs = [['forest', '🌲 ' + (B5().stages.forestName || '森林主線')]]
        .concat((B5().stages.story || []).map(function (c) { return ['story:' + c.key, (EL_IC[c.el] || '🗺️') + ' ' + c.name]; }))
        .concat([['isles', '✨ 十二星域'], ['wq', '📖 單字冒險章節'], ['mons', '👾 怪物圖鑑']]),
      sk = /^story:(.+)$/.exec(stg.sub), skey = sk && sk[1], h = '';
    if (stg.sub === 'forest') h = forestHtml(); else if (skey) h = storyHtml(skey); else if (stg.sub === 'isles') h = islesHtml(); else if (stg.sub === 'wq') h = wqChHtml(); else h = monsHtml();
    tcBody(cfBar() + '<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-sub="' + x[0] + '" class="' + (stg.sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' + h);
    var body = el('tcOv').querySelector('.tc-body');
    cfBind(paintStages);
    body.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { stg.sub = b.dataset.sub; paintStages(); }; });
    if (stg.sub === 'forest') bindForest(body); else if (skey) bindStory(body, skey); else if (stg.sub === 'isles') bindIsles(body); else if (stg.sub === 'wq') bindWqCh(body); else bindMons(body);
  }

  /* ----- 稱號管理：新增／修改稱號、指定／批次／預約發放、回收、持有人、發放紀錄 ----- */
  var ttg = { sub: 'list', cat: 'all', j: null, edit: null, hold: null, holdList: null, q: '' };
  var TTG_COND = [['gm', 'GM 手動發放'], ['create', '完成角色創建'], ['ok', '累積答對題數'], ['a20', '20 題以上首答 90% 次數'], ['p20', '20 題以上全對次數'], ['streak', '連續學習天數'], ['days', '累積學習天數'],
    ['clear', '冒險通關數'], ['forest', '森林主線關卡數'], ['c5', '5 Combo 次數'], ['combo', '單回合最高 Combo'], ['isle', '完成 10 關的星域數'], ['isles', '星域通關總數'], ['tower', '星座試煉塔樓層'],
    ['cards', '卡片種類'], ['ssr', 'SSR 卡種類'], ['evo', '卡片進化次數'], ['power', '隊伍戰力'], ['rdn', '閱讀：讀完篇數'], ['rd3', '閱讀：三星篇數'], ['rdd', '閱讀：讀完文章的天數'], ['prn', '發音：跟讀過的單字數'], ['prd', '發音：練滿 5 字的天數'], ['ral', '閱讀：課文朗讀篇數'], ['rps', '閱讀：護照集滿頁數'], ['rrv', '閱讀：智慧複習天數'], ['rev', '閱讀：完成主題活動次數'], ['gdq', '公會：完成任務次數'], ['gdl', '公會：完成學習任務次數'], ['gdc', '公會：累積貢獻'], ['gdf', '公會：餵食守護獸次數'], ['gdb', '公會：挑戰魔王次數'], ['gdk', '公會：完成討伐次數'], ['gdr', '公會：研究等級'], ['gdp', '公會：守護獸等級'], ['gde', '公會：滿級守護獸的個人養成'], ['gdj', '公會：加入公會'], ['gdt', '公會：週綜合第 1（第五階段）'], ['xwl', '跨世界：綁定的世界數'], ['xws', '跨世界：數學世界星星'], ['xwc', '跨世界：數學世界過關數'], ['xwq', '跨世界：完成雙世界學習週的週數'], ['rank', '排行榜結算（系統）'], ['role', '帳號身分（系統）']];
  var TTG_EXP = [['forever', '永久'], ['week', '7 天（週榜）'], ['month', '至下次月榜結算'], ['days', '指定天數']];
  function ttgDefs() { return window.ZT ? ZT.mergeDefs((ttg.j || {}).custom || {}) : {}; }
  function ttgList() { var d = ttgDefs(); return Object.keys(d).map(function (k) { return d[k]; }).sort(function (a, b) { return a.ord - b.ord; }); }
  function ttgLoad(fn) { call('adminTitles').then(function (j) { ttg.j = j; fn(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); }); }
  function paintTitles() {
    if (!window.ZT) return tcBody('<p class="tc-err">⚠️ 讀不到稱號系統（titles.js），請重新整理頁面</p>');
    if (!ttg.j) { tcBody('<p class="tc-wait">讀取稱號資料中…</p>'); return ttgLoad(paintTitles); }
    var subs = [['list', '🎖️ 稱號列表'], ['grant', '🎁 發放稱號'], ['log', '📜 發放紀錄']];
    var h = ttg.sub === 'list' ? (ttg.edit ? ttgEditHtml() : ttg.hold ? ttgHoldHtml() : ttgListHtml()) : ttg.sub === 'grant' ? ttgGrantHtml() : ttgLogHtml();
    tcBody('<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-sub="' + x[0] + '" class="' + (ttg.sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
      '<button type="button" class="tc-btn ghost gm-sm" data-reload style="margin-left:auto">↻ 重新整理</button></div>' + h);
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { ttg.sub = b.dataset.sub; ttg.edit = null; ttg.hold = null; paintTitles(); }; });
    body.querySelector('[data-reload]').onclick = function () { ttg.j = null; ttg.holdList = null; paintTitles(); };
    if (ttg.sub === 'list') { if (ttg.edit) ttgBindEdit(body); else if (ttg.hold) ttgBindHold(body); else ttgBindList(body); }
    else if (ttg.sub === 'grant') ttgBindGrant(body);
  }
  function ttgTag(d) { return '<span class="zt-tag zr-' + esc(d.rar) + (d.fx ? ' fx' : '') + ' lg">✦ ' + esc(d.name || '稱號名稱') + ' ✦</span>'; }
  function ttgCondTxt(c) { var m = TTG_COND.filter(function (x) { return x[0] === c[0]; })[0]; return (m ? m[1] : c[0]) + (/^(gm|create|role|rank)$/.test(c[0]) ? (c[0] === 'role' || c[0] === 'rank' ? '：' + c[1] : '') : ' ≥ ' + (+c[1]).toLocaleString()); }
  function ttgExpTxt(e) { return e === 'week' ? '7 天' : e === 'month' ? '至下次月榜結算' : +e > 0 ? e + ' 天' : '永久'; }
  function ttgListHtml() {
    var L = ttgList().filter(function (d) { return ttg.cat === 'all' || d.cat === ttg.cat; }), cnt = ttg.j.counts || {};
    return '<section class="tc-sec"><h5>🎖️ 稱號列表<small>共 ' + ttgList().length + ' 個；只有玩家佩戴中的稱號能力才生效，不影響抽卡機率與考試判定；GM／教師稱號不會給任何權限</small></h5>' +
      '<div class="tc-bar">' + ZT.CATS.map(function (c) { return '<button type="button" class="tc-btn ghost gm-sm' + (ttg.cat === c[0] ? ' on' : '') + '" data-cat="' + c[0] + '">' + c[1] + '</button>'; }).join('') +
      (can('content') ? '<button type="button" class="tc-btn" data-new style="margin-left:auto">＋ 新增稱號</button>' : '') + '</div>' +
      '<div class="tc-table-wrap"><table class="tc-table gm-tt"><thead><tr><th></th><th>稱號</th><th>稀有度</th><th>分類</th><th>取得條件</th><th>專屬能力</th><th>期限</th><th>持有</th><th>狀態</th><th></th></tr></thead><tbody>' +
      L.map(function (d) {
        return '<tr data-id="' + esc(d.id) + '" class="' + (d.on === false ? 'off' : '') + '"><td class="gm-ttbd">' + ZT.badge(d) + '</td><td>' + ZT.tag(d.name) + '<br><small>' + esc(d.desc) + '</small></td>' +
          '<td>' + (d.rar === 'LTD' ? '限定' : d.rar) + '</td><td>' + (ZT.CAT_ZH[d.cat] || d.cat) + '</td><td><small>' + esc(ttgCondTxt(d.cond)) + '</small></td><td><small class="gm-ttab' + (d.abOn === false ? ' off' : '') + '">' + ttgAbTxt(d) + '</small></td><td><small>' + ttgExpTxt(d.exp) + '</small></td>' +
          '<td>' + (cnt[d.id] || 0) + '</td><td><small>' + (d.on === false ? '停用' : '啟用') + (d.hidden ? '・隱藏' : '') + (d.custom ? '・自訂' : '') + '</small></td>' +
          '<td class="gm-nw">' + (can('content') ? '<button class="tc-btn ghost gm-sm" data-edit>編輯</button> ' : '') + '<button class="tc-btn ghost gm-sm" data-hold>持有人</button></td></tr>';
      }).join('') + '</tbody></table></div></section>';
  }
  function ttgBindList(body) {
    body.querySelectorAll('[data-cat]').forEach(function (b) { b.onclick = function () { ttg.cat = b.dataset.cat; paintTitles(); }; });
    var nb = body.querySelector('[data-new]'); if (nb) nb.onclick = function () { ttg.edit = { id: '', d: { name: '', cat: 'special', rar: 'SR', icon: '🏅', desc: '', cond: ['gm', 0], exp: 'forever', on: true, hidden: false, fx: false, ab: [] } }; paintTitles(); };
    body.querySelectorAll('tr[data-id]').forEach(function (tr) {
      var id = tr.dataset.id, d = ttgDefs()[id];
      var e = tr.querySelector('[data-edit]'); if (e) e.onclick = function () { var c = JSON.parse(JSON.stringify(d)); c.ab = ZT.abOf(c); ttg.edit = { id: id, d: c }; paintTitles(); };
      tr.querySelector('[data-hold]').onclick = function () { ttg.hold = id; ttg.holdList = null; paintTitles(); };
    });
  }
  function ttgEditHtml() {
    var d = ttg.edit.d, ex = /^(forever|week|month)$/.test(String(d.exp)) ? d.exp : 'days', sel = function (list, v) { return list.map(function (x) { return '<option value="' + x[0] + '"' + (String(v) === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join(''); };
    var sys = /^(rank|role)$/.test(d.cond[0]);
    return '<section class="tc-sec"><h5>' + (ttg.edit.id ? '✏️ 修改稱號' : '＋ 新增稱號') + (ttg.edit.id ? '<small>id：' + esc(ttg.edit.id) + '</small>' : '') + '</h5>' +
      '<div class="gm-ttform"><div class="gm-ttf">' +
      '<label>稱號名稱<input data-k="name" maxlength="12" value="' + esc(d.name) + '" placeholder="最多 12 個字"></label>' +
      '<label>分類<select data-k="cat">' + sel(ZT.CATS.slice(1), d.cat) + '</select></label>' +
      '<label>稀有度<select data-k="rar">' + sel([['N', 'N 普通・銀白'], ['R', 'R 稀有・藍晶'], ['SR', 'SR 史詩・紫金'], ['SSR', 'SSR 傳說・黃金'], ['LTD', '限定・幻彩']], d.rar) + '</select></label>' +
      '<label>圖示（表情符號）<input data-k="icon" maxlength="4" value="' + esc(d.icon) + '"></label>' +
      '<label>取得方式<select data-k="ctype"' + (sys ? ' disabled' : '') + '>' + sel(TTG_COND.filter(function (x) { return sys || !/^(rank|role)$/.test(x[0]); }), d.cond[0]) + '</select></label>' +
      (/^(gm|create|rank|role)$/.test(d.cond[0]) ? '' : '<label>達成數量<input data-k="cn" type="number" min="1" max="10000000" value="' + (+d.cond[1] || 1) + '"></label>') +
      '<label>有效期限<select data-k="exp">' + sel(TTG_EXP, ex) + '</select></label>' +
      (ex === 'days' ? '<label>天數<input data-k="days" type="number" min="1" max="3650" value="' + (+d.exp || 30) + '"></label>' : '') +
      '<label class="wide">取得條件及說明<input data-k="desc" maxlength="80" value="' + esc(d.desc) + '"></label>' +
      '<label class="wide">自訂徽章圖片網址（選填，https:// 或 assets/ 開頭；可先到「圖片管理」上傳）<input data-k="img" value="' + esc(d.img || '') + '"></label>' +
      '<label class="ck"><input type="checkbox" data-k="on"' + (d.on !== false ? ' checked' : '') + '> 啟用</label>' +
      '<label class="ck"><input type="checkbox" data-k="hidden"' + (d.hidden ? ' checked' : '') + '> 隱藏稱號（取得後才顯示）</label>' +
      '<label class="ck"><input type="checkbox" data-k="fx"' + (d.fx ? ' checked' : '') + '> 啟用特殊光效</label>' +
      '</div><div class="gm-ttpv"><small>外觀即時預覽</small>' + ZT.badge(d, true) + '<div>' + ttgTag(d) + '</div><p>' + (ZT.CAT_ZH[d.cat] || '') + '・' + ttgExpTxt(d.exp) + '</p><p><small>' + esc(d.desc || '取得條件及說明') + '</small></p></div></div>' +
      ttgAbHtml(d) +
      '<div class="tc-bar"><button class="tc-btn ghost" data-back>← 返回列表</button><button class="tc-btn" data-save>💾 儲存稱號</button></div></section>';
  }
  /* 稱號能力設定：勾選能力、填加成數值、轉珠能力可指定生效範圍；儲存後同步給全部玩家（雲端會再檢查數值範圍） */
  var TTG_ABG = [['b', '⚔️ 轉珠戰鬥'], ['x', '📘 經驗'], ['c', '🪙 金幣'], ['w', '🗡️ 單字冒險'], ['k', '🃏 卡片養成']];
  function ttgAbTxt(d) { var L = ZT.abLines(ZT.abOf(d)); return L.length ? L.map(function (l) { return esc(l.t); }).join('<br>') : '—'; }
  function ttgAbPv(d) {
    var L = ZT.abLines(ZT.abClean(d.ab || []));
    return '<small>設定預覽</small>' + (d.abOn === false ? '<p class="gm-abpv-off">能力已停用（玩家佩戴也不會生效）</p>' : '') +
      (L.length ? '<ul>' + L.map(function (l) { return '<li>' + esc(l.t) + (l.later ? '<em>' + esc(l.later) + '</em>' : '') + '</li>'; }).join('') + '</ul>' : '<p>沒有能力加成</p>');
  }
  function ttgAbHtml(d) {
    var have = {}; (d.ab || []).forEach(function (a) { if (!have[a.k]) have[a.k] = a; });
    var others = ttgList().filter(function (x) { return x.id !== ttg.edit.id && ZT.abOf(x).length; });
    return '<div class="gm-ab"><div class="gm-abh"><h6>⚔️ 稱號能力</h6><label class="ck"><input type="checkbox" data-abon' + (d.abOn !== false ? ' checked' : '') + '> 啟用稱號能力</label>' +
      '<span class="gm-abcp"><select data-abfrom><option value="">從其他稱號複製能力…</option>' + others.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('') + '</select><button type="button" class="tc-btn ghost gm-sm" data-abcopy>複製</button></span></div>' +
      '<p class="gm-abtip">百分比上限 30%、轉珠時間上限 3 秒。金幣加成不作用於 GM 補發、交易、貨幣兌換及排行榜固定獎勵；稱號不提供星鑽、星願券或抽卡機率加成。</p>' +
      '<div class="gm-abwrap"><div class="gm-abgrid">' + TTG_ABG.map(function (g) {
        return '<fieldset><legend>' + g[1] + '</legend>' + ZT.AB_ORDER.filter(function (k) { return ZT.AB[k][1] === g[0]; }).map(function (k) {
          var a = have[k], on = !!a, unit = k === 'time' ? '秒' : '%';
          return '<div class="gm-abr' + (on ? ' on' : '') + '" data-abk="' + k + '"><label class="ck"><input type="checkbox" data-abck' + (on ? ' checked' : '') + '> ' + esc(ZT.AB[k][0]) + (k === 'evoCost' || k === 'cut' ? '（減少）' : '') + '</label>' +
            '<span><input type="number" data-abv min="' + (k === 'time' ? 0.1 : 1) + '" max="' + (k === 'time' ? 3 : 30) + '" step="' + (k === 'time' ? 0.1 : 1) + '" value="' + (a ? a.v : (k === 'time' ? 0.5 : 5)) + '">' + unit + '</span>' +
            (g[0] === 'b' ? '<select data-abs>' + Object.keys(ZT.AB_SCOPE).map(function (sc) { return '<option value="' + sc + '"' + ((a && a.s || 'all') === sc ? ' selected' : '') + '>' + ZT.AB_SCOPE[sc] + '</option>'; }).join('') + '</select>' : '') +
            (k === 'combo' ? '<span>達成<input type="number" data-abn min="2" max="20" value="' + (a && a.n || 5) + '">Combo</span>' : '') +
            (ZT.AB_LATER[k] ? '<em>' + esc(ZT.AB_LATER[k]) + '</em>' : '') + '</div>';
        }).join('') + '</fieldset>';
      }).join('') + '</div><div class="gm-abpv">' + ttgAbPv(d) + '</div></div></div>';
  }
  function ttgBindAb(body, d) {
    var read = function () {
      d.ab = [];
      body.querySelectorAll('.gm-abr').forEach(function (r) {
        var on = r.querySelector('[data-abck]').checked; r.classList.toggle('on', on); if (!on) return;
        var a = { k: r.dataset.abk, v: +r.querySelector('[data-abv]').value }, sc = r.querySelector('[data-abs]'), n = r.querySelector('[data-abn]');
        if (sc && sc.value !== 'all') a.s = sc.value; if (n) a.n = +n.value;
        d.ab.push(a);
      });
      d.abOn = body.querySelector('[data-abon]').checked;
      body.querySelector('.gm-abpv').innerHTML = ttgAbPv(d);
    };
    body.querySelectorAll('.gm-ab input, .gm-ab select:not([data-abfrom])').forEach(function (x) { x.addEventListener(x.type === 'number' ? 'input' : 'change', read); });
    body.querySelector('[data-abcopy]').onclick = function () {
      var id = body.querySelector('[data-abfrom]').value, src = ttgDefs()[id]; if (!src) return toast('請先選擇要複製的稱號');
      d.ab = JSON.parse(JSON.stringify(ZT.abOf(src))); toast('已複製「' + src.name + '」的能力設定，記得按儲存'); paintTitles();
    };
  }
  function ttgBindEdit(body) {
    var d = ttg.edit.d;
    body.querySelectorAll('[data-k]').forEach(function (inp) {
      inp.addEventListener(inp.type === 'checkbox' || inp.tagName === 'SELECT' ? 'change' : 'input', function () {
        var k = inp.dataset.k, v = inp.type === 'checkbox' ? inp.checked : inp.value, re = false;
        if (k === 'ctype') { d.cond = [v, /^(gm|create)$/.test(v) ? 0 : +d.cond[1] || 1]; re = true; }
        else if (k === 'cn') d.cond = [d.cond[0], Math.max(1, parseInt(v, 10) || 1)];
        else if (k === 'exp') { d.exp = v === 'days' ? 30 : v; re = true; }
        else if (k === 'days') d.exp = Math.max(1, Math.min(3650, parseInt(v, 10) || 1));
        else { d[k] = v; re = k === 'rar' || k === 'fx' || k === 'cat'; }
        if (re) paintTitles(); else { var pv = body.querySelector('.gm-ttpv'); if (pv) pv.innerHTML = '<small>外觀即時預覽</small>' + ZT.badge(d, true) + '<div>' + ttgTag(d) + '</div><p>' + (ZT.CAT_ZH[d.cat] || '') + '・' + ttgExpTxt(d.exp) + '</p><p><small>' + esc(d.desc || '取得條件及說明') + '</small></p>'; }
      });
    });
    ttgBindAb(body, d);
    body.querySelector('[data-back]').onclick = function () { ttg.edit = null; paintTitles(); };
    body.querySelector('[data-save]').onclick = function () {
      if (!String(d.name || '').trim()) return toast('⚠️ 請填寫稱號名稱');
      var bad = (d.ab || []).filter(function (a) { var m = a.k === 'time' ? 3 : 30; return !(a.v > 0 && a.v <= m); });
      if (bad.length) return toast('⚠️ 「' + ZT.AB[bad[0].k][0] + '」的數值要在 ' + (bad[0].k === 'time' ? '0.1～3 秒' : '1～30%') + ' 之間');
      var why = prompt('請輸入' + (ttg.edit.id ? '修改' : '新增') + '原因（會寫進操作紀錄）：'); if (why == null) return; if (!why.trim()) return toast('請填寫原因');
      call('adminTitleSave', { id: ttg.edit.id, def: d, reason: why.trim() }).then(function (j) { ttg.j.custom = j.custom; ttg.edit = null; toast('✅ 稱號已儲存，玩家下次同步時套用'); paintTitles(); }).catch(function (e) { toast('⚠️ ' + e.message); });
    };
  }
  function ttgHoldHtml() {
    var d = ttgDefs()[ttg.hold];
    if (!ttg.holdList) return '<p class="tc-wait">讀取持有人中…</p>';
    var ST = { 有效: '有效', 預約: '預約中', 回收: '已回收', 到期: '已到期', ok: '有效', sched: '預約中', gone: '已收回' };
    return '<section class="tc-sec"><h5>' + ZT.tag(d ? d.name : ttg.hold) + ' 的持有人<small>共 ' + ttg.holdList.length + ' 筆</small></h5>' +
      '<table class="tc-table gm-tt"><thead><tr><th>玩家</th><th>取得時間</th><th>到期</th><th>來源</th><th>狀態</th><th></th></tr></thead><tbody>' +
      (ttg.holdList.length ? ttg.holdList.map(function (r) { var live = r.st === '有效' || r.st === '預約' || r.st === 'ok' || r.st === 'sched'; return '<tr data-name="' + esc(r.name) + '"><td>' + esc(r.name) + '</td><td><small>' + esc(tstr(r.at)) + '</small></td><td><small>' + (r.exp ? esc(tstr(r.exp)) : '永久') + '</small></td><td>' + esc(r.src) + '</td><td>' + (ST[r.st] || r.st) + '</td><td>' + (live ? '<button class="tc-btn ghost gm-sm" data-rv>回收</button>' : '') + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="tc-tip">還沒有玩家取得</td></tr>') +
      '</tbody></table><div class="tc-bar"><button class="tc-btn ghost" data-back>← 返回列表</button></div></section>';
  }
  function ttgBindHold(body) {
    if (!ttg.holdList) { call('adminTitleHolders', { id: ttg.hold }).then(function (j) { ttg.holdList = j.list || []; if (tc.tab === 'titles') paintTitles(); }).catch(function (e) { toast('⚠️ ' + e.message); }); return; }
    body.querySelector('[data-back]').onclick = function () { ttg.hold = null; paintTitles(); };
    body.querySelectorAll('[data-rv]').forEach(function (b) {
      b.onclick = function () {
        var name = b.closest('tr').dataset.name, why = prompt('回收 ' + name + ' 的這個稱號？\n請輸入原因（會寫進紀錄）：'); if (why == null) return; if (!why.trim()) return toast('請填寫原因');
        call('adminTitleRevoke', { name: name, id: ttg.hold, reason: why.trim() }).then(function () { toast('已回收'); ttg.holdList = null; ttg.j = null; paintTitles(); }).catch(function (e) { toast('⚠️ ' + e.message); });
      };
    });
  }
  function ttgGrantHtml() {
    var L = ttgList().filter(function (d) { return d.on !== false && !/^(rank|role)$/.test(d.cond[0]); }), cls = {}; (ttg.j.players || []).forEach(function (p) { if (p.cls) cls[p.cls] = 1; });
    return '<section class="tc-sec"><h5>🎁 發放稱號<small>同一稱號不會重複發放；玩家已經有的只會延長期限</small></h5>' +
      '<div class="gm-ttform"><div class="gm-ttf">' +
      '<label class="wide">稱號<select data-g="id">' + L.map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.name) + '（' + (d.rar === 'LTD' ? '限定' : d.rar) + '・' + (ZT.CAT_ZH[d.cat] || '') + '）</option>'; }).join('') + '</select></label>' +
      '<label>發放對象<select data-g="to"><option value="users">指定玩家</option><option value="cls">班級</option><option value="all">' + ALLW() + '</option></select></label>' +
      '<label class="wide gm-ttu">玩家帳號（用逗號或空白分開）<input data-g="names" list="ttgUsers" placeholder="例如：stu1, stu2"><datalist id="ttgUsers">' + (ttg.j.players || []).map(function (p) { return '<option value="' + esc(p.name) + '">'; }).join('') + '</datalist></label>' +
      '<label class="wide gm-ttc" hidden>班級<select data-g="cls" multiple size="4">' + Object.keys(cls).map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label>有效期限<select data-g="exp"><option value="">依稱號設定</option><option value="forever">永久</option><option value="7">7 天</option><option value="30">30 天</option><option value="month">至下次月榜結算</option></select></label>' +
      '<label>預約發放時間（留空＝立即）<input data-g="at" type="datetime-local"></label>' +
      '<label class="wide">發放原因<input data-g="why" maxlength="100" placeholder="例如：協助同學、聖誕活動完成"></label>' +
      '</div></div><div class="tc-bar"><button class="tc-btn" data-grant>🎁 發放</button><span class="tc-tip">發放與回收都會記錄玩家、時間、原因及操作者</span></div></section>';
  }
  function ttgBindGrant(body) {
    var q = function (k) { return body.querySelector('[data-g=' + k + ']'); };
    q('to').onchange = function () { body.querySelector('.gm-ttu').hidden = q('to').value !== 'users'; body.querySelector('.gm-ttc').hidden = q('to').value !== 'cls'; };
    body.querySelector('[data-grant]').onclick = function () {
      var to = q('to').value, data = { id: q('id').value, reason: q('why').value.trim() };
      if (!data.reason) return toast('⚠️ 請填寫發放原因');
      if (to === 'all') data.to = '*';
      else if (to === 'cls') { data.cls = [].filter.call(q('cls').options, function (o) { return o.selected; }).map(function (o) { return o.value; }); if (!data.cls.length) return toast('⚠️ 請選擇班級'); }
      else { data.to = q('names').value.split(/[,，\s]+/).filter(Boolean); if (!data.to.length) return toast('⚠️ 請填寫玩家帳號'); }
      var ex = q('exp').value; if (ex) data.exp = ex === 'forever' ? 0 : ex === 'month' ? 'month' : +ex;
      if (q('at').value) data.at = new Date(q('at').value).toISOString();
      var d = ttgDefs()[data.id], who = to === 'all' ? ALLW() : to === 'cls' ? '班級：' + data.cls.join('、') : data.to.join('、');
      if (!confirm('把稱號「' + d.name + '」發給 ' + who + '？' + (data.at ? '\n預約時間：' + q('at').value.replace('T', ' ') : ''))) return;
      call('adminTitleGrant', data).then(function (j) { toast('✅ ' + (j.sched ? '已預約發放' : '已發放給 ' + j.n + ' 位玩家') + (j.skip ? '（' + j.skip + ' 位已經有了）' : '')); ttg.j = null; paintTitles(); }).catch(function (e) { toast('⚠️ ' + e.message); });
    };
  }
  function ttgLogHtml() {
    var L = (ttg.j.log || []);
    return '<section class="tc-sec"><h5>📜 發放紀錄<small>最近 200 筆：自動解鎖、排行榜結算、GM 發放、回收、到期</small></h5><div class="tc-table-wrap"><table class="tc-table gm-tt"><thead><tr><th>時間</th><th>玩家</th><th>稱號</th><th>動作</th><th>來源</th><th>原因</th><th>操作者</th></tr></thead><tbody>' +
      (L.length ? L.map(function (r) { return '<tr><td><small>' + esc(tstr(r.at)) + '</small></td><td>' + esc(r.name) + '</td><td>' + esc(r.t) + '</td><td>' + esc(r.act) + '</td><td>' + esc(r.src) + '</td><td><small>' + esc(r.why) + '</small></td><td>' + esc(r.by) + '</td></tr>'; }).join('') : '<tr><td colspan="7" class="tc-tip">還沒有紀錄</td></tr>') +
      '</tbody></table></div></section>';
  }

  /* ----- 星座試煉塔管理：樓層開關、敵人數值、戰力門檻、波數與技能、首通／重複獎勵、稱號與限定卡、玩家紀錄與排行榜 ----- */
  var twg = { sub: 'floors', th: 0, open: {}, list: null, q: '' };
  var TWG_RK = [['normal', '一般層'], ['elite', '菁英試煉（每 5 層）'], ['boss', 'BOSS（每 10 層）'], ['f50', '50F 特別獎勵'], ['f100', '100F 終極獎勵']];
  var TWG_CUR = ['金幣', '星鑽', '星願券', '星辰碎片'];
  function twgBase() { return window.CG && CG.towerBase ? CG.towerBase() : null; }
  function twgT() { cf.draft.tower = cf.draft.tower || {}; return cf.draft.tower; }
  function twgFl(n) { var t = twgT(); t.floors = t.floors || {}; return t.floors[n] = t.floors[n] || {}; }
  function twgTidy(n) { var t = twgT(); if (t.floors && t.floors[n] && !Object.keys(t.floors[n]).length) delete t.floors[n]; if (t.floors && !Object.keys(t.floors).length) delete t.floors; }
  function twgTypeRw(B, k, which) { var t = twgT(); return ((t[which] || {})[k]) || B[which][k]; } // 樓層沒有自己設定時用的類型預設
  function paintTower() {
    var B = twgBase();
    if (!B) return tcBody('<p class="tc-err">⚠️ 讀不到遊戲的試煉塔資料，請重新整理頁面</p>');
    var subs = [['floors', '🏯 樓層設定'], ['rewards', '🎁 獎勵設定'], ['records', '👥 玩家紀錄與排行榜']];
    var h = twg.sub === 'floors' ? twgFloorsHtml(B) : twg.sub === 'rewards' ? twgRwHtml(B) : twgRecHtml();
    tcBody((twg.sub === 'records' ? '' : cfBar()) + '<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-sub="' + x[0] + '" class="' + (twg.sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' + h);
    var body = el('tcOv').querySelector('.tc-body');
    if (twg.sub !== 'records') cfBind(paintTower);
    body.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { twg.sub = b.dataset.sub; paintTower(); }; });
    if (twg.sub === 'floors') twgBindFloors(body, B); else if (twg.sub === 'rewards') twgBindRw(body, B); else twgBindRec(body);
  }
  function twgRwInputs(cls, v, ph) { return v.map(function (x, i) { return '<label class="gm-twc"><small>' + TWG_CUR[i] + '</small><input data-' + cls + '="' + i + '" type="number" min="0" max="10000000" value="' + (x == null ? '' : x) + '" placeholder="' + (ph ? ph[i] : '') + '" class="w-n"></label>'; }).join(''); }
  function twgFloorsHtml(B) {
    var ov = twgT().floors || {}, th = B.themes[twg.th];
    return '<section class="tc-sec"><h5>🏯 樓層設定<small>每頁 10 層；留空＝使用遊戲預設（灰字），改過的欄位會標成紫色</small></h5>' +
      '<p class="tc-tip">所有獎勵與通關進度由雲端驗證：玩家必須依序通關，同一層首通獎勵只發一次。關閉的樓層玩家無法挑戰，也不能領獎。</p>' +
      '<div class="gm-subtabs gm-twth">' + B.themes.map(function (t, i) { var n = 0; for (var k = i * 10 + 1; k <= i * 10 + 10; k++) if (ov[k]) n++; return '<button type="button" data-th="' + i + '" class="' + (twg.th === i ? 'on' : '') + '">' + (i * 10 + 1) + '–' + (i * 10 + 10) + 'F ' + esc(t[0]) + (n ? ' <b class="gm-pend">' + n + '</b>' : '') + '</button>'; }).join('') + '</div>' +
      '<p class="tc-tip">本頁魔王：<b>' + esc(th[1]) + '</b>（推薦戰力 ' + th[2].toLocaleString() + '）</p>' +
      '<table class="tc-table gm-stg gm-tw"><thead><tr><th>樓層</th><th>類型</th><th>開放</th><th>生命 %</th><th>攻擊 %</th><th>防禦<br><small>減傷 %</small></th><th>最低戰力</th><th>推薦戰力</th><th>波數</th><th>獎勵・技能・稱號</th><th></th></tr></thead><tbody>' +
      B.floors.slice(twg.th * 10, twg.th * 10 + 10).map(function (f) {
        var o = ov[f.n] || {}, m = function (k) { return k in o ? ' gm-mod' : ''; }, open = !!twg.open[f.n];
        var rw = o.rw || twgTypeRw(B, f.rk, 'rw'), ttl = o.title || f.title;
        var row = '<tr data-n="' + f.n + '" class="' + (o.off ? 'off' : '') + '"><td><b>' + f.n + 'F</b></td><td><small>' + esc(f.kind) + (f.foe ? '<br>' + esc(f.foe) : '') + '</small></td>' +
          '<td><input type="checkbox" data-f="on"' + (o.off ? '' : ' checked') + ' title="取消勾選＝暫停開放"></td>' +
          '<td><input data-f="hp" type="number" min="10" max="1000" value="' + (o.hp || '') + '" placeholder="100" class="w-n' + m('hp') + '"></td>' +
          '<td><input data-f="atk" type="number" min="10" max="1000" value="' + (o.atk || '') + '" placeholder="100" class="w-n' + m('atk') + '"></td>' +
          '<td><input data-f="def" type="number" min="0" max="80" value="' + (o.def || '') + '" placeholder="0" class="w-n' + m('def') + '"></td>' +
          '<td><input data-f="min" type="number" min="1" max="99999999" value="' + (o.min || '') + '" placeholder="' + f.min + '" class="w-n' + m('min') + '"></td>' +
          '<td><input data-f="rec" type="number" min="1" max="99999999" value="' + (o.rec || '') + '" placeholder="' + f.rec + '" class="w-n' + m('rec') + '"></td>' +
          '<td><input data-f="waves" type="number" min="1" max="12" value="' + (o.waves || '') + '" placeholder="' + f.waves + '" class="w-n' + m('waves') + '"></td>' +
          '<td class="gm-mobs"><small class="' + (o.rw || o.rep ? 'gm-modt' : '') + '">首通 ' + rw.map(function (x, i) { return x ? TWG_CUR[i] + ' ' + x.toLocaleString() : ''; }).filter(Boolean).join('、') + '</small><br>' +
            '<small class="' + (o.skills ? 'gm-modt' : '') + '">技能：' + esc((o.skills || f.skills).join('、') || '無') + '</small>' + (ttl || o.card ? '<br><small class="' + (o.title || o.card ? 'gm-modt' : '') + '">' + (ttl ? '🏆 ' + esc(ttl) : '') + (o.card ? ' 🎴 卡片 #' + o.card : '') + '</small>' : '') + '</td>' +
          '<td class="gm-nw"><button class="tc-btn ghost gm-sm" data-more>' + (open ? '收起' : '詳細') + '</button>' + (Object.keys(o).length ? ' <button class="tc-btn ghost gm-sm" data-rs title="這一層改回預設">↺</button>' : '') + '</td></tr>';
        if (open) row += '<tr class="gm-twmore" data-n="' + f.n + '"><td colspan="11">' +
          '<div class="gm-twrow"><b>首通獎勵</b>' + twgRwInputs('rw', o.rw || [null, null, null, null], twgTypeRw(B, f.rk, 'rw')) + '</div>' +
          '<div class="gm-twrow"><b>重複通關</b>' + twgRwInputs('rep', o.rep || [null, null, null, null], twgTypeRw(B, f.rk, 'rep')) + '</div>' +
          '<div class="gm-twrow"><b>魔物技能</b>' + B.skills.map(function (s) { return '<label class="gm-twsk"><input type="checkbox" data-sk="' + esc(s) + '"' + ((o.skills || f.skills).indexOf(s) >= 0 ? ' checked' : '') + '>' + esc(s) + '</label>'; }).join('') + (o.skills ? ' <button class="tc-btn ghost gm-sm" data-skrs>↺ 技能用預設</button>' : '') + '</div>' +
          '<div class="gm-twrow"><b>限定獎勵</b><label class="gm-twc"><small>稱號（首通取得）</small><input data-f="title" maxlength="12" value="' + esc(o.title || '') + '" placeholder="' + esc(f.title || '無') + '"></label>' +
            '<label class="gm-twc"><small>限定卡片編號</small><input data-f="card" type="number" min="1" max="99999" value="' + (o.card || '') + '" placeholder="無" class="w-n"></label>' + twgCardName(o.card) + '</div>' +
          '</td></tr>';
        return row;
      }).join('') + '</tbody></table></section>';
  }
  function twgCardName(id) { var c = id && (cf.base.cards || []).filter(function (x) { return x.id === id; })[0]; return id ? '<small class="tc-tip">' + (c ? '🎴 ' + esc(c.zh) : '⚠️ 找不到這張卡') + '</small>' : ''; }
  function twgBindFloors(body, B) {
    body.querySelectorAll('[data-th]').forEach(function (b) { b.onclick = function () { twg.th = +b.dataset.th; paintTower(); }; });
    body.querySelectorAll('tr[data-n]').forEach(function (tr) {
      var n = +tr.dataset.n, f = B.floors[n - 1], done = function () { twgTidy(n); cfTouch(); paintTower(); };
      tr.querySelectorAll('[data-f]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var k = inp.dataset.f, o = twgFl(n);
          if (k === 'on') { if (inp.checked) delete o.off; else o.off = true; return done(); }
          if (k === 'title') { var t = inp.value.replace(/[<>]/g, '').trim().slice(0, 12); if (t && t !== f.title) o.title = t; else delete o.title; return done(); }
          var v = inp.value.trim(), x = parseInt(v, 10), lo = +inp.min, hi = +inp.max;
          if (v === '') { delete o[k]; return done(); }
          if (!(x >= lo && x <= hi)) { toast('⚠️ 請輸入 ' + lo + '～' + hi); return paintTower(); }
          if ((k === 'hp' || k === 'atk') && x === 100 || k === 'def' && x === 0 || k === 'min' && x === f.min || k === 'rec' && x === f.rec || k === 'waves' && x === f.waves) delete o[k]; else o[k] = x;
          if (o.min && o.rec && o.min > o.rec) toast('⚠️ 最低戰力比推薦戰力高，遊戲會把最低戰力降到推薦戰力');
          done();
        });
      });
      ['rw', 'rep'].forEach(function (w) {
        var ins = tr.querySelectorAll('[data-' + w + ']'); if (!ins.length) return;
        ins.forEach(function (inp) {
          inp.addEventListener('change', function () {
            var o = twgFl(n), vals = [].map.call(ins, function (q) { return q.value.trim(); });
            if (vals.every(function (v) { return v === ''; })) { delete o[w]; return done(); }
            var def = twgTypeRw(B, f.rk, w), arr = vals.map(function (v, i) { return v === '' ? def[i] : parseInt(v, 10); });
            if (arr.some(function (x) { return !(x >= 0 && x <= 10000000); })) { toast('⚠️ 獎勵數量要在 0～10,000,000 之間'); return paintTower(); }
            o[w] = arr; done();
          });
        });
      });
      tr.querySelectorAll('[data-sk]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          var o = twgFl(n), list = [].filter.call(tr.querySelectorAll('[data-sk]'), function (q) { return q.checked; }).map(function (q) { return q.dataset.sk; });
          if (list.length > 8) { toast('⚠️ 一層最多 8 個技能'); return paintTower(); }
          if (same(list, f.skills)) delete o.skills; else o.skills = list; done();
        });
      });
      var sr = tr.querySelector('[data-skrs]'); if (sr) sr.onclick = function () { delete twgFl(n).skills; done(); };
      var mo = tr.querySelector('[data-more]'); if (mo) mo.onclick = function () { twg.open[n] = !twg.open[n]; paintTower(); };
      var rs = tr.querySelector('[data-rs]'); if (rs) rs.onclick = function () { if (!confirm(n + 'F 的設定全部改回預設？')) return; delete (twgT().floors || {})[n]; done(); };
    });
  }
  function twgRwHtml(B) {
    var t = twgT();
    return '<section class="tc-sec"><h5>🎁 各類樓層的獎勵<small>樓層自己有設定時以樓層為準；50F、100F 取代 BOSS 獎勵，不疊加</small></h5>' +
      '<p class="tc-tip">首通獎勵由雲端發放到玩家錢包，同一層只發一次；重複通關獎勵每次通關都會發（建議只給金幣）。留空＝遊戲預設（灰字）。</p>' +
      '<table class="tc-table gm-tw"><thead><tr><th>樓層類型</th><th>首通獎勵</th><th>重複通關獎勵</th><th></th></tr></thead><tbody>' +
      TWG_RK.map(function (r) {
        var fw = (t.rw || {})[r[0]], rp = (t.rep || {})[r[0]];
        return '<tr data-rk="' + r[0] + '"><td><b>' + r[1] + '</b></td><td class="gm-nw' + (fw ? ' gm-mod' : '') + '">' + twgRwInputs('rw', fw || [null, null, null, null], B.rw[r[0]]) + '</td>' +
          '<td class="gm-nw' + (rp ? ' gm-mod' : '') + '">' + twgRwInputs('rep', rp || [null, null, null, null], B.rep[r[0]]) + '</td>' +
          '<td>' + (fw || rp ? '<button class="tc-btn ghost gm-sm" data-rs>↺</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<h5>🏆 稱號</h5><p class="tc-tip">預設稱號：10F 星光挑戰者、30F 元素征服者、50F 星塔守護者、70F 星辰支配者、90F 神域征服者、100F 星辰試煉之王。要改名或在其他樓層加限定稱號，請到「樓層設定」→「詳細」。</p></section>';
  }
  function twgBindRw(body, B) {
    body.querySelectorAll('tr[data-rk]').forEach(function (tr) {
      var k = tr.dataset.rk, t = twgT();
      ['rw', 'rep'].forEach(function (w) {
        var ins = tr.querySelectorAll('[data-' + w + ']');
        ins.forEach(function (inp) {
          inp.addEventListener('change', function () {
            var vals = [].map.call(ins, function (q) { return q.value.trim(); }), def = B[w][k];
            t[w] = t[w] || {};
            if (vals.every(function (v) { return v === ''; })) delete t[w][k];
            else {
              var arr = vals.map(function (v, i) { return v === '' ? def[i] : parseInt(v, 10); });
              if (arr.some(function (x) { return !(x >= 0 && x <= 10000000); })) { toast('⚠️ 獎勵數量要在 0～10,000,000 之間'); return paintTower(); }
              if (same(arr, def)) delete t[w][k]; else t[w][k] = arr;
            }
            if (!Object.keys(t[w]).length) delete t[w];
            cfTouch(); paintTower();
          });
        });
      });
      var rs = tr.querySelector('[data-rs]'); if (rs) rs.onclick = function () { if (t.rw) delete t.rw[k]; if (t.rep) delete t.rep[k]; ['rw', 'rep'].forEach(function (w) { if (t[w] && !Object.keys(t[w]).length) delete t[w]; }); cfTouch(); paintTower(); };
    });
  }
  function twgRecHtml() {
    if (!twg.list) return '<p class="tc-wait">讀取試煉塔紀錄中…</p>';
    var q = twg.q.trim().toLowerCase(), list = twg.list.filter(function (r) { return !q || r.name.toLowerCase().indexOf(q) >= 0; });
    return '<section class="tc-sec"><h5>👥 玩家紀錄與排行榜<small>依最高樓層排名；同樓層先到達者在前</small></h5>' +
      '<div class="tc-bar"><input class="gm-twq" placeholder="🔍 搜尋玩家帳號" value="' + esc(twg.q) + '"><button class="tc-btn ghost gm-sm" data-reload>↻ 重新整理</button><span class="tc-tip">共 ' + twg.list.length + ' 位玩家挑戰過試煉塔</span></div>' +
      '<table class="tc-table gm-tw"><thead><tr><th>排名</th><th>玩家</th><th>最高樓層</th><th>目前稱號</th><th>首通層數</th><th>首通領取（金幣／星鑽）</th><th>到達時間</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (r) {
        var rk = twg.list.indexOf(r) + 1;
        return '<tr data-name="' + esc(r.name) + '"><td><b>' + (rk <= 3 ? ['🥇', '🥈', '🥉'][rk - 1] : rk) + '</b></td><td>' + esc(r.name) + '</td><td><b>' + r.best + 'F</b></td><td>' + esc((r.titles || []).slice(-1)[0] || '—') + '</td>' +
          '<td>' + r.got + '</td><td>' + (r.coin || 0).toLocaleString() + '／' + (r.gem || 0).toLocaleString() + '</td><td><small>' + esc(tstr(r.at)) + '</small></td>' +
          '<td><button class="tc-btn ghost gm-sm" data-set>修改最高樓層</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="tc-tip">還沒有紀錄</td></tr>') + '</tbody></table>' +
      '<p class="tc-tip">修改最高樓層只會改變解鎖進度；玩家已領過的首通獎勵仍記錄為已領，不會重複發放。每次修改都會寫進操作紀錄。</p></section>';
  }
  function twgBindRec(body) {
    if (!twg.list) { call('adminTower').then(function (j) { twg.list = j.list || []; if (tc.tab === 'tower' && twg.sub === 'records') paintTower(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); }); return; }
    var qi = body.querySelector('.gm-twq'); if (qi) qi.oninput = function () { twg.q = qi.value; var p = qi.selectionStart; paintTower(); var n = el('tcOv').querySelector('.gm-twq'); n.focus(); n.setSelectionRange(p, p); };
    var rl = body.querySelector('[data-reload]'); if (rl) rl.onclick = function () { twg.list = null; paintTower(); };
    body.querySelectorAll('[data-set]').forEach(function (b) {
      b.onclick = function () {
        var name = b.closest('tr').dataset.name, r = twg.list.filter(function (x) { return x.name === name; })[0];
        var v = prompt(name + ' 目前最高 ' + r.best + 'F。\n要改成第幾層？（0～100）', r.best); if (v == null) return;
        var n = parseInt(v, 10); if (!(n >= 0 && n <= 100)) return toast('⚠️ 請輸入 0～100');
        var why = prompt('請輸入修改原因（會寫進操作紀錄）：'); if (why == null) return; if (!why.trim()) return toast('請填寫修改原因');
        call('adminTowerSet', { name: name, best: n, reason: why.trim() }).then(function () { toast('✅ 已把 ' + name + ' 的最高樓層改成 ' + n + 'F'); twg.list = null; paintTower(); }).catch(function (e) { toast('⚠️ ' + e.message); });
      };
    });
  }

  /* ----- 星辰素材關卡管理：關卡名稱與圖片、開放星期、上架下架、BOSS 技能、五種難度（戰力・層數・怪物數值・掉落・首通）、每日次數、週末全開、雙倍掉落 ----- */
  var msg = { sub: 'st' }, MSG_DOW = '日一二三四五六';
  function msgBase() { return window.CG && CG.matstBase ? CG.matstBase() : null; }
  function msgT() { cf.draft.matst = cf.draft.matst || {}; return cf.draft.matst; }
  function msgTidy() {
    var t = msgT();
    if (t.st) { Object.keys(t.st).forEach(function (k) { if (!Object.keys(t.st[k]).length) delete t.st[k]; }); if (!Object.keys(t.st).length) delete t.st; }
    if (t.diff) t.diff.forEach(function (d) { if (d && d.boss && !Object.keys(d.boss).length) delete d.boss; });
    if (t.diff && t.diff.every(function (d) { return !d || !Object.keys(d).length; })) delete t.diff;
  }
  function paintMatst() {
    var B = msgBase();
    if (!B) return tcBody('<p class="tc-err">⚠️ 讀不到遊戲的素材關卡資料，請重新整理頁面</p>');
    var subs = [['st', '🗺️ 關卡設定'], ['diff', '⚔️ 難度與掉落'], ['mon', '👹 怪物與 BOSS'], ['open', '📅 開放與活動']];
    tcBody(cfBar() + '<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-sub="' + x[0] + '" class="' + (msg.sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (msg.sub === 'st' ? msgStHtml(B) : msg.sub === 'diff' ? msgDiffHtml(B) : msg.sub === 'mon' ? msgMonHtml(B) : msgOpenHtml(B)));
    var body = el('tcOv').querySelector('.tc-body');
    cfBind(paintMatst);
    body.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { msg.sub = b.dataset.sub; paintMatst(); }; });
    msgBind(body, B);
  }
  function msgStHtml(B) {
    var ov = msgT().st || {};
    var row = function (k) {
      var b = B.st[k], o = ov[k] || {}, m = function (x) { return x in o ? ' gm-mod' : ''; }, tr = k.charAt(0) === 't';
      return '<tr data-k="' + k + '" class="' + (o.off ? 'off' : '') + '"><td><b>' + esc(b.el) + '</b></td>' +
        '<td><input data-s="name" maxlength="20" value="' + esc(o.name || '') + '" placeholder="' + esc(b.name) + '" class="' + m('name') + '"></td>' +
        '<td><input type="checkbox" data-s="on"' + (o.off ? '' : ' checked') + ' title="取消勾選＝下架"></td>' +
        '<td>' + (tr ? '<select data-s="day" class="' + m('day') + '">' + [0, 1, 2, 3, 4, 5, 6].map(function (d) { var cur = 'day' in o ? o.day : b.day; return '<option value="' + d + '"' + (cur === d ? ' selected' : '') + '>週' + MSG_DOW[d] + '</option>'; }).join('') + '</select>' : '<small>每天</small>') + '</td>' +
        '<td><input data-s="img" maxlength="300" value="' + esc(o.img || '') + '" placeholder="預設圖片" class="' + m('img') + '" title="圖片網址：https://… 或 assets/…（可以從「圖片管理」上傳後複製網址）"></td>' +
        '<td><small>' + esc(b.drop) + (tr ? '・之心' : '') + '</small></td>' +
        '<td class="gm-mobs">' + B.skills.map(function (sk) { return '<label class="gm-twsk"><input type="checkbox" data-sk="' + esc(sk) + '"' + ((o.skills || b.skills).indexOf(sk) >= 0 ? ' checked' : '') + '>' + esc(sk) + '</label>'; }).join('') + '</td>' +
        '<td>' + (Object.keys(o).length ? '<button class="tc-btn ghost gm-sm" data-rs title="改回預設">↺</button>' : '') + '</td></tr>';
    };
    var head = '<thead><tr><th>屬性</th><th>關卡名稱</th><th>上架</th><th>開放</th><th>關卡圖片</th><th>掉落</th><th>BOSS 技能</th><th></th></tr></thead>';
    return '<section class="tc-sec"><h5>🗺️ 屬性素材採集<small>每天開放；留空＝遊戲預設（灰字），改過的欄位會標成紫色</small></h5>' +
      '<table class="tc-table gm-stg gm-tw">' + head + '<tbody>' + ['fire', 'water', 'wood', 'light', 'dark'].map(function (e) { return row('m_' + e); }).join('') + '</tbody></table>' +
      '<h5>💎 元素族試煉<small>每週輪替；「開放與活動」可以設定週末全屬性開放</small></h5>' +
      '<table class="tc-table gm-stg gm-tw">' + head + '<tbody>' + ['fire', 'water', 'wood', 'light', 'dark'].map(function (e) { return row('t_' + e); }).join('') + '</tbody></table>' +
      '<p class="tc-tip">開放日、每日次數、首通與掉落數量都由雲端用台灣時間檢查（每天 00:00 重置），玩家改不了。下架的關卡玩家看得到但不能挑戰。</p></section>';
  }
  function msgDiffHtml(B) {
    var ov = msgT().diff || [];
    var inp = function (i, k, lo, hi, step) { var o = ov[i] || {}, d = B.diff[i], v = k === 'heart' ? (o.heart != null ? Math.round(o.heart * 100) : '') : o[k] != null ? o[k] : ''; var ph = k === 'heart' ? Math.round(d.heart * 100) : d[k];
      return '<input data-d="' + i + '" data-f="' + k + '" type="number" min="' + lo + '" max="' + hi + '"' + (step ? ' step="' + step + '"' : '') + ' value="' + v + '" placeholder="' + ph + '" class="w-n' + (v !== '' ? ' gm-mod' : '') + '">'; };
    return '<section class="tc-sec"><h5>⚔️ 五種難度<small>屬性素材採集和元素族試煉共用；留空＝預設</small></h5>' +
      '<table class="tc-table gm-tw"><thead><tr><th>難度</th><th>最低戰力</th><th>戰鬥層數</th><th>怪物生命 %</th><th>怪物攻擊 %</th><th>素材掉落<br><small>最少～最多</small></th><th>之心機率 %<br><small>元素族試煉</small></th><th>首通獎勵<br><small>金幣／星鑽</small></th><th></th></tr></thead><tbody>' +
      B.diff.map(function (d, i) { var o = ov[i] || {};
        return '<tr data-di="' + i + '"><td><b>' + esc(d.name) + '</b></td><td>' + inp(i, 'pw', 1, 99999999) + '</td><td>' + inp(i, 'fl', 1, 12) + '</td><td>' + inp(i, 'hp', 10, 1000) + '</td><td>' + inp(i, 'atk', 10, 1000) + '</td>' +
          '<td class="gm-nw">' + inp(i, 'lo', 0, 999) + ' ～ ' + inp(i, 'hi', 0, 999) + '</td><td>' + inp(i, 'heart', 0, 100) + '</td>' +
          '<td class="gm-nw"><input data-d="' + i + '" data-fr="0" type="number" min="0" max="10000000" value="' + (o.first ? o.first[0] : '') + '" placeholder="' + d.first[0] + '" class="w-n' + (o.first ? ' gm-mod' : '') + '"> ／ <input data-d="' + i + '" data-fr="1" type="number" min="0" max="10000000" value="' + (o.first ? o.first[1] : '') + '" placeholder="' + d.first[1] + '" class="w-n' + (o.first ? ' gm-mod' : '') + '"></td>' +
          '<td>' + (Object.keys(o).length ? '<button class="tc-btn ghost gm-sm" data-drs title="改回預設">↺</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<p class="tc-tip">怪物等級依「最低戰力」自動換算；生命、攻擊 % 再往上調整（100＝不變）。最後一層是 BOSS（元素族試煉和超級以上），技能在「關卡設定」選。首通獎勵每個關卡的每種難度只發一次，由雲端發到玩家錢包。</p></section>';
  }
  var MSG_BK = [['hp', '最大生命', 1, 100000000], ['atk', '基礎攻擊', 1, 10000000], ['cd1', '首次攻擊 CD', 1, 9], ['cd', '普通攻擊 CD', 1, 9], ['sh', 'Combo 護盾', 0, 12], ['rh', '狂暴血量 %', 0, 90], ['rcd', '狂暴後 CD', 1, 9], ['scd', '技能 CD', 0, 9]];
  function msgMon(i) { var o = (msgT().diff || [])[i] || {}, d = msgBase().diff[i], b = {}; MSG_BK.forEach(function (k) { b[k[0]] = o.boss && o.boss[k[0]] != null ? o.boss[k[0]] : d.boss[k[0]]; }); return { m: o.mcd || d.cd.m, e: o.ecd || d.cd.e, boss: b }; }
  function msgMonHtml(B) { // 怪物攻擊 CD、BOSS 數值與技能；五屬性共用，BOSS 名稱與屬性技能依屬性自動替換
    var ov = msgT().diff || [];
    var cdIn = function (i, k, j) { var o = ov[i] || {}, v = o[k] ? o[k][j] : '', ph = B.diff[i].cd[k === 'mcd' ? 'm' : 'e'][j];
      return '<input data-mi="' + i + '" data-mc="' + k + '" data-mj="' + j + '" type="number" min="1" max="9" value="' + v + '" placeholder="' + ph + '" class="w-n' + (v !== '' ? ' gm-mod' : '') + '">'; };
    var bIn = function (i, k) { var o = (ov[i] || {}).boss || {}, v = o[k[0]] != null ? o[k[0]] : '';
      return '<input data-mi="' + i + '" data-mb="' + k[0] + '" type="number" min="' + k[2] + '" max="' + k[3] + '" value="' + v + '" placeholder="' + B.diff[i].boss[k[0]] + '" class="w-n' + (v !== '' ? ' gm-mod' : '') + '">'; };
    var prev = function (i) { var c = msgMon(i), b = c.boss, sk = i >= 4 ? '毀滅重擊（蓄力後攻擊 ×2.5）' : i >= 2 ? '屬性技能（見下表）' : i === 1 ? '攻擊後把 3 顆符石變成自己屬性的珠' : '無特殊技能';
      return '生命 ' + b.hp.toLocaleString() + '・攻擊 ' + b.atk.toLocaleString() + '｜首次攻擊 CD ' + b.cd1 + '・之後 CD ' + b.cd + '｜' + sk + (i >= 2 && b.scd ? '・技能 CD ' + b.scd : '') +
        (b.sh ? '｜' + b.sh + ' Combo 護盾' + (i >= 4 ? '（生命 70% 以下）' : '') : '') + (i >= 4 ? '｜70%：CD ' + Math.max(1, b.cd - 1) + '＋屬性特性・40%：攻擊 ×1.5・20%：攻擊 ×1.8、CD ' + b.rcd : b.rh ? '｜生命 ≤' + b.rh + '%：狂暴，攻擊 ×1.5、CD ' + b.rcd : '') +
        '｜小怪 CD ' + c.m.join('～') + '・菁英 CD ' + c.e.join('～'); };
    var EL = [['fire', '火'], ['water', '水'], ['wood', '木'], ['light', '光'], ['dark', '暗']];
    return '<section class="tc-sec"><h5>👹 怪物攻擊 CD 與 BOSS<small>留空＝預設（灰字）。CD 越低攻擊越頻繁</small></h5><p class="tc-tip">📌 這張 CD 表是<b>所有轉珠模式共用</b>的：素材關卡照難度；星辰守護戰（主線）新手＝初級、普通＝中級、困難＝高級、地獄＝超級、夢魘／星空傳說＝地獄級；十二星域普通＝中級、困難＝高級、夢魘＝超級、星座傳說＝地獄級。星座試煉塔依樓層：1～20F 初級、21～40F 中級、41～60F 高級、61～80F 超級、81～100F 地獄級（不再依等級扣 CD）。主線與星域的小怪／菁英在 Lv 5、15 以上 CD 再 −1／−2（最低 1）；BOSS 使用表上的首次／普通 CD，高級以上加上屬性技能（地獄級為毀滅重擊），生命、攻擊、護盾、狂暴仍用各模式原本的設定（BOSS 生命／攻擊／護盾／狂暴欄位只影響素材關卡）。</p>' +
      '<table class="tc-table gm-tw"><thead><tr><th>難度</th><th>小怪 CD<br><small>最低～最高</small></th><th>菁英 CD<br><small>最低～最高</small></th>' + MSG_BK.map(function (k) { return '<th>BOSS<br><small>' + k[1] + '</small></th>'; }).join('') + '<th></th></tr></thead><tbody>' +
      B.diff.map(function (d, i) { var o = ov[i] || {}, mod = o.mcd || o.ecd || o.boss;
        return '<tr data-mr="' + i + '"><td><b>' + esc(d.name) + '</b></td><td class="gm-nw">' + cdIn(i, 'mcd', 0) + '～' + cdIn(i, 'mcd', 1) + '</td><td class="gm-nw">' + cdIn(i, 'ecd', 0) + '～' + cdIn(i, 'ecd', 1) + '</td>' +
          MSG_BK.map(function (k) { return '<td>' + bIn(i, k) + '</td>'; }).join('') +
          '<td class="gm-nw"><button class="tc-btn ghost gm-sm" data-mjson="' + i + '" title="複製這個難度的怪物設定 JSON">📋</button>' + (mod ? '<button class="tc-btn ghost gm-sm" data-mrs="' + i + '" title="改回預設">↺</button>' : '') + '</td></tr>' +
          '<tr class="gm-prev"><td></td><td colspan="' + (MSG_BK.length + 3) + '"><small>👁️ ' + esc(prev(i)) + '</small></td></tr>'; }).join('') + '</tbody></table>' +
      '<h5>🐉 各屬性 BOSS 與技能<small>名稱與技能依屬性自動套用</small></h5><table class="tc-table gm-tw"><thead><tr><th>屬性</th>' + B.diff.map(function (d) { return '<th>' + esc(d.name) + '</th>'; }).join('') + '<th>屬性技能<br><small>高級・超級</small></th><th>地獄級特性<br><small>70% 以下每 3 回合</small></th></tr></thead><tbody>' +
      EL.map(function (e) { var k = B.esk[e[0]], t = B.trait[e[0]]; return '<tr><td><b>' + e[1] + '</b></td>' + B.bname[e[0]].map(function (n) { return '<td>' + esc(n) + '</td>'; }).join('') + '<td>' + esc(k[0] + '：' + k[4]) + '</td><td>' + esc(t[0] + '：' + t[3]) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<p class="tc-tip">規則：玩家完成一次轉珠＝一回合，結算後所有存活怪物 CD −1，歸零就攻擊並回到普通攻擊 CD；只放角色技能不轉珠不扣 CD，延遲技能會加 CD。技能 CD 到了會取代該回合的普通攻擊（不會連打兩次）；狂暴與各階段只觸發一次，回血也不會退回。BOSS 生命／攻擊會再乘上「難度與掉落」的怪物生命 %、攻擊 %。戰鬥在玩家裝置上計算，通關後才由雲端驗證並發獎勵。以上數值是初始建議，請依實際隊伍傷害測試後再調整。</p></section>';
  }
  function msgOpenHtml(B) {
    var t = msgT(), wk = Array.isArray(t.wk) ? t.wk : B.wk, d = t.dbl || {};
    return '<section class="tc-sec"><h5>📅 開放與活動</h5>' +
      '<div class="gm-twrow"><b>每日挑戰次數</b><label class="gm-twc"><small>每個關卡每天</small><input data-o="lim" type="number" min="1" max="99" value="' + (t.lim || '') + '" placeholder="' + B.lim + '" class="w-n' + (t.lim ? ' gm-mod' : '') + '"></label><small class="tc-tip">台灣時間每天 00:00 重置</small></div>' +
      '<div class="gm-twrow"><b>全屬性開放日</b>' + [1, 2, 3, 4, 5, 6, 0].map(function (x) { return '<label class="gm-twsk"><input type="checkbox" data-wk="' + x + '"' + (wk.indexOf(x) >= 0 ? ' checked' : '') + '>週' + MSG_DOW[x] + '</label>'; }).join('') + (Array.isArray(t.wk) ? ' <button class="tc-btn ghost gm-sm" data-wkrs>↺ 預設（週六、日）</button>' : '') + '</div>' +
      '<div class="gm-twrow"><b>活動雙倍掉落</b><label class="gm-twc"><small>開始日期</small><input data-db="from" type="date" value="' + esc(d.from || '') + '"></label><label class="gm-twc"><small>結束日期</small><input data-db="to" type="date" value="' + esc(d.to || '') + '"></label>' +
        '<label class="gm-twc"><small>倍數</small><select data-db="x"><option value="2"' + (d.x !== 3 ? ' selected' : '') + '>×2</option><option value="3"' + (d.x === 3 ? ' selected' : '') + '>×3</option></select></label>' + (t.dbl ? ' <button class="tc-btn ghost gm-sm" data-dbrs>取消活動</button>' : '') + '</div>' +
      '<p class="tc-tip">雙倍期間（包含開始和結束當天）所有素材關卡的掉落數量乘上倍數，首通獎勵不加倍。修改後要按上方「發布」才會生效，玩家重新整理後就會看到。</p></section>';
  }
  function msgBind(body, B) {
    var t = msgT(), done = function () { msgTidy(); cfTouch(); paintMatst(); };
    body.querySelectorAll('tr[data-k]').forEach(function (tr) {
      var k = tr.dataset.k, b = B.st[k], o = function () { t.st = t.st || {}; return t.st[k] = t.st[k] || {}; };
      tr.querySelectorAll('[data-s]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var f = inp.dataset.s, x = o();
          if (f === 'on') { if (inp.checked) delete x.off; else x.off = true; }
          else if (f === 'day') { var d = +inp.value; if (d === b.day) delete x.day; else x.day = d; }
          else if (f === 'name') { var v = inp.value.replace(/[<>]/g, '').trim().slice(0, 20); if (v && v !== b.name) x.name = v; else delete x.name; }
          else if (f === 'img') { var u = inp.value.trim(); if (!u) delete x.img; else if (/^(https:\/\/|assets\/)[^\s"'<>()]+$/.test(u)) x.img = u; else { toast('⚠️ 圖片網址要用 https:// 或 assets/ 開頭'); return paintMatst(); } }
          done();
        });
      });
      tr.querySelectorAll('[data-sk]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          var list = [].filter.call(tr.querySelectorAll('[data-sk]'), function (q) { return q.checked; }).map(function (q) { return q.dataset.sk; });
          if (list.length > 8) { toast('⚠️ 最多 8 個技能'); return paintMatst(); }
          if (same(list, b.skills)) delete o().skills; else o().skills = list; done();
        });
      });
      var rs = tr.querySelector('[data-rs]'); if (rs) rs.onclick = function () { if (t.st) delete t.st[k]; done(); };
    });
    body.querySelectorAll('[data-d]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var i = +inp.dataset.d, def = B.diff[i]; t.diff = t.diff || [{}, {}, {}, {}, {}]; while (t.diff.length < 5) t.diff.push({}); var x = t.diff[i] = t.diff[i] || {};
        var v = inp.value.trim(), n = parseInt(v, 10), lo = +inp.min, hi = +inp.max;
        if (v !== '' && !(n >= lo && n <= hi)) { toast('⚠️ 請輸入 ' + lo + '～' + hi); return paintMatst(); }
        if (inp.dataset.fr != null) {
          var j = +inp.dataset.fr, cur = x.first ? x.first.slice() : def.first.slice(); cur[j] = v === '' ? def.first[j] : n;
          if (same(cur, def.first)) delete x.first; else x.first = cur; return done();
        }
        var f = inp.dataset.f;
        if (f === 'heart') { if (v === '' || n / 100 === def.heart) delete x.heart; else x.heart = n / 100; return done(); }
        if (f === 'lo' || f === 'hi') {
          var a = f === 'lo' ? (v === '' ? def.lo : n) : (x.lo != null ? x.lo : def.lo), z = f === 'hi' ? (v === '' ? def.hi : n) : (x.hi != null ? x.hi : def.hi);
          if (a > z) { toast('⚠️ 最少不能比最多大'); return paintMatst(); }
          if (a === def.lo && z === def.hi) { delete x.lo; delete x.hi; } else { x.lo = a; x.hi = z; } return done();
        }
        if (v === '' || n === def[f]) delete x[f]; else x[f] = n; done();
      });
    });
    body.querySelectorAll('[data-mi]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var i = +inp.dataset.mi, def = B.diff[i]; t.diff = t.diff || [{}, {}, {}, {}, {}]; while (t.diff.length < 5) t.diff.push({}); var x = t.diff[i] = t.diff[i] || {};
        var v = inp.value.trim(), n = parseInt(v, 10), lo = +inp.min, hi = +inp.max;
        if (v !== '' && !(n >= lo && n <= hi)) { toast('⚠️ 請輸入 ' + lo + '～' + hi); return paintMatst(); }
        if (inp.dataset.mc) {
          var k = inp.dataset.mc, j = +inp.dataset.mj, d0 = def.cd[k === 'mcd' ? 'm' : 'e'], cur = (x[k] || d0).slice(); cur[j] = v === '' ? d0[j] : n;
          if (cur[0] > cur[1]) { toast('⚠️ 最低 CD 不能比最高大'); return paintMatst(); }
          if (same(cur, d0)) delete x[k]; else x[k] = cur; return done();
        }
        var b = inp.dataset.mb; x.boss = x.boss || {};
        if (v === '' || n === def.boss[b]) delete x.boss[b]; else x.boss[b] = n; done();
      });
    });
    body.querySelectorAll('[data-mrs]').forEach(function (b) { b.onclick = function () { var x = t.diff && t.diff[+b.dataset.mrs]; if (x) { delete x.mcd; delete x.ecd; delete x.boss; } done(); }; });
    body.querySelectorAll('[data-mjson]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.mjson, j = JSON.stringify(Object.assign({ diff: B.diff[i].name }, msgMon(i)), null, 2);
      (navigator.clipboard ? navigator.clipboard.writeText(j) : Promise.reject()).then(function () { toast('📋 已複製 ' + B.diff[i].name + ' 的怪物設定'); }).catch(function () { prompt('複製下面的 JSON：', j); }); }; });
    body.querySelectorAll('[data-drs]').forEach(function (b) { b.onclick = function () { if (t.diff) { var x = t.diff[+b.closest('tr').dataset.di] || {}, keep = {}; ['mcd', 'ecd', 'boss'].forEach(function (k) { if (x[k]) keep[k] = x[k]; }); t.diff[+b.closest('tr').dataset.di] = keep; } done(); }; });
    var lim = body.querySelector('[data-o="lim"]'); if (lim) lim.onchange = function () { var n = parseInt(lim.value, 10); if (lim.value.trim() === '' || n === B.lim) delete t.lim; else if (n >= 1 && n <= 99) t.lim = n; else { toast('⚠️ 請輸入 1～99'); return paintMatst(); } done(); };
    body.querySelectorAll('[data-wk]').forEach(function (cb) { cb.onchange = function () { var l = [].filter.call(body.querySelectorAll('[data-wk]'), function (q) { return q.checked; }).map(function (q) { return +q.dataset.wk; }); if (same(l.slice().sort(), B.wk.slice().sort())) delete t.wk; else t.wk = l; done(); }; });
    var wr = body.querySelector('[data-wkrs]'); if (wr) wr.onclick = function () { delete t.wk; done(); };
    body.querySelectorAll('[data-db]').forEach(function (inp) {
      inp.onchange = function () {
        var d = t.dbl || {}, g = function (k) { var q = body.querySelector('[data-db="' + k + '"]'); return q ? q.value : ''; };
        d = { from: g('from'), to: g('to'), x: +g('x') === 3 ? 3 : 2 };
        if (d.from && d.to) { if (d.from > d.to) { toast('⚠️ 結束日期不能早於開始日期'); return paintMatst(); } t.dbl = d; done(); }
      };
    });
    var dr = body.querySelector('[data-dbrs]'); if (dr) dr.onclick = function () { delete t.dbl; done(); };
  }

  /* 森林主線 */
  function forestHtml() {
    var B = B5().stages.forest, ov = cf.draft.stages.forest || {};
    return '<section class="tc-sec"><h5>🌲 森林主線關卡<small>改名稱、建議等級、屬性、層數、首通獎勵；「怪物與技能」可以換小怪、頭目和頭目技能</small></h5>' +
      '<p class="tc-tip">第 1 關是新手教學關，只能改名稱、等級和屬性。改過的欄位會標成紫色，「↺」可以改回原本。</p>' +
      '<table class="tc-table gm-stg"><thead><tr><th>關卡</th><th>名稱</th><th>建議等級</th><th>屬性</th><th>層數</th><th>戰力</th><th>首通獎勵</th><th>怪物</th><th></th></tr></thead><tbody>' +
      B.map(function (b, i) {
        var s = forestEff(i), o = ov[i] || {}, m = function (f) { return f in o ? ' gm-mod' : ''; }, t = i === 0;
        return '<tr data-i="' + i + '"><td><b>1-' + (i + 1) + '</b></td>' +
          '<td><input data-f="name" value="' + esc(s.name) + '" maxlength="20" class="' + m('name') + '" placeholder="' + esc(b.name) + '"></td>' +
          '<td class="gm-nw"><input data-f="lv" type="number" min="1" max="200" value="' + s.lv + '" class="w-n' + m('lv') + '"> ～ <input data-f="lvMax" type="number" min="1" max="200" value="' + s.lvMax + '" class="w-n' + m('lvMax') + '"></td>' +
          '<td><select data-f="el" class="' + m('el') + '">' + elOpts(s.el) + '</select></td>' +
          '<td>' + (t ? '<small>教學關</small>' : '<input data-f="floors" type="number" min="3" max="10" value="' + s.floors + '" class="w-n' + m('floors') + '">') + '</td>' +
          '<td class="gm-nw gm-pw">' + (t ? '<small>不設限</small>' : '最低 <input data-f="pMin" type="number" min="0" max="99999999" value="' + (s.pMin || '') + '" placeholder="自動" class="w-n' + m('pMin') + '"><br>推薦 <input data-f="pRec" type="number" min="0" max="99999999" value="' + (s.pRec || '') + '" placeholder="自動" class="w-n' + m('pRec') + '">') + '</td>' +
          '<td class="gm-nw">' + (t ? '<small>固定獎勵</small>' : '<select data-f="rw0" class="' + m('reward') + '">' + rwOpts(s.reward[0]) + '</select> × <input data-f="rw1" type="number" min="1" max="99" value="' + s.reward[1] + '" class="w-n' + m('reward') + '">') + '</td>' +
          '<td class="gm-mobs">' + (t ? '<small>教學關</small>' : s.mobs.map(function (n) { return '<span class="gm-tag' + m('mobs') + '">' + esc(mName(n)) + '</span>'; }).join('') +
            '<span class="gm-tag boss' + m('boss') + '">👑 ' + esc(mName(s.boss)) + '</span><br><small' + (m('skills') ? ' class="gm-modt"' : '') + '>技能：' + (s.skills.length ? s.skills.join('、') : '無') + '</small>') + '</td>' +
          '<td class="gm-nw">' + (t ? '' : '<button class="tc-btn ghost gm-sm" data-mob>怪物與技能</button>') + (Object.keys(o).length ? ' <button class="tc-btn ghost gm-sm" data-rs title="這一關改回原本">↺</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></section>';
  }
  function bindForest(body) {
    var B = B5().stages.forest;
    body.querySelectorAll('.gm-stg tr[data-i]').forEach(function (tr) {
      var i = +tr.dataset.i, b = B[i], o = function () { return sec(cf.draft, ['stages', 'forest', i]); };
      tr.querySelectorAll('[data-f]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var f = inp.dataset.f, v = inp.value.trim();
          if (f === 'rw0' || f === 'rw1') {
            var r = [tr.querySelector('[data-f=rw0]').value, parseInt(tr.querySelector('[data-f=rw1]').value, 10)];
            if (!(r[1] >= 1 && r[1] <= 99)) { toast('⚠️ 獎勵數量要在 1～99 之間'); return paintStages(); }
            setOv(o(), 'reward', r, b.reward);
          } else if (f === 'name') setOv(o(), 'name', v.replace(/[<>]/g, ''), b.name);
          else if (f === 'el') setOv(o(), 'el', v, b.el);
          else {
            var n = parseInt(v, 10), lo = +inp.min, hi = +inp.max;
            if (!(n >= lo && n <= hi)) {
              if (v === '' && (f === 'pMin' || f === 'pRec')) n = 0; // 留空＝依建議等級自動計算
              else { toast('⚠️ 請輸入 ' + lo + '～' + hi); return paintStages(); }
            }
            setOv(o(), f, n, b[f]);
            var e = forestEff(i); if (e.lvMax < e.lv) setOv(o(), 'lvMax', e.lv, b.lvMax);
          }
          stageTouch(paintStages);
        });
      });
      var mb = tr.querySelector('[data-mob]'); if (mb) mb.onclick = function () { forestMobs(i); };
      var rs = tr.querySelector('[data-rs]'); if (rs) rs.onclick = function () { delete cf.draft.stages.forest[i]; stageTouch(paintStages); };
    });
  }
  function forestMobs(i) {
    var b = B5().stages.forest[i], s = forestEff(i), pool = B5().monsters.filter(function (x) { return x.where.indexOf('主線・' + (B5().stages.forestName || '森林主線')) >= 0; });
    var img = function (x) { return '<img src="assets/cg/' + esc(monAr()[x.name] || x.art) + '.png" alt="" onerror="this.style.visibility=\'hidden\'">'; };
    var m = gmModal('<h3>1-' + (i + 1) + ' ' + esc(s.name) + '：怪物與技能</h3>' +
      '<label class="gm-lb">小怪（最多 6 種，戰鬥時隨機出現）</label><div class="gm-mpick">' + pool.map(function (x) {
        return '<label><input type="checkbox" data-mob="' + esc(x.name) + '"' + (s.mobs.indexOf(x.name) >= 0 ? ' checked' : '') + '>' + img(x) + esc(mName(x.name)) + '</label>';
      }).join('') + '</div>' +
      '<label class="gm-lb">最後一層的頭目</label><select class="gm-boss">' + pool.map(function (x) { return '<option value="' + esc(x.name) + '"' + (x.name === s.boss ? ' selected' : '') + '>' + esc(mName(x.name)) + (x.kind === '頭目' ? '（頭目）' : '') + '</option>'; }).join('') + '</select>' +
      '<label class="gm-lb">頭目技能</label><div class="gm-mpick sk">' + B5().skills.map(function (k) { return '<label><input type="checkbox" data-sk="' + esc(k) + '"' + (s.skills.indexOf(k) >= 0 ? ' checked' : '') + '>' + esc(k) + '</label>'; }).join('') + '</div>' +
      '<p class="tc-tip">原本：小怪 ' + esc(b.mobs.map(mName).join('、')) + '；頭目 ' + esc(mName(b.boss)) + '；技能 ' + esc(b.skills.join('、') || '無') + '</p>' +
      '<div class="gm-btns"><button class="tc-btn ghost gm-sm mreset">↺ 改回原本</button> <button class="tc-btn mok">套用到草稿</button></div>', 'gm-wide');
    m.querySelector('.mreset').onclick = function () { var o = sec(cf.draft, ['stages', 'forest', i]); delete o.mobs; delete o.boss; delete o.skills; m.remove(); stageTouch(paintStages); };
    m.querySelector('.mok').onclick = function () {
      var mobs = [].slice.call(m.querySelectorAll('[data-mob]:checked')).map(function (x) { return x.dataset.mob; }),
        sk = [].slice.call(m.querySelectorAll('[data-sk]:checked')).map(function (x) { return x.dataset.sk; });
      if (!mobs.length) return toast('⚠️ 至少要選 1 種小怪'); if (mobs.length > 6) return toast('⚠️ 小怪最多 6 種');
      var o = sec(cf.draft, ['stages', 'forest', i]);
      setOv(o, 'mobs', mobs, b.mobs); setOv(o, 'boss', m.querySelector('.gm-boss').value, b.boss); setOv(o, 'skills', sk, b.skills);
      m.remove(); stageTouch(paintStages);
    };
  }

  /* 主線第 2 章起（資料結構同森林主線，草稿路徑 stages.story.<key>） */
  function storyCh(key) { return (B5().stages.story || []).filter(function (c) { return c.key === key; })[0]; }
  function storyChIdx(key) { var L = B5().stages.story || [], i = L.map(function (c) { return c.key; }).indexOf(key); return i < 0 ? 0 : i; }
  function storyEff(key, i) { var so = (((cf.draft.stages || {}).story || {})[key] || {}).stages || {}; return Object.assign({}, storyCh(key).stages[i], so[i] || {}); }
  function storyHtml(key) {
    var c = storyCh(key); if (!c) return '<section class="tc-sec"><p class="tc-tip">找不到章節</p></section>';
    var ci = storyChIdx(key), ov = ((cf.draft.stages || {}).story || {})[key] || {}, so = ov.stages || {},
      mm = function (f) { return f in ov ? ' gm-mod' : ''; };
    return '<section class="tc-sec"><h5>' + esc(c.name) + ' 關卡<small>章節名稱／屬性／戰鬥背景，以及每關的名稱、建議等級、屬性、層數、首通獎勵、怪物與技能</small></h5>' +
      '<div class="gm-sumf gm-row"><label>章節名稱<input data-cf="name" maxlength="20" value="' + esc(ov.name || c.name) + '" placeholder="' + esc(c.name) + '" class="' + mm('name') + '"></label>' +
      '<label>章節屬性<select data-cf="el" class="' + mm('el') + '">' + elOpts(ov.el || c.el) + '</select></label>' +
      '<label>戰鬥背景<select data-cf="bg" class="' + mm('bg') + '">' + (B5().stages.bgs || [c.bg]).map(function (b) { return '<option value="' + esc(b) + '"' + (b === (ov.bg || c.bg) ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></label>' +
      (Object.keys(ov).length ? '<button class="tc-btn ghost gm-sm" data-crs>↺ 整章改回原本</button>' : '') + '</div>' +
      '<p class="tc-tip">第 ' + (ci + 2) + ' 章共 ' + c.stages.length + ' 關。改過的欄位會標成紫色，「↺」可以改回原本。</p>' +
      '<table class="tc-table gm-stg"><thead><tr><th>關卡</th><th>名稱</th><th>建議等級</th><th>屬性</th><th>層數</th><th>戰力</th><th>首通獎勵</th><th>怪物</th><th></th></tr></thead><tbody>' +
      c.stages.map(function (b, i) {
        var s = storyEff(key, i), o = so[i] || {}, m = function (f) { return f in o ? ' gm-mod' : ''; };
        return '<tr data-i="' + i + '"><td><b>' + (ci + 2) + '-' + (i + 1) + '</b></td>' +
          '<td><input data-f="name" value="' + esc(s.name) + '" maxlength="20" class="' + m('name') + '" placeholder="' + esc(b.name) + '"></td>' +
          '<td class="gm-nw"><input data-f="lv" type="number" min="1" max="300" value="' + s.lv + '" class="w-n' + m('lv') + '"> ～ <input data-f="lvMax" type="number" min="1" max="300" value="' + s.lvMax + '" class="w-n' + m('lvMax') + '"></td>' +
          '<td><select data-f="el" class="' + m('el') + '">' + elOpts(s.el) + '</select></td>' +
          '<td><input data-f="floors" type="number" min="3" max="10" value="' + s.floors + '" class="w-n' + m('floors') + '"></td>' +
          '<td class="gm-nw gm-pw">最低 <input data-f="pMin" type="number" min="0" max="99999999" value="' + (s.pMin || '') + '" placeholder="自動" class="w-n' + m('pMin') + '"><br>推薦 <input data-f="pRec" type="number" min="0" max="99999999" value="' + (s.pRec || '') + '" placeholder="自動" class="w-n' + m('pRec') + '"></td>' +
          '<td class="gm-nw"><select data-f="rw0" class="' + m('reward') + '">' + rwOpts(s.reward[0]) + '</select> × <input data-f="rw1" type="number" min="1" max="99" value="' + s.reward[1] + '" class="w-n' + m('reward') + '"></td>' +
          '<td class="gm-mobs">' + s.mobs.map(function (n) { return '<span class="gm-tag' + m('mobs') + '">' + esc(mName(n)) + '</span>'; }).join('') +
            '<span class="gm-tag boss' + m('boss') + '">👑 ' + esc(mName(s.boss)) + '</span><br><small' + (m('skills') ? ' class="gm-modt"' : '') + '>技能：' + (s.skills.length ? s.skills.join('、') : '無') + '</small></td>' +
          '<td class="gm-nw"><button class="tc-btn ghost gm-sm" data-mob>怪物與技能</button>' + (Object.keys(o).length ? ' <button class="tc-btn ghost gm-sm" data-rs title="這一關改回原本">↺</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></section>';
  }
  function bindStory(body, key) {
    var c = storyCh(key), ov = function () { return sec(cf.draft, ['stages', 'story', key]); };
    body.querySelectorAll('[data-cf]').forEach(function (inp) {
      inp.addEventListener('change', function () { setOv(ov(), inp.dataset.cf, inp.value.trim().replace(/[<>]/g, ''), c[inp.dataset.cf]); stageTouch(paintStages); });
    });
    var crs = body.querySelector('[data-crs]'); if (crs) crs.onclick = function () { delete cf.draft.stages.story[key]; stageTouch(paintStages); };
    body.querySelectorAll('.gm-stg tr[data-i]').forEach(function (tr) {
      var i = +tr.dataset.i, b = c.stages[i], o = function () { return sec(cf.draft, ['stages', 'story', key, 'stages', i]); };
      tr.querySelectorAll('[data-f]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var f = inp.dataset.f, v = inp.value.trim();
          if (f === 'rw0' || f === 'rw1') {
            var r = [tr.querySelector('[data-f=rw0]').value, parseInt(tr.querySelector('[data-f=rw1]').value, 10)];
            if (!(r[1] >= 1 && r[1] <= 99)) { toast('⚠️ 獎勵數量要在 1～99 之間'); return paintStages(); }
            setOv(o(), 'reward', r, b.reward);
          } else if (f === 'name') setOv(o(), 'name', v.replace(/[<>]/g, ''), b.name);
          else if (f === 'el') setOv(o(), 'el', v, b.el);
          else {
            var n = parseInt(v, 10), lo = +inp.min, hi = +inp.max;
            if (!(n >= lo && n <= hi)) {
              if (v === '' && (f === 'pMin' || f === 'pRec')) n = 0; // 留空＝依建議等級自動計算
              else { toast('⚠️ 請輸入 ' + lo + '～' + hi); return paintStages(); }
            }
            setOv(o(), f, n, b[f]);
            var e = storyEff(key, i); if (e.lvMax < e.lv) setOv(o(), 'lvMax', e.lv, b.lvMax);
          }
          stageTouch(paintStages);
        });
      });
      var mb = tr.querySelector('[data-mob]'); if (mb) mb.onclick = function () { storyMobs(key, i); };
      var rs = tr.querySelector('[data-rs]'); if (rs) rs.onclick = function () { delete ov().stages[i]; stageTouch(paintStages); };
    });
  }
  function storyMobs(key, i) {
    var c = storyCh(key), b = c.stages[i], s = storyEff(key, i),
      pool = B5().monsters.filter(function (x) { return x.where.indexOf('主線・' + c.name) >= 0; });
    var img = function (x) { return '<img src="assets/cg/' + esc(monAr()[x.name] || x.art) + '.png" alt="" onerror="this.style.visibility=\'hidden\'">'; };
    var m = gmModal('<h3>' + (storyChIdx(key) + 2) + '-' + (i + 1) + ' ' + esc(s.name) + '：怪物與技能</h3>' +
      '<label class="gm-lb">小怪（最多 6 種，戰鬥時隨機出現）</label><div class="gm-mpick">' + pool.map(function (x) {
        return '<label><input type="checkbox" data-mob="' + esc(x.name) + '"' + (s.mobs.indexOf(x.name) >= 0 ? ' checked' : '') + '>' + img(x) + esc(mName(x.name)) + '</label>';
      }).join('') + '</div>' +
      '<label class="gm-lb">最後一層的頭目</label><select class="gm-boss">' + pool.map(function (x) { return '<option value="' + esc(x.name) + '"' + (x.name === s.boss ? ' selected' : '') + '>' + esc(mName(x.name)) + (x.kind === '頭目' ? '（頭目）' : '') + '</option>'; }).join('') + '</select>' +
      '<label class="gm-lb">頭目技能</label><div class="gm-mpick sk">' + B5().skills.map(function (k) { return '<label><input type="checkbox" data-sk="' + esc(k) + '"' + (s.skills.indexOf(k) >= 0 ? ' checked' : '') + '>' + esc(k) + '</label>'; }).join('') + '</div>' +
      '<p class="tc-tip">原本：小怪 ' + esc(b.mobs.map(mName).join('、')) + '；頭目 ' + esc(mName(b.boss)) + '；技能 ' + esc(b.skills.join('、') || '無') + '</p>' +
      '<div class="gm-btns"><button class="tc-btn ghost gm-sm mreset">↺ 改回原本</button> <button class="tc-btn mok">套用到草稿</button></div>', 'gm-wide');
    m.querySelector('.mreset').onclick = function () { var o = sec(cf.draft, ['stages', 'story', key, 'stages', i]); delete o.mobs; delete o.boss; delete o.skills; m.remove(); stageTouch(paintStages); };
    m.querySelector('.mok').onclick = function () {
      var mobs = [].slice.call(m.querySelectorAll('[data-mob]:checked')).map(function (x) { return x.dataset.mob; }),
        sk = [].slice.call(m.querySelectorAll('[data-sk]:checked')).map(function (x) { return x.dataset.sk; });
      if (!mobs.length) return toast('⚠️ 至少要選 1 種小怪'); if (mobs.length > 6) return toast('⚠️ 小怪最多 6 種');
      var o = sec(cf.draft, ['stages', 'story', key, 'stages', i]);
      setOv(o, 'mobs', mobs, b.mobs); setOv(o, 'boss', m.querySelector('.gm-boss').value, b.boss); setOv(o, 'skills', sk, b.skills);
      m.remove(); stageTouch(paintStages);
    };
  }

  /* 十二星域 */
  function islesHtml() {
    var B = B5().stages, ov = cf.draft.stages.isles || {}, lv = cf.draft.stages.isleLv || B.isleLv, lm = cf.draft.stages.isleLv ? ' class="gm-mod"' : '';
    return '<section class="tc-sec"><h5>✨ 十二星域<small>每個星域的區域名稱和屬性；第 10 區是頭目關</small></h5>' +
      '<div class="gm-sumf gm-row"><label>第 1 區等級<input data-lv="0" type="number" min="1" max="200" value="' + lv[0] + '"' + lm + '></label>' +
      '<label>每往後一區加幾級<input data-lv="1" type="number" min="0" max="50" value="' + lv[1] + '"' + lm + '></label><small>原本：' + B.isleLv[0] + ' 級起、每區 +' + B.isleLv[1] + '</small></div>' +
      '<table class="tc-table gm-stg"><thead><tr><th>#</th><th>星座</th><th>區域名稱</th><th>屬性</th><th>敵人等級</th><th></th></tr></thead><tbody>' +
      B.isles.map(function (b, i) {
        var o = ov[b.k] || {};
        return '<tr data-k="' + b.k + '"><td>' + (i + 1) + '</td><td>' + esc(b.star) + (i === 9 ? ' 👑' : '') + '</td>' +
          '<td><input data-f="area" maxlength="20" value="' + esc(o.area || b.area) + '" placeholder="' + esc(b.area) + '"' + ('area' in o ? ' class="gm-mod"' : '') + '></td>' +
          '<td><select data-f="el"' + ('el' in o ? ' class="gm-mod"' : '') + '>' + elOpts(o.el || b.el) + '</select></td><td>Lv.' + (lv[0] + i * lv[1]) + '</td>' +
          '<td>' + (Object.keys(o).length ? '<button class="tc-btn ghost gm-sm" data-rs>↺</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></section>';
  }
  function bindIsles(body) {
    var B = B5().stages;
    body.querySelectorAll('[data-lv]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var cur = (cf.draft.stages.isleLv || B.isleLv).slice(), n = parseInt(inp.value, 10);
        if (!(n >= +inp.min && n <= +inp.max)) { toast('⚠️ 請輸入 ' + inp.min + '～' + inp.max); return paintStages(); }
        cur[+inp.dataset.lv] = n; setOv(cf.draft.stages, 'isleLv', cur, B.isleLv); stageTouch(paintStages);
      });
    });
    body.querySelectorAll('tr[data-k]').forEach(function (tr) {
      var k = tr.dataset.k, b = B.isles.filter(function (x) { return x.k === k; })[0];
      tr.querySelectorAll('[data-f]').forEach(function (inp) {
        inp.addEventListener('change', function () { setOv(sec(cf.draft, ['stages', 'isles', k]), inp.dataset.f, inp.value.trim().replace(/[<>]/g, ''), b[inp.dataset.f]); stageTouch(paintStages); });
      });
      var rs = tr.querySelector('[data-rs]'); if (rs) rs.onclick = function () { delete cf.draft.stages.isles[k]; stageTouch(paintStages); };
    });
  }

  /* 單字冒險章節 */
  function wqChHtml() {
    var B = B5().stages.wqCh, ov = cf.draft.stages.wqCh || {};
    return '<section class="tc-sec"><h5>📖 單字冒險章節名稱<small>章節裡的單字和題目會在第 6 階段（教材、題庫）開放管理</small></h5><div class="gm-chs">' +
      B.map(function (n, i) { var o = ov[i]; return '<label><span>第 ' + (i + 1) + ' 章</span><input data-ch="' + i + '" maxlength="20" value="' + esc(o ? o.name : n) + '" placeholder="' + esc(n) + '"' + (o ? ' class="gm-mod"' : '') + '><small>原本：' + esc(n) + '</small></label>'; }).join('') +
      '</div></section>';
  }
  function bindWqCh(body) {
    var B = B5().stages.wqCh;
    body.querySelectorAll('[data-ch]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var i = inp.dataset.ch, v = inp.value.trim().replace(/[<>]/g, ''), o = sec(cf.draft, ['stages', 'wqCh']);
        if (!v || v === B[i]) delete o[i]; else o[i] = { name: v };
        stageTouch(paintStages);
      });
    });
  }

  /* 怪物圖鑑 */
  function monsHtml() {
    var L = B5().monsters, arts = [], rn = monRn(), ar = monAr(), q = stg.q.toLowerCase();
    L.forEach(function (x) { if (arts.indexOf(x.art) < 0) arts.push(x.art); }); arts.sort();
    var vis = L.filter(function (x) { return (!q || (x.name + (rn[x.name] || '')).toLowerCase().indexOf(q) >= 0) && (!stg.w || x.where.join().indexOf(stg.w) >= 0); });
    var nmod = Object.keys(rn).length + Object.keys(ar).length;
    return '<section class="tc-sec"><h5>👾 怪物圖鑑<small>共 ' + L.length + ' 種，改名字或換圖片會套用到所有出現的地方' + (nmod ? '・已修改 ' + nmod + ' 項' : '') + '</small></h5>' +
      '<div class="tc-bar"><input class="gm-mq" placeholder="🔍 搜尋怪物名稱" value="' + esc(stg.q) + '"><select class="gm-mw"><option value="">全部地點</option>' +
      ['主線', '單字冒險', '十二星域'].map(function (w) { return '<option' + (stg.w === w ? ' selected' : '') + '>' + w + '</option>'; }).join('') + '</select>' +
      (nmod ? '<button class="tc-btn ghost gm-sm mall">↺ 怪物全部改回原本</button>' : '') + '</div>' +
      '<p class="tc-tip">要用新的怪物圖片，請先把圖片放進 assets/cg/（第 7 階段「圖片管理」會開放直接上傳）。數值強度在「戰鬥設定」調整。</p>' +
      '<div class="gm-mons">' + vis.map(function (x) {
        var a = ar[x.name] || x.art;
        return '<div class="gm-mon' + (rn[x.name] || ar[x.name] ? ' gm-mod' : '') + '" data-n="' + esc(x.name) + '"><img src="assets/cg/' + esc(a) + '.png" alt="" onerror="this.style.visibility=\'hidden\'">' +
          '<input data-f="rename" maxlength="20" value="' + esc(rn[x.name] || x.name) + '" placeholder="' + esc(x.name) + '">' +
          '<select data-f="art">' + arts.map(function (k) { return '<option value="' + esc(k) + '"' + (k === a ? ' selected' : '') + '>' + esc(k) + (k === x.art ? '（原本）' : '') + '</option>'; }).join('') + '</select>' +
          '<small><b class="gm-kind">' + esc(x.kind) + '</b> ' + x.where.map(esc).join('、') + '</small>' + (rn[x.name] ? '<small>原名：' + esc(x.name) + '</small>' : '') + '</div>';
      }).join('') + (vis.length ? '' : '<p class="tc-tip">找不到符合的怪物</p>') + '</div></section>';
  }
  function bindMons(body) {
    var L = B5().monsters;
    var mq = body.querySelector('.gm-mq');
    mq.addEventListener('input', function () { stg.q = mq.value; clearTimeout(stg.qt); stg.qt = setTimeout(function () { paintStages(); var n = el('tcOv').querySelector('.gm-mq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); });
    body.querySelector('.gm-mw').onchange = function (e) { stg.w = e.target.value; paintStages(); };
    var all = body.querySelector('.mall'); if (all) all.onclick = function () { if (confirm('所有怪物的名字和圖片都改回原本？')) { cf.draft.monsters = {}; stageTouch(paintStages); } };
    body.querySelectorAll('.gm-mon').forEach(function (d) {
      var n = d.dataset.n, x = L.filter(function (m) { return m.name === n; })[0];
      d.querySelector('[data-f=rename]').addEventListener('change', function (e) {
        var v = e.target.value.trim().replace(/[<>]/g, '');
        var clash = v && v !== n && L.some(function (m) { return m.name !== n && (m.name === v || monRn()[m.name] === v); });
        if (clash) { toast('⚠️「' + v + '」已經是別的怪物的名字，請換一個'); return paintStages(); }
        setOv(sec(cf.draft, ['monsters', 'rename']), n, v, n); stageTouch(paintStages);
      });
      d.querySelector('[data-f=art]').addEventListener('change', function (e) { setOv(sec(cf.draft, ['monsters', 'art']), n, e.target.value, x.art); stageTouch(paintStages); });
    });
  }

  /* ----- 戰鬥設定 ----- */
  var WQ_RANK = ['小怪', '強化', '首領', '頭目', '魔王'], DROP_ZH = { material: '屬性素材', exclusive: '專屬素材', ticket: '星願券' };
  function bEff(s, k) { var d = ((cf.draft.battle || {})[s] || {})[k]; return d !== undefined ? d : B5().battle[s][k]; }
  function bIn(s, k, ix, ix2, o) { // o: { m: 顯示的數字 × m = 存起來的數字, min, max, step }
    o = o || {}; var v = bEff(s, k), b = B5().battle[s][k];
    if (ix !== undefined) { v = v[ix]; b = b[ix]; } if (ix2 !== undefined) { v = v[ix2]; b = b[ix2]; }
    var m = o.m || 1, show = function (x) { return Math.round(x / m * 1e4) / 1e4; };
    return '<input type="number" data-s="' + s + '" data-k="' + k + '"' + (ix !== undefined ? ' data-a="' + ix + '"' : '') + (ix2 !== undefined ? ' data-c="' + ix2 + '"' : '') +
      ' data-m="' + m + '" min="' + (o.min != null ? o.min : 0) + '" max="' + (o.max != null ? o.max : 1e6) + '" step="' + (o.step || 'any') + '" value="' + show(v) + '" class="' + (o.cls || 'w-n') + (v !== b ? ' gm-mod' : '') + '" title="原本 ' + show(b) + '">';
  }
  function paintBattle() {
    cfNorm5(cf.draft);
    var R = B5().rankNames, o = function (k) { return bEff('orb', k); }, q = function (k) { return bEff('wq', k); }, iz = {};
    itemList().forEach(function (x) { iz[x.k] = x.zh; });
    var mob = function (lv, r) { var rk = o('ranks')[r]; return [Math.round((o('mobHp')[0] + lv * o('mobHp')[1]) * rk[0]), Math.round((o('mobAtk')[0] + lv * o('mobAtk')[1]) * rk[1])]; };
    var power = function (lv) { return q('power')[0] + lv * q('power')[1]; };
    var cm = function (n) { return n >= 10 ? q('comboMax') : n <= 1 ? 1 : Math.min(q('comboMax'), Math.round((1 + (n - 1) * q('comboStep')) * 10) / 10); };
    tcBody(cfBar() + '<p class="tc-tip">紫色框是改過的數值，滑鼠停在格子上可以看原本的數值。數值改太多會讓遊戲太難或太簡單，建議一次只改一點，發布前先用「預覽網站」試玩。</p>' +
      '<div class="tc-cols gm-bcols"><section class="tc-sec"><h5>💎 轉珠戰鬥<small>森林主線、十二星域、試煉塔、元素試煉</small></h5>' +
      '<div class="gm-bform">' +
      '<label>Combo 每多 1 連擊，傷害增加' + bIn('orb', 'combo', undefined, undefined, { m: .01, max: 200 }) + '%</label>' +
      '<label>屬性克制時傷害 ×' + bIn('orb', 'advUp', undefined, undefined, { min: 1, max: 5, step: .05 }) + '</label>' +
      '<label>被克制時傷害 ×' + bIn('orb', 'advDown', undefined, undefined, { min: .1, max: 1, step: .05 }) + '</label>' +
      '<label>森林小怪生命 = ' + bIn('orb', 'mobHp', 0) + ' + 等級 ×' + bIn('orb', 'mobHp', 1) + '（再乘階級倍率）</label>' +
      '<label>森林小怪攻擊 = ' + bIn('orb', 'mobAtk', 0) + ' + 等級 ×' + bIn('orb', 'mobAtk', 1) + '（再乘階級倍率）</label>' +
      '<label>星域／試煉塔敵人生命 = 等級 ×' + bIn('orb', 'foeHp', undefined, undefined, { min: 1 }) + '，頭目再加' + bIn('orb', 'bossHp') + '</label>' +
      '<label>星域／試煉塔敵人攻擊 = ' + bIn('orb', 'foeAtk', 0) + ' + 等級 ×' + bIn('orb', 'foeAtk', 1) + '</label>' +
      '<label>打倒一隻怪得到金幣 = 等級 ×（階級＋1）×' + bIn('orb', 'coin', undefined, undefined, { max: 1000 }) + '</label></div>' +
      '<h6>天降與符石</h6><div class="gm-bform">' +
      '<label>天降輔助機率' + bIn('orb', 'skyAssist', undefined, undefined, { m: .01, max: 100, step: 1 }) + '%（補珠時生成可消除符石的傾向）</label>' +
      '<label>天降連鎖安全上限' + bIn('orb', 'skyCap', undefined, undefined, { min: 5, max: 500 }) + ' 次</label>' +
      '<label>隊長屬性天降加成' + bIn('orb', 'skyLead', undefined, undefined, { max: 50 }) + '（隊長屬性符石權重 +N）</label>' +
      '<label>活動天降加成' + bIn('orb', 'skyEvent', undefined, undefined, { m: .01, max: 100, step: 1 }) + '%（額外加在天降輔助機率上）</label>' +
      '<label>符石掉落權重　火' + bIn('orb', 'dropW', 0, undefined, { max: 100 }) + '　水' + bIn('orb', 'dropW', 1, undefined, { max: 100 }) + '　木' + bIn('orb', 'dropW', 2, undefined, { max: 100 }) + '　光' + bIn('orb', 'dropW', 3, undefined, { max: 100 }) + '　暗' + bIn('orb', 'dropW', 4, undefined, { max: 100 }) + '　回復' + bIn('orb', 'dropW', 5, undefined, { max: 100 }) + '</label></div>' +
      '<h6>卡片戰力與關卡門檻</h6><div class="gm-bform">' +
      '<label>角色戰力 ＝ 生命 ×' + bIn('orb', 'pwrW', 0, undefined, { step: .05, max: 100 }) + ' ＋ 攻擊 ×' + bIn('orb', 'pwrW', 1, undefined, { step: .05, max: 100 }) + ' ＋ 回復 ×' + bIn('orb', 'pwrW', 2, undefined, { step: .05, max: 100 }) + '，再乘技能係數（數值已含等級／升星／進化／強化）</label>' +
      '<label>技能係數　N 階段' + bIn('orb', 'pwrK', 0, undefined, { step: .05, max: 10 }) + '　R' + bIn('orb', 'pwrK', 1, undefined, { step: .05, max: 10 }) + '　SR' + bIn('orb', 'pwrK', 2, undefined, { step: .05, max: 10 }) + '　SSR' + bIn('orb', 'pwrK', 3, undefined, { step: .05, max: 10 }) + '（看卡片的進化階段）</label>' +
      '<label>關卡最低戰力 ＝ ' + bIn('orb', 'pwrGate', 0, undefined, { step: .1, max: 1000 }) + ' × 建議等級² ＋ ' + bIn('orb', 'pwrGate', 1, undefined, { max: 10000 }) + ' × 建議等級 ＋ ' + bIn('orb', 'pwrGate', 2, undefined, { max: 100000 }) + '（也可在「關卡與怪物」逐關覆寫）</label>' +
      '<label>推薦戰力 ＝ 最低戰力 ×' + bIn('orb', 'pwrRec', undefined, undefined, { min: 1, max: 5, step: .05 }) + '</label>' +
      '<label>消珠組數傷害校準 ×' + bIn('orb', 'dmgScale', undefined, undefined, { min: .1, max: 20, step: .1 }) + '（每組符石 0.75＋0.25 × 顆數，再乘此係數變成傷害倍率）</label></div>' +
      '<h6>難度倍率（順序：新手／普通／困難／地獄／夢魘／星空傳說）</h6><div class="gm-bform">' +
      '<label>敵人生命倍率' + bIn('orb', 'diffHp', 0, undefined, { step: .1, max: 1000 }) + '　' + bIn('orb', 'diffHp', 1, undefined, { step: .1, max: 1000 }) + '　' + bIn('orb', 'diffHp', 2, undefined, { step: .1, max: 1000 }) + '　' + bIn('orb', 'diffHp', 3, undefined, { step: .1, max: 1000 }) + '　' + bIn('orb', 'diffHp', 4, undefined, { step: .1, max: 1000 }) + '　' + bIn('orb', 'diffHp', 5, undefined, { step: .1, max: 1000 }) + '</label>' +
      '<label>敵人攻擊倍率' + bIn('orb', 'diffAtk', 0, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffAtk', 1, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffAtk', 2, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffAtk', 3, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffAtk', 4, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffAtk', 5, undefined, { step: .1, max: 100 }) + '</label>' +
      '<label>天降輔助倍率' + bIn('orb', 'diffSky', 0, undefined, { step: .1, max: 10 }) + '　' + bIn('orb', 'diffSky', 1, undefined, { step: .1, max: 10 }) + '　' + bIn('orb', 'diffSky', 2, undefined, { step: .1, max: 10 }) + '　' + bIn('orb', 'diffSky', 3, undefined, { step: .1, max: 10 }) + '　' + bIn('orb', 'diffSky', 4, undefined, { step: .1, max: 10 }) + '　' + bIn('orb', 'diffSky', 5, undefined, { step: .1, max: 10 }) + '</label>' +
      '<label>轉珠秒數' + bIn('orb', 'diffTime', 0, undefined, { min: 1, max: 60 }) + '　' + bIn('orb', 'diffTime', 1, undefined, { min: 1, max: 60 }) + '　' + bIn('orb', 'diffTime', 2, undefined, { min: 1, max: 60 }) + '　' + bIn('orb', 'diffTime', 3, undefined, { min: 1, max: 60 }) + '　' + bIn('orb', 'diffTime', 4, undefined, { min: 1, max: 60 }) + '　' + bIn('orb', 'diffTime', 5, undefined, { min: 1, max: 60 }) + '</label>' +
      '<label>金幣獎勵倍率' + bIn('orb', 'diffCoin', 0, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffCoin', 1, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffCoin', 2, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffCoin', 3, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffCoin', 4, undefined, { step: .1, max: 100 }) + '　' + bIn('orb', 'diffCoin', 5, undefined, { step: .1, max: 100 }) + '</label>' +
      '<label>等級成長校準　生命 ×' + bIn('orb', 'lvHpCal', undefined, undefined, { step: .05, max: 100 }) + '　攻擊 ×' + bIn('orb', 'lvAtkCal', undefined, undefined, { step: .05, max: 100 }) + '（整體調整高等怪強度）</label></div>' +
      '<h6>怪物階級倍率（森林主線）</h6><table class="tc-table gm-btab"><thead><tr><th>階級</th><th>生命 ×</th><th>攻擊 ×</th><th>Lv.10 的樣子</th><th>Lv.30 的樣子</th></tr></thead><tbody>' +
      R.map(function (n, r) { var a = mob(10, r), b = mob(30, r); return '<tr><td>' + esc(n) + '</td><td>' + bIn('orb', 'ranks', r, 0, { min: .1, max: 100 }) + '</td><td>' + bIn('orb', 'ranks', r, 1, { min: .1, max: 100 }) + '</td><td>❤️ ' + fmt(a[0]) + '　⚔️ ' + fmt(a[1]) + '</td><td>❤️ ' + fmt(b[0]) + '　⚔️ ' + fmt(b[1]) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<h6>打倒怪物的掉落機率（%）</h6><div class="gm-scroll"><table class="tc-table gm-btab gm-drop"><thead><tr><th>階級</th>' + B5().dropItems.map(function (k) { return '<th>' + esc(DROP_ZH[k] || iz[k] || k) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      ['普通・強化', '精英', '小 BOSS', '大 BOSS 以上'].map(function (n, r) { return '<tr><td>' + n + '</td>' + B5().dropItems.map(function (_, j) { return '<td>' + bIn('orb', 'drops', r, j, { max: 100, cls: 'w-d' }) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      '<button class="tc-btn ghost gm-sm breset" data-s="orb">↺ 轉珠戰鬥全部改回原本</button></section>' +
      '<section class="tc-sec"><h5>📖 答題戰鬥<small>單字冒險（答對題目攻擊，答錯或時間到被攻擊）</small></h5><div class="gm-bform">' +
      '<label>隊伍基礎攻擊力 = ' + bIn('wq', 'power', 0) + ' + 等級 ×' + bIn('wq', 'power', 1) + '</label>' +
      '<label>敵人攻擊 =（' + bIn('wq', 'atk', 0) + ' + 等級 ×' + bIn('wq', 'atk', 1) + '）× 階級的攻擊力比例</label>' +
      '<label>連續答對每多 1 題，傷害增加' + bIn('wq', 'comboStep', undefined, undefined, { m: .01, max: 100 }) + '%，最高 ×' + bIn('wq', 'comboMax', undefined, undefined, { min: 1, max: 10, step: .1 }) + '</label></div>' +
      '<p class="tc-tip">連續答對的傷害倍率：' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return n + ' 題 ×' + cm(n); }).join('、') + '</p>' +
      '<p class="tc-tip">敵人總血量依關卡題數和隊伍基礎攻擊力計算（Lv.10 隊伍基礎攻擊 ' + fmt(power(10)) + '），再依「血量比重」分給每隻怪物。</p>' +
      '<h6>敵人階級</h6><table class="tc-table gm-btab"><thead><tr><th>階級</th><th>血量比重</th><th>每隔幾秒攻擊</th><th>攻擊力比例</th><th>Lv.10 一次打</th></tr></thead><tbody>' +
      WQ_RANK.map(function (n, r) { return '<tr><td>' + n + '</td><td>' + bIn('wq', 'rankW', r, undefined, { min: .1, max: 50 }) + '</td><td>' + bIn('wq', 'rankCd', r, undefined, { m: 1000, min: 2, max: 60 }) + ' 秒</td><td>' + bIn('wq', 'rankHit', r, undefined, { m: .01, min: .5, max: 100 }) + ' %</td><td>⚔️ ' + fmt(Math.round((q('atk')[0] + 10 * q('atk')[1]) * q('rankHit')[r])) + '</td></tr>'; }).join('') +
      '</tbody></table><button class="tc-btn ghost gm-sm breset" data-s="wq">↺ 答題戰鬥全部改回原本</button></section></div>' +
      '<p class="tc-tip">頭目的特殊招式（例如護盾、第二形態）、答題的題型和時間限制還是寫在遊戲程式裡；題目內容會在第 6 階段開放管理。</p>');
    var body = el('tcOv').querySelector('.tc-body');
    cfBind(paintBattle);
    body.querySelectorAll('input[data-s]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var s = inp.dataset.s, k = inp.dataset.k, m = +inp.dataset.m, n = parseFloat(inp.value);
        if (!(n >= +inp.min && n <= +inp.max)) { toast('⚠️ 請輸入 ' + inp.min + '～' + inp.max); return paintBattle(); }
        var v = Math.round(n * m * 1e6) / 1e6, cur = JSON.parse(JSON.stringify(bEff(s, k)));
        if (inp.dataset.a === undefined) cur = v; else if (inp.dataset.c === undefined) cur[+inp.dataset.a] = v; else cur[+inp.dataset.a][+inp.dataset.c] = v;
        setOv(sec(cf.draft, ['battle', s]), k, cur, B5().battle[s][k]); stageTouch(paintBattle);
      });
    });
    body.querySelectorAll('.breset').forEach(function (b) { b.onclick = function () { delete cf.draft.battle[b.dataset.s]; stageTouch(paintBattle); }; });
  }

  /* =====================================================================
     第 6 階段：教材管理、題庫管理、學習紀錄
     ===================================================================== */
  function W6() { if (!cf.base.w) cf.base.w = window.CG && CG.wordBase ? CG.wordBase() : { words: [], stages: [], sent: {}, quiz: { types: [], mix: [], mult: {}, waves: [], counts: [] }, pos: {}, lvName: [] }; return cf.base.w; }
  function cfNorm6(c) { c.words = c.words || {}; c.quiz = c.quiz || {}; return c; }
  function wTouch(repaint) { prune(cf.draft); cfNorm5(cf.draft); cfNorm6(cf.draft); cfTouch(); clearTimeout(wd.t); wd.t = setTimeout(repaint, 50); }
  var wd = { sub: 'list', q: '', lv: '', st: '', flt: '', page: 0, stage: 1, sq: '', sflt: '', spage: 0 };
  var POS_LIST = ['n', 'v', 'adj', 'adv', 'pron', 'prep', 'conj', 'art', 'aux', 'int'];
  function wBaseMap() { var W = W6(); if (!W.map) { W.map = {}; W.words.forEach(function (w) { W.map[w.id] = w; }); } return W.map; }
  function wAdded() { return (cf.draft.words || {}).add || []; }
  function wEff(id) {
    var b = wBaseMap()[id], a;
    if (!b) { a = wAdded().filter(function (x) { return x.id === id; })[0]; if (!a) return null; return Object.assign({ spell: true, s: [['n', '']], stage: -1, added: true }, JSON.parse(JSON.stringify(a)), { ans: a.ans || a.en }); }
    return Object.assign({}, b, ((cf.draft.words || {}).edit || {})[id] || {});
  }
  function wAll() { return W6().words.map(function (w) { return w.id; }).concat(wAdded().map(function (a) { return a.id; })); }
  function stWords(n) { var o = ((cf.draft.words || {}).stages || {})[n]; return o ? o.slice() : (W6().stages.filter(function (s) { return s.stage === +n; })[0] || { words: [] }).words.slice(); }
  function stOf(id) { var r = -1; W6().stages.forEach(function (s) { if (r < 0 && stWords(s.stage).indexOf(id) >= 0) r = s.stage; }); return r; }
  function setStWords(n, L) { var b = (W6().stages.filter(function (s) { return s.stage === +n; })[0] || {}).words; setOv(sec(cf.draft, ['words', 'stages']), String(n), L, b); }
  function sentOf(id) { var o = (cf.draft.words || {}).sent || {}; return id in o ? o[id] : W6().sent[id] || null; }
  function zhOf6(w) { return (w.s || []).map(function (x) { return x[1]; }).join('；'); }
  function posOf6(w) { var P = W6().pos; return (w.s || []).map(function (x) { return String(x[0]).split('/').map(function (p) { return P[p] || p; }).join(''); }).filter(function (p, i, a) { return a.indexOf(p) === i; }).join('／'); }
  function wModded(id) { return !!(((cf.draft.words || {}).edit || {})[id] || (((cf.draft.words || {}).sent || {})[id] !== undefined)); }

  function paintWords() {
    cfNorm6(cf.draft);
    var subs = [['list', '🔤 單字列表'], ['stage', '🗂️ 關卡單字表']], h;
    h = wd.sub === 'stage' ? wStageHtml() : wListHtml();
    tcBody(cfBar() + '<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-sub="' + x[0] + '" class="' + (wd.sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' + h);
    var body = el('tcOv').querySelector('.tc-body');
    cfBind(paintWords);
    body.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { wd.sub = b.dataset.sub; paintWords(); }; });
    if (wd.sub === 'stage') bindWStage(body); else bindWList(body);
  }

  /* 單字列表 */
  function wFiltered() {
    var q = wd.q.toLowerCase();
    return wAll().map(wEff).filter(function (w) {
      if (!w) return false;
      var st = stOf(w.id);
      if (wd.lv && w.lv !== wd.lv) return false;
      if (wd.st && String(st) !== wd.st) return false;
      if (q && (w.en + ' ' + zhOf6(w) + ' ' + w.id).toLowerCase().indexOf(q) < 0) return false;
      if (wd.flt === 'mod' && !wModded(w.id) && !w.added) return false;
      if (wd.flt === 'off' && !w.off) return false;
      if (wd.flt === 'nosent' && sentOf(w.id)) return false;
      if (wd.flt === 'nost' && st > 0) return false;
      return true;
    });
  }
  function wListHtml() {
    var L = wFiltered(), per = 50, pages = Math.max(1, Math.ceil(L.length / per)); if (wd.page >= pages) wd.page = pages - 1;
    var W = W6(), shown = L.slice(wd.page * per, wd.page * per + per);
    return '<section class="tc-sec"><h5>🔤 單字<small>國小 ' + W.words.filter(function (w) { return w.lv === 'elem'; }).length + ' 字、國中 ' + W.words.filter(function (w) { return w.lv === 'junior'; }).length + ' 字' + (wAdded().length ? '、新增 ' + wAdded().length + ' 字' : '') + '；符合條件 ' + L.length + ' 字</small></h5>' +
      '<div class="tc-bar"><input class="gm-mq wq-q" placeholder="🔍 搜尋英文、中文或編號" value="' + esc(wd.q) + '">' +
      '<select class="wq-lv"><option value="">國小＋國中</option><option value="elem"' + (wd.lv === 'elem' ? ' selected' : '') + '>國小</option><option value="junior"' + (wd.lv === 'junior' ? ' selected' : '') + '>國中</option></select>' +
      '<select class="wq-st"><option value="">全部關卡</option>' + W.stages.map(function (s) { return '<option value="' + s.stage + '"' + (wd.st === String(s.stage) ? ' selected' : '') + '>第 ' + s.stage + ' 關</option>'; }).join('') + '<option value="-1"' + (wd.st === '-1' ? ' selected' : '') + '>不在任何關卡</option></select>' +
      '<select class="wq-flt">' + [['', '全部狀態'], ['mod', '改過或新增的'], ['off', '停用的'], ['nosent', '沒有例句的'], ['nost', '不在關卡裡的']].map(function (x) { return '<option value="' + x[0] + '"' + (wd.flt === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
      '<button class="tc-btn wadd">＋ 新增單字</button></div>' +
      '<table class="tc-table gm-words"><thead><tr><th>編號</th><th>英文</th><th>詞性</th><th>中文</th><th>關卡</th><th>拼字題</th><th>例句</th><th>狀態</th><th></th></tr></thead><tbody>' +
      shown.map(function (w) {
        var st = stOf(w.id), se = sentOf(w.id), m = wModded(w.id);
        return '<tr data-w="' + esc(w.id) + '" class="' + (w.off ? 'gm-offrow' : '') + '"><td><code>' + esc(w.id) + '</code></td><td><b>' + esc(w.en) + '</b>' + (w.ans !== w.en ? '<br><small>作答：' + esc(w.ans) + '</small>' : '') + '</td>' +
          '<td>' + esc(posOf6(w)) + '</td><td>' + esc(zhOf6(w)) + '</td><td>' + (st > 0 ? '第 ' + st + ' 關' : '<span class="gm-none">—</span>') + '</td><td>' + (w.spell ? '✅' : '—') + '</td>' +
          '<td class="gm-sent">' + (se ? esc(se[0]) : '<span class="gm-none">沒有</span>') + '</td>' +
          '<td>' + (w.off ? '<b class="gm-bad">停用</b>' : w.added ? '<span class="gm-tag gm-mod">新增</span>' : m ? '<span class="gm-tag gm-mod">已修改</span>' : '') + '</td>' +
          '<td><button class="tc-btn ghost gm-sm" data-ed>編輯</button></td></tr>';
      }).join('') + (shown.length ? '' : '<tr><td colspan="9" class="tc-tip">沒有符合的單字</td></tr>') + '</tbody></table>' +
      (pages > 1 ? '<div class="gm-pager"><button class="tc-btn ghost gm-sm" data-pg="-1"' + (wd.page ? '' : ' disabled') + '>‹ 上一頁</button> 第 ' + (wd.page + 1) + ' / ' + pages + ' 頁 <button class="tc-btn ghost gm-sm" data-pg="1"' + (wd.page < pages - 1 ? '' : ' disabled') + '>下一頁 ›</button></div>' : '') +
      '<p class="tc-tip">停用的單字不會出現在關卡和題目裡，但玩家已經學過的紀錄會保留。新增的單字要放進某一關（在編輯畫面選關卡，或到「關卡單字表」加入）才會出題。</p></section>';
  }
  function bindWList(body) {
    var q = body.querySelector('.wq-q');
    q.addEventListener('input', function () { wd.q = q.value; wd.page = 0; clearTimeout(wd.qt); wd.qt = setTimeout(function () { paintWords(); var n = el('tcOv').querySelector('.wq-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); });
    body.querySelector('.wq-lv').onchange = function (e) { wd.lv = e.target.value; wd.page = 0; paintWords(); };
    body.querySelector('.wq-st').onchange = function (e) { wd.st = e.target.value; wd.page = 0; paintWords(); };
    body.querySelector('.wq-flt').onchange = function (e) { wd.flt = e.target.value; wd.page = 0; paintWords(); };
    body.querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () { wd.page += +b.dataset.pg; paintWords(); }; });
    body.querySelector('.wadd').onclick = function () { editWord(null); };
    body.querySelectorAll('tr[data-w] [data-ed]').forEach(function (b) { b.onclick = function () { editWord(b.closest('tr').dataset.w); }; });
  }
  function meanRow(x) {
    return '<div class="gm-mean"><select data-mp>' + POS_LIST.concat(POS_LIST.indexOf(x[0]) < 0 && x[0] ? [x[0]] : []).map(function (p) { return '<option value="' + p + '"' + (p === x[0] ? ' selected' : '') + '>' + esc(W6().pos[p] || p) + '（' + p + '）</option>'; }).join('') + '</select>' +
      '<input data-mz maxlength="40" value="' + esc(x[1]) + '" placeholder="中文意思，例如：男孩"><button type="button" class="tc-btn ghost gm-sm" data-mx>✕</button></div>';
  }
  function editWord(id) {
    var isNew = !id, W = W6();
    if (isNew) { var mx = 0; wAdded().forEach(function (a) { mx = Math.max(mx, +a.id.slice(1) || 0); }); id = 'c' + (mx + 1); }
    var w = isNew ? { id: id, lv: 'elem', en: '', ans: '', spell: true, s: [['n', '']], added: true } : wEff(id), b = wBaseMap()[id], se = sentOf(id) || ['', ''], st = isNew ? -1 : stOf(id);
    var m = gmModal('<h3>' + (isNew ? '＋ 新增單字' : '編輯單字 <code>' + esc(id) + '</code>') + '</h3>' +
      '<div class="gm-cform">' +
      (w.added ? '<div><label>程度</label><select name="lv"><option value="elem"' + (w.lv === 'elem' ? ' selected' : '') + '>國小</option><option value="junior"' + (w.lv === 'junior' ? ' selected' : '') + '>國中</option></select></div>' : '<div><label>程度</label><input disabled value="' + (w.lv === 'elem' ? '國小' : '國中') + '"></div>') +
      '<div><label>放在第幾關</label><select name="st"><option value="-1">不放進關卡</option>' + W.stages.map(function (s) { return '<option value="' + s.stage + '"' + (s.stage === st ? ' selected' : '') + '>第 ' + s.stage + ' 關（' + (s.lv === 'elem' ? '國小' : '國中') + '，' + stWords(s.stage).length + ' 字）</option>'; }).join('') + '</select></div>' +
      '<div><label>英文（顯示和發音）</label><input name="en" maxlength="40" value="' + esc(w.en) + '" placeholder="' + esc(b ? b.en : 'boy') + '"></div>' +
      '<div><label>作答用拼字（拼字題的答案）</label><input name="ans" maxlength="40" value="' + esc(w.ans) + '" placeholder="' + esc(b ? b.ans : '和英文一樣') + '"></div>' +
      '<div class="gm-full"><label class="tc-chk"><input type="checkbox" name="spell"' + (w.spell ? ' checked' : '') + '> 出拼字題（片語、縮寫、有連字號的字建議不要）</label></div>' +
      '<div class="gm-full"><label>中文詞義（可以有好幾個詞性）</label><div class="gm-means">' + (w.s || []).map(meanRow).join('') + '</div><button type="button" class="tc-btn ghost gm-sm madd">＋ 加一個詞義</button></div>' +
      '<div class="gm-full"><label>例句（用 [ ] 框出這個單字在句子裡的樣子，完成句子題會把它挖空）</label><input name="se0" maxlength="160" value="' + esc(se[0]) + '" placeholder="The [boy] is my brother."></div>' +
      '<div class="gm-full"><label>例句中文</label><input name="se1" maxlength="80" value="' + esc(se[1]) + '" placeholder="那個男孩是我的哥哥。"></div>' +
      '<div class="gm-full gm-sprev"></div>' +
      '<div class="gm-full"><label class="tc-chk"><input type="checkbox" name="off"' + (w.off ? ' checked' : '') + '> 停用這個單字（不會出現在關卡和題目裡）</label></div></div>' +
      '<div class="gm-btns">' + (!isNew && (b ? wModded(id) || stOf(id) !== b.stage : true) ? '<button class="tc-btn ghost danger gm-sm wreset">' + (b ? '↺ 改回原本' : '🗑 刪除這個新增的單字') + '</button> ' : '') + '<button class="tc-btn send">套用到草稿</button></div>', 'gm-wide');
    var f = function (n) { return m.querySelector('[name=' + n + ']'); };
    function prev() {
      var v = f('se0').value, ok = /\[[^\]]+\]/.test(v);
      m.querySelector('.gm-sprev').innerHTML = !v ? '<p class="tc-tip">沒有例句：這個字不會出「完成句子」「句子魔法」和星辰迷宮的題目。</p>' :
        ok ? '<p class="tc-tip">完成句子題會長這樣：<b>' + esc(v.replace(/\[[^\]]+\]/, '_____').replace(/[\[\]]/g, '')) + '</b></p>' : '<p class="gm-warn">⚠️ 例句裡要用 [ ] 框出單字，例如 The [boy] is my brother.</p>';
    }
    prev(); f('se0').addEventListener('input', prev);
    m.querySelector('.madd').onclick = function () { var d = document.createElement('div'); d.innerHTML = meanRow(['n', '']); m.querySelector('.gm-means').appendChild(d.firstChild); };
    m.querySelector('.gm-means').addEventListener('click', function (e) { if (e.target.closest('[data-mx]') && m.querySelectorAll('.gm-mean').length > 1) e.target.closest('.gm-mean').remove(); });
    var rs = m.querySelector('.wreset');
    if (rs) rs.onclick = function () {
      var W2 = cfNorm6(cf.draft).words;
      if (W2.edit) delete W2.edit[id]; if (W2.sent) delete W2.sent[id];
      if (b) moveStage(id, b.stage); else { W2.add = wAdded().filter(function (a) { return a.id !== id; }); moveStage(id, -1); }
      m.remove(); wTouch(paintWords);
    };
    m.querySelector('.send').onclick = function () {
      var en = f('en').value.trim().replace(/[<>]/g, ''), ans = f('ans').value.trim().replace(/[<>]/g, '') || en, s = [].slice.call(m.querySelectorAll('.gm-mean')).map(function (r) { return [r.querySelector('[data-mp]').value, r.querySelector('[data-mz]').value.trim().replace(/[<>]/g, '')]; }).filter(function (x) { return x[1]; });
      var s0 = f('se0').value.trim().replace(/[<>]/g, ''), s1 = f('se1').value.trim().replace(/[<>]/g, '');
      if (!en) return toast('⚠️ 請填英文'); if (!s.length) return toast('⚠️ 至少要有一個中文詞義');
      if (s0 && !/\[[^\]]+\]/.test(s0)) return toast('⚠️ 例句裡要用 [ ] 框出單字');
      if (f('spell').checked && !/^[A-Za-z]+$/.test(ans)) return toast('⚠️ 拼字題的答案只能有英文字母（片語或有符號的字請取消「出拼字題」）');
      var W2 = cfNorm6(cf.draft).words, now = { en: en, ans: ans, spell: f('spell').checked, s: s, off: f('off').checked };
      if (b) {
        var e = {}; ['en', 'ans', 'spell', 's'].forEach(function (k) { if (!same(now[k], b[k])) e[k] = now[k]; }); if (now.off) e.off = true;
        setOv(sec(cf.draft, ['words', 'edit']), id, Object.keys(e).length ? e : undefined, undefined);
      } else {
        var a = Object.assign({ id: id, lv: f('lv') ? f('lv').value : w.lv }, now); if (!a.off) delete a.off;
        W2.add = wAdded().filter(function (x) { return x.id !== id; }).concat([a]);
      }
      var bs = W6().sent[id] || null, ns = s0 ? [s0, s1] : null;
      if (same(ns, bs)) { if (W2.sent) delete W2.sent[id]; } else sec(cf.draft, ['words', 'sent'])[id] = ns;
      moveStage(id, +f('st').value);
      m.remove(); toast(isNew ? '已新增「' + en + '」（記得儲存草稿、確認發布）' : '已更新「' + en + '」'); wTouch(paintWords);
    };
  }
  function moveStage(id, to) {
    W6().stages.forEach(function (s) {
      var L = stWords(s.stage), i = L.indexOf(id);
      if (s.stage === to) { if (i < 0) { L.push(id); setStWords(s.stage, L); } }
      else if (i >= 0) { L.splice(i, 1); setStWords(s.stage, L); }
    });
  }

  /* 關卡單字表 */
  function wStageHtml() {
    var W = W6(), n = wd.stage, s = W.stages.filter(function (x) { return x.stage === n; })[0] || W.stages[0], L = stWords(s.stage), mod = !!((cf.draft.words || {}).stages || {})[s.stage];
    return '<section class="tc-sec"><h5>🗂️ 關卡單字表<small>每一關出題用的單字和順序（建議 20 字，最少 4 字、最多 40 字）</small></h5>' +
      '<div class="tc-bar"><select class="ws-st">' + W.stages.map(function (x) { var md = ((cf.draft.words || {}).stages || {})[x.stage]; return '<option value="' + x.stage + '"' + (x.stage === s.stage ? ' selected' : '') + '>第 ' + x.stage + ' 關（' + (x.lv === 'elem' ? '國小' : '國中') + '，' + stWords(x.stage).length + ' 字）' + (md ? ' ✎' : '') + '</option>'; }).join('') + '</select>' +
      '<input class="gm-mq ws-add" list="wsList" placeholder="＋ 輸入英文或編號，加入這一關"><datalist id="wsList">' + wAll().map(wEff).filter(function (w) { return w && !w.off && L.indexOf(w.id) < 0; }).map(function (w) { return '<option value="' + esc(w.id) + '">' + esc(w.en + ' ' + zhOf6(w)) + '</option>'; }).join('') + '</datalist>' +
      (mod ? '<button class="tc-btn ghost gm-sm wsreset">↺ 這一關改回原本</button>' : '') + '</div>' +
      '<p class="tc-tip">' + esc(s.terms || '') + '・目前 <b' + (L.length < 4 ? ' class="gm-bad"' : '') + '>' + L.length + '</b> 字' + (L.length < 4 ? '（少於 4 字，遊戲會改用原本的單字表）' : '') + '。單字如果同時在別的關卡，也會一起出題。</p>' +
      '<ol class="gm-wslist">' + L.map(function (id, i) {
        var w = wEff(id); if (!w) return '';
        return '<li data-i="' + i + '" class="' + (w.off ? 'gm-offrow' : '') + '"><span class="n">' + (i + 1) + '</span><b>' + esc(w.en) + '</b><span>' + esc(zhOf6(w)) + '</span>' + (w.off ? '<b class="gm-bad">停用</b>' : '') + (sentOf(id) ? '' : '<small class="gm-none">沒有例句</small>') +
          '<span class="gm-wsb"><button class="tc-btn ghost gm-sm" data-mv="-1"' + (i ? '' : ' disabled') + '>↑</button><button class="tc-btn ghost gm-sm" data-mv="1"' + (i < L.length - 1 ? '' : ' disabled') + '>↓</button><button class="tc-btn ghost gm-sm" data-rm>✕</button></span></li>';
      }).join('') + '</ol></section>';
  }
  function bindWStage(body) {
    var n = +body.querySelector('.ws-st').value;
    body.querySelector('.ws-st').onchange = function (e) { wd.stage = +e.target.value; paintWords(); };
    var ad = body.querySelector('.ws-add');
    ad.addEventListener('change', function () {
      var v = ad.value.trim(), id = wEff(v) ? v : (wAll().map(wEff).filter(function (w) { return w && w.en.toLowerCase() === v.toLowerCase(); })[0] || {}).id;
      if (!id) return toast('⚠️ 找不到「' + v + '」，請從清單選擇，或先到「單字列表」新增');
      var L = stWords(n); if (L.indexOf(id) >= 0) return toast('這一關已經有這個字');
      if (L.length >= 40) return toast('⚠️ 一關最多 40 字');
      L.push(id); setStWords(n, L); wTouch(paintWords);
    });
    var rs = body.querySelector('.wsreset'); if (rs) rs.onclick = function () { delete cf.draft.words.stages[n]; wTouch(paintWords); };
    body.querySelectorAll('.gm-wslist li').forEach(function (li) {
      var i = +li.dataset.i;
      li.querySelectorAll('[data-mv]').forEach(function (b) { b.onclick = function () { var L = stWords(n), j = i + +b.dataset.mv, t = L[i]; L[i] = L[j]; L[j] = t; setStWords(n, L); wTouch(paintWords); }; });
      li.querySelector('[data-rm]').onclick = function () { var L = stWords(n); L.splice(i, 1); setStWords(n, L); wTouch(paintWords); };
    });
  }

  /* ----- 題庫管理 ----- */
  var qz = { sub: 'type' };
  function qEff(k) { var q = (cf.draft.quiz || {})[k]; return q !== undefined ? q : W6().quiz[k]; }
  function paintQuiz() {
    cfNorm6(cf.draft);
    var Q = W6().quiz, T = Q.types, mix = qEff('mix'), mult = Object.assign({}, Q.mult, (cf.draft.quiz || {}).mult || {}), waves = qEff('waves'), counts = qEff('counts');
    var subs = [['type', '🧩 題型與出題'], ['sent', '💬 例句題庫']];
    var h = qz.sub === 'sent' ? qSentHtml() :
      '<div class="tc-cols gm-qcols"><section class="tc-sec"><h5>🧩 題型<small>「綜合挑戰」是每關最後的 BOSS 波，從這裡設定的題型輪流出題</small></h5>' +
      '<table class="tc-table gm-qtab"><thead><tr><th>題型</th><th>綜合挑戰出現次數</th><th>答對傷害倍率</th><th>計入熟練度</th></tr></thead><tbody>' +
      T.map(function (t) {
        var n = mix.filter(function (x) { return x === t.k; }).length, mv = mult[t.k] || 1;
        return '<tr><td><b>' + esc(t.name) + '</b> <code>' + t.k + '</code></td><td><input type="number" min="0" max="5" data-mix="' + t.k + '" value="' + n + '" class="w-n' + (n !== Q.mix.filter(function (x) { return x === t.k; }).length ? ' gm-mod' : '') + '"> 次</td>' +
          '<td>×<input type="number" min="0.5" max="5" step="0.1" data-mult="' + t.k + '" value="' + mv + '" class="w-n' + (mv !== (Q.mult[t.k] || 1) ? ' gm-mod' : '') + '"></td><td>' + (t.bit ? '✅' : '<small>只算答對次數</small>') + '</td></tr>';
      }).join('') + '</tbody></table><p class="tc-tip">綜合挑戰目前會出：' + mix.map(function (k) { return esc((T.filter(function (t) { return t.k === k; })[0] || {}).name || k); }).join('、') + '</p>' +
      '<button class="tc-btn ghost gm-sm qreset" data-q="mix,mult">↺ 題型設定改回原本</button></section>' +
      '<section class="tc-sec"><h5>🌊 每一關的波次<small>單字冒險每關 5 波：前 4 波各出 1～3 種題型，第 5 波是 BOSS 綜合挑戰</small></h5>' +
      '<table class="tc-table gm-qwave"><thead><tr><th>波次</th><th>題型</th><th>題數</th></tr></thead><tbody>' +
      [0, 1, 2, 3, 4].map(function (i) {
        return '<tr data-wv="' + i + '"><td><b>第 ' + (i + 1) + ' 波</b>' + (i === 4 ? '<br><small>BOSS</small>' : '') + '</td><td>' + (i === 4 ? '<small>綜合挑戰（左邊設定的題型）</small>' : T.map(function (t) { return '<label class="tc-chk gm-qt"><input type="checkbox" data-t="' + t.k + '"' + (waves[i].indexOf(t.k) >= 0 ? ' checked' : '') + '>' + esc(t.name) + '</label>'; }).join('')) + '</td>' +
          '<td><input type="number" min="2" max="20" data-cnt="' + i + '" value="' + counts[i] + '" class="w-n' + (counts[i] !== Q.counts[i] ? ' gm-mod' : '') + '"></td></tr>';
      }).join('') + '</tbody></table><p class="tc-tip">題數越多，怪物血量也會跟著變多（血量依題數計算）。星域、試煉塔用的是固定的 3 波，不受這裡影響。</p>' +
      '<button class="tc-btn ghost gm-sm qreset" data-q="waves,counts">↺ 波次設定改回原本</button></section></div>';
    tcBody(cfBar() + '<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-sub="' + x[0] + '" class="' + (qz.sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' + h);
    var body = el('tcOv').querySelector('.tc-body');
    cfBind(paintQuiz);
    body.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { qz.sub = b.dataset.sub; paintQuiz(); }; });
    if (qz.sub === 'sent') return bindQSent(body);
    var Qd = function () { return sec(cf.draft, ['quiz']); };
    body.querySelectorAll('[data-mix]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var n = parseInt(inp.value, 10); if (!(n >= 0 && n <= 5)) { toast('⚠️ 請輸入 0～5'); return paintQuiz(); }
        var cur = qEff('mix').filter(function (x) { return x !== inp.dataset.mix; }); for (var i = 0; i < n; i++) cur.push(inp.dataset.mix);
        var order = T.map(function (t) { return t.k; }); cur.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
        if (!cur.length) { toast('⚠️ 綜合挑戰至少要有一種題型'); return paintQuiz(); }
        var b0 = Q.mix.slice().sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
        setOv(Qd(), 'mix', same(cur, b0) ? undefined : cur, undefined); wTouch(paintQuiz);
      });
    });
    body.querySelectorAll('[data-mult]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var v = Math.round(parseFloat(inp.value) * 100) / 100; if (!(v >= .5 && v <= 5)) { toast('⚠️ 請輸入 0.5～5'); return paintQuiz(); }
        setOv(sec(cf.draft, ['quiz', 'mult']), inp.dataset.mult, v, Q.mult[inp.dataset.mult] || 1); wTouch(paintQuiz);
      });
    });
    body.querySelectorAll('tr[data-wv]').forEach(function (tr) {
      var i = +tr.dataset.wv;
      tr.querySelectorAll('[data-t]').forEach(function (c) {
        c.addEventListener('change', function () {
          var sel = [].slice.call(tr.querySelectorAll('[data-t]:checked')).map(function (x) { return x.dataset.t; });
          if (!sel.length || sel.length > 3) { toast('⚠️ 每一波要選 1～3 種題型'); return paintQuiz(); }
          var wv = JSON.parse(JSON.stringify(qEff('waves'))); wv[i] = sel; setOv(Qd(), 'waves', wv, Q.waves); wTouch(paintQuiz);
        });
      });
    });
    body.querySelectorAll('[data-cnt]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var n = parseInt(inp.value, 10); if (!(n >= 2 && n <= 20)) { toast('⚠️ 請輸入 2～20'); return paintQuiz(); }
        var c = qEff('counts').slice(); c[+inp.dataset.cnt] = n; setOv(Qd(), 'counts', c, Q.counts); wTouch(paintQuiz);
      });
    });
    body.querySelectorAll('.qreset').forEach(function (b) { b.onclick = function () { b.dataset.q.split(',').forEach(function (k) { delete cf.draft.quiz[k]; }); wTouch(paintQuiz); }; });
  }
  function qSentHtml() {
    var q = wd.sq.toLowerCase(), L = wAll().map(wEff).filter(function (w) {
      if (!w || w.off) return false; var se = sentOf(w.id);
      if (wd.sflt === 'none' && se) return false; if (wd.sflt === 'mod' && ((cf.draft.words || {}).sent || {})[w.id] === undefined) return false;
      return !q || (w.en + ' ' + (se ? se.join(' ') : '')).toLowerCase().indexOf(q) >= 0;
    }), per = 40, pages = Math.max(1, Math.ceil(L.length / per)); if (wd.spage >= pages) wd.spage = pages - 1;
    var total = wAll().map(wEff).filter(function (w) { return w && !w.off; }), has = total.filter(function (w) { return sentOf(w.id); }).length;
    return '<section class="tc-sec"><h5>💬 例句題庫<small>「完成句子」「句子魔法」和星辰迷宮會用這些例句；' + has + ' / ' + total.length + ' 個單字有例句</small></h5>' +
      '<div class="tc-bar"><input class="gm-mq qs-q" placeholder="🔍 搜尋單字或例句" value="' + esc(wd.sq) + '"><select class="qs-f">' + [['', '全部'], ['none', '沒有例句的'], ['mod', '改過的']].map(function (x) { return '<option value="' + x[0] + '"' + (wd.sflt === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
      '<p class="tc-tip">用 [ ] 框出單字在句子裡的樣子，例如 The [boy] is my brother.；清空英文例句再按 Enter 就是刪除這句。</p>' +
      '<table class="tc-table gm-sents"><thead><tr><th>單字</th><th>英文例句</th><th>中文</th><th></th></tr></thead><tbody>' +
      L.slice(wd.spage * per, wd.spage * per + per).map(function (w) {
        var se = sentOf(w.id) || ['', ''], md = ((cf.draft.words || {}).sent || {})[w.id] !== undefined;
        return '<tr data-w="' + esc(w.id) + '"><td><b>' + esc(w.en) + '</b><br><small>' + esc(zhOf6(w)) + '</small></td><td><input data-s="0" maxlength="160" value="' + esc(se[0]) + '"' + (md ? ' class="gm-mod"' : '') + '></td><td><input data-s="1" maxlength="80" value="' + esc(se[1]) + '"' + (md ? ' class="gm-mod"' : '') + '></td><td>' + (md ? '<button class="tc-btn ghost gm-sm" data-rs>↺</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>' +
      (pages > 1 ? '<div class="gm-pager"><button class="tc-btn ghost gm-sm" data-pg="-1"' + (wd.spage ? '' : ' disabled') + '>‹ 上一頁</button> 第 ' + (wd.spage + 1) + ' / ' + pages + ' 頁 <button class="tc-btn ghost gm-sm" data-pg="1"' + (wd.spage < pages - 1 ? '' : ' disabled') + '>下一頁 ›</button></div>' : '') + '</section>';
  }
  function bindQSent(body) {
    var q = body.querySelector('.qs-q');
    q.addEventListener('input', function () { wd.sq = q.value; wd.spage = 0; clearTimeout(wd.qt); wd.qt = setTimeout(function () { paintQuiz(); var n = el('tcOv').querySelector('.qs-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); });
    body.querySelector('.qs-f').onchange = function (e) { wd.sflt = e.target.value; wd.spage = 0; paintQuiz(); };
    body.querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () { wd.spage += +b.dataset.pg; paintQuiz(); }; });
    body.querySelectorAll('tr[data-w]').forEach(function (tr) {
      var id = tr.dataset.w;
      tr.querySelectorAll('[data-s]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var s0 = tr.querySelector('[data-s="0"]').value.trim().replace(/[<>]/g, ''), s1 = tr.querySelector('[data-s="1"]').value.trim().replace(/[<>]/g, '');
          if (s0 && !/\[[^\]]+\]/.test(s0)) { toast('⚠️ 例句裡要用 [ ] 框出單字'); return; }
          var ns = s0 ? [s0, s1] : null, bs = W6().sent[id] || null;
          if (same(ns, bs)) { if (cf.draft.words.sent) delete cf.draft.words.sent[id]; } else sec(cf.draft, ['words', 'sent'])[id] = ns;
          wTouch(paintQuiz);
        });
      });
      var rs = tr.querySelector('[data-rs]'); if (rs) rs.onclick = function () { delete cf.draft.words.sent[id]; wTouch(paintQuiz); };
    });
  }

  /* ----- 學習紀錄 ----- */
  var lr = { list: null, sort: 'name', q: '' };
  function ymdT(s) { var p = String(s || '').split('-'); return p.length === 3 ? new Date(+p[0], p[1] - 1, +p[2]).getTime() : 0; }
  function learnSum(p) {
    var lv = [0, 0, 0, 0, 0, 0], ok = 0, bad = 0, last = 0, weak = [];
    Object.keys(p.words || {}).forEach(function (id) {
      var r = p.words[id] || {}, l = window.CG && CG.wqLevel ? CG.wqLevel(r, id) : 0;
      lv[l]++; ok += r.ok || 0; bad += r.bad || 0;
      (r.d || []).forEach(function (d) { last = Math.max(last, ymdT(d)); }); if (r.w) last = Math.max(last, r.w);
      if (r.bad) weak.push({ id: id, bad: r.bad, ok: r.ok || 0, lv: l });
    });
    weak.sort(function (a, b) { return b.bad - a.bad || a.ok - b.ok; });
    var st = ((p.wq || {}).stars || []);
    return { lv: lv, learned: lv[1] + lv[2] + lv[3] + lv[4] + lv[5], master: lv[5], ok: ok, bad: bad, acc: ok + bad ? ok / (ok + bad) : null, last: last, weak: weak,
      stars: st.reduce(function (a, n) { return a + (n || 0); }, 0), cleared: st.filter(function (n) { return n > 0; }).length, st: st };
  }
  function wLabel(id) { var w = wEff(id) || (window.CG && CG.wordInfo ? CG.wordInfo(id) : null); return w ? { en: w.en, zh: w.s ? zhOf6(w) : w.zh } : { en: id, zh: '' }; }
  function dstr(t) { if (!t) return '—'; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function paintLearn() {
    if (!lr.list) {
      tcBody('<p class="tc-wait">讀取學習紀錄中…（玩家多時要等一下）</p>');
      return call('adminLearn').then(function (j) { lr.list = (j.players || []).map(function (p) { p.sum = learnSum(p); return p; }); paintLearn(); })
        .catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
    }
    var q = lr.q.toLowerCase(), L = lr.list.filter(function (p) { return !q || (p.name + ' ' + (p.charName || '')).toLowerCase().indexOf(q) >= 0; });
    var key = { name: function (p) { return p.name; }, learned: function (p) { return -p.sum.learned; }, master: function (p) { return -p.sum.master; }, acc: function (p) { return -(p.sum.acc || 0); }, stars: function (p) { return -p.sum.stars; }, last: function (p) { return -p.sum.last; } }[lr.sort];
    L.sort(function (a, b) { var x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
    var all = {}, active = 0, wk = Date.now() - 7 * 864e5, total = W6().words.length + wAdded().length;
    lr.list.forEach(function (p) { if (p.sum.last >= wk) active++; p.sum.weak.forEach(function (x) { var a = all[x.id] = all[x.id] || { id: x.id, bad: 0, n: 0 }; a.bad += x.bad; a.n++; }); });
    var top = Object.keys(all).map(function (k) { return all[k]; }).sort(function (a, b) { return b.n - a.n || b.bad - a.bad; }).slice(0, 20);
    var avg = function (f) { return lr.list.length ? Math.round(lr.list.reduce(function (a, p) { return a + f(p); }, 0) / lr.list.length) : 0; };
    var th = function (k, t) { return '<th><button type="button" class="gm-sort' + (lr.sort === k ? ' on' : '') + '" data-sort="' + k + '">' + t + (lr.sort === k ? ' ▾' : '') + '</button></th>'; };
    tcBody('<div class="gm-kpis">' + kpi('👥', '玩家', lr.list.length) + kpi('🔥', '最近 7 天有練習', active) + kpi('📖', '平均學過的單字', avg(function (p) { return p.sum.learned; })) + kpi('🌟', '平均完全掌握', avg(function (p) { return p.sum.master; })) + '</div>' +
      '<div class="tc-cols gm-lcols"><section class="tc-sec"><h5>📈 每位玩家<small>點「詳細」看單字熟練度和最常錯的字</small></h5>' +
      '<div class="tc-bar"><input class="gm-mq lr-q" placeholder="🔍 搜尋玩家" value="' + esc(lr.q) + '"><button class="tc-btn ghost gm-sm lr-re">↻ 重新讀取</button><button class="tc-btn ghost gm-sm lr-csv">⬇ 匯出 CSV</button></div>' +
      '<table class="tc-table gm-learn"><thead><tr>' + th('name', '玩家') + th('learned', '學過的單字') + th('master', '完全掌握') + th('acc', '答對率') + th('stars', '單字冒險星數') + th('last', '最後練習') + '<th></th></tr></thead><tbody>' +
      L.map(function (p) {
        var s = p.sum, pc2 = s.learned ? s.master / total * 100 : 0;
        return '<tr data-p="' + esc(p.name) + '"><td><b>' + esc(p.name) + '</b>' + (p.charName ? '<br><small>' + esc(p.charName) + '</small>' : '') + '</td><td>' + s.learned + ' <small>/ ' + total + '</small><div class="gm-lbar"><i style="width:' + Math.min(100, s.learned / total * 100) + '%"></i><i class="m" style="width:' + Math.min(100, pc2) + '%"></i></div></td>' +
          '<td>' + s.master + '</td><td>' + (s.acc == null ? '—' : Math.round(s.acc * 100) + '%') + '</td><td>★ ' + s.stars + ' <small>（' + s.cleared + ' 關）</small></td><td>' + dstr(s.last) + '</td><td><button class="tc-btn ghost gm-sm" data-det>詳細</button></td></tr>';
      }).join('') + (L.length ? '' : '<tr><td colspan="7" class="tc-tip">還沒有玩家的學習紀錄</td></tr>') + '</tbody></table></section>' +
      '<section class="tc-sec"><h5>😵 全班最常答錯的單字<small>依「答錯過的人數」排序</small></h5>' +
      (top.length ? '<table class="tc-table"><thead><tr><th>單字</th><th>中文</th><th>答錯的人</th><th>答錯次數</th></tr></thead><tbody>' + top.map(function (x) { var w = wLabel(x.id); return '<tr><td><b>' + esc(w.en) + '</b></td><td>' + esc(w.zh) + '</td><td>' + x.n + ' 人</td><td>' + x.bad + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="tc-tip">還沒有答錯的紀錄</p>') +
      '<p class="tc-tip">可以把這些字加強放進教材，或寄信請學生複習。</p></section></div>');
    var body = el('tcOv').querySelector('.tc-body');
    var lq = body.querySelector('.lr-q'); lq.addEventListener('input', function () { lr.q = lq.value; clearTimeout(lr.t); lr.t = setTimeout(function () { paintLearn(); var n = el('tcOv').querySelector('.lr-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); });
    body.querySelector('.lr-re').onclick = function () { lr.list = null; paintLearn(); };
    body.querySelector('.lr-csv').onclick = function () {
      var rows = [['玩家', '角色', '學過的單字', '初次認識', '基礎記憶', '聽力熟悉', '拼字熟悉', '完全掌握', '答對', '答錯', '答對率', '單字冒險星數', '通過關數', '最後練習']].concat(lr.list.map(function (p) {
        var s = p.sum, d = s.last ? new Date(s.last) : null;
        return [p.name, p.charName || '', s.learned, s.lv[1], s.lv[2], s.lv[3], s.lv[4], s.lv[5], s.ok, s.bad, s.acc == null ? '' : Math.round(s.acc * 100) + '%', s.stars, s.cleared, d ? d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() : ''];
      }));
      csvDown('學習紀錄', rows);
    };
    body.querySelectorAll('[data-sort]').forEach(function (b) { b.onclick = function () { lr.sort = b.dataset.sort; paintLearn(); }; });
    body.querySelectorAll('tr[data-p] [data-det]').forEach(function (b) { b.onclick = function () { learnDetail(b.closest('tr').dataset.p); }; });
  }
  /* ----- 班級學習管理（我的學習第五階段）：班級總覽、班級任務、學生紀錄、評語、分班、教師班級 -----
     教師只看得到自己負責班級的學生（雲端驗證）；超級GM 看全部，並設定每位教師負責哪些班級 */
  var cr = { j: null, err: '', sub: 'over', cls: '', q: '', edit: null, aid: '', det: '', dj: null, pick: {}, wsel: {}, wq: '', wsrc: 'term' };
  var CR_KIND = { quiz: '📝 單字測驗', learn: '📖 單字練習', pron: '🎤 發音練習', read: '📚 閱讀探索' };
  function crIds(a) { return a.kind === 'read' ? a.ids.length + ' 篇閱讀' : a.ids.length + ' 個單字'; }
  function paintRead() { // 學習 → 閱讀管理（reading-admin.js）
    if (!window.ZReadAdmin) return tcBody('<p class="tc-err">⚠️ 讀不到閱讀管理（reading-admin.js），請重新整理頁面</p>');
    ZReadAdmin.paint(null, { call: call, toast: toast, esc: esc, kpi: kpi, csvDown: csvDown, tstr: tstr, isT: isT, can: can,
      body: function () { return el('tcOv').querySelector('.tc-body'); },
      dirty: function (v) { if (v === undefined) return tc.dirty; tc.dirty = !!v; },
      assign: function (ids, title) { tc.dirty = false; crNew({ title: title, kind: 'read', ids: ids, src: '閱讀探索', to: { cls: cr.cls ? [cr.cls] : [], users: [] } }, true); tc.tab = 'cls'; tcPaint(); } });
  }
  function crReadPick(a) { // 閱讀任務：選篇章（內建教材＋GM／教師上架的文章）
    if (!cr.rl) { if (!cr.rlw && window.ZReadAdmin) { cr.rlw = 1; ZReadAdmin.pickList(function (l) { cr.rl = l; cr.rlw = 0; if (tc.tab === 'cls' && cr.edit) paintCls(); }); } return '<h6>① 閱讀篇章</h6><p class="tc-wait">讀取閱讀篇章中…</p>'; }
    var q = (cr.rq || '').toLowerCase(), LVN = { 1: '初階', 2: '基礎', 3: '中階', 4: '進階', 5: '大師' }, by = {};
    cr.rl.forEach(function (x) { by[x.id] = x; });
    var L = cr.rl.filter(function (x) { return a.ids.indexOf(x.id) < 0 && (!q || (x.zt + ' ' + x.t + ' ' + x.src).toLowerCase().indexOf(q) >= 0); }).slice(0, q ? 30 : 12);
    return '<h6>① 閱讀篇章 <small>已選 ' + a.ids.length + ' 篇（最多 20 篇）；學生要在派任務之後把每一篇讀完（完成閱讀挑戰）</small></h6>' +
      '<div class="tc-bar"><input class="gm-mq" data-crrq placeholder="🔍 用標題找篇章（內建 Unit、老師的文章）" value="' + esc(cr.rq || '') + '"><span class="tc-tip">新增或修改文章：學習 → 📚 閱讀管理</span></div>' +
      '<div class="cr-chips add">' + L.map(function (x) { return '<button type="button" data-cradr="' + esc(x.id) + '">＋ ' + esc(x.zt) + ' <small>' + esc(LVN[x.lv] || '') + '・' + esc(x.src) + '</small></button>'; }).join('') + (L.length ? '' : '<span class="tc-tip">沒有其他符合的篇章</span>') + '</div>' +
      '<div class="cr-chips">' + a.ids.map(function (id) { var x = by[id]; return '<button type="button" data-crrmw="' + esc(id) + '" title="移除">📖 ' + esc(x ? x.zt : id + '（已下架）') + (x ? ' <small>' + esc(x.src) + '</small>' : '') + ' ✕</button>'; }).join('') + (a.ids.length ? '' : '<span class="tc-tip">還沒有選篇章</span>') + '</div>';
  }
  var CR_ST = { todo: ['未開始', ''], doing: ['進行中', 'b'], fix: ['待訂正', 'w'], wait: ['等老師確認', 'w'], done: ['已完成', 'g'], late: ['已過期', 'r'] };
  var CR_TERMS = ['三上', '三下', '四上', '四下', '五上', '五下', '六上', '六下', '七上', '七下', '八上', '八下', '九上'];
  function crWords() { return (window.WORDBANK || []).filter(function (w) { return !w.off; }); } // 遊戲載入時已經套用 GM 發布的教材修改
  function crW(id) { var w = (window.WORDBANK || []).filter(function (x) { return x.id === id; })[0]; return w ? { en: w.en, zh: zhOf6(w) } : { en: id, zh: '' }; }
  function crLoad() { return call('adminClass', {}).then(function (j) { cr.j = j; cr.err = ''; if (cr.cls && j.my.classes.indexOf(cr.cls) < 0) cr.cls = ''; }).catch(function (e) { cr.err = e.message; }); }
  function crStu() { return cr.j.students.filter(function (s) { return !cr.cls || s.cls === cr.cls; }); }
  function crFor(a, s) { return a.to.users.indexOf(s.name) >= 0 || (!!s.cls && a.to.cls.indexOf(s.cls) >= 0); }
  function crRes(id, name) { return cr.j.res.filter(function (r) { return r.id === id && r.name === name; })[0] || null; }
  function crSt(a, r) { var s = r && r.st ? r.st : 'todo'; return s !== 'done' && s !== 'wait' && a.due && cr.j.day > a.due ? 'late' : s; }
  function crTag(s) { var x = CR_ST[s] || CR_ST.todo; return '<span class="cr-st ' + x[1] + '">' + x[0] + '</span>'; }
  function crSum(s) { // 一位學生的任務進度、首答率、狀態
    var my = cr.j.asgs.filter(function (a) { return crFor(a, s); }), done = 0, late = 0, fs = [], wait = 0, started = 0;
    my.forEach(function (a) { var r = crRes(a.id, s.name), st = crSt(a, r); if (st === 'done') done++; if (st === 'late') late++; if (st === 'wait') wait++; if (st !== 'todo' && st !== 'late') started++; if (r && r.first !== null && r.first !== undefined && r.first !== '') fs.push(+r.first); });
    var first = fs.length ? Math.round(fs.reduce(function (x, y) { return x + y; }, 0) / fs.length) : null, ex = cr.j.extra[s.name] || {};
    var lab = !my.length ? ['沒有任務', ''] : done === my.length ? ['已完成', 'g'] : late ? ['需要加強', 'r'] : first !== null && first < 70 ? ['需要加強', 'r'] : !started && !done ? ['未開始', ''] : ['進度正常', 'b'];
    return { n: my.length, done: done, late: late, wait: wait, first: first, lab: lab, crs: ex.crs, study: ex.study };
  }
  function crUnitName(id) {
    var m;
    if ((m = /^b(\d+)-(\d+)$/.exec(id))) return '基礎級 ' + m[1] + '・第 ' + m[2] + ' 單元';
    if ((m = /^g(\d+)-(\d+)$/.exec(id))) return '成長級 ' + m[1] + '・第 ' + m[2] + ' 單元';
    if ((m = /^a-(\d+)$/.exec(id))) return '進階級・第 ' + m[1] + ' 單元';
    if ((m = /^s-(.+)-(\d+)$/.exec(id))) return m[1] + '・Lesson ' + m[2];
    if ((m = /^f-(\d+)$/.exec(id))) return '單字冒險・第 ' + m[1] + ' 關';
    return id;
  }
  function paintCls() {
    if (!cr.j) {
      tcBody(cr.err ? '<p class="tc-err">⚠️ ' + esc(cr.err) + '</p><p><button class="tc-btn ghost gm-sm" data-crre>↻ 重新讀取</button></p>' : '<p class="tc-wait">讀取班級資料中…</p>');
      if (cr.err) { el('tcOv').querySelector('[data-crre]').onclick = function () { cr.err = ''; paintCls(); }; return; }
      crLoad().then(function () { if (tc.tab === 'cls') paintCls(); }); return;
    }
    var my = cr.j.my, subs = [['over', '📊 班級總覽'], ['asg', '📝 班級任務'], ['stu', '🧑‍🎓 學生分班']].concat(my.staff ? [['tcls', '🔐 教師班級']] : []);
    var h = cr.det ? crDetHtml() : cr.sub === 'asg' ? (cr.edit ? crEditHtml() : cr.aid ? crAsgResHtml() : crAsgListHtml()) : cr.sub === 'stu' ? crStuHtml() : cr.sub === 'tcls' ? crTclsHtml() : crOverHtml();
    var noCls = !my.all && !my.classes.length;
    tcBody('<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-crsub="' + x[0] + '" class="' + (cr.sub === x[0] && !cr.det ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
      '<label class="cr-clsel">班級 <select class="gm-mw" data-crcls><option value="">' + (my.all ? '全部班級' : '我負責的全部班級') + '</option>' + my.classes.map(function (c) { return '<option' + (cr.cls === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<button type="button" class="tc-btn ghost gm-sm" data-crre style="margin-left:auto">↻ 重新整理</button></div>' +
      (noCls ? '<p class="tc-err">你還沒有負責的班級。請超級GM 到「班級學習管理 → 🔐 教師班級」設定你負責哪些班級，設定後才看得到學生。</p>' : '') +
      h);
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelectorAll('[data-crsub]').forEach(function (b) { b.onclick = function () { cr.sub = b.dataset.crsub; cr.det = ''; cr.edit = null; cr.aid = ''; paintCls(); }; });
    body.querySelector('[data-crcls]').onchange = function () { cr.cls = this.value; paintCls(); };
    body.querySelector('[data-crre]').onclick = function () { cr.j = null; cr.dj = null; paintCls(); };
    body.querySelectorAll('[data-crdet]').forEach(function (b) { b.onclick = function () { cr.det = b.dataset.crdet; cr.dj = null; paintCls(); }; });
    if (cr.det) return crDetBind(body);
    if (cr.sub === 'over') crOverBind(body);
    else if (cr.sub === 'asg') { if (cr.edit) crEditBind(body); else if (cr.aid) crAsgResBind(body); else crAsgListBind(body); }
    else if (cr.sub === 'stu') crStuBind(body);
    else if (cr.sub === 'tcls') crTclsBind(body);
  }
  /* 班級總覽 */
  function crOverRows() {
    var q = cr.q.toLowerCase();
    return crStu().filter(function (s) { return !q || (s.name + ' ' + s.cn + ' ' + s.cls).toLowerCase().indexOf(q) >= 0; }).map(function (s) { return { s: s, x: crSum(s) }; });
  }
  function crOverHtml() {
    var R = crOverRows(), st = crStu(), act = 0, pct = [], wait = 0, bad = {};
    st.forEach(function (s) { var x = crSum(s); if (x.study && x.study.sec > 0) act++; if (x.n) pct.push(x.done / x.n); wait += x.wait; });
    var names = {}; st.forEach(function (s) { names[s.name] = 1; });
    cr.j.res.forEach(function (r) { if (!names[r.name]) return; (r.wrong || []).forEach(function (id) { var b = bad[id] = bad[id] || { id: id, n: 0 }; b.n++; }); });
    var top = Object.keys(bad).map(function (k) { return bad[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 15);
    return '<div class="gm-kpis">' + kpi('🧑‍🎓', '學生', st.length) + kpi('🔥', '最近 7 天有學習', act) + kpi('📋', '平均任務完成率', pct.length ? Math.round(pct.reduce(function (a, b) { return a + b; }, 0) / pct.length * 100) + '%' : '—') + kpi('⏳', '等老師確認', wait) + '</div>' +
      '<div class="cr-cols"><section class="tc-sec"><h5>🏫 班級學習管理中心<small>點學生名字看所有學習成果、寫評語</small></h5>' +
      '<div class="tc-bar"><input class="gm-mq" data-crq placeholder="🔍 搜尋學生、班級" value="' + esc(cr.q) + '"><button class="tc-btn ghost gm-sm" data-crcsv>⬇ 匯出 CSV</button></div>' +
      '<table class="tc-table cr-tbl"><thead><tr><th>學生</th><th>班級</th><th>任務進度</th><th>首答率</th><th>課程通過</th><th>7 天學習</th><th>狀態</th></tr></thead><tbody>' +
      R.map(function (o) {
        var s = o.s, x = o.x, p = x.n ? Math.round(x.done / x.n * 100) : 0;
        return '<tr><td><button type="button" class="cr-nm" data-crdet="' + esc(s.name) + '">' + esc(s.cn || s.name) + '</button>' + (s.cn ? '<br><small>' + esc(s.name) + '</small>' : '') + '</td><td>' + esc(s.cls || '（未分班）') + '</td>' +
          '<td>' + (x.n ? x.done + ' / ' + x.n + '<div class="gm-lbar"><i style="width:' + p + '%"></i></div>' : '<small>—</small>') + (x.wait ? '<br><small class="cr-w">' + x.wait + ' 個等確認</small>' : '') + '</td>' +
          '<td>' + (x.first === null ? '—' : x.first + '%') + '</td><td>' + (x.crs ? x.crs.pass + ' <small>/ ' + x.crs.units + ' 單元</small>' : '—') + '</td><td>' + (x.study ? Math.round(x.study.sec / 60) + ' 分' : '—') + '</td><td><span class="cr-st ' + x.lab[1] + '">' + x.lab[0] + '</span></td></tr>';
      }).join('') + (R.length ? '' : '<tr><td colspan="7" class="tc-tip">' + (cr.j.students.length ? '找不到符合的學生' : '還沒有學生。請先到「🧑‍🎓 學生分班」把學生分到班級') + '</td></tr>') + '</tbody></table>' +
      '<p class="tc-tip">首答率＝每個任務第一次作答的平均分數。狀態：有任務過期沒完成，或首答率低於 70% 顯示「需要加強」。</p></section>' +
      '<section class="tc-sec"><h5>😵 全班常見錯題<small>班級任務測驗答錯的學生人數</small></h5>' +
      (top.length ? '<table class="tc-table"><thead><tr><th>單字</th><th>中文</th><th>答錯的人</th></tr></thead><tbody>' + top.map(function (t) { var w = crW(t.id); return '<tr><td><b>' + esc(w.en) + '</b></td><td>' + esc(w.zh) + '</td><td>' + t.n + ' 人</td></tr>'; }).join('') + '</tbody></table>' +
        '<p><button type="button" class="tc-btn gm-sm" data-crtop>🔁 把這些字派成全班訂正任務</button></p>' : '<p class="tc-tip">還沒有任務測驗的錯題</p>') + '</section></div>';
  }
  function crOverBind(body) {
    var q = body.querySelector('[data-crq]'); q.oninput = function () { cr.q = q.value; clearTimeout(cr.t); cr.t = setTimeout(function () { paintCls(); var n = el('tcOv').querySelector('[data-crq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    body.querySelector('[data-crcsv]').onclick = function () {
      csvDown('班級學習' + (cr.cls ? '_' + cr.cls : ''), [['帳號', '角色', '班級', '任務完成', '任務總數', '等老師確認', '過期未完成', '首答率', '課程通過單元', '課程作答單元', '最近7天學習分鐘', '狀態']].concat(crOverRows().map(function (o) {
        var x = o.x; return [o.s.name, o.s.cn, o.s.cls, x.done, x.n, x.wait, x.late, x.first === null ? '' : x.first + '%', x.crs ? x.crs.pass : 0, x.crs ? x.crs.units : 0, x.study ? Math.round(x.study.sec / 60) : 0, x.lab[0]];
      })));
    };
    var tp = body.querySelector('[data-crtop]'); if (tp) tp.onclick = function () {
      var names = {}; crStu().forEach(function (s) { names[s.name] = 1; }); var bad = {};
      cr.j.res.forEach(function (r) { if (names[r.name]) (r.wrong || []).forEach(function (id) { bad[id] = (bad[id] || 0) + 1; }); });
      var ids = Object.keys(bad).sort(function (a, b) { return bad[b] - bad[a]; }).slice(0, 20);
      crNew({ title: '全班錯題訂正' + (cr.cls ? '（' + cr.cls + '）' : ''), kind: 'quiz', ids: ids, src: '全班常見錯題', fix: true, to: { cls: cr.cls ? [cr.cls] : cr.j.my.classes.slice(0, 1), users: [] } });
    };
  }
  /* 班級任務列表 */
  function crAsgs() { return cr.j.asgs.filter(function (a) { return !cr.cls || a.to.cls.indexOf(cr.cls) >= 0 || a.to.users.some(function (n) { return cr.j.students.some(function (s) { return s.name === n && s.cls === cr.cls; }); }); }).sort(function (a, b) { return b.at - a.at; }); }
  function crTargets(a) { return cr.j.students.filter(function (s) { return crFor(a, s); }); }
  function crAsgListHtml() {
    var L = crAsgs();
    return '<section class="tc-sec"><h5>📝 班級任務<small>老師指定的作業會自動出現在學生的「我的學習 → 班級任務」</small></h5><div class="tc-bar"><button class="tc-btn" data-cradd>＋ 新增任務</button><span class="tc-tip">測驗任務：學生通過後由雲端改分並自動發獎勵；練習／發音任務：學生做完後要老師確認才發獎勵</span></div>' +
      '<table class="tc-table cr-tbl"><thead><tr><th>任務</th><th>種類</th><th>對象</th><th>繳交期限</th><th>完成</th><th>獎勵</th><th></th></tr></thead><tbody>' +
      L.map(function (a) {
        var T = crTargets(a), d = 0, w = 0; T.forEach(function (s) { var st = crSt(a, crRes(a.id, s.name)); if (st === 'done') d++; if (st === 'wait') w++; });
        return '<tr><td><b>' + esc(a.title) + '</b><br><small>' + crIds(a) + (a.src ? '・' + esc(a.src) : '') + (a.kind === 'quiz' ? '・' + a.n + ' 題・' + a.pass + ' 分通過' + (a.tries ? '・限考 ' + a.tries + ' 次' : '') + (a.fix ? '・要訂正' : '') : '') + '</small></td><td>' + CR_KIND[a.kind] + '</td>' +
          '<td><small>' + esc(a.to.cls.join('、')) + (a.to.cls.length && a.to.users.length ? '、' : '') + (a.to.users.length ? a.to.users.length + ' 位學生' : '') + '</small></td><td>' + (a.due ? esc(a.due.slice(5).replace('-', '/')) + (cr.j.day > a.due ? ' <small class="cr-r">已截止</small>' : '') : '不限') + '</td>' +
          '<td>' + d + ' / ' + T.length + '<div class="gm-lbar"><i style="width:' + (T.length ? Math.round(d / T.length * 100) : 0) + '%"></i></div>' + (w ? '<small class="cr-w">' + w + ' 位等確認</small>' : '') + '</td>' +
          '<td><small>' + (a.rw[0] ? '🪙' + a.rw[0] : '') + (a.rw[1] ? ' 💎' + a.rw[1] : '') + (a.rw[0] || a.rw[1] ? '' : '—') + '</small></td>' +
          '<td class="cr-acts"><button class="tc-btn ghost gm-sm" data-crres="' + a.id + '">成績</button>' + (a.mine ? '<button class="tc-btn ghost gm-sm" data-credit="' + a.id + '">編輯</button><button class="tc-btn ghost gm-sm" data-crdel="' + a.id + '">刪除</button>' : '<small>（' + esc(a.by) + ' 建立）</small>') + '</td></tr>';
      }).join('') + (L.length ? '' : '<tr><td colspan="7" class="tc-tip">還沒有班級任務，按「＋ 新增任務」指定第一個作業</td></tr>') + '</tbody></table></section>';
  }
  function crAsgListBind(body) {
    body.querySelector('[data-cradd]').onclick = function () { crNew({ to: { cls: cr.cls ? [cr.cls] : [], users: [] } }); };
    body.querySelectorAll('[data-crres]').forEach(function (b) { b.onclick = function () { cr.aid = b.dataset.crres; cr.pick = {}; paintCls(); }; });
    body.querySelectorAll('[data-credit]').forEach(function (b) { b.onclick = function () { var a = cr.j.asgs.filter(function (x) { return x.id === b.dataset.credit; })[0]; cr.edit = JSON.parse(JSON.stringify(a)); cr.wsel = {}; paintCls(); }; });
    body.querySelectorAll('[data-crdel]').forEach(function (b) {
      b.onclick = function () {
        var a = cr.j.asgs.filter(function (x) { return x.id === b.dataset.crdel; })[0]; if (!confirm('確定要刪除「' + a.title + '」嗎？學生的成績紀錄會保留，但學生不會再看到這個任務。')) return;
        call('adminAsgDel', { id: a.id }).then(function () { toast('已刪除任務'); cr.j = null; paintCls(); }).catch(function (e) { toast('⚠️ ' + e.message); });
      };
    });
  }
  /* 新增／編輯任務 */
  function crNew(o, np) { cr.sub = 'asg'; cr.rl = null; cr.rq = ''; cr.det = ''; cr.aid = ''; cr.wsel = {}; cr.edit = Object.assign({ title: '', kind: 'quiz', note: '', ids: [], src: '', n: 20, min: 15, pass: 80, tries: 0, fix: false, due: '', rw: [200, 0], to: { cls: [], users: [] } }, o || {}); if (!np) paintCls(); }
  function crSrcOpts() {
    var W = crWords(), terms = CR_TERMS.filter(function (t) { return W.some(function (w) { return w.term === t; }); }), st = (window.STAGES || []);
    var lv = []; for (var i = 1; i <= 8; i++) lv.push(['b' + i, '基礎級 ' + i, 'elem', (i - 1) * 50 + 1, i * 50]);
    for (i = 1; i <= 10; i++) lv.push(['g' + i, '成長級 ' + i, 'junior', (i - 1) * 60 + 1, i * 60]); lv.push(['a', '進階級', 'junior', 601, 800]);
    return { terms: terms, stages: st, lv: lv };
  }
  function crSrcIds(v) { // 選單字範圍 → 單字編號
    var W = crWords(), m;
    if ((m = /^t:(.+):(\d+)$/.exec(v))) return W.filter(function (w) { return w.term === m[1] && String(w.lesson) === m[2]; }).map(function (w) { return w.id; });
    if ((m = /^t:(.+)$/.exec(v))) return W.filter(function (w) { return w.term === m[1]; }).map(function (w) { return w.id; });
    if ((m = /^s:(\d+)$/.exec(v))) { var s = (window.STAGES || []).filter(function (x) { return String(x.stage) === m[1]; })[0]; return s ? s.words.slice() : []; }
    if ((m = /^l:(\w+)$/.exec(v))) { var L = crSrcOpts().lv.filter(function (x) { return x[0] === m[1]; })[0]; return L ? W.filter(function (w) { return w.lv === L[2] && w.n >= L[3] && w.n <= L[4]; }).sort(function (a, b) { return a.n - b.n; }).map(function (w) { return w.id; }) : []; }
    return [];
  }
  function crEditHtml() {
    var a = cr.edit, O = crSrcOpts(), W = crWords(), my = cr.j.my, q = cr.wq.toLowerCase(), isQ = a.kind === 'quiz', isR = a.kind === 'read';
    var lessons = {}; W.forEach(function (w) { if (w.term) (lessons[w.term] = lessons[w.term] || {})[w.lesson] = 1; });
    var found = q.length >= 1 ? W.filter(function (w) { return a.ids.indexOf(w.id) < 0 && (w.en.toLowerCase().indexOf(q) === 0 || zhOf6(w).indexOf(cr.wq) >= 0); }).slice(0, 24) : [];
    var stu = cr.j.students.filter(function (s) { return !cr.cls || s.cls === cr.cls; });
    var num = function (k, lab, L, unit) { return '<label>' + lab + '<input class="gm-mq" type="number" data-crf="' + k + '" min="' + L[0] + '" max="' + L[1] + '" value="' + esc(a[k]) + '">' + (unit || '') + '</label>'; };
    return '<section class="tc-sec cr-edit"><h5>' + (a.id ? '✏️ 編輯任務' : '＋ 新增班級任務') + '<small>學生在「我的學習 → 班級任務」看得到</small></h5>' +
      '<div class="cr-f2"><label>任務名稱<input class="gm-mq" data-crf="title" maxlength="40" value="' + esc(a.title) + '" placeholder="例如：Lesson 4 單字測驗"></label>' +
      '<label>種類<select class="gm-mq" data-crf="kind">' + Object.keys(CR_KIND).map(function (k) { return '<option value="' + k + '"' + (a.kind === k ? ' selected' : '') + '>' + CR_KIND[k] + '</option>'; }).join('') + '</select></label></div>' +
      '<label class="cr-full">給學生的說明（可以不填）<input class="gm-mq" data-crf="note" maxlength="200" value="' + esc(a.note) + '" placeholder="例如：先翻卡複習，再參加測驗"></label>' +
      (isR ? crReadPick(a) :
      '<h6>① 單字範圍 <small>已選 ' + a.ids.length + ' 個（最多 60 個）</small></h6>' +
      '<div class="tc-bar"><select class="gm-mq" data-crsrc><option value="">從教材加入…</option>' +
      '<optgroup label="學校課程">' + O.terms.map(function (t) { return '<option value="t:' + t + '">' + t + '（整個學期）</option>' + Object.keys(lessons[t] || {}).sort(function (x, y) { return x - y; }).map(function (l) { return '<option value="t:' + t + ':' + l + '">　' + t + '・Lesson ' + l + '</option>'; }).join(''); }).join('') + '</optgroup>' +
      '<optgroup label="英文能力認證">' + O.lv.map(function (l) { return '<option value="l:' + l[0] + '">' + l[1] + '（' + (l[2] === 'elem' ? '國小' : '國中') + '第 ' + l[3] + '–' + l[4] + ' 個字）</option>'; }).join('') + '</optgroup>' +
      '<optgroup label="單字冒險關卡">' + O.stages.map(function (s) { return '<option value="s:' + s.stage + '">第 ' + s.stage + ' 關</option>'; }).join('') + '</optgroup></select>' +
      '<input class="gm-mq" data-crwq placeholder="🔍 用英文或中文找單字加入" value="' + esc(cr.wq) + '"><button class="tc-btn ghost gm-sm" data-crclr>清除全部</button></div>' +
      (found.length ? '<div class="cr-chips add">' + found.map(function (w) { return '<button type="button" data-cradw="' + w.id + '">＋ ' + esc(w.en) + ' <small>' + esc(zhOf6(w)) + '</small></button>'; }).join('') + '</div>' : '') +
      '<div class="cr-chips">' + a.ids.map(function (id) { var w = crW(id); return '<button type="button" data-crrmw="' + id + '" title="移除">' + esc(w.en) + ' <small>' + esc(w.zh) + '</small> ✕</button>'; }).join('') + (a.ids.length ? '' : '<span class="tc-tip">還沒有選單字</span>') + '</div>') +
      '<h6>② 規則</h6><div class="cr-f4">' + (isQ ? num('n', '題數', [5, 50]) + num('min', '作答時間（分鐘）', [3, 60]) + num('pass', '通過分數', [50, 100]) + num('tries', '可以考幾次（0＝不限）', [0, 10]) : '') +
      '<label>繳交期限<input class="gm-mq" type="date" data-crf="due" value="' + esc(a.due) + '"></label></div>' +
      (isQ ? '<label class="cr-chk"><input type="checkbox" data-crf="fix"' + (a.fix ? ' checked' : '') + '> 需要訂正：答錯的單字要先練習訂正，才能重考或完成任務</label>' : '<p class="tc-tip">' + (isR ? '學生把指定的篇章全部讀完就算做完（雲端用閱讀紀錄確認）；' : '學生把全部單字' + (a.kind === 'pron' ? '跟讀' : '練習') + '一次就算做完；') + (a.kind === 'pron' ? '瀏覽器的語音辨識只能大致判斷，' : '') + '有設定獎勵的話要老師在「成績」確認後才會發放。</p>') +
      '<h6>③ 對象</h6><div class="cr-chips">' + my.classes.map(function (c) { var on = a.to.cls.indexOf(c) >= 0; return '<label class="cr-ck' + (on ? ' on' : '') + '"><input type="checkbox" data-crtc="' + esc(c) + '"' + (on ? ' checked' : '') + '> 🏫 ' + esc(c) + '（全班）</label>'; }).join('') + (my.classes.length ? '' : '<span class="tc-tip">沒有班級</span>') + '</div>' +
      '<details class="cr-det"' + (a.to.users.length ? ' open' : '') + '><summary>指定個別學生（' + a.to.users.length + ' 位）' + (cr.cls ? '：只列出「' + esc(cr.cls) + '」' : '') + '</summary><div class="cr-chips">' + stu.map(function (s) { var on = a.to.users.indexOf(s.name) >= 0; return '<label class="cr-ck' + (on ? ' on' : '') + '"><input type="checkbox" data-crtu="' + esc(s.name) + '"' + (on ? ' checked' : '') + '> ' + esc(s.cn || s.name) + ' <small>' + esc(s.cls || '未分班') + '</small></label>'; }).join('') + '</div></details>' +
      '<h6>④ 完成後的遊戲獎勵 <small>' + (isQ ? '學生完成任務時由雲端自動發放，只發一次' : '老師確認後才發放，只發一次') + '</small></h6><div class="cr-f4"><label>🪙 金幣（0–2000）<input class="gm-mq" type="number" data-crrw="0" min="0" max="2000" value="' + a.rw[0] + '"></label><label>💎 星鑽（0–30）<input class="gm-mq" type="number" data-crrw="1" min="0" max="30" value="' + a.rw[1] + '"></label></div>' +
      '<div class="tc-bar"><button class="tc-btn" data-crsave>💾 ' + (a.id ? '儲存修改' : '建立任務') + '</button><button class="tc-btn ghost" data-crcancel>取消</button></div></section>';
  }
  function crEditBind(body) {
    var a = cr.edit, keep = function () { tc.dirty = true; };
    body.querySelectorAll('[data-crf]').forEach(function (i) {
      var k = i.dataset.crf; i.addEventListener(i.tagName === 'SELECT' || i.type === 'checkbox' ? 'change' : 'input', function () { var was = a[k]; a[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value; keep(); if (k === 'kind') { if ((was === 'read') !== (a.kind === 'read')) { a.ids = []; a.src = ''; } paintCls(); } });
    });
    body.querySelectorAll('[data-crrw]').forEach(function (i) { i.oninput = function () { a.rw[+i.dataset.crrw] = +i.value || 0; keep(); }; });
    var rq = body.querySelector('[data-crrq]'); if (rq) rq.oninput = function () { cr.rq = rq.value; clearTimeout(cr.t); cr.t = setTimeout(function () { paintCls(); var n = el('tcOv').querySelector('[data-crrq]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
    body.querySelectorAll('[data-cradr]').forEach(function (b) { b.onclick = function () { if (a.ids.length >= 20) return toast('一個閱讀任務最多 20 篇'); a.ids.push(b.dataset.cradr); if (!a.title) a.title = '閱讀：' + b.textContent.replace(/^＋\s*/, '').split(' ')[0]; keep(); paintCls(); }; });
    var srcSel = body.querySelector('[data-crsrc]'); if (srcSel) srcSel.onchange = function () {
      var add = crSrcIds(this.value), lab = this.options[this.selectedIndex].text.trim(), n0 = a.ids.length;
      add.forEach(function (id) { if (a.ids.indexOf(id) < 0 && a.ids.length < 60) a.ids.push(id); });
      if (!a.src) a.src = lab.replace(/（.*）/, ''); if (!a.title) a.title = a.src + ' ' + (a.kind === 'quiz' ? '單字測驗' : a.kind === 'pron' ? '發音練習' : '單字練習');
      if (add.length > 60 - n0) toast('一個任務最多 60 個字，只加入前面的 ' + (a.ids.length - n0) + ' 個');
      keep(); paintCls();
    };
    var wq = body.querySelector('[data-crwq]'); if (wq) wq.oninput = function () { cr.wq = wq.value; clearTimeout(cr.t); cr.t = setTimeout(function () { paintCls(); var n = el('tcOv').querySelector('[data-crwq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    var clr = body.querySelector('[data-crclr]'); if (clr) clr.onclick = function () { a.ids = []; a.src = ''; keep(); paintCls(); };
    body.querySelectorAll('[data-cradw]').forEach(function (b) { b.onclick = function () { if (a.ids.length >= 60) return toast('一個任務最多 60 個字'); a.ids.push(b.dataset.cradw); keep(); paintCls(); }; });
    body.querySelectorAll('[data-crrmw]').forEach(function (b) { b.onclick = function () { a.ids.splice(a.ids.indexOf(b.dataset.crrmw), 1); keep(); paintCls(); }; });
    body.querySelectorAll('[data-crtc]').forEach(function (i) { i.onchange = function () { var c = i.dataset.crtc, p = a.to.cls.indexOf(c); if (i.checked && p < 0) a.to.cls.push(c); if (!i.checked && p >= 0) a.to.cls.splice(p, 1); keep(); paintCls(); }; });
    body.querySelectorAll('[data-crtu]').forEach(function (i) { i.onchange = function () { var c = i.dataset.crtu, p = a.to.users.indexOf(c); if (i.checked && p < 0) a.to.users.push(c); if (!i.checked && p >= 0) a.to.users.splice(p, 1); keep(); paintCls(); }; });
    body.querySelector('[data-crcancel]').onclick = function () { if (tc.dirty && !confirm('還沒儲存，確定要取消嗎？')) return; tc.dirty = false; cr.edit = null; paintCls(); };
    body.querySelector('[data-crsave]').onclick = function () {
      var b = this; if (a.due && a.due < cr.j.day && !confirm('繳交期限已經過了，學生會看到「已過期」。確定要儲存嗎？')) return;
      b.disabled = true;
      call('adminAsgSave', { id: a.id || '', a: { title: a.title, kind: a.kind, note: a.note, src: a.src, ids: a.ids, n: a.n, min: a.min, pass: a.pass, tries: a.tries, fix: a.fix, due: a.due, rw: a.rw, to: a.to } })
        .then(function () { toast(a.id ? '已儲存任務' : '已建立任務，學生登入後就會看到'); tc.dirty = false; cr.edit = null; cr.j = null; paintCls(); })
        .catch(function (e) { b.disabled = false; toast('⚠️ ' + e.message); });
    };
  }
  /* 一個任務的成績 */
  function crAsgResHtml() {
    var a = cr.j.asgs.filter(function (x) { return x.id === cr.aid; })[0]; if (!a) { cr.aid = ''; return crAsgListHtml(); }
    var T = crTargets(a).filter(function (s) { return !cr.cls || s.cls === cr.cls; }), bad = {}, isQ = a.kind === 'quiz';
    T.forEach(function (s) { var r = crRes(a.id, s.name); (r && r.wrong || []).forEach(function (id) { bad[id] = (bad[id] || 0) + 1; }); });
    var top = Object.keys(bad).sort(function (x, y) { return bad[y] - bad[x]; }).slice(0, 12), waits = T.filter(function (s) { return crSt(a, crRes(a.id, s.name)) === 'wait'; });
    return '<section class="tc-sec"><h5><button type="button" class="tc-btn ghost gm-sm" data-crback>← 任務列表</button> ' + esc(a.title) + '<small>' + CR_KIND[a.kind] + '・' + crIds(a) + (a.due ? '・期限 ' + esc(a.due) : '') + '</small></h5>' +
      (waits.length ? '<div class="tc-bar cr-wbar"><b>⏳ ' + waits.length + ' 位學生做完了，等你確認</b><button class="tc-btn gm-sm" data-crok>✅ 確認勾選的學生並發獎勵</button><button class="tc-btn ghost gm-sm" data-crbk>↩ 退回重做</button><button class="tc-btn ghost gm-sm" data-crall>全選等確認的學生</button></div>' : '') +
      '<div class="tc-bar"><button class="tc-btn ghost gm-sm" data-crrcsv>⬇ 匯出成績 CSV</button></div>' +
      '<table class="tc-table cr-tbl"><thead><tr><th></th><th>學生</th><th>班級</th><th>狀態</th><th>' + (isQ ? '作答次數' : '完成次數') + '</th><th>' + (isQ ? '首次成績' : '首次') + '</th><th>最高分</th><th>' + (isQ ? '歷次成績' : '練習回報') + '</th><th>' + (isQ ? '答錯的字' : '') + '</th></tr></thead><tbody>' +
      T.map(function (s) {
        var r = crRes(a.id, s.name), st = crSt(a, r), rep = r && r.rep;
        return '<tr><td>' + (st === 'wait' ? '<input type="checkbox" data-crpk="' + esc(s.name) + '"' + (cr.pick[s.name] ? ' checked' : '') + '>' : '') + '</td><td><button type="button" class="cr-nm" data-crdet="' + esc(s.name) + '">' + esc(s.cn || s.name) + '</button></td><td>' + esc(s.cls) + '</td><td>' + crTag(st) + (r && r.paid ? ' <small title="獎勵已發">🎁</small>' : '') + '</td>' +
          '<td>' + (r ? r.n : 0) + (isQ && a.tries ? ' <small>/ ' + a.tries + '</small>' : '') + '</td><td>' + (r && r.first !== null && r.first !== undefined && r.first !== '' ? r.first : '—') + '</td><td>' + (r && r.n ? r.best : '—') + '</td>' +
          '<td><small>' + (isQ ? (r && r.h || []).map(function (h) { return h[0]; }).join('、') : rep ? (a.kind === 'read' ? '讀完 ' + rep.n + ' 篇・平均 ' + rep.avg + ' 分・三星 ' + rep.ok + ' 篇・' : a.kind === 'pron' ? '平均 ' + rep.avg + ' 分・' : '答對 ' + rep.ok + ' / ' + rep.n + '・') + Math.round(rep.sec / 60) + ' 分鐘' : '') + '</small></td>' +
          '<td><small>' + (isQ ? (r && r.wrong || []).map(function (id) { return esc(crW(id).en); }).join('、') : '') + '</small></td></tr>';
      }).join('') + (T.length ? '' : '<tr><td colspan="9" class="tc-tip">這個任務沒有指定到學生</td></tr>') + '</tbody></table>' +
      (top.length ? '<h6>這個任務最常答錯的字</h6><div class="cr-chips">' + top.map(function (id) { var w = crW(id); return '<span>' + esc(w.en) + ' <small>' + esc(w.zh) + '・' + bad[id] + ' 人</small></span>'; }).join('') + '</div>' : '') + '</section>';
  }
  function crAsgResBind(body) {
    var a = cr.j.asgs.filter(function (x) { return x.id === cr.aid; })[0];
    body.querySelector('[data-crback]').onclick = function () { cr.aid = ''; paintCls(); };
    body.querySelectorAll('[data-crpk]').forEach(function (i) { i.onchange = function () { cr.pick[i.dataset.crpk] = i.checked; }; });
    var all = body.querySelector('[data-crall]'); if (all) all.onclick = function () { body.querySelectorAll('[data-crpk]').forEach(function (i) { i.checked = true; cr.pick[i.dataset.crpk] = true; }); };
    var go = function (back) {
      var names = Object.keys(cr.pick).filter(function (k) { return cr.pick[k]; }); if (!names.length) return toast('請先勾選學生');
      if (!confirm(back ? '退回 ' + names.length + ' 位學生，請他們重做一次？' : '確認 ' + names.length + ' 位學生完成任務' + (a.rw[0] || a.rw[1] ? '，並發給每人 ' + (a.rw[0] ? '金幣 ' + a.rw[0] : '') + (a.rw[1] ? ' 星鑽 ' + a.rw[1] : '') : '') + '？')) return;
      call('adminAsgConfirm', { id: a.id, names: names, back: back }).then(function (j) { toast((back ? '已退回 ' : '已確認 ') + j.names.length + ' 位學生'); cr.pick = {}; cr.j = null; paintCls(); }).catch(function (e) { toast('⚠️ ' + e.message); });
    };
    var ok = body.querySelector('[data-crok]'); if (ok) ok.onclick = function () { go(false); };
    var bk = body.querySelector('[data-crbk]'); if (bk) bk.onclick = function () { go(true); };
    body.querySelector('[data-crrcsv]').onclick = function () {
      csvDown('任務成績_' + a.title, [['帳號', '角色', '班級', '狀態', '次數', '首次成績', '最高分', '歷次成績', '答錯的字', '獎勵已發']].concat(crTargets(a).map(function (s) {
        var r = crRes(a.id, s.name); return [s.name, s.cn, s.cls, (CR_ST[crSt(a, r)] || CR_ST.todo)[0], r ? r.n : 0, r && r.first !== null && r.first !== undefined ? r.first : '', r && r.n ? r.best : '', (r && r.h || []).map(function (h) { return h[0]; }).join(' '), (r && r.wrong || []).map(function (id) { return crW(id).en; }).join(' '), r && r.paid ? '是' : ''];
      })));
    };
  }
  /* 學生的所有學習成果 */
  function crDetHtml() {
    var s = cr.j.students.filter(function (x) { return x.name === cr.det; })[0] || { name: cr.det, cn: '', cls: '' };
    if (!cr.dj) {
      call('adminStudent', { name: cr.det }).then(function (j) { cr.dj = j; if (tc.tab === 'cls' && cr.det === j.name) paintCls(); }).catch(function (e) { toast('⚠️ ' + e.message); cr.det = ''; paintCls(); });
      return '<p class="tc-wait">讀取 ' + esc(s.cn || s.name) + ' 的學習紀錄中…</p>';
    }
    var j = cr.dj, U = Object.keys(j.crs || {}).sort(), x = crSum(s);
    return '<div class="tc-bar"><button type="button" class="tc-btn ghost gm-sm" data-crdback>← 回上一頁</button><h4 class="cr-who">🧑‍🎓 ' + esc(s.cn || s.name) + ' <small>' + esc(s.name) + '・' + esc(j.cls || '未分班') + '</small></h4></div>' +
      '<div class="gm-kpis">' + kpi('📋', '任務完成', x.n ? x.done + ' / ' + x.n : '—') + kpi('🎯', '首答率', x.first === null ? '—' : x.first + '%') + kpi('📚', '課程通過單元', U.filter(function (k) { return j.crs[k].score >= 80; }).length) + kpi('⏱️', '最近 14 天學習（分鐘）', j.study ? Math.round(j.study.sec / 60) : '—') + '</div>' +
      '<div class="cr-cols"><div>' +
      '<section class="tc-sec"><h5>📝 班級任務成績</h5>' + (j.asg.length ? '<table class="tc-table"><thead><tr><th>任務</th><th>狀態</th><th>次數</th><th>首次</th><th>最高</th><th>歷次</th></tr></thead><tbody>' + j.asg.map(function (r) {
        var a = cr.j.asgs.filter(function (y) { return y.id === r.id; })[0]; return '<tr><td>' + esc(r.title) + (r.on ? '' : ' <small>（已刪除）</small>') + '<br><small>' + (CR_KIND[r.kind] || '') + '</small></td><td>' + crTag(a ? crSt(a, r) : r.st) + '</td><td>' + r.n + '</td><td>' + (r.first === null || r.first === undefined || r.first === '' ? '—' : r.first) + '</td><td>' + (r.n ? r.best : '—') + '</td><td><small>' + (r.h || []).map(function (h) { return h[0]; }).join('、') + '</small></td></tr>';
      }).join('') + '</tbody></table>' : '<p class="tc-tip">還沒有任務成績</p>') + '</section>' +
      crReadHtml(j.read) + crPronHtml(j.pron) + crXwHtml(j.xw) +
      '<section class="tc-sec"><h5>📚 課程正式測驗<small>「我的課程」各單元的最高分</small></h5>' + (U.length ? '<table class="tc-table"><thead><tr><th>單元</th><th>最高分</th><th>評等</th><th>作答次數</th></tr></thead><tbody>' + U.map(function (k) { var b = j.crs[k]; return '<tr><td>' + esc(crUnitName(k)) + '</td><td>' + b.score + '</td><td>' + esc(b.grade || '') + '</td><td>' + (b.n || 0) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="tc-tip">還沒有參加過課程正式測驗</p>') + '</section></div><div>' +
      '<section class="tc-sec"><h5>😵 最常答錯的單字<small>勾選後可以派成個人訂正任務</small></h5>' + (j.weak.length ? '<div class="cr-chips">' + j.weak.slice(0, 30).map(function (w) { var l = crW(w.id); return '<label class="cr-ck' + (cr.wsel[w.id] ? ' on' : '') + '"><input type="checkbox" data-crws="' + w.id + '"' + (cr.wsel[w.id] ? ' checked' : '') + '> ' + esc(l.en) + ' <small>' + esc(l.zh) + '・錯 ' + w.bad + ' 次</small></label>'; }).join('') + '</div><p><button class="tc-btn gm-sm" data-crwfix>🔁 派成個人訂正任務</button> <button class="tc-btn ghost gm-sm" data-crwall>全選前 20 個</button></p>' : '<p class="tc-tip">還沒有答錯的紀錄</p>') + '</section>' +
      '<section class="tc-sec"><h5>💬 學習建議（評語）<small>學生會在「我的學習 → 班級任務」看到</small></h5><textarea class="gm-mq cr-cmt" maxlength="300" rows="3" placeholder="例如：這週拼字進步很多！記得每天複習錯題本。"></textarea><p><button class="tc-btn gm-sm" data-crcmt>送出評語</button></p>' +
      (j.cmts.length ? '<ul class="cr-cl">' + j.cmts.map(function (c) { return '<li><small>' + dstr(new Date(c.at).toISOString()) + '・' + esc(c.by) + (c.read ? '・學生已讀' : '・未讀') + '</small><p>' + esc(c.text) + '</p></li>'; }).join('') + '</ul>' : '') + '</section></div></div>';
  }
  function crXwHtml(L) { // 學習紀錄：其他世界（數學世界）的學習摘要；L 是 null 代表雲端還沒有裝跨站世界
    if (!L) return '';
    if (!L.length) return '<section class="tc-sec"><h5>🌐 其他世界</h5><p class="tc-tip">這位學生還沒有綁定其他世界（數學世界點葉子幣、英打世界首頁按左下角「🔗 綁定星語帳號」就能綁定）</p></section>';
    return L.map(function (x) {
      var s = x.sum;
      return '<section class="tc-sec"><h5>🌐 ' + esc(x.wn) + '<small>角色「' + esc(x.wname || '—') + '」・' + tstr(x.at) + ' 綁定・最後同步 ' + tstr(x.last) + '</small></h5>' +
        (s ? '<div class="gm-kpis">' + kpi('⭐', '星星', s.st) + kpi('🏁', '過關數', s.cl) + kpi('✨', '經驗值', s.xp) + kpi('🏅', '徽章', s.bd) + '</div><p class="tc-tip">' + (s.g ? s.g + ' 年級・' : '') + '數學世界在 ' + tstr(new Date(s.t).toISOString()) + ' 送來的摘要；詳細的作答紀錄請到數學世界的教師頁查看。</p>'
          : '<p class="tc-tip">' + (x.world === 'type' ? '英打世界只共用星星（＝金幣），不回報學習摘要。' : '還沒有收到這個世界的學習摘要（學生下次在數學世界同步時就會送來）') + '</p>') + '</section>';
    }).join('');
  }
  function crPronHtml(R) { // 學習紀錄：發音練習（只有辨識結果，沒有錄音）
    if (!R) return '<section class="tc-sec"><h5>🎙️ 發音練習</h5><p class="tc-tip">還沒有發音練習紀錄</p></section>';
    var mx = Math.max(5, Math.max.apply(null, R.days.map(function (d) { return d.n; }).concat([0])));
    return '<section class="tc-sec"><h5>🎙️ 發音練習<small>練過 ' + R.n + ' 個單字・辨識成功 ' + R.ok + ' 個・需要加強 ' + R.wn + ' 個' + (R.sent ? '・句子 ' + R.sent + ' 句' : '') + (R.last ? '・最近練習 ' + esc(R.last.slice(5).replace('-', '/')) : '') + '</small></h5>' +
      (R.days.length ? '<div class="cr-pbar" role="img" aria-label="最近練習次數">' + R.days.map(function (d) { return '<span title="' + esc(d.d) + '：練習 ' + d.n + ' 次（' + d.u + ' 個不同的字）"><i style="height:' + Math.round(d.n / mx * 100) + '%"></i><em>' + esc(d.d.slice(5).replace('-', '/')) + '</em></span>'; }).join('') + '</div>' : '') +
      (R.weak.length ? '<h6>需要加強的發音（瀏覽器語音辨識沒有完整聽懂的字）</h6><div class="cr-chips">' + R.weak.map(function (id) { var l = crW(id); return '<span class="cr-ck">' + esc(l.en) + ' <small>' + esc(l.zh) + '</small></span>'; }).join('') + '</div>' : '') +
      '<p class="tc-tip">語音辨識結果只代表瀏覽器聽懂了多少，不等於專業的發音評分；學生的錄音不會上傳或保存。</p></section>';
  }
  function crReadHtml(R) { // 學習紀錄：閱讀探索（閱讀時間、正確率、錯題）
    if (!R) return '';
    var nm = function (id) { return window.ZReadAdmin ? ZReadAdmin.name(id) : id; }, wr = [];
    R.list.forEach(function (x) { (x.w || []).forEach(function (q) { if (wr.length < 12) wr.push('<li>' + esc(q.q) + ' <small>' + esc(nm(x.id)) + '</small></li>'); }); });
    return '<section class="tc-sec"><h5>📖 閱讀探索<small>魔法圖書館：讀完 ' + R.done + ' 篇・⭐ ' + R.stars + '・閱讀 ' + Math.round(R.sec / 60) + ' 分鐘' + (R.avg === null ? '' : '・平均正確率 ' + R.avg + '%') + (R.streak ? '・連續閱讀 ' + R.streak + ' 天' : '') + (R.al ? '・🎤 課文朗讀 ' + R.al + ' 篇' : '') + (R.rv && R.rv.days ? '・🧠 智慧複習 ' + R.rv.days + ' 天（' + R.rv.n + ' 題）' : '') + '</small></h5>' + (R.ab && window.ZReadAdmin && ZReadAdmin.abHtml ? ZReadAdmin.abHtml(R.ab) : '') +
      (R.list.length ? '<table class="tc-table"><thead><tr><th>時間</th><th>篇章</th><th>分數</th><th>星數</th><th>用時</th><th>答錯</th></tr></thead><tbody>' + R.list.slice(0, 10).map(function (x) {
        return '<tr><td>' + tstr(new Date(x.at).toISOString()) + '</td><td>' + esc(nm(x.id)) + '</td><td>' + x.sc + '</td><td>' + '★'.repeat(Math.max(1, Math.min(3, x.s))) + '</td><td>' + Math.max(1, Math.round(x.sec / 60)) + ' 分</td><td>' + (x.w || []).length + ' 題</td></tr>';
      }).join('') + '</tbody></table>' + (wr.length ? '<h6>最近答錯的閱讀題目</h6><ul class="cr-cl">' + wr.join('') + '</ul>' : '') : '<p class="tc-tip">還沒有閱讀紀錄</p>') + '</section>';
  }
  function crDetBind(body) {
    var b0 = body.querySelector('[data-crdback]'); if (b0) b0.onclick = function () { cr.det = ''; cr.dj = null; paintCls(); };
    if (!cr.dj) return;
    body.querySelectorAll('[data-crws]').forEach(function (i) { i.onchange = function () { cr.wsel[i.dataset.crws] = i.checked; i.parentNode.classList.toggle('on', i.checked); }; });
    var wa = body.querySelector('[data-crwall]'); if (wa) wa.onclick = function () { cr.dj.weak.slice(0, 20).forEach(function (w) { cr.wsel[w.id] = true; }); paintCls(); };
    var wf = body.querySelector('[data-crwfix]'); if (wf) wf.onclick = function () {
      var ids = Object.keys(cr.wsel).filter(function (k) { return cr.wsel[k]; }); if (ids.length < 3) return toast('請至少勾選 3 個字');
      var s = cr.j.students.filter(function (x) { return x.name === cr.det; })[0] || {};
      crNew({ title: '錯題訂正：' + (s.cn || cr.det), kind: 'quiz', ids: ids, src: '個人錯題', n: Math.max(5, Math.min(20, ids.length * 2)), fix: true, to: { cls: [], users: [cr.det] } });
    };
    var cb = body.querySelector('[data-crcmt]'); if (cb) cb.onclick = function () {
      var t = body.querySelector('.cr-cmt').value.trim(); if (!t) return toast('請輸入評語');
      cb.disabled = true; call('adminCmt', { name: cr.det, text: t }).then(function () { toast('已送出評語'); cr.dj = null; paintCls(); }).catch(function (e) { cb.disabled = false; toast('⚠️ ' + e.message); });
    };
  }
  /* 學生分班 */
  function crStuHtml() {
    var my = cr.j.my, q = cr.q.toLowerCase(), L = cr.j.students.filter(function (s) { return (!cr.cls || s.cls === cr.cls) && (!q || (s.name + ' ' + s.cn + ' ' + s.cls).toLowerCase().indexOf(q) >= 0); });
    return '<section class="tc-sec"><h5>🧑‍🎓 學生分班<small>' + (my.all ? '超級GM 可以把任何學生分到任何班級' : '你只能在自己負責的班級之間調整學生') + '</small></h5>' +
      '<div class="tc-bar"><input class="gm-mq" data-crq2 placeholder="🔍 搜尋學生" value="' + esc(cr.q) + '">' +
      (my.all ? '<input class="gm-mq" data-crto list="crClsList" placeholder="班級名稱，例如：五年甲班" maxlength="20"><datalist id="crClsList">' + my.classes.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>'
        : '<select class="gm-mq" data-crto>' + my.classes.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select>') +
      '<button class="tc-btn gm-sm" data-crmv>把勾選的學生分到這個班級</button>' + (my.all ? '<button class="tc-btn ghost gm-sm" data-crun>取消分班</button>' : '') + '</div>' +
      '<table class="tc-table cr-tbl"><thead><tr><th><input type="checkbox" data-crsa></th><th>學生</th><th>帳號</th><th>班級</th></tr></thead><tbody>' + L.map(function (s) { return '<tr><td><input type="checkbox" data-crsp="' + esc(s.name) + '"></td><td>' + esc(s.cn || '—') + '</td><td>' + esc(s.name) + '</td><td>' + esc(s.cls || '（未分班）') + '</td></tr>'; }).join('') +
      (L.length ? '' : '<tr><td colspan="4" class="tc-tip">沒有學生</td></tr>') + '</tbody></table>' + (cr.j.local ? '<p class="tc-tip">本機預覽模式只列出在這台電腦註冊過的帳號。</p>' : '<p class="tc-tip">班級也會顯示在排行榜、好友名單等地方（和「排行榜」頁設定的班級是同一個）。</p>') + '</section>';
  }
  function crStuBind(body) {
    var q = body.querySelector('[data-crq2]'); q.oninput = function () { cr.q = q.value; clearTimeout(cr.t); cr.t = setTimeout(function () { paintCls(); var n = el('tcOv').querySelector('[data-crq2]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    body.querySelector('[data-crsa]').onchange = function () { var on = this.checked; body.querySelectorAll('[data-crsp]').forEach(function (i) { i.checked = on; }); };
    var mv = function (cls) {
      var names = Array.prototype.map.call(body.querySelectorAll('[data-crsp]:checked'), function (i) { return i.dataset.crsp; }); if (!names.length) return toast('請先勾選學生');
      if (cls === null) { cls = body.querySelector('[data-crto]').value.trim(); if (!cls) return toast('請輸入班級名稱'); }
      call('adminClsSet', { names: names, cls: cls }).then(function (j) { toast('已設定 ' + j.names.length + ' 位學生' + (cls ? '到「' + cls + '」' : '為未分班')); cr.j = null; paintCls(); }).catch(function (e) { toast('⚠️ ' + e.message); });
    };
    body.querySelector('[data-crmv]').onclick = function () { mv(null); };
    var un = body.querySelector('[data-crun]'); if (un) un.onclick = function () { mv(''); };
  }
  /* 教師班級（超級GM） */
  function crTclsHtml() {
    var t = cr.j.tcls || { map: {}, teachers: [] };
    return '<section class="tc-sec"><h5>🔐 教師負責的班級<small>教師只看得到、只能管理這裡設定的班級學生（雲端驗證，不能自己修改）</small></h5>' +
      (t.teachers.length ? '<table class="tc-table cr-tbl"><thead><tr><th>教師帳號</th><th>負責的班級（用逗號分開）</th><th></th></tr></thead><tbody>' + t.teachers.map(function (n) {
        return '<tr><td><b>' + esc(n) + '</b></td><td><input class="gm-mq" data-crtv="' + esc(n) + '" list="crClsList2" value="' + esc((t.map[n] || []).join(', ')) + '" placeholder="例如：五年甲班, 五年乙班"></td><td><button class="tc-btn gm-sm" data-crts="' + esc(n) + '">儲存</button></td></tr>';
      }).join('') + '</tbody></table><datalist id="crClsList2">' + cr.j.my.classes.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' : '<p class="tc-tip">還沒有教師帳號。到「系統 → 帳號權限」建立身分為「教師」的帳號後，再回來設定負責的班級。</p>') +
      '<p class="tc-tip">超級GM 不用設定，可以看到全部班級。教師帳號沒有設定班級時，看不到任何學生。</p></section>';
  }
  function crTclsBind(body) {
    body.querySelectorAll('[data-crts]').forEach(function (b) {
      b.onclick = function () {
        var n = b.dataset.crts, v = body.querySelector('[data-crtv="' + n + '"]').value.split(/[,，、]/).map(function (x) { return x.trim(); }).filter(String);
        call('adminTeachCls', { name: n, cls: v }).then(function (j) { toast('已設定 ' + n + ' 負責：' + (j.cls.join('、') || '（沒有班級）')); cr.j = null; paintCls(); }).catch(function (e) { toast('⚠️ ' + e.message); });
      };
    });
  }
  /* ----- 貨幣管理（玩家資源、批量發放、資源紀錄、經濟儀表板） ----- */
  var ec = { tab: 'players', j: null, err: '', q: '', cls: '', sort: 'name', desc: false, led: null, ledName: '', ledK: '', ledDays: 7, grants: null, to: 'all', pick: {}, pcls: {}, rw: [{ k: 'starCoin', n: 1000 }], title: '', body: '', reason: '' };
  var EC_KEYS = ['starCoin', 'starGem', 'wishTicket', 'starShard'];
  var EC_IC = { starCoin: '🪙', starGem: '💎', wishTicket: '🎟️', starShard: '✨' };
  function ecCard(id) { return (window.CG && CG.cardList ? CG.cardList() : []).filter(function (x) { return String(x.id) === String(id); })[0]; }
  function ecName(k) {
    k = String(k || '');
    if (REWARD[k]) return REWARD[k]; if (k === 'cards') return '卡牌（張）'; if (k === 'star') return '卡牌星數';
    var m = /^card:(\d+)$/.exec(k); if (m) { var c = ecCard(m[1]); return '卡牌：' + (c ? c.zh : '#' + m[1]); }
    k = k.replace(/^item:/, ''); var x = /^(ex|dup):(\d+)$/.exec(k);
    if (x) { var cc = ecCard(x[2]); return (x[1] === 'ex' ? '專屬素材：' : '重複卡：') + (cc ? cc.zh : '#' + x[2]); }
    return rwName(k);
  }
  function ecRwOptions(sel) {
    var cards = window.CG && CG.cardList ? CG.cardList() : [];
    return rwOptions(sel) + (cards.length ? '<optgroup label="卡牌">' + cards.map(function (c) { var v = 'card:' + c.id; return '<option value="' + v + '"' + (sel === v ? ' selected' : '') + '>' + esc(c.rar + '・' + c.zh) + '</option>'; }).join('') + '</optgroup>' : '');
  }
  function ecLoad() { return call('adminEconomy', {}).then(function (j) { ec.j = j; ec.err = ''; }).catch(function (e) { ec.err = e.message; }); }
  function ecDisp() { var p = el('tcOv') && el('tcOv').querySelector('.gm-stpill'); return p && p._me ? p._me.disp : ''; }
  function ecGiftText() {
    if (!isT()) return (ec.me || '（你的角色名稱）') + ' 送給你一份禮物，請收下！'; // GM：名稱和內容由雲端產生，這裡只是預覽
    var who = '星辰管理者' + (ecDisp() ? ' ' + ecDisp() : '');
    return who + ' 贈送了' + ec.rw.filter(function (r) { return r.n > 0; }).map(function (r) { return ecName(r.k) + ' ×' + fmt(r.n); }).join('、') + '！';
  }
  function paintEcon() {
    if (!ec.j) {
      tcBody(ec.err ? '<p class="tc-err">⚠️ ' + esc(ec.err) + '</p>' : '<p class="tc-wait">讀取玩家資源中…</p>');
      if (!ec.err) ecLoad().then(function () { if (tc.tab === 'econ') paintEcon(); });
      return;
    }
    var tabs = [['players', '👛 玩家資源'], ['grant', '🎁 批量發放'], ['ledger', '📜 資源紀錄'], ['dash', '📊 經濟儀表板']];
    var top = '<div class="tc-bar ec-tabs">' + tabs.map(function (t) { return '<button type="button" class="tc-btn ' + (ec.tab === t[0] ? '' : 'ghost ') + 'gm-sm" data-ectab="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '<button class="tc-btn ghost gm-sm ec-re" style="margin-left:auto">↻ 重新讀取</button></div>';
    tcBody(top + { players: ecPlayersHtml, grant: ecGrantHtml, ledger: ecLedgerHtml, dash: ecDashHtml }[ec.tab]());
    var b = el('tcOv').querySelector('.tc-body');
    b.querySelectorAll('[data-ectab]').forEach(function (x) { x.onclick = function () { ec.tab = x.dataset.ectab; paintEcon(); }; });
    b.querySelector('.ec-re').onclick = function () { ec.j = null; ec.err = ''; ec.led = null; ec.grants = null; paintEcon(); };
    ({ players: ecPlayersBind, grant: ecGrantBind, ledger: ecLedgerBind, dash: function () { } })[ec.tab](b);
  }

  /* 玩家資源列表 */
  function ecPlayersList() {
    var q = ec.q.toLowerCase(), key = ec.sort, dir = ec.desc ? -1 : 1;
    var L = ec.j.players.filter(function (p) { return (!ec.cls || p.cls === ec.cls) && (!q || (p.name + ' ' + p.charName + ' ' + p.cls).toLowerCase().indexOf(q) >= 0); });
    L.sort(function (a, c) {
      var x = EC_KEYS.indexOf(key) >= 0 ? (a.wallet[key] || 0) - (c.wallet[key] || 0) : key === 'lv' ? a.lv - c.lv : String(a[key] || '').localeCompare(String(c[key] || ''));
      return x * dir;
    });
    return L;
  }
  function ecPlayersHtml() {
    var L = ecPlayersList();
    var th = function (k, t) { return '<th class="ec-sort' + (ec.sort === k ? ' on' : '') + '" data-sort="' + k + '">' + t + (ec.sort === k ? (ec.desc ? ' ▼' : ' ▲') : '') + '</th>'; };
    return '<div class="tc-bar"><input class="gm-mq ec-q" placeholder="🔍 搜尋帳號、角色、班級" value="' + esc(ec.q) + '">' +
      '<select class="gm-mq ec-cls"><option value="">全部班級</option>' + ec.j.classes.map(function (c) { return '<option' + (ec.cls === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<span class="tc-tip">' + L.length + ' 位玩家・點「管理」可以增減貨幣、發道具卡牌、看紀錄</span><button class="tc-btn ghost gm-sm ec-csv" style="margin-left:auto">⬇ 匯出 CSV</button></div>' +
      '<div class="tc-table-wrap"><table class="tc-table ec-pl"><thead><tr>' + th('name', '玩家') + th('cls', '班級') + th('lv', '等級') + EC_KEYS.map(function (k) { return th(k, REWARD[k]); }).join('') +
      '<th title="公會系統開放後才會有">公會貢獻幣</th><th></th></tr></thead><tbody>' +
      L.map(function (p) {
        return '<tr data-n="' + esc(p.name) + '"><td><b>' + esc(p.name) + '</b><br><small>' + esc(p.charName || '') + '</small></td><td>' + esc(p.cls || '—') + '</td><td>' + p.lv + '</td>' +
          EC_KEYS.map(function (k) { return '<td class="ec-num">' + (p.hasWallet ? fmt(p.wallet[k] || 0) : '<small>—</small>') + '</td>'; }).join('') +
          '<td class="ec-num"><small>尚未開放</small></td><td><button class="tc-btn gm-sm" data-man>管理</button></td></tr>';
      }).join('') + (L.length ? '' : '<tr><td colspan="10" class="tc-tip">沒有符合的玩家</td></tr>') + '</tbody></table></div>';
  }
  function ecPlayersBind(b) {
    var q = b.querySelector('.ec-q');
    q.oninput = function () { ec.q = q.value; paintEcon(); var q2 = el('tcOv').querySelector('.ec-q'); q2.focus(); q2.setSelectionRange(q2.value.length, q2.value.length); };
    b.querySelector('.ec-cls').onchange = function () { ec.cls = this.value; paintEcon(); };
    b.querySelectorAll('[data-sort]').forEach(function (x) {
      x.onclick = function () { if (ec.sort === x.dataset.sort) ec.desc = !ec.desc; else { ec.sort = x.dataset.sort; ec.desc = EC_KEYS.indexOf(ec.sort) >= 0 || ec.sort === 'lv'; } paintEcon(); };
    });
    b.querySelectorAll('[data-man]').forEach(function (x) { x.onclick = function () { ecManage(x.closest('tr').dataset.n); }; });
    b.querySelector('.ec-csv').onclick = function () {
      csvDown('玩家資源', [['帳號', '角色', '班級', '等級'].concat(EC_KEYS.map(function (k) { return REWARD[k]; }))].concat(ecPlayersList().map(function (p) {
        return [p.name, p.charName, p.cls, p.lv].concat(EC_KEYS.map(function (k) { return p.wallet[k] || 0; }));
      })));
    };
  }
  function ecLedRows(rows, all) {
    return '<table class="tc-table ec-led"><thead><tr><th>時間</th>' + (all ? '<th>玩家</th>' : '') + '<th>資源</th><th>變動</th><th>來源</th><th>變動後</th><th>交易編號</th><th></th></tr></thead><tbody>' +
      rows.map(function (x) {
        return '<tr><td>' + tstr(x.at) + '</td>' + (all ? '<td>' + esc(x.name) + '</td>' : '') + '<td>' + esc(ecName(x.k)) + '</td>' +
          '<td class="ec-num ' + (x.d > 0 ? 'ec-up' : 'ec-dn') + '">' + (x.d > 0 ? '+' : '') + fmt(x.d) + '</td><td>' + esc(x.src) + (x.note ? '<br><small>' + esc(x.note) + '</small>' : '') + '</td>' +
          '<td class="ec-num">' + (x.bal === '' || x.bal == null ? '—' : fmt(x.bal)) + '</td><td><small>' + esc(x.tx || '') + '</small></td>' +
          '<td>' + (x.undo ? '<button class="tc-btn ghost danger gm-sm" data-undo="' + esc(x.tx) + '">撤銷</button>' : '') + '</td></tr>';
      }).join('') + (rows.length ? '' : '<tr><td colspan="8" class="tc-tip">這段時間沒有紀錄</td></tr>') + '</tbody></table>';
  }
  function ecUndo(tx, done) {
    var why = prompt('撤銷這筆 GM 調整（交易編號 ' + tx + '）\n請填寫原因：', ''); if (!why) return;
    call('adminWalletUndo', { tx: tx, reason: why }).then(function () { toast('已撤銷'); ec.j = null; ec.led = null; done(); }).catch(function (e) { toast('⚠️ ' + e.message); });
  }
  function ecManage(name) {
    var p = ec.j.players.filter(function (x) { return x.name === name; })[0]; if (!p) return;
    var m = gmModal('<h3>👛 ' + esc(p.charName || p.name) + ' <small>（' + esc(p.name) + (p.cls ? '・' + esc(p.cls) : '') + '・Lv.' + p.lv + '）</small></h3><div class="ec-bal"></div>' +
      '<section class="tc-sec"><h5>調整貨幣<small>一定要寫原因；會記在操作紀錄和資源紀錄，可以撤銷</small></h5><div class="ec-adj">' +
      '<select class="gm-mq ec-k">' + EC_KEYS.map(function (k) { return '<option value="' + k + '">' + REWARD[k] + '</option>'; }).join('') + '</select>' +
      '<label class="gm-ck"><input type="radio" name="ecm" value="add" checked> 增加</label><label class="gm-ck"><input type="radio" name="ecm" value="sub"> 扣除</label><label class="gm-ck"><input type="radio" name="ecm" value="set"> 設定為</label>' +
      '<input class="gm-mq ec-n" type="number" min="0" placeholder="數量"><input class="gm-mq ec-why" placeholder="原因（必填）" maxlength="100"><button class="tc-btn gm-sm ec-go">確定</button></div><p class="ec-calc tc-tip"></p></section>' +
      '<div class="tc-bar"><button class="tc-btn ghost gm-sm ec-gift">🎁 發送道具／卡牌／郵件獎勵</button><button class="tc-btn ghost gm-sm ec-all">📜 看全部資源紀錄</button></div>' +
      '<div class="ec-hist"><p class="tc-wait">讀取紀錄中…</p></div>', 'ec-modal');
    var bal = function (w) {
      m.querySelector('.ec-bal').innerHTML = '<div class="gm-kpis">' + EC_KEYS.map(function (k) { return kpi(EC_IC[k], REWARD[k], (w || {})[k] || 0); }).join('') + kpi('🛡️', '公會貢獻幣', '尚未開放') + '</div>';
    };
    bal(p.wallet);
    var calc = function () {
      var k = m.querySelector('.ec-k').value, mode = m.querySelector('[name=ecm]:checked').value, n = Math.round(+m.querySelector('.ec-n').value || 0), cur = p.wallet[k] || 0;
      var nv = mode === 'add' ? cur + n : mode === 'sub' ? cur - n : n;
      m.querySelector('.ec-calc').innerHTML = n || mode === 'set' ? REWARD[k] + '：' + fmt(cur) + ' → <b class="' + (nv < 0 ? 'ec-dn' : '') + '">' + fmt(nv) + '</b>' + (nv < 0 ? '（不能變成負數）' : '') : '';
    };
    m.querySelectorAll('.ec-k, [name=ecm], .ec-n').forEach(function (x) { x.oninput = calc; x.onchange = calc; });
    var hist = function () {
      call('adminLedger', { name: name, days: 90 }).then(function (j) {
        if (j.wallet) { p.wallet = j.wallet; p.hasWallet = true; bal(j.wallet); calc(); }
        var tx = j.tx || [], tr = j.trades || [];
        m.querySelector('.ec-hist').innerHTML = '<section class="tc-sec"><h5>📜 資源紀錄<small>最近 90 天・最多 800 筆</small></h5><div class="tc-table-wrap ec-scroll">' + ecLedRows(j.rows) + '</div></section>' +
          '<div class="tc-cols"><section class="tc-sec"><h5>🛒 消費紀錄<small>商店、召喚、交易所</small></h5><div class="tc-table-wrap ec-scroll"><table class="tc-table"><thead><tr><th>時間</th><th>內容</th><th>數量</th><th>花費</th></tr></thead><tbody>' +
          tx.map(function (t) { return '<tr><td>' + tstr(t.at) + '</td><td>' + esc(t.what) + '</td><td>' + t.q + '</td><td>' + fmt(t.cost) + ' ' + esc(t.cur) + '</td></tr>'; }).join('') +
          (tx.length ? '' : '<tr><td colspan="4" class="tc-tip">沒有紀錄</td></tr>') + '</tbody></table></div></section>' +
          '<section class="tc-sec"><h5>🤝 交易所成交</h5><div class="tc-table-wrap ec-scroll"><table class="tc-table"><thead><tr><th>時間</th><th></th><th>物品</th><th>數量</th><th>總額</th></tr></thead><tbody>' +
          tr.map(function (t) { return '<tr><td>' + tstr(t.at) + '</td><td>' + t.side + '</td><td>' + esc(ecName(t.key)) + '</td><td>' + t.n + '</td><td>' + fmt(t.total) + '</td></tr>'; }).join('') +
          (tr.length ? '' : '<tr><td colspan="5" class="tc-tip">沒有紀錄</td></tr>') + '</tbody></table></div></section></div>';
        m.querySelectorAll('[data-undo]').forEach(function (x) { x.onclick = function () { ecUndo(x.dataset.undo, hist); }; });
      }).catch(function (e) { m.querySelector('.ec-hist').innerHTML = '<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'; });
    };
    hist();
    m.querySelector('.ec-go').onclick = function () {
      var k = m.querySelector('.ec-k').value, mode = m.querySelector('[name=ecm]:checked').value, n = Math.round(+m.querySelector('.ec-n').value), why = m.querySelector('.ec-why').value.trim();
      if (!(n >= 0) || (mode !== 'set' && !n)) return toast('請輸入數量');
      if (!why) return toast('請填寫原因');
      var btn = this; btn.disabled = true;
      call('adminWalletAdj', { name: name, k: k, mode: mode, n: n, reason: why }).then(function (j) {
        toast('✔ ' + REWARD[k] + '：' + fmt(j.before) + ' → ' + fmt(j.after) + '（玩家約 15 秒內看到）');
        p.wallet = j.wallet; p.hasWallet = true; bal(j.wallet); m.querySelector('.ec-n').value = ''; m.querySelector('.ec-why').value = ''; calc(); hist();
      }).catch(function (e) { toast('⚠️ ' + e.message); }).then(function () { btn.disabled = false; });
    };
    m.querySelector('.ec-gift').onclick = function () { m.remove(); ec.tab = 'grant'; ec.to = 'users'; ec.pick = {}; ec.pick[name] = 1; paintEcon(); };
    m.querySelector('.ec-all').onclick = function () { m.remove(); ec.tab = 'ledger'; ec.ledName = name; ec.led = null; paintEcon(); };
  }

  /* 批量發放 */
  function ecGrantHtml() {
    var T = [['all', ALLW('全體玩家') + '（' + ec.j.players.length + ' 人）'], ['online', '目前在線（' + ec.j.online + ' 人）'], ['cls', '指定班級'], ['users', '指定玩家'], ['guild', '指定公會（公會開放後）'], ['task', '完成指定學習任務的玩家（之後提供）']];
    if (!ec.grants) call('adminGrants', {}).then(function (j) { ec.grants = j.list; ec.me = j.me || ''; if (tc.tab === 'econ' && ec.tab === 'grant') paintEcon(); }).catch(function () { ec.grants = []; });
    var to = '<div class="ec-to">' + T.map(function (t) {
      var off = t[0] === 'guild' || t[0] === 'task';
      return '<label class="gm-ck' + (off ? ' off' : '') + '"><input type="radio" name="ecTo" value="' + t[0] + '"' + (ec.to === t[0] ? ' checked' : '') + (off ? ' disabled' : '') + '> ' + t[1] + '</label>';
    }).join('') + '</div>';
    if (ec.to === 'cls') to += '<div class="bc-pick ec-pick">' + (ec.j.classes.length ? ec.j.classes.map(function (c) { return '<label class="gm-ck"><input type="checkbox" data-pcls="' + esc(c) + '"' + (ec.pcls[c] ? ' checked' : '') + '> ' + esc(c) + '</label>'; }).join('') : '<p class="tc-tip">還沒有分班（到「排行榜」設定班級）</p>') + '</div>';
    if (ec.to === 'users') to += '<input class="gm-mq ec-uq" placeholder="🔍 搜尋玩家"><div class="bc-pick bc-users ec-pick">' + ec.j.players.map(function (p) {
      return '<label class="gm-ck" data-q="' + esc((p.name + ' ' + p.charName + ' ' + p.cls).toLowerCase()) + '"><input type="checkbox" data-pick="' + esc(p.name) + '"' + (ec.pick[p.name] ? ' checked' : '') + '> ' + esc(p.charName || p.name) + ' <small>' + esc(p.name) + '</small></label>';
    }).join('') + '</div><p class="tc-tip ec-npick">已選 ' + Object.keys(ec.pick).length + ' 位</p>';
    var rw = '<div class="ec-rw">' + ec.rw.map(function (r, i) { return '<div class="tc-rwrow" data-i="' + i + '"><select class="gm-mq">' + ecRwOptions(r.k) + '</select><input class="gm-mq" type="number" min="1" value="' + r.n + '"><button type="button" class="tc-btn ghost gm-sm" data-rwx>✕</button></div>'; }).join('') + '</div>';
    var hist = ec.grants ? '<div class="tc-table-wrap ec-scroll"><table class="tc-table"><thead><tr><th>時間</th><th>標題</th><th>獎勵</th><th>已領</th><th></th></tr></thead><tbody>' + ec.grants.map(function (g) {
      return '<tr><td>' + tstr(g.at) + '</td><td><b>' + esc(g.title) + '</b><br><small>' + esc(g.from) + '・' + (g.to === '*' ? '全體' : g.to + ' 人') + '</small></td><td>' + g.rewards.map(function (r) { return esc(ecName(r.k)) + ' ×' + fmt(r.n); }).join('<br>') + '</td>' +
        '<td>' + g.got + ' / ' + g.total + '</td><td><button class="tc-btn ghost danger gm-sm" data-revoke="' + esc(g.id) + '" data-got="' + g.got + '">收回</button></td></tr>';
    }).join('') + (ec.grants.length ? '' : '<tr><td colspan="5" class="tc-tip">還沒有發放過獎勵</td></tr>') + '</tbody></table></div>' : '<p class="tc-wait">讀取中…</p>';
    return '<div class="tc-cols ec-gcols"><section class="tc-sec"><h5>🎁 發放對象</h5>' + to +
      '<h5>獎勵內容<small>貨幣、道具或卡牌，最多 10 種</small></h5>' + rw + '<button type="button" class="tc-btn ghost gm-sm ec-rwadd">＋ 加一種獎勵</button>' +
      '<h5>信件</h5><input class="gm-mq ec-title" maxlength="40" placeholder="標題（空白＝🎁 ' + (isT() ? '星辰管理者' : esc(ec.me || '你的角色名稱')) + ' 的禮物）" value="' + esc(ec.title) + '">' +
      '<textarea class="gm-mq ec-body" rows="3" maxlength="500" placeholder="內容（空白＝自動產生）">' + esc(ec.body) + '</textarea>' +
      '<input class="gm-mq ec-reason" maxlength="100" placeholder="發放原因（記在操作紀錄）" value="' + esc(ec.reason) + '">' +
      '<p class="ec-preview">預覽：<b>' + esc(ec.body || ecGiftText()) + '</b></p><p class="tc-tip">玩家從信箱領取，每人只能領一次；貨幣直接加進雲端錢包，道具和卡牌放進背包。</p>' +
      '<button class="tc-btn ec-send">🎁 發放</button></section>' +
      '<section class="tc-sec"><h5>📮 發放紀錄<small>收回後還沒領的人就不能領；已經領的不會被收回（請到玩家資源手動扣除）</small></h5>' + hist + '</section></div>';
  }
  function ecGrantBind(b) {
    var keep = function () { ec.title = b.querySelector('.ec-title').value; ec.body = b.querySelector('.ec-body').value; ec.reason = b.querySelector('.ec-reason').value; };
    var rwRead = function () { ec.rw = [].map.call(b.querySelectorAll('.ec-rw .tc-rwrow'), function (r) { return { k: r.querySelector('select').value, n: Math.round(+r.querySelector('input').value || 0) }; }); };
    var prev = function () { rwRead(); keep(); b.querySelector('.ec-preview b').textContent = ec.body || ecGiftText(); };
    b.querySelectorAll('[name=ecTo]').forEach(function (x) { x.onchange = function () { keep(); rwRead(); ec.to = x.value; paintEcon(); }; });
    b.querySelectorAll('[data-pcls]').forEach(function (x) { x.onchange = function () { if (x.checked) ec.pcls[x.dataset.pcls] = 1; else delete ec.pcls[x.dataset.pcls]; }; });
    b.querySelectorAll('[data-pick]').forEach(function (x) {
      x.onchange = function () { if (x.checked) ec.pick[x.dataset.pick] = 1; else delete ec.pick[x.dataset.pick]; var t = b.querySelector('.ec-npick'); if (t) t.textContent = '已選 ' + Object.keys(ec.pick).length + ' 位'; };
    });
    var uq = b.querySelector('.ec-uq');
    if (uq) uq.oninput = function () { var v = uq.value.toLowerCase(); b.querySelectorAll('.ec-pick [data-q]').forEach(function (l) { l.hidden = !!v && l.dataset.q.indexOf(v) < 0; }); };
    b.querySelectorAll('.ec-rw select, .ec-rw input, .ec-title, .ec-body, .ec-reason').forEach(function (x) { x.oninput = prev; x.onchange = prev; });
    b.querySelectorAll('[data-rwx]').forEach(function (x) { x.onclick = function () { rwRead(); keep(); ec.rw.splice(+x.closest('.tc-rwrow').dataset.i, 1); if (!ec.rw.length) ec.rw.push({ k: 'starCoin', n: 100 }); paintEcon(); }; });
    b.querySelector('.ec-rwadd').onclick = function () { rwRead(); keep(); if (ec.rw.length < 10) ec.rw.push({ k: 'starCoin', n: 100 }); paintEcon(); };
    b.querySelector('.ec-send').onclick = function () {
      rwRead(); keep();
      var rw = ec.rw.filter(function (r) { return r.n > 0; }); if (!rw.length) return toast('請設定獎勵數量');
      var list = ec.to === 'cls' ? Object.keys(ec.pcls) : ec.to === 'users' ? Object.keys(ec.pick) : [];
      if ((ec.to === 'cls' || ec.to === 'users') && !list.length) return toast(ec.to === 'cls' ? '請選擇班級' : '請選擇玩家');
      var who = { all: ALLW('全體玩家'), online: '目前在線的玩家', cls: '班級：' + list.join('、'), users: list.length + ' 位玩家' }[ec.to];
      if (!confirm('確定發放給 ' + who + '？\n' + rw.map(function (r) { return ecName(r.k) + ' ×' + fmt(r.n); }).join('、'))) return;
      var btn = this; btn.disabled = true;
      call('adminGrant', { grant: { target: ec.to, list: list, rewards: rw, title: ec.title, body: ec.body || (isT() ? ecGiftText() : '') }, reason: ec.reason }).then(function (j) {
        toast('🎁 已發放給 ' + j.n + ' 位玩家（從信箱領取）'); ec.grants = null; ec.title = ''; ec.body = ''; ec.reason = ''; paintEcon();
      }).catch(function (e) { toast('⚠️ ' + e.message); btn.disabled = false; });
    };
    b.querySelectorAll('[data-revoke]').forEach(function (x) {
      x.onclick = function () {
        var got = +x.dataset.got;
        if (!confirm(got ? '已經有 ' + got + ' 人領了，他們領到的不會被收回。\n確定收回，讓其他人不能再領？' : '確定收回這封獎勵信？')) return;
        var why = prompt('收回原因：', ''); if (why === null) return;
        call('adminDelete', { kind: 'mails', id: x.dataset.revoke, reason: why }).then(function () { toast('已收回'); ec.grants = null; paintEcon(); }).catch(function (e) { toast('⚠️ ' + e.message); });
      };
    });
  }

  /* 資源紀錄 */
  function ecLedgerHtml() {
    if (!ec.led) call('adminLedger', { name: ec.ledName, k: ec.ledK, days: ec.ledDays }).then(function (j) { ec.led = j.rows; if (tc.tab === 'econ' && ec.tab === 'ledger') paintEcon(); }).catch(function (e) { ec.led = []; toast('⚠️ ' + e.message); });
    return '<div class="tc-bar"><input class="gm-mq ec-lname" list="ecNames" placeholder="玩家帳號（空白＝全部）" value="' + esc(ec.ledName) + '"><datalist id="ecNames">' + ec.j.players.map(function (p) { return '<option value="' + esc(p.name) + '">' + esc(p.charName) + '</option>'; }).join('') + '</datalist>' +
      '<select class="gm-mq ec-lk"><option value="">全部資源</option>' + EC_KEYS.map(function (k) { return '<option value="' + k + '"' + (ec.ledK === k ? ' selected' : '') + '>' + REWARD[k] + '</option>'; }).join('') + '<option value="item"' + (ec.ledK === 'item' ? ' selected' : '') + '>道具和卡牌</option></select>' +
      '<select class="gm-mq ec-ld">' + [1, 7, 30, 90].map(function (d) { return '<option value="' + d + '"' + (ec.ledDays === d ? ' selected' : '') + '>最近 ' + d + ' 天</option>'; }).join('') + '</select>' +
      '<button class="tc-btn gm-sm ec-lgo">查詢</button><button class="tc-btn ghost gm-sm ec-lcsv" style="margin-left:auto">⬇ 匯出 CSV</button></div>' +
      '<p class="tc-tip">每一筆資源增減都有紀錄。「未標示來源」是玩家端沒有標來源的變動（例如還開著舊版網頁）；道具和卡牌的變動在存檔同步時比對出來。GM 調整可以撤銷（玩家已經用掉時不能撤銷）。</p>' +
      (ec.led ? '<div class="tc-table-wrap">' + ecLedRows(ec.led, true) + '</div>' : '<p class="tc-wait">讀取中…</p>');
  }
  function ecLedgerBind(b) {
    b.querySelector('.ec-lgo').onclick = function () { ec.ledName = b.querySelector('.ec-lname').value.trim(); ec.ledK = b.querySelector('.ec-lk').value; ec.ledDays = +b.querySelector('.ec-ld').value; ec.led = null; paintEcon(); };
    b.querySelectorAll('[data-undo]').forEach(function (x) { x.onclick = function () { ecUndo(x.dataset.undo, paintEcon); }; });
    b.querySelector('.ec-lcsv').onclick = function () {
      csvDown('資源紀錄', [['時間', '玩家', '資源', '變動', '來源', '變動後餘額', '交易編號', '備註']].concat((ec.led || []).map(function (x) { return [tstr(x.at), x.name, ecName(x.k), x.d, x.src, x.bal, x.tx, x.note]; })));
    };
  }

  /* 經濟儀表板 */
  function ecDashHtml() {
    var j = ec.j, t = {}; (j.today || []).forEach(function (x) { t[x.k] = x; });
    var srcRows = function (L) {
      return L.length ? L.map(function (x) { return '<tr><td>' + esc(ecName(x.k)) + '</td><td>' + esc(x.src) + '</td><td class="ec-num ec-up">' + (x.plus ? '+' + fmt(x.plus) : '') + '</td><td class="ec-num ec-dn">' + (x.minus ? '−' + fmt(x.minus) : '') + '</td><td class="ec-num">' + x.n + '</td></tr>'; }).join('')
        : '<tr><td colspan="5" class="tc-tip">還沒有紀錄</td></tr>';
    };
    var shopName = function (w) { var p = String(w).split('｜'); return p[0] + '・' + ecName(p[1] || '') + (p[2] ? ' ×' + p[2] : ''); };
    return '<div class="gm-kpis">' + EC_KEYS.map(function (k) { return kpi(EC_IC[k], SRV() + REWARD[k], j.totals[k] || 0); }).join('') + kpi('🃏', SRV() + '卡牌（' + j.cards.players + ' 人）', j.cards.total) + kpi('🤝', '今日交易所成交', j.market.today + ' 筆') + '</div>' +
      '<div class="tc-cols"><section class="tc-sec"><h5>📅 今日產出與消耗</h5><table class="tc-table"><thead><tr><th>資源</th><th>產出</th><th>消耗</th><th>淨變化</th></tr></thead><tbody>' +
      EC_KEYS.map(function (k) { var x = t[k] || { plus: 0, minus: 0 }; return '<tr><td>' + REWARD[k] + '</td><td class="ec-num ec-up">+' + fmt(x.plus) + '</td><td class="ec-num ec-dn">−' + fmt(x.minus) + '</td><td class="ec-num">' + fmt(x.plus - x.minus) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<h5>🤝 交易所</h5><p>今天 ' + j.market.today + ' 筆（' + fmt(j.market.todayTotal) + ' 金幣）・最近 7 天 ' + j.market.week + ' 筆（' + fmt(j.market.weekTotal) + ' 金幣，手續費 ' + fmt(j.market.fee) + '）</p></section>' +
      '<section class="tc-sec"><h5>⚠️ 異常資源提醒<small>最近 7 天</small></h5><div class="tc-table-wrap ec-scroll"><table class="tc-table"><thead><tr><th>時間</th><th>玩家</th><th>內容</th><th>原因</th></tr></thead><tbody>' +
      (j.odd.length ? j.odd.map(function (x) { return '<tr><td>' + tstr(x.at) + '</td><td>' + esc(x.name) + '</td><td><small>' + esc(x.what) + '</small></td><td>' + esc(x.why) + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="tc-tip">沒有異常 👍</td></tr>') +
      '</tbody></table></div></section></div>' +
      '<div class="tc-cols"><section class="tc-sec"><h5>💰 資源來源排行<small>最近 7 天・哪裡發出／用掉最多</small></h5><div class="tc-table-wrap ec-scroll"><table class="tc-table"><thead><tr><th>資源</th><th>來源</th><th>產出</th><th>消耗</th><th>筆數</th></tr></thead><tbody>' + srcRows(j.sources) + '</tbody></table></div></section>' +
      '<section class="tc-sec"><h5>🛍️ 商品銷售排行<small>最近 7 天</small></h5><div class="tc-table-wrap ec-scroll"><table class="tc-table"><thead><tr><th>商品</th><th>賣出</th><th>次數</th><th>營收</th></tr></thead><tbody>' +
      (j.shop.length ? j.shop.map(function (x) { return '<tr><td>' + esc(shopName(x.what)) + '</td><td>' + fmt(x.q) + '</td><td>' + x.n + '</td><td>' + fmt(x.cost) + ' ' + esc(x.cur) + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="tc-tip">還沒有銷售</td></tr>') +
      '</tbody></table></div></section></div><p class="tc-tip">卡牌稀有度統計、公會資金會在之後的版本加入（公會系統開放後）。</p>';
  }

  /* ----- 在線監控 ----- */
  var onm = { j: null, q: '', cls: '', only: false, t: 0, err: '' };
  var ONST = { on: ['在線', '#2fbf71'], study: ['英文學習中', '#2f8ff0'], battle: ['冒險中', '#e5484d'], shop: ['商店購物中', '#9b5de5'], guild: ['公會活動中', '#d4a72c'], away: ['暫時離開', '#f08c2e'], off: ['離線', '#9a94ad'] };
  function onDur(s) { s = Math.round(s || 0); if (s < 60) return s ? s + ' 秒' : '—'; var m = Math.floor(s / 60); return m < 60 ? m + ' 分' : Math.floor(m / 60) + ' 時 ' + (m % 60) + ' 分'; }
  function onAgo(t) { if (!t) return '—'; var s = Math.round((Date.now() - t) / 1000); return s < 60 ? '剛剛' : s < 3600 ? Math.floor(s / 60) + ' 分鐘前' : s < 86400 ? Math.floor(s / 3600) + ' 小時前' : tstr(t); }
  function onTag(s) { var x = ONST[s] || ONST.on; return '<span class="gm-onst" style="--c:' + x[1] + '"><i></i>' + x[0] + '</span>'; }
  function onTick() { // 開著在線監控時每 15 秒自動更新
    clearInterval(onm.t);
    onm.t = setInterval(function () { var ov = el('tcOv'); if (!ov || ov.hidden || tc.tab !== 'online') return clearInterval(onm.t); if (!document.hidden) onLoad(); }, 15000);
  }
  function onLoad() {
    return call('adminOnline', {}).then(function (j) { onm.j = j; onm.err = ''; if (tc.tab === 'online') paintOnline(true); })
      .catch(function (e) { onm.err = e.message; if (tc.tab === 'online') paintOnline(true); });
  }
  function paintOnline(fromLoad) {
    if (!fromLoad) { onLoad(); onTick(); }
    if (!onm.j) return tcBody(onm.err ? '<p class="tc-err">⚠️ ' + esc(onm.err) + '</p>' : '<p class="tc-wait">讀取在線資料中…</p>');
    var j = onm.j, s = j.stats, act = document.activeElement, keepQ = act && act.classList.contains('on-q');
    var pk = s.peak && s.peak.n ? s.peak.n + ' 人' : '—', pd = s.peakDay && s.peakDay.n ? s.peakDay.n + ' 人' : '—';
    var PL = j.players.filter(function (p) { return (!onm.only || p.st !== 'off') && (!onm.cls || (p.cls || '（未分班）') === onm.cls) && (!onm.q || (p.name + ' ' + p.charName + ' ' + p.cls).toLowerCase().indexOf(onm.q.toLowerCase()) >= 0); });
    var maxOn = Math.max.apply(null, [1].concat(j.classes.map(function (c) { return c.total; })));
    tcBody('<div class="gm-kpis">' + kpi('🟢', SRV() + '在線', s.on) + kpi('👥', isT() ? '班上學生' : '註冊玩家', s.reg) + kpi('📅', '今日登入', s.login) +
      kpi('🏔️', '歷史最高在線', pk) + kpi('📈', '今天最高在線', pd) +
      kpi('📖', '英文學習中', s.study) + kpi('⚔️', '冒險中', s.battle) + kpi('🛍️', '商店購物中', s.shop) + kpi('💤', '暫時離開', s.away) + '</div>' +
      '<div class="tc-bar"><span class="tc-tip">' + (s.peak && s.peak.at ? '歷史最高 ' + s.peak.n + ' 人在 ' + tstr(s.peak.at) + '・' : '') + '每 15 秒自動更新（最後更新 ' + new Date().toTimeString().slice(0, 8) + '）・心跳每 ' + j.beat + ' 秒・超過 ' + j.off + ' 秒沒心跳算離線・同一帳號多個分頁只算 1 人・管理員和隱身的 GM 不算在內</span>' +
      '<button class="tc-btn ghost gm-sm on-re" style="margin-left:auto">↻ 重新讀取</button><button class="tc-btn ghost gm-sm on-csv">⬇ 匯出 CSV</button></div>' +
      '<div class="tc-cols gm-oncols"><section class="tc-sec"><h5>🏫 各班級在線</h5><table class="tc-table gm-oncls"><thead><tr><th>班級</th><th>在線／人數</th><th></th><th>學習中</th><th>戰鬥中</th></tr></thead><tbody>' +
      j.classes.map(function (c) { return '<tr><td><b>' + esc(c.cls) + '</b></td><td>' + c.on + ' / ' + c.total + '</td><td><span class="gm-onbar"><i style="width:' + Math.round(c.total / maxOn * 100) + '%"><b style="width:' + (c.total ? Math.round(c.on / c.total * 100) : 0) + '%"></b></i></span></td><td>' + c.study + '</td><td>' + c.battle + '</td></tr>'; }).join('') +
      (j.classes.length ? '' : '<tr><td colspan="5" class="tc-tip">還沒有玩家</td></tr>') + '</tbody></table></section>' +
      '<section class="tc-sec"><h5>👑 GM 狀態<small>隱身的 GM 玩家看不到</small></h5>' + (j.gms.length ? '<table class="tc-table"><thead><tr><th>顯示名稱</th><th>狀態</th><th>在遊戲裡</th></tr></thead><tbody>' +
      j.gms.map(function (g) { return '<tr><td><b>GM・' + esc(g.disp) + '</b></td><td>' + esc({ public: '公開上線', hidden: '隱身模式', event: '活動主持', teach: '教學模式', maint: '維護模式', off: '離線' }[g.st] || g.st) + '</td><td>' + (g.online ? '🟢 在線' : '⚪ 不在') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="tc-tip">還沒有 GM 進過遊戲</p>') + '</section></div>' +
      '<section class="tc-sec"><h5>🧑‍🎓 玩家活動<small>今日有效時間：只算有在操作的時間，超過 2 分鐘沒有動作或切到別的視窗就不算（掛機不算）</small></h5>' +
      '<div class="tc-bar"><input class="gm-mq on-q" placeholder="🔍 搜尋帳號、角色、班級" value="' + esc(onm.q) + '"><select class="gm-mq on-cls"><option value="">全部班級</option>' + j.classes.map(function (c) { return '<option' + (onm.cls === c.cls ? ' selected' : '') + '>' + esc(c.cls) + '</option>'; }).join('') + '</select>' +
      '<label class="gm-ck"><input type="checkbox" class="on-only"' + (onm.only ? ' checked' : '') + '> 只看在線</label><span class="tc-tip">' + PL.length + ' 人</span></div>' +
      '<div class="tc-table-wrap"><table class="tc-table gm-onpl"><thead><tr><th>玩家</th><th>班級</th><th>等級</th><th>狀態</th><th>分頁</th><th>最後活動</th><th>今日在線</th><th>今日學習</th><th>今日戰鬥</th><th>今日登入</th></tr></thead><tbody>' +
      PL.map(function (p) { return '<tr class="' + (p.st === 'off' ? 'off' : '') + '"><td><b>' + esc(p.name) + '</b><br><small>' + esc(p.charName) + '</small></td><td>' + esc(p.cls || '—') + '</td><td>' + p.lv + '</td><td>' + onTag(p.st) + (p.pub ? '' : '<br><small title="玩家設定不公開正在做什麼（其他玩家只看到「在線」）">🔒 不公開</small>') + '</td><td>' + (p.tabs || '—') + '</td><td>' + onAgo(p.la) + '</td><td>' + onDur(p.today.on) + '</td><td>' + onDur(p.today.study) + '</td><td>' + onDur(p.today.battle) + '</td><td>' + (p.login ? '✔' : '') + '</td></tr>'; }).join('') +
      (PL.length ? '' : '<tr><td colspan="10" class="tc-tip">沒有符合的玩家</td></tr>') + '</tbody></table></div></section>');
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelector('.on-re').onclick = function () { onLoad(); };
    var q = body.querySelector('.on-q'); q.oninput = function () { onm.q = q.value; paintOnline(true); };
    if (keepQ) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    body.querySelector('.on-cls').onchange = function () { onm.cls = this.value; paintOnline(true); };
    body.querySelector('.on-only').onchange = function () { onm.only = this.checked; paintOnline(true); };
    body.querySelector('.on-csv').onclick = function () {
      csvDown('在線監控', [['帳號', '角色', '班級', '等級', '狀態', '分頁數', '最後活動', '今日在線（分）', '今日學習（分）', '今日戰鬥（分）', '今日登入']].concat(PL.map(function (p) {
        return [p.name, p.charName, p.cls, p.lv, (ONST[p.st] || ONST.on)[0], p.tabs, p.la ? tstr(p.la) : '', Math.round(p.today.on / 60), Math.round(p.today.study / 60), Math.round(p.today.battle / 60), p.login ? '是' : ''];
      })));
    };
  }

  /* ----- 排行榜（老師看：包含未公開、待審核；審核、分班、稱號、匯出） ----- */
  var rk = { cat: 'level', per: 'all', cls: '', j: null, sel: {} };
  var RK_CATS = [['level', '⭐ 等級榜'], ['cards', '🃏 收藏榜'], ['clear', '🗺️ 通關榜'], ['combo', '⚡ 連擊榜']], RK_PERS = [['all', '總榜'], ['week', '本週'], ['month', '本月']];
  function rkVal(x) {
    if (rk.cat === 'level' && rk.per === 'all') return 'Lv.' + x.v + '（EXP ' + fmt(Math.max(0, x.v2 - (x.v - 1) * 1800)) + '）';
    return (rk.per === 'all' ? '' : '+') + fmt(x.v) + { level: ' EXP', cards: ' 種', clear: ' 關', combo: ' Combo' }[rk.cat];
  }
  function rkState(x) { return x.review ? '<span class="gm-tag warn">' + esc(x.review) + '</span>' : !x.pub ? '<span class="gm-tag">未公開</span>' : '<span class="gm-tag ok">上榜</span>'; }
  function paintRank() {
    if (!rk.j) {
      tcBody('<p class="tc-wait">讀取排行榜中…</p>');
      return call('adminRank', { cat: rk.cat, per: rk.per, cls: rk.cls }).then(function (j) { rk.j = j; paintRank(); })
        .catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
    }
    var j = rk.j, L = j.list || [], P = j.pending || [], PL = j.players || [];
    var btn = function (k, v, t, on) { return '<button type="button" class="tc-btn ' + (on ? '' : 'ghost ') + 'gm-sm" data-' + k + '="' + v + '">' + t + '</button>'; };
    tcBody('<div class="gm-kpis">' + kpi('🏆', '這個榜的人數', L.filter(function (x) { return x.pub && !x.review; }).length) + kpi('⏳', '待審核', P.filter(function (x) { return x.review === '待審核'; }).length) +
      kpi('🏫', '班級', (j.classes || []).length) + kpi('🎁', '上次發獎（週榜・月榜）', (j.paid.week ? j.paid.week.slice(5).replace('-', '/') + ' 週' : '—') + '・' + (j.paid.month ? +j.paid.month.slice(5) + ' 月' : '—')) + '</div>' +
      '<div class="tc-bar gm-rkbar">' + RK_CATS.map(function (c) { return btn('cat', c[0], c[1], rk.cat === c[0]); }).join('') + '<span class="gm-rksep"></span>' +
      RK_PERS.map(function (c) { return btn('per', c[0], c[1], rk.per === c[0]); }).join('') +
      '<select class="gm-mq rk-cls"><option value="">全部班級</option>' + (j.classes || []).map(function (c) { return '<option' + (rk.cls === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<button class="tc-btn ghost gm-sm rk-re">↻ 重新讀取</button><button class="tc-btn ghost gm-sm rk-csv">⬇ 匯出 CSV</button></div>' +
      (P.length ? '<section class="tc-sec gm-rkpend"><h5>⏳ 待審核<small>一次上傳成績進步太多（可能是作弊或資料錯誤），老師確認前不會上榜</small></h5><table class="tc-table"><thead><tr><th>玩家</th><th>狀態</th><th>等級</th><th>卡片種類</th><th>通關</th><th>最高連擊</th><th>時間</th><th></th></tr></thead><tbody>' +
        P.map(function (x) {
          return '<tr data-n="' + esc(x.n) + '"><td><b>' + esc(x.n) + '</b><br><small>' + esc(x.name) + '</small></td><td>' + esc(x.review) + '</td><td>' + x.lv + '</td><td>' + x.cards + '</td><td>' + x.clear + '</td><td>' + x.combo + '</td><td>' + tstr(x.at) + '</td>' +
            '<td><button class="tc-btn gm-sm" data-ok="1">✔ 通過</button>' + (x.review === '待審核' ? ' <button class="tc-btn ghost danger gm-sm" data-ok="0">✖ 不上榜</button>' : '') + ' <button class="tc-btn ghost gm-sm" data-see>看資料</button></td></tr>';
        }).join('') + '</tbody></table></section>' : '') +
      '<div class="tc-cols gm-rkcols"><section class="tc-sec"><h5>🏆 ' + RK_CATS.filter(function (c) { return c[0] === rk.cat; })[0][1].slice(2) + '・' + RK_PERS.filter(function (c) { return c[0] === rk.per; })[0][1] + (rk.cls ? '・' + esc(rk.cls) : '') +
      '<small>' + (rk.per === 'all' ? '累計成績' : rk.per === 'week' ? '這一週（' + esc(j.key) + ' 起）的進步' : '這個月（' + esc(j.key) + '）的進步') + '；灰色的不會出現在玩家看到的排行榜</small></h5>' +
      '<table class="tc-table gm-rank"><thead><tr><th>名次</th><th>玩家</th><th>班級</th><th>稱號</th><th>成績</th><th>狀態</th></tr></thead><tbody>' +
      L.map(function (x) { return '<tr class="' + (x.pub && !x.review ? '' : 'off') + '"><td><b>' + x.r + '</b></td><td><b>' + esc(x.n) + '</b><br><small>' + esc(x.name) + '</small></td><td>' + esc(x.cls || '—') + '</td><td>' + esc(x.title || '') + '</td><td>' + rkVal(x) + '</td><td>' + rkState(x) + '</td></tr>'; }).join('') +
      (L.length ? '' : '<tr><td colspan="6" class="tc-tip">這個榜還沒有成績（玩家上傳存檔後就會出現）</td></tr>') + '</tbody></table></section>' +
      '<section class="tc-sec"><h5>🏫 分班與稱號<small>勾選玩家後設定；班級空白＝取消分班</small></h5>' +
      '<div class="tc-bar"><input class="gm-mq rk-q" placeholder="🔍 搜尋玩家"><label class="gm-ck"><input type="checkbox" class="rk-all"> 全選</label></div>' +
      '<div class="gm-rkset"><input class="gm-mq rk-cv" list="rkClsList" placeholder="班級名稱，例如 三年甲班" maxlength="20"><button class="tc-btn gm-sm rk-setc">設定班級</button>' +
      '<input class="gm-mq rk-tv" placeholder="稱號（空白＝拿掉）" maxlength="24"><button class="tc-btn ghost gm-sm rk-sett">設定稱號</button></div>' +
      '<datalist id="rkClsList">' + (j.classes || []).map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
      '<div class="gm-rkpl"><table class="tc-table"><thead><tr><th></th><th>玩家</th><th>班級</th><th>稱號</th><th>狀態</th></tr></thead><tbody>' +
      PL.map(function (p) { return '<tr data-n="' + esc(p.n) + '" data-q="' + esc((p.n + ' ' + p.name + ' ' + p.cls).toLowerCase()) + '"><td><input type="checkbox" class="rk-ck"' + (rk.sel[p.n] ? ' checked' : '') + '></td><td><b>' + esc(p.n) + '</b>' + (p.name ? '<br><small>' + esc(p.name) + '</small>' : '') + '</td><td>' + esc(p.cls || '—') + '</td><td>' + esc(p.title || '') + '</td><td>' + rkState(p) + '</td></tr>'; }).join('') +
      (PL.length ? '' : '<tr><td colspan="5" class="tc-tip">還沒有玩家</td></tr>') + '</tbody></table></div></section></div>');
    var body = el('tcOv').querySelector('.tc-body'), reload = function () { rk.j = null; paintRank(); };
    body.querySelectorAll('[data-cat]').forEach(function (b) { b.onclick = function () { rk.cat = b.dataset.cat; reload(); }; });
    body.querySelectorAll('[data-per]').forEach(function (b) { b.onclick = function () { rk.per = b.dataset.per; reload(); }; });
    body.querySelector('.rk-cls').onchange = function () { rk.cls = this.value; reload(); };
    body.querySelector('.rk-re').onclick = reload;
    body.querySelector('.rk-csv').onclick = function () {
      csvDown('排行榜_' + RK_CATS.filter(function (c) { return c[0] === rk.cat; })[0][1].slice(2) + '_' + RK_PERS.filter(function (c) { return c[0] === rk.per; })[0][1] + (rk.cls ? '_' + rk.cls : ''),
        [['名次', '帳號', '角色', '班級', '稱號', '成績', '等級', '卡片種類', '通關數', '最高連擊', '狀態']].concat(L.map(function (x) {
          return [x.r, x.n, x.name, x.cls, x.title, rkVal(x), x.lv, x.cards, x.clear, x.combo, x.review || (x.pub ? '上榜' : '未公開')];
        })));
    };
    body.querySelectorAll('[data-ok]').forEach(function (b) {
      b.onclick = function () {
        var n = b.closest('tr').dataset.n, ok = b.dataset.ok === '1', why = prompt((ok ? '通過審核：' : '不讓 ') + n + (ok ? '' : ' 上榜') + '\n原因（可以不填）', '');
        if (why === null) return;
        b.disabled = true;
        call('adminRankReview', { name: n, ok: ok, reason: why }).then(function () { toast(ok ? '已通過，' + n + ' 會出現在排行榜' : '已設定 ' + n + ' 不上榜'); reload(); }).catch(function (e) { alert(e.message); b.disabled = false; });
      };
    });
    body.querySelectorAll('[data-see]').forEach(function (b) { b.onclick = function () { var n = b.closest('tr').dataset.n; tc.tab = 'players'; tcPaint(); if (typeof openPlayer === 'function') openPlayer(n); }; });
    var q = body.querySelector('.rk-q'), rowsP = body.querySelectorAll('.gm-rkpl tr[data-n]');
    q.oninput = function () { var v = q.value.trim().toLowerCase(); rowsP.forEach(function (r) { r.hidden = !!v && r.dataset.q.indexOf(v) < 0; }); };
    body.querySelectorAll('.rk-ck').forEach(function (c) { c.onchange = function () { rk.sel[c.closest('tr').dataset.n] = c.checked; }; });
    body.querySelector('.rk-all').onchange = function () { var on = this.checked; rowsP.forEach(function (r) { if (r.hidden) return; r.querySelector('.rk-ck').checked = on; rk.sel[r.dataset.n] = on; }); };
    var picked = function () { return Object.keys(rk.sel).filter(function (n) { return rk.sel[n]; }); };
    var doSet = function (data, what) {
      var ns = picked(); if (!ns.length) return alert('請先勾選玩家');
      call('adminRankSet', Object.assign({ names: ns }, data)).then(function (j2) { toast('已設定 ' + j2.names.length + ' 位玩家的' + what); rk.sel = {}; reload(); }).catch(function (e) { alert(e.message); });
    };
    body.querySelector('.rk-setc').onclick = function () { doSet({ cls: body.querySelector('.rk-cv').value }, '班級'); };
    body.querySelector('.rk-sett').onclick = function () { doSet({ title: body.querySelector('.rk-tv').value }, '稱號'); };
  }
  /* ----- 排行榜獎勵中心：自動結算發獎（雲端排程）、立即發放、紀錄補發、限定稱號 ----- */
  var rw = { j: null, cfg: null, tab: 'reward', cat: 'all', log: { q: '', st: '', cat: '' }, pv: null, pvKey: '',
    form: { cat: 'all', per: 'week', which: 'prev', scope: '', kind: 'settle', lo: 1, hi: 3, custom: false, rw: [] },
    date: { name: '', at: '', cat: 'all', per: 'week', scope: '' } };
  var RW_TABS = [['reward', '🎁 獎勵設定'], ['auto', '⏰ 自動發放'], ['date', '📅 指定日期'], ['now', '⚡ 立即發放'], ['log', '📜 發放紀錄'], ['title', '👑 限定稱號']];
  var RW_MODES = [['weekly', '每週'], ['monthly', '每月'], ['daily', '每日'], ['interval', '自訂週期'], ['date', '指定日期'], ['paused', '暫停發放']];
  var RW_TYPE = { auto: '自動結算', manual: '立即結算', extra: '額外活動' };
  function rwdCatZh(c) { var x = RK_CATS.filter(function (y) { return y[0] === c; })[0]; return x ? x[1].slice(2) : c; }
  function rwdScopeOpts(sel) {
    return '<option value="">全部玩家</option><option value="each"' + (sel === 'each' ? ' selected' : '') + '>所有班級分別結算</option>' +
      ((rw.j && rw.j.classes) || []).map(function (cc) { return '<option value="' + esc(cc) + '"' + (sel === cc ? ' selected' : '') + '>只算 ' + esc(cc) + '</option>'; }).join('');
  }
  function rwdCardOpts(sel) { return (window.CG && CG.cardList ? CG.cardList() : []).map(function (cd) { return '<option value="card:' + cd.id + '"' + (sel === 'card:' + cd.id ? ' selected' : '') + '>' + esc(cd.zh) + '</option>'; }).join(''); }
  function rwdKindOf(r) { return r.k === 'title' ? 'title' : /^card:/.test(r.k) ? 'card' : REWARD[r.k] ? 'cur' : 'item'; }
  function rwdRwRows(arr) {
    return (arr || []).map(function (r, i) {
      var kd = rwdKindOf(r);
      return '<div class="gm-rwrow" data-i="' + i + '"><select class="gm-mq rk-kd">' +
        [['cur', '貨幣'], ['item', '道具'], ['card', '卡片'], ['title', '限定稱號']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === kd ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
        (kd === 'cur' ? '<select class="gm-mq rk-kk">' + Object.keys(REWARD).map(function (k) { return '<option value="' + k + '"' + (k === r.k ? ' selected' : '') + '>' + REWARD[k] + '</option>'; }).join('') + '</select>'
          : kd === 'item' ? '<select class="gm-mq rk-kk">' + itemOptions(r.k) + '</select>'
          : kd === 'card' ? '<select class="gm-mq rk-kk">' + rwdCardOpts(r.k) + '</select>'
          : '<input class="gm-mq rk-tt" placeholder="稱號名稱" value="' + esc(r.t || '') + '" maxlength="24">') +
        (kd === 'title' ? '' : '<input type="number" min="1" class="gm-mq gm-num rk-nn" value="' + (r.n || 1) + '">') +
        '<button type="button" class="tc-btn ghost danger gm-sm rk-del">✕</button></div>';
    }).join('');
  }
  function rwdBindRw(host, arr, rerender) { // 獎勵編輯器：綁在目前的陣列上，改完重畫
    host.querySelectorAll('.gm-rwrow').forEach(function (row) {
      var i = +row.dataset.i, r = arr[i]; if (!r) return;
      row.querySelector('.rk-kd').onchange = function () {
        var kd = this.value;
        arr[i] = kd === 'title' ? { k: 'title', t: '', n: 1 } : kd === 'card' ? { k: 'card:1', n: 1 } : kd === 'item' ? { k: 'exp_s', n: 1 } : { k: 'starGem', n: 100 };
        rerender();
      };
      var kk = row.querySelector('.rk-kk'); if (kk) kk.onchange = function () { r.k = this.value; };
      var tt = row.querySelector('.rk-tt'); if (tt) tt.oninput = function () { r.t = this.value; };
      var nn = row.querySelector('.rk-nn'); if (nn) nn.onchange = function () { r.n = Math.max(1, Math.floor(+this.value) || 1); };
      row.querySelector('.rk-del').onclick = function () { arr.splice(i, 1); rerender(); };
    });
  }
  function rwdTbl(per) { var cc = rw.cfg.cats[rw.cat]; return rw.cat !== 'all' && cc && Array.isArray(cc[per]) ? cc[per] : rw.cfg.rewards[per]; }
  function rwdSchedPrm(s) { // 排程的細節欄位（依模式不同）
    var hm = '<input type="time" class="gm-mq s-at" value="' + esc(s.at || '00:00') + '">';
    if (s.mode === 'weekly') return '每週<select class="gm-mq s-dow">' + [['1', '一'], ['2', '二'], ['3', '三'], ['4', '四'], ['5', '五'], ['6', '六'], ['0', '日']].map(function (x) { return '<option value="' + x[0] + '"' + (+x[0] === (+s.dow || 0) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' + hm;
    if (s.mode === 'monthly') return '每月 <input type="number" min="1" max="28" class="gm-mq gm-num s-dom" value="' + (s.dom || 1) + '"> 日' + hm;
    if (s.mode === 'interval') return '每隔 <input type="number" min="1" class="gm-mq gm-num s-days" value="' + (s.days || 3) + '"> 天' + hm;
    if (s.mode === 'date') return '<input type="date" class="gm-mq s-date" value="' + esc(s.date || '') + '">' + hm;
    if (s.mode === 'daily') return '每天' + hm;
    return '（已暫停）';
  }
  function rwdSchedPer(s) {
    if (s.mode === 'weekly' || s.mode === 'monthly' || s.mode === 'paused') return '';
    return '<select class="gm-mq s-per" title="用哪個榜的獎勵表和排名">' + [['week', '週榜'], ['month', '月榜'], ['all', '總榜']].map(function (x) { return '<option value="' + x[0] + '"' + (s.per === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>';
  }
  function paintRwd() {
    if (!rw.j) {
      tcBody('<p class="tc-wait">讀取排行榜獎勵設定中…</p>');
      return call('adminRwd').then(function (j) { rw.j = j; rw.cfg = j.cfg; paintRwd(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
    }
    var j = rw.j;
    tcBody('<div class="tc-bar">' + RW_TABS.map(function (t) { return '<button type="button" class="tc-btn ' + (rw.tab === t[0] ? '' : 'ghost ') + 'gm-sm" data-rt="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '<span class="gm-rksep"></span><span class="tc-tip">雲端排程：' + (j.auto ? '<b style="color:#2e9e5b">🟢 執行中</b>' : '<b style="color:#c0392b">⚪ 未啟用</b>') + '（每 10 分鐘檢查・台灣時間）</span>' +
      '<button type="button" class="tc-btn ghost gm-sm rwd-re" style="margin-left:auto">↻ 重新整理</button></div>' + rwdBody());
    rwdBind();
  }
  function rwdBody() {
    var c = rw.cfg, j = rw.j, h = '';
    if (rw.tab === 'reward') {
      var cats = [['all', '🌐 全部榜共用']].concat(RK_CATS);
      h += '<div class="tc-bar">' + cats.map(function (x) { return '<button type="button" class="tc-btn ' + (rw.cat === x[0] ? '' : 'ghost ') + 'gm-sm" data-rc="' + x[0] + '">' + (x[0] === 'all' ? x[1] : x[1]) + '</button>'; }).join('') + '</div>';
      if (rw.cat !== 'all') {
        var cc = c.cats[rw.cat] || {};
        h += '<div class="tc-bar"><label class="gm-ck"><input type="checkbox" class="r-caton"' + (cc.on !== false ? ' checked' : '') + '> 自動發放包含' + rwdCatZh(rw.cat) + '</label>' +
          '<label class="gm-ck"><input type="checkbox" class="r-catown"' + (cc.week || cc.month ? ' checked' : '') + '> 這個榜用自己的獎勵表</label></div>';
      }
      if (rw.cat === 'all' || (c.cats[rw.cat] && (c.cats[rw.cat].week || c.cats[rw.cat].month))) {
        h += ['week', 'month'].map(function (per) {
          var own = rw.cat === 'all' || Array.isArray(c.cats[rw.cat][per]);
          return '<section class="tc-sec"><h5>' + (per === 'week' ? '🗓 週榜獎勵' : '👑 月榜獎勵') + '<small>名次區間可新增；同一名次可放多種獎勵</small></h5>' +
            (own ? '<table class="tc-table"><thead><tr><th style="width:150px">名次區間</th><th>獎勵內容</th><th style="width:44px"></th></tr></thead><tbody data-per="' + per + '">' +
              rwdTbl(per).map(function (t, i) {
                return '<tr data-i="' + i + '"><td><input type="number" min="1" class="gm-mq gm-num r-lo" value="' + (+t.lo || 1) + '"> ～ <input type="number" min="1" class="gm-mq gm-num r-hi" value="' + (+t.hi || 1) + '"></td>' +
                  '<td><div class="gm-rwl" data-i="' + i + '">' + rwdRwRows(t.rw) + '</div><button type="button" class="tc-btn ghost gm-sm r-addrw">＋ 獎勵</button></td>' +
                  '<td><button type="button" class="tc-btn ghost danger gm-sm r-del">✕</button></td></tr>';
              }).join('') + '</tbody></table><button type="button" class="tc-btn ghost gm-sm r-addrow" data-per="' + per + '">＋ 新增名次區間</button>'
              : '<p class="tc-tip">跟著「全部榜共用」的設定（勾上面的選項來自訂這個榜）。</p>') + '</section>';
        }).join('');
      } else h += '<p class="tc-tip gm-pad">這個榜目前跟著「全部榜共用」的獎勵表發放。</p>';
      h += '<section class="tc-sec"><h5>✉️ 獎勵信範本<small>佔位符：{name} 玩家名、{cat} 榜名、{per} 週榜/月榜、{r} 名次、{period} 期間、{titleTxt} 稱號</small></h5>' +
        '<input class="gm-mq r-tplt" style="width:100%" value="' + esc(c.tpl.title) + '" maxlength="60"><textarea class="gm-mq r-tplb" rows="5" style="width:100%">' + esc(c.tpl.body) + '</textarea></section>' +
        '<div class="tc-bar"><button type="button" class="tc-btn rwd-save">💾 儲存設定</button></div>';
    } else if (rw.tab === 'auto') {
      h += '<section class="tc-sec"><h5>⚙️ 全域設定</h5><div class="tc-bar">' +
        '<label>發放方式 <select class="gm-mq r-method"><option value="mail"' + (c.method !== 'wallet' ? ' selected' : '') + '>遊戲信箱領取</option><option value="wallet"' + (c.method === 'wallet' ? ' selected' : '') + '>貨幣自動入帳</option></select></label>' +
        '<label class="gm-ck"><input type="checkbox" class="r-multi"' + (c.allowMulti !== false ? ' checked' : '') + '> 同一玩家可同時領多種榜的獎勵</label>' +
        '<label>最低參與成績 <input type="number" min="0" class="gm-mq gm-num r-minv" value="' + (+c.minV || 0) + '"></label>' +
        '<button type="button" class="tc-btn gm-sm rwd-trig" data-on="' + (j.auto ? '0' : '1') + '">' + (j.auto ? '⏸ 停用雲端排程' : '▶ 啟用雲端排程') + '</button></div>' +
        '<p class="tc-tip">「每週／每月」會結算已結束的上一期成績；「每日／自訂週期／指定日期」結算當期即時排名快照。就算 GM 沒開網頁，雲端排程也會自動執行。</p></section>';
      h += '<section class="tc-sec"><h5>⏰ 發放排程<small>每一列一個排程，儲存後立即生效</small></h5>' +
        '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>啟用</th><th>排程名稱</th><th>排行榜</th><th>範圍</th><th>發放週期</th><th>結算</th><th>下次發放</th><th></th></tr></thead><tbody>' +
        c.sched.map(function (s, i) {
          return '<tr data-i="' + i + '"><td><input type="checkbox" class="s-on"' + (s.on !== false && s.mode !== 'paused' ? ' checked' : '') + '></td>' +
            '<td><input class="gm-mq s-name" value="' + esc(s.name || '') + '" maxlength="20"></td>' +
            '<td><select class="gm-mq s-cat"><option value="all">全部榜</option>' + RK_CATS.map(function (x) { return '<option value="' + x[0] + '"' + (s.cat === x[0] ? ' selected' : '') + '>' + x[1].slice(2) + '</option>'; }).join('') + '</select></td>' +
            '<td><select class="gm-mq s-scope">' + rwdScopeOpts(s.scope) + '</select></td>' +
            '<td><select class="gm-mq s-mode">' + RW_MODES.map(function (x) { return '<option value="' + x[0] + '"' + (s.mode === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select> ' + rwdSchedPrm(s) + '</td>' +
            '<td>' + rwdSchedPer(s) + '</td>' +
            '<td>' + (j.next[i] ? tstr(j.next[i]) : '—') + (s.last ? '<br><small>上次 ' + tstr(s.last) + '</small>' : '') + '</td>' +
            '<td><button type="button" class="tc-btn ghost gm-sm s-pv" title="預覽這個排程會發給誰">👁</button> <button type="button" class="tc-btn ghost danger gm-sm s-del">✕</button></td></tr>';
        }).join('') + '</tbody></table></div><button type="button" class="tc-btn ghost gm-sm s-add">＋ 新增排程</button></section>' +
        '<div class="tc-bar"><button type="button" class="tc-btn rwd-save">💾 儲存設定</button></div>';
    } else if (rw.tab === 'date') {
      var d = rw.date;
      h += '<section class="tc-sec"><h5>📅 指定日期發放<small>到指定的日期時間發一次（台灣時間），發完自動停用</small></h5>' +
        '<div class="tc-bar"><input class="gm-mq d-name" placeholder="排程名稱，例如 聖誕節特別發放" maxlength="20" value="' + esc(d.name) + '" style="min-width:220px">' +
        '<input type="datetime-local" class="gm-mq d-at" value="' + esc(d.at) + '"></div>' +
        '<div class="tc-bar"><select class="gm-mq d-cat"><option value="all">全部榜</option>' + RK_CATS.map(function (x) { return '<option value="' + x[0] + '"' + (d.cat === x[0] ? ' selected' : '') + '>' + x[1].slice(2) + '</option>'; }).join('') + '</select>' +
        '<select class="gm-mq d-scope">' + rwdScopeOpts(d.scope) + '</select>' +
        '<select class="gm-mq d-per"><option value="week"' + (d.per === 'week' ? ' selected' : '') + '>用週榜獎勵表・當週排名</option><option value="month"' + (d.per === 'month' ? ' selected' : '') + '>用月榜獎勵表・當月排名</option><option value="all"' + (d.per === 'all' ? ' selected' : '') + '>用週榜獎勵表・總榜排名</option></select>' +
        '<button type="button" class="tc-btn d-add">＋ 建立排程</button></div></section>';
      var ds = c.sched.map(function (s, i) { return { s: s, i: i }; }).filter(function (x) { return x.s.mode === 'date'; });
      h += '<section class="tc-sec"><h5>📋 已設定的指定日期排程</h5><table class="tc-table"><thead><tr><th>啟用</th><th>名稱</th><th>發放時間</th><th>排行榜</th><th>範圍</th><th>獎勵表</th><th></th></tr></thead><tbody>' +
        (ds.length ? ds.map(function (x) {
          var s = x.s; return '<tr data-i="' + x.i + '"><td><input type="checkbox" class="s-on"' + (s.on !== false ? ' checked' : '') + '></td><td>' + esc(s.name) + '</td><td>' + esc(s.date) + ' ' + esc(s.at) + '</td><td>' + (s.cat === 'all' ? '全部榜' : rwdCatZh(s.cat)) + '</td><td>' + (s.scope === 'each' ? '各班分別' : s.scope || '全部玩家') + '</td><td>' + (s.per === 'month' ? '月榜' : '週榜') + '</td>' +
            '<td><button type="button" class="tc-btn ghost danger gm-sm s-del">✕ 刪除</button></td></tr>';
        }).join('') : '<tr><td colspan="7" class="tc-tip">還沒有指定日期的排程</td></tr>') + '</tbody></table></section>';
    } else if (rw.tab === 'now') {
      var f = rw.form;
      h += '<section class="tc-sec"><h5>⚡ 立即發放<small>先預覽名單和獎勵總量，確認後批次發放</small></h5>' +
        '<div class="tc-bar"><select class="gm-mq n-cat"><option value="all">全部榜</option>' + RK_CATS.map(function (x) { return '<option value="' + x[0] + '"' + (f.cat === x[0] ? ' selected' : '') + '>' + x[1].slice(2) + '</option>'; }).join('') + '</select>' +
        '<select class="gm-mq n-per"><option value="week"' + (f.per === 'week' ? ' selected' : '') + '>週榜</option><option value="month"' + (f.per === 'month' ? ' selected' : '') + '>月榜</option><option value="all"' + (f.per === 'all' ? ' selected' : '') + '>總榜</option></select>' +
        (f.per !== 'all' ? '<select class="gm-mq n-which"><option value="prev"' + (f.which === 'prev' ? ' selected' : '') + '>上一期（已結束）</option><option value="cur"' + (f.which === 'cur' ? ' selected' : '') + '>當期即時排名</option></select>' : '') +
        '<select class="gm-mq n-scope">' + rwdScopeOpts(f.scope) + '</select>' +
        '<select class="gm-mq n-kind"><option value="settle"' + (f.kind === 'settle' ? ' selected' : '') + '>正式結算（同期不重複）</option><option value="extra"' + (f.kind === 'extra' ? ' selected' : '') + '>額外活動獎勵</option></select></div>' +
        '<div class="tc-bar"><label>名次區間 <input type="number" min="1" class="gm-mq gm-num n-lo" value="' + f.lo + '"> ～ <input type="number" min="1" class="gm-mq gm-num n-hi" value="' + f.hi + '"></label>' +
        '<label class="gm-ck"><input type="checkbox" class="n-custom"' + (f.custom ? ' checked' : '') + '> 使用自訂獎勵（不勾＝照獎勵設定表發）</label></div>' +
        (f.custom ? '<div class="gm-rwl n-rwl">' + rwdRwRows(f.rw) + '</div><button type="button" class="tc-btn ghost gm-sm n-addrw">＋ 獎勵</button>' : '') +
        '<div class="tc-bar"><button type="button" class="tc-btn ghost n-pv">👁 預覽發放名單</button><button type="button" class="tc-btn n-go"' + (rw.pv ? '' : ' disabled') + '>✅ 確認發放（' + (rw.pv ? rw.pv.length : 0) + ' 位）</button></div>' +
        (rw.pv ? '<p class="tc-tip">預覽結算期間：' + esc(rw.pvKey) + '　共 ' + rw.pv.length + ' 位得獎</p><div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>排行榜</th><th>名次</th><th>玩家</th><th>獎勵</th><th>稱號</th></tr></thead><tbody>' +
          rw.pv.map(function (x) { return '<tr><td>' + esc(rwdCatZh(x.cat)) + (x.cls ? '（' + esc(x.cls) + '）' : '') + '</td><td>' + x.r + '</td><td><b>' + esc(x.n) + '</b><br><small>' + esc(x.name) + '</small></td><td>' + rwHtml((x.rw || []).filter(function (r) { return r.k !== 'title'; })) + '</td><td>' + esc(x.title || '—') + '</td></tr>'; }).join('') +
          '</tbody></table></div>' : '') + '</section>';
    } else if (rw.tab === 'log') {
      var L = rw.j.records.filter(function (x) {
        return (!rw.log.st || x.st === rw.log.st) && (!rw.log.cat || x.cat.indexOf(rw.log.cat) >= 0) &&
          (!rw.log.q || (x.n + ' ' + x.name + ' ' + x.sid + ' ' + x.cat).toLowerCase().indexOf(rw.log.q.toLowerCase()) >= 0);
      });
      h += '<div class="tc-bar"><input class="tc-search r-q" placeholder="🔍 搜尋玩家、結算編號" value="' + esc(rw.log.q) + '">' +
        '<select class="gm-mq r-st"><option value="">全部狀態</option>' + ['成功', '失敗', '補發成功'].map(function (s) { return '<option' + (rw.log.st === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
        '<select class="gm-mq r-lcat"><option value="">全部排行榜</option>' + RK_CATS.map(function (x) { return '<option' + (rw.log.cat === x[1].slice(2) ? ' selected' : '') + '>' + x[1].slice(2) + '</option>'; }).join('') + '</select>' +
        '<span class="tc-tip r-lcnt">共 ' + L.length + ' 筆</span></div>' +
        '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>時間</th><th>類型</th><th>排行榜</th><th>期間</th><th>名次</th><th>玩家</th><th>獎勵</th><th>稱號</th><th>狀態</th><th></th></tr></thead><tbody class="r-logtb">' +
        L.map(function (x) {
          return '<tr data-id="' + esc(x.id) + '"><td>' + tstr(x.at) + '<br><small>' + esc(x.sid) + '</small></td><td>' + (RW_TYPE[x.type] || x.type) + '</td><td>' + esc(x.cat) + '</td><td>' + esc(x.key) + '</td><td><b>' + x.r + '</b></td>' +
            '<td><b>' + esc(x.n) + '</b><br><small>' + esc(x.name) + '</small></td><td>' + rwHtml(x.rw) + '</td><td>' + esc(x.title || '—') + '</td>' +
            '<td>' + (x.st === '成功' || x.st === '補發成功' ? '🟢 ' : x.st === '失敗' ? '🔴 ' : '🟡 ') + esc(x.st) + (x.note ? '<br><small>' + esc(x.note) + '</small>' : '') + '</td>' +
            '<td>' + (x.st === '失敗' ? '<button type="button" class="tc-btn gm-sm r-retry">補發</button>' : '') + '</td></tr>';
        }).join('') + (L.length ? '' : '<tr><td colspan="10" class="tc-tip">還沒有發放紀錄</td></tr>') + '</tbody></table></div>';
    } else if (rw.tab === 'title') {
      h += '<section class="tc-sec"><h5>👑 月榜冠軍限定稱號<small>每月結算時各榜第 1 名獲得；也可以在獎勵表裡把「限定稱號」當獎勵加給其他名次</small></h5>' +
        RK_CATS.map(function (x) { return '<div class="tc-bar"><b style="width:110px">' + x[1] + '</b><input class="gm-mq t-name" data-cat="' + x[0] + '" value="' + esc(c.titles[x[0]] || '') + '" maxlength="24" placeholder="（空白＝不發稱號）"></div>'; }).join('') +
        '<div class="tc-bar"><label>稱號有效期限 <select class="gm-mq t-days">' + [[0, '至下次同類結算'], [7, '7 天'], [30, '30 天'], [90, '90 天'], [-1, '永久']].map(function (x) { return '<option value="' + x[0] + '"' + (+c.titleDays === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label></div></section>' +
        '<div class="tc-bar"><button type="button" class="tc-btn rwd-save">💾 儲存設定</button></div>';
    }
    return h;
  }
  function rwdSave(msg) { // 把畫面上的設定收回 rw.cfg 後送到雲端
    var c = rw.cfg, body = el('tcOv').querySelector('.tc-body'), q = function (s) { return body.querySelector(s); };
    if (rw.tab === 'reward') {
      c.tpl.title = q('.r-tplt').value; c.tpl.body = q('.r-tplb').value;
      if (rw.cat !== 'all') { var cc = c.cats[rw.cat] || (c.cats[rw.cat] = {}); cc.on = q('.r-caton') && q('.r-caton').checked; }
    } else if (rw.tab === 'auto') {
      c.method = q('.r-method').value; c.allowMulti = q('.r-multi').checked; c.minV = +q('.r-minv').value || 0;
      rwdReadSched(body);
    } else if (rw.tab === 'title') {
      body.querySelectorAll('.t-name').forEach(function (i) { c.titles[i.dataset.cat] = i.value.trim(); }); c.titleDays = +q('.t-days').value;
    }
    return call('adminRwdSave', { cfg: c }).then(function (j2) { rw.j.cfg = j2.cfg; rw.cfg = j2.cfg; rw.j.auto = j2.auto; toast(msg || '已儲存'); paintRwd(); }).catch(function (e) { alert(e.message); });
  }
  function rwdReadSched(body) { // 把排程表的欄位寫回 rw.cfg.sched
    body.querySelectorAll('tbody tr[data-i]').forEach(function (tr) {
      var s = rw.cfg.sched[+tr.dataset.i]; if (!s) return;
      var g = function (sel) { var e = tr.querySelector(sel); return e ? e.value : undefined; };
      s.on = tr.querySelector('.s-on').checked; s.name = g('.s-name'); s.cat = g('.s-cat'); s.scope = g('.s-scope'); s.mode = g('.s-mode');
      if (g('.s-dow') !== undefined) s.dow = +g('.s-dow'); if (g('.s-dom') !== undefined) s.dom = +g('.s-dom');
      if (g('.s-days') !== undefined) s.days = +g('.s-days'); if (g('.s-date') !== undefined) s.date = g('.s-date');
      if (g('.s-at') !== undefined) s.at = g('.s-at'); if (g('.s-per') !== undefined) s.per = g('.s-per');
      if (s.mode === 'paused') s.on = false;
    });
  }
  function rwdBind() {
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelectorAll('[data-rt]').forEach(function (b) { b.onclick = function () { rw.tab = b.dataset.rt; rw.pv = null; paintRwd(); }; });
    var re = body.querySelector('.rwd-re'); if (re) re.onclick = function () { rw.j = null; rw.cfg = null; rw.pv = null; paintRwd(); };
    body.querySelectorAll('.rwd-save').forEach(function (b) { b.onclick = function () { rwdSave(); }; });
    var trg = body.querySelector('.rwd-trig'); if (trg) trg.onclick = function () {
      var on = trg.dataset.on === '1';
      call('adminRwdSave', { cfg: { trig: on } }).then(function (j2) { rw.j.auto = j2.auto; toast(on ? '雲端排程已啟用（每 10 分鐘檢查）' : '雲端排程已停用'); paintRwd(); }).catch(function (e) { alert(e.message); });
    };
    body.querySelectorAll('[data-rc]').forEach(function (b) { b.onclick = function () { rw.cat = b.dataset.rc; paintRwd(); }; });
    var cw = body.querySelector('.r-catown'); if (cw) cw.onchange = function () {
      var cc = rw.cfg.cats[rw.cat] || (rw.cfg.cats[rw.cat] = {});
      if (cw.checked) { cc.week = JSON.parse(JSON.stringify(rw.cfg.rewards.week)); cc.month = JSON.parse(JSON.stringify(rw.cfg.rewards.month)); } else { delete cc.week; delete cc.month; }
      paintRwd();
    };
    body.querySelectorAll('tbody[data-per]').forEach(function (tb) {
      var per = tb.dataset.per, tbl = rwdTbl(per);
      tb.querySelectorAll('tr[data-i]').forEach(function (tr) {
        var t = tbl[+tr.dataset.i]; if (!t) return;
        tr.querySelector('.r-lo').onchange = function () { t.lo = Math.max(1, Math.floor(+this.value) || 1); };
        tr.querySelector('.r-hi').onchange = function () { t.hi = Math.max(1, Math.floor(+this.value) || 1); };
        rwdBindRw(tr, t.rw = t.rw || [], paintRwd);
        tr.querySelector('.r-addrw').onclick = function () { t.rw.push({ k: 'starGem', n: 100 }); paintRwd(); };
        tr.querySelector('.r-del').onclick = function () { tbl.splice(+tr.dataset.i, 1); paintRwd(); };
      });
    });
    body.querySelectorAll('.r-addrow').forEach(function (b) { b.onclick = function () { rwdTbl(b.dataset.per).push({ lo: 4, hi: 10, rw: [{ k: 'starGem', n: 50 }] }); paintRwd(); }; });
    // 排程列
    body.querySelectorAll('tr[data-i] .s-mode').forEach(function (sel) { sel.onchange = function () { var s = rw.cfg.sched[+sel.closest('tr').dataset.i]; s.mode = sel.value; if (s.mode === 'paused') s.on = false; else s.on = true; paintRwd(); }; });
    var sa = body.querySelector('.s-add'); if (sa) sa.onclick = function () { rw.cfg.sched.push({ id: 's' + uid(), name: '新排程', on: true, mode: 'daily', per: 'week', cat: 'all', scope: '', at: '22:00' }); paintRwd(); };
    body.querySelectorAll('.s-del').forEach(function (b) { b.onclick = function () { var i = +b.closest('tr').dataset.i; if (confirm('刪除排程「' + (rw.cfg.sched[i] || {}).name + '」？')) { rw.cfg.sched.splice(i, 1); rwdSave('排程已刪除'); } }; });
    body.querySelectorAll('.s-on').forEach(function (ck) { ck.onchange = function () { var s = rw.cfg.sched[+ck.closest('tr').dataset.i]; s.on = ck.checked; if (ck.checked && s.mode === 'paused') s.mode = 'daily'; if (rw.tab === 'date') rwdSave('排程已更新'); }; });
    body.querySelectorAll('.s-pv').forEach(function (b) { b.onclick = function () { // 預覽這個排程會發給誰
      var s = rw.cfg.sched[+b.closest('tr').dataset.i], per = s.mode === 'monthly' ? 'month' : s.mode === 'weekly' ? 'week' : (s.per || 'week');
      b.disabled = true;
      call('adminRwdRun', { cat: s.cat, per: per, which: (s.mode === 'weekly' || s.mode === 'monthly') ? 'prev' : 'cur', scope: s.scope, kind: 'settle', dry: true }).then(function (j2) {
        var w = j2.list || []; alert('「' + s.name + '」發放預覽（期間 ' + j2.key + '）：\n\n' + (w.length ? w.map(function (x) { return rwdCatZh(x.cat) + ' 第' + x.r + '名 ' + x.n + '（' + x.name + '）→ ' + (x.rw || []).filter(function (r) { return r.k !== 'title'; }).map(function (r) { return rwName(r.k) + '×' + r.n; }).join('、') + (x.title ? ' ＋稱號「' + x.title + '」' : ''); }).join('\n') : '這一期沒有符合資格的玩家')); b.disabled = false;
      }).catch(function (e) { alert(e.message); b.disabled = false; });
    }; });
    // 指定日期
    var da = body.querySelector('.d-add'); if (da) {
      ['.d-name', '.d-at', '.d-cat', '.d-scope', '.d-per'].forEach(function (sel) {
        var e = body.querySelector(sel); if (e) e.onchange = e.oninput = function () { rw.date[sel.slice(3)] = e.value; };
      });
      da.onclick = function () {
        var d = rw.date, at = (d.at || '').split('T');
        if (!d.name.trim() || at.length !== 2) return alert('請填排程名稱和日期時間');
        rw.cfg.sched.push({ id: 's' + uid(), name: d.name.trim(), on: true, mode: 'date', per: d.per === 'all' ? 'week' : d.per, cat: d.cat, scope: d.scope, date: at[0], at: at[1] });
        rw.date = { name: '', at: '', cat: 'all', per: 'week', scope: '' };
        rwdSave('已建立指定日期排程');
      };
    }
    // 立即發放
    var np = body.querySelector('.n-pv');
    if (np) {
      var f = rw.form, readF = function () {
        f.cat = body.querySelector('.n-cat').value; f.per = body.querySelector('.n-per').value;
        var w = body.querySelector('.n-which'); f.which = w ? w.value : 'prev';
        f.scope = body.querySelector('.n-scope').value; f.kind = body.querySelector('.n-kind').value;
        f.lo = +body.querySelector('.n-lo').value || 1; f.hi = +body.querySelector('.n-hi').value || 99;
      };
      ['.n-per'].forEach(function (sel) { body.querySelector(sel).onchange = function () { f.per = this.value; rw.pv = null; paintRwd(); }; });
      body.querySelector('.n-custom').onchange = function () { f.custom = this.checked; rw.pv = null; paintRwd(); };
      var nrw = body.querySelector('.n-rwl'); if (nrw) rwdBindRw(nrw, f.rw, paintRwd);
      var na = body.querySelector('.n-addrw'); if (na) na.onclick = function () { f.rw.push({ k: 'starGem', n: 100 }); paintRwd(); };
      np.onclick = function () {
        readF(); np.disabled = true;
        call('adminRwdRun', { cat: f.cat, per: f.per, which: f.which, scope: f.scope, kind: f.kind, lo: f.lo, hi: f.hi, rw: f.custom ? f.rw : null, dry: true }).then(function (j2) {
          rw.pv = j2.list || []; rw.pvKey = j2.key || '總榜'; np.disabled = false; paintRwd();
          if ((j2.skipped || []).length) toast('有 ' + j2.skipped.length + ' 個範圍已發放過，自動跳過');
        }).catch(function (e) { alert(e.message); np.disabled = false; });
      };
      var ng = body.querySelector('.n-go');
      ng.onclick = function () {
        if (!rw.pv) return;
        if (!confirm('確定要發放給 ' + rw.pv.length + ' 位玩家嗎？' + (f.kind === 'settle' ? '（正式結算：同一期不能再發第二次）' : '（額外活動：不影響原本的結算）'))) return;
        ng.disabled = true;
        call('adminRwdRun', { cat: f.cat, per: f.per, which: f.which, scope: f.scope, kind: f.kind, lo: f.lo, hi: f.hi, rw: f.custom ? f.rw : null, dry: false }).then(function (j2) {
          var ok = (j2.list || []).filter(function (x) { return x.status === '成功'; }).length, bad = (j2.list || []).filter(function (x) { return x.status === '失敗'; }).length;
          toast('已發放 ' + ok + ' 位' + (bad ? '，' + bad + ' 筆失敗（到發放紀錄補發）' : '')); rw.pv = null; rw.j = null; paintRwd();
        }).catch(function (e) { alert(e.message); ng.disabled = false; });
      };
    }
    // 發放紀錄（搜尋只重畫 tbody，不整頁重畫才不會失去焦點）
    var rq = body.querySelector('.r-q'), rtb = body.querySelector('.r-logtb');
    var logHtml = function () {
      var L = rw.j.records.filter(function (x) {
        return (!rw.log.st || x.st === rw.log.st) && (!rw.log.cat || x.cat.indexOf(rw.log.cat) >= 0) &&
          (!rw.log.q || (x.n + ' ' + x.name + ' ' + x.sid + ' ' + x.cat).toLowerCase().indexOf(rw.log.q.toLowerCase()) >= 0);
      });
      return { n: L.length, h: L.map(function (x) {
        return '<tr data-id="' + esc(x.id) + '"><td>' + tstr(x.at) + '<br><small>' + esc(x.sid) + '</small></td><td>' + (RW_TYPE[x.type] || x.type) + '</td><td>' + esc(x.cat) + '</td><td>' + esc(x.key) + '</td><td><b>' + x.r + '</b></td>' +
          '<td><b>' + esc(x.n) + '</b><br><small>' + esc(x.name) + '</small></td><td>' + rwHtml(x.rw) + '</td><td>' + esc(x.title || '—') + '</td>' +
          '<td>' + (x.st === '成功' || x.st === '補發成功' ? '🟢 ' : x.st === '失敗' ? '🔴 ' : '🟡 ') + esc(x.st) + (x.note ? '<br><small>' + esc(x.note) + '</small>' : '') + '</td>' +
          '<td>' + (x.st === '失敗' ? '<button type="button" class="tc-btn gm-sm r-retry">補發</button>' : '') + '</td></tr>';
      }).join('') + (L.length ? '' : '<tr><td colspan="10" class="tc-tip">還沒有發放紀錄</td></tr>') };
    };
    if (rq && rtb) rq.oninput = function () { rw.log.q = rq.value; var o = logHtml(); rtb.innerHTML = o.h; body.querySelector('.r-lcnt').textContent = '共 ' + o.n + ' 筆'; bindRetry(); };
    var rst = body.querySelector('.r-st'); if (rst) rst.onchange = function () { rw.log.st = rst.value; var o = logHtml(); rtb.innerHTML = o.h; body.querySelector('.r-lcnt').textContent = '共 ' + o.n + ' 筆'; bindRetry(); };
    var rlc = body.querySelector('.r-lcat'); if (rlc) rlc.onchange = function () { rw.log.cat = rlc.value; var o = logHtml(); rtb.innerHTML = o.h; body.querySelector('.r-lcnt').textContent = '共 ' + o.n + ' 筆'; bindRetry(); };
    function bindRetry() {
      body.querySelectorAll('.r-retry').forEach(function (b2) { b2.onclick = function () {
        b2.disabled = true;
        call('adminRwdRetry', { id: b2.closest('tr').dataset.id }).then(function (j2) { toast('已補發 ' + j2.done + ' 筆'); rw.j = null; paintRwd(); }).catch(function (e) { alert(e.message); b2.disabled = false; });
      }; });
    }
    bindRetry();
  }

  var so = { j: null, q: '', rf: 'open' };
  function paintSocial() {
    if (!so.j) {
      tcBody('<p class="tc-wait">讀取社交資料中…</p>');
      return call('adminSocial').then(function (j) { so.j = j; paintSocial(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
    }
    var j = so.j, c = j.cfg, R = j.reports.filter(function (r) { return so.rf === 'all' || r.st === '待處理'; }), q = so.q.toLowerCase();
    var P = j.pairs.filter(function (p) { return !q || (p.a + p.an + p.b + p.bn).toLowerCase().indexOf(q) >= 0; });
    tcBody('<div class="gm-kpis">' + kpi('🤝', '好友組數', j.stats.pairs) + kpi('✉️', '等待回覆的邀請', j.stats.pending) + kpi('💬', '今天的密語', j.stats.today) + kpi('⚑', '待處理檢舉', j.stats.open) + '</div>' +
      '<div class="tc-cols gm-socols"><section class="tc-sec"><h5>⚙️ 社交設定<small>改完按儲存，玩家下次傳訊息就會套用</small></h5>' +
      '<label class="gm-ck"><input type="checkbox" class="so-free"' + (c.free ? ' checked' : '') + '> 開放自由輸入文字（關掉就只能用英文短句和表情）</label>' +
      '<label class="gm-ck"><input type="checkbox" class="so-act"' + (c.act !== false ? ' checked' : '') + '> 在線名單顯示玩家正在做什麼（英文學習中、冒險中…；關掉就只顯示在線／暫時離開）</label>' +
      '<label class="gm-lb">好友範圍</label><select class="gm-mq so-scope"><option value="all"' + (c.scope !== 'class' ? ' selected' : '') + '>全校都可以互加</option><option value="class"' + (c.scope === 'class' ? ' selected' : '') + '>只能加同班同學（在「排行榜」分頁設定班級）</option></select>' +
      '<label class="gm-lb">每人每天最多傳幾則（0＝不限制）</label><input type="number" class="gm-mq so-cap" min="0" max="1000" value="' + (+c.cap || 0) + '">' +
      '<label class="gm-lb">禁止聊天時段（週一到週五，例如 08:00-12:00, 13:00-16:00；空白＝不限制）</label><input class="gm-mq so-quiet" value="' + esc(c.quiet || '') + '" placeholder="08:00-12:00, 13:00-16:00">' +
      '<label class="gm-lb">額外過濾字詞（用逗號分開；網址、電話、Email、LINE 等聯絡方式和常見不雅字詞本來就會擋）</label><textarea class="gm-mq so-words" rows="3">' + esc(c.words || '') + '</textarea>' +
      '<div class="tc-bar"><button class="tc-btn so-save">💾 儲存設定</button>' + (isT() ? '' : '<button type="button" class="tc-btn ghost so-sync">🔥 同步好友到 Firebase</button>') + '</div></section>' +
      '<section class="tc-sec"><h5>🔇 暫停密語的玩家<small>被暫停的玩家不能傳訊息，可以讀</small></h5>' +
      '<div class="tc-bar"><select class="gm-mq so-mname"><option value="">選擇玩家…</option>' + j.players.map(function (p) { return '<option value="' + esc(p.name) + '">' + esc(p.name) + (p.charName ? '（' + esc(p.charName) + '）' : '') + '</option>'; }).join('') + '</select><button class="tc-btn gm-sm so-mute">暫停密語</button></div>' +
      (j.mutes.length ? '<table class="tc-table"><thead><tr><th>玩家</th><th>原因</th><th>設定人</th><th></th></tr></thead><tbody>' + j.mutes.map(function (m) { return '<tr data-n="' + esc(m.name) + '"><td><b>' + esc(m.name) + '</b><br><small>' + esc(m.charName || '') + '</small></td><td>' + esc(m.reason || '') + '</td><td>' + esc(m.by) + '<br><small>' + tstr(m.at) + '</small></td><td><button class="tc-btn ghost gm-sm" data-unmute>恢復</button></td></tr>'; }).join('') + '</tbody></table>' : '<p class="tc-tip">目前沒有被暫停的玩家</p>') + '</section></div>' +
      '<section class="tc-sec"><h5>⚑ 檢舉<small>只顯示被檢舉的訊息和前後幾句（玩家在通訊錄裡看得到這個規則）</small></h5>' +
      '<div class="tc-bar"><button class="tc-btn ' + (so.rf === 'open' ? '' : 'ghost ') + 'gm-sm" data-rf="open">待處理</button><button class="tc-btn ' + (so.rf === 'all' ? '' : 'ghost ') + 'gm-sm" data-rf="all">全部</button><button class="tc-btn ghost gm-sm so-re">↻ 重新讀取</button></div>' +
      (R.length ? '<table class="tc-table"><thead><tr><th>時間</th><th>檢舉人</th><th>被檢舉人</th><th>原因</th><th>狀態</th><th></th></tr></thead><tbody>' + R.map(function (r) {
        return '<tr data-id="' + esc(r.id) + '"><td>' + tstr(r.at) + '</td><td>' + esc(r.by) + '<br><small>' + esc(r.byName) + '</small></td><td><b>' + esc(r.who) + '</b><br><small>' + esc(r.whoName) + '</small></td><td>' + esc(r.reason) + '</td><td>' + (r.st === '待處理' ? '<span class="gm-tag warn">待處理</span>' : '<span class="gm-tag ok">已處理</span><br><small>' + esc(r.doneBy) + '</small>') + '</td><td><button class="tc-btn gm-sm" data-see>查看</button></td></tr>';
      }).join('') + '</tbody></table>' : '<p class="tc-tip">' + (so.rf === 'open' ? '沒有待處理的檢舉 🎉' : '還沒有檢舉') + '</p>') + '</section>' +
      '<section class="tc-sec"><h5>🤝 好友關係<small>可以解除不適當的好友關係或取消邀請</small></h5><div class="tc-bar"><input class="gm-mq so-q" placeholder="🔍 搜尋玩家" value="' + esc(so.q) + '"></div>' +
      '<div class="gm-rkpl"><table class="tc-table"><thead><tr><th>邀請人</th><th>對象</th><th>狀態</th><th>時間</th><th></th></tr></thead><tbody>' + P.map(function (p) {
        return '<tr data-a="' + esc(p.a) + '" data-b="' + esc(p.b) + '"><td><b>' + esc(p.a) + '</b><br><small>' + esc(p.an) + '</small></td><td><b>' + esc(p.b) + '</b><br><small>' + esc(p.bn) + '</small></td><td>' + (p.st === '好友' ? '<span class="gm-tag ok">好友</span>' : '<span class="gm-tag">邀請中</span>') + '</td><td>' + tstr(p.at) + '</td><td><button class="tc-btn ghost danger gm-sm" data-cut>' + (p.st === '好友' ? '解除' : '取消邀請') + '</button></td></tr>';
      }).join('') + (P.length ? '' : '<tr><td colspan="5" class="tc-tip">沒有資料</td></tr>') + '</tbody></table></div></section>');
    var body = el('tcOv').querySelector('.tc-body'), reload = function () { so.j = null; paintSocial(); }, ask = function (t) { var r = prompt(t + '\n原因（可以不填）', ''); return r === null ? null : r; };
    body.querySelector('.so-save').onclick = function () {
      var why = ask('儲存社交設定'); if (why === null) return;
      call('adminSocialSet', { reason: why, cfg: { free: body.querySelector('.so-free').checked, act: body.querySelector('.so-act').checked, scope: body.querySelector('.so-scope').value, cap: body.querySelector('.so-cap').value, quiet: body.querySelector('.so-quiet').value, words: body.querySelector('.so-words').value } })
        .then(function () { toast('已儲存社交設定'); reload(); }).catch(function (e) { alert(e.message); });
    };
    body.querySelector('.so-sync').onclick = function () {
      if (!confirm('把目前的好友關係、暫停密語名單和社交設定整個同步到 Firebase 即時層？\n（部署即時層後跑一次，或修復不同步時用）')) return;
      call('adminSocSync', {}).then(function (r) { toast('已同步：好友 ' + (r.pairs || 0) + ' 對' + (r.mails != null ? '、信箱 ' + r.mails + ' 人' : '') + (r.saves != null ? '、存檔 ' + r.saves + ' 份' : '')); }).catch(function (e) { alert(e.message); });
    };
    body.querySelector('.so-mute').onclick = function () {
      var n = body.querySelector('.so-mname').value; if (!n) return alert('請先選擇玩家');
      var why = ask('暫停 ' + n + ' 的密語'); if (why === null) return;
      call('adminSocialMute', { name: n, on: true, reason: why }).then(function () { toast('已暫停 ' + n + ' 的密語'); reload(); }).catch(function (e) { alert(e.message); });
    };
    body.querySelectorAll('[data-unmute]').forEach(function (b) { b.onclick = function () { var n = b.closest('tr').dataset.n; call('adminSocialMute', { name: n, on: false, reason: '' }).then(function () { toast('已恢復 ' + n + ' 的密語'); reload(); }).catch(function (e) { alert(e.message); }); }; });
    body.querySelectorAll('[data-rf]').forEach(function (b) { b.onclick = function () { so.rf = b.dataset.rf; paintSocial(); }; });
    body.querySelector('.so-re').onclick = reload;
    var sq = body.querySelector('.so-q'); sq.oninput = function () { so.q = sq.value; clearTimeout(so.t); so.t = setTimeout(function () { paintSocial(); var n = el('tcOv').querySelector('.so-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    body.querySelectorAll('[data-cut]').forEach(function (b) {
      b.onclick = function () { var tr = b.closest('tr'), why = ask('解除 ' + tr.dataset.a + ' 和 ' + tr.dataset.b + ' 的好友關係'); if (why === null) return; call('adminFriendCut', { a: tr.dataset.a, b: tr.dataset.b, reason: why }).then(function () { toast('已解除'); reload(); }).catch(function (e) { alert(e.message); }); };
    });
    body.querySelectorAll('[data-see]').forEach(function (b) { b.onclick = function () { reportDetail(b.closest('tr').dataset.id, reload); }; });
  }
  /* ----- GM 聯絡中心：客服回報管理 ----- */
  var TK_CATS = { game: '🎮 遊戲異常', card: '🃏 卡片問題', cur: '💎 貨幣問題', reward: '🎁 獎勵問題', learn: '📚 學習問題', account: '👤 帳號問題', report: '🛡️ 玩家檢舉', idea: '💡 遊戲建議', other: '✉️ 其他問題' };
  var TK_ST = ['待處理', '處理中', '已回覆', '已完成'];
  var TK_STC = { '待處理': 'tk-s0', '處理中': 'tk-s1', '已回覆': 'tk-s2', '已完成': 'tk-s3' };
  var tk = { j: null, st: '', cat: '', cls: '', q: '', star: false, from: '', to: '' };
  function tkTag(st) { return '<span class="gm-tag tk-st ' + (TK_STC[st] || '') + '">' + esc(st) + '</span>'; }
  /* 本機預覽：回報單存在 zodiac_cloud_preview.tickets（和雲端版相同的規則） */
  function pvTkCn(u) { var c = lj(localStorage.getItem('zodiac_character_' + u)) || {}; return c.name || ''; }
  function pvTkPub(x, gmView) {
    var o = { id: x.id, at: x.at, up: x.up, cat: x.cat, catName: TK_CATS[x.cat], title: x.title, st: x.st, unread: gmView ? x.gu : x.pu, result: x.result || '' };
    if (gmView) { o.name = x.name; o.cn = x.cn; o.cls = x.cls || ''; o.gm = x.gm || ''; o.star = !!x.star; o.pu = x.pu; }
    o.msgs = (x.msgs || []).map(function (m) { return { id: m.id, at: m.at, role: m.role, who: m.role === 'player' ? (gmView ? m.disp || m.from : '我') : m.role === 'gm' ? 'GM・' + (m.disp || '星辰管理者') : '系統通知', text: m.text, img: !!m.img }; });
    return o;
  }
  function pvTk(d, b) {
    var A0 = b.action; if (!/^(tk|adminTk)/.test(A0)) return null;
    d.tickets = d.tickets || [];
    var T = d.tickets, u = b.username, isGm = !!PERMS[pvRole(u)], now = Date.now();
    var find = function (id) { return T.filter(function (x) { return x.id === String(id || ''); })[0]; };
    var txt = function (x, n, min, msg) { var t = String(x == null ? '' : x).replace(/[<>]/g, '').slice(0, n).trim(); if (t.length < min) throw new Error(msg); return t; };
    var msg = function (x, from, role, text, img, disp) { x.msgs = x.msgs || []; x.msgs.push({ id: uid(), at: now, from: from, role: role, text: text, img: img || '', disp: disp || '' }); };
    try {
      if (/^tk/.test(A0) && A0 !== 'tkImg' && A0 !== 'tkBadge' && isGm) return fail('管理員帳號請到「GM 管理中心 → 客服回報」處理回報');
      if (/^adminTk/.test(A0) && !isGm) return fail('只有管理員帳號可以使用');
      var x;
      switch (A0) {
        case 'tkNew':
          if (!TK_CATS[b.cat]) return fail('請選擇問題類型');
          var title = txt(b.title, 40, 2, '請填寫問題標題（至少 2 個字）'), text = txt(b.text, 1000, 5, '請描述遇到的問題（至少 5 個字）');
          var mine = T.filter(function (y) { return y.name === u; });
          if (mine.filter(function (y) { return y.st !== '已完成'; }).length >= 5) return fail('你還有 5 張回報還沒處理完，請先等 GM 回覆，或在「我的回報」補充說明');
          var dd = new Date(), day = String(dd.getFullYear()).slice(2) + String(dd.getMonth() + 1).padStart(2, '0') + String(dd.getDate()).padStart(2, '0');
          var id = 'GM' + day + '-' + String(T.filter(function (y) { return y.id.indexOf('GM' + day) === 0; }).length + 1).padStart(3, '0');
          x = { id: id, at: now, up: now, name: u, cn: pvTkCn(u), cat: b.cat, title: title, st: '待處理', gm: '', star: false, pu: 0, gu: 1, result: '', cls: '', msgs: [] };
          msg(x, u, 'player', text, b.img, x.cn); T.unshift(x); pvSave(d); return { success: true, id: id };
        case 'tkMine':
          return { success: true, list: T.filter(function (y) { return y.name === u; }).sort(function (p, q) { return q.up - p.up; }).map(function (y) { return pvTkPub(y, false); }), cats: TK_CATS, gms: [] };
        case 'tkReply':
          x = find(b.id); if (!x || x.name !== u) return fail('找不到這張回報單');
          msg(x, u, 'player', txt(b.text, 1000, 1, '請輸入要補充的內容'), b.img, x.cn); x.gu++; x.up = now; if (x.st === '已回覆' || x.st === '已完成') x.st = '待處理';
          pvSave(d); return { success: true };
        case 'tkRead': x = find(b.id); if (!x || x.name !== u) return fail('找不到這張回報單'); x.pu = 0; pvSave(d); return { success: true };
        case 'tkBadge': return { success: true, tk: isGm ? { gm: T.filter(function (y) { return y.st === '待處理' || (y.gu && y.st !== '已完成'); }).length } : { n: T.filter(function (y) { return y.name === u; }).reduce(function (s, y) { return s + (y.pu || 0); }, 0) } };
        case 'tkImg':
          var hit = null; T.forEach(function (y) { (y.msgs || []).forEach(function (m) { if (m.id === b.mid) hit = { x: y, m: m }; }); });
          if (!hit || !hit.m.img) return fail('找不到這張截圖');
          if (hit.x.name !== u && !isGm) return fail('你不能查看這張截圖');
          return { success: true, src: hit.m.img };
        case 'adminTk':
          var cnt = {}; TK_ST.forEach(function (s) { cnt[s] = 0; }); T.forEach(function (y) { cnt[y.st]++; });
          return { success: true, list: T.slice().sort(function (p, q) { return q.up - p.up; }).map(function (y) { var o = pvTkPub(y, true); delete o.msgs; return o; }), counts: cnt, cats: TK_CATS, sts: TK_ST };
        case 'adminTkGet':
          x = find(b.id); if (!x) return fail('找不到這張回報單');
          x.gu = 0; pvSave(d);
          return { success: true, ticket: pvTkPub(x, true), logs: d.logs.filter(function (l) { return l.target === x.name; }).slice(0, 15).map(function (l) { return { at: l.at, by: l.by, act: l.act, reason: l.reason }; }), wallet: lj(localStorage.getItem('zodiac_wallet_' + x.name)), me: u };
        case 'adminTkReply':
          x = find(b.id); if (!x) return fail('找不到這張回報單');
          var rt = txt(b.text, 1000, 1, '請輸入回覆內容'), st = ['處理中', '已回覆', '已完成'].indexOf(b.st) >= 0 ? b.st : '已回覆', bf = { 狀態: x.st, 負責GM: x.gm };
          msg(x, u, 'gm', rt, '', u); x.pu++; x.gu = 0; x.st = st; x.up = now; if (!x.gm) x.gm = u;
          if (st === '已完成' && b.result) x.result = String(b.result).slice(0, 300);
          pvLog(d, b, '回覆客服回報', x.name, x.id + '・' + x.title, bf, { 狀態: x.st, 回覆: rt.slice(0, 300) }); pvSave(d); return { success: true };
        case 'adminTkSet':
          x = find(b.id); if (!x) return fail('找不到這張回報單');
          var bf2 = { 狀態: x.st, 重要: !!x.star, 處理結果: x.result, 負責GM: x.gm };
          if (b.star !== undefined) x.star = !!b.star;
          if (b.result !== undefined) x.result = String(b.result).slice(0, 300).trim();
          if (b.assign !== undefined) x.gm = b.assign === 'me' ? u : '';
          if (b.st !== undefined && TK_ST.indexOf(b.st) >= 0 && b.st !== x.st) {
            x.st = b.st;
            if (x.st === '已完成') { msg(x, u, 'sys', '✅ 這個問題已經處理完成' + (x.result ? '：' + x.result : '') + '。如果還有問題，可以直接在這裡補充，GM 會再幫你看看。'); x.pu++; }
            if (!x.gm) x.gm = u;
          }
          x.up = now; pvLog(d, b, '更新客服回報', x.name, x.id + '・' + x.title, bf2, { 狀態: x.st, 重要: x.star, 處理結果: x.result, 負責GM: x.gm }); pvSave(d); return { success: true };
      }
    } catch (e) { return fail(e.message); }
    return null;
  }
  /* ----- 跨站世界：星語帳號和其他世界（目前是數學世界）的綁定、各世界的學習摘要 ----- */
  var xw = { j: null, st: 'on', cls: '', q: '' };
  function xwSumTxt(s, w) { // 數學世界送來的學習摘要（英打世界不回報）
    if (!s) return '<small class="tc-tip">' + (w === 'type' ? '不回報' : '還沒有收到') + '</small>';
    return '⭐ ' + fmt(s.st) + '・過關 ' + fmt(s.cl) + '・經驗 ' + fmt(s.xp) + (s.bd ? '・徽章 ' + fmt(s.bd) : '') + (s.g ? '<br><small>' + s.g + ' 年級・' + tstr(new Date(s.t).toISOString()) + ' 更新</small>' : '<br><small>' + tstr(new Date(s.t).toISOString()) + ' 更新</small>');
  }
  function paintXw() {
    if (!xw.j) {
      tcBody('<p class="tc-wait">讀取跨站綁定中…</p>');
      return call('adminXw').then(function (j) { xw.j = j; if (tc.tab === 'xw') paintXw(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
    }
    var j = xw.j, q = xw.q.trim().toLowerCase(), cls = {}, day = Date.now() - 864e5, on = 0, off = 0, fresh = 0;
    j.list.forEach(function (x) { if (x.cls) cls[x.cls] = 1; if (x.off) off++; else { on++; if (new Date(x.last).getTime() > day) fresh++; } });
    var L = j.list.filter(function (x) { return (xw.st === 'all' || (xw.st === 'off') === !!x.off) && (!xw.cls || x.cls === xw.cls) && (!q || (x.name + ' ' + x.cn + ' ' + x.wname).toLowerCase().indexOf(q) >= 0); });
    var opt = function (v, t, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    tcBody('<div class="gm-kpis">' + kpi('🔗', '綁定中', on) + kpi('🟢', '24 小時內有同步', fresh) + kpi('✂️', '已解除', off) + '</div>' +
      '<div class="tc-bar"><select class="gm-mq xw-f" data-f="st">' + opt('on', '綁定中', xw.st) + opt('off', '已解除', xw.st) + opt('all', '全部', xw.st) + '</select>' +
      '<select class="gm-mq xw-f" data-f="cls">' + opt('', j.scoped ? '我負責的全部班級' : '全部班級', xw.cls) + Object.keys(cls).sort().map(function (k) { return opt(k, k, xw.cls); }).join('') + '</select>' +
      '<input class="gm-mq xw-q" placeholder="🔍 搜尋帳號或角色名稱" value="' + esc(xw.q) + '"><button class="tc-btn ghost xw-re">↻ 重新整理</button></div>' +
      '<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>星語玩家</th><th>班級</th><th>世界</th><th>那個世界的角色</th><th>學習摘要</th><th>綁定時間</th><th>最後同步</th><th>換裝置登入</th><th>狀態</th>' + (j.sup ? '<th></th>' : '') + '</tr></thead><tbody>' +
      (L.length ? L.map(function (x) {
        return '<tr><td><b>' + esc(x.cn || x.name) + '</b><br><small>' + esc(x.name) + '</small></td><td>' + esc(x.cls || '—') + '</td><td>' + esc((j.worlds || {})[x.world] || x.world) + '</td><td>' + esc(x.wname || '—') + '</td>' +
          '<td>' + xwSumTxt(x.sum, x.world) + '</td><td>' + tstr(x.at) + '</td><td>' + tstr(x.last) + '</td><td>' + (x.world === 'type' ? '<small class="tc-tip">再綁一次</small>' : x.code ? '<span class="gm-tag ok">可以</span>' : '<span class="gm-tag">還沒有登入碼</span>') + '</td>' +
          '<td>' + (x.off ? '<span class="gm-tag warn" title="' + esc(x.offWhy) + '">已解除</span>' : '<span class="gm-tag ok">綁定中</span>') + '</td>' +
          (j.sup ? '<td>' + (x.off ? '' : '<button class="tc-btn ghost gm-sm" data-xwcut="' + esc(x.name) + '" data-w="' + esc(x.world) + '">解除綁定</button>') + '</td>' : '') + '</tr>';
      }).join('') : '<tr><td colspan="' + (j.sup ? 10 : 9) + '" class="tc-tip" style="text-align:center;padding:30px">' + (j.list.length ? '沒有符合條件的綁定' : '還沒有學生綁定其他世界') + '</td></tr>') + '</tbody></table></div>' +
      '<p class="tc-tip">學生在數學世界點葉子幣、輸入星語帳號密碼完成綁定；綁定後葉子幣＝星語金幣（同一個餘額）。學習摘要由數學世界的雲端在同步時送來，只用來顯示，不會換成任何獎勵。' +
        '英打世界在首頁左下角「🔗 綁定星語帳號」綁定，星星＝星語金幣；英打世界的星星存在學生的瀏覽器，所以每天最多增加 5,000（超過的會記在操作紀錄「跨站每日上限」）。換裝置時在新裝置再綁一次即可（最多 5 台）。' +
      (j.sup ? '解除綁定後，學生在數學世界還沒轉過來的葉子幣會留在數學世界，重新綁定同一個帳號時補送；已經帶入過的葉子幣不會再帶入一次。解除要寫原因，會記在「操作紀錄」。' : '只有超級GM 可以解除綁定。') + (j.scoped ? '教師只看得到自己負責班級的學生。' : '') + '</p>');
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelectorAll('.xw-f').forEach(function (s) { s.onchange = function () { xw[s.dataset.f] = s.value; paintXw(); }; });
    body.querySelector('.xw-re').onclick = function () { xw.j = null; paintXw(); };
    var sq = body.querySelector('.xw-q'); sq.oninput = function () { xw.q = sq.value; clearTimeout(xw.t); xw.t = setTimeout(function () { paintXw(); var n = el('tcOv').querySelector('.xw-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    body.querySelectorAll('[data-xwcut]').forEach(function (b) {
      b.onclick = function () {
        var name = b.dataset.xwcut, why = prompt('解除「' + name + '」和' + ((j.worlds || {})[b.dataset.w] || b.dataset.w) + '的綁定？\n解除後兩邊的葉子幣（星星）／金幣會分開，學生可以重新綁定。\n請輸入原因（會寫進操作紀錄）：');
        if (why == null) return; if (!why.trim()) return toast('請填寫原因');
        b.disabled = true;
        call('adminXw', { op: 'unlink', name: name, world: b.dataset.w, reason: why.trim() }).then(function () { toast('✅ 已解除綁定'); xw.j = null; paintXw(); }).catch(function (e) { b.disabled = false; toast('⚠️ ' + e.message); });
      };
    });
  }
  function paintTk() {
    if (!tk.j) {
      tcBody('<p class="tc-wait">讀取客服回報中…</p>');
      return call('adminTk').then(function (j) { tk.j = j; paintTk(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
    }
    var j = tk.j, q = tk.q.trim().toLowerCase(), cls = {};
    j.list.forEach(function (x) { if (x.cls) cls[x.cls] = 1; });
    var from = tk.from ? new Date(tk.from + 'T00:00:00').getTime() : 0, to = tk.to ? new Date(tk.to + 'T23:59:59').getTime() : 0;
    var L = j.list.filter(function (x) {
      return (!tk.st || x.st === tk.st) && (!tk.cat || x.cat === tk.cat) && (!tk.cls || x.cls === tk.cls) && (!tk.star || x.star) &&
        (!from || x.at >= from) && (!to || x.at <= to) && (!q || (x.id + ' ' + x.name + ' ' + x.cn + ' ' + x.title).toLowerCase().indexOf(q) >= 0);
    });
    var c = j.counts || {}, opt = function (v, t, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    tcBody('<div class="gm-kpis tk-kpis">' + TK_ST.map(function (s, i) {
      return '<button type="button" class="gm-kpi tk-kpi ' + TK_STC[s] + (tk.st === s ? ' on' : '') + '" data-kst="' + s + '"><span>' + ['📥', '🔧', '💬', '✅'][i] + '</span><b>' + fmt(c[s] || 0) + '</b><small>' + s + '</small></button>';
    }).join('') + '</div>' +
      '<div class="tc-bar tk-bar"><select class="gm-mq tk-f" data-f="st">' + opt('', '全部狀態', tk.st) + TK_ST.map(function (s) { return opt(s, s, tk.st); }).join('') + '</select>' +
      '<select class="gm-mq tk-f" data-f="cat">' + opt('', '全部類型', tk.cat) + Object.keys(TK_CATS).map(function (k) { return opt(k, TK_CATS[k], tk.cat); }).join('') + '</select>' +
      '<select class="gm-mq tk-f" data-f="cls">' + opt('', '全部班級', tk.cls) + Object.keys(cls).sort().map(function (k) { return opt(k, k, tk.cls); }).join('') + '</select>' +
      '<label class="tk-date">從<input type="date" class="gm-mw tk-f" data-f="from" value="' + esc(tk.from) + '"></label><label class="tk-date">到<input type="date" class="gm-mw tk-f" data-f="to" value="' + esc(tk.to) + '"></label>' +
      '<label class="gm-ck tk-starf"><input type="checkbox" class="tk-star"' + (tk.star ? ' checked' : '') + '> ⭐ 只看重要</label>' +
      '<input class="gm-mq tk-q" placeholder="🔍 搜尋玩家、標題或編號" value="' + esc(tk.q) + '"><button class="tc-btn ghost tk-re">↻ 重新整理</button></div>' +
      '<div class="tc-table-wrap"><table class="tc-table tk-table"><thead><tr><th>⭐</th><th>編號</th><th>玩家</th><th>班級</th><th>類型</th><th>標題</th><th>狀態</th><th>負責 GM</th><th>更新時間</th></tr></thead><tbody>' +
      (L.length ? L.map(function (x) {
        return '<tr class="tc-click' + (x.unread ? ' tk-unread' : '') + '" data-id="' + esc(x.id) + '"><td>' + (x.star ? '⭐' : '') + '</td><td><code>' + esc(x.id) + '</code></td><td><b>' + esc(x.cn || x.name) + '</b><br><small>' + esc(x.name) + '</small></td>' +
          '<td>' + esc(x.cls || '—') + '</td><td>' + esc(x.catName || '') + '</td><td>' + esc(x.title) + (x.unread ? ' <em class="tk-new">' + x.unread + ' 則新訊息</em>' : '') + '</td><td>' + tkTag(x.st) + '</td><td>' + esc(x.gm || '—') + '</td><td>' + tstr(x.up) + '</td></tr>';
      }).join('') : '<tr><td colspan="9" class="tc-tip" style="text-align:center;padding:30px">' + (j.list.length ? '沒有符合條件的回報' : '還沒有玩家送出回報 🎉') + '</td></tr>') + '</tbody></table></div>' +
      '<p class="tc-tip">玩家從首頁「聯絡 GM」送出回報。回覆或改成「已完成」後，玩家首頁會出現紅點和通知。所有回覆、狀態修改都會記在「操作紀錄」。</p>');
    var body = el('tcOv').querySelector('.tc-body'), re = function () { tk.j = null; paintTk(); };
    body.querySelectorAll('[data-kst]').forEach(function (b) { b.onclick = function () { tk.st = tk.st === b.dataset.kst ? '' : b.dataset.kst; paintTk(); }; });
    body.querySelectorAll('.tk-f').forEach(function (s) { s.onchange = function () { tk[s.dataset.f] = s.value; paintTk(); }; });
    body.querySelector('.tk-star').onchange = function () { tk.star = this.checked; paintTk(); };
    body.querySelector('.tk-re').onclick = re;
    var sq = body.querySelector('.tk-q'); sq.oninput = function () { tk.q = sq.value; clearTimeout(tk.t); tk.t = setTimeout(function () { paintTk(); var n = el('tcOv').querySelector('.tk-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    body.querySelector('tbody').addEventListener('click', function (e) { var tr = e.target.closest('[data-id]'); if (tr) tkDetail(tr.dataset.id, re); });
  }
  function tkDetail(id, reload) {
    var m = gmModal('<p class="tc-wait">讀取回報內容…</p>', 'tk-box');
    var box = m.querySelector('.gm-mbox'), dirty = false;
    var shut = function () { m.remove(); if (dirty) reload(); };
    m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('.gm-mx')) { e.stopImmediatePropagation(); shut(); } }, true);
    function load() {
      call('adminTkGet', { id: id }).then(function (j) { dirty = true; paint(j); }).catch(function (e) { box.innerHTML = '<button type="button" class="gm-mx">✕</button><p class="tc-err">⚠️ ' + esc(e.message) + '</p>'; });
    }
    function paint(j) {
      var x = j.ticket, w = j.wallet || {};
      box.innerHTML = '<button type="button" class="gm-mx">✕</button>' +
        '<h3>📮 ' + esc(x.title) + ' ' + tkTag(x.st) + (x.star ? ' ⭐' : '') + '</h3>' +
        '<p class="tc-tip"><code>' + esc(x.id) + '</code>・' + esc(x.catName || '') + '・玩家 <b>' + esc(x.cn || x.name) + '</b>（' + esc(x.name) + (x.cls ? '・' + esc(x.cls) : '') + '）・建立 ' + tstr(x.at) + '・負責 GM：' + esc(x.gm || '尚未指派') + '</p>' +
        '<div class="tk-cols"><div>' +
        '<div class="gm-chat tk-chat">' + x.msgs.map(function (y) {
          return '<div class="' + (y.role === 'player' ? 'w' : y.role === 'gm' ? 'b' : 's') + '"><small>' + esc(y.who) + '・' + tstr(y.at) + '</small><span>' + esc(y.text).replace(/\n/g, '<br>') +
            (y.img ? '<br><button type="button" class="tc-btn ghost gm-sm tk-img" data-mid="' + esc(y.id) + '">📷 查看截圖</button>' : '') + '</span></div>';
        }).join('') + '</div>' +
        '<label class="gm-lb">回覆玩家</label><textarea class="gm-mq tk-text" rows="4" maxlength="1000" placeholder="寫給玩家的回覆（玩家看得到）"></textarea>' +
        '<div class="tc-bar"><label class="tk-inl">回覆後狀態<select class="gm-mw tk-rst"><option>已回覆</option><option>處理中</option><option>已完成</option></select></label>' +
        '<input class="gm-mq tk-rres" maxlength="300" placeholder="處理結果（改成已完成時記錄，玩家看得到）" hidden><button class="tc-btn tk-send">✉️ 送出回覆</button></div>' +
        '</div><aside class="tk-side">' +
        '<section class="tc-sec"><h5>🛠 處理</h5>' +
        '<label class="gm-lb">狀態</label><select class="gm-mq tk-st2">' + TK_ST.map(function (s) { return '<option' + (s === x.st ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
        '<label class="gm-lb">處理結果（內部紀錄；改成已完成時會告訴玩家）</label><textarea class="gm-mq tk-res" rows="3" maxlength="300">' + esc(x.result || '') + '</textarea>' +
        '<label class="gm-ck"><input type="checkbox" class="tk-star2"' + (x.star ? ' checked' : '') + '> ⭐ 標記為重要問題</label>' +
        '<div class="tc-bar"><button class="tc-btn tk-save">💾 儲存</button>' + (x.gm === j.me ? '' : '<button class="tc-btn ghost tk-me">🙋 指派給我</button>') + '</div></section>' +
        '<section class="tc-sec"><h5>👤 玩家資料</h5><p class="tc-tip">金幣 ' + fmt(w.starCoin) + '・星鑽 ' + fmt(w.starGem) + '・星願券 ' + fmt(w.wishTicket) + '・碎片 ' + fmt(w.starShard) + '</p>' +
        (can('players') ? '<button class="tc-btn ghost gm-sm tk-pl">查看卡片、道具、貨幣／補發</button> ' : '') + (can('players') ? '<button class="tc-btn ghost gm-sm tk-led">💰 資源紀錄</button>' : '') +
        '<h6 class="tk-h6">最近對這位玩家的 GM 操作<small>補發前先確認，避免重複</small></h6>' +
        (j.logs.length ? '<ul class="tk-logs">' + j.logs.map(function (l) { return '<li><b>' + esc(l.act) + '</b><small>' + tstr(l.at) + '・' + esc(l.by) + '</small>' + (l.reason ? '<span>' + esc(l.reason) + '</span>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="tc-tip">還沒有紀錄</p>') +
        '</section></aside></div>';
      var ch = box.querySelector('.tk-chat'); ch.scrollTop = ch.scrollHeight;
      var rst = box.querySelector('.tk-rst'), rres = box.querySelector('.tk-rres');
      rst.onchange = function () { rres.hidden = rst.value !== '已完成'; };
      box.querySelectorAll('.tk-img').forEach(function (b) {
        b.onclick = function () {
          b.disabled = true; b.textContent = '讀取中…';
          call('tkImg', { mid: b.dataset.mid }).then(function (r) { var im = document.createElement('img'); im.className = 'tk-pic'; im.src = r.src; im.alt = '玩家附加的截圖'; im.onclick = function () { var wv = window.open(); if (wv) wv.document.write('<img src="' + r.src + '" style="max-width:100%">'); }; b.replaceWith(im); })
            .catch(function (e) { b.disabled = false; b.textContent = '📷 查看截圖'; alert(e.message); });
        };
      });
      box.querySelector('.tk-send').onclick = function () {
        var t = box.querySelector('.tk-text').value.trim(); if (!t) return alert('請輸入回覆內容');
        this.disabled = true;
        call('adminTkReply', { id: id, text: t, st: rst.value, result: rres.value }).then(function () { toast('已回覆玩家'); load(); }).catch(function (e) { alert(e.message); load(); });
      };
      box.querySelector('.tk-save').onclick = function () {
        this.disabled = true;
        call('adminTkSet', { id: id, st: box.querySelector('.tk-st2').value, result: box.querySelector('.tk-res').value, star: box.querySelector('.tk-star2').checked }).then(function () { toast('已儲存'); load(); }).catch(function (e) { alert(e.message); load(); });
      };
      var meB = box.querySelector('.tk-me'); if (meB) meB.onclick = function () { call('adminTkSet', { id: id, assign: 'me' }).then(function () { toast('已指派給你'); load(); }).catch(function (e) { alert(e.message); }); };
      var plB = box.querySelector('.tk-pl'); if (plB) plB.onclick = function () { shut(); go('players'); openPlayer(x.name); };
      var ledB = box.querySelector('.tk-led'); if (ledB) ledB.onclick = function () { shut(); ec.ledName = x.name; ec.led = null; ec.tab = 'ledger'; go('econ'); };
    }
    load();
  }
  /* ----- 星辰交易所管理 ----- */
  var mk = { j: null, q: '', lf: 'open', tq: '' };
  function mkName(k) { if (k === 'ex') return '角色專屬素材（全部）'; if (/^dup_/.test(k)) return '重複卡・' + k.slice(4) + '（全部）'; var it = window.CG && CG.mktItem && CG.mktItem(k); return it ? it.zh : k; }
  /* ----- 世界廣播、GM 狀態 ----- */
  var GM_ST = [['public', '🟢', '公開上線', '進入遊戲時，全服玩家收到「星辰管理者降臨」通知'], ['hidden', '🟣', '隱身模式', '不發通知，玩家也看不到你在線，方便查看遊戲狀況'],
    ['event', '🟡', '活動主持', '登場通知寫「正在主持活動」，首頁顯示主持活動中'], ['teach', '🔵', '教學模式', '登場通知寫「正在進行教學」，首頁顯示教學中'],
    ['maint', '🔴', '維護模式', '馬上發送系統維護通知（真正鎖住遊戲請到「系統設定」開維護模式）'], ['off', '⚪', '離線', '發送「星辰管理者已離開」通知，之後進遊戲也不會通知']];
  var BC_TPL = [['msg', '📡', '自訂廣播', '', '', 'purple'], ['notice', '📢', 'GM 公告', '星辰管理者公告', '請各位冒險者查看最新活動。', 'purple'],
    ['reward', '🎁', '發送獎勵', '神秘禮物送達！', '星辰管理者送來了神秘禮物，快到星語信箱領取吧！', 'gold'], ['event', '🎉', '開啟活動', '星光冒險活動正式開啟！', '快去單字冒險參加活動，贏取豐富獎勵！', 'gold'],
    ['shop', '🛍️', '商店更新', '星願商店上新囉！', '星願商店已有新商品上架。', 'green'], ['summon', '🔮', '召喚更新', '星願召喚更新', '星願召喚已開放新的角色。', 'purple'],
    ['guild', '🛡️', '公會活動', '公會守護戰正式開放！', '各位冒險者準備好了嗎？', 'blue'], ['boss', '👹', '魔王召喚', '守護魔王現身！', '星辰世界出現了新的守護魔王！', 'red'],
    ['task', '📘', '學習任務', '新的英文學習任務', '老師發布了新的英文學習任務，一起來挑戰吧！', 'blue']];
  var BC_COL = [['gold', '紫金'], ['purple', '星紫'], ['blue', '星藍'], ['green', '翠綠'], ['red', '警示紅']];
  var bcs = { j: null, f: null };
  function bcForm0() { return { kind: 'msg', title: '', body: '', target: 'all', list: [], color: 'gold', secs: 6, sound: true, fx: true, keep: true, when: 'now', at: '', rw: [] }; }
  function stName(k) { var o = GM_ST.filter(function (x) { return x[0] === k; })[0]; return o ? o[1] + ' ' + o[2] : k; }
  function gmStPicker(me, done) { // 切換 GM 狀態的小視窗（每位管理員都能用）
    var m = gmModal('<h3>👑 我的 GM 狀態</h3><p class="tc-tip">玩家看到的名字：<b>星辰管理者・' + esc(me.disp) + '</b>（只有管理員帳號能顯示這個身分）</p>' +
      '<label class="gm-lb">顯示名稱（最多 12 字）<input class="gm-mq bc-disp" maxlength="12" value="' + esc(me.disp) + '"></label>' +
      '<div class="bc-sts">' + GM_ST.map(function (s) { return '<button type="button" class="bc-st' + (me.st === s[0] ? ' on' : '') + '" data-st="' + s[0] + '"><b>' + s[1] + ' ' + s[2] + '</b><small>' + esc(s[3]) + '</small></button>'; }).join('') + '</div>' +
      '<p class="tc-tip">登場通知在你<b>打開遊戲（index.html）</b>時發出；重新整理、開好幾個分頁、短暫斷線都不會重複，離開超過 10 分鐘再回來才會再通知一次。GM 管理中心本身不算上線。</p>', 'bc-stbox');
    var send = function (st) {
      call('gmStatus', { st: st || me.st, disp: m.querySelector('.bc-disp').value }).then(function (j) { toast('GM 狀態：' + stName(j.me.st) + '・' + j.me.disp); m.remove(); if (done) done(j.me); }).catch(function (e) { alert(e.message); });
    };
    m.querySelectorAll('[data-st]').forEach(function (b) { b.onclick = function () { if (b.dataset.st === 'maint' && !confirm('切換成維護模式會馬上發送系統維護通知給全部玩家，確定嗎？')) return; send(b.dataset.st); }; });
    m.querySelector('.bc-disp').onkeydown = function (e) { if (e.key === 'Enter') send(''); };
  }
  function gmPill(me) { var p = el('tcOv') && el('tcOv').querySelector('.gm-stpill'); if (p && me) { p.hidden = false; p.textContent = stName(me.st) + '・' + me.disp; p._me = me; } }
  /* ----- 活動中心管理（資料存在 Google Drive JSON；狀態、時間、獎勵都由雲端驗證） ----- */
  /* ---------- 🐲 世界王管理（資料在 Google Drive JSON；權限由雲端 gm() 檢查，這裡只是畫面） ---------- */
  var wbs = { j: null, out: '', view: 'today' };
  var WB_STN = { open: '討伐開放中', soon: '尚未開放', dead: '已擊倒', over: '時間結束', paused: '暫停中', none: '沒有世界王' };
  var WB_DOWN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  function wbWhy(t) { var r = prompt(t + '\n請輸入原因（會記錄在管理紀錄）：', ''); return r == null ? null : r.trim(); }
  function paintWb() {
    if (!wbs.j) {
      tcBody('<p class="tc-wait">讀取世界王中…</p>');
      return call('adminWb', { op: 'get' }).then(function (j) { wbs.j = j; paintWb(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + (url() ? '' : '（世界王需要雲端模式）') + '</p>'); });
    }
    var j = wbs.j, C = j.cfg, T = j.today, keys = Object.keys(C.bosses);
    var bossOpt = function (sel) { return keys.map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(C.bosses[k].name) + '</option>'; }).join(''); };
    var h = '<div class="gm-kpis">' + kpi('🐲', '今天的世界王', T ? T.boss.name.split('・').pop() : '—') + kpi('❤️', '剩餘生命', T ? Math.round(T.hp / T.hp0 * 1000) / 10 + '%' : '—') + kpi('📍', '狀態', T ? WB_STN[T.st] || T.st : '—') + kpi('👥', '參加人數', T ? T.players : 0) + kpi('⚔️', '戰鬥場數', T ? T.logs.length : 0) + '</div>' +
      '<div class="tc-bar"><button class="tc-btn ghost gm-sm" data-wv="today"' + (wbs.view === 'today' ? ' style="outline:2px solid #a78bfa"' : '') + '>今日狀態</button><button class="tc-btn ghost gm-sm" data-wv="cfg"' + (wbs.view === 'cfg' ? ' style="outline:2px solid #a78bfa"' : '') + '>設定</button><button class="tc-btn ghost gm-sm" data-wv="hist"' + (wbs.view === 'hist' ? ' style="outline:2px solid #a78bfa"' : '') + '>歷史紀錄</button>' +
      '<button class="tc-btn ghost gm-sm wb-re">↻ 重新整理</button><span style="flex:1"></span><button class="tc-btn ghost gm-sm wb-test">🧪 自我測試</button><button class="tc-btn ghost gm-sm wb-tick">⏱ 立即執行排程</button><button class="tc-btn ghost gm-sm wb-json">📋 複製設定 JSON</button>' +
      '<label class="gm-ck"><input type="checkbox" class="wb-trig"' + (j.trig ? ' checked' : '') + '> 自動排程（每 10 分鐘：建立世界王、開放前 10 分鐘與開放通知、結算並寄獎）</label></div>' +
      (wbs.out ? '<div class="tc-tip">' + wbs.out + '</div>' : '');
    if (wbs.view === 'today') {
      h += '<section class="tc-sec"><h5>🐲 今天的世界王<small>' + (T ? T.day + '｜' + T.open + '～' + T.close + '（台灣時間）' : '今天還沒有建立（排程或玩家第一次打開時自動建立）') + '</small></h5>' +
        (T ? '<p>' + esc(T.boss.name) + '：' + fmt(T.hp) + ' / ' + fmt(T.hp0) + (T.killer ? '｜最後一擊：' + esc(T.killer) : '') + (T.settled ? '｜✅ 已結算（排名獎勵 ' + T.settled.n + ' 份、補寄 ' + T.settled.auto + ' 份）' : '') + '</p>' +
          '<div class="tc-bar">' + (T.st === 'paused' ? '<button class="tc-btn wb-op" data-op="resume">▶ 重新開啟</button>' : '<button class="tc-btn ghost wb-op" data-op="pause">⏸ 暫停討伐</button>') + '<button class="tc-btn ghost wb-op" data-op="settle"' + (T.settled ? ' disabled' : '') + '>🏁 立即結算並寄獎</button>' +
          '<input class="gm-mq wb-rname" placeholder="玩家帳號"><button class="tc-btn ghost wb-reissue">📮 補發這位玩家已達成的獎勵</button></div>' : '') +
        '<form class="wb-sum tc-bar"><b>召喚／更換世界王：</b><select class="gm-mq" name="key">' + bossOpt(T ? T.key : C.week[new Date(j.now + 8 * 36e5).getUTCDay()]) + '</select><label>生命值 <input class="gm-mq" name="hp" type="number" min="10000" placeholder="空白＝預設" style="width:130px"></label>' +
        '<label>開放 <input class="gm-mq" name="open" value="' + esc(C.open) + '" style="width:70px"></label><label>結束 <input class="gm-mq" name="close" value="' + esc(C.close) + '" style="width:70px"></label><label class="gm-ck"><input type="checkbox" name="force"> 強制更換（已有人挑戰時）</label><button class="tc-btn">召喚</button></form></section>' +
        '<section class="tc-sec"><h5>🏆 傷害排行（前 50）</h5><div class="gm-rkpl"><table class="tc-table"><thead><tr><th>名次</th><th>帳號</th><th>角色</th><th>班級</th><th>傷害</th><th>挑戰</th></tr></thead><tbody>' +
        (T && T.board.length ? T.board.map(function (x) { return '<tr><td>' + x.r + '</td><td>' + esc(x.name) + '</td><td>' + esc(x.cn || '') + '</td><td>' + esc(x.cls || '') + '</td><td>' + fmt(x.dmg) + '</td><td>' + (x.n || 0) + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="tc-tip">還沒有傷害紀錄</td></tr>') + '</tbody></table></div></section>' +
        '<section class="tc-sec"><h5>📜 戰鬥紀錄（最近 150 場）<small>「可疑」＝回合數不合理、戰鬥時間太短或傷害超過單場上限（超過的部分不計）</small></h5><div class="gm-rkpl"><table class="tc-table"><thead><tr><th>時間</th><th>帳號</th><th>回報傷害</th><th>採計</th><th>回合</th><th>秒數</th><th>Combo</th><th>階段</th><th>備註</th></tr></thead><tbody>' +
        (T && T.logs.length ? T.logs.map(function (l) { return '<tr' + (l.f ? ' style="background:rgba(248,113,113,.15)"' : '') + '><td><small>' + new Date(l.at).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) + '</small></td><td>' + esc(l.n) + '</td><td>' + fmt(l.raw) + '</td><td>' + fmt(l.d) + '</td><td>' + l.t + '</td><td>' + l.s + '</td><td>' + l.c + '</td><td>' + l.ph + '</td><td>' + (l.k ? '💥 最後一擊 ' : '') + esc(l.f || '') + '</td></tr>'; }).join('') : '<tr><td colspan="9" class="tc-tip">還沒有戰鬥</td></tr>') + '</tbody></table></div></section>';
    } else if (wbs.view === 'hist') {
      var H = j.hist || {}, ks = Object.keys(H).sort().reverse();
      h += '<section class="tc-sec"><h5>📅 近 60 天<small>動態生命值用最近 7 天的平均參與人數與每場平均傷害估算</small></h5><table class="tc-table"><thead><tr><th>日期</th><th>世界王</th><th>結果</th><th>參加</th><th>戰鬥</th><th>總傷害</th></tr></thead><tbody>' +
        (ks.length ? ks.map(function (k) { var x = H[k]; return '<tr><td>' + k + '</td><td>' + esc(x.boss) + '</td><td>' + (x.dead ? '✅ 擊倒' : '剩 ' + Math.round(x.hp / x.hp0 * 100) + '%') + '</td><td>' + x.players + '</td><td>' + x.battles + '</td><td>' + fmt(x.dmg) + ' / ' + fmt(x.hp0) + '</td></tr>'; }).join('') : '<tr><td colspan="6" class="tc-tip">還沒有紀錄</td></tr>') + '</tbody></table></section>';
    } else {
      var n = function (k, lab, w) { return '<label>' + lab + ' <input class="gm-mq" name="' + k + '" value="' + esc(C[k]) + '" style="width:' + (w || 80) + 'px"></label>'; }, ck = function (k, lab) { return '<label class="gm-ck"><input type="checkbox" name="' + k + '"' + (C[k] ? ' checked' : '') + '> ' + lab + '</label>'; };
      h += '<form class="wb-cfg"><section class="tc-sec"><h5>⚙️ 基本規則</h5><div class="tc-bar" style="flex-wrap:wrap">' + n('open', '開放', 70) + n('close', '結束', 70) + n('tries', '每日次數', 50) + n('turns', '回合上限', 50) + n('moveT', '轉珠秒數', 50) + n('minLv', '解鎖等級', 50) + n('minPw', '最低戰力') + n('recPw', '推薦戰力') + n('cap', '單場傷害上限', 110) + n('last', '最後一擊徽章', 50) + '</div>' +
        '<div class="tc-bar" style="flex-wrap:wrap">' + ck('auto', '依星期自動輪替') + ck('dyn', '動態生命值') + n('coef', '動態係數 %', 50) + ck('rank', '排名獎勵') + ck('mail', '結算自動寄出未領獎勵') + ck('notify', '全服通知') + '</div></section>' +
        '<section class="tc-sec"><h5>📅 每週輪替</h5><div class="tc-bar" style="flex-wrap:wrap">' + C.week.map(function (k, i) { return '<label>' + WB_DOWN[i] + ' <select class="gm-mq" name="w' + i + '">' + bossOpt(k) + '</select></label>'; }).join('') + '</div></section>' +
        '<section class="tc-sec"><h5>🐉 世界王數值</h5><div class="gm-rkpl"><table class="tc-table"><thead><tr><th>世界王</th><th>名稱</th><th>生命值</th><th>攻擊力</th><th>首次 CD</th><th>CD</th><th>說明</th><th>圖片（assets/… 或 https://…，空白＝預設）</th></tr></thead><tbody>' +
        keys.map(function (k) { var b = C.bosses[k]; return '<tr data-boss="' + k + '"><td>' + k + '</td><td><input class="gm-mq" data-f="name" value="' + esc(b.name) + '"></td><td><input class="gm-mq" data-f="hp" type="number" value="' + b.hp + '" style="width:110px"></td><td><input class="gm-mq" data-f="atk" type="number" value="' + b.atk + '" style="width:80px"></td><td><input class="gm-mq" data-f="cd1" type="number" value="' + b.cd1 + '" style="width:50px"></td><td><input class="gm-mq" data-f="cd" type="number" value="' + b.cd + '" style="width:50px"></td><td><input class="gm-mq" data-f="desc" value="' + esc(b.desc) + '"></td><td><input class="gm-mq" data-f="art" value="' + esc(b.art || '') + '"></td></tr>'; }).join('') + '</tbody></table></div></section>' +
        '<section class="tc-sec"><h5>🎁 獎勵與商店（JSON）<small>join 每日參與、dmg [傷害, 金幣, 星鑽, 徽章]、srv 全服進度、rankRw [名次從, 到, 金幣, 星鑽, 星願券, 徽章]、shop 商店。雲端存檔時會逐欄檢查。</small></h5>' +
        '<textarea class="gm-mq" name="rwjson" rows="14" style="width:100%;font-family:monospace">' + esc(JSON.stringify({ join: C.join, dmg: C.dmg, srv: C.srv, rankRw: C.rankRw, shop: C.shop }, null, 1)) + '</textarea></section>' +
        '<div class="tc-bar"><button class="tc-btn">💾 儲存設定</button><button type="button" class="tc-btn ghost wb-def">還原成預設值（還沒存檔）</button></div></form>';
    }
    tcBody(h);
    var B = el('tcOv').querySelector('.tc-body');
    B.querySelectorAll('[data-wv]').forEach(function (b) { b.onclick = function () { wbs.view = b.dataset.wv; wbs.out = ''; paintWb(); }; });
    B.querySelector('.wb-re').onclick = function () { wbs.j = null; wbs.out = ''; paintWb(); };
    B.querySelector('.wb-test').onclick = function () { call('adminWb', { op: 'test' }).then(function (r) { wbs.out = (r.ok ? '✅ 自我測試全部通過' : '⚠️ 自我測試有項目失敗') + '（假資料，不會寫入正式資料、不會寄信）：<br>' + r.steps.map(function (s) { return (s.ok ? '✅ ' : '❌ ') + esc(s.name); }).join('<br>'); paintWb(); }).catch(function (e) { toast(e.message); }); };
    B.querySelector('.wb-tick').onclick = function () { call('adminWb', { op: 'tick' }).then(function (r) { wbs.out = '⏱ 排程執行完成：' + (r.done.length ? r.done.map(esc).join('；') : '目前沒有需要處理的'); wbs.j = null; paintWb(); }).catch(function (e) { toast(e.message); }); };
    B.querySelector('.wb-json').onclick = function () { var s = JSON.stringify(C, null, 1); (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(function () { toast('已複製設定 JSON'); }).catch(function () { prompt('複製這段 JSON：', s); }); };
    B.querySelector('.wb-trig').onchange = function () { var on = this.checked; call('adminWb', { op: 'trig', on: on }).then(function (r) { wbs.j.trig = r.trig; toast(r.trig ? '已開啟自動排程' : '已關閉自動排程'); paintWb(); }).catch(function (e) { toast(e.message); wbs.j = null; paintWb(); }); };
    var run = function (d, ok) { return call('adminWb', d).then(function (r) { toast(ok(r)); wbs.j = null; paintWb(); }).catch(function (e) { toast('⚠️ ' + e.message); }); };
    B.querySelectorAll('.wb-op').forEach(function (b) { b.onclick = function () { var op = b.dataset.op, why = wbWhy(b.textContent); if (why == null) return; if (op === 'settle' && !confirm('立即結算會結束今天的討伐並寄出排名獎勵，確定嗎？')) return; run({ op: op, reason: why }, function () { return '✅ 完成'; }); }; });
    var ri = B.querySelector('.wb-reissue'); if (ri) ri.onclick = function () { var nm = B.querySelector('.wb-rname').value.trim(); if (!nm) return toast('請輸入玩家帳號'); var why = wbWhy('補發 ' + nm + ' 的世界王獎勵'); if (why == null) return; run({ op: 'reissue', name: nm, reason: why }, function (r) { return '✅ 補發 ' + r.n + ' 份（已寄過的不會重複寄）'; }); };
    var sf = B.querySelector('.wb-sum'); if (sf) sf.onsubmit = function (e) { e.preventDefault(); var why = wbWhy('召喚世界王'); if (why == null) return; run({ op: 'summon', key: sf.key.value, hp: sf.hp.value, open: sf.open.value.trim(), close: sf.close.value.trim(), force: sf.force.checked, reason: why }, function () { return '✅ 已召喚世界王'; }); };
    var cf = B.querySelector('.wb-cfg'); if (cf) {
      cf.querySelector('.wb-def').onclick = function () { wbs.j.cfg = JSON.parse(JSON.stringify(j.def)); paintWb(); toast('已填入預設值，按「儲存設定」才會生效'); };
      cf.onsubmit = function (e) {
        e.preventDefault(); var o = {}, f = cf.elements;
        ['open', 'close', 'tries', 'turns', 'moveT', 'minLv', 'minPw', 'recPw', 'cap', 'last', 'coef'].forEach(function (k) { o[k] = f[k].value.trim(); });
        ['auto', 'dyn', 'rank', 'mail', 'notify'].forEach(function (k) { o[k] = f[k].checked; });
        o.week = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return f['w' + i].value; });
        o.bosses = {}; cf.querySelectorAll('[data-boss]').forEach(function (tr) { var b = o.bosses[tr.dataset.boss] = {}; tr.querySelectorAll('[data-f]').forEach(function (x) { b[x.dataset.f] = x.value.trim(); }); });
        try { Object.assign(o, JSON.parse(f.rwjson.value)); } catch (er) { return toast('⚠️ 獎勵 JSON 格式錯誤：' + er.message); }
        var why = wbWhy('儲存世界王設定'); if (why == null) return;
        run({ op: 'save', cfg: o, reason: why }, function () { return '✅ 世界王設定已儲存'; });
      };
    }
  }
  /* ---------- ⚡ 即時層（Firebase）：狀態與測試；權限由雲端 superOnly 檢查 ---------- */
  var rts = { j: null, out: '' };
  function paintRt() {
    if (!rts.j) { tcBody('<p class="tc-wait">讀取中…</p>'); return call('adminRt', { op: 'get' }).then(function (j) { rts.j = j; paintRt(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '（需要上傳「星語即時層.gs」並重新部署）</p>'); }); }
    var j = rts.j, cli = window.ZODIAC_CLOUD && ZODIAC_CLOUD.rtdb;
    tcBody('<div class="gm-kpis">' + kpi('⚡', '雲端推送', j.on ? '已設定' : '未設定') + kpi('🌐', '網頁監聽', cli ? '已設定' : '未設定') + '</div>' +
      '<section class="tc-sec"><h5>⚡ Firebase 即時層<small>Apps Script 驗證並寫入正式資料後，把公開、不含個資的最新狀態（世界王血量、活動版本、GM 登場廣播）推到 Firebase；學生網頁直接收到推送，不用每幾秒問 Apps Script。正式資料仍全部在 Apps Script／Google Drive。</small></h5>' +
      '<p>資料庫：<code>' + esc(j.url) + '</code></p>' +
      (j.on ? '' : '<div class="tc-tip">還沒有設定密鑰：Firebase 主控台 → ⚙ 專案設定 → 服務帳戶 → 資料庫密鑰 → 顯示並複製；再到 Apps Script → ⚙ 專案設定 → 指令碼屬性 → 新增屬性 <b>FB_SECRET</b>，值貼上密鑰。不要把密鑰貼在網頁或聊天裡。</div>') +
      (j.err ? '<div class="tc-tip" style="background:#fee2e2">最近一次推送失敗：' + esc(j.err) + '</div>' : '') +
      '<div class="tc-bar"><button class="tc-btn rt-test"' + (j.on ? '' : ' disabled') + '>🧪 測試推送</button><button class="tc-btn ghost gm-sm rt-re">↻ 重新整理</button></div>' +
      (rts.out ? '<div class="tc-tip">' + rts.out + '</div>' : '') +
      '<p class="tc-tip">Firebase 安全規則（Realtime Database → 規則）請設成：<br><code>{ "rules": { ".read": false, ".write": false, "pub": { ".read": true, ".write": false } } }</code><br>免費方案最多 100 條同時連線：每個開著的分頁一條，切到背景 3 分鐘會自動斷開。</p></section>');
    var B = el('tcOv').querySelector('.tc-body');
    B.querySelector('.rt-re').onclick = function () { rts.j = null; rts.out = ''; paintRt(); };
    B.querySelector('.rt-test').onclick = function () { this.disabled = true; call('adminRt', { op: 'test' }).then(function (r) { rts.out = '✅ 寫入成功（' + r.ms + ' 毫秒）<br>' + (r.pubRead ? '✅ 公開資料可以讀取' : '❌ 讀不到 /pub：請檢查安全規則') + '<br>' + (r.privLocked ? '✅ 其他資料已鎖住（學生讀不到）' : '⚠️ 根目錄可以被讀取：請改安全規則') + '<br>已同步今天的世界王與活動版本。'; rts.j = null; paintRt(); }).catch(function (e) { rts.out = '❌ ' + esc(e.message); paintRt(); }); };
  }
  /* ---------- 📈 Firebase 用量：GAS 端的估算計數（不是官方計費數據）＋高耗用功能暫停開關 ---------- */
  var fbs = { j: null, out: '' };
  var FB_MOD = { pub: '公開推送（世界王／GM）', rtdb: '通訊錄＋信箱鏡像（RTDB 寫）', fs: 'Firestore 寫入（公會等）', fsr: 'Firestore 讀取', api_soc: '通訊錄動作', api_mail: '信箱動作', api_mkt: '交易所', api_mp: '多人遊戲', api_party: '同樂會', api_xw: '跨站世界', api_cafe: '咖啡館', api_guild: '公會', api_tk: '客服回報', api_sync: '定期檢查', api_learn: '學習紀錄', api_admin: '管理端', api_auth: '登入', api_save: '存檔／錢包', api_other: '其他雲端動作' };
  function fbApiTotal(d) { var t = 0; Object.keys(d || {}).forEach(function (k) { if (k.slice(0, 4) === 'api_') t += +d[k] || 0; }); return t; }
  function fbBar(v, q) { var p = q > 0 ? Math.min(100, Math.round(v / q * 100)) : 0; var c = p >= 90 ? '#dc2626' : p >= 75 ? '#f59e0b' : p >= 50 ? '#eab308' : '#22c55e'; return '<div style="background:#e2e8f0;border-radius:5px;height:9px;overflow:hidden;margin:3px 0 2px"><div style="width:' + p + '%;height:100%;background:' + c + '"></div></div>'; }
  function paintFb() {
    if (!fbs.j) { tcBody('<p class="tc-wait">讀取中…</p>'); return call('adminFb', { op: 'get' }).then(function (j) { fbs.j = j; paintFb(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); }); }
    var j = fbs.j, d = j.days[j.days.length - 1] || {}, fm = j.feat || {}, conns = j.conns || 0;
    var Q = { conn: 100, fs: 20000, fsr: 50000, dl: 10 * 1024 * 1024 * 1024 }; // Spark 每日免費額度
    var worst = Math.max(Math.round(conns / Q.conn * 100), Math.round((d.fs || 0) / Q.fs * 100), Math.round((d.fsr || 0) / Q.fsr * 100));
    var warn = worst >= 90 ? '<div class="tc-tip" style="background:#fee2e2">🔴 有一項估算用量已達今日免費額度 90% 以上，建議立刻暫停下方高耗用功能。</div>' : worst >= 75 ? '<div class="tc-tip" style="background:#fef3c7">🟠 有一項估算用量已達今日免費額度 75% 以上，請留意。</div>' : worst >= 50 ? '<div class="tc-tip" style="background:#fef9c3">🟡 有一項估算用量已達今日免費額度 50%。</div>' : '';
    var ck = function (k, label, note) { return '<label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" data-feat="' + k + '"' + (fm[k] !== false ? ' checked' : '') + '><span><b>' + label + '</b><br><small>' + note + '</small></span></label>'; };
    tcBody('<div class="gm-kpis">' + kpi('🧑‍🤝‍🧑', '即時連線', (conns < 0 ? '？' : conns) + ' / ' + Q.conn) + kpi('📅', '今日 RTDB 寫入', String(d.rtdb || 0)) + kpi('🔥', '今日 Firestore 讀/寫', (d.fsr || 0) + ' / ' + (d.fs || 0)) + kpi('☁️', '今日雲端動作', String(fbApiTotal(d))) + '</div>' +
      '<section class="tc-sec"><h5>📈 Firebase 免費額度估算<small>Apps Script 端累計的呼叫次數，<b>不是</b> Firebase 官方計費數據；正式用量以 Firebase 主控台為準。下載流量（10 GB/月）與儲存量（1 GB）此頁無法估算，請到主控台查看。</small></h5>' +
      warn +
      '<p><b>即時連線數</b>（上限 100）' + fbBar(conns, Q.conn) + '</p>' +
      '<p><b>Firestore 寫入</b>（每日 20,000）' + fbBar(d.fs || 0, Q.fs) + '<b>Firestore 讀取</b>（每日 50,000）' + fbBar(d.fsr || 0, Q.fsr) + '</p>' +
      '<p>RTDB 即時鏡像寫入（估算）：今日 ' + (d.rtdb || 0) + ' 次、公開推送 ' + (d.pub || 0) + ' 次。RTDB 沒有每日寫入上限，但同時連線數與下載量有上限。</p>' +
      '<div class="tc-bar"><button class="tc-btn ghost gm-sm fb-re">↻ 重新整理</button><span style="font-size:12px;color:#64748b">資料時間：' + esc(j.at || '') + '</span></div>' +
      (d.d ? '<p style="font-size:12px;color:#64748b">今日（' + esc(d.d) + '）依模組估算：' + Object.keys(FB_MOD).map(function (k) { return d[k] ? FB_MOD[k] + ' ' + d[k] : ''; }).filter(Boolean).join('、') + '</p>' : '') +
      '<details style="margin-top:6px"><summary style="font-size:12px;cursor:pointer">近 14 天逐日計數</summary><table class="tc-table" style="font-size:12px"><tr><th>日期</th><th>RTDB</th><th>推送</th><th>FS 寫</th><th>FS 讀</th><th>雲端動作</th></tr>' + j.days.map(function (x) { return '<tr><td>' + esc(x.d || '') + '</td><td>' + (x.rtdb || 0) + '</td><td>' + (x.pub || 0) + '</td><td>' + (x.fs || 0) + '</td><td>' + (x.fsr || 0) + '</td><td>' + fbApiTotal(x) + '</td></tr>'; }).join('') + '</table></details>' +
      '</section>' +
      '<section class="tc-sec"><h5>🎚️ 高耗用功能暫停開關<small>關掉之後，該功能退回原本的 Apps Script 模式（較慢但不花 Firebase 額度）。設定立即生效，學生端重新連線後套用。</small></h5>' +
      ck('pub', '公開推送（世界王血量、GM 登場）', '關閉後學生端退回定期輪詢') +
      ck('soc', '通訊錄＋密語即時（RTDB）', '關閉後密語退回 10 秒輪詢、好友異動即時同步暫停') +
      ck('mail', '信箱即時鏡像（RTDB）', '關閉後信箱退回掃表模式') +
      ck('save', '存檔 Firestore 鏡像', '關閉後玩家讀存檔退回 Apps Script（較慢）') +
      '<div class="tc-bar"><button class="tc-btn fb-feat">💾 儲存開關</button></div>' +
      (fbs.out ? '<div class="tc-tip">' + fbs.out + '</div>' : '') + '</section>');
    var B = el('tcOv').querySelector('.tc-body');
    B.querySelector('.fb-re').onclick = function () { fbs.j = null; fbs.out = ''; paintFb(); };
    B.querySelector('.fb-feat').onclick = function () {
      var feat = {}; B.querySelectorAll('[data-feat]').forEach(function (i) { feat[i.dataset.feat] = i.checked; });
      this.disabled = true; call('adminFb', { op: 'feat', feat: feat }).then(function (r) { fbs.out = '✅ 已儲存：' + Object.keys(r.feat).map(function (k) { return FB_MOD[k] ? FB_MOD[k].split('（')[0] : k; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 5).join('、') + '…立即生效'; fbs.j = null; paintFb(); }).catch(function (e) { fbs.out = '❌ ' + esc(e.message); paintFb(); });
    };
  }
  var evs = { j: null, f: null, id: '', flt: '', det: null, out: '' };
  var EV_STC = { draft: '', sched: ' ok', live: ' ok', paused: ' warn', off: ' warn', arch: '' };
  var EV_PHN = { hide: '未上架', soon: '預告中', on: '進行中', claim: '領獎期', paused: '暫停中', over: '已結束' };
  function evTw(ms) { return ms ? new Date(ms + 8 * 3600000).toISOString().slice(0, 16) : ''; } // 台灣時間 → datetime-local
  function evMs(s) { var t = s ? Date.parse(s + ':00+08:00') : 0; return isFinite(t) ? t : 0; }
  function evMd(ms) { var d = new Date(ms + 8 * 3600000); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); }
  function evBlank() {
    var t = Date.now(), d0 = new Date(t + 8 * 3600000); d0.setUTCHours(0, 0, 0, 0); var s = d0.getTime() - 8 * 3600000 + 864e5;
    return { title: '', sub: '', desc: '', cat: 'learn', poster: '', color: '#6d4fd8', pin: 0, start: s, end: s + 7 * 864e5 - 60000, minLv: 0, minPw: 0, cls: [], link: '', matx: 2,
      tasks: [{ m: 'login', n: 3, name: '', rw: [{ k: 'starCoin', n: 300 }] }], shop: { name: '活動點數', items: [] }, rank: { on: false, m: 'xdays', top: 20, min: 1, tiers: [{ from: 1, to: 1, rw: [{ k: 'starGem', n: 50 }] }] } };
  }
  function evRwRows(list, path, pt) {
    return '<div class="tc-rw">' + (list || []).map(function (r, i) {
      return '<div class="tc-rwrow"><select data-ev="' + path + '.' + i + '.k">' + (pt ? '<option value="evpt"' + (r.k === 'evpt' ? ' selected' : '') + '>🎖️ 活動點數</option>' : '') + rwOptions(r.k) + '</select><input type="number" min="1" max="1000000" value="' + (r.n || 1) + '" data-ev="' + path + '.' + i + '.n"><button type="button" class="tc-btn ghost danger gm-sm" data-evdel="' + path + '.' + i + '">✕</button></div>';
    }).join('') + ((list || []).length < 10 ? '<button type="button" class="tc-btn ghost gm-sm" data-evadd="' + path + '">＋ 獎勵</button>' : '') + '</div>';
  }
  function evGetP(o, p) { return p.split('.').reduce(function (x, k) { return x == null ? x : x[k]; }, o); }
  var EV_PICS = [['', '預設魔女'], ['assets/cg/summon-reference/ny-dark.webp', '露娜（新年・暗）'], ['assets/cg/summon-reference/ny-light.webp', '奧瑞斯（新年・光）'], ['assets/cg/summon-reference/ny-wood.webp', '洛恩（新年・木）'], ['assets/cg/ny-fire.jpg', '雷恩（新年・火）'], ['assets/cg/ny-water.jpg', '艾琳（新年・水）'], ['assets/cg/ny-dark.jpg', '露娜卡圖'], ['assets/cg/ny-light.jpg', '奧瑞斯卡圖'], ['assets/cg/ny-wood.jpg', '洛恩卡圖'], ['assets/worldboss/boss-dark.webp', '星蝕龍皇']]; // GM 活動海報快速選圖
  /* 網站圖片選擇器：用 GitHub 公開 API 讀取 repo 檔案清單，列出 assets/ 底下所有圖片（新上傳的圖自動出現）。
   * 只列 assets/（雲端只接受 assets/… 路徑）；清單在這個分頁快取 10 分鐘。 */
  var AP_REPO = { owner: 'sindy1687', repo: 'English20261219-playing', branch: 'main' }, AP_PAGE = 60;
  function apSite() { // 目前網頁在 repo 裡的資料夾（鏡像站是「星語魔法學院/」）
    var h = location.hostname, m = /^([^.]+)\.github\.io$/i.exec(h), seg = decodeURIComponent(location.pathname).split('/').filter(Boolean);
    var owner = m ? m[1] : AP_REPO.owner, repo = m && seg.length ? seg.shift() : AP_REPO.repo;
    if (!m) { var i = seg.indexOf(AP_REPO.repo); seg = i >= 0 ? seg.slice(i + 1) : []; }
    seg.pop(); return { owner: owner, repo: repo, pre: seg.length ? seg.join('/') + '/' : '' };
  }
  function apList() { // 沒有發布到網站的資料夾（_config.yml）不列出來
    var S = apSite(), key = 'gm-aplist:' + S.owner + '/' + S.repo + '/' + S.pre;
    try { var c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && Date.now() - c.at < 6e5) return Promise.resolve(c.list); } catch (e) { }
    return fetch('https://api.github.com/repos/' + S.owner + '/' + S.repo + '/git/trees/' + AP_REPO.branch + '?recursive=1').then(function (r) {
      if (r.status === 403 || r.status === 429) throw new Error('GitHub 讀取次數暫時用完（每小時 60 次），請過一陣子再試，或直接在欄位輸入路徑');
      if (!r.ok) throw new Error('讀不到網站檔案清單（' + r.status + '）');
      return r.json();
    }).then(function (j) {
      var P = S.pre + 'assets/', list = (j.tree || []).filter(function (t) { return t.type === 'blob' && t.path.indexOf(P) === 0 && !/^assets\/(math|coffee|line_stickers|source-chars|(rpg\/)?0[1-7]-[^\/]+|rpg\/forest-(recovery-work|equipment-26))\//.test(t.path.slice(S.pre.length)) && /\.(png|jpe?g|webp|gif|svg)$/i.test(t.path) && !/\s/.test(t.path); })
        .map(function (t) { return { p: t.path.slice(S.pre.length), kb: Math.round((t.size || 0) / 1024) }; });
      try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), list: list })); } catch (e) { }
      return list;
    });
  }
  function assetPicker(cur, done) {
    var ov = document.createElement('div'); ov.className = 'ap-ov';
    ov.innerHTML = '<div class="ap-box" role="dialog" aria-label="選擇網站圖片"><header><b>📁 選擇網站圖片</b><small>列出網站 assets/ 資料夾的所有圖片（上傳到 GitHub 後就會出現）</small><button type="button" class="ap-x" aria-label="關閉">✕</button></header>' +
      '<div class="ap-bar"><select class="gm-mq ap-dir" aria-label="資料夾"><option value="">所有資料夾</option></select><input class="gm-mq ap-q" type="search" placeholder="搜尋檔名，例如 ny、dragon、boss"><span class="ap-n"></span></div>' +
      '<div class="ap-grid"><p class="tc-wait">讀取圖片清單中…</p></div><div class="ap-more"></div></div>';
    document.body.appendChild(ov);
    var L = [], shown = AP_PAGE, q = ov.querySelector('.ap-q'), dir = ov.querySelector('.ap-dir'), grid = ov.querySelector('.ap-grid');
    var shut = function () { ov.remove(); document.removeEventListener('keydown', key); }, key = function (e) { if (e.key === 'Escape') shut(); };
    document.addEventListener('keydown', key);
    ov.querySelector('.ap-x').onclick = shut; ov.onclick = function (e) { if (e.target === ov) shut(); };
    function paint() {
      var w = q.value.trim().toLowerCase(), d = dir.value, R = L.filter(function (x) { return (!d || x.p.indexOf(d) === 0) && (!w || x.p.toLowerCase().indexOf(w) >= 0); });
      ov.querySelector('.ap-n').textContent = R.length + ' 張';
      grid.innerHTML = R.length ? R.slice(0, shown).map(function (x) { var n = x.p.split('/'); return '<button type="button" class="ap-it' + (x.p === cur ? ' on' : '') + '" data-p="' + esc(x.p) + '" title="' + esc(x.p) + '"><img src="' + esc(x.p) + '" alt="" loading="lazy"><small>' + esc(n[n.length - 1]) + '</small><em>' + esc(n.slice(1, -1).join('/')) + (x.kb ? '・' + x.kb + 'KB' : '') + '</em></button>'; }).join('') : '<p class="tc-tip">沒有符合的圖片</p>';
      var mb = ov.querySelector('.ap-more'); mb.innerHTML = R.length > shown ? '<button type="button" class="tc-btn ghost">再顯示 ' + Math.min(AP_PAGE, R.length - shown) + ' 張（還有 ' + (R.length - shown) + ' 張）</button>' : '';
      if (mb.firstChild) mb.firstChild.onclick = function () { shown += AP_PAGE; paint(); };
      grid.querySelectorAll('.ap-it').forEach(function (b) { b.onclick = function () { shut(); done(b.dataset.p); }; });
    }
    q.oninput = function () { shown = AP_PAGE; paint(); }; dir.onchange = q.oninput;
    apList().then(function (list) {
      L = list.slice().sort(function (a, b) { return a.p < b.p ? -1 : 1; });
      var D = {}; L.forEach(function (x) { var a = x.p.split('/'); for (var i = 2; i < a.length; i++) { var k = a.slice(0, i).join('/') + '/'; D[k] = (D[k] || 0) + 1; } });
      dir.innerHTML = '<option value="">所有資料夾（' + L.length + '）</option>' + Object.keys(D).sort().map(function (k) { var dep = k.split('/').length - 3; return '<option value="' + esc(k) + '">' + new Array(dep + 1).join('　') + esc(k.replace(/^assets\//, '').replace(/\/$/, '').split('/').pop()) + '（' + D[k] + '）</option>'; }).join('');
      var cd = cur && cur.lastIndexOf('/') > 0 ? cur.slice(0, cur.lastIndexOf('/') + 1) : ''; if (cd && D[cd]) dir.value = cd;
      paint(); q.focus();
    }).catch(function (e) { grid.innerHTML = '<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'; });
  }
  function evSetP(o, p, v) { var a = p.split('.'), k = a.pop(), x = a.length ? evGetP(o, a.join('.')) : o; if (x) x[k] = v; } // 最外層欄位（活動名稱、說明…）直接存在 o 上
  function paintEvents() {
    if (!evs.j) {
      tcBody('<p class="tc-wait">讀取活動中…</p>');
      return call('adminEvList').then(function (j) { evs.j = j; paintEvents(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + (url() ? '' : '（活動中心需要雲端模式）') + '</p>'); });
    }
    if (evs.f) return paintEvEdit();
    if (evs.det) return paintEvDet();
    var j = evs.j, L = j.list.filter(function (e) { return !evs.flt || (evs.flt === 'act' ? /^(soon|on|claim|paused)$/.test(e.ph) : e.st === evs.flt); });
    var cnt = function (f) { return j.list.filter(f).length; };
    tcBody('<div class="gm-kpis">' + kpi('🎉', '進行中', cnt(function (e) { return e.ph === 'on'; })) + kpi('📣', '預告中', cnt(function (e) { return e.ph === 'soon'; })) + kpi('🎁', '領獎期', cnt(function (e) { return e.ph === 'claim'; })) + kpi('⏰', '排程中', cnt(function (e) { return e.st === 'sched'; })) + kpi('📝', '草稿', cnt(function (e) { return e.st === 'draft'; })) + '</div>' +
      '<section class="tc-sec"><h5>🎉 活動列表<small>首頁右下角輪播最多 5 張（置頂數字大的先顯示）。時間以台灣時間、雲端時間判定；活動結束後有 ' + j.claimDays + ' 天領獎期。資料全部存在 Google Drive JSON。</small></h5>' +
      '<div class="tc-bar"><button class="tc-btn ev-new">＋ 新增活動</button><select class="gm-mq ev-flt"><option value="">全部（' + j.list.length + '）</option><option value="act"' + (evs.flt === 'act' ? ' selected' : '') + '>上架中（預告／進行／領獎）</option>' + Object.keys(j.sts).map(function (k) { return '<option value="' + k + '"' + (evs.flt === k ? ' selected' : '') + '>' + j.sts[k] + '</option>'; }).join('') + '</select>' +
      '<button class="tc-btn ghost gm-sm ev-re">↻ 重新整理</button><span style="flex:1"></span><button class="tc-btn ghost gm-sm ev-test">🧪 自我測試</button><button class="tc-btn ghost gm-sm ev-tick">⏱ 立即執行排程</button>' +
      '<label class="gm-ck"><input type="checkbox" class="ev-trig"' + (j.trig ? ' checked' : '') + '> 自動排程（每 10 分鐘：排程發布、排行榜結算、領獎期結束自動寄送）</label></div>' +
      (evs.out ? '<div class="tc-tip ev-out">' + evs.out + '</div>' : '') +
      '<div class="gm-rkpl"><table class="tc-table"><thead><tr><th>活動</th><th>分類</th><th>狀態</th><th>期間（台灣時間）</th><th>置頂</th><th>版本</th><th>操作</th></tr></thead><tbody>' + (L.length ? L.map(function (e) {
        var b = function (op, t, cls) { return '<button class="tc-btn ghost gm-sm' + (cls || '') + '" data-evop="' + op + '">' + t + '</button>'; }, ops = [];
        ops.push(b('edit', '編輯'), b('copy', '複製'), b('det', '統計'));
        if (e.st === 'draft' || e.st === 'off' || e.st === 'sched') { if (e.start > j.now) ops.push(b('preview', '預告')); ops.push(b('sched', '排程'), b('publish', '立即發布')); }
        if (e.st === 'live') ops.push(b('pause', '暫停'));
        if (e.st === 'paused') ops.push(b('resume', '恢復'));
        if (e.st === 'live' || e.st === 'paused' || e.st === 'sched') ops.push(b('off', '下架', ' danger'));
        if (e.st !== 'arch' && (e.st !== 'live' || e.ph === 'over')) ops.push(b('arch', '封存'));
        if (e.st === 'arch') ops.push(b('unarch', '取消封存'));
        return '<tr data-id="' + esc(e.id) + '"><td><b>' + esc(e.title) + '</b>' + (e.sub ? '<br><small>' + esc(e.sub) + '</small>' : '') + (e.cls && e.cls.length ? '<br><small>班級：' + e.cls.map(esc).join('、') + '</small>' : '') + '</td><td>' + esc(j.cats[e.cat] || e.cat) + (e.matx ? ' ×' + e.matx : '') + '</td>' +
          '<td><span class="gm-tag' + EV_STC[e.st] + '">' + esc(j.sts[e.st]) + '</span><br><small>' + EV_PHN[e.ph] + (e.st === 'sched' ? '・' + evMd(e.pub) + ' 發布' : '') + '</small></td><td><small>' + evMd(e.start) + '<br>～ ' + evMd(e.end) + '</small></td><td>' + (e.pin || '—') + '</td><td>v' + e.ver + '<br><small>' + esc(e.by || '') + '</small></td><td>' + ops.join(' ') + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="tc-tip">還沒有活動，按「＋ 新增活動」開始</td></tr>') + '</tbody></table></div></section>');
    var B = el('tcOv').querySelector('.tc-body');
    B.querySelector('.ev-new').onclick = function () { evs.f = evBlank(); evs.id = ''; evs.copy = false; paintEvents(); };
    B.querySelector('.ev-flt').onchange = function () { evs.flt = this.value; paintEvents(); };
    B.querySelector('.ev-re').onclick = function () { evs.j = null; evs.out = ''; paintEvents(); };
    B.querySelector('.ev-test').onclick = function () { call('adminEvRun', { op: 'test' }).then(function (r) { evs.out = (r.ok ? '✅ 自我測試全部通過' : '⚠️ 自我測試有項目失敗') + '（模擬時間與假資料，不會寫入正式資料、不會寄信）：<br>' + r.steps.map(function (s) { return (s.ok ? '✅ ' : '❌ ') + esc(s.name); }).join('<br>'); paintEvents(); }).catch(function (e) { toast(e.message); }); };
    B.querySelector('.ev-tick').onclick = function () { call('adminEvRun', { op: 'tick' }).then(function (r) { evs.out = '⏱ 排程執行完成：' + (r.done.length ? r.done.map(esc).join('；') : '目前沒有需要處理的活動'); evs.j = null; paintEvents(); }).catch(function (e) { toast(e.message); }); };
    B.querySelector('.ev-trig').onchange = function () { var on = this.checked; call('adminEvRun', { op: 'trig', on: on }).then(function (r) { evs.j.trig = r.trig; toast(r.trig ? '已開啟自動排程' : '已關閉自動排程'); paintEvents(); }).catch(function (e) { toast(e.message); evs.j = null; paintEvents(); }); };
    B.querySelectorAll('[data-evop]').forEach(function (btn) {
      btn.onclick = function () {
        var id = btn.closest('tr').dataset.id, op = btn.dataset.evop;
        if (op === 'edit' || op === 'copy') return call('adminEvGet', { id: id }).then(function (r) { var e = JSON.parse(JSON.stringify(r.e)); if (op === 'copy') { e.title = (e.title + '（複製）').slice(0, 30); delete e.id; } evs.f = e; evs.id = op === 'edit' ? id : ''; evs.copy = op === 'copy'; paintEvents(); }).catch(function (e) { toast(e.message); });
        if (op === 'det') return call('adminEvGet', { id: id, board: 1 }).then(function (r) { evs.det = r; paintEvents(); }).catch(function (e) { toast(e.message); });
        var d = { id: id, op: op };
        if (op === 'sched') { var s = prompt('排程發布時間（台灣時間，格式 2026-12-31 08:00）', evTw(Date.now() + 3600000).replace('T', ' ')); if (!s) return; d.pub = evMs(s.trim().replace(' ', 'T')); if (!d.pub) return toast('時間格式不對'); }
        var nm = { preview: '預告（玩家先看到活動，開始時間到自動開放）', publish: '立即發布（開始時間還沒到會改成現在）', sched: '排程發布', pause: '暫停（玩家不能領獎、兌換）', resume: '恢復', off: '下架（玩家看不到，紀錄保留）', arch: '封存', unarch: '取消封存' }[op];
        var why = prompt('確定要「' + nm + '」嗎？\n原因（會記在操作紀錄，可以不填）', ''); if (why === null) return;
        d.reason = why;
        call('adminEvSet', d).then(function () { toast('已完成：' + nm.replace(/（.*/, '')); evs.j = null; paintEvents(); }).catch(function (e) { toast(e.message); });
      };
    });
  }
  function paintEvDet() {
    var r = evs.det, e = r.e, j = evs.j, S = r.stats;
    tcBody('<div class="tc-bar"><button class="tc-btn ghost ev-back">← 回活動列表</button></div><section class="tc-sec"><h5>📊 ' + esc(e.title) + '<small>' + EV_PHN[r.ph] + '・v' + e.ver + '・建立 ' + esc(e.by || '') + '・最後修改 ' + esc(e.updBy || '') + '</small></h5>' +
      '<div class="gm-kpis">' + kpi('👥', '有紀錄的玩家', S.players) + kpi('🎁', '已領任務次數', Object.keys(S.claims).reduce(function (n, k) { return n + S.claims[k]; }, 0)) + kpi('📮', '自動寄送', S.auto) + kpi('🛍️', '兌換件數', Object.keys(S.buys).reduce(function (n, k) { return n + S.buys[k]; }, 0)) + '</div>' +
      '<table class="tc-table"><thead><tr><th>任務</th><th>條件</th><th>已領</th></tr></thead><tbody>' + (e.tasks || []).map(function (t) { return '<tr><td>' + esc(t.name) + '</td><td>' + esc((j.metrics[t.m] || [t.m])[0]) + ' ' + t.n + '</td><td>' + (S.claims[t.id] || 0) + '</td></tr>'; }).join('') + '</tbody></table>' +
      ((e.shop.items || []).length ? '<table class="tc-table"><thead><tr><th>商城商品</th><th>價格</th><th>兌換件數</th></tr></thead><tbody>' + e.shop.items.map(function (it) { return '<tr><td>' + esc(it.name) + '</td><td>' + it.cost + '</td><td>' + (S.buys[it.id] || 0) + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
      (r.board ? '<h5>🏆 排行榜' + (r.settled ? '（✔ 已結算，' + evMd(r.settled.at) + '，寄出 ' + r.settled.n + ' 份）' : '（尚未結算，結束時自動結算）') + '</h5><table class="tc-table"><thead><tr><th>名次</th><th>帳號</th><th>角色</th><th>班級</th><th>成績</th></tr></thead><tbody>' + r.board.list.slice(0, 50).map(function (x) { return '<tr><td>' + x.r + '</td><td>' + esc(x.name) + '</td><td>' + esc(x.cn || '') + '</td><td>' + esc(x.cls || '') + '</td><td>' + x.s + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
      (r.autoDone ? '<p class="tc-tip">📮 領獎期結束自動寄送：' + evMd(r.autoDone.at) + '，共 ' + r.autoDone.n + ' 份</p>' : '') + '</section>');
    el('tcOv').querySelector('.ev-back').onclick = function () { evs.det = null; paintEvents(); };
  }
  function paintEvEdit() {
    var f = evs.f, j = evs.j, mOpt = function (sel) { return Object.keys(j.metrics).map(function (k) { var m = j.metrics[k]; return '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + (m[2] === 'astra' ? '' : '🌐 ') + esc(m[0]) + '（' + esc(m[1]) + '）</option>'; }).join(''); };
    var inp = function (p, lab, type, extra) { var v = evGetP(f, p); return '<label class="gm-lb">' + lab + '<input class="gm-mq" type="' + (type || 'text') + '" data-ev="' + p + '" value="' + esc(v == null ? '' : v) + '"' + (extra || '') + '></label>'; };
    tcBody('<div class="tc-bar"><button class="tc-btn ghost ev-back">← 取消，回列表</button><b>' + (evs.id ? '✏️ 編輯活動（儲存後版本 +1，玩家端會重新下載）' : evs.copy ? '📋 複製活動（存成新的草稿）' : '＋ 新增活動（先存成草稿，再預告／排程／發布）') + '</b></div>' +
      '<div class="tc-cols"><section class="tc-sec"><h5>📝 基本資料</h5>' + inp('title', '活動名稱（最多 30 字）', 'text', ' maxlength="30"') + inp('sub', '副標題（最多 60 字）', 'text', ' maxlength="60"') +
      '<label class="gm-lb">活動說明<textarea class="gm-mq" rows="4" maxlength="1500" data-ev="desc">' + esc(f.desc || '') + '</textarea></label>' +
      '<label class="gm-lb">分類<select class="gm-mq" data-ev="cat">' + Object.keys(j.cats).map(function (k) { return '<option value="' + k + '"' + (f.cat === k ? ' selected' : '') + '>' + esc(j.cats[k]) + '</option>'; }).join('') + '</select></label>' +
      (f.cat === 'matx' ? '<label class="gm-lb">星辰素材關卡掉落倍數<select class="gm-mq" data-ev="matx" data-num="1"><option value="2"' + (+f.matx !== 3 ? ' selected' : '') + '>×2</option><option value="3"' + (+f.matx === 3 ? ' selected' : '') + '>×3</option></select><small class="tc-tip">雲端掉落用；有限定班級或等級的活動不套用加倍（掉落無法分班）</small></label>' : '') +
      inp('poster', '海報圖片網址（assets/… 或 https://…；留空用預設魔女圖）') + '<div class="ev-pics"><small class="tc-tip">快速選圖（點一下就換，記得按儲存）：<button type="button" class="tc-btn ghost gm-sm ev-browse">📁 從網站資料夾選圖…</button></small>' + EV_PICS.map(function (p) { return '<button type="button" class="ev-pic' + (f.poster === p[0] ? ' on' : '') + '" data-evpic="' + esc(p[0]) + '" title="' + esc(p[1]) + '">' + (p[0] ? '<img src="' + esc(p[0]) + '" alt="" loading="lazy">' : '<span>預設</span>') + '<small>' + esc(p[1]) + '</small></button>'; }).join('') + '</div><div class="bc-row">' + inp('color', '主題色', 'color') + inp('pin', '置頂（0～99，越大越前面）', 'number', ' min="0" max="99"') + '</div>' +
      '<label class="gm-lb">「前往」按鈕<select class="gm-mq" data-ev="link">' + Object.keys(j.links).map(function (k) { return '<option value="' + k + '"' + ((f.link || '') === k ? ' selected' : '') + '>' + esc(j.links[k]) + '</option>'; }).join('') + '</select></label>' +
      (f.poster ? '<img src="' + esc(f.poster) + '" alt="" style="max-width:160px;max-height:200px;border-radius:10px;margin-top:6px">' : '') + '</section>' +
      '<section class="tc-sec"><h5>🕒 時間與參加條件<small>台灣時間 Asia/Taipei；最長 90 天</small></h5>' +
      '<label class="gm-lb">開始時間<input class="gm-mq" type="datetime-local" data-evt="start" value="' + evTw(f.start) + '"></label><label class="gm-lb">結束時間<input class="gm-mq" type="datetime-local" data-evt="end" value="' + evTw(f.end) + '"></label>' +
      '<p class="tc-tip">結束後 ' + j.claimDays + ' 天是領獎期（' + (f.end ? evMd(f.end + j.claimDays * 864e5) : '—') + ' 截止），之後已達標未領的任務獎勵自動寄到星語信箱。</p>' +
      '<div class="bc-row">' + inp('minLv', '最低等級（雲端檢查）', 'number', ' min="0" max="999"') + inp('minPw', '建議戰力（只在遊戲畫面提示）', 'number', ' min="0"') + '</div>' +
      '<div class="gm-lb">適用班級（都不勾 = 全部玩家）<div class="bc-pick">' + (j.classes.length ? j.classes.map(function (c) { return '<label class="gm-ck"><input type="checkbox" data-evcls="' + esc(c) + '"' + ((f.cls || []).indexOf(c) >= 0 ? ' checked' : '') + '> ' + esc(c) + '</label>'; }).join('') : '<small class="tc-tip">還沒有班級</small>') + '</div></div></section></div>' +
      '<section class="tc-sec"><h5>🎯 任務條件與獎勵<small>進度由雲端用學習／遊戲紀錄計算；🌐 是跨世界（數學世界、英打世界綁定後的有效學習紀錄）。獎勵寄到星語信箱；「活動點數」用來在活動商城兌換。</small></h5>' +
      '<table class="tc-table"><thead><tr><th>任務名稱（可留空）</th><th>條件</th><th>目標</th><th>獎勵</th><th></th></tr></thead><tbody>' + (f.tasks || []).map(function (t, i) {
        return '<tr><td><input class="gm-mq" maxlength="30" data-ev="tasks.' + i + '.name" value="' + esc(t.name || '') + '"></td><td><select class="gm-mq" data-ev="tasks.' + i + '.m">' + mOpt(t.m) + '</select></td><td><input class="gm-mq" type="number" min="1" style="width:90px" data-ev="tasks.' + i + '.n" value="' + t.n + '"></td><td>' + evRwRows(t.rw, 'tasks.' + i + '.rw', true) + '</td><td><button type="button" class="tc-btn ghost danger gm-sm" data-evdel="tasks.' + i + '">刪除</button></td></tr>';
      }).join('') + '</tbody></table>' + ((f.tasks || []).length < 20 ? '<button type="button" class="tc-btn ghost gm-sm" data-evadd="tasks">＋ 新增任務</button>' : '') + '</section>' +
      '<section class="tc-sec"><h5>🛍️ 活動商城<small>玩家用活動點數兌換；每次兌換有唯一交易編號，重送不會重複扣點或重複寄送</small></h5>' + inp('shop.name', '點數名稱', 'text', ' maxlength="10"') +
      '<table class="tc-table"><thead><tr><th>商品名稱</th><th>兌換內容</th><th>價格（點）</th><th>每人限兌（0 = 不限）</th><th></th></tr></thead><tbody>' + (f.shop.items || []).map(function (it, i) {
        return '<tr><td><input class="gm-mq" maxlength="30" data-ev="shop.items.' + i + '.name" value="' + esc(it.name || '') + '"></td><td>' + evRwRows(it.rw, 'shop.items.' + i + '.rw') + '</td><td><input class="gm-mq" type="number" min="1" style="width:90px" data-ev="shop.items.' + i + '.cost" value="' + it.cost + '"></td><td><input class="gm-mq" type="number" min="0" max="999" style="width:80px" data-ev="shop.items.' + i + '.lim" value="' + it.lim + '"></td><td><button type="button" class="tc-btn ghost danger gm-sm" data-evdel="shop.items.' + i + '">刪除</button></td></tr>';
      }).join('') + '</tbody></table>' + ((f.shop.items || []).length < 20 ? '<button type="button" class="tc-btn ghost gm-sm" data-evadd="shop.items">＋ 新增商品</button>' : '') + '</section>' +
      '<section class="tc-sec"><h5>🏆 排行榜<small>活動結束時雲端自動結算一次，名次獎勵寄到星語信箱；同分依帳號排序</small></h5><label class="gm-ck"><input type="checkbox" data-evck="rank.on"' + (f.rank.on ? ' checked' : '') + '> 開啟排行榜</label>' +
      (f.rank.on ? '<div class="bc-row"><label class="gm-lb">排名依據<select class="gm-mq" data-ev="rank.m">' + mOpt(f.rank.m) + '</select></label>' + inp('rank.top', '顯示前幾名', 'number', ' min="1" max="100"') + inp('rank.min', '上榜最低成績', 'number', ' min="1"') + '</div>' +
        '<table class="tc-table"><thead><tr><th>名次從</th><th>到</th><th>獎勵</th><th></th></tr></thead><tbody>' + f.rank.tiers.map(function (t, i) {
          return '<tr><td><input class="gm-mq" type="number" min="1" max="100" style="width:70px" data-ev="rank.tiers.' + i + '.from" value="' + t.from + '"></td><td><input class="gm-mq" type="number" min="1" max="100" style="width:70px" data-ev="rank.tiers.' + i + '.to" value="' + t.to + '"></td><td>' + evRwRows(t.rw, 'rank.tiers.' + i + '.rw') + '</td><td><button type="button" class="tc-btn ghost danger gm-sm" data-evdel="rank.tiers.' + i + '">刪除</button></td></tr>';
        }).join('') + '</tbody></table>' + (f.rank.tiers.length < 10 ? '<button type="button" class="tc-btn ghost gm-sm" data-evadd="rank.tiers">＋ 新增名次獎勵</button>' : '') : '') + '</section>' +
      '<div class="tc-bar"><button class="tc-btn ev-save">💾 儲存' + (evs.id ? '修改' : '為草稿') + '</button><button class="tc-btn ghost ev-back2">取消</button></div>');
    var B = el('tcOv').querySelector('.tc-body');
    var back = function () { evs.f = null; paintEvents(); };
    B.querySelector('.ev-back').onclick = back; B.querySelector('.ev-back2').onclick = back;
    B.querySelectorAll('[data-ev]').forEach(function (x) { x.onchange = function () { var v = x.type === 'number' || x.dataset.num || /\.(n|cost|lim|from|to)$/.test(x.dataset.ev) ? +x.value : x.value; evSetP(f, x.dataset.ev, v); if (/^(cat|poster)$/.test(x.dataset.ev)) paintEvEdit(); }; });
    B.querySelectorAll('[data-evpic]').forEach(function (x) { x.onclick = function () { f.poster = x.dataset.evpic; paintEvEdit(); }; });
    B.querySelector('.ev-browse').onclick = function () { assetPicker(f.poster, function (p) { f.poster = p; paintEvEdit(); }); };
    B.querySelectorAll('[data-evt]').forEach(function (x) { x.onchange = function () { f[x.dataset.evt] = evMs(x.value); }; });
    B.querySelectorAll('[data-evcls]').forEach(function (x) { x.onchange = function () { f.cls = [].slice.call(B.querySelectorAll('[data-evcls]:checked')).map(function (c) { return c.dataset.evcls; }); }; });
    B.querySelectorAll('[data-evck]').forEach(function (x) { x.onchange = function () { evSetP(f, x.dataset.evck, x.checked); paintEvEdit(); }; });
    B.querySelectorAll('[data-evadd]').forEach(function (x) { x.onclick = function () { var p = x.dataset.evadd, a = evGetP(f, p); if (!a) return; a.push(/\.rw$/.test(p) ? { k: 'starCoin', n: 100 } : p === 'tasks' ? { m: 'login', n: 3, name: '', rw: [{ k: 'starCoin', n: 100 }] } : p === 'shop.items' ? { name: '', rw: [{ k: 'wishTicket', n: 1 }], cost: 50, lim: 1 } : { from: a.length ? a[a.length - 1].to + 1 : 1, to: a.length ? a[a.length - 1].to + 1 : 1, rw: [{ k: 'starGem', n: 10 }] }); paintEvEdit(); }; });
    B.querySelectorAll('[data-evdel]').forEach(function (x) { x.onclick = function () { var a = x.dataset.evdel.split('.'), i = +a.pop(), arr = evGetP(f, a.join('.')); if (arr) arr.splice(i, 1); paintEvEdit(); }; });
    B.querySelector('.ev-save').onclick = function () {
      var btn = this; btn.disabled = true;
      var why = evs.id ? prompt('修改原因（會記在操作紀錄，可以不填）', '') : ''; if (why === null) { btn.disabled = false; return; }
      call('adminEvSave', { id: evs.id || '', e: f, copy: !!evs.copy, reason: why }).then(function (r) { toast('已儲存（v' + r.ver + '）'); evs.f = null; evs.j = null; paintEvents(); }).catch(function (e) { toast(e.message); btn.disabled = false; });
    };
  }

  function paintBroadcast() {
    if (!bcs.j) {
      tcBody('<p class="tc-wait">讀取世界廣播中…</p>');
      return call('adminBroadcasts').then(function (j) { bcs.j = j; gmPill(j.me); paintBroadcast(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + (url() ? '' : '（世界廣播需要雲端模式）') + '</p>'); });
    }
    var j = bcs.j, f = bcs.f = bcs.f || bcForm0(), now = Date.now(), canRw = can('mail');
    var stTag = function (s) { return '<span class="gm-tag' + (s === '預約中' ? ' ok' : s === '已取消' ? ' warn' : '') + '">' + esc(s) + '</span>'; };
    var toTxt = function (t) { if (t === '*') return SRV(); var m = String(t).match(/^(cls|u):(.*)$/); return m ? (m[1] === 'cls' ? '班級：' : '玩家：') + m[2].split(',').join('、') : t; };
    var kindTxt = function (k) { var t = BC_TPL.filter(function (x) { return x[0] === k; })[0]; return t ? t[1] + ' ' + t[2] : k === 'gm_on' ? '👑 GM 上線' : k === 'gm_off' ? '🌙 GM 離線' : k === 'gm_st' ? '👑 GM 狀態' : k === 'maint' ? '🛠 維護通知' : k; };
    var today = j.list.filter(function (x) { return x.st === '已發送' && new Date(x.send).toDateString() === new Date().toDateString(); }).length;
    tcBody('<div class="gm-kpis">' + kpi((GM_ST.filter(function (x) { return x[0] === j.me.st; })[0] || ['', '👑'])[1], '我的 GM 狀態', (GM_ST.filter(function (x) { return x[0] === j.me.st; })[0] || ['', '', j.me.st])[2]) + kpi('✨', '在線的 GM', j.gms.filter(function (g) { return g.online; }).length) + kpi('⏰', '預約中', j.list.filter(function (x) { return x.st === '預約中'; }).length) + kpi('📡', '今天發送', today) + '</div>' +
      '<div class="tc-cols gm-socols"><section class="tc-sec"><h5>👑 GM 狀態<small>玩家看到的身分由雲端決定，一般玩家不能改名冒充（名稱有 GM、老師、管理員的會被擋下）</small></h5>' +
      '<p>玩家看到：<span class="bc-me">' + (window.ZBroadcast ? window.ZBroadcast.crown : '👑') + '<b>' + esc(j.title + '・' + j.me.disp) + '</b></span> ' + stName(j.me.st) + '</p>' +
      '<div class="tc-bar"><button class="tc-btn bc-stbtn">切換狀態／顯示名稱</button></div>' +
      '<table class="tc-table"><thead><tr><th>管理員</th><th>顯示名稱</th><th>狀態</th><th>遊戲中</th></tr></thead><tbody>' + (j.gms.length ? j.gms.map(function (g) {
        return '<tr><td>' + esc(g.name) + '</td><td>' + esc(g.disp) + '</td><td>' + stName(g.st) + '</td><td>' + (g.online ? '✅ 在線' : g.seen ? '最後 ' + tstr(new Date(g.seen).toISOString()) : '—') + '</td></tr>';
      }).join('') : '<tr><td colspan="4" class="tc-tip">還沒有管理員進過遊戲</td></tr>') + '</tbody></table>' +
      '<p class="tc-tip">隱身模式不會發通知，也不會出現在玩家的首頁。玩家每 1 分鐘和雲端同步一次，所以通知最慢約 1 分鐘內出現（玩家切回遊戲畫面時會馬上檢查）。</p></section>' +
      '<section class="tc-sec bc-form"><h5>📡 發送世界廣播<small>橫幅出現在玩家畫面上方中央；答題、戰鬥中會等結束後再顯示</small></h5>' +
      '<div class="bc-tpls">' + BC_TPL.map(function (t) { return '<button type="button" class="tc-btn ghost gm-sm' + (f.kind === t[0] ? ' on' : '') + '" data-tpl="' + t[0] + '">' + t[1] + ' ' + t[2] + '</button>'; }).join('') + '</div>' +
      '<label class="gm-lb">標題（最多 40 字）<input class="gm-mq bc-f" data-f="title" maxlength="40" value="' + esc(f.title) + '"></label>' +
      '<label class="gm-lb">內容（最多 300 字）<textarea class="gm-mq bc-f" data-f="body" maxlength="300" rows="3">' + esc(f.body) + '</textarea></label>' +
      '<div class="gm-lb">發送對象<div class="bc-row">' + [['all', isT() ? '我負責的全部班級' : '全服'], ['cls', '指定班級'], ['users', '指定玩家'], ['guild', '公會（尚未開放）']].map(function (t) {
        return '<label class="gm-ck"><input type="radio" name="bcTo" value="' + t[0] + '"' + (f.target === t[0] ? ' checked' : '') + (t[0] === 'guild' ? ' disabled' : '') + '> ' + t[1] + '</label>'; }).join('') + '</div>' +
      (f.target === 'cls' ? '<div class="bc-pick">' + (j.classes.length ? j.classes.map(function (c) { return '<label class="gm-ck"><input type="checkbox" data-pick="' + esc(c) + '"' + (f.list.indexOf(c) >= 0 ? ' checked' : '') + '> ' + esc(c) + '</label>'; }).join('') : '<span class="tc-tip">還沒有設定班級（到「排行榜」設定）</span>') + '</div>' : '') +
      (f.target === 'users' ? '<div class="bc-pick bc-users">' + j.players.map(function (p) { return '<label class="gm-ck"><input type="checkbox" data-pick="' + esc(p.name) + '"' + (f.list.indexOf(p.name) >= 0 ? ' checked' : '') + '> ' + esc(p.name) + (p.charName ? '<small>（' + esc(p.charName) + '）</small>' : '') + '</label>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="bc-row"><label class="gm-lb">通知顏色<select class="gm-mq bc-f" data-f="color">' + BC_COL.map(function (c) { return '<option value="' + c[0] + '"' + (f.color === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="gm-lb">顯示秒數<input type="number" class="gm-mq bc-f" data-f="secs" min="3" max="30" value="' + f.secs + '"></label></div>' +
      '<div class="bc-row"><label class="gm-ck"><input type="checkbox" class="bc-f" data-f="sound"' + (f.sound ? ' checked' : '') + '> 播放音效</label><label class="gm-ck"><input type="checkbox" class="bc-f" data-f="fx"' + (f.fx ? ' checked' : '') + '> 魔法特效</label>' +
      '<label class="gm-ck"><input type="checkbox" class="bc-f" data-f="keep"' + (f.keep ? ' checked' : '') + '> 保留在系統頻道（離線的玩家登入後也看得到）</label></div>' +
      (canRw ? '<div class="gm-lb">附加獎勵（放進玩家的星語信箱，可不放）<div class="tc-rw bc-rw">' + f.rw.map(function (r, i) { return '<div class="tc-rwrow" data-i="' + i + '"><select>' + rwOptions(r.k) + '</select><input type="number" min="1" value="' + esc(r.n) + '"><button type="button">✕</button></div>'; }).join('') + '</div><button type="button" class="tc-btn ghost gm-sm bc-addrw">＋ 加一項獎勵</button></div>' : '') +
      '<div class="bc-row"><label class="gm-ck"><input type="radio" name="bcWhen" value="now"' + (f.when === 'now' ? ' checked' : '') + '> 立即發送</label><label class="gm-ck"><input type="radio" name="bcWhen" value="at"' + (f.when === 'at' ? ' checked' : '') + '> 預約發送</label>' +
      (f.when === 'at' ? '<input type="datetime-local" class="gm-mq bc-f" data-f="at" value="' + esc(f.at) + '">' : '') + '</div>' +
      '<div class="tc-bar"><button class="tc-btn ghost bc-pv">👁 預覽橫幅</button><button class="tc-btn bc-send">📡 ' + (f.when === 'at' ? '預約廣播' : '立即發送') + '</button></div></section></div>' +
      '<section class="tc-sec"><h5>📜 廣播紀錄<small>包含 GM 上線／離線的自動通知；預約中的可以取消，已發送的取消後會從系統頻道收回</small></h5><div class="tc-bar"><button class="tc-btn ghost gm-sm bc-re">↻ 重新整理</button></div>' +
      '<div class="gm-rkpl"><table class="tc-table"><thead><tr><th>發送時間</th><th>種類</th><th>標題／內容</th><th>對象</th><th>發送人</th><th>狀態</th><th></th></tr></thead><tbody>' + j.list.map(function (x) {
        return '<tr data-id="' + esc(x.id) + '"><td>' + tstr(new Date(x.send).toISOString()) + '</td><td><small>' + kindTxt(x.kind) + '</small></td><td><b>' + esc(x.title) + '</b><br><small>' + esc(x.body) + '</small>' + (x.rw.length ? '<br><small>🎁 ' + x.rw.map(function (r) { return esc(rwName(r.k)) + '×' + fmt(r.n); }).join('、') + '</small>' : '') + (x.keep ? '' : '<br><small>（不保留紀錄）</small>') + '</td>' +
          '<td><small>' + esc(toTxt(x.to)) + '</small></td><td>' + esc(x.byName || x.by) + '</td><td>' + stTag(x.st) + '</td><td>' + (x.st !== '已取消' ? '<button class="tc-btn ghost danger gm-sm" data-cancel="1">' + (x.st === '預約中' ? '取消' : '收回') + '</button>' : '') + '</td></tr>';
      }).join('') + (j.list.length ? '' : '<tr><td colspan="7" class="tc-tip">還沒有廣播</td></tr>') + '</tbody></table></div></section>');
    var body = el('tcOv').querySelector('.tc-body'), reload = function () { bcs.j = null; paintBroadcast(); };
    var read = function () { // 把表單目前的值存回 bcs.f
      body.querySelectorAll('.bc-f').forEach(function (i) { var k = i.dataset.f; f[k] = i.type === 'checkbox' ? i.checked : k === 'secs' ? +i.value : i.value; });
      var to = body.querySelector('[name="bcTo"]:checked'); if (to) f.target = to.value;
      var wh = body.querySelector('[name="bcWhen"]:checked'); if (wh) f.when = wh.value;
      f.list = []; body.querySelectorAll('[data-pick]').forEach(function (c) { if (c.checked) f.list.push(c.dataset.pick); });
      body.querySelectorAll('.bc-rw [data-i]').forEach(function (r) { var o = f.rw[+r.dataset.i]; o.k = r.querySelector('select').value; o.n = r.querySelector('input').value; });
    };
    var obj = function () { return { kind: f.kind, title: f.title.trim(), body: f.body.trim(), color: f.color, secs: f.secs, sound: f.sound, fx: f.fx, keep: f.keep, gm: j.me.disp, rw: f.rw.length > 0 }; };
    body.querySelector('.bc-stbtn').onclick = function () { gmStPicker(j.me, function () { reload(); }); };
    body.querySelectorAll('[data-tpl]').forEach(function (b) { b.onclick = function () { read(); var t = BC_TPL.filter(function (x) { return x[0] === b.dataset.tpl; })[0]; f.kind = t[0]; if (t[3]) { f.title = t[3]; f.body = t[4]; } f.color = t[5]; paintBroadcast(); }; });
    body.querySelectorAll('[name="bcTo"],[name="bcWhen"]').forEach(function (r) { r.onchange = function () { read(); if (f.when === 'at' && !f.at) { var d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0); f.at = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); } if (r.name === 'bcTo') f.list = []; paintBroadcast(); }; });
    var add = body.querySelector('.bc-addrw'); if (add) add.onclick = function () { read(); f.rw.push({ k: 'starCoin', n: 100 }); paintBroadcast(); };
    body.querySelectorAll('.bc-rw button').forEach(function (b) { b.onclick = function () { read(); f.rw.splice(+b.closest('[data-i]').dataset.i, 1); paintBroadcast(); }; });
    body.querySelector('.bc-pv').onclick = function () { read(); if (!f.title.trim()) return alert('請先填標題'); if (window.ZBroadcast) window.ZBroadcast.preview(obj()); };
    body.querySelector('.bc-send').onclick = function () {
      read(); var o = obj();
      if (!o.title) return alert('請填寫廣播標題');
      if ((f.target === 'cls' || f.target === 'users') && !f.list.length) return alert(f.target === 'cls' ? '請選擇班級' : '請選擇玩家');
      if (f.when === 'at' && !f.at) return alert('請選擇預約時間');
      var rws = f.rw.map(function (r) { return { k: r.k, n: parseInt(r.n, 10) || 0 }; }).filter(function (r) { return r.n > 0; });
      var who = f.target === 'all' ? ALLW('全服玩家') : f.list.join('、'), when = f.when === 'at' ? '在 ' + f.at.replace('T', ' ') + ' ' : '現在';
      if (!confirm(when + '發送廣播給 ' + who + '？\n\n' + o.title + (rws.length ? '\n（附加獎勵 ' + rws.length + ' 項）' : ''))) return;
      call('adminBroadcast', { bc: { kind: f.kind, title: o.title, body: o.body, target: f.target, list: f.list, color: f.color, secs: f.secs, sound: f.sound, fx: f.fx, keep: f.keep, rewards: rws, at: f.when === 'at' ? new Date(f.at).toISOString() : '' } })
        .then(function (r) { toast(r.scheduled ? '⏰ 已預約廣播' : '📡 已發送廣播，玩家約 1 分鐘內會看到'); bcs.f = null; reload(); }).catch(function (e) { alert(e.message); });
    };
    body.querySelector('.bc-re').onclick = reload;
    body.querySelectorAll('[data-cancel]').forEach(function (b) { b.onclick = function () { var id = b.closest('tr').dataset.id; if (!confirm('確定要' + b.textContent + '這則廣播嗎？')) return; call('adminBroadcastCancel', { id: id }).then(function () { toast('已' + b.textContent); reload(); }).catch(function (e) { alert(e.message); }); }; });
  }
  function paintMarket() {
    if (!mk.j) {
      tcBody('<p class="tc-wait">讀取交易所資料中…</p>');
      return call('adminMarket').then(function (j) { mk.j = j; paintMarket(); }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
    }
    var j = mk.j, c = j.cfg, q = mk.q.toLowerCase(), tq = mk.tq.toLowerCase(), its = c.items || {};
    var LW = j.listings.map(function (x) { return { id: x.id, at: x.at, who: x.seller, whoName: x.sellerName, key: x.key, n: x.n, n0: x.n0, price: x.price, st: x.st, note: x.note, kind: x.to ? '🤝 給 ' + x.to + (x.toName ? '（' + x.toName + '）' : '') : '🏪 上架' }; })
      .concat((j.wants || []).map(function (x) { return { id: x.id, at: x.at, who: x.buyer, whoName: x.buyerName, key: x.key, n: x.n, n0: x.n0, price: x.price, st: x.st, note: x.note, kind: '📜 求購' }; }))
      .sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    var L = LW.filter(function (x) { return (mk.lf === 'all' || x.st === '販售中' || x.st === '求購中') && (!q || (x.who + x.whoName + mkName(x.key) + x.kind).toLowerCase().indexOf(q) >= 0); });
    var T = j.trades.filter(function (t) { return !tq || (t.seller + t.sellerName + t.buyer + t.buyerName + mkName(t.key)).toLowerCase().indexOf(tq) >= 0; });
    var pl = '<option value="">選擇玩家…</option>' + j.players.map(function (p) { return '<option value="' + esc(p.name) + '">' + esc(p.name) + (p.charName ? '（' + esc(p.charName) + '）' : '') + '</option>'; }).join('');
    var stTag = function (s) { return '<span class="gm-tag' + (s === '販售中' || s === '求購中' ? ' ok' : s === '已下架' ? ' warn' : '') + '">' + esc(s) + '</span>'; };
    tcBody('<div class="gm-kpis">' + kpi('🏪', '販售中的商品', j.stats.open) + kpi('📜', '求購中', j.stats.wants || 0) + kpi('🤝', '今天成交', j.stats.today) + kpi('🪙', '今天成交額', j.stats.todayTotal) + kpi('💰', '累計手續費', j.stats.fee) + kpi('⏳', '待審核背包', j.stats.review) + '</div>' +
      '<div class="tc-cols gm-socols"><section class="tc-sec"><h5>⚙️ 交易規則<small>改完按儲存，玩家下次打開交易所就會套用；交易範圍跟「社交管理」的好友範圍一樣（全校／同班）</small></h5>' +
      '<label class="gm-ck"><input type="checkbox" class="mk-on"' + (c.on ? ' checked' : '') + '> 開放星辰交易所（關掉後玩家只能領取交易信箱）</label>' +
      '<div class="gm-mkrow"><label class="gm-lb">手續費 %<input type="number" class="gm-mq mk-fee" min="0" max="30" value="' + (+c.fee || 0) + '"></label>' +
      '<label class="gm-lb">每人每天交易次數（上架＋購買，0＝不限）<input type="number" class="gm-mq mk-daily" min="0" max="500" value="' + (+c.daily || 0) + '"></label>' +
      '<label class="gm-lb">背包一次增加超過多少金幣價值要審核<input type="number" class="gm-mq mk-warn" min="1000" value="' + (+c.warn || 0) + '"></label></div>' +
      '<table class="tc-table gm-mkit"><thead><tr><th>物品</th><th>開放</th><th>參考價</th><th>最低價</th><th>最高價</th></tr></thead><tbody>' + Object.keys(j.base).map(function (k) {
        var o = its[k] || {}, d = j.base[k];
        return '<tr data-k="' + k + '"><td>' + esc(mkName(k)) + '</td><td><input type="checkbox" class="mi-on"' + (o.on === false ? '' : ' checked') + '></td>' +
          ['ref', 'min', 'max'].map(function (f, i) { return '<td><input type="number" class="gm-mq mi-' + f + '" min="1" value="' + (o[f] || d[i]) + '"></td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table><div class="tc-bar"><button class="tc-btn mk-save">💾 儲存規則</button><button class="tc-btn ghost gm-sm mk-def">恢復建議價格</button></div></section>' +
      '<section class="tc-sec"><h5>🚨 異常交易<small>背包一次暴增、同一對玩家 7 天內成交 3 次以上或金額很大</small></h5>' +
      (j.bags.length ? '<table class="tc-table"><thead><tr><th>玩家</th><th>狀態</th><th>目前可交易物品</th><th></th></tr></thead><tbody>' + j.bags.map(function (x) {
        return '<tr data-n="' + esc(x.name) + '"><td><b>' + esc(x.name) + '</b><br><small>' + esc(x.charName) + '・' + tstr(x.at) + '</small></td><td><span class="gm-tag warn">' + esc(x.review) + '</span></td><td><small>' + Object.keys(x.counts).map(function (k) { return esc(mkName(k)) + '×' + x.counts[k]; }).join('、') + '</small></td>' +
          '<td><button class="tc-btn gm-sm" data-bag="1">✔ 通過</button>' + (x.review === '待審核' ? '<button class="tc-btn ghost danger gm-sm" data-bag="0">不通過</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table><p class="tc-tip">背包增加的原因可以在「操作紀錄」搜尋「背包可疑增加」查看。老師寄送大量道具也可能被列入，確認沒問題按通過即可。</p>' : '<p class="tc-tip">沒有待審核的背包 🎉</p>') +
      (j.flags.length ? '<table class="tc-table"><thead><tr><th>賣家 → 買家</th><th>7 天內成交</th><th>總額</th></tr></thead><tbody>' + j.flags.map(function (f) { return '<tr><td><b>' + esc(f.seller) + '</b> → <b>' + esc(f.buyer) + '</b><br><small>' + esc(f.sellerName) + ' → ' + esc(f.buyerName) + '</small></td><td>' + f.n + ' 次</td><td>' + fmt(f.total) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="tc-tip">沒有頻繁或大額的交易</p>') +
      '<h5>⛔ 交易停權<small>停權的玩家不能上架、購買，他上架的商品別人也看不到</small></h5><div class="tc-bar"><select class="gm-mq mk-bname">' + pl + '</select><button class="tc-btn gm-sm mk-ban">暫停交易</button></div>' +
      (j.bans.length ? '<table class="tc-table"><tbody>' + j.bans.map(function (m) { return '<tr data-n="' + esc(m.name) + '"><td><b>' + esc(m.name) + '</b><br><small>' + esc(m.charName || '') + '</small></td><td>' + esc(m.reason || '') + '</td><td>' + esc(m.by) + '</td><td><button class="tc-btn ghost gm-sm" data-unban>恢復</button></td></tr>'; }).join('') + '</tbody></table>' : '') +
      '<h5>🏷 攤位等級<small>平常依「掌握單字數」自動計算；可以指定某位玩家的等級</small></h5><div class="tc-bar"><select class="gm-mq mk-sname">' + pl + '</select><select class="gm-mq mk-slv"><option value="">依掌握單字數</option>' + j.stalls.map(function (s, i) { return '<option value="' + i + '">Lv.' + i + ' ' + esc(s[1]) + '（' + s[2] + ' 格）</option>'; }).join('') + '</select><button class="tc-btn gm-sm mk-stall">設定</button></div>' +
      (j.stallSet.length ? '<p class="tc-tip">' + j.stallSet.map(function (s) { return esc(s.name) + '：Lv.' + s.lv + ' ' + esc((j.stalls[s.lv] || [])[1] || ''); }).join('、') + '</p>' : '') + '</section></div>' +
      '<section class="tc-sec"><h5>🏪 上架管理<small>包含一般上架、好友交易和求購。下架商品時剩下的物品退回賣家；下架求購時保管的金幣退回求購的人</small></h5><div class="tc-bar"><button class="tc-btn ' + (mk.lf === 'open' ? '' : 'ghost ') + 'gm-sm" data-lf="open">販售中</button><button class="tc-btn ' + (mk.lf === 'all' ? '' : 'ghost ') + 'gm-sm" data-lf="all">全部</button><input class="gm-mq mk-q" placeholder="🔍 搜尋玩家或物品" value="' + esc(mk.q) + '"><button class="tc-btn ghost gm-sm mk-re">↻ 重新讀取</button></div>' +
      '<div class="gm-rkpl"><table class="tc-table"><thead><tr><th>時間</th><th>種類</th><th>玩家</th><th>物品</th><th>剩餘／原數量</th><th>單價</th><th>狀態</th><th></th></tr></thead><tbody>' + L.map(function (x) {
        return '<tr data-id="' + esc(x.id) + '"><td>' + tstr(x.at) + '</td><td><small>' + esc(x.kind) + '</small></td><td><b>' + esc(x.who) + '</b><br><small>' + esc(x.whoName) + '</small></td><td>' + esc(mkName(x.key)) + '</td><td>' + x.n + ' / ' + x.n0 + '</td><td>' + fmt(x.price) + '</td><td>' + stTag(x.st) + (x.note ? '<br><small>' + esc(x.note) + '</small>' : '') + '</td><td>' + (x.st === '販售中' || x.st === '求購中' ? '<button class="tc-btn ghost danger gm-sm" data-down>下架</button>' : '') + '</td></tr>';
      }).join('') + (L.length ? '' : '<tr><td colspan="8" class="tc-tip">沒有資料</td></tr>') + '</tbody></table></div></section>' +
      '<section class="tc-sec"><h5>🧾 成交紀錄<small>最近 500 筆</small></h5><div class="tc-bar"><input class="gm-mq mk-tq" placeholder="🔍 搜尋玩家或物品" value="' + esc(mk.tq) + '"><button class="tc-btn ghost gm-sm mk-csv">⬇ 匯出 CSV</button></div>' +
      '<div class="gm-rkpl"><table class="tc-table"><thead><tr><th>時間</th><th>賣家</th><th>買家</th><th>物品</th><th>數量</th><th>單價</th><th>總額</th><th>手續費</th></tr></thead><tbody>' + T.map(function (t) {
        return '<tr><td>' + tstr(t.at) + '</td><td>' + esc(t.seller) + '<br><small>' + esc(t.sellerName) + '</small></td><td>' + esc(t.buyer) + '<br><small>' + esc(t.buyerName) + '</small></td><td>' + esc(mkName(t.key)) + '</td><td>' + t.n + '</td><td>' + fmt(t.price) + '</td><td>' + fmt(t.total) + '</td><td>' + fmt(t.fee) + '</td></tr>';
      }).join('') + (T.length ? '' : '<tr><td colspan="8" class="tc-tip">還沒有成交紀錄</td></tr>') + '</tbody></table></div></section>' +
      '<section class="tc-sec"><h5>📊 資源流向<small>每位玩家在交易所花掉和賺到的金幣</small></h5><div class="gm-rkpl"><table class="tc-table"><thead><tr><th>玩家</th><th>買入件數</th><th>花費</th><th>賣出件數</th><th>收入</th><th>付手續費</th><th>淨收支</th></tr></thead><tbody>' + j.flows.map(function (f) {
        var net = f.income - f.spent; return '<tr><td><b>' + esc(f.name) + '</b><br><small>' + esc(f.charName) + '</small></td><td>' + f.buyN + '</td><td>' + fmt(f.spent) + '</td><td>' + f.sellN + '</td><td>' + fmt(f.income) + '</td><td>' + fmt(f.fee) + '</td><td>' + (net >= 0 ? '+' : '−') + fmt(Math.abs(net)) + '</td></tr>';
      }).join('') + (j.flows.length ? '' : '<tr><td colspan="7" class="tc-tip">還沒有資料</td></tr>') + '</tbody></table></div></section>');
    var body = el('tcOv').querySelector('.tc-body'), reload = function () { mk.j = null; paintMarket(); }, ask = function (t) { var r = prompt(t + '\n原因（可以不填）', ''); return r === null ? null : r; };
    var refocus = function (cls) { var n = el('tcOv').querySelector(cls); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
    body.querySelector('.mk-save').onclick = function () {
      var why = ask('儲存交易所規則'); if (why === null) return;
      var items = {}; body.querySelectorAll('.gm-mkit tr[data-k]').forEach(function (tr) { items[tr.dataset.k] = { on: tr.querySelector('.mi-on').checked, ref: tr.querySelector('.mi-ref').value, min: tr.querySelector('.mi-min').value, max: tr.querySelector('.mi-max').value }; });
      call('adminMarketSet', { reason: why, cfg: { on: body.querySelector('.mk-on').checked, fee: body.querySelector('.mk-fee').value, daily: body.querySelector('.mk-daily').value, warn: body.querySelector('.mk-warn').value, items: items } })
        .then(function () { toast('已儲存交易所規則'); reload(); }).catch(function (e) { alert(e.message); });
    };
    body.querySelector('.mk-def').onclick = function () { body.querySelectorAll('.gm-mkit tr[data-k]').forEach(function (tr) { var d = j.base[tr.dataset.k]; ['ref', 'min', 'max'].forEach(function (f, i) { tr.querySelector('.mi-' + f).value = d[i]; }); }); toast('已填入建議價格，按「儲存規則」才會生效'); };
    body.querySelectorAll('[data-bag]').forEach(function (b) { b.onclick = function () { var n = b.closest('tr').dataset.n, ok = b.dataset.bag === '1', why = ask((ok ? '通過 ' : '不通過 ') + n + ' 的背包審核'); if (why === null) return; call('adminMarketBag', { name: n, ok: ok, reason: why }).then(function () { toast('已更新'); reload(); }).catch(function (e) { alert(e.message); }); }; });
    body.querySelector('.mk-ban').onclick = function () { var n = body.querySelector('.mk-bname').value; if (!n) return alert('請先選擇玩家'); var why = ask('暫停 ' + n + ' 的交易'); if (why === null) return; call('adminMarketBan', { name: n, on: true, reason: why }).then(function () { toast('已暫停 ' + n + ' 的交易'); reload(); }).catch(function (e) { alert(e.message); }); };
    body.querySelectorAll('[data-unban]').forEach(function (b) { b.onclick = function () { var n = b.closest('tr').dataset.n; call('adminMarketBan', { name: n, on: false, reason: '' }).then(function () { toast('已恢復 ' + n + ' 的交易'); reload(); }).catch(function (e) { alert(e.message); }); }; });
    body.querySelector('.mk-stall').onclick = function () { var n = body.querySelector('.mk-sname').value; if (!n) return alert('請先選擇玩家'); var lv = body.querySelector('.mk-slv').value, why = ask('設定 ' + n + ' 的攤位等級'); if (why === null) return; call('adminMarketStall', { name: n, lv: lv, reason: why }).then(function () { toast('已設定'); reload(); }).catch(function (e) { alert(e.message); }); };
    body.querySelectorAll('[data-lf]').forEach(function (b) { b.onclick = function () { mk.lf = b.dataset.lf; paintMarket(); }; });
    body.querySelector('.mk-re').onclick = reload;
    var lq = body.querySelector('.mk-q'); lq.oninput = function () { mk.q = lq.value; clearTimeout(mk.t); mk.t = setTimeout(function () { paintMarket(); refocus('.mk-q'); }, 300); };
    var tqi = body.querySelector('.mk-tq'); tqi.oninput = function () { mk.tq = tqi.value; clearTimeout(mk.t); mk.t = setTimeout(function () { paintMarket(); refocus('.mk-tq'); }, 300); };
    body.querySelectorAll('[data-down]').forEach(function (b) {
      b.onclick = function () { var id = b.closest('tr').dataset.id, why = prompt('下架原因（必填，玩家會在交易信箱看到）', ''); if (!why) return; call('adminMarketDown', { id: id, reason: why }).then(function () { toast('已下架，物品或金幣已退回玩家的交易信箱'); reload(); }).catch(function (e) { alert(e.message); }); };
    });
    body.querySelector('.mk-csv').onclick = function () { csvDown('交易所成交紀錄', [['時間', '賣家', '賣家角色', '買家', '買家角色', '物品', '數量', '單價', '總額', '手續費', '賣家收入']].concat(T.map(function (t) { return [t.at, t.seller, t.sellerName, t.buyer, t.buyerName, mkName(t.key), t.n, t.price, t.total, t.fee, t.inc]; }))); };
  }
  function reportDetail(id, reload) {
    var r = so.j.reports.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var m = gmModal('<h3>⚑ 檢舉內容</h3><p class="tc-tip">' + esc(r.by) + '（' + esc(r.byName) + '）檢舉 <b>' + esc(r.who) + '</b>（' + esc(r.whoName) + '）・' + esc(r.reason) + '・' + tstr(r.at) + '</p>' +
      (!r.msg ? '<p class="tc-tip">玩家從「在線冒險者」名單檢舉這位玩家，沒有訊息內容。可以到「玩家管理」查看，或暫停他的密語。</p>' : '') + '<div class="gm-chat">' + r.near.map(function (x) { return '<div class="' + (x.from === r.who ? 'w' : 'b') + (x.hit ? ' hit' : '') + '"><small>' + esc(x.from) + '・' + tstr(x.at) + (x.hit ? '・被檢舉的訊息' : '') + '</small><span>' + (x.hidden ? '<em>（已移除）</em> ' : '') + esc(x.text) + '</span></div>'; }).join('') + '</div>' +
      '<div class="tc-bar">' + (r.st === '待處理' ? '<button class="tc-btn gm-sm" data-a="done">✔ 標記已處理</button>' + (r.msg ? '<button class="tc-btn ghost danger gm-sm" data-a="hide">🗑 移除這則訊息</button>' : '') + '<button class="tc-btn ghost gm-sm" data-a="mute">🔇 暫停 ' + esc(r.who) + ' 的密語</button>' : '<button class="tc-btn ghost gm-sm" data-a="reopen">↺ 重新處理</button>') + '</div>', 'gm-wide');
    m.querySelectorAll('[data-a]').forEach(function (b) {
      b.onclick = function () {
        var a = b.dataset.a, why = prompt('原因或處理說明（可以不填）', ''); if (why === null) return;
        var p = a === 'mute' ? call('adminSocialMute', { name: r.who, on: true, reason: why || '檢舉：' + r.reason }).then(function () { return call('adminReportDo', { id: id, act: 'done', reason: why }); }) : call('adminReportDo', { id: id, act: a, reason: why });
        p.then(function () { toast('已處理'); m.remove(); reload(); }).catch(function (e) { alert(e.message); });
      };
    });
  }
  function csvDown(name, rows) {
    var csv = '\ufeff' + rows.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); if (/^[=+\-@]/.test(c)) c = "'" + c; return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n');
    var a = document.createElement('a'), d = new Date(); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name + '_' + d.getFullYear() + (d.getMonth() + 1) + d.getDate() + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function learnDetail(name) {
    var p = lr.list.filter(function (x) { return x.name === name; })[0]; if (!p) return;
    var s = p.sum, N = W6().lvName, W = W6(), tot = s.lv.reduce(function (a, n) { return a + n; }, 0) || 1;
    var m = gmModal('<h3>📈 ' + esc(p.name) + (p.charName ? '（' + esc(p.charName) + '）' : '') + ' 的學習紀錄</h3>' +
      '<p class="tc-tip">答對 ' + s.ok + ' 次、答錯 ' + s.bad + ' 次' + (s.acc == null ? '' : '，答對率 ' + Math.round(s.acc * 100) + '%') + '；最後練習 ' + dstr(s.last) + (p.at ? '；存檔時間 ' + tstr(p.at) : '') + '</p>' +
      '<label class="gm-lb">單字熟練度（共 ' + s.learned + ' 個學過的字）</label><div class="gm-lvbar">' + [1, 2, 3, 4, 5].map(function (l) { return s.lv[l] ? '<i class="l' + l + '" style="flex:' + s.lv[l] + '" title="' + esc(N[l]) + ' ' + s.lv[l] + '">' + s.lv[l] + '</i>' : ''; }).join('') + '</div>' +
      '<div class="gm-lvleg">' + [1, 2, 3, 4, 5].map(function (l) { return '<span><i class="l' + l + '"></i>' + esc(N[l]) + ' ' + s.lv[l] + '</span>'; }).join('') + '</div>' +
      '<label class="gm-lb">單字冒險關卡星數</label><div class="gm-stars">' + W.stages.map(function (x) { var n = s.st[x.stage - 1] || 0; return '<span class="s' + n + '" title="第 ' + x.stage + ' 關">' + x.stage + '<b>' + (n ? '★'.repeat(n) : '—') + '</b></span>'; }).join('') +
      '</div>' +
      '<label class="gm-lb">最常答錯的單字</label>' + (s.weak.length ? '<table class="tc-table"><thead><tr><th>單字</th><th>中文</th><th>答錯</th><th>答對</th><th>熟練度</th></tr></thead><tbody>' + s.weak.slice(0, 30).map(function (x) { var w = wLabel(x.id); return '<tr><td><b>' + esc(w.en) + '</b></td><td>' + esc(w.zh) + '</td><td>' + x.bad + '</td><td>' + x.ok + '</td><td>' + esc(N[x.lv]) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="tc-tip">沒有答錯的紀錄 👍</p>') +
      '<div class="gm-btns"><button class="tc-btn ghost gm-sm lcsv">⬇ 匯出這位玩家的單字紀錄</button></div>', 'gm-wide');
    m.querySelector('.lcsv').onclick = function () {
      csvDown('學習紀錄_' + p.name, [['單字', '中文', '熟練度', '答對', '答錯', '練習日期']].concat(Object.keys(p.words || {}).map(function (id) { var r = p.words[id], w = wLabel(id); return [w.en, w.zh, N[CG.wqLevel(r, id)], r.ok || 0, r.bad || 0, (r.d || []).join(' ')]; })));
    };
  }

  /* =====================================================================
     第 7 階段：圖片管理、版面管理
     ===================================================================== */
  function cfNorm7(c) { c.images = c.images || {}; c.layout = c.layout || {}; return c; }
  function imTouch(repaint) { prune(cf.draft); cfNorm5(cf.draft); cfNorm6(cf.draft); cfNorm7(cf.draft); cfTouch(); clearTimeout(im.t); im.t = setTimeout(repaint, 50); }
  var im = { sub: 'site', folder: '', q: '', only: false, page: 0, lib: null };
  function repMap() { return (cf.draft.images || {}).replace || {}; }
  function aList() { return window.ASSET_LIST || {}; }
  function kb(n) { return n >= 1024 ? (Math.round(n / 102.4) / 10) + ' MB' : n + ' KB'; }
  function needLib(fn) {
    if (im.lib) return fn();
    call('adminImgList').then(function (j) { im.lib = j.images || []; fn(); }).catch(function (e) { im.lib = []; toast('⚠️ ' + e.message); fn(); });
  }
  function libUse(img) { // 這張上傳的圖用在哪裡
    var out = [], m = repMap();
    Object.keys(m).forEach(function (k) { if (m[k] === img.url) out.push('取代 ' + k); });
    var txt = JSON.stringify({ cards: cf.draft.cards, added: cf.draft.added });
    if (txt.indexOf(img.url) >= 0 || (img.id && txt.indexOf(img.id) >= 0)) out.push('卡牌圖片');
    return out;
  }
  function paintImages() {
    cfNorm7(cf.draft);
    needLib(function () {
      var subs = [['site', '🖼️ 網站圖片'], ['lib', '⬆ 我上傳的圖片（' + im.lib.length + '）']];
      tcBody(cfBar() + '<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-sub="' + x[0] + '" class="' + (im.sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' + (im.sub === 'site' ? siteHtml() : libHtml()));
      var body = el('tcOv').querySelector('.tc-body');
      cfBind(paintImages);
      body.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { im.sub = b.dataset.sub; paintImages(); }; });
      if (im.sub === 'site') bindSite(body); else bindLib(body);
    });
  }
  function siteFiles() {
    var A = aList(), q = im.q.toLowerCase(), m = repMap(), out = [];
    Object.keys(A).forEach(function (f) {
      if (im.folder && f !== im.folder && !(im.only || q)) return;
      if (im.folder && f !== im.folder && (im.only || q) && false) return;
      A[f].forEach(function (x) { var p = f + '/' + x[0]; if ((!im.folder || f === im.folder) && (!q || p.toLowerCase().indexOf(q) >= 0) && (!im.only || m[p])) out.push({ p: p, n: x[0], kb: x[1] }); });
    });
    if (im.only) Object.keys(m).forEach(function (p) { if (!out.some(function (x) { return x.p === p; }) && (!q || p.toLowerCase().indexOf(q) >= 0)) out.push({ p: p, n: p.split('/').pop(), kb: 0 }); });
    return out;
  }
  function siteHtml() {
    var A = aList(), m = repMap(), L = siteFiles(), per = 60, pages = Math.max(1, Math.ceil(L.length / per)); if (im.page >= pages) im.page = pages - 1;
    var total = Object.keys(A).reduce(function (a, k) { return a + A[k].length; }, 0);
    return '<section class="tc-sec"><h5>🖼️ 網站圖片<small>共 ' + total + ' 張・已替換 ' + Object.keys(m).length + ' 張；替換不會動到原本的檔案，隨時可以改回原本</small></h5>' +
      '<div class="tc-bar"><select class="im-f"><option value="">全部資料夾</option>' + Object.keys(A).sort().map(function (f) { return '<option value="' + esc(f) + '"' + (im.folder === f ? ' selected' : '') + '>' + esc(f) + '（' + A[f].length + '）</option>'; }).join('') + '</select>' +
      '<input class="gm-mq im-q" placeholder="🔍 搜尋檔名" value="' + esc(im.q) + '"><label class="tc-chk"><input type="checkbox" class="im-only"' + (im.only ? ' checked' : '') + '> 只看已替換的</label>' +
      '<button class="tc-btn ghost gm-sm im-path">＋ 輸入圖片路徑</button></div>' +
      (total ? '' : '<p class="gm-warn">找不到網站圖片清單（js/assets-list.js）。請在網站資料夾執行 node tools/更新圖片清單.cjs。</p>') +
      '<p class="tc-tip">點一張圖可以上傳新圖取代它。新加進 assets 資料夾的圖片，要在網站資料夾執行 <code>node tools/更新圖片清單.cjs</code> 才會出現在這裡（或用「輸入圖片路徑」）。</p>' +
      '<div class="gm-imgs">' + L.slice(im.page * per, im.page * per + per).map(function (x) {
        var r = m[x.p];
        return '<button type="button" class="gm-img' + (r ? ' gm-mod' : '') + '" data-p="' + esc(x.p) + '"><span class="th"><img loading="lazy" src="' + esc(r || x.p) + '" alt="">' + (r ? '<em>已替換</em>' : '') + '</span><b>' + esc(x.n) + '</b><small>' + esc(x.p.split('/').slice(0, -1).join('/')) + (x.kb ? '・' + kb(x.kb) : '') + '</small></button>';
      }).join('') + (L.length ? '' : '<p class="tc-tip">沒有符合的圖片</p>') + '</div>' +
      (pages > 1 ? '<div class="gm-pager"><button class="tc-btn ghost gm-sm" data-pg="-1"' + (im.page ? '' : ' disabled') + '>‹ 上一頁</button> 第 ' + (im.page + 1) + ' / ' + pages + ' 頁 <button class="tc-btn ghost gm-sm" data-pg="1"' + (im.page < pages - 1 ? '' : ' disabled') + '>下一頁 ›</button></div>' : '') + '</section>';
  }
  function bindSite(body) {
    body.querySelector('.im-f').onchange = function (e) { im.folder = e.target.value; im.page = 0; paintImages(); };
    var q = body.querySelector('.im-q');
    q.addEventListener('input', function () { im.q = q.value; im.page = 0; clearTimeout(im.qt); im.qt = setTimeout(function () { paintImages(); setTimeout(function () { var n = el('tcOv').querySelector('.im-q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 30); }, 300); });
    body.querySelector('.im-only').onchange = function (e) { im.only = e.target.checked; im.page = 0; paintImages(); };
    body.querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () { im.page += +b.dataset.pg; paintImages(); }; });
    body.querySelector('.im-path').onclick = function () {
      var p = prompt('輸入網站裡的圖片路徑（例如 assets/cg/mon-slime.png）'); if (p == null) return;
      p = p.trim().replace(/^\.?\//, ''); if (!/^assets\/[^\s"'()<>\\]+\.(png|jpe?g|webp|gif|svg)$/i.test(p) || p.indexOf('..') >= 0) return toast('⚠️ 路徑要是 assets/ 開頭的圖片檔');
      imgDetail(p);
    };
    body.querySelectorAll('.gm-img[data-p]').forEach(function (b) { b.onclick = function () { imgDetail(b.dataset.p); }; });
  }
  function imgDetail(p) {
    var r = repMap()[p];
    var m = gmModal('<h3>🖼️ ' + esc(p.split('/').pop()) + '</h3><p class="tc-tip"><code>' + esc(p) + '</code></p>' +
      '<div class="gm-cmp"><figure><figcaption>原本</figcaption><img src="' + esc(p) + '" alt=""><small class="sz"></small></figure><figure><figcaption>' + (r ? '替換成' : '目前沒有替換') + '</figcaption>' + (r ? '<img src="' + esc(r) + '" alt=""><small class="sz"></small>' : '<div class="gm-none">—</div>') + '</figure></div>' +
      '<p class="tc-tip">建議新圖片和原本的長寬比例一樣（例如原本是正方形，新圖也用正方形），畫面才不會變形或被裁掉。</p>' +
      '<div class="gm-btns"><label class="tc-btn">⬆ 上傳新圖片取代<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="im-up" hidden></label> ' +
      '<button class="tc-btn ghost im-pick">從我上傳的圖片選</button> ' + (r ? '<button class="tc-btn ghost danger im-rs">↺ 改回原本</button>' : '') + '</div><div class="im-pickbox"></div>', 'gm-wide');
    m.querySelectorAll('.gm-cmp img').forEach(function (i) { i.onload = function () { var s = i.parentNode.querySelector('.sz'); if (s) s.textContent = i.naturalWidth + ' × ' + i.naturalHeight; }; });
    var set = function (url) { setOv(sec(cf.draft, ['images', 'replace']), p, url, undefined); m.remove(); toast(url ? '已替換（記得儲存草稿、確認發布）' : '已改回原本'); imTouch(paintImages); };
    m.querySelector('.im-up').onchange = function (e) { var f = e.target.files[0]; if (!f) return; upImages([f], function (imgs) { if (imgs[0]) set(imgs[0].url); }); };
    m.querySelector('.im-pick').onclick = function () {
      var box = m.querySelector('.im-pickbox');
      box.innerHTML = im.lib.length ? '<div class="gm-imgs sm">' + im.lib.map(function (x, i) { return '<button type="button" class="gm-img" data-i="' + i + '"><span class="th"><img src="' + esc(x.url) + '" alt=""></span><b>' + esc(x.name) + '</b></button>'; }).join('') + '</div>' : '<p class="tc-tip">還沒有上傳過圖片</p>';
      box.querySelectorAll('[data-i]').forEach(function (b) { b.onclick = function () { set(im.lib[+b.dataset.i].url); }; });
    };
    var rs = m.querySelector('.im-rs'); if (rs) rs.onclick = function () { set(undefined); };
  }
  function libHtml() {
    return '<section class="tc-sec"><h5>⬆ 我上傳的圖片<small>存在雲端「遊戲設定/圖片」資料夾；可以拿來取代網站圖片，或複製網址貼到卡牌的立繪、頭像</small></h5>' +
      '<div class="tc-bar"><label class="tc-btn">⬆ 上傳圖片（可以一次選很多張）<input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" class="lib-up" hidden></label>' +
      '<button class="tc-btn ghost gm-sm lib-re">↻ 重新讀取</button></div>' +
      '<p class="tc-tip">大圖會自動縮到 ' + (url() ? '2048' : '1024') + ' 像素以內再上傳（GIF 動圖不縮）。' + (url() ? '' : '本機預覽模式的圖片存在這個瀏覽器，空間有限。') + '</p>' +
      '<div class="gm-imgs">' + im.lib.map(function (x, i) {
        var u = libUse(x);
        return '<div class="gm-img lib" data-i="' + i + '"><span class="th"><img loading="lazy" src="' + esc(x.url) + '" alt=""></span><b>' + esc(x.name) + '</b><small>' + kb(Math.round((x.size || 0) / 1024)) + '・' + tstr(x.at) + (x.by ? '・' + esc(x.by) : '') + '</small>' +
          (u.length ? '<small class="gm-use">使用中：' + esc(u.join('、')) + '</small>' : '') +
          '<span class="gm-ib"><button type="button" class="tc-btn ghost gm-sm" data-copy>📋 複製網址</button><button type="button" class="tc-btn ghost danger gm-sm" data-del>🗑</button></span></div>';
      }).join('') + (im.lib.length ? '' : '<p class="tc-tip">還沒有上傳過圖片</p>') + '</div></section>';
  }
  function bindLib(body) {
    body.querySelector('.lib-up').onchange = function (e) { var fs = [].slice.call(e.target.files); if (fs.length) upImages(fs, function () { paintImages(); }); };
    body.querySelector('.lib-re').onclick = function () { im.lib = null; paintImages(); };
    body.querySelectorAll('.gm-img.lib').forEach(function (d) {
      var x = im.lib[+d.dataset.i];
      d.querySelector('[data-copy]').onclick = function () {
        var done = function () { toast('📋 已複製網址'); };
        if (/^data:/.test(x.url)) return toast('本機預覽的圖片沒有網址；可以直接用「取代網站圖片」');
        if (navigator.clipboard) navigator.clipboard.writeText(x.url).then(done, function () { prompt('複製這個網址：', x.url); }); else prompt('複製這個網址：', x.url);
      };
      d.querySelector('[data-del]').onclick = function () {
        var u = libUse(x); if (u.length) return toast('⚠️ 這張圖片還在使用中（' + u.join('、') + '），請先改掉');
        if (!confirm('刪除「' + x.name + '」？')) return;
        call('adminImgDelete', { id: x.id }).then(function () { im.lib.splice(+d.dataset.i, 1); toast('已刪除'); paintImages(); }).catch(function (e) { toast('⚠️ ' + e.message); });
      };
    });
  }
  function shrink(file, max) { // 縮圖並轉成上傳用的資料；有透明的圖用 WebP（不支援就 PNG），照片用 JPG
    return new Promise(function (ok, bad) {
      var rd = new FileReader();
      rd.onerror = function () { bad(new Error('讀不到「' + file.name + '」')); };
      rd.onload = function () {
        if (file.type === 'image/gif' || file.type === 'image/svg+xml') return ok({ mime: file.type, data: String(rd.result).split(',')[1], url: rd.result, size: file.size });
        var img = new Image();
        img.onerror = function () { bad(new Error('「' + file.name + '」不是可以用的圖片')); };
        img.onload = function () {
          var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h)), cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          var mime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp', u = cv.toDataURL(mime, mime === 'image/jpeg' ? .88 : .92);
          if (u.indexOf('data:' + mime) !== 0) { mime = 'image/png'; u = cv.toDataURL('image/png'); }
          ok({ mime: mime, data: u.split(',')[1], url: u, size: Math.round(u.length * .75) });
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }
  function upImages(files, done) {
    var out = [], i = 0, max = url() ? 2048 : 1024;
    (function next() {
      if (i >= files.length) { toast('⬆ 已上傳 ' + out.length + ' 張圖片'); return done(out); }
      var f = files[i++]; toast('⬆ 上傳中 ' + i + ' / ' + files.length + '：' + f.name);
      shrink(f, max).then(function (s) {
        if (s.data.length > 11000000) throw new Error('「' + f.name + '」太大了（最多 8MB）');
        return call('adminImgUpload', { name: f.name, mime: s.mime, data: s.data });
      }).then(function (j) { if (j.warn) alert(j.warn); im.lib = [j.image].concat(im.lib || []); out.push(j.image); next(); })
        .catch(function (e) { toast('⚠️ ' + e.message); next(); });
    })();
  }

  /* ----- 版面管理 ----- */
  var LID_ZH = { logo: '學院標誌', nav: '上方選單', wallet1: '錢包：金幣', wallet2: '錢包：星鑽', gear: '設定按鈕', profile: '玩家資料卡', avatar: '頭像', name: '玩家名字', lv: '等級', xpbar: '經驗條', char: '角色立繪', pet: '月光小貓', map: '學習地圖', quest: '任務卡', qtitle: '任務標題', chest: '任務寶箱', event: '活動框', owl: '星塵貓頭鷹', maptitle: '地圖標題' };
  function lidName(k) { var m = /^(side|learn|islabel|stars)(\d+)$/.exec(k); return LID_ZH[k] || (m ? { side: '側邊按鈕 ', learn: '學習入口 ', islabel: '島嶼名稱 ', stars: '島嶼星星 ' }[m[1]] + m[2] : k); }
  var ly = { sel: '', sc: .5 };
  function lyBase() { return window.LAYOUT_BASE || {}; }
  function lyOv() { return (cf.draft.layout || {}).home || {}; }
  function lyEff(k) { return Object.assign({}, lyBase()[k] || { x: 0, y: 0, w: 100, h: 100, hidden: false }, lyOv()[k] || {}); }
  function lyKeys() { var o = {}; Object.keys(lyBase()).concat(Object.keys(lyOv())).forEach(function (k) { o[k] = 1; }); return Object.keys(o); }
  function lySet(k, v) { // 和預設一樣的就不存
    var b = lyBase()[k], h = sec(cf.draft, ['layout', 'home']);
    var clean = { x: v.x, y: v.y, w: v.w, h: v.h, hidden: !!v.hidden }; if (v.fs) clean.fs = v.fs; if (v.txt !== undefined && v.txt !== '') clean.txt = v.txt;
    var srt = function (o) { var r = {}; Object.keys(o).sort().forEach(function (x) { r[x] = o[x]; }); return r; };
    if (b && same(srt(clean), srt(Object.assign({ hidden: false }, b)))) delete h[k]; else h[k] = clean;
  }
  function lyNorm() { var h = lyOv(); Object.keys(h).forEach(function (k) { var v = h[k]; lySet(k, v); }); }
  function paintLayout() {
    cfNorm7(cf.draft);
    var keys = lyKeys(), ov = lyOv(), bg = repMap()['assets/home-bg.jpg'] || 'assets/home-bg.jpg', s = lyEff(ly.sel), nmod = Object.keys(ov).length;
    tcBody(cfBar() + '<p class="tc-tip">這是玩家登入後的首頁（1920 × 1080）。可以直接拖拉方塊移動位置，或點一個方塊在右邊輸入數值。想看實際畫面、拖拉更精細，可以<a href="index.html" target="_blank" rel="noopener">開啟網站首頁</a>，登入超級GM或美術帳號後按右下角「🛠 版面編輯」，按「存到 GM 草稿」後回到這裡發布。</p>' +
      '<div class="gm-lycols"><section class="tc-sec"><h5>📐 首頁版面<small>' + (nmod ? '改過 ' + nmod + ' 個物件' : '目前是預設版面') + '・虛線框是隱藏的物件</small></h5>' +
      '<div class="gm-board" style="--sc:' + ly.sc + ';background-image:url(&quot;' + esc(bg) + '&quot;)">' + keys.map(function (k) {
        var v = lyEff(k);
        return '<div class="gm-box' + (v.hidden ? ' hid' : '') + (ov[k] ? ' mod' : '') + (k === ly.sel ? ' on' : '') + '" data-k="' + esc(k) + '" style="left:' + v.x * ly.sc + 'px;top:' + v.y * ly.sc + 'px;width:' + Math.max(8, v.w * ly.sc) + 'px;height:' + Math.max(8, v.h * ly.sc) + 'px"><span>' + esc(lidName(k)) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="tc-bar"><button class="tc-btn ghost gm-sm ly-z" data-z="-1">－ 縮小</button><button class="tc-btn ghost gm-sm ly-z" data-z="1">＋ 放大</button>' + (nmod ? '<button class="tc-btn ghost danger gm-sm ly-all">↺ 全部改回預設版面</button>' : '') + '</div></section>' +
      '<section class="tc-sec gm-lyside"><h5>' + (ly.sel ? '✏️ ' + esc(lidName(ly.sel)) : '✏️ 點一個方塊來修改') + '</h5>' +
      (ly.sel ? '<div class="gm-cform"><div><label>X（左右）</label><input type="number" data-f="x" value="' + s.x + '"></div><div><label>Y（上下）</label><input type="number" data-f="y" value="' + s.y + '"></div>' +
        '<div><label>寬</label><input type="number" data-f="w" min="0" value="' + s.w + '"></div><div><label>高</label><input type="number" data-f="h" min="0" value="' + s.h + '"></div>' +
        '<div><label>字級（空白＝原本）</label><input type="number" data-f="fs" min="8" max="120" value="' + (s.fs || '') + '"></div><div><label class="tc-chk"><input type="checkbox" data-f="hidden"' + (s.hidden ? ' checked' : '') + '> 隱藏</label></div>' +
        '<div class="gm-full"><label>文字（空白＝原本的文字）</label><input data-f="txt" maxlength="60" value="' + esc(s.txt || '') + '"></div></div>' +
        '<p class="tc-tip">預設：X ' + (lyBase()[ly.sel] || {}).x + '、Y ' + (lyBase()[ly.sel] || {}).y + '、寬 ' + (lyBase()[ly.sel] || {}).w + '、高 ' + (lyBase()[ly.sel] || {}).h + '</p>' +
        (ov[ly.sel] ? '<button class="tc-btn ghost gm-sm ly-rs">↺ 這個物件改回預設</button>' : '') : '<p class="tc-tip">畫面上每個方塊是首頁的一個物件。</p>') +
      '<h5 style="margin-top:14px">物件清單</h5><div class="gm-lylist">' + keys.map(function (k) { return '<button type="button" data-k="' + esc(k) + '" class="' + (k === ly.sel ? 'on' : '') + (ov[k] ? ' mod' : '') + '">' + esc(lidName(k)) + (lyEff(k).hidden ? ' 🙈' : '') + (ov[k] ? ' ✎' : '') + '</button>'; }).join('') + '</div></section></div>');
    var body = el('tcOv').querySelector('.tc-body');
    cfBind(paintLayout);
    body.querySelectorAll('.gm-lylist [data-k]').forEach(function (b) { b.onclick = function () { ly.sel = b.dataset.k; paintLayout(); }; });
    body.querySelectorAll('.ly-z').forEach(function (b) { b.onclick = function () { ly.sc = Math.max(.25, Math.min(1, Math.round((ly.sc + .125 * b.dataset.z) * 1000) / 1000)); paintLayout(); }; });
    var all = body.querySelector('.ly-all'); if (all) all.onclick = function () { if (!confirm('首頁全部改回預設版面？（要確認發布才會生效）')) return; delete cf.draft.layout.home; imTouch(paintLayout); };
    var rs = body.querySelector('.ly-rs'); if (rs) rs.onclick = function () { delete cf.draft.layout.home[ly.sel]; imTouch(paintLayout); };
    body.querySelectorAll('.gm-lyside [data-f]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var v = lyEff(ly.sel), f = inp.dataset.f;
        if (f === 'hidden') v.hidden = inp.checked;
        else if (f === 'txt') { var t = inp.value.trim().replace(/[<>]/g, ''); if (t) v.txt = t; else delete v.txt; }
        else if (f === 'fs') { var n0 = parseInt(inp.value, 10); if (!inp.value) delete v.fs; else if (n0 >= 8 && n0 <= 120) v.fs = n0; else { toast('⚠️ 字級要在 8～120 之間'); return paintLayout(); } }
        else { var n = Math.round(+inp.value); if (!(n === n) || n < (f === 'w' || f === 'h' ? 0 : -2000) || n > 4000) { toast('⚠️ 數值不對'); return paintLayout(); } v[f] = n; }
        lySet(ly.sel, v); imTouch(paintLayout);
      });
    });
    body.querySelectorAll('.gm-box').forEach(function (bx) {
      bx.addEventListener('pointerdown', function (e) {
        e.preventDefault(); var k = bx.dataset.k, v = lyEff(k), sx = e.clientX, sy = e.clientY, moved = false;
        body.querySelectorAll('.gm-box.on').forEach(function (o) { o.classList.remove('on'); }); bx.classList.add('on');
        bx.setPointerCapture(e.pointerId);
        bx.onpointermove = function (ev) { var dx = (ev.clientX - sx) / ly.sc, dy = (ev.clientY - sy) / ly.sc; if (Math.abs(dx) + Math.abs(dy) > 2) moved = true; bx.style.left = (v.x + dx) * ly.sc + 'px'; bx.style.top = (v.y + dy) * ly.sc + 'px'; };
        bx.onpointerup = function (ev) {
          bx.onpointermove = bx.onpointerup = null; ly.sel = k;
          if (moved) { v.x = Math.round(v.x + (ev.clientX - sx) / ly.sc); v.y = Math.round(v.y + (ev.clientY - sy) / ly.sc); lySet(k, v); imTouch(paintLayout); } else paintLayout();
        };
      });
    });
  }

  /* ----- 玩家管理 ----- */
  var pl = { list: [], q: '', cur: null, e: null };
  function lj(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  function tstr(iso) { var d = new Date(iso); return iso && !isNaN(d) ? (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '—'; }
  function paintPlayers() {
    if (pl.cur) return paintPlayer();
    tcBody('<p class="tc-wait">讀取玩家中…</p>');
    call('adminPlayers').then(function (j) {
      pl.list = (j.players || []).filter(function (p) { return !PERMS[p.role]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      listPlayers();
    }).catch(function (e) { tcBody('<p class="tc-err">⚠️ ' + esc(e.message) + '</p>'); });
  }
  function plRows() {
    var q = pl.q.trim().toLowerCase();
    var L = pl.list.filter(function (p) { return !q || p.name.toLowerCase().indexOf(q) >= 0 || String(p.charName).toLowerCase().indexOf(q) >= 0; });
    return L.length ? L.map(function (p) {
      var w = p.wallet || {};
      return '<tr class="tc-click" data-name="' + esc(p.name) + '"><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.charName || '—') + '</td><td>' + esc(p.lv || '—') + '</td>' +
        '<td>' + fmt(w.starCoin) + '</td><td>' + fmt(w.starGem) + '</td><td>' + fmt(w.wishTicket) + '</td><td>' + fmt(w.starShard) + '</td>' +
        '<td>' + tstr(p.created) + '</td><td>' + tstr(p.last) + '</td><td>' + tstr(p.saved) + '</td></tr>';
    }).join('') : '<tr><td colspan="10" class="tc-tip" style="text-align:center;padding:30px">' + (pl.list.length ? '找不到符合的玩家' : '還沒有玩家註冊') + '</td></tr>';
  }
  function listPlayers() {
    tcBody('<div class="tc-bar"><input class="tc-search" placeholder="🔍 搜尋帳號或角色名稱" value="' + esc(pl.q) + '">' +
      '<span class="tc-tip">共 ' + pl.list.length + ' 位玩家・點一列可以查看、修改物品、重設密碼</span><button class="tc-btn ghost reload" style="margin-left:auto">↻ 重新整理</button></div>' +
      '<div class="tc-table-wrap"><table class="tc-table tc-pl"><thead><tr><th>帳號</th><th>角色名稱</th><th>Lv</th><th>金幣</th><th>星鑽</th><th>星願券</th><th>星辰碎片</th><th>建立時間</th><th>最後登入</th><th>最後存檔</th></tr></thead><tbody>' + plRows() + '</tbody></table></div>');
    var body = el('tcOv').querySelector('.tc-body');
    body.querySelector('.tc-search').addEventListener('input', function (e) { pl.q = e.target.value; body.querySelector('tbody').innerHTML = plRows(); });
    body.querySelector('.reload').onclick = paintPlayers;
    body.querySelector('tbody').addEventListener('click', function (e) { var tr = e.target.closest('[data-name]'); if (tr) openPlayer(tr.dataset.name); });
  }
  function openPlayer(name) {
    tcBody('<p class="tc-wait">讀取「' + esc(name) + '」的資料…</p>');
    call('adminPlayer', { name: name }).then(function (j) {
      var u = j.name, d = j.data || {}, inv = lj(d['zodiac_cg_inv_' + u]) || {};
      pl.cur = j;
      pl.e = { wallet: Object.assign({ wishTicket: 0, starShard: 0, starCoin: 0, starGem: 0, pityCount: 0 }, j.wallet || lj(d['zodiac_wallet_' + u]) || {}),
        items: lj(d['zodiac_items_' + u]) || {}, inv: inv, mats: Object.assign({}, inv.mats || {}), cards: lj(d['zodiac_cg_cards_' + u]) || [],
        char: lj(d['zodiac_character_' + u]) || {}, stats: lj(d['zodiac_stats_' + u]) || {}, removed: {}, dirty: false };
      paintPlayer();
    }).catch(function (e) { toast('⚠️ ' + e.message); pl.cur = null; paintPlayers(); });
  }
  function txSec(j) { // 雲端交易紀錄：商店購買、召喚（雲端模式才有）
    if (!j.tx) return '';
    return '<section class="tc-sec gm-tx"><h5>🧾 最近的購買與召喚<small>由雲端檢查後扣款，最多顯示 30 筆</small></h5>' + (j.tx.length ? '<table class="tc-table"><tr><th>時間</th><th>種類</th><th>內容</th><th>數量</th><th>花費</th></tr>' + j.tx.map(function (t) {
      return '<tr><td>' + tstr(t.at) + '</td><td>' + (t.kind === 'summon' ? '✨ 召喚' : '🛍️ 購買') + '</td><td>' + esc(t.what) + '</td><td>' + t.q + '</td><td>' + fmt(t.cost) + ' ' + esc(t.cur) + '</td></tr>';
    }).join('') + '</table>' : '<p class="tc-tip">還沒有紀錄</p>') + '</section>';
  }
  function paintPlayer() {
    var j = pl.cur, e = pl.e, u = j.name, cards = window.CG && CG.cardList ? CG.cardList() : [], cmap = {};
    cards.forEach(function (c) { cmap[c.id] = c; });
    var cats = {}; itemList().forEach(function (it) { (cats[it.cat] = cats[it.cat] || []).push(it); });
    var W = [['starCoin', '金幣'], ['starGem', '星鑽'], ['wishTicket', '星願券'], ['starShard', '星辰碎片']];
    tcBody('<div class="tc-bar"><button class="tc-btn ghost back">← 返回玩家列表</button>' +
      '<h4 class="tc-pname">👤 ' + esc(u) + '<small>' + esc(e.char.name || '（還沒建立角色）') + '・Lv ' + esc(e.stats.lv || 1) + '</small></h4>' +
      '<button class="tc-btn ghost pw">🔑 重設密碼</button>' + (can('mail') ? '<button class="tc-btn ghost gift">✉️ 寄禮物</button>' : '') +
      (can('logs') ? '<button class="tc-btn ghost hist">📜 修改紀錄</button>' : '') + (can('playerDelete') ? '<button class="tc-btn ghost danger del">🗑 刪除帳號</button>' : '') +
      '<input class="tc-reason" maxlength="100" placeholder="修改原因（必填）" value="' + esc(e.why || '') + '"><button class="tc-btn save">💾 儲存變更</button></div>' +
      '<p class="tc-tip">最後存檔 ' + tstr(j.at) + '・已領取信件 ' + (j.claims || 0) + ' 封' + (j.folder ? '・<a href="' + esc(j.folder) + '" target="_blank" rel="noopener">開啟雲端資料夾</a>' : '') +
      '・儲存後，玩家的畫面會在 1 分鐘內自動更新</p>' +
      '<div class="tc-pgrid"><section class="tc-sec"><h5>💰 錢包</h5><div class="tc-wallet">' + W.map(function (x) {
        return '<label><img src="' + REWARD_IC[x[0]] + '" alt="">' + x[1] + '<input type="number" min="0" data-w="' + x[0] + '" value="' + (+e.wallet[x[0]] || 0) + '"></label>';
      }).join('') + '</div></section>' +
      '<section class="tc-sec"><h5>🎒 道具<small>直接改數量；改成 0 就是刪除</small></h5>' + Object.keys(cats).map(function (cat) {
        return '<div class="tc-icat">' + esc(cat) + '</div><div class="tc-items">' + cats[cat].map(function (it) {
          var n = it.mat ? (+e.mats[it.mat] || 0) : (+e.items[it.k] || 0);
          return '<label class="' + (n ? 'has' : '') + '"><img src="' + rwIcon(it.k) + '" alt=""><span>' + esc(it.zh) + '</span><input type="number" min="0" max="999" data-k="' + it.k + '" data-mat="' + (it.mat || '') + '" value="' + n + '"></label>';
        }).join('') + '</div>';
      }).join('') + '</section>' +
      '<section class="tc-sec"><h5>🃏 卡片<small>共 ' + e.cards.filter(function (c) { return !e.removed[c.uid]; }).length + ' 張・按 ✕ 刪除</small></h5>' +
        '<div class="tc-addcard"><select class="addsel">' + cards.map(function (c) { return '<option value="' + c.id + '">' + esc(c.zh) + '（' + c.rar + '）</option>'; }).join('') + '</select><button class="tc-btn ghost addc">＋ 給這張卡</button></div>' +
        '<div class="tc-cards">' + e.cards.map(function (c) {
          var d = cmap[c.cid] || { zh: '未知卡片 ' + c.cid, rar: '?', img: '' }, rm = !!e.removed[c.uid];
          return '<div class="tc-cardit' + (rm ? ' rm' : '') + '" data-uid="' + esc(c.uid) + '">' + (d.img ? '<img src="' + d.img + '" alt="">' : '') +
            '<b>' + esc(d.zh) + '</b><small>' + d.rar + '・Lv ' + (c.lv || 1) + (c.star ? '・★' + c.star : '') + '</small><button title="' + (rm ? '復原' : '刪除') + '">' + (rm ? '↺' : '✕') + '</button></div>';
        }).join('') + '</div></section>' + txSec(j) + '</div>');
    var body = el('tcOv').querySelector('.tc-body');
    function dirty() { e.dirty = true; }
    body.querySelector('.back').onclick = function () { if (e.dirty && !confirm('還沒儲存，確定要離開嗎？')) return; pl.cur = null; paintPlayers(); };
    body.querySelectorAll('[data-w]').forEach(function (i) { i.oninput = function () { e.wallet[i.dataset.w] = Math.max(0, parseInt(i.value, 10) || 0); dirty(); }; });
    body.querySelectorAll('[data-k]').forEach(function (i) {
      i.oninput = function () {
        var n = Math.min(999, Math.max(0, parseInt(i.value, 10) || 0));
        if (i.dataset.mat) e.mats[i.dataset.mat] = n; else e.items[i.dataset.k] = n;
        i.parentNode.classList.toggle('has', n > 0); dirty();
      };
    });
    body.querySelector('.tc-cards').addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      var uid = b.closest('[data-uid]').dataset.uid; e.removed[uid] = !e.removed[uid]; dirty(); paintPlayer();
    });
    body.querySelector('.addc').onclick = function () {
      var c = CG.newCard(body.querySelector('.addsel').value); if (!c) return;
      e.cards.push(c); dirty(); paintPlayer(); toast('已加入，記得按「儲存變更」');
    };
    body.querySelector('.save').onclick = savePlayer;
    body.querySelector('.tc-reason').oninput = function () { e.why = this.value; };
    (body.querySelector('.hist') || {}).onclick = function () { if (e.dirty && !confirm('還沒儲存，確定要離開嗎？')) return; e.dirty = false; lg.q = u; lg.act = ''; go('logs'); };
    body.querySelector('.pw').onclick = function () {
      var pw = prompt('幫「' + u + '」設定新密碼（至少 6 個字）\n設定後玩家要用新密碼重新登入：');
      if (pw == null) return; pw = pw.trim();
      if (pw.length < 6) return toast('密碼至少需要 6 個字元');
      call('adminResetPassword', { name: u, password: pw }).then(function () { alert('已重設！\n帳號：' + u + '\n新密碼：' + pw + '\n請告訴玩家，並提醒他記好。'); })
        .catch(function (er) { toast('⚠️ ' + er.message); });
    };
    (body.querySelector('.gift') || {}).onclick = function () { if (e.dirty && !confirm('還沒儲存，確定要離開嗎？')) return; e.dirty = false; tc.prefill = u; go('mail'); };
    (body.querySelector('.del') || {}).onclick = function () {
      var t = prompt('刪除後玩家就不能登入了。帳號、錢包、存檔會先封存到雲端「備份/已刪除玩家」資料夾，需要時可以找回。\n確定要刪除的話，請輸入帳號「' + u + '」：');
      if (t == null) return; if (t.trim() !== u) return toast('帳號不符，沒有刪除');
      var why = prompt('刪除原因（會記在操作紀錄）：'); if (why == null) return;
      call('adminDeletePlayer', { name: u, reason: why.trim() }).then(function () { toast('已刪除「' + u + '」'); pl.cur = null; paintPlayers(); })
        .catch(function (er) { toast('⚠️ ' + er.message); });
    };
  }
  function savePlayer() {
    var j = pl.cur, e = pl.e, u = j.name, d = j.data || {}, set = {}, items = {}, why = String(e.why || '').trim();
    if (!why) { toast('請先填寫修改原因'); el('tcOv').querySelector('.tc-reason').focus(); return; }
    Object.keys(e.items).forEach(function (k) { var n = +e.items[k] || 0; if (n > 0) items[k] = n; });
    set['zodiac_items_' + u] = JSON.stringify(items);
    var inv = Object.assign({ cry: { s: 3, m: 1, l: 0, x: 0, xx: 0 }, hist: [] }, e.inv); inv.mats = {}; Object.keys(e.mats).forEach(function (m) { if (+e.mats[m] > 0) inv.mats[m] = +e.mats[m]; });
    set['zodiac_cg_inv_' + u] = JSON.stringify(inv);
    var keep = e.cards.filter(function (c) { return !e.removed[c.uid]; });
    set['zodiac_cg_cards_' + u] = JSON.stringify(keep);
    var teams = lj(d['zodiac_cg_teams_' + u]), sup = lj(d['zodiac_cg_support_' + u]);
    if (Array.isArray(teams)) set['zodiac_cg_teams_' + u] = JSON.stringify(teams.map(function (t) { return Object.assign({}, t, { slots: (t.slots || []).map(function (x) { return x && e.removed[x] ? null : x; }) }); }));
    if (Array.isArray(sup)) set['zodiac_cg_support_' + u] = JSON.stringify(sup.filter(function (x) { return !e.removed[x]; }));
    var btn = el('tcOv').querySelector('.tc-btn.save'); btn.disabled = true; btn.textContent = '儲存中…';
    call('adminSavePlayer', { name: u, set: set, wallet: e.wallet, reason: why }).then(function (r) {
      if (r.nochange) { toast('沒有任何變更'); btn.disabled = false; btn.textContent = '💾 儲存變更'; return; }
      e.dirty = false; toast('✅ 已儲存「' + u + '」的資料（已記錄在操作紀錄）'); openPlayer(u);
    }).catch(function (er) { toast('⚠️ 儲存失敗：' + er.message); btn.disabled = false; btn.textContent = '💾 儲存變更'; });
  }

  /* =====================================================================
     GM 管理中心（gm.html）：登入
     ===================================================================== */
  function gmToast(t) {
    var d = el('gmToast'); if (!d) { d = document.createElement('div'); d.id = 'gmToast'; d.className = 'gm-toast'; document.body.appendChild(d); }
    d.textContent = t; d.classList.add('on'); clearTimeout(gmToast.t); gmToast.t = setTimeout(function () { d.classList.remove('on'); }, 2800);
  }
  function gmLogin(msg) {
    if (el('tcOv')) el('tcOv').remove();
    var d = el('gmLogin'); if (!d) { d = document.createElement('div'); d.id = 'gmLogin'; d.className = 'gm-login'; document.body.appendChild(d); }
    d.hidden = false;
    d.innerHTML = '<form class="gm-lcard" autocomplete="on"><img src="assets/cg/top-logo-emblem.png" alt=""><h1>GM 管理中心</h1><p>星語魔法學院</p>' +
      '<input name="u" placeholder="管理員帳號" autocomplete="username"><input name="p" type="password" placeholder="密碼" autocomplete="current-password">' +
      '<button class="tc-btn">登入</button><div class="gm-lmsg">' + esc(msg || '') + '</div>' +
      '<small>' + (url() ? '☁️ 雲端模式' : '💻 本機預覽模式：使用這個瀏覽器裡在遊戲頁註冊的帳號（teacher 是超級GM）') + '</small><a href="index.html">← 回到遊戲</a></form>';
    var f = d.querySelector('form');
    f.onsubmit = function (e) {
      e.preventDefault();
      var u = f.u.value.trim(), p = f.p.value, m = f.querySelector('.gm-lmsg'), b = f.querySelector('button');
      if (!u || !p) { m.textContent = '請輸入帳號和密碼'; return; }
      b.disabled = true; m.textContent = '登入中…';
      gmAuth(u, p).then(function (s) { localStorage.setItem(GKEY, JSON.stringify(s)); d.hidden = true; openTc(); })
        .catch(function (er) { m.textContent = er.message; b.disabled = false; });
    };
    setTimeout(function () { f.u.focus(); }, 0);
  }
  function gmAuth(u, p) {
    if (url()) return fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'login', username: u, password: p }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.success) throw new Error((j && j.message) || '登入失敗');
        if (!PERMS[j.role]) throw new Error('這個帳號沒有管理權限');
        return { username: j.username, token: j.token, role: j.role };
      });
    var us = pvUsers()[u];
    if (!us) return Promise.reject(new Error('帳號或密碼錯誤'));
    return sha(us.salt + ':' + p).then(function (h) {
      if (h !== us.hash) throw new Error('帳號或密碼錯誤');
      if (!PERMS[pvRole(u)]) throw new Error('這個帳號沒有管理權限');
      return { username: u, token: uid(), role: pvRole(u) };
    });
  }
  function gmBoot() {
    var s = session();
    if (!s.username) return gmLogin();
    call('ping').then(function (j) {
      if (!PERMS[j.role]) { localStorage.removeItem(GKEY); return gmLogin(j.role ? '這個帳號沒有管理權限' : '登入已過期，請重新登入'); }
      s.role = j.role; localStorage.setItem(GKEY, JSON.stringify(s)); openTc();
    }).catch(function (e) { gmLogin(e.message); });
  }

  /* ---------- 首頁按鈕與同步 ---------- */
  function teacherBtn() {
    var b = el('tcEntry');
    if (!b) { b = document.createElement('button'); b.id = 'tcEntry'; b.type = 'button'; b.className = 'edit-entry tc-entry'; b.textContent = '🛠 GM 管理中心'; b.onclick = openTc; document.body.appendChild(b); }
    var home = el('homeView'); b.hidden = !(isTeacher() && home && !home.hidden);
  }
  function sync() { teacherBtn(); if (user()) refresh(); else { box.mails = []; box.news = []; badge(); } }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (el('mbOv') && !el('mbOv').hidden) closeBox();
  });

  window.ZTeacher = { open: openTc, call: call };
  if (GM) window.addEventListener('hashchange', function () { if (location.hash === '#tk' && el('tcOv') && !el('tcOv').hidden && canTab('tk')) go('tk'); });
  if (window.ZNotify && !GM) {
    ZNotify.hook('ready', function (z) { seenSync(z); refresh(); });
    ZNotify.on(function () { if (!ZNotify.ready() && sy.off) { sy.off(); sy = { uid: '', done: {}, off: null }; } });
    ZNotify.hook('read', function (x) { var p = x.t === 'mail' ? 'read' : /^nw-/.test(x.id) ? 'seen' : '', s; if (!p || !x.ref) return; s = st(); if (s[p][x.ref]) return; s[p][x.ref] = 1; stSave(s); badge(); });
    ZNotify.hook('sys', function () { setTimeout(refresh, 500 + Math.random() * 8000); }); // 新公告：錯開時間再向雲端讀內容
  }
  window.ZInbox = { open: function (t, id) { openBox(t || 'mail', id); }, seenAll: function (t) { var s = st(); if (t === 'mail') box.mails.forEach(function (m) { s.read[m.id] = 1; }); else { box.news.forEach(function (n) { s.seen[n.id] = 1; }); box.bc.forEach(function (x) { s.bcs[x.id] = 1; }); } stSave(s); badge(); }, counts: function () { // 通知中心用
    if (!box.loaded || !user()) return null; var s = st();
    return { mailNew: box.mails.filter(function (m) { return !s.read[m.id]; }).length, mail: box.mails.filter(function (m) { return !s.read[m.id] || (m.rewards && m.rewards.length && !box.got[m.id]); }).length, news: box.news.filter(function (n) { return !s.seen[n.id]; }).length, sys: bcUnread(s), total: box.mails.length };
  } };
  if (GM) { gmBoot(); window.addEventListener('beforeunload', function (e) { if (cf.dirty || tc.dirty || (pl.e && pl.e.dirty)) { e.preventDefault(); e.returnValue = ''; } }); }
  else { window.Mailbox = { open: openBox, refresh: refresh, sync: sync, count: function () { return box.loaded ? box.mails.length : -1; } }; sync(); }
})();
