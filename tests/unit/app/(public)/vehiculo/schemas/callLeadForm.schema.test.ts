import { describe, expect, it } from "vitest";

import { callLeadFormSchema } from "@/app/(public)/vehiculo/[id]/schemas/callLeadForm.schema";

const validValues = {
  email: "ana@example.com",
  name: "",
  phone: { phone_code: "+34", phone: "" },
  accepted_terms: true,
};

const isValid = (overrides: Record<string, unknown>): boolean =>
  callLeadFormSchema.safeParse({ ...validValues, ...overrides }).success;

describe("callLeadFormSchema", () => {
  it("acepta solo email y condiciones, con prefijo sin número", () => {
    expect(isValid({})).toBe(true);
  });

  it("recorta espacios del email y del nombre", () => {
    const result = callLeadFormSchema.parse({
      ...validValues,
      email: " ana@example.com ",
      name: "  Ana ",
    });

    expect(result.email).toBe("ana@example.com");
    expect(result.name).toBe("Ana");
  });

  it("rechaza email vacío o inválido", () => {
    expect(isValid({ email: "" })).toBe(false);
    expect(isValid({ email: "ana@" })).toBe(false);
  });

  it("exige prefijo si hay número y limita el número a dígitos", () => {
    expect(isValid({ phone: { phone_code: "+34", phone: "600111222" } })).toBe(
      true,
    );
    expect(isValid({ phone: { phone_code: "", phone: "600111222" } })).toBe(
      false,
    );
    expect(isValid({ phone: { phone_code: "+34", phone: "6001a" } })).toBe(
      false,
    );
  });

  it("limita el nombre a 150 caracteres", () => {
    expect(isValid({ name: "a".repeat(150) })).toBe(true);
    expect(isValid({ name: "a".repeat(151) })).toBe(false);
  });

  it("exige aceptar las condiciones", () => {
    expect(isValid({ accepted_terms: false })).toBe(false);
  });
});
