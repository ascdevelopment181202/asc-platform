from brand import *
B = D + 'big/'; V = D + 'vid/'
c_hook = Clip(B + 'v23.mov', 1.0, 2.0, speed=.7, zoom=1.04, zoom_end=1.12)
c_drone = Clip(V + 'v33.mp4', 0.0, 4.0, speed=1.0, framed=True)
c_tower = Clip(V + 'v48.mp4', 1.5, 2.0, speed=1.0, zoom=1.0, zoom_end=1.06)
c_brush = Clip(B + 'v18.mov', 8.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_shed = Clip(B + 'v90.mov', 12.0, 2.0, speed=.8, zoom=1.0, zoom_end=1.06)
c_after = Clip(B + 'v80.mov', 5.5, 2.0, speed=.9, zoom=1.02, zoom_end=1.08)

T_HOOK = text([[(sans(124, 800, 78), 'IS YOUR ROOF', 'bone')], [(serif(150, 500), 'turning green?', 'gold')]], lh=.98)
T_HALF = text([[(sans(124, 800, 78), 'HALF DONE.', 'bone')], [(serif(64, 600), 'the darker tiles are already clean', 'gold')]], lh=1.05, shadow=1)
T_ABOVE = text([[(sans(44, 700, 100), 'SEEN FROM ABOVE', 'gold')]], track=8, shadow=.5)
TAG = stamp_tag('DRONE FOOTAGE')

def hook(t, d):
    fr = c_hook.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, .3)
    p, dy = rise(t, .1, .5, 70); put(fr, T_HOOK, W / 2, 900, p, dy)
    return fr

def drone(t, d):
    im = c_drone.frame(t)  # 1080x608
    bg = im.resize((54, 96), Image.BILINEAR).resize((W, H), Image.BICUBIC)
    fr = ImageEnhance.Brightness(bg).enhance(.35).convert('RGBA')
    s = 1.0 + .05 * (t / d)
    fg = im.resize((int(W * s), int(im.height * s)), Image.BICUBIC).crop((int((W * s - W) / 2), 0, int((W * s - W) / 2) + W, int(im.height * s)))
    y0 = 560
    fr.alpha_composite(fg.convert('RGBA'), (0, y0))
    dr = ImageDraw.Draw(fr); dr.rectangle([0, y0 - 4, W, y0 - 1], fill=GOLD + (255,)); dr.rectangle([0, y0 + fg.height, W, y0 + fg.height + 3], fill=GOLD + (255,))
    put(fr, TAG, 40, y0 + 52, 1, 0, 1, 'l')
    p, dy = rise(t, .1, .45, 30); put(fr, T_ABOVE, W / 2, 420, p, dy)
    p, dy = rise(t, .5, .5, 50); put(fr, T_HALF, W / 2, y0 + fg.height + 190, p, dy)
    return flash(fr, t, .12, .6)

def stacked(B_, A_, lab):
    band = 150; hb = (H - band) // 2
    def crop_half(img, z):
        f = kb(img, z, .5, .45); return f.crop((0, (H - hb) // 2, W, (H - hb) // 2 + hb))
    def fn(t, d):
        fr = Image.new('RGBA', (W, H), (8, 8, 7, 255))
        top = crop_half(B_, 1.05 + .04 * t / d); fr.paste(top, (0, 0))
        dr = ImageDraw.Draw(fr)
        dr.rectangle([0, hb, W, hb + 3], fill=GOLD + (255,))
        p = eexp((t - .45) / .55)
        if p > 0:
            bot = crop_half(A_, 1.08 - .03 * p + .04 * t / d)
            y = int(H - (H - hb - band) * p)
            fr.paste(bot, (0, y))
            dr.rectangle([0, y - 3, W, y], fill=GOLD + (255,))
        put(fr, P_BEFORE, 56, 300, 1, 0, 1, 'l')
        if p > .6: put(fr, P_AFTER, 56, hb + band + 70, min(1, (p - .6) / .4), 0, 1, 'l')
        put(fr, lab, W / 2, hb + band / 2, ease(t / .4), 0, .8)
        return flash(fr, t, .12, .5)
    return fn

def lab_s(main, sub): return label(main, sub)

i23, i25, i26, i27 = [photo(D + f'ph/i{n}.jpg', 1.08) for n in (23, 25, 26, 27)]
b124, a124 = pair(124); b243, a243 = pair(243, 'bottom')

SC = [Scene('01hook', 2.0, hook, [c_hook]),
      Scene('02drone', 4.0, drone, [c_drone]),
      Scene('03tower', 2.0, clip_scene(c_tower, label('Safe access', 'every roof worked from a tower')), [c_tower]),
      Scene('04brush', 2.0, clip_scene(c_brush, label('Moss removed', 'by hand and brush')), [c_brush]),
      Scene('05shed', 2.0, clip_scene(c_shed, label('Even the shed', 'no roof too small')), [c_shed]),
      Scene('06st1', 2.0, stacked(i23, i25, label('Porch roof', None)), counter=counter(1, 4)),
      Scene('07st2', 2.0, stacked(i26, i27, label('Porch canopy', None)), counter=counter(2, 4)),
      Scene('08w124', 2.0, wipe_scene(b124, a124, label('Tiled roof', 'moss gone, colour back')), counter=counter(3, 4)),
      Scene('09w243', 2.0, wipe_scene(b243, a243, label('Roof & gutter', 'cleared in one visit')), counter=counter(4, 4)),
      Scene('10after', 2.0, clip_scene(c_after, label('Done properly.', 'and photo proof of every job')), [c_after]),
      Scene('11proof', 2.0, proof_card(a124)),
      Scene('12cta', 4.0, cta_card('Free roof quotes'))]

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        stills(SC, [('01hook', 1.2), ('02drone', 2.5), ('03tower', 1.2), ('04brush', 1.2), ('05shed', 1.2), ('06st1', 1.5), ('07st2', 1.5), ('08w124', 1.6), ('09w243', .8), ('10after', 1.3), ('11proof', 1.6), ('12cta', 3.0)], '/tmp/r2s.jpg')
    else:
        print(render(SC, os.path.join(os.environ.get('RR_OUT', '/tmp/rr/out'), 'r2'), sys.argv[2:] or None))
