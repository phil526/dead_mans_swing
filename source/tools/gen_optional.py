#!/usr/bin/env python3
"""Write src/optional.ts listing the extra sprite sheets (assets/sprites/X.png + X.json, except the core three) and images (assets/bg/*, assets/ui/*)."""
import os, glob
core = {'deuce', 'mars', 'foes'}
lines = []; sheets = []; images = []
for p in sorted(glob.glob('assets/sprites/*.png')):
    n = os.path.splitext(os.path.basename(p))[0]
    if n in core or not os.path.exists(p[:-4] + '.json'): continue
    v = 's_' + n.replace('-', '_')
    lines.append(f"import {v}P from '../{p}';\nimport {v}J from '../{p[:-4]}.json';"); sheets.append(f"['{n}', {v}P, {v}J]")
for p in sorted(glob.glob('assets/bg/*.*') + glob.glob('assets/ui/*.*')):
    if not p.endswith(('.png', '.jpg')): continue
    n = os.path.splitext(os.path.basename(p))[0]; v = 'i_' + n.replace('-', '_')
    lines.append(f"import {v} from '../{p}';"); images.append(f"['{n}', {v}]")
out = '\n'.join(lines) + f"\nexport const OPTIONAL: {{ sheets: [string, string, any][]; images: [string, string][] }} = {{ sheets: [{', '.join(sheets)}], images: [{', '.join(images)}] }};\n"
open('src/optional.ts', 'w').write(out); print(len(sheets), 'sheets', len(images), 'images')
