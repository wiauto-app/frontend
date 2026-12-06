import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prepareImageForUpload } from "@/lib/images/prepare-image-for-upload";

interface FakeBitmap {
  width: number;
  height: number;
  close: () => void;
}

let bitmap_size = { width: 4000, height: 3000 };
let encoded_size = 500;
const drawn: { width: number; height: number }[] = [];

class FakeOffscreenCanvas {
  constructor(
    private readonly width: number,
    private readonly height: number,
  ) {}

  getContext() {
    return {
      fillStyle: "",
      fillRect: vi.fn(),
      drawImage: (_image: unknown, _x: number, _y: number, width: number, height: number) => {
        drawn.push({ width, height });
      },
    };
  }

  convertToBlob({ type }: { type: string }) {
    return Promise.resolve(new Blob([new Uint8Array(encoded_size)], { type }));
  }
}

function make_file(type: string, name: string, size = 5_000_000): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe("prepareImageForUpload", () => {
  beforeEach(() => {
    bitmap_size = { width: 4000, height: 3000 };
    encoded_size = 500;
    drawn.length = 0;
    vi.stubGlobal("OffscreenCanvas", FakeOffscreenCanvas);
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(
        (): Promise<FakeBitmap> =>
          Promise.resolve({ ...bitmap_size, close: vi.fn() }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reduce el lado largo y convierte a JPEG", async () => {
    const result = await prepareImageForUpload(make_file("image/jpeg", "IMG_1.JPG"), {
      maxLongSide: 1920,
    });

    expect(drawn[0]).toEqual({ width: 1920, height: 1440 });
    expect(result.type).toBe("image/jpeg");
    expect(result.name).toBe("IMG_1.jpg");
    expect(result.size).toBe(500);
  });

  it("no amplía imágenes pequeñas pero sí recodifica los JPEG (quita EXIF/GPS)", async () => {
    bitmap_size = { width: 800, height: 600 };
    const result = await prepareImageForUpload(make_file("image/jpeg", "small.jpg", 300), {
      maxLongSide: 1920,
    });

    expect(drawn[0]).toEqual({ width: 800, height: 600 });
    expect(result.type).toBe("image/jpeg");
  });

  it("conserva el formato con keepFormat", async () => {
    const result = await prepareImageForUpload(make_file("image/webp", "a.webp"), {
      maxLongSide: 1024,
      keepFormat: true,
    });

    expect(result.type).toBe("image/webp");
    expect(result.name).toBe("a.webp");
  });

  it("mantiene PNG para no perder la transparencia", async () => {
    const result = await prepareImageForUpload(make_file("image/png", "logo.png"), {
      maxLongSide: 1024,
    });

    expect(result.type).toBe("image/png");
  });

  it("no toca GIF ni archivos que no son imágenes", async () => {
    const gif = make_file("image/gif", "anim.gif");
    const pdf = make_file("application/pdf", "doc.pdf");

    expect(await prepareImageForUpload(gif, { maxLongSide: 1920 })).toBe(gif);
    expect(await prepareImageForUpload(pdf, { maxLongSide: 1920 })).toBe(pdf);
  });

  it("devuelve el original si el navegador no puede decodificarla (HEIC)", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(() => Promise.reject(new Error("decode"))));
    const heic = make_file("image/heic", "IMG.HEIC");

    expect(await prepareImageForUpload(heic, { maxLongSide: 1920 })).toBe(heic);
  });

  it("devuelve el original si no se redimensiona y el PNG recodificado pesa más", async () => {
    bitmap_size = { width: 500, height: 500 };
    encoded_size = 2000;
    const png = make_file("image/png", "icon.png", 1000);

    expect(await prepareImageForUpload(png, { maxLongSide: 1024 })).toBe(png);
  });
});
