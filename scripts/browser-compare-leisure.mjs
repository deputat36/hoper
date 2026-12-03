import assert from 'node:assert/strict';
export default async function(browser,base,width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,ignoreHTTPSErrors:true,locale:'ru-RU'});
 try{
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage();
  const pick=page.locator('#comparison-place');
  const chosen=page.locator('#comparison-places');
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00+03:00'));
  await page.goto(base+'/temy/nochleg/');
  await page.getByRole('link',{name:'Сравнить жильё',exact:true}).click();
  await pick.waitFor();
  assert.equal(await pick.locator('option[value="vg-kazachiy-kray"]').count(),0);
  for(const id of ['bsk-stay-borisoglebsk','chigorak-lepota','repnoe-slyudyanochka']){
   await pick.selectOption(id);
   await page.locator('#comparison-form button').click();
   await chosen.locator('[data-remove="'+id+'"]').waitFor();
  }
  const slyudy=chosen.locator('li').filter({has:page.locator('[data-remove="repnoe-slyudyanochka"]')});
  assert.match(await slyudy.innerText(),/Отдых с возможностью ночлега/);
  assert.match(await slyudy.innerText(),/Точный вход или подъезд уточняйте/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2));
  await page.clock.setFixedTime(new Date('2027-04-15T12:00:00+03:00'));
  await page.reload();
  await chosen.locator('[data-remove="bsk-stay-borisoglebsk"]').waitFor();
  for(const id of ['chigorak-lepota','repnoe-slyudyanochka']){
   assert.equal(await chosen.locator('[data-remove="'+id+'"]').count(),0);
   assert.equal(await pick.locator('option[value="'+id+'"]').count(),0);
  }
 }finally{await context.close();}
}
