export interface AppErrorPayload {
  code: string;
  message: string;
}

export interface ApiEnvelope<T> {
  apiVersion?: string;
  data: T;
  error?: unknown;
}

export interface ItemI18nEntry {
  name: string;
  icon?: string;
  thumb?: string;
}

export interface ItemI18n {
  en?: ItemI18nEntry;
}

export interface ItemShort {
  id: string;
  slug: string;
  tags: string[];
  maxRank?: number;
  subtypes?: string[];
  maxAmberStars?: number;
  maxCyanStars?: number;
  bulkTradable?: boolean;
  vaulted?: boolean;
  i18n: ItemI18n;
}

export type UserStatus = "invisible" | "online" | "ingame";

export type OrderType = "buy" | "sell";

export interface UserShort {
  id: string;
  ingameName: string;
  slug: string;
  avatar?: string;
  reputation: number;
  platform: string;
  crossplay: boolean;
  locale?: string;
  status: UserStatus;
  lastSeen?: string;
}

export interface UserPrivate {
  id: string;
  ingameName: string;
  slug: string;
  avatar?: string;
  reputation: number;
  masteryLevel?: number;
  platform: string;
  crossplay: boolean;
  locale?: string;
  status: UserStatus;
}

export interface Order {
  id: string;
  type: OrderType;
  platinum: number;
  quantity: number;
  perTrade?: number;
  visible: boolean;
  rank?: number;
  charges?: number;
  subtype?: string;
  amberStars?: number;
  cyanStars?: number;
  createdAt?: string;
  updatedAt?: string;
  itemId: string;
}

export interface OrderWithUser extends Order {
  user: UserShort;
}

export interface CreateOrderRequest {
  itemId: string;
  type: OrderType;
  platinum: number;
  quantity: number;
  visible: boolean;
  perTrade?: number;
  rank?: number;
  charges?: number;
  subtype?: string;
  amberStars?: number;
  cyanStars?: number;
}

export interface UpdateOrderRequest {
  platinum?: number;
  quantity?: number;
  visible?: boolean;
  perTrade?: number;
  rank?: number;
  charges?: number;
  subtype?: string;
  amberStars?: number;
  cyanStars?: number;
}

export interface CloseOrderRequest {
  quantity: number;
}

export interface Transaction {
  id: string;
  type?: OrderType;
  platinum?: number;
  quantity?: number;
}

export type WsConnectionState =
  | { state: "disconnected" }
  | { state: "connecting" }
  | { state: "authenticating" }
  | { state: "connected" }
  | { state: "error"; message: string };

export interface AuthSessionInfo {
  authenticated: boolean;
  user: UserPrivate | null;
  status: UserStatus;
  wsState: WsConnectionState;
}

export interface MarketCheckResult {
  competitors: OrderWithUser[];
  matchPrice?: number;
  beatPrice?: number;
}

export interface ItemsResponse {
  items: ItemShort[];
  fetchedAtUnix: number;
  fromCache: boolean;
}

export interface ItemsCache {
  fetchedAtUnix: number;
  items: ItemShort[];
}

export interface ImageCacheStats {
  fileCount: number;
  totalBytes: number;
}

export type ProxyMode = "system" | "custom" | "direct";

export interface ProxySettings {
  mode: ProxyMode;
  url: string;
}

export interface DiscordDeliveryStatus {
  lastAttemptMs?: number;
  lastSuccessMs?: number;
  lastEvent?: string;
  lastError?: string;
}

export interface DiscordConfigView {
  enabled: boolean;
  notifyTradeClosed: boolean;
  notifyAuthExpired: boolean;
  notifyWsDisconnect: boolean;
  mentionUserId?: string;
  hasWebhookUrl: boolean;
  webhookUrlHint?: string;
  delivery: DiscordDeliveryStatus;
}

export interface SaveDiscordSettingsRequest {
  enabled: boolean;
  notifyTradeClosed: boolean;
  notifyAuthExpired: boolean;
  notifyWsDisconnect: boolean;
  mentionUserId?: string;
  newWebhookUrl?: string;
  clearWebhookUrl?: boolean;
}

export type AppLogLevel = "debug" | "info" | "warn" | "error";

export interface AppLogEntry {
  id: number;
  timestampMs: number;
  level: AppLogLevel;
  source: string;
  message: string;
}

export const WFM_EVENTS = {
  WS_STATE: "wfm:ws-state",
  STATUS_CHANGED: "wfm:status-changed",
  AUTH_EXPIRED: "wfm:auth-expired",
  APP_LOG: "wfm:app-log",
  DISCORD_STATUS: "wfm:discord-status",
} as const;
