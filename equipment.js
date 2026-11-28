'use strict';
const equipmentModes = ['folders','tree'];
let equipmentSearch='', equipmentFilter='all', equipmentFirm='', lastEquipmentFilterRoute='';
const openTree = new Set();
function scopedFolders(f) {
  if(!f.scope) return f.folders;
  const ids=new Set([f.scope,...foldersPath(f,f.scope).map(x=>x.id)]);
  visibleAssets(f).forEach(a=>foldersPath(f,a.parent).forEach(x=>ids.add(x.id)));
  return f.folders.filter(x=>ids.has(x.id)||foldersPath(f,x.parent).some(p=>p.id===f.scope));
}
function crumbs(f,folder,a,p) {
  return '<nav class="row crumbs" aria-label="Путь">'+link('Оборудование',routeFor(f,'equipment'))+foldersPath(f,folder).map(x=>' › '+link(x.name,routeFor(f,'equipment','folder',x.id))).join('')+(a?' › '+link(a.name,assetRoute(f,a)):'')+(p?' › '+esc(p.name):'')+'</nav>';
}
function folderOptions(f,excluded='') {
  return [['','Корень предприятия'],...f.folders.filter(x=>x.id!==excluded&&!foldersPath(f,x.parent).some(p=>p.id===excluded)).sort((a,b)=>foldersPath(f,a.id).map(x=>x.name).join(' / ').localeCompare(foldersPath(f,b.id).map(x=>x.name).join(' / '))).map(x=>[x.id,foldersPath(f,x.id).map(y=>y.name).join(' / ')])];
}
function tree(f,folder,a,p) {
  const assets=visibleAssets(f), folders=scopedFolders(f);
  function branch(parent) {
    return folders.filter(x=>x.parent===parent).map(x=>{
      const open=openTree.has(x.id)||foldersPath(f,folder).some(y=>y.id===x.id);
      return '<details data-tree="'+x.id+'" '+(open?'open':'')+'><summary>'+link(x.name,routeFor(f,'equipment','folder',x.id),folder===x.id?'selected':'')+'</summary>'+branch(x.id)+'</details>';
    }).join('')+assets.filter(x=>x.parent===parent).map(x=>'<details data-tree="'+x.id+'" '+(x.id===a?.id||openTree.has(x.id)?'open':'')+'><summary>'+link(x.name,assetRoute(f,x),x.id===a?.id?'selected':'')+'</summary>'+x.points.map(y=>link(y.name,assetRoute(f,x,'point',y.id),y.id===p?.id?'selected':'')).join('')+'</details>').join('');
  }
  return '<aside class="panel tree" aria-label="Дерево оборудования">'+link('Оборудование',routeFor(f,'equipment'))+branch('')+'</aside>';
}
function assetRows(f,assets) {
  return assets.map(a=>cells(link(a.name,assetRoute(f,a))+'<small class="sub">'+esc(pathLabel(f,a))+'</small>',esc(a.type||'—'),a.points.length,badge(assetState(f,a)),esc(a.points.find(p=>pointState(f,p)===assetState(f,a))?.name||'—'),f.role>=1?context([link('Редактировать',assetRoute(f,a,'settings','passport')),link('Переместить',assetRoute(f,a,'settings','move')),link('Удалить',assetRoute(f,a,'settings','delete'))]):'')).join('');
}
function equipmentResults(f,folder) {
  const q=equipmentSearch.trim().toLocaleLowerCase();
  const filtering=q||equipmentFilter!=='all';
  const assets=visibleAssets(f).filter(a=>{
    if(!filtering) return a.parent===folder;
    const state=assetState(f,a);
    return (pathLabel(f,a)+' '+a.type+' '+a.serial).toLocaleLowerCase().includes(q)&&(equipmentFilter==='all'||equipmentFilter===state||equipmentFilter==='problems'&&state!=='ok');
  });
  const folders=filtering?[]:scopedFolders(f).filter(x=>x.parent===folder);
  return (folders.length?'<div class="folder-list">'+folders.map(x=>{
    const children=visibleAssets(f).filter(a=>foldersPath(f,a.parent).some(p=>p.id===x.id));
    const summary=Object.keys(statuses).map(k=>[k,children.filter(a=>assetState(f,a)===k).length]).filter(([,n])=>n).map(([k,n])=>badge(k)+' '+n).join(' · ');
    return '<div class="panel row spread"><div>'+link('▱ '+x.name,routeFor(f,'equipment','folder',x.id))+'<small class="sub">'+children.length+' агрег. '+summary+'</small></div>'+(f.role>=1&&!f.scope?context([run('Редактировать',()=>editFolder(f,folder,x)),run('Переместить',()=>moveFolder(f,x)),run('Удалить',()=>deleteFolder(f,x))]):'')+'</div>';
  }).join('')+'</div>':'')+(assets.length?table(['Агрегат','Тип','Точки','Состояние','Источник',''],assetRows(f,assets),'compact'):'')+(!folders.length&&!assets.length?empty('Агрегаты по выбранным условиям отсутствуют.'):'');
}
function equipment(f,tail) {
  const [kind,id,view,detail,tab]=tail;
  if(equipmentFirm!==f.id){equipmentFirm=f.id;equipmentSearch='';equipmentFilter='all';openTree.clear()}
  if(kind==='filter'&&lastEquipmentFilterRoute!==activeRoute){equipmentSearch='';equipmentFilter=id||'all'}
  if(kind!=='filter'&&lastEquipmentFilterRoute.includes('/filter/')){equipmentSearch='';equipmentFilter='all'}
  lastEquipmentFilterRoute=activeRoute;
  const a=kind==='asset'?visibleAssets(f).find(x=>x.id===id):null;
  const p=view==='point'?a?.points.find(x=>x.id===detail):null;
  const folder=a?.parent??(kind==='folder'?id:'');
  if(kind==='asset'&&!a||view==='point'&&!p||kind==='folder'&&!scopedFolders(f).some(x=>x.id===id)) return empty('Объект недоступен.')+link('К оборудованию',routeFor(f,'equipment'));
  const mode=pref('wm-equipment-mode',matchMedia('(max-width:700px)').matches?'folders':'tree');
  const tools='<div class="row" aria-label="Режим оборудования">'+equipmentModes.map(m=>run(m==='tree'?'Дерево':'Папки',()=>{if(dirty) return report('Сохраните изменения перед переключением режима.');put('wm-equipment-mode',m);render()},m===mode?'active':'')).join('')+'</div>';
  const body=a?(view==='settings'?(f.role>=1?assetSettings(f,a,detail,tab):empty('Настройки недоступны для выбранной демо-роли.')):p?pointPage(f,a,p,tab):assetOverview(f,a)):'<div class="toolbar"><input id="equipment-search" type="search" placeholder="Поиск агрегата" aria-label="Поиск агрегата" value="'+esc(equipmentSearch)+'">'+select('Состояние','equipment-filter',[['all','Все'],['problems','Активные проблемы'],...Object.entries(statuses).map(([k,[,n]])=>[k,n])],equipmentFilter)+(f.role>=1&&!f.scope?context([run('Создать папку',()=>editFolder(f,folder)),run('Создать агрегат',()=>editAsset(f,folder))],'＋ Добавить'):'')+'</div><div id="equipment-results" class="stack">'+equipmentResults(f,folder)+'</div>';
  return '<div class="stack"><div class="row spread">'+crumbs(f,folder,a,p)+tools+'</div><div class="equipment-layout '+(mode==='tree'?'with-tree':'')+'">'+(mode==='tree'?tree(f,folder,a,p):'')+'<div class="stack equipment-body">'+body+'</div></div></div>';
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
  confirmAction('Удалить папку?',folder.name+' будет удалена.',()=>save(()=>firmChange(f,next=>{next.folders=next.folders.filter(x=>x.id!==folder.id);if(next.scope===folder.id)next.scope=''})));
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
  return '<div class="row spread"><div class="row"><h2>'+esc(a.name)+'</h2>'+badge(assetState(f,a))+'</div>'+(f.role>=1?link('Настройки агрегата',assetRoute(f,a,'settings','passport'),'button primary'):'')+'</div><section class="panel stack"><h2>Паспорт</h2><p>Тип · '+esc(a.type||'—')+'</p><p>Инвентарный номер · '+esc(a.serial||'—')+'</p><p>Расположение · '+esc(pathLabel(f,a))+'</p></section><section class="panel stack"><div class="row spread"><h2>Точки измерения</h2>'+(f.role>=1?link('Добавить точку',assetRoute(f,a,'settings','points','add')):'')+'</div>'+(a.points.length?table(['Точка','Виброскорость, мм/с','Состояние',''],a.points.map(p=>cells(link(p.name,assetRoute(f,a,'point',p.id)),latestValues(f,p)?.V[0]??'—',badge(pointState(f,p)),f.role>=1?context([link('Настройки точки',assetRoute(f,a,'settings','points',p.id)),link('Пороги',assetRoute(f,a,'settings','thresholds',p.id))]):'')).join(''),'compact'):empty('У агрегата пока нет точек.'))+'</section><section class="panel stack"><h2>События агрегата</h2>'+eventPreview(f,a.id)+'</section>';
}
const settingTabs=[['passport','Паспорт'],['points','Точки измерения'],['thresholds','Пороги и уведомления'],['measurement','Настройки измерений'],['move','Перемещение'],['delete','Удаление']];
let draftPoints=[];
function assetSettings(f,a,tab='passport',focus) {
  if(!settingTabs.some(([k])=>k===tab)) tab='passport';
  const destinations=settingTabs.filter(([k])=>k!=='measurement'||f.role>=2).filter(([k])=>k!=='move'||!f.scope);
  if(!destinations.some(([k])=>k===tab)) return empty('Действие недоступно для выбранной демо-роли или области.');
  const nav='<nav class="setting-nav">'+destinations.map(([k,n])=>link(n,assetRoute(f,a,'settings',k),k===tab?'selected':'')).join('')+'</nav><div class="setting-select">'+select('Раздел настроек','settings-tab',destinations,tab)+'</div>';
  let body='';
  if(tab==='passport') body=passport(a);
  if(tab==='points') {
    draftPoints=structuredClone(a.points).map(p=>({...p,sid:assignment(f,p.id)?.sid||''}));
    if(focus==='add') draftPoints.push(newPoint());
    body='<div id="point-editor"></div>';
  }
  if(tab==='thresholds') body='<p class="notice">Условные параметры оценки и уведомлений. Изменения сохраняются как настройки интерфейса.</p>'+table(['Точка','Предупреждение, мм/с','Авария, мм/с'],a.points.map(p=>'<tr data-point="'+p.id+'">'+cells(esc(p.name),field('Предупреждение','warn-'+p.id,p.warn,'type="number" min="0" step="any" required'),field('Авария','alarm-'+p.id,p.alarm,'type="number" min="0" step="any" required')).slice(4)).join(''),'compact thresholds')+'<h2>Общие правила оценки</h2>'+check('Оценивать состояние','enabled',a.rules.enabled)+check('Уведомлять при изменении состояния','notify',a.rules.notify)+'<div class="form-grid">'+field('Измерений для подтверждения','confirmations',a.rules.confirmations,'type="number" min="1" required')+field('Фоновый порог, мм/с','background',a.rules.background,'type="number" min="0" step="any" required')+field('Гистерезис, мм/с','hysteresis',a.rules.hysteresis,'type="number" min="0" step="any" required')+field('Повтор, ч','repeat',a.rules.repeat,'type="number" min="1" required')+'</div>';
  if(tab==='measurement') {
    const eligible=f.devices.filter(d=>d.type==='sensor'&&d.model==='WS XYZ'&&assignedTo(f,d.id)?.aid===a.id);
    body='<p class="notice">Демо: сохраняется желаемая конфигурация. Передача команд и подтверждение датчиками недоступны.</p>'+field('Желаемый интервал, мин','interval',a.config.interval,'type="number" min="1" max="1440" required')+(eligible.length?eligible.map(d=>check(d.name,'target-'+d.id,a.config.targets.includes(d.id))).join(''):empty('Совместимые назначенные датчики отсутствуют.'))+'<p class="muted">Подтверждённая конфигурация · —</p>';
  }
  if(tab==='move') body=select('Куда','parent',folderOptions(f),a.parent)+'<p class="notice">Точки и история остаются у агрегата. Доступ по ветви в демо может измениться.</p>';
  if(tab==='delete') body='<p>Удаление уничтожит карточку, точки и их условную историю. Назначенные датчики освободятся. События останутся в журнале.</p>'+run('Удалить агрегат',()=>confirmAction('Удалить агрегат?',a.name+' и его точки будут удалены.',()=>{
    firmChange(f,next=>{next.assets=next.assets.filter(x=>x.id!==a.id);next.assignments=next.assignments.filter(x=>x.aid!==a.id);if(next.scope===a.id)next.scope=''});
    notice='Агрегат удалён';
    go(routeFor(f,'equipment'));
  }),'destructive');
  return '<div class="row spread"><h2>Настройки · '+esc(a.name)+'</h2>'+link('× Закрыть',assetRoute(f,a),'button')+'</div><div class="settings-layout">'+nav+'<form class="panel stack" id="asset-settings" data-tab="'+tab+'"><h2>'+settingTabs.find(([k])=>k===tab)[1]+'</h2>'+body+(tab==='delete'?'':'<div><button class="primary">Сохранить</button></div>')+'</form></div>';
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
  node.querySelectorAll('[name=point-name]').forEach(input=>input.oninput=()=>{draftPoints.find(p=>p.id===input.closest('tr').dataset.point).name=input.value});
  node.querySelectorAll('[name=point-sensor]').forEach(input=>input.onchange=()=>{draftPoints.find(p=>p.id===input.closest('tr').dataset.point).sid=input.value;drawPointEditor(f)});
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
  document.querySelectorAll('[data-tree]').forEach(el=>el.ontoggle=()=>{if(el.open)openTree.add(el.dataset.tree);else openTree.delete(el.dataset.tree)});
  const search=document.querySelector('#equipment-search');
  function refreshResults(){document.querySelector('#equipment-results').innerHTML=equipmentResults(f,folder)}
  if(search){
    search.oninput=()=>{equipmentSearch=search.value;refreshResults()};
    document.querySelector('[name=equipment-filter]').onchange=e=>{equipmentFilter=e.target.value;refreshResults()};
  }
  const tabs=document.querySelector('[name=settings-tab]');
  if(tabs) tabs.onchange=()=>{const key=tabs.value;tabs.value=document.querySelector('#asset-settings').dataset.tab;go(assetRoute(f,a,'settings',key))};
  const form=document.querySelector('#asset-settings');
  if(form&&a){
    const tab=form.dataset.tab;
    if(tab==='points'){drawPointEditor(f,focus==='add'?draftPoints.at(-1)?.id:focus);if(focus==='add')dirty=true}
    if(tab==='thresholds'&&focus) form.querySelector('[data-point="'+CSS.escape(focus)+'"] input')?.focus();
    form.oninput=()=>{dirty=true};
    form.onsubmit=e=>{
      e.preventDefault();
      try {
        const v=formValues(form);
        if(tab==='points'&&focus==='add') history.replaceState(null,'','#'+assetRoute(f,a,'settings','points'));
        try { save(()=>firmChange(f,next=>updateAsset(next,a,tab,v))); }
        catch(err) {
          if(tab==='points'&&focus==='add') history.replaceState(null,'','#'+activeRoute);
          throw err;
        }
      } catch(err){report(err.message)}
    };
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
      if(warn>=alarm) throw new Error('Аварийный порог должен быть выше предупреждения: '+p.name);
      Object.assign(p,{warn,alarm});
    });
    current.rules={enabled:!!v.enabled,notify:!!v.notify,confirmations:Number(v.confirmations),background:Number(v.background),hysteresis:Number(v.hysteresis),repeat:Number(v.repeat)};
  }
  if(tab==='measurement') current.config={interval:Number(v.interval),targets:f.devices.filter(d=>d.model==='WS XYZ'&&assignedTo(f,d.id)?.aid===a.id&&v['target-'+d.id]).map(d=>d.id)};
}
