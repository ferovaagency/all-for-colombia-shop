// Copia completa del catálogo de All For All, comprimida: GET /api/copia
//
// Es la única que consulta la base. La red de Vercel la guarda unos 50 minutos,
// así que la base se despierta como mucho una vez por hora, sin importar cuántas
// visitas o robots tenga la tienda. api/datos.js la reparte en trozos pequeños.
import { gzipSync } from "node:zlib";

// Datos públicos: los mismos que ya llegan a cualquier navegador. Con esta clave
// solo se lee lo que las políticas de la base dejan ver a un visitante.
const BASE = "https://mtnkiwjzdxqezelmvtot.supabase.co/rest/v1/";
const CLAVE_PUBLICA = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im10bmtpd2p6ZHhxZXplbG12dG90Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcwNjI2NjUsImV4cCI6MjA5MjYzODY2NX0.kRFCinKLqi1lG2Z8tf_Onum0hhc-DF7KK2kzm7b2mB4";

// Sin precios de distribuidor ni datos internos de inventario.
const PRODUCTO =
  "id,slug,name,description,short_description,price,sale_price,sku,stock,images,category_id,brand_id,specs,meta_title,meta_description,active,featured,created_at,updated_at,condition,warranty,brand,category,audiencia,specs_contexto,beneficios_reales,info_fabricante,por_que_comprar,faq,afirmacion_inicial,cierre_estrategico";
const EN_OFERTA = "product:products(slug,name,price,images)";

const PAGINA = 1000;

async function leer(consulta) {
  const filas = [];
  for (let desde = 0; ; desde += PAGINA) {
    const r = await fetch(`${BASE}${consulta}&limit=${PAGINA}&offset=${desde}`, {
      headers: { apikey: CLAVE_PUBLICA, Authorization: `Bearer ${CLAVE_PUBLICA}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) throw new Error(`${consulta.split("?")[0]} respondió ${r.status}`);
    const parte = await r.json();
    filas.push(...parte);
    if (parte.length < PAGINA) return filas;
  }
}

export async function GET() {
  try {
    const [products, categories, conteos, brands, reviews, deals, coupons, posts, blogs] = await Promise.all([
      leer(`products?select=${PRODUCTO}&active=eq.true&order=created_at.desc,id`),
      leer("categories?select=*&order=sort_order,id"),
      leer("categories_with_products?select=*&order=sort_order,id"),
      leer("brands?select=id,slug,name,logo,logo_url,show_in_home,display_order&order=name,id"),
      leer("product_reviews?select=*&order=created_at,id"),
      leer(`weekly_deals?select=id,discount_percent,reveal_at,ends_at,teaser_images,created_at,${EN_OFERTA}&is_active=eq.true&order=created_at.desc,id`),
      leer(`promo_coupons?select=id,code,headline,discount_percent,image_url,${EN_OFERTA}&is_active=eq.true&order=sort_order,id`),
      leer("blog_posts?select=id,slug,title,excerpt,cover_image,category,created_at&published=eq.true&order=created_at.desc,id"),
      leer("blogs?select=slug,fecha_publicacion,updated_at&publicado=eq.true&order=slug"),
    ]);
    // Un catálogo vacío es casi seguro un error: mejor que la tienda use su base.
    if (!products.length || !categories.length) throw new Error("el catálogo llegó vacío");
    const copia = { generado: new Date().toISOString(), products, categories, conteos, brands, reviews, deal: deals[0] ?? null, coupons: coupons.slice(0, 4), posts, blogs };
    return new Response(gzipSync(JSON.stringify(copia)), {
      headers: {
        "Content-Type": "application/gzip",
        "Cache-Control": "no-store",
        "Vercel-CDN-Cache-Control": "max-age=3000, stale-while-revalidate=300",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (e) {
    console.error("copia:", e.message);
    return new Response(JSON.stringify({ error: "sin copia" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  }
}
