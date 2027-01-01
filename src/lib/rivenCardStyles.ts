import type { RivenListing, RivenSellerStatus } from "../types/wfm";
import type {
  ModifierTier,
  RivenOverallGrade,
  RivenRollLetterGrade,
} from "./rivenDetails";

export function getGradeBadgeStyle(grade: RivenOverallGrade): {
  bg: string;
  border: string;
  text: string;
  iconBg: string;
} {
  switch (grade) {
    case "Perfect":
      return {
        bg: "bg-purple-500/15",
        border: "border-purple-400/50",
        text: "text-purple-200",
        iconBg: "bg-amber-500/20 text-amber-300 border-amber-400/50",
      };
    case "Great":
      return {
        bg: "bg-cyan/15",
        border: "border-cyan/50",
        text: "text-cyan",
        iconBg: "bg-cyan/20 text-cyan border-cyan/50",
      };
    case "Good":
      return {
        bg: "bg-ingame/15",
        border: "border-ingame/50",
        text: "text-[#86efac]",
        iconBg: "bg-ingame/20 text-[#86efac] border-ingame/50",
      };
    case "Decent":
      return {
        bg: "bg-amber-500/15",
        border: "border-amber-400/40",
        text: "text-amber-200",
        iconBg: "bg-amber-500/20 text-amber-300 border-amber-400/40",
      };
    default:
      return {
        bg: "bg-rose-500/15",
        border: "border-rose-400/40",
        text: "text-rose-200",
        iconBg: "bg-rose-500/20 text-rose-300 border-rose-400/40",
      };
  }
}

export function getLetterBadgeClass(grade?: RivenRollLetterGrade): string {
  if (!grade) return "border-border bg-elevated text-muted";
  if (grade === "S" || grade === "A+" || grade === "A" || grade === "A-") {
    return "border-cyan/40 bg-cyan/10 text-cyan";
  }
  if (grade === "B+" || grade === "B" || grade === "B-") {
    return "border-purple-400/40 bg-purple-500/15 text-purple-200";
  }
  return "border-amber-500/40 bg-amber-500/10 text-amber-200";
}

export function getTierIconClass(tier: ModifierTier): string {
  switch (tier) {
    case "core":
      return "border-amber-400/60 bg-amber-500/20 text-amber-300";
    case "recommended":
    case "preferred_negative":
      return "border-ingame/60 bg-ingame/20 text-[#86efac]";
    case "harmful_negative":
      return "border-rose-400/60 bg-rose-500/20 text-rose-300";
    default:
      return "border-border bg-elevated text-muted";
  }
}

export function getSourceBadge(source: RivenListing["source"]): {
  label: string;
  className: string;
} {
  if (source === "warframe_market") {
    return {
      label: "warframe.market",
      className: "border-cyan/40 bg-cyan/10 text-cyan",
    };
  }
  return {
    label: "riven.market",
    className: "border-purple-400/40 bg-purple-500/15 text-purple-300",
  };
}

export function getSellerStatusBadge(status: RivenSellerStatus): {
  label: string;
  dot: string;
  text: string;
} {
  switch (status) {
    case "ingame":
      return {
        label: "In-Game",
        dot: "bg-ingame",
        text: "text-[#86efac]",
      };
    case "online":
      return {
        label: "Online",
        dot: "bg-online",
        text: "text-[#fcd34d]",
      };
    case "offline":
      return {
        label: "Offline",
        dot: "bg-invisible",
        text: "text-muted",
      };
    default:
      return {
        label: "Unknown",
        dot: "bg-invisible/60",
        text: "text-muted",
      };
  }
}

export function formatRivenPrice(value?: number): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Offer";
  return `${value.toLocaleString()}p`;
}
