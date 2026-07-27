# Árbol Genealógico de Videojuegos — Arquitectura MVP

## 1. Stack recomendado

| Capa | Elección | Por qué |
|---|---|---|
| Framework web | **Next.js 14 (App Router)** | SSR para SEO de fichas de juegos, rutas API integradas para el pipeline de validación, despliegue trivial en Vercel. |
| Renderizado del grafo | **React Flow (@xyflow/react)** | Es la única librería madura con: nodos custom (necesitas "Nodo Pila" y "Nodo Juego" con diseños distintos), zoom/pan nativo, carga incremental de nodos/edges sin recalcular todo el layout, y buen rendimiento hasta unos ~2-3k nodos visibles (que nunca alcanzarás gracias a la niebla de guerra). |
| Cálculo de layout | **ELK.js (elkjs)**, no Dagre | Dagre es más simple pero ELK maneja mucho mejor grafos que crecen dinámicamente (recalcular solo la subrama expandida, no todo el árbol) y soporta mejor el layout jerárquico L-R con múltiples padres (un juego puede tener 2+ precursores). |
| Backend / DB | **Supabase (Postgres + RLS + Edge Functions)** | Necesitas relaciones muchos-a-muchos (nodos↔alias, nodos↔sagas, nodos↔nodos vía conexiones), full-text search para el buscador, y Row Level Security para separar "datos verificados" de "aportaciones comunitarias pendientes". |
| Búsqueda | **Postgres `tsvector` + `pg_trgm`** en MVP; evaluar Typesense/Meilisearch si crece | Evita añadir un servicio externo hasta que el volumen de nodos lo justifique. |
| Animación de cámara | **react-flow `fitView`/`setCenter` + framer-motion** para el resaltado del hilo conductor | React Flow ya expone controles programáticos de viewport; framer-motion anima el highlight de las aristas. |
| Validación externa | **Edge Function de Supabase** que llama a Wikidata SPARQL, RAWG API y opcionalmente IGDB (Twitch) | RAWG e IGDB tienen los metadatos más completos y gratuitos para MVP; Wikidata resuelve la deduplicación por QID. |

## 2. Por qué no un grafo "libre" tipo D3 force-directed

Un force-directed layout (D3) es visualmente atractivo pero **no sirve para este caso**: necesitas que el eje vertical/horizontal represente *tiempo* de forma estable (los juegos antiguos siempre abajo/izquierda, los modernos arriba/derecha), y que el layout no "salte" cada vez que se expande un nodo. Un layout jerárquico determinista (ELK/Dagre) con posiciones fijadas por año de lanzamiento es la única opción que mantiene la coherencia temporal mientras el árbol crece.

## 3. Estrategia de "niebla de guerra" (carga perezosa)

1. **Columna vertebral (backbone)**: al cargar, el backend devuelve solo los nodos marcados `is_milestone = true` con al menos una conexión saliente/entrante a otra saga, ordenados por año. Esto da ~100-300 nodos iniciales, no miles.
2. **Expansión bajo demanda**: al hacer clic en un nodo, una query trae sus `precursors` y `successors` directos (1 salto). React Flow añade esos nodos con posición calculada relativa al nodo padre (ELK solo re-layoutea la subrama afectada, no el árbol completo — esto es crítico para el rendimiento).
3. **Colapso**: un nodo puede volver a "recogerse" (remover sus hijos del canvas) para no acumular memoria en sesiones largas.

## 4. Estrategia de "Nodo Pila" (sagas)

- La tabla `sagas` agrupa juegos vía `game_saga_membership`.
- Un juego de una saga se dibuja como nodo independiente en el árbol principal **solo si** `is_milestone = true` (calculado: tiene ≥1 conexión con un juego de otra saga o raíz).
- El resto de entregas de la saga se agregan en un único nodo tipo `stack_node` que muestra portada apilada + rango de años (ej. "FIFA 08–24, 15 títulos"). Al hacer clic, despliega una mini-timeline horizontal interna (no afecta el layout del árbol global).

## 5. Flujo de datos end-to-end

```
Usuario busca "Breakout"
   → Postgres full-text search (tabla games + alias)
   → Frontend recibe game_id
   → Query recursiva (CTE recursiva en Postgres) que sube por precursor_id hasta la raíz analógica
   → React Flow: fitView sobre esos nodos + edges con clase "highlighted"
   → framer-motion anima el trazado del hilo (stroke-dashoffset)
```

## 6. Próximos pasos sugeridos tras el MVP

- Mover el layout pesado (ELK) a un Web Worker para no bloquear el hilo principal en árboles grandes.
- Cache de subgrafos ya expandidos en `localStorage`/IndexedDB para no re-consultar Supabase en cada sesión.
- Panel de moderación para aportaciones comunitarias antes de que pasen a `verified = true`.
