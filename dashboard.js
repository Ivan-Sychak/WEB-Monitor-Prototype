'use strict';
const dashboardStates=['ok','warn','alarm','missing','error'];
const dashboardPercent=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
function dispatchRing(f,stats,attention) {
  let start=0;
  const segments=dashboardStates.filter(state=>stats[state]).map(state=>{
    const end=start+stats[state]/stats.total*100;
    const segment='var(--dispatch-'+state+') '+start+'% '+end+'%';
    start=end;
    return segment;
  });
  const pie=segments.length?' style="--dispatch-ring:conic-gradient('+segments.join(',')+')"':'';
  const arc=attention?'<svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="106" pathLength="100" fill="none" stroke="currentColor" stroke-width="5" stroke-dasharray="'+(attention/stats.total*100)+' 100" transform="rotate('+(stats.ok/stats.total*360-90)+' 110 110)"/></svg>':'';
  return '<div class="dispatch-ring"'+pie+'>'+arc+'<a class="dispatch-ring-center" href="#'+routeFor(f,'equipment','filter','all')+'" aria-label="Всё оборудование: '+stats.total+' агрегатов"><strong>'+stats.total+'</strong><small>агрегатов</small></a></div>';
}
function dispatchStates(f,stats) {
  return '<div class="dispatch-states"><h2>Оборудование</h2><div>'+dashboardStates.map(state=>{
    const percent=stats.total?stats[state]/stats.total*100:0;
    return '<a class="dispatch-state dispatch-state-'+state+'" href="#'+routeFor(f,'equipment','filter',state)+'"><span class="dispatch-dot"></span><span>'+statuses[state][1]+'</span><strong>'+stats[state]+'</strong><small>'+dashboardPercent.format(percent)+'%</small></a>';
  }).join('')+'</div></div>';
}
function dispatchDevices(f,devices) {
  const groups=[['gateway','Шлюзы'],['sensor','Датчики']];
  return '<div class="dispatch-system"><h2>Измерительная система</h2>'+groups.map(([type,label])=>{
    const {current,total}=devices[type];
    return '<a class="dispatch-device" href="#'+registryRoute(f,type)+'"><span>'+label+'</span><strong>'+current+' / '+total+'</strong><progress max="'+(total||1)+'" value="'+current+'" aria-label="'+label+' с актуальным состоянием"></progress></a>';
  }).join('')+'</div>';
}
function dashboard(f) {
  const stats=counts(f),device=deviceAvailability(f),event=eventCounts(f);
  const attention=stats.total-stats.ok;
  const disconnected=device.sensor.unavailable+device.gateway.unavailable;
  const indicator=(key,quiet,label,icon,count,route,caption='')=>'<a class="dispatch-indicator '+key+(quiet?' is-quiet':'')+'" href="#'+route+'"><span>'+uiIcon(icon)+label+'</span><strong>'+count+'</strong>'+(caption&&!quiet?'<small>'+caption+'</small>':'')+'</a>';
  const equipment=indicator('dispatch-attention',!attention,'Требуют внимания','warn',attention,routeFor(f,'equipment','filter','problems'));
  const connection=indicator('dispatch-disconnected',!disconnected,'Без связи','devices',disconnected,registryRoute(f,device.sensor.unavailable?'sensor':'gateway',true),'Датчики '+device.sensor.unavailable+' · Шлюзы '+device.gateway.unavailable);
  const events='<section class="dispatch-indicator dispatch-events'+(event.unread||event.active?'':' is-quiet')+'"><a class="dispatch-events-title" href="#'+routeFor(f,'events')+'">'+uiIcon('events')+'События</a><a class="dispatch-new" href="#'+routeFor(f,'events','filter','unread')+'"><small>Новые</small><strong>'+event.unread+'</strong></a><a class="dispatch-active" href="#'+routeFor(f,'events','filter','active')+'"><small>Активные</small><strong>'+event.active+'</strong></a></section>';
  return '<div class="dispatch"><section class="dispatch-board" aria-label="Диспетчерское табло">'+dispatchStates(f,stats)+dispatchRing(f,stats,attention)+dispatchDevices(f,device)+'</section><div class="dispatch-indicators">'+equipment+connection+events+'</div></div>';
}
