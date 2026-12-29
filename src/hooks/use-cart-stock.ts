import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { actualizarPrecios } from "@/lib/cart";

/**
 * Consulta en la base el stock y el precio actuales de los productos del carrito.
 * Las páginas del catálogo muestran una copia de hasta una hora, así que aquí el
 * carrito se pone al precio vigente antes de pagar.
 * Devuelve un mapa id -> stock (0 cuando es null) y si hay conflictos.
 */
export function useCartStock(items: { id: string; quantity: number }[]) {
  const [stockById, setStockById] = useState<Record<string, number>>({});
  const ids = items.map((i) => i.id).sort().join(",");

  useEffect(() => {
    let cancelled = false;
    const list = ids ? ids.split(",") : [];
    if (list.length === 0) {
      setStockById({});
      return;
    }
    (async () => {
      const { data } = await supabase.from("products").select("id,stock,price,sale_price").in("id", list);
      if (cancelled || !data) return;
      const map: Record<string, number> = {};
      const precios: Record<string, number> = {};
      for (const r of data as {
        id: string;
        stock: number | null;
        price: number | null;
        sale_price: number | null;
      }[]) {
        map[r.id] = r.stock ?? 0;
        const precio = Number(r.sale_price ?? r.price ?? 0);
        if (precio > 0) precios[r.id] = precio;
      }
      setStockById(map);
      const cambiados = actualizarPrecios(precios);
      if (cambiados.length) toast.info(`Actualizamos el precio de ${cambiados.join(", ")}`);
    })();
    return () => {
      cancelled = true;
    };
  }, [ids]);

  const issues = items.filter((it) => {
    const s = stockById[it.id];
    return s !== undefined && s < it.quantity;
  });

  return { stockById, issues, hasIssues: issues.length > 0 };
}
