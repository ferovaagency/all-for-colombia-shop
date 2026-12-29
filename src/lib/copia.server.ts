// Copia del catálogo que se actualiza cada hora (servicios/catalogo). Las páginas
// públicas la leen en vez de la base, para que las visitas y los robots no la
// mantengan encendida todo el día. El carrito y el pago siguen leyendo la base.
//
// Para volver atrás sin tocar código: secreto COPIA_CATALOGO_URL con el valor
// "no" en Lovable y publicar de nuevo.
const URL_COPIA = "https://catalogo-allforall.vercel.app";
const EDAD_MAXIMA = 3 * 60 * 60_000;

/** Devuelve null si no hay copia o es vieja: entonces se consulta la base. */
export async function leerCopia<T>(vista: string, pedido: Record<string, string | undefined> = {}): Promise<T | null> {
  const base = process.env.COPIA_CATALOGO_URL || URL_COPIA;
  if (!base.startsWith("https://")) return null;
  try {
    const q = new URLSearchParams({ vista });
    for (const [k, v] of Object.entries(pedido)) if (v) q.set(k, v);
    const r = await fetch(`${base}/api/datos?${q}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`respondió ${r.status}`);
    const datos = (await r.json()) as T & { generado: string };
    if (!(Date.now() - Date.parse(datos.generado) < EDAD_MAXIMA)) throw new Error(`copia vieja: ${datos.generado}`);
    return datos;
  } catch (e) {
    console.error(`copia ${vista}:`, e instanceof Error ? e.message : e);
    return null;
  }
}
