# VS Code GitLens Offline Patcher

Patches a cloned copy of GitLens so the **locally-computable** Pro features run offline. It edits source; you build the `.vsix` yourself.

> **Licensing:** GitLens' core is open source, but Pro/Enterprise are under a separate commercial license (`LICENSE.plus`). This bypasses that licensing and violates GitKraken's ToS. Personal/offline/educational use only.

## Requirements
- **Node >= 22.12** (use **>= 24** to build **v19.7.0**)
- **pnpm** (uses the version pinned in the target repo's `packageManager`; `corepack` or `npx -y pnpm@<ver>` handles it)
- Git

## Quick start
```bash
git clone --depth 1 --branch v19.7.0 https://github.com/gitkraken/vscode-gitlens.git
cd vscode-gitlens
# copy patch.mjs into the repo root, then:
node patch.mjs
pnpm install && pnpm run build && pnpm run package   # emits gitlens-*.vsix
```
Install the `.vsix` via VS Code → Extensions → `...` → *Install from VSIX…*. Always build from a tag in the table below; never mix versions.

## Compatibility

One `patch.mjs` auto-adapts across the ✅ rows (detects enum vs string plan-id era, the pre-17.11 `changeSubscription` layout, and the v16 `gkFetch` layout). Only **v19.7.0** is build-verified; other rows are verified by static replay against the real source.

| | Versions | VS Code | Build Node |
|---|---|---|---|
| ✅ | **v19.0.0 – v19.7.0** | ^1.101 | 22.18 (v19.7.0 needs 24) |
| ✅ | **v17.11.0 – v18.3.0** | ^1.95 – ^1.101 | 22.12 – 22.18 |
| ✅ | **v17.0.0 – v17.10.2** | ^1.92 – ^1.95 | 22.12 |
| ✅ | **v16.2.1 – v16.3.3** | ^1.82 | 22.12 |
| 🔴 | v14.x – v16.0.x | ^1.82 | 22.x |
| ⛔ | v13.x and earlier | ≤ ^1.78 | — |

✅ supported · 🔴 different pre-`plus/gk` layout, needs a separate patcher (**not planned** — use v16.2.1+) · ⛔ **not planned** (ancient / nothing to patch). Versions on the same ^1.101 floor as v19 (v17.12+, v18) gain nothing over **v19.7.0** (or **v19.6.1** on Node 22).

## What it unlocks vs. keeps disabled

**Unlocked (local — works offline):** Commit Graph (`graph`), Timeline (`timeline`), Worktrees (`worktrees`).

**Unlocked via BYOK/Copilot (works offline with your key/endpoint):** AI features — `explain-changes`, `review-changes`, `review-orient`, `generate-stashMessage`, `generate-changelog`, `generate-create-pullRequest`, `generate-commits`, `generate-commitMessage`, `conflict-resolution`, `generate-searchQuery`. Uses your Copilot subscription, a local Ollama instance, or any OpenAI-compatible endpoint (LM Studio, vLLM, OpenRouter, etc.) — configure in GitLens AI settings.

**Kept disabled (server-authoritative — nothing to compute locally):** Cloud Patches, Drafts, Launchpad, Start Work/Review, Notifications, Organizations/Teams. Attempting one shows: *“GitLens ‘X’ requires a real GitLens subscription and cannot be unlocked by the offline patcher.”* This is deliberate so these don't half-run and error.

**GitHub login works** — it uses VS Code's auth provider, untouched by the patcher. Features that also need GitKraken cloud (Cloud Patches, Launchpad) still won't work.

## How it works (single pass over a cloned repo)
- **Subscription** → force `Paid`/Enterprise: `computeSubscriptionState`, `isSubscriptionPaidPlan`, `getCommunitySubscription`, and the `changeSubscription` default are overridden (enum `SubscriptionPlanId.Enterprise` vs `'enterprise'` auto-detected).
- **Account gates** → `ensureAccount`/`ensureAccountQuickPick` return `true`.
- **Feature gate** → `ensureFeatureAccess` allows local features (`graph`/`timeline`/`worktrees`) **and AI features** (all `generate-*`, `explain-*`, `review-*`, `conflict-resolution`); server-only features (Launchpad, Cloud Patches, Drafts, Start Work/Review, Notifications, Orgs) show the offline notice and return `false`.
- **Server-backed UI** → `accessCore` denies `launchpad`; Notifications is forced off.
- **Offline check-in** → a mock answers `gitlens/checkin` and `user/reactivate-trial` (via `globalThis.Response`, both old and new `gkFetch` layouts).
- **Identity** → `package.json` is rebranded: `publisher` `eamodio` → `dxrmy`, author `GitKraken - Dxrmy`, and `repository`/`homepage`/`bugs` → this repo. The extension installs as **`dxrmy.gitlens`**, so VS Code never matches it to the Marketplace GitLens and **won't auto-update over the patch**.

## Notes
- **Brittle by design:** every edit is a literal string/regex for a specific version. Read the `[OK]/[SKIP]/[WARN]` output of `node patch.mjs`.
- `LICENSE.plus` is intentionally retained (build-required).
- Client-side gating is fully covered; anything enforced on GitKraken's servers (AI, orgs, licensing) cannot be bypassed and stays disabled by design.
