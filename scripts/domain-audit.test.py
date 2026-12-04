import importlib.util,json,os,subprocess,tempfile,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('audit',Path(__file__).with_name('domain-audit.py'));audit=importlib.util.module_from_spec(spec);spec.loader.exec_module(audit)
class TestInventory(unittest.TestCase):
 def test_tracked_sources_and_canonical_mapping(self):
  before=Path.cwd()
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   try:
    os.chdir(root)
    subprocess.run(['git','init','-q'],check=True)
    subprocess.run(['git','config','user.name','Fixture'],check=True)
    subprocess.run(['git','config','user.email','fixture@example.invalid'],check=True)
    old='https://'+audit.OLD
    files={'CNAME':audit.OLD,'sitemap.xml':'<urlset><url><loc>'+old+'/</loc></url><url><loc>'+old+'/mesta/a/</loc></url></urlset>',
     'index.html':'<link rel="canonical" href="'+old+'/"><meta property="og:url" content="'+old+'/"><script type="application/ld+json">'+json.dumps({'url':old+'/'})+'</script>',
     'mesta/a/index.html':'<link rel="canonical" href="'+old+'/mesta/a/"><a href="'+old+'/">Главная</a>',
     'scripts/generate.mjs':r'const pattern=/prikhoperye\.tosborisoglebsk\.ru/;',
     'data/source.json':json.dumps({'url':old+'/history/'}),
     'docs/history.md':'Старый адрес: '+old}
    for path,s in files.items():
     p=root/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(s,encoding='utf-8')
    subprocess.run(['git','add','.'],check=True);subprocess.run(['git','commit','-qm','fixture'],check=True)
    (root/'untracked.txt').write_text(old)
    summary,rows,redirects,pages=audit.inventory(root)
    assert summary['sitemap_urls']==2 and summary['pages_with_old_canonical']==2
    assert summary['pages_with_old_og']==1 and summary['pages_with_old_schema']==1
    assert summary['issues']==[]
    assert redirects[1]['new_url']=='https://'+audit.NEW+'/mesta/a/'
    assert audit.NEW=='xn--e1aahydcee5b9d.xn--p1ai'
    assert any(r['file']=='scripts/generate.mjs' for r in rows)
    assert not any(r['file']=='untracked.txt' for r in rows)
    assert pages['mesta/a/index.html']['absolute_old_links']==1
    assert (root/'CNAME').read_text()==audit.OLD
   finally:os.chdir(before)
if __name__=='__main__':unittest.main()
