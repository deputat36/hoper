import importlib.util,tempfile,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('guard',Path(__file__).with_name('public-release-guard.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
A='a'*40;B='b'*40;OLD='prikhoperye.tosborisoglebsk.ru';NEW='xn--e1aahydcee5b9d.xn--p1ai'
class TestGuard(unittest.TestCase):
 def test_revision(self):
    g.verify_revision('preview',A,B,OLD,'')
    g.verify_revision('publish',A,A,OLD,'PUBLISH '+A)
    g.verify_revision('rollback',A,B,NEW,'ROLLBACK '+A)
    for args in [('publish',A,B,OLD,'PUBLISH '+A),('publish',A,A,OLD,''),('rollback',A,A,OLD,'ROLLBACK '+A),('rollback',A,B,OLD,'PUBLISH '+A),('preview',A,B,OLD,'PUBLISH '+A),('preview','main',B,OLD,''),('publish',A,A,'evil.invalid','PUBLISH '+A)]:
      with self.subTest(args=args),self.assertRaises(ValueError):g.verify_revision(*args)
 def test_settings(self):
    good={'build_type':'workflow','cname':OLD,'html_url':'https://'+OLD+'/'}
    g.verify_settings(good,OLD)
    for change in [{'build_type':'legacy'},{'cname':NEW},{'html_url':'https://evil.invalid/'},{'html_url':'https://'+OLD+'/other/'}]:
      with self.subTest(change=change),self.assertRaises(ValueError):g.verify_settings({**good,**change},OLD)
 def test_artifact(self):
    with tempfile.TemporaryDirectory() as t:
      root=Path(t);site=root/'site';site.mkdir();(site/'CNAME').write_text(OLD);(site/'index.html').write_text('original');report=root/'report.json'
      g.record(site,report,A,OLD);g.verify_record(site,report,A,OLD)
      for revision,host in [(B,OLD),(A,NEW)]:
        with self.assertRaises(ValueError):g.verify_record(site,report,revision,host)
      (site/'index.html').write_text('changed')
      with self.assertRaises(ValueError):g.verify_record(site,report,A,OLD)
      (site/'index.html').write_text('original');(site/'extra.js').write_text('extra')
      with self.assertRaises(ValueError):g.verify_record(site,report,A,OLD)
if __name__=='__main__':unittest.main()
