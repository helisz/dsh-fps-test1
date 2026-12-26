"""Build the mobile-balanced texture set (textures_mobile/).

Strategy (chosen for mobile browsers):
- Base colour: hero walls/floor/wood/roof keep 1024; secondary 512; foliage 256.
- Normal maps: hero 512; secondary 256; foliage 256.
- Stained glass 512x1024, rose 512 unchanged.
- Runtime mipmaps + trilinear filtering stay enabled (sampler 9987 in GLB);
  expected uncompressed VRAM with full mip chain ~52MB (vs ~140MB full 1K set).
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "textures")
OUT = os.path.join(HERE, "textures_mobile")
os.makedirs(OUT, exist_ok=True)

# name -> target longest side (None = copy as-is)
TARGETS = {
    # base colour
    "stone_wall_base": 1024, "stone_dark_base": 1024, "stone_trim_base": 1024,
    "cobble_base": 1024, "wood_planks_base": 1024, "roof_shingles_base": 1024,
    "wood_crate_base": 512, "dirt_base": 512, "grass_base": 512, "iron_base": 512,
    "foliage_base": 256, "foliage_light_base": 256, "foliage_dark_base": 256,
    "stained_glass_base": None, "rose_window_base": None,
    # normal maps
    "stone_wall_normal": 512, "stone_dark_normal": 512, "stone_trim_normal": 512,
    "cobble_normal": 512, "wood_planks_normal": 512, "roof_shingles_normal": 512,
    "wood_crate_normal": 256, "dirt_normal": 256, "grass_normal": 256, "iron_normal": 256,
    "foliage_normal": 256, "foliage_light_normal": 256, "foliage_dark_normal": 256,
}

total = 0
for stem, size in TARGETS.items():
    src = os.path.join(SRC, stem + ".png")
    dst = os.path.join(OUT, stem + ".png")
    if not os.path.exists(src):
        print("MISSING", src)
        continue
    im = Image.open(src)
    if size is None:
        im.save(dst, optimize=True)
    else:
        w, h = im.size
        scale = size / max(w, h)
        nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
        im.resize((nw, nh), Image.LANCZOS).save(dst, optimize=True)
    total += os.path.getsize(dst)
print("mobile textures:", len(TARGETS), "files,", round(total / 1048576, 2), "MB ->", OUT)
