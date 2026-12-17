# Build the per-cell zone rasters used by the website.
import numpy as np, time, cv2, json, sys, zlib, math
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, '/tmp/scripts')
from gazetteer import PLACES
from regions import *
t = time.time()
MW, MH = 5379, 7503
B = 6                       # cell size in master px
GW, GH = math.ceil(MW/B), math.ceil(MH/B)
d = np.load('/tmp/work/materials.npz')
mf, text, white, R = d['mf'], d['text'], d['white'], d['R']
h, w = mf.shape            # half-res
X, WAT, GRN, OLV, SND, URB, BLD = 0,1,2,3,4,5,6
k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n,n))
def frac(mask, r):
    ks = 2*r+1
    return cv2.boxFilter(mask.astype(np.float32), -1, (ks,ks), normalize=True, borderType=cv2.BORDER_REFLECT)
def poly_mask(poly, scale, shape):
    m = np.zeros(shape, np.uint8)
    pts = np.array([[x*scale, y*scale] for x,y in poly], np.float64)
    cv2.fillPoly(m, [np.round(pts*16).astype(np.int32)], 1, lineType=cv2.LINE_8, shift=4)
    return m > 0
def disc_mask(x, y, r, scale, shape):
    m = np.zeros(shape, np.uint8)
    cv2.circle(m, (int(round(x*scale*16)), int(round(y*scale*16))), int(round(r*scale*16)), 1, -1, shift=4)
    return m > 0
HS = 0.5  # master -> half-res scale
# ------------------------------------------------------------------ water
water = (mf == WAT)
land = ~water
wo = cv2.morphologyEx(water.astype(np.uint8), cv2.MORPH_OPEN, k(41))
n, cc = cv2.connectedComponents(wo, connectivity=4)
bl = np.unique(np.concatenate([cc[0], cc[-1], cc[:,0], cc[:,-1]])); bl = bl[bl>0]
seed_ids = set(bl.tolist())
SEA_SEEDS = [(3950,4330),(4480,3000),(4060,4380),(4300,3420),(4150,3000),(4600,4356),(3750,4950),(3950,3950),(4150,2600),(4120,2250),(3600,5150),(1550,2250),(1265,2518)]
for (sx, sy) in SEA_SEEDS:
    hx, hy = int(sx*HS), int(sy*HS)
    if water[hy, hx]:
        lab_id = cc[hy, hx]
        if lab_id > 0: seed_ids.add(int(lab_id))
        else:
            # seed sits in a narrow channel: seed the raw water component locally
            cv2.circle(wo, (hx, hy), 6, 1, -1)
n, cc = cv2.connectedComponents(wo & water.astype(np.uint8), connectivity=4)
for (sx, sy) in SEA_SEEDS:
    hx, hy = int(sx*HS), int(sy*HS)
    if cc[hy, hx] > 0: seed_ids.add(int(cc[hy, hx]))
bl2 = np.unique(np.concatenate([cc[0], cc[-1], cc[:,0], cc[:,-1]])); bl2 = bl2[bl2>0]
seed_ids |= set(bl2.tolist())
sea = np.isin(cc, list(seed_ids)) & water
cross = np.array([[0,1,0],[1,1,1],[0,1,0]], np.uint8)
wat8 = water.astype(np.uint8)
front = sea.astype(np.uint8)
for i in range(220):
    nxt = cv2.dilate(front, cross) & wat8
    if (nxt == front).all(): break
    front = nxt
sea = front > 0
inland = water & ~sea
print('water', time.time()-t, sea.sum(), inland.sum())
Rmin = cv2.erode(R, np.ones((7,7), np.uint8))
Rs = cv2.blur(Rmin.astype(np.float32), (15,15))
dist_land = ndi.distance_transform_edt(water)          # for water px: distance to land (half px)
deep = sea & (Rs < 28) & (dist_land > 25)
dist_sea = ndi.distance_transform_edt(~sea)            # for any px: distance to sea
dist_water = ndi.distance_transform_edt(~water)
# ------------------------------------------------------------------ urban / roads
urb = ((mf == URB) | (mf == BLD)).astype(np.uint8)
urb_open = cv2.morphologyEx(urb, cv2.MORPH_OPEN, k(9))
u_frac = frac(urb_open, 30)
b_frac = frac(mf == BLD, 40)
road = ((((urb > 0) & (urb_open == 0)) | white) & land & (text == 0))
nt = (text == 0).astype(np.float32)
rd = cv2.boxFilter((road & (text == 0)).astype(np.float32), -1, (101,101)) / np.maximum(cv2.boxFilter(nt, -1, (101,101)), 0.05)
access = (road | (urb_open > 0))
dist_access = ndi.distance_transform_edt(~access)
# ------------------------------------------------------------------ wetland
w_frac = frac(water, 30)
edges = (cv2.morphologyEx(water.astype(np.uint8), cv2.MORPH_GRADIENT, k(3)) > 0)
e_frac = frac(edges, 30)
in_frac = frac(inland, 30)
wet_zone = np.zeros(mf.shape, bool)
for poly in WETLAND_POLYS:
    wet_zone |= poly_mask(poly, HS, mf.shape)
mosaic_relaxed = (w_frac > 0.08) & (w_frac < 0.93) & (e_frac > 0.05)
mosaic_strict = (w_frac > 0.2) & (w_frac < 0.8) & (e_frac > 0.12) & (in_frac > 0.1)
mosaic = (wet_zone & mosaic_relaxed) | mosaic_strict
# ------------------------------------------------------------------ terrain at half-res
T_NONE, T_OCEAN, T_COAST, T_INLAND, T_BEACH, T_CITY, T_RES, T_IND, T_FOREST, T_COUNTRY, T_WET = range(11)
T = np.zeros(mf.shape, np.uint8)
natural = land & ((mf == GRN) | (mf == OLV) | (mf == SND))
T[sea] = T_COAST
T[deep] = T_OCEAN
T[inland] = T_INLAND
T[inland & wet_zone & (e_frac > 0.05)] = T_WET
beach = (mf == SND) & (dist_water <= 45)
T[land & (mf == SND)] = T_COUNTRY
T[beach] = T_BEACH
nat = natural & ~beach
forest = nat & (mf == GRN) & (rd < 0.06)
T[nat] = T_COUNTRY
T[forest] = T_FOREST
highl = poly_mask(HIGHLANDS, HS, mf.shape)
T[nat & highl & (mf == GRN) & (rd < 0.12)] = T_FOREST
T[nat & mosaic] = T_WET
urban_px = land & (urb_open > 0)
T[urban_px] = T_RES
T[urban_px & (b_frac > 0.13)] = T_CITY
# green pockets inside towns -> residential (parks, gardens)
T[nat & ~beach & (u_frac > 0.45)] = T_RES
# industrial overrides from POIs
for pid, shape in POI_SHAPES.items():
    cat = [p for p in PLACES if p[0] == pid][0][4]['cat']
    if cat not in ('air', 'industry'): continue
    m = poly_mask(shape, HS, mf.shape) if isinstance(shape, list) else disc_mask(*shape, HS, mf.shape)
    if isinstance(shape, list) and pid != 'quarry':
        T[m & land & ~beach] = T_IND
    else:
        T[m & land & ((mf == OLV) | urban_px | (mf == SND)) & ~beach] = T_IND
# leftover land px (thin roads, odd colours) take the nearest assigned class
left = land & (T == 0)
if left.any():
    idx = ndi.distance_transform_edt(left | (T == 0) & land, return_distances=False, return_indices=True)
    T[left] = T[tuple(idx)][left]
print('terrain', time.time()-t, np.bincount(T.ravel(), minlength=11))
np.savez_compressed('/tmp/work/terrain_half.npz', T=T, sea=sea, inland=inland, land=land, highl=highl,
                    dist_access=dist_access.astype(np.float32), dist_sea=dist_sea.astype(np.float32), urban_px=urban_px)
# ------------------------------------------------------------------ aggregate to cells (3x3 half px)
def to_cells_mode(A, nclass):
    hh, ww = GH*3, GW*3
    P = np.zeros((hh, ww), A.dtype); P[:A.shape[0], :A.shape[1]] = A[:hh, :ww]
    counts = np.zeros((nclass, GH, GW), np.uint8)
    for c in range(nclass):
        counts[c] = (P == c).reshape(GH, 3, GW, 3).sum(axis=(1,3))
    return counts.argmax(0).astype(np.uint8), counts
def to_cells_min(A):
    hh, ww = GH*3, GW*3
    P = np.full((hh, ww), A.max(), A.dtype); P[:A.shape[0], :A.shape[1]] = A[:hh, :ww]
    return P.reshape(GH,3,GW,3).min(axis=(1,3))
def to_cells_any(A):
    hh, ww = GH*3, GW*3
    P = np.zeros((hh, ww), bool); P[:A.shape[0], :A.shape[1]] = A[:hh, :ww]
    return P.reshape(GH,3,GW,3).any(axis=(1,3))
Tc, _ = to_cells_mode(T, 11)
# mark the padded area outside the map as none
Tc[:, (MW//B)+ (1 if MW%B else 0):] = 0
np.save('/tmp/work/Tc.npy', Tc)
landc = np.isin(Tc, [T_BEACH, T_CITY, T_RES, T_IND, T_FOREST, T_COUNTRY, T_WET])
seac = np.isin(Tc, [T_OCEAN, T_COAST])
waterc = np.isin(Tc, [T_OCEAN, T_COAST, T_INLAND])
# ------------------------------------------------------------------ islands (land components, bridges cut since roads were filled)
landsolid = ~seac
n, comp = cv2.connectedComponents(landsolid.astype(np.uint8), connectivity=4)
sizes = np.bincount(comp.ravel())
sizes[0] = 0
main = sizes.argmax()
island = landsolid & (comp != main)
print('components', n, 'mainland cells', sizes[main])
# ------------------------------------------------------------------ flags
dist_access_c = to_cells_min(dist_access) * 2      # master px
dist_sea_c = to_cells_min(dist_sea) * 2
highl_c = to_cells_any(highl)
F_ISLAND, F_COASTAL, F_ROAD, F_REMOTE, F_RELIEF = 1, 2, 4, 8, 16
flags = np.zeros((GH, GW), np.uint8)
flags[island & landc] |= F_ISLAND
flags[landc & (dist_sea_c <= 160)] |= F_COASTAL
flags[landc & (dist_access_c <= 15)] |= F_ROAD      # ≈ 40 m d’une route
flags[landc & (dist_access_c >= 60)] |= F_REMOTE   # ≈ 160 m de toute route
flags[landc & highl_c & np.isin(Tc, [T_FOREST, T_COUNTRY, T_WET])] |= F_RELIEF
np.save('/tmp/work/flags.npy', flags); np.save('/tmp/work/comp.npy', comp); np.save('/tmp/work/main.npy', np.array([main]))
print('flags', time.time()-t, [(name, int(((flags & f) > 0).sum())) for name, f in [('island',1),('coastal',2),('road',4),('remote',8),('relief',16)]])
