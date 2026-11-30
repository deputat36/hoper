import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:8765';
const browser = await chromium.launch({headless:true});
const problems = [];
const visible = async (page, selector) => page.locator(selector).first().waitFor({state:'visible'});
const go = async (page, path) => {
  const response = await page.goto(base+path, {waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200,path);
};
const localOnly = async context => {
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
};
const watch = page => {
  page.on('pageerror',error=>problems.push(String(error)));
  page.on('response',r=>{if(r.url().startsWith(base+'/')&&r.status()>=400)problems.push(r.status()+' '+r.url())});
};
const overflow = async page => {
  const result = await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
  assert(result.scroll<=result.width+2, 'Horizontal overflow at '+page.url()+': '+JSON.stringify(result));
};
try {
  const desktop = await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU',timezoneId:'Europe/Moscow'});
  await localOnly(desktop);
  const page = await desktop.newPage();watch(page);
  // A fixed editorial date makes tests independent of later evidence expiry.
  await page.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'));
  await go(page,'/?cat=stay&feature=pool%2Cheated_pool#catalog');
  await visible(page,'#card-grid a[href="/mesta/kalinino-solnechny/"]');
  assert.equal(await page.locator('.hero-figure img').getAttribute('src'),'/media/photos/vorona-khoper-2024.webp');
  assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
  assert.equal(await page.locator('#card-grid img[src^="/media/places/"]').count(),0);
  await visible(page,'#card-grid .place-image-placeholder');
  await visible(page,'[data-remove-filter="feature:pool"]');
  await visible(page,'[data-remove-filter="feature:heated_pool"]');
  await page.locator('#open-filters').click();
  assert(await page.locator('#feature-options input[value="pool"]').isChecked());
  assert(await page.locator('#feature-options input[value="heated_pool"]').isChecked());
  await page.locator('#close-filters').click();
  await page.locator('[data-remove-filter="feature:heated_pool"]').click();
  assert.equal(new URL(page.url()).searchParams.get('feature'),'pool');
  await go(page,'/?q=Aysberg#catalog');
  await visible(page,'#card-grid a[href="/mesta/bsk-iceberg/"]');
  await page.locator('#clear-query').click();
  await page.locator('#map-view').click();
  await visible(page,'#map-panel');
  await visible(page,'#map-pins button');
  await page.locator('#list-view').click();
  await visible(page,'#card-grid .place-card');
  await go(page,'/mesta/kalinino-solnechny/');
  await visible(page,'#insights-h');
  await visible(page,'.place-photo-request a');
  assert.equal(await page.locator('img[src^="/media/places/"]').count(),0);
  assert.equal(await page.locator('#insights-h').count(),1);
  await page.locator('[data-guide-trip]').click();
  assert.equal(await page.locator('[data-guide-trip]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-guide-save]').click();
  assert.equal(await page.locator('[data-guide-save]').getAttribute('aria-pressed'),'true');
  await go(page,'/#planner');
  await visible(page,'#trip-stops li');
  assert((await page.locator('#trip-stops').innerText()).includes('Солнечн'));
  await go(page,'/pomoch/?place=kalinino-solnechny&topic=visit');
  await visible(page,'#contribution-form');
  assert.equal(await page.locator('#contribution-place').inputValue(),'kalinino-solnechny');
  await page.locator('#contribution-message').fill('Тестовый черновик. Не отправлять.');
  await page.locator('#contribution-form button[type=submit]').click();
  await visible(page,'#contribution-result');
  assert((await page.locator('#contribution-text').inputValue()).includes('Тестовый черновик'));
  await go(page,'/pomoch/#photo-requests');
  await visible(page,'#photo-filters');
  await page.locator('#photo-category').selectOption('stay');
  assert.equal(await page.locator('#photo-groups [data-photo-id]:visible').count(),16);
  await page.locator('#photo-query').fill('Макашевка');
  assert.equal(await page.locator('#photo-groups [data-photo-id]:visible').count(),1);
  await visible(page,'#photo-groups [data-photo-id="makashevka-dvoriki"]');
  const photoDownload=page.waitForEvent('download');
  await page.locator('#photo-download').click();
  assert.equal((await photoDownload).suggestedFilename(),'prikhoperye-photo-assignments.txt');
  await page.locator('#photo-groups [data-photo-id="makashevka-dvoriki"] a.button').click();
  assert.equal(await page.locator('#contribution-topic').inputValue(),'photo');
  assert.equal(await page.locator('#contribution-place').inputValue(),'makashevka-dvoriki');
  await visible(page,'#contribution-photo-hint');
  // Never submit a real proposal to the external service.
  for(const [path,selector] of [
    ['/tools/editor/','#editor'],
    ['/tools/editor/research.html','#research'],
    ['/tools/editor/relations.html','#workspace'],
    ['/tools/editor/workspace.html','#workspace']
  ]){
    await go(page,path);
    await visible(page,selector);
    if(path==='/tools/editor/workspace.html'){
      await visible(page,'#coverage-categories .coverage-row');
      await visible(page,'#coverage-questions-list .queue-item');
      await page.locator('#question-category').selectOption('stay');
      assert(await page.locator('#coverage-questions-list .queue-item').count()>0,'Stay question queue is empty');
      await page.locator('#question-query').fill('Хопёр');
      assert(await page.locator('#coverage-questions-list .queue-item').count()>0,'Editorial question search failed');
      await page.locator('#question-query').fill('');
      const questionsDownload=page.waitForEvent('download');
      await page.locator('#download-questions').click();
      assert.equal((await questionsDownload).suggestedFilename(),'internal-editorial-questions.json');
      await page.locator('#batch-size').selectOption('5');
      assert((await page.locator('#batch-prompt').inputValue()).includes('metadata'));
      const promptDownload=page.waitForEvent('download');
      await page.locator('#download-prompt').click();
      assert.match((await promptDownload).suggestedFilename(),/^editor-[0-9a-f]{8}-prompt\.txt$/);
      const assignmentDownload=page.waitForEvent('download');
      await page.locator('#download-assignment').click();
      assert.match((await assignmentDownload).suggestedFilename(),/^editor-[0-9a-f]{8}-assignment\.json$/);
      const coverageDownload=page.waitForEvent('download');
      await page.locator('#download-coverage').click();
      assert.equal((await coverageDownload).suggestedFilename(),'internal-editorial-coverage.json');
    }
  }
  await go(page,'/podborki/');
  await visible(page,'a[href="/podborki/pool/"]');
  await go(page,'/podborki/pool/');
  await visible(page,'#collection-results [data-place-id="kalinino-solnechny"]');
  assert.equal(await page.locator('#collection-results li').count(),2);
  assert(!await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>new URL(r.name).pathname==='/data/catalog.js')));
  await go(page,'/marshruty/');
  assert.equal(await page.locator('.route-card').count(),13);
  await page.locator('.route-card a[href="/marshruty/varvarino-nature/"]').click();
  await visible(page,'.breadcrumbs a[href="/marshruty/"]');
  await go(page,'/?q='+encodeURIComponent('куда пойти с детьми в Борисоглебске')+'#catalog');
  await visible(page,'#card-grid h3 a[href="/mesta/bsk-crafts/"]');
  await go(page,'/mesta/kalinino-solnechny/');
  await page.locator('a[href="/sravnenie/?add=kalinino-solnechny"]').click();
  await visible(page,'#comparison-places [data-remove="kalinino-solnechny"]');
  await page.locator('#comparison-place').selectOption('hoper-reserve-camping');
  await page.locator('#comparison-form button').click();
  assert.equal(await page.locator('#comparison-places li').count(),2);
  assert((await page.locator('#comparison-conditions').innerText()).includes('Условия доступа зависят от тарифа'));
  await visible(page,'.comparison-state.no');
  await visible(page,'.comparison-state.neutral');
  await page.reload();
  await visible(page,'#comparison-places [data-remove="hoper-reserve-camping"]');
  await page.locator('[data-remove="hoper-reserve-camping"]').click();
  assert.equal(await page.locator('#comparison-places li').count(),1);
  await page.clock.setFixedTime(new Date('2028-01-01T12:00:00Z'));
  await go(page,'/sravnenie/');
  await page.getByText('Требует сверки',{exact:true}).first().waitFor({state:'visible'});
  await go(page,'/podborki/pool/');
  await page.waitForFunction(()=>document.getElementById('collection-status').textContent.includes('Сейчас нет мест'));
  assert.equal(await page.locator('#collection-results li').count(),0);
  await go(page,'/mesta/kalinino-solnechny/');
  await visible(page,'#insights-h');
  await page.getByText('Требует повторной проверки',{exact:true}).first().waitFor({state:'visible'});
  assert.equal(await page.locator('.insight-collections').count(),0);
  await go(page,'/?cat=stay&feature=pool#catalog');
  await visible(page,'#empty-state');
  assert.equal(await page.locator('#card-grid .place-card').count(),0);
  await go(page,'/territorii/');
  await visible(page,'#geo-query');
  await page.locator('#geo-query').fill('Макашевка');
  await visible(page,'.geo-locality[data-locality="Макашевка"]');
  assert.equal(await page.locator('.geo-locality:visible').count(),1);
  await page.locator('#geo-query').fill('Солнечный');
  const visibleGeoNames=await page.locator('[data-geo-place]:visible').allTextContents();
  assert(visibleGeoNames.length>0);
  assert(visibleGeoNames.every(name=>name.toLocaleLowerCase('ru').includes('солнечный')));
  assert((await page.locator('#geo-count').textContent()).endsWith('мест: '+visibleGeoNames.length));
  await page.locator('#geo-query').fill('несуществующее-место-987654321');
  assert.equal(await page.locator('.geo-locality:visible').count(),0);
  assert((await page.locator('#geo-count').textContent()).includes('Ничего не найдено'));
  await page.locator('#geo-query').fill('');
  assert.equal(await page.locator('.geo-locality li[hidden]').count(),0);
  assert((await page.locator('#geo-count').textContent()).endsWith('мест: 273'));
  await page.locator('#geo-region').selectOption('Воронежская область');
  await page.locator('#geo-area').selectOption('Борисоглебский городской округ');
  const districtGroups=page.locator('.geo-locality:visible');
  assert(await districtGroups.count()>1);
  assert((await districtGroups.evaluateAll(groups=>groups.every(g=>g.dataset.region==='Воронежская область'&&g.dataset.area==='Борисоглебский городской округ'))));
  await page.locator('#geo-query').fill('Макашевка');
  assert.equal(await districtGroups.count(),1);
  const filteredUrl=new URL(page.url());
  assert.equal(filteredUrl.searchParams.get('q'),'Макашевка');
  assert.equal(filteredUrl.searchParams.get('area'),'Борисоглебский городской округ');
  await page.reload();
  await visible(page,'#geo-query');
  assert.equal(await page.locator('#geo-query').inputValue(),'Макашевка');
  assert.equal(await page.locator('#geo-area').inputValue(),'Борисоглебский городской округ');
  assert.equal(await districtGroups.count(),1);
  await page.locator('.geo-region-nav a[href="#region-saratovskaya-oblast"]').click();
  await visible(page,'#region-saratovskaya-oblast');
  assert.equal(await page.locator('#geo-query').inputValue(),'');
  assert.equal(await page.locator('#geo-area').inputValue(),'');
  await page.locator('#geo-region').selectOption('Воронежская область');
  await page.locator('#geo-area').selectOption('Борисоглебский городской округ');
  await page.locator('#geo-region').selectOption('Тамбовская область');
  assert.equal(await page.locator('#geo-area').inputValue(),'');
  assert.equal(await page.locator('#geo-area option[value="Борисоглебский городской округ"]').count(),0);
  await page.locator('#geo-reset').click();
  assert((await page.locator('#geo-count').textContent()).endsWith('мест: 273'));
  assert.equal(new URL(page.url()).search,'');
  await overflow(page);
  await desktop.close();
  const mobile = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'ru-RU'});
  await localOnly(mobile);
  const phone = await mobile.newPage();watch(phone);
  await phone.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'));
  await go(phone,'/');
  await visible(phone,'#card-grid .place-card');
  await overflow(phone);
  await phone.locator('#open-filters').click();
  await visible(phone,'#filter-dialog');
  await overflow(phone);
  await phone.locator('#close-filters').click();
  await go(phone,'/mesta/kalinino-solnechny/');
  await visible(phone,'#insights-h');
  await overflow(phone);
  await go(phone,'/pomoch/#photo-requests');
  await phone.locator('#photo-category').selectOption('stay');
  await overflow(phone);
  await go(phone,'/sravnenie/?add=hoper-reserve-camping');
  await visible(phone,'#comparison-conditions .comparison-metric');
  await phone.locator('#comparison-place').selectOption('kalinino-solnechny');
  await phone.locator('#comparison-form button').click();
  await overflow(phone);
  await mobile.close();
  for (const width of [360,430,768,1024,1920]) {
    const context = await browser.newContext({viewport:{width,height:880},deviceScaleFactor:1});
    await localOnly(context);
    const view = await context.newPage();watch(view);
    await view.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'));
    for (const [path, selector] of [
      ['/','#catalog-title'],['/marshruty/','.route-card'],['/podborki/parking/','#collection-results li'],
      ['/sravnenie/?add=kalinino-solnechny','.comparison-metric'], ['/mesta/hoper-reserve/','#visit-h'],
      ['/mesta/bsk-museum/','#visit-h'],['/mesta/bsk-drama/','#visit-h'],
      ['/mesta/bsk-city-park/','#visit-h'],['/afisha/','#guide-content'],['/pomoch/','#contribution-form'],
    ]) {
      await go(view,path);
      await visible(view,selector);
      await overflow(view);
    }
    await context.close();
  }
  const nojs = await browser.newContext({javaScriptEnabled:false});
  await localOnly(nojs);
  const staticPage = await nojs.newPage();watch(staticPage);
  await go(staticPage,'/mesta/kalinino-solnechny/');
  await visible(staticPage,'#insights-h');
  await visible(staticPage,'#sources-h');
  await go(staticPage,'/podborki/pool/');
  await visible(staticPage,'#collection-results [data-place-id="kalinino-solnechny"]');
  assert((await staticPage.locator('#collection-status').innerText()).includes('Редакционный снимок'));
  await go(staticPage,'/mesta/bsk-museum/');
  await visible(staticPage,'#nearby-h');
  await visible(staticPage,'[data-nearby-id]');
  await visible(staticPage,'#plans-h');
  await go(staticPage,'/territorii/');
  assert.equal(await staticPage.locator('[data-geo-place]').count(),273);
  await visible(staticPage,'.geo-locality summary');
  await go(staticPage,'/goroda/borisoglebsk/');
  await visible(staticPage,'#city-overview-h');
  assert.equal(await staticPage.locator('[data-city-place]').count(),60);
  await visible(staticPage,'#locality-routes-h');
  await go(staticPage,'/marshruty/');
  assert.equal(await staticPage.locator('.route-card a').count(),13);
  await nojs.close();
  assert.deepEqual(problems,[]);
  console.log('Browser smoke: desktop filters, search, map, trip, favorites, draft, all local editor entry points, mobile overflow and static card passed.');
} finally { await browser.close(); }
