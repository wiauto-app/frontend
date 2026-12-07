import { expect, type Locator, type Page } from "@playwright/test";

import {
  selectFirstRadixOption,
  selectFirstSearchSelect,
} from "../helpers/selectFirstOption";

/**
 * Input dentro de un `Field` cuyo label coincide exactamente.
 * Necesario porque varios `ControllerInput` con `children` no ponen `id` en el control.
 */
const fieldControl = (page: Page, label: string): Locator =>
  page
    .locator('[data-slot="field"]')
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("input, textarea")
    .first();

/**
 * Page Object de `/publicar` (publicación rápida).
 *
 * El formulario es una sola página (un único paso) con secciones numeradas
 * dinámicamente según las secciones visibles. Sin rango premium:
 * 1 Fotos · 2 Tipo · 3 Matrícula · 4 Vehículo (marca/modelo/año/versión/km) ·
 * 5 Precio · 6 Ubicación · 7 Contacto · 8 Descripción → «Publicar anuncio ahora».
 * Con rango premium (suscripción o cuenta privilegiada), en la misma página:
 * 1 Fotos · 2 Tipo · 3 Matrícula · 4 Vehículo · 5 Combustible, carrocería y
 * ficha técnica · 6 Precio · 7 Color/categoría/DGT · 8 Equipamiento ·
 * 9 Garantía y financiación · 10 Ubicación · 11 Contacto · 12 Descripción.
 */
export class PublicarPage {
  readonly page: Page;
  readonly photosHeading: Locator;
  readonly publishButton: Locator;
  readonly fileInput: Locator;
  readonly gallery: Locator;
  readonly galleryTiles: Locator;
  readonly vehicleTypeGroup: Locator;
  readonly mileageInput: Locator;
  readonly priceInput: Locator;
  readonly descriptionTextarea: Locator;
  readonly phoneInput: Locator;
  readonly useCurrentLocationButton: Locator;
  readonly calculatePriceButton: Locator;
  readonly useRecommendedPriceButton: Locator;
  readonly generateDescriptionButton: Locator;
  readonly successHeading: Locator;
  readonly errorToast: Locator;

  constructor(page: Page) {
    this.page = page;
    this.photosHeading = page.getByText("Sube las fotografías del vehículo");
    this.publishButton = page.locator('[data-quick-vehicle-submit="true"]');
    this.fileInput = page.locator('input[type="file"]').first();
    this.gallery = page.getByRole("list", {
      name: "Galería de imágenes del vehículo",
    });
    // Los tiles confirmados son <li role="button"> (dnd-kit): contar por elemento.
    this.galleryTiles = this.gallery.locator(":scope > li");
    this.vehicleTypeGroup = page.getByRole("radiogroup", {
      name: "Tipo de vehículo",
    });
    this.mileageInput = fieldControl(page, "Kilometraje");
    this.priceInput = page.getByLabel("Precio en euros");
    this.descriptionTextarea = page.locator("#quick-description");
    this.phoneInput = page.getByLabel("Número de teléfono");
    this.useCurrentLocationButton = page.getByRole("button", {
      name: "Usar mi ubicación actual",
    });
    this.calculatePriceButton = page.getByRole("button", {
      name: "Calcular precio justo del vehículo",
    });
    this.useRecommendedPriceButton = page.getByRole("button", {
      name: "Usar precio recomendado en el formulario",
    });
    this.generateDescriptionButton = page.getByRole("button", {
      name: "Generar descripción del vehículo con IA",
    });
    this.successHeading = page.getByRole("heading", {
      name: "¡Anuncio publicado!",
    });
    this.errorToast = page.locator('[data-sonner-toast][data-type="error"]');
  }

  async goto() {
    await this.page.goto("/publicar");
  }

  async waitForForm() {
    await expect(this.photosHeading).toBeVisible({ timeout: 30_000 });
  }

  async uploadImages(paths: string[]) {
    await expect(this.fileInput).toBeAttached({ timeout: 15_000 });
    await this.fileInput.setInputFiles(paths);
  }

  /** Espera a que todas las fotos estén confirmadas, sin subidas en curso ni errores. */
  async waitForImagesUploaded(count: number, timeout = 240_000) {
    const failedTiles = this.gallery.locator(
      ':scope > li[aria-label^="Error al subir"]',
    );

    await expect
      .poll(
        async () => {
          if ((await failedTiles.count()) > 0) return "failed";
          const busy = await this.gallery.locator('[aria-busy="true"]').count();
          const total = await this.galleryTiles.count();
          return busy === 0 && total === count ? "done" : "pending";
        },
        { timeout, intervals: [1_000] },
      )
      .not.toBe("pending");

    const failedNames = await failedTiles.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("aria-label")),
    );
    expect(failedNames, "Fotos con error de subida").toEqual([]);
    await expect(this.galleryTiles).toHaveCount(count);
  }

  /** Primer tipo del catálogo (p. ej. «Coche») sin hardcodear el nombre. */
  async selectFirstVehicleType() {
    const firstType = this.vehicleTypeGroup.getByRole("radio").first();
    await expect(firstType).toBeVisible({ timeout: 30_000 });
    await firstType.click();
    await expect(firstType).toHaveAttribute("aria-checked", "true");
  }

  /** Marca → Modelo → Año → Versión, siempre la primera opción disponible. */
  async selectFirstCatalogVehicle() {
    await this.page
      .getByText("¿Qué vehículo vendes?", { exact: false })
      .scrollIntoViewIfNeeded();

    for (const label of ["Marca", "Modelo", "Año", "Versión"]) {
      await selectFirstSearchSelect(this.page, label);
    }
  }

  async fillMileage(mileage: number) {
    await this.mileageInput.scrollIntoViewIfNeeded();
    await this.mileageInput.fill(String(mileage));
  }

  /** Usa la geolocalización del contexto (ver `test.use({ geolocation })`). */
  /**
   * Fija la ubicación: primero «Mi ubicación» (geolocalización del contexto, ver
   * `test.use({ geolocation })`); si falla (pasa tras logout/login en el mismo contexto),
   * busca «Madrid» en el autocompletado de Google Places y elige la primera sugerencia.
   */
  async useCurrentLocation() {
    // Sin coordenadas, el mapa muestra esta pista; desaparece al fijar la ubicación.
    const missingLocationHint = this.page.getByText(
      "Busca la ubicación, pulsa «Mi ubicación» o haz clic en el mapa.",
    );
    if ((await missingLocationHint.count()) === 0) return;

    await this.useCurrentLocationButton.scrollIntoViewIfNeeded();
    if (await this.useCurrentLocationButton.isEnabled()) {
      await this.useCurrentLocationButton.click();
    }
    const located = await missingLocationHint
      .waitFor({ state: "detached", timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    if (located) return;

    // Fallback: buscador (Google Places Autocomplete clásico) → primera sugerencia.
    const search = this.page.getByLabel("Código postal o ciudad");
    await expect(async () => {
      await search.fill("");
      await search.pressSequentially("Madrid", { delay: 50 });
      await expect(this.page.locator(".pac-container .pac-item").first()).toBeVisible({
        timeout: 5_000,
      });
      await search.press("ArrowDown");
      await search.press("Enter");
      await expect(missingLocationHint).toHaveCount(0, { timeout: 5_000 });
    }).toPass({ timeout: 45_000 });
  }

  async fillPhone(nationalNumber: string) {
    await this.phoneInput.scrollIntoViewIfNeeded();
    await this.phoneInput.fill(nationalNumber);
  }

  async fillPrice(price: number) {
    await this.priceInput.scrollIntoViewIfNeeded();
    await this.priceInput.fill(String(price));
  }

  /**
   * Calcula precio con IA; si aparece «Usar precio recomendado» lo aplica.
   * Si la IA no responde, rellena el fallback.
   */
  async calculatePriceOrFallback(fallbackPrice = 15_000) {
    await this.calculatePriceButton.scrollIntoViewIfNeeded();

    const canCalculate = await this.calculatePriceButton
      .isEnabled({ timeout: 30_000 })
      .catch(() => false);

    if (canCalculate) {
      await this.calculatePriceButton.click();
      const appeared = await this.useRecommendedPriceButton
        .waitFor({ state: "visible", timeout: 90_000 })
        .then(() => true)
        .catch(() => false);

      if (appeared) {
        await this.useRecommendedPriceButton.click();
        await expect(this.priceInput).not.toHaveValue("");
        return;
      }
    }

    await this.fillPrice(fallbackPrice);
  }

  async generateDescription() {
    await this.generateDescriptionButton.scrollIntoViewIfNeeded();
    await expect(this.generateDescriptionButton).toBeEnabled({
      timeout: 60_000,
    });
    await this.generateDescriptionButton.click();

    await expect
      .poll(
        async () => {
          const value = await this.descriptionTextarea.inputValue();
          return value.trim().length > 0;
        },
        {
          timeout: 120_000,
          message:
            "La descripción generada por IA quedó vacía (¿error o rate limit?).",
        },
      )
      .toBe(true);

    const description = await this.descriptionTextarea.inputValue();
    if (description.length > 1000) {
      await this.descriptionTextarea.fill(description.slice(0, 1000));
    }
  }

  /** Sección solo con rango premium (misma página): plan, precio financiado y garantía. */
  async fillFinanceAndWarrantyIfPresent(financePrice = 14_000) {
    const financeSection = this.page
      .locator("section")
      .filter({
        has: this.page.getByText("Garantía y financiación", { exact: true }),
      })
      .last();
    const hasFinanceSection = await financeSection
      .isVisible()
      .catch(() => false);
    if (!hasFinanceSection) return false;

    await financeSection.scrollIntoViewIfNeeded();

    const firstPlan = financeSection.locator("button[aria-pressed]").first();
    await expect(firstPlan).toBeVisible({ timeout: 30_000 });
    await firstPlan.click();

    const financeInput = fieldControl(this.page, "Precio de financiación (€)");
    await financeInput.scrollIntoViewIfNeeded();
    await financeInput.fill(String(financePrice));

    await selectFirstRadixOption(this.page, "Garantía (opcional)");
    return true;
  }

  async publishNow() {
    await this.publishButton.scrollIntoViewIfNeeded();
    await expect(this.publishButton).toHaveText(/Publicar anuncio ahora/, {
      timeout: 60_000,
    });
    await expect(this.publishButton).toBeEnabled({ timeout: 30_000 });
    await this.publishButton.click();
  }

  async expectPublishSuccess(): Promise<string> {
    await expect
      .poll(
        async () => {
          if (/\/publicar\/exito/.test(this.page.url())) return "ok";
          if ((await this.errorToast.count()) > 0) return "error";
          return "";
        },
        { timeout: 120_000 },
      )
      .not.toBe("");

    if (!/\/publicar\/exito/.test(this.page.url())) {
      const message = (await this.errorToast.first().innerText()).trim();
      throw new Error(
        `La publicación se quedó en ${this.page.url()}: ${message}`,
      );
    }

    await expect(this.successHeading).toBeVisible({ timeout: 30_000 });

    const vehicleId = new URL(this.page.url()).searchParams.get("id");
    expect(vehicleId, "La URL de éxito debe incluir el id del anuncio").toBeTruthy();
    return vehicleId!;
  }

  async logout() {
    await this.page
      .getByRole("button", { name: "Abrir menú de usuario" })
      .click();
    await this.page.getByRole("menuitem", { name: "Cerrar sesión" }).click();
    await expect(this.page.getByRole("link", { name: /Ingresar|Iniciar sesión/ })).toBeVisible({
      timeout: 30_000,
    });
  }

  /** Mis anuncios → ⋮ del anuncio recién creado → Eliminar. */
  async deleteListingFromMyAds(vehicleId: string) {
    await this.page.goto("/usuario/mis-anuncios");

    const vehicleLink = this.page
      .locator(`a[href="/vehiculo/${vehicleId}"]`)
      .first();
    await expect(vehicleLink).toBeVisible({ timeout: 30_000 });

    const moreActions = this.page.getByRole("button", {
      name: "Más acciones del anuncio",
    });
    // Contenedor más interno que tiene el enlace del anuncio y su menú de acciones.
    const row = this.page
      .locator("div")
      .filter({ has: this.page.locator(`a[href="/vehiculo/${vehicleId}"]`) })
      .filter({ has: moreActions })
      .last();

    await row.getByRole("button", { name: "Más acciones del anuncio" }).click();
    await this.page.getByRole("menuitem", { name: "Eliminar", exact: true }).click();

    const dialog = this.page.getByRole("alertdialog");
    await expect(dialog.getByText("Eliminar anuncio")).toBeVisible();
    await dialog.getByRole("button", { name: "Eliminar", exact: true }).click();

    await expect(this.page.getByText("Anuncio eliminado correctamente")).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      this.page.locator(`a[href="/vehiculo/${vehicleId}"]`),
    ).toHaveCount(0, { timeout: 30_000 });
  }
}
