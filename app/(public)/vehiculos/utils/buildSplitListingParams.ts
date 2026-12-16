import type { FindAllVehiclesParams } from "@/interfaces/vehicle.interface";

/** Máximo de destacados que se muestran en el carrusel del listado. */
export const FEATURED_CAROUSEL_LIMIT = 12;

/** Orden del backend: boost de destacado + rotación determinista por hora. */
export const FEATURED_LISTING_ORDER_BY = "featured";

export interface SplitListingParams {
  /** Grid paginado: todos los vehículos (destacados y regulares) con los filtros activos. */
  grid: FindAllVehiclesParams;
  /** Carrusel de destacados; `null` cuando el filtro de destacados ya está activo. */
  featured: FindAllVehiclesParams | null;
}

/**
 * Divide un listado en dos requests independientes al mismo `GET /v1/vehicles`:
 * - carrusel: filtros activos + solo destacados, orden `featured`, primera
 *   página de `FEATURED_CAROUSEL_LIMIT` (ignora orden y página del usuario);
 * - grid: filtros activos tal cual (destacados + regulares), con orden y página
 *   del usuario. Un destacado puede aparecer en ambos: el carrusel es un
 *   escaparate, el grid es el listado completo y la fuente del total.
 *
 * Si el usuario ya filtra destacados (`/vehiculos/destacados`) no hay carrusel
 * y el grid es la lista única de destacados.
 */
export const buildSplitListingParams = (
  filters: FindAllVehiclesParams,
): SplitListingParams => {
  if (filters.is_seller_featured === true) {
    return { grid: filters, featured: null };
  }

  return {
    grid: filters,
    featured: {
      ...filters,
      is_seller_featured: true,
      order_by: FEATURED_LISTING_ORDER_BY,
      order_direction: undefined,
      page: 1,
      limit: FEATURED_CAROUSEL_LIMIT,
    },
  };
};
