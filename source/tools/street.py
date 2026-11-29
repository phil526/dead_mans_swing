# Render the street (buildings from the town atlas) with markers, for placing props. Writes scratch images.
import json, re, sys
from PIL import Image, ImageDraw
OUT = sys.argv[1]
src = open('src/level.ts').read()
d = json.load(open('assets/sprites/town.json')); at = Image.open('assets/sprites/town.png').convert('RGBA')
B = {}
for m in re.finditer(r"(\w+): \{ frame: (\d+), scale: ([\d.]+), plats: (\[\]|\[\[.*?\]\]),(.*?)\},\n", src):
    k, fr, sc, pl, rest = m.groups(); win = re.search(r"windows: (\[\[.*?\]\])", rest); doors = re.search(r"doors: (\[.*?\])", rest)
    B[k] = dict(frame=int(fr), scale=float(sc), plats=json.loads(pl), windows=json.loads(win.group(1)) if win else [], doors=json.loads(doors.group(1)) if doors else [])
street = [(a, int(b)) for a, b in re.findall(r"\['(\w+)', (\d+)\]", src.split('STREET')[1].split(';')[0])]
G = 468; W = 6300
im = Image.new('RGBA', (W, 540), (60, 40, 50, 255)); dr = ImageDraw.Draw(im)
for k, x in street:
    b = B[k]; f = d['frames'][b['frame']]; w, h = f[2] * b['scale'], f[3] * b['scale']
    cell = at.crop((f[0], f[1], f[0] + f[2], f[1] + f[3])).resize((int(w), int(h)))
    y = G - h; im.alpha_composite(cell, (int(x), int(y)))
    for p in b['plats']: dr.line([(x + p[0] * w, y + p[2] * h), (x + p[1] * w, y + p[2] * h)], fill=(0, 255, 0, 255), width=2)
    for wx, wy in b['windows']: dr.rectangle([x + wx * w - 3, y + wy * h - 3, x + wx * w + 3, y + wy * h + 3], outline=(0, 255, 255, 255))
    for dx in b['doors']: dr.line([(x + dx * w, G - 120), (x + dx * w, G)], fill=(255, 255, 0, 255), width=2)
    dr.text((x + 4, y + 4), f"{k} {x} w{int(w)} h{int(h)}", fill=(255, 255, 255, 255))
for gx in range(0, W, 100): dr.line([(gx, 530), (gx, 540)], fill=(255, 255, 255, 255)); dr.text((gx + 2, 520), str(gx), fill=(255, 255, 255, 255))
im.save(OUT + '/street-full.png')
for i in range(0, W, 1500): im.crop((i, 100, i + 1500, 540)).save(f'{OUT}/street-{i}.png')
print(street)
