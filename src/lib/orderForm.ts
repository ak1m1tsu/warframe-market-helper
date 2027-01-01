import type { CreateOrderRequest, ItemShort, OrderType } from "../types/wfm";
import {
  hasItemAmberStars,
  hasItemBulk,
  hasItemCharges,
  hasItemCyanStars,
  hasItemRank,
  hasItemSubtypes,
  type BulkFilter,
} from "./filters";

export const ORDER_MAX_PLATINUM = 900_000;
export const ORDER_MAX_QUANTITY = 9_999;
export const ORDER_MAX_PER_TRADE = 6;

export type OrderFormMode = "sell" | "buy" | "bulk_sell" | "bulk_buy";

export interface OrderFormInitialDraft {
  item?: ItemShort | null;
  mode?: OrderFormMode;
  platinum?: string;
  quantity?: string;
  perTrade?: string;
  rank?: string;
  charges?: string;
  subtype?: string;
  amberStars?: string;
  cyanStars?: string;
}

export interface OrderFormStateDefaults {
  selectedItem: ItemShort | null;
  mode: OrderFormMode;
  platinum: string;
  quantity: string;
  perTrade: string;
  visible: boolean;
  rank: string;
  charges: string;
  subtype: string;
  amberStars: string;
  cyanStars: string;
}

export interface OrderFormValues {
  selectedItem: ItemShort | null;
  mode: OrderFormMode;
  platinum: string;
  quantity: string;
  perTrade: string;
  visible: boolean;
  rank: string;
  charges: string;
  subtype: string;
  amberStars: string;
  cyanStars: string;
}

export interface BulkPreview {
  unitPrice: number;
  perTrade: number;
  totalQty: number;
  tradeTotal: number;
  fullTrades: number;
  isMultiple: boolean;
  suggestedQty: number;
}

export type BuildCreateOrderResult =
  | { ok: true; request: CreateOrderRequest }
  | { ok: false; error: string };

export function isBulkOrderMode(mode: OrderFormMode): boolean {
  return mode === "bulk_sell" || mode === "bulk_buy";
}

export function getOrderTypeFromMode(mode: OrderFormMode): OrderType {
  return mode === "sell" || mode === "bulk_sell" ? "sell" : "buy";
}

export function getOrderSubmitLabel(mode: OrderFormMode): string {
  switch (mode) {
    case "sell":
      return "Create Sell Order";
    case "buy":
      return "Create Buy Order";
    case "bulk_sell":
      return "Create Bulk Sell";
    case "bulk_buy":
      return "Create Bulk Buy";
  }
}

export function getMarketInitialOrderMode(
  orderType: OrderType,
  bulkFilter: BulkFilter,
  showBulk: boolean,
): OrderFormMode {
  if (showBulk && bulkFilter === "bulk") {
    return orderType === "buy" ? "bulk_buy" : "bulk_sell";
  }
  return orderType;
}

export function buildInitialOrderFormState(
  draft?: OrderFormInitialDraft | null,
): OrderFormStateDefaults {
  const selectedItem = draft?.item ?? null;
  let mode: OrderFormMode = draft?.mode ?? "sell";
  if (selectedItem && !hasItemBulk(selectedItem) && isBulkOrderMode(mode)) {
    mode = getOrderTypeFromMode(mode);
  }
  const isBulk = isBulkOrderMode(mode);
  const platinum = draft?.platinum ?? "10";
  const perTrade = draft?.perTrade ?? "2";
  const parsedPer = parseWholeNumber(perTrade);
  const validPer =
    parsedPer !== null && parsedPer >= 2 && parsedPer <= ORDER_MAX_PER_TRADE
      ? parsedPer
      : 2;
  const quantity = draft?.quantity ?? (isBulk ? String(validPer) : "1");

  return {
    selectedItem,
    mode,
    platinum,
    quantity,
    perTrade,
    visible: true,
    rank: draft?.rank ?? "0",
    charges: draft?.charges ?? "0",
    subtype: draft?.subtype ?? selectedItem?.subtypes?.[0] ?? "",
    amberStars: draft?.amberStars ?? "0",
    cyanStars: draft?.cyanStars ?? "0",
  };
}

export function parseWholeNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num)) {
    return null;
  }
  return num;
}

export function getBulkPreview(
  platinum: string,
  quantity: string,
  perTrade: string,
): BulkPreview | null {
  const unitPrice = parseWholeNumber(platinum);
  const perTradeNum = parseWholeNumber(perTrade);
  if (unitPrice === null || unitPrice < 1 || perTradeNum === null || perTradeNum < 2) {
    return null;
  }

  const parsedQty = parseWholeNumber(quantity);
  const totalQty = parsedQty ?? 0;
  const isMultiple = totalQty >= perTradeNum && totalQty % perTradeNum === 0;
  const fullTrades = totalQty >= perTradeNum ? Math.floor(totalQty / perTradeNum) : 0;
  const suggestedQty =
    totalQty < perTradeNum
      ? perTradeNum
      : Math.ceil(totalQty / perTradeNum) * perTradeNum;

  return {
    unitPrice,
    perTrade: perTradeNum,
    totalQty,
    tradeTotal: unitPrice * perTradeNum,
    fullTrades,
    isMultiple,
    suggestedQty,
  };
}

export function validateAndBuildCreateOrderRequest(
  values: OrderFormValues,
): BuildCreateOrderResult {
  const { selectedItem, mode, platinum, quantity, perTrade, visible } = values;

  if (!selectedItem) {
    return { ok: false, error: "Please select an item." };
  }

  const platNum = parseWholeNumber(platinum);
  if (platNum === null || platNum < 1) {
    return {
      ok: false,
      error: "Platinum must be a whole number of at least 1.",
    };
  }
  if (platNum > ORDER_MAX_PLATINUM) {
    return {
      ok: false,
      error: `Platinum must be at most ${ORDER_MAX_PLATINUM}.`,
    };
  }

  const qtyNum = parseWholeNumber(quantity);
  if (qtyNum === null || qtyNum < 1) {
    return {
      ok: false,
      error: "Quantity must be a whole number of at least 1.",
    };
  }
  if (qtyNum > ORDER_MAX_QUANTITY) {
    return {
      ok: false,
      error: `Quantity must be at most ${ORDER_MAX_QUANTITY}.`,
    };
  }

  const supportsBulk = hasItemBulk(selectedItem);
  const isBulk = isBulkOrderMode(mode);
  const type = getOrderTypeFromMode(mode);
  let perTradeNum: number | undefined;

  if (isBulk) {
    if (!supportsBulk) {
      return {
        ok: false,
        error: "This item does not support bulk trading.",
      };
    }
    const parsedPerTrade = parseWholeNumber(perTrade);
    if (parsedPerTrade === null || parsedPerTrade < 2) {
      return {
        ok: false,
        error: "Per Trade must be a whole number of at least 2 for bulk orders.",
      };
    }
    if (parsedPerTrade > ORDER_MAX_PER_TRADE) {
      return {
        ok: false,
        error: `Per Trade must be at most ${ORDER_MAX_PER_TRADE}.`,
      };
    }
    if (qtyNum < parsedPerTrade) {
      return {
        ok: false,
        error: `Total Quantity must be at least Per Trade (${parsedPerTrade}).`,
      };
    }
    if (qtyNum % parsedPerTrade !== 0) {
      return {
        ok: false,
        error: `Total Quantity (${qtyNum}) must be a multiple of Per Trade (${parsedPerTrade}).`,
      };
    }
    perTradeNum = parsedPerTrade;
  }

  const req: CreateOrderRequest = {
    itemId: selectedItem.id,
    type,
    platinum: platNum,
    quantity: qtyNum,
    visible,
  };

  if (supportsBulk) {
    req.perTrade = isBulk && perTradeNum !== undefined ? perTradeNum : 1;
  }

  if (hasItemRank(selectedItem) && typeof selectedItem.maxRank === "number") {
    const rankNum = parseWholeNumber(values.rank);
    if (rankNum === null || rankNum < 0 || rankNum > selectedItem.maxRank) {
      return {
        ok: false,
        error: `Rank must be a whole number between 0 and ${selectedItem.maxRank}.`,
      };
    }
    req.rank = rankNum;
  }

  if (hasItemCharges(selectedItem) && typeof selectedItem.maxCharges === "number") {
    const chargesNum = parseWholeNumber(values.charges);
    if (chargesNum === null || chargesNum < 0 || chargesNum > selectedItem.maxCharges) {
      return {
        ok: false,
        error: `Charges must be a whole number between 0 and ${selectedItem.maxCharges}.`,
      };
    }
    req.charges = chargesNum;
  }

  if (hasItemSubtypes(selectedItem) && selectedItem.subtypes) {
    const trimmedSubtype = values.subtype.trim();
    if (!trimmedSubtype || !selectedItem.subtypes.includes(trimmedSubtype)) {
      return {
        ok: false,
        error: `Subtype must be one of: ${selectedItem.subtypes.join(", ")}.`,
      };
    }
    req.subtype = trimmedSubtype;
  }

  if (
    hasItemAmberStars(selectedItem) &&
    typeof selectedItem.maxAmberStars === "number"
  ) {
    const amberNum = parseWholeNumber(values.amberStars);
    if (
      amberNum === null ||
      amberNum < 0 ||
      amberNum > selectedItem.maxAmberStars
    ) {
      return {
        ok: false,
        error: `Amber Stars must be a whole number between 0 and ${selectedItem.maxAmberStars}.`,
      };
    }
    req.amberStars = amberNum;
  }

  if (
    hasItemCyanStars(selectedItem) &&
    typeof selectedItem.maxCyanStars === "number"
  ) {
    const cyanNum = parseWholeNumber(values.cyanStars);
    if (
      cyanNum === null ||
      cyanNum < 0 ||
      cyanNum > selectedItem.maxCyanStars
    ) {
      return {
        ok: false,
        error: `Cyan Stars must be a whole number between 0 and ${selectedItem.maxCyanStars}.`,
      };
    }
    req.cyanStars = cyanNum;
  }

  return { ok: true, request: req };
}
