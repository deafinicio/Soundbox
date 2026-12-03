import {byId,devices} from './devices.mjs';
import {boardRoutes,renderBoardRoutes} from './xray.mjs';
import {placePanel} from './board-layout.mjs';
import {defaultCollapsed,devicePanel} from './panels.mjs';
import {cableMeter} from './meter.mjs';
import {cables,instance,key,solve,sourceEnabled} from './engine.mjs';
import {loadSavedState,replacedWires,storageKey} from './state.mjs';

const $ = id => document.getElementById(id);
const board=$('board'), wireSvg=$('wires'), viewport=$('viewport'), nodeLayer=$('nodes');
const initial=()=>({
  nodes:[instance('pod','podmic',22,68),instance('pc','laptop',22,330),instance('interface','umc',329,44),instance('video','atem',780,71),instance('hp','phones',780,650)],
  wires:[{id:'w1',a:'pod/xlr',b:'interface/mic1',type:'xlr'},{id:'w2',a:'pc/usb',b:'interface/usb',type:'usb'},{id:'w3',a:'interface/phones',b:'hp/in',type:'trs'}]
});
function load(){
  try{return loadSavedState(localStorage)??initial();}
  catch{return initial();}
}
let state=load(), resolved, selected=state.nodes.some(n=>n.id==='interface')?'interface':state.nodes[0]?.id;
let xray=false, origin=null, gesture=null, preview=null, selectedWire=null, context=null, master=null;
const mobile=matchMedia('(max-width: 820px)');
const nav=document.querySelector('.mobile-nav');
let zoom=mobile.matches?.65:window.innerWidth<1550?.85:1;
function showView(view){
  document.querySelector('.layout').dataset.view=view;
  for(const button of nav.querySelectorAll('button'))button.setAttribute('aria-pressed',button.getAttribute('aria-controls')===view);
  if(view==='work'&&resolved){resizeBoard();draw();}
}
nav.onclick=e=>{
  const button=e.target.closest('button');
  if(button)showView(button.getAttribute('aria-controls'));
};
const undo=[], voices=new Map(), portEls=new Map(), nodeEls=new Map();
const openGroups=new Set(), jackPositions=new Map();
let boxes=new Map(), dimensions=null;
const frames=new Set();
let frame=0;
function schedule(fn){
  frames.add(fn);
  if(frame)return;
  frame=requestAnimationFrame(()=>{
    frame=0;
    const operations=[...frames];
    frames.clear();
    for(const operation of operations)operation();
  });
}
const catalogCategory={
  'Джерела':'Джерела та інструменти','Інструменти':'Джерела та інструменти','Інструменти й DJ':'Джерела та інструменти',
  'Акустика':'Підсилювачі та акустика','Підсилювачі':'Підсилювачі та акустика','Моніторинг':'Підсилювачі та акустика'
};
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const unique=()=>crypto.randomUUID?.()??String(Date.now())+Math.random().toString(36).slice(2);
const status=text=>$('status').textContent=text;
let saveTimer=0, savedState;
function flushSave(){
  clearTimeout(saveTimer);saveTimer=0;
  const value=JSON.stringify(state);
  if(value===savedState)return;
  try{localStorage.setItem(storageKey,value);savedState=value;}catch{}
}
function persist(){clearTimeout(saveTimer);saveTimer=setTimeout(flushSave,300);}
window.addEventListener('pagehide',flushSave);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushSave();});
let controlEdit=null;
function record(snapshot){
  if(snapshot===JSON.stringify(state))return;
  undo.push(JSON.parse(snapshot));
  if(undo.length>40)undo.shift();
}
function remember(){controlEdit=null;undo.push(structuredClone(state));if(undo.length>40)undo.shift();}
function beginControl(el){
  if(!el.matches('input[data-ctrl],select[data-ctrl]'))return;
  if(controlEdit?.el!==el)controlEdit={el,before:JSON.stringify(state),last:0};
}
const option = (value,label) => `<option value="${esc(value)}">${esc(label)}</option>`;
$('cable').innerHTML=option('auto','Автовибір')+Object.entries(cables).map(([id,c])=>option(id,c.label)).join('');

function inventory(){
  const query=$('search').value.trim().toLowerCase();
  const groups=new Map();
  for(const device of devices){
    const group=catalogCategory[device.category]??device.category;
    if(![device.name,device.category,group].join(' ').toLowerCase().includes(query))continue;
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(device);
  }
  $('devices').innerHTML=[...groups].sort(([a],[b])=>a.localeCompare(b,'uk')).map(([group,items])=>
    `<details class="group" data-group="${esc(group)}"${query||openGroups.has(group)?' open':''}>
      <summary aria-label="${esc(group)}"><span>${esc(group)}</span><small>${items.length}</small></summary>
      <div>${items.map(d=>`<button class="device" data-add="${esc(d.id)}"><span>${esc(d.name)}</span><b aria-hidden="true">+</b></button>`).join('')}</div>
    </details>`).join('')||'<p>Приладів не знайдено.</p>';
}
const portMarkup = (node,p) => {
  const label=node.model==='umc'?p.label.replace(/^INPUT \d+ /,'').replace(/^INSERT \d+$/,'INSERT'):p.label;
  return `<button class="port ${p.format.startsWith('XLR')?'xlr':''}" data-port="${esc(key(node.id,p.id))}" title="${esc(p.label+' · '+p.format+' · '+p.signal)}" aria-label="${esc(byId[node.model].name+' · '+p.label)}"><i aria-hidden="true"></i><span>${esc(label)}<small>${esc(p.format)}</small></span></button>`;
};

function ctrlMarkup(node,c,strip=false){
  const v=node.values[c.id], label=esc(c.label);
  const short=strip?label.replace(/^(?:CH \d+|MIC \d+) · /,'').replace(/^(GAIN|PAD|INST|LEVEL) \d+$/,'$1'):label;
  if(c.fader)return `<label class="ctl fader">${short}<input type="range" min="${esc(c.min)}" max="${esc(c.max)}" value="${esc(v)}" data-ctrl="${esc(c.id)}" aria-label="${label}"><output>${esc(v)} ${esc(c.unit)}</output></label>`;
  if(c.options)return `<label class="ctl">${short}<select data-ctrl="${esc(c.id)}" aria-label="${label}">${c.options.map(o=>`<option${v===o?' selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
  if(typeof v==='boolean') return `<button class="ctl switch" data-ctrl="${esc(c.id)}" aria-pressed="${esc(v)}" aria-label="${label}"><i></i>${short}</button>`;
  const degrees=(v-c.min)/(c.max-c.min)*270-135;
  return `<label class="ctl rotary">${short}<span class="dial" style="--turn:${esc(degrees)}deg"><i></i><input type="range" min="${esc(c.min)}" max="${esc(c.max)}" value="${esc(v)}" data-ctrl="${esc(c.id)}" aria-label="${label}"></span><output>${esc(v)} ${esc(c.unit)}</output></label>`;
}
function panelMarkup(node,model,panel){
  const {strips,sections,inputFirst,bankSize}=panel;
  const ports=new Map(model.ports.map(p=>[p.id,p]));
  const controls=new Map(model.controls.map(c=>[c.id,c]));
  const group=(item,vertical)=>{
    const sockets=item.ports.map(id=>portMarkup(node,ports.get(id))).join('');
    const settings=item.controls.map(id=>ctrlMarkup(node,controls.get(id),vertical)).join('');
    const collapsed=!vertical&&(node.collapsed??defaultCollapsed(node.model)).includes(item.id);
    const sectionId=esc(node.id+'-'+item.id);
    const heading=vertical?esc(item.title):
      `<button class="section-toggle" data-section="${esc(item.id)}" aria-controls="${sectionId}" aria-expanded="${!collapsed}"><span>${esc(item.title)}</span><small class="section-count" hidden></small></button>`;
    return `<section class="panel-group ${vertical?'channel-strip':''}" data-panel="${esc(item.id)}" aria-label="${esc(item.title)}">
      <h3>${heading}</h3>
      <div id="${sectionId}" class="section-body"${collapsed?' hidden':''}>
        ${sockets?`<div class="ports">${sockets}</div>`:''}
        ${settings?`<div class="controls" style="--settings:${Math.min(4,item.controls.length)}">${settings}</div>`:''}
      </div>
    </section>`;
  };
  const rows=sections?.map(item=>group(item,false)).join('')??'';
  const bank=strips?`<div class="channel-bank" style="--channels:${Math.min(strips.length,bankSize??Infinity)}">${strips.map(item=>group(item,true)).join('')}</div>`:'';
  const blocks=rows?`<div class="panel-sections">${rows}</div>`:'';
  return inputFirst?blocks+bank:bank+blocks;
}
function renderNodes(lastPanel){
  dimensions=null;jackPositions.clear();
  portEls.clear();nodeEls.clear();
  nodeLayer.innerHTML=state.nodes.map(node=>{
    const d=byId[node.model];
    const panel=devicePanel(d);
    return `<article class="node ${d.kind}${panel.bankSize?' multibank':''}" data-node="${esc(node.id)}" data-panel-count="${panel.strips?.length??0}" style="left:${esc(node.x)}px;top:${esc(node.y)}px">
      <header class="grip"><span class="screw"></span><div><small>${esc(d.category)}</small><strong>${esc(d.name)}</strong></div><button data-inspect="${esc(node.id)}" aria-label="Деталі · ${esc(d.name)}" title="Показати рівні та опис приладу" aria-controls="detail">Деталі</button></header>
      <div class="hardware ${d.kind==='mic'||d.kind==='speaker'?'mesh':''}"><div class="face"><i></i><span>${d.kind==='mic'?'CAPSULE':d.kind==='speaker'?'MONITOR':'SIGNAL'}</span></div>
      ${panelMarkup(node,d,panel)}</div>
      ${d.sources?.length?`<div class="source-controls"><button class="source-toggle" data-source="${esc(node.id)}" aria-pressed="${esc(sourceEnabled(node))}" aria-label="Тестовий сигнал · ${esc(d.name)}"><i></i>Тестовий сигнал <span>${sourceEnabled(node)?'УВІМК.':'ВИМК.'}</span></button></div>`:''}
      <section class="node-xray" aria-label="Внутрішній тракт"></section>
      <div class="node-base"><span class="screw"></span><span class="lamp"></span><span class="screw"></span></div>
    </article>`;
  }).join('');
  nodeLayer.querySelectorAll('[data-port]').forEach(el=>portEls.set(el.dataset.port,el));
  nodeLayer.querySelectorAll('[data-node]').forEach(el=>nodeEls.set(el.dataset.node,el));
  resizeBoard(lastPanel);
}
function panelSizes(){
  return new Map([...nodeEls].map(([id,el])=>[id,{width:el.offsetWidth,height:el.offsetHeight}]));
}
function positionNodes(lastPanel){
  const dragged=gesture?.requested?gesture.node:null;
  const last=dragged??lastPanel;
  const panels=[...state.nodes].sort((a,b)=>{
    if(a.id===b.id)return 0;
    if(a.id===last)return 1;
    if(b.id===last)return -1;
    return a.y-b.y||a.x-b.x;
  });
  const occupied=[];
  const sizes=gesture?.sizes??(dimensions??=panelSizes());
  boxes=new Map();
  for(const node of panels){
    const el=nodeEls.get(node.id);
    if(!el)continue;
    const preferred=node.id===dragged?gesture.requested:node;
    const box=placePanel({...sizes.get(node.id),x:preferred.x,y:preferred.y},occupied);
    boxes.set(node.id,box);
    el.style.left=box.x+'px';
    el.style.top=box.y+'px';
    occupied.push(box);
    if(node.id===dragged){
      gesture.placed=box;
    }else if(!xray){
      node.x=box.x;
      node.y=box.y;
    }
  }
}
function resizeBoard(lastPanel){
  jackPositions.clear();
  const {clientWidth,clientHeight}=gesture?.viewportSize??viewport;
  if(!clientWidth)return;
  positionNodes(lastPanel);
  const minimumX=Math.max(mobile.matches?0:1035,clientWidth/zoom);
  const minimumY=Math.max(mobile.matches?clientHeight/zoom:700,clientHeight/zoom);
  const width=Math.max(minimumX,...[...boxes.values()].map(box=>box.x+box.width+55));
  const height=Math.max(minimumY,...[...boxes.values()].map(box=>box.y+box.height+55));
  board.style.width=width+'px';
  board.style.height=height+'px';
  board.style.transform='scale('+zoom+')';
  board.style.setProperty('--zoom',zoom);
  $('canvas-size').style.width=width*zoom+'px';
  $('canvas-size').style.height=height*zoom+'px';
  $('zoom-value').textContent=Math.round(zoom*100)+'%';
}
const point=(x,y)=>{const r=board.getBoundingClientRect();return {x:(x-r.left)/zoom,y:(y-r.top)/zoom};};
function jack(port,boardRect){
  const anchor=gesture?.anchors?.get(port);
  if(anchor){
    const box=boxes.get(anchor.node);
    return {x:box.x+anchor.x,y:box.y+anchor.y};
  }
  if(jackPositions.has(port))return jackPositions.get(port);
  boardRect??=board.getBoundingClientRect();
  const button=portEls.get(port);
  if(!button)return null;
  const collapsed=button.closest('[hidden]');
  const el=collapsed?button.closest('.panel-group').querySelector('.section-toggle'):button.querySelector('i');
  if(!el)return null;
  const r=el.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  const centerX=collapsed?r.left+r.width*.65:r.left+r.width/2;
  const location={x:(centerX-boardRect.left)/zoom,y:(r.top+r.height/2-boardRect.top)/zoom};
  jackPositions.set(port,location);
  return location;
}
function cableGeometry(a,b,offset=0){
  const pull=Math.max(40,Math.abs(b.x-a.x)*.44);
  const drop=Math.min(160,29+Math.abs(b.x-a.x)*.24)+offset;
  const direction=b.x>=a.x?1:-1;
  return {
    path:`M ${a.x} ${a.y} C ${a.x+pull*direction} ${a.y+drop}, ${b.x-pull*direction} ${b.y+drop}, ${b.x} ${b.y}`,
    x:(a.x+b.x)/2,
    y:(a.y+b.y)/2+drop*.75,
    angle:Math.atan2(b.y-a.y,b.x-a.x-pull*direction)*180/Math.PI,
    startAngle:Math.atan2(drop,pull*direction)*180/Math.PI,
    endAngle:Math.atan2(drop,-pull*direction)*180/Math.PI
  };
}
function meterStyle(level){
  if(!level)return '';
  const meter=cableMeter(level);
  return `--signal-color:${meter.color};--signal-glow:${meter.glow}px;--signal-opacity:${meter.opacity};--signal-width:${meter.width}px;`;
}
function cableFlow(w,rect){
  return w.flows.map((flow,i)=>{
    const from=jack(flow.from,rect),to=jack(flow.to,rect);
    if(!from||!to)return '';
    const g=cableGeometry(from,to,w.flows.length>1?(i===0?-10:10):0);
    const arrow='<path d="M-5 -4L2 0L-5 4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
    return `<g class="cable-flow ${w.id===selectedWire?'picked-flow':''}" style="${meterStyle(flow.level)}" data-cable="${esc(w.id)}" data-flow-from="${esc(flow.from)}" data-flow-to="${esc(flow.to)}">
      <path class="flow-track" d="${g.path}"/>
      <g class="flow-arrow" transform="translate(${g.x} ${g.y}) rotate(${g.angle})">${arrow}</g>
      <g class="flow-arrow moving">${arrow}<animateMotion dur="1.8s" repeatCount="indefinite" rotate="auto" path="${g.path}"/></g>
      <g class="flow-arrow moving">${arrow}<animateMotion begin="-0.9s" dur="1.8s" repeatCount="indefinite" rotate="auto" path="${g.path}"/></g>
    </g>`;
  }).join('');
}
function prepareBoardRoutes(){
  let changed=board.classList.contains('xray-on')!==xray;
  board.classList.toggle('xray-on',xray);
  for(const [id,el] of nodeEls){
    const tray=el.querySelector('.node-xray');
    if(!xray){if(tray.firstChild){tray.replaceChildren();changed=true;}continue;}
    const routes=boardRoutes(id,resolved);
    const markup='<h3>Внутрішній тракт</h3>'+renderBoardRoutes(id,routes,resolved,esc,(dimensions?.get(id)?.width??el.offsetWidth)-16);
    if(markup!==tray.dataset.markup||!tray.firstChild){tray.innerHTML=markup;tray.dataset.markup=markup;changed=true;}
  }
  if(changed){dimensions=null;resizeBoard();}
}
function drawRouteLinks(rect){
  const focused=!selectedWire&&nodeEls.get(selected);
  const links=[];
  if(xray&&focused){
    const tray=focused.querySelector('.node-xray').getBoundingClientRect();
    for(const stage of focused.querySelectorAll('.stage.live[data-stage-port]')){
      const rect=stage.getBoundingClientRect(),from=jack(stage.dataset.stagePort);
      if(!from||rect.left>=tray.right||rect.right<=tray.left)continue;
      const to=point(rect.left+rect.width/2,rect.top+1);
      const rail=point(tray.left+3,tray.top).x;
      links.push(`<path d="M${from.x} ${from.y} H${rail} V${to.y-4} H${to.x} V${to.y}"/>`);
    }
  }
  $('route-links').innerHTML=links.join('')+(xray?resolved.wires.map(wire=>cableFlow(wire,rect)).join(''):'');
}
let hovered=null;
function focusWires(){
  const focused=document.activeElement;
  const target=hovered??focused?.dataset.wire??focused?.dataset.port;
  const active=new Set(resolved.wires.filter(w=>[w.id,w.a,w.b].includes(target)).map(w=>w.id));
  board.classList.toggle('focus-wire',active.size>0);
  for(const el of board.querySelectorAll('[data-cable]'))el.classList.toggle('focused-wire',active.has(el.dataset.cable));
  for(const el of board.querySelectorAll('[data-reading]'))el.classList.toggle('visible',el.dataset.reading===selectedWire||el.dataset.reading===target);
}
board.addEventListener('pointerover',e=>{
  hovered=e.target.closest('[data-wire],[data-port]')?.dataset;
  hovered=hovered?.wire??hovered?.port??null;
  focusWires();
});
board.addEventListener('pointerleave',()=>{hovered=null;focusWires();});
board.addEventListener('focusin',focusWires);
board.addEventListener('focusout',()=>queueMicrotask(focusWires));
wireSvg.addEventListener('keydown',e=>{
  if(e.target.dataset.wire&&['Enter',' '].includes(e.key)){
    e.preventDefault();
    selectCable(e.target.dataset.wire);
  }
});
function drawCables(rect){
  const hits=[],front=[],plugs=[],labels=[];
  for(const wire of resolved.wires){
    const a=jack(wire.a,rect),b=jack(wire.b,rect);
    if(!a||!b)continue;
    const {path,x,y,startAngle,endAngle}=cableGeometry(a,b);
    const picked=wire.id===selectedWire?'picked':'';
    const color=cables[wire.type].color;
    const meter=cableMeter(wire.level);
    const label=(meter.overload?'⚠ ':'')+levelText(wire.level);
    const width=label.length*7+12;
    const labelY=y-12;
    labels.push(`<g class="wire-reading" data-reading="${esc(wire.id)}" transform="translate(${Math.max(width/2,x)} ${labelY})"><rect x="${-width/2}" y="-10" width="${width}" height="20" rx="4"/><text text-anchor="middle" y="4">${esc(label)}</text></g>`);
    hits.push(`<path class="hit" pathLength="100" d="${path}" data-wire="${esc(wire.id)}" role="button" tabindex="0" aria-label="${esc(portLabel(wire.a)+' ↔ '+portLabel(wire.b))}"/>`);
    front.push(`<g class="wire ${esc(wire.state)} ${picked}${wire.level>0?' metered':''}${meter.overload?' overload':''}${wire.loop?' loop':''}" style="--wire:${color};${meterStyle(wire.level)}" data-cable="${esc(wire.id)}">
      <path class="outline" d="${path}"/><path class="line" d="${path}"/>
    </g>`);
    for(const [port,point,angle] of [[wire.a,a,startAngle],[wire.b,b,endAngle]]){
      plugs.push(`<g class="cable-plug ${esc(wire.state)} ${picked}" style="--wire:${color}" data-plug-port="${esc(port)}" data-cable="${esc(wire.id)}" transform="translate(${point.x} ${point.y}) rotate(${angle})">
        <circle r="6.2"/><rect x="-1" y="-3.6" width="14" height="7.2" rx="2.5"/><path d="M4 -2.5V2.5 M7 -2.5V2.5"/>
      </g>`);
    }
    if(wire.state==='danger')plugs.push(`<circle class="fault" cx="${b.x}" cy="${b.y}" r="12"/>`);
  }
  const start=origin&&jack(origin,rect);
  if(start&&preview)front.push(`<path class="preview" d="${cableGeometry(start,preview).path}"/>`);
  const focused=wireSvg.contains(document.activeElement)?document.activeElement.dataset.wire:null;
  wireSvg.innerHTML=hits.join('');
  if(focused)[...wireSvg.querySelectorAll('.hit')].find(hit=>hit.dataset.wire===focused)?.focus({preventScroll:true});
  $('cable-front').innerHTML=front.join('');
  $('plugs').innerHTML=plugs.join('');
  $('cable-labels').innerHTML=labels.join('');
  focusWires();
}
function draw(){
  for(const el of nodeLayer.querySelectorAll('.section-count')){
    const section=el.closest('.panel-group');
    const ports=[...section.querySelectorAll('[data-port]')].map(p=>p.dataset.port);
    const count=state.wires.filter(w=>ports.includes(w.a)||ports.includes(w.b)).length;
    el.hidden=!count||el.parentElement.getAttribute('aria-expanded')==='true';
    el.textContent=count?(count===1?'1 кабель':count+' каб.'):'';
  }
  for(const [id,el] of portEls) {
    el.classList.toggle('live',resolved.level(id)>0);
    el.classList.toggle('armed',origin===id);
    el.classList.toggle('connected',state.wires.some(w=>w.a===id||w.b===id));
  }
  for(const [id,el] of nodeEls){
    el.classList.toggle('chosen',id===selected&&!selectedWire);
    el.querySelector('[data-inspect]').setAttribute('aria-pressed',id===selected&&!selectedWire);
    el.querySelector('.lamp').classList.toggle('live',[...resolved.meter].some(([p,m])=>p.startsWith(id+'/')&&m.size>0));
  }
  const rect=board.getBoundingClientRect();
  drawCables(rect);
  drawRouteLinks(rect);
  $('disconnect').disabled=!selectedWire;
  $('counts').textContent=`${state.nodes.length} приладів · ${state.wires.length} кабелів`;
}
const levelText=n=>n>0?`${(20*Math.log10(n)).toFixed(1).replace('-','−').replace('.',',')} дБ відн.`:'Тиша';
function portLabel(id){
  const match=resolved.ports.get(id);
  return match?byId[match.node.model].name+' · '+match.port.label:id;
}
function showConnections(){
  const panel=$('connections');
  const focus=panel.contains(document.activeElement)?document.activeElement.dataset.selectCable:null;
  panel.innerHTML=resolved.wires.map(w=>{
    const path=esc(portLabel(w.a)+' ↔ '+portLabel(w.b));
    return `<div class="connection"><button data-select-cable="${esc(w.id)}" aria-pressed="${w.id===selectedWire}" title="${path}">${path}</button><button class="unlink" data-unlink="${esc(w.id)}" aria-label="Від’єднати кабель: ${path}" title="Від’єднати кабель">×</button></div>`;
  }).join('')||'<p>Кабелів немає.</p>';
  if(focus)[...panel.querySelectorAll('[data-select-cable]')].find(button=>button.dataset.selectCable===focus)?.focus({preventScroll:true});
}
function inspector(){
  showConnections();
  const selectedConnection=resolved.wires.find(w=>w.id===selectedWire);
  const n=state.nodes.find(n=>n.id===selected),d=n&&byId[n.model];
  if(selectedConnection){
    const w=selectedConnection;
    $('detail').innerHTML=`<b>${esc(cables[w.type].label)}</b><p>${esc(portLabel(w.a))}<br>↔ ${esc(portLabel(w.b))}</p>${w.description?`<p>${esc(w.description)}</p>`:''}<p class="cable-reading" style="${meterStyle(w.level)}">${esc(levelText(w.level))}${w.level>=1?' · Перевантаження':''}</p><button id="remove-wire">Від’єднати кабель</button>`;
  }else if(d){
    $('detail').innerHTML=`<b>${esc(d.name)}</b><p>${esc(d.notes)}</p>${d.url?`<a href="${esc(d.url)}" target="_blank" rel="noopener">Посібник виробника ↗</a>`:''}
      <p><button id="remove-node">Прибрати прилад</button></p>
      <div class="levels">${d.ports.filter(p=>resolved.level(key(n.id,p.id))>0).map(p=>`<div><span>${esc(p.label)}</span><output>${esc(levelText(resolved.level(key(n.id,p.id))))}</output></div>`).join('')||'На гніздах тиша.'}</div>`;
  }else $('detail').textContent='Вибери прилад або кабель.';
  const findings=resolved.wires.filter(w=>w.description).map(w=>`<button class="finding ${esc(w.state)}" data-diag="${esc(w.id)}">${esc(w.description)}</button>`);
  if(resolved.wires.some(w=>w.level>=1))findings.push('<p class="finding warn">Перевантаження сигналу в умовній шкалі симулятора.</p>');
  if(resolved.feedback.length)findings.push('<p class="finding danger">Замкнений сигнальний маршрут. Петля позначена, її повтори заглушені.</p>');
  $('diagnostics').innerHTML=findings.join('')||'<p>Проблем у поточній комутації не виявлено.</p>';
}

let inspectorAt=0, inspectorTimer=0;
function renderInspector(){
  clearTimeout(inspectorTimer);inspectorTimer=0;
  inspectorAt=performance.now();
  inspector();
}
function scheduleInspector(){
  if(inspectorTimer)return;
  inspectorTimer=setTimeout(renderInspector,Math.max(0,100-(performance.now()-inspectorAt)));
}
function refresh(){
  if(xray)prepareBoardRoutes();
  draw();
  scheduleInspector();
  updateAudio();
}
function update(rebuild=false,interactive=false){
  if(rebuild)renderNodes();
  resolved=solve(state.nodes,state.wires);
  if(interactive)schedule(refresh);
  else{
    refresh();
    renderInspector();
  }
  persist();
}
function change(fn,rebuild=true){
  controlEdit=null;
  const before=JSON.stringify(state);
  fn();
  update(rebuild);
  record(before);
}
function addDevice(model){
  if(!byId[model])return;
  if(mobile.matches)showView('work');
  change(()=>{
    selected=unique();
    selectedWire=null;
    const x=Math.round(viewport.scrollLeft/zoom)+28;
    const y=Math.round(viewport.scrollTop/zoom)+25;
    const node=instance(selected,model,x,y,false);
    state.nodes.push(node);
    renderNodes(selected);
    const el=nodeEls.get(selected);
    node.x=el.offsetLeft;
    node.y=el.offsetTop;
    viewport.scrollLeft=Math.max(viewport.scrollLeft,el.offsetLeft*zoom-28);
    viewport.scrollTop=Math.max(viewport.scrollTop,el.offsetTop*zoom-25);
  },false);
  status(byId[model].name+' додано.'+(byId[model].sources?.length?' Увімкни тестовий сигнал на модулі.':''));
}
function chooseCable(a,b){
  const manually=$('cable').value;
  if(manually!=='auto')return manually;
  const ports=[resolved.ports.get(a)?.port,resolved.ports.get(b)?.port];
  if(ports.every(p=>p?.signal==='speaker'&&p.format==='TS'))return 'speakerJack';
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
  const replaced=replacedWires(state.wires,a,b,type);
  const previous=replaced.map(w=>portLabel(w.a)+' ↔ '+portLabel(w.b));
  change(()=>{
    selectedWire=unique();
    state.wires=state.wires.filter(w=>!replaced.includes(w));
    state.wires.push({id:selectedWire,a,b,type});
  },false);
  const result=resolved.wires.find(w=>w.id===selectedWire);
  if(previous.length){
    const message=previous.length===1?'Замінено кабель: ':'Замінено кабелів: '+previous.length+'. Перший — ';
    status(message+previous[0]+'. ↶ повертає попередній стан.');
  }else status(result.description??'Кабель під’єднано.');
}
function releaseVoice(voice,now){
  const {osc,gain}=voice;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(0,now,.02);
  osc.addEventListener('ended',()=>{osc.disconnect();gain.disconnect();},{once:true});
  osc.stop(now+.1);
}
function updateAudio(){
  if(!context)return;
  const sinks=resolved.monitors.has(selected)?[resolved.monitors.get(selected)]:[...resolved.monitors.values()];
  const mix=new Map();
  for(const sink of sinks)for(const [id,v] of resolved.meter.get(sink)??[])mix.set(id,Math.max(v,mix.get(id)??0));
  const active=new Set(resolved.seeds.map(s=>s.id));
  for(const [id,voice] of voices)if(!active.has(id)){releaseVoice(voice,context.currentTime);voices.delete(id);}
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
    const closing=context, now=closing.currentTime;
    master.gain.setTargetAtTime(0,now,.02);
    for(const voice of voices.values())releaseVoice(voice,now);
    context=null;master=null;voices.clear();
    $('audio').setAttribute('aria-pressed','false');
    status('Прослуховування вимкнено. Сигнали на полотні продовжують надходити.');
    setTimeout(()=>{closing.close().catch(()=>{});},100);
    return;
  }
  let opening,timeout;
  try{
    opening=new AudioContext();
    const compressor=opening.createDynamicsCompressor();
    for(const [name,value] of Object.entries({threshold:-18,knee:6,ratio:12,attack:.003,release:.25})){
      compressor[name].value=value;
    }
    context=opening;
    master=context.createGain();master.gain.value=0;
    master.connect(compressor).connect(context.destination);
    await Promise.race([
      context.resume(),
      new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Audio device unavailable')),2200);})
    ]);
    if(context!==opening)return;
    master.gain.setTargetAtTime(.35,context.currentTime,.02);
    $('audio').setAttribute('aria-pressed','true');updateAudio();
    status('Прослуховування увімкнено. Подай сигнал на навушники, колонку або ATEM.');
  }catch{
    if(opening&&opening.state!=='closed')opening.close().catch(()=>{});
    if(context===opening||!opening){
      context=null;master=null;voices.clear();
      status('Браузер не зміг увімкнути тестовий звук.');
    }
  } finally {clearTimeout(timeout);}
});
function setZoom(value,x=viewport.clientWidth/2,y=viewport.clientHeight/2,anchor){
  const at=anchor??{x:(viewport.scrollLeft+x)/zoom,y:(viewport.scrollTop+y)/zoom};
  zoom=Math.max(.45,Math.min(1.5,value));
  dimensions=null;
  resizeBoard();
  viewport.scrollLeft=at.x*zoom-x;
  viewport.scrollTop=at.y*zoom-y;
  draw();
}
for(const [id,offset] of [['zoom-in',.1],['zoom-out',-.1]]) $(id).onclick=()=>setZoom(zoom+offset);

let pinch=null;
function touchPair(touches){
  const [a,b]=touches;
  const rect=viewport.getBoundingClientRect();
  return {x:(a.clientX+b.clientX)/2-rect.left,y:(a.clientY+b.clientY)/2-rect.top,
    distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
}
viewport.addEventListener('touchstart',e=>{
  if(e.touches.length!==2)return;
  if(e.cancelable)e.preventDefault();
  gesture=null;origin=null;preview=null;
  const {x,y,distance}=touchPair(e.touches);
  pinch={scale:zoom,distance:Math.max(1,distance),at:{x:(viewport.scrollLeft+x)/zoom,y:(viewport.scrollTop+y)/zoom}};
},{passive:false});
viewport.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length!==2)return;
  if(e.cancelable)e.preventDefault();
  const {x,y,distance}=touchPair(e.touches);
  setZoom(pinch.scale*distance/pinch.distance,x,y,pinch.at);
},{passive:false});
for(const event of ['touchend','touchcancel'])viewport.addEventListener(event,()=>{pinch=null;});

$('search').addEventListener('input',inventory);
$('devices').addEventListener('click',e=>{
  const group=e.target.closest('summary')?.parentElement;
  if(!group||$('search').value.trim())return;
  if(group.open)openGroups.delete(group.dataset.group);
  else openGroups.add(group.dataset.group);
});
$('devices').onclick=e=>{const button=e.target.closest('[data-add]');if(button)addDevice(button.dataset.add);};
$('xray').onclick=()=>{
  xray=!xray;
  $('xray').setAttribute('aria-pressed',xray);
  prepareBoardRoutes();
  draw();
  status(xray?'Рентген · стрілки показують напрямок сигналу. Тьмяні лінії в модулі — сигнал не проходить.':'Рентген вимкнено.');
};
$('back').onclick=()=>{
  if(!undo.length)return;
  controlEdit=null;state=undo.pop();selectedWire=null;origin=null;preview=null;update(true);status('Останню дію скасовано.');
};
$('reset').onclick=()=>{
  change(()=>{state={nodes:[],wires:[]};selected=null;selectedWire=null;origin=null;preview=null;});
  status('Полотно порожнє. Додай обладнання з каталогу або скасуй очищення.');
};
$('detail').onclick=e=>{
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
board.addEventListener('click',e=>{
  const direct=e.target.dataset.wire;
  if(direct){selectCable(direct);return;}
  if(e.target.closest('button,input,select,label,.grip')||origin)return;
  const {x,y}=point(e.clientX,e.clientY);
  const cursor=wireSvg.createSVGPoint();
  cursor.x=x;
  cursor.y=y;
  const hit=[...wireSvg.querySelectorAll('.hit')].reverse().find(path=>path.isPointInStroke(cursor));
  if(hit)selectCable(hit.dataset.wire);
});
function applyControl(el,interactive=false){
  const node=state.nodes.find(n=>n.id===el.closest('[data-node]').dataset.node);
  const id=el.dataset.ctrl,c=byId[node.model].controls.find(c=>c.id===id);
  selected=node.id;selectedWire=null;
  if(el.tagName==='BUTTON'){
    node.values[id]=!node.values[id];el.setAttribute('aria-pressed',node.values[id]);
  }else if(el.tagName==='SELECT'){
    node.values[id]=el.value;
  }else{
    const v=Number(el.value);node.values[id]=v;
    if(!c.fader)el.parentElement.style.setProperty('--turn',((v-c.min)/(c.max-c.min)*270-135)+'deg');
    el.closest('label').querySelector('output').textContent=v+' '+c.unit;
  }
  update(false,interactive);
}
nodeLayer.onclick=e=>{
  const section=e.target.closest('[data-section]');
  if(section){
    const node=state.nodes.find(n=>n.id===section.closest('[data-node]').dataset.node);
    const {section:id}=section.dataset;
    change(()=>{
      const collapsed=new Set(node.collapsed??defaultCollapsed(node.model));
      if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id);
      node.collapsed=[...collapsed];
      section.setAttribute('aria-expanded',!collapsed.has(id));
      document.getElementById(section.getAttribute('aria-controls')).hidden=collapsed.has(id);
      dimensions=null;resizeBoard(node.id);
    },false);
    return;
  }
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
  if(inspect){
    selected=inspect.dataset.inspect;
    selectedWire=null;
    draw();
    inspector();
    updateAudio();
    if(mobile.matches)showView('inspector');
    const heading=$('inspector-title');
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'nearest',inline:'nearest'});
    status('Інспектор · '+byId[state.nodes.find(n=>n.id===selected).model].name);
    return;
  }
  if(e.detail===0){
    const target=e.target.closest('[data-port]')?.dataset.port;
    if(target){if(origin&&origin!==target)connect(origin,target);else{origin=target;draw();status('Вибери друге гніздо.');}}
  }
};
nodeLayer.addEventListener('focusin',e=>beginControl(e.target));
nodeLayer.addEventListener('focusout',e=>{if(e.target===controlEdit?.el)controlEdit=null;});
nodeLayer.addEventListener('input',e=>{
  const el=e.target;
  if(!el.matches('input[data-ctrl],select[data-ctrl]'))return;
  beginControl(el);
  const now=performance.now();
  const before=!controlEdit.last?controlEdit.before:JSON.stringify(state);
  const first=!controlEdit.last||now-controlEdit.last>=500;
  applyControl(el,true);
  if(before===JSON.stringify(state))return;
  if(first)record(before);
  controlEdit.last=now;
});
nodeLayer.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  const item=e.target.closest('[data-node]');
  if(!item)return;
  if(e.target.matches('input[type="range"],select')){beginControl(e.target);return;}
  const port=e.target.closest('[data-port]')?.dataset.port;
  const grip=e.target.closest('.grip');
  if(port||grip&&!e.target.closest('button')){
    gesture={id:e.pointerId,from:port,prev:origin,x:e.clientX,y:e.clientY,node:item.dataset.node,moved:false,
      sizes:port?null:panelSizes(),viewportSize:port?null:{clientWidth:viewport.clientWidth,clientHeight:viewport.clientHeight}
    };
    if(port){origin=port;preview=point(e.clientX,e.clientY);draw();}
    e.preventDefault();board.setPointerCapture(e.pointerId);
  }
});
function moveGesture(){
  if(!gesture?.moved)return;
  if(gesture.from){
    preview=point(gesture.cursor.x,gesture.cursor.y);
    drawCables();
  }else{
    resizeBoard();
    drawCables();
    if(xray)drawRouteLinks();
  }
}
board.addEventListener('pointermove',e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(!gesture.moved&&Math.hypot(dx,dy)<5)return;
  if(!gesture.moved){
    gesture.moved=true;
    if(!gesture.from){
      gesture.start=boxes.get(gesture.node);
      gesture.anchors=new Map();
      const rect=board.getBoundingClientRect();
      for(const {a,b} of resolved.wires)for(const id of [a,b]){
        const node=resolved.ports.get(id).node.id;
        const box=boxes.get(node), location=jack(id,rect);
        if(location)gesture.anchors.set(id,{node,x:location.x-box.x,y:location.y-box.y});
      }
    }
  }
  if(gesture.from)gesture.cursor={x:e.clientX,y:e.clientY};
  else gesture.requested={x:gesture.start.x+dx/zoom,y:gesture.start.y+dy/zoom};
  schedule(moveGesture);
});
board.addEventListener('pointerup',e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  if(gesture.requested)resizeBoard();
  const g=gesture;gesture=null;preview=null;
  const target=document.elementsFromPoint(e.clientX,e.clientY).map(el=>el.closest('[data-port]')).find(Boolean)?.dataset.port;
  if(g.from){
    if(g.moved&&target&&target!==g.from)connect(g.from,target);
    else if(!g.moved&&g.prev&&g.prev!==g.from)connect(g.prev,g.from);
    else{origin=g.moved||g.prev===g.from?null:g.from;draw();status(origin?'Вибери друге гніздо.':'З’єднання скасовано.');}
  }else{
    if(g.placed){
      const node=state.nodes.find(n=>n.id===g.node);
      if(node.x!==g.placed.x||node.y!==g.placed.y){
        remember();
        node.x=g.placed.x;
        node.y=g.placed.y;
      }
      resizeBoard();
    }
    selected=g.node;selectedWire=null;draw();inspector();updateAudio();persist();
  }
});
board.addEventListener('pointercancel',()=>{
  gesture=null;origin=null;preview=null;resizeBoard();draw();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    origin=null;preview=null;
    if(selectedWire){selectedWire=null;inspector();}
    draw();
  }
  if(e.key==='Delete'&&selectedWire&&!e.target.closest('input,select,textarea,[contenteditable]')){
    e.preventDefault();
    disconnect(selectedWire);
  }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input:not([type=range]),textarea,[contenteditable]')){e.preventDefault();$('back').click();}
});
nodeLayer.addEventListener('scroll',()=>{jackPositions.clear();schedule(draw);},true);
function resizeAndDraw(){dimensions=null;resizeBoard();draw();}
window.addEventListener('resize',()=>schedule(resizeAndDraw));
inventory();update(true);
