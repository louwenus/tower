#!/usr/bin/env python3
"""Extract the vanilla 1.7.10 block textures used by the vanilla-safe preset."""
import os, re, zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
JAR = '/home/mwa/.local/share/PrismLauncher/libraries/com/mojang/minecraft/1.7.10/minecraft-1.7.10-client.jar'
OUT = os.path.join(ROOT, 'gtnh_data', 'textures', 'minecraft')
os.makedirs(OUT, exist_ok=True)
n = 0
with zipfile.ZipFile(JAR) as z:
    for name in z.namelist():
        m = re.match(r'assets/minecraft/textures/blocks/(.+)\.png$', name, re.I)
        if not m:
            continue
        dst = os.path.join(OUT, m.group(1) + '.png')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, 'wb') as f:
            f.write(z.read(name))
        n += 1
print('extracted', n, 'vanilla block textures ->', OUT)
