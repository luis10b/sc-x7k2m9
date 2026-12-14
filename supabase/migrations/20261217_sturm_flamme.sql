-- Puzzle-Sturm: Wochenrekorde unter Freunden. Flamme: Erinnerung am Abend, bevor die Serie ausgeht.
create table public.sturm_rekorde (
  nutzer uuid not null references public.spieler (id) on delete cascade,
  woche text not null check (woche ~ '^\d{4}-W\d{2}$'),
  punkte integer not null check (punkte between 0 and 200),
  primary key (nutzer, woche)
);
alter table public.sturm_rekorde enable row level security;   -- Zugriff nur über die zwei Funktionen
revoke all on public.sturm_rekorde from anon, authenticated;

create function public.sturm_melden(woche text, punkte integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.sturm_rekorde as s (nutzer, woche, punkte)
  select auth.uid(), sturm_melden.woche, sturm_melden.punkte where auth.uid() is not null
  on conflict (nutzer, woche) do update set punkte = greatest(s.punkte, excluded.punkte)
$$;

create function public.sturm_liste(woche text) returns table (id uuid, anzeigename text, punkte integer)
language sql stable security definer set search_path = '' as $$
  select s.nutzer, p.anzeigename, s.punkte
  from public.sturm_rekorde s join public.spieler p on p.id = s.nutzer
  where s.woche = sturm_liste.woche and (s.nutzer = auth.uid() or exists (
    select 1 from public.freundschaften f where f.angenommen
      and ((f.von = auth.uid() and f.an = s.nutzer) or (f.an = auth.uid() and f.von = s.nutzer))))
  order by s.punkte desc, p.anzeigename
$$;
revoke execute on function public.sturm_melden(text, integer), public.sturm_liste(text) from public, anon;
grant execute on function public.sturm_melden(text, integer), public.sturm_liste(text) to authenticated;

-- Flamme: wann zuletzt etwas gemacht wurde. Jeder sieht und ändert nur seine Zeile.
create table public.erinnerung (
  nutzer uuid primary key references public.spieler (id) on delete cascade,
  zuletzt date not null,
  serie integer not null check (serie between 0 and 10000),
  gemeldet date
);
alter table public.erinnerung enable row level security;
revoke all on public.erinnerung from anon, authenticated;
grant select, insert, update on public.erinnerung to authenticated;
create policy erinnerung_eigene on public.erinnerung for all to authenticated
  using (nutzer = (select auth.uid())) with check (nutzer = (select auth.uid()));

-- Der Aufruf am Abend weist sich mit einem zufälligen Geheimnis aus, das nur der Server kennt.
create table public.cron_geheimnis (id integer primary key check (id = 1), wert text not null);
alter table public.cron_geheimnis enable row level security;
revoke all on public.cron_geheimnis from anon, authenticated;
insert into public.cron_geheimnis (id, wert) values (1, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

create extension if not exists pg_cron;
create extension if not exists pg_net;
-- 17:00 UTC ist in der Schweiz 18 Uhr (Winter) bzw. 19 Uhr (Sommer).
select cron.schedule('flamme-erinnerung', '0 17 * * *', $$
  select net.http_post(
    url := 'https://amnhhjyjzrtjgvapafhi.supabase.co/functions/v1/benachrichtige',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select wert from public.cron_geheimnis where id = 1)),
    body := '{"art":"flamme"}'::jsonb)
$$);
