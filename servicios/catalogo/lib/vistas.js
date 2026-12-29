// Lo que pide cada página, sacado de la copia con la misma forma que devolvían
// las consultas a la base (src/lib/ssr-data.functions.ts y ProductCarousel).
const elegir = (o, campos) => Object.fromEntries(campos.map((c) => [c, o[c] ?? null]));
const reciente = (a, b) => String(b.updated_at).localeCompare(String(a.updated_at));
const TARJETA = ["id", "slug", "name", "price", "sale_price", "sku", "stock", "category_id"];

/** Añade índices una sola vez por copia. */
export function preparar(copia) {
  const categoria = new Map(copia.categories.map((c) => [c.id, c]));
  const marca = new Map(copia.brands.map((b) => [b.id, b]));
  const resenas = new Map();
  for (const r of copia.reviews) resenas.set(r.product_id, [...(resenas.get(r.product_id) ?? []), r]);
  return { ...copia, categoria, marca, resenas, porSlug: new Map(copia.products.map((p) => [p.slug, p])) };
}

const deCategoria = (c, p, campos) => (c.categoria.has(p.category_id) ? elegir(c.categoria.get(p.category_id), campos) : null);
const deMarca = (c, p) => (c.marca.has(p.brand_id) ? elegir(c.marca.get(p.brand_id), ["slug", "name"]) : null);
const unaImagen = (p) => ({ images: p.images?.slice(0, 1) ?? [] });

function carrusel(c, { producto, categoria, padre, modo, min, max }) {
  const minimo = Math.min(Number(min) || 4, 20);
  const maximo = Math.min(Number(max) || 8, 20);
  const padreDe = (p) => c.categoria.get(p.category_id)?.parent_id ?? null;
  const todos = c.products.filter((p) => p.id !== producto && c.categoria.has(p.category_id));
  let lista = todos;
  if (modo === "related" && categoria) lista = todos.filter((p) => p.category_id === categoria);
  if (modo === "complementary" && padre) {
    lista = todos.filter((p) => padreDe(p) && padreDe(p) !== padre);
    if (lista.length < minimo) lista = todos.filter((p) => padreDe(p) !== padre);
  }
  if (modo === "related" && lista.length < minimo && padre) {
    const hermanos = todos.filter((p) => padreDe(p) === padre);
    if (hermanos.length > lista.length) lista = hermanos;
  }
  return lista.slice(0, maximo).map((p) => ({
    ...elegir(p, ["id", "slug", "name", "price", "sale_price", "brand", "category_id"]),
    ...unaImagen(p),
    categories: { id: p.category_id, parent_id: padreDe(p) },
  }));
}

export const vistas = {
  inicio: (c) => ({
    categories: c.categories,
    products: [...c.products].sort(reciente).slice(0, 60).map((p) => ({ ...elegir(p, [...TARJETA, "brand_id", "featured", "updated_at"]), ...unaImagen(p) })),
    brands: c.brands
      .filter((b) => b.show_in_home)
      .sort((a, b) => (a.display_order ?? Infinity) - (b.display_order ?? Infinity) || 0)
      .slice(0, 20),
    posts: c.posts.slice(0, 3),
    deal: c.deal,
    coupons: c.coupons,
  }),
  tienda: (c) => ({
    products: c.products.map((p) => ({
      ...elegir(p, [...TARJETA, "created_at"]),
      ...unaImagen(p),
      categories: deCategoria(c, p, ["slug", "name"]),
      brands: deMarca(c, p),
    })),
    categories: c.categories.map((x) => elegir(x, ["id", "slug", "name", "parent_id", "sort_order"])),
    brands: c.brands.map((b) => elegir(b, ["id", "slug", "name"])),
  }),
  categorias: (c) => ({ categories: c.conteos }),
  producto: (c, { slug }) => {
    const p = c.porSlug.get(slug);
    if (!p) return { product: null, reviews: [] };
    return {
      product: { ...p, categories: deCategoria(c, p, ["id", "slug", "name", "parent_id"]), brands: deMarca(c, p) },
      reviews: c.resenas.get(p.id) ?? [],
    };
  },
  carrusel: (c, q) => ({ items: carrusel(c, q) }),
  mapa: (c) => ({
    products: [...c.products].sort(reciente).map((p) => elegir(p, ["slug", "updated_at"])),
    categories: c.conteos.map((x) => ({ slug: x.slug })),
    blogs: c.blogs,
  }),
  feed: (c) => ({
    products: [...c.products]
      .sort(reciente)
      .filter((p) => p.price > 0 && p.stock > 0)
      .map((p) => elegir(p, ["id", "slug", "name", "description", "short_description", "price", "sale_price", "stock", "images", "brand", "category", "sku", "condition"])),
  }),
};
