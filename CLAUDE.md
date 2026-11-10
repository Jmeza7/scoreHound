# scoreHound

Web personal de Juan con el resumen deportivo de cada mañana: resultados, clasificaciones y vídeos de highlights de **LaLiga, Premier League, Championship, Champions League, NFL y NBA**. Una sección por competición y una portada "Hoy" con lo mejor del día.

## Quién la usa y cómo
- Un solo usuario (Juan), sobre todo **desde el móvil por la mañana**. Mobile-first siempre.
- Idioma de la interfaz: **español de España**. Nombres de equipos en español cuando es lo habitual (Atlético de Madrid, FC Barcelona, Athletic Club).
- Zona horaria: Europe/Madrid. Las horas de partidos de EE. UU. se muestran en hora de Madrid.

## Stack
- **Angular 20+** (standalone components, signals, control flow `@if/@for`), TypeScript estricto. Juan es senior en Angular: código idiomático, sin NgModules.
- Estilos: SCSS con design tokens en CSS custom properties. Sin librerías de componentes pesadas.
- Despliegue: **Vercel** (igual que su proyecto Liga Caiman). Build estático / prerender.
- Los datos se leen de `data/*.json` (ver `docs/data-contract.md`). La app **no llama a APIs deportivas en el navegador**.
- **Marcadores en directo**: la función de Vercel `api/directo.mjs` consulta la API pública (no oficial) de ESPN y la cachea 30 s; la app solo llama a `/api/directo` cada 30 s con la pestaña visible. El bloque «En directo» solo aparece si hay partidos en juego. En local: `npm run api` (puerto 4300) junto a `npm start`; `proxy.conf.json` los enlaza.

## De dónde salen los datos
Una rutina de Claude en la nube («scoreHound: datos de los lunes») se ejecuta **los lunes a las 7:42** (Madrid). Cubre todo lo jugado desde la edición anterior (normalmente la semana de lunes a domingo) en las seis competiciones, escribe los JSON de `data/`, comprueba el build y hace commit y push a `main`. Vercel redespliega solo con cada commit. Entre semana, lo que pasa en vivo lo cubre el bloque «En directo».

No cambies la forma de los JSON sin actualizar `docs/data-contract.md` y avisar a Juan, porque la tarea diaria depende de ese formato.

## Diseño
- Lee `docs/design-brief.md` antes de tocar cualquier pantalla.
- El skill de diseño del proyecto es **Hallmark** (`/hallmark …`, en `.claude/skills/hallmark`). Es una app (pantallas de uso), así que aplica su modo *App screens*. El contexto de producto está en `PRODUCT.md` y el sistema visual en `DESIGN.md`, cuando exista. No uses otros skills de dirección visual a la vez.
- Dirección visual elegida: **Videomarcador** (`explorations/a-videomarcador.html`): dígitos LED de matriz de puntos sobre panel negro, un color por liga, el perdedor atenuado. Las exploraciones son referencia de dirección, no código final: tienen tics que el linter de Hallmark marca.
- Navegación: una pestaña por competición (además de Hoy), para que cada pantalla vaya menos cargada.
- Cuando pida "refinar", mantén el diseño y mejóralo; "rediseñar" significa cambiarlo. No confundas uno con otro.
- El nombre de la app se escribe siempre **scoreHound** (s minúscula, H mayúscula).
- `docs/prototipo-v1.html` es el primer prototipo: sirve de referencia de contenido y estructura, **no** de estilo final.
- Accesibilidad: contraste AA, foco visible, `prefers-reduced-motion`, tablas con `<caption>`/`<th>`.
- Modo claro y oscuro.

## Reglas de trabajo
- Antes de un cambio grande, propón el plan en pocas líneas.
- Comprueba cada pantalla a 390 px y a 1280 px de ancho (el navegador de Claude o Playwright).
- `npm run build` debe pasar antes de cada commit.
- Commits pequeños y en español.
