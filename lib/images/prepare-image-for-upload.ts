/**
 * Shrinks an image in the browser before upload: applies EXIF orientation,
 * resizes to a maximum long side (never upscales) and re-encodes. Re-encoding
 * drops EXIF metadata, including GPS location.
 *
 * Never throws: when the browser cannot decode the file (e.g. HEIC outside
 * Safari) or encoding fails, the original file is returned and the backend
 * handles it as before.
 */

/** Vehicle photos, chat, support and banners (the backend stores 1920px). */
export const UPLOAD_IMAGE_MAX_LONG_SIDE = 1920;
/** Avatars and logos are shown small. */
export const UPLOAD_AVATAR_MAX_LONG_SIDE = 1024;

const DEFAULT_QUALITY = 0.8;

const RECODABLE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export interface PrepareImageOptions {
  maxLongSide: number;
  /**
   * Keep the original format (JPEG/PNG/WebP). Needed when the storage key or
   * content type were already derived from the original file.
   */
  keepFormat?: boolean;
  quality?: number;
}

function normalize_type(type: string): string {
  const lower = type.toLowerCase();
  return lower === "image/jpg" ? "image/jpeg" : lower;
}

function rename(file_name: string, type: string): string {
  const extension = EXTENSION_BY_TYPE[type] ?? "jpg";
  const base = file_name.replace(/\.[^./]+$/, "") || `image-${Date.now()}`;
  return `${base}.${extension}`;
}

function resolve_output_type(input_type: string, keep_format: boolean): string | null {
  if (keep_format) {
    return RECODABLE_TYPES.has(input_type) ? input_type : null;
  }
  // PNG may carry transparency; everything else becomes JPEG.
  return input_type === "image/png" ? "image/png" : "image/jpeg";
}

async function encode(
  bitmap: ImageBitmap,
  width: number,
  height: number,
  type: string,
  quality: number,
): Promise<Blob | null> {
  const fill_white = type === "image/jpeg";

  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) return null;
    if (fill_white) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(bitmap, 0, 0, width, height);
    return canvas.convertToBlob({ type, quality });
  }

  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  if (fill_white) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}

export async function prepareImageForUpload(
  file: File,
  options: PrepareImageOptions,
): Promise<File> {
  const input_type = normalize_type(file.type);

  // GIF would lose its animation; non-images are not ours to touch.
  if (!input_type.startsWith("image/") || input_type === "image/gif") {
    return file;
  }
  if (typeof createImageBitmap !== "function") {
    return file;
  }

  const output_type = resolve_output_type(input_type, Boolean(options.keepFormat));
  if (!output_type) {
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });

    const long_side = Math.max(bitmap.width, bitmap.height);
    const scale = long_side > options.maxLongSide ? options.maxLongSide / long_side : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const blob = await encode(
      bitmap,
      width,
      height,
      output_type,
      options.quality ?? DEFAULT_QUALITY,
    );

    // Some browsers silently fall back to PNG for unsupported types.
    if (!blob || blob.type !== output_type) {
      return file;
    }

    // Camera JPEGs may carry GPS, so a re-encoded JPEG always wins. For other
    // formats only keep the result if it is not bigger than the original.
    if (scale === 1 && input_type !== "image/jpeg" && blob.size >= file.size) {
      return file;
    }

    return new File([blob], rename(file.name, output_type), {
      type: output_type,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
