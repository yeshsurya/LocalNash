"""Helmet, traffic, roadside props and vegetation."""
import sys, math, random
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from bl import *
OUT = sys.argv[1]
def save(n, **k): finish(f'{OUT}/{n}_raw.glb', **k)

STD.update(cloth=((.05, .05, .055), .9, 0), interior=((.03, .03, .032), .9, 0), white=((.75, .75, .73), .45, 0), yellow=((.8, .52, .02), .4, 0), red=((.55, .03, .02), .45, 0), green=((.03, .22, .07), .45, 0), blue=((.03, .12, .4), .4, 0),
    wood=((.3, .19, .11), .8, 0), concrete=((.55, .54, .51), .85, 0), plaster=((.7, .66, .58), .9, 0), brick=((.45, .2, .14), .9, 0), tin=((.5, .5, .5), .5, .8), galv=((.55, .56, .57), .42, 1), bark=((.3, .24, .18), .95, 0), tile=((.42, .16, .09), .8, 0),
    signYellow=((.85, .55, .02), .4, 0), rearArt=((.8, .4, .1), .5, 0), billboard=((.8, .8, .8), .5, 0), window=((.05, .06, .07), .08, 0), lampGlow=((.9, .85, .7), .3, 0, (1, .85, .6)), flagA=((.05, .15, .5), .9, 0), flagB=((.8, .8, .78), .9, 0), flagC=((.6, .05, .04), .9, 0), flagD=((.05, .35, .12), .9, 0), flagE=((.8, .55, .05), .9, 0))

def helmet():
    reset(); part('helmet')
    def shell(r, a0, a1, e0, e1, m, n=28, k=20, off=0.):
        vs, fs = [], []
        for i in range(k + 1):
            e = math.radians(e0 + (e1 - e0) * i / k)
            for j in range(n + 1):
                a = math.radians(a0 + (a1 - a0) * j / n); front = max(0, math.cos(a))
                chin = max(0, -math.sin(e)) * front
                f = math.cos(e) * math.cos(a) * (.142 + off) + chin * .035; l = math.cos(e) * math.sin(a) * (.122 + off) * (1 - .1 * chin); u = math.sin(e) * (.14 + off)
                vs.append(V(f * r + .012, u * r, l * r))
        for i in range(k):
            for j in range(n): fs.append((i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j))
        return mesh(vs, fs, m, True)
    # Shell leaves an eye port; the visor sits slightly proud of it
    shell(1, 0, 360, 22, 90, 'paint', 48, 14); shell(1, 78, 282, -62, 22, 'paint', 30, 16); shell(1, -78, 78, -62, -20, 'paint', 26, 10)
    shell(.94, 0, 360, -62, 90, 'interior', 32, 16)
    shell(1.018, -80, 80, -21, 23, 'glass', 30, 10)
    for e in (-21, 23): tube([(math.cos(math.radians(e)) * math.cos(math.radians(a)) * .1445 * 1.01 + .012 + max(0, -math.sin(math.radians(e))) * math.cos(math.radians(a)) * .035, math.sin(math.radians(e)) * .1425, math.cos(math.radians(e)) * math.sin(math.radians(a)) * .1245) for a in range(-80, 81, 10)], .004, 'rubber', 8)
    for q in (-1, 1): lathe([(0, .012), (.018, .011), (.022, 0)], (.02, .005, q * .121), 'black', (0, 0, q), 20)
    for l in (-.032, .032): box((.098, .108, l), (.045, .008, .026), 'black', .003, (-44, 0, 0))
    box((.148, -.082, 0), (.02, .016, .05), 'black', .004); lathe([(.082, 0), (.076, -.012), (.068, 0)], (.018, -.121, 0), 'rubber', 'U', 36)
    save('helmet')

def vwheel(f, u, l, R, w, hub='alloy', dual=False):
    q = 1 if l > 0 else -1; h = w / 2
    lathe([(R * .6, -h), (R * .92, -h * 1.02), (R, -h * .7), (R, h * .7), (R * .92, h * 1.02), (R * .6, h)], (f, u, l), 'rubber', seg=32)
    lathe([(0, h * .72), (R * .16, h * .74), (R * .2, h * .5), (R * .5, h * .35), (R * .6, h * .92), (R * .64, h * .92)], (f, u, l), hub, (0, 0, q), 32)
    for i in range(8):
        a = 2 * math.pi * i / 8; lathe([(0, 0), (R * .055, 0)], (f + math.cos(a) * R * .38, u + math.sin(a) * R * .38, l + q * h * .52), 'black', (0, 0, q), 10)
    if dual: vwheel(f, u, l - q * w * 1.12, R, w, hub)

def car(name, L, W, H, belt, clear, WR, hood, boot, wind, col='paint', suv=False):
    reset(); part('body'); hl = L / 2; hw = W / 2; r0, r1 = -hl + wind[0], hl - hood - wind[1]; m = (belt + clear) / 2; hh = (belt - clear) / 2; wb = L * .305
    # Crisp shoulder line: high section exponent, smooth only along the length
    loft([(-hl, m + .06, hh * .6, hh * .8, hw * .86, 5), (-hl + .06, m + .04, hh * .84, hh * .9, hw * .95, 6), (-hl + .35, m, hh * .99, hh, hw * .99, 8), (-.3, m, hh, hh, hw, 9), (hl - hood, m, hh, hh, hw, 9), (hl - hood * .5, m - .02, hh * .9, hh * .98, hw * .985, 7), (hl - .22, m - .05, hh * .74, hh * .9, hw * .95, 6), (hl - .05, m - .07, hh * .56, hh * .8, hw * .86, 5), (hl, m - .08, hh * .4, hh * .68, hw * .78, 5)], col, 44, 0, res=5)
    cabin([(-hl + wind[2], belt - .03), (-hl + wind[0], H - .06), (hl - hood - wind[1], H - .05), (hl - hood + .08, belt - .03)], hw * .9, hw * .76, col, roof=col)
    for q in (-1, 1):
        for f in (hl - hood - .02, -.02, -hl + boot + .1): panel([(f, clear + .12), (f + .008, clear + .12), (f + .008, belt - .03), (f, belt - .03)], q * hw * .97, q * (hw + .003), 'black', 0)
        for f in (.12, -.62 if L > 3.6 else -.5): box((f - .1, belt - .1, q * (hw + .004)), (.16, .022, .02), col, .006)
        box((hl - hood - .02, belt + .06, q * (hw + .06)), (.09, .11, .16), col, .03, seg=3); box((hl - hood - .065, belt + .06, q * (hw + .06)), (.004, .08, .12), 'mirror', 0)
        box((hl - .14, m + .06, q * hw * .72), (.2, .13, .34), 'lens', .03, (0, q * -20, 0), 3); box((hl - .07, m + .06, q * hw * .68), (.08, .07, .13), 'headlamp', .02, (0, q * -20, 0))
        box((-hl + .05, m + .14, q * hw * .8), (.1, .24, .2), 'taillamp', .02, (0, q * 16, 0)); box((-hl + .3, clear + .06, q * hw * .4), (.3, .05, .05), 'steel', .01)
        for f in (wb, -wb):
            lathe([(WR * 1.17, -.02), (WR * 1.2, .012), (WR * 1.12, .016), (0, .01)], (f, WR, q * (hw - .004)), 'black', (0, 0, q), 32, arc=(-12, 192)); vwheel(f, WR, q * (hw - .068), WR, .19)
    box((hl - .02, clear + .13, 0), (.12, .14, W * .7), 'black', .03); box((hl - .03, m + .03, 0), (.08, .1, W * .36), 'black', .015); box((-hl + .02, clear + .13, 0), (.12, .16, W * .8), 'plastic', .03)
    box((-hl - .035, clear + .28, 0), (.01, .11, .48), 'plate' , .003); box((hl + .035, clear + .16, 0), (.01, .1, .46), 'plate', .003)
    for i in range(3): box((hl - .015, m + i * .03, 0), (.08, .006, W * .34), 'chrome', 0)
    if suv:
        lathe([(.2, -.09), (.33, -.09), (.35, 0), (.33, .09), (0, .09)], (-hl - .08, m + .15, 0), 'black', (-1, 0, 0), 32)
        for q in (-1, 1): tube([(r0, H + .05, q * hw * .68), (r1 - .1, H + .05, q * hw * .68)], .016, 'black', 8, smooth_path=False)
    save(name)

def auto():
    reset(); part('body')
    loft([(.5, .62, .4, .3, .6, 6), (.66, .66, .42, .32, .56, 5), (.88, .7, .38, .3, .38, 3.6), (1.06, .72, .32, .24, .22, 3), (1.15, .72, .2, .16, .1, 2.6)], 'green', 32, 0, res=5)
    box((.1, .33, 0), (1.3, .07, 1.2), 'black', .01); box((-.76, .66, 0), (1.02, .62, 1.26), 'green', .09, seg=4)
    for q in (-1, 1): panel([(-.3, .36), (.55, .36), (.55, .62), (.3, .5), (-.05, .48), (-.3, .8)], q * .58, q * .62, 'green', .012); box((-.76, .74, q * .632), (.9, .05, .01), 'yellow', .003)
    for q in (-1, 1): tube([(-1.22, 1.0, q * .56), (-1.12, 1.72, q * .54)], .02, 'black', 8, smooth_path=False)
    loft([(-1.22, 1.52, .1, .5, .52, 5), (-1.0, 1.62, .13, .6, .6, 5), (-.72, 1.66, .13, .2, .62, 5)], 'cloth', 24, 1); loft([(-1.1, 1.74, .03, .06, .56, 4), (-.4, 1.8, .035, .06, .62, 4), (.35, 1.78, .035, .06, .57, 4), (.72, 1.72, .02, .05, .46, 4)], 'yellow', 24, 1)
    box((.66, 1.32, 0), (.02, .72, .86), 'glass', .02, (16, 0, 0))
    for q in (-1, 1):
        tube([(.55, 1.72, q * .46), (.78, .95, q * .42)], .022, 'black', 8, smooth_path=False); tube([(-.45, 1.76, q * .6), (-.45, .9, q * .63)], .022, 'black', 8, smooth_path=False)
        vwheel(-.78, .22, q * .52, .22, .1); box((1.0, .62, q * .2), (.06, .05, .09), 'amber', .015); box((-1.27, .72, q * .42), (.04, .14, .09), 'taillamp', .015)
        box((.72, 1.32, q * .56), (.02, .13, .09), 'black', .012); tube([(.7, 1.22, q * .43), (.72, 1.3, q * .54)], .008, 'black', 6, smooth_path=False)
    vwheel(.95, .22, .01, .22, .1); lathe([(.24, -.08), (.27, 0), (.24, .08)], (.95, .22, 0), 'green', 'L', 24, arc=(10, 170))
    lathe([(0, .05), (.07, .045), (.085, .02), (.08, -.04)], (1.14, .82, 0), 'headlamp', 'F', 28); lathe([(.085, .02), (.095, .03), (.09, -.02)], (1.14, .82, 0), 'chrome', 'F', 28)
    box((-.75, .82, 0), (.5, .16, 1.1), 'leather', .05); box((-.98, 1.12, 0), (.14, .5, 1.1), 'leather', .05); box((.1, .85, 0), (.3, .12, .5), 'leather', .04); tube([(.5, 1.05, .28), (.56, 1.08, 0), (.5, 1.05, -.28)], .014, 'black', 8)
    box((-1.27, .5, 0), (.01, .1, .4), 'plate', .003); box((-1.24, 1.0, 0), (.02, .16, .9), 'yellow', .01)
    save('auto')

def bus():
    reset(); part('body'); L, W, H = 10.4, 2.45, 3.05; hl, hw = L / 2, W / 2
    loft([(-hl, 1.75, 1.2, 1.25, hw * .95, 9), (-hl + .15, 1.75, 1.28, 1.3, hw, 11), (0, 1.75, 1.3, 1.3, hw, 12), (hl - .2, 1.75, 1.28, 1.3, hw, 11), (hl, 1.72, 1.18, 1.22, hw * .95, 8)], 'paint', 32, 0)
    for q in (-1, 1):
        box((-.2, 1.42, q * hw), (L - .9, .16, .03), 'yellow', .004); box((-.2, .95, q * hw), (L - .5, .3, .03), 'red', .004)
        for i in range(9): box((-hl + .85 + i * .98, 2.08, q * (hw + .004)), (.86, .74, .025), 'glass', .03); 
        for i in range(9): box((-hl + .85 + i * .98, 2.08, q * (hw + .02)), (.84, .02, .012), 'galv', 0); box((-hl + .85 + i * .98, 1.9, q * (hw + .02)), (.84, .016, .012), 'galv', 0)
        for f in (hl - 2.0, -hl + 2.6): lathe([(.58, -.02), (.6, .015), (.54, .02), (0, .012)], (f, .5, q * (hw - .002)), 'black', (0, 0, q), 28, arc=(-14, 194)); vwheel(f, .5, q * (hw - .11), .5, .28, 'white', f < 0)
        box((hl + .02, .95, q * .85), (.05, .2, .34), 'lens', .03); box((hl + .035, .95, q * .85), (.05, .12, .14), 'headlamp', .02); box((-hl - .01, .95, q * .95), (.05, .34, .18), 'taillamp', .02); box((-hl - .01, 1.3, q * .95), (.05, .14, .18), 'amber', .02)
        box((hl + .22, 2.2, q * 1.32), (.1, .4, .18), 'black', .03); tube([(hl - .02, 2.62, q * 1.12), (hl + .22, 2.55, q * 1.3), (hl + .22, 2.35, q * 1.32)], .016, 'black', 8)
    box((hl - .02, 2.12, 0), (.06, 1.08, W * .88), 'glass', .06, (3, 0, 0)); box((hl - .02, 2.82, 0), (.08, .2, W * .7), 'billboard', .02); box((hl + .04, .6, 0), (.14, .3, W * .95), 'white', .04); box((hl + .02, 1.25, 0), (.03, .22, 1.2), 'black', .02)
    box((-hl + .01, 2.2, 0), (.06, .7, W * .7), 'glass', .05); box((-hl, .55, 0), (.14, .22, W * .95), 'black', .03); box((-hl - .06, .85, 0), (.01, .13, .5), 'plate', .003)
    for q in (-.35, .05): tube([(-hl - .07, .8, q + .7), (-hl - .07, 3.1, q + .7)], .016, 'galv', 8, smooth_path=False)
    for i in range(8): tube([(-hl - .07, .95 + i * .28, .35), (-hl - .07, .95 + i * .28, .75)], .012, 'galv', 6, smooth_path=False)
    for q in (-1, 1): tube([(-hl + .3, 3.25, q * 1.0), (hl - 2, 3.25, q * 1.0)], .018, 'galv', 8, smooth_path=False)
    for i in range(12): tube([(-hl + .3 + i * .74, 3.06, 1.0), (-hl + .3 + i * .74, 3.25, 1.0)], .014, 'galv', 6, mirror=True, smooth_path=False)
    random.seed(4)
    for i in range(9): box((-hl + 1 + i * .78, 3.2, random.uniform(-.5, .5)), (.6 + random.random() * .2, .26 + random.random() * .2, .7), random.choice(['cloth', 'blue', 'wood', 'red']), .06)
    save('bus')

def truck():
    reset(); part('body')
    box((2.75, 1.75, 0), (1.5, 1.9, 2.3), 'paint', .09, seg=3); box((3.5, 2.05, 0), (.05, .85, 2.0), 'glass', .05, (-4, 0, 0)); box((3.35, 2.92, 0), (.5, .42, 2.2), 'yellow', .06, (-14, 0, 0))
    box((3.62, 2.9, 0), (.03, .26, 1.6), 'rearArt', .01, (-14, 0, 0)); box((3.54, 1.15, 0), (.08, .5, 1.2), 'black', .03); box((3.62, .62, 0), (.18, .3, 2.35), 'white', .04)
    for i in range(5): box((3.59, .98 + i * .085, 0), (.03, .02, 1.1), 'chrome', 0)
    for q in (-1, 1):
        box((2.8, 2.1, q * 1.155), (.85, .7, .02), 'glass', .04); box((3.55, 1.1, q * .85), (.06, .26, .3), 'lens', .03); lathe([(0, .02), (.08, .015)], (3.58, 1.1, q * .85), 'headlamp', 'F', 20); box((3.56, .84, q * .85), (.06, .12, .2), 'amber', .02)
        box((3.55, 2.2, q * 1.32), (.08, .42, .2), 'black', .03); tube([(3.45, 2.6, q * 1.12), (3.55, 2.55, q * 1.3)], .016, 'black', 8, smooth_path=False)
        vwheel(2.7, .5, q * .98, .5, .28, 'yellow')
        for f in (-1.35, -2.5): vwheel(f, .5, q * .95, .5, .26, 'yellow', True)
        box((-1.9, 1.08, q * 1.16), (2.6, .05, .14), 'black', .01); box((.9, .72, q * .9), (1.0, .5, .4), 'galv', .06, seg=3)
        for i in range(6): box((1.7 - i * 1.08, 1.95, q * 1.2), (.09, 1.55, .06), 'red', .01)
        for i, c in enumerate(['wood', 'yellow', 'wood', 'blue', 'wood']): box((-1.0, 1.35 + i * .3, q * 1.17), (5.6, .27, .04), c, .008)
        box((-3.84, .95, q * .95), (.05, .18, .3), 'taillamp', .02); box((-3.84, .95, q * .62), (.05, .18, .2), 'amber', .02); box((-3.6, .35, q * .95), (.02, .5, .5), 'rubber', .004)
        for l in (.42,): tube([(1.9, .85, q * l), (-3.8, .85, q * l)], .07, 'black', 6, smooth_path=False)
    box((-1.0, 1.14, 0), (5.7, .1, 2.36), 'wood', .01); box((1.8, 1.95, 0), (.06, 1.55, 2.36), 'wood', .01); box((-3.82, 1.95, 0), (.06, 1.5, 2.36), 'rearArt', .01); box((-3.84, .68, 0), (.14, .16, 2.3), 'white', .02); box((-3.92, .8, 0), (.01, .13, .5), 'plate', .003)
    loft([(1.7, 2.6, .1, .3, 1.05, 3.4), (1.2, 2.72, .5, .4, 1.12, 3.4), (-.5, 2.74, .62, .4, 1.13, 3.2), (-2.4, 2.72, .52, .4, 1.13, 3.2), (-3.6, 2.6, .24, .3, 1.08, 3.4), (-3.74, 2.55, .06, .2, 1.0, 3)], 'cloth', 26, 1)
    for f in (.8, -.4, -1.6, -2.8): tube([(f, 2.7, 1.18), (f, 3.28, .75), (f, 3.4, 0), (f, 3.28, -.75), (f, 2.7, -1.18)], .012, 'yellow', 6)
    save('truck')

def tractor():
    reset(); part('body')
    loft([(.1, 1.08, .24, .22, .3, 4), (.3, 1.12, .26, .28, .31, 5), (1.2, 1.05, .24, .28, .29, 5), (1.5, 1.0, .2, .24, .26, 4.5)], 'red', 24, 1); box((.6, .72, 0), (1.9, .36, .42), 'engine', .05); box((1.52, 1.02, 0), (.05, .36, .4), 'black', .02)
    for q in (-1, 1):
        R = .78; vwheel(-.55, R, q * .72, R, .42, 'yellow'); vwheel(1.25, .4, q * .62, .4, .2, 'yellow')
        for i in range(18):
            a = 2 * math.pi * i / 18
            for z in (-1, 1): box((-.55 + math.cos(a + z * .08) * R, R + math.sin(a + z * .08) * R, q * .72 + z * .1), (.05, .06, .2), 'rubber', 0, (math.degrees(a) - 90, z * 28, 0))
        lathe([(R + .05, -.2), (R + .08, -.17), (R + .08, .2)], (-.55, R, q * .7), 'red', 'L', 20, arc=(35, 150)); box((1.55, 1.12, q * .2), (.05, .13, .13), 'headlamp', .02); box((-1.0, 1.55, q * .75), (.05, .1, .1), 'taillamp', .01)
        tube([(-.95, 1.5, q * .55), (-.95, 2.4, q * .55)], .025, 'black', 8, smooth_path=False); tube([(.15, 1.4, q * .5), (.1, 2.4, q * .55)], .025, 'black', 8, smooth_path=False)
    loft([(-1.15, 2.42, .03, .04, .72, 4), (-.4, 2.48, .04, .05, .78, 4), (.3, 2.42, .03, .04, .72, 4)], 'red', 20, 1); box((-.65, 1.15, 0), (.45, .12, .45), 'leather', .05); box((-.85, 1.4, 0), (.1, .4, .45), 'leather', .04)
    tube([(.95, 1.2, -.2), (.95, 1.95, -.2), (.9, 2.05, -.2)], .03, 'black', 10); tube([(.1, 1.3, 0), (-.1, 1.55, 0)], .02, 'black', 8, smooth_path=False); lathe([(.17, -.012), (.185, 0), (.17, .012), (.16, 0), (.17, -.012)], (-.12, 1.57, 0), 'black', (-.6, .8, 0), 28)
    # Loaded trolley
    box((-3.3, .95, 0), (3.2, .1, 1.9), 'wood', .01); box((-1.7, 1.25, 0), (.05, .55, 1.9), 'blue', .01); box((-4.9, 1.25, 0), (.05, .55, 1.9), 'blue', .01); tube([(-1.0, .6, 0), (-1.8, .8, 0)], .05, 'black', 8, smooth_path=False)
    for q in (-1, 1): box((-3.3, 1.25, q * .94), (3.2, .55, .05), 'blue', .01); vwheel(-3.8, .4, q * .8, .4, .2, 'yellow'); vwheel(-2.9, .4, q * .8, .4, .2, 'yellow')
    random.seed(2)
    for i in range(16): box((-2.0 - (i % 4) * .8, 1.2 + (i // 4) * .3, (i % 2 - .5) * .85 + random.uniform(-.05, .05)), (.78, .3, .8), 'hay', .06, (random.uniform(-4, 4), random.uniform(-5, 5), 0))
    save('tractor')

def props():
    # Yellow-topped kilometre stone
    reset(); part('kmstone'); STD['hay'] = ((.6, .47, .2), .95, 0)
    w = .24
    panel([(-.08, 0), (.08, 0), (.08, .62), (-.08, .62)], -w, w, 'white', .02); lathe([(0, -.08), (w, -.08), (w, .08), (0, .08)], (0, .62, 0), 'yellow', 'F', 28, arc=(-0.1, 359))
    save('kmstone')
    reset(); part('guardrail')      # 4 m of W-beam along F
    prof = [(-.155, .0), (-.12, .04), (-.09, .04), (-.05, -.03), (0, -.035), (.05, -.03), (.09, .04), (.12, .04), (.155, 0)]
    vs, fs = [], []
    for f in (-2.03, 2.03):
        for u, l in prof: vs.append(V(f, .62 + u, l))
    n = len(prof); fs = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
    mesh(vs, fs, 'galv', True, [('SOLIDIFY', dict(thickness=.006))])
    for f in (-1, 1): box((f, .36, -.12), (.1, .78, .06), 'galv', .006); box((f, .62, -.06), (.08, .16, .09), 'galv', .006)
    box((0, .62, .045), (.02, .09, .06), 'amber', .004); save('guardrail')
    reset(); part('chevron'); tube([(0, 0, 0), (0, 1.75, 0)], .03, 'galv', 10, smooth_path=False); box((0, 1.4, 0), (.012, .62, .5), 'signYellow', .004)
    for q in (-1, 1):
        for s in (-1, 1): box((q * .0085, 1.4 + s * .13, 0), (.003, .34, .1), 'black', 0, (0, 0, s * 40 * 1))
    save('chevron')
    reset(); part('pole'); tube([(0, -.5, 0), (0, 4, 0), (0, 8.4, 0)], [.17, .14, .1], 'concrete', 10, smooth_path=False)
    for u, w in ((8.1, 1.0), (7.5, .8)):
        box((0, u, 0), (.09, .1, w * 2), 'galv', .01)
        for l in (-w * .9, w * .9, 0): lathe([(0, 0), (.05, 0), (.03, .04), (.055, .07), (.03, .1), (.045, .13), (0, .15)], (0, u + .05, l), 'white', 'U', 12)
    save('pole')
    reset(); part('streetlamp'); tube([(0, -.2, 0), (0, 6, 0), (0, 8.4, -.3), (0, 8.9, -1.4), (0, 9.0, -2.4)], [.11, .08, .06, .05, .045], 'galv', 10); box((0, 8.98, -2.7), (.3, .1, .8), 'galv', .04); box((0, 8.92, -2.7), (.22, .03, .6), 'lampGlow', .01); save('streetlamp')
    reset(); part('billboard')
    for l in (-2.4, 2.4): tube([(0, -1, l), (0, 5.2, l)], .12, 'galv', 10, smooth_path=False)
    box((0, 6.6, 0), (.12, 3.4, 7.2), 'black', .02); box((-.07, 6.6, 0), (.02, 3.1, 6.9), 'billboard', 0); save('billboard')
    # Prayer flags strung between two poles
    reset(); part('prayerflags')
    for l in (-6, 6): tube([(0, -1, l), (0, 5.6, l)], .05, 'wood', 8, smooth_path=False)
    for k, h in enumerate((5.4, 4.7)):
        P = [(0, h - 1.1 * (1 - (i / 12 - 1) ** 2), -6 + i * .5) for i in range(25)]; tube(P, .008, 'black', 4, smooth_path=False)
        for i in range(24):
            a, b = P[i], P[i + 1]; w = .06 * math.sin(i * 1.7 + k)
            mesh([V(a[0], a[1], a[2] + .04), V(b[0], b[1], b[2] - .04), V(b[0] + w, b[1] - .4, b[2] - .04), V(a[0] + w * .7, a[1] - .4, a[2] + .04)], [(0, 1, 2, 3)], 'flag' + 'ABCDE'[i % 5], True, [('SOLIDIFY', dict(thickness=.004))])
    save('prayerflags')

def buildings():
    # Village house: plaster walls, tiled roof, verandah
    for name, w, d, h, roof, wall in (('house1', 8, 6, 3.0, 'tile', 'plaster'), ('house2', 7, 7, 6.2, None, 'plaster'), ('shop', 9, 5, 3.4, 'tin', 'brick')):
        reset(); part('b'); box((0, h / 2 - .5, 0), (w, h + 1, d), wall, .02); box((0, .1, d / 2 + .9), (w + .3, .5, 1.9), 'concrete', .02)
        if roof == 'tile':
            for q in (-1, 1): panel([(-w / 2 - .5, 0), (w / 2 + .5, 0), (w / 2 + .5, .1), (-w / 2 - .5, .1)], 0, .001, 'tile', 0)
            vs = [V(f, u, l) for f in (-w / 2 - .6, w / 2 + .6) for u, l in ((h - .25, d / 2 + 2.0), (h + 1.7, 0), (h - .15, -d / 2 - .6), (h - .4, -d / 2 - .6), (h + 1.5, 0), (h - .5, d / 2 + 2.0))]
            mesh(vs, [(0, 1, 7, 6), (1, 2, 8, 7), (2, 3, 9, 8), (3, 4, 10, 9), (4, 5, 11, 10), (5, 0, 6, 11), (0, 5, 4, 1), (1, 4, 3, 2), (6, 7, 10, 11), (7, 8, 9, 10)], 'tile', False)
            mesh([V(f, u, l) for f in (-w / 2, w / 2) for u, l in ((h - .1, d / 2), (h + 1.45, 0), (h - .1, -d / 2))], [(0, 1, 2), (3, 5, 4)], wall, False)
            for i in range(5): tube([(-w / 2 + .1 + i * (w - .2) / 4, .3, d / 2 + 1.7), (-w / 2 + .1 + i * (w - .2) / 4, h - .3, d / 2 + 1.7)], .07, 'wood', 8, smooth_path=False)
        elif roof == 'tin':
            for i in range(28): box((-w / 2 + .17 + i * w / 28, h + .28, .3), (.17, .03, d + 3), 'tin', .012, (0, 0, 7))
            box((0, h - .28, d / 2 + 1.75), (w * .8, .8, .06), 'billboard', .01)
            for q in (-1, 1): tube([(q * w * .45, 0, d / 2 + 1.8), (q * w * .45, h, d / 2 + 1.8)], .05, 'galv', 8, smooth_path=False)
            box((0, 1.0, d / 2 + .05), (w * .7, 1.8, .1), 'interior', .01); box((0, .65, d / 2 + .9), (w * .6, .85, .5), 'wood', .02)
            for i in range(6): box((-2.4 + i * .95, 1.25, d / 2 + .9), (.4, .35, .35), ['red', 'yellow', 'green', 'blue', 'white', 'yellow'][i], .04)
            for i in range(3): box((-3 + i * 2.4, .55, d / 2 + 3.2), (1.7, .06, .4), 'wood', .01); box((-3 + i * 2.4, .27, d / 2 + 3.2), (1.5, .5, .08), 'wood', .01)
        else:
            box((0, h + .35, d / 2), (w, .8, .14), wall, .02); box((0, h + .35, -d / 2), (w, .8, .14), wall, .02)
            for q in (-1, 1): box((q * w / 2, h + .35, 0), (.14, .8, d), wall, .02)
            box((0, 3.05, d / 2 + .7), (w, .14, 1.5), 'concrete', .02); lathe([(0, 0), (.7, 0), (.72, 1.2), (.4, 1.4), (0, 1.42)], (w * .25, h + .9, -d * .2), 'black', 'U', 24)
            for i in range(15): tube([(-w / 2 + .1 + i * (w - .2) / 14, 3.1, d / 2 + 1.4), (-w / 2 + .1 + i * (w - .2) / 14, 3.95, d / 2 + 1.4)], .014, 'galv', 6, smooth_path=False)
            tube([(-w / 2, 3.97, d / 2 + 1.4), (w / 2, 3.97, d / 2 + 1.4)], .025, 'galv', 8, smooth_path=False)
        if roof != 'tin':
            for u0 in ([1.0] if h < 4 else [1.0, 4.2]):
                box((-.4, u0 + .1, d / 2 + .02), (1.0, 2.1, .08), 'wood', .01)
                for f in (-w * .33, w * .28):
                    box((f, u0 + .35, d / 2 + .01), (1.3, 1.15, .1), 'wood', .012); box((f, u0 + .35, d / 2 + .05), (1.12, .97, .05), 'window', .006)
                    for i in range(6): tube([(f - .5 + i * .2, u0 - .12, d / 2 + .1), (f - .5 + i * .2, u0 + .83, d / 2 + .1)], .01, 'black', 5, smooth_path=False)
            for q in (-1, 1): box((0, h * .5, q * (w * 0 + 0) - d / 2 - .02), (1.3, 1.1, .06), 'window', .01)
        save(name)

def tree(name, seed, kind):
    reset(); part('tree'); rnd = random.Random(seed)
    if kind == 'palm':
        H = 7.5 + rnd.random() * 2.5; bend = rnd.uniform(.6, 1.6); P = [(bend * (i / 8) ** 2, H * i / 8, .15 * math.sin(i)) for i in range(9)]
        tube(P, [.24, .19, .165, .15, .14, .135, .13, .13, .15], 'bark', 10, res=3)
        t = P[-1]
        for i in range(8): sphere((t[0] + math.cos(i * .8) * .22, t[1] - .18, math.sin(i * .8) * .22 + t[2]), .12, 'green', seg=8)
        for i in range(26):
            a = i * 2.4 + rnd.random() * .3; el = math.radians(70 - 100 * (i / 26)); L = 2.5 + rnd.random() * .7
            d = (math.cos(a), math.sin(a)); side = (-d[1], d[0]); p = Vector((t[0], t[1], t[2])); prev = None
            n = 5; vs, uvs, fs = [], [], []
            for k in range(n + 1):
                e = el - k * .3; r = .62 * (1 if k < n else .8)
                droop = .16
                for s in (-1, 0, 1): vs.append(V(p.x + side[0] * r * s, p.y - (droop if s else 0), p.z + side[1] * r * s)); uvs.append((.5 + s * .5, k / n))
                p = p + Vector((math.cos(e) * d[0], math.sin(e), math.cos(e) * d[1])) * (L / n)
            for k in range(n):
                for s in range(2): fs.append((k * 3 + s, k * 3 + s + 1, k * 3 + s + 4, k * 3 + s + 3))
            me = bpy.data.meshes.new('fr'); me.from_pydata([tuple(v) for v in vs], [], fs); l = me.uv_layers.new(name='UVMap')
            for lp in me.loops: l.data[lp.index].uv = uvs[lp.vertex_index]
            add(me, 'cardPalm')
        e = dict(crown=t)
    elif kind == 'pine':
        H = 9 + rnd.random() * 4; tube([(0, -.4, 0), (.05, H * .5, .03), (0, H, 0)], [.24, .14, .02], 'bark', 9)
        n = 62
        for i in range(n):
            t = (i / n) ** .85; u = 1.1 + (H - 1.0) * t; r = (1 - t) * 2.3 + .25; a = i * 2.4
            for tilt in (.5, -.5):
                d = (math.cos(a), math.sin(a)); s = r * .42
                card((d[0] * r * .5, u - r * .12, d[1] * r * .5), (-d[1] * s, tilt * s * .5, d[0] * s), (d[0] * r * .5, -r * .2, d[1] * r * .5), 'cardPine')
        e = dict(crown=(0, H * .5, 0))
    else:
        big = kind == 'broad'; H = (4.2 if big else 0) + rnd.random(); ends = []
        if big:
            tube([(0, -.4, 0), (.08, H * .5, .05), (.02, H, -.05)], [.34, .24, .19], 'bark', 11)
            for i in range(9):
                a = i * 2.4 + rnd.random(); L = 1.9 + rnd.random() * 1.2; up = .5 + rnd.random() * .9; h0 = H * (.68 + .3 * rnd.random())
                p1 = (math.cos(a) * L * .5, h0 + up * .6, math.sin(a) * L * .5); p2 = (math.cos(a) * L, h0 + up * 1.7, math.sin(a) * L)
                tube([(0, h0, 0), p1, p2], [.11, .07, .025], 'bark', 7, res=4); ends += [p1, p2, tuple((p1[k] + p2[k]) / 2 for k in range(3))]
            ends += [(0, H + 1.6, 0), (.4, H + 2.2, .3), (-.4, H + 2, -.4)]; count, size, spread = 150, .85, .95
        else: ends = [(math.cos(i * 2.4) * .45, .45 + .3 * rnd.random(), math.sin(i * 2.4) * .45) for i in range(6)]; count, size, spread = 34, .5, .3
        for i in range(count):
            c = ends[i % len(ends)]; q = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1) * .7, rnd.gauss(0, 1))) * spread * .6
            n = Vector((rnd.gauss(0, 1), rnd.gauss(0, .7), rnd.gauss(0, 1))).normalized(); r = n.orthogonal().normalized(); r = Matrix.Rotation(rnd.random() * 6.28, 3, n) @ r; up = n.cross(r); s = size * (.75 + rnd.random() * .5)
            card(tuple(Vector(c) + q), tuple(r * s), tuple(up * s), 'cardLeaf')
        e = dict(crown=(0, H + 1.4, 0) if big else (0, .2, 0))
    save(name, empties=e, ao=False)

def leaf_images():
    """Leaf sprays rendered from modelled leaves under soft light: colour + alpha."""
    from mathutils import Euler
    def leafmesh(L, W, curl, m, M4):
        vs, fs = [], []; n = 5
        for i in range(n + 1):
            t = i / n; w = W * math.sin(math.pi * min(1, t * .92 + .06)) ** .8
            for s in (-1, 0, 1): vs.append(M4 @ Vector((s * w, t * L, -curl * t * t * L + (abs(s) * w * .35))))
        for i in range(n):
            for s in range(2): fs.append((i * 3 + s, i * 3 + s + 1, i * 3 + s + 4, i * 3 + s + 3))
        me = bpy.data.meshes.new('l'); me.from_pydata([tuple(v) for v in vs], [], fs); me.materials.append(m)
        for p in me.polygons: p.use_smooth = True
        o = bpy.data.objects.new('l', me); bpy.context.scene.collection.objects.link(o)
    def green(i, a, b):
        m = bpy.data.materials.new(f'g{i}'); m.use_nodes = True; t = random.random(); b0 = m.node_tree.nodes['Principled BSDF']
        b0.inputs['Base Color'].default_value = (*[a[k] + (b[k] - a[k]) * t for k in range(3)], 1); b0.inputs['Roughness'].default_value = .5; b0.inputs['Transmission Weight'].default_value = 0; return m
    def shoot(name, w, h, sc_w):
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.render.resolution_x = w; sc.render.resolution_y = h
        wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = .95
        s = bpy.data.lights.new('s', 'SUN'); s.energy = 1.2; so = bpy.data.objects.new('s', s); so.rotation_euler = (.5, .3, 0); sc.collection.objects.link(so)
        c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = sc_w; co = bpy.data.objects.new('c', c); co.location = (0, 0, 5); sc.collection.objects.link(co); sc.camera = co
        sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
    def stem(pts, r, m):
        c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
        for p, q in zip(s.points, pts): p.co = (*q, 1)
        o = bpy.data.objects.new('st', c); c.materials.append(m); bpy.context.scene.collection.objects.link(o)
    random.seed(9); reset(); G = [green(i, (.05, .11, .02), (.16, .24, .05)) for i in range(9)]; br = green(99, (.12, .08, .05), (.14, .1, .06))
    for b in range(11):   # broadleaf spray
        a = random.uniform(-1.3, 1.3); L = random.uniform(.55, .95); x0 = (0, -.92 + b * .07, 0); d = Vector((math.sin(a), math.cos(a), 0)); stem([x0, tuple(Vector(x0) + d * L)], .007, br)
        for i in range(13):
            t = .15 + i / 13 * .9; p = Vector(x0) + d * L * t; an = a + (1 if i % 2 else -1) * random.uniform(.5, 1.1)
            leafmesh(random.uniform(.2, .3), random.uniform(.05, .075), random.uniform(0, .5), random.choice(G), Matrix.Translation(p + Vector((0, 0, random.uniform(-.1, .1)))) @ Euler((random.uniform(-.6, .6), random.uniform(-.7, .7), -an)).to_matrix().to_4x4())
    shoot('leafBroad', 1024, 1024, 2.0)
    reset(); G = [green(i, (.07, .13, .02), (.2, .26, .06)) for i in range(7)]; st = green(98, (.3, .3, .1), (.34, .32, .12)); stem([(0, -1, 0), (0, .95, 0)], .012, st)
    for i in range(74):   # palm frond, base at the bottom
        t = i / 74; y = -.86 + t * 1.8
        for s in (-1, 1): leafmesh(.5 * math.sin(math.pi * (.12 + t * .84)) ** .6, .013, .25, random.choice(G), Matrix.Translation((0, y, random.uniform(-.02, .02))) @ Euler((random.uniform(-.2, .2), random.uniform(-.5, .5), -s * (1.15 - t * .6) + random.uniform(-.06, .06))).to_matrix().to_4x4())
    shoot('leafPalm', 512, 1024, 2.0)
    reset(); G = [green(i, (.02, .06, .025), (.07, .13, .05)) for i in range(7)]; br = green(97, (.1, .07, .04), (.13, .09, .05)); stem([(0, -1, 0), (0, .9, 0)], .014, br)
    for b in range(26):
        t = b / 26; s = 1 if b % 2 else -1; L = .82 * (1 - t) ** .7 + .12; a = s * (1.0 - t * .3); p0 = Vector((0, -.85 + t * 1.65, 0)); d = Vector((math.sin(a), math.cos(a), 0)); stem([tuple(p0), tuple(p0 + d * L)], .006, br)
        for i in range(int(46 * L) + 6):
            q = i / (46 * L + 6); an = a + (1 if i % 2 else -1) * random.uniform(.4, .9); leafmesh(.11, .0055, .1, random.choice(G), Matrix.Translation(p0 + d * L * q + Vector((0, 0, random.uniform(-.03, .03)))) @ Euler((random.uniform(-.7, .7), 0, -an)).to_matrix().to_4x4())
    shoot('leafPine', 1024, 1024, 2.0)
    for nm, a, b in (('grassGreen', (.09, .15, .03), (.24, .3, .08)), ('grassDry', (.32, .24, .1), (.55, .43, .2))):
        reset(); G = [green(i, a, b) for i in range(8)]
        for i in range(210): leafmesh(random.uniform(.5, 1.7), random.uniform(.008, .016), random.uniform(0, .3), random.choice(G), Matrix.Translation((random.gauss(0, .32), -1, random.uniform(-.2, .2))) @ Euler((random.uniform(-.2, .2), 0, random.gauss(0, .32))).to_matrix().to_4x4())
        shoot(nm, 512, 512, 2.0)

STD['hay'] = ((.6, .47, .2), .95, 0)
STD.update(cardLeaf=((.2, .3, .1), .6, 0), cardPalm=((.2, .3, .1), .6, 0), cardPine=((.1, .2, .1), .7, 0))
jobs = dict(helmet=helmet, hatch=lambda: car('hatch', 3.7, 1.66, 1.5, .93, .2, .29, .95, .35, (.42, .42, .1)), suv=lambda: car('suv', 4.4, 1.82, 1.84, 1.12, .28, .37, 1.15, .3, (.22, .4, .08), suv=True), auto=auto, bus=bus, truck=truck, tractor=tractor, props=props, buildings=buildings, leaves=leaf_images,
    trees=lambda: [tree(*a) for a in (('palm1', 1, 'palm'), ('palm2', 5, 'palm'), ('broad1', 2, 'broad'), ('broad2', 8, 'broad'), ('pine1', 3, 'pine'), ('pine2', 7, 'pine'), ('shrub1', 4, 'shrub'))])
for j in (sys.argv[2:] or jobs): jobs[j]()
