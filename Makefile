SHELL := pwsh.exe
.SHELLFLAGS := -NoProfile -Command
.DEFAULT_GOAL := help

ARGS ?=

.PHONY: help install dev dev-ui typecheck test-ui test-rust test-live test \
	check-rust clippy check build-ui build clean-ui clean-rust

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

clean-ui: ## Remove frontend dist/ build output
	if (Test-Path dist) { Remove-Item -Recurse -Force dist }

clean-rust: ## Run cargo clean on src-tauri/target (opt-in; clears Rust build cache)
	cargo clean --manifest-path src-tauri/Cargo.toml
