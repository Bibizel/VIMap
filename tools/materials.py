# Step 1: material classes at half resolution, text removed, unknowns filled.
import numpy as np, time, cv2, sys
from PIL import Image
from skimage import color
from scipy import ndimage as ndi
sys.path.insert(0, '/tmp/scripts')
from gazetteer import BIG_LABELS
Image.MAX_IMAGE_PIXELS=None
t=time.time()
src = Image.open('/tmp/work/master.png').convert('RGB')
W,H = src.size
half = np.asarray(src.resize((W//2, H//2), Image.BOX))
h, w = half.shape[:2]
lab = color.rgb2lab(half/255.0).astype(np.float32)
L,a,b = lab[...,0], lab[...,1], lab[...,2]
C = np.sqrt(a*a+b*b)
X, WAT, GRN, OLV, SND, URB, BLD = 0,1,2,3,4,5,6
m = np.full(L.shape, X, np.uint8)
m[(b < -9) & (a < -12) & (L > 30)] = WAT
m[(a <= -14) & (b >= -9) & (L > 22) & (L < 80)] = GRN
m[(b > 8) & (a > -24) & (a <= -6) & (L > 40) & (L < 85)] = OLV
m[(b > 12) & (a > -6) & (L > 55) & (L < 86)] = SND
m[(C < 10) & (L > 45) & (L <= 88) & (b >= -9)] = URB
m[(b < -9) & (a > -12) & (L > 45) & (L < 85)] = BLD
k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n,n))
nd = ((L < 52) & (C < 14)).astype(np.uint8)
poi = ((L < 50) & (a > 4) & (b < -8)).astype(np.uint8)
txt = cv2.morphologyEx(nd, cv2.MORPH_CLOSE, k(9))
txt = cv2.morphologyEx(txt, cv2.MORPH_OPEN, k(7))
ptxt = cv2.morphologyEx(poi, cv2.MORPH_CLOSE, k(7))
ptxt = cv2.morphologyEx(ptxt, cv2.MORPH_OPEN, k(3))
text = cv2.dilate(txt | ptxt, k(9))
n, lab_cc, stats, _ = cv2.connectedComponentsWithStats(text, 8)
keep = np.zeros(n, bool)
for i in range(1, n):
    x,y,ww,hh,area = stats[i]
    if area >= 60 and min(ww,hh) >= 8:
        keep[i] = True
text = keep[lab_cc].astype(np.uint8)
for (x0,y0,x1,y1) in BIG_LABELS:
    text[max(0,(y0-14)//2):(y1+14)//2, max(0,(x0-14)//2):(x1+14)//2] = 1
m[text > 0] = X
# grid lines (known positions) -> unknown, so they get filled from both sides
for gx in [589 + 600*i for i in range(8)]:
    c = int(round(gx/2)); m[:, max(0,c-2):c+3] = X
for gy in [448.5 + 600*i for i in range(12)]:
    r = int(round(gy/2)); m[max(0,r-2):r+3, :] = X
white = (L > 88) & (text == 0)
m[L > 88] = X
unk = (m == X)
known = (~unk).astype(np.float32)
mf = m.copy()
todo = unk.copy()
for sigma in [3, 8, 20, 50]:
    ks = int(sigma*3)*2+1
    den = cv2.GaussianBlur(known, (ks,ks), sigma)
    best = np.zeros(m.shape, np.float32); arg = np.zeros(m.shape, np.uint8)
    for c in range(1,7):
        pc = cv2.GaussianBlur(((m==c)&~unk).astype(np.float32), (ks,ks), sigma)
        sel = pc > best
        best[sel] = pc[sel]; arg[sel] = c
    ok = todo & (den > 0.15)
    mf[ok] = arg[ok]
    todo &= ~ok
if todo.any():
    idx = ndi.distance_transform_edt(unk, return_distances=False, return_indices=True)
    mf[todo] = m[tuple(idx)][todo]
np.savez_compressed('/tmp/work/materials.npz', mf=mf, text=text, white=white, R=half[...,0], L=L, raw=m)
pal = np.array([[255,0,255],[40,110,210],[40,140,60],[180,180,70],[240,210,120],[150,150,150],[120,110,220]], np.uint8)
Image.fromarray(pal[mf]).save('/tmp/work/materials.png')
print('materials done', time.time()-t, np.bincount(mf.ravel(), minlength=7))
