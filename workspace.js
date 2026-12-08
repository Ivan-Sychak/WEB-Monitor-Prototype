'use strict';
const mobileWorkspace=matchMedia('(max-width:700px)');
const workspaceSections=[['equipment','Оборудование'],['events','Журнал событий'],['devices','Устройства'],['settings','Настройки']];
function workspaceLink(f,section,[key,label]) {
  const current=key===section?' aria-current="page"':'';
  const count=key==='events'?counts(f).unread:0;
  return '<a class="workspace-nav-link" href="#'+routeFor(f,key)+'" title="'+label+'" aria-label="'+label+'"'+current+'>'+uiIcon(key)+'<span class="nav-label">'+label+'</span>'+(key==='events'?'<small class="counter" '+(count?'':'hidden')+'>'+count+'</small>':'')+'</a>';
}
function desktopSidebar(f,section,selection,collapsed) {
  const state=equipmentNavState(f);
  const canList=accessibleFirms().length>1;
  const listLink=canList?'<a class="workspace-nav-link all-enterprises" href="#enterprises" title="Все предприятия" aria-label="Все предприятия">'+uiIcon('enterprises')+'<span class="nav-label">Все предприятия</span></a>':'';
  const title='<a class="company workspace-company" href="#'+routeFor(f)+'" title="'+esc(f.name)+' · Главная" aria-label="'+esc(f.name)+' · Главная"'+(section==='home'?' aria-current="page"':'')+'>'+firmLogo(f)+'<strong>'+esc(f.name)+'</strong></a>';
  const treeToggle='<button type="button" class="tree-visibility" aria-expanded="'+state.visible+'" aria-controls="workspace-equipment-tree" aria-label="'+(state.visible?'Скрыть дерево':'Показать дерево')+'" title="'+(state.visible?'Скрыть дерево':'Показать дерево')+'">'+uiIcon('chevron')+'</button>';
  const collapseLabel=collapsed?'Развернуть панель':'Свернуть панель';
  const collapse='<button type="button" class="collapse" aria-label="'+collapseLabel+'" title="'+collapseLabel+'" aria-expanded="'+!collapsed+'" aria-controls="workspace-navigation">'+uiIcon('panel')+'</button>';
  return '<aside class="sidebar desktop-sidebar"><nav id="workspace-navigation" class="nav workspace-nav" aria-label="Разделы предприятия"><div class="workspace-enterprise">'+listLink+title+'</div><div class="workspace-equipment"><div class="equipment-navigation">'+workspaceLink(f,section,workspaceSections[0])+(!collapsed?treeToggle:'')+'</div>'+(!collapsed?equipmentTree(f,selection,state.visible):'')+'</div><div class="workspace-services">'+workspaceSections.slice(1).map(item=>workspaceLink(f,section,item)).join('')+'</div></nav><div class="workspace-account">'+account(true)+collapse+'</div></aside>';
}
function mobileSidebar(f,section) {
  const multiple=accessibleFirms().length>1;
  const company='<a class="company back" href="#'+(multiple?'enterprises':routeFor(f))+'" title="'+(multiple?'Все предприятия':'Главная предприятия')+'">'+(multiple?'<span class="back-arrow" aria-hidden="true">'+uiIcon('back')+'</span>':'')+firmLogo(f)+'<strong>'+esc(f.name)+'</strong></a>';
  return '<aside class="sidebar mobile-sidebar"><div class="mobile-enterprise">'+company+account(true)+'</div><nav class="nav" aria-label="Разделы предприятия">'+[['home','Главная'],...workspaceSections].map(item=>workspaceLink(f,section,item)).join('')+'</nav></aside>';
}
function pageHeader(title,tools='',actions='') {
  return '<header class="workspace-header"><div class="workspace-heading"><h1 title="'+esc(title)+'">'+esc(title)+'</h1>'+(actions?'<div class="workspace-heading-actions">'+actions+'</div>':'')+'</div>'+(tools?'<div class="workspace-tools">'+tools+'</div>':'')+'</header>';
}
function searchBox(id,label,placeholder,value) {
  return '<label class="workspace-search">'+uiIcon('search')+'<input id="'+id+'" type="search" aria-label="'+esc(label)+'" placeholder="'+esc(placeholder)+'" value="'+esc(value)+'"></label>';
}
function toolbarSelect(label,name,options,value) {
  return '<select class="workspace-select" name="'+name+'" aria-label="'+esc(label)+'">'+options.map(([k,n])=>option(k,n,value)).join('')+'</select>';
}
function workspace(f,section,tail,previousRoute) {
  const isEquipment=section==='equipment';
  const state=equipmentNavState(f);
  const selection=isEquipment?rememberEquipmentRoute(f,tail,previousRoute):equipmentSelection(f,state.tail);
  const collapsed=!mobileWorkspace.matches&&pref('wm-sidebar','wide')==='compact';
  const width=Number(pref('wm-sidebar-width','248'))||248;
  if(previousRoute!==activeRoute) {
    if(section==='events') prepareEvents(tail);
    if(section==='devices') prepareDevices(tail);
  }
  const body=isEquipment?equipment(f,tail,selection,previousRoute):section==='home'?dashboard(f):section==='events'?eventsPage(f):devicesPage(f,tail);
  const header=isEquipment?equipmentHeading(f,selection):section==='events'?pageHeader('Журнал событий',eventsToolbar()):section==='devices'?pageHeader('Устройства',devicesToolbar(f,tail)):pageHeader(f.name);
  return '<div class="workspace '+(collapsed?'collapsed':'')+'" style="--sidebar-width:'+width+'px">'+(mobileWorkspace.matches?mobileSidebar(f,section):desktopSidebar(f,section,selection,collapsed))+'<main>'+header+body+'</main>'+(!collapsed&&!mobileWorkspace.matches?'<div class="sidebar-divider" role="separator" aria-orientation="vertical" aria-label="Ширина левой панели" aria-controls="workspace-navigation" tabindex="0"></div>':'')+'</div>';
}
function bindSidebar(f) {
  const sidebar=app.querySelector('.desktop-sidebar');
  if(!sidebar) return;
  const collapse=sidebar.querySelector('.collapse');
  collapse.onclick=()=>{
    put('wm-sidebar',collapse.getAttribute('aria-expanded')==='true'?'compact':'wide');
    render();
    app.querySelector('.collapse').focus();
  };
  const tree=sidebar.querySelector('.sidebar-tree'),toggle=sidebar.querySelector('.tree-visibility');
  if(tree&&toggle) {
    bindEquipmentTree(f,tree);
    toggle.onclick=()=>{
      const state=equipmentNavState(f);
      state.visible=!state.visible;
      tree.hidden=!state.visible;
      toggle.setAttribute('aria-expanded',String(state.visible));
      const label=state.visible?'Скрыть дерево':'Показать дерево';
      toggle.setAttribute('aria-label',label);
      toggle.title=label;
      try{put('wm-tree-'+f.id,state.visible?'open':'closed')}catch{}
      if(state.visible) positionEquipmentTree(tree,state);
    };
  }
  bindSidebarResize();
}
function bindSidebarResize() {
  const divider=app.querySelector('.sidebar-divider');
  if(!divider) return;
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
