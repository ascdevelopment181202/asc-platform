from brand import *
B = D + 'big/'
c_hook = Clip(B + 'v6.mov', 36.8, 2.4, speed=.6, zoom=1.02, zoom_end=1.10)
c_leaf = Clip(B + 'v8.mov', 1.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_moss = Clip(B + 'v8.mov', 69.7, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_pack = Clip(B + 'v5.mov', 17.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_grass = Clip(B + 'v6.mov', 50.7, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_card = Clip(B + 'v6.mov', 60.0, 2.4, speed=.6, zoom=1.0, zoom_end=1.06)
c_out = Clip(B + 'v6.mov', 85.5, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_out2 = Clip(B + 'v6.mov', 90.5, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_run = Clip(B + 'v8.mov', 23.9, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_clear = Clip(B + 'v5.mov', 39.6, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(118, 800, 78), 'WHAT BLOCKS', 'bone')], [(serif(140, 500), 'a gutter?', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'SO WE', 'bone')], [(sans(110, 800, 78), 'VACUUM IT OUT.', 'bone')], [(serif(66, 600), 'high-reach, with a camera on the pole', 'gold')]], lh=1.0, shadow=1)
TAG_CAM = stamp_tag('GUTTER CAMERA')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .45)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .55)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)
def ctag(fr, t, d): put(fr, TAG_CAM, 56, 300, 1, 0, 1, 'l')

SC = [Scene('01hook', 2.4, hook, [c_hook]),
      Scene('02leaf', 2.0, clip_scene(c_leaf, label('Leaves blow in', 'and settle along the bottom'), extra=ctag), [c_leaf]),
      Scene('03moss', 2.0, clip_scene(c_moss, label('Moss washes down', 'off the tiles above'), extra=ctag), [c_moss]),
      Scene('04pack', 2.0, clip_scene(c_pack, label('It all packs down', 'and the water backs up'), extra=ctag), [c_pack]),
      Scene('05grass', 2.0, clip_scene(c_grass, label('Then grass takes root', 'a garden at gutter height'), extra=ctag), [c_grass]),
      Scene('06so', 2.4, so, [c_card]),
      Scene('07out', 2.0, clip_scene(c_out, label('Out it comes', 'grass and all'), extra=ctag), [c_out]),
      Scene('08out2', 2.0, clip_scene(c_out2, label('Lifted clear', 'all from the ground'), extra=ctag), [c_out2]),
      Scene('09run', 2.0, clip_scene(c_run, label('Every run checked', 'on camera, as we go'), extra=ctag), [c_run]),
      Scene('10clear', 2.0, clip_scene(c_clear, label('Nothing hidden', 'you get the footage'), extra=ctag), [c_clear]),
      Scene('11proof', 2.4, proof_card(c_grass.frame(0).convert('RGB'))), Scene('12cta', 4.8, cta_card('Free gutter quotes'))]
c_grass.close()

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02leaf', 1.2), ('03moss', 1.2), ('04pack', 1.2), ('05grass', 1.2), ('06so', 1.6), ('07out', 1.2), ('08out2', 1.2), ('09run', 1.2), ('10clear', 1.2), ('11proof', 1.6), ('12cta', 3.0)], '/tmp/rFs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rF'), sys.argv[2:] or None))
