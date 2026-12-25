const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');

const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    value: id === 'email' ? 'fixture@example.com' : '', hidden: true, checked: id === 'privacy',
    focus() {}, select() { this.selected = true; },
    hasAttribute(name) { return Object.hasOwn(this,name); },
    textContent: '', addEventListener() {}, removeAttribute(name) { delete this[name]; }
  });
  return elements.get(id);
}
let submitted, copied, destination;
const context = {
  console, Response, URLSearchParams, crypto: require('node:crypto').webcrypto,
  document: { getElementById: element }, history: { replaceState() {} },
  URL, AbortController,
  navigator: { userAgent: 'fixture', clipboard: { async writeText(value) { copied = value; } } },
  location: { origin:'https://portal.invalid', assign(url) { destination = url; },
    hash: '#mac=02:00:00:00:01:23', pathname: '/' },
  localStorage: { getItem(key) {
    if (key.endsWith('-order')) return JSON.stringify({id:'fixture-order',plan:'5m'});
    return null;
  }, setItem() {}, removeItem() {} },
  setTimeout() {}, clearTimeout() {},
  fetch: async (path, init) => {
    if (path === '/payments/orders') {
      submitted = JSON.parse(init.body);
      return Response.json({ qr_code:'000201-fixture-pix' });
    }
    return Response.json({ payment_status:'pending', payment_expires_at:new Date(Date.now()+300000).toISOString().slice(0,19).replace('T',' ') });
  }
};
runInNewContext(readFileSync('portal/qr.js','utf8'),context);
runInNewContext(readFileSync('portal/portal.js','utf8'),context);
(async () => {
  await runInNewContext('createPix()',context);
  assert.equal(submitted.privacy_notice_acknowledged,true);
  assert.equal(element('qr').hidden,false);
  assert.ok(element('qr').src.startsWith('data:image/gif;base64,'));
  assert.equal(element('code').value,'000201-fixture-pix');
  await element('copy').onclick();
  assert.equal(copied,'000201-fixture-pix');
  const login = new URL(destination);
  assert.equal(login.pathname,'/login');
  assert.equal(login.searchParams.get('username'),'T-02:00:00:00:01:23');
  assert.equal(login.searchParams.get('dst'),'https://portal.invalid/#mac=02:00:00:00:01:23');
  destination = undefined;
  context.navigator.clipboard.writeText = async () => { throw Error('denied'); };
  await element('copy').onclick();
  assert.equal(destination,undefined);
  assert.equal(element('code').selected,true);
  assert.equal(element('bank-access').hidden,false);
  runInNewContext(`showReceipt({ order_id:'fixture-order', access_active:true,
    receipt:{amount_cents:100,duration_seconds:300,confirmed_at:'2026-11-10 20:00:00',provider_reference:'FW-fixture'}})`,context);
  assert.equal(element('duration').textContent,'5 min');
  assert.equal(element('provider').textContent,'FW-fixture');
  assert.equal(element('pix').hidden,true);
  console.log('Portal exibe QR local e comprovante de 5 minutos a partir das respostas da API.');
})().catch(error=>{console.error(error);process.exitCode=1;});
