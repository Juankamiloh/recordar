import { createHash, timingSafeEqual } from "node:crypto";
import { subs, feedback, dayKey, json } from "../lib/core.mjs";

const DAY = 24 * 60 * 60 * 1000;
const hash = (s) => createHash("sha256").update(s).digest();

// Solo entra quien tenga la clave PANEL_KEY de Netlify. Sin clave configurada, queda cerrado.
// La página manda la clave codificada para que acepte tildes y eñes.
function allowed(req) {
  const key = process.env.PANEL_KEY || "";
  return key.length >= 12 && timingSafeEqual(hash(encodeURIComponent(key)), hash(req.headers.get("x-panel-key") || ""));
}

async function readAll(store, keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 25) {
    out.push(...(await Promise.all(keys.slice(i, i + 25).map((k) => store.get(k, { type: "json" })))));
  }
  return out.filter(Boolean);
}

const keysOf = async (store) => (await store.list()).blobs.map((b) => b.key);

export default async (req) => {
  if (req.method !== "GET") return json({ error: "not_found" }, 404);
  if (!allowed(req)) return json({ error: "unauthorized" }, 401);
  try {
    const now = Date.now();
    const people = (await readAll(subs(), await keysOf(subs()))).filter((r) => r.subscription);
    const answerKeys = (await keysOf(feedback())).sort().reverse();
    const wroteIn = (r, days) => !!r.intentionDay && r.intentionDay >= dayKey(r.tz || "UTC", now - (days - 1) * DAY);
    // Solo números: lo que cada persona escribió para recordar nunca sale de aquí.
    const uso = {
      conNotificaciones: people.length,
      escribieronHoy: people.filter((r) => wroteIn(r, 1)).length,
      escribieron7: people.filter((r) => wroteIn(r, 7)).length,
      escribieron30: people.filter((r) => wroteIn(r, 30)).length,
      abrieron7: people.filter((r) => r.updated > now - 7 * DAY).length,
    };
    const res = json({ uso, total: answerKeys.length, respuestas: await readAll(feedback(), answerKeys.slice(0, 200)) });
    res.headers.set("cache-control", "no-store");
    return res;
  } catch (e) {
    console.error(e);
    return json({ error: "server" }, 500);
  }
};

export const config = {
  path: "/panel-datos",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
