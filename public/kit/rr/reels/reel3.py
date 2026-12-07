from brand import *
B = D + 'big/'; V = D + 'vid/'
c_hook = Clip(B + 'v7.mov', 0.4, 2.0, speed=.6, fx=.55, zoom=1.0, zoom_end=1.08)
c_pole = Clip(V + 'v81.mp4', 10.2, 2.0, speed=1.0, zoom=1.0, zoom_end=1.06)
c_cam = Clip(B + 'v7.mov', 29.5, 2.0, speed=.8, fx=.5, zoom=1.0, zoom_end=1.06)
c_van = Clip(V + 'v81.mp4', 7.2, 2.0, speed=1.0, zoom=1.02, zoom_end=1.08)
c_win = Clip(B + 'v2.mov', 11.5, 2.0, speed=.7, fx=.5, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(124, 800, 78), 'THIS WAS IN', 'bone')], [(serif(150, 500), 'their gutters.', 'gold')]], lh=.98)
T_WIN = text([[(sans(118, 800, 78), 'WINTER', 'bone')], [(sans(118, 800, 78), 'IS HERE.', 'bone')], [(serif(66, 600), 'book a gutter clear before the storms', 'gold')]], lh=1.0, shadow=1)
TAG_CAM = stamp_tag('GUTTER CAMERA')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .3)
    put(fr, TAG_CAM, 56, 300, 1, 0, 1, 'l')
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr

def cam_extra(fr, t, d): put(fr, TAG_CAM, 56, 300, 1, 0, 1, 'l')

def winter(t, d):
    fr = c_win.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_WIN, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)

REVBG = ImageEnhance.Brightness(kb(pair(154, 'top')[1], 1.0).filter(ImageFilter.GaussianBlur(26))).enhance(.26)
def review(quote_lines, name):
    st = stars(46, 14)
    q = text([[(serif(70, 500), l, 'bone')] for l in quote_lines], lh=1.16, shadow=.4)
    nm = text([[(sans(32, 700, 100), name.upper(), 'gold'), (sans(32, 500, 100), '   GOOGLE REVIEW', 'mist')]], track=4, shadow=0)
    qm = text([[(serif(300, 600), '“', 'gold')]], shadow=0)
    def fn(t, d):
        fr = REVBG.copy().convert('RGBA')
        p, dy = rise(t, 0, .4, 30); put(fr, qm, W / 2, 560, p * .9, dy)
        p, dy = rise(t, .08, .4, 30); put(fr, st, W / 2, 700, p, dy)
        p, dy = rise(t, .18, .5, 40); put(fr, q, W / 2, 700 + 60 + q.height / 2, p, dy)
        p, dy = rise(t, .4, .45, 20); put(fr, nm, W / 2, 700 + 120 + q.height, p, dy)
        return fr
    return fn

items = [(154, 'Blocked gutter', 'leaves and moss cleared'), (244, 'Garage gutter', 'debris out, water flowing'),
         (208, 'Rear gutter', 'packed solid, now clear'), (247, 'Slate roof gutter', 'cleared before the winter')]
P = {n: pair(n, 'top') for n, _, _ in items}

SC = [Scene('01hook', 2.0, hook, [c_hook]),
      Scene('02w154', 2.0, wipe_scene(*P[154], label(*items[0][1:])), counter=counter(1, 4)),
      Scene('03pole', 2.0, clip_scene(c_pole, label('High-reach vacuum', 'cleared safely from the ground')), [c_pole]),
      Scene('04cam', 2.0, clip_scene(c_cam, label('Camera on every run', 'you see exactly what we see'), extra=cam_extra), [c_cam]),
      Scene('05w244', 2.0, wipe_scene(*P[244], label(*items[1][1:])), counter=counter(2, 4)),
      Scene('06w208', 2.0, wipe_scene(*P[208], label(*items[2][1:])), counter=counter(3, 4)),
      Scene('07w247', 2.0, wipe_scene(*P[247], label(*items[3][1:])), counter=counter(4, 4)),
      Scene('08rev1', 2.0, review(['Quick and tidy, and showed', 'me videos of all the gutter', 'work they’d done.'], 'Marc T.')),
      Scene('09rev2', 2.0, review(['Did a thorough job of cleaning', 'all the gutters. Even provided', 'video footage of the gutters', 'afterwards.'], 'Ben T.')),
      Scene('10van', 2.0, clip_scene(c_van, label('Fully equipped', 'and £5m insured')), [c_van]),
      Scene('11winter', 2.0, winter, [c_win]),
      Scene('12proof', 2.0, proof_card(P[208][1])),
      Scene('13cta', 4.0, cta_card('Book a gutter clear'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.2), ('02w154', .3), ('02w154', 1.6), ('03pole', 1.2), ('04cam', 1.2), ('05w244', 1.6), ('06w208', 1.6), ('07w247', 1.6), ('08rev1', 1.6), ('09rev2', 1.6), ('10van', 1.2), ('11winter', 1.4)], '/tmp/r3s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r3'), sys.argv[2:] or None))
