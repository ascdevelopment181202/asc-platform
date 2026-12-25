from brand import *
V = D + 'vid/'
c_hook = Clip(V + 'v33.mp4', 0.3, 2.6, speed=3.0, fx=.45, zoom=1.0, zoom_end=1.06)
c_grow = Clip(V + 'v33.mp4', 8.5, 2.4, speed=3.0, fx=.45, zoom=1.0, zoom_end=1.06)
c_card = Clip(V + 'v45.mp4', 2.0, 2.4, speed=.7, fx=.4, zoom=1.0, zoom_end=1.06)
c_drone = Clip(V + 'v45.mp4', 12.0, 2.2, speed=.8, fx=.5, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(124, 800, 78), 'WATCH THE', 'bone')], [(serif(150, 500), 'clean side spread.', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'ROOFS. DRIVES.', 'bone')], [(sans(110, 800, 78), 'PATIOS.', 'bone')], [(serif(64, 600), 'one team, director-led, £5m insured', 'gold')]], lh=1.0, shadow=1)
TAG_DRONE = stamp_tag('DRONE FOOTAGE')
def dtag(fr, t, d): put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .56)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy); dtag(fr, t, d)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .56)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy); dtag(fr, t, d)
    return flash(fr, t, .12, .6)

items = [(228, 'bottom', 'Herringbone drive', 'weeds and grime gone'), (137, 'none', 'Block paving', 'brought back to red'),
         (155, 'none', 'Timber decking', 'the grey lifted off')]
SC = [Scene('01hook', 2.6, hook, [c_hook]),
      Scene('02grow', 2.4, clip_scene(c_grow, label('Clean tiles on the right', 'still to do on the left'), extra=dtag), [c_grow])]
for k, (n, lp, a, b) in enumerate(items):
    Bf, Af = pair(n, lp)
    SC.append(Scene(f'1{k}w{n}', 3.3, wipe_scene(Bf, Af, label(a, b)), counter=counter(k + 1, len(items))))
SC += [Scene('20so', 2.4, so, [c_card]),
       Scene('21drone', 2.2, clip_scene(c_drone, label('Seen from the drone', 'the cleaned side stands out'), extra=dtag), [c_drone]),
       Scene('22proof', 2.5, proof_card(pair(137)[1])), Scene('23cta', 6.0, cta_card('Free quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02grow', 1.2), ('10w228', .3), ('10w228', 2.2), ('11w137', 2.2), ('12w155', 2.2), ('20so', 1.6), ('21drone', 1.2), ('22proof', 1.6), ('23cta', 3.0)], '/tmp/rWs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rW'), sys.argv[2:] or None))
