import { createFileRoute, Link } from "@tanstack/react-router";
import { canonicalUrl, withCanonical } from "@/lib/seo";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useCart, formatCOP } from "@/lib/cart";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProductCarousel } from "@/components/products/ProductCarousel";
import { PaymentMethodsBadges } from "@/components/products/PaymentMethodsBadges";
import {
  ShoppingCart,
  ChevronRight,
  Star,
  ShieldCheck,
  Package,
  Clock,
  MessageCircle,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { trackViewItem, trackAddToCart, trackWhatsAppClick } from "@/lib/analytics";
import { logAvailabilityRequest } from "@/lib/availability";
import { cn } from "@/lib/utils";
import { getProductBySlug } from "@/lib/ssr-data.functions";
import { LegalLink } from "@/components/legal/ConsentControls";
import { OfferCountdownBadge, OfferCountdownBanner } from "@/components/shop/OfferCountdown";
import { ProductImage } from "@/components/shop/ProductImage";

export const Route = createFileRoute("/producto/$slug")({
  loader: ({ params }) => getProductBySlug({ data: { slug: params.slug } }),
  head: ({ params, loaderData }) => {
    const url = canonicalUrl(`/producto/${params.slug}`);
    const p: any = (loaderData as any)?.product;
    if (!p) return withCanonical(url, { meta: [{ title: "Producto — All For All" }] });
    const title = p.meta_title || `${p.name} — All For All`;
    const description =
      p.meta_description ||
      p.short_description ||
      `Compra ${p.name} en All For All. Envíos a toda Colombia.`;
    const image = Array.isArray(p.images) && p.images[0] ? p.images[0] : undefined;
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "product" },
    ];
    if (image) {
      meta.push({ property: "og:image", content: image });
      meta.push({ name: "twitter:image", content: image });
    }
    return withCanonical(url, { meta });
  },
  component: ProductDetailPage,
});

const WHATSAPP_NUMBER = "573134977955";

type DBProduct = {
  id: string;
  slug: string;
  name: string;
  price: number | null;
  sale_price: number | null;
  sku: string | null;
  images: string[] | null;
  stock: number | null;
  category_id: string | null;
  short_description: string | null;
  description: string | null;
  specs: Record<string, unknown> | null;
  condition: string | null;
  warranty: string | null;
  meta_title: string | null;
  meta_description: string | null;
  // Editorial Ferova
  afirmacion_inicial: string | null;
  audiencia: Array<{ grupo: string; perfil: string; caso_uso: string }> | null;
  specs_contexto: Array<{ spec: string; valor: string; significado: string }> | null;
  beneficios_reales: Array<{ feature: string; beneficio: string }> | null;
  info_fabricante: string | null;
  por_que_comprar: Array<{ argumento: string; detalle: string }> | null;
  faq: Array<{ pregunta: string; respuesta: string }> | null;
  cierre_estrategico: string | null;
  brands?: { slug: string; name: string } | null;
  categories?: { id: string; slug: string; name: string; parent_id: string | null } | null;
};

type Review = {
  id: string;
  nombre_completo: string;
  ciudad: string;
  cargo: string;
  rating: number;
  contenido: string;
  pie_nota?: string | null;
};

function ProductDetailPage() {
  const { slug } = Route.useParams();
  const initial = Route.useLoaderData();
  const { add } = useCart();

  const [product, setProduct] = useState<DBProduct | null>((initial as any)?.product ?? null);
  const [loading, setLoading] = useState(!(initial as any)?.product);
  const [imageIdx, setImageIdx] = useState(0);
  const [reviews, setReviews] = useState<Review[]>((initial as any)?.reviews ?? []);

  useEffect(() => {
    setImageIdx(0);
    // Lo normal: la ficha ya llegó con la página. El precio y las existencias se
    // confirman en la base al abrir el carrito (useCartStock).
    const cargado = (initial as any)?.product as DBProduct | null;
    if (cargado?.slug === slug) {
      setProduct(cargado);
      setLoading(false);
      return;
    }
    (async () => {
      const { data } = await supabase
        .from("products")
        .select("*, categories(id,slug,name,parent_id), brands(slug,name)")
        .eq("slug", slug)
        .eq("active", true)
        .maybeSingle();
      setProduct(data as DBProduct | null);
      setLoading(false);
    })();
  }, [slug, initial]);

  useEffect(() => {
    if (!product?.id) return;
    const cargadas = (initial as any)?.product?.id === product.id && (initial as any)?.reviews;
    if (cargadas) setReviews(cargadas as Review[]);
    else
      supabase
        .from("product_reviews")
        .select("*")
        .eq("product_id", product.id)
        .order("created_at", { ascending: true })
        .then(({ data }) => setReviews((data || []) as Review[]));
    trackViewItem({
      item_id: product.sku || product.id,
      item_name: product.name,
      price: Number(product.sale_price ?? product.price ?? 0),
      item_brand: product.brands?.name,
      item_category: product.categories?.name,
    });
  }, [product?.id]);

  // (carruseles delegados a <ProductCarousel />)

  // Update document head with meta tags + Open Graph
  useEffect(() => {
    if (!product) return;
    const title = product.meta_title || `${product.name} | All For All`;
    const desc = product.meta_description || product.short_description || "";
    document.title = title;
    const setMeta = (name: string, content: string) => {
      let m = document.querySelector(`meta[name="${name}"]`);
      if (!m) {
        m = document.createElement("meta");
        m.setAttribute("name", name);
        document.head.appendChild(m);
      }
      m.setAttribute("content", content);
    };
    const setOG = (property: string, content: string) => {
      let m = document.querySelector(`meta[property="${property}"]`);
      if (!m) {
        m = document.createElement("meta");
        m.setAttribute("property", property);
        document.head.appendChild(m);
      }
      m.setAttribute("content", content);
    };
    setMeta("description", desc);
    setOG("og:title", title);
    setOG("og:description", desc);
    setOG("og:type", "product");
    if (product.images?.[0]) setOG("og:image", product.images[0]);
  }, [product?.id]);

  const finalPrice = product?.sale_price ?? product?.price ?? 0;
  const hasDiscount = !!(
    product?.sale_price &&
    product?.price &&
    product.sale_price < product.price
  );
  const inStock = (product?.stock ?? 0) > 0;
  const isLowStock = inStock && (product?.stock ?? 0) <= 3;
  const images = useMemo(() => product?.images ?? [], [product?.images]);

  const productUrl = typeof window !== "undefined" ? window.location.href : "";
  const whatsappLink = product
    ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hola, me interesa el producto ${product.name}: ${productUrl}`)}`
    : "#";
  const availabilityLink = product
    ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hola, quisiera consultar la disponibilidad de ${product.name}: ${productUrl}`)}`
    : "#";

  if (loading) return <div className="container mx-auto px-4 py-12">Cargando...</div>;
  if (!product) {
    return (
      <div className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold mb-2">Producto no encontrado</h1>
        <p className="text-muted-foreground mb-6">
          El producto que buscas no existe o no está disponible.
        </p>
        <Button asChild>
          <Link to="/tienda">Volver a la tienda</Link>
        </Button>
      </div>
    );
  }

  const handleAdd = () => {
    add({
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: finalPrice,
      image: images[0],
      sku: product.sku ?? undefined,
    });
    trackAddToCart({
      item_id: product.sku || product.id,
      item_name: product.name,
      price: finalPrice,
      quantity: 1,
      item_brand: product.brands?.name,
      item_category: product.categories?.name,
    });
    toast.success(`${product.name} agregado al carrito`);
  };

  const specsEntries =
    product.specs && typeof product.specs === "object"
      ? Object.entries(product.specs as Record<string, unknown>)
      : [];

  const avgRating = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;

  // Un único bloque Product: antes había dos (uno con offers y otro con
  // review/aggregateRating) y Google podía quedarse con el equivocado.
  // description e image se omiten cuando están vacíos en vez de emitirse como
  // "" o []: hay productos sin descripción y sin imagen, y una clave vacía es
  // peor que una clave ausente.
  const schemaDescription = product.short_description || product.description || "";
  // Fin del año siguiente: fecha razonable y estable para priceValidUntil.
  const priceValidUntil = `${new Date().getFullYear() + 1}-12-31`;

  const jsonLd = {
    "@context": "https://schema.org/",
    "@type": "Product",
    name: product.name,
    ...(schemaDescription ? { description: schemaDescription } : {}),
    sku: product.sku || undefined,
    ...(images.length > 0 ? { image: images } : {}),
    brand: product.brands?.name ? { "@type": "Brand", name: product.brands.name } : undefined,
    offers: {
      "@type": "Offer",
      price: finalPrice,
      priceCurrency: "COP",
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      priceValidUntil,
      // No usa productUrl porque ese depende de window y sale como "" en el
      // HTML servido, que es justamente el que leen los crawlers. Se calcula
      // con el mismo canonicalUrl que emite el canonical de la ruta, así el
      // schema y el canonical nunca se contradicen.
      url: canonicalUrl(`/producto/${slug}`),
    },
    ...(reviews.length > 0
      ? {
          review: reviews.map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.nombre_completo },
            reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 },
            reviewBody: r.contenido,
          })),
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: (
              reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length
            ).toFixed(1),
            reviewCount: reviews.length,
          },
        }
      : {}),
  };

  return (
    <div className="container mx-auto px-4 py-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb */}
      <nav className="flex items-center gap-1 text-sm text-muted-foreground mb-6 flex-wrap">
        <Link to="/" className="hover:text-foreground">
          Inicio
        </Link>
        <ChevronRight className="h-3 w-3" />
        <Link to="/tienda" className="hover:text-foreground">
          Tienda
        </Link>
        {product.categories?.name && (
          <>
            <ChevronRight className="h-3 w-3" />
            <Link
              to="/tienda"
              search={{ category: product.categories.slug } as never}
              className="hover:text-foreground"
            >
              {product.categories.name}
            </Link>
          </>
        )}
        <ChevronRight className="h-3 w-3" />
        <span className="text-foreground font-medium truncate max-w-[200px]">{product.name}</span>
      </nav>

      {/* Main grid */}
      <div className="grid md:grid-cols-2 gap-10">
        {/* Gallery */}
        <div>
          <div className="aspect-square max-w-md mx-auto md:mx-0 bg-white rounded-xl overflow-hidden border flex items-center justify-center">
            {images[imageIdx] ? (
              <ProductImage
                src={images[imageIdx]}
                alt={product.name}
                loading="eager"
                fetchPriority="high"
                className="p-4 md:p-6"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                Sin imagen
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2 mt-3 max-w-md mx-auto md:mx-0">
              {images.slice(0, 5).map((img: string, i: number) => (
                <button
                  key={i}
                  onClick={() => setImageIdx(i)}
                  className={cn(
                    "aspect-square rounded-lg overflow-hidden border-2 bg-white flex items-center justify-center p-1",
                    i === imageIdx
                      ? "border-primary"
                      : "border-transparent hover:border-muted-foreground/30",
                  )}
                >
                  <ProductImage src={img} alt="" className="p-1" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div>
          <div className="flex flex-wrap gap-2 mb-3">
            <span className="inline-flex items-center gap-1 bg-green-50 text-green-700 text-xs font-semibold px-2.5 py-1 rounded-full border border-green-200">
              <Package className="h-3 w-3" /> {product.condition || "Nuevo"}
            </span>
            <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 text-xs font-semibold px-2.5 py-1 rounded-full border border-blue-200">
              <ShieldCheck className="h-3 w-3" /> {product.warranty || "12 meses con fabricante"}
            </span>
          </div>

          {product.brands?.name && (
            <p className="text-sm text-muted-foreground font-medium mb-1">{product.brands.name}</p>
          )}
          <h1 className="text-3xl md:text-4xl font-bold mb-3">{product.name}</h1>

          {reviews.length > 0 && (
            <div className="flex items-center gap-2 mb-3">
              <div className="flex">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={cn(
                      "h-4 w-4",
                      s <= Math.round(avgRating)
                        ? "fill-yellow-400 text-yellow-400"
                        : "text-gray-300",
                    )}
                  />
                ))}
              </div>
              <span className="text-sm text-muted-foreground">({reviews.length} reseñas)</span>
            </div>
          )}

          <div className="flex items-baseline gap-3 mb-4 flex-wrap">
            <span className="text-3xl font-bold text-primary">{formatCOP(finalPrice)}</span>
            {hasDiscount && (
              <>
                <span className="text-xl line-through text-muted-foreground">
                  {formatCOP(product.price ?? 0)}
                </span>
                <span className="bg-destructive/10 text-destructive text-sm font-bold px-2 py-1 rounded">
                  -
                  {Math.round(
                    (1 - (product.sale_price as number) / (product.price as number)) * 100,
                  )}
                  %
                </span>
              </>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 bg-green-50 border border-green-200 text-green-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-4">
            <Truck className="h-3.5 w-3.5" /> Envíos a todo el país · flete calculado en el checkout
          </div>

          {/* Urgencia: el precio de oferta sólo se mantiene mientras corra el reloj */}
          {hasDiscount && <OfferCountdownBanner className="mb-4" />}

          {product.short_description && (
            <p className="text-muted-foreground mb-4">{product.short_description}</p>
          )}

          {inStock ? (
            isLowStock && (
              <div className="inline-flex items-center gap-1.5 bg-orange-50 border border-orange-200 text-orange-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-4">
                <Clock className="h-3 w-3" /> Últimas unidades
              </div>
            )
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-4">
              Agotado temporalmente
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
            <Button onClick={handleAdd} size="lg" className="w-full h-12" disabled={!inStock}>
              <ShoppingCart className="h-4 w-4 mr-2" /> {inStock ? "Agregar al carrito" : "Agotado"}
            </Button>
            <a
              href={inStock ? whatsappLink : availabilityLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (!inStock) {
                  logAvailabilityRequest(product, "product_detail");
                  trackWhatsAppClick("consultar_disponibilidad", { item_name: product.name });
                }
                trackWhatsAppClick("product_detail", { sku: product.sku, product_id: product.id });
              }}
              className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-md font-medium text-white shadow transition-colors"
              style={{ backgroundColor: "#25D366" }}
            >
              <MessageCircle className="h-4 w-4" />{" "}
              {inStock ? "Consultar por WhatsApp" : "Consultar disponibilidad"}
            </a>
          </div>

          {/* Trust micro-signals to reduce bounce */}
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-muted-foreground mb-4">
            <li className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-green-600" /> Compra 100% segura
            </li>
            <li className="flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5 text-blue-600" /> Envíos a toda Colombia
            </li>
            <li className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-orange-600" /> Despacho en 24–48h
            </li>
          </ul>

          <PaymentMethodsBadges />

          {/* Advertencias legales obligatorias en la ficha de producto */}
          <div className="mt-4 space-y-1.5 text-[11px] text-muted-foreground leading-relaxed">
            <p>
              Los precios publicados incluyen los impuestos aplicables, salvo que se indique
              expresamente lo contrario. El costo del envío se calcula según la ciudad de destino
              y se informa antes de finalizar la compra.
            </p>
            <p>
              Las imágenes son ilustrativas y pueden presentar ligeras variaciones respecto al
              producto recibido, sin afectar sus características esenciales.
            </p>
            <p>
              La disponibilidad del inventario se actualiza periódicamente. La existencia mostrada
              puede variar hasta la confirmación definitiva del pedido.
            </p>
            <p>
              Las garantías aplican conforme al Estatuto del Consumidor y a las condiciones
              particulares de cada fabricante. Consulta la{" "}
              <LegalLink doc="garantias" className="text-secondary" /> y la{" "}
              <LegalLink doc="cambios" className="text-secondary" />.
            </p>
          </div>

          {specsEntries.length > 0 && (
            <div className="bg-muted/40 border rounded-lg p-4">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                Características destacadas
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                {specsEntries.slice(0, 4).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium text-right">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Sticky mobile CTA bar — always visible for higher conversion */}
      <div className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/95 backdrop-blur border-t shadow-[0_-4px_20px_rgba(0,0,0,0.08)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2">
          <div className="flex-shrink-0">
            <p className="text-[10px] text-muted-foreground leading-none mb-0.5">Precio</p>
            <p className="text-base font-bold text-primary leading-none">{formatCOP(finalPrice)}</p>
            {hasDiscount && <OfferCountdownBadge className="mt-1" />}
          </div>
          <a
            href={inStock ? whatsappLink : availabilityLink}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={inStock ? "Consultar por WhatsApp" : "Consultar disponibilidad"}
            onClick={() =>
              trackWhatsAppClick("product_sticky", { sku: product.sku, product_id: product.id })
            }
            className="h-11 w-11 flex-shrink-0 inline-flex items-center justify-center rounded-md text-white shadow"
            style={{ backgroundColor: "#25D366" }}
          >
            <MessageCircle className="h-5 w-5" />
          </a>
          <Button onClick={handleAdd} className="flex-1 h-11" disabled={!inStock}>
            <ShoppingCart className="h-4 w-4 mr-2" />
            {inStock ? "Agregar" : "Agotado"}
          </Button>
        </div>
      </div>

      {/* Bottom spacer so sticky bar doesn't cover content on mobile */}
      <div className="h-20 md:hidden" aria-hidden />

      {/* Complementarios bajo la grid principal */}
      <ProductCarousel
        title="Productos que complementan tu compra"
        subtitle="De otras categorías que potencian este producto"
        productId={product.id}
        categoryId={product.category_id}
        parentCategoryId={product.categories?.parent_id}
        mode="complementary"
        minItems={3}
        maxItems={8}
      />

      {/* Tabs */}
      <section className="mt-14">
        <Tabs defaultValue="description">
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="description">Descripción</TabsTrigger>
            <TabsTrigger value="specs">Especificaciones</TabsTrigger>
            <TabsTrigger value="reviews">Reseñas</TabsTrigger>
          </TabsList>

          <TabsContent value="description" className="pt-6">
            <div className="product-editorial">
              {product.afirmacion_inicial && (
                <p className="lead-paragraph">{product.afirmacion_inicial}</p>
              )}
              {product.description &&
                (product.description.trim().startsWith("<") ? (
                  <div dangerouslySetInnerHTML={{ __html: product.description }} />
                ) : (
                  <p className="whitespace-pre-wrap">{product.description}</p>
                ))}
              {!product.afirmacion_inicial && !product.description && (
                <p className="text-muted-foreground">Sin descripción disponible.</p>
              )}

              {product.audiencia && product.audiencia.length > 0 && (
                <>
                  <h2>¿Para quién es este producto?</h2>
                  <div className="grid md:grid-cols-3 gap-4 not-prose">
                    {product.audiencia.map((a, i) => (
                      <div key={i} className="audience-card">
                        <p className="font-semibold text-sm mb-1">{a.grupo}</p>
                        <p className="text-xs text-muted-foreground mb-2">{a.perfil}</p>
                        <p className="text-sm">{a.caso_uso}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {product.beneficios_reales && product.beneficios_reales.length > 0 && (
                <>
                  <h2>Beneficios reales</h2>
                  <div className="grid md:grid-cols-2 gap-3">
                    {product.beneficios_reales.map((b, i) => (
                      <div key={i} className="benefit-item">
                        <span className="benefit-icon">{i + 1}</span>
                        <div>
                          <p className="font-semibold text-foreground mb-1">{b.feature}</p>
                          <p className="text-sm text-muted-foreground m-0">{b.beneficio}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {product.info_fabricante && (
                <div className="manufacturer-block">
                  <h2>Sobre {product.brands?.name || "el fabricante"}</h2>
                  <p>{product.info_fabricante}</p>
                </div>
              )}

              {product.por_que_comprar && product.por_que_comprar.length > 0 && (
                <>
                  <h2>¿Por qué comprarlo en All For All?</h2>
                  <div className="grid md:grid-cols-2 gap-3">
                    {product.por_que_comprar.map((p, i) => (
                      <div key={i} className="why-buy-card">
                        <h3>{p.argumento}</h3>
                        <p className="text-sm text-muted-foreground m-0">{p.detalle}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {product.faq && product.faq.length > 0 && (
                <>
                  <h2>Preguntas frecuentes</h2>
                  <div>
                    {product.faq.map((q, i) => (
                      <details key={i} className="faq-item">
                        <summary>{q.pregunta}</summary>
                        <div className="faq-answer">{q.respuesta}</div>
                      </details>
                    ))}
                  </div>
                </>
              )}

              {product.cierre_estrategico && (
                <div className="closing-block">
                  <p>{product.cierre_estrategico}</p>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="specs" className="pt-6">
            {product.specs_contexto && product.specs_contexto.length > 0 ? (
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-4 py-2 text-left">Especificación</th>
                      <th className="px-4 py-2 text-left">Valor</th>
                      <th className="px-4 py-2 text-left">¿Qué significa para ti?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.specs_contexto.map((s, i) => (
                      <tr key={i} className={i % 2 === 0 ? "bg-muted/30" : "bg-background"}>
                        <td className="px-4 py-2.5 font-medium">{s.spec}</td>
                        <td className="px-4 py-2.5">{s.valor}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">{s.significado}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : specsEntries.length > 0 ? (
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <tbody>
                    {specsEntries.map(([k, v], i) => (
                      <tr key={k} className={i % 2 === 0 ? "bg-muted/30" : "bg-background"}>
                        <td className="px-4 py-2.5 font-medium text-muted-foreground w-1/3">{k}</td>
                        <td className="px-4 py-2.5">{String(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground">No hay especificaciones registradas.</p>
            )}
          </TabsContent>

          <TabsContent value="reviews" className="pt-6">
            {reviews.length === 0 ? (
              <div className="text-center py-10 border-2 border-dashed rounded-lg">
                <Star className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                <p className="font-semibold mb-1">Sé el primero en reseñar</p>
                <p className="text-sm text-muted-foreground">
                  Comparte tu experiencia con este producto.
                </p>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {reviews.map((rev) => (
                  <div key={rev.id} className="border rounded-lg p-4 bg-card">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="h-10 w-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                        {rev.nombre_completo.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{rev.nombre_completo}</p>
                        <p className="text-xs text-muted-foreground">
                          {rev.cargo} · {rev.ciudad}
                        </p>
                      </div>
                    </div>
                    <div className="flex mb-2">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={cn(
                            "h-3.5 w-3.5",
                            s <= rev.rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300",
                          )}
                        />
                      ))}
                    </div>
                    <p className="text-sm text-muted-foreground">{rev.contenido}</p>
                    {rev.pie_nota && (
                      <p className="text-[10px] text-muted-foreground italic mt-2">
                        {rev.pie_nota}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </section>

      {/* Related al final */}
      <ProductCarousel
        title="Productos relacionados"
        subtitle="Otras opciones de la misma categoría"
        productId={product.id}
        categoryId={product.category_id}
        parentCategoryId={product.categories?.parent_id}
        mode="related"
        minItems={3}
        maxItems={8}
      />

      {/* JSON-LD FAQ */}
      {product.faq && product.faq.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: product.faq.map((f) => ({
                "@type": "Question",
                name: f.pregunta,
                acceptedAnswer: { "@type": "Answer", text: f.respuesta },
              })),
            }),
          }}
        />
      )}

      {/* review y aggregateRating viven ahora en el bloque Product único de
          arriba, junto con offers. */}
    </div>
  );
}
