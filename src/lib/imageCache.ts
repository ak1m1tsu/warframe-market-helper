import * as ipc from "./ipc";

const WFM_ASSETS_BASE = "https://warframe.market/static/assets/";

const memoryUrls = new Map<string, string>();
const inFlight = new Map<string, Promise<string | null>>();

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function detectImageMime(bytes: Uint8Array): string {
  if (bytes.length >= 12) {
    // RIFF....WEBP
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return "image/webp";
    }
  }
  if (bytes.length >= 8) {
    // PNG signature
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return "image/png";
    }
  }
  if (bytes.length >= 3) {
    // JPEG signature
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return "image/jpeg";
    }
    // GIF signature
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
      return "image/gif";
    }
  }
  return "image/png";
}

function directUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  return `${WFM_ASSETS_BASE}${path.replace(/^\/+/, "")}`;
}

export function loadItemImageUrl(
  thumb?: string | null,
  icon?: string | null,
  subIcon?: string | null,
): Promise<string | null> {
  const cleanSubIcon = subIcon?.trim() || null;
  const cleanThumb = thumb?.trim() || null;
  const cleanIcon = icon?.trim() || null;
  if (!cleanSubIcon && !cleanThumb && !cleanIcon) {
    return Promise.resolve(null);
  }

  const key = `${cleanSubIcon ?? ""}|${cleanThumb ?? ""}|${cleanIcon ?? ""}`;
  const cached = memoryUrls.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  const existing = inFlight.get(key);
  if (existing) {
    return existing;
  }

  if (!isTauriRuntime()) {
    const url = directUrl((cleanSubIcon ?? cleanThumb ?? cleanIcon) as string);
    memoryUrls.set(key, url);
    return Promise.resolve(url);
  }

  const promise = (async () => {
    try {
      const buffer = await ipc.getCachedImage(cleanThumb, cleanIcon, cleanSubIcon);
      const bytes = new Uint8Array(buffer);
      if (bytes.length === 0) return null;
      const blob = new Blob([bytes], { type: detectImageMime(bytes) });
      const blobUrl = URL.createObjectURL(blob);
      memoryUrls.set(key, blobUrl);
      return blobUrl;
    } catch {
      return null;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise);
  return promise;
}

export function clearMemoryImageCache(): void {
  for (const url of memoryUrls.values()) {
    if (url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }
  memoryUrls.clear();
  inFlight.clear();
}
