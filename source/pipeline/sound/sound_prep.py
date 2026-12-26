"""Prepare the ElevenLabs takes for the game: trim, level, slice footsteps, close the music loop, encode small mp3s.
usage: python3 sound_prep.py RAW_DIR OUT_DIR   (RAW_DIR holds name_1.mp3 / name_2.mp3 takes and music_*.mp3)"""
import sys, os, subprocess, numpy as np
RAW, OUT = sys.argv[1], sys.argv[2]
SR = 44100


def load(p, ch=1):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(b, np.float32).copy()
    return a.reshape(-1, ch) if ch > 1 else a


def save(a, name, kbps=64, ch=1):
    p = os.path.join(OUT, name + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', p],
                   input=np.ascontiguousarray(a, np.float32).tobytes(), check=True)
    return os.path.getsize(p)


def db(x): return 20 * np.log10(max(1e-9, x))


def trim(a, thr_db=-42, pad=0.004, tail_db=-50):
    env = np.abs(a); pk = env.max()
    on = np.where(env > pk * 10 ** (thr_db / 20))[0]
    if not len(on): return a
    s = max(0, on[0] - int(pad * SR))
    # end where a 20 ms RMS falls under tail_db for good
    w = int(0.02 * SR); r = np.sqrt(np.convolve(a * a, np.ones(w) / w, 'same'))
    live = np.where(r > pk * 10 ** (tail_db / 20))[0]
    e = min(len(a), live[-1] + w) if len(live) else len(a)
    out = a[s:e].copy()
    f = min(len(out) // 4, int(0.03 * SR)); out[-f:] *= np.linspace(1, 0, f) ** 2
    return out


def level(a, peak_db=-1.0):
    return a * (10 ** (peak_db / 20) / max(1e-9, np.abs(a).max()))


# which take of each one-shot (listened-for by shape: steady ring, a clean hit near the start)
TAKE = {'chime': 2, 'door': 1, 'punch': 2, 'sting': 1, 'whoosh': 2}
RMS = {}                           # (quiet rings could be levelled by loudness here)
PRE = {'boot': 0.35}               # start this long before the loudest moment (the hiss before the latch)


def pick(name):
    a = load(os.path.join(RAW, f'{name}_{TAKE.get(name, 1)}.mp3'))
    if name in PRE:
        k = int(np.argmax(np.abs(a))); a = a[max(0, k - int(PRE[name] * SR)):]
    a = trim(a, -36)
    if name in RMS:
        w = int(0.3 * SR); r = np.sqrt(np.mean(a[:w] ** 2))
        a = np.tanh(a * 10 ** (RMS[name] / 20) / r * 1.2) / 1.2
    return a


report = []
ONE = ['tick', 'chime', 'door', 'carDoor', 'bell', 'caw', 'whoosh', 'sting', 'thud', 'shutter', 'grab', 'boot', 'clockTick',
       'pop', 'splash', 'punch', 'creak', 'alarm', 'miss', 'scribble']
for n in ONE:
    a = pick(n); a = a if n in RMS else level(a); report.append((n, len(a) / SR, save(a, n)))

# footsteps: cut the take into single steps at its onsets, keep the six most alike in loudness
for surf in ('gravel', 'stone', 'wood'):
    a = load(os.path.join(RAW, f'step_{surf}_1.mp3'))
    w = int(0.01 * SR); r = np.sqrt(np.convolve(a * a, np.ones(w) / w, 'same'))
    thr = r.max() * 0.25; gap = int(0.25 * SR); ons = []; i = 0
    while i < len(r):
        if r[i] > thr: ons.append(i); i += gap
        else: i += 1
    steps = []
    for j, o in enumerate(ons):
        s = max(0, o - int(0.01 * SR)); e = min(s + int({"gravel": 0.24, "stone": 0.16, "wood": 0.2}[surf] * SR), ons[j + 1] - int(0.03 * SR) if j + 1 < len(ons) else len(a))
        seg = a[s:e].copy()
        f = int(0.06 * SR); seg[-f:] *= np.linspace(1, 0, f) ** 2
        steps.append(seg)
    pk = np.array([np.abs(s).max() for s in steps]); med = np.median(pk)
    order = np.argsort(np.abs(np.log(pk / med)))[:6]
    sel = [steps[k] / med * 10 ** (-3 / 20) for k in sorted(order)]
    for k, s in enumerate(sel): report.append((f'step_{surf}{k}', len(s) / SR, save(s, f'step_{surf}{k}', 48)))
    print(surf, 'onsets', len(ons))

# loops (made with ElevenLabs' loop setting): level only
for n, kb in (('engine', 56), ('tyres', 56), ('amb_day', 64), ('amb_hall', 64), ('amb_night', 64)):
    p = os.path.join(RAW, f'{n}_1.mp3')
    if not os.path.exists(p): continue
    a = load(p); a = level(a, -3); report.append((n, len(a) / SR, save(a, n, kb)))

# ChatGPT pieces (26 Dec): match the hymn's loudness (RMS), soft-limit peaks; quiet cues sit a little lower
REF = {}
MUSIC_TRIM = {'music_calm': -2.0, 'music_office': -1.0}
def match(a, n):
    if 'rms' not in REF:
        h = level(load(os.path.join(RAW, 'music_title.mp3'), 2), -1.5)
        REF['rms'] = float(np.sqrt(np.mean(h ** 2)))
    r = float(np.sqrt(np.mean(a ** 2)))
    g = REF['rms'] / r * 10 ** (MUSIC_TRIM.get(n, 0) / 20)
    y = a * g
    return np.tanh(y / 0.89) * 0.89 if np.abs(y).max() > 0.89 else y

# music: stereo; close the loop by folding the last 2.5 s over the start
for p in sorted(os.listdir(RAW)):
    if not p.startswith('music_'): continue
    n = p[:-4]
    a = load(os.path.join(RAW, p), 2)
    x = int(2.5 * SR)
    head, tail = a[:x].copy(), a[-x:].copy()
    t = np.linspace(0, 1, x)[:, None]
    body = a[x:-x].copy() if len(a) > 3 * x else a.copy()
    loop = np.concatenate([tail * np.cos(t * np.pi / 2) + head * np.sin(t * np.pi / 2), body])
    loop = level(loop, -1.5) if n == 'music_title' else match(loop, n)
    report.append((n, len(loop) / SR, save(loop, n, 96, 2)))

for n, d, sz in report: print(f'{n:16s} {d:6.2f}s {sz/1024:7.1f} KB')
print('total KB', sum(r[2] for r in report) / 1024)
