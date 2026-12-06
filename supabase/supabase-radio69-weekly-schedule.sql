-- Rádió69 – központilag szerkeszthető heti műsorrend
-- Futtasd le egyszer a Supabase SQL Editorban.
-- Az app és a widget csak az aktív műsorokat olvassa.
-- A módosítás kizárólag a chief_editor szerepkörrel rendelkező felhasználóknak engedélyezett.

create table if not exists public.radio69_weekly_schedule (
  show_key text primary key check (show_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  day_label text,
  day_of_week integer check (day_of_week between 0 and 6), -- 0 = vasárnap, 6 = szombat
  start_time time,
  end_time time,
  time_label text not null default '',
  description text not null default '',
  reminder_enabled boolean not null default false,
  reminder_lead_minutes integer not null default 15 check (reminder_lead_minutes between 0 and 10080),
  sort_order integer not null default 100,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint radio69_schedule_valid_reminder check (
    not reminder_enabled or (day_of_week is not null and start_time is not null)
  ),
  constraint radio69_schedule_valid_time_range check (
    start_time is null or end_time is null or end_time > start_time
  )
);

create index if not exists radio69_weekly_schedule_active_order_idx
  on public.radio69_weekly_schedule (is_active, sort_order, title);

create or replace function public.set_radio69_weekly_schedule_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_radio69_weekly_schedule_updated_at on public.radio69_weekly_schedule;
create trigger set_radio69_weekly_schedule_updated_at
before update on public.radio69_weekly_schedule
for each row execute function public.set_radio69_weekly_schedule_updated_at();

alter table public.radio69_weekly_schedule enable row level security;

revoke all on table public.radio69_weekly_schedule from anon, authenticated;
grant select on table public.radio69_weekly_schedule to anon, authenticated;
grant insert, update, delete on table public.radio69_weekly_schedule to authenticated;

-- A nyilvános app csak az aktív műsorokat láthatja.
drop policy if exists radio69_schedule_public_read_active on public.radio69_weekly_schedule;
create policy radio69_schedule_public_read_active
on public.radio69_weekly_schedule
for select to anon, authenticated
using (is_active = true);

-- A főszerkesztő a kikapcsolt/archivált műsorokat is látja a szerkesztőben.
drop policy if exists radio69_schedule_chief_read_all on public.radio69_weekly_schedule;
create policy radio69_schedule_chief_read_all
on public.radio69_weekly_schedule
for select to authenticated
using ((select public.current_radio69_role()) = 'chief_editor');

drop policy if exists radio69_schedule_chief_insert on public.radio69_weekly_schedule;
create policy radio69_schedule_chief_insert
on public.radio69_weekly_schedule
for insert to authenticated
with check ((select public.current_radio69_role()) = 'chief_editor');

drop policy if exists radio69_schedule_chief_update on public.radio69_weekly_schedule;
create policy radio69_schedule_chief_update
on public.radio69_weekly_schedule
for update to authenticated
using ((select public.current_radio69_role()) = 'chief_editor')
with check ((select public.current_radio69_role()) = 'chief_editor');

drop policy if exists radio69_schedule_chief_delete on public.radio69_weekly_schedule;
create policy radio69_schedule_chief_delete
on public.radio69_weekly_schedule
for delete to authenticated
using ((select public.current_radio69_role()) = 'chief_editor');

-- A mostani műsorrend egyszeri kezdőadatként bekerül.
-- ON CONFLICT DO NOTHING: a későbbi futtatás nem írja felül a szerkesztő által megadott időpontokat.
insert into public.radio69_weekly_schedule
  (show_key, title, day_label, day_of_week, start_time, end_time, time_label, description, reminder_enabled, reminder_lead_minutes, sort_order, is_active)
values
  ('magyar-top40', 'Magyar Rádiós TOP40', 'Vasárnap', 0, '12:00', '15:00', '', 'A hét legjobb magyar slágerei és a heti ranglista.', true, 15, 10, true),
  ('zenedoboz', 'ZeneDoboz', 'Hétfő', 1, '15:00', '17:00', '', 'Dalok, előadók és történetek – egy műsorban.', true, 15, 20, true),
  ('zsivanyok-podcast', 'Zsiványok Podcast', 'Új epizódokkal', null, null, null, 'A pontos kezdési időpont hamarosan', 'Őszinte sztorik. Zsivány hangulat.', false, 15, 30, true)
on conflict (show_key) do nothing;

-- Ellenőrzés:
-- select * from public.radio69_weekly_schedule order by sort_order;
