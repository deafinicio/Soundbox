export function catalogProcessing({input,output,knob,toggle,db,route,range}){
  const pa='Підсилювачі та акустика', patch='DI та комутація', fx='Зовнішня обробка';
  const level=(id,label,value=70)=>knob(id,label,0,100,value,'%');
  const gain=(id,label,value=0)=>knob(id,label,-24,24,value);
  const select=(id,label,options)=>({id,label,options,value:options[0]});
  const xIn=(id,label,signal='line',extra={})=>input(id,label,'XLR-F',signal,extra);
  const xOut=(id,label,signal='line',extra={})=>output(id,label,'XLR-M',signal,extra);
  const jackIn=(id,label,signal='line')=>input(id,label,'TRS',signal,{alt:'TS'});
  const jackOut=(id,label,signal='line')=>output(id,label,'TRS',signal,{alt:'TS'});
  const mix=(groups)=>({bankSize:8,strips:groups});
  function powered(id,name,url,ports,kind='speaker',category=pa){
    return {id,name,url,category,kind,listen:'listen',ports,controls:[level('level','LEVEL')],notes:'Моделюється підключення, рівень і базове прослуховування. DSP та акустика корпусу поза моделлю.',
      routes:v=>ports.filter(p=>p.direction==='in').map(p=>route(p.id,'listen','LEVEL',v.level/100))};
  }
  const speakers=[
    powered('k122','QSC K12.2','https://www.qscaudio.com/products-solutions/loudspeakers/portable/powered/k2-series/k122/',[
      xIn('aXlr','A XLR'),jackIn('aJack','A JACK'),xIn('bXlr','B XLR'),jackIn('bJack','B JACK'),input('c','C AUX','3.5 TRS','line')
    ]),
    powered('opera12','dBTechnologies Opera 12','https://www.dbtechnologies.com/us/products/opera/opera-12',[
      xIn('aXlr','CH 1 XLR'),jackIn('aJack','CH 1 JACK'),xIn('bXlr','CH 2 XLR'),jackIn('bJack','CH 2 JACK')
    ]),
    powered('a7v','ADAM Audio A7V','https://shop.adam-audio.com/products/a7v',[xIn('xlr','XLR'),input('rca','RCA','RCA','line')])
  ];
  const cab={
    ...powered('marshall1960a','Marshall 1960A','https://www.marshall.com/us/en/support/amps/support-for-1960a-4x12-angled-cabinet',[
      input('a','SPEAKER A','TS','speaker'),input('b','SPEAKER B','TS','speaker')
    ]),
    controls:[],notes:'Входи кабінету приймають сигнал з підсилювача потужності. Перемикач імпедансу й електричне навантаження поза моделлю.',
    routes:()=>[route('a','listen','Гучномовці'),route('b','listen','Гучномовці')]
  };
  const amps=[
    {
      id:'rmx2450a',name:'QSC RMX 2450a',category:pa,kind:'amp',url:'https://www.qscaudio.com/resource-files/productresources/amp/rmxa/q_amp_rmxa_usermanual.pdf',
      notes:'Кожен із двох каналів має окремий рівень. Bridge, захист та навантаження поза моделлю.',
      ports:range(2).flatMap(n=>[xIn('xlr'+n,'CH '+n+' XLR'),jackIn('jack'+n,'CH '+n+' TRS'),output('out'+n,'CH '+n+' SPEAKER','speakON','speaker')]),
      controls:range(2).map(n=>level('level'+n,'CH '+n+' LEVEL')),
      routes:v=>range(2).flatMap(n=>[route('xlr'+n,'out'+n,'Підсилення',v['level'+n]/100),route('jack'+n,'out'+n,'Підсилення',v['level'+n]/100)])
    },
    {
      id:'jcm8002203',name:'Marshall JCM800 2203',category:pa,kind:'amp',url:'https://www.marshall.com/us/en/product/jcm800-2203-vintage-reissue-head',
      notes:'HIGH/LOW та MASTER керують умовним рівнем на виходах до кабінету. Ламповий тембр, EQ, імпеданс і захист поза моделлю.',
      ports:[input('high','HIGH','TS','instrument'),input('low','LOW','TS','instrument'),...range(2).map(n=>output('out'+n,'SPEAKER '+n,'TS','speaker'))],
      controls:[level('pre','PRE-AMP'),level('master','MASTER')],
      routes:v=>range(2).flatMap(n=>[route('high','out'+n,'HIGH → MASTER',2*v.pre*v.master/10000),route('low','out'+n,'LOW → MASTER',v.pre*v.master/10000)])
    },
    {
      id:'powerplayp2',name:'Behringer Powerplay P2',category:pa,kind:'amp',url:'https://www.behringer.com/en/search?query=POWERPLAY%20P2',
      notes:'Комбінований вхід і вихід 3,5 мм. Умовний рівень навушників; перемикач стерео/моно поза моделлю.',
      ports:[xIn('xlr','INPUT XLR'),jackIn('jack','INPUT TRS'),output('phones','PHONES','3.5 TRS','phones')],
      controls:[level('level','VOLUME')],routes:v=>[route('xlr','phones','VOLUME',v.level/100),route('jack','phones','VOLUME',v.level/100)]
    }
  ];
  const di=[
    {
      id:'j48',name:'Radial J48',category:patch,kind:'di',url:'https://www.radialeng.com/product/j48',
      notes:'THRU працює як наскрізний вихід. Для активного XLR потрібне фантомне живлення від мікшерного входу.',
      ports:[input('in','INPUT','TS','instrument'),output('thru','THRU','TS','instrument'),xOut('out','XLR OUT','mic',{phantom:'required'})],
      controls:[toggle('pad','PAD −15 dB')],
      routes:v=>[route('in','thru','THRU'),route('in','out','Активний DI',db(v.pad?-30:-15))]
    },
    {
      id:'prormp',name:'Radial ProRMP',category:patch,kind:'di',url:'https://www.radialeng.com/product/prormp',
      notes:'Пасивне перетворення LINE → INST. LEVEL задає умовний вихідний рівень.',
      ports:[xIn('in','LINE IN'),output('out','AMP OUT','TS','instrument')],controls:[level('level','LEVEL')],
      routes:v=>[route('in','out','Reamp',v.level/250)]
    },
    {
      id:'arts8',name:'ART S8',category:patch,kind:'di',url:'https://artproaudio.com/patchbays-%26-splitters/product/282052/s8',
      notes:'Вісім незалежних каналів з прямим та ізольованим виходами. Фантомне живлення через DIRECT у цій моделі не передається.',
      ports:range(8).flatMap(n=>[xIn('in'+n,'IN '+n,'mic'),xOut('direct'+n,'DIRECT '+n,'mic',{phantom:'balanced'}),xOut('iso'+n,'ISO '+n,'mic',{phantom:'balanced'})]),
      controls:[],routes:()=>range(8).flatMap(n=>[route('in'+n,'direct'+n,'DIRECT'),route('in'+n,'iso'+n,'Ізоляція')])
    },
    {
      id:'nysspp',name:'Neutrik NYS-SPP-L1',category:patch,kind:'di',url:'https://www.rean-connectors.com/en/product/nys-spp-l1',
      notes:'Задній верхній роз’єм переходить на передній верхній, а передній нижній — на задній нижній. У режимі HALF NORMAL без штекера у FRONT B сигнал також іде на REAR B.',
      ports:range(24).flatMap(n=>[jackIn('rearA'+n,'REAR A '+n),jackOut('frontA'+n,'FRONT A '+n),jackIn('frontB'+n,'FRONT B '+n),jackOut('rearB'+n,'REAR B '+n)]),
      controls:range(24).map(n=>select('mode'+n,'CH '+n+' · MODE',['HALF NORMAL','THRU'])),
      panel:mix(range(24).map(n=>({id:'ch'+n,title:'CH '+n,ports:['rearA'+n,'frontA'+n,'frontB'+n,'rearB'+n],controls:['mode'+n]}))),
      routes:(v,_power,connected)=>range(24).flatMap(n=>[route('rearA'+n,'frontA'+n,'PATCH'),route('frontB'+n,'rearB'+n,'PATCH'),
        ...(v['mode'+n]==='HALF NORMAL'&&!connected.has('frontB'+n)?[route('rearA'+n,'rearB'+n,'HALF NORMAL')]:[])])
    },
    {
      id:'cl1',name:'Cloudlifter CL-1',category:patch,kind:'di',url:'https://www.cloudmicrophones.com/cloudlifter-cl-1',
      notes:'Підсилює мікрофонний сигнал, коли вихід живиться від +48 V. Фантомне живлення на вхід мікрофона не проходить.',
      ports:[xIn('in','MIC IN','mic'),xOut('out','MIC OUT','mic',{phantom:'required'})],controls:[],
      routes:()=>[route('in','out','Підсилення +25 дБ',db(25))]
    }
  ];
  const rackProfiles=[
    {id:'dbx166xs',name:'dbx 166xs',trs:true,url:'https://dbxpro.com/en-US/products/166xs',gain:'OUTPUT GAIN',note:'Компресор, гейт і sidechain поза моделлю.'},
    {id:'dbx231s',name:'dbx 231s',trs:true,url:'https://dbxpro.com/en-US/products/231s',gain:'INPUT GAIN',note:'Частотні смуги еквалайзера поза моделлю.'},
    {id:'mone',name:'TC Electronic M-One XL',spdif:true,url:'https://service-tcgroup.tcelectronic.com/media/M1XL_US_A5_rev4_2.pdf',gain:'IN LEVEL',note:'Відтворено сухий тракт. Реверберація та інші ефекти поза моделлю.'}
  ];
  const racks=rackProfiles.map(d=>({
    id:d.id,name:d.name,url:d.url,category:fx,kind:'di',notes:'Працюють входи, виходи й регулювання рівня. '+d.note,
    ports:[...range(2).flatMap(n=>[xIn('in'+n,'IN '+n),xOut('out'+n,'OUT '+n),...(d.trs?[jackIn('jackIn'+n,'JACK IN '+n),jackOut('jackOut'+n,'JACK OUT '+n)]:[])]),
      ...(d.spdif?[input('digitalIn','S/PDIF IN','RCA','spdif',{channels:2}),output('digitalOut','S/PDIF OUT','RCA','spdif',{channels:2})]:[])],
    controls:[...range(2).map(n=>gain('gain'+n,d.gain+' '+n)),...(d.spdif?[select('source','INPUT',['ANALOG','DIGITAL'])]:[])],
    routes:v=>range(2).flatMap(n=>{
      const inputs=d.trs?['in'+n,'jackIn'+n]:[v.source==='DIGITAL'?'digitalIn:'+n:'in'+n];
      const outputs=['out'+n,...(d.trs?['jackOut'+n]:[]),...(d.spdif?['digitalOut:'+n]:[])];
      return inputs.flatMap(from=>outputs.map(to=>route(from,to,d.gain,db(v['gain'+n]))));
    })
  }));
  const pa2={
    id:'driverackpa2',name:'dbx DriveRack PA2',category:fx,kind:'di',url:'https://dbxpro.com/en-US/products/driverack-pa2',
    notes:'Входи L/R розподіляються на LOW, MID та HIGH. Моделюється маршрутизація смуг і рівні. Фільтрація, AutoEQ і лімітер поза моделлю.',
    ports:['L','R'].flatMap(side=>[xIn('in'+side,'INPUT '+side),...['LOW','MID','HIGH'].map(b=>xOut(b+side,b+' '+side))]),
    controls:['LOW','MID','HIGH'].map(b=>level(b,b+' LEVEL')),
    routes:v=>['L','R'].flatMap(side=>['LOW','MID','HIGH'].map(b=>route('in'+side,b+side,b,v[b]/100)))
  };
  function pedal(id,name,url,stereoInput){
    return {
      id,name,url,category:fx,kind:'di',notes:'Змодельовано підключення і регулювання рівня. Моделі підсилювачів, кабінетів, імпульсні характеристики й ефекти поза моделлю.',
      ports:[input('inL',stereoInput?'INPUT L/MONO':'INPUT',stereoInput?'TS':'TRS','instrument',stereoInput?{}:{alt:'TS'}),
        ...(stereoInput?[input('inR','INPUT R','TS','instrument')]:[]),jackOut('outL','OUT L'),jackOut('outR','OUT R'),output('phones','PHONES',stereoInput?'TRS':'3.5 TRS','phones')],
      controls:[level('level','LEVEL')],
      routes:(v,_power,connected)=>[route('inL','outL','LEVEL',v.level/100),route('inL','phones','PHONES',v.level/100),
        route(stereoInput&&connected.has('inR')?'inR':'inL','outR','LEVEL',v.level/100),
        ...(stereoInput?[route('inR','phones','PHONES',v.level/200)]:[])]
    };
  }
  return [...speakers,cab,...amps,...di,...racks,pa2,
    pedal('hxstomp','Line 6 HX Stomp','https://line6.com/support/manuals/hxstomp/',true),
    pedal('iridium','Strymon Iridium','https://www.strymon.net/support/iridium/',false)
  ];
}
