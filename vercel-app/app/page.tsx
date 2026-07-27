import { redirect } from "next/navigation";

// El prototipo 100% funcional vive en /public/demo.html (HTML/JS vanilla,
// sin dependencias ni backend). Es lo que hemos estado probando en el
// chat: niebla de guerra, drawer lateral, sagas en el lienzo, regla
// temporal con LOD por colisión, bandas semánticas y límites de cámara.
//
// El componente de producción real (React Flow + ELK + Supabase) vive en
// /components/GameTree.jsx y todavía no está conectado a ninguna página:
// ver el README para el plan de migración cuando tengas Supabase listo.
export default function HomePage() {
  redirect("/demo.html");
}
