/* 星語大陸遊戲伺服器。本機測試：npm run dev；正式：npm start（環境變數見 文件/星語大陸開發說明.md） */
'use strict';
const path = require('path'), { Server } = require('@colyseus/core'), { WebSocketTransport } = require('@colyseus/ws-transport'), { makeAuth } = require('./auth.js'), { FileStore, FireStore, Saver } = require('./store.js'), { makeRoom } = require('./room.js'), { Hub } = require('./hub.js');
async function start(o = {}) {
  const env = o.env || process.env, dev = o.dev !== undefined ? o.dev : process.argv.includes('--dev'), port = o.port !== undefined ? o.port : +env.PORT || 2567;
  if (dev && env.NODE_ENV === 'production') throw new Error('正式環境不能用 --dev');
  let sa = null; if (env.AW_SA) try { sa = JSON.parse(env.AW_SA); } catch (e) { throw new Error('AW_SA 不是正確的 JSON'); }
  if (!dev && !sa) throw new Error('正式模式需要環境變數 AW_SA（服務帳戶 JSON，只能放在主機的環境變數，不能放進 GitHub）'); if (!dev && !env.AW_ORIGINS) throw new Error('正式模式需要環境變數 AW_ORIGINS（允許連線的網站，用逗號分開）');
  const store = o.store || (dev ? new FileStore(path.join(__dirname, 'data')) : new FireStore(sa, { col: env.AW_DATA === 'live' ? 'worldPlayers' : 'test_worldPlayers' })), saver = new Saver(store), hub = new Hub({ docs: store.loadDoc ? store : null, dev }); await hub.boot();
  const verify = o.verify || makeAuth({ iss: env.AW_ISS || sa && sa.client_email, dev });
  const transport = new WebSocketTransport({ maxPayload: 4096, pingInterval: 4000, pingMaxRetries: 3 }), srv = new Server({ transport, greet: false, gracefullyShutdown: o.handleSignals !== false, express: app => { app.get('/health', (q, r) => r.json({ ok: true, mode: dev ? 'dev' : env.AW_DATA === 'live' ? 'live' : 'test' })); const J = require('express').json({ limit: '8kb' }); app.post('/gm', J, async (q, r) => { let c; try { c = await verify.gm(q.body && q.body.t); } catch (e) { return r.status(403).json({ ok: false, message: '沒有權限' }); } try { r.json(Object.assign({ ok: true, mode: env.AW_DATA === 'live' ? 'live' : 'test' }, await hub.gm(c))); } catch (e) { r.json({ ok: false, message: e.message }); } }); if (dev) app.use(require('express').static(path.join(__dirname, '..'), { index: ['index.html'] })); } });
  srv.define('world', makeRoom({ verify, saver, hub, origins: dev ? null : env.AW_ORIGINS.split(',').map(s => s.trim()).filter(Boolean), saveMs: o.saveMs })).filterBy(['map']); srv.onShutdown(() => saver.flush());
  await srv.listen(port, dev ? '127.0.0.1' : undefined); console.log('星語大陸伺服器：' + (dev ? '本機測試模式 ws://127.0.0.1:' + port + '（資料存在 world-server/data）\n用瀏覽器開兩個視窗：\n  http://127.0.0.1:' + port + '/world/?dev=小星&ch=wizard\n  http://127.0.0.1:' + port + '/world/?dev=小月&ch=knight' : '連接埠 ' + port)); return { srv, saver, store, hub };
}
module.exports = { start }; if (require.main === module) start().catch(e => { console.error('無法啟動：' + e.message); process.exit(1); });
