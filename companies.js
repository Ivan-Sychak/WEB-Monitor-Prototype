'use strict';
const companyCols=[['total','Агрегаты',''],['points','Точки',''],['ok','Норма','ok'],['warn','Предупреждения','warn'],['alarm','Аварии','danger'],['unread','Новые события','accent']];
const companyConditions={
  all:'Все предприятия',
  attention:'С предупреждениями или авариями',
  alarm:'Только с авариями',
  unread:'С непросмотренными событиями'
};
let companySearch='',companyFilter='all',companyMapOpen=false;
let companySort={column:'name',direction:'ascending'};
function entryRoute() {
  const firms=accessibleFirms();
  return firms.length===1?routeFor(firms[0]):'enterprises';
}
function companyColumns() {
  const keys=data.preferences.companyColumns?.[currentAccountId];
  return Array.isArray(keys)?companyCols.filter(([key])=>keys.includes(key)):companyCols;
}
function companyList() {
  const top='<header class="top"><div class="brand">WEB Monitor</div>'+account()+'</header>';
  if(!accessibleFirms().length)return '<div class="shell stack">'+top+'<h1>Предприятия</h1>'+empty('У аккаунта нет доступных предприятий.')+'</div>';
  const filterItems=Object.entries(companyConditions).map(([value,label])=>'<label class="company-menu-choice"><input type="radio" name="company-filter" value="'+value+'" '+(value===companyFilter?'checked':'')+'><span>'+label+'</span></label>');
  const selected=new Set(companyColumns().map(([key])=>key));
  if(companySort.column!=='name'&&!selected.has(companySort.column))companySort={column:'name',direction:'ascending'};
  const columnItems=companyCols.map(([key,label])=>'<label class="company-menu-choice"><input type="checkbox" name="company-column" value="'+key+'" '+(selected.has(key)?'checked':'')+'><span>'+label+'</span></label>');
  const filter=context(filterItems,'Фильтр предприятий','filter','company-tool company-filter-toggle');
  const columns=context([...columnItems,'<button type="button" id="company-columns-reset">Стандартные колонки</button>'],'Настройка колонок','sliders','company-tool');
  const map='<button type="button" class="company-tool '+(companyMapOpen?'active':'')+'" id="company-map-toggle" title="Карта предприятий" aria-label="Карта предприятий" aria-controls="company-map" aria-expanded="'+companyMapOpen+'">'+uiIcon('globe')+'</button>';
  const register=currentAccountId===ownerAccountId?run('Зарегистрировать предприятие',registerFirm,'company-tool primary','firm-add'):'';
  return '<div class="shell company-page">'+top+'<h1>Предприятия</h1><div class="company-toolbar">'+searchBox('company-search','Поиск предприятия','Название или адрес',companySearch)+filter+columns+map+register+'</div><div id="company-filter-condition"></div><div id="company-map" class="panel stack" hidden></div><div id="company-list"></div></div>';
}
function registerFirm() {
  if(currentAccountId!==ownerAccountId)return;
  dialog('Регистрация предприятия',field('Сокращённое название','name','','required maxlength="80"')+'<p class="notice">Укажите вымышленное название. Остальные сведения можно заполнить в настройках.</p>',v=>{
    if(!v.name.trim()) throw new Error('Укажите сокращённое название.');
    const id=uid();
    save(()=>commit(next=>next.firms.push({id,name:v.name.trim(),fullName:'',city:'',logo:'',code:'',activity:'',email:'',address:'',lat:null,lon:null,folders:[],assets:[],devices:[],assignments:[],events:[],memberships:[{accountId:'demo-account',position:'',role:3,scope:'',pending:false}],channels:'Журнал',role:3,scope:''})));
    companySearch='';render();
  });
}

function filteredCompanies(firms) {
  const query=companySearch.trim().toLocaleLowerCase();
  return firms.map(f=>({...f,...counts(f)})).filter(f=>{
    if(!(f.name+' '+f.address).toLocaleLowerCase().includes(query))return false;
    if(companyFilter==='attention')return f.warn+f.alarm>0;
    if(companyFilter==='alarm')return f.alarm>0;
    if(companyFilter==='unread')return f.unread>0;
    return true;
  }).sort((a,b)=>{
    const key=companySort.column;
    const difference=key==='name'?a.name.localeCompare(b.name):a[key]-b[key];
    return (companySort.direction==='ascending'?difference:-difference)||a.name.localeCompare(b.name);
  });
}
function drawCompanyMap(rows) {
  const map=document.querySelector('#company-map');
  map.hidden=!companyMapOpen;
  if(!companyMapOpen){map.innerHTML='';return}
  if(!map.querySelector('.demo-map')){
    map.innerHTML='<div class="row spread"><div><h2>Карта предприятий</h2><small>Демонстрационная схема · координаты условные</small></div><button type="button" id="company-map-full">'+uiIcon('maximize')+'<span>На весь экран</span></button></div><div class="demo-map"></div>';
    map.querySelector('#company-map-full').onclick=async()=>{
      try {
        if(document.fullscreenElement===map) await document.exitFullscreen();
        else await map.requestFullscreen();
      } catch {report('Полноэкранный режим недоступен в этом браузере.')}
    };
    map.onfullscreenchange=()=>{
      const label=map.querySelector('#company-map-full span');
      if(label)label.textContent=document.fullscreenElement===map?'Выйти из полноэкранного режима':'На весь экран';
    };
  }
  map.querySelector('.demo-map').innerHTML=rows.filter(hasCoordinates).map(f=>'<a class="map-pin" href="#'+routeFor(f)+'" title="'+esc(f.name)+'" aria-label="'+esc(f.name)+'" style="left:'+(3+(f.lon+180)/360*94)+'%;top:'+(5+(90-f.lat)/180*90)+'%">'+firmLogo(f)+'</a>').join('');
}
function drawCompanies() {
  const firms=accessibleFirms(),cols=companyColumns(),rows=filteredCompanies(firms);
  const numbers=f=>cols.map(([k,,c])=>'<span class="'+(f[k]?c:'dim')+'">'+(f[k]||'—')+'</span>');
  const total=Object.fromEntries(cols.map(([k])=>[k,rows.reduce((n,f)=>n+f[k],0)]));
  const header=(key,label,sub='')=>{
    const sort=companySort.column===key?companySort.direction:'none';
    const arrow=sort==='none'?'':uiIcon(sort==='ascending'?'arrow-up':'arrow-down');
    return '<th scope="col" aria-sort="'+sort+'"><button type="button" data-company-sort="'+key+'">'+esc(label)+arrow+(sub?'<small>'+sub+'</small>':'')+'</button></th>';
  };
  const companyRows=rows.map(f=>'<tr data-company-route="'+routeFor(f)+'">'+cells('<div class="company-cell">'+firmLogo(f)+'<div>'+link(f.name,routeFor(f),'enterprise')+'<small>'+esc(f.address)+'</small></div></div>',...numbers(f)).slice(4)).join('');
  const list=document.querySelector('#company-list');
  list.innerHTML='<div class="tablewrap company-table" style="--company-column-count:'+cols.length+'"><table><thead><tr>'+header('name','Предприятие',rows.length+' из '+firms.length)+cols.map(([key,label])=>header(key,label)).join('')+'</tr></thead><tbody><tr class="total">'+cells('Всего',...numbers(total)).slice(4)+companyRows+(!rows.length?'<tr><td colspan="'+(cols.length+1)+'">Нет предприятий по выбранным условиям</td></tr>':'')+'</tbody></table></div>';
  const filterIcon=document.querySelector('.company-filter-toggle');
  filterIcon.classList.toggle('active',companyFilter!=='all');
  const condition=document.querySelector('#company-filter-condition');
  condition.innerHTML=companyFilter==='all'?'':'<button type="button" id="company-filter-reset" aria-label="Сбросить фильтр предприятий">'+esc(companyConditions[companyFilter])+uiIcon('close')+'</button>';
  if(condition.firstElementChild)condition.firstElementChild.onclick=()=>{
    companyFilter='all';
    document.querySelector('[name=company-filter][value=all]').checked=true;
    drawCompanies();
    filterIcon.focus();
  };
  drawCompanyMap(rows);
}
function bindCompanies() {
  const list=document.querySelector('#company-list');
  if(!list)return;
  const search=document.querySelector('#company-search'),map=document.querySelector('#company-map-toggle');
  search.oninput=()=>{companySearch=search.value;drawCompanies()};
  map.onclick=()=>{
    companyMapOpen=!companyMapOpen;
    map.setAttribute('aria-expanded',String(companyMapOpen));
    map.classList.toggle('active',companyMapOpen);
    drawCompanies();
  };
  document.querySelectorAll('[name=company-filter]').forEach(input=>input.onchange=()=>{
    companyFilter=input.value;
    input.closest('details').open=false;
    drawCompanies();
    document.querySelector('.company-filter-toggle').focus();
  });
  const choices=[...document.querySelectorAll('[name=company-column]')];
  function saveColumns() {
    const keys=choices.filter(box=>box.checked).map(box=>box.value);
    try {
      commit(next=>{(next.preferences.companyColumns??={})[currentAccountId]=keys},true);
    } catch(err) {
      const saved=companyColumns().map(([key])=>key);
      choices.forEach(box=>{box.checked=saved.includes(box.value)});
      report(err.message);
      return;
    }
    if(companySort.column!=='name'&&!keys.includes(companySort.column))companySort={column:'name',direction:'ascending'};
    drawCompanies();
  }
  choices.forEach(box=>box.onchange=saveColumns);
  document.querySelector('#company-columns-reset').onclick=()=>{
    choices.forEach(box=>{box.checked=true});
    saveColumns();
  };
  list.onclick=event=>{
    const sort=event.target.closest('[data-company-sort]');
    if(sort) {
      const column=sort.dataset.companySort;
      const direction=column===companySort.column?(companySort.direction==='ascending'?'descending':'ascending'):(column==='name'?'ascending':'descending');
      companySort={column,direction};
      drawCompanies();
      list.querySelector('[data-company-sort="'+column+'"]').focus();
      return;
    }
    const route=event.target.closest('[data-company-route]')?.dataset.companyRoute;
    if(route&&!event.target.closest('a,button,input,select')&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)go(route);
  };
  drawCompanies();
}
