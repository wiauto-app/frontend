import type { ChatVehicleSummary } from "@/interfaces/chat.interface";

/** Etiqueta de disponibilidad del anuncio; `null` si está publicado y activo. */
export const getChatVehicleStatusLabel = (
  vehicle: Pick<ChatVehicleSummary, "status" | "is_deleted">,
): string | null => {
  if (vehicle.status === "sold") return "Vendido";
  if (vehicle.is_deleted || vehicle.status !== "active") return "No disponible";
  return null;
};

/** El detalle público solo existe para anuncios activos o vendidos no eliminados. */
export const canOpenChatVehicleDetail = (
  vehicle: Pick<ChatVehicleSummary, "status" | "is_deleted">,
): boolean =>
  !vehicle.is_deleted &&
  (vehicle.status === "active" || vehicle.status === "sold");
