// Servidor local para /api/directo y /api/partido mientras se desarrolla con `ng serve` (proxy.conf.json lo enlaza).
// En Vercel no se usa: allí la función vive en api/directo.mjs.
import { createServer } from 'node:http';
import { GET as directo } from '../api/directo.mjs';
import { GET as partido } from '../api/partido.mjs';

const PUERTO = 4300;
createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PUERTO}`);
  const fn = url.pathname === '/api/directo' ? directo : url.pathname === '/api/partido' ? partido : null;
  if (!fn) {
    res.writeHead(404).end();
    return;
  }
  const r = await fn(new Request(url));
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(await r.text());
}).listen(PUERTO, () => console.log(`API local en http://localhost:${PUERTO} (/api/directo y /api/partido)`));
