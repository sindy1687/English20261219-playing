// 存檔中心測試共用：真正的主程式＋公會＋存檔中心，試算表、Firestore、Drive 都用記憶體模擬
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
module.exports = function () {
  const src = fs.readFileSync(path.join(__dirname, 'guild-backend.check.cjs'), 'utf8').split('/* ---- 1. ')[0].replace("process.argv[2] || path.join(__dirname, '..')", JSON.stringify(root)).replace(/vm\.runInContext\('loadSave = [^\n]*/, '');
  const h = new Function('require', '__dirname', 'process', src.replace(/const SAVES = \{\}; ctx\.__saves = SAVES;/, 'const SAVES = {};') + ';return {user,ctx,tabs,vm,ok,props,cache,FS,keys,G,SID,HEADu,tick:ms=>{now+=ms},now:()=>now,res:()=>[pass,fail]}')(require, __dirname, process);
  const drive = { down: false, f: {}, reads: 0, writes: 0 }, ck = () => { if (drive.down) throw new Error('Drive 服務暫時無法使用'); };
  const file = (d, n) => ({ getName: () => n, getBlob: () => ({ getDataAsString: () => { ck(); drive.reads++; return drive.f[d][n]; } }), setContent: s => { ck(); drive.writes++; drive.f[d][n] = s; }, getSize: () => drive.f[d][n].length, setTrashed: () => { ck(); delete drive.f[d][n]; } });
  const dir = d => ({ d, getFilesByName: n => { ck(); let u = drive.f[d] && n in drive.f[d]; return { hasNext: () => u, next: () => (u = false, file(d, n)) }; }, createFile: (n, s) => { ck(); (drive.f[d] = drive.f[d] || {})[n] = s; drive.writes++; return file(d, n); }, setTrashed() { delete drive.f[d]; }, getUrl: () => '' });
  Object.assign(h.ctx, { __dir: dir, __has: d => !!drive.f[d], MimeType: { PLAIN_TEXT: 'text/plain' }, ScriptApp: { T: [], getProjectTriggers() { return this.T; }, deleteTrigger(t) { this.T.splice(this.T.indexOf(t), 1); }, newTrigger(n) { const me = this; return { timeBased: () => ({ everyHours: () => ({ create: () => me.T.push({ getHandlerFunction: () => n }) }), everyMinutes: () => ({ create: () => me.T.push({ getHandlerFunction: () => n }) }) }) }; } } });
  h.vm.runInContext("folder = function () { return __dir('玩家存檔'); }; backupFolder = function () { return __dir('備份'); }; subFolder = function (p, n) { return __dir(p.d + '/' + n); }; playerFolder = function (n, c) { return c || __has('玩家存檔/' + n) ? __dir('玩家存檔/' + n) : null; };", h.ctx);
  h.vm.runInContext(fs.readFileSync(path.join(root, 'GAS/星語存檔中心.gs'), 'utf8'), h.ctx, { filename: '星語存檔中心.gs' });
  h.props.GUILD_SA = JSON.stringify({ project_id: 'demo-guild', client_email: 'x@demo', private_key: h.keys.privateKey });
  h.ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: k => h.props[k] ?? null, setProperty: (k, v) => { if (String(v).length > 9216) throw Error('屬性太大'); h.props[k] = String(v); }, deleteProperty: k => { delete h.props[k]; }, getProperties: () => ({ ...h.props }), getKeys: () => Object.keys(h.props) }) };
  h.drive = drive; h.post = (u, action, o) => JSON.parse(h.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action, username: u, token: 'tok-' + u }, o)) } }));
  h.save = (u, x) => Object.assign({ ['zodiac_character_' + u]: '{"name":"小星","id":"cat"}', ['zodiac_stats_' + u]: '{"lv":3}', ['zodiac_cg_cards_' + u]: '[1,2,3]', ['zodiac_cg_prog_' + u]: '{"clear":{"1":1}}', ['zodiac_learn_' + u]: '{"n":1}' }, x);
  return h;
};
