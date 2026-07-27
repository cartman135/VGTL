// Edge Function: POST /functions/v1/validate-submission
//
// Recibe una propuesta comunitaria de juego (o conexión) y:
//   1. Busca coincidencias en Wikidata para obtener el QID canónico.
//   2. Si ese QID ya existe en la tabla `games`, funde la propuesta como
//      un alias regional del juego existente (en vez de crear un duplicado).
//   3. Si no existe, confirma los metadatos contra RAWG y, si hay
//      suficiente confianza, crea el juego con status = 'verified';
//      si no, lo deja como 'pending' para revisión manual.
//
// Variables de entorno necesarias:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RAWG_API_KEY

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { resolveCanonicalQid } from "../_shared/wikidata.ts";
import { findRawgMatch, pickBestRawgMatch } from "../_shared/rawg.ts";

interface SubmissionPayload {
  title: string;
  region?: string; // si viene, se trata como alias regional candidato
  release_year?: number;
  developer_name?: string;
  submitted_by?: string; // uuid del usuario autenticado
}

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const RAWG_API_KEY = Deno.env.get("RAWG_API_KEY")!;

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  let payload: SubmissionPayload;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  if (!payload.title) {
    return json({ error: "title es obligatorio" }, 400);
  }

  try {
    // 1. Resolver QID canónico en Wikidata
    const { qid, candidates } = await resolveCanonicalQid(
      payload.title,
      payload.release_year ?? null,
    );

    if (!qid) {
      return json({
        status: "rejected",
        reason: "No se encontró un juego coincidente en Wikidata.",
        wikidata_candidates: candidates,
      });
    }

    // 2. ¿Ya existe un juego con este QID? -> fusionar como alias
    const { data: existingGame, error: existingErr } = await supabase
      .from("games")
      .select("id, canonical_title")
      .eq("wikidata_qid", qid)
      .maybeSingle();

    if (existingErr) throw existingErr;

    if (existingGame) {
      const { error: aliasErr } = await supabase.from("game_aliases").upsert(
        {
          game_id: existingGame.id,
          title: payload.title,
          region: payload.region ?? null,
        },
        { onConflict: "game_id,title,region" },
      );
      if (aliasErr) throw aliasErr;

      return json({
        status: "merged",
        merged_into: existingGame.id,
        canonical_title: existingGame.canonical_title,
        wikidata_qid: qid,
      });
    }

    // 3. Juego nuevo: confirmar metadatos contra RAWG antes de aceptarlo
    const rawgMatches = await findRawgMatch(payload.title, RAWG_API_KEY);
    const bestMatch = pickBestRawgMatch(
      rawgMatches,
      payload.title,
      payload.release_year ?? null,
    );

    const newGameId = slugify(payload.title, payload.release_year);
    const confident = Boolean(bestMatch);

    const { error: insertErr } = await supabase.from("games").insert({
      id: newGameId,
      canonical_title: payload.title,
      node_type: "digital_game",
      release_year:
        payload.release_year ??
        (bestMatch?.released ? new Date(bestMatch.released).getUTCFullYear() : null),
      developer_name: payload.developer_name ?? bestMatch?.developers?.[0] ?? null,
      cover_image_url: bestMatch?.backgroundImage ?? null,
      wikidata_qid: qid,
      rawg_id: bestMatch?.rawgId ?? null,
      status: confident ? "verified" : "pending",
      submitted_by: payload.submitted_by ?? null,
      verified_at: confident ? new Date().toISOString() : null,
    });

    if (insertErr) throw insertErr;

    return json({
      status: confident ? "verified" : "pending",
      game_id: newGameId,
      wikidata_qid: qid,
      rawg_match: bestMatch,
      reason: confident
        ? undefined
        : "No se encontró una coincidencia suficientemente segura en RAWG; queda pendiente de revisión manual.",
    });
  } catch (err) {
    console.error(err);
    return json({ error: "Error interno validando la aportación" }, 500);
  }
});

function slugify(title: string, year?: number): string {
  const base = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return year ? `${base}-${year}` : base;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
