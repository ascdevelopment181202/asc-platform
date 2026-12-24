from brand import *

GB, GA = pair(208, 'top'); DB, DA = pair(162, 'bottom'); RB, RA = pair(224); MB, MA = photo(D + 'ba/roof-moss-before-724.webp'), photo(D + 'ba/roof-moss-after-724.webp')
def darken(im, a=.62):
    import numpy as np
    arr = np.asarray(im.convert('RGB')).astype(np.float32); h = arr.shape[0]
    g = np.clip((np.arange(h) / h - .45) / .25, 0, 1) * a
    arr *= (1 - g)[:, None, None]
    return Image.fromarray(arr.astype('uint8'))
RB, RA, MB, MA = darken(RB), darken(RA), darken(MB, .45), darken(MA, .45)
def plab(main, price):
    return text([[(sans(80, 800, 80), main.upper(), 'bone')], [(serif(96, 600), price, 'gold')]], lh=1.05, shadow=1.0)
T_HOOK = text([[(sans(118, 800, 78), 'WHAT DOES', 'bone')], [(sans(118, 800, 78), 'IT COST?', 'bone')], [(serif(110, 500), 'our starting prices', 'gold')]], lh=.98)

def hook(t, d):
    fr = kb(DB, 1.04 + .06 * t / d, .5, .5).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .45)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr

items = [(GB, GA, 'Gutters', 'from £135'), (DB, DA, 'Driveways and patios', 'from £150'), (RB, RA, 'Render', 'from £320'), (MB, MA, 'Roof moss removal', 'from £450')]
SC = [Scene('01hook', 2.4, hook)]
for k, (Bf, Af, a, b) in enumerate(items):
    SC.append(Scene(f'1{k}w', 4.2, wipe_scene(Bf, Af, plab(a, b), ws=.5, we=1.4), counter=counter(k + 1, len(items))))
SC += [Scene('22proof', 2.4, proof_card(DA)), Scene('23cta', 6.4, cta_card('Free quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('10w', .3), ('10w', 3.0), ('11w', .3), ('11w', 3.0), ('12w', .3), ('12w', 3.0), ('13w', .3), ('13w', 3.0), ('22proof', 1.6), ('23cta', 3.0), ('23cta', 6.0)], '/tmp/rUs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rU'), sys.argv[2:] or None))
