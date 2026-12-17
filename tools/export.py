import numpy as np, json, zlib, sys, struct
sys.path.insert(0, '/tmp/scripts')
from gazetteer import PLACES
from regions import EXTRA_WATER, POI_SHAPES
Tc = np.load('/tmp/work/Tc.npy'); county = np.load('/tmp/work/county.npy'); area = np.load('/tmp/work/area.npy')
poi = np.load('/tmp/work/poi.npy'); flags = np.load('/tmp/work/flags.npy')
GH, GW = Tc.shape
places = list(PLACES) + list(EXTRA_WATER)
pid = {p[0]: i+1 for i, p in enumerate(places)}
layers = [Tc, county, area, poi, flags]
raw = b''.join(l.astype(np.uint8).tobytes() for l in layers)
header = struct.pack('<4sHHB', b'VIMZ', GW, GH, len(layers))
blob = zlib.compress(header + raw, 9)
# en base64 dans un .txt : servi partout comme du texte (les .bin sont refusés par certains hébergeurs)
import base64
open('/tmp/site/data/zones.grid.txt', 'w').write(base64.b64encode(blob).decode('ascii') + '\n')
print('zones.grid.txt', len(blob), 'bytes zlib; raw', len(raw))
for name, l in zip(['terrain','county','area','poi','flags'], layers):
    print(name, len(zlib.compress(l.tobytes(), 9)))
# ---- metadata
B = 6
yy, xx = np.mgrid[0:GH, 0:GW]
layer_of = {'county': 'county', 'poi': 'poi'}
children = {}
for p in places:
    par = p[4].get('parent')
    if par: children.setdefault(par, []).append(p[0])
# nature sub-areas
children.setdefault('grassrivers', []).extend(['guttermarsh'])
out_places = []
for p in places:
    key, name, kind, (ax, ay), extra = p
    lay = 'county' if kind == 'county' else ('poi' if kind == 'poi' else 'area')
    ids = [pid[key]] + [pid[c] for c in children.get(key, [])]
    arr = {'county': county, 'area': area, 'poi': poi}[lay]
    m = np.isin(arr, ids)
    n = int(m.sum())
    rec = {'key': key, 'name': name, 'kind': kind, 'id': pid[key], 'layer': lay, 'ids': ids,
           'x': ax, 'y': ay, 'cells': n}
    if extra.get('parent'): rec['parent'] = extra['parent']
    if extra.get('cat'): rec['cat'] = extra['cat']
    if n:
        ys, xs = np.nonzero(m)
        rec['bbox'] = [int(xs.min()*B), int(ys.min()*B), int((xs.max()+1)*B), int((ys.max()+1)*B)]
        # county of the anchor area (majority)
        cid = np.bincount(county[m]).argmax()
        if cid: rec['county'] = places[cid-1][0]
    out_places.append(rec)
meta = {
  'version': 1,
  'map': {'width': 5379, 'height': 7503, 'pxPerMile': 600},
  'grid': {'cell': B, 'cols': int(GW), 'rows': int(GH)},
  'poster': {'colLines': [589 + 600*i for i in range(8)], 'rowLines': [448.5 + 600*i for i in range(12)]},
  'terrainCounts': np.bincount(Tc.ravel(), minlength=11).tolist(),
  'places': out_places,
}
json.dump(meta, open('/tmp/site/data/zones.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os
print('zones.json', os.path.getsize('/tmp/site/data/zones.json'))
for r in out_places:
    if r['cells'] == 0: print('EMPTY', r['key'], r['kind'])
