from brand import *
V = D + 'vid/'
c_hook = Clip(V + 'v52.mp4', 0.3, 2.6, speed=.6, zoom=1.02, zoom_end=1.10)
c_moss = Clip(V + 'v66.mp4', 0.3, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_off = Clip(V + 'v38.mp4', 2.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_paul = Clip(V + 'v65.mp4', 1.4, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_line = Clip(V + 'v56.mp4', 7.6, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_card = Clip(V + 'v53.mp4', 3.0, 2.4, speed=.6, zoom=1.0, zoom_end=1.06)
c_gar = Clip(V + 'v51.mp4', 1.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_tower = Clip(V + 'v58.mp4', 1.2, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_big = Clip(V + 'v64.mp4', 1.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(118, 800, 78), 'DOES ROOF MOSS', 'bone')], [(serif(140, 500), 'come back?', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'SO WE', 'bone')], [(sans(110, 800, 78), 'TREAT IT.', 'bone')], [(serif(66, 600), 'so it grows back slower', 'gold')]], lh=1.0, shadow=1)

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .30)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 560, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)

SC = [Scene('01hook', 2.6, hook, [c_hook]),
      Scene('02moss', 2.2, clip_scene(c_moss, label('It can', 'if the roof is just washed and left')), [c_moss]),
      Scene('03off', 2.2, clip_scene(c_off, label('So first, it comes off', 'washed back off the tiles')), [c_off]),
      Scene('04paul', 2.2, clip_scene(c_paul, label('Row by row', 'right down to the gutter')), [c_paul]),
      Scene('05line', 2.2, clip_scene(c_line, label('See the line?', 'moss one side, clean the other')), [c_line]),
      Scene('06so', 2.4, so, [c_card]),
      Scene('07gar', 2.2, clip_scene(c_gar, label('Garage roofs', 'same two steps')), [c_gar]),
      Scene('08tower', 2.2, clip_scene(c_tower, label('Bungalows', 'tower up for safe access')), [c_tower]),
      Scene('09big', 2.2, clip_scene(c_big, label('Two storey homes', 'same method, every time')), [c_big]),
      Scene('10proof', 2.4, proof_card(c_card.frame(0).convert('RGB'))), Scene('11cta', 5.2, cta_card('Free roof quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02moss', 1.2), ('03off', 1.2), ('04paul', 1.2), ('05line', 1.2), ('06so', 1.6), ('07gar', 1.2), ('08tower', 1.2), ('09big', 1.2), ('10proof', 1.6), ('11cta', 3.0), ('11cta', 4.6)], '/tmp/rQs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rQ'), sys.argv[2:] or None))
