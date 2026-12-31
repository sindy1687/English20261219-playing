/* 把 farm/shared 的規則寫進 GAS/星語農場.gs。改過規則或數值後執行：node tools/同步農場規則.cjs（加 --check 只檢查）
 * 兩邊不一致時，雲端算的結果會和畫面不同，玩家的進度會跳回雲端版本。 */
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, '');
const F = 'GAS/星語農場.gs', code = ['config', 'rules'].map(f => rd('farm/shared/' + f + '.js')).join(''), old = rd(F), nw = old.replace(/(\/\* fam-rules 開始 \*\/\n)[\s\S]*?(  \/\* fam-rules 結束 \*\/)/, (_, a, b) => a + code + b); if (!nw.includes(code)) throw new Error('找不到寫入位置');
if (process.argv.includes('--check')) { console.log(old === nw ? '✅ 一致' : '❌ 不一致，請執行 node tools/同步農場規則.cjs'); process.exit(old === nw ? 0 : 1); }
if (old !== nw) fs.writeFileSync(path.join(ROOT, F), nw); console.log('已同步');
