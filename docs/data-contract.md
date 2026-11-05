# Formato de los datos (`data/*.json`)

La tarea diaria escribe estos archivos. La web solo los lee.

## `data/meta.json`
```json
{
  "updated": "2026-11-05",
  "updatedLabel": "jue 5 nov",
  "dateLabel": "Jueves 5 de noviembre",
  "headline": "Una o dos frases con lo mejor del día."
}
```

## `data/<liga>.json`
Archivos: `laliga`, `premier`, `championship`, `champions`, `nfl`, `nba`.

```json
{
  "order": 1,
  "name": "LaLiga",
  "kicker": "Jornada 11",
  "updated": "2026-11-05",
  "period": "Frase resumen de la jornada.",
  "featured": [
    {
      "home": "FC Barcelona", "away": "Alavés", "hs": 6, "as": 1,
      "note": "Doblete de Lamine Yamal y de Raphinha.",
      "video": "https://…",
      "videoKind": "oficial | busqueda",
      "label": "Sáb 31 oct"
    }
  ],
  "resultsNote": "30 oct – 2 nov",
  "results": [
    { "day": "Sábado 31 oct", "games": [ { "home": "…", "away": "…", "hs": 2, "as": 1, "tag": "Prórroga (opcional)" } ] }
  ],
  "standingsNote": "Próxima jornada: …",
  "standings": {
    "columns": ["PJ", "V", "E", "D", "Pts"],
    "groups": [
      { "name": "", "rows": [ { "pos": 1, "team": "FC Barcelona", "cells": [11, 10, 0, 1, 30], "zone": "top" } ] }
    ],
    "legend": [ { "zone": "top", "label": "Champions" } ]
  }
}
```

- `hs` / `as`: goles o puntos del local y del visitante.
- `videoKind`: `oficial` = enlace directo al vídeo del partido; `busqueda` = búsqueda de YouTube de ese partido (cuando no se encontró el vídeo exacto). La UI debe distinguirlos ("Ver highlights" / "Buscar highlights").
- `cells`: valores en el mismo orden que `columns`. El último suele ser los puntos (o % en NFL/NBA).
- `zone`: `top` | `mid` | `conf` | `rel` | `""`. El significado lo da `legend` de cada liga.

| Liga | columns | Zonas |
|---|---|---|
| LaLiga | PJ V E D Pts | 1-4 top, 5-6 mid, 7 conf, 18-20 rel |
| Premier | PJ V E D Pts | 1-4 top, 5 mid, 18-20 rel |
| Championship | PJ V E D DG Pts | 1-2 top, 3-6 mid, 22-24 rel |
| Champions | PJ V E D Pts | 1-8 top, 9-24 mid, 25-36 rel |
| NFL | V D % Conf | un grupo por división; top = líder, mid = top 7 de conferencia |
| NBA | V D % | grupos Este/Oeste; 1-6 top, 7-10 mid |
