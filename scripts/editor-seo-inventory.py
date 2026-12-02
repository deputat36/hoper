#!/usr/bin/env python3
"""Read-only editorial SEO inventory of committed static public pages."""
import argparse
import csv
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
DOMAIN='prikhoperye.tosborisoglebsk.ru'
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title=[];self.h1=[];self.meta={};self.canonical=[];self.capture=None
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag in ('title','h1'):self.capture=tag
        if tag=='meta':
            key=a.get('name') or a.get('property')
            if key:self.meta.setdefault(key.lower(),[]).append(a.get('content',''))
        if tag=='link' and 'canonical' in a.get('rel','').lower().split():
            self.canonical.append(a.get('href',''))
    def handle_endtag(self,tag):
        if tag==self.capture:self.capture=None
    def handle_data(self,data):
        if self.capture:getattr(self,self.capture).append(data)
def clean(s):return ' '.join(s.split())
def one(p,key):return clean((p.meta.get(key) or [''])[0])
def inventory(root):
    raw=(root/'data/catalog.js').read_text(encoding='utf-8').strip()
    assert raw.startswith('export default ') and raw.endswith(';')
    catalog=json.loads(raw[15:-1]);places={p['id']:p for p in catalog['places']}
    urls=[x.text for x in ET.parse(root/'sitemap.xml').findall('.//{*}loc')]
    rows=[]
    for url in urls:
        u=urlsplit(url)
        if u.scheme!='https' or u.netloc!=DOMAIN or u.query or u.fragment or '..' in u.path.split('/'):raise ValueError('Unexpected sitemap URL')
        rel=u.path.strip('/')
        path=root/rel/'index.html' if rel and not rel.endswith('.html') else root/(rel or 'index.html')
        p=Page();p.feed(path.read_text(encoding='utf-8'))
        title=clean(''.join(p.title));desc=one(p,'description')
        pid=rel.split('/')[1] if re.fullmatch(r'mesta/[^/]+',rel) else None
        place=places.get(pid);tasks=[]
        if not title or not desc:tasks.append('missing_metadata')
        if len(title)>70:tasks.append('review_long_title')
        if len(desc)>180:tasks.append('review_long_description')
        if p.canonical!=[url]:tasks.append('review_canonical')
        if 'noindex' in one(p,'robots').lower():tasks.append('review_noindex')
        if not one(p,'og:image'):tasks.append('missing_share_image')
        if place and not place.get('cover'):tasks.append('documentary_cover_missing')
        rows.append({'url':url,'section':rel.split('/')[0] or 'home','title':title,'description':desc,'h1':clean(''.join(p.h1)),'title_chars':len(title),'description_chars':len(desc),'og_image':one(p,'og:image'),'place_id':pid or '','tasks':tasks})
    for key in ('title','description'):
        counts=Counter(r[key] for r in rows if r[key])
        for r in rows:
            if counts[r[key]]>1:r['tasks'].append('duplicate_'+key)
    return rows
def main():
    a=argparse.ArgumentParser(description=__doc__);a.add_argument('output',type=Path);args=a.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    rows=inventory(ROOT)
    counts=Counter(task for r in rows for task in r['tasks'])
    summary={'schema':'prikhoperye-seo-inventory-v1','pages':len(rows),'sections':dict(Counter(r['section'] for r in rows)),'tasks':dict(counts),'notice':'Static source inventory only. Length flags are editorial review suggestions, not search-engine penalties. No traffic, rankings or live indexing measured.'}
    (args.output/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    with (args.output/'pages.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader()
        for r in rows:
            # Protect spreadsheet formula interpretation, including public text.
            item={**r,'tasks':'; '.join(r['tasks'])}
            for k,v in item.items():
                if isinstance(v,str) and v.lstrip().startswith(('=','+','-','@')):item[k]="'"+v
            w.writerow(item)
    print(json.dumps(summary,ensure_ascii=False))
if __name__=='__main__':main()
