import subprocess as sp,sys,json,math
from pathlib import Path
def info(p):
    if not Path(p).is_file():raise ValueError('仅接受本地视频')
    streams=json.loads(sp.check_output(['ffprobe','-v','error','-protocol_whitelist','file','-show_streams','-of','json',str(Path(p).resolve())]))['streams']
    v=next(s for s in streams if s['codec_type']=='video')
    if not any(s['codec_type']=='audio' for s in streams):raise ValueError('需要带音轨的素材')
    return v
out,*pairs=sys.argv[1:]
if len(pairs)<2 or len(pairs)%2 or Path(out).suffix.lower()!='.mp4' or Path(out).exists():raise ValueError('需要新 MP4 路径和素材、起点秒数对')
cmd=['ffmpeg','-nostdin','-v','error','-n']
filters=[];inputs=''
for i,(p,start) in enumerate(zip(pairs[::2],pairs[1::2])):
    v=info(p); s=float(start)
    if not math.isfinite(s) or not 0<=s<float(v['duration']):raise ValueError('起点超出片段')
    if i==0:w,h=v['width'],v['height']
    if (v['width'],v['height'])!=(w,h) or any(d.get('rotation') for d in v.get('side_data_list',[])):raise ValueError('请先统一尺寸和旋转方向')
    cmd+=['-protocol_whitelist','file','-i',str(Path(p).resolve())]
    filters+=[f'[{i}:v:0]trim=start={s},setpts=PTS-STARTPTS,setsar=1,format=yuv420p[v{i}]',f'[{i}:a:0]atrim=start={s}:end={float(v["duration"])},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo[a{i}]']
    inputs+=f'[v{i}][a{i}]'
filters+=[inputs+f'concat=n={len(pairs)//2}:v=1:a=1[v][a]']
sp.run(cmd+['-filter_complex',';'.join(filters),'-map','[v]','-map','[a]','-fps_mode','vfr','-c:v','libx264','-crf','16','-c:a','aac','-movflags','+faststart',str(Path(out).resolve())],check=True)
print(out,info(out)['duration'])
