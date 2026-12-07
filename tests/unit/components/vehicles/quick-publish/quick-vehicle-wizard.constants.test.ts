import { describe, expect, it } from "vitest";

import {
  findFirstQuickVehicleErrorField,
  findQuickVehicleErrorStep,
  normalizeQuickVehicleStepId,
  parseQuickVehicleStep,
  QUICK_VEHICLE_EDIT_STEPS,
  QUICK_VEHICLE_INTRO_STEPS,
  QUICK_VEHICLE_STEP_IDS,
} from "@/components/vehicles/quick-publish/quick-vehicle-wizard.constants";

describe("quick vehicle wizard constants", () => {
  it("publicar y edición son un único paso «Datos del anuncio»", () => {
    expect(QUICK_VEHICLE_INTRO_STEPS.map((step) => step.id)).toEqual([
      QUICK_VEHICLE_STEP_IDS.data,
    ]);
    expect(QUICK_VEHICLE_EDIT_STEPS).toEqual(QUICK_VEHICLE_INTRO_STEPS);
    expect(QUICK_VEHICLE_INTRO_STEPS[0]?.name).toBe("Datos del anuncio");
  });

  it("el paso único incluye datos, extra, financiación y descripción al final", () => {
    const fields = QUICK_VEHICLE_INTRO_STEPS[0]?.fields ?? [];

    expect(fields).toEqual(
      expect.arrayContaining([
        "images",
        "version_id",
        "price",
        "transmission_type",
        "features_ids",
        "color_id",
        "finance_price",
        "warranty_type_id",
        "phone",
      ]),
    );
    expect(fields.at(-1)).toBe("description");
  });

  it("returns the datos step for any invalid field", () => {
    expect(
      findQuickVehicleErrorStep({
        images: { message: "Sube al menos una fotografía del vehículo." },
        phone: { message: "Teléfono no válido" },
      })?.id,
    ).toBe(QUICK_VEHICLE_STEP_IDS.data);
    expect(
      findQuickVehicleErrorStep({
        license_plate: { message: "Matrícula inválida" },
      })?.id,
    ).toBe(QUICK_VEHICLE_STEP_IDS.data);
    expect(
      findQuickVehicleErrorStep({
        traction_id: { message: "Selecciona tracción" },
      })?.id,
    ).toBe(QUICK_VEHICLE_STEP_IDS.data);
    expect(
      findQuickVehicleErrorStep({
        finance_price: { message: "Precio no válido" },
      })?.id,
    ).toBe(QUICK_VEHICLE_STEP_IDS.data);
    expect(
      findQuickVehicleErrorStep({
        description: { message: "Descripción demasiado larga" },
      })?.id,
    ).toBe(QUICK_VEHICLE_STEP_IDS.data);
  });

  it("findFirstQuickVehicleErrorField follows the visual section order", () => {
    const match = findFirstQuickVehicleErrorField({
      vehicle_type_id: { message: "Selecciona un tipo" },
      traction_id: { message: "Selecciona tracción" },
    });

    expect(match?.field).toBe("vehicle_type_id");
    expect(match?.step.id).toBe(QUICK_VEHICLE_STEP_IDS.data);

    const technicalBeforePrice = findFirstQuickVehicleErrorField({
      price: { message: "Introduce el precio." },
      power: { message: "Potencia no válida" },
    });
    expect(technicalBeforePrice?.field).toBe("power");

    const contactBeforeDescription = findFirstQuickVehicleErrorField({
      description: { message: "Demasiado larga" },
      phone: { message: "Teléfono no válido" },
    });
    expect(contactBeforeDescription?.field).toBe("phone");
  });

  it("only searches through the given steps", () => {
    expect(
      findQuickVehicleErrorStep({ phone: { message: "Teléfono no válido" } }, []),
    ).toBeNull();
  });

  it("maps every legacy step query to the datos step", () => {
    for (const stepId of Object.values(QUICK_VEHICLE_STEP_IDS)) {
      expect(parseQuickVehicleStep(String(stepId))).toBe(
        QUICK_VEHICLE_STEP_IDS.data,
      );
      expect(normalizeQuickVehicleStepId(stepId)).toBe(
        QUICK_VEHICLE_STEP_IDS.data,
      );
    }
  });

  it("ignores unknown or invalid step queries", () => {
    expect(parseQuickVehicleStep(null)).toBeNull();
    expect(parseQuickVehicleStep("abc")).toBeNull();
    expect(parseQuickVehicleStep("99")).toBeNull();
  });
});
