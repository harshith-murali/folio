import { describe, expect, it } from "vitest";
import { detectImage } from "@/lib/images";

const png = (w: number, h: number) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};

describe("detectImage", () => {
  it("reads PNG dimensions", () => expect(detectImage(png(1280, 720))).toEqual({ mime: "image/png", width: 1280, height: 720 }));
  it("reads JPEG SOF dimensions", () => {
    const b = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x01, 0x2c, 0x02, 0x58, 3, 0, 0, 0, 0]);
    expect(detectImage(b)).toEqual({ mime: "image/jpeg", width: 600, height: 300 });
  });
  it("recognizes WebP", () => {
    const b = new Uint8Array(30);
    b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58]);
    b.set([99, 0, 0, 49, 0, 0], 24);
    expect(detectImage(b)).toEqual({ mime: "image/webp", width: 100, height: 50 });
  });
  it("rejects SVG/HTML disguised as images", () => {
    expect(detectImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectImage(new TextEncoder().encode("<html><script>"))).toBeNull();
  });
});
