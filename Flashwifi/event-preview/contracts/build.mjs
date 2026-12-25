import {readFileSync,writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
const path=name=>new URL(name,import.meta.url)
const read=name=>readFileSync(path(name),'utf8')
const marker='// Módulo gerado por contracts/build.mjs'
const base=read('../ui.mjs').split(marker)[0].trimEnd()
const shared=process.argv.includes('--shared')
function source(f){
  let src=read(f+'.mjs')
  if(f==='pdf')src=src.trimEnd()
  if(shared){
    // Só a variante integrada troca a persistência. Os formulários e regras são comuns.
    if(f==='forms')src=read('../integracao03/client.mjs')+'\n'+src.slice(src.indexOf('const selectOpts='))
    if(f==='payments')src=src.slice(src.indexOf('const blank='),src.indexOf('async function commitEvent('))
  }
  return src.replace(/^export /gm,'')
}
const code=['core','template','pdf','paper','forms','payments','list','controller'].map(source).join('\n')
const block='(function createContracts(){\n'+code+'\nreturn contractAPI\n})()'
new Script(block)
writeFileSync(path(shared?'../integracao03/ui.mjs':'../ui.mjs'),base+'\n'+marker+'\nconst contracts='+block+'\nObject.assign(titles,contracts.titleMap)\ngo()\n')
