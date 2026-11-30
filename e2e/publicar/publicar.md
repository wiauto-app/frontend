# E2E — Publicación rápida (`/publicar`)

## Cómo se debe hacer

1. **Auth setup (una vez por run):** `e2e/auth.setup.ts` inicia sesión y guarda cookies en `playwright/.auth/user.json`.
2. **Smoke estable (CI / pre-merge):** mock de `vehicle-types` + Page Object; no publica en BD.
3. **Flujo completo (pre-release / local):** sin mocks de create/IA/upload; elige el primer tipo real, sube fotos, catálogo, IA y publica hasta `/publicar/exito`.
4. **Unitario diario:** `pnpm test:quick-publish` (schema + payload). No sustituye E2E.

`/publicar` está en `PRIVATE_PATHS` (`proxy.ts`): sin cookies de sesión redirige a `/iniciar-sesion`.

## Credenciales e imágenes

Copia `.env.e2e.example` → `.env.e2e` (gitignored) y define:

```bash
E2E_USER_EMAIL=...
E2E_USER_PASSWORD=...
# Opcional: segunda cuenta con suscripción (paso garantía/financiación)
E2E_PRO_USER_EMAIL=...
E2E_PRO_USER_PASSWORD=...
E2E_IMAGE_DIR=/Users/irvinpincay/Downloads/tucson
```

`E2E_IMAGE_DIR` contiene fotos reales mezcladas (JPG + HEIC de iPhone). Los tests eligen
imágenes alternando formato, así que cada run cubre HEIC (regresión
`input buffer is not a HEIC image`). Si no se define, se usa la carpeta `tucson`.

No commits de contraseñas. `playwright/.auth/` también está ignorado.

## Cómo ejecutarlo (manual, en desarrollo)

Backend (`dev.yml`) y Next en marcha contra la BD de desarrollo; luego:

```bash
pnpm exec playwright install chromium   # solo la primera vez
pnpm test:e2e:publicar                  # imágenes + publicar
pnpm test:e2e -- e2e/imagenes           # solo subida de imágenes
```

## Specs

| Spec | Qué valida |
| --- | --- |
| `e2e/imagenes/subida-imagenes.spec.ts` | Sube 8 fotos (JPG + HEIC); todas confirman (2xx), sin tiles en error y con vista previa decodificable. `E2E_UPLOAD_COUNT` cambia el nº. |
| `e2e/publicar/publicar.spec.ts` (smoke) | Formulario de una página carga con secciones (catálogo mockeado). |
| `e2e/publicar/publicar.spec.ts` (flujo completo) | Fotos → tipo → marca/modelo/año/versión → km → ubicación → teléfono → precio IA → descripción IA → publicar → `/publicar/exito` → borra el anuncio en «Mis anuncios». Repite con la cuenta pro si hay credenciales. |

## Archivos

| Archivo | Rol |
| --- | --- |
| `e2e/auth.setup.ts` | Login + `storageState` |
| `e2e/helpers/dismissCookies.ts` | Cierra aviso de cookies |
| `e2e/helpers/selectFirstOption.ts` | Primera opción visible de cmdk / Select |
| `e2e/helpers/testImages.ts` | Resuelve `E2E_IMAGE_DIR` y mezcla formatos |
| `publicar-page.ts` | Page Object |
| `playwright.config.ts` | Config + webServer + setup |
