// Temporary isolated publication test. DO NOT MERGE.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const patch={
  "base": "9b5b12fcc96c3c486357a2ca963248634b61a62f",
  "sources": {
    "vk03-rybnikov-opening": {
      "url": "https://riavrn.ru/news/v-voronezhskoy-oblasti-otkryli-pamyatnik-nikolayu-rybnikovu/",
      "label": "РИА «Воронеж» · открытие памятника 6 августа 2017 года",
      "checked": "2026-12-04"
    },
    "vk03-rybnikov-orientation": {
      "url": "https://studio47.ru/polygraphy/buklet/495-karta-borisoglebska.html",
      "label": "Studio47 · туристическая карта, пункт 21",
      "checked": "2026-12-04"
    },
    "vk03-pushkin-art": {
      "url": "https://liski.riavrn.ru/news/v-centralnom-skvere-borisoglebska-poselilis-geroi-skazok-pushkina/",
      "label": "РИА «Воронеж» · арт-объект в Центральном сквере, 17.07.2024",
      "checked": "2026-12-04"
    },
    "vk03-airport-repair": {
      "url": "https://ria-glas.ru/2025/novosti/igor-polyanskij-rasskazal-o-svoem-pochine-cherez-oblastnoe-televidenie/",
      "label": "РИА «Глас-Медиа» · общественная инициатива на Аэродромной, 05.12.2025",
      "checked": "2026-12-04"
    }
  },
  "create": [
    {
      "id": "bsk-rybnikov-monument",
      "place": {
        "id": "bsk-rybnikov-monument",
        "name": "Памятник Николаю Рыбникову",
        "category": "history",
        "region": "Воронежская область",
        "area": "Борисоглебский городской округ",
        "locality": "Борисоглебск",
        "address": "у кинотеатра «Победа», перекрёсток улиц Бланской и Народной",
        "intro": "Памятник народному артисту РСФСР Николаю Рыбникову, уроженцу Борисоглебска, открыли 6 августа 2017 года возле кинотеатра «Победа».",
        "see": "Монумент работы скульптора Виктора Грищенко напоминает о связи города с советским кинематографом. Среди известных фильмов с участием Рыбникова — «Девчата», «Высота» и «Весна на Заречной улице».",
        "visit": "Ориентируйтесь на кинотеатр «Победа» на Бланской. Точная точка подхода и состояние площадки не проверены на месте; соблюдайте правила доступа.",
        "access": "outdoor",
        "aliases": [
          "Памятник актёру Рыбникову"
        ],
        "intents": [
          "памятник николаю рыбникову борисоглебск",
          "памятник рыбникову у кинотеатра победа",
          "уроженцы борисоглебска советское кино"
        ]
      },
      "facts": {
        "period": {
          "text": "Памятник открыли 6 августа 2017 года. Автор монумента — скульптор Виктор Грищенко.",
          "source": "vk03-rybnikov-opening"
        },
        "location": {
          "text": "На туристической карте памятник указан у кинотеатра «Победа», на пересечении Народной и Бланской.",
          "source": "vk03-rybnikov-orientation"
        }
      },
      "related": [
        "bsk-pobeda",
        "bsk-drama"
      ]
    }
  ],
  "update": [
    {
      "id": "bsk-central-square",
      "facts": {
        "facilities": {
          "text": "В июле 2024 года к 225-летию Пушкина в сквере установили композицию со скамейкой, золотой рыбкой и учёным котом. Сохранность арт-объекта уточняйте на месте.",
          "source": "vk03-pushkin-art"
        }
      },
      "search_terms": [
        "скамейка сказок пушкина борисоглебск",
        "золотая рыбка ученый кот центральный сквер"
      ]
    },
    {
      "id": "bsk-airport-square",
      "facts": {
        "format": {
          "text": "В конце 2025 года местные жители по инициативе Игоря Полянского отремонтировали детскую площадку на Аэродромной. Это часть истории сквера, а не подтверждение нынешнего состояния игровых элементов.",
          "source": "vk03-airport-repair"
        }
      },
      "search_terms": [
        "детская площадка самолет борисоглебск",
        "сквер самолет аэродромная"
      ]
    }
  ]
};
const expected={
  "data/catalog.js": "68ad46d8d0ddb9a990db49eabb05eb8dbc602d0e",
  "data/place-visits.json": "7cf86e545960ad07e1ba7edbb53a1fef98b8c4d1",
  "data/place-sources.js": "682a0f97775c3e6130b04e4c20a810374d892cb2",
  "data/places.csv": "37fed2b98117a177543d54da361c66479e15fc9d",
  "data/entity-registry.js": "2d12a635e219a7c6e7d8ffb6574090e1e57cde12",
  "scripts/apply-release.py": "db38ecf12f27177a35f3223ebc01c1425cb6cd5e"
};
const root=process.cwd();
const env={...process.env,PYTHONDONTWRITEBYTECODE:'1'};
const run=(cmd,args,cwd=root)=>execFileSync(cmd,args,{cwd,env,encoding:'utf8',maxBuffer:32*1024*1024});
for(const [p,sha] of Object.entries(expected))assert.equal(run('git',['rev-parse','HEAD:'+p]).trim(),sha,'Changed input: '+p);
const head=run('git',['rev-parse','HEAD']).trim();
const tmp=mkdtempSync(join(tmpdir(),'hoper-vk03-')),work=join(tmp,'checkout'),patchPath=join(tmp,'patch.json');
const git=args=>run('git',args,work),py=args=>run('python',args,work),node=args=>run('node',args,work);
const read=p=>readFileSync(join(work,p),'utf8');
const readModule=p=>JSON.parse(read(p).trim().replace(/^export default /,'').replace(/;$/,''));
let added=false;
try{
 run('git',['worktree','add','--detach',work,head]);added=true;
 patch.base=git(['rev-parse','HEAD']).trim();writeFileSync(patchPath,JSON.stringify(patch));
 const preview=py(['scripts/apply-release.py',patchPath]);console.log(preview);assert.match(preview,/Preview: [1-9][0-9]* file\(s\)\./);
 assert.equal(git(['status','--porcelain']),'','preview wrote files');
 console.log(py(['scripts/apply-release.py',patchPath,'--write']));
 const registry=readModule('data/entity-registry.js');
 assert.equal(registry.placeProfiles['bsk-rybnikov-monument'],undefined);
 registry.placeProfiles['bsk-rybnikov-monument']='memorial';
 writeFileSync(join(work,'data/entity-registry.js'),'export default '+JSON.stringify(registry,null,2)+';\n');
 console.log(node(['scripts/build-place-cards.mjs']));
 const untracked=git(['ls-files','--others','--exclude-standard','-z']).split('\0').filter(Boolean);
 assert.ok(untracked.every(p=>p==='mesta/bsk-rybnikov-monument/index.html'),'Unexpected new paths: '+untracked);
 for(const p of untracked)git(['add','-N',p]);
 const changed=git(['diff','--name-only','-z']).split('\0').filter(Boolean).sort();
 for(const p of ['data/catalog.js','data/place-visits.json','data/place-sources.js','data/places.csv','data/entity-registry.js','sitemap.xml','mesta/bsk-rybnikov-monument/index.html',...patch.update.map(u=>'mesta/'+u.id+'/index.html')])assert.ok(changed.includes(p),'Missing '+p);
 const visits=JSON.parse(read('data/place-visits.json')),catalog=readModule('data/catalog.js'),old=JSON.parse(git(['show','HEAD:data/catalog.js']).trim().replace(/^export default /,'').replace(/;$/,''));
 assert.equal(catalog.places.length,old.places.length+1);assert.deepEqual(catalog.routes,old.routes);
 for(const u of [...patch.create,...patch.update])for(const [k,v] of Object.entries(u.facts))assert.deepEqual(visits.places[u.id].facts[k],v);
 const p=catalog.places.find(p=>p.id==='bsk-rybnikov-monument');assert.equal(p.nav,false);assert.equal(p.lat,null);assert.equal(p.lon,null);
 console.log(node(['scripts/check-entity-core.mjs']));console.log(py(['scripts/check-site.py']));
 const hash=()=>Object.fromEntries(changed.map(p=>[p,git(['hash-object',p]).trim()]));const before=hash();
 console.log(node(['scripts/build-place-cards.mjs']));assert.deepEqual(hash(),before,'non-reproducible');
 const repeat=py(['scripts/apply-release.py',patchPath]);console.log(repeat);assert.match(repeat,/Preview: 0 file\(s\)\./);
 console.log('VK03_IMPORT_PASS '+JSON.stringify({head,files:before,places:catalog.places.length}));
}finally{if(added)run('git',['worktree','remove','--force',work]);rmSync(tmp,{recursive:true,force:true});}
assert.equal(run('git',['status','--porcelain']),'','main checkout altered');