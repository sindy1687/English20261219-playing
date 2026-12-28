/**
 * 星辰公會：守護獸、研究所、每週寶箱、公會稱號　第四階段（2026/12/28）
 * ---------------------------------------------------------------
 * 要和「星語公會.gs」放在同一個 Apps Script 專案（共用它的登入檢查、Firestore 交易、貢獻幣與錢包交易）。
 * 沒有放這個檔案時，公會其他功能照常使用，這四項顯示還沒安裝。
 *
 * 集合（測試模式前面都加 test_）：
 *   guilds/{公會}                          pet＝守護獸等級、rs＝各項研究的等級（和公會資金放在同一份文件，扣資金和升級一定同時成立）
 *   guilds/{公會}/pets/main                守護獸：等級 lv、經驗 exp、累積 all
 *   guilds/{公會}/pets/main/who/{uid}      每位成員的養成累積
 *   guilds/{公會}/pets/main/feeds/{tx}     餵食紀錄；同一個交易編號只餵一次
 *   guilds/{公會}/research/{項目-等級}      研究升級紀錄
 *   guilds/{公會}/quests/{週}/who/{uid}     av＝每天的活躍值、act＝這週合計（和每週任務同一份文件）
 *   guildPlayers/{uid}                     fruit＝星光果實、ts＝稱號用的累積次數、tt＝已經處理過的稱號、daily.pl＝今天學習給守護獸的經驗
 *
 * 加成：雲端算好百分比，遊戲在登入、學習回報和打開公會時更新，戰鬥開始時鎖定。
 *   戰鬥和大部分金幣原本就在玩家的瀏覽器計算，所以加成也在瀏覽器套用；雲端發的學習金幣（每日學習、正式測驗）由 gdLcoin 計算。
 *   測試模式只套用攻擊、生命、回復；經驗、金幣、掉落只顯示，不會真的增加。
 */
var GD_PET_LV = 4, GD_RES_LV = 6, GD_PET_MAX = 100;
var GD_PET_STAGE = [[1, '星辰之卵'], [10, '星光幼龍'], [30, '星辰守護龍'], [50, '聖耀星龍'], [80, '永恆星龍神']];
var GD_PET_EXP = { word: 10, grammar: 20, read: 30, quiz: 30, feed: 50, quest: 100, boss: 500, day: 200 }; // word：每 10 個單字；day：學習來源每人每天上限
var GD_PET_TIER = [ // [等級, 種類, 百分比]；同一種只用最高的一階
  [10, 'xp', 2], [20, 'gold', 3], [30, 'atk', 2], [40, 'hp', 3], [50, 'xp', 5], [60, 'drop', 5], [80, 'atk', 5], [80, 'hp', 5], [100, 'xp', 10], [100, 'gold', 10]
];
var GD_RES = [ // per：每級百分比
  { id: 'atk', name: '星辰之力', eff: '攻擊', per: 0.5 }, { id: 'hp', name: '守護祝福', eff: '生命', per: 0.5 }, { id: 'rec', name: '治癒魔法', eff: '回復', per: 0.5 },
  { id: 'xp', name: '知識傳承', eff: '學習經驗', per: 1 }, { id: 'gold', name: '黃金鍊金術', eff: '金幣獲得', per: 1 }, { id: 'drop', name: '素材探索', eff: '額外素材掉落機率', per: 0.5 }
];
var GD_RES_MAX = 20, GD_RES_COST = 500, GD_CAP_BATTLE = 20; // 公會來源的攻擊、生命、回復最高 20%
var GD_ACT = { login: 10, task: 10, all: 20, don: 5 }; // 活躍值：規格沒有寫怎麼算，數字在這裡改
var GD_CHEST_ME = 100; // 個人這週至少要有的活躍值
var GD_CHEST = [ // need：以 20 位有效成員為基準
  { id: 'ch1', name: '青銅寶箱', need: 500, w: { starCoin: 1000, wishTicket: 5 } }, { id: 'ch2', name: '白銀寶箱', need: 1500, w: { starCoin: 3000, wishTicket: 10 } },
  { id: 'ch3', name: '黃金寶箱', need: 3000, w: { starGem: 30, wishTicket: 20 } }, { id: 'ch4', name: '星耀寶箱', need: 5000, w: { starGem: 50, starShard: 10 } },
  { id: 'ch5', name: '傳說寶箱', need: 10000, w: { starGem: 100, wishTicket: 50 }, coin: 200 }
];
var GD_EVER = 5000; // 永恆星龍使：個人養成累積要達到的經驗（規格只寫「達標」）
var GD_TITLES = { // 稱號代號 → [看哪個數字, 需要多少]；名稱、稀有度在稱號系統的 TT_BASE。gd_king：領到週綜合排行第 1 名的獎勵（個人活躍要達標）
  gd_new: ['gdj', 1], gd_star: ['gdq', 10], gd_don: ['gdc', 1000], gd_know: ['gdl', 100], gd_feed: ['gdf', 50], gd_guard: ['gdb', 30], gd_res: ['gdr', 10], gd_pact: ['gdp', 50],
  gd_king: ['gdt', 1], gd_conq: ['gdk', 20], gd_hero: ['gdc', 50000], gd_ever: ['gde', GD_EVER], gd_legend: ['shop', 1]
};

/* ---------- 加成 ---------- */
function gdPetNeed(lv) { return lv >= GD_PET_MAX ? 0 : 100 + lv * 50; }
function gdPetStage(lv) { var s = 0; GD_PET_STAGE.forEach(function (x, i) { if (lv >= x[0]) s = i; }); return s; }
function gdPetBonus(lv) { var o = {}; GD_PET_TIER.forEach(function (t) { if (lv >= t[0]) o[t[1]] = Math.max(o[t[1]] || 0, t[2]); }); return o; }
function gdResLv(g, id) { return gdInt((g.rs || {})[id], 0, GD_RES_MAX, 0); }
/** 全公會加成（百分比）。gold＝戰鬥金幣（守護獸＋研究）、coin＝學習等其他金幣（只有研究） */
function gdBonus(g) {
  var p = g.lv >= GD_PET_LV ? gdPetBonus(g.pet || 1) : {}, r = {}, cap = function (k) { return Math.min(GD_CAP_BATTLE, (p[k] || 0) + r[k]); };
  GD_RES.forEach(function (x) { r[x.id] = g.lv >= GD_RES_LV ? gdResLv(g, x.id) * x.per : 0; });
  return { atk: cap('atk'), hp: cap('hp'), rec: cap('rec'), xp: (p.xp || 0) + r.xp, gold: (p.gold || 0) + r.gold, coin: r.gold, drop: (p.drop || 0) + r.drop };
}
function gdBonusUse(g) { // 真正套用的加成：測試模式不增加經驗、金幣、掉落
  var b = gdBonus(g); if (!gdLive()) b.xp = b.gold = b.coin = b.drop = 0; return b;
}
function gdLcoin(name) { // 給稱號系統的 ttBonus：雲端發的學習金幣加成（0.05＝5%）。讀不到就當作沒有，不影響發獎
  try {
    if (!gdLive() || !gdSa()) return 0;
    var c = txCache(), k = 'gd_lc_' + name, hit = c && c.get(k); if (hit) return +hit || 0; if (gdHasRank()) gdTune();
    var x = socUsers().U[name], v = 0, m = x && x.sid ? gdRead([gdM(x.sid)])[0] : null, g = m && m.gid ? gdRead([gdG(m.gid)])[0] : null;
    if (g && g.st === 'ok' && gdCfg().on) v = gdBonus(g).coin / 100;
    if (c) try { c.put(k, String(v), 600); } catch (e) { } return v;
  } catch (e2) { return 0; }
}

/* ---------- 守護獸 ---------- */
function gdPetP(gid) { return gdG(gid) + '/pets/main'; }
/** 在交易裡加守護獸經驗。me＝null 時只算公會的，不算任何人的養成 */
function gdPetAdd(T, gid, g, me, n) {
  if (g.lv < GD_PET_LV || !(n > 0)) return;
  var pp = gdPetP(gid), wp = me ? pp + '/who/' + me.uid : '', r = T.get(me ? [pp, wp] : [pp]), p = Object.assign({ lv: 1, exp: 0, all: 0 }, r[0] || {}), was = p.lv, w = r[1] || {};
  p.all += n; if (p.lv < GD_PET_MAX) p.exp += n;
  while (p.lv < GD_PET_MAX && p.exp >= gdPetNeed(p.lv)) { p.exp -= gdPetNeed(p.lv); p.lv++; }
  if (p.lv >= GD_PET_MAX) p.exp = 0;
  T.set(pp, p); if (me) T.set(wp, { cn: me.cn, exp: (w.exp || 0) + n, at: Date.now() });
  if (p.lv === was) return;
  T.update(gdG(gid), { pet: p.lv }); g.pet = p.lv; var s = gdPetStage(p.lv);
  if (s > gdPetStage(was)) gdLog(T, gid, 'pet', '守護獸', '升到 Lv.' + p.lv + '，進化成「' + GD_PET_STAGE[s][1] + '」！');
}
/** 今天的學習換成守護獸經驗：每次重新計算，只補還沒加過的部分 */
function gdPetLearn(T, A, me, D) {
  if (A.g.lv < GD_PET_LV) return; var E = GD_PET_EXP;
  var want = Math.min(E.day, Math.floor((D.word || 0) / 10) * E.word + (D.grammar || 0) * E.grammar + (D.read || 0) * E.read + (D.quiz || 0) * E.quiz), n = want - (D.pl || 0);
  if (n > 0) { D.pl = want; gdPetAdd(T, A.gid, A.g, me, n); }
}
function gdFeedAct(me, b) {
  var tx = gdTxOk(b.txid), n = gdInt(b.n, 1, 10, 1);
  return gdRun(function (T) {
    var A = gdMine(T, me), fp = gdPetP(A.gid) + '/feeds/' + tx, r = T.get([fp, gdPetP(A.gid)]), have = A.p.fruit || 0, ex = n * GD_PET_EXP.feed; if (r[0]) return { already: true, n: r[0].n, exp: r[0].exp };
    if (A.g.lv < GD_PET_LV) throw new Error('公會 Lv.' + GD_PET_LV + ' 開放守護獸');
    if (r[1] && r[1].lv >= GD_PET_MAX) throw new Error('守護獸已經滿級，不需要再餵食'); if (have < n) throw new Error('星光果實不夠，可以在公會商店購買');
    var p = Object.assign({}, A.p, { fruit: have - n }); gdTs(p, { fd: n }); T.set(gdP(me.uid), p);
    gdPetAdd(T, A.gid, A.g, me, ex); T.set(fp, { t: Date.now(), uid: me.uid, cn: me.cn, n: n, exp: ex }); return { n: n, exp: ex };
  });
}
function gdPetView(me) {
  var A = gdMyGuild(me), out = { success: true, open: A.g.lv >= GD_PET_LV, need: GD_PET_LV }; if (!out.open) return out;
  var pp = gdPetP(A.gid), r = gdRead([pp, pp + '/who/' + me.uid, gdP(me.uid)]), p = r[0] || { lv: 1, exp: 0, all: 0 }, me0 = r[2] || {}, s = gdPetStage(p.lv), nx = GD_PET_STAGE[s + 1], day = gdDay();
  return Object.assign(out, { day: day, lv: p.lv, exp: p.exp, next: gdPetNeed(p.lv), max: GD_PET_MAX, stage: s, name: GD_PET_STAGE[s][1], evo: nx ? { lv: nx[0], name: nx[1] } : null,
    stages: GD_PET_STAGE, tiers: GD_PET_TIER, now: gdPetBonus(p.lv), src: GD_PET_EXP, fruit: me0.fruit || 0, coin: me0.coin || 0, mine: (r[1] || {}).exp || 0, learn: gdDaily(me0, day).pl || 0,
    feeds: gdQuery(pp, gdQ('feeds', 't', true, 50)).filter(function (x) { return gdDayOf(x.t) === day; }).map(function (x) { return { t: x.t, cn: x.cn, n: x.n, exp: x.exp }; }),
    rank: gdQuery(pp, gdQ('who', 'exp', true, 50)).map(function (x) { return { uid: x._id, cn: x.cn, exp: x.exp }; }) });
}

/* ---------- 研究所 ---------- */
function gdResAct(me, b) { // to：要升到的等級。重送時已經到了就不再扣資金
  var x = gdById(GD_RES, String(b.item || '')), to = Math.floor(+b.to); if (!x) throw new Error('沒有這項研究'); if (!(to >= 1 && to <= GD_RES_MAX)) throw new Error('這項研究已經到最高等級');
  return gdRun(function (T) {
    var A = gdActor(T, me, 'research'), lv = gdResLv(A.g, x.id), cost = GD_RES_COST * to, rs = Object.assign({}, A.g.rs || {}); if (A.g.lv < GD_RES_LV) throw new Error('公會 Lv.' + GD_RES_LV + ' 開放公會研究所');
    if (lv >= to) return { already: true, lv: lv }; if (to !== lv + 1) throw new Error('研究等級已經更新，請重新打開這一頁');
    if ((A.g.fund || 0) < cost) throw new Error('公會資金不夠：需要 ' + cost + '，目前 ' + (A.g.fund || 0));
    rs[x.id] = to; T.update(gdG(A.gid), { fund: A.g.fund - cost, rs: rs });
    T.set(gdG(A.gid) + '/research/' + x.id + '-' + to, { t: Date.now(), uid: me.uid, cn: me.cn, id: x.id, lv: to, cost: cost });
    gdLog(T, A.gid, 'research', me.cn, '使用公會資金 ' + cost + '，把「' + x.name + '」研究到 Lv.' + to); return { lv: to };
  });
}
function gdResView(me) {
  var A = gdMyGuild(me), g = A.g, out = { success: true, open: g.lv >= GD_RES_LV, need: GD_RES_LV }; if (!out.open) return out;
  return Object.assign(out, { fund: g.fund || 0, max: GD_RES_MAX, can: gdCan(A.role, 'research'), cap: GD_CAP_BATTLE, bonus: gdBonus(g),
    items: GD_RES.map(function (x) { var lv = gdResLv(g, x.id); return { id: x.id, name: x.name, eff: x.eff, per: x.per, lv: lv, cost: lv >= GD_RES_MAX ? 0 : GD_RES_COST * (lv + 1) }; }),
    list: gdQuery(gdG(A.gid), gdQ('research', 't', true, 20)).map(function (r) { return { t: r.t, cn: r.cn, name: (gdById(GD_RES, r.id) || {}).name || r.id, lv: r.lv, cost: r.cost }; }) });
}

/* ---------- 每週活躍寶箱 ---------- */
function gdActPts(D) { var n = GD_DAILY.filter(function (x) { return gdQn(D, x) >= x.need; }).length; return GD_ACT.login + n * GD_ACT.task + (n === GD_DAILY.length ? GD_ACT.all : 0) + Math.min(GD_DON_MAX, D.don || 0) * GD_ACT.don; }
function gdActDay(W, D, day) { // 今天的活躍值只會增加（改成打魔王那一項時不會倒扣）
  W.av = Object.assign({}, W.av || {}); W.av[day] = Math.max(W.av[day] || 0, gdActPts(D)); W.act = Object.keys(W.av).reduce(function (a, k) { return a + W.av[k]; }, 0);
}
function gdLastWeek(wk) { return new Date(Date.parse(wk + 'T00:00:00Z') - 604800000).toISOString().slice(0, 10); }
function gdActTotal(gid, wk, fresh) { // 全公會這週的活躍值；紅點用 10 分鐘快取，寶箱頁和領取時重新加總
  var c = txCache(), k = 'gd_ac_' + gdC('') + gid + wk, hit = !fresh && c ? c.get(k) : null; if (hit) return +hit;
  var n = gdSum(gdWho7(gid, wk), 'act'); if (c) try { c.put(k, String(n), 600); } catch (e) { } return n;
}
function gdChestGoal(x, w) { return Math.ceil(x.need * ((w && w.base) || 20) / 20); }
function gdChestGot(p, id, wk) { var B = p.buy || {}, k = 'W' + wk, y = B[id.replace('ch', 'cl')]; return !!((B[id] && B[id].p === k) || (y && y.p === k)); } // cl＝隔週補領的標記
function gdChestPaths(gid, id) { var wk = gdWeek(), L = []; [wk, gdLastWeek(wk)].forEach(function (w) { var q = gdG(gid) + '/quests/' + w; L.push(q, q + '/who/' + id); }); return L; }
/** 這週和上週可以領的寶箱。r：gdChestPaths 讀到的內容 */
function gdChestDue(gid, p, r, fresh) {
  var wk = gdWeek(), out = []; [wk, gdLastWeek(wk)].forEach(function (w, i) {
    var q = r[i * 2], m = r[i * 2 + 1]; if (!q || !m || !((m.act || 0) >= GD_CHEST_ME) || GD_CHEST.every(function (x) { return gdChestGot(p || {}, x.id, w); })) return;
    var n = gdActTotal(gid, w, fresh); GD_CHEST.forEach(function (x) { if (n >= gdChestGoal(x, q) && !gdChestGot(p || {}, x.id, w)) out.push({ id: x.id, week: w }); });
  }); return out;
}
function gdChestView(me) {
  var A = gdMyGuild(me), wk = gdWeek(), r = gdRead([gdP(me.uid)].concat(gdChestPaths(A.gid, me.uid))), p = r[0] || {}, q = r[1], m = r[2] || {}, D = gdDaily(p, gdDay()), n = gdActTotal(A.gid, wk, true), due = gdChestDue(A.gid, p, r.slice(1), true), rw = function (x) { return Object.assign({ coin: x.coin || 0 }, x.w); };
  return { success: true, week: wk, base: (q && q.base) || 20, total: n, mine: m.act || 0, need: GD_CHEST_ME, today: (m.av || {})[gdDay()] || 0, pts: GD_ACT, coin: p.coin || 0, don: D.don || 0,
    list: GD_CHEST.map(function (x) { return { id: x.id, name: x.name, goal: gdChestGoal(x, q), rw: rw(x), got: gdChestGot(p, x.id, wk) }; }),
    due: due.filter(function (x) { return x.week !== wk; }).map(function (x) { var y = gdById(GD_CHEST, x.id); return { id: x.id, week: x.week, name: y.name, rw: rw(y) }; }) };
}
function gdChestAct(u, me, b) { // 每人每週每種一次；交易編號固定，換公會也不能再領同一種
  var x = gdById(GD_CHEST, String(b.item || '')), wk = gdWeek(), w = String(b.week || ''); if (!x) throw new Error('沒有這個寶箱'); if (w !== wk && w !== gdLastWeek(wk)) throw new Error('這週的寶箱已經過期');
  var A0 = gdMyGuild(me), qp = gdG(A0.gid) + '/quests/' + w, r = gdRead([qp, qp + '/who/' + me.uid]); // 活躍值只會增加，所以先在交易外檢查
  if (!r[1] || !((r[1].act || 0) >= GD_CHEST_ME)) throw new Error('你這週的活躍值要 ' + GD_CHEST_ME + ' 才能領（目前 ' + ((r[1] || {}).act || 0) + '）');
  if (gdActTotal(A0.gid, w, true) < gdChestGoal(x, r[0])) throw new Error('公會活躍值還沒有達到');
  var out = gdTrade(u, me, 'ch-' + w + '-' + x.id + '-' + me.uid, b, function (A) {
    if (A.gid !== A0.gid) throw new Error('公會已經變更，請重新打開');
    return { kind: 'chest', item: w === wk ? x.id : x.id.replace('ch', 'cl'), name: x.name, w: x.w, coin: x.coin || 0, buy: 'W' + w };
  });
  if (!out.already) gdRun(function (T) { // 公會紀錄只記每種寶箱這週第一次打開，不然會洗版
    var q = T.get([qp])[0], o = Object.assign({}, (q || {}).ch || {}); if (!q || o[x.id]) return; o[x.id] = 1; T.update(qp, { ch: o }); gdLog(T, A0.gid, 'chest', me.cn, '打開了公會' + (w === wk ? '這週' : '上週') + '的第一個' + x.name);
  });
  return out;
}

/* ---------- 公會稱號：用原本的稱號系統發放，寄信通知 ---------- */
function gdTitleStats(p, g, m, pet, my) { // 研究、守護獸稱號要自己有出過力：在這個公會有貢獻、有養成紀錄
  var s = p.ts || {}, top = GD_RES.reduce(function (a, x) { return Math.max(a, gdResLv(g, x.id)); }, 0), lv = (pet || {}).lv || 0, ex = (my || {}).exp || 0;
  return { gdj: 1, gdq: s.q || 0, gdc: p.total || 0, gdl: s.l || 0, gdf: s.fd || 0, gdb: s.bc || 0, gdk: s.bk || 0, gdt: s.kg || 0, gdr: (m || {}).total > 0 ? top : 0, gdp: ex > 0 ? lv : 0, gde: lv >= GD_PET_MAX ? ex : Math.min(ex, GD_EVER - 1), shop: p.own && p.own.title ? 1 : 0 };
}
/** 打開公會時檢查：新達成的稱號發一次、寄一封通知信。發到一半中斷，下次會補完，不會重複 */
function gdTitleRun(u, me, gid, g, p) {
  var pp = gdPetP(gid), r = gdRead([gdG(gid) + '/members/' + me.uid, pp, pp + '/who/' + me.uid]), S = gdTitleStats(p || {}, g, r[0], r[1], r[2]), done = (p || {}).tt || [], got = [];
  try {
    var L = Object.keys(GD_TITLES).filter(function (id) { return done.indexOf(id) < 0; }), defs = L.length ? ttDefs() : {};
    L = L.filter(function (id) { var d = defs[id], t = GD_TITLES[id]; return d && d.on !== false && S[t[0]] >= (d.cond && d.cond[0] === t[0] ? ttNeed(d.cond) : t[1]); }); // GM 在稱號管理改過次數就照新的
    if (L.length) {
      if (gdCharge() && gdSoft(function () {
        L.forEach(function (id) {
          var d = defs[id], mid = 'gdt' + hash('gdtitle', me.uid + '|' + id).slice(0, 18); ttGive(u.name, id, '星辰公會', { defs: defs });
          if (!rows('mail').some(function (x) { return String(x[0]) === mid; })) sheet('mail').appendRow([mid, u.name, '🏰 獲得公會稱號：' + d.name, '親愛的冒險者：\n\n恭喜你獲得公會稱號「' + d.name + '」！\n取得條件：' + d.desc + '\n\n到「星語稱號殿堂」就可以佩戴。', '[]', '', new Date(), '星辰公會']);
        }); SpreadsheetApp.flush(); return true;
      }) === false) return { stats: S, got: got }; // 現在很忙，下次打開再發
      gdRun(function (T) { var q = T.get([gdP(me.uid)])[0] || {}, t = (q.tt || []).slice(); L.forEach(function (id) { if (t.indexOf(id) < 0) t.push(id); }); T.set(gdP(me.uid), Object.assign({}, q, { tt: t })); });
      got = L;
    }
  } catch (e) { try { gmLog({ name: '系統', role: '' }, '公會稱號發放失敗', u.name, String(e && e.message || e), '', ''); } catch (e2) { } } // 稱號出錯不能讓公會打不開，下次再補
  return { stats: S, got: got };
}

/* ---------- 給星語公會.gs 用 ---------- */
function gdGrowAct(op, u, me, b) {
  switch (op) {
    case 'pet': return gdPetView(me);
    case 'feed': return gdFeedAct(me, b);
    case 'research': return gdResView(me);
    case 'resUp': return gdResAct(me, b);
    case 'treasure': gdSyncAct(u, me, b); return gdChestView(me);
    case 'chest': return gdChestAct(u, me, b);
  }
  throw new Error('沒有這個公會功能');
}
function gdGrowTest(g, lead, mem, U, ok, bad) { // 自我測試的一部分（在 selftest_ 集合裡）
  var setG = function (o) { gdRun(function (T) { T.update(gdG(g), o); }); }, setP = function (o) { gdRun(function (T) { T.set(gdP(lead.uid), Object.assign({}, T.get([gdP(lead.uid)])[0] || {}, o)); }); }, G = function () { return gdRead([gdG(g)])[0]; };
  setG({ lv: 3 }); setP({ fruit: 3 }); ok('公會等級不足不能餵守護獸', bad(function () { gdFeedAct(lead, { txid: 'tx-self-feed0' }); }, /Lv\.4/)); setG({ lv: 6, fund: 600, exp: 0 });
  gdFeedAct(lead, { txid: 'tx-self-feed1', n: 3 }); gdFeedAct(lead, { txid: 'tx-self-feed1', n: 3 }); var p = gdRead([gdPetP(g)])[0];
  ok('守護獸：餵食重送不重複扣果實、不重複加經驗', p.lv === 2 && p.exp === 0 && gdRead([gdP(lead.uid)])[0].fruit === 0); ok('守護獸：沒有果實不能餵', bad(function () { gdFeedAct(lead, { txid: 'tx-self-feed2' }); }, /不夠/));
  ok('研究：一般成員不能升級', bad(function () { gdResAct(mem, { item: 'atk', to: 1 }); }, /不能使用/)); gdResAct(lead, { item: 'atk', to: 1 }); gdResAct(lead, { item: 'atk', to: 1 });
  ok('研究：重送不重複扣資金、資金不夠不能升級', G().fund === 100 && G().rs.atk === 1 && gdBonus(G()).atk === 0.5 && bad(function () { gdResAct(lead, { item: 'atk', to: 2 }); }, /資金不夠/));
  var wk = gdWeek(), q = gdG(g) + '/quests/' + wk, me1 = { cn: lead.cn, act: 99 }; gdRun(function (T) { T.set(q, { base: 5, at: Date.now(), paid: {} }); T.set(q + '/who/' + lead.uid, me1); T.set(q + '/who/' + mem.uid, { cn: mem.cn, act: 100 }); });
  ok('寶箱：個人活躍值不夠不能領', bad(function () { gdChestAct(U, lead, { item: 'ch1', week: wk }); }, /活躍值要 100/)); gdRun(function (T) { T.update(q + '/who/' + lead.uid, { act: 100 }); });
  ok('寶箱：每種只能領一次，沒達標的不能領', !gdChestAct(U, lead, { item: 'ch1', week: wk }).already && gdChestAct(U, lead, { item: 'ch1', week: wk }).already && bad(function () { gdChestAct(U, lead, { item: 'ch5', week: wk }); }, /還沒有達到/));
  var t = gdTitleRun(U, lead, g, G(), gdRead([gdP(lead.uid)])[0]); ok('稱號：達成的只處理一次', t.got.indexOf('gd_new') >= 0 && !gdTitleRun(U, lead, g, G(), gdRead([gdP(lead.uid)])[0]).got.length);
}
function gdGrowClean(T, g) {
  var pp = gdPetP(g); ['who', 'feeds'].forEach(function (k) { T.query(pp, { from: [{ collectionId: k }], limit: 100 }).forEach(function (x) { T.del(pp + '/' + k + '/' + x._id); }); }); T.del(pp);
  T.query(gdG(g), { from: [{ collectionId: 'research' }], limit: 100 }).forEach(function (x) { T.del(gdG(g) + '/research/' + x._id); });
}
