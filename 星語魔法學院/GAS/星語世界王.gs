/**
 * 星辰世界王討伐戰（2026/12/25）
 * ---------------------------------------------------------------
 * 全服玩家共用世界王生命值；玩家各自挑戰（不需要同時在線），戰鬥在遊戲裡進行，結束後把傷害送回雲端，
 * 雲端檢查戰鬥編號、挑戰次數、回合數、戰鬥時間、傷害上限，再用鎖扣全服生命值。
 *
 * 資料全部存在 Google Drive JSON（不使用試算表），資料夾：星語雲端資料庫 / 系統 / 世界王 /
 *   cfg.json          GM 設定（沒有設定的項目用下面的預設值）
 *   day-YYYYMMDD.json 當天的世界王：生命值、每位玩家的挑戰次數、傷害、戰鬥編號、已領獎勵、戰鬥紀錄、結算結果
 *   players.json      跨日的玩家資料：世界王徽章、兌換紀錄、累計參與／擊倒／最後一擊／總傷害／傷害榜第一（稱號用）
 *   hist.json         每天的摘要（動態生命值用）
 *   檔案都設成只有擁有者看得到，不公開分享。
 *
 * 防作弊（後端）：
 *   - 開戰時雲端扣一次挑戰次數、發一次性的戰鬥編號；重新整理、換裝置都不會多出次數。
 *   - 結算時檢查：戰鬥編號屬於本人且沒有用過、回合數 ≤ 上限、戰鬥時間合理、傷害 ≤ 開戰時世界王生命值、傷害 ≤ GM 設定的單場上限（超過的部分不算，記成可疑）。
 *   - 遊戲無法回報隊伍戰力給雲端驗證（戰鬥在遊戲裡計算），真正杜絕改數值要在雲端重播戰鬥；這裡做的是上限與合理性檢查＋紀錄給 GM 查。
 *   - 扣生命值、最後一擊、結算、發獎都在鎖裡做；每份獎勵都有固定的信件編號（雜湊），重跑也不會重複寄。
 * 獎勵：每日參與、個人傷害里程碑、全服討伐進度、傷害排行、最後一擊；結算後未領的自動寄到星語信箱。世界王徽章記在 players.json，用來在世界王商店兌換。
 * 學習祝福（只在世界王戰鬥有效，每天重置；都用雲端紀錄判斷）：
 *   每日學習「單字練習」已完成 → 攻擊 +5%、「文法練習」→ 生命 +5%、今天讀完 1 篇閱讀 → 回復 +5%、「發音練習」→ 轉珠 +1 秒、
 *   英打世界今天同步 3 次以上 → 轉珠 +1 秒、數學世界今天獲得 20 金幣以上 → 攻擊 +5%、今日學習寶箱已打開（全部完成）→ 挑戰次數 +1。
 *
 * 世界王寶箱（2026/12/25）：
 *   取得：世界王被擊倒時，當天有造成傷害的人各得「星辰寶箱」；當日傷害前 3 名得「龍皇寶箱」；最後一擊得「終焉寶箱」（結算時發，每種每天每人 1 個）。
 *   開箱由雲端擲骰：傳說＝當天世界王的限定角色卡（全服每月限量、有序號、全服廣播）、史詩、稀有、普通；連續沒出史詩以上會保底。
 *   抽到已經有的傳說卡 → 換成龍鱗碎片；龍鱗碎片集滿可兌換指定的世界王角色卡（一樣占用限量序號）。
 *   寶箱、碎片、序號都記在 players.json／season.json，網頁端改不了；開箱結果與兌換都有固定編號，重送不會重複發。
 *
 * 這個檔案要和「星語魔法學院雲端.gs」「星語雲端資料庫.gs」放在同一個 Apps Script 專案。
 */
var WB_EL = ['fire', 'water', 'wood', 'light', 'dark'];
var WB_ELN = { fire: '火', water: '水', wood: '木', light: '光', dark: '暗' };
var WB_DEF = {
  bosses: {
    fire: { name: '焚天龍皇・伊格尼斯', el: 'fire', race: '龍族', hp: 10000000, atk: 6500, cd1: 3, cd: 2, desc: '燃燒符石、火焰吐息、熔岩狂暴' },
    water: { name: '深海神龍・利維亞', el: 'water', race: '龍族', hp: 12000000, atk: 5500, cd1: 4, cd: 3, desc: '冰凍符石、深海結界、潮汐重擊' },
    wood: { name: '森羅古神・蓋亞', el: 'wood', race: '元素族', hp: 15000000, atk: 5000, cd1: 3, cd: 3, desc: '自然再生、藤蔓封鎖、森林護盾' },
    light: { name: '聖日神獸・赫利歐斯', el: 'light', race: '神族', hp: 10000000, atk: 8000, cd1: 2, cd: 2, desc: 'Combo 護盾、聖光審判、神聖封印' },
    dark: { name: '星蝕龍皇・阿斯特洛斯', el: 'dark', race: '龍族', hp: 12000000, atk: 9000, cd1: 3, cd: 2, desc: '暗影珠、生命侵蝕、星蝕狂暴' },
    five: { name: '五行元素帝王', el: '*', race: '元素族', hp: 18000000, atk: 10000, cd1: 3, cd: 2, desc: '每場戰鬥屬性不同、元素吸收、五行共鳴' },
    chaos: { name: '混沌星神・創世之龍', el: '*', race: '神族', hp: 25000000, atk: 12000, cd1: 2, cd: 2, desc: '星界崩壞、全屬性轉換、混沌審判' }
  },
  week: ['chaos', 'fire', 'water', 'wood', 'light', 'dark', 'five'], // 星期日～星期六
  auto: true, dyn: false, coef: 80, open: '16:00', close: '22:00', tries: 3, turns: 15, moveT: 8, minLv: 0, minPw: 3000, recPw: 30000,
  cap: 3000000, rank: true, mail: true, notify: true,
  join: [{ n: 1, rw: [{ k: 'starCoin', n: 1000 }], b: 0 }, { n: 2, rw: [{ k: 'starGem', n: 10 }, { k: 'exp_m', n: 3 }], b: 0 }, { n: 3, rw: [{ k: 'wishTicket', n: 1 }], b: 5 }],
  dmg: [[10000, 500, 5, 2], [50000, 1000, 10, 3], [100000, 2000, 20, 5], [300000, 3000, 30, 10], [500000, 5000, 50, 15], [1000000, 10000, 100, 20], [3000000, 20000, 150, 30], [5000000, 30000, 200, 50]], // 傷害, 金幣, 星鑽, 徽章
  srv: [{ p: 25, rw: [{ k: 'starCoin', n: 2000 }] }, { p: 50, rw: [{ k: 'starGem', n: 30 }] }, { p: 75, rw: [{ k: 'wishTicket', n: 2 }] }, { p: 100, rw: [{ k: 'wishTicket', n: 5 }] }],
  rankRw: [[1, 1, 20000, 200, 5, 30], [2, 2, 15000, 150, 3, 25], [3, 3, 10000, 100, 2, 20], [4, 10, 5000, 50, 1, 10], [11, 30, 2000, 30, 0, 5], [31, 9999, 1000, 10, 0, 2]], // 名次從, 到, 金幣, 星鑽, 星願券, 徽章
  last: 10,
  chest: { star: [3, 30, 150], dragon: [10, 60, 250], end: [30, 100, 300], cap: 30, pity: 40, dup: 50, exch: 100 }, // 寶箱機率（千分比：傳說、史詩、稀有，其餘普通）、每月全服限量、保底次數、重複換碎片、兌換所需碎片
  shop: [
    { id: 'expl', name: '經驗書（大）×3', rw: [{ k: 'exp_l', n: 3 }], cost: 10, lim: 10, per: 'week' },
    { id: 'coin', name: '金幣 ×10,000', rw: [{ k: 'starCoin', n: 10000 }], cost: 15, lim: 5, per: 'week' },
    { id: 'gem', name: '星鑽 ×50', rw: [{ k: 'starGem', n: 50 }], cost: 20, lim: 5, per: 'week' },
    { id: 'tix', name: '星願券 ×1', rw: [{ k: 'wishTicket', n: 1 }], cost: 25, lim: 10, per: 'week' },
    { id: 'mat', name: '屬性素材任選 ×10', pick: 'mat', n: 10, cost: 30, lim: 5, per: 'week' },
    { id: 'heart', name: '元素之心任選 ×1', pick: 'eh', n: 1, cost: 60, lim: 3, per: 'week' },
    { id: 'title', name: '世界王限定稱號「星辰討伐王」', title: 'wb_rule', cost: 500, lim: 1, per: 'ever' }
  ]
};
var WB_CARD = { fire: 901, water: 902, wood: 903, light: 904, dark: 905, five: 906, chaos: 907 }; // 世界王限定角色卡編號（和 cardgame.js 的 WB_CARD_TABLE 一致）
var WB_BOX = { star: '星辰寶箱', dragon: '龍皇寶箱', end: '終焉寶箱' };
var WB_TITLES = { wb_c7: ['wbc', 7], wb_j10: ['wbj', 10], wb_j50: ['wbj', 50], wb_k30: ['wbk', 30], wb_l10: ['wbl', 10], wb_d1e8: ['wbd', 100000000], wb_t20: ['wbt', 20] };
var WB_MEM = {};

/* ---------- Drive JSON ---------- */
function wbDir() {
  if (WB_MEM.dir) return WB_MEM.dir;
  var p = dsProps(), id = p.getProperty('WB_DIR'), f = null;
  if (id) { for (var i = 0; i < 3 && !f; i++) { try { f = DriveApp.getFolderById(id); if (f.isTrashed()) f.setTrashed(false); } catch (e) { f = null; if (i < 2) Utilities.sleep(400 * (i + 1)); } } }
  if (!f) { f = dsPrivate(subFolder(dsFolder('SYS', true), '世界王')); p.setProperty('WB_DIR', f.getId()); }
  return (WB_MEM.dir = f);
}
function wbFile(name, make) {
  var p = dsProps(), k = 'WBF_' + name, id = p.getProperty(k), f = null;
  if (id) { for (var i = 0; i < 3 && !f; i++) { try { f = DriveApp.getFileById(id); if (f.isTrashed()) f.setTrashed(false); } catch (e) { f = null; if (i < 2) Utilities.sleep(300 * (i + 1)); } } }
  if (!f) { var it = wbDir().getFilesByName(name + '.json'); if (it.hasNext()) f = it.next(); else if (make) f = dsPrivate(wbDir().createFile(name + '.json', '{}', 'application/json')); if (f) p.setProperty(k, f.getId()); }
  return f;
}
function wbRead(name, fresh) {
  if (!fresh && WB_MEM['j:' + name] !== undefined) return WB_MEM['j:' + name];
  var c = !fresh ? dsCacheGet('wb_' + name) : null, o = c ? parse(c) : null;
  if (!o) { var f = wbFile(name, false); o = f ? parse(f.getBlob().getDataAsString('UTF-8')) : null; if (o && !fresh) dsCachePut('wb_' + name, JSON.stringify(o)); }
  return (WB_MEM['j:' + name] = o && typeof o === 'object' ? o : null);
}
function wbWrite(name, o) { if (/^day-/.test(name) && name === 'day-' + wbDay()) try { if (typeof fbWb === 'function') fbWb(o); } catch (e) { } // 即時層：今天的世界王快照
  var s = JSON.stringify(o); wbFile(name, true).setContent(s); WB_MEM['j:' + name] = o; if (s.length < 95000) dsCachePut('wb_' + name, s); else dsCacheDel('wb_' + name); }

/* ---------- 設定 ---------- */
function wbCfg() {
  if (WB_MEM.cfg) return WB_MEM.cfg;
  var o = JSON.parse(JSON.stringify(WB_DEF)), g = wbRead('cfg') || {};
  Object.keys(g).forEach(function (k) { if (k === 'bosses') Object.keys(g.bosses || {}).forEach(function (b) { if (o.bosses[b]) Object.keys(g.bosses[b]).forEach(function (x) { o.bosses[b][x] = g.bosses[b][x]; }); }); else o[k] = g[k]; });
  return (WB_MEM.cfg = o);
}
function wbNum(v, lo, hi, d) { v = Math.round(+v); return isFinite(v) && v >= lo && v <= hi ? v : d; }
function wbTime(s, d) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || '')) ? String(s) : d; }
function wbCleanCfg(x) { // GM 存設定：檢查每一個欄位
  x = x || {}; var D = WB_DEF, o = { bosses: {} };
  Object.keys(D.bosses).forEach(function (k) {
    var a = (x.bosses || {})[k] || {}, b = D.bosses[k];
    o.bosses[k] = { name: cleanTxt(a.name || b.name, 20).trim() || b.name, el: b.el, race: b.race, hp: wbNum(a.hp, 10000, 1e9, b.hp), atk: wbNum(a.atk, 1, 1e6, b.atk), cd1: wbNum(a.cd1, 1, 9, b.cd1), cd: wbNum(a.cd, 1, 9, b.cd), desc: cleanTxt(a.desc || b.desc, 60), art: /^(assets\/|https:\/\/)[^\s"'<>()]{1,300}$/.test(String(a.art || '')) ? String(a.art) : '' };
  });
  o.week = (Array.isArray(x.week) && x.week.length === 7 ? x.week : D.week).map(function (k, i) { return D.bosses[k] ? k : D.week[i]; });
  o.auto = x.auto !== false; o.dyn = !!x.dyn; o.coef = wbNum(x.coef, 10, 200, D.coef);
  o.open = wbTime(x.open, D.open); o.close = wbTime(x.close, D.close); if (o.close <= o.open) throw new Error('結束時間要晚於開放時間');
  o.tries = wbNum(x.tries, 1, 10, D.tries); o.turns = wbNum(x.turns, 5, 50, D.turns); o.moveT = wbNum(x.moveT, 4, 20, D.moveT);
  o.minLv = wbNum(x.minLv, 0, 999, D.minLv); o.minPw = wbNum(x.minPw, 0, 1e8, D.minPw); o.recPw = wbNum(x.recPw, 0, 1e9, D.recPw);
  o.cap = wbNum(x.cap, 1000, 1e9, D.cap); o.rank = x.rank !== false; o.mail = x.mail !== false; o.notify = x.notify !== false; o.last = wbNum(x.last, 0, 1000, D.last);
  var rw = function (L) { return cleanRw(L || []); };
  o.join = (Array.isArray(x.join) ? x.join : D.join).slice(0, 5).map(function (j, i) { return { n: wbNum(j.n, 1, 10, i + 1), rw: rw(j.rw), b: wbNum(j.b, 0, 1000, 0) }; });
  o.dmg = (Array.isArray(x.dmg) ? x.dmg : D.dmg).slice(0, 12).map(function (r) { return [wbNum(r[0], 1, 1e10, 10000), wbNum(r[1], 0, 1e6, 0), wbNum(r[2], 0, 1e5, 0), wbNum(r[3], 0, 1000, 0)]; }).sort(function (a, b) { return a[0] - b[0]; });
  o.srv = (Array.isArray(x.srv) ? x.srv : D.srv).slice(0, 6).map(function (s) { return { p: wbNum(s.p, 1, 100, 100), rw: rw(s.rw) }; }).sort(function (a, b) { return a.p - b.p; });
  o.rankRw = (Array.isArray(x.rankRw) ? x.rankRw : D.rankRw).slice(0, 10).map(function (r) { var a = wbNum(r[0], 1, 9999, 1); return [a, wbNum(r[1], a, 9999, a), wbNum(r[2], 0, 1e6, 0), wbNum(r[3], 0, 1e5, 0), wbNum(r[4], 0, 100, 0), wbNum(r[5], 0, 1000, 0)]; });
  var ch = x.chest || {}, dc = D.chest, pr = function (a, d, nm) { a = Array.isArray(a) ? a : d; var r = [wbNum(a[0], 0, 1000, d[0]), wbNum(a[1], 0, 1000, d[1]), wbNum(a[2], 0, 1000, d[2])]; if (r[0] + r[1] + r[2] > 1000) throw new Error(nm + '的機率加起來不能超過 100%'); return r; };
  o.chest = { star: pr(ch.star, dc.star, '星辰寶箱'), dragon: pr(ch.dragon, dc.dragon, '龍皇寶箱'), end: pr(ch.end, dc.end, '終焉寶箱'), cap: wbNum(ch.cap, 0, 9999, dc.cap), pity: wbNum(ch.pity, 0, 999, dc.pity), dup: wbNum(ch.dup, 0, 1000, dc.dup), exch: wbNum(ch.exch, 1, 100000, dc.exch) };
  o.shop = (Array.isArray(x.shop) ? x.shop : D.shop).slice(0, 20).map(function (s, i) {
    var it = { id: /^[a-z0-9]{1,12}$/.test(String(s.id || '')) ? String(s.id) : 's' + (i + 1), name: cleanTxt(s.name, 30).trim() || '商品 ' + (i + 1), cost: wbNum(s.cost, 1, 100000, 10), lim: wbNum(s.lim, 0, 999, 1), per: s.per === 'ever' ? 'ever' : 'week' };
    if (s.pick === 'mat' || s.pick === 'eh') { it.pick = s.pick; it.n = wbNum(s.n, 1, 999, 1); }
    else if (WB_TITLES[s.title] || s.title === 'wb_rule') it.title = String(s.title);
    else { it.rw = rw(s.rw); if (!it.rw.length) throw new Error('商品「' + it.name + '」沒有設定內容'); }
    return it;
  });
  return o;
}

/* ---------- 時間（台灣時間） ---------- */
function wbDay(t) { return Utilities.formatDate(new Date(t || Date.now()), 'Asia/Taipei', 'yyyyMMdd'); }
function wbHm(t) { return Utilities.formatDate(new Date(t || Date.now()), 'Asia/Taipei', 'HH:mm'); }
function wbDow(t) { return +Utilities.formatDate(new Date(t || Date.now()), 'Asia/Taipei', 'u') % 7; } // 0＝星期日
function wbWeek(t) { return Utilities.formatDate(new Date(t || Date.now()), 'Asia/Taipei', "YYYY'-W'ww"); }
function wbSeason(t) { return Utilities.formatDate(new Date(t || Date.now()), 'Asia/Taipei', 'yyyy-MM'); } // 傳說卡限量以「月」為一季
function wbAt(day, hm) { return Date.parse(day.slice(0, 4) + '-' + day.slice(4, 6) + '-' + day.slice(6) + 'T' + hm + ':00+08:00'); }

/* ---------- 純規則（自我測試也用） ---------- */
function wbPhase(hp, hp0) { var g = hp0 > 0 ? hp / hp0 : 0; return g > .75 ? 1 : g > .5 ? 2 : g > .25 ? 3 : g > .1 ? 4 : 5; }
var WB_PH = [null, ['第一階段', '普通攻擊'], ['第二階段', '屬性技能（每 4 回合）'], ['第三階段', '星蝕結界：需要 5 Combo 才能造成完整傷害'], ['第四階段', '龍皇狂怒：攻擊 ×1.3'], ['最終階段', '星界崩壞：攻擊 ×1.5、毀滅重擊（提前一回合預告）']];
/** 開戰時鎖定的世界王數值（戰鬥中不會因為別人扣血而改變） */
function wbBattleBoss(B, ph, el) {
  var cd = ph === 1 ? B.cd + 1 : ph === 5 ? Math.max(1, B.cd - 1) : B.cd;
  return { name: B.name, el: el, art: B.art || '', atk: Math.round(B.atk * (ph === 5 ? 1.5 : ph === 4 ? 1.3 : 1)), cd1: B.cd1, cd: cd, sk: ph >= 5 ? 'smash' : ph >= 2 ? el : '', scd: ph >= 5 ? 3 : ph >= 2 ? 4 : 0, sh: ph >= 3 ? 5 : 0, ph: ph };
}
function wbBless(L) { // 學習祝福：L = { word, grammar, read, pron, type, math, chest }
  return { atkX: 1 + (L.word ? .05 : 0) + (L.math ? .05 : 0), hpX: L.grammar ? 1.05 : 1, recX: L.read ? 1.05 : 1, time: (L.pron ? 1 : 0) + (L.type ? 1 : 0), extra: L.chest ? 1 : 0 };
}
function wbClamp(dmg, cap, hpStart, hpNow) { // 回傳 [算進去的傷害, 是否超過上限]
  dmg = Math.max(0, Math.floor(+dmg || 0)); var over = dmg > cap; dmg = Math.min(dmg, cap, hpStart);
  return [Math.max(0, Math.min(dmg, hpNow)), over];
}
function wbRankList(players) { return Object.keys(players).filter(function (n) { return players[n].dmg > 0; }).sort(function (a, b) { return players[b].dmg - players[a].dmg || (a < b ? -1 : 1); }).map(function (n, i) { return { r: i + 1, name: n, cn: players[n].cn || '', cls: players[n].cls || '', dmg: players[n].dmg, n: players[n].n || 0 }; }); }
function wbRankRw(C, r) { var t = (C.rankRw || []).filter(function (x) { return r >= x[0] && r <= x[1]; })[0]; return t ? { rw: wbRw3(t[2], t[3], t[4]), b: t[5] } : null; }
function wbRw3(coin, gem, tix) { var o = []; if (coin) o.push({ k: 'starCoin', n: coin }); if (gem) o.push({ k: 'starGem', n: gem }); if (tix) o.push({ k: 'wishTicket', n: tix }); return o; }
function wbMid(day, key, name) { return 'wb' + hash('wb-mail', day + '|' + key + '|' + name).slice(0, 18); }
/** 一份獎勵（每日參與、傷害里程碑、全服進度、排名、最後一擊）：同一個 key 只發一次 */
function wbGive(S, P, name, key, title, body, rw, badge, io) {
  var me = S.players[name] = S.players[name] || { t: 0, n: 0, dmg: 0 }; me.c = me.c || {};
  if (me.c[key]) return false;
  if (rw && rw.length) io.mail(wbMid(S.day, key, name), name, title, body, rw);
  if (badge) { var pp = P[name] = P[name] || {}; pp.badge = (pp.badge || 0) + badge; }
  me.c[key] = Date.now();
  return true;
}
/** 這位玩家目前可以領的獎勵（key → [標題, 獎勵, 徽章]） */
function wbEarned(S, C, name) {
  var me = S.players[name] || { t: 0, n: 0, dmg: 0 }, out = {};
  (C.join || []).forEach(function (j, i) { if ((me.n || 0) >= j.n) out['j' + i] = ['每日參與：完成第 ' + j.n + ' 次討伐', j.rw, j.b]; });
  (C.dmg || []).forEach(function (d, i) { if ((me.dmg || 0) >= d[0]) out['d' + i] = ['個人傷害 ' + d[0].toLocaleString() + '', wbRw3(d[1], d[2], 0), d[3]]; });
  if ((me.n || 0) >= 1) { var pct = S.hp0 ? (S.hp0 - S.hp) / S.hp0 * 100 : 0; (C.srv || []).forEach(function (s, i) { if (pct >= s.p - 1e-9) out['s' + i] = ['全服討伐進度 ' + s.p + '%', s.rw, 0]; }); }
  return out;
}
/** 結算（鎖裡呼叫）：排名獎勵、最後一擊統計、自動寄出未領獎勵。同一天只結算一次 */
function wbSettleCore(S, P, C, now, io) {
  if (S.settled) return { already: true };
  var L = wbRankList(S.players), n = 0, auto = 0;
  if (C.rank) L.forEach(function (x) {
    var t = wbRankRw(C, x.r); if (!t) return;
    if (wbGive(S, P, x.name, 'r', '🏆 世界王傷害排行獎勵：第 ' + x.r + ' 名', '恭喜你在今天的世界王「' + S.boss.name + '」討伐中排名第 ' + x.r + ' 名（傷害 ' + x.dmg + '）！', t.rw, t.b, io)) n++;
  });
  Object.keys(S.players).forEach(function (name) {
    var me = S.players[name]; if (!(me.n > 0)) return;
    var pp = P[name] = P[name] || {}; pp.st = pp.st || {};
    if (S.st === 'dead' && me.dmg > 0) pp.st.k = (pp.st.k || 0) + 1;
    if (L[0] && L[0].name === name) pp.st.t = (pp.st.t || 0) + 1;
    if (C.mail) { var E = wbEarned(S, C, name); Object.keys(E).forEach(function (k) { if (wbGive(S, P, name, k, '📮 世界王獎勵補寄：' + E[k][0], '今天的世界王討伐已經結算，你已達成但還沒領的獎勵寄給你。', E[k][1], E[k][2], io)) auto++; }); }
  });
  var kk = S.key || '', bx = 0; // 世界王寶箱：擊倒時全員星辰寶箱、前 3 名龍皇寶箱、最後一擊終焉寶箱
  if (S.st === 'dead') Object.keys(S.players).forEach(function (name) { var me = S.players[name]; if (me.n > 0 && me.dmg > 0 && wbBoxGive(S, P, name, 'star', kk)) bx++; });
  L.slice(0, 3).forEach(function (x) { if (wbBoxGive(S, P, x.name, 'dragon', kk)) bx++; });
  if (S.st === 'dead' && S.killer && wbBoxGive(S, P, S.killer, 'end', kk)) bx++;
  S.settled = { at: now, n: n, auto: auto, box: bx, top: L.slice(0, 30) };
  return S.settled;
}

/* ---------- 世界王寶箱 ---------- */
function wbBoxGive(S, P, name, t, k) { // 同一天、同一種寶箱，每人只發一次
  var me = S.players[name] = S.players[name] || { t: 0, n: 0, dmg: 0 }; me.c = me.c || {};
  if (me.c['x' + t]) return false;
  var pp = P[name] = P[name] || {}; pp.box = pp.box || [];
  pp.box.push({ id: 'bx' + hash('wb-box', S.day + '|' + t + '|' + name).slice(0, 14), t: t, k: k, day: S.day });
  if (pp.box.length > 200) pp.box = pp.box.slice(-200);
  me.c['x' + t] = Date.now(); return true;
}
function wbBoxRoll(C, t, pity, r) { // r：0～1 的亂數 → leg 傳說／epic 史詩／rare 稀有／com 普通
  var ch = C.chest || WB_DEF.chest, p = ch[t] || [0, 0, 0], x = r * 1000;
  var res = x < p[0] ? 'leg' : x < p[0] + p[1] ? 'epic' : x < p[0] + p[1] + p[2] ? 'rare' : 'com';
  if (ch.pity && (res === 'rare' || res === 'com') && pity + 1 >= ch.pity) res = 'epic'; // 保底：連續 pity 個沒出史詩以上，這一個必出史詩
  return res;
}
function wbBoxLoot(res, el, r) { // 非傳說的內容：信件獎勵＋龍鱗碎片＋世界王徽章
  if (res === 'epic') return { rw: [{ k: 'eh_' + el, n: 1 }, { k: 'wishTicket', n: 1 }], shard: 30, badge: 10 };
  if (res === 'rare') return { rw: [{ k: 'es_' + el, n: 3 }, { k: 'exp_l', n: 1 }], shard: 10, badge: 5 };
  return { rw: [{ k: 'exp_l', n: 1 }], shard: 2, badge: 5 + Math.floor(r * 11) };
}
function wbLegGive(C, P, SN, name, cn, k, now, by, io) { // 發一張傳說卡：占用本季限量序號、寄卡、全服廣播
  var pp = P[name], no = SN.n = (SN.n || 0) + 1, B = C.bosses[k] || {};
  pp.leg = pp.leg || []; pp.leg.push({ k: k, no: no, s: SN.s, at: now, by: by });
  SN.list = (SN.list || []).concat([{ no: no, k: k, cn: cn, at: now, by: by }]).slice(-200);
  io.mail('wb' + hash('wb-leg', SN.s + '|' + no + '|' + name).slice(0, 18), name, '🌈 傳說！世界王限定角色卡 No.' + ('00' + no).slice(-3), '恭喜你獲得世界王限定角色卡「' + (B.name || k) + '」！這是 ' + SN.s + ' 全服第 ' + no + ' 張傳說卡（本季限量 ' + ((C.chest || {}).cap || '∞') + ' 張）。', [{ k: 'card:' + WB_CARD[k], n: 1 }]);
  io.bc('🌈 傳說降臨！', '恭喜 ' + (cn || '冒險者') + (by === 'exch' ? ' 用龍鱗碎片兌換到' : ' 從世界王寶箱獲得') + '【' + (B.name || k) + '】！（' + SN.s + ' 全服第 ' + no + ' 張）');
  return no;
}
function wbBoxOpenCore(C, P, SN, name, cn, id, now, rnd, io) {
  var pp = P[name] = P[name] || {}, ch = C.chest || WB_DEF.chest; pp.opened = pp.opened || {};
  if (pp.opened[id]) return Object.assign({ dup: true }, pp.opened[id]);
  var box = pp.box || [], i = box.map(function (x) { return x.id; }).indexOf(id); if (i < 0) throw new Error('找不到這個寶箱（可能已經開過了）');
  var bx = box[i], k = WB_CARD[bx.k] ? bx.k : 'dark', B = C.bosses[k] || {}, el = WB_EL.indexOf(B.el) >= 0 ? B.el : WB_EL[Math.floor(rnd() * 5) % 5];
  var res = wbBoxRoll(C, bx.t, pp.pity || 0, rnd()), out = { id: id, t: bx.t, k: k, res: res, rw: [], shard: 0, badge: 0 };
  if (res === 'leg') {
    if ((pp.leg || []).some(function (x) { return x.k === k; })) { out.dupCard = true; out.shard = ch.dup; }
    else if (ch.cap && (SN.n || 0) >= ch.cap) { out.soldOut = true; res = out.res = 'epic'; }
    else { out.no = wbLegGive(C, P, SN, name, cn, k, now, 'box', io); out.card = WB_CARD[k]; }
  }
  if (res !== 'leg') {
    var L = wbBoxLoot(res, el, rnd()); out.rw = L.rw; out.shard = L.shard; out.badge = L.badge;
    io.mail('wb' + hash('wb-box', id + '|' + name).slice(0, 18), name, '🎁 ' + WB_BOX[bx.t] + '：' + ({ epic: '史詩', rare: '稀有', com: '普通' })[res] + '獎勵', '你打開了' + WB_BOX[bx.t] + '（' + (B.name || '世界王') + '），獲得以下獎勵。', L.rw);
  }
  pp.shard = (pp.shard || 0) + out.shard; if (out.badge) pp.badge = (pp.badge || 0) + out.badge;
  pp.pity = res === 'leg' || res === 'epic' ? 0 : (pp.pity || 0) + 1;
  box.splice(i, 1); pp.box = box;
  pp.opened[id] = out; var ks = Object.keys(pp.opened); if (ks.length > 80) ks.slice(0, ks.length - 80).forEach(function (x) { delete pp.opened[x]; });
  pp.st = pp.st || {}; pp.st.bx = (pp.st.bx || 0) + 1;
  return out;
}
function wbExchCore(C, P, SN, name, cn, k, tx, now, io) { // 龍鱗碎片兌換指定的世界王角色卡
  if (!WB_CARD[k]) throw new Error('沒有這張角色卡');
  if (!/^[\w-]{6,64}$/.test(tx)) throw new Error('交易編號不對');
  var pp = P[name] = P[name] || {}, ch = C.chest || WB_DEF.chest; pp.tx = pp.tx || {};
  if (pp.tx[tx]) return Object.assign({ dup: true }, pp.tx[tx]);
  if ((pp.leg || []).some(function (x) { return x.k === k; })) throw new Error('你已經擁有這張角色卡了');
  if ((pp.shard || 0) < ch.exch) throw new Error('龍鱗碎片不足（需要 ' + ch.exch + '，目前 ' + (pp.shard || 0) + '）');
  if (ch.cap && (SN.n || 0) >= ch.cap) throw new Error('本月的傳說角色卡已經全部發完了，下個月再來兌換吧！');
  pp.shard -= ch.exch;
  var no = wbLegGive(C, P, SN, name, cn, k, now, 'exch', io), res = { k: k, no: no, card: WB_CARD[k], shard: pp.shard };
  pp.tx[tx] = res; return res;
}
function wbSeasonGet(now, fresh) { var SN = wbRead('season', fresh) || {}, sk = wbSeason(now); return SN.s === sk ? SN : { s: sk, n: 0, list: [] }; }
function wbBoxPub(C, pp, SN) {
  var ch = C.chest || WB_DEF.chest, nm = {}; Object.keys(WB_CARD).forEach(function (k) { nm[k] = (C.bosses[k] || {}).name || k; });
  return { list: (pp.box || []).slice(-100), shard: pp.shard || 0, pity: pp.pity || 0, need: ch.pity, leg: pp.leg || [], exch: ch.exch, dup: ch.dup,
    rates: { star: ch.star, dragon: ch.dragon, end: ch.end }, season: { s: SN.s, n: SN.n || 0, cap: ch.cap }, cards: WB_CARD, names: nm,
    recent: (SN.list || []).slice(-8).reverse().map(function (x) { return { no: x.no, k: x.k, cn: x.cn || '冒險者', by: x.by }; }) };
}
function wbBoxAct(b) {
  var u = auth(b), op = String(b.op || '');
  if (PERMS[u.role]) throw new Error('管理員帳號不能開寶箱或兌換');
  return withLock(function () {
    var now = Date.now(), C = wbCfg(), P = wbRead('players', true) || {}, SN = wbSeasonGet(now, true), fu = findUser(u.name), cn = fu ? String(sheet('user').getRange(fu.row, 8).getValue() || '') : '';
    var r = op === 'open' ? wbBoxOpenCore(C, P, SN, u.name, cn, String(b.id || ''), now, Math.random, WB_IO) : op === 'exch' ? wbExchCore(C, P, SN, u.name, cn, String(b.k || ''), String(b.txid || ''), now, WB_IO) : null;
    if (!r) throw new Error('不認得的操作');
    wbWrite('players', P); if (r.no && !r.dup) wbWrite('season', SN);
    if (r.no && !r.dup) try { ttAuto(u.name, u.role); } catch (e) { }
    r.box = wbBoxPub(C, P[u.name] || {}, SN); r.badge = Math.max(0, ((P[u.name] || {}).badge || 0) - ((P[u.name] || {}).sp || 0));
    return Object.assign({ success: true }, r);
  });
}

/* ---------- 當天的世界王 ---------- */
function wbBossFor(C, day) { var k = C.week[wbDow(wbAt(day, '12:00'))]; return { key: k, def: C.bosses[k] }; }
function wbHist() { return wbRead('hist') || {}; }
function wbDynHp(C, B) { // 近 7 天：平均參與人數 × 每場平均傷害 × 每人挑戰次數 × 係數
  var H = wbHist(), ks = Object.keys(H).sort().slice(-7), pl = 0, bt = 0, dm = 0;
  ks.forEach(function (k) { pl += H[k].players || 0; bt += H[k].battles || 0; dm += H[k].dmg || 0; });
  if (!ks.length || !bt) return B.hp;
  return Math.max(100000, Math.round(pl / ks.length * (dm / bt) * C.tries * C.coef / 100 / 1000) * 1000);
}
function wbNewDay(C, day, key, hp, open, close) {
  var b = key ? { key: key, def: C.bosses[key] } : wbBossFor(C, day);
  var h = hp || (C.dyn ? wbDynHp(C, b.def) : b.def.hp);
  return { day: day, key: b.key, boss: { name: b.def.name, el: b.def.el, race: b.def.race, atk: b.def.atk, cd1: b.def.cd1, cd: b.def.cd, desc: b.def.desc, art: b.def.art || '' },
    hp0: h, hp: h, open: open || C.open, close: close || C.close, st: 'open', players: {}, logs: [], seq: 0, killer: '', killAt: 0, settled: null, nt: {}, made: Date.now() };
}
function wbToday(make) { // 讀今天的世界王；make＝沒有就建立（鎖裡呼叫）
  var C = wbCfg(), day = wbDay(), S = wbRead('day-' + day, make);
  if (!S && make && C.auto) { S = wbNewDay(C, day); wbWrite('day-' + day, S); }
  return S;
}
function wbStatus(S, now) { // soon 還沒開放、open 開放中、paused 暫停、dead 已擊倒、over 時間結束
  if (!S) return 'none';
  if (S.st === 'dead') return 'dead';
  var t0 = wbAt(S.day, S.open), t1 = wbAt(S.day, S.close);
  if (now >= t1 || S.st === 'over') return 'over';
  if (S.st === 'paused') return 'paused';
  return now < t0 ? 'soon' : 'open';
}
var WB_IO = { mail: function (mid, to, title, body, rw) {
  if (!rw || !rw.length) return false;
  if (!WB_MEM.mids) { var o = {}, sh = sheet('mail'), last = sh.getLastRow(); if (last > 1) sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { o[String(r[0])] = 1; }); WB_MEM.mids = o; }
  if (WB_MEM.mids[mid]) return false;
  mailAdd([mid, to, safe(title), safe(body), JSON.stringify(rw), '', new Date(), '世界王']); WB_MEM.mids[mid] = 1; return true;
}, bc: function (title, body) { try { bcAuto('boss', '系統', '世界王', title, body, 'gold'); } catch (e) { } } };
function wbNotify(S, key, title, body) { // 全服通知（每種只發一次）
  var C = wbCfg(); S.nt = S.nt || {}; if (!C.notify || S.nt[key]) return; S.nt[key] = Date.now();
  try { bcAuto('boss', '系統', '世界王', title, body, key === 'dead' ? 'gold' : 'purple'); } catch (e) { }
}

/* ---------- 學習祝福（雲端紀錄） ---------- */
function wbLearn(name) {
  var key = 'wbl_' + wbDay() + '_' + hash('n', name).slice(0, 16), c = dsCacheGet(key); if (c) return parse(c);
  var day = ldDay(), r = ldRow(name, day), got = r ? r.claimed : [], L = { word: got.indexOf('word') >= 0, grammar: got.indexOf('grammar') >= 0, pron: got.indexOf('pron') >= 0, chest: got.indexOf('chest') >= 0, read: false, type: false, math: false };
  var d0 = wbAt(wbDay(), '00:00'), ty = 0, ma = 0;
  try { rows('rlog').forEach(function (x) { if (String(x[1]) === name && dmTime(x[0]) >= d0) L.read = true; }); } catch (e) { }
  try { rows('ledg').forEach(function (x) { if (String(x[1]) !== name || String(x[2]) !== 'starCoin' || !(+x[3] > 0) || dmTime(x[0]) < d0) return; if (String(x[4]) === '英打世界') ty++; else if (String(x[4]) === '數學世界') ma += +x[3]; }); } catch (e) { }
  L.type = ty >= 3; L.math = ma >= 20;
  try { var cc = dsCache(); if (cc) cc.put(key, JSON.stringify(L), 180); } catch (e) { }
  return L;
}
function wbTitleBonus(name) { // 世界王稱號：每個 +1%，最多 +3%（只在世界王戰鬥有效）
  try { var mine = ttRowsOf(name).filter(function (r) { return r.st === '有效' && (WB_TITLES[r.id] || r.id === 'wb_rule'); }); return Math.min(3, mine.length) / 100; } catch (e) { return 0; }
}

/* ---------- 玩家動作 ---------- */
function wbPub(S, name, now) {
  var C = wbCfg(), st = wbStatus(S, now), me = (S && S.players[name]) || { t: 0, n: 0, dmg: 0, c: {} }, L = S ? wbRankList(S.players) : [], mine = L.filter(function (x) { return x.name === name; })[0];
  var E = S ? wbEarned(S, C, name) : {};
  return { st: st, day: S ? S.day : wbDay(), boss: S ? S.boss : null, hp: S ? S.hp : 0, hp0: S ? S.hp0 : 0, ph: S ? wbPhase(S.hp, S.hp0) : 1, phases: WB_PH,
    open: S ? S.open : C.open, close: S ? S.close : C.close, openAt: S ? wbAt(S.day, S.open) : 0, closeAt: S ? wbAt(S.day, S.close) : 0,
    me: { t: me.t || 0, n: me.n || 0, dmg: me.dmg || 0, r: mine ? mine.r : 0, c: me.c || {} }, participants: L.length,
    board: L.slice(0, 20).map(function (x) { return { r: x.r, cn: x.cn || '冒險者', cls: x.cls, dmg: x.dmg, me: x.name === name }; }),
    killer: S && S.killer ? ((S.players[S.killer] || {}).cn || '冒險者') : '', earned: Object.keys(E).map(function (k) { return { k: k, t: E[k][0], rw: E[k][1], b: E[k][2], got: !!(me.c || {})[k] }; }),
    settled: !!(S && S.settled) };
}
function wbInfoAct(b) {
  var u = auth(b), now = Date.now(), C = wbCfg(), S = wbRead('day-' + wbDay());
  if (!S && C.auto) S = withLock(function () { return wbToday(true); });
  var P = wbRead('players') || {}, pp = P[u.name] || {}, staff = !!PERMS[u.role], L = staff ? {} : wbLearn(u.name), B = wbBless(L), ro = rankFind(u.name);
  var out = wbPub(S, u.name, now);
  out.success = true; out.now = now; out.staff = staff; out.lv = ro ? ro.lv || 1 : 1;
  out.rule = { tries: C.tries + B.extra, turns: C.turns, moveT: C.moveT, minLv: C.minLv, minPw: C.minPw, recPw: C.recPw, cap: C.cap };
  out.learn = L; out.bless = B; out.tb = staff ? 0 : wbTitleBonus(u.name);
  out.badge = Math.max(0, (pp.badge || 0) - (pp.sp || 0)); out.stats = pp.st || {};
  var wk = wbWeek(now); out.shop = C.shop.map(function (s) { var used = s.per === 'ever' ? ((pp.ever || {})[s.id] || 0) : (((pp.wk || {})[wk] || {})[s.id] || 0); return { id: s.id, name: s.name, cost: s.cost, lim: s.lim, per: s.per, used: used, pick: s.pick || '', rw: s.rw || [], title: s.title || '' }; });
  out.titles = Object.keys(WB_TITLES).map(function (id) { var c = WB_TITLES[id]; return { id: id, cond: c[0], need: c[1], v: wbMeasure(c[0], u.name) }; });
  out.week = C.week.map(function (k) { var x = C.bosses[k]; return { key: k, name: x.name, el: x.el, race: x.race, desc: x.desc }; });
  out.box = staff ? wbBoxPub(C, {}, wbSeasonGet(now)) : wbBoxPub(C, pp, wbSeasonGet(now));
  out.joinRw = C.join; out.dmgRw = C.dmg; out.srvRw = C.srv; out.rankRw = C.rankRw; out.lastRw = C.last;
  return out;
}
function wbStartAct(b) {
  var u = auth(b);
  if (PERMS[u.role]) throw new Error('管理員帳號只能觀看，不能參加世界王討伐');
  return withLock(function () {
    var now = Date.now(), C = wbCfg(), S = wbToday(true); if (!S) throw new Error('今天沒有世界王');
    var st = wbStatus(S, now);
    if (st === 'soon') throw new Error('世界王 ' + S.open + ' 才開放討伐');
    if (st === 'over') throw new Error('今天的討伐時間已經結束');
    if (st === 'dead') throw new Error('世界王已經被擊倒了！');
    if (st === 'paused') throw new Error('世界王討伐暫停中，請稍後再試');
    var ro = rankFind(u.name), lv = ro ? ro.lv || 1 : 1; if (lv < C.minLv) throw new Error('需要等級 ' + C.minLv + ' 才能參加（目前 ' + lv + '）');
    var L = wbLearn(u.name), B = wbBless(L), me = S.players[u.name] = S.players[u.name] || { t: 0, n: 0, dmg: 0, c: {} };
    var fu = findUser(u.name); me.cn = fu ? String(sheet('user').getRange(fu.row, 8).getValue() || '') : ''; me.cls = socClass(u.name) || '';
    if (me.t >= C.tries + B.extra) throw new Error('今天的挑戰次數用完了（' + me.t + ' / ' + (C.tries + B.extra) + '）');
    me.t++; S.seq = (S.seq || 0) + 1;
    var ph = wbPhase(S.hp, S.hp0), el = S.boss.el === '*' ? WB_EL[(S.seq + S.day.charCodeAt(7)) % 5] : S.boss.el, bb = wbBattleBoss(S.boss, ph, el), tb = wbTitleBonus(u.name);
    var id = 'wb' + uid().replace(/-/g, '').slice(0, 12);
    me.bt = me.bt || {}; me.bt[id] = { at: now, hp: S.hp, ph: ph, el: el };
    var ks = Object.keys(me.bt); if (ks.length > 6) ks.slice(0, ks.length - 6).forEach(function (k) { delete me.bt[k]; });
    wbWrite('day-' + S.day, S);
    return { success: true, id: id, boss: bb, hp: S.hp, hp0: S.hp0, turns: C.turns, moveT: C.moveT + B.time, atkX: Math.round((B.atkX + tb) * 1000) / 1000, hpX: B.hpX, recX: B.recX, left: C.tries + B.extra - me.t, ph: ph, phases: WB_PH };
  });
}
function wbEndAct(b) {
  var u = auth(b), id = String(b.id || '');
  return withLock(function () {
    var now = Date.now(), C = wbCfg(), S = wbRead('day-' + wbDay(), true);
    if (!S) throw new Error('今天沒有世界王');
    var me = S.players[u.name], bt = me && me.bt && me.bt[id];
    if (!bt) throw new Error('找不到這場戰鬥（可能是昨天的戰鬥）');
    if (bt.done) return Object.assign({ success: true, dup: true }, bt.res || {});
    var turns = Math.round(+b.turns || 0), sec = (now - bt.at) / 1000, flag = [];
    if (!(turns >= 1 && turns <= C.turns) && !(turns === 0 && !(+b.dmg > 0))) { turns = Math.max(0, Math.min(C.turns, turns)); flag.push('回合數不合理'); }
    if (+b.dmg > 0 && sec < Math.max(5, turns * 1.5)) flag.push('戰鬥時間太短（' + Math.round(sec) + ' 秒）');
    var cl = wbClamp(b.dmg, C.cap, bt.hp, Math.max(0, S.hp)), dmg = flag.length && sec < 5 ? 0 : cl[0];
    if (cl[1]) flag.push('傷害超過單場上限 ' + C.cap);
    var before = S.hp, kill = false;
    if (S.st !== 'dead' && dmg > 0) { S.hp = Math.max(0, S.hp - dmg); if (S.hp <= 0) { kill = true; S.st = 'dead'; S.killer = u.name; S.killAt = now; } }
    else if (S.st === 'dead') dmg = 0;
    me.dmg = (me.dmg || 0) + dmg; me.n = (me.n || 0) + 1;
    var P = wbRead('players', true) || {}, pp = P[u.name] = P[u.name] || {}; pp.st = pp.st || {};
    pp.st.j = (pp.st.j || 0) + 1; pp.st.d = (pp.st.d || 0) + dmg;
    if (kill) {
      pp.st.l = (pp.st.l || 0) + 1;
      if (C.last) { pp.badge = (pp.badge || 0) + C.last; me.c = me.c || {}; me.c.last = now; }
      wbNotify(S, 'dead', '🎉 世界王討伐成功！', '全服冒險者成功擊倒「' + S.boss.name + '」！最後一擊：' + (me.cn || '冒險者') + '。討伐獎勵將寄送至星語信箱。');
    } else if (before / S.hp0 > .1 && S.hp / S.hp0 <= .1) wbNotify(S, 'low', '⚔️ 世界王只剩 10% 生命！', '「' + S.boss.name + '」生命值只剩不到 10%，冒險者們加油！');
    var res = { dmg: dmg, hp: S.hp, hp0: S.hp0, kill: kill, my: me.dmg, n: me.n, flag: flag };
    bt.done = now; bt.res = res;
    S.logs = (S.logs || []).concat([{ at: now, n: u.name, id: id, d: dmg, raw: Math.floor(+b.dmg || 0), t: turns, s: Math.round(sec), c: Math.round(+b.combo || 0), ph: bt.ph, k: kill ? 1 : 0, f: flag.join('；') }]).slice(-400);
    if (kill) { wbSettleCore(S, P, C, now, WB_IO); wbHistAdd(S); }
    wbWrite('day-' + S.day, S); wbWrite('players', P);
    if (flag.length) try { gmLog({ name: '系統', role: '' }, '世界王可疑戰鬥', u.name, flag.join('；'), { 回報傷害: Math.floor(+b.dmg || 0) }, { 採計傷害: dmg }); } catch (e) { }
    try { ttAuto(u.name, u.role); } catch (e) { }
    var L = wbRankList(S.players), mine = L.filter(function (x) { return x.name === u.name; })[0]; res.r = mine ? mine.r : 0;
    return Object.assign({ success: true }, res);
  });
}
function wbClaimAct(b) {
  var u = auth(b);
  return withLock(function () {
    var C = wbCfg(), S = wbRead('day-' + wbDay(), true); if (!S) throw new Error('今天沒有世界王');
    var E = wbEarned(S, C, u.name), me = S.players[u.name] || {}, ks = b.key === '*' ? Object.keys(E).filter(function (k) { return !(me.c || {})[k]; }) : [String(b.key || '')];
    if (!ks.length) throw new Error('目前沒有可以領的獎勵');
    var P = wbRead('players', true) || {}, got = [];
    ks.forEach(function (k) { if (!E[k]) throw new Error('這個獎勵還沒有達成'); if (wbGive(S, P, u.name, k, '⚔️ 世界王獎勵：' + E[k][0], '恭喜你達成世界王「' + S.boss.name + '」的討伐獎勵！', E[k][1], E[k][2], WB_IO)) got.push(k); });
    wbWrite('day-' + S.day, S); wbWrite('players', P);
    var pp = P[u.name] || {};
    return { success: true, got: got, badge: Math.max(0, (pp.badge || 0) - (pp.sp || 0)), c: (S.players[u.name] || {}).c || {} };
  });
}
function wbBuyCore(C, P, name, b, now, io, give) { // give：給稱號的函式
  var it = C.shop.filter(function (x) { return x.id === String(b.item || ''); })[0]; if (!it) throw new Error('沒有這個商品');
  var tx = String(b.txid || ''); if (!/^[\w-]{6,64}$/.test(tx)) throw new Error('交易編號不對');
  var n = Math.round(+b.n || 0); if (!(n >= 1 && n <= 99)) throw new Error('數量要在 1～99 之間');
  var pp = P[name] = P[name] || {}; pp.tx = pp.tx || {};
  if (pp.tx[tx]) return Object.assign({ dup: true }, pp.tx[tx]);
  var wk = wbWeek(now), bag = it.per === 'ever' ? (pp.ever = pp.ever || {}) : ((pp.wk = pp.wk || {})[wk] = pp.wk[wk] || {}), used = bag[it.id] || 0;
  if (it.lim && used + n > it.lim) throw new Error('「' + it.name + '」' + (it.per === 'ever' ? '' : '每週') + '限兌換 ' + it.lim + ' 次' + (used ? '（已兌換 ' + used + ' 次）' : ''));
  var cost = it.cost * n, have = Math.max(0, (pp.badge || 0) - (pp.sp || 0)); if (have < cost) throw new Error('世界王徽章不足（需要 ' + cost + '，目前 ' + have + '）');
  var rw;
  if (it.pick) { var el = String(b.el || ''); if (WB_EL.indexOf(el) < 0) throw new Error('請選擇屬性'); rw = [{ k: (it.pick === 'mat' ? 'mat_' : 'eh_') + el, n: it.n * n }]; }
  else if (it.title) { if (!give(name, it.title)) throw new Error('你已經有這個稱號了'); rw = []; }
  else rw = it.rw.map(function (r) { return { k: r.k, n: Math.min(1000000, r.n * n) }; });
  if (rw.length) io.mail('wb' + hash('wb-buy', tx + '|' + name).slice(0, 18), name, '🛍️ 世界王商店：' + it.name + (n > 1 ? ' ×' + n : ''), '你用世界王徽章兌換了「' + it.name + '」' + (n > 1 ? ' ×' + n : '') + '，請在信箱領取。', rw);
  bag[it.id] = used + n; pp.sp = (pp.sp || 0) + cost;
  var res = { item: it.id, n: n, cost: cost, badge: Math.max(0, (pp.badge || 0) - pp.sp) };
  pp.tx[tx] = res; var ks = Object.keys(pp.tx); if (ks.length > 100) ks.slice(0, ks.length - 100).forEach(function (k) { delete pp.tx[k]; });
  Object.keys(pp.wk || {}).forEach(function (k) { if (k < wbWeek(now - 21 * 864e5)) delete pp.wk[k]; });
  return res;
}
function wbBuyAct(b) {
  var u = auth(b);
  if (PERMS[u.role]) throw new Error('管理員帳號不能兌換');
  return withLock(function () {
    var C = wbCfg(), P = wbRead('players', true) || {};
    var r = wbBuyCore(C, P, u.name, b, Date.now(), WB_IO, function (name, id) { return ttGive(name, id, '世界王商店'); });
    wbWrite('players', P);
    return Object.assign({ success: true }, r);
  });
}

/* ---------- 稱號條件 ---------- */
function wbMeasure(t, name) {
  var P = wbRead('players') || {}, s = (P[name] || {}).st || {};
  if (t === 'wbc') { var ks = {}; ((P[name] || {}).leg || []).forEach(function (x) { ks[x.k] = 1; }); return Object.keys(ks).length; } // 收藏幾種世界王角色卡
  return t === 'wbj' ? s.j || 0 : t === 'wbk' ? s.k || 0 : t === 'wbl' ? s.l || 0 : t === 'wbd' ? s.d || 0 : t === 'wbt' ? s.t || 0 : 0;
}

/* ---------- 排程：開放通知、結算 ---------- */
function wbDue(now) { // 世界王現在有沒有事要做。不拿全站鎖先看一遍；真的要做時，wbTick 會在鎖裡重讀再判斷一次
  var C = wbCfg(), day = wbDay(now), S = wbRead('day-' + day, true); if (!S) { if (C.auto) return true; } else {
    var st = wbStatus(S, now), nt = S.nt || {}; if ((st === 'over' || st === 'dead') && !S.settled) return true;
    if (C.notify && (st === 'soon' && wbAt(S.day, S.open) - now <= 10 * 60000 && !nt.soon || st === 'open' && !nt.open)) return true;
  }
  var Y = wbRead('day-' + wbDay(now - 864e5), true); return !!(Y && !Y.settled);
}
function wbTick() {
  LK_ACT = LK_ACT || 'wbTick'; if (!wbDue(Date.now())) return [];
  return withLock(function () {
    var now = Date.now(), C = wbCfg(), day = wbDay(now), S = wbRead('day-' + day, true), done = [];
    if (!S && C.auto) { S = wbNewDay(C, day); done.push('建立今天的世界王：' + S.boss.name); }
    if (S) {
      var t0 = wbAt(S.day, S.open), st = wbStatus(S, now);
      if (st === 'soon' && t0 - now <= 10 * 60000) wbNotify(S, 'soon', '🐲 世界王即將降臨', '「' + S.boss.name + '」將在 ' + S.open + ' 降臨星辰神殿，請準備好隊伍！');
      if (st === 'open') wbNotify(S, 'open', '🐲 世界王降臨！', '「' + S.boss.name + '」已降臨星辰神殿，請各位冒險者前往討伐！開放時間 ' + S.open + '～' + S.close);
      if ((st === 'over' || st === 'dead') && !S.settled) { var P = wbRead('players', true) || {}, r = wbSettleCore(S, P, C, now, WB_IO); wbWrite('players', P); done.push('結算：排名獎勵 ' + r.n + ' 份、補寄 ' + r.auto + ' 份'); wbHistAdd(S); }
      wbWrite('day-' + S.day, S);
    }
    var y = wbDay(now - 864e5), Y = wbRead('day-' + y, true); // 昨天如果沒結算到（排程沒開），補結算
    if (Y && !Y.settled) { var P2 = wbRead('players', true) || {}, r2 = wbSettleCore(Y, P2, C, now, WB_IO); wbWrite('players', P2); wbWrite('day-' + y, Y); wbHistAdd(Y); done.push('補結算昨天：' + r2.n + ' 份'); }
    return done;
  });
}
function wbHistAdd(S) { var H = wbRead('hist', true) || {}, L = wbRankList(S.players); H[S.day] = { boss: S.boss.name, hp0: S.hp0, hp: S.hp, dead: S.st === 'dead', players: L.length, battles: (S.logs || []).length, dmg: S.hp0 - S.hp }; var ks = Object.keys(H).sort(); ks.slice(0, Math.max(0, ks.length - 60)).forEach(function (k) { delete H[k]; }); wbWrite('hist', H); }
function wbTrigOn() { return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'wbTick'; }); }

/* ---------- GM ---------- */
function adminWbAct(b) {
  var g = gm(b, 'content'), op = String(b.op || 'get'), now = Date.now();
  if (op === 'get') {
    var S = wbRead('day-' + wbDay(), true), C = wbCfg();
    return { success: true, now: now, cfg: C, def: WB_DEF, trig: wbTrigOn(), hist: wbHist(), today: S ? { day: S.day, key: S.key, boss: S.boss, hp: S.hp, hp0: S.hp0, st: wbStatus(S, now), open: S.open, close: S.close, killer: S.killer, settled: S.settled, board: wbRankList(S.players).slice(0, 50), logs: (S.logs || []).slice(-150).reverse(), players: Object.keys(S.players).length } : null, titles: WB_TITLES, season: wbSeasonGet(now, true) };
  }
  if (op === 'test') return wbSelfTest();
  if (op === 'trig') { superOnly(g, '世界王排程'); ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'wbTick') ScriptApp.deleteTrigger(t); }); if (b.on) ScriptApp.newTrigger('wbTick').timeBased().everyMinutes(10).create(); gmLog(g, (b.on ? '開啟' : '關閉') + '世界王自動排程', '世界王', '', '', ''); return { success: true, trig: wbTrigOn() }; }
  if (op === 'tick') { var d = wbTick(); gmLog(g, '手動執行世界王排程', '世界王', '', '', { 結果: d.join('；') || '沒有需要處理的' }); return { success: true, done: d }; }
  return withLock(function () {
    var C = wbCfg(), day = wbDay(now), S = wbRead('day-' + day, true), why = String(b.reason || '');
    if (op === 'save') { var o = wbCleanCfg(b.cfg); var old = wbRead('cfg', true); wbWrite('cfg', o); WB_MEM.cfg = null; gmLog(g, '修改世界王設定', '世界王', why, old ? '已修改' : '預設值', { 開放: o.open + '～' + o.close, 挑戰次數: o.tries, 回合: o.turns, 單場上限: o.cap }); return { success: true }; }
    if (op === 'summon') { // 手動召喚／更換今天的世界王
      var key = String(b.key || ''); if (!C.bosses[key]) throw new Error('沒有這個世界王');
      if (S && Object.keys(S.players).some(function (n) { return S.players[n].n > 0; }) && !b.force) throw new Error('今天已經有人挑戰過，確定要更換請勾選「強制更換」（已造成的傷害會作廢，但已發的獎勵不會收回）');
      var hp = wbNum(b.hp, 10000, 1e9, 0), op1 = wbTime(b.open, C.open), cl1 = wbTime(b.close, C.close); if (cl1 <= op1) throw new Error('結束時間要晚於開放時間');
      var N = wbNewDay(C, day, key, hp, op1, cl1);
      if (S && b.force) { N.players = S.players; Object.keys(N.players).forEach(function (n) { N.players[n].dmg = 0; N.players[n].bt = {}; }); N.logs = S.logs; N.nt = {}; }
      wbWrite('day-' + day, N); gmLog(g, '召喚世界王', N.boss.name, why, S ? S.boss.name : '', { 生命值: N.hp0, 時間: N.open + '～' + N.close }); return { success: true };
    }
    if (!S) throw new Error('今天還沒有世界王');
    if (op === 'pause') { S.st = 'paused'; }
    else if (op === 'resume') { if (S.st !== 'paused') throw new Error('沒有暫停'); S.st = 'open'; }
    else if (op === 'settle') { if (S.st !== 'dead') S.st = 'over'; var P = wbRead('players', true) || {}, r = wbSettleCore(S, P, C, now, WB_IO); wbWrite('players', P); if (!r.already) wbHistAdd(S); }
    else if (op === 'reissue') { // 補發：重新寄出這位玩家已達成、還沒寄的獎勵（同一份不會重複）
      var name = String(b.name || ''); if (!S.players[name]) throw new Error('這位玩家今天沒有參加');
      var P3 = wbRead('players', true) || {}, E = wbEarned(S, C, name), n = 0;
      Object.keys(E).forEach(function (k) { if (wbGive(S, P3, name, k, '📮 世界王獎勵補發：' + E[k][0], 'GM 補發你已達成的世界王獎勵。', E[k][1], E[k][2], WB_IO)) n++; });
      wbWrite('players', P3); gmLog(g, '世界王補發獎勵', name, why, '', { 補發份數: n }); wbWrite('day-' + S.day, S); return { success: true, n: n };
    }
    else throw new Error('不認得的操作');
    wbWrite('day-' + S.day, S); gmLog(g, '世界王：' + ({ pause: '暫停討伐', resume: '重新開啟', settle: '立即結算' })[op], S.boss.name, why, '', '');
    return { success: true };
  });
}

/* ---------- 自我測試（模擬資料，不寫正式資料、不寄信） ---------- */
function wbSelfTest() {
  var steps = [], ok = function (n, c) { steps.push({ name: n, ok: !!c }); };
  var C = JSON.parse(JSON.stringify(WB_DEF)), S = { day: '20300101', boss: { name: '測試龍', el: 'dark', atk: 9000, cd1: 3, cd: 2 }, hp0: 1000000, hp: 1000000, players: {}, st: 'open', open: '16:00', close: '22:00' }, P = {}, sent = {};
  var io = { mail: function (m) { if (sent[m]) return false; sent[m] = 1; return true; } };
  ok('階段：100～76% 第一階段、75% 第二、50% 第三、25% 第四、10% 最終', wbPhase(800000, 1e6) === 1 && wbPhase(750000, 1e6) === 2 && wbPhase(500000, 1e6) === 3 && wbPhase(250000, 1e6) === 4 && wbPhase(100000, 1e6) === 5);
  var b5 = wbBattleBoss(S.boss, 5, 'dark'), b1 = wbBattleBoss(S.boss, 1, 'dark');
  ok('最終階段攻擊 ×1.5、CD 1、毀滅重擊；狂暴不疊加', b5.atk === 13500 && b5.cd === 1 && b5.sk === 'smash' && b1.cd === 3 && b1.atk === 9000);
  ok('傷害上限：超過單場上限只算上限、不能超過開戰時生命值', wbClamp(5e6, 3e6, 1e7, 1e7)[0] === 3e6 && wbClamp(5e6, 3e6, 1e7, 1e7)[1] && wbClamp(800, 3e6, 500, 1e7)[0] === 500);
  ok('別人先扣血：只能扣到 0', wbClamp(400000, 3e6, 1e6, 100000)[0] === 100000);
  S.players.amy = { t: 2, n: 2, dmg: 120000, cn: '小艾' }; S.players.bob = { t: 1, n: 1, dmg: 60000, cn: '阿寶' }; S.hp = 820000;
  var E = wbEarned(S, C, 'amy');
  ok('每日參與 2 次、傷害里程碑 10 萬可領；全服 18% 還沒到 25%', E.j0 && E.j1 && !E.j2 && E.d2 && !E.d3 && !E.s0);
  var g1 = wbGive(S, P, 'amy', 'd2', 't', 'b', [{ k: 'starCoin', n: 2000 }], 5, io), g2 = wbGive(S, P, 'amy', 'd2', 't', 'b', [{ k: 'starCoin', n: 2000 }], 5, io);
  ok('領獎：寄信＋徽章，重複領不會再發', g1 && !g2 && P.amy.badge === 5 && Object.keys(sent).length === 1);
  P.amy.badge = 100;
  var r1 = wbBuyCore(C, P, 'amy', { item: 'tix', n: 2, txid: 'tx-test01' }, Date.now(), io, function () { return true; }), r2 = wbBuyCore(C, P, 'amy', { item: 'tix', n: 2, txid: 'tx-test01' }, Date.now(), io, function () { return true; });
  ok('商店兌換扣徽章；同一個交易編號重送只算一次', r1.cost === 50 && r2.dup && P.amy.sp === 50);
  var er = ''; try { wbBuyCore(C, P, 'amy', { item: 'mat', n: 1, txid: 'tx-test02' }, Date.now(), io, function () { return true; }); } catch (e) { er = e.message; } ok('任選商品沒選屬性：拒絕', /屬性/.test(er));
  er = ''; P.amy.badge = 10000; try { wbBuyCore(C, P, 'amy', { item: 'heart', n: 4, txid: 'tx-test03' }, Date.now(), io, function () { return true; }); } catch (e) { er = e.message; } ok('超過每週限購：拒絕', /限兌換/.test(er));
  S.st = 'dead'; S.killer = 'amy';
  var s1 = wbSettleCore(S, P, C, Date.now(), io), s2 = wbSettleCore(S, P, C, Date.now(), io);
  ok('結算：排名獎勵（第 1、2 名）＋補寄未領；重跑不會重複', s1.n === 2 && s2.already && P.amy.st.k === 1 && P.amy.st.t === 1 && P.bob.st.k === 1);
  var before = Object.keys(sent).length; wbSettleCore(S, P, C, Date.now(), io); ok('結算後再跑一次：沒有多寄信', Object.keys(sent).length === before);
  ok('結算發寶箱：擊倒時有傷害的人星辰寶箱、前 3 名龍皇寶箱、最後一擊終焉寶箱', P.amy.box.length === 3 && P.bob.box.length === 2 && P.amy.box.filter(function (x) { return x.t === 'end'; }).length === 1);
  var bx0 = P.amy.box.length; wbSettleCore(S, P, C, Date.now(), io); ok('重跑結算：寶箱不會重複發', P.amy.box.length === bx0);
  ok('寶箱機率：星辰寶箱 0.3% 傳說、3% 史詩；保底第 40 個必出史詩', wbBoxRoll(C, 'star', 0, .002) === 'leg' && wbBoxRoll(C, 'star', 0, .02) === 'epic' && wbBoxRoll(C, 'star', 0, .9) === 'com' && wbBoxRoll(C, 'star', 39, .9) === 'epic' && wbBoxRoll(C, 'star', 38, .9) === 'com');
  var bcs = [], io2 = { mail: function (m) { if (sent[m]) return false; sent[m] = 1; return true; }, bc: function (t, b) { bcs.push(b); } }, SN = { s: '2030-01', n: 0, list: [] }, seq = function (a) { var i = 0; return function () { return a[i++ % a.length]; }; };
  var bid = P.amy.box[0].id, o1 = wbBoxOpenCore(C, P, SN, 'amy', '小艾', bid, Date.now(), seq([.001, .5]), io2), o2 = wbBoxOpenCore(C, P, SN, 'amy', '小艾', bid, Date.now(), seq([.001, .5]), io2);
  ok('開到傳說：寄卡、序號 No.1、全服廣播；同一個寶箱重送不會再開一次', o1.res === 'leg' && o1.no === 1 && o1.card === 905 && o2.dup && SN.n === 1 && bcs.length === 1 && P.amy.leg.length === 1 && P.amy.pity === 0);
  var o3 = wbBoxOpenCore(C, P, SN, 'amy', '小艾', P.amy.box[0].id, Date.now(), seq([.001, .5]), io2);
  ok('再開到同一張傳說：換成龍鱗碎片，不占限量', o3.dupCard && o3.shard === 50 && SN.n === 1 && P.amy.shard === 50);
  var SN2 = { s: '2030-01', n: 30, list: [] }, o4 = wbBoxOpenCore(C, P, SN2, 'bob', '阿寶', P.bob.box[0].id, Date.now(), seq([.001, .3]), io2);
  ok('本月限量發完：傳說改成史詩', o4.soldOut && o4.res === 'epic' && !(P.bob.leg || []).length && o4.shard === 30);
  var er2 = ''; try { wbExchCore(C, P, SN, 'amy', '小艾', 'fire', 'tx-exch01', Date.now(), io2); } catch (e) { er2 = e.message; } ok('碎片不足：不能兌換', /不足/.test(er2));
  P.amy.shard = 150; var x1 = wbExchCore(C, P, SN, 'amy', '小艾', 'fire', 'tx-exch02', Date.now(), io2), x2 = wbExchCore(C, P, SN, 'amy', '小艾', 'fire', 'tx-exch02', Date.now(), io2);
  ok('碎片兌換：扣 100 碎片、序號 No.2；同一筆重送只算一次', x1.no === 2 && x1.card === 901 && x2.dup && P.amy.shard === 50 && SN.n === 2);
  er2 = ''; try { wbExchCore(C, P, SN, 'amy', '小艾', 'dark', 'tx-exch03', Date.now(), io2); } catch (e) { er2 = e.message; } ok('已經有的卡：不能再兌換', /已經擁有/.test(er2));
  ok('學習祝福：單字＋數學攻擊 +10%、發音＋英打轉珠 +2 秒、寶箱多 1 次', (function () { var B = wbBless({ word: 1, math: 1, pron: 1, type: 1, chest: 1, grammar: 0, read: 1 }); return Math.abs(B.atkX - 1.1) < 1e-9 && B.time === 2 && B.extra === 1 && B.recX === 1.05 && B.hpX === 1; })());
  return { success: true, ok: steps.every(function (s) { return s.ok; }), steps: steps };
}

/* ---------- 登記動作 ---------- */
(function () {
  try {
    if (typeof ACTIONS !== 'object' || !ACTIONS) return;
    ACTIONS.wbInfo = function (b) { return wbInfoAct(b); };
    ACTIONS.wbStart = function (b) { return wbStartAct(b); };
    ACTIONS.wbEnd = function (b) { return wbEndAct(b); };
    ACTIONS.wbClaim = function (b) { return wbClaimAct(b); };
    ACTIONS.wbBuy = function (b) { return wbBuyAct(b); };
    ACTIONS.wbBox = function (b) { return wbBoxAct(b); };
    ACTIONS.adminWb = function (b) { return adminWbAct(b); };
  } catch (e) { }
})();
