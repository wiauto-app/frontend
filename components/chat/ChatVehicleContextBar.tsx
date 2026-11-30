import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { ChatVehicleThumb } from "@/components/chat/components/ChatVehicleThumb";
import {
  canOpenChatVehicleDetail,
  getChatVehicleStatusLabel,
} from "@/components/chat/utils/getChatVehicleStatusLabel";
import { formatEuros, formatKilometers } from "@/lib/format/number";
import type { ChatVehicleSummary } from "@/interfaces/chat.interface";

interface ChatVehicleContextBarProps {
  vehicle: ChatVehicleSummary;
}

/** Contexto del anuncio sobre el que trata la conversación. */
export const ChatVehicleContextBar = ({ vehicle }: ChatVehicleContextBarProps) => {
  const statusLabel = getChatVehicleStatusLabel(vehicle);
  const canOpenDetail = canOpenChatVehicleDetail(vehicle);
  const details = [
    vehicle.price !== null ? formatEuros(vehicle.price) : null,
    vehicle.mileage !== null ? formatKilometers(vehicle.mileage) : null,
  ].filter((value): value is string => Boolean(value));

  const content = (
    <>
      <ChatVehicleThumb vehicle={vehicle} size="md" muted={Boolean(statusLabel)} />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Conversación sobre
        </p>
        <p className="truncate text-sm font-semibold text-foreground">
          {vehicle.title}
        </p>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          {details.length > 0 ? (
            <span className="truncate tabular-nums">
              {details.map((detail, index) => (
                <span key={detail}>
                  {index > 0 ? <span aria-hidden> · </span> : null}
                  <span className={index === 0 ? "font-semibold text-foreground" : undefined}>
                    {detail}
                  </span>
                </span>
              ))}
            </span>
          ) : null}
          {statusLabel ? (
            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
              {statusLabel}
            </span>
          ) : null}
        </div>
      </div>
      {canOpenDetail ? (
        <span className="hidden shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors group-hover:bg-primary/10 sm:inline-flex">
          Ver anuncio
          <ArrowUpRight className="size-3.5" aria-hidden />
        </span>
      ) : null}
    </>
  );

  const containerClass =
    "group flex items-center gap-3 rounded-xl border bg-muted/40 p-2 pr-3";

  if (!canOpenDetail) {
    return <div className={containerClass}>{content}</div>;
  }

  return (
    <Link
      href={`/vehiculo/${vehicle.id}`}
      target="_blank"
      rel="noopener"
      className={`${containerClass} transition-colors hover:border-primary/30 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40`}
      aria-label={`Ver anuncio ${vehicle.title}`}
    >
      {content}
    </Link>
  );
};
