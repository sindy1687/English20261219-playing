/**
 * 星語跨站世界（第四階段：和數學世界共用帳號與貨幣，2026/12/25）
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
 *   摘要只用來顯示，不會換成金幣或任何獎勵。
 */
var XW_WORLDS = { math: '數學世界' };
var XW_URL = { math: 'https://sindy1687.github.io/math-palaying/' }; // 世界傳送門：每個世界的網址
var XW_HEAD = ['帳號', '世界', '世界角色編號', '世界角色名稱', '世界登入碼', '憑證雜湊', '綁定時間', '最後同步', '狀態', '最近交易', '世界摘要'];
var XW_KEEP = 300, XW_OPS = 50;

var XW_FIXED = false;
function xwInit() { if (!SH.xw) { SH.xw = '跨站綁定'; HEAD.xw = XW_HEAD; } if (!XW_FIXED) { XW_FIXED = true; mktHeadFix('xw'); } } // 不在檔案載入時改，避免檔案載入順序不同時出錯；舊的工作表補上「世界摘要」欄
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
  for (var i = 1; i < v.length; i++) if (v[i][0] !== '' && v[i][0] !== null) out.push({ row: i + 1, name: String(v[i][0]), world: String(v[i][1]), wid: String(v[i][2]), wname: String(v[i][3] || ''), wcode: String(v[i][4] || ''), th: String(v[i][5] || ''), at: v[i][6], last: v[i][7], off: !!String(v[i][8] || ''), offWhy: String(v[i][8] || ''), ids: String(v[i][9] || '').split(' ').filter(String), sum: parse(String(v[i][10] || '')) });
  return out;
}
function xwOn(L) { return L.filter(function (x) { return !x.off; }); }
/** 確認星語帳號密碼（和登入一樣；維護中一般玩家不能用） */
function xwPw(b) {
  var u = findUser(String(b.username || '').trim());
  if (!u || hash(u.salt, String(b.password || '')) !== u.hash) { Utilities.sleep(600); throw new Error('星語帳號或密碼錯誤'); }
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
  var w = xwWorld(b), u = xwPw(b), wid = xwWid(b.wid);
  return withLock(function () {
    var all = xwRows(), on = xwOn(all), sh = sheet('xw');
    var mine = on.filter(function (x) { return x.name === u.name && x.world === w; })[0];
    var taken = on.filter(function (x) { return x.world === w && x.wid === wid && x.name !== u.name; })[0];
    if (taken) throw new Error('這個' + XW_WORLDS[w] + '角色已經綁定別的星語帳號了');
    if (mine && mine.wid !== wid) throw new Error('這個星語帳號已經綁定' + XW_WORLDS[w] + '的「' + (mine.wname || mine.wid) + '」了；要換角色請找老師');
    var seen = all.filter(function (x) { return x.world === w && x.wid === wid; }), back = seen.filter(function (x) { return x.name === u.name; })[0];
    var tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''), now = new Date(), imp = 0, r;
    var wname = cleanTxt(b.wname, 30).trim(), wcode = xwCode(b.wcode), row = mine || back;
    if (!seen.length) { // 這個數學世界角色第一次綁定：帶入原本的葉子幣（只會有一次）
      imp = Math.max(0, Math.min(1e7, Math.round(+b.leaves || 0)));
      r = xwDelta(u.name, imp, 'xw|link|' + wid, XW_WORLDS[w] + '綁定', '帶入葉子幣 ' + imp);
      if (imp > WALLET_WARN.starCoin) xwWarn(u.name, XW_WORLDS[w] + '綁定時帶入葉子幣', imp, r.coin);
    } else r = xwDelta(u.name, 0);
    var sum = xwSum(b.sum);
    if (row) { sh.getRange(row.row, 4, 1, 6).setValues([[safe(wname || row.wname), wcode || row.wcode, xwTok(tok), row.off ? now : (row.at || now), now, '']]); if (sum) sh.getRange(row.row, 11).setValue(JSON.stringify(sum)); }
    else sh.appendRow([u.name, w, wid, safe(wname), wcode, xwTok(tok), now, now, '', '', sum ? JSON.stringify(sum) : '']);
    return Object.assign({ success: true, token: tok, first: !seen.length, imported: imp, name: u.name }, xwPub(r));
  });
}
/** 數學世界雲端：同步葉子幣。ops＝[{id, d}]：d 是那段時間葉子幣的變動；同一個 id 只算一次 */
function xwSync(b) {
  var w = xwWorld(b), wid = xwWid(b.wid), ops = Array.isArray(b.ops) ? b.ops.slice(0, XW_OPS) : [];
  ops.forEach(function (o) { if (!o || !/^[\w-]{8,80}$/.test(String(o.id || '')) || !isFinite(+o.d) || Math.abs(+o.d) > 1e7) throw new Error('交易資料不對'); });
  return withLock(function () {
    var x = xwOn(xwRows()).filter(function (r) { return r.name === String(b.username || '') && r.world === w && r.wid === wid; })[0];
    if (!x || !b.token || !x.th || x.th !== xwTok(b.token)) return { success: false, unlinked: true, message: '星語帳號的綁定已經失效，請重新綁定' };
    var ids = x.ids.slice(), fresh = [], d = 0;
    ops.forEach(function (o) { var id = String(o.id); if (ids.indexOf(id) < 0) { ids.push(id); fresh.push(id); d += Math.round(+o.d); } });
    var r = xwDelta(x.name, d, d ? 'xw|' + fresh[0] : '', XW_WORLDS[w], (d > 0 ? '葉子幣增加' : '葉子幣花費') + (fresh.length > 1 ? '（' + fresh.length + ' 筆）' : ''));
    if (d > WALLET_WARN.starCoin) xwWarn(x.name, XW_WORLDS[w] + '一次增加葉子幣', d, r.coin);
    var wcode = xwCode(b.wcode), wname = cleanTxt(b.wname, 30).trim();
    sheet('xw').getRange(x.row, 4, 1, 2).setValues([[safe(wname || x.wname), wcode || x.wcode]]);
    sheet('xw').getRange(x.row, 8).setValue(new Date());
    var sum = xwSum(b.sum); if (sum) sheet('xw').getRange(x.row, 11).setValue(JSON.stringify(sum));
    if (fresh.length) sheet('xw').getRange(x.row, 10).setValue(ids.slice(-XW_KEEP).join(' '));
    return Object.assign({ success: true, done: ops.map(function (o) { return String(o.id); }), added: fresh.length, d: d, clamp: r.clamp, name: x.name }, xwPub(r));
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
