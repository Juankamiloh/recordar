import { randomBytes } from "node:crypto";
import { feedback, json } from "../lib/core.mjs";

const FIELDS = ["gusta", "noGusta", "mejorar"];

// Guarda lo que la gente opina de la app. Nada identifica a la persona, salvo el nombre si lo escribe.
export default async (req) => {
  if (req.method !== "POST") return json({ error: "not_found" }, 404);
  try {
    const body = (await req.json().catch(() => null)) || {};
    const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const rec = { at: Date.now() };
    for (const f of FIELDS) rec[f] = clean(body[f], 1000);
    if (!FIELDS.some((f) => rec[f])) return json({ error: "empty" }, 400);
    rec.nombre = clean(body.nombre, 60);
    // La fecha va primero en la llave para poder listarlas en orden.
    await feedback().setJSON(`${rec.at}-${randomBytes(4).toString("hex")}`, rec);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "server" }, 500);
  }
};

export const config = {
  path: "/encuesta",
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
