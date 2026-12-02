const range=n=>Array.from({length:n},(_,i)=>i+1);
const ah='https://www.allen-heath.com/content/uploads/2023/06/';
const x32='https://www.behringer.com/en/products/';

const analog=[
  {
    id:'wz4162',name:'Allen & Heath MixWizard WZ4 16:2',mono:16,stereo:0,main:'XLR-M',aux:6,wizard:true,
    url:ah+'AP8665_1WZ412_16_user_guide.pdf'
  },
  {
    id:'efx12',name:'Soundcraft EFX12',mono:12,stereo:2,main:'XLR-M',aux:1,fx:true,switchPre:true,
    url:'https://www.soundcraft.com/en/product_documents/efxepm-ug-20101130-pdf-10548b07-2a55-4da7-99fd-357dfcf60d60'
  },
  {
    id:'vlz1604',name:'Mackie 1604VLZ4',mono:16,stereo:0,main:'TRS',subs:true,
    url:'https://mackie.com/img/file_resources/1604VLZ4_OM.pdf'
  },
  {
    id:'q1202',name:'Behringer Xenyx Q1202USB',mono:4,stereo:4,main:'TS',fx:true,rotary:true,
    url:'https://cdn-media.empowertribe.com/3754078040d343d2aeee44359c2f5d9b/8849411702814.pdf'
  }
];
const digital=[
  {id:'sq5',name:'Allen & Heath SQ-5',xlr:12,trs:2,buses:12,
    url:'https://www.allen-heath.com/content/uploads/2023/05/SQ-5-Technical-Datasheet_G.pdf'},
  {id:'qu16',name:'Allen & Heath Qu-16',xlr:12,linePairs:3,lineMono:true,buses:7,fixed:true,
    url:ah+'Qu-16-v1.8-Chrome-Technical-Datasheet.pdf'},
  {id:'x32compact',name:'Behringer X32 Compact',xlr:8,buses:16,url:x32+'0603-AAB'},
  {id:'x32producer',name:'Behringer X32 Producer',xlr:8,buses:16,url:x32+'0603-ADP'},
  {id:'m32rlive',name:'Midas M32R Live',xlr:8,buses:16,url:'https://midasconsoles.com/en/products/0603-AEP'},
  {id:'dm3',name:'Yamaha DM3',xlr:8,comboFrom:13,buses:6,url:'https://data.yamaha.com/files/download/other_assets/6/1626436/DM3_RM_En_C0.pdf'},
  {id:'rodecaster2',name:'RØDECaster Pro II',mono:4,xlr:0,trs:2,comboFrom:1,headphones:4,buses:0,
    url:'https://rode.com/en/products/rodecaster-pro-ii'}
];

export function buildMixers({input,output,port,knob,toggle,db,route}){
  const group=(id,title,ports,controls)=>({id,title,ports:ports.map(p=>p.id),controls:controls.map(c=>c.id)});
  const level=(id,label,value=75)=>knob(id,label,0,100,value,'%');
  const fader=(id,label)=>({...level(id,label),fader:true});
  const line=(id,label,format='TRS')=>input(id,label,format,'line',format==='TRS'?{alt:'TS'}:{});
  const lineOut=(id,label,format='TRS')=>output(id,label,format,'line',format==='TRS'?{alt:'TS'}:{});
  const pan=(v,side)=>side===1?Math.min(1,1-v/100):Math.min(1,1+v/100);
  function device(profile,detail,groups,routes){
    return {
      id:profile.id,name:profile.name,category:'Мікшери',kind:'console',url:profile.url,notes:detail,
      panel:{bankSize:8,strips:groups.filter(g=>g.strip),sections:groups.filter(g=>!g.strip)},
      ports:groups.flatMap(g=>g.portList),controls:groups.flatMap(g=>g.controlList),routes
    };
  }
  function block(id,title,ports,controls,strip=false){
    return {...group(id,title,ports,controls),portList:ports,controlList:controls,strip};
  }
  const analogModels=analog.map(profile=>{
    const {mono,stereo,aux=0,fx,subs,rotary,switchPre,wizard}=profile;
    const sends=[...range(aux).map(n=>({id:'aux'+n,label:'AUX '+n})),...(fx?[{id:'fx',label:'FX SEND'}]:[])];
    const channels=[...range(mono).map(n=>({id:n,title:'CH '+n})),...range(stereo).map(n=>({id:mono+n,title:'ST '+n,stereo:true}))];
    const groups=channels.map(ch=>{
      const n=ch.id;
      const ports=ch.stereo?[line('left'+n,'L/MONO'),line('right'+n,'R')]:
        [input('mic'+n,'MIC','XLR-F','mic',{phantom:'phantom'}),line('line'+n,'LINE')];
      const controls=[
        ...(!ch.stereo?[knob('gain'+n,ch.title+' · GAIN',0,60,30)]:[]),
        ...sends.map(send=>level(send.id+'ch'+n,ch.title+' · '+send.label,0)),
        knob('pan'+n,ch.title+' · '+(ch.stereo?'BAL':'PAN'),-100,100,0,'%'),
        ...(!rotary?[toggle('mute'+n,ch.title+' · MUTE')]:[]),
        ...(wizard?[toggle('pre'+n,ch.title+' · AUX 3–4 PRE')]:[]),
        ...(subs?[toggle('assign12_'+n,ch.title+' · SUB 1–2'),toggle('assign34_'+n,ch.title+' · SUB 3–4'),toggle('mainOn'+n,ch.title+' · MAIN',true)]:[]),
        rotary?level('fade'+n,ch.title+' · LEVEL'):fader('fade'+n,ch.title+' · FADER')
      ];
      return block('ch'+n,ch.title,ports,controls,true);
    });
    groups.push(block('master','MAIN MIX',[
      ...range(2).map(n=>lineOut('main'+n,'MAIN '+(n===1?'L':'R'),profile.main)),
      output('phones','PHONES','TRS','phones')
    ],[toggle('phantom','+48 V'),fader('master','MAIN MIX'),level('phonesLevel','PHONES')]));
    if(sends.length)groups.push(block('send','AUX / FX',sends.map(s=>lineOut(s.id,s.label,rotary?'TS':'TRS')),switchPre?[toggle('auxPre','AUX 1 · PRE',true)]:[]));
    if(subs)groups.push(block('subs','SUB 1–4',range(4).map(n=>lineOut('sub'+n,'SUB '+n)),range(4).map(n=>fader('subLevel'+n,'SUB '+n))));
    return device(profile,
      'Змодельовано аналогові входи, панораму, рівні й виходи, показані на панелі. EQ, ефекти, USB, inserts і додаткові режими моніторингу поза цією моделлю.',
      groups,(v,_power,connected)=>[
        ...channels.flatMap(ch=>{
          const n=ch.id;
          const active=Number(!v['mute'+n]);
          const amplitude=v['fade'+n]/100*active;
          const entries=ch.stereo?[
            ['left'+n,'chL'+n],['right'+n,'chR'+n],...(!connected.has('right'+n)?[['left'+n,'chR'+n]]:[])
          ]:[['mic'+n,'pre'+n],['line'+n,'pre'+n]];
          const outs=ch.stereo?['chL'+n,'chR'+n]:['pre'+n,'pre'+n];
          return [
            ...entries.map(([p,stage])=>route(p,stage,ch.stereo?'Стереовхід':'Преамп',ch.stereo?1:db(v['gain'+n]-(p.startsWith('line')?20:0)))),
            ...range(2).flatMap(side=>{
              const gain=amplitude*pan(v['pan'+n],side);
              const stage=outs[side-1];
              return [
                route(stage,'mix'+side,'MAIN',gain*Number(!subs||v['mainOn'+n])),
                ...(subs?[
                  route(stage,'submix'+side,'SUB 1–2',gain*Number(v['assign12_'+n])),
                  route(stage,'submix'+(side+2),'SUB 3–4',gain*Number(v['assign34_'+n]))
                ]:[])
              ];
            }),
            ...sends.flatMap(s=>{
              const beforeFade=switchPre&&s.id==='aux1'&&v.auxPre || wizard&&(s.id==='aux1'||s.id==='aux2'||((s.id==='aux3'||s.id==='aux4')&&v['pre'+n]));
              return [...new Set(outs)].map(stage=>route(stage,s.id,beforeFade?'AUX · PRE':'AUX / FX · POST',
                v[s.id+'ch'+n]/100*(beforeFade?active:amplitude)/(ch.stereo?2:1)));
            })
          ];
        }),
        ...range(2).flatMap(n=>[
          route('mix'+n,'main'+n,'MAIN MIX',v.master/100),
          route('mix'+n,'phones','PHONES',v.master*v.phonesLevel/10000*.707)
        ]),
        ...(subs?range(4).map(n=>route('submix'+n,'sub'+n,'SUB '+n,v['subLevel'+n]/100)):[])
      ]);
  });
  const digitalModels=digital.map(profile=>{
    const mono=profile.mono??16;
    const protocol=['x32compact','x32producer','m32rlive'].includes(profile.id)?'aes50':profile.id==='sq5'?'dx':null;
    const transport=protocol==='dx'?'SLink / DX':'AES50 A';
    const {xlr,trs=0,buses,linePairs=0,lineMono,comboFrom=Infinity,headphones=1,fixed}=profile;
    const mixNames=fixed?['MIX 1','MIX 2','MIX 3','MIX 4','MIX 5–6','MIX 7–8','MIX 9–10']:range(buses).map(k=>'MIX '+k);
    const groups=range(mono).map(n=>{
      const trim=profile.id==='rodecaster2'?{mode:'inst'+n}:{};
      const ports=[input('mic'+n,'MIC '+n,'XLR-F','mic',{phantom:'phantom',phantomControl:'phantom'+n}),
        ...(lineMono||n>=comboFrom?[input('line'+n,'LINE '+n,'TRS','line',{alt:'TS',...trim})]:[])];
      return block('ch'+n,'CH '+n,ports,[
        knob('gain'+n,'CH '+n+' · GAIN',0,60,30),toggle('phantom'+n,'CH '+n+' · +48 V'),
        ...(profile.id==='rodecaster2'?[toggle('inst'+n,'CH '+n+' · INST')]:[]),
        knob('pan'+n,'CH '+n+' · PAN',-100,100,0,'%'),toggle('mute'+n,'CH '+n+' · MUTE'),
        ...(buses?[{id:'send'+n,label:'CH '+n+' · MIX SEND',value:'OFF',options:['OFF',...mixNames]}]:[]),
        fader('fade'+n,'CH '+n+' · FADER')
      ],true);
    });
    for(const n of range(linePairs)){
      groups.push(block('st'+n,'ST '+n,[line('st'+n+'L','L'),line('st'+n+'R','R')],[fader('stLevel'+n,'ST '+n+' · FADER')],true));
    }
    if(protocol)groups.push(block('digital',transport,[port('stage',transport,'both','RJ45',protocol,{channels:16,streamRole:'mixer'})],[
      toggle('remote','КАНАЛИ 1–16 ЗІ СТЕЙДЖБОКСА')
    ]));
    groups.push(block('master','MASTER',[],[profile.id==='rodecaster2'?level('master','MONITOR LEVEL'):fader('master','MAIN MIX')]));
    const busNames=['OFF','MAIN L','MAIN R',...mixNames];
    const outputs=range(xlr+trs).map(n=>{
      const format=n<=xlr?'XLR-M':'TRS';
      const bus=fixed?(n<=2?'MAIN '+(n===1?'L':'R'):n<=6?'MIX '+(n-2):'MIX '+(n-2-(n-1)%2)+'–'+(n-1-(n-1)%2)+' '+(n%2?'L':'R')):
        n===xlr+trs-1?'MAIN L':n===xlr+trs?'MAIN R':'OFF';
      const label=fixed?bus:profile.id==='rodecaster2'?'MONITOR '+(n===1?'L':'R'):'OUT '+n+' '+(format==='XLR-M'?'XLR':'TRS');
      groups.push(block('out'+n,label,[lineOut('out'+n,label,format)],
        !fixed&&buses?[{id:'patch'+n,label:'OUT '+n+' · ДЖЕРЕЛО',value:bus,options:busNames}]:[]));
      return {n,bus};
    });
    groups.push(block('phones','PHONES',range(headphones).map(n=>output('phones'+n,headphones===1?'PHONES':'PHONES '+n,'TRS','phones')),
      range(headphones).map(n=>level('phonesLevel'+n,'PHONES '+n))));
    return device(profile,
      'Змодельовано аналогові канали, рівні та маршрутизацію до виходів. Вибір шини спрощено до одного посилу. DSP, USB й сцени поза моделлю.'+
      (protocol?' Порт '+transport+' працює із сумісним стейджбоксом. Перемикач призначає віддалені входи на канали 1–16, виходи пульта 1–8 дублюються на стейджбокс.':''),
      groups,v=>[
        ...range(mono).flatMap(n=>{
          const gain=v['fade'+n]/100*Number(!v['mute'+n]);
          const send=v['send'+n];
          const source=v.remote?'stage:rx:'+n:'pre'+n;
          return [
            route('mic'+n,'pre'+n,'Локальний преамп',db(v['gain'+n])),
            ...(lineMono||n>=comboFrom?[route('line'+n,'pre'+n,'Локальний LINE / INST',db(v['gain'+n]-20))]:[]),
            ...range(2).map(side=>route(source,'mix'+side,'MAIN',gain*pan(v['pan'+n],side))),
            ...(send&&send!=='OFF'?(send.includes('–')?range(2).map(side=>
              route(source,'bus'+send.slice(4)+' '+(side===1?'L':'R'),'Посил '+send,gain*pan(v['pan'+n],side))
            ):[route(source,'bus'+send.slice(4),'Посил '+send,gain)]):[])
          ];
        }),
        ...range(linePairs).flatMap(n=>range(2).map(side=>route('st'+n+(side===1?'L':'R'),'mix'+side,'ST '+n,v['stLevel'+n]/100))),
        ...outputs.flatMap(({n,bus})=>{
          const source=v['patch'+n]??bus;
          if(source==='OFF')return [];
          const main=source.startsWith('MAIN');
          return [route(main?'mix'+(source.endsWith('L')?1:2):'bus'+source.slice(4),'out'+n,source,main?v.master/100:1)];
        }),
        ...(protocol?range(8).map(n=>route('out'+n,'stage:tx:'+n,'Вихід → '+transport)):[]),
        ...range(headphones).flatMap(n=>range(2).map(side=>route('mix'+side,'phones'+n,'PHONES',(profile.id==='rodecaster2'?100:v.master)*v['phonesLevel'+n]/10000*.707)))
      ]);
  });
  return [...analogModels,...digitalModels];
}
