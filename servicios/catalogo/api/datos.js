// Trozos de la copia del catálogo: GET /api/datos?vista=producto&slug=...
//
// No consulta la base: lee /api/copia, que la red de Vercel ya tiene guardada.
// Cada respuesta dice cuándo se hizo la copia (`generado`); si es muy vieja o
// falta, la tienda vuelve a leer su base. Ver src/lib/copia.server.ts.
import { gunzipSync, gzipSync } from "node:zlib";
import { preparar, vistas } from "../lib/vistas.js";

const CORTO = 5 * 60_000;
let guardada = null; // { hasta, promesa }

async function traer(origen) {
  const r = await fetch(`${origen}/api/copia`, { signal: AbortSignal.timeout(25_000) });
  if (!r.ok) throw new Error(`copia respondió ${r.status}`);
  return preparar(JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer()))));
}

function copia(origen) {
  if (!guardada || guardada.hasta < Date.now()) {
    const promesa = traer(origen);
    guardada = { hasta: Date.now() + CORTO, promesa };
    promesa.catch(() => (guardada = null));
  }
  return guardada.promesa;
}

const responder = (cuerpo, status, cache) =>
  new Response(gzipSync(JSON.stringify(cuerpo)), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Content-Encoding": "gzip",
      "Cache-Control": "no-store",
      ...(cache ? { "Vercel-CDN-Cache-Control": "max-age=300" } : {}),
      "X-Robots-Tag": "noindex",
    },
  });

export async function GET(request) {
  const url = new URL(request.url, `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "localhost"}`);
  const { vista, ...pedido } = Object.fromEntries(url.searchParams);
  if (!Object.hasOwn(vistas, vista ?? "")) return responder({ error: "vista inválida" }, 400);
  try {
    const c = await copia(process.env.COPIA_ORIGEN || `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
    return responder({ generado: c.generado, ...vistas[vista](c, pedido) }, 200, true);
  } catch (e) {
    console.error(`datos ${vista}:`, e.message);
    return responder({ error: "sin copia" }, 503);
  }
}
