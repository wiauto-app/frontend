import { describe, expect, it } from "vitest";

import {
  dealershipProfileFormSchema,
  EMPTY_DEALERSHIP_PROFILE_FORM,
  mapAddressDetailsFormToPayload,
  mapDealershipDetailToFormValues,
  mapDealershipFormToCreatePayload,
  mapDealershipFormToUpdatePayload,
  type DealershipProfileFormValues,
} from "@/app/(usuario)/usuario/concesionario/schemas/dealership-profile.schema";
import type { DealershipDetail } from "@/services/dealerships/types/dealership.types";

const buildValidValues = (
  overrides: Partial<DealershipProfileFormValues> = {},
): DealershipProfileFormValues => ({
  ...EMPTY_DEALERSHIP_PROFILE_FORM,
  name: "Auto Norte Madrid",
  email: "contacto@autonorte.com",
  phone: { phone_code: "+34", phone: "912345678" },
  address: "Calle de Alcalá 100, 28009 Madrid",
  address_details: {
    route: "Calle de Alcalá",
    street_number: "100",
    address_extra: "",
    postal_code: "28009",
    neighborhood: "Goya",
    district: "Salamanca",
    municipality: "Madrid",
    province: "Madrid",
  },
  lat: 40.4242,
  lng: -3.6747,
  ...overrides,
});

/** Los mappers reciben la salida validada de Zod, como en `handleSubmit`. */
const parse = (overrides: Partial<DealershipProfileFormValues> = {}) =>
  dealershipProfileFormSchema.parse(buildValidValues(overrides));

const issuePaths = (values: DealershipProfileFormValues): string[] => {
  const result = dealershipProfileFormSchema.safeParse(values);
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.path.join("."));
};

describe("dealershipProfileFormSchema", () => {
  it("acepta un formulario completo", () => {
    expect(issuePaths(buildValidValues())).toEqual([]);
  });

  it("no trae ubicación por defecto en el formulario vacío", () => {
    expect(EMPTY_DEALERSHIP_PROFILE_FORM.lat).toBeNull();
    expect(EMPTY_DEALERSHIP_PROFILE_FORM.lng).toBeNull();
  });

  it("exige elegir un punto en el mapa", () => {
    const paths = issuePaths(buildValidValues({ lat: null, lng: null }));
    expect(paths).toContain("lat");
    expect(paths).toContain("lng");
  });

  it("exige ciudad, provincia y código postal", () => {
    const paths = issuePaths(
      buildValidValues({
        address_details: {
          ...buildValidValues().address_details,
          municipality: "  ",
          province: "",
          postal_code: "",
        },
      }),
    );
    expect(paths).toEqual(
      expect.arrayContaining([
        "address_details.municipality",
        "address_details.province",
        "address_details.postal_code",
      ]),
    );
  });

  it("permite calle, número, extra, barrio y distrito vacíos", () => {
    const paths = issuePaths(
      buildValidValues({
        address_details: {
          route: "",
          street_number: "",
          address_extra: "",
          postal_code: "28009",
          neighborhood: "",
          district: "",
          municipality: "Madrid",
          province: "Madrid",
        },
      }),
    );
    expect(paths).toEqual([]);
  });

  it("valida el código postal de 5 dígitos", () => {
    const paths = issuePaths(
      buildValidValues({
        address_details: {
          ...buildValidValues().address_details,
          postal_code: "2800",
        },
      }),
    );
    expect(paths).toEqual(["address_details.postal_code"]);
  });

  it("aplica las longitudes máximas del contrato", () => {
    const paths = issuePaths(
      buildValidValues({
        address_details: {
          ...buildValidValues().address_details,
          route: "a".repeat(201),
          street_number: "1".repeat(21),
          address_extra: "b".repeat(121),
          neighborhood: "c".repeat(121),
          district: "d".repeat(121),
        },
      }),
    );
    expect(paths).toEqual([
      "address_details.route",
      "address_details.street_number",
      "address_details.address_extra",
      "address_details.neighborhood",
      "address_details.district",
    ]);
  });
});

describe("mapAddressDetailsFormToPayload", () => {
  it("envía siempre las 8 claves y convierte vacíos en null", () => {
    expect(
      mapAddressDetailsFormToPayload({
        route: "  Calle Mayor ",
        street_number: "",
        address_extra: "   ",
        postal_code: "28013",
        neighborhood: "",
        district: "",
        municipality: "Madrid",
        province: "Madrid",
      }),
    ).toEqual({
      route: "Calle Mayor",
      street_number: null,
      address_extra: null,
      postal_code: "28013",
      neighborhood: null,
      district: null,
      municipality: "Madrid",
      province: "Madrid",
    });
  });
});

describe("mapDealershipFormToCreatePayload / UpdatePayload", () => {
  it("compone address localmente y envía address_details", () => {
    const payload = mapDealershipFormToCreatePayload(
      parse({
        address: "texto antiguo",
        address_details: {
          ...buildValidValues().address_details,
          address_extra: "Local 2",
        },
      }),
    );

    expect(payload.address).toBe("Calle de Alcalá 100, Local 2, 28009 Madrid");
    expect(payload.address_details).toEqual({
      route: "Calle de Alcalá",
      street_number: "100",
      address_extra: "Local 2",
      postal_code: "28009",
      neighborhood: "Goya",
      district: "Salamanca",
      municipality: "Madrid",
      province: "Madrid",
    });
    expect(payload.lat).toBe(40.4242);
    expect(payload.lng).toBe(-3.6747);
  });

  it("update envía el mismo bloque de ubicación", () => {
    const payload = mapDealershipFormToUpdatePayload(parse());
    expect(payload.address).toBe("Calle de Alcalá 100, 28009 Madrid");
    expect(Object.keys(payload.address_details ?? {})).toHaveLength(8);
  });

});

describe("mapDealershipFormToUpdatePayload: address guardado", () => {
  const legacyLoaded = buildValidValues({
    address: "Calle X 12",
    address_details: {
      route: "",
      street_number: "",
      address_extra: "",
      postal_code: "28001",
      neighborhood: "",
      district: "",
      municipality: "Madrid",
      province: "Madrid",
    },
  });

  it("reenvía el address original si ni el punto ni la dirección cambian", () => {
    const payload = mapDealershipFormToUpdatePayload(
      parse({ ...legacyLoaded, phone: { phone_code: "+34", phone: "600111222" } }),
      legacyLoaded,
    );
    expect(payload.address).toBe("Calle X 12");
    expect(payload.address_details?.route).toBeNull();
  });

  it("reenvía el address original si no hay calle y solo cambia el CP", () => {
    const payload = mapDealershipFormToUpdatePayload(
      parse({
        ...legacyLoaded,
        address_details: { ...legacyLoaded.address_details, postal_code: "28013" },
      }),
      { ...legacyLoaded, address_details: { ...legacyLoaded.address_details, postal_code: "" } },
    );
    expect(payload.address).toBe("Calle X 12");
    expect(payload.address_details?.postal_code).toBe("28013");
  });

  it("compone address si se añade calle", () => {
    const payload = mapDealershipFormToUpdatePayload(
      parse({
        ...legacyLoaded,
        address_details: { ...legacyLoaded.address_details, route: "Calle Y" },
      }),
      legacyLoaded,
    );
    expect(payload.address).toBe("Calle Y, 28001 Madrid");
  });

  it("compone address si cambia el punto", () => {
    const payload = mapDealershipFormToUpdatePayload(
      parse({ ...legacyLoaded, lat: 40.5 }),
      legacyLoaded,
    );
    expect(payload.address).toBe("28001 Madrid");
  });
});

describe("mapDealershipDetailToFormValues", () => {
  const baseDealership = {
    id: "dealer-1",
    name: "Auto Norte Madrid",
    slug: "auto-norte-madrid",
    description: "",
    email: "contacto@autonorte.com",
    phone_code: "+34",
    phone: "912345678",
    address: "Calle Mayor 1, Madrid",
    is_featured: false,
    show_phone: true,
    rating: null,
    created_at: "2024-01-01T00:00:00.000Z",
    updated_at: "2024-01-01T00:00:00.000Z",
    members_count: 1,
    reviews_count: 0,
  } satisfies DealershipDetail;

  it("deja lat/lng a null si el concesionario no tiene punto (sin Madrid por defecto)", () => {
    const values = mapDealershipDetailToFormValues(baseDealership);
    expect(values.lat).toBeNull();
    expect(values.lng).toBeNull();
    expect(values.address_details.municipality).toBe("");
  });

  it("carga la dirección estructurada y coordenadas guardadas", () => {
    const values = mapDealershipDetailToFormValues({
      ...baseDealership,
      lat: 40.4242,
      lng: -3.6747,
      address_details: {
        route: "Calle de Alcalá",
        street_number: "100",
        address_extra: null,
        postal_code: "28009",
        neighborhood: null,
        district: "Salamanca",
        municipality: "Madrid",
        province: "Madrid",
        formatted_lines: ["Calle de Alcalá 100", "Salamanca", "28009 Madrid"],
      },
    });

    expect(values.lat).toBe(40.4242);
    expect(values.address_details).toEqual({
      route: "Calle de Alcalá",
      street_number: "100",
      address_extra: "",
      postal_code: "28009",
      neighborhood: "",
      district: "Salamanca",
      municipality: "Madrid",
      province: "Madrid",
    });
  });
});
