# Copia del catálogo

Proyecto pequeño de Vercel (`catalogo-allforall`). Guarda una copia del catálogo de All For All que se rehace como mucho una vez por hora, para que las visitas y los robots no mantengan encendida la base.

- `GET /api/copia`: la única que consulta la base. Vercel la guarda unos 50 minutos.
- `GET /api/datos?vista=...`: el trozo que pide cada página (`inicio`, `tienda`, `categorias`, `producto`, `carrusel`, `mapa`, `feed`). No consulta la base.
- No tiene llaves privadas: usa la clave pública de la web y no incluye precios de distribuidor ni datos internos de inventario.

La tienda la lee desde `src/lib/copia.server.ts`. Si falla o tiene más de 3 horas, la tienda consulta su base, como antes.

**Qué no usa la copia:** el carrito, el pago, los pedidos y el panel leen y escriben en la base. Al abrir el carrito o el pago se confirman existencias y precio.

**Un cambio en el panel** se ve en la tienda en más o menos una hora.

**Publicar cambios de este servicio:** se subió a mano a Vercel, porque la cuenta de Vercel no está conectada a GitHub. Un cambio en esta carpeta no se publica solo: hay que volver a subirla al proyecto `catalogo-allforall`.

**Volver atrás:** en Lovable, secreto `COPIA_CATALOGO_URL` con el valor `no` y publicar de nuevo. También se puede revertir el PR y publicar.
