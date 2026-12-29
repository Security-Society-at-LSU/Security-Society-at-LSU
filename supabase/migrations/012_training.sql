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

create function public.training_access_list()
returns table (email text, member_role text, state text)
language sql stable security definer set search_path = '' as $$
  select m.email, m.member_role, case
    when not m.active then 'Revoked' when m.user_id is null then 'Pending'
    when u.email_confirmed_at is null or lower(u.email) is distinct from m.email then 'Email changed'
    else 'Active' end
  from public.training_members m left join auth.users u on u.id = m.user_id
  where (select public.training_role()) = 'manager' order by m.email;
$$;

create function public.set_training_access(p_email text, p_role text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.training_role() is distinct from 'manager' then return false; end if;
  if p_role = 'revoke' then
    update public.training_members set active = false
      where email = lower(btrim(p_email)) and member_role <> 'manager';
  elsif p_role in ('student', 'instructor') then
    -- An explicit grant to a verified account's new address can rebind its
    -- existing row without abandoning progress or transferring a manager role.
    update public.training_members m set email = lower(u.email), member_role = p_role, active = true
      from auth.users u where u.id = m.user_id and u.email_confirmed_at is not null
        and lower(u.email) = lower(btrim(p_email)) and m.email <> lower(u.email)
        and m.member_role <> 'manager'
        and not exists (select 1 from public.training_members other where other.email = lower(u.email));
    if found then return true; end if;
    if exists (select 1 from auth.users u join public.training_members m on m.user_id = u.id
               where lower(u.email) = lower(btrim(p_email)) and m.email <> lower(u.email))
      then return false;
    end if;
    insert into public.training_members as m (email, member_role)
      values (lower(btrim(p_email)), p_role)
      on conflict (email) do update set member_role = excluded.member_role, active = true
      where m.member_role <> 'manager';
  else return false;
  end if;
  return found;
end;
$$;

revoke all on function public.training_role(), public.training_membership(), public.training_roster(),
  public.training_access_list(), public.set_training_access(text, text) from public, anon, authenticated;
grant execute on function public.training_role(), public.training_membership(), public.training_roster(),
  public.training_access_list(), public.set_training_access(text, text) to authenticated;
commit;
