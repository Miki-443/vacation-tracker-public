-- Vacation Tracker Orchestrator Telegram Onboarding
-- Apply after:
-- 1) supabase/orchestrator_foundation.sql
-- 2) supabase/orchestrator_control_plane.sql

create extension if not exists pgcrypto;

create table if not exists public.integration_link_tokens (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('telegram')),
  action text not null check (action in ('connect_private', 'link_group')),
  company_id uuid not null references public.companies(id) on delete cascade,
  requested_by_user_id text not null,
  requested_by_tg_user_id text,
  target_chat_id text,
  jti_hash text not null unique,
  status text not null default 'pending' check (status in ('pending', 'consumed', 'expired', 'cancelled')),
  payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.telegram_identities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  app_user_id text not null,
  telegram_user_id text not null,
  private_chat_id text not null,
  username text,
  first_name text,
  last_name text,
  linked_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, telegram_user_id)
);

create index if not exists idx_integration_link_tokens_provider_status_expires
on public.integration_link_tokens(provider, status, expires_at);

create index if not exists idx_integration_link_tokens_company
on public.integration_link_tokens(company_id, created_at desc);

create index if not exists idx_telegram_identities_tg_user
on public.telegram_identities(telegram_user_id, revoked_at);

create index if not exists idx_telegram_identities_company
on public.telegram_identities(company_id, linked_at desc);

create trigger trg_integration_link_tokens_touch_updated_at
before update on public.integration_link_tokens
for each row execute function public.touch_updated_at();

create trigger trg_telegram_identities_touch_updated_at
before update on public.telegram_identities
for each row execute function public.touch_updated_at();

alter table public.integration_link_tokens enable row level security;
alter table public.telegram_identities enable row level security;
