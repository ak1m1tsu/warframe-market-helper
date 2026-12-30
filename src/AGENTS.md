# src/AGENTS.md — Frontend (React 19 + TS + Tailwind v4)

## File Map
- `App.tsx`: Root state owner (auth session, items catalog, favorites, my orders, Compare orders, caches, UI/proxy/update settings, startup/manual updater checks & `wfm:update-progress` listener, Tauri event subscriptions, toasts).
- `types/wfm.ts`: TS mirrors of Rust DTOs and `WFM_EVENTS`.
- `styles.css`: Tailwind v4 theme tokens and `:root` CSS vars (must match `DEFAULT_UI_SETTINGS` in `lib/uiSettings.ts`).
- `lib/ipc.ts`: All `invoke` wrappers (including updater settings/check/install commands), event listeners (`onUpdateProgress`), clipboard helper, `formatIpcError`.
- `lib/appInfo.ts`: App metadata (`APP_INFO`, `fallbackVersion`), `resolveAppVersion`, and `formatVersionDisplay` (renders dev SemVer `X.Y.Z-dev.<run>.g<sha>` cleanly).
- `lib/filters.ts` (+ `.test.ts`): Order filtering/sorting, `BulkFilter`, attribute helpers (`hasItemBulk`, `isBulkOrder`, `getOrderPerTrade`, `getOrderTradeTotal`, rank/subtype/stars).
- `lib/whisper.ts` (+ `.test.ts`): In-game `/w` message formatting (single and bulk `Mx "<Item>" for Xp (Np each)`).
- `lib/orderForm.ts` (+ `.test.ts`): 4-way order creation mode helpers (`sell`, `buy`, `bulk_sell`, `bulk_buy`), bulk preview math, and `CreateOrderRequest` validation (`perTrade >= 2`, `quantity % perTrade === 0`).
- `lib/uiSettings.ts` (+ `.test.ts`): UI customization schema, defaults (`scale: 1.11`, `mono`, `thumbSize: 64`, `borderRadius: 5`, `1160x820`, `ordersCacheTtlSec: 60`), CSS var application, JSON import/export.
- `lib/imageCache.ts`: In-memory blob URL cache + deduped fetches over `get_cached_image`.
- `lib/ordersCache.ts`: In-memory TTL cache for `get_item_orders` (shared by Market and Compare).
- `components/TopBar.tsx`: Nav tabs, user status dropdown, clickable WS status pill (`reconnect_ws`), Settings trigger (with `hasUpdateAvailable` indicator dot).
- `components/MarketTab.tsx`: Item search, favorites, dynamic attribute/Trade filters, sort controls, order list.
- `components/OrderList.tsx`: Order table/cards with bulk pricing (`Xp` + `Np × M`), `Bulk ×M` badge, whisper copy.
- `components/MyOrdersTab.tsx`: User's own orders, inline edit (`platinum`, `quantity`, `perTrade`, `visible`), `-M Sold`/`-M Bought` close, delete, **Compare** button.
- `components/MarketCheckDrawer.tsx`: My Orders **Compare** drawer — scrollable list of all matching offers, Market-style filters/sorting, `You` highlight, bulk display, whisper copy, manual quick-fill (`Match best`, `-1p`/`+1p`).
- `components/OrderFormModal.tsx` (+ `.test.tsx`): Create Sell / Buy / Bulk Sell / Bulk Buy order modal with `perTrade` input for all items, non-blocking warning when not flagged `bulkTradable`, live per-trade preview with snap-to-multiple helper, and `quantity % perTrade === 0` validation.
- `components/SettingsDrawer.tsx`: Tabs `appearance` (theme/scale/cache + import/export), `network` (`ProxyMode` + URL), `discord` (webhook URL hint/replace/clear, event toggles, optional alert User ID, test send, last delivery status), `updates` (`components/settings/UpdatesSection.tsx` — Stable/Dev channel selector, auto-check toggle, manual check, release notes, download progress & install), `about` (`components/settings/AboutSection.tsx`), `debug` (live `wfm:app-log` viewer).
- `components/ItemImage.tsx`: Cached thumbnail renderer; **borderless** (`bg-transparent`, no border) to blend into parent background.
- `components/AuthModal.tsx`, `components/Toast.tsx`: Sign-in modal (password/JWT) and toast notifications.

## Frontend Gotchas
- Check `typeof field === "number"` (not loose truthy/nullish checks) for optional numeric order fields (`rank`, `amberStars`, `cyanStars`, `charges`, `perTrade`) so `0` works and `null`/`undefined` never formats as `rank null` or `0A 0C`.
- Show attribute filters (Rank, Subtype, Stars, Trade/Bulk) only when the selected item or loaded orders actually have that attribute.
- When changing `DEFAULT_UI_SETTINGS`, update `:root` vars in `styles.css` and the default assertion in `lib/uiSettings.test.ts` together.
