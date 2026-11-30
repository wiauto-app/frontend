import { test, expect, type Response } from "@playwright/test";

import { dismissCookies } from "../helpers/dismissCookies";
import {
  getE2eTestImagePaths,
  imageFormatsOf,
  listE2eTestImages,
} from "../helpers/testImages";
import { PublicarPage } from "../publicar/publicar-page";

/** Nº de fotos por run (mezcla de formatos). Sobrescribible con E2E_UPLOAD_COUNT. */
const UPLOAD_COUNT = Number(process.env.E2E_UPLOAD_COUNT ?? 8);

const isConfirmResponse = (response: Response) =>
  /\/v1\/vehicle-images\/temp-upload\/[^/]+\/confirm/.test(response.url()) &&
  response.request().method() !== "OPTIONS";

test.describe("Subida de imágenes (/publicar)", () => {
  test("sube JPG y HEIC reales: todas confirman y muestran vista previa", async ({
    page,
  }) => {
    test.setTimeout(300_000);

    const available = listE2eTestImages().length;
    const imagePaths = getE2eTestImagePaths(Math.min(UPLOAD_COUNT, available));
    const formats = imageFormatsOf(imagePaths);

    // El objetivo del test es cubrir HEIC (regresión "input buffer is not a HEIC image").
    expect(formats, "La selección debe incluir HEIC y JPG").toEqual(
      expect.arrayContaining([".heic", ".jpg"]),
    );

    const confirmResponses: Response[] = [];
    page.on("response", (response) => {
      if (isConfirmResponse(response)) confirmResponses.push(response);
    });

    const publicar = new PublicarPage(page);
    await publicar.goto();
    await dismissCookies(page);

    await expect(
      page.getByText("Sube las fotografías del vehículo"),
    ).toBeVisible({ timeout: 30_000 });

    await publicar.uploadImages(imagePaths);

    // Si el plan limita fotos, el formulario recorta y lo avisa con un toast.
    const limitToast = page.getByText(
      /Solo se agregarán (\d+) imágenes|máximo de (\d+) imágenes/,
    );
    const limitText = await limitToast
      .first()
      .textContent({ timeout: 3_000 })
      .catch(() => null);
    const limitMatch = limitText?.match(/(\d+)/);
    const expectedCount = limitMatch
      ? Math.min(Number(limitMatch[1]), imagePaths.length)
      : imagePaths.length;

    const gallery = page.getByRole("list", {
      name: "Galería de imágenes del vehículo",
    });

    // Los tiles confirmados son <li role="button"> (dnd-kit): contar por elemento, no por rol.
    const tiles = gallery.locator(":scope > li");
    // Ningún tile debe quedar en error.
    const failedTiles = gallery.locator(':scope > li[aria-label^="Error al subir"]');

    await expect
      .poll(
        async () => {
          if ((await failedTiles.count()) > 0) return "failed";
          const busy = await gallery.locator('[aria-busy="true"]').count();
          const total = await tiles.count();
          return busy === 0 && total === expectedCount ? "done" : "pending";
        },
        { timeout: 240_000, intervals: [1_000] },
      )
      .not.toBe("pending");

    const failedNames = await failedTiles.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("aria-label")),
    );
    expect(failedNames, "Fotos con error de subida").toEqual([]);

    await expect(tiles).toHaveCount(expectedCount);

    // Cada confirm del backend (donde se genera la preview HEIC→WebP) debe ser 2xx.
    expect(confirmResponses.length).toBeGreaterThanOrEqual(expectedCount);
    const badConfirms = confirmResponses
      .filter((response) => response.status() >= 400)
      .map((response) => `${response.status()} ${response.url()}`);
    expect(badConfirms, "Confirmaciones fallidas").toEqual([]);

    // Todas las vistas previas deben decodificar en el navegador (HEIC llega como WebP).
    const images = gallery.locator("img");
    await expect(images).toHaveCount(expectedCount);
    await expect
      .poll(
        () =>
          images.evaluateAll((nodes) =>
            (nodes as HTMLImageElement[]).filter(
              (img) => !img.complete || img.naturalWidth === 0,
            ).length,
          ),
        { timeout: 60_000, message: "Hay vistas previas que no cargan" },
      )
      .toBe(0);

    await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  });
});
