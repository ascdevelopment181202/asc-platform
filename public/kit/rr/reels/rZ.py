from brand import *
B = D + 'big/'
c_hook = Clip(B + 'v16.mov', 6.5, 2.6, speed=.6, zoom=1.02, zoom_end=1.10)
c_pole = Clip(B + 'v16.mov', 14.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_cam = Clip(B + 'v4.mov', 10.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_muck = Clip(B + 'v9.mov', 8.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_noz = Clip(B + 'v4.mov', 5.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_run = Clip(B + 'v9.mov', 22.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_card = Clip(B + 'v16.mov', 20.0, 2.4, speed=.6, zoom=1.0, zoom_end=1.06)
c_more = Clip(B + 'v4.mov', 14.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_top = Clip(B + 'v16.mov', 28.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_end = Clip(B + 'v4.mov', 26.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(118, 800, 78), 'TOP FLOOR', 'bone')], [(sans(118, 800, 78), 'GUTTERS.', 'bone')], [(serif(130, 500), 'no ladder.', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'YOU SEE', 'bone')], [(sans(110, 800, 78), 'WHAT WE SEE.', 'bone')], [(serif(64, 600), 'photo proof of every job', 'gold')]], lh=1.0, shadow=1)
TAG = stamp_tag('GUTTER CAMERA')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .30)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 1180, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 1150, p, dy)
    return flash(fr, t, .12, .6)
def ctag(fr, t, d): put(fr, TAG, 56, 300, 1, 0, 1, 'l')

SC = [Scene('01hook', 2.6, hook, [c_hook]),
      Scene('02pole', 2.0, clip_scene(c_pole, label('Pole goes up', 'feet stay on the ground')), [c_pole]),
      Scene('03cam', 2.0, clip_scene(c_cam, label('Camera on the end', 'so we can see inside'), extra=ctag), [c_cam]),
      Scene('04muck', 2.0, clip_scene(c_muck, label('Leaves and moss', 'sat in the gutter'), extra=ctag), [c_muck]),
      Scene('05noz', 2.0, clip_scene(c_noz, label('Vacuum nozzle in', 'working along the run'), extra=ctag), [c_noz]),
      Scene('06run', 2.0, clip_scene(c_run, label('Run by run', 'checked on camera'), extra=ctag), [c_run]),
      Scene('07so', 2.4, so, [c_card]),
      Scene('08more', 2.0, clip_scene(c_more, label('Every section', 'not just the easy bits'), extra=ctag), [c_more]),
      Scene('09top', 2.0, clip_scene(c_top, label('High-reach kit', 'up to the top floor')), [c_top]),
      Scene('10end', 2.0, clip_scene(c_end, label('Right to the end', 'of every run'), extra=ctag), [c_end]),
      Scene('11proof', 2.4, proof_card(c_end.frame(0) if False else pair(244)[1])), Scene('12cta', 4.6, cta_card('Free gutter quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02pole', 1.2), ('03cam', 1.2), ('04muck', 1.2), ('05noz', 1.2), ('06run', 1.2), ('07so', 1.6), ('08more', 1.2), ('09top', 1.2), ('10end', 1.2), ('11proof', 1.6), ('12cta', 3.0)], '/tmp/rZs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rZ'), sys.argv[2:] or None))
