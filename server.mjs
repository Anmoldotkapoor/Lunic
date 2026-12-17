import http from 'node:http';
import { createReadStream, watch } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';

const root = dirname(fileURLToPath(import.meta.url));
const compress = promisify(gzip);
const types = { '.xml':'application/xml; charset=utf-8', '.txt':'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const reloadScript = `<script>new EventSource('/__lunic_events').onmessage=()=>location.reload();</script>`;

// Text is compressed once per file revision. Images already use WebP.
export function createLunicServer({ liveReload = true } = {}) {
  const clients = new Set();
  const textCache = new Map();
  const server = http.createServer(async (request, response) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { response.writeHead(400).end('Bad request'); return; }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed'); return;
    }
    if (pathname === '/__lunic_events') {
      if (!liveReload || request.method === 'HEAD') { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      response.write(': Lunic local live preview\n\n');
      clients.add(response);
      request.on('close', () => clients.delete(response));
      return;
    }
    let target = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
    // Serve generated pages from the current Pages build, never arbitrary text files.
    if (/^\/(?:[a-z-]+\.html|robots\.txt|sitemap\.xml)$/.test(pathname) && pathname !== '/index.html') {
      target = resolve(root, '_site', pathname.slice(1));
    } else if (/\.(xml|txt)$/.test(pathname) && !/^\/_site\/(?:robots\.txt|sitemap\.xml)$/.test(pathname)) {
      response.writeHead(404).end('Not found'); return;
    }
    const hidden = pathname.split('/').some(part => part.startsWith('.'));
    const extension = extname(target);
    if (!target.startsWith(`${root}${sep}`) || hidden || pathname.startsWith('/output/') || pathname.startsWith('/tests/') || !types[extension]) {
      response.writeHead(404).end('Not found'); return;
    }
    try {
      const info = await stat(target);
      if (!info.isFile()) throw new Error('Not a file');
      const isText = ['.html', '.css', '.js', '.json', '.svg', '.txt', '.xml'].includes(extension);
      const wantsGzip = isText && String(request.headers['accept-encoding'] || '').split(',').some(value => {
        const [encoding, ...parameters] = value.trim().split(';');
        return encoding === 'gzip' && !parameters.some(parameter => /^\s*q=0(?:\.0*)?\s*$/.test(parameter));
      });
      const etag = `W/"${info.size.toString(16)}-${info.mtimeMs.toString(16)}-${wantsGzip ? 'gzip' : 'raw'}-${liveReload ? 'live' : 'static'}"`;
      const headers = {
        'Content-Type': types[extension],
        // Revalidate source on every visit; unchanged files cost only a 304.
        'Cache-Control': isText || liveReload ? 'no-cache' : 'public, max-age=86400',
        ETag: etag,
        'X-Content-Type-Options': 'nosniff',
        ...(isText ? { Vary: 'Accept-Encoding' } : {})
      };
      if (String(request.headers['if-none-match'] || '').split(',').map(value => value.trim()).includes(etag)) {
        response.writeHead(304, headers).end(); return;
      }
      if (isText) {
        let cached = textCache.get(target);
        if (!cached || cached.modified !== info.mtimeMs || cached.size !== info.size) {
          let body = await readFile(target);
          if (extension === '.html' && liveReload) body = Buffer.from(body.toString().replace('</body>', `${reloadScript}</body>`));
          cached = { modified: info.mtimeMs, size: info.size, body, compressed: await compress(body) };
          textCache.set(target, cached);
        }
        const body = wantsGzip ? cached.compressed : cached.body;
        if (wantsGzip) headers['Content-Encoding'] = 'gzip';
        headers['Content-Length'] = body.length;
        response.writeHead(200, headers);
        response.end(request.method === 'HEAD' ? undefined : body);
      } else {
        response.writeHead(200, { ...headers, 'Content-Length': info.size });
        if (request.method === 'HEAD') response.end();
        else createReadStream(target).on('error', () => response.destroy()).pipe(response);
      }
    } catch {
      if (!response.headersSent) response.writeHead(404);
      response.end('Not found');
    }
  });
  server.reload = () => { for (const client of clients) client.write('data: reload\n\n'); };
  server.closePreview = () => { for (const client of clients) client.end(); };
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const server = createLunicServer();
  let reloadTimer;
  const watcher = watch(root, { recursive: true }, (_, filename) => {
    if (!filename || filename.split(sep).some(part => part.startsWith('.')) || ['output', 'tests', 'node_modules'].some(folder => filename.startsWith(folder))) return;
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(server.reload, 160);
  });
  server.listen(port, '127.0.0.1', () => console.log(`Lunic is in orbit.\nLocal: http://localhost:${port}\nLive preview reloads when source files change.`));
  function shutdown() { clearTimeout(reloadTimer);watcher.close();server.closePreview();server.close(() => process.exit(0)); }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
