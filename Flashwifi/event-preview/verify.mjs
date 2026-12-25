// Instância descartável para testes de navegador, encerrada junto com este processo.
import {spawn} from 'node:child_process'
import './server.mjs'
const log=console.log
console.log=(...args)=>{
 log(...args)
 if(!String(args[0]).startsWith('http://127.0.0.1:'))return
 const proc=spawn('python',['-B','event-preview/browser.py',args[0].split(' ')[0]],{stdio:'inherit',windowsHide:true})
 proc.on('error',()=>process.exit(1))
 proc.on('exit',code=>process.exit(code??1))
}
