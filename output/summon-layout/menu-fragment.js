function summonWalletHtml() {
  var w = W();
  return [['coin', 'res2-coin.png', w.starCoin, '金幣'], ['gem', 'res2-gem.png', w.starGem, '星鑽'], ['ticket', 'res2-ticket.png', w.wishTicket, '星願券']].map(function (r) {
    return '<div class="sm-wallet-chip"><img src="assets/cg/' + r[1] + '" alt="' + r[3] + '"><b>' + fmt(r[2]) + '</b><button onclick="CG.summonNav(\'' + r[0] + '\')" aria-label="取得' + r[3] + '">＋</button></div>';
  }).join('');
}
function summonHeader() {
  var nav = [['home', 'hub-castle.svg', '首頁'], ['tasks', 'nav-quest.png', '任務'], ['bag', 'nav-bag.png', '背包'], ['cards', 'nav2-card.png', '卡牌'], ['shop', 'nav2-shop.png', '商店']];
  return '<header class="sm-top"><button class="sm-logo" onclick="CG.close()" aria-label="返回星語魔法學院"><strong>★ 星語魔法學院</strong><small>Astra English Academy</small></button>' +
    '<nav class="sm-top-nav" aria-label="學院功能">' + nav.map(function (n) { return '<button onclick="CG.summonNav(\'' + n[0] + '\')"><img src="assets/cg/' + n[1] + '" alt=""><span>' + n[2] + '</span></button>'; }).join('') + '</nav>' +
    '<div class="sm-wallet" id="smWallet">' + summonWalletHtml() + '</div><button class="sm-settings" onclick="CG.summonTools()" aria-label="設定與召喚工具"><img src="assets/cg/icon-settings-gear.png" alt=""></button></header>';
}
function fitSummon() {
  var root = $('cgRoot');
  if (!root || !root.classList.contains('pg-summon')) return;
  root.style.setProperty('--summon-scale', Math.min(root.clientWidth / 1672, root.clientHeight / 941));
}
window.addEventListener('resize', fitSummon);
CG.summonNav = function (target) {
  var exchangeTab = {coin:'gold',gem:'gems',ticket:'tickets'}[target];
  if (exchangeTab && window.CurrencyExchange) return window.CurrencyExchange.open(exchangeTab);
  if (target === 'bag') return CG.itemBag();
  if (target === 'cards') return CG.go('cards');
  if (target === 'shop' || target === 'coin' || target === 'gem') return CG.go('wish');
  if (target === 'ticket') return CG.ticketHelp();
  if (target === 'home') return CG.close();
  var button = document.querySelector(target === 'settings' ? '.gogear' : '.gonav[data-todo="任務"]');
  if (button) { CG.close(); button.click(); }
  else A.toast(target === 'settings' ? '請從學院首頁開啟設定' : '請從學院首頁查看任務');
};
CG.summonTools = function () {
  modal('<button class="sm-tools-close" onclick="this.closest(\'.cg-modal\').remove()" aria-label="關閉召喚工具">✕</button><h3>召喚工具與設定</h3><div class="sm-tools-list">' +
    '<button class="cg-btn" onclick="CG.phraseBook()">英文圖鑑</button>' +
    '<button class="cg-btn" onclick="CG.itemBag()">道具背包</button>' +
    '<button class="cg-btn" onclick="CG.rateHelp()">詳細機率</button>' +
    '<button class="cg-btn" onclick="CG.moreHist()">完整召喚紀錄</button>' +
    '<button class="cg-btn" onclick="this.closest(\'.cg-modal\').remove();CG.summonNav(\'settings\')">學院設定</button></div>');
};
function pgSummon() {
  if (cloudOn() && A.cloud.api && (!pgSummon._warm || Date.now() - pgSummon._warm > 20000)) {
    pgSummon._warm = Date.now(); try { A.cloud.api('ping', {}); } catch (e) { }
  }
  try { smPreload(); } catch (e) { }
  var h3 = S.inv.hist.slice(-3).reverse(), p = POOLS[poolIdx];
  var poolIcons = ['crystal-emblem', 'zodiac', 'element', 'pet', 'beast', 'festival'];
  var poolArtwork = [
    ['sm-standard-cast', 'standard-cast.webp'],
    ['sm-zodiac-cast', 'zodiac-cast.png'],
    ['sm-element-cast', 'element-cast.png']
  ][poolIdx];
  var FRACE = {1:['星座族'],2:['元素族'],3:['獸族','幻獸族'],4:['神族','龍族']};
  var feat = CARDS.filter(function (d) {
    if (d.rar !== 'SSR' || d.off) return false;
    if (poolIdx === 1) return d.race === '星座族';
    return d.race !== '星座族' && (!FRACE[poolIdx] || FRACE[poolIdx].indexOf(d.race) >= 0);
  });
  var fp = featPg[poolIdx] || 0, fpages = Math.max(1, Math.ceil(feat.length / 3));
  fp = ((fp % fpages) + fpages) % fpages; featPg[poolIdx] = fp;
  feat = feat.slice(fp * 3, fp * 3 + 3);
  var tk = '<img src="assets/cg/res2-ticket.png" alt="星願券">';
  return '<div class="hub-scene sm-scene">' + summonHeader() + '<div class="cg-body sm-body">' +
    '<aside class="sm-left"><h2>星願召喚</h2><div class="sm-pool-list">' + POOLS.map(function (pl, i) {
      return '<button class="sm-pool' + (i === poolIdx ? ' on' : '') + '" aria-pressed="' + (i === poolIdx) + '" onclick="CG.pool(' + i + ')"><img src="assets/cg/summon-reference/' + poolIcons[i] + '.webp" alt=""><b>' + pl[0] + '</b></button>';
    }).join('') + '</div></aside>' +
    '<main class="sm-mid"><div class="sm-theme"><h1>' + p[0] + '</h1><p>✦ ' + p[2] + ' ✦</p></div>' +
    '<div class="sm-stage" aria-hidden="true">' +
    (poolArtwork ? '<div class="sm-magic-ring"></div><img class="' + poolArtwork[0] + '" src="assets/cg/summon-reference/' + poolArtwork[1] + '" alt="' + p[0] + '角色群像">' :
      '<img class="sm-ch knight" src="assets/cg/summon-reference/knight.webp" alt=""><img class="sm-ch fairy" src="assets/cg/summon-reference/fairy.webp" alt=""><img class="sm-ch witch" src="assets/cg/summon-reference/witch.webp" alt="">' +
      '<div class="sm-magic-ring"></div><div class="sm-crystal"><img src="assets/cg/summon-altar-crystal.png" alt=""></div><div class="sm-focus-orbit"></div>') + '</div>' +
    '<div class="sm-pity">十連第 10 抽必得 <b>SR</b> 以上・再 <b>' + Math.max(1, PITY_SSR - W().pityCount) + '</b> 抽內必得 <b>SSR</b></div>' +
    '<div class="sm-pulls"><button class="sm-pull one" onclick="CG.pull(1)" aria-label="單次召喚，消耗1張星願券"><img class="sm-pull-art" src="assets/cg/btn-pull1.png" alt=""><strong>單次召喚</strong><span class="sm-pull-cost">×1</span></button>' +
    '<button class="sm-pull ten" onclick="CG.pull(10)" aria-label="十次召喚，消耗10張星願券"><img class="sm-pull-art" src="assets/cg/btn-pull10.png" alt=""><strong>十次召喚</strong><span class="sm-pull-cost">×10</span></button></div></main>' +
    '<aside class="sm-right"><section class="sm-panel feat"><h2 class="sm-h">精選角色</h2>' +
    (fpages > 1 ? '<button class="sm-feat-prev" onclick="CG.featPage(-1)" aria-label="上一組精選角色">‹</button><button class="sm-feat-next" onclick="CG.featPage(1)" aria-label="下一組精選角色">›</button>' : '') +
    '<div class="cards">' + feat.map(function (d) {
      return '<button onclick="CG.cardInfo(' + d.id + ')" aria-label="查看' + esc(d.zh) + '"><img class="pt" src="' + faceOf(d,3) + '" alt=""><em class="sm-ssr">SSR</em><span>' + esc(d.zh) + '</span></button>';
    }).join('') + '</div></section>' +
    '<section class="sm-panel rates"><button class="sm-h sm-rate-help" onclick="CG.rateHelp()" aria-label="查看詳細召喚機率">召喚機率</button><img class="sm-rate-crystal" src="assets/cg/summon-reference/crystal-emblem.webp" alt="">' +
    '<div class="sm-rate-rows">' + ['SSR','SR','R','N'].map(function (r) {
      return '<div class="rr"><em class="rb ' + r.toLowerCase() + '">' + r + '</em><b>' + (RARITY[r].rate * 100).toFixed(2) + '%</b></div>';
    }).join('') + '</div></section>' +
    '<section class="sm-panel hist"><button class="sm-h" onclick="CG.moreHist()" aria-label="查看完整召喚紀錄">召喚紀錄</button><div class="sm-history-rows">' +
    (h3.length ? h3.map(function (h) { return '<div class="row"><img src="' + histFace(h) + '" alt=""><span>' + esc(histTxt(h)) + '</span><small>' + ago(h.t) + '</small></div>'; }).join('') : '<p class="empty">還沒有召喚紀錄，試試單次召喚吧！</p>') + '</div></section></aside>' +
    '<footer class="sm-foot"><button onclick="CG.go(\'dex\')"><img src="assets/cg/nav-quest.png" alt="">卡池圖鑑</button><button onclick="CG.go(\'shop\')"><img src="assets/cg/pool-ico-1.png" alt="">指定兌換</button><button onclick="CG.go(\'shop\')"><img src="assets/cg/summon-reference/crystal-emblem.webp" alt="">碎片商店</button>' +
    '<span class="sm-shard"><img src="assets/cg/res2-shard.png" alt="">星辰碎片：<b id="smShardCount">' + fmt(W().starShard) + '</b></span></footer>' +
    (A.isTeacher && A.isTeacher() ? '<a class="sm-gm" href="gm.html" target="_blank" rel="noopener">⚒ GM管理中心</a>' : '') + '</div></div>';
}
