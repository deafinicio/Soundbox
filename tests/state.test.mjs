import test from 'node:test';
import assert from 'node:assert/strict';
import {instance} from '../src/engine.mjs';
import {loadSavedState,replacedWires,sanitizeState,storageKey} from '../src/state.mjs';

const node=(id='one')=>instance(id,'umc',11,22);
const patch=(...nodes)=>({nodes,wires:[]});

test('invalid identifier, model and coordinates are rejected',()=>{
  const result=sanitizeState(patch(node(),node('"><script>'),{...node('two'),model:'constructor'},
    {...node('three'),x:Infinity},{...node('four'),model:'unlisted'}));
  assert.deepEqual(result.nodes.map(n=>n.id),['one']);
});
test('invalid and out of range control settings are normalized',()=>{
  const one=node();
  Object.assign(one.values,{gain1:1e6,volume:-100,phantom:'on',other:true});
  const [clean]=sanitizeState(patch(one)).nodes;
  assert.ok(clean.values.gain1<1e6);
  assert.equal(clean.values.volume,0);
  assert.equal(clean.values.phantom,false);
  assert.equal(Object.hasOwn(clean.values,'other'),false);
});
test('unknown cable types and nonexistent endpoints are removed',()=>{
  const cable={id:'one',a:'one/mic1',b:'one/jack2',type:'patch'};
  const state=sanitizeState({...patch(node()),wires:[cable,{...cable,id:'two',b:'one/invalid'},
    {...cable,id:'three',type:'constructor'}]});
  assert.deepEqual(state.wires,[cable]);
});
test('only valid, unique section IDs are kept',()=>{
  const [item]=sanitizeState(patch({...node(),collapsed:['playback','playback','invalid'],evil:true})).nodes;
  assert.deepEqual(item.collapsed,['playback']);
  assert.equal(Object.hasOwn(item,'evil'),false);
});
test('fully invalid patches fall back to the initial canvas',()=>assert.equal(sanitizeState(patch(node('<>'))),null));
test('a deliberately empty patch stays empty',()=>assert.deepEqual(sanitizeState(patch()),patch()));
test('legacy storage is cleaned and migrated once',()=>{
  const oldKey='soundbox-patch-1';
  const data=new Map([[oldKey,JSON.stringify(patch(node(),node('<bad>')))]]);
  const store={getItem:id=>data.get(id)??null,setItem:(id,v)=>data.set(id,v),removeItem:id=>data.delete(id)};
  const result=loadSavedState(store);
  assert.equal(result.nodes.length,1);
  assert.equal(data.has(oldKey),false);
  assert.deepEqual(JSON.parse(data.get(storageKey)),result);
});
test('physical connection replaces both occupied sockets in one operation',()=>{
  const wires=[{id:'x',a:'a',b:'c',type:'trs'},{id:'y',a:'d',b:'b',type:'trs'},
    {id:'z',a:'a',b:'e',type:'patch'}];
  assert.deepEqual(replacedWires(wires,'a','b','trs'),wires.slice(0,2));
});
test('abstract jumpers do not replace existing connections',()=>{
  assert.deepEqual(replacedWires([{a:'a',b:'c',type:'trs'}],'a','b','patch'),[]);
});
