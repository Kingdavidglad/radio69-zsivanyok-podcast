-- Rádió69 – történeti hallgatottsági adatok
-- Futtasd a Supabase Dashboard → SQL Editor felületén, egyszer.
-- A nyers mintákhoz az anon/authenticated szerepkör nem kap közvetlen hozzáférést.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create table if not exists public.radio69_listener_snapshots (
  id bigint generated always as identity primary key,
  sampled_at timestamptz not null default now(),
  remix_listeners integer check (remix_listeners is null or remix_listeners >= 0),
  hits_listeners integer check (hits_listeners is null or hits_listeners >= 0),
  constraint radio69_listener_snapshots_has_count check (remix_listeners is not null or hits_listeners is not null)
);

create index if not exists radio69_listener_snapshots_sampled_at_idx
  on public.radio69_listener_snapshots (sampled_at desc);

alter table public.radio69_listener_snapshots enable row level security;
revoke all on table public.radio69_listener_snapshots from anon, authenticated;

-- A mobilalkalmazás csak napi aggregátumokat olvashat, nyers időbélyeget vagy mintasort nem.
create or replace function public.radio69_get_listener_history(p_days integer default 7)
returns table (
  sample_date date,
  remix_average numeric,
  remix_peak integer,
  hits_average numeric,
  hits_peak integer,
  total_average numeric,
  total_peak integer,
  sample_count bigint
)
language sql
stable
security definer
set search_path = ''
as $function$
  with filtered as (
    select
      (timezone('Europe/Budapest', s.sampled_at))::date as sample_date,
      s.remix_listeners,
      s.hits_listeners
    from public.radio69_listener_snapshots as s
    where s.sampled_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 90))
  )
  select
    f.sample_date,
    round(avg(f.remix_listeners)::numeric, 0) as remix_average,
    max(f.remix_listeners) as remix_peak,
    round(avg(f.hits_listeners)::numeric, 0) as hits_average,
    max(f.hits_listeners) as hits_peak,
    round(avg(case when f.remix_listeners is not null and f.hits_listeners is not null
      then f.remix_listeners + f.hits_listeners end)::numeric, 0) as total_average,
    max(case when f.remix_listeners is not null and f.hits_listeners is not null
      then f.remix_listeners + f.hits_listeners end) as total_peak,
    count(*) as sample_count
  from filtered as f
  group by f.sample_date
  order by f.sample_date asc;
$function$;

revoke all on function public.radio69_get_listener_history(integer) from public;
revoke all on function public.radio69_get_listener_history(integer) from anon, authenticated;
grant execute on function public.radio69_get_listener_history(integer) to anon, authenticated;

-- A jelenlegi műsorértesítési rendszerben már létrehozott Vault-titkokat használjuk:
-- radio69_cron_secret és radio69_supabase_secret_key. Új titkot nem szükséges létrehozni.
-- A korábbi, azonos nevű feladatokat eltávolítjuk, így ez az SQL újrafuttatható.
do $$
declare
  existing_job record;
begin
  for existing_job in
    select jobid from cron.job
    where jobname in ('radio69-listener-sampler-every-five-minutes', 'radio69-listener-snapshots-cleanup-daily')
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;
end;
$$;

select cron.schedule(
  'radio69-listener-sampler-every-five-minutes',
  '*/5 * * * *',
  $$
    select net.http_post(
      url := 'https://zmejdydtgxotkscluqlo.supabase.co/functions/v1/radio69-listener-sampler',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'radio69_supabase_secret_key'),
        'x-radio69-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'radio69_cron_secret')
      ),
      body := jsonb_build_object('source', 'supabase-cron'),
      timeout_milliseconds := 10000
    ) as request_id;
  $$
);

select cron.schedule(
  'radio69-listener-snapshots-cleanup-daily',
  '20 2 * * *',
  $$
    delete from public.radio69_listener_snapshots
    where sampled_at < now() - interval '400 days';
  $$
);
