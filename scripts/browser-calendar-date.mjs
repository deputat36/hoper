import assert from 'node:assert/strict';

export default async function checkCalendarDate(browser,base,width){
  const mobile=width<768;
  const context=await browser.newContext({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile,
    timezoneId:'America/New_York',locale:'ru-RU',ignoreHTTPSErrors:true});
  try {
    await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
    const page=await context.newPage();
    const date=page.locator('#event-filter-date');
    const upcoming=page.locator('#afisha-upcoming [data-event-start]:visible');
    const empty=page.locator('#afisha-empty');
    const go=async path=>assert.equal((await page.goto(base+path,{waitUntil:'domcontentloaded'})).status(),200,path);
    await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
    await go('/afisha/?date=2026-12-04');
    await date.waitFor();
    assert.equal(await date.inputValue(),'2026-12-04');
    await page.locator('#pletenie-iz-ekolozy-2026-12-04').waitFor();
    assert((await upcoming.evaluateAll(rows=>rows.map(r=>r.dataset.eventStart))).every(start=>start.startsWith('2026-12-04')));
    await page.locator('#event-filter-kind').selectOption('Мастер-класс');
    assert.equal(new URL(page.url()).searchParams.get('date'),'2026-12-04');
    await date.fill('2099-01-01');
    await empty.waitFor();
    assert.match(await empty.innerText(),/По выбранным фильтрам/);
    await page.locator('#event-filters button[type="reset"]').click();
    assert.equal(await date.inputValue(),'');
    assert.equal(new URL(page.url()).searchParams.get('date'),null);

    await go('/afisha/?date=2026-11-28');
    await page.locator('#afisha-archive #tsarevna-lyagushka-2026-11-28').waitFor();
    assert(await empty.isHidden());
    await go('/afisha/?date=2026-12-04#golos-epokhi-2026-12-18');
    await page.locator('#golos-epokhi-2026-12-18').waitFor();
    assert.equal(await date.inputValue(),'');
    assert.equal(new URL(page.url()).searchParams.get('date'),null);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
  } finally { await context.close(); }
}
