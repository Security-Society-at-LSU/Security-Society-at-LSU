begin;
-- A pending grant is an email. Once claimed it belongs to that account only.
create table public.training_members (
  email text primary key check (email = lower(btrim(email)) and length(email) <= 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  user_id uuid unique references auth.users(id) on delete cascade,
  member_role text not null check (member_role in ('student', 'instructor', 'manager')),
  active boolean not null default true,
  check (member_role <> 'manager' or user_id is not null)
);
create table public.training_progress (
  user_id uuid not null references public.training_members(user_id) on delete cascade,
  module_id text not null check (module_id ~ '^0[0-7]$'),
  status text not null check (status in ('new', 'working', 'help', 'passed')),
  primary key (user_id, module_id)
);
alter table public.training_members enable row level security;
alter table public.training_progress enable row level security;
revoke all on public.training_members, public.training_progress from public, anon, authenticated;
grant select, insert, update on public.training_progress to authenticated;

create function public.training_role() returns text
language sql stable security definer set search_path = '' as $$
  select m.member_role from public.training_members m
  join auth.users u on u.id = m.user_id
  where m.user_id = (select auth.uid()) and m.active
    and u.email_confirmed_at is not null and lower(u.email) = m.email;
$$;

-- Never trust a client-supplied email, profile, or editable JWT user metadata.
create function public.training_membership() returns text
language plpgsql security definer set search_path = '' as $$
begin
  update public.training_members m set user_id = u.id
  from auth.users u where u.id = (select auth.uid()) and u.email_confirmed_at is not null
    and m.active and m.user_id is null and m.email = lower(u.email)
    and not exists (select 1 from public.training_members b where b.user_id = u.id);
  return public.training_role();
end;
$$;

create policy training_own_progress on public.training_progress
  for all to authenticated using (
    user_id = (select auth.uid()) and (select public.training_role()) is not null
  );

-- Instructors see progress, not the email allowlist. Include zero-progress users.
create function public.training_roster()
returns table (user_id uuid, username text, progress jsonb)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.username::text,
    coalesce(jsonb_object_agg(t.module_id, t.status) filter (where t.module_id is not null), '{}'::jsonb)
  from public.training_members m
  join auth.users u on u.id = m.user_id and u.email_confirmed_at is not null and lower(u.email) = m.email
  left join public.profiles p on p.id = m.user_id
  left join public.training_progress t on t.user_id = m.user_id
  where m.active and (select public.training_role()) in ('manager', 'instructor')
  group by m.user_id, p.username order by p.username, m.user_id;
$$;

drop function if exists public.training_access_list();
create function public.training_access_list()
returns table (email text, member_role text, state text, email_changed boolean)
language sql stable security definer set search_path = '' as $$
  select m.email, m.member_role, case
    when not m.active then 'Revoked' when m.user_id is null then 'Pending'
    when u.email_confirmed_at is null or lower(u.email) is distinct from m.email then 'Email changed'
    else 'Active' end,
    m.user_id is not null
      and (u.email_confirmed_at is null or lower(u.email) is distinct from m.email)
  from public.training_members m left join auth.users u on u.id = m.user_id
  where (select public.training_role()) = 'manager' order by m.email;
$$;

create or replace function public.set_training_access(p_email text, p_role text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_target_user uuid;
  v_target_role text;
  v_account_user uuid;
  v_bound_email text;
  v_bound_role text;
begin
  if public.training_role() is distinct from 'manager' then return false; end if;
  if length(v_email) > 254
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    return false;
  end if;

  if p_role = 'revoke' then
    -- Revoking the stored membership address works even after the bound
    -- account's email changed away from it.
    update public.training_members set active = false
      where email = v_email and member_role <> 'manager';
    return found;
  end if;
  if p_role is null or p_role not in ('student', 'instructor') then return false; end if;

  select m.user_id, m.member_role into v_target_user, v_target_role
    from public.training_members m where m.email = v_email for update;

  if found then
    if v_target_role = 'manager' then return false; end if;
    -- A bound row is editable only while its account's verified email matches.
    if v_target_user is not null and not exists (
      select 1 from auth.users u
      where u.id = v_target_user and u.email_confirmed_at is not null
        and lower(u.email) = v_email
    ) then
      return false;
    end if;
  end if;

  select u.id into v_account_user
    from auth.users u
    where lower(u.email) = v_email and u.email_confirmed_at is not null
    limit 1;

  if v_account_user is not null then
    select m.email, m.member_role into v_bound_email, v_bound_role
      from public.training_members m
      where m.user_id = v_account_user and m.email <> v_email
      for update;
    if found then
      -- Do not edit manager rows, and never replace a row bound to another account.
      if v_bound_role = 'manager' or v_target_user is not null then return false; end if;
      if v_target_role is not null then
        -- Drop an unclaimed pending/revoked row at the new address; the bound
        -- row keeps its user_id and progress.
        delete from public.training_members where email = v_email and user_id is null;
      end if;
      update public.training_members
        set email = v_email, member_role = p_role, active = true
        where user_id = v_account_user and email = v_bound_email and member_role <> 'manager';
      return found;
    end if;
  end if;

  -- An unverified new address for an account with a bound membership must be
  -- verified before it can replace the old address; do not create a dead row.
  if exists (
    select 1 from auth.users u
    join public.training_members m on m.user_id = u.id
    where lower(u.email) = v_email and u.email_confirmed_at is null
      and m.email <> v_email
  ) then
    return false;
  end if;

  if v_target_role is not null then
    update public.training_members
      set member_role = p_role, active = true
      where email = v_email and member_role <> 'manager';
    return found;
  end if;

  insert into public.training_members (email, member_role)
    values (v_email, p_role);
  return true;
end;
$$;

revoke all on function public.training_role(), public.training_membership(), public.training_roster(),
  public.training_access_list(), public.set_training_access(text, text) from public, anon, authenticated;
grant execute on function public.training_role(), public.training_membership(), public.training_roster(),
  public.training_access_list(), public.set_training_access(text, text) to authenticated;
commit;
