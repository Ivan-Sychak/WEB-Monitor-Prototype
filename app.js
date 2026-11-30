'use strict';
const app = document.querySelector('#app');
const sections = [['home','⌂','Главная'],['equipment','▤','Оборудование'],['events','♧','Журнал событий'],['devices','◉','Устройства'],['settings','⚙','Настройки']];
const cols = [['total','Агрегаты',''],['points','Точки',''],...Object.entries(statuses).map(([k,[,n,c]])=>[k,n,c]),['unread','Новые события','accent']];
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const badge = k => '<span class="'+statuses[k][2]+'">'+statuses[k][0]+' '+statuses[k][1]+'</span>';
const btn = (label,action,cls='') => '<button type="button" class="'+cls+'" data-action="'+esc(action)+'">'+esc(label)+'</button>';
const link = (label,route,cls='') => '<a class="'+cls+'" href="#'+esc(route)+'">'+esc(label)+'</a>';
const option = (v,n,s) => '<option value="'+esc(v)+'"'+(String(v)===String(s)?' selected':'')+'>'+esc(n)+'</option>';
const field = (label,name,value='',attrs='') => '<label class="label">'+esc(label)+'<input name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
const select = (label,name,options,value) => '<label class="label">'+esc(label)+'<select name="'+name+'">'+options.map(([v,n])=>option(v,n,value)).join('')+'</select></label>';
const check = (label,name,on) => '<label class="row"><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'> '+esc(label)+'</label>';
const empty = message => '<p class="panel muted">'+esc(message)+'</p>';
const table = (headers, rows, cls='') => '<div class="tablewrap '+cls+'"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
const cells = (...values) => '<tr>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
const fmt = ms => ms ? new Date(ms).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}) : '—';
const routeFor = (f,section='home',...tail) => ['workspace',f.id,section,...tail].join('/');
const assetRoute = (f,a,...tail) => routeFor(f,'equipment','asset',a.id,...tail);
const pathLabel = (f,a) => [...foldersPath(f,a.parent).map(p=>p.name),a.name].join(' / ');
const formValues = form => Object.fromEntries(new FormData(form));
const firmChange = (f,change) => commit(next=>change(next.firms.find(x=>x.id===f.id)));
const actions = new Map();
let activeRoute = '';
let dirty = false;
let notice = '';
let stopCharts = () => {};
function run(label,handler,cls='') {
  const id='callback-'+actions.size;
  actions.set(id,handler);
  return btn(label,id,cls);
}
function report(message) {
  notice=message;
  const output=document.querySelector('#feedback');
  if(output) output.textContent=message;
}
function go(route) {
  if (activeRoute===route) return render();
  location.hash=route;
}
function save(change,message='Сохранено в этом браузере') {
  change();
  dirty=false;
  notice=message;
  render();
}
function dialog(title,body,submit,label='Сохранить',danger=false) {
  document.querySelectorAll('details[open]').forEach(d=>{if(d.closest('.account,.context')) d.open=false});
  const modal=document.querySelector('#modal');
  modal.innerHTML='<form class="stack"><div class="row spread"><h2>'+esc(title)+'</h2><button type="button" data-close aria-label="Закрыть">×</button></div>'+body+'<p class="danger" role="alert"></p><div class="row"><button class="'+(danger?'destructive':'primary')+'">'+esc(label)+'</button><button type="button" data-close>Отмена</button></div></form>';
  modal.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>modal.close());
  modal.querySelector('form').onsubmit=e=> {
    e.preventDefault();
    try { submit(formValues(e.target)); document.querySelector('#modal')?.close(); }
    catch(err) { modal.querySelector('[role=alert]').textContent=err.message; }
  };
  if(!modal.open) modal.showModal();
}
function confirmAction(title,message,callback,label='Удалить') {
  dialog(title,'<p>'+esc(message)+'</p>',callback,label,true);
}
function theme(value) {
  document.documentElement.dataset.theme=value;
  try { put('wm-theme',value); } catch {}
}
theme(pref('wm-theme','dark'));
function logout() { put('wm-demo','0'); go('login'); }
function account() {
  return '<details class="account"><summary>Мой аккаунт</summary><div class="menu stack"><div class="row spread"><strong>Личный аккаунт</strong>'+btn('×','close-menu')+'</div>'+link('Профиль','account')+link('Безопасность','account/security')+link('Предприятия','enterprises')+run('Выйти',logout)+'</div></details>';
}
function context(items,label='⋮') {
  return '<details class="context"><summary aria-label="'+(label==='⋮'?'Действия':label)+'">'+label+'</summary><div class="menu stack">'+items.join('')+'</div></details>';
}
function login() {
  return '<div class="login"><div class="login-inner"><div class="brand">WEB Monitor</div><p class="muted">Мониторинг оборудования</p><form class="panel stack" id="login"><h2>Вход в аккаунт</h2><p class="notice">Демонстрация. Используйте встроенный демо-аккаунт. Не вводите реальные пароли.</p>'+field('Логин','demo','demo','readonly')+'<label class="label">Пароль<input type="password" value="demo" readonly autocomplete="off"></label>'+check('Запомнить меня','remember',false)+'<button class="primary">Войти в демо</button>'+run('G　Войти через Google (демо)',()=>report('Google OAuth в демонстрации отключён.'))+'</form></div></div>';
}
const companyCols = cols.filter(([key])=>!['missing','error'].includes(key));
let companySearch='', companySort='name', companyMapOpen=false, selectedMap='';
function companyList() {
  return '<div class="shell"><header class="top"><div class="brand">WEB Monitor</div>'+account()+'</header><div class="row spread"><h1>Предприятия</h1>'+run('Зарегистрировать предприятие',registerFirm,'primary')+'</div><div class="toolbar"><input id="company-search" type="search" placeholder="Поиск предприятия" aria-label="Поиск предприятия" value="'+esc(companySearch)+'"><select id="company-sort" aria-label="Сортировка">'+[['name','По названию'],['alarm','По авариям'],['unread','По новым событиям']].map(([k,n])=>option(k,n,companySort)).join('')+'</select>'+'<button type="button" id="company-map-toggle" class="'+(companyMapOpen?'active':'')+'" aria-controls="company-map" aria-expanded="'+companyMapOpen+'">Карта</button>'+'</div><div id="company-list" class="stack"></div></div>';
}
function registerFirm() {
  dialog('Регистрация предприятия',field('Название','name','','required maxlength="80"')+field('Площадка','city','','maxlength="80"')+'<p class="notice">Используйте вымышленные названия и координаты.</p>'+field('Демо-широта','lat','-29','type="number" step="any" min="-90" max="90" required')+field('Демо-долгота','lon','-134','type="number" step="any" min="-180" max="180" required'),v=>{
    if(!v.name.trim()) throw new Error('Укажите название.');
    const id=uid();
    save(()=>commit(next=>next.firms.push({id,name:v.name.trim(),city:v.city.trim(),lat:Number(v.lat),lon:Number(v.lon),folders:[],assets:[],devices:[],assignments:[],events:[],users:[],channels:'Журнал',role:3,scope:''})));
  });
}
function drawCompanies() {
  const rows=data.firms.map(f=>({...f,...counts(f)})).filter(f=>(f.name+' '+f.city).toLocaleLowerCase().includes(companySearch.trim().toLocaleLowerCase())).sort((a,b)=>companySort==='name'?a.name.localeCompare(b.name):b[companySort]-a[companySort]);
  const counter='<p class="muted">Показано предприятий: '+rows.length+' из '+data.firms.length+'</p>';
  const node=document.querySelector('#company-list');
  let map = '<div id="company-map" hidden></div>';
  if(companyMapOpen) {
    const selected=rows.find(f=>f.id===selectedMap);
    map='<div id="company-map" class="panel stack"><h2>Карта демонстрационных площадок</h2><p class="notice">Схематическая сетка широты и долготы. Координаты условные.</p><div class="demo-map">'+rows.map(f=>'<button class="map-pin '+(f===selected?'active':'')+'" data-pin="'+f.id+'" title="'+esc(f.name)+'" aria-label="'+esc(f.name)+'" style="left:'+(3+(f.lon+180)/360*94)+'%;top:'+(5+(90-f.lat)/180*90)+'%">●</button>').join('')+'</div><div class="row">'+rows.map(f=>'<button data-pin="'+f.id+'" class="'+(f===selected?'active':'')+'">'+esc(f.name)+'</button>').join('')+'</div>'+(selected?'<div class="row">'+link(selected.name,routeFor(selected))+'<span class="muted">'+selected.lat+'°, '+selected.lon+'°</span></div>':'')+'</div>';
  }
  const numbers=f=>companyCols.map(([k,,c])=>'<span class="'+(f[k]?c:'dim')+'">'+(f[k]||'—')+'</span>');
  const total=Object.fromEntries(companyCols.map(([k])=>[k,rows.reduce((n,f)=>n+f[k],0)]));
  node.innerHTML=map+counter+table(['Предприятие',...companyCols.map(c=>c[1])],'<tr class="total">'+cells('Всего',...numbers(total)).slice(4)+rows.map(f=>cells(link(f.name,routeFor(f),'enterprise')+'<small>'+esc(f.city)+'</small>',...numbers(f))).join('')+(!rows.length?'<tr><td colspan="'+(companyCols.length+1)+'">Нет предприятий по выбранным условиям</td></tr>':''),'company-table');
  node.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{selectedMap=b.dataset.pin;drawCompanies()});
}
function dashboard(f) {
  const stats=counts(f), assets=visibleAssets(f);
  const issues=assets.filter(a=>assetState(f,a)!=='ok').sort((a,b)=>priority.indexOf(assetState(f,a))-priority.indexOf(assetState(f,b)));
  return '<div class="stack"><div class="metrics">'+cols.filter(([k])=>!['points','unread'].includes(k)&&(k!=='alarm'||stats.alarm)).map(([k,n,c])=>'<a class="panel metric" href="#'+routeFor(f,'equipment','filter',k==='total'?'all':k)+'"><small>'+n+'</small><strong class="'+c+'">'+stats[k]+'</strong></a>').join('')+'</div><section class="panel stack"><div class="row spread"><h2>Требуют внимания</h2>'+link('Все проблемы',routeFor(f,'equipment','filter','problems'))+'</div>'+(issues.length?table(['Агрегат','Состояние','Другие проблемы'],issues.slice(0,8).map(a=>cells(link(pathLabel(f,a),assetRoute(f,a)),badge(assetState(f,a)),Math.max(0,a.points.filter(p=>pointState(f,p)!=='ok').length-1))).join(''),'compact'): '<p>'+(assets.length?'Всё в норме':'В выбранной области пока нет агрегатов.')+'</p>')+'</section><section class="panel stack"><h2>Устройства</h2>'+link(deviceSummary(f),routeFor(f,'devices'))+'</section><section class="panel stack"><div class="row spread"><h2>Последние события</h2>'+link('Открыть журнал',routeFor(f,'events'))+'</div>'+eventPreview(f)+'</section></div>';
}
function accountPage(security) {
  return '<div class="shell stack"><div class="row spread">'+link('‹ Предприятия','enterprises')+account()+'</div><h1>'+(security?'Безопасность':'Профиль')+'</h1><div class="panel stack">'+(security?'<p>Вход и доступ в прототипе работают в демонстрационном режиме. Пароли и способы восстановления здесь отсутствуют.</p>':'<form id="profile" class="stack">'+field('Демо-имя','profile',data.profile,'required maxlength="80"')+'<button class="primary">Сохранить профиль</button></form>'+select('Тема','theme',[['dark','Тёмная'],['light','Светлая']],document.documentElement.dataset.theme)+'<small>Язык интерфейса · Русский</small>')+'</div>'+run('Сбросить демоданные',()=>confirmAction('Сбросить демоданные?','Локальные изменения во всех предприятиях будут заменены исходным набором.',()=>save(()=>{put(DATA_KEY,JSON.stringify(initialState()));data=loadState()},'Демоданные сброшены'),'Сбросить'),'destructive')+'</div>';
}
function workspace(f,section,tail) {
  const collapsed=pref('wm-sidebar','wide')==='compact';
  const unread=counts(f).unread;
  return '<div class="workspace '+(collapsed?'collapsed':'')+'"><aside class="sidebar">'+link('‹ Предприятия','enterprises','back')+'<div class="company"><span class="logo" aria-hidden="true">◈</span><strong>'+esc(f.name)+'</strong></div><nav class="nav">'+sections.map(([k,icon,name])=>'<a href="#'+routeFor(f,k)+'" title="'+name+'" aria-label="'+name+'" '+(k===section?'aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+icon+'</span><span class="nav-label">'+name+'</span>'+(k==='events'&&unread?'<small class="counter">'+unread+'</small>':'')+'</a>').join('')+'</nav>'+run(collapsed?'›':'‹ Свернуть',()=>{put('wm-sidebar',collapsed?'wide':'compact');render()},'collapse')+'</aside><main><header class="top"><h1>'+sections.find(s=>s[0]===section)[2]+'</h1>'+account()+'</header>'+(section==='home'?dashboard(f):section==='equipment'?equipment(f,tail):section==='events'?eventsPage(f):section==='devices'?devicesPage(f,tail):settingsPage(f))+'</main></div>';
}
function render() {
  stopCharts();
  stopCharts=()=>{};
  actions.clear();
  activeRoute=location.hash.slice(1);
  const [page,id,part,...tail]=activeRoute.split('/');
  const f=data.firms.find(f=>f.id===id);
  const section=sections.some(s=>s[0]===part)?part:'home';
  const content=page==='workspace'?(f?workspace(f,section,tail):'<div class="shell stack">'+empty('Предприятие недоступно')+link('К списку предприятий','enterprises')+'</div>'):page==='enterprises'?companyList():page==='account'?accountPage(id==='security'):login();
  app.innerHTML=content+'<p id="feedback" role="status" aria-live="polite">'+esc(notice)+'</p><footer class="app-footer">WEB Monitor · v'+VERSION+' · Демонстрационные данные</footer><dialog id="modal"></dialog>';
  notice='';
  if(page==='enterprises'){
    drawCompanies();
    app.querySelector('#company-search').oninput=e=>{companySearch=e.target.value;drawCompanies()};
    app.querySelector('#company-map-toggle').onclick=e=>{
      companyMapOpen=!companyMapOpen;
      e.currentTarget.setAttribute('aria-expanded',String(companyMapOpen));
      e.currentTarget.classList.toggle('active',companyMapOpen);
      drawCompanies();
    };
    app.querySelector('#company-sort').onchange=e=>{companySort=e.target.value;drawCompanies()};
  }
  app.querySelector('#login')?.addEventListener('submit',e=>{e.preventDefault();put('wm-demo',formValues(e.target).remember?'1':'0');go(data.firms.length===1?routeFor(data.firms[0]):'enterprises')});
  app.querySelector('#profile')?.addEventListener('submit',e=>{e.preventDefault();try{save(()=>commit(next=>{const value=formValues(e.target).profile.trim();if(!value) throw new Error('Укажите имя.');next.profile=value}))}catch(err){report(err.message)}});
  app.querySelector('[name=theme]')?.addEventListener('change',e=>theme(e.target.value));
  if(f&&section==='equipment') bindEquipment(f,tail);
  if(f&&section==='events') bindEvents(f);
  if(f&&section==='devices') bindDevices(f,tail);
}
app.addEventListener('click',e=>{
  const button=e.target.closest('[data-action]');
  const opened=e.target.closest('details');
  app.querySelectorAll('.account[open],.context[open]').forEach(d=>{if(d!==opened||button?.dataset.action==='close-menu')d.open=false});
  if(!button) return;
  try { actions.get(button.dataset.action)?.(); } catch(err) { report(err.message); }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') app.querySelectorAll('.account[open],.context[open]').forEach(d=>d.open=false);
});
function routeChange() {
  if(location.hash.slice(1)===activeRoute) return;
  if(dirty){
    const next=location.hash;
    history.replaceState(null,'','#'+activeRoute);
    confirmAction('Покинуть настройки?','Несохранённые изменения будут потеряны.',()=>{dirty=false;location.hash=next},'Выйти без сохранения');
    return;
  }
  render();
}
window.addEventListener('hashchange',routeChange);
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
if(!location.hash&&pref('wm-demo','0')==='1') history.replaceState(null,'','#'+(data.firms.length===1?routeFor(data.firms[0]):'enterprises'));
render();
