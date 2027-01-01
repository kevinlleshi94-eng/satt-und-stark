// Kleiner Server zum lokalen Ausprobieren: npm start
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root = import.meta.dirname, port = process.env.PORT || 4173;
const types = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(root, p === '/' ? 'index.html' : p);
    const type = types[path.extname(file)];
    if (!file.startsWith(root + path.sep) || !type) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': type + (type.startsWith('text') ? '; charset=utf-8' : ''), 'cache-control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Nicht gefunden'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
