/* 客人頭上的四種情緒圖示（開心、普通、不耐煩、生氣）：直接用向量畫成 cafe/img/mi-mood-*.webp（96×96 透明底）。
 * 之後有手繪的圖，用同樣檔名蓋掉就好。執行：NODE_PATH 指到有 sharp 的 node_modules，再 node tools/建立咖啡館情緒圖示.cjs */
const sharp = require('sharp'), path = require('path'), I = path.join(__dirname, '..', 'cafe/img');
const INK = '#4a1d63', eye = (x, y, r = 5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + 1.6}" cy="${y - 1.8}" r="1.7" fill="#fff"/>`, ln = d => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>`, blush = c => `<ellipse cx="26" cy="57" rx="6.5" ry="4" fill="${c}" opacity=".55"/><ellipse cx="70" cy="57" rx="6.5" ry="4" fill="${c}" opacity=".55"/>`;
const F = {
  happy: ['#fff3b8', '#f7c948', ln('M28 46q6-9 12 0') + ln('M56 46q6-9 12 0') + `<path d="M34 57q14 19 28 0z" fill="#c2415f" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` + blush('#ff8f8f')],
  ok: ['#efe2ff', '#b995e6', eye(35, 44) + eye(61, 44) + ln('M37 61h22') + blush('#f2a0c8')],
  bored: ['#ffe2bd', '#f0963c', ln('M27 38l14 3') + ln('M69 38l-14 3') + eye(35, 48, 4.6) + eye(61, 48, 4.6) + ln('M36 65q12-9 24 0') + '<path d="M76 26c6 8 7 11 7 14a7 7 0 0 1-14 0c0-3 1-6 7-14z" fill="#8fd0f5" stroke="#3c78ad" stroke-width="2.6"/>'],
  mad: ['#ffc4ba', '#e0404f', ln('M25 35l17 9') + ln('M71 35l-17 9') + eye(36, 50, 4.8) + eye(60, 50, 4.8) + ln('M35 68q13-13 26 0') + '<path d="M69 15l5 8 9-3-4 8 8 4-9 3 1 9-7-6-7 5 1-9-8-4 9-3z" fill="#ffe26a" stroke="#a5202f" stroke-width="2.6" stroke-linejoin="round"/>']
};
(async () => { for (const k in F) { const [a, b, f] = F[k]; await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><defs><radialGradient id="g" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><circle cx="48" cy="50" r="40" fill="${INK}"/><circle cx="48" cy="50" r="37.5" fill="#f0c869"/><circle cx="48" cy="50" r="33.5" fill="url(#g)"/>${f}</svg>`)).webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(I, 'mi-mood-' + k + '.webp')); } console.log('完成：情緒圖示 4 個'); })();
