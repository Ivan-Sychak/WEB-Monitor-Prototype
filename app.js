'use strict';
const app = document.querySelector('#app');
const sections = [['home','⌂','Главная'],['equipment','▤','Оборудование'],['events','♧','Журнал событий'],['devices','◉','Устройства'],['settings','⚙','Настройки']];
const cols = [['total','Агрегаты',''],['points','Точки',''],...Object.entries(statuses).map(([k,[,n,c]])=>[k,n,c]),['unread','Новые события','accent']];
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const badge = k => '<span class="status-label '+statuses[k][2]+'">'+uiIcon(k)+esc(statuses[k][1])+'</span>';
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
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
function theme(value=data.preferences.theme) {
  document.documentElement.dataset.theme=value==='system'?(systemTheme.matches?'dark':'light'):value==='light'?'light':'dark';
}
theme();
systemTheme.addEventListener('change',()=>{if(data.preferences.theme==='system')theme()});
function logout() { put('wm-demo','0'); go('login'); }
function account() {
  return '<details class="account"><summary title="Мой аккаунт" aria-label="Мой аккаунт">'+uiIcon('user')+'<span class="account-name">'+esc(data.accounts.find(a=>a.id==='demo-account')?.firstName||'Мой аккаунт')+'</span></summary><div class="menu stack"><div class="row spread"><strong>Личный аккаунт</strong>'+btn('×','close-menu')+'</div>'+link('Личные настройки','account')+link('Интерфейс · тема и режим','account/preferences')+link('Безопасность','account/security')+link('Предприятия','enterprises')+run('Выйти',logout)+'</div></details>';
}
function context(items,label='⋮',icon='',summaryClass='') {
  const displayIcon=label==='⋮'||label==='⚙';
  const content=icon?uiIcon(icon):displayIcon?uiIcon('more'):label==='＋ Добавить'?uiIcon('plus')+' Добавить':esc(label);
  return '<details class="context"><summary class="'+summaryClass+'" aria-label="'+esc(displayIcon?'Действия':label)+'" '+(icon?'title="'+esc(label)+'"':'')+'>'+content+'</summary><div class="menu stack">'+items.join('')+'</div></details>';
}
function login() {
  return '<div class="login"><div class="login-inner"><div class="brand">WEB Monitor</div><p class="muted">Мониторинг оборудования</p><form class="panel stack" id="login"><h2>Вход в аккаунт</h2><p class="notice">Демонстрация. Используйте встроенный демо-аккаунт. Не вводите реальные пароли.</p>'+field('Логин','demo','demo','readonly')+'<label class="label">Пароль<input type="password" value="demo" readonly autocomplete="off"></label>'+check('Запомнить меня','remember',false)+'<button class="primary">Войти в демо</button>'+run('G　Войти через Google (демо)',()=>report('Google OAuth в демонстрации отключён.'))+'</form></div></div>';
}
const companyCols = cols.filter(([key])=>!['missing','error'].includes(key));
let companySearch='', companySort='name', companyMapOpen=false, selectedMap='';
function companyList() {
  return '<div class="shell"><header class="top"><div class="brand">WEB Monitor</div>'+account()+'</header><div class="row spread"><h1>Предприятия</h1>'+run('Зарегистрировать предприятие',registerFirm,'primary')+'</div><div id="company-map" class="panel stack" hidden></div><div class="toolbar"><input id="company-search" type="search" placeholder="Поиск предприятия" aria-label="Поиск предприятия" value="'+esc(companySearch)+'"><select id="company-sort" aria-label="Сортировка">'+[['name','По названию'],['alarm','По авариям'],['unread','По новым событиям']].map(([k,n])=>option(k,n,companySort)).join('')+'</select>'+'<button type="button" id="company-map-toggle" class="'+(companyMapOpen?'active':'')+'" aria-controls="company-map" aria-expanded="'+companyMapOpen+'">Карта</button>'+'</div><div id="company-list" class="stack"></div></div>';
}
function registerFirm() {
  dialog('Регистрация предприятия',field('Сокращённое название','name','','required maxlength="80"')+'<p class="notice">Укажите вымышленное название. Остальные сведения можно заполнить в настройках.</p>',v=>{
    if(!v.name.trim()) throw new Error('Укажите сокращённое название.');
    const id=uid();
    save(()=>commit(next=>next.firms.push({id,name:v.name.trim(),fullName:'',city:'',logo:'',code:'',activity:'',email:'',address:'',lat:null,lon:null,folders:[],assets:[],devices:[],assignments:[],events:[],memberships:[{accountId:'demo-account',position:'',role:3,scope:'',pending:false}],channels:'Журнал',role:3,scope:''})));
    companySearch='';render();
  });
}
function drawCompanies() {
  const rows=data.firms.map(f=>({...f,...counts(f)})).filter(f=>(f.name+' '+f.city).toLocaleLowerCase().includes(companySearch.trim().toLocaleLowerCase())).sort((a,b)=>companySort==='name'?a.name.localeCompare(b.name):b[companySort]-a[companySort]);
  const counter='<p class="muted">Показано предприятий: '+rows.length+' из '+data.firms.length+'</p>';
  const node=document.querySelector('#company-list');
  const map=document.querySelector('#company-map');
  map.hidden=!companyMapOpen;
  map.innerHTML='';
  if(companyMapOpen) {
    const selected=rows.find(f=>f.id===selectedMap);
    map.innerHTML='<h2>Карта демонстрационных площадок</h2><p class="notice">Статичное изображение карты. Положение маркеров условное, без географической привязки.</p><div class="demo-map">'+rows.filter(hasCoordinates).map(f=>'<button class="map-pin '+(f===selected?'active':'')+'" data-pin="'+esc(f.id)+'" aria-pressed="'+(f===selected)+'" title="'+esc(f.name)+'" aria-label="'+esc(f.name)+'" style="left:'+(3+(f.lon+180)/360*94)+'%;top:'+(5+(90-f.lat)/180*90)+'%">●</button>').join('')+'</div>';
    map.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{selectedMap=selectedMap===b.dataset.pin?'':b.dataset.pin;drawCompanies()});
  }
  const numbers=f=>companyCols.map(([k,,c])=>'<span class="'+(f[k]?c:'dim')+'">'+(f[k]||'—')+'</span>');
  const total=Object.fromEntries(companyCols.map(([k])=>[k,rows.reduce((n,f)=>n+f[k],0)]));
  node.innerHTML=counter+table(['Предприятие',...companyCols.map(c=>c[1])],'<tr class="total">'+cells('Всего',...numbers(total)).slice(4)+rows.map(f=>cells(link(f.name,routeFor(f),'enterprise')+'<small>'+esc(f.address||f.city)+'</small>',...numbers(f)).replace('<tr>',companyMapOpen&&hasCoordinates(f)&&f.id===selectedMap?'<tr class="company-map-selected">':'<tr>')).join('')+(!rows.length?'<tr><td colspan="'+(companyCols.length+1)+'">Нет предприятий по выбранным условиям</td></tr>':''),'company-table');
}
function dashboard(f) {
  const stats=counts(f), assets=visibleAssets(f);
  const issues=assets.filter(a=>assetState(f,a)!=='ok').sort((a,b)=>priority.indexOf(assetState(f,a))-priority.indexOf(assetState(f,b)));
  return '<div class="stack"><div class="metrics">'+cols.filter(([k])=>!['points','unread'].includes(k)&&(k!=='alarm'||stats.alarm)).map(([k,n,c])=>'<a class="panel metric" href="#'+routeFor(f,'equipment','filter',k==='total'?'all':k)+'"><small>'+n+'</small><strong class="'+c+'">'+stats[k]+'</strong></a>').join('')+'</div><section class="panel stack"><div class="row spread"><h2>Требуют внимания</h2>'+link('Все проблемы',routeFor(f,'equipment','filter','problems'))+'</div>'+(issues.length?table(['Агрегат','Состояние','Другие проблемы'],issues.slice(0,8).map(a=>cells(link(pathLabel(f,a),assetRoute(f,a)),badge(assetState(f,a)),Math.max(0,a.points.filter(p=>pointState(f,p)!=='ok').length-1))).join(''),'compact'): '<p>'+(assets.length?'Всё в норме':'В выбранной области пока нет агрегатов.')+'</p>')+'</section><section class="panel stack"><h2>Устройства</h2>'+link(deviceSummary(f),routeFor(f,'devices'))+'</section><section class="panel stack"><div class="row spread"><h2>Последние события</h2>'+link('Открыть журнал',routeFor(f,'events'))+'</div>'+eventPreview(f)+'</section></div>';
}
const mobileWorkspace=matchMedia('(max-width:700px)');
function workspace(f,section,tail,previousRoute) {
  const mobile=mobileWorkspace.matches;
  const treeMode=!mobile&&equipmentMode()==='tree';
  const equipmentPage=section==='equipment';
  const selection=equipmentPage?rememberEquipmentRoute(f,tail,previousRoute):null;
  const enteredEquipment=equipmentPage&&previousRoute.split('/').slice(0,3).join('/')!==routeFor(f,'equipment')&&activeRoute!==previousRoute;
  const collapsed=pref('wm-sidebar','wide')==='compact'&&!(treeMode&&enteredEquipment);
  if(!collapsed&&pref('wm-sidebar','wide')==='compact') put('wm-sidebar','wide');
  const unread=counts(f).unread;
  const nav=sections.map(([k,,name])=>{
    const equipmentLink=k==='equipment';
    const route=equipmentLink?equipmentNavRoute(f,section,mobile):routeFor(f,k);
    const current=k!==section?'':equipmentLink&&(selection.folder||selection.asset)?' aria-current="location"':' aria-current="page"';
    const mainLink='<a href="#'+esc(route)+'" title="'+name+'" aria-label="'+name+'"'+current+(equipmentLink?' data-equipment-nav':'')+'><span class="nav-icon" aria-hidden="true">'+uiIcon(k)+'</span><span class="nav-label">'+name+'</span>'+(k==='events'&&unread?'<small class="counter">'+unread+'</small>':'')+'</a>';
    return mainLink+(equipmentLink&&equipmentPage&&treeMode&&!collapsed?equipmentTree(f,selection):'');
  }).join('');
  const width=Number(pref('wm-sidebar-width','248'))||248;
  const collapseLabel=collapsed?'Развернуть панель':'Свернуть панель';
  const collapse='<button type="button" class="collapse" aria-label="'+collapseLabel+'" title="'+collapseLabel+'" aria-expanded="'+!collapsed+'" aria-controls="workspace-navigation">'+uiIcon(collapsed?'chevron':'back')+(collapsed?'':' Свернуть')+'</button>';
  const header=equipmentPage?equipmentHeading(f,selection):'<h1>'+sections.find(s=>s[0]===section)[2]+'</h1>';
  const content=equipmentPage?equipment(f,tail,selection):section==='home'?dashboard(f):section==='events'?eventsPage(f):section==='devices'?devicesPage(f,tail):settingsPage(f);
  return '<div class="workspace '+(collapsed?'collapsed':'')+'" style="--sidebar-width:'+width+'px"><aside class="sidebar"><a class="company back" href="#enterprises" title="К списку предприятий" aria-label="К списку предприятий · '+esc(f.name)+'"><span class="back-arrow" aria-hidden="true">'+uiIcon('back')+'</span>'+firmLogo(f)+'<strong>'+esc(f.name)+'</strong></a><nav id="workspace-navigation" class="nav" aria-label="Разделы предприятия">'+nav+'</nav>'+collapse+'</aside><main><header class="top'+(equipmentPage?' equipment-header':'')+'">'+header+account()+'</header>'+content+'</main>'+(!collapsed?'<div class="sidebar-divider" role="separator" aria-orientation="vertical" aria-label="Ширина левой панели" aria-controls="workspace-navigation" tabindex="0"></div>':'')+'</div>';
}
function bindSidebar(f,section) {
  const toggle=app.querySelector('[data-equipment-nav]');
  if(!toggle) return;
  const collapse=app.querySelector('.collapse');
  collapse.onclick=()=>{
    put('wm-sidebar',collapse.getAttribute('aria-expanded')==='true'?'compact':'wide');
    render();
    app.querySelector('.collapse').focus();
  };
  toggle.addEventListener('click',event=>{
    if(mobileWorkspace.matches||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey) return;
    const target=toggle.getAttribute('href').slice(1);
    if(section!=='equipment'&&target!==routeFor(f,'equipment')) resumedEquipment=target;
    if(equipmentMode()==='tree'&&pref('wm-sidebar','wide')==='compact') {
      put('wm-sidebar','wide');
      if(target===activeRoute) {
        event.preventDefault();
        render();
        app.querySelector('[data-equipment-nav]').focus();
      }
    }
  });
  bindEquipmentTree(f);
  const divider=app.querySelector('.sidebar-divider');
  if(!divider||mobileWorkspace.matches) return;
  const workspace=divider.closest('.workspace'), sidebar=workspace.querySelector('.sidebar');
  const min=200, max=()=>Math.floor(Math.min(360,window.innerWidth*.36));
  const current=()=>Math.round(sidebar.getBoundingClientRect().width);
  function announce() {
    divider.setAttribute('aria-valuenow',current());
    divider.setAttribute('aria-valuemin',min);
    divider.setAttribute('aria-valuemax',max());
  }
  function resize(width) {
    workspace.style.setProperty('--sidebar-width',Math.min(max(),Math.max(min,Math.round(width)))+'px');
    announce();
  }
  let drag=null;
  divider.onpointerdown=event=>{
    if(event.button!==0) return;
    drag={x:event.clientX,width:current()};
    divider.setPointerCapture(event.pointerId);
  };
  divider.onpointermove=event=>{if(drag) resize(drag.width+event.clientX-drag.x)};
  divider.onlostpointercapture=()=>{
    if(drag) put('wm-sidebar-width',String(current()));
    drag=null;
  };
  divider.onkeydown=event=>{
    const widths={ArrowLeft:current()-12,ArrowRight:current()+12,Home:min,End:max()};
    if(!Object.hasOwn(widths,event.key)) return;
    event.preventDefault();
    resize(widths[event.key]);
    put('wm-sidebar-width',String(current()));
  };
  announce();
}
function render() {
  stopCharts();
  stopCharts=()=>{};
  actions.clear();
  const previousRoute=activeRoute;
  activeRoute=location.hash.slice(1);
  const [page,id,part,...tail]=activeRoute.split('/');
  const f=data.firms.find(f=>f.id===id);
  const section=sections.some(s=>s[0]===part)?part:'home';
  const configTarget=configTargetFor(page,f,section,tail,id);
  const content=configTarget?configPage(configTarget):page==='workspace'?(f?workspace(f,section,tail,previousRoute):'<div class="shell stack">'+empty('Предприятие недоступно')+link('К списку предприятий','enterprises')+'</div>'):page==='enterprises'?companyList():login();
  app.innerHTML=content+'<p id="feedback" role="status" aria-live="polite">'+esc(notice)+'</p>'+(configTarget||page==='workspace'?'':'<footer class="app-footer">WEB Monitor · v'+VERSION+' · Демонстрационные данные</footer>')+'<dialog id="modal"></dialog>';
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
  if(configTarget){bindConfigurator();return}
  if(f) bindSidebar(f,section);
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
  const next=location.hash.slice(1);
  if(configSession){
    history.replaceState(null,'','#'+activeRoute);
    requestConfigClose(next);
    return;
  }
  configOrigin=activeRoute;
  render();
}
window.addEventListener('hashchange',routeChange);
mobileWorkspace.addEventListener('change',()=>{if(!configSession&&activeRoute.startsWith('workspace/')) render()});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
if(!location.hash&&pref('wm-demo','0')==='1') history.replaceState(null,'','#'+(data.firms.length===1?routeFor(data.firms[0]):'enterprises'));
render();
