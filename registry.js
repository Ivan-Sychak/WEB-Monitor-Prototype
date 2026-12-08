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
function prepareEvents(tail) {
  eventFilter={q:'',state:'all',period:'all',read:tail[0]==='filter'&&tail[1]==='unread',active:tail[0]==='filter'&&tail[1]==='active'};
}
function eventsToolbar() {
  return searchBox('event-query','Поиск событий','Поиск событий',eventFilter.q)+toolbarSelect('Тип события','event-state',[['all','Все типы'],...Object.entries(statuses).filter(([k])=>k!=='ok').map(([k,[,n]])=>[k,n])],eventFilter.state)+toolbarSelect('Период','event-period',[['all','Всё время'],['24','24 часа'],['168','7 дней']],eventFilter.period);
}
function eventsPage(f) {
  const {unread,active}=eventCounts(f);
  const total={read:unread,active};
  const chips=[['read','Непросмотренные'],['active','Активные']].map(([key,label])=>'<button type="button" class="filter-chip" aria-pressed="'+eventFilter[key]+'" data-event-filter="'+key+'">'+label+' <span>'+total[key]+'</span></button>').join('');
  return '<div class="stack"><div class="row spread"><div class="row event-chips">'+chips+'</div>'+run('Отметить все просмотренными',()=>save(()=>recordEventViews(f,scopedEvents(f).map(e=>e.id))))+'</div><div id="event-results" class="stack"></div></div>';
}
function bindEvents(f) {
  const container=document.querySelector('#event-results');
  if(!container) return;
  const selected=activeRoute.split('/')[3];
  const currentFirm=()=>accessibleFirms().find(x=>x.id===f.id);
  function draw() {
    const q=eventFilter.q.trim().toLocaleLowerCase();
    const firm=currentFirm();
    if(!firm)return;
    const events=newest(scopedEvents(firm)).filter(e=>{
      const text=(source(f,e).label+' '+statuses[e.state][1]).toLocaleLowerCase();
      return text.includes(q)&&(eventFilter.state==='all'||e.state===eventFilter.state)&&(eventFilter.period==='all'||e.time>=Date.now()-Number(eventFilter.period)*3600000)&&(!eventFilter.read||!hasViewedEvent(firm,e))&&(!eventFilter.active||e.active);
    });
    container.innerHTML=events.length?events.map(e=>{
      const src=source(f,e);
      return '<details class="panel registry-item" data-event="'+e.id+'" '+(e.id===selected?'open':'')+'><summary><span>'+badge(e.state)+'<small class="sub">'+esc(src.label)+'</small></span><span>'+fmt(e.time)+'</span><span>'+ (e.active?'Активно':'Завершено')+'</span><span data-read>'+(hasViewedEvent(firm,e)?'Просмотрено':'Новое')+'</span></summary><div class="detail-body stack"><p>'+(e.active?'Проблема отмечена как активная в исходном демонаборе.':'Проблема завершена. Запись сохранена в истории.')+'</p>'+(src.route?link('К источнику',src.route):'')+'</div></details>';
    }).join(''):empty('Событий по выбранным условиям нет.');
    container.querySelectorAll('[data-event]').forEach(el=>{
      const mark=()=>{
        if(!el.isConnected)return;
        if(!el.open) {if(eventFilter.read)draw();return}
        const firm=currentFirm();
        const event=firm&&scopedEvents(firm).find(x=>x.id===el.dataset.event);
        if(!event||hasViewedEvent(firm,event)) return;
        try {
          recordEventViews(f,[event.id]);
          el.querySelector('[data-read]').textContent='Просмотрено';
          const nav=document.querySelector('.nav [href="#'+routeFor(f,'events')+'"] .counter');
          const count=eventCounts(currentFirm()).unread;
          if(nav){nav.textContent=count;nav.hidden=!count}
          document.querySelector('[data-event-filter=read] span').textContent=count;
        } catch(err){report(err.message)}
      };
      el.ontoggle=mark;
      if(el.open) mark();
    });
  }
  const query=document.querySelector('#event-query');
  query.oninput=()=>{eventFilter.q=query.value;draw()};
  [['event-state','state'],['event-period','period']].forEach(([name,key])=>{
    const el=document.querySelector('[name='+name+']');
    el.onchange=()=>{eventFilter[key]=el.value;draw()};
  });
  document.querySelectorAll('[data-event-filter]').forEach(button=>{
    button.onclick=()=>{
      const key=button.dataset.eventFilter;
      eventFilter[key]=!eventFilter[key];
      button.setAttribute('aria-pressed',String(eventFilter[key]));
      draw();
    };
  });
  draw();
}
function visibleDevices(f) {
  if(!f.scope) return f.devices;
  const ids=new Set(visibleAssets(f).map(a=>a.id));
  return f.devices.filter(d=>d.type==='sensor'&&ids.has(assignedTo(f,d.id)?.aid));
}
function deviceAvailable(d) {
  return d.link==='online'&&Number.isFinite(d.seen);
}
function deviceAvailability(f) {
  const devices=visibleDevices(f);
  return Object.fromEntries(['sensor','gateway'].map(type=>{
    const group=devices.filter(d=>d.type===type);
    const current=group.filter(deviceAvailable).length;
    return [type,{total:group.length,current,unavailable:group.length-current}];
  }));
}
function deviceSummary(f) {
  const devices=visibleDevices(f);
  return 'Датчики '+devices.filter(d=>d.type==='sensor').length+' · Шлюзы '+devices.filter(d=>d.type==='gateway').length+' · Без связи '+devices.filter(d=>!deviceAvailable(d)).length;
}
let deviceFilters={q:'',link:'all',assignment:'all'};
function prepareDevices(tail) {
  deviceFilters={q:'',link:tail[1]==='unavailable'?'unavailable':'all',assignment:'all'};
}
function registryRoute(f,type,unavailable=false) {
  return unavailable?routeFor(f,'devices',type==='gateway'?'gateways':'sensors','unavailable'):type==='gateway'?routeFor(f,'devices','gateways'):routeFor(f,'devices');
}
function devicesToolbar(f,tail) {
  const gateway=tail[0]==='gateways';
  const label=gateway?'Зарегистрировать шлюз':'Зарегистрировать датчик';
  const register=f.role>=2&&!f.scope?run(label,()=>editDevice(f,gateway?'gateway':'sensor'), 'device-register','plus'):'';
  return searchBox('device-query','Поиск устройства','Модель, ID, агрегат',deviceFilters.q)+toolbarSelect('Связь','device-link',[['all','Связь'],['online','На связи'],['offline','Нет связи'],['unavailable','Без связи или данных']],deviceFilters.link)+(!gateway?toolbarSelect('Назначение','device-assignment',[['all','Назначение'],['linked','Назначен'],['free','Свободен']],deviceFilters.assignment):'')+register;
}
function devicesPage(f,tail) {
  const gateway=tail[0]==='gateways', limited=tail[1]==='unavailable';
  return '<div class="stack"><div class="row spread"><div class="row">'+link('Датчики',registryRoute(f,'sensor',limited),'button '+(!gateway?'active':''))+link('Шлюзы',registryRoute(f,'gateway',limited),'button '+(gateway?'active':''))+'</div><p class="muted">'+deviceSummary(f)+'</p></div><div id="device-results" class="stack"></div></div>';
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
      return d.type===type&&[d.name,d.model,d.place,a?.name].join(' ').toLocaleLowerCase().includes(q)&&(deviceFilters.link==='all'||(deviceFilters.link==='unavailable'?!deviceAvailable(d):d.link===deviceFilters.link))&&(type==='gateway'||deviceFilters.assignment==='all'||(deviceFilters.assignment==='linked')===!!link);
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
function settingsPage(f) { return empty('Настройки недоступны.'); }
