# Make a near-seamless tile from a painted texture: blend it with a half-offset copy of itself,
# using the original in the middle and the offset copy (whose middle is continuous) at the edges.
import sys
import numpy as np
from PIL import Image
src, dst, size = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 1024
a = np.asarray(Image.open(src).convert('RGB').resize((size, size), Image.LANCZOS)).astype(np.float32)
h, w = a.shape[:2]
b = np.roll(a, (h // 2, w // 2), axis=(0, 1))
y = np.abs(np.linspace(-1, 1, h))[:, None]; x = np.abs(np.linspace(-1, 1, w))[None, :]
d = np.maximum(x, y)
wa = np.clip((0.78 - d) / 0.28, 0, 1) ** 1.5
out = a * wa[..., None] + b * (1 - wa[..., None])
Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(dst, quality=88)
