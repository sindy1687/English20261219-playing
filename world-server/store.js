/* 角色存檔。只存等級、經驗、背包、裝備這類要永久保存的資料；座標和每一格動作不會寫進來。
 * 正式：Firestore worldPlayers/{uid}（測試模式是 test_worldPlayers）。本機：world-server/data/*.json。 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
class FileStore {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true }); }
  file(uid) { if (!/^[\w-]{1,64}$/.test(uid)) throw new Error('uid'); return path.join(this.dir, uid + '.json'); }
  async load(uid) { try { return JSON.parse(fs.readFileSync(this.file(uid), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
  loadDoc(k) { return this.load('_' + k); } saveDoc(k, d) { return this.save('_' + k, d); }
  async save(uid, d) { const f = this.file(uid); fs.writeFileSync(f + '.tmp', JSON.stringify(d)); fs.renameSync(f + '.tmp', f); }
}
class FireStore {
  constructor(sa, { col = 'test_worldPlayers', fetch: f = fetch } = {}) { this.sa = sa; this.fetch = f; this.base = 'https://firestore.googleapis.com/v1/projects/' + sa.project_id + '/databases/(default)/documents/'; this.col = col + '/'; this.tok = ''; this.until = 0; }
  async token() {
    if (Date.now() < this.until) return this.tok; const n = Math.floor(Date.now() / 1000), e = o => Buffer.from(JSON.stringify(o)).toString('base64url'), h = e({ alg: 'RS256', typ: 'JWT' }) + '.' + e({ iss: this.sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: n, exp: n + 3600 });
    const r = await this.fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + h + '.' + crypto.sign('RSA-SHA256', Buffer.from(h), this.sa.private_key).toString('base64url'), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('Firestore 登入失敗 ' + r.status); const j = await r.json(); this.tok = j.access_token; this.until = Date.now() + (j.expires_in - 120) * 1000; return this.tok;
  }
  async call(uid, method, body, col = this.col) { if (!/^[\w-]{1,64}$/.test(uid)) throw new Error('uid'); return this.fetch(this.base + col + uid, { method, headers: { authorization: 'Bearer ' + await this.token(), 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(8000) }); }
  async loadDoc(k) { const r = await this.call(k, 'GET', undefined, 'worldConfig/'); if (r.status === 404) return null; if (!r.ok) throw new Error('Firestore 讀取失敗 ' + r.status); return JSON.parse((await r.json()).fields.data.stringValue); } // 設定、檢舉、禁言
  async saveDoc(k, d) { const r = await this.call(k, 'PATCH', JSON.stringify({ fields: { data: { stringValue: JSON.stringify(d) } } }), 'worldConfig/'); if (!r.ok) throw new Error('Firestore 寫入失敗 ' + r.status); }
  async load(uid) { const r = await this.call(uid, 'GET'); if (r.status === 404) return null; if (!r.ok) throw new Error('Firestore 讀取失敗 ' + r.status); return JSON.parse((await r.json()).fields.data.stringValue); }
  async save(uid, d) { const r = await this.call(uid, 'PATCH', JSON.stringify({ fields: { lv: { integerValue: String(d.lv) }, up: { integerValue: String(Date.now()) }, data: { stringValue: JSON.stringify(d) } } })); if (!r.ok) throw new Error('Firestore 寫入失敗 ' + r.status); }
}
/** 同一個人的讀寫排隊；寫入失敗會保留最新一份再試，還沒寫完前重新進入也會拿到最新的 */
class Saver {
  constructor(store, log = console.error) { this.store = store; this.log = log; this.want = new Map(); this.run = new Map(); this.writes = 0; }
  async load(uid) { if (this.want.has(uid)) return this.want.get(uid); return this.store.load(uid); }
  save(uid, d) { this.want.set(uid, d); if (!this.run.has(uid)) this.run.set(uid, this.loop(uid).finally(() => this.run.delete(uid))); return this.run.get(uid); }
  async loop(uid) { for (let n = 0; this.want.has(uid);) { const d = this.want.get(uid); try { await this.store.save(uid, d); this.writes++; n = 0; if (this.want.get(uid) === d) this.want.delete(uid); } catch (e) { this.log('存檔失敗，稍後再試：' + e.message); if (++n > 30) return; await new Promise(o => setTimeout(o, Math.min(15000, 500 * 2 ** n))); } } }
  flush() { return Promise.all([...this.want.keys()].map(u => this.save(u, this.want.get(u)))); }
}
module.exports = { FileStore, FireStore, Saver };
