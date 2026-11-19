# scoreHound v2 — ROADMAP

> Fuente de verdad del alcance. Claude Code: lee este archivo junto con `CLAUDE.md` antes de trabajar.
> Trabaja SOLO en la fase marcada como ACTIVA. Lo que se salga de ella va a «Ideas para después», no se implementa.
> Las decisiones de producto ya están tomadas aquí; las técnicas (arquitectura, librerías, estructura) son tuyas, pero propónmelas antes de cambios grandes.

## Contexto
- Web de resultados para Juan y un grupo de amigos. Pública, uso privado, no comercial, sin anuncios.
- Competiciones: LaLiga, Premier League, Championship, Champions League, NFL, NBA.
- Stack actual: Angular 22 (standalone, signals, `@if/@for`), TS estricto, SCSS + tokens en CSS custom properties (OKLCH). Sin librerías de componentes.
- Deploy: Vercel Hobby (gratis), push a `main` = producción.
- Datos v1: rutina semanal de Claude (lunes) que genera `data/*.json` + `api/directo.mjs` (ESPN, caché 30 s).
- Diseño v1 «Videomarcador» se DESCARTA por completo.

## Principios no negociables
1. **Cero datos inventados.** Si un dato no está, se muestra que no está.
2. **Gratis para siempre en Vercel Hobby:**
   - Directo con caché compartida en el CDN (`s-maxage` o equivalente): ESPN se consulta como máximo cada 30 s, sin importar cuántos usuarios haya.
   - El cliente solo hace polling si hay partidos en juego y lo pausa con la pestaña oculta (Page Visibility API).
   - Lo que no es en vivo (clasificaciones, líderes, plantillas, calendario) se genera con un cron diario como JSON estático.
   - Margen objetivo: menos del 25 % de cualquier límite mensual de Hobby.
3. **La rutina de Claude deja de ser la fuente de datos.** Los datos salen automáticamente de ESPN. Decide en la fase 1 si la rutina sigue como capa editorial opcional (frases, highlights) o se retira.
4. **Imágenes legales y con crédito:** solo Wikimedia Commons, Unsplash o Pexels, logos y headshots de la API de ESPN, o imágenes generadas por IA. Nada de fotos de agencia (Getty, AP, Reuters, prensa). Cada imagen tiene su entrada en `assets/CREDITS.md` (o JSON) con fuente, autor y licencia, y hay una página de créditos en la web.
5. **Nada de estética típica de webs hechas con Claude.** Usa skills de diseño de terceros (como Hallmark en v1). Propón cuáles antes de empezar.
6. Mobile first. Rendimiento cuidado: lazy loading por sección y animaciones que respeten `prefers-reduced-motion`.

## Dirección visual: la revista
- **Portada:** como una revista, con imágenes y los resultados más relevantes del momento (los favoritos primero).
- **Pasar página:** animación de pasar página para ir a cada sección de deporte.
- **Secciones de deporte (Fútbol, NBA, NFL)** con identidad propia cada una: tipografía, color, composición y **sonido propio**.
  - Fútbol: cutouts de jugadores mezclados con resultados actuales.
- Desde cada sección se accede a Clasificación, Equipos, Líderes, etc.
- **Páginas interiores** (clasificación, partido, equipo, liga): interfaz funcional y limpia, sin formato revista, coherente con la marca.
- **Sonido:** ACTIVADO por defecto. Control de silencio muy visible y siempre accesible, con la preferencia guardada en localStorage. Respeta la política de autoplay: suena desde la primera interacción. Efectos libres de derechos, también con su crédito.

---

## FASE 1 — Cimientos y rediseño  ⟵ ACTIVA
**Objetivo:** que la web esté siempre al día sola y luzca como la revista.

### Checklist de terminado
- [x] Datos de las 6 competiciones (resultados, calendario y clasificaciones) se actualizan automáticamente cada día sin intervención
- [x] Directo funcionando con las reglas de coste (caché CDN, solo con partidos en juego, pausa con la pestaña oculta)
- [x] Indicador visible de «actualizado hace X» y estados de carga, vacío y error
- [x] Decidido y documentado el futuro de la rutina de los lunes
- [x] Portada revista con resultados relevantes y favoritos primero (diseño v3 con taste)
- [x] Transición de pasar página entre la portada y las secciones Fútbol, NBA y NFL
- [x] Cada sección de deporte con estilo y sonido propios; sonido activado por defecto con control de silencio visible
- [x] Favoritos: marcar equipos (localStorage, sin login), que aparecen destacados en la portada y las secciones
- [x] Búsqueda de cualquier equipo de las 6 competiciones, con sus resultados recientes y próximos partidos
- [x] Registro de créditos de imágenes y sonidos, y página de créditos
- [x] Probado en móvil y escritorio; build y deploy en verde (18 nov 2026)
- [x] `CLAUDE.md` actualizado con la nueva arquitectura de datos

## FASE 2 — Profundidad
- [x] **Highlights:** el resumen en vídeo de ESPN dentro de la página; si no hay, su búsqueda en YouTube
- [x] **Página de partido** (panel «Estadísticas», no página aparte): marcador y parciales, cronología (goles con asistente, tarjetas, cambios; en la NFL, jugadas de anotación), stats de equipo y de cada jugador, también en directo
- [ ] **Página de liga:** clasificación y 3 líderes por liga
  - Fútbol: goleadores, asistentes, mejor portero
  - NFL: passing yards, rushing yards, receiving yards
  - NBA: puntos por partido, tapones, asistencias
- [x] **Ficha de equipo** (en la portada, no página aparte): competiciones con copas, plantilla, mejores jugadores, resultados y calendario. Falta la camiseta
- [ ] Todo accesible desde las tarjetas de partido, liga y equipo

## FASE 3 — Brackets
- [x] Bracket NBA «si terminara hoy», con play-in incluido
- [x] Bracket NFL «si terminara hoy», con los puestos y desempates de ESPN (playoffSeed)
- [x] Aviso visible de «Proyección, no oficial»

## FASE 4 — Fantasy (Sleeper)
- [x] Pestaña Fantasy: cada usuario introduce su nombre de usuario de Sleeper (API pública de solo lectura, sin login) y se guarda en localStorage
- [x] Ver sus ligas, su roster y el matchup de la semana (más noticias de fantasy de ESPN y tendencias de Sleeper)
- [x] Marcador de fantasy en vivo en día de partido: puntos de cada jugador que suben o bajan en directo, con el scoring de su liga (más rival de cada jugador, proyección, % de victoria, todos los matchups uno a uno, «Mis jugadores en directo» con sus jugadas y avisos en cualquier página)
- [ ] Puntos de fantasy visibles también dentro de las stats NFL de partidos y jugadores
- [x] Las mismas reglas de coste que el directo (solo con partidos de la NFL en juego y la pestaña visible; todo va del navegador a Sleeper, nada pasa por Vercel)

## FASE 5 — Pulido final (crítica de diseño del 18 nov 2026)
Crítica hecha con Design Critique. Skills: design-critique, frontend-design, impeccable e interface-design para el diseño; transitions-dev, ui-animation, motion-design, GSAP y Emil Kowalski para el movimiento.
- [x] **A. Arreglos rápidos:** imágenes nítidas (logos de liga a 500 px, estadios a 2560 px con srcset) y sonidos solo en momentos puntuales
- [x] **B. Inicio tipo videojuego** (`piezas/inicio-juego.ts`, `src/juego.css`; la carta de LoL queda «Muy pronto» hasta la E): el logo de scoreHound animado se convierte en los accesos a Fútbol, NFL, NBA, Fantasy y LoL; cada uno entra directo a su pantalla
- [x] **C. Rework visual de Fantasy** (pestañas con `?vista=`, caras de ESPN, iconos de jugada, donut de victoria, duelo por posición, barras en rankings, cifras que giran, avisos apilados): pestañas en vez de una página de 16 pantallas, fotos de jugadores, iconos de jugada, gráficos, avisos que no tapen nada, decimales coherentes, robot de Sleeper nítido
- [x] **D. Movimiento y pulido de toda la web:** marcadores y cuenta atrás que cambian cifra a cifra, el directo late, listas y escudos entran escalonados, el acento se funde al cambiar de deporte, la fila de ligas pegada solo aparece cuando está fija (sin selector repetido), `championship/noticias.json` vacío en vez de 404, y auditoría de Impeccable (contraste AA y textos de 11 px como mínimo)
- [x] **E. LoL Esports como cuarto deporte de la portada** (`?d=lol`, misma estructura que fútbol, NBA y NFL): Mundial y MSI, LCS, LEC, LCK y LPL con escudos de Leaguepedia; fuera de temporada, la temporada anterior. Sin directo ni estadísticas de partido

---

## Ideas para después
- **Apuestas** — HECHO (v1, 19 nov 2026) en `/apuestas`: Winamax no tiene API y no se piden contraseñas, así que cada uno sube la captura de «Mis apuestas» de su casa, scoreHound la lee en el navegador (OCR con tesseract.js, la imagen no sale del dispositivo) y la revisa antes de seguirla (ganador/1X2, doble oportunidad, más/menos, ambos marcan, hándicap; simples o combinadas; importe y cuota opcionales) y scoreHound las sigue con los marcadores y avisa cuando cambian de rumbo o se deciden. Solo en el navegador de cada uno. Queda para después: compartirlas con los amigos (necesitaría servidor) y apuestas a jugadores.
- **Avisos de fantasy con la web cerrada** (notificaciones push en el móvil): hace falta un service worker y un servidor que mande las notificaciones; hoy los avisos solo salen con scoreHound abierto y visible.

## Decisiones tomadas
- 2026-11-17 · **Rutina de los lunes: retirada.** Ni fuente de datos ni capa editorial. Rutina en pausa.
- 2026-11-17 · **Arquitectura de datos:** sync diario de ESPN con GitHub Actions (08:00 y 22:45 UTC) → JSON estáticos en `public/data/`; directo en `api/directo.mjs` con caché CDN de 30 s. Detalle en `docs/data-contract.md`.
- 2026-11-17 · **Cutouts de fútbol:** fotos de Wikimedia Commons con el fondo quitado (CC BY-SA, con crédito). ESPN no tiene fotos de futbolistas.
- 2026-11-17 · **Skill de diseño:** huashu-design para todo (portada, secciones e interiores), con las skills oficiales de GSAP para el movimiento. Hallmark retirada.
- 2026-11-17 · **Cambio de skills (Juan):** taste (`design-taste-frontend`) para la página, Emil Kowalski (`emil-design-eng`) para el movimiento e Impeccable para revisar; huashu-design retirada. Estructura que se mantiene: inicio con lo más importante de cada liga, resultados con pestañas por deporte y jugadores de la jornada. Prototipo: `explorations/v3`.
- 2026-11-18 · **Cambio de skills (Juan):** interface-design para la estructura (la portada es una pantalla tipo app), GSAP y Emil Kowalski para el movimiento, Impeccable para revisar. taste queda fuera de la estructura.
- 2026-11-18 · **Sonido:** sintetizado en el navegador con Web Audio (paso de página, silbato, bote, bocina y aviso de tanto): sin grabaciones de terceros que acreditar.
- 2026-11-18 · **Pasar página:** View Transitions del router de Angular; la página gira sobre su lomo izquierdo (420 ms) y, con movimiento reducido, un fundido.
- 2026-11-18 · **Una sola interfaz:** fuera las secciones de deporte y la página de equipos del kit de taste (y el kit). Todo es la portada tipo app, Fantasy y Créditos, con la misma barra; el buscador de equipos abre la ficha en la portada.
- 2026-11-18 · **Resúmenes en YouTube** (comprobado desde España): NFL, de Mundo NFL en español o del canal de la NFL; Premier, de DAZN; Championship, de la EFL; Champions, del canal del club. NFL y DAZN no dejan incrustar (se abren en YouTube); EFL y clubes sí (se ven en la página). UEFA y Sky bloquean; DAZN Football está bloqueado en España.

## Registro de cambios de alcance
- 2026-11-17: Alcance v2 definido (4 fases).
- 2026-11-18: Juan adelanta trabajo de las fases 2 y 3 mientras la 1 espera el deploy: partidos por jornada, semana o noche (antes en «Ideas»), ficha de equipo ampliada (fase 2) y cuadro de playoffs NBA y NFL (fase 3).
- 2026-11-18: Juan pide para la fase 2 highlights de los partidos y la pestaña Fantasy con Sleeper (adelanta parte de la fase 4; el marcador de fantasy en directo sigue pendiente).
- 2026-11-18: Juan pide el directo de fantasy (fase 4): puntos en vivo, todos los matchups uno a uno, rival y proyección de cada jugador, % de victoria, «Mis jugadores en directo» y avisos.
- 2026-11-18: Juan pide las estadísticas de los partidos jugados (goles, asistencias, tarjetas, puntos, TD… de cada jugador) y que vayan a producción.
- 2026-11-18: Tras probarla con amigos, Juan pide cerrar el proyecto con la fase 5: inicio tipo videojuego, menos sonidos, más movimiento, imágenes nítidas, rework visual de Fantasy y la pestaña de LoL (sale de «Ideas»). Antes, revisión de skills de diseño y animación.
- 2026-11-18: Juan acota LoL a internacional (MSI y Mundial), LCS, LEC, LCK y LPL, pide los escudos de los equipos y que sea una pestaña más junto a fútbol, NBA y NFL con su misma estructura (se descarta la página /lol aparte y la liga española).
- 2026-11-19: Cierre de la fase 5: fotos de arena para LoL (Commons) y emblema propio de «Internacional»; PRODUCT.md al día; segunda crítica de diseño de toda la web (pestañas de la ficha que caben en el móvil, calendario de un mes con flechas, tarjetas compactas) y pasada de movimiento con ui-animation (salida de diálogos, contenido de pestañas, estrella de favorito, pulsación y filas de la clasificación); gráfica de cómo va el matchup en Fantasy. Queda un aviso inofensivo en la consola al saltar la transición de página entre vistas de la misma ruta.
- 2026-11-19: Ideas elegidas por Juan tras la crítica: «Mientras dormías» en el menú del inicio (estilo videojuego), el partido de la lista que vuela al escenario (View Transition), el sabueso en los estados de espera y vacíos, y el momento del gol o TD en directo (`?demo=tanto` para verlo).
