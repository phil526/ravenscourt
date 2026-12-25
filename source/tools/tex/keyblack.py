# Cut a painted sprite out of its black background: alpha from brightness, colour un-darkened at the edges.
import sys
import numpy as np
from PIL import Image
src, dst, w, h = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
a = np.asarray(Image.open(src).convert('RGB').resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
m = a.max(-1)
alpha = np.clip((m - 0.05) / 0.12, 0, 1)
rgb = np.clip(a / np.maximum(alpha[..., None], 1e-3) * 0.92, 0, 1)
rgb = np.where(alpha[..., None] > 0.01, rgb, 0)
out = np.dstack([rgb, alpha])
Image.fromarray((out * 255).astype(np.uint8), 'RGBA').save(dst, quality=86, method=6)
