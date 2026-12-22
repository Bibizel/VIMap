"""Étape 9 : découper le poster en tuiles WebP de 512 px pour Leaflet (niveaux 0 à 4).

Usage : python3 tiles.py [master.png] [dossier_de_sortie]

Le niveau 4 est le poster à 100 %, chaque niveau inférieur le divise par deux.
Le poster est posé sur une toile transparente dont les dimensions sont des
multiples de 16 : chaque niveau est ainsi une réduction exacte, sans étirer la
carte pour tomber sur un nombre entier de pixels. Le dernier pixel d'un niveau
réduit n'est couvert qu'en partie par le poster : il reste en partie
transparent au lieu de déborder sur la mer que la page peint autour.

Le bleu du poster varie un peu le long de ses bords. Sur les derniers pixels, il
se fond dans celui de la page : on ne voit pas où le papier s'arrête.
"""
import math
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/work/master.png'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/site/tiles'
TS, ZMAX = 512, 4
MER, FONDU = (0, 169, 199), 260    # .map.is-low dans css/style.css ; largeur du fondu, en pixels

t = time.time()
src = Image.open(SRC).convert('RGB')
W, H = src.size
step = 2 ** ZMAX
PW, PH = math.ceil(W / step) * step, math.ceil(H / step) * step
bord = lambda n: np.minimum(np.arange(n), np.arange(n)[::-1]) / FONDU
loin = np.clip(np.minimum(bord(H)[:, None], bord(W)[None]), 0, 1)
masque = Image.fromarray(np.uint8(np.round(255 * loin * loin * (3 - 2 * loin))))
canvas = Image.new('RGBA', (PW, PH), (0, 0, 0, 0))
canvas.paste(Image.composite(src, Image.new('RGB', (W, H), MER), masque), (0, 0))


def tuile(img, level, x, y):
    wl, hl = img.size
    t = Image.new('RGBA', (TS, TS), (0, 0, 0, 0))
    t.paste(img.crop((x * TS, y * TS, min(wl, (x + 1) * TS), min(hl, (y + 1) * TS))), (0, 0))
    if t.getextrema()[3][0] == 255:  # tuile pleine : pas besoin de canal alpha
        t = t.convert('RGB')
    fn = f'{OUT}/{level}/{x}/{y}.webp'
    os.makedirs(os.path.dirname(fn), exist_ok=True)
    t.save(fn, 'WEBP', quality=80, method=6)
    return os.path.getsize(fn)


total = n = 0
for level in range(ZMAX, -1, -1):
    f = 2 ** (ZMAX - level)
    # en RGBA, Pillow prémultiplie l'alpha avant de réduire : pas de halo sombre au bord
    img = canvas if level == ZMAX else canvas.resize((PW // f, PH // f), Image.LANCZOS)
    wl, hl = img.size
    cols, rows = math.ceil(wl / TS), math.ceil(hl / TS)
    with ThreadPoolExecutor() as pool:
        tailles = list(pool.map(lambda xy: tuile(img, level, *xy), [(x, y) for x in range(cols) for y in range(rows)]))
    total += sum(tailles)
    n += len(tailles)
    print('niveau', level, wl, hl, cols, rows, round(time.time() - t, 1))
print('tuiles', n, 'octets', total)
