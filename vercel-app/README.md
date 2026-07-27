# Árbol genealógico de videojuegos

## Qué hay aquí ahora mismo

- **`/public/demo.html`** — el prototipo 100% funcional que hemos ido
  construyendo y probando en el chat: niebla de guerra, drawer lateral,
  sagas desplegadas en el lienzo, regla temporal con LOD por colisión
  real, bandas semánticas por soporte físico y límites de cámara. Es
  HTML/JS/CSS vanilla, sin dependencias ni backend. `app/page.tsx`
  redirige aquí, así que **al desplegar, esto es lo que verás**.
- **`/components/GameTree.jsx`** — el componente de producción real
  (React Flow + ELK), pensado para conectarse a Supabase. **Todavía no
  incluye** la regla temporal, el LOD por colisión, las bandas
  semánticas ni `clampCamera()` — esas cuatro cosas solo están en el
  demo por ahora. No está importado en ninguna página todavía.
- **`/app/api/...`** — los endpoints reales (`expand`, `lineage`,
  `sagas/[sagaId]/members`) que `GameTree.jsx` espera, ya escritos
  contra el esquema de Supabase.
- **`/supabase/schema.sql`** + **`/supabase/seed-data.json`** — el
  esquema de base de datos y datos de prueba.
- **`/supabase/functions/`** — la Edge Function de validación/dedup
  contra Wikidata + RAWG (para aportaciones comunitarias).
- **`/docs/`** — arquitectura y sistema de diseño documentados.

## Desplegar en Vercel (viendo el demo funcionando)

No hace falta ninguna variable de entorno para esto — el demo no toca
Supabase.

1. Sube esta carpeta a un repositorio de GitHub/GitLab/Bitbucket.
2. En [vercel.com](https://vercel.com) → **Add New → Project** → importa
   el repositorio. Vercel detecta Next.js automáticamente, no hay que
   tocar nada de la configuración de build.
3. Deploy. La URL que te da Vercel te llevará directo a `demo.html`.

También puedes probarlo en local sin instalar nada de Next.js: abre
`public/demo.html` directamente en el navegador.

## Poner en marcha el backend real (Supabase)

Cuando quieras pasar de "demo con datos falsos" a la app real:

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. Ejecuta `supabase/schema.sql` en el SQL Editor del panel de Supabase.
3. Carga `supabase/seed-data.json` (adaptado a inserts SQL, o vía un
   script) para tener datos de prueba reales en las tablas.
4. Copia `.env.example` a `.env.local` y rellena `SUPABASE_URL` y
   `SUPABASE_SERVICE_ROLE_KEY` desde el panel de tu proyecto
   (Project Settings → API).
5. Consigue una API key gratuita en [rawg.io/apidocs](https://rawg.io/apidocs)
   y añádela como `RAWG_API_KEY`.
6. Añade esas mismas tres variables en Vercel (Project Settings →
   Environment Variables) antes de desplegar a producción.
7. Instala el CLI de Supabase y despliega la Edge Function de
   validación:
   ```bash
   supabase functions deploy validate-submission
   ```

## Conectar el componente React real

`components/GameTree.jsx` ya sabe hablar con `/api/games/:id/expand`,
`/api/games/:id/lineage` y `/api/sagas/:sagaId/members` (ver el ejemplo
de uso al final del propio archivo). Para usarlo, créate una página que
lo importe, por ejemplo `app/tree/page.tsx`:

```tsx
"use client";
import GameTree from "@/components/GameTree";

export default function TreePage() {
  return (
    <GameTree
      backbone={/* datos iniciales desde Supabase */}
      fetchExpansion={(id) => fetch(`/api/games/${id}/expand`).then((r) => r.json())}
      fetchLineage={(id) => fetch(`/api/games/${id}/lineage`).then((r) => r.json())}
      fetchSagaMembers={(sagaId) => fetch(`/api/sagas/${sagaId}/members`).then((r) => r.json())}
    />
  );
}
```

Pendiente de portar a este componente: regla temporal, LOD por
colisión, bandas semánticas y `clampCamera()` (ahora mismo solo están
en `public/demo.html`).

## Desarrollo local

```bash
npm install
npm run dev
```

Abre `http://localhost:3000` (redirige a `/demo.html`).
