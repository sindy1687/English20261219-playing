/**
 * 星語大陸 Astra World（獨立檔案，排在「星語公會」「星辰多人遊戲」「星語同樂會」下面）
 *
 * 只做一件事：核對星語帳號，簽發一張 2 分鐘有效、只能用一次的入場券給遊戲伺服器驗證。
 * 沒有新的密鑰：沿用公會的 GUILD_SA。不會讀寫錢包、背包或任何現有資料。
 *
 * 指令碼屬性：
 *   WORLD_URL      遊戲伺服器網址，例如 wss://astra-world.onrender.com（沒有設定＝還沒開放）
 *   WORLD_MODE     test（預設，只有老師和測試名單能進）或 live
 *   WORLD_TESTERS  測試名單，學生帳號用逗號分開
 */
function awCfg() { var p = PropertiesService.getScriptProperties(), u = String(p.getProperty('WORLD_URL') || '').trim(); return { url: /^wss:\/\/[\w.-]+(:\d+)?\/?$/.test(u) ? u.replace(/\/$/, '') : '', live: p.getProperty('WORLD_MODE') === 'live', testers: String(p.getProperty('WORLD_TESTERS') || '').split(/[,，、\s]+/).filter(Boolean) }; }
function awSign(c) {
  var sa = gdSa(), now = Math.floor(Date.now() / 1000), enc = function (o) { return Utilities.base64EncodeWebSafe(JSON.stringify(o), Utilities.Charset.UTF_8).replace(/=+$/, ''); };
  c.iss = sa.client_email; c.aud = 'astra-world'; c.iat = now; c.exp = now + 120; c.jti = Utilities.getUuid(); var h = { alg: 'RS256', typ: 'JWT' }; if (sa.private_key_id) h.kid = sa.private_key_id;
  var s = enc(h) + '.' + enc(c); return s + '.' + Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(s, sa.private_key)).replace(/=+$/, '');
}
function awTicket(b) {
  mpInit(); var u = auth(b), c = awCfg(), staff = !!PERMS[u.role]; if (!c.url || !gdSa()) throw new Error('星語大陸還沒有開放。'); if (!staff && !c.live && c.testers.indexOf(u.name) < 0) throw new Error('星語大陸測試中，還沒有開放。');
  if (staff) return { success: true, url: c.url, ticket: awSign({ sub: 't' + ptHash('staff:' + u.name), n: ptStaffN(u.name), ch: 'owl' }) };
  var m = mpMe(b, 1); return { success: true, url: c.url, ticket: awSign({ sub: String(m.uid), n: m.n, ch: m.ch }) }; // mpMe 會檢查老師設定的開放時間
}
/** 檢查：選這個函式按「執行」，看執行紀錄。不會寫入任何資料 */
function 星語大陸檢查() {
  mpInit(); var c = awCfg(), L = [], add = function (v, t, f) { L.push((v ? '✅ ' : '❌ ') + (v ? t : f)); }; add(!!gdSa(), 'GUILD_SA 已設定', '還沒有設定 GUILD_SA'); add(!!c.url, '伺服器網址：' + c.url, '還沒有設定 WORLD_URL，或不是 wss:// 開頭');
  if (c.url) try { var r = UrlFetchApp.fetch(c.url.replace('wss:', 'https:') + '/health', { muteHttpExceptions: true }), j = parse(r.getContentText()) || {}; add(r.getResponseCode() === 200 && j.ok, '伺服器有回應（' + (j.mode === 'live' ? '正式資料' : '測試資料') + '）', '伺服器沒有回應：' + r.getResponseCode()); } catch (e) { add(false, '', '連不上伺服器：' + e.message); }
  if (gdSa()) L.push('伺服器的 AW_ISS 要填：' + gdSa().client_email); L.push('目前是' + (c.live ? '正式開放' : '測試模式，名單：' + (c.testers.join('、') || '（空的，只有老師能進）'))); Logger.log(L.join('\n'));
}
(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) ACTIONS.awTicket = function (b) { return awTicket(b); }; } catch (e) { } })();
