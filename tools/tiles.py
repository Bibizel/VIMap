"""Découpe le poster en tuiles WebP de 512 px pour Leaflet (niveaux 0 à 4).

Usage : python3 tiles.py [master.png] [dossier_de_sortie]

Le niveau 4 est le poster à 100 %, chaque niveau inférieur le divise par deux.
Le poster est posé sur une toile transparente dont les dimensions sont des
multiples de 16 : chaque niveau est ainsi une réduction exacte, sans étirer la
carte pour tomber sur un nombre entier de pixels. Le dernier pixel d'un niveau
réduit n'est couvert qu'en partie par le poster : il reste en partie
transparent au lieu de déborder sur la mer que la page peint autour.
"""
import math
import os
import sys
import time

from PIL import Image

Image.MAX_IMAGE_PIXELS = None

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/work/master.png'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/site/tiles'
TS, ZMAX = 512, 4

t = time.time()
src = Image.open(SRC).convert('RGB')
W, H = src.size
step = 2 ** ZMAX
PW, PH = math.ceil(W / step) * step, math.ceil(H / step) * step
canvas = Image.new('RGBA', (PW, PH), (0, 0, 0, 0))
canvas.paste(src, (0, 0))

total = n = 0
for level in range(ZMAX, -1, -1):
    f = 2 ** (ZMAX - level)
    # en RGBA, Pillow prémultiplie l'alpha avant de réduire : pas de halo sombre au bord
    img = canvas if level == ZMAX else canvas.resize((PW // f, PH // f), Image.LANCZOS)
    wl, hl = img.size
    cols, rows = math.ceil(wl / TS), math.ceil(hl / TS)
    for x in range(cols):
        os.makedirs(f'{OUT}/{level}/{x}', exist_ok=True)
        for y in range(rows):
            tile = Image.new('RGBA', (TS, TS), (0, 0, 0, 0))
            tile.paste(img.crop((x * TS, y * TS, min(wl, (x + 1) * TS), min(hl, (y + 1) * TS))), (0, 0))
            if tile.getextrema()[3][0] == 255:  # tuile pleine : pas besoin de canal alpha
                tile = tile.convert('RGB')
            fn = f'{OUT}/{level}/{x}/{y}.webp'
            tile.save(fn, 'WEBP', quality=80, method=6)
            total += os.path.getsize(fn)
            n += 1
    print('niveau', level, wl, hl, cols, rows, round(time.time() - t, 1))
print('tuiles', n, 'octets', total)
