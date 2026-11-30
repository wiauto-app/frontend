import { test, expect, type Page } from "@playwright/test";

import { dismissCookies } from "../helpers/dismissCookies";
import { getE2eTestImagePaths } from "../helpers/testImages";
import { PublicarPage } from "./publicar-page";

const MOCK_VEHICLE_TYPE_ID = "550e8400-e29b-41d4-a716-446655440000";

/** Madrid: el formulario autolocaliza si el permiso de geolocalización está concedido. */
test.use({
  geolocation: { latitude: 40.4168, longitude: -3.7038 },
  permissions: ["geolocation"],
});

/** Envelope típico Nest + `PaginatedResult` que consume `vehicleTypesService.findAll`. */
async function mockVehicleTypes(page: Page) {
  await page.route("**/v1/vehicle-types**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue();
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        message: "OK",
        data: {
          data: [
            {
              id: MOCK_VEHICLE_TYPE_ID,
              name: "Turismo",
              slug: "turismo",
            },
          ],
          total: 1,
          page: 1,
          limit: 100,
        },
      }),
    });
  });
}

test.describe("Publicación rápida (/publicar)", () => {
  test("smoke (mock catálogo): carga el formulario con sus secciones", async ({
    page,
  }) => {
    await mockVehicleTypes(page);
    const publicar = new PublicarPage(page);

    await publicar.goto();
    await dismissCookies(page);

    await publicar.waitForForm();
    await expect(
      publicar.vehicleTypeGroup.getByRole("radio", { name: "Turismo" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByText("¿Qué vehículo vendes?", { exact: false }),
    ).toBeVisible();
    await expect(publicar.publishButton).toBeVisible();
  });

  test("flujo completo: publica con perfil personal y luego profesional", async ({
    page,
  }) => {
    test.setTimeout(900_000);

    await publishRealListing(page);

    const email = process.env.E2E_PRO_USER_EMAIL;
    const password = process.env.E2E_PRO_USER_PASSWORD;
    if (!email || !password) {
      test.info().annotations.push({
        type: "skip-pro",
        description:
          "Sin E2E_PRO_USER_EMAIL / E2E_PRO_USER_PASSWORD: solo se probó el perfil personal.",
      });
      return;
    }

    await new PublicarPage(page).logout();

    await page.goto("/iniciar-sesion?redirect=/publicar");
    await dismissCookies(page);
    await page.getByLabel("Email *").fill(email);
    await page.getByLabel("Contraseña *").fill(password);
    await page.getByRole("button", { name: "Iniciar Sesión" }).click();
    await page.waitForURL((url) => url.pathname === "/publicar", {
      timeout: 30_000,
    });

    await publishRealListing(page);
  });
});

/** Publica un anuncio real con fotos de `E2E_IMAGE_DIR` (JPG + HEIC) y lo elimina. */
async function publishRealListing(page: Page) {
  const imagePaths = getE2eTestImagePaths(3);
  const publicar = new PublicarPage(page);

  if (new URL(page.url()).pathname !== "/publicar") {
    await publicar.goto();
  }
  await dismissCookies(page);
  await publicar.waitForForm();

  await publicar.uploadImages(imagePaths);
  await publicar.selectFirstVehicleType();
  await publicar.selectFirstCatalogVehicle();
  await publicar.fillMileage(45_000);
  await publicar.useCurrentLocation();
  await publicar.fillPhone("983708845");
  await publicar.waitForImagesUploaded(imagePaths.length);
  await publicar.calculatePriceOrFallback(15_000);
  await publicar.generateDescription();
  await publicar.fillFinanceAndWarrantyIfPresent();
  // Re-asegura la ubicación justo antes de publicar (la del concesionario puede llegar tarde).
  await publicar.useCurrentLocation();

  await publicar.publishNow();
  const vehicleId = await publicar.expectPublishSuccess();
  await publicar.deleteListingFromMyAds(vehicleId);
}
