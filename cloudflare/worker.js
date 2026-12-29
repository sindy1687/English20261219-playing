/* 星語魔法學院：Cloudflare Workers ＋ D1 的第二套獨立備份。
   玩家端只送「登入憑證」，不送存檔內容：Worker 驗證憑證後，拿同一張憑證去 Firestore 讀「這位玩家自己的」正式存檔再備份，
   所以玩家沒辦法放假資料進來，Worker 也不需要保管 Firebase 服務帳戶金鑰。
   需要的設定：D1 綁定 DB；變數 PROJECT_ID、ORIGINS；密鑰 ADMIN_KEY（只給 Apps Script 用）。 */
const JWK = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const GAP = 9 * 60e3, KEEP = 7, LOG_DAYS = 14, LIM = { req: 100000, rd: 5000000, wr: 100000, sz: 500 * 1024 * 1024 };
let keys = null, keysTill = 0;
const enc = new TextEncoder(), dec = new TextDecoder();
const bad = (msg, code) => Object.assign(new Error(msg), { code: code || 400 });
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const day = t => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);

async function verify(tok, env) { // Firebase ID token：簽章、專案、期限都要對
  const p = String(tok || '').split('.'); if (p.length !== 3) throw bad('沒有登入憑證', 401);
  let h, b; try { h = JSON.parse(dec.decode(b64u(p[0]))); b = JSON.parse(dec.decode(b64u(p[1]))); } catch (e) { throw bad('登入憑證格式錯誤', 401); }
  const now = Date.now() / 1000;
  if (h.alg !== 'RS256' || b.aud !== env.PROJECT_ID || b.iss !== 'https://securetoken.google.com/' + env.PROJECT_ID || !(b.exp > now) || !(b.iat <= now + 60) || typeof b.sub !== 'string' || !/^\d{4,12}$/.test(b.sub)) throw bad('登入憑證無效或已過期', 401);
  if (!keys || keysTill < Date.now() || !keys[h.kid]) {
    const r = await fetch(JWK); if (!r.ok) throw bad('暫時無法驗證身分', 503);
    keys = {}; for (const k of (await r.json()).keys) keys[k.kid] = k;
    keysTill = Date.now() + Math.min(6 * 3600, +(/max-age=(\d+)/.exec(r.headers.get('cache-control') || '') || [0, 3600])[1]) * 1000;
  }
  if (!keys[h.kid]) throw bad('登入憑證無效', 401);
  const key = await crypto.subtle.importKey('jwk', keys[h.kid], { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(p[2]), enc.encode(p[0] + '.' + p[1]))) throw bad('登入憑證無效', 401);
  return b.sub;
}
async function sha(x) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', typeof x === 'string' ? enc.encode(x) : x))].map(v => v.toString(16).padStart(2, '0')).join(''); }
async function admin(req, env) { // 先雜湊再比，長度和內容都不會從時間差洩漏
  const k = (req.headers.get('authorization') || '').replace(/^Bearer /, ''); if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 24) throw bad('Worker 還沒有設定 ADMIN_KEY（至少 24 個字）', 503);
  if (await sha(k) !== await sha(env.ADMIN_KEY)) throw bad('沒有權限', 403);
}
async function pipe(bytes, S) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(S)).arrayBuffer()); }
async function pack(s) { const a = await pipe(enc.encode(s), new CompressionStream('gzip')); let o = ''; for (let i = 0; i < a.length; i += 32768) o += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(o); }
async function unpack(s) { return dec.decode(await pipe(Uint8Array.from(atob(s), c => c.charCodeAt(0)), new DecompressionStream('gzip'))); }

/* D1：每次都把讀寫列數累計起來，給 GM 看用量（估算） */
function meter(env) {
  const m = { rd: 0, wr: 0, sz: 0 }, add = r => { const x = r && r.meta || {}; m.rd += x.rows_read || 0; m.wr += x.rows_written || 0; m.sz = x.size_after || m.sz; return r; };
  return {
    m, all: async (q, ...a) => add(await env.DB.prepare(q).bind(...a).all()).results || [], one: async (q, ...a) => (add(await env.DB.prepare(q).bind(...a).all()).results || [])[0] || null,
    batch: async L => (await env.DB.batch(L.map(x => env.DB.prepare(x[0]).bind(...x.slice(1))))).forEach(add),
    done: () => env.DB.prepare('INSERT INTO usage_day (d,req,rd,wr,sz) VALUES (?1,1,?2,?3,?4) ON CONFLICT(d) DO UPDATE SET req=req+1, rd=rd+?2, wr=wr+?3, sz=CASE WHEN ?4>0 THEN ?4 ELSE sz END').bind(new Date().toISOString().slice(0, 10), m.rd + 1, m.wr + 1, m.sz).run().catch(() => { })
  };
}
async function level(D) { const u = await D.one('SELECT * FROM usage_day WHERE d=?', new Date().toISOString().slice(0, 10)) || {}; return Math.max((u.req || 0) / LIM.req, (u.rd || 0) / LIM.rd, (u.wr || 0) / LIM.wr, (u.sz || 0) / LIM.sz); }

async function fsRead(path, tok, env) {
  const r = await fetch('https://firestore.googleapis.com/v1/projects/' + env.PROJECT_ID + '/databases/(default)/documents/' + path, { headers: { Authorization: 'Bearer ' + tok } });
  if (r.status === 404) return null; if (!r.ok) throw bad('Firestore 讀取失敗（' + r.status + '）', 502);
  const o = {}, f = (await r.json()).fields || {}; for (const k in f) o[k] = 'integerValue' in f[k] ? +f[k].integerValue : f[k].stringValue; return o;
}
async function store(D, uid, s, src) { // 只收比較新的；每天留一份歷史，最多 7 份
  if (!(s.sq >= 0) || !s.at || !s.h || typeof s.data !== 'string' || s.data.length < 3) throw bad('存檔內容不完整');
  const old = await D.one('SELECT rev,sq,at,h FROM player_saves WHERE uid=?', uid), now = Date.now(), lv = await level(D);
  if (old && src === 'player' && (s.rev < old.rev || (s.rev === old.rev && s.sq < old.sq))) throw bad('備份裡已經有更新的存檔', 409);
  if (old && old.h === s.h && old.sq === s.sq) { await D.batch([['UPDATE player_saves SET bat=? WHERE uid=?', now, uid]]); return { same: true, sq: s.sq, bat: now }; }
  if (lv >= .95 && old) throw bad('今天的免費額度快用完，暫停備份（正式存檔不受影響）', 429);
  const z = await pack(s.data); if (z.length > 1900000) throw bad('存檔太大，無法備份');
  const L = [];
  if (old && day(Date.parse(old.at)) !== day(Date.parse(s.at)) && lv < .75) {
    L.push(['INSERT OR REPLACE INTO save_history (uid,id,rev,sq,at,sz,h,sha,fv,data) SELECT uid,?,rev,sq,at,sz,h,sha,fv,data FROM player_saves WHERE uid=?', day(Date.parse(old.at)), uid]);
    L.push(['DELETE FROM save_history WHERE uid=?1 AND id NOT IN (SELECT id FROM save_history WHERE uid=?1 ORDER BY id DESC LIMIT ' + KEEP + ')', uid]);
  }
  L.push(['INSERT OR REPLACE INTO player_saves (uid,fuid,rev,sq,at,sz,h,sha,fv,bat,data) VALUES (?,?,?,?,?,?,?,?,?,?,?)', uid, uid, s.rev || 0, s.sq, s.at, enc.encode(s.data).length, s.h, await sha(s.data), s.fv || 1, now, z]);
  if (lv < .75) L.push(['INSERT INTO backup_logs (t,uid,sq,sz,src) VALUES (?,?,?,?,?)', now, uid, s.sq, s.data.length, src]);
  if (Math.random() < .02) for (const t of ['sync_logs', 'backup_logs']) L.push(['DELETE FROM ' + t + ' WHERE t<?', now - LOG_DAYS * 864e5]);
  await D.batch(L); return { sq: s.sq, bat: now };
}
async function openRow(r) { if (!r) return null; const data = await unpack(r.data); if (await sha(data) !== r.sha) throw bad('備份內容檢查不通過', 500); return { rev: r.rev, sq: r.sq, at: r.at, h: r.h, fv: r.fv, data }; }

async function route(req, env, D, url) {
  const p = url.pathname, post = req.method === 'POST', tok = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (p === '/' && !post) return { name: 'astra-save-backup', ok: true };
  if (p.startsWith('/admin/')) {
    await admin(req, env); const q = url.searchParams, uid = q.get('uid') || '';
    if (p === '/admin/list') return { list: await D.all('SELECT uid,rev,sq,at,bat,sz,h FROM player_saves ORDER BY uid') };
    if (p === '/admin/hist') return { list: await D.all('SELECT id,rev,sq,at,sz,h FROM save_history WHERE uid=? ORDER BY id DESC', uid) };
    if (p === '/admin/get') { const r = await openRow(q.get('id') ? await D.one('SELECT * FROM save_history WHERE uid=? AND id=?', uid, q.get('id')) : await D.one('SELECT * FROM player_saves WHERE uid=?', uid)); if (!r) throw bad('沒有這一份備份', 404); return r; }
    if (p === '/admin/usage') { const n = await D.one('SELECT COUNT(*) n FROM player_saves'), days = await D.all('SELECT * FROM usage_day ORDER BY d DESC LIMIT 14'), errs = await D.all('SELECT t,uid,msg FROM sync_logs WHERE ok=0 ORDER BY id DESC LIMIT 20'); return { players: n.n, days, errs, lim: LIM }; }
    if (post && p === '/admin/put') { const b = await req.json(); if (!/^\d{4,12}$/.test(b.uid)) throw bad('星語 ID 不正確'); return store(D, b.uid, b, 'gm'); }
    if (post && p === '/admin/log') { const b = await req.json(); await D.batch([['INSERT INTO recovery_logs (t,uid,src,ver,by_who,why) VALUES (?,?,?,?,?,?)', Date.now(), String(b.uid), String(b.src || ''), String(b.id || ''), String(b.by || '').slice(0, 40), String(b.why || '').slice(0, 200)]]); return {}; }
    throw bad('沒有這個功能', 404);
  }
  if (p === '/backup' && post) {
    const uid = await verify(tok, env), old = await D.one('SELECT sq,bat FROM player_saves WHERE uid=?', uid); if (old && Date.now() - old.bat < GAP) return { wait: true, sq: old.sq, bat: old.bat };
    try {
      const d = await fsRead('players/' + uid, tok, env); if (!d) throw bad('Firestore 還沒有這位玩家的存檔', 404); let data = d.data;
      if (d.pn > 0) { const o = {}; for (let i = 0; i < Math.min(d.pn, 20); i++) { const x = await fsRead('players/' + uid + '/parts/' + i, tok, env); if (!x || x.h !== d.h) throw bad('存檔正在更新，下次再備份', 409); Object.assign(o, JSON.parse(x.data)); } data = JSON.stringify(o); }
      return await store(D, uid, { rev: d.rev || 0, sq: d.sq || 0, at: d.at, h: d.h, fv: d.fv || 1, data }, 'player');
    } catch (e) { if (!(e.code === 409)) await D.batch([['INSERT INTO sync_logs (t,uid,sq,ok,msg) VALUES (?,?,?,0,?)', Date.now(), uid, 0, String(e.message).slice(0, 120)]]).catch(() => { }); throw e; }
  }
  if (p === '/save' && !post) { // Firestore 和 Apps Script 都讀不到時，玩家拿自己的備份
    const uid = await verify(tok, env), r = await openRow(await D.one('SELECT * FROM player_saves WHERE uid=?', uid)); if (!r) throw bad('沒有備份', 404);
    await D.batch([['INSERT INTO recovery_logs (t,uid,src,ver,by_who,why) VALUES (?,?,?,?,?,?)', Date.now(), uid, 'cf', '', 'player', '登入時主要資料庫無法讀取']]).catch(() => { }); return r;
  }
  throw bad('沒有這個功能', 404);
}
export default {
  async fetch(req, env, ctx) {
    const o = req.headers.get('origin') || '', allow = String(env.ORIGINS || '').split(',').map(s => s.trim()).includes(o), H = { 'content-type': 'application/json;charset=utf-8', 'cache-control': 'no-store', vary: 'Origin' };
    if (allow) Object.assign(H, { 'access-control-allow-origin': o, 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-max-age': '86400' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
    if (!env.DB) return new Response(JSON.stringify({ success: false, message: 'Worker 還沒有綁定 D1（名稱要是 DB）' }), { status: 503, headers: H });
    const D = meter(env); let r, code = 200;
    try { r = Object.assign({ success: true }, await route(req, env, D, new URL(req.url))); } catch (e) { code = e.code || 500; r = { success: false, message: e.code ? e.message : '備份服務發生錯誤' }; if (!e.code) console.error(e); }
    if (D.m.rd || D.m.wr) ctx.waitUntil(D.done()); return new Response(JSON.stringify(r), { status: code, headers: H });
  }
};
