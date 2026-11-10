// Servidor local para /api/directo mientras se desarrolla con `ng serve` (proxy.conf.json lo enlaza).
// En Vercel no se usa: allí la función vive en api/directo.mjs.
import { createServer } from 'node:http';
import { GET } from '../api/directo.mjs';

const PUERTO = 4300;
createServer(async (req, res) => {
  if (!req.url?.startsWith('/api/directo')) {
    res.writeHead(404).end();
    return;
  }
  const r = await GET();
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(await r.text());
}).listen(PUERTO, () => console.log(`API de directo en http://localhost:${PUERTO}/api/directo`));
