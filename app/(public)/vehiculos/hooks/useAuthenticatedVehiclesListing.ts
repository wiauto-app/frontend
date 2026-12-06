"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useUser } from "@/app/contexts/auth/useUser";
import type {
  FindAllVehiclesParams,
  VehicleListItem,
} from "@/interfaces/vehicle.interface";
import { buildVehiclesQueryString } from "@/lib/vehicles/build-vehicles-query-params";
import { vehicleService } from "@/services/vehicleService";
import { useVehiclesListingFilters } from "./useVehiclesListingFilters";

interface UseAuthenticatedVehiclesListingParams {
  initialVehicles: VehicleListItem[];
  initialTotal: number;
  /**
   * Params del request. Por defecto, los filtros de la URL (lista plana).
   * Con listado dividido: `grid` o `featured` de `buildSplitListingParams`.
   * Debe ser referencialmente estable entre renders (p. ej. memoizado).
   */
  params?: FindAllVehiclesParams;
  /** `false` desactiva el refetch autenticado (p. ej. sin carrusel). */
  enabled?: boolean;
  /**
   * Registra la búsqueda en el historial del usuario (`x-record-search: 1`).
   * Solo el grid del listado principal `/vehiculos`; nunca el carrusel ni
   * escaparates de concesionario.
   */
  recordSearch?: boolean;
}

interface UseAuthenticatedVehiclesListingResult {
  vehicles: VehicleListItem[];
  total: number;
  isRefreshing: boolean;
  handleDismissed: (vehicleId: string) => void;
  filters: FindAllVehiclesParams;
}

/**
 * SSR anónimo con cache compartida; con sesión, refetch autenticado
 * (`vehicleService.vehicles.findAll` → cookies/JWT) sin depender de esa cache
 * para descartes y para que el backend reciba `profile_id` (p. ej. listados con
 * `models_slugs` y alertas proactivas a owners premium).
 *
 * Se instancia una vez por lista (grid y carrusel): cada instancia mantiene su
 * propio total y un descarte solo decrementa la lista que contenía el vehículo.
 */
export const useAuthenticatedVehiclesListing = ({
  initialVehicles,
  initialTotal,
  params,
  enabled = true,
  recordSearch = false,
}: UseAuthenticatedVehiclesListingParams): UseAuthenticatedVehiclesListingResult => {
  const { isAuthenticated, isLoading: isAuthLoading } = useUser();
  const { filters } = useVehiclesListingFilters();
  const requestParams = params ?? filters;
  const requestQueryKey = useMemo(
    () => buildVehiclesQueryString(requestParams),
    [requestParams],
  );
  const [vehicles, setVehicles] = useState(initialVehicles);
  const [total, setTotal] = useState(initialTotal);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (isAuthenticated && enabled) {
      return;
    }
    setVehicles(initialVehicles);
    setTotal(initialTotal);
  }, [initialVehicles, initialTotal, isAuthenticated, enabled]);

  useEffect(() => {
    if (!enabled || isAuthLoading || !isAuthenticated) {
      return;
    }

    let cancelled = false;

    const refresh = async () => {
      setIsRefreshing(true);
      try {
        const response = await vehicleService.vehicles.findAll(requestParams, {
          recordSearch,
        });
        if (cancelled || !response.ok || !response.data) {
          return;
        }

        setVehicles(response.data.data ?? []);
        setTotal(response.data.total ?? 0);
      } finally {
        if (!cancelled) {
          setIsRefreshing(false);
        }
      }
    };

    void refresh();

    return () => {
      cancelled = true;
    };
    // `requestQueryKey` es la identidad del request: evita refetch si cambia
    // solo la referencia de `requestParams`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, isAuthenticated, isAuthLoading, requestQueryKey, recordSearch]);

  const handleDismissed = useCallback((vehicleId: string) => {
    setVehicles((current) => {
      const next = current.filter((vehicle) => vehicle.id !== vehicleId);
      setTotal((currentTotal) =>
        Math.max(0, currentTotal - (current.length - next.length)),
      );
      return next;
    });
  }, []);

  return {
    vehicles,
    total,
    isRefreshing,
    handleDismissed,
    filters: requestParams,
  };
};
