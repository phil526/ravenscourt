# Pupils and mouth centre in a mesh render and in a reference sheet's face close-up (the largest face). Prints JSON.
import sys, json, numpy as np, mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
from PIL import Image
lm = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path='/home/user/boarders/mocap/face.task'), num_faces=4, min_face_detection_confidence=0.2))
out = {}
for key, path in (('mesh', sys.argv[1]), ('ref', sys.argv[2])):
    im = np.array(Image.open(path).convert('RGB')); h, w = im.shape[:2]
    r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=im))
    if not r.face_landmarks: print(json.dumps({'error': 'no face in ' + key})); sys.exit(1)
    f = max(r.face_landmarks, key=lambda f: max(p.x for p in f) - min(p.x for p in f))
    P = lambda i: [f[i].x * w, f[i].y * h]
    mouth = [(f[13].x + f[14].x) / 2 * w, (f[13].y + f[14].y) / 2 * h]
    out[key] = [P(468), P(473), mouth]   # MediaPipe 468 = subject's right pupil (image left)
    if key == 'ref':
        # skin tone: the median of patches on the forehead, both cheeks and the temples (the face's own average)
        cs = []
        for i in (151, 50, 280, 108, 337, 205, 425):
            x, y = int(f[i].x * w), int(f[i].y * h); r = max(4, w // 200)
            cs.append(im[y - r:y + r, x - r:x + r].reshape(-1, 3))
        c = np.median(np.concatenate(cs), axis=0)
        out['skin'] = [float(x) / 255 for x in c]
        OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
        out['oval'] = [P(i) for i in OVAL]
print(json.dumps(out))
