export function catalogConversion({input,output,port,knob,toggle,db,route,range}){
  const category='Інтерфейси', conversion='ЦАП, АЦП і стейджбокси';
  const urlFocus='https://userguides.focusrite.com/hc/en-gb/';
  const amp=(id,label,value=70)=>knob(id,label,0,100,value,'%');
  const select=(id,label,options)=>({id,label,options,value:options[0]});
  const mic=n=>input('mic'+n,'MIC '+n,'XLR-F','mic',{phantom:'phantom',phantomControl:'phantom'+n});
  const line=n=>input('line'+n,'LINE '+n,'TRS','line',{alt:'TS',mode:'inst'+n});
  const out=(n,format)=>output('out'+n,'OUT '+n,format,'line',format==='TRS'?{alt:'TS'}:{});
  const adatIn=n=>input('adatIn'+n,'ADAT IN '+n,'TOSLINK','adat',{channels:8});
  const adatOut=n=>output('adatOut'+n,'ADAT OUT '+n,'TOSLINK','adat',{channels:8});
  const spdifIn=(id,format)=>input(id,'S/PDIF IN',format,'spdif',{channels:2});
  const spdifOut=(id,format)=>output(id,'S/PDIF OUT',format,'spdif',{channels:2});
  const usb=(playback=2,capture=0)=>port('usb','USB','both','USB-C','usb',{usbAudio:{playback,capture}});
  const phones=(n,format='TRS')=>output('phones'+n,'PHONES '+n,format,'phones');
  const interfaces=[
    {id:'scarlett2i2g4',name:'Focusrite Scarlett 2i2 4th Gen',mics:2,lines:2,outs:2,phones:1,url:'https://fael-downloads-prod.focusrite.com/customer/prod/downloads/scarlett_2i2_4th_gen_user_guide-pdf-en.pdf'},
    {id:'scarlett18i20g4',name:'Focusrite Scarlett 18i20 4th Gen',mics:8,lines:8,outs:10,phones:2,adatIn:2,adatOut:2,spdif:true,midi:true,url:urlFocus+'articles/21616107507218-Scarlett-18i20-4th-Gen-Specifications'},
    {id:'babyfaceprofs',name:'RME Babyface Pro FS',mics:2,lines:2,lineOffset:2,outs:2,format:'XLR-M',phones:2,mini:true,adatIn:1,adatOut:1,midi:true,usbB:true,url:'https://rme-audio.de/babyface-pro-fs.html'},
    {id:'firefaceufxiii',name:'RME Fireface UFX III',mics:4,micOffset:8,lines:12,outs:8,phones:2,adatIn:2,adatOut:2,midi:true,usbB:true,url:'https://rme-audio.de/fireface-ufx-iii.html'},
    {id:'apollotwinx',name:'Universal Audio Apollo Twin X',mics:2,lines:2,outs:4,phones:1,adatIn:1,hiZ:true,thunderbolt:true,url:'https://help.uaudio.com/hc/en-us/categories/200198413-Apollo'},
    {id:'id14mkii',name:'Audient iD14 MKII',mics:2,lines:2,outs:4,phones:2,mini:true,adatIn:1,hiZ:true,url:'https://docs.audient.com/id14/specifications/'}
  ];
  const interfaceModels=interfaces.map(d=>{
    const mics=range(d.mics).map(n=>n+(d.micOffset??0)),lines=range(d.lines).map(n=>n+(d.lineOffset??0));
    const inputs=[...new Set([...mics,...lines])];
    const digitalIns=range(d.adatIn??0).map(adatIn);
    const digitalOuts=range(d.adatOut??0).map(adatOut);
    if(d.spdif){digitalIns.push(spdifIn('spdifIn','RCA'));digitalOuts.push(spdifOut('spdifOut','RCA'));}
    const capture=Math.max(...inputs);
    const host=d.thunderbolt?port('host','THUNDERBOLT','both','USB-C','thunderbolt'):{...usb(d.outs,capture),format:d.usbB?'USB-B':'USB-C'};
    return {
      id:d.id,name:d.name,url:d.url,kind:'interface',category,
      notes:'Змодельовано аналогові входи, виходи й прямий моніторинг. '+(d.thunderbolt?'Thunderbolt поза моделлю.':'USB працює з віртуальним ноутбуком у межах його чотирьох каналів.')+' Маршрутизація фіксована навчальною схемою. Драйвери, DSP і синхронізація цифрових портів поза моделлю.',
      ports:[...mics.map(mic),...lines.map(line),...(d.hiZ?[input('di','DI','TS','instrument')]:[]),
        ...range(d.outs).map(n=>out(n,d.format??(d.id==='firefaceufxiii'&&n<=2?'XLR-M':'TRS'))),
        ...range(d.phones).map(n=>phones(n,d.mini&&n===2?'3.5 TRS':'TRS')),host,...digitalIns,...digitalOuts,
        ...(d.midi?[input('midiIn','MIDI IN','DIN','midi'),output('midiOut','MIDI OUT','DIN','midi')]:[])
      ],
      controls:[
        ...mics.flatMap(n=>[knob('gain'+n,'GAIN '+n,0,65,28),toggle('phantom'+n,'+48 V · '+n)]),
        toggle('direct','ПРЯМИЙ МОНІТОРИНГ',true),amp('monitor','MONITOR'),amp('phonesLevel','PHONES')
      ],
      routes:v=>[
        ...mics.map(n=>route('mic'+n,'capture:'+n,'Преамп → АЦП',db(v['gain'+n]))),
        ...lines.map(n=>route('line'+n,'capture:'+n,'LINE → АЦП')),
        ...(d.hiZ?[route('di','capture:1','DI → АЦП')]:[]),
        ...inputs.map((n,i)=>route('capture:'+n,'local'+(i%d.outs+1),'Прямий моніторинг',Number(v.direct))),
        ...digitalIns.flatMap(digital=>range(digital.channels).map(n=>
          route(digital.id+':'+n,'local'+((n-1)%d.outs+1),digital.label+' → моніторинг',Number(v.direct)))),
        ...digitalOuts.flatMap(digital=>range(digital.channels).map(n=>
          route('capture:'+n,digital.id+':'+n,'АЦП → '+digital.label))),
        ...range(d.outs).flatMap(n=>[route('play:'+n,'local'+n,'USB PLAYBACK'),route('local'+n,'out'+n,'MONITOR LEVEL',v.monitor/100)]),
        ...range(d.phones).flatMap(n=>range(2).map(ch=>route('local'+ch,'phones'+n,'PHONES',v.phonesLevel/200)))
      ]
    };
  });
  const boxes=[
    {id:'ada8200',name:'Behringer ADA8200',signal:'adat',format:'TOSLINK',channels:8,inputs:8,outs:8,global:true,tr:true,url:'https://www.behringer.com/en/search?query=ADA8200'},
    {id:'s16',name:'Behringer S16',signal:'aes50',format:'RJ45',channels:16,inputs:16,outs:8,url:'https://cdn-media.empowertribe.com/26d76d970e6743098908565c72b8bbbf/QSG_BE_0606-ABC_S16_WW.pdf'},
    {id:'sd16',name:'Behringer SD16',signal:'aes50',format:'RJ45',channels:16,inputs:16,outs:8,tr:true,url:'https://www.behringer.com/en/products/0606-ACO'},
    {id:'dx168',name:'Allen & Heath DX168',signal:'dx',format:'RJ45',channels:16,inputs:16,outs:8,url:'https://www.allen-heath.com/hardware/everything-i-o/dx168/'}
  ];
  const stageboxes=boxes.map(d=>{
    const name=d.signal.toUpperCase();
    const from=d.global?'digitalIn':'digital',to=d.global?'digitalOut':'digital';
    return {
      id:d.id,name:d.name,url:d.url,category:conversion,kind:'interface',
      notes:'Аналогові входи й виходи підключені до '+name+' за номерами каналів. Передача рівня умовна. Синхронізація, каскадування і дистанційне керування поза моделлю.',
      ports:[
        ...range(d.inputs).map(n=>d.global?{...mic(n),phantomControl:'phantom'}:mic(n)),
        ...(d.tr?range(d.inputs).map(line):[]),
        ...range(d.outs).map(n=>out(n,'XLR-M')),
        ...(d.global?[input(from,name+' IN',d.format,d.signal,{channels:d.channels}),output(to,name+' OUT',d.format,d.signal,{channels:d.channels})]:
          [port('digital',name+' A','both',d.format,d.signal,{channels:d.channels,streamRole:'stagebox'})])
      ],
      controls:d.global?[toggle('phantom','+48 V'),...range(d.inputs).map(n=>knob('gain'+n,'GAIN '+n,0,60,25))]:
        range(d.inputs).flatMap(n=>[knob('gain'+n,'GAIN '+n,0,60,25),toggle('phantom'+n,'+48 V · '+n)]),
      routes:v=>[
        ...range(d.inputs).flatMap(n=>[
          route('mic'+n,to+(d.global?':':':tx:')+n,'Преамп → '+name,db(v['gain'+n])),
          ...(d.tr?[route('line'+n,to+(d.global?':':':tx:')+n,'LINE → '+name)]:[])
        ]),
        ...range(d.outs).map(n=>route(from+(d.global?':':':rx:')+n,'out'+n,name+' → ЦАП'))
      ]
    };
  });
  const dacs=[
    {id:'dac3hgc',name:'Benchmark DAC3 HGC',optical:2,coax:2,analog:2,phones:2,usbB:true,url:'https://benchmarkmedia.com/collections/all-products/products/benchmark-dac3-hgc-digital-to-analog-audio-converter'},
    {id:'d90se',name:'Topping D90SE',optical:1,coax:1,aes:true,usbB:true,url:'https://www.toppingaudio.com/'},
    {id:'adi2dacfs',name:'RME ADI-2 DAC FS',optical:1,coax:1,phones:2,mini:true,usbB:true,url:'https://rme-audio.de/adi-2-dac.html'}
  ].map(d=>{
    const digital=[
      ...range(d.optical).map(n=>spdifIn('optical'+n,'TOSLINK')),
      ...range(d.coax).map(n=>spdifIn('coax'+n,'RCA')),
      ...(d.aes?[input('aes','AES IN','XLR-F','aes',{channels:2})]:[])
    ];
    const labels=['USB',...digital.map(p=>p.id),...range(d.analog??0).map(n=>'ANALOG '+n)];
    return {
      id:d.id,name:d.name,url:d.url,category:conversion,kind:'interface',
      notes:'Працюють вибір входу, умовне цифроаналогове перетворення та гучність. Частота дискретизації, DSP та синхронізація поза моделлю.',
      ports:[{...usb(),format:'USB-B'},...digital,
        ...range(d.analog??0).flatMap(n=>['L','R'].map(side=>input('analog'+n+side,'ANALOG '+n+' '+side,'RCA','line'))),
        ...['L','R'].flatMap(side=>[output('xlr'+side,'XLR '+side,'XLR-M','line'),output('rca'+side,'RCA '+side,'RCA','line')]),
        ...range(d.phones??0).map(n=>phones(n,d.mini&&n===2?'3.5 TRS':'TRS'))
      ],
      controls:[select('source','INPUT SELECT',labels),amp('volume','VOLUME')],
      routes:v=>['L','R'].flatMap((side,i)=>{
        const from=v.source==='USB'?'play:'+(i+1):v.source.startsWith('ANALOG')?'analog'+v.source.slice(-1)+side:v.source+':'+(i+1);
        return [route(from,'xlr'+side,'VOLUME',v.volume/100),route(from,'rca'+side,'VOLUME',v.volume/100),
          ...range(d.phones??0).map(n=>route(from,'phones'+n,'PHONES',v.volume/200))];
      })
    };
  });
  return [...interfaceModels,...stageboxes,...dacs];
}
