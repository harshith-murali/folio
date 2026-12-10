"use client";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? res.statusText, data);
  return data as T;
}

export type UploadResult = { id: string; url: string; mimeType: string; width?: number; height?: number; size: number };

/** Uploads an image with progress reporting (fetch can't report upload progress). */
export function uploadImage(file: Blob, itemId: string, onProgress?: (fraction: number) => void, filename = "image") {
  return new Promise<UploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as UploadResult);
      else reject(new ApiError(xhr.status, (xhr.response as { error?: string })?.error ?? "Upload failed"));
    };
    xhr.onerror = () => reject(new ApiError(0, "Network error during upload"));
    const fd = new FormData();
    fd.append("file", file, (file as File).name ?? filename);
    fd.append("itemId", itemId);
    xhr.send(fd);
  });
}

/** Downscales images that exceed the upload limit or are huge, re-encoding as WebP/JPEG. */
export async function prepareImageForUpload(file: Blob, maxBytes: number, maxDim = 4096): Promise<Blob> {
  if (file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const tooBig = file.size > maxBytes || Math.max(bitmap.width, bitmap.height) > maxDim;
  if (!tooBig) {
    bitmap.close();
    return file;
  }
  let scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  for (let attempt = 0; attempt < 5; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.9));
    if (out && out.size <= maxBytes) {
      bitmap.close();
      return out;
    }
    scale *= 0.75;
  }
  bitmap.close();
  return file;
}

/**
 * SVG is never stored (it can carry scripts), so SVG images — e.g. user-inserted .svg files or
 * diagram fallbacks — are rasterized to PNG in the browser before upload.
 */
export async function rasterizeSvg(svg: Blob, maxDim = 4096): Promise<Blob> {
  const url = URL.createObjectURL(svg);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Could not read SVG image"));
      i.src = url;
    });
    const w = img.naturalWidth || 800;
    const h = img.naturalHeight || 600;
    const scale = Math.min(2, maxDim / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!out) throw new Error("Could not convert SVG image");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
