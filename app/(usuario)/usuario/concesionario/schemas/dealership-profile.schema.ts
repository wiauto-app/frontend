import { z } from "zod";

import {
  composeDealershipAddress,
  DEALERSHIP_ADDRESS_DETAIL_KEYS,
  toFiniteCoordinate,
} from "@/lib/dealerships/dealership-address";
import {
  isValidWebsiteUrlInput,
  normalizeWebsiteUrlForStorage,
} from "@/lib/validations/websiteUrl";
import type {
  CreateMyDealershipPayload,
  DealershipAddressDetails,
  DealershipDetail,
  UpdateDealershipPayload,
} from "@/services/dealerships/types/dealership.types";

const LOCATION_REQUIRED_MESSAGE = "Selecciona la ubicación en el mapa";

const optionalText = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres`);

const requiredText = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, `Máximo ${max} caracteres`);

/** Longitudes del contrato del backend. Vacío equivale a `null` al enviar. */
export const dealershipAddressDetailsFormSchema = z.object({
  route: optionalText(200),
  street_number: optionalText(20),
  address_extra: optionalText(120),
  postal_code: requiredText(10, "El código postal es obligatorio").regex(
    /^\d{5}$/,
    "Introduce un código postal de 5 dígitos",
  ),
  neighborhood: optionalText(120),
  district: optionalText(120),
  municipality: requiredText(120, "La ciudad es obligatoria"),
  province: requiredText(120, "La provincia es obligatoria"),
});

export type DealershipAddressDetailsFormValues = z.infer<
  typeof dealershipAddressDetailsFormSchema
>;

/** Sin valor por defecto: el usuario debe elegir el punto en el mapa. */
const coordinateSchema = z
  .number({ error: LOCATION_REQUIRED_MESSAGE })
  .nullable()
  .refine((value) => value !== null, { message: LOCATION_REQUIRED_MESSAGE });

export const dealershipProfileFormSchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres"),
  avatar_url: z.string().trim(),
  banner_url: z.string().trim(),
  description: z.string().trim(),
  website_url: z
    .string()
    .trim()
    .refine((value) => isValidWebsiteUrlInput(value), {
      message: "Introduce una URL o dominio válido",
    }),
  email: z.string().trim().email("Introduce un correo electrónico válido"),
  phone: z.object({
    phone_code: z.string().min(1, "El prefijo telefónico es obligatorio"),
    phone: z.string().min(6, "El teléfono debe tener al menos 6 dígitos"),
  }),
  show_phone: z.boolean(),
  /**
   * Texto en una línea: vista previa del backend o dirección guardada.
   * No se edita a mano; solo sirve de respaldo si la composición queda vacía.
   */
  address: z.string().trim(),
  address_details: dealershipAddressDetailsFormSchema,
  lat: coordinateSchema,
  lng: coordinateSchema,
});

/** Estado del formulario: `lat`/`lng` son `null` hasta que se elige un punto. */
export type DealershipProfileFormValues = z.input<
  typeof dealershipProfileFormSchema
>;

/** Datos ya validados (salida de Zod): el punto está garantizado. */
export type DealershipProfileFormData = z.output<
  typeof dealershipProfileFormSchema
>;

export const EMPTY_DEALERSHIP_PROFILE_FORM: DealershipProfileFormValues = {
  name: "",
  avatar_url: "",
  banner_url: "",
  description: "",
  website_url: "",
  email: "",
  phone: { phone_code: "+34", phone: "" },
  show_phone: true,
  address: "",
  address_details: {
    route: "",
    street_number: "",
    address_extra: "",
    postal_code: "",
    neighborhood: "",
    district: "",
    municipality: "",
    province: "",
  },
  lat: null,
  lng: null,
};

/** `null` (API) → `""` (formulario). */
export const mapAddressDetailsToFormValues = (
  details: Partial<DealershipAddressDetails> | null | undefined,
): DealershipAddressDetailsFormValues => ({
  route: details?.route ?? "",
  street_number: details?.street_number ?? "",
  address_extra: details?.address_extra ?? "",
  postal_code: details?.postal_code ?? "",
  neighborhood: details?.neighborhood ?? "",
  district: details?.district ?? "",
  municipality: details?.municipality ?? "",
  province: details?.province ?? "",
});

/** Siempre las 8 claves; texto recortado y vacío → `null`. */
export const mapAddressDetailsFormToPayload = (
  details: DealershipAddressDetailsFormValues,
): DealershipAddressDetails => {
  const payload = {} as DealershipAddressDetails;
  for (const key of DEALERSHIP_ADDRESS_DETAIL_KEYS) {
    const value = details[key]?.trim() ?? "";
    payload[key] = value.length > 0 ? value : null;
  }
  return payload;
};

interface DealershipLocationPayload {
  address: string;
  address_details: DealershipAddressDetails;
  lat: number;
  lng: number;
}

/**
 * `address` se compone con las mismas reglas que el backend (que la recompone
 * al recibir `address_details`). Si la composición queda vacía se usa el texto
 * previo (vista previa o dirección guardada).
 */
const mapLocationToPayload = (
  values: DealershipProfileFormData,
): DealershipLocationPayload => {
  const address_details = mapAddressDetailsFormToPayload(values.address_details);

  return {
    address: composeDealershipAddress(address_details) || values.address.trim(),
    address_details,
    lat: values.lat,
    lng: values.lng,
  };
};

export const mapDealershipDetailToFormValues = (
  dealership: DealershipDetail,
): DealershipProfileFormValues => ({
  name: dealership.name,
  avatar_url: dealership.avatar_url ?? "",
  banner_url: dealership.banner_url ?? "",
  description: dealership.description,
  website_url: dealership.website_url ?? "",
  email: dealership.email,
  phone: {
    phone_code: dealership.phone_code?.trim() || "+34",
    phone: dealership.phone ?? "",
  },
  show_phone: dealership.show_phone ?? true,
  address: dealership.address ?? "",
  address_details: mapAddressDetailsToFormValues(dealership.address_details),
  lat: toFiniteCoordinate(dealership.lat),
  lng: toFiniteCoordinate(dealership.lng),
});

export const mapDealershipFormToCreatePayload = (
  values: DealershipProfileFormData,
): CreateMyDealershipPayload => ({
  name: values.name.trim(),
  avatar_url: values.avatar_url.trim(),
  banner_url: values.banner_url.trim(),
  description: values.description.trim(),
  website_url:
    normalizeWebsiteUrlForStorage(values.website_url) || undefined,
  email: values.email.trim(),
  phone_code: values.phone.phone_code,
  phone: values.phone.phone,
  show_phone: values.show_phone,
  ...mapLocationToPayload(values),
});

/**
 * Se conserva el `address` guardado si el punto no cambió y además:
 * - ninguno de los 8 campos cambió, o
 * - no hay calle (`route` vacío): la composición perdería el texto de calle
 *   de un concesionario antiguo aunque se complete el CP o el barrio.
 */
const shouldKeepSavedAddress = (
  values: DealershipProfileFormData,
  initialValues: DealershipProfileFormValues,
): boolean => {
  const samePoint =
    values.lat === initialValues.lat && values.lng === initialValues.lng;
  if (!samePoint) return false;

  if (!values.address_details.route.trim()) return true;

  return DEALERSHIP_ADDRESS_DETAIL_KEYS.every(
    (key) =>
      values.address_details[key].trim() ===
      initialValues.address_details[key].trim(),
  );
};

/**
 * `initialValues`: valores cargados del concesionario. Ver
 * `shouldKeepSavedAddress`: evita que un concesionario antiguo con solo ciudad
 * y provincia pierda su texto de calle al editar.
 */
export const mapDealershipFormToUpdatePayload = (
  values: DealershipProfileFormData,
  initialValues?: DealershipProfileFormValues,
): UpdateDealershipPayload => ({
  name: values.name.trim(),
  avatar_url: values.avatar_url.trim(),
  banner_url: values.banner_url.trim(),
  description: values.description.trim(),
  website_url:
    normalizeWebsiteUrlForStorage(values.website_url) || undefined,
  email: values.email.trim(),
  phone_code: values.phone.phone_code,
  phone: values.phone.phone,
  show_phone: values.show_phone,
  ...mapLocationToPayload(values),
  ...(initialValues?.address.trim() &&
  shouldKeepSavedAddress(values, initialValues)
    ? { address: initialValues.address.trim() }
    : {}),
});
