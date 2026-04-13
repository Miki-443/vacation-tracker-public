-- Vacation Tracker Orchestrator Foundation
-- Purpose: platform schema for BOT + AI assistant runtime.
-- Scope: foundational tables, indexes, and RLS policies.
-- Note: business logic for BOT/assistant behavior is implemented separately.

create extension if not exists pgcrypto;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Channel bindings (channel -> company).
create table if not exists public.channel_bindings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null check (provider in ('webchat', 'telegram', 'slack', 'teams')),
  external_channel_id text not null,
  binding_scope text not null default 'channel' check (binding_scope in ('channel')),
  status text not null default 'active' check (status in ('active', 'paused', 'disabled')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, external_channel_id)
);

create trigger trg_channel_bindings_touch_updated_at
before update on public.channel_bindings
for each row execute function public.touch_updated_at();

-- Per-channel BOT/assistant profile settings.
create table if not exists public.bot_profiles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel_binding_id uuid not null references public.channel_bindings(id) on delete cascade,
  mode text not null default 'assistant' check (mode in ('bot', 'assistant', 'hybrid')),
  assistant_handle text not null default '@assistant',
  bot_enabled boolean not null default true,
  assistant_enabled boolean not null default true,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (channel_binding_id)
);

create trigger trg_bot_profiles_touch_updated_at
before update on public.bot_profiles
for each row execute function public.touch_updated_at();

-- Scheduling configuration for BOT timer jobs.
create table if not exists public.bot_schedules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel_binding_id uuid not null references public.channel_bindings(id) on delete cascade,
  profile_id uuid references public.bot_profiles(id) on delete set null,
  name text not null,
  cron_expr text not null,
  timezone text not null default 'UTC',
  next_run_at timestamptz,
  is_active boolean not null default true,
  payload jsonb not null default '{}'::jsonb,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_bot_schedules_touch_updated_at
before update on public.bot_schedules
for each row execute function public.touch_updated_at();

create index if not exists idx_bot_schedules_company_next_run
on public.bot_schedules(company_id, next_run_at)
where is_active = true;

-- Conversation/thread envelope per bound channel.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel_binding_id uuid not null references public.channel_bindings(id) on delete cascade,
  external_thread_id text not null,
  topic text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (channel_binding_id, external_thread_id)
);

create trigger trg_conversations_touch_updated_at
before update on public.conversations
for each row execute function public.touch_updated_at();

-- Inbound/outbound/system messages.
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  channel_binding_id uuid not null references public.channel_bindings(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound', 'system')),
  external_message_id text,
  actor_id text,
  actor_name text,
  body text not null,
  raw_payload jsonb not null default '{}'::jsonb,
  correlation_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_created_at
on public.messages(conversation_id, created_at);

create index if not exists idx_messages_company_created_at
on public.messages(company_id, created_at);

-- Run lifecycle for bot/assistant executions.
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel_binding_id uuid not null references public.channel_bindings(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  mode text not null check (mode in ('bot', 'assistant')),
  trigger_type text not null check (trigger_type in ('schedule', 'manual_invoke', 'mention', 'direct_message', 'action_confirm', 'action_cancel')),
  status text not null check (status in ('queued', 'running', 'awaiting_confirmation', 'completed', 'failed', 'cancelled')),
  source_provider text not null check (source_provider in ('webchat', 'telegram', 'slack', 'teams')),
  source_event_id text,
  correlation_id text not null,
  input_message_id uuid references public.messages(id) on delete set null,
  output_message_id uuid references public.messages(id) on delete set null,
  error_code text,
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source_provider, source_event_id)
);

create index if not exists idx_agent_runs_company_created_at
on public.agent_runs(company_id, created_at);

create index if not exists idx_agent_runs_status_created_at
on public.agent_runs(status, created_at);

-- Step-level trace within each run.
create table if not exists public.agent_run_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  step_index integer not null,
  step_type text not null check (step_type in ('router', 'planner', 'tool_call', 'model_call', 'delivery', 'system')),
  tool_name text,
  status text not null check (status in ('ok', 'error')),
  request_payload jsonb,
  response_payload jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  unique (run_id, step_index)
);

create index if not exists idx_agent_run_steps_run_step
on public.agent_run_steps(run_id, step_index);

-- Confirmation gate for destructive operations.
create table if not exists public.pending_actions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  conversation_id uuid references public.conversations(id) on delete set null,
  action_type text not null check (action_type in ('delete', 'assistant_write')),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'executed', 'expired', 'failed')),
  requested_by_actor_id text not null,
  confirmed_by_actor_id text,
  confirmation_token uuid not null default gen_random_uuid(),
  action_payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  executed_at timestamptz
);

create trigger trg_pending_actions_touch_updated_at
before update on public.pending_actions
for each row execute function public.touch_updated_at();

create unique index if not exists idx_pending_actions_confirmation_token
on public.pending_actions(confirmation_token);

create index if not exists idx_pending_actions_company_status
on public.pending_actions(company_id, status);

-- Immutable tool audit ledger.
create table if not exists public.tool_audit_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  pending_action_id uuid references public.pending_actions(id) on delete set null,
  tool_name text not null,
  action text not null check (action in ('read', 'write', 'delete_request', 'delete_confirm')),
  actor_id text not null,
  target_table text,
  scoped_company_id uuid not null references public.companies(id) on delete cascade,
  request_payload jsonb,
  response_payload jsonb,
  success boolean not null,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_tool_audit_logs_company_created_at
on public.tool_audit_logs(company_id, created_at);

-- Monthly AI token usage ledger per company.
create table if not exists public.assistant_usage_monthly (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  month_bucket date not null,
  prompt_tokens bigint not null default 0,
  completion_tokens bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, month_bucket)
);

create trigger trg_assistant_usage_monthly_touch_updated_at
before update on public.assistant_usage_monthly
for each row execute function public.touch_updated_at();

create index if not exists idx_assistant_usage_monthly_company_month
on public.assistant_usage_monthly(company_id, month_bucket);

-- Delivery queue persistence snapshot.
create table if not exists public.delivery_jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  channel_binding_id uuid not null references public.channel_bindings(id) on delete cascade,
  provider text not null check (provider in ('webchat', 'telegram', 'slack', 'teams')),
  status text not null default 'queued' check (status in ('queued', 'processing', 'delivered', 'failed', 'dead_letter')),
  attempt_count integer not null default 0,
  max_attempts integer not null default 5,
  scheduled_at timestamptz not null default now(),
  last_attempt_at timestamptz,
  delivered_at timestamptz,
  error_message text,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, idempotency_key)
);

create trigger trg_delivery_jobs_touch_updated_at
before update on public.delivery_jobs
for each row execute function public.touch_updated_at();

create index if not exists idx_delivery_jobs_company_status
on public.delivery_jobs(company_id, status, scheduled_at);

-- Ingress dedupe table.
create table if not exists public.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete set null,
  source_provider text not null check (source_provider in ('webchat', 'telegram', 'slack', 'teams')),
  idempotency_key text not null,
  request_fingerprint text not null,
  run_id uuid references public.agent_runs(id) on delete set null,
  status text not null default 'accepted' check (status in ('accepted', 'duplicate', 'expired')),
  first_seen_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  unique (source_provider, idempotency_key)
);

create index if not exists idx_idempotency_keys_company_seen_at
on public.idempotency_keys(company_id, first_seen_at desc);

-- ---------- RLS ----------
alter table public.channel_bindings enable row level security;
alter table public.bot_profiles enable row level security;
alter table public.bot_schedules enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.agent_runs enable row level security;
alter table public.agent_run_steps enable row level security;
alter table public.pending_actions enable row level security;
alter table public.tool_audit_logs enable row level security;
alter table public.assistant_usage_monthly enable row level security;
alter table public.delivery_jobs enable row level security;
alter table public.idempotency_keys enable row level security;

-- Cleanup existing policies when re-running.
drop policy if exists channel_bindings_select on public.channel_bindings;
drop policy if exists channel_bindings_manage on public.channel_bindings;
drop policy if exists bot_profiles_select on public.bot_profiles;
drop policy if exists bot_profiles_manage on public.bot_profiles;
drop policy if exists bot_schedules_select on public.bot_schedules;
drop policy if exists bot_schedules_manage on public.bot_schedules;
drop policy if exists conversations_select on public.conversations;
drop policy if exists messages_select on public.messages;
drop policy if exists agent_runs_select on public.agent_runs;
drop policy if exists agent_run_steps_select on public.agent_run_steps;
drop policy if exists pending_actions_select on public.pending_actions;
drop policy if exists tool_audit_logs_select on public.tool_audit_logs;
drop policy if exists assistant_usage_monthly_select on public.assistant_usage_monthly;
drop policy if exists delivery_jobs_select on public.delivery_jobs;
drop policy if exists idempotency_keys_select on public.idempotency_keys;

-- Config tables: members can read, moderators/admins can manage.
create policy channel_bindings_select
on public.channel_bindings
for select
using (public.is_company_member(company_id));

create policy channel_bindings_manage
on public.channel_bindings
for all
using (public.is_company_moderator(company_id))
with check (public.is_company_moderator(company_id));

create policy bot_profiles_select
on public.bot_profiles
for select
using (public.is_company_member(company_id));

create policy bot_profiles_manage
on public.bot_profiles
for all
using (public.is_company_moderator(company_id))
with check (public.is_company_moderator(company_id));

create policy bot_schedules_select
on public.bot_schedules
for select
using (public.is_company_member(company_id));

create policy bot_schedules_manage
on public.bot_schedules
for all
using (public.is_company_moderator(company_id))
with check (public.is_company_moderator(company_id));

-- Runtime/audit tables: members read-only, writes only through service role backend.
create policy conversations_select
on public.conversations
for select
using (public.is_company_member(company_id));

create policy messages_select
on public.messages
for select
using (public.is_company_member(company_id));

create policy agent_runs_select
on public.agent_runs
for select
using (public.is_company_member(company_id));

create policy agent_run_steps_select
on public.agent_run_steps
for select
using (public.is_company_member(company_id));

create policy pending_actions_select
on public.pending_actions
for select
using (public.is_company_member(company_id));

create policy tool_audit_logs_select
on public.tool_audit_logs
for select
using (public.is_company_member(company_id));

create policy assistant_usage_monthly_select
on public.assistant_usage_monthly
for select
using (public.is_company_member(company_id));

create policy delivery_jobs_select
on public.delivery_jobs
for select
using (public.is_company_member(company_id));

create policy idempotency_keys_select
on public.idempotency_keys
for select
using (company_id is null or public.is_company_member(company_id));
