'use strict';
const parameters = {A:['Ускорение','м/с²'],V:['Виброскорость','мм/с'],S:['Перемещение','мкм'],Hz:['Частотное поле','Гц']};
const axes=['X','Y','Z'];
const axisColors=['#48bded','#f4b35c','#c99cf4'];
const amplitudes={A:2.8,V:4.3,S:33,Hz:40};
const chosenParameters=new Set(['V','A']);
const durations=[['10','10 минут назад'],['30','30 минут назад'],['120','2 часа назад'],['360','6 часов назад'],['1440','1 день назад'],['4320','3 дня назад'],['custom','Ручной ввод']];
let range={from:'120',to:'now',start:'',end:''};
function sample(p,k,ms) {
  const seed=p.id.split('').reduce((n,c)=>n+c.charCodeAt(0),0);
  const factor=k==='V'?({alarm:2,warn:1.35}[p.state]||.55):1;
  return axes.map((_,i)=>Number((amplitudes[k]*factor*(.67+i*.12+Math.sin(ms/930000+seed+i)*.13+Math.sin(ms/173000+seed-i)*.06)).toFixed(2)));
}
function latestValues(f,p) {
  if(!p.history||['missing','error'].includes(pointState(f,p))) return null;
  return Object.fromEntries(Object.keys(parameters).map(k=>[k,sample(p,k,p.measured)]));
}
function pointPage(f,a,p,tab) {
  const charts=tab==='charts';
  return '<div class="row spread"><div class="row"><h2>'+esc(p.name)+'</h2>'+badge(pointState(f,p))+'</div>'+(f.role>=1?link('Настройки точки',assetRoute(f,a,'settings','points',p.id),'button'):'')+'</div><div class="row tabs">'+link('Данные',assetRoute(f,a,'point',p.id),charts?'button':'button active')+link('Графики',assetRoute(f,a,'point',p.id,'charts'),charts?'button active':'button')+'</div>'+(charts?chartPage(p):pointData(f,p));
}
function pointData(f,p) {
  const data=latestValues(f,p);
  const device=f.devices.find(d=>d.id===assignment(f,p.id)?.sid);
  return '<section class="panel stack"><h2>Последнее измерение</h2><p class="notice">Синтетический пакет · частотное поле условное.</p><div class="row"><span>Измерение · '+(data?fmt(p.measured):'—')+'</span><span>Приём · '+(data?fmt(p.measured+2000):'—')+'</span></div>'+table(['Ось',...Object.entries(parameters).map(([k,[,u]])=>k+' · '+u)],axes.map((x,i)=>cells('<span style="color:'+axisColors[i]+'">'+x+'</span>',...Object.keys(parameters).map(k=>data?.[k][i]??'—'))).join(''),'compact')+'<div class="row"><span>Температура · '+(data?'34 °C':'—')+'</span><span>Батарея · '+(data?'87 %':'—')+'</span><span>Alarm · —</span></div><details><summary>Связь и пакет</summary><div class="stack detail-body"><p>Датчик · '+esc(device?.name||'—')+'</p><p>Шлюз · '+esc(data?f.devices.find(d=>d.type==='gateway')?.name||'—':'—')+'</p><p>RSSI · '+(data?'−78 dBm':'—')+' · SNR '+(data?'7 dB':'—')+'</p><p>HEX · '+(data?'<code>00 D0 00 01</code>':'—')+'</p><p>Декодировано в демо · '+(data?'<code>'+esc(JSON.stringify(data))+'</code>':'—')+'</p></div></details></section>';
}
function chartPage(p) {
  return '<section class="panel stack"><p class="notice">Синтетические ряды. Наведите курсор или коснитесь графика, чтобы сверить значения.</p><div class="range-controls"><label for="from-select">От:</label><select id="from-select">'+durations.map(([v,n])=>option(v,n,range.from)).join('')+'</select><input id="from-custom" type="datetime-local" aria-label="Начало диапазона" value="'+esc(range.start)+'" '+(range.from==='custom'?'':'hidden')+'><label for="to-select">До:</label><select id="to-select">'+option('now','Сейчас',range.to)+option('custom','Ручной ввод',range.to)+'</select><input id="to-custom" type="datetime-local" aria-label="Конец диапазона" value="'+esc(range.end)+'" '+(range.to==='custom'?'':'hidden')+'></div><p id="range-error" class="danger" role="alert"></p><div class="row" id="parameters">'+Object.entries(parameters).map(([k,[name]])=>'<button type="button" data-param="'+k+'" '+(!p.history?'disabled':'')+'>'+name+'</button>').join('')+'</div></section><div id="charts" class="stack"></div>';
}
function bindCharts(f,p) {
  const from=document.querySelector('#from-select'), to=document.querySelector('#to-select');
  const startInput=document.querySelector('#from-custom'), endInput=document.querySelector('#to-custom');
  const output=document.querySelector('#charts');
  const error=document.querySelector('#range-error');
  const buttons=[...document.querySelectorAll('[data-param]')];
  let ratio=null;
  let activePeriod=[];
  function updateCursor() {
    const [start,end]=activePeriod;
    const time=ratio===null?end:start+(end-start)*ratio;
    const separate=new Date(start).toDateString()!==new Date(end).toDateString();
    output.querySelectorAll('.chart').forEach(card=>{
      const bar=card.querySelector('.chart-cursor'), stamp=card.querySelector('.chart-stamp');
      const x=ratio===null?0:ratio*100;
      bar.hidden=stamp.hidden=ratio===null;
      bar.style.left=x+'%';
      stamp.style.left='clamp(35px, '+x+'%, calc(100% - 35px))';
      const dt=new Date(time), values=sample(p,card.dataset.chart,time);
      stamp.innerHTML=(separate?dt.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'})+'<br>':'')+dt.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
      card.querySelectorAll('[data-axis]').forEach((span,i)=>{span.textContent=axes[i]+' · '+values[i]});
    });
  }
  function draw() {
    const now=Date.now();
    const end=range.to==='custom'?new Date(range.end).getTime():now;
    const start=range.from==='custom'?new Date(range.start).getTime():end-Number(range.from)*60000;
    const valid=Number.isFinite(start)&&Number.isFinite(end)&&start<end&&end<=now;
    const available=valid&&p.history&&end>=p.measured-7*86400000&&start<=p.measured;
    error.textContent=valid?'':'Укажите начало и конец диапазона в прошлом. Начало должно быть раньше конца.';
    activePeriod=[start,end];
    buttons.forEach(b=>{b.disabled=!available;b.classList.toggle('active',chosenParameters.has(b.dataset.param));b.setAttribute('aria-pressed',chosenParameters.has(b.dataset.param))});
    if(!available||!chosenParameters.size){output.innerHTML=empty(available?'Выберите параметр.':'Для выбранного периода нет демонстрационных измерений.');return}
    output.innerHTML=[...chosenParameters].map(k=>{
      const [name,unit]=parameters[k];
      const samples=Array.from({length:97},(_,i)=>sample(p,k,start+(end-start)*i/96));
      const ymax=Math.ceil(Math.max(...samples.flat())*1.15);
      const lines=axes.map((_,i)=>'<polyline fill="none" stroke="'+axisColors[i]+'" stroke-width="2" vector-effect="non-scaling-stroke" points="'+samples.map((s,x)=>(x/96*720)+','+(128-s[i]/ymax*120)).join(' ')+'"/>').join('');
      return '<section class="panel chart stack" data-chart="'+k+'"><h2>'+name+' · '+unit+'</h2><div class="chart-body"><div class="chart-scale"><span>'+ymax+'</span><span>'+Math.round(ymax/2)+'</span><span>0</span></div><div class="plot" tabindex="0" aria-label="'+name+'. Стрелки перемещают курсор."><svg viewBox="0 0 720 128" preserveAspectRatio="none" aria-hidden="true">'+lines+'</svg><div class="chart-cursor" hidden></div><div class="chart-stamp" hidden></div></div></div><div class="row spread"><small>'+fmt(start)+'</small><small>'+fmt(end)+'</small></div><div class="row">'+axes.map((_,i)=>'<span data-axis style="color:'+axisColors[i]+'"></span>').join('')+'</div></section>';
    }).join('');
    output.querySelectorAll('.plot').forEach(plot=>{
      plot.onpointermove=e=>{const box=plot.getBoundingClientRect();ratio=Math.max(0,Math.min(1,(e.clientX-box.left)/box.width));updateCursor()};
      plot.onpointerdown=plot.onpointermove;
      plot.onpointerleave=e=>{if(e.pointerType==='mouse'){ratio=null;updateCursor()}};
      plot.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();ratio=Math.max(0,Math.min(1,(ratio??.5)+(e.key==='ArrowLeft'?-.025:.025)));updateCursor()};
    });
    updateCursor();
  }
  function change() {
    range={from:from.value,to:to.value,start:startInput.value,end:endInput.value};
    startInput.hidden=range.from!=='custom';endInput.hidden=range.to!=='custom';
    ratio=null;draw();
  }
  [from,to,startInput,endInput].forEach(el=>el.onchange=change);
  buttons.forEach(b=>b.onclick=()=>{const k=b.dataset.param;if(chosenParameters.has(k))chosenParameters.delete(k);else chosenParameters.add(k);draw()});
  draw();
  const timer=setInterval(()=>{if(range.to==='now'&&!document.hidden)draw()},30000);
  return ()=>clearInterval(timer);
}
