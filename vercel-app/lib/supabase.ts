import { createClient } from "@supabase/supabase-js";

// Cliente con la service role key: solo se usa en rutas API (servidor),
// nunca se expone al navegador. Requiere SUPABASE_URL y
// SUPABASE_SERVICE_ROLE_KEY en las variables de entorno (ver .env.example).
export const supabase = createClient(
  process.env.SUPABASE_URL ?? "",
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""
);
