/**
 * 星語通知（全站即時通知與通知紀錄）2026/12/29
 * ---------------------------------------------------------------
 * 後端確認事情真的成立之後（好友邀請存好、信寄出、公告發布、遊戲邀請成立…）才呼叫 ntPush：
 *   Realtime Database  /soc/nt/{星語ID}/{通知編號}   低延遲通知，只有本人能讀，玩家不能寫（規則 firebase/database.rules.json）
 *                      /soc/ntr/{星語ID}/{通知編號}  本人標記已讀（跨裝置同步）；和通知分開放，重送通知不會變回未讀
 *                      /soc/fr/{星語ID}/{好友ID}     好友名單鏡像（名字、頭像），網頁登入後依它監聽每個聊天室
 *   Firestore          notices/{星語ID}/items/{通知編號}  長期紀錄，本人唯讀；全體通知放 notices/all/items
 * 私人訊息不放進 /soc/nt：收件者直接監聽原本的聊天室 /soc/dm（安全規則已驗證好友關係），未讀由 /soc/rd（我讀到哪裡）算出來。
 * 不用新的密鑰：沿用 FB_SECRET 和 GUILD_SA。沒有設定時這個檔案什麼都不做，網站照舊每分鐘同步。
 */
var NT_DAYS = 14, NT_MAX = 100; // 即時層保留天數、每人最多幾則；更早的在 Firestore 查
function ntOn() { return typeof socReady === 'function' && socReady(); }
function ntTxt(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }
function ntTry(f) { for (var i = 0; ; i++) try { return f(); } catch (e) { if (i) { try { PropertiesService.getScriptProperties().setProperty('FB_ERR', new Date().toISOString() + ' 通知：' + String(e.message || e).slice(0, 180)); } catch (x) { } return null; } Utilities.sleep(250); } }
/** Firestore 長期紀錄；同一個編號重送只會覆蓋同一份 */
function ntSave(sids, x) {
  if (typeof gdCall !== 'function' || !gdSa()) return;
  for (var i = 0; i < sids.length; i += 400) (function (L) { ntTry(function () { gdCall(':commit', { writes: L.map(function (s) { return { update: { name: gdDocName('notices/' + s + '/items/' + x.id), fields: gdFields(x) } }; }) }); }); })(sids.slice(i, i + 400));
}
/** 送出通知。to：星語 ID 的陣列，或 '*'（全部玩家）
 *  x：id 唯一編號（重送要用同一個）、t 種類 friend／game／guild／mail／sys、x 內容、n 名稱、s 寄件者 ID、ch 頭像，其他欄位照原樣帶過去 */
function ntPush(to, x) {
  var o = Object.assign({ at: Date.now() }, x); o.x = ntTxt(o.x, 80); o.n = ntTxt(o.n, 24); if (!/^[\w-]{4,60}$/.test(String(o.id || ''))) o.id = 'n-' + uid();
  Object.keys(o).forEach(function (k) { if (o[k] === undefined || o[k] === null) delete o[k]; });
  socDefer(function () {
    if (!ntOn()) return; var all = to === '*', L;
    if (all) { var U = socUsers().U; L = Object.keys(U).map(function (n) { return String(U[n].sid || ''); }); } else L = [].concat(to).map(String);
    L = L.filter(function (s, i) { return /^\d{1,12}$/.test(s) && L.indexOf(s) === i; }); if (!L.length) return;
    var p = {}; L.forEach(function (s) { p['nt/' + s + '/' + o.id] = o; }); ntTry(function () { socFb('patch', '', p); });
    ntSave(all ? ['all'] : L, o);
  });
}
function ntWho(ctx, name) { var p = socProfiles([name], ctx)[0] || {}; return { s: ctx.U[name] ? ctx.U[name].sid : '', n: p.name || '同學', ch: p.ch || '' }; }

/* ---------- 各系統的通知 ---------- */
function ntFriend(ctx, from, to, k) { // k：req 邀請我、acc 接受我
  if (!ctx.U[to]) return; var w = ntWho(ctx, from);
  ntPush([ctx.U[to].sid], Object.assign(w, { id: 'fr-' + uid(), t: 'friend', k: k, x: k === 'acc' ? '接受了你的好友邀請，現在可以聊天了' : '想加你為好友' }));
}
function ntDm(ctx, from, to, m) { // 私人訊息的長期紀錄（即時通知走聊天室本身）
  socDefer(function () { if (!ntOn() || !ctx.U[to]) return; ntSave([ctx.U[to].sid], Object.assign(ntWho(ctx, from), { id: 'dm-' + m.id, t: 'dm', x: ntTxt(m.text, 80), at: m.at })); });
}
function ntMail(m) { // 寄信：m 是 mailObj
  if (m.end && !inRange({ end: m.end })) return; var ctx = m.to === '*' ? null : socUsers();
  ntPush(m.to === '*' ? '*' : mailFbTargets(ctx, m.to), { id: 'ml-' + m.id, t: 'mail', ref: m.id, n: m.fromName || '老師', x: m.title + (m.rewards && m.rewards.length ? '（有獎勵可以領）' : '') });
}
function ntMailDeleted(name, ids) { // 只刪此收件者的歷史副本，不能刪全體共用 notices/all
  socDefer(function () {
    if (!ntOn() || !gdSa()) return; var sid = mailFbSid(socUsers(), name); if (!sid) return;
    var writes = [].concat(ids).filter(function(id){return /^[\w-]{1,60}$/.test(String(id));}).map(function(id){return {delete:gdDocName('notices/' + sid + '/items/ml-' + id)};});
    if (writes.length) ntTry(function(){gdCall(':commit',{writes:writes});});
  });
}
function ntNews(n) { // 公告：已經開始的才通知；修改既有的公告不重複通知
  if (!inRange(n)) return; var to = '*';
  if (n.to !== '*') { var ctx = socUsers(); to = rankRead().filter(function (o) { return ctx.U[o.name] && newsFor(n, o.cls); }).map(function (o) { return ctx.U[o.name].sid; }); }
  ntPush(to, { id: 'nw-' + n.id, t: 'sys', ref: n.id, n: '系統公告', x: n.title });
}
/** 公會：動作成功後才呼叫。b 是玩家送來的內容，收件人一律由伺服器查出來 */
function ntGuild(op, me, b, r) {
  if (['notice', 'invite', 'answer', 'join', 'kick', 'role', 'transfer'].indexOf(op) < 0 || !ntOn()) return;
  var id = 'gd-' + uid(), to = String(b.uid || ''), A = null, x = { id: id, t: 'guild', k: op, s: me.uid }, mine = function () { if (!A) A = gdMyGuild(me); return A.g; };
  if (op === 'notice') { if (b.id || !String(b.text || '').trim()) return; var g = mine(); return ntPush(gdQuery(gdG(A.gid), { from: [{ collectionId: 'members' }], limit: 100 }).map(function (m) { return m._id; }).filter(function (s) { return s !== me.uid; }), Object.assign(x, { n: g.name, x: '公會公告：' + b.text })); }
  if (op === 'join') { if (r.joined || r.already) return; var h = gdRead([gdG(String(b.gid || ''))])[0]; if (h) ntPush([h.leader].concat(h.vice || [], h.elder || []), Object.assign(x, { n: me.cn, x: '申請加入公會「' + h.name + '」' })); return; }
  if (op === 'answer') { var q = mine(); return ntPush([to], Object.assign(x, { n: q.name, x: b.ok === true ? '你的入會申請通過了，歡迎加入！' : '這次沒有通過入會申請' })); }
  var v = mine(), T = { invite: me.cn + ' 邀請你加入公會', kick: '你已經不在公會裡了', role: '你的公會職位有變動', transfer: me.cn + ' 把會長交給你了' }; ntPush([to], Object.assign(x, { n: v.name, x: T[op] }));
}

/* ---------- 好友名單鏡像 ---------- */
function ntFr(ctx, a, b, on) {
  socDefer(function () {
    if (!ntOn() || !ctx.U[a] || !ctx.U[b]) return; var o = {}, sa = ctx.U[a].sid, sb = ctx.U[b].sid, P = on ? socProfiles([a, b], ctx) : [];
    var f = function (s) { var p = P.filter(function (y) { return y.sid === s; })[0]; return p ? { n: p.name, ch: p.ch, lv: p.lv } : null; };
    o['fr/' + sa + '/' + sb] = f(sb); o['fr/' + sb + '/' + sa] = f(sa); ntTry(function () { socFb('patch', '', o); });
  });
}
function ntFrSync(ctx) { // 整份重建（每 6 小時第一次登入、管理員手動同步）
  var F = socFriendRows().filter(function (f) { return f.st === '好友' && ctx.U[f.a] && ctx.U[f.b]; }), P = {}, o = {};
  socProfiles(Object.keys(ctx.U), ctx).forEach(function (p) { P[p.sid] = { n: p.name, ch: p.ch, lv: p.lv }; });
  F.forEach(function (f) { var a = ctx.U[f.a].sid, b = ctx.U[f.b].sid; (o[a] = o[a] || {})[b] = P[b]; (o[b] = o[b] || {})[a] = P[a]; });
  socFb('put', 'fr', o); return F.length;
}
/** 每天整理：即時層只留最近 14 天、每人最多 100 則；Firestore 的紀錄不刪 */
function ntPrune() {
  if (!ntOn()) return 0; var N = socFb('get', 'nt') || {}, R = socFb('get', 'ntr') || {}, cut = Date.now() - NT_DAYS * 864e5, o = {}, n = 0;
  Object.keys(N).forEach(function (s) { var L = Object.keys(N[s] || {}).sort(function (a, b) { return (+N[s][b].at || 0) - (+N[s][a].at || 0); }); L.forEach(function (k, i) { if (i >= NT_MAX || (+N[s][k].at || 0) < cut) { o['nt/' + s + '/' + k] = null; delete N[s][k]; n++; } }); });
  Object.keys(R).forEach(function (s) { Object.keys(R[s] || {}).forEach(function (k) { if (!N[s] || !N[s][k]) o['ntr/' + s + '/' + k] = null; }); });
  if (Object.keys(o).length) socFb('patch', '', o); return n;
}
/** 安裝後在編輯器執行：檢查設定，寫一則測試通知再刪掉（不會通知任何玩家） */
function 通知檢查() {
  if (!ntOn()) { Logger.log('❌ 還沒有設定完成：需要指令碼屬性 FB_SECRET、GUILD_SA，並且「通訊錄即時層」要開啟'); return; }
  try { socFb('put', 'nt/0/check', { t: 'sys', x: '測試', at: Date.now() }); socFb('delete', 'nt/0'); Logger.log('✅ Realtime Database 可以寫入'); } catch (e) { Logger.log('❌ Realtime Database：' + e.message); }
  try { gdCall(':commit', { writes: [{ update: { name: gdDocName('notices/0/items/check'), fields: gdFields({ at: Date.now() }) } }, { delete: gdDocName('notices/0/items/check2') }] }); gdCall(':commit', { writes: [{ delete: gdDocName('notices/0/items/check') }] }); Logger.log('✅ Firestore 可以寫入'); } catch (e) { Logger.log('❌ Firestore：' + e.message); }
  try { Logger.log('✅ 好友名單已同步：' + ntFrSync(socUsers()) + ' 對好友'); } catch (e) { Logger.log('❌ 好友名單：' + e.message); }
  Logger.log('最後記得把 firebase/database.rules.json 和 firebase/firestore.rules 貼到 Firebase 主控台並發布。');
}
