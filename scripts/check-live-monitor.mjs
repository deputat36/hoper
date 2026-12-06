// Offline regression for the live checker; no external HTTP requests.
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./check-live-site.py',import.meta.url));
const python=String.raw`
import importlib.util
import sys
import unittest
from unittest.mock import patch
from hashlib import sha256
from pathlib import Path
spec=importlib.util.spec_from_file_location('live_checker',sys.argv[1])
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class LiveChecks(unittest.TestCase):
    def test_controlled_release_isolation(self):
        with patch.object(m,'fetch',return_value=(b'not found','text/html')) as fetch:
            m.verify_release_isolation()
        requests={call.args[0]:call.kwargs for call in fetch.call_args_list}
        self.assertIn('/editor-server/public/index.php',requests)
        self.assertIn('/editor-preview/index.html',requests)
        self.assertIn('/tools/editor/index.html',requests)
        self.assertIn('/scripts/stage-public-pages.py',requests)
        self.assertEqual(len(requests),6)
        self.assertTrue(all(options==dict(expected=404,retries=2,fresh=True) for options in requests.values()))

    def test_controlled_release_rejects_served_operational_file(self):
        error=m.LiveRequestError('expected HTTP 404, got 200')
        with patch.object(m,'fetch',side_effect=error):
            with self.assertRaisesRegex(m.LiveRequestError,'got 200'):
                m.verify_release_isolation()

    def test_digest(self):
        m.match_digest(b'correct',sha256(b'correct').hexdigest())
        with self.assertRaises(RuntimeError):
            m.match_digest(b'old',sha256(b'correct').hexdigest())

    def test_sitemap(self):
        urls=[m.BASE+'/p/'+str(i)+'/' for i in range(101)]
        def xml(items):
            return ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+u+'</loc></url>' for u in items)+'</urlset>').encode()
        m.match_sitemap(xml(list(reversed(urls))),set(urls))
        with self.assertRaises(RuntimeError):
            m.match_sitemap(xml(urls[:-1]+[m.BASE+'/unexpected/']),set(urls))
        with self.assertRaises(RuntimeError):
            m.sitemap_urls(xml(urls+[urls[0]]))
        with self.assertRaises(RuntimeError):
            m.sitemap_urls(xml(urls+['https://example.invalid/']))

    def test_retry(self):
        digest=sha256(b'new').hexdigest()
        with patch.object(m,'fetch',side_effect=[(b'old','text/html'),(b'new','text/html')]) as fetch, patch.object(m,'sleep') as sleep:
            self.assertEqual(m.fetch_matching('/x',lambda body:m.match_digest(body,digest),attempts=2),(b'new','text/html'))
            self.assertEqual(fetch.call_count,2)
            fetch.assert_called_with('/x',retries=1,fresh=True)
            sleep.assert_called_once_with(3)

    def test_classification(self):
        with patch.object(m,'fetch',return_value=(b'old','text/html')),patch.object(m,'sleep'):
            with self.assertRaises(m.ReleaseMismatch):
                m.fetch_matching('/x',lambda body:m.match_digest(body,sha256(b'new').hexdigest()),attempts=2)
        with patch.object(m,'fetch',side_effect=m.LiveRequestError('transport')),patch.object(m,'sleep'):
            with self.assertRaises(m.LiveRequestError):
                m.fetch_matching('/x',lambda body:None,attempts=2)
        with patch.object(m,'fetch',side_effect=[(b'old','text/html'),m.LiveRequestError('transport')]),patch.object(m,'sleep'):
            with self.assertRaises(m.ReleaseMismatch):
                m.fetch_matching('/x',lambda body:m.match_digest(body,sha256(b'new').hexdigest()),attempts=2)

    def test_origin(self):
        self.assertTrue(m.same_origin(m.BASE+'/'))
        self.assertFalse(m.same_origin('http://'+m.HOST+'/'))
        self.assertFalse(m.same_origin('https://example.invalid/'))

    def test_current_checkout_files(self):
        paths=[]
        def local_only(path,matcher):
            paths.append(path)
            file=m.ROOT/(path.lstrip('/')+('index.html' if path.endswith('/') else ''))
            matcher(file.read_bytes())
        with patch.object(m,'fetch_matching',side_effect=local_only):
            self.assertEqual(m.verify_release_files(),36)
        self.assertIn('/travel-backup/',paths)
        self.assertIn('/app.js',paths)
        self.assertIn('/home-agenda.js',paths)
        self.assertIn('/data/catalog-compact.js',paths)
        self.assertIn('/data/place-video-counts.js',paths)
        self.assertIn('/',paths)
        self.assertEqual(len(paths),len(set(paths)))
        self.assertTrue(set(["/marshruty/borisoglebsk-center/","/marshruty/borisoglebsk-narodnaya-family/","/data/place-sources.js","/data/place-visits.json","/data/places.csv","/data/visit-readiness.js","/mesta/bsk-k2/","/mesta/bsk-library/","/mesta/bsk-pobeda/","/mesta/bsk-zvezdny/","/mesta/chigorak-dk/","/mesta/makhrovka-dk/","/mesta/tretyaki-dk/","/podborki/bath/","/podborki/food/","/podborki/guided/","/podborki/parking/","/podborki/pool/"]).issubset(paths))

    def test_stale_home_agenda_is_not_accepted(self):
        def local_or_stale(path,matcher):
            file=m.ROOT/(path.lstrip('/')+('index.html' if path.endswith('/') else ''))
            body=file.read_bytes()
            if path=='/home-agenda.js':
                body+=b' stale copy'
            matcher(body)
        with patch.object(m,'fetch_matching',side_effect=local_or_stale):
            with self.assertRaises(RuntimeError):
                m.verify_release_files()

    def test_stale_bgo_card_is_not_accepted(self):
        def local_or_stale(path,matcher):
            file=m.ROOT/(path.lstrip('/')+('index.html' if path.endswith('/') else ''))
            body=file.read_bytes()
            if path=='/mesta/bsk-library/':
                body+=b' stale copy'
            matcher(body)
        with patch.object(m,'fetch_matching',side_effect=local_or_stale):
            with self.assertRaises(RuntimeError):
                m.verify_release_files()

unittest.main(argv=['live-monitor-regression'],verbosity=2)
`;
const result=spawnSync('python',['-B','-c',python,script],{stdio:'inherit'});
assert.ifError(result.error);
assert.equal(result.status,0,'Live monitor regression failed');
