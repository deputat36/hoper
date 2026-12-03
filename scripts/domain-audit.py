#!/usr/bin/env python3
"""Read-only, revision-pinned inventory of public-domain dependencies."""
import argparse,csv,json,re,subprocess
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET
OLD='prikhoperye.tosborisoglebsk.ru'
NEW='прихоперье.рф'.encode('idna').decode()
PATTERN=re.compile(r'(?<![a-z0-9-])prikhoperye(?:\\?\.)tosborisoglebsk(?:\\?\.)ru(?![a-z0-9.-])',re.I)
EXT={'.html','.js','.mjs','.json','.xml','.css','.txt','.md','.py','.php','.yml','.yaml','.webmanifest','.svg','.htaccess'}
def git(*args):
 return subprocess.check_output(['git',*args])
def role(path):
 if path.startswith(('docs/','.github/')) or path.endswith('.md'):return 'documentation-or-workflow'
 if path.startswith(('editor-server/','editor-preview/')):return 'editor'
 if path.startswith('scripts/'):return 'generator-or-check'
 if path.startswith('data/'):return 'data-review-source'
 if path.endswith('.html'):return 'public-html'
 return 'public-config-or-code'
class Page(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True);self.canonical=[];self.og=[];self.schema=[];self.reading=False;self.parts=[];self.internal=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='link' and 'canonical' in a.get('rel','').lower().split():self.canonical.append(a.get('href',''))
  if tag=='meta' and a.get('property','').lower() in ('og:url','og:image'):self.og.append([a['property'],a.get('content','')])
  if tag=='script' and a.get('type')=='application/ld+json':self.reading=True;self.parts=[]
  # Canonical is already counted separately; do not mix it with navigational links.
  if tag=='link' and 'canonical' in a.get('rel','').lower().split():return
  for key in ('href','src','action'):
   val=a.get(key,'')
   if val and PATTERN.search(val):self.internal.append((tag,key,val))
 def handle_data(self,data):
  if self.reading:self.parts.append(data)
 def handle_endtag(self,tag):
  if tag=='script' and self.reading:self.schema.append(''.join(self.parts));self.reading=False
def inventory(root):
 paths=git('ls-files','-z').decode().split('\0')
 rows=[];pages={};stats=Counter()
 for name in paths:
  if not name:continue
  p=root/name
  if p.suffix.lower() not in EXT and p.name not in ('CNAME','robots.txt','.htaccess'):continue
  if not p.is_file() or p.is_symlink():continue
  try:s=p.read_text(encoding='utf-8')
  except UnicodeError:continue
  matches=list(PATTERN.finditer(s));kind=role(name)
  if matches:
   stats[kind]+=len(matches)
   lines=Counter(s.count('\n',0,m.start())+1 for m in matches)
   rows.append({'file':name,'category':kind,'occurrences':len(matches),'lines':','.join(f'{line}:{count}' for line,count in sorted(lines.items()))})
  if p.suffix=='.html' and kind=='public-html':
   page=Page();page.feed(s);page.close()
   schema_old=0;schema_invalid=0
   for raw in page.schema:
    try:json.loads(raw)
    except ValueError:schema_invalid+=1
    schema_old+=len(PATTERN.findall(raw))
   pages[name]={'canonical':page.canonical,'og':page.og,'schema_old':schema_old,'schema_invalid':schema_invalid,'absolute_old_links':len(page.internal)}
 urls=[n.text or '' for n in ET.parse(root/'sitemap.xml').findall('.//{*}loc')]
 sitemap=[];issues=[]
 for url in urls:
  u=urlsplit(url)
  if u.scheme!='https' or u.netloc!=OLD or u.query or u.fragment or not u.path.startswith('/'):
   issues.append('Unexpected sitemap URL: '+url);continue
  path=u.path.lstrip('/')
  if not path or path.endswith('/'):path+='index.html'
  p=pages.get(path)
  if not p:issues.append('Missing HTML: '+path)
  elif p['canonical']!=[url]:issues.append('Canonical mismatch: '+path)
  sitemap.append({'old_url':url,'new_url':'https://'+NEW+u.path,'file':path})
 if len(set(urls))!=len(urls):issues.append('Duplicate sitemap URLs')
 summary={'revision':git('rev-parse','HEAD').decode().strip(),'old_host':OLD,'new_host':NEW,'sitemap_urls':len(urls),'public_html':len(pages),'files_with_old_host':len(rows),'occurrences_by_category':dict(stats),'files_by_category':dict(Counter(r['category'] for r in rows)),'pages_with_old_canonical':sum(any(PATTERN.search(x) for x in p['canonical']) for p in pages.values()),'pages_with_old_og':sum(any(PATTERN.search(x[1]) for x in p['og']) for p in pages.values()),'pages_with_old_schema':sum(p['schema_old']>0 for p in pages.values()),'pages_with_invalid_schema':sum(p['schema_invalid']>0 for p in pages.values()),'issues':issues}
 return summary,rows,sitemap,pages
def write_csv(path,rows,keys):
 with path.open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=keys);w.writeheader()
  for row in rows:
   w.writerow({k:("'"+v if isinstance(v:=row[k],str) and v.startswith(('=','+','-','@')) else v) for k in keys})
def main():
 a=argparse.ArgumentParser(description=__doc__);a.add_argument('--out',required=True,type=Path);args=a.parse_args()
 root=Path(git('rev-parse','--show-toplevel').decode().strip())
 # CI invokes from repository root; no modifications to sources.
 out=args.out.resolve()
 if out==root or root in out.parents:raise SystemExit('Report directory must be outside repository')
 out.mkdir(parents=True,exist_ok=False)
 summary,rows,sitemap,pages=inventory(root)
 (out/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
 (out/'page-metadata.json').write_text(json.dumps(pages,ensure_ascii=False,indent=2),encoding='utf-8')
 write_csv(out/'dependencies.csv',rows,['file','category','occurrences','lines'])
 write_csv(out/'redirect-map.csv',sitemap,['old_url','new_url','file'])
 print(json.dumps(summary,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
