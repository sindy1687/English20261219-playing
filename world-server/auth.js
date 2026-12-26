/* 入場券：Apps Script 核對過星語帳號，才用服務帳戶私鑰簽發（2 分鐘有效、只能用一次）。這裡只用 Google 公開的憑證驗證，不需要私鑰。 */
'use strict';
const crypto = require('crypto');
const b64 = s => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
function makeAuth({ iss, dev = false, fetchCerts, now = Date.now }) {
  let certs = null, until = 0, tried = 0; const used = new Map();
  const load = fetchCerts || (async () => { const r = await fetch('https://www.googleapis.com/service_accounts/v1/metadata/x509/' + encodeURIComponent(iss)); if (!r.ok) throw new Error('certs ' + r.status); return r.json(); });
  async function key(kid) { if (!certs || now() > until || !certs[kid] && now() - tried > 60000) { tried = now(); certs = await load(); until = now() + 3600e3; } return Object.prototype.hasOwnProperty.call(certs, kid) ? certs[kid] : null; }
  async function check(t, aud) {
    if (typeof t !== 'string' || t.length > 4000) throw new Error('沒有入場券');
    if (!iss) throw new Error('伺服器還沒有設定 AW_ISS'); const a = t.split('.'); if (a.length !== 3) throw new Error('入場券格式不正確'); let h, c; try { h = b64(a[0]); c = b64(a[1]); } catch (e) { throw new Error('入場券格式不正確'); }
    if (h.alg !== 'RS256' || c.iss !== iss || c.aud !== aud) throw new Error('入場券不正確');
    const s = now() / 1000; if (!(c.exp > s) || !(c.iat < s + 60) || c.exp - c.iat > 300) throw new Error('入場券過期了，請重新進入');
    const list = h.kid ? [await key(String(h.kid))] : (await key(''), Object.values(certs)), sig = Buffer.from(a[2], 'base64url'), data = Buffer.from(a[0] + '.' + a[1]);
    if (!list.some(pem => { try { return pem && crypto.verify('RSA-SHA256', data, pem, sig); } catch (e) { return false; } })) throw new Error('入場券不正確');
    if (typeof c.jti !== 'string' || c.jti.length < 8 || c.jti.length > 64) throw new Error('入場券不正確');
    used.forEach((e, k) => { if (e < s) used.delete(k); }); if (used.has(c.jti)) throw new Error('入場券已經用過了，請重新進入'); used.set(c.jti, c.exp); return c;
  }
  async function verify(t) {
    if (dev && typeof t === 'string' && t.startsWith('dev:')) { const [, n, ch] = t.split(':'); if (!/^[\w\u4e00-\u9fff-]{1,12}$/.test(n || '')) throw new Error('測試名稱不正確'); return { uid: 'dev-' + Buffer.from(n).toString('hex'), n, ch: String(ch || ''), mute: false, bonus: 0, v: '' }; }
    const c = await check(t, 'astra-world'); if (!/^[\w-]{1,64}$/.test(String(c.sub || ''))) throw new Error('入場券不正確');
    return { uid: String(c.sub), n: String(c.n || '冒險者').replace(/[<>]/g, '').slice(0, 16), ch: String(c.ch || ''), mute: c.mu === 1, bonus: Math.max(0, Math.min(5, Math.floor(+c.b) || 0)), v: String(c.v || '').slice(0, 40) };
  }
  verify.gm = t => check(t, 'astra-world-gm'); return verify; // GM 指令用另一種券，兩種不能互換
}
module.exports = { makeAuth };
