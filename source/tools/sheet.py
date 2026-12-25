import sys, glob
from PIL import Image
fs=sorted(glob.glob(sys.argv[1]))
ims=[Image.open(f).resize((640,360)) for f in fs]
cols=3; rows=(len(ims)+cols-1)//cols
s=Image.new('RGB',(640*cols,360*rows))
for i,im in enumerate(ims): s.paste(im,((i%cols)*640,(i//cols)*360))
s.save(sys.argv[2],quality=85)
