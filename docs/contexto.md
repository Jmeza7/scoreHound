# scoreHound: contexto para quien entre a trabajar

Estado a 7 de diciembre de 2026. Para el detalle de reglas, lee también `CLAUDE.md` (instrucciones de trabajo), `ROADMAP.md` (alcance y decisiones) y `docs/data-contract.md` (formato de los datos).

## Qué es

Una web de resultados deportivos para Juan y un grupo de amigos: pública, de uso privado, sin anuncios y no comercial. Cubre LaLiga, Premier League, Championship, Champions League, NBA, NFL y LoL Esports (Mundial/MSI, LCS, LEC, LCK, LPL), más un apartado de Fantasy de la NFL conectado a Sleeper.

- **Producción:** https://scorehound.vercel.app (Vercel Hobby, gratis).
- **Repositorio:** `Jmeza7/scoreHound` en GitHub, privado. **Push a `main` = despliegue a producción.**
- **Uso real:** sobre todo desde el móvil. Interfaz en español de España, horas en Europe/Madrid.
- **Nombre:** siempre «scoreHound» (s minúscula, H mayúscula); solo el título de la pestaña dice «ScoreHound».

## Dónde está el código

- **Carpeta de trabajo real:** `C:\Users\juanj\Documents\scoreHound` (tiene el git).
- `C:\Users\juanj\OneDrive\Documentos\scoreHound` es una copia **sin git**: no trabajes ahí.
- Rama única: `main`. No hay ramas de trabajo ni PRs; se hace commit en `main` y se sube cuando Juan lo aprueba.

## Regla de oro con producción

**No subas nada a `main` sin el OK explícito de Juan para esa subida concreta.** Aprobar un plan no es aprobar la subida. Lo normal: hacer commits locales, enseñarle el cambio en local y subir cuando diga «súbelo». Antes de subir: `git pull --rebase` (el sync automático hace commits de datos en `main`) y `npm run build`.

## Stack

- **Angular 22**: componentes standalone, signals, `@if`/`@for`, TypeScript estricto. Sin NgModules ni librerías de componentes.
- **Estilos:** CSS global con tokens en custom properties (`src/styles.css`, `src/inicio.css`, `src/fantasy.css`, `src/juego.css`, cargados en ese orden: ojo, a igual especificidad gana el último).
- **API:** dos funciones de Vercel en `api/` (Node, sin dependencias).
- **Datos:** JSON estáticos en `public/data/`, generados por un script de Node 22 en GitHub Actions.
- **Dependencia notable:** `tesseract.js` (solo para Apuestas, cargado bajo demanda).

## Cómo arrancarlo en local

```
npm install
npm run api      # API del directo y del partido en el puerto 4300 (scripts/api-dev.mjs)
npm start        # Angular en http://localhost:4200 (proxy.conf.json enlaza /api con el 4300)
npm run build    # tiene que pasar antes de cada commit
```

`prestart`/`prebuild` ejecutan `scripts/sonidos.mjs`, que escribe `public/sonidos.json` a partir de las carpetas de sonido. También hay `.claude/launch.json` con las configuraciones `app` y `api`.

## Cómo llegan los datos

1. **Sync programado** (`scripts/sync/index.mjs`, sin dependencias): baja de la API pública no oficial de ESPN el calendario (14 días atrás y 21 adelante), resultados, clasificaciones, equipos, líderes, noticias, bajas, forma, vídeos y la ficha de cada equipo con su temporada de liga entera. Valida (`scripts/sync/valida.mjs`) y escribe `public/data/`. LoL sale de Leaguepedia (`scripts/sync/lol.mjs`). Lo ejecuta `.github/workflows/sync-datos.yml` (cron 08:00 y 22:45 UTC; GitHub los retrasa a menudo) y hace commit solo si cambia algo. Si una liga falla, se queda su último dato bueno y `estado.json` lo marca. A mano: `node scripts/sync/index.mjs` (o `--solo-lol`).
2. **Directo** (`api/directo.mjs` → `GET /api/directo`): partidos de hoy **y de ayer** (para cerrar los que el sync guardó a medias), con 30 s de caché en el CDN. El navegador solo lo consulta si hay partidos en juego y la pestaña está visible.
3. **Partido a fondo** (`api/partido.mjs` → `GET /api/partido?liga=&id=`): cronología y estadísticas, solo al abrir «Estadísticas».
4. **Fantasy:** directamente del navegador a la API pública de Sleeper (no pasa por Vercel).

El formato de partido es común al sync y al directo: `api/_lib/partido.mjs`. **No cambies la forma de los JSON sin actualizar `docs/data-contract.md`.**

**Movimiento en la clasificación** (▲/▼): lo escribe el sync en cada fila (`mov: { antes, partido }`, `scripts/sync/movimientos.mjs`) comparando con la tabla del sync anterior. La web solo lo lee. Antes se recalculaba en la web y daba números sin sentido.

## Mapa del código (`src/app/`)

| Carpeta | Qué hay |
|---|---|
| `inicio/` | La portada (`/`, con `?d=` deporte, `?equipo=` ficha, `?p=` partido): escenario con el partido destacado, columna de escudos (clasificación), «Partidos» por día o por jornada, clasificación, estadísticas, laterales. Es el archivo más grande (`inicio-page.ts/html`). |
| `hoy/` | La página «Hoy» (`/hoy`): todo lo de hoy de todos los deportes, línea del día, filtros. |
| `fantasy/` | `/fantasy`, con pestañas `?vista=`. |
| `apuestas/` | Bloqueada (la ruta redirige a la portada). |
| `creditos/` | `/creditos`, registro de créditos de fotos, sonidos y datos. |
| `piezas/` | Componentes compartidos: barra, pie, ficha del equipo, ficha del partido, calendario, intro/menú tipo videojuego (`inicio-juego.ts`), cuadros de playoffs y LoL, avisos del directo… |
| `datos/` | Servicios y lógica: `datos.store.ts` (todo con signals; el directo se superpone a los datos estáticos), `directo.service.ts`, `sleeper.service.ts`, `sonido.service.ts`, `agrupar.ts` (jornadas, semanas y días), `tipos.ts` (tipos, ligas, campeones). |

## Qué hace hoy la app (funciones principales)

- **Intro tipo videojuego** al entrar en `/` (una vez por sesión, con una «puerta» para poder sonar), y menú de cartas al pulsar el logo. Encima de las cartas, «Mientras dormías» / «Lo último», con pestañas por deporte.
- **Portada por deporte:** escenario con el partido destacado (sus escudos y nombres abren la ficha del equipo), directo con destellos, gritos y sonido por gol o TD; avisos del directo fuera de la portada. Sin liga elegida, fútbol abre la que tenga un partido en juego.
- **Partidos:** por día o por jornada/semana (se recuerda). En el móvil, los resultados salen primero. Cada resultado dice cómo queda el equipo en la tabla («33.º ▼3»).
- **Clasificación** con ▲/▼ de puestos y zonas; cuadros de playoffs.
- **Ficha del equipo:** competiciones, estadísticas, plantilla y partidos (calendario con puntos verde/rojo/amarillo, jornada o semana del día, y «Ver todos los partidos» con Por jugar / Jugados y pestañas por competición).
- **Hoy:** tarjetas en juego / por jugar / terminados, frase del día, línea del día deslizable con tarjeta al pasar o tocar cada punto, filtro por deporte.
- **Fantasy (Sleeper):** tu liga en directo, matchups, tendencias, noticias; si tienes varias ligas, pestañas con estrella para marcar la principal.
- **Sonido:** música por deporte y efectos, activado por defecto, con control siempre visible en la barra.

### Modos de demostración (no tocan nada guardado)

- `?demo=directo`: repite el último partido de la liga elegida como si fuera en directo.
- `/fantasy?demo=fantasy`: usuario y ligas de Sleeper inventados.
- `/hoy?demo=domingo` (y `&hora=17:30`): el domingo pasado con sus partidos reales, con el reloj a esa hora.

## Reglas de trabajo (resumen de `CLAUDE.md`)

- **Mobile-first.** Comprueba cada pantalla a 390 px y a 1280 px.
- **Cero datos inventados:** si falta algo, se muestra que falta.
- **Coste:** nada de polling sin partidos en juego ni con la pestaña oculta; las imágenes no pasan por el optimizador de Vercel. Objetivo: menos del 25 % de cualquier límite del plan Hobby.
- **Imágenes:** solo Wikimedia Commons, Unsplash, Pexels, logos y fotos de ESPN, o generadas por IA, cada una con su crédito. Excepción: escudos de LoL y logos de LCK/LPL de Leaguepedia, enlazados y citados.
- **Estética:** oscura y elegante, con los ojos del sabueso, detalles en rojo y algo de humor en los textos. Nada de colmillos ni tono serio o corporativo. «Refinar» = mantener el diseño y mejorarlo; «rediseñar» = cambiarlo.
- **Código:** el cambio más pequeño que resuelva la tarea entera (skill «Ponytail», `.claude/skills/ponytail`), sin abstracciones ni opciones que nadie ha pedido.
- **Commits** pequeños y en español; `npm run build` en verde antes de cada uno.
- **Accesibilidad:** contraste AA, foco visible, `prefers-reduced-motion`, tablas con `<caption>`/`<th>`.
- Antes de un cambio grande, propón el plan en pocas líneas. En cambios de diseño, Juan suele querer ver opciones antes.

## Problemas conocidos y pendientes

1. **URGENTE: el sync de datos lleva días cancelándose.** Desde el 4 de diciembre casi todas las ejecuciones de «Sync de datos» acaban `cancelled` a los ~10 min: el workflow tiene `timeout-minutes: 10` y el sync ya tarda eso (la última que terminó bien, el 5 de diciembre a las 03:51 UTC, tardó 10 min 2 s). **Los datos de producción están congelados en el 5 de diciembre** (el directo sigue funcionando para hoy y ayer). Arreglo inmediato: subir el límite en `.github/workflows/sync-datos.yml` (por ejemplo a 20 min); después, mirar qué paso del sync se ha vuelto lento (fichas de equipo, vídeos o LoL, que va en serie con pausas).
2. **`ROADMAP.md` está desactualizado:** sigue marcando «FASE 1 — ACTIVA», aunque el trabajo ya va por la fase 5 y retoques posteriores. Conviene que Juan diga qué fase está activa.
3. **Ventana de datos en la ficha del equipo:** la liga tiene la temporada entera, pero copas y Champions solo los 14 días anteriores y 21 siguientes. «Ver todos los partidos» muestra pocos partidos de Champions por eso.
4. **Número de jornada en fútbol:** ESPN no lo da; la ficha lo cuenta por orden de partidos de liga (un aplazado jugado más tarde lo descuadraría).
5. **Movimiento ▲/▼:** depende de que haya un sync anterior con el que comparar; con el sync caído no se actualiza.
6. **Apuestas:** bloqueada a propósito («Próximamente») hasta decidir cómo leer la foto del boleto; en el móvil su botón se oculta.
7. **Descartado por Juan:** equipaciones de cada equipo (las webs de camisetas bloquean la lectura automática y tienen derechos).
8. **Idea sin hacer:** flechas ← → junto al título de la jornada en el móvil, para no bajar hasta la lista de jornadas.

## Cambios recientes (24 nov – 26 nov 2026)

Tras el primer fin de semana de uso real se hicieron, y están en producción: ▲/▼ de la clasificación (ahora desde el sync), liga en juego como portada de fútbol, liga principal en Fantasy, directo que cierra los partidos de ayer, jornada/semana en la ficha, calendario de la ficha con colores por resultado, página «Hoy», pestañas por deporte en el menú de inicio, resultados primero en el móvil, «Ver todos los partidos» en la ficha, y escudos del escenario pulsables. El historial completo está en `git log`.
