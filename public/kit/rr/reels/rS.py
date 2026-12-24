from brand import *

items = [(117, 'none', 'Concrete drive', 'the dark staining lifted'), (141, 'none', 'Stone terrace', 'the green film lifted'),
         (118, 'none', 'Sandstone patio', 'the moss and green gone'), (166, 'none', 'Herringbone drive', 'grey back to red'),
         (212, 'bottom', 'Entrance paving', 'the whole approach lifted'), (247, 'top', 'Gutter run', 'cleared along its length')]
PAIRS = [pair(n, lp) for n, lp, a, b in items]
HB = PAIRS[3][0]

T_HOOK = text([[(sans(124, 800, 78), 'SAME SPOT.', 'bone')], [(serif(136, 500), 'one clean later.', 'gold')]], lh=.98)

def hook(t, d):
    fr = kb(HB, 1.04 + .06 * t / d, .5, .5).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .36)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr

SC = [Scene('01hook', 2.0, hook)]
for k, ((n, lp, a, b), (Bf, Af)) in enumerate(zip(items, PAIRS)):
    SC.append(Scene(f'1{k}w{n}', 3.0, wipe_scene(Bf, Af, label(a, b)), counter=counter(k + 1, len(items))))
SC += [Scene('22proof', 2.0, proof_card(PAIRS[0][1])), Scene('23cta', 6.0, cta_card('Free quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.2), ('10w117', .3), ('10w117', 2.0), ('11w141', 2.0), ('12w118', 2.0), ('13w166', .3), ('13w166', 2.0), ('14w212', 2.0), ('15w247', .3), ('15w247', 2.0), ('22proof', 1.6), ('23cta', 3.0)], '/tmp/rSs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rS'), sys.argv[2:] or None))
