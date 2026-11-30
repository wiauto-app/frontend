import Image from "next/image";
import { Car } from "lucide-react";

import { cn, getImageUrl } from "@/lib/utils";
import type { ChatVehicleSummary } from "@/interfaces/chat.interface";

const SIZE_CLASS = {
  sm: "h-11 w-14 rounded-md",
  md: "h-14 w-[4.5rem] rounded-lg",
} as const;

const SIZE_HINT = {
  sm: "56px",
  md: "72px",
} as const;

interface ChatVehicleThumbProps {
  vehicle: Pick<ChatVehicleSummary, "title" | "image_url">;
  size?: keyof typeof SIZE_CLASS;
  muted?: boolean;
  className?: string;
}

export const ChatVehicleThumb = ({
  vehicle,
  size = "sm",
  muted = false,
  className,
}: ChatVehicleThumbProps) => (
  <div
    className={cn(
      "relative shrink-0 overflow-hidden bg-muted ring-1 ring-black/5",
      SIZE_CLASS[size],
      className,
    )}
  >
    {vehicle.image_url ? (
      <Image
        src={getImageUrl(vehicle.image_url)}
        alt={vehicle.title}
        fill
        sizes={SIZE_HINT[size]}
        className={cn("object-cover", muted && "grayscale opacity-70")}
      />
    ) : (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <Car className="size-4" aria-hidden />
      </div>
    )}
  </div>
);
