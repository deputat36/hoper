import importlib.util,subprocess,tempfile,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('stage',Path(__file__).with_name('stage-public-pages.py'));stage=importlib.util.module_from_spec(spec);spec.loader.exec_module(stage)
class TestStage(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.base=Path(self.tmp.name);self.root=self.base/'repo';self.root.mkdir()
        self.git('init','-q');self.git('config','user.name','Fixture');self.git('config','user.email','fixture@example.invalid')
        self.write({'index.html':'home','CNAME':'example.ru','.nojekyll':'','robots.txt':'Sitemap: https://example.ru/sitemap.xml','sitemap.xml':'<urlset><url><loc>https://example.ru/</loc></url><url><loc>https://example.ru/mesta/a/</loc></url><url><loc>https://example.ru/media-library/</loc></url></urlset>','data/catalog.js':'export default {}','media-library/index.html':'media','mesta/a/index.html':'place','poisk/index.html':'<meta name="robots" content="noindex,follow">','sravnenie/index.html':'<meta name="robots" content="noindex,follow">','media/photos/a.webp':'fixture','app.js':'script','editor-server/lib.php':'private','editor-preview/index.html':'private','tools/editor/index.html':'local editor only','tools/editor/editor.js':'local editor only','scripts/generate.py':'private','docs/notes.md':'private','README.md':'private','.github/workflows/test.yml':'private'})
        self.commit()
    def git(self,*a):return subprocess.check_output(['git',*a],cwd=self.root)
    def write(self,files):
        for name,value in files.items():
            p=self.root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(value)
    def commit(self):self.git('add','-A');self.git('commit','-qm','fixture')
    def test_isolation(self):
        out=self.base/'out';stage.stage(out,'HEAD',self.root)
        self.assertEqual({str(p.relative_to(out)) for p in out.rglob('*') if p.is_file()},set(stage.REQUIRED)|{'mesta/a/index.html','media/photos/a.webp','app.js','poisk/index.html','sravnenie/index.html'})
    def test_travel_backup_complete(self):
        files={'travel-backup/index.html':'<meta name="robots" content="noindex,follow">','travel-backup.js':'export {}','travel-backup-page.js':'import "/travel-backup.js"','travel-backup.css':'body {}'}
        self.write(files);self.write({'index.html':'<a href="/travel-backup/">Backup</a>'});self.commit()
        out=self.base/'out';stage.stage(out,'HEAD',self.root)
        for name,value in files.items():self.assertEqual((out/name).read_text(),value)
    def test_travel_backup_incomplete(self):
        for files in [{'index.html':'<a href="/travel-backup/">Backup</a>'},{'index.html':'home','travel-backup/index.html':'backup'}]:
            with self.subTest(files=files):
                self.write(files);self.commit();out=self.base/'out'
                with self.assertRaisesRegex(ValueError,'Travel backup incomplete'):stage.stage(out,'HEAD',self.root)
                self.assertFalse(out.exists())
    def test_reject_unreviewed_paths(self):
        for name in ['data/editor.sqlite','media/secret.zip','data/.env','private/secret.json','leak.json','media/script.php']:
            with self.subTest(name=name):
                self.write({name:'secret'});self.commit();out=self.base/'out'
                with self.assertRaises(ValueError):stage.stage(out,'HEAD',self.root)
                self.assertFalse(out.exists());(self.root/name).unlink();self.commit()
    def test_reject_symlink(self):
        (self.root/'media/link.webp').symlink_to('../CNAME');self.commit()
        with self.assertRaises(ValueError):stage.stage(self.base/'out','HEAD',self.root)
    def test_destination_inside_checkout(self):
        with self.assertRaises(ValueError):stage.stage(self.root/'public','HEAD',self.root)
    def test_committed_only(self):
        (self.root/'index.html').write_text('uncommitted');out=self.base/'out';stage.stage(out,'HEAD',self.root);self.assertEqual((out/'index.html').read_text(),'home')
if __name__=='__main__':unittest.main()
