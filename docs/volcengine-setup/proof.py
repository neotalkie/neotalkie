import glob,sys
from PIL import Image,ImageDraw
files=sorted(glob.glob(sys.argv[1]));w,h=map(int,sys.argv[2:4]);out=Image.new('RGB',(w*3,h*((len(files)+2)//3)),'#ddd')
for i,f in enumerate(files):
 a=Image.open(f);a.thumbnail((w-4,h-16));x=i%3*w;y=i//3*h;out.paste(a,(x,y+14));ImageDraw.Draw(out).text((x,y),f.split('/')[-1],fill='black')
out.save('tmp/pdfs/proof.jpg')
