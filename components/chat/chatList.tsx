"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSquareText } from "lucide-react";

import { ChatVehicleThumb } from "@/components/chat/components/ChatVehicleThumb";
import { useChatFilters } from "@/components/chat/hooks/useChatFilters";
import { formatListMessageTime } from "@/components/chat/utils/formatMessageTime";
import { formatParticipantNames } from "@/components/chat/utils/formatParticipantNames";
import { getChatVehicleStatusLabel } from "@/components/chat/utils/getChatVehicleStatusLabel";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
} from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { formatEuros } from "@/lib/format/number";
import { cn } from "@/lib/utils";
import { chatService, unwrapChatResponse } from "@/services/chatService";

export const ChatList = () => {
  const { chatId: selectedChatId, search, handleChange } = useChatFilters();

  const { data, isLoading } = useQuery({
    queryKey: ["chat-list", search],
    queryFn: async () =>
      unwrapChatResponse(
        await chatService.findAll({
          page: 1,
          limit: 30,
          search,
          order_by: "updated_at",
          order_direction: "DESC",
        }),
      ),
  });

  const chats = useMemo(() => data?.data ?? [], [data]);

  const handleSelectChat = (chatId: string) => {
    handleChange("chat_id", chatId);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={`chat-skeleton-${index}`}
            className="flex items-center gap-3 rounded-lg border p-3"
          >
            <Skeleton className="h-11 w-14 rounded-md" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (chats.length === 0) {
    return (
      <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center">
        <MessageSquareText
          className="size-5 text-muted-foreground"
          aria-hidden
        />
        <p className="text-sm text-muted-foreground">
          No hay chats disponibles{search ? " para esta búsqueda." : "."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex max-h-[70vh] flex-col gap-0.5 overflow-y-auto">
      {chats.map((chat) => {
        const isSupport =
          Boolean(chat.ticket_id) || chat.chat_type === "support";
        const title = isSupport
          ? chat.ticket?.title?.trim() || "Soporte"
          : formatParticipantNames(chat.other_participants);
        const subtitle =
          chat.last_message_preview?.trim() ||
          chat.other_participants[0]?.email?.trim() ||
          "Sin mensajes";
        const timeLabel = formatListMessageTime(chat.last_message_at);
        const hasUnread = chat.unread_count > 0;
        const isSelected = selectedChatId === chat.id;
        const vehicle = chat.vehicle;
        const vehicleStatusLabel = vehicle
          ? getChatVehicleStatusLabel(vehicle)
          : null;
        const mainParticipant = chat.other_participants[0];

        return (
          <button
            key={chat.id}
            type="button"
            className={cn(
              "flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition-colors",
              isSelected
                ? "bg-primary text-primary-foreground"
                : hasUnread
                  ? "bg-primary/5 hover:bg-primary/10"
                  : "hover:bg-muted",
            )}
            onClick={() => handleSelectChat(chat.id)}
            aria-label={
              vehicle
                ? `Abrir chat ${title} sobre ${vehicle.title}`
                : `Abrir chat ${title}`
            }
            aria-current={isSelected ? "true" : undefined}
          >
            {vehicle ? (
              <div className="relative shrink-0">
                <ChatVehicleThumb
                  vehicle={vehicle}
                  muted={Boolean(vehicleStatusLabel)}
                />
                <Avatar
                  className={cn(
                    "absolute -right-1.5 -bottom-1.5 size-6 ring-2",
                    isSelected ? "ring-primary" : "ring-background",
                  )}
                >
                  <AvatarImage src={mainParticipant?.avatar_url} />
                  <AvatarFallback className="text-[10px]">
                    {mainParticipant?.name?.charAt(0) ?? "U"}
                  </AvatarFallback>
                </Avatar>
              </div>
            ) : (
              <AvatarGroup className="shrink-0">
                {chat.other_participants.length > 0 ? (
                  chat.other_participants.map((participant) => (
                    <Avatar key={participant.id}>
                      <AvatarImage src={participant.avatar_url} />
                      <AvatarFallback>
                        {participant.name?.charAt(0) ?? "U"}
                      </AvatarFallback>
                    </Avatar>
                  ))
                ) : (
                  <Avatar>
                    <AvatarFallback>S</AvatarFallback>
                  </Avatar>
                )}
              </AvatarGroup>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <p
                    className={cn(
                      "truncate text-sm",
                      hasUnread || isSelected ? "font-semibold" : "font-medium",
                    )}
                  >
                    {title}
                  </p>
                  {isSupport ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                        isSelected
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-blue-100 text-blue-700",
                      )}
                    >
                      Soporte
                    </span>
                  ) : null}
                </div>
                {timeLabel ? (
                  <span
                    className={cn(
                      "shrink-0 text-[11px] tabular-nums",
                      isSelected
                        ? "text-primary-foreground/80"
                        : hasUnread
                          ? "font-medium text-primary"
                          : "text-muted-foreground",
                    )}
                  >
                    {timeLabel}
                  </span>
                ) : null}
              </div>

              {vehicle ? (
                <div
                  className={cn(
                    "flex min-w-0 items-center gap-1.5 text-xs",
                    isSelected
                      ? "text-primary-foreground/90"
                      : "text-foreground/80",
                  )}
                >
                  <span className="truncate">{vehicle.title}</span>
                  {vehicle.price !== null ? (
                    <span className="shrink-0 font-semibold tabular-nums">
                      {formatEuros(vehicle.price)}
                    </span>
                  ) : null}
                  {vehicleStatusLabel ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-1.5 py-px text-[10px] font-medium",
                        isSelected
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-amber-100 text-amber-800",
                      )}
                    >
                      {vehicleStatusLabel}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-0.5 flex items-center justify-between gap-2">
                <p
                  className={cn(
                    "truncate text-xs",
                    isSelected
                      ? "text-primary-foreground/75"
                      : hasUnread
                        ? "font-medium text-foreground"
                        : "text-muted-foreground",
                  )}
                >
                  {subtitle}
                </p>
                {hasUnread ? (
                  <span
                    className={cn(
                      "flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-semibold",
                      isSelected
                        ? "bg-primary-foreground text-primary"
                        : "bg-primary text-primary-foreground",
                    )}
                    aria-label={`${chat.unread_count} sin leer`}
                  >
                    {chat.unread_count > 9 ? "9+" : chat.unread_count}
                  </span>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
