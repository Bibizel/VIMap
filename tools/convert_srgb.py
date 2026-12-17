import sys, io, time
from PIL import Image, ImageCms
Image.MAX_IMAGE_PIXELS = None
src, dst = sys.argv[1], sys.argv[2]
t = time.time()
im = Image.open(src)
print(im.mode, im.size, im.info.keys())
icc = im.info.get('icc_profile')
im.load()
print('loaded', time.time()-t)
src_prof = ImageCms.ImageCmsProfile(io.BytesIO(icc))
dst_prof = ImageCms.createProfile('sRGB')
for intent_name, intent in [('perceptual', ImageCms.Intent.PERCEPTUAL)]:
    xf = ImageCms.buildTransform(src_prof, dst_prof, 'CMYK', 'RGB', renderingIntent=intent)
    out = ImageCms.applyTransform(im, xf)
    print('converted', time.time()-t)
    out.save(dst, quality=95) if dst.endswith('.jpg') else out.save(dst)
    print('saved', time.time()-t)
