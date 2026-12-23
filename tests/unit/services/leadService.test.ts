import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/constants", () => ({
  API_URL: "http://localhost:3001/api",
}));

import { leadService } from "@/services/leadService";

const payload = { email: "ana@example.com", accepted_terms: true } as const;

describe("leadService.createCall", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal("fetch", vi.fn());
  });

  it("envía el lead con keepalive y credenciales", async () => {
    const data = { lead: { id: "lead-1" }, chat_id: null };
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, data }), { status: 201 }),
    );

    const response = await leadService.createCall("veh-1", payload);

    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("http://localhost:3001/api/v1/vehicles/veh-1/leads/call");
    expect(init).toMatchObject({
      method: "POST",
      keepalive: true,
      credentials: "include",
    });
    expect(JSON.parse(String(init?.body))).toEqual(payload);
    expect(new Headers(init?.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(response).toMatchObject({ ok: true, status: 201, data });
  });

  it("no refresca ni cierra la sesión ante un 401", async () => {
    vi.stubGlobal("window", { location: { pathname: "/vehiculo/veh-1" } });
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({}), { status: 401 }),
    );

    const response = await leadService.createCall("veh-1", payload);

    expect(response.ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
