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

## De dónde salen los datos
Una tarea programada de Claude se ejecuta de lunes a viernes a las 7:42 (Madrid). Busca resultados, clasificaciones y vídeos, escribe los JSON de `data/` y hace commit en este repo. Vercel redespliega solo con cada commit.
- Lunes: LaLiga, Premier, Championship, NFL (domingo + MNF), NBA del fin de semana.
- Martes: NBA + Monday Night Football.
- Miércoles / jueves: Champions (si hubo) + NBA.
- Viernes: NFL del jueves (TNF) + NBA.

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
