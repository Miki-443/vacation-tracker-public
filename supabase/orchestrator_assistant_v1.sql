-- Vacation Tracker Orchestrator Assistant v1 migration
-- Apply after supabase/orchestrator_foundation.sql and supabase/orchestrator_control_plane.sql

create extension if not exists pgcrypto;

-- Ensure one row per employee/date/company in days_off before introducing unique index.
with ranked_days_off as (
  select
    id,
    row_number() over (
      partition by company_id, employee_id, date
      order by updated_at desc nulls last, created_at desc nulls last, id desc
    ) as rn
  from public.days_off
)
delete from public.days_off d
using ranked_days_off r
where d.id = r.id
  and r.rn > 1;

create unique index if not exists idx_days_off_company_employee_date
on public.days_off(company_id, employee_id, date);

-- Extend pending_actions.action_type to support assistant write confirmations.
do $$
declare
  constraint_name text;
begin
  select c.conname
  into constraint_name
  from pg_constraint c
  where c.conrelid = 'public.pending_actions'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%action_type%';

  if constraint_name is not null then
    execute format('alter table public.pending_actions drop constraint %I', constraint_name);
  end if;

  alter table public.pending_actions
    add constraint pending_actions_action_type_check
    check (action_type in ('delete', 'assistant_write'));
exception
  when duplicate_object then
    null;
end
$$;

-- Monthly quota usage table (idempotent for existing/new deployments).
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

create index if not exists idx_assistant_usage_monthly_company_month
on public.assistant_usage_monthly(company_id, month_bucket);

drop trigger if exists trg_assistant_usage_monthly_touch_updated_at on public.assistant_usage_monthly;
create trigger trg_assistant_usage_monthly_touch_updated_at
before update on public.assistant_usage_monthly
for each row execute function public.touch_updated_at();

alter table public.assistant_usage_monthly enable row level security;

drop policy if exists assistant_usage_monthly_select on public.assistant_usage_monthly;
create policy assistant_usage_monthly_select
on public.assistant_usage_monthly
for select
using (public.is_company_member(company_id));

-- Canonical transactional apply for assistant operations DSL.
create or replace function public.assistant_apply_operations(
  p_company_id uuid,
  p_operations jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  operation jsonb;
  op_type text;
  employee_id_text text;
  date_text text;
  target_employee uuid;
  target_status uuid;
  target_date date;
  op_count integer := 0;
  affected_count integer := 0;
  rows_changed integer := 0;
begin
  if p_company_id is null then
    raise exception 'assistant_apply_operations: p_company_id is required';
  end if;

  if p_operations is null or jsonb_typeof(p_operations) <> 'array' then
    raise exception 'assistant_apply_operations: p_operations must be a JSON array';
  end if;

  for operation in
    select value from jsonb_array_elements(p_operations) as value
  loop
    op_count := op_count + 1;
    op_type := operation ->> 'type';

    case op_type
      when 'days_off_set_status' then
        target_status := nullif(operation ->> 'statusId', '')::uuid;
        if target_status is null then
          raise exception 'assistant_apply_operations: statusId is required for days_off_set_status';
        end if;

        for employee_id_text in
          select value from jsonb_array_elements_text(coalesce(operation -> 'employeeIds', '[]'::jsonb))
        loop
          target_employee := employee_id_text::uuid;

          for date_text in
            select value from jsonb_array_elements_text(coalesce(operation -> 'dates', '[]'::jsonb))
          loop
            target_date := date_text::date;

            insert into public.days_off (
              company_id,
              employee_id,
              date,
              status_id,
              updated_at
            )
            values (
              p_company_id,
              target_employee,
              target_date,
              target_status,
              now()
            )
            on conflict (company_id, employee_id, date)
            do update
              set status_id = excluded.status_id,
                  updated_at = now();

            affected_count := affected_count + 1;
          end loop;
        end loop;

      when 'days_off_clear_status' then
        for employee_id_text in
          select value from jsonb_array_elements_text(coalesce(operation -> 'employeeIds', '[]'::jsonb))
        loop
          target_employee := employee_id_text::uuid;

          for date_text in
            select value from jsonb_array_elements_text(coalesce(operation -> 'dates', '[]'::jsonb))
          loop
            target_date := date_text::date;

            delete from public.days_off
            where company_id = p_company_id
              and employee_id = target_employee
              and date = target_date;

            get diagnostics rows_changed = row_count;
            affected_count := affected_count + rows_changed;
          end loop;
        end loop;

      when 'employee_set_birthday' then
        target_date := nullif(operation ->> 'date', '')::date;
        if target_date is null then
          raise exception 'assistant_apply_operations: date is required for employee_set_birthday';
        end if;

        for employee_id_text in
          select value from jsonb_array_elements_text(coalesce(operation -> 'employeeIds', '[]'::jsonb))
        loop
          target_employee := employee_id_text::uuid;

          update public.employees
          set birthday = target_date
          where company_id = p_company_id
            and id = target_employee
            and deleted_at is null;

          get diagnostics rows_changed = row_count;
          affected_count := affected_count + rows_changed;
        end loop;

      when 'employee_clear_birthday' then
        for employee_id_text in
          select value from jsonb_array_elements_text(coalesce(operation -> 'employeeIds', '[]'::jsonb))
        loop
          target_employee := employee_id_text::uuid;

          update public.employees
          set birthday = null
          where company_id = p_company_id
            and id = target_employee
            and deleted_at is null;

          get diagnostics rows_changed = row_count;
          affected_count := affected_count + rows_changed;
        end loop;

      when 'employee_set_first_day' then
        target_date := nullif(operation ->> 'date', '')::date;
        if target_date is null then
          raise exception 'assistant_apply_operations: date is required for employee_set_first_day';
        end if;

        for employee_id_text in
          select value from jsonb_array_elements_text(coalesce(operation -> 'employeeIds', '[]'::jsonb))
        loop
          target_employee := employee_id_text::uuid;

          update public.employees
          set first_day = target_date
          where company_id = p_company_id
            and id = target_employee
            and deleted_at is null;

          get diagnostics rows_changed = row_count;
          affected_count := affected_count + rows_changed;
        end loop;

      when 'employee_clear_first_day' then
        for employee_id_text in
          select value from jsonb_array_elements_text(coalesce(operation -> 'employeeIds', '[]'::jsonb))
        loop
          target_employee := employee_id_text::uuid;

          update public.employees
          set first_day = null
          where company_id = p_company_id
            and id = target_employee
            and deleted_at is null;

          get diagnostics rows_changed = row_count;
          affected_count := affected_count + rows_changed;
        end loop;

      else
        raise exception 'assistant_apply_operations: unsupported operation type: %', coalesce(op_type, 'null');
    end case;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'operations', op_count,
    'affected', affected_count
  );
end;
$$;

revoke all on function public.assistant_apply_operations(uuid, jsonb) from public;
grant execute on function public.assistant_apply_operations(uuid, jsonb) to service_role;
