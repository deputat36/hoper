"""Inspect exact DomoPhoto originals, without modifying catalog or importing images."""
import hashlib
import io
import json
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image

HOST = 'xn--d1aqfbaa1ao.xn--p1ai'
root = Path(__file__).resolve().parents[1]
items = json.loads((root / 'scripts/photo-import-bgo-batch01.json').read_text(encoding='utf-8'))
report = []
for item in items:
    url = urlsplit(item['url'])
    if url.hostname != HOST:
        continue
    try:
        if url.scheme != 'https' or url.username or url.password:
            raise ValueError('Unexpected URL')
        req = urllib.request.Request(item['url'], headers={'User-Agent':'PrikhoperyeGuide/1.0 (https://github.com/deputat36/hoper; documentary photo attribution)'})
        with urllib.request.urlopen(req, timeout=35) as response:
            final = urlsplit(response.geturl())
            if final.scheme != 'https' or final.hostname != HOST:
                raise ValueError('Unexpected redirect')
            raw = response.read(15_000_001)
        if len(raw) > 15_000_000:
            raise ValueError('Oversize image')
        with Image.open(io.BytesIO(raw)) as im:
            if im.format != 'JPEG':
                raise ValueError('Not JPEG')
            w,h = im.size
            im.verify()
        result = {'id':item['id'],'originalWidth':w,'originalHeight':h,'sha1':hashlib.sha1(raw).hexdigest(),'bytes':len(raw),'source':item['source']}
    except Exception as exc:
        result = {'id':item['id'],'error':str(exc)}
    report.append(result)
    print(json.dumps(result,ensure_ascii=False),flush=True)
print('PROBE_REPORT '+json.dumps(report,ensure_ascii=False),flush=True)
if any('error' in row for row in report) or len(report) != 7:
    raise SystemExit(1)
