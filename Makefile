SHELL := pwsh.exe
.SHELLFLAGS := -NoProfile -Command
.DEFAULT_GOAL := help

ARGS ?=
VERSION ?=

.PHONY: help install dev dev-ui typecheck test-ui test-rust test-live test \
	check-rust clippy check build-ui build build-signed version tag-release tag-dev \
	push-release ci-release ci-dev release-status clean-ui clean-rust

help: ## Show available targets
	@Write-Host "Warframe Market Helper - Makefile targets:" -ForegroundColor Cyan
	@Select-String -Path Makefile -Pattern '^[a-zA-Z0-9_-]+:.*?## ' | ForEach-Object { $$parts = $$_.Line -split ':.*?## '; Write-Host ('  {0,-14} {1}' -f $$parts[0], $$parts[1]) }

install: ## Install frontend dependencies cleanly (npm ci)
	npm ci

dev: ## Start full Tauri desktop app in dev mode
	npm run tauri dev

dev-ui: ## Start Vite frontend dev server only
	npm run dev

typecheck: ## Run TypeScript typecheck (sandbox OK)
	npm run typecheck

test-ui: ## Run Vitest frontend tests (sandbox OK; pass ARGS="path" to filter)
	npm test -- --run $(ARGS)

test-rust: ## Run Rust unit tests (unsandboxed on Windows; pass ARGS="filter" to narrow)
	cargo test --manifest-path src-tauri/Cargo.toml $(ARGS)

test-live: ## Run ignored live WFM v2 API smoke test (unsandboxed, requires network)
	cargo test --manifest-path src-tauri/Cargo.toml -- --ignored $(ARGS)

test: test-ui test-rust ## Run both frontend and Rust unit test suites

check-rust: ## Run fast Rust compile check without linking tests
	cargo check --manifest-path src-tauri/Cargo.toml

clippy: ## Run Rust clippy lints across all targets (unsandboxed on Windows)
	cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets

check: typecheck test-ui test-rust ## Run full local verification (typecheck + UI tests + Rust tests)

build-ui: ## Build production frontend bundle (sandbox OK)
	npm run build

build: ## Build release Windows Tauri executable + NSIS installer (unsandboxed)
	npm run tauri build

build-signed: ## Build signed release NSIS installer + .sig + updater artifacts (requires TAURI_SIGNING_PRIVATE_KEY)
	@if ([string]::IsNullOrWhiteSpace($$env:TAURI_SIGNING_PRIVATE_KEY)) { [Console]::Error.WriteLine('Error: TAURI_SIGNING_PRIVATE_KEY is not set. Export your Tauri minisign private key before running make build-signed.'); exit 1 }
	npm run tauri build -- --config src-tauri/tauri.release.conf.json $(ARGS)

version: ## Print current app version, git branch, and short SHA
	@$$ver = (Get-Content -Raw src-tauri/tauri.conf.json | ConvertFrom-Json).version; $$branch = (git rev-parse --abbrev-ref HEAD).Trim(); $$sha = (git rev-parse --short=7 HEAD).Trim(); Write-Host "Version: $$ver | Branch: $$branch | Commit: $$sha"

tag-release: ## Bump version, commit, and tag vX.Y.Z (requires VERSION=X.Y.Z; pass ARGS="-DryRun")
	@if ([string]::IsNullOrWhiteSpace('$(VERSION)')) { [Console]::Error.WriteLine('Error: VERSION is required (e.g. make tag-release VERSION=0.2.0)'); exit 1 }
	pwsh -NoProfile -File scripts/release.ps1 -Mode release -Version "$(VERSION)" $(ARGS)

tag-dev: ## Create local annotated dev tag v<version>-<short_sha> on dev branch
	pwsh -NoProfile -File scripts/release.ps1 -Mode dev $(ARGS)

push-release: ## Push current branch and tag vX.Y.Z to origin (requires VERSION=X.Y.Z; pass ARGS="--dry-run")
	@if ([string]::IsNullOrWhiteSpace('$(VERSION)')) { [Console]::Error.WriteLine('Error: VERSION is required (e.g. make push-release VERSION=0.2.0)'); exit 1 }
	@$$remote = (git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>$$null); if ($$LASTEXITCODE -eq 0 -and $$remote -match '^origin/(.+)$$') { $$target = $$Matches[1] } else { $$target = (git rev-parse --abbrev-ref HEAD).Trim() }; git push origin "HEAD:$$target" "v$(VERSION)" $(ARGS)

ci-release: ## Dispatch Release (Stable) GitHub Actions workflow (requires VERSION=X.Y.Z)
	@if ([string]::IsNullOrWhiteSpace('$(VERSION)')) { [Console]::Error.WriteLine('Error: VERSION is required (e.g. make ci-release VERSION=0.2.0)'); exit 1 }
	gh workflow run release-stable.yml -f tag=v$(VERSION) $(ARGS)

ci-dev: ## Dispatch Release (Dev Channel) GitHub Actions workflow
	gh workflow run release-dev.yml $(ARGS)

release-status: ## Show recent GitHub Actions runs and releases
	gh run list --limit 10
	gh release list --limit 5

clean-ui: ## Remove frontend dist/ build output
	if (Test-Path dist) { Remove-Item -Recurse -Force dist }

clean-rust: ## Run cargo clean on src-tauri/target (opt-in; clears Rust build cache)
	cargo clean --manifest-path src-tauri/Cargo.toml
