# AGENTS.md — Warframe Market Helper

Windows Tauri v2 desktop app against the Warframe.market API (`api.warframe.market` + `wss://ws.warframe.market/socket`).
- `src/` — React 19 + TypeScript + Vite 6 + Tailwind CSS v4 frontend (see [src/AGENTS.md](src/AGENTS.md)).
- `src-tauri/` — Rust backend, HTTP/WS clients, caching, storage, tray (see [src-tauri/AGENTS.md](src-tauri/AGENTS.md)).

## Skip Paths
Do not scan or read unless explicitly asked:
`node_modules/`, `dist/`, `src-tauri/target/`, `src-tauri/gen/`, `package-lock.json`, `src-tauri/Cargo.lock`, `src-tauri/icons/`.

## Commands (Make-First Rule — Required)
AI agents MUST run frequent project commands through the root `Makefile` (`make <target>`) instead of invoking raw `npm` or `cargo` commands directly. Run `make help` to list available targets. Only use raw `npm`/`cargo` when a one-off flag cannot be expressed via `make <target> ARGS="..."`.

- List targets (sandbox OK): `make help`
- Install frontend deps (unsandboxed): `make install`
- Dev app / Vite UI only: `make dev` / `make dev-ui`
- Frontend typecheck (sandbox OK): `make typecheck`
- Frontend tests (sandbox OK, Vitest): `make test-ui` (narrow: `make test-ui ARGS="src/lib/filters.test.ts"`)
- Rust unit tests (needs unsandboxed MSVC `link.exe`): `make test-rust` (narrow: `make test-rust ARGS="storage::tests"`)
  - Live API test `live_wfm_v2_smoke` is `#[ignore]`: `make test-live`
- All unit tests (unsandboxed): `make test`
- Rust compile check / clippy: `make check-rust` / `make clippy` (clippy needs unsandboxed)
- Full local check (unsandboxed): `make check` (`typecheck` + `test-ui` + `test-rust`)
- Frontend bundle (sandbox OK): `make build-ui`
- Release build (needs unsandboxed): `make build`
  - Exe: `src-tauri/target/release/warframe-market-helper.exe`
  - Installer: `src-tauri/target/release/bundle/nsis/Warframe Market Helper_0.1.0_x64-setup.exe`
- Signed release build with updater `.sig` (needs unsandboxed + `TAURI_SIGNING_PRIVATE_KEY`): `make build-signed`
- Versioning & release tagging (sandbox OK for `-DryRun`; local commit/tag only, never auto-pushes):
  - Print version / branch / SHA: `make version`
  - Bump SemVer, commit, and tag `vX.Y.Z` on `master`/`main`: `make tag-release VERSION=X.Y.Z` (`ARGS="-DryRun"`)
  - Create annotated dev tag `v<version>-<short_sha>` on `dev`: `make tag-dev` (`ARGS="-DryRun"`)
- Clean build outputs: `make clean-ui` (sandbox OK) / `make clean-rust` (opt-in, clears Rust cache)

## Workflow Conventions
- After code changes, run the narrowest relevant `make` tests (`make typecheck`, `make test-ui`, `make test-rust`) and `make build`. Docs-only edits do not need a rebuild.
- Follow the branching and release workflow in [.agents/rules/git-workflow.md](.agents/rules/git-workflow.md) (feature branch from `dev` -> merge & push `dev` for dev release; merge `dev` into `main` only when asked).
- If `make build` fails with `os error 5: Access is denied` on `warframe-market-helper.exe`, the user's tray app is running. Do **not** kill it — ask the user to exit it and retry.

## Cross-Cutting Contracts
Keep Rust and TypeScript in sync when changing IPC, events, or models:
- **IPC commands**: `src-tauri/src/commands.rs` + registered in `src-tauri/src/lib.rs` <-> `src/lib/ipc.ts`
- **DTOs**: `src-tauri/src/wfm/models.rs` <-> `src/types/wfm.ts`
- **Events (`WFM_EVENTS`)**: `wfm:ws-state`, `wfm:status-changed`, `wfm:auth-expired`, `wfm:app-log`, `wfm:discord-status`, `wfm:riven-sniper-update`, `wfm:update-progress`
- **Bulk orders (`perTrade`)**: WFM v2 sends `platinum` = unit price (`N`), `perTrade` = duplicates per trade (`M`), `quantity` = total items (multiples of `M`). Total trade price is `X = N * M`.

## Guardrails
- Never log, export, hardcode, or commit JWTs, passwords, emails, proxy credentials, Discord webhook URLs, or Tauri signing private keys. `proxy_settings.json`, `discord_settings.json`, and `update_settings.json` stay separate from exported `ui_settings.json`.
- Zero auto-botting / auto-undercutting: quick-fill actions only pre-fill inputs for manual Save.
