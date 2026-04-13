# Vacation Tracker – Project Atlas

Hello CODEX, it's previous you. This document is your long-term memory: a panoramic map of everything known about the Vacation Tracker project so any future engineer or LLM incarnation can reorient instantly.

---

## 1. High-Level Architecture

| Layer | Purpose | Key Files / Packages |
| --- | --- | --- |
| **Next.js App (App Router)** | Primary user interface. Runs mostly in the browser with Supabase anon key for scheduler domain data. | `app/`, `components/`, `contexts/`, `hooks/useBootstrapTenant.ts`, `lib/supabaseClient.ts`, `next.config.ts` |
| **Orchestrator Service (Railway)** | Backend platform runtime for BOT + AI assistant: ingress APIs, queue, scheduler, worker, MCP tools, and delivery adapters. | `orchestrator/` |
| **Supabase (Postgres + RLS)** | Persistence layer scoped by `company_id`. All reads/writes originate from the client. Tables of interest: `company_members`, `companies`, `employees`, `statuses`, `tags`, `tag_types`, `days_off` (legacy `accounts` is deprecated). | Remote service (see env variables) |
| **Figma iframe bundles (Vite)** | Desktop and mobile scheduler bundles are isolated and published separately. Desktop lives at `/public/figma/index.html`, mobile lives at `/public/figma-mobile/index.html`. | `figma-make/`, `figma-make-mobile/`, `/public/figma/`, `/public/figma-mobile/` |
| **Shared Utilities** | Cross-environment helpers for Supabase bootstrap, environment hydration, and rendering. | `lib/`, `hooks/`, `types/` |

Key runtime contract:
- The workspace list is derived from `company_members` plus the shared demo company (`55ec6ded-31a6-4369-9a85-cae27a217f36`).
- Signed-out users see only the demo workspace; signed-in users see the demo plus their memberships.
- The selected company is stored locally; after seeding, one **single** GET fetch occurs. The rest of the session is write-only toward Supabase; no polling or background refreshes.

---

## 2. Directory Tour

```
app/
  layout.tsx              - Injects Supabase env vars into the browser runtime.
  page.tsx                - Desktop entry point (embeds `/figma/index.html`).
  mobile/page.tsx         - Mobile entry point (embeds `/figma-mobile/index.html`).
components/
  ...                     - Shared React components rendered by the Next app.
contexts/                 - React context providers (theme, data, etc.).
context-for-llm/          - Reference assets (e.g., Supabase schema snapshot).
figma-make/
  src/
    components/EmployeeScheduler.tsx - Scheduler shell mirrored inside the iframe (state + orchestration).
    components/employee-scheduler/   - Extracted scheduler modules (modals, table shell, reports, shared types/utils).
      SchedulerMainTable.tsx         - Main grid/table rendering extracted from EmployeeScheduler.
      SchedulerToolbar.tsx           - Tools/palette toolbar extracted from EmployeeScheduler.
      SchedulerHeaderModals.tsx      - Header + auth/account/access modal orchestration.
      SchedulerEditStatusesModal.tsx - Edit tags/statuses modal content + popovers.
      SchedulerStateScreen.tsx       - Shared loading/error state screen for tenant bootstrap.
      grouping.ts                    - Shared grouping helpers for horizontal/vertical merged status bars.
      schedulerTypes.ts              - Shared scheduler-specific type definitions (status/group/matrix).
    env-bootstrap.ts                 - Copies exposed env vars to window.__env before React boot.
  vite.config.ts           - Builds the desktop iframe bundle; aliases React to the root install.
  index.html               - Entry HTML for the desktop Vite app.
figma-make-mobile/         - Mobile-only iframe source (isolated from desktop source).
hooks/
  useBootstrapTenant.ts    - Core hook handling tenant resolution, seeding, and data fetch.
lib/
  supabaseClient.ts        - Singleton Supabase browser client factory.
  supabaseServer.ts        - Service-role Supabase client for server-side operations.
middleware.ts              - Host routing (`m.minimal-timeoff.online` -> `/mobile`) and `www` -> apex redirect.
orchestrator/
  src/
    contracts/             - Shared contracts for events, runs, messages, and tools.
    http/                  - Express API surface (`/v1/events/*`, `/v1/control/*`, `/v1/invoke/bot`, `/v1/actions/*`, `/v1/runs/*`, `/v1/mcp`).
    infra/                 - Redis queue/scheduler/worker and Supabase repositories.
    services/              - Ingress routing, control-plane orchestration, schedule materialization, template runtime, and delivery orchestration.
    adapters/              - Channel adapters (`webchat`, `telegram`, `slack`, `teams`) with provider-specific delivery hooks.
  README.md                - Orchestrator-specific runbook.
  package.json             - Standalone build/runtime dependencies and scripts.
public/
  figma/                   - Published desktop assets produced by `figma-make` builds.
  figma-mobile/            - Published mobile assets produced by `figma-make-mobile` builds.
scripts/
  build-figma-bundle.mjs   - Build + publish helper for any figma bundle source/target pair.
  verify-figma-bundle.mjs  - Validates published bundle invariants (`env-bootstrap` ordering, assets, aliases).
test/                      - Root Vitest suites for Next.js UI, middleware, contexts, and Supabase client wiring.
types/                     - Shared TypeScript types.
supabase/
  rls.md                   - Main scheduler-domain RLS policy guide.
  orchestrator_foundation.sql - BOT/assistant platform schema + RLS foundation.
  orchestrator_control_plane.sql - Control-plane tables for encrypted integration secrets, API clients/tokens, and OAuth state.
  orchestrator_telegram_onboarding.sql - Telegram deep-link onboarding tables (`integration_link_tokens`, `telegram_identities`).
  orchestrator_assistant_v1.sql - Assistant v1 migration: `days_off` uniqueness, `assistant_usage_monthly`, and `assistant_apply_operations(...)` RPC.
```

Supporting files:
- `eslint.config.mjs`, `postcss.config.mjs`, `tsconfig.json` – toolchain configuration.
- `package.json`, `package-lock.json` - root UI dependencies and scripts.
- `orchestrator/package.json`, `orchestrator/package-lock.json` - backend orchestrator dependencies and scripts.
- `vitest.config.ts` - root Vitest configuration for UI/runtime tests.
- `context-for-llm/supabase tables structure.txt` – schema overview for Supabase tables.

---

## 3. Data Model Cheat Sheet

| Table | Relevant Columns | Notes |
| --- | --- | --- |
| `company_members` | `id`, `company_id`, `user_id`, `email`, `role`, `created_at` | Membership map for auth users; used to derive accessible workspaces. |
| `accounts` | `id`, `company_id` (nullable), `email`, `provider`, `external_id`, `role` (default `viewer`), `created_at`, `updated_at` | Deprecated legacy table; no longer used by the app flow. |
| `companies` | `id`, `name`, `created_at` | Created by signed-in users and linked via `company_members`. |
| `employees` | `id`, `company_id`, `name`, `created_at`, `deleted_at`, `birthday`, `first_day` | Seeded with 20 default names; reads always filter `deleted_at IS NULL`. |
| `statuses` | `id`, `company_id`, `name`, `color`, `emoji`, `created_at`, `deleted_at` | Seeded with four defaults; soft-delete via `deleted_at` (hidden from palette/reports, still visible in calendar/edit modal). |
| `days_off` | `id`, `company_id`, `employee_id`, `date`, `status_id`, `created_at`, `updated_at` | Loaded immediately after employees/statuses resolve; scheduler writes persist changes in real time. |
| `tag_types` | `id`, `company_id`, `name`, `created_at` | User-managed tag classes. |
| `tags` | `id`, `company_id`, `tag_type_id`, `name`, `color`, `created_at` | Tag rows under a tag class. |
| `employee_tags` | `id`, `company_id`, `employee_id`, `tag_id`, `tag_type_id`, `created_at` | Assignment pivot between employees and tags. |
| `channel_bindings`, `bot_profiles`, `bot_schedules`, `conversations`, `messages`, `agent_runs`, `agent_run_steps`, `pending_actions`, `tool_audit_logs`, `delivery_jobs`, `idempotency_keys` | `company_id` + runtime fields | BOT/assistant runtime foundation tables defined in `supabase/orchestrator_foundation.sql`. |
| `assistant_usage_monthly` | `company_id`, `month_bucket`, `prompt_tokens`, `completion_tokens` | Assistant monthly token usage quota table (created by `supabase/orchestrator_assistant_v1.sql`). |
| `integration_secrets`, `api_clients`, `api_tokens`, `oauth_states` | Encrypted credentials, API clients/tokens, OAuth state | Control-plane tables defined in `supabase/orchestrator_control_plane.sql`. |
| `integration_link_tokens`, `telegram_identities` | One-time Telegram onboarding links + app user ↔ Telegram user identity mapping | Telegram onboarding tables defined in `supabase/orchestrator_telegram_onboarding.sql`. |

### Figma iframe (scheduler) reminders
- The iframe bundles are built with Vite using a dedicated **env-bootstrap** entry (`figma-make/src/env-bootstrap.ts` and `figma-make-mobile/src/env-bootstrap.ts`) that must run before the React app so `window.__env` receives all `NEXT_PUBLIC_/VITE_` variables.
- Vite config must keep the **React/React DOM alias block** so each iframe uses the root React 19 build (no duplicate React).
- Keep the Next.js layout env bootstrap and the iframe env-bootstrap parent fallback so Supabase credentials remain accessible inside both embedded schedulers.
- After any desktop iframe change, run `npm run build:figma:desktop`; after any mobile iframe change, run `npm run build:figma:mobile`. For full publish, use `npm run build:figma:all`.
- **Avoid blank iframes:** Do not import/mount the React app from `env-bootstrap.ts`. The app should only mount from `src/main.tsx` after `DOMContentLoaded`, with `env-bootstrap` running first.
- **Blank-screen prevention checklist (current state):**
  - In both `public/figma/index.html` and `public/figma-mobile/index.html`, generated `assets/app-<hash>.js` must import `assets/env-bootstrap.js` before `assets/index-<hash>.js`.
  - Keep the React/React DOM alias block in both `figma-make/vite.config.ts` and `figma-make-mobile/vite.config.ts`.
  - After any iframe change, rebuild and republish assets, then verify with `npm run verify:figma:all`.

Every Supabase query must filter by `company_id`. The anon key plus Row-Level Security ensures isolation between tenants.

---

## 4. Tenant Bootstrap Lifecycle (`hooks/useBootstrapTenant`)

1. **Auth & Workspace Resolution**
   - Use the Supabase auth session from `AuthContext`.
   - Always include the demo company (`55ec6ded-31a6-4369-9a85-cae27a217f36`).
   - If the user is signed in, fetch `company_members` for `user_id` and resolve company names from `companies`.
2. **Company Selection**
   - Prefer the stored `companyId` (localStorage) when it is still accessible.
   - Otherwise default to the demo workspace.
3. **Seeding (Idempotent)**
   - Check for existing `employees`/`statuses` rows for the company. Only seed when empty.
   - Insert payloads with deterministic timestamps (using `Date.now() + index`).
4. **Initial Fetch**
   - Perform a single `Promise.all` GET for employees (filtered with `.is('deleted_at', null)`) and statuses (all rows, including soft-deleted), ordered by `created_at`.
   - After those resolve, issue a follow-up `select` for `days_off` scoped by `company_id` (never before employees/statuses settle). This still respects the "single read phase" rule.
5. **State Exposure & Mutation Hooks**
   - The hook returns `{ loading, error, companyId, companies, employees, statuses, daysOff, setCompanyId, createCompany, setEmployees, ... }` for consumers like `EmployeeScheduler`.
   - `setEmployees` lets downstream components optimistically adjust the roster after inline edits while remaining in control of when (or if) a refetch occurs.

Error handling is centralized; any failure sets `state.error` with a human-readable message and prevents double inserts.

---

## 5. Environment & Supabase Configuration

Required environment variables (exposed via `NEXT_PUBLIC_`):

```
NEXT_PUBLIC_SUPABASE_URL=<Supabase project URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<Supabase anon key>
NEXT_PUBLIC_SITE_URL=<public site origin for auth redirects>
NEXT_PUBLIC_ORCHESTRATOR_URL=<orchestrator base URL for control-plane UI>
```

Orchestrator service variables (server-side):
```
REDIS_URL=<redis connection string>
SUPABASE_SERVICE_ROLE_KEY=<supabase service role key>
ORCHESTRATOR_PUBLIC_URL=<public orchestrator url>
ORCHESTRATOR_TRUSTED_ORIGINS=<comma-separated allowed browser origins>
ORCHESTRATOR_ASSISTANT_HANDLE=@assistant
ORCHESTRATOR_SCHEDULER_TICK_MS=5000
ORCHESTRATOR_SCHEDULE_MATERIALIZE_BATCH=50
ORCHESTRATOR_WORKER_CONCURRENCY=8
ORCHESTRATOR_JOB_MAX_RETRIES=5
ORCHESTRATOR_DELETE_CONFIRM_TTL_MINUTES=30
ORCHESTRATOR_SECRETS_MASTER_KEY=<master key for AES-GCM secret encryption>
ORCHESTRATOR_TELEGRAM_BOT_TOKEN=<telegram bot token used by onboarding/runtime delivery>
ORCHESTRATOR_TELEGRAM_BOT_USERNAME=<bot username for deep links, e.g. minimal_timeoff_bot>
ORCHESTRATOR_TELEGRAM_LINK_SECRET=<separate HMAC secret for one-time link tokens>
ORCHESTRATOR_TELEGRAM_LINK_TTL_MINUTES=10
SLACK_CLIENT_ID=<optional for Slack OAuth>
SLACK_CLIENT_SECRET=<optional for Slack OAuth>
SLACK_REDIRECT_URI=<optional for Slack OAuth callback>
TELEGRAM_WEBHOOK_SECRET=<optional for Telegram webhook verification>
OPENAI_API_KEY=<optional, used in later AI phases>
OPENROUTER_API_KEY=<required for assistant planner/model calls>
OPENROUTER_API=<legacy alias supported if OPENROUTER_API_KEY is unset>
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL_PRIMARY=openai/gpt-5-nano
OPENROUTER_MODEL_FALLBACK=deepseek/deepseek-chat
ORCHESTRATOR_AI_TIMEOUT_MS=15000
ORCHESTRATOR_ASSISTANT_EXECUTION_MODE=shadow
```

Telegram onboarding note: `chat_id` is not configured in env. Linking is done via one-time signed deep links from the Automation modal.

If you enable a custom Supabase auth domain (example: `https://your-project-ref.supabase.co`), set `NEXT_PUBLIC_SUPABASE_URL` to that domain and update the Google OAuth redirect URI to `https://your-project-ref.supabase.co/auth/v1/callback` with JavaScript origin `https://minimal-timeoff.online`.

How they propagate:
1. `app/layout.tsx` serializes all `NEXT_PUBLIC_` vars and injects them into `window.__env` for every page.
2. `figma-make/src/env-bootstrap.ts` and `figma-make-mobile/src/env-bootstrap.ts` read `window.__env`, merge any `import.meta.env`, and attach the result to `window.env` for backward compatibility.
3. `lib/supabaseClient.ts` consumes `window.__env` and uses Supabase browser auth persistence defaults for stable session restore across page reloads.

If any layer fails to expose these variables, the iframe will render "Unable to load workspace data. Supabase credentials are not configured."

Auth persistence note: session restore relies on Supabase browser storage defaults (stable across refresh in the same host).

RLS policies for this project live in `supabase/rls.md`. This file contains the full SQL needed to enable and update row-level security for all tenant-scoped tables, including member role rules, domain sharing, and last-admin protection. Apply it in the Supabase SQL editor whenever policies change.

---

## 6. Figma iframe Workflow (Vite Bundles)

The embedded schedulers under `/public/figma/` (desktop) and `/public/figma-mobile/` (mobile) must always reflect the latest logic. Follow this whenever you modify:
- Supabase bootstrap/auth (`hooks/useBootstrapTenant.ts`, `lib/supabaseClient.ts`, `contexts/AuthContext.tsx`, `components/AuthRedirectHandler.tsx`).
- Desktop iframe components (`figma-make/src/components/**`).
- Mobile iframe components (`figma-make-mobile/src/components/**`).
- Environment loaders (`app/layout.tsx`, `figma-make/src/env-bootstrap.ts`, `figma-make-mobile/src/env-bootstrap.ts`).
- Vite configuration (`figma-make/vite.config.ts`, `figma-make-mobile/vite.config.ts`).

**Build & Publish Steps**
1. `npm install` (repo root).
2. `npm run build:figma:desktop` (desktop only) or `npm run build:figma:mobile` (mobile only).
3. `npm run build:figma:all` to rebuild/publish both.
4. Commit updated hashes in `/public/figma/**` and `/public/figma-mobile/**`.
5. Validate invariants with `npm run verify:figma:all`.

**Non-Negotiable Settings**
- `figma-make/src/env-bootstrap.ts` and `figma-make-mobile/src/env-bootstrap.ts` must remain the credential hydration entry points and execute before the main app bundles.
- Both Vite configs must keep aliases that point `react` and `react-dom` to the workspace root.
- Desktop/mobile source trees are intentionally isolated (`figma-make/` vs `figma-make-mobile/`) so mobile changes do not regress desktop.

---

## 6.1 Orchestrator Platform (BOT Runtime + Control Plane)

The orchestration platform lives in `orchestrator/` and runs as a separate Railway service.

Current platform includes:
- `Ingress API` endpoints for `webchat`, `telegram`, `slack`, and `teams`.
- `Queue + Worker + Scheduler` infrastructure (Redis-backed, distributed scheduler lock).
- `BOT runtime v1` with schedule materialization + template outputs (`daily_summary`, `weekly_summary`, `upcoming_timeoff_reminder`, `anomaly_report`).
- `Assistant runtime v1` (Slack `app_mention`/thread-reply + Telegram mention/reply): mention -> LLM plan (OpenRouter) -> deterministic resolve -> SQL audit -> shadow/write execution, with short conversation-context carryover for follow-up clarifications.
- `Assistant confirmations` for risky operations (clear/low-confidence), pending action lifecycle (`assistant_write`), and yes/no confirm flow.
- `Assistant safety controls`: per-company monthly token quota (`assistant_usage_monthly`), model fallback, fail-closed execution, and company-timezone date parsing rules (`today/сегодня`, `this week`, and no-year normalization).
- `Control-plane API` for profile/integrations/schedules/manual invoke/API tokens/webhooks/admin webchat panel.
- `Telegram secure onboarding` via one-time signed deep links (`connect_private` + `link_group`) with runtime company binding enforcement.
- `Encrypted integration secrets` with AES-256-GCM and orchestrator-only decrypt path.
- `MCP` tool surface (`/v1/mcp`) with guarded data tools and audit trace.
- `Audit/run persistence` via `supabase/orchestrator_foundation.sql`, `supabase/orchestrator_control_plane.sql`, and `supabase/orchestrator_assistant_v1.sql`.
- `Observability`: correlation IDs, metrics (`/metrics`), and structured logs.

Platform API surface:
- `POST /v1/events/webchat`
- `POST /v1/events/telegram`
- `POST /v1/events/slack`
- `POST /v1/events/teams`
- `GET/PUT /v1/control/profile`
- `GET /v1/control/integrations`
- `POST /v1/control/integrations/telegram/connect-link`
- `POST /v1/control/integrations/telegram/disconnect`
- `POST /v1/control/integrations/slack/install-url`
- `GET /v1/control/integrations/slack/callback`
- `POST /v1/control/integrations/slack/disconnect`
- `GET/POST /v1/control/schedules`
- `PUT/DELETE /v1/control/schedules/:id`
- `POST /v1/control/schedules/:id/pause`
- `POST /v1/control/schedules/:id/resume`
- `POST /v1/control/invoke/bot`
- `POST /v1/control/notifications/debug-now`
- `GET/POST /v1/control/api-clients`
- `POST /v1/control/api-tokens`
- `POST /v1/control/api-tokens/:id/revoke`
- `GET /v1/control/webhooks`
- `GET /v1/control/webchat/conversations`
- `GET /v1/control/webchat/messages`
- `POST /v1/control/webchat/send`
- `POST /v1/invoke/bot`
- `POST /v1/actions/{pending_action_id}/confirm`
- `POST /v1/actions/{pending_action_id}/cancel`
- `GET /v1/runs/{run_id}`
- `GET /v1/stream/{conversation_id}`
- `POST /v1/mcp`

Current boundary:
- BOT schedule/manual output pipeline is implemented.
- Assistant v1 is implemented for mention-driven structured operations (`days_off`, `employees.birthday`, `employees.first_day`) with confirmation and fail-closed behavior.
- Broader autonomous tool-planning beyond the assistant DSL remains a later phase.

---

## 7. UI Integration Highlights

- `figma-make/src/components/EmployeeScheduler.tsx` consumes `useBootstrapTenant`. It renders:
  - A team members table sourced from Supabase employees (inline add/rename/delete actions persist to Supabase and drop soft-deleted rows locally).
  - A palette panel sourced from Supabase statuses (`color`, `emoji`, `name`).
  - A calendar grid hydrated with `days_off` records; brush/fill strokes upsert statuses while eraser deletes them.
  - ABC tag columns seeded from column-specific palettes (A = country flags, B = Office/Remote, C = Tech/Marketing/Operations).
  - A desktop-only `Automation` control-plane entry point that opens one structured modal with three blocks: `Integrations`, `Notifications`, and `AI Assistant` (single connect/disconnect action per integration row, Telegram secure connect via generated deep-link, `UTC±` timezone selector, debug-now test dispatch with run/delivery diagnostics, and read-only token budget placeholder).
  - Loading and error placeholders.
- Next host routing is handled by `middleware.ts`: mobile user-agents hitting apex root are redirected to `m.minimal-timeoff.online`, and mobile host root rewrites to `/mobile` to embed the mobile iframe bundle.


### Auth & Modal Architecture Notes

- Supabase Auth lives entirely in the browser. The auth state is centralized in `contexts/AuthContext.tsx` and consumed inside the iframe app (`figma-make/src/App.tsx`) so session updates, refreshes, and logout propagate consistently.
- Auth UI is modular. Login/signup is handled by `figma-make/src/components/AuthModal.tsx`, and account management (email/password update + logout) is handled by `figma-make/src/components/AccountModal.tsx`.
- Access management is modular too: `figma-make/src/components/ManageAccessModal.tsx` handles invites, role updates, and domain-wide viewer sharing for a workspace.
- Report tag filtering is centralized in `figma-make/src/components/ReportFilterModal.tsx`; the same filter state drives both the main schedule and the Summary Report, and the shared filter button opens the same modal from both toolbars.
- BOT/AI control-plane UI is modular: `figma-make/src/components/BotAssistantSettingsModal.tsx` implements the desktop modal, and `figma-make/src/components/useAutomationSettings.ts` handles authenticated direct calls to orchestrator (`Authorization: Bearer <supabase access token>`).
- Intentional shift toward modular windows and surfaces. The scheduler shell remains in `figma-make/src/components/EmployeeScheduler.tsx`, while isolated UI slices are extracted into focused modules to reduce cross-impact during updates.
- Recent refactor: the main table/grid rendering now lives in `figma-make/src/components/employee-scheduler/SchedulerMainTable.tsx`, the tools/palette toolbar lives in `figma-make/src/components/employee-scheduler/SchedulerToolbar.tsx`, header/auth/access orchestration lives in `figma-make/src/components/employee-scheduler/SchedulerHeaderModals.tsx`, loading/error handling lives in `figma-make/src/components/employee-scheduler/SchedulerStateScreen.tsx`, the status/tag edit surface lives in `figma-make/src/components/employee-scheduler/SchedulerEditStatusesModal.tsx`, shared scheduler types were moved to `figma-make/src/components/employee-scheduler/schedulerTypes.ts`, and grouping helpers moved to `figma-make/src/components/employee-scheduler/grouping.ts`.
- Grid consistency note: row pitch in the scheduler table is now aligned to `TAG_CELL_SIZE` (no hidden +1 stride), and horizontal separators are rendered on cell boundaries so merged tag bars and calendar grid lines stay visually synchronized.
- Source of truth. Use `AuthContext` for session state, and `useBootstrapTenant` for tenant identity/data; do not re-instantiate Supabase clients ad-hoc.

#### Architecture Log (multi-modal shell)
This section tracks how the scheduler UI evolves into a set of independent, reusable modals/features:
1. `AuthModal` (login/signup) extracted from the scheduler.
2. `AccountModal` (profile/email/password/logout) extracted from the scheduler.
3. `ManageAccessModal` (invite members, update roles, domain sharing) extracted from the scheduler.
4. `ReportFilterModal` (tag filters shared across main grid + summary report) extracted from the scheduler.
5. `SchedulerMainTable` (core table/grid rendering + interactions) extracted from the scheduler shell.
6. `SchedulerToolbar` (tools/palette controls) extracted from the scheduler shell.
7. `SchedulerHeaderModals` (header + auth/account/manage access wrappers) extracted from the scheduler shell.
8. `SchedulerEditStatusesModal` (status/tag management modal) extracted from the scheduler shell.
9. `SchedulerStateScreen` (loading/error states) extracted from the scheduler shell.
10. `grouping.ts` (status/tag group shaping helpers) extracted from the scheduler shell.
11. `BotAssistantSettingsModal` (desktop control-plane modal for BOT/AI settings) extracted from the scheduler shell.
12. `useAutomationSettings` (orchestrator API hook with JWT auth) extracted from UI event handlers.

Remember: after the initial GET, there is no automatic synchronization. Mutations should trigger targeted refresh helpers only when strictly required so the “single read phase” principle remains intact.

---

## 8. Development Commands

```bash
npm run dev          # Start Next.js (http://localhost:3000)
npm run lint         # Lint workspace (may include legacy warnings)
npm run build        # Production build of Next.js
npm run test         # Run orchestrator + web automated tests (Vitest)
npm run test:coverage # Run orchestrator + web tests with coverage report
npm run test:web     # Run root web/UI tests only
npm run test:web:watch # Watch mode for root web/UI tests
npm run test:web:coverage # Run root web/UI tests with coverage report
npm run test:orchestrator # Run orchestrator tests only
npm run test:orchestrator:coverage # Run orchestrator tests with coverage
npm run orchestrator:dev    # Start orchestrator service in watch mode
npm run orchestrator:build  # Compile orchestrator service
npm --prefix orchestrator run test        # Direct orchestrator test run
npm --prefix orchestrator run test:watch  # Watch-mode orchestrator tests

npm run build:figma:desktop  # Build + publish desktop iframe assets
npm run build:figma:mobile   # Build + publish mobile iframe assets
npm run build:figma:all      # Build + publish both bundles
npm run verify:figma:all     # Verify published bundle contracts
```

Lint failures currently stem from legacy/generated assets; tackle them separately when time permits.

---

## 9. Testing & Verification Checklist

- Supabase credentials resolve (check console for absence of "Unable to load workspace data").
- Signed-out users see only the demo workspace; signed-in users see demo + their memberships.
- Creating a company inserts `companies` + `company_members` and selects the new workspace.
- `employees` and `statuses` tables contain seed data only once per company.
- `public/figma/` and `public/figma-mobile/` assets are rebuilt whenever bootstrap/auth/iframe logic changes.
- Run `npm run test` on every functional change (orchestrator + web suites).
- Run `npm run test:coverage` periodically and track uncovered critical paths across both suites.
- Web/UI coverage thresholds are enforced in `vitest.config.ts` (80/70/80/80 for statements/branches/functions/lines).
- Run `npm run build` before merging to catch Next.js compile issues.
- Run `npm run build:figma:all` and `npm run verify:figma:all` when iframe logic changes.
- Run `npm run orchestrator:build` after orchestrator changes.
- Apply `supabase/orchestrator_foundation.sql` whenever platform table contracts or platform RLS policies change.
- Apply `supabase/orchestrator_control_plane.sql` whenever control-plane schemas (secrets/API tokens/OAuth state) change.
- Apply `supabase/orchestrator_telegram_onboarding.sql` whenever Telegram onboarding contracts change (`integration_link_tokens`, `telegram_identities`).
- Apply `supabase/orchestrator_assistant_v1.sql` when enabling assistant v1 DB contracts (`days_off` uniqueness, `assistant_usage_monthly`, `assistant_apply_operations(...)` RPC).
- CI auto-validation is configured in `.github/workflows/tests.yml` (`test` + `build` on push/PR).

---
## 10. Known Constraints & Future Notes

- RLS enforces company scoping; never issue unfiltered selects.
- No `app/api` routes in the Next.js UI app. Server-side Supabase usage exists in the separate `orchestrator` service only.
- Session remains write-only after the initial fetch. If future requirements need live updates, revisit the “single GET” rule explicitly.
- When collaborating, mention in prompts that the iframe bundle requires rebuilding so the embedded UI stays synchronized.

---

## 11. Quick Reference Messages

- “Unable to load workspace data. Supabase credentials are not configured.” → Check env bootstrap layers.
- Supabase 400 with `company_id` null → Ensure account insert receives a non-null `company_id` (create/fetch company first).
- Blank iframe → Verify env-bootstrap script runs before main bundle and React aliasing is intact.

Stay aligned with this map and you (future CODEX) will always know where you are.

---

## 12. Railway Deployment (Next.js 15.5.9)

- **Typed Supabase client is mandatory.** The workspace uses `types/supabase.ts` to describe every table. `lib/supabaseClient.ts` instantiates Supabase with `createClient<Database>()`.
- **No `/app/api` routes.** The App Router API directory was removed; all reads/writes go through the browser Supabase client.
- **Single Railway service, host-based routing.** Attach both custom domains to one service:
  - `minimal-timeoff.online` (desktop)
  - `m.minimal-timeoff.online` (mobile)
  Middleware routes `m.` root requests to `/mobile`.
- **Environment variables in Railway (Next app).** Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL=https://minimal-timeoff.online`, `NEXT_PUBLIC_ORCHESTRATOR_URL=<orchestrator public url>`.
- **Environment variables in Railway (orchestrator service).** Set `REDIS_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ORCHESTRATOR_PUBLIC_URL`, `ORCHESTRATOR_TRUSTED_ORIGINS`, `ORCHESTRATOR_SECRETS_MASTER_KEY`, scheduler/worker limits, and optional Slack/Telegram OAuth secrets.
- **Build steps.** Run `npm install`, `npm run build`, and when iframe sources changed run `npm run build:figma:all` + `npm run verify:figma:all`.
- **Mobile routing policy.** Requests to `https://minimal-timeoff.online/` from mobile user-agents are redirected to `https://m.minimal-timeoff.online/` (no desktop override path at root).
- **Canonical host.** Redirect `www.minimal-timeoff.online` to `minimal-timeoff.online` (301) to keep one desktop origin.


