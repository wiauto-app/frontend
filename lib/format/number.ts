/**
 * Formato numérico único de la app (es-ES).
 *
 * Por defecto es-ES no agrupa números de 4 cifras (`9500 €` frente a
 * `15.000 €`, regla CLDR `minimumGroupingDigits: 2`). Forzamos
 * `useGrouping: "always"` para que todos los importes y kilómetros se vean
 * igual. Usa SIEMPRE estos helpers en vez de `new Intl.NumberFormat("es-ES")`
 * o `toLocaleString("es-ES")`.
 */
export const NUMBER_LOCALE = "es-ES";

export const createNumberFormatter = (
  options: Intl.NumberFormatOptions = {},
): Intl.NumberFormat =>
  new Intl.NumberFormat(NUMBER_LOCALE, { ...options, useGrouping: "always" });

export const formatNumber = (
  value: number,
  options?: Intl.NumberFormatOptions,
): string => createNumberFormatter(options).format(value);

/** Importe en euros, sin decimales salvo que se indique lo contrario. */
export const formatEuros = (
  value: number,
  options?: Intl.NumberFormatOptions,
): string =>
  formatNumber(value, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
    ...options,
  });

export const formatKilometers = (mileage: number): string =>
  `${formatNumber(mileage)} km`;
