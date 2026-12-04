#!/usr/bin/env python3
"""Rehearse a domain cutover in a disposable local clone. Never deploy or push."""
import argparse,hashlib,json,re,subprocess,tempfile
from pathlib import Path
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

OLD='https://prikhoperye.tosborisoglebsk.ru'
NEW='https://'+'прихоперье.рф'.encode('idna').decode()
EXCLUDED={'editor-server','editor-preview','docs','scripts','.github'}
META=re.compile(r'<(?:link|meta)\b[^>]*>',re.I)
SCHEMA=re.compile(r'(<script\b[^>]*\btype\s*=\s*["\x27]application/ld\+json["\x27][^>]*>)(.*?)(</script\s*>)',re.I|re.S)
SEO_ATTR=re.compile(r'\b(?:rel\s*=\s*["\x27]canonical["\x27]|(?:property|name)\s*=\s*["\x27](?:og:(?:url|image(?::secure_url)?)|twitter:(?:url|image|image:src))["\x27])',re.I)
OLD_URL=re.compile(re.escape(OLD)+r'(?=[/?#"\x27\s<]|$)')
def move_urls(text):return OLD_URL.sub(NEW,text)
def move_metadata(html):
    # Do not rewrite body links, historical source text, or arbitrary data files.
    return SCHEMA.sub(lambda m:m[1]+move_urls(m[2])+m[3],META.sub(lambda m:move_urls(m[0]) if SEO_ATTR.search(m[0]) else m[0],html))
def tracked(work):
    return [Path(p) for p in subprocess.check_output(['git','ls-files','-z'],cwd=work).decode().split('\0') if p]
def public_html(work):
    return [p for p in tracked(work) if p.suffix=='.html' and p.parts[0] not in EXCLUDED]
def paths(xml,origin):
    urls=[n.text or '' for n in ET.fromstring(xml).findall('.//{*}loc')]
    if len(set(urls))!=len(urls):raise RuntimeError('Duplicate sitemap URLs')
    expected=urlsplit(origin)
    for u in urls:
        v=urlsplit(u)
        if (v.scheme,v.netloc)!=(expected.scheme,expected.netloc) or v.query or v.fragment or not v.path.startswith('/'):
            raise RuntimeError('Unexpected sitemap URL: '+u)
    return sorted(urlsplit(u).path for u in urls)
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--main',required=True,help='Exact current main SHA')
    parser.add_argument('--head',required=True,help='Exact migration branch SHA')
    parser.add_argument('--out',required=True,type=Path)
    a=parser.parse_args()
    for ref in (a.main,a.head):
        if not re.fullmatch('[a-f0-9]{40}',ref):parser.error('Use exact full commit SHA')
    root=Path(subprocess.check_output(['git','rev-parse','--show-toplevel'],text=True).strip())
    out=a.out.resolve()
    if out==root or root in out.parents:parser.error('Report must be outside repository')
    out.mkdir(parents=True,exist_ok=False)
    report={'main':a.main,'migration':a.head,'old_origin':OLD,'new_origin':NEW,'status':'failed','steps':[]}
    def run(work,label,*command):
        proc=subprocess.run(command,cwd=work,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=240)
        log=out/(label+'.log');log.write_text(proc.stdout,encoding='utf-8')
        report['steps'].append({'step':label,'exit':proc.returncode})
        if proc.returncode:raise RuntimeError(label+' failed; inspect '+log.name)
        return proc.stdout
    try:
        with tempfile.TemporaryDirectory(prefix='hoper-domain-rehearsal-') as tmp:
            work=Path(tmp)/'repo'
            run(root,'clone','git','clone','--quiet','--no-hardlinks','--no-checkout',str(root),str(work))
            run(work,'checkout','git','checkout','--detach',a.head)
            run(work,'merge-main','git','-c','user.name=Migration rehearsal','-c','user.email=rehearsal@example.invalid','merge','--no-ff','--no-edit',a.main)
            if (work/'CNAME').read_text().strip()!=urlsplit(OLD).hostname:raise RuntimeError('Unexpected current CNAME')
            old_xml=(work/'sitemap.xml').read_text(encoding='utf-8')
            before=paths(old_xml,OLD)
            baseline=subprocess.check_output(['git','show',a.main+':sitemap.xml'],cwd=work,text=True)
            if paths(baseline,OLD)!=before:raise RuntimeError('Migration branch changes existing URL paths')
            report['baseline_urls']=len(before)
            # Baseline must already be healthy; don't conceal unrelated failures.
            run(work,'baseline-build','node','scripts/build-place-cards.mjs')
            run(work,'baseline-unchanged','git','diff','--exit-code')
            run(work,'baseline-site','python3','scripts/check-site.py')
            source_names=[p for p in tracked(work) if p.parts[0]=='data' and p.suffix=='.json']+[Path('data/catalog.js')]
            source_hashes={str(p):hashlib.sha256((work/p).read_bytes()).hexdigest() for p in source_names}
            count=0
            for rel in public_html(work):
                p=work/rel;s=p.read_text(encoding='utf-8');new=move_metadata(s)
                if new!=s:p.write_text(new,encoding='utf-8');count+=1
            report['metadata_files_changed']=count
            (work/'CNAME').write_text(urlsplit(NEW).hostname+'\n',encoding='utf-8')
            robots=work/'robots.txt'
            robots.write_text(re.sub(r'(?m)^Sitemap:\s*'+re.escape(OLD)+r'(?=/)', 'Sitemap: '+NEW,robots.read_text(encoding='utf-8')),encoding='utf-8')
            (work/'sitemap.xml').write_text(move_urls(old_xml),encoding='utf-8')
            run(work,'new-domain-build','node','scripts/build-place-cards.mjs')
            run(work,'new-domain-site','python3','scripts/check-site.py')
            run(work,'new-domain-catalog','node','scripts/check-catalog.mjs')
            run(work,'new-domain-search-cache','node','scripts/check-search-cache.mjs')
            for name in ('data/search-index.js', 'data/events.json', 'data/catalog.js'):
                original=subprocess.check_output(['git','show','HEAD:'+name],cwd=work)
                if (work/name).read_bytes()!=original:raise RuntimeError('Domain changed public data: '+name)
            after=paths((work/'sitemap.xml').read_text(encoding='utf-8'),NEW)
            if before!=after:raise RuntimeError('URL paths changed during rehearsal')
            report['new_urls']=len(after)
            # Combined rehearsal only: stage the new origin without any production deployment.
            if (work/'scripts/stage-public-pages.py').is_file() and (work/'travel-backup/index.html').is_file():
                backup=['travel-backup/index.html','travel-backup.js','travel-backup-page.js','travel-backup.css']
                if any('/travel-backup/' in p for p in after):raise RuntimeError('Backup utility must remain outside sitemap')
                if '/travel-backup/' not in (work/'index.html').read_text():raise RuntimeError('Backup entry point missing')
                for name in backup:
                    old=subprocess.check_output(['git','show','HEAD:'+name],cwd=work)
                    if (work/name).read_bytes()!=old:raise RuntimeError('Backup file changed: '+name)
                if 'noindex,follow' not in (work/backup[0]).read_text():raise RuntimeError('Backup robots policy lost')
            run(work,'first-diff','git','diff','--binary')
            run(work,'repeat-build','node','scripts/build-place-cards.mjs')
            second=run(work,'second-diff','git','diff','--binary')
            if second!=(out/'first-diff.log').read_text(encoding='utf-8'):raise RuntimeError('New-domain generation is not repeatable')
            report['changed_source_data']=[name for name,h in source_hashes.items() if not (work/name).is_file() or hashlib.sha256((work/name).read_bytes()).hexdigest()!=h]
            if report['changed_source_data']:raise RuntimeError('Source catalog data changed during rehearsal')
            remaining=[]
            for rel in public_html(work):
                text=(work/rel).read_text(encoding='utf-8')
                for m in META.finditer(text):
                    if SEO_ATTR.search(m[0]) and OLD_URL.search(m[0]):remaining.append({'file':str(rel),'kind':'SEO metadata'})
                for m in SCHEMA.finditer(text):
                    if OLD_URL.search(m[2]):remaining.append({'file':str(rel),'kind':'structured data'})
                if OLD_URL.search(text):remaining.append({'file':str(rel),'kind':'remaining old URL; manual review'})
            report['remaining_html_references']=remaining
            if (work/'scripts/stage-public-pages.py').is_file() and (work/'travel-backup/index.html').is_file():
                run(work,'commit-disposable-new-domain','git','-c','user.name=Migration rehearsal','-c','user.email=rehearsal@example.invalid','commit','-am','Disposable new-domain test')
                staged=Path(tmp)/'new-domain-public'
                run(work,'stage-new-domain','python3','scripts/stage-public-pages.py',str(staged))
                for name in backup:
                    if (staged/name).read_bytes()!=(work/name).read_bytes():raise RuntimeError('Staged backup differs: '+name)
                for name in ('editor-server','editor-preview','scripts','docs','tools','.github'):
                    if (staged/name).exists():raise RuntimeError('Private path in staged output: '+name)
                revision=subprocess.check_output(['git','rev-parse','HEAD'],cwd=work,text=True).strip()
                manifest=out/'new-domain-release.json'
                run(work,'record-new-domain','python3','scripts/public-release-guard.py','record',str(staged),str(manifest),revision,urlsplit(NEW).hostname)
                run(work,'verify-new-domain','python3','scripts/public-release-guard.py','verify',str(staged),str(manifest),revision,urlsplit(NEW).hostname)
                report['combined_stage']='passed-offline'
            report['status']='review-required' if remaining else 'passed-offline'
    except Exception as e:
        report['error']=str(e)
    finally:
        (out/'rehearsal.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
        print(json.dumps({k:v for k,v in report.items() if k!='remaining_html_references'},ensure_ascii=False,indent=2))
    if report['status']!='passed-offline':raise SystemExit(1)
if __name__=='__main__':main()
