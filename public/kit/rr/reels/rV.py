from brand import *
import brand
V = D + 'vid/'
c_hook = Clip(V + 'v50.mp4', 0.5, 2.6, speed=.7, fx=.45, zoom=1.0, zoom_end=1.06)
c_job = Clip(V + 'v50.mp4', 5.0, 2.2, speed=.8, fx=.5, zoom=1.0, zoom_end=1.06)
c_tower = Clip(V + 'v50.mp4', 12.0, 2.2, speed=.8, fx=.55, zoom=1.0, zoom_end=1.06)
c_top = Clip(V + 'v59.mp4', 1.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_card = Clip(V + 'v57.mp4', 3.0, 2.6, speed=.7, fx=.35, zoom=1.0, zoom_end=1.06)
c_slope = Clip(V + 'v57.mp4', 10.0, 2.2, speed=.8, fx=.45, zoom=1.0, zoom_end=1.06)
c_ins = Clip(V + 'v59.mp4', 7.0, 2.2, speed=.8, zoom=1.0, zoom_end=1.06)
c_photo = Clip(V + 'v60.mp4', 8.0, 2.2, speed=.8, fx=.45, zoom=1.0, zoom_end=1.06)
c_area = Clip(V + 'v50.mp4', 16.5, 2.2, speed=.8, fx=.5, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(124, 800, 78), 'A ROOF CLEAN', 'bone')], [(serif(150, 500), 'from the drone.', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'EVERY ROOF', 'bone')], [(sans(110, 800, 78), 'WE CLEAN', 'bone')], [(serif(64, 600), 'is treated after, so moss grows back slower', 'gold')]], lh=1.0, shadow=1)
TAG_DRONE = stamp_tag('DRONE FOOTAGE')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .56)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, HOOK_Y, p, dy)
    put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .55)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')
    return flash(fr, t, .12, .6)
def dtag(fr, t, d): put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')
HOOK_Y = 900

PROOF_BG = photo(D + 'ba/roof-moss-after-724.webp')
SC = [Scene('01hook', 2.6, hook, [c_hook]),
      Scene('02job', 2.2, clip_scene(c_job, label('An earlier roof job', 'filmed on the drone'), extra=dtag), [c_job]),
      Scene('03tower', 2.2, clip_scene(c_tower, label('See the line?', 'clean on the right, not yet on the left'), extra=dtag), [c_tower]),
      Scene('04top', 2.2, clip_scene(c_top, label('Up at roof level', 'working from the tower')), [c_top]),
      Scene('05so', 2.6, so, [c_card]),
      Scene('06slope', 2.2, clip_scene(c_slope, label('Halfway, from above', 'one side done, then the rest'), extra=dtag), [c_slope]),
      Scene('07ins', 2.2, clip_scene(c_ins, label('£5m public liability', 'insured on every job')), [c_ins]),
      Scene('08photo', 2.2, clip_scene(c_photo, label('Every job photographed', 'so you see the finish'), extra=dtag), [c_photo]),
      Scene('09area', 2.2, clip_scene(c_area, label('Bolton and nearby', 'director-led, Paul on the jobs'), extra=dtag), [c_area]),
      Scene('10proof', 2.4, proof_card(PROOF_BG)), Scene('11cta', 5.0, cta_card('Free roof quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02job', 1.2), ('03tower', 1.2), ('04top', 1.2), ('05so', 1.6), ('06slope', 1.2), ('07ins', 1.2), ('08photo', 1.2), ('09area', 1.2), ('10proof', 1.6), ('11cta', 2.0), ('11cta', 4.0)], '/tmp/rVs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rV'), sys.argv[2:] or None))
