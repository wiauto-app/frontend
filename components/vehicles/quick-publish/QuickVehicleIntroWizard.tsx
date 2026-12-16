"use client";

import { useEffect, useRef, useState } from "react";
import type { FieldPath } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import { Loader2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import CustomAlertDialog from "@/components/ui/customAlertDialog";
import type { QuickVehicleSchema } from "@/components/vehicles/schemas/quick-vehicle.schema";

import { QuickVehicleDatosStep } from "./QuickVehicleDatosStep";
import { QuickVehiclePhotosTracker } from "./QuickVehiclePhotosTracker";
import { QuickVehicleSpecsAutofill } from "./QuickVehicleSpecsAutofill";

import {
  findFirstQuickVehicleErrorField,
  QUICK_VEHICLE_DATA_STEP,
  QUICK_VEHICLE_FIELD_LABELS,
  QUICK_VEHICLE_STEP_IDS,
  QUICK_VEHICLE_SUBMIT_ATTR,
  QUICK_VEHICLE_WIZARD_STEPS,
  type QuickVehicleFieldErrorMatch,
} from "./quick-vehicle-wizard.constants";
import { focusQuickVehicleField } from "./utils/focus-quick-vehicle-field";

import {
  trackPublishSubmitClick,
  trackPublishValidationError,
  type PublishValidationTrigger,
} from "@/lib/analytics/funnel";
import { QuickVehiclePublishInicioTracker } from "./QuickVehiclePublishInicioTracker";

interface QuickVehicleIntroWizardProps {
  vehicleId?: string;
  isEditMode?: boolean;
  /** Imágenes o vídeos subiéndose (o fallidos): bloquea Publicar. */
  hasIncompleteMediaUploads?: boolean;
  onImageUploadStatusChange?: (hasIncompleteUploads: boolean) => void;
  onVideoUploadStatusChange?: (hasIncompleteUploads: boolean) => void;
  onGalleryLeadPreviewChange?: (preview: {
    url: string | null;
    totalCount: number;
  }) => void;
  onResetForm?: () => void;
}

export const QuickVehicleIntroWizard = ({
  vehicleId,
  isEditMode = false,
  hasIncompleteMediaUploads = false,
  onImageUploadStatusChange,
  onVideoUploadStatusChange,
  onGalleryLeadPreviewChange,
  onResetForm,
}: QuickVehicleIntroWizardProps) => {
  const form = useFormContext<QuickVehicleSchema>();
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);

  const handledSubmitCountRef = useRef(0);
  const [pendingFocusField, setPendingFocusField] =
    useState<FieldPath<QuickVehicleSchema> | null>(null);
  const { errors, submitCount } = form.formState;

  const reportValidationError = (
    match: QuickVehicleFieldErrorMatch,
    trigger: PublishValidationTrigger,
  ) => {
    const label = QUICK_VEHICLE_FIELD_LABELS[match.field] ?? match.step.name;
    toast.error(`Revisa «${label}»: ${match.message}`);

    if (!isEditMode) {
      trackPublishValidationError({
        field: match.field,
        step: match.step.name,
        trigger,
      });
    }
  };

  // Tras un submit fallido: aviso + foco en el primer campo con error.
  useEffect(() => {
    if (submitCount === 0 || submitCount <= handledSubmitCountRef.current) {
      return;
    }

    handledSubmitCountRef.current = submitCount;
    const match = findFirstQuickVehicleErrorField(
      errors,
      QUICK_VEHICLE_WIZARD_STEPS,
    );

    if (!match) {
      return;
    }

    setPendingFocusField(match.field);
    reportValidationError(match, "publicar");
  }, [errors, submitCount]);

  useEffect(() => {
    if (!pendingFocusField) {
      return;
    }

    const fieldToFocus = pendingFocusField;
    const frame = requestAnimationFrame(() => {
      focusQuickVehicleField(fieldToFocus);
      setPendingFocusField(null);
    });

    return () => cancelAnimationFrame(frame);
  }, [pendingFocusField]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handlePublishClick = () => {
    if (isEditMode) {
      return;
    }

    trackPublishSubmitClick({ step: QUICK_VEHICLE_DATA_STEP.name });
  };

  const isSubmitting = form.formState.isSubmitting;

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {!isEditMode ? (
        <>
          <QuickVehiclePublishInicioTracker
            activeStep={QUICK_VEHICLE_STEP_IDS.data}
          />
          <QuickVehiclePhotosTracker />
          <QuickVehicleSpecsAutofill />
        </>
      ) : null}
      {onResetForm ? (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            className="h-9 shrink-0 gap-2 text-muted-foreground"
            onClick={() => setIsResetDialogOpen(true)}
          >
            <RotateCcw className="size-4" aria-hidden />
            {isEditMode ? "Descartar cambios" : "Restablecer"}
          </Button>
        </div>
      ) : null}

      {onResetForm ? (
        <CustomAlertDialog
          open={isResetDialogOpen}
          onOpenChange={setIsResetDialogOpen}
          title={
            isEditMode
              ? "¿Descartar los cambios?"
              : "¿Restablecer el formulario?"
          }
          description={
            isEditMode
              ? "Se volverán a cargar los datos guardados del anuncio. Los cambios que no hayas publicado se perderán."
              : "Se borrarán los datos que has rellenado. Si guardas borrador en el servidor, también se eliminará."
          }
          cancelText="Cancelar"
          confirmText="Restablecer"
          confirmVariant="destructive"
          onConfirm={() => {
            onResetForm();
            setIsResetDialogOpen(false);
            scrollToTop();
          }}
        />
      ) : null}

      <QuickVehicleDatosStep
        isEditMode={isEditMode}
        onGalleryLeadPreviewChange={onGalleryLeadPreviewChange}
        onImageUploadStatusChange={onImageUploadStatusChange}
        onVideoUploadStatusChange={onVideoUploadStatusChange}
        vehicleId={vehicleId}
      />

      <div className="flex flex-wrap items-center gap-3 mb-16 lg:mb-0">
        <Button
          type="submit"
          size="lg"
          disabled={isSubmitting || hasIncompleteMediaUploads}
          className="w-full sm:w-auto"
          {...{ [QUICK_VEHICLE_SUBMIT_ATTR]: "true" }}
          aria-disabled={isSubmitting || hasIncompleteMediaUploads}
          onClick={handlePublishClick}
        >
          {isSubmitting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Send className="size-4" aria-hidden />
          )}

          {hasIncompleteMediaUploads
            ? "Subiendo fotos y vídeos…"
            : isEditMode
              ? "Actualizar anuncio"
              : "Publicar anuncio ahora"}
        </Button>
      </div>
    </div>
  );
};
