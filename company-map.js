'use strict';
const companyMapSize={width:1300,height:676};
function companyMapButton(id,label,icon,extra='') {
  return '<button type="button" id="'+id+'" class="company-map-control" aria-label="'+label+'" title="'+label+'" '+extra+'>'+uiIcon(icon)+'</button>';
}
function companyMapMarkup() {
  return '<section id="company-map" aria-label="Карта предприятий" hidden>'+
    '<div class="company-map-viewport" tabindex="0" aria-label="Область карты. В полном режиме используйте стрелки для перемещения и плюс или минус для масштаба.">'+
      '<div class="company-map-world" aria-hidden="true"></div><div class="company-map-pins"></div>'+
    '</div>'+
    '<div class="company-map-top">'+
      '<div class="company-map-left"><div class="company-map-search">'+
        searchBox('map-company-search','Поиск на карте','Название или адрес',companySearch)+companyFilterControl('map-company-filter')+
      '</div>'+companyMapButton('company-map-reset','Сбросить поиск и фильтр','close','data-company-clear hidden')+'</div>'+
      companyMapButton('company-map-full','На весь экран','maximize')+
    '</div>'+
    '<div class="company-map-zoom" aria-label="Масштаб карты">'+companyMapButton('company-map-zoom-in','Приблизить','plus')+companyMapButton('company-map-zoom-out','Отдалить','minus')+'</div>'+
    '<div class="company-map-info" hidden></div>'+
    '<small class="company-map-note">Демонстрационная подложка · условные маркеры</small>'+
  '</section>';
}
function companyMapPoint(f) {
  return {
    x:companyMapSize.width*(.03+(f.lon+180)/360*.94),
    y:companyMapSize.height*(.05+(90-f.lat)/180*.90)
  };
}
function bindCompanyMap(onSelect) {
  const root=document.querySelector('#company-map');
  const slot=root.parentElement;
  const dialog=document.querySelector('.company-map-dialog');
  const viewport=root.querySelector('.company-map-viewport');
  const world=root.querySelector('.company-map-world');
  const pins=root.querySelector('.company-map-pins');
  const info=root.querySelector('.company-map-info');
  const fullscreen=root.querySelector('#company-map-full');
  let markers=[],selected,transform={x:0,y:0,scale:1};
  let fingerprint='',infoState='',fitScale=1,lastWidth=0,lastHeight=0;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function place() {
    const {width,height}=companyMapSize;
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    const planeWidth=width*transform.scale,planeHeight=height*transform.scale;
    const limit=(value,area,plane)=>plane<area?(area-plane)/2:clamp(value,area-plane,0);
    transform.x=limit(transform.x,w,planeWidth);
    transform.y=limit(transform.y,h,planeHeight);
    world.style.transform='translate('+transform.x+'px,'+transform.y+'px) scale('+transform.scale+')';
    const placed=[];
    for(const marker of markers){
      const x=transform.x+marker.point.x*transform.scale,y=transform.y+marker.point.y*transform.scale;
      let position={x,y};
      if(x>=0&&x<=w&&y>=0&&y<=h) {
        // Keep nearby pins separately clickable while keeping their visual anchor close.
        const radius=17;
        const inside=(px,py)=>px>=radius&&px<=w-radius&&py>=radius&&py<=h-radius;
        const free=(px,py)=>placed.every(p=>Math.hypot(p.x-px,p.y-py)>=radius*2);
        const candidates=[[0,0],[0,-36],[36,0],[0,36],[-36,0],[36,-36],[-36,36],[0,72],[72,0],[0,-72],[-72,0]];
        const offset=candidates.find(([dx,dy])=>inside(x+dx,y+dy)&&free(x+dx,y+dy));
        if(offset)position={x:x+offset[0],y:y+offset[1]};
        placed.push(position);
      }
      marker.element.style.left=position.x+'px';
      marker.element.style.top=position.y+'px';
    }
  }
  function fit(){
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    lastWidth=w;
    lastHeight=h;
    const {width,height}=companyMapSize;
    const points=markers.map(m=>m.point);
    let centerX=width/2,centerY=height/2;
    fitScale=Math.max(w/width,h/height);
    if(points.length){
      const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
      centerX=(left+right)/2;centerY=(top+bottom)/2;
      if(right>left)fitScale=Math.min(fitScale,Math.max(30,w-74)/(right-left));
      if(bottom>top)fitScale=Math.min(fitScale,Math.max(30,h-108)/(bottom-top));
    }
    transform={x:w/2-centerX*fitScale,y:h/2-centerY*fitScale,scale:fitScale};
    place();
  }
  function zoom(factor,x=viewport.clientWidth/2,y=viewport.clientHeight/2) {
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    const min=Math.min(fitScale,.8*Math.min(w/companyMapSize.width,h/companyMapSize.height));
    const next=clamp(transform.scale*factor,min,Math.max(fitScale*4,min));
    const ratio=next/transform.scale;
    transform={x:x-(x-transform.x)*ratio,y:y-(y-transform.y)*ratio,scale:next};
    place();
  }
  function updateInfo() {
    const firm=dialog.open&&selected&&hasCoordinates(selected)?selected:null;
    const nextKey=firm?JSON.stringify([firm.id,firm.name,firm.address,firm.total,firm.ok,firm.warn,firm.alarm]):'';
    if(nextKey===infoState)return;
    infoState=nextKey;
    info.hidden=!firm;
    root.classList.toggle('with-info',!!firm);
    if(!firm){info.innerHTML='';return}
    const metrics=[['Агрегаты',firm.total,''],['Норма',firm.ok,'ok'],['Предупр.',firm.warn,'warn'],['Аварии',firm.alarm,'danger']];
    info.innerHTML='<div class="company-map-info-heading">'+firmLogo(firm)+'<div><h2>'+esc(firm.name)+'</h2>'+(firm.address?'<small>'+esc(firm.address)+'</small>':'')+'</div>'+
      companyMapButton('company-map-info-close','Снять выделение предприятия','close')+'</div>'+
      '<dl>'+metrics.map(([label,count,tone])=>'<div><dt>'+label+'</dt><dd class="'+tone+'">'+count+'</dd></div>').join('')+'</dl>'+
      link('Перейти на предприятие',routeFor(firm),'button primary company-map-enter');
    info.querySelector('#company-map-info-close').onclick=()=>{onSelect('');viewport.focus({preventScroll:true})};
    info.querySelector('a').addEventListener('click',()=>dialog.close());
  }
  function update(nextRows,selection,open) {
    selected=selection;
    const opening=open&&root.hidden;
    root.hidden=!open;
    const actual=nextRows.filter(hasCoordinates).sort((a,b)=>a.id.localeCompare(b.id));
    const key=JSON.stringify(actual.map(f=>[f.id,f.lat,f.lon,f.name]));
    const changed=key!==fingerprint;
    if(changed){
      fingerprint=key;
      pins.innerHTML=actual.map(f=>'<button type="button" class="company-map-pin" data-map-pin="'+esc(f.id)+'" title="'+esc(f.name)+'" aria-label="'+esc(f.name)+'">'+firmLogo(f)+'</button>').join('');
      markers=actual.map((f,i)=>({point:companyMapPoint(f),element:pins.children[i]}));
    }
    if(open&&(changed||opening))fit();
    for(const {element} of markers)element.setAttribute('aria-pressed',String(element.dataset.mapPin===selection?.id));
    updateInfo();
  }

  function focusFirm(id) {
    const marker=markers.find(({element})=>element.dataset.mapPin===id);
    if(!marker)return;
    transform.x=viewport.clientWidth/2-marker.point.x*transform.scale;
    transform.y=viewport.clientHeight/2-marker.point.y*transform.scale;
    place();
    marker.element.focus({preventScroll:true});
  }

  fullscreen.onclick=()=>{
    if(dialog.open){dialog.close();return}
    document.querySelectorAll('.company-page details[open]').forEach(d=>d.open=false);
    dialog.append(root);
    dialog.showModal();
    fullscreen.setAttribute('aria-label','Выйти из полноэкранного режима');
    fullscreen.title='Выйти из полноэкранного режима';
    fullscreen.innerHTML=uiIcon('minimize');
    fit();
    updateInfo();
    viewport.focus({preventScroll:true});
  };
  dialog.addEventListener('close',()=>{
    if(!slot.isConnected)return;
    root.querySelectorAll('details[open]').forEach(d=>d.open=false);
    slot.append(root);
    fullscreen.setAttribute('aria-label','На весь экран');
    fullscreen.title='На весь экран';
    fullscreen.innerHTML=uiIcon('maximize');
    fit();
    updateInfo();
    fullscreen.focus({preventScroll:true});
  });
  dialog.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const opened=root.querySelector('details[open]');
    if(opened){
      e.preventDefault();e.stopPropagation();
      opened.open=false;
      opened.querySelector('summary').focus();
    }
  });
  root.querySelector('#company-map-zoom-in').onclick=()=>zoom(1.25);
  root.querySelector('#company-map-zoom-out').onclick=()=>zoom(.8);

  const pointers=new Map();
  let suppressClick=false;
  viewport.onpointerdown=e=>{
    // Inline touch gestures remain available for scrolling the enterprise page.
    if(e.button!==0||e.target.closest('button')||(e.pointerType==='touch'&&!dialog.open))return;
    if(!pointers.size)suppressClick=false;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
    viewport.setPointerCapture(e.pointerId);
  };
  viewport.onpointermove=e=>{
    const point=pointers.get(e.pointerId);
    if(!point)return;
    const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
    if(other&&dialog.open){
      const before=Math.hypot(point.x-other.x,point.y-other.y);
      const after=Math.hypot(e.clientX-other.x,e.clientY-other.y);
      const box=viewport.getBoundingClientRect();
      if(before>0&&after>0)zoom(after/before,(other.x+e.clientX)/2-box.left,(other.y+e.clientY)/2-box.top);
      suppressClick=true;
    }else if(suppressClick||Math.hypot(e.clientX-point.startX,e.clientY-point.startY)>5){
      transform.x+=e.clientX-(suppressClick?point.x:point.startX);
      transform.y+=e.clientY-(suppressClick?point.y:point.startY);
      place();
      suppressClick=true;
    }
    point.x=e.clientX;point.y=e.clientY;
  };
  viewport.onlostpointercapture=e=>pointers.delete(e.pointerId);
  viewport.onpointercancel=e=>{pointers.delete(e.pointerId);suppressClick=false};
  viewport.onclick=e=>{
    const marker=e.target.closest('[data-map-pin]');
    if(!marker&&suppressClick){suppressClick=false;return}
    onSelect(marker?.dataset.mapPin||'');
    if(marker&&e.detail===0){
      if(dialog.open)info.querySelector('a')?.focus({preventScroll:true});
      else pins.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    }
  };
  viewport.addEventListener('wheel',e=>{
    if(!dialog.open)return;
    e.preventDefault();
    const box=viewport.getBoundingClientRect();
    zoom(Math.exp(clamp(-e.deltaY*.0015,-.72,.72)),e.clientX-box.left,e.clientY-box.top);
  },{passive:false});
  viewport.onkeydown=e=>{
    if(!dialog.open||e.target!==viewport)return;
    if(e.key==='+'||e.key==='='){e.preventDefault();zoom(1.25);return}
    if(e.key==='-'){e.preventDefault();zoom(.8);return}
    const delta={ArrowLeft:[45,0],ArrowRight:[-45,0],ArrowUp:[0,45],ArrowDown:[0,-45]}[e.key];
    if(delta){e.preventDefault();transform.x+=delta[0];transform.y+=delta[1];place()}
  };
  const observer=new ResizeObserver(()=>{
    if(viewport.clientWidth!==lastWidth||viewport.clientHeight!==lastHeight)fit();
  });
  observer.observe(viewport);
  return {update,focusFirm,disconnect:()=>observer.disconnect()};
}
