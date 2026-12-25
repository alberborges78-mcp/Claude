import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {validate,inspect} from './media.mjs'
import {join} from 'node:path'
import {mkdtempSync,readFileSync} from 'node:fs'
const dir=mkdtempSync('event-preview/evidencias02/midia-')
console.log(dir)
function generate(name,size='960x320',extra=[]){
 const video=name.endsWith('.mp4'),file=join(dir,name)
 const r=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c='+(name.endsWith('jpeg')?'0x842d55':name.endsWith('webp')?'0x116577':'0x103458')+':s='+size+':r=24,drawbox=x=0:y=ih*0.68:w=iw:h=ih*0.32:c=0x0c2238:t=fill,drawbox=x=iw*0.13:y=ih*0.23:w=iw*0.16:h=ih*0.065:c=0x69dee0:t=fill,drawbox=x=iw*0.13:y=ih*0.385:w=iw*0.43:h=ih*0.09:c=0xffbb48:t=fill',...extra,...(video?['-c:v','libx264','-b:v','500k','-t',name==='long.mp4'?'11':'1']:['-frames:v','1']),file],{windowsHide:true})
 assert.equal(r.status,0,r.stderr.toString())
 const mime=video?'video/mp4':'image/'+name.split('.')[1]
 return {src:'data:'+mime+';base64,'+readFileSync(file).toString('base64')}
}
for(const fmt of ['png','jpeg','webp'])test(fmt,()=>assert.equal(validate(generate('ok.'+fmt)).width,960))
const fast=['-movflags','+faststart']
test('Vídeo válido',()=>assert.equal(validate(generate('ok.mp4',undefined,fast)).duration,1))
test('Dimensões, tipo, conteúdo e quantidade',()=>{
 const x=generate('logo.png','120x60')
 assert.throws(()=>validate({...x,width:960,height:320}))
 assert.equal(validate(x,true).height,60)
 assert.throws(()=>validate({src:x.src.replace('png','jpeg')}))
 assert.throws(()=>validate({src:'data:image/png;base64,QUJD'}))
 assert.throws(()=>inspect({slides:[x,x,x,x]}))
})
test('Recusa MP4 sem Fast Start, longo, com áudio ou fora do tamanho',()=>{
 for(const x of [generate('slow.mp4'),generate('long.mp4',undefined,fast),generate('audio.mp4',undefined,['-f','lavfi','-i','anullsrc',...fast]),generate('small.mp4','320x200',fast)])assert.throws(()=>validate(x))
})

