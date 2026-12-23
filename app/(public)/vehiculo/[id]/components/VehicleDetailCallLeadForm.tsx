"use client";

import { useEffect, useId, useRef, type SubmitEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Phone } from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { useUser } from "@/app/contexts/auth/useUser";
import { ControlledInput } from "@/components/forms/controlledInput";
import {
  HoneypotField,
  buildHoneypotPayload,
} from "@/components/forms/HoneypotField";
import { DEFAULT_PHONE_CODE } from "@/components/forms/phoneInput";
import { Button } from "@/components/ui/button";
import { CustomCheckbox } from "@/components/ui/customCheckbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { CreateCallLeadPayload } from "@/interfaces/lead.interface";
import { MAX_NATIONAL_PHONE_DIGITS } from "@/lib/phone-limits";
import { cn, formatFieldLabel } from "@/lib/utils";
import {
  CALL_LEAD_NAME_MAX_LENGTH,
  callLeadEmailSchema,
  callLeadFormSchema,
  type CallLeadFormValues,
} from "../schemas/callLeadForm.schema";

interface VehicleDetailCallLeadFormProps {
  /** Se invoca de forma síncrona dentro del evento `submit`. */
  onSubmit: (payload: CreateCallLeadPayload) => void;
}

const defaultValues: CallLeadFormValues = {
  email: "",
  name: "",
  phone: {
    phone_code: "",
    phone: "",
  },
  accepted_terms: false,
};

const buildProfileName = (name?: string, lastName?: string): string =>
  `${name ?? ""} ${lastName ?? ""}`.trim().slice(0, CALL_LEAD_NAME_MAX_LENGTH);

export const VehicleDetailCallLeadForm = ({
  onSubmit,
}: VehicleDetailCallLeadFormProps) => {
  const { user } = useUser();
  const baseId = useId();
  const honeypotRef = useRef<HTMLInputElement>(null);
  const hasPrefilledPhoneRef = useRef(false);

  const form = useForm<CallLeadFormValues>({
    resolver: zodResolver(callLeadFormSchema),
    defaultValues,
  });
  const { dirtyFields } = form.formState;

  const profileEmail = user?.email?.trim() ?? "";
  const profileName = buildProfileName(user?.name, user?.last_name);
  const profilePhone = user?.phone?.replace(/\D/g, "") ?? "";
  const profilePhoneCode = user?.phone_code?.trim() || DEFAULT_PHONE_CODE;

  // La sesión puede resolverse con el formulario ya abierto: solo se rellena
  // lo que la persona no haya escrito.
  useEffect(() => {
    if (profileEmail && !form.getFieldState("email").isDirty) {
      form.resetField("email", { defaultValue: profileEmail });
    }

    if (profileName && !form.getFieldState("name").isDirty) {
      form.resetField("name", { defaultValue: profileName });
    }

    if (
      profilePhone &&
      profilePhone.length <= MAX_NATIONAL_PHONE_DIGITS &&
      !hasPrefilledPhoneRef.current
    ) {
      // Una sola vez: si después borra el teléfono, no debe reaparecer.
      hasPrefilledPhoneRef.current = true;
      if (!form.getValues("phone.phone")) {
        form.setValue("phone", {
          phone_code: profilePhoneCode,
          phone: profilePhone,
        });
      }
    }
  }, [form, profileEmail, profileName, profilePhone, profilePhoneCode]);

  const isEmailLocked =
    !dirtyFields.email && callLeadEmailSchema.safeParse(profileEmail).success;
  const isNameLocked = !dirtyFields.name && profileName.length > 0;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    // `form.handleSubmit` valida de forma asíncrona; aquí se valida en el mismo
    // evento para que el marcador se abra dentro del gesto del usuario.
    const result = callLeadFormSchema.safeParse(form.getValues());

    if (!result.success) {
      // Pinta los errores, enfoca el primero y activa la revalidación.
      void form.handleSubmit(() => undefined)(event);
      return;
    }

    const { email, name, phone } = result.data;

    onSubmit({
      email,
      ...(name ? { name } : {}),
      ...(phone.phone
        ? { phone: phone.phone, phone_code: phone.phone_code }
        : {}),
      accepted_terms: true,
      ...buildHoneypotPayload(honeypotRef.current?.value),
    });
  };

  const emailId = `${baseId}-email`;
  const nameId = `${baseId}-name`;
  const termsId = `${baseId}-terms`;

  return (
    <form onSubmit={handleSubmit} noValidate className="relative space-y-4">
      <HoneypotField ref={honeypotRef} id={`${baseId}-hp-website`} />

      <Controller
        name="email"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={emailId}>Email</FieldLabel>
            <Input
              {...field}
              id={emailId}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="email@example.com"
              readOnly={isEmailLocked}
              className={cn(isEmailLocked && "bg-muted text-muted-foreground")}
              aria-required
              aria-invalid={fieldState.invalid}
              aria-describedby={
                fieldState.error ? `${emailId}-error` : undefined
              }
            />
            {fieldState.error ? (
              <FieldError id={`${emailId}-error`} errors={[fieldState.error]} />
            ) : null}
          </Field>
        )}
      />

      <Controller
        name="name"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={nameId}>
              {formatFieldLabel("Nombre", true)}
            </FieldLabel>
            <Input
              {...field}
              id={nameId}
              autoComplete="name"
              placeholder="Nombre"
              maxLength={CALL_LEAD_NAME_MAX_LENGTH}
              readOnly={isNameLocked}
              className={cn(isNameLocked && "bg-muted text-muted-foreground")}
              aria-invalid={fieldState.invalid}
              aria-describedby={
                fieldState.error ? `${nameId}-error` : undefined
              }
            />
            {fieldState.error ? (
              <FieldError id={`${nameId}-error`} errors={[fieldState.error]} />
            ) : null}
          </Field>
        )}
      />

      <ControlledInput
        name="phone"
        control={form.control}
        label="Tu teléfono"
        type="phone"
        optional
      />

      <Controller
        name="accepted_terms"
        control={form.control}
        render={({ field, fieldState }) => (
          <div
            className="relative space-y-1"
            // `CustomCheckbox` no expone ref: se registra su input para que
            // react-hook-form pueda enfocarlo si falta aceptar.
            ref={(node) => {
              field.ref(node?.querySelector("input") ?? null);
            }}
          >
            <CustomCheckbox
              id={termsId}
              checked={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              name={field.name}
              aria-required
              aria-invalid={fieldState.invalid}
              aria-describedby={
                fieldState.error ? `${termsId}-error` : undefined
              }
              label="Acepto las condiciones de uso y la información básica de mis datos"
            />
            {fieldState.error ? (
              <FieldError id={`${termsId}-error`} errors={[fieldState.error]} />
            ) : null}
          </div>
        )}
      />

      <p className="text-xs text-muted-foreground">
        El vendedor recibirá estos datos para poder responderte
      </p>

      <Button type="submit" className="w-full gap-2">
        <Phone className="size-4" aria-hidden />
        Llamar
      </Button>
    </form>
  );
};
