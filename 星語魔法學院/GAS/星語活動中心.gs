/**
 * 星語活動中心（2026/12/25）
 * ---------------------------------------------------------------
 * 首頁「最新活動」輪播（最多 5 張）＋完整活動中心＋GM 管理（新增、編輯、複製、預告、排程發布、立即發布、暫停、下架、封存）。
 *
 * 資料全部存在 Google Drive JSON（不使用試算表）：
 *   星語雲端資料庫 / 系統 / 活動中心 /
 *     index.json      有效活動的索引（首頁只讀這個；有版本號 v）
 *     e-<活動id>.json 活動詳細內容（按需載入；每次修改 ver +1，玩家端依版本快取）
 *     p-<活動id>.json 這個活動的玩家紀錄：已領任務、兌換次數、活動點數、交易編號、排行結算、自動寄送紀錄
 *   檔案都設成「只有擁有者看得到」，不公開分享。
 *
 * 時間：活動開始、結束都用伺服器時間判定（後台輸入的是台灣時間 Asia/Taipei）。結束後有 3 天領獎期。
 * 任務進度由雲端用既有的學習／遊戲紀錄重新計算（玩家端送來的數字不採用）；三個學習世界的有效紀錄都能算：
 *   星語：每日在線學習、每日學習計畫、閱讀、測驗、戰鬥、試煉塔、素材關卡、召喚
 *   數學世界、英打世界：綁定後同步到星語的學習金幣（英打世界已有每日上限）
 * 防重複發獎：每一份獎勵都有唯一的交易編號（活動 id＋任務／名次／兌換交易編號＋帳號 → 雜湊），
 *   寄信前先檢查同一個編號的信是否已經寄過；玩家紀錄也記下已領取。手動領取、自動寄送、重送請求都不會重複發。
 * 獎勵一律寄到星語信箱（玩家在信箱領取，信箱本身也用信件 id 防重複領取）；「活動點數」直接記在活動紀錄裡，用來在活動商城兌換。
 * 排程：GM 在後台開啟「自動結算排程」後，每 10 分鐘執行 evTick：到排程時間自動發布、結束時結算排行榜、領獎期結束時自動寄出已達標未領的獎勵。
 *
 * 這個檔案要和「星語魔法學院雲端.gs」「星語雲端資料庫.gs」放在同一個 Apps Script 專案（新增一個指令碼檔案貼上即可）。
 */
var EV_CATS = { fest: '節慶', login: '登入', summon: '限定召喚', learn: '學習', adv: '冒險', boss: 'BOSS', rank: '排行榜', matx: '素材加倍', shop: '活動兌換' };
var EV_ST = { draft: '草稿', sched: '排程發布', live: '已發布', paused: '暫停', off: '已下架', arch: '已封存' };
var EV_METRICS = { // 任務／排行榜可以用的條件：[名稱, 單位, 世界]
  login: ['登入天數', '天', 'astra'], studymin: ['學習時間', '分鐘', 'astra'], learnday: ['完成每日學習計畫', '天', 'astra'], read: ['閱讀文章', '篇', 'astra'],
  quiz: ['通過課程測驗（60 分以上）', '次', 'astra'], battle: ['冒險戰鬥勝利', '場', 'astra'], tower: ['試煉塔通關', '次', 'astra'], boss: ['擊敗試煉塔 BOSS 層', '次', 'astra'],
  matst: ['星辰素材關卡通關', '次', 'astra'], summon: ['星願召喚', '抽', 'astra'],
  xmath: ['數學世界學習獲得金幣', '金幣', 'math'], xtype: ['英打世界練習獲得金幣', '金幣', 'type'],
  xdays: ['跨世界學習天數（任一個世界有學習就算）', '天', 'all'], xworlds: ['在幾個學習世界學習過', '個', 'all']
};
var EV_LINKS = { '': '不連結', summon: '星願召喚', adv: '星辰守護戰', isles: '十二星域', tower: '星座試煉塔', mats: '星辰素材關卡', read: '閱讀', learn: '每日學習', shop: '活動商城' };
var EV_CLAIM_DAYS = 3, EV_DAY = 864e5, EV_HOME = 5, EV_PT = 'evpt';
var EV_MEM = {};

/* ---------- Drive JSON 儲存 ---------- */
function evDir() {
  var p = dsProps(), id = p.getProperty('EV_DIR'), f;
  if (id) { if (EV_MEM['dir']) return EV_MEM['dir']; try { f = DriveApp.getFolderById(id); if (!f.isTrashed()) return (EV_MEM['dir'] = f); } catch (e) { } }
  f = dsPrivate(subFolder(dsFolder('SYS', true), '活動中心')); p.setProperty('EV_DIR', f.getId());
  return (EV_MEM['dir'] = f);
}
function evFile(name, make) {
  var p = dsProps(), k = 'EVF_' + name, id = p.getProperty(k), f = null;
  if (id) { try { f = DriveApp.getFileById(id); if (f.isTrashed()) f = null; } catch (e) { f = null; } }
  if (!f) { var it = evDir().getFilesByName(name + '.json'); if (it.hasNext()) f = it.next(); else if (make) f = dsPrivate(evDir().createFile(name + '.json', '{}', 'application/json')); }
  if (f && f.getId() !== id) p.setProperty(k, f.getId());
  return f;
}
function evRead(name) {
  if (EV_MEM['j:' + name] !== undefined) return EV_MEM['j:' + name];
  var f = evFile(name, false), o = f ? parse(f.getBlob().getDataAsString('UTF-8')) : null;
  return (EV_MEM['j:' + name] = o && typeof o === 'object' ? o : null);
}
function evWrite(name, o) {
  var s = JSON.stringify(o); if (s.length > 2000000) throw new Error('活動資料太大，請封存舊活動');
  evFile(name, true).setContent(s); EV_MEM['j:' + name] = o;
  if (name === 'index') { dsCacheDel('ev_idx'); try { if (typeof fbEv === 'function') fbEv(o); } catch (e) { } } // 即時層：通知網頁活動列表有更新
}
function evIdx() { // 首頁用：先讀快取
  if (EV_MEM['idx']) return EV_MEM['idx'];
  var c = dsCacheGet('ev_idx'), o = c ? parse(c) : null;
  if (!o) { o = evRead('index') || { v: 0, list: [] }; if (!Array.isArray(o.list)) o.list = []; dsCachePut('ev_idx', JSON.stringify(o)); }
  return (EV_MEM['idx'] = o);
}
function evIdxFresh() { EV_MEM['j:index'] = undefined; var o = evRead('index') || { v: 0, list: [] }; if (!Array.isArray(o.list)) o.list = []; return (EV_MEM['idx'] = o); }
function evDef(id) { return evRead('e-' + id); }
function evPl(id) { var o = evRead('p-' + id) || {}; o.ps = o.ps || {}; return o; }
function evFresh(id) { EV_MEM['j:e-' + id] = undefined; EV_MEM['j:p-' + id] = undefined; }
function evBrief(e) {
  return { id: e.id, title: e.title, sub: e.sub || '', cat: e.cat, poster: e.poster || '', color: e.color || '', start: e.start, end: e.end, pub: e.pub || 0, pin: e.pin || 0, st: e.st,
    ver: e.ver || 1, minLv: e.minLv || 0, minPw: e.minPw || 0, cls: e.cls || [], matx: e.matx || 0, link: e.link || '', hasShop: !!(e.shop && e.shop.items && e.shop.items.length), hasRank: !!(e.rank && e.rank.on) };
}

/* ---------- 共用規則（純函式：雲端和自我測試共用） ---------- */
function evPhase(e, now) { // hide 不顯示、soon 預告、on 進行中、claim 領獎期、paused 暫停、over 已結束
  if (!e || e.st === 'draft' || e.st === 'off' || e.st === 'arch') return 'hide';
  if (e.st === 'sched' && now < (e.pub || 0)) return 'hide';
  if (now >= e.end + EV_CLAIM_DAYS * EV_DAY) return 'over';
  if (e.st === 'paused') return 'paused';
  return now < e.start ? 'soon' : now < e.end ? 'on' : 'claim';
}
function evSplitRw(rw) { var pt = 0, out = []; (rw || []).forEach(function (r) { if (r.k === EV_PT) pt += r.n; else out.push(r); }); return { pt: pt, rw: out }; }
function evCleanRw(list) {
  var pt = 0; [].concat(list || []).forEach(function (r) { if (r && r.k === EV_PT) pt += Math.max(0, Math.min(1e6, Math.round(+r.n || 0))); });
  var rw = cleanRw([].concat(list || []).filter(function (r) { return r && r.k !== EV_PT; }));
  if (pt) rw.push({ k: EV_PT, n: pt });
  return rw;
}
function evTxt(x, n) { return cleanTxt(x, n).trim(); }
function evNum(v, lo, hi, d) { v = Math.round(+v); return isFinite(v) && v >= lo && v <= hi ? v : d; }
function evClean(x) { // GM 填的活動 → 存起來的格式（檢查所有欄位與範圍）
  x = x || {}; var e = {};
  e.title = evTxt(x.title, 30); if (!e.title) throw new Error('請輸入活動名稱');
  e.sub = evTxt(x.sub, 60); e.desc = evTxt(x.desc, 1500);
  e.cat = EV_CATS[x.cat] ? x.cat : 'fest';
  e.poster = cleanPath(x.poster); e.color = /^#[0-9a-f]{6}$/i.test(String(x.color || '')) ? String(x.color) : '';
  e.pin = evNum(x.pin, 0, 99, 0);
  e.start = evNum(x.start, 1.6e12, 4.1e12, 0); e.end = evNum(x.end, 1.6e12, 4.1e12, 0);
  if (!e.start || !e.end) throw new Error('請設定活動開始和結束時間');
  if (e.end <= e.start) throw new Error('結束時間要晚於開始時間');
  if (e.end - e.start > 90 * EV_DAY) throw new Error('活動期間最長 90 天（學習紀錄保留 90 天）');
  e.minLv = evNum(x.minLv, 0, 999, 0); e.minPw = evNum(x.minPw, 0, 1e8, 0);
  e.cls = (Array.isArray(x.cls) ? x.cls : []).map(function (c) { return evTxt(c, 20); }).filter(String).slice(0, 40);
  e.link = EV_LINKS.hasOwnProperty(x.link) ? String(x.link) : '';
  e.matx = e.cat === 'matx' ? (+x.matx === 3 ? 3 : 2) : 0;
  var ids = {};
  e.tasks = (Array.isArray(x.tasks) ? x.tasks : []).slice(0, 20).map(function (t, i) {
    var id = /^[a-z0-9]{1,12}$/.test(String(t.id || '')) && !ids[t.id] ? String(t.id) : 't' + (i + 1); while (ids[id]) id += 'x'; ids[id] = 1;
    if (!EV_METRICS[t.m]) throw new Error('任務 ' + (i + 1) + ' 的條件不對');
    var rw = evCleanRw(t.rw); if (!rw.length) throw new Error('任務 ' + (i + 1) + ' 要設定獎勵');
    return { id: id, name: evTxt(t.name, 30) || EV_METRICS[t.m][0] + ' ' + evNum(t.n, 1, 1e6, 1), m: t.m, n: evNum(t.n, 1, 1e6, 1), rw: rw };
  });
  var sh = x.shop || {}, sids = {};
  e.shop = { name: evTxt(sh.name, 10) || '活動點數', items: (Array.isArray(sh.items) ? sh.items : []).slice(0, 20).map(function (it, i) {
    var id = /^[a-z0-9]{1,12}$/.test(String(it.id || '')) && !sids[it.id] ? String(it.id) : 's' + (i + 1); while (sids[id]) id += 'x'; sids[id] = 1;
    var rw = cleanRw(it.rw); if (!rw.length) throw new Error('商城商品 ' + (i + 1) + ' 要設定兌換內容');
    return { id: id, name: evTxt(it.name, 30) || '商品 ' + (i + 1), rw: rw, cost: evNum(it.cost, 1, 1e6, 100), lim: evNum(it.lim, 0, 999, 1) };
  }) };
  var rk = x.rank || {};
  e.rank = { on: !!rk.on && !!EV_METRICS[rk.m], m: EV_METRICS[rk.m] ? rk.m : 'xdays', top: evNum(rk.top, 1, 100, 20), min: evNum(rk.min, 1, 1e6, 1),
    tiers: (Array.isArray(rk.tiers) ? rk.tiers : []).slice(0, 10).map(function (t) { var a = evNum(t.from, 1, 100, 1), b = evNum(t.to, a, 100, a); return { from: a, to: b, rw: cleanRw(t.rw) }; }).filter(function (t) { return t.rw.length; }) };
  if (e.rank.on && !e.rank.tiers.length) throw new Error('排行榜要設定名次獎勵');
  if (!e.tasks.length && !e.shop.items.length && !e.rank.on && e.cat !== 'matx' && e.cat !== 'summon' && e.cat !== 'fest') throw new Error('請至少設定一個任務、商城商品或排行榜');
  return e;
}
function evTaskState(e, P, vals) { // 每個任務的進度、是否達成、是否已領
  P = P || {}; var c = P.c || {};
  return (e.tasks || []).map(function (t) { var v = (vals || {})[t.m] || 0; return { id: t.id, v: v, done: v >= t.n, got: !!c[t.id], auto: !!(c[t.id] && c[t.id].auto) }; });
}
function evPoints(P) { return P ? Math.max(0, (P.pt || 0) - (P.sp || 0)) : 0; }
function evMid(id, key, name) { return 'ev' + hash('ev-mail', id + '|' + key + '|' + name).slice(0, 18); } // 唯一交易編號（同一份獎勵永遠是同一個信件 id）
/** 領一個任務（core：可被自我測試呼叫）。io.mail(mid, to, title, body, rw) 回傳是否寄出 */
function evClaimCore(e, S, name, tid, vals, now, io, auto) {
  var t = (e.tasks || []).filter(function (x) { return x.id === tid; })[0]; if (!t) throw new Error('沒有這個任務');
  var P = S.ps[name] = S.ps[name] || {}; P.c = P.c || {};
  if (P.c[tid]) return { already: true, id: tid };
  if (((vals || {})[t.m] || 0) < t.n) throw new Error('「' + t.name + '」還沒有達成');
  var sp = evSplitRw(t.rw), mid = evMid(e.id, 't:' + tid, name), mailed = false;
  if (sp.rw.length) mailed = io.mail(mid, name, (auto ? '📮 活動獎勵補寄：' : '🎉 活動任務完成：') + e.title, '親愛的冒險者：\n\n' + (auto ? '活動「' + e.title + '」的領獎期已結束，你已經達成「' + t.name + '」但還沒領取，系統把獎勵寄給你。' : '恭喜你完成活動「' + e.title + '」的任務「' + t.name + '」！這是你的獎勵。'), sp.rw);
  if (sp.pt && !auto) P.pt = (P.pt || 0) + sp.pt; // 自動補寄時商城已關閉，不再加點數
  P.c[tid] = { at: now, tx: mid, auto: auto ? 1 : 0 };
  return { id: tid, rw: sp.rw, pt: auto ? 0 : sp.pt, mail: mailed || !sp.rw.length ? sp.rw.length > 0 : false, mid: mid };
}
/** 兌換活動商城商品（core） */
function evBuyCore(e, S, name, iid, n, txid, now, io) {
  var it = ((e.shop || {}).items || []).filter(function (x) { return x.id === iid; })[0]; if (!it) throw new Error('沒有這個商品');
  if (!/^[\w-]{6,64}$/.test(String(txid || ''))) throw new Error('交易編號不對');
  n = Math.round(+n || 0); if (!(n >= 1 && n <= 999)) throw new Error('數量要在 1～999 之間');
  var P = S.ps[name] = S.ps[name] || {}; P.b = P.b || {}; P.tx = P.tx || {};
  if (P.tx[txid]) return Object.assign({ dup: true }, P.tx[txid]);
  var had = P.b[iid] || 0;
  if (it.lim && had + n > it.lim) throw new Error('「' + it.name + '」每人限兌換 ' + it.lim + ' 次' + (had ? '（已兌換 ' + had + ' 次）' : ''));
  var cost = it.cost * n; if (evPoints(P) < cost) throw new Error((e.shop.name || '活動點數') + '不足（需要 ' + cost + '，目前 ' + evPoints(P) + '）');
  var rw = it.rw.map(function (r) { return { k: r.k, n: Math.min(1000000, r.n * n) }; }), mid = evMid(e.id, 'b:' + txid, name);
  io.mail(mid, name, '🛍️ 活動商城兌換：' + it.name + (n > 1 ? ' ×' + n : ''), '親愛的冒險者：\n\n你在活動「' + e.title + '」的商城兌換了「' + it.name + '」' + (n > 1 ? ' ×' + n : '') + '，請在信箱領取。', rw);
  P.b[iid] = had + n; P.sp = (P.sp || 0) + cost;
  var res = { item: iid, n: n, cost: cost, left: evPoints(P), mid: mid };
  P.tx[txid] = res; var ks = Object.keys(P.tx); if (ks.length > 200) ks.slice(0, ks.length - 200).forEach(function (k) { delete P.tx[k]; });
  return res;
}
function evRankList(e, scores, info) { // scores：{帳號: 分數} → 排序後的名次（同分依帳號字母，確保每次結果一樣）
  var min = (e.rank && e.rank.min) || 1;
  return Object.keys(scores).filter(function (n) { return scores[n] >= min; }).sort(function (a, b) { return scores[b] - scores[a] || (a < b ? -1 : 1); })
    .map(function (n, i) { var x = (info || {})[n] || {}; return { r: i + 1, name: n, cn: x.cn || '', cls: x.cls || '', s: scores[n] }; });
}
function evRankRw(e, r) { var t = ((e.rank || {}).tiers || []).filter(function (x) { return r >= x.from && r <= x.to; })[0]; return t ? t.rw : []; }
/** 排行榜結算（core）：同一個活動只結算一次；每一位得獎者的信件 id 固定，所以重跑也不會重複寄 */
function evSettleCore(e, S, list, now, io) {
  if (S.settled) return { already: true, n: S.settled.n };
  var n = 0, out = [];
  list.forEach(function (x) {
    var rw = evRankRw(e, x.r); if (!rw.length) return;
    io.mail(evMid(e.id, 'rank', x.name), x.name, '🏆 活動排行榜獎勵：' + e.title, '親愛的冒險者：\n\n活動「' + e.title + '」排行榜結算完成，你獲得第 ' + x.r + ' 名（' + x.s + ' ' + EV_METRICS[e.rank.m][1] + '）！這是你的名次獎勵。', rw);
    n++; out.push({ r: x.r, name: x.name, cn: x.cn, s: x.s });
  });
  S.settled = { at: now, n: n, list: list.slice(0, 100).map(function (x) { return { r: x.r, name: x.name, cn: x.cn, cls: x.cls, s: x.s }; }) };
  return { n: n, list: out };
}
/** 領獎期結束：已達標但沒領的任務獎勵自動寄出（core） */
function evAutoCore(e, S, valsBy, now, io) {
  if (S.auto) return { already: true, n: S.auto.n };
  var n = 0;
  Object.keys(valsBy).forEach(function (name) {
    (e.tasks || []).forEach(function (t) {
      var P = S.ps[name] || {}; if (P.c && P.c[t.id]) return;
      if ((valsBy[name][t.m] || 0) < t.n || !evSplitRw(t.rw).rw.length) return;
      evClaimCore(e, S, name, t.id, valsBy[name], now, io, true); n++;
    });
  });
  S.auto = { at: now, n: n };
  return { n: n };
}

/* ---------- 雲端計算進度（只用伺服器上的紀錄） ---------- */
function evMetricsOf(e) { var m = {}; (e.tasks || []).forEach(function (t) { m[t.m] = 1; }); if (e.rank && e.rank.on) m[e.rank.m] = 1; return Object.keys(m); }
function evRows(k) { var key = 'r:' + k; if (EV_MEM[key]) return EV_MEM[key]; try { return (EV_MEM[key] = rows(k)); } catch (err) { return (EV_MEM[key] = []); } }
/** 計算一群玩家在活動期間的各項數值。names：{帳號:1}；回傳 {帳號: {條件: 數值}} */
function evMeasure(e, names, now) {
  var M = evMetricsOf(e), need = {}, out = {}, t0 = e.start, t1 = Math.min(now, e.end), d0 = rqDay(t0), d1 = rqDay(Math.max(t0, t1 - 1));
  M.forEach(function (m) { need[m] = 1; });
  Object.keys(names).forEach(function (n) { out[n] = {}; M.forEach(function (m) { out[n][m] = 0; }); });
  if (t1 <= t0) return out;
  var cross = need.xdays || need.xworlds, days = {}, worlds = {};
  var inT = function (x) { var t = dmTime(x); return t >= t0 && t < t1; }, inD = function (x) { var d = dstr(x); return d >= d0 && d <= d1; };
  var add = function (n, m, v) { if (out[n] && need[m]) out[n][m] += v; };
  var mark = function (n, day, w) { if (!cross || !out[n]) return; (days[n] = days[n] || {})[day] = 1; (worlds[n] = worlds[n] || {})[w] = 1; };
  if (need.login || need.studymin || cross) evRows('onl').forEach(function (r) { var n = String(r[1]); if (!out[n] || !inD(r[0])) return; add(n, 'login', 1); add(n, 'studymin', (+r[3] || 0) / 60); if (+r[3] > 0) mark(n, dstr(r[0]), 'astra'); });
  if (need.learnday || cross) { var ld = {}; evRows('ld').forEach(function (r) { var n = String(r[0]); if (!out[n] || !String(r[2] || '') || !inD(r[1])) return; var k = n + '|' + dstr(r[1]); if (!ld[k]) { ld[k] = 1; add(n, 'learnday', 1); mark(n, dstr(r[1]), 'astra'); } }); }
  if (need.read || cross) evRows('rlog').forEach(function (r) { var n = String(r[1]); if (!out[n] || !inT(r[0])) return; add(n, 'read', 1); mark(n, rqDay(dmTime(r[0])), 'astra'); });
  if (need.quiz || cross) evRows('qa').forEach(function (r) { var n = String(r[1]); if (!out[n] || !r[5] || !inT(r[5]) || !(+r[6] >= 60)) return; add(n, 'quiz', 1); mark(n, rqDay(dmTime(r[5])), 'astra'); });
  if (need.battle || need.tower || need.boss || need.matst || need.summon) evRows('tx').forEach(function (r) {
    var n = String(r[1]); if (!out[n] || !inT(r[0])) return; var k = String(r[2]);
    if (k === 'battle' && String(r[7]) !== '⚠異常') add(n, 'battle', 1);
    else if (k === 'tower') { add(n, 'tower', 1); var f = parseInt(String(r[3]), 10); if (f && f % 10 === 0) add(n, 'boss', 1); }
    else if (k === 'matst') add(n, 'matst', 1);
    else if (k === 'summon') add(n, 'summon', +r[4] || 1);
  });
  if (need.xmath || need.xtype || cross) evRows('ledg').forEach(function (r) {
    var n = String(r[1]); if (!out[n] || !inT(r[0]) || String(r[2]) !== 'starCoin' || !(+r[3] > 0)) return; var src = String(r[4]);
    if (src === '數學世界') { add(n, 'xmath', +r[3]); mark(n, rqDay(dmTime(r[0])), 'math'); }
    else if (src === '英打世界') { add(n, 'xtype', +r[3]); mark(n, rqDay(dmTime(r[0])), 'type'); }
  });
  Object.keys(out).forEach(function (n) {
    if (need.studymin) out[n].studymin = Math.floor(out[n].studymin);
    if (need.xdays) out[n].xdays = Object.keys(days[n] || {}).length;
    if (need.xworlds) out[n].xworlds = Object.keys(worlds[n] || {}).length;
  });
  return out;
}
function evMeasureOne(e, name, now) { // 單一玩家：快取 2 分鐘
  var key = 'evm_' + e.id + '_' + (e.ver || 1) + '_' + hash('n', name).slice(0, 16), c = dsCacheGet(key), o = c ? parse(c) : null;
  if (o) return o;
  o = evMeasure(e, (function () { var x = {}; x[name] = 1; return x; })(), now)[name] || {};
  try { var cc = dsCache(); if (cc) cc.put(key, JSON.stringify(o), 120); } catch (err) { }
  return o;
}
function evPlayers(e) { // 可以參加這個活動的學生（不含管理員；符合班級、等級）
  var cm = clsOfAll(), lv = {}, out = {}, info = {};
  rankRead().forEach(function (o) { lv[o.name] = o.lv || 1; });
  rows('user').forEach(function (r) {
    var n = String(r[0]); if (!n || PERMS[r[4]]) return;
    if (e.cls && e.cls.length && e.cls.indexOf(cm[n] || '') < 0) return;
    if ((lv[n] || 1) < (e.minLv || 0)) return;
    out[n] = 1; info[n] = { cn: String(r[7] || ''), cls: cm[n] || '' };
  });
  return { names: out, info: info };
}
function evElig(e, u) { // 這位玩家能不能參加（班級、等級由雲端檢查；戰力只在遊戲裡檢查）
  if (PERMS[u.role]) return { ok: false, staff: true, why: '管理員帳號只能預覽，不能參加活動' };
  var cls = socClass(u.name), o = rankFind(u.name), lv = o ? o.lv || 1 : 1;
  if (e.cls && e.cls.length && e.cls.indexOf(cls) < 0) return { ok: false, hide: true, why: '這個活動只開放給指定班級' };
  if (lv < (e.minLv || 0)) return { ok: false, why: '需要等級 ' + e.minLv + '（目前 ' + lv + '）', lv: lv };
  return { ok: true, lv: lv };
}
function evBoardOf(e, now) { // 排行榜（快取 10 分鐘；結算後用結算結果）
  var S = evPl(e.id); if (S.settled) return { at: S.settled.at, final: true, list: S.settled.list };
  var key = 'evb_' + e.id + '_' + (e.ver || 1), c = dsCacheGet(key), o = c ? parse(c) : null;
  if (o && now - o.at < 600000) return o;
  var pl = evPlayers(e), vals = evMeasure(e, pl.names, now), sc = {};
  Object.keys(vals).forEach(function (n) { sc[n] = vals[n][e.rank.m] || 0; });
  o = { at: now, list: evRankList(e, sc, pl.info).slice(0, 100) };
  try { var cc = dsCache(); if (cc) cc.put(key, JSON.stringify(o), 600); } catch (err) { }
  return o;
}
function evMailIds() {
  if (EV_MEM['mids']) return EV_MEM['mids'];
  var o = {}, sh = sheet('mail'), last = sh.getLastRow(); if (last > 1) sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { o[String(r[0])] = 1; });
  return (EV_MEM['mids'] = o);
}
var EV_IO = { mail: function (mid, to, title, body, rw) { // 同一個信件 id 只寄一次（後端冪等）
  if (!rw || !rw.length) return false;
  var ids = evMailIds(); if (ids[mid]) return false;
  mailAdd([mid, to, safe(title), safe(body), JSON.stringify(rw), '', new Date(), '活動中心']); ids[mid] = 1; return true;
} };
/** 星辰素材關卡：進行中的「素材加倍」活動倍數（雲端掉落用） */
function evMatX(now) {
  now = now || Date.now(); var x = 1;
  try { evIdx().list.forEach(function (e) { if (e.cat === 'matx' && e.matx && evPhase(e, now) === 'on' && !(e.cls && e.cls.length) && !e.minLv) x = Math.max(x, e.matx); }); } catch (err) { }
  return x;
}

/* ---------- 玩家：活動索引、詳細內容、領獎、兌換 ---------- */
function evPubDef(e) { var o = JSON.parse(JSON.stringify(e)); delete o.by; delete o.at0; delete o.log; return o; }
function evRedOf(e, u, now) { // 可以領的任務數
  var ph = evPhase(e, now); if ((ph !== 'on' && ph !== 'claim') || !(e.tasks && e.tasks.length)) return 0;
  var full = evDef(e.id); if (!full) return 0;
  var P = evPl(e.id).ps[u.name] || {}, vals = evMeasureOne(full, u.name, now);
  return evTaskState(full, P, vals).filter(function (t) { return t.done && !t.got; }).length;
}
function evIndexAct(b) {
  var u = auth(b), now = Date.now(), idx = evIdx(), staff = !!PERMS[u.role], cls = staff ? '' : socClass(u.name), ro = staff ? null : rankFind(u.name), lv = ro ? ro.lv || 1 : 1;
  var list = idx.list.filter(function (e) { var ph = evPhase(e, now); return ph !== 'hide' && ph !== 'over' && (staff || !(e.cls && e.cls.length) || e.cls.indexOf(cls) >= 0); }).map(function (e) {
    var o = evBrief(e); o.ph = evPhase(e, now); o.claimEnd = e.end + EV_CLAIM_DAYS * EV_DAY; o.lock = !staff && lv < (e.minLv || 0);
    if (!staff && !o.lock && b.red) { try { o.red = evRedOf(e, u, now); } catch (err) { o.red = 0; } }
    return o;
  });
  return { success: true, now: now, v: idx.v || 0, list: list, matx: evMatX(now), staff: staff, lv: lv, cats: EV_CATS, metrics: EV_METRICS, links: EV_LINKS, claimDays: EV_CLAIM_DAYS };
}
function evGetAct(b) {
  var u = auth(b), now = Date.now(), id = String(b.id || ''), e = evDef(id);
  var ph = evPhase(e, now); if (!e || ph === 'hide') throw new Error('找不到這個活動');
  var el = evElig(e, u); if (el.hide) throw new Error('找不到這個活動');
  var S = evPl(id), P = S.ps[u.name] || {}, vals = el.ok ? evMeasureOne(e, u.name, now) : {};
  var out = { success: true, now: now, id: id, ver: e.ver || 1, ph: ph, claimEnd: e.end + EV_CLAIM_DAYS * EV_DAY, elig: el,
    tasks: evTaskState(e, P, vals), pts: evPoints(P), bought: P.b || {}, earned: P.pt || 0 };
  if (+b.ver !== (e.ver || 1)) out.def = evPubDef(e); // 玩家端沒有這個版本才傳完整內容
  if (e.rank && e.rank.on) {
    var bd = evBoardOf(e, now), mine = bd.list.filter(function (x) { return x.name === u.name; })[0];
    out.board = { at: bd.at, final: !!bd.final, top: bd.list.slice(0, e.rank.top || 20).map(function (x) { return { r: x.r, cn: x.cn || '冒險者', cls: x.cls, s: x.s, me: x.name === u.name }; }), me: mine ? { r: mine.r, s: mine.s } : { r: 0, s: vals[e.rank.m] || 0 } };
  }
  return out;
}
function evClaimAct(b) {
  var u = auth(b), id = String(b.id || '');
  return withLock(function () {
    evFresh(id); var now = Date.now(), e = evDef(id), ph = evPhase(e, now);
    if (!e || ph === 'hide') throw new Error('找不到這個活動');
    if (ph === 'soon') throw new Error('活動還沒開始');
    if (ph === 'paused') throw new Error('活動暫停中，請稍後再試');
    if (ph === 'over') throw new Error('領獎期已經結束');
    var el = evElig(e, u); if (!el.ok) throw new Error(el.why);
    var S = evPl(id), vals = evMeasure(e, (function () { var x = {}; x[u.name] = 1; return x; })(), now)[u.name];
    var ids = b.task === '*' ? evTaskState(e, S.ps[u.name], vals).filter(function (t) { return t.done && !t.got; }).map(function (t) { return t.id; }) : [String(b.task || '')];
    if (!ids.length) throw new Error('目前沒有可以領的獎勵');
    var res = ids.map(function (tid) { return evClaimCore(e, S, u.name, tid, vals, now, EV_IO, false); });
    evWrite('p-' + id, S);
    var P = S.ps[u.name];
    return { success: true, got: res, pts: evPoints(P), tasks: evTaskState(e, P, vals) };
  });
}
function evBuyAct(b) {
  var u = auth(b), id = String(b.id || '');
  return withLock(function () {
    evFresh(id); var now = Date.now(), e = evDef(id), ph = evPhase(e, now);
    if (!e || ph === 'hide') throw new Error('找不到這個活動');
    var S = evPl(id), P0 = S.ps[u.name]; if (P0 && P0.tx && P0.tx[b.txid]) return Object.assign({ success: true, dup: true, pts: evPoints(P0), bought: P0.b }, P0.tx[b.txid]);
    if (ph !== 'on' && ph !== 'claim') throw new Error(ph === 'paused' ? '活動暫停中' : ph === 'soon' ? '活動還沒開始' : '活動商城已經關閉');
    var el = evElig(e, u); if (!el.ok) throw new Error(el.why);
    var r = evBuyCore(e, S, u.name, String(b.item || ''), b.n, String(b.txid || ''), now, EV_IO);
    evWrite('p-' + id, S);
    return Object.assign({ success: true, pts: evPoints(S.ps[u.name]), bought: S.ps[u.name].b }, r);
  });
}

/* ---------- 排程：自動發布、結束結算排行榜、領獎期結束自動寄送 ---------- */
function evDue(now) { // 有沒有活動要發布、結算或補寄。不拿全站鎖先看一遍；真的要做時，evTick 會在鎖裡重讀再判斷一次
  return evIdxFresh().list.some(function (b) {
    try {
      evFresh(b.id); var e = evDef(b.id); if (!e) return false;
      if (e.st === 'sched') return now >= (e.pub || 0);
      if (e.st === 'draft' || e.st === 'off' || e.st === 'arch' || now < e.end) return false;
      var S = evPl(e.id); return !!(e.rank && e.rank.on && !S.settled) || (now >= e.end + EV_CLAIM_DAYS * EV_DAY && (e.tasks || []).length > 0 && !S.auto);
    } catch (x) { return true; } // 讀取有問題：照原本的流程處理並留下紀錄
  });
}
function evTick() {
  LK_ACT = LK_ACT || 'evTick'; if (!evDue(Date.now())) return [];
  return withLock(function () {
    var idx = evIdxFresh(), now = Date.now(), changed = false, done = [];
    idx.list.forEach(function (b) {
      try {
        evFresh(b.id); var e = evDef(b.id); if (!e) return;
        if (e.st === 'sched' && now >= (e.pub || 0)) { e.st = 'live'; e.ver = (e.ver || 1) + 1; evWrite('e-' + e.id, e); Object.assign(b, evBrief(e)); changed = true; done.push(e.title + '：排程時間到，已發布'); }
        if (e.st === 'draft' || e.st === 'off' || e.st === 'arch') return;
        var S = evPl(e.id), w = false;
        if (now >= e.end && e.rank && e.rank.on && !S.settled) { var pl = evPlayers(e), vals = evMeasure(e, pl.names, e.end), sc = {}; Object.keys(vals).forEach(function (n) { sc[n] = vals[n][e.rank.m] || 0; }); var r = evSettleCore(e, S, evRankList(e, sc, pl.info), now, EV_IO); w = true; done.push(e.title + '：排行榜結算，寄出 ' + r.n + ' 份名次獎勵'); gmLog({ name: '系統', role: '' }, '活動排行榜結算', e.title, '自動結算', '', { 得獎人數: r.n }); }
        if (now >= e.end + EV_CLAIM_DAYS * EV_DAY && (e.tasks || []).length && !S.auto) { var pl2 = evPlayers(e), v2 = evMeasure(e, pl2.names, e.end), a = evAutoCore(e, S, v2, now, EV_IO); w = true; done.push(e.title + '：領獎期結束，自動寄出 ' + a.n + ' 份未領獎勵'); gmLog({ name: '系統', role: '' }, '活動獎勵自動寄送', e.title, '領獎期結束', '', { 寄出份數: a.n }); }
        if (w) evWrite('p-' + e.id, S);
      } catch (err) { try { gmLog({ name: '系統', role: '' }, '活動排程失敗', b.title || b.id, String(err && err.message || err), '', ''); } catch (e2) { } }
    });
    if (changed) { idx.v = (idx.v || 0) + 1; idx.at = now; evWrite('index', idx); }
    return done;
  });
}
function evTrigOn() { return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'evTick'; }); }
function evSetTrig(on) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'evTick') ScriptApp.deleteTrigger(t); });
  if (on) ScriptApp.newTrigger('evTick').timeBased().everyMinutes(10).create();
}

/* ---------- GM 管理 ---------- */
function evGm(b) { return gm(b, 'content'); }
function adminEvListAct(b) {
  var g = evGm(b), now = Date.now(), idx = evIdxFresh();
  return { success: true, now: now, v: idx.v || 0, trig: evTrigOn(), cats: EV_CATS, sts: EV_ST, metrics: EV_METRICS, links: EV_LINKS, classes: rwdClasses(), claimDays: EV_CLAIM_DAYS,
    list: idx.list.map(function (e) { var o = evBrief(e); o.ph = evPhase(e, now); o.by = e.by || ''; o.upd = e.upd || 0; return o; }) };
}
function adminEvGetAct(b) {
  var g = evGm(b), id = String(b.id || ''), e = evDef(id); if (!e) throw new Error('找不到這個活動');
  var now = Date.now(), S = evPl(id), ps = Object.keys(S.ps), claims = {}, buys = {}, auto = 0;
  ps.forEach(function (n) { var P = S.ps[n]; Object.keys(P.c || {}).forEach(function (t) { claims[t] = (claims[t] || 0) + 1; if (P.c[t].auto) auto++; }); Object.keys(P.b || {}).forEach(function (i) { buys[i] = (buys[i] || 0) + P.b[i]; }); });
  var out = { success: true, e: e, ph: evPhase(e, now), now: now, stats: { players: ps.length, claims: claims, buys: buys, auto: auto }, settled: S.settled || null, autoDone: S.auto || null };
  if (b.board && e.rank && e.rank.on) out.board = evBoardOf(e, now);
  return out;
}
function adminEvSaveAct(b) {
  var g = evGm(b);
  return withLock(function () {
    var idx = evIdxFresh(), now = Date.now(), e = evClean(b.e), old = b.id ? (evFresh(String(b.id)), evDef(String(b.id))) : null;
    if (b.id && !old) throw new Error('找不到這個活動');
    if (old && evPl(old.id).settled && JSON.stringify(old.rank) !== JSON.stringify(e.rank)) throw new Error('排行榜已經結算，不能再修改排行榜設定');
    e.id = old ? old.id : 'v' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyMMdd') + uid().replace(/-/g, '').slice(0, 6);
    e.st = old ? old.st : 'draft'; e.pub = old ? old.pub || 0 : 0; e.ver = old ? (old.ver || 1) + 1 : 1; e.by = old ? old.by : g.name; e.at0 = old ? old.at0 : now; e.upd = now; e.updBy = g.name;
    evWrite('e-' + e.id, e);
    var i = idx.list.map(function (x) { return x.id; }).indexOf(e.id), br = evBrief(e); br.by = e.by; br.upd = now;
    if (i >= 0) idx.list[i] = br; else idx.list.unshift(br);
    idx.v = (idx.v || 0) + 1; idx.at = now; evWrite('index', idx);
    gmLog(g, (old ? '修改' : (b.copy ? '複製' : '新增')) + '活動', e.title, String(b.reason || ''), old ? { 版本: old.ver, 期間: rqDay(old.start) + '～' + rqDay(old.end) } : '', { 版本: e.ver, 分類: EV_CATS[e.cat], 期間: rqDay(e.start) + '～' + rqDay(e.end), 任務: e.tasks.length, 商城: e.shop.items.length, 排行榜: e.rank.on ? '有' : '無' });
    return { success: true, id: e.id, ver: e.ver, v: idx.v };
  });
}
function adminEvSetAct(b) { // 預告、排程發布、立即發布、暫停、恢復、下架、封存、取消封存、改回草稿
  var g = evGm(b), id = String(b.id || ''), op = String(b.op || '');
  return withLock(function () {
    evFresh(id); var idx = evIdxFresh(), now = Date.now(), e = evDef(id); if (!e) throw new Error('找不到這個活動');
    if (e.st === 'sched' && now >= (e.pub || 0)) e.st = 'live'; // 排程時間已到（排程還沒跑）：視為已發布
    var was = e.st, note = '';
    if (op === 'preview') { if (e.start <= now) throw new Error('活動已經開始了，請用「立即發布」'); e.st = 'live'; e.pub = now; note = '預告（' + rqDay(e.start) + ' 開始）'; }
    else if (op === 'publish') { if (now >= e.end) throw new Error('活動結束時間已經過了，請先修改時間'); e.st = 'live'; e.pub = now; if (e.start > now) { e.start = now; note = '立即開始'; } }
    else if (op === 'sched') { var p = evNum(b.pub, 1.6e12, 4.1e12, 0); if (!p || p <= now) throw new Error('排程時間要晚於現在'); if (p >= e.end) throw new Error('排程時間要早於活動結束時間'); e.st = 'sched'; e.pub = p; note = '排程 ' + Utilities.formatDate(new Date(p), 'Asia/Taipei', 'yyyy-MM-dd HH:mm'); }
    else if (op === 'pause') { if (e.st !== 'live') throw new Error('只有已發布的活動可以暫停'); e.st = 'paused'; }
    else if (op === 'resume') { if (e.st !== 'paused') throw new Error('這個活動沒有暫停'); e.st = 'live'; }
    else if (op === 'off') e.st = 'off';
    else if (op === 'draft') { if (e.st === 'live' && evPhase(e, now) !== 'soon') throw new Error('進行中的活動請先暫停或下架'); e.st = 'draft'; }
    else if (op === 'arch') { if (e.st === 'live' && evPhase(e, now) !== 'over') throw new Error('進行中或領獎期內的活動不能封存，請先下架'); e.st = 'arch'; }
    else if (op === 'unarch') { if (e.st !== 'arch') throw new Error('這個活動沒有封存'); e.st = 'off'; }
    else throw new Error('不認得的操作');
    e.ver = (e.ver || 1) + 1; e.upd = now; e.updBy = g.name;
    evWrite('e-' + id, e);
    var i = idx.list.map(function (x) { return x.id; }).indexOf(id), br = evBrief(e); br.by = e.by; br.upd = now; if (i >= 0) idx.list[i] = br; else idx.list.unshift(br);
    idx.v = (idx.v || 0) + 1; idx.at = now; evWrite('index', idx);
    gmLog(g, '活動狀態：' + ({ preview: '預告', publish: '立即發布', sched: '排程發布', pause: '暫停', resume: '恢復', off: '下架', draft: '改回草稿', arch: '封存', unarch: '取消封存' })[op], e.title, String(b.reason || ''), EV_ST[was], EV_ST[e.st] + (note ? '・' + note : ''));
    return { success: true, st: e.st, ver: e.ver, v: idx.v };
  });
}
function adminEvRunAct(b) { // 手動執行：tick（排程工作）、trig（開關排程）、test（自我測試，不動正式資料）
  var g = evGm(b), op = String(b.op || '');
  if (op === 'trig') { superOnly(g, '活動自動排程'); evSetTrig(!!b.on); gmLog(g, (b.on ? '開啟' : '關閉') + '活動自動排程', '活動中心', '', '', ''); return { success: true, trig: evTrigOn() }; }
  if (op === 'tick') { var d = evTick(); gmLog(g, '手動執行活動排程', '活動中心', '', '', { 結果: d.join('；') || '沒有需要處理的活動' }); return { success: true, done: d }; }
  if (op === 'test') return evSelfTest();
  throw new Error('不認得的操作');
}

/* ---------- 自我測試：用模擬時間和假資料測活動自動開放、結束、領獎、兌換、排行榜結算（不寫入正式資料、不寄信） ---------- */
function evSelfTest() {
  var steps = [], ok = function (name, cond, info) { steps.push({ name: name, ok: !!cond, info: info || '' }); };
  var H = 3600000, T0 = Date.UTC(2030, 0, 10, 16) /* 台灣 1/11 00:00 */, e = evClean({ title: '測試活動', cat: 'learn', start: T0, end: T0 + 7 * EV_DAY,
    tasks: [{ id: 'a', m: 'login', n: 3, rw: [{ k: 'starCoin', n: 100 }, { k: EV_PT, n: 50 }] }, { id: 'b', m: 'read', n: 5, rw: [{ k: 'starGem', n: 5 }] }],
    shop: { items: [{ id: 'x', name: '星願券', rw: [{ k: 'wishTicket', n: 1 }], cost: 20, lim: 2 }] },
    rank: { on: true, m: 'read', top: 10, tiers: [{ from: 1, to: 1, rw: [{ k: 'starGem', n: 50 }] }, { from: 2, to: 3, rw: [{ k: 'starGem', n: 20 }] }] } });
  e.id = 'test'; e.st = 'sched'; e.pub = T0 - EV_DAY;
  ok('排程前不顯示', evPhase(e, T0 - 2 * EV_DAY) === 'hide');
  ok('排程時間到：預告', evPhase(e, T0 - H) === 'soon');
  ok('開始時間到：自動開放', evPhase(e, T0) === 'on');
  ok('結束時間到：進入領獎期', evPhase(e, e.end) === 'claim');
  ok('領獎期 3 天後：結束', evPhase(e, e.end + 3 * EV_DAY) === 'over' && evPhase(e, e.end + 3 * EV_DAY - 1) === 'claim');
  var e2 = JSON.parse(JSON.stringify(e)); e2.st = 'paused'; ok('暫停中不能領', evPhase(e2, T0 + H) === 'paused');
  e2.st = 'off'; ok('下架後不顯示', evPhase(e2, T0 + H) === 'hide');
  var sent = {}, io = { mail: function (mid, to, t, b, rw) { if (sent[mid]) return false; sent[mid] = { to: to, rw: rw }; return true; } }, S = { ps: {} }, now = T0 + 2 * EV_DAY;
  var err = ''; try { evClaimCore(e, S, 'amy', 'a', { login: 2 }, now, io); } catch (x) { err = x.message; } ok('未達標不能領', /還沒有達成/.test(err));
  var r1 = evClaimCore(e, S, 'amy', 'a', { login: 3 }, now, io), r2 = evClaimCore(e, S, 'amy', 'a', { login: 3 }, now, io);
  ok('達標領獎：寄信＋活動點數', r1.mail && r1.pt === 50 && evPoints(S.ps.amy) === 50);
  ok('重複領取：不會再寄', r2.already && Object.keys(sent).length === 1);
  var b1 = evBuyCore(e, S, 'amy', 'x', 2, 'tx-000001', now, io), b2 = evBuyCore(e, S, 'amy', 'x', 2, 'tx-000001', now, io);
  ok('兌換：扣點數並寄出', b1.cost === 40 && evPoints(S.ps.amy) === 10 && Object.keys(sent).length === 2);
  ok('同一個交易編號重送：只算一次', b2.dup && evPoints(S.ps.amy) === 10 && Object.keys(sent).length === 2);
  err = ''; try { evBuyCore(e, S, 'amy', 'x', 1, 'tx-000002', now, io); } catch (x) { err = x.message; } ok('超過限購次數：拒絕', /限兌換/.test(err));
  err = ''; S.ps.amy.b.x = 0; try { evBuyCore(e, S, 'amy', 'x', 1, 'tx-000003', now, io); } catch (x) { err = x.message; } ok('點數不足：拒絕', /不足/.test(err));
  var list = evRankList(e, { amy: 9, bob: 12, cat: 9, dan: 0 }, {});
  ok('排行榜排序（同分依帳號、0 分不上榜）', list.length === 3 && list[0].name === 'bob' && list[1].name === 'amy' && list[2].name === 'cat');
  var s1 = evSettleCore(e, S, list, e.end, io), s2 = evSettleCore(e, S, list, e.end, io);
  ok('排行榜結算：寄出名次獎勵', s1.n === 3 && sent[evMid('test', 'rank', 'bob')].rw[0].n === 50);
  ok('排行榜重複結算：不會再寄', s2.already && Object.keys(sent).length === 5);
  var a1 = evAutoCore(e, S, { amy: { login: 3, read: 6 }, bob: { login: 1, read: 0 } }, e.end + 3 * EV_DAY, io), a2 = evAutoCore(e, S, { amy: { login: 3, read: 6 } }, e.end + 3 * EV_DAY, io);
  ok('領獎期結束：只補寄已達標未領的', a1.n === 1 && S.ps.amy.c.b.auto === 1 && !S.ps.bob);
  ok('自動補寄重跑：不會重複', a2.already && Object.keys(sent).length === 6);
  var mid = evMid('test', 't:b', 'amy'), S2 = { ps: {} }; evClaimCore(e, S2, 'amy', 'b', { read: 6 }, now, { mail: function (m) { return !sent[m]; } });
  ok('同一份獎勵的交易編號固定（信件已寄過就不再寄）', !!sent[mid] && S2.ps.amy.c.b.tx === mid);
  err = ''; try { evClean({ title: 'x', start: T0, end: T0 - 1 }); } catch (x) { err = x.message; } ok('時間檢查：結束要晚於開始', /晚於/.test(err));
  return { success: true, ok: steps.every(function (s) { return s.ok; }), steps: steps };
}

/* ---------- 登記動作（和跨站世界一樣：放在這個檔案，不用改主程式） ---------- */
(function () {
  try {
    if (typeof ACTIONS !== 'object' || !ACTIONS) return;
    ACTIONS.evIndex = function (b) { return evIndexAct(b); };
    ACTIONS.evGet = function (b) { return evGetAct(b); };
    ACTIONS.evClaim = function (b) { return evClaimAct(b); };
    ACTIONS.evBuy = function (b) { return evBuyAct(b); };
    ACTIONS.adminEvList = function (b) { return adminEvListAct(b); };
    ACTIONS.adminEvGet = function (b) { return adminEvGetAct(b); };
    ACTIONS.adminEvSave = function (b) { return adminEvSaveAct(b); };
    ACTIONS.adminEvSet = function (b) { return adminEvSetAct(b); };
    ACTIONS.adminEvRun = function (b) { return adminEvRunAct(b); };
  } catch (e) { }
})();
