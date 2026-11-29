import sys, numpy as np, scipy.io.wavfile as W
for f in sys.argv[1:]:
    r, x = W.read(f); x = x.astype(float) / 32768
    hop = int(r * 0.01); e = np.array([np.sqrt(np.mean(x[i:i+hop]**2)) for i in range(0, len(x) - hop, hop)])
    th = max(0.02, e.max() * 0.08); on = e > th
    segs = []; s = None; gap = 0
    for i, v in enumerate(on):
        if v: (s := s if s is not None else i); gap = 0
        elif s is not None:
            gap += 1
            if gap > 12: segs.append((s, i - gap)); s = None; gap = 0
    if s is not None: segs.append((s, len(on) - 1))
    print(f, 'peak %.2f' % np.abs(x).max(), [(round(a / 100, 2), round((b - a) / 100, 2), round(float(e[a:b+1].max()), 2)) for a, b in segs])
