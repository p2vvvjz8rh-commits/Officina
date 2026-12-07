-- Officina 8.0. Apply after an independent, verified export.
create table public.officina_recovery (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('change','daily','baseline')),
  projects jsonb not null,
  sha256 text not null
);
create index officina_recovery_owner on public.officina_recovery(user_id, id desc);
alter table public.officina_recovery enable row level security;
revoke all on public.officina_recovery from public, anon, authenticated;
grant select on public.officina_recovery to authenticated;
create policy officina_recovery_read on public.officina_recovery
  for select to authenticated using (user_id = (select auth.uid()));

create schema if not exists officina_internal;
revoke all on schema officina_internal from public, anon, authenticated;

create function officina_internal.before_projects_update() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id <> old.user_id then
    raise exception 'Il proprietario del registro Officina è immutabile';
  end if;
  if new.projects is distinct from old.projects then
    insert into public.officina_recovery(user_id, kind, projects, sha256)
      values (old.user_id, 'change', old.projects,
        pg_catalog.encode(extensions.digest(old.projects::text,'sha256'),'hex'));
  end if;
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;
revoke all on function officina_internal.before_projects_update() from public, anon, authenticated;
create trigger officina8_before_update before update on public.officina_projects
  for each row execute function officina_internal.before_projects_update();

-- A direct owner DELETE of the whole register is never needed by the app.
revoke delete on public.officina_projects from anon, authenticated;

insert into public.officina_recovery(user_id,kind,projects,sha256)
select user_id,'baseline',projects,encode(extensions.digest(projects::text,'sha256'),'hex')
from public.officina_projects;

create function public.officina_recovery_read(snapshot_id bigint) returns jsonb
  language sql stable security invoker set search_path = '' as $$
  select projects from public.officina_recovery
    where id=snapshot_id
      and sha256=pg_catalog.encode(extensions.digest(projects::text,'sha256'),'hex')
$$;
revoke all on function public.officina_recovery_read(bigint) from public, anon;
grant execute on function public.officina_recovery_read(bigint) to authenticated;

create function officina_internal.daily_backup() returns void
  language plpgsql set search_path = '' as $$
begin
  insert into public.officina_recovery(user_id,kind,projects,sha256)
  select p.user_id,'daily',p.projects,pg_catalog.encode(extensions.digest(p.projects::text,'sha256'),'hex')
  from public.officina_projects p
  where not exists (
    select 1 from public.officina_recovery b
    where b.user_id=p.user_id and b.kind='daily' and b.created_at >= date_trunc('day',now())
  );
  delete from public.officina_recovery
    where (kind='daily' and created_at < now() - interval '30 days')
       or (kind='change' and created_at < now() - interval '90 days');
end;
$$;
revoke all on function officina_internal.daily_backup() from public, anon, authenticated;
create extension if not exists pg_cron;
select cron.schedule('officina8-daily','21 2 * * *','select officina_internal.daily_backup()');
select officina_internal.daily_backup();
