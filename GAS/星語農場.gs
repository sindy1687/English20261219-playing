/**
 * 星光農場物語（獨立檔案，排在「星語公會」「星辰遊樂園」下面）　第 2 批：雲端存檔、備份、GM 管理
 *
 * 怎麼防止改錢：網頁只傳「什麼時候、對哪塊田做了什麼」，不傳金額和等級。這裡拿上次的存檔，用和網頁相同的規則重算一遍再存。
 * 時間以伺服器為準：動作的時間不能早於上次存檔，也不能晚於現在。
 *
 * 沒有新的密鑰：沿用公會的 GUILD_SA。網頁不能直接讀寫 Firestore。完全不碰學院錢包、主存檔和咖啡館。
 *
 * 指令碼屬性（在 GM 管理中心修改，不用手動填）：
 *   FARM_MODE     test（預設，只有老師和測試名單能進，資料存在 test_farms）或 live（存在 farms）
 *   FARM_TESTERS  測試名單，學生帳號用逗號分開
 *   FARM_OPEN     0＝暫停開放
 *
 * 集合：farms/{uid}（測試是 test_farms）＝整份存檔 state＋列表用的數字；farms/{uid}/backup/{0～2,r}＝每天第一次進入時的備份（輪流三份）、GM 修改或重新開始前的備份。
 * uid 是星語 ID；老師是帳號的雜湊。不存帳號、姓名、信箱。
 */
var FAM_VER = 1, FAM_BACK = 864e5, FAM_MAX = 400; // 斷線時的動作最多補算多久以前的、一批最多幾個動作
function famProp(k) { return String(PropertiesService.getScriptProperties().getProperty(k) || ''); }
function famCfg() { return { live: famProp('FARM_MODE') === 'live', open: famProp('FARM_OPEN') !== '0', testers: famProp('FARM_TESTERS').split(',').filter(Boolean) }; }
function famP(c, uid) { return (c.live ? 'farms/' : 'test_farms/') + uid; }
function famFail(code, msg) { return { success: false, code: code, message: msg }; }
function famStaffId(name) { return 't' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'farm:' + name, Utilities.Charset.UTF_8).slice(0, 8).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
function famDay(ms) { return Math.floor((ms + 288e5) / 864e5); } // 台灣時間的第幾天
function famStop(why) { var e = new Error(why); e.fam = 'soon'; return e; }
/** 核對身分。enter＝要進入，另外檢查老師設定的班級遊玩時間；平常存檔用 10 分鐘快取，不用每次讀整張玩家試算表。開放設定每次都檢查 */
function famMe(b, enter) {
  var u = auth(b), c = famCfg(); if (PERMS[u.role]) return { c: c, name: u.name, uid: famStaffId(u.name), n: '老師' };
  if (!c.open) throw famStop('農場目前暫停開放，進度都有保留，請晚一點再來。'); if (!c.live && c.testers.indexOf(u.name) < 0) throw famStop('農場還在製作中，完成後會在星辰遊樂園開放。');
  if (enter && typeof pkRule === 'function') { pkInit(); var no = pkLock(u, pkRule(u), pkRow(u.name), ''); if (no) throw famStop(no); }
  var h = txCache(), k = 'fam_me_' + u.name, hit = !enter && h ? parse(h.get(k) || '') : null, p; if (hit && hit.u) return { c: c, name: u.name, uid: hit.u, n: hit.n };
  p = socProfiles([u.name], socUsers())[0]; if (!p || !p.sid) throw new Error('還沒有星語 ID，請先回首頁登入一次。'); var me = { c: c, name: u.name, uid: String(p.sid), n: cleanTxt(p.name, 16) };
  if (h) try { h.put(k, JSON.stringify({ u: me.uid, n: me.n }), 600); } catch (e) { } return me;
}
/** 重算一批動作，回傳有幾個沒有採用。每個動作是 [時間, 動作, …] */
function famApply(R, S, L, now) {
  var bad = 0; L.slice(0, FAM_MAX).forEach(function (a) { if (!Array.isArray(a) || typeof a[0] !== 'number' || !isFinite(a[0])) { bad++; return; } var t = Math.min(now, Math.max(S.now, now - FAM_BACK, Math.floor(a[0]))); if (R.act(S, a.slice(1), t)) bad++; }); return bad + Math.max(0, L.length - FAM_MAX);
}
function famPack(d, S) { d.v = 1; d.state = JSON.stringify(S); d.lv = S.lv; d.coin = S.coin; d.plots = S.plots.length; d.harvest = S.tot.harvest; return d; }
function famFresh(R, now) { return R.fresh(now); }
function famKeep(T, P, k, d, now, why) { T.set(P + '/backup/' + k, { state: d.state, at: now, lv: d.lv, coin: d.coin, why: why }); }
/** 進入：補算這台裝置還沒送到的動作 → 換新的場次（舊的分頁或裝置會停止）。存檔讀不出來會丟出錯誤，不會換成空白農場 */
function famOpen(b) {
  var me = famMe(b, 1), R = famRules().R, P = famP(me.c, me.uid), oid = String(b.oid || '').slice(0, 40), sid = uid(), L = Array.isArray(b.pend) ? b.pend.slice(0, 2) : [];
  var o = gdRun(function (T) {
    var now = Date.now(), d = T.get([P])[0], S, lost = 0, made = !d; if (d && d.stop) return { fail: famFail('stop', '這座農場目前被暫停：' + d.stop + '。請找老師。') };
    if (d && oid && d.oid === oid) return { d: d, lost: 0 }; // 上次的回應沒有送到：回傳同一個結果
    if (d) {
      S = R.load(d.state); if (d.bday !== famDay(now)) { famKeep(T, P, famDay(now) % 3, d, now, '每日備份'); d.bday = famDay(now); }
      L.forEach(function (x) { if (!x || !Array.isArray(x.a) || !x.a.length) return; if (x.sid === d.sid) { if (x.n <= d.seq) return; if (x.n !== d.seq + 1) { lost += x.a.length; return; } lost += famApply(R, S, x.a, now); d.seq = x.n; } else if (!(x.sid === d.psid && x.n <= d.pseq)) lost += x.a.length; }); // 已經算過的不會再算
    } else { S = famFresh(R, now); d = { rev: 0, sid: '', seq: 0, made: now, bday: famDay(now) }; L.forEach(function (x) { if (x && Array.isArray(x.a)) lost += x.a.length; }); }
    R.tick(S, now); d.psid = d.sid; d.pseq = d.seq; d.sid = sid; d.seq = 0; d.oid = oid; d.n = me.n; d.at = now; d.rev++; T.set(P, famPack(d, S)); return { d: d, lost: lost, made: made };
  });
  return o.fail || { success: true, rv: famRules().cfg.ver, state: o.d.state, sid: o.d.sid, now: Date.now(), lost: o.lost, made: !!o.made, live: me.c.live };
}
/** 存檔：每批有編號 n，做過的編號不會再做，重送不會多拿。每次都回傳雲端算好的存檔，網頁以它為準 */
function famSync(b) {
  var me = famMe(b, 0), R = famRules().R, P = famP(me.c, me.uid), x = b.x || {};
  return gdRun(function (T) {
    var now = Date.now(), d = T.get([P])[0], S, bad; if (!d) return famFail('sid', '找不到農場，請重新進入。'); if (d.stop) return famFail('stop', '這座農場目前被暫停：' + d.stop + '。請找老師。');
    if (!x.sid || x.sid !== d.sid) return famFail('sid', '農場已經在別的地方打開，或老師剛調整過。'); if (x.n <= d.seq) return { success: true, dup: true, state: d.state, now: now, bad: 0 }; if (x.n !== d.seq + 1 || !Array.isArray(x.a)) return famFail('sid', '進度順序不對，請重新進入。');
    S = R.load(d.state); bad = famApply(R, S, x.a, now); if (bad) { d.bad = (d.bad || 0) + bad; d.badAt = now; } d.seq = x.n; d.at = now; d.rev++; T.set(P, famPack(d, S)); return { success: true, state: d.state, now: now, bad: bad };
  });
}
function famReset(b) { // 測試模式：玩家自己重新開始，先留備份
  var me = famMe(b, 0), R = famRules().R, P = famP(me.c, me.uid); if (me.c.live) throw new Error('正式開放後不能重新開始');
  gdRun(function (T) { var now = Date.now(), d = T.get([P])[0]; if (!d) return; if (d.stop) throw new Error('這座農場目前被暫停'); famKeep(T, P, 'r', d, now, '玩家重新開始'); d.sid = ''; d.oid = ''; d.seq = 0; d.at = now; d.rev++; T.set(P, famPack(d, famFresh(R, now))); }); return { success: true };
}
function farmAct(b) {
  var op = String(b.op || ''); if (op === 'ver') return { success: true, ver: FAM_VER }; if (typeof gdSa !== 'function' || !gdSa()) return famFail('setup', '農場的雲端還沒有設定完成');
  try { if (op === 'open') return famOpen(b); if (op === 'sync') return famSync(b); if (op === 'reset') return famReset(b); } catch (e) { if (e.gdRetry) return famFail('busy', '現在比較多人使用，請再試一次。'); if (e.fam) return famFail(e.fam, e.message); throw e; } throw new Error('沒有這個功能');
}
/* ---------- GM 管理中心 ---------- 老師看得到自己班級；修改、還原、開放設定只有超級GM。每次修改前先留備份，並寫進操作紀錄 */
function farmAdmin(b) {
  var g = gm(b, 'learn'), sc = tScope(g), sup = sc === null, op = String(b.op || 'get'), c = famCfg(), ctx = socUsers(), cm = clsOfAll(), R = famRules().R, tag = c.live ? '' : '（測試）'; if (typeof gdSa !== 'function' || !gdSa()) throw new Error('還沒有設定完成：需要指令碼屬性 GUILD_SA');
  var acc = function (id) { return ctx.S[String(id)] || ''; }, see = function (id) { var a = acc(id); return sup || !!a && inScope(sc, cm[a]); }, need = function () { if (!sup) throw new Error('只有超級GM 可以這樣做'); }, own = function (id) { id = String(id || ''); if (!/^[A-Za-z0-9]{3,40}$/.test(id) || !see(id)) throw new Error('這位玩家不在你負責的班級'); return id; };
  if (op === 'cfg') {
    need(); var x = b.cfg || {}, N = (Array.isArray(x.testers) ? x.testers : []).map(String).filter(Boolean).slice(0, 100), no = N.filter(function (n) { return !findUser(n); }), Q = PropertiesService.getScriptProperties(); if (no.length) throw new Error('找不到測試帳號：' + no.join('、'));
    Q.setProperty('FARM_MODE', x.live === true ? 'live' : 'test'); Q.setProperty('FARM_OPEN', x.open === false ? '0' : '1'); Q.setProperty('FARM_TESTERS', N.join(',')); var n2 = famCfg(); gmLog(g, '農場設定', '全站', n2.live !== c.live ? (n2.live ? '切換為正式開放' : '切換為測試模式') : '修改設定', JSON.stringify(c), JSON.stringify(n2)); return { success: true };
  }
  if (op === 'look') {
    var nm = String(b.name || '').trim(), id = own(ctx.U[nm] ? ctx.U[nm].sid : nm), P = famP(c, id), D = gdRead([P].concat(['0', '1', '2', 'r'].map(function (k) { return P + '/backup/' + k; }))), d = D[0]; if (!d) return { success: true, uid: id, a: acc(id), d: null };
    return { success: true, uid: id, a: acc(id), now: Date.now(), d: { n: d.n, lv: d.lv, coin: d.coin, at: d.at, made: d.made, stop: d.stop || '', bad: d.bad || 0, badAt: d.badAt || 0, s: parse(d.state) }, back: ['0', '1', '2', 'r'].map(function (k, i) { var z = D[i + 1]; return z && { k: k, at: z.at, lv: z.lv, coin: z.coin, why: z.why }; }).filter(Boolean).sort(function (p, q) { return q.at - p.at; }) };
  }
  if (op === 'stop' || op === 'coin' || op === 'restore' || op === 'reset') {
    need(); var t = own(b.uid), P2 = famP(c, t), why = cleanTxt(b.why, 60).trim(), amt = Math.floor(+b.amt), k = String(b.k || ''), r; if (!why) throw new Error('請填寫原因'); if (op === 'coin' && !(amt && Math.abs(amt) <= 1e7)) throw new Error('請輸入 1～10,000,000 的數量，扣除用負數'); if (op === 'restore' && !/^[012r]$/.test(k)) throw new Error('沒有這份備份');
    r = gdRun(function (T) { // 改過之後換掉場次編號：正在玩的那一頁會停下來，重新進入後看到新的資料
      var now = Date.now(), G = T.get([P2].concat(op === 'restore' ? [P2 + '/backup/' + k] : [])), d = G[0], S, B; if (!d) throw new Error('這位玩家還沒有農場'); B = { lv: d.lv, coin: d.coin, stop: d.stop || '' };
      if (op === 'stop') { d.stop = b.on === true ? why : ''; } else { S = op === 'restore' ? null : op === 'reset' ? famFresh(R, now) : R.load(d.state); if (op === 'restore') { if (!G[1]) throw new Error('沒有這份備份'); S = R.load(G[1].state); } if (op === 'coin') { if (S.coin + amt < 0) throw new Error('農場幣不夠扣'); S.coin += amt; R.load(R.dump(S)); } famKeep(T, P2, 'r', d, now, 'GM 修改前'); famPack(d, S); }
      d.rev++; d.psid = ''; d.sid = ''; d.oid = ''; d.seq = 0; d.at = now; T.set(P2, d); return { b: B, a: { lv: d.lv, coin: d.coin, stop: d.stop || '' } }; });
    gmLog(g, { stop: b.on === true ? '暫停農場' : '恢復農場', coin: '調整農場幣', restore: '還原農場備份', reset: '重設農場' }[op] + tag, acc(t) || '老師（' + t + '）', why, JSON.stringify(r.b), JSON.stringify(r.a)); return { success: true };
  }
  if (op !== 'get') throw new Error('沒有這個功能');
  var q = gdQ(c.live ? 'farms' : 'test_farms', 'at', true, 300); q.select = { fields: ['n', 'lv', 'coin', 'plots', 'harvest', 'at', 'bad', 'badAt', 'stop'].map(function (f) { return { fieldPath: f }; }) };
  return { success: true, sup: sup, cfg: { live: c.live, open: c.open, testers: sup ? c.testers : [] }, list: gdQuery('', q).filter(function (z) { return see(z._id); }).map(function (z) { var a = acc(z._id); return { uid: z._id, a: a, cls: a ? cm[a] || '' : '老師', n: z.n, lv: z.lv, coin: z.coin, plots: z.plots, harvest: z.harvest, at: z.at, bad: z.bad || 0, stop: z.stop || '' }; }) };
}
/** 檢查：選這個函式按「執行」，看執行紀錄。會在 selftest_farms 寫一筆再刪掉，不碰任何玩家資料 */
function 農場檢查() {
  var L = [], add = function (v, t) { L.push((v ? '✅ ' : '❌ ') + t); }, c = famCfg(), R, S, h = 'selftest_farms/check'; add(typeof gdSa === 'function' && !!gdSa(), 'GUILD_SA（和公會共用）'); add(typeof pkRule === 'function', '星辰遊樂園已安裝');
  try { R = famRules().R; S = R.fresh(Date.now()); add(R.act(S, ['plant', 0, 'carrot'], Date.now()) === '' && R.load(R.dump(S)).plots[0].c === 'carrot', '農場規則可以計算'); } catch (e) { add(false, '農場規則：' + e.message); }
  if (typeof gdSa === 'function' && gdSa()) try { gdRun(function (T) { T.set(h, { state: JSON.stringify(S) }); }); add(gdRead([h])[0].state === JSON.stringify(S), 'Firestore 可以寫入和讀回'); gdRun(function (T) { T.del(h); }); } catch (e) { add(false, 'Firestore：' + e.message); }
  L.push('目前是' + (c.live ? '正式開放' : '測試模式') + (c.open ? '' : '，暫停開放中')); Logger.log(L.join('\n')); return L;
}
(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { ACTIONS.farm = function (b) { return farmAct(b); }; ACTIONS.farmAdmin = function (b) { return farmAdmin(b); }; } } catch (e) { } })();

/* 下面是 farm/shared 的規則，由 node tools/同步農場規則.cjs 自動寫入，不要手動修改 */
var FAM_RULES = null;
function famRules() {
  if (FAM_RULES) return FAM_RULES; var window = {};
  /* fam-rules 開始 */
/* 星光農場物語：所有數值都在這裡。網頁和雲端（第 2 批）共用同一份，改數值只改這個檔案。
 * 農場幣只在農場使用，和金幣、星鑽、星願券、咖啡幣、遊樂幣完全分開。 */
(function (G) {
  'use strict';
  var F = G.FARM = G.FARM || {};
  F.cfg = {
    ver: 1,                 // 存檔版本；改存檔格式時加 1，並在 rules.js 的 MIGRATE 加遷移
    coin: 60,               // 新農場的農場幣
    maxLv: 20, expBase: 16, expPow: 2,  // 升級經驗＝floor(expBase × 等級 ^ expPow)
    waters: 2,              // 一輪要澆幾次水。每次讓作物長一段，沒澆就停在那裡，不會枯死
    zone: 6, open: 6,       // 一區幾塊田、一開始開放幾塊
    zones: ['A', 'B', 'C'],
    land: [[2, 60], [2, 90], [3, 130], [3, 180], [4, 240], [4, 320], [5, 420], [6, 540], [7, 700], [8, 900], [9, 1150], [10, 1500]], // 第 7～18 塊田：需要的等級、價格
    bagMax: 9999, coinMax: 1e9
  };
  /* lv 解鎖等級、sec 澆足水要長幾秒、seed 種子價格、out 收成幾個、price 一個賣多少、exp 收成經驗 */
  F.crop = {
    carrot:    { zh: '胡蘿蔔', en: 'Carrot',     lv: 1,  sec: 300,   seed: 4,  out: 2, price: 5,   exp: 4 },
    potato:    { zh: '馬鈴薯', en: 'Potato',     lv: 1,  sec: 900,   seed: 6,  out: 3, price: 6,   exp: 8 },
    berry:     { zh: '草莓',   en: 'Strawberry', lv: 2,  sec: 1800,  seed: 10, out: 4, price: 8,   exp: 14 },
    tomato:    { zh: '番茄',   en: 'Tomato',     lv: 3,  sec: 3600,  seed: 14, out: 4, price: 12,  exp: 22 },
    corn:      { zh: '玉米',   en: 'Corn',       lv: 4,  sec: 5400,  seed: 18, out: 3, price: 22,  exp: 30 },
    sunflower: { zh: '向日葵', en: 'Sunflower',  lv: 5,  sec: 7200,  seed: 24, out: 2, price: 44,  exp: 38 },
    pumpkin:   { zh: '南瓜',   en: 'Pumpkin',    lv: 6,  sec: 10800, seed: 32, out: 1, price: 125, exp: 52 },
    grape:     { zh: '葡萄',   en: 'Grape',      lv: 7,  sec: 14400, seed: 40, out: 5, price: 34,  exp: 68 },
    star:      { zh: '星光莓', en: 'Starberry',  lv: 8,  sec: 21600, seed: 60, out: 3, price: 84,  exp: 95 },
    moonlily:  { zh: '月牙百合', en: 'Moon Lily', lv: 10, sec: 28800, seed: 80, out: 2, price: 165, exp: 125 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
/* 農場規則：不碰畫面、不讀時鐘。時間 now（毫秒）一律由外面傳進來：第 1 批是裝置時間，第 2 批改用伺服器時間。
 * 一塊田：null＝空的；{ c: 作物, w: 澆過幾次, at: 最後一次澆水的時間 }。長了多久由 w 和 at 算出來，所以關掉網頁也會長。 */
(function (G) {
  'use strict';
  var F = G.FARM = G.FARM || {}, C = F.cfg, own = Object.prototype.hasOwnProperty, MAX = C.open + C.land.length;
  function crop(k) { return typeof k === 'string' && own.call(F.crop, k) ? F.crop[k] : null; }
  function int(v, a, b) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= a && v <= b; }
  function need(lv) { return lv >= C.maxLv ? 0 : Math.floor(C.expBase * Math.pow(lv, C.expPow)); }
  function fresh(now) { var p = []; while (p.length < C.open) p.push(null); return { ver: C.ver, lv: 1, exp: 0, coin: C.coin, now: Math.floor(now), plots: p, bag: {}, tot: { plant: 0, water: 0, harvest: 0, sold: 0, earn: 0 }, got: {} }; }
  /* 一塊田的狀況：st＝empty 空的、dry 等澆水、grow 成長中、ripe 可以收成；pic＝用哪張圖；left＝這一段還要幾秒；f＝整體進度 0～1 */
  function look(S, i, now) {
    var p = S.plots[i], c = p && crop(p.c), seg, t, f; if (!c) return { st: 'empty', pic: '', left: 0, f: 0 };
    seg = c.sec / C.waters; t = p.w ? Math.max(0, Math.min(seg, (now - p.at) / 1000)) : 0; f = p.w ? ((p.w - 1) * seg + t) / c.sec : 0;
    var done = !p.w || t >= seg; return { c: p.c, st: f >= 1 ? 'ripe' : done ? 'dry' : 'grow', left: done ? 0 : Math.ceil(seg - t), f: f, pic: f >= 1 ? 'ripe' : f >= .5 ? 'half' : f >= .2 ? 'sprout' : 'seed', w: p.w };
  }
  function tick(S, now) { now = Math.floor(now); if (now > S.now) S.now = now; return S.now; } // 時間只往前：把裝置時間調回去不會壞掉
  /** 種子要多少錢。完全沒有錢、沒有作物也沒有收成時，胡蘿蔔種子免費，不會卡住 */
  function seedCost(S, k) { var c = crop(k); return k === 'carrot' && S.coin < c.seed && !S.plots.some(Boolean) && !Object.keys(S.bag).length ? 0 : c.seed; }
  function addExp(S, n) { if (S.lv >= C.maxLv) return; S.exp += n; while (S.lv < C.maxLv && S.exp >= need(S.lv)) { S.exp -= need(S.lv); S.lv++; } if (S.lv >= C.maxLv) S.exp = 0; }
  var DO = {
    plant: function (S, now, i, k) { var c = crop(k), n; if (!c) return '沒有這種種子'; if (S.plots[i]) return '這塊田已經有作物了'; if (S.lv < c.lv) return c.zh + '要農場 ' + c.lv + ' 級才能種'; n = seedCost(S, k); if (S.coin < n) return '農場幣不夠買' + c.zh + '種子'; S.coin -= n; S.plots[i] = { c: k, w: 0, at: now }; S.tot.plant++; return ''; },
    water: function (S, now, i) { var v = look(S, i, now); if (v.st !== 'dry') return v.st === 'empty' ? '先種下種子' : v.st === 'ripe' ? '已經成熟，可以收成了' : '土還是濕的，不用澆水'; S.plots[i].w++; S.plots[i].at = now; S.tot.water++; return ''; },
    harvest: function (S, now, i) { var v = look(S, i, now), c; if (v.st !== 'ripe') return v.st === 'empty' ? '這塊田還沒有作物' : '還沒有成熟'; c = crop(v.c); if ((S.bag[v.c] || 0) + c.out > C.bagMax) return '倉庫放不下' + c.zh + '了，先賣掉一些'; S.bag[v.c] = (S.bag[v.c] || 0) + c.out; S.got[v.c] = (S.got[v.c] || 0) + c.out; S.plots[i] = null; S.tot.harvest++; addExp(S, c.exp); return ''; },
    dig: function (S, now, i) { if (!S.plots[i]) return '這塊田是空的'; S.plots[i] = null; return ''; } // 鏟除：種子不退
  };
  /** 改變農場的唯一入口。a＝[動作, …]；成功回傳空字串，失敗回傳原因而且什麼都不改 */
  function act(S, a, now) {
    if (!Array.isArray(a)) return '看不懂這個動作'; now = tick(S, now); var k = a[0], n, c, L;
    if (own.call(DO, k)) return int(a[1], 0, S.plots.length - 1) ? DO[k](S, now, a[1], a[2]) : '沒有這塊田';
    if (k === 'sell') { c = crop(a[1]); n = a[2]; if (!c) return '沒有這種作物'; if (!int(n, 1, S.bag[a[1]] || 0)) return '數量不對'; if (S.coin + n * c.price > C.coinMax) return '農場幣太多了，放不下'; S.bag[a[1]] -= n; if (!S.bag[a[1]]) delete S.bag[a[1]]; S.coin += n * c.price; S.tot.sold += n; S.tot.earn += n * c.price; return ''; }
    if (k === 'land') { L = next(S); if (!L) return '田地已經全部開墾了'; if (S.lv < L[0]) return '農場 ' + L[0] + ' 級才能開墾這塊田'; if (S.coin < L[1]) return '農場幣不夠，開墾要 ' + L[1]; S.coin -= L[1]; S.plots.push(null); return ''; }
    return '看不懂這個動作';
  }
  function next(S) { return C.land[S.plots.length - C.open] || null; } // 下一塊田：[需要等級, 價格]
  /* ---------- 讀檔：看不懂就丟出錯誤，由畫面處理；不會默默換成空白農場 ---------- */
  var MIGRATE = {};
  function load(text) {
    var S = JSON.parse(text), bad = function (t) { throw new Error(t || '存檔格式不正確'); }, k; if (!S || typeof S !== 'object' || !int(S.ver, 1, 1e6)) bad(); if (S.ver > C.ver) bad('存檔來自較新的版本，請重新整理網頁'); while (S.ver < C.ver) { if (!MIGRATE[S.ver]) bad('沒有版本 ' + S.ver + ' 的升級方式'); MIGRATE[S.ver](S); S.ver++; }
    if (!int(S.lv, 1, C.maxLv) || !int(S.exp, 0, 1e9) || !int(S.coin, 0, C.coinMax) || !int(S.now, 0, 1e15) || !Array.isArray(S.plots) || S.plots.length < C.open || S.plots.length > MAX) bad();
    S.plots.forEach(function (p) { if (p !== null && (typeof p !== 'object' || !crop(p.c) || !int(p.w, 0, C.waters) || !int(p.at, 0, S.now))) bad(); });
    [['bag', 1], ['got', 1]].forEach(function (x) { var o = S[x[0]]; if (!o || typeof o !== 'object') bad(); for (k in o) if (!crop(k) || !int(o[k], x[1], 1e9)) bad(); }); if (!S.tot || ['plant', 'water', 'harvest', 'sold', 'earn'].some(function (t) { return !int(S.tot[t], 0, 1e12); })) bad(); return S;
  }
  F.R = { fresh: fresh, load: load, dump: function (S) { return JSON.stringify(S); }, act: act, look: look, tick: tick, need: need, next: next, seedCost: seedCost, crop: crop, max: MAX };
})(typeof window !== 'undefined' ? window : globalThis);
  /* fam-rules 結束 */
  return FAM_RULES = window.FARM;
}
