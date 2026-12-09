"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import type { VehicleListItem } from "@/interfaces/vehicle.interface";
import { formatNumber } from "@/lib/format/number";

import { VehicleFeaturedCard } from "./VehicleFeaturedCard";

/** Listado completo de destacados (filtro de ruta `destacados`). */
export const FEATURED_LISTING_HREF = "/vehiculos/destacados";

interface FeaturedVehiclesCarouselProps {
  vehicles: VehicleListItem[];
  /** Total de destacados para los filtros activos (puede superar el carrusel). */
  total: number;
}

export const FeaturedVehiclesCarousel = ({
  vehicles,
  total,
}: FeaturedVehiclesCarouselProps) => {
  if (vehicles.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="vehiculos-destacados-heading" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="vehiculos-destacados-heading"
          className="text-lg font-semibold text-slate-900"
        >
          Destacados
        </h2>
        <Link
          href={FEATURED_LISTING_HREF}
          prefetch={false}
          className="inline-flex items-center gap-0.5 text-sm font-semibold text-primary hover:underline"
        >
          Ver todos los destacados ({formatNumber(total)})
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <Carousel className="mt-3 w-full" opts={{ align: "start", loop: false }}>
        <div className="relative sm:px-12">
          <CarouselContent>
            {vehicles.map((vehicle, index) => (
              <CarouselItem
                key={vehicle.id}
                className="basis-[88%] sm:basis-1/2 lg:basis-1/3"
              >
                <VehicleFeaturedCard
                  vehicle={vehicle}
                  titleAs="h3"
                  priority={index === 0}
                />
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious
            aria-label="Ver destacados anteriores"
            className="left-0 hidden size-9 border-slate-200 bg-white shadow-sm hover:bg-slate-50 sm:flex"
          />
          <CarouselNext
            aria-label="Ver destacados siguientes"
            className="right-0 hidden size-9 border-slate-200 bg-white shadow-sm hover:bg-slate-50 sm:flex"
          />
        </div>
      </Carousel>
    </section>
  );
};
