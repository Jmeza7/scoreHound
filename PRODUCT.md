# Product

## Platform

web

## Stack

Angular 20+ (standalone components, signals, control flow `@if/@for`), TypeScript estricto, SCSS con design tokens en CSS custom properties, sin librerías de componentes pesadas. Build estático / prerender desplegado en Vercel, que redespliega con cada commit. Decidido por Juan (ver `CLAUDE.md`).

## Users

Un solo usuario: Juan, desarrollador senior de Angular y aficionado al deporte. Abre la web **desde el móvil por la mañana**, normalmente con prisa, para ponerse al día de lo que pasó la noche anterior o el fin de semana. Su prioridad confirmada es **ver los resultados rápido**: marcadores en unos 10 segundos. Vídeos, crónica y clasificaciones son el segundo nivel, para cuando tiene un rato más.

No sigue a ningún equipo en particular: todas las competiciones y equipos tienen el mismo peso.

## Product Purpose

scoreHound es el resumen deportivo personal de cada mañana: resultados, clasificaciones y vídeos de highlights de LaLiga, Premier League, Championship, Champions League, NFL y NBA. Una portada "Hoy" con lo mejor del día y una sección por competición.

Éxito: abrirla por la mañana es un pequeño placer; en 10 segundos sabe lo importante y, si le apetece, ve un vídeo. Tiene que sentirse como una app deportiva premium, no como una tabla de datos.

## Positioning

No es una app deportiva generalista: es un resumen curado para una sola persona, escrito en tono editorial y que cubre a la vez fútbol europeo y deportes de EE. UU. en hora de Madrid. Sin notificaciones ni publicidad: es una edición semanal cerrada, como un periódico que llega el lunes a las 7:42, con un único añadido vivo: el bloque «En directo», que solo aparece cuando hay partidos jugándose.

## Operating Context

- Una rutina de Claude en la nube se ejecuta los lunes a las 7:42 (Europe/Madrid), recoge la semana (resultados, clasificaciones y vídeos), escribe `data/*.json` y hace push a main; Vercel publica solo.
- Marcadores en directo: función de Vercel `api/directo.mjs` sobre la API pública de ESPN (no oficial), cacheada 30 s.
- Calendario de contenido: lunes (LaLiga, Premier, Championship, NFL domingo + MNF, NBA del fin de semana); martes (NBA + MNF); miércoles/jueves (Champions si hubo + NBA); viernes (NFL del jueves + NBA). Las competiciones sin novedades siguen mostrando su última jornada.
- Uso principal en móvil a primera hora; también puede abrirse en escritorio (se comprueba a 390 px y 1280 px).

## Capabilities and Constraints

- La app solo lee `data/meta.json` y `data/<liga>.json` (`laliga`, `premier`, `championship`, `champions`, `nfl`, `nba`). Formato en `docs/data-contract.md`; no se cambia sin actualizar ese documento y avisar a Juan, porque la tarea diaria depende de él.
- La app **no llama a APIs deportivas en el navegador**.
- Pantallas: **Hoy** (titular del día y 2–3 partidos destacados por competición actualizada, de lo más reciente a lo más antiguo) y **Competición** (cabecera con nombre, jornada/semana y frase resumen; destacados con botón de vídeo; todos los resultados agrupados por día; clasificación completa con zonas en color; NFL por divisiones, NBA por conferencias).
- Vídeos: `videoKind: "oficial"` = enlace directo ("Ver highlights"); `"busqueda"` = búsqueda en YouTube ("Buscar highlights"). La UI debe distinguirlos. Se abren en pestaña nueva.
- Navegación entre competiciones con selector fijo (abajo en móvil, al alcance del pulgar) y deslizamiento entre competiciones en móvil.
- Tablas largas (Champions 36 equipos, Championship 24) legibles en móvil: columna de equipo fija y scroll horizontal solo dentro de la tabla.
- Horas de EE. UU. en hora de Madrid.
- Fase 2, sin decidir: sección "Mi equipo" con favoritos resaltados en todas las tablas.

## Brand Commitments

- Nombre: **scoreHound** (s minúscula, H mayúscula), siempre así.
- Idioma: español de España, cercano y directo, frases cortas. Nombres de equipos en español cuando es lo habitual (Atlético de Madrid, FC Barcelona, Athletic Club).
- Tono editorial: frases cortas que cuentan lo que pasó, como un buen periódico deportivo.
- Cada competición tiene su propio carácter, pero todo pertenece a la misma marca.
- Prohibido: escudos o logos oficiales de clubes y ligas (derechos de marca; se usan iniciales, colores propios o tipografía), fotos de jugadores, emojis como iconos de sección.

## Evidence on Hand

- Datos reales de ejemplo de la semana del 5 nov 2026 en `data/` (6 competiciones + `meta.json` con titular del día).
- Brief de diseño en `docs/design-brief.md`; contrato de datos en `docs/data-contract.md`.
- Primer prototipo en `docs/prototipo-v1.html`: referencia de contenido y estructura, **no** de estilo.
- Vídeos: la mayoría de enlaces actuales son búsquedas de YouTube; solo Champions y algo de Championship tienen enlace oficial. El diseño debe funcionar bien con ambos.
- No hay logotipo, imágenes ni fotografía propia. No se deben inventar.

## Product Principles

1. **El marcador primero.** Lo primero que se ve son resultados, no menús ni decoración. Si algo retrasa ver el marcador, sobra.
2. **Una edición, no un feed.** Cada mañana es un número cerrado y terminado; se lee de arriba abajo y se acaba.
3. **Igualdad entre competiciones.** Seis competiciones con carácter propio y el mismo peso, dentro de una sola marca.
4. **Editorial antes que estadística.** Una frase bien escrita vale más que diez columnas; las tablas están para quien las busca.
5. **Hecha para el pulgar.** Móvil por la mañana, con una mano: todo lo importante al alcance y rápido de cargar.

## Accessibility & Inclusion

- Contraste WCAG AA, foco visible, respeto a `prefers-reduced-motion`.
- Tablas con `<caption>` y `<th>`; las zonas de clasificación no pueden depender solo del color.
- Modo claro y oscuro.
