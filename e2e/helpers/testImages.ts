import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

/** Directorio por defecto con fotos reales de prueba (mezcla JPG + HEIC de iPhone). */
export const DEFAULT_E2E_IMAGE_DIR = "/Users/irvinpincay/Downloads/tucson";

const IMAGE_EXTENSIONS = /\.(webp|jpe?g|png|avif|heic|heif)$/i;

export const getE2eImageDir = (): string =>
  process.env.E2E_IMAGE_DIR ?? DEFAULT_E2E_IMAGE_DIR;

/** Todas las imágenes del directorio de pruebas, ordenadas por nombre. */
export const listE2eTestImages = (): string[] => {
  const dir = getE2eImageDir();

  if (!existsSync(dir)) {
    throw new Error(
      `E2E_IMAGE_DIR no existe: ${dir}. Crea la carpeta o define la variable en \`.env.e2e\`.`,
    );
  }

  return readdirSync(dir)
    .filter((name) => IMAGE_EXTENSIONS.test(name))
    .sort((a, b) => a.localeCompare(b, "es"))
    .map((name) => path.join(dir, name));
};

const normalizedExtension = (filePath: string): string => {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpeg") return ".jpg";
  if (ext === ".heif") return ".heic";
  return ext;
};

/**
 * Selecciona `count` imágenes alternando por formato (round-robin entre extensiones),
 * para que cada run cubra JPG y HEIC (y cualquier otro formato presente).
 */
export const getE2eTestImagePaths = (minCount = 3): string[] => {
  const all = listE2eTestImages();

  if (all.length < minCount) {
    throw new Error(
      `Se necesitan al menos ${minCount} imágenes en ${getE2eImageDir()} (hay ${all.length}).`,
    );
  }

  const groups = new Map<string, string[]>();
  for (const file of all) {
    const ext = normalizedExtension(file);
    groups.set(ext, [...(groups.get(ext) ?? []), file]);
  }

  const queues = [...groups.values()];
  const picked: string[] = [];
  while (picked.length < minCount) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next && picked.length < minCount) picked.push(next);
    }
  }

  return picked;
};

/** Formatos (extensión normalizada) presentes en una selección. */
export const imageFormatsOf = (paths: string[]): string[] =>
  [...new Set(paths.map(normalizedExtension))].sort();
