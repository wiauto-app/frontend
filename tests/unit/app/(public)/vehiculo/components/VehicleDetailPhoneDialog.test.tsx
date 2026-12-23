// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { useUserMock, createCallMock, openPhoneDialerMock, trackLeadMock } =
  vi.hoisted(() => ({
    useUserMock: vi.fn(),
    createCallMock: vi.fn(),
    openPhoneDialerMock: vi.fn(),
    trackLeadMock: vi.fn(),
  }));

vi.mock("@/app/contexts/auth/useUser", () => ({ useUser: useUserMock }));
vi.mock("@/services/leadService", () => ({
  leadService: { createCall: createCallMock },
}));
vi.mock("@/lib/phone/openPhoneDialer", () => ({
  openPhoneDialer: openPhoneDialerMock,
}));
vi.mock("@/lib/analytics/events", () => ({ trackLead: trackLeadMock }));

import { VehicleDetailPhoneDialog } from "@/app/(public)/vehiculo/[id]/components/VehicleDetailPhoneDialog";

const USER = {
  id: "user-1",
  email: "ana@example.com",
  name: "Ana",
  last_name: "Pérez",
  phone_code: "+33",
  phone: "611222333",
};

const buildDialog = (open = true) => (
  <VehicleDetailPhoneDialog
    open={open}
    onOpenChange={vi.fn()}
    vehicleId="veh-1"
    phoneCode="+34"
    phone="600111222"
  />
);

const getInput = (name: RegExp): HTMLInputElement =>
  screen.getByRole<HTMLInputElement>("textbox", { name });
const emailInput = () => getInput(/^Email/);
const nameInput = () => getInput(/^Nombre/);
const phoneInput = () => getInput(/^Número de teléfono/);
const termsInput = () => screen.getByRole("checkbox");

const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } });

const submit = () => {
  const form = emailInput().closest("form");
  if (!form) {
    throw new Error("No se encontró el formulario");
  }
  fireEvent.submit(form);
};

const expectNumberHidden = () => {
  expect(document.documentElement.outerHTML.replace(/\s/g, "")).not.toContain(
    "600111222",
  );
};

const callLink = () =>
  screen.findByRole("link", { name: "Llamar al +34 600111222" });

describe("VehicleDetailPhoneDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUserMock.mockReturnValue({ user: undefined });
    createCallMock.mockResolvedValue({ ok: true, status: 201 });
  });

  afterEach(cleanup);

  it("no expone el número hasta enviar y abre el marcador en el mismo evento", async () => {
    // Petición que nunca termina: la llamada no debe esperarla.
    createCallMock.mockReturnValue(new Promise(() => undefined));
    render(buildDialog());
    expectNumberHidden();

    type(emailInput(), "luis@example.com");
    fireEvent.click(termsInput());
    submit();

    // Comprobado sin ningún `await` tras el submit.
    expect(openPhoneDialerMock).toHaveBeenCalledExactlyOnceWith(
      "tel:+34600111222",
    );
    // Sin nombre y con el prefijo por defecto pero sin número.
    expect(createCallMock).toHaveBeenCalledExactlyOnceWith("veh-1", {
      email: "luis@example.com",
      accepted_terms: true,
    });
    expect((await callLink()).getAttribute("href")).toBe("tel:+34600111222");
  });

  it("envía nombre y teléfono cuando se indican", () => {
    render(buildDialog());
    type(emailInput(), "luis@example.com");
    type(nameInput(), "Luis");
    type(phoneInput(), "699 888 777");
    fireEvent.click(termsInput());
    submit();

    expect(createCallMock).toHaveBeenCalledWith("veh-1", {
      email: "luis@example.com",
      name: "Luis",
      phone: "699888777",
      phone_code: "+34",
      accepted_terms: true,
    });
  });

  it("rellena los datos de la sesión y bloquea email y nombre", () => {
    useUserMock.mockReturnValue({ user: USER });
    render(buildDialog());

    expect(emailInput().value).toBe("ana@example.com");
    expect(emailInput().readOnly).toBe(true);
    expect(nameInput().value).toBe("Ana Pérez");
    expect(nameInput().readOnly).toBe(true);
    expect(phoneInput().value).toBe("611222333");
    expect(phoneInput().readOnly).toBe(false);

    fireEvent.click(termsInput());
    submit();
    expect(createCallMock).toHaveBeenCalledWith("veh-1", {
      email: "ana@example.com",
      name: "Ana Pérez",
      phone: "611222333",
      phone_code: "+33",
      accepted_terms: true,
    });
  });

  it("si la sesión llega tarde rellena solo lo que no se ha escrito", () => {
    const { rerender } = render(buildDialog());
    type(emailInput(), "otro@example.com");
    type(phoneInput(), "699888777");

    useUserMock.mockReturnValue({ user: USER });
    rerender(buildDialog());

    expect(emailInput().value).toBe("otro@example.com");
    expect(emailInput().readOnly).toBe(false);
    expect(phoneInput().value).toBe("699888777");
    expect(nameInput().value).toBe("Ana Pérez");
  });

  it("no vuelve a rellenar un teléfono borrado a propósito", () => {
    useUserMock.mockReturnValue({ user: USER });
    const { rerender } = render(buildDialog());
    type(phoneInput(), "");

    useUserMock.mockReturnValue({ user: { ...USER, phone: "622333444" } });
    rerender(buildDialog());

    expect(phoneInput().value).toBe("");
  });

  it("con email inválido muestra el error, lo enfoca y no llama", async () => {
    render(buildDialog());
    type(emailInput(), "luis@");
    fireEvent.click(termsInput());
    termsInput().focus();
    submit();

    const error = await screen.findByText("El correo electrónico no es válido");
    expect(emailInput().getAttribute("aria-describedby")).toBe(error.id);
    await waitFor(() => expect(document.activeElement).toBe(emailInput()));
    expect(createCallMock).not.toHaveBeenCalled();
    expect(openPhoneDialerMock).not.toHaveBeenCalled();
    expectNumberHidden();

    type(emailInput(), "luis@example.com");
    await waitFor(() =>
      expect(
        screen.queryByText("El correo electrónico no es válido"),
      ).toBeNull(),
    );
  });

  it("exige aceptar las condiciones y enfoca la casilla", async () => {
    render(buildDialog());
    // El diálogo coloca el foco inicial de forma diferida.
    await waitFor(() => expect(document.activeElement).toBe(emailInput()));
    type(emailInput(), "luis@example.com");
    submit();

    await screen.findByText("Debes aceptar los términos y condiciones");
    await waitFor(() => expect(document.activeElement).toBe(termsInput()));
    expect(createCallMock).not.toHaveBeenCalled();
    expect(openPhoneDialerMock).not.toHaveBeenCalled();
  });

  it.each([
    ["error de red", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["respuesta de error", () => Promise.resolve({ ok: false, status: 500 })],
  ])("no bloquea la llamada con %s", async (_label, respond) => {
    createCallMock.mockImplementation(respond);
    render(buildDialog());
    type(emailInput(), "luis@example.com");
    fireEvent.click(termsInput());
    submit();

    expect(openPhoneDialerMock).toHaveBeenCalledTimes(1);
    expect((await screen.findByRole("status")).textContent).toContain(
      "No hemos podido enviar tus datos",
    );
    await callLink();
    expect(trackLeadMock).not.toHaveBeenCalled();
  });

  it("no envía dos veces con un doble submit", async () => {
    render(buildDialog());
    type(emailInput(), "luis@example.com");
    fireEvent.click(termsInput());

    const form = emailInput().closest("form")!;
    await act(async () => {
      // Dentro del mismo `act`: el segundo llega antes del re-render.
      const buildSubmit = () =>
        new Event("submit", { bubbles: true, cancelable: true });
      form.dispatchEvent(buildSubmit());
      form.dispatchEvent(buildSubmit());
    });

    expect(createCallMock).toHaveBeenCalledTimes(1);
    expect(openPhoneDialerMock).toHaveBeenCalledTimes(1);
    expect(trackLeadMock).toHaveBeenCalledTimes(1);
  });

  it("al reabrir va directo al número y no envía nada más", async () => {
    const { rerender } = render(buildDialog());
    type(emailInput(), "luis@example.com");
    fireEvent.click(termsInput());
    submit();
    await callLink();

    rerender(buildDialog(false));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    rerender(buildDialog());

    const link = await callLink();
    expect(screen.queryByRole("textbox")).toBeNull();
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    fireEvent.click(
      screen.getByRole("button", { name: "Copiar número de teléfono" }),
    );
    expect(createCallMock).toHaveBeenCalledTimes(1);
  });
});
