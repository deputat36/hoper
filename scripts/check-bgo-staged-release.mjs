// Temporary isolated CI probe. DO NOT MERGE this file.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const patch = {
  "base": "9b5b12fcc96c3c486357a2ca963248634b61a62f",
  "sources": {
    "library": {
      "label": "Библиотека имени Виктора Кина · раздел площадки",
      "url": "https://bgocbs.ru/tsgb-im-v-kina",
      "checked": "2026-11-28"
    },
    "bgo-cinema-contacts-dec26": {
      "url": "https://borisoglebsk.film/cinema?facility=pobeda",
      "label": "Кинотеатры Борисоглебска · адреса, контакты и режим",
      "checked": "2026-12-04"
    },
    "bgo-cinema-return-dec26": {
      "url": "https://borisoglebsk.film/ticket-return?facility=pobeda",
      "label": "Кинотеатры Борисоглебска · возврат билетов",
      "checked": "2026-12-04"
    },
    "bgo-cks-contact-dec26": {
      "url": "https://quicktickets.ru/borisoglebsk-cks/contact",
      "label": "ЦКС БГО · контакты организации и кассы",
      "checked": "2026-12-04"
    },
    "bgo-cks-calendar-dec26": {
      "url": "https://quicktickets.ru/borisoglebsk-cks",
      "label": "ЦКС БГО · билеты и календарь",
      "checked": "2026-12-04"
    },
    "bgo-chigorak-folklore-dec26": {
      "url": "https://quicktickets.ru/borisoglebsk-cks/e657",
      "label": "ЦКС БГО · фольклорная программа в Чигораке",
      "checked": "2026-12-04"
    },
    "bgo-makhrovka-literature-dec26": {
      "url": "https://quicktickets.ru/borisoglebsk-cks/e662",
      "label": "ЦКС БГО · декабрьская программа в Махровке",
      "checked": "2026-12-04"
    },
    "bgo-tretyaki-culture-dec26": {
      "url": "https://www.culture.ru/institutes/39709/tretyakovskii-kulturno-dosugovyi-centr",
      "label": "Культура.РФ · Третьяковский КДЦ, контакты и описание",
      "checked": "2026-12-04"
    }
  },
  "create": [],
  "update": [
    {
      "id": "bsk-library",
      "facts": {
        "hours": {
          "text": "По опубликованному графику библиотека работает с 9:00 до 18:00; обычный выходной — пятница. В июле–августе на сайте указаны выходные суббота и воскресенье. График нужного отдела, музея редкой книги и праздничных дней уточняйте отдельно.",
          "source": "library"
        },
        "accessibility": {
          "text": "Библиотека сообщает о пандусе, расширенных дверных проёмах, тактильных табличках и адаптированном санузле. Доступность конкретного зала уточняйте перед визитом.",
          "source": "library"
        },
        "contacts": {
          "text": "Для уточнения графика отдела и посещения музея редкой книги позвоните в библиотеку.",
          "source": "library",
          "phone": {
            "number": "+74735461130",
            "label": "+7 (47354) 6-11-30"
          }
        }
      }
    },
    {
      "id": "bsk-pobeda",
      "facts": {
        "contacts": {
          "text": "По данным оператора, кинотеатр открыт ежедневно с 09:00 до окончания последнего сеанса. Время сеансов уточняйте в афише.",
          "source": "bgo-cinema-contacts-dec26",
          "phone": {
            "number": "+74735462580",
            "label": "+7 (47354) 6-25-80"
          }
        },
        "tickets": {
          "text": "Онлайн-билет можно вернуть через раздел «Мои билеты», билет из кассы — в кассе до начала сеанса. Условия и исключения уточняйте у оператора.",
          "source": "bgo-cinema-return-dec26"
        }
      }
    },
    {
      "id": "bsk-k2",
      "facts": {
        "contacts": {
          "text": "По данным оператора, кинотеатр открыт ежедневно с 09:00 до окончания последнего сеанса. Время сеансов уточняйте в афише.",
          "source": "bgo-cinema-contacts-dec26",
          "phone": {
            "number": "+79155822002",
            "label": "+7 (915) 582-20-02"
          }
        },
        "tickets": {
          "text": "Онлайн-билет можно вернуть через раздел «Мои билеты», билет из кассы — в кассе до начала сеанса. Условия и исключения уточняйте у оператора.",
          "source": "bgo-cinema-return-dec26"
        }
      }
    },
    {
      "id": "bsk-zvezdny",
      "facts": {
        "hours": {
          "text": "Организация указывает рабочие часы: понедельник — пятница, 08:00–17:00. Время мероприятий и работы кассы уточняйте отдельно.",
          "source": "bgo-cks-contact-dec26"
        },
        "contacts": {
          "text": "Касса Централизованной клубной системы БГО.",
          "source": "bgo-cks-contact-dec26",
          "phone": {
            "number": "+74735462532",
            "label": "+7 (47354) 6-25-32"
          }
        },
        "tickets": {
          "text": "В общем календаре клубной системы выберите мероприятие именно во дворце культуры на Чкалова, 55.",
          "source": "bgo-cks-calendar-dec26"
        }
      }
    },
    {
      "id": "chigorak-dk",
      "facts": {
        "tickets": {
          "text": "События Чигоракского ДК публикуются в общем билетном календаре ЦКС БГО. Проверьте село, адрес и условия выбранной программы.",
          "source": "bgo-cks-calendar-dec26"
        },
        "booking": {
          "text": "Декабрьская программа включает знакомство с предметами старинного быта и творческое занятие. Отдельный визит вне события согласуйте с организатором.",
          "source": "bgo-chigorak-folklore-dec26"
        }
      }
    },
    {
      "id": "tretyaki-dk",
      "facts": {
        "contacts": {
          "text": "Для справок о мероприятиях можно обратиться в головное учреждение — ЦКС БГО. Это общий номер, не отдельный телефон центра в Третьяках.",
          "source": "bgo-cks-contact-dec26",
          "phone": {
            "number": "+74735465085",
            "label": "+7 (47354) 6-50-85"
          }
        },
        "tickets": {
          "text": "Ищите события центра в общем календаре клубной системы. Сверяйте площадку: Третьяки, Народная, 15А.",
          "source": "bgo-cks-calendar-dec26"
        },
        "booking": {
          "text": "Уточните возможность посещения выставки работ Николая Третьякова и действующий порядок доступа через учреждение.",
          "source": "bgo-tretyaki-culture-dec26"
        }
      },
      "action": {
        "label": "Афиша клубной системы",
        "source": "bgo-cks-calendar-dec26"
      }
    },
    {
      "id": "makhrovka-dk",
      "facts": {
        "location": {
          "text": "В источниках встречаются Советская, 10 и Ленинская, 24. Организатор декабрьского литературного ревю указывает Советскую, 10; адрес других событий уточняйте отдельно.",
          "source": "bgo-makhrovka-literature-dec26"
        },
        "tickets": {
          "text": "Выбирайте событие в общем календаре клубной системы и проверяйте адрес именно этой программы.",
          "source": "bgo-cks-calendar-dec26"
        }
      },
      "previous_facts": {
        "location": {
          "text": "На Культура.РФ указаны два адреса: Советская, 10 и Ленинская, 24. Перед выездом уточните площадку выбранного мероприятия.",
          "source": "c04-makhrovka-institute"
        }
      }
    }
  ]
};
const expected = {
  "data/catalog.js": "68ad46d8d0ddb9a990db49eabb05eb8dbc602d0e",
  "data/place-visits.json": "7cf86e545960ad07e1ba7edbb53a1fef98b8c4d1",
  "data/place-sources.js": "682a0f97775c3e6130b04e4c20a810374d892cb2",
  "data/places.csv": "37fed2b98117a177543d54da361c66479e15fc9d",
  "scripts/apply-release.py": "db38ecf12f27177a35f3223ebc01c1425cb6cd5e"
};
const root = process.cwd();
const env = {...process.env, PYTHONDONTWRITEBYTECODE:'1'};
const run = (cmd,args,cwd=root) => execFileSync(cmd,args,{cwd,env,encoding:'utf8',maxBuffer:32*1024*1024});
for (const [path,sha] of Object.entries(expected)) assert.equal(run('git',['rev-parse','HEAD:'+path]).trim(),sha,'Changed input: '+path);
const originalHead = run('git',['rev-parse','HEAD']).trim();
const tmp = mkdtempSync(join(tmpdir(),'hoper-bgo-probe-'));
const work = join(tmp,'checkout');
const patchPath = join(tmp,'patch.json');
const git = args => run('git',args,work);
const python = args => run('python',args,work);
const node = args => run('node',args,work);
// Delta encoding is transport only; exact blob SHA is checked again by the integrator.
function delta(oldText,newText) {
  const block=24, stride=12, table=new Map();
  for(let i=0;i+block<=oldText.length;i+=stride){
    const key=oldText.slice(i,i+block);let a=table.get(key);
    if(!a)table.set(key,a=[]);if(a.length<80)a.push(i);
  }
  const ops=[];let i=0,start=0;
  while(i+block<=newText.length){
    const candidates=table.get(newText.slice(i,i+block));let best=-1,n=0;
    for(const j of candidates??[]){let k=block;while(i+k<newText.length&&j+k<oldText.length&&newText.charCodeAt(i+k)===oldText.charCodeAt(j+k))k++;if(k>n){best=j;n=k;}if(i+k===newText.length)break;}
    if(n>=block){if(start<i)ops.push(newText.slice(start,i));ops.push([best,n]);i+=n;start=i;}else i++;
  }
  if(start<newText.length)ops.push(newText.slice(start));
  assert.equal(ops.map(x=>typeof x==='string'?x:oldText.slice(x[0],x[0]+x[1])).join(''),newText);
  return ops;
}
let added=false;
try {
  run('git',['worktree','add','--detach',work,originalHead]);added=true;
  // CI checkout may be a synthetic merge commit. The input blobs above are pinned.
  patch.base=git(['rev-parse','HEAD']).trim();
  writeFileSync(patchPath,JSON.stringify(patch));
  const preview=python(['scripts/apply-release.py',patchPath]);console.log(preview);
  assert.match(preview,/Preview: [1-9][0-9]* file\(s\)\./);
  assert.equal(git(['status','--porcelain']),'','preview wrote files');
  console.log(python(['scripts/apply-release.py',patchPath,'--write']));
  const changes=git(['diff','--name-only','-z']).split('\0').filter(Boolean).sort();
  assert.ok(changes.length);
  assert.equal(git(['ls-files','--others','--exclude-standard']),'','unexpected untracked outputs');
  assert.ok(changes.every(p=>p.startsWith('data/')||p.startsWith('mesta/')||p==='poisk/index.html'||p==='search-portal-page.js'||p==='app.js'||p==='index.html'||p.endsWith('/index.html')||p==='sitemap.xml'||p.endsWith('.css')||p.endsWith('.js')));
  for(const p of ['data/place-visits.json','data/place-sources.js','data/places.csv',...patch.update.map(x=>'mesta/'+x.id+'/index.html')])assert.ok(changes.includes(p),'Missing expected output: '+p);
  const visits=JSON.parse(readFileSync(join(work,'data/place-visits.json'),'utf8'));
  for(const u of patch.update){for(const [k,v] of Object.entries(u.facts))assert.deepEqual(visits.places[u.id].facts[k],v);if(u.action)assert.deepEqual(visits.places[u.id].action,u.action);}
  assert.deepEqual(JSON.parse(readFileSync(join(work,'data/catalog.js'),'utf8').trim().replace(/^export default /,'').replace(/;$/,'')),JSON.parse(git(['show','HEAD:data/catalog.js']).trim().replace(/^export default /,'').replace(/;$/,'')));
  console.log(python(['scripts/check-site.py']));
  const fingerprint=()=>Object.fromEntries(changes.map(p=>[p,git(['hash-object',p]).trim()]));
  const before=fingerprint();
  console.log(node(['scripts/build-place-cards.mjs']));
  assert.deepEqual(fingerprint(),before,'non-reproducible output');
  assert.deepEqual(git(['diff','--name-only','-z']).split('\0').filter(Boolean).sort(),changes,'new generated files');
  const repeat=python(['scripts/apply-release.py',patchPath]);console.log(repeat);
  assert.match(repeat,/Preview: 0 file\(s\)\./);
  console.log('HOPER_PROBE_PASS '+JSON.stringify({input:expected,checkout:originalHead,files:before,changes}));
  for(let j=0;j<changes.length;j++){
    const p=changes[j],oldText=git(['show','HEAD:'+p]),newText=readFileSync(join(work,p),'utf8');
    const payload=JSON.stringify({path:p,old:git(['rev-parse','HEAD:'+p]).trim(),new:before[p],ops:delta(oldText,newText)});
    const size=2800,n=Math.ceil(payload.length/size);
    for(let i=0;i<n;i++)console.log('HOPER_DELTA '+j+' '+i+' '+n+' '+JSON.stringify(payload.slice(i*size,(i+1)*size)));
  }
} finally {if(added)run('git',['worktree','remove','--force',work]);rmSync(tmp,{recursive:true,force:true});}
assert.equal(run('git',['status','--porcelain']),'','main checkout altered');
