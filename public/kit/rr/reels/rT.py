from brand import *
V = D + 'vid/'
c_hook = Clip(V + 'v42.mp4', 0.3, 2.4, speed=.6, zoom=1.02, zoom_end=1.10)
c_tower = Clip(V + 'v41.mp4', 1.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_head = Clip(V + 'v42.mp4', 5.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_steam = Clip(V + 'v40.mp4', 3.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_edge = Clip(V + 'v47.mp4', 2.5, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_along = Clip(V + 'v40.mp4', 12.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_big = Clip(V + 'v55.mp4', 2.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_drone = Clip(V + 'v49.mp4', 9.0, 2.2, speed=1.0, fx=.75, zoom=1.0, zoom_end=1.06)
c_card = Clip(V + 'v48.mp4', 4.0, 2.6, speed=.6, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(118, 800, 78), 'ROOF MOSS?', 'bone')], [(serif(140, 500), 'watch it lift.', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'THEN WE', 'bone')], [(sans(110, 800, 78), 'TREAT IT.', 'bone')], [(serif(66, 600), 'so the moss grows back slower', 'gold')]], lh=1.0, shadow=1)
TAG_DRONE = stamp_tag('DRONE FOOTAGE')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .40)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 560, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .58)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)
def dtag(fr, t, d): put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')

SC = [Scene('01hook', 2.4, hook, [c_hook]),
      Scene('02tower', 2.2, clip_scene(c_tower, label('Tower up', 'safe access to the roof')), [c_tower]),
      Scene('03head', 2.2, clip_scene(c_head, label('Thick moss', 'right across the tiles')), [c_head]),
      Scene('04steam', 2.2, clip_scene(c_steam, label('Hot water and steam', 'lifting it off the tiles'), dim=.3), [c_steam]),
      Scene('05edge', 2.2, clip_scene(c_edge, label('Worked from the tower', 'section by section')), [c_edge]),
      Scene('06along', 2.2, clip_scene(c_along, label('Along every row', 'down to the gutter line')), [c_along]),
      Scene('07big', 2.2, clip_scene(c_big, label('Bigger roofs', 'full scaffold, same method')), [c_big]),
      Scene('08drone', 2.2, clip_scene(c_drone, label('Seen from above', 'an earlier roof job'), extra=dtag), [c_drone]),
      Scene('09so', 2.6, so, [c_card]),
      Scene('10proof', 2.2, proof_card(c_big.frame(1.0).convert('RGB'))), Scene('11cta', 5.4, cta_card('Free roof quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02tower', 1.2), ('03head', 1.2), ('04steam', 1.2), ('05edge', 1.2), ('06along', 1.2), ('07big', 1.2), ('08drone', 1.2), ('09so', 1.6), ('10proof', 1.6), ('11cta', 3.0), ('11cta', 5.0)], '/tmp/rTs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rT'), sys.argv[2:] or None))
