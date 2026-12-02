export function catalogInstruments({input,output,port,knob,route,range}){
  const category='Інструменти й DJ';
  const volume=(id,label,value=70)=>knob(id,label,0,100,value,'%');
  const select=(id,label,options)=>({id,label,options,value:options[0]});
  const midiIn=input('midiIn','MIDI IN','DIN','midi');
  const midiOut=output('midiOut','MIDI OUT','DIN','midi');
  const usbMidi=(format)=>port('usb','USB MIDI','both',format,'usb-midi',{midiDevice:true});
  function player(id,name,url,ports,{controls,midi=false,notes='',frequency=262}={}){
    return {id,name,url,category,kind:'utility',ports,controls:controls??[volume('volume','LEVEL')],
      notes:'Тестовий тон дає змогу перевірити підключення. Оригінальні тембри, записи й ефекти поза моделлю. '+notes,
      sources:[{at:'tone',frequency,level:.45}],routes:v=>{
        const targets=ports.filter(p=>p.direction==='out'&&['line','phones','spdif'].includes(p.signal));
        return [
          ...targets.flatMap(p=>[
            route('tone',p.id,'Відтворення',v.volume/100),
            ...(midi?[route('midiIn',p.id,'MIDI → внутрішній тон',v.volume/100)]:[])
          ]),
          ...(midi?[route('tone','midiOut','Тестова нота MIDI')]:[])
        ];
      }};
  }
  const lineOut=(id,label,format='TRS')=>output(id,label,format,'line',format==='TRS'?{alt:'TS'}:{});
  const phones=output('phones','PHONES','TRS','phones');
  const keyboard=(id,name,url,format,count,notes)=>player(id,name,url,
    [...range(count).map(n=>lineOut('out'+n,n===1?'OUT 1 / L':n===2?'OUT 2 / R':'OUT '+n,format)),phones,midiIn,midiOut],
    {midi:true,notes});
  const controller=(id,name,url,format,din)=>({
    id,name,url,category,kind:'computer',notes:'Передає тестову ноту MIDI. Для звуку потрібен синтезатор або MIDI-інструмент у ноутбуці.',
    ports:[usbMidi(format),...(din?[midiIn,midiOut]:[])],controls:[volume('velocity','VELOCITY',80)],
    sources:[{at:'note',frequency:262,level:.5}],
    routes:v=>[route('note','midiUsb','USB MIDI',v.velocity/100),...(din?[route('note','midiOut','MIDI OUT',v.velocity/100)]:[])]
  });
  const strat={
    id:'stratocaster',name:'Fender Stratocaster',category,kind:'guitar',url:'https://www.fender.com/en-US/electric-guitars/stratocaster/',
    notes:'Модель пасивної Stratocaster. Працюють вихід TS і VOLUME. Положення звукознімачів і TONE поза моделлю.',
    ports:[output('out','OUTPUT','TS','instrument')],controls:[volume('volume','VOLUME',100)],
    sources:[{at:'tone',frequency:147,level:.085}],routes:v=>[route('tone','out','Звукознімач → VOLUME',v.volume/100)]
  };
  const mixtrack={
    ...player('mixtrackprofx','Numark Mixtrack Pro FX','https://www.numark.com/product/mixtrack-pro-fx',[
      input('mic','MIC','TS','mic'),lineOut('masterL','MASTER L','RCA'),lineOut('masterR','MASTER R','RCA'),
      phones,output('phonesMini','PHONES 3.5 mm','3.5 TRS','phones'),port('usb','USB','both','USB-B','usb')
    ],{notes:'Вбудований тон позначає відтворення з DJ-програми. USB-керування й ефекти поза моделлю.'}),
    controls:[volume('volume','MASTER'),volume('micLevel','MIC')],
    routes:v=>['masterL','masterR','phones','phonesMini'].flatMap(to=>[
      route('tone',to,'DJ PLAYBACK',v.volume/100),
      ...(to.startsWith('master')?[route('mic',to,'MIC LEVEL',v.micLevel/100)]:[])
    ])
  };
  const djm={
    id:'djm900nxs2',name:'Pioneer DJM-900NXS2',category,kind:'console',
    url:'https://www.pioneerdj.com/en/product/mixer/djm-900nxs2/black/specifications/',
    notes:'Змодельовано чотири входи LINE та DIGITAL, фейдери каналів і виходи MASTER / BOOTH. PHONO, USB, FX та кросфейдер поза моделлю.',
    ports:[
      ...range(4).flatMap(n=>[input('line'+n+'L','LINE '+n+' L','RCA','line'),input('line'+n+'R','LINE '+n+' R','RCA','line'),input('digital'+n,'DIGITAL '+n,'RCA','spdif',{channels:2})]),
      output('masterL','MASTER 1 L','XLR-M','line'),output('masterR','MASTER 1 R','XLR-M','line'),
      lineOut('master2L','MASTER 2 L','RCA'),lineOut('master2R','MASTER 2 R','RCA'),
      lineOut('boothL','BOOTH L'),lineOut('boothR','BOOTH R'),phones
    ],
    controls:[...range(4).flatMap(n=>[select('source'+n,'CH '+n+' · SOURCE',['LINE','DIGITAL']),{...volume('level'+n,'CH '+n+' · FADER'),fader:true}]),volume('master','MASTER'),volume('booth','BOOTH'),volume('cue','PHONES')],
    panel:{bankSize:5,strips:range(4).map(n=>({id:'ch'+n,title:'CH '+n,ports:['line'+n+'L','line'+n+'R','digital'+n],controls:['source'+n,'level'+n]})),
      sections:[{id:'master',title:'MASTER / BOOTH',ports:['masterL','masterR','master2L','master2R','boothL','boothR','phones'],controls:['master','booth','cue']}]},
    routes:v=>['L','R'].flatMap((side,i)=>[
      ...range(4).map(n=>route(v['source'+n]==='LINE'?'line'+n+side:'digital'+n+':'+(i+1),side,'CH '+n+' FADER',v['level'+n]/100)),
      route(side,'master'+side,'MASTER 1',v.master/100),route(side,'master2'+side,'MASTER 2',v.master/100),
      route(side,'booth'+side,'BOOTH',v.booth/100),route(side,'phones','Прослуховування майстра',v.cue/200)
    ])
  };
  const cdj=player('cdj3000','Pioneer CDJ-3000','https://www.pioneerdj.com/en/product/player/cdj-3000/black/specifications/',[
    lineOut('outL','AUDIO OUT L','RCA'),lineOut('outR','AUDIO OUT R','RCA'),output('digital','DIGITAL OUT','RCA','spdif',{channels:2})
  ],{notes:'Тестовий тон імітує відтворення з плеєра.'});
  cdj.routes=v=>['outL','outR','digital:1','digital:2'].map(to=>route('tone',to,'Відтворення',v.volume/100));
  return [
    strat,
    keyboard('nordstage4','Nord Stage 4','https://www.nordkeyboards.com/products/nord-stage-4/specifications/','TS',4,'Змодельовано чотири лінійні виходи та MIDI IN.'),
    keyboard('kronos','Korg Kronos','https://cdn.korg.com/us/support/download/files/6a4abf3694e28338db257af2ceffb5c4.pdf','TRS',6,'Змодельовано головні виходи L/R, чотири індивідуальні виходи та MIDI IN.'),
    controller('mpkminimk3','Akai MPK Mini MK3','https://www.akaipro.com/mpk-mini-mk3','USB-B',false),
    controller('keylab49mk3','Arturia KeyLab 49 mk3','https://www.arturia.com/products/hybrid-synths/keylab-mk3/overview','USB-C',true),
    mixtrack,djm,cdj,
    player('spdsxpro','Roland SPD-SX PRO','https://www.roland.com/global/products/spd-sx_pro/',[
      lineOut('left','MASTER L','XLR-M'),lineOut('right','MASTER R','XLR-M'),
      ...range(4).map(n=>lineOut('direct'+n,'DIRECT '+n)),phones,midiIn,midiOut
    ],{midi:true,frequency:196,notes:'Тестовий тон доступний на MASTER і DIRECT.'})
  ];
}
