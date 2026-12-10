"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import dynamic from "next/dynamic";

const VehicleDetailContactChannels = dynamic(
  () =>
    import("./VehicleDetailContactChannels").then(
      (mod) => mod.VehicleDetailContactChannels,
    ),
  { ssr: false, loading: () => <Skeleton className="w-full h-170" /> },
);

const VehicleDetailContactTabs = dynamic(
  () =>
    import("./VehicleDetailContactTabs").then(
      (mod) => mod.VehicleDetailContactTabs,
    ),
  { ssr: false },
);

interface ContactSectionsContainerProps {
  vehicleId: string;
  showPhone: boolean;
  showWhatsapp: boolean;
  vehicleTitle: string;
  publisherProfileId: string;
}

export const ContactSectionsContainer = ({
  vehicleId,
  showPhone,
  showWhatsapp,
  vehicleTitle,
  publisherProfileId,
}: ContactSectionsContainerProps) => {
  return (
    <Card
      id="vehicle-contact-section"
      className="  hidden h-fit space-y-6 lg:block "
      size="sm"
    >
      <CardContent className="flex flex-col gap-2">
        <VehicleDetailContactChannels
          vehicleId={vehicleId}
          showPhone={showPhone}
          showWhatsapp={showWhatsapp}
          vehicleTitle={vehicleTitle}
        />
        <VehicleDetailContactTabs
          vehicleId={vehicleId}
          publisherProfileId={publisherProfileId}
        />
        
      </CardContent>
    </Card>
  );
};
