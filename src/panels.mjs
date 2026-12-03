const channels=n=>Array.from({length:n},(_,i)=>i+1);
const section=(id,title,ports=[],controls=[])=>({id,title,ports,controls});
const strip=(n,ports,controls)=>section('ch'+n,'CH '+n,ports,controls);

const panels={
  zed:{strips:[
    ...channels(6).map(n=>strip(n,['mic'+n,'line'+n],['gain'+n,...channels(4).map(aux=>'send'+aux+'_'+n),'pan'+n,'mute'+n,'fade'+n])),
    section('master','MASTER',['left','right',...channels(4).map(n=>'aux'+n)],['phantom','master'])
  ]},
  mg06:{strips:[
    ...channels(2).map(n=>strip(n,['mic'+n,'line'+n],['pad'+n,'gain'+n,'level'+n])),
    ...[3,5].map(n=>section('ch'+n,'CH '+n+'/'+(n+1),['line'+n,'line'+(n+1)],['level'+n])),
    section('master','MASTER',['main1','main2','jack1','jack2','phones'],['phantom','mono','main','volume'])
  ]},
  umc:{strips:channels(4).map(n=>strip(n,['mic'+n,'jack'+n,'insert'+n],['gain'+n,'pad'+n,'inst'+n])),sections:[
    section('monitor','Прямий моніторинг',['phones'],['mono','b','mix','volume']),
    section('main','Основні виходи',['main1','main2','trsmain1','trsmain2'],['main','phantom']),
    section('playback','Виходи Playback',channels(4).flatMap(n=>['pb'+n,'rca'+n])),
    section('digital','USB та MIDI',['usb','midiIn','midiOut'])
  ]},
  atem:{strips:[...channels(2).map(n=>section('mic'+n,'MIC '+n,['mic'+n],['line'+n,'gain'+n,'on'+n])),
    section('master','PROGRAM',[],['master'])],sections:[
    section('video','HDMI',['hdmi1','hdmi2','hdmi3','hdmi4','hdmi']),
    section('digital','Комутація',['usb','eth'])
  ]},
  crown:{strips:channels(2).map(n=>strip(n,['xlr'+n,'trs'+n,'rca'+n,'sp'+n],['level'+n])),
    sections:[section('power','Живлення',[],['power'])]},
  prod2:{strips:channels(2).map(n=>strip(n,['in'+n,'thru'+n,'out'+n],['pad'+n])),
    sections:[section('ground','Заземлення',[],['lift'])]},
  prodi:{sections:[section('di','Тракт DI',['in1','thru1','out1'],['pad1','lift'])]},
  ar133:{sections:[section('di','Тракт DI',['in','xlrin','link','out'],['pad','lift','battery'])]},
  ha400:{sections:[section('input','Вхід',['in'])],strips:channels(4).map(n=>strip(n,['out'+n],['level'+n])),inputFirst:true},
  laptop:{sections:[section('playback','Відтворення',['usb','usb2','phones'],channels(4).map(n=>'ch'+n))]},
  ...Object.fromEntries(['hs5','hs7','hs8'].map(id=>[id,{sections:[
    section('input','Вхід і рівень',['xlr','jack'],['level','power']),
    section('correction','Корекція АЧХ',[],['room','trim'])
  ]}]))
};

export function devicePanel(model){
  const panel=model.panel??panels[model.id];
  if(panel)return panel;
  return {sections:[
    section('inputs','Входи',model.ports.filter(p=>p.direction==='in').map(p=>p.id)),
    section('outputs','Виходи',model.ports.filter(p=>p.direction==='out').map(p=>p.id)),
    section('ports','Комутація',model.ports.filter(p=>p.direction==='both').map(p=>p.id)),
    section('controls','Керування',[],model.controls.map(c=>c.id))
  ].filter(group=>group.ports.length||group.controls.length)};
}

export const defaultCollapsed=model=>model==='umc'?['playback','digital']:[];
