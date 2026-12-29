export type UiDensity = "compact" | "comfortable" | "spacious";
export type UiFontPreset = "system" | "segoe" | "inter" | "mono" | "custom";

export interface UiColors {
  canvas: string;
  surface: string;
  elevated: string;
  border: string;
  text: string;
  textMuted: string;
  gold: string;
  cyan: string;
}

export interface UiSettings {
  version: 1;
  scale: number;
  density: UiDensity;
  fontPreset: UiFontPreset;
  customFont: string;
  maxContentWidth: number;
  thumbSize: number;
  borderRadius: number;
  windowWidth: number;
  windowHeight: number;
  ordersCacheTtlSec: number;
  colors: UiColors;
}

export interface UiThemePreset {
  id: string;
  label: string;
  colors: UiColors;
}

export const UI_SETTINGS_STORAGE_KEY = "wfm_helper_ui_settings_v1";

export const UI_THEME_PRESETS: UiThemePreset[] = [
  {
    id: "orokin-dark",
    label: "Orokin Dark",
    colors: {
      canvas: "#0b0f17",
      surface: "#121826",
      elevated: "#1a2335",
      border: "#263147",
      text: "#e2e8f0",
      textMuted: "#94a3b8",
      gold: "#d4af37",
      cyan: "#38bdf8",
    },
  },
  {
    id: "void-slate",
    label: "Void Slate",
    colors: {
      canvas: "#0f1115",
      surface: "#171a21",
      elevated: "#212631",
      border: "#2f3646",
      text: "#edf2f7",
      textMuted: "#a0aec0",
      gold: "#eab308",
      cyan: "#2dd4bf",
    },
  },
  {
    id: "high-contrast",
    label: "High Contrast",
    colors: {
      canvas: "#000000",
      surface: "#0d0d10",
      elevated: "#18181f",
      border: "#4b5563",
      text: "#ffffff",
      textMuted: "#cbd5e1",
      gold: "#ffd700",
      cyan: "#38e8ff",
    },
  },
  {
    id: "corpus-steel",
    label: "Corpus Steel",
    colors: {
      canvas: "#0a1019",
      surface: "#111b2a",
      elevated: "#19283d",
      border: "#28405f",
      text: "#e6f1ff",
      textMuted: "#8ea8c7",
      gold: "#f0c35a",
      cyan: "#60a5fa",
    },
  },
];

export const DEFAULT_UI_SETTINGS: UiSettings = {
  version: 1,
  scale: 1.11,
  density: "comfortable",
  fontPreset: "mono",
  customFont: "",
  maxContentWidth: 0,
  thumbSize: 64,
  borderRadius: 5,
  windowWidth: 1160,
  windowHeight: 820,
  ordersCacheTtlSec: 60,
  colors: { ...UI_THEME_PRESETS[0].colors },
};

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function validHex(value: unknown, fallback: string): string {
  if (typeof value === "string" && HEX_COLOR_RE.test(value.trim())) {
    return value.trim().toLowerCase();
  }
  return fallback;
}

function isDensity(value: unknown): value is UiDensity {
  return value === "compact" || value === "comfortable" || value === "spacious";
}

function isFontPreset(value: unknown): value is UiFontPreset {
  return (
    value === "system" ||
    value === "segoe" ||
    value === "inter" ||
    value === "mono" ||
    value === "custom"
  );
}

export function resolveFontFamily(settings: UiSettings): string {
  switch (settings.fontPreset) {
    case "segoe":
      return '"Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif';
    case "inter":
      return '"Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif';
    case "mono":
      return 'ui-monospace, "Cascadia Mono", "Consolas", monospace';
    case "custom": {
      const trimmed = settings.customFont.trim();
      if (trimmed.length > 0) {
        return `${trimmed}, "Segoe UI", sans-serif`;
      }
      return '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    }
    case "system":
    default:
      return '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  }
}

export function parseUiSettings(raw: string): UiSettings {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") {
    return { ...DEFAULT_UI_SETTINGS, colors: { ...DEFAULT_UI_SETTINGS.colors } };
  }
  const obj = parsed as Record<string, unknown>;
  const colorsObj =
    obj.colors && typeof obj.colors === "object"
      ? (obj.colors as Record<string, unknown>)
      : {};

  const rawMaxW =
    typeof obj.maxContentWidth === "number" && Number.isFinite(obj.maxContentWidth)
      ? obj.maxContentWidth
      : DEFAULT_UI_SETTINGS.maxContentWidth;
  const maxContentWidth = rawMaxW === 0 ? 0 : Math.round(clampNumber(rawMaxW, 960, 1800, 1200));

  return {
    version: 1,
    scale: Number(clampNumber(obj.scale, 0.85, 1.5, DEFAULT_UI_SETTINGS.scale).toFixed(2)),
    density: isDensity(obj.density) ? obj.density : DEFAULT_UI_SETTINGS.density,
    fontPreset: isFontPreset(obj.fontPreset) ? obj.fontPreset : DEFAULT_UI_SETTINGS.fontPreset,
    customFont: typeof obj.customFont === "string" ? obj.customFont.slice(0, 120) : "",
    maxContentWidth,
    thumbSize: Math.round(clampNumber(obj.thumbSize, 32, 64, DEFAULT_UI_SETTINGS.thumbSize)),
    borderRadius: Math.round(
      clampNumber(obj.borderRadius, 0, 16, DEFAULT_UI_SETTINGS.borderRadius),
    ),
    windowWidth: Math.round(
      clampNumber(obj.windowWidth, 820, 3840, DEFAULT_UI_SETTINGS.windowWidth),
    ),
    windowHeight: Math.round(
      clampNumber(obj.windowHeight, 620, 2160, DEFAULT_UI_SETTINGS.windowHeight),
    ),
    ordersCacheTtlSec: Math.round(
      clampNumber(obj.ordersCacheTtlSec, 15, 300, DEFAULT_UI_SETTINGS.ordersCacheTtlSec),
    ),
    colors: {
      canvas: validHex(colorsObj.canvas, DEFAULT_UI_SETTINGS.colors.canvas),
      surface: validHex(colorsObj.surface, DEFAULT_UI_SETTINGS.colors.surface),
      elevated: validHex(colorsObj.elevated, DEFAULT_UI_SETTINGS.colors.elevated),
      border: validHex(colorsObj.border, DEFAULT_UI_SETTINGS.colors.border),
      text: validHex(colorsObj.text, DEFAULT_UI_SETTINGS.colors.text),
      textMuted: validHex(colorsObj.textMuted, DEFAULT_UI_SETTINGS.colors.textMuted),
      gold: validHex(colorsObj.gold, DEFAULT_UI_SETTINGS.colors.gold),
      cyan: validHex(colorsObj.cyan, DEFAULT_UI_SETTINGS.colors.cyan),
    },
  };
}

export function serializeUiSettings(settings: UiSettings): string {
  return JSON.stringify(settings, null, 2);
}

export function applyUiSettingsToDom(settings: UiSettings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--ui-scale", String(settings.scale));
  root.style.setProperty("--ui-font-family", resolveFontFamily(settings));
  root.style.setProperty("--ui-canvas", settings.colors.canvas);
  root.style.setProperty("--ui-surface", settings.colors.surface);
  root.style.setProperty("--ui-elevated", settings.colors.elevated);
  root.style.setProperty("--ui-border", settings.colors.border);
  root.style.setProperty("--ui-text", settings.colors.text);
  root.style.setProperty("--ui-text-muted", settings.colors.textMuted);
  root.style.setProperty("--ui-gold", settings.colors.gold);
  root.style.setProperty("--ui-cyan", settings.colors.cyan);
  root.style.setProperty("--ui-radius", `${settings.borderRadius}px`);
  root.style.setProperty(
    "--ui-max-width",
    settings.maxContentWidth === 0 ? "100%" : `${settings.maxContentWidth}px`,
  );
  root.style.setProperty("--ui-thumb-size", `${settings.thumbSize}px`);

  const rowPy =
    settings.density === "compact"
      ? "0.35rem"
      : settings.density === "spacious"
        ? "0.75rem"
        : "0.52rem";
  const cardP =
    settings.density === "compact"
      ? "0.625rem"
      : settings.density === "spacious"
        ? "1rem"
        : "0.8rem";

  root.style.setProperty("--ui-row-py", rowPy);
  root.style.setProperty("--ui-card-p", cardP);
}

export function loadLocalUiSettings(): UiSettings {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ...DEFAULT_UI_SETTINGS, colors: { ...DEFAULT_UI_SETTINGS.colors } };
    }
    const raw = window.localStorage.getItem(UI_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_UI_SETTINGS, colors: { ...DEFAULT_UI_SETTINGS.colors } };
    }
    return parseUiSettings(raw);
  } catch {
    return { ...DEFAULT_UI_SETTINGS, colors: { ...DEFAULT_UI_SETTINGS.colors } };
  }
}

export function saveLocalUiSettings(settings: UiSettings): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(UI_SETTINGS_STORAGE_KEY, serializeUiSettings(settings));
    }
  } catch {
    // Non-fatal
  }
}
