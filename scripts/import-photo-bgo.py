"""Import three manually matched and licensed documentary images. No synthetic editing."""
from pathlib import Path
import hashlib, io, json, urllib.request
from PIL import Image, ImageOps
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'scripts/photo-import-bgo.json').read_text(encoding='utf-8'))
path=root/'data/catalog.js'
catalog=json.loads(path.read_text(encoding='utf-8').strip().removeprefix('export default ').removesuffix(';'))
places={p['id']:p for p in catalog['places']}
for item in manifest:
    place=places[item['id']]
    if place.get('cover'):
        raise ValueError('Existing cover: '+item['id'])
    req=urllib.request.Request(item['url'],headers={'User-Agent':'PrikhoperyeGuide/1.0 (https://github.com/deputat36/hoper; documentary photo attribution)'})
    with urllib.request.urlopen(req,timeout=35) as response:
        raw=response.read(15_000_001)
    if len(raw)>15_000_000:
        raise ValueError('Image too large')
    if item.get('sha1') and hashlib.sha1(raw).hexdigest()!=item['sha1']:
        raise ValueError('Original checksum mismatch: '+item['id'])
    with Image.open(io.BytesIO(raw)) as opened:
        if opened.format!='JPEG' or opened.size!=(item['originalWidth'],item['originalHeight']):
            raise ValueError('Unexpected source image: '+item['id'])
        im=ImageOps.exif_transpose(opened).convert('RGB')
        # Preserve full composition, never crop or retouch.
        im.thumbnail((1280,1280),Image.Resampling.LANCZOS)
        src='/media/photos/'+item['asset']+'.webp'
        thumb='/media/photos/'+item['asset']+'-thumb.webp'
        im.save(root/src.lstrip('/'),format='WEBP',quality=85,method=6)
        width,height=im.size
        im.thumbnail((520,520),Image.Resampling.LANCZOS)
        im.save(root/thumb.lstrip('/'),format='WEBP',quality=80,method=6)
        place['cover']={k:item[k] for k in ('asset','caption','alt','author','year','license','source','licenseUrl')}
        place['cover'].update(title=item['file'].removesuffix('.jpg'),src=src,width=width,height=height,thumb=thumb,thumbWidth=im.width)
    print(item['id'],width,height,'original SHA-1',hashlib.sha1(raw).hexdigest())
path.write_text('export default '+json.dumps(catalog,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+';\n',encoding='utf-8')
