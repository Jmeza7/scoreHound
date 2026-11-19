# scoreHound

Web de resultados de **LaLiga, Premier League, Championship, Champions League, NFL, NBA y LoL Esports** para Juan y un grupo de amigos (pública, uso privado, sin anuncios, no comercial). En v2 se rediseña como **revista**.

**Lee `ROADMAP.md` antes de trabajar.** Es la fuente de verdad del alcance: trabaja SOLO en la fase ACTIVA y apunta lo demás en «Ideas para después».

## Quién la usa y cómo
- Juan y sus amigos, sobre todo **desde el móvil**. Mobile-first siempre.
- Idioma de la interfaz: **español de España**. Nombres de equipos en español cuando es lo habitual (Atlético de Madrid, FC Barcelona, Athletic Club).
- Zona horaria: Europe/Madrid. Los datos van en UTC y la interfaz los muestra en hora de Madrid.

## Stack
- **Angular 22** (standalone, signals, `@if/@for`), TypeScript estricto. Juan es senior en Angular: código idiomático, sin NgModules.
- Estilos: SCSS con design tokens en CSS custom properties (OKLCH). Sin librerías de componentes.
- Despliegue: **Vercel Hobby** (gratis), `https://scorehound.vercel.app`. Push a `main` = producción. Repo privado `Jmeza7/scoreHound`.

## Arquitectura de datos (v2)
Contrato completo en `docs/data-contract.md`. No cambies la forma de los JSON sin actualizarlo.
- **Fuente:** API pública de ESPN (no oficial, sin clave). **Cero datos inventados**: si falta algo, se muestra que falta.
- **Sync diario** → `public/data/`: `scripts/sync/index.mjs` (Node 22, sin dependencias) descarga calendario (14 días atrás y 21 adelante), resultados, clasificaciones y equipos; valida (`scripts/sync/valida.mjs`) y escribe JSON estáticos. Lo ejecuta GitHub Actions (`.github/workflows/sync-datos.yml`) a las 08:00 y 22:45 UTC y hace commit solo si hay cambios; Vercel redespliega. Si una liga falla, se conserva su último dato bueno y `estado.json` lo marca. Ejecutarlo a mano: `node scripts/sync/index.mjs` (o «Run workflow» en GitHub).
- **Directo** → `GET /api/directo` (`api/directo.mjs`): partidos de hoy, con caché en el CDN de Vercel de 30 s (`s-maxage=30, stale-while-revalidate=30`), así que ESPN se consulta como mucho cada 30 s por región, haya los usuarios que haya. En local: `npm run api` (puerto 4300) junto a `npm start`; `proxy.conf.json` los enlaza.
- **Partido a fondo** → `GET /api/partido?liga=&id=` (`api/partido.mjs`, formato en `api/_lib/detalle.mjs`): cronología, stats de equipo y de cada jugador, del `summary` de ESPN. Solo se pide al abrir el panel «Estadísticas»; caché en el CDN de 24 h si el partido ha terminado y 30 s si está en juego (el panel refresca cada 30 s solo en juego y con la pestaña visible).
- **Formato de partido único** para el sync y el directo: `api/_lib/partido.mjs`.
- **Reglas de coste (no negociables):** el cliente solo hace polling del directo si hay partidos en juego y lo pausa con la pestaña oculta. El directo de fantasy (`datos/fantasy-en-vivo.service.ts`) sigue la misma regla: solo con partidos de la NFL en juego y la pestaña visible, cada 30 s, del navegador a la API pública de Sleeper (nada pasa por Vercel). Las imágenes no pasan por el optimizador de Vercel. Objetivo: menos del 25 % de cualquier límite de Hobby.
- **Rutina de los lunes: RETIRADA** (17 nov 2026). La rutina en la nube «scoreHound: datos de los lunes» está en pausa y ya no es fuente de datos ni capa editorial.
- La interfaz (Angular) lee `public/data/` con señales (`src/app/datos/`); el formato v1 (`data/*.json`) ya está borrado.
- Inicio tipo videojuego (`piezas/inicio-juego.ts`, `src/juego.css`): la intro sale una vez por sesión al entrar en `/` sin parámetros, y el menú de cartas al pulsar el logo de la barra. Encima de las cartas, «Mientras dormías» (por la mañana) o «Lo último»: lo terminado en las últimas 14 h (o 48) de todos los deportes (en «Lo último» las dos oes son los ojos del sabueso; en «Mientras dormías», el sabueso de la intro duerme y se despierta de un respingo); cada ficha abre su partido con `?d=…&p=<id>`.
- Escenario: el resultado va en grande entre los dos escudos (el titular ya no lo repite). Directo: con un partido en juego, el escenario lleva el aviso «En directo · minuto» y un titular de cómo va. Al cambiar un marcador, destello con el color del que marca; en fútbol y NFL, además, su grito y su autor («¡Gol! · Simeone · 10'», «¡Field goal! · Drew Stevens»), sacados de la última jugada de anotación de `/api/partido`, y suena el efecto de ese deporte. `?demo=directo` repite el último partido jugado de la liga elegida con sus datos reales (goles, jugadas de la NFL o cuartos de la NBA), un paso cada 6 s, sin tocar nada guardado; vive en `datos/demo-directo.service.ts` y vale en cualquier página (la liga sale de `?d=`). Fuera de la portada, cada gol, TD o final de cuarto de la NBA sale como aviso arriba en el centro (`piezas/avisos-directo.ts`), 7 s, y al tocarlo abre el partido. La música de fondo va al 16 % para que el efecto del gol se oiga encima.
- **LoL Esports** → un deporte más de la portada (`?d=lol`), con las ligas `lolint` (Mundial y MSI), `lcs`, `lec`, `lck` y `lpl` en el mismo formato que las demás. Las escribe el sync (`scripts/sync/lol.mjs`) desde Leaguepedia (API Cargo pública, sin clave, CC BY-SA 3.0); fuera de temporada se ve la anterior. Sin directo ni «Estadísticas». Cada equipo lleva la plantilla de su último torneo y la temporada que viene (fichajes y salidas oficiales y rumores abiertos, de las tablas de Leaguepedia, que citan su fuente: Sheep Esports, X…); en la portada, la sección «Equipos» de cada liga. Sheep Esports no se lee directamente (bloquea a los clientes automáticos y se reserva los derechos). A mano: `node scripts/sync/index.mjs --solo-lol`. Nunca la API de lolesports.com: su clave es de su web.
- Páginas: la portada (`/`, tipo app, con `?d=` para el deporte y `?equipo=` para abrir una ficha), `/fantasy` (pestañas con `?vista=`) y `/creditos`; `/lol` redirige a `/?d=lol`. Todas son un `<main class="app">` con la barra común (`piezas/barra.ts`) y el pie (`piezas/pie.ts`); el sistema visual está en `src/inicio.css` (y `src/fantasy.css`). Las antiguas secciones `/futbol`, `/nba`, `/nfl` y `/equipos` y el kit de taste (`public/assets`) se borraron el 18 nov 2026: las rutas viejas redirigen a la portada.

## Diseño
- Dirección: **la revista** (ver `ROADMAP.md`). El diseño v1 «Videomarcador» está **descartado**.
- Skills de diseño (desde el 18 nov 2026): **interface-design** (`.claude/skills/interface-design`) para la estructura y el sistema de la interfaz (la portada es una pantalla tipo app, inspirada en `inspiration/webinspiration.mp4`) y **frontend-design** para la dirección visual; **design-critique** e **Impeccable** para revisar. Movimiento: **transitions-dev** (recetas CSS listas: números que cambian, toasts, pestañas, skeletons, textos que entran), **ui-animation** (qué animar y qué no, y sonido de interfaz), **motion-design** (coreografía y personalidad, para el inicio), **GSAP** y **Emil Kowalski** (`emil-design-eng`). **taste** queda fuera del proyecto (su kit se borró el 18 nov 2026). Las skills se reinstalan con `npx skills install` (lee `skills-lock.json`).
- Movimiento: con los criterios de Emil Kowalski (ease-out, menos de 300 ms en la interfaz, solo transform y opacity); WAAPI o CSS primero y GSAP solo si hace falta. Con `prefers-reduced-motion`, fundidos simples.
- Imágenes: solo Wikimedia Commons, Unsplash, Pexels, logos y headshots de ESPN o generadas por IA, cada una con su entrada en el registro de créditos. Excepción (pedida por Juan el 18 nov 2026): los escudos de los equipos de LoL y los logos de la LCK y la LPL, de Leaguepedia, enlazados (no descargados) y citados en Créditos. Cutouts de futbolistas: fotos de Wikimedia Commons con el fondo quitado (CC BY-SA: crédito y misma licencia para el recorte). ESPN no tiene fotos de futbolistas; sí de NBA y NFL.
- Sonido activado por defecto, control de silencio siempre visible, preferencia en localStorage, efectos libres de derechos con crédito. Pocos efectos: solo al llegar a un deporte, en goles/TD del directo y avisos de fantasy, y en los controles con `data-sonido` (abrir estadísticas o resumen, cuadro, directo), como mucho uno cada 4 s. Nada de sonido en pestañas, listas ni filas.
- Sonidos por deporte: `public/soundtrack/<deporte>/` (música de fondo en bucle) y `public/soundeffects/<deporte>/` (los que empiezan por «llegada» suenan al llegar; el resto, en los controles con `data-sonido`). Créditos en un `creditos.txt` por subcarpeta. `scripts/sonidos.mjs` escribe `public/sonidos.json` antes de `start` y `build`. Solo audio (mp3, m4a, ogg…): un .mp4 de vídeo se convierte con `ffmpeg -i x.mp4 -vn -c:a copy x.m4a`.
- El nombre de la app se escribe siempre **scoreHound** (s minúscula, H mayúscula).
- Accesibilidad: contraste AA, foco visible, `prefers-reduced-motion`, tablas con `<caption>`/`<th>`. Modo claro y oscuro.
- Cuando pida "refinar", mantén el diseño y mejóralo; "rediseñar" significa cambiarlo.

## Reglas de trabajo
- Antes de un cambio grande, propón el plan en pocas líneas.
- Comprueba cada pantalla a 390 px y a 1280 px de ancho (el navegador de Claude o Playwright).
- `npm run build` debe pasar antes de cada commit.
- Commits pequeños y en español.
