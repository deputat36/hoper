"""Prepare reviewed documentary covers in an isolated checkout. No deployment."""
import argparse
import hashlib
import io
import json
import re
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'scripts/photo-import-bgo-batch01.json'
CATALOG = ROOT / 'data/catalog.js'
HOSTS = {'upload.wikimedia.org', 'xn--d1aqfbaa1ao.xn--p1ai'}
LICENSES = {'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
            'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/'}
LIMIT = 15_000_000

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--group', choices=['commons', 'domophoto'], required=True)
    args = parser.parse_args()
    host = 'upload.wikimedia.org' if args.group == 'commons' else 'xn--d1aqfbaa1ao.xn--p1ai'
    items = [item for item in json.loads(MANIFEST.read_text(encoding='utf-8')) if urlsplit(item['url']).hostname == host]
    if not items or any(not item.get('originalWidth') or not item.get('originalHeight') or not item.get('sha1') for item in items):
        raise ValueError('Original dimensions and hash must be reviewed before importing this group')
    catalog = json.loads(CATALOG.read_text(encoding='utf-8').strip().removeprefix('export default ').removesuffix(';'))
    places = {p['id']: p for p in catalog['places']}
    covers = [p['cover'] for p in places.values() if p.get('cover')]
    assets = {c['asset'] for c in covers}
    sources = {c['source'] for c in covers}
    ids = set()
    outputs = {}
    hashes = set()
    report = []
    for item in items:
        ident, asset = item['id'], item['asset']
        place = places[ident]
        if ident in ids or place.get('cover') or place['area'] != 'Борисоглебский городской округ':
            raise ValueError('Ineligible place: ' + ident)
        if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', asset) or asset in assets or item['source'] in sources:
            raise ValueError('Duplicate or invalid asset: ' + asset)
        if LICENSES.get(item['license']) != item['licenseUrl']:
            raise ValueError('Invalid license: ' + ident)
        for key in ('author', 'title', 'caption', 'alt', 'source'):
            if not isinstance(item[key], str) or not item[key].strip():
                raise ValueError('Missing attribution: ' + key)
        url = urlsplit(item['url'])
        if url.scheme != 'https' or url.hostname not in HOSTS or url.username or url.password:
            raise ValueError('Unexpected host')
        src = '/media/photos/' + asset + '.webp'
        thumb = '/media/photos/' + asset + '-thumb.webp'
        for target in (src, thumb):
            if (ROOT / target.lstrip('/')).exists() or target in outputs:
                raise ValueError('File exists: ' + target)
        req = urllib.request.Request(item['url'], headers={'User-Agent':'PrikhoperyeGuide/1.0 (https://github.com/deputat36/hoper; documentary photo attribution)'})
        with urllib.request.urlopen(req, timeout=35) as response:
            if urlsplit(response.geturl()).hostname not in HOSTS or urlsplit(response.geturl()).scheme != 'https':
                raise ValueError('Unexpected redirect')
            raw = response.read(LIMIT + 1)
        if len(raw) > LIMIT:
            raise ValueError('Image too large')
        digest = hashlib.sha1(raw).hexdigest()
        if digest in hashes or (item.get('sha1') and item['sha1'] != digest):
            raise ValueError('Duplicate or checksum mismatch')
        with Image.open(io.BytesIO(raw)) as opened:
            if opened.format != 'JPEG' or opened.size != (item['originalWidth'],item['originalHeight']):
                raise ValueError(f"Unexpected image {ident}: {opened.format} {opened.size}")
            im = ImageOps.exif_transpose(opened).convert('RGB')
            im.thumbnail((1280,1280),Image.Resampling.LANCZOS)
            width,height = im.size
            for target,quality in ((src,85),(thumb,80)):
                if target == thumb:
                    im.thumbnail((520,520),Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                im.save(buf,format='WEBP',quality=quality,method=6)
                outputs[target] = buf.getvalue()
                with Image.open(io.BytesIO(outputs[target])) as verify:
                    if verify.format != 'WEBP' or verify.getexif() or verify.info.get('exif'):
                        raise ValueError('Unexpected derivative metadata')
            place['cover'] = {k:item[k] for k in ('asset','caption','alt','author','year','license','source','licenseUrl','title')}
            place['cover'].update(src=src,width=width,height=height,thumb=thumb,thumbWidth=im.width)
        ids.add(ident)
        assets.add(asset)
        sources.add(item['source'])
        hashes.add(digest)
        report.append({'id':ident,'sha1':digest,'originalBytes':len(raw),'width':width,'height':height})
        print('Verified',ident,digest,flush=True)
    # Nothing is written before every candidate passes validation.
    for target,raw in outputs.items():
        (ROOT / target.lstrip('/')).write_bytes(raw)
    CATALOG.write_text('export default '+json.dumps(catalog,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+';\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__ == '__main__':
    main()
