#!/usr/bin/env python3
"""Import a single historical record after checking all existing dependent registries."""
import argparse
import copy
import json
import re
import subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
FILES={'people':'historical-people.json','timeline':'historical-timeline.json','articles':'articles.json'}
KEYS={'people':'people','timeline':'events','articles':'articles'}
def require(ok,msg):
    if not ok:raise ValueError(msg)
def prepare(data,p):
    require(set(p)=={'schema','base','kind','previous','record'} and p['schema']=='prikhoperye-heritage-patch-v1','Unsupported patch')
    kind=p['kind'];require(kind in FILES,'Invalid registry')
    r=p['record'];require(isinstance(r,dict),'Invalid record')
    prefix={'people':'person','timeline':'hist','articles':'article'}[kind]
    require(isinstance(r.get('id'),str) and re.fullmatch(prefix+r'-[a-z0-9]+(?:-[a-z0-9]+)*',r['id']),'Invalid record identity')
    key=KEYS[kind];old=next((x for x in data[kind][key] if x['id']==r['id']),None)
    if kind=='people':
        require(set(r)=={'id','name','role','summary','aliases','links'},'Unexpected person fields')
        for l in r['links']:
            require(set(l)=={'placeId','kind','fact'} or set(l)=={'placeId','kind','evidence'} and l in (old or {}).get('links',[]),'Unsupported or changed separate evidence')
        norm=lambda x:x.strip().casefold().replace('ё','е')
        require(not any(x['id']!=r['id'] and norm(x['name'])==norm(r['name']) for x in data[kind][key]),'Possible duplicate person')
    elif kind=='timeline':
        required={'id','placeId','fact','year','precision','kind','title'}
        require(required<=set(r)<=required|{'endYear','date'},'Unexpected historical event fields')
    else:
        required={'id','title','summary','category','personIds','historyIds','routeIds','sections'}
        require(required<=set(r)<=required|{'coverPlaceId'},'Unexpected article fields')
        for s in r['sections']:
            require(set(s)=={'heading','text','facts'} and all(set(f)=={'placeId','fact'} for f in s['facts']),'Unexpected article section fields')
    if old==r:return data
    require(old==p['previous'],'Published record changed')
    out=copy.deepcopy(data)
    if old is None:out[kind][key].append(r)
    else:out[kind][key]=[r if x['id']==r['id'] else x for x in out[kind][key]]
    return out
def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('patch',type=Path);a.add_argument('--write',action='store_true');args=a.parse_args()
    require(args.patch.stat().st_size<=2*1024*1024,'Patch too large')
    p=json.loads(args.patch.read_text(encoding='utf-8'));require(isinstance(p,dict),'Invalid patch')
    sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    require(p.get('base')==sha,'Catalog revision changed; reconcile first')
    data={k:json.loads((ROOT/'data'/f).read_text(encoding='utf-8')) for k,f in FILES.items()}
    result=prepare(data,p)
    subprocess.run(['node','--input-type=module','-e',"import{historicalRows}from'./scripts/history-core.mjs';import{timelineRows}from'./scripts/timeline-core.mjs';import{articleRows}from'./scripts/article-core.mjs';import catalog from'./data/catalog.js';import{readFileSync}from'node:fs';const d=JSON.parse(readFileSync(0,'utf8')),v=JSON.parse(readFileSync('data/place-visits.json','utf8'));historicalRows(d.people,catalog,v);timelineRows(d.timeline,catalog,v);articleRows(d.articles,catalog,v,d.people,d.timeline);"],cwd=ROOT,input=json.dumps(result,ensure_ascii=False),text=True,check=True)
    if result==data:print('No changes.');return
    if args.write:
        require(not subprocess.check_output(['git','status','--porcelain'],cwd=ROOT,text=True).strip(),'Use clean release checkout')
        (ROOT/'data'/FILES[p['kind']]).write_text(json.dumps(result[p['kind']],ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print('Registry written; regenerate and check site before PR.')
    else:print('Preview only: '+p['record']['id'])
if __name__=='__main__':main()
