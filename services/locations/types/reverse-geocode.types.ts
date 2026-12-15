import type { DealershipAddressDetailsResponse } from "@/services/dealerships/types/dealership.types";

export interface ReverseGeocodeRequest {
  lat: number;
  lng: number;
}

export interface ReverseGeocodeResult {
  /** Dirección compuesta en una línea por el backend. */
  address: string;
  /** El backend siempre la envía; se tolera `null` por robustez. */
  address_details: DealershipAddressDetailsResponse | null;
}
