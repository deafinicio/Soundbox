import test from 'node:test';
import assert from 'node:assert/strict';
import {cableMeter} from '../src/meter.mjs';

const at=db=>cableMeter(10**(db/20));
test('meter clamps its visual range between −60 and 0 dB',()=>{
  assert.deepEqual(at(-120),at(-60));
  assert.equal(at(-60).width,3);
  assert.equal(at(0).width,6);
  assert.equal(at(0).db,0);
});
test('brightness, coverage and width increase with level',()=>{
  const readings=[-60,-24,-12,-6,-2,0].map(at);
  for(const field of ['glow','opacity','width']){
    assert.ok(readings.slice(1).every((meter,i)=>meter[field]>=readings[i][field]));
  }
  // Red increases as the palette runs from green to red.
  const red=readings.map(meter=>Number(meter.color.match(/\d+/)[0]));
  assert.ok(red.slice(1).every((value,i)=>value>=red[i]));
  assert.equal(readings.at(-1).color,'rgb(255,69,69)');
});
test('unity and higher amplitudes explicitly indicate overload',()=>{
  assert.equal(cableMeter(.9999).overload,false);
  assert.equal(cableMeter(1).overload,true);
  assert.deepEqual(cableMeter(1),cableMeter(2));
});
test('silence and very small levels have finite visuals',()=>{
  assert.deepEqual(cableMeter(0),cableMeter(Number.MIN_VALUE));
  assert.equal(cableMeter(0).db,-60);
});
