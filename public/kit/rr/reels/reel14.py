from brand import *
V = D + 'vid/'
c_hook = Clip(V + 'v49.mp4', 9.0, 2.4, speed=.6, zoom=1.02, zoom_end=1.10)
c_scaf = Clip(V + 'v41.mp4', 1.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_wash = Clip(V + 'v47.mp4', 2.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_rinse = Clip(V + 'v48.mp4', 3.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_rows = Clip(V + 'v40.mp4', 6.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_gut = Clip(V + 'v42.mp4', 3.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_drone = Clip(V + 'v33.mp4', 8.0, 2.0, speed=1.0, fx=.5, zoom=1.0, zoom_end=1.06)
c_drone2 = Clip(V + 'v45.mp4', 4.0, 2.0, speed=1.0, fx=.5, zoom=1.0, zoom_end=1.06)
c_card = Clip(V + 'v49.mp4', 16.0, 2.4, speed=.6, fx=.5, zoom=1.0, zoom_end=1.06)
c_big = Clip(V + 'v55.mp4', 1.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(118, 800, 78), 'WHY THE DRONE', 'bone')], [(serif(140, 500), 'goes up mid-job.', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'PROOF OF', 'bone')], [(sans(110, 800, 78), 'EVERY JOB.', 'bone')], [(serif(66, 600), 'photo and drone, before and after', 'gold')]], lh=1.0, shadow=1)
TAG_DRONE = stamp_tag('DRONE FOOTAGE')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .44)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .55)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)
def dtag(fr, t, d): put(fr, TAG_DRONE, 56, 300, 1, 0, 1, 'l')

SC = [Scene('01hook', 2.4, hook, [c_hook]),
      Scene('02scaf', 2.0, clip_scene(c_scaf, label('Scaffold up first', 'safe access to every tile'), dim=.28), [c_scaf]),
      Scene('03wash', 2.0, clip_scene(c_wash, label('Moss washed off', 'working from the scaffold'), dim=.28), [c_wash]),
      Scene('04rinse', 2.0, clip_scene(c_rinse, label('Rinsed down', 'the grime comes away'), dim=.28), [c_rinse]),
      Scene('05rows', 2.0, clip_scene(c_rows, label('Row by row', 'along the whole roof'), dim=.28), [c_rows]),
      Scene('06gut', 2.0, clip_scene(c_gut, label('Down to the gutter line', 'nothing left behind'), dim=.28), [c_gut]),
      Scene('07drone', 2.0, clip_scene(c_drone, label('Then the drone goes up', 'halfway through the job'), extra=dtag), [c_drone]),
      Scene('08drone2', 2.0, clip_scene(c_drone2, label('Done side, still to do', 'easy to check from above'), extra=dtag), [c_drone2]),
      Scene('09so', 2.4, so, [c_card]),
      Scene('10big', 2.0, clip_scene(c_big, label('Bigger roofs too', 'same method, start to finish'), dim=.28), [c_big]),
      Scene('11proof', 2.8, proof_card(c_drone2.frame(1.0).convert('RGB'))), Scene('12cta', 4.4, cta_card('Free roof quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02scaf', 1.2), ('03wash', 1.2), ('04rinse', 1.2), ('05rows', 1.2), ('06gut', 1.2), ('07drone', 1.2), ('08drone2', 1.2), ('09so', 1.6), ('10big', 1.2), ('11proof', 1.6), ('12cta', 3.0)], '/tmp/r14s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r14'), sys.argv[2:] or None))
