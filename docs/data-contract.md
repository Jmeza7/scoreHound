# Contrato de datos (v2)

Los datos salen **automáticamente de la API pública de ESPN** (no oficial, sin clave). Nada se escribe a mano y **nada se inventa**: si un dato no está, la web muestra que no está.

| Qué | Dónde | Quién lo genera | Frecuencia |
|---|---|---|---|
| Calendario, resultados, clasificaciones y equipos | `public/data/**.json` (estáticos, CDN) | `scripts/sync/index.mjs` en GitHub Actions (`.github/workflows/sync-datos.yml`) | 08:00 y 22:45 UTC; commit solo si cambia |
| LoL Esports: series, clasificaciones y equipos | `public/data/ligas/{lolint,lcs,lec,lck,lpl}/` y `equipos.json` | `scripts/sync/lol.mjs` (Leaguepedia), en el mismo sync | 08:00 y 22:45 UTC |
| Partidos de hoy en directo | `GET /api/directo` | Función de Vercel `api/directo.mjs` | Caché CDN 30 s (`s-maxage=30, stale-while-revalidate=30`) |
| Un partido a fondo (eventos, stats de equipo y de jugadores) | `GET /api/partido?liga=&id=` | Función de Vercel `api/partido.mjs` (formato en `api/_lib/detalle.mjs`) | Caché CDN: 24 h si ha terminado, 30 s en juego, 10 min si no ha empezado |

El formato de partido es el mismo en los dos sitios: lo genera `api/_lib/partido.mjs`.

Si una competición falla en el sync, **no se sobrescriben** sus archivos: se conserva el último dato bueno y `estado.json` lo marca (`ok: false`). Si fallan las seis, el job falla y GitHub avisa por correo.

## Identificadores
- Equipo: `<deporte>:<id ESPN>` → `futbol:83` (FC Barcelona), `nba:2` (Celtics), `nfl:33` (Ravens). Los ids de fútbol de ESPN son comunes a todas las competiciones, así que un equipo que juega liga y Champions es uno solo.
- Partido: `<deporte>:<id evento ESPN>`.
- Competición (`liga`): `laliga` | `premier` | `championship` | `champions` | `nfl` | `nba`.
- Deporte: `futbol` | `nfl` | `nba`.
- Fechas: ISO 8601 en **UTC**. La interfaz las muestra en Europe/Madrid.

## `public/data/estado.json`
```json
{
  "generadoEn": "2026-11-17T08:00:12.000Z",
  "fuente": "ESPN (API pública no oficial)",
  "ligas": {
    "laliga": { "ok": true, "actualizadoEn": "2026-11-17T08:00:12.000Z", "partidos": 42 },
    "nba": { "ok": false, "actualizadoEn": "2026-11-16T22:45:30.000Z", "error": "…" }
  }
}
```
`actualizadoEn` de una liga caída es el de su último dato bueno: sirve para el «actualizado hace X».

## `public/data/equipos.json`
```json
{
  "actualizadoEn": "…",
  "equipos": [
    { "id": "futbol:83", "deporte": "futbol", "nombre": "FC Barcelona", "corto": "Barça", "abrev": "BAR",
      "escudo": "https://a.espncdn.com/i/teamlogos/soccer/500/83.png", "color": "#a50044", "color2": "#004d98",
      "ligas": ["champions", "laliga"] }
  ]
}
```
Nombres en español cuando es lo habitual (`scripts/sync/nombres.mjs`). Escudos: CDN de ESPN (permitido por el ROADMAP).

## `public/data/ligas/<liga>/calendario.json`
Ventana: 14 días atrás y 21 adelante desde el día del sync.
```json
{
  "liga": "laliga", "actualizadoEn": "…", "desde": "2026-11-03", "hasta": "2026-12-08",
  "partidos": [
    { "id": "futbol:401882809", "liga": "laliga", "inicio": "2026-11-06T20:00Z",
      "estado": "final", "detalle": "Final",
      "local": { "equipo": "futbol:243", "marcador": 0 },
      "visitante": { "equipo": "futbol:96", "marcador": 0 },
      "jornada": null, "sede": "Ramón Sánchez Pizjuán Stadium" }
  ]
}
```
- `estado`: `programado` | `en_juego` | `final` | `aplazado` | `cancelado`.
- `marcador`: número si `en_juego` o `final`; `null` en el resto (nunca 0 inventado).
- `detalle`: texto corto en español («67'», «Descanso», «9:36, 1.er cuarto», «Final, prórroga», «Aplazado») o `null`.
- `jornada`: semana de la NFL; `null` donde ESPN no la da.
- Los partidos con un equipo «por decidir» (ids negativos de ESPN) no se incluyen.
- `goles` (solo fútbol, `en_juego` o `final`): `[{ minuto: "45'", segundos: 2700, jugador, equipo, propia, penalti }]`, en orden. `[]` si no hubo goles.
- `estrella` (solo NBA y NFL, `en_juego` o `final`): el jugador con más puntos (NBA) o yardas de pase (NFL): `{ nombre, foto, dato, valor, equipo }`. `foto` es el retrato de ESPN; `null` si no hay líder.
- `destacado` (NBA y NFL, `en_juego` o `final`): el jugador que se salió, para el titular: `{ nombre, foto, dato, valor, equipo, tipo }`. NBA, por este orden: más de 25 puntos, más de 15 asistencias o más de 20 rebotes (`tipo` `puntos`, `asistencias`, `rebotes`). NFL: más de 300 yardas de pase, más de 150 de carrera o de recepción, 3 sacks o 2 intercepciones (`pase`, `carrera`, `recepcion`, `sacks`, `intercepciones`); si se salen varios, el que más se pasa de su límite. `null` si nadie pasa.
- `lideres` (solo NFL, `en_juego` o `final`): los líderes de pase, carrera y recepción y, en los terminados, de sacks e intercepciones (del resumen del partido, que lee el sync): `{ nombre, foto, dato, valor, equipo, tipo, td }`.
- `importancia` (solo `final`, solo en el sync): `{ puntos, motivos: string[] }`. La calcula `scripts/sync/importancia.mjs`: lo que había en juego por la clasificación, la competición, la sorpresa, la igualdad y el final (remontada, gol decisivo, prórroga) y las actuaciones. Los motivos son frases cortas en español («duelo de arriba (1.º contra 3.º)», «remontada»). Los favoritos no entran: los ordena el cliente.

## `public/data/ligas/<liga>/clasificacion.json`
```json
{
  "liga": "laliga", "temporada": "2026-27", "actualizadoEn": "…",
  "columnas": [ { "clave": "pj", "etiqueta": "PJ", "titulo": "Partidos jugados" } ],
  "grupos": [ { "nombre": "", "filas": [ { "pos": 1, "equipo": "futbol:83", "valores": { "pj": 12, "pts": 33 }, "zona": "top", "mov": { "antes": 3, "partido": "futbol:740123" } } ] } ],
  "leyenda": [ { "zona": "top", "etiqueta": "Champions League" } ]
}
```
| Competición | columnas | grupos | zonas |
|---|---|---|---|
| LaLiga | pj v e d dg pts | uno | 1-4 top, 5-6 mid, 7 conf, 18-20 rel |
| Premier | pj v e d dg pts | uno | 1-4 top, 5 mid, 18-20 rel |
| Championship | pj v e d dg pts | uno | 1-2 top, 3-6 mid, 22-24 rel |
| Champions | pj v e d dg pts | uno (fase liga) | 1-8 top, 9-24 mid, 25-36 rel |
| NFL | v d e pct conf | 8 divisiones | top = líder de división, mid = puesto de conferencia ≤ 7 |
| NBA | v d pct dif | Conferencia Este / Oeste | 1-6 top, 7-10 mid |

`pct`, `dg` y `dif` llegan como texto tal cual los da ESPN (`".889"`, `"+35"`, `"-"`); el resto, números. Un valor ausente es `null`.

- `mov` (opcional, no en LoL): el puesto que tenía el equipo en el sync anterior a su último partido y el id de ese partido. Lo escribe `scripts/sync/movimientos.mjs` comparando con la tabla anterior: si le cambian los partidos jugados, se renueva; si no, se conserva.

## `public/data/ligas/<liga>/lideres.json`
Los líderes de la temporada (`scripts/sync/lideres.mjs`). Es un extra: si ESPN falla, se conserva el archivo anterior y la liga no se marca como caída.
```json
{
  "liga": "laliga", "actualizadoEn": "…",
  "categorias": [
    { "clave": "goles", "titulo": "Goleadores", "unidad": "goles",
      "jugadores": [ { "nombre": "Raphinha", "equipo": "futbol:83", "foto": null, "valor": 15, "partidos": 11 } ] }
  ]
}
```
- Fútbol: `goles` y `asistencias` (con `partidos` jugados). NBA: `puntos`, `rebotes`, `asistencias` y `tapones` por partido. NFL: yardas de `pase`, `carrera` y `recepcion`, y `sacks`.
- Diez jugadores por categoría como mucho. `foto` es el retrato de ESPN (casi siempre en NBA y NFL; rara vez en fútbol) o `null`.

## `public/data/ligas/<liga>/noticias.json`
Titulares de los últimos 10 días (`scripts/sync/noticias.mjs`), como mucho 40, del más reciente al más antiguo y sin repetidos. La portada los usa para contar algo de cada partido del escenario: busca la noticia que nombra a sus equipos. Fuentes: la API de noticias de **ESPN en español** (las seis competiciones) y los **RSS públicos de AS** (LaLiga, Champions, NBA y NFL; Premier y Championship no tienen uno propio). Es un extra: si falla, se conserva el archivo anterior.
```json
{ "liga": "laliga", "actualizadoEn": "…",
  "noticias": [ { "titulo": "…", "entradilla": "…", "enlace": "https://as.com/…", "fuente": "AS", "fecha": "2026-11-17T21:05:00.000Z" } ] }
```
- Solo titular, una entradilla de 180 caracteres como mucho, fuente, fecha y enlace a la noticia original. **Nunca el texto del artículo ni sus fotos.**
- Marca no se usa: sus RSS llevan parados desde el 5–11 nov 2026.

## `GET /api/directo`
```json
{
  "actualizadoEn": "…",
  "ligas": { "nba": [ /* Partido, como en calendario.json */ ], "laliga": null },
  "equipos": { "nba:2": { "corto": "Celtics", "abrev": "BOS" } }
}
```
`null` en una liga = ESPN no respondió para esa liga.

## `GET /api/partido?liga=<liga>&id=<id ESPN>`
Lo pide el panel «Estadísticas» de un partido (solo al abrirlo; si está en juego, cada 30 s con el panel abierto y la pestaña visible). Sale del `summary` de ESPN.
```json
{
  "id": "futbol:401882809", "liga": "laliga", "deporte": "futbol", "estado": "final", "detalle": "Final", "actualizadoEn": "…",
  "local":     { "equipo": "futbol:83", "marcador": 2, "parciales": [1, 1] },
  "visitante": { "equipo": "futbol:1068", "marcador": 1, "parciales": [1, 0] },
  "asistencia": 60120, "arbitro": "…",
  "eventos": [ { "tipo": "gol", "etiqueta": "Gol", "minuto": "10'", "equipo": "futbol:1068", "jugador": "…", "otro": "asistente o jugador que sale", "marcador": "1-0" } ],
  "equipo":  [ { "clave": "possessionPct", "etiqueta": "Posesión (%)", "local": "63", "visitante": "37" } ],
  "jugadores": {
    "local": [ { "titulo": "Titulares", "columnas": [ { "clave": "goles", "etiqueta": "G", "titulo": "Goles" } ],
                 "filas": [ { "nombre": "…", "dorsal": "8", "posicion": "CM", "foto": null, "titular": true, "entra": false, "sale": true, "valores": { "goles": 1 } } ] } ],
    "visitante": [],
    "formacion": { "local": "4-3-3", "visitante": "4-4-2" }
  }
}
```
- `tipo` de evento: fútbol `gol`, `gol_propia`, `penalti`, `penalti_fallado`, `amarilla`, `roja`, `cambio`, `var`, `descanso`; NFL `td`, `fg`, `safety`, `dos` (jugadas de anotación, con `texto`: la descripción en inglés de ESPN). La NBA no trae eventos.
- Grupos de jugadores: fútbol Portero / Titulares / Entraron; NBA Titulares / Banquillo; NFL Pase, Carrera, Recepción, Defensa, Intercepciones, Fumbles, Pateo.
- Errores: `400` liga o id no válidos, `502` ESPN falla, `504` ESPN tarda.

## LoL Esports: `ligas/lolint|lcs|lec|lck|lpl/*.json`

Las cinco ligas de LoL usan **el mismo formato** que las demás (`calendario.json`, `clasificacion.json`, `lideres.json` y `noticias.json`, estos dos vacíos) y sus equipos van en `equipos.json` con `deporte: "lol"`. Lo escribe `scripts/sync/lol.mjs` desde **Leaguepedia** (`lol.fandom.com`, API Cargo pública, sin clave; datos CC BY-SA 3.0, citados en Créditos), unas 20 consultas en serie con 2,5 s de pausa. Si falla, se queda lo anterior y `estado.json` marca las cinco. A mano: `node scripts/sync/index.mjs --solo-lol`. Nunca la API de lolesports.com (su clave es de su web, no nuestra).
- `lolint` = Mundial + MSI; `lcs`, `lec`, `lck`, `lpl`: torneos principales del año anterior, el actual y el siguiente, sin clasificatorias ni promociones.
- Calendario: las 30 últimas series jugadas (de cuando sean: en pretemporada, la temporada anterior) y las 30 siguientes con los dos equipos decididos. Id `lol:<MatchId>`; `estado` solo `final` o `programado` (sin directo); `marcador` = partidas ganadas en la serie; `detalle` «Final · Bo5»; `sede` = torneo y fase («Mundial 2026 · Main Event · Finals»); `jornada` = la semana si Leaguepedia la da; `importancia` sube en finales, semifinales y cuartos.
- Clasificación: la del último torneo de la liga que la tenga, con columnas V, D (series), PG, PP (partidas) y Dif. `temporada` = nombre del torneo.
- Formato (solo LoL, campos opcionales de `clasificacion.json`): `formato` = `'suizo'` (Mundial: fase suiza y cuadro) o `'liga'` (temporada regular y playoffs); `fase` = nombre de la tabla («Fase suiza», «Temporada regular»). En el suizo, `grupos` = «Clasificados a playoffs» (zona `top`, 3 victorias) y «Eliminados» (zona `rel`, 3 derrotas), y `suizo` = `[{ nombre: 'Ronda 1', grupos: [{ balance: '1-0', series: [Serie] }] }]` (las series de cada ronda por el balance con el que llegan). En las ligas, zona `top` = entró en playoffs. `playoffs` = `{ nombre, campeon, rondas: [{ nombre: 'Cuartos de final'|'Ronda 2'|'Final'…, cuadro: 'superior'|'inferior'|'final', series: [Serie] }], posiciones: [{ pos, equipo, etiqueta }] | null }`, del torneo de playoffs que sigue a la tabla («… Playoffs»; en la LPL, «Grand Finals») o, en el Mundial, de las rondas de eliminación del Main Event. Una serie es del cuadro inferior si alguno de los dos ya había perdido o ya jugaba abajo. Con la final jugada, `campeon` y `posiciones` (cada equipo cae en su última serie; misma ronda y mismo cuadro, mismo puesto): la portada pone esas posiciones en la columna de escudos, así el campeón va primero y no el líder de la tabla. `Serie` = `{ inicio, bo, a: { equipo, marcador }, b: { equipo, marcador }, ganador: 'a'|'b'|null }`.
- Equipos: id `lol:<nombre-en-slug>`, `abrev` = siglas de Leaguepedia, `escudo` = su «logo square» de Leaguepedia **enlazado** (lo carga el navegador; su CDN no deja descargas automáticas), `color` sacado del nombre.
- Plantillas: cada equipo de LoL lleva `plantilla` (`[{ nick, nombre: null, pais, rol: 'top'|'jungla'|'mid'|'adc'|'support', suplente: false }]`, ordenada por puesto) y `plantillaDe` (el torneo del que sale: «Mundial 2026 · Main Event»). Es la convocatoria de su torneo más reciente (`TournamentPlayers`), sin entrenadores; el país, en español. Además, `cambios: { llegan, seVan }` con la temporada que viene: `[{ nick, rol, estado: 'oficial'|'rumor', otro (de dónde viene o adónde va), fuente (la que cita Leaguepedia en los rumores), fecha }]`, de `RosterChanges` (oficiales, desde su último torneo; un alta y una baja el mismo día es una renovación y no cuenta) y `RosterRumors` (abiertos y no desmentidos). Solo jugadores de los cinco puestos.
- Sin `/api/partido` (las «Estadísticas» no salen en LoL), sin directo ni vídeo de ESPN.

## Legado (v1)
`data/*.json` es el formato de la v1 («Videomarcador»). Ya no se actualiza (la rutina de los lunes está retirada) y se borrará cuando la interfaz v2 lea `public/data/`.


## `equipos/<deporte>-<id>.json` (ficha de equipo)

Una por equipo de LaLiga, Premier, Championship, NBA y NFL (los de Champions que no juegan en ellas no tienen). La escribe `scripts/sync/fichas.mjs` en cada sync; si falla, se conserva la anterior. La interfaz la pide al abrir la ficha.

```jsonc
{
  "id": "futbol:83",
  "actualizadoEn": "2026-11-18T11:50:00.000Z",
  "temporada": "2026-27 Spanish LALIGA",         // tal como la nombra ESPN, o null
  "entrenador": "Nombre Apellido",                // o null
  "resumen": { "unidad": "goles" | "puntos" | "puntos por partido", "aFavor": 48, "enContra": 13, "partidos": 12 },  // o null
  "lideres": [                                    // fútbol: goleadores, asistencias y porteros (goles encajados) en su liga;
    { "clave": "goles", "titulo": "Goleadores en LaLiga", "unidad": "goles",   // NBA: puntos, rebotes, asistencias, tapones por partido;
      "jugadores": [{ "nombre": "…", "foto": null, "valor": 15, "partidos": 11, "extra": null }] }  // NFL: yardas, placajes, sacks, intercepciones
  ],
  "copas": [                                      // solo fútbol: Copa del Rey; FA Cup y Carabao Cup
    { "competicion": "Carabao Cup", "estado": "sin_debutar" | "sigue" | "eliminado" | "campeon",
      "partidos": [{ "fecha": "…Z", "ronda": "Cuarta ronda", "rival": "…", "rivalEscudo": "…", "enCasa": false,
                     "terminado": true, "marcador": [1, 1], "penaltis": null | true | "gana" | "pierde" }] }
  ],
  "plantilla": [{ "id": "…", "nombre": "…", "dorsal": "10", "posicion": "F", "grupo": "Delanteros", "edad": 19, "foto": null }]
}
```

`partidos` (desde el 20 nov 2026): todos los partidos de liga del equipo en la temporada, jugados y por jugar, con el formato de `Partido` de `calendario.json`, de `site/v2/.../teams/<id>/schedule` (en fútbol, más `?fixture=true`). La ficha los junta con los de la ventana del sync para que su calendario llegue al primer partido.

Fuentes: `site/v2/.../teams/<id>/roster` (plantilla y, en fútbol, las cifras de cada jugador en la liga), `site/v2/.../teams/<id>` (a favor y en contra), `core/v2/.../teams/<id>/leaders` (líderes de NBA y NFL) y `site/v2/sports/soccer/<copa>/teams/<id>/schedule` (copas, jugados y con `?fixture=true` los próximos).


## `video` en los partidos de `calendario.json`

Los partidos terminados llevan `video`: el resumen de ESPN (`summary?event=`, solo si su titular dice «Highlights»), o `null` si ESPN no tiene. Lo pone `scripts/sync/videos.mjs`; lo que ya había se reutiliza y los que van sin vídeo se vuelven a mirar durante dos días.

```jsonc
"video": { "titulo": "Sevilla vs. Alavés - Game Highlights", "mp4": "https://espnmedia-cdn.akamaized.net/….mp4",
           "poster": "https://….jpg", "web": "https://www.espn.com/video/clip/_/id/…", "duracion": 74 }
```

El `.mp4` se reproduce desde el CDN de ESPN (no pasa por Vercel) y solo cuando se le da al play.

NFL: ESPN no tiene vídeos, así que `videosNflYoutube` busca el partido en la lista semanal «Game Recaps (Week N)» del canal oficial de la NFL en YouTube (id de la lista sacado de la página de listas del canal; vídeos, de su RSS). Esos llevan `"mp4": null, "youtube": "<id>"` y se abren en YouTube: la NFL bloquea la reproducción de sus vídeos fuera de YouTube.


## `fantasy/` (página Fantasy)

Lo escribe `scripts/sync/fantasy.mjs` en cada sync; si algo falla, se queda el archivo anterior.

- `noticias.json`: `{ actualizadoEn, idioma: "en", fuente: "ESPN", noticias: [{ titulo, entradilla, enlace, imagen, fecha, premium }] }`. Las del feed de noticias de la NFL de ESPN con categoría «fantasy» (máx. 20).
- `tendencias.json`: `{ actualizadoEn, temporada, semana, altas: [{ id, veces }], bajas: [...] }`. Los más fichados y soltados en Sleeper en 24 h (`/players/nfl/trending/add|drop`).
- `jugadores.json`: `{ actualizadoEn, jugadores: { "<id de Sleeper>": { n: nombre, p: posición, e: equipo|null, l: lesión|null, x: id de ESPN|null } } }`. Con `x` sale su retrato de ESPN (`a.espncdn.com/i/headshots/nfl/players/full/<x>.png`, pedido ya recortado con su combiner); Sleeper no trae `x` de casi nadie llegado después de 2020: el sync lo busca por nombre en la plantilla de su equipo en ESPN (`teams/<abrev>/roster`). Las defensas no tienen y usan el escudo del equipo; quien no aparece, el escudo y, si falla, sus iniciales. Solo activos de QB, RB, WR, TE, K y DEF. Se baja como mucho una vez cada 20 h (la lista completa de Sleeper pesa 14 MB).

Lo de cada usuario (ligas, plantillas, matchups) no se guarda: lo pide el navegador a la API pública de Sleeper (`api.sleeper.app/v1`, sin clave), con el nombre de usuario guardado en localStorage.


Fútbol sin vídeo de ESPN (`videosFutbolYoutube`): se busca cada partido en YouTube (región España) y solo vale un resultado del canal de su competición que nombre a los dos equipos y, si trae marcador, con el de ese partido. Premier: DAZN Fútbol / DAZN ES (`incrustable: false`, se abre en YouTube). Championship: EFL (`incrustable: true`). Champions: el canal oficial de uno de los dos clubes (`incrustable: true`). Campos extra: `youtube`, `incrustable`, `fuente` (nombre del canal). Comprobado desde España en noviembre de 2026; si un canal cambia de política, el vídeo puede dejar de verse dentro de la página.

## `ligas/<liga>/forma.json` (fútbol, NBA y NFL)

`{ liga, actualizadoEn, equipos: { "<id de equipo>": ["V","E","D",…] } }`: los últimos 5 resultados de liga de cada equipo, del más antiguo al último, sacados del calendario de cada equipo en ESPN (`teams/<id>/schedule`), porque la ventana del sync no llega a 5 partidos. LoL no tiene archivo: la web la calcula con los partidos de la ventana. Lo escribe `scripts/sync/forma.mjs`; si falla, se queda el anterior.

## `ligas/<nba|nfl>/bajas.json`

`{ liga, actualizadoEn, bajas: [{ nombre, foto, posicion, equipo, estado, lesion, vuelta, fecha }] }`: bajas y lesionados de ESPN (`/injuries`), las últimas novedades primero (máx. 80). `estado`: `Baja`, `Lesionado`, `Duda`, `Duda leve`, `Día a día` o `Sancionado`; `lesion`, la parte del cuerpo en español. Nunca se guarda el comentario de ESPN. El fútbol no tiene (ESPN no las da). Lo escribe `scripts/sync/bajas.mjs`.
