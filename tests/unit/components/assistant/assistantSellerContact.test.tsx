// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const { createCallMock, openPhoneDialerMock } = vi.hoisted(() => ({
  createCallMock: vi.fn(),
  openPhoneDialerMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/chat/openVehicleContactChat", () => ({
  openVehicleContactChat: vi.fn(),
}));
vi.mock("@/app/contexts/auth/useUser", () => ({
  useUser: () => ({ user: undefined }),
}));
vi.mock("@/services/leadService", () => ({
  leadService: { createCall: createCallMock },
}));
vi.mock("@/lib/phone/openPhoneDialer", () => ({
  openPhoneDialer: openPhoneDialerMock,
}));
vi.mock("@/lib/analytics/events", () => ({ trackLead: vi.fn() }));

import { AssistantSellerContact } from "@/components/assistant/assistantSellerContact";

afterEach(cleanup);

it("pide los datos antes de llamar en lugar de enlazar al teléfono", async () => {
  createCallMock.mockResolvedValue({ ok: true });
  render(
    <AssistantSellerContact
      output={{
        channels: [
          {
            type: "phone",
            label: "Teléfono",
            value: "+34600111222",
            href: "tel:+34600111222",
          },
        ],
        suggested_message: "Hola",
        recommended_questions: [],
        vehicle_summary: {
          id: "veh-1",
          title: "Seat Ibiza",
          price: 9000,
          mileage: 50000,
          year: 2020,
        },
      }}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Teléfono" }));
  const email = await screen.findByRole("textbox", { name: /^Email/ });
  expect(document.documentElement.outerHTML).not.toContain("600111222");

  fireEvent.change(email, { target: { value: "luis@example.com" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Llamar" }));

  expect(createCallMock).toHaveBeenCalledExactlyOnceWith("veh-1", {
    email: "luis@example.com",
    accepted_terms: true,
  });
  expect(openPhoneDialerMock).toHaveBeenCalledExactlyOnceWith(
    "tel:+34600111222",
  );
});
