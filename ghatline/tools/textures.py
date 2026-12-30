"""Pack scanned textures (colour, normal, AO+roughness) and HDR skies for the web."""
import sys, os, glob
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
B, F, OUT = sys.argv[1], sys.argv[2], sys.argv[3]   # enviropacks assets, fitout textures, public/assets
def op(p, mode='RGB', s=1024): return Image.open(p).convert(mode).resize((s, s), Image.LANCZOS)
sets = dict(grass=('aerial_grass_rock_2k_jpg/aerial_grass_rock', 'diff', 'nor', 'rough', 'ao'), sand=('sandstone_cracks_2k_jpg/sandstone_cracks', 'diff', 'nor', 'rough', 'AO'), rock=('rock_05_2k_jpg/rock_05', 'diff', 'nor', 'rough', 'ao'),
            mossy=('mossy_rock_2k_jpg/mossy_rock', 'diff', 'nor', 'rough', 'ao'), dirt=('forrest_ground_03_2k_jpg/forrest_ground_03', 'diff', 'nor', 'rough', 'AO'), bark=('bark_brown_02_2k_jpg/bark_brown_02', 'diff', 'nor', 'rough', 'ao'))
for n, (p, d, nn, r, a) in sets.items():
    s = 512 if n == 'bark' else 1024
    f = lambda k: f'{B}/{p}_{k}_2k.jpg'
    op(f(d), s=s).save(f'{OUT}/tex/{n}_col.webp', quality=82); op(f(nn), s=s).save(f'{OUT}/tex/{n}_nor.webp', quality=84)
    Image.merge('RGB', (op(f(a), 'L', s // 2), op(f(r), 'L', s // 2), Image.new('L', (s // 2, s // 2)))).save(f'{OUT}/tex/{n}_orm.webp', quality=80)
sn = f'{B}/Snow003_2K-JPG/Snow003_2K_'
op(sn + 'Color.jpg').save(f'{OUT}/tex/snow_col.webp', quality=84); op(sn + 'Normal.jpg').save(f'{OUT}/tex/snow_nor.webp', quality=84)
Image.merge('RGB', (Image.new('L', (512, 512), 255), op(sn + 'Roughness.jpg', 'L', 512), Image.new('L', (512, 512)))).save(f'{OUT}/tex/snow_orm.webp', quality=80)
for src, n in (('wall.brick-red', 'brick'), ('wall.concrete', 'concrete'), ('wall.plaster-clay', 'clay'), ('wall.plaster-white', 'plaster'), ('timber.grey-oak', 'wood')):
    for k in ('col', 'nor', 'orm'): Image.open(f'{F}/{src}_{k}.webp').convert('RGB').save(f'{OUT}/tex/{n}_{k}.webp', quality=84)
bld = os.path.dirname(F)
for n in ('leafBroad', 'leafPalm', 'leafPine', 'grassGreen', 'grassDry'):
    im = Image.open(f'{bld}/{n}.png').convert('RGBA'); im.thumbnail((512, 1024)); a = np.array(im).astype(float)
    # Bleed colour outward so filtered edges do not pick up black
    from PIL import ImageFilter
    al = a[..., 3:] / 255; acc = a[..., :3] * al; w = al.copy()
    for r in (2, 6, 18, 60):
        blur = lambda x: np.array(Image.fromarray(np.clip(x, 0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype(float)
        c = blur(acc); q = blur((w[..., 0] * 255))[..., None] / 255; fill = c / np.maximum(q, 1e-3); m = (w < .5) & (q > .02); acc = np.where(m, fill, acc); w = np.where(m, 1, w)
    a[..., :3] = np.where(al > .5, a[..., :3], acc); Image.fromarray(np.clip(a, 0, 255).astype('u1'), 'RGBA').save(f'{OUT}/tex/{n}.webp', quality=86, exact=True)

def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); h, w = int(b[i:j].split()[1]), int(b[i:j].split()[3]); q = j + 1
    out = np.zeros((h, w, 4), 'u1'); d = np.frombuffer(b, 'u1')
    for y in range(h):
        assert d[q] == 2 and d[q + 1] == 2; q += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[q]); q += 1
                if n > 128: out[y, x:x + n - 128, c] = d[q]; x += n - 128; q += 1
                else: out[y, x:x + n, c] = d[q:q + n]; x += n; q += n
    e = np.ldexp(1.0, out[..., 3].astype(int) - 136)[..., None]
    return out[..., :3] * e
def write_hdr(p, a):
    m = a.max(-1); f, e = np.frexp(np.maximum(m, 1e-32)); s = f * 256 / np.maximum(m, 1e-32); o = np.zeros((*m.shape, 4), 'u1'); o[..., :3] = np.clip(a * s[..., None], 0, 255); o[..., 3] = np.where(m > 1e-30, e + 128, 0)
    open(p, 'wb').write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % m.shape + o.tobytes())
for n, src in (('coast', 'the_sky_is_on_fire'), ('desert', 'abandoned_tank_farm_02'), ('pass', 'winter_lake_01'), ('city', 'dikhololo_night_edit')):
    p = glob.glob(f'{B}/hdris/{src}_*k.hdr')[0]; a = read_hdr(p); h, w = a.shape[:2]; k = w // 512
    lum = a.mean(-1); yy, xx = np.unravel_index(np.argmax(lum[:h // 2]), (h // 2, w))
    print(n, a.shape, 'brightest u,v', round(xx / w, 3), round(yy / h, 3), 'peak', lum.max().round(1), 'mean sky', a[:h // 2].mean((0, 1)).round(3), 'horizon', a[int(h * .46):int(h * .5)].mean((0, 1)).round(3))
    write_hdr(f'{OUT}/sky/{n}.hdr', a.reshape(h // k, k, w // k, k, 3).mean((1, 3)))
    im = Image.open(f'{B}/backstops/{src}.jpg').convert('RGB'); W, H = im.size; im.crop((0, 0, W, int(H * .53))).resize((4096, 1085), Image.LANCZOS).save(f'{OUT}/sky/{n}.webp', quality=80)
