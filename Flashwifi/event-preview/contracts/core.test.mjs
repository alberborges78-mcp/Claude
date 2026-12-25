import test from 'node:test'
import assert from 'node:assert/strict'
import {cents,totals,plan,receive,words,taxId,financial,bills,serial,csv} from './core.mjs'
const sample={mode:'Pacote fechado',gross:'R$ 1.000,00',parts:3,due:'2026-01-31',items:[{qty:3,price:'100,00'}]}
test('CPF e CNPJ tradicionais',()=>{
 assert.ok(taxId('123.456.789-09')&&taxId('111.444.777-35'))
 assert.ok(taxId('11.222.333/0001-81',true)&&taxId('12.345.678/0001-95',true))
 for(const id of ['111.111.111-11','123.456.789-00','x'])assert.ok(!taxId(id))
})
test('centavos, pacote, acréscimos, desconto percentual e desconto fixo',()=>{
 assert.equal(cents('R$ 1.000,09'),100009)
 assert.throws(()=>cents('-1,00'));assert.throws(()=>cents('1,005'))
 assert.equal(totals(sample).total,100000)
 assert.equal(totals({...sample,mode:'Itens',discount:'50,50',plus:'10,00',travel:'5,00'}).total,26450)
 assert.equal(totals({...sample,gross:'0,05',discountType:'%',discount:'10'}).total,4)
 assert.throws(()=>totals({...sample,discountType:'%',discount:'101'}))
})
test('vencimentos em meses curtos, entrada, resto e saldo exato',()=>{
 const r=plan({...sample,entry:'100,01',entryDate:'2026-01-01'})
 assert.deepEqual(r.map(x=>x.amount),[10001,30000,30000,29999])
 assert.deepEqual(r.map(x=>x.due),['2026-01-01','2026-01-31','2026-02-28','2026-03-31'])
 assert.equal(r.reduce((s,x)=>s+x.amount,0),100000)
})
test('parciais, duplicidade, atraso, quitação e cancelamento financeiro separado',()=>{
 const d={total:100000,plan:plan({...sample,parts:1,due:'2099-01-01'})}
 const c={versions:[{data:d}],payments:[],status:'Cancelado'}
 assert.equal(financial(c),'Pendente')
 assert.equal(bills(c,'2100-01-01')[0].status,'Vencido')
 const add=(v,ref)=>receive(c,0,v,'2026-01-01','Pix',ref)
 add(1,'a');assert.equal(financial(c),'Parcialmente pago')
 assert.throws(()=>add(1,'a'));assert.throws(()=>add(100000,'b'))
 add(99999,'c');assert.equal(financial(c),'Quitado')
 c.voided=true;assert.equal(financial(c),'Cancelado');assert.throws(()=>add(1,'d'))
})
test('extenso, sequência anual e CSV',()=>{
 assert.equal(words(100001),'mil reais e um centavo')
 assert.equal(words(100000000),'um milhão de reais')
 assert.equal(words(13592),'cento e trinta e cinco reais e noventa e dois centavos')
 const st={seq:{}}
 assert.notEqual(serial(st,'FW'),serial(st,'FW'))
 assert.ok(csv([['=1+2']]).includes("'=1+2"))
})
