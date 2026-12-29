import { describe, expect, it } from "vitest";
import {
  DEFAULT_UI_SETTINGS,
  parseUiSettings,
  serializeUiSettings,
} from "./uiSettings";

describe("uiSettings", () => {
  it("matches the exported default UI settings", () => {
    expect(DEFAULT_UI_SETTINGS.scale).toBe(1.11);
    expect(DEFAULT_UI_SETTINGS.fontPreset).toBe("mono");
    expect(DEFAULT_UI_SETTINGS.maxContentWidth).toBe(0);
    expect(DEFAULT_UI_SETTINGS.thumbSize).toBe(64);
    expect(DEFAULT_UI_SETTINGS.borderRadius).toBe(5);
  });

  it("merges partial objects with defaults", () => {
    const parsed = parseUiSettings(JSON.stringify({ scale: 1.25 }));
    expect(parsed.scale).toBe(1.25);
    expect(parsed.density).toBe(DEFAULT_UI_SETTINGS.density);
    expect(parsed.colors.gold).toBe(DEFAULT_UI_SETTINGS.colors.gold);
  });

  it("clamps out-of-range numbers and rejects invalid hex colors", () => {
    const parsed = parseUiSettings(
      JSON.stringify({
        scale: 99,
        thumbSize: 4,
        borderRadius: -5,
        ordersCacheTtlSec: 1,
        maxContentWidth: 200,
        colors: { gold: "not-a-color", cyan: "#00FFAA" },
      }),
    );
    expect(parsed.scale).toBe(1.5);
    expect(parsed.thumbSize).toBe(32);
    expect(parsed.borderRadius).toBe(0);
    expect(parsed.ordersCacheTtlSec).toBe(15);
    expect(parsed.maxContentWidth).toBe(960);
    expect(parsed.colors.gold).toBe(DEFAULT_UI_SETTINGS.colors.gold);
    expect(parsed.colors.cyan).toBe("#00ffaa");
  });

  it("round-trips serialize and parse", () => {
    const custom = {
      ...DEFAULT_UI_SETTINGS,
      scale: 1.2,
      density: "spacious" as const,
      maxContentWidth: 0,
      colors: { ...DEFAULT_UI_SETTINGS.colors, gold: "#ffaa00" },
    };
    const roundTripped = parseUiSettings(serializeUiSettings(custom));
    expect(roundTripped).toEqual(custom);
  });
});
