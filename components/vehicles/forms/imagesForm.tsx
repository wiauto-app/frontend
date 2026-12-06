import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Camera,
  GripVertical,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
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

import { Button } from "@/components/ui/button";
import { cn, getImageUrl } from "@/lib/utils";
import {
  filesService,
  normalize_compound_storage_path,
  split_storage_compound_path,
} from "@/services/files/filesService";

import type { VehicleFormImage } from "../schemas/vehicle.schema";
import { getLeadVehicleFormImageUrl } from "../utils/getVehicleFormImageDisplayUrl";
import { vehicleService } from "@/services/vehicleService";
import { SortableImageTile } from "./SortableImageTile";
import Image from "next/image";
import {
  createVehicleImagePreviewUrl,
  fileNeedsClientHeicPreview,
} from "@/lib/vehicle-images/create-vehicle-image-preview-url";
import { createConcurrencyLimiter } from "@/lib/async/concurrency-limiter";
import {
  prepareImageForUpload,
  UPLOAD_IMAGE_MAX_LONG_SIDE,
} from "@/lib/images/prepare-image-for-upload";

const MAX_CONCURRENT_IMAGE_UPLOADS = 3;

/** Alineado con `media.constants` del backend (temp upload / galería). */
const allowed_vehicle_image_mimes = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/bmp",
  "image/tiff",
  "image/tif",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
] as const;

const allowed_vehicle_image_mime_set = new Set<string>(
  allowed_vehicle_image_mimes,
);

const file_input_accept = allowed_vehicle_image_mimes.join(",");

const known_image_extensions = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".avif",
  ".gif",
  ".bmp",
  ".tif",
  ".tiff",
  ".heic",
  ".heif",
] as const;

const extension_to_mime: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".heic": "image/heic",
  ".heif": "image/heif",
};

const allowed_formats_hint = "JPG, PNG, WebP, AVIF, HEIC/HEIF, GIF, BMP o TIFF";

const infer_mime_type_from_file = (file: File): string => {
  const mime = file.type.trim().toLowerCase();

  if (mime && allowed_vehicle_image_mime_set.has(mime)) {
    return mime;
  }

  const extension = get_file_extension(file.name);
  const from_extension = extension_to_mime[extension];

  if (from_extension) {
    return from_extension;
  }

  return "image/jpeg";
};

const blocked_non_image_extensions = [
  ".pdf",
  ".exe",
  ".zip",
  ".rar",
  ".7z",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".mp4",
  ".mov",
  ".avi",
  ".mkv",
  ".webm",
  ".mp3",
  ".wav",
  ".txt",
  ".csv",
  ".json",
  ".html",
  ".js",
  ".dmg",
  ".apk",
] as const;

const get_file_extension = (file_name: string): string => {
  const lower = file_name.toLowerCase();
  const dot = lower.lastIndexOf(".");

  if (dot < 0) return "";

  return lower.slice(dot);
};

/** Clave estable de cada foto: también es el id de dnd-kit. */
const get_vehicle_image_key = (image: VehicleFormImage): string =>
  image.upload_id ?? image.path ?? image.id ?? `order-${image.order}`;

const get_sortable_position = (
  ids: string[],
  id: string | number | undefined,
): number => ids.indexOf(String(id)) + 1;

const build_reorder_announcements = (ids: string[]): Announcements => ({
  onDragStart: ({ active }) =>
    `Foto ${get_sortable_position(ids, active.id)} seleccionada.`,
  onDragOver: ({ over }) =>
    over
      ? `Sobre la posición ${get_sortable_position(ids, over.id)}.`
      : undefined,
  onDragEnd: ({ over }) =>
    over
      ? `Foto movida a la posición ${get_sortable_position(ids, over.id)}.`
      : "Foto soltada fuera de la galería.",
  onDragCancel: () => "Reordenación cancelada.",
});

const REORDER_SCREEN_READER_INSTRUCTIONS = {
  draggable:
    "Pulsa Espacio para coger la foto, muévela con las flechas y pulsa Espacio de nuevo para soltarla. Escape cancela.",
};

export const normalize_vehicle_images = (
  images: VehicleFormImage[],
): VehicleFormImage[] =>
  [...images]
    .sort((a, b) => a.order - b.order)
    .map((image, index) => ({
      ...image,
      order: index,
    }));
interface PendingItem {
  temp_key: string;
  /** Posición en que se eligió la foto (global entre selecciones). */
  selection_sequence: number;
  file: File;

  /**
   * URL local creada con URL.createObjectURL().
   * Se utiliza inmediatamente para mostrar la imagen.
   */
  preview_url: string;

  /** HEIC/HEIF: generando JPEG local para la miniatura. */
  preview_loading?: boolean;

  /** HEIC: el navegador no pudo previsualizar; llegará al confirmar la subida. */
  preview_awaits_server?: boolean;

  /**
   * ID de subida temporal obtenido del backend.
   */
  upload_id?: string;

  /**
   * Estado de la subida: 'uploading' | 'confirming' | 'completed' | 'failed'
   */
  status: "uploading" | "confirming" | "completed" | "failed";
}

const is_valid_image_file = (file: File) => {
  const extension = get_file_extension(file.name);

  if ((blocked_non_image_extensions as readonly string[]).includes(extension)) {
    toast.error(`${file.name}: solo se admiten imágenes.`);
    return false;
  }

  const mime = file.type.trim().toLowerCase();

  if (mime && allowed_vehicle_image_mime_set.has(mime)) {
    return true;
  }

  if (
    mime &&
    mime.startsWith("image/") &&
    !allowed_vehicle_image_mime_set.has(mime)
  ) {
    toast.error(
      `${file.name}: formato no admitido. Usa ${allowed_formats_hint}.`,
    );
    return false;
  }

  if (
    (!mime || mime === "application/octet-stream") &&
    (known_image_extensions as readonly string[]).includes(extension)
  ) {
    return true;
  }

  if (
    mime &&
    !mime.startsWith("image/") &&
    mime !== "application/octet-stream"
  ) {
    toast.error(`${file.name}: solo se admiten imágenes.`);
    return false;
  }

  toast.error(
    `${file.name}: formato no reconocido. Prueba ${allowed_formats_hint}.`,
  );

  return false;
};

export interface ImagesFormProps {
  /** Imágenes confirmadas (ruta + orden), persistidas en el formulario. */
  value?: VehicleFormImage[];

  /** Emite el array completo, con `order` normalizado (0 … n-1). */
  onChange?: (images: VehicleFormImage[]) => void;

  /**
   * ID de referencia para la subida (p. ej. id del vehículo).
   * Si no se pasa, se usa un UUID estable por montaje del formulario.
   */
  reference_id?: string;
  featureFirstImage?: boolean;
  maxImages?: number | null;

  /**
   * Callback que se ejecuta cuando hay uploads incompletos o fallidos.
   * Útil para bloquear el botón de publicar.
   */
  onUploadStatusChange?: (hasIncompleteUploads: boolean) => void;

  /** Vista previa del anuncio: primera foto visible (incluye subidas en curso). */
  onLeadPreviewChange?: (preview: {
    url: string | null;
    totalCount: number;
  }) => void;
}

export const ImagesForm = ({
  value: value_prop,
  onChange,
  featureFirstImage = false,
  maxImages,
  onUploadStatusChange,
  onLeadPreviewChange,
}: ImagesFormProps) => {
  const committed_sorted = useMemo(
    () => normalize_vehicle_images(value_prop ?? []),
    [value_prop],
  );

  const value_ref = useRef<VehicleFormImage[]>(committed_sorted);

  /**
   * Subidas en vuelo (se actualiza de forma síncrona, no por efecto).
   * Mientras haya alguna, `value_ref` es la fuente de verdad: un efecto con
   * `value_prop` atrasado pisaría fotos ya añadidas y la siguiente subida
   * que terminase las haría desaparecer del formulario.
   */
  const in_flight_uploads_ref = useRef(0);

  /** Máximo de subidas simultáneas: el resto espera en cola con su preview visible. */
  const upload_limiter_ref = useRef(createConcurrencyLimiter(MAX_CONCURRENT_IMAGE_UPLOADS));

  useEffect(() => {
    if (in_flight_uploads_ref.current > 0) return;
    value_ref.current = normalize_vehicle_images(value_prop ?? []);
  }, [value_prop]);

  /**
   * Imágenes que todavía están subiendo.
   *
   * La diferencia importante respecto al componente anterior es que
   * cada pending item YA tiene una imagen visible mediante preview_url.
   */
  const [pending_items, setPendingItems] = useState<PendingItem[]>([]);

  /**
   * Progreso individual por archivo.
   */
  const [upload_progress, set_upload_progress] = useState<
    Record<string, number>
  >({});

  /**
   * Notifica al padre cuando hay uploads incompletos.
   */
  useEffect(() => {
    const has_incomplete_uploads = pending_items.some(
      (item) =>
        item.status === "uploading" ||
        item.status === "confirming" ||
        item.status === "failed",
    );
    onUploadStatusChange?.(has_incomplete_uploads);
  }, [pending_items, onUploadStatusChange]);

  useEffect(() => {
    const committedUrl = getLeadVehicleFormImageUrl(committed_sorted);
    const pendingUrl = pending_items[0]?.preview_url ?? null;
    const url = committedUrl ?? pendingUrl;
    const totalCount = committed_sorted.length + pending_items.length;

    onLeadPreviewChange?.({ url, totalCount });
  }, [committed_sorted, pending_items, onLeadPreviewChange]);

  const [is_dragging, setIsDragging] = useState(false);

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

  const [paths_removing, set_paths_removing] = useState(
    () => new Set<string>(),
  );

  const file_input_ref = useRef<HTMLInputElement>(null);

  const drag_depth_ref = useRef(0);

  const form_field_id = useId();

  const cancelled_upload_keys_ref = useRef(new Set<string>());

  const locked_remove_paths_ref = useRef(new Set<string>());

  /**
   * Libera una URL creada mediante URL.createObjectURL().
   */
  const revoke_preview_url = useCallback((preview_url: string) => {
    if (preview_url.startsWith("blob:")) {
      URL.revokeObjectURL(preview_url);
    }
  }, []);

  /**
   * Elimina una imagen temporal.
   */
  const remove_pending_item = useCallback(
    (temp_key: string, revoke_url = true) => {
      setPendingItems((prev) => {
        const item = prev.find((p) => p.temp_key === temp_key);

        if (item && revoke_url) {
          revoke_preview_url(item.preview_url);
        }

        return prev.filter((p) => p.temp_key !== temp_key);
      });

      set_upload_progress((prev) => {
        if (!(temp_key in prev)) {
          return prev;
        }

        const next = { ...prev };
        delete next[temp_key];

        return next;
      });
    },
    [revoke_preview_url],
  );

  /**
   * Cancela una subida y elimina inmediatamente la preview.
   */
  const handle_remove_pending = useCallback(
    (temp_key: string) => {
      cancelled_upload_keys_ref.current.add(temp_key);

      remove_pending_item(temp_key);
    },
    [remove_pending_item],
  );

  const pending_items_ref = useRef(pending_items);

  useEffect(() => {
    pending_items_ref.current = pending_items;
  }, [pending_items]);

  /**
   * Limpieza de blob URLs solo al desmontar (no al cambiar pending_items).
   */
  useEffect(() => {
    return () => {
      for (const item of pending_items_ref.current) {
        revoke_preview_url(item.preview_url);
      }
      for (const image of value_ref.current) {
        if (image.preview_url?.startsWith("blob:")) {
          revoke_preview_url(image.preview_url);
        }
      }
    };
  }, [revoke_preview_url]);

  /**
   * Orden de selección por `upload_id`: las subidas terminan en cualquier
   * orden, pero la galería respeta el orden en que se eligieron las fotos.
   */
  const selection_sequence_by_upload_id_ref = useRef(new Map<string, number>());
  const next_selection_sequence_ref = useRef(0);

  const append_committed_image = useCallback(
    (
      image: {
        path?: string;
        upload_id?: string;
        preview_url?: string;
        expires_at?: string;
      },
      selection_sequence?: number,
    ) => {
      const sorted = normalize_vehicle_images(value_ref.current);
      const sequences = selection_sequence_by_upload_id_ref.current;

      if (image.upload_id && selection_sequence !== undefined) {
        sequences.set(image.upload_id, selection_sequence);
      }

      // Antes de la primera foto ya subida que se eligió después; si no, al final.
      const insert_at =
        selection_sequence === undefined
          ? -1
          : sorted.findIndex((existing) => {
              const existing_sequence = existing.upload_id
                ? sequences.get(existing.upload_id)
                : undefined;
              return (
                existing_sequence !== undefined &&
                existing_sequence > selection_sequence
              );
            });

      const with_new = [...sorted];
      with_new.splice(insert_at === -1 ? sorted.length : insert_at, 0, {
        ...image,
        order: 0,
      });

      const next: VehicleFormImage[] = with_new.map((item, index) => ({
        ...item,
        order: index,
      }));

      value_ref.current = next;

      onChange?.(next);
    },
    [onChange],
  );

  const commit_remove_committed = useCallback(
    (matcher: { path?: string; upload_id?: string; id?: string }) => {
      const next = normalize_vehicle_images(
        value_ref.current.filter((image) => {
          if (matcher.id) {
            return image.id !== matcher.id;
          }
          if (matcher.upload_id) {
            return image.upload_id !== matcher.upload_id;
          }
          if (matcher.path) {
            return image.path !== matcher.path;
          }
          return true;
        }),
      );

      value_ref.current = next;

      onChange?.(next);
    },
    [onChange],
  );

  const handle_click_remove_committed = useCallback(
    async (image: VehicleFormImage) => {
      const lock_key = image.upload_id ?? image.path ?? image.id ?? "";
      if (!lock_key || locked_remove_paths_ref.current.has(lock_key)) {
        return;
      }

      // Solo upload_id: aún no hay path público; quitar del form y liberar blob.
      if (image.upload_id && !image.path) {
        locked_remove_paths_ref.current.add(lock_key);
        set_paths_removing((previous) => {
          const next = new Set(previous);
          next.add(lock_key);
          return next;
        });
        try {
          if (image.preview_url) {
            revoke_preview_url(image.preview_url);
          }
          commit_remove_committed({ upload_id: image.upload_id });
        } finally {
          locked_remove_paths_ref.current.delete(lock_key);
          set_paths_removing((previous) => {
            const next = new Set(previous);
            next.delete(lock_key);
            return next;
          });
        }
        return;
      }

      const compound_path = normalize_compound_storage_path(image.path ?? "");
      let bucket_name: ReturnType<
        typeof split_storage_compound_path
      >["bucket_name"];
      let object_key: string;
      let should_remove_from_storage = Boolean(compound_path);

      if (should_remove_from_storage) {
        try {
          ({ bucket_name, object_key } =
            split_storage_compound_path(compound_path));
        } catch (error) {
          if (image.id) {
            should_remove_from_storage = false;
          } else if (image.upload_id) {
            locked_remove_paths_ref.current.add(lock_key);
            set_paths_removing((previous) => {
              const next = new Set(previous);
              next.add(lock_key);
              return next;
            });
            try {
              if (image.preview_url) {
                revoke_preview_url(image.preview_url);
              }
              commit_remove_committed({ upload_id: image.upload_id });
            } finally {
              locked_remove_paths_ref.current.delete(lock_key);
              set_paths_removing((previous) => {
                const next = new Set(previous);
                next.delete(lock_key);
                return next;
              });
            }
            return;
          } else {
            toast.error(
              error instanceof Error
                ? error.message
                : "Ruta de imagen no válida.",
            );
            return;
          }
        }
      } else if (image.id) {
        should_remove_from_storage = false;
      } else if (image.upload_id) {
        locked_remove_paths_ref.current.add(lock_key);
        set_paths_removing((previous) => {
          const next = new Set(previous);
          next.add(lock_key);
          return next;
        });
        try {
          if (image.preview_url) {
            revoke_preview_url(image.preview_url);
          }
          commit_remove_committed({ upload_id: image.upload_id });
        } finally {
          locked_remove_paths_ref.current.delete(lock_key);
          set_paths_removing((previous) => {
            const next = new Set(previous);
            next.delete(lock_key);
            return next;
          });
        }
        return;
      } else {
        toast.error("Ruta de imagen no válida.");
        return;
      }

      locked_remove_paths_ref.current.add(lock_key);

      set_paths_removing((previous) => {
        const next = new Set(previous);

        next.add(lock_key);

        return next;
      });

      try {
        if (image.id) {
          const remove_result = await vehicleService.vehicles.removeImage(
            image.id,
          );
          if (!remove_result.ok) {
            toast.error("No se pudo eliminar la imagen del vehículo.");
            return;
          }
        }

        if (should_remove_from_storage) {
          const result = await filesService.removeStoredFiles({
            bucket_name: bucket_name!,
            paths: [object_key!],
          });

          if (!result.ok) {
            console.error(result.message);
            toast.error("No se pudo eliminar el archivo del almacén.");
            return;
          }
        }

        if (image.preview_url) {
          revoke_preview_url(image.preview_url);
        }
        if (image.path) {
          commit_remove_committed({ path: image.path });
        } else if (image.upload_id) {
          commit_remove_committed({ upload_id: image.upload_id });
        } else if (image.id) {
          commit_remove_committed({ id: image.id });
        }
      } finally {
        locked_remove_paths_ref.current.delete(lock_key);

        set_paths_removing((previous) => {
          const next = new Set(previous);

          next.delete(lock_key);

          return next;
        });
      }
    },
    [commit_remove_committed, revoke_preview_url],
  );

  const reorder_committed = useCallback(
    (from_index: number, to_index: number) => {
      if (from_index === to_index) return;

      const sorted = normalize_vehicle_images(value_ref.current);

      if (
        from_index < 0 ||
        from_index >= sorted.length ||
        to_index < 0 ||
        to_index >= sorted.length
      ) {
        return;
      }

      const copy = [...sorted];

      const [moved] = copy.splice(from_index, 1);

      copy.splice(to_index, 0, moved);

      const next = copy.map((image, index) => ({
        ...image,
        order: index,
      }));

      value_ref.current = next;

      onChange?.(next);
    },
    [onChange],
  );
  /**
   * Sube una imagen usando el nuevo flujo: signed URL → PUT → confirm → commit upload_id.
   */
  const run_upload = useCallback(
    async (temp_key: string, original_file: File) => {
      // El contador se incrementa al encolar (handleAddedFiles) para que las
      // subidas en espera también protejan `value_ref`.
      try {
        // 0. Reducir y recomprimir en el navegador (sin GPS); si el navegador no
        //    puede decodificarla (p. ej. HEIC fuera de Safari) se sube el original.
        const file = await prepareImageForUpload(original_file, {
          maxLongSide: UPLOAD_IMAGE_MAX_LONG_SIDE,
        });

        // 1. Solicitar signed URL + upload_id
        const resolved_mime_type = infer_mime_type_from_file(file);

        const upload_response = await filesService.requestTempImageUpload({
          mime_type: resolved_mime_type,
          original_filename: file.name,
          size_bytes: file.size,
        });
        if (cancelled_upload_keys_ref.current.has(temp_key)) {
          cancelled_upload_keys_ref.current.delete(temp_key);
          return;
        }

        if (!upload_response) {
          setPendingItems((prev) =>
            prev.map((item) =>
              item.temp_key === temp_key ? { ...item, status: "failed" } : item,
            ),
          );
          toast.error(`No se pudo iniciar la subida de ${original_file.name}`);
          return;
        }

        // Actualizar pending item con upload_id
        setPendingItems((prev) =>
          prev.map((item) =>
            item.temp_key === temp_key
              ? { ...item, upload_id: upload_response.upload_id }
              : item,
          ),
        );

        // 2. PUT con progreso
        const upload_success = await filesService.uploadToSignedUrl(
          upload_response.signed_url,
          file,
          resolved_mime_type,
          (progress) => {
            set_upload_progress((prev) => ({ ...prev, [temp_key]: progress }));
          },
        );
        if (cancelled_upload_keys_ref.current.has(temp_key)) {
          cancelled_upload_keys_ref.current.delete(temp_key);
          return;
        }

        if (!upload_success) {
          setPendingItems((prev) =>
            prev.map((item) =>
              item.temp_key === temp_key ? { ...item, status: "failed" } : item,
            ),
          );
          toast.error(`No se pudo subir ${original_file.name}`);
          return;
        }

        // 3. Confirmar
        setPendingItems((prev) =>
          prev.map((item) =>
            item.temp_key === temp_key
              ? { ...item, status: "confirming" }
              : item,
          ),
        );

        const confirm_response = await filesService.confirmTempImageUpload(
          upload_response.upload_id,
        );
        if (cancelled_upload_keys_ref.current.has(temp_key)) {
          cancelled_upload_keys_ref.current.delete(temp_key);
          return;
        }

        if (!confirm_response) {
          setPendingItems((prev) =>
            prev.map((item) =>
              item.temp_key === temp_key ? { ...item, status: "failed" } : item,
            ),
          );
          toast.error(`No se pudo confirmar ${original_file.name}`);
          return;
        }

        // 4. Commit: preferir la URL GET firmada del confirm (sobrevive a una
        //    recarga del borrador). Si el backend no la envía, conservar el blob local.
        const pending = pending_items_ref.current.find(
          (item) => item.temp_key === temp_key,
        );
        const signed_preview_url = confirm_response.preview_url;
        if (signed_preview_url) {
          setPendingItems((prev) =>
            prev.map((item) =>
              item.temp_key === temp_key
                ? {
                    ...item,
                    preview_url: signed_preview_url,
                    preview_loading: false,
                    preview_awaits_server: false,
                  }
                : item,
            ),
          );
        }
        append_committed_image(
          {
            upload_id: upload_response.upload_id,
            preview_url: signed_preview_url ?? pending?.preview_url,
            expires_at: confirm_response.expires_at,
          },
          pending?.selection_sequence,
        );

        // 5. Quitar de pending. El blob solo se conserva si committed lo usa.
        remove_pending_item(temp_key, Boolean(signed_preview_url));
      } catch (error) {
        console.error(error);

        setPendingItems((prev) =>
          prev.map((item) =>
            item.temp_key === temp_key ? { ...item, status: "failed" } : item,
          ),
        );

        toast.error(`No se pudo subir ${original_file.name}`);
      } finally {
        in_flight_uploads_ref.current -= 1;
      }
    },
    [append_committed_image, remove_pending_item],
  );

  /**
   * Recibe los archivos seleccionados y crea las previews
   * ANTES de comenzar la subida.
   */
  const handleAddedFiles = useCallback(
    (file_list: FileList | null) => {
      if (!file_list?.length) return;
      // El límite cuenta las fotos ya añadidas y las que siguen subiendo.
      const remaining_slots = maxImages
        ? Math.max(
            maxImages -
              value_ref.current.length -
              pending_items_ref.current.length,
            0,
          )
        : undefined;
      if (remaining_slots !== undefined && file_list.length > remaining_slots) {
        toast.warning(
          remaining_slots === 0
            ? `Ya has alcanzado el máximo de ${maxImages} imágenes`
            : `Solo se agregarán ${remaining_slots} imágenes (máximo ${maxImages})`,
          {
            position: "bottom-center",
          },
        );
      }
      const files = Array.from(file_list)
        .filter(is_valid_image_file)
        .slice(0, remaining_slots);

      if (!files.length) return;

      const new_pending: PendingItem[] = files.map((file) => ({
        temp_key: crypto.randomUUID(),
        selection_sequence: next_selection_sequence_ref.current++,
        file,
        preview_url: "",
        preview_loading: true,
        status: "uploading",
      }));

      setPendingItems((prev) => [...prev, ...new_pending]);

      set_upload_progress((prev) => {
        const next = { ...prev };

        for (const item of new_pending) {
          next[item.temp_key] = 0;
        }

        return next;
      });

      new_pending.forEach((item) => {
        void (async () => {
          const previewResult = await createVehicleImagePreviewUrl(item.file);
          setPendingItems((prev) =>
            prev.map((pending) =>
              pending.temp_key === item.temp_key
                ? {
                    ...pending,
                    preview_url: previewResult.previewUrl ?? "",
                    preview_loading: false,
                    preview_awaits_server:
                      previewResult.previewUrl === null &&
                      fileNeedsClientHeicPreview(item.file),
                  }
                : pending,
            ),
          );
        })();

        in_flight_uploads_ref.current += 1;
        void upload_limiter_ref.current(() => run_upload(item.temp_key, item.file));
      });
    },
    [run_upload, maxImages],
  );

  const handle_drop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();

      drag_depth_ref.current = 0;

      setIsDragging(false);

      handleAddedFiles(e.dataTransfer.files);
    },
    [handleAddedFiles],
  );

  const handle_drag_over = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handle_drag_enter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    drag_depth_ref.current += 1;

    setIsDragging(true);
  }, []);

  const handle_drag_leave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    drag_depth_ref.current -= 1;

    if (drag_depth_ref.current <= 0) {
      drag_depth_ref.current = 0;

      setIsDragging(false);
    }
  }, []);

  const handle_drop_zone_click = useCallback(() => {
    file_input_ref.current?.click();
  }, []);

  const handle_drop_zone_key_down = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();

        handle_drop_zone_click();
      }
    },
    [handle_drop_zone_click],
  );

  const committed_ids = committed_sorted.map(get_vehicle_image_key);

  const handle_sort_end = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;

    reorder_committed(
      committed_ids.indexOf(String(active.id)),
      committed_ids.indexOf(String(over.id)),
    );
  };

  const input_id = `${form_field_id}-file-input`;

  const has_gallery = committed_sorted.length > 0 || pending_items.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <div
        role="button"
        tabIndex={0}
        aria-label="Zona para arrastrar imágenes o abrir selector de archivos"
        onKeyDown={handle_drop_zone_key_down}
        onDrop={handle_drop}
        onDragOver={handle_drag_over}
        onDragEnter={handle_drag_enter}
        onDragLeave={handle_drag_leave}
        onClick={handle_drop_zone_click}
        className={cn(
          "relative cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          is_dragging
            ? "scale-[1.02] border-primary bg-primary/10"
            : "border-muted-foreground/40 hover:border-muted-foreground hover:bg-muted/50",
        )}
      >
        <input
          id={input_id}
          ref={file_input_ref}
          type="file"
          multiple
          accept={file_input_accept}
          onChange={(e) => {
            handleAddedFiles(e.target.files);

            e.target.value = "";
          }}
          className="sr-only"
        />

        <div className="pointer-events-none flex flex-col items-center gap-4">
          <div
            className={cn(
              "rounded-full p-4 transition-colors",
              is_dragging
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-foreground",
            )}
          >
            {is_dragging ? (
              <ImagePlus className="h-8 w-8" aria-hidden />
            ) : (
              <Upload className="h-8 w-8" aria-hidden />
            )}
          </div>

          <div>
            <p className="font-semibold text-foreground">
              {is_dragging
                ? "Suelta las fotos aquí"
                : "Arrastra y suelta tus fotos"}
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              o haz clic para seleccionar archivos
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {["JPG", "PNG", "WEBP", "AVIF", "HEIC"].map((label) => (
              <span
                key={label}
                className="rounded-full border border-border bg-muted px-3 py-1 text-xs text-foreground"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <p
        className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm leading-relaxed text-muted-foreground"
        role="note"
      >
        Tras publicar optimizamos tus fotos para que el anuncio cargue rápido y
        se vea nítido en cualquier pantalla. Pueden tardar hasta 5 minutos en
        mostrarse; el anuncio ya estará activo y merecerá la pena la espera.
      </p>

      {committed_sorted.length > 1 ? (
        <p className="-mb-3 text-sm text-muted-foreground">
          Arrastra cualquier foto para cambiar el orden. La primera es la imagen
          principal.
        </p>
      ) : null}

      {has_gallery ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handle_sort_end}
          accessibility={{
            announcements: build_reorder_announcements(committed_ids),
            screenReaderInstructions: REORDER_SCREEN_READER_INSTRUCTIONS,
          }}
        >
          <SortableContext items={committed_ids} strategy={rectSortingStrategy}>
            <ul
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
              aria-label="Galería de imágenes del vehículo"
            >
              {committed_sorted.map((image, index) => {
                const is_first_image = featureFirstImage && index === 0;
                const image_key = get_vehicle_image_key(image);
                const image_src =
                  image.preview_url || getImageUrl(image.path ?? "");
                const is_removing = paths_removing.has(image_key);

                return (
                  <SortableImageTile
                    key={image_key}
                    id={image_key}
                    disabled={is_removing}
                    label={`Imagen ${index + 1} de ${committed_sorted.length}`}
                    className={
                      is_first_image
                        ? "border-primary ring-2 ring-primary/20"
                        : "border-border"
                    }
                  >
                    <img
                      src={image_src}
                      alt=""
                      className="pointer-events-none size-full object-cover"
                      draggable={false}
                    />

                    {is_first_image ? (
                      <div className="absolute bottom-2 left-2 z-10">
                        <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground shadow-sm">
                          Imagen principal
                        </span>
                      </div>
                    ) : null}

                    {/* Pista visual: toda la foto es arrastrable, no solo el icono. */}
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
                      disabled={is_removing}
                      className="absolute right-2 top-2 text-destructive hover:text-destructive-foreground"
                      // No debe iniciar el arrastre de la foto que lo contiene.
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();

                        void handle_click_remove_committed(image);
                      }}
                      aria-busy={is_removing}
                      aria-label={
                        is_removing ? "Eliminando imagen…" : "Quitar imagen"
                      }
                    >
                      {is_removing ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Trash2 className="size-4" aria-hidden />
                      )}
                    </Button>
                  </SortableImageTile>
                );
              })}

              {pending_items.map((item) => {
                const progress = upload_progress[item.temp_key] ?? 0;

                const is_uploading = item.status === "uploading";
                const is_confirming = item.status === "confirming";
                const is_failed = item.status === "failed";

                return (
                  <li
                    key={item.temp_key}
                    className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted"
                    aria-busy={is_uploading || is_confirming}
                    aria-label={
                      is_failed
                        ? `Error al subir ${item.file.name}`
                        : is_confirming
                          ? `Confirmando ${item.file.name}`
                          : is_uploading
                            ? `Subiendo ${item.file.name}`
                            : `${item.file.name} subida`
                    }
                  >
                    {item.preview_url ? (
                      <Image
                        width={100}
                        height={100}
                        unoptimized
                        src={item.preview_url}
                        alt={item.file.name}
                        className={cn(
                          "size-full object-cover transition-all duration-300",
                          (is_uploading || is_confirming) && "scale-[1.01]",
                          is_failed && "opacity-50 grayscale",
                        )}
                        draggable={false}
                      />
                    ) : (
                      <div className="flex size-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
                        <Loader2 className="size-6 animate-spin" aria-hidden />
                        <span className="px-2 text-center text-[10px] leading-tight">
                          {item.preview_loading
                            ? "Preparando vista previa…"
                            : item.preview_awaits_server
                              ? "Vista previa al confirmar…"
                              : "Vista previa no disponible"}
                        </span>
                      </div>
                    )}

                    {/* Barra de progreso */}
                    {is_uploading && (
                      <div className="absolute inset-x-0 bottom-0 bg-black/60 p-2">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <p className="mt-1 text-center text-xs text-white">
                          {progress}%
                        </p>
                      </div>
                    )}

                    {/* Indicador de confirmación */}
                    {is_confirming && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                        <div className="flex flex-col items-center gap-2 text-white">
                          <Loader2
                            className="size-6 animate-spin"
                            aria-hidden
                          />
                          <p className="text-xs">Confirmando...</p>
                        </div>
                      </div>
                    )}

                    {/* Indicador de error */}
                    {is_failed && (
                      <div className="absolute inset-0 flex items-center justify-center bg-red-900/60">
                        <p className="text-xs font-semibold text-white">
                          Error
                        </p>
                      </div>
                    )}

                    <Button
                      type="button"
                      size="icon-sm"
                      variant="destructive"
                      className="absolute right-2 top-2 z-10 rounded-full text-white shadow-md"
                      onClick={(e) => {
                        e.stopPropagation();

                        handle_remove_pending(item.temp_key);
                      }}
                      aria-label={`Cancelar subida de ${item.file.name}`}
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

      {committed_sorted.length > 1 ? (
        <p className="text-sm text-muted-foreground">
          Usa el asa de cada imagen para arrastrarla y cambiar el orden.
        </p>
      ) : null}

      <Button
        type="button"
        variant="default"
        className="w-full gap-2"
        onClick={() => file_input_ref.current?.click()}
      >
        <Camera className="h-5 w-5" aria-hidden />
        Tomar foto o subir archivo
      </Button>
    </div>
  );
};
