/**
 * Capa única sobre `window.oaiq` (pixel de ChatGPT Ads).
 *
 * Reutiliza el `event_id` de Meta/dataLayer para que, si el backend envía
 * los mismos eventos por la Conversions API de OpenAI, se deduplique
 * (clave: pixel + evento o `custom_event_name` + `event_id`).
 */

import { readStoredConsent } from "@/lib/analytics/consent";

/** Nombres de eventos personalizados registrados en Ads Manager. */
export const OPENAI_CUSTOM_EVENT = {
  PUBLISH_STARTED: "vehicle_publish_started",
  PUBLISHED: "vehicle_published",
} as const;

type OpenAiCustomEvent =
  (typeof OPENAI_CUSTOM_EVENT)[keyof typeof OPENAI_CUSTOM_EVENT];

const canSend = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.oaiq === "function" &&
  readStoredConsent()?.marketing === true;

/** Alta de cuenta completada (email u OAuth). */
export const trackOpenAiRegistration = (eventId: string): void => {
  if (!canSend()) {
    return;
  }
  window.oaiq?.(
    "measure",
    "registration_completed",
    { type: "customer_action" },
    { event_id: eventId },
  );
};

export const trackOpenAiCustomEvent = (
  name: OpenAiCustomEvent,
  eventId: string,
): void => {
  if (!canSend()) {
    return;
  }
  window.oaiq?.(
    "measure",
    "custom",
    { type: "custom" },
    { event_id: eventId, custom_event_name: name },
  );
};
