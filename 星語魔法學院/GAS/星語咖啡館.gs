/**
 * 星語魔法咖啡館（獨立檔案，排在「星語公會」「星辰遊樂園」下面）　第三～五階段：雲端存檔、商業街、競賽、活動、排行榜、合作經營
 *
 * 怎麼防止改錢：網頁不傳金額，只傳「第幾步按了什麼」。這裡拿上次的存檔，用和網頁相同的規則重算一遍，
 * 再把結果存進 Firestore。時間以伺服器為準：重算的遊戲時間不能超過實際經過的時間，離線收益也只看伺服器時間。
 *
 * 沒有新的密鑰：沿用公會的 GUILD_SA。網頁不能直接讀寫 Firestore。完全不碰學院錢包。
 *
 * 指令碼屬性（都可以在 GM 管理中心修改，不用手動填）：
 *   CAFE_MODE      test（預設，只有老師和測試名單能進，資料存在 test_cafes）或 live（存在 cafes）
 *   CAFE_TESTERS   測試名單，學生帳號用逗號分開
 *   CAFE_OPEN      0＝暫停開放
 *   CAFE_STREET    0＝關閉商業街
 *   CAFE_RACE      0＝關閉競賽
 *   CAFE_COOP      0＝關閉合作經營
 *   CAFE_EVENTS、CAFE_EVENTS_TEST  活動（正式、測試分開）
 *
 * 集合（測試模式前面加 test_）：
 *   cafes/{uid}                  目前的店：整份存檔（state）＋列表用的店名、等級、咖啡幣
 *   cafes/{uid}/backup/{0～2,r}  每天第一次進入時的備份（輪流三份）、重新開店或 GM 修改前的備份
 *   cafes/{uid}/inbox/{id}       別人買料理、幫忙、送食材，都先放這裡；店主自己收取才會改到店主的存檔
 *   cafes/{uid}/reviews/{訪客}   每位訪客一則評價（ok＝吃過或幫過忙，可以評價）
 *   cafePublic/{uid}             商業街名片
 *   cafeHelp/{日期_uid}          當天互助、購買、贈送的次數
 *   cafeFav/{uid}                收藏的店
 *   cafeCo/{店主_幫手}           合作經營：已經換過獎勵的工作數、加入時間
 *   cafeRooms/{id}               競賽和合作的房間（正本）；網頁看到的是 Realtime Database 的 cafe/{test|live}/rooms，由這裡抄過去
 *   cafeWho/{uid}、cafeCode/{代碼}  玩家在哪個房間、代碼是哪個房間
 *   cafeRank/{週一日期}          上週的排名（結算後固定）和已領獎的人
 * uid 是星語 ID；老師是帳號的雜湊。不存帳號、姓名、信箱。
 */
var CF_BANK = 1200, CF_SLACK = 20, CF_MAX_ACT = 4000; // 最多可以累積幾秒的進度沒送出、時間誤差容許幾秒、一批最多幾個動作
function cfProp(k) { return String(PropertiesService.getScriptProperties().getProperty(k) || ''); }
function cfCfg() { return { live: cfProp('CAFE_MODE') === 'live', open: cfProp('CAFE_OPEN') !== '0', street: cfProp('CAFE_STREET') !== '0', race: cfProp('CAFE_RACE') !== '0', coop: cfProp('CAFE_COOP') !== '0', testers: cfProp('CAFE_TESTERS').split(/[,，、\s]+/).filter(Boolean) }; }
function cfP(c, uid) { return (c.live ? 'cafes/' : 'test_cafes/') + uid; }
function cfFail(code, msg, more) { var o = { success: false, code: code, message: msg }; Object.keys(more || {}).forEach(function (k) { o[k] = more[k]; }); return o; }
function cfStaffId(name) { return 't' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'cafe:' + name, Utilities.Charset.UTF_8).slice(0, 8).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
function cfMe(b, enter, lite) { // 核對身分；enter＝要進入，另外檢查開放設定和老師的班級時間；lite＝定時存檔：星語 ID 用 10 分鐘快取，不用每次讀整張玩家和排行試算表
  var u = auth(b), c = cfCfg(), staff = !!PERMS[u.role], p; if (staff) return { c: c, name: u.name, uid: cfStaffId(u.name), n: '老師', staff: true };
  if (!c.open) throw new Error('咖啡館目前暫停開放，進度都有保留，請晚一點再來。'); if (!c.live && c.testers.indexOf(u.name) < 0) throw new Error('咖啡館測試中，還沒有開放。');
  if (enter && typeof pkRule === 'function') { pkInit(); var no = pkLock(u, pkRule(u), pkRow(u.name), ''); if (no) throw new Error(no); }
  var h = txCache(), hk = 'cf_me_' + u.name, hit = lite && h ? parse(h.get(hk) || '') : null; if (hit && hit.u) return { c: c, name: u.name, uid: hit.u, n: hit.n, staff: false };
  var ctx = socUsers(); p = socProfiles([u.name], ctx)[0]; if (!p || !p.sid) throw new Error('還沒有星語 ID，請先回首頁登入一次。'); var me = { c: c, name: u.name, uid: String(p.sid), n: cleanTxt(p.name, 16), staff: false, ctx: ctx }; if (h) try { h.put(hk, JSON.stringify({ u: me.uid, n: me.n }), 600); } catch (e) { } return me;
}
function cfName(t) { t = String(t || ''); return !(gmNameBad(t) || socFilter(t, socCfg())); }
/** 重算一批進度。d＝資料庫裡的店，S＝它的存檔。回傳空字串，或沒有採用的原因（d、S 可能已經改到一半，呼叫的人要丟掉） */
function cfApply(C, d, S, x, now) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.a) || x.a.length > CF_MAX_ACT || !(x.n >= 0)) return 'bad';
  var sec = x.n * C.cfg.tick; if (sec > d.bank + CF_SLACK) return 'fast'; d.bank = Math.max(0, d.bank - sec);
  S.wall = typeof x.w === 'number' && x.w >= (S.wall || 0) && x.w <= now + 60000 ? Math.floor(x.w) : now; // 報表的日期；離譜的時間改用伺服器時間
  x.a.forEach(function (a) { if (Array.isArray(a) && a[1] === 'rename' && !cfName(a[2])) a[2] = S.name; }); // 不能用的店名：當作沒有改
  try { C.replay(S, x.n, x.a); } catch (e) { return 'bad'; } return '';
}
function cfPack(d, S) { return { v: 1, state: JSON.stringify(S), name: S.name, lv: S.lv, coin: S.coin, rate: S.rate, land: cfRules().land.size(S), days: S.tot.days, sold: S.tot.sold, staff: S.workers.filter(function (w) { return w.k; }).length, n: d.n || '', rev: d.rev, sid: d.sid, k: d.k || 0, psid: d.psid || '', pk: d.pk || 0, op: d.op || '', opR: d.opR || '', card: d.card || '', card2: d.card2 || '', shAt: d.shAt || 0, at: d.at, bank: d.bank, made: d.made, bday: d.bday || '', oid: d.oid || '', off: d.off || '', bad: d.bad || 0, badAt: d.badAt || 0, badWhy: d.badWhy || '', stop: d.stop || '' }; }
function cfBad(d, why, now) { d.bad = (d.bad || 0) + 1; d.badAt = now; d.badWhy = why; }
function cfNew(C, me, now) { return { d: { rev: 0, sid: '', at: now, bank: 0, made: now, n: me.n }, S: C.save.fresh(parseInt(uid().replace(/[^0-9a-f]/gi, '').slice(0, 8), 16) || now % 4294967296) }; }
/* 商業街名片：內容有變才寫。訪客的評價（rs、rn）也在同一份文件，所以只更新自己的欄位 */
function cfCard(C, S, d) { return { name: S.name, lv: S.lv, rate: Math.round(S.rate * 10) / 10, land: C.land.size(S), deco: C.econ.deco(S), n: d.n || '', wall: S.skin.wall }; }
function cfShow(T, C, c, uid, S, d, now, pub) { // pub：undefined＝已經有名片；null＝還沒有
  var o = cfCard(C, S, d), s = JSON.stringify(o), w = cfWeek(now), W = {}; if (pub === undefined && s === d.card && S.day.st !== 'closed' && now - (d.shAt || 0) < 600000) return; C.econ.span(S, 'week').forEach(function (x) { W[x[0]] = x[1].inc; });
  o.wk = w; o.inc = W[w] || 0; o.pinc = W[cfWeek(now - 6048e5)] || 0; o.exp = S.exp; w = o.inc + '/' + o.exp + '/' + o.pinc; if (pub === undefined && w === d.card2 && s === d.card) return; d.card = s; d.card2 = w; d.shAt = now; o.at = now; /* 排行榜的數字最多 10 分鐘更新一次 */ if (pub === null) { o.vis = true; o.rs = 0; o.rn = 0; T.set(cfC(c, 'cafePublic') + '/' + uid, o); } else T.update(cfC(c, 'cafePublic') + '/' + uid, o);
}
function cfC(c, name) { return (c.live ? '' : 'test_') + name; }
function cfWeek(ms) { var t = new Date(ms + 288e5); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); } // 這一週星期一的日期（台灣時間）
function cfEvents(c) { return parse(cfProp(c.live ? 'CAFE_EVENTS' : 'CAFE_EVENTS_TEST')) || []; }
function cfEvNow(c, now) { return cfEvents(c).filter(function (e) { return e.to > now - 2592e5 && e.from < now + 6048e5; }); } // 放進玩家存檔的：一週內會開始，到結束後三天（還能領獎）
function cfDay(ms) { return Math.floor((ms + 288e5) / 864e5); }

/** 進入：補算還沒送到的進度 → 離線收益 → 開新的營業場次（舊的分頁或裝置會停止） */
function cfOpen(b) {
  var me = cfMe(b, 1), C = cfRules(), P = cfP(me.c, me.uid), oid = String(b.oid || '').slice(0, 40), sid = uid();
  var out = gdRun(function (T) {
    var now = Date.now(), G = T.get([P, cfC(me.c, 'cafePublic') + '/' + me.uid]), d = G[0], S, made = !d, lost = '', built = '', gone = 0, off = null, L = Array.isArray(b.pend) ? b.pend.slice(0, 2) : [], i, x, y;
    if (d && d.stop) return { fail: cfFail('stop', '這間咖啡館目前被暫停：' + d.stop + '。請找老師。') };
    if (d && oid && d.oid === oid) return { d: d, state: d.state, off: parse(d.off), lost: '' }; // 上次的回應沒有送到：回傳同一個結果
    if (d) S = C.save.load(d.state); else { x = cfNew(C, me, now); d = x.d; S = x.S; }
    if (!made) {
      d.bank = Math.min(CF_BANK, d.bank + Math.max(0, now - d.at) / 1000);
      for (i = 0; i < L.length; i++) { // 每一批都先在副本上算，成功才採用
        x = L[i] || {}; if (x.sid && x.sid === d.psid && x.k <= d.pk) continue; /* 上次進入時已經補算過 */ if (x.sid !== d.sid) { lost = 'sid'; break; } if (x.k <= (d.k || 0)) continue; if (x.k !== (d.k || 0) + 1) { lost = 'bad'; break; }
        y = { d: Object.assign({}, d), S: C.save.load(JSON.stringify(S)) }; lost = cfApply(C, y.d, y.S, x, now); if (lost) { cfBad(d, lost, now); break; } d = y.d; S = y.S; d.k = x.k; gone += x.n * C.cfg.tick;
      }
      if (d.bday !== String(cfDay(now))) { d.bday = String(cfDay(now)); T.set(P + '/backup/' + cfDay(now) % 3, { state: JSON.stringify(S), at: now, lv: S.lv, coin: S.coin, why: '每日備份' }); }
      x = (now - d.at) / 1000 - gone; S.wall = now; var lot = S.land && S.land.work && S.land.work.id; if (C.land.pass(S, x)) built = C.land.name(S, lot); C.shop.pass(S, x); /* 施工時間用伺服器時間算 */ if (x >= C.cfg.off.min) { off = C.offline.apply(S, x); off.asked = Math.min(x, C.cfg.off.max) - 1; }
    } else S.wall = now;
    d.psid = d.sid; d.pk = d.k || 0; d.k = 0; d.op = ''; d.opR = ''; d.rev++; d.sid = sid; d.at = now; d.bank = 0; d.n = me.n; d.oid = oid; d.off = off ? JSON.stringify(off) : ''; C.event.put(S, cfEvNow(me.c, now)); cfShow(T, C, me.c, me.uid, S, d, now, G[1]); var w = cfPack(d, S); T.set(P, w); return { d: d, state: w.state, off: off, lost: lost, made: made, built: built };
  });
  if (out.fail) return out.fail; var mail = false; try { mail = me.c.street && gdQuery(P, { from: [{ collectionId: 'inbox' }], limit: 1 }).length > 0; } catch (e) { }
  return { success: true, rv: C.cfg.rules, mail: mail, street: me.c.street, race: me.c.race, coop: me.c.coop, state: out.state, sid: out.d.sid, now: Date.now(), off: out.off, lost: out.lost, built: out.built || '', made: !!out.made, live: me.c.live };
}
/** 營業中每隔幾分鐘送一批。每批有編號 k，做過的編號不會再做，所以重送不會算兩次。中間就算有商業街的收入入帳（別的動作改了存檔），也是接在後面重算 */
function cfSync(b) {
  var me = cfMe(b, 0, 1), C = cfRules(), P = cfP(me.c, me.uid), x = b.x || {};
  return gdRun(function (T) {
    var now = Date.now(), d = T.get([P])[0], S, y, why, h, t; if (!d) return cfFail('sid', '找不到咖啡館，請重新進入。'); if (d.stop) return cfFail('stop', '這間咖啡館目前被暫停：' + d.stop + '。請找老師。');
    if (!x.sid || x.sid !== d.sid) return cfFail('sid', '咖啡館已經在別的地方打開，或老師剛調整過。'); if (x.k <= (d.k || 0)) return { success: true, dup: true, k: x.k, now: now }; if (x.k !== (d.k || 0) + 1) return cfFail('sid', '進度順序不對，請重新進入。');
    y = Object.assign({}, d); y.bank = Math.min(CF_BANK, d.bank + Math.max(0, now - d.at) / 1000); S = C.save.load(d.state); why = cfApply(C, y, S, x, now);
    if (why) { cfBad(d, why, now); T.update(P, { bad: d.bad, badAt: now, badWhy: why, rev: d.rev + 1, k: x.k }); return { success: true, reject: why, state: d.state, now: now }; }
    y.rev++; y.k = x.k; y.at = now; C.event.put(S, cfEvNow(me.c, now)); cfShow(T, C, me.c, me.uid, S, y, now); t = cfPack(y, S); h = C.hash(S); T.set(P, t); h = { success: true, now: now, h: h }; if (h.h !== x.h) h.state = t.state; return h;
  });
}
function cfReset(b) { // 測試模式：玩家自己重新開店
  var me = cfMe(b), C = cfRules(), P = cfP(me.c, me.uid); if (me.c.live) throw new Error('正式開放後不能重新開店'); gdRun(function (T) { var now = Date.now(), d = T.get([P])[0], x; if (d && d.stop) throw new Error('這間咖啡館目前被暫停'); if (d) T.set(P + '/backup/r', { state: d.state, at: now, lv: d.lv, coin: d.coin, why: '玩家重新開店' }); x = cfNew(C, me, now); x.d.rev = d ? d.rev + 1 : 1; T.set(P, cfPack(x.d, x.S)); }); return { success: true };
}
function cafeAct(b) {
  if (b && b.op === 'ver') return { success: true, ver: cfRules().cfg.rules }; // 版本查詢：不用登入，只回規則版本
  if (typeof gdSa !== 'function' || !gdSa()) return cfFail('setup', '咖啡館的雲端還沒有設定完成'); var op = String(b.op || '');
  try { if (op === 'open') return cfOpen(b); if (op === 'sync') return cfSync(b); if (op === 'reset') return cfReset(b); if (Object.prototype.hasOwnProperty.call(CF_ST, op)) { var me = cfMe(b); if (!me.c.street) throw new Error('商業街目前關閉中'); return CF_ST[op](b, me); } if (Object.prototype.hasOwnProperty.call(CF_RACE, op)) return CF_RACE[op](b, cfMe(b)); if (Object.prototype.hasOwnProperty.call(CF_COOP, op)) return CF_COOP[op](b, cfMe(b)); } catch (e) { if (e.gdRetry) return cfFail('busy', '現在比較多人使用，請再試一次。'); throw e; } throw new Error('沒有這個功能');
}

/* ---------- 商業街 ----------
 * 誰都不能直接改別人的店：買料理、幫忙、送食材只會在對方的信箱（inbox）放一筆，對方收取時才入帳。
 * 改自己存檔的動作都經過 cfOp：核對場次、同一個 oid 只做一次、一次交易寫完。 */
function cfOp(b, me, paths, fn) {
  var C = cfRules(), P = cfP(me.c, me.uid), oid = String(b.oid || ''); if (!/^[\w-]{8,40}$/.test(oid)) throw new Error('請重新整理網頁');
  return gdRun(function (T) {
    var now = Date.now(), Q = T.get([P].concat(paths)), d = Q.shift(), S, r; if (!d || !b.sid || d.sid !== b.sid) return cfFail('sid', '咖啡館已經在別的地方打開，或老師剛調整過。'); if (d.stop) return cfFail('stop', '這間咖啡館目前被暫停：' + d.stop + '。請找老師。'); if (d.op === oid) return { success: true, state: d.state, r: parse(d.opR) };
    S = C.save.load(d.state); r = fn(T, S, Q, now, C); d.op = oid; d.opR = JSON.stringify(r); d.rev++; r = cfPack(d, S); T.set(P, r); return { success: true, state: r.state, r: parse(d.opR) };
  });
}
function cfTo(b, me) { var id = String(b.to || ''); if (!/^[A-Za-z0-9]{3,40}$/.test(id)) throw new Error('找不到這間店'); if (id === me.uid) throw new Error('這是你自己的店'); var a = me.ctx && me.ctx.S[id]; if (a && socBlocked(socBlocks(), me.name, a)) throw new Error('不能和這位玩家互動'); return id; }
function cfFriends(me) { var o = {}; if (!me.ctx) return o; socFriendRows().forEach(function (f) { var x = f.st !== '好友' ? '' : f.a === me.name ? f.b : f.b === me.name ? f.a : ''; if (x && me.ctx.U[x]) o[me.ctx.U[x].sid] = 1; }); return o; }
function cfList(c, drop) { // 最近營業的 300 間，快取 60 秒
  var k = 'cf_list_' + (c.live ? 1 : 0), h = txCache(), hit = h && !drop && h.get(k), L = hit && parse(hit); if (L) return L; L = gdQuery('', gdQ(cfC(c, 'cafePublic'), 'at', true, 300)).filter(function (x) { return x.vis !== false && !x.stop; }).map(function (x) { return { u: x._id, name: x.name, lv: x.lv, rate: x.rate, land: x.land, deco: x.deco, n: x.n, wall: x.wall, at: x.at, rn: x.rn || 0, s: x.rn ? Math.round(x.rs / x.rn * 10) / 10 : 0 }; });
  if (h) try { h.put(k, JSON.stringify(L), 60); } catch (e) { } return L;
}
function cfDayP(c, uid, now) { return cfC(c, 'cafeHelp') + '/' + new Date(now + 288e5).toISOString().slice(0, 10) + '_' + uid; }
function cfAge(name) { var r = rows('user').filter(function (x) { return String(x[0]) === name; })[0], t = r && r[5] ? +new Date(r[5]) : 0; return t ? (Date.now() - t) / 864e5 : 1e9; } // 帳號建立幾天；很舊的帳號沒有紀錄
/* 幫忙有沒有獎勵；回傳沒有的原因 */
function cfHelpNo(C, me, lv, pub, my, his, to) {
  var R = C.cfg.street; if (lv < R.lv) return '你的店鋪要 ' + R.lv + ' 級，幫忙才有獎勵'; if (pub.lv < R.lv) return '這間店還沒有 ' + R.lv + ' 級，幫忙沒有獎勵'; if (!me.staff && cfAge(me.name) < R.age) return '帳號建立滿 ' + R.age + ' 天後，幫忙才有獎勵';
  if (((my && my.help) || 0) >= R.day) return '今天的 ' + R.day + ' 次幫忙獎勵已經領完了'; if ((my && my.who || []).indexOf(to) >= 0 || (his && his.who || []).indexOf(me.uid) >= 0) return '你們今天已經互相幫忙過了'; return '';
}
function cfVisit(id, me) { var c = txCache(), v = parse(c && c.get('cf_v_' + String(id || '').slice(0, 40)) || ''); if (!v || v.u !== me.uid) throw new Error('參觀時間太久了，請重新進入這間店'); return v; }
function cfPubOk(p) { if (!p) throw new Error('找不到這間店'); if (p.vis === false) throw new Error('這間店目前不開放參觀'); if (p.stop) throw new Error('這間店目前暫停營業'); return p; }
function cfMail(T, c, to, o) { o.at = Date.now(); T.set(cfP(c, to) + '/inbox/' + o.at + '-' + uid(), o); }
var CF_ST = {
  street: function (b, me) {
    var c = me.c, f = cfFriends(me), B = me.ctx ? socBlocks() : [], X = gdRead([cfC(c, 'cafeFav') + '/' + me.uid, cfC(c, 'cafePublic') + '/' + me.uid, cfDayP(c, me.uid, Date.now())]), fav = X[0] && X[0].l || [], p = X[1] || {}, d = X[2] || {};
    var L = cfList(c).filter(function (x) { var a = me.ctx && me.ctx.S[x.u]; return x.u !== me.uid && !(a && socBlocked(B, me.name, a)); }).map(function (x) { if (f[x.u]) x.f = 1; if (fav.indexOf(x.u) >= 0) x.v = 1; return x; });
    return { success: true, list: L, me: { vis: p.vis !== false, rn: p.rn || 0, s: p.rn ? Math.round(p.rs / p.rn * 10) / 10 : 0 }, day: { help: d.help || 0, dine: d.dine || 0, gift: d.gift || 0 } };
  },
  visit: function (b, me) {
    var to = cfTo(b, me), c = me.c, now = Date.now(), X = gdRead([cfP(c, to), cfC(c, 'cafePublic') + '/' + to, cfP(c, to) + '/reviews/' + me.uid, cfDayP(c, me.uid, now), cfDayP(c, to, now), cfP(c, me.uid), cfC(c, 'cafeFav') + '/' + me.uid]), p = cfPubOk(X[1]), C, S, V, id = uid() + uid(), rv; if (!X[0] || !X[5]) throw new Error('找不到這間店');
    C = cfRules(); S = C.save.load(X[0].state); V = JSON.stringify(C.street.visit(S, parseInt(uid().slice(0, 8), 16) || 1)); try { txCache().put('cf_v_' + id, JSON.stringify({ u: me.uid, o: to, t: now, s: V }), 3600); } catch (e) { id = ''; } // 店太大存不進快取：可以參觀，不能互動
    rv = gdQuery(cfP(c, to), gdQ('reviews', 'rt', true, 20)).map(function (x) { return { n: x.n, s: x.s, w: x.w, t: x.rt }; });
    return { success: true, vid: id, state: V, u: to, n: p.n, name: p.name, lv: p.lv, rn: p.rn || 0, s: p.rn ? Math.round(p.rs / p.rn * 10) / 10 : 0, rev: rv, my: X[2] ? { ok: !!X[2].ok, s: X[2].s || 0, w: X[2].w || 0 } : { ok: false, s: 0, w: 0 }, no: cfHelpNo(C, me, X[5].lv, p, X[3], X[4], to), f: !!cfFriends(me)[to], v: (X[6] && X[6].l || []).indexOf(to) >= 0, dine: X[3] && X[3].dine || 0 };
  },
  help: function (b, me) { // 重算訪客在店裡做了什麼，真的做滿才給獎勵
    var v = cfVisit(b.vid, me), C = cfRules(), c = me.c, now0 = Date.now(), to = v.o, n = b.n, a = b.a, V; cfTo({ to: to }, me);
    if (!Array.isArray(a) || a.length > 500 || !(n >= 0) || n > 36000 || n * C.cfg.tick > (now0 - v.t) / 1000 + CF_SLACK || !a.every(function (x) { return Array.isArray(x) && C.street.may(x.slice(1)); })) { gdRun(function (T) { var p = cfP(c, me.uid), d = T.get([p])[0]; if (d) T.update(p, { bad: (d.bad || 0) + 1, badAt: now0, badWhy: 'help' }); }); throw new Error('幫忙的紀錄不正確，請重新進入這間店'); } V = C.save.load(v.s); C.replay(V, n, a); if (V.help < C.cfg.street.need) throw new Error('還沒做滿 ' + C.cfg.street.need + ' 件工作');
    return cfOp(b, me, [cfC(c, 'cafePublic') + '/' + to, cfDayP(c, me.uid, now0), cfDayP(c, to, now0), cfP(c, to) + '/reviews/' + me.uid], function (T, S, Q, now) {
      var R = C.cfg.street, p = cfPubOk(Q[0]), my = Q[1] || {}, no = cfHelpNo(C, me, S.lv, p, my, Q[2], to), rv = Q[3] || {}; rv.ok = true; T.set(cfP(c, to) + '/reviews/' + me.uid, rv); S.tot.mate = (S.tot.mate || 0) + 1; if (no) return { coin: 0, no: no };
      if (!C.street.earn(S, R.me, C.econ.tx(S, 'help'), 'help')) throw new Error('獎勵沒有入帳'); my.help = (my.help || 0) + 1; my.who = (my.who || []).concat(to); my.at = now; T.set(cfDayP(c, me.uid, now0), my); cfMail(T, c, to, { k: 'help', n: me.n, coin: R.owner }); return { coin: R.me, no: '' };
    });
  },
  dine: function (b, me) {
    var v = cfVisit(b.vid, me), C = cfRules(), c = me.c, now0 = Date.now(), to = v.o, d = String(b.dish || ''); cfTo({ to: to }, me); if (!Object.prototype.hasOwnProperty.call(C.dish, d) || parse(v.s).menu.indexOf(d) < 0) throw new Error('這間店沒有賣這道料理');
    return cfOp(b, me, [cfC(c, 'cafePublic') + '/' + to, cfDayP(c, me.uid, now0), cfP(c, to) + '/reviews/' + me.uid], function (T, S, Q, now) {
      cfPubOk(Q[0]); var my = Q[1] || {}, rv = Q[2] || {}, e; if ((my.dine || 0) >= C.cfg.street.dine) throw new Error('今天已經買了 ' + C.cfg.street.dine + ' 份，明天再來吧'); e = C.street.dine(S, d, C.econ.tx(S, 'dine')); if (e) throw new Error(e); my.dine = (my.dine || 0) + 1; my.at = now; T.set(cfDayP(c, me.uid, now0), my); rv.ok = true; T.set(cfP(c, to) + '/reviews/' + me.uid, rv);
      cfMail(T, c, to, { k: 'dine', n: me.n, dish: d, coin: C.street.cut(d) }); return { dish: d, coin: C.street.price(d), exp: C.econ.gain(S, d), left: C.cfg.street.dine - my.dine };
    });
  },
  rate: function (b, me) { // 吃過或幫過忙才能評價；再評一次就是修改
    var to = cfTo(b, me), C = cfRules(), c = me.c, s = Math.floor(+b.s), w = Math.floor(+b.w), pp = cfC(c, 'cafePublic') + '/' + to, rp = cfP(c, to) + '/reviews/' + me.uid; if (!(s >= 1 && s <= 5) || !(w >= 0 && w < C.cfg.street.say.length)) throw new Error('請選擇星數和一句話');
    var r = gdRun(function (T) { var Q = T.get([pp, rp]), p = cfPubOk(Q[0]), o = Q[1]; if (!o || !o.ok) throw new Error('先買一份料理或幫忙一次，才能評價'); var rs = (p.rs || 0) - (o.s || 0) + s, rn = (p.rn || 0) + (o.s ? 0 : 1); T.update(pp, { rs: rs, rn: rn }); T.set(rp, { ok: true, s: s, w: w, n: me.n, rt: Date.now() }); return { rn: rn, s: Math.round(rs / rn * 10) / 10 }; }); cfList(c, true); return { success: true, rn: r.rn, s: r.s };
  },
  fav: function (b, me) { var to = cfTo(b, me), P = cfC(me.c, 'cafeFav') + '/' + me.uid, mx = cfRules().cfg.street.fav; gdRun(function (T) { var o = T.get([P])[0], L = (o && o.l || []).filter(function (x) { return x !== to; }); if (b.on === true) { if (L.length >= mx) throw new Error('最多收藏 ' + mx + ' 間店'); L.push(to); } T.set(P, { l: L }); }); return { success: true }; },
  vis: function (b, me) { gdRun(function (T) { T.update(cfC(me.c, 'cafePublic') + '/' + me.uid, { vis: b.on === true }); }); cfList(me.c, true); return { success: true }; },
  gift: function (b, me) { // 只能送好友；先從自己的背包扣掉，再放進對方信箱
    var to = cfTo(b, me), C = cfRules(), c = me.c, R = C.cfg.street, now0 = Date.now(), k = String(b.ing || ''), n = Math.floor(+b.q); if (!cfFriends(me)[to]) throw new Error('只能送食材給星語通訊錄的好友'); if (!Object.prototype.hasOwnProperty.call(C.ing, k) || !(n >= 1 && n <= R.giftMax)) throw new Error('一次可以送 1～' + R.giftMax + ' 份');
    return cfOp(b, me, [cfC(c, 'cafePublic') + '/' + to, cfDayP(c, me.uid, now0), cfDayP(c, to, now0)], function (T, S, Q, now) {
      var my = Q[1] || {}, his = Q[2] || {}, v; if (!Q[0] || Q[0].stop) throw new Error('對方還沒有開咖啡館'); if ((my.gift || 0) >= R.gift) throw new Error('今天已經送了 ' + R.gift + ' 次，明天再送吧'); if ((his.got || 0) >= R.giftGet) throw new Error('對方今天收到的禮物已經滿了'); v = C.street.send(S, k, n); if (v < 0) throw new Error('你的' + C.ing[k].name + '不夠');
      my.gift = (my.gift || 0) + 1; my.at = now; his.got = (his.got || 0) + 1; T.set(cfDayP(c, me.uid, now0), my); T.set(cfDayP(c, to, now0), his); cfMail(T, c, to, { k: 'gift', n: me.n, from: me.uid, ing: k, q: n, c: v }); return { ing: k, q: n, left: R.gift - my.gift };
    });
  },
  inbox: function (b, me) { return { success: true, list: gdQuery(cfP(me.c, me.uid), gdQ('inbox', 'at', true, 50)).map(function (x) { return { id: x._id, k: x.k, n: x.n, at: x.at, coin: x.coin || 0, dish: x.dish || '', ing: x.ing || '', q: x.q || 0 }; }) }; },
  take: function (b, me) { // 收取：最舊的 20 筆，或指定的一筆。食材放不下就留在信箱
    var P = cfP(me.c, me.uid) + '/inbox', one = String(b.id || ''); if (one && !/^[\w-]{10,40}$/.test(one)) throw new Error('找不到這封信');
    return cfOp(b, me, one ? [P + '/' + one] : [], function (T, S, Q, now, C) {
      var L = one ? Q[0] ? [Object.assign({ _id: one }, Q[0])] : [] : T.query(cfP(me.c, me.uid), gdQ('inbox', 'at', false, 20)), r = { n: 0, coin: 0, ing: {}, full: 0, more: !one && L.length === 20 }; if (one && !L.length) throw new Error('這封信已經收過了');
      L.forEach(function (x) { if (x.ing) { if (!C.street.get(S, x.ing, x.q, x.c || 0)) { r.full++; return; } r.ing[x.ing] = (r.ing[x.ing] || 0) + x.q; } if (x.coin) { if (!C.street.earn(S, x.coin, 'in-' + x._id, x.k === 'dine' ? 'royal' : 'help')) return; r.coin += x.coin; } r.n++; T.del(P + '/' + x._id); }); return r;
    });
  },
  refuse: function (b, me) { // 婉拒禮物：退回給送的人
    var P = cfP(me.c, me.uid) + '/inbox/' + String(b.id || ''); if (!/^[\w-]{10,40}$/.test(String(b.id || ''))) throw new Error('找不到這封信'); gdRun(function (T) { var x = T.get([P])[0]; if (!x) throw new Error('這封信已經收過了'); if (x.k !== 'gift') throw new Error('只有好友送的食材可以退回'); T.del(P); cfMail(T, me.c, x.from, { k: 'back', n: me.n, ing: x.ing, q: x.q, c: x.c }); }); return { success: true };
  }
};

/* ---------- 競賽、排行榜 ----------
 * 競賽：雲端發同一個種子給房間裡的每個人，各自在自己的裝置上經營同一間店；時間到把動作交上來，雲端重算分數，全部交齊（或逾時）才排名發獎。
 * 正本在 Firestore，加入、開始、交成績、結算都是交易，不用全站共用的鎖。RTDB 只給畫面用：成員、準備、連線、進行中的分數（只供參考，不影響名次）。 */
var CF_AZ = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function cfRoot(c) { return 'cafe/' + (c.live ? 'live' : 'test'); }
function cfRid(id) { id = String(id || ''); if (!/^[a-z0-9]{8,40}$/i.test(id)) throw new Error('找不到這個房間'); return id; }
function cfRoomP(c, id) { return cfC(c, 'cafeRooms') + '/' + id; }
function cfWhoP(c, u) { return cfC(c, 'cafeWho') + '/' + u; }
function cfSeats(r) { return Object.keys(r.seats).sort(function (a, b) { return r.seats[a].no - r.seats[b].no; }); }
/** 把房間正本抄到 RTDB。抄完再確認一次版本，避免兩個人同時動作時留下舊的 */
function cfCopy(c, id, gone) {
  for (var i = 0; i < 3; i++) {
    var r = gdRead([cfRoomP(c, id)])[0], o = {}, B = 'rooms/' + id; if (!r) { o[B] = null; mpFb('patch', '', o, '', cfRoot(c)); return null; }
    o[B + '/meta'] = { rev: r.rev, host: r.host, code: r.code, kind: r.kind, sec: r.sec, type: r.type, st: r.st, no: r.no, seed: r.st === 'wait' ? null : r.seed, start: r.start || null, end: r.end || null, res: r.st === 'done' ? JSON.stringify(r.res) : null };
    cfSeats(r).forEach(function (u) { var s = r.seats[u], q = B + '/players/' + u + '/'; o[q + 'n'] = s.n; o[q + 'shop'] = s.shop; o[q + 'lv'] = s.lv; o[q + 'no'] = s.no; o[q + 'fin'] = r.fin && r.fin[u] ? true : null; o[q + 'role'] = s.role || null; if (r.fresh) { o[q + 'ready'] = null; o[q + 'live'] = null; } });
    (gone || []).forEach(function (u) { if (!r.seats[u]) o[B + '/players/' + u] = null; }); mpFb('patch', '', o, '', cfRoot(c)); var v = gdRead([cfRoomP(c, id)])[0]; if (v && v.rev === r.rev) return r;
  }
  return r;
}
function cfOut(T, c, r, u) { // 從等待中或已結束的房間移除；回傳房間還在不在
  delete r.seats[u]; T.del(cfWhoP(c, u)); var L = cfSeats(r); r.rev++; if (!L.length) { T.del(cfRoomP(c, r.id)); T.del(cfC(c, 'cafeCode') + '/' + r.code); return false; } if (r.host === u) r.host = L[0]; r.up = Date.now(); T.set(cfRoomP(c, r.id), r); return true;
}
/** 結算：名次、獎勵、週積分。只會在 st 從 play 變成 done 的那一次交易執行 */
function cfSettle(T, C, c, r, ctx, now) {
  var R = C.cfg.race, L = cfSeats(r), D = T.get(L.map(function (u) { return cfDayP(c, u, r.start); }).concat(L.map(function (u) { return cfC(c, 'cafePublic') + '/' + u; }))), n = L.length, wk = cfWeek(r.start), S = C.cfg.street;
  var ok = L.filter(function (u) { return r.fin[u] && !r.fin[u].out && r.fin[u].score > 0; }), res = L.map(function (u) { var f = r.fin[u] || { out: 1 }; return { u: u, n: r.seats[u].n, shop: r.seats[u].shop, score: f.out ? 0 : f.score, sold: f.sold || 0, fail: f.fail || 0, sat: f.sat || 0, inc: f.inc || 0, out: f.out ? 1 : 0, at: f.at || now }; });
  res.sort(function (a, b) { return a.out - b.out || b.score - a.score || a.fail - b.fail || r.seats[a.u].no - r.seats[b.u].no; }); res.forEach(function (x, i) { x.rk = i && !x.out && x.score === res[i - 1].score && x.fail === res[i - 1].fail && !res[i - 1].out ? res[i - 1].rk : i + 1; });
  res.forEach(function (x) {
    var i = L.indexOf(x.u), my = D[i] || {}, p = D[n + i], who = my.vs || {}, a = ctx && ctx.S[x.u], st = /^t[0-9a-f]{16}$/.test(x.u); x.coin = 0; x.pts = 0; delete x.at;
    x.no = x.out ? '沒有完成比賽' : ok.indexOf(x.u) < 0 ? '沒有得分' : ok.length < 2 ? '至少要有兩個人完成' : !p || p.lv < S.lv ? '店鋪要 ' + S.lv + ' 級才有獎勵' : !st && cfAge(a) < S.age ? '帳號建立滿 ' + S.age + ' 天後才有獎勵' : (my.race || 0) >= R.day ? '今天的 ' + R.day + ' 場獎勵已經領完了' : ok.every(function (o) { return o === x.u || (who[o] || 0) >= R.pair; }) ? '今天和這些對手的獎勵場次已滿' : '';
    if (!x.no) { x.coin = R.coin[x.rk - 1] || 0; x.pts = R.pts[x.rk - 1] || 0; my.race = (my.race || 0) + 1; ok.forEach(function (o) { if (o !== x.u) who[o] = (who[o] || 0) + 1; }); my.vs = who; my.at = now; T.set(cfDayP(c, x.u, r.start), my); cfMail(T, c, x.u, { k: 'race', n: '競賽第 ' + x.rk + ' 名', coin: x.coin }); var o = p.rw === wk ? { rp: (p.rp || 0) + x.pts } : { rw: wk, rp: x.pts, prw: p.rw || '', prp: p.rp || 0 }; T.update(cfC(c, 'cafePublic') + '/' + x.u, o); }
  });
  r.st = 'done'; r.res = res; r.rev++; r.up = now; return res;
}
function cfSweep(c) { // 清掉放太久的房間（最多 5 分鐘做一次）
  var h = txCache(), k = 'cf_sweep_' + (c.live ? 1 : 0), now = Date.now(); if (h && h.get(k)) return; if (h) h.put(k, '1', 300); gdQuery('', gdQ(cfC(c, 'cafeRooms'), 'up', false, 10)).forEach(function (x) { if (now - x.up > (x.st === 'wait' ? 36e5 : 72e5)) cfKill(c, x._id); });
}
function cfKill(c, id) { gdRun(function (T) { var r = T.get([cfRoomP(c, id)])[0], L; if (!r) return; L = cfSeats(r); var W = T.get(L.map(function (u) { return cfWhoP(c, u); })); T.del(cfRoomP(c, id)); T.del(cfC(c, 'cafeCode') + '/' + r.code); L.forEach(function (u, i) { if (W[i] && W[i].room === id) T.del(cfWhoP(c, u)); }); }); cfCopy(c, id); }
function cfRoomOf(T, c, me, id, coop) { var r = T.get([cfRoomP(c, cfRid(id))])[0]; if (!r || (r.kind === 'coop') !== !!coop) throw new Error('這個房間已經關閉'); if (!r.seats[me.uid]) throw new Error('你不在這個房間裡'); return r; }
function cfNeed(me, coop) { if (coop ? !me.c.coop : !me.c.race) throw new Error((coop ? '合作經營' : '競賽') + '目前關閉中'); if (typeof mpReady !== 'function' || !mpReady()) throw new Error('多人房間要先安裝「星辰多人遊戲」和 Firebase 登入'); }
/** 加入：同時檢查人數、封鎖、還有沒有別的比賽 */
function cfJoin(c, me, id, make, must, coop) {
  var C = cfRules(), B = me.ctx ? socBlocks() : [], left = null, out; if (coop && !id) cfMine(c, me); out = gdRun(function (T) {
    var now = Date.now(); left = null; var Q = T.get([cfWhoP(c, me.uid), cfC(c, 'cafePublic') + '/' + me.uid].concat(id ? [cfRoomP(c, id)] : [cfC(c, 'cafeCode') + '/' + make.code])), w = Q[0], p = Q[1], r = id ? Q[2] : make, o = w && w.room !== r.id ? T.get([cfRoomP(c, w.room)])[0] : null; if (!p) throw new Error('請先開自己的咖啡館'); if (p.stop) throw new Error('你的咖啡館目前被暫停'); if (!id && Q[2]) { var e = new Error('房間代碼重複'); e.gdRetry = true; make.code = cfCode(); throw e; }
    if (!r) throw new Error('這個房間已經關閉'); if ((r.kind === 'coop') !== !!coop) throw new Error(must === 'quick' ? 'next' : coop ? '這是競賽的房間，請到「競賽」加入' : '這是合作經營的房間，請到「好友 → 合作經營」加入'); if (r.ban && r.ban[me.uid]) throw new Error('店主已經把你移出這個房間'); if (o && o.kind === 'coop' && o.host === me.uid) throw new Error('你正在開放別人合作經營，請先結束合作'); if (o && o.seats[me.uid]) { if (o.st === 'play' && !(o.fin || {})[me.uid] && now < o.end + C.cfg.race.late * 1000) throw new Error('你還有一場進行中的比賽'); if (o.st !== 'play') { cfOut(T, c, o, me.uid); left = o.id; } }
    if (!r.seats[me.uid]) { if (r.st !== 'wait') throw new Error(must === 'quick' ? 'next' : '這個房間已經開始比賽了'); var L = cfSeats(r); if (L.length >= C.cfg.race.max) throw new Error(must === 'quick' ? 'next' : '這個房間已經滿了'); if (me.ctx && L.some(function (u) { var a = me.ctx.S[u]; return a && socBlocked(B, me.name, a); })) throw new Error(must === 'quick' ? 'next' : '沒辦法加入這個房間'); r.seats[me.uid] = { n: me.n, shop: p.name, lv: p.lv, no: L.length ? r.seats[L[L.length - 1]].no + 1 : 0 }; if (coop) r.seats[me.uid].role = L.length ? 'staff' : 'host'; if (coop && L.length) { var kp = cfC(c, 'cafeCo') + '/' + r.host + '_' + me.uid, kq = T.get([kp, cfP(c, r.host)]), kd = kq[0] || {}, kn = kq[1] ? cfCo(kq[1], me.uid) : 0; T.set(kp, { paid: Math.min(kd.paid || 0, kn), at: now }); } }
    r.rev++; r.up = now; r.fresh = false; T.set(cfRoomP(c, r.id), r); T.set(cfWhoP(c, me.uid), { room: r.id }); if (!id) T.set(cfC(c, 'cafeCode') + '/' + r.code, { room: r.id, at: now }); return r;
  });
  if (left) cfCopy(c, left, [me.uid]); cfCopy(c, out.id); return { success: true, room: out.id };
}
function cfCo(d, u) { var S = parse(d.state) || {}; return S.co && S.co[u] || 0; } // 這個人在這間店做過幾件工作（店主上次存到雲端的數字）
function cfMine(c, me) { var w = gdRead([cfWhoP(c, me.uid)])[0], r = w && gdRead([cfRoomP(c, w.room)])[0]; if (r && r.kind === 'coop' && r.host === me.uid) cfKill(c, w.room); } // 重新開放合作：先關掉自己舊的合作房間
function cfCode() { for (var i = 0, s = ''; i < 6; i++) s += CF_AZ.charAt(Math.floor(Math.random() * CF_AZ.length)); return s; }
var CF_RACE = {
  /** 進入競賽大廳：Firebase 憑證、公開房間、上次還沒比完的房間 */
  races: function (b, me) {
    cfNeed(me); var c = me.c, w, r; cfSweep(c); w = gdRead([cfWhoP(c, me.uid), cfDayP(c, me.uid, Date.now())]); if (w[0]) r = gdRead([cfRoomP(c, w[0].room)])[0];
    var B = me.ctx ? socBlocks() : [], L = gdQuery('', gdQ(cfC(c, 'cafeRooms'), 'up', true, 40)).filter(function (x) { var a = me.ctx && me.ctx.S[x.host]; return x.kind !== 'coop' && x.type === 'public' && x.st === 'wait' && Date.now() - x.up < 12e5 && cfSeats(x).length < 4 && !x.seats[me.uid] && !(a && socBlocked(B, me.name, a)); }).slice(0, 12).map(function (x) { return { id: x._id, kind: x.kind, sec: x.sec, n: cfSeats(x).length, host: x.seats[x.host].n }; });
    return { success: true, token: b.auth ? mpToken(me.uid, { cf: c.live ? 'live' : 'test' }) : '', uid: me.uid, root: cfRoot(c), list: L, room: r && r.kind !== 'coop' && r.seats[me.uid] ? w[0].room : '', day: w[1] && w[1].race || 0 };
  },
  raceNew: function (b, me) {
    cfNeed(me); var R = cfRules().cfg.race, now = Date.now(); if (!Object.prototype.hasOwnProperty.call(R.kinds, String(b.kind)) || R.sec.indexOf(b.sec) < 0 || ['public', 'private'].indexOf(b.type) < 0) throw new Error('請選擇比賽方式');
    return cfJoin(me.c, me, '', { id: mpNewId(), code: cfCode(), host: me.uid, kind: String(b.kind), sec: b.sec, type: b.type, st: 'wait', no: 0, seats: {}, fin: {}, res: [], rev: 0, at: now });
  },
  raceJoin: function (b, me) {
    cfNeed(me); var c = me.c, code = String(b.code || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8), k; if (b.code !== undefined) { k = code && gdRead([cfC(c, 'cafeCode') + '/' + code])[0]; if (!k) throw new Error('找不到這個房間代碼'); return cfJoin(c, me, k.room); }
    if (!b.quick) { var g = gdRead([cfRoomP(c, cfRid(b.room))])[0]; if (!g || g.type !== 'public' && !g.seats[me.uid]) throw new Error('這是私人房間，請用代碼加入'); return cfJoin(c, me, b.room); }
    var L = CF_RACE.races({}, me).list; for (var i = 0; i < Math.min(3, L.length); i++) try { return cfJoin(c, me, L[i].id, null, 'quick'); } catch (e) { if (e.message !== 'next') throw e; } var R = cfRules().cfg.race; return CF_RACE.raceNew({ kind: 'solo', sec: R.sec[0], type: 'public' }, me);
  },
  raceLeave: function (b, me) { // 比賽中離開＝放棄這一場
    var c = me.c, C = cfRules(), id = cfRid(b.room); gdRun(function (T) { var r = T.get([cfRoomP(c, id)])[0], now = Date.now(); if (!r || r.kind === 'coop' || !r.seats[me.uid]) return; if (r.st !== 'play') { cfOut(T, c, r, me.uid); return; } T.del(cfWhoP(c, me.uid)); if (r.fin[me.uid]) return; r.fin[me.uid] = { out: 1, at: now }; r.rev++; if (cfSeats(r).every(function (u) { return r.fin[u]; })) cfSettle(T, C, c, r, me.ctx || socUsers(), now); T.set(cfRoomP(c, id), r); }); cfCopy(c, id, [me.uid]); return { success: true };
  },
  raceKick: function (b, me) { var c = me.c, id = cfRid(b.room), u = String(b.uid || ''); gdRun(function (T) { var r = cfRoomOf(T, c, me, id); if (r.host !== me.uid) throw new Error('只有房主可以移除玩家'); if (r.st !== 'wait' || u === me.uid || !Object.prototype.hasOwnProperty.call(r.seats, u)) throw new Error('現在不能移除這位玩家'); cfOut(T, c, r, u); }); cfCopy(c, id, [u]); return { success: true }; },
  /** 房主開始：大家都準備好、都在線上，而且至少兩個人 */
  raceGo: function (b, me) {
    cfNeed(me); var c = me.c, id = cfRid(b.room), V = mpFb('get', 'rooms/' + id + '/players', undefined, '', cfRoot(c)) || {}; gdRun(function (T) {
      var r = cfRoomOf(T, c, me, id), L = cfSeats(r), now = Date.now(); if (r.host !== me.uid) throw new Error('只有房主可以開始'); if (r.st === 'play') throw new Error('比賽已經開始了'); if (r.st === 'done') throw new Error('請先按「再比一場」'); if (L.length < 2) throw new Error('至少要兩個人才能開始');
      L.forEach(function (u) { var p = V[u] || {}; if (!p.conn) throw new Error(r.seats[u].n + '目前斷線，請等對方回來或移除'); if (u !== me.uid && !p.ready) throw new Error(r.seats[u].n + '還沒準備好'); });
      r.st = 'play'; r.no++; r.seed = (parseInt(uid().replace(/[^0-9a-f]/gi, '').slice(0, 8), 16) || now) >>> 0; r.start = now + 6000; r.end = r.start + r.sec * 1000; r.fin = {}; r.res = []; r.rev++; r.up = now; r.fresh = true; T.set(cfRoomP(c, id), r);
    }); cfCopy(c, id); return { success: true };
  },
  /** 交成績：只收動作，分數由雲端重算。每人每場只算第一次 */
  raceFin: function (b, me) {
    var c = me.c, C = cfRules(), id = cfRid(b.room), now0 = Date.now(), r0 = gdRead([cfRoomP(c, id)])[0], n = b.n, a = b.a, S, sc; if (!r0 || !r0.seats[me.uid] || r0.no !== b.no) throw new Error('這場比賽已經結束了'); if (r0.fin[me.uid] || r0.st !== 'play') return { success: true, dup: true };
    if (now0 > r0.end + C.cfg.race.late * 1000) throw new Error('交成績的時間已經過了'); if (n !== C.race.steps(r0.sec) || now0 < r0.end - 3000) throw new Error('比賽時間還沒到');
    if (!Array.isArray(a) || a.length > 2000 || !a.every(function (x) { return Array.isArray(x) && C.street.may(x.slice(1)); })) { gdRun(function (T) { var p = cfP(c, me.uid), d = T.get([p])[0]; if (d) T.update(p, { bad: (d.bad || 0) + 1, badAt: now0, badWhy: 'race' }); }); throw new Error('比賽的紀錄不正確'); }
    S = C.race.make(r0.kind, r0.seed); C.replay(S, n, a); sc = C.race.score(S); sc.at = now0;
    gdRun(function (T) { var r = cfRoomOf(T, c, me, id), now = Date.now(); if (r.no !== b.no || r.st !== 'play' || r.fin[me.uid]) return; r.fin[me.uid] = sc; r.rev++; r.fresh = false; if (cfSeats(r).every(function (u) { return r.fin[u]; })) cfSettle(T, C, c, r, me.ctx || socUsers(), now); T.set(cfRoomP(c, id), r); }); cfCopy(c, id); return { success: true, score: sc };
  },
  /** 有人沒交成績：逾時後任何一位在場的人都能請雲端結算 */
  raceEnd: function (b, me) { var c = me.c, C = cfRules(), id = cfRid(b.room); gdRun(function (T) { var r = cfRoomOf(T, c, me, id), now = Date.now(); if (r.st !== 'play') return; if (now < r.end + C.cfg.race.late * 1000) throw new Error('還在等其他人交成績'); cfSettle(T, C, c, r, me.ctx || socUsers(), now); T.set(cfRoomP(c, id), r); }); cfCopy(c, id); return { success: true }; },
  raceAgain: function (b, me) { var c = me.c, id = cfRid(b.room); var gone = []; gdRun(function (T) { gone = []; var r = cfRoomOf(T, c, me, id), L = cfSeats(r), W = T.get(L.map(function (u) { return cfWhoP(c, u); })); if (r.host !== me.uid) throw new Error('只有房主可以再開一場'); if (r.st !== 'done') return; L.forEach(function (u, i) { if (!W[i] || W[i].room !== id) { delete r.seats[u]; gone.push(u); } }); r.st = 'wait'; r.fin = {}; r.res = []; r.rev++; r.up = Date.now(); r.fresh = true; T.set(cfRoomP(c, id), r); }); cfCopy(c, id, gone); return { success: true }; },
  /** 排行榜：10 分鐘快取。順便回傳上週的名次和能不能領獎 */
  rank: function (b, me) {
    var c = me.c, K = cfRank(c), wk = cfWeek(Date.now()), k = String(b.board || 'inc'), L = Object.prototype.hasOwnProperty.call(K, k) && k !== 'at' ? K[k] : null, last = cfLast(c), i, my = []; if (!L) throw new Error('沒有這個排行榜'); for (i = 0; i < L.length; i++) if (L[i][0] === me.uid) break;
    ['inc', 'race'].forEach(function (q) { (last[q] || []).forEach(function (x, j) { if (x[0] === me.uid) my.push({ b: q, rk: j + 1, coin: cfRules().cfg.rank.coin[j] || 0 }); }); });
    return { success: true, at: K.at, week: wk, list: L.slice(0, cfRules().cfg.rank.top).map(function (x) { return { n: x[1], shop: x[2], lv: x[3], v: x[4], x: x[5], me: x[0] === me.uid }; }), my: i < L.length ? { rk: i + 1, v: L[i][4], x: L[i][5] } : null, last: { week: last.week, inc: (last.inc || []).slice(0, 3).map(function (x) { return x[1]; }), race: (last.race || []).slice(0, 3).map(function (x) { return x[1]; }), my: my, got: !!(last.got || {})[me.uid] } };
  },
  rankGet: function (b, me) { // 領上週獎勵：一人一週一次，放進信箱
    var c = me.c, l = cfLast(c), P = cfC(c, 'cafeRank') + '/' + l.week, G = cfRules().cfg.rank.coin; return gdRun(function (T) { var d = T.get([P])[0], s = 0, t = []; if (!d) throw new Error('上週還沒有排名'); d.got = d.got || {}; if (d.got[me.uid]) throw new Error('上週的獎勵已經領過了'); [['inc', '營業額'], ['race', '競賽']].forEach(function (q) { (parse(d[q[0]]) || []).forEach(function (x, j) { if (x[0] === me.uid && G[j]) { s += G[j]; t.push(q[1] + '第 ' + (j + 1) + ' 名'); } }); }); if (!s) throw new Error('上週沒有進入前 ' + G.length + ' 名'); d.got[me.uid] = 1; T.set(P, d); cfMail(T, c, me.uid, { k: 'rank', n: '上週' + t.join('、'), coin: s }); return { success: true, coin: s }; });
  }
};
/* ---------- 合作經營 ----------
 * 房間和競賽共用同一套正本；kind＝coop，開著的時候一直是 wait。店主的裝置負責營業，其他人的動作由店主的裝置寫進店主的進度，雲端照常重算。
 * 角色只有這裡能改（寫在座位，再抄到 RTDB，安全規則依角色擋）。幫手的獎勵看「重算過的店主存檔」裡的工作數，不聽任何一方回報。 */
var CF_COOP = {
  coop: function (b, me) { // 進入：憑證、公開的合作房間、上次的房間
    cfNeed(me, 1); var c = me.c, w, r; cfSweep(c); w = gdRead([cfWhoP(c, me.uid)])[0]; if (w) r = gdRead([cfRoomP(c, w.room)])[0]; var B = me.ctx ? socBlocks() : [], f = cfFriends(me);
    var L = gdQuery('', gdQ(cfC(c, 'cafeRooms'), 'up', true, 60)).filter(function (x) { var a = me.ctx && me.ctx.S[x.host]; return x.kind === 'coop' && x.type === 'public' && Date.now() - x.up < 36e5 && cfSeats(x).length < 4 && !x.seats[me.uid] && !(x.ban && x.ban[me.uid]) && !(a && socBlocked(B, me.name, a)); }).slice(0, 12).map(function (x) { var h = x.seats[x.host]; return { id: x._id, n: cfSeats(x).length, host: h.n, shop: h.shop, lv: h.lv, f: f[x.host] ? 1 : 0 }; });
    return { success: true, token: b.auth ? mpToken(me.uid, { cf: c.live ? 'live' : 'test' }) : '', uid: me.uid, root: cfRoot(c), list: L, room: r && r.kind === 'coop' && r.seats[me.uid] ? w.room : '' };
  },
  coopNew: function (b, me) { cfNeed(me, 1); if (['public', 'private'].indexOf(b.type) < 0) throw new Error('請選擇公開或私人'); return cfJoin(me.c, me, '', { id: mpNewId(), code: cfCode(), host: me.uid, kind: 'coop', type: b.type, st: 'wait', no: 0, seats: {}, fin: {}, res: [], ban: {}, rev: 0, at: Date.now() }, '', 1); },
  coopJoin: function (b, me) {
    cfNeed(me, 1); var c = me.c, code = String(b.code || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8), k, g; if (b.code !== undefined) { k = code && gdRead([cfC(c, 'cafeCode') + '/' + code])[0]; if (!k) throw new Error('找不到這個房間代碼'); return cfJoin(c, me, k.room, null, '', 1); }
    g = gdRead([cfRoomP(c, cfRid(b.room))])[0]; if (!g || g.type !== 'public' && !g.seats[me.uid]) throw new Error('這是私人房間，請用代碼加入'); return cfJoin(c, me, b.room, null, '', 1);
  },
  coopLeave: function (b, me) { // 店主離開＝結束合作
    var c = me.c, id = cfRid(b.room), kill = false; gdRun(function (T) { kill = false; var r = T.get([cfRoomP(c, id)])[0]; if (!r || r.kind !== 'coop' || !r.seats[me.uid]) return; if (r.host === me.uid) { kill = true; return; } cfOut(T, c, r, me.uid); }); if (kill) cfKill(c, id); else cfCopy(c, id, [me.uid]); return { success: true };
  },
  coopKick: function (b, me) { // 移除後不能再用代碼回來
    var c = me.c, id = cfRid(b.room), u = String(b.uid || ''); gdRun(function (T) { var r = cfRoomOf(T, c, me, id, 1); if (r.host !== me.uid) throw new Error('只有店主可以移除玩家'); if (u === me.uid || !Object.prototype.hasOwnProperty.call(r.seats, u)) throw new Error('找不到這位玩家'); r.ban = r.ban || {}; r.ban[u] = 1; cfOut(T, c, r, u); }); cfCopy(c, id, [u]); return { success: true };
  },
  coopRole: function (b, me) {
    var c = me.c, id = cfRid(b.room), u = String(b.uid || ''), k = String(b.role || ''); if (['mate', 'staff', 'guest'].indexOf(k) < 0) throw new Error('沒有這個角色');
    gdRun(function (T) { var r = cfRoomOf(T, c, me, id, 1); if (r.host !== me.uid) throw new Error('只有店主可以改權限'); if (u === me.uid || !Object.prototype.hasOwnProperty.call(r.seats, u)) throw new Error('找不到這位玩家'); r.seats[u].role = k; r.rev++; r.up = Date.now(); T.set(cfRoomP(c, id), r); }); cfCopy(c, id); return { success: true };
  },
  coopKeep: function (b, me) { var c = me.c, id = cfRid(b.room); gdRun(function (T) { var r = cfRoomOf(T, c, me, id, 1); if (r.host === me.uid) { r.up = Date.now(); T.set(cfRoomP(c, id), r); } }); return { success: true }; }, // 店主每 20 分鐘報到一次，房間才不會被當成放太久而清掉
  coopEnd: function (b, me) { // 店主斷線太久：由還在的人請雲端確認後關閉
    var c = me.c, id = cfRid(b.room), r = gdRead([cfRoomP(c, id)])[0], h; if (!r || r.kind !== 'coop' || !r.seats[me.uid]) return { success: true }; h = mpFb('get', 'rooms/' + id + '/players/' + r.host, undefined, '', cfRoot(c)) || {}; if (h.conn || !(h.off > 0) || Date.now() - h.off < cfRules().cfg.coop.hold * 1000 - 5000) throw new Error('店主還在，或是才剛斷線'); cfKill(c, id); return { success: true };
  },
  coopPay: function (b, me) { // 幫手領獎勵
    var c = me.c, C = cfRules(), Q = C.cfg.coop, R = C.cfg.street, to = String(b.to || ''); if (!/^[A-Za-z0-9]{3,40}$/.test(to) || to === me.uid) throw new Error('找不到這間店');
    return gdRun(function (T) {
      var now = Date.now(), K = cfC(c, 'cafeCo') + '/' + to + '_' + me.uid, D = cfDayP(c, me.uid, now), X = T.get([K, cfP(c, to), D, cfP(c, me.uid)]), k = X[0], my = X[2] || {}, n, no; if (!k || !X[1] || !X[3]) throw new Error('你還沒有在這間店合作過'); n = cfCo(X[1], me.uid) - (k.paid || 0); if (n < Q.jobs) return { success: true, wait: true, n: Math.max(0, n) };
      no = X[3].lv < R.lv ? '你的店鋪要 ' + R.lv + ' 級，合作才有獎勵' : !me.staff && cfAge(me.name) < R.age ? '帳號建立滿 ' + R.age + ' 天後，合作才有獎勵' : now - k.at < Q.stay * 1000 ? 'stay' : (my.co || []).indexOf(to) >= 0 ? '今天已經領過這間店的合作獎勵' : (my.co || []).length >= Q.day ? '今天的 ' + Q.day + ' 次合作獎勵已經領完了' : ''; if (no === 'stay') return { success: true, wait: true, n: n }; if (no) return { success: true, coin: 0, no: no };
      my.co = (my.co || []).concat(to); my.at = now; k.paid = (k.paid || 0) + n; T.set(K, k); T.set(D, my); cfMail(T, c, me.uid, { k: 'coop', n: X[1].name, coin: Q.coin }); return { success: true, coin: Q.coin };
    });
  }
};
/** 從名片算排行榜。每一列：[uid, 名字, 店名, 等級, 數值, 補充] */
function cfBoards(P, wk, C) {
  P = P.filter(function (p) { return !p.stop && !p.hide; }); var row = function (p, v, x) { return [p._id, p.n, p.name, p.lv, v, x || 0]; }, top = function (L) { return L.filter(function (x) { return x[4] > 0; }).sort(function (a, b) { return b[4] - a[4] || b[5] - a[5] || (a[0] < b[0] ? -1 : 1); }); };
  return { inc: top(P.map(function (p) { return row(p, p.wk === wk ? p.inc || 0 : 0); })), lv: top(P.map(function (p) { return row(p, p.lv, p.exp || 0); })), rate: top(P.filter(function (p) { return (p.rn || 0) >= C.cfg.rank.rev; }).map(function (p) { return row(p, Math.round(p.rs / p.rn * 10) / 10, p.rn); })), race: top(P.map(function (p) { return row(p, p.rw === wk ? p.rp || 0 : 0); })) };
}
function cfRank(c, drop) { var h = txCache(), k = 'cf_rank_' + (c.live ? 1 : 0) + cfWeek(Date.now()), v = h && !drop && parse(h.get(k) || ''), o; if (v) return v; o = cfBoards(gdQuery('', gdQ(cfC(c, 'cafePublic'), 'at', true, 300)), cfWeek(Date.now()), cfRules()); Object.keys(o).forEach(function (q) { o[q] = o[q].slice(0, 200); }); o.at = Date.now(); if (h) try { h.put(k, JSON.stringify(o), 600); } catch (e) { } return o; }
/** 上週排名：每週第一個打開排行榜的人觸發結算，結果固定存一份 */
function cfLast(c) { var d = cfLast0(c); if (typeof d.inc === 'string') { d = Object.assign({}, d); d.inc = parse(d.inc) || []; d.race = parse(d.race) || []; } return d; }
function cfLast0(c) {
  var now = Date.now(), w = cfWeek(now - 6048e5), P = cfC(c, 'cafeRank') + '/' + w, d = gdRead([P])[0], L, C; if (d) return d; C = cfRules(); L = gdQuery('', gdQ(cfC(c, 'cafePublic'), 'at', true, 300)).map(function (p) { var o = Object.assign({}, p); o.inc = p.wk === w ? p.inc : p.wk === cfWeek(now) ? p.pinc : 0; o.wk = w; o.rp = p.rw === w ? p.rp : p.prw === w ? p.prp : 0; o.rw = w; return o; }); L = cfBoards(L, w, C);
  return gdRun(function (T) { var x = T.get([P])[0]; if (x) return x; var m = C.cfg.rank.coin.length, o = { week: w, at: now, inc: L.inc.slice(0, m), race: L.race.slice(0, m), got: {} }; o.inc = JSON.stringify(o.inc); o.race = JSON.stringify(o.race); T.set(P, o); return o; });
}

/* ---------- GM 管理中心：咖啡館管理。老師只看得到自己班；會改資料的只有超級GM，每次都寫操作紀錄 ---------- */
function cafeAdmin(b) {
  var g = gm(b, 'learn'), sc = tScope(g), sup = sc === null, op = String(b.op || 'get'), c = cfCfg(), ctx = socUsers(), cm = clsOfAll(), acc = function (id) { return ctx.S[String(id)] || ''; }, see = function (id) { var a = acc(id); return sup || !!a && inScope(sc, cm[a]); };
  var need = function () { if (!sup) throw new Error('只有超級GM 可以這樣做'); }, own = function (id) { id = String(id || ''); if (!/^[A-Za-z0-9]{3,40}$/.test(id) || !see(id)) throw new Error('這位玩家不在你負責的班級'); return id; };
  var why = function () { var t = cleanTxt(b.why, 60).trim(); if (!t) throw new Error('請填寫原因'); return t; }, label = function (id) { return acc(id) || '老師（' + id + '）'; }; if (typeof gdSa !== 'function' || !gdSa()) throw new Error('還沒有設定完成：需要指令碼屬性 GUILD_SA');
  if (op === 'cfg') {
    need(); var x = b.cfg || {}, N = (Array.isArray(x.testers) ? x.testers : []).map(String).filter(Boolean).slice(0, 100), bad = N.filter(function (n) { return !findUser(n); }), P = PropertiesService.getScriptProperties(); if (bad.length) throw new Error('找不到測試帳號：' + bad.join('、'));
    P.setProperty('CAFE_MODE', x.live === true ? 'live' : 'test'); P.setProperty('CAFE_OPEN', x.open === false ? '0' : '1'); P.setProperty('CAFE_STREET', x.street === false ? '0' : '1'); P.setProperty('CAFE_RACE', x.race === false ? '0' : '1'); P.setProperty('CAFE_COOP', x.coop === false ? '0' : '1'); P.setProperty('CAFE_TESTERS', N.join(',')); var n = cfCfg(); gmLog(g, '咖啡館設定', '全站', n.live !== c.live ? (n.live ? '切換為正式開放' : '切換為測試模式') : '修改設定', JSON.stringify(c), JSON.stringify(n)); return { success: true };
  }
  if (op === 'look') {
    var name = String(b.name || '').trim(), id = own(ctx.U[name] ? ctx.U[name].sid : name), D = gdRead([cfP(c, id)].concat(['0', '1', '2', 'r'].map(function (k) { return cfP(c, id) + '/backup/' + k; })).concat([cfC(c, 'cafePublic') + '/' + id, cfDayP(c, id, Date.now())])), d = D[0], pb = D[5] || {}, dy = D[6] || {}; if (!d) return { success: true, uid: id, a: acc(id), d: null }; var S = parse(d.state);
    return { success: true, uid: id, a: acc(id), d: { name: S.name, lv: S.lv, exp: S.exp, coin: S.coin, rate: S.rate, land: cfRules().land.size(S), rev: cfRules().land.rev(S), fame: cfRules().land.fame(S), work: S.land && S.land.work ? cfRules().land.name(S, S.land.work.id) : '', lots: S.land ? S.land.own.length : 0, floors: cfRules().land.floors(S).length, at: d.at, made: d.made, stop: d.stop, bad: d.bad, badAt: d.badAt, badWhy: d.badWhy, items: S.items.length, bag: S.bag, menu: S.menu, staff: S.workers.filter(function (w) { return w.k; }).map(function (w) { return { k: w.k, name: w.name, lv: w.lv, wage: w.wage, owe: w.owe }; }), hist: S.hist.slice(-10).reverse(), led: S.led.slice(-60).reverse(), tot: S.tot, st: { hide: !!pb.hide, race: dy.race || 0, week: pb.rw === cfWeek(Date.now()) ? pb.rp || 0 : 0, vis: pb.vis !== false, rn: pb.rn || 0, s: pb.rn ? pb.rs / pb.rn : 0, help: dy.help || 0, dine: dy.dine || 0, gift: dy.gift || 0, got: dy.got || 0, who: (dy.who || []).map(function (x) { return ctx.S[x] || '老師'; }) } }, back: D.slice(1, 5).map(function (y, i) { return y && { k: ['0', '1', '2', 'r'][i], at: y.at, lv: y.lv, coin: y.coin, why: y.why }; }).filter(Boolean).sort(function (p, q) { return q.at - p.at; }) };
  }
  if (op === 'stop' || op === 'coin' || op === 'restore' || op === 'reset') {
    need(); var t = own(b.uid), P2 = cfP(c, t), y = why(), amt = Math.floor(+b.amt), k = String(b.k || ''), C = cfRules(), r; if (op === 'coin' && !(amt && Math.abs(amt) <= 1e7)) throw new Error('請輸入 1～10,000,000 的數量，扣除用負數'); if (op === 'restore' && !/^[012r]$/.test(k)) throw new Error('沒有這份備份');
    r = gdRun(function (T) { // 改過之後換掉場次編號：正在玩的那一頁會停下來，重新進入後看到新的資料
      var now = Date.now(), Q = T.get([P2, P2 + '/backup/' + (k || 'r'), cfC(c, 'cafePublic') + '/' + t]), d = Q[0], S, B; if (!d) throw new Error('這位玩家還沒有咖啡館'); B = { lv: d.lv, coin: d.coin, stop: d.stop }; S = C.save.load(d.state);
      if (op === 'stop') d.stop = b.on === true ? y : ''; else { if (op === 'restore') { if (!Q[1]) throw new Error('沒有這份備份'); S = C.save.load(Q[1].state); } T.set(P2 + '/backup/r', { state: d.state, at: now, lv: d.lv, coin: d.coin, why: 'GM 修改前' }); if (op === 'reset') S = cfNew(C, { n: d.n }, now).S; if (op === 'coin') { if (!C.econ.post(S, C.econ.tx(S, 'gm'), 'gm', amt, y)) throw new Error('咖啡幣不夠扣'); S.day.s.other -= amt; } }
      d.rev++; d.sid = ''; d.oid = ''; d.at = now; d.bank = 0; if (Q[2]) T.update(cfC(c, 'cafePublic') + '/' + t, { stop: !!d.stop }); T.set(P2, cfPack(d, S)); return { b: B, a: { lv: S.lv, coin: S.coin, stop: d.stop } }; }); if (op === 'stop') cfList(c, true);
    gmLog(g, { stop: b.on === true ? '暫停咖啡館' : '恢復咖啡館', coin: '調整咖啡幣', restore: '還原咖啡館備份', reset: '重設咖啡館' }[op] + (c.live ? '' : '（測試）'), label(t), y, JSON.stringify(r.b), JSON.stringify(r.a)); return { success: true };
  }
  if (op === 'evset') { // 新增或修改活動
    need(); var e = b.ev || {}, R = cfRules().cfg.event, E = cfEvents(c), old = E.filter(function (x) { return x.id === e.id; })[0], num = function (v, m) { v = Math.round(+v * 100) / 100; if (!(v >= 1 && v <= m)) throw new Error('倍率要在 1～' + m + ' 之間'); return v; }, v = { id: old ? old.id : 'e' + Date.now().toString(36), name: cleanTxt(e.name, 16), from: Math.floor(+e.from), to: Math.floor(+e.to), inc: num(e.inc, R.inc), exp: num(e.exp, R.exp), guest: num(e.guest, R.guest), cat: ['', 'sweet', 'drink', 'bake', 'meal'].indexOf(e.cat) > 0 ? e.cat : '', goals: [] };
    if (!v.name) throw new Error('請填寫活動名稱'); if (!(v.from > 0 && v.to > v.from && v.to - v.from <= 60 * 864e5)) throw new Error('結束時間要晚於開始時間，最長 60 天'); (Array.isArray(e.goals) ? e.goals : []).forEach(function (g) { var a = Math.floor(+g[0]), m = Math.floor(+g[1]); if (!(a > 0 && a <= 1e5 && m > 0 && m <= R.coin)) throw new Error('目標份數或獎勵不正確，單一獎勵最多 ' + R.coin); v.goals.push([a, m]); }); if (v.goals.length > R.goals) throw new Error('最多 ' + R.goals + ' 個目標'); v.goals.sort(function (p, q) { return p[0] - q[0]; });
    if (old && old.from <= Date.now() && JSON.stringify(old.goals) !== JSON.stringify(v.goals)) throw new Error('活動已經開始，不能再改目標和獎勵'); E = E.filter(function (x) { return x.id !== v.id && x.to > Date.now() - 30 * 864e5; }).concat(v); if (E.length > 12) throw new Error('活動太多了，請先刪除舊的'); PropertiesService.getScriptProperties().setProperty(c.live ? 'CAFE_EVENTS' : 'CAFE_EVENTS_TEST', JSON.stringify(E)); gmLog(g, '咖啡館活動' + (c.live ? '' : '（測試）'), v.name, old ? '修改' : '新增', old ? JSON.stringify(old) : '', JSON.stringify(v)); return { success: true };
  }
  if (op === 'evdel') { need(); var zy = why(), E2 = cfEvents(c), z = E2.filter(function (x) { return x.id === b.id; })[0]; if (!z) throw new Error('找不到這個活動'); PropertiesService.getScriptProperties().setProperty(c.live ? 'CAFE_EVENTS' : 'CAFE_EVENTS_TEST', JSON.stringify(E2.filter(function (x) { return x !== z; }))); gmLog(g, '刪除咖啡館活動' + (c.live ? '' : '（測試）'), z.name, zy, JSON.stringify(z), ''); return { success: true }; }
  if (op === 'rooms') { need(); return { success: true, list: gdQuery('', gdQ(cfC(c, 'cafeRooms'), 'up', true, 40)).map(function (x) { return { id: x._id, code: x.code, kind: x.kind, sec: x.sec || 0, type: x.type, st: x.st, no: x.no, up: x.up, who: cfSeats(x).map(function (u) { return x.seats[u].n; }), res: (x.res || []).map(function (q) { return q.n + ' ' + q.score; }) }; }) }; }
  if (op === 'rkill') { need(); var ky = why(); cfKill(c, cfRid(b.id)); gmLog(g, '關閉咖啡館多人房間' + (c.live ? '' : '（測試）'), String(b.id), ky, '', ''); return { success: true }; }
  if (op === 'hide') { need(); var hu = own(b.uid), hy = why(); gdRun(function (T) { T.update(cfC(c, 'cafePublic') + '/' + hu, { hide: b.on === true }); }); cfRank(c, true); gmLog(g, (b.on === true ? '移出' : '恢復') + '咖啡館排行榜' + (c.live ? '' : '（測試）'), label(hu), hy, '', ''); return { success: true }; }
  if (op === 'unrate') { // 清掉一間店的全部評價（被刷分或惡意評價時用）
    need(); var u = own(b.uid), y2 = why(), n2 = gdRun(function (T) { var p = T.get([cfC(c, 'cafePublic') + '/' + u])[0], L = T.query(cfP(c, u), gdQ('reviews', 'rt', true, 300)); if (!p) throw new Error('這位玩家還沒有咖啡館'); L.forEach(function (z) { T.del(cfP(c, u) + '/reviews/' + z._id); }); T.update(cfC(c, 'cafePublic') + '/' + u, { rs: 0, rn: 0 }); return L.length; }); gmLog(g, '清除咖啡館評價' + (c.live ? '' : '（測試）'), label(u), y2, n2 + ' 則', '0 則'); cfList(c, true); return { success: true, n: n2 };
  }
  if (op !== 'get') throw new Error('沒有這個功能');
  var q = gdQ(c.live ? 'cafes' : 'test_cafes', 'at', true, 300); q.select = { fields: ['name', 'lv', 'coin', 'rate', 'land', 'days', 'sold', 'staff', 'at', 'n', 'bad', 'badAt', 'badWhy', 'stop'].map(function (f) { return { fieldPath: f }; }) };
  var list = gdQuery('', q).filter(function (z) { return see(z._id); }).map(function (z) { var a = acc(z._id); delete z.state; z.uid = z._id; delete z._id; z.a = a; z.cls = a ? cm[a] || '' : '老師'; return z; });
  return { success: true, sup: sup, cfg: { live: c.live, open: c.open, street: c.street, race: c.race, coop: c.coop, testers: sup ? c.testers : [] }, events: sup ? cfEvents(c) : [], list: list };
}
/** 檢查：選這個函式按「執行」，看執行紀錄。會在 selftest_cafes 寫一筆再刪掉，不碰任何玩家資料 */
function 咖啡館檢查() {
  var L = [], add = function (v, t) { L.push((v ? '✅ ' : '❌ ') + t); }, c = cfCfg(), C, S, h, t0 = Date.now(); add(typeof gdSa === 'function' && !!gdSa(), 'GUILD_SA（和公會共用）'); add(typeof pkRule === 'function', '星辰遊樂園已安裝'); L.push(typeof mpReady === 'function' && mpReady() ? '✅ 競賽和合作房間需要的「星辰多人遊戲」和 FB_SECRET' : '⚠️ 還沒有「星辰多人遊戲」或 FB_SECRET：只有競賽和合作房間不能用，其他功能不受影響');
  try { C = cfRules(); S = C.save.fresh(7); C.sim.open(S); S = C.save.load(JSON.stringify(S)); C.replay(S, 6000, []); add(S.day.t > 599, '營業規則可以重算（10 分鐘進度花 ' + (Date.now() - t0) + ' 毫秒）'); } catch (e) { add(false, '營業規則：' + e.message); }
  if (typeof gdSa === 'function' && gdSa()) try { h = 'selftest_cafes/check'; gdRun(function (T) { T.set(h, { state: JSON.stringify(S) }); }); add(gdRead([h])[0].state === JSON.stringify(S), 'Firestore 可以寫入和讀回（' + Math.round(JSON.stringify(S).length / 1024) + ' KB）'); gdRun(function (T) { T.del(h); }); } catch (e) { add(false, 'Firestore：' + e.message); }
  L.push('目前是' + (c.live ? '正式開放' : '測試模式，名單：' + (c.testers.join('、') || '（空的，只有老師能進）')) + (c.open ? '' : '，暫停開放中')); Logger.log(L.join('\n')); return L;
}
(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { ACTIONS.cafe = function (b) { return cafeAct(b); }; ACTIONS.cafeAdmin = function (b) { return cafeAdmin(b); }; } } catch (e) { } })();

/* 下面是 cafe/shared 的規則，由 node tools/同步咖啡館規則.cjs 自動寫入，不要手動修改 */
var CF_RULES = null;
function cfRules() {
  if (CF_RULES) return CF_RULES; var window = {};
  /* cf-rules 開始 */
/* 星語魔法咖啡館：全部數值。規則程式只讀這裡，不要在別的檔案寫死數字。
 * cafe/shared 裡的檔案不碰畫面：網頁、Node 測試、（第三階段的）Apps Script 共用。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {};
  C.cfg = {
    swap: 1,                      // 倉庫滿了也能在貨架上一件換一件（規則 23）
    tgt: 1,                       // 每座櫃子的最低、目標庫存，指定設備（規則 28）
    pur: { ing: 99, goods: 40, step: [0, 500, 1000, 2000, 3000, 5000, 10000, 20000] }, // 自動進貨（規則 29）：每種原料、商品最多補到幾份；每個營業日的預算、另外保留的咖啡幣可以選的金額（0＝不限、不保留）
    recv: { k: 'flatcart', load: 1, each: 0.05, put: 0.6, box: 12, ab: 2, wait: 90 }, // 配送接收區（規則 30）：哪一種家具可以當接收區；搬一趟：裝貨秒數、每件多幾秒、放進倉庫幾秒；一趟搬幾件（每點能力再加 ab）；幾秒沒有人來搬，送貨員就自己搬進倉庫
    daily: { who: { resident: 1.5 } }, // 雜貨（規則 43；0＝關掉）：哪些客人比較想買生活用品
    biz: { hot: 1.5, flow: 1.4, kit: { n: 2, shelf: ['sh-low', 'sh-wglass', 'sh-fmini'], goods: ['teabag', 'honeypot', 'lavender', 'notebook', 'charm', 'b_loaf', 'c_choco', 'milkbox', 'starwater', 'q_rag', 'k_tp'] } }, // 營業項目（規則 31）：主打商品被挑中的倍率；不做餐飲時購物客人的倍率、1 級就能買幾座哪些貨架、哪些商品
    /* 社群（規則 48）：rv、po＝正式評論和社群貼文 [一天大約幾則, 每位客人最多的機率]；keep 貼文留幾則；rate 星級用最近幾則評論算、min 不到這麼多則先顯示累積中；say 回覆最多幾個字；fix 之後連續幾位客人沒再抱怨才算改善 */
    soc: { rv: [20, 0.6], po: [12, 0.35], keep: 120, rate: 50, min: 10, say: 60, fix: 10 },
    /* 新聞（規則 49），每天打烊時依當天統計判斷：guest、rev、lv 里程碑；max 一天最多幾則；keep 一般報導留幾則；gap 同類報導隔幾天；hot 熱門商品至少賣幾份；good 至少幾位稱讚餐點；bad 抱怨的人數 [至少幾位, 占客人幾成]；miss 連續幾天每天至少缺貨幾次；fix 問題減少後連續幾天算改善 */
    news: { guest: [100, 500, 1000, 5000, 10000, 50000], rev: [10000, 50000, 100000, 500000, 1000000, 5000000, 10000000], lv: 10, max: 3, keep: 40, gap: { hot: 5, dish: 6, royal: 7, miss: 7, line: 5, dirt: 5 }, same: 15, hot: 20, good: 8, bad: [8, 0.2], miss: [3, 3], fix: 2, late: 15 },
    /* 顧客心情和個性（規則 46）。hit＝每件事加減多少心情，同一件事每次來店只算一次；代號和意見簿相同，另外 S 座位舒服、C 店裡整潔、$ 價格便宜、F 買到喜歡的、D 太貴、A 走不到、X 送錯餐、K 餐具不乾淨、L 餐點品質不佳（這三件遊戲裡還不會發生，先留數值）、W 等餐過半、Q 排隊過半、T 等座位過半。
     * same 算同一個問題的兩個代號，只扣一次；care 在意的事的倍率、rest 其他事的倍率；back 等待的問題解決後恢復幾成；start 進店的心情、reg 常客好感度影響；mid、k、lim 付款時把心情換成滿意度：(心情 − mid) × k，最多加減 lim
     * more 加點機率的倍率 [心情達到, 倍率]；bye 低於這個就不再加點；plus 心情達到多少、機率多少會多買一件；drop 低於多少、機率多少放棄還沒拿的；quit 心情低於多少、耐心剩多少、機率多少會取消還沒開始做的餐點 */
    mind: { start: 70, reg: 0.1, hit: { f: 8, q: 12, F: 6, S: 5, C: 5, $: 5, r: 8, v: 5, u: 3, i: 3, y: 3, g: 4, d: 5, n: 4, B: 10, W: -15, w: -4, Q: -15, p: -4, T: -12, s: -3, k: -10, o: -10, m: -10, h: -12, b: -5, e: -6, l: -4, a: -5, c: -8, z: -5, t: -10, j: -15, D: -5, A: -8, X: -15, K: -20, L: -20, Y: 4, Z: -4, V: 5, G: 4, H: -8, I: -6 }, same: { w: 'W', W: 'w', p: 'Q', Q: 'p', s: 'T', T: 's' }, care: 1.5, rest: 0.9, back: 0.5, seat: 8, clean: 90, half: 0.5, cheap: 0.95, mid: 66, k: 0.3, lim: 10, more: [[80, 1.2], [70, 1.05], [55, 0.95], [40, 0.6], [0, 0.3]], bye: 35, plus: [80, 0.25], drop: [40, 0.5], quit: [40, 0.3, 0.5], fav: 0.6 },
    /* 常客（規則 45）：max 最多記幾位；join 滿意度至少多少、機率多少會變成常客；start 起始好感度；love 滿意度達到多少加幾點好感度；quit 沒付錢就走扣幾點；gone 低於這個就不再來；top 記最常買的幾種；pal 好感度、來店次數、機率達到才帶朋友；loyal 來幾次算忠實熟客；full 名單滿了，好感度低於 50 的幾天沒來、其他的幾天沒來可以讓位 */
    reg: { max: 60, join: [60, 0.35], start: 40, love: [[90, 8], [75, 5], [60, 2], [40, -5], [0, -12]], quit: -15, gone: 15, back: 0.8, top: 4, pal: [70, 4, 0.35], loyal: 8, full: [3, 10] },
    want: { days: 7, goods: 40, dish: 30, min: 5, pc: 0.1 }, // 商品需求（規則 44）：保留幾個營業日、每天最多記幾種商品和餐點；改善建議至少幾位客人、占當天客人多少才出現
    rep: { days: 14, items: 7, top: 10, off: { rate: 0.2, one: 1, two: 1.5, bag: 1.6 } }, // 各店報表（規則 32）：明細和商品排行各保留幾個營業日、排行列幾名；不做餐飲的離線：淨利倍率、1 位和 2 位以上補貨的人每分鐘賣幾件、每位客人買幾件
    rack: { due: [25, 50, 75, 100], def: 75, days: 7, top: 10, rich: 8, quick: 15 }, // 每座櫃子的設定（規則 34）：剩多少％以下才補（100＝有空格就補）、排行留幾天、每天幾座、架上幾種算種類豐富、幾秒內結完帳算方便
    dine: { set: [0, 20, 40, 60], def: 40, max: 24, half: 0.5, sec: { drink: [4, 6], snack: [4, 6], noodle: [8, 11], food: [7, 10] } }, // 買完坐下吃（規則 33）：想內用的比例可以選哪幾種、預設、整趟最多幾秒、有餐飲時最多占幾成座位、每樣吃幾秒
    cake: { cut: 6, sec: 6, batch: 4, wrap: { fee: 30, cost: 8, lot: 20, max: 200, low: 10, whole: 0.8, other: 0.3, sec: 3 } }, // 整顆蛋糕（規則 36）：一顆切幾片、切一顆幾秒、一批最多烤幾顆；包裝加收多少、盒子成本、一次買幾份、最多放幾份、店長低於幾份就補、外帶整顆和其他蛋糕想包裝的機率、收銀多花幾秒
    bday: { lv: 14, p: 0.6, two: 35, max: 3, wait: 90, deco: 10, day: [0.25, 0.75], ask: [0.05, 0.7], kit: { cost: 20, lot: 10, max: 60, low: 3 } }, // 生日蛋糕預約（規則 38；0＝關掉）：幾級開始、每張出現的機率、幾級起一天兩張、同時接幾張、客人最多等幾秒、裝飾幾秒、取貨和預約出現在一天的哪一段；生日用品的價格、一次買幾份、最多幾份、店長低於幾份就補
    stand: { gap: 3, from: 2 }, // 員工沒事時站的位置（規則 37；0＝關掉）：自動站位彼此至少隔幾格、離要靠近的地方至少幾格
    conv: { rack: { 'sc-basket': 6, 'sc-mesh': 10 }, more: [0.4, 0.1], many: 4, micro: { sec: 6, max: 2, wait: 15, w: 1.3 }, self: { sec: 3, each: 1.2, max: 4 } }, // 便利商店設備（規則 35）：每座籃架幾個籃子；拿了籃子多買 1 件以上、2 件的機率；用籃子買幾件算方便；微波爐加熱秒數、最多幾位排隊、等幾秒就不加熱、杯麵被挑中的倍率；自助結帳秒數、每件多幾秒、隊伍最多幾位
    slc: { keep: 3, sec: 5 }, // 點餐菜單賣切片（規則 40；0＝關掉）：上架後店裡至少留幾片、等幾秒以內算快
    stk: { def: { cake: 0, bread: 0, drink: 1, hot: 1 } }, // 成品優先供餐（規則 39；0＝關掉）：各類商品預設的供餐模式。0 成品優先、1 現點現做、2 只賣現有成品
    rules: 53,                    // 內容版本；新增家具或料理時加 1，並在新項目寫 nw: 這個數字（雲端還沒更新時，網頁會先藏起來）
    ver: 2,                       // 存檔版本；改存檔格式時加 1，並在 save.js 加遷移
    tick: 0.1,                    // 模擬一步幾秒
    start: { lv: 1, coin: 5000, W: 8, H: 8, slots: 30, rate: 3.5 },
    maxLv: 100, maxLand: 160,      // maxLand：讀檔時接受的最大邊長（含樓上）
    /* 店鋪發展階段：等級、建議的累積面積、開放的部門，fu＝這個部門的設備（家具在這一級才買得到；以前已經買的不受影響） */
    stages: [
      { lv: 1, key: 'cafe', name: '星語魔法咖啡館', size: [8, 8], dept: '內用咖啡館', tip: '桌椅、飲料和現做餐點', fu: [] },
      { lv: 5, key: 'dessert', name: '星語魔法甜點屋', size: [12, 8], dept: '甜點部', tip: '批量烘焙、蛋糕櫃、麵包架', fu: ['sh-cake', 'sh-cakelux', 'sh-bread', 'sh-arc', 'sh-wglass'] },
      { lv: 10, key: 'store', name: '星語魔法便利商店', size: [16, 12], dept: '便利商店', tip: '商品貨架、冷藏櫃，客人自己挑選再結帳', fu: ['sh-small', 'sh-tier', 'sh-big', 'sh-drink', 'sh-low', 'sh-two', 'sh-corner', 'sh-press', 'sh-tall', 'sh-double', 'sh-crystal', 'sh-star', 'sh-fmini', 'sh-fone', 'sh-ftwo', 'sh-fopen', 'sh-fcrys', 'sh-fish', 'sh-round', 'sh-barrel', 'sh-basket', 'sh-hot', 'sc-mesh', 'sc-wave', 'sc-self'] },
      { lv: 20, key: 'super', name: '星語魔法超市', size: [20, 16], dept: '超市', tip: '生鮮蔬果和冷藏生鮮、農場直送、更便宜的大宗進貨', fu: ['sh-island'] },
      { lv: 35, key: 'life', name: '星語魔法生活館', size: [28, 20], dept: '禮品、花店與魔法道具', tip: '禮盒展示櫃、花藝展示架、魔法道具櫃', fu: ['sh-gift', 'sh-flower', 'sh-magic', 'sh-moon'] },
      { lv: 50, key: 'plaza', name: '星辰魔法購物廣場', size: [32, 24], dept: '樓上賣場', tip: '蓋二樓、三樓，樓上一樣可以擺貨架、桌椅和設備', fu: [] }
    ],
    /* 土地。tiers：店鋪等級、累積面積上限、累積營業額、聲望、一整塊施工幾秒（營業和離線的時間都算） */
    land: {
      lot: 4, span: 36, touch: 2,             // 一塊幾格見方、店面最長幾格、至少要有幾格相連的走道
      unit: [0.2, 1.45], round: 50, minSec: 60, // 每格價格＝unit[0] × 現在面積 ^ unit[1]
      tiers: [[1, 64, 0, 0, 60], [5, 96, 8000, 150, 120], [7, 144, 18000, 350, 180], [10, 192, 40000, 800, 300], [15, 256, 100000, 1800, 480], [20, 320, 200000, 3000, 600], [28, 440, 420000, 5000, 900], [35, 560, 700000, 7500, 1200], [42, 664, 1100000, 10500, 1500], [50, 768, 1600000, 14000, 1800], [60, 900, 2600000, 20000, 2400]],
      fame: [[85, 2], [60, 1], [40, 0], [0, -1]], // 每位客人的滿意度達到多少，聲望加幾點
      names: [['晨露', '月桂', '星砂', '薰衣', '琥珀', '蜜糖', '風鈴', '暮光', '銀杏', '流螢', '雲朵', '琉璃'], ['庭院', '街角', '花園', '小徑', '廣場', '巷弄']]
    },
    /* 樓層。樓上和一樓用同一張格子圖：第 n 層從 x＝n×gap 開始（一樓最長 land.span 格，不會重疊），上下樓靠樓梯。
     * sizes：每一次建造或加大之後的 [寬, 長, 價格, 施工秒數]；lv、rev、fame 是蓋這一層的條件；一樓的面積不能比樓上小 */
    floors: { gap: 40, climb: 3, list: [
      { name: '二樓', lv: 50, rev: 1600000, fame: 14000, sizes: [[12, 12, 320000, 1800], [16, 16, 280000, 1800], [20, 20, 420000, 2400]] },
      { name: '三樓', lv: 60, rev: 2600000, fame: 20000, sizes: [[12, 12, 480000, 2400], [16, 16, 420000, 2400], [20, 20, 620000, 3000]] }
    ] },
    expBase: 100, expPow: 1.65,   // 升級經驗＝floor(expBase × 等級 ^ expPow)
    expLv: 0.035,                  // 店鋪每高一級，同一道料理多得幾成經驗（後期才不會升不動）
    bag: [[40, 1500, 3], [50, 3500, 6], [60, 7000, 10], [80, 16000, 18], [100, 36000, 30]], // 背包擴充：格數、價格、需要的店鋪等級
    aid: { below: 60, coin: 300 }, // 學院補助：咖啡幣低於 below，而且什麼都做不出來時，每個營業日可以領一次
    daySec: 1200,                 // 一個營業日 20 分鐘
    stack: { ing: 50, fu: 20 },   // 背包一格最多幾個
    sell: 0.5,                    // 家具販售拿回幾成
    weight: { food: 0.35, speed: 0.30, decor: 0.20, clean: 0.15 }, // 滿意度
    quality: [                    // 料理品質：代號、名稱、售價倍率、滿意度得分、需要的熟練等級
      ['n', '普通', 1.00, 60, 0], ['f', '精緻', 1.10, 74, 0], ['g', '優良', 1.25, 86, 1], ['p', '完美', 1.50, 95, 3], ['m', '魔幻', 2.00, 100, 5]
    ],
    qOdds: [ // 熟練等級 0～5：各品質的機率（%）
      [80, 20, 0, 0, 0], [60, 30, 10, 0, 0], [42, 35, 23, 0, 0], [28, 34, 28, 10, 0], [18, 30, 32, 20, 0], [10, 24, 34, 26, 6]
    ],
    master: [0, 10, 30, 80, 200, 500], // 做過幾份升到熟練等級 0～5
    speed: { free: 10, span: 60 },     // 上菜比製作時間多 free 秒以內滿分，之後 span 秒扣到 0
    decor: { base: 20, perLv: 4 },     // 裝飾值達到 base＋perLv×等級 就是滿分
    clean: { table: 12, spot: 10, trash: 0.22 }, // 每張髒桌、每處髒汙扣幾分；客人離開留下髒汙的機率
    traffic: { perSeat: 0.72, lv: 0.01, lvMax: 1.6, rateMin: 0.6, rateMax: 1.4, maxPerMin: 40, wait: 4 }, // 每個座位每分鐘幾位客人；wait：最多幾位在店裡等座位
    guest: { speed: 2.3, think: [1.6, 3.2], eat: [11, 17], review: 1.4, patience: 75, seatPat: 0.6, payPat: 0.8 }, // 耐心秒數、等座位和等結帳的耐心比例
    tidy: 1, // 一鍵分區佈置（規則 12）
    crew: 1, // 每種職業多一位新員工來應徵（規則 13）
    crew2: 1, // 服務生、廚師、咖啡師、補貨員再多幾位新員工（規則 41；people.js 的 looks）
    queue: { max: 6 }, // 每座收銀台前面排幾位（規則 15；0＝舊的排法）
    area: { max: 12, rect: 6, name: 8, fx: 4, help: 8, age: 10, color: ['#9b6be0', '#e8b33c', '#4fb86a', '#4a9be0', '#e66fa5', '#ee8540', '#39b5ad', '#d9505c'] }, // 員工工作區域（規則 16；0＝關掉）：最多幾個、每個幾塊長方形、名稱幾個字、固定設施幾件、別區的工作等幾秒才去支援、每等幾秒優先順序往前一格
    mood: [[76, 'happy', '開心'], [51, 'ok', '普通'], [26, 'bored', '不耐煩'], [0, 'mad', '生氣']], // 耐心剩幾分（滿分 100）是什麼情緒，只影響畫面
    zoneMax: 8, // 分區地板最多鋪幾塊
    wc: { need: 1, free: 'wc-wood', rate: 0.25, use: [4, 7], wash: [1.4, 2.2], line: { max: 6, pat: 40, wait: 3, use: [8, 15], wash: [3, 5], sink: 10, again: 20 }, hy: { use: 8, wash: 3, drop: .15, low: 60, hot: 30, show: 80, sec: { wc: 8, basin: 5, mop: 6 }, get: .8, bare: 1.3 },
      /* 清潔用品（規則 23，0＝不使用）：cap 每間洗手間的衛生紙、每座洗手台的洗手乳放幾份；low 剩幾份去補；sec 補充秒數；slow 沒有清潔劑時打掃時間變幾倍；bin 每用一次洗手間垃圾增加幾%；full 幾%去倒；empty 倒垃圾秒數；max 每種最多放幾份；buy 一包幾份、多少錢；gift 送給每間店的用品和垃圾桶；keep 店長自動進貨時低於幾份就買一包 */
      sup: { cap: 20, low: 5, sec: 4, slow: 2, bin: [4, 8], full: 80, empty: 5, max: 200, buy: { tp: [20, 20], soap: [20, 20], det: [10, 30], bag: [10, 50], aroma: [5, 40] }, gift: { tp: 60, soap: 60, det: 40, bag: 10, aroma: 3 }, can: 'wc-bin', keep: { tp: 40, soap: 40, det: 20, bag: 5, aroma: 2 } },
      /* 洗手間意見（規則 24，0＝不使用）：good 清潔度幾分以上算很乾淨；sat 每種意見加減的滿意度（n 很乾淨、b 有點髒、h 很髒、e 沒有衛生紙、l 沒有洗手乳、a 有異味）；nice 有芳香劑又很乾淨時再加；lim 一次最多扣、加多少；life 一瓶芳香劑用幾次；set 可以調整的門檻 [最小, 最大, 間隔, 預設]：c 打掃、s 補用品、b 倒垃圾；days 統計保留幾個營業日 */
      op: { good: 90, sat: { n: 2, b: -3, h: -6, e: -5, l: -3, a: -3 }, nice: 1, lim: [-10, 3], life: 20, set: { c: [40, 80, 5, 60], s: [3, 10, 1, 5], b: [50, 100, 10, 80] }, days: 7 } }, // hy＝規則 20 的清潔度（0＝不使用）：用一次洗手間、洗手台各扣幾分、洗手後地面出現水漬的機率、低於 low 派人打掃、低於 hot 變緊急、低於 show 看得到髒污、打掃秒數、拿工具幾秒、沒有清潔用品架時時間變幾倍。
    // 洗手間：need＝1 時沒有擺就不能開始營業（改成 0 就取消這個規定）、free＝每間店送一座的款式；付完錢的客人幾成會去、待幾秒、洗手幾秒；不影響收入和滿意度。line＝規則 17 的洗手間隊伍（0＝舊的做法，付完錢才去、不排隊）：最多排幾位、最多等幾秒、餐點等幾秒以後才會想去、使用和洗手秒數、洗手台客滿等幾秒、隊伍滿了幾秒後再試
    /* 坐著加點（規則 18；0＝舊的做法，吃完一份就結帳；競賽固定用舊的做法）。stay：坐下後最多待幾秒、ev：每隔幾秒考慮一次、p：每次加點的機率、max：每種客人最多點幾份（含第一份）、bud：預算是第一份價格的幾倍、cat：想加點飲料／甜點／其他的比重、
     * again：剛喝完飲料時續同一杯的機率、pat：等人來點餐最多幾秒、cut：等不到扣幾分滿意度、take：桌邊點餐幾秒、long：有人等座位時還會繼續坐的客人比例、drag 和 ema：平均每桌點餐次數變多時，新客人減少多少、平均值更新多快 */
    more: { stay: [120, 300], ev: [15, 25], p: 0.6, max: { student: 2, resident: 2, adventurer: 3, professor: 3, merchant: 3, spirit: 4, guardian: 4, noble: 5, royal: 5 }, bud: [2, 6], cat: { drink: 40, sweet: 30, other: 30 }, again: 0.5, pat: 40, cut: 5, take: 1.5, long: 0.3, drag: 0.85, ema: 0.05 },
    /* 顧客意見（規則 19；0＝關掉）。只做紀錄，不影響滿意度、收入和來客數。keep：最多保留幾筆評論、hold：其中還沒處理的差評最多保留幾筆、star：滿意度幾分以上是 5、4、3、2 星、items：一筆最多記幾樣餐點、
     * wait／fast：等餐超過幾秒、幾秒內上菜、pay：結帳排隊超過幾秒、seat：等座位超過幾秒、deco：裝飾幾分以上、clean：整潔低於幾分、fine：料理品質第幾級以上（2＝優良）。
     * say：對話氣泡顯示幾秒、同一位客人隔幾秒、每次來店幾句、電腦和手機同時最多幾個（只影響畫面） */
    rev: { keep: 100, hold: 60, star: [90, 75, 55, 35], items: 5, wait: 45, fast: 15, pay: 30, seat: 20, deco: 80, clean: 60, fine: 2, say: { sec: 3, gap: 10, max: 3, pc: 4, phone: 2 } },
    worker: { speed: 3.1, cook: 0.9, take: 0.35, give: 0.4, pay: 0.9, clean: 1.3, sweep: 1.0, queue: 8 },
    rateStep: 0.06,               // 每則評價影響店鋪評價多少
    angry: 12,                    // 生氣離開時的滿意度
    autosave: 10, hiddenMax: 60,  // 每幾秒存檔；離開畫面超過幾秒就暫停
    keepLedger: 400, keepDays: 60, keepCal: 100, tz: 8, // 流水、營業日、日曆日各保留幾筆；報表用台灣時間
    /* 員工。職業的薪水、介紹費在 people.js 的 job */
    staff: {
      max: [[1, 2], [3, 3], [4, 4], [5, 5], [7, 7], [9, 8], [11, 9], [14, 11], [18, 13], [23, 15], [30, 17], [40, 19], [52, 22]], // [店鋪等級, 最多幾位]
      ability: [1, 5], speed: [0.88, 1.2],       // 應徵者的能力（整數）和腳程倍率範圍
      abWork: 0.07, lvWork: 0.04, lvWage: 0.06, abWage: 0.09, // 能力、等級每高 1：工作快幾成；薪水多幾成
      fine: 0.05,                                // 廚師和咖啡師的能力每 1 點，品質升一級的機率（不會超過熟練度的上限）
      maxLv: 20, expBase: 30, expPow: 1.4,       // 員工升級需要做幾件工作＝expBase × 等級 ^ expPow
      drain: 0.55, low: 18, wake: 75, rest: 2.2, // 每件工作扣體力；低於 low 去休息，回到 wake 再上工；休息每秒恢復
      mood: { start: 80, paid: 4, owe: -30, tired: -0.15, bonus: 25, boss: 2, slow: 0.8, fast: 1.1 }, // 準時發薪、欠薪、每次累到休息、發獎金、有店長時每天多加；心情 0 和 100 時的速度倍率
      bonus: 0.3,                                // 獎金是日薪的幾成；每位每個營業日一次
      boss: 1.06, bossLate: 5,                   // 店長在場時全體速度倍率；工作放著超過幾秒，店長才去補位
      think: 0.3, refresh: 200                   // 幾秒找一次工作；換一批應徵者的價格（每個營業日結束會免費換）
    },
    pass: { free: 'pass-basic', late: 20, plate: 1.5, far: 6, two: { tray: [[1, 2], [8, 3], [15, 4]], me: 2, near: 4, more: 0.35, help: 8, wait: 10, want: 15 } }, // two（規則 25，0＝不使用）：tray 員工幾級一次端幾份、me 自己端幾份、near 順路送幾步以內的桌子、more 每多拿一份幾秒、help 餐點等幾秒後別人可以支援、wait 同桌一起送最多等幾秒、want 指定的人忙超過幾秒就換人
    // 出餐櫃（規則 22，0＝不使用）：free 送給每間店的那一座；餐點在設備上超過 late 秒還沒人端去櫃子，服務生就直接來拿；plate 廚師盛盤幾秒；far 離設備超過幾步就提醒太遠
    /* 餐具循環（規則 26，0＝不使用）：list 每種餐具 [名稱, 單價]；free 送給每間店的三座；gift 店鋪幾級送每種幾件；back、rack 一座回收櫃、餐具櫃放幾件；batch 一批洗幾件、sec＋each×件數＝幾秒、slow 不是洗碗員要幾倍；
       min 累積幾件、old 放了幾秒就去洗；put 放下或拿取幾秒；near 收桌時幾步以內的髒桌順路一起收；buy 一次最多買幾件 */
    ware: { list: { cup: ['咖啡杯', 20], tea: ['茶杯', 20], glass: ['玻璃杯', 15], plate: ['大餐盤', 30], sweet: ['甜點盤', 20], soup: ['湯碗', 25], deep: ['深餐盤', 30], ice: ['冰淇淋杯', 25] }, free: ['dw-sink', 'dw-back', 'dw-rack'], gift: [[1, 12], [20, 18], [35, 24], [50, 30]], back: 24, rack: 240, batch: 8, sec: 2, each: 0.5, slow: 1.5, min: 4, old: 20, put: 0.6, near: 8, buy: 20 },
    back: ['kitchen', 'depot'], // 客人不能走的分區地板（規則 53）：廚房、倉庫
    vip: { tier: [300, 1000, 2500, 6000, 12000], name: ['普通會員', '白銀會員', '黃金 VIP', '白金 VIP', '星辰 VIP'], vl: 2, fee: 10, max: 20, high: 15, will: [1, 0.9, 0.75, 0.5, 0.25], fair: 40, wait: 45, nice: 0.6 }, // VIP 區（規則 52）：會員門檻（累積消費）、名稱、預設最低等級、預設服務費、最高服務費、超過多少會嫌貴、服務費 0／5／10／15／20% 時幾成的一般客人願意付、一般訂單等幾秒就排到最前面、上菜超過幾秒覺得不值得、多舒適會稱讚
    line: { max: 12, sit: 0.6, cut: 0.7, deco: 80, dirt: 0.34, nice: 0.6, stand: 20, call: 15, more: 10 }, // 現場候位區（規則 51）：全店最多幾位在等（門口的也算）、坐著時耐心減少的速度、最多減免幾成、裝飾值到多少最舒適、地上每個髒汙打折、多舒適會稱讚、站多久會抱怨、叫號後走路時間再加幾秒、提醒後再等幾秒
    bus: { wait: 15, line: 3, far: 3, put: 0.8, max: 90 }, // 客人自己收碗盤（規則 50）：回收櫃滿了最多等幾秒、「混合」時前面排幾位就改由員工收、排一位當作多走幾格、放下要幾秒、端著最多幾秒
    sw: 1, // 商品經營設定：每種商品各自的開關（規則 27，0＝不使用）
    supply: 1, // 進貨和販售分開（規則 26，0＝照舊只看點餐菜單）：貨架、蛋糕櫃要賣的自製商品，原料也會列入進貨
    jam: { pay: 5, ready: 3, cook: 4, dirty: 3, hold: 8 }, // 塞車提示：排隊結帳、等上菜、等製作、髒桌超過幾個，而且持續 hold 秒才提醒
    auto: { keep: 20, min: 5, max: 60, every: 5, goods: 10, gmax: 40 }, // 店長自動進貨：預設補到幾份、可調範圍、幾秒檢查一次
    off: { min: 300, max: 28800, rate: 0.4, cook: 7, serve: 6, pay: 9, self: 3, dirty: 0.7, tired: 0.8 }, // 離線：最少和最多算幾秒、淨收益倍率；每位員工每分鐘能煮、送、收幾份；沒有收銀員時每分鐘收幾份；沒有清潔員的產能；休息造成的折扣
    net: { every: 240, max: 900, wait: 45 }, // 雲端：每幾秒送一批、最多累積幾秒沒送出就暫停（要小於 GAS 的 CF_BANK）、等回應幾秒
    /* 商業街。say：評價只能選固定的句子 */
    street: {
      need: 5, me: 80, owner: 50, day: 5, lv: 5, age: 7,   // 幫忙：做幾件算一次、幫忙的人和店主各得多少、每天幾次有獎勵、雙方店鋪至少幾級、帳號至少建立幾天
      cut: 0.3, dine: 10,                                  // 買料理：店主分到幾成、每天最多買幾份
      gift: 3, giftMax: 10, giftGet: 5,                    // 送食材：每天送幾次、每次最多幾份、每天最多收到幾次
      fav: 50, say: ['很好吃，還想再來！', '店裡好漂亮', '老闆很用心', '氣氛很舒服', '員工很親切', '座位再多一點會更好', '菜單再豐富一點會更好', '打掃再乾淨一點會更好']
    },
    /* 競賽。大家的店、食材、客人都一樣；add 是在新店之外多擺的家具 */
    race: {
      max: 4, sec: [180, 300], late: 60, sat: 0.3, fail: 15,          // 人數上限、可選秒數、結束後最多等幾秒交成績、每位客人滿意度 1 分加幾分、失敗一單扣幾分
      coin: [200, 140, 100, 70], pts: [10, 6, 4, 2], day: 5, pair: 3, // 各名次的咖啡幣、週積分；每天幾場有獎勵、同一位對手每天幾場有獎勵
      kinds: {
        solo: { name: '小店快手', tip: '沒有員工，全部自己來', lv: 5, size: 8, boost: 1.9, crew: [], menu: ['cookie', 'milktea', 'cocoa', 'toast', 'honeytea'], add: [['table-round', 2, 7, 0], ['chair-wood', 1, 7, 0], ['chair-wood', 3, 7, 2]] },
        crew: { name: '午茶尖峰', tip: '有廚師和咖啡師，你負責送餐、收銀、清潔', lv: 12, size: 10, boost: 2, crew: ['chef', 'barista'], menu: ['cookie', 'milktea', 'cocoa', 'toast', 'latte', 'pudding'], add: [['oven', 0, 2, 0], ['bar', 6, 0, 1], ['table-round', 2, 8, 0], ['chair-wood', 1, 8, 0], ['chair-wood', 3, 8, 2], ['table-round', 8, 5, 0], ['chair-wood', 8, 4, 1], ['chair-wood', 8, 6, 3], ['table-round', 6, 8, 0], ['chair-wood', 5, 8, 0], ['chair-wood', 7, 8, 2]] }
      }
    },
    /* 合作經營：2～4 人一起顧店主的店。jobs 件工作換一次 coin；同一間店每天一次、每人每天最多 day 次；buy：合夥人每個營業日可以用店裡多少咖啡幣進貨 */
    coop: { jobs: 20, coin: 150, day: 3, stay: 180, buy: 1500, hold: 120, away: 8, keep: 200, snap: 3000, logs: 400, roles: { host: '店主', mate: '合夥人', staff: '員工', guest: '訪客' } }, // stay：至少待幾秒才有獎勵；hold：店主斷線保留幾秒；away：合作的人斷線幾秒後先離開店面；keep：最多記幾個人；snap、logs：幾步或幾個動作後重發一次整間店
    /* 排行榜：每週營業額和競賽積分的前 10 名有獎勵 */
    rank: { top: 50, coin: [1000, 700, 500, 300, 300, 300, 300, 300, 300, 300], rev: 3 }, // rev：商業街至少幾則評價才上榜
    event: { inc: 3, exp: 3, guest: 2, goals: 5, coin: 5000 }, // 活動倍率、目標數、每個目標獎勵的上限
    /* 貨架、倉庫、自助購物（shop.js） */
    shop: {
      wh: [[60, 0, 1], [120, 2000, 3], [220, 6000, 8], [400, 16000, 15], [700, 40000, 26], [1200, 90000, 40], [2000, 180000, 52]], // 成品倉庫：放幾件、擴充價格、需要的店鋪等級
      up: [0.8, 1.4], low: 0.25,                 // 貨架升到 2、3 級的價格（原價的幾倍）；庫存低於幾成提醒缺貨
      price: [0.5, 2], will: 0.6,                // 售價可以調的範圍；客人最多願意比建議售價多付幾成
      perShelf: 0.35, perItem: 0.05,             // 每座貨架、每件商品每分鐘帶來幾位客人
      crowd: [[1, 14, 14], [20, 18, 18], [35, 22, 22], [50, 28, 28]], // 店鋪等級、每分鐘最多幾位、店裡最多同時幾位在逛
      items: 3, take: 0.7, wait: 20, swap: 0.65, // 一次最多買幾種、拿一件幾秒、缺貨時等幾秒、改買同類的機率
      eat: 0.4, hold: 12,                        // 想內用的機率；沒有座位最多等幾秒，之後改外帶
      exp: 0.5, expBuy: 0.08,                    // 自己做的商品得到料理經驗的幾成；進貨的商品依售價給經驗
      pay: 0.2,                                  // 收銀時每多一件多花幾秒
      box: 4, load: 0.6, lay: 0.35,              // 補貨員一趟搬幾件（再加能力）、取貨幾秒、放一件幾秒
      spare: 6,                                  // 廚師自動做成品時，每種原料至少留幾份給客人點的餐
      ships: 3,                                  // 同時最多幾批貨在路上
      sup: [ // 供應商：需要的等級、進價倍率、送到要幾秒（離線也算）、最少訂幾件、送哪幾類。街角批發（立刻到貨、原價）不用列在這裡
        { key: 'bulk', name: '星空批發', lv: 10, rate: 0.88, sec: 150, min: 20, types: ['snack', 'daily', 'drink', 'gift', 'magic'] },
        { key: 'farm', name: '晨露農場', lv: 20, rate: 0.85, sec: 90, min: 10, types: ['fresh', 'cold', 'flower'] },
        { key: 'port', name: '月港貿易', lv: 20, rate: 0.75, sec: 600, min: 80, types: ['snack', 'daily', 'drink', 'gift', 'magic'] }
      ],
      batch: 12, bake: [2, 0.8],                 // 一批最多幾份；時間＝料理秒數 ×（2＋0.8×份數）
      money: { student: 130, resident: 180, adventurer: 220, professor: 260, merchant: 420, noble: 700, royal: 1200, spirit: 900, guardian: 1000 } // 每種客人的預算
    },
    gear: { roles: ['oven', 'bar', 'stove', 'register', 'self'], cost: [0.9, 1.8], fx: [1, 0.85, 0.7], lv: [8, 18] }, // 設備升到 2、3 級：價格（原價的幾倍）、時間變成幾成、需要的店鋪等級
    nameMax: 12
  };
  C.need = function (lv) { return lv >= C.cfg.maxLv ? 0 : Math.floor(C.cfg.expBase * Math.pow(lv, C.cfg.expPow)); };
  /* 新手任務：k 對應 S.tot 的累計數字 */
  C.quests = [
    { id: 'q1', t: '招待 3 位客人', k: 'sold', n: 3, coin: 100 },
    { id: 'q2', t: '清理 5 次桌子或地板', k: 'clean', n: 5, coin: 100 },
    { id: 'q3', t: '擺放 3 件新家具', k: 'place', n: 3, coin: 200 },
    { id: 'q4', t: '做出 1 份優良以上的料理', k: 'fine', n: 1, coin: 200 },
    { id: 'q5', t: '完成 1 個營業日', k: 'days', n: 1, coin: 300 },
    { id: 'q6', t: '僱用第 1 位員工', k: 'hire', n: 1, coin: 400 },
    { id: 'q7', t: '員工完成 50 件工作', k: 'help', n: 50, coin: 500 },
    { id: 'q8', t: '招待 200 位客人', k: 'sold', n: 200, coin: 1000 },
    { id: 'q9', t: '到商業街幫忙別人的店 1 次', k: 'mate', n: 1, coin: 500 }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
/* 食材：id: { name, price 進貨單價 }（nw 的意思和料理一樣）。圖片在 assets.js 的 ing。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.ing = {
    flour: { name: '麥粉', price: 2 }, sugar: { name: '星砂糖', price: 1 }, butter: { name: '奶油', price: 4 }, milk: { name: '鮮奶', price: 4 },
    tea: { name: '茶葉', price: 3 }, honey: { name: '蜂蜜', price: 5 }, cocoa: { name: '可可豆', price: 5 }, bread: { name: '吐司', price: 5 }, star: { name: '星光粉', price: 4 },
    coffee: { name: '咖啡豆', price: 6 }, egg: { name: '雞蛋', price: 4 }, lemon: { name: '檸檬', price: 4 }, rice: { name: '白米', price: 3 }, veg: { name: '鮮蔬', price: 4 }, herb: { name: '香草', price: 5 }, pearl: { name: '黑珍珠', price: 4 },
    berry: { name: '莓果', price: 6 }, orange: { name: '柳橙', price: 5 }, mush: { name: '森林菇', price: 7 }, nut: { name: '栗子', price: 8 }, meat: { name: '鮮肉', price: 12 }, fish: { name: '溪魚', price: 12 }, moon: { name: '月露珠', price: 16 },
    /* 規則 14：一般食材。圖和進貨商品相同，但庫存分開 */
    salt: { name: '海鹽', price: 1, nw: 14 }, brown: { name: '紅糖', price: 2, nw: 14 }, garlic: { name: '大蒜', price: 3, nw: 14 }, cinna: { name: '肉桂', price: 6, nw: 14 }, maple: { name: '楓糖漿', price: 7, nw: 14 }, matcha: { name: '抹茶粉', price: 7, nw: 14 }, vanil: { name: '香草莢', price: 9, nw: 14 },
    cream: { name: '鮮奶油', price: 6, nw: 14 }, choc: { name: '巧克力', price: 7, nw: 14 }, cheese: { name: '起司', price: 8, nw: 14 }, straw: { name: '草莓', price: 6, nw: 14 }, blue: { name: '藍莓', price: 7, nw: 14 }, almond: { name: '杏仁', price: 7, nw: 14 }, hazel: { name: '榛果', price: 8, nw: 14 },
    potato: { name: '馬鈴薯', price: 3, nw: 14 }, onion: { name: '洋蔥', price: 3, nw: 14 }, corn: { name: '玉米', price: 4, nw: 14 }, basil: { name: '羅勒', price: 5, nw: 14 }, broc: { name: '花椰菜', price: 5, nw: 14 }, violet: { name: '紫羅蘭', price: 9, nw: 14 },
    /* 規則 41：新蛋糕和各國料理用的水果、蔬菜。圖和進貨商品相同，但庫存分開 */
    mango: { name: '芒果', price: 7, nw: 41 }, peach: { name: '水蜜桃', price: 6, nw: 41 }, grape: { name: '葡萄', price: 6, nw: 41 }, kiwi: { name: '奇異果', price: 5, nw: 41 }, cherry: { name: '櫻桃', price: 8, nw: 41 }, pine: { name: '鳳梨', price: 6, nw: 41 }, apple: { name: '蘋果', price: 5, nw: 41 }, pumpkin: { name: '南瓜', price: 4, nw: 41 }, bean: { name: '紅豆', price: 3, nw: 41 }, peanut: { name: '花生', price: 4, nw: 41 }, melon: { name: '西瓜', price: 4, nw: 41 }, rose: { name: '食用玫瑰', price: 8, nw: 41 }, tomato: { name: '番茄', price: 4, nw: 41 }, lettuce: { name: '萵苣', price: 3, nw: 41 }, carrot: { name: '紅蘿蔔', price: 3, nw: 41 }, cham: { name: '洋甘菊', price: 6, nw: 41 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
/* 料理：lv 解鎖等級、use 食譜 {食材: 數量}、price 基礎售價、sec 製作秒數、eq 需要的設備、exp 結帳得到的經驗。
 * 成本一律由食譜計算（C.dishCost），這裡不要另外寫成本。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.dish = {
    cookie: { name: '星光餅乾', cat: 'sweet', lv: 1, price: 25, sec: 5, eq: 'oven', exp: 5, use: { flour: 2, butter: 1, sugar: 1 } },
    milktea: { name: '星語奶茶', cat: 'drink', lv: 1, price: 45, sec: 8, eq: 'bar', exp: 9, use: { tea: 1, milk: 2, star: 1 } },
    cocoa: { name: '暖心可可', cat: 'drink', lv: 1, price: 48, sec: 8, eq: 'bar', exp: 9, use: { cocoa: 2, milk: 1, sugar: 2 } },
    toast: { name: '奶油吐司', cat: 'bake', lv: 1, price: 35, sec: 6, eq: 'oven', exp: 7, use: { bread: 1, butter: 2 } },
    honeytea: { name: '蜂蜜紅茶', cat: 'drink', lv: 1, price: 32, sec: 5, eq: 'bar', exp: 6, use: { tea: 1, honey: 1, sugar: 1 } },
    latte: { name: '星語拿鐵', cat: 'drink', lv: 2, price: 58, sec: 8, eq: 'bar', exp: 12, use: { coffee: 2, milk: 2 } },
    pudding: { name: '焦糖布丁', cat: 'sweet', lv: 2, price: 62, sec: 10, eq: 'oven', exp: 12, use: { egg: 2, milk: 2, sugar: 3 } },
    lemonade: { name: '月光檸檬水', cat: 'drink', lv: 3, price: 52, sec: 5, eq: 'bar', exp: 10, use: { lemon: 3, sugar: 2 } },
    omelet: { name: '黃金歐姆蛋', cat: 'meal', lv: 3, price: 78, sec: 9, eq: 'stove', exp: 16, use: { egg: 3, butter: 1, veg: 1 } },
    riceball: { name: '月夜飯糰', cat: 'meal', lv: 4, price: 70, sec: 7, eq: 'stove', exp: 14, use: { rice: 4, herb: 1 } },
    croissant: { name: '金黃可頌', cat: 'bake', lv: 4, price: 76, sec: 6, eq: 'oven', exp: 15, use: { flour: 3, butter: 3 }, nw: 2 },
    bubbletea: { name: '珍珠奶茶', cat: 'drink', lv: 5, price: 76, sec: 8, eq: 'bar', exp: 15, use: { tea: 2, milk: 2, pearl: 2, sugar: 1 } },
    tart: { name: '莓果塔', cat: 'sweet', lv: 6, price: 96, sec: 12, eq: 'oven', exp: 19, use: { flour: 3, butter: 2, berry: 2 } },
    orangejuice: { name: '陽光柳橙汁', cat: 'drink', lv: 7, price: 72, sec: 5, eq: 'bar', exp: 14, use: { orange: 4 } },
    creamsoup: { name: '松露濃湯', cat: 'meal', lv: 8, price: 110, sec: 11, eq: 'stove', exp: 22, use: { mush: 3, milk: 2, butter: 1 } },
    shortcake: { name: '草莓鮮奶油蛋糕', cat: 'sweet', lv: 9, price: 126, sec: 10, eq: 'oven', exp: 24, use: { flour: 2, egg: 2, milk: 1, berry: 2, sugar: 2 }, nw: 2 },
    chestcake: { name: '栗子蜂蜜蛋糕', cat: 'sweet', lv: 10, price: 128, sec: 14, eq: 'oven', exp: 26, use: { flour: 2, egg: 2, honey: 1, nut: 2 } },
    curry: { name: '森林咖哩', cat: 'meal', lv: 12, price: 140, sec: 14, eq: 'stove', exp: 28, use: { rice: 2, meat: 1, veg: 3, herb: 1 } },
    macaron: { name: '星彩馬卡龍', cat: 'sweet', lv: 13, price: 138, sec: 10, eq: 'oven', exp: 27, use: { egg: 3, sugar: 4, nut: 1, berry: 1 }, nw: 2 },
    berryfizz: { name: '莓果氣泡飲', cat: 'drink', lv: 14, price: 108, sec: 6, eq: 'bar', exp: 22, use: { berry: 3, sugar: 2, lemon: 1 } },
    yogurt: { name: '草莓優格', cat: 'sweet', lv: 16, price: 122, sec: 6, eq: 'bar', exp: 24, use: { milk: 3, berry: 2, honey: 1 } },
    risotto: { name: '金黃燉飯', cat: 'meal', lv: 18, price: 168, sec: 14, eq: 'stove', exp: 34, use: { rice: 3, mush: 2, butter: 2, egg: 1 } },
    parfait: { name: '彩虹聖代', cat: 'sweet', lv: 20, price: 156, sec: 9, eq: 'bar', exp: 32, use: { milk: 3, berry: 2, orange: 1, honey: 1, star: 1 }, nw: 2 },
    cloudpudding: { name: '雲朵奶酪', cat: 'sweet', lv: 21, price: 158, sec: 12, eq: 'oven', exp: 32, use: { milk: 4, egg: 2, star: 1, honey: 1 } },
    stew: { name: '暖陽燉湯', cat: 'meal', lv: 24, price: 196, sec: 15, eq: 'stove', exp: 39, use: { meat: 2, veg: 3, herb: 1 } },
    starfizz: { name: '星空氣泡水', cat: 'drink', lv: 27, price: 150, sec: 6, eq: 'bar', exp: 30, use: { lemon: 2, star: 3, sugar: 2 } },
    flowercake: { name: '花漾糕', cat: 'sweet', lv: 30, price: 205, sec: 14, eq: 'oven', exp: 41, use: { flour: 3, egg: 2, berry: 2, star: 1 } },
    herbsoup: { name: '星草清湯', cat: 'meal', lv: 34, price: 225, sec: 13, eq: 'stove', exp: 45, use: { herb: 4, mush: 2, veg: 2 } },
    smoothie: { name: '楊桃冰沙', cat: 'drink', lv: 38, price: 205, sec: 7, eq: 'bar', exp: 41, use: { orange: 3, milk: 2, honey: 2, star: 1 } },
    grillfish: { name: '香烤溪魚', cat: 'meal', lv: 43, price: 280, sec: 16, eq: 'stove', exp: 56, use: { fish: 3, herb: 2, lemon: 1 } },
    nightcake: { name: '星夜蛋糕', cat: 'sweet', lv: 47, price: 300, sec: 16, eq: 'oven', exp: 60, use: { flour: 3, egg: 3, berry: 2, star: 3, moon: 1 }, nw: 2 },
    skewer: { name: '醬燒肉串', cat: 'meal', lv: 50, price: 320, sec: 16, eq: 'stove', exp: 64, use: { meat: 3, honey: 2, herb: 1 } },
    moonpotion: { name: '月露魔藥', cat: 'drink', lv: 57, price: 310, sec: 9, eq: 'bar', exp: 62, use: { moon: 2, star: 3, berry: 1 } },
    nectar: { name: '皇家蜜露', cat: 'drink', lv: 65, price: 360, sec: 9, eq: 'bar', exp: 72, use: { moon: 2, honey: 4, herb: 1 } },
    feast: { name: '豐收拼盤', cat: 'meal', lv: 75, price: 480, sec: 20, eq: 'stove', exp: 96, use: { meat: 2, fish: 1, bread: 2, berry: 3, moon: 1 } },
    /* 規則 11：咖啡 10、茶飲 10、餐點 10。只有客人內用點，不是貨架商品 */
    macchiato: { name: '焦糖瑪奇朵', cat: 'drink', lv: 4, price: 66, sec: 8, eq: 'bar', exp: 13, use: { coffee: 2, milk: 1, sugar: 2 }, nw: 11 },
    nutlatte: { name: '堅果拿鐵', cat: 'drink', lv: 8, price: 82, sec: 8, eq: 'bar', exp: 16, use: { coffee: 2, milk: 1, nut: 1 }, nw: 11 },
    starlatte: { name: '星芒拿鐵', cat: 'drink', lv: 11, price: 98, sec: 8, eq: 'bar', exp: 20, use: { coffee: 2, milk: 2, star: 1 }, nw: 11 },
    moonlatte: { name: '月光拿鐵', cat: 'drink', lv: 15, price: 116, sec: 8, eq: 'bar', exp: 23, use: { coffee: 2, milk: 2, honey: 1 }, nw: 11 },
    mocha: { name: '黑巧克力摩卡', cat: 'drink', lv: 19, price: 138, sec: 9, eq: 'bar', exp: 28, use: { coffee: 2, cocoa: 2, milk: 2 }, nw: 11 },
    vienna: { name: '蜂蜜維也納咖啡', cat: 'drink', lv: 24, price: 154, sec: 9, eq: 'bar', exp: 31, use: { coffee: 2, honey: 2, milk: 2 }, nw: 11 },
    nightcoffee: { name: '紫夜冰咖啡', cat: 'drink', lv: 30, price: 168, sec: 7, eq: 'bar', exp: 34, use: { coffee: 3, milk: 1, berry: 1 }, nw: 11 },
    roselatte: { name: '玫瑰拿鐵', cat: 'drink', lv: 36, price: 196, sec: 8, eq: 'bar', exp: 39, use: { coffee: 2, milk: 2, herb: 2 }, nw: 11 },
    auroralatte: { name: '極光拿鐵', cat: 'drink', lv: 45, price: 220, sec: 9, eq: 'bar', exp: 44, use: { coffee: 2, milk: 3, star: 4 }, nw: 11 },
    crowncoffee: { name: '月冠特調咖啡', cat: 'drink', lv: 60, price: 290, sec: 9, eq: 'bar', exp: 58, use: { coffee: 3, milk: 2, honey: 1, star: 1, moon: 1 }, nw: 11 },
    ambertea: { name: '蜂巢琥珀茶', cat: 'drink', lv: 6, price: 74, sec: 6, eq: 'bar', exp: 15, use: { tea: 2, honey: 2, lemon: 1 }, nw: 11 },
    fruittea: { name: '水果冰茶', cat: 'drink', lv: 9, price: 88, sec: 6, eq: 'bar', exp: 18, use: { tea: 2, orange: 2, herb: 1 }, nw: 11 },
    berryshake: { name: '草莓奶昔', cat: 'drink', lv: 12, price: 102, sec: 7, eq: 'bar', exp: 20, use: { berry: 2, milk: 2, sugar: 2 }, nw: 11 },
    blueyogurt: { name: '藍莓優格飲', cat: 'drink', lv: 17, price: 130, sec: 7, eq: 'bar', exp: 26, use: { berry: 2, milk: 3, star: 1 }, nw: 11 },
    nighttea: { name: '星夜漸層茶', cat: 'drink', lv: 22, price: 154, sec: 7, eq: 'bar', exp: 31, use: { tea: 3, lemon: 2, star: 2, berry: 1 }, nw: 11 },
    moonlemon: { name: '弦月檸檬氣泡', cat: 'drink', lv: 26, price: 152, sec: 6, eq: 'bar', exp: 30, use: { lemon: 4, honey: 1, star: 1, sugar: 2 }, nw: 11 },
    rosetea: { name: '玫瑰花茶', cat: 'drink', lv: 33, price: 180, sec: 7, eq: 'bar', exp: 36, use: { tea: 3, herb: 3, honey: 1 }, nw: 11 },
    jadefruit: { name: '翡翠鮮果飲', cat: 'drink', lv: 41, price: 222, sec: 7, eq: 'bar', exp: 44, use: { orange: 3, lemon: 2, herb: 2, star: 1 }, nw: 11 },
    rainbowstar: { name: '彩虹星星飲', cat: 'drink', lv: 50, price: 240, sec: 8, eq: 'bar', exp: 48, use: { berry: 2, orange: 2, lemon: 2, star: 2, sugar: 2 }, nw: 11 },
    galaxycup: { name: '銀河聖杯', cat: 'drink', lv: 72, price: 345, sec: 9, eq: 'bar', exp: 69, use: { moon: 3, star: 3, berry: 1 }, nw: 11 },
    hamtoast: { name: '熱壓火腿吐司', cat: 'meal', lv: 5, price: 86, sec: 8, eq: 'oven', exp: 17, use: { bread: 2, meat: 1 }, nw: 11 },
    salad: { name: '花園沙拉', cat: 'meal', lv: 6, price: 82, sec: 7, eq: 'bar', exp: 16, use: { veg: 4, lemon: 1 }, nw: 11 },
    moonsand: { name: '弦月可頌三明治', cat: 'meal', lv: 7, price: 104, sec: 9, eq: 'oven', exp: 21, use: { flour: 3, butter: 2, meat: 1, veg: 1 }, nw: 11 },
    starrice: { name: '星星蛋包飯', cat: 'meal', lv: 10, price: 124, sec: 12, eq: 'stove', exp: 25, use: { rice: 3, egg: 3, veg: 1, butter: 1 }, nw: 11 },
    pumpkin: { name: '金黃南瓜濃湯', cat: 'meal', lv: 14, price: 150, sec: 12, eq: 'stove', exp: 30, use: { veg: 4, milk: 3, butter: 1 }, nw: 11 },
    mushpasta: { name: '森林菇義大利麵', cat: 'meal', lv: 20, price: 178, sec: 14, eq: 'stove', exp: 36, use: { flour: 4, mush: 3, butter: 1, herb: 1 }, nw: 11 },
    gratin: { name: '黃金焗飯', cat: 'meal', lv: 27, price: 195, sec: 14, eq: 'oven', exp: 39, use: { rice: 3, meat: 1, milk: 3, butter: 1 }, nw: 11 },
    seafood: { name: '星海燉飯', cat: 'meal', lv: 38, price: 250, sec: 15, eq: 'stove', exp: 50, use: { rice: 3, fish: 2, butter: 1, herb: 1 }, nw: 11 },
    drumstick: { name: '香草烤雞腿', cat: 'meal', lv: 55, price: 300, sec: 17, eq: 'oven', exp: 60, use: { meat: 3, herb: 2, veg: 2 }, nw: 11 },
    steak: { name: '紫星牛排', cat: 'meal', lv: 68, price: 380, sec: 18, eq: 'stove', exp: 76, use: { meat: 4, butter: 2, veg: 2, star: 2 }, nw: 11 },
    /* 規則 14：用一般食材做的 17 道。只有客人內用點；同名的進貨商品是另外賣的 */
    butterbun: { name: '現烤奶油餐包', cat: 'bake', lv: 2, price: 50, sec: 6, eq: 'oven', exp: 10, use: { flour: 3, butter: 2, salt: 1 }, nw: 14 },
    berrydonut: { name: '現做草莓甜甜圈', cat: 'bake', lv: 3, price: 68, sec: 7, eq: 'oven', exp: 14, use: { flour: 2, straw: 1, egg: 1, sugar: 2 }, nw: 14 },
    garlicbread: { name: '香蒜法國長棍', cat: 'bake', lv: 5, price: 80, sec: 7, eq: 'oven', exp: 16, use: { flour: 3, garlic: 2, butter: 1, salt: 1 }, nw: 14 },
    cornsoup: { name: '玉米濃湯', cat: 'meal', lv: 6, price: 90, sec: 10, eq: 'stove', exp: 18, use: { corn: 3, potato: 1, milk: 1 }, nw: 14 },
    chocdonut: { name: '現做巧克力甜甜圈', cat: 'bake', lv: 8, price: 100, sec: 8, eq: 'oven', exp: 20, use: { flour: 2, choc: 2, egg: 1, sugar: 1 }, nw: 14 },
    cinnaroll: { name: '現烤肉桂捲', cat: 'bake', lv: 13, price: 138, sec: 9, eq: 'oven', exp: 28, use: { flour: 3, cinna: 2, brown: 2, butter: 1 }, nw: 14 },
    choccake: { name: '現做巧克力蛋糕', cat: 'sweet', lv: 16, price: 146, sec: 11, eq: 'oven', exp: 29, use: { flour: 2, choc: 2, egg: 2, cream: 1 }, nw: 14 },
    basilrice: { name: '羅勒奶油飯', cat: 'meal', lv: 17, price: 148, sec: 12, eq: 'stove', exp: 30, use: { rice: 4, basil: 1, onion: 1, butter: 1, salt: 1 }, nw: 14 },
    bluemuffin: { name: '現烤藍莓馬芬', cat: 'bake', lv: 18, price: 152, sec: 10, eq: 'oven', exp: 30, use: { flour: 3, blue: 2, egg: 2, butter: 1 }, nw: 14 },
    chocpain: { name: '現烤巧克力可頌', cat: 'bake', lv: 19, price: 160, sec: 9, eq: 'oven', exp: 32, use: { flour: 3, butter: 3, choc: 2 }, nw: 14 },
    matchacake: { name: '現做抹茶栗子蛋糕', cat: 'sweet', lv: 21, price: 168, sec: 12, eq: 'oven', exp: 34, use: { flour: 2, matcha: 2, nut: 1, cream: 1, egg: 1 }, nw: 14 },
    brocsoup: { name: '花椰菜濃湯', cat: 'meal', lv: 23, price: 180, sec: 12, eq: 'stove', exp: 36, use: { broc: 3, onion: 2, garlic: 1, cream: 1 }, nw: 14 },
    maplestar: { name: '楓糖星星麵包', cat: 'bake', lv: 25, price: 178, sec: 11, eq: 'oven', exp: 36, use: { flour: 3, maple: 2, almond: 1, cream: 1 }, nw: 14 },
    cheesecake: { name: '現做藍莓起司蛋糕', cat: 'sweet', lv: 29, price: 200, sec: 13, eq: 'oven', exp: 40, use: { cheese: 3, blue: 2, egg: 1 }, nw: 14 },
    hazeleclair: { name: '榛果閃電泡芙', cat: 'sweet', lv: 33, price: 212, sec: 12, eq: 'oven', exp: 42, use: { flour: 2, hazel: 2, choc: 1, cream: 2 }, nw: 14 },
    crepecake: { name: '現做彩虹千層', cat: 'sweet', lv: 40, price: 245, sec: 14, eq: 'oven', exp: 49, use: { flour: 3, egg: 3, cream: 3, vanil: 1 }, nw: 14 },
    violetmousse: { name: '現做紫星慕斯', cat: 'sweet', lv: 48, price: 295, sec: 15, eq: 'oven', exp: 59, use: { cream: 3, violet: 2, star: 2, berry: 1 }, nw: 14 }
  };
  /* 規則 41：餅乾 32、麵包 32、飲料 16、義式 32、美式 32、法式 32、日式 32，只有客人內用點。一段是一組：第一行是「代號開頭 分類 設備」，其餘每一道「代號|名稱|等級|售價|秒數|食譜」；經驗＝售價的五分之一。圖是 cafe/img/di-<開頭>_<代號>.webp（tools/建立咖啡館新菜單圖.cjs） */
  C.cuisine = { ck: '餅乾', it: '義式', us: '美式', fr: '法式', jp: '日式' }; // 菜單和食譜的分頁；料理的 cu
  [
    ['ck sweet oven',
      'choc|巧克力豆餅乾|3|66|6|flour3 choc1 butter2',
      'double|雙倍巧克力餅乾|7|100|7|flour3 choc2 cocoa1',
      'swirl|奶油擠花餅乾|4|74|6|flour3 butter2 berry1',
      'oat|燕麥葡萄乾餅乾|5|84|7|flour3 grape2 butter1',
      'matcha|抹茶白巧餅乾|11|128|8|flour3 matcha3 choc1',
      'velvet|紅絲絨餅乾|13|136|8|flour3 berry1 choc2 butter1',
      'lemon|檸檬糖霜餅乾|6|92|7|flour4 lemon3 sugar3',
      'straw|草莓夾心餅乾|8|110|7|flour3 straw3 cream1',
      'sand|黑白夾心餅乾|9|118|7|flour4 cocoa3 cream1',
      'peanut|花生醬餅乾|10|122|7|flour4 peanut3 butter2',
      'tile|杏仁瓦片|15|142|8|almond4 egg1 sugar2',
      'check|棋盤格餅乾|12|132|8|flour4 cocoa3 butter2',
      'window|果醬小窗餅乾|14|140|8|flour4 berry3 butter2',
      'caramel|焦糖海鹽餅乾|17|150|9|flour5 brown4 butter3 salt1',
      'finger|巧克力手指餅乾|18|154|9|flour3 egg3 choc2',
      'palm|蝴蝶酥|20|160|9|flour4 butter5 sugar4',
      'ginger|薑餅人|19|156|9|flour5 cinna2 brown5',
      'cat|貓咪餅乾|21|164|9|flour5 butter4 vanil1',
      'bear|小熊餅乾|22|168|9|flour4 cocoa4 butter2',
      'bunny|兔子餅乾|23|172|9|flour4 cream3 straw2',
      'paw|貓掌餅乾|24|176|10|flour4 straw3 cream2',
      'moon|月亮餅乾|25|180|10|flour4 lemon3 honey3',
      'cloud|雲朵餅乾|27|188|10|flour4 blue2 sugar5 egg3',
      'rainbow|彩虹餅乾|30|200|11|flour3 berry1 orange1 lemon1 blue1 violet1',
      'witch|巫師帽餅乾|32|208|11|flour4 blue3 choc2',
      'book|魔法書餅乾|34|216|11|flour4 violet3 butter2',
      'potion|魔藥瓶餅乾|36|226|12|flour4 blue3 grape2',
      'key|金鑰匙餅乾|37|230|12|flour4 honey4 butter3',
      'crown|皇冠餅乾|42|260|13|flour4 honey4 cherry3',
      'sakura|櫻花餅乾|28|192|10|flour4 rose3 butter1',
      'snow|雪花餅乾|39|240|12|flour5 sugar7 cream5',
      'pumpkin|南瓜餅乾|16|146|8|flour3 pumpkin5 butter2'],
    ['br bake oven',
      'pine|菠蘿麵包|2|48|6|flour4 butter1 sugar3',
      'onion|蔥花麵包|3|62|7|flour4 veg2 egg1',
      'floss|肉鬆麵包|6|86|7|flour5 meat1',
      'bean|紅豆麵包|4|74|7|flour4 bean3 milk1',
      'crumb|奶酥麵包|5|80|7|flour4 butter2 milk1',
      'dog|熱狗麵包|9|106|8|flour4 meat1 butter2',
      'corn|玉米起司麵包|10|114|8|flour4 corn3 cheese1',
      'cust|克林姆麵包|7|92|8|flour4 egg2 milk1 butter1',
      'curry|咖哩麵包|15|142|9|flour4 meat1 onion2 cinna1',
      'salt|鹽可頌|11|120|9|flour5 butter4 salt2',
      'taro|芋頭麵包|12|128|9|flour4 potato4 milk3',
      'matcha|抹茶紅豆捲|17|148|10|flour4 matcha3 bean2',
      'shell|巧克力螺旋麵包|14|140|9|flour4 choc3 cream1',
      'mexico|墨西哥麵包|8|98|8|flour4 butter3 egg1',
      'cream|生乳包|20|160|10|flour3 cream3 milk2',
      'straw|草莓夾心麵包|16|146|9|flour4 straw2 cream2',
      'rustic|鄉村圓麵包|13|136|9|flour8 salt2 butter3',
      'walnut|核桃葡萄乾麵包|26|182|11|flour4 nut2 grape2',
      'foca|佛卡夏|21|164|10|flour5 tomato3 herb3',
      'bagel|貝果|9|106|8|flour7 honey2 salt1',
      'bluebag|藍莓貝果|22|166|10|flour5 blue4',
      'pretzel|椒鹽捲餅|18|152|10|flour6 butter4 salt3',
      'scone|英式司康|24|174|11|flour5 butter3 berry2',
      'brioche|布里歐|23|170|11|flour4 butter4 egg3',
      'braid|辮子麵包|27|184|11|flour5 egg4 honey2',
      'rye|黑麥麵包|28|188|11|flour6 brown4 nut2',
      'stick|起司條|19|156|10|flour4 cheese3',
      'danish|丹麥水果酥|31|198|12|flour3 butter3 straw2 blue2',
      'cat|貓咪吐司|33|206|12|flour5 milk4 butter3',
      'bear|小熊餐包|35|212|13|flour4 cocoa4 butter3',
      'hedge|刺蝟麵包|38|222|13|flour4 almond3 choc2',
      'moon|月亮麵包|44|244|14|flour4 lemon3 honey4 cream2'],
    ['dr drink bar',
      'earl|伯爵奶茶|4|62|7|tea3 milk2',
      'matcha|抹茶拿鐵|13|106|8|matcha2 milk3',
      'brown|黑糖珍珠鮮奶|10|92|7|brown3 pearl2 milk2',
      'thai|泰式奶茶|7|78|7|tea4 milk1 brown2',
      'ginger|薑汁熱茶|3|52|7|tea3 honey1 brown1',
      'jasmine|茉莉綠茶|6|76|7|tea5 herb1',
      'osman|桂花烏龍茶|16|122|8|tea4 honey2 cham1',
      'marsh|棉花糖熱巧克力|18|132|8|cocoa4 milk2 sugar3',
      'white|白巧克力熱飲|21|146|8|choc2 milk3 vanil1',
      'pump|南瓜拿鐵|25|158|8|coffee1 pumpkin3 milk2 cinna1',
      'black|美式咖啡|5|72|7|coffee3',
      'cappu|卡布奇諾|11|98|8|coffee2 milk2 cocoa1',
      'redbean|抹茶紅豆奶|28|164|8|matcha2 bean3 milk2',
      'taro|芋頭牛奶|20|140|8|potato3 milk5 sugar2',
      'apple|熱蘋果茶|23|154|8|tea4 apple3 cinna1',
      'cham|洋甘菊蜂蜜茶|32|176|9|cham3 honey3'],
    ['it meal stove',
      'bolo|番茄肉醬麵|8|106|10|flour3 tomato3 meat1',
      'carbo|奶油培根麵|12|138|12|flour3 meat1 cream2 egg1',
      'pesto|青醬義大利麵|14|146|13|flour4 basil4 nut1',
      'marina|番茄海鮮麵|26|200|15|flour3 tomato2 fish2',
      'aglio|蒜香辣椒麵|6|86|9|flour4 garlic3 butter1',
      'squid|墨魚麵|36|236|15|flour4 fish2 garlic3',
      'bow|蝴蝶麵沙拉|9|114|11|flour4 tomato3 basil2',
      'penne|番茄筆管麵|7|96|10|flour4 tomato2 cheese1',
      'mac|起司通心粉|11|130|12|flour4 cheese2 milk2',
      'lasa|千層麵|30|212|15|flour3 meat1 tomato2 cheese2',
      'ravi|義式餃子|24|194|14|flour4 cheese2 egg2 cream1',
      'gnoc|馬鈴薯麵疙瘩|16|156|13|potato5 flour2 tomato2 cheese1',
      'saff|番紅花燉飯|40|260|16|rice4 cheese2 butter2 herb2',
      'pumpris|南瓜燉飯|19|170|14|rice4 pumpkin3 butter1 cheese1',
      'pearis|青豆火腿燉飯|22|186|14|rice4 meat1 veg2 cream1',
      'tomris|番茄燉飯|18|164|14|rice5 tomato3 cheese1'],
    ['it meal oven',
      'marg|瑪格麗特披薩|10|122|11|flour4 tomato2 cheese1 basil1',
      'pepp|臘腸披薩|15|152|13|flour4 tomato2 meat1 cheese1',
      'four|四種起司披薩|28|206|15|flour3 cheese4 honey1',
      'hawaii|夏威夷披薩|20|176|14|flour3 pine2 meat1 cheese1',
      'vegp|蔬菜披薩|17|160|13|flour3 tomato2 mush1 cheese1 veg1',
      'calz|披薩餃|23|190|14|flour5 cheese2 meat1',
      'caprese|番茄起司沙拉|13|142|12|tomato3 cheese2 basil1',
      'brus|番茄烤麵包片|5|82|9|bread2 tomato2 garlic1',
      'melon|生火腿哈密瓜|32|218|15|melon5 meat2',
      'mozz|炸起司條|21|180|14|cheese4 flour2 egg1',
      'mines|義式蔬菜湯|9|114|11|tomato3 veg3 carrot2',
      'ball|番茄燉肉丸|25|198|14|meat2 tomato4',
      'parm|起司炸雞排|35|230|15|meat2 cheese2 tomato2',
      'lemfish|檸檬香煎魚|42|272|16|fish3 lemon3 herb1',
      'grillveg|烤蔬菜拼盤|12|138|12|veg4 tomato2 corn2',
      'aranc|炸飯糰|27|204|15|rice5 cheese3 egg2'],
    ['us meal stove',
      'burger|經典起司漢堡|7|96|10|flour2 meat1 cheese1 lettuce1',
      'twin|雙層牛肉漢堡|29|210|15|flour2 meat2 cheese2',
      'bacon|培根蛋漢堡|18|164|14|flour3 meat2 egg1',
      'chick|炸雞漢堡|13|142|12|flour3 meat1 lettuce3 egg1',
      'dog|熱狗堡|5|82|9|flour5 meat1',
      'chili|辣肉醬熱狗堡|16|156|13|flour3 meat1 tomato2 cheese1',
      'club|總匯三明治|11|130|12|bread3 meat1 egg1 lettuce1',
      'philly|起司牛肉堡|33|222|15|flour3 meat1 onion3 cheese2',
      'lob|龍蝦堡|52|320|17|flour3 fish4 butter3',
      'chzfry|起司薯條|8|106|10|potato6 cheese1',
      'fry|粗薯條|3|74|8|potato7 salt2',
      'ring|洋蔥圈|4|78|8|onion5 flour3',
      'pop|雞米花|10|122|11|meat1 flour7 salt2',
      'nacho|玉米片佐起司|14|146|13|corn4 cheese1 tomato2',
      'taco|墨西哥塔可|19|170|14|corn3 meat1 lettuce2 tomato2',
      'burrito|墨西哥捲餅|24|194|14|flour4 rice2 bean3 meat1 tomato1',
      'pancake|美式鬆餅塔|6|86|9|flour4 butter2 maple1',
      'waffle|格子鬆餅|9|114|11|flour4 straw2 cream1 egg1',
      'french|法式吐司條佐糖漿|8|106|10|bread3 egg1 maple1',
      'morning|美式早餐盤|15|152|13|egg3 meat1 potato3',
      'bene|火腿班尼迪克蛋|26|200|15|egg4 meat1 flour2 butter2',
      'cereal|早餐穀片|4|78|8|corn2 milk2 straw1',
      'rib|烤豬肋排|49|312|16|meat4 honey2',
      'bucket|炸雞桶|37|242|15|meat3 flour3',
      'wing|水牛城辣雞翅|28|206|15|meat2 garlic3 butter2',
      'turkey|烤火雞腿|45|290|16|meat3 bean3 herb2',
      'toma|戰斧牛排|66|372|18|meat5 tomato2 butter2',
      'skillet|焗烤起司通心麵|21|180|14|flour4 cheese3 milk1',
      'chow|蛤蜊巧達濃湯|31|216|15|fish2 potato3 cream2 bread1',
      'chiliB|辣豆醬|17|160|13|bean5 meat1 tomato2',
      'caesar|凱薩沙拉|12|138|12|lettuce4 meat1 cheese1',
      'corn|烤玉米|7|96|10|corn3 butter1 cheese1'],
    ['fr meal stove',
      'onion|法式洋蔥湯|10|122|11|onion5 cheese1 bread1',
      'bouil|馬賽魚湯|44|284|16|fish3 tomato3 garlic2',
      'mush|蘑菇濃湯|13|142|12|mush3 cream2',
      'vichy|馬鈴薯冷湯|11|130|12|potato5 cream2 onion1',
      'quiche|法式鹹派|19|170|14|flour4 egg2 meat1 cheese1',
      'croque|火腿起司吐司|12|138|12|bread3 meat1 cheese1',
      'madame|太陽蛋吐司|16|156|13|bread2 meat1 cheese1 egg1',
      'omel|法式歐姆蛋|9|114|11|egg4 butter2 herb1',
      'galette|鹹可麗餅|20|176|14|flour4 egg2 meat1 cheese1',
      'nicoise|尼斯沙拉|27|204|15|lettuce4 fish1 egg2 tomato2',
      'goat|山羊起司沙拉|25|198|14|lettuce4 cheese3 nut1',
      'terrine|法式凍派|39|254|16|meat3 veg2 carrot2',
      'snail|焗烤田螺|47|300|16|fish3 garlic3 butter3 herb2',
      'mussel|白醬貽貝|41|266|16|fish3 cream3 garlic2',
      'baguet|法棍三明治|14|146|13|flour4 meat1 cheese1 lettuce2',
      'plate|起司拼盤|34|224|15|cheese4 grape2 flour1',
      'beef|法式燉牛肉|48|306|16|meat3 carrot3 mush2',
      'fricas|奶油燉雞|33|222|15|meat2 cream2 mush1 onion1',
      'duck|油封鴨腿|54|322|17|meat4 potato3',
      'orange|香橙鴨胸|57|330|17|meat4 orange3',
      'rata|普羅旺斯燉菜|23|190|14|tomato4 veg4 pumpkin2',
      'sole|奶油香煎比目魚|53|320|17|fish3 butter4 lemon2',
      'frites|牛排薯條|46|296|16|meat3 potato5',
      'lamb|香草羊排|63|358|18|meat4 herb3 bread1',
      'welli|酥皮牛排|72|432|19|meat5 flour4 mush3',
      'dauph|焗烤馬鈴薯|22|186|14|potato5 cheese2 cream1',
      'scallop|焗烤扇貝|59|340|17|fish3 cheese3 cream2',
      'thermi|白醬焗烤龍蝦|74|458|20|fish4 cheese3 cream3'],
    ['fr sweet oven',
      'brulee|烤布蕾|26|184|11|cream3 egg3 brown2 vanil1',
      'suzette|香橙可麗餅|31|204|12|flour3 orange4 butter2 egg1',
      'souffle|巧克力舒芙蕾|43|266|14|choc4 egg4 sugar3',
      'croquem|焦糖泡芙塔|51|308|15|flour5 cream4 egg3 brown4'],
    ['jp meal stove',
      'nigiri|綜合握壽司|30|212|15|rice5 fish2',
      'salmon|鮭魚壽司|25|198|14|rice5 fish2',
      'tamago|玉子燒壽司|8|106|10|rice5 egg3',
      'maki|花壽司卷|15|152|13|rice5 egg2 carrot2 veg1',
      'ikura|鮭魚卵軍艦壽司|51|318|17|rice6 fish3 salt2',
      'inari|豆皮壽司|5|82|9|rice5 bean2',
      'kaisen|海鮮丼|56|326|17|rice4 fish4 egg1',
      'oyako|親子丼|14|146|13|rice4 egg2 meat1',
      'katsudon|豬排丼|21|180|14|rice5 meat1 egg2 onion1',
      'gyudon|牛丼|19|170|14|rice5 meat1 onion2 egg1',
      'unagi|鰻魚飯|60|344|17|rice4 fish4 honey2',
      'tendon|天婦羅丼|38|248|16|rice4 fish2 flour2 pumpkin2',
      'katsucurry|日式咖哩豬排飯|29|210|15|rice4 meat2 carrot2 potato2',
      'tonkatsu|炸豬排定食|32|218|15|rice3 meat2 lettuce2 lemon1',
      'tempura|天婦羅拼盤|35|230|15|fish2 flour3 pumpkin3',
      'karaage|日式炸雞|18|164|14|meat2 lemon1 flour3',
      'tonkotsu|豚骨拉麵|22|186|14|flour5 meat2 egg1 onion1',
      'miso|味噌拉麵|20|176|14|flour5 meat1 corn3 butter1',
      'shoyu|醬油拉麵|17|160|13|flour6 meat1 salt2 egg2',
      'ebiudon|炸蝦烏龍麵|24|194|14|flour6 fish2 veg1',
      'kitsune|豆皮烏龍麵|9|114|11|flour5 bean4 onion2',
      'soba|蕎麥涼麵|7|96|10|flour8 onion2 salt1',
      'yakisoba|日式炒麵|11|130|12|flour5 meat1 veg2',
      'sukiyaki|壽喜燒|62|354|18|meat4 mush2 onion2 egg1',
      'oden|關東煮|13|142|12|fish1 egg3 potato3',
      'misosoup|味噌湯|3|74|8|bean5 onion2 salt1',
      'tako|章魚燒|10|122|11|flour4 fish1 egg2',
      'okono|大阪燒|16|156|13|flour4 meat1 egg1 veg3',
      'yakitori|烤雞肉串|27|204|15|meat2 honey2 onion3',
      'chawan|茶碗蒸|12|138|12|egg5 fish1'],
    ['jp sweet oven',
      'dango|三色糰子|10|122|9|rice6 sugar3 matcha1',
      'taiyaki|鯛魚燒|15|142|10|flour5 bean5 egg2']
  ].forEach(function (L) { var h = L[0].split(' '); L.slice(1).forEach(function (s) { var a = s.split('|'), u = {}; a[5].split(' ').forEach(function (x) { var m = /^([a-z]+)(\d+)$/.exec(x); u[m[1]] = +m[2]; }); C.dish[h[0] + '_' + a[0]] = { name: a[1], cat: h[1], lv: +a[2], price: +a[3], sec: +a[4], eq: h[2], exp: Math.round(a[3] / 5), use: u, nw: 41 }; if (C.cuisine[h[0]]) C.dish[h[0] + '_' + a[0]].cu = h[0]; }); });
  C.dishCat = { sweet: '甜點', bake: '烘焙', drink: '飲品', meal: '主餐' };
  C.eqName = { oven: '魔法烤爐', bar: '飲品吧台', stove: '魔法爐台' };
  C.rec = function (k) { return C.dish[k] || C.goods[k]; }; // 做法：料理，或整顆蛋糕這種不在菜單上的自製商品
  C.dishCost = function (id) { var g = C.goods[id], u, s = 0; if (g && g.cut) return Math.round(C.dishCost(g.cut) / C.cfg.cake.cut); u = C.rec(id).use; Object.keys(u).forEach(function (k) { s += u[k] * C.ing[k].price; }); return s; };
})(typeof window !== 'undefined' ? window : globalThis);
/* 家具。size [長, 寬]＝朝向 0 時占的格數，轉 90 度會對調；dirs 可以轉幾個方向；role 功能；deco 裝飾值；seat 座位數；
 * use：使用時站的位置　front＝正面那一格、around＝四周任一格；flat 地毯（可以走過去）；wall 掛在牆上；one 至少要留一件；
 * live 動態擺飾每秒播幾格（圖片是 fa-<id>.webp，橫排 4 格）；glow 光暈的高度。
 * nw 第幾版內容才有的（見 config.js 的 rules）；top 桌面高度，沒寫就是一般桌子。
 * 長邊最多 2 格：再長會讓人物的前後順序出錯（測試會擋下來）。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.fu = {
    'table-round': { name: '圓木桌', cat: 'seat', price: 180, lv: 1, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 2, top: 0.98 },
    'table-star': { name: '星辰圓桌', cat: 'seat', price: 520, lv: 3, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 6, top: 0.98 },
    'table-long': { name: '雙人長桌', cat: 'seat', price: 420, lv: 2, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 4 },
    'chair-wood': { name: '木椅', cat: 'seat', price: 80, lv: 1, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 1 },
    'chair-velvet': { name: '紫絨椅', cat: 'seat', price: 260, lv: 2, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 4 },
    'table-square': { name: '星巾方桌', cat: 'seat', price: 300, lv: 2, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 4, nw: 2, top: 0.8 },
    'table-marble': { name: '白玉圓桌', cat: 'seat', price: 460, lv: 3, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 6, nw: 2, top: 0.92 },
    'table-stump': { name: '蘑菇樹樁桌', cat: 'seat', price: 540, lv: 4, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 7, nw: 2, top: 0.96 },
    'table-violet': { name: '紫絨方桌', cat: 'seat', price: 620, lv: 5, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 8, nw: 2, top: 0.8 },
    'table-petal': { name: '花瓣圓桌', cat: 'seat', price: 720, lv: 6, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 9, nw: 2, top: 0.98 },
    'table-moon': { name: '月牙圓桌', cat: 'seat', price: 860, lv: 8, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 11, nw: 2, top: 0.98 },
    'table-astro': { name: '星盤八角桌', cat: 'seat', price: 980, lv: 10, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 12, nw: 2, top: 0.98 },
    'table-crystal': { name: '紫水晶桌', cat: 'seat', price: 1500, lv: 14, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 17, nw: 2, top: 0.96 },
    'table-grand': { name: '星紋大方桌', cat: 'seat', price: 1100, lv: 4, size: [2, 2], dirs: 1, role: 'table', use: 'around', deco: 12, nw: 2, top: 1.02 },
    'chair-rattan': { name: '藤編椅', cat: 'seat', price: 200, lv: 2, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 3, nw: 2 },
    'sofa': { name: '紫絨小沙發', cat: 'seat', price: 480, lv: 4, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 7, nw: 2 },
    'chair-rose': { name: '玫瑰貴族椅', cat: 'seat', price: 420, lv: 5, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 6, nw: 2 },
    'chair-moon': { name: '月牙椅', cat: 'seat', price: 560, lv: 8, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 8, nw: 2 },
    'table-linen': { name: '星巾長桌', cat: 'seat', price: 660, lv: 3, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 7, nw: 3 },
    'oven': { name: '魔法烤爐', cat: 'kitchen', price: 900, lv: 1, size: [1, 1], dirs: 4, role: 'oven', use: 'front', deco: 1 },
    'bar': { name: '飲品吧台', cat: 'kitchen', price: 900, lv: 1, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 1 },
    'stove': { name: '魔法爐台', cat: 'kitchen', price: 1400, lv: 3, size: [1, 1], dirs: 4, role: 'stove', use: 'front', deco: 2 },
    'register': { name: '收銀台', cat: 'kitchen', price: 600, lv: 1, size: [1, 1], dirs: 4, role: 'register', use: 'front', deco: 1 },
    'cabinet': { name: '餐具櫃', cat: 'kitchen', price: 480, lv: 2, size: [1, 2], dirs: 4, deco: 6 },
    'bar-juice': { name: '鮮榨果汁台', cat: 'kitchen', price: 1200, lv: 3, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 5, nw: 2 },
    'bar-boba': { name: '珍珠奶茶台', cat: 'kitchen', price: 1500, lv: 5, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 7, nw: 2 },
    'bar-tea': { name: '銅壺茶台', cat: 'kitchen', price: 1800, lv: 7, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 9, nw: 2 },
    'bar-soda': { name: '星空汽水台', cat: 'kitchen', price: 2400, lv: 11, size: [1, 1], dirs: 4, role: 'bar', use: 'front', deco: 12, nw: 2 },
    'oven-cream': { name: '奶油白烤箱', cat: 'kitchen', price: 1300, lv: 3, size: [1, 1], dirs: 4, role: 'oven', use: 'front', deco: 6, nw: 2 },
    'oven-waffle': { name: '鬆餅工作台', cat: 'kitchen', price: 1700, lv: 6, size: [1, 1], dirs: 4, role: 'oven', use: 'front', deco: 8, nw: 2 },
    'stove-cauldron': { name: '魔法大釜', cat: 'kitchen', price: 2200, lv: 9, size: [1, 1], dirs: 4, role: 'stove', use: 'front', deco: 11, nw: 2 },
    'register-star': { name: '星紋收銀台', cat: 'kitchen', price: 1400, lv: 3, size: [1, 1], dirs: 2, role: 'register', use: 'front', deco: 7, nw: 2 },
    'sink': { name: '木製流理台', cat: 'kitchen', price: 620, lv: 4, size: [1, 1], dirs: 4, deco: 12, nw: 2 },
    'fridge': { name: '復古冰箱', cat: 'kitchen', price: 1400, lv: 7, size: [1, 1], dirs: 4, deco: 24, nw: 2 },
    'pantry': { name: '食材層架', cat: 'kitchen', price: 980, lv: 5, size: [1, 1], dirs: 4, deco: 18, nw: 2 },
    'case-cake': { name: '星光甜點櫃', cat: 'deco', price: 980, lv: 4, size: [1, 1], dirs: 4, deco: 19, nw: 2 },
    'desk-board': { name: '砧板小桌', cat: 'deco', price: 240, lv: 2, size: [1, 1], dirs: 1, deco: 6, nw: 2 },
    'desk-bowl': { name: '料理盆小桌', cat: 'deco', price: 260, lv: 2, size: [1, 1], dirs: 1, deco: 7, nw: 2 },
    'board-menu': { name: '菜單立牌', cat: 'deco', price: 260, lv: 2, size: [1, 1], dirs: 2, deco: 7, nw: 2 },
    'pot-lily': { name: '星百合盆栽', cat: 'deco', price: 300, lv: 2, size: [1, 1], dirs: 1, deco: 8, nw: 2 },
    'desk-grinder': { name: '磨豆機小桌', cat: 'deco', price: 320, lv: 3, size: [1, 1], dirs: 1, deco: 8, nw: 2 },
    'desk-scale': { name: '磅秤小桌', cat: 'deco', price: 380, lv: 4, size: [1, 1], dirs: 1, deco: 9, nw: 2 },
    'desk-teapot': { name: '星星茶壺小桌', cat: 'deco', price: 420, lv: 5, size: [1, 1], dirs: 1, deco: 10, nw: 2 },
    'desk-shaker': { name: '雪克杯小桌', cat: 'deco', price: 460, lv: 6, size: [1, 1], dirs: 1, deco: 11, nw: 2 },
    'bookcase': { name: '雕花書架', cat: 'deco', price: 640, lv: 4, size: [1, 1], dirs: 2, deco: 14, nw: 2 },
    'cat-statue': { name: '貓咪石像', cat: 'deco', price: 720, lv: 5, size: [1, 1], dirs: 2, deco: 15, nw: 2 },
    'gramophone': { name: '復古留聲機', cat: 'deco', price: 1300, lv: 6, size: [1, 1], dirs: 2, deco: 23, nw: 2 },
    'telescope': { name: '天文望遠鏡', cat: 'deco', price: 1500, lv: 8, size: [1, 1], dirs: 2, deco: 26, nw: 2 },
    'rack-tools': { name: '廚具掛架', cat: 'wall', price: 340, lv: 3, size: [1, 1], dirs: 2, deco: 8, wall: 1, nw: 2 },
    'pot-star': { name: '星星花盆栽', cat: 'deco', price: 380, lv: 2, size: [1, 1], dirs: 1, deco: 9, light: 1, glow: 40, nw: 2 },
    'plant': { name: '月光盆栽', cat: 'deco', price: 150, lv: 1, size: [1, 1], dirs: 1, deco: 4 },
    'flower': { name: '繁花花台', cat: 'deco', price: 320, lv: 2, size: [1, 1], dirs: 1, deco: 8 },
    'lamp': { name: '水晶立燈', cat: 'deco', price: 280, lv: 1, size: [1, 1], dirs: 1, deco: 7, light: 1, glow: 62 },
    'books': { name: '魔法書櫃', cat: 'deco', price: 560, lv: 2, size: [1, 2], dirs: 4, deco: 12 },
    'globe': { name: '星象儀', cat: 'deco', price: 1200, lv: 5, size: [1, 1], dirs: 1, deco: 22, light: 1 },
    'fountain': { name: '許願噴泉', cat: 'deco', price: 2600, lv: 8, size: [2, 2], dirs: 1, deco: 45 },
    'hourglass': { name: '星沙漏', cat: 'deco', price: 900, lv: 5, size: [1, 1], dirs: 1, deco: 17, nw: 3 },
    'cloudpot': { name: '小雲盆栽', cat: 'live', price: 360, lv: 2, size: [1, 1], dirs: 1, deco: 9, live: 3 },
    'moonfirefly': { name: '螢火蟲燈', cat: 'live', price: 420, lv: 1, size: [1, 1], dirs: 1, deco: 10, live: 2.5, light: 1, glow: 34 },
    'fishbowl': { name: '金魚缸', cat: 'live', price: 480, lv: 1, size: [1, 1], dirs: 1, deco: 11, live: 2.5 },
    'teaset': { name: '魔法茶壺', cat: 'live', price: 520, lv: 2, size: [1, 1], dirs: 1, deco: 12, live: 4 },
    'snowglobe': { name: '雪花水晶球', cat: 'live', price: 620, lv: 3, size: [1, 1], dirs: 1, deco: 14, live: 3 },
    'ottercup': { name: '水獺奶茶杯', cat: 'live', price: 680, lv: 2, size: [1, 1], dirs: 1, deco: 15, live: 2.5 },
    'mushdome': { name: '蘑菇玻璃罩', cat: 'live', price: 760, lv: 3, size: [1, 1], dirs: 1, deco: 17, live: 1.5, light: 1, glow: 40 },
    'lotusbox': { name: '蓮花音樂盒', cat: 'live', price: 880, lv: 4, size: [1, 1], dirs: 1, deco: 18, live: 3 },
    'pearllamp': { name: '珍珠貝燈', cat: 'live', price: 980, lv: 4, size: [1, 1], dirs: 1, deco: 20, live: 2, light: 1, glow: 30 },
    'moonclock': { name: '月亮擺鐘', cat: 'live', price: 1100, lv: 5, size: [1, 1], dirs: 1, deco: 21, live: 3 },
    'lilyfount': { name: '蓮花水池', cat: 'live', price: 2200, lv: 6, size: [2, 2], dirs: 1, deco: 40, live: 5 },
    'crystalfall': { name: '水晶瀑布', cat: 'live', price: 3200, lv: 9, size: [2, 2], dirs: 1, deco: 55, live: 6 },
    'rug-star': { name: '星星地毯', cat: 'deco', price: 240, lv: 1, size: [2, 2], dirs: 1, flat: 1, deco: 6 },
    'rug-long': { name: '紫金長毯', cat: 'deco', price: 160, lv: 1, size: [1, 2], dirs: 2, flat: 1, deco: 4 },
    'rug-night': { name: '星空圓毯', cat: 'deco', price: 520, lv: 4, size: [2, 2], dirs: 1, flat: 1, deco: 11, nw: 3 },
    'rug-flower': { name: '花草長毯', cat: 'deco', price: 300, lv: 2, size: [1, 2], dirs: 2, flat: 1, deco: 7, nw: 3 },
    'window': { name: '拱形窗', cat: 'wall', price: 220, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 5 },
    'painting': { name: '月夜畫框', cat: 'wall', price: 180, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 5 },
    'banner': { name: '學院旗幟', cat: 'wall', price: 260, lv: 2, size: [1, 1], dirs: 2, wall: 1, deco: 7 },
    'wreath': { name: '薰衣草花環', cat: 'wall', price: 240, lv: 2, size: [1, 1], dirs: 2, wall: 1, deco: 7, nw: 3 },
    'clock': { name: '木框掛鐘', cat: 'wall', price: 280, lv: 2, size: [1, 1], dirs: 2, wall: 1, deco: 7, nw: 3 },
    'shelf-cup': { name: '茶杯層板', cat: 'wall', price: 360, lv: 3, size: [1, 1], dirs: 2, wall: 1, deco: 9, nw: 3 },
    'window-drape': { name: '紫簾窗', cat: 'wall', price: 480, lv: 4, size: [1, 1], dirs: 2, wall: 1, deco: 11, nw: 3 },
    'star-chart': { name: '星座盤', cat: 'wall', price: 620, lv: 5, size: [1, 1], dirs: 2, wall: 1, deco: 13, nw: 3 },
    'window-round': { name: '圓形玻璃窗', cat: 'wall', price: 300, lv: 3, size: [1, 1], dirs: 2, wall: 1, deco: 6, nw: 11 },
    'window-star': { name: '星星彩繪窗', cat: 'wall', price: 640, lv: 7, size: [1, 1], dirs: 2, wall: 1, deco: 13, nw: 11 },
    'sconce': { name: '星光壁燈', cat: 'wall', price: 200, lv: 1, size: [1, 1], dirs: 2, wall: 1, deco: 6, light: 1 },
    /* 物流設備：目前都是擺飾（圖由 tools/套用咖啡館物流圖.cjs 產生） */
    'box-small': { name: '小紙箱', cat: 'depot', price: 100, lv: 3, size: [1, 1], dirs: 2, deco: 2, nw: 8 },
    'box-large': { name: '大紙箱', cat: 'depot', price: 160, lv: 3, size: [1, 1], dirs: 2, deco: 3, nw: 8 },
    'crate': { name: '木箱', cat: 'depot', price: 240, lv: 4, size: [1, 1], dirs: 2, deco: 5, nw: 8 },
    'box-pile': { name: '紙箱堆', cat: 'depot', price: 260, lv: 5, size: [1, 1], dirs: 2, deco: 5, nw: 8 },
    'sacks': { name: '麻布袋堆', cat: 'depot', price: 280, lv: 5, size: [1, 1], dirs: 2, deco: 6, nw: 8 },
    'flatcart': { name: '平板車', cat: 'depot', price: 420, lv: 8, size: [1, 1], dirs: 4, deco: 9, nw: 8 },
    'handtruck': { name: '進貨推車', cat: 'depot', price: 480, lv: 8, size: [1, 1], dirs: 4, deco: 10, nw: 8 },
    'pallet': { name: '棧板貨堆', cat: 'depot', price: 640, lv: 10, size: [1, 1], dirs: 2, deco: 13, nw: 8 },
    'coolbox': { name: '冷藏保溫箱', cat: 'depot', price: 780, lv: 12, size: [1, 1], dirs: 4, deco: 16, nw: 8 },
    'depot-rack': { name: '倉庫層架', cat: 'depot', price: 900, lv: 10, size: [1, 2], dirs: 2, deco: 18, nw: 8 },
    /* 招牌：都是擺飾（圖由 tools/套用咖啡館物流圖.cjs 產生）；note 拿在手上時顯示的說明 */
    'sign-kitchen': { name: '廚房招牌', cat: 'sign', price: 240, lv: 3, size: [1, 1], dirs: 4, deco: 5, nw: 9 },
    'sign-dine': { name: '內用招牌', cat: 'sign', price: 240, lv: 3, size: [1, 1], dirs: 4, deco: 5, nw: 9 },
    'sign-open': { name: '營業告示', cat: 'sign', price: 300, lv: 4, size: [1, 1], dirs: 4, deco: 6, nw: 9 },
    'sign-shop': { name: '購物招牌', cat: 'sign', price: 240, lv: 5, size: [1, 1], dirs: 4, deco: 5, nw: 9 },
    'sign-sale': { name: '特價牌', cat: 'sign', price: 320, lv: 5, size: [1, 1], dirs: 4, deco: 7, nw: 9, note: '目前是擺飾，不會真的打折' },
    'sign-depot': { name: '倉庫招牌', cat: 'sign', price: 240, lv: 8, size: [1, 1], dirs: 4, deco: 5, nw: 9 },
    'sign-pair': { name: '第二件優惠牌', cat: 'sign', price: 420, lv: 8, size: [1, 1], dirs: 4, deco: 9, nw: 9, note: '目前是擺飾，不會真的打折' },
    'sign-daily': { name: '每日限定牌', cat: 'sign', price: 520, lv: 10, size: [1, 1], dirs: 4, deco: 11, nw: 9, note: '目前是擺飾，不會真的打折' },
    'sign-hello': { name: '星光迎賓牌', cat: 'sign', price: 800, lv: 12, size: [1, 1], dirs: 4, deco: 17, nw: 9 },
    'sign-flower': { name: '花店招牌', cat: 'sign', price: 240, lv: 35, size: [1, 1], dirs: 4, deco: 5, nw: 9 },
    /* 樓梯：蓋樓上時自動擺好，只能移動。st＝1 往上、-1 往下；上下兩座依樓層配對（grid.js 的 port） */
    'stair-up': { name: '往上的樓梯', cat: 'fix', price: 0, lv: 50, size: [2, 1], dirs: 2, role: 'stair', st: 1, use: 'front', deco: 0, nw: 6 },
    'stair-down': { name: '往下的樓梯', cat: 'fix', price: 0, lv: 50, size: [2, 1], dirs: 2, role: 'stair', st: -1, use: 'front', deco: 0, nw: 6 },
    /* 貨架。shelf：take 可以放哪些商品、rows 幾層、per 一層幾格、cap 各等級開放幾格、px 商品圖的大小；每一格的位置在 assets.js 的 rack */
    'sh-small': { name: '小型商品貨架', cat: 'shelf', price: 680, lv: 1, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 4, nw: 4, shelf: { take: ['snack', 'daily', 'bread', 'gift'], rows: 4, per: 2, cap: [4, 6, 8], px: 14 } },
    'sh-tier': { name: '三層商品貨架', cat: 'shelf', price: 1200, lv: 3, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 8, nw: 4, shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 3, per: 4, cap: [8, 10, 12], px: 14 } },
    'sh-big': { name: '大型商品貨架', cat: 'shelf', price: 2200, lv: 6, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 12, nw: 4, shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 4, per: 4, cap: [12, 14, 16], px: 14 } },
    'sh-cake': { name: '蛋糕展示櫃', cat: 'shelf', price: 1100, lv: 2, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 8, nw: 4, shelf: { take: ['cake'], rows: 3, per: 2, cap: [4, 5, 6], px: 14 } },
    'sh-cakelux': { name: '豪華蛋糕展示櫃', cat: 'shelf', price: 3200, lv: 8, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 22, nw: 4, shelf: { take: ['cake'], rows: 3, per: 4, cap: [8, 10, 12], px: 14 } },
    'sh-bread': { name: '麵包展示架', cat: 'shelf', price: 900, lv: 2, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 7, nw: 4, shelf: { take: ['bread'], rows: 3, per: 4, cap: [8, 10, 12], px: 14 } },
    'sh-drink': { name: '冷藏飲料櫃', cat: 'shelf', price: 1500, lv: 3, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 8, nw: 4, shelf: { take: ['drink', 'cold'], rows: 4, per: 2, cap: [4, 6, 8], px: 14 } },
    'sh-gift': { name: '禮盒展示櫃', cat: 'shelf', price: 1600, lv: 5, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 14, nw: 4, shelf: { take: ['gift', 'snack', 'daily'], rows: 2, per: 3, cap: [4, 5, 6], px: 16 } },
    'sh-flower': { name: '花藝展示架', cat: 'shelf', price: 4200, lv: 35, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 20, nw: 7, shelf: { take: ['flower'], rows: 3, per: 4, cap: [8, 10, 12], px: 16 } },
    'sh-magic': { name: '魔法道具櫃', cat: 'shelf', price: 5200, lv: 35, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 24, nw: 7, shelf: { take: ['magic'], rows: 3, per: 4, cap: [8, 10, 12], px: 15 } },
    /* 賣場擴充：雙面貨架 use: 'both'＝前後兩面都能站人；兩面看到的是同一批商品 */
    'sh-low': { name: '單層矮架', cat: 'shelf', price: 420, lv: 10, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 2, nw: 10, shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 1, per: 4, cap: [2, 3, 4], px: 19 } },
    'sh-two': { name: '雙層木架', cat: 'shelf', price: 820, lv: 10, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 4, nw: 10, shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 2, per: 4, cap: [4, 6, 8], px: 14 } },
    'sh-corner': { name: '轉角架', cat: 'shelf', price: 900, lv: 11, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 5, nw: 10, shelf: { take: ['snack', 'daily', 'bread', 'gift'], rows: 3, per: 2, cap: [4, 5, 6], px: 13 } },
    'sh-press': { name: '書報架', cat: 'shelf', price: 1500, lv: 12, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 9, nw: 10, shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 3, per: 4, cap: [8, 10, 12], px: 13 } },
    'sh-tall': { name: '四層高架', cat: 'shelf', price: 2400, lv: 14, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 13, nw: 10, shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 4, per: 4, cap: [12, 14, 16], px: 13 } },
    'sh-double': { name: '雙面貨架', cat: 'shelf', price: 2800, lv: 15, size: [1, 2], dirs: 4, role: 'shelf', use: 'both', deco: 12, nw: 10, note: '前後兩面都能拿商品，兩邊的黃色格子至少留一邊', shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 4, per: 4, cap: [12, 14, 16], px: 13 } },
    'sh-crystal': { name: '水晶層架', cat: 'shelf', price: 3000, lv: 18, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 20, nw: 10, shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 3, per: 4, cap: [8, 10, 12], px: 13 } },
    'sh-star': { name: '星空貨架', cat: 'shelf', price: 3600, lv: 24, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 24, nw: 10, shelf: { take: ['snack', 'daily', 'bread', 'gift', 'fresh'], rows: 4, per: 4, cap: [12, 14, 16], px: 13 } },
    'sh-fmini': { name: '桌上小冰箱', cat: 'shelf', price: 1150, lv: 10, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 6, nw: 10, shelf: { take: ['drink', 'cold'], rows: 3, per: 2, cap: [2, 4, 6], px: 9 } },
    'sh-fone': { name: '單門冷藏櫃', cat: 'shelf', price: 1800, lv: 12, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 10, nw: 10, shelf: { take: ['drink', 'cold'], rows: 4, per: 2, cap: [4, 6, 8], px: 11 } },
    'sh-arc': { name: '圓弧蛋糕櫃', cat: 'shelf', price: 3400, lv: 12, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 23, nw: 10, shelf: { take: ['cake'], rows: 3, per: 4, cap: [8, 10, 12], px: 14 } },
    'sh-ftwo': { name: '雙門冷藏櫃', cat: 'shelf', price: 3000, lv: 15, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 16, nw: 10, shelf: { take: ['drink', 'cold'], rows: 4, per: 4, cap: [8, 12, 16], px: 11 } },
    'sh-fopen': { name: '開放式冷藏架', cat: 'shelf', price: 3200, lv: 20, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 14, nw: 10, shelf: { take: ['drink', 'cold', 'fresh'], rows: 4, per: 4, cap: [8, 12, 16], px: 12 } },
    'sh-fcrys': { name: '水晶冰櫃', cat: 'shelf', price: 2400, lv: 22, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 17, nw: 10, shelf: { take: ['drink', 'cold'], rows: 3, per: 2, cap: [4, 5, 6], px: 12 } },
    'sh-fish': { name: '鮮魚冰台', cat: 'shelf', price: 2200, lv: 25, size: [1, 2], dirs: 4, role: 'shelf', use: 'front', deco: 14, nw: 10, shelf: { take: ['cold'], rows: 2, per: 4, cap: [4, 6, 8], px: 14 } },
    /* 隔間：part＝站在格子中線的牆（1＝高的、2＝矮的）；walk＝人可以走過去的拱門。兩種的 d：0＝沿著 y 排、1＝沿著 x 排 */
    'sh-round': { name: '圓形展示台', cat: 'shelf', price: 620, lv: 13, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 4, nw: 11, shelf: { take: ['snack', 'daily', 'bread', 'gift'], rows: 2, per: 2, cap: [2, 3, 4], px: 14 } },
    'sh-barrel': { name: '木桶架', cat: 'shelf', price: 560, lv: 10, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 3, nw: 11, shelf: { take: ['snack', 'daily', 'bread', 'gift'], rows: 2, per: 2, cap: [2, 3, 4], px: 14 } },
    'sh-basket': { name: '藤籃架', cat: 'shelf', price: 860, lv: 11, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 5, nw: 11, shelf: { take: ['snack', 'daily', 'bread', 'gift'], rows: 3, per: 2, cap: [4, 5, 6], px: 13 } },
    'pt-low': { name: '矮隔牆', cat: 'part', price: 80, lv: 5, size: [1, 1], dirs: 2, deco: 1, nw: 11, part: 2, note: '會擋路；接在一起時，轉角會自動連起來' },
    'pt-wood': { name: '木隔間牆', cat: 'part', price: 120, lv: 5, size: [1, 1], dirs: 2, deco: 2, nw: 11, part: 1, note: '會擋路；接在一起時，轉角會自動連起來' },
    'pt-violet': { name: '紫金隔間牆', cat: 'part', price: 180, lv: 8, size: [1, 1], dirs: 2, deco: 3, nw: 11, part: 1, note: '會擋路；接在一起時，轉角會自動連起來' },
    'pt-glass': { name: '玻璃隔間', cat: 'part', price: 220, lv: 10, size: [1, 1], dirs: 2, deco: 4, nw: 11, part: 1, note: '會擋路；接在一起時，轉角會自動連起來' },
    'pt-bloom': { name: '花窗隔間', cat: 'part', price: 300, lv: 12, size: [1, 1], dirs: 2, deco: 6, nw: 11, part: 1, note: '會擋路；接在一起時，轉角會自動連起來' },
    'ar-vine': { name: '藤蔓拱門', cat: 'part', price: 900, lv: 10, size: [1, 2], dirs: 2, deco: 18, nw: 11, walk: 1, note: '人可以從下面走過去，不會擋路' },
    'ar-moon': { name: '星月拱門', cat: 'part', price: 1200, lv: 14, size: [1, 2], dirs: 2, deco: 24, nw: 11, walk: 1, note: '人可以從下面走過去，不會擋路' },
    'ar-crystal': { name: '水晶拱門', cat: 'part', price: 1600, lv: 18, size: [1, 2], dirs: 2, deco: 32, nw: 11, walk: 1, note: '人可以從下面走過去，不會擋路' },
    'sc-basket': { name: '購物籃架', cat: 'till', price: 380, lv: 10, size: [1, 1], dirs: 4, role: 'basket', deco: 8, nw: 11 },
    /* 便利商店設備（規則 35） */
    'sc-mesh': { name: '紫色購物籃架', cat: 'till', price: 900, lv: 10, size: [1, 1], dirs: 4, role: 'basket', deco: 12, nw: 35 },
    'sc-wave': { name: '微波爐台', cat: 'till', price: 900, lv: 10, size: [1, 1], dirs: 4, role: 'micro', use: 'front', deco: 6, nw: 35 },
    'sc-self': { name: '自助結帳機', cat: 'till', price: 2600, lv: 12, size: [1, 1], dirs: 4, role: 'self', use: 'front', deco: 10, nw: 35 },
    'sh-hot': { name: '熟食保溫櫃', cat: 'shelf', price: 1800, lv: 10, size: [1, 1], dirs: 4, role: 'shelf', use: 'front', deco: 10, nw: 35, shelf: { take: ['hot'], rows: 2, per: 3, cap: [4, 5, 6], px: 12 } },
    'sc-wrap': { name: '包裝台', cat: 'till', price: 480, lv: 10, size: [1, 1], dirs: 4, role: 'wrap', deco: 10, nw: 11, note: '可以接在收銀台旁邊，排成一長條櫃台' },
    'sc-scale': { name: '秤重台', cat: 'till', price: 520, lv: 10, size: [1, 1], dirs: 4, deco: 11, nw: 11, note: '可以接在收銀台旁邊，排成一長條櫃台' },
    'sc-bell': { name: '服務鈴台', cat: 'till', price: 440, lv: 10, size: [1, 1], dirs: 4, deco: 9, nw: 11, note: '可以接在收銀台旁邊，排成一長條櫃台' },
    'sc-rope': { name: '排隊紅龍', cat: 'till', price: 260, lv: 10, size: [1, 1], dirs: 2, deco: 5, nw: 11, note: '可以一段一段接起來' },
    'sc-arrow': { name: '排隊指示牌', cat: 'till', price: 280, lv: 10, size: [1, 1], dirs: 4, deco: 6, nw: 11 },
    'register-wood': { name: '木製收銀台', cat: 'kitchen', price: 1000, lv: 4, size: [1, 1], dirs: 4, role: 'register', use: 'front', deco: 4, nw: 11 },
    'register-scan': { name: '掃描收銀台', cat: 'kitchen', price: 1800, lv: 10, size: [1, 1], dirs: 4, role: 'register', use: 'front', deco: 9, nw: 11 },
    'register-pumpkin': { name: '南瓜收銀台', cat: 'kitchen', price: 2200, lv: 12, size: [1, 1], dirs: 4, role: 'register', use: 'front', deco: 11, nw: 11 },
    'register-crystal': { name: '水晶收銀台', cat: 'kitchen', price: 3000, lv: 18, size: [1, 1], dirs: 4, role: 'register', use: 'front', deco: 16, nw: 11 },
    /* 廚房設備：速度和同類一樣，只是外觀；後面四件是裝飾 */
    'oven-stone': { name: '石砌麵包窯', cat: 'kitchen', price: 2000, lv: 8, size: [1, 1], dirs: 2, role: 'oven', use: 'front', deco: 10, nw: 11 },
    'oven-twin': { name: '雙層星月烤爐', cat: 'kitchen', price: 3200, lv: 15, size: [1, 1], dirs: 2, role: 'oven', use: 'front', deco: 16, nw: 11 },
    'bar-purple': { name: '紫金咖啡機', cat: 'kitchen', price: 2100, lv: 9, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 10, nw: 11 },
    'bar-mix': { name: '調飲吧台', cat: 'kitchen', price: 2600, lv: 12, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 13, nw: 11 },
    'bar-ice': { name: '冰淇淋機', cat: 'kitchen', price: 2800, lv: 13, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 14, nw: 11 },
    'bar-royal': { name: '皇家咖啡機', cat: 'kitchen', price: 3400, lv: 16, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 17, nw: 11 },
    'mill': { name: '磨豆機', cat: 'kitchen', price: 700, lv: 6, size: [1, 1], dirs: 2, deco: 13, nw: 11 },
    'mixer': { name: '攪拌機', cat: 'kitchen', price: 820, lv: 6, size: [1, 1], dirs: 2, deco: 15, nw: 11 },
    'table-dough': { name: '麵團工作台', cat: 'kitchen', price: 1100, lv: 8, size: [1, 2], dirs: 2, deco: 20, nw: 11 },
    'table-icing': { name: '蛋糕裝飾台', cat: 'kitchen', price: 1700, lv: 12, size: [1, 2], dirs: 2, role: 'cut', deco: 30, nw: 11 },
    /* 展示櫃：只有正面的圖 */
    'sh-wglass': { name: '木框玻璃櫃', cat: 'shelf', price: 620, lv: 5, size: [1, 2], dirs: 2, role: 'shelf', use: 'front', deco: 5, nw: 11, shelf: { take: ['cake', 'bread'], rows: 1, per: 4, cap: [2, 3, 4], px: 18 } },
    'sh-island': { name: '冷藏島櫃', cat: 'shelf', price: 1600, lv: 22, size: [1, 1], dirs: 2, role: 'shelf', use: 'front', deco: 9, nw: 11, shelf: { take: ['drink', 'cold'], rows: 2, per: 3, cap: [4, 5, 6], px: 13 } },
    'sh-moon': { name: '月亮精品櫃', cat: 'shelf', price: 4600, lv: 36, size: [1, 2], dirs: 2, role: 'shelf', use: 'front', deco: 22, nw: 11, shelf: { take: ['gift', 'magic'], rows: 3, per: 4, n: 10, cap: [6, 8, 10], px: 14 } },
    /* 洗手間：客人付完錢後可能會去；沒有或客滿就直接離開，不影響收入和滿意度 */
    'wc-wood': { name: '木製洗手間', cat: 'wc', price: 900, lv: 1, size: [1, 1], dirs: 2, role: 'wc', use: 'front', deco: 6, nw: 11 },
    'wc-star': { name: '星月洗手間', cat: 'wc', price: 1800, lv: 12, size: [1, 1], dirs: 2, role: 'wc', use: 'front', deco: 14, nw: 11 },
    'wc-family': { name: '親子洗手間', cat: 'wc', price: 2600, lv: 16, size: [1, 2], dirs: 2, role: 'wc', use: 'front', deco: 18, nw: 11 },
    'wc-basin': { name: '洗手台', cat: 'wc', price: 520, lv: 1, size: [1, 1], dirs: 2, role: 'basin', use: 'front', deco: 7, nw: 11 },
    'wc-sign': { name: '洗手間指示牌', cat: 'wc', price: 240, lv: 1, size: [1, 1], dirs: 2, deco: 4, nw: 11 },
    'wc-rack': { name: '清潔用品架', cat: 'wc', price: 300, lv: 1, size: [1, 1], dirs: 2, deco: 4, nw: 11 },
    /* 2027-01-01 的桌椅和料理設備（規則 21）。椅子只有正面圖的只能朝兩個方向；有背面圖以後把 dirs 改成 4 就好，舊存檔不受影響。work：製作時會換圖的設備有幾張狀態圖 */
    'chair-oak': { name: '橡木椅', cat: 'seat', price: 90, lv: 1, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 1, nw: 21 },
    'chair-walnut': { name: '胡桃木椅', cat: 'seat', price: 140, lv: 1, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 2, nw: 21 },
    'stool-wood': { name: '木圓凳', cat: 'seat', price: 70, lv: 1, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 1, nw: 21 },
    'chair-cream': { name: '奶油白椅', cat: 'seat', price: 200, lv: 2, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 3, nw: 21 },
    'chair-cane': { name: '藤圈椅', cat: 'seat', price: 220, lv: 2, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 3, nw: 21 },
    'chair-leather': { name: '皮革椅', cat: 'seat', price: 270, lv: 3, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 4, nw: 21 },
    'stool-gold': { name: '金框高腳椅', cat: 'seat', price: 340, lv: 4, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 5, nw: 21 },
    'chair-rock': { name: '木搖椅', cat: 'seat', price: 360, lv: 4, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 5, nw: 21 },
    'sofa-cream': { name: '奶油單人沙發', cat: 'seat', price: 470, lv: 4, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 7, nw: 21 },
    'chair-gilt': { name: '金框紫絨椅', cat: 'seat', price: 400, lv: 5, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 6, nw: 21 },
    'chair-crest': { name: '星徽椅', cat: 'seat', price: 480, lv: 6, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 7, nw: 21 },
    'stool-rune': { name: '魔法陣圓凳', cat: 'seat', price: 520, lv: 7, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 7, nw: 21 },
    'chair-crescent': { name: '弦月掛星椅', cat: 'seat', price: 600, lv: 8, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 8, nw: 21 },
    'chair-book': { name: '魔法書椅', cat: 'seat', price: 680, lv: 9, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 9, nw: 21 },
    'sofa-zodiac': { name: '星座沙發', cat: 'seat', price: 860, lv: 11, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 11, nw: 21 },
    'chair-amethyst': { name: '紫晶椅', cat: 'seat', price: 980, lv: 12, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 12, nw: 21 },
    'chair-galaxy': { name: '銀河椅', cat: 'seat', price: 1100, lv: 14, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 13, nw: 21 },
    'chair-wing': { name: '星座高背椅', cat: 'seat', price: 1200, lv: 15, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 14, nw: 21 },
    'chair-angel': { name: '天使翼椅', cat: 'seat', price: 1300, lv: 16, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 15, nw: 21 },
    'chair-jade': { name: '翡翠魔法椅', cat: 'seat', price: 1500, lv: 18, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 17, nw: 21 },
    'chair-royal': { name: '皇家紫絨椅', cat: 'seat', price: 640, lv: 8, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 9, nw: 21 },
    'chair-emerald': { name: '皇家綠絨椅', cat: 'seat', price: 720, lv: 9, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 9, nw: 21 },
    'sofa-violet': { name: '皇家紫絨沙發', cat: 'seat', price: 880, lv: 10, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 11, nw: 21 },
    'sofa-ivory': { name: '皇家象牙沙發', cat: 'seat', price: 900, lv: 11, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 11, nw: 21 },
    'chair-throne': { name: '紅絨王座', cat: 'seat', price: 1800, lv: 20, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 19, nw: 21 },
    'chair-sapphire': { name: '藍寶石王座', cat: 'seat', price: 2000, lv: 22, size: [1, 1], dirs: 2, role: 'chair', seat: 1, use: 'around', deco: 20, nw: 21 },
    'table-cafe': { name: '細腳小圓桌', cat: 'seat', price: 220, lv: 1, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 3, nw: 21, top: .98 },
    'table-oak': { name: '橡木方桌', cat: 'seat', price: 260, lv: 2, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 3, nw: 21, top: .98 },
    'table-luna': { name: '弦月桌', cat: 'seat', price: 900, lv: 9, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 11, nw: 21, top: .98 },
    'table-starry': { name: '星星桌', cat: 'seat', price: 1050, lv: 11, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 13, nw: 21, top: .98 },
    'table-zodiac': { name: '星座大圓桌', cat: 'seat', price: 1250, lv: 13, size: [1, 1], dirs: 1, role: 'table', use: 'around', deco: 15, nw: 21, top: .98 },
    'table-farm': { name: '橡木長桌', cat: 'seat', price: 480, lv: 2, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 5, nw: 21 },
    'table-oval': { name: '金邊橢圓桌', cat: 'seat', price: 760, lv: 5, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 8, nw: 21 },
    'table-regal': { name: '皇家長桌', cat: 'seat', price: 980, lv: 8, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 11, nw: 21 },
    'table-feast': { name: '星月宴會桌', cat: 'seat', price: 1500, lv: 14, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 17, nw: 21 },
    'table-banquet': { name: '皇家宴會桌', cat: 'seat', price: 1900, lv: 18, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 21, nw: 21 },
    'bar-pour': { name: '手沖咖啡台', cat: 'kitchen', price: 1300, lv: 4, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 6, nw: 21 },
    'bar-cocoa': { name: '熱可可機', cat: 'kitchen', price: 1500, lv: 5, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 7, nw: 21 },
    'bar-milk': { name: '奶泡咖啡機', cat: 'kitchen', price: 1600, lv: 6, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 7, nw: 21 },
    'bar-matcha': { name: '抹茶石磨台', cat: 'kitchen', price: 1700, lv: 7, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 8, nw: 21 },
    'bar-herb': { name: '花草茶爐台', cat: 'kitchen', price: 1900, lv: 8, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 9, nw: 21 },
    'bar-blend': { name: '水晶果汁機', cat: 'kitchen', price: 2300, lv: 10, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 12, nw: 21 },
    'bar-slush': { name: '雙缸冰沙機', cat: 'kitchen', price: 2500, lv: 12, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 12, nw: 21 },
    'bar-espresso': { name: '星紋義式咖啡機', cat: 'kitchen', price: 3000, lv: 14, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 15, nw: 21, work: 3 },
    'bar-fizz': { name: '蒸氣調飲機', cat: 'kitchen', price: 3200, lv: 15, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 16, nw: 21 },
    'bar-nova': { name: '星空飲料機', cat: 'kitchen', price: 3600, lv: 18, size: [1, 1], dirs: 2, role: 'bar', use: 'front', deco: 18, nw: 21 },
    'oven-panini': { name: '熱壓三明治機', cat: 'kitchen', price: 1500, lv: 5, size: [1, 1], dirs: 2, role: 'oven', use: 'front', deco: 6, nw: 21 },
    'oven-pizza': { name: '紫磚石窯', cat: 'kitchen', price: 2800, lv: 13, size: [1, 1], dirs: 2, role: 'oven', use: 'front', deco: 14, nw: 21 },
    'stove-brunch': { name: '早餐煎台', cat: 'kitchen', price: 1800, lv: 5, size: [1, 1], dirs: 2, role: 'stove', use: 'front', deco: 5, nw: 21 },
    'stove-press': { name: '雙壓煎烤台', cat: 'kitchen', price: 2000, lv: 7, size: [1, 1], dirs: 2, role: 'stove', use: 'front', deco: 8, nw: 21 },
    'stove-soup': { name: '雙鍋湯爐', cat: 'kitchen', price: 2100, lv: 8, size: [1, 1], dirs: 2, role: 'stove', use: 'front', deco: 9, nw: 21 },
    'stove-steam': { name: '竹蒸籠台', cat: 'kitchen', price: 2200, lv: 8, size: [1, 1], dirs: 2, role: 'stove', use: 'front', deco: 10, nw: 21 },
    'stove-fry': { name: '雙槽炸爐', cat: 'kitchen', price: 2300, lv: 9, size: [1, 1], dirs: 2, role: 'stove', use: 'front', deco: 10, nw: 21 },
    'stove-plate': { name: '大鐵板台', cat: 'kitchen', price: 2500, lv: 11, size: [1, 1], dirs: 2, role: 'stove', use: 'front', deco: 11, nw: 21 },
    'stove-noodle': { name: '蒸氣煮麵台', cat: 'kitchen', price: 2700, lv: 12, size: [1, 1], dirs: 2, role: 'stove', use: 'front', deco: 12, nw: 21 },
    'stove-risotto': { name: '自動拌炒爐', cat: 'kitchen', price: 3000, lv: 15, size: [1, 1], dirs: 2, role: 'stove', use: 'front', deco: 14, nw: 21 },
    'wc-bin': { name: '星月垃圾桶', cat: 'wc', price: 320, lv: 1, size: [1, 1], dirs: 2, role: 'bin', use: 'around', deco: 2, work: 2, nw: 23 },
    'pass-basic': { name: '基礎出餐櫃', cat: 'kitchen', price: 600, lv: 1, size: [1, 2], dirs: 2, role: 'pass', hold: 4, cap: [4, 5, 6], use: 'both', deco: 2, nw: 22 }, // hold＝可以放幾份餐點。正面給服務生拿，背面給廚師放
    'pass-pro': { name: '進階出餐櫃', cat: 'kitchen', price: 1400, lv: 6, size: [1, 2], dirs: 2, role: 'pass', hold: 6, cap: [6, 8, 10], use: 'both', deco: 5, nw: 22 },
    'pass-royal': { name: '皇家宴會出餐櫃', cat: 'kitchen', price: 5200, lv: 20, size: [1, 2], dirs: 2, role: 'pass', hold: 12, cap: [12, 14, 16], use: 'both', deco: 18, nw: 22 },
    'pass-star': { name: '星辰魔法出餐櫃', cat: 'kitchen', price: 8800, lv: 30, size: [1, 2], dirs: 2, role: 'pass', hold: 16, cap: [16, 18, 20], use: 'both', deco: 28, nw: 22 },
    'dw-sink': { name: '單槽洗碗台', cat: 'kitchen', price: 800, lv: 1, size: [1, 1], dirs: 2, role: 'sink', use: 'front', deco: 4, nw: 26 }, // 餐具循環：洗碗台、髒餐具回收櫃、乾淨餐具櫃
    'dw-back': { name: '髒餐具回收櫃', cat: 'kitchen', price: 500, lv: 1, size: [1, 1], dirs: 2, role: 'back', use: 'front', deco: 3, nw: 26 },
    'dw-rack': { name: '乾淨餐具櫃', cat: 'kitchen', price: 700, lv: 1, size: [1, 1], dirs: 2, role: 'ware', use: 'front', deco: 6, nw: 26 },
    /* 家具 1（規則 47）：四方向的新家具 */
    'chair-vip': { name: '紫絨貴賓椅', cat: 'seat', price: 1200, lv: 15, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 14, nw: 47 },
    'chair-crown': { name: '皇家紅絨椅', cat: 'seat', price: 1300, lv: 16, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 15, nw: 47 },
    'sofa-plush': { name: '紫絨扶手沙發', cat: 'seat', price: 900, lv: 11, size: [1, 1], dirs: 4, role: 'chair', seat: 1, use: 'around', deco: 11, nw: 47 },
    'table-jade': { name: '白玉金腳圓桌', cat: 'seat', price: 800, lv: 8, size: [1, 1], dirs: 1, role: 'table', use: 'around', top: .9, deco: 10, nw: 47 },
    'table-ivory': { name: '白玉金腳方桌', cat: 'seat', price: 1100, lv: 11, size: [1, 1], dirs: 1, role: 'table', use: 'around', top: .75, deco: 13, nw: 47 },
    'table-lace': { name: '白綢宴會桌', cat: 'seat', price: 1200, lv: 12, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 14, nw: 47 },
    'table-gala': { name: '紫星宴會桌', cat: 'seat', price: 1700, lv: 16, size: [1, 2], dirs: 2, role: 'table', use: 'around', deco: 19, nw: 47 },
    'wc-royal': { name: '皇家洗手間', cat: 'wc', price: 2600, lv: 18, size: [1, 1], dirs: 2, role: 'wc', use: 'front', deco: 20, nw: 47 },
    'ar-royal': { name: '皇家布幔拱門', cat: 'part', price: 1800, lv: 20, size: [1, 2], dirs: 2, walk: 1, note: '人可以從下面走過去，不會擋路', deco: 36, nw: 47 },
    'sc-star': { name: '紫星屏風', cat: 'part', price: 900, lv: 9, size: [1, 2], dirs: 2, note: '占 2 格，會擋路', deco: 18, nw: 47 },
    'sc-zodiac': { name: '星座屏風', cat: 'part', price: 1000, lv: 10, size: [1, 2], dirs: 2, note: '占 2 格，會擋路', deco: 20, nw: 47 },
    'pt-rope': { name: '金柱排隊欄杆', cat: 'part', price: 360, lv: 3, size: [1, 1], dirs: 2, part: 2, note: '會擋路；接在一起時，轉角會自動連起來', deco: 7, nw: 47 },
    'mag-rack': { name: '雜誌架', cat: 'deco', price: 480, lv: 4, size: [1, 1], dirs: 4, deco: 11, nw: 47 },
    'tv-crystal': { name: '水晶電視', cat: 'deco', price: 1600, lv: 15, size: [1, 1], dirs: 4, deco: 30, nw: 47 },
    'toy-table': { name: '積木遊戲桌', cat: 'deco', price: 700, lv: 6, size: [1, 1], dirs: 4, deco: 14, nw: 47 },
    'musicbox': { name: '水晶音樂盒', cat: 'deco', price: 1400, lv: 14, size: [1, 1], dirs: 4, deco: 27, nw: 47 },
    'sign-gold': { name: '金框菜單立牌', cat: 'deco', price: 350, lv: 3, size: [1, 1], dirs: 4, deco: 8, nw: 47 },
    /* 等候 1（規則 51）：坐好幾位的長椅和沙發，1 人 1 格；seat＝幾位，hole＝L 型的缺角（那一格可以走） */
    'bench-wood': { name: '木製長椅', cat: 'seat', price: 450, lv: 3, size: [1, 3], dirs: 4, role: 'chair', seat: 3, use: 'around', deco: 6, nw: 51 },
    'sofa-love': { name: '紫絨雙人沙發', cat: 'seat', price: 1500, lv: 12, size: [1, 2], dirs: 4, role: 'chair', seat: 2, use: 'around', deco: 18, nw: 51 },
    'sofa-love2': { name: '紫絨抱枕雙人沙發', cat: 'seat', price: 1500, lv: 12, size: [1, 2], dirs: 4, role: 'chair', seat: 2, use: 'around', deco: 18, nw: 51 },
    'bench-plush': { name: '紫絨三人長椅', cat: 'seat', price: 1900, lv: 13, size: [1, 3], dirs: 4, role: 'chair', seat: 3, use: 'around', deco: 22, nw: 51 },
    'bench-royal': { name: '皇家長椅', cat: 'seat', price: 1600, lv: 14, size: [1, 2], dirs: 4, role: 'chair', seat: 2, use: 'around', deco: 19, nw: 51 },
    'sofa-red': { name: '紅絨三人沙發', cat: 'seat', price: 2600, lv: 18, size: [1, 3], dirs: 4, role: 'chair', seat: 3, use: 'around', deco: 30, nw: 51 },
    'sofa-red2': { name: '紅絨抱枕三人沙發', cat: 'seat', price: 2600, lv: 18, size: [1, 3], dirs: 4, role: 'chair', seat: 3, use: 'around', deco: 30, nw: 51 },
    'sofa-star': { name: '星空三人沙發', cat: 'seat', price: 3000, lv: 20, size: [1, 3], dirs: 4, role: 'chair', seat: 3, use: 'around', deco: 35, nw: 51 },
    'sofa-corner': { name: '紫絨 L 型沙發', cat: 'seat', price: 3600, lv: 22, size: [2, 2], dirs: 2, role: 'chair', seat: 3, use: 'around', hole: 1, deco: 42, nw: 51 },
    'sofa-long': { name: '紫絨長排沙發', cat: 'seat', price: 4000, lv: 24, size: [1, 5], dirs: 4, role: 'chair', seat: 5, use: 'around', deco: 46, nw: 51 }
  };
  C.cfg.stages.forEach(function (s) { s.fu.forEach(function (k) { C.fu[k].lv = Math.max(C.fu[k].lv, s.lv); }); }); // 部門的設備要等店鋪發展到那個階段才買得到
  C.fuCat = { seat: '桌椅', kitchen: '廚房', shelf: '貨架', depot: '倉庫物流', sign: '招牌', part: '隔間拱門', wc: '洗手間', deco: '裝飾', live: '會動的', wall: '牆飾', skin: '地板牆面' };
  /* 地板與牆面：整間店一起換 */
  /* 分區地板：免費，只有外觀。圖是 img/zn-<代號>.webp */
  C.zones = { kitchen: { name: '廚房地板' }, depot: { name: '倉庫地板' }, dine: { name: '內用區地板' }, shop: { name: '購物區地板' }, flower: { name: '花店地板' } };
  C.skin = {
    'fl-oak': { part: 'floor', name: '橡木地板', price: 0, lv: 1, deco: 0 }, 'fl-violet': { part: 'floor', name: '紫晶磚', price: 800, lv: 2, deco: 10 }, 'fl-marble': { part: 'floor', name: '星紋大理石', price: 1800, lv: 4, deco: 20 },
    'fl-herring': { part: 'floor', name: '人字拼木地板', price: 1200, lv: 3, deco: 14, nw: 2 }, 'fl-checker': { part: 'floor', name: '奶油粉紫棋盤磚', price: 1500, lv: 4, deco: 17, nw: 2 }, 'fl-night': { part: 'floor', name: '星座磚', price: 2600, lv: 8, deco: 26, nw: 2 },
    'wl-plum': { part: 'wall', name: '梅紫壁紙', price: 0, lv: 1, deco: 0 }, 'wl-night': { part: 'wall', name: '星夜壁紙', price: 800, lv: 2, deco: 10 }, 'wl-cream': { part: 'wall', name: '奶油金壁紙', price: 1200, lv: 3, deco: 15 }, 'wl-mint': { part: 'wall', name: '薄荷花葉壁紙', price: 900, lv: 2, deco: 12, nw: 2 }, 'wl-rose': { part: 'wall', name: '玫瑰條紋壁紙', price: 1000, lv: 3, deco: 13, nw: 2 }
  };
  /* 新店的配置（8×8，2 組桌椅） */
  C.firstLayout = [
    ['oven', 2, 0, 1], ['bar', 4, 0, 1], ['register', 2, 5, 1],
    ['table-round', 5, 3, 0], ['chair-wood', 4, 3, 0], ['chair-wood', 6, 3, 2],
    ['table-round', 5, 6, 0], ['chair-wood', 4, 6, 0], ['chair-wood', 6, 6, 2],
    ['plant', 7, 0, 0], ['ottercup', 7, 2, 0], ['lamp', 0, 0, 0], ['window', 3, 0, 0], ['window', 6, 0, 0], ['painting', 0, 2, 1]
  ];
  C.firstStock = { flour: 24, sugar: 30, butter: 24, milk: 24, tea: 16, honey: 8, cocoa: 16, bread: 8, star: 8 };
  C.fuSize = function (k, d) { var s = C.fu[k].size; return d % 2 ? [s[1], s[0]] : [s[0], s[1]]; };
})(typeof window !== 'undefined' ? window : globalThis);
/* 客人：lv 幾級開始出現、w 出現比重、pat 耐心倍率、like 喜歡的料理分類（比較常點）。圖片在 assets.js 的 who。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.guest = {
    student: { name: '學生', lv: 1, w: 30, pat: 1.0, like: 'sweet' }, resident: { name: '居民', lv: 1, w: 30, pat: 1.15, like: 'bake' },
    adventurer: { name: '冒險者', lv: 2, w: 18, pat: 0.85, like: 'meal' }, professor: { name: '教授', lv: 4, w: 12, pat: 1.25, like: 'drink' },
    merchant: { name: '商人', lv: 6, w: 10, pat: 0.8, like: 'meal' }, noble: { name: '貴族', lv: 12, w: 6, pat: 0.75, like: 'sweet' },
    royal: { name: '皇家貴賓', lv: 25, w: 3, pat: 0.7, like: 'sweet' }, spirit: { name: '神秘星靈', lv: 40, w: 2, pat: 1.0, like: 'drink' }, guardian: { name: '星座守護者', lv: 60, w: 1, pat: 0.9, like: 'drink' }
  };
  /* 員工職業：lv 幾級能僱用、fee 介紹費、wage 每個營業日（20 分鐘）的薪水、can 會做的工作（越前面越優先，可以個別關掉） */
  C.job = {
    waiter: { name: '服務生', lv: 1, fee: 600, wage: 180, can: ['serve', 'clean'] }, cleaner: { name: '清潔員', lv: 1, fee: 500, wage: 150, can: ['clean', 'sweep'] },
    chef: { name: '廚師', lv: 2, fee: 900, wage: 240, can: ['stove', 'oven', 'tray', 'batch'] }, barista: { name: '咖啡師', lv: 2, fee: 900, wage: 240, can: ['bar', 'tray', 'batch'] },
    cashier: { name: '收銀員', lv: 3, fee: 700, wage: 170, can: ['pay', 'sweep'] }, manager: { name: '店長', lv: 6, fee: 2500, wage: 420, can: ['serve', 'pay', 'bar', 'stove', 'oven', 'clean', 'sweep', 'fill'] },
    stocker: { name: '補貨員', lv: 2, fee: 700, wage: 170, can: ['fill', 'sweep'], nw: 4 }
  };
  C.task = { serve: '送餐、點餐', clean: '清桌、洗碗、洗手間', sweep: '掃地', oven: '用烤爐', stove: '用爐台', bar: '調飲品', pay: '收銀', fill: '補貨', batch: '批量製作', tray: '成品上架' };
  C.staffName = ['小星', '月牙', '可可', '莓莓', '銀鈴', '棉花', '栗子', '薄荷', '阿波', '晨露', '小滿', '琥珀', '雲朵', '焦糖', '紫藤', '松果', '芝麻', '布丁', '流星', '楓糖', '小雨', '鈴蘭', '果凍', '暖暖'];
  C.staffName2 = ['麻糬', '小麥', '奶油', '花生', '豆豆', '小虎', '露露', '毛球', '丸子', '奶酪', '柚子', '小葵', '星塵', '夜羽', '鈴鐺', '小桃', '胡桃', '可頌', '杏仁', '糯米', '小柴', '綿綿', '咩咩', '鹿鹿', '圓圓', '小灰', '阿狼', '牛奶糖', '蘋果', '小草', '月見', '米香']; // 新員工的名字，不和上面重複
  C.crew = { waiter: '黑貓', cleaner: '小浣熊', chef: '小熊', barista: '水獺', cashier: '小松鼠', manager: '白狐', stocker: '柴犬', waiterb: '小綿羊', cleanerb: '小倉鼠', chefb: '小虎', baristab: '小鹿', cashierb: '小龍貓', managerb: '黑狼', stockerb: '小牛', waiterc: '綿羊女僕', baristac: '貓耳咖啡師', baristad: '藍貓飲料師', chefc: '兔耳甜點師', chefd: '松鼠烘焙師', chefe: '貓熊小廚師', stockerc: '柴犬送貨員' }; // 畫面上顯示是哪一位
  C.looks = { waiter: 2, barista: 3, chef: 4, stocker: 2 }; // 員工的 lk 最大到幾（規則 41）：0 原本那位、1＝b、2＝c、3＝d、4＝e；沒寫的職業只到 1
  C.staffName3 = ['可可豆', '草莓', '泡芙', '墨墨', '雪球', '藍藍', '小熊貓', '蜂蜜', '奶茶', '栗寶', '小湯圓', '芋圓', '波波', '蘇打', '麥穗', '小藍莓', '拿鐵', '桃桃', '阿柴', '橘子']; // 規則 41 新員工的名字，不和上面重複
  /* 18 種個性：care 在意的事（代號見 config.js 的 mind），good、bad 好事和壞事另外的倍率 */
  C.nature = {
    gourmet: { care: 'qy' }, worker: { care: 'fwpWQ' }, pupil: { care: '$Dd' }, lord: { care: 'drm', bad: 1.1 }, hero: { care: 'fkwWF' }, sweet: { care: 'qvF' }, collect: { care: 'vdF' }, shopper: { care: 'vikF' }, saver: { care: '$D' }, hygiene: { care: 'mnbhelaC' },
    enjoy: { care: 'Sd' }, family: { care: 'sTzmC' }, friends: { care: 'scrT' }, couple: { care: 'dS' }, tourist: { care: 'dvg' }, loyal: { care: 'r', good: 1.2, bad: 0.8 }, picky: { care: 'qm', good: 0.8, bad: 1.3 }, easy: { care: '', good: 1, bad: 0.5 }
  };
  C.fit = { student: 'pupil pupil sweet saver friends', resident: 'easy family hygiene saver shopper worker', adventurer: 'hero hero tourist gourmet', professor: 'picky enjoy collect hygiene', merchant: 'worker saver collect shopper', noble: 'lord enjoy gourmet couple', royal: 'lord lord picky gourmet', spirit: 'easy enjoy couple tourist', guardian: 'collect easy enjoy picky' };
  C.say = {
    good: ['太好喝了！', '下次還要來！', '這裡好漂亮！', '幸福的味道～'], ok: ['還不錯喔。', '謝謝招待。', '味道剛剛好。'], bad: ['等好久…', '我先走了。', '下次再來看看…'], sold: ['想吃的賣完了…']
  };
})(typeof window !== 'undefined' ? window : globalThis);
/* 格子：占地、碰撞、尋路、配置檢查。朝向 d：0＝+x（畫面右下）、1＝+y（左下）、2＝−x（左上）、3＝−y（右上）。
 * 每一格的後方（x−1 或 y−1）不是店面，那一側就是牆；牆飾 d=0 掛在 y−1 那面、d=1 掛在 x−1 那面。門在第 S.door 排最外面的左後牆。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, V = [[1, 0], [0, 1], [-1, 0], [0, -1]], MEM = new WeakMap(), gm = 0; // gm＝1：用客人的角度看（不能走廚房和倉庫地板，規則 53）
  function cells(it) { if (it.of) return [[it.x, it.y]]; var s = C.fuSize(it.k, it.d), o = [], a, b; if (C.fu[it.k].hole) return it.d ? [[it.x + 1, it.y], [it.x, it.y + 1], [it.x + 1, it.y + 1]] : [[it.x, it.y], [it.x + 1, it.y], [it.x, it.y + 1]]; for (b = 0; b < s[1]; b++) for (a = 0; a < s[0]; a++) o.push([it.x + a, it.y + b]); return o; }
  /* 每次配置改變（S.lay 加 1）才重算 */
  function grid(S) {
    var g = MEM.get(S); if (g && g.lay === S.lay) return g;
    g = { lay: S.lay, W: S.W, H: S.H, open: C.land.mask(S), at: {}, id: {}, solid: new Uint8Array(S.W * S.H), dist: {}, memo: {}, no: C.econ.backMap(S) }; if (g.open) g.open.forEach(function (v, i) { if (!v) g.solid[i] = 1; });
    S.items.forEach(function (it) { g.id[it.id] = it; var f = C.fu[it.k]; if (f.flat || f.wall) return; cells(it).forEach(function (c) { var i = c[1] * S.W + c[0]; if (!f.walk) g.solid[i] = 1; g.at[i] = it; }); if (f.role === 'chair' && f.seat > 1) parts(it).forEach(function (p) { g.id[p.id] = p; }); });
    MEM.set(S, g); return g;
  }
  /* 坐好幾位的沙發：每一格當成一張椅子，編號是「家具編號~第幾格」，of＝原本的家具；fx＝正面那一格 */
  function parts(it) {
    var f = C.fu[it.k], o = [], i, x = it.x, y = it.y, one = function (x, y, d, n) { o.push({ id: it.id + '~' + o.length, of: it.id, k: it.k, x: x, y: y, d: d, fx: n || [x + V[d][0], y + V[d][1]] }); };
    if (!f.hole) { for (i = 0; i < f.seat; i++) one(it.d % 2 ? x + i : x, it.d % 2 ? y : y + i, it.d); return o; } var h = it.d ? [x, y] : [x + 1, y + 1]; if (it.d) { one(x + 1, y, 2, h); one(x, y + 1, 3, h); one(x + 1, y + 1, 2, h); } else { one(x, y, 0, h); one(x + 1, y, 1, h); one(x, y + 1, 0, h); } return o;
  }
  function base(it) { return it.of || it.id; }
  function memo(S, k, f) { var m = grid(S).memo; if (gm && grid(S).no) k = '*' + k; return k in m ? m[k] : m[k] = f(); } // 同一個配置只算一次；拿到的陣列不要直接修改
  /* 用誰的角度算路：who＝1 客人、0 員工，或直接給一位客人。客人已經在裡面（剛鋪上地板）就先照一般的路走出來。沒有設定時完全照舊 */
  function as(S, who, f) { if (!grid(S).no) return f(); var o = gm; gm = who === 0 || who === 1 ? who : mine(S, who); try { return f(); } finally { gm = o; } }
  function mine(S, a) { var o = gm, e, m, q, L; gm = 1; e = entry(S); m = dist(S, e[0], e[1]); q = a.sit && grid(S).id[a.ws || a.seat]; L = q ? spots(S, q) : [here(S, a)]; gm = o; return L.some(function (p) { return m[p[1] * S.W + p[0]] >= 0; }) ? 1 : 0; }
  function inside(S, x, y) { if (!(x >= 0 && y >= 0 && x < S.W && y < S.H)) return false; var m = grid(S).open; return !m || m[y * S.W + x] === 1; } // 是不是店面（還沒買的土地不算）
  function wall(S, x, y, d) { return inside(S, x, y) && !(d ? inside(S, x - 1, y) : inside(S, x, y - 1)); } // 這一格的左後（d=1）或右後（d=0）是不是牆
  function here(S, a) { var x = Math.round(a.x), y = Math.round(a.y); return inside(S, x, y) ? [x, y] : entry(S); } // 站在哪一格；還在門外就算門口
  function floor(x) { return x < 0 ? 0 : Math.floor((x + 1) / C.cfg.floors.gap); } // 第幾層：0＝一樓
  /* 樓梯：站在下面那座的正面，可以走到上面那座的正面，反過來也一樣。{格子編號: 格子編號} */
  function port(S) { return memo(S, 'port', function () { var o = {}, L = role(S, 'stair'); L.forEach(function (a) { if (C.fu[a.k].st !== 1) return; var b = L.filter(function (q) { return C.fu[q.k].st === -1 && floor(q.x) === floor(a.x) + 1; })[0], p = spots(S, a)[0], q = b && spots(S, b)[0]; if (!p || !q) return; p = p[1] * S.W + p[0]; q = q[1] * S.W + q[0]; o[p] = q; o[q] = p; }); return o; }); }
  function free(S, x, y) { if (!inside(S, x, y)) return false; var g = grid(S), i = y * S.W + x; return !g.solid[i] && !(gm && g.no && g.no[i]); }
  /* 從某一格走到每一格的距離（廣度優先），同一個配置只算一次 */
  function dist(S, x, y) {
    var g = grid(S), k = y * S.W + x, u = gm && g.no ? 'g' + k : k, m = g.dist[u]; if (m) return m; m = g.dist[u] = new Int16Array(S.W * S.H).fill(-1); if (!free(S, x, y)) return m; m[k] = 0; var pt = port(S);
    for (var q = [k], h = 0; h < q.length; h++) { var c = q[h], cx = c % S.W, cy = (c - cx) / S.W; for (var i = 0; i < 4; i++) { var nx = cx + V[i][0], ny = cy + V[i][1], n = ny * S.W + nx; if (free(S, nx, ny) && m[n] < 0) { m[n] = m[c] + 1; q.push(n); } } n = pt[c]; if (n !== undefined && m[n] < 0) { m[n] = m[c] + 1; q.push(n); } }
    return m;
  }
  function path(S, x, y, tx, ty) { // 回傳要走過的格子（不含起點）；走不到＝null
    var m = dist(S, tx, ty), o = []; if (!inside(S, x, y)) return null; if (x === tx && y === ty) return o; if (m[y * S.W + x] < 0) return null;
    var pt = port(S); while (x !== tx || y !== ty) { var now = m[y * S.W + x], u = pt[y * S.W + x]; if (u !== undefined && m[u] === now - 1) { x = u % S.W; y = (u - x) / S.W; o.push([x, y]); continue; } for (var i = 0; i < 4; i++) { var nx = x + V[i][0], ny = y + V[i][1]; if (inside(S, nx, ny) && m[ny * S.W + nx] === now - 1) { x = nx; y = ny; o.push([x, y]); break; } } }
    return o;
  }
  /* 使用這件家具時可以站的格子 */
  function spots(S, it) { return memo(S, 's' + it.id + it.x + ',' + it.y + ',' + it.d, function () { return spots_(S, it); }); }
  function spots_(S, it) {
    var f = C.fu[it.k], o = [], v = V[it.d]; if (it.of) return free(S, it.fx[0], it.fx[1]) ? [it.fx] : spots(S, grid(S).id[it.of]); // 沙發：從正面坐下；正面是桌子就從旁邊
    if (f.use === 'front' || f.use === 'both') { (f.use === 'both' ? [v, V[(it.d + 2) % 4]] : [v]).forEach(function (v) { cells(it).forEach(function (c) { if (free(S, c[0] + v[0], c[1] + v[1])) o.push([c[0] + v[0], c[1] + v[1]]); }); }); return o; }
    cells(it).forEach(function (c) { V.forEach(function (w) { var x = c[0] + w[0], y = c[1] + w[1]; if (free(S, x, y) && !o.some(function (p) { return p[0] === x && p[1] === y; })) o.push([x, y]); }); }); return o;
  }
  function staffSpots(S, it) { // 收銀員站的位置：背面優先，其次兩側，最後才是正面
    var o = [], b = (it.d + 2) % 4; [b, (it.d + 1) % 4, (it.d + 3) % 4, it.d].forEach(function (d) { var x = it.x + V[d][0], y = it.y + V[d][1]; if (free(S, x, y)) o.push([x, y]); }); return o;
  }
  function near(S, x, y, L) { var b = null, bd = 1e9; L.forEach(function (p) { var d = dist(S, p[0], p[1])[y * S.W + x]; if (d >= 0 && d < bd) { bd = d; b = p; } }); return b; } // 離 (x, y) 最近、走得到的一格
  function tableOf(S, ch) { return memo(S, 't' + ch.id + ch.x + ',' + ch.y + ',' + ch.d, function () { return tableOf_(S, ch); }); }
  function tableOf_(S, ch) { var x = ch.x + V[ch.d][0], y = ch.y + V[ch.d][1], t = inside(S, x, y) && grid(S).at[y * S.W + x]; return t && C.fu[t.k].role === 'table' ? t : null; } // 椅子面對的桌子
  function role(S, r) { return memo(S, 'r' + r, function () { var L = S.items.filter(function (it) { return C.fu[it.k].role === r; }); return r !== 'chair' || !L.some(function (it) { return C.fu[it.k].seat > 1; }) ? L : L.reduce(function (o, it) { return o.concat(C.fu[it.k].seat > 1 ? parts(it) : [it]); }, []); }); }
  function entry(S) { return [memo(S, 'entry', function () { for (var x = 0; x < S.W - 1 && !inside(S, x, S.door); x++); return x; }), S.door]; } // 大門：這一排最外面的格子
  function canPlace(S, it, skip) { // 回傳空字串＝可以放，否則是原因
    var f = C.fu[it.k], bad = '';
    if (!f || it.d < 0 || it.d >= (f.dirs || 1)) return '這個方向不能放';
    if (f.wall) {
      if (!wall(S, it.x, it.y, it.d)) return '要掛在牆上'; if (it.d && it.y === S.door && it.x === entry(S)[0]) return '這裡是門';
      return S.items.some(function (o) { return o.id !== skip && C.fu[o.k].wall && o.d === it.d && o.x === it.x && o.y === it.y; }) ? '這裡已經有牆飾' : '';
    }
    cells(it).forEach(function (c) {
      if (bad) return; if (!inside(S, c[0], c[1])) { bad = '超出店面'; return; } if (!f.flat && c[1] === S.door && c[0] === entry(S)[0]) { bad = '不能擋住門口'; return; }
      S.items.forEach(function (o) { var g = C.fu[o.k]; if (o.id === skip || g.wall || !!g.flat !== !!f.flat) return; if (cells(o).some(function (q) { return q[0] === c[0] && q[1] === c[1]; })) bad = '和' + g.name + '重疊'; });
    });
    return bad;
  }
  /* 收銀台的排隊格位：{ 收銀台: [[x, y]…] }，第 0 格就是結帳的位置，後面每一格都和前一格相鄰。完全由擺設算出來，不用存檔。
   * 盡量直直往外排，被擋住才轉彎；不佔門口、設備和洗手間的正面、收銀員站的位置，也不和別的隊伍共用 */
  function lines(S) { return as(S, 1, function () { return rows(S).reg; }); }
  /* 洗手間的隊伍：整間店共用一隊，從離門口最近的洗手間門口旁邊開始排，不佔門口正前方 */
  function wcLine(S) { return C.cfg.wc.line ? as(S, 1, function () { return rows(S).wc; }) : []; }
  function rows(S) { return memo(S, 'lines', function () {
    var o = {}, no = {}, soft = {}, e = entry(S), key = function (x, y) { return y * S.W + x; }, put = function (m, L) { L.forEach(function (p) { m[key(p[0], p[1])] = 1; }); }, Z = role(S, 'self'), T = role(S, 'register').concat(Z);
    put(no, [e, [e[0] + 1, e[1]]]); ['oven', 'bar', 'stove', 'stair', 'wc', 'basin', 'pass', 'sink', 'back', 'ware'].forEach(function (r) { role(S, r).forEach(function (it) { put(no, spots(S, it)); }); }); T.forEach(function (it) { put(no, spots(S, it).slice(0, 1).concat(Z.indexOf(it) < 0 ? staffSpots(S, it).slice(0, 1) : [])); }); role(S, 'micro').forEach(function (it) { put(no, spots(S, it)); }); ['chair', 'shelf'].forEach(function (r) { role(S, r).forEach(function (it) { put(soft, spots(S, it)); }); });
    var B, bv, n = C.cfg.queue.max; function start(a, d, v) {
      (function walk(L, d, v) { var c = v + L.length * 100, p = L[L.length - 1]; if (c > bv) { bv = c; B = L; } if (L.length >= n) return; [d, (d + 1) % 4, (d + 3) % 4].forEach(function (q, i) { var x = p[0] + V[q][0], y = p[1] + V[q][1]; if (!free(S, x, y) || no[key(x, y)] || L.some(function (z) { return z[0] === x && z[1] === y; })) return; walk(L.concat([[x, y]]), q, v - (i ? 12 : 0) - (soft[key(x, y)] ? 4 : 0)); }); })([a], d, v);
    }
    if (n) T.forEach(function (it) { var a = spots(S, it)[0]; B = null; bv = -1e9; if (!a) { o[it.id] = []; return; } n = Z.indexOf(it) < 0 ? C.cfg.queue.max : C.cfg.conv.self.max; start(a, it.d, 0); o[it.id] = B; put(no, B); });
    B = null; bv = -1e9; if (C.cfg.wc.line) { n = C.cfg.wc.line.max; var m = dist(S, e[0], e[1]), g = role(S, 'wc').map(function (it) { var p = near(S, e[0], e[1], spots(S, it)); return p && [m[key(p[0], p[1])], p, it.d]; }).filter(Boolean).sort(function (a, b) { return a[0] - b[0]; })[0]; if (g) V.forEach(function (v, q) { var x = g[1][0] + v[0], y = g[1][1] + v[1]; if (free(S, x, y) && !no[key(x, y)]) start([x, y], q, (q === g[2] ? 0 : -6) - (soft[key(x, y)] ? 4 : 0)); }); }
    return { reg: o, wc: B || [] };
  }); }
  /* 能不能營業：入口要走得到每一組桌椅、廚房設備和收銀台 */
  function check(S) {
    var e = entry(S), err = [], warn = [], m = dist(S, e[0], e[1]), ok = function (L) { return L.some(function (p) { return m[p[1] * S.W + p[0]] >= 0; }); }, seats = [], gok = function (it) { return reach(S, it, 1); }, by = function (it) { return grid(S).no && ok(spots(S, it)) ? '（客人不能走廚房和倉庫地板）' : ''; };
    if (!free(S, e[0], e[1])) err.push({ t: '門口被擋住了', ids: [] }); else if (grid(S).no && !as(S, 1, function () { return free(S, e[0], e[1]); })) err.push({ t: '門口鋪了廚房或倉庫地板，客人進不來', ids: [] });
    [['oven', '烤爐'], ['bar', '飲品吧台'], ['register', '收銀台'], ['stove', '魔法爐台'], ['self', '自助結帳機']].forEach(function (r) {
      var L = role(S, r[0]); if (!L.length && r[0] !== 'stove' && r[0] !== 'self' && (r[0] === 'register' ? C.biz.food(S) || !role(S, 'self').length : C.biz.food(S))) err.push({ t: '還沒有擺放' + r[1], ids: [] }); L.forEach(function (it) { if (r[0] === 'register' || r[0] === 'self' ? !gok(it) : !ok(spots(S, it))) err.push({ t: r[1] + '的正面走不到' + (r[0] === 'register' || r[0] === 'self' ? by(it) : ''), ids: [it.id] }); });
    });
    var some = {}; role(S, 'chair').forEach(function (c) { if (c.of && tableOf(S, c)) some[c.of] = 1; });
    role(S, 'chair').forEach(function (c) { if (C.line.holds(S, c)) { if (!gok(c) && !some[base(c)]) { some[base(c)] = 1; warn.push({ t: '等候區有椅子走不到，客人不會坐', ids: [base(c)] }); } return; } var t = tableOf(S, c); if (!t) { if (some[c.of]) return; if (c.of) some[c.of] = 1; return warn.push({ t: '有椅子沒有面對桌子，客人不會坐', ids: [base(c)] }); } if (!gok(c)) return err.push({ t: '有椅子走不到' + by(c), ids: [base(c)] }); if (!ok(spots(S, t))) return err.push({ t: '有桌子走不到，無法送餐', ids: [t.id] }); seats.push(c); });
    role(S, 'stair').forEach(function (it) { if (!ok(spots(S, it))) err.push({ t: C.fu[it.k].name + '走不到', ids: [it.id] }); });
    role(S, 'shelf').forEach(function (it) { if (inner(S, it) ? !ok(spots(S, it)) : !gok(it)) warn.push({ t: C.fu[it.k].name + (C.fu[it.k].use === 'both' ? '前後兩面都' : '的正面') + '走不到，客人拿不到商品' + by(it), ids: [it.id] }); });
    role(S, 'pass').forEach(function (it) { if (!ok(spots(S, it))) warn.push({ t: C.fu[it.k].name + '前後兩面都走不到，餐點會照原本的方式送', ids: [it.id] }); });
    ['sink', 'back', 'ware'].forEach(function (r) { role(S, r).forEach(function (it) { if (!ok(spots(S, it))) warn.push({ t: C.fu[it.k].name + '的正面走不到，餐具不能循環使用', ids: [it.id] }); }); });
    ['wc', 'basin'].forEach(function (r) { role(S, r).forEach(function (it) { if (!gok(it)) warn.push({ t: C.fu[it.k].name + '的正面走不到，客人不會去' + by(it), ids: [it.id] }); }); });
    ['basket', 'micro'].forEach(function (r) { role(S, r).forEach(function (it) { if (C.cfg.conv && !gok(it)) warn.push({ t: C.fu[it.k].name + '走不到，客人不會用' + by(it), ids: [it.id] }); }); });
    if (C.cfg.queue) { var qn = lines(S); role(S, 'register').concat(role(S, 'self')).forEach(function (it) { var n = qn[it.id].length, m = C.fu[it.k].role === 'self' ? C.cfg.conv.self.max : C.cfg.queue.max; if (n && n < m) warn.push({ t: C.fu[it.k].name + '前面只排得下 ' + n + ' 位客人，旁邊多留一些空格可以排 ' + m + ' 位', ids: [it.id], q: 1 }); }); }
    if (C.cfg.wc.line && role(S, 'wc').some(gok)) { var wn = wcLine(S).length; if (wn < C.cfg.wc.line.max) warn.push({ t: wn ? '洗手間旁邊只排得下 ' + wn + ' 位客人，多留一些空格可以排 ' + C.cfg.wc.line.max + ' 位' : '洗手間旁邊沒有地方排隊，客滿時客人會先不去', ids: [], q: 1 }); }
    if (!seats.length && !err.length && C.biz.food(S)) err.push({ t: '至少要有一張椅子面對桌子', ids: [] });
    return { ok: !err.length, err: err, warn: warn, seats: seats };
  }
  /* 擺了（或移動了）這一件之後，會不會讓原本走得到的地方變成走不到；回傳原因，不會＝空字串 */
  var GUEST = { register: 1, self: 1, chair: 1, shelf: 1, wc: 1, basin: 1, basket: 1, micro: 1 }; // 客人自己要走到的設備
  function inner(S, it) { return C.fu[it.k].role !== 'shelf' ? !GUEST[C.fu[it.k].role] : !!(S.shop && S.shop.shelf) && (C.rset.shut(S, it.id) || C.rset.use(S, it.id) === 2); } // 只有員工要走到的：廚房設備、備貨櫃
  function reach(S, it, who) { return as(S, who === undefined ? inner(S, it) ? 0 : 1 : who, function () { var e = entry(S), m = dist(S, e[0], e[1]); return spots(S, it).some(function (p) { return m[p[1] * S.W + p[0]] >= 0; }); }); } // 從門口走不走得到
  function stuck(S) { var o = {}; S.items.forEach(function (it) { var r = C.fu[it.k].role; if (!r || r === 'chair' && !(C.fu[it.k].seat > 1 ? parts(it) : [it]).some(function (c) { return tableOf(S, c); })) return; if (!reach(S, it)) o[it.id] = it.k; }); return o; }
  function blocks(S, it) {
    var f = C.fu[it.k], T, a, b, k; if (f.flat || f.wall || f.walk) return ''; T = { W: S.W, H: S.H, door: S.door, land: S.land, lay: 1, zones: S.zones, zb: S.zb, race: S.race, shop: S.shop, items: S.items.filter(function (o) { return o.id !== it.id; }).concat([it]) }; a = memo(S, 'stuck', function () { return stuck(S); }); b = stuck(T);
    k = Object.keys(b).filter(function (i) { return i !== it.id && !(i in a); }); return k.length ? '會擋住通往' + C.fu[b[k[0]]].name + '的路' : '';
  }
  function seats(S) { var g = grid(S); if (!g.seats) g.seats = check(S).seats; return g.seats; }
  C.grid = { as: as, reach: reach, parts: parts, base: base, lines: lines, wcLine: wcLine, stuck: stuck, floor: floor, port: port, wall: wall, here: here, blocks: blocks, V: V, memo: memo, get: grid, cells: cells, inside: inside, free: free, dist: dist, path: path, spots: spots, staffSpots: staffSpots, near: near, tableOf: tableOf, role: role, entry: entry, canPlace: canPlace, check: check, seats: seats };
})(typeof window !== 'undefined' ? window : globalThis);
/* 帳目：背包、流水、買賣、計價。所有咖啡幣變動都要經過 post()；同一個流水編號只會執行一次。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg;
  function stat() { return { inc: 0, ing: 0, waste: 0, other: 0, wage: 0, sold: 0, guests: 0, fail: 0, sat: 0, satN: 0, buy: 0, exp: 0 }; } // inc 營業收入、ing 售出料理的食材成本、waste 浪費的食材、other 家具等支出、buy 今天進貨花費（現金）
  function post(S, id, type, amt, ref) { // amt 正數收入、負數支出；餘額不足或編號重複＝false
    if (S.led.some(function (x) { return x[0] === id; })) return false; if (amt !== Math.round(amt)) throw new Error('金額必須是整數'); if (S.coin + amt < 0) return false;
    S.coin += amt; S.led.push([id, type, amt, S.coin, S.day.no, ref || '']); if (S.led.length > F.keepLedger) S.led.splice(0, S.led.length - F.keepLedger); return true;
  }
  function tx(S, p) { return p + '-' + S.day.no + '-' + (++S.seq); }
  /* 背包：ing[食材]＝[數量, 總成本]；fu[家具]＝數量 */
  function slots(bag) { var n = 0; Object.keys(bag.ing).forEach(function (k) { n += Math.ceil(bag.ing[k][0] / F.stack.ing); }); Object.keys(bag.fu).forEach(function (k) { n += Math.ceil(bag.fu[k] / F.stack.fu); }); return n; }
  function fits(S, ing, fu) { var b = { ing: {}, fu: Object.assign({}, S.bag.fu) }; Object.keys(S.bag.ing).forEach(function (k) { b.ing[k] = [S.bag.ing[k][0], 0]; }); Object.keys(ing || {}).forEach(function (k) { b.ing[k] = [(b.ing[k] ? b.ing[k][0] : 0) + ing[k], 0]; }); Object.keys(fu || {}).forEach(function (k) { b.fu[k] = (b.fu[k] || 0) + fu[k]; }); return slots(b) <= S.bag.max + (b.fu[F.wc.free] && S.wcg ? 1 : 0) + (F.wc.sup ? (F.pass && b.fu[F.pass.free] && S.pcg ? 1 : 0) + (b.fu[F.wc.sup.can] && S.sp ? 1 : 0) : 0) + (F.ware && S.dw ? F.ware.free.filter(function (k) { return b.fu[k]; }).length : 0); } // 送的洗手間、出餐櫃、垃圾桶、三座餐具設備不占背包格子
  function have(S, k) { return S.bag.ing[k] ? S.bag.ing[k][0] : 0; }
  function buyIng(S, cart) { // cart {食材: 數量}；回傳錯誤訊息，成功＝''
    var c = 0, bad = false; Object.keys(cart).forEach(function (k) { if (!C.ing[k] || !(cart[k] > 0) || cart[k] !== Math.floor(cart[k])) bad = true; else c += C.ing[k].price * cart[k]; });
    if (bad || !c) return '沒有可以購買的食材'; if (!fits(S, cart)) return '背包放不下了'; if (!post(S, tx(S, 'buy'), 'ing', -c, Object.keys(cart).map(function (k) { return k + '×' + cart[k]; }).join(' '))) return '咖啡幣不夠';
    Object.keys(cart).forEach(function (k) { var b = S.bag.ing[k] = S.bag.ing[k] || [0, 0]; b[0] += cart[k]; b[1] += cart[k] * C.ing[k].price; }); S.day.s.buy += c; return '';
  }
  function takeIng(S, use) { // 扣食材，回傳成本（加權平均）；不夠＝-1，而且什麼都不扣
    var K = Object.keys(use), c = 0; if (K.some(function (k) { return have(S, k) < use[k]; })) return -1;
    K.forEach(function (k) { var b = S.bag.ing[k], v = b[0] === use[k] ? b[1] : Math.round(b[1] * use[k] / b[0]); b[0] -= use[k]; b[1] -= v; c += v; if (!b[0]) delete S.bag.ing[k]; }); return c;
  }
  function stockValue(S) { return Object.keys(S.bag.ing).reduce(function (s, k) { return s + S.bag.ing[k][1]; }, 0); }
  function deco(S) { var n = 0; S.items.forEach(function (i) { n += C.fu[i.k].deco || 0; }); ['floor', 'wall'].forEach(function (p) { n += C.skin[S.skin[p]].deco; }); return n; }
  function gain(S, dish) { return Math.round(C.rec(dish).exp * (1 + (S.lv - 1) * F.expLv)); }
  function addExp(S, n) { var up = 0; S.day.s.exp += n; if (S.lv >= F.maxLv) return 0; S.exp += n; while (S.lv < F.maxLv && S.exp >= C.need(S.lv)) { S.exp -= C.need(S.lv); S.lv++; up++; } if (S.lv >= F.maxLv) S.exp = 0; return up; }
  function mlv(S, dish) { var n = S.mast[dish] || 0, l = 0; F.master.forEach(function (x, i) { if (n >= x) l = i; }); return l; }
  /* 日曆統計：每天一筆，週和月由這裡加總。用台灣日期 */
  function date(ms) { return new Date(ms + F.tz * 3600000).toISOString().slice(0, 10); }
  function add(a, s) { Object.keys(s).forEach(function (k) { if (typeof s[k] === 'number') a[k] = (a[k] || 0) + s[k]; }); return a; }
  function toCal(S, s) { if (!S.wall) return; var d = date(S.wall), K; add(S.cal[d] = S.cal[d] || stat(), s); K = Object.keys(S.cal).sort(); while (K.length > F.keepCal) delete S.cal[K.shift()]; }
  function span(S, by) { // by：day、week（星期一開始）、month；進行中的營業日也算進今天。新的在前面
    var o = {}, put = function (d, s) { var t = new Date(d + 'T00:00:00Z'), k = by === 'month' ? d.slice(0, 7) : d; if (by === 'week') { t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); k = t.toISOString().slice(0, 10); } add(o[k] = o[k] || stat(), s); };
    Object.keys(S.cal).forEach(function (d) { put(d, S.cal[d]); }); if (S.wall && Object.keys(S.day.s).some(function (k) { return S.day.s[k]; })) put(date(S.wall), S.day.s); return Object.keys(o).sort().reverse().map(function (k) { return [k, o[k]]; });
  }
  /* 背包擴充、自動進貨、學院補助 */
  function nextBag(S) { return F.bag.filter(function (b) { return b[0] > S.bag.max; })[0] || null; }
  function bagUp(S, size) { var b = nextBag(S); if (!b) return '背包已經是最大的'; if (size !== b[0]) return '背包已經更新，請再確認一次'; if (S.lv < b[2]) return b[2] + ' 級才能擴充'; if (!post(S, 'bag-' + b[0], 'fu', -b[1], '')) return '咖啡幣不夠'; S.day.s.other += b[1]; S.bag.max = b[0]; return ''; }
  function wants(S, n) { var c = {}; C.sim.menu(S).concat(C.shop.makes(S)).forEach(function (d) { Object.keys(C.rec(d).use).forEach(function (k) { if (have(S, k) < n && !C.sw.off(S, 'ing', k)) c[k] = n - have(S, k); }); }); return c; } // 會用到的原料要補多少：點餐菜單，加上貨架要賣的自製商品（就算沒有放在菜單上）
  function restock(S, n, keep) { // 一種一種買，買不起或放不下就停在那裡；keep＝要留下來的錢。回傳買了幾種
    var U = C.pur, c = wants(S, 1e9), m = 0; Object.keys(c).forEach(function (k) { var r = U.line(S, 'ing', k, n), h = have(S, k); if (h < r[0]) c[k] = r[1] - h; else delete c[k]; }); Object.keys(c).sort(function (a, b) { return have(S, a) - have(S, b); }).forEach(function (k) { var q = U.most(S, keep, C.ing[k].price, c[k]), o = {}; if (q < 1) return; o[k] = q; if (!buyIng(S, o)) { m++; U.spend(S, q * C.ing[k].price); } }); return m;
  }
  function needAid(S) { return S.coin < F.aid.below && (C.biz.food(S) || !C.biz.stock(S)) && !C.sim.menu(S).some(function (d) { return C.sim.servings(S, d) > 0; }) && !S.guests.some(function (g) { return g.st === 'eat' || g.st === 'pay' || g.tab && g.tab.length; }) && S.aid !== S.day.no; }
  function aid(S) { if (!needAid(S)) return '現在不能領補助'; if (!post(S, 'aid-' + S.day.no, 'gift', F.aid.coin, '')) return '今天已經領過了'; S.aid = S.day.no; S.day.s.other -= F.aid.coin; return ''; }
  function net(s) { return s.inc - s.ing - s.waste - s.other - s.wage; }
  /* 家具 */
  function putBag(S, k) { S.bag.fu[k] = (S.bag.fu[k] || 0) + 1; }
  function place(S, k, x, y, d, buy) { // 背包有就用背包的，沒有就購買；回傳錯誤訊息
    var f = C.fu[k], it = { id: 'f' + (S.seq + 1), k: k, x: x, y: y, d: d }, e = !f ? '沒有這件家具' : f.st ? '樓梯要在「店鋪擴建」建造' : C.grid.canPlace(S, it); if (e) return e;
    if (S.bag.fu[k]) { if (!--S.bag.fu[k]) delete S.bag.fu[k]; } else { if (!buy) return '背包裡沒有這件家具'; if (S.lv < C.biz.lvF(S, k)) return f.lv + ' 級解鎖'; if (!post(S, tx(S, 'fu'), 'fu', -f.price, k)) return '咖啡幣不夠'; S.day.s.other += f.price; }
    it.id = 'f' + (++S.seq); if (f.shelf) C.shop.add(S, it); if (S.gearKept && S.gearKept[k]) { S.gear[it.id] = S.gearKept[k].sort().pop(); if (!S.gearKept[k].length) delete S.gearKept[k]; } S.items.push(it); S.lay++; S.tot.place++; return '';
  }
  function item(S, id) { return S.items.filter(function (i) { return i.id === id; })[0]; }
  function move(S, id, x, y, d) { var it = item(S, id), e; if (!it) return '找不到家具'; if (C.fu[it.k].st && C.grid.floor(x) !== C.grid.floor(it.x)) return '樓梯要留在同一層'; e = C.grid.canPlace(S, { id: id, k: it.k, x: x, y: y, d: d }, id); if (e) return e; it.x = x; it.y = y; it.d = d; S.lay++; return ''; }
  function store(S, id) { var it = item(S, id), a = {}, e; if (!it) return '找不到家具'; if (C.fu[it.k].st) return '樓梯不能收起來，可以移動位置'; a[it.k] = 1; if (!fits(S, null, a)) return '背包放不下了'; e = C.shop.busy(S, it); if (e) return e; C.shop.drop(S, it); if (S.gear && S.gear[id]) { S.gearKept = S.gearKept || {}; (S.gearKept[it.k] = S.gearKept[it.k] || []).push(S.gear[id]); delete S.gear[id]; } S.items.splice(S.items.indexOf(it), 1); S.lay++; putBag(S, it.k); delete S.dirty[id]; C.hy.forget(S, id); C.pass.purge(S); C.ware.gone(S, id); return ''; }
  /* 洗手間是必備設施。S.wcg＝1 表示送過了；送的那一座可以收回、移動，但不能賣 */
  function wcGift(S) { var k = F.wc.free; if (C.fu[k] && !S.wcg) { S.wcg = 1; putBag(S, k); } k = F.pass && F.pass.free; if (k && C.fu[k] && !S.pcg) { S.pcg = 1; putBag(S, k); } k = F.wc.sup; if (k && !S.sp) { S.sp = Object.assign({}, k.gift); if (C.fu[k.can]) putBag(S, k.can); } if (k && F.wc.op && S.sp.aroma === undefined) S.sp.aroma = k.gift.aroma; C.ware.gift(S); return S; } // 出餐櫃也送一座（S.pcg＝1 表示送過了）
  function wcKeep(S, k) { return (k === F.wc.free && S.wcg || F.pass && k === F.pass.free && S.pcg || F.wc.sup && k === F.wc.sup.can && S.sp || F.ware && S.dw && F.ware.free.indexOf(k) >= 0) && (S.bag.fu[k] || 0) + S.items.filter(function (i) { return i.k === k; }).length < 2 ? '這一座是送給每間店的，不能賣' : ''; }
  function wcNeed(S) { // 還缺洗手間就回傳原因；只在開始營業的時候檢查
    if (!F.wc.need || !C.fu[F.wc.free] || !C.biz.food(S)) return ''; var R = C.grid, L = R.role(S, 'wc'), e = R.entry(S), m; if (!L.length) return Object.keys(S.bag.fu).some(function (k) { return C.fu[k].role === 'wc'; }) ? '還沒有擺放洗手間，背包裡有一座可以用' : '還沒有擺放洗手間';
    return L.some(function (it) { return R.reach(S, it); }) ? '' : '洗手間的正面走不到';
  }
  function sell(S, k) { if (!S.bag.fu[k]) return '背包裡沒有這件家具'; if (wcKeep(S, k)) return wcKeep(S, k); var v = Math.floor(C.fu[k].price * F.sell); if (!--S.bag.fu[k]) delete S.bag.fu[k]; post(S, tx(S, 'sell'), 'sell', v, k); S.day.s.other -= v; return ''; }
  /* 設備升級：S.gear[家具編號]＝等級，沒寫就是 1 級；收進背包再擺出來，等級會留著 */
  function gear(S, id) { return S.gear && S.gear[id] || 1; }
  function gearFx(S, id) { return F.gear.fx[gear(S, id) - 1]; } // 製作、收銀的時間變成幾倍
  function canUp(r) { return F.gear.roles.indexOf(r) >= 0 || r === 'pass' && !!F.pass && !!F.pass.two; } // 出餐櫃升級＝多幾格（規則 25）
  function gearCost(S, id) { var it = item(S, id), l = gear(S, id); return it && canUp(C.fu[it.k].role) && l < F.gear.fx.length ? Math.round(C.fu[it.k].price * F.gear.cost[l - 1]) : 0; }
  function gearUp(S, id, lv) { // lv：畫面上看到要升到幾級，避免連點升兩次
    var c = gearCost(S, id), l = gear(S, id); if (!item(S, id)) return '找不到設備'; if (!c) return '已經是最高等級'; if (lv !== l + 1) return '設備已經更新，請再確認一次'; if (S.lv < F.gear.lv[l - 1]) return '店鋪 ' + F.gear.lv[l - 1] + ' 級才能升級'; if (!post(S, tx(S, 'gear'), 'fu', -c, item(S, id).k)) return '咖啡幣不夠'; S.day.s.other += c; S.gear = S.gear || {}; S.gear[id] = lv; return '';
  }
  function skin(S, k) { var s = C.skin[k]; if (!s) return '沒有這個樣式'; if (S.own.indexOf(k) < 0) { if (S.lv < s.lv) return s.lv + ' 級解鎖'; if (!post(S, tx(S, 'skin'), 'fu', -s.price, k)) return '咖啡幣不夠'; S.day.s.other += s.price; S.own.push(k); } S.skin[s.part] = k; return ''; }
  function unlocks(lv) { var o = []; Object.keys(C.fu).forEach(function (k) { if (C.fu[k].lv === lv && !C.fu[k].st) o.push(['fu', k, C.fu[k].name]); }); Object.keys(C.skin).forEach(function (k) { if (C.skin[k].lv === lv && C.skin[k].price) o.push(['skin', k, C.skin[k].name]); }); Object.keys(C.dish).forEach(function (k) { if (lv > 1 && C.dish[k].lv === lv) o.push(['dish', k, C.dish[k].name]); }); Object.keys(C.goods).forEach(function (k) { if (lv > 1 && Math.max(C.goods[k].lv, C.shop.from(C.goods[k].type)) === lv && !C.goods[k].dish) o.push(['goods', k, '可以進貨' + C.goods[k].name]); else if (lv > 1 && C.goods[k].whole && C.goods[k].lv === lv) o.push(['goods', k, '可以製作整顆' + C.goods[k].name]); }); Object.keys(C.job).forEach(function (k) { if (lv > 1 && C.job[k].lv === lv) o.push(['job', k, '可以僱用' + C.job[k].name]); }); F.staff.max.forEach(function (m) { if (lv > 1 && m[0] === lv) o.push(['max', m[1], '員工上限 ' + m[1] + ' 位']); }); F.bag.forEach(function (b) { if (b[2] === lv) o.push(['bag', b[0], '背包可擴充到 ' + b[0] + ' 格']); }); F.stages.forEach(function (s) { if (lv > 1 && s.lv === lv) o.unshift(['stage', s.key, '發展成' + s.name]); }); F.floors.list.forEach(function (f) { if (f.lv === lv) o.push(['floor', f.name, '可以蓋' + f.name]); }); F.land.tiers.forEach(function (t) { if (lv > 1 && t[0] === lv) o.push(['land', t[1], '營業面積可以擴到 ' + t[1] + ' 格']); }); return o; }
  function claim(S, id) { var q = C.quests.filter(function (x) { return x.id === id; })[0]; if (!q || S.quest[id] || (S.tot[q.k] || 0) < q.n) return '還沒完成'; if (!post(S, 'quest-' + id, 'gift', q.coin, id)) return '已經領過了'; S.day.s.other -= q.coin; S.quest[id] = 1; return ''; }
  /* 分區地板：S.zones＝[[花色, x, y, 寬, 長]…]，後鋪的在上面；沒鋪過就沒有這個欄位。不花錢、不加裝飾值、不影響走路 */
  function zoneOk(S, z) { return Array.isArray(z) && Object.prototype.hasOwnProperty.call(C.zones, z[0]) && rectOk(S, z); }
  function rectOk(S, z) { var int = function (n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }, f, x, y; if (!Array.isArray(z) || z.length !== 5 || !z.slice(1).every(int) || z[1] < 0 || z[2] < 0 || z[3] < 1 || z[4] < 1) return false; f = C.land.frame(S, C.grid.floor(z[1])); if (!f || z[1] < f[0] || z[1] + z[3] > f[0] + f[2] || z[2] + z[4] > f[3]) return false; for (y = z[2]; y < z[2] + z[4]; y++) for (x = z[1]; x < z[1] + z[3]; x++) if (C.grid.inside(S, x, y)) return true; return false; }
  function zone(S, k, x, y, w, h) { var z = [k, x, y, w, h], L = S.zones || []; if (!zoneOk(S, z)) return '這個範圍不能鋪地板'; L = L.filter(function (o) { return !(o[1] >= x && o[2] >= y && o[1] + o[3] <= x + w && o[2] + o[4] <= y + h); }); if (L.length >= F.zoneMax) return '最多鋪 ' + F.zoneMax + ' 塊，先移除一塊再鋪'; var had = hasBack(S.zones), e = S.zb === 1 && !S.race && backWhy(S, L.concat([z])); if (e) return '鋪在這裡，' + e + '。換個範圍，或先關掉「禁止客人進入」'; S.zones = L.concat([z]); backFix(S, had); return ''; } // 整塊被蓋住的舊地板順便拿掉
  function zoneDel(S, i) { if (!S.zones || !S.zones[i]) return '找不到這塊地板'; var had = hasBack(S.zones); S.zones.splice(i, 1); if (!S.zones.length) delete S.zones; backFix(S, had); return ''; }
  function zoneFit(S) { if (S.zb !== undefined && (S.zb !== 0 && S.zb !== 1 || !Array.isArray(S.zones))) delete S.zb; if (!S.zones) return; S.zones = (Array.isArray(S.zones) ? S.zones : []).filter(function (z) { return zoneOk(S, z); }).slice(0, F.zoneMax); if (!S.zones.length) delete S.zones; if (!hasBack(S.zones)) delete S.zb; } // 讀檔：看不懂的地板不要，不影響其他資料
  /* 後場禁止客人進入（規則 53）：S.zb＝1 開、0 店主自己關掉、沒有＝還沒決定。只看最上面那層地板；員工、店主、合作夥伴照走 */
  function isBack(k) { return !!F.back && F.back.indexOf(k) >= 0; }
  function hasBack(Z) { return (Z || []).some(function (z) { return z && (z[0] === 'kitchen' || z[0] === 'depot'); }); }
  function backMap(S) { if (!F.back || S.zb !== 1 || S.race || !S.zones) return null; var m = new Uint8Array(S.W * S.H), n = 0; S.zones.forEach(function (z) { var v = isBack(z[0]) ? 1 : 0, x, y; for (y = z[2]; y < Math.min(S.H, z[2] + z[4]); y++) for (x = z[1]; x < Math.min(S.W, z[1] + z[3]); x++) m[y * S.W + x] = v; }); m.forEach(function (v) { n += v; }); return n ? m : null; }
  function backWhy(S, Z) { // 開了以後，有沒有哪裡變成客人走不到；沒有＝空字串
    var at = function (b, n) { var r = C.grid.check(Object.assign({}, S, { zones: Z, zb: b, lay: n })); return r.err.concat(r.warn).filter(function (x) { return !x.q; }); }, key = function (x) { return x.t.replace(/（客人.*$/, '') + x.ids.join(); }, A = {}, B; at(0, 1).forEach(function (x) { A[key(x)] = 1; }); B = at(1, 2).filter(function (x) { return !A[key(x)]; })[0]; return B ? B.t.replace(/（客人.*$/, '') : '';
  }
  function backFix(S, had) { // 地板改過以後：第一次鋪就自動打開；會擋到客人就先不開
    if (!F.back || S.race) return; var on = S.zb === 1; if (!hasBack(S.zones)) delete S.zb; else if (on ? backWhy(S, S.zones) : !had && S.zb === undefined && !backWhy(S, S.zones)) { if (on) delete S.zb; else S.zb = 1; } if (on || S.zb === 1) S.lay++;
  }
  function backSet(S, v) { if (!F.back) return '雲端還沒更新，暫時不能使用'; if (v !== 0 && v !== 1) return '不正確的動作'; if (!hasBack(S.zones)) return '先鋪廚房地板或倉庫地板'; var e = v ? backWhy(S, S.zones) : ''; if (e) return '還不能開：' + e; S.zb = v; S.lay++; return ''; }
  /* 整份擺法一次換掉：L＝[[家具編號, x, y, d]…]，Z＝新的分區地板（0＝不改）。先在副本上全部檢查，任何一件不合格就什麼都不改；try＝只檢查 */
  function layout(S, L, Z, dry) {
    var R = C.grid, BAD = '不正確的擺法', by = {}, to = {}, T, e = '', a, b, k; if (!Array.isArray(L) || !L.length || L.length > S.items.length || Z && (!Array.isArray(Z) || Z.length > F.zoneMax)) return BAD; S.items.forEach(function (it) { by['#' + it.id] = it; });
    if (!L.every(function (q) { var it = Array.isArray(q) && q.length === 4 && typeof q[0] === 'string' && by['#' + q[0]]; if (!it || to['#' + q[0]] || !q.slice(1).every(function (n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n >= 0; }) || q[1] >= S.W || q[2] >= S.H || q[3] > 3 || C.fu[it.k].st || R.floor(q[1]) !== R.floor(it.x)) return false; to['#' + q[0]] = { id: it.id, k: it.k, x: q[1], y: q[2], d: q[3] }; return true; })) return BAD;
    T = { W: S.W, H: S.H, door: S.door, land: S.land, lay: 1, bag: S.bag, items: S.items.map(function (it) { return to['#' + it.id] || it; }) }; Object.keys(to).some(function (k) { return e = R.canPlace(T, to[k], to[k].id); }); if (e) return e;
    /* 打烊時只要放得下就好（復原成原本的擺法一定要能成功，開店前本來就會再檢查）；營業中和自動佈置要全部走得到 */
    if (dry || S.day.st !== 'closed') { a = R.stuck(S); b = R.stuck(T); k = Object.keys(b).filter(function (i) { return !(i in a); })[0]; if (k) return '會擋住通往' + C.fu[b[k]].name + '的路'; a = R.check(S); b = R.check(T); if (a.ok && !b.ok) return b.err[0].t; if (a.seats.length > b.seats.length) return '有椅子會不能坐'; if (!wcNeed(S) && wcNeed(T)) return wcNeed(T); }
    if (Z && !Z.every(function (z) { return zoneOk(T, z); })) return '這個範圍不能鋪地板';
    if (dry) return ''; var had = hasBack(S.zones); S.items.forEach(function (it) { var q = to['#' + it.id]; if (!q) return; it.x = q.x; it.y = q.y; it.d = q.d; }); if (Z) { if (Z.length) S.zones = Z.map(function (z) { return z.slice(); }); else delete S.zones; } S.lay++; backFix(S, had); return '';
  }
  C.econ = { backMap: backMap, backWhy: backWhy, backSet: backSet, hasBack: hasBack, rectOk: rectOk, layout: layout, zone: zone, zoneDel: zoneDel, zoneFit: zoneFit, wcGift: wcGift, wcKeep: wcKeep, wcNeed: wcNeed, gear: gear, gearFx: gearFx, gearCost: gearCost, gearUp: gearUp, canUp: canUp, stat: stat, post: post, tx: tx, slots: slots, fits: fits, have: have, buyIng: buyIng, takeIng: takeIng, stockValue: stockValue, deco: deco, addExp: addExp, mlv: mlv, net: net, place: place, move: move, store: store, sell: sell, skin: skin, unlocks: unlocks, claim: claim, item: item, gain: gain, date: date, toCal: toCal, span: span, nextBag: nextBag, bagUp: bagUp, wants: wants, restock: restock, needAid: needAid, aid: aid };
})(typeof window !== 'undefined' ? window : globalThis);
/* 土地與店鋪發展階段。所有等級、面積、價格都在 config.js 的 land 和 stages。
 * 店面＝原本的店（home）＋買下的土地區塊。區塊一格 4×4，編號「bx,by」是和原本的店比的位置，負數在店的後方；往後方擴建時整間店的座標會往前移，編號不變。
 * S.land 是第一次買地才建立的 {home:[寬,長], ox, oy, own:[區塊…], work:{id,t,sec,paid}}；沒有這份資料＝整間店（S.W×S.H）都已經解鎖，所以舊存檔不用升級，也不會變小。
 * S.W、S.H 是外框大小，框裡沒買的格子不能走、不能放東西（grid.js 的 mask）。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.land, E = C.econ, N = Q.lot, V = F.floors;
  function get(S) { return S.land || { home: [S.W, S.H], ox: 0, oy: 0, own: [], work: null }; }
  function key(bx, by) { return bx + ',' + by; }
  function parse(id) { var m = typeof id === 'string' && /^(-?\d{1,2}),(-?\d{1,2})$/.exec(id); return m && key(+m[1], +m[2]) === id ? [+m[1], +m[2]] : null; }
  function rect(S, id) { var p = parse(id), L = get(S); return [L.ox + p[0] * N, L.oy + p[1] * N, N, N]; } // 現在的座標；可能是負的
  /* 一樓的外框 [寬, 長]。蓋了樓上之後 S.W、S.H 會包含樓上 */
  function box(S) { var L = S.land, w, h; if (!L) return [S.W, S.H]; w = L.ox + L.home[0]; h = L.oy + L.home[1]; L.own.forEach(function (id) { var r = rect(S, id); w = Math.max(w, r[0] + N); h = Math.max(h, r[1] + N); }); return [w, h]; }
  function floors(S) { return S.land && S.land.fl || []; } // 樓上每一層的 [寬, 長]
  function frame(S, f) { var b = f ? floors(S)[f - 1] : box(S); return b && [f * V.gap, 0, b[0], b[1]]; } // 第 f 層的外框（0＝一樓）
  function resize(S) { var b = box(S), f = floors(S); S.W = b[0]; S.H = b[1]; f.forEach(function (z, i) { S.W = (i + 1) * V.gap + z[0]; S.H = Math.max(S.H, z[1]); }); }
  /* 哪些格子是店面；整個外框都是＝null */
  function mask(S) {
    if (!S.land) return null; var m = new Uint8Array(S.W * S.H), L = S.land, put = function (x, y, w, h) { for (var b = Math.max(0, y); b < Math.min(S.H, y + h); b++) for (var a = Math.max(0, x); a < Math.min(S.W, x + w); a++) m[b * S.W + a] = 1; };
    put(L.ox, L.oy, L.home[0], L.home[1]); L.own.forEach(function (id) { put.apply(null, rect(S, id)); }); floors(S).forEach(function (z, i) { put((i + 1) * V.gap, 0, z[0], z[1]); }); return m;
  }
  function area(S) { var m = mask(S), n = 0, i; if (!m) return S.W * S.H; for (i = 0; i < m.length; i++) n += m[i]; return n; }
  function ground(S) { return floors(S).reduce(function (a, z) { return a - z[0] * z[1]; }, area(S)); } // 一樓的面積；土地的價格和條件只看一樓
  function size(S) { var a = area(S), f = floors(S).length; return f ? a + ' 格・' + (f + 1) + ' 層' : a === S.W * S.H ? S.W + '×' + S.H : a + ' 格'; } // 給名單顯示用
  function fresh(S, id) { var r = rect(S, id), o = [], x, y; for (y = r[1]; y < r[1] + N; y++) for (x = r[0]; x < r[0] + N; x++) if (!C.grid.inside(S, x, y)) o.push([x, y]); return o; } // 這一塊會多出哪些格子（原本的店可能已經佔了一部分）
  /* 累積營業額、聲望：舊存檔第一次用到時，由報表和銷售紀錄推算起點 */
  function rev(S) { if (S.tot.rev >= 0) return S.tot.rev; var a = 0, b = 0, k; for (k in S.cal) a += S.cal[k].inc || 0; S.hist.forEach(function (h) { b += h.inc || 0; }); return Math.max(a, b) + S.day.s.inc; }
  function earn(S, v) { S.tot.rev = rev(S) + v; } // 要在記入當天收入之前呼叫
  function fame(S) { return S.tot.fame >= 0 ? S.tot.fame : Math.round(S.tot.sold * Math.max(0, Math.min(1, (S.rate - 2) / 2.5))); }
  function rated(S, sat) { var v = 0; Q.fame.some(function (f) { if (sat >= f[0]) { v = f[1]; return true; } return false; }); S.tot.fame = Math.max(0, fame(S) + v); }
  /* ---------- 可以買哪裡 ---------- */
  function hash(id) { var h = 7, i; for (i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return h; }
  function side(S, id) { var p = parse(id), h = get(S).home, x = p[0] < 0 ? -1 : p[0] * N >= h[0] ? 1 : 0, y = p[1] < 0 ? -1 : p[1] * N >= h[1] ? 1 : 0; return { '-1,-1': '正後方', '-1,0': '左後方', '-1,1': '左側', '0,-1': '右後方', '0,0': '店內', '0,1': '左前方', '1,-1': '右側', '1,0': '右前方', '1,1': '正前方' }[x + ',' + y]; }
  function name(S, id) { var f = isF(id); if (f) return V.list[f - 1].name; var h = hash(id); return Q.names[0][h % Q.names[0].length] + Q.names[1][Math.floor(h / 13) % Q.names[1].length] + '（' + side(S, id) + '）'; }
  function isF(id) { var m = typeof id === 'string' && /^F(\d)$/.exec(id); return m && V.list[m[1] - 1] ? +m[1] : 0; } // 樓層的施工編號：F1＝二樓
  function tier(a) { return Q.tiers.filter(function (t) { return t[1] >= a; })[0] || null; } // 營業面積要到 a 格，需要哪一階的條件
  function max(S) { var n = 0; Q.tiers.forEach(function (t) { if (S.lv >= t[0]) n = t[1]; }); return Math.max(n, ground(S)); }
  function price(a, n) { return Math.max(Q.round, Math.round(n * Q.unit[0] * Math.pow(a, Q.unit[1]) / Q.round) * Q.round); } // 店越大，每一格越貴
  function touch(S, id) { // 和現在的店相連、從門口走得到的邊有幾格
    var e = C.grid.entry(S), m = C.grid.dist(S, e[0], e[1]), n = 0; fresh(S, id).forEach(function (c) { C.grid.V.forEach(function (v) { var x = c[0] + v[0], y = c[1] + v[1]; if (C.grid.inside(S, x, y) && m[y * S.W + x] >= 0) n++; }); }); return n;
  }
  function next(S, id) { var c = {}; fresh(S, id).forEach(function (q) { c[key(q[0], q[1])] = 1; }); return Object.keys(c).some(function (k) { var q = parse(k); return C.grid.V.some(function (v) { return C.grid.inside(S, q[0] + v[0], q[1] + v[1]); }); }); } // 有沒有緊鄰現在的店面
  function info(S, id) { // st：own 已開放、work 施工中、can 緊鄰（可以買或還差條件）、far 還不相連；why＝現在不能買的原因
    var p = parse(id), L = get(S), a = ground(S), b, c, n, t, r, o; if (!p) return null; r = rect(S, id); c = fresh(S, id); n = c.length;
    o = { id: id, name: name(S, id), x: r[0], y: r[1], add: n, st: 'can', why: '', bad: [] }; if (!n) { o.st = 'own'; return o; } if (L.work && L.work.id === id) { o.st = 'work'; o.left = Math.max(0, L.work.sec - L.work.t); o.sec = L.work.sec; return o; }
    t = tier(a + n); o.area = a + n; o.price = price(a, n); if (t) { o.lv = t[0]; o.rev = t[2]; o.fame = t[3]; o.sec = Math.max(Q.minSec, Math.round(t[4] * n / (N * N))); }
    b = box(S); if (Math.max(b[0], r[0] + N) - Math.min(0, r[0]) > Q.span || Math.max(b[1], r[1] + N) - Math.min(0, r[1]) > Q.span) { o.st = 'far'; o.why = '離原本的店太遠了'; return o; } if (!next(S, id)) { o.st = 'far'; o.why = '要先買下和店面相連的土地'; return o; }
    if (!t) { o.why = '已經是最大的營業面積'; return o; } if (S.lv < t[0]) o.bad.push('lv'); if (rev(S) < t[2]) o.bad.push('rev'); if (fame(S) < t[3]) o.bad.push('fame'); if (S.coin < o.price) o.bad.push('coin');
    o.why = L.work ? '另一處正在施工' : o.bad[0] === 'lv' ? '需要店鋪 ' + t[0] + ' 級' : o.bad[0] === 'rev' ? '累積營業額還不夠' : o.bad[0] === 'fame' ? '店鋪聲望還不夠' : touch(S, id) < Q.touch ? '和店面相連的地方被家具擋住了，請先空出 ' + Q.touch + ' 格走道' : o.bad.length ? '還差 ' + (o.price - S.coin) + ' 咖啡幣' : ''; return o;
  }
  function plan(S) { // 鳥瞰圖上的所有區塊：現在的店往外再多兩圈
    var L = get(S), b = box(S), x0 = Math.floor(-L.ox / N) - 2, y0 = Math.floor(-L.oy / N) - 2, x1 = Math.ceil((b[0] - L.ox) / N) + 1, y1 = Math.ceil((b[1] - L.oy) / N) + 1, o = [], x, y; for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) o.push(key(x, y)); return { x0: x0, y0: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, ids: o };
  }
  function near(S) { return C.grid.memo(S, 'lots' + (get(S).work ? get(S).work.id : ''), function () { return plan(S).ids.filter(function (id) { var i = info(S, id); return i.st === 'can' || i.st === 'work'; }); }); } // 緊鄰店面、還沒開放的土地
  function at(S, x, y) { var L = get(S); return key(Math.floor((x - L.ox) / N), Math.floor((y - L.oy) / N)); }
  /* ---------- 購買與施工 ---------- */
  function buy(S, id, seen) { // seen：玩家在畫面上看到的價格，不一致就請他再看一次
    var i = info(S, id); if (!i) return '沒有這塊土地'; if (i.st === 'own') return '這塊土地已經是你的了'; if (i.st === 'work') return '這塊土地正在施工'; if (i.why) return i.why; if (seen !== i.price) return '價格已經更新，請再確認一次';
    if (!E.post(S, 'lot-' + id, 'land', -i.price, id)) return '咖啡幣不夠'; S.day.s.other += i.price; S.land = S.land || get(S); S.land.work = { id: id, t: 0, sec: i.sec, paid: i.price }; C.sim.kit.ev('land', { id: id }); return '';
  }
  /* ---------- 樓層 ---------- */
  function upper(S, f) { // 第 f 層（1＝二樓）的狀態。st：full 已經最大、work 施工中、can（可以蓋或加大，還差條件時看 why）；to＝做完之後的大小
    var D = V.list[f - 1], now = floors(S)[f - 1], w = get(S).work, i, z, o; if (!D) return null; i = now ? D.sizes.findIndex(function (q) { return q[0] === now[0] && q[1] === now[1]; }) + 1 : 0; z = D.sizes[i];
    o = { f: f, id: 'F' + f, name: D.name, now: now || null, st: 'can', why: '', bad: [], lv: D.lv, rev: D.rev, fame: D.fame }; if (w && w.id === o.id) { o.st = 'work'; o.left = Math.max(0, w.sec - w.t); o.sec = w.sec; o.to = z; return o; } if (!z) { o.st = 'full'; return o; }
    o.to = [z[0], z[1]]; o.price = z[2]; o.sec = z[3]; o.add = z[0] * z[1] - (now ? now[0] * now[1] : 0); if (S.lv < D.lv) o.bad.push('lv'); if (rev(S) < D.rev) o.bad.push('rev'); if (fame(S) < D.fame) o.bad.push('fame'); if (ground(S) < z[0] * z[1]) o.bad.push('area'); if (S.coin < o.price) o.bad.push('coin');
    o.why = f > 1 && !floors(S)[f - 2] ? '要先蓋好' + V.list[f - 2].name : w ? '另一處正在施工' : { lv: '需要店鋪 ' + D.lv + ' 級', rev: '累積營業額還不夠', fame: '店鋪聲望還不夠', area: '一樓要有 ' + z[0] * z[1] + ' 格以上', coin: '還差 ' + (o.price - S.coin) + ' 咖啡幣' }[o.bad[0]] || (now ? '' : S.guests.length ? '客人離開後才能蓋樓梯' : stairAt(S, f) ? '' : (f > 1 ? V.list[f - 2].name : '一樓') + '要先空出 2×1 格放樓梯，而且不能擋路'); return o;
  }
  function stairAt(S, f) { // 樓梯放在下面那一層哪裡：靠牆、離門口遠、不擋路。已經有了就用原本的
    var had = C.grid.role(S, 'stair').filter(function (q) { return C.fu[q.k].st === 1 && C.grid.floor(q.x) === f - 1; })[0]; if (had) return had; return C.grid.memo(S, 'stair' + f, function () {
      var b = frame(S, f - 1), e = C.grid.entry(S), m = C.grid.dist(S, e[0], e[1]), L = [], x, y, d, i; for (y = 0; y < b[3]; y++) for (x = b[0]; x < b[0] + b[2]; x++) for (d = 0; d < 2; d++) { var it = { id: 'new', k: 'stair-up', x: x, y: y, d: d }, p = [x + (d ? 0 : 2), y + (d ? 2 : 0)], w = d ? C.grid.wall(S, x, y, 0) || C.grid.wall(S, x, y, 1) && C.grid.wall(S, x, y + 1, 1) : C.grid.wall(S, x, y, 1) || C.grid.wall(S, x, y, 0) && C.grid.wall(S, x + 1, y, 0); if (C.grid.free(S, p[0], p[1]) && m[p[1] * S.W + p[0]] > 1 && !C.grid.canPlace(S, it)) L.push([w ? 0 : 1, -m[p[1] * S.W + p[0]], it]); }
      L.sort(function (p, q) { return p[0] - q[0] || p[1] - q[1] || p[2].y - q[2].y || p[2].x - q[2].x || p[2].d - q[2].d; }); for (i = 0; i < L.length && i < 80; i++) if (!C.grid.blocks(S, L[i][2])) return L[i][2]; return null; });
  }
  function raise(S, f, seen) { // 蓋樓上，或把樓上加大
    var i = upper(S, f), t; if (!i) return '沒有這一層'; if (i.st === 'work') return '這一層正在施工'; if (i.st === 'full') return '這一層已經是最大的'; if (i.why) return i.why; if (seen !== i.price) return '價格已經更新，請再確認一次'; t = i.now ? null : stairAt(S, f);
    if (!E.post(S, 'floor-' + f + '-' + i.to[0], 'land', -i.price, i.id)) return '咖啡幣不夠'; S.day.s.other += i.price; S.land = S.land || get(S); S.land.work = { id: i.id, t: 0, sec: i.sec, paid: i.price };
    if (t && t.id === 'new') { S.items.push({ id: 'f' + (++S.seq), k: 'stair-up', x: t.x, y: t.y, d: t.d }); S.lay++; C.sim.settle(S); } C.sim.kit.ev('land', { id: i.id }); return '';
  }
  function top(S, id) { // 樓上完工：開放格子，第一次蓋好時放一座往下的樓梯。樓上只往前方加大，所以座標不用移動
    var L = S.land, f = isF(id), D = V.list[f - 1], now = floors(S)[f - 1], i = now ? D.sizes.findIndex(function (q) { return q[0] === now[0] && q[1] === now[1]; }) + 1 : 0, z = D.sizes[i]; L.fl = L.fl || []; L.fl[f - 1] = [z[0], z[1]]; L.work = null; resize(S); if (!now) S.items.push({ id: 'f' + (++S.seq), k: 'stair-down', x: f * V.gap, y: 1, d: 0 }); S.lay++; C.sim.kit.ev('built', { id: id, dx: 0, dy: 0, n: 0, fl: f });
  }
  function step(S, dt) { var w = S.land && S.land.work; if (w && (w.t += dt) >= w.sec) finish(S); }
  function pass(S, sec) { var w = S.land && S.land.work; if (!w || !(sec > 0)) return false; w.t += Math.floor(sec); if (w.t >= w.sec) { finish(S); return true; } return false; } // 離開遊戲的時間也算；秒數由雲端給
  function finish(S) { // 開放格子。往後方擴建時，店裡所有座標一起往前移，家具和人的相對位置不變
    if (isF(S.land.work.id)) return top(S, S.land.work.id); var L = S.land, id = L.work.id, r = rect(S, id), dx = Math.max(0, -r[0]), dy = Math.max(0, -r[1]), low = function (x) { return C.grid.floor(x) === 0; }, mv = function (a) { if (low(a.x)) { a.x += dx; a.y += dy; } if (typeof a.tx === 'number' && low(a.tx)) { a.tx += dx; a.ty += dy; } if (a.p) a.p = a.p.map(function (q) { return low(q[0]) ? [q[0] + dx, q[1] + dy] : q; }); }; // 樓上的東西不用移
    L.ox += dx; L.oy += dy; S.door += dy; L.own.push(id); L.work = null; resize(S); S.lay++;
    if (dx || dy) { S.items.forEach(mv); S.guests.forEach(mv); S.workers.forEach(mv); S.workers.forEach(function (w) { if (w.at && low(w.at[0])) w.at = [w.at[0] + dx, w.at[1] + dy]; }); S.spots.forEach(mv); (S.zones || []).forEach(function (z) { if (low(z[1])) { z[1] += dx; z[2] += dy; } }); (S.areas || []).forEach(function (a) { a.r.forEach(function (z) { if (low(z[0])) { z[0] += dx; z[1] += dy; } }); }); } S.guests.forEach(function (g) { if (g.out && C.grid.inside(S, Math.round(g.x), Math.round(g.y))) { g.out = 0; g.p = []; g.tx = null; var e = C.grid.entry(S); C.sim.go(S, g, e[0], e[1]); } }); // 正要踏出舊大門的客人，改走到新的大門
    S.items.slice().forEach(function (it) { // 隔間牆拆掉了：牆飾移到同一排的新外牆，掛不下就收進背包
      if (!C.fu[it.k].wall || C.grid.wall(S, it.x, it.y, it.d)) return; var v = it.d ? [-1, 0] : [0, -1], x = it.x, y = it.y; while (C.grid.inside(S, x + v[0], y + v[1])) { x += v[0]; y += v[1]; }
      if (!C.grid.canPlace(S, { id: it.id, k: it.k, x: x, y: y, d: it.d }, it.id)) { it.x = x; it.y = y; } else { S.items.splice(S.items.indexOf(it), 1); S.bag.fu[it.k] = (S.bag.fu[it.k] || 0) + 1; } });
    S.lay++; C.sim.kit.ev('built', { id: id, dx: dx, dy: dy, n: N });
  }
  /* ---------- 發展階段與部門 ---------- */
  function stage(S) { var o = F.stages[0]; F.stages.forEach(function (s) { if (S.lv >= s.lv) o = s; }); return o; }
  function depts(S) { return F.stages.map(function (s) { var has = s.key === 'plaza' ? floors(S).length > 0 : !s.fu.length ? s.key === 'cafe' : S.items.some(function (i) { return s.fu.indexOf(i.k) >= 0; }); return { key: s.key, lv: s.lv, name: s.dept, tip: s.tip, open: S.lv >= s.lv || has, run: has }; }); } // run：已經擺出這個部門的設備，正在營業
  function valid(S) { var L = S.land, n = function (v) { return typeof v === 'number' && v >= 0 && v <= 200 && Math.floor(v) === v; }; if (!L) return true; return Array.isArray(L.home) && L.home.length === 2 && L.home.every(n) && n(L.ox) && n(L.oy) && Array.isArray(L.own) && L.own.every(parse) && (!L.fl || Array.isArray(L.fl) && L.fl.length <= V.list.length && L.fl.every(function (z) { return Array.isArray(z) && z.length === 2 && z[0] > 0 && z[1] > 0 && z.every(n) && z[0] < V.gap; })) && (!L.work || (!!parse(L.work.id) || isF(L.work.id) > 0) && L.work.t >= 0 && L.work.sec > 0); }
  C.land = { box: box, floors: floors, frame: frame, ground: ground, upper: upper, raise: raise, isFloor: isF, get: get, parse: parse, rect: rect, mask: mask, area: area, size: size, rev: rev, earn: earn, fame: fame, rated: rated, tier: tier, max: max, info: info, plan: plan, near: near, at: at, buy: buy, step: step, pass: pass, stage: stage, depts: depts, valid: valid, name: name };
})(typeof window !== 'undefined' ? window : globalThis);
/* 員工：應徵、僱用、上班休假、薪水、體力心情、升級。S.workers[0] 是玩家自己（沒有 k）；其餘是員工。
 * 員工欄位：k 職業、lv 等級、exp 做過的工作、n 總工作數、ab 能力、sp 腳程、en 體力、mood 心情、wage 日薪、duty 上班中、off 關掉的工作、sec 今天上班幾秒、owe 欠薪、rest 休息中、gift 哪一天領過獎金、lk＝1 規則 13 的新員工（圖是 an-職業b；沒有這一欄就是原本的員工）。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, P = F.staff, E = C.econ;
  function rnd(S) { var a = S.rng = (S.rng + 0x6D2B79F5) >>> 0, t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function list(S) { return S.workers.filter(function (w) { return w.k; }); }
  function get(S, id) { return list(S).filter(function (w) { return w.id === id; })[0]; }
  function max(S) { var n = 0; P.max.forEach(function (m) { if (S.lv >= m[0]) n = m[1]; }); return n; }
  function need(lv) { return lv >= P.maxLv ? 0 : Math.floor(P.expBase * Math.pow(lv, P.expPow)); }
  function pay(k, lv, ab) { return Math.round(C.job[k].wage * (1 + (lv - 1) * P.lvWage + (ab - 3) * P.abWage)); }
  /* 應徵者：每種職業兩位（原本的和新員工），有幾種職業更多（C.looks），每個營業日換一批 */
  function roll(S, k, lk) { var ab = P.ability[0] + Math.floor(rnd(S) * (P.ability[1] - P.ability[0] + 1)), used = S.workers.concat(S.hire || []).map(function (w) { return w && w.name; }), c, L = (lk > 1 ? C.staffName3 : lk ? C.staffName2 : C.staffName).filter(function (n) { return used.indexOf(n) < 0; }); c = { k: k, name: L[Math.floor(rnd(S) * L.length)] || (lk ? '新' : '') + C.job[k].name, ab: ab, sp: Math.round((P.speed[0] + rnd(S) * (P.speed[1] - P.speed[0])) * 100) / 100, wage: pay(k, 1, ab), fee: C.job[k].fee }; if (lk) c.lk = lk; return c; }
  function market(S) { S.hire = []; Object.keys(C.job).forEach(function (k) { S.hire.push(roll(S, k)); }); join(S); }
  function refresh(S) { if (!E.post(S, E.tx(S, 'ad'), 'staff', -P.refresh, '')) return '咖啡幣不夠'; S.day.s.other += P.refresh; market(S); return ''; }
  /* 新員工（規則 13）：每種職業多一位應徵者，lk＝1。舊存檔讀進來時補上，網頁和雲端算出來的人一樣 */
  function join(S) { if (F.crew && S.hire.length && !S.hire.some(function (c) { return c.lk; })) Object.keys(C.job).forEach(function (k) { S.hire.push(roll(S, k, 1)); }); if (F.crew && F.crew2 && S.hire.length && !S.hire.some(function (c) { return c.lk > 1; })) Object.keys(C.looks).forEach(function (k) { for (var n = 2; n <= C.looks[k]; n++) S.hire.push(roll(S, k, n)); }); return S; } // 規則 41 再補上 lk 2 以上的
  function look(w) { return w.k + ['', 'b', 'c', 'd', 'e'][w.lk || 0]; }
  function hire(S, k, name) { // name：玩家在畫面上看到的那一位，避免換人後誤按
    var c = S.hire.filter(function (x) { return x.k === k && x.name === name; })[0], e; if (!c) return '這位應徵者已經離開了'; if (S.lv < C.job[k].lv) return C.job[k].lv + ' 級才能僱用' + C.job[k].name; if (list(S).length >= max(S)) return '員工已經滿了，升級後可以僱用更多';
    if (!E.post(S, E.tx(S, 'hire'), 'staff', -c.fee, k)) return '咖啡幣不夠'; S.day.s.other += c.fee; e = C.grid.entry(S);
    S.workers.push({ id: 'w' + (++S.seq), k: k, name: c.name, lv: 1, exp: 0, n: 0, ab: c.ab, sp: c.sp, wage: c.wage, en: 100, mood: P.mood.start, duty: 1, off: {}, sec: 0, owe: 0, rest: 0, gift: -1, think: 0, x: e[0], y: e[1], d: 0, p: [], st: 'idle', t: 0, job: '', carry: '' }); if (c.lk) S.workers[S.workers.length - 1].lk = c.lk;
    S.hire[S.hire.indexOf(c)] = roll(S, k, c.lk); S.tot.hire = (S.tot.hire || 0) + 1; return '';
  }
  function due(w) { return Math.round(w.wage * Math.min(1, w.sec / F.daySec)); } // 今天到目前為止的薪水
  function plan(S) { return list(S).reduce(function (s, w) { return s + w.owe + (w.duty ? w.wage : due(w)); }, 0); } // 今天打烊時大約要付多少
  function owed(S) { return list(S).reduce(function (s, w) { return s + w.owe; }, 0); }
  function fire(S, id) { // 先付清欠薪和今天的薪水才能離職
    var w = get(S, id); if (!w) return '找不到這位員工'; if (w.job) return '等手上的工作做完再說'; var d = due(w), a = d + w.owe; if (a && !E.post(S, E.tx(S, 'bye'), 'wage', -a, w.k)) return '要先付清薪水 ' + a + ' 咖啡幣'; S.day.s.wage += d; S.workers.splice(S.workers.indexOf(w), 1); C.hy.unown(S, id); C.pass.purge(S); C.rset.purge(S); return '';
  }
  function duty(S, id, on) { var w = get(S, id); if (!w) return '找不到這位員工'; if (on && w.owe) return '要先補發欠薪'; w.duty = on ? 1 : 0; if (on && !w.job) { var e = C.grid.entry(S); w.x = e[0]; w.y = e[1]; w.p = []; w.tx = null; w.rest = 0; } return ''; }
  function task(S, id, t) { var w = get(S, id), L = w && C.job[w.k].can; if (!w || L.indexOf(t) < 0) return '這個職業不會做'; if (w.off[t]) delete w.off[t]; else { if (L.filter(function (x) { return !w.off[x]; }).length < 2) return '至少要留一項工作'; w.off[t] = 1; } return ''; }
  function bonus(S, id) { var w = get(S, id); if (!w) return '找不到這位員工'; if (w.gift === S.day.no) return '今天已經發過獎金了'; var v = Math.round(w.wage * P.bonus); if (!E.post(S, 'bonus-' + S.day.no + '-' + w.id, 'wage', -v, w.k)) return '咖啡幣不夠'; S.day.s.wage += v; w.gift = S.day.no; w.mood = clamp(w.mood + P.mood.bonus, 0, 100); return ''; }
  function settle(S, id) { var w = get(S, id); if (!w || !w.owe) return '沒有欠薪'; var v = w.owe; if (!E.post(S, E.tx(S, 'owe'), 'wage', -v, w.k)) return '咖啡幣不夠'; w.owe = 0; w.mood = clamp(w.mood - P.mood.owe / 2, 0, 100); return ''; }
  /* 打烊發薪：付不出來就記欠薪，下一個營業日罷工到補發為止 */
  function payday(S) {
    var boss = has(S, 'manager'), short = 0; list(S).forEach(function (w) { var v = due(w); w.sec = 0; w.rest = 0; w.en = 100; if (!v) return; S.day.s.wage += v; if (E.post(S, 'wage-' + S.day.no + '-' + w.id, 'wage', -v, w.k)) w.mood = clamp(w.mood + P.mood.paid + (boss ? P.mood.boss : 0), 0, 100); else { w.owe += v; w.mood = clamp(w.mood + P.mood.owe, 0, 100); short += v; } }); return short;
  }
  function strike(w) { return !!(w.k && w.owe > 0); }
  function on(w) { return !w.k || !!w.duty && !strike(w); }
  function has(S, k) { return S.workers.some(function (w) { return w.k === k && on(w); }); }
  function moodFx(w) { return P.mood.slow + (P.mood.fast - P.mood.slow) * w.mood / 100; }
  function workFx(S, w) { return w.k ? (1 + (w.ab - 1) * P.abWork + (w.lv - 1) * P.lvWork) * moodFx(w) * (has(S, 'manager') ? P.boss : 1) : 1; } // 工作快幾倍
  function walkFx(S, w) { return w.k ? w.sp * moodFx(w) * (has(S, 'manager') ? P.boss : 1) : 1; }
  function did(S, w) { // 做完一件工作
    if (!w.k) return 0; w.n++; w.exp++; w.en = Math.max(0, w.en - P.drain); S.tot.help = (S.tot.help || 0) + 1; if (need(w.lv) && w.exp >= need(w.lv)) { w.exp -= need(w.lv); w.lv++; w.wage = pay(w.k, w.lv, w.ab); return w.lv; } return 0;
  }
  C.staff = { look: look, join: join, list: list, get: get, max: max, need: need, pay: pay, market: market, refresh: refresh, hire: hire, due: due, plan: plan, owed: owed, fire: fire, duty: duty, task: task, bonus: bonus, settle: settle, payday: payday, strike: strike, on: on, has: has, workFx: workFx, walkFx: walkFx, did: did };
})(typeof window !== 'undefined' ? window : globalThis);
/* 工作區域（規則 16）：店主畫出區域，指定員工在哪裡接工作。只限制「接哪些工作」，不限制走路。沒有設定的員工＝全店工作，和以前一樣。
 * S.areas＝[{ id, n 名稱, c 顏色, r [[x, y, 寬, 長]…], p 重要程度（0 低、2 高；沒有＝普通）, t 這區不做的工作, z 從哪種分區地板帶入 }…]
 * 員工選填欄位：z1 主要區域、z2 備用區域、fx 固定設施、help＝0 不跨區支援、ord 工作順序。S.seen＝清潔、補貨這類工作從什麼時候開始等。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, E = C.econ, R = C.grid, W = C.staff, BAD = '不正確的動作';
  function has(o, k) { return !!o && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); }
  function int(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
  function get(S, id) { return id && (S.areas || []).filter(function (a) { return a.id === id; })[0]; }
  function item(S, id) { return R.get(S).id[id]; }
  function inn(a, x, y) { return a.r.some(function (z) { return x >= z[0] && y >= z[1] && x < z[0] + z[2] && y < z[1] + z[3]; }); }
  function over(a, it) { return it.k ? R.cells(it).some(function (c) { return inn(a, c[0], c[1]); }) : inn(a, it.x, it.y); } // 家具有一格在區域裡就算；髒污只有座標
  function fixed(S, w) { return (w.fx || []).filter(function (id) { return item(S, id); }); } // 收走的家具不算
  function custom(S, w) { return !!(F.area && w.k && (get(S, w.z1) || get(S, w.z2) || w.ord || w.fx && fixed(S, w).length)); }
  /* 這件工作對這位員工來說：0 自己的區域或固定設施、1 備用區域、2 別的區域、3 這一區規定不做 */
  function tier(S, w, t, it) { var a = get(S, w.z1), b = get(S, w.z2), f = fixed(S, w), no = 0; if (!a && !b && !f.length || it.id && (f.indexOf(it.id) >= 0 || t === 'fill' && C.rset.mine(S, w, it.id))) return 0; if (a && over(a, it)) { if (!has(a.t, t)) return 0; no = 1; } if (b && over(b, it)) { if (!has(b.t, t)) return 1; no = 1; } return no ? 3 : 2; }
  function may(w, v, wait) { return v < 2 || v === 2 && w.help !== 0 && wait >= F.area.help; }
  function eqs(S, w, role, L, wait) { if (!w.k || !custom(S, w)) return L; var b = 9, T = L.map(function (q) { var v = tier(S, w, role, q); if (!may(w, v, wait)) v = 9; b = Math.min(b, v); return v; }); return b > 8 ? [] : L.filter(function (q, i) { return T[i] === b; }); } // 有自己區域的設備就不用別區的
  function order(w) { var c = C.job[w.k].can, o = (w.ord || []).filter(function (t) { return c.indexOf(t) >= 0; }); return o.concat(c.filter(function (t) { return o.indexOf(t) < 0; })); }
  function pri(S, it) { var v = 1; (S.areas || []).forEach(function (a) { if (a.p !== undefined && over(a, it)) v = a.p === 2 ? 2 : v === 2 ? 2 : 0; }); return v; }
  /* 工作在哪裡：送餐、清桌看桌子，製作看設備，收銀看收銀台，補貨看貨架 */
  function place(S, w, k, ref) {
    var o, g, c; if (k === 'serve') { o = S.orders[ref]; g = S.guests.filter(function (x) { return x.id === (o ? o.g : ref); })[0]; c = g && item(S, g.seat); return c && (R.tableOf(S, c) || c); }
    if (k === 'pay') { g = S.guests.filter(function (x) { return x.id === ref; })[0]; return g && item(S, g.ready || S.regOf[g.id]); } if (k === 'batch' || k === 'slice') return item(S, ref.split('/')[0]); if (k === 'sweep') return S.spots.filter(function (s) { return s.id === ref; }).map(function (s) { return { x: s.x, y: s.y }; })[0];
    if (k === 'fill' && C.shop.canHaul(S, ref)) return C.shop.dock(S); if (k === 'tray') { g = S.shop.bake.filter(function (b) { return b.id === ref; })[0]; c = g && C.shop.rackOf(S, w, g.dish); return c ? item(S, c[0]) : g && item(S, g.eq); } return item(S, ref.replace(/-[sa]$/, ''));
  }
  function wait(S, k, ref) { // 等了幾秒。訂單和客人本來就有記；髒桌、髒污、補貨第一次被看到時開始算
    var o = S.orders[ref], g, q, s, n; if (k === 'cook' && o) return S.now - o.t; if (k === 'serve' && o) return S.now - (o.r || S.now); if (k === 'pay' || k === 'serve') { g = S.guests.filter(function (x) { return x.id === ref; })[0]; return g ? g.t : 0; }
    q = k + ':' + ref; S.seen = S.seen || {}; s = S.seen[q]; n = Math.round(S.now * 10) / 10; if (!s || n - s[1] > 15) S.seen[q] = [n, n]; else s[1] = n; return n - S.seen[q][0];
  }
  function did(S, id) { if (!S.seen || !id) return; var j = S.jobs.filter(function (x) { return x.id === id; })[0]; if (j) delete S.seen[j.key]; if (!Object.keys(S.seen).length) delete S.seen; }
  /* 找工作：先看自己的區域，再看備用區域，最後才是別區；同一層照工作順序，每等 10 秒往前一格 */
  function scan(S, w, can, each, off, take) {
    var L = [], A = F.area, x = Math.round(w.x), y = Math.round(w.y), i, K; order(w).forEach(function (t, n) {
      if (w.off[t]) return; each(t, function (k, ref, p) { if (off(k + ':' + ref)) return; var s = wait(S, k, ref), it, v; if (k === 'cook') { it = C.pass.at(S, ref) || C.area.eqs(S, w, t, freeOf(S, t), s)[0]; if (!it) return; } else it = place(S, w, k, ref); if (!it) return; v = tier(S, w, t, it); if (k === 'serve' && S.orders[ref] && S.orders[ref].wt === w.id) v = 0; if (!may(w, v, s)) return; L.push([v, n - Math.floor(s / A.age) + 1 - pri(S, it) - (k === 'serve' && S.orders[ref] && S.orders[ref].pri ? 20 : 0) - (k === 'cook' || k === 'serve' ? C.vip.rush(S, S.guests.filter(function (q) { return q.id === (S.orders[ref] ? S.orders[ref].g : ref); })[0], S.orders[ref] ? S.now - S.orders[ref].t : 0) * 4 : 0), p, Math.abs(it.x - x) + Math.abs(it.y - y), L.length, k, ref]); });
    });
    L.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3] || a[4] - b[4]; }); for (i = 0; i < L.length && i < 8; i++) if (take(L[i][5], L[i][6])) break;
    if (S.seen && (K = Object.keys(S.seen)).length > 60) K.forEach(function (q) { if (S.now - S.seen[q][1] > 15) delete S.seen[q]; });
  }
  function freeOf(S, r) { return R.role(S, r).filter(function (q) { return !S.eq[q.id] && !S.jobs.some(function (x) { return x.by && x.eq === q.id; }); }); }
  /* 沒事做的時候站在自己的區域或固定設施旁邊；找不到位置就照原本的 */
  var HOME = { chef: ['stove', 'oven'], barista: ['bar'], cashier: ['register'] };
  function home(S, w, avoid) {
    var a = get(S, w.z1), f = fixed(S, w), L; if (!F.area || !a && !f.length) return null; L = W.list(S).filter(function (q) { return W.on(q) && q.z1 === w.z1 && (q.fx || []).join() === (w.fx || []).join(); }); var i = L.indexOf(w); return R.memo(S, 'az' + w.k + i + '/' + (a ? JSON.stringify(a.r) : '') + '/' + f.join(), function () {
      var o = [], c = [], e = R.entry(S), m = R.dist(S, e[0], e[1]), av = avoid(S), q, x, y, put = function (it) { o = o.concat(C.fu[it.k].role === 'register' ? R.staffSpots(S, it).slice(0, 1) : R.spots(S, it)); }, near = f.map(function (id) { return item(S, id); });
      near.forEach(put); if (a && HOME[w.k]) HOME[w.k].forEach(function (r) { R.role(S, r).forEach(function (it) { if (over(a, it)) put(it); }); }); o = o.filter(function (p) { return m[p[1] * S.W + p[0]] >= 0; }); if ((HOME[w.k] || f.length) && i < o.length) return o[i];
      for (q = 0; q < m.length; q++) { x = q % S.W; y = Math.floor(q / S.W); if (m[q] > 1 && !av[q] && (!a || inn(a, x, y)) && !R.role(S, 'chair').some(function (s) { return Math.abs(s.x - x) + Math.abs(s.y - y) < 2; })) c.push([a ? 0 : Math.min.apply(null, near.map(function (it) { return Math.abs(it.x - x) + Math.abs(it.y - y); })), m[q], q]); }
      c.sort(function (p, n) { return p[0] - n[0] || p[1] - n[1] || p[2] - n[2]; }); if (!c.length) return null; q = c[Math.min(c.length - 1, i * 3)][2]; return [q % S.W, Math.floor(q / S.W)];
    });
  }
  /* ---------- 編輯區域 ---------- */
  function rect(S, z) { return Array.isArray(z) && z.length === 4 && E.rectOk(S, [''].concat(z)); }
  function name(t) { return typeof t === 'string' ? t.replace(/[<>&"'\s]+/g, ' ').trim().slice(0, F.area.name) : ''; }
  function fresh(S) { var n = 1, L = S.areas || []; while (L.some(function (a) { return a.n === '區域 ' + n; })) n++; return '區域 ' + n; }
  function color(S) { var u = F.area.color.map(function () { return 0; }), b = 0; (S.areas || []).forEach(function (a) { u[a.c]++; }); u.forEach(function (n, i) { if (n < u[b]) b = i; }); return b; } // 用得最少的顏色
  function edit(S, op, id, v, x) {
    var A = F.area, a, L, n; if (!A) return '雲端還沒更新，暫時不能使用'; L = S.areas || []; if (op === 'new') { if (L.length >= A.max) return '最多 ' + A.max + ' 個區域'; if (!rect(S, id)) return '這個範圍不能使用'; S.areas = L.concat([{ id: 'a' + (++S.seq), n: fresh(S), c: color(S), r: [id.slice()] }]); return ''; }
    if (op === 'zones') return zones(S); a = get(S, id); if (!a) return '找不到這個區域';
    if (op === 'add') { if (!rect(S, v)) return '這個範圍不能使用'; n = a.r.filter(function (z) { return !(z[0] >= v[0] && z[1] >= v[1] && z[0] + z[2] <= v[0] + v[2] && z[1] + z[3] <= v[1] + v[3]); }); if (n.length >= A.rect) return '一個區域最多 ' + A.rect + ' 塊'; a.r = n.concat([v.slice()]); return ''; }
    if (op === 'cut') { if (!int(v) || !a.r[v]) return BAD; if (a.r.length < 2) return del(S, a); a.r.splice(v, 1); return ''; }
    if (op === 'name') { v = name(v); if (!v) return '請輸入區域名稱'; a.n = v; return ''; } if (op === 'color') { if (!int(v) || !A.color[v]) return BAD; a.c = v; return ''; } if (op === 'pri') { if (v !== 0 && v !== 1 && v !== 2) return BAD; if (v === 1) delete a.p; else a.p = v; return ''; }
    if (op === 'bus') { if (!F.bus) return '雲端還沒更新，暫時不能使用'; if (v !== 0 && v !== 1 && v !== 2) return BAD; if (v) a.sv = v; else delete a.sv; return ''; } if (op === 'wait' || op === 'wcap' || op === 'wdine') return C.line.edit(S, a, op, v); if (op === 'vlv' || op === 'vfee' || op === 'vopen') return C.vip.edit(S, a, op, v); if (op === 'biz') return C.biz.area(a, v); if (op === 'task') { if (!has(C.task, v)) return BAD; a.t = a.t || {}; if (a.t[v]) delete a.t[v]; else a.t[v] = 1; if (!Object.keys(a.t).length) delete a.t; return ''; } if (op === 'del') return del(S, a);
    if (op === 'copy') { if (L.length >= A.max) return '最多 ' + A.max + ' 個區域'; var x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, b = JSON.parse(JSON.stringify(a)), d; a.r.forEach(function (z) { x0 = Math.min(x0, z[0]); y0 = Math.min(y0, z[1]); x1 = Math.max(x1, z[0] + z[2]); y1 = Math.max(y1, z[1] + z[3]); }); d = [[x1 - x0, 0], [0, y1 - y0], [x0 - x1, 0], [0, y0 - y1], [1, 0], [0, 1], [-1, 0], [0, -1], [0, 0]].map(function (m) { return a.r.map(function (z) { return [z[0] + m[0], z[1] + m[1], z[2], z[3]]; }); }).filter(function (r) { return r.every(function (z) { return rect(S, z); }); })[0]; if (!d) return '找不到地方可以複製'; b.id = 'a' + (++S.seq); b.r = d; b.n = (a.n.slice(0, A.name - 1)) + '2'; b.c = color(S); delete b.z; S.areas = L.concat([b]); return ''; }
    return BAD;
  }
  function del(S, a) { S.areas = S.areas.filter(function (q) { return q !== a; }); if (!S.areas.length) delete S.areas; W.list(S).forEach(function (w) { if (w.z1 === a.id) delete w.z1; if (w.z2 === a.id) delete w.z2; }); return ''; }
  var NAME = { kitchen: '廚房', depot: '倉庫', dine: '內用區', shop: '購物區', flower: '花店' };
  function zones(S) { // 從分區地板帶入；帶過的會更新範圍，不會重複
    var by = {}, n = 0, full = 0; (S.zones || []).forEach(function (z) { (by[z[0]] = by[z[0]] || []).push(z.slice(1)); }); if (!Object.keys(by).length) return '店裡還沒有鋪分區地板';
    Object.keys(by).forEach(function (k) { var L = S.areas || [], a = L.filter(function (q) { return q.z === k; })[0], r = by[k].slice(0, F.area.rect); if (a) { a.r = r; n++; } else if (L.length >= F.area.max) full = 1; else { S.areas = L.concat([{ id: 'a' + (++S.seq), n: NAME[k] || '區域', c: color(S), r: r, z: k }]); n++; } }); return n ? '' : full ? '最多 ' + F.area.max + ' 個區域' : BAD;
  }
  /* ---------- 設定員工 ---------- */
  function roleOk(w, it) { var f = C.fu[it.k], c = C.job[w.k].can, h = function (t) { return c.indexOf(t) >= 0; }; return f.shelf ? h('fill') || h('tray') : f.role === 'table' ? h('serve') || h('clean') : f.role === 'register' ? h('pay') : f.role === 'wc' || f.role === 'basin' || f.role === 'bin' ? !!F.wc.hy && h('clean') : (f.role === 'oven' || f.role === 'bar' || f.role === 'stove') && h(f.role); }
  function crew(S, id, k, v) {
    var w = W.get(S, id), L, i, it; if (k === 'at') return C.stand.set(S, w, v); if (!F.area) return '雲端還沒更新，暫時不能使用'; if (!w) return '找不到這位員工';
    if (k === 'z1' || k === 'z2') { if (v === '') { delete w[k]; if (k === 'z1' && w.z2) { w.z1 = w.z2; delete w.z2; } return ''; } if (!get(S, v)) return '找不到這個區域'; if (k === 'z2' && !w.z1) return '先選主要區域'; if (k === 'z2' && w.z1 === v) return '和主要區域一樣'; if (k === 'z1' && w.z2 === v) delete w.z2; w[k] = v; return ''; }
    if (k === 'help') { if (v === 0) w.help = 0; else delete w.help; return ''; }
    if (k === 'fx') { it = typeof v === 'string' && item(S, v); L = fixed(S, w); i = L.indexOf(v); if (i >= 0) L.splice(i, 1); else { if (!it) return '找不到這件家具'; if (!roleOk(w, it)) return C.job[w.k].name + '用不到這件家具'; if (L.length >= F.area.fx) return '最多指定 ' + F.area.fx + ' 件'; L.push(v); } if (L.length) w.fx = L; else delete w.fx; return ''; }
    if (k === 'ord') { L = order(w); i = L.indexOf(v); if (i < 1) return i ? BAD : ''; L.splice(i, 1); L.splice(i - 1, 0, v); if (L.join() === C.job[w.k].can.join()) delete w.ord; else w.ord = L; return ''; }
    if (k === 'reset') { ['z1', 'z2', 'fx', 'ord', 'help'].forEach(function (q) { delete w[q]; }); return ''; } return BAD;
  }
  /* 設定之後沒有人負責的工作：[[區域名稱, 工作, 1＝只有跨區支援的人會去]…]。只提醒「店裡有人會做，但是沒有人可以去」的情況 */
  function gaps(S) {
    var L = W.list(S).filter(function (w) { return w.duty; }), o = [], seen = {}; if (!F.area || !L.some(function (w) { return custom(S, w); })) return o;
    S.items.forEach(function (it) { var f = C.fu[it.k], T = f.shelf ? ['fill'] : f.role === 'table' ? ['serve', 'clean'] : f.role === 'register' ? ['pay'] : F.wc.hy && (f.role === 'wc' || f.role === 'basin') ? ['clean'] : f.role === 'oven' || f.role === 'bar' || f.role === 'stove' ? [f.role] : []; T.forEach(function (t) { var can = L.filter(function (w) { return C.job[w.k].can.indexOf(t) >= 0 && !w.off[t]; }); if (!can.length || can.some(function (w) { return !custom(S, w) || tier(S, w, t, it) < 2; })) return; var far = can.some(function (w) { return may(w, tier(S, w, t, it), 1e9); }) ? 1 : 0; var a = (S.areas || []).filter(function (q) { return over(q, it); })[0], n = a ? a.n : '沒有畫區域的地方'; if (!seen[n + t]) { seen[n + t] = 1; o.push([n, C.task[t], far]); } }); }); return o;
  }
  /* 讀檔：看不懂的區域和設定不要，不影響其他資料 */
  function fit(S) {
    if (S.areas) { var ids = {}; S.areas = (Array.isArray(S.areas) ? S.areas : []).filter(function (a) { if (!a || typeof a.id !== 'string' || ids[a.id] || !Array.isArray(a.r)) return false; a.r = a.r.filter(function (z) { return rect(S, z); }).slice(0, 6); if (!a.r.length) return false; ids[a.id] = 1; a.n = name(a.n) || '區域'; if (!int(a.c) || a.c < 0 || a.c > 7) a.c = 0; if (a.p !== 0 && a.p !== 2) delete a.p; if (a.sv !== 1 && a.sv !== 2) delete a.sv; C.line.fit(a); C.vip.trim(a); if (a.t && typeof a.t !== 'object') delete a.t; return true; }).slice(0, 12); if (!S.areas.length) delete S.areas; }
    if (S.seen && typeof S.seen !== 'object') delete S.seen; W.list(S).forEach(function (w) { ['z1', 'z2'].forEach(function (k) { if (w[k] !== undefined && !get(S, w[k])) delete w[k]; }); ['fx', 'ord'].forEach(function (k) { if (w[k] !== undefined && !(Array.isArray(w[k]) && w[k].length && w[k].every(function (q) { return typeof q === 'string'; }))) delete w[k]; }); if (w.help !== undefined && w.help !== 0) delete w.help; });
  }
  C.area = { get: get, inn: inn, over: over, fixed: fixed, custom: custom, tier: tier, may: may, eqs: eqs, order: order, scan: scan, did: did, home: home, edit: function (S, op, id, v, x) { var b = C.line.sig(S), e = edit(S, op, id, v, x); if (C.line.sig(S) !== b) S.lay++; return e; }, crew: crew, gaps: gaps, fit: fit, roleOk: roleOk };
})(typeof window !== 'undefined' ? window : globalThis);
/* 員工沒事時站的位置（規則 37）。員工選填欄位 at＝[x, y]：店主幫這位員工選的位置；沒有就自動安排，而且全店一起算，大家不會擠在一起。
 * 只決定「沒事時站哪裡」，不影響接哪些工作。選好的位置如果被家具擋住，先用自動的位置，移開後會自己恢復。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, W = C.staff;
  var POST = { chef: ['stove', 'oven'], barista: ['bar'], cashier: ['register'] }, NEAR = { waiter: ['table'], stocker: ['ware', 'shelf'], cleaner: ['sink', 'wc', 'table'], manager: ['register'] };
  function int(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
  function pair(v) { return Array.isArray(v) && v.length === 2 && int(v[0]) && int(v[1]); }
  function lines(S) { return R.memo(S, 'stq', function () { var o = {}, q = F.queue ? R.lines(S) : {}, put = function (p) { o[p[1] * S.W + p[0]] = 1; }; Object.keys(q).forEach(function (k) { q[k].forEach(put); }); R.wcLine(S).forEach(put); return o; }); }
  function bad(S, x, y) { // 這一格不能站的原因；空字串＝可以
    var e = R.entry(S); if (!R.inside(S, x, y)) return '要選店裡面的地板'; if (x === e[0] && y === e[1]) return '這裡是門口，客人要進出'; if (!R.free(S, x, y)) return '這裡有家具，站不下'; if (R.dist(S, e[0], e[1])[y * S.W + x] < 0) return '這裡走不過去'; return lines(S)[y * S.W + x] ? '這裡是客人排隊的地方' : '';
  }
  function set(S, w, v) { // v＝[x, y] 或空字串（恢復自動）
    if (!F.stand) return '雲端還沒更新，暫時不能使用'; if (!w) return '找不到這位員工'; if (v === '') { delete w.at; return ''; } if (!pair(v)) return '不正確的動作'; var e = bad(S, v[0], v[1]), o; if (e) return e;
    o = W.list(S).filter(function (q) { return q !== w && q.at && q.at[0] === v[0] && q.at[1] === v[1]; })[0]; if (o) return '這裡已經是' + o.name + '的位置'; w.at = v.slice(); return '';
  }
  function ok(S, w) { return !!(w.at && !bad(S, w.at[0], w.at[1])); }
  function far(a, b, n) { var x = a[0] - b[0], y = a[1] - b[1]; return n < 2 ? !!(x || y) : Math.abs(x) + Math.abs(y) >= n && (Math.abs(x - y) >= 2 || Math.abs(x + y) >= 5); } // 第二個條件：畫面上一前一後也不能疊在一起
  /* 全部上班員工的位置 {員工編號: [x, y]}：店主選的 → 爐邊、吧台、櫃台 → 其他人在工作的地方附近散開 */
  function plan(S, avoid) {
    var L = W.list(S).filter(W.on); return R.memo(S, 'st' + L.map(function (w) { return w.id + w.k + (w.at || '') + '/' + (w.z1 && JSON.stringify((C.area.get(S, w.z1) || {}).r) || '') + '/' + (w.fx || ''); }).join(), function () {
      var o = {}, T = [], e = R.entry(S), E = R.dist(S, e[0], e[1]), av = avoid(S), base, rest = [], put = function (w, p) { o[w.id] = p; T.push(p); }, clear = function (p, n) { return T.every(function (t) { return far(p, t, n); }); };
      var role = function (r) { return r === 'shelf' ? S.items.filter(function (it) { return C.fu[it.k].shelf; }) : R.role(S, r); }, spot = function (it) { return it && (C.fu[it.k].role === 'register' ? R.staffSpots(S, it) : R.spots(S, it)).filter(function (p) { return E[p[1] * S.W + p[0]] >= 0; }); };
      L.forEach(function (w) { if (ok(S, w)) put(w, w.at.slice()); else rest.push(w); });
      rest = rest.filter(function (w) { var a = C.area.get(S, w.z1), f = C.area.fixed(S, w), p; if (a || f.length) { p = C.area.home(S, w, avoid); if (p && clear(p, POST[w.k] || f.length ? 1 : F.stand.gap)) { put(w, p); return false; } return true; } if (!POST[w.k]) return true; p = []; POST[w.k].forEach(function (r) { role(r).forEach(function (it) { var q = spot(it); p = p.concat(r === 'register' ? q.slice(0, 1) : q); }); }); p = p.filter(function (q) { return clear(q, 2); })[0] || p.filter(function (q) { return clear(q, 1); })[0]; if (p) put(w, p); return !p; });
      if (!rest.length) return o; var no = {}; role('shelf').forEach(function (it) { spot(it).forEach(function (p) { no[p[1] * S.W + p[0]] = 1; }); }); R.role(S, 'chair').forEach(function (s) { for (var i = 0; i < 5; i++) no[(s.y + [0, 1, -1, 0, 0][i]) * S.W + s.x + [0, 0, 0, 1, -1][i]] = 1; });
      base = []; for (var q = 0; q < E.length; q++) if (E[q] >= 2 && !av[q]) base.push(q); var easy = base.filter(function (q) { return !no[q]; });
      rest.forEach(function (w) {
        var a = C.area.get(S, w.z1), from = null, m, n, p; (NEAR[w.k] || []).concat(POST[w.k] || []).some(function (r) { var s = role(r).map(spot).filter(function (s) { return s.length; })[0]; from = s && s[0]; return !!from; }); from = from || e; m = R.dist(S, from[0], from[1]);
        var pick = function (B, n) { var b = null, bd = 1e9; B.forEach(function (q) { var d = m[q], p = [q % S.W, Math.floor(q / S.W)]; if (d >= F.stand.from && d < bd && (!a || C.area.inn(a, p[0], p[1])) && clear(p, n)) { b = p; bd = d; } }); return b; };
        for (n = F.stand.gap; n > 0 && !p; n--) p = pick(easy, n) || pick(base, n); if (!p && a) { a = null; p = pick(base, 1); } put(w, p || e);
      }); return o;
    });
  }
  function home(S, w, avoid) { return plan(S, avoid)[w.id] || null; }
  function fit(S) { S.workers.forEach(function (w) { if (w.at !== undefined && (!w.k || !pair(w.at))) delete w.at; }); } // 讀檔：看不懂的位置不要，改成自動
  C.stand = { set: set, bad: bad, ok: ok, home: home, fit: fit, pair: pair };
})(typeof window !== 'undefined' ? window : globalThis);
/* 餐具循環（規則 26）：每一件餐具同一時間只在一個地方，加起來永遠等於擁有的數量 S.dw.n。
 * S.dw＝{ n 擁有幾件、c 餐具櫃裡乾淨的、r 回收櫃裡髒的、t 每張桌上髒的 {桌子: {餐具: 件數}}、a 回收櫃從什麼時候開始有東西 }。
 * 其他位置：訂單 o.dw＝正在使用的那一件（製作、出餐櫃、托盤、客人桌上）；員工 w.dw＝手上端的 {餐具: 件數}，w.dc＝1 表示已經洗乾淨。
 * 三座設備都擺好、走得到才啟用；沒啟用時照原本的方式營業，收桌後餐具直接回到餐具櫃。比賽、參觀不啟用。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, E = C.econ, R = C.grid, W = C.staff, ROLE = ['sink', 'back', 'ware'];
  var KIND = { tea: 'honeytea ambertea rosetea nectar dr_earl dr_ginger dr_jasmine dr_osman dr_cham', cup: 'milktea cocoa latte macchiato nutlatte starlatte moonlatte mocha vienna roselatte auroralatte crowncoffee dr_matcha dr_marsh dr_white dr_pump dr_black dr_cappu', soup: 'creamsoup stew herbsoup pumpkin cornsoup brocsoup it_mines us_chow us_chiliB fr_onion fr_bouil fr_mush fr_vichy jp_misosoup jp_chawan', deep: 'curry risotto mushpasta gratin seafood basilrice salad it_bow it_penne it_mac it_gnoc it_saff it_pumpris it_pearis it_tomris us_cereal us_caesar us_pop us_chzfry fr_nicoise fr_goat fr_beef fr_fricas jp_kaisen jp_oyako jp_katsudon jp_gyudon jp_tendon jp_tonkotsu jp_miso jp_shoyu jp_ebiudon jp_kitsune jp_sukiyaki jp_oden', ice: 'yogurt parfait cloudpudding' }, OF = {};
  Object.keys(KIND).forEach(function (k) { KIND[k].split(' ').forEach(function (d) { OF[d] = k; }); });
  function of(d) { var c = C.md[d].cat; return OF[d] || (c === 'drink' ? 'glass' : c === 'meal' ? 'plate' : 'sweet'); } // 這道料理用哪一種餐具
  function keys() { return Object.keys(F.ware.list); }
  function sum(o) { var n = 0; if (o) Object.keys(o).forEach(function (k) { n += o[k]; }); return n; }
  function add(o, k, n) { o[k] = (o[k] || 0) + n; if (!o[k]) delete o[k]; }
  function spots(S, it) { var e = R.entry(S), m = R.dist(S, e[0], e[1]); return R.spots(S, it).filter(function (p) { return m[p[1] * S.W + p[0]] >= 0; }); }
  function fac(S, r) { return R.memo(S, 'dw' + r, function () { return R.role(S, r).filter(function (it) { return spots(S, it).length; }); }); } // 走得到的設備
  function on(S) { return !!F.ware && !S.race && !!S.dw && ROLE.every(function (r) { return fac(S, r).length > 0; }); }
  function lack(S) { return ROLE.filter(function (r) { return !fac(S, r).length; }); } // 還缺哪幾種設備
  function free(S, k) { var n = S.dw.c[k]; S.jobs.forEach(function (j) { if (j.by && (j.k === 'cook' || j.k === 'serve' && S.orders[j.o] && S.orders[j.o].sk) && S.orders[j.o] && of(S.orders[j.o].dish) === k) n--; }); return n; } // 乾淨的，扣掉已經有人要拿來製作的
  function miss(S, o) { return on(S) && free(S, of(o.dish)) < 1 ? of(o.dish) : ''; } // 這張訂單缺哪一種餐具
  function room(S) { var n = F.ware.back * fac(S, 'back').length - sum(S.dw.r); S.workers.forEach(function (w) { var j = w.dw && S.jobs.filter(function (x) { return x.id === w.job; })[0]; if (j && j.k === 'clean') n -= sum(w.dw); }); S.guests.forEach(function (g) { if (g.dw) n -= sum(g.dw); }); return n; } // 回收櫃還放得下幾件
  function full(S, t) { var n = on(S) ? sum(S.dw.t[t]) : 0; return n > 0 && room(S) < n && sum(S.dw.r) > 0; } // 這張桌子的餐具放不進回收櫃
  function take(S, o) { var k = of(o.dish); if (!on(S)) return; S.dw.c[k]--; o.dw = k; } // 開始製作：拿一件乾淨的
  function dirty(S, k, n) { if (!sum(S.dw.r)) S.dw.a = S.now; add(S.dw.r, k, n); } // 放進回收櫃
  function eaten(S, o, t) { var k = o.dw; if (!k) return; delete o.dw; if (!t) return dirty(S, k, 1); add(S.dw.t[t] = S.dw.t[t] || {}, k, 1); } // 吃完了：變成桌上的髒餐具；餐點浪費掉時連餐具送到回收櫃
  function clear(S, w, t) { var o = S.dw && S.dw.t[t]; if (!o) return false; delete S.dw.t[t]; if (on(S)) { w.dw = w.dw || {}; Object.keys(o).forEach(function (k) { add(w.dw, k, o[k]); }); return true; } Object.keys(o).forEach(function (k) { S.dw.c[k] += o[k]; }); return false; } // 收桌：端在手上；沒啟用時直接歸位
  function more(S, w) { // 收完一桌，順路再收旁邊的髒桌：一趟最多端 batch 件，而且不比直接去回收櫃遠太多；別人要收的不搶
    var b = '', bd = 1e9, x = Math.round(w.x), y = Math.round(w.y), h = sum(w.dw), q = near(S, w, 'back'); if (!q) return ''; Object.keys(S.dirty).forEach(function (t) { var it = E.item(S, t), n = sum(S.dw.t[t]), p, d; if (!it || !n || h + n > F.ware.batch || n > room(S) || S.jobs.some(function (j) { return j.ref === t && (j.by || j.want && j.want !== w.id); })) return; p = R.near(S, x, y, R.spots(S, it)); d = p ? R.dist(S, p[0], p[1])[y * S.W + x] : -1; if (d >= 0 && d < bd) { bd = d; b = t; } }); return bd <= F.ware.near ? b : '';
  }
  function drop(S, w) { // 手上的餐具放下：乾淨的回餐具櫃，髒的回回收櫃
    if (!w.dw) return; Object.keys(w.dw).forEach(function (k) { if (w.dc) S.dw.c[k] += w.dw[k]; else dirty(S, k, w.dw[k]); }); delete w.dw; delete w.dc;
  }
  function need(S) { var o = {}; Object.keys(S.orders).forEach(function (i) { var q = S.orders[i]; if ((q.st === 'new' || q.sk) && S.dw.r[of(q.dish)] && free(S, of(q.dish)) < 1) o[of(q.dish)] = 1; }); return o; } // 有客人在等、乾淨的用完、回收櫃裡有
  function can(S, id) { return on(S) && sum(S.dw.r) > 0 && fac(S, 'sink').some(function (it) { return it.id === id; }); }
  function pro(w) { return w.k === 'cleaner' || w.k === 'manager'; }
  function due(S, w) { // 現在該不該去洗：0 不用、1 可以、2 很急。服務生只在清潔員和店長都不能洗的時候幫忙
    var n = on(S) ? sum(S.dw.r) : 0; if (!n || !pro(w) && S.workers.some(function (x) { return x.k && pro(x) && W.on(x) && !x.rest && !x.off.clean; })) return 0; return Object.keys(need(S)).length || S.guests.some(function (g) { return g.st === 'busw'; }) ? 2 : n >= F.ware.min || S.now - S.dw.a >= F.ware.old ? 1 : 0;
  }
  function load(S, w) { // 從回收櫃拿一批：先拿正在缺的，再拿乾淨的剩最少的
    var q = need(S), L = Object.keys(S.dw.r), K = keys(), m = F.ware.batch, o = {}, k, n; L.sort(function (a, b) { return (q[b] || 0) - (q[a] || 0) || S.dw.c[a] - S.dw.c[b] || K.indexOf(a) - K.indexOf(b); }); while (L.length && m > 0) { k = L.shift(); n = Math.min(m, S.dw.r[k]); add(S.dw.r, k, -n); o[k] = n; m -= n; } if (!sum(o)) return false; w.dw = o; S.dw.a = S.now; return true;
  }
  function sec(w) { return (F.ware.sec + F.ware.each * sum(w.dw)) * F.ware.slow; } // 洗這一批要幾秒
  function near(S, w, r) { var b = null, bd = 1e9, x = Math.round(w.x), y = Math.round(w.y); fac(S, r).forEach(function (it) { var p = R.near(S, x, y, spots(S, it)), d = p ? R.dist(S, p[0], p[1])[y * S.W + x] : -1; if (d >= 0 && d < bd) { bd = d; b = [it, p]; } }); return b; } // 最近的一座：[設備, 站的位置]
  function total(S) { // 每一種現在總共有幾件；一定要等於 S.dw.n
    var o = {}, D = S.dw, put = function (q) { if (q) Object.keys(q).forEach(function (k) { o[k] = (o[k] || 0) + q[k]; }); }; keys().forEach(function (k) { o[k] = 0; }); put(D.c); put(D.r); Object.keys(D.t).forEach(function (t) { put(D.t[t]); }); S.workers.forEach(function (w) { put(w.dw); }); S.guests.forEach(function (g) { put(g.dw); }); Object.keys(S.orders).forEach(function (i) { var k = S.orders[i].dw; if (k) o[k]++; }); return o;
  }
  function count(S, k) { var t = 0, u = 0, h = 0; Object.keys(S.dw.t).forEach(function (i) { t += S.dw.t[i][k] || 0; }); Object.keys(S.orders).forEach(function (i) { if (S.orders[i].dw === k) u++; }); S.workers.concat(S.guests).forEach(function (w) { h += w.dw && w.dw[k] || 0; }); return { all: S.dw.n[k], clean: S.dw.c[k], use: u, table: t, back: S.dw.r[k] || 0, hand: h }; } // 給畫面看
  function cap(S) { return F.ware.rack * Math.max(1, R.role(S, 'ware').length); }
  function buy(S, k, n) {
    if (!F.ware || !S.dw) return '雲端還沒更新，暫時不能使用'; var q = typeof k === 'string' && Object.prototype.hasOwnProperty.call(F.ware.list, k) && F.ware.list[k]; if (!q || typeof n !== 'number' || n !== Math.floor(n) || n < 1 || n > F.ware.buy) return '不正確的動作'; if (sum(S.dw.n) + n > cap(S)) return '餐具櫃放不下了，最多 ' + cap(S) + ' 件，多擺一座可以放更多';
    if (!E.post(S, E.tx(S, 'dw'), 'fu', -q[1] * n, 'dw-' + k)) return '咖啡幣不夠'; S.day.s.other += q[1] * n; S.dw.n[k] += n; S.dw.c[k] += n; return '';
  }
  function gift(S) { // 每間店送一套餐具和三座設備，只送一次
    if (!F.ware || S.dw) return; var n = 0; F.ware.gift.forEach(function (g) { if (S.lv >= g[0]) n = g[1]; }); S.dw = { n: {}, c: {}, r: {}, t: {}, a: 0 }; keys().forEach(function (k) { S.dw.n[k] = S.dw.c[k] = n; }); F.ware.free.forEach(function (k) { if (C.fu[k]) S.bag.fu[k] = (S.bag.fu[k] || 0) + 1; });
  }
  function gone(S, id) { var o = S.dw && S.dw.t[id]; if (!o) return; delete S.dw.t[id]; Object.keys(o).forEach(function (k) { dirty(S, k, o[k]); }); } // 桌子收起來：桌上的髒餐具送到回收櫃
  function fit(S) { // 讀檔：看不懂的拿掉；數量對不起來時用乾淨的補回或扣掉，餐具不會變多也不會變少
    if (S.dw === undefined || !F.ware) return; var obj = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); }, int = function (v) { return typeof v === 'number' && v >= 0 && v <= 1e6 && v === Math.floor(v); }, D = S.dw, K = keys(), bag = function (o) { Object.keys(o).forEach(function (k) { if (K.indexOf(k) < 0 || !int(o[k]) || !o[k]) delete o[k]; }); return o; }, t; if (!obj(D) || !obj(D.n) || !K.every(function (k) { return int(D.n[k]); })) { D = S.dw = { n: {}, c: {}, r: {}, t: {}, a: 0 }; K.forEach(function (k) { D.n[k] = F.ware.gift[0][1]; }); }
    if (!obj(D.c)) D.c = {}; K.forEach(function (k) { if (!int(D.c[k])) D.c[k] = 0; }); if (!obj(D.r)) D.r = {}; bag(D.r); if (!obj(D.t)) D.t = {}; if (!(typeof D.a === 'number' && isFinite(D.a))) D.a = 0;
    Object.keys(D.t).forEach(function (i) { if (!obj(D.t[i]) || !S.items.some(function (it) { return it.id === i && C.fu[it.k].role === 'table'; }) || !sum(bag(D.t[i]))) delete D.t[i]; }); S.workers.forEach(function (w) { if (w.dw !== undefined && (!w.job || !obj(w.dw) || !sum(bag(w.dw)))) { delete w.dw; delete w.dc; } }); S.guests.forEach(function (g) { if (g.dw !== undefined && (g.st !== 'bus' || !obj(g.dw) || !sum(bag(g.dw)))) delete g.dw; }); Object.keys(S.orders || {}).forEach(function (i) { var o = S.orders[i]; if (o.dw !== undefined && K.indexOf(o.dw) < 0) delete o.dw; });
    t = total(S); K.forEach(function (k) { var d = D.n[k] - t[k]; if (d) D.c[k] = Math.max(0, D.c[k] + d); }); t = total(S); K.forEach(function (k) { if (D.n[k] !== t[k]) D.n[k] = t[k]; });
  }
  C.ware = { of: of, on: on, lack: lack, fac: fac, free: free, miss: miss, room: room, full: full, take: take, eaten: eaten, clear: clear, dirty: dirty, spots: spots, more: more, drop: drop, can: can, due: due, load: load, sec: sec, near: near, sum: sum, total: total, count: count, cap: cap, buy: buy, gift: gift, gone: gone, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* 營業模擬：客人、訂單、工作佇列、計時。S 全部是單純資料，可以直接存檔，也可以從中間繼續。
 * 訂單 st：new 等製作 → cook 製作中 → ready 做好了 → carry 端著 → served 用餐 → paid 完成；cancel 還沒做就取消、fail 做了但沒賣出。後三種是終點，只會進入一次。
 * 坐著加點（規則 18）：g.m＝這次來店的停留期限 end、最多幾份 mx、預算 bud、是不是會久坐 long；g.tab＝桌帳，吃完還沒付錢的訂單編號，離開前一次付清，每張訂單各自入帳。rest 坐著休息、call 等人來桌邊點餐（g.wd＝想點什麼）。g.id 每次來店都不同，就是這次來店的編號。
 * 客人 st：enter 進店、wait 等座位、seat 走向座位、think 點餐、food 等料理、eat 用餐、pay 結帳、review 評價、toilet 走向洗手間、wc 在裡面、basin 走向洗手台、wash 洗手、leave 離開、angry 不滿離開。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, E = C.econ, R = C.grid, W = C.staff, D_ = C.ware, END = { paid: 1, cancel: 1, fail: 1 }, EV = [];
  function ev(k, o) { EV.push([k, o]); }                                      // 給畫面用的事件（音效、飄字），不影響結果
  C.events = function () { var e = EV; EV = []; return e; };
  function rnd(S) { var a = S.rng = (S.rng + 0x6D2B79F5) >>> 0, t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function between(S, a) { return a[0] + rnd(S) * (a[1] - a[0]); }
  function pick(S, L, w) { var s = 0, r; L.forEach(function (x) { s += w(x); }); r = rnd(S) * s; for (var i = 0; i < L.length; i++) { r -= w(L[i]); if (r < 0) return L[i]; } return L[L.length - 1]; }
  function G_(S, id) { return S.guests.filter(function (g) { return g.id === id; })[0]; }
  function item(S, id) { return R.get(S).id[id]; }

  /* ---------- 顧客意見（規則 19）：只記錄真的發生過的事，不改滿意度，也不用亂數，所以營業結果和沒有這個功能時完全一樣 ----------
   * g.ev＝這次來店遇到的事 [[代號, 地點（家具編號）, 秒數或商品]…]，每種最多一次；g.rs＝已付款的滿意度總和 s、次數 n、餐點 i。
   * 代號 好：q 品質好、f 上菜快、d 布置漂亮、r 加點有人服務。不好：w 等餐久、p 排隊久、s 等座位、c 沒人來點餐、o 賣完、k 缺貨、m 髒亂、t 洗手間排太久、x 沒買東西就走。
   * 洗手間（規則 24）：n 很乾淨；b 有點髒、h 很髒、e 沒有衛生紙、l 沒有洗手乳、a 有異味。
   * 自助（規則 34）：v 種類豐富、u 自助很方便；g 包裝好漂亮；z 想坐下吃但找不到座位。
   * S.rev＝評論 [客人編號, 客人種類, 滿意度, 第幾天, 第幾秒, 桌子, [餐點…], 事件, 1＝有付錢, 1＝已處理]；S.day.s.rv＝當天統計 {v: 1～5 星各幾筆, e: 事件次數, l: 沒付錢離開的原因} */
  var WASH = { scrub: 1, mop: 1, supply: 1, empty: 1 }, GOOD = { q: 1, f: 1, d: 1, r: 1, n: 1, v: 1, u: 1, i: 1, y: 1, g: 1, B: 1, V: 1, G: 1 };
  function star(v) { var L = F.rev.star, i; for (i = 0; i < 4; i++) if (v >= L[i]) return 5 - i; return 1; }
  function note(S, g, c, at, v, quiet) { if (!F.rev || !g.ev || g.ev.some(function (e) { return e[0] === c; })) return; g.ev.push(v === undefined ? at ? [c, at] : [c] : [c, at || '', typeof v === 'number' ? Math.round(v) : v]); C.mind.hit(S, g, c); if (!quiet) ev('note', { id: g.id, c: c }); }
  function scene(S, g, at, d, c) { if (c < F.rev.clean) note(S, g, 'm', at); return d >= F.rev.deco; }
  function rated(g, v, L) { if (!F.rev || !g.ev) return; var r = g.rs = g.rs || { s: 0, n: 0, i: [] }; r.s += v; r.n++; r.i = r.i.concat(L).slice(0, F.rev.items); }
  function why(S, g, say) { // 沒付錢就離開的原因
    var t = R.get(S).id[g.seat]; t = t ? R.tableOf(S, t) : null; if (g.bd && g.st !== 'pay') return ['j']; if (g.buy) return g.st === 'pay' ? ['p', S.regOf && S.regOf[g.id], g.t] : g.buy.miss ? ['k', g.buy.at, g.buy.k] : ['x']; if (g.st === 'pay') return ['p', S.regOf && S.regOf[g.id], g.t]; if (g.st === 'food') return ['w', t && t.id, g.t]; if (g.st === 'think') return ['o', t && t.id]; if (g.st === 'enter' || g.st === 'wait') return g.st === 'wait' ? ['s', '', g.t] : ['s']; return null;
  }
  function review(S, g) { // 離店時寫一筆；同一次來店只會寫一次
    if (!F.rev || !g.ev) return; var r = g.rs, y = r ? null : why(S, g), L, v = r ? Math.round(r.s / r.n) : F.angry, d = S.day.s, q, i, n; if (y) note(S, g, y[0], y[1], y[2], 1);
    L = r ? r.i : g.buy ? g.buy.cart.map(function (c) { return c[0]; }) : bills(S, g).map(function (o) { return o.dish; }); q = d.rv = d.rv || { v: [0, 0, 0, 0, 0], e: {}, l: {} }; q.v[star(v) - 1]++; g.ev.forEach(function (e) { q.e[e[0]] = (q.e[e[0]] || 0) + 1; }); if (!r) { n = y ? y[0] : 'x'; q.l[n] = (q.l[n] || 0) + 1; }
    i = C.soc.before(S, g); C.reg.part(S, g, v, r ? 1 : 0, r ? r.i : []); C.soc.add(S, g, v, r ? 1 : 0, L, i); S.rev = S.rev || []; S.rev.push([g.id, g.k, v, S.day.no, Math.round(S.day.t), g.at || '', L.slice(0, F.rev.items), g.ev, r ? 1 : 0, 0].concat(g.rg || [])); delete g.ev; delete g.rs;
    while (S.rev.length > F.rev.keep) { n = S.rev.filter(held).length > F.rev.hold; for (i = 0; i < S.rev.length - 1; i++) if (held(S.rev[i]) === n) break; S.rev.splice(i, 1); } // 先刪最舊的好評和已處理的
  }
  function held(r) { return !r[9] && star(r[2]) < 3; } // 還沒處理的差評
  function handle(S, id, on) { var r = F.rev && (S.rev || []).filter(function (q) { return q[0] === id; })[0]; if (!r) return '找不到這則評論'; r[9] = on === 1 ? 1 : 0; return ''; }
  function revFit(S) { if (S.rev === undefined) return; S.rev = (Array.isArray(S.rev) ? S.rev : []).filter(function (r) { return Array.isArray(r) && (r.length === 10 || r.length === 11 && typeof r[10] === 'string') && typeof r[0] === 'string' && C.guest[r[1]] && typeof r[2] === 'number' && Array.isArray(r[6]) && Array.isArray(r[7]); }); if (!S.rev.length) delete S.rev; }

  /* ---------- 洗手間清潔（規則 20）：不影響滿意度和收入，比賽不啟用 ----------
   * S.hy＝{家具編號: 清潔度 0～99}，沒有記錄＝100（乾淨）；S.hx＝{洗手間編號: 1} 暫停使用；地上的水漬是 S.spots 裡 w＝1 的那幾筆。
   * 工作名稱沿用「清桌 clean」和「掃地 sweep」（合作模式的安全規則只認得原本的名稱），佇列裡的種類是 scrub、mop：先去清潔用品架拿工具，再走過去打掃；j.nr＝1 是店裡沒有用品架。
   * 有人在用或已經走過來：等他用完。開始處理以後，新的客人不會再進去，隊伍留著、耐心暫停。 */
  function HY(S) { return !S.race && F.wc.hy; }
  function parts(S) { return R.role(S, 'wc').concat(R.role(S, 'basin')); }
  function part(S, id) { return parts(S).filter(function (it) { return it.id === id; })[0]; }
  function lvl(S, id) { return S.hy && S.hy[id] !== undefined ? S.hy[id] : 100; }
  function soil(S, id, n) { S.hy = S.hy || {}; S.hy[id] = Math.max(0, lvl(S, id) - n); }
  function forget(S, id) { if (S.wst && S.wst.o && S.wst.o[id]) own_(S, id, ''); ['hy', 'hx', 'wl', 'bn', 'wa'].forEach(function (k) { if (!S[k]) return; delete S[k][id]; if (!Object.keys(S[k]).length) delete S[k]; }); }
  function wet(S, id) { return S.spots.filter(function (s) { return s.w && s.id === id; })[0]; }
  function used(S, id) { return S.guests.some(function (g) { return g.wc === id; }); }
  function scrubbing(S, id) { return S.jobs.some(function (j) { return (j.k === 'scrub' || j.k === 'supply') && j.by && fac(j) === id; }); } // 有人在打掃或補用品
  function shut(S, id) { return !!(S.hx && S.hx[id]) && R.role(S, 'wc').some(function (it) { return !S.hx[it.id]; }); }
  function block(S, id) { return !!HY(S) && (shut(S, id) || scrubbing(S, id)); } // 現在不讓新的客人進去
  function target(S, j) { return j.k === 'supply' ? (scent(j.ref) ? !aro(S, fac(j)) : left(S, fac(j)) < F.wc.sup.cap) && part(S, fac(j)) : j.k === 'empty' ? trash(S, j.ref) > 0 && item(S, j.ref) : j.k === 'mop' ? wet(S, j.ref) : lvl(S, j.ref) < 100 && part(S, j.ref); }
  function goal(S, j, at) { var t = target(S, j); return t && R.near(S, at[0], at[1], j.k === 'mop' ? [[t.x, t.y]] : R.spots(S, t)); }
  function rack(S, at) { var L = []; S.items.forEach(function (it) { if (it.k === 'wc-rack') L = L.concat(R.spots(S, it)); }); return R.near(S, at[0], at[1], L); }
  function rackBy(S, a) { var b = null, bd = 2; S.items.forEach(function (it) { var d = Math.abs(it.x - a.x) + Math.abs(it.y - a.y); if (it.k === 'wc-rack' && d < bd) { bd = d; b = it; } }); return b; }
  /* 清潔用品（規則 23）：S.sp＝{tp 衛生紙, soap 洗手乳, det 清潔劑, bag 垃圾袋} 的庫存；S.wl＝{洗手間或洗手台: 剩幾份}，沒有記錄＝滿的；S.bn＝{垃圾桶: 垃圾 %}，沒有記錄＝空的。
   * 補用品的工作對象是「家具編號-s」，種類 supply；倒垃圾是 empty。都沿用「清桌 clean」的名稱。
   * 開始動手時把用品記在工作上（j.n 份、j.det＝1），完成才真的扣；預留量由還沒完成的工作計算，所以取消就等於還回去，不會多扣也不會變負數。 */
  function SP(S) { return HY(S) && F.wc.sup && S.sp ? F.wc.sup : 0; }
  function fac(j) { return j.k === 'supply' ? j.ref.slice(0, -2) : j.ref; }
  function left(S, id) { return S.wl && S.wl[id] !== undefined ? S.wl[id] : F.wc.sup.cap; }
  function trash(S, id) { return S.bn && S.bn[id] || 0; }
  function what(S, id) { return R.role(S, 'wc').some(function (it) { return it.id === id; }) ? 'tp' : 'soap'; } // 這件設施要補什麼
  function spare(S, k) { var n = S.sp[k] || 0; S.jobs.forEach(function (j) { if (!j.by) return; if (k === 'det') n -= j.det || 0; else if (k === 'bag') n -= j.k === 'empty' ? 1 : 0; else if (j.k === 'supply' && good_(S, j.ref) === k) n -= j.n || 0; }); return Math.max(0, n); } // 還沒被預留的
  function put_(S, m, id, v, none) { S[m] = S[m] || {}; if (v === none) delete S[m][id]; else S[m][id] = v; if (!Object.keys(S[m]).length) delete S[m]; }
  function spend(S, id) { if (!SP(S)) return; var n = left(S, id); if (n > 0) { put_(S, 'wl', id, n - 1, F.wc.sup.cap); tally(S, what(S, id)); } }
  /* 洗手間意見、芳香劑、設定（規則 24）：S.wa＝{洗手間: 芳香劑還能用幾次}，沒有記錄＝沒有；S.wst＝調整過的設定 {c 打掃、s 補用品、b 倒垃圾的門檻、o: {洗手間: 負責的清潔員}}，沒有記錄＝預設。
   * 補芳香劑的工作對象是「家具編號-a」。g.wj＝這次用洗手間看到的事 [洗手間, 最低清潔度, 代號…]，離開洗手間時結算一次：說一句最嚴重的，滿意度加總記在 g.wf，付款時才算進去；付完錢才去的只留意見。
   * S.day.s.wc＝當天統計 {u 使用、c 打掃、g 好評、x 抱怨、m 用品花費、tp… 各用掉幾份}。 */
  function OP(S) { return SP(S) && F.wc.op ? F.wc.op : 0; }
  function scent(ref) { return /-a$/.test(ref); }
  function aro(S, id) { return S.wa && S.wa[id] || 0; }
  function good_(S, ref) { return scent(ref) ? 'aroma' : what(S, ref.slice(0, -2)); } // 這件補充工作要用哪一種用品
  function conf(S, k) { return OP(S) ? S.wst && S.wst[k] !== undefined ? S.wst[k] : F.wc.op.set[k][3] : k === 'c' ? F.wc.hy.low : k === 's' ? F.wc.sup.low : F.wc.sup.full; }
  function owner(S, id) { var i = OP(S) && S.wst && S.wst.o && S.wst.o[id], w = i && W.get(S, i); return w && w.k === 'cleaner' ? w : null; }
  function busyBy(S, id, w) { var o = owner(S, id); return !!o && o !== w && W.on(o) && !o.off.clean; } // 有別人負責，而且他在上班
  function own_(S, id, who) { var q = S.wst = S.wst || {}; q.o = q.o || {}; if (who) q.o[id] = who; else delete q.o[id]; if (!Object.keys(q.o).length) delete q.o; if (!Object.keys(q).length) delete S.wst; }
  function tally(S, k, n) { if (!OP(S)) return; var q = S.day.s.wc = S.day.s.wc || {}; q[k] = (q[k] || 0) + (n || 1); }
  function binOf(S, id) { var a = item(S, id), b = null, bd = 1e9; if (a) R.role(S, 'bin').forEach(function (it) { var d = Math.abs(it.x - a.x) + Math.abs(it.y - a.y); if (d < bd) { bd = d; b = it; } }); return b; } // 離這間最近的垃圾桶
  function look(S, g, sink) { // 用完的那一刻看到什麼；要在扣清潔度和用品之前呼叫
    if (!OP(S)) return; var v = lvl(S, g.wc), j; if (sink) { j = g.wj; if (!j) return; j[1] = Math.min(j[1], v); if (!left(S, g.wc)) { j.push('l'); j[2] = g.wc; } return; }
    var b = binOf(S, g.wc), full = b && trash(S, b.id) >= 100; j = g.wj = [g.wc, v, '']; if (!left(S, g.wc)) j.push('e'); if (full && !aro(S, g.wc)) j.push('a'); if (full) j.push('-'); if (aro(S, g.wc)) { j.push('+'); put_(S, 'wa', g.wc, aro(S, g.wc) - 1, 0); } tally(S, 'u');
  }
  function judge(S, g) { // 離開洗手間：說一句，滿意度加總一次
    var j = g.wj, Q = OP(S), L, n = 0, c, late = !g.rt || g.rt.st === 'leave'; delete g.wj; if (!j || !Q) return; L = j.slice(3).filter(function (x) { return Q.sat[x]; }); if (j[1] < F.wc.hy.hot) L.push('h'); else if (j[1] < F.wc.hy.low) L.push('b'); if (!L.length && j[1] >= Q.good && j.indexOf('-') < 0) L.push('n');
    if (!L.length) return; L.forEach(function (x) { n += Q.sat[x]; }); if (L[0] === 'n' && j.indexOf('+') > 0) n += Q.nice; c = L.sort(function (a, b) { return Q.sat[a] - Q.sat[b] || 'eblan'.indexOf(a) - 'eblan'.indexOf(b); })[0]; tally(S, c === 'n' ? 'g' : 'x'); note(S, g, c, c === 'l' ? j[2] : j[0]); if (!late) g.wf = Math.max(Q.lim[0], Math.min(Q.lim[1], n));
  }
  function feel(S, g) { C.mind.heal(S, g, 'Q'); var e = C.mind.ease(g); if (e) g.sat = Math.max(0, Math.min(100, g.sat + e)); if (!g.wf) return; g.sat = Math.max(0, Math.min(100, g.sat + g.wf)); delete g.wf; } // 付款時把洗手間的感受算進去，只算一次
  function setAct(S, k, v) { var q = OP(S) && Object.prototype.hasOwnProperty.call(F.wc.op.set, k) && F.wc.op.set[k]; if (!q || typeof v !== 'number' || v !== Math.floor(v) || v < q[0] || v > q[1] || (v - q[0]) % q[2]) return '不正確的設定'; S.wst = S.wst || {}; if (v === q[3]) delete S.wst[k]; else S.wst[k] = v; if (!Object.keys(S.wst).length) delete S.wst; return ''; }
  function ownAct(S, id, who) { if (!OP(S)) return '雲端還沒更新，暫時不能使用'; if (!R.role(S, 'wc').some(function (it) { return it.id === id; })) return '找不到這間洗手間'; var w = who && W.get(S, who); if (who && !w) return '找不到這位員工'; if (w && w.k !== 'cleaner') return '只能指定清潔員'; own_(S, id, who || ''); return ''; }
  function trimWc(S) { if (!F.wc.op) return; S.hist.slice(0, -F.wc.op.days).forEach(function (h) { delete h.wc; }); } // 統計只留最近幾個營業日
  function litter(S, id) { // 用完洗手間：最近的、還沒滿的垃圾桶增加一點垃圾
    var Q = SP(S), a, b = null, bd = 1e9, L; if (!Q) return; L = R.role(S, 'bin'); a = item(S, id); if (!L.length || !a) return; L.forEach(function (it) { var d = Math.abs(it.x - a.x) + Math.abs(it.y - a.y); if (trash(S, it.id) < 100 && d < bd) { bd = d; b = it; } }); if (b) put_(S, 'bn', b.id, Math.min(100, trash(S, b.id) + Q.bin[0] + Math.floor(rnd(S) * (Q.bin[1] - Q.bin[0] + 1))), 0);
  }
  function canSupply(S, ref) { if (scent(ref)) { var w = ref.slice(0, -2); return !!OP(S) && R.role(S, 'wc').some(function (it) { return it.id === w; }) && !aro(S, w) && spare(S, 'aroma') > 0; } var id = /-s$/.test(ref) && SP(S) ? ref.slice(0, -2) : ''; return !!id && !!part(S, id) && left(S, id) < F.wc.sup.cap && spare(S, what(S, id)) > 0; }
  function canEmpty(S, id) { return !!SP(S) && R.role(S, 'bin').some(function (it) { return it.id === id; }) && trash(S, id) > 0 && spare(S, 'bag') > 0; }
  function hold_(S, j) { // 開始動手：預留用品
    delete j.n; delete j.det; delete j.slow; if (!SP(S)) return; if (j.k === 'supply' && scent(j.ref)) j.n = 1; else if (j.k === 'supply') j.n = Math.min(F.wc.sup.cap - left(S, fac(j)), spare(S, what(S, fac(j)))); else if (j.k !== 'empty') { if (spare(S, 'det') > 0) j.det = 1; else j.slow = 1; }
  }
  function supBuy(S, k, n) { var Q = SP(S), b = Q && Object.prototype.hasOwnProperty.call(Q.buy, k) && Q.buy[k]; if (!b || n !== Math.floor(n) || n < 1 || n > 20) return '不正確的動作'; if (S.sp[k] + b[0] * n > Q.max) return '每種最多放 ' + Q.max + ' 份'; if (!E.post(S, E.tx(S, 'sup'), 'sup', -b[1] * n, k)) return '咖啡幣不夠'; S.day.s.other += b[1] * n; tally(S, 'm', b[1] * n); S.sp[k] += b[0] * n; return ''; }
  function packs(S, k) { var Q = SP(S), b = Q && Object.prototype.hasOwnProperty.call(Q.buy, k) && Q.buy[k]; return b && F.daily && C.goods['k_' + k] ? Math.max(0, Math.floor((spare(S, k) - Q.keep[k]) / b[0])) : 0; } // 店內用的最多可以搬幾包去賣：自動補貨的最低量和正在用的要留著
  function supMove(S, k, n) { // 整包搬（規則 43）：n＞0 店內用 → 成品倉庫去賣，n＜0 搬回來用。店內用品買的時候已經記成開銷，所以搬去賣的成本是 0；搬回來的把進價記成開銷，不會記兩次
    var Q = SP(S), b = Q && Object.prototype.hasOwnProperty.call(Q.buy, k) && Q.buy[k], g = 'k_' + k, P = C.shop, i, c = 0; if (!F.daily) return '雲端還沒更新，暫時不能使用'; if (!b || !C.goods[g] || typeof n !== 'number' || n !== Math.floor(n) || !n || Math.abs(n) > 20) return '不正確的動作'; if (S.lv < C.biz.lvG(S, g)) return C.goods[g].name + '要 ' + C.goods[g].lv + ' 級才能賣';
    if (n > 0) { if (packs(S, k) < n) return '店內要留 ' + Q.keep[k] + ' 份自己用，不夠搬'; if (P.left(S) < n) return '成品倉庫放不下'; S.sp[k] -= b[0] * n; P.put(S, g, n, 0); return ''; }
    n = -n; if (P.have(S, g) < n) return '成品倉庫沒有這麼多包'; if (S.sp[k] + b[0] * n > Q.max) return '每種最多放 ' + Q.max + ' 份'; for (i = 0; i < n; i++) c += P.out(S, g); S.sp[k] += b[0] * n; if (c > 0) { S.day.s.other += c; tally(S, 'm', c); } return '';
  }
  function supAuto(S, keep) { var Q = SP(S), n = 0; if (!Q) return 0; Object.keys(Q.buy).forEach(function (k) { if (S.sp[k] < Q.keep[k] && C.pur.most(S, keep, Q.buy[k][1], 1) && !supBuy(S, k, 1)) { n++; C.pur.spend(S, Q.buy[k][1]); } }); return n; }
  function chores(S, w, pro, best) { // 要補的用品、要倒的垃圾；有清潔員時，其他人只處理用光和滿出來的
    var Q = SP(S), ls = conf(S, 's'), lb = conf(S, 'b'); if (!Q) return; parts(S).forEach(function (it) { var n = left(S, it.id), o = busyBy(S, it.id, w); if (OP(S) && !o && !(pro && owner(S, it.id) !== w) && !aro(S, it.id) && canSupply(S, it.id + '-a')) best('clean', it.id + '-a', 1.9); if (n <= (o || pro && owner(S, it.id) !== w ? 0 : ls) && canSupply(S, it.id + '-s') && !(n && used(S, it.id))) best('clean', it.id + '-s', n ? .8 : -.5); }); R.role(S, 'bin').forEach(function (it) { var v = trash(S, it.id); if (v >= (pro ? 100 : lb) && canEmpty(S, it.id)) best('clean', it.id, v < 100 ? .9 : -.4); });
  }
  function dirtyWc(S, w, best) { // 有上班的清潔員時，其他人只幫忙很髒的
    var Q = F.wc.hy, lo = conf(S, 'c'), pro = w.k !== 'cleaner' && S.workers.some(function (x) { return x.k === 'cleaner' && W.on(x) && !x.off.clean; }); parts(S).forEach(function (it) { var v = lvl(S, it.id); if (v >= lo || v >= Q.hot && (pro || used(S, it.id) || busyBy(S, it.id, w))) return; best('clean', it.id, v < Q.hot ? -1 : 1 + v / 100); }); chores(S, w, pro, best);
  }
  function wipe(S, w, j) {
    var Q = F.wc.hy, at = [Math.round(w.x), Math.round(w.y)], t = target(S, j), p; if (!w.step) { if (!j.nr && w.t < Q.get || (j.k === 'scrub' || j.k === 'supply') && used(S, fac(j))) return; p = goal(S, j, at); if (!p) return done(S, w); w.step = 1; w.st = 'go'; w.t = 0; w.tx = null; go(S, w, p[0], p[1]); return; }
    if (w.t < wipeSec(S, j)) return; if (j.det) { S.sp.det = Math.max(0, S.sp.det - 1); tally(S, 'det'); }
    if (j.k === 'supply' && scent(j.ref)) { S.sp.aroma = Math.max(0, S.sp.aroma - 1); put_(S, 'wa', fac(j), F.wc.op.life, 0); tally(S, 'aroma'); } else if (j.k === 'supply') { var id = fac(j), n = Math.min(j.n, F.wc.sup.cap - left(S, id)), q = what(S, id); S.sp[q] = Math.max(0, S.sp[q] - n); put_(S, 'wl', id, left(S, id) + n, F.wc.sup.cap); } else if (j.k === 'empty') { S.sp.bag = Math.max(0, S.sp.bag - 1); tally(S, 'bag'); put_(S, 'bn', j.ref, 0, 0); } else if (j.k === 'mop') S.spots = S.spots.filter(function (s) { return s !== t; }); else { delete S.hy[j.ref]; if (!Object.keys(S.hy).length) delete S.hy; } if (j.k === 'scrub' || j.k === 'mop') tally(S, 'c'); S.tot.clean++; ev('clean', w); ev('shine', { x: t.x, y: t.y, id: j.k === 'mop' ? '' : fac(j) }); did(S, w); done(S, w);
  }
  function wipeSec(S, j) { var Q = F.wc.hy, t = target(S, j); return t ? (j.k === 'supply' ? F.wc.sup.sec : j.k === 'empty' ? F.wc.sup.empty : Q.sec[j.k === 'mop' ? 'mop' : C.fu[t.k].role] * (j.slow ? F.wc.sup.slow : 1)) * (j.nr ? Q.bare : 1) : 0; }
  function hyAct(S, op, id, who) {
    var w, j, k, e, n = 0, L; if (!HY(S)) return '雲端還沒更新，暫時不能使用'; if (op === 'buy') return SP(S) ? supBuy(S, id, who) : '雲端還沒更新，暫時不能使用'; if (op === 'move') return supMove(S, id, who); if (op === 'set') return setAct(S, id, who); if (op === 'own') return ownAct(S, id, who); if (op === 'off' || op === 'on') { if (!R.role(S, 'wc').some(function (it) { return it.id === id; })) return '找不到這間洗手間'; if (op === 'on') { if (S.hx) { delete S.hx[id]; if (!Object.keys(S.hx).length) delete S.hx; } return ''; } if (!R.role(S, 'wc').some(function (it) { return it.id !== id && !(S.hx && S.hx[it.id]); })) return '至少要留一間開放'; S.hx = S.hx || {}; S.hx[id] = 1; return ''; }
    if (op === 'all') { L = parts(S).filter(function (it) { return lvl(S, it.id) < 100; }).sort(function (a, b) { return lvl(S, a.id) - lvl(S, b.id); }).concat(S.spots.filter(function (s) { return s.w; })); if (SP(S)) L = L.concat(parts(S).filter(function (it) { return left(S, it.id) <= F.wc.sup.cap / 2 && canSupply(S, it.id + '-s'); }).map(function (it) { return { id: it.id + '-s' }; }), parts(S).filter(function (it) { return canSupply(S, it.id + '-a'); }).map(function (it) { return { id: it.id + '-a' }; }), R.role(S, 'bin').filter(function (it) { return trash(S, it.id) >= 50 && canEmpty(S, it.id); })); if (!L.length) return '洗手間很乾淨'; L.forEach(function (t) { var r = hyAct(S, 'do', t.id, who); if (r) e = e || r; else n++; }); return n ? '' : e; }
    if (op !== 'do' || typeof id !== 'string') return '不正確的動作'; k = wet(S, id) ? 'sweep' : 'clean'; if (who) { w = W.get(S, who); if (!w) return '找不到這位員工'; if (!W.on(w)) return w.name + '現在沒有上班'; if (C.job[w.k].can.indexOf(k) < 0) return C.job[w.k].name + '不會做這個工作'; } who = w ? w.id : 'me';
    j = S.jobs.filter(function (x) { return x.key === k + ':' + id && !x.by && x.want !== who; })[0]; if (j) { S.jobs.splice(S.jobs.indexOf(j), 1); e = addJob(S, k, id, who); if (e) S.jobs.push(j); return e; } return addJob(S, k, id, who); // 還沒動手的可以換人做
  }
  function opFit(S) { // 芳香劑、設定、負責人
    var Q = F.wc.op, o; if (!Q) return; o = S.wa; if (o !== undefined) { if (!o || typeof o !== 'object' || Array.isArray(o)) delete S.wa; else { Object.keys(o).forEach(function (id) { var it = part(S, id), v = o[id]; if (!it || C.fu[it.k].role !== 'wc' || !(typeof v === 'number' && v > 0 && v <= Q.life && v === Math.floor(v))) delete o[id]; }); if (!Object.keys(o).length) delete S.wa; } }
    o = S.wst; if (o === undefined) return; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete S.wst; return; } Object.keys(o).forEach(function (k) { // 只刪不搬：欄位順序變了，前後端比對會不一樣
      var t = Object.prototype.hasOwnProperty.call(Q.set, k) && Q.set[k], v = o[k]; if (k === 'o' && v && typeof v === 'object' && !Array.isArray(v)) { Object.keys(v).forEach(function (id) { var it = part(S, id), w = S.workers.filter(function (x) { return x.id === v[id]; })[0]; if (!it || C.fu[it.k].role !== 'wc' || !w || w.k !== 'cleaner') delete v[id]; }); if (!Object.keys(v).length) delete o.o; }
      else if (!t || typeof v !== 'number' || v !== Math.floor(v) || v < t[0] || v > t[1] || (v - t[0]) % t[2] || v === t[3]) delete o[k]; }); if (!Object.keys(o).length) delete S.wst;
  }
  function hyFit(S) { // 看不懂的清潔資料不要，不影響其他資料
    if (S.sp !== undefined && F.wc.sup) { var Q = F.wc.sup, sp = S.sp && typeof S.sp === 'object' ? S.sp : {}; S.sp = {}; Object.keys(Q.gift).forEach(function (k) { var v = sp[k]; if (k === 'aroma' && v === undefined) return; S.sp[k] = typeof v === 'number' && v >= 0 && v === Math.floor(v) ? Math.min(Q.max, v) : 0; }); [['wl', Q.cap], ['bn', 101]].forEach(function (m) { var o = S[m[0]]; if (o === undefined) return; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete S[m[0]]; return; } Object.keys(o).forEach(function (id) { var v = o[id], it = S.items.filter(function (q) { return q.id === id; })[0], r = it && C.fu[it.k].role; if (!(m[0] === 'wl' ? r === 'wc' || r === 'basin' : r === 'bin') || !(typeof v === 'number' && v >= 0 && v < m[1] && v === Math.floor(v))) delete o[id]; }); if (!Object.keys(o).length) delete S[m[0]]; }); }
    opFit(S); ['hy', 'hx'].forEach(function (k) { var o = S[k]; if (o === undefined) return; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete S[k]; return; } Object.keys(o).forEach(function (id) { var v = o[id], it = part(S, id); if (!it || (k === 'hx' ? v !== 1 || C.fu[it.k].role !== 'wc' : !(typeof v === 'number' && v >= 0 && v < 100 && v === Math.floor(v)))) delete o[id]; }); if (!Object.keys(o).length) delete S[k]; });
  }

  /* ---------- 出餐櫃（規則 22）：店裡有走得到的出餐櫃時，做好的餐點先端到櫃子，再由服務生送；沒有就和以前一樣。比賽不啟用 ----------
   * 訂單在櫃子上：st＝ready、o.ct＝哪一座、o.sl＝第幾格（從 0 開始）、o.r＝放上去的時間；還在設備上的是 o.eq。o.pri＝1 優先送。
   * 端去櫃子的工作沿用「製作 cook」的名稱，佇列裡的種類是 put；開始動手時用 j.ct、j.sl 預留格子，所以同一格不會有兩份，工作取消也會自動空出來。餐點端在手上時 st＝carry，不會同時出現在兩個地方。 */
  function PS(S) { return !S.race && F.pass && R.role(S, 'pass').length > 0; }
  function side(S, it, back) { // 背面給廚師放、正面給服務生拿；那一面走不到就共用另一面
    return R.memo(S, 'ps' + it.id + (back ? 1 : 0), function () { var e = R.entry(S), m = R.dist(S, e[0], e[1]), v = R.V[it.d], A = [[], []]; R.cells(it).forEach(function (c) { [1, -1].forEach(function (n, i) { var x = c[0] + v[0] * n, y = c[1] + v[1] * n; if (R.free(S, x, y) && m[y * S.W + x] >= 0) A[i].push([x, y]); }); }); return A[back ? 1 : 0].length ? A[back ? 1 : 0] : A[back ? 0 : 1]; });
  }
  function counters(S) { return !PS(S) ? [] : R.memo(S, 'pass', function () { return R.role(S, 'pass').filter(function (it) { return side(S, it, 0).length; }); }); }
  function onIt(S, id) { return Object.keys(S.orders).map(function (i) { return S.orders[i]; }).filter(function (o) { return o.ct === id; }); } // 放在這座櫃子上的訂單
  function gap(S, it) { var u = {}, i; onIt(S, it.id).forEach(function (o) { u[o.sl] = 1; }); S.jobs.forEach(function (j) { if (j.by && j.ct === it.id) u[j.sl] = 1; }); for (i = 0; i < hold(S, it); i++) if (!u[i]) return i; return -1; } // 第一個空格；-1＝滿了
  function open_(S) { return counters(S).filter(function (it) { return gap(S, it) >= 0; }); }
  function held_(S, id, k) { return S.jobs.some(function (j) { return j.by && j.o === id && (!k || j.k === k); }); } // 已經有人在處理這一份
  function canPut(S, o) { return !!o && o.st === 'ready' && !o.ct && !!o.eq && counters(S).length > 0 && !held_(S, o.id); }
  function cooks(S, o) { var r = C.md[o.dish].eq; return S.workers.some(function (w) { return w.k && w.k !== 'manager' && W.on(w) && !w.off[r] && C.job[w.k].can.indexOf(r) >= 0; }); } // 只有店長的店：店長什麼都要做，照原本的方式直接送比較快
  function direct(S, o) { return !!o.ct || !!o.sk || !counters(S).length || !cooks(S, o) || open_(S).length > 0 && S.now - (o.r || 0) >= F.pass.late; } // 服務生現在能不能送這一份：在櫃子上，或是沒有人能把它端到櫃子
  function steps(S, it) { var b = -1; ['oven', 'bar', 'stove'].forEach(function (r) { R.role(S, r).forEach(function (q) { R.spots(S, q).forEach(function (p) { var D = R.dist(S, p[0], p[1]); side(S, it, 1).forEach(function (c) { var d = D[c[1] * S.W + c[0]]; if (d >= 0 && (b < 0 || d < b)) b = d; }); }); }); }); return b; } // 離最近的設備幾步
  function passAt(S, id) { var o = PS(S) && S.orders[id]; return o && o.st === 'ready' && o.eq ? item(S, o.eq) : null; }
  function first(S, id, on) { var o = PS(S) && S.orders[id]; if (!o || !/^(new|cook|ready)$/.test(o.st)) return '這份餐點已經送出去了'; if (on === 1) o.pri = 1; else delete o.pri; return ''; }
  function passFit(S) { // 讀檔：格子不對的餐點換到別的空格，真的放不下就取消，不會憑空多出一份
    var u = {}; Object.keys(S.orders || {}).forEach(function (i) { var o = S.orders[i], it, k, n; if (o.ct === undefined) return; it = S.items.filter(function (q) { return q.id === o.ct; })[0]; n = it && C.fu[it.k].role === 'pass' ? hold(S, it) : 0; if (o.st === 'ready' && !o.eq && o.sl === Math.floor(o.sl) && o.sl >= 0 && o.sl < n && !u[o.ct + '/' + o.sl]) { u[o.ct + '/' + o.sl] = 1; return; }
      if (o.st === 'ready' && !o.eq) for (k = 0; k < n; k++) if (!u[o.ct + '/' + k] && !Object.keys(S.orders).some(function (q) { return S.orders[q].ct === o.ct && S.orders[q].sl === k; })) { o.sl = k; u[o.ct + '/' + k] = 1; return; } delete o.ct; delete o.sl; if (o.st === 'ready' && !o.eq) finish(S, o, 'fail'); });
    S.workers.forEach(function (w) { if (w.tray === undefined) return; var s = {}; s[w.carry] = 1; w.tray = (Array.isArray(w.tray) ? w.tray : []).filter(function (i) { var o = typeof i === 'string' && S.orders[i]; if (!o || o.st !== 'carry' || s[i]) return false; return s[i] = 1; }); if (!w.tray.length || !w.job) delete w.tray; }); purge(S);
  }
  /* ---------- 出餐櫃的設定、托盤（規則 25） ----------
   * S.pcs[櫃子編號]＝{ c 負責放餐的員工, w 負責取餐的員工, t 負責的餐桌, h＝0 不讓別人支援, m 出餐模式（1 同桌一起送、2 快沒耐心的先送；沒有＝先做好先送） }，沒設定就沒有這一筆。
   * 訂單 o.wt＝指定誰送、o.wa＝什麼時候指定的。員工 w.tray＝托盤上還沒送的其他訂單；手上正在送的那一份仍然是 w.carry，同一筆送餐工作送完一份再換下一份。 */
  function TW(S) { return PS(S) && F.pass.two || null; }
  function hold(S, it) { var f = C.fu[it.k]; return F.pass && F.pass.two && f.cap ? f.cap[E.gear(S, it.id) - 1] || f.hold : f.hold; } // 幾格
  function pc(S, id, k) { var o = S.pcs && S.pcs[id]; return o ? o[k] : undefined; }
  function able(w, k, eq) { return !!w && !!w.k && (k === 'w' ? ['serve'] : eq ? [eq] : ['oven', 'bar', 'stove']).some(function (t) { return C.job[w.k].can.indexOf(t) >= 0 && !w.off[t]; }); }
  function team(S, id, k, eq) { return (pc(S, id, k) || []).filter(function (i) { var w = W.get(S, i); return able(w, k, eq) && W.on(w) && !w.rest; }); } // 負責而且現在能做的人；一個都沒有就當作沒設定，才不會卡住
  function tabOf(S, o) { var g = G_(S, o.g), c = g && item(S, g.seat), t = c && R.tableOf(S, c); return t ? t.id : ''; }
  function rank(S, w, it, o) { // 這位員工能不能把這一份放到這座櫃子：-1 不行、0 負責這一桌、1 都可以、2 支援
    if (!TW(S)) return 1; var far = w.k && !(pc(S, it.id, 'h') !== 0 && S.now - (o.r || S.now) >= F.pass.two.help), L = team(S, it.id, 'c', C.md[o.dish].eq), t = tabOf(S, o); if (w.k && L.length && L.indexOf(w.id) < 0 && far) return -1; if ((pc(S, it.id, 't') || []).indexOf(t) >= 0) return 0;
    return pc(S, it.id, 't') && counters(S).some(function (q) { return (pc(S, q.id, 't') || []).indexOf(t) >= 0; }) ? far ? -1 : 2 : 1;
  }
  function spare_(S, w, o) { return open_(S).some(function (it) { return rank(S, w, it, o) >= 0; }); } // 有沒有放得下、也輪得到他放的櫃子
  function mayTake(S, w, o) { // 輪不輪得到這位員工送這一份；自己送不受限制
    var Q = TW(S), a, L; if (!Q || !w.k || o.wt === w.id) return true; a = o.wt && W.get(S, o.wt); if (able(a, 'w') && W.on(a) && S.now - Math.max(o.r || 0, o.wa || 0) < Q.want) return false; if (!o.ct) return true; L = team(S, o.ct, 'w'); return !L.length || L.indexOf(w.id) >= 0 || pc(S, o.ct, 'h') !== 0 && S.now - o.r >= Q.help;
  }
  function stayOn(S, o) { // 同桌一起送：同一桌還有餐點沒做好，先等一下；櫃子滿了就不等
    var Q = TW(S), t; if (!Q || !o.ct || o.pri || pc(S, o.ct, 'm') !== 1 || S.now - o.r >= Q.wait || gap(S, item(S, o.ct)) < 0) return false; t = tabOf(S, o); return !!t && Object.keys(S.orders).some(function (i) { var q = S.orders[i]; return q !== o && !q.ct && (/^(new|cook|ready)$/.test(q.st) || q.st === 'carry' && held_(S, i, 'put')) && tabOf(S, q) === t; });
  }
  function urge(S, w, o) { return (TW(S) && o.ct && pc(S, o.ct, 'm') !== 2 ? 100 - (S.now - o.r) : G_(S, o.g).pat) - (o.pri ? 1e4 : 0) - C.vip.rush(S, G_(S, o.g), S.now - o.t) * 1e3 - (TW(S) && o.wt === w.id ? 5e3 : 0); } // 越小越先送
  function tray(S, w) { var Q = TW(S), n = 1; if (!Q) return 1; if (!w.k) return Q.me; Q.tray.forEach(function (a) { if (w.lv >= a[0]) n = a[1]; }); return n; } // 一次最多端幾份
  function extra(S, w, o) { // 同一座櫃子上可以順便拿的：先同一桌，再來是附近的桌子
    var n = tray(S, w) - 1, t = tabOf(S, o), p, D, ar = C.area.custom(S, w), c = item(S, G_(S, o.g).seat); if (n < 1 || !o.ct || !t) return []; p = R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, item(S, t)).concat(R.spots(S, c))); if (!p) return []; D = R.dist(S, p[0], p[1]);
    return onIt(S, o.ct).map(function (q) { var u = tabOf(S, q), it = u && item(S, u), d = u === t ? -1 : 1e9, v; if (q === o || q.st !== 'ready' || !it || held_(S, q.id) || S.jobs.some(function (j) { return j.key === 'serve:' + q.id && j.want !== w.id; }) || !mayTake(S, w, q)) return null; if (d > 0) { R.spots(S, it).forEach(function (s) { var x = D[s[1] * S.W + s[0]]; if (x >= 0 && x < d) d = x; }); if (d > F.pass.two.near || w.k && stayOn(S, q)) return null; }
      if (ar && q.wt !== w.id) { v = C.area.tier(S, w, 'serve', it); if (!C.area.may(w, v, S.now - q.r)) return null; } return [d, q.pri ? 0 : 1, u, q.r, q]; }).filter(Boolean).sort(function (a, b) { return a[0] - b[0] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0) || a[1] - b[1] || a[3] - b[3] || (a[4].id < b[4].id ? -1 : 1); }).slice(0, n).map(function (a) { return a[4]; });
  }
  function lift(S, o) { delete o.sk; delete o.si; delete o.ct; delete o.sl; delete o.wt; delete o.wa; o.st = 'carry'; }
  function wrapUp(S, w, j) { // 送餐結束：手上有要放回去的成品（規則 39），走去倉庫取貨點放好；沒有就收工
    var p; if (!w.box || !w.box.length) return done(S, w); delete w.tray; w.carry = ''; j.k = 'haul'; j.o = ''; j.ref = 'back'; j.key = 'haul:back-' + j.id; w.hl = 1; w.step = 1; w.st = 'go'; w.t = 0; w.tx = null; p = C.shop.depot(S); if (!go(S, w, p[0], p[1])) done(S, w);
  }
  function toTable(S, w, o) { var it = item(S, G_(S, o.g).seat), at = [Math.round(w.x), Math.round(w.y)], p = R.near(S, at[0], at[1], R.spots(S, R.tableOf(S, it)).concat(R.spots(S, it))) || at; w.step = 1; w.st = 'go'; w.tx = null; go(S, w, p[0], p[1]); }
  function onward(S, w, j) { // 托盤上還有：同一筆工作換成下一份；沒有就回傳 false
    while (w.tray) { var id = w.tray.shift(), o = S.orders[id]; if (!w.tray.length) delete w.tray; if (!o || o.st !== 'carry') continue; j.ref = j.o = id; j.key = 'serve:' + id; w.carry = id; toTable(S, w, o); return true; } return false;
  }
  function purge(S) { // 不在了的櫃子、員工、餐桌從設定拿掉。只刪不搬：欄位順序變了，前後端比對會不一樣
    var P = S.pcs; if (P === undefined) return; if (!P || typeof P !== 'object' || Array.isArray(P)) { delete S.pcs; return; } var its = {}; S.items.forEach(function (it) { its[it.id] = C.fu[it.k].role; });
    Object.keys(P).forEach(function (id) { var o = P[id]; if (its[id] !== 'pass' || !o || typeof o !== 'object' || Array.isArray(o)) { delete P[id]; return; } Object.keys(o).forEach(function (k) { var L = o[k], i, s = {}; if (k === 'h' ? L === 0 : k === 'm' ? L === 1 || L === 2 : false) return; if (!/^[cwt]$/.test(k) || !Array.isArray(L)) { delete o[k]; return; } for (i = 0; i < L.length; i++) if (typeof L[i] !== 'string' || s['#' + L[i]] || (k === 't' ? its[L[i]] !== 'table' : !job_(W.get(S, L[i]), k))) L.splice(i--, 1); else s['#' + L[i]] = 1; if (!L.length) delete o[k]; }); if (!Object.keys(o).length) delete P[id]; }); if (!Object.keys(P).length) delete S.pcs;
  }
  function job_(w, k) { return !!w && (k === 'w' ? ['serve'] : ['oven', 'bar', 'stove']).some(function (t) { return C.job[w.k].can.indexOf(t) >= 0; }); } // 這個職業會不會做
  function edit(S, op, id, v) {
    if (!F.pass || !F.pass.two) return '雲端還沒更新，暫時不能使用'; var BAD = '不正確的動作', o, w, it, L, i;
    if (op === 'who') { o = Object.prototype.hasOwnProperty.call(S.orders, id) && S.orders[id]; if (!o || !/^(new|cook|ready)$/.test(o.st)) return '這份餐點已經送出去了'; if (v === '') { delete o.wt; delete o.wa; return ''; } w = typeof v === 'string' && W.get(S, v); if (!job_(w, 'w')) return BAD; if (!W.on(w) || w.off.serve) return w.name + '現在不能送餐'; o.wt = w.id; o.wa = S.now; return ''; }
    it = S.items.filter(function (q) { return q.id === id; })[0]; if (!it || C.fu[it.k].role !== 'pass') return '找不到這座出餐櫃'; if (op === 'clear') { if (S.pcs) { delete S.pcs[id]; if (!Object.keys(S.pcs).length) delete S.pcs; } return ''; }
    if (op === 'mode' ? v !== 0 && v !== 1 && v !== 2 : op === 'help' ? v !== 0 && v !== 1 : !/^[cwt]$/.test(op) || typeof v !== 'string' || (op === 't' ? !S.items.some(function (q) { return q.id === v && C.fu[q.k].role === 'table'; }) : !job_(W.get(S, v), op))) return BAD;
    S.pcs = S.pcs || {}; o = S.pcs[id] = S.pcs[id] || {}; if (op === 'mode') { if (v) o.m = v; else delete o.m; } else if (op === 'help') { if (v) delete o.h; else o.h = 0; } else { L = o[op] = o[op] || []; i = L.indexOf(v); if (i < 0) L.push(v); else L.splice(i, 1); } purge(S); return '';
  }

  /* ---------- 走路 ---------- */
  function go(S, a, x, y) { // 從目前所在（或正要踏上）的格子出發
    if (a.tx === x && a.ty === y) return true; var c = a.p && a.p.length ? a.p[0] : [Math.round(a.x), Math.round(a.y)], p = R.path(S, c[0], c[1], x, y); if (!p) return false;
    a.p = a.p && a.p.length ? [c].concat(p) : p; a.tx = x; a.ty = y; return true;
  }
  function walk(a, v, dt) { // 走到了＝true
    var left = v * dt; while (a.p && a.p.length) { var t = a.p[0], dx = t[0] - a.x, need; if (R.floor(t[0]) !== R.floor(a.x)) { need = F.floors.climb - (a.up || 0); if (left < need) { a.up = (a.up || 0) + left; return false; } left -= need; delete a.up; a.x = t[0]; a.y = t[1]; a.p.shift(); continue; } if (a.up) delete a.up; /* 走樓梯：花的時間和走 climb 格一樣 */ var dy = t[1] - a.y, d = Math.abs(dx) + Math.abs(dy); if (d > 1e-6) a.d = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 0 : 2 : dy > 0 ? 1 : 3; if (d > left) { a.x += dx / d * left; a.y += dy / d * left; return false; } a.x = t[0]; a.y = t[1]; left -= d; a.p.shift(); } return true;
  }
  function face(a, x, y) { var dx = x - a.x, dy = y - a.y; a.d = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 0 : 2 : dy > 0 ? 1 : 3; }

  /* ---------- 庫存與菜單 ---------- */
  function reserved(S) { var u = {}; Object.keys(S.orders).forEach(function (i) { var o = S.orders[i]; if (o.st === 'new') Object.keys(C.md[o.dish].use).forEach(function (k) { u[k] = (u[k] || 0) + C.md[o.dish].use[k]; }); }); return u; }
  function canMake(S, id, res) { var u = C.dish[id].use; res = res || reserved(S); return Object.keys(u).every(function (k) { return E.have(S, k) - (res[k] || 0) >= u[k]; }); }
  function servings(S, id) { var u = C.dish[id].use, r = reserved(S); return Math.max(0, Math.min.apply(null, Object.keys(u).map(function (k) { return Math.floor((E.have(S, k) - (r[k] || 0)) / u[k]); }))); }
  function menu(S) { return !C.biz.food(S) ? [] : S.menu.filter(function (k) { return C.dish[k] && S.lv >= C.dish[k].lv && R.role(S, C.dish[k].eq).length && !C.sw.off(S, 'make', k) && C.stk.mode(S, k) !== 2; }); }
  function offer(S, res) { var L = menu(S), on = C.stk.on(S) && C.biz.food(S); return (on ? S.menu : L).filter(function (k) { return on && C.stk.any(S, k) || (!on || L.indexOf(k) >= 0) && canMake(S, k, res); }); } // 客人現在點得到的：有成品可以供餐，或是現在做得出來
  // 沒有設備、設定成不製作的料理不會出現在菜單上

  /* ---------- 客流與滿意度 ---------- */
  function cleanScore(S) { return Math.max(0, 100 - (F.rep && !C.biz.food(S) ? [] : R.role(S, 'table')).filter(function (t) { return S.dirty[t.id]; }).length * F.clean.table - S.spots.filter(function (s) { return !s.w; }).length * F.clean.spot); }
  function decorScore(S) { return Math.min(100, Math.round(E.deco(S) / (F.decor.base + F.decor.perLv * S.lv) * 100)); }
  function speedScore(wait, sec) { return Math.max(0, Math.min(100, 100 - (wait - sec - F.speed.free) / F.speed.span * 100)); }
  function satisfy(S, o, wait) { var w = F.weight, p = { food: F.quality[o.q][3], speed: speedScore(wait, C.md[o.dish].sec), decor: decorScore(S), clean: cleanScore(S) }; p.all = Math.round(p.food * w.food + p.speed * w.speed + p.decor * w.decor + p.clean * w.clean); return p; }
  function perMin(S) { if (!C.biz.food(S)) return 0; var t = F.traffic, r = t.rateMin + (t.rateMax - t.rateMin) * (S.rate - 1) / 4; return Math.min(t.maxPerMin, R.seats(S).length * t.perSeat * r * Math.min(t.lvMax, 1 + (S.lv - 1) * t.lv) * (S.boost || 1) * (S.day.ev ? S.day.ev.guest : 1)); }
  function rate(S, sat) { C.land.rated(S, sat); S.day.s.sat += sat; S.day.s.satN++; S.rate = Math.max(1, Math.min(5, S.rate + (1 + sat / 25 - S.rate) * F.rateStep)); }

  /* ---------- 訂單：終點只有一個入口 ---------- */
  function finish(S, o, st) {
    if (!o || END[o.st]) return false; var s = S.day.s;
    if (st === 'cancel' && o.st !== 'new') st = 'fail'; if (st !== 'paid' && C.stk.back(S, o)) o.cost = 0;
    if (st === 'paid') { var v = worth(S, o); if (o.st !== 'served' || !E.post(S, 'pay-' + o.id, 'sale', v, o.dish)) return false; o.got = v; C.vip.paid(S, o, v); C.land.earn(S, v); C.reg.spend(S, o.g, v); s.inc += v; s.ing += o.cost; s.sold++; S.tot.sold++; C.rep.dish(S, o, v); C.sw.note(S, o.dish, 0); C.event.sold(S, o.dish); }
    else { s.fail++; s.waste += o.cost; C.rep.add(S, 'cafe', 'w', o.cost); }
    if (o.dw) { var dg = o.st === 'served' && G_(S, o.g), dc = dg && item(S, dg.seat), dt = dc && R.tableOf(S, dc); D_.eaten(S, o, dt ? dt.id : ''); if (dt) S.dirty[dt.id] = 1; }
    o.st = st; if (o.eq && S.eq[o.eq] && S.eq[o.eq].o === o.id) delete S.eq[o.eq];
    S.jobs = S.jobs.filter(function (j) { return j.o !== o.id || j.by; }); delete S.orders[o.id]; return true;
  }
  function worth(S, o) { return Math.round(o.price * F.quality[o.q][2] * (S.day.ev ? S.day.ev.inc : 1) * (o.vf ? 1 + o.vf / 100 : 1)); }
  function bills(S, g) { return (g.tab || []).concat(g.o || []).map(function (i) { return S.orders[i]; }).filter(Boolean); } // 這位客人還沒付錢的訂單
  function newOrder(S, g, want) {
    var L = offer(S, reserved(S)), like = C.guest[g.k].like; if (!L.length) return null;
    var k = want || C.mind.usual(S, g, L) || pick(S, L, function (x) { return C.md[x].cat === like ? 2 : 1; }), o = { id: 'o' + S.day.no + '-' + (++S.seq), g: g.id, dish: k, price: C.md[k].price, cost: 0, st: 'new', q: 0, t: S.now, eq: '' }; if (g.vf) o.vf = g.vf; S.orders[o.id] = o; g.o = o.id; C.stk.claim(S, o); return o;
  }

  /* ---------- 客人 ---------- */
  function spawn(S) {
    var L = Object.keys(C.guest).filter(function (k) { return S.lv >= C.guest[k].lv; }), k = pick(S, L, function (x) { return C.guest[x].w; }), pat = F.guest.patience * C.guest[k].pat * (0.85 + rnd(S) * 0.3);
    var g = { id: 'g' + (++S.seq), k: k, x: R.entry(S)[0] - 1, y: S.door, d: 0, p: [R.entry(S)], tx: R.entry(S)[0], ty: S.door, st: 'enter', t: 0, pat: pat, max: pat, seat: '', o: '', sat: 0 }; S.guests.push(g); S.day.s.guests++; C.reg.come(S, g); ev('in', g);
  }
  function seatFree(S) { var used = {}; S.guests.forEach(function (g) { if (g.seat) used[g.seat] = 1; }); return R.seats(S).filter(function (c) { return !used[c.id] && !S.dirty[R.tableOf(S, c).id]; }); }
  function setPat(g, m) { g.max = g.max0 = g.max0 || g.max; g.max *= m; g.pat = g.max; }
  function standBy(S, g, cx, cy, i, avoid) { // 排隊：離 (cx, cy) 第 i 近的空格
    var L = R.memo(S, 'q' + cx + ',' + cy, function () { var m = R.dist(S, cx, cy), L = []; for (var k = 0; k < m.length; k++) if (m[k] > 0 && !avoid[k]) L.push([m[k], k]); return L.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); }); if (!L.length) return; var c = L[Math.min(i, L.length - 1)][1]; go(S, g, c % S.W, Math.floor(c / S.W));
  }
  function avoid(S) { return R.memo(S, 'avoid', function () { return avoid_(S); }); }
  function avoid_(S) { var a = {}, e = R.entry(S); a[e[1] * S.W + e[0]] = 1; ['oven', 'bar', 'stove', 'register'].forEach(function (r) { R.role(S, r).forEach(function (it) { R.spots(S, it).concat(r === 'register' ? R.staffSpots(S, it).slice(0, 1) : []).forEach(function (p) { a[p[1] * S.W + p[0]] = 1; }); }); }); ['stair', 'wc', 'basin', 'pass', 'sink', 'back', 'ware', 'micro', 'self'].forEach(function (r) { R.role(S, r).forEach(function (it) { R.spots(S, it).forEach(function (p) { a[p[1] * S.W + p[0]] = 1; }); }); }); if (F.queue) { var q = R.lines(S); Object.keys(q).forEach(function (k) { q[k].forEach(function (p) { a[p[1] * S.W + p[0]] = 1; }); }); } R.wcLine(S).forEach(function (p) { a[p[1] * S.W + p[0]] = 1; }); return a; }
  function off(S, g) { if (g.seat) { var c = item(S, g.seat); if (c) { if (g.ate) { var t = R.tableOf(S, c); if (t) S.dirty[t.id] = 1; } stand(S, g, c); } g.seat = ''; } } // 真的不坐了：空出座位，吃過的桌子要清
  function leave(S, g, st, say) {
    C.want.quit(S, g); review(S, g); bills(S, g).forEach(function (o) { finish(S, o, 'cancel'); }); delete g.tab; C.shop.back(S, g); C.line.out(S, g); g.st = st; g.t = 0; g.say = say || ''; if (g.wc) g.wc = ''; S.payq = S.payq.filter(function (i) { return i !== g.id; }); unline(S, g); delete g.rt; off(S, g);
    if (st === 'angry') { rate(S, F.angry); ev('angry', g); } var e = R.entry(S); g.tx = null; if (!go(S, g, e[0], e[1])) { g.p = []; } g.out = 0;
  }
  function sit(S, g) { var c = item(S, g.seat); g.x = c.x; g.y = c.y; g.d = c.d; g.p = []; g.sit = 1; g.tx = null; }
  function stand(S, g, c) { var L = R.spots(S, c), e = R.entry(S), p = R.near(S, e[0], e[1], L); if (p && g.sit) { g.x = p[0]; g.y = p[1]; g.p = []; g.sit = 0; } } // 從椅子站起來
  function takeSeat(S, g) {
    var L = C.vip.fit(S, g, seatFree(S)), at = R.here(S, g); if (!L.length) return false; var b = null, bd = 1e9, bp = null;
    L.forEach(function (c) { var p = R.near(S, at[0], at[1], R.spots(S, c)); if (!p) return; var d = R.dist(S, p[0], p[1])[at[1] * S.W + at[0]] + rnd(S) * 3; if (d < bd) { bd = d; b = c; bp = p; } });
    if (!b) return false; if (F.rev && g.st === 'wait' && (g.qn ? g.wt : g.t) > F.rev.seat) note(S, g, 's', '', g.t); C.mind.heal(S, g, 'T'); g.seat = b.id; C.vip.take(S, g, b); g.st = 'seat'; go(S, g, bp[0], bp[1]); return true;
  }
  function guest(S, g, dt, qi, av) {
    var v = F.guest.speed, o; g.t += dt; if (F.rev && g.st === 'enter' && !g.ev && !S.race) { g.ev = []; C.mind.begin(S, g); } if (g.buy && C.shop.guest(S, g, dt, qi, av)) return;
    if (F.wc.line && g.tn === undefined && g.st === 'enter' && R.role(S, 'wc').length) g.tn = rnd(S) < F.wc.rate ? 1 + Math.floor(rnd(S) * 3) : 0; // 這次來店什麼時候會想去洗手間：1 等餐、2 用餐後、3 付完錢、0 不去
    if (g.cd !== undefined) { C.line.late(S, g); if (g.cd === undefined && g.st !== 'seat' && g.st !== 'wait') return; }
    if (g.st === 'enter') { if (C.line.on(S)) { if (walk(g, v, dt)) C.line.come(S, g); } else if (walk(g, v, dt) && !takeSeat(S, g)) { if (S.guests.filter(function (x) { return x.st === 'wait'; }).length >= F.traffic.wait) return leave(S, g, 'leave', C.say.bad[2]); g.st = 'wait'; g.t = 0; setPat(g, F.guest.seatPat); } }
    else if (g.st === 'wait' && g.qn) { if (C.line.step(S, g, dt, av, qi)) return; C.mind.half(S, g, 'T'); if ((g.pat -= dt * C.line.rate(S, g)) <= 0) leave(S, g, 'angry', C.say.bad[0]); }
    else if (g.st === 'wait') { if (!qi.w || C.vip.on(S)) { if (takeSeat(S, g)) return; } var e = R.entry(S); standBy(S, g, e[0], e[1], qi.w++, av); walk(g, v, dt); C.mind.half(S, g, 'T'); if ((g.pat -= dt) <= 0) leave(S, g, 'angry', C.say.bad[0]); }
    else if (g.st === 'seat') { if (walk(g, v, dt)) { sit(S, g); if (F.mind && C.fu[item(S, g.seat).k].deco >= F.mind.seat) C.mind.hit(S, g, 'S'); C.vip.sit(S, g); g.st = 'think'; g.t = 0; g.wait = between(S, F.guest.think); } }
    else if (g.st === 'think') { if (g.t >= g.wait) { if (!newOrder(S, g)) { S.day.s.out = (S.day.s.out || 0) + 1; return leave(S, g, 'angry', C.say.sold[0]); } stay(S, g); g.st = 'food'; g.t = 0; setPat(g, 1); ev('order', g); } }
    else if (g.st === 'food') { if (g.tn && g.t >= F.wc.line.wait && trip(S, g, 1, { st: 'food', t: g.t })) return; g.pat -= dt; C.mind.half(S, g, 'W'); if (g.tab && g.tab.length) { o = S.orders[g.o]; if (g.pat <= 0 || C.mind.giveUp(S, g, o) || S.day.st !== 'open' && o && o.st === 'new') { finish(S, o, 'cancel'); g.o = ''; rise(S, g); } } else if (g.pat <= 0 || C.mind.giveUp(S, g, S.orders[g.o])) leave(S, g, 'angry', C.say.bad[0]); }
    else if (g.st === 'eat') { if (g.t >= g.wait) { if (!g.m || !F.more) return rise(S, g); g.ate = 1; g.tab = (g.tab || []).concat([g.o]); g.o = ''; g.st = 'rest'; g.t = 0; g.wait = between(S, F.more.ev); } }
    else if (g.st === 'rest') { // 休息：該走了就結帳，不然每隔一陣子考慮要不要加點
      if (!F.more || S.day.st !== 'open' || F.mind && g[C.mind.key()] < F.mind.bye || S.now >= g.m.end || g.tab.length >= g.m.mx || !g.m.long && S.guests.some(function (x) { return x.st === 'wait'; })) return rise(S, g); if (g.tn && trip(S, g, 2, { st: 'rest', w: g.wait })) return; if (g.t < g.wait) return;
      if (rnd(S) >= F.more.p * C.mind.again(g)) { g.t = 0; g.wait = between(S, F.more.ev); return; } o = choose(S, g); if (!o) return rise(S, g); g.wd = o; g.st = 'call'; g.t = 0; ev('call', g);
    }
    else if (g.st === 'call') { if (!F.more || !g.busy && (g.t >= F.more.pat || S.day.st !== 'open')) { if (F.more && S.day.st === 'open') { g.sat = Math.max(0, g.sat - F.more.cut); note(S, g, 'c', g.at, g.t); C.want.add(S, g.wd, 8, 1); } rise(S, g); } } // 沒有人來點餐：不點了，去結帳
    else if (g.st === 'busw' || g.st === 'bus') C.bus.step(S, g, dt, av); // 自己收碗盤（規則 50）
    else if (g.st === 'pay') {
      var rg = regOf(S, g), i = S.payq.filter(function (x) { return S.regOf[x] === rg.id; }).indexOf(g.id), f = R.spots(S, rg)[0], ql = F.queue ? R.lines(S)[rg.id] : null, qn = ql ? ql.length : 1, at;
      if (ql && i < qn) go(S, g, ql[i][0], ql[i][1]); else if (!i) go(S, g, f[0], f[1]); else standBy(S, g, ql ? ql[qn - 1][0] : f[0], ql ? ql[qn - 1][1] : f[1], i - qn, av); at = walk(g, v, dt); g.ready = at && !i ? rg.id : ''; if (g.ready) face(g, rg.x, rg.y); else if (at && ql && i < qn) face(g, ql[i - 1][0], ql[i - 1][1]); // 隊伍：第 i 位站第 i 格，前面的人結完帳就往前走一格；排滿了在隊伍後面等
      if (C.fu[rg.k].role === 'self') { g.busy = g.ready ? 1 : 0; if (g.ready) { g.sp = Math.round(((g.sp || 0) + dt) * 10) / 10; if (g.sp >= C.conv.scan(S, g, rg.id)) { delete g.sp; ring(S, g); } return; } } // 自助結帳：客人自己掃描，不用店員
      C.mind.half(S, g, 'Q'); if (!g.busy && (g.pat -= dt) <= 0) leave(S, g, 'angry', C.say.bad[1]);
    }
    else if (g.st === 'review') { if (g.t >= F.guest.review && !(F.wc.line ? trip(S, g, 3, { st: 'leave' }) : S.day.st === 'open' && R.role(S, 'wc').length && rnd(S) < F.wc.rate && visit(S, g, 'wc', 'toilet'))) leave(S, g, 'leave', ''); }
    else if (g.st === 'wq') { // 排隊：輪到了而且有空的才登記，登記完再走過去
      var wi = (S.wcq || []).indexOf(g.id), wl = R.wcLine(S), ws = wl[Math.min(wi, wl.length - 1)]; if (wi < 0 || !ws) return resume(S, g); if (!wi && visit(S, g, 'wc', 'toilet')) return unline(S, g); go(S, g, ws[0], ws[1]); if (walk(g, v, dt)) { if (wi && wi < wl.length) face(g, wl[wi - 1][0], wl[wi - 1][1]); } if (HY(S) && R.role(S, 'wc').some(function (it) { return scrubbing(S, it.id); })) return; if ((g.wp -= dt) <= 0) { var w0 = R.role(S, 'wc')[0]; note(S, g, 't', w0 && w0.id, F.wc.line.pat); unline(S, g); resume(S, g); }
    }
    else if (g.st === 'bq') { // 洗手台客滿：在附近等一下，等不到就不洗了
      if (visit(S, g, 'basin', 'basin')) return; var bs = R.role(S, 'basin')[0], bp = bs && R.spots(S, bs)[0]; if (!bp || g.t >= F.wc.line.sink) return resume(S, g); standBy(S, g, bp[0], bp[1], S.guests.filter(function (x) { return x.st === 'bq'; }).indexOf(g), av); walk(g, v, dt);
    }
    else if (g.st === 'back') { if (!walk(g, v, dt)) return; o = S.orders[g.o]; if (g.rt.st === 'rest' && item(S, g.seat)) { sit(S, g); g.st = 'rest'; g.t = 0; g.wait = g.rt.w; delete g.rt; return; } if (!o || !item(S, g.seat)) return leave(S, g, 'leave', ''); sit(S, g); if (o.st === 'served') { g.st = 'eat'; g.t = 0; g.wait = between(S, F.guest.eat); } else { g.st = 'food'; g.t = g.rt.t || 0; } delete g.rt; }
    else if (g.wc && !item(S, g.wc)) resume(S, g);
    else if (g.st === 'toilet' || g.st === 'basin') { if (walk(g, v, dt)) { var w = item(S, g.wc), b = g.st === 'basin', c = w.x + C.fuSize(w.k, w.d)[0] - 1, q = w.y + C.fuSize(w.k, w.d)[1] - 1; face(g, Math.max(w.x, Math.min(c, g.x)), Math.max(w.y, Math.min(q, g.y))); g.st = b ? 'wash' : 'wc'; g.t = 0; g.wait = between(S, b ? (F.wc.line || F.wc).wash : (F.wc.line || F.wc).use); } }
    else if (g.st === 'wc') { if (g.t >= g.wait && HY(S)) { look(S, g); soil(S, g.wc, F.wc.hy.use); spend(S, g.wc); litter(S, g.wc); } if (g.t >= g.wait && !visit(S, g, 'basin', 'basin')) { if (F.wc.line && R.role(S, 'basin').length) { g.wc = ''; g.st = 'bq'; g.t = 0; } else resume(S, g); } }
    else if (g.st === 'wash') { if (g.t >= g.wait) { if (HY(S)) { look(S, g, 1); soil(S, g.wc, F.wc.hy.wash); spend(S, g.wc); if (rnd(S) < F.wc.hy.drop) spot(S, item(S, g.wc), 1); } resume(S, g); } }
    else if (walk(g, v, dt)) { if (g.out) return void (g.gone = 1); g.out = 1; g.p = [[R.entry(S)[0] - 1, S.door]]; }
  }
  function stay(S, g) { // 第一次點餐時決定這次來店坐多久、最多點幾份、預算多少
    var Q = F.more; if (!Q || S.race) return; g.m = { end: Math.round((S.now + between(S, Q.stay)) * 10) / 10, mx: Q.max[g.k] || 2, bud: Math.round(S.orders[g.o].price * between(S, Q.bud)), long: rnd(S) < Q.long ? 1 : 0 };
  }
  function kind(k) { var c = C.md[k].cat; return c === 'drink' || c === 'sweet' ? c : 'other'; }
  function choose(S, g) { // 想加點什麼：買得起、現在做得出來的；剛喝完飲料可能續同一杯。沒有就回傳空字串
    var Q = F.more, left = g.m.bud - bills(S, g).reduce(function (s, o) { return s + o.price; }, 0), L = offer(S, reserved(S)).filter(function (k) { return C.md[k].price <= left; }), last = S.orders[g.tab[g.tab.length - 1]], by = {}, like = C.guest[g.k].like, t; if (!L.length) return '';
    if (last && kind(last.dish) === 'drink' && L.indexOf(last.dish) >= 0 && rnd(S) < Q.again) return last.dish; L.forEach(function (k) { (by[kind(k)] = by[kind(k)] || []).push(k); }); t = pick(S, Object.keys(by), function (c) { return Q.cat[c]; }); return pick(S, by[t], function (k) { return C.md[k].cat === like ? 2 : 1; });
  }
  function rise(S, g) { var ch = item(S, g.seat), tb = R.tableOf(S, ch), bu = C.bus.ask(S, g, tb); if (bu < 0) return; g.ate = 1; if (g.busy) g.busy = 0; delete g.wd; if (!bu) { S.dirty[tb.id] = 1; bills(S, g).forEach(function (o) { if (o.st === 'served') D_.eaten(S, o, tb.id); }); } stand(S, g, ch); g.seat = ''; if (!bu) after(S, g); if (rnd(S) < F.clean.trash) spot(S, ch); } // 吃飽了：空出座位去結帳
  function after(S, g) { if (!trip(S, g, 2, { st: 'pay' })) toPay(S, g); } // 離開座位以後：洗手間或結帳
  function toPay(S, g) { g.st = 'pay'; g.t = 0; setPat(g, F.guest.payPat); S.payq.push(g.id); }
  function unline(S, g) { if (!S.wcq) return; S.wcq = S.wcq.filter(function (i) { return i !== g.id; }); if (!S.wcq.length) delete S.wcq; }
  /* 想去洗手間：有空的就直接去，沒有就排隊；隊伍滿了過一會兒再試。at＝現在是哪個時機，rt＝去完要接著做的事。座位、餐點、購物籃都留著 */
  function trip(S, g, at, rt) {
    var Q = F.wc.line, h, L; if (!Q || !g.tn || at < g.tn || S.day.st !== 'open' || S.now < (g.ta || 0)) return false; h = R.here(S, g); if (g.sit) { L = item(S, g.seat); h = R.entry(S); h = L && R.near(S, h[0], h[1], R.spots(S, L)); if (!h) return false; } if (!R.role(S, 'wc').some(function (it) { return !(HY(S) && shut(S, it.id)) && R.near(S, h[0], h[1], R.spots(S, it)); })) { g.tn = 0; return false; }
    L = S.wcq || []; var open = !L.length && R.role(S, 'wc').some(function (it) { return !S.guests.some(function (x) { return x.wc === it.id; }) && !block(S, it.id) && R.near(S, h[0], h[1], R.spots(S, it)); }); if (!open && L.length >= R.wcLine(S).length) { g.ta = S.now + Q.again; return false; }
    g.tn = 0; g.rt = rt; if (g.sit) { stand(S, g, item(S, g.seat)); } g.p = []; g.tx = null; g.t = 0; if (open && visit(S, g, 'wc', 'toilet')) return true; g.wp = Q.pat; g.st = 'wq'; S.wcq = L.concat([g.id]); return true;
  }
  function resume(S, g) { // 回去做原本的事
    if (g.wj) judge(S, g); var r = g.rt, c, p, h; g.wc = ''; g.t = 0; delete g.wp; g.tx = null; if (!r || r.st === 'leave') return leave(S, g, 'leave', ''); if (r.st === 'food' || r.st === 'rest') { c = item(S, g.seat); h = R.here(S, g); p = c && R.near(S, h[0], h[1], R.spots(S, c)); if (!p) return leave(S, g, 'leave', ''); g.st = 'back'; go(S, g, p[0], p[1]); return; } delete g.rt; if (r.st === 'pay') toPay(S, g); else g.st = r.st;
  }
  function visit(S, g, r, st) { // 去最近的一間空的洗手間（或洗手台）；沒有就回傳 false
    var at = R.here(S, g), b = null, bd = 1e9, bp = null; R.role(S, r).forEach(function (it) { if (S.guests.some(function (x) { return x !== g && x.wc === it.id; }) || block(S, it.id)) return; var p = R.near(S, at[0], at[1], R.spots(S, it)), d = p ? R.dist(S, p[0], p[1])[at[1] * S.W + at[0]] : -1; if (d >= 0 && d < bd) { bd = d; b = it; bp = p; } });
    if (!b) return false; g.wc = b.id; g.st = st; g.t = 0; go(S, g, bp[0], bp[1]); return true;
  }
  function regOf(S, g) { S.regOf = S.regOf || {}; var L = C.cake.desks(S, g), k = S.regOf[g.id]; if (k && item(S, k)) return item(S, k); var n = function (r) { return S.payq.filter(function (x) { return S.regOf[x] === r.id; }).length; }, full = function (r) { return F.queue && n(r) >= R.lines(S)[r.id].length ? 1 : 0; }; k = L.slice().sort(function (a, b) { return full(a) - full(b) || n(a) - n(b); })[0]; S.regOf[g.id] = k.id; return k; }
  function spot(S, c, w) { // 地上的髒汙：椅子附近的空格
    var L = R.spots(S, c).filter(function (p) { return !S.spots.some(function (s) { return s.x === p[0] && s.y === p[1]; }); }); if (L.length) { var p = L[Math.floor(rnd(S) * L.length)]; S.spots.push({ id: 's' + (++S.seq), x: p[0], y: p[1] }); if (w) S.spots[S.spots.length - 1].w = 1; }
  }

  /* ---------- 工作佇列：同一個目標只會有一筆工作，也只會有一個人處理 ---------- */
  function addJob(S, k, ref, by) {
    var key = k + ':' + ref, had = S.jobs.filter(function (j) { return j.key === key; })[0], hw = had && had.want !== by && W.get(S, had.want); if (had) return hw ? C.job[hw.k].name + hw.name + '正在處理' : '已經在處理了'; if (S.jobs.filter(function (j) { return j.want === by; }).length >= F.worker.queue) return '手上的工作太多了';
    var o = S.orders[ref]; if (k === 'serve' && o && o.st === 'carry' && held_(S, ref, 'put')) return '正在端去出餐櫃，放好就可以送了';
    if (k === 'cook' && (!o || o.st !== 'new' && !canPut(S, o)) || k === 'serve' && (o ? o.st !== 'ready' : !(G_(S, ref) && G_(S, ref).st === 'call')) || k === 'clean' && !S.dirty[ref] && !(HY(S) && lvl(S, ref) < 100 && part(S, ref)) && !canSupply(S, ref) && !canEmpty(S, ref) && !D_.can(S, ref) || k === 'sweep' && !S.spots.some(function (s) { return s.id === ref; }) || k === 'pay' && !(G_(S, ref) && G_(S, ref).st === 'pay' && !C.conv.self(S, G_(S, ref))) || k === 'fill' && !C.shop.lack(S, ref).length && !C.shop.canHaul(S, ref) || k === 'batch' && !C.shop.canBatch(S, ref) || k === 'slice' && !C.cake.can(S, ref) || k === 'tray' && !C.shop.ready(S, ref)) return '現在不需要這個工作';
    if (k === 'cook' && C.slice(o.dish)) return '切片賣完了，到蛋糕裝飾台切'; if (k === 'cook' && o.st === 'new' && D_.miss(S, o)) return '缺少乾淨的' + F.ware.list[D_.miss(S, o)][0] + '，洗好就能做'; if (k === 'serve' && o && o.sk && D_.miss(S, o)) return '缺少乾淨的' + F.ware.list[D_.miss(S, o)][0] + '，洗好就能送'; if (k === 'clean' && S.dirty[ref] && D_.full(S, ref)) return '髒餐具回收櫃滿了，先去洗碗';
    if (k === 'serve' && !o) k = 'ask'; // 桌邊點餐：和送餐是同一種工作，對象是客人（合作模式的安全規則只認得原本的工作名稱）
    if (k === 'clean' && !S.dirty[ref]) k = D_.can(S, ref) ? 'wash' : canSupply(S, ref) ? 'supply' : canEmpty(S, ref) ? 'empty' : 'scrub'; else if (k === 'sweep' && HY(S) && wet(S, ref)) k = 'mop';
    if (k === 'fill' && C.shop.canHaul(S, ref)) k = 'haul'; // 搬接收區的貨：和補貨是同一種工作
    if (k === 'cook' && o.st === 'ready') k = 'put'; // 端去出餐櫃：和製作是同一種工作
    S.jobs.push({ id: 'j' + (++S.seq), key: key, k: k, ref: ref, o: k === 'cook' || k === 'serve' || k === 'put' ? ref : '', want: by, by: '' }); return '';
  }
  function freeEq(S, role) { return R.role(S, role).filter(function (q) { return !S.eq[q.id] && !S.jobs.some(function (x) { return x.by && x.eq === q.id; }); }); }
  function next(S, w) { // 指派下一件做得到的工作；目前做不到的（設備滿了、客人還沒走到）先留著
    for (var i = 0; i < S.jobs.length; i++) {
      var j = S.jobs[i], o = S.orders[j.ref], P = null, it, at = [Math.round(w.x), Math.round(w.y)]; if (j.by || j.want !== w.id) continue;
      if (j.k === 'cook') { if (!o || o.st !== 'new') { S.jobs.splice(i--, 1); continue; } if (D_.miss(S, o)) continue; var L = C.area.eqs(S, w, C.md[o.dish].eq, freeEq(S, C.md[o.dish].eq), S.now - o.t), b = 1e9; L.forEach(function (q) { var p = R.near(S, at[0], at[1], R.spots(S, q)), d = p ? R.dist(S, p[0], p[1])[at[1] * S.W + at[0]] : 1e9; if (d < b) { b = d; P = p; it = q; } }); if (P) j.eq = it.id; }
      else if (j.k === 'put') { // 從設備端到出餐櫃：挑離設備最近、有空格的那一座；都滿了就先留在設備上
        if (!o || o.st !== 'ready' || !o.eq) { S.jobs.splice(i--, 1); continue; } if (held_(S, o.id)) continue; it = item(S, o.eq); P = R.near(S, at[0], at[1], R.spots(S, it)); var D = P && R.dist(S, P[0], P[1]), cb = null, cd = 1e9; if (!P) continue;
        open_(S).forEach(function (q) { var rk = rank(S, w, q, o); if (rk < 0) return; side(S, q, 1).forEach(function (p) { var d = D[p[1] * S.W + p[0]]; if (d >= 0 && (d += (rk - 1) * 1e4) < cd) { cd = d; cb = q; } }); }); if (!cb) continue; j.ct = cb.id; j.sl = gap(S, cb);
      }
      else if (j.k === 'serve') { if (o && o.st === 'carry' && held_(S, o.id, 'put') || o && o.st === 'ready' && held_(S, o.id)) continue; if (!o || o.st !== 'ready') { S.jobs.splice(i--, 1); continue; } if (o.sk) { if (D_.miss(S, o)) continue; P = o.sk === 'wh' ? C.shop.depot(S) : R.near(S, at[0], at[1], R.spots(S, item(S, o.sk))); } else { it = item(S, o.ct || o.eq); P = R.near(S, at[0], at[1], o.ct ? side(S, it, 0) : R.spots(S, it)); } }
      else if (j.k === 'ask') { var q = G_(S, j.ref); if (!q || q.st !== 'call') { S.jobs.splice(i--, 1); continue; } it = item(S, q.seat); P = R.near(S, at[0], at[1], R.spots(S, R.tableOf(S, it)).concat(R.spots(S, it))); }
      else if (j.k === 'pay') { var g = G_(S, j.ref); if (!g || g.st !== 'pay' || C.conv.self(S, g)) { S.jobs.splice(i--, 1); continue; } if (!g.ready) continue; it = item(S, g.ready); P = R.near(S, at[0], at[1], R.staffSpots(S, it).slice(0, 1)) || R.near(S, at[0], at[1], R.staffSpots(S, it)); }
      else if (j.k === 'clean') { it = item(S, j.ref); if (!it || !S.dirty[j.ref]) { S.jobs.splice(i--, 1); continue; } if (D_.full(S, j.ref)) continue; P = R.near(S, at[0], at[1], R.spots(S, it)); }
      else if (j.k === 'wash') { if (!D_.can(S, j.ref)) { S.jobs.splice(i--, 1); continue; } P = D_.near(S, w, 'back'); P = P && P[1]; }
      else if (WASH[j.k]) { if (!target(S, j) || j.k === 'supply' && !canSupply(S, j.ref) || j.k === 'empty' && !canEmpty(S, j.ref)) { S.jobs.splice(i--, 1); continue; } P = goal(S, j, at) && (rack(S, at) || at); if (P === at) j.nr = 1; else delete j.nr; }
      else if (j.k === 'batch') { it = item(S, j.ref.split('/')[0]); if (!it || !C.shop.canBatch(S, j.ref)) { S.jobs.splice(i--, 1); continue; } P = R.near(S, at[0], at[1], R.spots(S, it)); j.eq = it.id; }
      else if (j.k === 'slice') { if (!C.cake.can(S, j.ref)) { S.jobs.splice(i--, 1); continue; } if (C.cake.busy(S, j)) continue; it = item(S, j.ref.split('/')[0]); P = R.near(S, at[0], at[1], R.spots(S, it)); j.eq = it.id; }
      else if (j.k === 'tray') { it = C.shop.ready(S, j.ref); if (!it) { S.jobs.splice(i--, 1); continue; } P = R.near(S, at[0], at[1], R.spots(S, it)); }
      else if (j.k === 'haul') { if (!C.shop.canHaul(S, j.ref)) { S.jobs.splice(i--, 1); continue; } P = R.near(S, at[0], at[1], R.spots(S, C.shop.dock(S))); }
      else if (j.k === 'fill') { if (!C.shop.lack(S, j.ref).length) { S.jobs.splice(i--, 1); continue; } P = R.near(S, at[0], at[1], R.spots(S, item(S, j.ref))) && C.shop.depot(S); var rk = P && C.shop.source(S, j.ref, w); if (rk) { j.rk = rk; P = R.near(S, at[0], at[1], R.spots(S, item(S, rk))); } else delete j.rk; }
      else { it = S.spots.filter(function (s) { return s.id === j.ref; })[0]; if (!it) { S.jobs.splice(i--, 1); continue; } P = [it.x, it.y]; }
      if (!P || !go(S, w, P[0], P[1])) continue; if (WASH[j.k]) hold_(S, j); j.by = w.id; w.job = j.id; w.st = 'go'; w.step = 0; w.t = 0; return;
    }
  }
  function nearCell(it, a) { var s = C.fuSize(it.k, it.d); return { x: Math.max(it.x, Math.min(it.x + s[0] - 1, a.x)), y: Math.max(it.y, Math.min(it.y + s[1] - 1, a.y)) }; }
  function done(S, w) { C.shop.unbox(S, w); D_.drop(S, w); C.area.did(S, w.job); S.jobs = S.jobs.filter(function (j) { return j.id !== w.job; }); w.job = ''; w.st = 'idle'; w.t = 0; w.carry = ''; delete w.tray; w.tx = null; }
  /* 某一種工作現在有哪些可以做：對每一件呼叫 best(種類, 對象, 急不急)，數字越小越急 */
  function each(S, w, t, late, old, best, free) {
    if (t === 'oven' || t === 'bar' || t === 'stove') { if (PS(S) && (w.k !== 'manager' || S.workers.some(function (x) { return x.k === 'chef' || x.k === 'barista'; })) && open_(S).length) Object.keys(S.orders).forEach(function (x) { var o = S.orders[x]; if (canPut(S, o) && C.md[o.dish].eq === t && old(o.r) && (!F.pass.two || spare_(S, w, o))) best('cook', x, G_(S, o.g).pat - 1e4 - C.vip.rush(S, G_(S, o.g), S.now - o.t) * 1e3); }); if (!free(S, t).length) return; Object.keys(S.orders).forEach(function (x) { var o = S.orders[x], g = o.st === 'new' && C.md[o.dish].eq === t && old(o.t) && G_(S, o.g); if (g && !D_.miss(S, o) && Object.keys(C.md[o.dish].use).every(function (q) { return E.have(S, q) >= C.md[o.dish].use[q]; })) best('cook', x, g.pat - C.vip.rush(S, g, S.now - o.t) * 1e3); }); }
    else if (t === 'serve') Object.keys(S.orders).forEach(function (x) { var o = S.orders[x]; if (o.st === 'ready' && !(o.sk && D_.miss(S, o)) && (!late || S.now - (o.r || 0) >= late) && (!PS(S) || !held_(S, x) && direct(S, o) && mayTake(S, w, o) && !stayOn(S, o))) best('serve', x, urge(S, w, o)); }), F.more && S.guests.forEach(function (g) { if (g.st === 'call' && g.t >= late) best('serve', g.id, 1000 - g.t - C.vip.rush(S, g, 0) * 500); });
    else if (t === 'pay') S.guests.forEach(function (g) { if (g.st === 'pay' && g.ready && g.t >= late && !C.conv.self(S, g)) best('pay', g.id, g.pat); });
    else if (t === 'batch') { C.bday.list(S, w).forEach(function (x) { best('slice', x[0], x[1]); }); C.cake.list(S, w).forEach(function (x) { best('slice', x[0], x[1]); }); C.shop.batches(S, w, free).forEach(function (x) { best('batch', x[0], x[1]); }); } else if (t === 'tray') C.shop.trays(S, w).forEach(function (x) { best('tray', x, 0); });
    else if (t === 'clean') { Object.keys(S.dirty).forEach(function (x) { if (!D_.full(S, x)) best('clean', x, 0); }); var du = D_.due(S, w); if (du) D_.fac(S, 'sink').forEach(function (x) { best('clean', x.id, du > 1 ? -1.5 : .5); }); if (HY(S)) dirtyWc(S, w, best); } else if (t === 'fill') { var hd = C.shop.held(S, w); C.shop.list(S).forEach(function (x) { if (!C.rset.turn(S, w, x.id)) return; var p = C.shop.rank(S, x.id), u = C.shop.under(S, x.id); if ((p < C.rset.due(S, x.id) || u) && C.shop.lack(S, x.id, w, hd).length) best('fill', x.id, (u ? Math.min(p, 0) : p) + (C.rset.shut(S, x.id) ? 3 : 0) - (C.rset.mine(S, w, x.id) ? 2 : 0)); }); C.shop.hauls(S).forEach(function (x) { best('fill', x[0], x[1]); }); } else S.spots.forEach(function (s) { best('sweep', s.id, 0); });
  }
  /* 員工找工作：依職業的順序找第一件做得到的。玩家排隊但還沒動手的工作，也可以接過去 */
  function find(S, w) {
    var own = {}, can = C.job[w.k].can, late = w.k === 'manager' ? F.staff.bossLate : 0, i, t, b = null, bp = 1e9, off = function (key) { var j = own[key], p = j && !j.by && S.workers.filter(function (x) { return !x.k && x.id === j.want; })[0]; return j && !(p && p.job); }, old = function (o) { return S.now - o >= late; }; S.jobs.forEach(function (j) { own[j.key] = j; });
    if (C.area.custom(S, w)) return C.area.scan(S, w, can, function (t, cb) { each(S, w, t, late, old, cb, function (S, r) { return C.area.eqs(S, w, r, freeEq(S, r), 1e9); }); }, off, function (k, ref) { var q = k + ':' + ref, had = own[q], was = had && had.want; if (had) had.want = w.id; else if (addJob(S, k, ref, w.id)) return false; next(S, w); if (w.job) return true; if (had) had.want = was; else S.jobs = S.jobs.filter(function (j) { return j.key !== q; }); return false; });
    for (i = 0; i < can.length; i++) {
      t = can[i]; if (w.off[t]) continue; b = null; bp = 1e9; var best = function (k, ref, p) { if (p < bp && !off(k + ':' + ref)) { bp = p; b = [k, ref]; } };
      each(S, w, t, late, old, best, freeEq);
      if (b) { var had = own[b[0] + ':' + b[1]], was = had && had.want; if (had) had.want = w.id; else if (addJob(S, b[0], b[1], w.id)) continue; next(S, w); if (w.job) return; if (had) had.want = was; else S.jobs = S.jobs.filter(function (j) { return j.key !== b[0] + ':' + b[1]; }); }
    }
  }
  /* 沒事做的時候站的位置：廚師在爐邊、咖啡師在吧台、收銀員在櫃台後面，其他人散在門口附近 */
  function home(S, w) {
    if (F.stand) return C.stand.home(S, w, avoid); var L = S.workers.filter(function (x) { return x.k && W.on(x) && (x.k === w.k || C.job[x.k].can[0] === 'serve' && C.job[w.k].can[0] === 'serve'); }), i = L.indexOf(w), az = C.area.home(S, w, avoid); if (az) return az; return R.memo(S, 'h' + w.k + i, function () {
      var a = [], put = function (r) { R.role(S, r).forEach(function (it) { a = a.concat(r === 'register' ? R.staffSpots(S, it).slice(0, 1) : R.spots(S, it)); }); }; if (w.k === 'chef') { put('stove'); put('oven'); } else if (w.k === 'barista') put('bar'); else if (w.k === 'cashier') put('register'); if (i < a.length) return a[i];
      var e = R.entry(S), av = avoid(S), m = R.dist(S, e[0], e[1]), c = [], q, n = w.k === 'cleaner' ? 5 : w.k === 'manager' ? 3 : 2; for (q = 0; q < m.length; q++) if (m[q] >= n && !av[q] && !R.role(S, 'chair').some(function (s) { return Math.abs(s.x - q % S.W) + Math.abs(s.y - Math.floor(q / S.W)) < 2; })) c.push([m[q], q]); c.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; }); if (!c.length) return e; q = c[Math.min(c.length - 1, (i - a.length) * 3)][1]; return [q % S.W, Math.floor(q / S.W)];
    });
  }
  function helper(S, w, dt) { // 員工的一步；回傳 false＝這一步不工作
    var P = F.staff, D = S.day, h; if (D.st !== 'closed' && w.duty && !w.owe) w.sec = Math.min(F.daySec, w.sec + dt); if (w.job) return true; if (!W.on(w)) return false;
    if (w.rest) { w.en = Math.min(100, w.en + P.rest * dt); if (w.en >= P.wake) w.rest = 0; } else if (w.en < P.low) { w.rest = 1; w.mood = Math.max(0, w.mood + P.mood.tired); }
    if (!w.rest && HY(S) && S.jobs.some(function (j) { return j.want === w.id && !j.by; })) { next(S, w); if (w.job) return true; } // 店主指派的打掃
    if (!w.rest && (w.think -= dt) <= 0) { w.think = P.think; find(S, w); if (w.job) return true; } h = home(S, w); if (h) go(S, w, h[0], h[1]); return true;
  }
  function did(S, w) { if (!w.k && S.help >= 0) S.help++; if (w.u && S.co) S.co[w.u] = (S.co[w.u] || 0) + 1; var l = W.did(S, w); if (l) ev('slv', w); }
  function worker(S, w, dt) {
    if (w.k && !helper(S, w, dt)) return; var K = F.worker, V = K.speed * W.walkFx(S, w), X = W.workFx(S, w), j = w.job && S.jobs.filter(function (x) { return x.id === w.job; })[0], o, g, it; if (w.job && !j) done(S, w); if (!w.job && !w.k) next(S, w); if (!w.job) { walk(w, V, dt); return; }
    j = S.jobs.filter(function (x) { return x.id === w.job; })[0]; o = j.o && S.orders[j.o];
    if (w.tray && w.tray.some(function (i) { return !S.orders[i]; })) { if (!w.box) ev('drop', w); w.tray = w.tray.filter(function (i) { return S.orders[i]; }); if (!w.tray.length) delete w.tray; } if (j.o && !o) { if (w.carry && !w.box) ev('drop', w); if (!onward(S, w, j)) wrapUp(S, w, j); return; } // 客人等不到、訂單已經結束
    if (j.k === 'clean' && !S.dirty[j.ref] && !w.dw || j.k === 'pay' && (!(g = G_(S, j.ref)) || g.st !== 'pay') || j.k === 'ask' && (!(g = G_(S, j.ref)) || g.st !== 'call')) return done(S, w);
    var hy = WASH[j.k]; if (hy && !target(S, j)) return done(S, w);
    if (w.st === 'go') { if (!walk(w, V, dt)) return; w.st = 'do'; w.t = 0; it = hy ? w.step ? j.k !== 'mop' && nearCell(item(S, fac(j)), w) : !j.nr && rackBy(S, w) : j.k === 'wash' || j.k === 'clean' && w.step ? (D_.near(S, w, j.k === 'clean' || !w.step ? 'back' : w.step < 2 ? 'sink' : 'ware') || [])[0] : j.k === 'sweep' ? null : j.k === 'tray' ? w.step ? item(S, w.to) : C.shop.ready(S, j.ref) : j.k === 'batch' || j.k === 'slice' ? item(S, j.eq) : j.k === 'haul' ? w.step ? null : C.shop.dock(S) : j.k === 'fill' ? w.step ? item(S, j.ref) : j.rk ? item(S, j.rk) : null : j.k === 'cook' ? item(S, j.eq) : j.k === 'put' ? nearCell(item(S, w.step ? j.ct : o.eq), w) : j.k === 'serve' ? w.step ? item(S, G_(S, o.g).seat) : o.ct ? nearCell(item(S, o.ct), w) : item(S, o.sk || o.eq) : j.k === 'ask' ? item(S, g.seat) : j.k === 'pay' ? item(S, g.ready || S.regOf[g.id]) : item(S, j.ref); if (it) face(w, it.x, it.y); if (j.k === 'pay' || j.k === 'ask') g.busy = 1; return; }
    w.t += dt * X; if (hy) return wipe(S, w, j); if (j.k === 'slice') { o = C.cake.work(S, w, j); if (o === 'did') did(S, w); if (o) done(S, w); return; } if (j.k === 'fill' || j.k === 'haul' || j.k === 'tray' || j.k === 'batch') { o = C.shop[j.k === 'fill' ? 'work' : j.k === 'haul' ? 'haul' : j.k === 'tray' ? 'tray' : 'start'](S, w, j, w.t); if (o === 'did') did(S, w); if (o) done(S, w); return; }
    if (j.k === 'wash') return rinse(S, w, j); if (j.k === 'clean' && w.step) { if (!D_.on(S) || w.t >= F.ware.put) { did(S, w); done(S, w); } return; }
    if (j.k === 'clean' && w.dw && !S.dirty[j.ref]) { if (!head(S, w, 'back', 1)) done(S, w); return; } // 順路要收的那一桌已經不用收了
    if (j.k === 'cook' && w.t >= K.cook) {
      if (D_.on(S) && S.dw.c[D_.of(o.dish)] < 1) return done(S, w); var c = E.takeIng(S, C.dish[o.dish].use); if (c < 0) { if (!w.k) ev('short', o); return done(S, w); } o.cost = c; D_.take(S, o); o.st = 'cook'; o.eq = j.eq; o.q = quality(S, o.dish, w); S.eq[j.eq] = { o: o.id, t: 0, sec: Math.round(C.dish[o.dish].sec * E.gearFx(S, j.eq) * 10) / 10 }; ev('cook', o); did(S, w); done(S, w);
    } else if (j.k === 'put' && !w.step && w.t >= F.pass.plate) {
      var ci = item(S, j.ct), cp = ci && R.near(S, Math.round(w.x), Math.round(w.y), side(S, ci, 1)); if (!cp) return done(S, w); delete S.eq[o.eq]; o.eq = ''; o.st = 'carry'; w.carry = o.id; w.step = 1; w.st = 'go'; w.tx = null; go(S, w, cp[0], cp[1]);
    } else if (j.k === 'put' && w.step && w.t >= K.give) {
      o.st = 'ready'; o.r = S.now; o.ct = j.ct; o.sl = j.sl; ev('put', o); done(S, w); // 放好了才空出手；不算一次工作量，體力和經驗跟以前一樣
    } else if (j.k === 'serve' && !w.step && w.t >= K.take) {
      var ex = extra(S, w, o); if (ex.length && w.t < K.take + F.pass.two.more * ex.length) return; if (o.sk) { if (D_.on(S) && S.dw.c[D_.of(o.dish)] < 1) return done(S, w); D_.take(S, o); } else if (!o.ct) delete S.eq[o.eq]; o.eq = ''; lift(S, o); w.carry = o.id; if (ex.length) { w.tray = ex.map(function (q) { lift(S, q); S.jobs = S.jobs.filter(function (x) { return x.key !== 'serve:' + q.id; }); return q.id; }); } ev('take', w); toTable(S, w, o);
    } else if (j.k === 'serve' && w.step && w.t >= K.give) {
      g = G_(S, o.g); o.st = 'served'; o.sat = satisfy(S, o, S.now - o.t); g.sat = o.sat.all; if (F.rev && g.ev) { served(S, g, o); C.vip.serve(S, g, w, S.now - o.t); } if (!g.rt) { g.st = 'eat'; g.t = 0; g.wait = between(S, F.guest.eat); } if (o.gi) S.day.s.sv = (S.day.s.sv || 0) + 1; ev('serve', g); did(S, w); if (!onward(S, w, j)) wrapUp(S, w, j);
    } else if (j.k === 'ask') {
      if (w.t < F.more.take) return; var x = offer(S, reserved(S)).indexOf(g.wd) >= 0 ? g.wd : choose(S, g); if (x) { newOrder(S, g, x); note(S, g, 'r', g.at); delete g.wd; g.busy = 0; g.st = 'food'; g.t = 0; setPat(g, 1); ev('order', g); } else rise(S, g); did(S, w); done(S, w);
    } else if (j.k === 'pay' && g.buy) {
      if (w.t < (K.pay + F.shop.pay * g.buy.cart.length + C.cake.slow(g)) * E.gearFx(S, g.ready || S.regOf[g.id])) return; if (ring(S, g)) did(S, w); done(S, w);
    } else if (j.k === 'pay' && w.t >= K.pay * E.gearFx(S, g.ready || S.regOf[g.id])) {
      feel(S, g); var L = bills(S, g), up = 0, sum = 0, top = 0, c0 = 0; L.forEach(function (x) { if (!finish(S, x, 'paid')) return; if (c0++) { S.day.s.more = (S.day.s.more || 0) + 1; } if (x !== L[L.length - 1]) rate(S, x.sat.all); rated(g, x !== L[L.length - 1] ? x.sat.all : g.sat, [x.dish]); up = E.addExp(S, Math.round(E.gain(S, x.dish) * (S.day.ev ? S.day.ev.exp : 1))) || up; sum += x.got; top = Math.max(top, x.q); });
      if (c0) { C.rep.add(S, 'cafe', 'g', 1); C.rep.add(S, 'cafe', 's', g.sat); if (F.rev && g.t > F.rev.pay) note(S, g, 'p', S.regOf[g.id], g.t, 1); if (g.m && F.more) S.ar = Math.round(((S.ar || 1) + (c0 - (S.ar || 1)) * F.more.ema) * 1e4) / 1e4; paid(S, g); delete g.tab; ev('pay', { g: g, v: sum, q: top, t: c0 }); if (up) ev('lv', S.lv); did(S, w); } done(S, w);
    } else if (j.k === 'clean' && w.t >= K.clean) { if (D_.full(S, j.ref)) return done(S, w); delete S.dirty[j.ref]; S.tot.clean++; ev('clean', w); if (D_.clear(S, w, j.ref)) { if (pick2(S, w, j)) return; if (head(S, w, 'back', 1)) return; } did(S, w); done(S, w); }
    else if (j.k === 'sweep' && w.t >= K.sweep) { S.spots = S.spots.filter(function (s) { return s.id !== j.ref; }); S.tot.clean++; ev('clean', w); did(S, w); done(S, w); }
  }
  function ring(S, g) { // 買商品的客人付款：收銀員和自助結帳機共用，同一位客人只會成功一次
    var cart = g.buy.cart.map(function (c) { return c[0]; }), me = C.conv.self(S, g), r = C.shop.checkout(S, g), u2; g.busy = 0; if (!r) { leave(S, g, 'leave', ''); return false; }
    C.reg.spend(S, g.id, r.v); if (me) C.conv.count(S, 's'); feel(S, g); if (F.rev && g.ev) { if (g.t > F.rev.pay) note(S, g, 'p', S.regOf[g.id], g.t, 1); if (scene(S, g, '', decorScore(S), cleanScore(S))) note(S, g, 'd'); if (C.rset.rich(S, cart)) note(S, g, 'v'); if (g.buy.wp > 1) note(S, g, 'g'); C.bday.paid(S, g, r.v); rated(g, g.sat, cart); }
    u2 = E.addExp(S, r.exp); paid(S, g); ev('pay', { g: g, v: r.v, q: 0, n: r.n }); if (u2) ev('lv', S.lv); return true;
  }
  function head(S, w, r, step) { var q = D_.near(S, w, r); if (!q) return false; w.step = step; w.st = 'go'; w.tx = null; go(S, w, q[1][0], q[1][1]); return true; } // 端著餐具走到下一座設備
  function pick2(S, w, j) { // 順路再收一桌：同一份工作換成那一桌
    var t = D_.more(S, w), p = t && R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, item(S, t))); if (!p) return false; did(S, w); S.jobs = S.jobs.filter(function (x) { return x.ref !== t; }); j.ref = t; j.key = 'clean:' + t; w.st = 'go'; w.t = 0; w.tx = null; go(S, w, p[0], p[1]); return true;
  }
  function rinse(S, w, j) { // 洗碗：回收櫃拿一批 → 洗碗台洗 → 端回餐具櫃。中途設備不見了就把手上的放回去
    if (!D_.on(S)) return done(S, w); if (!w.step) { if (w.t < F.ware.put) return; if (!D_.load(S, w)) return done(S, w); var it = item(S, j.ref), p = it && R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, it)); if (!p) return done(S, w); w.step = 1; w.st = 'go'; w.tx = null; go(S, w, p[0], p[1]); return; }
    if (w.step < 2) { if (w.t < D_.sec(w)) return; w.dc = 1; ev('rinse', { x: w.x, y: w.y, id: j.ref }); if (!head(S, w, 'ware', 2)) done(S, w); return; } if (w.t < F.ware.put) return; did(S, w); done(S, w);
  }
  function served(S, g, o) { // 上菜時能確定的事；不好的先記，氣泡才會先說
    var Q = F.rev, c = item(S, g.seat), t = c && R.tableOf(S, c), w = S.now - o.t, nice, q; g.at = t ? t.id : ''; if (F.want && !S.race) { q = S.day.s.wt = S.day.s.wt || [0, 0]; q[0] += Math.round(w); q[1]++; } if (w > Q.wait) note(S, g, 'w', g.at, w); C.mind.heal(S, g, 'W'); if (F.mind && o.sat.clean >= F.mind.clean) C.mind.hit(S, g, 'C'); nice = scene(S, g, g.at, o.sat.decor, o.sat.clean); if (o.q >= Q.fine) note(S, g, 'q', g.at, o.dish); if (w <= Q.fast) note(S, g, 'f', g.at, w); if (nice) note(S, g, 'd');
  }
  function paid(S, g) { rate(S, g.sat); g.st = 'review'; g.t = 0; g.o = ''; g.busy = 0; g.say = pick(S, C.say[g.sat >= 75 ? 'good' : g.sat >= 50 ? 'ok' : 'bad'], function () { return 1; }); S.payq = S.payq.filter(function (i) { return i !== g.id; }); }
  function grade(S, dish) { var L = F.qOdds[E.mlv(S, dish)]; return pick(S, [0, 1, 2, 3, 4], function (i) { return L[i]; }); } // 成品的品質：看這道料理的熟練度，不算員工能力
  function quality(S, dish, w) { var L = F.qOdds[E.mlv(S, dish)], q = pick(S, [0, 1, 2, 3, 4], function (i) { return L[i]; }); if (w && w.k && L[q + 1] && rnd(S) < w.ab * F.staff.fine) q++; S.mast[dish] = (S.mast[dish] || 0) + 1; if (q > 1) S.tot.fine++; return q; }

  /* ---------- 一步 ---------- */
  function step(S) {
    var dt = F.tick, D = S.day; S.now = Math.round((S.now + dt) * 10) / 10;
    if (D.st === 'open') {
      D.t += dt; if (D.t >= F.daySec) close(S);
      else if (!S.hold && passable(S) && (S.next -= dt) <= 0) { var m = perMin(S); if (F.more && !S.race && S.ar) m /= 1 + (S.ar - 1) * F.more.drag; if (m > 0) { if (S.guests.filter(function (g) { return !g.buy && (!g.wc || g.rt); }).length < R.seats(S).length + F.traffic.wait + C.line.more(S) + 3) spawn(S); S.next = 60 / m * (0.55 + rnd(S) * 0.9); } else S.next = 5; }
    }
    C.land.step(S, dt); C.shop.step(S, dt); C.bday.step(S);
    Object.keys(S.eq).forEach(function (k) { var q = S.eq[k], o = S.orders[q.o]; if (!o) { delete S.eq[k]; return; } if (o.st === 'cook' && (q.t += dt) >= q.sec) { o.st = 'ready'; o.r = S.now; ev('ready', o); } });
    if (S.guests.length) { var qi = { w: 0 }, av = avoid(S); S.guests.slice().forEach(function (g) { R.as(S, g, function () { guest(S, g, dt, qi, av); }); }); if (S.guests.some(function (g) { return g.gone; })) { S.guests = S.guests.filter(function (g) { if (g.gone && S.regOf) delete S.regOf[g.id]; return !g.gone; }); } }
    S.workers.forEach(function (w) { worker(S, w, dt); }); if (S.workers.some(function (w) { return w.bye && !w.job; })) S.workers = S.workers.filter(function (w) { return !w.bye || w.job; }); // 要離開的合作玩家，做完手上的事才走
    if (S.auto.on && D.st !== 'closed' && Math.round(S.now * 10) % (F.auto.every * 10) === 0 && W.has(S, 'manager') && E.restock(S, S.auto.keep, W.plan(S))) ev('stock');
    if (S.auto.goods && D.st !== 'closed' && Math.round(S.now * 10) % (F.auto.every * 10) === 20 && W.has(S, 'manager') && C.shop.restock(S, W.plan(S)) + C.cake.restock(S, W.plan(S)) + C.bday.restock(S, W.plan(S))) ev('stock');
    if (S.auto.on && SP(S) && D.st !== 'closed' && Math.round(S.now * 10) % (F.auto.every * 10) === 30 && W.has(S, 'manager') && supAuto(S, W.plan(S))) ev('stock');
    if (HY(S) && Math.round(S.now * 10) % 10 === 0 && S.jobs.some(function (j) { return !j.by && /^w/.test(j.want); })) S.jobs = S.jobs.filter(function (j) { var w = W.get(S, j.want); return j.by || !/^w/.test(j.want) || w && W.on(w); }); // 指派的人下班或離職：取消
    if (D.st === 'closing' && !S.guests.length) { endDay(S); }
  }
  /* 現在卡在哪裡：回傳 pay、ready、eq:設備、cook、dirty 或空字串 */
  function jam(S) {
    var J = F.jam, n = 0, r = 0, full = {}, e; if (S.payq.length > J.pay) return 'pay'; Object.keys(S.orders).forEach(function (k) { var o = S.orders[k]; if (o.st === 'ready') r++; else if (o.st === 'new') { n++; full[C.md[o.dish].eq] = (full[C.md[o.dish].eq] || 0) + 1; } }); if (r > J.ready || Object.keys(full).some(function (q) { return R.role(S, q).every(function (it) { var p = S.eq[it.id]; return p && S.orders[p.o] && S.orders[p.o].st === 'ready'; }); })) return 'ready'; // 有人點餐，但能用的設備全被做好的餐點佔著
    if (D_.on(S)) { e = {}; Object.keys(S.orders).forEach(function (k) { var o = S.orders[k], q = o.st === 'new' && D_.miss(S, o); if (q) e[q] = (e[q] || 0) + 1; }); e = Object.keys(e).sort(function (a, b) { return e[b] - e[a]; })[0]; if (e && n > 1) return 'ware:' + e; if (Object.keys(S.dirty).some(function (t) { return D_.full(S, t); })) return 'back'; }
    if (n > J.cook) { e = Object.keys(full).sort(function (a, b) { return full[b] - full[a]; })[0]; return freeEq(S, e).length ? 'cook' : 'eq:' + e; } return Object.keys(S.dirty).length > J.dirty ? 'dirty' : '';
  }
  function passable(S) { return R.memo(S, 'ok', function () { return R.check(S).ok; }); } // 營業中改了配置又走不通：先不接新客人，改好就恢復
  function open(S) { var c = R.check(S); if (!c.ok) return c.err[0].t; if (S.day.st !== 'closed') return '已經在營業了'; S.day = { no: S.day.no + 1, st: 'open', t: 0, s: Object.assign(E.stat(), keep(S.day)) }; var b = C.event.boost(S); if (b) S.day.ev = b; S.next = 2; S.hold = false; ev('open'); return ''; }
  function keep(d) { return d.st === 'closed' && !d.done ? { other: d.s.other, buy: d.s.buy, wage: d.s.wage } : {}; } // 開店前買的家具和食材算在當天
  function close(S) { if (S.day.st !== 'open') return; S.day.st = 'closing'; ev('closing'); }
  function endDay(S) { C.bday.night(S); C.shop.spoil(S); var D = S.day, owe = W.payday(S); D.st = 'closed'; D.done = 1; S.tot.days++; E.toCal(S, D.s); W.market(S); S.hist.push(Object.assign({ owe: owe, no: D.no, at: S.wall || 0, sec: Math.round(D.t), rate: Math.round(S.rate * 100) / 100 }, D.s)); if (S.hist.length > F.keepDays) S.hist.shift(); trimWc(S); C.rep.trim(S); C.want.trim(S); C.rset.trim(S); C.news.run(S); delete S.seen; S.day = { no: D.no, st: 'closed', t: 0, s: E.stat() }; ev('day', S.hist[S.hist.length - 1]); }
  function clear(S) { // 立刻清場：進行中的訂單照規則取消，不影響評價
    S.guests.slice().forEach(function (g) { bills(S, g).forEach(function (o) { finish(S, o, 'cancel'); }); C.bus.back(S, g); C.shop.back(S, g); if (g.ate || g.st === 'eat') { var c = g.seat && item(S, g.seat), t = c && R.tableOf(S, c); if (t) S.dirty[t.id] = 1; } });
    S.guests = []; delete S.wcq; S.payq = []; S.regOf = {}; S.eq = {}; S.jobs = []; S.workers.forEach(function (w) { done(S, w); w.p = []; w.x = Math.round(w.x); w.y = Math.round(w.y); }); if (S.day.st === 'closing') endDay(S);
  }
  function settleWorkers(S) { S.workers.forEach(function (w) { var x = Math.round(w.x), y = Math.round(w.y); w.p = []; w.tx = null; if (!R.free(S, x, y)) { var e = R.entry(S), m = R.dist(S, e[0], e[1]), b = 1e9; for (var i = 0; i < m.length; i++) if (m[i] >= 0) { var d = Math.abs(i % S.W - x) + Math.abs(Math.floor(i / S.W) - y); if (d < b) { b = d; w.x = i % S.W; w.y = Math.floor(i / S.W); } } } else { w.x = x; w.y = y; } }); S.spots = S.spots.filter(function (s) { return R.free(S, s.x, s.y); }); } // 建造後，人不能站在家具裡
  C.stand.of = function (S, w) { return home(S, w); }; C.hy = { on: HY, parts: parts, lvl: lvl, wet: wet, used: used, cleaning: scrubbing, shut: shut, sec: wipeSec, act: hyAct, packs: packs, fit: hyFit, sup: SP, left: left, trash: trash, what: what, spare: spare, fac: fac, canSupply: canSupply, canEmpty: canEmpty, forget: forget, op: OP, aro: aro, conf: conf, owner: owner, scent: scent, kind: good_, unown: function (S, who) { var o = S.wst && S.wst.o; if (o) Object.keys(o).forEach(function (id) { if (o[id] === who) own_(S, id, ''); }); } };
  C.pass = { on: PS, list: counters, side: side, orders: onIt, gap: gap, open: open_, busy: held_, direct: direct, at: passAt, canPut: canPut, first: first, steps: steps, fit: passFit, hold: hold, conf: pc, team: team, tray: tray, edit: edit, purge: purge, knows: job_, table: tabOf, two: function () { return !!F.pass && !!F.pass.two; } };
  C.rev = { GOOD: GOOD, star: star, held: held, handle: handle, fit: revFit };
  C.sim = { offer: offer, kit: { grade: grade, note: note, ev: ev, rnd: rnd, between: between, pick: pick, go: go, walk: walk, face: face, spawn: spawn, setPat: setPat, standBy: standBy, leave: leave, trip: trip, off: off, takeSeat: takeSeat, seatFree: seatFree, avoid: avoid, stand: stand, sit: sit, rise: rise, after: after }, step: step, passable: passable, open: open, close: close, clear: clear, settle: settleWorkers, addJob: addJob, guest: G_, go: go, home: home, jam: jam, menu: menu, canMake: canMake, servings: servings, clean: cleanScore, decor: decorScore, perMin: perMin, finish: finish, bills: bills, worth: worth, spawn: spawn, satisfy: satisfy, speed: speedScore };
})(typeof window !== 'undefined' ? window : globalThis);
/* 商品、貨架、倉庫、批量烘焙、自助購物、補貨。
 * 四種庫存分開放，同一件商品同一時間只會在其中一處：
 *   原料倉庫  S.bag.ing（原本的背包）　成品倉庫  S.shop.goods[商品]＝[數量, 總成本]
 *   貨架      S.shop.shelf[家具編號].on[格位]＝[商品, 成本, 流水號]，空的是 0　　購物籃  客人的 g.buy.cart
 * S.shop 是第一次擺貨架時才建立的，所以舊存檔不用升級。整間店在同一個步伐裡依序計算，最後一件商品只會被一位客人拿走。
 * 逛貨架的客人 st：enter 進店 → pick 想要買什麼 → walk 走向貨架 → take 拿取 → want 等補貨 → pay 結帳（沿用原本的收銀）→ review → hold 等座位 / seat、eat 內用 → leave。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.shop, E = C.econ, R = C.grid, M = C.sim, X = M.kit; function no(S, t, k) { return C.sw.off(S, t, k); } function sold(S, it, k) { return C.sw.sold(S, it, k); } // 商品開關（在這個檔案最後面）
  function shut(S, id) { return C.rset.shut(S, id); } function canGet(S, it, k, g) { return sold(S, it, k) && C.rset.lets(S, it, k, g); } // shut：只給員工的備貨櫃；canGet：客人可以從這座拿這個商品（規則 34）
  C.goodsType = { cake: '蛋糕甜點', bread: '麵包餅乾', drink: '瓶裝飲料', snack: '小型商品', daily: '生活用品', gift: '禮盒', fresh: '生鮮蔬果', cold: '冷藏生鮮', flower: '花卉植物', magic: '魔法道具', hot: '熟食' };
  /* 向供應商進貨的商品：price 建議售價、cost 進貨價。圖片是 cafe/img/gd-<代號>.webp */
  C.goods = {
    teabag: { name: '香草茶包', type: 'snack', lv: 1, price: 36, cost: 21 }, lavender: { name: '薰衣草束', type: 'snack', lv: 1, price: 48, cost: 28 }, honeypot: { name: '蜂蜜罐', type: 'snack', lv: 2, price: 66, cost: 39 },
    jam: { name: '莓果果醬', type: 'snack', lv: 4, price: 88, cost: 52 }, notebook: { name: '香草手帳', type: 'snack', lv: 6, price: 128, cost: 77 }, charm: { name: '愛心吊飾', type: 'snack', lv: 9, price: 168, cost: 101 },
    milkbox: { name: '盒裝鮮奶', type: 'drink', lv: 1, price: 34, cost: 20 }, starwater: { name: '星露泉水', type: 'drink', lv: 2, price: 46, cost: 27 }, applefizz: { name: '青蘋果汽水', type: 'drink', lv: 5, price: 74, cost: 43 },
    giftcloth: { name: '布包禮盒', type: 'gift', lv: 5, price: 180, cost: 108 }, giftsweet: { name: '花漾點心禮盒', type: 'gift', lv: 10, price: 290, cost: 174 }, giftchest: { name: '星語寶盒', type: 'gift', lv: 18, price: 460, cost: 276 },
    /* 生鮮：keep＝進貨那天算起可以賣幾個營業日，過期會丟掉並算進浪費；img＝用食材的圖（in-<代號>.webp） */
    f_berry: { name: '晨摘莓果', type: 'fresh', lv: 20, price: 190, cost: 112, keep: 2, img: 'berry', nw: 5 }, f_orange: { name: '陽光柳橙', type: 'fresh', lv: 20, price: 150, cost: 92, keep: 3, img: 'orange', nw: 5 }, f_lemon: { name: '香檸檬', type: 'fresh', lv: 21, price: 160, cost: 98, keep: 4, img: 'lemon', nw: 5 },
    f_veg: { name: '田園鮮蔬', type: 'fresh', lv: 22, price: 210, cost: 124, keep: 2, img: 'veg', nw: 5 }, f_mush: { name: '森林菇籃', type: 'fresh', lv: 24, price: 250, cost: 148, keep: 3, img: 'mush', nw: 5 }, f_egg: { name: '牧場雞蛋', type: 'cold', lv: 20, price: 170, cost: 104, keep: 4, img: 'egg', nw: 5 },
    f_meat: { name: '鮮切肉品', type: 'cold', lv: 23, price: 320, cost: 188, keep: 2, img: 'meat', nw: 5 }, f_fish: { name: '溪流鮮魚', type: 'cold', lv: 25, price: 360, cost: 210, keep: 2, img: 'fish', nw: 5 },
    /* 杯麵 */
    n_miso: { name: '星空味噌杯麵', type: 'snack', lv: 8, price: 150, cost: 90, nw: 6 }, n_mush: { name: '森林菇菇杯麵', type: 'snack', lv: 12, price: 175, cost: 105, nw: 6 }, n_sea: { name: '月光海鮮杯麵', type: 'snack', lv: 16, price: 200, cost: 120, nw: 6 },
    n_chili: { name: '紅椒龍辣杯麵', type: 'snack', lv: 21, price: 225, cost: 135, nw: 6 }, n_curry: { name: '貓貓咖哩杯麵', type: 'snack', lv: 25, price: 245, cost: 147, nw: 6 }, n_cheese: { name: '貓頭鷹起司杯麵', type: 'snack', lv: 29, price: 265, cost: 159, nw: 6 },
    /* 瓶裝飲料 */
    d_star: { name: '藍星汽水', type: 'drink', lv: 8, price: 105, cost: 63, nw: 6 }, d_petal: { name: '花瓣汽水', type: 'drink', lv: 11, price: 125, cost: 75, nw: 6 }, d_herb: { name: '青草茶', type: 'drink', lv: 14, price: 145, cost: 87, nw: 6 },
    d_orange: { name: '陽光柳橙汁', type: 'drink', lv: 18, price: 170, cost: 102, nw: 6 }, d_grape: { name: '夜空葡萄汁', type: 'drink', lv: 24, price: 210, cost: 126, nw: 6 }, d_milk: { name: '月光奶茶', type: 'drink', lv: 30, price: 250, cost: 150, nw: 6 },
    /* 麵包、蛋糕、瓶裝飲料（進貨） */
    b_loaf: { name: '鮮奶吐司條', type: 'bread', lv: 3, price: 52, cost: 31, nw: 11 }, b_bun: { name: '奶油餐包', type: 'bread', lv: 5, price: 70, cost: 42, nw: 11 }, b_baguette: { name: '法國長棍', type: 'bread', lv: 7, price: 92, cost: 55, nw: 11 }, b_donut: { name: '草莓甜甜圈', type: 'bread', lv: 9, price: 112, cost: 67, nw: 11 }, b_choco: { name: '巧克力甜甜圈', type: 'bread', lv: 11, price: 126, cost: 76, nw: 11 }, b_roll: { name: '肉桂捲', type: 'bread', lv: 14, price: 145, cost: 87, nw: 11 }, b_muffin: { name: '藍莓馬芬', type: 'bread', lv: 17, price: 162, cost: 97, nw: 11 }, b_pain: { name: '巧克力可頌', type: 'bread', lv: 20, price: 182, cost: 109, nw: 11 }, b_star: { name: '星星麵包', type: 'bread', lv: 26, price: 222, cost: 133, nw: 11 },
    c_choco: { name: '巧克力蛋糕', type: 'cake', lv: 6, price: 105, cost: 63, nw: 11 }, c_matcha: { name: '抹茶栗子蛋糕', type: 'cake', lv: 10, price: 140, cost: 84, nw: 11 }, c_eclair: { name: '閃電泡芙', type: 'cake', lv: 13, price: 155, cost: 93, nw: 11 }, c_blue: { name: '藍莓起司蛋糕', type: 'cake', lv: 17, price: 185, cost: 111, nw: 11 }, c_crepe: { name: '彩虹千層', type: 'cake', lv: 23, price: 225, cost: 135, nw: 11 }, c_mousse: { name: '紫星慕斯', type: 'cake', lv: 31, price: 280, cost: 168, nw: 11 },
    d_lemon: { name: '蜂蜜檸檬飲', type: 'drink', lv: 4, price: 60, cost: 36, nw: 11 }, d_berry: { name: '草莓牛奶', type: 'drink', lv: 7, price: 90, cost: 54, nw: 11 }, d_coffee: { name: '冰拿鐵', type: 'drink', lv: 13, price: 138, cost: 83, nw: 11 }, d_night: { name: '紫夜汽水', type: 'drink', lv: 20, price: 182, cost: 109, nw: 11 }, d_moon: { name: '月夜藍莓飲', type: 'drink', lv: 27, price: 230, cost: 138, nw: 11 }, d_angel: { name: '彩虹天使飲', type: 'drink', lv: 34, price: 275, cost: 165, nw: 11 },
    /* 規則 13：零食、乾貨、禮盒、水果、蔬菜、香草花材、冷藏。圖由 tools/建立咖啡館進貨商品圖.cjs 切出來 */
    s_chips: { name: '月光洋芋片', type: 'snack', lv: 10, price: 155, cost: 93, nw: 13 }, s_gummy: { name: '草莓軟糖', type: 'snack', lv: 11, price: 170, cost: 102, nw: 13 }, s_cereal: { name: '星星玉米片', type: 'snack', lv: 12, price: 175, cost: 105, nw: 13 },
    s_candy: { name: '星星水果糖', type: 'snack', lv: 15, price: 195, cost: 117, nw: 13 }, s_bar: { name: '月亮巧克力磚', type: 'snack', lv: 17, price: 205, cost: 123, nw: 13 }, s_blue: { name: '藍莓果醬', type: 'snack', lv: 19, price: 215, cost: 129, nw: 13 },
    s_tea: { name: '星葉茶罐', type: 'snack', lv: 30, price: 270, cost: 162, nw: 13 }, s_beans: { name: '星月咖啡豆', type: 'snack', lv: 38, price: 340, cost: 204, nw: 13 }, r_flour: { name: '麥粉袋', type: 'snack', lv: 10, price: 160, cost: 96, nw: 13 },
    r_salt: { name: '海鹽罐', type: 'snack', lv: 11, price: 165, cost: 99, nw: 13 }, r_brown: { name: '紅糖袋', type: 'snack', lv: 13, price: 180, cost: 108, nw: 13 }, r_peanut: { name: '花生', type: 'snack', lv: 14, price: 190, cost: 114, nw: 13 },
    r_bean: { name: '紅豆', type: 'snack', lv: 15, price: 195, cost: 117, nw: 13 }, r_sugar: { name: '砂糖罐', type: 'snack', lv: 16, price: 200, cost: 120, nw: 13 }, r_green: { name: '綠茶葉', type: 'snack', lv: 18, price: 210, cost: 126, nw: 13 },
    r_almond: { name: '杏仁', type: 'snack', lv: 19, price: 215, cost: 129, nw: 13 }, r_maple: { name: '楓糖漿', type: 'snack', lv: 22, price: 230, cost: 138, nw: 13 }, r_hazel: { name: '榛果', type: 'snack', lv: 23, price: 235, cost: 141, nw: 13 },
    r_cinna: { name: '肉桂棒', type: 'snack', lv: 26, price: 250, cost: 150, nw: 13 }, r_matcha: { name: '抹茶粉', type: 'snack', lv: 28, price: 260, cost: 156, nw: 13 }, r_vanil: { name: '香草莢', type: 'snack', lv: 31, price: 280, cost: 168, nw: 13 },
    r_extract: { name: '香草精', type: 'snack', lv: 34, price: 305, cost: 183, nw: 13 },
    x_cookie: { name: '手工餅乾盒', type: 'gift', lv: 10, price: 260, cost: 156, nw: 13 }, x_star: { name: '星形禮盒', type: 'gift', lv: 12, price: 290, cost: 174, nw: 13 }, x_lav: { name: '薰衣草花罐', type: 'gift', lv: 13, price: 300, cost: 180, nw: 13 },
    x_maca: { name: '馬卡龍禮盒', type: 'gift', lv: 16, price: 340, cost: 204, nw: 13 }, x_choc: { name: '巧克力禮盒', type: 'gift', lv: 20, price: 380, cost: 228, nw: 13 }, x_tin: { name: '星空圓罐', type: 'gift', lv: 22, price: 360, cost: 216, nw: 13 },
    x_card: { name: '月花禮盒', type: 'gift', lv: 26, price: 400, cost: 240, nw: 13 }, x_night: { name: '星空禮盒', type: 'gift', lv: 30, price: 430, cost: 258, nw: 13 }, x_cups: { name: '星月對杯', type: 'gift', lv: 38, price: 510, cost: 306, nw: 13 },
    x_hamper: { name: '星語禮籃', type: 'gift', lv: 46, price: 610, cost: 366, nw: 13 },
    f_banana: { name: '香蕉', type: 'fresh', lv: 20, price: 150, cost: 90, keep: 3, nw: 13 }, f_red: { name: '紅蘋果', type: 'fresh', lv: 20, price: 155, cost: 93, keep: 4, nw: 13 }, f_green: { name: '青蘋果', type: 'fresh', lv: 21, price: 160, cost: 96, keep: 4, nw: 13 },
    f_pear: { name: '西洋梨', type: 'fresh', lv: 21, price: 165, cost: 99, keep: 3, nw: 13 }, f_kiwi: { name: '奇異果', type: 'fresh', lv: 22, price: 180, cost: 108, keep: 3, nw: 13 }, f_straw: { name: '草莓', type: 'fresh', lv: 22, price: 185, cost: 111, keep: 2, nw: 13 },
    f_peach: { name: '水蜜桃', type: 'fresh', lv: 23, price: 200, cost: 120, keep: 2, nw: 13 }, f_grape: { name: '葡萄', type: 'fresh', lv: 24, price: 215, cost: 129, keep: 2, nw: 13 }, f_blue: { name: '藍莓', type: 'fresh', lv: 25, price: 225, cost: 135, keep: 2, nw: 13 },
    f_melon: { name: '西瓜', type: 'fresh', lv: 26, price: 235, cost: 141, keep: 3, nw: 13 }, f_cherry: { name: '櫻桃', type: 'fresh', lv: 27, price: 245, cost: 147, keep: 2, nw: 13 }, f_pine: { name: '鳳梨', type: 'fresh', lv: 28, price: 250, cost: 150, keep: 3, nw: 13 },
    f_coco: { name: '椰子', type: 'fresh', lv: 30, price: 265, cost: 159, keep: 4, nw: 13 }, f_mango: { name: '芒果', type: 'fresh', lv: 32, price: 285, cost: 171, keep: 2, nw: 13 }, v_potato: { name: '馬鈴薯', type: 'fresh', lv: 20, price: 150, cost: 90, keep: 4, nw: 13 },
    v_carrot: { name: '紅蘿蔔', type: 'fresh', lv: 20, price: 155, cost: 93, keep: 4, nw: 13 }, v_onion: { name: '洋蔥', type: 'fresh', lv: 21, price: 160, cost: 96, keep: 4, nw: 13 }, v_lettuce: { name: '萵苣', type: 'fresh', lv: 21, price: 165, cost: 99, keep: 2, nw: 13 },
    v_tomato: { name: '番茄', type: 'fresh', lv: 22, price: 175, cost: 105, keep: 3, nw: 13 }, v_garlic: { name: '大蒜', type: 'fresh', lv: 23, price: 185, cost: 111, keep: 4, nw: 13 }, v_corn: { name: '玉米', type: 'fresh', lv: 23, price: 190, cost: 114, keep: 3, nw: 13 },
    v_broc: { name: '花椰菜', type: 'fresh', lv: 24, price: 210, cost: 126, keep: 3, nw: 13 }, v_pumpkin: { name: '南瓜', type: 'fresh', lv: 26, price: 235, cost: 141, keep: 4, nw: 13 }, e_mint: { name: '薄荷', type: 'fresh', lv: 22, price: 180, cost: 108, keep: 2, nw: 13 },
    e_basil: { name: '羅勒', type: 'fresh', lv: 23, price: 190, cost: 114, keep: 2, nw: 13 }, e_rosem: { name: '迷迭香', type: 'fresh', lv: 24, price: 205, cost: 123, keep: 3, nw: 13 }, e_cham: { name: '洋甘菊', type: 'fresh', lv: 26, price: 230, cost: 138, keep: 3, nw: 13 },
    e_violet: { name: '紫羅蘭', type: 'fresh', lv: 28, price: 250, cost: 150, keep: 2, nw: 13 }, e_rose: { name: '食用玫瑰', type: 'fresh', lv: 30, price: 270, cost: 162, keep: 2, nw: 13 }, e_pea: { name: '蝶豆花', type: 'fresh', lv: 33, price: 290, cost: 174, keep: 3, nw: 13 },
    o_butter: { name: '奶油', type: 'cold', lv: 20, price: 180, cost: 108, keep: 4, nw: 13 }, o_cream: { name: '鮮奶油', type: 'cold', lv: 22, price: 230, cost: 138, keep: 3, nw: 13 }, o_cheese: { name: '起司', type: 'cold', lv: 24, price: 300, cost: 180, keep: 4, nw: 13 },
    /* 食材雜貨 */
    g_rice: { name: '月光白米', type: 'snack', lv: 20, price: 190, cost: 114, nw: 6 }, g_tea: { name: '高山茶葉', type: 'snack', lv: 22, price: 210, cost: 126, nw: 6 }, g_honey: { name: '琥珀花蜜', type: 'snack', lv: 24, price: 230, cost: 138, nw: 6 },
    g_nut: { name: '森林栗子', type: 'snack', lv: 26, price: 250, cost: 150, nw: 6 }, g_cocoa: { name: '可可粉', type: 'snack', lv: 32, price: 290, cost: 174, nw: 6 }, g_coffee: { name: '莊園咖啡豆', type: 'snack', lv: 40, price: 360, cost: 216, nw: 6 },
    /* 生活用品 */
    h_soap: { name: '彩虹香皂', type: 'snack', lv: 13, price: 180, cost: 108, nw: 6 }, h_towel: { name: '緞帶毛巾', type: 'gift', lv: 19, price: 300, cost: 180, nw: 6 }, h_candle: { name: '星光蠟燭', type: 'gift', lv: 23, price: 330, cost: 198, nw: 6 },
    h_book: { name: '星語筆記本', type: 'gift', lv: 28, price: 390, cost: 234, nw: 6 }, h_pen: { name: '羽毛筆組', type: 'gift', lv: 36, price: 480, cost: 288, nw: 6 }, h_mug: { name: '貓咪馬克杯', type: 'gift', lv: 45, price: 580, cost: 348, nw: 6 },
    g_moon: { name: '月露珠', type: 'gift', lv: 50, price: 680, cost: 408, img: 'moon', nw: 6 },
    /* 雜貨（規則 43）：生活用品；k_ 是整包的清潔用品，sup＝和店內自己用的哪一種可以互相搬（H.move） */
    q_rag: { name: '抹布組', type: 'daily', lv: 3, price: 56, cost: 34, nw: 43 }, q_brush: { name: '木柄刷', type: 'daily', lv: 4, price: 64, cost: 38, nw: 43 }, q_bucket: { name: '水桶', type: 'daily', lv: 6, price: 98, cost: 59, nw: 43 }, q_broom: { name: '掃把畚箕組', type: 'daily', lv: 8, price: 145, cost: 87, nw: 43 }, q_basket: { name: '藤編收納籃', type: 'daily', lv: 11, price: 168, cost: 101, nw: 43 }, q_hanger: { name: '木衣架組', type: 'daily', lv: 12, price: 175, cost: 105, nw: 43 },
    q_umbrella: { name: '紫色雨傘', type: 'daily', lv: 14, price: 190, cost: 114, nw: 43 }, q_box: { name: '布面收納盒', type: 'daily', lv: 16, price: 202, cost: 121, nw: 43 }, q_pan: { name: '平底鍋', type: 'daily', lv: 18, price: 212, cost: 127, nw: 43 }, q_can: { name: '澆水壺', type: 'daily', lv: 21, price: 226, cost: 136, nw: 43 }, q_clock: { name: '雙鈴鬧鐘', type: 'daily', lv: 24, price: 240, cost: 144, nw: 43 }, q_pillow: { name: '星星抱枕', type: 'daily', lv: 28, price: 262, cost: 157, nw: 43 },
    k_tp: { name: '衛生紙（20 份）', type: 'daily', lv: 2, price: 34, cost: 20, sup: 'tp', nw: 43 }, k_soap: { name: '洗手乳（20 份）', type: 'daily', lv: 2, price: 34, cost: 20, sup: 'soap', nw: 43 }, k_det: { name: '清潔劑（10 份）', type: 'daily', lv: 3, price: 50, cost: 30, sup: 'det', nw: 43 }, k_aroma: { name: '芳香劑（5 份）', type: 'daily', lv: 5, price: 67, cost: 40, sup: 'aroma', nw: 43 }, k_bag: { name: '垃圾袋（10 份）', type: 'daily', lv: 6, price: 84, cost: 50, sup: 'bag', nw: 43 },
    /* 花店：切花有 keep，和生鮮一樣會過期；盆栽不會 */
    p_sprout: { name: '星苗小盆栽', type: 'flower', lv: 35, price: 260, cost: 156, nw: 7 }, p_daisy: { name: '雛菊花束', type: 'flower', lv: 35, price: 280, cost: 165, keep: 3, nw: 7 }, p_sun: { name: '向日葵花束', type: 'flower', lv: 36, price: 320, cost: 188, keep: 3, nw: 7 },
    p_rose: { name: '玫瑰花束', type: 'flower', lv: 38, price: 380, cost: 222, keep: 2, nw: 7 }, p_leaf: { name: '森語綠葉盆栽', type: 'flower', lv: 40, price: 400, cost: 240, nw: 7 }, p_pot: { name: '粉彩花盆', type: 'flower', lv: 42, price: 460, cost: 276, nw: 7 },
    p_tulip: { name: '虹彩鬱金香花束', type: 'flower', lv: 44, price: 520, cost: 305, keep: 2, nw: 7 }, p_lily: { name: '月牙百合花束', type: 'flower', lv: 48, price: 640, cost: 376, keep: 3, nw: 7 },
    /* 魔法道具：只是商品，沒有能力 */
    m_blue: { name: '藍月藥水', type: 'magic', lv: 35, price: 320, cost: 192, nw: 7 }, m_dust: { name: '星塵罐', type: 'magic', lv: 36, price: 360, cost: 216, nw: 7 }, m_scroll: { name: '魔法卷軸', type: 'magic', lv: 38, price: 420, cost: 252, nw: 7 },
    m_card: { name: '森林魔法牌', type: 'magic', lv: 40, price: 480, cost: 288, nw: 7 }, m_key: { name: '古銅星鑰', type: 'magic', lv: 42, price: 540, cost: 324, nw: 7 }, m_gem: { name: '紫晶簇', type: 'magic', lv: 45, price: 620, cost: 372, nw: 7 },
    m_star: { name: '星光藥水', type: 'magic', lv: 48, price: 720, cost: 432, nw: 7 }, m_lamp: { name: '月亮夜燈', type: 'magic', lv: 50, price: 860, cost: 516, nw: 7 }
  };
  /* 自己做的商品：代號、名稱、售價、圖片都和料理相同 */
  var MAKE = { cake: ['pudding', 'tart', 'shortcake', 'chestcake', 'macaron', 'parfait', 'cloudpudding', 'flowercake', 'nightcake'], bread: ['cookie', 'toast', 'croissant'], drink: ['lemonade', 'bubbletea', 'orangejuice', 'berryfizz', 'yogurt', 'starfizz', 'smoothie', 'moonpotion', 'nectar'] };
  Object.keys(MAKE).forEach(function (t) { MAKE[t].forEach(function (k) { var d = C.dish[k]; C.goods[k] = { name: d.name, type: t, lv: d.lv, price: d.price, dish: 1 }; }); });
  var MORE = { cake: ['choccake', 'matchacake', 'cheesecake', 'hazeleclair', 'crepecake', 'violetmousse'], bread: ['butterbun', 'berrydonut', 'garlicbread', 'chocdonut', 'cinnaroll', 'bluemuffin', 'chocpain', 'maplestar'] }; // 規則 28：其他甜點和麵包也可以放進櫃子
  Object.keys(MORE).forEach(function (t) { MORE[t].forEach(function (k) { var d = C.dish[k]; C.goods[k] = { name: d.name, type: t, lv: d.lv, price: d.price, dish: 1, nw: 28 }; }); });
  ['riceball', 'hamtoast', 'cornsoup', 'moonsand', 'pumpkin', 'gratin', 'skewer', 'drumstick'].forEach(function (k) { var d = C.dish[k]; C.goods[k] = { name: d.name, type: 'hot', lv: d.lv, price: d.price, dish: 1, keep: 2, nw: 35 }; }); // 規則 35：熟食，只能放保溫櫃；做好那天算起賣 2 個營業日
  /* 規則 42：點餐菜單上的料理全部都可以放進櫃子。麵包、餅乾放麵包架和一般貨架，甜點放蛋糕櫃，飲料放飲料櫃，熱食放保溫櫃，冷食放冷藏櫃；熱食、冷食一樣賣 2 個營業日 */
  var CHILL = {}; ['salad', 'it_bow', 'it_caprese', 'it_melon', 'us_cereal', 'us_caesar', 'fr_vichy', 'fr_nicoise', 'fr_goat', 'jp_nigiri', 'jp_salmon', 'jp_tamago', 'jp_maki', 'jp_ikura', 'jp_inari', 'jp_kaisen', 'jp_soba'].forEach(function (k) { CHILL[k] = 1; });
  Object.keys(C.dish).forEach(function (k) { if (C.goods[k]) return; var d = C.dish[k], t = CHILL[k] ? 'cold' : d.cat === 'meal' ? 'hot' : d.cat === 'drink' ? 'drink' : d.cat === 'bake' || d.cu === 'ck' ? 'bread' : 'cake'; C.goods[k] = { name: d.name, type: t, lv: d.lv, price: d.price, dish: 1, nw: 42 }; if (t === 'hot' || t === 'cold') C.goods[k].keep = 2; });
  /* 規則 36：整顆蛋糕和切片。不在點餐菜單上，所以做法寫在商品自己身上（用 C.rec 讀）。整顆用烤箱做、只能外帶；切片不能烤，只能在蛋糕裝飾台把倉庫裡的整顆切開。日期跟著整顆走 */
  var CAKE = {
    kw_straw: { name: '草莓蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 9, price: 480, dish: 1, whole: 1, keep: 3, sec: 24, eq: 'oven', exp: 96, use: { flour: 6, egg: 6, cream: 3, berry: 8, sugar: 6 }, nw: 36 }, ks_straw: { name: '草莓蛋糕切片', type: 'cake', cat: 'sweet', lv: 9, price: 88, dish: 1, cut: 'kw_straw', keep: 3, exp: 18, nw: 36 },
    kw_forest: { name: '黑森林蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 16, price: 540, dish: 1, whole: 1, keep: 3, sec: 26, eq: 'oven', exp: 108, use: { flour: 6, choc: 6, egg: 5, cream: 4, berry: 3 }, nw: 36 }, ks_forest: { name: '黑森林蛋糕切片', type: 'cake', cat: 'sweet', lv: 16, price: 100, dish: 1, cut: 'kw_forest', keep: 3, exp: 20, nw: 36 },
    kw_matcha: { name: '抹茶栗子蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 21, price: 620, dish: 1, whole: 1, keep: 3, sec: 28, eq: 'oven', exp: 124, use: { flour: 6, matcha: 6, nut: 4, cream: 4, egg: 4 }, nw: 36 }, ks_matcha: { name: '抹茶栗子蛋糕切片', type: 'cake', cat: 'sweet', lv: 21, price: 115, dish: 1, cut: 'kw_matcha', keep: 3, exp: 23, nw: 36 },
    kw_cheese: { name: '藍莓起司蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 29, price: 730, dish: 1, whole: 1, keep: 3, sec: 28, eq: 'oven', exp: 146, use: { cheese: 10, blue: 8, egg: 4, flour: 3 }, nw: 36 }, ks_cheese: { name: '藍莓起司蛋糕切片', type: 'cake', cat: 'sweet', lv: 29, price: 135, dish: 1, cut: 'kw_cheese', keep: 3, exp: 27, nw: 36 },
    kw_lemon: { name: '檸檬蛋白塔（整顆）', type: 'cake', cat: 'sweet', lv: 33, price: 780, dish: 1, whole: 1, keep: 3, sec: 28, eq: 'oven', exp: 156, use: { flour: 8, butter: 8, lemon: 12, egg: 10, sugar: 8 }, nw: 36 }, ks_lemon: { name: '檸檬蛋白塔切片', type: 'cake', cat: 'sweet', lv: 33, price: 145, dish: 1, cut: 'kw_lemon', keep: 3, exp: 29, nw: 36 },
    kw_star: { name: '星空蛋糕（整顆）', type: 'cake', cat: 'sweet', lv: 47, price: 1080, dish: 1, whole: 1, keep: 3, sec: 34, eq: 'oven', exp: 216, use: { flour: 6, egg: 8, cream: 8, violet: 8, star: 10 }, nw: 36 }, ks_star: { name: '星空蛋糕切片', type: 'cake', cat: 'sweet', lv: 47, price: 200, dish: 1, cut: 'kw_star', keep: 3, exp: 40, nw: 36 },
    /* 生日蛋糕（規則 38）：只接預約，不放貨架（沒有櫃子收 bday 這一類），不切片 */
    kb_bear: { name: '小熊生日蛋糕', type: 'bday', cat: 'sweet', lv: 14, price: 980, dish: 1, bday: 1, keep: 3, sec: 14.3, eq: 'oven', exp: 196, use: { flour: 10, egg: 10, cream: 6, berry: 12, sugar: 10 }, nw: 38 }, kb_star: { name: '星空雙層蛋糕', type: 'bday', cat: 'sweet', lv: 35, price: 1880, dish: 1, bday: 1, keep: 3, sec: 17.9, eq: 'oven', exp: 376, use: { flour: 10, egg: 12, cream: 12, violet: 12, star: 14 }, nw: 38 }
  };
  /* 規則 41：36 種新口味，做法和上面 6 種相同。每一筆「代號|名稱|等級|整顆售價|切片售價|烤的秒數|整顆的食譜」 */
  [
    'shiba|柴犬蛋糕|10|490|90|24|flour6 egg5 maple3 butter3 cream4',
    'orange|柳橙鮮奶油蛋糕|11|500|90|25|flour6 egg5 orange9 cream5 sugar4',
    'panda|熊貓蛋糕|12|510|95|25|flour6 egg5 choc4 cream7 sugar4',
    'chick|小雞蛋糕|13|510|95|25|flour6 egg7 lemon5 cream6 sugar4',
    'frog|青蛙蛋糕|14|520|95|25|flour6 egg5 matcha4 cream7 sugar4',
    'bean|紅豆牛奶蛋糕|15|530|100|26|flour6 egg5 milk8 bean10 cream4',
    'apple|蘋果肉桂派|17|560|105|26|flour8 butter6 apple10 cinna4 sugar4',
    'pine|鳳梨翻轉蛋糕|18|570|105|26|flour6 egg5 butter5 pine10 brown6',
    'pumpkin|南瓜派|19|590|110|27|flour8 butter6 pumpkin12 egg5 cream3',
    'velvet|紅絲絨蛋糕|20|600|110|27|flour6 egg6 cocoa4 berry5 cheese5',
    'rabbit|白兔棉花糖蛋糕|22|630|120|27|flour6 egg6 cream10 sugar8 vanil2',
    'sakura|春天櫻花蛋糕|23|650|120|28|flour6 egg5 cream8 straw8 sugar4',
    'peach|水蜜桃蛋糕|24|660|125|28|flour6 egg5 peach12 cream7',
    'peanut|花生巧克力蛋糕|25|680|125|28|flour6 egg5 peanut10 choc8 butter3',
    'mango|芒果蛋糕|26|690|130|28|flour6 egg5 mango12 cream7',
    'penguin|企鵝蛋糕|27|700|130|29|flour6 egg6 blue8 cream9',
    'sesame|黑芝麻蛋糕|28|720|135|29|flour6 egg7 hazel8 cream9 milk2',
    'tiramisu|提拉米蘇|30|740|140|30|coffee8 cheese8 egg6 cocoa6 cream3',
    'kiwi|奇異果優格蛋糕|31|760|140|30|flour6 egg5 kiwi14 milk8 cream7',
    'cherry|櫻桃格紋派|32|770|145|30|flour9 butter8 cherry12 sugar8',
    'melon|夏天西瓜蛋糕|34|800|150|31|flour6 egg6 melon16 cream9 matcha2',
    'maple|秋天楓葉蛋糕|35|820|155|31|flour6 egg6 maple10 butter8 cream5',
    'grape|葡萄蛋糕|36|840|155|31|flour6 egg6 grape15 cream9',
    'earl|伯爵茶蛋糕|37|870|160|31|flour6 egg6 tea14 lemon5 cream10 honey4',
    'caramel|海鹽焦糖杏仁蛋糕|38|890|165|32|flour6 egg6 almond9 butter10 brown8 salt4 cream3',
    'blackcat|黑貓巧克力蛋糕|39|910|170|32|flour6 egg6 choc15 cocoa5 cream4',
    'lantern|南瓜燈蛋糕|40|930|175|32|flour6 egg6 pumpkin18 butter8 cream8 cinna1',
    'owl|貓頭鷹蛋糕|41|950|175|32|flour6 egg6 hazel10 choc8 cream7',
    'rose|莓果玫瑰蛋糕|42|970|180|33|flour6 egg6 berry12 rose6 cream5',
    'forest2|森林蘑菇蛋糕|43|990|185|33|flour6 egg6 choc10 matcha7 cream7',
    'snow|冬天雪人蛋糕|44|1020|190|33|flour6 egg8 cream14 milk8 sugar10 vanil1',
    'wreath|聖誕花圈蛋糕|45|1040|190|33|flour6 egg7 berry9 cream10 matcha5',
    'rainbow|彩虹雲朵蛋糕|46|1060|195|34|flour6 egg8 cream11 berry4 lemon4 blue4 orange3',
    'sea|月光海洋蛋糕|49|1120|210|35|flour6 egg8 cream10 blue8 moon3',
    'sunset|夕陽鏡面蛋糕|52|1190|220|35|flour6 egg8 orange10 berry8 cream9 honey6',
    'royal|皇家紫金蛋糕|56|1270|235|36|flour6 egg10 cream12 violet10 star9'
  ].forEach(function (s) { var a = s.split('|'), u = {}; a[6].split(' ').forEach(function (x) { var m = /^([a-z]+)(\d+)$/.exec(x); u[m[1]] = +m[2]; }); CAKE['kw_' + a[0]] = { name: a[1] + '（整顆）', type: 'cake', cat: 'sweet', lv: +a[2], price: +a[3], dish: 1, whole: 1, keep: 3, sec: +a[5], eq: 'oven', exp: Math.round(a[3] / 5), use: u, nw: 41 }; CAKE['ks_' + a[0]] = { name: a[1] + '切片', type: 'cake', cat: 'sweet', lv: +a[2], price: +a[4], dish: 1, cut: 'kw_' + a[0], keep: 3, exp: Math.round(a[4] / 5), nw: 41 }; });
  Object.keys(CAKE).forEach(function (k) { C.goods[k] = CAKE[k]; });
  /* 規則 40：切片可以放上點餐菜單，只用現有的切片供餐，不請廚師現做。C.md＝點得到的東西：料理加上切片（查訂單用）；C.dish 仍然只有料理 */
  C.md = Object.create(C.dish); Object.keys(CAKE).forEach(function (k) { var g = CAKE[k]; if (g.cut) C.md[k] = { name: g.name, cat: g.cat, lv: g.lv, price: g.price, sec: F.slc.sec, eq: 'cut', use: {}, exp: g.exp }; });
  C.slice = function (k) { return !!F.slc && !!F.stk && !!F.cake && has(C.goods, k) && !!C.goods[k].cut; };
  C.sliced = function (S) { return S.menu.filter(function (k) { return C.slice(k) && S.lv >= C.goods[k].lv && C.stk.on(S) && C.biz.food(S); }); }; // 菜單上開著的切片
  var NONE = { wh: 0, goods: {}, shelf: {}, price: {}, bake: [], kept: {} };
  function get(S) { return S.shop || NONE; } // 只讀；還沒有貨架時是空的
  function make(S) { return S.shop = S.shop || { wh: 0, goods: {}, shelf: {}, price: {}, bake: [], kept: {}, next: 3 }; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function item(S, id) { var m = R.get(S).id; return has(m, id) ? m[id] : undefined; }
  function sh(S, id) { var it = item(S, id); return it && C.fu[it.k].shelf && has(get(S).shelf, id) ? get(S).shelf[id] : null; }
  function conf(S, id) { return C.fu[item(S, id).k].shelf; }
  function list(S) { return R.role(S, 'shelf').filter(function (it) { return has(get(S).shelf, it.id); }); }
  function from(t) { return Math.min.apply(null, Object.keys(C.fu).filter(function (k) { return C.fu[k].shelf && C.fu[k].shelf.take.indexOf(t) >= 0; }).map(function (k) { return C.fu[k].lv; })); } // 幾級才有貨架可以放這一類商品
  function size(f) { return f.n || f.rows * f.per; }                    // 這種貨架總共有幾格
  function cap(S, id) { return conf(S, id).cap[sh(S, id).lv - 1]; }        // 目前等級開放幾格
  /* 格位在貨架上的位置：y 左右、z 高度（單位是一格）。從最上層開始編號，商品都站在貨架的中線上 */

  /* ---------- 成品倉庫 ---------- */
  function room(S) { return Q.wh[get(S).wh][0]; }
  function total(S) { var g = get(S).goods, n = 0, k; for (k in g) n += g[k][0]; return n; }
  function ships(S) { return get(S).ship || []; } // 還在路上的貨
  function left(S) { return room(S) - total(S) - ships(S).reduce(function (s, x) { return s + x.n; }, 0) - C.stk.held(S) - S.workers.reduce(function (s, w) { return s + (w.hl && w.box ? w.box.length : 0); }, 0) - C.bday.held(S); } // 在路上的、留給預約客人的也先佔位子
  function today(S) { return S.day.no + (S.day.st === 'closed' ? 1 : 0); }
  function have(S, k) { var g = get(S).goods; return has(g, k) ? g[k][0] : 0; }
  /* 生鮮另外記每一批是哪天進的：S.shop.lots[商品]＝[[件數, 第幾天]…]，舊的在前面、先拿 */
  function put(S, k, n, cost, day) { var P = make(S), g = P.goods, b = g[k] = has(g, k) ? g[k] : [0, 0], L, i; b[0] += n; b[1] += cost; if (!C.goods[k].keep) return; if (!(day >= 0)) day = today(S); P.lots = P.lots || {}; L = P.lots[k] = P.lots[k] || []; for (i = 0; i < L.length && L[i][1] < day; i++); if (L[i] && L[i][1] === day) L[i][0] += n; else L.splice(i, 0, [n, day]); }
  var LOT = 0; // 剛剛從倉庫拿出來的那一件是第幾天進的
  function unit(k, c, seq) { var o = [k, c, seq]; if (C.goods[k].keep) o.push(LOT); return o; } // 放到貨架格子裡的一件
  function out(S, k) { // 取出一件，回傳成本；沒有＝-1
    var g = get(S).goods, b = has(g, k) && g[k], c; if (!b || b[0] < 1) return -1; c = Math.round(b[1] / b[0]); if (b[0] === 1) c = b[1]; b[0]--; b[1] -= c; if (!b[0]) delete g[k]; if (C.goods[k].keep) { var L = S.shop.lots && S.shop.lots[k]; LOT = L && L.length ? L[0][1] : today(S); if (L && L.length && !--L[0][0]) L.shift(); if (L && !L.length) delete S.shop.lots[k]; } return c;
  }
  function value(S) { // 成品的總成本：倉庫＋貨架＋購物籃＋補貨員手上＋還沒領的烘焙
    var P = get(S), v = 0, k; for (k in P.goods) v += P.goods[k][1]; for (k in P.shelf) P.shelf[k].on.forEach(function (o) { if (o) v += o[1]; }); P.bake.forEach(function (b) { v += b.cost; }); ships(S).forEach(function (x) { v += x.cost; });
    S.guests.forEach(function (g) { if (g.buy) g.buy.cart.forEach(function (c) { v += c[2]; }); }); S.workers.forEach(function (w) { (w.box || []).forEach(function (b) { v += b[1]; }); }); return v + (P.pk || 0) * (F.cake ? F.cake.wrap.cost : 0) + C.bday.value(S) + C.stk.value(S);
  }
  function count(S, k) { // 這個商品在各處有幾件
    var P = get(S), o = { wh: have(S, k), shelf: 0, cart: 0, box: 0, bake: 0, ship: ships(S).reduce(function (s, x) { return s + (x.cart[k] || 0); }, 0) }, i; for (i in P.shelf) P.shelf[i].on.forEach(function (x) { if (x && x[0] === k) o.shelf++; }); P.bake.forEach(function (b) { if (b.dish === k) o.bake += b.n - C.stk.booked(S, b.id); });
    S.guests.forEach(function (g) { if (g.buy) g.buy.cart.forEach(function (c) { if (c[0] === k) o.cart++; }); }); S.workers.forEach(function (w) { (w.box || []).forEach(function (b) { if (b[0] === k) o.box++; }); }); return o;
  }
  function stock(S, cart) { // 向供應商進貨；回傳錯誤訊息，成功＝''
    var K = Object.keys(cart), c = 0, n = 0, bad = ''; K.forEach(function (k) { var g = C.goods[k]; if (g.dish) bad = '這是自己做的商品'; else if (S.lv < C.biz.lvG(S, k)) bad = g.name + '要 ' + g.lv + ' 級才能進貨'; c += (g.cost || 0) * cart[k]; n += cart[k]; });
    if (bad) return bad; if (!n) return '沒有可以進貨的商品'; if (n > left(S)) return '成品倉庫放不下，還能放 ' + Math.max(0, left(S)) + ' 件'; if (!E.post(S, E.tx(S, 'goods'), 'ing', -c, K.map(function (k) { return k + '×' + cart[k]; }).join(' '))) return '咖啡幣不夠';
    K.forEach(function (k) { put(S, k, cart[k], cart[k] * C.goods[k].cost); }); S.day.s.buy += c; S.day.s.buyg = (S.day.s.buyg || 0) + c; return '';
  }
  /* ---------- 供應商：便宜，但是要等送貨 ---------- */
  function supplier(key) { return Q.sup.filter(function (s) { return s.key === key; })[0]; }
  function quote(key, cart) { return Math.round(bill(cart) * supplier(key).rate); }
  function order(S, key, cart) {
    var s = supplier(key), K = Object.keys(cart), n = 0, bad = '', c; if (!s) return '沒有這個供應商'; if (S.lv < s.lv) return '店鋪 ' + s.lv + ' 級才能向' + s.name + '訂貨'; K.forEach(function (k) { var g = C.goods[k]; if (g.dish || s.types.indexOf(g.type) < 0) bad = s.name + '沒有賣' + g.name; else if (S.lv < C.biz.lvG(S, k)) bad = g.name + '要 ' + g.lv + ' 級才能進貨'; n += cart[k]; });
    if (bad) return bad; if (n < s.min) return s.name + '一次至少要訂 ' + s.min + ' 件'; if (ships(S).filter(function (x) { return !x.ok; }).length >= Q.ships) return '已經有 ' + Q.ships + ' 批貨在路上'; if (n > left(S)) return '成品倉庫放不下，還能放 ' + Math.max(0, left(S)) + ' 件'; c = quote(key, cart); if (!E.post(S, E.tx(S, 'ship'), 'ing', -c, key + ' ' + K.map(function (k) { return k + '×' + cart[k]; }).join(' '))) return '咖啡幣不夠';
    var P = make(S), o = {}; K.forEach(function (k) { o[k] = cart[k]; }); P.ship = P.ship || []; P.ship.push({ id: 't' + (++S.seq), sup: key, cart: o, n: n, cost: c, t: 0, sec: s.sec }); S.day.s.buy += c; S.day.s.buyg = (S.day.s.buyg || 0) + c; return '';
  }
  /* 配送接收區（規則 30）：S.shop.rc＝當接收區的平板車。批發商的貨到了先留在 ship 裡（ok＝1，還沒進倉庫、不能賣），補貨員一趟一趟搬；t 之後的 w＝幾秒沒有人來搬 */
  function dock(S) { var P = S.shop, it = F.recv && P && P.rc && !P.view && item(S, P.rc); if (!it || it.k !== F.recv.k) return null; return R.reach(S, it, 0) ? it : null; } // 走不到就當作沒有
  function landed(S, id) { return ships(S).filter(function (x) { return x.ok && (!id || x.id === id); }); }
  function canHaul(S, id) { return !!dock(S) && landed(S, id).length > 0; }
  function hauls(S) { if (!canHaul(S)) return []; return landed(S).map(function (x) { var dry = list(S).some(function (it) { return gaps(S, it.id).some(function (i) { var k = sh(S, it.id).set[i]; return x.cart[k] && !have(S, k); }); }); return [x.id, dry ? -0.5 : 0.5]; }); } // 貨架正在等這批貨就先搬
  function lift(x) { var k = Object.keys(x.cart)[0], q = C.goods[k].cost, all = bill(x.cart), c = x.n === 1 ? x.cost : Math.round(x.cost * q / all); x.cart[k]--; if (!x.cart[k]) delete x.cart[k]; x.n--; x.cost -= c; return [k, c, x.day]; } // 拿一件，成本跟著走
  function haul(S, w, j, t) {
    var Q = F.recv, x = landed(S, j.ref)[0], n, p; if (!w.step) { if (!x || !dock(S)) return 'done'; n = Math.min(x.n, Q.box + Q.ab * (w.ab || 3)); if (t < Q.load + Q.each * n) return ''; w.box = []; w.hl = 1; while (n--) w.box.push(lift(x)); x.w = 0; if (!x.n) S.shop.ship.splice(S.shop.ship.indexOf(x), 1); p = depot(S); w.step = 1; w.st = 'go'; w.tx = null; if (!X.go(S, w, p[0], p[1])) return 'did'; return ''; }
    return t < Q.put ? '' : 'did'; // 手上的由 unbox 放進倉庫
  }
  function setDock(S, id) { if (!F.recv) return '雲端還沒更新，暫時不能使用'; var it = id && item(S, id), P; if (!id) { if (S.shop) delete S.shop.rc; return ''; } if (!it || it.k !== F.recv.k) return '只有' + C.fu[F.recv.k].name + '可以當接收區'; P = make(S); P.rc = id; return ''; }
  function ride(S, dt, away) { // 送貨時間往前走，到了就進倉庫
    var P = S.shop; if (!P || !P.ship || !P.ship.length) return 0; var n = 0; P.ship.forEach(function (x) { x.t += dt; }); var dk = !away && dock(S), busy = function (x) { return S.jobs.some(function (j) { return j.k === 'haul' && j.by && j.ref === x.id; }); }; P.ship = P.ship.filter(function (x) { if (x.t < x.sec) return true; if (dk) { if (!x.ok) { x.ok = 1; x.day = today(S); x.w = 0; X.ev('landed', { sup: x.sup, n: x.n }); return true; } x.w = busy(x) ? 0 : x.w + dt; if (x.w < F.recv.wait) return true; } var K = Object.keys(x.cart), full = bill(x.cart), rest = x.cost; K.forEach(function (k, i) { var c = i === K.length - 1 ? rest : Math.round(x.cost * C.goods[k].cost * x.cart[k] / full); rest -= c; put(S, k, x.cart[k], c, x.day); }); n += x.n; X.ev('arrive', { sup: x.sup, n: x.n }); return false; }); return n;
  }
  function pass(S, sec) { return sec > 0 ? ride(S, Math.floor(sec), 1) : 0; } // 離開遊戲的時間
  function restock(S, keep) { // 店長：貨架上設定要賣的商品，倉庫低於設定的件數就向街角批發補。keep＝要留下來的錢
    if (get(S).view) return 0; var want = {}, o = {}, n = 0, sp = left(S), U = C.pur, v = 0; list(S).forEach(function (it) { if (shut(S, it.id)) return; var s = sh(S, it.id), m = cap(S, it.id), i; for (i = 0; i < m; i++) if (s.set[i] && !C.goods[s.set[i]].dish && !no(S, 'buy', s.set[i]) && sold(S, it, s.set[i])) want[s.set[i]] = 1; });
    Object.keys(want).sort(function (a, b) { return have(S, a) - have(S, b); }).forEach(function (k) { var g = C.goods[k], a = count(S, k), r = U.line(S, 'goods', k, S.auto.gk || F.auto.goods), h = a.wh + a.ship + reserve(S, k), q; if (h >= r[0] || S.lv < C.biz.lvG(S, k) || sp < 1) return; q = U.most(S, keep, g.cost, Math.min(r[1] - h, sp), v); if (q < 1) return; o[k] = q; n += q; sp -= q; v += q * g.cost; }); if (!n || stock(S, o)) return 0; U.spend(S, v); return n;
  }
  function spoil(S) { // 打烊時丟掉過期的生鮮，成本算進浪費
    var P = S.shop, n = 0, v = 0, old = function (k, day) { return C.goods[k].keep && day + C.goods[k].keep - 1 <= S.day.no; }; if (!P || P.view) return 0;
    Object.keys(P.lots || {}).forEach(function (k) { while (P.lots[k] && old(k, P.lots[k][0][1])) { var w = out(S, k); v += w; n++; C.rep.add(S, C.rep.kind(S, k), 'w', w); } }); Object.keys(P.shelf).forEach(function (i) { P.shelf[i].on.forEach(function (o, a) { if (o && old(o[0], o[3])) { v += o[1]; n++; C.rep.add(S, C.rep.kind(S, o[0], item(S, i)), 'w', o[1]); P.shelf[i].on[a] = 0; } }); });
    if (n) { S.day.s.waste += v; S.day.s.spoil = (S.day.s.spoil || 0) + n; X.ev('spoil', { n: n }); } return n;
  }
  function last(k, day, S) { return C.goods[k].keep ? day + C.goods[k].keep - today(S) : 0; } // 還能賣幾天（含今天）
  function bill(cart) { return Object.keys(cart).reduce(function (s, k) { return s + (C.goods[k].cost || 0) * cart[k]; }, 0); }
  function whUp(S, n) { var i = get(S).wh + 1, w = Q.wh[i]; if (!w) return '倉庫已經是最大的'; if (n !== w[0]) return '倉庫已經更新，請再確認一次'; if (S.lv < w[2]) return w[2] + ' 級才能擴充'; if (!E.post(S, 'wh-' + w[0], 'fu', -w[1], '')) return '咖啡幣不夠'; S.day.s.other += w[1]; make(S).wh = i; return ''; }

  /* ---------- 貨架 ---------- */
  function fit(S) { if (S.shop) list(S).forEach(function (it) { var s = S.shop.shelf[it.id], n = size(C.fu[it.k].shelf); if (s) while (s.set.length < n) { s.set.push(''); s.on.push(0); } }); } // 貨架改成更多層時，舊存檔補上空格，原本的商品不動
  function add(S, it) { // 擺出貨架：收起來過的，等級會留著
    var P = make(S), f = C.fu[it.k].shelf, n = size(f), kept = P.kept[it.k], lv = 1; if (kept && kept.length) { kept.sort(function (a, b) { return b - a; }); lv = kept.shift(); if (!kept.length) delete P.kept[it.k]; }
    P.shelf[it.id] = { lv: lv, set: fillA(n, ''), on: fillA(n, 0) };
  }
  function fillA(n, v) { var a = []; while (n--) a.push(v); return a; }
  function busy(S, it) { // 收回或賣出之前：東西放得回倉庫嗎
    if (S.shop && S.shop.bake.some(function (b) { return b.eq === it.id; })) return '這裡還在烘焙，先領取成品'; var s = C.fu[it.k].shelf && sh(S, it.id); if (!s) return ''; if (s.on.filter(Boolean).length > left(S)) return '成品倉庫放不下貨架上的商品'; return '';
  }
  function drop(S, it) { var s = C.fu[it.k].shelf && sh(S, it.id), P = S.shop; if (P && P.rc === it.id) delete P.rc; if (P && P.by) Object.keys(P.by).forEach(function (k) { if (P.by[k] === it.id) noBy(P, k); }); if (!s) return; if (P.tg && has(P.tg, it.id)) noTg(P, it.id); C.rset.drop(P, it.id); s.on.forEach(function (o) { if (o) put(S, o[0], 1, o[1], o[3]); }); if (s.lv > 1) (P.kept[it.k] = P.kept[it.k] || []).push(s.lv); delete P.shelf[it.id]; }
  function ok(S, id, i) { return i === -1 || i >= 0 && i < cap(S, id); }
  function set(S, id, i, k) { // 第 i 格（-1＝全部）要賣什麼；k＝'' 清空。格子裡的舊商品先退回倉庫
    var s = sh(S, id), f = s && conf(S, id), g = k && C.goods[k], n = 0, a, m; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; if (k && !g) return '沒有這個商品'; if (g && f.take.indexOf(g.type) < 0) return C.fu[item(S, id).k].name + '不能放' + C.goodsType[g.type]; if (g && S.lv < C.biz.lvG(S, k)) return g.lv + ' 級解鎖';
    m = cap(S, id); for (a = 0; a < m; a++) if ((i < 0 || a === i) && s.on[a] && s.on[a][0] !== k) n++; var x = n > left(S); if (x && !(F.swap && k && have(S, k) >= n)) return '成品倉庫放不下原本的商品'; for (a = 0; a < m; a++) if (i < 0 || a === i) { if (s.on[a] && s.on[a][0] !== k) { put(S, s.on[a][0], 1, s.on[a][1], s.on[a][3]); s.on[a] = 0; if (x) s.on[a] = unit(k, out(S, k), ++S.seq); } s.set[a] = k; } trimTg(S, id); return ''; // x：倉庫滿了，換下一件就立刻拿一件新的上架，總數不變
  }
  function gaps(S, id) { var s = sh(S, id), o = [], i, m; if (!s) return o; m = cap(S, id); var u = C.stk.slots(S, id); for (i = 0; i < m; i++) if (s.set[i] && !s.on[i] && !(u && u[i])) o.push(i); return o; } // 有設定商品、但是空著的格子
  /* 最低、目標庫存（規則 28）：S.shop.tg＝{ 櫃子編號: {商品: [最低, 目標]} }，只記改過的；沒有記＝補到滿。S.shop.by＝{ 商品: 設備編號 }，自動製作只用那一台 */
  function slots(S, id, k) { var s = sh(S, id), n = 0, i, m; if (!s) return 0; m = cap(S, id); for (i = 0; i < m; i++) if (s.set[i] === k) n++; return n; } // 這座櫃子有幾格要放這個商品
  function own(S, id) { var P = S.shop; return !!F.tgt && !!P && !!P.tg && has(P.tg, id) ? P.tg[id] : null; }
  function aim(S, id, k) { var n = slots(S, id, k), o = own(S, id), r = o && has(o, k) && o[k], b; if (!r) return [n, n]; b = Math.min(n, r[1]); return [Math.min(b, r[0]), b]; } // [最低, 目標]
  function holes(S, id) { var s = sh(S, id), L = gaps(S, id), q = {}; return !own(S, id) ? L : L.filter(function (i) { var k = s.set[i]; if (!has(q, k)) q[k] = aim(S, id, k)[1] - (slots(S, id, k) - L.filter(function (a) { return s.set[a] === k; }).length); return q[k]-- > 0; }); } // 補到目標還空著的格子
  function under(S, id) { var o = own(S, id), s = sh(S, id), it = item(S, id), L; if (!o || !s) return false; L = gaps(S, id); return Object.keys(o).some(function (k) { return sold(S, it, k) && slots(S, id, k) - L.filter(function (i) { return s.set[i] === k; }).length < aim(S, id, k)[0]; }); } // 有商品低於最低庫存
  function noTg(P, id) { delete P.tg[id]; if (!Object.keys(P.tg).length) delete P.tg; }
  function noBy(P, k) { delete P.by[k]; if (!Object.keys(P.by).length) delete P.by; }
  function trimTg(S, id) { var P = S.shop; if (!P.tg || !has(P.tg, id)) return; Object.keys(P.tg[id]).forEach(function (k) { if (!slots(S, id, k)) delete P.tg[id][k]; }); if (!Object.keys(P.tg[id]).length) noTg(P, id); } // 不賣了就不用記
  function setTg(S, id, k, a, b) { // b＝0：恢復成補到滿
    if (!F.tgt) return '雲端還沒更新，暫時不能使用'; var n = slots(S, id, k), P = S.shop; if (!n) return '這座櫃子沒有賣這個商品'; if (b === 0) a = b = n; if (a < 1 || b < a || b > n) return '最低要在 1 到目標之間，目標最多 ' + n + ' 件';
    if (a === n) { if (P.tg && has(P.tg, id) && has(P.tg[id], k)) { delete P.tg[id][k]; if (!Object.keys(P.tg[id]).length) noTg(P, id); } return ''; } P.tg = P.tg || {}; if (!has(P.tg, id)) P.tg[id] = {}; P.tg[id][k] = [a, b]; return '';
  }
  function setBy(S, k, eq) { // eq＝''：哪一台空著就用哪一台
    if (!F.tgt) return '雲端還沒更新，暫時不能使用'; var g = C.goods[k], it = eq && item(S, eq), P; if (g.cut) return '切片不用烤，在蛋糕裝飾台切'; if (!g.dish) return '這個商品不能自己做'; if (!eq) { if (S.shop && S.shop.by && has(S.shop.by, k)) noBy(S.shop, k); return ''; } if (!it || C.fu[it.k].role !== C.rec(k).eq) return '需要' + C.eqName[C.rec(k).eq]; P = make(S); P.by = P.by || {}; P.by[k] = eq; return '';
  }
  function byOf(S, k) { var P = S.shop; return F.tgt && P && P.by && has(P.by, k) ? P.by[k] : ''; }
  function lack(S, id, w, hold) { var h = {}, it = item(S, id), f = w && w.k, z = shut(S, id); return sh(S, id) ? (f ? holes : gaps)(S, id).filter(function (i) { var k = sh(S, id).set[i]; if (f && (no(S, 'fill', k) || !z && !sold(S, it, k) || z && hungry(S, k))) return false; h[k] = h[k] || hold && hold[k] || 0; return have(S, k) + (z ? 0 : reserve(S, k)) > h[k]++; }) : []; }
  /* 備貨櫃（規則 34）：倉庫沒貨的時候，從這裡拿去補開放的櫃子。商品是真的搬過去，總數不變 */
  function back_(S, k) { return C.rset.any(S) ? list(S).filter(function (it) { return shut(S, it.id) && sh(S, it.id).on.some(function (o) { return o && o[0] === k; }) && reach(S, it); }) : []; }
  function reserve(S, k) { return back_(S, k).reduce(function (n, it) { return n + sh(S, it.id).on.filter(function (o) { return o && o[0] === k; }).length; }, 0); }
  function pull(S, k, id) { // 從備貨櫃拿一件（id＝指定哪一座），先進來的先拿；回傳成本，沒有＝-1
    var s = null, b = -1; back_(S, k).forEach(function (it) { if (id && it.id !== id) return; var q = sh(S, it.id); q.on.forEach(function (o, i) { if (o && o[0] === k && (!s || o[2] < s.on[b][2])) { s = q; b = i; } }); }); if (!s) return -1; var o = s.on[b]; s.on[b] = 0; if (o.length > 3) LOT = o[3]; return o[1];
  }
  function hungry(S, k) { return list(S).some(function (it) { return !shut(S, it.id) && sold(S, it, k) && reach(S, it) && (rank(S, it.id) < C.rset.due(S, it.id) || under(S, it.id)) && holes(S, it.id).some(function (i) { return sh(S, it.id).set[i] === k; }); }); } // 有開放的櫃子正等著補這個商品，備貨櫃先不拿
  function source(S, id, w) { var L = lack(S, id, w), s = sh(S, id), b; if (!L.length || shut(S, id) || L.some(function (i) { return have(S, s.set[i]) > 0; })) return ''; b = back_(S, s.set[L[0]])[0]; return b ? b.id : ''; } // 要去哪裡拿：倉庫＝''，不然是備貨櫃的編號
  function held(S, w) { // 其他人已經要去倉庫拿的件數：同一件不會派兩個人去拿
    var o = {}; if (F.tgt) S.workers.forEach(function (q) { var j; if (q === w || !q.job || q.step) return; j = S.jobs.filter(function (x) { return x.id === q.job; })[0]; if (j && j.k === 'fill') lack(S, j.ref, q).slice(0, F.shop.box + (q.ab || 3)).forEach(function (i) { var k = sh(S, j.ref).set[i]; o[k] = (o[k] || 0) + 1; }); }); return o;
  } // 倉庫有貨、可以補的格子；w＝員工自己去補的時候，關掉自動補貨或停售的不補
  function fill(S, id, i, n) { // 從倉庫補貨：i＝第幾格（-1＝整個貨架），n＝最多補幾件（0＝補滿）
    var s = sh(S, id), L, o = []; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; L = gaps(S, id).filter(function (a) { return i < 0 || a === i; });
    if (!L.length) return s.set.some(function (k, a) { return k && a < cap(S, id) && (i < 0 || a === i); }) ? '貨架已經滿了' : '先設定要賣的商品'; L.some(function (a) { var k = s.set[a], c = out(S, k); if (c < 0 && !shut(S, id)) c = pull(S, k); if (c >= 0) { s.on[a] = unit(k, c, ++S.seq); o.push(a); } return n && o.length >= n; });
    if (!o.length) return '成品倉庫沒有' + C.goods[s.set[L[0]]].name + '，請先進貨或製作'; X.ev('fill', { id: id, L: o }); return '';
  }
  function off(S, id, i) { var s = sh(S, id), n = 0, a; if (!s) return '找不到貨架'; if (!ok(S, id, i)) return '這一格還沒有開放'; for (a = 0; a < s.on.length; a++) if (s.on[a] && (i < 0 || a === i)) n++; if (!n) return '沒有可以下架的商品'; if (n > left(S)) return '成品倉庫放不下'; for (a = 0; a < s.on.length; a++) if (s.on[a] && (i < 0 || a === i)) { put(S, s.on[a][0], 1, s.on[a][1], s.on[a][3]); s.on[a] = 0; } return ''; }
  function price(S, k) { var p = get(S).price; return has(p, k) ? p[k] : C.goods[k].price; }
  function limit(k) { var p = C.goods[k].price; return [Math.ceil(p * Q.price[0]), Math.floor(p * Q.price[1])]; }
  function setPrice(S, k, v) { var l = limit(k); if (v < l[0] || v > l[1]) return '售價要在 ' + l[0] + '～' + l[1] + ' 之間'; var p = make(S).price; if (v === C.goods[k].price) delete p[k]; else p[k] = v; return ''; }
  function upCost(S, id) { var s = sh(S, id); return s && s.lv < conf(S, id).cap.length ? Math.round(C.fu[item(S, id).k].price * Q.up[s.lv - 1]) : 0; }
  function up(S, id, lv) { // lv：玩家在畫面上看到要升到幾級，避免連點升兩次
    var s = sh(S, id), c = upCost(S, id), a; if (!s) return '找不到貨架'; if (!c) return '已經是最高等級'; if (lv !== s.lv + 1) return '貨架已經更新，請再確認一次'; if (!E.post(S, E.tx(S, 'shelf'), 'fu', -c, item(S, id).k)) return '咖啡幣不夠'; S.day.s.other += c; a = cap(S, id); s.lv++; for (; a < cap(S, id); a++) s.set[a] = s.set[a - 1] || ''; return '';
  }
  function info(S, id) { var s = sh(S, id), it = item(S, id), m = cap(S, id), n = 0, a = 0, z = 0, i; if (shut(S, id)) return { n: s.on.filter(Boolean).length, max: m, want: 0, sale: 0, low: false }; for (i = 0; i < m; i++) { if (s.on[i]) { n++; if (sold(S, it, s.on[i][0])) z++; } if (s.set[i] && sold(S, it, s.set[i])) a++; } var o = own(S, id), u; if (o) { Object.keys(o).forEach(function (k) { if (sold(S, it, k)) a -= slots(S, id, k) - aim(S, id, k)[1]; }); u = under(S, id); } return { n: n, max: m, want: a, sale: z, low: a > 0 && z < a * Q.low || !!u }; } // low＝庫存低於 25%

  /* ---------- 批量製作（蛋糕、麵包、飲料）：每台設備一次一批，不影響客人點的餐 ---------- */
  function bakeSec(k, n) { return Math.round(C.rec(k).sec * (Q.bake[0] + n * Q.bake[1])); }
  function most(k) { return C.goods[k].bday ? F.bday.max : C.goods[k].whole ? F.cake.batch : Q.batch; } // 一批最多幾份
  function bakeAt(S, id) { return get(S).bake.filter(function (b) { return b.eq === id; })[0]; }
  function bake(S, eq, k, n) {
    var it = item(S, eq), g = C.goods[k], u = {}, c; if (!g || !g.dish) return '這個商品不能自己做'; if (g.cut) return '切片不用烤，在蛋糕裝飾台切'; if (g.whole && !F.cake || g.bday && !F.bday) return '雲端還沒更新，暫時不能使用'; if (g.bday && n > C.bday.short(S, k)) return '只能做已經接單的數量'; if (no(S, 'make', k)) return g.name + '設定成不製作，到「商品設定」打開'; if (S.lv < g.lv) return g.lv + ' 級解鎖'; if (n < 1 || n > most(k)) return '一次可以做 1～' + most(k) + ' 份'; if (!it || C.fu[it.k].role !== C.rec(k).eq) return '需要' + C.eqName[C.rec(k).eq]; if (bakeAt(S, eq)) return '這台設備已經在製作了';
    Object.keys(C.rec(k).use).forEach(function (i) { u[i] = C.rec(k).use[i] * n; }); c = E.takeIng(S, u); if (c < 0) return '原料不夠'; var nb = { id: 'b' + (++S.seq), eq: eq, dish: k, n: n, cost: c, t: 0, sec: Math.round(bakeSec(k, n) * E.gearFx(S, eq)), ok: 0 }; if (g.keep) nb.day = today(S); make(S).bake.push(nb); X.ev('bake', { eq: eq }); return '';
  }
  function takeOne(b) { var c = b.n === 1 ? b.cost : Math.round(b.cost / b.n); b.n--; b.cost -= c; return c; }
  function aged(b) { return C.goods[b.dish].keep ? [b.day] : []; } // 會過期的商品，記下哪一天做的
  function bakeGet(S, id, to) { // to：1＝先放上貨架，放不下的進倉庫；0＝全部進倉庫。都放不下就留著等
    var P = S.shop, b = P && P.bake.filter(function (x) { return x.id === id; })[0], n; if (!b) return '已經領過了'; if (!b.ok) return '還沒有做好'; n = b.n;
    if (to) list(S).forEach(function (it) { var s = P.shelf[it.id], m = cap(S, it.id), i, o = [], t = C.goods[b.dish].type; if (conf(S, it.id).take.indexOf(t) < 0 || shut(S, it.id)) return; for (i = 0; i < m && b.n; i++) if (!s.on[i] && !(C.stk.slots(S, it.id) || {})[i] && (s.set[i] === b.dish || !s.set[i])) { s.set[i] = b.dish; s.on[i] = [b.dish, takeOne(b), ++S.seq].concat(aged(b)); o.push(i); } if (o.length) X.ev('fill', { id: it.id, L: o }); });
    while (b.n && left(S) > 0) put(S, b.dish, 1, takeOne(b), b.day); if (b.n === n) return '貨架和倉庫都滿了，先留在這裡'; if (!b.n) P.bake.splice(P.bake.indexOf(b), 1); return '';
  }

  /* ---------- 逛貨架的客人 ---------- */
  function reach(S, it) { return R.reach(S, it); } // 客人走得到正面才賣得出去；備貨櫃、裝飾台只要員工走得到
  function sells(S, g) { var o = {}; list(S).forEach(function (it) { if (!reach(S, it)) return; var s = S.shop.shelf[it.id], m = cap(S, it.id), i; for (i = 0; i < m; i++) { var k = s.set[i] || s.on[i] && s.on[i][0]; if (k && canGet(S, it, k, g)) o[k] = 1; } }); return Object.keys(o); }
  function crowd(S) { var o = Q.crowd[0]; Q.crowd.forEach(function (c) { if (S.lv >= c[0]) o = c; }); return o; } // 店鋪越高級，能同時招待的購物客人越多
  function flow(S) { // 每分鐘幾位：貨架越多、越滿，店鋪評價越高，來的人越多
    var n = 0, f = 0; list(S).forEach(function (it) { if (!reach(S, it) || C.rset.use(S, it.id) === 2) return; var i = info(S, it.id); if (i.want) f++; n += i.sale; }); return Math.min(crowd(S)[1], (f * Q.perShelf + n * Q.perItem) * (F.traffic.rateMin + (F.traffic.rateMax - F.traffic.rateMin) * (S.rate - 1) / 4) * (S.day.ev ? S.day.ev.guest : 1) * (C.biz.food(S) ? 1 : F.biz.flow));
  }
  var LIKE = { sweet: 'cake', bake: 'bread', drink: 'drink', meal: 'snack' };
  function spawn(S) {
    var L = sells(S), g, b, n; if (!L.length) return; X.spawn(S); g = S.guests[S.guests.length - 1]; b = Q.money[g.k] * (0.8 + X.rnd(S) * 0.5) * (1 + S.lv * 0.01);
    g.buy = { list: [], cart: [], money: Math.round(b), will: 1 + X.rnd(S) * Q.will, miss: 0, dear: 0, eat: X.rnd(S) < C.dine.share(S) ? 1 : 0, at: '', slot: -1 }; n = 1 + Math.floor(X.rnd(S) * Q.items); if (C.rset.any(S)) { L = sells(S, g); if (!L.length) return; }
    wish(S, g, L, n);
  }
  function wish(S, g, L, n) { // 從 L 裡挑 n 件放進想買的清單
    var w = function (x) { var p = price(S, x), q = C.goods[x], r = p / q.price; return p > g.buy.money ? 0.01 : C.biz.weight(S, x) * C.conv.weight(S, x) * (LIKE[C.guest[g.k].like] === q.type ? 2.2 : 1) * (q.type === 'daily' && F.daily ? F.daily.who[g.k] || 1 : 1) * Math.max(0.1, 2 - r); }; while (n-- > 0) g.buy.list.push(X.pick(S, L, w));
  }
  function pays(S, g, k) { var p = price(S, k); return p <= g.buy.money && p <= C.goods[k].price * g.buy.will; } // 買得起，也覺得值得
  function seek(S, id, g) { var s = sh(S, id), it = item(S, id), m = s ? cap(S, id) : 0, i; for (i = 0; i < m; i++) if (s.on[i] && canGet(S, it, s.on[i][0], g) && g.buy.list.indexOf(s.on[i][0]) >= 0 && pays(S, g, s.on[i][0])) return i; return -1; }
  function stand(S, g, it) { var h = R.here(S, g); return R.near(S, h[0], h[1], R.spots(S, it)); }
  function to(S, g, L) { // 走到最近的那一座
    var at = R.here(S, g), b = null, bd = 1e9, bp; L.forEach(function (it) { var p = stand(S, g, it), d; if (!p) return; d = R.dist(S, p[0], p[1])[at[1] * S.W + at[0]]; if (d < bd) { bd = d; b = it; bp = p; } }); if (!b || !X.go(S, g, bp[0], bp[1])) return false; g.buy.at = b.id; return true;
  }
  function liked(S, g) { // 架上有、買得起、還沒拿的，選最喜歡那一類裡最前面的
    var c = {}, L; g.buy.cart.forEach(function (o) { c[o[0]] = 1; }); L = sells(S, g).filter(function (k) { return !c[k] && pays(S, g, k) && list(S).some(function (it) { return canGet(S, it, k, g) && S.shop.shelf[it.id].on.some(function (o) { return o && o[0] === k; }); }); }); return L.filter(function (k) { return C.goods[k].type === LIKE[C.guest[g.k].like]; })[0] || L[0] || '';
  }
  function next(S, g) { // 下一個要去哪裡
    C.mind.basket(S, g); var b = g.buy, k, alt, L = list(S).filter(function (it) { return seek(S, it.id, g) >= 0; }); if (b.list.length && L.length && to(S, g, L)) { g.st = 'walk'; g.t = 0; return; }
    if (!b.list.length) return void (b.cart.length ? toPay(S, g) : none(S, g)); k = b.list[0]; L = sells(S, g); var any = list(S).some(function (it) { return canGet(S, it, k, g) && S.shop.shelf[it.id].on.some(function (o) { return o && o[0] === k; }); });
    if (any) { C.want.add(S, k, pays(S, g, k) ? 5 : 3); C.mind.hit(S, g, pays(S, g, k) ? 'A' : 'D'); b.list.shift(); b.dear++; return; } // 有貨，但是太貴
    alt = L.filter(function (x) { return x !== k && C.goods[x].type === C.goods[k].type && b.list.indexOf(x) < 0 && pays(S, g, x) && list(S).some(function (it) { return canGet(S, it, x, g) && S.shop.shelf[it.id].on.some(function (o) { return o && o[0] === x; }); }); });
    if (alt.length && X.rnd(S) < Q.swap) { C.want.add(S, k, 4); b.list[0] = X.pick(S, alt, function () { return 1; }); return; } // 改買同類的
    if (S.day.st === 'open' && pays(S, g, k) && to(S, g, list(S).filter(function (it) { return canGet(S, it, k, g) && S.shop.shelf[it.id].set.indexOf(k) >= 0; }))) { g.st = 'want'; g.t = 0; b.k = k; X.ev('out', { id: g.id, k: k, at: b.at }); return; }
    gone(S, g);
  }
  function gone(S, g) { C.want.add(S, g.buy.list[0], have(S, g.buy.list[0]) > 0 ? 2 : 1); C.rep.add(S, C.rep.kind(S, g.buy.list[0], item(S, g.buy.at)), 'm', 1); C.rset.miss(S, g); X.note(S, g, 'k', g.buy.at, g.buy.list[0]); g.buy.list.shift(); g.buy.miss++; S.day.s.miss = (S.day.s.miss || 0) + 1; }
  function none(S, g) { if (g.buy.miss) X.leave(S, g, 'angry', C.say.sold[0]); else { g.say = g.buy.dear || !C.rset.any(S) ? '有點貴，下次再說…' : '這裡的只能在店裡吃，下次再來！'; X.leave(S, g, 'leave', g.say); X.ev('say', g); } }
  function toPay(S, g) { g.st = 'pay'; g.t = 0; g.buy.t = S.now; X.setPat(g, F.guest.payPat); C.cake.ask(S, g); S.payq.push(g.id); }
  function guest(S, g, dt, qi, av) { // 回傳 true＝這一步處理完了；false＝交給原本的流程（結帳、內用、離開）
    if (g.bd && C.bday.guest(S, g, dt, qi, av)) return true; var b = g.buy, v = F.guest.speed, it, i, o; if (F.wc.line && g.tn === undefined && g.st === 'enter' && R.role(S, 'wc').length) g.tn = X.rnd(S) < F.wc.rate ? 2 + Math.floor(X.rnd(S) * 2) : 0; if (g.st === 'enter') { if (X.walk(g, v, dt) && !C.conv.fetch(S, g)) g.st = 'pick'; return true; } if (g.st === 'basket') { if (X.walk(g, v, dt)) C.conv.grab(S, g); return true; } if (g.st === 'mq' || g.st === 'heat') { C.conv.warm(S, g, dt, av); return true; } if (g.st === 'pick') { if (!(g.tn && b.cart.length && X.trip(S, g, 2, { st: 'pick' }))) next(S, g); return true; }
    if (g.st === 'walk') { it = item(S, b.at); if (!it) { g.st = 'pick'; return true; } if (!X.walk(g, v, dt)) return true; X.face(g, it.x, it.y); i = seek(S, b.at, g); if (i < 0) g.st = 'pick'; else { b.slot = i; g.st = 'take'; g.t = 0; } return true; } // 走到才發現被別人拿走了：重新找
    if (g.st === 'take') { if (g.t < Q.take) return true; o = sh(S, b.at); o = o && o.on[b.slot]; if (!o || b.list.indexOf(o[0]) < 0 || !canGet(S, item(S, b.at), o[0], g)) { g.st = 'pick'; return true; } i = price(S, o[0]); if (C.rset.mode(S, b.at) === 1) (b.tk = b.tk || []).push(o[2]); S.shop.shelf[b.at].on[b.slot] = 0; b.cart.push([o[0], i, o[1], b.at, b.slot, o[2]].concat(o.length > 3 ? [o[3]] : [])); b.money -= i; b.list.splice(b.list.indexOf(o[0]), 1); if (C.goods[o[0]].type === LIKE[C.guest[g.k].like]) C.mind.hit(S, g, 'F'); if (F.mind && i <= C.goods[o[0]].price * F.mind.cheap) C.mind.hit(S, g, '$'); X.ev('grab', { id: g.id, k: o[0], at: b.at, i: b.slot }); g.st = b.list.length ? 'walk' : 'pick'; g.t = 0; return true; }
    if (g.st === 'want') { X.walk(g, v, dt); if (seek(S, b.at, g) >= 0) { g.st = 'walk'; return true; } if (g.t >= Q.wait || S.day.st !== 'open') { gone(S, g); g.st = 'pick'; } return true; }
    if (g.st === 'review' && b.eat && (C.dine.on(S) ? b.eats : b.dish)) { if (g.t < F.guest.review || C.conv.heat(S, g)) return true; if (C.line.free(S) && C.dine.room(S) && X.takeSeat(S, g)) return true; g.st = 'hold'; g.t = 0; if (C.line.on(S)) C.line.join(S, g); return true; }
    if (g.st === 'hold') { if (g.qn) { if (C.line.step(S, g, dt, av, qi)) return true; } else if (C.line.free(S) && C.dine.room(S) && X.takeSeat(S, g)) return true; if ((g.qn ? g.wt : g.t) >= Q.hold) { b.eat = 0; C.dine.note(S, 'n'); if (C.rset.on(S)) X.note(S, g, 'z'); X.leave(S, g, 'leave', ''); return true; } if (g.qn) return true; o = R.entry(S); X.standBy(S, g, o[0], o[1], qi.w++, av); X.walk(g, v, dt); return true; } // 沒有座位：等一下，還是沒有就外帶
    if (g.st === 'seat') { if (!X.walk(g, v, dt)) return true; X.sit(S, g); g.st = 'eat'; g.t = 0; g.ate = 1; g.wait = C.dine.on(S) && b.eats ? C.dine.begin(S, g) : X.between(S, F.guest.eat); return true; } if (g.st === 'eat') { if (g.t >= g.wait) { if (g.tn) X.off(S, g); if (!X.trip(S, g, 3, { st: 'leave' })) X.leave(S, g, 'leave', ''); } return true; } return false;
  }
  function back(S, g) { // 沒有結帳就離開：放回原來的格子，格子不能放就退回倉庫
    if (!g.buy) return; g.buy.cart.forEach(function (c) { var s = sh(S, c[3]); if (s && !s.on[c[4]] && !(C.stk.slots(S, c[3]) || {})[c[4]] && s.set[c[4]] === c[0]) s.on[c[4]] = [c[0], c[2], c[5]].concat(c.length > 6 ? [c[6]] : []); else put(S, c[0], 1, c[2], c[6]); }); g.buy.cart = []; delete g.buy.tk; delete g.buy.bk;
  }
  /* 結帳：收入、成本、經驗都只在這裡記一次；同一位客人的流水編號固定，所以不可能收兩次 */
  function checkout(S, g) {
    var b = g.buy, s = S.day.s, V = S.day.ev, wr = C.cake.due(S, b), v = 0, c = 0, x = 0, r = 0, n = b.cart.length, sat; if (!n) return null; b.cart.forEach(function (o) { var q = C.goods[o[0]]; v += o[1]; c += o[2]; r += o[1] / q.price; x += q.dish ? E.gain(S, o[0]) * Q.exp : q.price * Q.expBuy; });
    v = Math.round(v * (V ? V.inc : 1)) + wr; if (!E.post(S, 'shop-' + S.day.no + '-' + g.id, 'sale', v, b.cart.map(function (o) { return o[0]; }).join(' '))) return null; c += C.cake.wrap(S, b);
    C.land.earn(S, v); s.inc += v; s.ing += c; s.sold++; s.shop = (s.shop || 0) + v; s.pcs = (s.pcs || 0) + n; S.tot.sold++; S.tot.shop = (S.tot.shop || 0) + n; b.cart.forEach(function (o) { C.sw.note(S, o[0], 1); if (C.goods[o[0]].dish) C.event.sold(S, o[0]); else C.event.sold(S, ''); if (!b.dish && C.goods[o[0]].dish && C.dine.can(o[0])) b.dish = o[0]; });
    sat = 100 - b.miss * 22 - b.dear * 8 - Math.max(0, r / n - 1) * 40 - Math.min(25, Math.max(0, S.now - b.t - 15) * 0.8); sat = Math.round(Math.max(0, Math.min(100, sat * 0.8 + M.decor(S) * 0.1 + M.clean(S) * 0.1))); C.rep.cart(S, b, v - wr, sat); C.cake.book(S, b, wr); C.conv.paid(S, g, n); C.dine.paid(S, b); b.cart = []; g.sat = sat; return { v: v, n: n, exp: Math.max(1, Math.round(x * (V ? V.exp : 1))) };
  }

  /* ---------- 補貨員：先到取貨點從倉庫拿商品，再走到貨架一件一件放 ---------- */
  function depot(S) { return R.as(S, 0, function () { return depot_(S); }); }
  function depot_(S) { return R.memo(S, 'depot', function () { var e = R.entry(S), L = S.items.filter(function (it) { return it.k === 'pantry'; }), i, p; for (i = 0; i < L.length; i++) { p = R.near(S, e[0], e[1], R.spots(S, L[i])); if (p) return p; } return e; }); } // 有食材層架就在那裡取貨，沒有就在門口
  function rank(S, id) { var i = info(S, id); return i.n ? i.n / i.max : -1; } // 越小越急：先補全空的，再補庫存低的
  function work(S, w, j, t) { // 走到定位之後的動作；回傳 done、did 或空字串（還沒做完）
    var s = sh(S, j.ref), P = F.shop, i, k, c, p; if (!s) return 'done';
    if (!w.step) { if (t < P.load) return ''; w.box = []; lack(S, j.ref, w).forEach(function (a) { if (w.box.length >= P.box + (w.ab || 3)) return; k = s.set[a]; c = j.rk ? pull(S, k, j.rk) : out(S, k); if (c >= 0) w.box.push(C.goods[k].keep ? [k, c, LOT] : [k, c]); }); if (!w.box.length) return 'done'; p = R.near(S, Math.round(w.x), Math.round(w.y), R.spots(S, item(S, j.ref))); if (!p) return 'done'; w.step = 1; w.st = 'go'; w.tx = null; X.go(S, w, p[0], p[1]); return ''; }
    if (t < P.lay) return ''; w.t = 0; var u = C.stk.slots(S, j.ref) || {}; for (i = 0; i < cap(S, j.ref); i++) if (!s.on[i] && !u[i]) for (k = 0; k < w.box.length; k++) if (w.box[k][0] === s.set[i]) { c = w.box.splice(k, 1)[0]; s.on[i] = [c[0], c[1], ++S.seq].concat(c.length > 2 ? [c[2]] : []); X.ev('fill', { id: j.ref, L: [i], by: w.id }); w.put = 1; return w.box.length ? '' : 'did'; } return w.put ? 'did' : 'done'; // 放不下的由 unbox 退回倉庫
  }
  function unbox(S, w) { if (!w.box) return; w.box.forEach(function (b) { put(S, b[0], 1, b[1], b[2]); }); delete w.box; delete w.put; delete w.to; delete w.hl; }

  /* ---------- 甜點師（廚師、咖啡師）：貨架缺自製商品時批量做，做好端去貨架 ---------- */
  function share(S, k) { // 每座櫃子還要幾件：倉庫、製作中、搬運中的成品先分給低於最低庫存的櫃子，每一件只分一次
    var c = count(S, k), pool = c.wh + c.bake + c.box + reserve(S, k), L = []; list(S).forEach(function (it, i) { var m = !shut(S, it.id) && sold(S, it, k) && reach(S, it) ? slots(S, it.id, k) : 0, a; if (!m) return; a = aim(S, it.id, k); L.push({ id: it.id, i: i, on: m - gaps(S, it.id).filter(function (x) { return sh(S, it.id).set[x] === k; }).length, min: a[0], max: a[1], get: 0, need: 0 }); });
    L.sort(function (x, y) { return (x.on - x.min) - (y.on - y.min) || x.i - y.i; }).forEach(function (x) { x.get = Math.max(0, Math.min(pool, x.max - x.on)); pool -= x.get; if (x.on + x.get < x.min) x.need = x.max - x.on - x.get; }); return L;
  }
  function short(S, k) { if (C.goods[k].bday) return C.bday.short(S, k); var n = short_(S, k), m = C.cake.more(S, k); return m ? Math.max(0, n) + m : n; } // 整顆蛋糕要再加上切片用掉的
  function short_(S, k) { if (F.tgt && S.shop && S.shop.tg) return share(S, k).reduce(function (s, x) { return s + x.need; }, 0); var n = 0, a; list(S).forEach(function (it) { if (!shut(S, it.id)) gaps(S, it.id).forEach(function (i) { if (sh(S, it.id).set[i] === k && sold(S, it, k) && reach(S, it)) n++; }); }); a = count(S, k); return n - a.wh - a.bake - a.box - reserve(S, k); } // 還要再做幾份才補得滿
  function makes(S) { // 貨架上設定要賣、自己會做、也有設備的商品。和點餐菜單無關
    if (!F.supply || get(S).view) return []; var o = {}; list(S).forEach(function (it) { if (!shut(S, it.id)) sh(S, it.id).set.slice(0, cap(S, it.id)).forEach(function (k) { if (k && C.goods[k].cut) { if (!sold(S, it, k) || no(S, 'auto', k) || !C.cake.able(S)) return; k = C.goods[k].cut; } else if (k && !sold(S, it, k)) return; if (k && C.goods[k].dish && !no(S, 'make', k) && !no(S, 'auto', k) && S.lv >= C.goods[k].lv && R.role(S, C.rec(k).eq).length) o[k] = 1; }); }); if (C.cake.able(S)) C.sliced(S).forEach(function (k) { var w = C.goods[k].cut; if (!no(S, 'auto', k) && !no(S, 'make', w) && !no(S, 'auto', w) && R.role(S, C.rec(w).eq).length) o[w] = 1; }); C.bday.wants(S).forEach(function (k) { o[k] = 1; }); return Object.keys(o);
  }
  function spare(S) { var o = {}; (F.supply ? C.sim.menu(S) : Object.keys(C.dish)).forEach(function (d) { Object.keys(C.dish[d].use).forEach(function (i) { o[i] = Q.spare; }); }); return o; } // 要留給點餐的原料；菜單用不到的不用留
  function amount(S, k) { var u = C.rec(k).use; if (!u) return 0; var n = Math.min(most(k), short(S, k)), lim = function (f) { return Object.keys(u).reduce(function (m, i) { return Math.min(m, Math.floor((E.have(S, i) - f(i)) / u[i])); }, n); }, lo, sp; if (n <= 0) return 0; lo = Math.max(0, lim(function () { return Q.spare; })); if (lo === Math.max(0, lim(function () { return 0; }))) return lo; sp = spare(S); return Math.max(0, lim(function (i) { return sp[i] || 0; })); } // 留不留都一樣多時，不必翻整張菜單
  function canBatch(S, ref) { var p = ref.split('/'), it = item(S, p[0]), g = has(C.goods, p[1]) && C.goods[p[1]]; return !!(it && g && g.dish && S.lv >= g.lv && !no(S, 'make', p[1]) && !no(S, 'auto', p[1]) && C.fu[it.k].role === C.rec(p[1]).eq && !bakeAt(S, p[0]) && amount(S, p[1]) > 0); }
  function batches(S, w, freeEq) { // [[設備/商品, 急不急]…]
    if (!S.shop || S.shop.view) return []; var o = [], seen = {}, see = function (k) { if (k && C.goods[k].cut) { if (no(S, 'auto', k)) return; k = C.goods[k].cut; } if (!k || seen[k] || !C.goods[k].dish || no(S, 'make', k) || no(S, 'auto', k)) return; seen[k] = 1; var r = C.rec(k).eq, q; if (C.job[w.k].can.indexOf(r) < 0 || w.off[r] || S.lv < C.goods[k].lv || !amount(S, k) || S.jobs.some(function (j) { return j.k === 'batch' && j.ref.split('/')[1] === k; })) return; q = freeEq(S, r).filter(function (e) { return !bakeAt(S, e.id) && (!byOf(S, k) || byOf(S, k) === e.id); })[0]; if (q) o.push([q.id + '/' + k, C.goods[k].bday ? -99 : -short(S, k)]); }; C.bday.wants(S).forEach(see); C.sliced(S).forEach(see); list(S).forEach(function (it) { if (!shut(S, it.id)) sh(S, it.id).set.slice(0, cap(S, it.id)).forEach(see); }); return o;
  }
  function start(S, w, j, t) { var p = j.ref.split('/'), n; if (t < Q.load * 2) return ''; n = canBatch(S, j.ref) ? amount(S, p[1]) : 0; return n && !bake(S, p[0], p[1], n) ? 'did' : 'done'; }
  function baked(S, id) { return get(S).bake.filter(function (b) { return b.id === id && b.ok; })[0]; }
  function ready(S, id) { var b = baked(S, id); return b ? item(S, b.eq) : null; } // 這批成品在哪台設備上
  function rackOf(S, w, k) { var b = null, bd = 1e9, h = R.here(S, w); if (no(S, 'fill', k)) return b; list(S).forEach(function (it) { var s = sh(S, it.id), p, d; if (shut(S, it.id) || !sold(S, it, k) || !holes(S, it.id).some(function (i) { return s.set[i] === k; })) return; p = R.near(S, h[0], h[1], R.spots(S, it)); if (!p) return; d = R.dist(S, p[0], p[1])[h[1] * S.W + h[0]]; if (C.area.custom(S, w)) { p = C.area.tier(S, w, 'tray', it); if (p > 2 || p === 2 && w.help === 0) return; p = R.near(S, h[0], h[1], R.spots(S, it)); d += C.area.tier(S, w, 'tray', it) * 1e5; } if (d < bd) { bd = d; b = [it.id, p]; } }); return b; }
  function trays(S, w) { return get(S).view ? [] : get(S).bake.filter(function (b) { return b.ok && C.job[w.k].can.indexOf(C.rec(b.dish).eq) >= 0 && !w.off[C.rec(b.dish).eq] && (left(S) > 0 || rackOf(S, w, b.dish)); }).map(function (b) { return b.id; }); }
  function tray(S, w, j, t) {
    var b, k, q, s, i, n; if (!w.step) { if (t < Q.load) return ''; b = baked(S, j.ref); if (!b) return 'done'; k = b.dish; n = Math.min(b.n, Q.box + (w.ab || 3)); q = rackOf(S, w, k); if (!q) n = Math.min(n, Math.max(0, left(S))); if (n < 1) return 'done'; w.box = []; while (n--) w.box.push([k, takeOne(b)].concat(aged(b))); if (!b.n) S.shop.bake.splice(S.shop.bake.indexOf(b), 1); if (!q) return 'did'; }
    else { if (t < Q.lay) return ''; w.t = 0; s = sh(S, w.to); k = w.box[0][0]; i = s ? holes(S, w.to).filter(function (a) { return s.set[a] === k; })[0] : undefined; if (i !== undefined) { b = w.box.pop(); s.on[i] = [b[0], b[1], ++S.seq].concat(b.length > 2 ? [b[2]] : []); X.ev('fill', { id: w.to, L: [i], by: w.id }); return w.box.length ? '' : 'did'; } q = rackOf(S, w, k); if (!q) return 'did'; } // 貨架都滿了，剩下的放倉庫
    w.to = q[0]; w.step = 1; w.st = 'go'; w.tx = null; X.go(S, w, q[1][0], q[1][1]); return '';
  }

  /* ---------- 每一步 ---------- */
  function step(S, dt) {
    var P = S.shop, n; if (!P) return; ride(S, dt); P.bake.forEach(function (b) { if (!b.ok && (b.t += dt) >= b.sec) { b.t = b.sec; b.ok = 1; X.ev('baked', { eq: b.eq, k: b.dish }); } }); C.stk.step(S);
    if (S.day.st !== 'open' || S.hold || P.view || !R.role(S, 'shelf').length || (P.next -= dt) > 0) return; P.next = 5; if (!M.passable(S)) return; n = flow(S); if (!(n > 0)) return; P.next = 60 / n * (0.55 + X.rnd(S) * 0.9); if (S.guests.filter(function (g) { return g.buy && (!g.wc || g.rt && g.rt.st === 'pick'); }).length < Math.min(crowd(S)[2], 3 + list(S).length * 2)) spawn(S);
  }
  function tidy(S) { // 讀檔：看不懂的目標庫存和指定設備拿掉
    var P = S.shop, obj = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); }, int = function (v) { return typeof v === 'number' && v >= 1 && v === Math.floor(v); }; if (!P) return; if (P.rc !== undefined && !S.items.some(function (i) { return i.id === P.rc && i.k === 'flatcart'; })) delete P.rc; if (P.pk !== undefined && !(F.cake && int(P.pk) && P.pk <= F.cake.wrap.max)) delete P.pk;
    if (P.tg !== undefined) { if (!obj(P.tg)) delete P.tg; else { Object.keys(P.tg).forEach(function (id) { var o = P.tg[id]; if (!obj(o) || !has(P.shelf, id)) { delete P.tg[id]; return; } Object.keys(o).forEach(function (k) { var v = o[k]; if (!has(C.goods, k) || !Array.isArray(v) || v.length !== 2 || !int(v[0]) || !int(v[1]) || v[0] > v[1]) delete o[k]; }); if (!Object.keys(o).length) delete P.tg[id]; }); if (!Object.keys(P.tg).length) delete P.tg; } }
    if (P.by !== undefined) { if (!obj(P.by)) delete P.by; else { Object.keys(P.by).forEach(function (k) { if (!has(C.goods, k) || !C.goods[k].dish || !S.items.some(function (i) { return i.id === P.by[k] && C.fu[i.k].role === C.rec(k).eq; })) delete P.by[k]; }); if (!Object.keys(P.by).length) delete P.by; } }
  }
  function view(S) { var P = get(S); return { wh: P.wh, goods: {}, shelf: JSON.parse(JSON.stringify(P.shelf)), price: Object.assign({}, P.price), bake: [], kept: {}, next: 1e9, view: 1 }; } // 參觀用：看得到貨架上的商品，但不會有人來買
  function valid(S) { // 讀檔時檢查；沒有貨架的舊存檔直接通過
    var P = S.shop, g = function (k) { return has(C.goods, k); }; if (!P) return true; if (P.ship && !(Array.isArray(P.ship) && P.ship.every(function (x) { return supplier(x.sup) && x.sec > 0 && x.n > 0 && Object.keys(x.cart).every(g); }))) return false; if (!Q.wh[P.wh] || !P.goods || !P.shelf || !P.price || !Array.isArray(P.bake) || !P.kept) return false;
    return Object.keys(P.goods).every(function (k) { return g(k) && P.goods[k][0] > 0 && P.goods[k][1] >= 0; }) && Object.keys(P.price).every(g) && P.bake.every(function (b) { return g(b.dish) && b.n > 0; }) && Object.keys(P.shelf).every(function (i) { var s = P.shelf[i]; return s && s.lv >= 1 && Array.isArray(s.set) && Array.isArray(s.on) && s.set.every(function (k) { return !k || g(k); }) && s.on.every(function (o) { return !o || g(o[0]); }); });
  }
  function onRack(S, k) { var b = null; list(S).forEach(function (it) { sh(S, it.id).on.forEach(function (o, i) { if (o && o[0] === k && (!b || o[3] < b[2])) b = [it.id, i, o[3]]; }); }); return b; } // 櫃子上最舊的一件：[櫃子, 第幾格, 哪一天做的]
  function slice(S, k, rack) { // 倉庫裡最舊的一顆換成切片：件數、成本、日期一次換好，不會有兩份。rack：倉庫沒有時可以拿櫃子上的（店主自己按的才可以）
    var w = C.goods[k].cut, c, b; if (left(S) < F.cake.cut - 1) return false; c = out(S, w); if (c < 0 && rack && (b = onRack(S, w)) && left(S) >= F.cake.cut) { var s = sh(S, b[0]); c = s.on[b[1]][1]; LOT = s.on[b[1]][3]; s.on[b[1]] = 0; } if (c < 0) return false; put(S, k, F.cake.cut, c, LOT); return true; // 一片一片拿的時候成本平均分，尾數留在最後一片
  }
  C.shop = { liked: liked, put: put, make: make, onRack: onRack, slice: slice, most: most, reserve: reserve, source: source, dock: dock, landed: landed, canHaul: canHaul, hauls: hauls, haul: haul, setDock: setDock, slots: slots, aim: aim, holes: holes, under: under, setTg: setTg, setBy: setBy, byOf: byOf, held: held, share: share, tidy: tidy, makes: makes, crowd: crowd, ships: ships, supplier: supplier, quote: quote, order: order, ride: ride, pass: pass, restock: restock, spoil: spoil, last: last, today: today, short: short, canBatch: canBatch, batches: batches, start: start, ready: ready, trays: trays, rackOf: rackOf, tray: tray, from: from, fit: fit, get: get, sh: sh, conf: conf, list: list, size: size, cap: cap, room: room, total: total, left: left, have: have, value: value, count: count, stock: stock, bill: bill, whUp: whUp, add: add, busy: busy, drop: drop, set: set, gaps: gaps, lack: lack, fill: fill, off: off, price: price, limit: limit, setPrice: setPrice, upCost: upCost, up: up, info: info, bakeSec: bakeSec, bakeAt: bakeAt, bake: bake, bakeGet: bakeGet, out: out, reach: reach, sells: sells, flow: flow, spawn: spawn, wish: wish, guest: guest, back: back, checkout: checkout, depot: depot, rank: rank, work: work, unbox: unbox, step: step, view: view, valid: valid };
})(typeof window !== 'undefined' ? window : globalThis);
/* 商品經營設定（規則 27）：每種商品各自的開關，互不影響。只記「關掉」的：S.sw＝{ 開關: {商品: 1} }，沒有記就是打開。
 * make 可以製作、disp 展示櫃販售、shelf 一般貨架販售、auto 自動製作、fill 自動補貨、buy 進貨商品自動進貨、ing 原料自動進貨。點餐菜單沿用 S.menu。
 * 任何販售開關都不會影響原料；關掉不會刪除庫存。S.gd＝{ no 第幾個營業日, k: {商品: [點餐賣出, 貨架賣出]} }，只留一天。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, KEY = ['make', 'disp', 'shelf', 'auto', 'fill', 'buy', 'ing'];
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function off(S, t, k) { return !!F.sw && !S.race && !!S.sw && has(S.sw, t) && has(S.sw[t], k); }
  function show(k) { var t = C.fu[k].shelf.take; return t.some(function (x) { return x === 'cake' || x === 'drink' || x === 'cold'; }) || t.length === 1 && (t[0] === 'bread' || t[0] === 'hot'); } // 展示櫃：蛋糕櫃、麵包展示架、熟食保溫櫃、冷藏櫃、冰台；其他是一般貨架
  function sold(S, it, k) { return !it || !off(S, show(it.k) ? 'disp' : 'shelf', k) && C.biz.sells(S, it, k); } // 這座貨架現在賣不賣這個商品
  function can(t, k) { // 這個商品有沒有這個開關
    if (t === 'ing') return has(C.ing, k); if (t === 'make') return has(C.dish, k) || has(C.goods, k) && !!C.goods[k].whole; var g = has(C.goods, k) && C.goods[k]; if (!g || g.bday) return false; if (t === 'auto') return !!g.dish; if (t === 'buy') return !g.dish; if (t === 'fill') return true;
    return (t === 'disp' || t === 'shelf') && Object.keys(C.fu).some(function (f) { return C.fu[f].shelf && show(f) === (t === 'disp') && C.fu[f].shelf.take.indexOf(g.type) >= 0; });
  }
  function rest(S, k) { return S.menu.some(function (d) { return d !== k && C.dish[d] && S.lv >= C.dish[d].lv && !off(S, 'make', d) && C.stk.mode(S, d) !== 2; }) || off(S, 'make', k); } // 沒有這一道，菜單上還有沒有能做的
  function set(S, t, k, v) {
    if (!F.sw) return '雲端還沒更新，暫時不能使用'; if (KEY.indexOf(t) < 0 || !can(t, k)) return '不正確的動作'; if (v) { if (off(S, t, k)) { delete S.sw[t][k]; if (!Object.keys(S.sw[t]).length) delete S.sw[t]; if (!Object.keys(S.sw).length) delete S.sw; } return ''; }
    if (off(S, t, k)) return ''; if (t === 'make' && S.menu.indexOf(k) >= 0 && !rest(S, k)) return '菜單至少要留一道可以製作的料理'; S.sw = S.sw || {}; S.sw[t] = has(S.sw, t) ? S.sw[t] : {}; S.sw[t][k] = 1; return '';
  }
  function note(S, k, i) { if (!F.sw || S.race) return; if (!S.gd || S.gd.no !== S.day.no) S.gd = { no: S.day.no, k: {} }; var q = S.gd.k; if (!has(q, k)) q[k] = [0, 0]; q[k][i]++; } // 付款完成才算賣出
  function today(S, k) { return S.gd && has(S.gd.k, k) ? S.gd.k[k] : [0, 0]; } // 打烊後顯示的是剛結束那一天
  function fit(S) { // 讀檔：看不懂的拿掉
    var obj = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); }, n = function (v) { return typeof v === 'number' && v >= 0 && v === Math.floor(v); }; if (S.sw !== undefined) { if (obj(S.sw)) Object.keys(S.sw).forEach(function (t) { var q = S.sw[t]; if (KEY.indexOf(t) < 0 || !obj(q)) { delete S.sw[t]; return; } Object.keys(q).forEach(function (k) { if (q[k] !== 1 || !can(t, k)) delete q[k]; }); if (!Object.keys(q).length) delete S.sw[t]; }); if (!obj(S.sw) || !Object.keys(S.sw).length) delete S.sw; }
    if (S.gd !== undefined) { if (!obj(S.gd) || !n(S.gd.no) || !obj(S.gd.k)) delete S.gd; else Object.keys(S.gd.k).forEach(function (k) { var v = S.gd.k[k]; if (!has(C.dish, k) && !has(C.goods, k) || !Array.isArray(v) || v.length !== 2 || !n(v[0]) || !n(v[1])) delete S.gd.k[k]; }); }
  }
  C.sw = { KEY: KEY, off: off, show: show, sold: sold, can: can, rest: rest, set: set, note: note, today: today, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* 自動進貨的門檻、預算、保留（規則 29）。只影響店長自動買，手動購買不受限制。只記改過的：
 * S.auto.li＝{原料: [低於幾份才買, 補到幾份]}、S.auto.lg＝{商品: 同上}，沒有記＝照統一數量；S.auto.bud 每個營業日的預算、S.auto.res 薪水以外再保留多少，沒有記＝不限、不保留。
 * S.day.au＝這個營業日自動買了多少錢、S.day.ad＝已經提醒過預算用完；新的營業日會重新計算。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, T = { ing: 'li', goods: 'lg' };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function can(t, k) { return t === 'ing' ? has(C.ing, k) : t === 'goods' && has(C.goods, k) && !C.goods[k].dish; }
  function own(S, t, k) { var o = F.pur && S.auto[T[t]]; return o && has(o, k) ? o[k] : null; }
  function line(S, t, k, n) { return own(S, t, k) || [n, n]; }        // [低於幾份才買, 補到幾份]；n＝統一數量
  function used(S) { return S.day.au || 0; }
  function left(S) { return F.pur && S.auto.bud ? Math.max(0, S.auto.bud - used(S)) : 1e15; } // 今天的預算還剩多少
  function most(S, keep, price, n, v) { // 現在最多可以自動買幾份；v＝同一批已經算進去的錢
    v = v || 0; var c = S.coin - keep - (F.pur && S.auto.res || 0) - v, b = left(S) - v, q = Math.min(n, Math.floor(c / price)); if (q > 0 && b < q * price) { q = Math.floor(b / price); if (!S.day.ad) { S.day.ad = 1; C.sim.kit.ev('budget', { n: S.auto.bud }); } } return Math.max(0, q);
  }
  function spend(S, c) { if (F.pur) S.day.au = used(S) + c; }
  function set(S, t, k, a, b) { // t：ing、goods 每一種的門檻（b＝0 恢復統一數量）；bud 預算、res 保留（金額放在 a）
    if (!F.pur) return '雲端還沒更新，暫時不能使用'; var A = S.auto, n = T[t]; if (t === 'bud' || t === 'res') { if (F.pur.step.indexOf(a) < 0) return '不正確的動作'; if (a) A[t] = a; else delete A[t]; if (t === 'bud') delete S.day.ad; return ''; }
    if (!n || typeof k !== 'string' || !can(t, k)) return '不正確的動作'; if (b === 0) { if (A[n]) { delete A[n][k]; if (!Object.keys(A[n]).length) delete A[n]; } return ''; } if (!(a >= 1 && b >= a && b <= F.pur[t])) return '「少於」要在 1 到「補到」之間，最多補到 ' + F.pur[t]; A[n] = A[n] || {}; A[n][k] = [a, b]; return '';
  }
  function fit(S) { // 讀檔：看不懂的拿掉
    var A = S.auto, Q = C.cfg.pur || { ing: 99, goods: 40, step: [] }, int = function (v) { return typeof v === 'number' && v >= 1 && v === Math.floor(v); }; ['bud', 'res'].forEach(function (t) { if (A[t] !== undefined && (!int(A[t]) || Q.step.length && Q.step.indexOf(A[t]) < 0)) delete A[t]; });
    Object.keys(T).forEach(function (t) { var n = T[t], o = A[n]; if (o === undefined) return; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete A[n]; return; } Object.keys(o).forEach(function (k) { var v = o[k]; if (!can(t, k) || !Array.isArray(v) || v.length !== 2 || !int(v[0]) || !int(v[1]) || v[0] > v[1] || v[1] > Q[t]) delete o[k]; }); if (!Object.keys(o).length) delete A[n]; });
  }
  C.pur = { own: own, line: line, used: used, left: left, most: most, spend: spend, set: set, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* 營業項目（規則 31）：一間店可以同時開好幾種。S.bz＝{ off: {關掉的項目: 1}, hot: 主打的項目 }，沒有記就是全部開著；工作區域的 b＝這一區是哪一種。
 * 一個商品可以屬於好幾種店，有一種開著就照賣。關掉只是客人不再買：商品、庫存、貨架、原料都不會動。關掉「咖啡館」＝不做餐飲，菜單留著但沒有人來點餐。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, T = C.bizType = {
    cafe: { name: '咖啡館', tip: '客人坐下點餐，要有廚房、座位和洗手間', on: 1 }, store: { name: '便利商店', tip: '零食、杯麵、熟食、飲料、麵包', on: 1 }, cake: { name: '蛋糕店', tip: '蛋糕和甜點', on: 1 }, grocery: { name: '雜貨店', tip: '生鮮、冷藏、食材和生活用品', on: 1 },
    fashion: { name: '服飾店', tip: '衣服、鞋帽和飾品' }, paper: { name: '文具店', tip: '手帳、筆記本和筆', on: 1 }, chinese: { name: '中式餐廳', tip: '中式料理和合菜' }, bake: { name: '烘焙坊', tip: '麵包和餅乾', on: 1 },
    drink: { name: '飲料店', tip: '瓶裝和自製飲料', on: 1 }, flower: { name: '花店', tip: '花束、盆栽和花草', on: 1 }, book: { name: '書店', tip: '繪本、故事書和圖鑑' }, gift: { name: '玩具禮品店', tip: '禮盒、吊飾和魔法道具', on: 1 }
  };
  var BY = { cake: ['cake'], bday: ['cake'], bread: ['bake', 'store'], drink: ['drink', 'store'], snack: ['store', 'grocery'], daily: ['grocery'], gift: ['gift'], fresh: ['grocery'], cold: ['grocery'], flower: ['flower'], magic: ['gift'], hot: ['store'] };
  var ONE = { lavender: ['flower'], x_lav: ['flower', 'gift'], notebook: ['paper'], h_book: ['paper', 'gift'], h_pen: ['paper', 'gift'], charm: ['gift'], honeypot: ['grocery'], jam: ['grocery'], s_blue: ['grocery'], h_towel: ['grocery', 'gift'], h_candle: ['grocery', 'gift'] };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function types(k) { if (has(ONE, k)) return ONE[k]; if (C.goods[k].type === 'cold' && C.goods[k].dish) return ['store']; if (C.goods[k].type === 'snack') { if (/^[rg]_/.test(k)) return ['grocery']; if (/^(n_|s_(chips|gummy|cereal|candy|bar)$)/.test(k)) return ['store']; } return BY[C.goods[k].type]; } // 這個商品算哪幾種店的
  function off(S, t) { return !!F.biz && !!S.bz && !!S.bz.off && has(S.bz.off, t); }
  function food(S) { return !off(S, 'cafe'); }
  function zone(S, it) { var L = S.areas || [], i; if (F.biz) for (i = 0; i < L.length; i++) if (L[i].b && C.area.over(L[i], it)) return L[i].b; return ''; } // 這座貨架在哪一種店的區域裡；沒有指定＝''
  function sells(S, it, k) { if (!F.biz || !S.bz || !S.bz.off) return true; var b = zone(S, it); return !(b && off(S, b)) && types(k).some(function (t) { return !off(S, t); }); }
  function weight(S, k) { var h = F.biz && S.bz && S.bz.hot; return h && types(k).indexOf(h) >= 0 ? F.biz.hot : 1; }
  /* 不做餐飲的店：前幾座基本貨架和基本商品 1 級就能買，價格不變 */
  function kit(S) { return !!F.biz && !food(S); }
  function racks(S) { var L = F.biz.kit.shelf; return S.items.filter(function (i) { return L.indexOf(i.k) >= 0; }).length + L.reduce(function (n, k) { return n + (S.bag.fu[k] || 0); }, 0); }
  function lvF(S, k) { return kit(S) && F.biz.kit.shelf.indexOf(k) >= 0 && racks(S) < F.biz.kit.n ? 1 : C.fu[k].lv; }
  function lvG(S, k) { return kit(S) && F.biz.kit.goods.indexOf(k) >= 0 ? 1 : C.goods[k].lv; }
  function stock(S) { return C.shop.total(S) + C.shop.ships(S).length + C.shop.list(S).reduce(function (n, it) { return n + C.shop.sh(S, it.id).on.filter(Boolean).length; }, 0); } // 還有沒有商品可以賣
  function open(S) { return Object.keys(T).filter(function (t) { return T[t].on && !off(S, t); }); }
  function trim(S) { if (S.bz.off && !Object.keys(S.bz.off).length) delete S.bz.off; if (!S.bz.hot) delete S.bz.hot; if (!Object.keys(S.bz).length) delete S.bz; }
  function set(S, op, v, on) {
    if (!F.biz) return '雲端還沒更新，暫時不能使用'; if (op === 'hot') { if (v && (!has(T, v) || !T[v].on || v === 'cafe')) return '不正確的動作'; if (v && off(S, v)) return '先打開「' + T[v].name + '」才能主打'; S.bz = S.bz || {}; S.bz.hot = v; trim(S); return ''; }
    if (op !== 'type' || on !== 0 && on !== 1 || !has(T, v)) return '不正確的動作'; if (!T[v].on) return '「' + T[v].name + '」還在準備中'; if (on === (off(S, v) ? 0 : 1)) return '';
    if (v === 'cafe' && (S.day.st !== 'closed' || S.guests.length)) return '打烊後才能改「咖啡館」'; if (!on && open(S).length < 2) return '至少要開一種'; S.bz = S.bz || {}; S.bz.off = S.bz.off || {};
    if (on) delete S.bz.off[v]; else { S.bz.off[v] = 1; if (S.bz.hot === v) delete S.bz.hot; } trim(S); return '';
  }
  function area(a, v) { if (!F.biz) return '雲端還沒更新，暫時不能使用'; if (v === '') { delete a.b; return ''; } if (typeof v !== 'string' || !has(T, v) || !T[v].on) return '不正確的動作'; a.b = v; return ''; }
  function fit(S) { // 讀檔：看不懂的拿掉
    (S.areas || []).forEach(function (a) { if (a.b !== undefined && !(typeof a.b === 'string' && has(T, a.b) && T[a.b].on)) delete a.b; }); if (S.bz === undefined) return; if (!obj(S.bz)) { delete S.bz; return; }
    Object.keys(S.bz).forEach(function (k) { if (k !== 'off' && k !== 'hot') delete S.bz[k]; }); if (!obj(S.bz.off)) delete S.bz.off; else Object.keys(S.bz.off).forEach(function (t) { if (S.bz.off[t] !== 1 || !has(T, t) || !T[t].on) delete S.bz.off[t]; }); if (!open(S).length) delete S.bz.off;
    var h = S.bz.hot; if (!(typeof h === 'string' && has(T, h) && T[h].on && h !== 'cafe' && !off(S, h))) delete S.bz.hot; trim(S);
  }
  C.biz = { types: types, off: off, food: food, zone: zone, sells: sells, weight: weight, kit: kit, racks: racks, lvF: lvF, lvG: lvG, stock: stock, open: open, set: set, area: area, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 各店報表（規則 32）：只記錄，不影響客人和收入 ----------
 * S.day.s.bz＝{店種: {i 收入、c 商品成本、n 件數、g 客人、s 滿意度總和、m 缺貨、w 報廢成本、q 結帳等候秒數、r 售價÷建議售價的百分比總和、f 料理品質總和、v 上菜速度總和、d 餐點數}}，沒有發生的不寫。
 * S.day.s.bi＝{店種: {商品: [件數, 收入]}}。每件商品只算一家店，所以各店收入加起來等於全店。薪水不另外存，顯示時才按收入比例分攤。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, T = C.bizType;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function kind(S, k, it) { var L = C.biz.types(k), z = it ? C.biz.zone(S, it) : '', h = S.bz && S.bz.hot; return z || (h && L.indexOf(h) >= 0 ? h : L.filter(function (t) { return !C.biz.off(S, t); })[0] || L[0]); } // 這件商品算哪家店：區域 → 主打 → 第一個開著的
  function add(S, t, k, v) { if (!F.rep || S.race || !v) return; var s = S.day.s, b = s.bz = s.bz || {}; b = b[t] = b[t] || {}; b[k] = (b[k] || 0) + v; }
  function item(S, t, k, v) { if (!F.rep || S.race) return; var s = S.day.s, b = s.bi = s.bi || {}; b = b[t] = b[t] || {}; if (!has(b, k)) b[k] = [0, 0]; b[k][0]++; b[k][1] += v; add(S, t, 'i', v); add(S, t, 'n', 1); }
  function dish(S, o, v) { C.want.add(S, o.dish, 0, 1); item(S, 'cafe', o.dish, v); add(S, 'cafe', 'c', o.cost); add(S, 'cafe', 'd', 1); if (o.sat) { add(S, 'cafe', 'f', o.sat.food); add(S, 'cafe', 'v', o.sat.speed); } }
  function cart(S, b, v, sat) { // 結帳的購物籃；活動加成四捨五入的尾數算在最後一件
    b.cart.forEach(function (o) { C.want.add(S, o[0], 0); }); if (!F.rep || S.race) return; var k = S.day.ev ? S.day.ev.inc : 1, left = v, seen = {}; b.cart.forEach(function (o, i) { var t = kind(S, o[0], R.get(S).id[o[3]]), x = i === b.cart.length - 1 ? left : Math.min(left, Math.round(o[1] * k)); left -= x; C.rset.count(S, o[3], 1, x); item(S, t, o[0], x); add(S, t, 'c', o[2]); add(S, t, 'r', Math.round(o[1] / C.goods[o[0]].price * 100)); seen[t] = 1; });
    Object.keys(seen).forEach(function (t) { add(S, t, 'g', 1); add(S, t, 's', sat); add(S, t, 'q', Math.max(0, Math.round(S.now - b.t))); });
  }
  function trim(S) { if (F.rep) S.hist.forEach(function (h, i) { var n = S.hist.length - i; if (n > F.rep.days) delete h.bz; if (n > F.rep.items) delete h.bi; }); }
  function split(s) { // 一個營業日的薪水按收入比例分給各店：尾數給收入最高的店，所以加起來一定等於全店。回傳 { w: {店種: 薪水}, left: 沒有分攤的 }
    var b = s.bz || {}, K = Object.keys(b).filter(function (t) { return b[t].i > 0; }), all = K.reduce(function (a, t) { return a + b[t].i; }, 0), o = {}, left = s.wage || 0, top; if (!all) return { w: o, left: left }; K.forEach(function (t) { o[t] = Math.floor((s.wage || 0) * b[t].i / all); left -= o[t]; if (!top || b[t].i > b[top].i) top = t; }); o[top] += left; return { w: o, left: 0 };
  }
  function sum(L) { // 好幾個營業日加總；只算有明細的日子
    var o = { days: 0, left: 0, inc: 0, wage: 0, t: {}, top: {} }; L.forEach(function (s) { if (!s || !s.bz) return; var q = split(s); o.days++; o.left += q.left; o.wage += s.wage || 0; o.inc += s.inc; Object.keys(s.bz).forEach(function (t) { var a = o.t[t] = o.t[t] || { i: 0, c: 0, n: 0, g: 0, s: 0, m: 0, w: 0, q: 0, r: 0, f: 0, v: 0, d: 0, p: 0 }; Object.keys(s.bz[t]).forEach(function (k) { a[k] += s.bz[t][k]; }); a.p += q.w[t] || 0; }); Object.keys(s.bi || {}).forEach(function (t) { var a = o.top[t] = o.top[t] || {}; Object.keys(s.bi[t]).forEach(function (k) { var x = a[k] = a[k] || [0, 0]; x[0] += s.bi[t][k][0]; x[1] += s.bi[t][k][1]; }); }); });
    Object.keys(o.t).forEach(function (t) { var a = o.t[t]; a.net = a.i - a.c - a.w - a.p; }); return o;
  }
  function now(S) { // 現在的貨架：每家店有幾格、放了幾件、幾種商品、占多大
    var o = {}, get = function (t) { return o[t] = o[t] || { cap: 0, on: 0, kind: {}, area: 0 }; }, Z = {}, P = C.shop; (S.areas || []).forEach(function (a) { if (a.b) a.r.forEach(function (r) { for (var x = r[0]; x < r[0] + r[2]; x++) for (var y = r[1]; y < r[1] + r[3]; y++) if (R.inside(S, x, y) && !has(Z, x + ',' + y)) Z[x + ',' + y] = a.b; }); }); Object.keys(Z).forEach(function (k) { get(Z[k]).area++; });
    var own = {}; Object.keys(o).forEach(function (t) { own[t] = 1; }); P.list(S).forEach(function (it) { var s = P.sh(S, it.id), m = P.cap(S, it.id), c = R.cells(it).length, i, k, t, n = 0, by = {}; for (i = 0; i < m; i++) { k = s.on[i] ? s.on[i][0] : s.set[i]; if (!k) continue; t = kind(S, k, it); n++; by[t] = (by[t] || 0) + 1; get(t).cap++; if (s.on[i]) { o[t].on++; o[t].kind[k] = 1; } } Object.keys(by).forEach(function (t) { if (!own[t]) o[t].area += c * by[t] / n; }); });
    if (!own.cafe && C.biz.food(S)) ['table', 'chair', 'oven', 'bar', 'stove'].forEach(function (r) { R.role(S, r).forEach(function (it) { get('cafe').area += R.cells(it).length; }); }); return o;
  }
  /* 商品需求（規則 44）：客人想要的每一件，最後怎麼了。只記錄，不影響客人和收入。
   * S.day.s.dm＝商品、S.day.s.dd＝餐點 {代號: [買到, 缺貨, 倉庫有貨但沒上架, 太貴, 改買別的, 走不到, 結帳等太久, 等太久沒做好, 想加點沒人來]}，後面的 0 不寫；S.day.s.wt＝[等餐秒數總和, 上菜份數]。 */
  function want(S, k, r, d) { if (!F.want || S.race || !k || !d && C.goods[k] && C.goods[k].bday) return; var s = S.day.s, o = d ? s.dd = s.dd || {} : s.dm = s.dm || {}, a = has(o, k) ? o[k] : o[k] = [0]; while (a.length <= r) a.push(0); a[r]++; }
  function quit(S, g) { // 沒付錢就離開：手上的商品、還沒上桌的餐點
    if (!F.want || S.race) return; if (g.st === 'pay' && g.buy) g.buy.cart.forEach(function (o) { want(S, o[0], 6); }); C.sim.bills(S, g).forEach(function (o) { want(S, o.dish, o.st === 'served' ? 6 : 7, 1); });
  }
  function all(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function wantFit(S) { // 打烊：每天只留最多人想要的幾種，過期的刪掉
    if (!F.want) return; var h = S.hist[S.hist.length - 1]; [['dm', F.want.goods], ['dd', F.want.dish]].forEach(function (q) { var o = h && h[q[0]]; if (o) Object.keys(o).sort(function (a, b) { return all(o[b]) - all(o[a]) || (a < b ? -1 : 1); }).slice(q[1]).forEach(function (k) { delete o[k]; }); }); S.hist.forEach(function (x, i) { if (S.hist.length - i > F.want.days) { delete x.dm; delete x.dd; } });
  }
  function wantSum(L, d) { var o = {}; L.forEach(function (s) { var q = s && s[d ? 'dd' : 'dm']; if (q) Object.keys(q).forEach(function (k) { var a = o[k] = o[k] || [0, 0, 0, 0, 0, 0, 0, 0, 0]; q[k].forEach(function (v, i) { a[i] += v; }); }); }); return o; }
  /* ---------- 常客（規則 45）：來的客人總數、種類、耐心、預算都照原本的，只決定「這一位是不是以前來過的人」，不用營業的亂數，所以收入不變 ----------
   * S.reg＝{常客編號: {k 客人種類, n 來店次數, a 第一次來的營業日, d 最近一次, v 累積消費, l 好感度 0～100, s 上次滿意度, b 上次最不滿的事, m 上次沒買到的商品, g {商品: 次數}, f {餐點: 次數}}}；編號就是第一次來店時的客人編號，造型由它決定。
   * 客人身上：g.rg 是哪位常客、g.fr 是哪位常客的朋友、g.pv 這次付了多少。S.pal＝下一位客人是誰的朋友。S.day.s.rg、rn＝今天回訪、新增的常客人數。 */
  function dice(a, b) { var h = Math.imul((a | 0) + 0x6D2B79F5, 0x9E3779B1) ^ Math.imul(b + 1, 0x85EBCA6B); h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); h = Math.imul(h ^ h >>> 12, 0x297A2D39); return ((h ^ h >>> 15) >>> 0) / 4294967296; }
  function ron(S) { return F.reg && !S.race && S.day.no > 0; }
  function come(S, g) { // 新來的客人：可能是常客、常客的朋友
    if (!ron(S)) return; var B = S.reg, r, L, i, here = {}; if (S.pal) { g.fr = S.pal; delete S.pal; return; } if (!B) return; S.guests.forEach(function (x) { if (x.rg) here[x.rg] = 1; });
    L = Object.keys(B).filter(function (k) { return B[k].k === g.k && B[k].d < S.day.no && !here[k]; }); if (!L.length) return; i = L[Math.floor(dice(S.seq, 1) * L.length)]; r = B[i]; if (dice(S.seq, 2) >= r.l / 100 * F.reg.back) return; g.rg = i; S.day.s.rg = (S.day.s.rg || 0) + 1; if (r.l >= F.reg.pal[0] && r.n >= F.reg.pal[1] && dice(S.seq, 3) < F.reg.pal[2]) { S.pal = i; g.pl = 1; }
  }
  function spend(S, id, v) { if (!F.reg || S.race) return; var g = S.guests.filter(function (x) { return x.id === id; })[0]; if (g) g.pv = (g.pv || 0) + v; }
  function part(S, g, v, ok, L) { // 離店：更新或加入常客。v 滿意度、ok 有付錢、L 買到的東西
    if (!ron(S)) return; var Q = F.reg, B = S.reg, r = g.rg && B && B[g.rg], bad = 0, n, i, miss = ''; (g.ev || []).forEach(function (e) { var p = 'jwpsckohetblamzxH'.indexOf(e[0]); if (p >= 0 && (!bad || p < bad[0])) bad = [p, e[0]]; if (e[0] === 'k' && typeof e[2] === 'string' && has(C.goods, e[2])) miss = e[2]; });
    if (!r) { if (g.rg || g.bd || !ok || v < Q.join[0] || dice(parseInt(g.id.slice(1), 10), 4) >= Q.join[1]) return; B = S.reg = B || {}; if (Object.keys(B).length >= Q.max && !room(S)) return; r = B[g.id] = { k: g.k, n: 0, a: S.day.no, d: 0, v: 0, l: Q.start }; S.day.s.rn = (S.day.s.rn || 0) + 1; }
    r.n++; r.d = S.day.no; r.v += Math.round(g.pv || 0); r.s = v; if (bad) r.b = bad[1]; else delete r.b; if (miss) r.m = miss; else delete r.m; for (i = 0; i < Q.love.length; i++) if (v >= Q.love[i][0]) { n = Q.love[i][1]; break; } r.l = Math.max(0, Math.min(100, r.l + (ok ? n : Q.quit)));
    if (ok) L.forEach(function (k) { var o = g.buy ? 'g' : 'f', q = r[o] = r[o] || {}, K; q[k] = (q[k] || 0) + 1; K = Object.keys(q); if (K.length > Q.top) delete q[K.filter(function (x) { return x !== k; }).sort(function (a, b) { return q[a] - q[b] || (a < b ? -1 : 1); })[0]]; }); if (r.l < Q.gone) { delete B[g.rg || g.id]; if (!Object.keys(B).length) delete S.reg; }
  }
  function room(S) { // 名單滿了：最久沒來的讓位
    var B = S.reg, L = Object.keys(B).filter(function (k) { return S.day.no - B[k].d >= (B[k].l < 50 ? F.reg.full[0] : F.reg.full[1]); }).sort(function (a, b) { return B[a].d - B[b].d || B[a].l - B[b].l || (a < b ? -1 : 1); }); if (!L.length) return false; delete B[L[0]]; return true;
  }
  function fav(r, o) { var q = r && r[o]; return q ? Object.keys(q).sort(function (a, b) { return q[b] - q[a] || (a < b ? -1 : 1); })[0] : ''; }
  function regFit(S) {
    var B = S.reg, num = function (v, a, b) { return typeof v === 'number' && v >= a && v <= b; }, obj = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); }; if (S.pal !== undefined && typeof S.pal !== 'string') delete S.pal; if (B === undefined) return; if (!obj(B)) { delete S.reg; return; }
    Object.keys(B).forEach(function (k) { var r = B[k]; if (!/^g\d+$/.test(k) || !obj(r) || !has(C.guest, r.k) || !num(r.n, 0, 1e6) || !num(r.a, 0, 1e9) || !num(r.d, 0, 1e9) || !num(r.v, 0, 1e12) || !num(r.l, 0, 100)) { delete B[k]; return; } [['g', C.goods], ['f', C.dish]].forEach(function (q) { if (r[q[0]] === undefined) return; if (!obj(r[q[0]])) { delete r[q[0]]; return; } Object.keys(r[q[0]]).forEach(function (x) { if (!has(q[1], x) || !num(r[q[0]][x], 1, 1e6)) delete r[q[0]][x]; }); }); if (r.m !== undefined && !(typeof r.m === 'string' && has(C.goods, r.m))) delete r.m; }); if (!Object.keys(B).length) delete S.reg;
  }
  /* ---------- 心情和個性（規則 46）----------
   * g.fe＝現在的心情 0～100；g.md＝{代號: 這件事加減了多少}，同一件事只算一次，所以不會一直扣。判斷用的機率由客人編號固定算出，不動用營業的亂數。 */
  function mk() { return F.mind && F.mind.key || 'fe'; } // 規則 47 以前存在 g.mo，和微波爐的排隊號碼撞名，所以改名；雲端還是舊規則時沿用舊名稱，兩邊才對得起來
  function moodOf(g) { var v = g.md && g[mk()]; return typeof v === 'number' && v >= 0 && v <= 100 && !(g.mw && mk() === 'mo') ? v : undefined; }
  function nature(S, g) { // 個性：由編號固定算出；常客來很多次就是忠實熟客
    var r = g.rg && S && S.reg && S.reg[g.rg], s = (g.rg || g.id) + g.k, h = 7, i, a; if (r && F.reg && r.n + 1 >= F.reg.loyal) return 'loyal'; a = (C.fit[g.k] || 'easy').split(' '); for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return a[((h ^ h >>> 9) >>> 0) % a.length];
  }
  function luck(g, n) { return dice(parseInt(g.id.slice(1), 10), n); }
  function begin(S, g) { if (!F.mind || S.race) return; var r = g.rg && S.reg && S.reg[g.rg]; g[mk()] = Math.round(F.mind.start + (r ? (r.l - 50) * F.mind.reg : 0)); g.md = {}; }
  function hit(S, g, c) { var Q = F.mind, v = Q && Q.hit[c], t; if (!v || !g.md || g[mk()] === undefined || has(g.md, c) || Q.same[c] && has(g.md, Q.same[c])) return; t = C.nature[nature(S, g)]; v = Math.round(v * (t.care.indexOf(c) >= 0 ? Q.care : Q.rest) * (v > 0 ? t.good || 1 : t.bad || 1)); g.md[c] = v; g[mk()] = Math.max(0, Math.min(100, g[mk()] + v)); }
  function heal(S, g, c) { if (!F.mind || !g.md || g[mk()] === undefined || !has(g.md, c) || g.md[c] >= 0) return; var v = Math.round(-g.md[c] * F.mind.back); g.md[c] += v; g[mk()] = Math.min(100, g[mk()] + v); } // 問題解決了，恢復一部分
  function ease(g) { return g[mk()] === undefined || !F.mind ? 0 : Math.round(Math.max(-F.mind.lim, Math.min(F.mind.lim, (g[mk()] - F.mind.mid) * F.mind.k))); } // 心情換成滿意度
  function again(g) { var i, L = F.mind && F.mind.more; if (!L || g[mk()] === undefined) return 1; for (i = 0; i < L.length; i++) if (g[mk()] >= L[i][0]) return L[i][1]; return 1; }
  function half(S, g, c) { if (g.md && g.pat < g.max * F.mind.half) hit(S, g, c); }
  function giveUp(S, g, o) { var Q = F.mind; if (!Q || !g.md || g[mk()] === undefined || g.nq || !o || o.st !== 'new' || g[mk()] >= Q.quit[0] || g.pat >= g.max * Q.quit[1]) return false; g.nq = 1; return luck(g, 5) < Q.quit[2]; } // 很不滿：取消還沒開始做的餐點（只考慮一次）
  function basket(S, g) { // 逛貨架：心情很好多買一件；不滿就放棄還沒拿的。各只考慮一次
    var Q = F.mind, b = g.buy, L; if (!Q || !g.md || g[mk()] === undefined || g.bd || !b.cart.length) return; if (b.list.length && g[mk()] < Q.drop[0] && !b.gv) { b.gv = 1; if (luck(g, 6) < Q.drop[1]) b.list = []; } if (!b.list.length && g[mk()] >= Q.plus[0] && !b.xt) { b.xt = 1; if (luck(g, 7) < Q.plus[1]) { L = C.shop.liked(S, g); if (L) b.list = [L]; } }
  }
  function usual(S, g, L) { var r = F.mind && g.rg && S.reg && S.reg[g.rg], k = fav(r, 'f'); return k && L.indexOf(k) >= 0 && luck(g, 8) < F.mind.fav ? k : ''; } // 常客：跟上次一樣
  C.mind = { of: moodOf, key: mk, nature: nature, begin: begin, hit: hit, heal: heal, ease: ease, again: again, half: half, giveUp: giveUp, basket: basket, usual: usual };
  C.reg = { dice: dice, come: come, spend: spend, part: part, fav: fav, fit: regFit };
  C.want = { add: want, quit: quit, trim: wantFit, sum: wantSum, all: all };
  C.rep = { kind: kind, add: add, dish: dish, cart: cart, trim: trim, split: split, sum: sum, now: now };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 買完坐下吃（規則 33）：付款後才決定桌上有什麼，坐下吃不再收錢；比賽不啟用 ----------
 * 客人 g.buy.eats＝付過錢、要在店裡吃的商品；g.buy.w＝坐下後每一樣吃幾秒（吃到第幾樣由 g.t 算，不另外存）。
 * S.dine＝想內用的比例（%），沒有＝預設；S.day.s.di＝{i 內用、o 外帶、n 想內用但沒有座位} 各幾位。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid;
  function on(S) { return !!F.dine && !S.race; }
  function can(k) { return !C.goods[k].whole && /^(cake|bread|drink|hot)$/.test(C.goods[k].type) || C.goods[k].type === 'cold' && !!C.goods[k].dish || /^(n_|s_(chips|gummy|candy|bar)$)/.test(k); } // 這個商品能不能在店裡吃
  function sec(k) { var t = C.goods[k].type, Q = F.dine.sec; return t === 'drink' ? Q.drink : /^n_/.test(k) ? Q.noodle : t === 'snack' ? Q.snack : Q.food; }
  function rate(S) { return S.dine === undefined ? F.dine.def : S.dine; }
  function share(S) { return on(S) ? rate(S) / 100 : F.shop.eat; }
  function note(S, k) { if (!on(S)) return; var d = S.day.s.di = S.day.s.di || { i: 0, o: 0, n: 0 }; d[k]++; }
  function room(S) { if (!on(S) || !C.biz.food(S)) return true; return S.guests.filter(function (g) { return g.buy && g.seat; }).length < Math.max(1, Math.floor(R.seats(S).length * F.dine.half)); } // 有餐飲的店：留一半座位給點餐的客人
  function paid(S, b) { if (!on(S)) return; var L = b.eat ? b.cart.filter(function (o) { return can(o[0]) && !(b.tk && b.tk.indexOf(o[5]) >= 0); }).map(function (o) { return o[0]; }) : []; delete b.tk; if (L.length) { b.eats = L; if (C.rset.on(S) && !b.miss && S.now - b.t <= F.rack.quick) b.ez = 1; } else note(S, 'o'); } // b.ez：沒遇到缺貨、很快結完帳
  function begin(S, g) { // 坐下：決定每一樣吃多久；加起來太久就等比例縮短
    var b = g.buy, w = b.eats.map(function (k) { return C.sim.kit.between(S, sec(k)); }), n = w.reduce(function (a, x) { return a + x; }, 0), k = Math.min(1, F.dine.max / n); b.w = w.map(function (x) { return Math.round(x * k * 10) / 10; }); note(S, 'i'); if (C.conv.cozy(S, b)) C.sim.kit.note(S, g, 'y'); if (b.ez) C.sim.kit.note(S, g, 'u'); return Math.round(b.w.reduce(function (a, x) { return a + x; }, 0) * 10) / 10;
  }
  function done(g) { var b = g.buy, t = g.t, i = 0; if (!b || !b.w || g.st !== 'eat') return 0; while (i < b.w.length && t >= b.w[i]) t -= b.w[i++]; return i; } // 已經吃完幾樣
  function set(S, v) { if (!F.dine) return '雲端還沒更新，暫時不能使用'; if (F.dine.set.indexOf(v) < 0) return '不正確的動作'; if (v === F.dine.def) delete S.dine; else S.dine = v; return ''; }
  function fit(S) { if (S.dine !== undefined && (!F.dine || F.dine.set.indexOf(S.dine) < 0 || S.dine === F.dine.def)) delete S.dine; }
  C.dine = { on: on, can: can, rate: rate, share: share, note: note, room: room, paid: paid, begin: begin, done: done, set: set, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 每座櫃子的設定（規則 34） ----------
 * S.shop.rs＝{ 櫃子編號: {s: 1 只給員工, e: 1 只能外帶／2 只能內用, w: 指定補貨員, m: 剩多少％以下才補} }，只記和預設不同的。
 * S.day.s.rk＝{ 櫃子編號: [件數, 收入, 缺貨次數, 家具代號] }，付款才算；打烊後每天只留收入最高的幾座。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function on(S) { return !!F.rack && !S.race; }
  function any(S) { return on(S) && !!S.shop && !!S.shop.rs; }
  function get(S, id) { return any(S) && has(S.shop.rs, id) ? S.shop.rs[id] : {}; }
  function shut(S, id) { return !!get(S, id).s; }
  function use(S, id) { return get(S, id).u || 0; } // 成品給誰（規則 39）：0 零售和內用點餐共用、1 只零售、2 只給內用點餐
  function mode(S, id) { return get(S, id).e || 0; }
  function lets(S, it, k, g) { if (!it || !any(S)) return true; return !shut(S, it.id) && use(S, it.id) !== 2 && !(mode(S, it.id) === 2 && g && g.buy && !g.buy.eat && C.dine.can(k)); } // 只能內用：想帶走的客人不會拿
  function due(S, id) { var m = get(S, id).m || F.rack && F.rack.def || 75; return m > 99 ? 2 : m / 100; } // 剩多少以下才補；有空格就補＝永遠成立
  function able(w) { return !!w.k && C.job[w.k].can.indexOf('fill') >= 0; }
  function who(S, id) { var i = get(S, id).w, w = i && C.staff.get(S, i); return w && able(w) ? w : null; }
  function works(S, id) { var w = who(S, id); return w && C.staff.on(w) && !w.off.fill ? w : null; } // 沒上班、關掉補貨工作：當作沒有指定
  function mine(S, w, id) { return any(S) && works(S, id) === w; }
  function turn(S, w, id) { if (!any(S)) return true; var q = works(S, id); return !q || q === w; } // 輪得到這位員工補嗎
  function eats(S, id) { var t = C.shop.conf(S, id).take; return Object.keys(C.goods).some(function (k) { return t.indexOf(C.goods[k].type) >= 0 && C.dine.can(k); }); } // 這座放得下可以在店裡吃的商品嗎
  function meals(S, id) { var t = C.shop.conf(S, id).take; return Object.keys(C.goods).some(function (k) { return t.indexOf(C.goods[k].type) >= 0 && C.stk.can(k); }); } // 這座放得下可以供餐的成品嗎
  function drop(P, id) { if (!P.rs || !has(P.rs, id)) return; delete P.rs[id]; if (!Object.keys(P.rs).length) delete P.rs; }
  function put(S, id, k, v) { var P = S.shop, q; if (!v) { if (P.rs && has(P.rs, id)) { delete P.rs[id][k]; if (!Object.keys(P.rs[id]).length) drop(P, id); } return; } P.rs = P.rs || {}; q = P.rs[id] = has(P.rs, id) ? P.rs[id] : {}; q[k] = v; }
  function set(S, id, k, v) {
    if (!F.rack) return '雲端還沒更新，暫時不能使用'; if (!C.shop.sh(S, id)) return '找不到貨架'; var w, q;
    if (k === 's' && (v === 0 || v === 1)) { put(S, id, k, v); return ''; }
    if (k === 'e' && (v === 0 || v === 1 || v === 2)) { if (v && !eats(S, id)) return '這座貨架放的商品本來就只能帶走'; put(S, id, k, v); return ''; }
    if (k === 'u' && (v === 0 || v === 1 || v === 2)) { if (!F.stk) return '雲端還沒更新，暫時不能使用'; if (v && !meals(S, id)) return '這座貨架放的商品不在點餐菜單上'; put(S, id, k, v); return ''; }
    if (k === 'm' && F.rack.due.indexOf(v) >= 0) { put(S, id, k, v === F.rack.def ? 0 : v); return ''; }
    if (k === 'w' && typeof v === 'string') { w = v && C.staff.get(S, v); if (v && !w) return '找不到這位員工'; if (v && !able(w)) return C.job[w.k].name + '不會補貨'; put(S, id, k, v); return ''; }
    if (k === 'all' && v === 1) { q = get(S, id); if (q.s) return '「只給員工」不能套用到全部，不然客人沒有東西可以拿'; q = [q.e || 0, q.m || 0, q.u || 0]; C.shop.list(S).forEach(function (it) { put(S, it.id, 's', 0); put(S, it.id, 'e', eats(S, it.id) ? q[0] : 0); put(S, it.id, 'm', q[1]); if (F.stk) put(S, it.id, 'u', meals(S, it.id) ? q[2] : 0); }); return ''; }
    return '不正確的動作';
  }
  function purge(S) { var P = S.shop; if (P && P.rs) Object.keys(P.rs).forEach(function (id) { if (P.rs[id].w && !C.staff.get(S, P.rs[id].w)) put(S, id, 'w', ''); }); } // 員工離職
  function row(S, id) { var it = C.grid.get(S).id[id], s = S.day.s, q; if (!on(S) || !it || !C.fu[it.k].shelf) return null; q = s.rk = s.rk || {}; return q[id] = has(q, id) ? q[id] : [0, 0, 0, it.k]; }
  function count(S, id, n, v) { var r = row(S, id); if (r) { r[0] += n; r[1] += v; } }
  function miss(S, g) { var s = on(S) && C.shop.sh(S, g.buy.at), r; if (!s || s.set.indexOf(g.buy.list[0]) < 0) return; r = row(S, g.buy.at); if (r) r[2]++; }
  function best(o) { return Object.keys(o).sort(function (a, b) { return o[b][1] - o[a][1] || o[b][0] - o[a][0] || o[b][2] - o[a][2] || (a < b ? -1 : 1); }); }
  function trim(S) { if (on(S)) S.hist.forEach(function (h, i) { if (!h.rk) return; if (S.hist.length - i > F.rack.days) { delete h.rk; return; } best(h.rk).slice(F.rack.top).forEach(function (id) { delete h.rk[id]; }); }); }
  function sum(L) { var o = {}; L.forEach(function (s) { if (s && s.rk) Object.keys(s.rk).forEach(function (id) { var a = s.rk[id], b = o[id] = o[id] || [0, 0, 0, a[3]]; b[0] += a[0]; b[1] += a[1]; b[2] += a[2]; }); }); return o; }
  function rich(S, L) { // 買了兩種以上，而且開放的櫃子上有很多種商品
    if (!on(S) || L.every(function (k) { return k === L[0]; })) return false; var o = {}; C.shop.list(S).forEach(function (it) { if (!shut(S, it.id)) C.shop.sh(S, it.id).on.forEach(function (x) { if (x) o[x[0]] = 1; }); }); return Object.keys(o).length >= F.rack.rich;
  }
  function fit(S) { // 讀檔：看不懂的拿掉
    var P = S.shop; if (!P || P.rs === undefined) return; if (!F.rack || !obj(P.rs)) { delete P.rs; return; }
    Object.keys(P.rs).forEach(function (id) { var q = P.rs[id]; if (!obj(q) || !C.shop.sh(S, id)) { delete P.rs[id]; return; } Object.keys(q).forEach(function (k) { var v = q[k]; if (!(k === 's' && v === 1 || k === 'u' && F.stk && (v === 1 || v === 2) && meals(S, id) || k === 'e' && (v === 1 || v === 2) && eats(S, id) || k === 'm' && F.rack.due.indexOf(v) >= 0 && v !== F.rack.def || k === 'w' && typeof v === 'string' && C.staff.get(S, v) && able(C.staff.get(S, v)))) delete q[k]; }); if (!Object.keys(q).length) delete P.rs[id]; }); if (!Object.keys(P.rs).length) delete P.rs;
  }
  C.rset = { use: use, meals: meals, on: on, any: any, get: get, shut: shut, mode: mode, lets: lets, due: due, who: who, works: works, able: able, mine: mine, turn: turn, eats: eats, drop: drop, set: set, purge: purge, count: count, miss: miss, best: best, trim: trim, sum: sum, rich: rich, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 便利商店設備（規則 35）：購物籃架、微波爐台、自助結帳機。沒有擺就和以前完全一樣；比賽不啟用 ----------
 * 客人 g.buy.bk＝手上的籃子是哪一座的（還剩幾個由它算出來，不另外存），付款或離開就還回去；g.buy.ht＝已經決定過要不要加熱、g.buy.warm＝有加熱；g.mw、g.mo＝用哪一台微波爐、第幾個來的；g.sp＝自助結帳掃描了幾秒。
 * 客人 st：enter 進店 → basket 去拿籃子 → pick 開始逛；付款後 review → mq 排微波爐 → heat 加熱 → review 找座位。S.day.s.cv＝{b 拿籃子的客人、h 加熱次數、s 自助結帳人數}。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, X = C.sim.kit;
  function on(S) { return !!F.conv && !S.race; }
  function item(S, id) { return R.get(S).id[id]; }
  function count(S, k) { if (!on(S)) return; var d = S.day.s.cv = S.day.s.cv || { b: 0, h: 0, s: 0 }; d[k]++; }
  function near(S, g, r, ok) { // 最近的一座走得到、用得了的設備：[設備, 站的位置]
    var at = R.here(S, g), b = null, bd = 1e9; R.role(S, r).forEach(function (it) { if (!ok(it)) return; var p = R.near(S, at[0], at[1], R.spots(S, it)), d = p ? R.dist(S, p[0], p[1])[at[1] * S.W + at[0]] : -1; if (d >= 0 && d < bd) { bd = d; b = [it, p]; } }); return b;
  }
  /* 購物籃 */
  function left(S, id) { var it = item(S, id); return it ? F.conv.rack[it.k] - S.guests.filter(function (g) { return g.buy && g.buy.bk === id; }).length : 0; } // 這座還有幾個籃子
  function fetch(S, g) { var q = on(S) && near(S, g, 'basket', function (it) { return left(S, it.id) > 0; }); if (!q || !X.go(S, g, q[1][0], q[1][1])) return false; g.buy.bk = q[0].id; g.st = 'basket'; g.t = 0; return true; } // 決定去拿就先留一個，不會兩個人拿同一個
  function grab(S, g) { var b = g.buy, it = item(S, b.bk), z, L; g.st = 'pick'; g.t = 0; if (!it) { delete b.bk; return; } X.face(g, it.x, it.y); count(S, 'b'); z = X.rnd(S); L = C.shop.sells(S, g); if (L.length) C.shop.wish(S, g, L, z < F.conv.more[1] ? 2 : z < F.conv.more[0] ? 1 : 0); }
  function paid(S, g, n) { if (!g.buy.bk) return; if (on(S) && n >= F.conv.many) X.note(S, g, 'i', g.buy.bk, n); delete g.buy.bk; }
  /* 微波爐 */
  function cup(k) { return /^n_/.test(k); }
  function weight(S, k) { return on(S) && cup(k) && R.role(S, 'micro').some(function (it) { return C.shop.reach(S, it); }) ? F.conv.micro.w : 1; }
  function line(S, id) { return S.guests.filter(function (g) { return g.mw === id && (g.st === 'mq' || g.st === 'heat'); }).sort(function (a, b) { return a.mo - b.mo; }); }
  function heat(S, g) { // 付完錢、要內用、有買杯麵：先去加熱；排滿了就直接找座位
    var b = g.buy, q; if (!on(S) || b.ht || !b.eats || !b.eats.some(cup) || !R.role(S, 'micro').length) return false; b.ht = 1; q = near(S, g, 'micro', function (it) { return line(S, it.id).length <= F.conv.micro.max; }); if (!q) return false; g.mw = q[0].id; g.mo = ++S.seq; g.st = 'mq'; g.t = 0; return true;
  }
  function warm(S, g, dt, av) {
    var it = item(S, g.mw), p = it && R.spots(S, it)[0], i, v = F.guest.speed, end = function () { delete g.mw; delete g.mo; g.st = 'review'; g.t = F.guest.review; }; if (!p) return end(); if (g.st === 'heat') { if (g.t >= F.conv.micro.sec) { g.buy.warm = 1; count(S, 'h'); end(); } return; }
    i = line(S, g.mw).indexOf(g); if (i > 0) { if (g.t >= F.conv.micro.wait) return end(); X.standBy(S, g, p[0], p[1], i - 1, av); X.walk(g, v, dt); return; } if (!X.go(S, g, p[0], p[1])) return end(); if (X.walk(g, v, dt)) { X.face(g, it.x, it.y); g.st = 'heat'; g.t = 0; }
  }
  function cozy(S, b) { return on(S) && (!!b.warm || b.eats.some(function (k) { return C.goods[k].type === 'hot'; })); } // 吃到熱的
  /* 自助結帳 */
  function self(S, g) { var k = g && g.buy && S.regOf && S.regOf[g.id], it = k && item(S, k); return !!it && C.fu[it.k].role === 'self'; } // 這位客人排的是自助結帳機
  function scan(S, g, id) { return (F.conv.self.sec + F.conv.self.each * g.buy.cart.length) * C.econ.gearFx(S, id); } // 要掃描幾秒
  function rate(S) { return on(S) ? R.role(S, 'self').reduce(function (n, it) { return n + 60 / ((F.conv.self.sec + F.conv.self.each * 2) * C.econ.gearFx(S, it.id)); }, 0) : 0; } // 離線：每分鐘可以結幾位
  C.conv = { on: on, count: count, left: left, fetch: fetch, grab: grab, paid: paid, weight: weight, line: line, heat: heat, warm: warm, cozy: cozy, self: self, scan: scan, rate: rate };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 蛋糕店（規則 36）：整顆切片、禮盒包裝。沒有擺蛋糕裝飾台和包裝台，就和以前完全一樣；比賽不啟用 ----------
 * 切片工作：jobs 的 k＝slice、ref＝裝飾台/切片代號。做完的那一刻才從倉庫拿 1 顆、放回 6 片，中途取消不會少東西。
 * S.shop.pk＝包裝盒有幾份；客人 g.buy.wp＝1 想包裝（已經留一份）、2 包好整顆的、3 包好其他蛋糕的。S.day.s.ck＝{c 切了幾顆、w 包裝幾份、v 包裝收入}。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, E = C.econ, R = C.grid, X = C.sim.kit;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function on(S) { return !!F.cake && !S.race; }
  function item(S, id) { return R.get(S).id[id]; }
  function count(S, k, n) { var d = S.day.s.ck = S.day.s.ck || { c: 0, w: 0, v: 0 }; d[k] += n; }
  /* 切片 */
  function able(S) { return on(S) && R.role(S, 'cut').some(function (it) { return C.shop.reach(S, it); }); } // 有走得到的裝飾台
  function parse(S, ref) { var p = ref.split('/'), it = item(S, p[0]), g = has(C.goods, p[1]) && C.goods[p[1]]; return on(S) && it && C.fu[it.k].role === 'cut' && g && g.cut ? { it: it, k: p[1], w: g.cut } : null; }
  function can(S, ref) { if (C.bday.mine(ref)) return C.bday.can(S, ref); var q = parse(S, ref); return !!q && !!S.shop && !S.shop.view && S.lv >= C.goods[q.k].lv && (C.shop.have(S, q.w) > 0 && C.shop.left(S) >= F.cake.cut - 1 || rack(ref) && !!C.shop.onRack(S, q.w) && C.shop.left(S) >= F.cake.cut); }
  function rack(ref) { return !!F.bday && ref.split('/')[2] === 's'; } // 裝飾台/切片/s：倉庫沒有整顆時，可以拿櫃子上的（規則 38）
  function busy(S, j) { var t = j.ref.split('/')[0]; return S.jobs.some(function (x) { return x !== j && x.k === 'slice' && x.by && x.ref.split('/')[0] === t; }); } // 一座一次切一顆
  function spare(S, w) { // 整顆先留給要賣整顆的櫃子，剩下的才能切
    var c = C.shop.count(S, w); return Math.max(0, c.wh + c.bake + c.box + C.shop.reserve(S, w) - C.shop.share(S, w).reduce(function (n, x) { return n + x.get; }, 0));
  }
  function need(S, k) { return C.sw.off(S, 'auto', k) ? 0 : Math.max(0, C.shop.short(S, k), C.sliced(S).indexOf(k) >= 0 ? F.slc.keep - C.stk.free(S, k) : 0); } // 櫃子缺幾片；放在點餐菜單上的，店裡至少留幾片
  function slices(w) { return Object.keys(C.goods).filter(function (k) { return C.goods[k].cut === w; }); }
  function more(S, w) { if (!C.goods[w].whole || !S.shop || !able(S)) return 0; var n = slices(w).reduce(function (a, k) { return a + Math.ceil(need(S, k) / F.cake.cut); }, 0); return n ? Math.max(0, n - spare(S, w)) : 0; } // 為了切片還要多烤幾顆
  function list(S, w) { // 廚師自動切：[[裝飾台/切片, 急不急]…]
    if (!on(S) || !S.shop || S.shop.view || C.job[w.k].can.indexOf('oven') < 0 || w.off.oven || C.shop.left(S) < F.cake.cut - 1) return []; var T = R.role(S, 'cut').filter(function (it) { return !S.jobs.some(function (j) { return j.k === 'slice' && j.ref.split('/')[0] === it.id; }); }), seen = {}, o = []; if (!T.length) return o;
    var see = function (k) { var n, g = k && C.goods[k]; if (!g || !g.cut || seen[k]) return; seen[k] = 1; if (S.lv < g.lv || !C.shop.have(S, g.cut) || S.jobs.some(function (j) { return j.k === 'slice' && j.ref.split('/')[1] === k; })) return; n = need(S, k); if (!n || Math.min(C.shop.have(S, g.cut), spare(S, g.cut)) < 1) return; T.forEach(function (t) { o.push([t.id + '/' + k, -n]); }); }; C.sliced(S).forEach(see); C.shop.list(S).forEach(function (it) { C.shop.sh(S, it.id).set.slice(0, C.shop.cap(S, it.id)).forEach(see); }); return o;
  }
  function work(S, w, j) { if (C.bday.mine(j.ref)) return C.bday.work(S, w, j); var q; if (w.t < F.cake.sec) return ''; q = can(S, j.ref) && parse(S, j.ref); if (!q || !C.shop.slice(S, q.k, rack(j.ref))) return 'done'; count(S, 'c', 1); X.ev('cut', { at: q.it.id, k: q.k }); return 'did'; }
  /* 包裝 */
  function wraps(S) { return on(S) && R.role(S, 'wrap').length > 0 && R.role(S, 'register').length > 0; }
  function boxes(S) { return S.shop && S.shop.pk || 0; }
  function free(S) { return boxes(S) - S.guests.filter(function (g) { return g.buy && g.buy.wp === 1; }).length; } // 扣掉已經答應客人的
  function ask(S, g) { // 選完商品、去排隊之前：決定要不要包裝
    var b = g.buy, W = F.cake && F.cake.wrap, w, c; if (!wraps(S) || free(S) < 1) return; w = b.cart.some(function (o) { return C.goods[o[0]].whole; }); c = b.cart.some(function (o) { return C.goods[o[0]].type === 'cake' && (!b.eat || b.tk && b.tk.indexOf(o[5]) >= 0); }); if (!w && !c) return; if (X.rnd(S) < (w ? W.whole : W.other)) b.wp = 1;
  }
  function desks(S, g) { var L = R.role(S, 'register'); return !g.buy || (g.buy.wp || g.bd) && L.length ? L : L.concat(R.role(S, 'self')); } // 這位客人可以去哪些地方結帳
  function slow(g) { return g.buy.wp === 1 ? F.cake.wrap.sec : 0; }
  function due(S, b) { return b.wp === 1 && boxes(S) > 0 ? F.cake.wrap.fee : 0; } // 要加收多少
  function wrap(S, b) { if (!due(S, b)) { delete b.wp; return 0; } if (!--S.shop.pk) delete S.shop.pk; b.wp = b.cart.some(function (o) { return C.goods[o[0]].whole; }) ? 2 : 3; count(S, 'w', 1); count(S, 'v', F.cake.wrap.fee); return F.cake.wrap.cost; } // 付款成功才用掉盒子；回傳盒子成本
  function book(S, b, v) { if (!v) return; var o = b.cart.filter(function (x) { return C.goods[x[0]].type === 'cake'; })[0], t = C.rep.kind(S, o[0], item(S, o[3])); C.rep.add(S, t, 'i', v); C.rep.add(S, t, 'c', F.cake.wrap.cost); } // 各店報表：算給賣蛋糕的那一家
  function buy(S, n) {
    var W = F.cake && F.cake.wrap, c, P; if (!W) return '雲端還沒更新，暫時不能使用'; if (n < 1 || n % W.lot) return '一次買 ' + W.lot + ' 份'; if (!R.role(S, 'wrap').length) return '先擺一座包裝台'; if (boxes(S) + n > W.max) return '包裝盒最多放 ' + W.max + ' 份'; c = n * W.cost; if (!E.post(S, E.tx(S, 'goods'), 'ing', -c, 'box×' + n)) return '咖啡幣不夠';
    if (!S.shop) S.shop = { wh: 0, goods: {}, shelf: {}, price: {}, bake: [], kept: {}, next: 3 }; P = S.shop; P.pk = (P.pk || 0) + n; S.day.s.buy += c; S.day.s.buyg = (S.day.s.buyg || 0) + c; return '';
  }
  function restock(S, keep) { var W = F.cake && F.cake.wrap; if (!wraps(S) || !S.shop || S.shop.view || boxes(S) >= W.low || C.pur.most(S, keep, W.cost, W.lot, 0) < W.lot || buy(S, W.lot)) return 0; C.pur.spend(S, W.lot * W.cost); return W.lot; } // 店長自動進貨
  C.cake = { on: on, able: able, can: can, busy: busy, spare: spare, more: more, list: list, work: work, wraps: wraps, boxes: boxes, free: free, ask: ask, desks: desks, slow: slow, due: due, wrap: wrap, book: book, buy: buy, restock: restock };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 生日蛋糕預約（規則 38） ----------
 * S.bd＝{ r 這個功能自己的亂數（不影響其他客人）, n 流水號, d 今天排過預約的營業日, p 今天預約出現的秒數, kit 生日用品幾份, q 預約單 }，第一次有預約時才有。
 * 預約單：{ id, k 哪一款, st ask 等店主回覆／ok 接單了／done 裝飾好、留給這位客人, day 哪一天來拿, at 那天第幾秒來, c 成本（done 才有）, g 來拿的客人（到店才有） }。
 * 蛋糕體用原本的烤爐、製作中、成品倉庫；裝飾好的那一刻從倉庫拿出 1 顆放進預約單，客人拿到手上就從預約單拿掉，同一顆只會在一個地方。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, E = C.econ, R = C.grid, X = C.sim.kit, K = ['kb_bear', 'kb_star'];
  function on(S) { return !!F.bday && !S.race; }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function int(v, a, b) { return typeof v === 'number' && v >= a && v <= b && v === Math.floor(v); }
  function book(S) { return S.bd && F.bday ? S.bd.q : []; }
  function rnd(S) { var b = S.bd; b.r = (Math.imul(b.r, 1664525) + 1013904223) >>> 0; return (b.r >>> 8) / 16777216; }
  function miss(S) { // 還缺什麼才會有人來預約
    if (S.lv < F.bday.lv) return '店鋪 ' + F.bday.lv + ' 級'; if (C.biz.off(S, 'cake')) return '打開「蛋糕店」'; if (!R.role(S, 'oven').length) return '烤爐'; if (!C.cake.able(S)) return '走得到的' + C.fu['table-icing'].name; return R.role(S, 'register').length ? '' : '收銀台';
  }
  function kinds(S) { return K.filter(function (k) { return S.lv >= C.goods[k].lv; }); }
  function open(S) { return book(S).filter(function (o) { return o.st !== 'ask'; }); }
  function held(S) { return book(S).filter(function (o) { return o.st === 'done'; }).length; } // 佔成品倉庫幾件
  function value(S) { return S.bd && F.bday ? book(S).reduce(function (n, o) { return n + (o.c || 0); }, 0) + S.bd.kit * F.bday.kit.cost : 0; }
  function todo(S, k) { return book(S).filter(function (o) { return o.st === 'ok' && o.k === k; }).sort(function (a, b) { return a.day - b.day || a.at - b.at; }); }
  function short(S, k) { if (!on(S)) return 0; var a = C.shop.count(S, k); return todo(S, k).length - a.wh - a.bake - a.box; } // 還要烤幾顆
  function wants(S) { return on(S) && S.bd ? kinds(S).filter(function (k) { return short(S, k) > 0; }) : []; }
  /* 裝飾：和切蛋糕同一種工作，ref＝裝飾台/蛋糕代號 */
  function mine(ref) { return K.indexOf(ref.split('/')[1]) >= 0; }
  function can(S, ref) { var p = ref.split('/'), it = R.get(S).id[p[0]]; return on(S) && !!S.bd && !!it && C.fu[it.k].role === 'cut' && S.bd.kit > 0 && C.shop.have(S, p[1]) > 0 && todo(S, p[1]).length > 0; }
  function list(S, w) {
    if (!on(S) || !S.bd || C.job[w.k].can.indexOf('oven') < 0 || w.off.oven) return []; var o = []; R.role(S, 'cut').forEach(function (t) { K.forEach(function (k) { if (can(S, t.id + '/' + k) && !S.jobs.some(function (j) { return j.k === 'slice' && (j.ref.split('/')[1] === k || j.ref.split('/')[0] === t.id); })) o.push([t.id + '/' + k, -999]); }); }); return o;
  }
  function work(S, w, j) {
    if (w.t < F.bday.deco) return ''; if (!can(S, j.ref)) return 'done'; var k = j.ref.split('/')[1], o = todo(S, k)[0], c = C.shop.out(S, k); if (c < 0) return 'done'; S.bd.kit--; o.c = c + F.bday.kit.cost; o.st = 'done'; X.ev('bddone', { id: o.id, k: k }); return 'did';
  }
  /* 店主的決定 */
  function act(S, op, id) {
    var B = S.bd, o, c, Q = F.bday && F.bday.kit; if (!Q) return '雲端還沒更新，暫時不能使用'; if (op === 'kit') { if (miss(S)) return '還需要' + miss(S); B = make(S); if (B.kit + Q.lot > Q.max) return '生日用品最多放 ' + Q.max + ' 份'; c = Q.lot * Q.cost; if (!E.post(S, E.tx(S, 'goods'), 'ing', -c, 'bday×' + Q.lot)) return '咖啡幣不夠'; B.kit += Q.lot; S.day.s.buy += c; S.day.s.buyg = (S.day.s.buyg || 0) + c; return ''; }
    o = book(S).filter(function (x) { return x.id === id; })[0]; if (!o) return '找不到這張預約';
    if (op === 'yes') { if (o.st !== 'ask') return '已經接單了'; if (open(S).length >= F.bday.max) return '最多同時接 ' + F.bday.max + ' 張'; o.st = 'ok'; o.day = S.day.no + 1; o.at = Math.round(F.daySec * (F.bday.day[0] + rnd(S) * (F.bday.day[1] - F.bday.day[0]))); return ''; }
    if (op === 'no') { if (o.st !== 'ask') return '已經接單了，要改按取消'; drop(S, o); return ''; }
    if (op === 'off') { if (o.st === 'ask') return '還沒有接單'; if (o.day <= S.day.no) return '今天就要來拿了，不能取消'; if (o.c) { S.day.s.waste += o.c; C.rep.add(S, C.rep.kind(S, o.k), 'w', o.c); } drop(S, o); return ''; } return '不正確的動作';
  }
  function drop(S, o) { S.bd.q.splice(S.bd.q.indexOf(o), 1); }
  function make(S) { return S.bd = S.bd || { r: S.rng >>> 0, n: 0, d: 0, p: [], kit: 0, q: [] }; }
  function restock(S, keep) { var Q = F.bday && F.bday.kit; if (!on(S) || !S.bd || S.bd.kit >= Q.low || !todo(S, K[0]).length && !todo(S, K[1]).length || C.pur.most(S, keep, Q.cost, Q.lot, 0) < Q.lot || act(S, 'kit')) return 0; C.pur.spend(S, Q.lot * Q.cost); return Q.lot; } // 店長自動進貨：有接單才買
  /* 每一步：排今天的預約、預約出現、客人來拿 */
  function step(S) {
    if (!on(S)) return; var B = S.bd, D = S.day, Q = F.bday, L, i; if (D.st === 'open' && (!B || B.d !== D.no) && !miss(S)) { B = make(S); B.d = D.no; B.p = []; for (i = S.lv >= Q.two ? 2 : 1; i > 0; i--) if (rnd(S) < Q.p) B.p.push(Math.round(F.daySec * (Q.ask[0] + rnd(S) * (Q.ask[1] - Q.ask[0])))); B.p.sort(function (a, b) { return a - b; }); }
    if (!B) return; if (D.st === 'open' && B.d === D.no && B.p.length && D.t >= B.p[0]) { B.p.shift(); if (!miss(S) && open(S).length < Q.max) { L = kinds(S); i = { id: 'y' + (++B.n), k: L[Math.floor(rnd(S) * L.length)], st: 'ask' }; B.q.push(i); X.ev('bdask', { id: i.id, k: i.k }); } }
    B.q.forEach(function (o) { if (o.g && !S.guests.some(function (g) { return g.id === o.g; })) { delete o.g; o.day = D.no + 1; } if (o.st !== 'ask' && !o.g && D.st === 'open' && o.day <= D.no && D.t >= o.at && R.role(S, 'register').length && C.sim.passable(S)) come(S, o); }); // 清場被請走的客人，下一個營業日再來
  }
  function come(S, o) { X.spawn(S); var g = S.guests[S.guests.length - 1]; g.buy = { list: [], cart: [], money: 0, will: 1, miss: 0, dear: 0, eat: 0, at: '', slot: -1 }; g.bd = o.id; g.tn = 0; o.g = g.id; X.ev('bdcome', { id: g.id, k: o.k, ok: o.st === 'done' ? 1 : 0 }); }
  function take(S, g) { // 做好了就拿到手上，去排隊付錢
    var o = book(S).filter(function (x) { return x.g === g.id; })[0]; if (!o || o.st !== 'done') return false; g.buy.cart.push([o.k, C.goods[o.k].price, o.c, '', -1, ++S.seq, C.shop.today(S)]); drop(S, o); g.st = 'pay'; g.t = 0; g.buy.t = S.now; X.setPat(g, F.guest.payPat); S.payq.push(g.id); return true;
  }
  function guest(S, g, dt, qi, av) {
    var v = F.guest.speed, e; if (g.st === 'enter') { if (X.walk(g, v, dt) && !take(S, g)) { g.st = 'await'; g.t = 0; } return true; } if (g.st !== 'await') return false; if (take(S, g)) return true;
    if (g.t >= F.bday.wait) { e = book(S).filter(function (x) { return x.g === g.id; })[0]; if (e) drop(S, e); stat(S, 'm', 1); X.note(S, g, 'j'); X.leave(S, g, 'angry', '我的生日蛋糕還沒好…'); return true; } e = R.entry(S); X.standBy(S, g, e[0], e[1], qi.w++, av); X.walk(g, v, dt); return true;
  }
  function stat(S, k, n) { var d = S.day.s.bd = S.day.s.bd || { n: 0, v: 0, m: 0 }; d[k] += n; }
  function paid(S, g, v) { if (!g.bd) return; stat(S, 'n', 1); stat(S, 'v', v); X.note(S, g, 'B'); }
  function night(S) { if (!S.bd || !F.bday) return; S.bd.q = S.bd.q.filter(function (o) { return o.st !== 'ask'; }); S.bd.p = []; S.bd.q.forEach(function (o) { delete o.g; if (o.day <= S.day.no) o.day = S.day.no + 1; }); } // 打烊：沒回覆的預約取消；提早打烊還沒來的，下一個營業日再來
  function fit(S) { // 讀檔：看不懂的拿掉
    if (S.bd === undefined || !F.bday) return; var B = S.bd, seen = {}; if (!obj(B) || !Array.isArray(B.q)) { delete S.bd; return; } if (!int(B.r, 0, 4294967295)) B.r = 1; if (!int(B.n, 0, 1e9)) B.n = B.q.length; if (!int(B.d, 0, 1e9)) B.d = 0; if (!int(B.kit, 0, F.bday.kit.max)) B.kit = 0; if (!Array.isArray(B.p) || !B.p.every(function (t) { return int(t, 0, F.daySec); })) B.p = [];
    B.q = B.q.filter(function (o) { if (!obj(o) || typeof o.id !== 'string' || seen[o.id] || K.indexOf(o.k) < 0 || ['ask', 'ok', 'done'].indexOf(o.st) < 0 || o.st !== 'ask' && !(int(o.day, 0, 1e9) && int(o.at, 0, F.daySec)) || o.st === 'done' && !int(o.c, 0, 1e6)) return false; seen[o.id] = 1; return true; });
  }
  C.bday = { K: K, on: on, miss: miss, book: book, open: open, held: held, value: value, todo: todo, short: short, wants: wants, mine: mine, can: can, list: list, work: work, act: act, restock: restock, step: step, guest: guest, paid: paid, night: night, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 成品優先供餐（規則 39） ----------
 * 客人點餐時，先把現成的成品留給這張訂單；都沒有才請廚師做。只有「點餐菜單和貨架都有」的料理才有成品。
 * 留給訂單的那一份，從倉庫數量或貨架格子移到訂單自己身上，所以別的客人、補貨員、廚師都看不到它，不會有兩份：
 *   o.gi＝[成本, 哪天做的（-1＝不會過期）, 流水號]、o.sk＝現在放在哪（wh 倉庫、貨架編號、設備編號）、o.si＝貨架第幾格。服務生拿起來之後 sk 拿掉，st＝carry。
 *   還在製作中的那一批：o.bk＝那一批的編號、st＝cook，做好的那一刻才從那一批拿出來。
 * 貨架那一格在服務生來拿之前不能補別的東西（slots）。S.sv＝{ 料理: 供餐模式 }，只記和預設不同的。S.day.s.sv＝今天用成品供餐幾份。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, P = C.shop, X = C.sim.kit;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function int(v, a) { return typeof v === 'number' && isFinite(v) && v >= a && v === Math.floor(v); }
  function on(S) { return !!F.stk && !S.race && !(S.shop && S.shop.view); }
  function can(k) { return has(C.goods, k) && (has(C.dish, k) || C.slice(k)); } // 有成品形式的料理
  function def(k) { return F.stk.def[C.goods[k].type] === 0 ? 0 : 1; }
  function mode(S, k) { return !on(S) || !can(k) ? 1 : C.slice(k) ? 2 : S.sv && has(S.sv, k) ? S.sv[k] : def(k); }
  function all(S) { return Object.keys(S.orders).map(function (i) { return S.orders[i]; }); }
  function booked(S, id) { var n = 0, i; for (i in S.orders) if (S.orders[i].bk === id) n++; return n; } // 這一批有幾份留給訂單了
  function slots(S, id) { var u = null, i, o; for (i in S.orders) { o = S.orders[i]; if (o.sk === id && o.si >= 0) (u = u || {})[o.si] = o; } return u; } // 這座貨架哪幾格的商品留給訂單了
  function held(S) { var n = 0, i; for (i in S.orders) if (S.orders[i].sk === 'wh') n++; return n; } // 還放在倉庫、留給訂單的
  function value(S) { var v = 0, i, o; for (i in S.orders) { o = S.orders[i]; if (o.gi && (o.sk || o.st === 'carry')) v += o.gi[0]; } return v; }
  function racks(S) { return P.list(S).filter(function (it) { return C.rset.use(S, it.id) !== 1 && C.rset.mode(S, it.id) !== 1 && R.reach(S, it, 0); }); } // 可以拿來供餐的（員工去拿）貨架：不是「只零售」也不是「只能外帶」
  function batch(S, k) { return P.get(S).bake.filter(function (b) { return b.dish === k && b.n > booked(S, b.id); }).sort(function (a, b) { return b.ok - a.ok || (a.sec - a.t) - (b.sec - b.t); })[0]; }
  function free(S, k) { // 現在有幾份可以供餐：倉庫、貨架、製作中還沒分配的
    if (!on(S) || !can(k)) return 0; var n = P.have(S, k); racks(S).forEach(function (it) { P.sh(S, it.id).on.forEach(function (o) { if (o && o[0] === k) n++; }); }); P.get(S).bake.forEach(function (b) { if (b.dish === k) n += b.n - booked(S, b.id); }); return n;
  }
  function any(S, k) { return mode(S, k) !== 1 && S.lv >= C.md[k].lv && free(S, k) > 0; }
  function give(S, o, sk, si, c, day, seq) { o.st = 'ready'; o.r = S.now; o.sk = sk; if (si >= 0) o.si = si; o.gi = [c, day >= 0 ? day : -1, seq]; o.cost = c; o.q = X.grade(S, o.dish); }
  function part(S, b) { var c = b.n === 1 ? b.cost : Math.round(b.cost / b.n); b.n--; b.cost -= c; return c; } // 從一批裡拿一份
  function sweep(S) { var B = S.shop.bake, i; for (i = 0; i < B.length; i++) if (B[i].n < 1) B.splice(i--, 1); } // 拿光的那一批收掉，設備就空出來
  function claim(S, o) { // 幫剛點的訂單留一份；回傳有沒有留到
    var k = o.dish, L, b, lot, c, s; if (!any(S, k)) return false; lot = S.shop && S.shop.lots && S.shop.lots[k]; L = P.have(S, k) > 0 ? [[lot && lot.length ? lot[0][1] : -1, 0, 0]] : [];
    racks(S).forEach(function (it) { P.sh(S, it.id).on.forEach(function (x, i) { if (x && x[0] === k) L.push([x.length > 3 ? x[3] : -1, 1, x[2], it.id, i]); }); }); b = L.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; })[0]; // 最早做的先拿；同一天的先拿倉庫的
    if (b && !b[1]) { c = P.out(S, k); give(S, o, 'wh', -1, c, b[0], 0); return true; } if (b) { s = P.sh(S, b[3]); c = s.on[b[4]]; s.on[b[4]] = 0; give(S, o, b[3], b[4], c[1], b[0], c[2]); return true; }
    b = batch(S, k); if (!b) return false; if (b.ok) { give(S, o, b.eq, -1, part(S, b), C.goods[k].keep ? b.day : -1, 0); sweep(S); } else { o.st = 'cook'; o.bk = b.id; } return true;
  }
  function step(S) { // 做好的那一批，先分給等它的訂單
    var i, o, L = S.shop && S.shop.bake, n = 0; if (F.slc) for (i in S.orders) if (S.orders[i].st === 'new' && C.slice(S.orders[i].dish) && claim(S, S.orders[i])) X.ev('ready', S.orders[i]); if (!L || !L.length) return; for (i in S.orders) { o = S.orders[i]; if (!o.bk) continue; var b = L.filter(function (x) { return x.id === o.bk; })[0]; if (b && !b.ok) continue; delete o.bk; if (b && b.n > 0) { give(S, o, b.eq, -1, part(S, b), C.goods[o.dish].keep ? b.day : -1, 0); X.ev('ready', o); n++; } else o.st = 'new'; } if (n) sweep(S);
  }
  function home(S, k, c, day) { P.put(S, k, 1, c, day >= 0 ? day : undefined); } // 放進成品倉庫
  function keeps(S, k) { return on(S) && can(k) && (mode(S, k) !== 1 || P.list(S).some(function (it) { return P.sh(S, it.id).set.indexOf(k) >= 0; })); } // 做好沒人要的，留著用得到嗎
  function back(S, o) { // 訂單取消：還用得到的成品放回去，回傳 true＝沒有浪費
    var k = o.dish, g = o.gi, s, w, q, c; if (o.st === 'served' || o.st === 'new') return false; if (o.bk) { delete o.bk; return true; }
    if (g && o.sk) { s = o.si >= 0 && P.sh(S, o.sk); if (s && !s.on[o.si] && s.set[o.si] === k) s.on[o.si] = [k, g[0], g[2]].concat(C.goods[k].keep ? [g[1]] : []); else if (o.sk !== 'wh' && !(o.si >= 0) && R.get(S).id[o.sk]) lay(S, o.sk, k, g[0], 1, 1, 1, g[1]); else home(S, k, g[0], g[1]); delete o.sk; delete o.si; return true; }
    if (!g && !keeps(S, k)) return false; c = o.cost; if (o.st === 'carry') { w = S.workers.filter(function (x) { return x.carry === o.id || x.tray && x.tray.indexOf(o.id) >= 0; })[0]; if (!g && P.left(S) < 1) return false; q = C.goods[k].keep ? [k, c, g ? g[1] : P.today(S)] : [k, c]; if (w) { w.hl = 1; (w.box = w.box || []).push(q); } else home(S, k, c, q[2]); return true; } // 已經端在手上：員工拿回倉庫
    if (o.st === 'cook') { q = S.eq[o.eq]; if (!q || q.o !== o.id) return false; lay(S, o.eq, k, c, q.t, q.sec, 0, P.today(S)); return true; } // 已經開始做：做完變成一般成品
    if (o.eq) { lay(S, o.eq, k, c, 1, 1, 1, P.today(S)); return true; } if (P.left(S) < 1) return false; home(S, k, c, P.today(S)); return true;
  }
  function lay(S, eq, k, c, t, sec, done, day) { var b = { id: 'b' + (++S.seq), eq: eq, dish: k, n: 1, cost: c, t: t, sec: sec, ok: done }; if (C.goods[k].keep) b.day = day; P.make(S).bake.push(b); } // 留在設備上，由員工端走
  function set(S, k, v) {
    if (!F.stk) return '雲端還沒更新，暫時不能使用'; if (!has(C.dish, k) || v < 0 || v > 2) return '不正確的動作'; if (!can(k)) return '這道料理只能現點現做'; if (v === 2 && S.menu.indexOf(k) >= 0 && !C.sw.rest(S, k)) return '菜單至少要留一道可以製作的料理';
    if (v === def(k)) { if (S.sv) { delete S.sv[k]; if (!Object.keys(S.sv).length) delete S.sv; } return ''; } S.sv = S.sv || {}; S.sv[k] = v; return '';
  }
  function info(S, k) { // 給畫面看：留給訂單的、等它做好的、等廚師做的
    var r = { hold: 0, wait: 0, todo: 0 }; all(S).forEach(function (o) { if (o.dish !== k) return; if (o.sk) r.hold++; else if (o.bk) r.wait++; else if (o.st === 'new') r.todo++; }); return r;
  }
  function fit(S) { // 讀檔：看不懂的設定拿掉；位置不對的成品放進倉庫，不會不見也不會多一份
    if (S.sv !== undefined) { if (!F.stk || !obj(S.sv)) delete S.sv; else { Object.keys(S.sv).forEach(function (k) { var v = S.sv[k]; if (!can(k) || C.slice(k) || v !== 0 && v !== 1 && v !== 2 || v === def(k)) delete S.sv[k]; }); if (!Object.keys(S.sv).length) delete S.sv; } }
    var seen = {}; all(S).forEach(function (o) {
      var g = o.gi, s, n; if (o.bk !== undefined) { var b = P.get(S).bake.filter(function (x) { return x.id === o.bk; })[0]; n = seen[o.bk] = (seen[o.bk] || 0) + 1; if (!F.stk || !can(o.dish) || o.st !== 'cook' || !b || b.dish !== o.dish || n > b.n) { seen[o.bk]--; delete o.bk; if (o.st === 'cook') o.st = 'new'; } }
      if (g !== undefined && !((can(o.dish) || has(C.goods, o.dish) && C.goods[o.dish].cut) && Array.isArray(g) && g.length === 3 && int(g[0], 0) && int(g[1], -1) && int(g[2], 0))) { delete o.gi; g = undefined; } if (o.sk === undefined) { delete o.si; return; }
      if (o.st !== 'ready' || !g) { delete o.sk; delete o.si; delete o.gi; if (o.st === 'ready') o.st = 'new'; return; } if (!F.stk || !can(o.dish)) { home(S, o.dish, g[0], g[1]); delete o.sk; delete o.si; delete o.gi; o.st = 'new'; o.cost = 0; return; }
      if (o.sk === 'wh') { delete o.si; return; } s = o.si !== undefined && P.sh(S, o.sk); n = o.sk + '/' + o.si; if (o.si === undefined ? S.items.some(function (i) { return i.id === o.sk; }) : s && int(o.si, 0) && o.si < s.on.length && !s.on[o.si] && !seen[n]) { seen[n] = 1; return; } o.sk = 'wh'; delete o.si;
    });
  }
  C.stk = { on: on, can: can, def: def, mode: mode, booked: booked, slots: slots, held: held, value: value, free: free, any: any, claim: claim, step: step, back: back, set: set, info: info, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 社群（規則 48）：客人離店後的評論和貼文 ----------
 * S.soc＝{ p: [貼文…], r: {哪種店: '最近的星級，新的在後面'}, n: {哪種店: [1～5 星各幾則，永久累計]} }
 * 貼文＝[代號, 客人種類, 滿意度, 第幾天, 第幾秒, 哪種店, [買到的東西…], 發生的事（代號連在一起）, 缺貨的商品, 常客編號, 改善了什麼, 店家回覆（0 沒有、1～7 快速回覆、文字＝自己寫的）]
 * 代號第一個字母是平台：g 星級指南、m 星語映像、t 星語短訊、f 星語食記。同一次來店最多一則評論和一則貼文。
 * 要不要發、發在哪都由客人編號固定算出，不動用營業的亂數；按讚、留言、閱讀數由畫面用公式算，不存檔。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, FOOD = { gourmet: 1, picky: 1, enjoy: 1, sweet: 1, tourist: 1, lord: 1 }, SHOW = { tourist: 1, couple: 1, collect: 1, sweet: 1, friends: 1, shopper: 1 }, WC = 'bhela';
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function on(S) { return !!(F.soc && F.rev && !S.race); }
  function dice(a, b) { return C.reg.dice(a, b); }
  function star(v) { return C.rev.star(v); }
  function before(S, g) { var r = on(S) && g.rg && S.reg && S.reg[g.rg]; return r && r.b || ''; } // 這位常客上次最不滿的事
  function shopOf(S, g, L) { var k = L[0]; return !k ? g.buy ? '' : 'cafe' : g.buy && C.goods[k] ? C.rep.kind(S, k) : 'cafe'; }
  function add(S, g, v, paid, L, was) {
    if (!on(S)) return; var Q = F.soc, u = parseInt(g.id.slice(1), 10), H = S.hist[S.hist.length - 1], n = H ? Math.max(20, H.guests) : 80, t = C.mind.nature(S, g), ev = g.ev || [], c = ev.map(function (e) { return e[0]; }).join(''), m = ev.filter(function (e) { return e[0] === 'k' && has(C.goods, e[2]); })[0], I = paid ? L.filter(function (k, i) { return L.indexOf(k) === i; }).slice(0, 3) : [], z = shopOf(S, g, I) || 'cafe', w, x, pf, D = S.day.s, B;
    if (!/^\d+$/.test(String(u))) return; x = was && paid && v >= 60 && c.indexOf(was) < 0 ? was : ''; B = S.soc = S.soc || { p: [], r: {}, n: {} };
    var put = function (f, w) { B.p.push([f + u, g.k, w, S.day.no, Math.round(S.day.t), z, I, c, m ? m[2] : '', g.rg || '', x, 0]); while (B.p.length > Q.keep) B.p.shift(); D.sc = D.sc || [0, 0, 0, 0]; if (f === 'g') D.sc[3]++; else { D.sc[0]++; if (w >= 75) D.sc[1]++; else if (w < 55) D.sc[2]++; } };
    if (paid && dice(u, 21) < Math.min(Q.rv[1], Q.rv[0] / n)) { w = Math.max(0, Math.min(100, Math.round(v + (t === 'easy' || t === 'loyal' ? 4 : t === 'picky' ? -4 : 0)))); put('g', w); B.r[z] = ((B.r[z] || '') + star(w)).slice(-Q.rate); B.n[z] = B.n[z] || [0, 0, 0, 0, 0]; B.n[z][star(w) - 1]++; }
    if (dice(u, 22) < Math.min(Q.po[1], Q.po[0] / n * (v < 55 || v >= 80 || x ? 1.5 : 0.8))) { w = dice(u, 23); pf = !paid ? 't' : z === 'cafe' && I.some(function (k) { return has(C.dish, k) || has(C.md, k); }) && w < (FOOD[t] ? 0.5 : 0.15) ? 'f' : I.length && v >= 65 && w < (SHOW[t] ? 0.95 : 0.7) ? 'm' : 't'; put(pf, v); }
  }
  /* 各店星級：只看最近的有效評論；太少時先不顯示 */
  function rate(S, z) { var s = S.soc && S.soc.r[z] || '', n = s.length, a = 0, i; for (i = 0; i < n; i++) a += +s[i]; return { n: n, ok: n >= F.soc.min, v: n ? a / n : 0, all: S.soc && S.soc.n[z] || [0, 0, 0, 0, 0] }; }
  function get(S, id) { return S.soc ? S.soc.p.filter(function (p) { return p[0] === id; })[0] : null; }
  /* 之後的客人還有沒有抱怨同一件事：要有足夠的人數，而且都沒有再遇到 */
  function since(S, p, cs) { var L = (S.rev || []).filter(function (r) { return r[3] > p[3] || r[3] === p[3] && r[4] > p[4]; }).slice(-F.soc.fix), bad = L.filter(function (r) { return r[7].some(function (e) { return cs.indexOf(e[0]) >= 0; }); }).length; return L.length < F.soc.fix ? '還要再接待 ' + (F.soc.fix - L.length) + ' 位客人，才看得出有沒有改善' : bad ? '最近 ' + F.soc.fix + ' 位客人裡還有 ' + bad + ' 位遇到同樣的問題' : ''; }
  /* 快速回覆能不能用；回傳不能用的原因，可以＝空字串。4 收銀、5 補貨、6 洗手間：真的解決了才能說 */
  function why(S, p, n) {
    var c = p[7], k = p[8], has1 = function (s) { return s.split('').some(function (x) { return c.indexOf(x) >= 0; }); };
    if (n === 1 || n === 2) return p[2] < 55 ? '這位客人不太滿意，換一句比較合適' : n === 2 && !p[6].length ? '這位客人沒有買東西' : ''; if (n === 3 || n === 7) return '';
    if (n === 4) return !has1('p') ? '這位客人沒有抱怨結帳' : since(S, p, 'p'); if (n === 6) return !has1(WC) ? '這位客人沒有抱怨洗手間' : since(S, p, WC);
    if (n === 5) { if (!k) return '這位客人沒有遇到商品缺貨'; return C.shop.list(S).some(function (it) { return C.shop.sh(S, it.id).on.some(function (o) { return o && o[0] === k; }); }) ? '' : '「' + C.goods[k].name + '」現在架上還沒有貨'; } return '沒有這個回覆';
  }
  function reply(S, id, v) {
    if (!on(S)) return '現在不能使用'; var p = get(S, id), e; if (!p) return '找不到這則貼文，可能已經太舊了'; if (v === 0) { p[11] = 0; return ''; } if (typeof v === 'number') { e = v % 1 === 0 && v > 0 && v < 8 ? why(S, p, v) : '沒有這個回覆'; if (e) return e; p[11] = v; return ''; }
    if (typeof v !== 'string') return '回覆格式不正確'; v = v.replace(/[<>\s]+/g, ' ').trim().slice(0, F.soc.say); if (!v) return '請輸入回覆內容'; p[11] = v; return '';
  }
  function fit(S) { // 讀檔：看不懂的拿掉
    var B = S.soc, T = C.bizType, num = function (v, a, b) { return typeof v === 'number' && v >= a && v <= b; }; if (B === undefined) return; if (!obj(B) || !Array.isArray(B.p) || !obj(B.r) || !obj(B.n)) { delete S.soc; return; }
    B.p = B.p.filter(function (p) { if (!Array.isArray(p) || p.length !== 12 || typeof p[0] !== 'string' || !/^[gmtf]\d+$/.test(p[0]) || !has(C.guest, p[1]) || !num(p[2], 0, 100) || !num(p[3], 0, 1e9) || !num(p[4], 0, 1e6) || !has(T, p[5]) || !Array.isArray(p[6])) return false; p[6] = p[6].filter(function (k) { return has(C.goods, k) || has(C.dish, k) || has(C.md, k); }); [7, 8, 9, 10].forEach(function (i) { if (typeof p[i] !== 'string') p[i] = ''; }); if (p[8] && !has(C.goods, p[8])) p[8] = ''; if (!(num(p[11], 0, 7) && p[11] % 1 === 0 || typeof p[11] === 'string' && p[11].length <= 60)) p[11] = 0; return true; }).slice(-120);
    Object.keys(B.r).forEach(function (z) { if (!has(T, z) || typeof B.r[z] !== 'string' || !/^[1-5]{1,50}$/.test(B.r[z])) delete B.r[z]; }); Object.keys(B.n).forEach(function (z) { var a = B.n[z]; if (!has(T, z) || !Array.isArray(a) || a.length !== 5 || !a.every(function (v) { return num(v, 0, 1e9) && v % 1 === 0; })) delete B.n[z]; });
  }
  C.soc = { on: on, before: before, add: add, rate: rate, get: get, why: why, reply: reply, fit: fit };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 新聞（規則 49）：打烊時依當天的統計寫報導 ----------
 * S.news＝{ p: [[代號, 第幾天, 對象, 數字, 數字2]…], o: {做過的里程碑: 1}, c: {類別: 上次第幾天}, g: 累計接待幾位客人 }
 * 里程碑：open 開幕、guest 接待人數、lv 升級、land 擴店、biz 新的經營類型、rev 營業額、star 星級指南推薦店；一輩子只報一次，永久保留。
 * 一般：hot 熱門商品、dish 餐點受好評、royal 貴賓到店、miss 長期缺貨、line 排隊嚴重、dirt 清潔不佳、fix 完成改善；有間隔天數。只讀統計，不改金幣、客人和亂數。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, BIG = { open: 1, guest: 1, lv: 1, land: 1, biz: 1, rev: 1, star: 1 }, ALL = { open: 1, guest: 1, lv: 1, land: 1, biz: 1, rev: 1, star: 1, hot: 1, dish: 1, royal: 1, miss: 1, line: 1, dirt: 1, fix: 1 }, DIRT = 'mbha';
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function cry(d, cs) { var o = 0; cs.split('').forEach(function (c) { o = Math.max(o, d.rv && d.rv.e[c] || 0); }); return o; } // 同一位客人可能抱怨好幾項，所以取最多人提到的那一項，不相加
  function many(d, cs) { return cry(d, cs) >= Math.max(F.news.bad[0], d.guests * F.news.bad[1]); }
  function few(d, cs) { return d.guests >= F.news.bad[0] && cry(d, cs) < Math.max(F.news.bad[0], d.guests * F.news.bad[1]) / 2; }
  function out(d, k) { var a = C.want.sum([d])[k]; return a ? (a[1] || 0) + (a[2] || 0) : 0; }
  function top(o, f) { return Object.keys(o).filter(function (k) { return f(k, o[k]); }).sort(function (a, b) { return o[b][0] - o[a][0] || (a < b ? -1 : 1); })[0]; }
  function deeds(S, d) { // 已經達成的里程碑 [記號, 代號, 對象, 數字]
    var Q = F.news, N = S.news, L = [], r = C.land.rev(S), fl = C.land.floors(S).length, own = S.land && S.land.own ? S.land.own.length : 0, i; if (S.tot.days >= 1) L.push(['open', 'open', '', d.guests]);
    Q.guest.forEach(function (n) { if (N.g >= n) L.push(['guest' + n, 'guest', '', n]); }); Q.rev.forEach(function (n) { if (r >= n) L.push(['rev' + n, 'rev', '', n]); }); for (i = Q.lv; i <= S.lv; i += Q.lv) L.push(['lv' + i, 'lv', '', i]);
    if (own) L.push(['land', 'land', '', 1]); for (i = 1; i <= fl; i++) L.push(['floor' + i, 'land', '', i + 1]); Object.keys(C.bizType).forEach(function (z) { if (d.bz && d.bz[z] && d.bz[z].i > 0) L.push(['biz-' + z, 'biz', z, Math.round(d.bz[z].i)]); var q = C.cfg.soc && C.soc.rate(S, z); if (q && q.n >= F.soc.rate && q.v >= 4.5) L.push(['star-' + z, 'star', z, Math.round(q.v * 10)]); }); return L;
  }
  function run(S) {
    if (!F.news || S.race) return; var Q = F.news, H = S.hist, d = H[H.length - 1], N = S.news, n0, put, ok, w, k, i, old, used = 0; if (!d || !d.guests && !N) return;
    if (!N) { N = S.news = { p: [], o: {}, c: {}, g: 0 }; n0 = function (L) { return L.reduce(function (a, x) { return a + (x.guests || 0); }, 0); }; N.g = Math.max(n0(H), n0(Object.keys(S.cal || {}).map(function (x) { return S.cal[x]; }))); if (S.tot.days > 1) { deeds(S, d).forEach(function (x) { N.o[x[0]] = 1; }); H.forEach(function (x) { Object.keys(x.bz || {}).forEach(function (z) { N.o['biz-' + z] = 1; }); }); } } else N.g += d.guests; // 已經開很久的店：以前達成的不補報
    put = function (c, a, x, y) { N.p.push([c, d.no, a || '', x || 0, y || 0]); used++; }; ok = function (c) { return used < Q.max && !(N.c[c] && d.no - N.c[c] < Q.gap[c]); };
    w = deeds(S, d); w.forEach(function (x, j) { if (/^(guest|rev|lv)$/.test(x[1]) && w[j + 1] && w[j + 1][1] === x[1]) N.o[x[0]] = 1; }); // 一次跨過好幾個里程碑，只報最高的
    w.forEach(function (x) { if (N.o[x[0]] || used >= Q.max) return; N.o[x[0]] = 1; put(x[1], x[2], x[3], x[1] === 'open' ? 0 : x[1] === 'guest' || x[1] === 'rev' ? S.tot.days : 0); }); // 一天放不下的，隔天再報
    /* 問題和改善 */
    [['line', 'p'], ['dirt', DIRT]].forEach(function (q) { var two = H.slice(-Q.fix); if (ok(q[0]) && many(d, q[1]) && (q[0] === 'line' || two.length === Q.fix && two.every(function (x) { return many(x, q[1]); }))) { put(q[0], '', cry(d, q[1]), d.guests); N.c[q[0]] = d.no; N.c['x-' + q[0]] = d.no; } else if (used < Q.max && N.c['x-' + q[0]] && d.no - N.c['x-' + q[0]] <= Q.late && d.no - N.c['x-' + q[0]] >= Q.fix && two.every(function (x) { return few(x, q[1]); })) { put('fix', q[0], cry(d, q[1]), d.guests); delete N.c['x-' + q[0]]; } });
    if (ok('miss') && H.length >= Q.miss[0]) { old = H.slice(-Q.miss[0]); w = C.want.sum([d]); k = Object.keys(w).filter(function (g) { return C.goods[g] && old.every(function (x) { return out(x, g) >= Q.miss[1]; }); }).sort(function (a, b) { return out(d, b) - out(d, a) || (a < b ? -1 : 1); })[0]; if (k) { put('miss', k, old.reduce(function (a, x) { return a + out(x, k); }, 0), Q.miss[0]); N.c.miss = d.no; } }
    /* 好消息 */
    w = C.want.sum([d]); k = top(w, function (g, a) { return C.goods[g] && a[0] >= Q.hot && !(N.c['h-' + g] && d.no - N.c['h-' + g] < Q.same); }); if (k && ok('hot')) { put('hot', k, w[k][0], 0); N.c.hot = d.no; N.c['h-' + k] = d.no; }
    i = d.rv && d.rv.e.q || 0; if (i >= Q.good && ok('dish')) { w = C.want.sum([d], 1); k = top(w, function (g, a) { return (C.dish[g] || C.md[g]) && a[0] > 0; }); if (k) { put('dish', k, i, w[k][0]); N.c.dish = d.no; } }
    i = (S.rev || []).filter(function (r) { return r[3] === d.no && r[1] === 'royal' && r[8] && r[2] >= 75; }); if (i.length && ok('royal')) { put('royal', i[0][6][0] || '', i.length, 0); N.c.royal = d.no; }
    Object.keys(N.c).forEach(function (x) { if (d.no - N.c[x] > 30) delete N.c[x]; }); i = N.p.filter(function (p) { return !BIG[p[0]]; }).length - Q.keep; if (i > 0) N.p = N.p.filter(function (p) { return BIG[p[0]] || i-- <= 0; });
  }
  function fit(S) { // 讀檔：看不懂的拿掉
    var N = S.news, num = function (v) { return typeof v === 'number' && v >= 0 && v <= 1e12; }, K; if (N === undefined) return; if (!obj(N) || !Array.isArray(N.p) || !obj(N.o) || !obj(N.c) || !num(N.g)) { delete S.news; return; }
    N.p = N.p.filter(function (p) { if (!Array.isArray(p) || p.length !== 5 || typeof p[0] !== 'string' || !has(ALL, p[0]) || !num(p[1]) || typeof p[2] !== 'string' || !num(p[3]) || !num(p[4])) return false; K = p[0]; return K === 'biz' || K === 'star' ? has(C.bizType, p[2]) : K === 'hot' || K === 'miss' ? has(C.goods, p[2]) : K === 'dish' ? has(C.dish, p[2]) || has(C.md, p[2]) : K === 'fix' ? p[2] === 'line' || p[2] === 'dirt' : K === 'royal' ? !p[2] || has(C.goods, p[2]) || has(C.md, p[2]) : true; }).slice(-160);
    Object.keys(N.o).forEach(function (k) { if (N.o[k] !== 1) delete N.o[k]; }); Object.keys(N.c).forEach(function (k) { if (!num(N.c[k])) delete N.c[k]; });
  }
  C.news = { run: run, fit: fit, big: function (c) { return !!BIG[c]; } };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 客人自己收碗盤（規則 50）----------
 * 工作區域 a.sv＝1 自助回收、2 混合、沒有＝員工收。看桌子在哪個區域，沒設定的照舊。
 * 客人 g.st＝'busw' 坐著等回收櫃有空位、'bus' 端著碗盤走過去；g.dw＝手上的 {餐具: 件數}（只有自己用過的，從自己的訂單 o.dw 移過來）、g.bt＝原本的桌子、g.bk＝去哪一座回收櫃、g.bn＝排隊順序、g.bs＝端了幾秒、g.bp＝正在放。
 * 手上端著的會先算進回收櫃的容量，所以走到一定放得下。員工只收桌上的（S.dw.t），不會和客人同時拿到同一份。S.day.s.bu＝[幾位自己收、幾件、等不到改由員工收的幾位]。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, D = C.ware, X = C.sim.kit;
  function mode(S, tb) { var L = (S.areas || []).filter(function (a) { return a.sv && C.area.over(a, tb); }), vp = C.vip.areas(S).filter(function (a) { return C.area.over(a, tb); })[0]; if (vp) L = vp.sv ? [vp] : []; return F.bus && D.on(S) && L.length ? L[0].sv : 0; } // 這張桌子怎麼收：0 員工、1 自助、2 混合
  function mine(S, g) { return C.sim.bills(S, g).filter(function (o) { return o.st === 'served' && o.dw; }); }
  function line(S, id) { return S.guests.filter(function (g) { return g.st === 'bus' && g.bk === id; }).sort(function (a, b) { return a.bn - b.bn; }); }
  function pick(S, h) { // 走過去最近、排隊最短的回收櫃
    var b = null, bd = 1e9; D.fac(S, 'back').forEach(function (it) { var p = R.near(S, h[0], h[1], D.spots(S, it)), d = p ? R.dist(S, p[0], p[1])[h[1] * S.W + h[0]] : -1; if (d < 0) return; d += line(S, it.id).length * F.bus.far; if (d < bd) { bd = d; b = it; } }); return b;
  }
  function stat(S, i, n) { var d = S.day.s.bu = S.day.s.bu || [0, 0, 0]; d[i] += n; }
  function from(S, g, tb) { var c = S.items.filter(function (i) { return i.id === g.seat; })[0], e = R.entry(S); return c && R.near(S, e[0], e[1], R.spots(S, c)) || null; } // 站起來以後的位置
  /* 要離開座位了。回傳 1＝碗盤端在手上、0＝照舊由員工收、-1＝先坐著等 */
  function ask(S, g, tb) {
    var m = tb ? mode(S, tb) : 0, L, n, it, h, late = g.st === 'busw' && g.t >= F.bus.wait, o = {}; if (!m) return 0; L = mine(S, g); n = L.length; if (!n) return 0; h = from(S, g, tb); it = h && pick(S, h); if (!it) return 0;
    if (m === 2 && (line(S, it.id).length >= F.bus.line || D.room(S) < n)) return 0; if (D.room(S) < n) { if (late || !D.sum(S.dw.r)) { stat(S, 2, 1); return 0; } if (g.st !== 'busw') { g.ate = 1; delete g.wd; if (g.busy) g.busy = 0; if (g.o) { g.tab = (g.tab || []).concat([g.o]); g.o = ''; } g.st = 'busw'; g.t = 0; } return -1; }
    L.forEach(function (q) { o[q.dw] = (o[q.dw] || 0) + 1; delete q.dw; }); g.dw = o; g.bt = tb.id; g.bk = it.id; g.bn = ++S.seq; g.bs = 0; g.st = 'bus'; g.t = 0; return 1;
  }
  function wipe(g) { ['dw', 'bt', 'bk', 'bn', 'bs', 'bp'].forEach(function (k) { delete g[k]; }); }
  function back(S, g) { // 沒辦法自己收了：放回原本的桌子給員工；桌子不在了就進回收櫃；餐具循環停用時直接歸位
    if (!g.dw) return; var on = D.on(S), t = S.items.some(function (i) { return i.id === g.bt; }) ? g.bt : ''; Object.keys(g.dw).forEach(function (k) { if (!on) S.dw.c[k] += g.dw[k]; else if (t) { S.dw.t[t] = S.dw.t[t] || {}; S.dw.t[t][k] = (S.dw.t[t][k] || 0) + g.dw[k]; S.dirty[t] = 1; } else D.dirty(S, k, g.dw[k]); }); wipe(g);
  }
  function step(S, g, dt, av) {
    if (g.st === 'busw') return X.rise(S, g); if (!g.dw) { wipe(g); return X.after(S, g); } var it = D.on(S) && S.items.filter(function (i) { return i.id === g.bk; })[0], h = R.here(S, g), p = it && R.near(S, h[0], h[1], D.spots(S, it)), i; g.bs += dt;
    if (!p) { it = D.on(S) && g.bs < F.bus.max && pick(S, h); if (it) { g.bk = it.id; g.bn = ++S.seq; delete g.bp; return; } } if (!p || g.bs >= F.bus.max) { stat(S, 2, 1); back(S, g); return X.after(S, g); }
    if (g.bp) { if (g.t < F.bus.put) return; i = D.sum(g.dw); Object.keys(g.dw).forEach(function (k) { D.dirty(S, k, g.dw[k]); }); stat(S, 0, 1); stat(S, 1, i); wipe(g); X.ev('bus', g); return X.after(S, g); }
    i = line(S, it.id).indexOf(g); p = D.spots(S, it)[0]; if (i > 0) { X.standBy(S, g, p[0], p[1], i - 1, av); X.walk(g, F.guest.speed, dt); return; } if (!X.go(S, g, p[0], p[1])) { g.bs = F.bus.max; return; } if (X.walk(g, F.guest.speed, dt)) { X.face(g, it.x, it.y); g.bp = 1; g.t = 0; }
  }
  C.bus = { mode: mode, ask: ask, step: step, back: back, line: line, pick: pick };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- 現場候位區（規則 51）----------
 * 工作區域 a.w＝1 是等候區；a.wm＝玩家調低的人數上限；a.dn＝{椅子: 1} 區域裡改回用餐的椅子。其他椅子和沙發只用來等，不算用餐座位。
 * 客人 g.qn＝今天第幾號（畫面顯示 A001）、g.wo＝叫號順序、g.wz＝在哪一區（空的＝門口）、g.ws＝等候座位、g.wp＝站的格子、g.wt＝等了多久（坐著算得比較慢）、g.ss＝站了幾秒。
 * 先保留餐桌座位才叫號：叫到以後 g.cd＝最晚幾秒要到、g.cr＝提醒過了、g.cx＝已經重排過一次。
 * S.day.s.wl＝[領號, 叫到入座, 坐著等過, 客滿離開, 等不到離開, 叫號逾時, 總等候秒數, 最久幾秒]。沒有等候區、比賽：完全照舊。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, X = C.sim.kit;
  function zones(S) { return F.line && !S.race ? (S.areas || []).filter(function (a) { return a.w === 1; }) : []; }
  function on(S) { return zones(S).length > 0; }
  function zone(S, it) { return zones(S).filter(function (a) { return C.area.inn(a, it.x, it.y); })[0]; }
  function holds(S, c) { var a = zone(S, c); return !!a && !(a.dn && a.dn[R.base(c)]); } // 這張椅子是不是只用來等
  function reach(S, p) { var e = R.entry(S); return R.dist(S, e[0], e[1])[p[1] * S.W + p[0]] >= 0; }
  function places(S, a) { return R.as(S, 1, function () { return places_(S, a); }); }
  function places_(S, a) { // 這一區的座位和站的位置；站的人不會把路堵住
    return R.memo(S, 'wl' + a.id, function () {
      var seat = R.role(S, 'chair').filter(function (c) { return zone(S, c) === a && holds(S, c) && R.spots(S, c).some(function (p) { return reach(S, p); }); }), no = X.avoid(S), e = R.entry(S), m = R.dist(S, e[0], e[1]), L = [], out = [], bad = {}, all = 0, q, x, y; seat.forEach(function (c) { var p = R.spots(S, c)[0]; bad[p[1] * S.W + p[0]] = 1; });
      for (q = 0; q < m.length; q++) { if (m[q] >= 0) all++; x = q % S.W; y = Math.floor(q / S.W); if (m[q] > 1 && !no[q] && !bad[q] && C.area.inn(a, x, y)) L.push(q); } L.sort(function (p, n) { return m[n] - m[p] || p - n; });
      L.forEach(function (q) { if (out.length >= Math.min(F.line.max, Math.floor(L.length / 2)) || !open(S, e, out.concat([q]), all)) return; out.push(q); }); return { seat: seat, stand: out.map(function (q) { return [q % S.W, Math.floor(q / S.W)]; }) };
    });
  }
  function open(S, e, no, all) { // 這幾格站了人，其他地方還走不走得到
    var see = {}, Q = [e[1] * S.W + e[0]], h = 0, pt = R.port(S); no.forEach(function (q) { see[q] = 1; }); see[Q[0]] = 1; for (; h < Q.length; h++) { var c = Q[h], x = c % S.W, y = (c - x) / S.W; R.V.forEach(function (v) { var n = (y + v[1]) * S.W + x + v[0]; if (R.free(S, x + v[0], y + v[1]) && !see[n]) { see[n] = 1; Q.push(n); } }); if (pt[c] !== undefined && !see[pt[c]]) { see[pt[c]] = 1; Q.push(pt[c]); } } return Q.length + no.length >= all;
  }
  function most(S, a) { var p = places(S, a); return Math.min(F.line.max, p.seat.length + p.stand.length); }
  function cap(S, a) { var m = most(S, a); return a.wm === undefined ? m : Math.min(m, a.wm); }
  function list(S) { return S.guests.filter(function (g) { return g.qn && g.seat === '' && (g.st === 'wait' || g.st === 'hold'); }).sort(function (a, b) { return a.wo - b.wo; }); }
  function called(S) { return S.guests.filter(function (g) { return g.cd !== undefined && g.st === 'seat'; }); }
  function stat(S, i, n) { var d = S.day.s.wl = S.day.s.wl || [0, 0, 0, 0, 0, 0, 0, 0]; d[i] += n; }
  function cosy(S, a) { // 舒適 0～1：這一區的裝飾值；地上有髒汙就打折
    var n = R.memo(S, 'wc' + a.id, function () { var v = 0; S.items.forEach(function (it) { if (C.area.over(a, it)) v += C.fu[it.k].deco || 0; }); return Math.min(1, v / F.line.deco); }), d = S.spots.filter(function (s) { return C.area.inn(a, s.x, s.y); }).length; return Math.max(0, n * (1 - d * F.line.dirt));
  }
  function rate(S, g) { var a = g.sit && g.ws && C.area.get(S, g.wz); return a ? F.line.sit - (F.line.sit - 1 + F.line.cut) * cosy(S, a) : 1; } // 耐心減少的速度
  function place(S, g, no) { // 安排位置：先找坐的、再找站的、再到門口。回傳 false＝都滿了
    var L = list(S).filter(function (x) { return x !== g; }), h = R.here(S, g), b = null, bd = 1e9; zones(S).forEach(function (a) {
      var M = L.filter(function (x) { return x.wz === a.id; }), P = places(S, a); if (M.length >= cap(S, a)) return;
      if (!no) P.seat.forEach(function (c) { if (M.some(function (x) { return x.ws === c.id; })) return; var p = R.near(S, h[0], h[1], R.spots(S, c)), d = p ? R.dist(S, p[0], p[1])[h[1] * S.W + h[0]] : -1; if (d >= 0 && d < bd) { bd = d; b = [a.id, c.id]; } });
      P.stand.forEach(function (p, i) { if (M.some(function (x) { return x.wp && x.wp[0] === p[0] && x.wp[1] === p[1]; })) return; var d = R.dist(S, p[0], p[1])[h[1] * S.W + h[0]]; if (d < 0) return; d += 1000 + i * .01; if (d < bd) { bd = d; b = [a.id, '', p]; } });
    });
    if (!b) { if (L.filter(function (x) { return !x.wz; }).length >= F.traffic.wait) return false; g.wz = ''; g.ws = ''; delete g.wp; return true; } g.wz = b[0]; g.ws = b[1]; if (b[2]) g.wp = b[2].slice(); else delete g.wp; return true;
  }
  function join(S, g) { // 領號碼；店裡最多 F.line.max 位在等
    if (list(S).length >= F.line.max || !place(S, g)) { stat(S, 3, 1); return false; } stat(S, 0, 1); if (C.vip.member(S, g)) { g.qv = 1; g.qn = S.day.s.wv = (S.day.s.wv || 0) + 1; } else g.qn = S.day.s.wq = (S.day.s.wq || 0) + 1; g.wo = ++S.seq; g.wt = 0; g.ss = 0; return true;
  }
  function come(S, g) { // 走進店裡：前面沒有人在等就直接找座位
    if (free1(S) && X.takeSeat(S, g)) return; if (!join(S, g)) return X.leave(S, g, 'leave', C.say.bad[2]); g.st = 'wait'; g.t = 0; X.setPat(g, F.guest.seatPat);
  }
  function free1(S) { return !on(S) || !list(S).length || C.vip.on(S) && !first(S); } // 不會插隊：沒有人在等，或剩下的空位前面的人都不能坐（VIP 區）
  function first(S) { var r, v = C.vip.on(S); return list(S).filter(function (g) { return (g.st === 'wait' || (r === undefined ? r = C.dine.room(S) : r)) && (!v || C.vip.can(S, g)); })[0]; } // 輪到誰；想坐下吃剛買的商品的客人，要等留給他們的座位
  function up(S, g) { var c = g.ws && R.get(S).id[g.ws]; if (g.sit && c) X.stand(S, g, c); g.sit = 0; }
  function call(S, g) { // 先保留餐桌座位，成功了才叫號
    var w = g.t, e, sat = g.sit; if (!X.seatFree(S).length) return false; up(S, g); if (!X.takeSeat(S, g)) { if (sat) g.tx = null; return false; } e = R.near(S, Math.round(g.x), Math.round(g.y), R.spots(S, R.get(S).id[g.seat]));
    if (g.ws && sat && cosy(S, C.area.get(S, g.wz)) >= F.line.nice) C.mind.hit(S, g, 'Y'); g.cd = Math.round((S.now + (e ? R.dist(S, e[0], e[1])[Math.round(g.y) * S.W + Math.round(g.x)] / F.guest.speed : 0) + F.line.call) * 10) / 10; stat(S, 1, 1); stat(S, 6, Math.round(w)); S.day.s.wl[7] = Math.max(S.day.s.wl[7], Math.round(w)); free(g); X.ev('called', g); return true;
  }
  function free(g) { ['wz', 'ws', 'wp', 'ss'].forEach(function (k) { delete g[k]; }); }
  function wipe(g) { free(g); ['qn', 'wo', 'wt', 'cd', 'cr', 'cx', 'sd', 'qv'].forEach(function (k) { delete g[k]; }); }
  function step(S, g, dt, av, qi) { // 等候中。回傳 true＝叫到了，可以去坐
    if (first(S) === g && call(S, g)) return true; var a = g.wz && C.area.get(S, g.wz), P = a && a.w === 1 ? places(S, a) : null, c = g.ws && P && P.seat.filter(function (x) { return x.id === g.ws; })[0], p, h;
    if (g.wz && !(c || P && g.wp && P.stand.some(function (q) { return q[0] === g.wp[0] && q[1] === g.wp[1]; }))) { up(S, g); g.wz = g.ws = ''; delete g.wp; P = null; } // 區域改了、椅子搬走了：重新安排
    if (!g.ws && Math.floor(g.t) !== Math.floor(g.t - dt) && better(S, g)) { h = [g.wz, g.wp]; if (!place(S, g, behind(S, g))) { g.wz = h[0]; g.ws = ''; if (h[1]) g.wp = h[1]; } c = g.ws && R.get(S).id[g.ws]; } // 有人離開空出座位：站著的人補上
    if (g.ws && c) { if (!g.sit) { h = R.here(S, g); p = R.near(S, h[0], h[1], R.spots(S, c)); if (p) { X.go(S, g, p[0], p[1]); if (X.walk(g, F.guest.speed, dt)) { g.x = c.x; g.y = c.y; g.d = c.d; g.p = []; g.sit = 1; g.tx = null; if (!g.sd) { g.sd = 1; stat(S, 2, 1); } } } } }
    else if (g.wp) { X.go(S, g, g.wp[0], g.wp[1]); if (X.walk(g, F.guest.speed, dt)) { g.ss += dt; if (g.ss >= F.line.stand) C.mind.hit(S, g, 'Z'); } } else { h = R.entry(S); X.standBy(S, g, h[0], h[1], qi.w++, av); if (X.walk(g, F.guest.speed, dt)) { g.ss = (g.ss || 0) + dt; if (g.ss >= F.line.stand) C.mind.hit(S, g, 'Z'); } }
    g.wt += dt * rate(S, g); return false;
  }
  function behind(S, g) { var L = list(S), i = L.indexOf(g); return L.some(function (x, j) { return j < i && !x.ws; }); } // 前面還有人站著：空椅子先讓他
  function better(S, g) { // 有沒有更好的位置
    var L = list(S), ahead = behind(S, g); return zones(S).some(function (a) { var M = L.filter(function (x) { return x.wz === a.id; }), P = places(S, a); if (M.length - (g.wz === a.id ? 1 : 0) >= cap(S, a)) return false; return !g.wz && M.length < P.stand.length || !ahead && P.seat.some(function (c) { return !M.some(function (x) { return x.ws === c.id; }); }); });
  }
  function late(S, g) { // 叫到號、正在走過去：太久沒到就提醒一次，再不到就排到最後面；第二次就離開
    if (g.st !== 'seat') return wipe(g); if (S.now < g.cd) return; if (!g.cr) { g.cr = 1; g.cd = Math.round((S.now + F.line.more) * 10) / 10; X.ev('called', g); return; }
    stat(S, 5, 1); var x = g.cx, n = g.qn; g.seat = ''; g.tx = null; g.p = []; delete g.cd; delete g.cr; delete g.va; delete g.vf; delete g.vp; if (x || g.buy || list(S).length >= F.line.max || !place(S, g)) return X.leave(S, g, 'leave', ''); g.cx = 1; g.qn = n; g.wo = ++S.seq; g.ss = 0; g.st = 'wait'; g.t = 0;
  }
  function out(S, g) { if (g.qn === undefined) return; if (g.seat === '') { if (g.st !== 'seat') stat(S, 4, 1); up(S, g); } wipe(g); } // 離開店裡：座位、號碼都放掉
  function edit(S, a, op, v) { // 工作區域的設定
    if (!F.line) return '雲端還沒更新，暫時不能使用'; var it; if (op === 'wait') { if (v === 2) return C.vip.edit(S, a, 'on'); if (v !== 0 && v !== 1) return '不正確的動作'; ['w', 'wm', 'dn', 'vl', 'vf', 'vo'].forEach(function (k) { delete a[k]; }); if (v) a.w = 1; return ''; } if (a.w !== 1) return '這一區不是等候區';
    if (op === 'wcap') { if (typeof v !== 'number' || Math.floor(v) !== v || v < 1 || v > most(S, a)) return '人數超過這一區的空間'; if (v === most(S, a)) delete a.wm; else a.wm = v; return ''; }
    it = S.items.filter(function (i) { return i.id === v; })[0]; if (!it || C.fu[it.k].role !== 'chair' || !chairs(S, a).some(function (i) { return i.id === v; })) return '這張椅子不在這一區'; a.dn = a.dn || {}; if (a.dn[v]) delete a.dn[v]; else a.dn[v] = 1; if (!Object.keys(a.dn).length) delete a.dn; return '';
  }
  function chairs(S, a) { var o = {}; R.role(S, 'chair').forEach(function (c) { if (zone(S, c) === a) o[R.base(c)] = 1; }); return S.items.filter(function (i) { return o[i.id]; }); } // 這一區裡的椅子和沙發（一件算一筆）
  function sig(S) { return JSON.stringify(zones(S).map(function (a) { return [a.id, a.r, a.dn]; })); } // 會影響「哪些椅子能用餐」的設定
  function fit(a) { if (a.w !== 1) { if (a.w !== 2) delete a.w; delete a.wm; delete a.dn; return; } if (a.wm !== undefined && !(typeof a.wm === 'number' && Math.floor(a.wm) === a.wm && a.wm >= 1 && a.wm <= 12)) delete a.wm; if (a.dn !== undefined) { if (!a.dn || typeof a.dn !== 'object' || Array.isArray(a.dn)) delete a.dn; else { Object.keys(a.dn).forEach(function (k) { if (a.dn[k] !== 1) delete a.dn[k]; }); if (!Object.keys(a.dn).length) delete a.dn; } } }
  function more(S) { return on(S) ? Math.min(F.line.max - F.traffic.wait, zones(S).reduce(function (n, a) { return n + Math.min(places(S, a).seat.length, cap(S, a)); }, 0)) : 0; } // 有座位可以等，店裡就能多來幾位
  C.line = { more: more, on: on, zones: zones, holds: holds, places: places, most: most, cap: cap, list: list, called: called, first: first, cosy: cosy, rate: rate, join: join, come: come, step: step, late: late, out: out, edit: edit, chairs: chairs, sig: sig, fit: fit, free: free1, no: function (g) { return (g.qv ? 'V' : 'A') + ('00' + (g.qn === undefined ? g : g.qn)).slice(-3); } };
})(typeof window !== 'undefined' ? window : globalThis);
/* ---------- VIP 區和會員（規則 52）----------
 * 工作區域 a.w＝2 是 VIP 區；a.vl＝最低會員等級 1～5（沒有＝白銀）；a.vf＝服務費 %（沒有＝10）；a.vo＝1 一般客人可以付服務費入場。收碗盤看 a.sv，沒有＝員工收。
 * 會員等級直接用常客名單的累積消費算，不另外存。只限制「坐下、點餐」，走路可以通過。
 * 客人 g.va＝坐在哪個 VIP 區、g.vf＝入座時的服務費（之後改設定不影響）、g.vp＝1 不是會員付費入場、g.qv＝1 領 V 號碼。訂單 o.vf＝服務費，和餐費同一筆交易，只收一次。
 * S.day.s.vi＝[坐進 VIP 區的會員, 付費入場的, 服務費收入]。沒有 VIP 區、比賽：完全照舊。 */
(function (G) {
  'use strict';
  var C = G.CAFE, F = C.cfg, R = C.grid, X = C.sim.kit;
  function areas(S) { return F.vip && !S.race ? (S.areas || []).filter(function (a) { return a.w === 2; }) : []; }
  function on(S) { return areas(S).length > 0; }
  function at(S, c) { return c && !C.line.holds(S, c) && areas(S).filter(function (a) { return C.area.inn(a, c.x, c.y); })[0] || null; } // 這個座位屬於哪個 VIP 區
  function level(v) { var L = F.vip.tier, i; for (i = L.length; i > 0; i--) if (v >= L[i - 1]) return i; return 0; } // 累積消費 → 0 不是會員、1～5
  function tier(S, g) { var r = F.vip && g.rg && S.reg && S.reg[g.rg]; return r ? level(r.v) : 0; }
  function low(a) { return a.vl === undefined ? F.vip.vl : a.vl; }
  function fee(a) { return a.vf === undefined ? F.vip.fee : a.vf; }
  function member(S, g) { var t = tier(S, g); return areas(S).some(function (a) { return t >= low(a); }); }
  function fit(S, g, L) { // 這位客人可以坐哪些空位：會員先坐 VIP 區；一般客人先坐普通座位，都滿了而且覺得值得才付費入場；服務費太高時會員也先坐普通座位
    if (!on(S)) return L; var t = tier(S, g), v = [], n = [], p = []; L.forEach(function (c) { var a = at(S, c); if (!a) n.push(c); else if (t >= low(a)) (fee(a) > F.vip.high && !g.buy ? p : v).push(c); else if (a.vo && !g.buy && C.reg.dice(parseInt(g.id.slice(1), 10), 31) < F.vip.will[fee(a) / 5]) p.push(c); }); return v.length ? v : n.length ? n : p;
  }
  function can(S, g) { return fit(S, g, X.seatFree(S)).length > 0; }
  function stat(S, i, n) { var d = S.day.s.vi = S.day.s.vi || [0, 0, 0]; d[i] += n; }
  function take(S, g, c) { // 選好座位：記下服務費。買完商品坐下吃的已經付過錢，不收
    drop(g); var a = on(S) && at(S, c), m; if (!a) return; m = tier(S, g) >= low(a); g.va = a.id; if (!m) g.vp = 1; if (fee(a) && !g.buy) g.vf = fee(a);
  }
  function drop(g) { delete g.va; delete g.vf; delete g.vp; }
  function sit(S, g) { if (!g.va) return; var a = C.area.get(S, g.va); stat(S, g.vp ? 1 : 0, 1); if (!a) return; if (C.line.cosy(S, a) >= F.vip.nice) X.note(S, g, 'V'); if (g.vf > F.vip.high) C.mind.hit(S, g, 'I'); }
  function serve(S, g, w, sec) { if (!g.va) return; if (sec > F.vip.wait) { if (g.vf) X.note(S, g, 'H', g.at, sec); } else if (w && w.k && w.z1 === g.va) X.note(S, g, 'G'); } // 上菜：專屬服務生送的、付了服務費卻等太久
  function rush(S, g, sec) { return !on(S) || !g ? 0 : sec >= F.vip.fair ? 2 : g.va ? 1 : 0; } // 2 等太久（不分誰）、1 VIP、0 一般
  function paid(S, o, v) { if (!o.vf) return; stat(S, 2, v - Math.round(v / (1 + o.vf / 100))); }
  function edit(S, a, op, v) {
    if (!F.vip) return '雲端還沒更新，暫時不能使用'; if (op === 'on') { a.w = 2; ['wm', 'dn'].forEach(function (k) { delete a[k]; }); return ''; } if (a.w !== 2) return '這一區不是 VIP 區'; var int = typeof v === 'number' && Math.floor(v) === v;
    if (op === 'vlv') { if (!int || v < 1 || v > F.vip.tier.length) return '不正確的動作'; if (v === F.vip.vl) delete a.vl; else a.vl = v; return ''; }
    if (op === 'vfee') { if (!int || v < 0 || v > F.vip.max || v % 5) return '不正確的動作'; if (v === F.vip.fee) delete a.vf; else a.vf = v; return ''; }
    if (v !== 0 && v !== 1) return '不正確的動作'; if (v) a.vo = 1; else delete a.vo; return '';
  }
  function trim(a) { var ok = function (k, lo, hi) { var v = a[k]; if (v !== undefined && !(a.w === 2 && typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi) || k === 'vf' && v % 5) delete a[k]; }; ok('vl', 1, 5); ok('vf', 0, 20); ok('vo', 1, 1); }
  C.vip = { on: on, areas: areas, at: at, level: level, tier: tier, low: low, fee: fee, member: member, fit: fit, can: can, take: take, sit: sit, serve: serve, rush: rush, paid: paid, edit: edit, trim: trim, name: function (t) { return t ? F.vip.name[t - 1] : ''; } };
})(typeof window !== 'undefined' ? window : globalThis);
/* 離線收益：受座位客流、員工、設備、食材四種產能限制，淨收益再乘 off.rate。
 * 現在用裝置時間，只是本機測試；第三階段一律改用伺服器時間，網頁送來的秒數不算數。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, O = F.off, E = C.econ, T = C.staff, M = C.sim;
  function sum(S, ks, per) { return T.list(S).filter(function (w) { return ks.indexOf(w.k) >= 0 && T.on(w); }).reduce(function (s, w) { return s + per * T.workFx(S, w) * O.tired; }, 0); }
  function plan(S, sec) { // 只計算，不改資料；why＝卡在哪裡
    var r = { sec: 0, n: 0, inc: 0, cost: 0, wage: 0, net: 0, coin: 0, why: '', use: {}, dish: {} }; sec = Math.min(O.max, Math.floor(sec)); if (!(sec >= O.min)) { r.why = 'short'; return r; } if (shops(S)) return sell(Object.assign({}, S, { shop: JSON.parse(JSON.stringify(C.shop.get(S))) }), sec);
    var chef = T.has(S, 'chef'), bari = T.has(S, 'barista'); if (!chef && !bari || !T.has(S, 'waiter')) { r.why = 'staff'; return r; } if (!C.grid.check(S).ok) { r.why = 'path'; return r; }
    var m = sec / 60, cap = [['guest', M.perMin(S) * m], ['serve', sum(S, ['waiter'], O.serve) * m], ['pay', (sum(S, ['cashier'], O.pay) || O.self) * m]], N = 1e9, k = T.has(S, 'cleaner') ? 1 : O.dirty; cap.forEach(function (c) { if (c[1] * k < N) { N = c[1] * k; r.why = c[0]; } }); N = Math.floor(N);
    var left = {}, bag = {}, L = M.menu(S).filter(function (d) { return C.dish[d].eq === 'bar' ? bari : chef; }), hand = { bar: sum(S, ['barista'], O.cook) * m, fire: sum(S, ['chef'], O.cook) * m }; Object.keys(S.bag.ing).forEach(function (i) { bag[i] = S.bag.ing[i][0]; }); ['oven', 'bar', 'stove'].forEach(function (e) { left[e] = C.grid.role(S, e).reduce(function (s, it) { return s + sec * O.tired / E.gearFx(S, it.id); }, 0); });
    var stop = {}; while (L.length && r.n < N) L = L.filter(function (d) { // 每道料理輪流各做一份，做不出來的就退出
      if (r.n >= N) return true; var q = C.dish[d], h = q.eq === 'bar' ? 'bar' : 'fire'; if (Object.keys(q.use).some(function (i) { return (bag[i] || 0) < q.use[i]; })) { stop.ing = 1; return false; } if (left[q.eq] < q.sec || hand[h] < 1) { stop.cook = 1; return false; }
      left[q.eq] -= q.sec; hand[h]--; Object.keys(q.use).forEach(function (i) { bag[i] -= q.use[i]; r.use[i] = (r.use[i] || 0) + q.use[i]; }); r.dish[d] = (r.dish[d] || 0) + 1; r.n++; r.inc += q.price; return true; });
    if (r.n < N) r.why = stop.ing ? 'ing' : 'cook'; r.sec = N ? Math.round(sec * r.n / N) : 0; r.cost = r.n ? cost(S, r.use) : 0; r.wage = T.list(S).filter(T.on).reduce(function (s, w) { return s + Math.round(w.wage * r.sec / F.daySec); }, 0); r.net = Math.floor((r.inc - r.cost - r.wage) * O.rate); if (r.net <= 0) { if (r.n) r.why = 'loss'; r.net = 0; r.n = 0; } r.coin = r.n ? r.cost + r.net : 0; return r;
  }
  /* 不做餐飲的店（規則 32）：補貨的人、來客、收銀速度限制件數；真的從倉庫和貨架拿走商品（先拿倉庫）。S 會被改動，所以 plan 傳進來的是複本 */
  function buyers(S, k) { // [買得起的客人比例, 覺得值得的比例]，和線上的判斷相同
    var p = C.shop.price(S, k), x = p / C.goods[k].price, a = 0, b = 0, M = F.shop.money; Object.keys(C.guest).forEach(function (g) { var q = C.guest[g]; if (S.lv < q.lv) return; b += q.w; if (p <= M[g] * 1.05 * (1 + S.lv * 0.01)) a += q.w; }); return [b ? a / b : 0, x <= 1 ? 1 : Math.max(0, 1 - (x - 1) / F.shop.will)];
  }
  function sell(S, sec) {
    var V = F.rep.off, P = C.shop, r = { sec: 0, n: 0, inc: 0, cost: 0, wage: 0, net: 0, coin: 0, why: '', use: {}, dish: {}, goods: {}, rate: V.rate }, m = sec / 60, h = T.list(S).filter(function (w) { return (w.k === 'stocker' || w.k === 'manager') && T.on(w) && !w.off.fill; }).length; if (!h) { r.why = 'clerk'; return r; } if (!C.grid.check(S).ok) { r.why = 'path'; return r; }
    var at = {}, acc = {}, L = [], N = 1e9, tries = 0; P.list(S).forEach(function (it) { if (!P.reach(S, it) || C.rset.shut(S, it.id) || C.rset.use(S, it.id) === 2) return; var s = P.sh(S, it.id), c = P.cap(S, it.id), i; for (i = 0; i < c; i++) [s.set[i], s.on[i] && s.on[i][0]].forEach(function (k, j) { if (!k || !C.sw.sold(S, it, k)) return; if (!at[k]) { at[k] = []; acc[k] = [0, 0].concat(buyers(S, k)); L.push(k); } if (j) at[k].push([s, i]); }); });
    if (C.rset.any(S)) P.list(S).forEach(function (it) { if (C.rset.shut(S, it.id) && P.reach(S, it)) P.sh(S, it.id).on.forEach(function (o, i) { if (o && at[o[0]]) at[o[0]].push([P.sh(S, it.id), i]); }); }); // 備貨櫃：架上賣完才拿
    [['guest', P.flow(S) * m * V.bag], ['pay', ((sum(S, ['cashier'], O.pay) || O.self) + C.conv.rate(S)) * m * V.bag], ['fill', (h > 1 ? V.two : V.one) * m]].forEach(function (c) { if (c[1] < N) { N = c[1]; r.why = c[0]; } }); N = Math.floor(N); L = L.filter(function (k) { return acc[k][2] > 0 && acc[k][3] > 0; });
    while (L.length && tries < N) L = L.filter(function (k) { // 每種商品輪流；賣光的就退出。買不起的人會去買別的，覺得太貴的人就算白跑一趟
      if (tries >= N) return true; if (!P.have(S, k) && !at[k].length) return false; var a = acc[k]; a[0] += a[2]; if (a[0] < 0.999999) return true; a[0]--; tries++; a[1] += a[3]; if (a[1] < 0.999999) return true; a[1]--; var c = P.out(S, k), q; if (c < 0) { q = at[k].shift(); c = q[0].on[q[1]][1]; q[0].on[q[1]] = 0; } r.cost += c; r.inc += P.price(S, k); r.n++; r.goods[k] = (r.goods[k] || 0) + 1; return true; });
    if (tries < N || !N) r.why = 'stock'; r.sec = N ? Math.round(sec * tries / N) : 0; r.wage = wages(S, r.sec); r.net = Math.floor((r.inc - r.cost - r.wage) * V.rate); if (r.net <= 0) { if (r.n) r.why = 'loss'; r.net = 0; r.n = 0; } r.coin = r.n ? r.cost + r.net : 0; return r;
  }
  function wages(S, sec) { return T.list(S).filter(T.on).reduce(function (s, w) { return s + Math.round(w.wage * sec / F.daySec); }, 0); }
  function shops(S) { return !!F.rep && !C.biz.food(S); }
  function cost(S, use) { return Object.keys(use).reduce(function (s, k) { var b = S.bag.ing[k]; return s + (b[0] === use[k] ? b[1] : Math.round(b[1] * use[k] / b[0])); }, 0); }
  function apply(S, sec) { // 入帳＝用掉的食材成本＋淨收益，所以總資產剛好增加淨收益
    var r = plan(S, sec), c, s; if (!r.n) return r; if (shops(S)) return goods(S, sec, r); c = E.takeIng(S, r.use); if (c !== r.cost || !E.post(S, E.tx(S, 'off'), 'off', r.coin, String(r.n))) throw new Error('離線收益計算錯誤'); C.land.earn(S, r.coin); s = E.stat(); s.inc = r.coin; s.ing = c; s.sold = r.n; s.off = r.net; E.toCal(S, s); S.tot.off = (S.tot.off || 0) + r.net; return r;
  }
  function goods(S, sec, r) { // 拿走的商品和計畫的完全一樣才入帳
    var q = sell(S, Math.min(O.max, Math.floor(sec))), s; if (q.n !== r.n || q.coin !== r.coin || !E.post(S, E.tx(S, 'off'), 'off', r.coin, String(r.n))) throw new Error('離線收益計算錯誤'); C.land.earn(S, r.coin); s = E.stat(); s.inc = r.coin; s.ing = r.cost; s.sold = Math.ceil(r.n / F.rep.off.bag); s.shop = r.coin; s.pcs = r.n; s.off = r.net; E.toCal(S, s); S.tot.off = (S.tot.off || 0) + r.net; return r;
  }
  C.offline = { plan: plan, apply: apply, WHY: { staff: '要有廚師或咖啡師，再加上服務生，才有離線收益', path: '店裡的路被擋住，客人進不來', short: '', guest: '受座位和客流限制', serve: '受服務生人手限制', pay: '受收銀速度限制', ing: '食材用完了', cook: '受廚房設備和人手限制', loss: '扣掉成本和薪水後沒有賺錢，所以沒有營業', clerk: '要有補貨員或店長，才有離線收益', fill: '受補貨人手限制', stock: '商品賣完了' } };
})(typeof window !== 'undefined' ? window : globalThis);
/* 存檔：新店、版本遷移、檢查。第一、二階段只存在這台裝置，而且只有測試咖啡幣。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg;
  function fresh(seed, name) {
    var s = F.start, S = { ver: F.ver, name: name || '星語咖啡館', lv: s.lv, exp: 0, coin: s.coin, rate: s.rate, W: s.W, H: s.H, door: 5, lay: 1, seq: 0, rng: seed >>> 0, now: 0, next: 0, hold: false,
      items: [], skin: { floor: 'fl-oak', wall: 'wl-plum' }, own: ['fl-oak', 'wl-plum'], bag: { max: s.slots, ing: {}, fu: {} }, mast: {}, menu: Object.keys(C.dish).filter(function (k) { return C.dish[k].lv <= 1; }),
      day: { no: 0, st: 'closed', t: 0, s: C.econ.stat() }, hist: [], led: [], tot: { sold: 0, clean: 0, place: 0, fine: 0, days: 0, hire: 0, help: 0 }, quest: {}, guests: [], orders: {}, jobs: [], payq: [], regOf: {}, eq: {}, dirty: {}, spots: [],
      cal: {}, auto: { on: 0, keep: F.auto.keep }, hire: [], aid: -1,
      workers: [{ id: 'me', x: 3, y: 2, d: 1, p: [], st: 'idle', t: 0, job: '', carry: '' }] };
    C.firstLayout.forEach(function (a) { S.items.push({ id: 'f' + (++S.seq), k: a[0], x: a[1], y: a[2], d: a[3] }); }); Object.keys(C.firstStock).forEach(function (k) { S.bag.ing[k] = [C.firstStock[k], C.firstStock[k] * C.ing[k].price]; }); C.staff.market(S); return C.econ.wcGift(S);
  }
  var MIGRATE = { // MIGRATE[1] ＝ 把版本 1 改成版本 2 的函式
    1: function (S) { S.cal = {}; S.auto = { on: 0, keep: F.auto.keep }; S.hire = []; S.aid = -1; if (Array.isArray(S.workers) && S.rng >= 0) C.staff.market(S); } // 第二階段：員工、日曆統計、自動進貨
  };
  function num(v, a, b) { return typeof v === 'number' && isFinite(v) && v >= a && v <= b; }
  function load(text) { // 看不懂就丟出錯誤，由畫面決定怎麼處理；不會默默清空
    var S = JSON.parse(text); if (!S || !num(S.ver, 1, 1e6)) throw new Error('存檔格式不正確'); if (S.ver > F.ver) throw new Error('存檔來自較新的版本，請重新整理網頁');
    while (S.ver < F.ver) { if (!MIGRATE[S.ver]) throw new Error('沒有版本 ' + S.ver + ' 的升級方式'); MIGRATE[S.ver](S); S.ver++; }
    if (!num(S.lv, 1, F.maxLv) || !num(S.coin, 0, 1e12) || S.coin !== Math.floor(S.coin) || !num(S.W, 1, F.maxLand) || !num(S.H, 1, F.maxLand) || !Array.isArray(S.items) || !S.bag || !S.day || !Array.isArray(S.workers) || !S.workers.length || !Array.isArray(S.hire) || !S.cal || !S.auto) throw new Error('存檔內容不完整');
    if (S.items.some(function (i) { return !C.fu[i.k]; }) || Object.keys(S.bag.ing).some(function (k) { return !C.ing[k]; }) || S.workers.some(function (w) { return w.k && !C.job[w.k] ; }) || S.workers.concat(S.hire).some(function (w) { return !w || w.lk !== undefined && !(w.lk === 1 || w.lk > 1 && w.lk <= C.looks[w.k] && w.lk % 1 === 0); })) throw new Error('存檔裡有不認識的物品'); if (!C.shop.valid(S)) throw new Error('存檔裡的貨架資料不正確'); if (!C.land.valid(S)) throw new Error('存檔裡的土地資料不正確'); C.shop.fit(S); C.shop.tidy(S); C.econ.zoneFit(S); C.area.fit(S); C.stand.fit(S); C.rev.fit(S); C.reg.fit(S); C.soc.fit(S); C.news.fit(S); C.hy.fit(S); C.pass.fit(S); C.ware.fit(S); C.sw.fit(S); C.pur.fit(S); C.biz.fit(S); C.dine.fit(S); C.bday.fit(S); C.rset.fit(S); C.stk.fit(S); C.staff.join(S); return C.econ.wcGift(S);
  }
  C.save = { fresh: fresh, load: load, dump: function (S) { return JSON.stringify(S); }, MIGRATE: MIGRATE };
})(typeof window !== 'undefined' ? window : globalThis);
/* 玩家的動作。網頁和雲端都只能透過 C.act 改變咖啡館：網頁記下「第幾步做了什麼」，雲端用 C.replay 從上次的存檔重算一遍，
 * 所以網頁送來的金額、庫存一律不採用。新增會改變存檔的按鈕時，一定要在這裡加一個動作。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, E = C.econ, M = C.sim, W = C.staff, R = C.grid;
  function own(o, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); }
  function int(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
  function spot(S, x, y, d) { return int(x) && int(y) && int(d) && x >= 0 && y >= 0 && x < S.W && y < S.H && d >= 0 && d < 4; }
  function goods(c) { return c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).every(function (k) { return own(C.ing, k) && int(c[k]) && c[k] > 0 && c[k] <= 1e4; }); }
  function wares(c) { return c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).every(function (k) { return own(C.goods, k) && int(c[k]) && c[k] > 0 && c[k] <= 1e3; }); }
  function calm(S, f) { return S.guests.length ? '客人離開後才能改配置' : f(); }
  function room(S, it) { return it.d < (C.fu[it.k].dirs || 1) && !R.canPlace(S, it, it.id) ? R.blocks(S, it) : ''; } // 放得下，但是會把別的設備、桌椅或貨架堵死
  var JOB = { cook: 1, serve: 1, clean: 1, pay: 1, sweep: 1, fill: 1, slice: 1 }, BAD = '不正確的動作';
  var ACT = {
    job: function (S, k, ref) { return own(JOB, k) && typeof ref === 'string' ? M.addJob(S, k, ref, 'me') : BAD; },
    go: function (S, x, y) { var w = S.workers[0]; if (!spot(S, x, y, 0)) return BAD; if (w.job || !R.free(S, x, y)) return ''; w.st = 'idle'; M.go(S, w, x, y); return ''; },
    open: function (S) { return S.day.st === 'closed' && R.check(S).ok && E.wcNeed(S) || M.open(S); }, close: function (S) { M.close(S); return ''; }, clear: function (S) { M.clear(S); return ''; },
    hold: function (S, on) { S.hold = on === 1; if (!S.hold) M.settle(S); return ''; }, // 建造模式開關
    buy: function (S, cart) { return goods(cart) ? E.buyIng(S, cart) : BAD; },
    sellbag: function (S, k) { return own(C.fu, k) ? E.sell(S, k) : BAD; },
    menu: function (S, k) { var i = S.menu.indexOf(k); if (!own(C.dish, k) && !C.slice(k)) return BAD; if (i < 0) { if (S.lv < C.md[k].lv) return C.md[k].lv + ' 級解鎖'; S.menu.push(k); if (C.slice(k)) C.shop.make(S); } else if (S.menu.length < 2) return '菜單至少要有一道料理'; else if (!C.sw.rest(S, k)) return '菜單至少要留一道可以製作的料理'; else S.menu.splice(i, 1); return ''; },
    tg: function (S, id, k, a, b) { return typeof id === 'string' && own(C.goods, k) && int(a) && int(b) ? C.shop.setTg(S, id, k, a, b) : BAD; }, teq: function (S, k, eq) { return own(C.goods, k) && typeof eq === 'string' ? C.shop.setBy(S, k, eq) : BAD; }, // 目標庫存、指定設備（規則 28）
    pur: function (S, t, k, a, b) { return typeof t === 'string' && int(a) && (b === undefined || int(b)) ? C.pur.set(S, t, k, a, b) : BAD; }, // 自動進貨的門檻、預算、保留（規則 29）
    recv: function (S, id) { return typeof id === 'string' ? C.shop.setDock(S, id) : BAD; }, // 哪一座當配送接收區（規則 30）；''＝不使用
    rack: function (S, id, k, v) { return typeof id === 'string' ? C.rset.set(S, id, k, v) : BAD; }, // 每座櫃子的設定（規則 34）
    box: function (S, n) { return int(n) ? C.cake.buy(S, n) : BAD; }, // 買包裝盒（規則 36）
    bday: function (S, op, id) { return typeof op === 'string' && (id === undefined || typeof id === 'string') ? C.bday.act(S, op, id) : BAD; }, // 生日蛋糕預約（規則 38）：yes 接單、no 婉拒、off 取消、kit 買生日用品
    sv: function (S, k, v) { return typeof k === 'string' && int(v) ? C.stk.set(S, k, v) : BAD; }, // 供餐模式（規則 39）：0 成品優先、1 現點現做、2 只賣現有成品
    dine: function (S, v) { return C.dine.set(S, v); }, // 想內用的客人比例（規則 33）
    biz: function (S, op, v, on) { return typeof v === 'string' ? C.biz.set(S, op, v, on) : BAD; }, // 營業項目（規則 31）：type 開關一種、hot 主打
    sw: function (S, t, k, v) { return typeof t === 'string' && typeof k === 'string' && (v === 0 || v === 1) ? C.sw.set(S, t, k, v) : BAD; }, // 商品經營設定（規則 27）：v＝1 開、0 關
    claim: function (S, id) { return typeof id === 'string' ? E.claim(S, id) : BAD; }, expand: function () { return '網頁有新版本，請重新整理'; }, land: function (S, id, v) { return C.land.parse(id) && int(v) ? C.land.buy(S, id, v) : BAD; }, // expand 是舊版網頁的擴建按鈕
    floor: function (S, f, v) { return int(f) && int(v) ? C.land.raise(S, f, v) : BAD; }, // 蓋樓上或加大
    bagup: function (S, n) { return int(n) ? E.bagUp(S, n) : BAD; }, aid: function (S) { return E.aid(S); }, evget: function (S, id, i) { return typeof id === 'string' && int(i) ? C.event.claim(S, id, i) : BAD; },
    rename: function (S, t) { if (typeof t !== 'string') return BAD; t = t.replace(/[<>\s]+/g, ' ').trim().slice(0, F.nameMax); if (!t) return '請輸入店名'; S.name = t; return ''; },
    hire: function (S, k, n) { return own(C.job, k) && typeof n === 'string' ? W.hire(S, k, n) : BAD; }, ads: function (S) { return W.refresh(S); }, fire: function (S, id) { return W.get(S, id) ? W.fire(S, id) : '找不到這位員工'; },
    duty: function (S, id, on) { return W.get(S, id) ? W.duty(S, id, on === 1 ? 1 : 0) : '找不到這位員工'; }, task: function (S, id, t) { return W.get(S, id) && own(C.task, t) ? W.task(S, id, t) : BAD; },
    bonus: function (S, id) { return W.get(S, id) ? W.bonus(S, id) : '找不到這位員工'; }, owe: function (S, id) { return W.get(S, id) ? W.settle(S, id) : '找不到這位員工'; },
    auto: function (S, on) { S.auto.on = on === 1 ? 1 : 0; return ''; }, keep: function (S, n) { if (!int(n)) return BAD; S.auto.keep = Math.max(F.auto.min, Math.min(F.auto.max, n)); return ''; },
    place: function (S, k, x, y, d) { return own(C.fu, k) && spot(S, x, y, d) ? calm(S, function () { return room(S, { id: '', k: k, x: x, y: y, d: d }) || E.place(S, k, x, y, d, true); }) : BAD; },
    move: function (S, id, x, y, d) { return typeof id === 'string' && spot(S, x, y, d) ? calm(S, function () { var it = E.item(S, id); return it && room(S, { id: id, k: it.k, x: x, y: y, d: d }) || E.move(S, id, x, y, d); }) : BAD; },
    cojoin: function (S, n, u) { return C.coop.join(S, n, u); }, coleave: function (S, n) { return C.coop.leave(S, n); }, cojob: function (S, n, k, ref) { return own(JOB, k) && typeof ref === 'string' ? C.coop.job(S, n, k, ref) : BAD; }, cogo: function (S, n, x, y) { return spot(S, x, y, 0) ? C.coop.go(S, n, x, y) : BAD; }, cobuy: function (S, n, cart) { return goods(cart) ? C.coop.buy(S, n, cart) : BAD; }, // 合作經營：n＝第幾位（1～3）
    store: function (S, id) { return typeof id === 'string' ? calm(S, function () { return E.store(S, id); }) : BAD; },
    sell: function (S, id) { return typeof id === 'string' ? calm(S, function () { var it = E.item(S, id); return it && E.wcKeep(S, it.k) || E.store(S, id) || E.sell(S, it.k); }) : BAD; },
    /* 貨架和倉庫。i＝第幾格，-1＝整個貨架；金額、成本、數量都在 shop.js 重新計算 */
    stock: function (S, cart) { return wares(cart) ? C.shop.stock(S, cart) : BAD; }, costock: function (S, n, cart) { return wares(cart) ? C.coop.goods(S, n, cart) : BAD; }, whup: function (S, n) { return int(n) ? C.shop.whUp(S, n) : BAD; },
    shset: function (S, id, i, k) { return typeof id === 'string' && int(i) && (k === '' || own(C.goods, k)) ? C.shop.set(S, id, i, k) : BAD; }, shfill: function (S, id, i, n) { return typeof id === 'string' && int(i) && int(n) && n >= 0 ? C.shop.fill(S, id, i, n) : BAD; }, shoff: function (S, id, i) { return typeof id === 'string' && int(i) ? C.shop.off(S, id, i) : BAD; },
    shprice: function (S, k, v) { return own(C.goods, k) && int(v) ? C.shop.setPrice(S, k, v) : BAD; }, shup: function (S, id, lv) { return typeof id === 'string' && int(lv) ? C.shop.up(S, id, lv) : BAD; },
    order: function (S, sup, cart) { return typeof sup === 'string' && wares(cart) ? C.shop.order(S, sup, cart) : BAD; }, gearup: function (S, id, lv) { return typeof id === 'string' && int(lv) ? E.gearUp(S, id, lv) : BAD; },
    autog: function (S, on) { S.auto.goods = on === 1 ? 1 : 0; return ''; }, gkeep: function (S, n) { if (!int(n)) return BAD; S.auto.gk = Math.max(2, Math.min(F.auto.gmax, n)); return ''; },
    bake: function (S, eq, k, n) { return typeof eq === 'string' && own(C.goods, k) && int(n) ? C.shop.bake(S, eq, k, n) : BAD; }, bakeget: function (S, id, to) { return typeof id === 'string' ? C.shop.bakeGet(S, id, to === 1) : BAD; },
    zone: function (S, k, x, y, w, h) { return E.zone(S, k, x, y, w, h); }, zshut: function (S, v) { return E.backSet(S, v); }, zonedel: function (S, i) { return int(i) && i >= 0 ? E.zoneDel(S, i) : BAD; }, // 客人在也可以改
    area: function (S, op, a, b, c) { return C.area.edit(S, op, a, b, c); }, crew: function (S, id, k, v) { return C.area.crew(S, id, k, v); }, // 工作區域、員工的工作範圍（規則 16）
    rev: function (S, id, on) { return typeof id === 'string' ? C.rev.handle(S, id, on) : BAD; }, // 意見簿：標記已處理，只是整理用
    soc: function (S, id, v) { return typeof id === 'string' ? C.soc.reply(S, id, v) : BAD; }, // 社群（規則 48）：回覆貼文和評論
    hy: function (S, op, id, who) { return C.hy.act(S, op, id, who); }, // 洗手間清潔（規則 20）：do 打掃、all 全部清潔、off／on 暫停使用和恢復
    pass: function (S, id, on) { return typeof id === 'string' ? C.pass.first(S, id, on) : BAD; }, // 出餐櫃（規則 22）：優先送餐
    plate: function (S, op, id, v) { return typeof id === 'string' ? C.pass.edit(S, op, id, v) : BAD; }, // 出餐櫃的設定、指定服務生（規則 25）
    ware: function (S, k, n) { return C.ware.buy(S, k, n); }, // 買餐具（規則 26）
    layout: function (S, L, Z) { return calm(S, function () { var e = E.layout(S, L, Z); if (!e) M.settle(S); return e; }); }, // 一鍵佈置和它的復原
    skin: function (S, k) { return own(C.skin, k) ? calm(S, function () { return E.skin(S, k); }) : BAD; }
  };
  /* L＝[動作, 參數…]；回傳錯誤訊息，成功＝空字串 */
  C.act = function (S, L) { if (!Array.isArray(L) || !own(ACT, L[0])) return BAD; return ACT[L[0]].apply(null, [S].concat(L.slice(1, 6))) || ''; };
  /* 前進 n 步，途中照順序執行 a＝[[第幾步之後, 動作, 參數…]…]。格式不對就丟出錯誤 */
  C.replay = function (S, n, a) {
    var i = 0, k = 0, last = 0; if (!int(n) || n < 0 || !Array.isArray(a)) throw new Error('進度格式不正確');
    a.forEach(function (x) { if (!Array.isArray(x) || !int(x[0]) || x[0] < last || x[0] > n || !own(ACT, x[1])) throw new Error('進度格式不正確'); last = x[0]; });
    for (; k < a.length; k++) { while (i < a[k][0]) { M.step(S); if (!(++i % 500)) C.events(); } C.act(S, a[k].slice(1)); } while (i < n) { M.step(S); if (!(++i % 500)) C.events(); } C.events(); return S;
  };
  C.hash = function (S) { var t = JSON.stringify(S), h = 0x811c9dc5, i; for (i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36) + '.' + t.length; }; // 只用來比對兩邊算的一不一樣，不是防偽
})(typeof window !== 'undefined' ? window : globalThis);
/* 商業街的規則：參觀用的店、幫忙、購買料理、贈送。會改到自己存檔的部分都由雲端呼叫；網頁只用 visit 這份副本來走動和幫忙。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.street, E = C.econ;
  /* 參觀用的副本：配置、菜單、員工照原店，但沒有咖啡幣、庫存、帳目。送餐和清潔留給訪客做 */
  function visit(S, seed) {
    var V = C.save.fresh(seed, S.name), i = 0, k, c = [], x, y; ['lv', 'rate', 'W', 'H', 'door'].forEach(function (q) { V[q] = S[q]; }); V.items = JSON.parse(JSON.stringify(S.items)); V.skin = { floor: S.skin.floor, wall: S.skin.wall }; if (S.zones) V.zones = JSON.parse(JSON.stringify(S.zones)); if (S.zb === 1) V.zb = 1; if (S.shop) V.shop = C.shop.view(S); if (S.land) V.land = Object.assign(JSON.parse(JSON.stringify(S.land)), { work: null }); V.lay = 1e6 + seed % 1e6; V.seq = 5e6; delete V.dw; delete V.sw; delete V.gd; V.coin = 0; V.hire = []; V.help = 0;
    V.menu = C.sim.menu(S).slice(); V.bag.ing = {}; V.menu.forEach(function (d) { for (k in C.dish[d].use) V.bag.ing[k] = [9999, 9999]; }); Object.keys(C.dish).forEach(function (d) { if (S.mast[d]) V.mast[d] = S.mast[d]; });
    C.staff.list(S).filter(C.staff.on).forEach(function (w) { var o = JSON.parse(JSON.stringify(w)); o.id = 'v' + (++i); o.off = { serve: 1, clean: 1, sweep: 1 }; o.en = 100; o.rest = 0; o.sec = 0; o.job = ''; o.carry = ''; delete o.tray; delete o.dw; delete o.dc; o.st = 'idle'; o.p = []; o.tx = null; delete o.box; delete o.put; V.workers.push(o); });
    C.sim.settle(V); for (y = 1; y < V.H; y++) for (x = 1; x < V.W; x++) if (C.grid.free(V, x, y)) c.push([x, y]); for (i = 0; i < 2 && c.length; i++) { k = c[(seed >>> i * 7) % c.length]; if (!V.spots.some(function (s) { return s.x === k[0] && s.y === k[1]; })) V.spots.push({ id: 's' + (++V.seq), x: k[0], y: k[1] }); }
    if (C.grid.check(V).ok && V.menu.length) { V.day.st = 'open'; V.day.no = 1; V.next = .5; } var e = C.grid.entry(V), m = V.workers[0]; m.x = e[0]; m.y = e[1]; m.d = 0; return V;
  }
  function may(a) { return Array.isArray(a) && (a[0] === 'job' || a[0] === 'go'); } // 參觀時能做的動作
  function price(d) { return C.dish[d].price; }
  function cut(d) { return Math.floor(C.dish[d].price * Q.cut); } // 店主分到多少
  function dine(S, d, id) { if (!E.post(S, id, 'dine', -price(d), d)) return '咖啡幣不夠'; S.day.s.other += price(d); S.tot.dine = (S.tot.dine || 0) + 1; E.addExp(S, E.gain(S, d)); return ''; }
  function earn(S, n, id, type) { if (!E.post(S, id, type, n, '')) return false; S.day.s.other -= n; return true; }
  function send(S, k, n) { var u = {}, c; u[k] = n; c = E.takeIng(S, u); if (c >= 0) S.day.s.other += c; return c; } // 送出食材，回傳成本；不夠＝-1
  function get(S, k, n, c) { var u = {}, b; u[k] = n; if (!E.fits(S, u)) return false; b = S.bag.ing[k] = S.bag.ing[k] || [0, 0]; b[0] += n; b[1] += c; S.day.s.other -= c; return true; }
  C.street = { visit: visit, may: may, price: price, cut: cut, dine: dine, earn: earn, send: send, get: get };
})(typeof window !== 'undefined' ? window : globalThis);
/* 競賽和活動的規則。競賽：每個人拿到完全相同的店和同一批客人（同一個種子），雲端用玩家的動作重算分數。活動：開店的那一刻決定整個營業日的倍率。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.race, E = C.econ;
  function make(kind, seed) {
    var K = Q.kinds[kind], S = C.save.fresh(seed, K.name); S.lv = K.lv; S.W = S.H = K.size; S.lay = 2e6 + seed % 1e6; S.coin = 1e6; S.hire = []; S.bag = { max: 9999, ing: {}, fu: {} }; S.boost = K.boost; S.help = 0; S.race = 1;
    Object.keys(C.ing).forEach(function (k) { S.bag.ing[k] = [900, 900 * C.ing[k].price]; }); S.menu = K.menu.slice();
    K.add.forEach(function (a) { var e = E.place(S, a[0], a[1], a[2], a[3], true); if (e) throw new Error('競賽店鋪的配置不正確：' + a[0] + ' ' + e); });
    K.crew.forEach(function (k, i) { var e = C.grid.entry(S); S.workers.push({ id: 'r' + i, k: k, name: C.staffName[i], lv: 1, exp: 0, n: 0, ab: 3, sp: 1, wage: 0, en: 100, mood: 80, duty: 1, off: {}, sec: 0, owe: 0, rest: 0, gift: -1, think: 0, x: e[0], y: e[1], d: 0, p: [], st: 'idle', t: 0, job: '', carry: '' }); });
    C.sim.settle(S); var x = C.sim.open(S); if (x) throw new Error('競賽店鋪不能營業：' + x); S.next = .5; C.events(); return S;
  }
  /* 分數＝營業額＋每位結帳客人的滿意度加分－失敗訂單 */
  function score(S) { var s = S.day.s, sat = s.satN ? s.sat / s.satN : 0; return { score: Math.max(0, Math.round(s.inc + s.sold * sat * Q.sat - s.fail * Q.fail)), inc: s.inc, sold: s.sold, fail: s.fail, sat: Math.round(sat) }; }
  function live(S, id) { return (S.ev || []).filter(function (e) { return e.id === id; })[0]; }
  /* 這個營業日的活動倍率；沒有活動＝null */
  function boost(S) { var L = (S.ev || []).filter(function (e) { return S.wall >= e.from && S.wall < e.to; }), o; if (!L.length) return null; o = { ids: [], inc: 1, exp: 1, guest: 1 }; L.forEach(function (e) { o.ids.push(e.id); ['inc', 'exp', 'guest'].forEach(function (k) { o[k] = Math.max(o[k], e[k] || 1); }); }); return o; }
  function sold(S, dish) { var v = S.day.ev; if (v) v.ids.forEach(function (id) { var e = live(S, id); if (!e || e.cat && (!dish || C.rec(dish).cat !== e.cat)) return; S.evp = S.evp || {}; S.evp[id] = (S.evp[id] || 0) + 1; }); }
  function put(S, L) { // 雲端放入最新的活動；內容沒變就什麼都不動
    if (JSON.stringify(L) === JSON.stringify(S.ev || [])) return false; S.ev = L; var keep = function (o) { Object.keys(o || {}).forEach(function (k) { if (!live(S, k.split('/')[0])) delete o[k]; }); }; keep(S.evp); keep(S.evg); return true;
  }
  function claim(S, id, i) { var e = live(S, id), g = e && e.goals[i], k = id + '/' + i; if (!g) return '這個活動已經結束了'; if (((S.evp || {})[id] || 0) < g[0]) return '還沒完成'; if ((S.evg || {})[k] || !E.post(S, 'ev-' + k, 'event', g[1], '')) return '已經領過了'; S.evg = S.evg || {}; S.evg[k] = 1; S.day.s.other -= g[1]; return ''; }
  C.race = { make: make, score: score, steps: function (sec) { return Math.round(sec / F.tick); } };
  C.event = { boost: boost, sold: sold, put: put, claim: claim };
})(typeof window !== 'undefined' ? window : globalThis);
/* 合作經營的規則：進店幫忙的玩家是一位沒有職業（k）、有 u＝星語 ID 的工作者，編號 p1～p3。
 * 店主的裝置負責營業，合作的人只能「請求」，由店主的裝置用這裡的動作寫進店主的紀錄，雲端照樣可以重算。
 * S.co[星語 ID]＝這個人在這間店總共做了幾件工作；S.day.co＝合夥人這個營業日用掉多少進貨額度。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {}, F = C.cfg, Q = F.coop, R = C.grid, M = C.sim;
  /* 誰可以做什麼（店主什麼都可以）。k＝請求的種類 */
  var CAN = { mate: { go: 1, job: 1, buy: 1, menu: 1, place: 1, move: 1, store: 1, stock: 1, shset: 1, shfill: 1, shoff: 1, shprice: 1, bake: 1, bakeget: 1, sw: 1, tg: 1, teq: 1 }, staff: { go: 1, job: 1 }, guest: { go: 1 } };
  function can(role, k) { return !!(CAN[role] && CAN[role][k] === 1); }
  function get(S, n) { return S.workers.filter(function (w) { return w.id === 'p' + n; })[0]; }
  function of(S, u) { return S.workers.filter(function (w) { return w.u === u; })[0]; }
  function ok(n) { return n === 1 || n === 2 || n === 3; }
  function join(S, n, u) {
    if (!ok(n) || typeof u !== 'string' || !/^[A-Za-z0-9]{3,40}$/.test(u)) return '不正確的動作'; var w = get(S, n), o = of(S, u), e = R.entry(S), m = R.dist(S, e[0], e[1]), i; if (o) { delete o.bye; return ''; } if (w) return '這個位置還有人';
    for (i = 0; i < m.length; i++) if (m[i] === n) { e = [i % S.W, Math.floor(i / S.W)]; break; } // 每個人站的位置錯開，才不會疊在一起
    S.workers.push({ id: 'p' + n, u: u, x: e[0], y: e[1], d: 0, p: [], st: 'idle', t: 0, job: '', carry: '' }); S.co = S.co || {}; if (!S.co[u]) { var L = Object.keys(S.co); if (L.length >= Q.keep) { L.sort(function (a, b) { return S.co[a] - S.co[b] || (a < b ? -1 : 1); }); delete S.co[L[0]]; } S.co[u] = 0; } return '';
  }
  function leave(S, n) { // 還沒動手的工作取消；手上的做完才離開，客人的餐點不會不見
    var w = get(S, n); if (!w) return ''; S.jobs = S.jobs.filter(function (j) { return j.want !== w.id || j.by; }); if (w.job) w.bye = 1; else S.workers.splice(S.workers.indexOf(w), 1); return '';
  }
  function job(S, n, k, ref) { var w = get(S, n); return !w || w.bye ? '不在店裡' : M.addJob(S, k, ref, w.id); }
  function go(S, n, x, y) { var w = get(S, n); if (!w || w.job || !R.free(S, x, y)) return ''; w.st = 'idle'; M.go(S, w, x, y); return ''; }
  function left(S) { return Math.max(0, Q.buy - (S.day.co || 0)); }
  function buy(S, n, cart) { var w = get(S, n), c = 0, e; if (!w || w.bye) return '不在店裡'; Object.keys(cart).forEach(function (k) { c += C.ing[k].price * cart[k]; }); if (c > left(S)) return '超過合夥人每個營業日 ' + Q.buy + ' 咖啡幣的進貨額度'; e = C.econ.buyIng(S, cart); if (!e) S.day.co = (S.day.co || 0) + c; return e; }
  function goods(S, n, cart) { var w = get(S, n), c = C.shop.bill(cart), e; if (!w || w.bye) return '不在店裡'; if (c > left(S)) return '超過合夥人每個營業日 ' + Q.buy + ' 咖啡幣的進貨額度'; e = C.shop.stock(S, cart); if (!e) S.day.co = (S.day.co || 0) + c; return e; }
  C.coop = { goods: goods, can: can, of: of, join: join, leave: leave, job: job, go: go, left: left, buy: buy };
})(typeof window !== 'undefined' ? window : globalThis);
  /* cf-rules 結束 */
  return CF_RULES = window.CAFE;
}
