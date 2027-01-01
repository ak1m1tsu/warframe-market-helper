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
  subIcon?: string;
}

export interface ItemI18n {
  en?: ItemI18nEntry;
}

export interface ItemShort {
  id: string;
  slug: string;
  tags: string[];
  maxRank?: number;
  maxCharges?: number;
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
  notifyRivenSniper: boolean;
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
  notifyRivenSniper: boolean;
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

export type RivenSource = "warframe_market" | "riven_market";
export type RivenSellerStatus = "ingame" | "online" | "offline" | "unknown";
export type RivenSellerStatusFilter = "all" | "online_or_ingame" | "ingame_only";
export type RivenSortBy = "best_match" | "price_asc" | "price_desc" | "newest" | "rerolls_asc";
export type RivenSniperStatus = "idle" | "scanning" | "active" | "paused" | "error";

export interface RivenWeapon {
  id: string;
  slug: string;
  name: string;
  group?: string;
  rivenType?: string;
  disposition?: number;
  reqMasteryRank?: number;
  icon?: string;
  thumb?: string;
}

export interface RivenAttributeMeta {
  id: string;
  slug: string;
  name: string;
  group?: string;
  prefix?: string;
  suffix?: string;
  unit?: string;
  positiveOnly: boolean;
  positiveIsNegative: boolean;
  exclusiveTo: string[];
}

export interface RivenCatalogResponse {
  weapons: RivenWeapon[];
  attributes: RivenAttributeMeta[];
  fetchedAtUnix: number;
  fromCache: boolean;
}

export interface RivenStatFilter {
  slug: string;
  required: boolean;
}

export interface RivenSearchFilter {
  weaponSlug?: string;
  positiveStats: RivenStatFilter[];
  negativeStat?: RivenStatFilter;
  mustHaveNegative: boolean;
  minPrice?: number;
  maxPrice?: number;
  minRerolls?: number;
  maxRerolls?: number;
  minMatchPercent?: number;
  sources: RivenSource[];
  sellerStatus: RivenSellerStatusFilter;
  sortBy: RivenSortBy;
}

export interface RivenListingAttr {
  slug: string;
  name: string;
  value: number;
  positive: boolean;
  unit?: string;
  positiveIsNegative: boolean;
  matched: boolean;
}

export interface RivenListing {
  id: string;
  source: RivenSource;
  weaponSlug: string;
  weaponName: string;
  weaponThumb?: string;
  rivenName: string;
  price?: number;
  startingPrice?: number;
  buyoutPrice?: number;
  topBid?: number;
  isDirectSell: boolean;
  masteryLevel?: number;
  modRank?: number;
  rerolls?: number;
  polarity?: string;
  attributes: RivenListingAttr[];
  matchPercent: number;
  sellerName: string;
  sellerStatus: RivenSellerStatus;
  sellerReputation?: number;
  listingUrl: string;
  whisperMessage: string;
  note?: string;
  createdAt?: string;
  updatedAt?: string;
  ageLabel?: string;
}

export interface RivenSearchResponse {
  listings: RivenListing[];
  warnings: string[];
  totalFetched: number;
  fetchedAtMs: number;
}

export interface RivenSniperConfig {
  id: string;
  name: string;
  enabled: boolean;
  pollIntervalSecs: number;
  filter: RivenSearchFilter;
  notifyDiscord: boolean;
  mentionUser: boolean;
  createdAtMs: number;
}

export interface RivenSniperHit {
  id: string;
  configId: string;
  configName: string;
  detectedAtMs: number;
  listing: RivenListing;
  discordSent: boolean;
}

export interface RivenSniperRuntimeState {
  configId: string;
  status: RivenSniperStatus;
  seeded: boolean;
  seenCount: number;
  matchedCount: number;
  lastScanMs?: number;
  lastError?: string;
}

export interface RivenSniperSnapshot {
  configs: RivenSniperConfig[];
  states: RivenSniperRuntimeState[];
  recentHits: RivenSniperHit[];
}

export interface RivenWeaponVariant {
  name: string;
  disposition: number;
  isBase: boolean;
}

export interface RivenWeaponCombatProfile {
  criticalChance?: number;
  criticalMultiplier?: number;
  statusChance?: number;
  impactShare?: number;
  punctureShare?: number;
  slashShare?: number;
}

export interface RivenWeaponDetailsEntry {
  weaponSlug: string;
  variants: RivenWeaponVariant[];
  combatProfile?: RivenWeaponCombatProfile;
}

export interface RivenWeaponDetailsResponse {
  weapons: Record<string, RivenWeaponDetailsEntry>;
  fetchedAtUnix: number;
  fromCache: boolean;
  warning?: string;
}

export type UpdateChannel = "stable" | "dev";

export interface UpdateSettings {
  autoCheckEnabled: boolean;
  includeDevBuilds: boolean;
}

export interface UpdateAvailableInfo {
  version: string;
  displayTag: string;
  channel: UpdateChannel;
  pubDate?: string;
  notes?: string;
}

export type UpdateCheckStatus = "up_to_date" | "available";

export interface UpdateCheckResult {
  status: UpdateCheckStatus;
  currentVersion: string;
  currentDisplayTag: string;
  currentChannel: UpdateChannel;
  checkedAtMs: number;
  update?: UpdateAvailableInfo;
}

export type UpdateProgressStage =
  | "started"
  | "downloading"
  | "installing"
  | "finished";

export interface UpdateProgressEvent {
  stage: UpdateProgressStage;
  downloadedBytes: number;
  totalBytes?: number;
  percent?: number;
}

export const WFM_EVENTS = {
  WS_STATE: "wfm:ws-state",
  STATUS_CHANGED: "wfm:status-changed",
  AUTH_EXPIRED: "wfm:auth-expired",
  APP_LOG: "wfm:app-log",
  DISCORD_STATUS: "wfm:discord-status",
  RIVEN_SNIPER_UPDATE: "wfm:riven-sniper-update",
  UPDATE_PROGRESS: "wfm:update-progress",
} as const;
