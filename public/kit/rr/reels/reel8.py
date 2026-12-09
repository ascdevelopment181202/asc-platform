from brand import *
V = D + 'vid/'
c_hook = Clip(V + 'v36.mp4', 3.2, 2.6, speed=.6, zoom=1.02, zoom_end=1.10)
c_gar = Clip(V + 'v29.mp4', 2.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_gar2 = Clip(V + 'v37.mp4', 8.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_gar3 = Clip(V + 'v51.mp4', 6.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_shed = Clip(V + 'v34.mp4', 2.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_next = Clip(V + 'v58.mp4', 0.5, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_roof = Clip(V + 'v59.mp4', 6.0, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)
c_last = Clip(V + 'v32.mp4', 1.0, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)
c_line = Clip(V + 'v29.mp4', 14.0, 2.6, speed=.8, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(124, 800, 78), 'A DAY ON', 'bone')], [(serif(150, 500), 'the roofs.', 'gold')]], lh=.98)
T_END = text([[(sans(110, 800, 78), 'SAME TEAM.', 'bone')], [(sans(110, 800, 78), 'EVERY JOB.', 'bone')], [(serif(64, 600), 'director-led, £5m insured', 'gold')]], lh=1.0, shadow=1)

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .36)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 560, p, dy)
    return fr
def end(t, d):
    fr = c_line.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_END, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)

SC = [Scene('01hook', 2.6, hook, [c_hook]),
      Scene('02gar', 2.0, clip_scene(c_gar, label('First job', 'a mossy garage roof')), [c_gar]),
      Scene('03gar2', 2.0, clip_scene(c_gar2, label('Washed from the ladder', 'ridge down to gutter')), [c_gar2]),
      Scene('04gar3', 2.0, clip_scene(c_gar3, label('Tile by tile', 'until it is clean')), [c_gar3]),
      Scene('05shed', 2.0, clip_scene(c_shed, label('Then the shed', 'while we are there')), [c_shed]),
      Scene('06next', 2.0, clip_scene(c_next, label('Next house', 'scaffold up, roof next')), [c_next]),
      Scene('07roof', 2.4, clip_scene(c_roof, label('Up on the roof', 'working top down')), [c_roof]),
      Scene('08last', 2.4, clip_scene(c_last, label('Every row done', 'properly, no rushing')), [c_last]),
      Scene('09end', 2.6, end, [c_line]),
      Scene('10proof', 2.0, proof_card(pair(117)[1])), Scene('11cta', 6.0, cta_card('Free quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.2), ('02gar', 1.2), ('03gar2', 1.2), ('04gar3', 1.2), ('05shed', 1.2), ('06next', 1.2), ('07roof', 1.2), ('08last', 1.2), ('09end', 1.4), ('10proof', 1.6), ('11cta', 3.0), ('11cta', 5.0)], '/tmp/r8s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r8'), sys.argv[2:] or None))
