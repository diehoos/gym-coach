# Adds the glow around the neon and saves the picture: python glow.py <in.png> <out.webp>     (pip install pillow)
import sys
from PIL import Image, ImageChops, ImageFilter
im = Image.open(sys.argv[1]).convert('RGB'); w, h = im.size; q = im.resize((w // 4, h // 4))
q = q.point(lambda v: max(0, v - 120) * 255 // 135).filter(ImageFilter.GaussianBlur(w * .025 / 4)).point(lambda v: int(v * .55))
ImageChops.screen(im, q.resize((w, h), Image.BICUBIC)).save(sys.argv[2], quality=80, method=6)
