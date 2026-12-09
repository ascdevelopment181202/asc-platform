from brand import *
V = D + 'vid/'
c_hook = Clip(V + 'v52.mp4', 0.5, 2.4, speed=.6, zoom=1.02, zoom_end=1.10)
c_scaf = Clip(V + 'v30.mp4', 1.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_scrape = Clip(V + 'v65.mp4', 1.2, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_wash = Clip(V + 'v38.mp4', 4.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_card = Clip(V + 'v66.mp4', 2.0, 2.4, speed=.6, zoom=1.0, zoom_end=1.06)
c_rows = Clip(V + 'v53.mp4', 2.6, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_line = Clip(V + 'v56.mp4', 3.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_top = Clip(V + 'v64.mp4', 2.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_big = Clip(V + 'v59.mp4', 3.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_scaf2 = Clip(V + 'v43.mp4', 4.0, 2.4, speed=.8, zoom=1.0, zoom_end=1.06)

T_HOOK = text([[(sans(118, 800, 78), 'WHAT HAPPENS', 'bone')], [(serif(140, 500), 'at a roof clean?', 'gold')]], lh=.98)
T_SO = text([[(sans(110, 800, 78), 'THEN WE', 'bone')], [(sans(110, 800, 78), 'TREAT IT.', 'bone')], [(serif(66, 600), 'so the moss grows back slower', 'gold')]], lh=1.0, shadow=1)

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .36)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr
def so(t, d):
    fr = c_card.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .5)
    p, dy = rise(t, .05, .5, 70); put(fr, T_SO, W / 2, 900, p, dy)
    return flash(fr, t, .12, .6)

SC = [Scene('01hook', 2.4, hook, [c_hook]),
      Scene('02scaf', 2.0, clip_scene(c_scaf, label('Scaffold up first', 'safe access to every tile')), [c_scaf]),
      Scene('03scaf2', 2.4, clip_scene(c_scaf2, label('Ready to start', 'kit up, roof prepped')), [c_scaf2]),
      Scene('04scrape', 2.0, clip_scene(c_scrape, label('Thick moss off', 'scraped back by hand')), [c_scrape]),
      Scene('05wash', 2.0, clip_scene(c_wash, label('Then washed down', 'the grime comes away')), [c_wash]),
      Scene('06rows', 2.0, clip_scene(c_rows, label('Row by row', 'working along the roof')), [c_rows]),
      Scene('07line', 2.0, clip_scene(c_line, label('Down to the gutter line', 'nothing left behind')), [c_line]),
      Scene('08top', 2.0, clip_scene(c_top, label('Bigger roofs too', 'same method, every time')), [c_top]),
      Scene('09big', 2.0, clip_scene(c_big, label('Top to bottom', 'no shortcuts')), [c_big]),
      Scene('10so', 2.4, so, [c_card]),
      Scene('11proof', 2.4, proof_card(c_top.frame(1.0).convert('RGB'))), Scene('12cta', 4.4, cta_card('Free roof quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.6), ('02scaf', 1.2), ('03scaf2', 1.2), ('04scrape', 1.2), ('05wash', 1.2), ('06rows', 1.2), ('07line', 1.2), ('08top', 1.2), ('09big', 1.2), ('10so', 1.6), ('11proof', 1.6), ('12cta', 3.0)], '/tmp/r7s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r7'), sys.argv[2:] or None))
