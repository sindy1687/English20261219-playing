/* 更新 GM 管理中心「圖片管理」的網站圖片清單
 * 在 assets 資料夾加了新圖片後，在網站資料夾執行：node tools/更新圖片清單.cjs
 * 會重新產生 assets-list.js（只有清單，不會動到任何圖片） */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'js', 'assets-list.js');
const SKIP = /(^|\/)(_bak[^/]*|old|source-chars|line_stickers|math|coffee|rpg\/forest-(recovery-work|equipment-26)|0[1-7]-[^/]*)(\/|$)/;   // 備份、原始素材、沒有發布到網站（_config.yml）的資料夾不列出
const list = {};
(function walk(dir) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
    const full = path.join(dir, d.name), rel = path.relative(ROOT, full).split(path.sep).join('/');
    if (d.isDirectory()) { if (!SKIP.test(rel)) walk(full); return; }
    if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(d.name)) return;
    const folder = path.dirname(rel);
    (list[folder] = list[folder] || []).push([d.name, Math.round(fs.statSync(full).size / 1024)]);
  });
})(path.join(ROOT, 'assets'));
Object.keys(list).forEach((k) => list[k].sort((a, b) => a[0].localeCompare(b[0])));
const n = Object.keys(list).reduce((a, k) => a + list[k].length, 0);
fs.writeFileSync(OUT, '/* 網站圖片清單（由 更新圖片清單.cjs 產生，請不要手動修改） */\nwindow.ASSET_LIST = ' + JSON.stringify(list) + ';\n');
console.log('已更新 assets-list.js：' + Object.keys(list).length + ' 個資料夾、' + n + ' 張圖片');
