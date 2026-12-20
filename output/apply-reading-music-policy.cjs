const fs=require('fs');
for(const file of ['cardgame.js','星語魔法學院/cardgame.js']){
 let s=fs.readFileSync(file,'utf8');
 s=s.replace("function enterOverlay(id, theme) { overlays", "function enterOverlay(id, theme) { quietReasons['overlay:'+id] = !/^(library|collection|home)$/.test(theme); if (!quietReasons['overlay:'+id]) delete quietReasons['overlay:'+id]; overlays");
 s=s.replace("function leaveOverlay(id) { overlays", "function leaveOverlay(id) { delete quietReasons['overlay:'+id]; overlays");
 s=s.replace("    activeBattle = false;\n    if (page === 'summon')", "    activeBattle = false;\n    if (/^(home|menu|dex|cards|col|adv|wq|isles|tower|mats)$/.test(page)) delete quietReasons['interactive-page'];\n    else quietReasons['interactive-page'] = true;\n    delete quietReasons.battle;\n    if (page === 'summon')");
 s=s.replace('stop: function () { activeBattle = false; overlays = []; chooseScene(null); }', 'stop: function () { activeBattle = false; overlays = []; quietReasons = {}; chooseScene(null); }');
 s=s.replace('      activeBattle = !!on;\n      chooseScene', '      activeBattle = !!on;\n      if (on) quietReasons.battle = true;\n      chooseScene');
 s=s.replace("    Sfx.focus('listening-question', false); Sfx.duck(false);", "    Sfx.focus('battle', false); Sfx.focus('listening-question', false); Sfx.duck(false);");
 s=s.replace('function endBattle(winRes) {\n  stopClock();', "function endBattle(winRes) {\n  stopClock(); Sfx.focus('battle', false);");
 s=s.replace("CG.flee = function () { stopClock();", "CG.flee = function () { stopClock(); Sfx.focus('battle', false);");
 s=s.replace("    ov.className = 'wq-study wq-maze';", "    Sfx.focus('maze', true);\n    ov.className = 'wq-study wq-maze';");
 s=s.replace("function close() { document.removeEventListener('keydown', onEsc, true); ov.remove();", "function close() { Sfx.focus('maze', false); document.removeEventListener('keydown', onEsc, true); ov.remove();");
 s=s.replace('  function chest(ov, R) {', "  function chest(ov, R) {\n    Sfx.focus('chest-game', true);\n    ov.addEventListener('close', function () { Sfx.focus('chest-game', false); }, {once:true});");
 s=s.replace("      var coins = lv * 15, got =", "      Sfx.focus('chest-game', false);\n      var coins = lv * 15, got =");
 s=s.replace("    var box = ov.querySelector('.wq-review'), i = 0;", "    Sfx.focus('review-game', true);\n    ov.addEventListener('close', function () { Sfx.focus('review-game', false); }, {once:true});\n    var box = ov.querySelector('.wq-review'), i = 0;");
 s=s.replace("if (i >= list.length) { box.innerHTML", "if (i >= list.length) { Sfx.focus('review-game', false); box.innerHTML");
 s=s.replace('  var lv = c.asc + 1, ans;','  Sfx.focus(\'ascend-question\', true);\n  try {\n  var lv = c.asc + 1, ans;');
 s=s.replace('  function ok() { c.asc++;', "  } finally { Sfx.focus('ascend-question', false); }\n  function ok() { c.asc++;");
 fs.writeFileSync(file,s);
}
for(const dir of ['','星語魔法學院/']){
 const f=dir+'index.html';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/cardgame.js\?v=[^"\s]+/g,'cardgame.js?v=217-reading-music'));
}
