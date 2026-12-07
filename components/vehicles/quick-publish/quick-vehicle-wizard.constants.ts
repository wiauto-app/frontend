import type { LucideIcon } from "lucide-react";
import { Car } from "lucide-react";

import type { FieldErrors } from "react-hook-form";

import type { QuickVehicleSchema } from "@/components/vehicles/schemas/quick-vehicle.schema";

export interface QuickVehicleIntroStep {
  id: number;
  name: string;
  icon: LucideIcon;
  fields: (keyof QuickVehicleSchema)[];
}

export const QUICK_VEHICLE_STEP_QUERY_PARAM = "step";

/** Marca el único botón que puede publicar (evita submit por Enter en inputs). */
export const QUICK_VEHICLE_SUBMIT_ATTR = "data-quick-vehicle-submit";

/**
 * Ids estables que pueden llegar en `?step`. El formulario es de un solo paso
 * (`data`); el resto son ids legacy que se normalizan a `data`.
 */
export const QUICK_VEHICLE_STEP_IDS = {
  /** Legacy: fotos (ahora dentro de «Datos del anuncio»). */
  photos: 1,
  /** Único paso: «Datos del anuncio». */
  data: 2,
  /** Legacy: garantía y financiación. */
  financing: 3,
  /** Legacy: contacto. */
  contact: 4,
  /** Legacy: información extra. */
  extra: 5,
} as const;

const TECHNICAL_SHEET_FIELDS: (keyof QuickVehicleSchema)[] = [
  "transmission_type",
  "power",
  "displacement",
  "autonomy",
  "battery_capacity",
  "time_to_charge",
  "traction_id",
];

/** Orden = orden visual de las secciones (para enfocar el primer error). */
const DATA_STEP_FIELDS: (keyof QuickVehicleSchema)[] = [
  "images",
  "videos",
  "vehicle_type_id",
  "license_plate",
  "ref",
  "version_id",
  "catalog_make_id",
  "catalog_model_id",
  "catalog_year_id",
  // Premium: combustible, carrocería y ficha técnica.
  "catalog_body_type_id",
  "catalog_fuel_type_id",
  "catalog_fuel_can_charge",
  ...TECHNICAL_SHEET_FIELDS,
  "condition",
  "mileage",
  "price",
  // Premium: clasificación y equipamiento.
  "color_id",
  "category_id",
  "dgt_label_id",
  "features_ids",
  "services_ids",
  // Premium: garantía y financiación.
  "offer_financing",
  "finance_price",
  "show_first_cuota",
  "by_brand_warranty",
  "cuota_ids",
  "warranty_type_id",
  "publisher_type",
  "lat",
  "lng",
  "show_exact_location",
  "phone",
  "show_phone",
  "has_whatsapp",
  "show_review_collab",
  /** Al final, con el máximo contexto para la IA. */
  "description",
];

const DATA_STEP: QuickVehicleIntroStep = {
  id: QUICK_VEHICLE_STEP_IDS.data,
  name: "Datos del anuncio",
  icon: Car,
  fields: DATA_STEP_FIELDS,
};

/** Un único paso para todos los usuarios; las secciones premium se ocultan sin rango. */
export const QUICK_VEHICLE_WIZARD_STEPS: QuickVehicleIntroStep[] = [DATA_STEP];

export const QUICK_VEHICLE_DATA_STEP = DATA_STEP;

export const QUICK_VEHICLE_INTRO_STEPS = QUICK_VEHICLE_WIZARD_STEPS;

export const QUICK_VEHICLE_EDIT_STEPS = QUICK_VEHICLE_WIZARD_STEPS;

/** Cualquier paso conocido (legacy incluido) en URL → paso único `data`. */
export const normalizeQuickVehicleStepId = (stepId: number): number => {
  const isKnownStep = Object.values(QUICK_VEHICLE_STEP_IDS).some(
    (knownId) => knownId === stepId,
  );
  return isKnownStep ? QUICK_VEHICLE_STEP_IDS.data : stepId;
};

export const QUICK_VEHICLE_FIELD_LABELS: Partial<
  Record<keyof QuickVehicleSchema, string>
> = {
  vehicle_type_id: "Tipo de vehículo",
  license_plate: "Matrícula",
  vin_code: "VIN",
  ref: "Referencia",
  images: "Fotos",
  videos: "Vídeos",
  version_id: "Versión",
  catalog_make_id: "Marca",
  catalog_model_id: "Modelo",
  catalog_year_id: "Año",
  catalog_body_type_id: "Carrocería",
  catalog_fuel_type_id: "Combustible",
  condition: "Estado",
  mileage: "Kilometraje",
  price: "Precio",
  lat: "Ubicación",
  lng: "Ubicación",
  phone: "Teléfono",
  transmission_type: "Transmisión",
  power: "Potencia",
  displacement: "Cilindrada",
  traction_id: "Tracción",
  autonomy: "Autonomía",
  battery_capacity: "Capacidad de la batería",
  time_to_charge: "Tiempo de carga",
  finance_price: "Precio financiado",
  cuota_ids: "Cuotas",
  warranty_type_id: "Garantía",
  color_id: "Color",
  category_id: "Categoría",
  dgt_label_id: "Etiqueta DGT",
  description: "Descripción",
};

export const getQuickVehicleFieldErrorMessage = (
  errors: FieldErrors<QuickVehicleSchema>,
  field: keyof QuickVehicleSchema,
): string | undefined => {
  const error = errors[field];
  if (!error) {
    return undefined;
  }

  if (typeof error.message === "string" && error.message) {
    return error.message;
  }

  if (typeof error === "object" && error !== null) {
    for (const nested of Object.values(error)) {
      if (
        nested &&
        typeof nested === "object" &&
        "message" in nested &&
        typeof nested.message === "string" &&
        nested.message
      ) {
        return nested.message;
      }
    }
  }

  return undefined;
};

export interface QuickVehicleFieldErrorMatch {
  step: QuickVehicleIntroStep;
  field: keyof QuickVehicleSchema;
  message: string;
}

export const findFirstQuickVehicleErrorField = (
  errors: FieldErrors<QuickVehicleSchema>,
  steps: QuickVehicleIntroStep[] = QUICK_VEHICLE_INTRO_STEPS,
): QuickVehicleFieldErrorMatch | null => {
  for (const step of steps) {
    for (const field of step.fields) {
      const message = getQuickVehicleFieldErrorMessage(errors, field);
      if (message) {
        return { step, field, message };
      }
    }
  }

  return null;
};

export const findQuickVehicleErrorStep = (
  errors: FieldErrors<QuickVehicleSchema>,
  steps: QuickVehicleIntroStep[] = QUICK_VEHICLE_INTRO_STEPS,
): QuickVehicleIntroStep | null =>
  findFirstQuickVehicleErrorField(errors, steps)?.step ?? null;

export const parseQuickVehicleStep = (value: string | null): number | null => {
  if (value == null) {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    return null;
  }

  const normalized = normalizeQuickVehicleStepId(parsed);

  const isKnownStep = Object.values(QUICK_VEHICLE_STEP_IDS).some(
    (stepId) => stepId === normalized,
  );

  return isKnownStep ? normalized : null;
};
