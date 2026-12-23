"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Phone } from "lucide-react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CreateCallLeadPayload } from "@/interfaces/lead.interface";
import { trackLead } from "@/lib/analytics/events";
import { openPhoneDialer } from "@/lib/phone/openPhoneDialer";
import { cn } from "@/lib/utils";
import { leadService } from "@/services/leadService";
import { VehicleDetailCallLeadForm } from "./VehicleDetailCallLeadForm";

interface VehicleDetailPhoneDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicleId: string;
  phoneCode: string;
  phone: string;
}

interface PhoneNumberStepProps {
  phoneCode: string;
  phone: string;
  hasLeadFailed: boolean;
}

const formatDisplayPhone = (phoneCode: string, phone: string): string =>
  phoneCode ? `${phoneCode} ${phone}` : phone;

const buildTelHref = (phoneCode: string, phone: string): string => {
  const digits = `${phoneCode}${phone}`.replace(/\D/g, "");
  const isInternational = Boolean(phoneCode) || phone.trim().startsWith("+");
  return `tel:${isInternational ? "+" : ""}${digits}`;
};

const PhoneNumberStep = ({
  phoneCode,
  phone,
  hasLeadFailed,
}: PhoneNumberStepProps) => {
  const numberRef = useRef<HTMLParagraphElement>(null);
  const displayPhone = formatDisplayPhone(phoneCode, phone);

  // El botón enfocado desaparece al cambiar de paso; se lleva el foco (y el
  // lector de pantalla) al número.
  useEffect(() => {
    numberRef.current?.focus();
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayPhone);
      toast.success("Número copiado");
    } catch {
      toast.error("No se pudo copiar el número");
    }
  };

  return (
    <>
      <p
        ref={numberRef}
        tabIndex={-1}
        className="text-center text-2xl font-semibold tracking-wide text-gray-900 outline-none"
      >
        {displayPhone}
      </p>

      {hasLeadFailed ? (
        <p role="status" className="text-center text-xs text-muted-foreground">
          No hemos podido enviar tus datos al vendedor, pero puedes llamarle
          igualmente.
        </p>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={buildTelHref(phoneCode, phone)}
          className={cn(buttonVariants({ variant: "outline" }), "flex-1 gap-2")}
          aria-label={`Llamar al ${displayPhone}`}
        >
          <Phone className="size-4" aria-hidden />
          Llamar
        </a>
        <Button
          type="button"
          variant="secondary"
          className="flex-1 gap-2"
          onClick={() => {
            void handleCopy();
          }}
          aria-label="Copiar número de teléfono"
        >
          <Copy className="size-4" aria-hidden />
          Copiar
        </Button>
      </div>
    </>
  );
};

/**
 * Paso 1: el comprador deja sus datos. Paso 2: se muestra el número. El estado
 * vive aquí, fuera del contenido del diálogo, para que al reabrirlo se vaya
 * directo al número.
 */
export const VehicleDetailPhoneDialog = ({
  open,
  onOpenChange,
  vehicleId,
  phoneCode,
  phone,
}: VehicleDetailPhoneDialogProps) => {
  const hasSentLeadRef = useRef(false);
  const [isPhoneVisible, setIsPhoneVisible] = useState(false);
  const [hasLeadFailed, setHasLeadFailed] = useState(false);

  const sendLead = async (payload: CreateCallLeadPayload) => {
    try {
      const response = await leadService.createCall(vehicleId, payload);
      if (!response.ok) {
        setHasLeadFailed(true);
        return;
      }
    } catch {
      setHasLeadFailed(true);
      return;
    }

    trackLead({ contentName: "Llamada al vendedor", vehicleId });
  };

  const handleLeadSubmit = (payload: CreateCallLeadPayload) => {
    // Un ref, no estado: dos `submit` seguidos llegan antes del re-render.
    if (hasSentLeadRef.current) {
      return;
    }
    hasSentLeadRef.current = true;

    // Sin `await`: la llamada no depende de que se guarde el contacto.
    void sendLead(payload);
    setIsPhoneVisible(true);
    openPhoneDialer(buildTelHref(phoneCode, phone));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* En móvil se ancla arriba para que el teclado no tape el formulario. */}
      <DialogContent className="top-4 max-h-[calc(100dvh-2rem)] translate-y-0 overflow-y-auto sm:top-1/2 sm:max-w-sm sm:-translate-y-1/2">
        <DialogHeader>
          <DialogTitle>
            {isPhoneVisible ? "Teléfono del anunciante" : "Llamar al anunciante"}
          </DialogTitle>
          <DialogDescription>
            {isPhoneVisible
              ? "Puedes llamar directamente o copiar el número para contactar más tarde."
              : "Déjanos tu email y te mostramos el número para llamar."}
          </DialogDescription>
        </DialogHeader>

        {isPhoneVisible ? (
          <PhoneNumberStep
            phoneCode={phoneCode}
            phone={phone}
            hasLeadFailed={hasLeadFailed}
          />
        ) : (
          <VehicleDetailCallLeadForm onSubmit={handleLeadSubmit} />
        )}
      </DialogContent>
    </Dialog>
  );
};
