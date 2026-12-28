/**
 * 星辰公會：公會魔王　第三階段（2026/12/28）
 * ---------------------------------------------------------------
 * 要和「星語公會.gs」放在同一個 Apps Script 專案（共用它的登入檢查、Firestore 交易、貢獻幣與錢包交易）。
 * 沒有放這個檔案時，公會其他功能照常使用，公會魔王顯示還沒安裝。
 *
 * 集合（測試模式前面都加 test_）：
 *   guilds/{公會}/bosses/{週一日期}               這週的魔王：難度、鎖定的數值、共同血量 hp、狀態 st（on／dead）
 *   guilds/{公會}/bosses/{週}/who/{uid}           每位成員的有效傷害 dmg、有效參與次數 n、單場最高 best
 *   guilds/{公會}/bosses/{週}/records/{battleId}  每一場的紀錄（回報的傷害、採計的傷害、可疑原因），給 GM 查
 *   guildPlayers/{uid}                            bt＝進行中的挑戰、btr＝上一場的結算結果、daily.bs＝今天挑戰次數、daily.boss＝今天有效參與次數
 *   guildBossRank/{公會}                          跨公會的本週魔王傷害排行
 *   guildConfig/boss                              GM 修改過的數值（沒有就用下面的 GD_BOSS）
 *
 * 一場挑戰：
 *   ① bossStart：雲端檢查公會等級、職位選好的魔王、戰力、今天次數，扣一次次數，發 battleId。同一人同時只能有一場。
 *   ② 玩家在自己的瀏覽器用原本的轉珠系統打（中途不上傳）。
 *   ③ bossEnd：同一筆 Firestore 交易裡扣共同血量、記個人傷害、記每週任務、留下參與獎勵的 pending，再發金幣與貢獻幣。
 *      同一個 battleId 重送，只會回傳第一次的結果。
 * 傷害檢查：戰鬥在玩家的瀏覽器計算，雲端沒有重播。這裡檢查 battleId、回合數、花的時間、開戰時的魔王血量，以及「紀錄的隊伍戰力 × 回合 × k」的上限；
 *   超過上限的部分不算，並記在 records 和 GM 操作紀錄。刻意造假但數字合理的傷害擋不住。
 */
var GD_BOSS = { // 獨立設定：GM 可以在「公會管理」修改；已經開啟的魔王用開啟當下的數值
  on: true, tries: 3, turns: 15, k: 40, // k：每回合平均傷害上限＝隊伍戰力 × k（粗估一般隊伍是它的幾分之一，實測後可以在 GM 調整）
  diff: [ // 初級～地獄級：hp 血量、atk 攻擊力、pw 最低戰力、mul 傷害占比獎勵的倍率
    { hp: 5000000, atk: 3000, pw: 3000, mul: 1 }, { hp: 15000000, atk: 6000, pw: 8000, mul: 1.5 }, { hp: 50000000, atk: 10000, pw: 18000, mul: 2.5 },
    { hp: 150000000, atk: 18000, pw: 30000, mul: 4 }, { hp: 500000000, atk: 30000, pw: 50000, mul: 6 }
  ],
  cd: { fire: 3, water: 4, wood: 3, light: 2, dark: 3 }
};
var GD_BOSS_DN = ['初級', '中級', '高級', '超級', '地獄級'];
var GD_BOSS_EL = ['fire', 'water', 'wood', 'light', 'dark']; // 每週輪換
var GD_BOSS_INFO = { // sk：k 種類、n 數量或數值、every 覺醒後每幾回合一次、t 持續回合
  fire: { name: '烈焰神凰・炎燼', race: '神獸族', skill: '燃燒珠', sk: { k: 'burn', n: 4, every: 3, t: 3 } },
  water: { name: '潮汐龍神・洛海', race: '神獸族', skill: '冰凍珠', sk: { k: 'ice', n: 4, every: 3, t: 2 } },
  wood: { name: '森羅古神・翠穹', race: '神獸族', skill: '生命恢復', sk: { k: 'heal', n: 0.15, every: 3, t: 0 } },
  light: { name: '聖耀天獅・曜星', race: '神獸族', skill: '連擊護盾', sk: { k: 'shield', n: 4, every: 3, t: 2 } },
  dark: { name: '幽月狐神・夜璃', race: '神獸族', skill: '暗盤封印', sk: { k: 'dark', n: 6, every: 3, t: 2 } }
};
var GD_BOSS_RW = { join: { starCoin: 2000, coin: 50 }, kill: { starCoin: 10000, starGem: 100, wishTicket: 50, starShard: 20, coin: 300 },
  share: { starCoin: 20000, coin: 500 } }; // share：打完全部血量（100%）的額外獎勵，依個人傷害占比 × 難度倍率 mul 發。規格沒有寫數字
var GD_BOSS_TIME = { d: [1, 1, 1, 1, 1, 1, 1], h0: 0, h1: 24 }; // 開放時間：d＝星期日～六、h0～h1 點（台灣時間）。GM 可以改
var GD_BOSS_LV = 5, GD_BOSS_PWMAX = 300000; // 戰力紀錄來自遊戲存檔，超過這個數字就用這個數字算上限

function gdBossCfg() {
  var c = txCache(), k = 'gd_boss_' + gdC(''), hit = c && c.get(k), o = hit ? parse(hit) : null;
  if (!o) { o = gdRead([gdC('guildConfig') + '/boss'])[0] || {}; if (c) try { c.put(k, JSON.stringify(o), 300); } catch (e) { } }
  return gdBossClean(o, GD_BOSS);
}
function gdBossClean(x, D) { // 不合理的數字改用 D 的值
  x = x || {}; var L = Array.isArray(x.diff) ? x.diff : [], cd = x.cd || {}, o = { on: typeof x.on === 'boolean' ? x.on : D.on, tries: gdInt(x.tries, 1, 20, D.tries), turns: gdInt(x.turns, 1, 60, D.turns), k: gdInt(x.k, 1, 1000, D.k), cd: {} };
  o.diff = D.diff.map(function (d, i) { var y = L[i] || {}, m = +y.mul; return { hp: gdInt(y.hp, 1000, 1e11, d.hp), atk: gdInt(y.atk, 1, 1e7, d.atk), pw: gdInt(y.pw, 0, 1e7, d.pw), mul: isFinite(m) && y.mul != null ? Math.max(0, Math.min(100, m)) : d.mul }; });
  GD_BOSS_EL.forEach(function (e) { o.cd[e] = gdInt(cd[e], 1, 9, D.cd[e]); }); return o;
}
function gdBossDay() { return !!GD_BOSS_TIME.d[new Date(Date.now() + 28800000).getUTCDay()]; } // 今天有沒有開放
function gdBossNow() { var h = new Date(Date.now() + 28800000).getUTCHours(); return gdBossDay() && h >= GD_BOSS_TIME.h0 && h < GD_BOSS_TIME.h1; }
function gdBossTimeTxt() { var L = [], X = GD_BOSS_TIME; '日一二三四五六'.split('').forEach(function (c, i) { if (X.d[i]) L.push(c); }); return (L.length === 7 ? '每天' : L.length ? '星期' + L.join('、') : '這週暫停') + (L.length && (X.h0 > 0 || X.h1 < 24) ? ' ' + X.h0 + ':00～' + X.h1 + ':00' : ''); }
function gdBossDesc(I) { var s = I.sk; return s.k === 'burn' ? '產生 ' + s.n + ' 顆燃燒珠，碰到就損失 3% 生命' : s.k === 'ice' ? '冰凍 ' + s.n + ' 顆珠 ' + s.t + ' 回合，不能移動' : s.k === 'heal' ? '回復這場已經受到傷害的 ' + Math.round(s.n * 100) + '%' : s.k === 'shield' ? '展開 ' + s.n + ' Combo 護盾 ' + s.t + ' 回合，沒達到時傷害減半' : '隱藏 ' + s.n + ' 顆珠的屬性 ' + s.t + ' 回合'; }
function gdB(gid, wk) { return gdG(gid) + '/bosses/' + wk; }
function gdWeekN(wk) { return Math.floor(Date.parse(wk + 'T00:00:00Z') / 604800000); }
function gdBossEl(wk) { return GD_BOSS_EL[gdWeekN(wk) % 5]; }
function gdBossLast(wk) { return new Date(Date.parse(wk + 'T00:00:00Z') - 604800000).toISOString().slice(0, 10); }
function gdBossTitle(b) { return GD_BOSS_DN[b.diff] + '「' + (GD_BOSS_INFO[b.el] || {}).name + '」'; }
function gdBossShare(b, dmg) { var r = b.hp0 ? dmg / b.hp0 * b.mul : 0; return { starCoin: Math.floor(GD_BOSS_RW.share.starCoin * r), coin: Math.floor(GD_BOSS_RW.share.coin * r) }; }
function gdBossLv(g) { if (g.lv < GD_BOSS_LV) throw new Error('公會 Lv.' + GD_BOSS_LV + ' 開放公會魔王'); }
function gdBossTx(wk, id) { return 'bk-' + wk + '-' + id; } // 擊敗獎勵：每人每週只有一個交易編號，換公會也不能領第二次

/* ---------- 給星語公會.gs 用 ---------- */
/** 今天的「公會魔王」任務要不要打魔王：魔王已開啟、還活著、戰力也夠才要；其他情況用星座關卡代替 */
function gdBossNeed(name, gid, wk) {
  var b = gdRead([gdB(gid, wk)])[0]; return !!(b && b.st === 'on' && gdBossCfg().on && gdBossDay() && gdPower(name) >= b.pw);
}
/** 可以領的擊敗獎勵（這週和上週）。paths：要讀的文件；pick：把讀到的內容變成清單 */
function gdBossDuePaths(gid, id) {
  var wk = gdWeek(), L = []; [wk, gdBossLast(wk)].forEach(function (w) { L.push(gdB(gid, w), gdB(gid, w) + '/who/' + id, gdP(id) + '/receipts/' + gdBossTx(w, id)); }); return L;
}
function gdBossDuePick(r) {
  var wk = gdWeek(), out = []; [wk, gdBossLast(wk)].forEach(function (w, i) {
    var b = r[i * 3], m = r[i * 3 + 1]; if (!b || b.st !== 'dead' || !m || !m.n || r[i * 3 + 2]) return;
    out.push({ week: w, name: gdBossTitle(b), dmg: m.dmg || 0, pct: Math.round((m.dmg || 0) / b.hp0 * 1000) / 10, base: GD_BOSS_RW.kill, share: gdBossShare(b, m.dmg || 0) });
  }); return out;
}

/* ---------- 開啟魔王 ---------- */
function gdBossOpen(me, x) { // 會長、副會長選難度。這週還沒有人挑戰以前可以改
  var C = gdBossCfg(), i = Math.floor(+x), wk = gdWeek(), el = gdBossEl(wk), d = C.diff[i]; if (!C.on) throw new Error('公會魔王目前暫停開放'); if (!d) throw new Error('沒有這個難度');
  return gdRun(function (T) {
    var A = gdActor(T, me, 'boss'), p = gdB(A.gid, wk), b = T.get([p])[0]; gdBossLv(A.g);
    if (b && b.diff === i) return { already: true };
    if (b && b.used) throw new Error('已經有成員開始挑戰，這週不能再換難度');
    b = { el: el, diff: i, hp: d.hp, hp0: d.hp, atk: d.atk, pw: d.pw, mul: d.mul, cd: C.cd[el], st: 'on', at: Date.now(), by: me.cn, used: false };
    T.set(p, b); gdLog(T, A.gid, 'boss', me.cn, '開啟' + gdBossTitle(b) + '，大家一起挑戰！'); return {};
  });
}

/* ---------- 開始與結算 ---------- */
function gdBossPack(b, bt, left, C) {
  var I = GD_BOSS_INFO[b.el]; return { id: bt.id, left: left, turns: C.turns, hp: bt.hp, hp0: b.hp0, boss: { name: I.name, el: b.el, atk: b.atk, cd: b.cd, sk: I.sk, skill: I.skill, desc: gdBossDesc(I) } };
}
function gdBossStart(u, me, b) {
  var req = gdTxOk(b.txid), C = gdBossCfg(), pw = gdPower(u.name); if (!C.on) throw new Error('公會魔王目前暫停開放');
  var go = function () {
    return gdRun(function (T) {
      var A = gdMine(T, me), now = Date.now(), day = gdDay(), wk = gdWeek(), p = gdB(A.gid, wk), B = T.get([p])[0], D = gdDaily(A.p, day), bt = A.p.bt; gdBossLv(A.g);
      if (!B) throw new Error('會長或副會長還沒有選擇這週的魔王');
      if (bt && bt.req === req && bt.week === wk && bt.gid === A.gid) return gdBossPack(B, bt, Math.max(0, C.tries - (D.bs || 0)), C); // 回應遺失後重送：同一場
      if (A.p.btr && A.p.btr.req === req) throw new Error('這場挑戰已經結算了');
      if (!gdBossNow()) throw new Error('現在不是公會魔王的開放時間（' + gdBossTimeTxt() + '）');
      if (B.st !== 'on') throw new Error('這週的魔王已經被擊敗了，下週一再來挑戰');
      if (pw < B.pw) { var e = new Error('隊伍戰力要 ' + B.pw + ' 才能挑戰（你的紀錄是 ' + pw + '，剛提升的話請先存檔）'); e.gdPw = true; throw e; }
      if ((D.bs || 0) >= C.tries) throw new Error('今天已經挑戰 ' + C.tries + ' 次了，明天再來');
      if (bt && b.drop !== true && now - bt.at < 3600000) throw new Error('上一場挑戰還沒有結算，不能同時開始第二場');
      D.bs = (D.bs || 0) + 1; bt = { id: 'gb-' + uid(), req: req, gid: A.gid, week: wk, at: now, hp: B.hp, pw: Math.min(GD_BOSS_PWMAX, pw) };
      T.set(gdP(me.uid), Object.assign({}, A.p, { day: day, daily: D, bt: bt })); if (!B.used) T.update(p, { used: true });
      return gdBossPack(B, bt, C.tries - D.bs, C);
    });
  };
  try { return go(); } catch (e) { if (!e.gdPw) throw e; pw = gdPower(u.name, true); return go(); } // 戰力有 10 分鐘快取：不夠時重新讀一次存檔
}
function gdBossEnd(u, me, b) {
  var id = String(b.id || ''); if (!/^gb-[\w-]{8,60}$/.test(id)) throw new Error('戰鬥編號不正確');
    if (b.push) withLock(function () { walletPush(u, b.push.wallet, b.push.at, b.push.log); }); // 結算本身由 Firestore 交易保證只算一次，不用佔住全站的鎖
    var C = gdBossCfg(), pp = gdP(me.uid), flags, r = gdRun(function (T) {
      var p = T.get([pp])[0] || {}, bt = p.bt, now = Date.now(), wk = gdWeek(), day = gdDay(), last = p.btr; flags = [];
      if (last && last.id === id) return { res: parse(last.res), again: true, d: p.pending && p.pending.tx === id ? p.pending : null };
      if (!bt || bt.id !== id) throw new Error('找不到這場戰鬥，可能已經放棄或結算過了');
      var A = gdMine(T, me); p = Object.assign({}, A.p); if (p.pending) throw gdRetryErr('上一筆公會交易還在處理，請再試一次');
      var sec = (now - bt.at) / 1000, turns = gdInt(b.turns, 0, 9999, 0), raw = gdInt(b.dmg, 0, 1e13, 0), cap = Math.floor(bt.pw * C.k * Math.min(turns, C.turns)), res = { dmg: 0, raw: raw, hp: 0, hp0: 0, kill: false, dead: false, void: '', coin: 0, gold: 0 };
      delete p.bt;
      if (bt.gid !== A.gid) { res.void = '你已經離開開始挑戰時的公會，這場不採計'; p.btr = { id: id, req: bt.req, res: JSON.stringify(res) }; T.set(pp, p); return { res: res }; }
      var bp = gdB(bt.gid, bt.week), wp = bp + '/who/' + me.uid, qp = gdG(bt.gid) + '/quests/' + bt.week + '/who/' + me.uid, q = T.get([bp, wp, qp]), B = q[0], W = q[1] || {}, QW = q[2]; if (!B) throw new Error('找不到這週的魔王');
      if (bt.week !== wk && sec > 3600) res.void = '已經換到新的一週，上週的挑戰不再採計';
      else if (raw > 0 && (turns < 1 || turns > C.turns)) { res.void = '回合數不正確，這場不採計'; flags.push('回合數 ' + turns); }
      else if (raw > 0 && sec < turns) { res.void = '戰鬥時間不正確，這場不採計'; flags.push('時間太短：' + turns + ' 回合只用 ' + Math.round(sec) + ' 秒'); }
      else if (raw > 0 && sec < turns * 2) flags.push('時間偏短：' + turns + ' 回合用 ' + Math.round(sec) + ' 秒');
      if (!res.void && raw > cap) flags.push('傷害超過上限 ' + cap);
      var valid = !res.void && raw > 0, hit = valid && B.st === 'on' ? Math.min(raw, cap, bt.hp, B.hp) : 0, hp = Math.max(0, B.hp - hit);
      res.dmg = hit; res.hp = hp; res.hp0 = B.hp0; res.kill = hit > 0 && hp === 0; res.dead = hp === 0; res.late = valid && B.st !== 'on';
      if (hit) {
        T.update(bp, res.kill ? { hp: 0, st: 'dead', killAt: now, killBy: me.cn } : { hp: hp });
        T.set(gdC('guildBossRank') + '/' + bt.gid, { rk: gdWeekN(bt.week) * 1e12 + Math.min(999999999999, B.hp0 - hp), week: bt.week, dmg: B.hp0 - hp, diff: B.diff, el: B.el, killAt: res.kill ? now : 0 });
        T.set(qp, Object.assign({}, QW || {}, { cn: me.cn, boss: ((QW || {}).boss || 0) + hit }));
        if (res.kill && gdHasGrow()) gdPetAdd(T, bt.gid, A.g, null, GD_PET_EXP.boss);
        if (res.kill) gdLog(T, bt.gid, 'boss', me.cn, '給出最後一擊，公會合力擊敗' + gdBossTitle(B) + '！有參與的成員都可以領獎');
      }
      if (valid) {
        T.set(wp, { cn: me.cn, dmg: (W.dmg || 0) + hit, n: (W.n || 0) + 1, best: Math.max(W.best || 0, hit), at: now });
        var D = gdDaily(p, day); D.boss = (D.boss || 0) + 1; p.day = day; p.daily = D; res.gold = GD_BOSS_RW.join.starCoin; res.coin = GD_BOSS_RW.join.coin;
        p.pending = { kind: 'boss', item: 'join', name: '公會魔王參與獎勵', w: { starCoin: res.gold }, coin: res.coin, con: res.coin, tx: id, gid: bt.gid, mAt: A.m.at, day: day, cn: me.cn, ch: gdCharge(), sq: gdSeq(p), ts: { bc: 1 } }; p.sq = p.pending.sq;
      }
      res.my = (W.dmg || 0) + hit;
      T.set(bp + '/records/' + id, { t: now, uid: me.uid, cn: me.cn, dmg: hit, raw: raw, turns: turns, combo: gdInt(b.combo, 0, 9999, 0), sec: Math.round(sec), pw: bt.pw, flag: flags.join('；') });
      p.btr = { id: id, req: bt.req, res: JSON.stringify(res) }; T.set(pp, p); return { res: res, d: p.pending, gid: bt.gid, g: A.g };
    });
    if (r.d) gdFinish(u, me, r.d); if (r.g && r.res.dmg && gdHasRank()) gdRankTouch(r.gid, r.g);
    if (flags.length) try { gmLog({ name: '系統', role: '' }, '公會魔王可疑戰鬥', u.name, flags.join('；'), { 回報傷害: r.res.raw }, { 採計傷害: r.res.dmg }); } catch (e) { }
    return Object.assign({}, r.res, r.again ? { already: true } : {}, gdWal(u));
}
/** 擊敗獎勵：公會有擊敗、自己有有效參與、現在還在這個公會。這週和上週的可以領 */
function gdBossClaim(u, me, b) {
  var wk = gdWeek(), w = String(b.week || ''); if (w !== wk && w !== gdBossLast(wk)) throw new Error('這週的擊敗獎勵已經過期');
  var A0 = gdMyGuild(me), r = gdRead([gdB(A0.gid, w), gdB(A0.gid, w) + '/who/' + me.uid]), B = r[0], m = r[1]; // 擊敗後血量和個人傷害都不會再變
  if (!B || B.st !== 'dead') throw new Error('魔王還沒有被擊敗'); if (!m || !m.n) throw new Error('你沒有參與這次的討伐');
  var s = gdBossShare(B, m.dmg || 0), K = GD_BOSS_RW.kill, n = K.coin + s.coin;
  return Object.assign({ coin: n }, gdTrade(u, me, gdBossTx(w, me.uid), b, function (A) {
    if (A.gid !== A0.gid) throw new Error('公會已經變更，請重新打開');
    return { kind: 'boss', item: 'kill', name: '公會魔王擊敗獎勵', w: { starCoin: K.starCoin + s.starCoin, starGem: K.starGem, wishTicket: K.wishTicket, starShard: K.starShard }, coin: n, con: n, ts: { bk: 1 } };
  }));
}

/* ---------- 給網頁看的資料 ---------- */
function gdBossView(u, me) {
  var A = gdMyGuild(me), C = gdBossCfg(), wk = gdWeek(), el = gdBossEl(wk), I = GD_BOSS_INFO[el], pw = gdPower(u.name), out = { success: true, lv: A.g.lv, need: GD_BOSS_LV, open: A.g.lv >= GD_BOSS_LV, off: !C.on, shut: !gdBossNow(), time: gdBossTimeTxt(), week: wk, pw: pw, can: gdCan(A.role, 'boss') };
  if (!out.open) return out;
  var r = gdRead([gdP(me.uid)].concat(gdBossDuePaths(A.gid, me.uid))), p = r[0] || {}, B = r[1], D = gdDaily(p, gdDay());
  out.info = { name: I.name, el: el, race: I.race, cd: B ? B.cd : C.cd[el], skill: I.skill, desc: gdBossDesc(I) };
  out.diffs = C.diff.map(function (d, i) { return { name: GD_BOSS_DN[i], hp: d.hp, atk: d.atk, pw: d.pw, mul: d.mul }; });
  out.coin = p.coin || 0; out.tries = C.tries; out.turns = C.turns; out.left = Math.max(0, C.tries - (D.bs || 0)); out.bt = p.bt ? { id: p.bt.id, at: p.bt.at } : null;
  out.rw = { join: GD_BOSS_RW.join, kill: GD_BOSS_RW.kill, share: GD_BOSS_RW.share }; out.due = gdBossDuePick(r.slice(1));
  out.b = B ? { diff: B.diff, name: GD_BOSS_DN[B.diff], hp: B.hp, hp0: B.hp0, atk: B.atk, pw: B.pw, mul: B.mul, st: B.st, killBy: B.killBy || '', killAt: B.killAt || 0, used: !!B.used } : null;
  out.list = B && B.used ? gdQuery(gdB(A.gid, wk), gdQ('who', 'dmg', true, 60)).map(function (m) { return { uid: m._id, cn: m.cn, dmg: m.dmg, n: m.n, best: m.best }; }) : [];
  return out;
}
function gdBossRank() { // 跨公會：本週魔王傷害（快取 60 秒）
  var c = txCache(), k = 'gd_brk_' + gdC(''), wk = gdWeek(), hit = c && c.get(k), o = hit ? parse(hit) : null; if (o && o.wk === wk) return o.L;
  var L = gdQuery('', gdQ(gdC('guildBossRank'), 'rk', true, 50)).filter(function (x) { return x.week === wk; }), gs = L.length ? gdRead(L.map(function (x) { return gdG(x._id); })) : [];
  L = L.map(function (x, i) { var g = gs[i]; return g && g.st === 'ok' ? { gid: x._id, name: g.name, em: g.em, fr: g.fr, cert: g.cert || 0, lv: g.lv, dmg: x.dmg, diff: GD_BOSS_DN[x.diff], kill: !!x.killAt } : null; }).filter(Boolean);
  if (c) try { c.put(k, JSON.stringify({ wk: wk, L: L }), 60); } catch (e) { } return L;
}
function gdBossAct(op, u, me, b) {
  switch (op) {
    case 'boss': return gdBossView(u, me);
    case 'bossRank': return { success: true, list: gdBossRank() };
    case 'bossOpen': return gdBossOpen(me, b.diff);
    case 'bossStart': return gdBossStart(u, me, b);
    case 'bossEnd': return gdBossEnd(u, me, b);
    case 'bossClaim': return gdBossClaim(u, me, b);
  }
  throw new Error('沒有這個公會功能');
}

/* ---------- GM：修改數值、查看這週的紀錄 ---------- */
function gdBossSave(u, x, why) {
  var old = gdBossCfg(), N = gdBossClean(x, old), c = txCache(); gdRun(function (T) { T.set(gdC('guildConfig') + '/boss', N); });
  if (c) c.remove('gd_boss_' + gdC('')); gmLog(u, '修改公會魔王數值', '公會系統', why, old, N); return { success: true };
}
function gdBossAdm(gid) {
  var wk = gdWeek(), B = gdRead([gdB(gid, wk)])[0]; if (!B) return null;
  return { name: gdBossTitle(B), hp: B.hp, hp0: B.hp0, st: B.st, recs: gdQuery(gdB(gid, wk), gdQ('records', 't', true, 100)).map(function (r) { return { t: r.t, uid: r.uid, cn: r.cn, dmg: r.dmg, raw: r.raw, turns: r.turns, sec: r.sec, pw: r.pw, flag: r.flag || '' }; }) };
}
