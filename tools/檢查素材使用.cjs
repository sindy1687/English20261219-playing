/* 檢查 assets 裡哪些檔案沒有被網站程式用到，並估算發布大小。只讀取，不刪除、不移動。
 * 執行：node tools/檢查素材使用.cjs　結果寫到 文件/素材使用清單.csv
 * 限制：GM 在後台選過、存在試算表裡的圖片，這裡看不到。移除前要另外核對。 */
const fs = require('fs'), cp = require('child_process'), path = require('path'), crypto = require('crypto'), ROOT = path.join(__dirname, '..'); process.chdir(ROOT);
const M = '星語魔法學院/', L = cp.execFileSync('git', ['ls-files', '-z'], { maxBuffer: 1e8 }).toString().split('\0').filter(f => f && fs.existsSync(f)), size = f => fs.statSync(f).size;
const isCode = f => /\.(js|html|css|gs|json)$/.test(f) && !/^(_原始素材|tests|tools|文件|assets)\//.test(f) && !f.startsWith(M) && !/assets-list|vendor\//.test(f);
const T = L.filter(isCode).map(f => fs.readFileSync(f, 'utf8')).join('\n');
const paths = new Set([...T.matchAll(/assets\/[^'"`)?#<>\\$\n]*/g)].map(m => { try { return decodeURI(m[0]); } catch (e) { return m[0]; } }));
const pre = [...paths].filter(s => !/\.\w{3,4}$/.test(s) && s.length > 7); // 程式用「前面一段＋變數」組出來的路徑，整批視為有用到
function use(f) { const b = path.basename(f), st = b.replace(/\.\w+$/, ''); return paths.has(f) ? '有寫路徑' : pre.some(p => f.startsWith(p)) ? '路徑由程式組成' : T.includes(b) || st.length > 4 && T.includes(st) ? '只有檔名相同' : '找不到'; }
const seen = new Map(), rows = L.filter(f => f.startsWith('assets/')).map(f => { const h = crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex'), d = seen.get(h) || ''; if (!d) seen.set(h, f); return [f, size(f), use(f), d]; });
fs.writeFileSync('文件/素材使用清單.csv', '\ufeff檔案,KB,使用情況,內容相同的檔案\r\n' + rows.map(r => [`"${r[0]}"`, Math.round(r[1] / 1024), r[2], `"${r[3]}"`].join(',')).join('\r\n') + '\r\n');
const mb = n => Math.round(n / 1048576) + ' MB', sum = (a, f) => a.filter(f).reduce((s, r) => s + r[1], 0), all = L.filter(f => !/^[_.]/.test(f)).map(f => [f, size(f)]), top = {};
for (const k of ['有寫路徑', '路徑由程式組成', '只有檔名相同', '找不到']) console.log(k, rows.filter(r => r[2] === k).length + ' 個', mb(sum(rows, r => r[2] === k)));
for (const [f, z] of all) { const d = f.startsWith('assets/') && f.split('/').length > 2 ? f.split('/').slice(0, 2).join('/') : f.split('/')[0]; top[d] = (top[d] || 0) + z; }
console.log('會發布的內容共', mb(sum(all, () => 1))); console.log(Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => '  ' + k + ' ' + mb(v)).join('\n'));
