import { describe, expect, it } from "vitest";

import {
  FEATURED_CAROUSEL_LIMIT,
  buildSplitListingParams,
} from "@/app/(public)/vehiculos/utils/buildSplitListingParams";
import { buildVehiclesQueryString } from "@/lib/vehicles/build-vehicles-query-params";

describe("buildSplitListingParams", () => {
  it("divide en grid completo (destacados + regulares) y carrusel de destacados con los mismos filtros", () => {
    const split = buildSplitListingParams({
      page: 3,
      limit: 12,
      makes_slugs: ["toyota"],
      provinces_slugs: ["madrid"],
    });

    expect(split.grid).toEqual({
      page: 3,
      limit: 12,
      makes_slugs: ["toyota"],
      provinces_slugs: ["madrid"],
    });
    expect(split.grid.is_seller_featured).toBeUndefined();
    expect(split.featured).toMatchObject({
      makes_slugs: ["toyota"],
      provinces_slugs: ["madrid"],
      is_seller_featured: true,
      order_by: "featured",
      page: 1,
    });
  });

  it("el carrusel ignora el orden del usuario y el grid lo conserva", () => {
    const split = buildSplitListingParams({
      order_by: "price",
      order_direction: "ASC",
      page: 2,
    });

    expect(split.grid.order_by).toBe("price");
    expect(split.grid.order_direction).toBe("ASC");
    expect(split.featured?.order_by).toBe("featured");
    expect(split.featured?.order_direction).toBeUndefined();
    expect(split.featured?.page).toBe(1);
  });

  it("limita el carrusel a 12 sin importar el limit del grid", () => {
    const split = buildSplitListingParams({ limit: 60 });

    expect(FEATURED_CAROUSEL_LIMIT).toBe(12);
    expect(split.featured?.limit).toBe(12);
    expect(split.grid.limit).toBe(60);
  });

  it("el grid no filtra destacados y el carrusel los pide explícitamente", () => {
    const split = buildSplitListingParams({ page: 1, limit: 12 });

    expect(buildVehiclesQueryString(split.grid)).not.toContain(
      "is_seller_featured",
    );
    const featured_query = buildVehiclesQueryString(split.featured ?? undefined);
    expect(featured_query).toContain("is_seller_featured=true");
    expect(featured_query).toContain("order_by=featured");
    expect(featured_query).toContain("limit=12");
    expect(featured_query).not.toContain("order_direction");
  });

  it("sin carrusel cuando el usuario ya filtra destacados (/vehiculos/destacados)", () => {
    const filters = { is_seller_featured: true, page: 2, limit: 12 };
    const split = buildSplitListingParams(filters);

    expect(split.featured).toBeNull();
    expect(split.grid).toEqual(filters);
  });
});
