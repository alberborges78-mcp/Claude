import test from 'node:test'
import assert from 'node:assert/strict'
import {pdfFilename} from './core.mjs'
const sample=Object.freeze({name:'Aniversário: "João" / Belém?',client:{name:'Márcia<>|*\\ Silva.'}})
const receipt=Object.freeze({kind:'Recibo',hash:'1234567890abcdef'})
const contract=Object.freeze({...receipt,kind:'Contrato'})
test('recibo usa evento e contrato usa contratante, sem caracteres Windows',()=>{
 assert.equal(pdfFilename(receipt,sample),'RECIBO-Aniversário João  Belém.pdf')
 assert.equal(pdfFilename(contract,sample),'CONTRATO-Márcia Silva.pdf')
 assert.equal(pdfFilename(receipt,{name:'Festa da Conceic\u0327a\u0303o'}),'RECIBO-Festa da Conceição.pdf')
})
test('campos vazios, controles, nomes extensos e Unicode',()=>{
 assert.equal(pdfFilename(receipt,{name:'\u0000?*.. '}),'RECIBO-Evento.pdf')
 assert.equal(pdfFilename(contract,{}),'CONTRATO-Contratante.pdf')
 const long=pdfFilename(contract,{client:{name:'Ó'.repeat(241)+'🌿'.repeat(20)}})
 assert.ok(long.length<=255&&long.isWellFormed()&&long.endsWith('.pdf'))
 assert.equal(pdfFilename(receipt,{name:'CON'}),'RECIBO-CON.pdf')
})
test('demais tipos preservam nome anterior',()=>{
 for(const kind of ['Termo','Relatório','Aditivo'])assert.equal(pdfFilename({...receipt,kind},sample),kind+'-1234567890ab.pdf')
})
