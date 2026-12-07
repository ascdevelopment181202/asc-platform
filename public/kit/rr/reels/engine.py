import os, sys, math, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance, ImageChops

W, H, FPS = 1080, 1920, 30
D = os.environ.get('RR_DATA', '/tmp/rr/data/')
FD = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts/')
GOLD = (201, 165, 90); GOLD2 = (232, 203, 140); INK = (15, 15, 14); BONE = (239, 235, 227); MIST = (207, 201, 189)

def sans(size, w=800, wd=80, it=False):
    f = ImageFont.truetype(FD + ('archivo-latin-wdth-italic.woff2' if it else 'archivo-latin-wdth-normal.woff2'), size)
    f.set_variation_by_axes([w, wd]); return f
def serif(size, w=500, it=True):
    return ImageFont.truetype(FD + f'cormorant-garamond-latin-{w}-{"italic" if it else "normal"}.woff2', size)

def ease(t): t = max(0, min(1, t)); return 1 - (1 - t) ** 3
def eio(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)
def eexp(t): t = max(0, min(1, t)); return 1 - 2 ** (-10 * t) if t < 1 else 1

def gold_fill(size):
    y = np.linspace(0, 1, size[1])[:, None, None]
    a = np.array(GOLD2)[None, None, :]; b = np.array(GOLD)[None, None, :]
    g = (a * (1 - y) + b * y) * np.ones((1, size[0], 1))
    return Image.fromarray(g.astype(np.uint8))

def text(lines, align='center', lh=1.0, shadow=.8, track=0):
    """lines: list of rows; each row a list of (font, str, 'bone'|'gold'|'mist') runs."""
    rows = []
    for row in lines:
        runs = []; x = 0; asc = 0; desc = 0
        for f, s, c in row:
            w = sum(f.getlength(ch) + track for ch in s) - (track if s else 0) if track else f.getlength(s)
            a, d_ = f.getmetrics(); runs.append((f, s, c, x, w)); x += w; asc = max(asc, a); desc = max(desc, d_)
        rows.append((runs, x, asc, desc))
    sizes = [max(r[0][0][0].size for _ in [0]) if r[0] else 0 for r in rows]
    lhs = [int(max(rr[0].size for rr in r[0]) * lh) for r in rows]
    tw = int(max(r[1] for r in rows)) + 60; th = sum(lhs) + 60
    mask = {'bone': Image.new('L', (tw, th)), 'gold': Image.new('L', (tw, th)), 'mist': Image.new('L', (tw, th))}
    dr = {k: ImageDraw.Draw(v) for k, v in mask.items()}
    y = 30
    for (runs, rw, asc, desc), lhp in zip(rows, lhs):
        x0 = 30 + ((tw - 60 - rw) / 2 if align == 'center' else 0)
        base = y + lhp * .5 + (asc - desc) * .5 * .78
        for f, s, c, x, w in runs:
            a, _ = f.getmetrics()
            if track:
                xx = x0 + x
                for ch in s: dr[c].text((xx, base - a), ch, font=f, fill=255); xx += f.getlength(ch) + track
            else:
                dr[c].text((x0 + x, base - a), s, font=f, fill=255)
        y += lhp
    out = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    allm = np.maximum.reduce([np.array(m) for m in mask.values()])
    if shadow:
        sh = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
        sh.putalpha(Image.fromarray(allm).filter(ImageFilter.GaussianBlur(16)).point(lambda v: int(v * shadow)))
        out = Image.alpha_composite(out, sh)
    for k, col in (('bone', BONE), ('mist', MIST)):
        L = Image.new('RGBA', (tw, th), col + (255,)); L.putalpha(mask[k]); out = Image.alpha_composite(out, L)
    g = gold_fill((tw, th)).convert('RGBA'); g.putalpha(mask['gold']); out = Image.alpha_composite(out, g)
    bb = Image.fromarray(allm).getbbox()
    if bb: out = out.crop((max(0, bb[0] - 30), max(0, bb[1] - 30), min(tw, bb[2] + 30), min(th, bb[3] + 30)))
    return out

def pill(s, size=30, kind='ink', padx=22, pady=13, track=5):
    f = sans(size, 800, 100)
    tw = int(sum(f.getlength(c) + track for c in s) - track); a, d_ = f.getmetrics()
    cap = f.getbbox('H'); ch = cap[3] - cap[1]
    w, h = tw + padx * 2, ch + pady * 2
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); m = Image.new('L', (w, h)); ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], 4, fill=255)
    if kind == 'gold':
        bg = gold_fill((w, h)).convert('RGBA'); bg.putalpha(m); im = bg; fg = INK
    else:
        bg = Image.new('RGBA', (w, h), (15, 15, 14, 215)); bg.putalpha(m.point(lambda v: int(v * .86))); im = bg; fg = BONE
    d = ImageDraw.Draw(im); x = padx
    for c in s: d.text((x, pady - cap[1]), c, font=f, fill=fg); x += f.getlength(c) + track
    return im

def put(fr, L, cx, cy, a=1.0, dy=0, sc=1.0, anchor='c'):
    if a <= 0.004: return
    if sc != 1: L = L.resize((max(1, int(L.width * sc)), max(1, int(L.height * sc))), Image.BICUBIC)
    if a < 1: L = L.copy(); L.putalpha(L.getchannel('A').point(lambda v: int(v * a)))
    x = cx - L.width / 2 if anchor == 'c' else cx
    fr.alpha_composite(L, (int(x), int(cy - L.height / 2 + dy)))

def rise(t, t0, dur=.45, dist=60):
    p = ease((t - t0) / dur); return p, (1 - p) * dist

def cover(img, scale=1.0, sharpen=True, sat=1.05, con=1.04, box=None):
    im = img.convert('RGB')
    if box: im = im.crop(box)
    tw, th = int(W * scale), int(H * scale)
    r = max(tw / im.width, th / im.height)
    im = im.resize((math.ceil(im.width * r), math.ceil(im.height * r)), Image.LANCZOS)
    l = (im.width - tw) // 2; t = (im.height - th) // 2
    im = im.crop((l, t, l + tw, t + th))
    if sharpen and r > 1.25: im = im.filter(ImageFilter.UnsharpMask(2.2, 80, 2))
    return ImageEnhance.Contrast(ImageEnhance.Color(im).enhance(sat)).enhance(con)

def kb(base, z=1.0, cx=.5, cy=.5):
    bw, bh = base.size; s = min(bw / W, bh / H)
    cw, ch = W * s / z, H * s / z
    l = (bw - cw) * cx; t = (bh - ch) * cy
    return base.resize((W, H), Image.BICUBIC, box=(l, t, l + cw, t + ch))

_V = None
def vignette():
    global _V
    if _V is None:
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        d = np.sqrt(((x - W / 2) / (W * .78)) ** 2 + ((y - H / 2) / (H * .72)) ** 2)
        a = np.clip((d - .55) * 1.05, 0, .5)
        a = np.maximum(a, np.clip((1 - y / (H * .2)) * .42, 0, .42))
        a = np.maximum(a, np.clip((y / H - .56) / .26 * .62, 0, .62))
        _V = Image.new('RGBA', (W, H), (0, 0, 0, 255)); _V.putalpha(Image.fromarray((a * 255).astype(np.uint8)))
    return _V

def shade(fr, a):
    if a > 0: fr.alpha_composite(Image.new('RGBA', (W, H), (0, 0, 0, int(255 * a))))
    return fr

def flash(fr, t, dur=.14, s=.75):
    if t < dur: fr.alpha_composite(Image.new('RGBA', (W, H), (255, 246, 228, int(255 * s * (1 - t / dur)))))
    return fr

def punch(t, d=.35, amt=.06): return 1 + amt * (1 - ease(t / d))

# ---------- brand marks ----------
_lg = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'logo.png')).convert('RGB')
EMBLEM = _lg.crop((60, 400, 1020, 1360))  # circle with glow, black bg
_EM = None
def emblem(size):
    global _EM
    if _EM is None:
        y, x = np.mgrid[0:EMBLEM.height, 0:EMBLEM.width].astype(np.float32)
        r = np.sqrt((x - EMBLEM.width / 2) ** 2 + (y - EMBLEM.height / 2) ** 2) / (EMBLEM.width / 2)
        m = np.clip((1.0 - r) / .16, 0, 1)[..., None]
        _EM = Image.fromarray((np.array(EMBLEM).astype(np.float32) * m).astype(np.uint8))
    return _EM.resize((size, size), Image.LANCZOS)

def stars(size=46, gap=16, col=None):
    n = 5; w = n * size + (n - 1) * gap
    im = Image.new('RGBA', (w + 20, size + 20), (0, 0, 0, 0)); m = Image.new('L', im.size); d = ImageDraw.Draw(m)
    for k in range(n):
        cx = 10 + k * (size + gap) + size / 2; cy = 10 + size / 2; R = size / 2; r = R * .42
        pts = [(cx + (R if j % 2 == 0 else r) * math.sin(j * math.pi / 5), cy - (R if j % 2 == 0 else r) * math.cos(j * math.pi / 5)) for j in range(10)]
        d.polygon(pts, fill=255)
    g = gold_fill(im.size).convert('RGBA'); g.putalpha(m); return g
def mark(size=88):
    e = _lg.crop((205, 610, 875, 1130)).resize((size, int(size * 520 / 670)), Image.LANCZOS)
    a = np.array(e.convert('L')).astype(np.float32); a = np.clip((a - 24) * 2.0, 0, 255)
    out = e.convert('RGBA'); out.putalpha(Image.fromarray(a.astype(np.uint8))); return out
MARK = mark(92)

def screen(fr, img, x, y, a=1.0):
    """screen-blend an RGB image (black bg) onto RGBA frame"""
    reg = fr.crop((x, y, x + img.width, y + img.height)).convert('RGB')
    s = ImageChops.screen(reg, img)
    if a < 1: s = Image.blend(reg, s, a)
    fr.paste(s, (x, y))

# ---------- video clips ----------
class Clip:
    """streams frames of a source segment, cover-cropped to 1080x1920. landscape sources centre-cropped with optional x focus."""
    def __init__(s, path, start, dur, speed=1.0, fx=.5, zoom=1.0, zoom_end=None, framed=False):
        s.path, s.start, s.dur, s.speed, s.fx, s.framed = path, start, dur, speed, fx, framed
        s.zoom, s.zoom_end = zoom, zoom_end if zoom_end else zoom
        s.p = None; s.last = None; s.off = 0
    def open(s):
        src_t = s.dur / s.speed + .5
        vf = f'setpts={1 / s.speed}*PTS,fps={FPS}'
        if s.framed:
            vf += f',scale={W}:-2:flags=lanczos'
        else:
            vf += f',scale={int(W * 1.25)}:{int(H * 1.25)}:force_original_aspect_ratio=increase:flags=lanczos'
        cmd = ['ffmpeg', '-v', 'error', '-ss', str(s.start + s.off), '-t', f'{src_t:.3f}', '-i', s.path, '-vf', vf, '-an', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
        # find output size via ffprobe of filtered single frame
        sz = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(s.start + s.off), '-i', s.path, '-frames:v', '1', '-vf', vf, '-f', 'image2', '-c:v', 'png', '-'], capture_output=True).stdout
        import io
        s.sz = Image.open(io.BytesIO(sz)).size
        s.p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    def frame(s, t):
        if s.p is None: s.open()
        w, h = s.sz; n = w * h * 3
        buf = s.p.stdout.read(n)
        if len(buf) == n: s.last = Image.frombuffer('RGB', (w, h), buf, 'raw', 'RGB', 0, 1)
        im = s.last
        if s.framed: return im
        z = s.zoom + (s.zoom_end - s.zoom) * (t / s.dur)
        sc = min(im.width / W, im.height / H) / z
        cw, ch = W * sc, H * sc
        l = (im.width - cw) * s.fx; tp = (im.height - ch) * .5
        return im.resize((W, H), Image.BICUBIC, box=(l, tp, l + cw, tp + ch))
    def close(s):
        if s.p: s.p.stdout.close(); s.p.wait(); s.p = None

# ---------- wipe ----------
def wipe(A, B, x, za, zb, cy=.5):
    """A = after (revealed on the left of the line), B = before"""
    fa = kb(A, za, .5, cy); fb = kb(B, zb, .5, cy); x = int(x)
    if x > 0: fb.paste(fa.crop((0, 0, min(x, W), H)), (0, 0))
    fr = fb.convert('RGBA'); fr.alpha_composite(vignette())
    if 0 < x < W:
        g = Image.new('RGBA', (120, H), (0, 0, 0, 0)); ImageDraw.Draw(g).rectangle([40, 0, 80, H], fill=GOLD + (110,))
        g = g.filter(ImageFilter.GaussianBlur(18)); fr.alpha_composite(g, (x - 60, 0))
        ImageDraw.Draw(fr).rectangle([x - 3, 0, x + 3, H], fill=GOLD2 + (255,))
    return fr

def chrome(fr, gt, total, counter=None):
    fr.alpha_composite(MARK, (56, 84))
    d = ImageDraw.Draw(fr)
    d.rectangle([0, 0, W, 7], fill=(0, 0, 0, 110)); d.rectangle([0, 0, int(W * gt / total), 7], fill=GOLD + (255,))
    if counter:
        put(fr, counter, W - 60 - counter.width, 124, 1, 0, 1, anchor='l')

# ---------- render ----------
class Scene:
    def __init__(s, name, dur, fn, clips=(), counter=None):
        s.name, s.dur, s.fn, s.clips, s.counter = name, dur, fn, list(clips), counter

def render(scenes, out, only=None, still_at=None):
    total = sum(s.dur for s in scenes); os.makedirs(out, exist_ok=True)
    files = []; g0 = 0
    for s in scenes:
        fn = f'{out}/{s.name}.mp4'; files.append(fn)
        if (only and s.name not in only and os.path.exists(fn)):
            g0 += s.dur; continue
        n = round(s.dur * FPS); tmp = fn[:-4] + '.tmp.mp4'
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                              '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', str(FPS), tmp], stdin=subprocess.PIPE)
        for i in range(n):
            t = i / FPS
            fr = s.fn(t, s.dur).convert('RGBA'); chrome(fr, g0 + t, total, s.counter)
            p.stdin.write(fr.convert('RGB').tobytes())
        p.stdin.close()
        for c in s.clips: c.close()
        if p.wait() == 0: os.replace(tmp, fn)
        else: sys.exit('fail ' + s.name)
        print('scene', s.name, flush=True); g0 += s.dur
    open(f'{out}/list.txt', 'w').write(''.join(f"file '{f}'\n" for f in files))
    return total

def stills(scenes, picks, path):
    total = sum(s.dur for s in scenes); ims = []
    for name, t in picks:
        g0 = 0
        for s in scenes:
            if s.name == name:
                # clips need sequential reading: advance to t
                for c in s.clips: c.close(); c.off = t * c.speed
                fr = s.fn(t, s.dur).convert('RGBA'); chrome(fr, g0 + t, total, s.counter); ims.append(fr.convert('RGB'))
                for c in s.clips: c.close(); c.off = 0
                break
            g0 += s.dur
    sm = [i.resize((360, 640)) for i in ims]; cols = 6
    S = Image.new('RGB', (360 * cols, 640 * ((len(sm) + cols - 1) // cols)))
    for k, m in enumerate(sm): S.paste(m, ((k % cols) * 360, (k // cols) * 640))
    S.save(path, quality=84); return ims
