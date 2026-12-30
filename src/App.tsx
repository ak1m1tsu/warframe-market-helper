import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AppLogEntry,
  AuthSessionInfo,
  CreateOrderRequest,
  DiscordConfigView,
  DiscordDeliveryStatus,
  ItemShort,
  Order,
  OrderWithUser,
  ProxySettings,
  RivenAttributeMeta,
  RivenSniperSnapshot,
  RivenWeapon,
  SaveDiscordSettingsRequest,
  UpdateCheckResult,
  UpdateOrderRequest,
  UpdateProgressEvent,
  UpdateSettings,
  UserStatus,
  WsConnectionState,
} from "./types/wfm";
import * as ipc from "./lib/ipc";
import { clearMemoryImageCache } from "./lib/imageCache";
import {
  getCachedOrders,
  invalidateOrdersCache,
  setCachedOrders,
} from "./lib/ordersCache";
import {
  applyUiSettingsToDom,
  loadLocalUiSettings,
  parseUiSettings,
  saveLocalUiSettings,
  serializeUiSettings,
  type UiSettings,
} from "./lib/uiSettings";
import { TopBar, type AppTab } from "./components/TopBar";
import { MarketTab } from "./components/MarketTab";
import { MyOrdersTab } from "./components/MyOrdersTab";
import { RivensTab } from "./components/RivensTab";
import { AuthModal } from "./components/AuthModal";
import { OrderFormModal, type LoadedItemOrders } from "./components/OrderFormModal";
import type { OrderFormInitialDraft } from "./lib/orderForm";
import { SettingsDrawer, type SettingsTab } from "./components/SettingsDrawer";
import { ToastContainer, type ToastMessage, type ToastTone } from "./components/Toast";

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("market");

  // UI customization settings
  const [uiSettings, setUiSettings] = useState<UiSettings>(() => {
    const initial = loadLocalUiSettings();
    applyUiSettingsToDom(initial);
    return initial;
  });
  const [savedUiSettings, setSavedUiSettings] = useState<UiSettings>(() =>
    loadLocalUiSettings(),
  );
  const [uiSettingsSaving, setUiSettingsSaving] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("appearance");
  const [proxySettings, setProxySettings] = useState<ProxySettings>({
    mode: "system",
    url: "",
  });
  const [discordConfig, setDiscordConfig] = useState<DiscordConfigView>({
    enabled: false,
    notifyTradeClosed: true,
    notifyAuthExpired: true,
    notifyWsDisconnect: true,
    notifyRivenSniper: true,
    hasWebhookUrl: false,
    delivery: {},
  });
  const [appLogs, setAppLogs] = useState<AppLogEntry[]>([]);
  const [updateSettings, setUpdateSettings] = useState<UpdateSettings>({
    autoCheckEnabled: true,
    includeDevBuilds: false,
  });
  const [lastUpdateCheck, setLastUpdateCheck] =
    useState<UpdateCheckResult | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInstalling, setUpdateInstalling] = useState(false);
  const [updateProgress, setUpdateProgress] =
    useState<UpdateProgressEvent | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const hasUpdateAvailable =
    lastUpdateCheck?.status === "available" && Boolean(lastUpdateCheck.update);
  const settingsSaveTimerRef = useRef<number | null>(null);
  const settingsHydratedRef = useRef(false);
  const latestUiSettingsRef = useRef<UiSettings>(uiSettings);
  latestUiSettingsRef.current = uiSettings;

  // Session state
  const [session, setSession] = useState<AuthSessionInfo>({
    authenticated: false,
    user: null,
    status: "invisible",
    wsState: { state: "disconnected" },
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  // Catalog & favorites
  const [items, setItems] = useState<ItemShort[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);

  // Market browser
  const [selectedItem, setSelectedItem] = useState<ItemShort | null>(null);
  const [marketOrders, setMarketOrders] = useState<OrderWithUser[]>([]);
  const [marketOrdersLoading, setMarketOrdersLoading] = useState(false);
  const [marketOrdersError, setMarketOrdersError] = useState<string | null>(null);
  const [marketOrdersFetchedAt, setMarketOrdersFetchedAt] = useState<number | null>(null);
  const [marketOrdersFromCache, setMarketOrdersFromCache] = useState(false);

  // My orders
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [myOrdersLoading, setMyOrdersLoading] = useState(false);
  const [myOrdersError, setMyOrdersError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [newOrderBusy, setNewOrderBusy] = useState(false);
  const [newOrderError, setNewOrderError] = useState<string | null>(null);
  const [newOrderInitialDraft, setNewOrderInitialDraft] =
    useState<OrderFormInitialDraft | null>(null);

  // Compare drawer
  const [compareOrderId, setCompareOrderId] = useState<string | null>(null);
  const [compareOrders, setCompareOrders] = useState<OrderWithUser[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareFetchedAt, setCompareFetchedAt] = useState<number | null>(null);
  const [compareFromCache, setCompareFromCache] = useState(false);

  // Riven catalog & sniper
  const [rivenWeapons, setRivenWeapons] = useState<RivenWeapon[]>([]);
  const [rivenAttributes, setRivenAttributes] = useState<RivenAttributeMeta[]>([]);
  const [rivenCatalogLoading, setRivenCatalogLoading] = useState(false);
  const [rivenCatalogLoaded, setRivenCatalogLoaded] = useState(false);
  const [rivenSniperSnapshot, setRivenSniperSnapshot] =
    useState<RivenSniperSnapshot>({
      configs: [],
      states: [],
      recentHits: [],
    });

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastTone = "info") => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => dismissToast(id), 3500);
    },
    [dismissToast],
  );

  const handleSaveUiSettings = useCallback(
    async (next: UiSettings, showToast = true) => {
      if (settingsSaveTimerRef.current !== null) {
        window.clearTimeout(settingsSaveTimerRef.current);
        settingsSaveTimerRef.current = null;
      }
      setUiSettingsSaving(true);
      try {
        const serialized = serializeUiSettings(next);
        saveLocalUiSettings(next);
        await ipc.saveUiSettings(serialized);
        setSavedUiSettings(next);
        if (showToast) {
          pushToast("Appearance settings saved.", "success");
        }
      } catch (err) {
        if (showToast) {
          pushToast(ipc.formatIpcError(err), "error");
        }
        throw err;
      } finally {
        setUiSettingsSaving(false);
      }
    },
    [pushToast],
  );

  // Apply live preview immediately; flush debounced disk save & protect against quick exit
  useEffect(() => {
    applyUiSettingsToDom(uiSettings);
    saveLocalUiSettings(uiSettings);

    if (!settingsHydratedRef.current) return;
    if (settingsSaveTimerRef.current !== null) {
      window.clearTimeout(settingsSaveTimerRef.current);
    }
    const snapshot = uiSettings;
    settingsSaveTimerRef.current = window.setTimeout(() => {
      settingsSaveTimerRef.current = null;
      ipc
        .saveUiSettings(serializeUiSettings(snapshot))
        .then(() => {
          setSavedUiSettings(snapshot);
        })
        .catch(() => {
          // Non-fatal outside Tauri runtime; explicit Save button surfaces errors
        });
    }, 300);

    return () => {
      if (settingsSaveTimerRef.current !== null) {
        window.clearTimeout(settingsSaveTimerRef.current);
        settingsSaveTimerRef.current = null;
      }
    };
  }, [uiSettings]);

  // Flush any pending settings change if the window closes immediately after editing
  useEffect(() => {
    const handleBeforeUnload = () => {
      const latest = latestUiSettingsRef.current;
      saveLocalUiSettings(latest);
      if (settingsSaveTimerRef.current !== null) {
        window.clearTimeout(settingsSaveTimerRef.current);
        settingsSaveTimerRef.current = null;
        ipc.saveUiSettings(serializeUiSettings(latest)).catch(() => {
          // Best-effort flush on unload
        });
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const loadCatalog = useCallback(
    async (forceRefresh = false) => {
      setItemsLoading(true);
      try {
        const res = await ipc.getItems(forceRefresh);
        setItems(res.items);
        if (forceRefresh) {
          pushToast(`Catalog refreshed (${res.items.length} items).`, "success");
        }
      } catch (err) {
        pushToast(ipc.formatIpcError(err), "error");
      } finally {
        setItemsLoading(false);
      }
    },
    [pushToast],
  );

  const loadRivenCatalog = useCallback(
    async (forceRefresh = false) => {
      setRivenCatalogLoading(true);
      try {
        const res = await ipc.getRivenCatalog(forceRefresh);
        setRivenWeapons(res.weapons);
        setRivenAttributes(res.attributes);
        setRivenCatalogLoaded(true);
        if (forceRefresh) {
          pushToast(
            `Riven catalog refreshed (${res.weapons.length} weapons).`,
            "success",
          );
        }
      } catch (err) {
        pushToast(ipc.formatIpcError(err), "error");
      } finally {
        setRivenCatalogLoading(false);
      }
    },
    [pushToast],
  );

  const loadMyOrders = useCallback(async () => {
    setMyOrdersLoading(true);
    setMyOrdersError(null);
    try {
      const list = await ipc.getMyOrders();
      setMyOrders(list);
    } catch (err) {
      setMyOrdersError(ipc.formatIpcError(err));
    } finally {
      setMyOrdersLoading(false);
    }
  }, []);

  const loadCachedItemOrders = useCallback(
    async (slug: string, forceRefresh = false): Promise<LoadedItemOrders> => {
      const ttlMs = uiSettings.ordersCacheTtlSec * 1000;
      if (!forceRefresh) {
        const cached = getCachedOrders(slug, ttlMs);
        if (cached) {
          return {
            orders: cached.orders,
            fetchedAt: cached.fetchedAt,
            fromCache: true,
          };
        }
      }

      const list = await ipc.getItemOrders(slug);
      const entry = setCachedOrders(slug, list);
      return {
        orders: entry.orders,
        fetchedAt: entry.fetchedAt,
        fromCache: false,
      };
    },
    [uiSettings.ordersCacheTtlSec],
  );

  const loadItemOrders = useCallback(
    async (slug: string, forceRefresh = false) => {
      const ttlMs = uiSettings.ordersCacheTtlSec * 1000;
      if (!forceRefresh) {
        const cached = getCachedOrders(slug, ttlMs);
        if (cached) {
          setMarketOrders(cached.orders);
          setMarketOrdersFetchedAt(cached.fetchedAt);
          setMarketOrdersFromCache(true);
          setMarketOrdersError(null);
          return;
        }
      }

      setMarketOrdersLoading(true);
      setMarketOrdersError(null);
      try {
        const list = await ipc.getItemOrders(slug);
        const entry = setCachedOrders(slug, list);
        setMarketOrders(entry.orders);
        setMarketOrdersFetchedAt(entry.fetchedAt);
        setMarketOrdersFromCache(false);
      } catch (err) {
        setMarketOrdersError(ipc.formatIpcError(err));
        setMarketOrders([]);
        setMarketOrdersFetchedAt(null);
        setMarketOrdersFromCache(false);
      } finally {
        setMarketOrdersLoading(false);
      }
    },
    [uiSettings.ordersCacheTtlSec],
  );

  // Bootstrap on mount & subscribe to backend events
  useEffect(() => {
    let active = true;
    let startupUpdateTimer: number | null = null;
    const unlisteners: Array<() => void> = [];

    (async () => {
      try {
        const raw = await ipc.getUiSettings();
        if (active && raw) {
          const parsed = parseUiSettings(raw);
          setUiSettings(parsed);
          setSavedUiSettings(parsed);
          applyUiSettingsToDom(parsed);
          saveLocalUiSettings(parsed);
        } else if (active) {
          // Seed backend ui_settings.json from localStorage/defaults on first run
          const seed = latestUiSettingsRef.current;
          ipc.saveUiSettings(serializeUiSettings(seed)).catch(() => {});
          setSavedUiSettings(seed);
        }
      } catch {
        // Ignore outside Tauri runtime
      } finally {
        settingsHydratedRef.current = true;
      }

      try {
        const [u1, u2, u3, u4, u5, u6, u7] = await Promise.all([
          ipc.onWsState((wsState: WsConnectionState) => {
            if (!active) return;
            setSession((prev) => ({ ...prev, wsState }));
          }),
          ipc.onStatusChanged((status: UserStatus) => {
            if (!active) return;
            setSession((prev) => ({ ...prev, status }));
          }),
          ipc.onAuthExpired(() => {
            if (!active) return;
            setSession({
              authenticated: false,
              user: null,
              status: "invisible",
              wsState: { state: "disconnected" },
            });
            setMyOrders([]);
            setCompareOrderId(null);
            setCompareOrders([]);
            setCompareFetchedAt(null);
            setCompareFromCache(false);
            pushToast("Session expired. Please sign in again.", "error");
          }),
          ipc.onAppLog((entry: AppLogEntry) => {
            if (!active) return;
            setAppLogs((prev) => {
              if (prev.some((e) => e.id === entry.id)) return prev;
              const next = [...prev, entry];
              return next.length > 500 ? next.slice(next.length - 500) : next;
            });
          }),
          ipc.onDiscordStatus((delivery: DiscordDeliveryStatus) => {
            if (!active) return;
            setDiscordConfig((prev) => ({ ...prev, delivery }));
          }),
          ipc.onRivenSniperUpdate((snapshot: RivenSniperSnapshot) => {
            if (!active) return;
            setRivenSniperSnapshot(snapshot);
          }),
          ipc.onUpdateProgress((progress: UpdateProgressEvent) => {
            if (!active) return;
            setUpdateProgress(progress);
          }),
        ]);
        unlisteners.push(u1, u2, u3, u4, u5, u6, u7);
      } catch {
        // Ignore when running outside Tauri webview (e.g., plain browser preview)
      }

      try {
        const initialLogs = await ipc.getAppLogs();
        if (active && initialLogs.length > 0) {
          setAppLogs((prev) => {
            const byId = new Map<number, AppLogEntry>();
            for (const entry of initialLogs) byId.set(entry.id, entry);
            for (const entry of prev) byId.set(entry.id, entry);
            const merged = Array.from(byId.values()).sort((a, b) => a.id - b.id);
            return merged.length > 500 ? merged.slice(merged.length - 500) : merged;
          });
        }
      } catch {
        // Non-fatal outside Tauri runtime
      }

      loadCatalog(false);

      try {
        const savedProxy = await ipc.getProxySettings();
        if (active) setProxySettings(savedProxy);
      } catch {
        // Non-fatal outside Tauri runtime
      }

      try {
        const savedDiscord = await ipc.getDiscordSettings();
        if (active) setDiscordConfig(savedDiscord);
      } catch {
        // Non-fatal outside Tauri runtime
      }

      try {
        const savedUpdates = await ipc.getUpdateSettings();
        if (active) {
          setUpdateSettings(savedUpdates);
          if (savedUpdates.autoCheckEnabled) {
            startupUpdateTimer = window.setTimeout(() => {
              void (async () => {
                try {
                  const res = await ipc.checkForUpdate();
                  if (!active) return;
                  setLastUpdateCheck(res);
                  if (res.status === "available" && res.update) {
                    pushToast(
                      `Update available: ${res.update.displayTag}${res.update.channel === "dev" ? " (Dev)" : ""} — open Settings → Updates to install.`,
                      "info",
                    );
                  }
                } catch {
                  // Ignore errors during silent startup update check
                }
              })();
            }, 3000);
          }
        }
      } catch {
        // Non-fatal outside Tauri runtime
      }

      try {
        const snipers = await ipc.getRivenSnipers();
        if (active) setRivenSniperSnapshot(snipers);
      } catch {
        // Non-fatal outside Tauri runtime
      }

      try {
        const favs = await ipc.getFavorites();
        if (active) setFavorites(favs);
      } catch {
        // Non-fatal
      }

      try {
        const info = await ipc.bootstrapSession();
        if (!active) return;
        setSession(info);
        if (info.authenticated) {
          loadMyOrders();
        }
      } catch {
        // Ignore unauthenticated bootstrap error
      }
    })();

    return () => {
      active = false;
      if (startupUpdateTimer !== null) {
        window.clearTimeout(startupUpdateTimer);
      }
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [loadCatalog, loadMyOrders, pushToast]);

  async function handleSelectItem(item: ItemShort) {
    setSelectedItem(item);
    await loadItemOrders(item.slug, false);
  }

  async function handleToggleFavorite(slug: string) {
    try {
      const updated = await ipc.toggleFavorite(slug);
      setFavorites(updated);
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    }
  }

  async function handleCopyWhisper(text: string, traderName: string) {
    try {
      await ipc.copyToClipboard(text);
      pushToast(`Copied whisper for ${traderName}`, "success");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    }
  }

  async function handleCopySettingsJson(json: string) {
    try {
      await ipc.copyToClipboard(json);
      pushToast("Copied UI settings JSON to clipboard.", "success");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    }
  }

  async function handleSaveProxySettings(next: ProxySettings): Promise<ProxySettings> {
    const saved = await ipc.setProxySettings(next);
    setProxySettings(saved);
    return saved;
  }

  async function handleSaveDiscordSettings(
    req: SaveDiscordSettingsRequest,
  ): Promise<DiscordConfigView> {
    const saved = await ipc.saveDiscordSettings(req);
    setDiscordConfig(saved);
    return saved;
  }

  async function handleTestDiscordWebhook(): Promise<DiscordConfigView> {
    const updated = await ipc.testDiscordWebhook();
    setDiscordConfig(updated);
    return updated;
  }

  async function handleSaveUpdateSettings(
    next: UpdateSettings,
  ): Promise<UpdateSettings> {
    try {
      const saved = await ipc.saveUpdateSettings(next);
      setUpdateSettings(saved);
      return saved;
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
      throw err;
    }
  }

  async function handleCheckForUpdate(): Promise<UpdateCheckResult> {
    setUpdateChecking(true);
    setUpdateError(null);
    try {
      const res = await ipc.checkForUpdate();
      setLastUpdateCheck(res);
      if (res.status === "available" && res.update) {
        pushToast(
          `Update available: ${res.update.displayTag}${res.update.channel === "dev" ? " (Dev)" : ""} — ready to install.`,
          "info",
        );
      }
      return res;
    } catch (err) {
      const msg = ipc.formatIpcError(err);
      setUpdateError(msg);
      pushToast(msg, "error");
      throw err;
    } finally {
      setUpdateChecking(false);
    }
  }

  async function handleInstallUpdate(): Promise<void> {
    setUpdateInstalling(true);
    setUpdateError(null);
    setUpdateProgress(null);
    try {
      await ipc.installUpdate();
    } catch (err) {
      const msg = ipc.formatIpcError(err);
      setUpdateError(msg);
      pushToast(msg, "error");
      throw err;
    } finally {
      setUpdateInstalling(false);
    }
  }

  async function handleClearImageCache() {
    clearMemoryImageCache();
    return ipc.clearImageCache();
  }

  async function handleReconnectWs() {
    try {
      await ipc.reconnectWs();
      pushToast("WebSocket reconnect requested.", "info");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    }
  }

  async function handleClearLogs() {
    try {
      await ipc.clearAppLogs();
      setAppLogs([]);
      pushToast("App logs cleared.", "info");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    }
  }

  async function handleCopyLogs(text: string) {
    try {
      await ipc.copyToClipboard(text);
      pushToast("Copied logs to clipboard.", "success");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    }
  }

  async function handleSignInPassword(email: string, password: string) {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const info = await ipc.signInPassword(email, password);
      setSession(info);
      setAuthModalOpen(false);
      pushToast(
        `Signed in as ${info.user?.ingameName ?? "Tenno"} (Invisible).`,
        "success",
      );
      loadMyOrders();
    } catch (err) {
      setAuthError(ipc.formatIpcError(err));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignInToken(token: string) {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const info = await ipc.signInToken(token);
      setSession(info);
      setAuthModalOpen(false);
      pushToast(
        `Signed in as ${info.user?.ingameName ?? "Tenno"} (Invisible).`,
        "success",
      );
      loadMyOrders();
    } catch (err) {
      setAuthError(ipc.formatIpcError(err));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    try {
      await ipc.signOut();
      setSession({
        authenticated: false,
        user: null,
        status: "invisible",
        wsState: { state: "disconnected" },
      });
      setMyOrders([]);
      setCompareOrderId(null);
      setCompareOrders([]);
      setCompareFetchedAt(null);
      setCompareFromCache(false);
      pushToast("Signed out.", "info");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    }
  }

  async function handleStatusChange(next: UserStatus) {
    setStatusBusy(true);
    try {
      const updated = await ipc.setStatus(next);
      setSession((prev) => ({ ...prev, status: updated }));
      pushToast(`Status set to ${updated}.`, "success");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    } finally {
      setStatusBusy(false);
    }
  }

  function handleCreateOrderFromMarket(draft: OrderFormInitialDraft) {
    if (!session.authenticated) {
      setAuthError(null);
      setAuthModalOpen(true);
      pushToast("Sign in to create an order.", "info");
      return;
    }
    setNewOrderError(null);
    setNewOrderInitialDraft(draft);
    setNewOrderOpen(true);
  }

  async function handleCreateOrder(req: CreateOrderRequest) {
    setNewOrderBusy(true);
    setNewOrderError(null);
    try {
      const created = await ipc.createOrder(req);
      setMyOrders((prev) => [created, ...prev]);
      setNewOrderOpen(false);
      setNewOrderInitialDraft(null);
      if (created.visible) {
        const createdItem = items.find((i) => i.id === req.itemId);
        if (createdItem) {
          invalidateOrdersCache(createdItem.slug);
          if (selectedItem?.slug === createdItem.slug) {
            void loadItemOrders(createdItem.slug, true);
          }
        }
      }
      pushToast(
        created.perTrade && created.perTrade > 1
          ? "Bulk order created."
          : "Order created.",
        "success",
      );
    } catch (err) {
      setNewOrderError(ipc.formatIpcError(err));
    } finally {
      setNewOrderBusy(false);
    }
  }

  async function handleSaveOrder(id: string, req: UpdateOrderRequest) {
    setBusyOrderId(id);
    try {
      const updated = await ipc.updateOrder(id, req);
      setMyOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
      pushToast("Order updated.", "success");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleCloseQuantity(id: string, quantity: number) {
    setBusyOrderId(id);
    try {
      await ipc.closeOrder(id, quantity);
      const current = myOrders.find((o) => o.id === id);
      setMyOrders((prev) =>
        prev
          .map((o) =>
            o.id === id ? { ...o, quantity: o.quantity - quantity } : o,
          )
          .filter((o) => o.quantity > 0),
      );
      if (compareOrderId === id && current && current.quantity <= quantity) {
        setCompareOrderId(null);
        setCompareOrders([]);
        setCompareFetchedAt(null);
        setCompareFromCache(false);
      }
      pushToast(`Closed ${quantity} unit${quantity === 1 ? "" : "s"}.`, "success");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleDeleteOrder(id: string) {
    setBusyOrderId(id);
    try {
      await ipc.deleteOrder(id);
      setMyOrders((prev) => prev.filter((o) => o.id !== id));
      if (compareOrderId === id) {
        setCompareOrderId(null);
        setCompareOrders([]);
        setCompareFetchedAt(null);
        setCompareFromCache(false);
      }
      pushToast("Order deleted.", "info");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleCompareOrder(
    order: Order,
    itemSlug: string,
    forceRefresh = false,
  ) {
    setCompareOrderId(order.id);
    setCompareError(null);

    const ttlMs = uiSettings.ordersCacheTtlSec * 1000;
    if (!forceRefresh) {
      const cached = getCachedOrders(itemSlug, ttlMs);
      if (cached) {
        setCompareOrders(cached.orders);
        setCompareFetchedAt(cached.fetchedAt);
        setCompareFromCache(true);
        setCompareLoading(false);
        return;
      }
    }

    setCompareLoading(true);
    try {
      const list = await ipc.getItemOrders(itemSlug);
      const entry = setCachedOrders(itemSlug, list);
      setCompareOrders(entry.orders);
      setCompareFetchedAt(entry.fetchedAt);
      setCompareFromCache(false);
    } catch (err) {
      setCompareError(ipc.formatIpcError(err));
      setCompareOrders([]);
      setCompareFetchedAt(null);
      setCompareFromCache(false);
    } finally {
      setCompareLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-foreground">
      <TopBar
        activeTab={activeTab}
        activeSniperCount={rivenSniperSnapshot.configs.filter((c) => c.enabled).length}
        onTabChange={(tab) => {
          setActiveTab(tab);
          if (tab === "orders" && session.authenticated && myOrders.length === 0) {
            loadMyOrders();
          }
          if (tab === "rivens" && !rivenCatalogLoaded && !rivenCatalogLoading) {
            loadRivenCatalog(false);
          }
        }}
        authenticated={session.authenticated}
        user={session.user}
        status={session.status}
        wsState={session.wsState}
        statusBusy={statusBusy}
        hasUpdateAvailable={hasUpdateAvailable}
        onStatusChange={handleStatusChange}
        onSignInClick={() => {
          setAuthError(null);
          setAuthModalOpen(true);
        }}
        onSignOutClick={handleSignOut}
        onSettingsClick={() => {
          setSettingsTab(hasUpdateAvailable ? "updates" : "appearance");
          setSettingsOpen(true);
        }}
        onWsClick={() => {
          setSettingsTab("debug");
          setSettingsOpen(true);
        }}
      />

      <main
        style={{
          maxWidth:
            uiSettings.maxContentWidth === 0
              ? "100%"
              : `${uiSettings.maxContentWidth}px`,
        }}
        className="mx-auto w-full flex-1 p-4"
      >
        {activeTab === "market" ? (
          <MarketTab
            authenticated={session.authenticated}
            items={items}
            itemsLoading={itemsLoading}
            favorites={favorites}
            selectedItem={selectedItem}
            orders={marketOrders}
            ordersLoading={marketOrdersLoading}
            ordersError={marketOrdersError}
            ordersFetchedAt={marketOrdersFetchedAt}
            ordersFromCache={marketOrdersFromCache}
            onSelectItem={handleSelectItem}
            onRefreshCatalog={() => loadCatalog(true)}
            onToggleFavorite={handleToggleFavorite}
            onRefreshOrders={(force = true) =>
              selectedItem && loadItemOrders(selectedItem.slug, force)
            }
            onCreateOrderForItem={handleCreateOrderFromMarket}
            onCopyWhisper={handleCopyWhisper}
          />
        ) : activeTab === "rivens" ? (
          <RivensTab
            weapons={rivenWeapons}
            attributes={rivenAttributes}
            catalogLoading={rivenCatalogLoading}
            onRefreshCatalog={() => loadRivenCatalog(true)}
            sniperSnapshot={rivenSniperSnapshot}
            onSniperSnapshotChange={setRivenSniperSnapshot}
            discordConfig={discordConfig}
            onOpenDiscordSettings={() => {
              setSettingsTab("discord");
              setSettingsOpen(true);
            }}
            onCopyWhisper={handleCopyWhisper}
            onNotify={pushToast}
          />
        ) : (
          <MyOrdersTab
            authenticated={session.authenticated}
            currentUserId={session.user?.id ?? null}
            items={items}
            orders={myOrders}
            loading={myOrdersLoading}
            busyOrderId={busyOrderId}
            error={myOrdersError}
            compareOrderId={compareOrderId}
            compareOrders={compareOrders}
            compareLoading={compareLoading}
            compareError={compareError}
            compareFetchedAt={compareFetchedAt}
            compareFromCache={compareFromCache}
            onSignInClick={() => {
              setAuthError(null);
              setAuthModalOpen(true);
            }}
            onNewOrderClick={() => {
              setNewOrderInitialDraft(null);
              setNewOrderError(null);
              setNewOrderOpen(true);
            }}
            onRefreshOrders={loadMyOrders}
            onSaveOrder={handleSaveOrder}
            onCloseQuantity={handleCloseQuantity}
            onDeleteOrder={handleDeleteOrder}
            onCompareOrder={handleCompareOrder}
            onCloseCompare={() => {
              setCompareOrderId(null);
              setCompareOrders([]);
              setCompareError(null);
              setCompareFetchedAt(null);
              setCompareFromCache(false);
            }}
            onCopyWhisper={handleCopyWhisper}
            onNotify={pushToast}
          />
        )}
      </main>

      <AuthModal
        open={authModalOpen}
        busy={authBusy}
        error={authError}
        onClose={() => !authBusy && setAuthModalOpen(false)}
        onSignInPassword={handleSignInPassword}
        onSignInToken={handleSignInToken}
      />

      <OrderFormModal
        open={newOrderOpen}
        items={items}
        favorites={favorites}
        busy={newOrderBusy}
        error={newOrderError}
        initialDraft={newOrderInitialDraft}
        currentUserId={session.user?.id ?? null}
        onLoadItemOrders={loadCachedItemOrders}
        onCopyWhisper={handleCopyWhisper}
        onClose={() => {
          if (!newOrderBusy) {
            setNewOrderOpen(false);
            setNewOrderInitialDraft(null);
          }
        }}
        onSubmit={handleCreateOrder}
      />

      <SettingsDrawer
        open={settingsOpen}
        activeTab={settingsTab}
        onTabChange={setSettingsTab}
        settings={uiSettings}
        savedSettings={savedUiSettings}
        uiSettingsSaving={uiSettingsSaving}
        proxySettings={proxySettings}
        discordConfig={discordConfig}
        wsState={session.wsState}
        authenticated={session.authenticated}
        userStatus={session.status}
        userName={session.user?.ingameName ?? null}
        logs={appLogs}
        onChange={setUiSettings}
        onSaveUiSettings={(next) => handleSaveUiSettings(next, true)}
        onSaveProxySettings={handleSaveProxySettings}
        onSaveDiscordSettings={handleSaveDiscordSettings}
        onTestDiscordWebhook={handleTestDiscordWebhook}
        onClose={() => {
          if (settingsSaveTimerRef.current !== null) {
            void handleSaveUiSettings(latestUiSettingsRef.current, false).catch(
              () => {},
            );
          }
          setSettingsOpen(false);
        }}
        onClearOrdersCache={() => {
          invalidateOrdersCache();
          setMarketOrdersFromCache(false);
        }}
        onClearImageCache={handleClearImageCache}
        onCopyJson={handleCopySettingsJson}
        onReconnectWs={handleReconnectWs}
        onClearLogs={handleClearLogs}
        onCopyLogs={handleCopyLogs}
        onNotify={pushToast}
        updateSettings={updateSettings}
        lastUpdateCheck={lastUpdateCheck}
        updateChecking={updateChecking}
        updateInstalling={updateInstalling}
        updateProgress={updateProgress}
        updateError={updateError}
        onSaveUpdateSettings={handleSaveUpdateSettings}
        onCheckForUpdate={handleCheckForUpdate}
        onInstallUpdate={handleInstallUpdate}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
