import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";

import { ActiveFilters } from "../components/activeFilters";
import { VehiclesPageContent } from "../components/VehiclesPageContent";
import { findAllVehicles } from "./services/findAllVehicles.server";
import { buildSplitListingParams } from "../utils/buildSplitListingParams";
import { toUrlSearchParams } from "./utils/toUrlSearchParams";
import {
  normalizeVehicleListingHref,
  parseVehicleListingUrl,
  resolveListingIndexability,
} from "@/lib/vehicles/listing-url";
import { activeFiltersService } from "../services/activeFiltersService";
import { FRONTEND_URL } from "@/constants";
import { JsonLdScript } from "@/lib/seo/json-ld-script";
import {
  buildVehicleListingCopy,
  buildVehicleListingJsonLd,
  buildVehicleListingMetadata,
} from "@/lib/seo/build-vehicle-listing-seo";
import { FiltersTitle } from "../components/filtersTitle";
import { SHOW_MAP_KEY } from "./constants/filterKeys.constants";
import { DirectionalTransition } from "@/components/view-transitions/directional-transition";
import type { FindAllVehiclesParams } from "@/interfaces/vehicle.interface";

/** Listados con menos de 2 resultados se tratan como thin content. */
const THIN_LISTING_RESULT_THRESHOLD = 2;

/**
 * Grid (todos: destacados + regulares, paginado) y carrusel (solo destacados)
 * en paralelo. Memoizado vía `findAllVehicles` (React `cache()`), así
 * `generateMetadata` y la página comparten los mismos requests.
 *
 * El total del listado es el del grid: el carrusel es un subconjunto y sumarlo
 * contaría los destacados dos veces.
 */
const findSplitListing = async (filters: FindAllVehiclesParams) => {
  const split = buildSplitListingParams(filters);
  const [grid, featured] = await Promise.all([
    findAllVehicles(split.grid),
    split.featured ? findAllVehicles(split.featured) : null,
  ]);

  return { grid, featured };
};

export async function generateMetadata(props: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const search_params = await props.searchParams;
  const slug_segments = slug ?? [];
  const url_search_params = toUrlSearchParams(search_params);

  const normalized_href_for_metadata = normalizeVehicleListingHref(
    slug_segments,
    url_search_params,
  );
  if (normalized_href_for_metadata) {
    permanentRedirect(normalized_href_for_metadata);
  }

  const filters = parseVehicleListingUrl(slug_segments, url_search_params);
  const [listing, activeFilters] = await Promise.all([
    findSplitListing(filters),
    activeFiltersService.getActiveFilters(filters),
  ]);

  const { isIndexable, canonicalPath } = resolveListingIndexability(filters);

  return buildVehicleListingMetadata(activeFilters.title, {
    canonical: `${FRONTEND_URL}${canonicalPath}`,
    noindex:
      !isIndexable || listing.grid.total < THIN_LISTING_RESULT_THRESHOLD,
  });
}

export default async function VehiclesListingPage(props: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await props.params;
  const search_params = await props.searchParams;
  const slug_segments = slug ?? [];
  const url_search_params = toUrlSearchParams(search_params);

  const filters = parseVehicleListingUrl(slug_segments, url_search_params);

  const [{ grid, featured }, activeFilters] = await Promise.all([
    findSplitListing(filters),
    activeFiltersService.getActiveFilters(filters),
  ]);
  const isMapVisible = search_params[SHOW_MAP_KEY] === "true";
  const listingCopy = buildVehicleListingCopy(activeFilters.title);
  const { canonicalPath } = resolveListingIndexability(filters);
  return (
    <>
      {/* ItemList solo con el grid paginado: el carrusel se repite en todas las páginas. */}
      <JsonLdScript
        data={buildVehicleListingJsonLd({
          title: listingCopy.title,
          description: listingCopy.description,
          canonicalUrl: `${FRONTEND_URL}${canonicalPath}`,
          vehicles: grid.data,
          page: grid.page,
          limit: grid.limit,
        })}
      />
      <DirectionalTransition>
        <VehiclesPageContent
          vehicles={grid.data}
          total={grid.total}
          featured={
            featured
              ? { vehicles: featured.data, total: featured.total }
              : undefined
          }
          isMapVisible={isMapVisible}
          titleNode={
            <FiltersTitle
              total={grid.total}
              title={activeFilters.title}
            />
          }
          activeFiltersNode={<ActiveFilters activeFilters={activeFilters} />}
          recordSearch
        />
      </DirectionalTransition>
    </>
  );
}
