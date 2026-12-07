from brand import *
B = D + 'big/'
c_hook = Clip(B + 'v12.mov', 33.4, 2.0, speed=.6, zoom=1.02, zoom_end=1.10)
c_jet = Clip(B + 'v88.mov', 8, 2.0, speed=.6, zoom=1.0, zoom_end=1.08)
c_drone = Clip(B + 'v92.mov', 0.5, 2.0, speed=1.0, fx=.42, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(132, 800, 78), 'WATCH THIS', 'bone')], [(serif(150, 500), 'come back.', 'gold')]], lh=.98)
T_EIGHT = text([[(sans(118, 800, 78), '8 BEFORE', 'bone')], [(sans(118, 800, 78), '& AFTERS', 'bone')], [(serif(62, 500), 'real Refresh Revive jobs', 'gold')]], lh=1.0)
T_DRONE = text([[(sans(130, 800, 78), 'FINISHED.', 'bone')], [(serif(64, 500), 'and seen from above', 'gold')]], lh=1.05)

items = [(121, 'none', 'Block paving', 'brought back to its true colour'),
         (118, 'none', 'Indian sandstone', 'green growth lifted, stone restored'),
         (155, 'none', 'Timber decking', 'cleaned back to the grain'),
         (224, 'none', 'Render soft wash', 'low pressure, no damage'),
         (166, 'none', 'Herringbone drive', 'years of dirt, gone'),
         (184, 'bottom', 'Garden decking', 'safe to walk on again'),
         (141, 'none', 'Commercial patio', 'for businesses too'),
         (162, 'none', 'Driveway', 'kerb appeal, restored')]

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .38)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr

def jet(t, d):
    fr = c_jet.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .28)
    p, dy = rise(t, .05, .45, 60); put(fr, T_EIGHT, W / 2, 920, p, dy)
    return flash(fr, t, .12, .6)

def drone(t, d):
    fr = c_drone.frame(t).convert('RGBA'); fr.alpha_composite(vignette())
    put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')
    p, dy = rise(t, .1, .45, 60); put(fr, T_DRONE, W / 2, 1300, p, dy)
    return flash(fr, t, .12, .6)
TAG_DRONE = stamp_tag('DRONE FOOTAGE')

SC = [Scene('01hook', 2.0, hook, [c_hook]), Scene('02jet', 2.0, jet, [c_jet])]
for k, (n, lp, a, b) in enumerate(items):
    Bf, Af = pair(n, lp)
    SC.append(Scene(f'1{k}w{n}', 2.0, wipe_scene(Bf, Af, label(a, b)), counter=counter(k + 1, len(items))))
SC += [Scene('20drone', 2.0, drone, [c_drone]), Scene('21proof', 2.0, proof_card(pair(166)[1])), Scene('22cta', 4.0, cta_card('Free quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.2), ('02jet', 1.0), ('10w121', .3), ('10w121', .8), ('10w121', 1.6), ('13w224', 1.5), ('15w184', 1.6), ('20drone', 1.2), ('21proof', 1.6), ('22cta', 3.0)], '/tmp/r1s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r1'), sys.argv[2:] or None))
