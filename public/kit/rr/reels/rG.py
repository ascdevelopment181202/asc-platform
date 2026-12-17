from brand import *
B = D + 'big/'
c_hook = Clip(B + 'v10.mov', 61.7, 3.0, speed=.6, zoom=1.02, zoom_end=1.10)
c_head = Clip(B + 'v10.mov', 9.3, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_lift = Clip(B + 'v10.mov', 13.1, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_rows = Clip(B + 'v10.mov', 20.5, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_grnd = Clip(B + 'v10.mov', 37.4, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_card = Clip(B + 'v10.mov', 56.0, 2.6, speed=.6, zoom=1.0, zoom_end=1.06)
c_spray = Clip(B + 'v10.mov', 66.6, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_deb = Clip(B + 'v10.mov', 72.8, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_edge = Clip(B + 'v10.mov', 76.5, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(118, 800, 78), 'PORCH ROOF,', 'bone')], [(serif(140, 500), 'from the ground.', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'THEN WE', 'bone')], [(sans(110, 800, 78), 'TREAT IT.', 'bone')], [(serif(66, 600), 'so the moss grows back slower', 'gold')]], lh=1.0, shadow=1)

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .30)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 560, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)

SC = [Scene('01hook', 3.0, hook, [c_hook]),
      Scene('02head', 2.0, clip_scene(c_head, label('Rotary head on a pole', 'spinning over the tiles')), [c_head]),
      Scene('03lift', 2.0, clip_scene(c_lift, label('The grime lifts', 'without anyone on the roof')), [c_lift]),
      Scene('04rows', 2.0, clip_scene(c_rows, label('Row by row', 'across the whole porch')), [c_rows]),
      Scene('05grnd', 2.0, clip_scene(c_grnd, label('All from the ground', 'no weight on the tiles')), [c_grnd]),
      Scene('06spray', 2.0, clip_scene(c_spray, label('Water does the work', 'no scraping, no foot traffic')), [c_spray]),
      Scene('07deb', 2.0, clip_scene(c_deb, label('Moss flies clear', 'off the tiles and away')), [c_deb]),
      Scene('08edge', 2.0, clip_scene(c_edge, label('Down to the gutter line', 'working along the edge')), [c_edge]),
      Scene('09so', 2.6, so, [c_card]),
      Scene('10proof', 2.4, proof_card(c_rows.frame(0).convert('RGB'))), Scene('11cta', 6.0, cta_card('Free roof quotes'))]
c_rows.close()

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 2.0), ('02head', 1.2), ('03lift', 1.2), ('04rows', 1.2), ('05grnd', 1.2), ('06spray', 1.2), ('07deb', 1.2), ('08edge', 1.2), ('09so', 1.6), ('10proof', 1.6), ('11cta', 3.0), ('11cta', 5.5)], '/tmp/rGs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rG'), sys.argv[2:] or None))
