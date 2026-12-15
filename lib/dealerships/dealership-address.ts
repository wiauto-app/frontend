import type {
  DealershipAddressDetails,
  DealershipAddressDetailsResponse,
} from "@/services/dealerships/types/dealership.types";

/**
 * Composición de la dirección del concesionario.
 * Replica las reglas del contrato del backend para que la vista previa del
 * formulario coincida con lo que el servidor guardará y mostrará.
 */

export const DEALERSHIP_ADDRESS_DETAIL_KEYS = [
  "route",
  "street_number",
  "address_extra",
  "postal_code",
  "neighborhood",
  "district",
  "municipality",
  "province",
] as const satisfies ReadonlyArray<keyof DealershipAddressDetails>;

const clean = (value: string | null | undefined): string => value?.trim() ?? "";

const joinNonEmpty = (
  parts: ReadonlyArray<string | null | undefined>,
  separator: string,
): string =>
  parts
    .map(clean)
    .filter((part) => part.length > 0)
    .join(separator);

const normalizeForComparison = (value: string | null | undefined): string =>
  clean(value)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("es-ES");

/** `"{route} {street_number}, {address_extra}, {postal_code} {municipality}"` sin vacíos. */
export const composeDealershipAddress = (
  details: DealershipAddressDetails,
): string =>
  joinNonEmpty(
    [
      joinNonEmpty([details.route, details.street_number], " "),
      details.address_extra,
      joinNonEmpty([details.postal_code, details.municipality], " "),
    ],
    ", ",
  );

/**
 * Líneas para mostrar la dirección:
 * 1. calle y número, extra (o `fallbackAddress` si no hay calle);
 * 2. barrio, distrito;
 * 3. código postal y ciudad, más la provincia entre paréntesis si difiere.
 */
export const buildDealershipAddressLines = (
  details: DealershipAddressDetails,
  fallbackAddress?: string | null,
): string[] => {
  const streetLine = clean(details.route)
    ? joinNonEmpty(
        [
          joinNonEmpty([details.route, details.street_number], " "),
          details.address_extra,
        ],
        ", ",
      )
    : clean(fallbackAddress);

  const sameArea =
    normalizeForComparison(details.neighborhood) ===
    normalizeForComparison(details.district);
  const areaLine = sameArea
    ? clean(details.neighborhood)
    : joinNonEmpty([details.neighborhood, details.district], ", ");

  const province = clean(details.province);
  const showProvince =
    province.length > 0 &&
    normalizeForComparison(province) !==
      normalizeForComparison(details.municipality);
  const cityLine = joinNonEmpty(
    [
      joinNonEmpty([details.postal_code, details.municipality], " "),
      showProvince ? `(${province})` : null,
    ],
    " ",
  );

  return [streetLine, areaLine, cityLine].filter((line) => line.length > 0);
};

/** Líneas a mostrar: las del backend si existen; si no, la dirección en una línea. */
export const getDealershipDisplayAddressLines = (dealership: {
  address?: string | null;
  address_details?: DealershipAddressDetailsResponse | null;
}): string[] => {
  const lines =
    dealership.address_details?.formatted_lines
      ?.map(clean)
      .filter((line) => line.length > 0) ?? [];

  if (lines.length > 0) {
    return lines;
  }

  const address = clean(dealership.address);
  return address ? [address] : [];
};

/** Faltan los datos mínimos (ciudad, provincia y código postal). */
export const isDealershipAddressIncomplete = (
  details: DealershipAddressDetails | null | undefined,
): boolean =>
  !details ||
  !clean(details.municipality) ||
  !clean(details.province) ||
  !clean(details.postal_code);

/** Acepta número o texto numérico (los decimales de Postgres llegan a veces como texto). */
export const toFiniteCoordinate = (value: unknown): number | null => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};
