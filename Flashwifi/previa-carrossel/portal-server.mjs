import http from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/portal.js', ['portal.js', 'text/javascript; charset=utf-8']],
  ['/qr.js', ['qr.js', 'text/javascript; charset=utf-8']],
  ['/carousel-public.js', ['carousel-public.js', 'text/javascript; charset=utf-8']],
  ['/fundo.webp', ['fundo.webp', 'image/webp']]
]);
const publicOrigin = 'https://wifi.sevenservicos-ap.com.br';

http.createServer(async (req, res) => {
  if (req.method !== 'GET') return res.writeHead(405).end();
  const { pathname } = new URL(req.url, 'http://127.0.0.1:5182');
  try {
    const file = files.get(pathname);
    if (file) {
      const content = await readFile(new URL('../portal/' + file[0], import.meta.url));
      return res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-store' }).end(content);
    }
    if (pathname === '/plans' || pathname === '/portal-carousel' ||
        /^\/portal-carousel\/[a-z0-9-]+(?:\/cover)?$/i.test(pathname)) {
      const response = await fetch(publicOrigin + pathname, {
        signal: AbortSignal.timeout(10000),
        headers: req.headers.range ? { Range: req.headers.range } : {}
      });
      const headers = { 'Cache-Control': 'no-store' };
      for (const name of ['content-type', 'content-range', 'accept-ranges']) {
        if (response.headers.has(name)) headers[name] = response.headers.get(name);
      }
      return res.writeHead(response.status, headers).end(Buffer.from(await response.arrayBuffer()));
    }
    res.writeHead(404).end();
  } catch {
    res.writeHead(502).end('Dados da previa indisponiveis.');
  }
}).listen(5182, '127.0.0.1');
