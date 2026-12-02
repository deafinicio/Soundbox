export function renderXray(edges, level, label, esc) {
  if (!edges.length) return '';
  const endpoints = [...new Set(edges.flatMap(({from,to})=>[from,to]))];
  const ranks = new Map(endpoints.map(vertex=>[vertex,0]));
  // Internal device definitions are directed. The cap keeps a malformed catalog entry renderable.
  for(let i=0;i<endpoints.length;i++){
    let changed=false;
    for(const edge of edges){
      const rank=ranks.get(edge.from)+1;
      if(rank>ranks.get(edge.to)&&rank<endpoints.length){ranks.set(edge.to,rank);changed=true;}
    }
    if(!changed)break;
  }
  const columns=new Map();
  for(const endpoint of endpoints){
    const rank=ranks.get(endpoint);
    const column=columns.get(rank)??[];
    column.push(endpoint);columns.set(rank,column);
  }
  const locations=new Map();
  const maxRows=Math.max(...[...columns.values()].map(column=>column.length));
  for(const [column,items] of columns)items.forEach((id,row)=>{
    locations.set(id,{x:10+column*123,y:12+(maxRows-items.length)*14+row*28});
  });
  const links=edges.map(e=>{
    const start=locations.get(e.from),end=locations.get(e.to),mid=(start.x+100+end.x)/2;
    const active=e.gain>0&&level(e.from)>0;
    return `<path class="${active?'live':''}" d="M${start.x+100},${start.y+10} C${mid},${start.y+10} ${mid},${end.y+10} ${end.x},${end.y+10}"><title>${esc(e.label)}</title></path>`;
  }).join('');
  const stages=[...locations].map(([id,p])=>{
    const name=label(id);
    return `<g class="${level(id)>0?'live':''}"><title>${esc(name)}</title><rect x="${p.x}" y="${p.y}" width="100" height="20" rx="4"/><text x="${p.x+6}" y="${p.y+13}">${esc(name.length>17?name.slice(0,16)+'…':name)}</text></g>`;
  }).join('');
  const width=Math.max(...[...locations.values()].map(p=>p.x))+110;
  return `<div class="xray-map" tabindex="0" aria-label="Прокручувана блок-схема"><svg role="img" aria-label="Блок-схема маршрутизації" width="${width}" height="${maxRows*28+24}">${links}${stages}</svg></div>`;
}
