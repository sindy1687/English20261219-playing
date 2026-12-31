/**
 * 星語跨站世界（第四階段：和數學世界、英打世界共用帳號與貨幣，2026/12/25）
 * ---------------------------------------------------------------
 * 這個檔案要和「星語魔法學院雲端.gs」放在同一個 Apps Script 專案（新增一個指令碼檔案貼上即可）。
 *
 * 帳號綁定：學生在數學世界輸入一次星語帳號和密碼；數學世界的雲端（伺服器）把它轉給這裡比對，
 *   比對成功後發一張「綁定憑證」給數學世界的雲端（這裡只存雜湊；學生的平板、電腦拿不到憑證，密碼也不會被存下來）。
 *   一個星語帳號只能綁一個數學世界角色，一個數學世界角色也只能綁一個星語帳號。
 * 共用貨幣：數學世界的「葉子幣」就是星語的「金幣」（1:1，同一個餘額，以這裡的錢包為準）。
 *   - 第一次綁定時，數學世界角色原本的葉子幣會加進星語金幣（兩邊的錢都保留）。同一個數學世界角色一輩子只會帶入一次，
 *     就算被解除綁定後再綁，也不會再加一次。
 *   - 之後由數學世界的雲端送來「葉子幣的變動＋交易編號」；同一個交易編號只算一次（最近 300 筆記在綁定那一列，不會過期）。
 *   - 每筆都寫進「資源紀錄」（來源：數學世界），一次加太多會在管理紀錄留下提醒；扣到負數時改成 0 並在資源紀錄備註。
 * 共用登入：在新的裝置用星語帳號登入數學世界時，這裡確認密碼後回傳那個數學世界角色的登入碼，數學世界再用原本的方式登入。
 * 解除綁定：只有超級GM 可以解除（要寫原因，會記錄管理員）。解除後那一列保留，只標記「已解除」。
 * 統一教師管理（2026/12/25）：數學世界的雲端每次同步時順便送來「學習摘要」（經驗值、星星、過關數、徽章、年級），
 *   存在綁定那一列；老師在 GM 管理中心「班級學習管理 → 學生」和「跨站世界」看得到（教師只看得到自己負責班級的學生）。
 *   摘要本身不會換成金幣；只有下面的「跨世界任務」會用它算出這一週的進步。
 * 跨世界任務與成就（第五階段，2026/12/25）：
 *   - 每週任務（週一 0 點、台灣時間重新開始）：這週在星語的每日學習天數（雲端「每日學習」表）＋數學世界這週多拿的星星、多過的關。
 *     數學世界的進步＝現在的學習摘要 − 這週第一次同步前的摘要（存在「跨站週基準」）。完成後學生自己按領取，
 *     雲端重新計算一次，每週每個任務只能領一次（「跨站任務」表），獎勵固定、寄到信箱（不套用稱號加成）。
 *   - 跨世界成就＝稱號殿堂裡的「跨世界」稱號（條件 xwl 綁定世界數、xws 數學星星、xwc 數學過關數、xwq 完成雙世界學習週的週數），
 *     由這裡判斷後發放（數學世界同步、綁定、領取任務、打開稱號殿堂時）。管理員帳號不發。
 */
/*
 * 英打世界（2026/12/25）：英打世界沒有自己的雲端，學生的瀏覽器直接連到這裡（js/xingyu-link.js）。
 *   - 英打世界的「星星」＝星語「金幣」（1:1，同一個餘額，以這裡的錢包為準）。
 *   - 角色編號由這裡發（一個星語帳號只有一個英打世界角色，換裝置再綁一次就是同一個角色；最多 5 台裝置同時有效）。
 *   - 第一次綁定時帶入那台裝置原本的星星（同一個星語帳號一輩子只帶入一次，解除後再綁也不會再帶入）。
 *   - 英打世界的星星只存在學生的瀏覽器，沒辦法驗證，所以「每天從英打世界增加的金幣」有上限（XW_DAY_CAP），
 *     超過的不算，會寫進資源紀錄和管理紀錄；花費（扣金幣）沒有上限。
 */
var XW_WORLDS = { math: '數學世界', type: '英打世界' };
var XW_URL = { math: 'https://sindy1687.github.io/math-palaying/', type: 'https://sindy1687.github.io/gameplays-Engilsh/' }; // 世界傳送門：每個世界的網址
var XW_HEAD = ['帳號', '世界', '世界角色編號', '世界角色名稱', '世界登入碼', '憑證雜湊', '綁定時間', '最後同步', '狀態', '最近交易', '世界摘要', '今日增加'];
var XW_KEEP = 300, XW_OPS = 50;
var XW_DAY_CAP = { type: 5000 }; // 每個學生每天從這個世界最多增加多少金幣（台灣時間每天 0 點重算）；沒寫的世界不限
var XW_MULTI = { type: 5 };      // 這個世界一個綁定最多同時有幾台裝置的憑證有效（沒寫＝1，新的憑證會取代舊的）

var XW_FIXED = false, XW_LOCK = 2; // XW_LOCK：帳號密碼由主程式的 lgAuth 檢查（1＝限制猜錯次數、2＝看得懂新的密碼格式）
function xwInit() { if (!SH.xw) { SH.xw = '跨站綁定'; HEAD.xw = XW_HEAD; SH.xwb = '跨站週基準'; HEAD.xwb = XQ_HEAD_B; SH.xwq = '跨站任務'; HEAD.xwq = XQ_HEAD_C; } if (!XW_FIXED) { XW_FIXED = true; mktHeadFix('xw'); } } // 不在檔案載入時改，避免檔案載入順序不同時出錯；舊的工作表補上「世界摘要」欄
/** 數學世界送來的學習摘要：只留認得的欄位、都是 0 以上的整數 */
function xwSum(s) {
  if (!s || typeof s !== 'object') return null;
  var o = {}, n = function (v, max) { v = Math.round(+v); return isFinite(v) && v > 0 ? Math.min(v, max) : 0; };
  o.xp = n(s.xp, 1e8); o.st = n(s.st, 1e6); o.cl = n(s.cl, 1e6); o.bd = n(s.bd, 1e4); o.g = n(s.g, 12); o.t = Date.now();
  return o;
}
function xwWorld(b) { var w = String(b.world || ''); if (!XW_WORLDS[w]) throw new Error('沒有這個世界：' + w); return w; }
function xwWid(x) { x = String(x || ''); if (!/^[\w-]{3,64}$/.test(x)) throw new Error('世界角色編號不對'); return x; }
function xwCode(x) { x = String(x || '').toUpperCase(); return /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(x) ? x : ''; }
function xwTok(t) { return hash('xw-link', String(t || '')); }
function xwRows() {
  xwInit();
  var v = sheet('xw').getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) if (v[i][0] !== '' && v[i][0] !== null) out.push({ row: i + 1, name: String(v[i][0]), world: String(v[i][1]), wid: String(v[i][2]), wname: String(v[i][3] || ''), wcode: String(v[i][4] || ''), th: String(v[i][5] || ''), at: v[i][6], last: v[i][7], off: !!String(v[i][8] || ''), offWhy: String(v[i][8] || ''), ids: String(v[i][9] || '').split(' ').filter(String), sum: parse(String(v[i][10] || '')), day: String(v[i][11] || '') });
  return out;
}
function xwOn(L) { return L.filter(function (x) { return !x.off; }); }
/** 確認星語帳號密碼（和登入一樣；維護中一般玩家不能用） */
function xwPw(b) {
  var u; if (typeof lgAuth === 'function') { try { u = lgAuth(b, '星語帳號或密碼錯誤'); } catch (e) { Utilities.sleep(600); throw e; } }
  else { u = findUser(String(b.username || '').trim()); if (u && hash(u.salt, String(b.password || '')) !== u.hash) u = null; } // 主程式還是舊版
  if (!u) { Utilities.sleep(600); throw new Error('星語帳號或密碼錯誤'); }
  if (!PERMS[u.role]) { var st = readSettings(); if (st.maint) throw new Error('🛠 ' + st.msg); }
  return u;
}
/** 改星語金幣（d 可以是負的）；d 是 0 時只讀 */
function xwDelta(name, d, txid, src, note) {
  var old = getWallet(name), nw = walletOf(old), want = nw.starCoin + d, clamp = want < 0;
  if (!d) return { coin: nw.starCoin, wallet: nw, at: old ? old.at : 0, clamp: false };
  nw.starCoin = Math.max(0, want);
  var at = Math.max(Date.now(), old ? old.at + 1 : 0);
  putWallet(name, nw, at, old, src, txid, (note || '') + (clamp ? '（餘額不足，扣到 0）' : ''));
  return { coin: nw.starCoin, wallet: nw, at: at, clamp: clamp };
}
function xwPub(r) { return { coin: r.coin, gem: r.wallet.starGem, ticket: r.wallet.wishTicket, shard: r.wallet.starShard, at: r.at }; }
function xwWarn(name, what, d, coin) { var u = findUser(name); if (u && !PERMS[u.role]) gmLog({ name: name, role: 'player' }, '錢包異常增加', name, what + ' ' + d, '', { 金幣: coin }); }

/** 數學世界雲端：綁定星語帳號（第一次會把葉子幣加進星語金幣；同一個角色再綁一次只會換新憑證） */
function xwLink(b) {
  var w = xwWorld(b), u = xwPw(b), srv = w === 'type', wid = srv ? '' : xwWid(b.wid);
  return withLock(function () {
    var all = xwRows(), on = xwOn(all), sh = sheet('xw');
    var mine = on.filter(function (x) { return x.name === u.name && x.world === w; })[0];
    if (srv) { // 英打世界：角色編號由這裡發；同一個星語帳號（就算解除過）一直用同一個角色編號，所以星星只會帶入一次
      var old = all.filter(function (x) { return x.name === u.name && x.world === w; })[0];
      wid = (mine || old || {}).wid || ('ty' + Utilities.getUuid().replace(/-/g, '').slice(0, 20));
    }
    var taken = on.filter(function (x) { return x.world === w && x.wid === wid && x.name !== u.name; })[0];
    if (taken) throw new Error('這個' + XW_WORLDS[w] + '角色已經綁定別的星語帳號了');
    if (mine && mine.wid !== wid) throw new Error('這個星語帳號已經綁定' + XW_WORLDS[w] + '的「' + (mine.wname || mine.wid) + '」了；要換角色請找老師');
    var seen = all.filter(function (x) { return x.world === w && x.wid === wid; }), back = seen.filter(function (x) { return x.name === u.name; })[0];
    var tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''), now = new Date(), imp = 0, r;
    var wname = cleanTxt(b.wname, 30).trim(), wcode = xwCode(b.wcode), row = mine || back;
    if (!seen.length) { // 這個數學世界角色第一次綁定：帶入原本的葉子幣（只會有一次）
      imp = Math.max(0, Math.min(1e7, Math.round(+b.leaves || 0)));
      r = xwDelta(u.name, imp, 'xw|link|' + wid, XW_WORLDS[w] + '綁定', (srv ? '帶入星星 ' : '帶入葉子幣 ') + imp);
      if (imp > WALLET_WARN.starCoin) xwWarn(u.name, XW_WORLDS[w] + (srv ? '綁定時帶入星星' : '綁定時帶入葉子幣'), imp, r.coin);
    } else r = xwDelta(u.name, 0);
    var sum = w === 'type' ? null : xwSum(b.sum); // 英打世界由瀏覽器直接連線，不收學習摘要（數學世界的摘要由數學世界的雲端送來）
    if (sum) xqBase(u.name, w, row ? row.sum : null, sum);
    var keep = XW_MULTI[w] || 1, th = xwTok(tok);
    if (keep > 1 && mine) th = mine.th.split(' ').filter(String).concat([th]).slice(-keep).join(' '); // 多台裝置：加一張新憑證，舊裝置照常可用
    if (row) { sh.getRange(row.row, 4, 1, 6).setValues([[safe(wname || row.wname), wcode || row.wcode, th, row.off ? now : (row.at || now), now, '']]); if (sum) sh.getRange(row.row, 11).setValue(JSON.stringify(sum)); }
    else sh.appendRow([u.name, w, wid, safe(wname), wcode, th, now, now, '', '', sum ? JSON.stringify(sum) : '', '']);
    xqTitles(u.name, null, null, true); // 跨世界成就：綁定世界
    return Object.assign({ success: true, token: tok, wid: wid, first: !seen.length, imported: imp, name: u.name, cap: XW_DAY_CAP[w] || 0 }, xwPub(r));
  });
}
/** 數學世界雲端：同步葉子幣。ops＝[{id, d}]：d 是那段時間葉子幣的變動；同一個 id 只算一次 */
function xwSync(b) {
  var w = xwWorld(b), wid = xwWid(b.wid), ops = Array.isArray(b.ops) ? b.ops.slice(0, XW_OPS) : [];
  ops.forEach(function (o) { if (!o || !/^[\w-]{8,80}$/.test(String(o.id || '')) || !isFinite(+o.d) || Math.abs(+o.d) > 1e7) throw new Error('交易資料不對'); });
  return withLock(function () {
    var x = xwOn(xwRows()).filter(function (r) { return r.name === String(b.username || '') && r.world === w && r.wid === wid; })[0];
    if (!x || !b.token || !x.th || x.th.split(' ').indexOf(xwTok(b.token)) < 0) return { success: false, unlinked: true, message: '星語帳號的綁定已經失效，請重新綁定' };
    var ids = x.ids.slice(), fresh = [], d = 0, unit = w === 'type' ? '星星' : '葉子幣';
    ops.forEach(function (o) { var id = String(o.id); if (ids.indexOf(id) < 0) { ids.push(id); fresh.push(id); d += Math.round(+o.d); } });
    var cap = XW_DAY_CAP[w] || 0, today = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd'), dp = x.day.split('|'), used = dp[0] === today ? (+dp[1] || 0) : 0, cut = 0;
    if (cap && d > 0) { cut = Math.max(0, d - Math.max(0, cap - used)); d -= cut; used += d; }
    var r = xwDelta(x.name, d, d ? 'xw|' + fresh[0] : '', XW_WORLDS[w], (d > 0 ? unit + '增加' : unit + '花費') + (fresh.length > 1 ? '（' + fresh.length + ' 筆）' : '') + (cut ? '（超過每日上限 ' + cap + '，' + cut + ' 沒有算進去）' : ''));
    if (cut) { gmLog({ name: x.name, role: 'player' }, '跨站每日上限', x.name, XW_WORLDS[w] + '今天增加超過 ' + cap + '，' + cut + ' 沒有算進去', '', { 金幣: r.coin }); }
    if (cap && (cut || d > 0)) sheet('xw').getRange(x.row, 12).setValue(today + '|' + used);
    if (d > WALLET_WARN.starCoin) xwWarn(x.name, XW_WORLDS[w] + '一次增加' + unit, d, r.coin);
    var wcode = xwCode(b.wcode), wname = cleanTxt(b.wname, 30).trim();
    sheet('xw').getRange(x.row, 4, 1, 2).setValues([[safe(wname || x.wname), wcode || x.wcode]]);
    sheet('xw').getRange(x.row, 8).setValue(new Date());
    var sum = w === 'type' ? null : xwSum(b.sum); if (sum) { xqBase(x.name, w, x.sum, sum); sheet('xw').getRange(x.row, 11).setValue(JSON.stringify(sum)); xqTitles(x.name, x.sum, sum, false); }
    if (fresh.length) sheet('xw').getRange(x.row, 10).setValue(ids.slice(-XW_KEEP).join(' '));
    return Object.assign({ success: true, done: ops.map(function (o) { return String(o.id); }), added: fresh.length, d: d, cut: cut, cap: cap, clamp: r.clamp, name: x.name }, xwPub(r));
  });
}
/** 數學世界：在新裝置用星語帳號登入（確認密碼後回傳綁定角色的登入碼） */
function xwFind(b) {
  var w = xwWorld(b), u = xwPw(b), x = xwOn(xwRows()).filter(function (r) { return r.name === u.name && r.world === w; })[0];
  if (!x) throw new Error('這個星語帳號還沒有綁定' + XW_WORLDS[w] + '的角色：請先在原本的裝置點葉子幣，按「綁定星語帳號」');
  if (!x.wcode) throw new Error('還沒有收到這個角色的登入碼：請在原本的裝置打開「換裝置登入」取得登入碼，過一分鐘再試');
  return { success: true, wcode: x.wcode, wname: x.wname };
}
/** 星語：我綁定了哪些世界（世界傳送門用） */
function xwMine(b) {
  var u = auth(b);
  return { success: true, worlds: XW_WORLDS, urls: XW_URL, list: xwOn(xwRows()).filter(function (x) { return x.name === u.name; }).map(function (x) { return { world: x.world, wname: x.wname, at: iso(x.at), last: iso(x.last), sum: x.sum || null }; }) };
}
/** 教師後台「學生的學習紀錄」：這位學生綁定的世界和學習摘要（呼叫的地方已經確認老師可以看這位學生） */
function xwOf(name) {
  return xwOn(xwRows()).filter(function (x) { return x.name === String(name); }).map(function (x) { return { world: x.world, wn: XW_WORLDS[x.world] || x.world, wname: x.wname, at: iso(x.at), last: iso(x.last), sum: x.sum || null }; });
}
/** GM：查看綁定；超級GM：解除綁定（那一列保留，標記已解除） */
function adminXw(b) {
  var g = gm(b, 'players');
  if (b.op === 'unlink') {
    if (g.role !== 'super') throw new Error('只有超級GM 可以解除綁定');
    if (!String(b.reason || '').trim()) throw new Error('請寫解除綁定的原因');
    return withLock(function () {
      var x = xwOn(xwRows()).filter(function (r) { return r.name === String(b.name || '') && r.world === String(b.world || ''); })[0];
      if (!x) throw new Error('找不到這筆綁定');
      sheet('xw').getRange(x.row, 6).setValue('');
      sheet('xw').getRange(x.row, 9).setValue('已解除 ' + iso(new Date()) + ' ' + g.name);
      gmLog(g, '解除跨站綁定', x.name, String(b.reason).slice(0, 200), { 世界: XW_WORLDS[x.world] || x.world, 角色: x.wname, 角色編號: x.wid }, '');
      return { success: true };
    });
  }
  var S = scopeCtx(g), U = {}, cm = clsOfAll(); // 教師只看得到自己負責班級的學生
  rows('user').forEach(function (r) { U[String(r[0])] = String(r[7] || ''); });
  return { success: true, worlds: XW_WORLDS, scoped: !!S, sup: g.role === 'super', list: xwRows().filter(function (x) { return !S || S.has(x.name); }).map(function (x) {
    return { name: x.name, cn: U[x.name] || '', cls: cm[x.name] || '', world: x.world, wname: x.wname, at: iso(x.at), last: iso(x.last), code: !!x.wcode, off: x.off, offWhy: x.off ? x.offWhy : '', sum: x.sum || null };
  }) };
}

/* ================= 跨世界任務與成就（第五階段） ================= */
var XQ_HEAD_B = ['帳號', '世界', '週', '週初摘要', '建立時間'];
var XQ_HEAD_C = ['帳號', '週', '任務', '領取時間', '獎勵', '完成時進度'];
var XQ = [ // [任務id, 名稱, 說明, 條件（ld 星語每日學習天數、st 數學世界這週多拿的星星、cl 這週多過的關）, 獎勵]
  ['both', '雙世界學習週', '這週在星語完成 1 天每日學習計畫，也在數學世界多過 1 關', { ld: 1, cl: 1 }, [{ k: 'starCoin', n: 200 }]],
  ['mstar', '數學星光收集', '這週在數學世界多拿 6 顆星', { st: 6 }, [{ k: 'starCoin', n: 300 }]],
  ['dual3', '雙界勤學者', '這週在星語完成 3 天每日學習計畫，也在數學世界多過 3 關', { ld: 3, cl: 3 }, [{ k: 'starCoin', n: 300 }, { k: 'starGem', n: 3 }]]
];
function xqWeek(now) { return rqDay(rqWeek(now)); } // 本週一（台灣時間）
function xqBaseRow(name, w, wk) {
  xwInit(); var v = sheet('xwb').getDataRange().getValues();
  for (var i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === name && String(v[i][1]) === w && dstr(v[i][2]) === wk) return { row: i + 1, sum: parse(String(v[i][3] || '')) };
  return null;
}
/** 這週第一次收到數學世界的摘要時，把「收到之前」的摘要記成這週的起點（呼叫的地方已經上鎖） */
function xqBase(name, w, old, nw) { var wk = xqWeek(); if (xqBaseRow(name, w, wk)) return; sheet('xwb').appendRow([name, w, "'" + wk, JSON.stringify(old || nw), new Date()]); }
function xqLdDays(name, wk) { // 這週有幾天領過每日學習計畫的獎勵（只看「每日學習」最後 5000 列）
  var sh = sheet('ld'), last = sh.getLastRow(), d = {}; if (last < 2) return 0;
  var from = Math.max(2, last - 4999);
  sh.getRange(from, 1, last - from + 1, 3).getValues().forEach(function (r) {
    if (String(r[0]) !== name || !String(r[2] || '')) return;
    var day = r[1] instanceof Date ? Utilities.formatDate(r[1], 'Asia/Taipei', 'yyyy-MM-dd') : String(r[1]).replace(/^'/, '');
    if (day >= wk) d[day] = 1;
  });
  return Object.keys(d).length;
}
function xqProg(name) {
  var wk = xqWeek(), x = xwOn(xwRows()).filter(function (r) { return r.name === name && r.world === 'math'; })[0], have = { ld: xqLdDays(name, wk), st: 0, cl: 0 };
  if (x && x.sum) { var b = xqBaseRow(name, 'math', wk), base = b && b.sum ? b.sum : x.sum; have.st = Math.max(0, (+x.sum.st || 0) - (+base.st || 0)); have.cl = Math.max(0, (+x.sum.cl || 0) - (+base.cl || 0)); }
  return { wk: wk, bound: !!x, have: have };
}
function xqClaims(name) { xwInit(); return rows('xwq').filter(function (r) { return String(r[0]) === name; }).map(function (r) { return { wk: dstr(r[1]), id: String(r[2]) }; }); }
function xqDone(q, h) { return Object.keys(q[3]).every(function (k) { return (h[k] || 0) >= q[3][k]; }); }
function xqBothN(C) { var w = {}; C.forEach(function (c) { if (c.id === 'both') w[c.wk] = 1; }); return Object.keys(w).length; }
/** 星語：本週的跨世界任務和進度（世界傳送門用；只讀自己的） */
function xwQuests(b) {
  var u = auth(b), P = xqProg(u.name), C = xqClaims(u.name);
  return { success: true, week: P.wk, end: rqDay(rqWeek() + 6 * 864e5), bound: P.bound, staff: !!PERMS[u.role], have: P.have, both: xqBothN(C),
    list: XQ.map(function (q) { return { id: q[0], t: q[1], d: q[2], need: q[3], rw: q[4], done: P.bound && xqDone(q, P.have), got: C.some(function (c) { return c.wk === P.wk && c.id === q[0]; }) }; }) };
}
/** 星語：領取跨世界任務獎勵（雲端重新計算；每週每個任務一次；獎勵寄到信箱） */
function xwQuestClaim(b) {
  var u = auth(b); if (PERMS[u.role]) throw new Error('管理員帳號不能領跨世界任務獎勵');
  return withLock(function () {
    var q = XQ.filter(function (x) { return x[0] === String(b.id || ''); })[0]; if (!q) throw new Error('沒有這個任務');
    var P = xqProg(u.name);
    if (xqClaims(u.name).some(function (c) { return c.wk === P.wk && c.id === q[0]; })) return { success: true, already: true, id: q[0] };
    if (!P.bound) throw new Error('要先綁定數學世界，才能完成跨世界任務');
    if (!xqDone(q, P.have)) throw new Error('這個任務還沒完成');
    var rw = cleanRw(q[4]);
    sheet('xwq').appendRow([u.name, "'" + P.wk, q[0], new Date(), JSON.stringify(rw), JSON.stringify(P.have)]);
    mailAdd([uid(), u.name, '🌈 跨世界任務完成：' + q[1], '親愛的冒險者：\n\n恭喜你完成本週的跨世界任務「' + q[1] + '」！這是你的獎勵，請收下。', JSON.stringify(rw), '', new Date(), '世界傳送門']);
    return { success: true, id: q[0], rw: rw, mail: true, titles: xqTitles(u.name, null, null, true) };
  });
}
/** 跨世界成就的進度（稱號殿堂的 ttMeasure 也用這個） */
function xqMeasure(t, name) {
  if (!name) return 0;
  var on = xwOn(xwRows()).filter(function (r) { return r.name === String(name); });
  if (t === 'xwl') return on.length;
  if (t === 'xwq') return xqBothN(xqClaims(String(name)));
  var m = on.filter(function (r) { return r.world === 'math'; })[0], s = (m && m.sum) || {};
  return t === 'xws' ? +s.st || 0 : t === 'xwc' ? +s.cl || 0 : 0;
}
/** 判斷跨世界成就稱號（數學世界的星星、過關數沒變就不判斷）；回傳新取得的稱號 id */
function xqTitles(name, old, nw, force) {
  try {
    if (!force && old && nw && +old.st === +nw.st && +old.cl === +nw.cl) return [];
    var u = findUser(name); if (!u || PERMS[u.role]) return [];
    var defs = ttDefs(), mine = ttRowsOf(u.name), got = [];
    Object.keys(defs).forEach(function (id) {
      var d = defs[id]; if (d.on === false || !d.cond || !/^xw[lscq]$/.test(d.cond[0])) return;
      if (mine.some(function (r) { return r.id === id && (r.st === '有效' || r.st === '預約'); })) return;
      if (xqMeasure(d.cond[0], u.name) >= ttNeed(d.cond) && ttGive(u.name, id, '跨世界成就', { defs: defs, rows: mine, why: d.desc })) got.push(id);
    });
    return got;
  } catch (e) { return []; }
}

/* 補登記動作：如果 Apps Script 裡的「程式碼.gs」還是第五階段以前的版本（沒有 xwQuests / xwQuestClaim），
   只要更新這個檔案，跨世界任務也能用。「程式碼.gs」已經有的話不會重複登記。 */
(function () {
  try {
    if (typeof ACTIONS !== 'object' || !ACTIONS) return;
    if (!ACTIONS.xwQuests) ACTIONS.xwQuests = function (b) { return xwQuests(b); };
    if (!ACTIONS.xwQuestClaim) ACTIONS.xwQuestClaim = function (b) { return xwQuestClaim(b); };
  } catch (e) {}
})();
