function dexAcquiredAt(inst, index) {
  if (!inst) return -1;
  var raw = inst.acquiredAt || inst.obtainedAt || inst.createdAt, time = Number(raw);
  if (!Number.isFinite(time) || time <= 0) time = raw ? Date.parse(raw) : 0;
  if (time > 1000000000 && time < 100000000000) time *= 1000;
  if (Number.isFinite(time) && time > 0) return time;
  var uidTime = /^(\d{13})(?:_|$)/.exec(String(inst.uid || ''));
  return uidTime ? Number(uidTime[1]) : index + 1;
}
function dexModel() {
  var owned = Object.create(null), RK = {N:0,R:1,SR:2,SSR:3};
  S.cards.forEach(function (inst, index) {
    var prior = owned[inst.cid], entry = {inst:inst, acquired:dexAcquiredAt(inst,index)};
    if (!prior || (inst.stage || 0) > (prior.inst.stage || 0) ||
      ((inst.stage || 0) === (prior.inst.stage || 0) && (inst.lv || 1) > (prior.inst.lv || 1)) ||
      ((inst.stage || 0) === (prior.inst.stage || 0) && (inst.lv || 1) === (prior.inst.lv || 1) && cardPower(inst) > cardPower(prior.inst))) owned[inst.cid] = entry;
  });
  var all = CARDS.map(function (d) {
    var item = owned[d.id], inst = item ? item.inst : null;
    return {d:d,inst:inst,rar:inst ? curRar(inst) : d.rar,power:inst ? cardPower(inst) : -1,lv:inst ? Number(inst.lv || 1) : -1,acquired:item ? item.acquired : -1};
  });
  var query = String(dexF.q || '').trim().toLocaleLowerCase();
  var list = all.filter(function (row) {
    return (!dexF.el || row.d.el === dexF.el) && (!dexF.rar || row.rar === dexF.rar) &&
      (!dexF.own || (dexF.own === 'y') === !!row.inst) &&
      (!query || (row.d.zh + ' ' + row.d.en).toLocaleLowerCase().indexOf(query) >= 0);
  });
  list.sort(function (a,b) {
    var diff = dexF.sort === 'power' ? b.power-a.power : dexF.sort === 'lv' ? b.lv-a.lv : dexF.sort === 'time' ? b.acquired-a.acquired : RK[b.rar]-RK[a.rar];
    return diff || a.d.id-b.d.id;
  });
  var pages = Math.max(1,Math.ceil(list.length/12)), page = Math.max(0,Math.min(pages-1,Math.floor(Number(dexF.page)||0)));
  var have = all.filter(function (row) { return !!row.inst; }).length;
  return {all:all,list:list,items:list.slice(page*12,page*12+12),page:page,pages:pages,have:have,total:all.length,pct:all.length ? Math.round(have/all.length*100) : 0};
}
function dexCell(row) {
  var d = row.d;
  if (row.inst) return myCell(d,row.inst).replace('<button ', '<button data-cid="' + d.id + '" aria-label="查看' + esc(d.zh) + '詳細資料" ').replace('class="mc2 ', 'class="mc2 dx-card ');
  return '<button class="mc2 dx-card off r-' + d.rar + ' el-' + d.el + '" data-cid="' + d.id + '" onclick="CG.cardInfo(' + d.id + ')" aria-label="' + esc(d.zh) + '，未收藏，查看詳細資料" title="' + esc(d.zh) + '・未收藏">' +
    '<div class="fw"><div class="pic"><img class="sil" src="' + faceOf(d) + '" alt="" loading="lazy"></div>' +
    '<img class="frm" src="assets/cg/frame3-' + d.rar.toLowerCase() + '.png" alt="">' +
    '<img class="dx-lock" src="assets/cg/dex-lock.svg" alt=""><span class="dx-unowned">未收藏</span></div></button>';
}
function dexPages(model) {
  var numbers = [0,1,2,model.page-1,model.page,model.page+1,model.pages-1].filter(function (n) { return n>=0 && n<model.pages; });
  numbers = Array.from(new Set(numbers)).sort(function (a,b) { return a-b; });
  var out = '<button class="dx-page-arrow" onclick="CG.dexPage(' + (model.page-1) + ')" aria-label="上一頁"' + (model.page===0 ? ' disabled' : '') + '>‹</button>', last = -1;
  numbers.forEach(function (n) {
    if (n>last+1) out += '<span class="dx-page-gap" aria-hidden="true">…</span>';
    out += '<button class="dx-page-number' + (n===model.page ? ' on' : '') + '" onclick="CG.dexPage(' + n + ')" aria-label="第' + (n+1) + '頁"' + (n===model.page ? ' aria-current="page"' : '') + '>' + (n+1) + '</button>';
    last = n;
  });
  return out + '<button class="dx-page-arrow" onclick="CG.dexPage(' + (model.page+1) + ')" aria-label="下一頁"' + (model.page===model.pages-1 ? ' disabled' : '') + '>›</button>';
}
function fitDex() {
  var root = $('cgRoot');
  if (root && root.classList.contains('pg-dex')) root.style.setProperty('--dex-scale',Math.min(root.clientWidth/1672,root.clientHeight/941));
}
window.addEventListener('resize',fitDex);
function pgDex() {
  var model = dexModel(); dexF.page = model.page;
  var chip = function (key,value,label) {
    return '<button type="button" class="dx-chip' + (dexF[key]===value ? ' on' : '') + '" aria-pressed="' + (dexF[key]===value) + '" onclick="CG.dexFilter(\'' + key + '\',\'' + value + '\')">' + label + '</button>';
  };
  var sortOptions = [['rar','稀有度排序'],['power','戰力排序'],['lv','等級排序'],['time','獲得時間排序']];
  return '<div class="dex-scene">' + head('卡牌圖鑑') + '<section class="dx-board" aria-label="卡牌圖鑑">' +
    '<div class="dx-toolbar"><div class="dx-progress"><strong>❧ 收藏進度 <b>' + model.have + ' / ' + model.total + '</b></strong><div class="dx-progress-track" role="progressbar" aria-label="角色收藏進度" aria-valuemin="0" aria-valuemax="' + model.total + '" aria-valuenow="' + model.have + '"><i style="width:' + model.pct + '%"></i></div><span>' + model.pct + '% ❧</span></div>' +
    '<label class="dx-search"><span aria-hidden="true">⌕</span><input id="dexSearch" type="search" placeholder="搜尋卡牌" aria-label="搜尋角色名稱" value="' + esc(dexF.q) + '" oninput="CG.dexSearch(this,event)" oncompositionend="CG.dexSearch(this,event)"></label>' +
    '<select class="dx-sort" aria-label="卡片排序" onchange="CG.dexFilter(\'sort\',this.value)">' + sortOptions.map(function (o) { return '<option value="' + o[0] + '"' + (dexF.sort===o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
    '<div class="dx-filters"><div class="dx-filter-group" role="group" aria-label="屬性篩選">' + chip('el','','全部') + EKEYS.map(function (el) { return chip('el',el,'<img src="assets/battle/badge-' + el + '.png" alt="">' + ELEMENTS[el].name); }).join('') + '</div>' +
    '<div class="dx-filter-group" role="group" aria-label="稀有度篩選">' + chip('rar','','全部') + ['N','R','SR','SSR'].map(function (r) { return chip('rar',r,'<span class="dx-rarity dx-rarity-' + r.toLowerCase() + '">' + r + '</span>'); }).join('') + '</div>' +
    '<div class="dx-filter-group" role="group" aria-label="收藏篩選">' + chip('own','','全部') + chip('own','y','✓ 已收藏') + chip('own','n','○ 未收藏') + '</div></div>' +
    '<div class="dx-grid" aria-label="每頁12張卡片">' + (model.items.length ? model.items.map(dexCell).join('') : '<div class="dx-empty"><p>沒有符合條件的卡牌</p><button onclick="CG.dexReset()">清除篩選</button></div>') + '</div>' +
    '<footer class="dx-pagination"><span class="dx-result-count" role="status">' + model.list.length + ' 位角色・第 ' + (model.page+1) + ' / ' + model.pages + ' 頁</span><nav aria-label="圖鑑分頁">' + dexPages(model) + '</nav></footer></section>' +
    (A.isTeacher && A.isTeacher() ? '<a class="dx-gm" href="gm.html" target="_blank" rel="noopener">⚒ GM 管理中心</a>' : '') + '</div>';
}
