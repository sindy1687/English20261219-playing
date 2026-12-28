/**
 * 星辰公會：排行榜、每週結算、GM 數值設定、班級公會、異常查詢　第五階段（2026/12/29）
 * ---------------------------------------------------------------
 * 要和「星語公會.gs」「星語公會養成.gs」放在同一個 Apps Script 專案。沒有放這個檔案時，公會其他功能照常使用，數值用程式裡的預設值。
 *
 * 集合（測試模式前面都加 test_）：
 *   guildRanking/{週一日期}/guilds/{公會}   這週的摘要：有效成員 n、學習 learn、活躍 act、魔王 boss、共同任務 quest。成員學習後最多 20 分鐘更新一次
 *   guildRanking/{週一日期}                 結算結果：名次、分數。結算時重新讀每個公會每位成員的紀錄計算，不使用摘要的數字
 *   guildConfig/tune                        GM 修改過的數值（和預設值相同的不存）
 *   guilds/{公會}　norank＝不參加排行、cls＝班級專屬公會的班級
 *
 * 結算：每週一 01:05 以後，第一位登入或打開排行榜的玩家會觸發，不需要新增觸發器。01:05 是為了等星期日午夜前開始的魔王戰打完。
 */
var GD_RANK = { learn: 40, act: 25, boss: 20, quest: 15, min: 3, floor: 5, cap: 1000 }; // 前四項是比重；min 有效成員最少幾位才排名次；floor 平均時至少除以幾人；cap 每人每週最多算幾點學習
var GD_RANK_PT = { word: 1, grammar: 10, read: 20, pron: 2 }; // 學習點數：每個單字、每次文法關卡、每篇閱讀、每次發音
var GD_RANK_RW = [ // 規格沒有寫數字
  { n: '第 1 名', to: 1, w: { starCoin: 10000, starGem: 100, wishTicket: 30 }, coin: 300 }, { n: '第 2 名', to: 2, w: { starCoin: 6000, starGem: 60, wishTicket: 20 }, coin: 200 },
  { n: '第 3 名', to: 3, w: { starCoin: 4000, starGem: 40, wishTicket: 10 }, coin: 150 }, { n: '第 4～10 名', to: 10, w: { starCoin: 2000, wishTicket: 5 }, coin: 80 }
];
var GD_RANK_K = ['learn', 'act', 'boss', 'quest'];

/* ---------- GM 數值設定：每次請求先套用 guildConfig/tune ---------- */
var GD_TF = null;
function gdTuneList() { // 第一次呼叫時記住程式裡的預設值
  if (GD_TF) return GD_TF; var L = [], CUR = [['starCoin', '金幣', 1e6], ['starGem', '星鑽', 1e4], ['wishTicket', '星願券', 1e4], ['starShard', '星辰碎片', 1e4]];
  var add = function (g, id, n, f, get, set, lo, hi, x) { L.push(Object.assign({ g: g, id: id, n: n, f: f, get: get, set: set, lo: lo, hi: hi }, x || {})); };
  var key = function (g, id, n, f, o, k, lo, hi, x) { add(g, id, n, f, function () { return o[k] || 0; }, function (v) { o[k] = v; }, lo, hi, x); };
  var one = { one: 1 }, pct = { one: 1, st: 0.5 }, rw = function (g, id, n, o) { // 一組獎勵：錢包四種＋貢獻幣
    CUR.forEach(function (c) { add(g, id + '.' + c[0], n, c[1], function () { return (o.w || o)[c[0]] || 0; }, function (v) { var t = o.w || o; if (v) t[c[0]] = v; else delete t[c[0]]; }, 0, c[2]); }); key(g, id + '.coin', n, '貢獻幣', o, 'coin', 0, 1e5);
  };
  key('開放等級', 'lv.quest', '', '公會任務', GD_LV, 'quest', 1, 20, one); key('開放等級', 'lv.shop', '', '公會商店', GD_LV, 'shop', 1, 20, one);
  if (gdHasGrow()) { add('開放等級', 'lv.pet', '', '守護獸', function () { return GD_PET_LV; }, function (v) { GD_PET_LV = v; }, 1, 20, one); add('開放等級', 'lv.res', '', '研究所', function () { return GD_RES_LV; }, function (v) { GD_RES_LV = v; }, 1, 20, one); }
  if (gdHasBoss()) add('開放等級', 'lv.boss', '', '公會魔王', function () { return GD_BOSS_LV; }, function (v) { GD_BOSS_LV = v; GD_WEEKLY.forEach(function (x) { if (x.id === 'boss') x.lv = v; }); }, 1, 20, one);
  GD_DON.forEach(function (x) { var i = 'don.' + x.id; if (x.cur) key('公會捐獻', i + '.cost', x.name, '費用（' + RES_NAMES[x.cur] + '）', x, 'cost', 1, 1e6, { col: '費用' }); key('公會捐獻', i + '.coin', x.name, '貢獻幣', x, 'coin', 0, 1e5); key('公會捐獻', i + '.exp', x.name, '公會經驗', x, 'exp', 0, 1e6); key('公會捐獻', i + '.fund', x.name, '公會資金', x, 'fund', 0, 1e7); });
  add('公會捐獻', 'don.max', '', '每人每天次數', function () { return GD_DON_MAX; }, function (v) { GD_DON_MAX = v; }, 1, 20, one); key('公會捐獻', 'don.need', '', '知識捐獻要答對幾題（共 ' + GD_KNOW.n + ' 題）', GD_KNOW, 'need', 1, GD_KNOW.n, one);
  GD_DAILY.forEach(function (x) { var n = x.name + '（' + x.unit + '）'; key('每日任務', 'day.' + x.id + '.need', n, '目標', x, 'need', 1, 1000); key('每日任務', 'day.' + x.id + '.coin', n, '貢獻幣', x, 'coin', 0, 1e5); });
  key('每日任務', 'day.all.coin', '', '全部完成：貢獻幣', GD_ALL, 'coin', 0, 1e5, one); key('每日任務', 'day.all.ticket', '', '全部完成：星願券', GD_ALL, 'ticket', 0, 1e4, one); key('每日任務', 'day.all.exp', '', '全部完成：公會經驗', GD_ALL, 'exp', 0, 1e6, one);
  GD_WEEKLY.forEach(function (x) { key('每週共同任務', 'week.' + x.id, x.name + '（' + x.unit + '）', '20 人時的目標', x, 'need', 1, 1e10); });
  key('每週共同任務', 'week.coin', '', '每項貢獻幣', GD_WEEK_RW, 'coin', 0, 1e5, one); key('每週共同任務', 'week.exp', '', '第一次達成的公會經驗', GD_WEEK_RW, 'exp', 0, 1e6, one);
  GD_SHOP.forEach(function (s) {
    var i = 'shop.' + s.id, nm = s.name.replace(/ ×[\d,]+$/, ''), am = function (v) { s.name = nm + ' ×' + String(v).replace(/\B(?=(\d{3})+$)/g, ','); };
    add('公會商店', i + '.on', nm, '上架', function () { return s.off ? 0 : 1; }, function (v) { s.off = !v; }, 0, 1, { ck: 1 }); key('公會商店', i + '.cost', nm, '貢獻幣', s, 'cost', 1, 1e6); if (!s.own) key('公會商店', i + '.lim', nm, '限購次數', s, 'lim', 1, 99);
    add('公會商店', i + '.lv', nm, '公會等級', function () { return s.lv || GD_LV.shop; }, function (v) { s.lv = v; }, 1, 20);
    if (s.w) { var k = Object.keys(s.w)[0]; add('公會商店', i + '.n', nm, '數量', function () { return s.w[k]; }, function (v) { s.w[k] = v; am(v); }, 1, 1e6); } else if (s.fruit) add('公會商店', i + '.n', nm, '數量', function () { return s.fruit; }, function (v) { s.fruit = v; am(v); }, 1, 99);
  });
  if (gdHasBoss()) {
    ['日', '一', '二', '三', '四', '五', '六'].forEach(function (d, i) { key('公會魔王：開放時間與技能', 'bt.d' + i, '', '星期' + d, GD_BOSS_TIME.d, i, 0, 1, { one: 1, ck: 1 }); });
    key('公會魔王：開放時間與技能', 'bt.h0', '', '每天幾點開始', GD_BOSS_TIME, 'h0', 0, 23, one); key('公會魔王：開放時間與技能', 'bt.h1', '', '每天幾點結束', GD_BOSS_TIME, 'h1', 1, 24, one);
    GD_BOSS_EL.forEach(function (e) {
      var I = GD_BOSS_INFO[e], s = I.sk, h = s.k === 'heal', g = '公會魔王：開放時間與技能', n = I.name + '・' + I.skill, hi = { burn: 15, ice: 10, shield: 12, dark: 20, heal: 100 }[s.k];
      add(g, 'bs.' + e + '.n', n, h ? '恢復 %' : s.k === 'shield' ? '需要 Combo' : '珠數', function () { return h ? Math.round(s.n * 100) : s.n; }, function (v) { s.n = h ? v / 100 : v; }, 1, hi, { col: '強度' }); key(g, 'bs.' + e + '.every', n, '每幾回合一次', s, 'every', 1, 9); if (!h) key(g, 'bs.' + e + '.t', n, '持續回合', s, 't', 1, 9);
    });
    rw('公會魔王獎勵', 'br.join', '每次有效參與', GD_BOSS_RW.join); rw('公會魔王獎勵', 'br.kill', '擊敗', GD_BOSS_RW.kill); rw('公會魔王獎勵', 'br.share', '傷害占比 100% 時', GD_BOSS_RW.share);
  }
  if (gdHasGrow()) {
    [['word', '每 10 個單字'], ['grammar', '文法關卡'], ['read', '閱讀探索'], ['quiz', '正式測驗及格'], ['feed', '星光果實'], ['quest', '公會任務'], ['boss', '擊敗魔王'], ['day', '學習來源每人每天上限']].forEach(function (x) { key('守護獸', 'pet.' + x[0], '', '經驗：' + x[1], GD_PET_EXP, x[0], 0, 1e5, one); });
    var KN = { xp: '學習經驗', gold: '戰鬥金幣', atk: '攻擊', hp: '生命', rec: '回復', drop: '素材掉落' }; GD_PET_TIER.forEach(function (t) { key('守護獸', 'tier.' + t[0] + '.' + t[1], '', 'Lv.' + t[0] + ' ' + KN[t[1]] + ' %', t, 2, 0, 50, pct); });
    add('公會研究', 'res.cost', '', '每級費用（× 下一級）', function () { return GD_RES_COST; }, function (v) { GD_RES_COST = v; }, 1, 1e6, one); add('公會研究', 'res.cap', '', '攻擊、生命、回復總上限 %', function () { return GD_CAP_BATTLE; }, function (v) { GD_CAP_BATTLE = v; }, 0, 100, one);
    GD_RES.forEach(function (x) { key('公會研究', 'res.' + x.id, '', x.name + '：每級 %', x, 'per', 0, 5, { one: 1, st: 0.1 }); });
    [['login', '每天登入'], ['task', '每項每日任務'], ['all', '六項全完成'], ['don', '每次捐獻']].forEach(function (x) { key('活躍值與寶箱', 'act.' + x[0], '', x[1], GD_ACT, x[0], 0, 1000, one); }); add('活躍值與寶箱', 'act.me', '', '領寶箱和排行獎勵的個人活躍值', function () { return GD_CHEST_ME; }, function (v) { GD_CHEST_ME = v; }, 0, 5000, one);
    GD_CHEST.forEach(function (x) { key('活躍值與寶箱', 'box.' + x.id, x.name, '20 人時的目標', x, 'need', 1, 1e6); rw('活躍值與寶箱', 'box.' + x.id, x.name, x); });
  }
  [['learn', '學習表現比重'], ['act', '公會活躍比重'], ['boss', '公會魔王比重'], ['quest', '共同任務比重']].forEach(function (x) { key('排行榜', 'rank.' + x[0], '', x[1], GD_RANK, x[0], 0, 100, one); });
  key('排行榜', 'rank.min', '', '上榜最少有效成員', GD_RANK, 'min', 1, 50, one); key('排行榜', 'rank.floor', '', '平均時至少除以幾人', GD_RANK, 'floor', 1, 50, one); key('排行榜', 'rank.cap', '', '每人每週學習點數上限', GD_RANK, 'cap', 1, 1e5, one);
  GD_RANK_RW.forEach(function (x, i) { rw('排行榜', 'rrw.' + i, x.n, x); });
  L.forEach(function (x) { x.d = x.get(); }); return GD_TF = L;
}
function gdTuneOk(x, v) { v = +v; return isFinite(v) && v >= x.lo && v <= x.hi && (x.st || Math.floor(v) === v); }
function gdTuneUse(V) { gdTuneList().forEach(function (x) { x.set(gdTuneOk(x, V[x.id] === undefined ? NaN : V[x.id]) ? +V[x.id] : x.d); }); }
function gdTuneRead() { var o = gdRead([gdC('guildConfig') + '/tune'])[0]; return (o && o.v) || {}; }
function gdTune() {
  var c = txCache(), k = 'gd_tune_' + gdC(''), hit = c && c.get(k), V = hit ? parse(hit) : null;
  if (!V) { V = gdTuneRead(); if (c) try { c.put(k, JSON.stringify(V), 300); } catch (e) { } } gdTuneUse(V);
}
function gdTuneSave(u, v, why) {
  var L = gdTuneList(), by = {}, B0 = {}, A0 = {}; L.forEach(function (x) { by[x.id] = x; }); v = v && typeof v === 'object' ? v : {};
  Object.keys(v).forEach(function (id) { var x = Object.prototype.hasOwnProperty.call(by, id) && by[id]; if (!x) throw new Error('沒有這個設定：' + id); if (!gdTuneOk(x, v[id])) throw new Error((x.n ? x.n + '「' + x.f + '」' : '「' + x.f + '」') + '要在 ' + x.lo + '～' + x.hi + ' 之間' + (x.st ? '' : '的整數')); });
  gdRun(function (T) {
    var p = gdC('guildConfig') + '/tune', o = Object.assign({}, (T.get([p])[0] || {}).v || {}); B0 = {}; A0 = {};
    Object.keys(v).forEach(function (id) { var x = by[id], n = +v[id], w = o[id] === undefined ? x.d : o[id], nm = x.g + '／' + (x.n ? x.n + '／' : '') + x.f; if (n === w) return; B0[nm] = w; A0[nm] = n; if (n === x.d) delete o[id]; else o[id] = n; });
    if (!Object.keys(A0).length) throw new Error('沒有任何修改'); var g = function (id) { return o[id] === undefined ? by[id].d : o[id]; };
    if (by['bt.h0'] && g('bt.h0') >= g('bt.h1')) throw new Error('公會魔王的結束時間要晚於開始時間'); if (!GD_RANK_K.some(function (k) { return g('rank.' + k) > 0; })) throw new Error('排行榜的比重不能全部是 0');
    T.set(p, { v: o, at: Date.now() });
  });
  var c = txCache(); if (c) c.removeAll(['gd_tune_' + gdC(''), 'gd_rk_' + gdC('') + gdWeek()]); gdTune(); gmLog(u, '修改公會數值', '公會系統', why, B0, A0); return { success: true };
}
function gdTuneView() { return gdTuneList().map(function (x) { return { g: x.g, id: x.id, n: x.n, f: x.f, col: x.col || x.f, v: x.get(), d: x.d, lo: x.lo, hi: x.hi, st: x.st || 1, one: x.one || 0, ck: x.ck || 0 }; }); }

/* ---------- 計算分數 ---------- */
function gdRP(wk, gid) { return gdC('guildRanking') + '/' + wk + (gid ? '/guilds/' + gid : ''); }
function gdPrevWk(wk) { return new Date(Date.parse(wk + 'T00:00:00Z') - 604800000).toISOString().slice(0, 10); }
function gdLearnPt(w) { return Object.keys(GD_RANK_PT).reduce(function (a, k) { return a + (w[k] || 0) * GD_RANK_PT[k]; }, 0); }
/** 一個公會一週的數字。L：每位成員這週的紀錄；學習和活躍用「有效成員」平均，人多不會比較有利 */
function gdRankCalc(g, L, q, hp) {
  var on = L.filter(function (x) { return x.login > 0 || x.act > 0 || gdLearnPt(x) > 0 || x.boss > 0; }), div = Math.max(GD_RANK.floor, on.length), r1 = function (n) { return Math.round(n * 10) / 10; };
  var W = g.lv >= GD_LV.quest && q ? GD_WEEKLY.filter(function (x) { return g.lv >= (x.lv || 0) && (x.id !== 'boss' || gdHasBoss()); }) : [];
  return { n: on.length, learn: r1(on.reduce(function (a, x) { return a + Math.min(GD_RANK.cap, gdLearnPt(x)); }, 0) / div), act: r1(gdSum(on, 'act') / div), boss: gdSum(on, 'boss'),
    quest: W.length ? r1(W.reduce(function (a, x) { return a + Math.min(1, gdSum(L, x.id) / gdGoal(x, q.base || 20, x.id === 'boss' ? hp : 0)); }, 0) / W.length * 100) : 0 };
}
/** 加上綜合分數和名次。每一項除以這週最好的公會，再乘比重；同分同名次；0 分不排 */
function gdRankSort(R) {
  var top = {}, sum = GD_RANK_K.reduce(function (a, k) { return a + GD_RANK[k]; }, 0) || 1, ok = R.filter(function (x) { return x.n >= GD_RANK.min; });
  GD_RANK_K.forEach(function (k) { top[k] = ok.reduce(function (a, x) { return Math.max(a, x[k]); }, 0); });
  R.forEach(function (x) { x.r = {}; x.score = x.n >= GD_RANK.min ? Math.round(GD_RANK_K.reduce(function (a, k) { return a + (top[k] ? x[k] / top[k] * GD_RANK[k] : 0); }, 0) / sum * 1000) / 10 : 0; });
  ['score'].concat(GD_RANK_K).forEach(function (k) { var L = R.filter(function (x) { return x[k] > 0; }).sort(function (a, b) { return b[k] - a[k]; }), no = 0; L.forEach(function (x, i) { if (!i || x[k] < L[i - 1][k]) no = i + 1; x.r[k] = no; }); });
  return R.sort(function (a, b) { return b.score - a.score || b.learn - a.learn; });
}
/** 更新一個公會這週的摘要。平常最多 20 分鐘一次，打開排行榜時 2 分鐘；失敗不影響玩家正在做的事 */
function gdRankTouch(gid, g, soon) {
  var c = txCache(), k = 'gd_rt' + (soon ? '2' : '') + '_' + gdC('') + gid; if (!c || c.get(k)) return;
  try {
    c.put('gd_rt2_' + gdC('') + gid, '1', 120); c.put('gd_rt_' + gdC('') + gid, '1', 1200);
    var wk = gdWeek(), L = gdWho7(gid, wk); if (!L.length) return; var r = gdRead([gdG(gid) + '/quests/' + wk].concat(gdHasBoss() ? [gdB(gid, wk)] : [])), o = gdRankCalc(g, L, r[0], (r[1] || {}).hp0 || 0); o.at = Date.now();
    gdRun(function (T) { T.set(gdRP(wk, gid), o); }); c.put('gd_ac_' + gdC('') + gid + wk, String(gdSum(L, 'act')), 600);
  } catch (e) { }
}
function gdRankRows() { // 這週全部公會（快取 2 分鐘）
  var wk = gdWeek(), c = txCache(), k = 'gd_rk_' + gdC('') + wk, hit = c && c.get(k), R = hit ? parse(hit) : null; if (R) return R;
  var L = gdQuery(gdRP(wk), { from: [{ collectionId: 'guilds' }], limit: 500 }), gs = L.length ? gdRead(L.map(function (x) { return gdG(x._id); })) : [];
  R = L.map(function (x, i) { var g = gs[i]; return g && g.st === 'ok' && !g.norank ? { gid: x._id, name: g.name, em: g.em, fr: g.fr, cert: g.cert || 0, lv: g.lv, n: x.n, learn: x.learn, act: x.act, boss: x.boss, quest: x.quest } : null; }).filter(Boolean);
  gdRankSort(R); if (c) try { c.put(k, JSON.stringify(R), 120); } catch (e) { } return R;
}

/* ---------- 每週結算 ---------- */
function gdRankLast(fresh) { // 上週的結算結果；還沒結算＝null
  var lw = gdPrevWk(gdWeek()), c = txCache(), k = 'gd_rl_' + gdC('') + lw, hit = !fresh && c && c.get(k), S = hit ? parse(hit) : null; if (S) return S;
  S = gdRead([gdRP(lw)])[0]; if (!S || S.st !== 'done') return null; S.week = lw; if (c) try { c.put(k, JSON.stringify(S), 600); } catch (e) { } return S;
}
function gdRankSettle() { // 時間到了而且還沒結算就結算；同時很多人進來只有一個會做
  if (Date.now() < Date.parse(gdWeek() + 'T01:05:00+08:00')) return null;
  var S = gdRankLast(); if (S) return S; var lw = gdPrevWk(gdWeek()), c = txCache(), k = 'gd_rb_' + gdC('') + lw; if (c && c.get(k)) return null; if (c) c.put(k, '1', 120);
  try { gdRankDo(lw, false); return gdRankLast(true); } finally { if (c) c.remove(k); }
}
function gdRankDo(wk, again) { // 重新讀每位成員的紀錄計算；結果寫入一次就固定，除非 GM 重新結算
  var L = gdQuery(gdRP(wk), { from: [{ collectionId: 'guilds' }], limit: 300 }), ids = L.map(function (x) { return x._id; }), P = [];
  ids.forEach(function (id) { P.push(gdG(id), gdG(id) + '/quests/' + wk, gdHasBoss() ? gdB(id, wk) : gdG(id)); }); var r = ids.length ? gdRead(P) : [];
  var R = gdRankSort(ids.map(function (id, i) { var g = r[i * 3]; return g && g.st === 'ok' && !g.norank ? Object.assign({ gid: id, name: g.name, em: g.em, fr: g.fr, lv: g.lv }, gdRankCalc(g, gdWho7(id, wk), r[i * 3 + 1], (gdHasBoss() && r[i * 3 + 2] || {}).hp0 || 0)) : null; }).filter(Boolean)).filter(function (x) { return x.score > 0; }).slice(0, 100);
  return gdRun(function (T) {
    var p = gdRP(wk), o = T.get([p])[0]; if (o && o.st === 'done' && !again) return o; var S = { st: 'done', at: Date.now(), rows: R, re: ((o && o.re) || 0) + (again ? 1 : 0) }; T.set(p, S);
    R.forEach(function (x) { if (x.r.score <= 10) gdLog(T, x.gid, 'rank', x.name, (again ? '重新結算：' : '') + wk + ' 那一週的綜合排行第 ' + x.r.score + ' 名（' + x.score + ' 分）'); }); return S;
  });
}
function gdRankRw(no) { return GD_RANK_RW.filter(function (x) { return no <= x.to; })[0]; }
/** 我可以領的上週排行獎勵。who：我上週在這個公會的紀錄 */
function gdRankDue(gid, p, who) {
  var S = gdRankLast(), x = S && S.rows.filter(function (y) { return y.gid === gid; })[0], no = x && x.r.score; if (!no || !gdRankRw(no) || !who || !((who.act || 0) >= GD_CHEST_ME)) return null;
  var B = ((p || {}).buy || {}).rank; return { week: S.week, no: no, got: !!(B && B.p === 'W' + S.week) };
}
function gdRankClaim(u, me, b) { // 每人每週一次；換公會也不能再領
  var S = gdRankLast(), A0 = gdMyGuild(me); if (!S || b.week !== S.week) throw new Error('這週的排行獎勵已經過期或還沒結算');
  var x = S.rows.filter(function (y) { return y.gid === A0.gid; })[0], no = x ? x.r.score : 0, rw = no && gdRankRw(no); if (!rw) throw new Error('你的公會上週沒有進入前 10 名');
  var w = gdRead([gdG(A0.gid) + '/quests/' + S.week + '/who/' + me.uid])[0]; if (!w || !((w.act || 0) >= GD_CHEST_ME)) throw new Error('你上週在這個公會的活躍值要 ' + GD_CHEST_ME + ' 才能領（你有 ' + ((w || {}).act || 0) + '）');
  return Object.assign({ no: no, coin: rw.coin }, gdTrade(u, me, 'rk-' + S.week + '-' + me.uid, b, function (A) {
    if (A.gid !== A0.gid) throw new Error('公會已經變更，請重新打開'); var d = { kind: 'rank', item: 'rank', name: '公會週排行' + rw.n + '獎勵', w: rw.w, coin: rw.coin, buy: 'W' + S.week }; if (no === 1) d.ts = { kg: 1 }; return d;
  }));
}

/* ---------- 給網頁看的資料 ---------- */
function gdRankView(me) {
  var A = gdMyGuild(me), lw = gdPrevWk(gdWeek()), wait = false, S = null; gdRankTouch(A.gid, A.g, true); try { S = gdRankSettle(); wait = !S; } catch (e) { wait = true; }
  var R = gdRankRows(), my = R.filter(function (x) { return x.gid === A.gid; })[0] || null, r = gdRead([gdP(me.uid), gdG(A.gid) + '/quests/' + lw + '/who/' + me.uid]), rw = function (x) { return { n: x.n, rw: Object.assign({ coin: x.coin || 0 }, x.w) }; };
  return { success: true, week: gdWeek(), gid: A.gid, mine: my, off: !!A.g.norank, w: { learn: GD_RANK.learn, act: GD_RANK.act, boss: GD_RANK.boss, quest: GD_RANK.quest }, min: GD_RANK.min, floor: GD_RANK.floor, cap: GD_RANK.cap, pt: GD_RANK_PT, need: GD_CHEST_ME, rw: GD_RANK_RW.map(rw), coin: (r[0] || {}).coin || 0,
    rows: R.filter(function (x) { return x.gid === A.gid || Object.keys(x.r).some(function (k) { return x.r[k] <= 50; }); }),
    last: { week: lw, wait: wait, rows: S ? S.rows.filter(function (x) { return x.r.score <= 10; }) : [], mine: S ? S.rows.filter(function (x) { return x.gid === A.gid; })[0] || null : null, act: (r[1] || {}).act || 0, due: gdRankDue(A.gid, r[0], r[1]) } };
}
function gdRankIn(me) { // 公會內個人排行：只列目前的成員
  var A = gdMyGuild(me), wk = gdWeek(), M = gdQuery(gdG(A.gid), { from: [{ collectionId: 'members' }], limit: 60 }), W = {}, P = {}; gdWho7(A.gid, wk).forEach(function (x) { W[x._id] = x; });
  if (gdHasGrow() && A.g.lv >= GD_PET_LV) gdQuery(gdPetP(A.gid), gdQ('who', 'exp', true, 200)).forEach(function (x) { P[x._id] = x; });
  var by = function (v, s) { return M.map(function (m) { return { uid: m._id, cn: m.cn, v: v(m), s: s(m) }; }).filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; }); }, w = function (m) { return W[m._id] || {}; };
  return { success: true, list: { con: by(function (m) { return m.total || 0; }, function (m) { return m.weekKey === wk ? m.week || 0 : 0; }), learn: by(function (m) { return gdLearnPt(w(m)); }, function (m) { return w(m).login || 0; }), boss: by(function (m) { return w(m).boss || 0; }, function () { return 0; }), pet: by(function (m) { return (P[m._id] || {}).exp || 0; }, function () { return 0; }) } };
}
function gdRankAct(op, u, me, b) {
  switch (op) { case 'ranking': return gdRankView(me); case 'rankIn': return gdRankIn(me); case 'rankClaim': return gdRankClaim(u, me, b); }
  throw new Error('沒有這個公會功能');
}

/* ---------- GM ---------- */
/** 不改資料的查詢 */
function gdAdmRead(op, b) {
  if (op === 'find') { // 搜尋成員：帳號、星語 ID、角色名稱
    var q = String(b.q || '').trim().toLowerCase(), X = socUsers(), rk = {}; if (!q) throw new Error('請輸入帳號、星語 ID 或角色名稱'); rankRead().forEach(function (o) { rk[o.name] = o; });
    var L = Object.keys(X.U).filter(function (n) { var x = X.U[n], o = rk[n], cn = (o && o.d && o.d.ch && o.d.ch.name) || x.cn || ''; x.cn = cn; return n.toLowerCase().indexOf(q) >= 0 || x.sid === q || cn.toLowerCase().indexOf(q) >= 0; }).slice(0, 30).map(function (n) { return X.U[n]; });
    var ms = L.length ? gdRead(L.map(function (x) { return gdM(x.sid); }).concat(L.map(function (x) { return gdP(x.sid); }))) : [], ids = ms.slice(0, L.length).map(function (m) { return m && m.gid; }).filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; }), gs = {}; if (ids.length) gdRead(ids.map(gdG)).forEach(function (g, i) { gs[ids[i]] = g; });
    return { success: true, list: L.map(function (x, i) { var m = ms[i] || {}, p = ms[L.length + i] || {}, g = m.gid && gs[m.gid]; return { name: x.name, uid: x.sid, cn: x.cn, cls: (rk[x.name] || {}).cls || '', lv: (rk[x.name] || x).lv || x.lv, gid: g ? m.gid : '', guild: g ? g.name : '', role: g ? gdRole(g, x.sid) : '', coin: p.coin || 0, total: p.total || 0, cool: m.cool > Date.now() ? m.cool : 0, stuck: p.pending ? p.pending.name : '' }; }) };
  }
  if (op === 'audit') { // 異常傷害：這週和上週；重複獎勵：資源紀錄裡同一個公會交易編號、同一種資源出現兩次
    var out = [], wk = gdWeek(), names = {}, ctx = socUsers(), err = ''; if (gdHasBoss()) gdQuery('', { from: [{ collectionId: gdC('guilds') }], limit: 500 }).forEach(function (g) {
      if ((g.st !== 'ok' && g.st !== 'stop') || g.lv < GD_BOSS_LV) return; names[g._id] = g.name; [wk, gdPrevWk(wk)].forEach(function (w) {
        gdQuery(gdB(g._id, w), { from: [{ collectionId: 'records' }], where: { fieldFilter: { field: { fieldPath: 'flag' }, op: 'GREATER_THAN', value: { stringValue: '' } } }, limit: 50 }).forEach(function (r) { out.push({ t: r.t, gid: g._id, guild: g.name, uid: r.uid, name: ctx.S[r.uid] || '', cn: r.cn, raw: r.raw, dmg: r.dmg, turns: r.turns, sec: r.sec, pw: r.pw, flag: r.flag }); });
      });
    });
    var sh = sheet('ledg'), end = sh.getLastRow(), from = Math.max(2, end - 19999), seen = {}, dup = [], n = 0;
    if (end >= 2) sh.getRange(from, 1, end - from + 1, 7).getValues().forEach(function (r) { if (String(r[4]) !== '星辰公會' || !r[6]) return; n++; var k = [r[1], r[2], r[6]].join('|'), p = seen[k]; if (p) dup.push({ t: dmTime(r[0]), name: String(r[1]), k: RES_NAMES[r[2]] || String(r[2]), d: +r[3] || 0, tx: String(r[6]) }); seen[k] = 1; });
    return { success: true, fights: out.sort(function (a, b2) { return b2.t - a.t; }).slice(0, 200), dup: dup.slice(-200), checked: n };
  }
  if (op === 'rank') { var S = gdRankLast(true); return { success: true, week: gdWeek(), rows: gdRankRows(), last: S ? { week: S.week, at: S.at, re: S.re || 0, rows: S.rows } : null, lastWeek: gdPrevWk(gdWeek()), ready: Date.now() >= Date.parse(gdWeek() + 'T01:05:00+08:00') }; }
  return null;
}
/** 班級專屬公會：名額固定 50 人，只有同班學生能加入。all＝把符合條件的同班學生直接加入 */
function gdAdmClass(u, b, why) {
  var X = socUsers(), cls = String(b.cls || '').trim(), C = gdCfg(), name = gdName(b.name), key = gdNameKey(name), RK = rankRead(), by = {}, id = String(b.lead || '').trim(), ln = X.U[id] ? id : X.S[id]; RK.forEach(function (o) { by[o.name] = o; });
  if (!cls) throw new Error('請選擇班級'); if (!ln) throw new Error('找不到會長的帳號或星語 ID'); if (!by[ln] || by[ln].cls !== cls) throw new Error('會長要是這個班級的學生');
  var who = function (n) { var o = by[n], x = X.U[n]; return { uid: x.sid, name: n, cn: cleanTxt((o.d && o.d.ch && o.d.ch.name) || x.cn || '冒險者', 16), lv: o.lv, pw: 0 }; }, lead = who(ln);
  var mates = b.all === true ? Object.keys(X.U).filter(function (n) { return n !== ln && by[n] && by[n].cls === cls; }).map(who) : [], tx = 'cls-' + uid(), r = gdRun(function (T) {
    var now = Date.now(), gid = '', i, all = [lead].concat(mates), ms = T.get(all.map(function (m) { return gdM(m.uid); })), skip = [], T2 = [];
    if (ms[0] && ms[0].gid) throw new Error('會長已經加入其他公會，請先退出'); for (i = 0; i < 6 && !gid; i++) { var c = gdPickId(lead, tx, i); if (!T.get([gdG(c)])[0]) gid = c; } if (!gid) throw gdRetryErr('請再試一次');
    if (T.get([gdC('guildNames') + '/' + key])[0]) throw new Error('「' + name + '」已經有人使用，請換一個名稱');
    all.forEach(function (m, j) { var why0 = !j ? '' : ms[j] && ms[j].gid ? '已經有公會' : m.lv < C.minJoin ? '未滿 Lv.' + C.minJoin : T2.length >= 50 ? '公會已滿' : ''; if (why0) skip.push(m.name + '（' + why0 + '）'); else T2.push([m, ms[j]]); });
    var g = { name: name, key: key, lv: 1, exp: 0, fund: 0, n: T2.length, appN: 0, leader: lead.uid, leadN: lead.cn, vice: [], elder: [], notice: '', noticeAt: 0, st: 'ok', tx: tx, maker: 'GM', at: now, cls: cls, em: 1, fr: 1, desc: '', minLv: C.minJoin, minPw: 0, join: 'free' }; g.rk = gdRk(g);
    T.set(gdG(gid), g); T.set(gdC('guildNames') + '/' + key, { gid: gid, at: now }); T2.forEach(function (m) { T.set(gdG(gid) + '/members/' + m[0].uid, gdMember(m[0], now)); gdDropApps(T, m[1], m[0].uid); T.set(gdM(m[0].uid), { gid: gid, at: now, cool: 0, apps: {}, inv: {} }); });
    gdLog(T, gid, 'create', 'GM', '建立班級專屬公會「' + name + '」'); return { gid: gid, n: T2.length, skip: skip };
  });
  gdDrop(); gmLog(u, '建立班級公會', name + '（' + r.gid + '）', why, '', { 班級: cls, 會長: ln, 加入: r.n, 略過: r.skip }); return { success: true, gid: r.gid, n: r.n, skip: r.skip };
}
function gdAdmMore(op, u, b, why, gid) {
  if (op === 'tune') return gdTuneSave(u, b.v, why);
  if (op === 'mkClass') return gdAdmClass(u, b, why);
  if (op === 'resettle') {
    if (Date.now() < Date.parse(gdWeek() + 'T01:05:00+08:00')) throw new Error('星期一 01:05 以後才能結算上週'); var S = gdRankLast(true), lw = gdPrevWk(gdWeek()), pick = function (R) { return R.slice(0, 10).map(function (x) { return x.r.score + '. ' + x.name + ' ' + x.score; }); }, N = gdRankDo(lw, true), c = txCache();
    if (c) c.remove('gd_rl_' + gdC('') + lw); gmLog(u, '重新結算公會排行', lw, why, S ? pick(S.rows) : '還沒結算', pick(N.rows)); return { success: true };
  }
  if (op === 'norank') {
    var r = gdRun(function (T) { var g = gdAdmGet(T, gid), to = b.on === true; T.update(gdG(gid), { norank: to || undefined }); gdLog(T, gid, 'gm', 'GM', to ? '公會暫停參加排行' : '公會恢復參加排行'); return { n: g.name, b: !!g.norank, a: to }; }), c2 = txCache();
    if (c2) c2.remove('gd_rk_' + gdC('') + gdWeek()); gmLog(u, b.on === true ? '公會退出排行' : '公會恢復排行', r.n + '（' + gid + '）', why, r.b ? '不參加' : '參加', r.a ? '不參加' : '參加'); return { success: true };
  }
  return null;
}
function gdRankTest(g, lead, mem, U, ok, bad) { // 自我測試的一部分：假裝上週有兩位成員活躍
  var lw = gdPrevWk(gdWeek()), q = gdG(g) + '/quests/' + lw, m0 = GD_RANK.min; GD_RANK.min = 2;
  try {
    gdRun(function (T) { T.set(q, { base: 5, at: 1, paid: {} }); T.set(q + '/who/' + lead.uid, { cn: lead.cn, act: 100, login: 3, word: 5000 }); T.set(q + '/who/' + mem.uid, { cn: mem.cn, act: 99, login: 3 }); T.set(gdRP(lw, g), { n: 99, learn: 9999 }); T.update(gdG(g), { lv: 6 }); });
    var S = gdRankDo(lw, false), x = S.rows[0]; ok('排行：結算不用摘要的數字、學習有上限、除以至少 5 人', x && x.n === 2 && x.learn === Math.round(GD_RANK.cap / 5 * 10) / 10 && x.r.score === 1); gdRun(function (T) { T.update(q + '/who/' + lead.uid, { word: 0 }); }); ok('排行：結算後名次固定', gdRankDo(lw, false).rows[0].learn === x.learn);
    var c0 = gdRead([gdP(lead.uid)])[0].coin || 0; gdRankClaim(U, lead, { week: lw }); gdRankClaim(U, lead, { week: lw }); ok('排行：獎勵只能領一次、活躍值不夠不能領', gdRead([gdP(lead.uid)])[0].coin === c0 + GD_RANK_RW[0].coin && bad(function () { gdRankClaim(U, mem, { week: lw }); }, /活躍值要/));
  } finally { GD_RANK.min = m0; gdRun(function (T) { [q, q + '/who/' + lead.uid, q + '/who/' + mem.uid, gdRP(lw), gdRP(lw, g), gdRP(gdWeek(), g)].forEach(function (p) { T.del(p); }); }); }
}
