const inset=8;
const gutter=18;

function intersects(x,y,width,height,box){
  return x<box.x+box.width+gutter&&x+width+gutter>box.x&&
    y<box.y+box.height+gutter&&y+height+gutter>box.y;
}

export function placePanel(panel,occupied){
  const x=Math.max(inset,panel.x),y=Math.max(inset,panel.y);
  const {width,height}=panel;
  const canPlace=(left,top)=>!occupied.some(box=>intersects(left,top,width,height,box));
  if(canPlace(x,y))return {...panel,x,y};

  const xs=new Set([x,inset]),ys=new Set([y,inset]);
  for(const box of occupied){
    xs.add(box.x+box.width+gutter);
    ys.add(box.y+box.height+gutter);
    const left=box.x-width-gutter,above=box.y-height-gutter;
    if(left>=inset)xs.add(left);
    if(above>=inset)ys.add(above);
  }
  let best=null,bestScore=Infinity;
  for(const left of xs)for(const top of ys){
    const score=(left-x)**2+(top-y)**2;
    if(score>=bestScore||!canPlace(left,top))continue;
    best={...panel,x:left,y:top};
    bestScore=score;
  }
  return best;
}
