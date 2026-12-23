from brand import *
V = D + 'vid/'
c_hook = Clip(V + 'v32.mp4', 0.5, 2.8, speed=.6, zoom=1.02, zoom_end=1.10)
c_q1 = Clip(V + 'v36.mp4', 0.4, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)
c_q2 = Clip(V + 'v29.mp4', 8.0, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)
c_q3 = Clip(V + 'v39.mp4', 2.3, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)
c_q4 = Clip(V + 'v34.mp4', 6.5, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)
c_q5 = Clip(V + 'v37.mp4', 4.0, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)
c_card = Clip(V + 'v43.mp4', 6.0, 2.8, speed=.6, zoom=1.0, zoom_end=1.06)
c_q6 = Clip(V + 'v30.mp4', 3.0, 2.4, speed=.8, fx=.35, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(118, 800, 78), "DON'T TAKE", 'bone')], [(serif(140, 500), 'our word for it.', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'REAL WORDS.', 'bone')], [(sans(110, 800, 78), 'REAL JOBS.', 'bone')], [(serif(66, 600), 'every quote from a Google review', 'gold')]], lh=1.0, shadow=1)

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .30)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 520, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)
def q(main, who): return label('\u201c' + main + '\u201d', who + ', Google review')

SC = [Scene('01hook', 2.8, hook, [c_hook]),
      Scene('02q1', 2.4, clip_scene(c_q1, q('Professional equipment', 'Karen B.')), [c_q1]),
      Scene('03q2', 2.4, clip_scene(c_q2, q('An exceptional job', 'Sean S.')), [c_q2]),
      Scene('04q3', 2.4, clip_scene(c_q3, q('No messing around', 'Z A.')), [c_q3]),
      Scene('05q4', 2.4, clip_scene(c_q4, q('Very professional', 'Natalie T.')), [c_q4]),
      Scene('06q5', 2.4, clip_scene(c_q5, q('Would recommend to all', 'Wesley W.')), [c_q5]),
      Scene('07so', 2.8, so, [c_card]),
      Scene('08q6', 2.4, clip_scene(c_q6, q('Will definitely use again', 'Joan P.'), dim=.22), [c_q6]),
      Scene('09proof', 2.8, proof_card(c_q1.frame(0).convert('RGB'))), Scene('10cta', 5.2, cta_card('Free quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02q1', 1.2), ('03q2', 1.2), ('04q3', 1.2), ('05q4', 1.2), ('06q5', 1.2), ('07so', 1.6), ('08q6', 0.2), ('08q6', 1.8), ('09proof', 1.6), ('10cta', 3.0), ('10cta', 5.0)], '/tmp/rRs.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'rR'), sys.argv[2:] or None))
