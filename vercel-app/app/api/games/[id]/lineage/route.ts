// app/api/games/[id]/lineage/route.ts
//
// GET /api/games/:id/lineage
// Devuelve los ids del camino completo desde la(s) raíz(ces) analógicas
// hasta el juego indicado, usando la función SQL recursiva get_lineage()
// definida en schema.sql. El frontend usa esta lista para resaltar el
// hilo conductor y hacer fitView sobre esos nodos.

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } },
) {
  const { data, error } = await supabase.rpc("get_lineage", {
    target_id: params.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // get_lineage devuelve filas { game_id, depth }; el frontend solo
  // necesita el array de ids para marcar highlighted=true.
  const ids = (data ?? []).map((row: { game_id: string }) => row.game_id);

  return NextResponse.json({ lineage: ids });
}
