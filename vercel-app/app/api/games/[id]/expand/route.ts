// app/api/games/[id]/expand/route.ts
//
// GET /api/games/:id/expand
// Devuelve los nodos y conexiones a 1 salto de distancia del juego dado
// (precursores y sucesores directos). Los juegos que pertenecen a una saga
// y NO son hito (`is_saga_milestone = false`) se agregan en un único
// "stack_node" en vez de devolverse como nodos individuales.

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } },
) {
  const gameId = params.id;

  const { data: connections, error } = await supabase
    .from("connections")
    .select(
      `
      predecessor_id, successor_id, aspect, key_innovation,
      predecessor:games!connections_predecessor_id_fkey(
        id, canonical_title, node_type, release_year, developer_name,
        cover_image_url, saga_id, is_saga_milestone
      ),
      successor:games!connections_successor_id_fkey(
        id, canonical_title, node_type, release_year, developer_name,
        cover_image_url, saga_id, is_saga_milestone
      )
    `,
    )
    .or(`predecessor_id.eq.${gameId},successor_id.eq.${gameId}`)
    .eq("status", "verified");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Recolectar todos los juegos vecinos (excluyendo el propio nodo, que
  // el frontend ya tiene pintado).
  const neighborsById = new Map<string, any>();
  const rawConnections: { predecessor_id: string; successor_id: string }[] = [];

  for (const c of connections ?? []) {
    const pred = Array.isArray(c.predecessor) ? c.predecessor[0] : c.predecessor;
    const succ = Array.isArray(c.successor) ? c.successor[0] : c.successor;
    if (pred && pred.id !== gameId) neighborsById.set(pred.id, pred);
    if (succ && succ.id !== gameId) neighborsById.set(succ.id, succ);
    rawConnections.push({
      predecessor_id: c.predecessor_id,
      successor_id: c.successor_id,
    });
  }

  // Separar: juegos que se pintan tal cual, y juegos de saga no-hito que
  // hay que colapsar en un stack_node por saga.
  const standaloneGames: any[] = [];
  const sagaGroups = new Map<string, any[]>();

  for (const g of neighborsById.values()) {
    if (g.saga_id && !g.is_saga_milestone) {
      const arr = sagaGroups.get(g.saga_id) ?? [];
      arr.push(g);
      sagaGroups.set(g.saga_id, arr);
    } else {
      standaloneGames.push(toClientGame(g));
    }
  }

  const stackNodes: any[] = [];
  if (sagaGroups.size > 0) {
    const sagaIds = [...sagaGroups.keys()];
    const { data: sagas } = await supabase
      .from("sagas")
      .select("id, name")
      .in("id", sagaIds);
    const sagaNameById = new Map((sagas ?? []).map((s) => [s.id, s.name]));

    for (const [sagaId, games] of sagaGroups) {
      const years = games.map((g) => g.release_year).filter(Boolean);
      stackNodes.push({
        id: `stack-${sagaId}`,
        stack: true,
        sagaId,
        sagaName: sagaNameById.get(sagaId) ?? "Saga",
        yearRange:
          years.length > 0
            ? `${Math.min(...years)}–${Math.max(...years)}`
            : "",
        count: games.length,
        // ids reales, útiles para cuando el usuario abre el stack
        memberIds: games.map((g) => g.id),
      });
    }
  }

  // Reescribir conexiones para que apunten al stack_node cuando el juego
  // real quedó colapsado dentro de uno.
  const gameIdToStackId = new Map<string, string>();
  for (const [sagaId, games] of sagaGroups) {
    for (const g of games) gameIdToStackId.set(g.id, `stack-${sagaId}`);
  }

  const dedupedConnections = new Map<string, any>();
  for (const c of rawConnections) {
    const predecessor_id = gameIdToStackId.get(c.predecessor_id) ?? c.predecessor_id;
    const successor_id = gameIdToStackId.get(c.successor_id) ?? c.successor_id;
    if (predecessor_id === successor_id) continue; // evita auto-arcos por colapso
    const key = `${predecessor_id}->${successor_id}`;
    dedupedConnections.set(key, { predecessor_id, successor_id });
  }

  return NextResponse.json({
    games: [...standaloneGames, ...stackNodes],
    connections: [...dedupedConnections.values()],
  });
}

function toClientGame(g: any) {
  return {
    id: g.id,
    title: g.canonical_title,
    year: g.release_year,
    developer: g.developer_name,
    node_type: g.node_type,
    cover_image_url: g.cover_image_url,
    stack: false,
  };
}
