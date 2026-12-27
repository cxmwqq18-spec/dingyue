from PIL import Image,ImageOps,ImageDraw,ImageFont
from pathlib import Path
import sys,json
src,output,*args=sys.argv[1:]
out=Path(output)
if not Path(src).is_file() or out.suffix.lower() not in ('.png','.jpg','.jpeg'): raise ValueError('需要本地原图及新 PNG/JPG 路径')
im=ImageOps.exif_transpose(Image.open(src)).convert('RGBA')
def canvas(size,color):
    bg=Image.new('RGBA',size,color)
    img=ImageOps.contain(im,size,Image.Resampling.LANCZOS)
    bg.alpha_composite(img,((size[0]-img.width)//2,(size[1]-img.height)//2))
    return bg
if args:
    spec=json.loads(Path(args[0]).read_text())
    if 'size' in spec: im=canvas(tuple(spec['size']),spec.get('bg','white'))
    draw=ImageDraw.Draw(im)
    for box in spec.get('boxes',[]):
        x,y,w,h=box['rect']
        if not (0<=x<x+w<=im.width and 0<=y<y+h<=im.height):raise ValueError('文字框越界')
        font=ImageFont.truetype(box.get('font','/System/Library/Fonts/STHeiti Medium.ttc'),box['px'])
        s=box['text']
        l,t,r,b=draw.multiline_textbbox((0,0),s,font=font,align='center')
        if r-l>w or b-t>h:raise ValueError('文字过长，请手动换行或缩小字号')
        if box.get('bg'):draw.rectangle((x,y,x+w-1,y+h-1),fill=box['bg'])
        draw.multiline_text((x+(w-r+l)//2-l,y+(h-b+t)//2-t),s,font=font,fill=box.get('color','black'),align='center')
else:raise ValueError('缺少版式 JSON')
with out.open('xb') as f:
    if out.suffix.lower()=='.png':im.save(f,'PNG')
    else:canvas(im.size,'white').convert('RGB').save(f,'JPEG',quality=95)
print(out, im.size)
