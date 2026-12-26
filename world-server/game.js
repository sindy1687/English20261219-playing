/* 星語大陸：遊戲規則（怪物 AI、傷害、掉落、等級、背包）。不依賴 Colyseus，測試可以直接執行。
 * 玩家只能送「按了什麼鍵、想做什麼」；位置、傷害、掉落、經驗都在這裡決定。 */
'use strict';
const D = require('../world/shared/data.js'), P = require('../world/shared/physics.js');
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LOOT_OWN = 10000, LOOT_LIFE = 60000, HURT_SAFE = 1100, REVIVE = 3000;

function cleanSave(s) { // 讀回來的存檔一律重新檢查
  s = s && typeof s === 'object' ? s : {}; const lv = clamp(Math.floor(+s.lv) || 1, 1, D.MAX_LV), bag = [], eq = {};
  (Array.isArray(s.bag) ? s.bag : D.FIRST.bag).forEach(x => { if (Array.isArray(x) && has(D.ITEMS, x[0]) && bag.length < D.BAG) bag.push([x[0], clamp(Math.floor(+x[1]) || 1, 1, D.STACK)]); });
  Object.keys(D.SLOTS).forEach(k => { const i = s.eq && s.eq[k]; if (has(D.ITEMS, i) && D.ITEMS[i].type === k) eq[k] = i; });
  return { lv, exp: clamp(Math.floor(+s.exp) || 0, 0, D.need(lv) - 1), hp: +s.hp > 0 ? Math.floor(+s.hp) : 0, mp: +s.mp >= 0 ? Math.floor(+s.mp) : -1, bag, eq, bar: Array.from({ length: D.BAR }, (_, i) => barOk((s.bar || D.FIRST.bar)[i]) ? (s.bar || D.FIRST.bar)[i] : '') };
}
function barOk(v) { return v === '' || typeof v === 'string' && (v.startsWith('s:') && v !== 's:hit' && has(D.SKILLS, v.slice(2)) || v.startsWith('i:') && has(D.ITEMS, v.slice(2)) && D.ITEMS[v.slice(2)].type === 'use'); }

class World {
  constructor(map, o = {}) { this.map = map; this.rand = o.rand || Math.random; this.t = 0; this.players = new Map(); this.drops = new Map(); this.fx = []; this.did = 0; this.mobs = map.spawns.map((s, i) => this.birth({ id: i, sp: s, kind: s.mob })); }
  birth(m) { const d = D.MOBS[m.kind], s = m.sp; return Object.assign(m, { d, x: s.x1 + this.rand() * (s.x2 - s.x1), y: s.y, f: this.rand() < .5 ? 1 : -1, hp: d.hp, st: 'idle', until: this.t + 500 + this.rand() * 1500, cd: 0, dmg: new Map(), tar: null, vx: 0 }); }
  /* ---------- 玩家 ---------- */
  add(id, who, save) {
    const s = cleanSave(save), b = P.body(this.map.spawn[0] + Math.round((this.rand() - .5) * 120), this.map.spawn[1]); b.g = 1;
    const p = { id, uid: who.uid, n: who.n, ch: D.CHARS.includes(who.ch) ? who.ch : 'explorer', b, lv: s.lv, exp: s.exp, bag: s.bag, eq: s.eq, bar: s.bar, q: [], seq: 0, tok: 6, last: this.t, cds: {}, atk: 0, act: '', dead: 0, safe: this.t + 2000, fight: -1e9, reg: this.t, dirty: true, inv: true, save: false };
    p.s = D.stats(p.lv, p.eq); p.hp = Math.min(s.hp || p.s.hp, p.s.hp); p.mp = s.mp < 0 ? p.s.mp : Math.min(s.mp, p.s.mp); this.players.set(id, p); return p;
  }
  remove(id) { const p = this.players.get(id); this.players.delete(id); this.mobs.forEach(m => { m.dmg.delete(id); if (m.tar === id) m.tar = null; }); return p; }
  dump(p) { return { v: 1, lv: p.lv, exp: p.exp, hp: Math.max(1, Math.round(p.hp)), mp: Math.round(p.mp), bag: p.bag.map(x => x.slice()), eq: Object.assign({}, p.eq), bar: p.bar.slice(), map: this.map.id }; } // 沒有座標：每次都從入口開始
  /** 一批按鍵：seq 是最後一格的編號。超過真實時間能走的量會排隊，太多就丟掉，改快網頁的時鐘也不會走得更快 */
  input(id, seq, keys) {
    const p = this.players.get(id); if (!p || !Number.isSafeInteger(seq) || !Array.isArray(keys) || !keys.length || keys.length > 12) return; let n = seq - keys.length;
    for (const k of keys) { n++; if (n <= (p.q.length ? p.q[p.q.length - 1][0] : p.seq)) continue; if (n > p.seq + 100000) return; p.q.push([n, Number.isInteger(k) ? k & 31 : 0]); } while (p.q.length > 40) p.q.shift();
  }
  move(p, dt) {
    p.tok = Math.min(24, p.tok + dt * P.HZ / 1000); let moved = false;
    while (p.q.length && p.tok >= 1) { const [n, k] = p.q.shift(); p.seq = n; p.tok--; moved = true; if (!p.dead) P.step(p.b, k, this.map); }
    if (moved) p.last = this.t; else if (this.t - p.last > 400) for (let i = 0, n = Math.min(4, Math.floor(p.tok)); i < n; i++) { p.tok--; if (!p.dead && !p.b.c) P.step(p.b, 0, this.map); } // 沒有收到按鍵：不會停在半空中
    if (p.b.y > this.map.h + 200) { p.b.x = this.map.spawn[0]; p.b.y = this.map.spawn[1]; p.b.vy = 0; }
  }
  skill(id, key) {
    const p = this.players.get(id), k = has(D.SKILLS, key) && D.SKILLS[key]; if (!p || !k || p.dead || p.b.c || p.lv < k.lv || this.t < (p.cds[key] || 0) || this.t < (p.cds.all || 0) || p.mp < k.mp) return false;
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
    m.dmg.forEach((v, id) => { const p = this.players.get(id); if (!p) return; if (v > best) { best = v; top = p.uid; } this.exp(p, Math.max(1, Math.round(m.d.exp * v / tot * (p.lv > m.d.lv + 8 ? .2 : 1)))); });
    let i = 0; m.d.drops.forEach(([it, r]) => { if (this.rand() < r) this.drop(it, m.x + (i++ - 1) * 34, m.sp.y, top); }); m.dmg.clear(); m.tar = null;
  }
  drop(it, x, y, own) { if (this.drops.size >= 120) this.drops.delete(this.drops.keys().next().value); const id = String(++this.did); x = clamp(x, 20, this.map.w - 20); const tops = this.map.solids.map(s => x > s[0] && x < s[0] + s[2] ? s[1] : 1e9).concat(this.map.plats.map(s => x > s.x1 && x < s.x2 ? s.y : 1e9)).filter(t => t >= y - 2); this.drops.set(id, { id, it, x: Math.round(x), y: Math.min(...tops, this.map.h), own, free: this.t + LOOT_OWN, end: this.t + LOOT_LIFE }); }
  exp(p, v) {
    if (p.lv >= D.MAX_LV) return; p.exp += v; p.dirty = true; this.fx.push({ t: 'exp', p: p.id, v }); let up = false;
    while (p.lv < D.MAX_LV && p.exp >= D.need(p.lv)) { p.exp -= D.need(p.lv); p.lv++; up = true; } if (p.lv >= D.MAX_LV) p.exp = 0;
    if (up) { p.s = D.stats(p.lv, p.eq); if (!p.dead) { p.hp = p.s.hp; p.mp = p.s.mp; } p.save = true; this.fx.push({ t: 'lv', p: p.id, v: p.lv }); }
  }
  hurt(p, v, from) {
    if (p.dead || this.t < p.safe) return; v = Math.max(1, Math.round(v * (.9 + this.rand() * .2) - p.s.def)); p.hp = Math.max(0, p.hp - v); p.safe = this.t + HURT_SAFE; p.fight = this.t; p.dirty = true; this.fx.push({ t: 'hurt', p: p.id, v });
    if (!p.hp) { p.dead = this.t + REVIVE; p.q.length = 0; p.b.c = 0; p.save = true; this.fx.push({ t: 'die', p: p.id }); this.mobs.forEach(m => { if (m.tar === p.id) m.tar = null; }); return; }
    p.b.c = 0; p.b.g = 0; p.b.k = 16; p.b.vx = (p.b.x >= from ? 1 : -1) * 210; p.b.vy = -260;
  }
  revive(id) { const p = this.players.get(id); if (!p || !p.dead || this.t < p.dead) return false; const b = P.body(this.map.spawn[0], this.map.spawn[1]); b.g = 1; Object.assign(p.b, b); p.dead = 0; p.hp = Math.ceil(p.s.hp / 2); p.mp = Math.ceil(p.s.mp / 2); p.safe = this.t + 2500; p.dirty = true; return true; }
  portal(id) { const p = this.players.get(id); if (!p || p.dead || !p.b.g || this.t < (p.cds.gate || 0)) return false; const a = this.map.portals.find(g => Math.abs(g.x - p.b.x) < 42 && Math.abs(g.y - p.b.y) < 8), z = a && this.map.portals.find(g => g.id === a.to); if (!z) return false; p.cds.gate = this.t + 900; Object.assign(p.b, P.body(z.x, z.y), { g: 1, f: p.b.f }); p.safe = Math.max(p.safe, this.t + 1200); this.fx.push({ t: 'gate', p: id }); return true; }
  /* ---------- 背包 ---------- */
  give(p, it, n) { const type = D.ITEMS[it].type, stack = type === 'etc' || type === 'use'; if (stack) { const x = p.bag.find(y => y[0] === it && y[1] + n <= D.STACK); if (x) { x[1] += n; p.inv = true; return true; } } if (p.bag.length >= D.BAG) return false; p.bag.push([it, n]); p.inv = true; return true; }
  take(p, i) { const x = p.bag[i]; if (--x[1] <= 0) p.bag.splice(i, 1); p.inv = true; }
  pick(id) {
    const p = this.players.get(id); if (!p || p.dead || this.t < (p.cds.pick || 0)) return ''; p.cds.pick = this.t + 120; let best = null, far = 1e9; this.drops.forEach(d => { const x = Math.abs(d.x - p.b.x); if (x < 60 && Math.abs(d.y - p.b.y) < 50 && x < far && (!d.own || d.own === p.uid || this.t >= d.free)) { best = d; far = x; } });
    if (!best) return ''; if (!this.give(p, best.it, 1)) return 'full'; this.drops.delete(best.id); p.save = true; this.fx.push({ t: 'pick', p: id, k: best.it }); return best.it;
  }
  use(id, it) { const p = this.players.get(id), d = has(D.ITEMS, it) && D.ITEMS[it]; if (!p || p.dead || !d || d.type !== 'use' || this.t < (p.cds.use || 0)) return false; const i = p.bag.findIndex(x => x[0] === it); if (i < 0 || (!d.hp || p.hp >= p.s.hp) && (!d.mp || p.mp >= p.s.mp)) return false; p.cds.use = this.t + 600; this.take(p, i); this.heal(p, d.hp || 0, d.mp || 0); return true; }
  equip(id, it) { const p = this.players.get(id), d = has(D.ITEMS, it) && D.ITEMS[it]; if (!p || p.dead || !d || !has(D.SLOTS, d.type) || p.lv < d.lv) return false; const i = p.bag.findIndex(x => x[0] === it); if (i < 0) return false; this.take(p, i); if (p.eq[d.type]) p.bag.push([p.eq[d.type], 1]); p.eq[d.type] = it; this.fit(p); return true; }
  unequip(id, slot) { const p = this.players.get(id); if (!p || p.dead || !has(D.SLOTS, slot) || !p.eq[slot] || p.bag.length >= D.BAG) return false; p.bag.push([p.eq[slot], 1]); delete p.eq[slot]; this.fit(p); return true; }
  fit(p) { p.s = D.stats(p.lv, p.eq); p.hp = Math.min(p.hp, p.s.hp); p.mp = Math.min(p.mp, p.s.mp); p.inv = p.dirty = p.save = true; }
  setBar(id, bar) { const p = this.players.get(id); if (!p || !Array.isArray(bar) || bar.length !== D.BAR || !bar.every(barOk)) return false; p.bar = bar.slice(); p.inv = p.save = true; return true; }
  /* ---------- 怪物 ---------- */
  mob(m, dt) {
    const d = m.d, s = m.sp, sec = dt / 1000; if (m.st === 'dead') { if (this.t >= m.until) this.birth(m); return; }
    let p = m.tar && this.players.get(m.tar); const near = q => q && !q.dead && q.b.x > s.x1 - 260 && q.b.x < s.x2 + 260 && Math.abs(q.b.y - s.y) < 170; if (m.tar && !near(p)) { m.tar = p = null; m.lost = this.t; if (m.st === 'chase') m.st = 'idle'; }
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
module.exports = { World, cleanSave, D, P };
