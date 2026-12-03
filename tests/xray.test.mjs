import test from 'node:test';
import assert from 'node:assert/strict';
import {boardRoutes,renderBoardRoutes} from '../src/xray.mjs';

const solved={edges:[],transfers:new Map(),ports:new Map(),level:()=>0};
const render=(routes,width=300,graph=solved)=>renderBoardRoutes('unit',routes,graph,String,width);
const route=(from,to)=>({from:'unit/'+from,to:'unit/'+to,label:'Test',live:true});

test('inactive X-ray has no routes',()=>assert.deepEqual(boardRoutes('unit',solved),[]));
test('empty X-ray describes silence',()=>assert.match(render([]),/На тракті тиша/));
test('wide rank wraps inside the available width',()=>{
  const html=render(Array.from({length:21},(_,i)=>route('start','end'+i)));
  const boxes=[...html.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)"/g)];
  assert.equal(boxes.length,22);
  assert.ok(boxes.every(([,x,,w])=>+x>=0&&+x + +w<=300));
  assert.ok(new Set(boxes.map(box=>box[2])).size>2);
});
test('long stages preserve the full name as a tooltip',()=>{
  const name='Very long port name for the X-ray';
  const html=render([route('start','end')],300,{...solved,ports:new Map([['unit/end',{port:{label:name}}]])});
  assert.ok(html.includes('<title>'+name+'</title>'));
  assert.match(html,/>Very long port n…</);
});
test('cyclic routes render both stages',()=>{
  const html=render([route('start','end'),route('end','start')]);
  assert.equal((html.match(/class="stage live"/g)||[]).length,2);
});
