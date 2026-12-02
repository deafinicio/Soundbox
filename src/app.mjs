import {byId,devices} from './devices.mjs';
import {renderXray} from './xray.mjs';
import {catalog} from './catalog.mjs';
import {cables,instance,key,solve,sourceEnabled} from './engine.mjs';

const $ = id => document.getElementById(id);
const board=$('board'), wireSvg=$('wires'), viewport=$('viewport'), nodeLayer=$('nodes');
const initial=()=>({
  nodes:[instance('pod','podmic',35,87),instance('pc','laptop',35,350),instance('interface','umc',302,44),instance('video','atem',705,71),instance('hp','phones',705,523)],
  wires:[{id:'w1',a:'pod/xlr',b:'interface/mic1',type:'xlr'},{id:'w2',a:'pc/usb',b:'interface/usb',type:'usb'},{id:'w3',a:'interface/phones',b:'hp/in',type:'trs'}]
});
const storageKey='soundbox-patch-1';
function load(){
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey));
    if(saved?.nodes.every(n=>byId[n.model])&&Array.isArray(saved.wires)) return saved;
  }catch{}
  return initial();
}
let state=load(), resolved, selected=state.nodes.some(n=>n.id==='interface')?'interface':state.nodes[0]?.id;
let xray=false, catalogMode=false, origin=null, gesture=null, preview=null, selectedWire=null, context=null, master=null;
let zoom=window.innerWidth>=1000&&window.innerWidth<1550 ? .85 : 1;
const undo=[], voices=new Map(), portEls=new Map(), nodeEls=new Map();
const openGroups=new Set();
const catalogCategory={
  'Джерела':'Джерела та інструменти','Інструменти':'Джерела та інструменти','Інструменти й DJ':'Джерела та інструменти',
  'Акустика':'Підсилювачі та акустика','Підсилювачі':'Підсилювачі та акустика','Моніторинг':'Підсилювачі та акустика'
};
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const unique=()=>crypto.randomUUID?.()??String(Date.now())+Math.random().toString(36).slice(2);
const status=text=>$('status').textContent=text;
const persist=()=>{try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}};
const remember=()=>{undo.push(structuredClone(state));if(undo.length>40)undo.shift();};
const option = (value,label) => `<option value="${esc(value)}">${esc(label)}</option>`;
$('cable').innerHTML=option('auto','Автовибір')+Object.entries(cables).map(([id,c])=>option(id,c.label)).join('');

function inventory(){
  const query=$('search').value.trim().toLowerCase();
  const groups=new Map();
  for(const device of catalogMode?[...devices,...catalog]:devices){
    const group=catalogCategory[device.category]??device.category;
    if(![device.name,device.category,group].join(' ').toLowerCase().includes(query))continue;
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(device);
  }
  $('devices').innerHTML=[...groups].sort(([a],[b])=>a.localeCompare(b,'uk')).map(([group,items])=>
    `<details class="group" data-group="${esc(group)}"${query||openGroups.has(group)?' open':''}>
      <summary aria-label="${esc(group)}"><span>${esc(group)}</span><small>${items.length}</small></summary>
      <div>${items.map(d=>d.id&&byId[d.id]
        ? `<button class="device" data-add="${d.id}"><span>${esc(d.name)}</span><b aria-hidden="true">+</b></button>`
        : `<a class="device indexed" href="${esc(d.url)}" target="_blank" rel="noopener"><span>${esc(d.name)}<small>Джерело виробника</small></span><b aria-hidden="true">↗</b></a>`).join('')}</div>
    </details>`).join('')||'<p>Приладів не знайдено.</p>';
}
const portMarkup = (node,p) => `<button class="port ${p.format.startsWith('XLR')?'xlr':''}" data-port="${key(node.id,p.id)}" title="${esc(p.label+' · '+p.format+' · '+p.signal)}" aria-label="${esc(byId[node.model].name+' · '+p.label)}"><i aria-hidden="true"></i><span>${esc(p.label)}<small>${esc(p.format)}</small></span></button>`;

function ctrlMarkup(node,c){
  const v=node.values[c.id], label=esc(c.label);
  if(c.options)return `<label class="ctl">${label}<select data-ctrl="${c.id}">${c.options.map(o=>`<option${v===o?' selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
  if(typeof v==='boolean') return `<button class="ctl switch" data-ctrl="${c.id}" aria-pressed="${v}"><i></i>${label}</button>`;
  const degrees=(v-c.min)/(c.max-c.min)*270-135;
  return `<label class="ctl rotary">${label}<span class="dial" style="--turn:${degrees}deg"><i></i><input type="range" min="${c.min}" max="${c.max}" value="${v}" data-ctrl="${c.id}" aria-label="${label}"></span><output>${v} ${c.unit}</output></label>`;
}
function renderNodes(){
  portEls.clear();nodeEls.clear();
  nodeLayer.innerHTML=state.nodes.map(node=>{
    const d=byId[node.model];
    return `<article class="node ${d.kind}" data-node="${node.id}" style="left:${node.x}px;top:${node.y}px">
      <header class="grip"><span class="screw"></span><div><small>${esc(d.category)}</small><strong>${esc(d.name)}</strong></div><button data-inspect="${node.id}" aria-label="Інспектор приладу" title="Інспектор приладу">◉</button></header>
      <div class="hardware ${d.kind==='mic'||d.kind==='speaker'?'mesh':''}"><div class="face"><i></i><span>${d.kind==='mic'?'CAPSULE':d.kind==='speaker'?'MONITOR':'SIGNAL'}</span></div>
      <div class="ports">${d.ports.map(p=>portMarkup(node,p)).join('')}</div></div>
      ${d.sources?.length?`<div class="source-controls"><button class="source-toggle" data-source="${node.id}" aria-pressed="${sourceEnabled(node)}" aria-label="Тестовий сигнал · ${esc(d.name)}"><i></i>Тестовий сигнал <span>${sourceEnabled(node)?'УВІМК.':'ВИМК.'}</span></button></div>`:''}
      ${d.controls.length?`<div class="controls">${d.controls.map(c=>ctrlMarkup(node,c)).join('')}</div>`:''}
      <div class="node-base"><span class="screw"></span><span class="lamp"></span><span class="screw"></span></div>
    </article>`;
  }).join('');
  nodeLayer.querySelectorAll('[data-port]').forEach(el=>portEls.set(el.dataset.port,el));
  nodeLayer.querySelectorAll('[data-node]').forEach(el=>nodeEls.set(el.dataset.node,el));
  resizeBoard();
}
function resizeBoard(){
  const minimumX=Math.max(1035,viewport.clientWidth/zoom);
  const minimumY=Math.max(700,viewport.clientHeight/zoom);
  board.style.width=Math.max(minimumX,...state.nodes.map(n=>n.x+(nodeEls.get(n.id)?.offsetWidth||290)+55))+'px';
  board.style.height=Math.max(minimumY,...state.nodes.map(n=>n.y+(nodeEls.get(n.id)?.offsetHeight||180)+55))+'px';
  board.style.transform='scale('+zoom+')';
  $('canvas-size').style.width=board.offsetWidth*zoom+'px';
  $('canvas-size').style.height=board.offsetHeight*zoom+'px';
  $('zoom-value').textContent=Math.round(zoom*100)+'%';
}
const point=(x,y)=>{const r=board.getBoundingClientRect();return {x:(x-r.left)/zoom,y:(y-r.top)/zoom};};
function jack(port){
  const el=portEls.get(port)?.querySelector('i');
  if(!el)return null;
  const r=el.getBoundingClientRect();
  return point(r.left+r.width/2,r.top+r.height/2);
}
function curve(a,b){
  const pull=Math.max(40,Math.abs(b.x-a.x)*.44);
  const drop=Math.min(160,29+Math.abs(b.x-a.x)*.24);
  const direction=b.x>=a.x?1:-1;
  return `M ${a.x} ${a.y} C ${a.x+pull*direction} ${a.y+drop}, ${b.x-pull*direction} ${b.y+drop}, ${b.x} ${b.y}`;
}
function draw(){
  for(const [id,el] of portEls) {
    el.classList.toggle('live',resolved.level(id)>0);
    el.classList.toggle('armed',origin===id);
    el.classList.toggle('connected',state.wires.some(w=>w.a===id||w.b===id));
  }
  for(const [id,el] of nodeEls){
    el.classList.toggle('chosen',id===selected);
    el.querySelector('.lamp').classList.toggle('live',[...resolved.meter].some(([p,m])=>p.startsWith(id+'/')&&m.size>0));
  }
  const lines = resolved.wires.map(w=>{
    const a=jack(w.a),b=jack(w.b);
    if(!a||!b)return '';
    const path=curve(a,b);
    return `<g class="wire ${w.state} ${w.id===selectedWire?'picked':''}" style="--wire:${cables[w.type].color}"><path class="outline" d="${path}"/><path class="line" d="${path}"/><path class="hit" pathLength="100" d="${path}" data-wire="${w.id}"/>${w.state==='danger'?`<circle class="fault" cx="${b.x}" cy="${b.y}" r="12"/>`:''}</g>`;
  }).join('');
  const a=origin&&jack(origin);
  wireSvg.innerHTML=lines+(a&&preview?`<path class="preview" d="${curve(a,preview)}"/>`:'');
  $('disconnect').disabled=!selectedWire;
  $('counts').textContent=`${state.nodes.length} приладів · ${state.wires.length} кабелів`;
}
const levelText=n=>n>0?`${(20*Math.log10(n)).toFixed(1)} дБ відн.`:'Тиша';
function portLabel(id){
  const match=resolved.ports.get(id);
  return match?byId[match.node.model].name+' · '+match.port.label:id;
}
function showConnections(){
  const panel=$('connections');
  const focus=panel.contains(document.activeElement)?document.activeElement.dataset.selectCable:null;
  panel.innerHTML=resolved.wires.map(w=>{
    const path=esc(portLabel(w.a)+' ↔ '+portLabel(w.b));
    return `<div class="connection"><button data-select-cable="${w.id}" aria-pressed="${w.id===selectedWire}" title="${path}">${path}</button><button class="unlink" data-unlink="${w.id}" aria-label="Від’єднати кабель: ${path}" title="Від’єднати кабель">×</button></div>`;
  }).join('')||'<p>Кабелів немає.</p>';
  if(focus)[...panel.querySelectorAll('[data-select-cable]')].find(button=>button.dataset.selectCable===focus)?.focus({preventScroll:true});
}
function inspector(){
  showConnections();
  const expanded=$('detail').querySelector('details')?.open;
  const scroll=$('detail').querySelector('.xray-map');
  const x=scroll?.scrollLeft??0,y=scroll?.scrollTop??0;
  const selectedConnection=resolved.wires.find(w=>w.id===selectedWire);
  const n=state.nodes.find(n=>n.id===selected),d=n&&byId[n.model];
  if(selectedConnection){
    const w=selectedConnection;
    $('detail').innerHTML=`<b>${esc(cables[w.type].label)}</b><p>${esc(portLabel(w.a))}<br>↔ ${esc(portLabel(w.b))}</p><p>${esc(w.description??levelText(w.level))}</p><button id="remove-wire">Від’єднати кабель</button>`;
  }else if(d){
    const incoming=resolved.edges.filter(e=>e.node===n.id);
    const names=new Map(d.ports.map(p=>[key(n.id,p.id),p.label]));
    const readable=id=>names.get(id)??id.slice(id.indexOf('/')+1).replace('capture:','USB REC ').replace('play:','USB PB ').replace('pre','PRE ').replace('mix','MIX ');
    $('detail').innerHTML=`<b>${esc(d.name)}</b><p>${esc(d.notes)}</p>${d.url?`<a href="${esc(d.url)}" target="_blank" rel="noopener">Посібник виробника ↗</a>`:''}
      <p><button id="remove-node">Прибрати прилад</button></p>
      ${xray?`<div class="scope-header"><h3>Рентген</h3><button id="expand-xray">Розгорнути</button></div>${renderXray(incoming, resolved.level, readable, esc)}<details><summary>Показати всі відгалуження</summary><div class="trace">${incoming.map(e=>`<div class="${e.gain>0&&resolved.level(e.from)>0?'live':''}"><b>${esc(readable(e.from))} → ${esc(readable(e.to))}</b><small>${esc(e.label)} · ${esc(e.gain>0?levelText(resolved.level(e.from)*e.gain):'закрито')}</small></div>`).join('')}</div></details>`
      :`<div class="levels">${d.ports.filter(p=>resolved.level(key(n.id,p.id))>0).map(p=>`<div><span>${esc(p.label)}</span><output>${levelText(resolved.level(key(n.id,p.id)))}</output></div>`).join('')||'На гніздах тиша.'}</div>`}`;
  }else $('detail').textContent='Вибери прилад або кабель.';
  const map=$('detail').querySelector('.xray-map');
  if(map){map.scrollLeft=x;map.scrollTop=y;$('detail').querySelector('details').open=Boolean(expanded);}
  const findings=resolved.wires.filter(w=>w.description).map(w=>`<button class="finding ${w.state}" data-diag="${w.id}">${esc(w.description)}</button>`);
  if(resolved.wires.some(w=>w.level>=1))findings.push('<p class="finding warn">Можливе перевантаження в умовній шкалі.</p>');
  if(resolved.feedback.length)findings.push('<p class="finding danger">Замкнений сигнальний маршрут. Петля позначена, її повтори заглушені.</p>');
  $('diagnostics').innerHTML=findings.join('')||'<p>Проблем у поточній комутації не виявлено.</p>';
}

function update(rebuild=false){
  if(rebuild)renderNodes();
  resolved=solve(state.nodes,state.wires);draw();inspector();updateAudio();persist();
}
function change(fn,rebuild=true){remember();fn();update(rebuild);}
function addDevice(model){
  if(!byId[model])return;
  const x=Math.round(viewport.scrollLeft/zoom+50+(state.nodes.length%3)*105);
  const y=Math.round(viewport.scrollTop/zoom+45+Math.min(state.nodes.length,5)*45);
  change(()=>{selected=unique();selectedWire=null;state.nodes.push(instance(selected,model,x,y,false));});
  status(byId[model].name+' додано.'+(byId[model].sources?.length?' Увімкни тестовий сигнал на модулі.':''));
}
function chooseCable(a,b){
  const manually=$('cable').value;
  if(manually!=='auto')return manually;
  const ports=[resolved.ports.get(a)?.port,resolved.ports.get(b)?.port];
  for(const [id,c] of Object.entries(cables)){
    if(!c.ends||id==='speakerJack')continue;
    const match=(p,f)=>p&&(p.format===f||p.alt===f);
    if((match(ports[0],c.ends[0])&&match(ports[1],c.ends[1]))||(match(ports[1],c.ends[0])&&match(ports[0],c.ends[1])))return id;
  }
  return 'patch';
}
function connect(a,b){
  origin=null;preview=null;
  if(a===b){draw();return;}
  const type=chooseCable(a,b);
  if(state.wires.some(w=>(w.a===a&&w.b===b)||(w.a===b&&w.b===a))){status('Між цими гніздами вже є кабель.');draw();return;}
  change(()=>{
    selectedWire=unique();
    // Physical sockets hold one plug. The abstract jumper can explore an additional connection.
    if(type!=='patch')state.wires=state.wires.filter(w=>w.type==='patch'||![w.a,w.b].some(p=>p===a||p===b));
    state.wires.push({id:selectedWire,a,b,type});
  },false);
  const result=resolved.wires.find(w=>w.id===selectedWire);
  status(result.description??'Кабель під’єднано.');
}
function updateAudio(){
  if(!context)return;
  const sinks=resolved.monitors.has(selected)?[resolved.monitors.get(selected)]:[...resolved.monitors.values()];
  const mix=new Map();
  for(const sink of sinks)for(const [id,v] of resolved.meter.get(sink)??[])mix.set(id,Math.max(v,mix.get(id)??0));
  const active=new Set(resolved.seeds.map(s=>s.id));
  for(const [id,voice] of voices)if(!active.has(id)){voice.osc.stop();voices.delete(id);}
  for(const s of resolved.seeds){
    if(!voices.has(s.id)){
      const osc=context.createOscillator(), gain=context.createGain();
      osc.frequency.value=s.frequency;gain.gain.value=0;osc.connect(gain).connect(master);osc.start();
      voices.set(s.id,{osc,gain});
    }
    const target=Math.min(mix.get(s.id)??0,1)*.11/Math.max(1,mix.size);
    voices.get(s.id).gain.gain.setTargetAtTime(target,context.currentTime,.03);
  }
}
$('audio').addEventListener('click',async()=>{
  if(context){
    const closing=context;context=null;voices.clear();await closing.close();
    $('audio').setAttribute('aria-pressed','false');status('Прослуховування вимкнено. Сигнали на полотні продовжують надходити.');return;
  }
  try{
    context=new AudioContext();master=context.createGain();master.gain.value=.35;master.connect(context.destination);await context.resume();
    $('audio').setAttribute('aria-pressed','true');updateAudio();status('Прослуховування увімкнено. Подай сигнал на навушники, колонку або ATEM.');
  }catch{context=null;voices.clear();status('Браузер не зміг увімкнути тестовий звук.');}
});
for(const [id,offset] of [['zoom-in',.1],['zoom-out',-.1]]) $(id).onclick=()=>{
  zoom=Math.max(.45,Math.min(1.5,zoom+offset));resizeBoard();draw();
};
$('search').addEventListener('input',inventory);
for(const [id,mode] of [['ready',false],['catalog',true]])$(id).onclick=()=>{
  catalogMode=mode;$('ready').setAttribute('aria-pressed',!mode);$('catalog').setAttribute('aria-pressed',mode);inventory();
};
$('devices').addEventListener('click',e=>{
  const group=e.target.closest('summary')?.parentElement;
  if(!group||$('search').value.trim())return;
  if(group.open)openGroups.delete(group.dataset.group);
  else openGroups.add(group.dataset.group);
});
$('devices').onclick=e=>{const button=e.target.closest('[data-add]');if(button)addDevice(button.dataset.add);};
$('xray').onclick=()=>{xray=!xray;selectedWire=null;$('xray').setAttribute('aria-pressed',xray);draw();inspector();};
$('back').onclick=()=>{
  if(!undo.length)return;
  state=undo.pop();selectedWire=null;origin=null;preview=null;update(true);status('Останню дію скасовано.');
};
$('reset').onclick=()=>{
  change(()=>{state={nodes:[],wires:[]};selected=null;selectedWire=null;origin=null;preview=null;});
  status('Полотно порожнє. Додай обладнання з каталогу або скасуй очищення.');
};
$('detail').onclick=e=>{
  if(e.target.id==='expand-xray'){
    $('xray-title').textContent='Рентген · '+byId[state.nodes.find(n=>n.id===selected).model].name;
    const graph=$('detail').querySelector('.xray-map');
    $('xray-full').replaceChildren(...(graph?[graph.cloneNode(true)]:[]));
    $('xray-dialog').showModal();
  }
  if(e.target.id==='remove-wire')disconnect(selectedWire);
  if(e.target.id==='remove-node'){
    change(()=>{state.nodes=state.nodes.filter(n=>n.id!==selected);state.wires=state.wires.filter(w=>![w.a,w.b].some(p=>p.startsWith(selected+'/')));selected=null;});
    status('Прилад прибрано.');
  }
};
function selectCable(id){
  selectedWire=id;
  draw();
  inspector();
  status('Кабель вибрано. Натисни «Від’єднати кабель» або Delete.');
}
function disconnect(id){
  if(!id||!state.wires.some(w=>w.id===id))return;
  change(()=>{
    state.wires=state.wires.filter(w=>w.id!==id);
    if(selectedWire===id)selectedWire=null;
  },false);
  status('Кабель від’єднано. ↶ повертає останню дію.');
}
$('disconnect').onclick=()=>disconnect(selectedWire);
$('connections').onclick=e=>{
  const unlink=e.target.closest('[data-unlink]');
  const pick=e.target.closest('[data-select-cable]');
  if(unlink)disconnect(unlink.dataset.unlink);
  if(pick)selectCable(pick.dataset.selectCable);
};
$('diagnostics').onclick=e=>{const id=e.target.closest('[data-diag]')?.dataset.diag;if(id)selectCable(id);};
wireSvg.onclick=e=>{const id=e.target.dataset.wire;if(id)selectCable(id);};
function applyControl(el){
  const node=state.nodes.find(n=>n.id===el.closest('[data-node]').dataset.node);
  const id=el.dataset.ctrl,c=byId[node.model].controls.find(c=>c.id===id);
  selected=node.id;selectedWire=null;
  if(el.tagName==='BUTTON'){
    node.values[id]=!node.values[id];el.setAttribute('aria-pressed',node.values[id]);
  }else if(el.tagName==='SELECT'){
    node.values[id]=el.value;
  }else{
    const v=Number(el.value);node.values[id]=v;
    el.parentElement.style.setProperty('--turn',((v-c.min)/(c.max-c.min)*270-135)+'deg');
    el.closest('label').querySelector('output').textContent=v+' '+c.unit;
  }
  update();
}
nodeLayer.onclick=e=>{
  const source=e.target.closest('[data-source]');
  if(source){
    const node=state.nodes.find(n=>n.id===source.dataset.source);
    remember();
    node.sourceOn=!sourceEnabled(node);
    source.setAttribute('aria-pressed',node.sourceOn);
    source.querySelector('span').textContent=node.sourceOn?'УВІМК.':'ВИМК.';
    update();
    status(byId[node.model].name+' · тестовий сигнал '+(node.sourceOn?'увімкнено.':'вимкнено.'));
    return;
  }
  const control=e.target.closest('button[data-ctrl]');
  if(control){remember();applyControl(control);return;}
  const inspect=e.target.closest('[data-inspect]');
  if(inspect){selected=inspect.dataset.inspect;selectedWire=null;draw();inspector();updateAudio();return;}
  if(e.detail===0){
    const target=e.target.closest('[data-port]')?.dataset.port;
    if(target){if(origin&&origin!==target)connect(origin,target);else{origin=target;draw();status('Вибери друге гніздо.');}}
  }
};
nodeLayer.addEventListener('input',e=>{if(e.target.dataset.ctrl)applyControl(e.target);});
nodeLayer.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  const item=e.target.closest('[data-node]');
  if(!item)return;
  if(e.target.matches('input[type="range"],select')){remember();return;}
  const port=e.target.closest('[data-port]')?.dataset.port;
  const grip=e.target.closest('.grip');
  if(port||grip&&!e.target.closest('button')){
    gesture={id:e.pointerId,from:port,prev:origin,x:e.clientX,y:e.clientY,node:item.dataset.node,moved:false};
    if(port){origin=port;preview=point(e.clientX,e.clientY);draw();}
    e.preventDefault();board.setPointerCapture(e.pointerId);
  }
});
board.addEventListener('pointermove',e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(!gesture.moved&&Math.hypot(dx,dy)<5)return;
  if(!gesture.moved){
    gesture.moved=true;
    if(!gesture.from){remember();const n=state.nodes.find(n=>n.id===gesture.node);gesture.start={x:n.x,y:n.y};}
  }
  if(gesture.from)preview=point(e.clientX,e.clientY);
  else{
    const n=state.nodes.find(n=>n.id===gesture.node);
    n.x=Math.max(8,gesture.start.x+dx/zoom);n.y=Math.max(8,gesture.start.y+dy/zoom);
    const el=nodeEls.get(n.id);el.style.left=n.x+'px';el.style.top=n.y+'px';resizeBoard();
  }
  draw();
});
board.addEventListener('pointerup',e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const g=gesture;gesture=null;preview=null;
  const target=document.elementsFromPoint(e.clientX,e.clientY).map(el=>el.closest('[data-port]')).find(Boolean)?.dataset.port;
  if(g.from){
    if(g.moved&&target&&target!==g.from)connect(g.from,target);
    else if(!g.moved&&g.prev&&g.prev!==g.from)connect(g.prev,g.from);
    else{origin=g.moved||g.prev===g.from?null:g.from;draw();status(origin?'Вибери друге гніздо.':'З’єднання скасовано.');}
  }else{selected=g.node;selectedWire=null;draw();inspector();updateAudio();persist();}
});
board.addEventListener('pointercancel',()=>{gesture=null;origin=null;preview=null;draw();persist();});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    origin=null;preview=null;
    if(selectedWire){selectedWire=null;inspector();}
    draw();
  }
  if(e.key==='Delete'&&selectedWire&&!$('xray-dialog').open&&!e.target.closest('input,select,textarea,[contenteditable]')){
    e.preventDefault();
    disconnect(selectedWire);
  }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,select')){e.preventDefault();$('back').click();}
});
window.addEventListener('resize',()=>{resizeBoard();draw();});
inventory();update(true);
