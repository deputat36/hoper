import assert from 'node:assert/strict';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf1sAAAAASUVORK5CYII=', 'base64');
const yandexHost = 'https://tiles.api-maps.yandex.ru';
const fixtureKey = 'browser-fixture';
const target = '/?view=map&map-place=bsk-museum#catalog';

export async function checkMapProviders(browser, base) {
  for (const width of [320, 390, 1440]) {
    const mobile = width < 500;
    const context = await browser.newContext({
      viewport: { width, height: mobile ? 844 : 900 },
      isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1,
      geolocation: { latitude: 51.36, longitude: 42.08, accuracy: 25 },
      permissions: ['geolocation'],
    });
    const requests = [];
    const unexpected = [];
    let fail = false;
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === base) return route.continue();
      if (url.origin === 'https://tile.openstreetmap.org') return route.fulfill({ contentType: 'image/png', body: png });
      if (url.origin === yandexHost) {
        requests.push(url);
        return fail ? route.abort() : route.fulfill({ contentType: 'image/png', body: png });
      }
      if (/(^|\.)yandex\.(ru|net|com)$/.test(url.hostname)) unexpected.push(url.hostname);
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    context.on('page', child => child.on('pageerror', error => errors.push(String(error))));
    page.on('pageerror', error => errors.push(String(error)));
    try {
      const yandex = page.locator('#layer-yandex');
      const osm = page.locator('#layer-roads');
      const scheme = page.locator('#layer-scheme');
      const preview = page.locator('#map-preview h3 a[href="/mesta/bsk-museum/"]');
      const attribution = page.locator('#map-yandex-attribution');
      if (width === 390) {
        await page.goto(base + target);
        await preview.waitFor();
        assert(await yandex.isHidden());
        assert.equal(await osm.getAttribute('aria-pressed'), 'true');
        assert.equal(requests.length, 0);
      }
      await context.route('**/map-provider-config.js?*', route => route.fulfill({
        contentType: 'text/javascript',
        body: `export const yandexClientConfig = { enabled: true, key: '${fixtureKey}' };`,
      }));
      if (width === 320) {
        await context.route('**/media/yandex-tiles-logo-ru.svg', route => route.abort());
        await page.goto(base + target);
        await preview.waitFor();
        assert(await yandex.isHidden());
        assert.equal(requests.length, 0);
        await context.unroute('**/media/yandex-tiles-logo-ru.svg');
      }
      await page.goto(base + target);
      await yandex.waitFor();
      await preview.waitFor();
      const markerLayout = await page.locator('#map-pins [aria-expanded="true"]').evaluateAll(
        nodes => nodes.map(node => node.getAttribute('style')),
      );
      assert(markerLayout.length > 0);
      await yandex.click();
      assert.equal(await yandex.getAttribute('aria-expanded'), 'true');
      assert.equal(await page.locator('#map-yandex-accept').evaluate(el => el === document.activeElement), true);
      assert.equal(requests.length, 0);
      await page.locator('#map-yandex-decline').click();
      assert.equal(await yandex.getAttribute('aria-expanded'), 'false');
      assert(await attribution.isHidden());
      assert.equal(requests.length, 0);
      await yandex.click();
      await page.locator('#map-yandex-accept').click();
      await attribution.waitFor();
      await page.locator('#map-tiles img.loaded').first().waitFor();
      assert.equal(await yandex.getAttribute('aria-pressed'), 'true');
      assert.equal(await attribution.locator('a').first().getAttribute('href'), 'https://yandex.ru/maps/');
      assert.deepEqual(await page.locator('#map-pins [aria-expanded="true"]').evaluateAll(
        nodes => nodes.map(node => node.getAttribute('style')),
      ), markerLayout);
      const attributionBox = await attribution.boundingBox();
      const previewBox = await page.locator('#map-preview').boundingBox();
      assert(previewBox.y + previewBox.height <= attributionBox.y + 1, 'Preview must leave attribution unobstructed');

      await page.locator('#map-share-view').click();
      const shared = new URL(await page.locator('#map-share-url').inputValue());
      const view = shared.searchParams.get('mapview').split(',');
      assert.equal(view.length, 7);
      assert.equal(view[0], '1');
      assert.equal(view[4], 'roads');
      assert.equal(view[6], 'bsk-museum');
      assert(!/yandex|consent|browser-fixture/i.test(shared.href));
      const recipient = await context.newPage();
      try {
        await recipient.goto(shared.href);
        await recipient.locator('#layer-yandex').waitFor();
        assert.equal(await recipient.locator('#layer-roads').getAttribute('aria-pressed'), 'true');
        assert(await recipient.locator('#map-yandex-attribution').isHidden());
      } finally {
        await recipient.close();
      }
      await page.locator('#map-share-close').click();
      await page.locator('#map-fullscreen-toggle').click();
      assert(await page.locator('#map-fullscreen[open] #map-yandex-attribution').isVisible());
      await page.locator('#map-locate').click();
      await page.locator('#map-nearby-toggle').waitFor();
      assert(await page.locator('#map-share-view').isDisabled());
      await page.locator('#map-location-hide').click();
      await page.locator('#map-fullscreen-toggle').click();
      await page.locator('#map-preview [data-preview-close]').click();
      await page.locator('#zoom-in').click();
      await scheme.click();
      const stopped = requests.length;
      await new Promise(resolve => setTimeout(resolve, 240));
      assert.equal(requests.length, stopped, 'Switching to the scheme must cancel queued Yandex requests');
      assert(await attribution.isHidden());
      assert.equal(await page.locator('#map-tiles img').count(), 0);

      fail = true;
      await yandex.click();
      await page.locator('#map-yandex-accept').click();
      await page.getByText('Карта дорог недоступна. Показана схема', { exact: true }).waitFor();
      await page.locator('#map-pins .map-pin').first().waitFor();
      await osm.click();
      await page.locator('#map-tiles img.loaded').first().waitFor();
      assert(await attribution.isHidden());
      assert.deepEqual(unexpected, []);
      assert.deepEqual(errors, []);
      assert(requests.length > 1);
      for (const url of requests) {
        assert.equal(url.pathname, '/v1/tiles/');
        assert.equal(url.searchParams.get('projection'), 'web_mercator');
        assert.equal(url.searchParams.get('apikey'), fixtureKey);
        const [x, y, z] = ['x', 'y', 'z'].map(key => Number(url.searchParams.get(key)));
        assert([x, y, z].every(Number.isInteger) && z >= 4 && z <= 16 && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z);
      }
      console.log(`Map providers ${width}px: consent, requests, preview, fullscreen, geolocation, public v1 and fallback passed`);
    } finally {
      await context.close();
    }
  }
}
