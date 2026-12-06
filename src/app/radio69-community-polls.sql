-- Rádió69 – hallgatói közösség szavazásai
-- Futtasd le egyszer a megfelelő Supabase projekt SQL Editorában.
-- A dalkérések és az általános üzenetek a már létező public.audience_messages
-- táblába kerülnek; ez a fájl csak a közönségszavazás adatbázisát hozza létre.
--
-- Biztonság:
-- - a publikus kliensek csak az aktív szavazásokat és válaszlehetőségeiket olvashatják;
-- - a szavazatok táblája közvetlenül nem olvasható/írható;
-- - szavazni kizárólag validáló RPC-függvényen keresztül lehet;
-- - adatbázis-szinten egy szavazat engedélyezett szavazásonként és telepítési tokenenként.

begin;

create table if not exists public.radio69_polls (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null check (char_length(btrim(title)) between 5 and 180),
  description text not null default '' check (char_length(description) <= 500),
  is_active boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  constraint radio69_poll_end_after_start
    check (ends_at is null or ends_at > starts_at)
);

create table if not exists public.radio69_poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null
    references public.radio69_polls(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 120),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint radio69_poll_options_poll_label_unique unique (poll_id, label),
  constraint radio69_poll_options_id_poll_unique unique (id, poll_id)
);

create table if not exists public.radio69_poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null
    references public.radio69_polls(id) on delete cascade,
  option_id uuid not null,
  visitor_token uuid not null,
  created_at timestamptz not null default now(),
  constraint radio69_poll_votes_one_per_install unique (poll_id, visitor_token),
  constraint radio69_poll_votes_option_same_poll
    foreign key (option_id, poll_id)
    references public.radio69_poll_options(id, poll_id)
    on delete cascade
);

create index if not exists radio69_polls_active_created_idx
  on public.radio69_polls (is_active, created_at desc);

create index if not exists radio69_poll_options_poll_order_idx
  on public.radio69_poll_options (poll_id, sort_order);

create index if not exists radio69_poll_votes_poll_option_idx
  on public.radio69_poll_votes (poll_id, option_id);

alter table public.radio69_polls enable row level security;
alter table public.radio69_poll_options enable row level security;
alter table public.radio69_poll_votes enable row level security;

revoke all on table public.radio69_polls from public, anon, authenticated;
revoke all on table public.radio69_poll_options from public, anon, authenticated;
revoke all on table public.radio69_poll_votes from public, anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on table public.radio69_polls to anon, authenticated;
grant select on table public.radio69_poll_options to anon, authenticated;
grant all on table public.radio69_polls to service_role;
grant all on table public.radio69_poll_options to service_role;
grant all on table public.radio69_poll_votes to service_role;

drop policy if exists radio69_polls_public_read_active on public.radio69_polls;
create policy radio69_polls_public_read_active
on public.radio69_polls
for select to anon, authenticated
using (
  is_active = true
  and starts_at <= now()
  and (ends_at is null or ends_at > now())
);

drop policy if exists radio69_poll_options_public_read_active on public.radio69_poll_options;
create policy radio69_poll_options_public_read_active
on public.radio69_poll_options
for select to anon, authenticated
using (
  exists (
    select 1
    from public.radio69_polls as poll
    where poll.id = radio69_poll_options.poll_id
      and poll.is_active = true
      and poll.starts_at <= now()
      and (poll.ends_at is null or poll.ends_at > now())
  )
);

create or replace function public.get_radio69_poll_results(p_poll_id uuid)
returns table (option_id uuid, vote_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    option_row.id as option_id,
    count(vote_row.id)::bigint as vote_count
  from public.radio69_poll_options as option_row
  join public.radio69_polls as poll_row
    on poll_row.id = option_row.poll_id
  left join public.radio69_poll_votes as vote_row
    on vote_row.poll_id = option_row.poll_id
   and vote_row.option_id = option_row.id
  where option_row.poll_id = p_poll_id
    and poll_row.is_active = true
    and poll_row.starts_at <= now()
    and (poll_row.ends_at is null or poll_row.ends_at > now())
  group by option_row.id, option_row.sort_order
  order by option_row.sort_order, option_row.id;
$$;

create or replace function public.get_radio69_poll_my_vote(
  p_poll_id uuid,
  p_visitor_token uuid
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select vote_row.option_id
  from public.radio69_poll_votes as vote_row
  where vote_row.poll_id = p_poll_id
    and vote_row.visitor_token = p_visitor_token
  limit 1;
$$;

create or replace function public.submit_radio69_poll_vote(
  p_poll_id uuid,
  p_option_id uuid,
  p_visitor_token uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_rows integer;
begin
  if p_poll_id is null or p_option_id is null or p_visitor_token is null then
    raise exception 'Hiányzó szavazási adat.' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.radio69_polls as poll_row
    where poll_row.id = p_poll_id
      and poll_row.is_active = true
      and poll_row.starts_at <= now()
      and (poll_row.ends_at is null or poll_row.ends_at > now())
  ) then
    raise exception 'Ez a szavazás jelenleg nem aktív.' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.radio69_poll_options as option_row
    where option_row.id = p_option_id
      and option_row.poll_id = p_poll_id
  ) then
    raise exception 'A kiválasztott válaszlehetőség nem tartozik ehhez a szavazáshoz.' using errcode = '22023';
  end if;

  insert into public.radio69_poll_votes (poll_id, option_id, visitor_token)
  values (p_poll_id, p_option_id, p_visitor_token)
  on conflict (poll_id, visitor_token) do nothing;

  get diagnostics inserted_rows = row_count;
  if inserted_rows = 0 then
    raise exception 'Erről a szavazásról erről a készülékről már szavaztál.' using errcode = '23505';
  end if;

  return true;
end;
$$;

revoke all on function public.get_radio69_poll_results(uuid) from public;
revoke all on function public.get_radio69_poll_my_vote(uuid, uuid) from public;
revoke all on function public.submit_radio69_poll_vote(uuid, uuid, uuid) from public;

grant execute on function public.get_radio69_poll_results(uuid) to anon, authenticated;
grant execute on function public.get_radio69_poll_my_vote(uuid, uuid) to anon, authenticated;
grant execute on function public.submit_radio69_poll_vote(uuid, uuid, uuid) to anon, authenticated;

-- Első, mintaszavazás. Újrafuttatáskor nem hoz létre duplikátumokat.
do $$
declare
  poll_uuid uuid;
begin
  insert into public.radio69_polls (slug, title, description, is_active)
  values (
    'radio69-hallgatoi-kedvenc',
    'Melyik Rádió69-tartalmat hallgatod a legszívesebben?',
    'Szavazz a kedvenc csatornádra vagy műsorodra! Egy készülékről egy szavazat adható le.',
    true
  )
  on conflict (slug) do nothing
  returning id into poll_uuid;

  if poll_uuid is null then
    select id into poll_uuid
    from public.radio69_polls
    where slug = 'radio69-hallgatoi-kedvenc'
    limit 1;
  end if;

  insert into public.radio69_poll_options (poll_id, label, sort_order)
  values
    (poll_uuid, 'Rádió69 Remix', 1),
    (poll_uuid, 'Rádió69 Hits', 2),
    (poll_uuid, 'Magyar Rádiós TOP40', 3),
    (poll_uuid, 'ZeneDoboz', 4),
    (poll_uuid, 'Zsiványok Podcast', 5)
  on conflict (poll_id, label) do nothing;
end;
$$;

comment on table public.radio69_polls is
  'Rádió69 mobilalkalmazás publikus, időzített közönségszavazásai.';
comment on table public.radio69_poll_votes is
  'Közönségszavazatok; közvetlen klienshozzáférés tiltva, csak RPC írhatja/olvashatja.';

commit;
