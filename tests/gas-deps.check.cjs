// 檢查所有 GAS 檔案：有沒有用到不存在的名稱（is not defined）、不同檔案有沒有重複定義、存檔中心的必要函式清單有沒有漏。執行：node tests/gas-deps.check.cjs
const fs = require('fs'), path = require('path'), os = require('os'), root = path.join(__dirname, '..'), D = path.join(root, 'GAS');
function findTs() { const L = ['typescript'], b = path.join(os.homedir(), 'AppData/Local/Programs/Microsoft VS Code'), add = r => { const p = path.join(r, 'resources/app/extensions/node_modules/typescript/lib/typescript.js'); if (fs.existsSync(p)) L.push(p); }; if (fs.existsSync(b)) { add(b); fs.readdirSync(b).forEach(x => add(path.join(b, x))); } for (const p of L) try { return require(p); } catch (e) { } return null; }
const ts = findTs(); if (!ts) { console.log('❌ 找不到 TypeScript（VS Code 內建的也可以），沒有檢查'); process.exit(1); }
const ENV = new Set('Object String Number Boolean Array Math JSON Date Error RegExp Promise Map Set WeakMap Symbol Uint8Array Int16Array Infinity NaN isNaN isFinite parseInt parseFloat encodeURI encodeURIComponent decodeURIComponent undefined Logger SpreadsheetApp PropertiesService CacheService LockService UrlFetchApp ScriptApp DriveApp Utilities Session ContentService MimeType MailApp HtmlService Sheets'.split(' '));
const names = fs.readdirSync(D).filter(f => f.endsWith('.gs')), src = {}; names.forEach((f, i) => src['/g' + i + '.js'] = fs.readFileSync(path.join(D, f), 'utf8'));
const host = { fileExists: f => f in src, readFile: f => src[f], getSourceFile: f => f in src ? ts.createSourceFile(f, src[f], 99, true, 1) : undefined, getDefaultLibFileName: () => '', writeFile() { }, getCurrentDirectory: () => '/', getCanonicalFileName: f => f, useCaseSensitiveFileNames: () => true, getNewLine: () => '\n' };
const prog = ts.createProgram(Object.keys(src), { allowJs: true, checkJs: true, noLib: true, noEmit: true, target: 99 }, host), def = {}, miss = [], syn = []; let bad = 0; const fail = m => { bad++; console.log('❌ ' + m); };
names.forEach((n, i) => prog.getSourceFile('/g' + i + '.js').statements.forEach(s => (ts.isFunctionDeclaration(s) ? [s.name.text] : ts.isVariableStatement(s) ? s.declarationList.declarations.map(d => d.name.text) : []).forEach(x => (def[x] = def[x] || new Set()).add(n))));
names.forEach((n, i) => { const f = prog.getSourceFile('/g' + i + '.js'); prog.getSyntacticDiagnostics(f).forEach(d => fail(n + ' 語法錯誤：' + d.messageText));
  prog.getSemanticDiagnostics(f).filter(d => d.start !== undefined && /^Cannot find name|^Cannot find global/.test(ts.flattenDiagnosticMessageText(d.messageText, ' '))).forEach(d => { const x = f.text.substr(d.start, d.length), line = f.getLineAndCharacterOfPosition(d.start).line + 1, row = f.text.split('\n')[line - 1]; if (def[x] || ENV.has(x) || new RegExp('typeof ' + x + '\\b').test(row)) return; fail(n + ':' + line + ' 用到不存在的名稱 ' + x); }); });
for (const x in def) if (def[x].size > 1) fail('重複定義 ' + x + '：' + [...def[x]].join('、'));
{ // 存檔中心用到的外部函式，都要列在 svDeps 裡
  const H = '星語存檔中心.gs', f = prog.getSourceFile('/g' + names.indexOf(H) + '.js'), list = /function svDeps\(\) \{([\s\S]*?)\n\}/.exec(f.text)[1], used = new Set(); (function walk(n) { if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) used.add(n.expression.text); ts.forEachChild(n, walk); })(f);
  for (const x of used) if (def[x] && !def[x].has(H) && !new RegExp('typeof ' + x + '\\b').test(f.text)) fail('svDeps 漏列 ' + x + '（在 ' + [...def[x]][0] + '）'); if (used.size < 30 || !list) fail('存檔中心解析失敗');
}
{ // 兩個檔案的版本要一樣；鏡像資料夾的 GAS 不能是舊的（曾經有人從那裡貼到舊主程式）
  const v = (f, k) => +(new RegExp('var ' + k + ' = (\\d+)').exec(fs.readFileSync(path.join(D, f), 'utf8')) || [])[1]; if (!(v('星語魔法學院雲端.gs', 'SAVE_MAIN_VER') >= +/SV_NEED = (\d+)/.exec(fs.readFileSync(path.join(D, '星語存檔中心.gs'), 'utf8'))[1])) fail('主程式和存檔中心版本不同');
  const M = path.join(root, '星語魔法學院/GAS'); if (fs.existsSync(M)) names.forEach(f => { const p = path.join(M, f), t = x => fs.readFileSync(x, 'utf8').replace(/\r/g, ''); if (!fs.existsSync(p) || t(p) !== t(path.join(D, f))) fail('星語魔法學院/GAS/' + f + ' 不是最新的'); });
}
console.log(bad ? '❌ GAS 相依性：' + bad + ' 個問題' : '✅ GAS 相依性：' + names.length + ' 個檔案、' + Object.keys(def).length + ' 個名稱，沒有未定義或重複'); process.exit(bad ? 1 : 0);
