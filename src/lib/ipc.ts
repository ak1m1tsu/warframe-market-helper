import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import {
  WFM_EVENTS,
  type AppErrorPayload,
  type AppLogEntry,
  type AuthSessionInfo,
  type CreateOrderRequest,
  type DiscordConfigView,
  type DiscordDeliveryStatus,
  type ImageCacheStats,
  type ItemsResponse,
  type MarketCheckResult,
  type Order,
  type OrderWithUser,
  type ProxySettings,
  type RivenCatalogResponse,
  type RivenSearchFilter,
  type RivenSearchResponse,
  type RivenSniperConfig,
  type RivenSniperSnapshot,
  type RivenWeaponDetailsResponse,
  type SaveDiscordSettingsRequest,
  type Transaction,
  type UpdateCheckResult,
  type UpdateOrderRequest,
  type UpdateProgressEvent,
  type UpdateSettings,
  type UserStatus,
  type WsConnectionState,
} from "../types/wfm";

export function formatIpcError(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const maybe = err as Partial<AppErrorPayload> & { message?: unknown };
    if (typeof maybe.message === "string" && maybe.message.length > 0) {
      return maybe.message;
    }
  }
  if (err instanceof Error) return err.message;
  return "An unexpected error occurred.";
}

export function bootstrapSession(): Promise<AuthSessionInfo> {
  return invoke<AuthSessionInfo>("bootstrap_session");
}

export function signInPassword(
  email: string,
  password: string,
): Promise<AuthSessionInfo> {
  return invoke<AuthSessionInfo>("sign_in_password", { email, password });
}

export function signInToken(token: string): Promise<AuthSessionInfo> {
  return invoke<AuthSessionInfo>("sign_in_token", { token });
}

export function signOut(): Promise<void> {
  return invoke<void>("sign_out");
}

export function setStatus(status: UserStatus): Promise<UserStatus> {
  return invoke<UserStatus>("set_status", { status });
}

export function getItems(forceRefresh: boolean): Promise<ItemsResponse> {
  return invoke<ItemsResponse>("get_items", { forceRefresh });
}

export function getFavorites(): Promise<string[]> {
  return invoke<string[]>("get_favorites");
}

export function toggleFavorite(slug: string): Promise<string[]> {
  return invoke<string[]>("toggle_favorite", { slug });
}

export function getItemOrders(slug: string): Promise<OrderWithUser[]> {
  return invoke<OrderWithUser[]>("get_item_orders", { slug });
}

export function getMyOrders(): Promise<Order[]> {
  return invoke<Order[]>("get_my_orders");
}

export function createOrder(req: CreateOrderRequest): Promise<Order> {
  return invoke<Order>("create_order", { req });
}

export function updateOrder(
  id: string,
  req: UpdateOrderRequest,
): Promise<Order> {
  return invoke<Order>("update_order", { id, req });
}

export function closeOrder(id: string, quantity: number): Promise<Transaction> {
  return invoke<Transaction>("close_order", { id, quantity });
}

export function deleteOrder(id: string): Promise<void> {
  return invoke<void>("delete_order", { id });
}

export function checkMarketForOrder(
  orderId: string,
  itemSlug: string,
): Promise<MarketCheckResult> {
  return invoke<MarketCheckResult>("check_market_for_order", {
    orderId,
    itemSlug,
  });
}

export function getCachedImage(
  thumbPath?: string | null,
  iconPath?: string | null,
  subIconPath?: string | null,
): Promise<ArrayBuffer> {
  return invoke<ArrayBuffer>("get_cached_image", {
    thumbPath: thumbPath ?? null,
    iconPath: iconPath ?? null,
    subIconPath: subIconPath ?? null,
  });
}

export function getImageCacheStats(): Promise<ImageCacheStats> {
  return invoke<ImageCacheStats>("get_image_cache_stats");
}

export function clearImageCache(): Promise<ImageCacheStats> {
  return invoke<ImageCacheStats>("clear_image_cache");
}

export function getUiSettings(): Promise<string | null> {
  return invoke<string | null>("get_ui_settings");
}

export function saveUiSettings(settingsJson: string): Promise<void> {
  return invoke<void>("save_ui_settings", { settingsJson });
}

export function getAppLogs(): Promise<AppLogEntry[]> {
  return invoke<AppLogEntry[]>("get_app_logs");
}

export function clearAppLogs(): Promise<void> {
  return invoke<void>("clear_app_logs");
}

export function reconnectWs(): Promise<void> {
  return invoke<void>("reconnect_ws");
}

export function getProxySettings(): Promise<ProxySettings> {
  return invoke<ProxySettings>("get_proxy_settings");
}

export function setProxySettings(settings: ProxySettings): Promise<ProxySettings> {
  return invoke<ProxySettings>("set_proxy_settings", { settings });
}

export function getDiscordSettings(): Promise<DiscordConfigView> {
  return invoke<DiscordConfigView>("get_discord_settings");
}

export function saveDiscordSettings(
  req: SaveDiscordSettingsRequest,
): Promise<DiscordConfigView> {
  return invoke<DiscordConfigView>("save_discord_settings", { req });
}

export function testDiscordWebhook(): Promise<DiscordConfigView> {
  return invoke<DiscordConfigView>("test_discord_webhook");
}

export function getRivenCatalog(
  forceRefresh: boolean,
): Promise<RivenCatalogResponse> {
  return invoke<RivenCatalogResponse>("get_riven_catalog", { forceRefresh });
}

export function getRivenWeaponDetails(
  forceRefresh: boolean,
): Promise<RivenWeaponDetailsResponse> {
  return invoke<RivenWeaponDetailsResponse>("get_riven_weapon_details", {
    forceRefresh,
  });
}

export function searchRivens(
  filter: RivenSearchFilter,
): Promise<RivenSearchResponse> {
  return invoke<RivenSearchResponse>("search_rivens", { filter });
}

export function getRivenSnipers(): Promise<RivenSniperSnapshot> {
  return invoke<RivenSniperSnapshot>("get_riven_snipers");
}

export function saveRivenSniper(
  config: RivenSniperConfig,
): Promise<RivenSniperSnapshot> {
  return invoke<RivenSniperSnapshot>("save_riven_sniper", { config });
}

export function toggleRivenSniper(
  id: string,
  enabled: boolean,
): Promise<RivenSniperSnapshot> {
  return invoke<RivenSniperSnapshot>("toggle_riven_sniper", { id, enabled });
}

export function deleteRivenSniper(id: string): Promise<RivenSniperSnapshot> {
  return invoke<RivenSniperSnapshot>("delete_riven_sniper", { id });
}

export function scanRivenSniperNow(id: string): Promise<RivenSniperSnapshot> {
  return invoke<RivenSniperSnapshot>("scan_riven_sniper_now", { id });
}

export function clearRivenSniperHits(): Promise<RivenSniperSnapshot> {
  return invoke<RivenSniperSnapshot>("clear_riven_sniper_hits");
}

export function openExternalUrl(url: string): Promise<void> {
  return invoke<void>("open_external_url", { url });
}

export function getUpdateSettings(): Promise<UpdateSettings> {
  return invoke<UpdateSettings>("get_update_settings");
}

export function saveUpdateSettings(
  settings: UpdateSettings,
): Promise<UpdateSettings> {
  return invoke<UpdateSettings>("save_update_settings", { settings });
}

export function checkForUpdate(): Promise<UpdateCheckResult> {
  return invoke<UpdateCheckResult>("check_for_update");
}

export function installUpdate(): Promise<void> {
  return invoke<void>("install_update");
}

export function onUpdateProgress(
  handler: (progress: UpdateProgressEvent) => void,
): Promise<UnlistenFn> {
  return listen<UpdateProgressEvent>(WFM_EVENTS.UPDATE_PROGRESS, (event) => {
    handler(event.payload);
  });
}

export function onRivenSniperUpdate(
  handler: (snapshot: RivenSniperSnapshot) => void,
): Promise<UnlistenFn> {
  return listen<RivenSniperSnapshot>(
    WFM_EVENTS.RIVEN_SNIPER_UPDATE,
    (event) => {
      handler(event.payload);
    },
  );
}

export function onDiscordStatus(
  handler: (delivery: DiscordDeliveryStatus) => void,
): Promise<UnlistenFn> {
  return listen<DiscordDeliveryStatus>(WFM_EVENTS.DISCORD_STATUS, (event) => {
    handler(event.payload);
  });
}

export function onAppLog(
  handler: (entry: AppLogEntry) => void,
): Promise<UnlistenFn> {
  return listen<AppLogEntry>(WFM_EVENTS.APP_LOG, (event) => {
    handler(event.payload);
  });
}

export function onWsState(
  handler: (state: WsConnectionState) => void,
): Promise<UnlistenFn> {
  return listen<WsConnectionState>(WFM_EVENTS.WS_STATE, (event) => {
    handler(event.payload);
  });
}

export function onStatusChanged(
  handler: (status: UserStatus) => void,
): Promise<UnlistenFn> {
  return listen<UserStatus>(WFM_EVENTS.STATUS_CHANGED, (event) => {
    handler(event.payload);
  });
}

export function onAuthExpired(
  handler: (payload: AppErrorPayload | string | null) => void,
): Promise<UnlistenFn> {
  return listen<AppErrorPayload | string | null>(
    WFM_EVENTS.AUTH_EXPIRED,
    (event) => {
      handler(event.payload);
    },
  );
}

export async function copyToClipboard(text: string): Promise<void> {
  try {
    await writeText(text);
  } catch {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error("Clipboard API is unavailable.");
    }
  }
}
