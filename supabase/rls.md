# Supabase RLS guide for Vacation Tracker

This document explains the security model and provides SQL you can paste into the Supabase SQL editor.

## Summary of required behavior
- Tenancy: every row is scoped by company_id.
- company_members is the source of truth for access and role.
- viewer: read data for their companies, read company members, remove themselves.
- moderator: viewer + create/delete viewer/moderator members, edit data tables.
- admin: moderator + create/delete admin members.
- companies: created by signed-in users, read only by members, not editable.
- demo company: readable by anyone (signed out users), writable only by the demo admin.
- email-based invites and domain sharing must work without server-side code.

## Orchestrator extension (BOT + AI platform)
- Foundational platform tables for channel bindings, runs, queue audit, and pending delete confirmations are defined in `supabase/orchestrator_foundation.sql`.
- Apply `supabase/orchestrator_foundation.sql` after this file to enable the orchestration data model and RLS policies for the new tables.
- Apply `supabase/orchestrator_control_plane.sql` after `supabase/orchestrator_foundation.sql` to enable encrypted integration secrets, API client/token entities, and Slack OAuth state storage.

## Notes before you apply
- Replace DEMO_COMPANY_ID if you changed it in the app.
- If you do not want the demo to be publicly readable, remove the demo conditions from policies.
- RLS is enforced for anonymous and authenticated clients. The service role bypasses RLS as usual.
- These policies assume roles are only: viewer, moderator, admin.

## SQL to run in Supabase SQL editor
```sql
-- ===== constants =====
-- Demo company id used by the app.
-- Replace if you changed it.
-- 55ec6ded-31a6-4369-9a85-cae27a217f36

-- ===== helper functions =====
create or replace function public.current_user_email()
returns text
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

create or replace function public.current_user_domain()
returns text
language sql
stable
as $$
  select nullif(split_part(public.current_user_email(), '@', 2), '');
$$;

create or replace function public.is_company_member(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = cid
      and (
        cm.user_id = auth.uid()
        or (cm.user_id is null and lower(cm.email) = public.current_user_email())
        or (cm.user_id is null and cm.email = ('*@' || public.current_user_domain()))
      )
  );
$$;

create or replace function public.is_company_moderator(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = cid
      and cm.user_id = auth.uid()
      and cm.role in ('moderator', 'admin')
  );
$$;

create or replace function public.is_company_admin(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = cid
      and cm.user_id = auth.uid()
      and cm.role = 'admin'
  );
$$;

create or replace function public.has_domain_share(cid uuid, desired_role text)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = cid
      and cm.user_id is null
      and cm.email = ('*@' || public.current_user_domain())
      and coalesce(cm.role, 'viewer') = desired_role
  );
$$;

create or replace function public.can_change_member_role(target_id uuid, cid uuid, new_role text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  current_role text;
begin
  select cm.role
    into current_role
    from public.company_members cm
   where cm.id = target_id
     and cm.company_id = cid;

  if current_role is null then
    return false;
  end if;

  if current_role <> 'admin' then
    return true;
  end if;

  if new_role = 'admin' then
    return true;
  end if;

  return exists (
    select 1
    from public.company_members cm
    where cm.company_id = cid
      and cm.role = 'admin'
      and cm.id <> target_id
  );
end;
$$;

create or replace function public.can_delete_member(target_id uuid, cid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  current_role text;
begin
  select cm.role
    into current_role
    from public.company_members cm
   where cm.id = target_id
     and cm.company_id = cid;

  if current_role is null then
    return false;
  end if;

  if current_role <> 'admin' then
    return true;
  end if;

  return exists (
    select 1
    from public.company_members cm
    where cm.company_id = cid
      and cm.role = 'admin'
      and cm.id <> target_id
  );
end;
$$;

-- Demo admin: allow writes to demo data without membership.
create or replace function public.is_demo_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select auth.uid() = '3f5de36c-a909-47bb-b45d-9a482f7f1e27'::uuid;
$$;

-- ===== enable RLS =====
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.employees enable row level security;
alter table public.statuses enable row level security;
alter table public.days_off enable row level security;
alter table public.tag_types enable row level security;
alter table public.tags enable row level security;
alter table public.employee_tags enable row level security;

-- Legacy tables (not used by the app). Keep locked down.

-- ===== companies =====
drop policy if exists companies_read on public.companies;
drop policy if exists companies_insert on public.companies;

create policy companies_read
on public.companies
for select
using (
  id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
  or public.is_company_member(id)
);

create policy companies_insert
on public.companies
for insert
with check (
  auth.uid() is not null
);

-- ===== company_members =====
drop policy if exists company_members_read on public.company_members;
drop policy if exists company_members_insert_admin on public.company_members;
drop policy if exists company_members_insert_moderator on public.company_members;
drop policy if exists company_members_insert_domain on public.company_members;
drop policy if exists company_members_insert_owner on public.company_members;
drop policy if exists company_members_update_admin on public.company_members;
drop policy if exists company_members_update_moderator on public.company_members;
drop policy if exists company_members_self_attach_viewer on public.company_members;
drop policy if exists company_members_self_attach_moderator on public.company_members;
drop policy if exists company_members_self_attach_admin on public.company_members;
drop policy if exists company_members_delete_admin on public.company_members;
drop policy if exists company_members_delete_moderator on public.company_members;
drop policy if exists company_members_self_delete on public.company_members;

create policy company_members_read
on public.company_members
for select
using (
  public.is_company_member(company_id)
);

-- Admins can insert any role
create policy company_members_insert_admin
on public.company_members
for insert
with check (
  public.is_company_admin(company_id)
  and role in ('viewer', 'moderator', 'admin')
);

-- Moderators can insert viewer/moderator only
create policy company_members_insert_moderator
on public.company_members
for insert
with check (
  public.is_company_moderator(company_id)
  and role in ('viewer', 'moderator')
);

-- Domain share auto-join: user inserts their own row if a matching domain share row exists
create policy company_members_insert_domain
on public.company_members
for insert
with check (
  user_id = auth.uid()
  and lower(email) = public.current_user_email()
  and public.has_domain_share(company_id, role)
);

-- Creator can add themselves as the first admin for a new company
create policy company_members_insert_owner
on public.company_members
for insert
with check (
  user_id = auth.uid()
  and lower(email) = public.current_user_email()
  and role = 'admin'
  and not exists (
    select 1
    from public.company_members cm
    where cm.company_id = company_id
  )
);

-- Admins can update any member row
create policy company_members_update_admin
on public.company_members
for update
using (
  public.is_company_admin(company_id)
)
with check (
  role in ('viewer', 'moderator', 'admin')
  and public.can_change_member_role(id, company_id, role)
);

-- Moderators can update viewer/moderator rows only (cannot touch admin rows)
create policy company_members_update_moderator
on public.company_members
for update
using (
  public.is_company_moderator(company_id)
  and company_members.role <> 'admin'
)
with check (
  role in ('viewer', 'moderator')
);

-- Self-attach for invites: user_id is set to auth.uid, role cannot change
create policy company_members_self_attach_viewer
on public.company_members
for update
using (
  user_id is null
  and lower(email) = public.current_user_email()
  and role = 'viewer'
)
with check (
  user_id = auth.uid()
  and lower(email) = public.current_user_email()
  and role = 'viewer'
);

create policy company_members_self_attach_moderator
on public.company_members
for update
using (
  user_id is null
  and lower(email) = public.current_user_email()
  and role = 'moderator'
)
with check (
  user_id = auth.uid()
  and lower(email) = public.current_user_email()
  and role = 'moderator'
);

create policy company_members_self_attach_admin
on public.company_members
for update
using (
  user_id is null
  and lower(email) = public.current_user_email()
  and role = 'admin'
)
with check (
  user_id = auth.uid()
  and lower(email) = public.current_user_email()
  and role = 'admin'
);

-- Admins can delete any member row
create policy company_members_delete_admin
on public.company_members
for delete
using (
  public.is_company_admin(company_id)
  and public.can_delete_member(id, company_id)
);

-- Moderators can delete viewer/moderator rows only
create policy company_members_delete_moderator
on public.company_members
for delete
using (
  public.is_company_moderator(company_id)
  and company_members.role <> 'admin'
);

-- Any user can remove their own membership row
create policy company_members_self_delete
on public.company_members
for delete
using (
  (user_id = auth.uid() or lower(email) = public.current_user_email())
  and public.can_delete_member(id, company_id)
);

-- ===== shared policies for data tables =====
-- employees
drop policy if exists employees_read on public.employees;
drop policy if exists employees_insert on public.employees;
drop policy if exists employees_update on public.employees;
drop policy if exists employees_delete on public.employees;

create policy employees_read
on public.employees
for select
using (
  company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
  or public.is_company_member(company_id)
);

create policy employees_insert
on public.employees
for insert
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy employees_update
on public.employees
for update
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
)
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy employees_delete
on public.employees
for delete
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

-- statuses
drop policy if exists statuses_read on public.statuses;
drop policy if exists statuses_insert on public.statuses;
drop policy if exists statuses_update on public.statuses;
drop policy if exists statuses_delete on public.statuses;

create policy statuses_read
on public.statuses
for select
using (
  company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
  or public.is_company_member(company_id)
);

create policy statuses_insert
on public.statuses
for insert
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy statuses_update
on public.statuses
for update
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
)
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy statuses_delete
on public.statuses
for delete
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

-- days_off
drop policy if exists days_off_read on public.days_off;
drop policy if exists days_off_insert on public.days_off;
drop policy if exists days_off_update on public.days_off;
drop policy if exists days_off_delete on public.days_off;

create policy days_off_read
on public.days_off
for select
using (
  company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
  or public.is_company_member(company_id)
);

create policy days_off_insert
on public.days_off
for insert
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy days_off_update
on public.days_off
for update
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
)
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy days_off_delete
on public.days_off
for delete
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

-- tag_types
drop policy if exists tag_types_read on public.tag_types;
drop policy if exists tag_types_insert on public.tag_types;
drop policy if exists tag_types_update on public.tag_types;
drop policy if exists tag_types_delete on public.tag_types;

create policy tag_types_read
on public.tag_types
for select
using (
  company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
  or public.is_company_member(company_id)
);

create policy tag_types_insert
on public.tag_types
for insert
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy tag_types_update
on public.tag_types
for update
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
)
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy tag_types_delete
on public.tag_types
for delete
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

-- tags
drop policy if exists tags_read on public.tags;
drop policy if exists tags_insert on public.tags;
drop policy if exists tags_update on public.tags;
drop policy if exists tags_delete on public.tags;

create policy tags_read
on public.tags
for select
using (
  company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
  or public.is_company_member(company_id)
);

create policy tags_insert
on public.tags
for insert
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy tags_update
on public.tags
for update
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
)
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy tags_delete
on public.tags
for delete
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

-- employee_tags
drop policy if exists employee_tags_read on public.employee_tags;
drop policy if exists employee_tags_insert on public.employee_tags;
drop policy if exists employee_tags_update on public.employee_tags;
drop policy if exists employee_tags_delete on public.employee_tags;

create policy employee_tags_read
on public.employee_tags
for select
using (
  company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
  or public.is_company_member(company_id)
);

create policy employee_tags_insert
on public.employee_tags
for insert
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy employee_tags_update
on public.employee_tags
for update
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
)
with check (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);

create policy employee_tags_delete
on public.employee_tags
for delete
using (
  (
    company_id <> '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_company_moderator(company_id)
  )
  or (
    company_id = '55ec6ded-31a6-4369-9a85-cae27a217f36'::uuid
    and public.is_demo_admin()
  )
);
```

## Expected behavior after applying
- Signed-out users can read only the demo company data.
- Signed-in users can read and write data only for their companies, based on role.
- Viewer can read company data and company_members, and can remove themselves.
- Moderator/admin can manage members (with role limits) and edit data tables.
- Email invites are attached automatically to auth.uid without allowing role escalation.
- Domain share uses rows like *@domain and auto-joins on sign-in.

## Known edge cases and what to do
1) Seeding and new companies
The app seeds employees/statuses on first load. If the first user to open a new company is a viewer, those inserts will fail. Make sure an admin opens the company first, or add a small code change to seed only when the current user is moderator/admin.

2) Invite lookup across companies
ManageAccessModal tries to map emails to user_id by querying company_members without a company filter. With RLS, it will only see rows in the current company. This is fine because syncCompanyMembersForUser attaches user_id on login. If you want global lookup, move that lookup into a server-side function.
