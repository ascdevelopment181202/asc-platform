from brand import *
B = D + 'big/'; V = D + 'vid/'; B2 = D + 'big2/'
c_hook = Clip(V + 'v76.mp4', 0.5, 2.0, speed=.6, zoom=1.02, zoom_end=1.10)
c_kit = Clip(V + 'v77.mp4', 0.2, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_gear = Clip(V + 'v79.mp4', 0.2, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_pole = Clip(B + 'v13.mov', 20.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_gut = Clip(V + 'v81.mp4', 22.0, 2.0, speed=1.0, zoom=1.0, zoom_end=1.06)
c_scaf = Clip(V + 'v48.mp4', 2.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_roof = Clip(V + 'v55.mp4', 1.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_drone = Clip(V + 'v45.mp4', 6.0, 2.0, speed=1.0, fx=.5, zoom=1.0, zoom_end=1.06)
c_shed = Clip(V + 'v54.mp4', 8.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_line = Clip(B2 + 'v84.mov', 18.0, 2.0, speed=.8, fx=.5, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(124, 800, 78), 'A DAY ON', 'bone')], [(serif(150, 500), 'the tools.', 'gold')]], lh=.98)
T_END = text([[(sans(110, 800, 78), 'SAME TEAM.', 'bone')], [(sans(110, 800, 78), 'EVERY JOB.', 'bone')], [(serif(64, 600), 'director-led, £5m insured', 'gold')]], lh=1.0, shadow=1)
TAG_DRONE = stamp_tag('DRONE FOOTAGE')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .34)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr
def drone_tag(fr, t, d): put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')
def end(t, d):
    fr = c_line.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_END, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)

SC = [Scene('01hook', 2.0, hook, [c_hook]),
      Scene('02kit', 2.0, clip_scene(c_kit, label('Van loaded', 'everything for the day on board')), [c_kit]),
      Scene('03gear', 2.0, clip_scene(c_gear, label('Set up for every job', 'washer, vacuum, the lot')), [c_gear]),
      Scene('04pole', 2.0, clip_scene(c_pole, label('Gutters first', 'high-reach, from the ground')), [c_pole]),
      Scene('05gut', 2.0, clip_scene(c_gut, label('Every run cleared', 'and filmed so you see it')), [c_gut]),
      Scene('06scaf', 2.0, clip_scene(c_scaf, label('Then a roof', 'scaffold up, done properly')), [c_scaf]),
      Scene('07roof', 2.0, clip_scene(c_roof, label('Moss off, tile by tile', 'no shortcuts')), [c_roof]),
      Scene('08drone', 2.0, clip_scene(c_drone, label('Halfway, from above', 'the clean side says it all'), extra=drone_tag), [c_drone]),
      Scene('09shed', 2.0, clip_scene(c_shed, label('Then the shed', 'because why not')), [c_shed]),
      Scene('10end', 2.0, end, [c_line]),
      Scene('11proof', 2.0, proof_card(pair(243, 'bottom')[1])), Scene('12cta', 6.0, cta_card('Free quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.2), ('02kit', 1.2), ('03gear', 1.2), ('04pole', 1.2), ('05gut', 1.2), ('06scaf', 1.2), ('07roof', 1.2), ('08drone', 1.2), ('09shed', 1.2), ('10end', 1.4), ('11proof', 1.6), ('12cta', 3.0)], '/tmp/r6s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r6'), sys.argv[2:] or None))
