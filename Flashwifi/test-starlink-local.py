import urllib.request as u, ssl, json, base64
base='https://127.0.0.1:8788'
ctx=ssl._create_unverified_context()
headers={'Authorization':'Basic '+base64.b64encode(b'admin:FlashwifiLocalPreviewOnly2026').decode(),'Origin':base,'Content-Type':'application/json'}
def req(path,body=None):
 with u.urlopen(u.Request(base+path,headers=headers,data=None if body is None else json.dumps(body).encode()),context=ctx,timeout=10) as r:
  return json.load(r)
path='/admin/api/starlink-costs'
for date,days,cents in [('2026-12-06',15,30000),('2026-12-11',10,20000),('2026-12-16',5,10000),('2026-12-20',1,2000),('2026-12-21',31,60000),('2026-12-22',30,58065)]:
 q=req(path+'?date='+date)['quote']
 assert (q['days'],q['estimate_cents'])==(days,cents),q
 print(date,days,cents,'OK')
r=req(path+'?date=2026-12-06')
print('Existing local cycle:',r['cycles'])
print('Existing local expenses:',r['expenses'])
assert req('/admin/api/sales?period=today')['totals']['revenue']==0
print('Sales OK')
req('/admin/api/overview')
print('Overview OK')
for desc,cents in [('Transporte',5000),('Energia',2000),('Manutencao',1000)]:
 if not any(e['description']==desc and e['amount_cents']==cents for e in r['expenses']):
  assert req(path,{'action':'expense','date':'2026-12-06','description':desc,'amount_cents':cents})['ok']
r=req(path+'?date=2026-12-06')
assert sum(e['amount_cents'] for e in r['expenses'])==8000
print('Expenses 8000 OK')
assert any(c['start_date']=='2026-11-21' and c['estimate_cents']==30000 for c in r['cycles']),r['cycles']
print('Recorded activation 30000 OK')
