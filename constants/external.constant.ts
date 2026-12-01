export const FRONTEND_URL = process.env.NEXT_PUBLIC_FRONTEND_URL;
export const API_URL = process.env.NEXT_PUBLIC_API_URL;
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;
/** Pixel de ChatGPT Ads (Ads Manager → Conversions). */
export const OPENAI_PIXEL_ID = process.env.NEXT_PUBLIC_OPENAI_PIXEL_ID;
/** Logs del SDK en consola; solo para validar eventos antes de activar campañas. */
export const OPENAI_PIXEL_DEBUG =
  process.env.NEXT_PUBLIC_OPENAI_PIXEL_DEBUG === "true";
/** CDN público de media (`https://media.wiauto.es`). Pathnames: `/{bucket}/{key}`. */
export const MEDIA_URL = process.env.NEXT_PUBLIC_MEDIA_URL;
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
export const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
export const GOOGLE_ANALYTICS_ID = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID;
export const GOOGLE_TAG_MANAGER_ID = process.env.NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID;
export const CLARITY_PROJECT_ID =
  process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID ?? "z2t34i1156";
/** Desactivado temporalmente: no cargar ni ejecutar el tag. */
export const CLARITY_EXECUTION_ENABLED = process.env.NEXT_PUBLIC_CLARITY_EXECUTION_ENABLED === "true";
export const ENVIRONMENT = process.env.NEXT_PUBLIC_ENVIRONMENT ?? "development";
export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";