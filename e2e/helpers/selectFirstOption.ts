import { expect, type Locator, type Page } from "@playwright/test";

/** Contenedor `Field` cuyo label coincide exactamente con el texto dado. */
const fieldByLabel = (page: Page, label: string): Locator =>
  page
    .locator('[data-slot="field"]')
    .filter({ has: page.getByText(label, { exact: true }) })
    .first();

/**
 * Abre un selector de catálogo (Marca / Modelo / Año / Versión) y elige la primera opción.
 */
export const selectFirstSearchSelect = async (
  page: Page,
  label: string,
): Promise<void> => {
  const field = fieldByLabel(page, label);
  const trigger = field.getByRole("combobox");

  await expect(trigger).toBeEnabled({ timeout: 30_000 });
  await trigger.click();

  const searching = page.getByText("Buscando...");
  if (await searching.isVisible().catch(() => false)) {
    await expect(searching).toBeHidden({ timeout: 60_000 });
  }

  // cmdk (Marca/Modelo) o Select de Base UI (Año/Versión): ambos exponen role="option".
  const option = page
    .locator(
      '[cmdk-item]:not([data-disabled="true"]), [role="option"]:not([aria-disabled="true"])',
    )
    // Otros Select de Base UI dejan sus opciones montadas pero ocultas.
    .filter({ visible: true })
    .first();
  await expect(option).toBeVisible({ timeout: 60_000 });
  await option.click();

  // Esperar a que el popup cierre (incluida la animación): si no, el siguiente selector
  // puede tomar una opción del listbox anterior que aún está saliendo.
  await expect(trigger).not.toHaveAttribute("aria-expanded", "true", {
    timeout: 10_000,
  });
  await expect(
    page.getByRole("listbox").filter({ visible: true }),
  ).toHaveCount(0, { timeout: 10_000 });
};

/**
 * Abre un Select Radix/Base UI (Versión, Transmisión, Tracción) y elige la primera opción.
 */
export const selectFirstRadixOption = async (
  page: Page,
  label: string,
): Promise<void> => {
  const field = fieldByLabel(page, label);
  const trigger = field.locator('[data-slot="select-trigger"]');

  await expect(trigger).toBeEnabled({ timeout: 60_000 });
  await trigger.click();

  const option = page.locator('[data-slot="select-item"]').first();
  await expect(option).toBeVisible({ timeout: 60_000 });
  await option.click();
};
