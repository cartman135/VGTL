# Sistema de diseño — Árbol genealógico de videojuegos

## Por qué esta dirección

El eje narrativo del proyecto es una transición: de lo analógico a lo digital.
En vez de usar un color o icono para marcarlo, la propia **forma de la tarjeta**
lo representa:

- `analog_root` → ficha redondeada (pill), como una bola de billar o token de
  bagatelle. Sin ángulos.
- `arcade` → transición: rectángulo con una esquina superior-derecha cortada
  en 45°, como el chasis metálico de un mueble arcade.
- `digital_game` → dos esquinas cortadas (superior-derecha e inferior-izquierda),
  evocando el borde de un chip/PCB con pines.

Esto es lo único "arriesgado" del diseño (el signature element); todo lo
demás se mantiene deliberadamente silencioso.

## Tokens

| Token | Valor | Uso |
|---|---|---|
| `--bg-canvas` | `#12141C` | Fondo del lienzo (índigo casi negro, no negro puro) |
| `--surface-card` | `#1B1E2A` | Fondo de tarjetas |
| `--border-hairline` | `#2E3244` | Borde por defecto |
| `--accent-amber` | `#E8A33D` | Acento cálido — bombilla de marquesina arcade. Estados hover/foco/hito |
| `--accent-thread` | `#5FD4C4` | Teal frío tipo fósforo de CRT — resalta el hilo conductor de búsqueda |
| `--accent-saga` | `#9B7EDE` | Violeta — conexiones y tarjetas de una saga desplegada dentro del árbol. Familia de color distinta tanto del ámbar (hito) como del teal (búsqueda), para que las tres señales nunca se confundan entre sí |
| `--text-primary` | `#EDEEF5` | Texto principal |
| `--text-muted` | `#868C9F` | Año, desarrollador, metadatos |

## Tipografía

- **Eyebrow / año / metadatos**: `JetBrains Mono` — remite a la numeración de
  patentes/planos técnicos, refuerza la idea de "genealogía documentada".
- **Títulos y cuerpo**: `Inter` — humanista, neutra, no compite con el mono.

Cargar ambas vía `next/font/google` en el layout raíz para evitar layout
shift y no depender de un CDN externo.

## Conexiones (edges)

- Estado normal: línea discontinua (`stroke-dasharray: 4 4`), color
  `--border-hairline` — evoca una traza de circuito impreso, no una curva
  orgánica.
- Estado resaltado (hilo conductor de una búsqueda): línea sólida
  `--accent-thread`, con animación de `stroke-dashoffset` al aparecer.
- Estado hito de saga: el nodo lleva un borde `--accent-amber` en vez de
  `--border-hailine`.

## Despliegue de sagas en el lienzo

Al abrir un nodo pila, sus entregas ya no se muestran en un panel de texto
aparte: aparecen como tarjetas reales dentro del propio árbol, conectadas
al nodo pila con arcos de color `--accent-saga` (violeta), sólidos y sin
guion — para no confundirse ni con la traza discontinua por defecto ni con
el hilo conductor (`--accent-thread`) ni con el borde de hito
(`--accent-amber`). Son tres estados de color con significados distintos y
no deben solaparse.

## Drawer lateral de detalles

Al hacer clic en una tarjeta de juego (no en un nodo pila) se abre un panel
lateral desde la derecha con: carátula, título, desarrolladora, creadores
clave, resumen y contexto histórico. Se cierra con el botón "✕", clic fuera
del panel (overlay) o `Esc`. Un clic en un juego dispara dos efectos a la
vez: expande sus vecinos en el árbol (niebla de guerra) y abre su ficha —
son complementarios, no mutuamente excluyentes.

## Autocrítica

Descarté dos direcciones antes de esta:
1. Fondo crema + serif + acento terracota — es el default genérico de
   diseño generado por IA ahora mismo, no aporta nada específico al tema.
2. Fondo negro puro + un único acento neón — visualmente llamativo pero no
   dice nada sobre videojuegos *ni* sobre genealogía; sería intercambiable
   con cualquier dashboard.

La dirección elegida (forma-como-narrativa) es la única de las tres que no
funcionaría igual de bien para un producto distinto — es específica de este
brief.
