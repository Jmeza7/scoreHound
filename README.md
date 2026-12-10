# scoreHound

Resultados de LaLiga, Premier, Championship, Champions, NFL y NBA. https://scorehound.vercel.app

- Alcance y fases: `ROADMAP.md` (fuente de verdad).
- Temporadas pasadas de fútbol (partidos CC0 y clasificaciones finales): `data/historico/`, con sus fuentes en `data/historico/FUENTES.json`.
- Formato de los datos: `docs/data-contract.md`.

## Desarrollo

Necesitas Node.js 22 o superior.

```bash
npm install
npm run api     # directo en local (puerto 4300)
npm start       # app en http://localhost:4200 (usa proxy.conf.json para /api)
```

## Datos

- Sync diario desde ESPN: `node scripts/sync/index.mjs` escribe `public/data/`. En producción lo ejecuta GitHub Actions (`.github/workflows/sync-datos.yml`) a las 08:00 y 22:45 UTC; también se puede lanzar a mano con «Run workflow».
- Directo: `api/directo.mjs` (función de Vercel, caché CDN de 30 s).

## Licencia

MIT (ver `LICENSE`). Los datos de `data/historico/` llevan la licencia de su fuente.
