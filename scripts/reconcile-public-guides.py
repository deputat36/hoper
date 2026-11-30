from pathlib import Path
import subprocess as sp
import re
MAIN='dcd7de2da8877acb3bba84f30427d1eb34621676'
OLD='4aa832ac49f0736315b469809849e5cbb11d9b92'
def original(ref,p):
    return sp.check_output(['git','show',ref+':'+p]).decode()
def save(p,s):
    Path(p).write_text(s,encoding='utf-8')
def rep(s,a,b):
    if a not in s: raise ValueError('Missing anchor: '+a[:100])
    return s.replace(a,b,1)
# Reconcile handwritten files explicitly. Generated pages use the current main as a base.
p='index.html'
s=original(MAIN,p)
old=original(OLD,p)
s=rep(s,'<script type="module" src="./app.js?v=insights-v1"></script>','<link rel="modulepreload" href="./data/catalog.js?v=places-18">\n  <script type="module" src="./app.js?v=guide-31"></script>')
s=rep(s,'<a href="#routes">Маршруты</a>','<a href="/marshruty/">Маршруты</a>')
s=rep(s,'placeholder="Место или город"','placeholder="Место, город или занятие"')
s=rep(s,'<a href="#routes" class="hero-action">','<a href="/marshruty/" class="hero-action">')
s=rep(s,'<div id="category-options" class="categories" role="group" aria-label="Категории мест"></div>','<div id="category-options" class="categories" role="group" aria-label="Категории мест"></div>\n      <div id="compare-catalog" class="guide-actions" hidden><a href="/sravnenie/" class="button outline">Сравнить жильё</a></div>')
pat=r'<section id="routes" class="route-section"[\s\S]*?</section>'
s=re.sub(pat,lambda _:re.search(pat,old).group(),s,count=1)
assert '/media/photos/vorona-khoper-2024.webp' in s and 'photo-requests' in s
save(p,s)
p='app.js'
s=original(MAIN,p)
old=original(OLD,p)
s=rep(s,"from './search.js';","from './search.js?v=guide-31';")
s=re.sub(r'function routeCard\(route\) \{[\s\S]*?\n\}\n\n(?=function routeDetail)', '',s,count=1)
a=s.index('const prepared = ')
z=s.index('\nfunction updateSaved()',a)
a2=old.index('const prepared = ')
z2=old.index('\nfunction updateSaved()',a2)
s=s[:a]+old[a2:z2]+s[z:]
s=rep(s,'function renderFilters(listMode) {','function renderFilters(listMode) {\n  $(\'compare-catalog\').hidden = state.category !== \'stay\' || state.tripOnly || state.savedOnly;')
s=rep(s,"$('routes-grid').innerHTML = catalog.routes.map(routeCard).join('');\n",'')
assert 'Фото пока нет' in s
save(p,s)
p='guide.css'
save(p,original(MAIN,p)+'\n.routes-grid .route-card h3 a { text-decoration-color: #9eaf9e; text-underline-offset: .17em; }\n')
p='scripts/build-place-cards.mjs'
s=original(MAIN,p)
s=rep(s,"import { fields, placeType } from './place-types.mjs';","import { fields, placeType } from './place-types.mjs';\nimport { buildPublicGuides } from './public-guides.mjs';")
s=rep(s,'aria-label="Поделиться карточкой" title="Поделиться карточкой" hidden>${icon(\'share\')}</button>\n</div>','aria-label="Поделиться карточкой" title="Поделиться карточкой" hidden>${icon(\'share\')}</button>${place.category === \'stay\' ? \'\\n<a class="button outline" href="/sravnenie/?add=\' + escape(place.id) + \'">Сравнить жильё</a>\' : \'\'}\n</div>')
save(p,s+'\nawait buildPublicGuides(catalog, sourceIndex);\n')
p='scripts/browser-smoke.mjs'
s=original(MAIN,p)
old=original(OLD,p)
a=old.index("  assert(!await page.evaluate(()=>performance")
z=old.index("  await go(page,'/podborki/pool/');",old.index("  await page.clock.setFixedTime(new Date('2028",a))
s=rep(s,"  await page.clock.setFixedTime(new Date('2028-01-01T12:00:00Z'));\n",old[a:z])
a=old.index("  await go(phone,'/sravnenie/")
z=old.index("  await mobile.close();",a)
s=rep(s,"  await mobile.close();",old[a:z]+"  await mobile.close();")
a=old.index('  for (const width of [360,430,768,1024,1920])')
z=old.index('  const nojs =',a)
s=rep(s,'  const nojs =',old[a:z]+'  const nojs =')
s=rep(s,'  await nojs.close();',"  await go(staticPage,'/marshruty/');\n  assert.equal(await staticPage.locator('.route-card a').count(),13);\n  await nojs.close();")
# Photo queue tests now reflect absence of covers rather than a frozen count.
save(p,s)
p='search.js'
s=Path(p).read_text()
s=rep(s,"const placeWords = words([place.area, place.region, place.address, place.visual, categoryLabel,","const placeWords = words([place.area, place.region, place.address, place.visual, categoryLabel,")
# Add an intent term only for explicitly described family visits, not generic family history.
s=rep(s,"  return {\n    place,\n    names: namesWithLatin,","  const visitText = normalize([place.lead, place.intro, place.see, place.visit, ...(place.intents || [])].join(' '));\n  if (/(?:^| )семейн\\p{L}* (?:поездк|прогулк|отдых|посещ|маршрут|досуг)/u.test(visitText)) placeWords.push('дет');\n  return {\n    place,\n    names: namesWithLatin,")
save(p,s)
p='scripts/check-public-guides.mjs'
s=Path(p).read_text()
s=rep(s,"assert(searchPlaces(prepared, queryTerms('Куда пойти с детьми в Борисоглебске')).matches.length > 1);","const family = searchPlaces(prepared, queryTerms('Куда пойти с детьми в Борисоглебске')).matches;\nassert(family.length > 1);\nassert(family.some(entry=>entry.place.id==='bsk-crafts'),'Family visit intent should find House of Crafts');\nconst unrelated = prepareSearch({name:'Дом',locality:'Борисоглебск',intro:'Семейная коллекция предметов'},'История');\nassert.equal(searchPlaces([unrelated],queryTerms('с детьми')).matches.length,0);")
save(p,s)
# Resolve generated page conflicts using current documentary-photo versions.
handled={'index.html','app.js','guide.css','scripts/build-place-cards.mjs','scripts/browser-smoke.mjs'}
conflicts=sp.check_output(['git','diff','--name-only','--diff-filter=U']).decode().splitlines()
for p in conflicts:
    if p in handled: continue
    if p.endswith('/index.html') and (p.startswith('mesta/') or p.startswith('marshruty/')):
        save(p,original(MAIN,p))
    elif p in {'podborki/'+id+'/index.html' for id in ['bath','food','guided','parking','pool']}:
        save(p,original(OLD,p))
    else: raise ValueError('Unexpected merge conflict: '+p)
# Current photos and public queue must not regress.
assert Path('scripts/photo-queue.mjs').is_file()
assert Path('media/photos/gubari-znamensky-2014.webp').is_file()
