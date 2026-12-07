'use strict';
// Shared full-screen configuration sessions. Drafts are deliberately separate from saved demo state.
let configSession=null, configOrigin='';
const firmTabs=[['identity','Данные предприятия'],['coordinates','Координаты на карте'],['access','Доступ']];
const accountTabs=[['profile','Личные данные'],['preferences','Интерфейс'],['security','Безопасность']];
const roleChoices=roles.map((n,i)=>[i,n]);
const hasCoordinates=f=>Number.isFinite(f.lat)&&Number.isFinite(f.lon)&&Math.abs(f.lat)<=90&&Math.abs(f.lon)<=180;
const safeLogo=logo=>typeof logo==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(logo);
const firmLogo=f=>safeLogo(f.logo)?'<img class="logo firm-logo" src="'+esc(f.logo)+'" alt="">':'<span class="logo" aria-hidden="true">'+uiIcon('equipment')+'</span>';
function equipmentMode(){
  const mode=data.preferences.equipment;
  return ['folders','tree'].includes(mode)?mode:matchMedia('(max-width:700px)').matches?'folders':'tree';
}
function configTargetFor(page,f,section,tail,id){
  if(page==='account')return {kind:'account',tab:accountTabs.some(([k])=>k===id)?id:'profile',fallback:'enterprises'};
  if(page!=='workspace'||!f)return null;
  if(section==='settings')return {kind:'firm',f,tab:'identity',fallback:routeFor(f)};
  if(section==='equipment'&&tail[0]==='asset'&&tail[2]==='settings'&&f.role>=1){
    const a=visibleAssets(f).find(a=>a.id===tail[1]);
    if(a)return {kind:'asset',f,a,tab:tail[3]||'passport',focus:tail[4],fallback:assetRoute(f,a)};
  }
  return null;
}
function allowedTabs(s){
  return s.kind==='asset'?settingTabs.filter(([k])=>(k!=='measurement'||s.f.role>=2)&&(k!=='move'||!s.f.scope)):s.kind==='firm'?firmTabs:accountTabs;
}
function createConfig(target){
  const session={...target,origin:configOrigin&&configOrigin!==activeRoute?configOrigin:target.fallback,forms:{},invalid:{},logo:target.f?.logo||'',memberships:structuredClone(target.f?.memberships||[]),accounts:structuredClone(data.accounts),focusOnce:target.focus,simRole:target.f?.role,simScope:target.f?.scope};
  if(target.kind==='asset'){
    draftPoints=structuredClone(target.a.points).map(p=>({...p,sid:assignment(target.f,p.id)?.sid||''}));
    if(target.focus==='add'){const point=newPoint();draftPoints.push(point);session.focus=point.id;session.focusOnce=point.id;dirty=true;}
  }
  if(!allowedTabs(session).some(([k])=>k===session.tab))session.tab=allowedTabs(session)[0][0];
  configOrigin='';
  return session;
}
function configPage(target){
  if(!configSession)configSession=createConfig(target);
  const s=configSession,tabs=allowedTabs(s);
  const title=s.kind==='asset'?'Настройки агрегата · '+s.a.name:s.kind==='firm'?'Настройки предприятия · '+s.f.name:'Личный аккаунт';
  const tabTitle=tabs.find(([k])=>k===s.tab)?.[1]||'Настройки';
  const body=s.kind==='asset'?assetSettings(s.f,s.a,s.tab,s.focus):s.kind==='firm'?firmConfigBody(s):accountConfigBody(s);
  const point=s.kind==='asset'&&s.focus?draftPoints.find(p=>p.id===s.focus):null;
  return '<div class="configurator"><header class="config-top"><div><small>WEB Monitor</small><h1>'+esc(title)+'</h1>'+(point?'<small>Точка: '+esc(point.name||'Новая точка')+'</small>':'')+'</div><div class="row">'+run('Сохранить',()=>saveConfig(),'primary')+run('× Закрыть',()=>requestConfigClose(),'config-close')+'</div></header><div class="config-layout"><nav class="setting-nav" aria-label="Разделы настроек">'+tabs.map(([k,n])=>run(n,()=>switchConfigTab(k),k===s.tab?'active':'')).join('')+'</nav><div class="setting-select">'+select('Раздел настроек','config-tab',tabs,s.tab)+'</div><main class="config-main"><form id="config-form" class="panel stack" data-tab="'+s.tab+'" novalidate><h2>'+esc(tabTitle)+'</h2>'+body+'</form></main></div></div>';
}
function firmConfigBody(s){
  const f=s.f,admin=f.role===3&&!f.scope;
  if(s.tab==='identity'){
    const fields=field('Полное наименование','fullName',f.fullName,'maxlength="160"')+field('Сокращённое название','name',f.name,'required maxlength="80"')+'<div class="row">'+(safeLogo(s.logo)?'<img class="logo-preview" src="'+esc(s.logo)+'" alt="Логотип">':'<span class="logo-preview logo-placeholder">◈</span>')+'<div class="stack"><label class="label">Логотип<input id="logo-upload" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label>'+run('Удалить логотип',()=>{captureConfig();s.logo='';dirty=true;render()})+'<small>Демо-изображение до 512 КБ, хранится в браузере.</small></div></div>'+field('ЕДРПОУ (ОКПО)','code',f.code,'maxlength="24"')+field('Основной вид деятельности','activity',f.activity,'maxlength="160"')+field('Электронная почта для официальной связи','email',f.email,'type="email" maxlength="160"')+select('Демо-канал','channels',[['Журнал','Журнал'],['Журнал + макет почты','Журнал + макет почты']],f.channels);
    return admin?'<p class="notice">Используйте только вымышленные данные.</p>'+fields:'<p class="notice">Редактирование доступно администратору предприятия.</p><fieldset disabled class="stack">'+fields+'</fieldset>';
  }
  if(s.tab==='coordinates'){
    if(!admin)return empty('Точные координаты доступны администратору предприятия в демонстрации.');
    return '<p class="notice">Статичное изображение карты. Положение маркера условное, без географической привязки. Оставьте оба поля пустыми, чтобы скрыть предприятие с карты.</p>'+field('Адрес','address',f.address,'maxlength="160"')+'<div class="form-grid">'+field('Широта','lat',f.lat??'','type="number" min="-90" max="90" step="any"')+field('Долгота','lon',f.lon??'','type="number" min="-180" max="180" step="any"')+'</div><button type="button" id="coordinate-map" class="demo-map coordinate-map" aria-label="Установить условный маркер на схеме"><span id="coordinate-pin" class="map-pin" hidden>●</span></button><button type="button" id="clear-coordinates">Убрать маркер</button>';
  }
  const scopes=scopeChoices(f,s.simScope);
  const demo='<section class="panel stack"><h2>Демонстрация прав</h2><p class="notice">Режим просмотра локального прототипа, не изменение полномочий аккаунта.</p>'+select('Демо-роль','simRole',roleChoices,s.simRole)+select('Демо-область','simScope',scopes,s.simScope)+'</section>';
  if(!admin)return demo+'<p class="notice">Управление связанными аккаунтами доступно администратору предприятия.</p>';
  return '<p class="notice">Личные данные принадлежат аккаунту. Здесь редактируются только должность, полномочия и область связи. Приглашения демонстрационные, письма не отправляются.</p>'+membershipsView(s,scopes)+'<div class="row invite-row">'+field('Email для приглашения','inviteEmail',s.inviteEmail||'','type="email" maxlength="160" placeholder="user@example.invalid"')+run('Пригласить',()=>inviteAccount(),'primary')+'</div>'+demo;
}
function scopeChoices(f,scope=''){
  const choices=[['','Всё предприятие'],...folderOptions(f).slice(1),...f.assets.map(a=>[a.id,'Агрегат · '+pathLabel(f,a)])];
  if(scope&&!choices.some(([k])=>k===scope))choices.push([scope,'Объект недоступен']);
  return choices;
}
function membershipsView(s,scopes){
  const rows=s.memberships.map(m=>{
    const a=s.accounts.find(x=>x.id===m.accountId)||{};
    const key=m.accountId,owner=key==='demo-account';
    const values=[esc(a.firstName||'—'),esc(a.lastName||'—'),field('Должность','pos-'+key,m.position,'maxlength="80"'),esc(a.phone||'—'),esc(a.email||'—')+(m.pending?'<small class="sub">Приглашение ожидает принятия</small>':''),owner?esc(roles[m.role]):select('Уровень полномочий','role-'+key,roleChoices,m.role),owner?'Всё предприятие':select('Область доступа','scope-'+key,scopeChoices(s.f,m.scope),m.scope),owner?'':run('Удалить связь',()=>{captureConfig();s.memberships=s.memberships.filter(x=>x.accountId!==key);dirty=true;render()},'destructive')];
    return {a,key,values};
  });
  const headers=['Имя','Фамилия','Должность','Телефон','Электронная почта','Уровень полномочий','Область доступа',''];
  if(matchMedia('(max-width:700px)').matches)return '<div class="stack">'+rows.map(({a,values})=>'<details class="panel membership-card"><summary>'+esc([a.firstName,a.lastName].filter(Boolean).join(' ')||a.email||'Аккаунт')+'</summary><div class="stack detail-body">'+values.map((v,i)=>'<div><small>'+headers[i]+'</small><div>'+v+'</div></div>').join('')+'</div></details>').join('')+'</div>';
  return table(headers,rows.map(x=>cells(...x.values)).join(''),'membership-table');
}
function accountConfigBody(s){
  const a=s.accounts.find(a=>a.id==='demo-account');
  if(s.tab==='profile')return '<p class="notice">Личные данные демо-аккаунта. Используйте вымышленные сведения.</p>'+field('Имя','firstName',a.firstName,'required maxlength="80"')+field('Фамилия','lastName',a.lastName,'maxlength="80"')+field('Телефон','phone',a.phone,'type="tel" maxlength="40"')+field('Электронная почта','email',a.email,'type="email" maxlength="160"');
  if(s.tab==='preferences')return select('Тема','theme',[['light','Светлая'],['dark','Тёмная'],['system','Как в системе']],data.preferences.theme)+select('Отображение оборудования','equipment',[['auto','По умолчанию (адаптивно)'],['folders','Папки и карточки'],['tree','Дерево']],data.preferences.equipment)+select('Язык','language',[['ru','Русский']],'ru')+'<p class="notice">По умолчанию на мобильном устройстве используются папки и карточки, на desktop — дерево.</p>';
  return '<p>Вход и доступ в прототипе работают в демонстрационном режиме. Реальная авторизация и восстановление пароля не подключены.</p>'+run('Сбросить демоданные',()=>confirmAction('Сбросить демоданные?','Локальные изменения во всех предприятиях будут заменены исходным набором.',()=>{const next=initialState();next.preferences=structuredClone(data.preferences);put(DATA_KEY,JSON.stringify(next));data=next;notice='Демоданные сброшены';finishConfig('enterprises')},'Сбросить'),'destructive');
}
function captureConfig(){
  const s=configSession,form=document.querySelector('#config-form');
  if(!s||!form)return;
  const v=formValues(form);
  s.invalid[s.tab]=!form.checkValidity();
  if(s.kind==='asset'&&s.tab==='points') {s.forms.points={};return}
  if(s.kind==='firm'&&s.tab==='access'){
    s.simRole=Number(v.simRole);s.simScope=v.simScope;s.inviteEmail=v.inviteEmail||'';
    for(const m of s.memberships){
      const k=m.accountId;
      if(('pos-'+k) in v)m.position=v['pos-'+k];
      if(('role-'+k) in v)m.role=Number(v['role-'+k]);
      if(('scope-'+k) in v)m.scope=v['scope-'+k];
    }
    // Unsubmitted invitation is not a membership.
    return;
  }
  s.forms[s.tab]=v;
}
function restoreConfig(form,values){
  if(!values)return;
  for(const el of form.elements){
    if(!el.name||el.type==='file'||el.disabled)continue;
    if(el.type==='checkbox')el.checked=!!values[el.name];
    else if(Object.hasOwn(values,el.name))el.value=values[el.name];
  }
}
function switchConfigTab(tab){
  if(tab===configSession.tab||!allowedTabs(configSession).some(([k])=>k===tab))return;
  captureConfig();
  configSession.tab=tab;
  render();
}
function bindConfigurator(){
  const s=configSession,form=document.querySelector('#config-form');
  if(!s||!form)return;
  document.querySelector('[name=config-tab]').onchange=e=>switchConfigTab(e.target.value);
  if(s.kind==='asset'&&s.tab==='points'){
    drawPointEditor(s.f,s.focusOnce);
  } else {
    if(!(s.kind==='firm'&&s.tab==='access'))restoreConfig(form,s.forms[s.tab]);
    if(s.kind==='asset'&&s.tab==='thresholds'&&s.focusOnce)form.querySelector('[data-point="'+CSS.escape(s.focusOnce)+'"] input')?.focus();
  }
  s.focusOnce=null;
  form.oninput=()=>{dirty=true};
  form.onchange=()=>{dirty=true};
  form.onsubmit=e=>{e.preventDefault();saveConfig()};
  if(s.kind==='firm'&&s.tab==='identity'&&s.f.role===3&&!s.f.scope){
    const input=document.querySelector('#logo-upload');
    input.onchange=()=>{
      const file=input.files?.[0];
      if(!file)return;
      if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>512*1024){report('Выберите PNG, JPEG, WebP или GIF до 512 КБ.');input.value='';return}
      const reader=new FileReader();
      reader.onload=()=>{if(configSession!==s)return;if(!safeLogo(reader.result))return report('Изображение не поддерживается.');if(s.tab==='identity')captureConfig();s.logo=reader.result;dirty=true;if(s.tab==='identity')render()};
      reader.onerror=()=>report('Не удалось прочитать изображение.');
      reader.readAsDataURL(file);
    };
  }
  if(s.kind==='firm'&&s.tab==='coordinates'&&s.f.role===3&&!s.f.scope)bindCoordinates(form);
}
function bindCoordinates(form){
  const map=document.querySelector('#coordinate-map'),pin=document.querySelector('#coordinate-pin');
  const lat=form.elements.lat,lon=form.elements.lon;
  function draw(){
    const f={lat:lat.value===''?null:Number(lat.value),lon:lon.value===''?null:Number(lon.value)};
    pin.hidden=!hasCoordinates(f);
    if(!pin.hidden){pin.style.left=(3+(f.lon+180)/360*94)+'%';pin.style.top=(5+(90-f.lat)/180*90)+'%'}
  }
  lat.addEventListener('input',draw);lon.addEventListener('input',draw);
  map.onclick=e=>{
    const rect=map.getBoundingClientRect();
    const x=e.detail?Math.max(0,Math.min(1,((e.clientX-rect.left)/rect.width-.03)/.94)):.5;
    const y=e.detail?Math.max(0,Math.min(1,((e.clientY-rect.top)/rect.height-.05)/.90)):.5;
    lat.value=(90-y*180).toFixed(5);lon.value=(x*360-180).toFixed(5);dirty=true;draw();
  };
  document.querySelector('#clear-coordinates').onclick=()=>{lat.value=lon.value='';dirty=true;draw()};
  draw();
}
function inviteAccount(){
  const s=configSession,form=document.querySelector('#config-form'),input=form.elements.inviteEmail,email=input.value.trim().toLowerCase();
  if(!email||!input.checkValidity()){input.reportValidity();return report('Укажите демонстрационный email приглашения.')}
  captureConfig();
  let a=s.accounts.find(a=>a.email?.toLowerCase()===email);
  if(a&&s.memberships.some(m=>m.accountId===a.id))return report('Этот аккаунт уже связан с предприятием.');
  if(!a){a={id:uid(),firstName:'',lastName:'',phone:'',email};s.accounts.push(a)}
  s.memberships.push({accountId:a.id,position:'',role:0,scope:'',pending:true});
  s.inviteEmail='';s.invalid.access=false;dirty=true;render();
  report('Приглашение добавлено в черновик. Письмо не отправляется.');
}
function finishConfig(route){
  const destination=route||configSession?.origin||'enterprises';
  configSession=null;configOrigin='';draftPoints=[];dirty=false;
  history.replaceState(null,'','#'+destination);
  render();
}
function requestConfigClose(destination){
  const s=configSession;if(!s)return;
  if(!dirty)return finishConfig(destination);
  const modal=document.querySelector('#modal');
  modal.innerHTML='<div class="stack"><div class="row spread"><h2>Несохранённые изменения</h2><button type="button" id="cancel-close" aria-label="Отмена">×</button></div><p>Сохранить изменения перед выходом?</p><div class="row"><button type="button" class="primary" id="save-close">Сохранить</button><button type="button" class="destructive" id="discard-close">Выйти без сохранения</button><button type="button" id="continue-config">Продолжить редактирование</button></div></div>';
  modal.querySelector('#save-close').onclick=()=>{modal.close();saveConfig(destination)};
  modal.querySelector('#discard-close').onclick=()=>{modal.close();finishConfig(destination)};
  modal.querySelector('#continue-config').onclick=modal.querySelector('#cancel-close').onclick=()=>modal.close();
  if(!modal.open)modal.showModal();
}
function saveConfig(destination){
  const s=configSession;if(!s)return;
  captureConfig();
  let failing=s.tab;
  try{
    const bad=Object.keys(s.invalid).find(k=>s.invalid[k]);
    if(bad){failing=bad;throw new Error('Проверьте обязательные поля и формат значений.')}
    if(s.kind==='asset'){
      commit(next=>{
        const f=next.firms.find(x=>x.id===s.f.id),a=f.assets.find(x=>x.id===s.a.id);
        if(!a)throw new Error('Агрегат больше недоступен.');
        for(const tab of ['passport','points','thresholds','measurement','move']){
          if(!Object.hasOwn(s.forms,tab))continue;
          failing=tab;
          let v=s.forms[tab];
          if(tab==='thresholds'){v={...v};for(const p of a.points){v['warn-'+p.id]??=p.warn;v['alarm-'+p.id]??=p.alarm}}
          updateAsset(f,a,tab,v);
        }
      });
    }
    if(s.kind==='firm'){
      const admin=s.f.role===3&&!s.f.scope;
      commit(next=>{
        const f=next.firms.find(x=>x.id===s.f.id);
        if(admin){
          const v=s.forms.identity;
          if(v){failing='identity';if(!v.name.trim())throw new Error('Укажите сокращённое название.');Object.assign(f,{name:v.name.trim(),fullName:v.fullName.trim(),code:v.code.trim(),activity:v.activity.trim(),email:v.email.trim(),channels:v.channels,logo:s.logo})}
          const p=s.forms.coordinates;
          if(p){failing='coordinates';const lat=p.lat===''?null:Number(p.lat),lon=p.lon===''?null:Number(p.lon);if((lat!==null||lon!==null)&&!hasCoordinates({lat,lon}))throw new Error('Укажите обе корректные координаты или оставьте оба поля пустыми.');Object.assign(f,{address:p.address.trim(),lat,lon})}
          f.memberships=structuredClone(s.memberships);next.accounts=structuredClone(s.accounts);
        }
        if(s.simRole!==undefined){f.role=s.simRole;f.scope=s.simScope||''}
      });
    }
    if(s.kind==='account'){
      commit(next=>{
        const a=next.accounts.find(x=>x.id==='demo-account'),v=s.forms.profile;
        if(v){failing='profile';if(!v.firstName.trim())throw new Error('Укажите имя.');const email=v.email.trim().toLowerCase();if(email&&next.accounts.some(x=>x.id!==a.id&&x.email?.toLowerCase()===email))throw new Error('Email уже связан с другим аккаунтом.');Object.assign(a,{firstName:v.firstName.trim(),lastName:v.lastName.trim(),phone:v.phone.trim(),email});next.profile=[a.firstName,a.lastName].filter(Boolean).join(' ')}
        if(s.forms.preferences){const {theme,equipment}=s.forms.preferences;next.preferences={theme,equipment}}
      });
      theme();
    }
    notice='Сохранено в этом браузере';
    finishConfig(destination);
  }catch(err){
    s.tab=failing;
    render();
    report(err.message);
    document.querySelector('#config-form')?.reportValidity();
  }
}
