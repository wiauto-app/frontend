import { z } from "zod";

import { MAX_NATIONAL_PHONE_DIGITS } from "@/lib/phone-limits";
import { acceptedTermsSchema } from "@/validations/acceptedTermsSchema";

export const CALL_LEAD_NAME_MAX_LENGTH = 150;

export const callLeadEmailSchema = z
  .string()
  .trim()
  .min(1, "El correo electrónico es requerido")
  .pipe(z.email("El correo electrónico no es válido"));

/**
 * `PhoneInput` aplica "+34" al montar, así que un prefijo sin número equivale
 * a no haber indicado teléfono.
 */
const optionalPhoneSchema = z
  .object({
    phone_code: z.string().trim(),
    phone: z
      .string()
      .trim()
      .max(
        MAX_NATIONAL_PHONE_DIGITS,
        `El teléfono no puede tener más de ${MAX_NATIONAL_PHONE_DIGITS} dígitos`,
      )
      .regex(/^\d*$/, "El teléfono solo puede contener dígitos"),
  })
  .refine(({ phone, phone_code }) => !phone || Boolean(phone_code), {
    message: "El código de teléfono es requerido",
  });

export const callLeadFormSchema = z.object({
  email: callLeadEmailSchema,
  name: z
    .string()
    .trim()
    .max(
      CALL_LEAD_NAME_MAX_LENGTH,
      `Máximo ${CALL_LEAD_NAME_MAX_LENGTH} caracteres`,
    ),
  phone: optionalPhoneSchema,
  accepted_terms: acceptedTermsSchema,
});

export type CallLeadFormValues = z.infer<typeof callLeadFormSchema>;
