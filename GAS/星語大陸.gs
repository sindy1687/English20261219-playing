/**
 * 星語大陸 Astra World（獨立檔案，排在「星語公會」「星辰遊樂園」「星辰多人遊戲」「星語同樂會」下面）
 *
 * 做三件事：
 *  1. 核對星語帳號，簽發一張 2 分鐘有效、只能用一次的入場券給遊戲伺服器驗證。
 *  2. 學院獎勵：直接讀遊戲伺服器寫在 Firestore 的角色存檔，確認每日任務和等級，再用星語信箱發金幣。網頁傳來的數字一律不採用。
 *  3. GM 管理頁的指令：用同一把服務帳戶私鑰簽章後送給遊戲伺服器。
 * 沒有新的密鑰：沿用公會的 GUILD_SA。測試模式不會發任何獎勵。
 *
 * 指令碼屬性：
 *   WORLD_URL      遊戲伺服器網址，例如 wss://astra-world.onrender.com（沒有設定＝還沒開放）
 *   WORLD_MODE     test（預設，只有老師和測試名單能進）或 live。可以在 GM 管理中心切換
 *   WORLD_TESTERS  測試名單，學生帳號用逗號分開。可以在 GM 管理中心修改
 *   WORLD_CFG      GM 管理中心的其他設定（自動產生，不用手動填）
 */
var AW_DAILY = 300, AW_LV = { 5: 500, 10: 1000, 15: 1500, 20: 2000, 25: 2500, 30: 3000 }; // 每天領完 3 項每日任務、第一次升到這個等級：學院金幣
function awProp(k) { return String(PropertiesService.getScriptProperties().getProperty(k) || ''); }
function awCfg() {
  var u = awProp('WORLD_URL').trim(), o = parse(awProp('WORLD_CFG')) || {};
  return { url: /^wss:\/\/[\w.-]+(:\d+)?\/?$/.test(u) ? u.replace(/\/$/, '') : '', live: awProp('WORLD_MODE') === 'live', testers: awProp('WORLD_TESTERS').split(/[,，、\s]+/).filter(Boolean), open: o.open !== false, reward: o.reward !== false, chat: ['off', 'phrase', 'free'].indexOf(o.chat) >= 0 ? o.chat : 'phrase', rate: Math.max(1, Math.min(3, +o.rate || 1)) };
}
function awSign(c, aud) {
  var sa = gdSa(), now = Math.floor(Date.now() / 1000), enc = function (o) { return Utilities.base64EncodeWebSafe(JSON.stringify(o), Utilities.Charset.UTF_8).replace(/=+$/, ''); };
  c.iss = sa.client_email; c.aud = aud || 'astra-world'; c.iat = now; c.exp = now + 120; c.jti = Utilities.getUuid(); var h = { alg: 'RS256', typ: 'JWT' }; if (sa.private_key_id) h.kid = sa.private_key_id;
  var s = enc(h) + '.' + enc(c); return s + '.' + Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(s, sa.private_key)).replace(/=+$/, '');
}
/** 聊天規則沿用星語通訊錄的設定（自由輸入、過濾字詞、禁止時段），有變動才寫到 worldConfig/main 給遊戲伺服器讀 */
function awPolicy(c, force) {
  var s = socCfg(), o = { chat: c.chat === 'free' && !s.free ? 'phrase' : c.chat, words: String(s.words || ''), quiet: String(s.quiet || ''), rate: c.rate }; o.v = ptHash(JSON.stringify(o));
  var k = txCache(); if (force || !k || k.get('aw_policy') !== o.v) { gdRun(function (T) { T.set('worldConfig/main', { data: JSON.stringify(o) }); }); if (k) k.put('aw_policy', o.v, 21600); } return o.v;
}
function awStudy(name) { try { var l = ldRow(name, ldDay()); return l ? l.claimed.filter(function (x) { return LD_ITEMS.indexOf(x) >= 0; }).length : 0; } catch (e) { return 0; } } // 今天完成並領取幾項每日學習任務
function awTicket(b) {
  mpInit(); var u = auth(b), c = awCfg(), staff = !!PERMS[u.role]; if (!c.url || !gdSa()) throw new Error('星語大陸還沒有開放。'); if (!staff && !c.open) throw new Error('星語大陸目前關閉中，請晚一點再來。'); if (!staff && !c.live && c.testers.indexOf(u.name) < 0) throw new Error('星語大陸測試中，還沒有開放。');
  if (staff) return { success: true, url: c.url, ticket: awSign({ sub: 't' + ptHash('staff:' + u.name), n: ptStaffN(u.name), ch: 'owl', v: awPolicy(c) }) };
  var m = mpMe(b, 1); return { success: true, url: c.url, ticket: awSign({ sub: String(m.uid), n: m.n, ch: m.ch, v: awPolicy(c), b: Math.min(5, awStudy(u.name)), mu: socMutes()[u.name] || m.rule.mpMsg === false ? 1 : 0 }) }; // mpMe 會檢查老師設定的開放時間；被禁言、或班級沒有開放訊息的人不能聊天
}
/* ---------- 學院獎勵 ---------- */
function awSave(live, uid) { var d = gdRead([(live ? 'worldPlayers/' : 'test_worldPlayers/') + uid])[0]; return d ? { lv: +d.lv || 1, up: +d.up || 0, s: parse(String(d.data || '')) || {} } : null; }
function awDue(x) { // 依存檔算出可以領的獎勵：[編號, 說明, 金幣]
  var L = [], d = x.s.day || {}, now = Date.now(), days = [d.p]; if (Array.isArray(d.q) && d.q.length === 3 && d.q.every(function (q) { return q[4] && q[3] >= q[2]; })) days.push(d.d);
  days.forEach(function (t) { if (t && (t === asgDay(now) || t === asgDay(now - 864e5))) L.push(['d' + t, t + ' 的每日任務', AW_DAILY]); }); // 前一天晚上完成、過了午夜才領也可以
  Object.keys(AW_LV).forEach(function (l) { if ((+x.s.lv || 1) >= +l) L.push(['lv' + l, '升到 ' + l + ' 級', AW_LV[l]]); }); return L;
}
function awClaim(b) {
  mpInit(); var u = auth(b), c = awCfg(); if (PERMS[u.role]) throw new Error('老師和管理員不能領學院獎勵'); if (!c.url || !gdSa()) throw new Error('星語大陸還沒有開放。'); var m = mpMe(b), x = awSave(c.live, m.uid); if (!x) throw new Error('還沒有角色資料，請先玩一下再領。'); var L = awDue(x), txt = function (l) { return l.map(function (y) { return y[1] + '：金幣 ' + y[2]; }).join('；'); };
  if (!c.live) return { success: true, test: true, message: L.length ? '測試模式不會真的發放。正式開放後可以領：' + txt(L) : '目前沒有可以領的獎勵。先領完今天的 3 項每日任務。' };
  if (!c.reward) return { success: true, message: '老師目前沒有開放學院獎勵。' }; if (!L.length) return { success: true, message: '目前沒有可以領的獎勵。先領完今天的 3 項每日任務。' };
  return withLock(function () { // 先在 worldClaims 記下「要發」，寄出信件後才記「已發」；中斷後重試時會先看信件有沒有寄過，不會重複也不會漏發
    var p = 'worldClaims/' + m.uid, go = gdRun(function (T) { var d = T.get([p])[0], g = d && parse(String(d.data || '')) || {}, R = L.filter(function (y) { return g[y[0]] !== 1; }); if (R.length) { R.forEach(function (y) { g[y[0]] = 0; }); T.set(p, { data: JSON.stringify(g) }); } return R; }); if (!go.length) return { success: true, message: '都領過了，明天再來。' };
    var ids = {}, sh = sheet('mail'), last = sh.getLastRow(); if (last > 1) sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { ids[String(r[0])] = 1; });
    go.forEach(function (y) { var id = 'aw-' + m.uid + '-' + y[0]; if (!ids[id]) sh.appendRow([id, u.name, '🗺️ 星語大陸獎勵：' + y[1], '親愛的冒險者：\n\n謝謝你守護星語大陸。這是「' + y[1] + '」的獎勵，請收下。', JSON.stringify(cleanRw([{ k: 'starCoin', n: y[2] }])), '', new Date(), '星語大陸']); });
    gdRun(function (T) { var d = T.get([p])[0], g = d && parse(String(d.data || '')) || {}, old = 'd' + asgDay(Date.now() - 14 * 864e5); go.forEach(function (y) { g[y[0]] = 1; }); Object.keys(g).forEach(function (k) { if (k.charAt(0) === 'd' && k < old) delete g[k]; }); T.set(p, { data: JSON.stringify(g) }); });
    return { success: true, message: '已寄到星語信箱：' + txt(go) };
  });
}
/* ---------- GM 管理頁 ---------- */
function awCall(op, o) { // 送指令給遊戲伺服器；伺服器休眠時會等它醒來
  var c = awCfg(), r, j; if (!c.url) throw new Error('還沒有設定遊戲伺服器網址（指令碼屬性 WORLD_URL）'); o = o || {}; o.op = op;
  try { r = UrlFetchApp.fetch(c.url.replace('wss:', 'https:') + '/gm', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ t: awSign(o, 'astra-world-gm') }), muteHttpExceptions: true }); } catch (e) { throw new Error('連不上遊戲伺服器，可能正在醒來，請 1 分鐘後再試'); }
  j = parse(r.getContentText()); if (!j) throw new Error('遊戲伺服器沒有正常回應（' + r.getResponseCode() + '）'); if (!j.ok) throw new Error(j.message || '遊戲伺服器拒絕了這個指令'); return j;
}
function awAdmin(b) {
  mpInit(); var g = gm(b, 'learn'), sc = tScope(g), sup = sc === null, op = String(b.op || 'get'), c = awCfg(), ctx = socUsers(), cm = clsOfAll(), acc = function (id) { return ctx.S[String(id)] || ''; }, see = function (id) { var a = acc(id); return sup || !!a && inScope(sc, cm[a]); }, need = function () { if (!sup) throw new Error('只有超級GM 可以這樣做'); }, own = function (id) { id = String(id || ''); if (!id || !see(id)) throw new Error('這位玩家不在你負責的班級'); return id; };
  if (!gdSa()) throw new Error('還沒有設定完成：需要指令碼屬性 GUILD_SA');
  if (op === 'cfg') {
    need(); var x = b.cfg || {}, T = (Array.isArray(x.testers) ? x.testers : []).map(String).filter(Boolean).slice(0, 100), bad = T.filter(function (n) { return !findUser(n); }); if (bad.length) throw new Error('找不到測試帳號：' + bad.join('、')); var nw = { open: x.open !== false, reward: x.reward !== false, chat: x.chat, rate: x.rate }, P = PropertiesService.getScriptProperties(), warn = '';
    P.setProperty('WORLD_CFG', JSON.stringify(nw)); P.setProperty('WORLD_TESTERS', T.join(',')); P.setProperty('WORLD_MODE', x.live ? 'live' : 'test'); var n = awCfg(); awPolicy(n, true); gmLog(g, '星語大陸設定', '全站', n.live !== c.live ? (n.live ? '切換為正式開放' : '切換為測試模式') : '修改設定', JSON.stringify(c), JSON.stringify(n)); try { awCall('reload'); } catch (e) { warn = '設定已儲存，但遊戲伺服器還沒收到：' + e.message + '。有人進入時會自動更新。'; } return { success: true, warn: warn };
  }
  if (op === 'kick') { var k = own(b.uid); awCall('kick', { uid: k }); gmLog(g, '星語大陸', acc(k) || k, '請離', '', ''); return { success: true }; }
  if (op === 'mute') { var m = own(b.uid), min = Math.max(0, Math.min(43200, Math.floor(+b.min) || 0)); awCall('mute', { uid: m, min: min }); gmLog(g, '星語大陸', acc(m) || m, min ? '禁言 ' + min + ' 分鐘' : '解除禁言', '', ''); return { success: true }; }
  if (op === 'say') { need(); var t = cleanTxt(b.text, 100).trim(); if (!t) throw new Error('請輸入公告內容'); var r = awCall('say', { text: t }); gmLog(g, '星語大陸', '全部玩家', '公告', '', t); return { success: true, n: r.n }; }
  if (op === 'done') { var st = awCall('state').reports.filter(function (y) { return y.rid === String(b.rid); })[0]; if (!st) throw new Error('找不到這筆檢舉'); own(st.u); awCall('done', { rid: st.rid }); return { success: true }; }
  if (op === 'look') { var name = String(b.name || '').trim(), id = ctx.U[name] ? ctx.U[name].sid : name, a = acc(id); if (!a) throw new Error('找不到這位學生，請輸入帳號或星語 ID'); own(id); var y = awSave(c.live, id); return { success: true, name: a, cn: ctx.U[a].cn, uid: String(id), save: y && { lv: y.s.lv, exp: y.s.exp, gold: y.s.gold, bag: y.s.bag, eq: y.s.eq, q: y.s.q, day: y.s.day, map: y.s.map, up: y.up } }; }
  var S = null, err = ''; try { S = awCall('state'); } catch (e) { err = e.message; } var who = function (z) { var a = acc(z.uid || z.u); z.a = a; z.cls = a ? cm[a] || '' : ''; return z; };
  if (S) { S.players = S.players.filter(function (z) { return see(z.uid); }).map(who); S.chat = S.chat.filter(function (z) { return see(z.u); }).map(who); S.reports = S.reports.filter(function (z) { return see(z.u); }).map(function (z) { who(z); if (!sup && !see(z.by)) z.byN = '其他班級的學生'; return z; }); S.mutes = S.mutes.filter(function (z) { return see(z[0]); }).map(function (z) { var a = acc(z[0]); return { uid: z[0], n: a && ctx.U[a] ? ctx.U[a].cn : z[0], a: a, end: z[1] }; }); }
  return { success: true, sup: sup, cfg: { live: c.live, open: c.open, reward: c.reward, chat: c.chat, rate: c.rate, testers: sup ? c.testers : [], url: !!c.url, free: !!socCfg().free }, srv: S, err: err };
}
/** 檢查：選這個函式按「執行」，看執行紀錄。只會寫入聊天設定（worldConfig/main） */
function 星語大陸檢查() {
  mpInit(); var c = awCfg(), L = [], add = function (v, t, f) { L.push((v ? '✅ ' : '❌ ') + (v ? t : f)); }; add(!!gdSa(), 'GUILD_SA 已設定', '還沒有設定 GUILD_SA'); add(!!c.url, '伺服器網址：' + c.url, '還沒有設定 WORLD_URL，或不是 wss:// 開頭');
  if (gdSa()) try { awPolicy(c, true); add(true, 'Firestore 可以寫入'); } catch (e) { add(false, '', 'Firestore：' + e.message); }
  if (c.url) try { var r = UrlFetchApp.fetch(c.url.replace('wss:', 'https:') + '/health', { muteHttpExceptions: true }), j = parse(r.getContentText()) || {}; add(r.getResponseCode() === 200 && j.ok, '伺服器有回應（' + (j.mode === 'live' ? '正式資料' : '測試資料') + '）', '伺服器沒有回應：' + r.getResponseCode()); if (j.ok) add((j.mode === 'live') === c.live, '伺服器和這裡的模式一致', '模式不一致：這裡是' + (c.live ? '正式' : '測試') + '，主機的 AW_DATA 是' + (j.mode === 'live' ? '正式' : '測試') + '。學院獎勵會讀不到角色資料'); } catch (e) { add(false, '', '連不上伺服器：' + e.message); }
  if (gdSa() && c.url) try { awCall('state'); add(true, 'GM 指令可以使用', ''); } catch (e) { add(false, '', 'GM 指令：' + e.message + '（請確認主機的 AW_ISS）'); }
  if (gdSa()) L.push('伺服器的 AW_ISS 要填：' + gdSa().client_email); L.push('目前是' + (c.live ? '正式開放' : '測試模式，名單：' + (c.testers.join('、') || '（空的，只有老師能進）'))); Logger.log(L.join('\n'));
}
(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { ACTIONS.awTicket = function (b) { return awTicket(b); }; ACTIONS.awClaim = function (b) { return awClaim(b); }; ACTIONS.awAdmin = function (b) { return awAdmin(b); }; } } catch (e) { } })();
