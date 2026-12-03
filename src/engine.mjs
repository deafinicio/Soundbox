import {byId, parameters} from './devices.mjs';

export const cables = {
  xlr:{label:'XLR · F ↔ M',ends:['XLR-M','XLR-F'],color:'#9bd7a8'},
  trs:{label:'Jack 6,3 мм · TRS',ends:['TRS','TRS'],color:'#e2b470'},
  ts:{label:'Jack 6,3 мм · TS',ends:['TS','TS'],color:'#f3cf77'},
  rca:{label:'RCA',ends:['RCA','RCA'],color:'#ef867a'},
  usb:{label:'USB-A ↔ USB-B',ends:['USB-A','USB-B'],color:'#9cc1f1'},
  usbAc:{label:'USB-A ↔ USB-C',ends:['USB-A','USB-C'],color:'#9cc1f1'},
  usbC:{label:'USB-C ↔ USB-C',ends:['USB-C','USB-C'],color:'#9cc1f1'},
  optical:{label:'Оптичний TOSLINK',ends:['TOSLINK','TOSLINK'],color:'#b18fe8'},
  ether:{label:'EtherCON / RJ45',ends:['RJ45','RJ45'],color:'#8ebff0'},
  aux:{label:'Mini-jack 3,5 мм · TRS',ends:['3.5 TRS','3.5 TRS'],color:'#cdacec'},
  aux63:{label:'Jack 6,3 ↔ 3,5 мм · TRS',ends:['TRS','3.5 TRS'],color:'#cdacec'},
  xlrtrs:{label:'XLR-F ↔ TRS',ends:['XLR-M','TRS'],color:'#b6d4a1'},
  trsx:{label:'TRS ↔ XLR-M',ends:['TRS','XLR-F'],color:'#b6d4a1'},
  speakon:{label:'speakON · 1+/1−',ends:['speakON','speakON'],color:'#e4885d'},
  speakerJack:{label:'Акустичний Jack · TS',ends:['TS','TS'],color:'#f0966d'},
  din:{label:'MIDI DIN · 5 pin',ends:['DIN','DIN'],color:'#bdd9d4'},
  hdmi:{label:'HDMI',ends:['HDMI','HDMI'],color:'#b6c3dc'},
  patch:{label:'Довільна перемичка · умовно',ends:null,color:'#e488a6'}
};
const analog = new Set(['mic','line','instrument','phones','speaker']);
export const key = (node, port) => node + '/' + port;
export const instance = (id, model, x, y, sourceOn = true) => ({id,model,x,y,sourceOn,values:parameters(byId[model])});
export const sourceEnabled = node => node.sourceOn ?? (node.model === 'tone' ? node.values.on ?? true : true);
const strength = map => Math.hypot(...(map?.values()??[]));
const compare=(a,b)=>a<b?-1:a>b?1:0;
const edgeOrder=(a,b)=>compare(a.wire??'',b.wire??'')||compare(a.label,b.label)||compare(a.to,b.to);

function cutLoops(vertices,outgoing){
  const blocked=new Set(), loops=[], loopWires=new Set(), signatures=new Set();
  function register(cycle){
    const wires=[...new Set(cycle.flatMap(edge=>edge.wire?[edge.wire]:[]))].sort(compare);
    const nodes=[...new Set(cycle.map(edge=>edge.from.split('/')[0]))].sort(compare);
    const signature=JSON.stringify([wires,nodes]);
    if(!signatures.has(signature)){signatures.add(signature);loops.push({wires,nodes});}
    for(const wire of wires)loopWires.add(wire);
  }
  function firstCycle(){
    const done=new Set();
    for(const root of vertices){
      if(done.has(root))continue;
      const stack=[{vertex:root,next:0}];
      const visiting=new Map([[root,0]]);
      while(stack.length){
        const top=stack.at(-1), edge=outgoing.get(top.vertex)?.[top.next++];
        if(!edge){done.add(top.vertex);visiting.delete(top.vertex);stack.pop();continue;}
        if(blocked.has(edge)||done.has(edge.to))continue;
        if(visiting.has(edge.to)){
          return [...stack.slice(visiting.get(edge.to)+1).map(entry=>entry.incoming),edge];
        }
        visiting.set(edge.to,stack.length);
        stack.push({vertex:edge.to,next:0,incoming:edge});
      }
    }
  }
  let cycle;
  while((cycle=firstCycle())){
    register(cycle);
    const cable=cycle.filter(edge=>edge.wire).sort(edgeOrder)[0];
    blocked.add(cable??cycle.at(-1));
  }
  // A cable sharing an already cut branch can still belong to another loop.
  if(blocked.size)for(const vertex of vertices)for(const edge of outgoing.get(vertex)??[]){
    if(!edge.wire||loopWires.has(edge.wire))continue;
    const previous=new Map([[edge.to,null]]), queue=[edge.to];
    for(let i=0;i<queue.length&&!previous.has(edge.from);i++){
      for(const next of outgoing.get(queue[i])??[]){
        if(previous.has(next.to))continue;
        previous.set(next.to,next);queue.push(next.to);
      }
    }
    if(!previous.has(edge.from))continue;
    const cycle=[edge];
    for(let step=previous.get(edge.from);step;step=previous.get(step.from))cycle.push(step);
    register(cycle);
  }
  return {blocked,loops,loopWires};
}
const resultText = {
  incompatible:'Штекер не підходить до гнізда.',
  inputs:'Два входи. Джерело сигналу відсутнє.',
  outputs:'Два виходи. Можливий конфлікт вихідних каскадів.',
  unsupported:'Цей тип передачі ще не змодельовано.',
  device:'Цей порт потребує підтримуваного хоста або маршруту.',
  danger:'Вихід потужності на сигнальному вході. Можливе пошкодження.',
  phantom:'Постійна напруга на виході джерела. Ризик залежить від електроніки та розпайки.',
  speaker:'Для пасивної колонки потрібен вихід підсилювача.',
  mismatch:'Рівень або тип сигналу відрізняється від режиму входу.'
};

function physical(a,b,cable) {
  if (!cable.ends) return true;
  const matches = (p,f) => p.format===f||p.alt===f;
  const [first, second] = cable.ends;
  return (matches(a,first)&&matches(b,second))||(matches(a,second)&&matches(b,first));
}
function classify(a,b,cable) {
  if (!a || !b || !cable) return {code:'incompatible'};
  if (!physical(a.port,b.port,cable)) return {code:'incompatible'};
  const host=a.port.host?a:b.port.host?b:null;
  const device=host===a?b:a;
  if(host&&device.port.usbAudio)return {code:'usb',host,device};
  if(host&&device.port.midiDevice)return {code:'midiUsb',host,device};
  if (a.port.direction==='in'&&b.port.direction==='in') return {code:'inputs'};
  if (a.port.direction==='out'&&b.port.direction==='out') return {code:'outputs'};
  if(a.port.streamRole&&b.port.streamRole&&a.port.streamRole===b.port.streamRole)return {code:'device'};
  if(a.port.signal===b.port.signal&&a.port.channels&&b.port.channels)return {code:'stream'};
  if(a.port.signal==='midi'&&b.port.signal==='midi')return {code:'midi'};
  if (!analog.has(a.port.signal)||!analog.has(b.port.signal)) return {code:'unsupported'};
  const [source,target] = a.port.direction==='out'?[a,b]:[b,a];
  if (source.port.signal==='speaker'&&target.port.signal!=='speaker') return {code:'danger'};
  if (source.port.signal!=='speaker'&&target.port.signal==='speaker') return {code:'speaker'};
  const suppliesPhantom = target.port.phantom==='phantom'&&target.node.values[target.port.phantomControl??'phantom'];
  const phantom = suppliesPhantom&&cable===cables.xlr;
  const risk = suppliesPhantom&&
    (cable===cables.trsx||!cable.ends||(phantom&&!source.port.phantom));
  if (risk) return {code:'phantom'};
  const targetType = target.port.mode?.startsWith('inst')&&target.node.values[target.port.mode]?'instrument':
    target.port.mode?.startsWith('line')&&!target.node.values[target.port.mode]?'mic':target.port.signal;
  const mismatch = (source.port.signal==='line'&&targetType==='mic')||
    (source.port.signal==='mic'&&targetType==='line')||
    (source.port.signal==='instrument'&&targetType==='line');
  return {code:mismatch?'mismatch':'analog',source,target,phantom};
}

export function solve(nodes,wires) {
  const wireOrder=wires;
  nodes=[...nodes].sort((a,b)=>compare(a.id,b.id));
  wires=[...wires].sort((a,b)=>compare(a.id,b.id));
  const ports=new Map(), edges=[], wireResults=new Map(), seeds=[], power=new Map(), connected=new Map(), meter=new Map(), monitors=new Map();
  const add=(from,to,gain,label,meta={})=>edges.push({from,to,gain,label,...meta});
  for(const node of nodes) {
    power.set(node.id,new Set());
    connected.set(node.id,new Set());
    for(const port of byId[node.model].ports) ports.set(key(node.id,port.id),{node,port});
  }
  for(const wire of wires) {
    const a=ports.get(wire.a), b=ports.get(wire.b);
    const result=classify(a,b,cables[wire.type]);

    if (result.code==='usb') {
      const {host,device}=result;
      const {playback,capture}=device.port.usbAudio;
      const upstream={wire:wire.id,ports:[key(host.node.id,host.port.id),key(device.node.id,device.port.id)]};
      const downstream={...upstream,ports:[...upstream.ports].reverse()};
      for(let n=1;n<=Math.min(4,playback);n++){
        add(key(host.node.id,'usbplay:'+n),key(device.node.id,'play:'+n),1,'USB Playback '+n,upstream);
      }
      for(let n=1;n<=Math.min(4,capture);n++){
        add(key(device.node.id,'capture:'+n),key(host.node.id,'record:'+n),1,'USB Record '+n,downstream);
      }
    }
    if(result.code==='midiUsb'){
      const {host,device}=result;
      add(key(device.node.id,'midiUsb'),key(host.node.id,'midiInstrument'),1,'USB MIDI',
        {wire:wire.id,ports:[key(device.node.id,device.port.id),key(host.node.id,host.port.id)]});
    }
    if(result.code==='stream'||result.code==='midi'){
      for(const [from,to] of [[a,b],[b,a]]){
        if(from.port.direction==='in'||to.port.direction==='out')continue;
        const start=key(from.node.id,from.port.id),end=key(to.node.id,to.port.id);
        const meta={wire:wire.id,ports:[start,end]};
        if(result.code==='midi')add(start,end,1,'MIDI',meta);
        else for(let n=1;n<=Math.min(from.port.channels,to.port.channels);n++){
          add(start+(from.port.direction==='both'?':tx:':':')+n,end+(to.port.direction==='both'?':rx:':':')+n,1,from.port.signal.toUpperCase()+' '+n,meta);
        }
      }
    }
    for(const endpoint of [a,b]){
      if(result.code!=='incompatible'&&endpoint)connected.get(endpoint.node.id).add(endpoint.port.id);
    }
    if (result.source) {
      const {source,target,phantom}=result;
      const from=key(source.node.id,source.port.id),to=key(target.node.id,target.port.id);
      if (phantom) power.get(source.node.id).add(source.port.id);
      const gain=result.code==='mismatch'&&source.port.signal==='instrument' ? .56 : 1;
      add(from,to,gain,'Кабель '+cables[wire.type].label,{wire:wire.id,ports:[from,to]});
    }
    wireResults.set(wire,{...wire,code:result.code,description:resultText[result.code]});
  }
  for(const node of nodes) {
    const model=byId[node.model];
    for(const e of model.routes(node.values,power.get(node.id),connected.get(node.id))) {
      const endpoint=model.ports.find(p=>p.id===e.to);
      const powered=endpoint?.phantom!=='required'||power.get(node.id).has(e.to);
      add(key(node.id,e.from),key(node.id,e.to),powered?e.gain:0,e.label,{node:node.id});
    }
    for(const s of model.sources??[]) {
      if (sourceEnabled(node)&&(!s.enabled||node.values[s.enabled])) seeds.push({...s,id:key(node.id,s.at),at:key(node.id,s.at)});
    }
    if(model.listen) monitors.set(node.id,key(node.id,model.listen));
  }

  const outgoing=new Map(), vertices=new Set();
  for(const edge of edges) {
    vertices.add(edge.from); vertices.add(edge.to);
    if(edge.gain<=0) continue;
    if(!outgoing.has(edge.from)) outgoing.set(edge.from,[]);
    outgoing.get(edge.from).push(edge);
  }
  const sortedVertices=[...vertices].sort(compare);
  for(const list of outgoing.values())list.sort(edgeOrder);
  const {blocked,loops,loopWires}=cutLoops(sortedVertices,outgoing);
  const indegree=new Map(sortedVertices.map(v=>[v,0]));
  for(const e of edges) if(e.gain>0&&!blocked.has(e)) indegree.set(e.to,indegree.get(e.to)+1);
  const order=sortedVertices.filter(v=>indegree.get(v)===0);
  function at(v) {
    if(!meter.has(v)) meter.set(v,new Map());
    return meter.get(v);
  }
  for(const s of seeds) at(s.at).set(s.id,s.level);
  const transfers=new Map();
  const wireFlows=new Map();
  for(const vertex of order) {
    for(const edge of outgoing.get(vertex)??[]) {
      if(blocked.has(edge)) continue;
      let power=0;
      for(const [id,value] of at(vertex)) {
        const contribution=value*edge.gain;
        power+=contribution**2;
        at(edge.to).set(id,Math.min(32,(at(edge.to).get(id)??0)+contribution));
      }
      const level=Math.sqrt(power);
      if(level>0){
        transfers.set(edge,level);
        if(edge.wire){
          let flows=wireFlows.get(edge.wire);
          if(!flows)wireFlows.set(edge.wire,flows=[]);
          const [from,to]=edge.ports;
          const existing=flows.find(flow=>flow.from===from);
          // For USB, parallel channels retain separate levels. Show the loudest one.
          if(existing)existing.level=Math.max(existing.level,level);
          else flows.push({from,to,level});
        }
      }
      indegree.set(edge.to,indegree.get(edge.to)-1);
      if(!indegree.get(edge.to)) order.push(edge.to);
    }
  }
  return {
    edges,ports,meter,seeds,monitors,transfers,
    level:id=>strength(meter.get(id)), feedback:[...blocked],loops,
    wires:wireOrder.map(wire=>{
      const w=wireResults.get(wire);
      const good=['analog','usb','mismatch','stream','midi','midiUsb'].includes(w.code);
      const shorted=w.code==='danger';
      const flows=wireFlows.get(w.id)??[];
      const level=Math.max(0,...flows.map(flow=>flow.level));
      const loop=loopWires.has(w.id);
      const description=loop?[w.description,'Замкнений сигнальний маршрут.'].filter(Boolean).join(' '):w.description;
      return {...w,flows,level,loop,description,state:shorted?'danger':good?(loop||w.code==='mismatch'||level>=1?'warn':level>0?'signal':'idle'):'error'};
    })
  };
}
