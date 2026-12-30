import { getVersion } from "@tauri-apps/api/app";
import type { UpdateChannel } from "../types/wfm";

export interface CreditLink {
  label: string;
  url?: string;
}

export interface CreditGroup {
  role: string;
  entries: CreditLink[];
}

export const APP_INFO = {
  name: "Warframe Market Helper",
  description:
    "Desktop companion for browsing Warframe.market, managing orders, and tracking Riven deals.",
  fallbackVersion: "0.1.0",
  repositoryUrl: "https://github.com/ak1m1tsu/warframe-market-helper",
  credits: [
    {
      role: "Author",
      entries: [{ label: "ak1m1tsu" }],
    },
    {
      role: "Market Data & APIs",
      entries: [
        { label: "warframe.market", url: "https://warframe.market" },
        { label: "riven.market", url: "https://riven.market" },
      ],
    },
    {
      role: "Built With",
      entries: [
        { label: "Tauri" },
        { label: "React" },
        { label: "Tailwind CSS" },
        { label: "Lucide Icons" },
      ],
    },
  ] as CreditGroup[],
  disclaimer:
    "Unofficial community tool. Not affiliated with Digital Extremes Ltd. or Warframe.",
} as const;

export async function resolveAppVersion(): Promise<string> {
  try {
    const version = await getVersion();
    const trimmed = version.trim();
    return trimmed.length > 0 ? trimmed : APP_INFO.fallbackVersion;
  } catch {
    return APP_INFO.fallbackVersion;
  }
}

export function formatVersionDisplay(version: string): {
  displayTag: string;
  channel: UpdateChannel;
} {
  const stripped = version.trim().replace(/^[vV]/, "");
  const semverMatch = /^(\d+\.\d+\.\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(stripped);
  if (semverMatch) {
    const base = semverMatch[1];
    const pre = semverMatch[2];
    if (!pre) {
      return { displayTag: `v${base}`, channel: "stable" };
    }
    const devMatch = /^dev\.\d+\.g([0-9a-fA-F]+)$/.exec(pre);
    if (devMatch) {
      return { displayTag: `v${base}-${devMatch[1]}`, channel: "dev" };
    }
    return { displayTag: `v${base}-${pre}`, channel: "dev" };
  }
  return {
    displayTag: `v${stripped}`,
    channel: stripped.includes("-") ? "dev" : "stable",
  };
}
