---
description: Branching and release workflow for features, dev releases, and main stable releases.
---

# Git Workflow & Releases

- **New features — branch from up-to-date `dev`**:
  1. Run `git fetch origin`.
  2. Switch to `dev` and fast-forward it (`git checkout dev; git pull --ff-only origin dev`).
  3. Create a feature branch from `dev` (e.g. `git checkout -b feat/<short-name>`).
- **Feature complete — merge to `dev`, push, and dev release**:
  1. Run the relevant `make` checks (`make typecheck`, `make test-ui`, `make test-rust`, and `make build` for code changes) and commit on the feature branch.
  2. Switch to `dev`, pull latest `origin/dev`, and merge the feature branch into `dev`.
  3. Push `dev` (`git push origin dev`). This automatically triggers `.github/workflows/release-dev.yml`, which tags `v<base>-<short_sha>`, builds/signs the NSIS installer, publishes the prerelease, and updates the rolling `dev-channel` manifest. Check status with `make release-status` (or trigger manually with `make ci-dev` if needed).
- **Stable main release — only when explicitly requested by the user**:
  1. Do **not** merge into `main` or push a `vX.Y.Z` tag unless the user asks.
  2. Merge `dev` into `main` (tracking `origin/main`).
  3. Ask the user for `VERSION=X.Y.Z` if not specified. Because `.github/workflows/release-stable.yml` triggers on SemVer tags (`vX.Y.Z`), not branch pushes alone, run `make tag-release VERSION=X.Y.Z` and `make push-release VERSION=X.Y.Z` to push `main` and the `vX.Y.Z` tag and trigger the stable release.
