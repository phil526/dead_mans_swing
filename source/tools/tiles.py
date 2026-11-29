#!/usr/bin/env python3
"""tiles.py OUT W H VW VH tile1 tile2 ... : rebuild a W x H picture from viewport screenshots taken by __tile(i,j)
(tiles in row-major order; each tile's offset is min(i*VW, W-VW), min(j*VH, H-VH))."""
import sys, math
from PIL import Image
out, W, H, VW, VH = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
files = sys.argv[6:]
nx, ny = math.ceil(W / VW), math.ceil(H / VH)
c = Image.new('RGB', (W, H))
k = 0
for j in range(ny):
    for i in range(nx):
        im = Image.open(files[k]).convert('RGB'); k += 1
        if im.size != (VW, VH): im = im.resize((VW, VH))
        ox, oy = min(i * VW, max(0, W - VW)), min(j * VH, max(0, H - VH))
        c.paste(im.crop((0, 0, min(VW, W), min(VH, H))), (ox, oy))
c.save(out, quality=95) if out.endswith('.jpg') else c.save(out)
print(out, c.size)
