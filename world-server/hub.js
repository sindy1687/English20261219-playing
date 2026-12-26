/* 星語大陸：跨地圖共用的狀態（在線名單、隊伍、聊天紀錄、GM 設定）。只在記憶體；設定、檢舉和禁言會存到 worldConfig。不依賴 Colyseus，測試可以直接執行。 */
'use strict';
const crypto = require('crypto'), D = require('../world/shared/data.js');
const BAD = ['白痴', '白癡', '智障', '去死', '幹你', '靠北', '廢物', '垃圾人', '賤', 'fuck', 'shit', 'bitch', 'asshole', 'dick'], INVITE = 30000, AWAY = 60000, MSG_MAX = 60;
/** 擋下網址、聯絡方式、不適當的字詞：規則和 GAS 主程式的 socFilter 相同（tests/world2.check.cjs 會比對兩邊的結果） */
function filter(text, words) {
  const t = String(text).replace(/[０-９Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)), flat = t.replace(/[\s\-_.。,，*＊]/g, '').toLowerCase();
  if (/(https?:|www\.|\.(com|net|org|tw|io|me|cc|xyz|app|gg|ly|co)\b)/i.test(t) || /[\w.+-]+@[\w-]+\.\w+/.test(t) || /@[a-z0-9_.]{3,}/i.test(t)) return '訊息裡不能有網址或帳號，為了安全不能傳送';
  if (/\d[\d\s\-－()（）]{6,}\d/.test(t) || /\d{7,}/.test(flat)) return '訊息裡不能有電話號碼或一長串數字，為了安全不能傳送';
  if (/(line|賴|instagram|\big\b|facebook|\bfb\b|discord|telegram|wechat|微信|whatsapp|電話|手機號|地址|住址)/i.test(t)) return '不能在遊戲裡交換聯絡方式喔，為了安全不能傳送';
  if (BAD.concat(String(words || '').split(/[,，、\s]+/).filter(Boolean)).some(w => flat.includes(w.toLowerCase().replace(/\s/g, '')))) return '訊息裡有不適當的字詞，請換個說法'; return '';
}
function quiet(q, now) { // 禁止聊天時段：台灣時間星期一到五，例如 08:00-12:00,13:00-16:00
  const d = new Date(now + 8 * 3600e3), w = d.getUTCDay(), hm = d.toISOString().slice(11, 16); if (!w || w === 6) return false;
  return String(q || '').split(/[,，、\s]+/).some(r => { const m = r.match(/^(\d{1,2}):(\d\d)[-~－～](\d{1,2}):(\d\d)$/); return !!m && hm >= m[1].padStart(2, '0') + ':' + m[2] && hm < m[3].padStart(2, '0') + ':' + m[4]; });
}
class Hub {
  constructor({ docs = null, dev = false, now = Date.now, log = console.error } = {}) { this.docs = docs; this.now = now; this.log = log; this.on = new Map(); this.team = new Map(); this.of = new Map(); this.inv = new Map(); this.pass = new Map(); this.chat = []; this.reports = []; this.mutes = {}; this.mid = 0; this.tid = 0; this.tried = 0; this.cfg = { v: '', chat: dev ? 'free' : 'phrase', words: '', quiet: '', rate: 1 }; }
  /* ---------- 設定（GAS 寫入 worldConfig/main，這裡只讀） ---------- */
  async boot() { await this.reload(); if (!this.docs) return; try { const r = await this.docs.loadDoc('reports'); if (r && Array.isArray(r.list)) this.reports = r.list.slice(-100); const m = await this.docs.loadDoc('mutes'); if (m && m.m) this.mutes = m.m; } catch (e) { this.log('讀取檢舉與禁言失敗：' + e.message); } }
  async reload() { this.tried = this.now(); if (!this.docs) return; try { const c = await this.docs.loadDoc('main'); if (c) this.setCfg(c); } catch (e) { this.log('讀取設定失敗，沿用原本的設定：' + e.message); } }
  setCfg(c) { this.cfg = { v: String(c.v || ''), chat: ['off', 'phrase', 'free'].includes(c.chat) ? c.chat : 'phrase', words: String(c.words || '').slice(0, 2000), quiet: String(c.quiet || '').slice(0, 200), rate: Math.max(1, Math.min(3, +c.rate || 1)) }; }
  async fresh(v) { if (v && v !== this.cfg.v && this.now() - this.tried > 5000) await this.reload(); } // 入場券上的設定版本不同，就重新讀取
  put(k, v) { if (this.docs) Promise.resolve(this.docs.saveDoc(k, v)).catch(e => this.log('儲存失敗：' + e.message)); }
  /* ---------- 換地圖：一次性的通行碼，30 秒有效 ---------- */
  ticket(who, map, gate) { const now = this.now(); this.pass.forEach((x, k) => { if (x.end < now) this.pass.delete(k); }); const k = crypto.randomBytes(18).toString('base64url'); this.pass.set(k, { who: Object.assign({}, who, { to: { map, gate: gate || '' } }), end: now + 30000 }); return 'pass:' + k; }
  redeem(t) { const k = String(t).slice(5), x = this.pass.get(k); this.pass.delete(k); if (!x || x.end < this.now()) throw new Error('傳送逾時，請重新進入'); return x.who; }
  /* ---------- 隊伍：最多 4 人，換地圖也保留；離線 60 秒才移出 ---------- */
  mates(uid) { const t = this.of.get(uid); return t ? t.m : null; }
  same(a, b) { const t = this.of.get(a); return !!t && t === this.of.get(b); }
  tell(uid, k, v) { const o = this.on.get(uid); if (o) o.send(k, v); }
  invite(from, to) {
    const a = this.on.get(from), b = this.on.get(to), t = this.of.get(from), now = this.now(); if (!a || !b || from === to) return '找不到這位玩家'; if (t && t.lead !== from) return '只有隊長可以邀請'; if (t && t.m.size >= D.TEAM) return '隊伍已經滿了'; if (this.of.get(to)) return b.n + '已經有隊伍了';
    const old = this.inv.get(to); if (old && old.end > now) return old.from === from ? '已經邀請過了，等對方回覆' : b.n + '正在考慮別的邀請'; if (now - (a.inv || 0) < 1500) return '慢一點，再試一次'; a.inv = now; this.inv.set(to, { from, end: now + INVITE }); this.tell(to, 'inv', { n: a.n, s: INVITE / 1000 }); return '';
  }
  answer(uid, yes) {
    const v = this.inv.get(uid); this.inv.delete(uid); if (!v || v.end < this.now()) return '邀請已經過期'; const a = this.on.get(v.from), b = this.on.get(uid); if (!yes) { this.tell(v.from, 'tip', (b ? b.n : '對方') + '現在不方便組隊'); return ''; } if (!a || !b) return '邀請的人已經離線'; if (this.of.get(uid)) return '你已經有隊伍了';
    let t = this.of.get(v.from); if (t && (t.lead !== v.from || t.m.size >= D.TEAM)) return '隊伍已經滿了'; if (!t) { t = { id: ++this.tid, lead: v.from, m: new Set([v.from]), gone: new Map(), n: {} }; this.team.set(t.id, t); this.of.set(v.from, t); } t.m.add(uid); this.of.set(uid, t); t.m.forEach(u => this.tell(u, 'tip', b.n + '加入隊伍')); this.push(t); return '';
  }
  quit(uid, why) { const t = this.of.get(uid); if (!t) return; t.m.delete(uid); t.gone.delete(uid); this.of.delete(uid); this.tell(uid, 'team', null); if (why) this.tell(uid, 'tip', why); if (t.m.size < 2) { t.m.forEach(u => { this.of.delete(u); this.tell(u, 'team', null); this.tell(u, 'tip', '隊伍解散了'); }); this.team.delete(t.id); return; } if (t.lead === uid) t.lead = [...t.m].find(u => this.on.has(u)) || [...t.m][0]; this.push(t); }
  kick(by, uid) { const t = this.of.get(by); if (!t || t.lead !== by || by === uid || !t.m.has(uid)) return '只有隊長可以請人離開'; this.quit(uid, '你離開了隊伍'); return ''; }
  view(t) { return { lead: t.lead, m: [...t.m].map(u => { const o = this.on.get(u); if (o) t.n[u] = [o.n, o.ch]; return o ? Object.assign({ uid: u, n: o.n, ch: o.ch, on: 1 }, o.stat()) : { uid: u, n: (t.n[u] || ['冒險者'])[0], ch: (t.n[u] || ['', 'explorer'])[1], on: 0 }; }) }; }
  push(t) { const v = this.view(t); t.last = JSON.stringify(v); t.m.forEach(u => this.tell(u, 'team', v)); }
  beat() { const now = this.now(); this.team.forEach(t => { [...t.m].forEach(u => { if (this.on.has(u)) t.gone.delete(u); else if (!t.gone.has(u)) t.gone.set(u, now); else if (now - t.gone.get(u) > AWAY) this.quit(u); }); if (this.team.has(t.id) && JSON.stringify(this.view(t)) !== t.last) this.push(t); }); this.inv.forEach((v, u) => { if (v.end < now) this.inv.delete(u); }); } // 每秒一次，有變才送
  /* ---------- 聊天 ---------- */
  mode(uid) { const o = this.on.get(uid); if (!o || o.mute || this.cfg.chat === 'off') return 'off'; const m = this.mutes[uid]; if (m && m > this.now()) return 'off'; if (quiet(this.cfg.quiet, this.now())) return 'off'; return this.cfg.chat; }
  /** 回傳字串＝不能送的原因；物件＝要送出的訊息 */
  say(uid, map, d) {
    const o = this.on.get(uid), md = this.mode(uid), now = this.now(); if (!o || !d || typeof d !== 'object') return ''; if (md === 'off') return '現在不能聊天'; if (now - (o.said || 0) < 1200) return '慢一點再說'; const t = this.of.get(uid), team = d.c === 1; if (team && !t) return '你還沒有隊伍';
    let x; if (Number.isInteger(d.p) && D.PHRASES[d.p]) x = D.PHRASES[d.p].join(' '); else { if (md !== 'free') return '目前只能用快捷訊息'; if (typeof d.t !== 'string') return ''; x = d.t.replace(/[\u0000-\u001f\u007f<>\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim(); if (!x) return ''; if (x.length > MSG_MAX) return '一則最多 ' + MSG_MAX + ' 個字'; if (o.lastT === x && now - o.said < 8000) return '不要重複傳一樣的話'; const why = filter(x, this.cfg.words); if (why) return why; o.lastT = x; }
    o.said = now; const m = { id: ++this.mid, u: uid, n: o.n, t: x, c: team ? 1 : 0, map, at: now }; this.chat.push(m); if (this.chat.length > 300) this.chat.shift(); return m;
  }
  report(uid, id) { const i = this.chat.findIndex(m => m.id === id), m = this.chat[i], o = this.on.get(uid); if (!m || !o || m.u === uid || m.c && !this.same(uid, m.u) || !m.c && m.map !== o.map) return '找不到這則訊息'; if (this.reports.some(r => r.by === uid && r.id === id && r.at0 === m.at)) return '已經檢舉過了'; if (this.reports.filter(r => r.by === uid && this.now() - r.at < 600e3).length >= 5) return '檢舉太多次了，請稍後再試';
    this.reports.push({ rid: crypto.randomBytes(6).toString('hex'), id, at0: m.at, by: uid, byN: o.n, u: m.u, n: m.n, t: m.t, at: this.now(), st: 0, near: this.chat.slice(Math.max(0, i - 5), i + 3).filter(q => q.c === m.c && (m.c ? this.same(q.u, m.u) || q.u === m.u : q.map === m.map)).map(q => ({ n: q.n, t: q.t, me: q.id === id ? 1 : 0 })) }); while (this.reports.length > 100) this.reports.shift(); this.put('reports', { list: this.reports }); return ''; }
  /* ---------- GM 指令：簽章已經在 index.js 驗證過 ---------- */
  gm(c) {
    const uid = String(c.uid || ''), o = this.on.get(uid);
    if (c.op === 'state') return { players: [...this.on.entries()].map(([u, p]) => Object.assign({ uid: u, n: p.n }, p.stat())), chat: this.chat.slice(-120), reports: this.reports.slice().reverse(), mutes: Object.entries(this.mutes).filter(x => x[1] > this.now()), cfg: { chat: this.cfg.chat, rate: this.cfg.rate, v: this.cfg.v }, mem: Math.round(process.memoryUsage().rss / 1e6), up: Math.round(process.uptime()) };
    if (c.op === 'kick') { if (!o) throw new Error('這位玩家不在線上'); o.kick(4410); return {}; }
    if (c.op === 'mute') { const n = Math.max(0, Math.min(43200, Math.floor(+c.min) || 0)); Object.keys(this.mutes).forEach(k => { if (this.mutes[k] < this.now()) delete this.mutes[k]; }); if (n) this.mutes[uid] = this.now() + n * 60000; else delete this.mutes[uid]; this.put('mutes', { m: this.mutes }); this.tell(uid, 'chatm', this.mode(uid)); return {}; }
    if (c.op === 'say') { const t = String(c.text || '').replace(/[<>]/g, '').slice(0, 100); if (!t) throw new Error('請輸入公告內容'); this.on.forEach(p => p.send('ann', t)); return { n: this.on.size }; }
    if (c.op === 'done') { const r = this.reports.find(x => x.rid === c.rid); if (!r) throw new Error('找不到這筆檢舉'); r.st = 1; this.put('reports', { list: this.reports }); return {}; }
    if (c.op === 'reload') return this.reload().then(() => { this.on.forEach((p, u) => p.send('chatm', this.mode(u))); return { v: this.cfg.v }; });
    throw new Error('沒有這個指令');
  }
}
module.exports = { Hub, filter, quiet };
