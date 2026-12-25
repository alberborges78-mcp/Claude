import {spawnSync} from 'node:child_process'
import {mediaRule} from '../rules.mjs'
import {createHash} from 'node:crypto'
export const hash=b=>createHash('sha256').update(b).digest('hex')
const formats={'image/png':['png_pipe','png'],'image/jpeg':['jpeg_pipe','mjpeg'],'image/webp':['webp_pipe','webp'],'video/mp4':['mov','h264']}
function check(ok,msg='Mídia inválida ou corrompida.'){if(!ok)throw Error(msg)}
function fastStart(b){
  let moov=false,ftyp=false
  for(let i=0;i+8<=b.length;){
    const n=b.readUInt32BE(i),type=b.toString('ascii',i+4,i+8)
    if(type==='ftyp')ftyp=true
    if(type==='moov')moov=true
    if(type==='mdat')return ftyp&&moov
    if(n<8)return false
    i+=n
  }
  return false
}
export function validate(file,logo=false){
  const m=/^data:(image\/(?:png|webp|jpeg)|video\/mp4);base64,([A-Za-z0-9+/]+={0,2})$/.exec(file?.src)
  check(m)
  const [,type,data]=m,b=Buffer.from(data,'base64'),video=type==='video/mp4'
  check(b.toString('base64')===data&&b.length<=(video?500000:150000),'Arquivo inválido ou acima do limite.')
  if(video)check(!logo&&fastStart(b),'Use MP4 com Fast Start e logomarca em imagem.')
  const [format,codec]=formats[type]
  const input=['-v','error','-protocol_whitelist','pipe','-f',format,'-i','pipe:0']
  const run=(tool,args)=>{
    const r=spawnSync(tool,args,{input:b,windowsHide:true,timeout:5000,maxBuffer:250000})
    check(!r.error&&r.status===0&&!r.stderr.length)
    return r.stdout
  }
  const {streams}=JSON.parse(run('ffprobe',[...input,'-show_streams','-of','json']))
  check(streams.length===1&&streams[0].codec_name===codec,'Confira o formato. Use MP4 H.264 sem áudio.')
  const {width,height,duration}=streams[0]
  check(width>0&&height>0&&width*height<=12000000)
  if(!logo)check(width===960&&height===320,'A mídia deve medir 960 × 320 pixels.')
  mediaRule(type,b.length,width,height,Number(duration),logo)
  run('ffmpeg',['-xerror',...input,'-f','null','-'])
  return {src:file.src,width,height,duration:video?Number(duration):null,key:hash(b)}
}
export function inspect(data){
  check(Array.isArray(data.slides)&&data.slides.length<=3,'Utilize até três mídias.')
  data.slides=data.slides.map(f=>validate(f))
  data.logo=data.logo?validate(data.logo,true):null
}
