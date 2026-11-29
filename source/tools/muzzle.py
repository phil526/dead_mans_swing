#!/usr/bin/env python3
"""muzzle.py NAME i:dir,... : find the gun muzzle in each listed frame and store it as d['muzzle'][i] = [dx, dy]
relative to the frame's anchor (feet). dir: f forward, d diagonal up-forward, u up, D down(-forward), F forward but low."""
import sys, json
import numpy as np
from PIL import Image
name = sys.argv[1]
d = json.load(open(f'assets/sprites/{name}.json'))
im = np.asarray(Image.open(f'assets/sprites/{name}.png').convert('RGBA')).astype(float)
mz = d.get('muzzle', {})
for spec in sys.argv[2].split(','):
    i, dr = spec.split(':'); i = int(i)
    x, y, w, h, ax, ay = d['frames'][i]
    a = im[y:y + h, x:x + w, 3] > 128
    ys, xs = np.nonzero(a)
    if dr in 'fF':
        band = ys < h * (0.75 if dr == 'F' else 0.6)
        k = np.argmax(np.where(band, xs, -1)); px, py = xs[k], ys[k]
    elif dr == 'L':
        band = ys < h * 0.75
        k = np.argmin(np.where(band, xs, 99999)); px, py = xs[k], ys[k]
    elif dr == 'B':  # down-left: the leftmost point, wherever it is
        k = np.argmin(xs); px, py = xs[k], ys[k]
    elif dr == 'd':
        k = np.argmax(xs - ys); px, py = xs[k], ys[k]
    elif dr == 'u':
        k = np.argmin(ys - xs * 0.05); px, py = xs[k], ys[k]
    elif dr == 'D':
        upper = xs > ax
        k = np.argmax(np.where(upper, ys + xs * 0.3, -1)); px, py = xs[k], ys[k]
    mz[str(i)] = [int(px - ax), int(py - ay)]
d['muzzle'] = mz
json.dump(d, open(f'assets/sprites/{name}.json', 'w'))
print(name, mz)
