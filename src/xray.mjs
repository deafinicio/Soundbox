const stageNames={
  capsule:'Капсуль',osc:'Генератор',pickup:'Звукознімач',module:'Звуковий модуль',
  stage:'Вхідний каскад',listen:'Прослуховування',bus:'PROGRAM',busL:'Шина L',busR:'Шина R',
  'usb-in':'USB · прийом','usb-out':'USB · передача'
};
const numberedStages={
  pre:'Преамп',mix:'MIX',amp:'Підсилювач',source:'Плеєр',tx:'Трансформатор',
  tap:'Після MUTE',fade:'Фейдер',capture:'АЦП → USB',play:'USB Playback',
  usbplay:'Канал USB',record:'USB Record'
};

export function boardRoutes(deviceId, solved){
  const prefix=deviceId+'/';
  const routes=[];
  for(const edge of solved.edges){
    const level=solved.transfers.get(edge)??0;
    if(edge.node===deviceId&&(level>0||solved.level(edge.from)>0)){
      routes.push({from:edge.from,to:edge.to,label:edge.label,live:level>0});
    }
    if(!level||!edge.ports||!edge.label.startsWith('USB '))continue;
    const [fromPort,toPort]=edge.ports;
    if(edge.from.startsWith(prefix))routes.push({from:edge.from,to:prefix+'usb-out',label:edge.label,live:true,port:fromPort});
    if(edge.to.startsWith(prefix))routes.push({from:prefix+'usb-in',to:edge.to,label:edge.label,live:true,port:toPort});
  }
  return routes;
}

export function renderBoardRoutes(deviceId, routes, solved, esc, width){
  if(!routes.length)return '<p class="no-flow">На тракті тиша</p>';
  const ports=new Map(routes.filter(r=>r.port).map(r=>[r.from.endsWith('/usb-in')?r.from:r.to,r.port]));
  const endpoints=[...new Set(routes.flatMap(({from,to})=>[from,to]))];
  const ranks=new Map(endpoints.map(id=>[id,0]));
  for(let i=1;i<endpoints.length;i++){
    let changed=false;
    for(const {from,to} of routes){
      const rank=ranks.get(from)+1;
      if(rank>ranks.get(to)&&rank<endpoints.length){ranks.set(to,rank);changed=true;}
    }
    if(!changed)break;
  }
  const columns=new Map();
  for(const id of endpoints){
    const rank=ranks.get(id);
    if(!columns.has(rank))columns.set(rank,[]);
    columns.get(rank).push(id);
  }
  const active=new Set(routes.filter(r=>r.live).flatMap(r=>[r.from,r.to]));
  const locations=new Map();
  const slots=Math.max(1,Math.floor(width/120));
  const step=width/slots;
  const box=Math.min(128,step-9);
  let top=7;
  for(const [,items] of [...columns].sort(([a],[b])=>a-b)){
    const count=Math.min(slots,items.length);
    items.forEach((id,i)=>{
      const row=Math.floor(i/slots),remainder=Math.min(count,items.length-row*slots);
      locations.set(id,{x:(width-remainder*step)/2+(i%slots)*step+(step-box)/2,y:top+row*25});
    });
    top+=Math.ceil(items.length/slots)*25+15;
  }
  const edges=routes.map(r=>{
    const a=locations.get(r.from),b=locations.get(r.to);
    const ax=a.x+box/2,bx=b.x+box/2,from=a.y+18,to=b.y-3,mid=(from+to)/2;
    return `<path class="stage-edge ${r.live?'live':'stopped'}" d="M${ax} ${from} C${ax} ${mid} ${bx} ${mid} ${bx} ${to}" marker-end="url(#${r.live?'live':'stopped'}-${esc(deviceId)})"><title>${esc(r.label)}${r.live?'':' · сигнал не проходить'}</title></path>`;
  }).join('');
  const stages=[...locations].map(([id,p])=>{
    const port=solved.ports.get(id)?.port;
    const stage=id.slice(id.indexOf('/')+1);
    const [,base,channel]=stage.match(/^([a-z]+):?(\d+)$/)??[];
    const name=port?.label??stageNames[stage]??(numberedStages[base]?`${numberedStages[base]} ${channel}`:stage);
    const physical=port?id:ports.get(id);
    return `<g class="stage ${active.has(id)?'live':'stopped'}" ${physical?`data-stage-port="${esc(physical)}"`:''}><title>${esc(name)}</title><rect x="${p.x}" y="${p.y}" width="${box}" height="18" rx="4"/><text x="${p.x+5}" y="${p.y+12}">${esc(name.length>17?name.slice(0,16)+'…':name)}</text></g>`;
  }).join('');
  return `<svg class="stage-graph" role="img" aria-label="Внутрішні маршрути сигналу" viewBox="0 0 ${width} ${top-14}" width="${width}" height="${top-14}"><defs>
    <marker id="live-${esc(deviceId)}" viewBox="0 0 7 7" refX="5" refY="3.5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1L6 3.5L1 6" fill="none" stroke="#c3ed9b"/></marker>
    <marker id="stopped-${esc(deviceId)}" viewBox="0 0 7 7" refX="5" refY="3.5" markerWidth="5" markerHeight="5" orient="auto"><path d="M1 1L6 3.5L1 6" fill="none" stroke="#9a8d79"/></marker>
  </defs>${edges}${stages}</svg>`;
}
