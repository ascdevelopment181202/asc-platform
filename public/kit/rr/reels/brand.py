from engine import *

def pair(n, labels='none', split=None):
    """split a side-by-side before/after composite into two cover images"""
    im = Image.open(D + f'ba/{n}.jpg').convert('RGB'); w, h = im.size
    m = split or w // 2
    y0, y1 = 0, h
    if labels == 'top': y0 = 78
    if labels == 'bottom': y1 = h - 82
    gap = 4
    b = im.crop((0, y0, m - gap, y1)); a = im.crop((m + gap, y0, w, y1))
    return cover(b, 1.10), cover(a, 1.10)

def photo(path, scale=1.10): return cover(Image.open(path), scale)

P_BEFORE = pill('BEFORE', 30, 'ink'); P_AFTER = pill('AFTER', 30, 'gold')

def counter(i, n):
    return text([[(sans(30, 700, 100), f'{i:02d}', 'gold'), (sans(30, 500, 100), f'  /  {n:02d}', 'mist')]], shadow=.6)

def label(main, sub=None):
    rows = [[(sans(80, 800, 80), main.upper(), 'bone')]]
    if sub: rows.append([(serif(60, 600), sub, 'gold')])
    return text(rows, lh=1.08, shadow=1.0)

def wipe_scene(B, A, lab, ws=.42, we=1.12, cy=.5, z0=1.06):
    def fn(t, d):
        x = W * eio((t - ws) / (we - ws))
        z = z0 + .05 * (t / d)
        fr = wipe(A, B, x, z, punch(t, .3, .05) * z if x < W else z, cy)
        # pills
        if x < 56 + P_BEFORE.width: put(fr, P_BEFORE, 56, 300, 1, 0, 1, 'l')
        if x > 56 + P_AFTER.width + 8:
            p, dy = rise(t, we - .12, .3, 16); put(fr, P_AFTER, 56, 300, p, dy, 1, 'l')
        p, dy = rise(t, .05, .4, 40); put(fr, lab, W / 2, 1330, p, dy)
        return fr
    return fn

RC = os.environ.get('RR_REVIEWS', '30')
def proof_card(bg):
    BG = ImageEnhance.Brightness(kb(bg, 1.0).filter(ImageFilter.GaussianBlur(22))).enhance(.24)
    big = text([[(serif(250, 500, False), '5.0', 'gold')]], shadow=.5)
    st = stars(54, 18)
    l1 = text([[(sans(44, 700, 90), 'ON GOOGLE  ·  ' + RC + ' REVIEWS', 'bone')]], track=3)
    l2 = text([[(serif(52, 500), 'every one of them five stars', 'mist')]])
    def fn(t, d):
        fr = BG.copy().convert('RGBA')
        p, dy = rise(t, .05, .5, 70); put(fr, big, W / 2, 700, p, dy)
        p, dy = rise(t, .25, .45, 40); put(fr, st, W / 2, 900, p, dy)
        lw = int(520 * ease((t - .4) / .6))
        if lw > 0: ImageDraw.Draw(fr).rectangle([W / 2 - lw / 2, 985, W / 2 + lw / 2, 988], fill=GOLD + (255,))
        p, dy = rise(t, .5, .45, 30); put(fr, l1, W / 2, 1060, p, dy)
        p, dy = rise(t, .7, .45, 30); put(fr, l2, W / 2, 1150, p, dy)
        return fr
    return fn

def cta_card(headline='Free quotes'):
    E = emblem(560)
    name = text([[(serif(104, 600, False), 'Refresh Revive', 'bone')]], shadow=.3)
    sub = text([[(sans(30, 700, 100), 'EXTERIOR CLEANING', 'gold')]], track=9, shadow=0)
    hl = pill(headline.upper(), 40, 'gold', 30, 17, 6)
    ph = text([[(sans(104, 800, 80), '07549 064190', 'bone')]], shadow=.3)
    web = text([[(sans(38, 600, 100), 'refreshrevivecleaning.co.uk', 'mist')]], shadow=0)
    area = text([[(serif(50, 500), 'Bolton & the North West', 'gold')]], shadow=0)
    def fn(t, d):
        fr = Image.new('RGBA', (W, H), (8, 8, 7, 255))
        p = ease(t / .9); sz = int(560 * (.9 + .1 * p))
        Ei = E.resize((sz, sz), Image.BICUBIC)
        screen(fr, Ei, (W - sz) // 2, 230 + (560 - sz) // 2, p)
        p2, dy = rise(t, .35, .5, 40); put(fr, name, W / 2, 880, p2, dy)
        p3, dy = rise(t, .5, .5, 30); put(fr, sub, W / 2, 965, p3, dy)
        lw = int(620 * ease((t - .55) / .6))
        if lw > 0: ImageDraw.Draw(fr).rectangle([W / 2 - lw / 2, 1020, W / 2 + lw / 2, 1022], fill=GOLD + (255,))
        p4, dy = rise(t, .75, .45, 40); put(fr, hl, W / 2, 1110, p4, dy)
        p5, dy = rise(t, .95, .5, 40); put(fr, ph, W / 2, 1235, p5, dy)
        p6, dy = rise(t, 1.15, .5, 24); put(fr, web, W / 2, 1335, p6, dy)
        p7, dy = rise(t, 1.3, .5, 24); put(fr, area, W / 2, 1405, p7, dy)
        return fr
    return fn

def clip_scene(clip, lab=None, lab_y=1330, t_lab=.1, flash_in=True, dim=0.0, extra=None):
    def fn(t, d):
        fr = clip.frame(t).convert('RGBA'); fr.alpha_composite(vignette()); shade(fr, dim)
        if lab is not None:
            p, dy = rise(t, t_lab, .45, 50); put(fr, lab, W / 2, lab_y, p, dy)
        if extra: extra(fr, t, d)
        return flash(fr, t, .12, .6) if flash_in else fr
    return fn

def stamp_tag(s):
    f = sans(26, 700, 100); tr = 4
    tw = int(sum(f.getlength(c) + tr for c in s)); cap = f.getbbox('H')
    im = Image.new('RGBA', (tw + 70, cap[3] - cap[1] + 28), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, im.width - 1, im.height - 1], 4, fill=(10, 10, 9, 190))
    d.ellipse([18, im.height / 2 - 7, 32, im.height / 2 + 7], fill=(226, 72, 61, 255))
    x = 46
    for c in s: d.text((x, 14 - cap[1]), c, font=f, fill=BONE); x += f.getlength(c) + tr
    return im
