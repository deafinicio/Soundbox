import {byId,parameters} from './devices.mjs';
import {cables,sourceEnabled} from './engine.mjs';
import {devicePanel} from './panels.mjs';

const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(id);
export const storageKey='soundbox-patch-2';
const oldKey='soundbox-patch-1';

export function sanitizeState(raw){
  if(!Array.isArray(raw?.nodes)||!Array.isArray(raw.wires))return null;
  const nodes=[], wires=[], ids=new Set(), ports=new Set();
  for(const node of raw.nodes){
    if(!validId(node?.id)||ids.has(node.id)||!validId(node.model)||!Object.hasOwn(byId,node.model)||
      !Number.isFinite(node.x)||!Number.isFinite(node.y))continue;
    const model=byId[node.model], values=parameters(model);
    for(const control of model.controls){
      const value=node.values?.[control.id];
      if(control.options){
        if(control.options.includes(value))values[control.id]=value;
      }else if(typeof control.value==='boolean'){
        if(typeof value==='boolean')values[control.id]=value;
      }else if(Number.isFinite(value)){
        values[control.id]=Math.max(control.min,Math.min(control.max,value));
      }
    }
    const sections=new Set((devicePanel(model).sections??[]).map(section=>section.id));
    const collapsed=Array.isArray(node.collapsed)?[...new Set(node.collapsed.filter(id=>sections.has(id)))]:undefined;
    const sourceOn=typeof node.sourceOn==='boolean'?node.sourceOn:sourceEnabled({model:node.model,values});
    nodes.push({id:node.id,model:node.model,x:node.x,y:node.y,values,sourceOn,...(collapsed&&{collapsed})});
    ids.add(node.id);
    for(const port of model.ports)ports.add(node.id+'/'+port.id);
  }
  if(!nodes.length&&raw.nodes.length)return null;
  ids.clear();
  for(const wire of raw.wires){
    if(!validId(wire?.id)||ids.has(wire.id)||!ports.has(wire.a)||!ports.has(wire.b)||
      wire.a===wire.b||!validId(wire.type)||!Object.hasOwn(cables,wire.type))continue;
    wires.push({id:wire.id,a:wire.a,b:wire.b,type:wire.type});
    ids.add(wire.id);
  }
  return {nodes,wires};
}

export function loadSavedState(storage){
  const saved=storage.getItem(storageKey);
  if(saved!==null)return sanitizeState(JSON.parse(saved));
  const legacy=storage.getItem(oldKey);
  if(legacy===null)return null;
  const state=sanitizeState(JSON.parse(legacy));
  if(state){
    try{
      storage.setItem(storageKey,JSON.stringify(state));
      storage.removeItem(oldKey);
    }catch{/* A read-only or full store can still load the old patch. */}
  }
  return state;
}

export function replacedWires(wires,a,b,type){
  return type==='patch'?[]:wires.filter(w=>w.type!=='patch'&&[w.a,w.b].some(port=>port===a||port===b));
}
