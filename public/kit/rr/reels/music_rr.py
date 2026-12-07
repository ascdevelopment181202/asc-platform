import numpy as np, wave, sys, json
from scipy import signal

SR = 48000; BPM = 120; B = 60 / BPM; BAR = 4 * B; T = 28.0
N = int(SR * T)
rng = np.random.default_rng(11)
L = np.zeros(N); R = np.zeros(N)
STEMS = {}
STEM = ['misc']

def hz(n): return 440 * 2 ** ((n - 69) / 12)
def put(sig, t, gain=1.0, pan=0.0):
    i = int(round(t * SR)); n = min(len(sig), N - i)
    if n <= 0: return
    k = STEM[0]
    if k not in STEMS: STEMS[k] = [np.zeros(N), np.zeros(N)]
    STEMS[k][0][i:i + n] += sig[:n] * gain * np.sqrt(.5 * (1 - pan)) * 1.414
    STEMS[k][1][i:i + n] += sig[:n] * gain * np.sqrt(.5 * (1 + pan)) * 1.414
def lp(x, fc, q=.7):
    b, a = signal.butter(2, min(fc, SR * .45) / (SR / 2), 'low'); return signal.lfilter(b, a, x)
def hp(x, fc):
    b, a = signal.butter(2, fc / (SR / 2), 'high'); return signal.lfilter(b, a, x)
def bp(x, lo, hi):
    b, a = signal.butter(2, [lo / (SR / 2), hi / (SR / 2)], 'band'); return signal.lfilter(b, a, x)
def saw(f, n, phase=0):
    t = np.arange(n) / SR; out = np.zeros(n)
    k = 1
    while k * f < SR * .4 and k < 60:
        out += np.sin(2 * np.pi * k * f * t + phase * k) / k; k += 1
    return out * .6
def adsr(n, a=.005, d=.1, s=.6, r=.1):
    e = np.ones(n) * s; A = int(a * SR); D = int(d * SR); Rr = int(r * SR)
    e[:A] = np.linspace(0, 1, A); e[A:A + D] = np.linspace(1, s, len(e[A:A + D]))
    if Rr < n: e[-Rr:] *= np.linspace(1, 0, Rr)
    return e


CFG = json.load(open(sys.argv[1])); OUTF = sys.argv[2]
rng = np.random.default_rng(CFG.get('seed', 11))
CH = CFG['ch']; ROOT = CFG['root']; DROP = CFG['drop']; STYLE = CFG['style']; TR = CFG.get('tr', 0)
CH = [[n + TR for n in c] for c in CH]; ROOT = [r + TR for r in ROOT]
def chord_at(t): return int(t // BAR) % 4
kick_bus = np.zeros(N)  # for sidechain
def kick(t, g=1.0):
    STEM[0] = 'kick'
    n = int(.45 * SR); tt = np.arange(n) / SR
    f = 48 + 110 * np.exp(-tt * 38); ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-tt * 7.5) + np.tanh(np.sin(ph) * 3) * np.exp(-tt * 18) * .3
    s += hp(rng.standard_normal(n), 3000) * np.exp(-tt * 260) * .35
    put(s, t, .95 * g)
    i = int(t * SR); m = min(n, N - i); kick_bus[i:i + m] = np.maximum(kick_bus[i:i + m], np.exp(-tt[:m] * 9))
def clap(t, g=1.0):
    STEM[0] = 'clap'
    n = int(.35 * SR); tt = np.arange(n) / SR; x = bp(rng.standard_normal(n), 900, 5000)
    env = np.zeros(n)
    for o in (0, .011, .022): env += np.exp(-np.clip(tt - o, 0, None) * 140) * (tt >= o)
    env += np.exp(-tt * 18) * .35
    put(x * env * .55, t, g)
    put(lp(x * np.exp(-tt * 9), 6000) * .08, t + .005, g, .3)
def hat(t, g=1.0, open_=False, pan=0.2):
    STEM[0] = 'hat'
    n = int((.28 if open_ else .06) * SR); tt = np.arange(n) / SR
    x = hp(rng.standard_normal(n), 7500) * np.exp(-tt * (12 if open_ else 75))
    put(x * .28, t, g, pan)
def sub(t, note, d, g=1.0, rel=.03):
    STEM[0] = 'bass'
    n = int(d * SR); f = hz(note); tt = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * tt) + .25 * np.tanh(2 * np.sin(2 * np.pi * f * tt))
    s += lp(saw(f * 2, n), 400) * .25
    put(s * adsr(n, .004, .05, .9, rel) * .42, t, g)
def pluck(t, note, g=1.0, pan=0.0, d=.32):
    STEM[0] = 'pluck'
    n = int(d * SR); f = hz(note); tt = np.arange(n) / SR
    s = saw(f, n) + saw(f * 1.006, n, 1.1) * .7
    env = np.exp(-tt * 9)
    cut = 900 + 4500 * np.exp(-tt * 14)
    y = np.zeros(n); seg = 2400
    for k in range(0, n, seg):
        y[k:k + seg] = lp(s[k:k + seg], cut[k])
    put(y * env * .16, t, g, pan)
pad_l = np.zeros(N); pad_r = np.zeros(N)
def pad(t0, t1, notes, g=1.0):
    n = int((t1 - t0) * SR); i = int(t0 * SR)
    for k, nt in enumerate(notes):
        for det, side in ((-.08, pad_l), (.08, pad_r), (0, None)):
            f = hz(nt + 12) * 2 ** (det / 12)
            s = saw(f, n, k + det)
            if side is None:
                pad_l[i:i + n] += s * .5 * g; pad_r[i:i + n] += s * .5 * g
            else:
                side[i:i + n] += s * g
def noise_riser(t0, d, g=1.0):
    STEM[0] = 'fx'
    n = int(d * SR); tt = np.arange(n) / SR; x = rng.standard_normal(n)
    out = np.zeros(n); seg = 2400
    for k in range(0, n, seg):
        fc = 300 + 9000 * (k / n) ** 2; out[k:k + seg] = bp(x[k:k + seg], fc, min(fc * 2.2, 20000))
    put(out * (tt / d) ** 2.2 * .35, t0, g)
def impact(t, g=1.0):
    STEM[0] = 'fx'
    n = int(2.5 * SR); tt = np.arange(n) / SR
    f = 38 + 60 * np.exp(-tt * 6); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 1.6)
    s += lp(rng.standard_normal(n), 2500) * np.exp(-tt * 4) * .5
    put(s * .7, t, g)
def whoosh(t, d, g=1.0):
    STEM[0] = 'fx'
    n = int(d * SR); tt = np.arange(n) / SR; x = rng.standard_normal(n)
    out = np.zeros(n); seg = 1200
    for k in range(0, n, seg):
        p = k / n; fc = 400 + 5000 * np.sin(np.pi * p); out[k:k + seg] = bp(x[k:k + seg], fc, fc * 1.8)
    env = np.sin(np.pi * tt / d) ** 2
    put(out * env * .4, t, g, 0)
def rev_cym(t_end, d=1.5, g=1.0):
    STEM[0] = 'fx'
    n = int(d * SR); tt = np.arange(n) / SR
    x = hp(rng.standard_normal(n), 5000) * np.exp(-tt * 3)
    put(x[::-1] * .35, t_end - d, g)


nb = int(DROP / BAR + .999)
for b in range(nb): pad(b * BAR, (b + 1) * BAR, CH[b % 4], .9)
noise_riser(.2, DROP - .2); rev_cym(DROP, 1.6)
for k in range(int(DROP / (B / 2))):
    t = k * B / 2; c = CH[chord_at(t)]
    pluck(t, c[k % len(c)] + 12, .5, (-.4 if k % 2 else .4), .5 if STYLE == 'cine' else .32)
impact(DROP, 1.0)
GROOVE_END = 24.0
for b in range(nb, int(T / BAR)):
    t0 = b * BAR; pad(t0, t0 + BAR, CH[b % 4], 1.0)
for i in range(int(DROP / (B / 4)), int(GROOVE_END / (B / 4))):
    t = i * B / 4; beat = i // 4; s16 = i % 4
    lift = 20.0 <= t < 22.0
    c = CH[chord_at(t)]
    if STYLE == 'house':
        sw = .016 if s16 % 2 else 0
        if s16 == 0: kick(t, 1.0 if beat % 2 == 0 else .8)
        if s16 == 0 and beat % 2 == 1: clap(t)
        hat(t + sw, .9 if s16 == 2 else .4, open_=(s16 == 2), pan=.25 if s16 % 2 else -.15)
        pat = [0, 2, 1, 2, 0, 2, 1, 3]
        pluck(t + sw, c[pat[i % 8] % len(c)] + 12 + (12 if s16 == 3 and (i // 16) % 2 else 0), .75, (-.35 if i % 2 else .35), .2)
    elif STYLE == 'cine':
        # half-time: kick on 1 and the 'and' of 2, big clap on 3
        bb = beat % 4
        if s16 == 0 and bb == 0: kick(t, 1.1)
        if s16 == 2 and bb == 1: kick(t, .8)
        if s16 == 0 and bb == 2: clap(t, 1.2); kick(t, .4)
        if s16 == 2 and bb == 3 and (beat // 4) % 2: kick(t, .6)
        if s16 % 2 == 0: hat(t, .55 if s16 == 2 else .3, pan=.2)
        if s16 == 0 and bb in (0, 2):
            pluck(t, c[0] + 24, .6, -.3, .9); pluck(t + .25, c[1 % len(c)] + 24, .5, .3, .9)
        if s16 == 2 and bb in (1, 3): pluck(t, c[2 % len(c)] + 24, .55, 0, .7)
    else:  # lofi / hip-hop winter
        sw = .045 if s16 % 2 else 0
        bb = beat % 4
        if s16 == 0 and bb == 0: kick(t, 1.0)
        if s16 == 2 and bb == 1: kick(t, .75)
        if s16 == 3 and bb == 2 and (beat // 4) % 2: kick(t, .6)
        if s16 == 0 and bb in (1, 3): clap(t, .9)
        hat(t + sw, .7 if s16 % 2 == 0 else .35, pan=.2)
        if s16 % 2 == 0:
            pat = [0, 1, 2, 3, 2, 1, 2, 1]
            pluck(t + sw, c[pat[(i // 2) % 8] % len(c)] + 24, .55, (-.3 if (i // 2) % 2 else .3), .55)
step = B / 2 if STYLE != 'cine' else B
for i in range(int(DROP / step), int(GROOVE_END / step)):
    t = i * step; r = ROOT[chord_at(t)]
    if STYLE == 'cine': sub(t, r, step * .95, 1.0, .1)
    else: sub(t, r + (12 if i % 4 == 3 else 0), step * .9)
for tt in CFG.get('hits', []): impact(tt, .4)
for tt, dd in CFG.get('whoosh', []): whoosh(tt, dd, .7)
noise_riser(20.0, 4.0, .9); rev_cym(24.0, 2.0)
impact(24.0, 1.2)
sub(24.0, ROOT[0], 3.6, 1.0, rel=2.8)
for k, nt in enumerate(CH[0] + [CH[0][0] + 12]):
    pluck(24.0 + k * .06, nt + 12, .9, (-.4 + k * .27), 2.5)

GAIN = {'kick': 1.0, 'clap': .6, 'hat': .38, 'bass': .5, 'pluck': 1.35, 'fx': .55}
for k,(a,b) in STEMS.items():
    print(k, round(float(np.sqrt(((a+b)**2).mean())),4))
    L += a * GAIN.get(k, 1); R += b * GAIN.get(k, 1)
# ---------- pad processing: filter sweep in intro, sidechain ----------
t = np.arange(N) / SR
def sweep_lp(x):
    out = np.zeros(N); seg = 2400
    zi = None
    for k in range(0, N, seg):
        tt = k / SR
        fc = 500 + 2500 * min(1, tt / DROP) if tt < DROP else (3200 if tt < 24 else 2200)
        b, a = signal.butter(2, fc / (SR / 2), 'low')
        if zi is None: zi = signal.lfilter_zi(b, a) * 0
        out[k:k + seg], zi = signal.lfilter(b, a, x[k:k + seg], zi=zi)
    return out
pl = sweep_lp(pad_l); pr = sweep_lp(pad_r)
duck = 1 - .6 * kick_bus
env = np.clip((t - 0) / .8, 0, 1) * np.clip((T - t) / 2.5, 0, 1)
print('pad', round(float(np.sqrt(((pl+pr)**2).mean()))*.055,4))
L += pl * .05 * duck * env; R += pr * .05 * duck * env

# ---------- reverb (send) ----------
irn = int(1.6 * SR); irt = np.arange(irn) / SR
ir_l = rng.standard_normal(irn) * np.exp(-irt * 3.2); ir_r = rng.standard_normal(irn) * np.exp(-irt * 3.2)
ir_l = lp(ir_l, 6000); ir_r = lp(ir_r, 6000)
send_l = hp(L, 250); send_r = hp(R, 250)
wl = signal.fftconvolve(send_l, ir_l)[:N]; wr = signal.fftconvolve(send_r, ir_r)[:N]
wl /= np.max(np.abs(wl)) + 1e-9; wr /= np.max(np.abs(wr)) + 1e-9
dry_peak = max(np.max(np.abs(L)), np.max(np.abs(R)))
L = L + wl * dry_peak * .13; R = R + wr * dry_peak * .13

# ---------- master: glue + limiter ----------
mix = np.stack([L, R], 1)
mix = mix - mix.mean(0)
mix /= np.max(np.abs(mix))
mix = np.tanh(mix * 1.6) / np.tanh(1.6)
fade = np.clip((T - t) / .6, 0, 1)[:, None]
mix *= fade * .92
st = (mix * 32767).astype(np.int16)
w = wave.open(OUTF, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(st.tobytes()); w.close()
print('ok', st.shape, 'rms', float(np.sqrt((mix ** 2).mean())))
