"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { Loader2, MapPin, TriangleAlert } from "lucide-react";

import { MapInput, type MapInputValue } from "@/components/forms/mapInput";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  buildDealershipAddressLines,
  DEALERSHIP_ADDRESS_DETAIL_KEYS,
} from "@/lib/dealerships/dealership-address";
import { cn } from "@/lib/utils";
import { reverseGeocodeService } from "@/services/locations/reverseGeocodeService";
import type { ReverseGeocodeResult } from "@/services/locations/types/reverse-geocode.types";

import {
  mapAddressDetailsFormToPayload,
  mapAddressDetailsToFormValues,
  type DealershipAddressDetailsFormValues,
  type DealershipProfileFormData,
  type DealershipProfileFormValues,
} from "../schemas/dealership-profile.schema";

const REVERSE_GEOCODE_DEBOUNCE_MS = 400;
const REVERSE_GEOCODE_ERROR_MESSAGE =
  "No hemos podido obtener la dirección; complétala manualmente.";

type ReverseGeocodeStatus = "idle" | "loading" | "error";

interface AddressTextFieldConfig {
  name: keyof DealershipAddressDetailsFormValues;
  label: string;
  placeholder: string;
  optional?: boolean;
  className: string;
  inputMode?: "numeric" | "text";
  autoComplete?: string;
}

const ADDRESS_TEXT_FIELDS: AddressTextFieldConfig[] = [
  {
    name: "route",
    label: "Calle",
    placeholder: "Calle de Alcalá",
    optional: true,
    className: "md:col-span-4",
    autoComplete: "address-line1",
  },
  {
    name: "street_number",
    label: "Número",
    placeholder: "100",
    optional: true,
    className: "md:col-span-2",
  },
  {
    name: "address_extra",
    label: "Nave, local o planta",
    placeholder: "Local 2",
    optional: true,
    className: "md:col-span-3",
    autoComplete: "address-line2",
  },
  {
    name: "postal_code",
    label: "Código postal",
    placeholder: "28009",
    className: "md:col-span-3",
    inputMode: "numeric",
    autoComplete: "postal-code",
  },
  {
    name: "neighborhood",
    label: "Barrio",
    placeholder: "Goya",
    optional: true,
    className: "md:col-span-3",
  },
  {
    name: "district",
    label: "Distrito",
    placeholder: "Salamanca",
    optional: true,
    className: "md:col-span-3",
  },
  {
    name: "municipality",
    label: "Ciudad",
    placeholder: "Madrid",
    className: "md:col-span-3",
    autoComplete: "address-level2",
  },
  {
    name: "province",
    label: "Provincia",
    placeholder: "Madrid",
    className: "md:col-span-3",
    autoComplete: "address-level1",
  },
];

interface DealershipAddressFieldsProps {
  form: UseFormReturn<
    DealershipProfileFormValues,
    unknown,
    DealershipProfileFormData
  >;
  /** Aviso cuando la dirección guardada está incompleta (modo edición). */
  showIncompleteWarning?: boolean;
}

export const DealershipAddressFields = ({
  form,
  showIncompleteWarning = false,
}: DealershipAddressFieldsProps) => {
  const {
    control,
    register,
    setValue,
    getValues,
    formState: { errors },
  } = form;

  const lat = useWatch({ control, name: "lat" });
  const lng = useWatch({ control, name: "lng" });
  const addressDetails = useWatch({ control, name: "address_details" });
  const address = useWatch({ control, name: "address" });

  const [status, setStatus] = useState<ReverseGeocodeStatus>("idle");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** Solo la última petición puede escribir en el formulario. */
  const requestIdRef = useRef(0);

  const cancelPendingLookup = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
      cancelPendingLookup();
    },
    [cancelPendingLookup],
  );

  const applyPreview = useCallback(
    (result: ReverseGeocodeResult) => {
      const next = mapAddressDetailsToFormValues(result.address_details);
      // Nave/local solo lo aporta el usuario: no se pisa con un vacío.
      if (!next.address_extra) {
        next.address_extra = getValues("address_details.address_extra");
      }

      for (const key of DEALERSHIP_ADDRESS_DETAIL_KEYS) {
        const value = next[key];
        setValue(`address_details.${key}`, value, {
          shouldDirty: true,
          shouldValidate: value.trim().length > 0,
        });
      }

      setValue("address", result.address?.trim() ?? "", { shouldDirty: true });
    },
    [getValues, setValue],
  );

  // Estable: MapInput recrea su Autocomplete de Places si cambia `onChange`.
  const handleLocationChange = useCallback(
    ({ lat: nextLat, lng: nextLng }: MapInputValue) => {
      setValue("lat", nextLat, { shouldDirty: true, shouldValidate: true });
      setValue("lng", nextLng, { shouldDirty: true, shouldValidate: true });

      cancelPendingLookup();
      requestIdRef.current += 1;
      const requestId = requestIdRef.current;
      setStatus("loading");

      debounceRef.current = setTimeout(async () => {
        debounceRef.current = null;
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          const response = await reverseGeocodeService.reverseGeocode(
            { lat: nextLat, lng: nextLng },
            { signal: controller.signal },
          );
          if (requestId !== requestIdRef.current) return;

          if (!response.ok || !response.data) {
            setStatus("error");
            return;
          }

          applyPreview(response.data);
          setStatus(response.data.address_details ? "idle" : "error");
        } catch {
          // Abortada u obsoleta: la petición nueva gestiona el estado.
          if (requestId !== requestIdRef.current) return;
          setStatus("error");
        } finally {
          if (abortRef.current === controller) {
            abortRef.current = null;
          }
        }
      }, REVERSE_GEOCODE_DEBOUNCE_MS);
    },
    [applyPreview, cancelPendingLookup, setValue],
  );

  const previewLines = buildDealershipAddressLines(
    mapAddressDetailsFormToPayload(addressDetails),
    address,
  );
  const locationError = errors.lat ?? errors.lng;

  return (
    <section className="space-y-5" aria-labelledby="dealership-address-title">
      <div className="space-y-1">
        <h3
          id="dealership-address-title"
          className="text-base font-semibold text-gray-900"
        >
          Dirección
        </h3>
        <p className="text-sm text-muted-foreground">
          Marca la ubicación en el mapa y rellenaremos la dirección. Puedes
          corregir cualquier dato antes de guardar.
        </p>
      </div>

      {showIncompleteWarning ? (
        <div
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          role="status"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">
              Completa la dirección de tu concesionario
            </p>
            <p className="mt-0.5 text-amber-800">
              Indica al menos la ciudad, la provincia y el código postal para
              que se muestre bien en tu perfil público.
            </p>
          </div>
        </div>
      ) : null}

      <Field data-invalid={Boolean(locationError)}>
        <FieldLabel>Ubicación en el mapa</FieldLabel>
        <MapInput
          value={{ lat: lat ?? undefined, lng: lng ?? undefined }}
          onChange={handleLocationChange}
          ariaInvalid={Boolean(locationError)}
          searchPlaceholder="Buscar la dirección de tu concesionario"
        />
        {locationError ? <FieldError errors={[locationError]} /> : null}
      </Field>

      <div aria-live="polite" className="min-h-5 text-sm">
        {status === "loading" ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Buscando la dirección...
          </p>
        ) : null}
        {status === "error" ? (
          <p className="flex items-center gap-2 text-amber-700">
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            {REVERSE_GEOCODE_ERROR_MESSAGE}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-6">
        {ADDRESS_TEXT_FIELDS.map((config) => {
          const fieldError = errors.address_details?.[config.name];
          const inputId = `dealership-address-${config.name}`;

          return (
            <Field
              key={config.name}
              className={config.className}
              data-invalid={Boolean(fieldError)}
            >
              <FieldLabel htmlFor={inputId}>
                {config.label}
                {config.optional ? (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    (opcional)
                  </span>
                ) : null}
              </FieldLabel>
              <Input
                id={inputId}
                placeholder={config.placeholder}
                inputMode={config.inputMode}
                autoComplete={config.autoComplete}
                aria-invalid={Boolean(fieldError)}
                {...register(`address_details.${config.name}`)}
              />
              {fieldError ? <FieldError errors={[fieldError]} /> : null}
            </Field>
          );
        })}
      </div>

      {previewLines.length > 0 ? (
        <div
          className={cn(
            "flex items-start gap-3 rounded-lg border border-gray-100 bg-gray-50 px-4 py-3",
            status === "loading" && "opacity-60",
          )}
        >
          <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <div className="space-y-1">
            <FieldDescription>Así se verá en tu perfil público</FieldDescription>
            <address className="text-sm not-italic text-gray-800">
              {previewLines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
          </div>
        </div>
      ) : null}
    </section>
  );
};
