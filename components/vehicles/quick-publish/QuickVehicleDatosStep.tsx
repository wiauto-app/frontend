"use client";

import { useFormContext } from "react-hook-form";
import { VehicleFormStep } from "@/app/(public)/components/vehicleFormStep";
import type { QuickVehicleSchema } from "@/components/vehicles/schemas/quick-vehicle.schema";
import { useEntitlements } from "@/hooks/useEntitlements";
import { EquipmentForm } from "./equipmentForm";
import { FinanceWarrantyForm } from "./financeWarrantyForm";
import { QuickCatalogFields } from "./QuickCatalogFields";
import { QuickCatalogFuelBodyFields } from "./QuickCatalogFuelBodyFields";
import { QuickVehicleClassificationFields } from "./QuickVehicleClassificationFields";
import { QuickVehicleContactStep } from "./QuickVehicleContactStep";
import { QuickVehicleDescriptionStep } from "./QuickVehicleDescriptionStep";
import { QuickVehicleIdentificationFields } from "./QuickVehicleIdentificationFields";
import { QuickVehicleMediaStep } from "./QuickVehicleMediaStep";
import { QuickVehiclePricingFields } from "./QuickVehiclePricingFields";
import { QuickVehiclePublishDataTracker } from "./QuickVehiclePublishDataTracker";
import { QuickVehicleTechnicalFields } from "./QuickVehicleTechnicalFields";
import { QuickVehicleTypeStep } from "./QuickVehicleTypeStep";

const QUICK_VEHICLE_SECTION = {
  MEDIA: "media",
  TYPE: "type",
  IDENTIFICATION: "identification",
  CATALOG: "catalog",
  TECHNICAL: "technical",
  PRICING: "pricing",
  CLASSIFICATION: "classification",
  EQUIPMENT: "equipment",
  FINANCING: "financing",
  LOCATION: "location",
  CONTACT: "contact",
  DESCRIPTION: "description",
} as const;

type QuickVehicleSection =
  (typeof QUICK_VEHICLE_SECTION)[keyof typeof QUICK_VEHICLE_SECTION];

/** Orden visual de las secciones; `premium` solo se muestra con rango premium. */
const QUICK_VEHICLE_SECTIONS: { id: QuickVehicleSection; premium: boolean }[] =
  [
    { id: QUICK_VEHICLE_SECTION.MEDIA, premium: false },
    { id: QUICK_VEHICLE_SECTION.TYPE, premium: false },
    { id: QUICK_VEHICLE_SECTION.IDENTIFICATION, premium: false },
    { id: QUICK_VEHICLE_SECTION.CATALOG, premium: false },
    { id: QUICK_VEHICLE_SECTION.TECHNICAL, premium: true },
    { id: QUICK_VEHICLE_SECTION.PRICING, premium: false },
    { id: QUICK_VEHICLE_SECTION.CLASSIFICATION, premium: true },
    { id: QUICK_VEHICLE_SECTION.EQUIPMENT, premium: true },
    { id: QUICK_VEHICLE_SECTION.FINANCING, premium: true },
    { id: QUICK_VEHICLE_SECTION.LOCATION, premium: false },
    { id: QUICK_VEHICLE_SECTION.CONTACT, premium: false },
    { id: QUICK_VEHICLE_SECTION.DESCRIPTION, premium: false },
  ];

/** Numeración consecutiva de las secciones visibles (sin huecos). */
const getQuickVehicleSectionNumbers = (
  hasPremiumPublishFields: boolean,
): Partial<Record<QuickVehicleSection, number>> => {
  const visibleSections = QUICK_VEHICLE_SECTIONS.filter(
    (section) => hasPremiumPublishFields || !section.premium,
  );

  return Object.fromEntries(
    visibleSections.map((section, index) => [section.id, index + 1]),
  );
};

interface QuickVehicleDatosStepProps {
  isEditMode?: boolean;
  vehicleId?: string;
  onImageUploadStatusChange?: (hasIncompleteUploads: boolean) => void;
  onVideoUploadStatusChange?: (hasIncompleteUploads: boolean) => void;
  onGalleryLeadPreviewChange?: (preview: {
    url: string | null;
    totalCount: number;
  }) => void;
}

/**
 * Paso único «Datos del anuncio». Las secciones premium (ficha técnica,
 * clasificación, equipamiento y garantía/financiación) solo se muestran con
 * rango premium (suscripción o cuenta privilegiada).
 */
export const QuickVehicleDatosStep = ({
  isEditMode = false,
  vehicleId,
  onImageUploadStatusChange,
  onVideoUploadStatusChange,
  onGalleryLeadPreviewChange,
}: QuickVehicleDatosStepProps) => {
  const form = useFormContext<QuickVehicleSchema>();
  const versionError = form.formState.errors.version_id;
  const { hasPremiumPublishFields } = useEntitlements();
  const sectionNumber = getQuickVehicleSectionNumbers(hasPremiumPublishFields);

  return (
    <div className="flex flex-col gap-10">
      <QuickVehiclePublishDataTracker />
      <QuickVehicleMediaStep
        onGalleryLeadPreviewChange={onGalleryLeadPreviewChange}
        onImageUploadStatusChange={onImageUploadStatusChange}
        onVideoUploadStatusChange={onVideoUploadStatusChange}
        stepNumber={sectionNumber.media}
        vehicleId={vehicleId}
      />
      <QuickVehicleTypeStep stepNumber={sectionNumber.type} />
      <QuickVehicleIdentificationFields
        stepNumber={sectionNumber.identification}
      />

      <VehicleFormStep
        number={sectionNumber.catalog}
        label="¿Qué vehículo vendes?"
      >
        <div data-field-name="version_id">
          <QuickCatalogFields />
        </div>
        {versionError ? (
          <p className="text-sm text-destructive">{versionError.message}</p>
        ) : null}
      </VehicleFormStep>

      {hasPremiumPublishFields ? (
        <VehicleFormStep
          number={sectionNumber.technical}
          label="Combustible, carrocería y ficha técnica"
          description="Se rellenan automáticamente al elegir la versión; revísalos si hace falta."
        >
          <QuickCatalogFuelBodyFields />
          <QuickVehicleTechnicalFields />
        </VehicleFormStep>
      ) : null}

      <QuickVehiclePricingFields stepNumber={sectionNumber.pricing} />

      {hasPremiumPublishFields ? (
        <>
          <QuickVehicleClassificationFields
            stepNumber={sectionNumber.classification}
          />

          <VehicleFormStep number={sectionNumber.equipment} label="Equipamiento">
            <EquipmentForm />
          </VehicleFormStep>

          <FinanceWarrantyForm stepNumber={sectionNumber.financing} />
        </>
      ) : null}

      <QuickVehicleContactStep
        isEditMode={isEditMode}
        locationStepNumber={sectionNumber.location}
        contactStepNumber={sectionNumber.contact}
      />

      <QuickVehicleDescriptionStep stepNumber={sectionNumber.description} />
    </div>
  );
};
