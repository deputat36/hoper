import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../data/catalog.js';
import {eventRows} from '../event-core.js';
import {stopKey} from '../trip.js';
import {tripEventKey} from '../trip-events.js';
import {patchCalendar} from './event-pages.mjs';

export async function checkSessionStatuses(browser,base,width){
 const fixture={schemaVersion:1,events:{'test-series':{title:'Проверка сеансов',kind:'Спектакль',minimumAge:null},
  'test-other-series':{title:'Проверка фильтров',kind:'Мастер-класс',minimumAge:null}},
  occurrences:[1,2,3,4].map(n=>({id:'test-session-'+n,eventId:n===4?'test-other-series':'test-series',venueId:n===4?'bsk-crafts':'bsk-drama',
   start:'2027-01-0'+n+'T13:00:00+03:00',end:'2027-01-0'+n+'T14:00:00+03:00',status:'scheduled',
   source:{label:'Тестовый источник',url:'https://example.com/',checked:null}}))};
 const template=await readFile(new URL('../afisha/index.html',import.meta.url),'utf8');
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,
  ignoreHTTPSErrors:true,timezoneId:'America/New_York',locale:'ru-RU'});
 try{
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==base)return route.abort();
   if(url.pathname==='/afisha/')return route.fulfill({contentType:'text/html; charset=utf-8',body:patchCalendar(template,eventRows(fixture,catalog))});
   if(url.pathname==='/data/events.json')return route.fulfill({json:fixture});
   return route.continue();
  });
  await context.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('Clipboard denied');}}}));
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-29T12:00:00Z'));
  const go=async path=>assert.equal((await page.goto(base+path)).status(),200,path);
  const row=n=>page.locator('#test-session-'+n);
  const toggle=n=>row(n).locator('[data-event-toggle]');
  await go('/afisha/');
  assert.match(await row(1).locator('time').innerText(),/13:00/);
  await toggle(1).click();
  await toggle(2).click();
  await page.evaluate(key=>localStorage.setItem(key,'["bsk-museum"]'),stopKey);
  await go('/#planner');
  await page.locator('#trip-save-open').click();
  await page.locator('#trip-library-name').fill('Проверка сеансов');
  await page.locator('#trip-library-save').click();
  await page.locator('#trip-library-list [data-library-action="open"]').waitFor();

  fixture.occurrences[0].status='cancelled';
  fixture.occurrences[1].status='postponed';
  await go('/afisha/#test-session-2');
  assert(await page.locator('#afisha-archive').evaluate(el=>el.open));
  assert.match(await row(1).innerText(),/Отменено/);
  assert.match(await row(2).innerText(),/Перенесено/);
  assert.equal(await toggle(1).getAttribute('aria-pressed'),'true');
  assert.equal(await toggle(2).getAttribute('aria-pressed'),'true');
  await toggle(3).click();
  assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),tripEventKey),
   {'test-session-1':null,'test-session-2':null,'test-session-3':null});
  await go('/#planner');
  const session=n=>page.locator('#trip-event-list > li').filter({has:page.locator('[data-remove-event="test-session-'+n+'"]')});
  await session(3).locator('[data-event-minutes]').waitFor();
  for(const [n,status] of [[1,/Сеанс отменён/],[2,/Сеанс перенесён/]]){
   assert.match(await session(n).innerText(),status);
   assert.match(await session(n).innerText(),/Прежняя дата: .*13:00 · местное время/);
   assert.equal(await session(n).locator('[data-event-minutes], [data-event-venue-add]').count(),0);
  }
  assert.match(await session(3).innerText(),/13:00 · местное время/);
  await page.locator('#trip-copy').click();
  const copied=await page.locator('#trip-text').inputValue();
  assert.match(copied,/Сеанс отменён/);
  assert.match(copied,/Сеанс перенесён/);
  await page.locator('#trip-print-open').click();
  const printed=await page.locator('#trip-print-content').innerText();
  assert.match(printed,/Сеанс отменён/);
  assert.match(printed,/Сеанс перенесён/);
  await page.locator('#trip-print-close').click();
  await session(1).locator('button[data-remove-event]').click();
  await session(2).locator('button[data-remove-event]').click();
  assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),tripEventKey),{'test-session-3':null});
  await go('/afisha/#test-session-1');
  assert.equal(await toggle(1).count(),0);
  assert.equal(await toggle(2).count(),0);
  assert.equal(await toggle(3).getAttribute('aria-pressed'),'true');
  // A shared session URL must not be hidden by an incompatible venue filter.
  const kind=encodeURIComponent('Спектакль');
  await go('/afisha/?venue=bsk-crafts&kind='+kind+'#test-session-2');
  await page.waitForFunction(()=>document.activeElement.id==='test-session-2');
  assert(await row(2).isVisible());
  assert(await page.locator('#afisha-archive').evaluate(el=>el.open));
  assert.equal(await page.locator('#event-filter-venue').inputValue(),'');
  assert.equal(await page.locator('#event-filter-kind').inputValue(),'Спектакль');
  assert(!new URL(page.url()).searchParams.has('venue'));
  // An intentional filter change must not be undone by the old anchor on reload.
  await page.locator('#event-filter-venue').selectOption('bsk-crafts');
  assert(await row(2).isHidden());
  assert.equal(new URL(page.url()).hash,'#afisha-calendar');
  await page.reload();
  assert.equal(await page.locator('#event-filter-venue').inputValue(),'bsk-crafts');
  assert(await row(2).isHidden());
  // A subsequent explicit session anchor takes precedence again.
  await page.evaluate(()=>{location.hash='test-session-3';});
  await page.waitForFunction(()=>document.activeElement.id==='test-session-3');
  assert(await row(3).isVisible());
  assert.equal(await page.locator('#event-filter-venue').inputValue(),'');
  assert.equal(await page.locator('#event-filter-kind').inputValue(),'Спектакль');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
  await go('/#planner');
  await page.locator('#trip-library-open').click();
  await page.locator('#trip-library-list li').filter({hasText:'Проверка сеансов'}).locator('[data-library-action="open"]').click();
  assert.match(await session(1).innerText(),/Сеанс отменён/);
  assert.match(await session(2).innerText(),/Сеанс перенесён/);
  assert.equal(await session(3).count(),0);
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
}
