# Mensajes para Claude Code, en orden

Pégalos uno a uno dentro de la carpeta `scoreHound`, esperando a que termine cada paso.

## Hecho
- `PRODUCT.md` con el contexto de producto.
- Tres exploraciones en `explorations/`. Elegida: **Videomarcador** (`a-videomarcador.html`).
- Decisión: una pestaña por competición para que cada pantalla vaya menos cargada.

## 1. Construir con Hallmark
```
/hallmark custom: construye scoreHound en Angular (standalone, signals, SCSS) en la raíz. Es una app (App screens), no una landing. Dirección: el Videomarcador de explorations/a-videomarcador.html, limpiando los tics que marca sloplint. Una pestaña por competición más Hoy. Empieza por los design tokens, luego la pestaña de LaLiga con data/laliga.json, y después Hoy. Compruébalo a 390 px y 1280 px, en claro y oscuro, antes de enseñármelo.
```

## 2. Revisar (cuando ya se vea la web)
```
/hallmark audit src/
```
Arregla lo que te parezca bien de su informe. Para pulir sin cambiar el diseño:
```
/hallmark redesign src/ (polish)
```

## Recordatorio
- "Refinar" = mantener el diseño y pulirlo. "Rediseñar" = cambiarlo.
- Cuando el diseño esté cerrado, que Hallmark guarde el sistema en `DESIGN.md`.
