"""Shared pose-capture helpers: load MediaPipe world landmarks, convert to Blender axes (Z up), smooth,
and turn each clip so the body faces +X (the kids' rest forward in Blender), +Y = the body's left."""
import json
import numpy as np

# MediaPipe landmark indices
NOSE, LEAR, REAR = 0, 7, 8
LSH, RSH, LEL, REL, LWR, RWR = 11, 12, 13, 14, 15, 16
LPI, RPI, LIX, RIX = 17, 18, 19, 20
LHIP, RHIP, LKN, RKN, LAN, RAN, LHEEL, RHEEL, LTOE, RTOE = 23, 24, 25, 26, 27, 28, 29, 30, 31, 32


def load(path):
    d = json.load(open(path))
    P = np.array([[p[:3] for p in f['w']] for f in d['frames']], dtype=np.float64)  # (T,33,3) metres
    V = np.array([[p[3] for p in f['w']] for f in d['frames']], dtype=np.float64)
    # MediaPipe: x right, y down, z away from the camera  ->  Blender: X = x, Y = z, Z = -y
    P = np.stack([P[..., 0], P[..., 2], -P[..., 1]], -1)
    return P, V, d['fps']


def smooth(P, sigma=1.2):
    """Gaussian smoothing along time, edges held."""
    if sigma <= 0: return P
    r = int(3 * sigma)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    pad = np.concatenate([np.repeat(P[:1], r, 0), P, np.repeat(P[-1:], r, 0)], 0)
    out = np.zeros_like(P)
    for i, w in enumerate(k): out += w * pad[i:i + len(P)]
    return out


def unit(v):
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-9)


def facing(P):
    """Per-frame forward (XY plane) from the hips and shoulders: forward = left x up."""
    left = (P[:, LHIP] - P[:, RHIP]) + (P[:, LSH] - P[:, RSH])
    left[:, 2] = 0
    fwd = np.cross(unit(left), np.array([0, 0, 1.0]))
    return unit(fwd)


def to_body(P, a0, a1, fixed_yaw=None):
    """Turn frames a0..a1 so the average facing is +X; centre on the mid-hip (horizontal)."""
    Q = P[a0:a1].copy()
    f = facing(Q).mean(0) if fixed_yaw is None else np.array([np.cos(fixed_yaw), np.sin(fixed_yaw), 0])
    yaw = np.arctan2(f[1], f[0])
    c, s = np.cos(-yaw), np.sin(-yaw)
    Rz = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    Q = Q @ Rz.T
    mid = (Q[:, LHIP] + Q[:, RHIP]) / 2
    Q[..., 0] -= mid[:, None, 0]; Q[..., 1] -= mid[:, None, 1]
    return Q
