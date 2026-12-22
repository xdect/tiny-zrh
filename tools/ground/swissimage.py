# Makes the base map's ground-colour picture for Zurich from swisstopo's SWISSIMAGE orthophoto (free to use with the
# credit "© swisstopo"), in place of Bengaluru's Sentinel-2 scene (sentinel.py): the true colour of the ground round
# the airport, resampled onto the map's own frame (metres east and north of geo.js's ORIGIN, north up), graded a little
# lighter for an illustration and simplified into flat patches exactly as sentinel.py does. Also writes green.png, a
# greenness picture in green.py's form (grey = how green, 0 for none), from the same photo's colours.
# Writes public/ground/sentinel.png, sentinel.webp, sentinel.json, green.png and green.json (the page's names).
#
# usage: python3 tools/ground/swissimage.py   (needs numpy and pillow; tiles are kept in out/swissimage/)
import json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
ORIGIN = (47.4625, 8.5505)  # as public/shared/geo.js
EXTENT = (-4600, -4200, 4800, 4800)  # map metres: x0, y0, x1, y1, round the map's data with a margin
BASE_M = 2.5  # the photo is sampled at this many metres a pixel before it is simplified
Z = 16  # the WMTS level read (about 1.6 m a pixel at Zurich)
URL = 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg'
UA = 'tiny-zrh/0.1 (Tiny ZRH, a free live model of Zurich airport; local use)'
CACHE = os.path.join(ROOT, 'out', 'swissimage')
os.makedirs(CACHE, exist_ok=True)

KY = 6378137 * math.pi / 180
KX = KY * math.cos(ORIGIN[0] * math.pi / 180)
x0, y0, x1, y1 = EXTENT
w, h = int((x1 - x0) / BASE_M), int((y1 - y0) / BASE_M)
gx = x0 + (np.arange(w) + 0.5) * BASE_M
gy = y1 - (np.arange(h) + 0.5) * BASE_M
X, Y = np.meshgrid(gx, gy)
lat = ORIGIN[0] + Y / KY
lon = ORIGIN[1] + X / KX
# Web Mercator pixel coordinates at level Z (256 px tiles).
n = 2 ** Z * 256
px = (lon + 180) / 360 * n
py = (1 - np.log(np.tan(np.radians(lat)) + 1 / np.cos(np.radians(lat))) / math.pi) / 2 * n
tx0, tx1 = int(px.min() // 256), int(px.max() // 256)
ty0, ty1 = int(py.min() // 256), int(py.max() // 256)

def tile(xy):
	x, y = xy
	f = os.path.join(CACHE, f'{Z}_{x}_{y}.jpeg')
	if not os.path.exists(f):
		req = urllib.request.Request(URL.format(z=Z, x=x, y=y), headers={'User-Agent': UA})
		with urllib.request.urlopen(req, timeout=60) as r:
			open(f, 'wb').write(r.read())
	return xy, f

need = [(x, y) for x in range(tx0, tx1 + 1) for y in range(ty0, ty1 + 1)]
print(f'{len(need)} tiles at level {Z}', flush=True)
mosaic = Image.new('RGB', ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
with ThreadPoolExecutor(8) as pool:
	for (x, y), f in pool.map(tile, need):
		mosaic.paste(Image.open(f).convert('RGB'), ((x - tx0) * 256, (y - ty0) * 256))
M = np.asarray(mosaic, dtype=np.float32)
# Bilinear sample of the mosaic at every map pixel (the frames differ by well under a degree here).
mx, my = px - tx0 * 256 - 0.5, py - ty0 * 256 - 0.5
ix, iy = np.clip(np.floor(mx).astype(int), 0, M.shape[1] - 2), np.clip(np.floor(my).astype(int), 0, M.shape[0] - 2)
fx, fy = (mx - ix)[..., None], (my - iy)[..., None]
rgb = (M[iy, ix] * (1 - fx) * (1 - fy) + M[iy, ix + 1] * fx * (1 - fy) + M[iy + 1, ix] * (1 - fx) * fy + M[iy + 1, ix + 1] * fx * fy) / 255

# Greenness, as green.py's NDVI picture is read (grey / 255, about 0.3 for mown grass): an RGB stand-in, as the photo
# has no near-infrared band. Visible-band VARI, scaled so that meadow lands near 0.35 to 0.5 and paving at 0.
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
vari = (g - r) / np.maximum(g + r - b, 0.05)
green = np.clip(vari * 2.2 + 0.08, 0, 1)
gimg = Image.fromarray((green * 255).astype(np.uint8)).resize((int((x1 - x0) / 10), int((y1 - y0) / 10)), Image.BOX)
gimg.save(os.path.join(ROOT, 'public/ground/green.png'))
json.dump({'extent': EXTENT, 'mPerPx': 10, 'ndvi': 'grey value / 255: a visible-band greenness from SWISSIMAGE, standing in for NDVI', 'credit': '© swisstopo (SWISSIMAGE)'}, open(os.path.join(ROOT, 'public/ground/green.json'), 'w'))

# Graded as sentinel.py grades its scene: lighter, the mid-tones and shadows lifted. Swiss summer photos are greener
# and darker than Karnataka's dry season, so a touch more lift.
rgb = np.clip(rgb ** 0.78 * 1.1, 0, 1)
img = Image.fromarray((rgb * 255).astype(np.uint8))
# Simplified into flat patches with clean edges, as fields and woods look from above (sentinel.py): smoothed within
# patches (median), reduced to a palette of COLOURS (k-means), and cleaned of specks (the neighbourhood's commonest).
COLOURS = 28
big = img.filter(ImageFilter.MedianFilter(9))
flat = big.quantize(colors=COLOURS, method=Image.Quantize.MEDIANCUT, kmeans=3, dither=Image.Dither.NONE)
flat = flat.convert('RGB').filter(ImageFilter.ModeFilter(7))
flat.save(os.path.join(ROOT, 'public/ground/sentinel.png'))
flat.save(os.path.join(ROOT, 'public/ground/sentinel.webp'), lossless=True, method=4)
json.dump({'scene': 'SWISSIMAGE (swisstopo)', 'credit': '© swisstopo (SWISSIMAGE)', 'extent': EXTENT, 'mPerPx': BASE_M}, open(os.path.join(ROOT, 'public/ground/sentinel.json'), 'w'))
print(flat.size, 'written')
