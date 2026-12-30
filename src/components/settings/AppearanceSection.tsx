import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  MessageSquare,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import type { ImageCacheStats } from "../../types/wfm";
import * as ipc from "../../lib/ipc";
import {
  DEFAULT_UI_SETTINGS,
  UI_THEME_PRESETS,
  parseUiSettings,
  serializeUiSettings,
  type UiColors,
  type UiDensity,
  type UiFontPreset,
  type UiSettings,
} from "../../lib/uiSettings";

interface AppearanceSectionProps {
  open: boolean;
  settings: UiSettings;
  savedSettings?: UiSettings;
  saving?: boolean;
  onChange: (next: UiSettings) => void;
  onSave?: (next: UiSettings) => Promise<void>;
  onClearOrdersCache: () => void;
  onClearImageCache: () => Promise<ImageCacheStats>;
  onCopyJson: (json: string) => Promise<void>;
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
}

const COLOR_FIELDS: Array<{ key: keyof UiColors; label: string }> = [
  { key: "canvas", label: "Canvas" },
  { key: "surface", label: "Surface" },
  { key: "elevated", label: "Elevated" },
  { key: "border", label: "Border" },
  { key: "text", label: "Primary Text" },
  { key: "textMuted", label: "Muted Text" },
  { key: "gold", label: "Gold Accent" },
  { key: "cyan", label: "Cyan Accent" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function colorsMatch(a: UiColors, b: UiColors): boolean {
  return (
    a.canvas.toLowerCase() === b.canvas.toLowerCase() &&
    a.surface.toLowerCase() === b.surface.toLowerCase() &&
    a.elevated.toLowerCase() === b.elevated.toLowerCase() &&
    a.border.toLowerCase() === b.border.toLowerCase() &&
    a.text.toLowerCase() === b.text.toLowerCase() &&
    a.textMuted.toLowerCase() === b.textMuted.toLowerCase() &&
    a.gold.toLowerCase() === b.gold.toLowerCase() &&
    a.cyan.toLowerCase() === b.cyan.toLowerCase()
  );
}

export function AppearanceSection({
  open,
  settings,
  savedSettings,
  saving = false,
  onChange,
  onSave,
  onClearOrdersCache,
  onClearImageCache,
  onCopyJson,
  onNotify,
}: AppearanceSectionProps) {
  const [imageStats, setImageStats] = useState<ImageCacheStats | null>(null);
  const [clearingImages, setClearingImages] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    ipc
      .getImageCacheStats()
      .then((stats) => {
        if (active) setImageStats(stats);
      })
      .catch(() => {
        if (active) setImageStats(null);
      });
    return () => {
      active = false;
    };
  }, [open]);

  function update(patch: Partial<UiSettings>) {
    onChange({ ...settings, ...patch });
  }

  function updateColor(key: keyof UiColors, value: string) {
    onChange({
      ...settings,
      colors: { ...settings.colors, [key]: value },
    });
  }

  async function handleCopyJson() {
    const json = serializeUiSettings(settings);
    await onCopyJson(json);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function handleDownloadJson() {
    const json = serializeUiSettings(settings);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "wfm-helper-ui-settings.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify("Downloaded wfm-helper-ui-settings.json", "success");
  }

  function handleApplyImport() {
    try {
      const parsed = parseUiSettings(importText);
      onChange(parsed);
      setImportOpen(false);
      setImportText("");
      onNotify("Imported UI settings.", "success");
    } catch {
      onNotify("Invalid JSON settings format.", "error");
    }
  }

  async function handleClearImages() {
    setClearingImages(true);
    try {
      const stats = await onClearImageCache();
      setImageStats(stats);
      onNotify("Image cache cleared.", "success");
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    } finally {
      setClearingImages(false);
    }
  }

  function handleReset() {
    onChange({
      ...DEFAULT_UI_SETTINGS,
      colors: { ...DEFAULT_UI_SETTINGS.colors },
    });
    onNotify("UI settings reset to defaults.", "info");
  }

  const previewThumb = Math.min(48, Math.max(32, Math.round(settings.thumbSize * 0.72)));
  const isDirty = savedSettings
    ? serializeUiSettings(settings) !== serializeUiSettings(savedSettings)
    : false;

  async function handleSave() {
    if (!onSave) return;
    try {
      await onSave(settings);
    } catch {
      // Parent surfaces error feedback and keeps dirty state for retry.
    }
  }

  return (
    <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
      {onSave && (
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex flex-wrap items-center justify-between gap-3 border border-border bg-canvas/60 px-3.5 py-2.5"
        >
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isDirty ? "bg-online" : "bg-ingame"
              }`}
            />
            <span className={isDirty ? "text-foreground" : "text-muted"}>
              {isDirty ? "Unsaved changes" : "Saved"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1.5 border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-red-500/50 hover:text-red-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !isDirty}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1.5 bg-gold px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Appearance"}
            </button>
          </div>
        </div>
      )}

      {/* Live Theme Preview Card */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
            Live Theme Preview
          </h3>
          <span className="font-mono text-[11px] text-muted">
            {Math.round(settings.scale * 100)}% · {settings.density} · {settings.borderRadius}px radius
          </span>
        </div>

        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="overflow-hidden border border-border bg-surface shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-border/70 bg-elevated/40 px-4 py-2 text-[11px] text-muted">
            <span>Sample Market Order</span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-ingame" />
              <span className="text-foreground">In-Game</span>
            </span>
          </div>

          <div
            style={{
              paddingTop: "var(--ui-row-py)",
              paddingBottom: "var(--ui-row-py)",
            }}
            className="flex flex-wrap items-center justify-between gap-3 px-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                style={{
                  width: `${previewThumb}px`,
                  height: `${previewThumb}px`,
                  borderRadius: "var(--ui-radius)",
                }}
                className="flex shrink-0 items-center justify-center border border-gold/35 bg-elevated text-[11px] font-bold text-gold"
                aria-hidden="true"
              >
                P
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-foreground">
                    Mesa Prime Set
                  </span>
                  <span
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-cyan/40 bg-cyan/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan"
                  >
                    Bulk: 2 / trade
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="text-foreground">TennoPrime_01</span>
                  <span>·</span>
                  <span>Qty 6</span>
                  <span>·</span>
                  <span>Unit 72p</span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="text-right">
                <div className="font-mono text-base font-bold text-gold">
                  144p
                </div>
                <div className="text-[10px] text-muted">total / trade</div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="pointer-events-none flex items-center gap-1 bg-gold px-2.5 py-1.5 text-xs font-semibold text-canvas"
                >
                  <MessageSquare className="h-3 w-3" />
                  Whisper
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="pointer-events-none border border-border bg-elevated px-2.5 py-1.5 text-xs font-medium text-foreground"
                >
                  Copy
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Theme Presets */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Theme Presets
        </h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {UI_THEME_PRESETS.map((preset) => {
            const isActive = colorsMatch(settings.colors, preset.colors);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => update({ colors: { ...preset.colors } })}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`flex flex-col gap-2 border p-3 text-left text-xs font-medium transition-colors ${
                  isActive
                    ? "border-gold/70 bg-elevated text-gold"
                    : "border-border bg-surface text-foreground hover:border-gold/50 hover:bg-elevated/50"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/20"
                    style={{ backgroundColor: preset.colors.canvas }}
                  />
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/20"
                    style={{ backgroundColor: preset.colors.gold }}
                  />
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/20"
                    style={{ backgroundColor: preset.colors.cyan }}
                  />
                </span>
                <span className="truncate">{preset.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Scale & Typography */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-4 border border-border bg-surface p-5"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Scale &amp; Typography
        </h3>

        <label className="block space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">UI Scale</span>
            <span className="font-mono font-semibold text-gold">
              {Math.round(settings.scale * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.85}
            max={1.5}
            step={0.01}
            value={settings.scale}
            onChange={(e) => update({ scale: Number(e.target.value) })}
            className="w-full accent-gold"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              Density
            </span>
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="grid grid-cols-3 gap-1 border border-border bg-canvas p-1"
            >
              {(["compact", "comfortable", "spacious"] as UiDensity[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => update({ density: d })}
                  className={`rounded px-2 py-1.5 text-xs font-medium capitalize transition-colors ${
                    settings.density === d
                      ? "bg-elevated text-gold"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              Font Family
            </span>
            <select
              value={settings.fontPreset}
              onChange={(e) =>
                update({ fontPreset: e.target.value as UiFontPreset })
              }
              style={{ borderRadius: "var(--ui-radius)" }}
              className="w-full border border-border bg-canvas px-3 py-2 text-xs text-foreground outline-none focus:border-cyan"
            >
              <option value="system">Default (Inter / System)</option>
              <option value="segoe">Segoe UI</option>
              <option value="inter">Inter</option>
              <option value="mono">Monospace</option>
              <option value="custom">Custom Font Name</option>
            </select>
          </label>
        </div>

        {settings.fontPreset === "custom" && (
          <input
            type="text"
            value={settings.customFont}
            onChange={(e) => update({ customFont: e.target.value })}
            placeholder='e.g. "JetBrains Mono", Arial'
            style={{ borderRadius: "var(--ui-radius)" }}
            className="w-full border border-border bg-canvas px-3 py-2 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
          />
        )}
      </section>

      {/* Layout */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-4 border border-border bg-surface p-5"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Layout
        </h3>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">
              Max Content Width
            </span>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-foreground">
              <input
                type="checkbox"
                checked={settings.maxContentWidth === 0}
                onChange={(e) =>
                  update({ maxContentWidth: e.target.checked ? 0 : 1200 })
                }
                className="accent-gold"
              />
              Full width
            </label>
          </div>
          {settings.maxContentWidth !== 0 && (
            <>
              <input
                type="range"
                min={960}
                max={1800}
                step={20}
                value={settings.maxContentWidth}
                onChange={(e) =>
                  update({ maxContentWidth: Number(e.target.value) })
                }
                className="w-full accent-gold"
              />
              <div className="text-right font-mono text-xs text-muted">
                {settings.maxContentWidth}px
              </div>
            </>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">
                Item Thumbnail Size
              </span>
              <span className="font-mono text-muted">
                {settings.thumbSize}px
              </span>
            </div>
            <input
              type="range"
              min={32}
              max={64}
              step={2}
              value={settings.thumbSize}
              onChange={(e) => update({ thumbSize: Number(e.target.value) })}
              className="w-full accent-gold"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Border Radius</span>
              <span className="font-mono text-muted">
                {settings.borderRadius}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={16}
              step={1}
              value={settings.borderRadius}
              onChange={(e) => update({ borderRadius: Number(e.target.value) })}
              className="w-full accent-gold"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-border/60 pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">
              Preferred Default Window
            </span>
            <button
              type="button"
              onClick={() =>
                update({
                  windowWidth: Math.max(820, Math.round(window.innerWidth)),
                  windowHeight: Math.max(620, Math.round(window.innerHeight)),
                })
              }
              className="text-cyan hover:underline"
            >
              Capture current
            </button>
          </div>
          <div className="grid max-w-xs grid-cols-2 gap-2.5">
            <label className="flex items-center gap-2 text-xs text-muted">
              W
              <input
                type="number"
                min={820}
                max={3840}
                value={settings.windowWidth}
                onChange={(e) =>
                  update({ windowWidth: Number(e.target.value) || 1160 })
                }
                style={{ borderRadius: "var(--ui-radius)" }}
                className="w-full border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-foreground outline-none focus:border-cyan"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-muted">
              H
              <input
                type="number"
                min={620}
                max={2160}
                value={settings.windowHeight}
                onChange={(e) =>
                  update({ windowHeight: Number(e.target.value) || 820 })
                }
                style={{ borderRadius: "var(--ui-radius)" }}
                className="w-full border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-foreground outline-none focus:border-cyan"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Colors */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-surface p-5"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Colors
        </h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {COLOR_FIELDS.map(({ key, label }) => (
            <label
              key={key}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-2.5 border border-border bg-canvas px-2.5 py-2 text-xs"
            >
              <input
                type="color"
                value={settings.colors[key]}
                onChange={(e) => updateColor(key, e.target.value)}
                className="h-7 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] text-muted">{label}</div>
                <input
                  type="text"
                  value={settings.colors[key]}
                  onChange={(e) => updateColor(key, e.target.value)}
                  className="w-full bg-transparent font-mono text-xs text-foreground outline-none"
                />
              </div>
            </label>
          ))}
        </div>
      </section>

      {/* Cache */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3.5 border border-border bg-surface p-5"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Cache
        </h3>
        <label className="block space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Orders Cache TTL</span>
            <span className="font-mono text-muted">
              {settings.ordersCacheTtlSec}s
            </span>
          </div>
          <input
            type="range"
            min={15}
            max={300}
            step={15}
            value={settings.ordersCacheTtlSec}
            onChange={(e) =>
              update({ ordersCacheTtlSec: Number(e.target.value) })
            }
            className="w-full accent-cyan"
          />
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              onClearOrdersCache();
              onNotify("Orders cache cleared.", "info");
            }}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Orders Cache
          </button>
          <button
            type="button"
            onClick={handleClearImages}
            disabled={clearingImages}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Image Cache
            {imageStats && (
              <span className="font-mono text-muted">
                ({imageStats.fileCount} • {formatBytes(imageStats.totalBytes)})
              </span>
            )}
          </button>
        </div>
      </section>

      {/* Export / Import */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-surface p-5"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Export &amp; Import
        </h3>
        <p className="text-xs text-muted">
          Copy your settings JSON to share or paste back so it can be applied as
          the final default theme.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopyJson}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 bg-gold px-3.5 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied JSON" : "Copy Settings JSON"}
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
          >
            <Download className="h-3.5 w-3.5" />
            Download JSON
          </button>
          <button
            type="button"
            onClick={() => setImportOpen((v) => !v)}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleReset}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-red-500/50 hover:text-red-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        </div>

        {importOpen && (
          <div className="space-y-2 pt-1">
            <textarea
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste exported UI settings JSON here..."
              style={{ borderRadius: "var(--ui-radius)" }}
              className="w-full border border-border bg-canvas p-2.5 font-mono text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
            />
            <button
              type="button"
              onClick={handleApplyImport}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="bg-cyan px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
            >
              Apply JSON
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
