'use strict';
const emblemKinds={
  folder:[['folder','Папка'],['firm','Завод / Цех'],['equipment','Технологическая линия'],['home','Участок / Мастерская']],
  asset:[['fan','Вентилятор / Дымосос'],['pump','Насос'],['motor','Электродвигатель'],['gear','Редуктор'],['compressor','Компрессор'],['equipment','Универсальный агрегат']]
};
const emblemColors=[['','По умолчанию'],['blue','Синий'],['green','Зелёный'],['amber','Янтарный'],['purple','Фиолетовый']];
function emblemIcon(entity,kind) {
  if(emblemKinds[kind].some(([key])=>key===entity?.emblem?.icon))return entity.emblem.icon;
  return kind==='folder'?'folder':machineIconName(entity?.type||entity?.name||'');
}
function emblemClass(entity) {
  const color=entity?.emblem?.color;
  return color&&emblemColors.some(([key])=>key===color)?'emblem-'+color:'';
}
function emblemValue(v,kind) {
  return {
    icon:emblemKinds[kind].some(([key])=>key===v.emblemIcon)?v.emblemIcon:'',
    color:emblemColors.some(([key])=>key===v.emblemColor)?v.emblemColor:''
  };
}
function emblemPicker(entity,kind) {
  const fallback=emblemIcon({...entity,emblem:null},kind);
  return '<details class="emblem-picker" data-emblem="'+kind+'" data-fallback="'+fallback+'"><summary class="button" aria-label="Выбрать эмблему" title="Выбрать эмблему"><span data-emblem-preview>'+uiIcon(emblemIcon(entity,kind),emblemClass(entity))+'</span>'+(kind==='asset'?'Эмблема':'')+'</summary><div class="emblem-gallery stack"><input type="hidden" name="emblemIcon" value="'+esc(entity?.emblem?.icon||'')+'"><input type="hidden" name="emblemColor" value="'+esc(entity?.emblem?.color||'')+'"><input type="search" aria-label="Поиск значка" placeholder="Поиск значка" data-emblem-search><div class="emblem-options">'+emblemKinds[kind].map(([key,label])=>'<button type="button" data-emblem-option="'+key+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+uiIcon(key)+'</button>').join('')+'</div><label class="label">Цвет эмблемы<select data-emblem-color>'+emblemColors.map(([key,label])=>option(key,label,entity?.emblem?.color||'')).join('')+'</select></label><button type="button" data-emblem-reset>Стандартная эмблема</button></div></details>';
}
function bindEmblemPickers(root) {
  root.querySelectorAll('[data-emblem]').forEach(picker=>{
    const icon=picker.querySelector('[name=emblemIcon]'),color=picker.querySelector('[name=emblemColor]'),chooser=picker.querySelector('[data-emblem-color]');
    const buttons=[...picker.querySelectorAll('[data-emblem-option]')];
    function paint() {
      const draft={emblem:emblemValue({emblemIcon:icon.value,emblemColor:color.value},picker.dataset.emblem)};
      picker.querySelector('[data-emblem-preview]').innerHTML=uiIcon(draft.emblem.icon||picker.dataset.fallback,emblemClass(draft));
      chooser.value=draft.emblem.color;
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.emblemOption===draft.emblem.icon)));
    }
    function change() {
      paint();
      icon.dispatchEvent(new Event('input',{bubbles:true}));
    }
    buttons.forEach(b=>b.onclick=()=>{icon.value=b.dataset.emblemOption;change()});
    chooser.onchange=()=>{color.value=chooser.value;change()};
    picker.querySelector('[data-emblem-reset]').onclick=()=>{icon.value=color.value='';change()};
    picker.querySelector('[data-emblem-search]').oninput=e=>{
      e.stopPropagation();
      const q=e.target.value.trim().toLocaleLowerCase();
      buttons.forEach(b=>b.hidden=!b.getAttribute('aria-label').toLocaleLowerCase().includes(q));
    };
    paint();
  });
}
