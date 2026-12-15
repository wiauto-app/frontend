import { describe, expect, it } from "vitest";

import {
  buildDealershipAddressLines,
  composeDealershipAddress,
  isDealershipAddressIncomplete,
  toFiniteCoordinate,
} from "@/lib/dealerships/dealership-address";
import type { DealershipAddressDetails } from "@/services/dealerships/types/dealership.types";

const details = (
  overrides: Partial<DealershipAddressDetails> = {},
): DealershipAddressDetails => ({
  route: "Calle de Alcalá",
  street_number: "100",
  address_extra: "Local 2",
  postal_code: "28009",
  neighborhood: "Goya",
  district: "Salamanca",
  municipality: "Madrid",
  province: "Madrid",
  ...overrides,
});

describe("composeDealershipAddress", () => {
  it("compone la línea completa", () => {
    expect(composeDealershipAddress(details())).toBe(
      "Calle de Alcalá 100, Local 2, 28009 Madrid",
    );
  });

  it("omite vacíos y separadores sobrantes", () => {
    expect(
      composeDealershipAddress(
        details({ street_number: null, address_extra: null }),
      ),
    ).toBe("Calle de Alcalá, 28009 Madrid");
    expect(
      composeDealershipAddress(
        details({ route: null, street_number: null, address_extra: null }),
      ),
    ).toBe("28009 Madrid");
  });
});

describe("buildDealershipAddressLines", () => {
  it("genera las tres líneas del contrato", () => {
    expect(buildDealershipAddressLines(details())).toEqual([
      "Calle de Alcalá 100, Local 2",
      "Goya, Salamanca",
      "28009 Madrid",
    ]);
  });

  it("añade la provincia si difiere de la ciudad (sin acentos ni mayúsculas)", () => {
    expect(
      buildDealershipAddressLines(
        details({ municipality: "Getafe", province: "Madrid" }),
      )[2],
    ).toBe("28009 Getafe (Madrid)");
    expect(
      buildDealershipAddressLines(
        details({ municipality: "Cádiz", province: "cadiz" }),
      )[2],
    ).toBe("28009 Cádiz");
  });

  it("usa la dirección de respaldo si no hay calle y omite líneas vacías", () => {
    expect(
      buildDealershipAddressLines(
        details({ route: null, neighborhood: null, district: null }),
        "Polígono Industrial Sur, nave 4",
      ),
    ).toEqual(["Polígono Industrial Sur, nave 4", "28009 Madrid"]);
  });

  it("muestra un solo valor si barrio y distrito coinciden", () => {
    expect(
      buildDealershipAddressLines(
        details({ neighborhood: "Centro", district: "Centro" }),
      )[1],
    ).toBe("Centro");
  });
});

describe("isDealershipAddressIncomplete", () => {
  it("detecta datos mínimos ausentes", () => {
    expect(isDealershipAddressIncomplete(null)).toBe(true);
    expect(isDealershipAddressIncomplete(undefined)).toBe(true);
    expect(isDealershipAddressIncomplete(details({ postal_code: null }))).toBe(
      true,
    );
    expect(isDealershipAddressIncomplete(details())).toBe(false);
  });
});

describe("toFiniteCoordinate", () => {
  it("acepta números y texto numérico; rechaza null y basura", () => {
    expect(toFiniteCoordinate(40.4)).toBe(40.4);
    expect(toFiniteCoordinate("40.41680000")).toBe(40.4168);
    expect(toFiniteCoordinate(null)).toBeNull();
    expect(toFiniteCoordinate(undefined)).toBeNull();
    expect(toFiniteCoordinate("")).toBeNull();
    expect(toFiniteCoordinate(Number.NaN)).toBeNull();
  });
});
