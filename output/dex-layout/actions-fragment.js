CG.dexFilter = function (key,value) {
  var allowed = {el:[''].concat(EKEYS),rar:['','N','R','SR','SSR'],own:['','y','n'],sort:['rar','power','lv','time']};
  if (!allowed[key] || allowed[key].indexOf(value)<0) return;
  dexF[key] = value; dexF.page = 0; render();
};
CG.dexSearch = function (input,event) {
  if (event && event.isComposing) return;
  if (dexF.q === input.value) return;
  dexF.q = input.value; dexF.page = 0;
  var start = input.selectionStart, end = input.selectionEnd;
  render();
  var next = $('dexSearch');
  if (next) { next.focus({preventScroll:true}); if (start!=null && end!=null) next.setSelectionRange(start,end); }
};
CG.dexPage = function (page) {
  var model = dexModel();
  dexF.page = Math.max(0,Math.min(model.pages-1,Math.floor(Number(page)||0))); render();
};
CG.dexReset = function () { dexF = {el:'',rar:'',own:'',q:'',sort:'rar',page:0}; render(); };
