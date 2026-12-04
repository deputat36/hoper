#!/usr/bin/env python3
"""Preview/apply an explicit provider patch. Run on a clean disposable release checkout."""
import argparse
import copy
import json
import re
import subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def require(ok,msg):
    if not ok:raise ValueError(msg)
def prepare(data,patch):
    require(set(patch)=={'schema','base','kind','previous','record'} and patch['schema']=='prikhoperye-provider-patch-v1','Unsupported patch')
    kind=patch['kind'];require(kind in ('organizations','services'),'Invalid kind')
    r=patch['record'];require(isinstance(r,dict),'Invalid record')
    keys={'id','placeId','source'} if kind=='organizations' else {'id','placeId','providerId','kind','name','factKeys'}
    require(keys<=set(r)<=keys|({'question'} if kind=='services' else set()),'Unexpected record fields')
    require(isinstance(r['id'],str) and re.fullmatch(('org-' if kind=='organizations' else 'svc-')+r'[a-z0-9]+(?:-[a-z0-9]+)*',r['id']),'Invalid identity')
    old=next((x for x in data[kind] if x['id']==r['id']),None)
    if old==r:return data
    require(old==patch['previous'],'Published record changed')
    if kind=='organizations':
        require(old is None or old['placeId']==r['placeId'],'Organization relocation requires separate review')
    else:
        require(not any(x['id']!=r['id'] and x['placeId']==r['placeId'] and x['providerId']==r['providerId'] and x['name'].strip().casefold().replace('ё','е')==r['name'].strip().casefold().replace('ё','е') for x in data[kind]),'Duplicate service')
    result=copy.deepcopy(data)
    if old is None:result[kind].append(r)
    else:result[kind]=[r if x['id']==r['id'] else x for x in result[kind]]
    return result
def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('patch',type=Path);a.add_argument('--write',action='store_true');args=a.parse_args()
    require(args.patch.stat().st_size<=128*1024,'Patch too large')
    p=json.loads(args.patch.read_text(encoding='utf-8'));require(isinstance(p,dict),'Invalid patch')
    sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    require(p.get('base')==sha,'Catalog revision changed; reconcile first')
    path=ROOT/'data/providers.json';data=json.loads(path.read_text(encoding='utf-8'));result=prepare(data,p)
    subprocess.run(['node','--input-type=module','-e',"import{validateProviders}from'./scripts/provider-core.mjs';import catalog from'./data/catalog.js';import{readFileSync}from'node:fs';validateProviders(JSON.parse(readFileSync(0,'utf8')),catalog,JSON.parse(readFileSync('data/place-visits.json','utf8')));"],cwd=ROOT,input=json.dumps(result,ensure_ascii=False),text=True,check=True)
    if result==data:print('No changes.');return
    if args.write:
        require(not subprocess.check_output(['git','status','--porcelain'],cwd=ROOT,text=True).strip(),'Use a clean release checkout')
        path.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print('Registry written; run node scripts/build-place-cards.mjs and all site checks before PR.')
    else:print('Preview only: '+p['kind']+' / '+p['record']['id'])
if __name__=='__main__':main()
