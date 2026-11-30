from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
for p in root.rglob('*.html'):
    if any(part.startswith('.') or part=='node_modules' for part in p.relative_to(root).parts): continue
    old=p.read_text(encoding='utf-8')
    new=re.sub(r'(<meta property="og:image" content="https://[^"/]+/media/)hero(?:-800)?\.webp(")',r'\1brand-mark.png\2',old)
    new=re.sub(r'<meta property="og:image:alt" content="Авторская иллюстрация[^"]*">','<meta property="og:image:alt" content="Логотип путеводителя «Прихопёрье»">',new)
    new=re.sub(r'(<meta name="theme-color" content=")#FAF8EF(")',r'\1#FFFFFF\2',new)
    if old!=new: p.write_text(new,encoding='utf-8')
