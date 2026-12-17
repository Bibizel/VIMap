import numpy as np, cv2, time
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
t=time.time()
im = np.asarray(Image.open('/tmp/work/map_full_srgb.png').convert('RGB')).astype(np.float32)
H,W,_ = im.shape
VX = [787+600*k for k in range(8)]
HY = [646+600*k for k in range(12)]  # lines occupy y=646,647

# --- measure grid line alpha profiles in flat sea ---
# vertical line at x=787 for y 250..400; background = pixels at x 780, 794
def alpha_profile_v(x, y0, y1, offs):
    bg = (im[y0:y1, x-7] + im[y0:y1, x+7]) / 2
    res = []
    for o in offs:
        c = im[y0:y1, x+o]
        a = ((c - bg) / np.maximum(1e-3, 255 - bg)).mean(axis=0)
        res.append(a)
    return np.array(res)
def alpha_profile_h(y, x0, x1, offs):
    bg = (im[y-7, x0:x1] + im[y+8, x0:x1]) / 2
    res = []
    for o in offs:
        c = im[y+o, x0:x1]
        a = ((c - bg) / np.maximum(1e-3, 255 - bg)).mean(axis=0)
        res.append(a)
    return np.array(res)
av = alpha_profile_v(787, 250, 400, [-1,0,1])
ah = alpha_profile_h(646, 220, 450, [0,1])
print('alpha V', av.round(3)); print('alpha H', ah.round(3))
av_m = av.mean(axis=1); ah_m = ah.mean(axis=1)

# --- masks ---
fill = np.zeros((H,W), np.uint8)
# legend rect
fill[415:1495, 472:1317] = 1
# seal disk
yy, xx = np.ogrid[:H, :W]
cx, cy, r = 4584, 6512, 352
fill[(xx-cx)**2 + (yy-cy)**2 <= r*r] = 1
# title text: white pixels dilated
R = im[...,0]
gm = np.zeros((H,W), bool)
for x in VX: gm[:, x-2:x+3] = True
for y in HY: gm[y-1:y+3, :] = True
tx0, ty0, tx1, ty1 = 3950, 6920, 5230, 7340
txt = np.zeros((H,W), np.uint8)
sub = (R[ty0:ty1, tx0:tx1] > 60) & (~gm[ty0:ty1, tx0:tx1])
txt[ty0:ty1, tx0:tx1] = sub.astype(np.uint8)
txt = cv2.dilate(txt, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17,17)))
fill |= txt
# solve region = fill + grid lines within a margin around fill regions
region = cv2.dilate(fill, cv2.getStructuringElement(cv2.MORPH_RECT, (301,301)))
unknown = (fill.astype(bool) | (gm & region.astype(bool)))
known = (~unknown).astype(np.float32)
# --- background estimate by normalized convolution, multi-scale ---
out = im.copy()
ys, xs = np.where(region>0)
y0, y1, x0, x1 = ys.min(), ys.max()+1, xs.min(), xs.max()+1
# process each connected bbox separately for speed
n, lab = cv2.connectedComponents(region)
for i in range(1, n):
    ys, xs = np.where(lab==i)
    y0, y1, x0, x1 = max(0,ys.min()-50), min(H,ys.max()+51), max(0,xs.min()-50), min(W,xs.max()+51)
    sub = im[y0:y1, x0:x1]
    k = known[y0:y1, x0:x1]
    unk = unknown[y0:y1, x0:x1]
    est = np.zeros_like(sub)
    done = np.zeros(unk.shape, bool)
    for sigma in [8, 20, 50, 120, 300]:
        ks = int(sigma*3)*2+1
        num = cv2.GaussianBlur(sub * k[...,None], (ks,ks), sigma)
        den = cv2.GaussianBlur(k, (ks,ks), sigma)
        ok = (den > 0.25) & unk & ~done
        est[ok] = num[ok] / den[ok][...,None]
        done |= ok
    # anything left
    left = unk & ~done
    if left.any():
        est[left] = (sub*k[...,None]).sum((0,1)) / k.sum()
    # smooth the estimate inside unknown to remove scale seams
    est_s = cv2.GaussianBlur(np.where(unk[...,None], est, sub), (61,61), 15)
    res = np.where(unk[...,None], est_s, sub)
    out[y0:y1, x0:x1] = res
# --- re-add grid lines over unknown areas ---
U = unknown
for x in VX:
    for o, a in zip([-1,0,1], av):
        col = x+o
        sel = U[:, col]
        out[sel, col] = out[sel, col] + a*(255 - out[sel, col])
for y in HY:
    for o, a in zip([0,1], ah):
        row = y+o
        sel = U[row, :]
        out[row, sel] = out[row, sel] + a*(255 - out[row, sel])
out = np.clip(out + np.random.normal(0, 0.5, out.shape).astype(np.float32)*unknown[...,None], 0, 255)
# --- crop to frame ---
crop = out[198:7701, 198:5577].round().astype(np.uint8)
# la première et la dernière colonne gardent le filet sombre du cadre : on les recouvre de mer
crop[:, 0] = crop[:, 1]
crop[:, -1] = crop[:, -2]
print('crop', crop.shape, time.time()-t)
Image.fromarray(crop).save('/tmp/work/master.png')
np.save('/tmp/work/fillmask.npy', fill[198:7701, 198:5577])
print('done', time.time()-t)
