/* 星語大陸：Colyseus 房間。一張地圖一間，滿 50 人自動開下一個頻道。 */
'use strict';
const { Room, ServerError } = require('@colyseus/core'), { schema, t } = require('@colyseus/schema'), { World, D, P } = require('./game.js');
const Player = schema({ n: t.string(), ch: t.string(), lv: t.uint8(), x: t.int16(), y: t.int16(), f: t.int8(), a: t.uint8(), hp: t.uint8(), on: t.boolean() }, 'Player'); // hp 是百分比；a：0 待機 1 移動 2 跳躍 3 攀爬 4 倒下
const Mob = schema({ k: t.string(), x: t.int16(), y: t.int16(), f: t.int8(), hp: t.uint8(), s: t.uint8() }, 'Mob'); // s：0 平常 1 移動 2 準備攻擊 3 攻擊 4 受傷 5 倒下
const Drop = schema({ k: t.string(), x: t.int16(), y: t.int16(), o: t.string() }, 'Drop');
const State = schema({ players: t.map(Player), mobs: t.map(Mob), drops: t.map(Drop) }, 'State');
const MOB = { idle: 0, chase: 1, walk: 1, wind: 2, rest: 3, hurt: 4, dead: 5 }, TICK = 50, BACK = 20;

function makeRoom({ verify, saver, origins, online = new Map(), saveMs = 60000 }) {
  return class WorldRoom extends Room {
    async onAuth(client, o, ctx) {
      const h = ctx && ctx.headers, og = h && (h.get ? h.get('origin') : h.origin) || ''; if (origins && !origins.includes(og)) throw new ServerError(4403, '這個網站不能連到遊戲伺服器');
      try { return await verify(o && o.ticket); } catch (e) { throw new ServerError(4401, e.message); }
    }
    onCreate(o) {
      const map = o && o.map; this.map_ = require('../world/shared/maps/star-forest.js'); if (map !== this.map_.id) throw new ServerError(4404, '沒有這張地圖');
      this.maxClients = 50; this.patchRate = TICK; this.maxMessagesPerSecond = 60; this.state = new State(); this.w = new World(this.map_); this.by = new Map();
      this.w.mobs.forEach(m => { const s = new Mob(); s.k = m.kind; this.state.mobs.set(String(m.id), s); }); this.sync();
      const on = (k, f) => this.onMessage(k, (c, d) => { if (this.w.players.has(c.sessionId)) f(c.sessionId, d, c); });
      on('i', (id, d) => { if (Array.isArray(d) && d.length > 1) this.w.input(id, d[0], d.slice(1)); }); on('a', (id, k) => { if (this.w.skill(id, k)) this.by.get(id).send('cd', [k, D.SKILLS[k].cd]); });
      on('p', (id, d, c) => { if (this.w.pick(id) === 'full') c.send('tip', '背包滿了'); }); on('u', (id, k) => this.w.use(id, k)); on('q', (id, k) => this.w.equip(id, k)); on('x', (id, k) => this.w.unequip(id, k)); on('b', (id, d) => this.w.setBar(id, d)); on('o', id => this.w.portal(id)); on('r', id => this.w.revive(id));
      on('t', (id, n, c) => { if (Number.isFinite(n)) c.send('t', n); });
      let last = Date.now(); this.saveAt = last; this.setSimulationInterval(() => { const n = Date.now(); this.frame(n - last); last = n; }, TICK);
    }
    async onJoin(c, o, who) {
      const old = online.get(who.uid); if (old) await old.kick(); const me = { uid: who.uid, kick: () => this.kick(c) }; online.set(who.uid, me); c.userData = me; // 同一個帳號只留最後登入的那一個
      let s; try { s = await saver.load(who.uid); } catch (e) { if (online.get(who.uid) === me) online.delete(who.uid); console.error('讀取存檔失敗：' + e.message); throw new ServerError(4500, '讀不到角色資料，請稍後再試'); } // 讀不到就不給進，避免用新角色蓋掉舊存檔
      if (online.get(who.uid) !== me) throw new ServerError(4409, '這個帳號在別的地方登入了');
      const p = this.w.add(c.sessionId, who, s), v = new Player(); v.n = p.n; v.ch = p.ch; v.on = true; this.by.set(c.sessionId, c); this.put(v, p); this.state.players.set(c.sessionId, v); c.send('hi', { id: c.sessionId, uid: who.uid, b: P.pack(p.b), seq: p.seq });
    }
    async kick(c) { this.off(c); try { c.leave(4409, 'other'); } catch (e) { } }
    off(c) { const id = c.sessionId, p = this.w.remove(id); this.by.delete(id); this.state.players.delete(id); if (c.userData && online.get(c.userData.uid) === c.userData) online.delete(c.userData.uid); if (p) saver.save(p.uid, this.w.dump(p)); }
    async onDrop(c) { const v = this.state.players.get(c.sessionId); if (!v) return; v.on = false; const p = this.w.players.get(c.sessionId); if (p) { p.q.length = 0; saver.save(p.uid, this.w.dump(p)); } try { await this.allowReconnection(c, BACK); } catch (e) { } }
    onReconnect(c) { const v = this.state.players.get(c.sessionId), p = this.w.players.get(c.sessionId); if (!v || !p) return c.leave(4409); v.on = true; this.by.set(c.sessionId, c); p.dirty = p.inv = true; c.send('hi', { id: c.sessionId, uid: p.uid, b: P.pack(p.b), seq: p.seq }); }
    onLeave(c) { this.off(c); }
    put(v, p) { v.lv = p.lv; v.x = Math.round(p.b.x); v.y = Math.round(p.b.y); v.f = p.b.f; v.a = p.dead ? 4 : P.anim(p.b); v.hp = p.hp > 0 ? Math.max(1, Math.round(p.hp / p.s.hp * 100)) : 0; }
    sync() {
      this.w.players.forEach((p, id) => { const v = this.state.players.get(id); if (v) this.put(v, p); });
      this.w.mobs.forEach(m => { const v = this.state.mobs.get(String(m.id)); v.x = Math.round(m.x); v.y = Math.round(m.y); v.f = m.f; v.hp = m.hp > 0 ? Math.max(1, Math.round(m.hp / m.d.hp * 100)) : 0; v.s = MOB[m.st]; });
      this.state.drops.forEach((v, id) => { if (!this.w.drops.has(id)) this.state.drops.delete(id); }); this.w.drops.forEach((d, id) => { let v = this.state.drops.get(id); if (!v) { v = new Drop(); v.k = d.it; v.x = d.x; v.y = d.y; v.o = d.own; this.state.drops.set(id, v); } else if (v.o && this.w.t >= d.free) v.o = ''; });
    }
    frame(dt) {
      const fx = this.w.tick(dt); this.sync(); if (fx.length) { const own = fx.filter(e => e.t === 'exp'), all = fx.filter(e => e.t !== 'exp'); if (all.length) this.broadcast('fx', all); own.forEach(e => { const c = this.by.get(e.p); if (c) c.send('fx', [e]); }); }
      const now = Date.now(), all = now - this.saveAt >= saveMs; if (all) this.saveAt = now;
      this.w.players.forEach((p, id) => { const c = this.by.get(id), v = this.state.players.get(id); if (!c || !v || !v.on) return; c.send('s', [p.seq, ...P.pack(p.b)]);
        if (p.dirty) { p.dirty = false; p.ch_ = true; c.send('me', { lv: p.lv, exp: p.exp, need: D.need(p.lv), hp: Math.round(p.hp), mp: Math.round(p.mp), s: p.s, dead: p.dead ? Math.max(0, Math.round(p.dead - this.w.t)) : -1 }); }
        if (p.inv) { p.inv = false; p.ch_ = true; c.send('bag', { bag: p.bag, eq: p.eq, bar: p.bar }); } if (p.save && now - (p.savedAt || 0) > 10000 || all && p.ch_) { p.save = p.ch_ = false; p.savedAt = now; saver.save(p.uid, this.w.dump(p)); } });
    }
    onUncaughtException(e, m) { console.error('房間錯誤（' + m + '）', e); }
  };
}
module.exports = { makeRoom };
