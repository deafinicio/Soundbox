// Relative amplitude used by the simulator. Unity is the overload threshold.
const colors=[
  [-60,[51,142,86]],
  [-24,[78,194,106]],
  [-12,[134,219,93]],
  [-6,[241,211,68]],
  [-2,[255,147,55]],
  [0,[255,69,69]]
];

export function cableMeter(level){
  const value=Number.isFinite(level)?Math.max(0,level):0;
  const db=Math.max(-60,Math.min(0,20*Math.log10(value)));
  const high=colors.findIndex(([threshold])=>db<=threshold);
  const [floor,start]=colors[Math.max(0,high-1)];
  const [ceiling,end]=colors[high];
  const portion=ceiling===floor?0:(db-floor)/(ceiling-floor);
  const rgb=start.map((value,i)=>Math.round(value+(end[i]-value)*portion));
  const intensity=(db+60)/60;
  return {
    db,
    width:3+3*intensity,
    overload:value>=1,
    color:`rgb(${rgb.join(',')})`,
    glow:Number((1+7*intensity**2).toFixed(2)),
    opacity:Number((.6+.4*intensity).toFixed(2))
  };
}
