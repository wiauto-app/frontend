import { describe, expect, it } from "vitest";

import {
  formatEuros,
  formatKilometers,
  formatNumber,
} from "@/lib/format/number";

const NBSP = " ";

describe("lib/format/number", () => {
  it("agrupa miles también en números de 4 cifras", () => {
    expect(formatNumber(9500)).toBe("9.500");
    expect(formatNumber(15000)).toBe("15.000");
  });

  it("formatea euros sin decimales por defecto", () => {
    expect(formatEuros(9500)).toBe(`9.500${NBSP}€`);
    expect(formatEuros(1234.56, { minimumFractionDigits: 2, maximumFractionDigits: 2 })).toBe(
      `1.234,56${NBSP}€`,
    );
  });

  it("formatea kilómetros", () => {
    expect(formatKilometers(2500)).toBe("2.500 km");
  });
});
