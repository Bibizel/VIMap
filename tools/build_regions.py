import numpy as np, cv2, json, sys, math, zlib, time
from scipy import ndimage as ndi
sys.path.insert(0, '/tmp/scripts')
from gazetteer import PLACES
from regions import *
t = time.time()
MW, MH, B = 5379, 7503, 6
Tc = np.load('/tmp/work/Tc.npy'); flags = np.load('/tmp/work/flags.npy')
comp = np.load('/tmp/work/comp.npy'); main = int(np.load('/tmp/work/main.npy')[0])
GH, GW = Tc.shape
S = 1.0 / B
T_NONE, T_OCEAN, T_COAST, T_INLAND, T_BEACH, T_CITY, T_RES, T_IND, T_FOREST, T_COUNTRY, T_WET = range(11)
sea = np.isin(Tc, [T_OCEAN, T_COAST]); inland = (Tc == T_INLAND)
land = np.isin(Tc, [T_BEACH, T_CITY, T_RES, T_IND, T_FOREST, T_COUNTRY, T_WET])
urban = np.isin(Tc, [T_CITY, T_RES, T_IND])
valid = Tc != T_NONE
places = list(PLACES) + list(EXTRA_WATER)
pid = {p[0]: i+1 for i, p in enumerate(places)}     # 1-based ids shared by all layers
info = {p[0]: p for p in places}
def poly_mask(poly):
    m = np.zeros((GH, GW), np.uint8)
    pts = np.array([[x*S, y*S] for x, y in poly])
    cv2.fillPoly(m, [np.round(pts*16).astype(np.int32)], 1, shift=4)
    return m > 0
def disc_mask(x, y, r):
    m = np.zeros((GH, GW), np.uint8)
    cv2.circle(m, (int(round(x*S*16)), int(round(y*S*16))), int(round(r*S*16)), 1, -1, shift=4)
    return m > 0
yy, xx = np.mgrid[0:GH, 0:GW]
cx = (xx + 0.5) * B; cy = (yy + 0.5) * B          # cell centres in master px
# ---------------------------------------------------------------- counties
county = np.zeros((GH, GW), np.uint8)
for cid, poly in COUNTY_POLYS.items():
    county[poly_mask(poly)] = pid[cid]
county_land = np.where(land | inland, county, 0)
# water: nearest land county within 70 cells
dist, (iy, ix) = ndi.distance_transform_edt(~(land | inland), return_indices=True)
county_w = county_land[iy, ix]
county = np.where(land | inland, county_land, np.where(sea & (dist <= 70), county_w, 0)).astype(np.uint8)
# ---------------------------------------------------------------- areas
area = np.zeros((GH, GW), np.uint8)
# (a) sea: bays within 110 cells, else ocean sectors
bays = [p for p in places if p[2] == 'water' and p[0] not in ('atlantic', 'gulf', 'straits')]
best = np.full((GH, GW), 1e9, np.float32); barg = np.zeros((GH, GW), np.uint8)
for p in bays:
    x, y = p[3]; dd = np.hypot(cx - x, cy - y)
    lim = 520 if p[0] in ('leonidabay', 'vicebay') else 640
    sel = (dd < best) & (dd <= lim)
    best[sel] = dd[sel]; barg[sel] = pid[p[0]]
icx, icy = 2900, 3700
ang = np.degrees(np.arctan2(cy - icy, cx - icx))   # 0 = east, 90 = south
ocean = np.where((ang > 55) & (ang < 125), pid['straits'], np.where(np.abs(ang) <= 90, pid['atlantic'], pid['gulf'])).astype(np.uint8)
# north: split by x
ocean = np.where((ang < -55) & (ang > -125), np.where(cx > icx, pid['atlantic'], pid['gulf']), ocean).astype(np.uint8)
dl = ndi.distance_transform_edt(~(land | inland))
bay_ok = (Tc == T_COAST) & (dl <= 60)
area[sea] = np.where((barg > 0) & bay_ok, barg, ocean)[sea]
# (b) inland water: nearest named lake/river within 85 cells
lakes = [p for p in places if p[2] == 'water_in']
best[:] = 1e9; barg[:] = 0
for p in lakes:
    x, y = p[3]; dd = np.hypot(cx - x, cy - y)
    lim = 560 if p[0] in ('lakeleonida', 'nehrling') else 420
    sel = (dd < best) & (dd <= lim)
    best[sel] = dd[sel]; barg[sel] = pid[p[0]]
area[inland] = barg[inland]
# (c) rural localities (discs on land)
for lid, r in RURAL_RADIUS.items():
    if r <= 0: continue
    x, y = info[lid][3]
    m = disc_mask(x, y, r) & land & (comp == main)
    area[m] = pid[lid]
# (d) nature areas (land + inland/wetland water)
nat_any = np.zeros((GH, GW), bool)
for nid, poly in NATURE_POLYS.items():
    m = poly_mask(poly) & (land | inland)
    area[m & ~urban] = pid[nid]; nat_any |= m
for nid, (x, y, r) in NATURE_DISCS.items():
    m = disc_mask(x, y, r) & (land | inland)
    area[m & ~urban] = pid[nid]; nat_any |= m
# (e) anchors -> home component
def home(x, y):
    gx, gy = int(x*S), int(y*S)
    r = 0
    while r < 70:
        y0, y1, x0, x1 = max(0, gy-r), min(GH, gy+r+1), max(0, gx-r), min(GW, gx+r+1)
        sub = land[y0:y1, x0:x1]
        if sub.any():
            ys, xs = np.nonzero(sub)
            dd = (ys + y0 - gy)**2 + (xs + x0 - gx)**2
            j = dd.argmin()
            return comp[ys[j] + y0, xs[j] + x0]
        r += 3
    return -1
urban_kinds = ('town', 'district', 'island')
anchors = [p for p in places if p[2] in urban_kinds and p[0] != 'vicecity']
homes = {p[0]: home(*p[3]) for p in anchors}
# islands (non-mainland components)
ncomp = comp.max() + 1
comp_anchors = {}
for p in anchors:
    hc = homes[p[0]]
    if hc >= 0 and hc != main:
        comp_anchors.setdefault(hc, []).append(p)
for c, plist in comp_anchors.items():
    m = (comp == c) & land
    if len(plist) == 1:
        area[m] = pid[plist[0][0]]
    else:
        bd = np.full(m.sum(), 1e9); ba = np.zeros(m.sum(), np.uint8)
        for p in plist:
            dd = np.hypot(cx[m] - p[3][0], cy[m] - p[3][1])
            s2 = dd < bd; bd[s2] = dd[s2]; ba[s2] = pid[p[0]]
        area[m] = ba
isl_anchors = [p for p in places if p[2] == 'island']
named = set(comp_anchors.keys())
props = ndi.find_objects(comp)
for c in range(1, ncomp):
    if c == main or c in named or props[c-1] is None: continue
    sl = props[c-1]
    m = (comp[sl] == c) & land[sl]
    if not m.any(): continue
    ys, xs = np.nonzero(m)
    px = (xs + sl[1].start + 0.5) * B; py = (ys + sl[0].start + 0.5) * B
    bestd, bestp = 1e9, None
    for p in isl_anchors:
        dd = np.min(np.hypot(px - p[3][0], py - p[3][1]))
        if dd < bestd: bestd, bestp = dd, p
    if bestp is not None and bestd <= 450:
        sub = area[sl]; sub[m] = pid[bestp[0]]; area[sl] = sub
# mainland urban cells -> nearest town/district anchor within 650 px
main_anchors = [p for p in anchors if homes[p[0]] == main and p[0] not in RURAL_RADIUS]
um = urban & (comp == main)
near_urban = cv2.dilate(um.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
vcia_m = poly_mask(POI_SHAPES['vcia'])
um2 = near_urban & land & (comp == main) & ~nat_any & ~vcia_m
bd = np.full(um2.sum(), 1e9); ba = np.zeros(um2.sum(), np.uint8)
for p in main_anchors:
    dd = np.hypot(cx[um2] - p[3][0], cy[um2] - p[3][1])
    lim = 650
    s2 = (dd < bd) & (dd <= lim); bd[s2] = dd[s2]; ba[s2] = pid[p[0]]
cur = area[um2]
area[um2] = np.where(ba > 0, ba, cur)
# ---------------------------------------------------------------- POIs
poi = np.zeros((GH, GW), np.uint8)
order = sorted(POI_SHAPES.items(), key=lambda kv: -(1e9 if isinstance(kv[1], list) else kv[1][2]))
for p_id, shape in order:
    m = poly_mask(shape) if isinstance(shape, list) else disc_mask(*shape)
    poi[m & land] = pid[p_id]
print('regions', time.time() - t)
np.save('/tmp/work/county.npy', county); np.save('/tmp/work/area.npy', area); np.save('/tmp/work/poi.npy', poi)
json.dump({'pid': pid}, open('/tmp/work/pid.json', 'w'))
