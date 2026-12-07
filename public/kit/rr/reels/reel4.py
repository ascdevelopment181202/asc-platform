from brand import *
B = D + 'big/'; V = D + 'vid/'
c_hook = Clip(B + 'v95.mov', 6.0, 2.0, speed=.5, zoom=1.02, zoom_end=1.10)
c_rinse = Clip(V + 'v0.mp4', 8.0, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)
c_gard = Clip(B + 'v94.mov', 4.0, 2.0, speed=.8, fx=.5, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(124, 800, 78), 'WAIT FOR', 'bone')], [(serif(150, 500), 'the colour.', 'gold')]], lh=.98)

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .32)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr

items = [(125, 'none', 'Indian stone patio', 'the green lifted out'), (203, 'bottom', 'Garden patio', 'back to its true colour'),
         (228, 'bottom', 'Herringbone drive', 'weeds and grime gone'), (137, 'none', 'Block paving', 'brought back to red'),
         (206, 'bottom', 'Courtyard patio', 'clean, safe underfoot'), (212, 'bottom', 'Entrance paving', 'first impressions fixed')]
SC = [Scene('01hook', 2.0, hook, [c_hook])]
for k, (n, lp, a, b) in enumerate(items):
    Bf, Af = pair(n, lp)
    SC.append(Scene(f'1{k}w{n}', 2.6, wipe_scene(Bf, Af, label(a, b)), counter=counter(k + 1, len(items))))
SC += [Scene('20rinse', 2.4, clip_scene(c_rinse, label('Rinsed and finished', 'slate looking like slate again')), [c_rinse]),
       Scene('21gard', 2.0, clip_scene(c_gard, label('Seen from above', 'the whole garden lifted')), [c_gard]), Scene('22proof', 2.0, proof_card(pair(125)[1])), Scene('23cta', 4.0, cta_card('Free patio quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.2), ('10w125', .3), ('10w125', 1.8), ('12w228', 1.6), ('15w212', 1.6), ('20rinse', 1.0), ('21gard', 1.0), ('22proof', 1.6), ('23cta', 3.0)], '/tmp/r4s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r4'), sys.argv[2:] or None))
