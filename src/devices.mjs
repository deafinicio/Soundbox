import {catalogInstruments} from './catalog-instruments.mjs';
import {catalogConversion} from './catalog-conversion.mjs';
import {catalogProcessing} from './catalog-processing.mjs';
import {buildMixers} from './mixer-profiles.mjs';

const port = (id, label, direction, format, signal, extra = {}) => ({id, label, direction, format, signal, ...extra});
const input = (id, label, format, signal, extra) => port(id, label, 'in', format, signal, extra);
const output = (id, label, format, signal, extra) => port(id, label, 'out', format, signal, extra);
const knob = (id, label, min, max, value, unit = 'дБ') => ({id, label, min, max, value, unit});
const toggle = (id, label, value = false) => ({id, label, value});
const db = value => 10 ** (value / 20);
const route = (from, to, label, gain = 1) => ({from, to, label, gain});
const range = n => Array.from({length:n}, (_, i) => i + 1);

function microphone(id, name, url, sensitivity, frequency, powered = false) {
  return {
    id, name, category:'Мікрофони', kind:'mic', url,
    notes:'Тестовий тон подається на віртуальний капсуль. Рівень обчислюється за опублікованою чутливістю; тембр приладу не відтворюється.',
    ports:[output('xlr','XLR OUT','XLR-M','mic',{phantom:powered ? 'required' : 'balanced'})],
    controls:[], sources:[{at:'capsule', frequency, level:db(sensitivity)}],
    routes:() => [route('capsule','xlr','Капсуль → XLR')]
  };
}

const umc = {
  id:'umc', name:'Behringer UMC404HD', category:'Інтерфейси', kind:'interface',
  url:'https://www.rentex.com/wp-content/uploads/2021/03/Behringer-UMC404HD-Quick-Start-Guide-from-Rentex.pdf#page=14',
  notes:'Модель охоплює аналоговий моніторинг та USB-аудіо. Пара 3–4 у режимі B йде в навушники, MAIN OUT слухає MIX. У режимі STEREO розкладка прямих входів 1/3 L, 2/4 R позначена як навчальне припущення.',
  ports:[
    ...range(4).map(n => input('mic'+n,'INPUT '+n+' XLR','XLR-F','mic',{phantom:'phantom'})),
    ...range(4).map(n => input('jack'+n,'INPUT '+n+' JACK','TRS','line',{alt:'TS',mode:'inst'+n})),
    ...range(4).map(n => port('insert'+n,'INSERT '+n,'both','TRS','insert')),
    ...[1,2].flatMap(n => [output('main'+n,'MAIN '+(n===1?'L':'R')+' XLR','XLR-M','line'),output('trsmain'+n,'MAIN '+(n===1?'L':'R')+' TRS','TRS','line')]),
    ...range(4).flatMap(n => [output('pb'+n,'PB '+n+' TRS','TRS','line'),output('rca'+n,'PB '+n+' RCA','RCA','line')]),
    output('phones','PHONES','TRS','phones'), port('usb','USB-B','both','USB-B','usb',{usbAudio:{playback:4,capture:4}}),
    input('midiIn','MIDI IN','DIN','midi'), output('midiOut','MIDI OUT','DIN','midi')
  ],
  controls:[
    ...range(4).flatMap(n=>[knob('gain'+n,'GAIN '+n,0,56,36),toggle('pad'+n,'PAD '+n),toggle('inst'+n,'INST '+n)]),
    toggle('phantom','+48 V'),toggle('mono','MONO',true),toggle('b','MONITOR B'),
    knob('mix','MIX · IN → PB',0,100,20,'%'), knob('main','MAIN OUT',0,100,78,'%'),knob('volume','PHONES',0,100,68,'%')
  ],
  routes:v=>{
    const m=v.mix/100;
    return [
      ...range(4).flatMap(n => [
        route('mic'+n,'pre'+n,'Підсилення XLR '+n,db(v['gain'+n]-(v['pad'+n]?20:0))),
        route('jack'+n,'pre'+n,v['inst'+n]?'INST '+n:'LINE '+n,db(v['gain'+n]-(v['pad'+n]?20:0))),
        route('pre'+n,'capture:'+n,'АЦП → USB '+n),
        ...[1,2].filter(side=>v.mono||side===(n%2?1:2)).map(side=>route('pre'+n,'mix'+side,'Direct '+n+' → MIX '+side,(1-m)*(v.mono ? .707 : 1)))
      ]),
      ...range(4).flatMap(n=>[
        route('play:'+n,'pb'+n,'USB '+n+' → PLAYBACK TRS'),
        route('play:'+n,'rca'+n,'USB '+n+' → PLAYBACK RCA'),
        ...(n<=2?[route('play:'+n,'mix'+n,'USB '+n+' → MIX',m)]:[])
      ]),
      ...[1,2].flatMap(n=>[
        route('mix'+n,'main'+n,'MIX → MAIN XLR',v.main/100),
        route('mix'+n,'trsmain'+n,'MIX → MAIN TRS',v.main/100),
        route(v.b?'play:'+(n+2):'mix'+n,'phones',v.b?'MONITOR B':'MONITOR A',v.volume/100*.707)
      ])
    ];
  }
};

const laptop = {
  id:'laptop',name:'Ноутбук · USB Playback',category:'Джерела',kind:'computer',
  notes:'Умовний USB-хост. Чотири тестові канали відтворення й віртуальний інструмент для тестового MIDI.',
  ports:[port('usb','USB-A 1','both','USB-A','usb',{host:true}),port('usb2','USB-A 2','both','USB-A','usb',{host:true}),
    output('phones','HEADPHONES','3.5 TRS','phones')],
  controls:range(4).map(n=>toggle('ch'+n,'PLAYBACK '+n,n===1||n===2)),
  sources:range(4).map(n=>({at:'source'+n,frequency:[0,330,440,550,660][n],level:.24,enabled:'ch'+n})),
  routes:()=>[
    ...range(4).flatMap(n=>[route('source'+n,'usbplay:'+n,'USB Playback '+n),...(n<=2?[route('source'+n,'phones','Вбудований ЦАП')]:[])]),
    route('midiInstrument','phones','Віртуальний інструмент'),
    route('midiInstrument','usbplay:1','Інструмент → USB 1'),
    route('midiInstrument','usbplay:2','Інструмент → USB 2')
  ]
};

const genericPhones = {
  id:'phones',name:'Пасивні навушники',category:'Моніторинг',kind:'speaker',
  notes:'Умовне навантаження для прослуховування стереовиходу PHONES.',
  ports:[input('in','6.3 mm STEREO','TRS','phones')],controls:[],
  routes:()=>[route('in','listen','Навушники')], listen:'listen'
};

const di = {
  id:'ar133',name:'BSS AR-133',category:'DI та комутація',kind:'di',
  url:'https://bssaudio.com/en-US/support_downloads/products/ar-133',
  notes:'INPUT і LINK з’єднані паралельно. Модель показує живлення від батареї чи фантома та рівні PAD. Ground Lift фіксує стан перемикача; фон мережі в цій версії не моделюється.',
  ports:[input('in','INPUT JACK','TS','instrument'),input('xlrin','INPUT XLR','XLR-F','instrument'),output('link','LINK','TS','instrument'),output('out','OUTPUT','XLR-M','mic',{phantom:'optional'})],
  controls:[{id:'pad',label:'PAD',value:'0',options:['0','−20','−40']},toggle('lift','GROUND LIFT'),toggle('battery','БАТАРЕЯ 9 V',true)],
  routes:(v,power)=>[
    route('in','link','Паралельний LINK'),route('xlrin','link','Паралельний LINK'),
    ...['in','xlrin'].map(p=>route(p,'out','Активний DI · PAD '+v.pad,(v.battery||power.has('out'))?db(-10-20*['0','−20','−40'].indexOf(v.pad)):0))
  ]
};

const atem = {
  id:'atem',name:'ATEM Mini Pro ISO',category:'Трансляція',kind:'mixer',
  url:'https://documents.blackmagicdesign.com/UserManuals/ATEM_Mini_Manual.pdf',
  notes:'Змодельовано аналогові MIC 1/2, вибір Mic/Line і рівень у програмному міксі. Відеокомутація поза цією моделлю.',
  ports:[...range(2).map(n=>input('mic'+n,'MIC '+n,'3.5 TRS','line',{mode:'line'+n})),
    ...range(4).map(n=>input('hdmi'+n,'HDMI '+n,'HDMI','video')),
    output('hdmi','HDMI OUT','HDMI','video'),port('usb','USB-C','both','USB-C','usb'),port('eth','ETHERNET','both','RJ45','network')],
  controls:[...range(2).flatMap(n=>[toggle('line'+n,'MIC '+n+' · LINE',true),toggle('on'+n,'MIC '+n+' · ON',true),knob('gain'+n,'MIC '+n+' · GAIN',-30,6,0)]),knob('master','MASTER',-30,6,0)],
  routes:v=>[...range(2).map(n=>route('mic'+n,'bus','MIC '+n+' → PROGRAM',v['on'+n]?db(v['gain'+n]+(v['line'+n]?0:30)):0)),route('bus','listen','PROGRAM MASTER',db(v.master))],
  listen:'listen'
};

const utility = {
  id:'tone', name:'Генератор сигналу',category:'Джерела',kind:'utility',
  notes:'Віртуальний вимірювальний прилад із тестовими тонами.',
  ports:[output('out','LINE OUT','TRS','line')], controls:[knob('level','LEVEL',-60,6,-12)],
  sources:[{at:'osc',frequency:1000,level:1}],
  routes:v=>[route('osc','out','Генератор → LINE OUT',db(v.level))]
};

const guitar = {
  id:'guitar',name:'Електрогітара · пасивна',category:'Інструменти',kind:'guitar',
  notes:'Узагальнене пасивне джерело. Модель навантаження приблизна, без відтворення конкретного звукознімача.',
  ports:[output('out','OUTPUT','TS','instrument')],
  controls:[knob('volume','VOLUME',0,100,90,'%')],
  sources:[{at:'pickup',frequency:220,level:.12}],
  routes:v=>[route('pickup','out','Пасивний звукознімач',v.volume/100)]
};

const crown = {
  id:'crown',name:'Crown XLS 2502',category:'Підсилювачі',kind:'amp',
  url:'https://www.harmanaudio.com/on/demandware.static/-/Sites-masterCatalog_Harman/default/dwea95ca8b/pdfs/Crown_XLS_1002_1502_2002_2502_OwnersManual.pdf',
  notes:'Реалізовано стереорежим і розводку 1+/1−. Bridge, кросовер, клеми та поведінка захисту поза поточною моделлю. Підсилення умовне.',
  ports:[...range(2).flatMap(n=>[input('xlr'+n,'CH '+n+' XLR','XLR-F','line'),input('trs'+n,'CH '+n+' TRS','TRS','line'),input('rca'+n,'CH '+n+' RCA','RCA','line'),output('sp'+n,'CH '+n+' SPEAKER','speakON','speaker')])],
  controls:[toggle('power','POWER',true),...range(2).map(n=>knob('level'+n,'CH '+n+' LEVEL',0,100,55,'%'))],
  routes:v=>range(2).flatMap(n=>[...['xlr','trs','rca'].map(p=>route(p+n,'amp'+n,'Вхід CH '+n)),route('amp'+n,'sp'+n,'Підсилювач потужності',v.power?v['level'+n]/100:0)])
};
const jbl = {
  id:'jbl',name:'JBL JRX215',category:'Акустика',kind:'speaker',
  url:'https://jblpro.com/en-US/products/jrx215',
  notes:'Пасивна акустика 8 Ω. Обидва гнізда підключені паралельно. Смуги кросовера, АЧХ та теплове навантаження тут не розраховуються.',
  ports:[input('sp','speakON NL4','speakON','speaker'),input('jack','¼″ SPEAKER','TS','speaker')],controls:[],
  routes:()=>[route('sp','listen','Пасивний кросовер → динаміки'),route('jack','listen','Пасивний кросовер → динаміки')],listen:'listen'
};
const hs8 = {
  id:'hs8',name:'Yamaha HS8',category:'Акустика',kind:'speaker',
  url:'https://data.yamaha.com/files/download/other_assets/4/329474/HS8_en_om_a0.pdf#page=7',
  notes:'Рівень і живлення впливають на тракт. ROOM CONTROL і HIGH TRIM показують положення перемикачів; їхня АЧХ ще не моделюється.',
  ports:[input('xlr','INPUT XLR','XLR-F','line'),input('jack','INPUT PHONE','TRS','line',{alt:'TS'})],
  controls:[toggle('power','POWER',true),knob('level','LEVEL',0,100,65,'%'),
    {id:'room',label:'ROOM CONTROL',value:'0',options:['0','−2','−4']},{id:'trim',label:'HIGH TRIM',value:'0',options:['+2','0','−2']}],
  routes:v=>[route('xlr','stage','Вхід XLR'),route('jack','stage','Вхід PHONE'),route('stage','listen','LEVEL → підсилювачі',v.power?v.level/100:0)],
  listen:'listen'
};
const prod2 = {
  id:'prod2',name:'Radial ProD2',category:'DI та комутація',kind:'di',
  url:'https://www.radialeng.com/wp-content/uploads/2025/03/ProDI-ProD2-Manual-WEB-02-2025.pdf#page=7',
  notes:'Два незалежні канали. THRU перед PAD і трансформатором. Втрати трансформатора умовні; Ground Lift показує стан перемикача.',
  ports:range(2).flatMap(n=>[input('in'+n,'INPUT '+n,'TS','instrument'),output('thru'+n,'THRU '+n,'TS','instrument'),output('out'+n,'OUTPUT '+n,'XLR-M','mic',{phantom:'balanced'})]),
  controls:[...range(2).map(n=>toggle('pad'+n,'−15 dB · '+n)),toggle('lift','GROUND LIFT')],
  routes:v=>range(2).flatMap(n=>[route('in'+n,'thru'+n,'Паралельний THRU'),route('in'+n,'tx'+n,'PAD '+n,db(v['pad'+n]?-15:0)),route('tx'+n,'out'+n,'Трансформатор',.1)])
};
const drums = {
  id:'dtx',name:'Yamaha DTX452K',category:'Інструменти',kind:'utility',
  url:'https://data.yamaha.com/files/download/other_assets/1/1181111/VHY8310_DTX402K_432K_452K_owners_manual_En_C0.pdf',
  notes:'Змодельовано LEVEL і стереогніздо PHONES/OUTPUT із тестовим тоном. USB MIDI та тригери залишаються поза поточною моделлю.',
  ports:[output('out','PHONES/OUTPUT','TRS','phones'),port('usb','USB TO HOST','both','USB-B','midi')],
  controls:[knob('volume','VOLUME',0,100,60,'%')],
  sources:[{at:'module',frequency:110,level:.4}],
  routes:v=>[route('module','out','Вихід звукового модуля',v.volume/100)]
};

const zed = {
  id:'zed',name:'Allen & Heath ZED-14',category:'Мікшери',kind:'console',
  url:'https://www.allen-heath.com/content/uploads/2023/06/AP6822_6-ZED14-ZED18-ZED24-User-Guide-Issue-6.pdf#page=13',
  notes:'Реалізовано шість моносмуг, AUX 1–4 та MAIN L/R. Маршрут AUX 1/2 відгалужується до фейдера, AUX 3/4 після. MUTE діє на обидва відгалуження. Стереосмуги, EQ, PFL, USB та inserts потребують окремих моделей.',
  ports:[
    ...range(6).flatMap(n=>[input('mic'+n,'MIC '+n,'XLR-F','mic',{phantom:'phantom'}),input('line'+n,'LINE '+n,'TRS','line',{alt:'TS'})]),
    ...range(4).map(n=>output('aux'+n,'AUX '+n,'TRS','line')),
    output('left','MAIN L','XLR-M','line'),output('right','MAIN R','XLR-M','line')
  ],
  controls:[toggle('phantom','+48 V'),knob('master','MAIN',0,100,80,'%'),
    ...range(6).flatMap(n=>[
      knob('gain'+n,'CH '+n+' · GAIN',0,60,32),{...knob('fade'+n,'CH '+n+' · FADER',0,100,75,'%'),fader:true},
      knob('pan'+n,'CH '+n+' · PAN',-100,100,0,'%'),toggle('mute'+n,'CH '+n+' · MUTE'),
      ...range(4).map(aux=>knob('send'+aux+'_'+n,'CH '+n+' · AUX '+aux,0,100,0,'%'))
    ])
  ],
  routes:v=>[
    ...range(6).flatMap(n=>[
      route('mic'+n,'pre'+n,'Мікрофонний преамп',db(v['gain'+n])),
      route('line'+n,'pre'+n,'Лінійний вхід',db(v['gain'+n]-20)),
      route('pre'+n,'tap'+n,'MUTE',Number(!v['mute'+n])),
      route('tap'+n,'fade'+n,'Фейдер',v['fade'+n]/100),
      route('fade'+n,'busL','PAN → L',Math.sqrt((100-v['pan'+n])/200)),
      route('fade'+n,'busR','PAN → R',Math.sqrt((100+v['pan'+n])/200)),
      ...range(4).map(aux=>route((aux<=2?'tap':'fade')+n,'aux'+aux,aux<=2?'AUX · pre-fader':'AUX · post-fader',v['send'+aux+'_'+n]/100))
    ]),
    route('busL','left','MAIN L',v.master/100),route('busR','right','MAIN R',v.master/100)
  ]
};

const mg06 = {
  id:'mg06',name:'Yamaha MG06',category:'Мікшери',kind:'console',
  url:'https://data.yamaha.com/files/download/other_assets/0/330990/VHM5420_MG06X_OM_En_D0_views.pdf',
  notes:'Змодельовано аналогову маршрутизацію, PAD, MONO/STEREO, +48 V і регулятори рівнів. Частотна дія HPF та EQ поза моделлю.',
  ports:[
    ...range(2).flatMap(n=>[input('mic'+n,'MIC '+n,'XLR-F','mic',{phantom:'phantom'}),input('line'+n,'LINE '+n,'TRS','line',{alt:'TS'})]),
    ...[3,5].flatMap(n=>[input('line'+n,'L/MONO','TS','line'),input('line'+(n+1),'R','TS','line')]),
    output('main1','OUT L XLR','XLR-M','line'),output('main2','OUT R XLR','XLR-M','line'),
    output('jack1','OUT L TRS','TRS','line',{alt:'TS'}),output('jack2','OUT R TRS','TRS','line',{alt:'TS'}),
    output('phones','PHONES','TRS','phones')
  ],
  controls:[
    ...range(2).flatMap(n=>[toggle('pad'+n,'PAD '+n),knob('gain'+n,'GAIN '+n,0,46,30),knob('level'+n,'LEVEL '+n,0,100,75,'%')]),
    ...[3,5].map(n=>knob('level'+n,'CH '+n+'/'+(n+1)+' · LEVEL',0,100,75,'%')),
    toggle('phantom','+48 V'),toggle('mono','MONO',true),
    knob('main','STEREO LEVEL',0,100,80,'%'),knob('volume','PHONES LEVEL',0,100,65,'%')
  ],
  routes:(v,_power,connected)=>[
    ...range(2).flatMap(n=>{
      const gain=v['gain'+n]-(v['pad'+n]?26:0);
      return [
        route('mic'+n,'pre'+n,'Мікрофонний преамп',db(gain)),
        route('line'+n,'pre'+n,'Лінійний вхід',db(gain)),
        ...range(2).filter(side=>v.mono||side===n).map(side=>route('pre'+n,'mix'+side,v.mono?'MONO':'STEREO',v['level'+n]/100))
      ];
    }),
    ...[3,5].flatMap(n=>[
      route('line'+n,'mix1','L',v['level'+n]/100),
      route('line'+(n+1),'mix2','R',v['level'+n]/100),
      ...(!connected.has('line'+(n+1))?[route('line'+n,'mix2','L/MONO → R',v['level'+n]/100)]:[])
    ]),
    ...range(2).flatMap(n=>[
      route('mix'+n,'main'+n,'STEREO LEVEL → XLR',v.main/100),
      route('mix'+n,'jack'+n,'STEREO LEVEL → TRS',v.main/100),
      route('mix'+n,'phones','PHONES LEVEL',v.volume/100*.707)
    ])
  ]
};

const ha400 = {
  id:'ha400',name:'Behringer HA400',category:'Моніторинг',kind:'di',
  url:'https://mediadl.musictribe.com/media/PLM/data/docs/P0386/HA400_M_EN.pdf',
  notes:'Кожен із чотирьох виходів отримує спільний сигнал і має свій LEVEL. У симуляторі рівні умовні.',
  ports:[input('in','INPUT','TRS','line'),...range(4).map(n=>output('out'+n,'PHONES '+n,'TRS','phones'))],
  controls:range(4).map(n=>knob('level'+n,'LEVEL '+n,0,100,65,'%')),
  routes:v=>range(4).map(n=>route('in','out'+n,'LEVEL '+n,v['level'+n]/100))
};

const prodi = {
  ...prod2,
  id:'prodi',name:'Radial ProDI',
  url:'https://www.radialeng.com/wp-content/uploads/2026/02/ProDI-ProD2-Manual-WEB-02-2026.pdf#page=7',
  notes:'Один пасивний канал. THRU паралельний входу, а PAD −15 dB діє перед трансформатором. Ground Lift показує стан перемикача.',
  ports:prod2.ports.filter(p=>p.id.endsWith('1')),
  controls:prod2.controls.filter(c=>c.id==='pad1'||c.id==='lift'),
  routes:v=>prod2.routes(v).filter(e=>e.from.endsWith('1'))
};

const nt1={
  ...microphone('nt15gen','RØDE NT1 5th Generation','https://rode.com/en/microphones/studio-condenser/nt1-5th-generation',-32,335,true),
  notes:'XLR працює за наявності +48 V. Через USB-C тестовий сигнал можна записати у віртуальний ноутбук. DSP і 32-bit float поза моделлю.',
  ports:[output('xlr','XLR OUT','XLR-M','mic',{phantom:'required'}),port('usb','USB-C','both','USB-C','usb',{usbAudio:{playback:0,capture:1}})],
  routes:()=>[route('capsule','xlr','Капсуль → XLR'),route('capsule','capture:1','Капсуль → USB')]
};

const catalogHelpers={input,output,port,knob,toggle,db,route,range};

export const devices = [
  umc, zed, mg06, atem, di,
  microphone('podmic','RØDE PodMic','https://edge.rode.com/pdf/page/1869/modules/4579/podmic_datasheet.pdf',-57,196),
  microphone('sm58','Shure SM58','https://www.shure.com/en-US/docs/guide/sm58',-54.5,245),
  microphone('sm57','Shure SM57','https://www.shure.com/en-US/docs/guide/SM57',-56,294),
  microphone('at2020','Audio-Technica AT2020','https://docs.audio-technica.com/eu/at2020_english.pdf',-37,392,true),
  microphone('sm7b','Shure SM7B','https://pubs.shure.com/view/guide/SM7B/en-US.pdf#page=10',-59,260),
  microphone('beta52a','Shure Beta 52A','https://pubs.shure.com/view/guide/BETA52A/en-US.pdf#page=5',-64,82),
  microphone('km184','Neumann KM 184','https://www.neumann.com/en-li/products/microphones/km-184-series-180/',20*Math.log10(.015),523,true),
  laptop, genericPhones, utility, guitar, crown, jbl, hs8,
  ...[5,7].map(n=>({...hs8,id:'hs'+n,name:'Yamaha HS'+n,url:'https://data.yamaha.com/files/download/other_assets/4/793644/VHM5490_HS8I_En_OM_D0_views.pdf'})),
  prod2, prodi, ha400, drums,
  ...buildMixers({input,output,knob,toggle,db,route,port}),
  ...catalogInstruments(catalogHelpers),
  ...catalogConversion(catalogHelpers),
  ...catalogProcessing(catalogHelpers),
  microphone('d112mkii','AKG D112 MKII','https://nl.akg.com/on/demandware.static/-/Sites-masterCatalog_Harman/default/dwef0475a5/pdfs/AKG_d112_mkII_cutsheet.pdf',-55,92),
  nt1,
  microphone('r121','Royer R-121','https://www.royerlabs.com/r-121',-47,163),
  microphone('rtam','dbx RTA-M','https://dbxpro.com/en-US/products/rta-m',-43,1000,true),
  microphone('e906','Sennheiser e 906','https://assets.sennheiser.com/global-downloads/file/10886/SP_1215_v1.0_e_906_Product_Specification_EN.pdf',20*Math.log10(.0015),218)
];
export const byId = Object.fromEntries(devices.map(d=>[d.id,d]));
export const parameters = model => Object.fromEntries(model.controls.map(c=>[c.id,c.value]));
