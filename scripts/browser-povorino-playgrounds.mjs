import assert from 'node:assert/strict';

export default async function checkPovorinoPlaygrounds(browser, base, width) {
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile, ignoreHTTPSErrors: true,
  });
  try {
    await context.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
    const page = await context.newPage();
    const ids = ['povorino-victory-park', 'povorino-yubileyny-square'];
    const warning = /Устранение нарушений не подтверждено/;
    await page.addInitScript(stops => localStorage.setItem('prikhoperye100.trip.v1', JSON.stringify(stops)), ids);
    assert.equal((await page.goto(base + '/goroda/povorino/')).status(), 200);
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    assert.equal(await page.locator('meta[property="og:description"]').getAttribute('content'), description);
    assert.doesNotMatch(description, /Для прогулки выберите/);
    for (const id of ids) {
      const path = '/mesta/' + id + '/';
      assert.equal(await page.locator(`[data-city-place="${id}"] a`).getAttribute('href'), path);
      assert.equal((await page.goto(base + path)).status(), 200);
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), 'https://prikhoperye.tosborisoglebsk.ru' + path);
      assert.match(await page.locator('.place-quick-facts').innerText(), warning);
      await page.locator('.place-quick-facts a[href="#evidence-povorino-playgrounds-inspection-2026"]').click();
      await page.locator('#evidence-povorino-playgrounds-inspection-2026 a').waitFor({ state: 'visible' });
      assert.equal((await page.goto(base + '/?place=' + id)).status(), 200);
      const detail = page.locator('#detail[open]');
      await detail.waitFor({ state: 'visible' });
      assert.match(await detail.innerText(), /Состояние игрового оборудования уточняется/);
      await page.goto(base + '/goroda/povorino/');
    }
    await page.goto(base + '/#planner');
    await page.locator('#trip-readiness-open').click();
    for (const id of ids) {
      const stop = page.locator(`[data-readiness-stop="${id}"]`);
      await stop.locator('a[href="https://reputation.su/sudrf/400281815"]').waitFor({ state: 'visible' });
      assert.match(await stop.innerText(), warning);
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2));
  } finally {
    await context.close();
  }
}
