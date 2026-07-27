// app/api/sagas/[sagaId]/members/route.ts
//
// GET /api/sagas/:sagaId/members
// Devuelve las entregas de una saga (juegos con saga_id = sagaId) junto con
// las conexiones internas entre ellas, para que el frontend las despliegue
// como tarjetas reales en el lienzo, conectadas con --accent-saga.

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(
  _req: NextRequest,
  { params }: { params: { sagaId: string } },
) {
  const { data: members, error: membersErr } = await supabase
    .from("games")
    .select("id, canonical_title, node_type, release_year, developer_name, cover_image_url")
    .eq("saga_id", params.sagaId)
    .eq("is_saga_milestone", false)
    .order("release_year", { ascending: true });

  if (membersErr) {
    return NextResponse.json({ error: membersErr.message }, { status: 500 });
  }

  const memberIds = (members ?? []).map((m) => m.id);

  // Conexiones documentadas explícitamente entre entregas de la saga.
  const { data: connections, error: connErr } = await supabase
    .from("connections")
    .select("predecessor_id, successor_id")
    .in("predecessor_id", memberIds)
    .in("successor_id", memberIds)
    .eq("status", "verified");

  if (connErr) {
    return NextResponse.json({ error: connErr.message }, { status: 500 });
  }

  // Si no hay conexiones explícitas registradas entre entregas, se genera
  // una cadena cronológica implícita (entrega N -> entrega N+1) como
  // fallback razonable para la mini-timeline visual.
  const finalConnections =
    connections && connections.length > 0
      ? connections
      : (members ?? []).slice(1).map((m, i) => ({
          predecessor_id: members![i].id,
          successor_id: m.id,
        }));

  return NextResponse.json({
    games: (members ?? []).map((g) => ({
      id: g.id,
      title: g.canonical_title,
      year: g.release_year,
      developer: g.developer_name,
      node_type: g.node_type,
      cover_image_url: g.cover_image_url,
      stack: false,
    })),
    connections: finalConnections,
    memberIds,
  });
}
