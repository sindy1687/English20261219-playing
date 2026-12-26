/* 星語大陸：遊戲規則（怪物 AI、傷害、掉落、等級、背包）。不依賴 Colyseus，測試可以直接執行。
 * 玩家只能送「按了什麼鍵、想做什麼」；位置、傷害、掉落、經驗都在這裡決定。 */
'use strict';
const D = require('../world/shared/data.js'), P = require('../world/shared/physics.js');
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MAPS = { 'star-forest': require('../world/shared/maps/star-forest.js'), 'moon-library': require('../world/shared/maps/moon-library.js') };
const LOOT_OWN = 10000, LOOT_LIFE = 60000, HURT_SAFE = 1100, REVIVE = 3000;

const today = now => new Date(now + 8 * 3600e3).toISOString().slice(0, 10); // 台灣日期
function cleanDay(d) { const L = d && Array.isArray(d.q) ? d.q.filter(x => Array.isArray(x) && ['any', 'pick', 'kill'].includes(x[0]) && (x[0] !== 'kill' || has(D.MOBS, x[1]))).slice(0, 3).map(x => [x[0], x[0] === 'kill' ? x[1] : '', clamp(Math.floor(+x[2]) || 1, 1, 999), clamp(Math.floor(+x[3]) || 0, 0, 999), x[4] ? 1 : 0]) : []; return L.length === 3 && /^\d{4}-\d\d-\d\d$/.test(d.d) ? { d: d.d, q: L, p: /^\d{4}-\d\d-\d\d$/.test(d.p) ? d.p : '' } : null; }
function cleanSave(s) { // 讀回來的存檔一律重新檢查
  s = s && typeof s === 'object' ? s : {}; const lv = clamp(Math.floor(+s.lv) || 1, 1, D.MAX_LV), bag = [], eq = {};
  (Array.isArray(s.bag) ? s.bag : D.FIRST.bag).forEach(x => { if (Array.isArray(x) && has(D.ITEMS, x[0]) && bag.length < D.BAG) bag.push([x[0], clamp(Math.floor(+x[1]) || 1, 1, D.STACK)]); });
  Object.keys(D.SLOTS).forEach(k => { const i = s.eq && s.eq[k]; if (has(D.ITEMS, i) && D.ITEMS[i].type === k) eq[k] = i; });
  const q = s.q || {}, i = clamp(Math.floor(+q.i) || 0, 0, D.QUESTS.length);
  return { gold: clamp(Math.floor(+s.gold) || 0, 0, D.GOLD), q: { i, on: q.on && i < D.QUESTS.length ? 1 : 0, n: clamp(Math.floor(+q.n) || 0, 0, 999) }, day: cleanDay(s.day), map: typeof s.map === 'string' ? s.map : '', lv, exp: clamp(Math.floor(+s.exp) || 0, 0, D.need(lv) - 1), hp: +s.hp > 0 ? Math.floor(+s.hp) : 0, mp: +s.mp >= 0 ? Math.floor(+s.mp) : -1, bag, eq, bar: Array.from({ length: D.BAR }, (_, i) => barOk((s.bar || D.FIRST.bar)[i]) ? (s.bar || D.FIRST.bar)[i] : '') };
}
function barOk(v) { return v === '' || typeof v === 'string' && (v.startsWith('s:') && v !== 's:hit' && has(D.SKILLS, v.slice(2)) || v.startsWith('i:') && has(D.ITEMS, v.slice(2)) && D.ITEMS[v.slice(2)].type === 'use'); }

class World {
  constructor(map, o = {}) { this.map = map; this.rand = o.rand || Math.random; this.now = o.now || Date.now; this.mates = o.mates || (() => null); this.rate = o.rate || (() => 1); this.t = 0; this.players = new Map(); this.drops = new Map(); this.fx = []; this.did = 0; this.mobs = map.spawns.map((s, i) => this.birth({ id: i, sp: s, kind: s.mob })); }
  birth(m) { const d = D.MOBS[m.kind], s = m.sp; return Object.assign(m, { d, x: s.x1 + this.rand() * (s.x2 - s.x1), y: s.y, f: this.rand() < .5 ? 1 : -1, hp: d.hp, st: 'idle', until: this.t + 500 + this.rand() * 1500, cd: 0, dmg: new Map(), tar: null, vx: 0 }); }
  /* ---------- 玩家 ---------- */
  add(id, who, save) {
    const s = cleanSave(save), g = who.to && this.map.portals.find(x => x.id === who.to.gate), b = g ? P.body(g.x, g.y) : P.body(this.map.spawn[0] + Math.round((this.rand() - .5) * 120), this.map.spawn[1]); b.g = 1;
    const p = { id, uid: who.uid, n: who.n, ch: D.CHARS.includes(who.ch) ? who.ch : 'explorer', b, lv: s.lv, exp: s.exp, bag: s.bag, eq: s.eq, bar: s.bar, gold: s.gold, qs: s.q, day: s.day, bonus: clamp(Math.floor(+who.bonus) || 0, 0, 5), to: null, qd: true, q: [], seq: 0, tok: 6, last: this.t, cds: {}, atk: 0, act: '', dead: 0, safe: this.t + 2000, fight: -1e9, reg: this.t, dirty: true, inv: true, save: false };
    p.s = D.stats(p.lv, p.eq); p.hp = Math.min(s.hp || p.s.hp, p.s.hp); p.mp = s.mp < 0 ? p.s.mp : Math.min(s.mp, p.s.mp); this.players.set(id, p); this.today(p); return p;
  }
  remove(id) { const p = this.players.get(id); this.players.delete(id); this.mobs.forEach(m => { m.dmg.delete(id); if (m.tar === id) m.tar = null; }); return p; }
  dump(p) { return { v: 1, lv: p.lv, exp: p.exp, hp: Math.max(1, Math.round(p.hp)), mp: Math.round(p.mp), bag: p.bag.map(x => x.slice()), eq: Object.assign({}, p.eq), bar: p.bar.slice(), gold: p.gold, q: Object.assign({}, p.qs), day: p.day, map: p.to ? p.to.map : this.map.id }; } // 沒有座標：每次都從入口開始
  /** 一批按鍵：seq 是最後一格的編號。超過真實時間能走的量會排隊，太多就丟掉，改快網頁的時鐘也不會走得更快 */
  input(id, seq, keys) {
    const p = this.players.get(id); if (!p || !Number.isSafeInteger(seq) || !Array.isArray(keys) || !keys.length || keys.length > 12) return; let n = seq - keys.length;
    for (const k of keys) { n++; if (n <= (p.q.length ? p.q[p.q.length - 1][0] : p.seq)) continue; if (n > p.seq + 100000) return; p.q.push([n, Number.isInteger(k) ? k & 31 : 0]); } while (p.q.length > 40) p.q.shift();
  }
  move(p, dt) {
    p.tok = Math.min(24, p.tok + dt * P.HZ / 1000); let moved = false;
    while (p.q.length && p.tok >= 1) { const [n, k] = p.q.shift(); p.seq = n; p.tok--; moved = true; if (!p.dead && !p.to) P.step(p.b, k, this.map); }
    if (moved) p.last = this.t; else if (this.t - p.last > 400) for (let i = 0, n = Math.min(4, Math.floor(p.tok)); i < n; i++) { p.tok--; if (!p.dead && !p.b.c) P.step(p.b, 0, this.map); } // 沒有收到按鍵：不會停在半空中
    if (p.b.y > this.map.h + 200) { p.b.x = this.map.spawn[0]; p.b.y = this.map.spawn[1]; p.b.vy = 0; }
  }
  skill(id, key) {
    const p = this.players.get(id), k = has(D.SKILLS, key) && D.SKILLS[key]; if (!p || !k || p.dead || p.to || p.b.c || p.lv < k.lv || this.t < (p.cds[key] || 0) || this.t < (p.cds.all || 0) || p.mp < k.mp) return false;
    p.cds[key] = this.t + k.cd - 40; p.cds.all = this.t + 300; p.mp -= k.mp; p.atk = p.atk + 1 & 255; p.act = key; p.dirty = true; this.fx.push({ t: 'act', p: id, k: key });
    if (k.heal) { this.heal(p, Math.round(p.s.hp * k.heal), 0); return true; }
    const L = this.mobs.filter(m => m.st !== 'dead' && (dx => dx * p.b.f > -m.d.w / 2 && Math.abs(dx) - m.d.w / 2 <= k.range)(m.x - p.b.x) && m.y - m.d.h < p.b.y + 12 && m.y > p.b.y - k.high).sort((a, b) => Math.abs(a.x - p.b.x) - Math.abs(b.x - p.b.x)).slice(0, k.max);
    L.forEach(m => { const c = this.rand() < .1, v = Math.max(1, Math.round((p.s.atk * k.mul * (.88 + this.rand() * .24) - m.d.def) * (c ? 1.6 : 1))); this.hitMob(m, p, v, c); }); return true;
  }
  heal(p, hp, mp) { const a = Math.min(hp, p.s.hp - p.hp), b = Math.min(mp, p.s.mp - p.mp); p.hp += a; p.mp += b; p.dirty = true; if (hp) this.fx.push({ t: 'heal', p: p.id, v: Math.round(a) }); }
  hitMob(m, p, v, c) {
    v = Math.min(v, m.hp); m.hp -= v; m.dmg.set(p.id, (m.dmg.get(p.id) || 0) + v); p.fight = this.t; this.fx.push({ t: 'hit', m: m.id, p: p.id, v, c: c ? 1 : 0 }); if (m.hp <= 0) return this.kill(m);
    m.tar = m.tar && this.players.has(m.tar) ? m.tar : p.id; if (m.st !== 'wind' || !m.d.area) { m.st = 'hurt'; m.until = this.t + 260; m.vx = (m.x > p.b.x ? 1 : -1) * (m.d.area ? 25 : 90); }
  }
  kill(m) {
    m.st = 'dead'; m.until = this.t + m.d.respawn; const tot = [...m.dmg.values()].reduce((a, b) => a + b, 0) || 1; let top = '', best = 0;
    const G = new Map(), gold = m.d.gold[0] + this.rand() * (m.d.gold[1] - m.d.gold[0]); // 同隊的傷害合在一起，經驗和晨星幣由附近的隊友平分，每多一人加成 10%
    m.dmg.forEach((v, id) => { const p = this.players.get(id); if (!p) return; if (v > best) { best = v; top = p.uid; } const t = this.mates(p.uid), g = G.get(t || id) || { v: 0, m: new Set() }; g.v += v; g.m.add(p); if (t) this.players.forEach(q => { if (t.has(q.uid) && !q.dead && !q.to && Math.abs(q.b.x - m.x) < D.NEAR && Math.abs(q.b.y - m.y) < D.NEAR) g.m.add(q); }); G.set(t || id, g); });
    G.forEach(g => { const n = g.m.size, k = g.v / tot * (1 + .1 * (n - 1)) / n; g.m.forEach(p => { this.exp(p, Math.max(1, Math.round(m.d.exp * k * (p.lv > m.d.lv + 8 ? .2 : 1) * (1 + p.bonus * .05) * this.rate()))); this.coin(p, Math.max(1, Math.round(gold * k))); this.count(p, 'kill', m.kind); }); });
    let i = 0; m.d.drops.forEach(([it, r]) => { if (this.rand() < r) this.drop(it, m.x + (i++ - 1) * 34, m.sp.y, top); }); m.dmg.clear(); m.tar = null;
  }
  drop(it, x, y, own) { if (this.drops.size >= 120) this.drops.delete(this.drops.keys().next().value); const id = String(++this.did); x = clamp(x, 20, this.map.w - 20); const tops = this.map.solids.map(s => x > s[0] && x < s[0] + s[2] ? s[1] : 1e9).concat(this.map.plats.map(s => x > s.x1 && x < s.x2 ? s.y : 1e9)).filter(t => t >= y - 2); this.drops.set(id, { id, it, x: Math.round(x), y: Math.min(...tops, this.map.h), own, free: this.t + LOOT_OWN, end: this.t + LOOT_LIFE }); }
  exp(p, v) {
    if (p.lv >= D.MAX_LV) return; p.exp += v; p.dirty = true; this.fx.push({ t: 'exp', p: p.id, v }); let up = false;
    while (p.lv < D.MAX_LV && p.exp >= D.need(p.lv)) { p.exp -= D.need(p.lv); p.lv++; up = true; } if (p.lv >= D.MAX_LV) p.exp = 0;
    if (up) { p.s = D.stats(p.lv, p.eq); if (!p.dead) { p.hp = p.s.hp; p.mp = p.s.mp; } p.save = true; this.fx.push({ t: 'lv', p: p.id, v: p.lv }); }
  }
  hurt(p, v, from) {
    if (p.dead || p.to || this.t < p.safe) return; v = Math.max(1, Math.round(v * (.9 + this.rand() * .2) - p.s.def)); p.hp = Math.max(0, p.hp - v); p.safe = this.t + HURT_SAFE; p.fight = this.t; p.dirty = true; this.fx.push({ t: 'hurt', p: p.id, v });
    if (!p.hp) { p.dead = this.t + REVIVE; p.q.length = 0; p.b.c = 0; p.save = true; this.fx.push({ t: 'die', p: p.id }); this.mobs.forEach(m => { if (m.tar === p.id) m.tar = null; }); return; }
    p.b.c = 0; p.b.g = 0; p.b.k = 16; p.b.vx = (p.b.x >= from ? 1 : -1) * 210; p.b.vy = -260;
  }
  revive(id) { const p = this.players.get(id); if (!p || !p.dead || this.t < p.dead) return false; const b = P.body(this.map.spawn[0], this.map.spawn[1]); b.g = 1; Object.assign(p.b, b); p.dead = 0; p.hp = Math.ceil(p.s.hp / 2); p.mp = Math.ceil(p.s.mp / 2); p.safe = this.t + 2500; p.dirty = true; return true; }
  /** true＝同一張圖傳送；{ map, gate }＝換地圖；字串＝不能傳送的原因 */
  portal(id) { const p = this.players.get(id); if (!p || p.dead || p.to || !p.b.g || this.t < (p.cds.gate || 0)) return false; const a = this.map.portals.find(g => Math.abs(g.x - p.b.x) < 42 && Math.abs(g.y - p.b.y) < 8); if (a && a.map) { const m = MAPS[a.map]; p.cds.gate = this.t + 900; if (p.lv < m.lv) return m.name + '要 ' + m.lv + ' 級才能進入'; p.to = { map: a.map, gate: a.to }; p.q.length = 0; return p.to; } const z = a && this.map.portals.find(g => g.id === a.to); if (!z) return false; p.cds.gate = this.t + 900; Object.assign(p.b, P.body(z.x, z.y), { g: 1, f: p.b.f }); p.safe = Math.max(p.safe, this.t + 1200); this.fx.push({ t: 'gate', p: id }); return true; }
  /* ---------- 背包 ---------- */
  give(p, it, n) { const type = D.ITEMS[it].type, stack = type === 'etc' || type === 'use'; if (stack) { const x = p.bag.find(y => y[0] === it && y[1] + n <= D.STACK); if (x) { x[1] += n; p.inv = true; return true; } } if (p.bag.length >= D.BAG) return false; p.bag.push([it, n]); p.inv = true; return true; }
  take(p, i) { const x = p.bag[i]; if (--x[1] <= 0) p.bag.splice(i, 1); p.inv = true; }
  pick(id) {
    const p = this.players.get(id); if (!p || p.dead || p.to || this.t < (p.cds.pick || 0)) return ''; const T = this.mates(p.uid); p.cds.pick = this.t + 120; let best = null, far = 1e9; this.drops.forEach(d => { const x = Math.abs(d.x - p.b.x); if (x < 60 && Math.abs(d.y - p.b.y) < 50 && x < far && (!d.own || d.own === p.uid || T && T.has(d.own) || this.t >= d.free)) { best = d; far = x; } });
    if (!best) return ''; if (!this.give(p, best.it, 1)) return 'full'; this.drops.delete(best.id); p.save = true; this.count(p, 'pick'); this.fx.push({ t: 'pick', p: id, k: best.it }); return best.it;
  }
  use(id, it) { const p = this.players.get(id), d = has(D.ITEMS, it) && D.ITEMS[it]; if (!p || p.dead || p.to || !d || d.type !== 'use' || this.t < (p.cds.use || 0)) return false; const i = p.bag.findIndex(x => x[0] === it); if (i < 0 || (!d.hp || p.hp >= p.s.hp) && (!d.mp || p.mp >= p.s.mp)) return false; p.cds.use = this.t + 600; this.take(p, i); this.heal(p, d.hp || 0, d.mp || 0); return true; }
  equip(id, it) { const p = this.players.get(id), d = has(D.ITEMS, it) && D.ITEMS[it]; if (!p || p.dead || p.to || !d || !has(D.SLOTS, d.type) || p.lv < d.lv) return false; const i = p.bag.findIndex(x => x[0] === it); if (i < 0) return false; this.take(p, i); if (p.eq[d.type]) p.bag.push([p.eq[d.type], 1]); p.eq[d.type] = it; this.fit(p); return true; }
  unequip(id, slot) { const p = this.players.get(id); if (!p || p.dead || p.to || !has(D.SLOTS, slot) || !p.eq[slot] || p.bag.length >= D.BAG) return false; p.bag.push([p.eq[slot], 1]); delete p.eq[slot]; this.fit(p); return true; }
  fit(p) { p.s = D.stats(p.lv, p.eq); p.hp = Math.min(p.hp, p.s.hp); p.mp = Math.min(p.mp, p.s.mp); p.inv = p.dirty = p.save = true; }
  setBar(id, bar) { const p = this.players.get(id); if (!p || !Array.isArray(bar) || bar.length !== D.BAR || !bar.every(barOk)) return false; p.bar = bar.slice(); p.inv = p.save = true; return true; }
  /* ---------- 晨星幣、任務、商店 ---------- */
  coin(p, n) { p.gold = clamp(p.gold + n, 0, D.GOLD); p.inv = true; if (n > 0) this.fx.push({ t: 'gold', p: p.id, v: n }); }
  today(p) { const d = today(this.now()); if (!p.day || p.day.d !== d) { const o = p.day; p.day = { d, q: D.daily(p.lv, d), p: o ? o.q.every(x => x[4]) ? o.d : o.p : '' }; p.qd = true; } return p.day; } // 台灣時間換日；p 是最近一次全部領完的日期，過了午夜還能領學院獎勵
  count(p, k, kind) { const q = D.QUESTS[p.qs.i]; if (k === 'kill' && q && p.qs.on && q.kill && q.kill[0] === kind && p.qs.n < q.kill[1]) { p.qs.n++; p.qd = true; } this.today(p).q.forEach(x => { if (x[3] < x[2] && (k === 'pick' ? x[0] === 'pick' : x[0] === 'any' || x[0] === 'kill' && x[1] === kind)) { x[3]++; p.qd = true; } }); }
  npc(p, id) { return !p.dead && !p.to && (this.map.npcs || []).find(n => (!id || n.id === id) && Math.abs(n.x - p.b.x) < 90 && Math.abs(n.y - p.b.y) < 40); }
  have(p, it) { return p.bag.reduce((n, x) => n + (x[0] === it ? x[1] : 0), 0); }
  drain(p, it, n) { for (let i = p.bag.length - 1; i >= 0 && n > 0; i--) if (p.bag[i][0] === it) { const k = Math.min(n, p.bag[i][1]); n -= k; if (!(p.bag[i][1] -= k)) p.bag.splice(i, 1); } p.inv = true; }
  /** 接任務或回報任務；回傳字串＝不行的原因 */
  quest(id) {
    const p = this.players.get(id), q = p && D.QUESTS[p.qs.i]; if (!q || !this.npc(p, q.npc)) return '請到' + (q ? D.NPCS[q.npc].name : '人物') + '旁邊';
    if (!p.qs.on) { if (p.lv < q.lv) return q.lv + ' 級才能接這個任務'; p.qs.on = 1; p.qs.n = 0; p.qd = p.save = true; if (!q.map || q.map !== this.map.id) return ''; }
    if (q.kill && p.qs.n < q.kill[1] || q.item && this.have(p, q.item[0]) < q.item[1] || q.map && q.map !== this.map.id) return '任務還沒有完成'; if (p.bag.length + q.rw.items.length > D.BAG) return '背包滿了，先空出 ' + q.rw.items.length + ' 格';
    if (q.item) this.drain(p, q.item[0], q.item[1]); q.rw.items.forEach(x => this.give(p, x[0], x[1])); p.qs = { i: p.qs.i + 1, on: 0, n: 0 }; this.coin(p, q.rw.gold); this.exp(p, q.rw.exp); p.qd = p.save = true; this.fx.push({ t: 'quest', p: id, v: p.qs.i - 1 }); return '';
  }
  daily(id, i) { const p = this.players.get(id), q = p && Number.isInteger(i) && this.today(p).q[i]; if (!q || q[4] || q[3] < q[2]) return false; q[4] = 1; const r = D.dailyRw(p.lv); this.coin(p, r.gold); this.exp(p, r.exp); p.qd = p.save = p.now = true; this.fx.push({ t: 'day', p: id }); return true; }
  buy(id, it, n) { const p = this.players.get(id), N = p && this.npc(p), d = has(D.ITEMS, it) && D.ITEMS[it]; if (!N || !N.shop || !d || !N.shop.includes(it) || !Number.isInteger(n) || n < 1 || n > (d.type === 'use' ? 50 : 1)) return '這裡沒有賣'; if (p.gold < d.price * n) return '晨星幣不夠'; if (!this.give(p, it, n)) return '背包滿了'; p.gold -= d.price * n; p.inv = p.save = true; return ''; }
  sell(id, it, n) { const p = this.players.get(id), N = p && this.npc(p), d = has(D.ITEMS, it) && D.ITEMS[it]; if (!N || !N.shop || !d || !Number.isInteger(n) || n < 1 || this.have(p, it) < n) return '不能賣這個'; this.drain(p, it, n); this.coin(p, D.sell(it) * n); p.save = true; return ''; }
  /* ---------- 怪物 ---------- */
  mob(m, dt) {
    const d = m.d, s = m.sp, sec = dt / 1000; if (m.st === 'dead') { if (this.t >= m.until) this.birth(m); return; }
    let p = m.tar && this.players.get(m.tar); const near = q => q && !q.dead && !q.to && q.b.x > s.x1 - 260 && q.b.x < s.x2 + 260 && Math.abs(q.b.y - s.y) < 170; if (m.tar && !near(p)) { m.tar = p = null; m.lost = this.t; if (m.st === 'chase') m.st = 'idle'; }
    if (!p && m.hp < d.hp && this.t - (m.lost || 0) > 4000 && m.st !== 'hurt') { m.hp = d.hp; m.dmg.clear(); }
    if (!p && d.sight && m.st !== 'hurt' && m.st !== 'wind') { let far = d.sight; this.players.forEach(q => { const x = Math.abs(q.b.x - m.x); if (near(q) && x < far && Math.abs(q.b.y - m.y) < 110 && this.t >= q.safe) { far = x; m.tar = q.id; } }); p = m.tar && this.players.get(m.tar); }
    const walk = v => { m.x = clamp(m.x + v * sec, s.x1, s.x2); }, fly = y => { if (d.ai === 'fly') m.y += clamp(clamp(y, s.y - 70, s.y + 40) - m.y, -90 * sec, 90 * sec); };
    if (m.st === 'hurt') { walk(m.vx); if (this.t >= m.until) m.st = p ? 'chase' : 'idle'; return; }
    if (m.st === 'wind') { if (this.t < m.until) return; m.st = 'rest'; m.until = this.t + 350; m.cd = this.t + d.cd; this.players.forEach(q => { if ((d.area || q.id === m.tar) && Math.abs(q.b.x - m.x) <= d.range + 14 && Math.abs(q.b.y - m.y) < (d.area ? 60 : 75)) this.hurt(q, d.atk, m.x); }); return; }
    if (m.st === 'rest') { if (this.t >= m.until) m.st = p ? 'chase' : 'idle'; return; }
    if (p) { m.st = 'chase'; const dx = p.b.x - m.x; if (Math.abs(dx) > 6) m.f = dx > 0 ? 1 : -1; fly(p.b.y - 8); if (Math.abs(dx) <= d.range && Math.abs(p.b.y - m.y) < 75) { if (this.t >= m.cd) { m.st = 'wind'; m.until = this.t + d.wind; } } else walk(m.f * d.speed); return; }
    fly(s.y); if (this.t >= m.until) { m.st = m.st === 'walk' ? 'idle' : 'walk'; m.until = this.t + 900 + this.rand() * 2200; if (m.st === 'walk') m.f = m.x < s.x1 + 40 ? 1 : m.x > s.x2 - 40 ? -1 : this.rand() < .5 ? 1 : -1; } if (m.st === 'walk') { walk(m.f * d.speed * .6); if (m.x <= s.x1 || m.x >= s.x2) m.f *= -1; } else m.st = 'idle';
  }
  tick(dt) {
    dt = Math.min(dt, 250); this.t += dt; this.players.forEach(p => { this.move(p, dt); if (this.t - p.reg >= 2000) { p.reg = this.t; if (!p.dead && (p.hp < p.s.hp || p.mp < p.s.mp)) { const calm = this.t - p.fight > 5000; p.hp = Math.min(p.s.hp, p.hp + (calm ? Math.ceil(p.s.hp * .04) : 0)); p.mp = Math.min(p.s.mp, p.mp + (calm ? 4 : 2)); p.dirty = true; } } });
    this.mobs.forEach(m => this.mob(m, dt)); this.drops.forEach(d => { if (this.t >= d.end) this.drops.delete(d.id); }); const f = this.fx; this.fx = []; return f;
  }
}
module.exports = { MAPS, today, World, cleanSave, D, P };
