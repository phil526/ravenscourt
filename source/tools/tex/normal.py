# Normal map from a painted texture's brightness (dark mortar/cracks read as low), for a little depth on walls.
import sys
import numpy as np
from PIL import Image, ImageFilter
src, dst, strength = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 3.0
im = Image.open(src).convert('L').filter(ImageFilter.GaussianBlur(1.2))
h = np.asarray(im).astype(np.float32) / 255.0
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
n = np.stack([-dx, dy, np.ones_like(h)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(dst, quality=90)
