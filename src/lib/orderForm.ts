import type { CreateOrderRequest, ItemShort, OrderType } from "../types/wfm";
import {
  hasItemAmberStars,
  hasItemCyanStars,
  hasItemRank,
  hasItemSubtypes,
} from "./filters";

export type OrderFormMode = "sell" | "buy" | "bulk_sell" | "bulk_buy";

export interface OrderFormValues {
  selectedItem: ItemShort | null;
  mode: OrderFormMode;
  platinum: string;
  quantity: string;
  perTrade: string;
  visible: boolean;
  rank: string;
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

  const qtyNum = parseWholeNumber(quantity);
  if (qtyNum === null || qtyNum < 1) {
    return {
      ok: false,
      error: "Quantity must be a whole number of at least 1.",
    };
  }

  const isBulk = isBulkOrderMode(mode);
  const type = getOrderTypeFromMode(mode);
  let perTradeNum: number | undefined;

  if (isBulk) {
    const parsedPerTrade = parseWholeNumber(perTrade);
    if (parsedPerTrade === null || parsedPerTrade < 2) {
      return {
        ok: false,
        error: "Per Trade must be a whole number of at least 2 for bulk orders.",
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

  if (isBulk && perTradeNum !== undefined) {
    req.perTrade = perTradeNum;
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

  if (hasItemSubtypes(selectedItem)) {
    const trimmedSubtype = values.subtype.trim();
    if (trimmedSubtype.length > 0) {
      req.subtype = trimmedSubtype;
    }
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
