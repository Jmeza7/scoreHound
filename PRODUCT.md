# Product

## Platform

web

## Stack

Angular 22 (standalone, signals, `@if/@for`), TypeScript estricto, CSS con design tokens en custom properties, sin librerías de componentes. Datos estáticos en `public/data/` (sync diario en GitHub Actions) y dos funciones de Vercel (`/api/directo`, `/api/partido`). Desplegado en Vercel Hobby (`https://scorehound.vercel.app`); push a `main` = producción. Detalle en `CLAUDE.md`.

## Users

Juan (desarrollador senior de Angular) y un grupo de amigos. La abren **sobre todo desde el móvil**, a ratos: por la mañana para ver qué pasó, durante los partidos para seguir el directo y el fantasy, y cuando les apetece cotillear plantillas y fichajes de LoL. Primero quieren el marcador en unos segundos; luego, si hay rato, el resumen en vídeo, las estadísticas, la clasificación o la ficha de un equipo.

No hay un equipo favorito por defecto: cada uno puede marcar los suyos, y todas las competiciones pesan igual.

## Product Purpose

scoreHound es la web de resultados del grupo: LaLiga, Premier League, Championship, Champions League, NBA, NFL y LoL Esports (Mundial y MSI, LCS, LEC, LCK y LPL), en hora de Madrid. Una portada tipo app por deporte (escenario con la historia del día, partidos, clasificación en escudos y la sección de cada liga), el panel «Estadísticas» de cada partido, fichas de equipo, cuadros de playoffs, resúmenes en vídeo y una página de Fantasy (Sleeper) con directo y avisos. Entra con un inicio tipo videojuego.

Éxito: abrirla es un pequeño placer, como una app deportiva premium y con personalidad (el sabueso, la noche, el naranja), no una tabla de datos.

## Positioning

Una web privada para amigos, sin anuncios ni nada comercial, que junta en un sitio fútbol europeo, deportes de EE. UU. y esports, en español de España y con tono cercano. Directo solo cuando hay partidos, sin notificaciones push.

## Operating Context

- Sync diario (08:00 y 22:45 UTC) desde ESPN (API pública no oficial) y Leaguepedia (LoL); si una fuente falla se conserva lo último bueno.
- Directo y panel de partido con caché en el CDN de Vercel; el polling solo con partidos en juego y la pestaña visible (reglas de coste en `CLAUDE.md`).
- Se comprueba a 390 px y a 1280 px.

## Capabilities and Constraints

- Contrato de datos en `docs/data-contract.md`; no se cambia sin actualizarlo.
- **Cero datos inventados:** si falta algo, se dice que falta. La única excepción es la demo de fantasy (`?demo=fantasy`), marcada como tal.
- Imágenes: solo Wikimedia Commons, Unsplash, Pexels, logos y retratos de ESPN, generadas por IA o propias, cada una con su crédito; excepción: escudos de equipos de LoL y logos de LCK y LPL de Leaguepedia, enlazados.
- Sonido activado por defecto, con pocos efectos y control de silencio siempre visible.
- Movimiento con criterio (ease-out, menos de 300 ms en la interfaz, transform y opacity) y fundidos con `prefers-reduced-motion`.

## Brand Commitments

- Nombre: **scoreHound** (s minúscula, H mayúscula), siempre así.
- Estética: noche oscura y elegante, el naranja del logo y los ojos encendidos del sabueso; nada de colmillos ni tono serio. Cada deporte tiene su acento (naranja fútbol, ámbar NBA, rojo NFL, dorado LoL).
- Idioma: español de España, cercano y directo, frases cortas. Nombres de equipos en español cuando es lo habitual.
- Tipografía: Instrument Serif (titulares), Instrument Sans (texto) y JetBrains Mono (cifras).
- Prohibido: anuncios, enlaces de afiliación, emojis como iconos de sección.

## Evidence on Hand

- Datos reales en `public/data/` (seis competiciones de ESPN, cinco de LoL, fantasy).
- La web en producción y en local (`npm start` + `npm run api`).
- Referencia de movimiento y estructura: `inspiration/webinspiration.mp4`.

## Product Principles

1. **El marcador primero.** Lo primero que se ve son resultados, no menús ni decoración. Si algo retrasa ver el marcador, sobra.
2. **Cada deporte con su carácter, una sola marca.** Fútbol, NBA, NFL y LoL comparten estructura y sistema; cambian el acento, las fotos y los sonidos.
3. **Profundidad a un toque.** Estadísticas, fichas, plantillas y vídeo están a un clic, nunca en medio del camino.
4. **Editorial antes que estadística.** Un titular bien escrito vale más que diez columnas; las tablas están para quien las busca.
5. **Hecha para el pulgar.** Móvil, con una mano: todo lo importante al alcance y rápido de cargar.

## Accessibility & Inclusion

- Contraste WCAG AA, foco visible, respeto a `prefers-reduced-motion`.
- Tablas con `<caption>` y `<th>`; las zonas de clasificación no pueden depender solo del color.
- Modo claro y oscuro.
