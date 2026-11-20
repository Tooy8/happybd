"""Build a fully offline single HTML; no npm dependencies or network calls."""
from pathlib import Path
import base64,json
ROOT=Path(__file__).resolve().parents[1]
assets={}
for p in (ROOT/'assets').glob('*.png'):
    if p.name.startswith('reference'): continue
    assets[p.stem]='data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()
config=json.loads((ROOT/'config.json').read_text())
for gift in config['gifts']:
    if gift.get('image') and not gift['image'].startswith('data:'):
        p=ROOT/gift['image']
        mime={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'}.get(p.suffix.lower())
        if not mime: raise ValueError('Gift image must be PNG, JPEG or WebP: '+str(p))
        gift['image']='data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode()
def safe_json(value):
    return json.dumps(value,ensure_ascii=False).replace('<','\u003c').replace('>','\u003e').replace('&','\u0026')
html=(ROOT/'src/index.html').read_text().replace('/*__STYLE__*/',(ROOT/'src/style.css').read_text())
html=html.replace('/*__DATA__*/','const ASSETS = '+safe_json(assets)+';\nconst CONFIG = '+safe_json(config)+';')
html=html.replace('/*__GAME__*/',(ROOT/'src/game.js').read_text())
(ROOT/'index.html').write_text(html)
print('Built index.html:',round((ROOT/'index.html').stat().st_size/1024),'KB')
