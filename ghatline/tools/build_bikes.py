"""Four original motorcycles from one parametric generator."""
import sys, math
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from bl import *

def wheel(name, c, R, w, style, disc=.15, rear=False):
    part(name); f, u = c; r = R - w * .62; h = w / 2
    tread = [(r, -h * .72), (r + w * .22, -h * .98), (R - w * .2, -h * .93), (R - w * .07, -h * .66)]
    for g in (-.4, 0, .4):   # circumferential grooves
        y = h * g; top = R - w * .16 * g * g; tread += [(top, y - .006), (top - .007, y - .004), (top - .007, y + .004), (top, y + .006)]
    tread += [(R - w * .07, h * .66), (R - w * .2, h * .93), (r + w * .22, h * .98), (r, h * .72)]
    lathe(tread, (f, u, 0), 'rubber', seg=64, split=1.2)
    # Angled tread blocks give the tyre a broken silhouette
    for i in range(40):
        a = 2 * math.pi * i / 40
        for s in (-1, 1):
            rr = R - w * .13
            box((f + math.cos(a + s * .04) * rr, u + math.sin(a + s * .04) * rr, s * h * .56), (.024, .012, w * .2), 'rubber', 0, rot=(math.degrees(a) - 90, s * 25, 0))
    rim = 'alloy' if style != 'wire' else 'chrome'
    lathe([(r + .004, -h * .74), (r - .014, -h * .7), (r - .022, -h * .4), (r - .026, 0), (r - .022, h * .4), (r - .014, h * .7), (r + .004, h * .74), (r + .004, h * .6), (r - .004, 0), (r + .004, -h * .6), (r + .004, -h * .74)], (f, u, 0), rim if style != 'cast' else 'black', seg=64)
    lathe([(0, -.062), (.034, -.062), (.04, -.04), (.032, 0), (.04, .04), (.034, .062), (0, .062)], (f, u, 0), 'alloy', seg=28)
    if style == 'wire':
        for i in range(32):
            a = 2 * math.pi * i / 32; b = a + (.35 if i % 4 < 2 else -.35); s = .035 if i % 2 else -.035
            tube([(f + math.cos(b) * .036, u + math.sin(b) * .036, s), (f + math.cos(a) * (r - .02), u + math.sin(a) * (r - .02), 0)], .0022, 'chrome', 5, smooth_path=False)
    else:
        for i in range(5):
            for q in (-.13, .13):
                a = 2 * math.pi * i / 5
                p0 = (f + math.cos(a) * .035, u + math.sin(a) * .035); p1 = (f + math.cos(a + q) * (r - .02), u + math.sin(a + q) * (r - .02))
                tube([(p0[0], p0[1], 0), ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0), (p1[0], p1[1], 0)], [.017, .011, .013], 'black', 8)
    for s in ([1, -1] if disc > .14 and not rear else [-1]):
        x = s * (h * .62 + .03)
        lathe([(disc * .62, x - .0025), (disc, x - .0025), (disc, x + .0025), (disc * .62, x + .0025), (disc * .62, x - .0025)], (f, u, 0), 'steel', seg=48)
        for i in range(6):
            a = 2 * math.pi * i / 6; tube([(f + math.cos(a) * .03, u + math.sin(a) * .03, x * .8), (f + math.cos(a) * disc * .68, u + math.sin(a) * disc * .68, x)], .006, 'black', 6, smooth_path=False)
        for i in range(20):
            a = 2 * math.pi * i / 20 + .1; q = disc * (.74 if i % 2 else .9)
            lathe([(0, 0), (.006, 0)], (f + math.cos(a) * q, u + math.sin(a) * q, x + s * .0032), 'black', seg=8)
    if rear: lathe([(.05, -.004), (.088, -.004), (.092, 0), (.088, .004), (.05, .004)], (f, u, h * .62 + .035), 'steel', seg=40)

def fender(c, R, w, a0, a1, material, drop=.35):
    h = w / 2
    prof = [(R - h * drop, -h * 1.02), (R - h * .1, -h * .92), (R + .012, -h * .5), (R + .018, 0), (R + .012, h * .5), (R - h * .1, h * .92), (R - h * drop, h * 1.02), (R - h * drop, h * .96), (R - h * .14, h * .86), (R + .006, 0), (R - h * .14, -h * .86), (R - h * drop, -h * .96), (R - h * drop, -h * 1.02)]
    lathe(prof, (c[0], c[1], 0), material, seg=28, arc=(a0, a1), split=.9)

def bike(name, s):
    reset()
    WB, R, wf, wr = s['wb'], s['R'], s['wf'], s['wr']; F = WB / 2; rake = math.radians(s['rake'])
    fw, rw = (F, R), (-F, R)
    wheel('wheelF', fw, R, wf, s['wheel'], s['disc']); wheel('wheelR', rw, R, wr, s['wheel'], .11, True)
    # Steering axis runs from the front axle up and back
    H = s['bar']; axis = lambda u, off=0: F - s['trail'] - (u - R) * math.tan(rake) + off
    part('steer'); fx = wf / 2 + .055
    top = H - .08; mid = R + (top - R) * .52
    for l in (-fx, fx):
        tube([(F, R - .01, l), (axis(mid) + s['trail'] * .55, mid, l)], .027 if s['sport'] else .024, 'gold' if s['sport'] else 'black', 16, smooth_path=False)
        tube([(axis(mid) + s['trail'] * .55, mid, l), (axis(top) + s['trail'] * .2, top, l)], .0225 if not s['sport'] else .03, 'chrome' if not s['sport'] else 'gold', 16, smooth_path=False)
        lathe([(.03, -.012), (.034, -.006), (.034, .006), (.03, .012)], (axis(mid) + s['trail'] * .55, mid, l), 'black', 'U', 20)
        box((F - .01, R - .005, l), (.07, .055, .035), 'alloy', .01)
        if s['disc'] > .14: box((F - .1, R + s['disc'] * .55, l * .86), (.075, .11, .045), 'gold' if s['sport'] else 'black', .012, (25, 0, 0))
    for u in (mid + .1, top - .02): box((axis(u) + s['trail'] * .3, u, 0), (.075, .035, fx * 2 + .07), 'alloy', .012, (-s['rake'], 0, 0))
    fender(fw, R + .022, wf + .035, s['ff'][0], s['ff'][1], 'paint' if s['paintfender'] else 'chrome')
    for l in (-fx * .94, fx * .94): tube([(F + .0, R + .12, l), (F - .01, R + .02 + R * .9, l * .85)], .007, 'black', 8, smooth_path=False)
    bx, bw = axis(H) + s['pull'] * .2, s['barw']
    if s['clip']:
        for q in (-1, 1): tube([(axis(H - .07), H - .06, q * fx), (axis(H) - .03, H - .02, q * .2), (axis(H) - s['pull'], H - .035, q * bw)], .0125, 'black', 12)
    else:
        tube([(axis(H) - s['pull'], H + .03, bw), (axis(H) - s['pull'] * .55, H + .05, bw * .62), (axis(H), H - .015, .1), (axis(H), H - .02, 0), (axis(H), H - .015, -.1), (axis(H) - s['pull'] * .55, H + .05, -bw * .62), (axis(H) - s['pull'], H + .03, -bw)], .0115, 'chrome' if s['classic'] else 'black', 12)
    gu = H + (.03 if not s['clip'] else -.035); gf = axis(H) - s['pull']; grip = (gf + .012, gu, bw - .055)
    for q in (-1, 1):
        tube([(gf + .02, gu + .001, q * (bw - .125)), (gf, gu, q * (bw + .005))], .0175, 'rubber', 14, smooth_path=False)
        lathe([(0, -.012), (.017, -.012), (.019, 0), (.014, .014), (0, .016)], (gf, gu, q * (bw + .012)), 'alloy', seg=16)
        tube([(gf + .035, gu - .004, q * (bw - .16)), (gf + .062, gu - .006, q * (bw - .09)), (gf + .058, gu - .006, q * (bw - .005))], [.007, .006, .0055], 'alloy', 8)
        box((gf + .03, gu, q * (bw - .16)), (.05, .036, .05), 'plastic', .008)
        # Mirrors
        ml = q * (bw * .82 if not s['fairing'] else .27); mb = (gf + .03, gu + .01, q * (bw - .15)) if not s['fairing'] else (axis(top) + .1, top + .03, q * .13)
        tube([mb, (mb[0] + .02, mb[1] + .1, ml), (mb[0] + .0, gu + .16, ml * 1.05)], .0055, 'black', 8)
        o = sphere((mb[0], gu + .19, ml * 1.05), .06, 'black' if not s['classic'] else 'chrome', (.4, .72, 1.1), 20)
        lathe([(0, 0), (.049, 0)], (mb[0] - .0225, gu + .19, ml * 1.05), 'mirror', 'F', 24)
        for a in (-1, 1): sphere((axis(top) + .09, top - .04, q * (fx + .07)), .022, 'amber', (1.4, .8, 1), 12)
        tube([(axis(top) + .04, top - .04, q * fx), (axis(top) + .09, top - .04, q * (fx + .06))], .007, 'black', 6, smooth_path=False)
    # Risers and stem tie the bar to the top clamp
    if not s['clip']:
        for q in (-1, 1): tube([(axis(top) + s['trail'] * .3, top - .02, q * .045), (axis(H), H - .012, q * .045)], .014, 'alloy', 12, smooth_path=False)
        tube([(axis(H), H - .015, -.06), (axis(H), H - .015, .06)], .021, 'alloy', 14, smooth_path=False)
    tube([(axis(top) + s['trail'] * .1, top, 0), (axis(H) + .05, H, 0)], .013, 'black', 10, smooth_path=False)
    # Clocks
    for l in ((-.055, .055) if s['classic'] else (0,)):
        lathe([(0, -.05), (.04, -.045), (.052, -.01), (.052, .012), (.047, .014)], (axis(H) + .05, H + .035, l), 'black', (-.62, .78, 0), 28)
        lathe([(0, .011), (.047, .011)], (axis(H) + .05, H + .035, l), 'glass', (-.62, .78, 0), 28)
        lathe([(.046, .012), (.053, .015), (.054, .005)], (axis(H) + .05, H + .035, l), 'chrome', (-.62, .78, 0), 28)
    hu = top - .1; hf = axis(top) + s['trail'] * .2 + .11
    if s['lamp'] == 'round':
        lathe([(0, -.13), (.05, -.12), (.085, -.07), (.098, 0), (.1, .015)], (hf, hu, 0), 'paint2' if not s['classic'] else 'chrome', 'F', 40)
        lathe([(.1, .012), (.106, .018), (.102, .03), (.094, .026)], (hf, hu, 0), 'chrome', 'F', 40)
        lathe([(0, .04), (.05, .037), (.095, .024)], (hf, hu, 0), 'lens', 'F', 40); lathe([(0, .043), (.035, .041)], (hf, hu, 0), 'headlamp', 'F', 28)
    elif s['lamp'] == 'mask':
        loft([(hf - .1, hu + .02, .1, .1, .09, 2.6), (hf, hu + .01, .12, .11, .115, 2.8), (hf + .048, hu - .005, .1, .09, .1, 3), (hf + .062, hu - .01, .07, .06, .08, 3)], 'paint', 20)
        for q in (-1, 1): box((hf + .058, hu - .005, q * .035), (.026, .055, .062), 'headlamp', .012, (0, q * -16, q * 10))
        box((hf + .01, hu + .13, 0), (.02, .12, .2), 'glass', .009, (38, 0, 0))

    # --- Fixed bodywork ---
    part('body')
    seat, tank = s['seat'], s['tank']; EX, EU = s['engine']
    head = (axis(top - .1), top - .1)
    fr = 'black' if not s['frame'] else s['frame']; rf = .019 if not s['sport'] else .03
    lathe([(.034, -.1), (.038, -.09), (.034, 0), (.038, .09), (.034, .1)], (head[0], head[1], 0), fr, (-math.sin(rake), math.cos(rake), 0), 20)
    pivot = (-.2, R + .06)
    for q in (-1, 1):
        tube([(head[0], head[1] + .03, q * .03), (head[0] - .2, head[1] - .02, q * .1), (-.12, seat - .1, q * .115), (-.24, R + .22, q * .11), (pivot[0], pivot[1], q * .1)], rf, fr, 12)
        tube([(head[0] + .02, head[1] - .08, q * .02), (EX + .24, EU + .02, q * .06), (EX + .2, EU - .17, q * .09), (EX - .1, EU - .22, q * .11), (pivot[0], pivot[1], q * .1)], rf * .85, fr, 12)
        tube([(-.14, seat - .1, q * .115), (-F * .7, seat - .06, q * .105), (-F - .02, seat - .01, q * .07)], .014, fr, 10)
        tube([(pivot[0] - .02, pivot[1] + .06, q * .11), (-F * .72, seat - .08, q * .105)], .012, fr, 10, smooth_path=False)
        # Swingarm
        tube([(pivot[0], pivot[1] - .01, q * .09), (-F * .6, R + .03, q * (wr / 2 + .045)), (-F, R, q * (wr / 2 + .05))], [.026, .024, .02], 'black' if not s['sport'] else 'alloy', 12)
        box((-F, R, q * (wr / 2 + .05)), (.09, .045, .02), 'alloy', .008)
        lathe([(0, 0), (.017, 0), (.017, .012), (0, .012)], (-F, R, q * (wr / 2 + .06)), 'steel', seg=6)
        if s['twinshock']:
            a, b = (-F + .06, R + .07, q * (wr / 2 + .075)), (-F * .55, seat - .1, q * .125)
            tube([a, b], .012, 'chrome', 10, smooth_path=False); spring(a, b, .025, .0055, 9, 'chrome')
            tube([tuple(a[i] + (b[i] - a[i]) * .62 for i in range(3)), b], .03, 'chrome', 14, smooth_path=False)
        # Pegs and levers
        pf, pu = s['peg']; tube([(pf, pu, q * .1), (pf, pu, q * .24)], .014, 'rubber', 10, smooth_path=False)
        panel([(pf - .05, pu - .03), (pf + .04, pu - .025), (pf + .05, pu + .1), (pf - .02, pu + .14)], q * .1, q * .115, 'alloy', .004)
        tube([(pf + .02, pu - .02, q * .14), (pf + .15, pu - .045, q * .15), (pf + .17, pu - .02, q * .2)], .006, 'steel', 8)
        sphere((-F - .1, seat - .03, q * .16), .022, 'amber', (1.4, .8, 1), 12); tube([(-F - .08, seat - .03, q * .05), (-F - .1, seat - .03, q * .15)], .006, 'black', 6, smooth_path=False)
    if not s['twinshock']: spring((-.27, R + .1, 0), (-.24, seat - .14, 0), .034, .008, 6, 'gold' if s['sport'] else 'steel'); tube([(-.27, R + .08, 0), (-.24, seat - .12, 0)], .018, 'black', 12, smooth_path=False)
    # Chain with guard
    cl = wr / 2 * .62 + .035; sp = (pivot[0] + .05, pivot[1] - .01)
    for du, k in ((.086, .036), (-.086, -.036)): tube([(-F, R + du, cl), (sp[0], sp[1] + k, cl)], .006, 'steel', 6, smooth_path=False)
    n = 44
    for i in range(n):
        t = i / n
        for du, k in ((.086, .036), (-.086, -.036)): box((-F + (sp[0] + F) * t, R + du + (sp[1] + k - R - du) * t, cl), (.011, .014, .016), 'steel', 0)
    panel([(-F - .02, R + .1), (sp[0] - .03, sp[1] + .055), (sp[0] - .03, sp[1] + .075), (-F + .02, R + .125)], cl - .02, cl + .02, 'black', .003)

    # Engine: cases, covers, finned cylinders
    ew = s['ew']
    loft([(EX - .23, EU - .02, .075, .1, ew * .62, 3), (EX - .16, EU - .02, .105, .13, ew * .86, 3.4), (EX, EU - .03, .11, .14, ew, 3.6), (EX + .13, EU - .04, .1, .12, ew * .92, 3.4), (EX + .2, EU - .05, .06, .08, ew * .6, 3)], 'engine', 24)
    for q in (-1, 1):
        lathe([(0, .034), (.05, .034), (.074, .026), (.088, .008), (.09, -.02)], (EX + .06, EU - .04, 0) if False else (EX + .07, EU - .045, q * (ew - .006)), 'alloy' if not s['sport'] else 'engine', (0, 0, q), 36)
        lathe([(0, .026), (.04, .026), (.06, .02), (.07, 0), (.07, -.02)], (EX - .11, EU - .03, q * (ew * .93)), 'alloy', (0, 0, q), 32)
        for i in range(8):
            a = 2 * math.pi * i / 8; lathe([(0, .008), (.0065, .008), (.0065, -.01)], (EX + .07 + math.cos(a) * .078, EU - .045 + math.sin(a) * .078, q * (ew + .006)), 'steel', (0, 0, q), 6)
    lean = math.radians(s['cylang']); cw, cd = s['cyl']
    for i in range(s['fins']):
        t = .1 + i * s['cylh'] / s['fins']; k = 1 - .1 * (i / s['fins'])
        box((EX + .05 + math.sin(lean) * t, EU + math.cos(lean) * t, 0), (cd * k, .0055, cw * k), 'engine' if not s['classic'] else 'alloy', .0018, (-s['cylang'], 0, 0), 1)
    t = .1 + s['cylh'] / 2; box((EX + .05 + math.sin(lean) * t, EU + math.cos(lean) * t, 0), (cd * .8, s['cylh'], cw * .82), 'engine', .012, (-s['cylang'], 0, 0))
    t = .1 + s['cylh'] + .03; box((EX + .05 + math.sin(lean) * t, EU + math.cos(lean) * t, 0), (cd * .86, .075, cw * .88), 'alloy' if s['classic'] else 'black', .02, (-s['cylang'], 0, 0), 3)
    # Intake, battery box, exhaust
    box((EX - .15, EU + .2, 0), (.2, .14, .16), 'plastic', .02)
    cu = EU + .1 + s['cylh'] * .8
    for l in s['pipes']:
        tube([(EX + .05 + math.sin(lean) * .25 + cd * .4, cu, l), (EX + .27, cu - .04, l), (EX + .27, EU - .09, l * 1.1), (EX + .1, EU - .2, s['muf'][2] * .55 + l * .4), (pivot[0], EU - .19, s['muf'][2] * .85)], .0195, 'burnt' if s['sport'] else 'chrome', 14)
    mf, mu, ml = s['muf']; e0 = (pivot[0], EU - .19, ml * .85)
    tube([e0, (mf + .3, mu - .05, ml * .95), (mf + .22, mu - .03, ml)], .024, 'burnt' if s['sport'] else 'chrome', 14)
    rr = s['mufr']; tube([(mf + .24, mu - .034, ml), (mf + .19, mu - .026, ml), (mf - .12, mu + .02, ml), (mf - .17, mu + .028, ml)], [rr * .6, rr, rr, rr * .72], 'steel' if s['sport'] else ('chrome' if s['classic'] else 'black'), 24, smooth_path=False)
    tube([(mf - .165, mu + .027, ml), (mf - .19, mu + .031, ml)], rr * .45, 'black', 16, smooth_path=False)
    # Tank, seat, tail
    loft([(f, u, a, b, l, p) for f, u, a, b, l, p in tank], 'paint', 24, 1)
    tf = tank[len(tank) // 2]; lathe([(.03, -.01), (.034, .004), (.028, .01), (0, .011)], (tf[0], tf[1] + tf[2] - .002, 0), 'chrome', 'U', 28)
    for q in (-1, 1): panel([(tf[0] - .14, tf[1] - .02), (tf[0] + .1, tf[1] + .01), (tf[0] + .12, tf[1] + .035), (tf[0] - .13, tf[1] + .012)], q * (tf[4] * .985), q * (tf[4] * 1.004), 'paint2', 0)
    loft(s['seatloft'], 'leather', 24, 1)
    if s['tail']: loft(s['tail'], 'paint', 22, 1)
    for q in (-1, 1): panel([(-.32, seat - .09), (-.05, seat - .1), (-.02, seat - .2), (-.12, seat - .27), (-.3, seat - .22)], q * .112, q * .13, 'paint', .014)
    fender(rw, R + .035, wr + .03, 60, 165 if not s['sport'] else 110, 'plastic' if not s['classic'] else 'paint')
    tl = s['taillamp']; box((tl[0], tl[1], 0), (.035, .045, .13 if not s['classic'] else .09), 'taillamp', .012)
    box((tl[0] - .025, tl[1] - .16, 0), (.006, .1, .19), 'plate', .002, (16, 0, 0)); tube([(tl[0] + .05, tl[1] - .02, 0), (tl[0] - .015, tl[1] - .12, 0)], .012, 'plastic', 8, smooth_path=False)
    if s['classic']:   # chrome grab rail and rack
        for q in (-1, 1): tube([(-F * .45, seat - .05, q * .13), (-F * .9, seat + .03, q * .13), (-F - .1, seat + .08, q * .08), (-F - .12, seat + .085, 0)], .008, 'chrome', 10)
    else:
        for q in (-1, 1): tube([(-F * .4, seat - .03, q * .125), (-F * .75, seat + .03, q * .125), (-F - .02, seat + .07, q * .07)], .009, 'black', 10)
    if s['shroud']:
        for q in (-1, 1): panel([(head[0] + .1, top - .2), (head[0] - .16, seat + .06), (head[0] - .28, seat - .03), (head[0] - .1, seat - .14), (head[0] + .08, top - .36)], q * .14, q * .165, 'paint', .02)
        box((EX + .32, EU + .16, 0), (.035, .26, .27), 'black', .006, (-12, 0, 0))
        for i in range(12): box((EX + .338, EU + .05 + i * .021, 0), (.006, .005, .25), 'alloy', 0, (-12, 0, 0))
    if s['fairing']:
        nu = top - .06; nf = axis(top) + .2
        loft([(nf - .2, nu + .03, .1, .15, .185, 3.2), (nf - .06, nu + .015, .095, .13, .175, 3), (nf + .1, nu - .02, .07, .095, .135, 2.8), (nf + .22, nu - .06, .04, .055, .075, 2.6), (nf + .28, nu - .08, .014, .02, .028, 2.2)], 'paint', 26, 1)
        for q in (-1, 1):
            o = box((nf + .155, nu - .045, q * .088), (.03, .038, .1), 'headlamp', .012, (0, q * -52, q * 14))
            # Side fairing with vent
            panel([(EX + .13, EU + .1), (EX + .22, EU + .2), (EX + .16, EU + .26), (EX + .06, EU + .15)], q * .2, q * .252, 'black', .008)
            panel([(EX - .2, EU - .13), (EX + .2, EU - .1), (EX + .2, EU - .06), (EX - .24, EU - .09)], q * .2, q * .256, 'paint2', .004)
        # One-piece side cowl wrapping the engine
        loft([(EX + .31, EU + .2, .05, .06, .1, 2.6), (EX + .28, EU + .16, .13, .2, .17, 3), (EX + .16, EU + .1, .22, .33, .235, 3.4), (EX, EU + .03, .2, .32, .248, 3.4), (EX - .16, EU - .06, .13, .23, .24, 3.2), (EX - .28, EU - .13, .06, .12, .21, 3), (EX - .33, EU - .15, .03, .05, .15, 2.6)], 'paint', 28, 1)
        vs = []; # Windscreen
        loft([(nf - .22, nu + .2, .045, .03, .115, 2.3), (nf - .08, nu + .14, .05, .04, .12, 2.3), (nf + .06, nu + .06, .03, .04, .085, 2.2)], 'glass', 22, 1)
    empties = dict(gripL=grip, gripR=(grip[0], grip[1], -grip[2]), pegL=(s['peg'][0], s['peg'][1], .19), pegR=(s['peg'][0], s['peg'][1], -.19), seatPoint=(s['sit'], seat + .02, 0), headlampPoint=(hf + .1, hu, 0), tailPoint=(tl[0] - .02, tl[1], 0), exhaustPoint=(mf - .2, mu + .03, ml))
    ax0 = (axis(R), R, 0)
    finish(f'{OUT}/{name}_raw.glb', dict(wheelF=(F, R, 0), wheelR=(-F, R, 0), steer=(axis(H), H, 0)), empties)
    print(name, 'axis tilt', s['rake'])

OUT = sys.argv[1]
common = dict(classic=False, sport=False, fairing=False, clip=False, shroud=False, twinshock=True, paintfender=True, frame=None, pipes=[-.05], tail=None)
B = dict(
    bijli=dict(common, wb=1.3, R=.3, wf=.085, wr=.105, rake=26, trail=.05, bar=1.02, pull=.13, barw=.36, disc=.13, wheel='cast', ff=(50, 178), seat=.78, engine=(.02, .4), ew=.13, cylang=28, cyl=(.17, .16), cylh=.13, fins=8, muf=(-.58, .36, -.17), mufr=.045, peg=(.02, .33), sit=-.2, lamp='mask', taillamp=(-.86, .77),
        tank=[(.4, .87, .03, .05, .05, 2.4), (.33, .87, .075, .09, .1, 2.6), (.2, .87, .095, .12, .135, 2.8), (.05, .84, .09, .11, .125, 2.8), (-.07, .8, .05, .08, .08, 2.6), (-.12, .78, .02, .04, .045, 2.4)],
        seatloft=[(.0, .795, .025, .04, .07, 2.8), (-.12, .79, .035, .05, .125, 3), (-.35, .8, .04, .05, .135, 3), (-.58, .83, .045, .05, .12, 3), (-.76, .845, .03, .04, .08, 2.8)],
        tail=[(-.45, .755, .03, .05, .12, 3), (-.65, .775, .04, .05, .105, 2.8), (-.8, .79, .035, .035, .07, 2.6), (-.86, .795, .015, .015, .035, 2.4)], shroud=True),
    toofan=dict(common, classic=True, wb=1.39, R=.33, wf=.1, wr=.125, rake=27, trail=.055, bar=1.07, pull=.16, barw=.39, disc=.145, wheel='wire', ff=(20, 175), seat=.8, engine=(.03, .43), ew=.14, cylang=0, cyl=(.21, .19), cylh=.2, fins=12, muf=(-.66, .37, -.19), mufr=.047, peg=(.06, .34), sit=-.2, lamp='round', taillamp=(-.93, .7),
        tank=[(.42, .92, .03, .05, .045, 2.2), (.35, .92, .08, .095, .1, 2.3), (.2, .915, .1, .12, .14, 2.4), (.04, .89, .085, .11, .125, 2.4), (-.08, .85, .045, .07, .075, 2.2), (-.13, .83, .02, .035, .04, 2.2)],
        seatloft=[(-.04, .82, .03, .04, .075, 2.8), (-.15, .81, .045, .05, .14, 3), (-.36, .82, .045, .055, .15, 3), (-.48, .85, .05, .06, .13, 3), (-.7, .87, .045, .055, .125, 3), (-.8, .87, .025, .035, .09, 2.8)]),
    garuda=dict(common, sport=True, wb=1.41, R=.318, wf=.12, wr=.175, rake=24, trail=.06, bar=1.04, pull=.1, barw=.38, disc=.16, wheel='cast', ff=(40, 160), seat=.81, engine=(.06, .44), ew=.19, cylang=24, cyl=(.33, .17), cylh=.15, fins=5, muf=(-.55, .45, -.2), mufr=.055, peg=(-.12, .37), sit=-.2, lamp='mask', taillamp=(-.84, .9), twinshock=False, frame='alloy', pipes=[-.12, -.04, .04, .12], shroud=True,
        tank=[(.38, .93, .03, .06, .06, 2.6), (.3, .94, .085, .11, .13, 2.8), (.17, .935, .11, .14, .165, 3), (.03, .89, .085, .12, .13, 2.8), (-.07, .84, .045, .07, .08, 2.6), (-.12, .82, .02, .04, .04, 2.4)],
        seatloft=[(.0, .83, .025, .04, .07, 2.8), (-.12, .815, .035, .05, .13, 3), (-.32, .825, .04, .05, .15, 3), (-.42, .87, .045, .05, .11, 3), (-.62, .92, .035, .04, .09, 3), (-.7, .93, .02, .03, .06, 2.8)],
        tail=[(-.3, .79, .03, .05, .13, 3), (-.5, .84, .04, .05, .11, 2.8), (-.7, .885, .035, .04, .08, 2.6), (-.83, .915, .015, .02, .04, 2.4)]),
    vajra=dict(common, sport=True, fairing=True, clip=True, wb=1.42, R=.318, wf=.12, wr=.19, rake=23.5, trail=.06, bar=.95, pull=.12, barw=.32, disc=.165, wheel='cast', ff=(35, 165), seat=.83, engine=(.06, .44), ew=.2, cylang=30, cyl=(.36, .17), cylh=.14, fins=4, muf=(-.5, .4, -.2), mufr=.06, peg=(-.24, .42), sit=-.24, lamp='none', taillamp=(-.84, 1.0), twinshock=False, frame='alloy', pipes=[-.13, -.045, .045, .13],
        tank=[(.36, .92, .03, .06, .07, 2.6), (.28, .93, .08, .11, .15, 2.8), (.14, .93, .11, .15, .175, 3), (.0, .89, .085, .12, .13, 2.8), (-.1, .85, .04, .07, .08, 2.6), (-.14, .84, .02, .04, .04, 2.4)],
        seatloft=[(-.04, .85, .025, .04, .07, 2.8), (-.15, .835, .03, .05, .13, 3), (-.34, .845, .035, .05, .14, 3), (-.44, .88, .03, .05, .1, 3)],
        tail=[(-.36, .83, .06, .06, .125, 3), (-.5, .91, .075, .06, .12, 2.8), (-.7, .985, .055, .05, .085, 2.6), (-.83, 1.02, .02, .025, .04, 2.4)]))
for n in (sys.argv[2:] or B): bike(n, B[n])
