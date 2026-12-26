"""Generate 2K hero textures (stone/cobble/wood/roof) + copy the remaining 1K maps.

Run: python3 blender/de_castle/gen_hd_textures.py
Outputs to blender/de_castle/textures_hd/ (used for the HD variant / close-range clarity).
"""
import os
import shutil
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen_textures as G

HD = os.path.join(HERE, "textures_hd")
BASE = os.path.join(HERE, "textures")
os.makedirs(HD, exist_ok=True)

t0 = time.time()
G.RES = 2048
G.OUT = HD
G.gen_stone("stone_wall", base=(0.345, 0.325, 0.285), mortar=(0.205, 0.19, 0.165), moss=0.5, rows=4, seed=7)
G.gen_stone("stone_dark", base=(0.265, 0.25, 0.225), mortar=(0.155, 0.145, 0.13), moss=0.52, rows=4, seed=27)
G.gen_trim("stone_trim")
G.gen_cobble()
G.gen_wood("wood_planks")
G.gen_wood("wood_crate", base=(0.42, 0.31, 0.19), dark=(0.20, 0.13, 0.075), seed=57, planks=5)
G.gen_shingles()
hero = {"stone_wall", "stone_dark", "stone_trim", "cobble", "wood_planks", "wood_crate", "roof_shingles"}
for f in os.listdir(BASE):
    if not f.endswith(".png"):
        continue
    stem = f[:-4]
    name = stem[:-5] if stem.endswith("_base") else (stem[:-7] if stem.endswith("_normal") else None)
    if name in hero:
        continue
    shutil.copy2(os.path.join(BASE, f), os.path.join(HD, f))
print("HD textures ready in %.1fs -> %s" % (time.time() - t0, HD))
