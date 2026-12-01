import {
  OPENAI_PIXEL_DEBUG,
  OPENAI_PIXEL_ID,
} from "@/constants/external.constant";
import type { OpenAiPixelFunction } from "@/lib/analytics/window-globals";

const OPENAI_PIXEL_SCRIPT_ID = "openai-pixel-sdk";
const OPENAI_PIXEL_SRC = "https://bzrcdn.openai.com/sdk/oaiq.min.js";

let loadPromise: Promise<void> | null = null;
let isInitialized = false;

/**
 * Stub oficial de ChatGPT Ads: encola las llamadas en `oaiq.q` hasta que
 * `oaiq.min.js` las drena. Equivale al snippet de Ads Manager sin la
 * inyección del script, que aquí depende del consentimiento.
 *
 * @see https://developers.openai.com/ads/measurement-pixel
 */
export const installOpenAiPixelStub = (): void => {
  if (typeof window === "undefined" || window.oaiq) {
    return;
  }

  const oaiq = function openAiPixelStub(...args: unknown[]) {
    oaiq.q.push(args);
  } as OpenAiPixelFunction & { q: unknown[][] };
  oaiq.q = [];

  window.oaiq = oaiq;
};

/**
 * Descarga `oaiq.min.js` una sola vez e inicializa el pixel con el
 * consentimiento denegado. `applyConsent` lo concede después.
 */
export const ensureOpenAiPixelLoaded = (): Promise<void> => {
  if (!OPENAI_PIXEL_ID || typeof window === "undefined") {
    return Promise.resolve();
  }

  installOpenAiPixelStub();

  if (!isInitialized) {
    window.oaiq?.("consent", false);
    window.oaiq?.("init", {
      pixelId: OPENAI_PIXEL_ID,
      ...(OPENAI_PIXEL_DEBUG ? { debug: true } : {}),
    });
    isInitialized = true;
  }

  if (document.getElementById(OPENAI_PIXEL_SCRIPT_ID)) {
    return loadPromise ?? Promise.resolve();
  }

  if (!loadPromise) {
    loadPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.id = OPENAI_PIXEL_SCRIPT_ID;
      script.async = true;
      script.src = OPENAI_PIXEL_SRC;
      script.onload = () => resolve();
      script.onerror = () => {
        loadPromise = null;
        reject(new Error("No se pudo cargar el pixel de ChatGPT Ads"));
      };
      document.head.appendChild(script);
    });
  }

  return loadPromise;
};
