// Read-only editorial audit based on the same place profiles as public cards.
// node scripts/check-profile-coverage.mjs --json
// Coverage measures linked editorial fields, not the truth or overall quality of a place.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import catalog from '../data/catalog.js';
import { fields, placeType, resolvePlaceProfileKey } from './place-types.mjs';

const hasText = value => typeof value === 'string' && value.trim().length > 0;
const collator = new Intl.Collator('ru');
const compare = (a,b) => collator.compare(a,b);
const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date+'T00:00:00Z')) &&
  new Date(date+'T00:00:00Z').toISOString().slice(0,10) === date;
function validSource(source) {
  if (!source || !hasText(source.label) || !hasText(source.url) || !validDate(source.checked)) return false;
  try {
    const url = new URL(source.url);
    return ['https:','http:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
function fieldStatus(facts, sources, key) {
  if (!Object.hasOwn(facts,key)) return 'missing';
  const fact = facts[key];
  return hasText(fact?.text) && typeof fact.source === 'string' &&
    Object.hasOwn(sources,fact.source) && validSource(sources[fact.source])
    ? 'linked' : 'review_source';
}
function summary(rows) {
  return {
    places: rows.length,
    allQuestionsLinked: rows.filter(r => r.questions.every(q=>q.status==='linked')).length,
    noQuestionsLinked: rows.filter(r=>r.questions.length>0&&r.questions.every(q=>q.status!=='linked')).length,
    questions: rows.reduce((n,r)=>n+r.questions.length,0),
    linked: rows.reduce((n,r)=>n+r.questions.filter(q=>q.status==='linked').length,0),
    missing: rows.reduce((n,r)=>n+r.questions.filter(q=>q.status==='missing').length,0),
    reviewSource: rows.reduce((n,r)=>n+r.questions.filter(q=>q.status==='review_source').length,0),
  };
}
function grouped(rows,key) {
  const groups = new Map();
  for (const row of rows) {
    const group = row[key];
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group).push(row);
  }
  return [...groups].sort(([a],[b])=>compare(a,b)).map(([value,list])=>({[key]:value,...summary(list)}));
}
export function buildProfileCoverage(catalog, editorial) {
  const sources = editorial.sources ?? {};
  const rows = catalog.places.map(place=>{
    const profileKey = resolvePlaceProfileKey(place);
    const profile = placeType(place);
    const facts = editorial.places?.[place.id]?.facts ?? {};
    const questionKeys = new Set(profile.checks.map(([key])=>key));
    const questions = profile.checks.map(([field,question])=>({
      field,label:fields[field]??field,question,status:fieldStatus(facts,sources,field)
    }));
    // Additional fields are suggestions, not requirements. Some are inapplicable.
    const suggestedFields = [...new Set(profile.priorities)].filter(field=>!questionKeys.has(field))
      .map(field=>({field,label:fields[field]??field,status:fieldStatus(facts,sources,field)}));
    return {id:place.id,name:place.name,path:place.path??null,region:place.region??'Не указано',
      area:place.area??'Не указано',locality:place.locality??'Не указано',profileKey,
      profileLabel:profile.label,access:place.access??null,questions,suggestedFields};
  }).sort((a,b)=>compare(a.region,b.region)||compare(a.area,b.area)||compare(a.locality,b.locality)||compare(a.name,b.name)||compare(a.id,b.id));
  const queue = rows.flatMap(row=>row.questions.filter(q=>q.status!=='linked').map(q=>({
    id:row.id,name:row.name,path:row.path,region:row.region,area:row.area,locality:row.locality,
    profileKey:row.profileKey,access:row.access,...q
  })));
  const byField = new Map();
  for(const row of rows) for(const q of row.questions){
    if(!byField.has(q.field))byField.set(q.field,{field:q.field,label:q.label,total:0,linked:0,missing:0,review_source:0});
    const group=byField.get(q.field);group.total++;group[q.status]++;
  }
  return {summary:summary(rows),byProfile:grouped(rows,'profileKey'),byRegion:grouped(rows,'region'),
    byField:[...byField.values()].sort((a,b)=>(b.missing+b.review_source)-(a.missing+a.review_source)||compare(a.label,b.label)),
    queue,rows};
}
function checkTotals(report){
  const s=report.summary;
  assert.equal(s.questions,s.linked+s.missing+s.reviewSource);
  assert.equal(report.queue.length,s.missing+s.reviewSource);
  assert.equal(new Set(report.rows.map(r=>r.id)).size,s.places);
  for(const groups of [report.byProfile,report.byRegion])
    for(const key of Object.keys(s))
      assert.equal(groups.reduce((n,g)=>n+g[key],0),s[key],key);
  assert.equal(report.byField.reduce((n,g)=>n+g.total,0),s.questions);
  assert.equal(report.byField.reduce((n,g)=>n+g.linked,0),s.linked);
  assert.equal(report.byField.reduce((n,g)=>n+g.missing,0),s.missing);
  assert.equal(report.byField.reduce((n,g)=>n+g.review_source,0),s.reviewSource);
}
const testCatalog={places:[
  {id:'fixture-profile-museum',name:'Музей',category:'museums',region:'А',access:'schedule'},
  {id:'fixture-profile-memorial',name:'Памятник',category:'history',region:'Б',access:'outdoor'},
  {id:'fixture-profile-camp',name:'Кемпинг',category:'stay',lodgingType:'camping',region:'Б',access:'booking'}
]};
const good={label:'Источник',url:'https://example.org/',checked:'2026-01-01'};
const testEditorial={sources:{good,bad:{...good,checked:'2026-02-30'}},places:{
  'fixture-profile-museum':{facts:{hours:{text:'Режим',source:'good'},tickets:{text:'Билеты',source:'bad'},
    exhibition:{text:'Экспозиция',source:'good'}}},
  'fixture-profile-memorial':{facts:{accessibility:{text:'Подход',source:'good'}}}
}};
const test=buildProfileCoverage(testCatalog,testEditorial);
checkTotals(test);
assert.equal(test.summary.places,3);
assert.equal(test.summary.questions,6);
assert.equal(test.summary.linked,2);
assert.equal(test.summary.missing,3);
assert.equal(test.summary.reviewSource,1);
assert.equal(test.summary.allQuestionsLinked,1);
assert.equal(test.summary.noQuestionsLinked,1);
assert.ok(test.queue.some(q=>q.field==='tickets'&&q.status==='review_source'));
assert.ok(test.queue.some(q=>q.profileKey==='campsite'&&q.field==='arrival'));
assert.ok(!test.queue.some(q=>q.field==='exhibition'));
assert.ok(test.rows.find(r=>r.id==='fixture-profile-museum').suggestedFields.some(q=>q.field==='exhibition'&&q.status==='linked'));

const editorial=JSON.parse(await readFile(new URL('../data/place-visits.json',import.meta.url),'utf8'));
const report=buildProfileCoverage(catalog,editorial);
checkTotals(report);
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));
else {
  console.log('Profile coverage — linked editorial questions only; gaps are review suggestions:');
  console.log(JSON.stringify(report.summary));
  console.table(report.byField);
}
