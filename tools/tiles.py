import numpy as np, math, os, time
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
t=time.time()
src = Image.open('/tmp/work/master.png').convert('RGB')
W, H = src.size
TS = 512; ZMAX = 4
out = '/tmp/site/tiles'
total = 0; n = 0
for L in range(ZMAX, -1, -1):
    s = 2 ** (L - ZMAX)
    wl, hl = math.ceil(W*s), math.ceil(H*s)
    img = src if L == ZMAX else src.resize((wl, hl), Image.LANCZOS)
    cols, rows = math.ceil(wl/TS), math.ceil(hl/TS)
    for x in range(cols):
        os.makedirs(f'{out}/{L}/{x}', exist_ok=True)
        for y in range(rows):
            crop = img.crop((x*TS, y*TS, min(wl, (x+1)*TS), min(hl, (y+1)*TS)))
            if crop.size == (TS, TS):
                tile = crop
            else:  # tuile de bord : le reste est transparent, la page peint sa propre mer
                tile = Image.new('RGBA', (TS, TS), (0, 0, 0, 0))
                tile.paste(crop.convert('RGBA'), (0, 0))
            fn = f'{out}/{L}/{x}/{y}.webp'
            tile.save(fn, 'WEBP', quality=80, method=6)
            total += os.path.getsize(fn); n += 1
    print('level', L, wl, hl, cols, rows, round(time.time()-t,1))
print('tiles', n, 'bytes', total)
# preview images
src.resize((800, round(800*H/W)), Image.LANCZOS).save('/tmp/site/data/preview.webp', 'WEBP', quality=82, method=6)
print('done', os.path.getsize('/tmp/site/data/preview.webp'))
