# Mensajes para Claude Code, en orden

Pégalos uno a uno dentro de la carpeta `scoreHound`, esperando a que termine cada paso.

## 1. Contexto de producto (una sola vez)
```
/impeccable init
```
Cuando te haga preguntas, dile que lea `CLAUDE.md` y `docs/design-brief.md`: ahí está todo (quién la usa, para qué, qué no queremos). Al terminar habrá creado `PRODUCT.md`.

## 2. Dar forma al diseño (sin código todavía)
```
/impeccable shape la pantalla de una competición y la portada "Hoy" de scoreHound. Usa los datos reales de data/ y el prototipo docs/prototipo-v1.html solo como referencia de contenido. Propón 3 direcciones visuales claramente distintas y hazme un HTML estático por dirección en explorations/ para compararlas en el móvil. Espera a que elija una.
```

## 3. Construir la dirección elegida
```
Crea el proyecto Angular (standalone, signals, SCSS) en la raíz con la dirección <nombre de la elegida>. Empieza por los design tokens, luego la pantalla de LaLiga con data/laliga.json, y después la portada Hoy. Compruébalo a 390 px y 1280 px, en claro y oscuro, antes de enseñármelo.
```

## 4. Revisar y pulir (cuando ya se vea la web)
```
/impeccable critique la pantalla de LaLiga
```
Arregla lo que te parezca bien de su lista y luego:
```
/impeccable adapt para móvil
/impeccable animate las tarjetas de partido y el cambio entre competiciones
/impeccable audit
/impeccable polish
```

## Atajos útiles más adelante
- `/impeccable quieter …` si algo grita demasiado; `/impeccable bolder …` si queda soso.
- `/impeccable typeset …` para las tablas de clasificación.
- `/impeccable document` para guardar el sistema visual en `DESIGN.md` cuando estés contento.
