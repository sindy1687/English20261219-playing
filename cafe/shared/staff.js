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
  /* 應徵者：每種職業兩位（原本的和新員工），每個營業日換一批 */
  function roll(S, k, lk) { var ab = P.ability[0] + Math.floor(rnd(S) * (P.ability[1] - P.ability[0] + 1)), used = S.workers.concat(S.hire || []).map(function (w) { return w && w.name; }), c, L = (lk ? C.staffName2 : C.staffName).filter(function (n) { return used.indexOf(n) < 0; }); c = { k: k, name: L[Math.floor(rnd(S) * L.length)] || (lk ? '新' : '') + C.job[k].name, ab: ab, sp: Math.round((P.speed[0] + rnd(S) * (P.speed[1] - P.speed[0])) * 100) / 100, wage: pay(k, 1, ab), fee: C.job[k].fee }; if (lk) c.lk = 1; return c; }
  function market(S) { S.hire = []; Object.keys(C.job).forEach(function (k) { S.hire.push(roll(S, k)); }); join(S); }
  function refresh(S) { if (!E.post(S, E.tx(S, 'ad'), 'staff', -P.refresh, '')) return '咖啡幣不夠'; S.day.s.other += P.refresh; market(S); return ''; }
  /* 新員工（規則 13）：每種職業多一位應徵者，lk＝1。舊存檔讀進來時補上，網頁和雲端算出來的人一樣 */
  function join(S) { if (F.crew && S.hire.length && !S.hire.some(function (c) { return c.lk; })) Object.keys(C.job).forEach(function (k) { S.hire.push(roll(S, k, 1)); }); return S; }
  function look(w) { return w.k + (w.lk ? 'b' : ''); }
  function hire(S, k, name) { // name：玩家在畫面上看到的那一位，避免換人後誤按
    var c = S.hire.filter(function (x) { return x.k === k && x.name === name; })[0], e; if (!c) return '這位應徵者已經離開了'; if (S.lv < C.job[k].lv) return C.job[k].lv + ' 級才能僱用' + C.job[k].name; if (list(S).length >= max(S)) return '員工已經滿了，升級後可以僱用更多';
    if (!E.post(S, E.tx(S, 'hire'), 'staff', -c.fee, k)) return '咖啡幣不夠'; S.day.s.other += c.fee; e = C.grid.entry(S);
    S.workers.push({ id: 'w' + (++S.seq), k: k, name: c.name, lv: 1, exp: 0, n: 0, ab: c.ab, sp: c.sp, wage: c.wage, en: 100, mood: P.mood.start, duty: 1, off: {}, sec: 0, owe: 0, rest: 0, gift: -1, think: 0, x: e[0], y: e[1], d: 0, p: [], st: 'idle', t: 0, job: '', carry: '' }); if (c.lk) S.workers[S.workers.length - 1].lk = 1;
    S.hire[S.hire.indexOf(c)] = roll(S, k, c.lk); S.tot.hire = (S.tot.hire || 0) + 1; return '';
  }
  function due(w) { return Math.round(w.wage * Math.min(1, w.sec / F.daySec)); } // 今天到目前為止的薪水
  function plan(S) { return list(S).reduce(function (s, w) { return s + w.owe + (w.duty ? w.wage : due(w)); }, 0); } // 今天打烊時大約要付多少
  function owed(S) { return list(S).reduce(function (s, w) { return s + w.owe; }, 0); }
  function fire(S, id) { // 先付清欠薪和今天的薪水才能離職
    var w = get(S, id); if (!w) return '找不到這位員工'; if (w.job) return '等手上的工作做完再說'; var d = due(w), a = d + w.owe; if (a && !E.post(S, E.tx(S, 'bye'), 'wage', -a, w.k)) return '要先付清薪水 ' + a + ' 咖啡幣'; S.day.s.wage += d; S.workers.splice(S.workers.indexOf(w), 1); return '';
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
