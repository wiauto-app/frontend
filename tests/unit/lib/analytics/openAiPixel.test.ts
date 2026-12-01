// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CONSENT_COOKIE_NAME, CONSENT_VERSION } from "@/lib/analytics/consent";
import { resetPublishFunnel, track } from "@/lib/analytics/funnel";

const setMarketingConsent = (marketing: boolean) => {
  document.cookie = `${CONSENT_COOKIE_NAME}=${encodeURIComponent(
    JSON.stringify({
      analytics: true,
      marketing,
      version: CONSENT_VERSION,
      decidedAt: new Date().toISOString(),
    }),
  )}; Path=/`;
};

describe("ChatGPT Ads pixel en el embudo", () => {
  let oaiq: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    oaiq = vi.fn();
    window.oaiq = oaiq;
    window.dataLayer = [];
    sessionStorage.clear();
    resetPublishFunnel();
  });

  afterEach(() => {
    delete window.oaiq;
    document.cookie = `${CONSENT_COOKIE_NAME}=; Max-Age=0; Path=/`;
  });

  it("envía registration_completed solo para usuarios nuevos", () => {
    setMarketingConsent(true);

    track("sign_up", { method: "email", new_user: true }, "reg-1");
    track("sign_up", { method: "email", new_user: false }, "reg-2");

    expect(oaiq).toHaveBeenCalledTimes(1);
    expect(oaiq).toHaveBeenCalledWith(
      "measure",
      "registration_completed",
      { type: "customer_action" },
      { event_id: "reg-1" },
    );
  });

  it("envía inicio una vez por sesión y publicación completada", () => {
    setMarketingConsent(true);

    track("publicar_inicio", { entry: "organic" }, "ini-1");
    track("publicar_inicio", { entry: "organic" }, "ini-2");
    track("anuncio_publicado", { listing_id: "v1", price: 9000 }, "pub-1");

    expect(oaiq).toHaveBeenCalledTimes(2);
    expect(oaiq).toHaveBeenNthCalledWith(
      1,
      "measure",
      "custom",
      { type: "custom" },
      { event_id: "ini-1", custom_event_name: "vehicle_publish_started" },
    );
    expect(oaiq).toHaveBeenNthCalledWith(
      2,
      "measure",
      "custom",
      { type: "custom" },
      { event_id: "pub-1", custom_event_name: "vehicle_published" },
    );
  });

  it("no envía nada sin consentimiento de marketing", () => {
    setMarketingConsent(false);

    track("sign_up", { method: "email", new_user: true });
    track("anuncio_publicado", { listing_id: "v1" });

    expect(oaiq).not.toHaveBeenCalled();
  });
});
