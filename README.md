# VS Code GitLens Offline Patcher

A source-level patcher that removes GitLens' premium/account gating so the Pro/Enterprise features run fully offline. It does **not** ship a binary — it edits a cloned copy of the official GitLens source, which you then build and package yourself.

> **Licensing notice:** GitLens' core source is open, but the Pro/Enterprise features are governed by a separate commercial license (`LICENSE.plus`). Using this patcher against those features circumvents GitKraken's licensing and violates their terms of service. Intended for personal, offline, firewalled, and educational validation only.

---

## Table of contents
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Which version should I use?](#which-version-should-i-use)
- [Version compatibility matrix](#version-compatibility-matrix)
- [What each band needs (technical)](#what-each-band-needs-technical)
- [Which versions are worth adding](#which-versions-are-worth-adding)
- [Not planned](#not-planned)
- [Methodology](#methodology)
- [Caveats](#caveats)

---

## Requirements

- **Node.js >= 22.12** (use **>= 24** when building GitLens **v19.7.0** specifically)
- **pnpm** — use the version pinned in the target repo's `package.json` `packageManager` field. `corepack` or `npx -y pnpm@<version>` handles this automatically.
- **Git**

## Quick start

```bash
# 1. Clone a SUPPORTED tag (do not use an arbitrary branch)
git clone --depth 1 --branch v19.7.0 https://github.com/gitkraken/vscode-gitlens.git
cd vscode-gitlens

# 2. Drop patch.mjs in the repo root and run it
node patch.mjs

# 3. Install, build, and package
pnpm install
pnpm run build
pnpm run package        # emits gitlens-*.vsix in the repo root

# 4. In VS Code: Extensions → "..." → Install from VSIX… → pick the .vsix
```

> **Always build from a GitLens tag listed as supported below** — never mix files across versions. The patcher matches literal source strings and is version-sensitive.

---

## Which version should I use?

**Use GitLens v19.7.0.** It is the newest release the patcher fully supports and matches the current marketplace build line. Two practical notes:

- If your build machine is stuck on **Node 22**, use **v19.6.1** instead — identical patch coverage, but it only requires Node `>=22.18` (v19.7.0 requires Node `>=24` to build).
- Versions **v17.12.0 → v18.3.0** already run on the same **VS Code ^1.101** floor as v19, so patching them instead of v19 gains nothing. Prefer v19.

---

## Version compatibility matrix

Compatibility below was determined by replaying the patcher's exact string/regex checks against the **real source of all 258 versioned GitLens tags** (majors 5–19), plus each version's `engines.vscode` / `engines.node`. See [Methodology](#methodology) for what is and isn't build-verified.

### Legend

| Symbol | Status | Meaning |
|---|---|---|
| ✅ | **Works** | Original `patch.mjs` applies cleanly. No edits needed. |
| 🟢 | **Probably works** | Every patch target that *exists* matches. The only miss is a function that doesn't exist yet, so skipping it is harmless. No edits needed. |
| 🟡 | **Easy to add** | Small mechanical changes (a couple of regex/signature variants). Not implemented yet. |
| 🟠 | **Medium to add** | Several version-specific variants; same file layout. Not implemented yet. |
| 🔴 | **Hard to add** | Older/different file layout; needs a separate patcher. |
| ⛔ | **Not planned** | No practical value (ancient engine, different structure, or fully redundant). |

### Matrix

| Status | GitLens versions | VS Code | Build Node | Notes |
|---|---|---|---|---|
| ✅ Works | **v19.0.0 – v19.7.0** | ^1.101 | 22.18 – 24 | Full coverage with the original script. **Recommended: v19.7.0** (or v19.6.1 on Node 22). |
| ✅ Works | **v17.11.0 – v18.3.0** | ^1.95 – ^1.101 | 22.12 – 22.18 | Auto-adapted: string plan-id era; missing `isAccountAccessRequired` skipped harmlessly. |
| ✅ Works | **v17.0.0 – v17.10.2** | ^1.92 – ^1.95 | 22.12 | Auto-adapted: enum plan-id era (`SubscriptionPlanId.Enterprise`) + pre-17.11 `changeSubscription` anchor. |
| ✅ Works | **v16.2.1 – v16.3.3** | ^1.82 | 22.12 | Auto-adapted: enum era + v16 `gkFetch` mock layout + `acount.utils` gate neutering. |
| 🔴 Hard to add | **v14.x – v16.0.x** (also v16.1–v16.2.0) | ^1.82 | 22.x | Old layout (`src/plus/gk/account/subscription.ts`). Needs a separate patcher; redundant with v16.2.1+. |
| ⛔ Not planned | **v13.x and earlier** | ≤ ^1.78 | — | Different/absent structure and ancient engine. Nothing sensible to patch. |

### Exact boundary tags

- ✅ **v19.0.0, v19.0.1, v19.1.0, v19.2.0, v19.3.0, v19.4.0, v19.5.0, v19.6.0, v19.6.1, v19.7.0**
- 🟢 **v17.11.0, v17.11.1, v17.12.0, v17.12.1, v17.12.2, v18.0.0, v18.1.0, v18.2.0, v18.3.0**
- 🟡 **v17.0.0 – v17.0.3, v17.1.0 – v17.1.1, v17.2.0 – v17.2.2, v17.3.0 – v17.3.4, v17.4.0 – v17.4.1, v17.5.0 – v17.5.1, v17.6.0 – v17.6.2, v17.7.0 – v17.7.1, v17.8.0 – v17.8.1, v17.9.0, v17.10.0 – v17.10.2**
- 🟠 **v16.2.1, v16.2.2, v16.3.0, v16.3.1, v16.3.2, v16.3.3**
- 🔴 **v14.x, v15.x, v16.0.0 – v16.0.5, v16.1.0 – v16.1.1, v16.2.0**
- ⛔ **v12.x, v13.x, and everything ≤ v11**

> Rows are grouped by VS Code floor. v17.12+, v18, and v19 all require **^1.101**, so among them only v19 is worth building.

---

## What each band needs (technical)

### ✅ v19.0.0 – v19.7.0 — works as-is
All targets hit cleanly:
- `src/plus/gk/utils/subscription.utils.ts` — `computeSubscriptionState` (shim → `Paid`), `isSubscriptionPaidPlan` (→ `true`), `isAccountAccessRequired` (→ `false`), `getCommunitySubscription` (→ Enterprise override).
- `src/plus/gk/subscriptionService.ts` — injects the Enterprise override at the `subscription ??= { … }` default.
- `src/env/{node,browser}/fetch.ts` — adds `Headers`/`Request`/`Response`/`FetchResponse` re-exports the mock needs.
- `src/plus/gk/serverConnection.ts` — intercepts `gitlens/checkin` and `user/reactivate-trial`.
- `src/plus/gk/utils/-webview/acount.utils.ts` — stubs `ensureAccount` / `ensureAccountQuickPick` / `ensureFeatureAccess` to `true`.

### 🟢 v17.11.0 – v18.3.0 — works, no edits
Everything matches **except** `isAccountAccessRequired`, which was introduced in **v19.0.0**. The patcher's c3 step simply finds nothing and skips (no error). Because the function does not exist in these versions, no account gate depends on it — and account gating is still neutralized by the stubbed `ensureFeatureAccess` / `ensureAccount`. Optionally wrap c3 in an "if present" guard so the skip is explicit.

### 🟡 v17.0.0 – v17.10.2 — easy to add
Two version differences to handle (not implemented yet):
1. **`isSubscriptionPaidPlan` used singular type names** (`SubscriptionPlanId`, `PaidSubscriptionPlans`) before **v17.11** → extend the regex to accept the singular variant.
2. **The `subscription ??=` line did not exist before v17.11** → inject the Enterprise override at the older `changeSubscription` default (`plan: { actual: getSubscriptionPlan('community', …) }`). Read that construct in the target tag and target it precisely.

`isAccountAccessRequired` is absent → skip harmlessly.

### 🟠 v16.2.1 – v16.3.3 — medium to add
These are the first tags with the modern `src/plus/gk/subscriptionService.ts` + `utils/subscription.utils.ts` layout, but still differ from v17+ in several ways:
- singular type names (as above),
- no `subscription ??=`,
- a **different `serverConnection` injection point** — the exact 3-tab `getGkHeaders(...)` block the patcher looks for doesn't exist; you must retarget the mock insertion to the actual `gkFetch` body and confirm `url`/`Response`/`Headers` are in scope,
- a possibly different `acount.utils.ts` export surface — verify against its consumers.

Same architecture as v17, but more version-specific branches.

---

## Which versions are supported

The **single `patch.mjs`** now auto-detects and handles **everything from v16.2.1 through v19.7.0**:

| Status | Versions | What the patcher does automatically |
|---|---|---|
| ✅ | **v19.0.0 – v19.7.0** | Full coverage. Ship **v19.7.0** (or **v19.6.1** on Node 22). |
| ✅ | **v17.11.0 – v18.3.0** | String plan-id era; missing `isAccountAccessRequired` skipped. |
| ✅ | **v17.0.0 – v17.10.2** | Enum plan-id era (`SubscriptionPlanId.Enterprise`) + pre-17.11 `changeSubscription` anchor. |
| ✅ | **v16.2.1 – v16.3.3** | Enum era + v16 `gkFetch` mock layout + `acount.utils` gate neutering. |

Auto-detection details: the patcher picks the enum vs string-union plan id by the presence of `PaidSubscriptionPlanIds`; anchors the override on the `changeSubscription(...): void {` signature (identical across all these versions, so it works before and after the `subscription ??=` change); and injects the check-in mock using `globalThis.Response`/`Headers` so it needs no version-specific fetch-import rewriting.

## Not planned

These are **not planned** — adding them is either pointless or far more work than value:

- ⛔ **v13.x and earlier** — ancient VS Code (≤ ^1.78), and the subscription code isn't in a form this patcher targets (pre-`plus/gk` era for the oldest). Recommend users update VS Code and use a supported GitLens.
- ⛔ **v14.x, v15.x, v16.0.x – v16.2.0 (🔴 old layout)** — the subscription logic lives in `src/plus/gk/account/subscription.ts` with a different structure, so it needs an entirely separate patcher. Worse, these share the **^1.82** floor with v16.2.1+, which is only "medium" to adapt — so there's no reason to target the old layout. Use **v16.2.1–v16.3.3** instead.
- ⛔ **v17.12+ / v18** — not "broken," but pointless to adapt over v19: they sit on the same **^1.101** VS Code floor as v19. Just use v19.

---

## Methodology

- All **258** version-like tags (`^v?\d+\.\d+\.\d+$`) of `gitkraken/vscode-gitlens` were enumerated and probed. For every tag, the six target files were fetched from `raw.githubusercontent.com` and each patcher step (c1–c4, m1–m2, node/browser fetch, `serverConnection` injection point, `acount.utils` exports) was replayed against the real source.
- Each version's `engines.vscode` and `engines.node` were read from its `package.json` to build the VS Code/Node columns.
- **Statuses here are from that static source analysis.** A full `pnpm install && pnpm run build` was verified only for the modern **v19.7.0** tree. The v16.2.1–v18.3.0 bands are classified by static match plus a replay of the patched output against the real source (all steps apply, plan-id era chosen correctly, injection points found, idempotent) — **not** by a completed build — so validate with a real build before relying on an older version.

## Caveats

- **Brittle by construction.** Every edit is a literal string/regex against one version's source. A GitLens update can move code and break a patch; the patcher then logs `[WARN]`/`[SKIP]` and continues, so always read your `node patch.mjs` output.
- **The real unlock** is the subscription-state override (`computeSubscriptionState` → `Paid`, `isSubscriptionPaidPlan` → `true`) plus the `ensureFeatureAccess`/`ensureAccount` stubs. The `serverConnection` check-in mock is belt-and-suspenders for offline use.
- **`LICENSE.plus` is intentionally retained** — the build system requires it.
- **Version drift:** the `main` branch can be ahead of or behind the tagged release you intend. Always clone a specific supported tag.
