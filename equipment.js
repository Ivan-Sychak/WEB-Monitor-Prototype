'use strict';
let equipmentSearch='', equipmentFilter='all', equipmentFirm='', lastEquipmentFilterRoute='';
const equipmentNavigation = new Map();
let resumedEquipment = '';
function equipmentNavState(f) {
  if(!equipmentNavigation.has(f.id)) equipmentNavigation.set(f.id,{tail:[],expanded:new Set(),scrollTop:0});
  return equipmentNavigation.get(f.id);
}
function equipmentSelection(f,tail) {
  const [kind,id,view,pid]=tail;
  const asset=kind==='asset'?visibleAssets(f).find(x=>x.id===id):null;
  const point=view==='point'?asset?.points.find(x=>x.id===pid):null;
  const folderId=asset?.parent??(kind==='folder'?id:'');
  const path=foldersPath(f,folderId);
  const folder=kind==='folder'?scopedFolders(f).find(x=>x.id===id):null;
  const valid=(!['folder','asset'].includes(kind)||Boolean(folder||asset))&&(view!=='point'||Boolean(point));
  return {kind,view,asset,point,folderId,path,folder,valid};
}
function equipmentNavRoute(f,section,mobile) {
  if(section==='equipment'||mobile) return routeFor(f,'equipment');
  const {tail}=equipmentNavState(f);
  return equipmentSelection(f,tail).valid?routeFor(f,'equipment',...tail):routeFor(f,'equipment');
}
function rememberEquipmentRoute(f,tail,previousRoute) {
  const resume=resumedEquipment===activeRoute;
  resumedEquipment='';
  const selection=equipmentSelection(f,tail);
  if(!selection.valid||selection.view==='settings') return selection;
  const state=equipmentNavState(f);
  const ancestors=selection.folder?selection.path.slice(0,-1):selection.path;
  const ancestorIds=ancestors.map(parent=>parent.id);
  if(selection.point) ancestorIds.push(selection.asset.id);
  const ancestry=ancestorIds.join('/');
  if(!resume&&(previousRoute!==activeRoute||state.ancestry!==ancestry)) {
    ancestorIds.forEach(id=>state.expanded.add(id));
  }
  state.tail=tail;
  state.ancestry=ancestry;
  return selection;
}
function scopedFolders(f) {
  if(!f.scope) return f.folders;
  const ids=new Set([f.scope,...foldersPath(f,f.scope).map(x=>x.id)]);
  visibleAssets(f).forEach(a=>foldersPath(f,a.parent).forEach(x=>ids.add(x.id)));
  return f.folders.filter(x=>ids.has(x.id)||foldersPath(f,x.parent).some(p=>p.id===f.scope));
}
function equipmentCrumbs(f,{path,folder,asset,point}) {
  if(!folder&&!asset) return '';
  const parts=[link('Оборудование',routeFor(f,'equipment'))];
  path.forEach(x=>{
    if(x!==folder) parts.push(link(x.name,routeFor(f,'equipment','folder',x.id)));
  });
  if(point) parts.push(link(asset.name,assetRoute(f,asset)));
  parts.push('<span aria-current="page">'+esc((point||asset||folder).name)+'</span>');
  return '<nav class="row crumbs" aria-label="Путь">'+parts.join('<span aria-hidden="true">›</span>')+'</nav>';
}
function folderOptions(f,excluded='') {
  return [['','Корень предприятия'],...f.folders.filter(x=>x.id!==excluded&&!foldersPath(f,x.parent).some(p=>p.id===excluded)).sort((a,b)=>foldersPath(f,a.id).map(x=>x.name).join(' / ').localeCompare(foldersPath(f,b.id).map(x=>x.name).join(' / '))).map(x=>[x.id,foldersPath(f,x.id).map(y=>y.name).join(' / ')])];
}
function equipmentTree(f,{folder,asset,point,valid}) {
  const {expanded}=equipmentNavState(f);
  const assets=visibleAssets(f), folders=scopedFolders(f);
  const selected=valid?(point?.id||asset?.id||folder?.id):null;
  const list=(items,groupId='',open=true)=>'<ul'+(groupId?' id="'+esc(groupId)+'"':'')+(open?'':' hidden')+'>'+items+'</ul>';
  function node(item,route,icon,children='') {
    const groupId='tree-node-'+item.id;
    const open=expanded.has(item.id);
    const toggle=children?'<button type="button" class="tree-toggle" aria-label="Ветвь: '+esc(item.name)+'" aria-expanded="'+open+'" aria-controls="'+esc(groupId)+'" data-branch="'+esc(item.id)+'">'+uiIcon('chevron')+'</button>':'<span class="tree-spacer"></span>';
    const name='<a class="tree-link" href="#'+esc(route)+'" title="'+esc(item.name)+'" '+(item.id===selected?'aria-current="page"':'')+'>'+uiIcon(icon)+'<span>'+esc(item.name)+'</span></a>';
    return '<li><div class="tree-row">'+toggle+name+'</div>'+(children?list(children,groupId,open):'')+'</li>';
  }
  function branch(parent) {
    const folderNodes=folders.filter(x=>x.parent===parent).map(x=>node(x,routeFor(f,'equipment','folder',x.id),'folder',branch(x.id)));
    const assetNodes=assets.filter(x=>x.parent===parent).map(x=>node(x,assetRoute(f,x),'equipment',x.points.map(p=>node(p,assetRoute(f,x,'point',p.id),'point')).join('')));
    return folderNodes.concat(assetNodes).join('');
  }
  const items=branch('');
  return items?'<div class="sidebar-tree" role="group" aria-label="Дерево оборудования">'+list(items)+'</div>':'';
}
function bindEquipmentTree(f) {
  const tree=app.querySelector('.sidebar-tree');
  if(!tree||!tree.getClientRects().length) return;
  const state=equipmentNavState(f);
  tree.scrollTop=state.scrollTop;
  const selected=tree.querySelector('[aria-current="page"]');
  if(selected?.getClientRects().length) {
    const view=tree.getBoundingClientRect(), row=selected.getBoundingClientRect();
    if(row.top<view.top) tree.scrollTop+=row.top-view.top;
    if(row.bottom>view.bottom) tree.scrollTop+=row.bottom-view.bottom;
  }
  tree.addEventListener('scroll',()=>{state.scrollTop=tree.scrollTop},{passive:true});
  tree.addEventListener('click',event=>{
    const toggle=event.target.closest('[data-branch]');
    if(!toggle) return;
    const id=toggle.dataset.branch, open=!state.expanded.has(id);
    if(open) state.expanded.add(id);
    else state.expanded.delete(id);
    toggle.setAttribute('aria-expanded',String(open));
    document.getElementById(toggle.getAttribute('aria-controls')).hidden=!open;
  });
}
function statePill(state){return '<span class="state-pill state-'+state+'">'+badge(state)+'</span>'}
const cardMeta=(icon,label,title='')=>'<span class="card-meta-item" title="'+esc(title)+'">'+uiIcon(icon)+'<span>'+esc(label)+'</span></span>';
function relativeMeasurement(ms){
  if(!Number.isFinite(ms))return 'Нет измерения';
  const minutes=Math.max(0,Math.floor((Date.now()-ms)/60000));
  return minutes<1?'Менее минуты назад':minutes<60?minutes+' мин назад':minutes<1440?Math.floor(minutes/60)+' ч назад':Math.floor(minutes/1440)+' дн назад';
}
function assetMeasurement(f,a){
  const state=assetState(f,a);
  // The existing synthetic series is the only source for this demo. Missing/error
  // aggregate states do not present an aggregate measurement as current.
  if(['missing','error'].includes(state))return null;
  const p=a.points.filter(p=>pointState(f,p)===state&&Number.isFinite(p.measured)&&p.measured<=Date.now()&&latestValues(f,p)).sort((x,y)=>y.measured-x.measured)[0];
  if(!p)return null;
  const value=latestValues(f,p)?.V?.[0];
  if(!Number.isFinite(value))return null;
  const end=p.measured,start=end-86400000;
  const values=Array.from({length:49},(_,i)=>sample(p,'V',start+(end-start)*i/48)[0]);
  if(!values.every(Number.isFinite))return {p,value};
  const min=Math.min(...values),max=Math.max(...values),span=max-min||1;
  const points=values.map((v,i)=>(i*120/48).toFixed(1)+','+(32-(v-min)/span*26).toFixed(1)).join(' ');
  const delta=values[0]>0?(value/values[0]-1)*100:null;
  return {p,value,points,delta};
}
function assetCard(f,a){
  const state=assetState(f,a),m=assetMeasurement(f,a),route=assetRoute(f,a);
  const location=foldersPath(f,a.parent).map(x=>x.name).join(' / ');
  const subtitle=[a.type,location].filter(Boolean).join(' · ')||'—';
  const graph=m?.points?'<svg viewBox="0 0 120 38" class="sparkline" role="img" aria-label="Синтетическая история виброскорости за 24 часа до последнего измерения"><polyline points="'+m.points+'" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>':'<div class="sparkline-placeholder" aria-label="История недоступна"></div>';
  const trend=Number.isFinite(m?.delta)?'<small class="card-trend">'+(m.delta>0?'+':'')+Math.round(m.delta)+'% за 24 ч</small>':'';
  const latest=a.points.filter(p=>Number.isFinite(p.measured)).sort((x,y)=>y.measured-x.measured)[0];
  return '<article class="panel equipment-card asset-card state-'+state+'"><div class="card-header"><span class="machine-badge">'+machineIcon(a.type||a.name)+'</span><div class="card-identity">'+link(a.name,route,'card-title')+'<small>'+esc(subtitle)+'</small></div>'+statePill(state)+'</div><div class="measurement-block"><div><small>Виброскорость, мм/с</small><strong class="measurement-value">'+(m?m.value.toFixed(1):'—')+'</strong><small class="measurement-note">'+(m?'Последнее известное · '+esc(m.p.name):'Достоверное значение недоступно')+'</small></div><div class="card-series">'+trend+graph+'</div></div><div class="card-meta">'+cardMeta('rpm','— об/мин','Измеренные обороты отсутствуют')+cardMeta('temp','— °C','Измеренная температура отсутствует')+cardMeta('point',a.points.length+' точек')+cardMeta('clock',relativeMeasurement(latest?.measured),latest?fmt(latest.measured):'')+'</div><div class="card-bottom"><small>Инв. № '+esc(a.serial||'—')+'</small>'+(f.role>=1?context([link('Редактировать',assetRoute(f,a,'settings','passport')),link('Переместить',assetRoute(f,a,'settings','move')),link('Удалить',assetRoute(f,a,'settings','delete'))]):'')+'</div></article>';
}
function folderStateSummary(f,assets) {
  const countsByState=new Map();
  assets.forEach(asset=>{
    const state=assetState(f,asset);
    countsByState.set(state,(countsByState.get(state)||0)+1);
  });
  return Object.keys(statuses).filter(k=>countsByState.has(k)).map(k=>[k,countsByState.get(k)]);
}
function folderStatusPills(summary) {
  return summary.map(([k,n])=>'<span class="state-pill state-'+k+'">'+badge(k)+' <b>'+n+'</b></span>').join('');
}
function folderCard(f,folder,x){
  const children=visibleAssets(f).filter(a=>foldersPath(f,a.parent).some(p=>p.id===x.id));
  const subfolders=scopedFolders(f).filter(y=>foldersPath(f,y.parent).some(p=>p.id===x.id));
  const summary=folderStateSummary(f,children);
  return '<article class="panel equipment-card folder-card"><div class="card-header"><span class="machine-badge folder-badge">'+uiIcon('folder','machine-icon')+'</span><div class="card-identity">'+link(x.name,routeFor(f,'equipment','folder',x.id),'card-title')+'<small>Папка оборудования</small></div></div><div class="folder-summary measurement-block"><div><small>Вложенные объекты</small><strong class="measurement-value">'+(children.length+subfolders.length)+'</strong><small>'+children.length+' агрег. · '+subfolders.length+' пап.</small></div><div class="folder-states">'+(summary.length?folderStatusPills(summary):'<small>Нет агрегатов</small>')+'</div></div><div class="card-bottom"><small>Открыть папку</small>'+(f.role>=1&&!f.scope?context([run('Редактировать',()=>editFolder(f,folder,x)),run('Переместить',()=>moveFolder(f,x)),run('Удалить',()=>deleteFolder(f,x))]):'')+'</div></article>';
}
function equipmentResults(f,folder) {
  const q=equipmentSearch.trim().toLocaleLowerCase(),filtering=q||equipmentFilter!=='all';
  const assets=visibleAssets(f).filter(a=>{
    if(!filtering)return a.parent===folder;
    const state=assetState(f,a);
    return (pathLabel(f,a)+' '+a.type+' '+a.serial).toLocaleLowerCase().includes(q)&&(equipmentFilter==='all'||equipmentFilter===state||equipmentFilter==='problems'&&state!=='ok');
  });
  const folders=filtering?[]:scopedFolders(f).filter(x=>x.parent===folder);
  return folders.length||assets.length?'<div class="equipment-grid">'+folders.map(x=>folderCard(f,folder,x)).join('')+assets.map(a=>assetCard(f,a)).join('')+'</div>':empty('Агрегаты по выбранным условиям отсутствуют.');
}
// The experimental right panel is kept for a later layout review.
function equipmentContext(f,folder,a,p){
  const selectedFolder=f.folders.find(x=>x.id===folder);
  const assets=a?[a]:visibleAssets(f).filter(x=>!folder||foldersPath(f,x.parent).some(y=>y.id===folder));
  const ids=new Set(assets.map(x=>x.id));
  const issues=assets.filter(x=>assetState(f,x)!=='ok').slice(0,4);
  const events=newest(scopedEvents(f).filter(e=>ids.has(e.aid)&&(!p||e.pid===p.id))).slice(0,3);
  const title=p?.name||a?.name||selectedFolder?.name||f.name;
  return '<aside class="equipment-context stack" aria-label="Контекстная панель"><div class="row spread"><h2>Сведения</h2><small>Экспериментально</small></div><section class="panel stack"><strong>'+esc(title)+'</strong>'+(p?badge(pointState(f,p)):a?badge(assetState(f,a)):'<small>'+assets.length+' агрегатов в области</small>')+(p?link('К агрегату',assetRoute(f,a)):a?link('К агрегату',assetRoute(f,a)):'')+'</section><section class="panel stack"><h2>Требуют внимания</h2>'+(issues.length?issues.map(x=>'<div class="context-item">'+link(x.name,assetRoute(f,x))+badge(assetState(f,x))+'</div>').join(''):'<small>Нет проблем в выбранной области</small>')+'</section><section class="panel stack"><h2>Последние события</h2>'+(events.length?events.map(e=>'<div class="context-item">'+link(statuses[e.state][1],routeFor(f,'events',e.id))+'<small>'+fmt(e.time)+'</small></div>').join(''):'<small>Нет событий</small>')+link('Журнал событий',routeFor(f,'events'))+'</section></aside>';
}
function equipmentHeading(f,selection) {
  const {asset,point,folder,valid}=selection;
  const gear=(label,route)=>'<a class="button object-gear" href="#'+esc(route)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+uiIcon('settings')+'</a>';
  let state='', settings='';
  if(valid&&asset) {
    state=statePill(point?pointState(f,point):assetState(f,asset));
    if(f.role>=1) settings=point?gear('Настройки точки',assetRoute(f,asset,'settings','points',point.id)):gear('Настройки агрегата',assetRoute(f,asset,'settings','passport'));
  }
  if(valid&&folder) {
    const summary=folderStateSummary(f,visibleAssets(f).filter(a=>foldersPath(f,a.parent).some(x=>x.id===folder.id)));
    state=summary.length?folderStatusPills(summary):'<small>Нет агрегатов</small>';
    if(f.role>=1&&!f.scope) settings=context([
      run('Редактировать',()=>editFolder(f,folder.parent,folder)),
      run('Переместить',()=>moveFolder(f,folder)),
      run('Удалить',()=>deleteFolder(f,folder))
    ],'Настройки папки','settings','object-gear');
  }
  const title=valid&&(point?.name||asset?.name||folder?.name)||'Оборудование';
  return '<div class="equipment-heading">'+(valid?equipmentCrumbs(f,selection):'')+'<div class="row"><h1>'+esc(title)+'</h1>'+state+settings+'</div></div>';
}
function equipment(f,tail,selection) {
  const [kind,id,,,tab]=tail;
  const {asset:a,point:p,folderId:folder,view,valid}=selection;
  if(equipmentFirm!==f.id){equipmentFirm=f.id;equipmentSearch='';equipmentFilter='all'}
  if(kind==='filter'&&lastEquipmentFilterRoute!==activeRoute){equipmentSearch='';equipmentFilter=id||'all'}
  if(kind!=='filter'&&lastEquipmentFilterRoute.includes('/filter/')){equipmentSearch='';equipmentFilter='all'}
  lastEquipmentFilterRoute=activeRoute;
  if(!valid) return empty('Объект недоступен.')+link('К оборудованию',routeFor(f,'equipment'));
  const tools=a?'':'<div class="toolbar equipment-toolbar"><label class="search-field">'+uiIcon('search')+'<input id="equipment-search" type="search" placeholder="Поиск оборудования" aria-label="Поиск агрегата" value="'+esc(equipmentSearch)+'"></label>'+select('Состояние','equipment-filter',[['all','Все'],['problems','Активные проблемы'],...Object.entries(statuses).map(([k,[,n]])=>[k,n])],equipmentFilter)+(f.role>=1&&!f.scope?context([run('Создать папку',()=>editFolder(f,folder)),run('Создать агрегат',()=>editAsset(f,folder))],'＋ Добавить'):'')+'</div>';
  const body=a?(view==='settings'?empty('Настройки недоступны для выбранной демо-роли.'):p?pointPage(f,a,p,tab):assetOverview(f,a)):'<div id="equipment-results" class="stack">'+equipmentResults(f,folder)+'</div>';
  return '<div class="stack equipment-page">'+tools+'<div class="stack equipment-body">'+body+'</div></div>';
}
function editFolder(f,parent,folder) {
  dialog(folder?'Редактировать папку':'Создать папку',field('Название','name',folder?.name,'required maxlength="80"'),v=>save(()=>firmChange(f,next=>{
    const name=v.name.trim();
    if(!name) throw new Error('Укажите название папки.');
    if(folder) next.folders.find(x=>x.id===folder.id).name=name;
    else next.folders.push({id:uid(),parent,name});
  })));
}
function moveFolder(f,folder) {
  dialog('Переместить папку',select('Куда','parent',folderOptions(f,folder.id),folder.parent)+'<p class="notice">Перемещение ветви может изменить доступ в демонстрационной области.</p>',v=>save(()=>firmChange(f,next=>{next.folders.find(x=>x.id===folder.id).parent=v.parent})));
}
function deleteFolder(f,folder) {
  if(f.assets.some(a=>a.parent===folder.id)||f.folders.some(x=>x.parent===folder.id)) return report('Удалить можно только пустую папку.');
  confirmAction('Удалить папку?',folder.name+' будет удалена.',()=>{
    firmChange(f,next=>{next.folders=next.folders.filter(x=>x.id!==folder.id);if(next.scope===folder.id)next.scope=''});
    if(activeRoute===routeFor(f,'equipment','folder',folder.id)) {
      const destination=folder.parent?routeFor(f,'equipment','folder',folder.parent):routeFor(f,'equipment');
      history.replaceState(null,'','#'+destination);
    }
    notice='Сохранено в этом браузере';
    render();
  });
}
function passport(a={}) {
  return field('Название','name',a.name,'required maxlength="80"')+field('Тип','type',a.type,'maxlength="80"')+field('Инвентарный номер','serial',a.serial,'maxlength="80"');
}
function editAsset(f,parent) {
  dialog('Добавить агрегат',passport(),v=>{
    if(!v.name.trim()) throw new Error('Укажите название.');
    const a={id:uid(),name:v.name.trim(),type:v.type.trim(),serial:v.serial.trim(),parent,points:[],rules:{enabled:true,notify:false,confirmations:5,background:.4,hysteresis:.1,repeat:24},config:{interval:15,targets:[]}};
    firmChange(f,next=>next.assets.push(a));
    notice='Агрегат создан';
    go(assetRoute(f,a));
  });
}
function assetOverview(f,a) {
  return '<section class="panel stack"><h2>Паспорт</h2><p>Тип · '+esc(a.type||'—')+'</p><p>Инвентарный номер · '+esc(a.serial||'—')+'</p><p>Расположение · '+esc(pathLabel(f,a))+'</p></section><section class="panel stack"><div class="row spread"><h2>Точки измерения</h2>'+(f.role>=1?link('Добавить точку',assetRoute(f,a,'settings','points','add')):'')+'</div>'+(a.points.length?table(['Точка','Виброскорость, мм/с','Состояние',''],a.points.map(p=>cells(link(p.name,assetRoute(f,a,'point',p.id)),latestValues(f,p)?.V[0]??'—',badge(pointState(f,p)),f.role>=1?context([link('Настройки точки',assetRoute(f,a,'settings','points',p.id)),link('Пороги',assetRoute(f,a,'settings','thresholds',p.id))]):'')).join(''),'compact'):empty('У агрегата пока нет точек.'))+'</section><section class="panel stack"><h2>События агрегата</h2>'+eventPreview(f,a.id)+'</section>';
}
const settingTabs=[['passport','Паспорт'],['points','Точки измерения'],['thresholds','Пороги и уведомления'],['measurement','Настройки измерений'],['move','Перемещение'],['delete','Удаление']];
let draftPoints=[];
function assetSettings(f,a,tab='passport',focus) {
  if(!settingTabs.some(([k])=>k===tab)) tab='passport';
  const destinations=settingTabs.filter(([k])=>k!=='measurement'||f.role>=2).filter(([k])=>k!=='move'||!f.scope);
  if(!destinations.some(([k])=>k===tab)) return empty('Действие недоступно для выбранной демо-роли или области.');
  let body='';
  if(tab==='passport') body=passport(a);
  if(tab==='points') {
    body='<div id="point-editor"></div>';
  }
  if(tab==='thresholds') body='<p class="notice">Условные параметры оценки и уведомлений. Изменения сохраняются как настройки интерфейса.</p>'+table(['Точка','Предупреждение, мм/с','Авария, мм/с'],draftPoints.map(p=>'<tr data-point="'+p.id+'">'+cells(esc(p.name),field('Предупреждение','warn-'+p.id,p.warn,'type="number" min="0" step="any" required'),field('Авария','alarm-'+p.id,p.alarm,'type="number" min="0" step="any" required')).slice(4)).join(''),'compact thresholds')+'<h2>Общие правила оценки</h2>'+check('Оценивать состояние','enabled',a.rules.enabled)+check('Уведомлять при изменении состояния','notify',a.rules.notify)+'<div class="form-grid">'+field('Измерений для подтверждения','confirmations',a.rules.confirmations,'type="number" min="1" required')+field('Фоновый порог, мм/с','background',a.rules.background,'type="number" min="0" step="any" required')+field('Гистерезис, мм/с','hysteresis',a.rules.hysteresis,'type="number" min="0" step="any" required')+field('Повтор, ч','repeat',a.rules.repeat,'type="number" min="1" required')+'</div>';
  if(tab==='measurement') {
    const eligible=f.devices.filter(d=>d.type==='sensor'&&d.model==='WS XYZ'&&draftPoints.some(p=>p.sid===d.id));
    body='<p class="notice">Демо: сохраняется желаемая конфигурация. Передача команд и подтверждение датчиками недоступны.</p>'+field('Желаемый интервал, мин','interval',a.config.interval,'type="number" min="1" max="1440" required')+(eligible.length?eligible.map(d=>check(d.name,'target-'+d.id,a.config.targets.includes(d.id))).join(''):empty('Совместимые назначенные датчики отсутствуют.'))+'<p class="muted">Подтверждённая конфигурация · —</p>';
  }
  if(tab==='move') body=select('Куда','parent',folderOptions(f),a.parent)+'<p class="notice">Точки и история остаются у агрегата. Доступ по ветви в демо может измениться.</p>';
  if(tab==='delete') body='<p>Удаление уничтожит карточку, точки и их условную историю. Назначенные датчики освободятся. События останутся в журнале.</p>'+run('Удалить агрегат',()=>confirmAction('Удалить агрегат?',a.name+' и его точки будут удалены.',()=>{
    firmChange(f,next=>{next.assets=next.assets.filter(x=>x.id!==a.id);next.assignments=next.assignments.filter(x=>x.aid!==a.id);if(next.scope===a.id)next.scope=''});
    notice='Агрегат удалён';
    finishConfig(routeFor(f,'equipment'));
  }),'destructive');
  return body;
}
const newPoint=()=>({id:uid(),name:'',state:'missing',warn:4,alarm:7,history:false,sid:''});
function availableSensor(f,d,p) {
  if(d.type!=='sensor') return false;
  if(d.id===p.sid) return true;
  const current=assignedTo(f,d.id);
  const editedAsset=f.assets.find(a=>a.points.some(x=>x.id===current?.pid));
  const currentAsset=activeRoute.split('/')[4];
  return (!editedAsset||editedAsset.id===currentAsset)&&!draftPoints.some(x=>x.sid===d.id);
}
function drawPointEditor(f,focus) {
  const node=document.querySelector('#point-editor');
  if(!node) return;
  node.innerHTML=(draftPoints.length?table(['№','Название точки','Датчик',''],draftPoints.map((p,i)=>'<tr data-point="'+p.id+'">'+cells(i+1,field('Название','point-name',p.name,'required maxlength="80"'),f.role>=2?select('Датчик','point-sensor',[['','Не назначен'],...f.devices.filter(d=>availableSensor(f,d,p)).map(d=>[d.id,d.name])],p.sid):esc(f.devices.find(d=>d.id===p.sid)?.name||'Не назначен'),'<button type="button" data-remove="'+p.id+'" class="destructive" aria-label="Удалить точку '+esc(p.name)+'">×</button>').slice(4)).join(''),'compact point-table'):'<p class="muted">Добавьте первую точку.</p>')+'<button type="button" id="add-point">Добавить точку</button>';
  node.querySelectorAll('[name=point-name]').forEach(input=>input.oninput=()=>{draftPoints.find(p=>p.id===input.closest('tr').dataset.point).name=input.value;dirty=true});
  node.querySelectorAll('[name=point-sensor]').forEach(input=>input.onchange=()=>{draftPoints.find(p=>p.id===input.closest('tr').dataset.point).sid=input.value;dirty=true;drawPointEditor(f)});
  node.querySelectorAll('[data-remove]').forEach(button=>button.onclick=()=>confirmAction('Удалить точку?','При сохранении её история будет удалена, а датчик освободится.',()=>{
    draftPoints=draftPoints.filter(p=>p.id!==button.dataset.remove);
    dirty=true;drawPointEditor(f);
  }));
  node.querySelector('#add-point').onclick=()=>{const p=newPoint();draftPoints.push(p);dirty=true;drawPointEditor(f,p.id)};
  if(focus) node.querySelector('[data-point="'+CSS.escape(focus)+'"] input')?.focus();
}
function bindEquipment(f,tail) {
  const [kind,id,view,detail,focus]=tail;
  const a=kind==='asset'?visibleAssets(f).find(x=>x.id===id):null;
  const folder=kind==='folder'?id:'';
  const search=document.querySelector('#equipment-search');
  function refreshResults(){document.querySelector('#equipment-results').innerHTML=equipmentResults(f,folder)}
  if(search){
    search.oninput=()=>{equipmentSearch=search.value;refreshResults()};
    document.querySelector('[name=equipment-filter]').onchange=e=>{equipmentFilter=e.target.value;refreshResults()};
  }
  if(a&&view==='point'&&focus==='charts') {
    const p=a.points.find(x=>x.id===detail);
    if(p) stopCharts=bindCharts(f,p);
  }
}
function updateAsset(f,a,tab,v) {
  const current=f.assets.find(x=>x.id===a.id);
  if(tab==='passport'){
    if(!v.name.trim()) throw new Error('Укажите название.');
    Object.assign(current,{name:v.name.trim(),type:v.type.trim(),serial:v.serial.trim()});
  }
  if(tab==='move') current.parent=v.parent;
  if(tab==='points'){
    if(draftPoints.some(p=>!p.name.trim())) throw new Error('Укажите название каждой точки.');
    const ids=new Set(draftPoints.map(p=>p.id));
    const removed=current.points.filter(p=>!ids.has(p.id));
    const removedIds=new Set(removed.map(p=>p.id));
    f.assignments=f.assignments.filter(x=>!removedIds.has(x.pid));
    const next=draftPoints.map(({sid,...p})=>({...p,name:p.name.trim()}));
    draftPoints.forEach(p=>{if((assignment(f,p.id)?.sid||'')!==p.sid)detach(f,p.id)});
    draftPoints.forEach(p=>attach(f,current,p,p.sid));
    current.points=next;
    current.config.targets=current.config.targets.filter(sid=>assignedTo(f,sid)?.aid===a.id);
  }
  if(tab==='thresholds'){
    current.points.forEach(p=>{
      const warn=Number(v['warn-'+p.id]), alarm=Number(v['alarm-'+p.id]);
      if(!Number.isFinite(warn)||!Number.isFinite(alarm)||warn<0||alarm<0||warn>=alarm) throw new Error('Аварийный порог должен быть выше предупреждения: '+p.name);
      Object.assign(p,{warn,alarm});
    });
    if(!Number.isInteger(Number(v.confirmations))||Number(v.confirmations)<1||!Number.isFinite(Number(v.background))||Number(v.background)<0||!Number.isFinite(Number(v.hysteresis))||Number(v.hysteresis)<0||!Number.isInteger(Number(v.repeat))||Number(v.repeat)<1)throw new Error('Проверьте общие правила оценки.');
    current.rules={enabled:!!v.enabled,notify:!!v.notify,confirmations:Number(v.confirmations),background:Number(v.background),hysteresis:Number(v.hysteresis),repeat:Number(v.repeat)};
  }
  if(tab==='measurement'&&(!Number.isInteger(Number(v.interval))||Number(v.interval)<1||Number(v.interval)>1440)) throw new Error('Интервал должен быть от 1 до 1440 минут.');
  if(tab==='measurement') current.config={interval:Number(v.interval),targets:f.devices.filter(d=>d.model==='WS XYZ'&&assignedTo(f,d.id)?.aid===a.id&&v['target-'+d.id]).map(d=>d.id)};
}
