import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AuthSessionInfo,
  CreateOrderRequest,
  ItemShort,
  MarketCheckResult,
  Order,
  OrderWithUser,
  UpdateOrderRequest,
  UserStatus,
  WsConnectionState,
} from "./types/wfm";
import * as ipc from "./lib/ipc";
import { TopBar, type AppTab } from "./components/TopBar";
import { MarketTab } from "./components/MarketTab";
import { MyOrdersTab } from "./components/MyOrdersTab";
import { AuthModal } from "./components/AuthModal";
import { OrderFormModal } from "./components/OrderFormModal";
import { ToastContainer, type ToastMessage, type ToastTone } from "./components/Toast";

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("market");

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

  // My orders
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [myOrdersLoading, setMyOrdersLoading] = useState(false);
  const [myOrdersError, setMyOrdersError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [newOrderBusy, setNewOrderBusy] = useState(false);
  const [newOrderError, setNewOrderError] = useState<string | null>(null);

  // Market check drawer
  const [marketCheckOrderId, setMarketCheckOrderId] = useState<string | null>(null);
  const [marketCheckLoading, setMarketCheckLoading] = useState(false);
  const [marketCheckError, setMarketCheckError] = useState<string | null>(null);
  const [marketCheckResult, setMarketCheckResult] =
    useState<MarketCheckResult | null>(null);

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

  const loadItemOrders = useCallback(async (slug: string) => {
    setMarketOrdersLoading(true);
    setMarketOrdersError(null);
    try {
      const list = await ipc.getItemOrders(slug);
      setMarketOrders(list);
    } catch (err) {
      setMarketOrdersError(ipc.formatIpcError(err));
      setMarketOrders([]);
    } finally {
      setMarketOrdersLoading(false);
    }
  }, []);

  // Bootstrap on mount & subscribe to backend events
  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];

    (async () => {
      try {
        const [u1, u2, u3] = await Promise.all([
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
            setMarketCheckOrderId(null);
            setMarketCheckResult(null);
            pushToast("Session expired. Please sign in again.", "error");
          }),
        ]);
        unlisteners.push(u1, u2, u3);
      } catch {
        // Ignore when running outside Tauri webview (e.g., plain browser preview)
      }

      loadCatalog(false);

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
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [loadCatalog, loadMyOrders, pushToast]);

  async function handleSelectItem(item: ItemShort) {
    setSelectedItem(item);
    await loadItemOrders(item.slug);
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

  async function handleSignInPassword(email: string, password: string) {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const info = await ipc.signInPassword(email, password);
      setSession(info);
      setAuthModalOpen(false);
      pushToast(`Signed in as ${info.user?.ingameName ?? "Tenno"} (Invisible).`, "success");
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
      pushToast(`Signed in as ${info.user?.ingameName ?? "Tenno"} (Invisible).`, "success");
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
      setMarketCheckOrderId(null);
      setMarketCheckResult(null);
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

  async function handleCreateOrder(req: CreateOrderRequest) {
    setNewOrderBusy(true);
    setNewOrderError(null);
    try {
      const created = await ipc.createOrder(req);
      setMyOrders((prev) => [created, ...prev]);
      setNewOrderOpen(false);
      pushToast("Order created.", "success");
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

  async function handleCloseOne(id: string) {
    setBusyOrderId(id);
    try {
      await ipc.closeOrder(id, 1);
      setMyOrders((prev) =>
        prev
          .map((o) => (o.id === id ? { ...o, quantity: o.quantity - 1 } : o))
          .filter((o) => o.quantity > 0),
      );
      if (marketCheckOrderId === id) {
        const current = myOrders.find((o) => o.id === id);
        if (current && current.quantity <= 1) {
          setMarketCheckOrderId(null);
          setMarketCheckResult(null);
        }
      }
      pushToast("Closed 1 unit.", "success");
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
      if (marketCheckOrderId === id) {
        setMarketCheckOrderId(null);
        setMarketCheckResult(null);
      }
      pushToast("Order deleted.", "info");
    } catch (err) {
      pushToast(ipc.formatIpcError(err), "error");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleCheckMarket(order: Order, itemSlug: string) {
    setMarketCheckOrderId(order.id);
    setMarketCheckLoading(true);
    setMarketCheckError(null);
    setMarketCheckResult(null);
    try {
      const res = await ipc.checkMarketForOrder(order.id, itemSlug);
      setMarketCheckResult(res);
    } catch (err) {
      setMarketCheckError(ipc.formatIpcError(err));
    } finally {
      setMarketCheckLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0f17] text-slate-100">
      <TopBar
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          if (tab === "orders" && session.authenticated && myOrders.length === 0) {
            loadMyOrders();
          }
        }}
        authenticated={session.authenticated}
        user={session.user}
        status={session.status}
        wsState={session.wsState}
        statusBusy={statusBusy}
        onStatusChange={handleStatusChange}
        onSignInClick={() => {
          setAuthError(null);
          setAuthModalOpen(true);
        }}
        onSignOutClick={handleSignOut}
      />

      <main className="mx-auto w-full max-w-[1040px] flex-1 p-3">
        {activeTab === "market" ? (
          <MarketTab
            items={items}
            itemsLoading={itemsLoading}
            favorites={favorites}
            selectedItem={selectedItem}
            orders={marketOrders}
            ordersLoading={marketOrdersLoading}
            ordersError={marketOrdersError}
            onSelectItem={handleSelectItem}
            onRefreshCatalog={() => loadCatalog(true)}
            onToggleFavorite={handleToggleFavorite}
            onRefreshOrders={() => selectedItem && loadItemOrders(selectedItem.slug)}
            onCopyWhisper={handleCopyWhisper}
          />
        ) : (
          <MyOrdersTab
            authenticated={session.authenticated}
            items={items}
            orders={myOrders}
            loading={myOrdersLoading}
            busyOrderId={busyOrderId}
            error={myOrdersError}
            marketCheckOrderId={marketCheckOrderId}
            marketCheckLoading={marketCheckLoading}
            marketCheckError={marketCheckError}
            marketCheckResult={marketCheckResult}
            onSignInClick={() => {
              setAuthError(null);
              setAuthModalOpen(true);
            }}
            onNewOrderClick={() => {
              setNewOrderError(null);
              setNewOrderOpen(true);
            }}
            onRefreshOrders={loadMyOrders}
            onSaveOrder={handleSaveOrder}
            onCloseOne={handleCloseOne}
            onDeleteOrder={handleDeleteOrder}
            onCheckMarket={handleCheckMarket}
            onCloseMarketCheck={() => {
              setMarketCheckOrderId(null);
              setMarketCheckResult(null);
              setMarketCheckError(null);
            }}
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
        onClose={() => !newOrderBusy && setNewOrderOpen(false)}
        onSubmit={handleCreateOrder}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
