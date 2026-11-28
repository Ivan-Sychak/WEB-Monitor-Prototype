'use strict';
function source(f,e) {
  const a=visibleAssets(f).find(x=>x.id===e.aid);
  const p=a?.points.find(x=>x.id===e.pid);
  return a?{label:pathLabel(f,a)+(p?' / '+p.name:''),route:p?assetRoute(f,a,'point',p.id):assetRoute(f,a)}:{label:'Источник недоступен или удалён'};
}
function newest(events) { return [...events].sort((a,b)=>b.time-a.time); }
function eventPreview(f,aid) {
  const rows=newest(scopedEvents(f).filter(e=>!aid||e.aid===aid)).slice(0,5);
  return rows.length?table(['Время','Событие','Источник','Состояние'],rows.map(e=>cells(fmt(e.time),link(statuses[e.state][1],routeFor(f,'events',e.id)),esc(source(f,e).label),e.active?'Активно':'Завершено')).join(''),'compact'):empty('Событий пока нет.');
}
let eventFilter={q:'',state:'all',period:'all',read:false,active:false};
function eventsPage(f) {
  return '<div class="stack"><div class="toolbar"><input id="event-query" type="search" aria-label="Поиск событий" placeholder="Поиск событий" value="'+esc(eventFilter.q)+'">'+select('Тип','event-state',[['all','Все'],...Object.entries(statuses).filter(([k])=>k!=='ok').map(([k,[,n]])=>[k,n])],eventFilter.state)+select('Период','event-period',[['all','Всё время'],['24','24 часа'],['168','7 дней']],eventFilter.period)+check('Непросмотренные','event-read',eventFilter.read)+check('Активные','event-active',eventFilter.active)+'</div><div>'+run('Отметить все просмотренными',()=>save(()=>firmChange(f,next=>scopedEvents(next).forEach(e=>{e.read=true}))))+'</div><div id="event-results" class="stack"></div></div>';
}
function bindEvents(f) {
  const container=document.querySelector('#event-results');
  if(!container) return;
  const selected=activeRoute.split('/')[3];
  function draw() {
    const q=eventFilter.q.trim().toLocaleLowerCase();
    const events=newest(scopedEvents(f)).filter(e=>{
      const text=(source(f,e).label+' '+statuses[e.state][1]).toLocaleLowerCase();
      return text.includes(q)&&(eventFilter.state==='all'||e.state===eventFilter.state)&&(eventFilter.period==='all'||e.time>=Date.now()-Number(eventFilter.period)*3600000)&&(!eventFilter.read||!e.read)&&(!eventFilter.active||e.active);
    });
    container.innerHTML=events.length?events.map(e=>{
      const src=source(f,e);
      return '<details class="panel registry-item" data-event="'+e.id+'" '+(e.id===selected?'open':'')+'><summary><span>'+badge(e.state)+'<small class="sub">'+esc(src.label)+'</small></span><span>'+fmt(e.time)+'</span><span>'+ (e.active?'Активно':'Завершено')+'</span><span data-read>'+(e.read?'Просмотрено':'Новое')+'</span></summary><div class="detail-body stack"><p>'+(e.active?'Проблема отмечена как активная в исходном демонаборе.':'Проблема завершена. Запись сохранена в истории.')+'</p>'+(src.route?link('К источнику',src.route):'')+'</div></details>';
    }).join(''):empty('Событий по выбранным условиям нет.');
    container.querySelectorAll('[data-event]').forEach(el=>{
      const mark=()=>{
        if(!el.open) return;
        const event=scopedEvents(data.firms.find(x=>x.id===f.id)).find(x=>x.id===el.dataset.event);
        if(event?.read!==false) return;
        try {
          firmChange(f,next=>{next.events.find(x=>x.id===event.id).read=true});
          el.querySelector('[data-read]').textContent='Просмотрено';
          const nav=document.querySelector('.nav [href="#'+routeFor(f,'events')+'"] .counter');
          const count=counts(data.firms.find(x=>x.id===f.id)).unread;
          if(nav){if(count)nav.textContent=count;else nav.remove()}
        } catch(err){report(err.message)}
      };
      el.ontoggle=mark;
      if(el.open) mark();
    });
  }
  const query=document.querySelector('#event-query');
  query.oninput=()=>{eventFilter.q=query.value;draw()};
  [['event-state','state'],['event-period','period'],['event-read','read'],['event-active','active']].forEach(([name,key])=>{
    const el=document.querySelector('[name='+name+']');
    el.onchange=()=>{eventFilter[key]=el.type==='checkbox'?el.checked:el.value;draw()};
  });
  draw();
}
function visibleDevices(f) {
  if(!f.scope) return f.devices;
  const ids=new Set(visibleAssets(f).map(a=>a.id));
  return f.devices.filter(d=>d.type==='sensor'&&ids.has(assignedTo(f,d.id)?.aid));
}
function deviceSummary(f) {
  const devices=visibleDevices(f);
  return 'Датчики '+devices.filter(d=>d.type==='sensor').length+' · Шлюзы '+devices.filter(d=>d.type==='gateway').length+' · Без связи '+devices.filter(d=>d.link==='offline').length;
}
let deviceFilters={q:'',link:'all',assignment:'all'};
function devicesPage(f,tail) {
  const gateway=tail[0]==='gateways';
  const type=gateway?'gateway':'sensor';
  return '<div class="stack"><div class="row spread"><div class="row">'+link('Датчики',routeFor(f,'devices'),'button '+(!gateway?'active':''))+link('Шлюзы',routeFor(f,'devices','gateways'),'button '+(gateway?'active':''))+'</div>'+(f.role>=2&&!f.scope?run(gateway?'Зарегистрировать шлюз':'Зарегистрировать датчик',()=>editDevice(f,type),'primary'):'')+'</div><p class="muted">'+deviceSummary(f)+'</p><div class="toolbar"><input id="device-query" type="search" aria-label="Поиск устройства" placeholder="Модель, ID, агрегат" value="'+esc(deviceFilters.q)+'">'+select('Связь','device-link',[['all','Любая'],['online','На связи'],['offline','Нет связи']],deviceFilters.link)+(!gateway?select('Назначение','device-assignment',[['all','Любое'],['linked','Назначен'],['free','Свободен']],deviceFilters.assignment):'')+'</div><div id="device-results" class="stack"></div></div>';
}
function bindDevices(f,tail) {
  const type=tail[0]==='gateways'?'gateway':'sensor';
  const node=document.querySelector('#device-results');
  const openIds=new Set();
  function draw(){
    const q=deviceFilters.q.trim().toLocaleLowerCase();
    const rows=visibleDevices(f).filter(d=>{
      const link=assignedTo(f,d.id);
      const a=f.assets.find(x=>x.id===link?.aid);
      return d.type===type&&[d.name,d.model,d.place,a?.name].join(' ').toLocaleLowerCase().includes(q)&&(deviceFilters.link==='all'||d.link===deviceFilters.link)&&(type==='gateway'||deviceFilters.assignment==='all'||(deviceFilters.assignment==='linked')===!!link);
    });
    node.innerHTML=rows.length?rows.map(d=>deviceCard(f,d,openIds.has(d.id))).join(''):empty('Устройств по выбранным условиям нет.');
    node.querySelectorAll('[data-device]').forEach(el=>el.ontoggle=()=>{if(el.open)openIds.add(el.dataset.device);else openIds.delete(el.dataset.device)});
  }
  const input=document.querySelector('#device-query');
  input.oninput=()=>{deviceFilters.q=input.value;draw()};
  [['link','device-link'],['assignment','device-assignment']].forEach(([k,name])=>{
    const el=document.querySelector('[name='+name+']');
    if(el)el.onchange=()=>{deviceFilters[k]=el.value;draw()};
  });
  draw();
}
function deviceCard(f,d,open) {
  const current=assignedTo(f,d.id);
  const a=f.assets.find(x=>x.id===current?.aid);
  const p=a?.points.find(x=>x.id===current?.pid);
  const history=f.assignments.filter(x=>x.sid===d.id&&(!f.scope||visibleAssets(f).some(a=>a.id===x.aid))).sort((a,b)=>b.from-a.from);
  const summary=d.type==='sensor'?(a?.name||'Свободен'):(d.place||'—');
  return '<details class="panel registry-item" data-device="'+d.id+'" '+(open?'open':'')+'><summary><strong>'+esc(d.name)+'<small class="sub">'+esc(d.model)+'</small></strong><span>'+esc(summary)+'</span><span class="'+(d.link==='online'?'ok':'dim')+'">'+(d.link==='online'?'● На связи':'○ Нет связи')+'</span><span>'+fmt(d.seen)+'</span></summary><div class="detail-body stack"><p>Идентификатор · '+esc(d.name)+'</p>'+(a&&p?link(pathLabel(f,a)+' / '+p.name,assetRoute(f,a,'point',p.id)):'')+'<p>Последняя активность · '+fmt(d.seen)+'</p><p>Питание и связь · '+(d.type==='sensor'&&d.seen?'87 % · −78 dBm (демо)':'—')+'</p><p>Подтверждённый интервал · '+(d.type==='sensor'&&d.seen?'15 мин (исходный демонабор)':'—')+'</p>'+(d.type==='sensor'?'<h2>История назначений</h2>'+(history.length?table(['Точка','С','До'],history.map(x=>cells(esc(source(f,x).label),fmt(x.from),x.to?fmt(x.to):'По настоящее время')).join(''),'compact'):empty('Назначений пока нет.')):'')+(f.role>=2&&!f.scope?'<div class="row">'+run('Редактировать',()=>editDevice(f,d.type,d))+run('Диагностика',()=>dialog('Демо-диагностика','<p>Для проверки связи требуется подключение к реальному устройству. В демонаборе: '+(d.link==='online'?'на связи':'нет связи')+'.</p>',()=>{},'Закрыть'))+run('Удалить',()=>deleteDevice(f,d),'destructive')+'</div>':'')+'</div></details>';
}
function editDevice(f,type,d) {
  const models=type==='sensor'?[['WS XYZ','WS XYZ'],['WS Basic','WS Basic']]:[['GW Demo','GW Demo']];
  dialog(d?'Редактировать устройство':'Регистрация устройства',field('Демо ID','name',d?.name,'required maxlength="80"')+select('Модель','model',models,d?.model)+(type==='gateway'?field('Место установки','place',d?.place,'maxlength="80"'):'')+select('Условная связь','link',[['online','На связи'],['offline','Нет связи']],d?.link),v=>save(()=>firmChange(f,next=>{
    const name=v.name.trim();
    if(!name) throw new Error('Введите демо ID.');
    if(next.devices.some(x=>x.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&x.id!==d?.id)) throw new Error('Демо ID уже существует.');
    const values={name,model:v.model,link:v.link,place:v.place||''};
    if(d) Object.assign(next.devices.find(x=>x.id===d.id),values);
    else next.devices.push({id:uid(),type,seen:null,...values});
  })));
}
function deleteDevice(f,d) {
  if(assignedTo(f,d.id)) return report('Сначала отвяжите датчик от точки.');
  confirmAction('Удалить устройство?',d.name+' будет удалено из реестра.',()=>save(()=>firmChange(f,next=>{next.devices=next.devices.filter(x=>x.id!==d.id)})));
}
function settingsPage(f) {
  const scopes=[['','Всё предприятие'],...folderOptions(f).slice(1),...f.assets.map(a=>[a.id,'Агрегат · '+pathLabel(f,a)])];
  const roleOptions=roles.map((name,i)=>[i,name]);
  return '<div class="stack"><section class="panel stack"><h2>Демонстрация прав</h2><p class="notice">Переключение меняет видимость и действия в браузере. Сохранённые данные доступны локально.</p>'+run('Сменить роль или область',()=>dialog('Роль и область демо',select('Роль','role',roleOptions,f.role)+select('Область','scope',scopes,f.scope),v=>save(()=>firmChange(f,next=>{next.role=Number(v.role);next.scope=v.scope}))))+'<p>'+roles[f.role]+' · '+esc(scopes.find(([id])=>id===f.scope)?.[1]||'—')+'</p></section>'+(f.role===3&&!f.scope?'<section class="panel stack"><h2>Предприятие</h2><p>'+esc(f.name)+' · '+esc(f.city||'—')+'</p><p>Демо-координаты · '+f.lat+'°, '+f.lon+'°</p><p>Каналы · '+esc(f.channels)+'</p>'+run('Изменить настройки',()=>dialog('Настройки предприятия',field('Название','name',f.name,'required maxlength="80"')+field('Площадка','city',f.city,'maxlength="80"')+field('Демо-широта','lat',f.lat,'type="number" step="any" min="-90" max="90" required')+field('Демо-долгота','lon',f.lon,'type="number" step="any" min="-180" max="180" required')+select('Демо-канал','channels',[['Журнал','Журнал'],['Журнал + макет почты','Журнал + макет почты']],f.channels),v=>save(()=>firmChange(f,next=>{if(!v.name.trim())throw new Error('Укажите название.');Object.assign(next,{name:v.name.trim(),city:v.city.trim(),lat:Number(v.lat),lon:Number(v.lon),channels:v.channels})}))))+'</section><section class="panel stack"><div class="row spread"><h2>Демо-пользователи</h2>'+run('Добавить демонстрационного пользователя',()=>editUser(f,scopes,roleOptions))+'</div>'+(f.users.length?table(['Имя','Роль','Область',''],f.users.map(u=>cells(esc(u.name),roles[u.role],esc(scopes.find(([id])=>id===u.scope)?.[1]||'Объект удалён'),context([run('Редактировать',()=>editUser(f,scopes,roleOptions,u)),run('Удалить',()=>confirmAction('Удалить демо-пользователя?',u.name+' будет удалён из локального списка.',()=>save(()=>firmChange(f,next=>{next.users=next.users.filter(x=>x.id!==u.id)}))))]))).join(''),'compact'):empty('Список пока пуст.'))+'<p class="notice">Добавление сохраняет локальную запись. Приглашения и уведомления не отправляются.</p></section>':'')+'</div>';
}
function editUser(f,scopes,roleOptions,u) {
  dialog(u?'Редактировать демо-пользователя':'Добавить демо-пользователя',field('Демо-имя','name',u?.name,'required maxlength="80"')+select('Роль','role',roleOptions,u?.role??0)+select('Область','scope',scopes,u?.scope??''),v=>save(()=>firmChange(f,next=>{
    if(!v.name.trim()) throw new Error('Укажите демо-имя.');
    const values={name:v.name.trim(),role:Number(v.role),scope:v.scope};
    if(u) Object.assign(next.users.find(x=>x.id===u.id),values);
    else next.users.push({id:uid(),...values});
  })));
}
