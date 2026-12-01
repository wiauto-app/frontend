import Link from "next/link";
import { ArrowUpRight, Store } from "lucide-react";

import { ChatVehicleThumb } from "@/components/chat/components/ChatVehicleThumb";
import {
  canOpenChatVehicleDetail,
  getChatVehicleStatusLabel,
} from "@/components/chat/utils/getChatVehicleStatusLabel";
import { buttonVariants } from "@/components/ui/button";
import { formatEuros, formatKilometers } from "@/lib/format/number";
import { cn } from "@/lib/utils";
import type { ChatVehicleSummary } from "@/interfaces/chat.interface";

interface ChatVehicleContextBarProps {
  vehicle: ChatVehicleSummary;
}

/** Contexto del anuncio de la conversación, con accesos al anuncio y al concesionario. */
export const ChatVehicleContextBar = ({ vehicle }: ChatVehicleContextBarProps) => {
  const statusLabel = getChatVehicleStatusLabel(vehicle);
  const canOpenDetail = canOpenChatVehicleDetail(vehicle);
  const dealership = vehicle.dealership ?? null;
  const vehicleHref = `/vehiculo/${vehicle.id}`;
  const details = [
    vehicle.price !== null ? formatEuros(vehicle.price) : null,
    vehicle.mileage !== null ? formatKilometers(vehicle.mileage) : null,
  ].filter((value): value is string => Boolean(value));

  const summary = (
    <>
      <ChatVehicleThumb vehicle={vehicle} size="md" muted={Boolean(statusLabel)} />
      <div className="min-w-0 flex-1">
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
        {dealership ? (
          <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <Store className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{dealership.name}</span>
          </p>
        ) : null}
      </div>
    </>
  );

  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-2 sm:flex-row sm:items-center sm:pr-3">
      {canOpenDetail ? (
        <Link
          href={vehicleHref}
          target="_blank"
          rel="noopener"
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          aria-label={`Ver anuncio ${vehicle.title}`}
        >
          {summary}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{summary}</div>
      )}

      {canOpenDetail || dealership ? (
        <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-stretch lg:flex-row lg:items-center">
          {canOpenDetail ? (
            <Link
              href={vehicleHref}
              target="_blank"
              rel="noopener"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "flex-1 justify-center text-primary hover:text-primary sm:flex-none",
              )}
            >
              Ver anuncio
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : null}
          {dealership ? (
            <Link
              href={`/concesionario/${dealership.slug}`}
              target="_blank"
              rel="noopener"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "flex-1 justify-center sm:flex-none",
              )}
              aria-label={`Ver concesionario ${dealership.name}`}
            >
              <Store className="size-3.5" aria-hidden />
              Ver concesionario
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
