import { describe, expect, it } from "vitest";

import { mapDealershipToDealerProfile } from "@/app/(public)/concesionario/[slug]/utils/mapDealershipToDealerProfile";
import type { DealershipDetail } from "@/services/dealerships/types/dealership.types";

const buildMockDealership = (
  overrides: Partial<DealershipDetail> = {},
): DealershipDetail =>
  ({
    id: "dealer-1",
    name: "Auto Norte Madrid",
    slug: "auto-norte-madrid",
    description: "Concesionario oficial en Madrid.",
    email: "contacto@autonorte.com",
    phone_code: "+34",
    phone: "912345678",
    address: "Calle Mayor 1, Madrid",
    is_featured: true,
    show_phone: true,
    rating: 4.5,
    created_at: "2024-01-01T00:00:00.000Z",
    updated_at: "2024-01-01T00:00:00.000Z",
    members_count: 3,
    reviews_count: 10,
    ...overrides,
  }) as DealershipDetail;

describe("mapDealershipToDealerProfile", () => {
  it("expone teléfono cuando show_phone es true", () => {
    const profile = mapDealershipToDealerProfile({
      dealership: buildMockDealership({ show_phone: true }),
      publishedVehicles: 0,
    });

    expect(profile.contact.phone).toBe("+34 912345678");
  });

  it("oculta teléfono cuando show_phone es false", () => {
    const profile = mapDealershipToDealerProfile({
      dealership: buildMockDealership({ show_phone: false }),
      publishedVehicles: 0,
    });

    expect(profile.contact.phone).toBeUndefined();
  });

  it("mapea schedules a texto legible en contacto", () => {
    const profile = mapDealershipToDealerProfile({
      dealership: buildMockDealership({
        schedules: [
          {
            day: 1,
            open_times: [
              { open_time: "09:00", close_time: "14:00" },
              { open_time: "16:00", close_time: "20:00" },
            ],
          },
          {
            day: 6,
            open_times: [{ open_time: "10:00:00", close_time: "14:00:00" }],
          },
        ],
      }),
      publishedVehicles: 0,
    });

    expect(profile.contact.schedule).toContain(
      "Lunes: 09:00–14:00, 16:00–20:00",
    );
    expect(profile.contact.schedule).toContain("Martes: Cerrado");
    expect(profile.contact.schedule).toContain("Sábado: 10:00–14:00");
    expect(profile.contact.schedule).toContain("Domingo: Cerrado");
  });

  it("no expone schedule si no hay tramos abiertos", () => {
    const profile = mapDealershipToDealerProfile({
      dealership: buildMockDealership({
        schedules: [{ day: 1, open_times: [] }],
      }),
      publishedVehicles: 0,
    });

    expect(profile.contact.schedule).toBeUndefined();
  });
});

describe("mapDealershipToDealerProfile: dirección", () => {
  it("usa formatted_lines cuando existen", () => {
    const profile = mapDealershipToDealerProfile({
      dealership: buildMockDealership({
        address: "Calle de Alcalá 100, Local 2, 28009 Madrid",
        address_details: {
          route: "Calle de Alcalá",
          street_number: "100",
          address_extra: "Local 2",
          postal_code: "28009",
          neighborhood: "Goya",
          district: "Salamanca",
          municipality: "Madrid",
          province: "Madrid",
          formatted_lines: [
            "Calle de Alcalá 100, Local 2",
            "Goya, Salamanca",
            "28009 Madrid",
          ],
        },
      }),
      publishedVehicles: 0,
    });

    expect(profile.contact.addressLines).toEqual([
      "Calle de Alcalá 100, Local 2",
      "Goya, Salamanca",
      "28009 Madrid",
    ]);
  });

  it("vuelve a address si no hay address_details (backend antiguo)", () => {
    const profile = mapDealershipToDealerProfile({
      dealership: buildMockDealership(),
      publishedVehicles: 0,
    });

    expect(profile.contact.addressLines).toEqual(["Calle Mayor 1, Madrid"]);
  });

  it("vuelve a address si formatted_lines está vacío", () => {
    const profile = mapDealershipToDealerProfile({
      dealership: buildMockDealership({
        address_details: {
          route: null,
          street_number: null,
          address_extra: null,
          postal_code: null,
          neighborhood: null,
          district: null,
          municipality: null,
          province: null,
          formatted_lines: [],
        },
      }),
      publishedVehicles: 0,
    });

    expect(profile.contact.addressLines).toEqual(["Calle Mayor 1, Madrid"]);
  });
});
