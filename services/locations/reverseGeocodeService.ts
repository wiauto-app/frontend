import { fetchWithAuth, type ApiResponse } from "@/lib/api";

import { V1_LOCATIONS_REVERSE_GEOCODE } from "./route.constants";
import type {
  ReverseGeocodeRequest,
  ReverseGeocodeResult,
} from "./types/reverse-geocode.types";

interface ReverseGeocodeOptions {
  /** Permite cancelar la petición si el usuario mueve el punto otra vez. */
  signal?: AbortSignal;
}

export const reverseGeocodeService = {
  /**
   * Convierte un punto en dirección estructurada (Google + PostGIS en el backend).
   * Requiere sesión. Si se aborta, la promesa rechaza con `AbortError`.
   */
  reverseGeocode: async (
    point: ReverseGeocodeRequest,
    options?: ReverseGeocodeOptions,
  ): Promise<ApiResponse<ReverseGeocodeResult>> =>
    fetchWithAuth<ReverseGeocodeResult>(V1_LOCATIONS_REVERSE_GEOCODE, {
      method: "POST",
      body: JSON.stringify({ lat: point.lat, lng: point.lng }),
      signal: options?.signal,
    }),
};
