import test from 'node:test';
import assert from 'node:assert/strict';
import {instance,solve} from '../src/engine.mjs';

const create=(id,model,values={})=>{const n=instance(id,model,0,0);Object.assign(n.values,values);return n;};
const wire=(a,b,type='xlr')=>({id:a+'-'+b,a,b,type});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);

test('UMC MIX changes monitor outputs while USB capture continues',()=>{
  const [mic,umc,pc]=[create('mic','podmic'),create('umc','umc',{mix:0}),create('pc','laptop')];
  const wiring=[wire('mic/xlr','umc/mic1'),wire('pc/usb','umc/usb','usb')];
  let solved=solve([mic,umc,pc],wiring);
  assert.ok(solved.level('umc/main1')>0);
  near(solved.level('umc/main1'),solved.level('umc/main2'));
  const captured=solved.level('pc/record:1');
  assert.ok(captured>0);
  umc.values.mix=100;
  solved=solve([mic,umc,pc],wiring);
  assert.ok(solved.meter.get('umc/main1').has('pc/source1'));
  assert.ok(!solved.meter.get('umc/main1').has('mic/capsule'));
  near(solved.level('pc/record:1'),captured);
});

test('MONITOR B listens to playback 3–4 independently of MAIN OUT',()=>{
  const umc=create('it','umc',{mix:100,b:true,main:0});
  const pc=create('host','laptop',{ch3:true,ch4:true});
  const result=solve([umc,pc],[wire('host/usb','it/usb','usb')]);
  assert.equal(result.level('it/main1'),0);
  assert.deepEqual([...result.meter.get('it/phones').keys()].sort(),['host/source3','host/source4']);
});

test('AT2020 requires switched phantom on the XLR path',()=>{
  const mic=create('mic','at2020'),umc=create('it','umc');
  const wiring=[wire('mic/xlr','it/mic1')];
  assert.equal(solve([mic,umc],wiring).level('it/mic1'),0);
  umc.values.phantom=true;
  assert.ok(solve([mic,umc],wiring).level('it/mic1')>0);
});

test('two mixer inputs can be connected, but do not carry a source',()=>{
  const console=create('zed','zed');
  const r=solve([console],[wire('zed/mic1','zed/mic2','patch')]);
  assert.equal(r.wires[0].code,'inputs');
  assert.equal(r.wires[0].level,0);
});

test('electrical feedback is detected without propagating endlessly',()=>{
  const console=create('zed','zed');
  const r=solve([console],[wire('zed/left','zed/line1','xlrtrs')]);
  assert.ok(r.feedback.length);
  console.values.fade1=0;
  assert.equal(solve([console],[wire('zed/left','zed/line1','xlrtrs')]).feedback.length,0);
});

test('pre-fader AUX survives closing the fader; post-fader AUX does not',()=>{
  const console=create('zed','zed',{fade1:0,send1_1:80,send3_1:80});
  const mic=create('mic','sm58');
  const r=solve([console,mic],[wire('mic/xlr','zed/mic1')]);
  assert.ok(r.level('zed/aux1')>0);
  assert.equal(r.level('zed/aux3'),0);
});

test('speaker output distinguishes incompatible plug, risk, and a valid load',()=>{
  const nodes=[create('amp','crown'),create('sp','jbl'),create('it','umc'),create('tone','tone')];
  const r=solve(nodes,[wire('tone/out','amp/trs1','trs'),wire('amp/sp1','sp/sp','speakon'),wire('amp/sp1','it/jack1','speakon'),wire('amp/sp1','it/jack1','patch')]);
  assert.ok(r.level('sp/listen')>0);
  assert.deepEqual(r.wires.map(w=>w.code),['analog','analog','incompatible','danger']);
});

test('source switches mute only their own seeds and preserve older saved settings',()=>{
  const mic=create('a','sm58'), other=create('b','sm57'), umc=create('it','umc',{mix:0});
  const wiring=[wire('a/xlr','it/mic1'),wire('b/xlr','it/mic2')];
  mic.sourceOn=false;
  let result=solve([mic,other,umc],wiring);
  assert.equal(result.level('it/mic1'),0);
  assert.ok(result.level('it/mic2')>0);
  mic.sourceOn=true;
  assert.ok(solve([mic,other,umc],wiring).level('it/mic1')>0);

  const tone=create('tone','tone',{on:false});
  delete tone.sourceOn;
  assert.equal(solve([tone],[]).level('tone/out'),0);
  tone.sourceOn=true;
  assert.ok(solve([tone],[]).level('tone/out')>0);
});

test('signal direction follows the circuit regardless of cable drawing order',()=>{
  const nodes=[create('mic','sm58'),create('it','umc')];
  let result=solve(nodes,[wire('it/mic1','mic/xlr')]);
  assert.deepEqual(result.wires[0].flows.map(({from,to})=>[from,to]),[['mic/xlr','it/mic1']]);
  nodes[0].sourceOn=false;
  result=solve(nodes,[wire('it/mic1','mic/xlr')]);
  assert.equal(result.wires[0].flows.length,0);
});

test('USB shows recording and playback independently, including playback on channel 3',()=>{
  const mic=create('mic','sm58'), umc=create('it','umc');
  const pc=create('pc','laptop',{ch1:false,ch2:false,ch3:true});
  const usb=wire('it/usb','pc/usb','usb');
  let result=solve([umc,pc],[usb]);
  assert.deepEqual(result.wires[0].flows.map(({from,to})=>[from,to]),[['pc/usb','it/usb']]);
  result=solve([umc,pc,mic],[usb,wire('mic/xlr','it/mic2')]);
  assert.equal(result.wires[0].flows.length,2);
  assert.ok(result.wires[0].flows.some(flow=>flow.from==='it/usb'&&flow.to==='pc/usb'));
  pc.sourceOn=false;
  result=solve([umc,pc,mic],[usb,wire('mic/xlr','it/mic2')]);
  assert.deepEqual(result.wires[0].flows.map(({from,to})=>[from,to]),[['it/usb','pc/usb']]);
});

test('USB cable level is the strongest channel, with no sum across channels or directions',()=>{
  const pc=create('pc','laptop',{ch1:true,ch2:true,ch3:true,ch4:true});
  const unit=create('unit','umc');
  const result=solve([pc,unit],[wire('pc/usb','unit/usb','usb')]);
  near(result.wires[0].level,result.level('unit/play:1'));
  assert.equal(result.wires[0].level,.24);
});

test('MG06 changes mono routing and normalizes stereo L only while R is unplugged',()=>{
  const mixer=create('mix','mg06',{mono:false});
  const mic=create('mic','sm58');
  const a=create('a','guitar');
  const b=create('b','guitar');
  const micCable=wire('mic/xlr','mix/mic1');
  let state=solve([mic,mixer],[micCable]);
  assert.ok(state.level('mix/main1')>0);
  assert.equal(state.level('mix/main2'),0);
  mixer.values.mono=true;
  state=solve([mic,mixer],[micCable]);
  near(state.level('mix/main1'),state.level('mix/main2'));

  const left=wire('a/out','mix/line3','ts');
  const right=wire('b/out','mix/line4','ts');
  b.sourceOn=false;
  state=solve([a,b,mixer],[left]);
  assert.ok(state.level('mix/main2')>0);
  state=solve([a,b,mixer],[left,right]);
  assert.equal(state.level('mix/main2'),0);
});

test('HA400 volume is independent on each headphone output',()=>{
  const tone=create('tone','tone'), amp=create('amp','ha400',{level1:0,level2:100});
  const r=solve([tone,amp],[wire('tone/out','amp/in','trs')]);
  assert.equal(r.level('amp/out1'),0);
  near(r.level('amp/out2'),r.level('tone/out'));
  assert.ok(r.level('amp/out3')>0);
});

test('MixWizard AUX 1 stays live at closed fader and AUX 3 follows PRE',()=>{
  const mixer=create('mix','wz4162',{fade1:0,aux1ch1:100,aux3ch1:100});
  const mic=create('mic','sm58');
  const patch=[wire('mic/xlr','mix/mic1')];
  let result=solve([mixer,mic],patch);
  assert.ok(result.level('mix/aux1')>0);
  assert.equal(result.level('mix/aux3'),0);
  mixer.values.pre1=true;
  result=solve([mixer,mic],patch);
  assert.ok(result.level('mix/aux3')>0);
  assert.equal(result.level('mix/main1'),0);
});

test('digital mixer routes only the selected mix to patched output and phantom is per input',()=>{
  const mixer=create('mix','x32compact',{phantom1:true,send1:'MIX 3',patch1:'MIX 3'});
  const mic=create('mic','at2020');
  const other=create('other','at2020');
  const result=solve([mixer,mic,other],[wire('mic/xlr','mix/mic1'),wire('other/xlr','mix/mic2')]);
  assert.ok(result.level('mix/out1')>0);
  assert.equal(result.level('mix/out2'),0);
  assert.equal(result.level('mix/mic2'),0);
});

test('a USB MIDI keyboard triggers the virtual laptop instrument on a separate USB audio link',()=>{
  const midi=create('keys','mpkminimk3');
  const laptop=create('pc','laptop',{ch1:false,ch2:false});
  const interfaceNode=create('scarlett','scarlett2i2g4');
  const wiring=[wire('keys/usb','pc/usb','usb'),wire('pc/usb2','scarlett/usb','usbAc')];
  let r=solve([midi,laptop,interfaceNode],wiring);
  assert.equal(r.wires[0].code,'midiUsb');
  assert.ok(r.level('scarlett/out1')>0);
  midi.sourceOn=false;
  r=solve([midi,laptop,interfaceNode],wiring);
  assert.equal(r.level('scarlett/out1'),0);
});

test('CDJ coax routes to the selected DJM digital channel without entering the line input',()=>{
  const cdj=create('player','cdj3000');
  const djm=create('djm','djm900nxs2',{source2:'DIGITAL'});
  const wiring=[wire('player/digital','djm/digital2','rca')];
  let r=solve([cdj,djm],wiring);
  assert.ok(r.level('djm/masterL')>0);
  assert.equal(r.level('djm/line2L'),0);
  djm.values.source2='LINE';
  r=solve([cdj,djm],wiring);
  assert.equal(r.level('djm/masterL'),0);
});

test('ADAT carries a microphone from the converter into an interface monitor',()=>{
  const mic=create('mic','sm57');
  const converter=create('convert','ada8200');
  const preamp=create('audio','id14mkii');
  const r=solve([mic,converter,preamp],[wire('mic/xlr','convert/mic1'),wire('convert/digitalOut','audio/adatIn1','optical')]);
  assert.ok(r.level('audio/out1')>0);
  assert.equal(r.level('audio/out2'),0);
});

test('AES50 forwards an S16 mic to the assigned mixer outputs and returns audio to the stagebox',()=>{
  const mic=create('mic','sm57');
  const controller=create('console','x32compact',{remote:true});
  const box=create('box','s16');
  const r=solve([mic,controller,box],[wire('mic/xlr','box/mic1'),wire('box/digital','console/stage','ether')]);
  assert.ok(r.level('console/out7')>0);
  near(r.level('console/out7'),r.level('box/out7'));
  assert.equal(r.wires[1].flows.length,2);
});

test('half-normal patching breaks only when a plug occupies the lower front jack',()=>{
  const orig=create('source','tone'), replacement=create('replace','tone');
  const patch=create('patch','nysspp');
  const wires=[wire('source/out','patch/rearA1','trs')];
  let r=solve([orig,replacement,patch],wires);
  assert.ok(r.meter.get('patch/rearB1').has('source/osc'));
  r=solve([orig,replacement,patch],[...wires,wire('replace/out','patch/frontB1','trs')]);
  assert.ok(r.meter.get('patch/rearB1').has('replace/osc'));
  assert.ok(!r.meter.get('patch/rearB1').has('source/osc'));
});

test('feedback produces stable transfers and marks each cable in the loop',()=>{
  const unit=create('a','umc',{mix:0}), console=create('b','mg06',{gain1:0}), mic=create('c','podmic');
  const outgoing=wire('a/trsmain1','b/line1','trs');
  const returning=wire('b/jack1','a/jack1','trs');
  const incoming=wire('c/xlr','a/mic2');
  const first=solve([unit,console,mic],[incoming,returning,outgoing]);
  const second=solve([mic,console,unit],[outgoing,incoming,returning]);
  assert.deepEqual(first.transfers,second.transfers);
  assert.deepEqual(first.loops,second.loops);
  assert.deepEqual(first.loops,[{wires:[outgoing.id,returning.id].sort(),nodes:['a','b']}]);
  assert.ok(first.feedback.every(edge=>edge.wire));
  assert.equal(first.wires.filter(w=>w.loop&&w.state==='warn').length,2);
});

function sumTones(shared){
  const half=20*Math.log10(.5);
  const one=create('one','tone',{level:half}), two=create('two','tone',{level:half});
  const mixer=create('mixer','mg06',{gain1:0,gain2:0,level1:100,level2:100,main:100});
  const sink=create('sink','mg06');
  return solve([one,two,mixer,sink],[wire('one/out','mixer/line1','trs'),
    wire((shared?'one':'two')+'/out','mixer/line2','patch'),wire('mixer/jack1','sink/line1','trs')]);
}
test('two independent half-amplitude sources sum by power at a bus and on its cable',()=>{
  const result=sumTones(false);
  near(result.level('mixer/mix1'),Math.SQRT1_2);
  near(result.wires.at(-1).level,Math.SQRT1_2);
  const edge=[...result.transfers.keys()].find(item=>item.from==='mixer/jack1');
  near(result.transfers.get(edge),Math.SQRT1_2);
});
test('two paths from the same source sum coherently',()=>{
  const result=sumTones(true);
  near(result.level('mixer/mix1'),1);
  near(result.wires.at(-1).level,1);
});
