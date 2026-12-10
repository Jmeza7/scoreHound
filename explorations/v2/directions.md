# scoreHound v2 · la revista: spec y seis direcciones

## Spec (común a las tres)
- **Qué es:** la portada y una sección de deporte de scoreHound v2, una web de resultados con formato de revista para un grupo de amigos.
- **Público y momento:** amigos futboleros, de NBA y de NFL que la abren en el móvil para ver «qué ha pasado» y «qué viene». Español de España.
- **Mensajes:** 1) lo más relevante del momento (sus favoritos primero); 2) cada deporte es un mundo con identidad propia; 3) se pasa de página como en una revista.
- **Tono:** extravagante, de quiosco, con energía. Nada de web hecha por IA.
- **Formato:** prototipo web mobile first, comprobado a 390×844 y 1280×800. Portada → animación de pasar página → sección. Sonido activado por defecto con silencio siempre visible.
- **Datos:** reales, de `public/data` (ESPN), instantánea en `datos.js`. Nada inventado.
- **Imágenes:** headshots recortados de ESPN (NBA/NFL), fotos de Wikimedia Commons con crédito (fútbol), escudos de ESPN.
- **Suposiciones (sin preguntar):** sin favoritos marcados de inicio (se marcan con la estrella); la sección de ejemplo cambia por dirección (fútbol, NBA, NFL) para ver más identidades.

## Las seis candidatas
| # | Lógica y fuente | Qué se toma | Material protagonista | Esqueleto | Dónde va el riesgo | De dónde sale la forma |
|---|---|---|---|---|---|---|
| 1 | Mejor diseñador, audaz: **Mirko Borsche** (Bureau Borsche, ZEIT Magazin) | Collage: sujeto recortado que muerde la cabecera, titulares que gritan, bloques de color planos, pegatinas | Recortes de jugadores (ESPN) y foto de Lamine Yamal | Portada póster a pantalla completa; resultados como «cover lines» | La cabeza del jugador tapa el logotipo | La jornada como portada de quiosco |
| 2 | Mejor diseñador, contenido: **Experimental Jetset** | Rejilla rígida, una sola grotesca, campos de color primario, la información es la forma | Los propios marcadores, con tamaño según su relevancia | Matriz de 4 columnas; cada deporte es una franja de color | El tamaño de cada marcador lo decide el partido | El marcador es el contenido |
| 3 | Referencia real: **Panenka** (visto en panenka.org) | Logotipo verde, sello con número de edición, portada ilustrada, sumario | Foto y titular | Portada clásica más sumario | Sello de edición grande | «El fútbol que se lee» |
| 4 | Referencia real: **11FREUNDE** (visto a medias, detrás del muro de cookies) | Fondo oscuro, foto a sangre, logotipo en caja, titulares condensados | Foto a sangre | Portada de foto oscura | Foto ocupando todo | Revista de cultura futbolera |
| 5 | Sorteo, web n.º 14: **degradado fluido en ángulo** | Corte diagonal, tarjeta que cruza el corte | Degradado | Diagonal que parte la pantalla | La diagonal | (débil: estética de web de software) |
| 6 | Sorteo, Asia oriental n.º 6: **letreros callejeros de Hong Kong** | Letreros apilados y verticales, neón, placas de color, noche | Letreros con los marcadores | Calle de letreros que se lee de arriba abajo | Todo es un letrero (la única que se pasa de rosca a propósito) | Los partidos de la noche americana se ven de madrugada |

## Las tres elegidas
1. **Quiosco (1, Borsche)** · audaz, con foto · sección: Fútbol.
2. **Rejilla (2, Experimental Jetset)** · racional, el dato es la imagen · sección: NBA.
3. **Neón (6, Hong Kong)** · nocturna, de letreros · sección: NFL.

Descartadas como alternativas: 3 (Panenka) cae en la familia «papel cálido y serif»; 4 (11FREUNDE) se solapa con la 1 en foto a sangre; 5 tiene pinta de web de software.
