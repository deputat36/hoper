import assert from 'node:assert/strict';

export default async function checkGeoLodging(browser,base,width){
  const mobile=width<768;
  const context=await browser.newContext({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile,
    ignoreHTTPSErrors:true,locale:'ru-RU'});
  try {
    await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
    const page=await context.newPage();
    const go=async path=>assert.equal((await page.goto(base+path,{waitUntil:'domcontentloaded'})).status(),200,path);
    const cases=[['chigorak-dk','chigorak-lepota'],['repnoe-druzhina','repnoe-slyudyanochka']];
    await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
    for(const [origin,stay] of cases){
      const href='/mesta/'+stay+'/';
      await go('/mesta/'+origin+'/');
      const recommended=page.locator('[data-lodging-id="'+stay+'"]');
      await recommended.waitFor();
      assert.match(await recommended.innerText(),/расстояние не уточнено/);
      assert.equal(await page.locator('[data-nearby-id="'+stay+'"]').count(),0);
      assert.equal(await recommended.locator('a').getAttribute('href'),href);
      await go('/?place='+origin);
      const quick=page.locator('#detail[open] a[href="'+href+'"]');
      await quick.waitFor();
      assert.equal(await quick.count(),1);
      assert.match(await quick.locator('..').innerText(),/расстояние не уточнено/);
    }
    const [origin,stay]=cases[0];
    await go('/?trip='+origin+'#planner');
    await page.locator('#incoming-trip-add').click();
    await page.locator('#trip-lodging summary').click();
    const choice=page.locator('#trip-lodging-list a[href="/mesta/'+stay+'/"]');
    await choice.waitFor();
    assert.match(await choice.locator('..').innerText(),/расстояние не уточнено/);
    assert(await page.locator('#trip-directions').isHidden());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));

    await page.clock.setFixedTime(new Date('2027-04-03T12:00:00Z'));
    await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));
    assert.equal(await choice.count(),0);
    await go('/mesta/'+origin+'/');
    assert(await page.locator('[data-lodging-id="'+stay+'"]').isHidden());
    assert(await page.locator('.place-sections a[href="#lodging-h"]').isHidden());
    await go('/?place='+origin);
    await page.locator('#detail[open]').waitFor();
    assert.equal(await page.locator('#detail a[href="/mesta/'+stay+'/"]').count(),0);
  } finally { await context.close(); }
}
