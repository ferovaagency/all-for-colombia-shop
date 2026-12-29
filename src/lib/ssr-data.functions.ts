import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { leerCopia } from "./copia.server";

// Public read-only server functions used by route loaders so the SSR HTML
// includes real content (crucial for search engines and LLM crawlers that
// don't execute JS or bail before the client hydrates).
//
// Uses the service-role client purely for reads and returns only public,
// non-sensitive fields.
//
// Primero leen la copia del catálogo que se actualiza cada hora; la base solo se
// consulta si la copia falta o es vieja (ver copia.server.ts).

type HomeData = { categories: any[]; products: any[]; brands: any[]; posts: any[]; deal: any; coupons: any[] };
type ShopData = { products: any[]; categories: any[]; brands: any[] };

export const getHomeData = createServerFn({ method: "GET" }).handler(async (): Promise<HomeData> => {
  const copia = await leerCopia<HomeData>("inicio");
  if (copia) return copia;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // El home necesita el árbol completo de categorías (para agrupar por
    // subcategoría en el grid dinámico) y suficientes productos para el
    // catálogo con "Ver más".
    const [cats, prods, brs, blog, deal, coupons] = await Promise.all([
      supabaseAdmin.from("categories").select("*").order("sort_order"),
      supabaseAdmin
        .from("products")
        .select(
          "id,slug,name,price,sale_price,sku,images,stock,category_id,brand_id,featured,updated_at",
        )
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(60),
      supabaseAdmin
        .from("brands")
        .select("id,slug,name,logo,logo_url,show_in_home,display_order")
        .eq("show_in_home", true)
        .order("display_order", { ascending: true })
        .limit(20),
      supabaseAdmin
        .from("blog_posts")
        .select("id, slug, title, excerpt, cover_image, category, created_at")
        .eq("published", true)
        .order("created_at", { ascending: false })
        .limit(3),
      supabaseAdmin
        .from("weekly_deals")
        .select(
          "id, discount_percent, reveal_at, ends_at, teaser_images, product:products(slug, name, price, images)",
        )
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("promo_coupons" as any)
        .select(
          "id, code, headline, discount_percent, image_url, product:products(slug, name, price, images)",
        )
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .limit(4),
    ]);
    return {
      categories: cats.data ?? [],
      products: (prods.data ?? []).map((product) => ({
        ...product,
        images: product.images?.slice(0, 1) ?? [],
      })),
      brands: brs.data ?? [],
      posts: blog.data ?? [],
      deal: deal.data ?? null,
      coupons: coupons.data ?? [],
    };
  } catch (e) {
    console.error("getHomeData failed:", e);
    return { categories: [], products: [], brands: [], posts: [], deal: null, coupons: [] };
  }
});

export const getShopData = createServerFn({ method: "GET" }).handler(async (): Promise<ShopData> => {
  const copia = await leerCopia<ShopData>("tienda");
  if (copia) return copia;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [p, c, b] = await Promise.all([
      supabaseAdmin
        .from("products")
        .select(
          "id,slug,name,price,sale_price,sku,images,stock,category_id,created_at,categories(slug,name),brands(slug,name)",
        )
        .eq("active", true)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("categories")
        .select("id,slug,name,parent_id,sort_order")
        .order("sort_order"),
      supabaseAdmin.from("brands").select("id,slug,name").order("name"),
    ]);
    return {
      products: (p.data ?? []).map((product) => ({
        ...product,
        images: product.images?.slice(0, 1) ?? [],
      })),
      categories: c.data ?? [],
      brands: b.data ?? [],
    };
  } catch (e) {
    console.error("getShopData failed:", e);
    return { products: [], categories: [], brands: [] };
  }
});

export const getCategoriesData = createServerFn({ method: "GET" }).handler(async (): Promise<{ categories: any[] }> => {
  const copia = await leerCopia<{ categories: any[] }>("categorias");
  if (copia) return copia;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("categories_with_products" as any)
      .select("*")
      .order("sort_order");
    return { categories: (data as any[]) ?? [] };
  } catch (e) {
    console.error("getCategoriesData failed:", e);
    return { categories: [] as any[] };
  }
});

export const getProductBySlug = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data }): Promise<{ product: any; reviews: any[] | null }> => {
    const copia = await leerCopia<{ product: any; reviews: any[] }>("producto", { slug: data.slug });
    if (copia) return copia;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: product } = await supabaseAdmin
        .from("products")
        .select("*, categories(id,slug,name,parent_id), brands(slug,name)")
        .eq("slug", data.slug)
        .eq("active", true)
        .maybeSingle();
      return { product: product ?? null, reviews: null };
    } catch (e) {
      console.error("getProductBySlug failed:", e);
      return { product: null, reviews: null };
    }
  });

/** Productos relacionados de una ficha. Null: sin copia, el carrusel consulta la base. */
export const getCarouselItems = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z
      .object({
        producto: z.string().uuid(),
        categoria: z.string().uuid().nullish(),
        padre: z.string().uuid().nullish(),
        modo: z.enum(["related", "complementary"]),
        min: z.number().int().min(1).max(20),
        max: z.number().int().min(1).max(20),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ items: any[] | null }> => {
    const copia = await leerCopia<{ items: any[] }>("carrusel", {
      producto: data.producto,
      categoria: data.categoria ?? undefined,
      padre: data.padre ?? undefined,
      modo: data.modo,
      min: String(data.min),
      max: String(data.max),
    });
    return { items: copia?.items ?? null };
  });
