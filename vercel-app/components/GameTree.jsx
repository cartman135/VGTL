"use client";

/**
 * GameTree.jsx
 * -----------------------------------------------------------
 * Prototipo inicial del árbol genealógico de videojuegos.
 * Requiere:
 *   npm install @xyflow/react elkjs framer-motion
 *
 * Este componente demuestra:
 *  - Layout jerárquico vertical vía ELK (posiciones estables por año)
 *  - Carga perezosa: solo se pintan los nodos de la "columna vertebral"
 *    hasta que el usuario expande un nodo
 *  - Nodo custom "GameNode" (juego individual) y "StackNode" (saga apilada)
 *  - Resaltado del "hilo conductor" al buscar un juego
 * -----------------------------------------------------------
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  Handle,
  Position,
  useReactFlow,
  ReactFlowProvider,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import ELK from "elkjs/lib/elk.bundled.js";
import { motion, AnimatePresence } from "framer-motion";

const elk = new ELK();

const ELK_OPTIONS = {
  "elk.algorithm": "layered",
  "elk.direction": "RIGHT",
  "elk.layered.spacing.nodeNodeBetweenLayers": "90",
  "elk.spacing.nodeNode": "48",
};

// ---------------------------------------------------------------
// TOKENS DE DISEÑO
// Ver /DESIGN.md para la justificación de cada decisión.
// ---------------------------------------------------------------

const TOKENS = {
  bgCanvas: "#12141C",
  surfaceCard: "#1B1E2A",
  borderHairline: "#2E3244",
  accentAmber: "#E8A33D",
  accentThread: "#5FD4C4",
  accentSaga: "#9B7EDE",
  textPrimary: "#EDEEF5",
  textMuted: "#868C9F",
  fontMono: "'JetBrains Mono', ui-monospace, monospace",
  fontSans: "'Inter', system-ui, sans-serif",
};

// La forma de la tarjeta narra la transición analógico -> digital.
// analog_root: pill sin ángulos. arcade: una esquina cortada.
// digital_game: dos esquinas cortadas, como el borde de un chip/PCB.
function shapeForType(nodeType) {
  switch (nodeType) {
    case "analog_root":
      return { borderRadius: 999, clipPath: "none" };
    case "arcade":
      return {
        borderRadius: 4,
        clipPath: "polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 0 100%)",
      };
    case "digital_game":
    default:
      return {
        borderRadius: 4,
        clipPath:
          "polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 14px 100%, 0 calc(100% - 14px))",
      };
  }
}

// ---------------------------------------------------------------
// NODOS CUSTOM
// ---------------------------------------------------------------

function GameNode({ data }) {
  const shape = shapeForType(data.node_type);
  return (
    <div
      style={{
        background: TOKENS.surfaceCard,
        border: `1px solid ${
          data.highlighted
            ? TOKENS.accentThread
            : data.sagaMember
            ? `${TOKENS.accentSaga}8C` // borde violeta atenuado, ver DESIGN.md
            : TOKENS.borderHairline
        }`,
        ...shape,
        width: 168,
        padding: data.node_type === "analog_root" ? "10px 18px" : "10px 12px",
        color: TOKENS.textPrimary,
        fontFamily: TOKENS.fontSans,
        boxShadow: data.highlighted
          ? `0 0 0 3px ${TOKENS.accentThread}26`
          : "0 1px 2px rgba(0,0,0,0.4)",
        cursor: "pointer",
        transition: "border-color 160ms ease, box-shadow 160ms ease",
      }}
      onClick={() => {
        data.onExpand?.(data.id);
        data.onSelect?.(data.id);
      }}
    >
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} />
      <div
        style={{
          fontFamily: TOKENS.fontMono,
          fontSize: 11,
          color: TOKENS.textMuted,
          letterSpacing: 0.4,
        }}
      >
        {data.year ?? "—"}
      </div>
      <div style={{ fontSize: 13, fontWeight: 600, marginTop: 2, lineHeight: 1.25 }}>
        {data.title}
      </div>
      {data.developer && (
        <div style={{ fontSize: 11, color: TOKENS.textMuted, marginTop: 2 }}>
          {data.developer}
        </div>
      )}
      <Handle type="source" position={Position.Right} style={{ opacity: 0 }} />
    </div>
  );
}

function StackNode({ data }) {
  // Representa una saga completa colapsada (ej. "FIFA 08–24 · 15 títulos").
  // Siempre digital_game en forma (dos esquinas cortadas): una saga apilada
  // es, por definición, entregas modernas.
  const shape = shapeForType("digital_game");
  return (
    <div
      style={{
        position: "relative",
        width: 168,
        cursor: "pointer",
        fontFamily: TOKENS.fontSans,
      }}
      onClick={() => data.onOpenStack?.(data.sagaId)}
    >
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} />
      {[2, 1, 0].map((offset) => (
        <div
          key={offset}
          style={{
            position: "absolute",
            top: offset * 4,
            left: offset * 4,
            width: "100%",
            background: TOKENS.surfaceCard,
            border: `1px solid ${TOKENS.borderHairline}`,
            ...shape,
            padding: "10px 12px",
            zIndex: 3 - offset,
          }}
        >
          {offset === 0 && (
            <>
              <div
                style={{ fontFamily: TOKENS.fontMono, fontSize: 11, color: TOKENS.textMuted }}
              >
                {data.yearRange}
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: TOKENS.textPrimary }}>
                {data.sagaName}
              </div>
              <div style={{ fontSize: 11, color: TOKENS.accentAmber, marginTop: 2 }}>
                {data.open ? "▲ colapsar" : `${data.count} entregas ↗`}
              </div>
            </>
          )}
        </div>
      ))}
      <Handle type="source" position={Position.Right} style={{ opacity: 0 }} />
    </div>
  );
}

// ---------------------------------------------------------------
// PANEL LATERAL DE DETALLES (side drawer)
// Se cierra con la "X", con clic fuera (overlay) o con Escape.
// ---------------------------------------------------------------

function SideDrawer({ game, onClose }) {
  const open = Boolean(game);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(6,7,12,0.55)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 220ms ease",
          zIndex: 19,
        }}
      />
      <aside
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          height: "100%",
          width: 380,
          maxWidth: "88vw",
          background: TOKENS.surfaceCard,
          borderLeft: `1px solid ${TOKENS.borderHairline}`,
          transform: `translateX(${open ? "0" : "100%"})`,
          transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
          zIndex: 20,
          overflowY: "auto",
          boxShadow: "-12px 0 40px rgba(0,0,0,0.35)",
          fontFamily: TOKENS.fontSans,
          color: TOKENS.textPrimary,
        }}
      >
        {game && (
          <>
            <button
              onClick={onClose}
              aria-label="Cerrar"
              style={{
                position: "absolute",
                top: 14,
                right: 16,
                width: 28,
                height: 28,
                border: `1px solid ${TOKENS.borderHairline}`,
                background: "transparent",
                color: TOKENS.textMuted,
                borderRadius: 6,
                cursor: "pointer",
                fontSize: 14,
              }}
            >
              ✕
            </button>

            <div
              style={{
                width: "100%",
                height: 200,
                background: game.cover_image_url
                  ? `center/cover url(${game.cover_image_url})`
                  : "linear-gradient(135deg, #232738, #171A24)",
                borderBottom: `1px solid ${TOKENS.borderHairline}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: TOKENS.textMuted,
                fontFamily: TOKENS.fontMono,
                fontSize: 12,
              }}
            >
              {!game.cover_image_url && "sin carátula"}
            </div>

            <div style={{ padding: "20px 24px 32px" }}>
              <div style={{ fontFamily: TOKENS.fontMono, fontSize: 12, color: TOKENS.textMuted }}>
                {game.year ?? "Fecha incierta"}
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{game.title}</div>
              {game.developer && (
                <div style={{ fontSize: 13, color: TOKENS.textMuted, marginTop: 4 }}>
                  {game.developer}
                </div>
              )}

              {game.creators?.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <h5
                    style={{
                      margin: "0 0 8px",
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                      color: TOKENS.textMuted,
                      fontWeight: 600,
                    }}
                  >
                    Diseñadores / creadores clave
                  </h5>
                  {game.creators.map((c, i) => (
                    <div
                      key={i}
                      style={{
                        fontSize: 13,
                        padding: "6px 0",
                        borderTop: i === 0 ? "none" : `1px solid ${TOKENS.borderHairline}`,
                      }}
                    >
                      {c.url ? (
                        <a href={c.url} target="_blank" rel="noreferrer" style={{ color: TOKENS.textPrimary }}>
                          {c.name}
                        </a>
                      ) : (
                        c.name
                      )}
                      <div style={{ color: TOKENS.textMuted, fontSize: 11 }}>{c.role}</div>
                    </div>
                  ))}
                </div>
              )}

              {game.summary && (
                <div style={{ marginTop: 20 }}>
                  <h5
                    style={{
                      margin: "0 0 8px",
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                      color: TOKENS.textMuted,
                      fontWeight: 600,
                    }}
                  >
                    Resumen
                  </h5>
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>{game.summary}</p>
                </div>
              )}

              {game.context && (
                <div style={{ marginTop: 20 }}>
                  <h5
                    style={{
                      margin: "0 0 8px",
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                      color: TOKENS.textMuted,
                      fontWeight: 600,
                    }}
                  >
                    Contexto histórico
                  </h5>
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>{game.context}</p>
                </div>
              )}
            </div>
          </>
        )}
      </aside>
    </>
  );
}

const nodeTypes = { gameNode: GameNode, stackNode: StackNode };

// ---------------------------------------------------------------
// UTILIDAD: layout con ELK sobre un subconjunto de nodos/edges
// ---------------------------------------------------------------

async function layoutWithElk(nodes, edges) {
  const graph = {
    id: "root",
    layoutOptions: ELK_OPTIONS,
    children: nodes.map((n) => ({
      id: n.id,
      width: 168,
      height: 70,
    })),
    edges: edges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
  };

  const result = await elk.layout(graph);
  const positions = new Map(result.children.map((c) => [c.id, { x: c.x, y: c.y }]));

  return nodes.map((n) => ({
    ...n,
    position: positions.get(n.id) ?? n.position,
  }));
}

// ---------------------------------------------------------------
// COMPONENTE PRINCIPAL
// ---------------------------------------------------------------

function GameTreeInner({ backbone, fetchExpansion, fetchLineage, fetchSagaMembers }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [openStackIds, setOpenStackIds] = useState(new Set());
  const [selectedGameId, setSelectedGameId] = useState(null);
  const { fitView, setCenter } = useReactFlow();

  const selectedGame = useMemo(
    () => nodes.find((n) => n.id === selectedGameId)?.data ?? null,
    [nodes, selectedGameId]
  );

  const handleSelect = useCallback((gameId) => {
    setSelectedGameId(gameId);
  }, []);

  // Convierte los datos crudos de la API en nodos/edges de React Flow
  const toRfNode = useCallback(
    (game, highlighted = false) => ({
      id: game.id,
      type: game.stack ? "stackNode" : "gameNode",
      position: { x: 0, y: 0 }, // ELK recalcula esto
      data: {
        ...game,
        highlighted,
        onExpand: handleExpand,
        onOpenStack: handleOpenStack,
        onSelect: handleSelect,
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Carga inicial: solo la columna vertebral
  useEffect(() => {
    (async () => {
      const rfNodes = backbone.games.map((g) => toRfNode(g));
      const rfEdges = backbone.connections.map((c) => ({
        id: `${c.predecessor_id}->${c.successor_id}`,
        source: c.predecessor_id,
        target: c.successor_id,
        style: { stroke: TOKENS.borderHairline, strokeDasharray: "4 4" },
        animated: false,
      }));
      const laidOut = await layoutWithElk(rfNodes, rfEdges);
      setNodes(laidOut);
      setEdges(rfEdges);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backbone]);

  // Expandir un nodo: trae precursores/sucesores directos y los añade
  const handleExpand = useCallback(
    async (gameId) => {
      if (expandedIds.has(gameId)) return; // ya expandido
      const { games: newGames, connections: newConnections } =
        await fetchExpansion(gameId);

      setExpandedIds((prev) => new Set(prev).add(gameId));

      setNodes((prevNodes) => {
        const existingIds = new Set(prevNodes.map((n) => n.id));
        const additions = newGames
          .filter((g) => !existingIds.has(g.id))
          .map((g) => toRfNode(g));
        return [...prevNodes, ...additions];
      });

      setEdges((prevEdges) => {
        const existingIds = new Set(prevEdges.map((e) => e.id));
        const additions = newConnections
          .map((c) => ({
            id: `${c.predecessor_id}->${c.successor_id}`,
            source: c.predecessor_id,
            target: c.successor_id,
            style: { stroke: TOKENS.borderHairline, strokeDasharray: "4 4" },
          }))
          .filter((e) => !existingIds.has(e.id));
        return [...prevEdges, ...additions];
      });
    },
    [expandedIds, fetchExpansion, setNodes, setEdges, toRfNode]
  );

  // Despliegue de saga integrado en el árbol: las entregas aparecen como
  // tarjetas reales conectadas con --accent-saga (violeta sólido), no como
  // una lista de texto aparte. Un segundo clic colapsa la saga de nuevo.
  const handleOpenStack = useCallback(
    async (sagaId) => {
      const stackNodeId = `stack-${sagaId}`;
      const isOpen = openStackIds.has(sagaId);

      if (isOpen) {
        setOpenStackIds((prev) => {
          const next = new Set(prev);
          next.delete(sagaId);
          return next;
        });
        const { memberIds } = await fetchSagaMembers(sagaId);
        setNodes((prev) => prev.filter((n) => !memberIds.includes(n.id)));
        setEdges((prev) =>
          prev.filter((e) => !memberIds.includes(e.source) && !memberIds.includes(e.target))
        );
      } else {
        const { games: memberGames, connections: memberConnections } =
          await fetchSagaMembers(sagaId);

        setOpenStackIds((prev) => new Set(prev).add(sagaId));

        setNodes((prevNodes) => {
          const existingIds = new Set(prevNodes.map((n) => n.id));
          const additions = memberGames
            .filter((g) => !existingIds.has(g.id))
            .map((g) => toRfNode({ ...g, sagaMember: true }));
          return [...prevNodes, ...additions];
        });

        setEdges((prevEdges) => {
          const existingIds = new Set(prevEdges.map((e) => e.id));
          const additions = memberConnections
            .map((c) => ({
              id: `${c.predecessor_id}->${c.successor_id}`,
              source: c.predecessor_id,
              target: c.successor_id,
              style: { stroke: TOKENS.accentSaga, strokeWidth: 2 },
            }))
            .filter((e) => !existingIds.has(e.id));
          return [...prevEdges, ...additions];
        });
      }

      // Actualiza el label "N entregas ↗" / "▲ colapsar" del propio stack node
      setNodes((prev) =>
        prev.map((n) =>
          n.id === stackNodeId ? { ...n, data: { ...n.data, open: !isOpen } } : n
        )
      );
    },
    [openStackIds, fetchSagaMembers, toRfNode, setNodes, setEdges]
  );

  // Re-layout cada vez que cambia el número de nodos (expansión)
  useEffect(() => {
    if (nodes.length === 0) return;
    (async () => {
      const laidOut = await layoutWithElk(nodes, edges);
      setNodes(laidOut);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes.length, edges.length]);

  // Búsqueda + resaltado del hilo conductor
  const handleSearch = useCallback(
    async (term) => {
      setSearchTerm(term);
      if (!term) return;
      const match = nodes.find((n) =>
        n.data.title?.toLowerCase().includes(term.toLowerCase())
      );
      if (!match) return;

      const lineageIds = await fetchLineage(match.id); // array de ids raíz->nodo

      setNodes((prev) =>
        prev.map((n) => ({
          ...n,
          data: { ...n.data, highlighted: lineageIds.includes(n.id) },
        }))
      );
      setEdges((prev) =>
        prev.map((e) => {
          const onThread = lineageIds.includes(e.source) && lineageIds.includes(e.target);
          return {
            ...e,
            animated: onThread,
            style: onThread
              ? { stroke: TOKENS.accentThread, strokeDasharray: "0" }
              : { stroke: TOKENS.borderHairline, strokeDasharray: "4 4" },
          };
        })
      );

      setCenter(match.position.x + 84, match.position.y + 35, {
        zoom: 1.1,
        duration: 700,
      });
    },
    [nodes, fetchLineage, setNodes, setEdges, setCenter]
  );

  return (
    <div style={{ width: "100%", height: "100%", background: TOKENS.bgCanvas }}>
      <SideDrawer game={selectedGame} onClose={() => setSelectedGameId(null)} />
      <div
        style={{
          position: "absolute",
          zIndex: 10,
          top: 16,
          left: 16,
          right: 16,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <input
          value={searchTerm}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Buscar un juego… (ej. Breakout)"
          style={{
            width: 320,
            padding: "10px 14px",
            borderRadius: 8,
            border: `1px solid ${TOKENS.borderHairline}`,
            background: TOKENS.surfaceCard,
            color: TOKENS.textPrimary,
            fontFamily: TOKENS.fontSans,
            fontSize: 13,
            outline: "none",
          }}
          onFocus={(e) => (e.target.style.borderColor = TOKENS.accentThread)}
          onBlur={(e) => (e.target.style.borderColor = TOKENS.borderHairline)}
        />
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.2}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background color={TOKENS.borderHairline} gap={24} />
        <Controls showInteractive={false} />
        <MiniMap
          nodeColor={() => TOKENS.borderHairline}
          maskColor="rgba(0,0,0,0.6)"
          style={{ background: TOKENS.surfaceCard }}
        />
      </ReactFlow>
    </div>
  );
}

export default function GameTree(props) {
  return (
    <ReactFlowProvider>
      <GameTreeInner {...props} />
    </ReactFlowProvider>
  );
}

/**
 * EJEMPLO DE USO
 * -----------------------------------------------------------
 * <GameTree
 *   backbone={backboneDataFromSupabase}
 *   fetchExpansion={async (gameId) => {
 *     const res = await fetch(`/api/games/${gameId}/expand`);
 *     return res.json(); // { games: [...], connections: [...] }
 *   }}
 *   fetchLineage={async (gameId) => {
 *     const res = await fetch(`/api/games/${gameId}/lineage`);
 *     return res.json(); // array de ids en el camino raíz -> nodo
 *   }}
 *   fetchSagaMembers={async (sagaId) => {
 *     const res = await fetch(`/api/sagas/${sagaId}/members`);
 *     return res.json(); // { games: [...], connections: [...], memberIds: [...] }
 *   }}
 * />
 */
