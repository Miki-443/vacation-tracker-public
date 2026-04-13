-- Vacation Tracker Orchestrator Control Plane Extension
-- Apply after supabase/orchestrator_foundation.sql

create extension if not exists pgcrypto;

create table if not exists public.integration_secrets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null check (provider in ('telegram', 'slack')),
  channel_binding_id uuid not null references public.channel_bindings(id) on delete cascade,
  secret_kind text not null check (secret_kind in ('bot_token')),
  ciphertext text not null,
  iv text not null,
  auth_tag text not null,
  key_version integer not null default 1,
  rotated_at timestamptz not null default now(),
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, provider, channel_binding_id, secret_kind)
);

create table if not exists public.api_clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  scopes text[] not null default '{}'::text[],
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  api_client_id uuid not null references public.api_clients(id) on delete cascade,
  label text not null,
  token_hash text not null unique,
  token_prefix text not null,
  scopes text[] not null default '{}'::text[],
  created_by text not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.oauth_states (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('slack')),
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id text not null,
  state text not null unique,
  nonce text not null,
  status text not null default 'pending' check (status in ('pending', 'used', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_integration_secrets_company_provider
on public.integration_secrets(company_id, provider);

create index if not exists idx_api_clients_company
on public.api_clients(company_id);

create index if not exists idx_api_tokens_company_client
on public.api_tokens(company_id, api_client_id);

create index if not exists idx_oauth_states_provider_state
on public.oauth_states(provider, state);

alter table public.integration_secrets enable row level security;
alter table public.api_clients enable row level security;
alter table public.api_tokens enable row level security;
alter table public.oauth_states enable row level security;

drop policy if exists api_clients_select on public.api_clients;
drop policy if exists api_tokens_select on public.api_tokens;

create policy api_clients_select
on public.api_clients
for select
using (public.is_company_member(company_id));

create policy api_tokens_select
on public.api_tokens
for select
using (public.is_company_member(company_id));
