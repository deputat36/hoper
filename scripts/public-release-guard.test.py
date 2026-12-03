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
    for change in [{'build_type':'legacy'},{'cname':NEW},{'html_url':'https://evil.invalid/'},{'html_url':'https://'+OLD+'/other/'},{'html_url':'http://'+OLD+'/'},{'html_url':'https://user@'+OLD+'/'},{'html_url':'https://'+OLD+':443/'}]:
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
 def test_prior_preview_approval(self):
    with tempfile.TemporaryDirectory() as t:
      root=Path(t);site=root/'site';site.mkdir();(site/'CNAME').write_text(OLD);(site/'index.html').write_text('original')
      first=root/'preview.json';second=root/'prepared.json'
      g.record(site,first,A,OLD);digest=g.verify_approval('preview',first,'')
      g.record(site,second,A,OLD)
      self.assertEqual(g.verify_approval('publish',second,digest),digest)
      self.assertEqual(g.verify_approval('rollback',second,digest),digest)
      for mode,expected in [('publish',''),('rollback','x'*64),('publish','0'*64),('preview',digest)]:
        with self.subTest(mode=mode),self.assertRaises(ValueError):g.verify_approval(mode,second,expected)
      (site/'index.html').write_text('changed');second.unlink();g.record(site,second,A,OLD)
      with self.assertRaises(ValueError):g.verify_approval('publish',second,digest)
 def test_receipt_binds_published_revision_and_approved_manifest(self):
    import json
    from unittest.mock import patch
    with tempfile.TemporaryDirectory() as t:
      root=Path(t)
      for revision,mode in [(A,'publish'),(B,'rollback')]:
        site=root/revision;site.mkdir();(site/'CNAME').write_text(OLD);(site/'index.html').write_text('same bytes')
        report=root/(mode+'.json')
        g.record(site,report,revision,OLD)
        digest=g.manifest_digest(report)
        for bad in [(mode,A if revision==B else B,OLD,digest),
                    (mode,revision,NEW,digest),(mode,revision,OLD,'0'*64),
                    ('preview',revision,OLD,'')]:
          with self.assertRaises(ValueError):g.prepare_receipt(bad[0],site,report,*bad[1:])
        self.assertFalse((site/'release-revision.json').exists())
        g.prepare_receipt(mode,site,report,revision,OLD,digest)
        receipt=json.loads((site/'release-revision.json').read_text())
        self.assertEqual(receipt,{'revision':revision,'host':OLD,'manifest_sha256':digest})
      spec=importlib.util.spec_from_file_location('smoke',Path(__file__).with_name('check-live-site.py'))
      smoke=importlib.util.module_from_spec(spec);spec.loader.exec_module(smoke)
      def serve(site):
        def fetch(path,**_):
          return (site/path.lstrip('/')).read_bytes(),'application/json'
        return fetch
      for expected,live in [(A,A),(B,B),(A,B),(B,A)]:
        with patch.object(smoke,'ROOT',root/expected),patch.object(smoke,'fetch',serve(root/live)),patch.object(smoke,'sleep'):
          if expected==live:smoke.verify_release_receipt()
          else:
            with self.assertRaises(smoke.ReleaseMismatch):smoke.verify_release_receipt()

if __name__=='__main__':unittest.main()
