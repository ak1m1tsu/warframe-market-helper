# AGENTS.md — Warframe Market Helper

Windows Tauri v2 desktop app against the Warframe.market API (`api.warframe.market` + `wss://ws.warframe.market/socket`).
- `src/` — React 19 + TypeScript + Vite 6 + Tailwind CSS v4 frontend (see [src/AGENTS.md](src/AGENTS.md)).
- `src-tauri/` — Rust backend, HTTP/WS clients, caching, storage, tray (see [src-tauri/AGENTS.md](src-tauri/AGENTS.md)).

## Skip Paths
Do not scan or read unless explicitly asked:
`node_modules/`, `dist/`, `src-tauri/target/`, `src-tauri/gen/`, `package-lock.json`, `src-tauri/Cargo.lock`, `src-tauri/icons/`.

## Commands (Windows PowerShell)
- Frontend typecheck (sandbox OK): `npm run typecheck`
- Frontend tests (sandbox OK, Vitest): `npm test -- --run`
- Rust unit tests (needs unsandboxed MSVC `link.exe`): `cargo test --manifest-path src-tauri/Cargo.toml`
  - Live API test `live_wfm_v2_smoke` is `#[ignore]`.
- Release build (needs unsandboxed): `npm run tauri build`
  - Exe: `src-tauri/target/release/warframe-market-helper.exe`
  - Installer: `src-tauri/target/release/bundle/nsis/Warframe Market Helper_0.1.0_x64-setup.exe`

## Workflow Conventions
- After code changes, run the narrowest relevant tests and `npm run tauri build`. Docs-only edits do not need a rebuild.
- Commit changes locally on `master` after each implemented plan. Never push unless asked.
- If `tauri build` fails with `os error 5: Access is denied` on `warframe-market-helper.exe`, the user's tray app is running. Do **not** kill it — ask the user to exit it and retry.

## Cross-Cutting Contracts
Keep Rust and TypeScript in sync when changing IPC, events, or models:
- **IPC commands**: `src-tauri/src/commands.rs` + registered in `src-tauri/src/lib.rs` <-> `src/lib/ipc.ts`
- **DTOs**: `src-tauri/src/wfm/models.rs` <-> `src/types/wfm.ts`
- **Events (`WFM_EVENTS`)**: `wfm:ws-state`, `wfm:status-changed`, `wfm:auth-expired`, `wfm:app-log`, `wfm:discord-status`
- **Bulk orders (`perTrade`)**: WFM v2 sends `platinum` = unit price (`N`), `perTrade` = duplicates per trade (`M`), `quantity` = total items (multiples of `M`). Total trade price is `X = N * M`.

## Guardrails
- Never log, export, hardcode, or commit JWTs, passwords, emails, proxy credentials, or Discord webhook URLs. `proxy_settings.json` and `discord_settings.json` stay separate from exported `ui_settings.json`.
- Zero auto-botting / auto-undercutting: quick-fill actions only pre-fill inputs for manual Save.
