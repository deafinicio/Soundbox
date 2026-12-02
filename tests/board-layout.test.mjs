import test from 'node:test';
import assert from 'node:assert/strict';
import {placePanel} from '../src/board-layout.mjs';

const mixer={x:55,y:35,width:666,height:745};

test('keeps a clear panel in its requested position',()=>{
  const panel={x:820,y:60,width:244,height:220};
  assert.deepEqual(placePanel(panel,[mixer]),panel);
});

test('moves a legacy or dragged panel to the closest clear side of the console',()=>{
  const panel={x:650,y:140,width:244,height:220};
  const placed=placePanel(panel,[mixer]);
  assert.deepEqual(placed,{...panel,x:739});
  assert.deepEqual(placePanel(placed,[mixer]),placed);
});
