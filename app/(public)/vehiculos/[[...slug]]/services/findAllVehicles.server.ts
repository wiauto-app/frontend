import { cache } from "react";

import type {
  FindAllVehiclesParams,
  VehicleListItem,
} from "@/interfaces/vehicle.interface";
import { apiGet } from "@/lib/api";
import { buildVehiclesQueryString } from "@/lib/vehicles/build-vehicles-query-params";

export interface VehiclesListingResult {
  data: VehicleListItem[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Memoizado por request con React `cache()` y clave = query string, para que
 * `generateMetadata` y la página compartan las mismas llamadas (grid + carrusel)
 * aunque construyan objetos de params distintos.
 */
const fetchVehiclesListing = cache((query: string) =>
  apiGet<VehiclesListingResult>(`/v1/vehicles${query}`, undefined, 0),
);

export const findAllVehicles = async (
  params: FindAllVehiclesParams,
): Promise<VehiclesListingResult> => {
  const empty: VehiclesListingResult = {
    data: [],
    total: 0,
    page: params.page ?? 1,
    limit: params.limit ?? 52,
  };

  try {
    const response = await fetchVehiclesListing(
      buildVehiclesQueryString(params),
    );
    if (!response.ok) {
      console.log(response);
      return empty;
    }

    return response.data;
  } catch {
    return empty;
  }
};
