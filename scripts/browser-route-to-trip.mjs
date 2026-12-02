import assert from 'node:assert/strict';

export async function checkRouteToTrip(browser, base, width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,
  ignoreHTTPSErrors:true,locale:'ru-RU'});
 try{
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const go=async path=>assert.equal((await page.goto(base+path)).status(),200,path);
  const overflow=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
  const stopLinks=page.locator('.trip-stop-name');
  const ordered=async()=>{await stopLinks.first().waitFor();return stopLinks.evaluateAll(links=>links.map(a=>a.pathname));};
  const city='/marshruty/borisoglebsk-center/';
  const trail='/mesta/hoper-legends-trail/';
  const stops=['/mesta/bsk-museum/','/mesta/bsk-deribezov/','/mesta/bsk-gallery/','/mesta/bsk-volkonsky-lamp/'];
  const mode=page.locator('#trip-mode');
  const timeFor=id=>page.locator('#visit-time-'+id);
  const importCity=async()=>{
   await go(city);
   await page.getByRole('link',{name:'Открыть план на полдня'}).click();
   await page.locator('#incoming-trip-stops a').last().waitFor();
   assert.deepEqual(await page.locator('#incoming-trip-stops a').evaluateAll(links=>links.map(a=>a.pathname)),stops);
   await page.locator('#incoming-trip-add').click();
  };

  await importCity();
  assert.deepEqual(await ordered(),stops);
  assert.equal(await mode.inputValue(),'pd');
  await page.locator('#trip-time-open').click();
  await timeFor('bsk-museum').fill('47');
  await timeFor('bsk-museum').press('Tab');
  assert.equal(await timeFor('bsk-volkonsky-lamp').inputValue(),'');
  assert.match(await page.locator('#trip-time-total').innerText(),/итог неполный/);
  await page.locator('#trip-time-close').click();
  await page.locator('.trip-stop-name').first().click();
  assert.equal(new URL(page.url()).pathname,stops[0]);
  const museumToggle=page.locator('[data-guide-trip="bsk-museum"]');
  await museumToggle.waitFor();
  assert.match(await museumToggle.innerText(),/В маршруте — убрать/);
  const museumPlanner=page.locator('[data-guide-planner-link]');
  await museumPlanner.waitFor();
  assert.equal(await museumPlanner.getAttribute('href'),'/#planner');
  await overflow();
  // A non-selected ordinary card gets a contextual link only after adding.
  await go('/mesta/bsk-city-park/');
  const parkToggle=page.locator('[data-guide-trip="bsk-city-park"]');
  await parkToggle.waitFor();
  const parkPlanner=page.locator('[data-guide-planner-link]');
  assert(await parkPlanner.isHidden());
  await parkToggle.click();
  await parkPlanner.waitFor();
  assert.match(await parkToggle.innerText(),/В маршруте — убрать/);
  await overflow();
  await page.reload();
  await parkPlanner.waitFor();
  await parkToggle.click();
  assert(await parkPlanner.isHidden());
  assert.equal(await parkToggle.getAttribute('aria-pressed'),'false');
  await go('/mesta/bsk-museum/');
  await page.locator('[data-guide-planner-link]').click();
  assert.deepEqual(await ordered(),stops);
  await mode.selectOption('auto');

  await go('/marshruty/#route-trails-h');
  await page.locator('.trail-card a[href="'+trail+'"]').click();
  await page.locator('[data-guide-trip="hoper-legends-trail"]').click();
  assert.equal(await page.getByRole('link',{name:'Открыть мой маршрут',exact:true}).count(),1);
  await page.getByRole('link',{name:'Открыть мой маршрут',exact:true}).click();
  assert.deepEqual(await ordered(),[...stops,trail]);
  await importCity();
  assert.match(await page.locator('#toast').innerText(),/Все остановки уже есть/);
  await go(city);
  await page.getByRole('link',{name:'Открыть все пять остановок'}).click();
  await page.locator('#incoming-trip-add').click();
  const combined=[...stops,trail,'/mesta/bsk-drama/'];
  assert.deepEqual(await ordered(),combined);
  assert.equal(await mode.inputValue(),'auto');
  await overflow();

  await page.locator('#trip-save-open').click();
  await page.locator('#trip-library-name').fill('Город и тропа');
  await page.locator('#trip-library-name').press('Enter');
  const saved=page.locator('#trip-library-list li').filter({hasText:'Город и тропа'}).locator('[data-library-action="open"]');
  await saved.waitFor();
  await page.locator('#trip-library-new').click();
  await page.reload();
  await page.locator('#trip-library-open').click();
  await saved.click();
  await page.locator('#trip-library-close').click();
  assert.deepEqual(await ordered(),combined);
  assert.equal(await mode.inputValue(),'auto');
  await page.locator('#trip-time-open').click();
  assert.equal(await timeFor('bsk-museum').inputValue(),'47');
  assert.equal(await timeFor('bsk-volkonsky-lamp').inputValue(),'');
  assert.equal(await timeFor('hoper-legends-trail').inputValue(),'180');
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
}
