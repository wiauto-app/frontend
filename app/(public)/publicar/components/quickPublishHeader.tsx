"use client";
import { SectionHeading } from "@/components/home/SectionHeading";
import { useEntitlements } from "@/hooks/useEntitlements";
import { CarFront, Clock } from "lucide-react";
import Image from "next/image";

export const QuickPublishHeader = () => {
  const { isSubscribed } = useEntitlements();
  if (isSubscribed) {
    return null;
  }

  return (
    <div
      id="quick-publish-heading"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-linear-to-r from-primary/5 to-primary/10 p-4 lg:gap-4 "
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Image
          src="/publish-vehicle.png"
          alt="Publicar vehículo"
          width={75}
          height={75}
        />
        <div className="h-14 w-0.5 bg-primary/60 rounded-full"></div>
        <div className="flex min-w-0 flex-col">
          <h1 className="text-xl lg:text-3xl font-extrabold italic">
            Publica tu coche{" "}
            <span className="bg-yellow-300 rounded-xl p-1">Gratis</span>
          </h1>
          <div className="flex items-center gap-1 text-sm">
            {" "}
            <Clock className="size-4 text-primary" /> En menos de 1 minuto
          </div>

          {/* <SectionHeading
            descriptionClassName="text-xs text-muted-foreground text-start"
            className="text-md lg:text-2xl font-bold text-gray-900 not-sr-only text-start"
            lead="Publica tu coche Gratis"
            description={}
          /> */}
        </div>
      </div>
    </div>
  );
};
