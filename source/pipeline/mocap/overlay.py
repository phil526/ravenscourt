import json, cv2, sys
from PIL import Image
E=[(11,12),(11,13),(13,15),(12,14),(14,16),(11,23),(12,24),(23,24),(23,25),(25,27),(27,31),(24,26),(26,28),(28,32),(27,29),(28,30),(0,11),(0,12)]
tiles=[]
for name,ts in [('walkrun',[2,6,10,13,16,19]),('fight',[2,5,8,11,14,17]),('sneak',[2,5,7,9,12,14])]:
  d=json.load(open(name+'.json')); cap=cv2.VideoCapture(name+'.mp4')
  for t in ts:
    i=int(t*24); cap.set(cv2.CAP_PROP_POS_FRAMES,i); ok,img=cap.read(); f=d['frames'][i]
    H,W=img.shape[:2]
    for a,b in E:
      pa=f['n'][a]; pb=f['n'][b]; cv2.line(img,(int(pa[0]*W),int(pa[1]*H)),(int(pb[0]*W),int(pb[1]*H)),(0,255,0) if a%2 else (0,0,255),4)
    tiles.append(Image.fromarray(cv2.cvtColor(cv2.resize(img,(320,180)),cv2.COLOR_BGR2RGB)))
s=Image.new('RGB',(320*6,180*3))
for k,t in enumerate(tiles): s.paste(t,((k%6)*320,(k//6)*180))
s.save('stills/overlay.jpg',quality=80)
