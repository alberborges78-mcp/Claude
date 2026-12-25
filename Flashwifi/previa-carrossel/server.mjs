import http from 'node:http';
import { readFile } from 'node:fs/promises';
const html = await readFile(new URL('./index.html', import.meta.url));
const port = Number(process.env.PORT || 5181);
http.createServer((req, res) => {
  if (req.method !== 'GET' || !['/', '/admin/plans'].includes(req.url)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
}).listen(port, '127.0.0.1');
