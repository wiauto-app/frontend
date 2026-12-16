import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  Clapperboard,
  GripVertical,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  VideoIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { IoCloudUploadOutline } from "react-icons/io5";

import { Button } from "@/components/ui/button";
import {
  abortMultipartVideoUpload,
  MultipartVideoUploadError,
  uploadVideoMultipart,
} from "@/lib/upload/multipartVideoUpload";
import { cn, getImageUrl } from "@/lib/utils";
import {
  normalize_vehicle_video_upload_content_type,
  type VehicleVideoUploadSession,
} from "@/services/files/filesService";

import type { VehicleFormVideo } from "../schemas/vehicle.schema";
import { SortableImageTile } from "./SortableImageTile";

/** 300 MB: mismo límite que valida el backend al iniciar la subida. */
const VEHICLE_VIDEO_MAX_BYTES = 300 * 1024 * 1024;

/** 120 s: el backend vuelve a validarlo con ffprobe al completar. */
const VEHICLE_VIDEO_MAX_DURATION_SECONDS = 120;

const VIDEO_ACCEPT_ATTRIBUTE = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-msvideo",
  "video/x-matroska",
  ".mp4",
  ".mov",
  ".webm",
  ".avi",
  ".mkv",
];

const get_sortable_position = (
  ids: string[],
  id: string | number | undefined,
): number => ids.indexOf(String(id)) + 1;

const build_reorder_announcements = (ids: string[]): Announcements => ({
  onDragStart: ({ active }) =>
    `Vídeo ${get_sortable_position(ids, active.id)} seleccionado.`,
  onDragOver: ({ over }) =>
    over
      ? `Sobre la posición ${get_sortable_position(ids, over.id)}.`
      : undefined,
  onDragEnd: ({ over }) =>
    over
      ? `Vídeo movido a la posición ${get_sortable_position(ids, over.id)}.`
      : "Vídeo soltado fuera de la galería.",
  onDragCancel: () => "Reordenación cancelada.",
});

const REORDER_SCREEN_READER_INSTRUCTIONS = {
  draggable:
    "Pulsa Espacio para coger el vídeo, muévelo con las flechas y pulsa Espacio de nuevo para soltarlo. Escape cancela.",
};

const format_duration = (seconds: number) => {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
};

/** Evita que un control dentro de la celda inicie el arrastre. */
const stop_drag_propagation = {
  onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
  onTouchStart: (e: React.TouchEvent) => e.stopPropagation(),
  onKeyDown: (e: React.KeyboardEvent) => e.stopPropagation(),
};

/**
 * Miniatura del vídeo sin controles nativos (chocarían con el arrastre de la
 * celda completa) y un botón central de reproducir / pausar.
 */
const VideoTilePreview = ({
  src,
  poster,
}: {
  src: string;
  poster?: string;
}) => {
  const video_ref = useRef<HTMLVideoElement>(null);
  const [is_playing, set_is_playing] = useState(false);

  const toggle_playback = () => {
    const video = video_ref.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => set_is_playing(false));
    } else {
      video.pause();
    }
  };

  return (
    <>
      <video
        ref={video_ref}
        src={poster ? src : `${src}#t=0.1`}
        poster={poster}
        className="pointer-events-none size-full object-cover"
        preload="metadata"
        playsInline
        onPlay={() => set_is_playing(true)}
        onPause={() => set_is_playing(false)}
        onEnded={() => set_is_playing(false)}
      >
        Tu navegador no admite la reproducción de vídeo HTML5.
      </video>
      <button
        type="button"
        {...stop_drag_propagation}
        onClick={(e) => {
          e.stopPropagation();
          toggle_playback();
        }}
        aria-label={is_playing ? "Pausar vídeo" : "Reproducir vídeo"}
        className={cn(
          "absolute left-1/2 top-1/2 z-10 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-background/90 text-foreground shadow-md transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-ring",
          is_playing && "opacity-0 group-hover/photo:opacity-100 focus-visible:opacity-100",
        )}
      >
        {is_playing ? (
          <Pause className="size-5" aria-hidden />
        ) : (
          <Play className="ml-0.5 size-5" aria-hidden />
        )}
      </button>
    </>
  );
};

export const normalize_vehicle_videos = (
  videos: VehicleFormVideo[],
): VehicleFormVideo[] =>
  [...videos]
    .sort((a, b) => a.order - b.order)
    .map((video, index) => ({ ...video, order: index }));

const get_video_key = (video: VehicleFormVideo) =>
  video.id ?? video.upload_id ?? `order-${video.order}`;

const resolve_video_src = (url?: string) => {
  if (!url) return undefined;
  return url.startsWith("blob:") ? url : getImageUrl(url);
};

type PendingVideoStatus = "uploading" | "completing" | "failed";

type PendingVideoItem = {
  temp_key: string;
  file: File;
  mime_type: string;
  blob_preview_url: string;
  status: PendingVideoStatus;
  /** 0…100 */
  progress: number;
  /** Sesión multipart: permite reanudar solo las partes que falten. */
  session?: VehicleVideoUploadSession;
  error_message?: string;
  /** `false` cuando el fichero nunca podrá subirse (p. ej. dura > 120 s). */
  can_retry: boolean;
};

/** Lee la duración desde los metadatos; `null` si el navegador no sabe decodificarlo. */
const read_video_duration_seconds_from_file = (
  file: File,
): Promise<number | null> =>
  new Promise((resolve) => {
    const object_url = URL.createObjectURL(file);
    const video_element = document.createElement("video");
    video_element.preload = "metadata";
    video_element.muted = true;

    const finish = (value: number | null) => {
      URL.revokeObjectURL(object_url);
      resolve(value);
    };

    video_element.addEventListener(
      "loadedmetadata",
      () => {
        const duration_value = video_element.duration;
        finish(
          Number.isFinite(duration_value) && duration_value > 0
            ? duration_value
            : null,
        );
      },
      { once: true },
    );
    video_element.addEventListener("error", () => finish(null), {
      once: true,
    });
    video_element.src = object_url;
  });

const validate_vehicle_video_constraints = async (
  file: File,
): Promise<string | null> => {
  if (file.size > VEHICLE_VIDEO_MAX_BYTES) {
    toast.error(
      `${file.name}: el vídeo supera el límite de 300 MB (${Math.round(file.size / (1024 * 1024))} MB).`,
    );
    return null;
  }

  const content_type = normalize_vehicle_video_upload_content_type(file);
  if (!content_type) {
    toast.error(
      `${file.name}: formato no admitido. Usa MP4, MOV, AVI, MKV o WEBM.`,
    );
    return null;
  }

  // Si el navegador no puede leerlo (AVI/MKV), lo valida el servidor al completar.
  const duration_seconds = await read_video_duration_seconds_from_file(file);
  if (
    duration_seconds !== null &&
    duration_seconds - VEHICLE_VIDEO_MAX_DURATION_SECONDS > 0.5
  ) {
    toast.error(
      `${file.name}: la duración máxima es de 2 minutos (detectado ~${Math.ceil(duration_seconds)} s).`,
    );
    return null;
  }

  return content_type;
};

const has_incomplete = (items: PendingVideoItem[]) => items.length > 0;

export type VideosFormProps = {
  value?: VehicleFormVideo[];
  onChange?: (videos: VehicleFormVideo[]) => void;
  /** Límite del plan (`videos_per_vehicle`); `undefined` = sin límite. */
  maxVideos?: number;
  /** `true` mientras haya vídeos subiéndose o fallidos sin resolver. */
  onUploadStatusChange?: (hasIncompleteUploads: boolean) => void;
};

export const VideosForm = ({
  value: valueProp,
  onChange,
  maxVideos,
  onUploadStatusChange,
}: VideosFormProps) => {
  const committedSorted = useMemo(
    () => normalize_vehicle_videos(valueProp ?? []),
    [valueProp],
  );

  const valueRef = useRef<VehicleFormVideo[]>(committedSorted);
  useEffect(() => {
    valueRef.current = normalize_vehicle_videos(valueProp ?? []);
  }, [valueProp]);

  // La lista de pendientes vive en un ref (fuente de verdad) para que una
  // subida que termina con el paso desmontado siga confirmando el vídeo y
  // desbloqueando Publicar.
  const pendingRef = useRef<PendingVideoItem[]>([]);
  const [pendingVideoItems, setPendingVideoItems] = useState<
    PendingVideoItem[]
  >([]);
  const controllersRef = useRef(new Map<string, AbortController>());
  const onChangeRef = useRef(onChange);
  const onUploadStatusChangeRef = useRef(onUploadStatusChange);
  useEffect(() => {
    onChangeRef.current = onChange;
    onUploadStatusChangeRef.current = onUploadStatusChange;
  }, [onChange, onUploadStatusChange]);

  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthFilesRef = useRef(0);
  const formFieldId = useId();

  const updatePending = useCallback(
    (updater: (previous: PendingVideoItem[]) => PendingVideoItem[]) => {
      const next = updater(pendingRef.current);
      pendingRef.current = next;
      setPendingVideoItems(next);
      onUploadStatusChangeRef.current?.(has_incomplete(next));
    },
    [],
  );

  const patchPending = useCallback(
    (tempKey: string, patch: Partial<PendingVideoItem>) => {
      updatePending((previous) =>
        previous.map((item) =>
          item.temp_key === tempKey ? { ...item, ...patch } : item,
        ),
      );
    },
    [updatePending],
  );

  // Al desmontar (cambio de paso) las subidas en curso siguen y se confirman
  // solas; las fallidas ya no tendrían UI para reintentar, así que se liberan.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const failed = pendingRef.current.filter((p) => p.status === "failed");
      if (!failed.length) return;
      failed.forEach((item) => {
        if (item.session)
          void abortMultipartVideoUpload(item.session.upload_id);
        URL.revokeObjectURL(item.blob_preview_url);
      });
      pendingRef.current = pendingRef.current.filter(
        (p) => p.status !== "failed",
      );
      onUploadStatusChangeRef.current?.(has_incomplete(pendingRef.current));
    };
  }, []);

  const commitVideos = useCallback((next: VehicleFormVideo[]) => {
    const normalized = normalize_vehicle_videos(next);
    valueRef.current = normalized;
    onChangeRef.current?.(normalized);
  }, []);

  const runUpload = useCallback(
    async (tempKey: string) => {
      const item = pendingRef.current.find((p) => p.temp_key === tempKey);
      if (!item) return;

      const controller = new AbortController();
      controllersRef.current.set(tempKey, controller);
      patchPending(tempKey, {
        status: "uploading",
        error_message: undefined,
      });

      try {
        const completed = await uploadVideoMultipart({
          file: item.file,
          mimeType: item.mime_type,
          session: item.session,
          signal: controller.signal,
          onSession: (session) => patchPending(tempKey, { session }),
          onProgress: (fraction) =>
            patchPending(tempKey, { progress: Math.round(fraction * 100) }),
          onPhase: (phase) =>
            patchPending(tempKey, {
              status: phase === "completing" ? "completing" : "uploading",
            }),
        });

        if (controller.signal.aborted) return;

        // El blob pasa al valor del formulario como vista previa local.
        updatePending((previous) =>
          previous.filter((p) => p.temp_key !== tempKey),
        );
        commitVideos([
          ...valueRef.current,
          {
            upload_id: completed.upload_id,
            order: valueRef.current.length,
            preview_url: item.blob_preview_url,
            expires_at: completed.expires_at,
            duration_s: completed.duration_s,
          },
        ]);
      } catch (error) {
        if (controller.signal.aborted) return;

        const upload_error =
          error instanceof MultipartVideoUploadError ? error : null;
        const code = upload_error?.code ?? "network";
        const message = upload_error?.message ?? "No se pudo subir el vídeo.";

        if (code === "aborted") return;

        if (code === "forbidden") {
          toast.error(message);
          updatePending((previous) => {
            const target = previous.find((p) => p.temp_key === tempKey);
            if (target) URL.revokeObjectURL(target.blob_preview_url);
            return previous.filter((p) => p.temp_key !== tempKey);
          });
          return;
        }

        toast.error(`${item.file.name}: ${message}`);
        if (!mountedRef.current) {
          // Sin UI para reintentar: se descarta para no bloquear Publicar.
          const session = pendingRef.current.find(
            (p) => p.temp_key === tempKey,
          )?.session;
          if (session) void abortMultipartVideoUpload(session.upload_id);
          updatePending((previous) =>
            previous.filter((p) => p.temp_key !== tempKey),
          );
          return;
        }
        patchPending(tempKey, {
          status: "failed",
          error_message: message,
          can_retry: code !== "invalid_video",
          // Sesión perdida o vídeo rechazado: el reintento empieza de cero.
          ...(code === "session_lost" || code === "invalid_video"
            ? { session: undefined, progress: 0 }
            : {}),
        });
      } finally {
        if (controllersRef.current.get(tempKey) === controller) {
          controllersRef.current.delete(tempKey);
        }
      }
    },
    [commitVideos, patchPending, updatePending],
  );

  const handleRemovePending = useCallback(
    (tempKey: string) => {
      const target = pendingRef.current.find((p) => p.temp_key === tempKey);
      controllersRef.current.get(tempKey)?.abort();
      controllersRef.current.delete(tempKey);
      if (target?.session) {
        void abortMultipartVideoUpload(target.session.upload_id);
      }
      if (target) URL.revokeObjectURL(target.blob_preview_url);
      updatePending((previous) =>
        previous.filter((p) => p.temp_key !== tempKey),
      );
    },
    [updatePending],
  );

  const handleRetryPending = useCallback(
    (tempKey: string) => {
      void runUpload(tempKey);
    },
    [runUpload],
  );

  const handleRemoveCommitted = useCallback(
    (video: VehicleFormVideo) => {
      const key = get_video_key(video);
      // Vídeo nuevo sin publicar: se libera la sesión. Uno existente (`id`)
      // se borra en el backend al guardar (el array es el estado final).
      if (video.upload_id) {
        void abortMultipartVideoUpload(video.upload_id);
      }
      if (video.preview_url?.startsWith("blob:")) {
        URL.revokeObjectURL(video.preview_url);
      }
      commitVideos(
        valueRef.current.filter((item) => get_video_key(item) !== key),
      );
    },
    [commitVideos],
  );

  const reorderCommitted = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      const sorted = normalize_vehicle_videos(valueRef.current);
      if (
        fromIndex < 0 ||
        fromIndex >= sorted.length ||
        toIndex < 0 ||
        toIndex >= sorted.length
      ) {
        return;
      }
      const copy = [...sorted];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      commitVideos(copy.map((video, index) => ({ ...video, order: index })));
    },
    [commitVideos],
  );

  const handleFilesAdded = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList?.length) return;

      const accepted: PendingVideoItem[] = [];
      for (const file of Array.from(fileList)) {
        const used =
          valueRef.current.length + pendingRef.current.length + accepted.length;
        if (typeof maxVideos === "number" && used >= maxVideos) {
          toast.error(
            maxVideos === 1
              ? "Tu plan permite 1 vídeo por vehículo."
              : `Tu plan permite ${maxVideos} vídeos por vehículo.`,
          );
          break;
        }

        const mime_type = await validate_vehicle_video_constraints(file);
        if (!mime_type) continue;

        accepted.push({
          temp_key: crypto.randomUUID(),
          file,
          mime_type,
          blob_preview_url: URL.createObjectURL(file),
          status: "uploading",
          progress: 0,
          can_retry: true,
        });
      }
      if (!accepted.length) return;

      updatePending((previous) => [...previous, ...accepted]);
      accepted.forEach((item) => {
        void runUpload(item.temp_key);
      });
    },
    [maxVideos, runUpload, updatePending],
  );

  const handleDropZoneDropFiles = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragDepthFilesRef.current = 0;
      setIsDraggingFiles(false);
      void handleFilesAdded(e.dataTransfer.files);
    },
    [handleFilesAdded],
  );

  const handleDropZoneDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDropZoneDragEnterFiles = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthFilesRef.current += 1;
    setIsDraggingFiles(true);
  }, []);

  const handleDropZoneDragLeaveFiles = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthFilesRef.current -= 1;
    if (dragDepthFilesRef.current <= 0) {
      dragDepthFilesRef.current = 0;
      setIsDraggingFiles(false);
    }
  }, []);

  const isAtLimit =
    typeof maxVideos === "number" &&
    committedSorted.length + pendingVideoItems.length >= maxVideos;

  const handleDropZoneActivate = useCallback(() => {
    if (isAtLimit) {
      toast.error("Has alcanzado el límite de vídeos de tu plan.");
      return;
    }
    fileInputRef.current?.click();
  }, [isAtLimit]);

  const handleDropZoneKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleDropZoneActivate();
      }
    },
    [handleDropZoneActivate],
  );

  // Ratón: 8px antes de arrastrar (los clics siguen funcionando). Táctil:
  // pulsación larga para no bloquear el scroll de la página.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const committedIds = committedSorted.map(get_video_key);

  const handleSortEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    reorderCommitted(
      committedIds.indexOf(String(active.id)),
      committedIds.indexOf(String(over.id)),
    );
  };

  const inputId = `${formFieldId}-video-input`;
  const hasGallery = committedSorted.length > 0 || pendingVideoItems.length > 0;
  const limitLabel =
    typeof maxVideos === "number"
      ? ` Llevas ${committedSorted.length + pendingVideoItems.length} de ${maxVideos} ${maxVideos === 1 ? "vídeo" : "vídeos"} de tu plan.`
      : "";

  return (
    <div className="flex flex-col gap-3">
      <div
        role="button"
        tabIndex={0}
        aria-label="Zona para arrastrar vídeos o abrir selector de archivos"
        aria-disabled={isAtLimit}
        onKeyDown={handleDropZoneKeyDown}
        onDrop={handleDropZoneDropFiles}
        onDragOver={handleDropZoneDragOver}
        onDragEnter={handleDropZoneDragEnterFiles}
        onDragLeave={handleDropZoneDragLeaveFiles}
        onClick={handleDropZoneActivate}
        className={cn(
          "relative cursor-pointer rounded-lg border-2 border-dashed border-primary/60 bg-primary/10 p-8 text-center outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          isDraggingFiles ? "scale-[1.02]" : "hover:bg-primary/20",
          isAtLimit && "cursor-not-allowed opacity-60 hover:bg-primary/10",
        )}
      >
        <input
          id={inputId}
          ref={fileInputRef}
          type="file"
          multiple
          accept={VIDEO_ACCEPT_ATTRIBUTE.join(",")}
          onChange={(e) => {
            void handleFilesAdded(e.target.files);
            e.target.value = "";
          }}
          className="sr-only"
        />

        <div className="pointer-events-none flex flex-col items-center">
          {isDraggingFiles ? (
            <VideoIcon className="size-14 text-primary" aria-hidden />
          ) : (
            <IoCloudUploadOutline className="size-14 text-primary" aria-hidden />
          )}

          <div>
            <p className="text-lg font-bold text-foreground">
              {isDraggingFiles
                ? "Suelta los vídeos aquí"
                : "Arrastra y suelta tus vídeos"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              o haz clic para seleccionar archivos
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="default"
          className="mt-4 h-12 w-full gap-2 rounded-2xl"
          disabled={isAtLimit}
          // El contenedor ya abre el selector: sin esto se abriría dos veces.
          onKeyDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
        >
          <Clapperboard className="h-5 w-5" aria-hidden />
          Seleccionar vídeos
        </Button>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {["MP4", "MOV", "WEBM", "AVI", "MKV"].map((label) => (
          <span
            key={label}
            className="rounded-full border border-border bg-muted px-3 py-1 text-xs text-foreground"
          >
            {label}
          </span>
        ))}
      </div>

      <p
        className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm leading-relaxed text-muted-foreground"
        role="note"
      >
        Máximo 300 MB y 2 minutos por vídeo.{limitLabel} La subida empieza al
        elegirlo; al publicar lo optimizamos en segundo plano (hasta 1080p) y
        puede tardar unos minutos en aparecer en el anuncio.
      </p>

      {committedSorted.length > 1 ? (
        <p className="-mb-3 text-sm text-muted-foreground">
          Arrastra cualquier vídeo para cambiar el orden.
        </p>
      ) : null}

      {hasGallery ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleSortEnd}
          accessibility={{
            announcements: build_reorder_announcements(committedIds),
            screenReaderInstructions: REORDER_SCREEN_READER_INSTRUCTIONS,
          }}
        >
          <SortableContext items={committedIds} strategy={rectSortingStrategy}>
            <ul
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
              aria-label="Galería de vídeos del vehículo"
            >
              {committedSorted.map((video, index) => {
                const key = get_video_key(video);
                const src = resolve_video_src(video.preview_url);
                const poster = video.thumbnail_url
                  ? getImageUrl(video.thumbnail_url)
                  : undefined;
                const isProcessing =
                  video.status === "processing" || video.status === "uploaded";
                const isFailed = video.status === "failed";

                return (
                  <SortableImageTile
                    key={key}
                    id={key}
                    label={`Vídeo ${index + 1} de ${committedSorted.length}`}
                    className="border-border bg-black"
                  >
                    {src && !isProcessing && !isFailed ? (
                      <VideoTilePreview src={src} poster={poster} />
                    ) : (
                      <div className="flex size-full flex-col items-center justify-center gap-2 px-3 text-center text-white/80">
                        {isFailed ? (
                          <>
                            <AlertCircle
                              className="size-6 text-destructive"
                              aria-hidden
                            />
                            <span className="text-[11px] leading-tight">
                              Error al procesar el vídeo. Quítalo y vuelve a
                              subirlo.
                            </span>
                          </>
                        ) : isProcessing ? (
                          <>
                            <Loader2
                              className="size-6 animate-spin"
                              aria-hidden
                            />
                            <span className="text-[11px] leading-tight">
                              Procesando vídeo…
                            </span>
                          </>
                        ) : (
                          <>
                            <VideoIcon className="size-6" aria-hidden />
                            <span className="text-[11px] leading-tight">
                              Vídeo subido. Se procesará al publicar.
                            </span>
                          </>
                        )}
                      </div>
                    )}

                    {typeof video.duration_s === "number" &&
                    video.duration_s > 0 ? (
                      <div className="pointer-events-none absolute bottom-2 left-2 z-10">
                        <span className="rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
                          {format_duration(video.duration_s)}
                        </span>
                      </div>
                    ) : null}

                    {/* Pista visual: toda la celda es arrastrable, no solo el icono. */}
                    <span
                      className="pointer-events-none absolute left-2 top-2 flex size-7 items-center justify-center rounded-md bg-background/90 text-foreground shadow-sm opacity-80 transition-opacity group-hover/photo:opacity-100"
                      aria-hidden
                    >
                      <GripVertical className="size-4" />
                    </span>

                    <Button
                      type="button"
                      size="icon-sm"
                      variant="outline"
                      className="absolute right-2 top-2 z-10 text-destructive hover:text-destructive-foreground"
                      {...stop_drag_propagation}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveCommitted(video);
                      }}
                      aria-label="Quitar vídeo"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </SortableImageTile>
                );
              })}

              {pendingVideoItems.map((item) => {
                const isUploading = item.status === "uploading";
                const isCompleting = item.status === "completing";
                const isFailed = item.status === "failed";

                return (
                  <li
                    key={item.temp_key}
                    aria-busy={isUploading || isCompleting}
                    aria-label={
                      isFailed
                        ? `Error al subir ${item.file.name}`
                        : isCompleting
                          ? `Comprobando ${item.file.name}`
                          : `Subiendo ${item.file.name}`
                    }
                    className={cn(
                      "relative aspect-square overflow-hidden rounded-lg border bg-muted",
                      isFailed ? "border-destructive" : "border-border",
                    )}
                  >
                    <video
                      src={`${item.blob_preview_url}#t=0.1`}
                      className={cn(
                        "size-full object-cover transition-all duration-300",
                        isFailed && "opacity-50 grayscale",
                      )}
                      muted
                      playsInline
                      preload="metadata"
                    />

                    {isUploading ? (
                      <div className="absolute inset-x-0 bottom-0 bg-black/60 p-2">
                        <div
                          className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                          role="progressbar"
                          aria-label={`Subiendo ${item.file.name}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={item.progress}
                        >
                          <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <p className="mt-1 text-center text-xs text-white">
                          {item.progress}%
                        </p>
                      </div>
                    ) : null}

                    {isCompleting ? (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                        <div className="flex flex-col items-center gap-2 text-white">
                          <Loader2
                            className="size-6 animate-spin"
                            aria-hidden
                          />
                          <p className="text-xs">Comprobando vídeo…</p>
                        </div>
                      </div>
                    ) : null}

                    {isFailed ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-red-900/60 px-3 text-center text-white">
                        <AlertCircle className="size-5" aria-hidden />
                        <span className="text-[11px] font-semibold leading-tight">
                          {item.error_message ?? "No se pudo subir el vídeo."}
                        </span>
                        {item.can_retry ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="h-7 gap-1 px-2 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRetryPending(item.temp_key);
                            }}
                          >
                            <RotateCcw className="size-3.5" aria-hidden />
                            Reintentar
                          </Button>
                        ) : null}
                      </div>
                    ) : null}

                    <Button
                      type="button"
                      size="icon-sm"
                      variant="destructive"
                      className="absolute right-2 top-2 z-10 rounded-full text-white shadow-md"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemovePending(item.temp_key);
                      }}
                      aria-label={
                        isFailed
                          ? `Quitar ${item.file.name}`
                          : `Cancelar subida de ${item.file.name}`
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </SortableContext>
        </DndContext>
      ) : null}
    </div>
  );
};
