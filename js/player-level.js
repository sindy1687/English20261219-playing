/* Shared account experience. Legacy adventure EXP is imported once per account. */
(function () {
 'use strict';
 const NEED = 1800;
 function read(key) { try { return JSON.parse(localStorage.getItem(key) || 'null') || {}; } catch (_) { return {}; } }
 function get() {
  const user = window.ASTRA.user(), key = 'zodiac_stats_' + user, s = read(key);
  s.lv = Math.max(1, Math.floor(Number(s.lv) || 1)); s.xp = Math.max(0, Number(s.xp) || 0);
  if (!s.adventureXpMerged) {
   const old = read('zodiac_cg_prog_' + user);
   let xp = Math.max(0, Number(old.pexp) || 0);
   for (let lv = 1; lv < Math.min(10000, Number(old.plv) || 1); lv++) xp += Math.round(100 * Math.pow(lv, 1.3));
   s.xp += xp; s.adventureXpMerged = true;
  }
  s.lv += Math.floor(s.xp / NEED); s.xp %= NEED;
  localStorage.setItem(key, JSON.stringify(s));
  return Object.assign({}, s, { exp: s.xp, need: NEED });
 }
 function paint(s) {
  const el = document.getElementById('lvVal');
  if (el) { const changed = el.textContent !== String(s.lv); el.textContent = s.lv; if(changed && el.animate) el.animate([{transform:'scale(1)'},{transform:'scale(1.2)'},{transform:'scale(1)'}],{duration:400}); }
  const text = document.getElementById('xpTxt'), bar = document.getElementById('xpBar'), value = document.getElementById('xpVal');
  if(text) text.textContent = 'EXP ' + s.xp.toLocaleString() + ' / ' + NEED.toLocaleString();
  if(bar) bar.style.width = s.xp / NEED * 100 + '%';
  if(value) value.textContent = s.xp.toLocaleString();
 }
 function add(n) {
  const s = get(), before = s.lv;
  s.xp += Math.max(0, Math.round(Number(n) || 0)); s.lv += Math.floor(s.xp / NEED); s.xp %= NEED;
  delete s.exp; delete s.need;
  localStorage.setItem('zodiac_stats_' + window.ASTRA.user(), JSON.stringify(s));
  paint(s); return { lv:s.lv, gained:s.lv-before };
 }
 window.PlayerLevel = { get:get, add:add, refresh:function(){paint(get());} };
 if(window.ASTRA) window.PlayerLevel.refresh();
})();
