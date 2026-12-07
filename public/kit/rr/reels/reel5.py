from brand import *
B = D + 'big/'; V = D + 'vid/'
c_hook = Clip(V + 'v40.mp4', 4.0, 2.4, speed=.6, zoom=1.02, zoom_end=1.10)
c_before = Clip(V + 'v35.mp4', 0.5, 2.0, speed=.8, zoom=1.04, zoom_end=1.10)
c_gut = Clip(V + 'v42.mp4', 2.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_frost = Clip(V + 'v44.mp4', 2.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_card = Clip(V + 'v41.mp4', 1.0, 2.4, speed=.6, zoom=1.0, zoom_end=1.06)
c_off = Clip(V + 'v47.mp4', 1.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_half = Clip(V + 'v49.mp4', 4.0, 2.0, speed=1.0, fx=.5, zoom=1.0, zoom_end=1.06)
c_after = Clip(V + 'v46.mp4', 0.5, 2.0, speed=.8, zoom=1.02, zoom_end=1.08)

T_HOOK = text([[(sans(118, 800, 78), 'IS ROOF MOSS', 'bone')], [(serif(140, 500), 'just ugly?', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'SO WE', 'bone')], [(sans(110, 800, 78), 'TAKE IT OFF.', 'bone')], [(serif(66, 600), 'then treat the roof so it grows back slower', 'gold')]], lh=1.0, shadow=1)
TAG_DRONE = stamp_tag('DRONE FOOTAGE')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .36)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)
def dtag(fr, t, d): put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')

MB, MA = photo(D + 'ba/roof-moss-before-724.webp'), photo(D + 'ba/roof-moss-after-724.webp')
SC = [Scene('01hook', 2.4, hook, [c_hook]),
      Scene('02before', 2.0, clip_scene(c_before, label('It holds water', 'right against your tiles')), [c_before]),
      Scene('03gut', 2.0, clip_scene(c_gut, label('It washes into gutters', 'and blocks them up')), [c_gut]),
      Scene('04frost', 2.0, clip_scene(c_frost, label('Then the frost gets in', 'and tiles can crack')), [c_frost]),
      Scene('05so', 2.4, so, [c_card]),
      Scene('06off', 2.0, clip_scene(c_off, label('Off it comes', 'safely, from the scaffold')), [c_off]),
      Scene('07half', 2.0, clip_scene(c_half, label('Halfway, from above', 'you can see the line'), extra=dtag), [c_half]),
      Scene('08wipe', 4.4, wipe_scene(MB, MA, label('Same roof', 'before and after'))),
      Scene('09after', 2.0, clip_scene(c_after, label('Treated after', 'so it stays clean for longer')), [c_after]),
      Scene('10proof', 2.4, proof_card(MA)), Scene('11cta', 4.4, cta_card('Free roof quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02before', 1.2), ('03gut', 1.2), ('04frost', 1.2), ('05so', 1.6), ('06off', 1.2), ('07half', 1.2), ('08wipe', .4), ('08wipe', 3.6), ('09after', 1.2), ('10proof', 1.6), ('11cta', 3.0)], '/tmp/r5s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r5'), sys.argv[2:] or None))
