-- Rádió69 teljes heti műsorrend: műsor-katalógus + tetszőleges számú heti idősáv.
-- A meglévő radio69_weekly_schedule táblát nem törli és nem módosítja.

create table if not exists public.radio69_shows (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  host text,
  description text not null default '',
  season_start text check (season_start is null or season_start ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  season_end text check (season_end is null or season_end ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  season_label text,
  reminder_enabled boolean not null default true,
  reminder_lead_minutes integer not null default 15 check (reminder_lead_minutes between 0 and 10080),
  sort_order integer not null default 100,
  is_active boolean not null default true
);

create table if not exists public.radio69_schedule_slots (
  id uuid primary key default gen_random_uuid(),
  show_id text not null references public.radio69_shows(id) on update cascade on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6), -- 0 vasárnap, 1 hétfő ... 6 szombat
  start_time time not null,
  end_time time,
  is_repeat boolean not null default false,
  sort_order integer not null default 100,
  is_active boolean not null default true,
  constraint radio69_schedule_slots_unique unique (show_id, day_of_week, start_time, is_repeat),
  constraint radio69_schedule_slots_end_after_start check (end_time is null or end_time <> start_time)
);

create index if not exists radio69_shows_active_sort_idx
  on public.radio69_shows (is_active, sort_order, title);
create index if not exists radio69_schedule_slots_day_time_idx
  on public.radio69_schedule_slots (is_active, day_of_week, start_time, sort_order);
create index if not exists radio69_schedule_slots_show_idx
  on public.radio69_schedule_slots (show_id);

alter table public.radio69_shows enable row level security;
alter table public.radio69_schedule_slots enable row level security;

drop policy if exists "radio69_shows_public_active_read" on public.radio69_shows;
create policy "radio69_shows_public_active_read" on public.radio69_shows
  for select to anon, authenticated using (is_active = true);
drop policy if exists "radio69_shows_chief_editor_read_all" on public.radio69_shows;
create policy "radio69_shows_chief_editor_read_all" on public.radio69_shows
  for select to authenticated using (public.current_radio69_role() = 'chief_editor');
drop policy if exists "radio69_shows_chief_editor_insert" on public.radio69_shows;
create policy "radio69_shows_chief_editor_insert" on public.radio69_shows
  for insert to authenticated with check (public.current_radio69_role() = 'chief_editor');
drop policy if exists "radio69_shows_chief_editor_update" on public.radio69_shows;
create policy "radio69_shows_chief_editor_update" on public.radio69_shows
  for update to authenticated using (public.current_radio69_role() = 'chief_editor')
  with check (public.current_radio69_role() = 'chief_editor');
drop policy if exists "radio69_shows_chief_editor_delete" on public.radio69_shows;
create policy "radio69_shows_chief_editor_delete" on public.radio69_shows
  for delete to authenticated using (public.current_radio69_role() = 'chief_editor');

drop policy if exists "radio69_slots_public_active_read" on public.radio69_schedule_slots;
create policy "radio69_slots_public_active_read" on public.radio69_schedule_slots
  for select to anon, authenticated using (is_active = true);
drop policy if exists "radio69_slots_chief_editor_read_all" on public.radio69_schedule_slots;
create policy "radio69_slots_chief_editor_read_all" on public.radio69_schedule_slots
  for select to authenticated using (public.current_radio69_role() = 'chief_editor');
drop policy if exists "radio69_slots_chief_editor_insert" on public.radio69_schedule_slots;
create policy "radio69_slots_chief_editor_insert" on public.radio69_schedule_slots
  for insert to authenticated with check (public.current_radio69_role() = 'chief_editor');
drop policy if exists "radio69_slots_chief_editor_update" on public.radio69_schedule_slots;
create policy "radio69_slots_chief_editor_update" on public.radio69_schedule_slots
  for update to authenticated using (public.current_radio69_role() = 'chief_editor')
  with check (public.current_radio69_role() = 'chief_editor');
drop policy if exists "radio69_slots_chief_editor_delete" on public.radio69_schedule_slots;
create policy "radio69_slots_chief_editor_delete" on public.radio69_schedule_slots
  for delete to authenticated using (public.current_radio69_role() = 'chief_editor');

grant select on public.radio69_shows to anon, authenticated;
grant select on public.radio69_schedule_slots to anon, authenticated;
grant insert, update, delete on public.radio69_shows to authenticated;
grant insert, update, delete on public.radio69_schedule_slots to authenticated;

-- A weboldali teljes műsorlista alapján induló adatok. ON CONFLICT DO NOTHING:
-- a SQL ismételt futtatása nem írja felül a főszerkesztő által módosított adatokat.
insert into public.radio69_shows
  (id, title, host, description, season_start, season_end, season_label, reminder_enabled, reminder_lead_minutes, sort_order, is_active)
values
  ('vekker', 'Vekker', 'Frenkl András', '', null, null, null, true, 15, 10, true),
  ('delelo', 'Delelő – A délelőtt hangja', null, '', null, null, null, true, 15, 20, true),
  ('delutani-lazito', 'Délutáni Lazító', null, 'Kapcsolj ki, mi bekapcsolunk.', null, null, null, true, 15, 30, true),
  ('zene-doboz', 'Zene Doboz', 'Szabolcsi Dávid', '', null, null, null, true, 15, 40, true),
  ('back-in-time', 'Back in Time – Vissza az időben', 'Balu', '1970–2022', null, null, null, true, 15, 50, true),
  ('nightmix', 'NightMix', 'Frenkl András', '', null, null, null, true, 15, 60, true),
  ('retro-korut', 'Retró körút', 'Dombi Ákos', '', null, null, null, true, 15, 70, true),
  ('magyarok', 'MagyarOK', null, '', null, null, null, true, 15, 80, true),
  ('clubchart', 'ClubChart', 'Frenkl András', '', null, null, null, true, 15, 90, true),
  ('kangoo-jam', 'Kangoo Jam', null, '', null, null, null, true, 15, 100, true),
  ('begurulva', 'Begurulva – Autó és kütyümustra', 'Berta István', '', null, null, null, true, 15, 110, true),
  ('magyar-top-40', 'Magyar Top 40', 'Szabolcsi Dávid (Dave)', '', null, null, null, true, 15, 120, true),
  ('zsivanyok-podcast', 'Zsiványok Podcast', 'Szabolcsi Dávid (Dave)', '', '10-01', '05-31', 'Október 1. – május 31.', true, 15, 130, true),
  ('dj-sav', 'DJ Sáv', null, 'A Rádió69 DJ-i veszik át az irányítást pörgős mixekkel.', null, null, null, true, 15, 140, true),
  ('hangposta', 'Hangposta – Kívánságműsor', null, 'A Délutáni Lazító műsorblokkjában.', null, null, null, true, 15, 150, true)
on conflict (id) do nothing;

insert into public.radio69_schedule_slots
  (show_id, day_of_week, start_time, is_repeat, sort_order, is_active)
values
  ('vekker',1,'07:00',false,10,true), ('delelo',1,'10:00',false,20,true),
  ('delutani-lazito',1,'12:00',false,30,true), ('zene-doboz',1,'15:00',false,40,true),
  ('back-in-time',1,'18:00',false,50,true), ('nightmix',1,'20:00',true,60,true),
  ('vekker',2,'07:00',false,10,true), ('delelo',2,'10:00',false,20,true),
  ('delutani-lazito',2,'12:00',false,30,true), ('retro-korut',2,'15:00',true,40,true),
  ('magyarok',2,'18:00',false,50,true), ('clubchart',2,'20:00',true,60,true),
  ('vekker',3,'07:00',false,10,true), ('delelo',3,'10:00',false,20,true),
  ('delutani-lazito',3,'12:00',false,30,true), ('kangoo-jam',3,'15:00',true,40,true),
  ('begurulva',3,'18:00',false,50,true), ('zene-doboz',3,'20:00',true,60,true),
  ('vekker',4,'07:00',false,10,true), ('delelo',4,'10:00',false,20,true),
  ('delutani-lazito',4,'12:00',false,30,true), ('magyarok',4,'15:00',true,40,true),
  ('retro-korut',4,'18:00',false,50,true), ('back-in-time',4,'20:00',true,60,true),
  ('vekker',5,'07:00',false,10,true), ('delelo',5,'10:00',false,20,true),
  ('delutani-lazito',5,'12:00',false,30,true), ('magyar-top-40',5,'15:00',true,40,true),
  ('zsivanyok-podcast',5,'18:00',false,50,true), ('nightmix',5,'21:00',false,60,true),
  ('vekker',6,'07:00',false,10,true), ('delelo',6,'10:00',false,20,true),
  ('delutani-lazito',6,'12:00',false,30,true), ('hangposta',6,'12:00',false,40,true),
  ('dj-sav',6,'16:00',false,50,true),
  ('vekker',0,'07:00',false,10,true), ('delelo',0,'10:00',false,20,true),
  ('delutani-lazito',0,'12:00',false,30,true), ('magyar-top-40',0,'12:00',false,40,true),
  ('dj-sav',0,'16:00',false,50,true), ('clubchart',0,'18:00',false,60,true),
  ('zsivanyok-podcast',0,'19:00',true,70,true), ('kangoo-jam',0,'20:00',false,80,true)
on conflict (show_id, day_of_week, start_time, is_repeat) do nothing;

-- Ellenőrzés: a teljes 7 napos beosztás 43 idősávval indul.
select day_of_week, count(*) as musorblokkok
from public.radio69_schedule_slots
where is_active = true
group by day_of_week
order by case when day_of_week = 0 then 7 else day_of_week end;
