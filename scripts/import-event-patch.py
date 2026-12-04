#!/usr/bin/env python3
"""Import one confirmed event occurrence; never modify shared series metadata."""
import argparse
import copy
import datetime
import json
import re
import subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def require(ok,msg):
    if not ok:raise ValueError(msg)
def prepare(data,p):
    require(set(p)=={'schema','base','previous','record'} and p['schema']=='prikhoperye-event-patch-v1','Unsupported patch')
    v=p['record'];require(isinstance(v,dict) and set(v)=={'event','occurrence'},'Invalid record')
    e,s=v['event'],v['occurrence']
    require(set(e)=={'title','kind','minimumAge'} and set(s)=={'id','eventId','venueId','start','end','status','source'} and set(s['source'])=={'url','label','checked'},'Unexpected fields')
    for key in ('id','eventId','venueId'):
        require(isinstance(s[key],str) and re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',s[key]),'Invalid ID')
    require(isinstance(s['source']['checked'],str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}',s['source']['checked']),'A checked date is required')
    require(datetime.date.fromisoformat(s['source']['checked'])<=datetime.datetime.now(datetime.timezone.utc).date(),'Future source date')
    if s['eventId'] not in data['events']:
        norm=lambda x:x.strip().casefold().replace('ё','е')
        require(not any(norm(x['title'])==norm(e['title']) and norm(x['kind'])==norm(e['kind']) for x in data['events'].values()),'Possible duplicate series')
    old=next((x for x in data['occurrences'] if x['id']==s['id']),None)
    current={'occurrence':old,'event':data['events'][old['eventId']]} if old else None
    if current==v:return data
    require(current==p['previous'],'Published occurrence changed')
    require(old is None or old['eventId']==s['eventId'],'Cannot reassign existing occurrence to another series')
    require(s['eventId'] not in data['events'] or data['events'][s['eventId']]==e,'Shared event metadata changed')
    result=copy.deepcopy(data);result['events'][s['eventId']]=e
    if old is None:result['occurrences'].append(s)
    else:result['occurrences']=[s if x['id']==s['id'] else x for x in result['occurrences']]
    return result
def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('patch',type=Path);a.add_argument('--write',action='store_true');args=a.parse_args()
    require(args.patch.stat().st_size<=128*1024,'Patch too large')
    p=json.loads(args.patch.read_text(encoding='utf-8'));require(isinstance(p,dict),'Invalid patch')
    sha=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    require(p.get('base')==sha,'Catalog revision changed; reconcile first')
    catalog_raw=(ROOT/'data/catalog.js').read_text(encoding='utf-8').strip()
    catalog=json.loads(catalog_raw[len('export default '):-1])
    s=p['record']['occurrence'];venue=next((x for x in catalog['places'] if x['id']==s['venueId']),None)
    require(venue is not None,'Unknown venue')
    offset='+04:00' if venue['region']=='Саратовская область' else '+03:00'
    require(s['start'].endswith(offset) and (s['end'] is None or s['end'].endswith(offset)),'Venue timezone mismatch')
    path=ROOT/'data/events.json';data=json.loads(path.read_text(encoding='utf-8'));result=prepare(data,p)
    subprocess.run(['node','--input-type=module','-e',"import{validateEvents}from'./event-core.js';import catalog from'./data/catalog.js';import{readFileSync}from'node:fs';validateEvents(JSON.parse(readFileSync(0,'utf8')),catalog);"],cwd=ROOT,input=json.dumps(result,ensure_ascii=False),text=True,check=True)
    if result==data:print('No changes.');return
    if args.write:
        require(not subprocess.check_output(['git','status','--porcelain'],cwd=ROOT,text=True).strip(),'Use clean release checkout')
        path.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print('Registry written; regenerate and check site before PR.')
    else:print('Preview only: '+p['record']['occurrence']['id'])
if __name__=='__main__':main()
