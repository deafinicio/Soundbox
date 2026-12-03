import {expect,test} from '@playwright/test';

const port=(page,name)=>page.locator('[data-port="'+name+'"]');
const section=(page,name)=>page.locator('[data-node="interface"] [data-section="'+name+'"]');

async function open(page){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.goto('/');
  await expect(page.locator('#nodes > .node')).toHaveCount(5);
  await expect(page.locator('#wires .hit')).toHaveCount(3);
  return errors;
}

test('desktop start, catalog, cabling, X-ray and playback',async({page},info)=>{
  const errors=await open(page);
  await page.screenshot({path:info.outputPath('desktop.png')});
  await port(page,'pod/xlr').focus();
  await expect(page.locator('#board')).toHaveClass(/focus-wire/);
  await expect(page.locator('[data-cable="w1"].wire')).toHaveClass(/focused-wire/);
  await expect(page.locator('[data-cable="w2"].wire')).toHaveCSS('opacity','0.25');
  await page.getByRole('searchbox').fill('Генератор');
  await page.getByRole('button',{name:'Генератор сигналу',exact:true}).click();
  await expect(page.locator('#nodes > .node')).toHaveCount(6);
  await port(page,'interface/main1').click();
  await port(page,'interface/mic2').click();
  await expect(page.locator('#wires .hit')).toHaveCount(4);
  await page.locator('#xray').click();
  await expect(page.locator('.stage-graph').first()).toBeVisible();
  await page.locator('#audio').click();
  if(process.env.SOUNDBOX_NO_AUDIO_DEVICE){
    await expect(page.locator('#status')).toContainText('Браузер не зміг увімкнути тестовий звук');
  }else{
    await expect(page.locator('#audio')).toHaveAttribute('aria-pressed','true');
    await page.locator('#audio').click();
  }
  await expect(page.locator('#audio')).toHaveAttribute('aria-pressed','false');
  expect(errors).toEqual([]);
});

test('section anchors, cable replacement and grouped undo',async({page},info)=>{
  const errors=await open(page);
  await expect(section(page,'digital')).toHaveAttribute('aria-expanded','false');
  const path=page.locator('[data-wire="w2"]');
  const collapsed=await path.getAttribute('d');
  await expect(section(page,'digital')).toContainText('1 кабель');
  await section(page,'digital').click();
  await expect(path).not.toHaveAttribute('d',collapsed);
  await page.locator('#back').click();
  await expect(section(page,'digital')).toHaveAttribute('aria-expanded','false');
  const gain=page.locator('[data-node="interface"] [data-ctrl="gain1"]');
  const starting=await gain.inputValue();
  await gain.focus();
  for(let i=0;i<4;i++)await gain.press('ArrowRight');
  await expect(gain).not.toHaveValue(starting);
  await gain.press('Control+z');
  await expect(gain).toHaveValue(starting);
  await port(page,'pod/xlr').click();
  await port(page,'interface/mic2').click();
  await expect(page.locator('#status')).toContainText('Замінено кабель');
  await expect(page.locator('[data-wire="w1"]')).toHaveCount(0);
  await page.locator('#back').click();
  await expect(page.locator('[data-wire="w1"]')).toHaveCount(1);
  await page.locator('[data-select-cable="w1"]').click();
  await expect(page.locator('[data-reading="w1"]')).toBeVisible();
  await page.screenshot({path:info.outputPath('cable-level.png')});
  expect(errors).toEqual([]);
});

for(const [width,height] of [[390,844],[360,740]])test(`mobile tabs and touch targets at ${width}×${height}`,async({page},info)=>{
  await page.setViewportSize({width,height});
  const errors=await open(page);
  const nav=page.getByRole('navigation',{name:'Робочі вкладки'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await expect(nav.getByRole('button',{name:'Полотно'})).toHaveAttribute('aria-pressed','true');
  const jack=await port(page,'pod/xlr').boundingBox();
  expect(jack.width).toBeGreaterThanOrEqual(40);
  expect(jack.height).toBeGreaterThanOrEqual(39.9);
  await page.locator('#zoom-in').click();
  await expect(page.locator('#zoom-value')).toHaveText('75%');
  await page.locator('#zoom-out').click();
  await expect(page.locator('#zoom-value')).toHaveText('65%');
  await page.screenshot({path:info.outputPath('mobile-board.png')});
  await nav.getByRole('button',{name:'Обладнання'}).click();
  await page.getByRole('searchbox').fill('Генератор');
  await page.getByRole('button',{name:'Генератор сигналу',exact:true}).click();
  await expect(nav.getByRole('button',{name:'Полотно'})).toHaveAttribute('aria-pressed','true');
  await page.locator('[data-inspect]').last().click();
  await expect(nav.getByRole('button',{name:'Інспектор'})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#detail')).toContainText('Генератор сигналу');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.screenshot({path:info.outputPath('mobile-inspector.png')});
  expect(errors).toEqual([]);
});

test('text stays at 11 CSS pixels or larger across all equipment',async({page})=>{
  await open(page);
  await page.locator('#xray').click();
  const nodes=await page.evaluate(async()=>{
    const [{devices},{instance}]=await Promise.all([import('/src/devices.mjs'),import('/src/engine.mjs')]);
    return devices.map((model,i)=>instance('model'+i,model.id,30+(i%8)*900,35+Math.floor(i/8)*1800));
  });
  await page.addInitScript(patch=>localStorage.setItem('soundbox-patch-2',JSON.stringify(patch)),{nodes,wires:[]});
  await page.reload();
  await expect(page.locator('.node')).toHaveCount(nodes.length);
  await page.locator('#xray').click();
  const small=await page.evaluate(()=>{
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const problems=[];
    while(walker.nextNode()){
      const text=walker.currentNode, parent=text.parentElement;
      if(parent.closest('title,script,style'))continue;
      if(text.textContent.trim()&&parent.getClientRects().length&&parseFloat(getComputedStyle(parent).fontSize)<11){
        problems.push(text.textContent.trim());
      }
    }
    return problems;
  });
  expect(small).toEqual([]);
});
