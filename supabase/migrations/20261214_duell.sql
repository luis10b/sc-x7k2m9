-- Puzzle-Duell unter Freunden: Beide lösen dieselben Puzzles. Wer zuerst 10 richtige hat (kürzere Zeit), gewinnt.
-- Falsche zählen nicht, es kommt einfach das nächste. Die Zeit misst der Server.
create table public.duelle (
  id          uuid primary key default gen_random_uuid(),
  von         uuid not null references public.spieler (id) on delete cascade,
  an          uuid not null references public.spieler (id) on delete cascade,
  status      text not null default 'angefragt' check (status in ('angefragt', 'laeuft', 'beendet', 'abgelehnt', 'zurueckgezogen')),
  puzzles     text[] not null,                          -- Lichess-Nummern in dieser Reihenfolge (app/lernen/duell.json)
  von_start   timestamptz,
  an_start    timestamptz,
  von_richtig integer not null default 0,
  an_richtig  integer not null default 0,
  von_falsch  integer not null default 0,
  an_falsch   integer not null default 0,
  von_ms      integer,                                  -- Zeit für 10 richtige
  an_ms       integer,
  sieger      uuid,                                     -- leer: noch offen oder gleich schnell
  aufgegeben  uuid,
  erstellt    timestamptz not null default now(),
  geaendert   timestamptz not null default now(),
  check (von <> an)
);
create index duelle_von on public.duelle (von, geaendert desc);
create index duelle_an on public.duelle (an, geaendert desc);
alter table public.duelle enable row level security;
create policy duelle_lesen on public.duelle for select to authenticated using ((select auth.uid()) in (von, an));
revoke all on public.duelle from anon, authenticated;
grant select on public.duelle to authenticated;
grant select on public.duelle to service_role;

create function public.duell_fordern(gegner uuid, puzzles text[]) returns public.duelle
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); d public.duelle;
begin
  if ich is null or not exists (select 1 from public.freundschaften f where f.angenommen and ((f.von = ich and f.an = gegner) or (f.an = ich and f.von = gegner))) then
    raise exception 'Nur Freunde lassen sich herausfordern.';
  end if;
  if exists (select 1 from public.duelle x where x.status = 'angefragt' and ich in (x.von, x.an) and gegner in (x.von, x.an)) then
    raise exception 'Zwischen euch ist schon eine Herausforderung offen.';
  end if;
  if coalesce(cardinality(puzzles), 0) not between 30 and 80 or exists (select 1 from unnest(puzzles) p where p is null or p !~ '^[A-Za-z0-9]{5}$') then
    raise exception 'Ungültige Puzzle-Liste.';
  end if;
  insert into public.duelle (von, an, puzzles) values (ich, gegner, puzzles) returning * into d;
  return d;
end $$;

create function public.duell_antworten(duell uuid, annehmen boolean) returns public.duelle
language plpgsql security definer set search_path = '' as $$
declare d public.duelle;
begin
  update public.duelle x set status = case when annehmen then 'laeuft' else 'abgelehnt' end, geaendert = now()
  where x.id = duell and x.an = auth.uid() and x.status = 'angefragt' returning * into d;
  if d.id is null then raise exception 'Diese Herausforderung gibt es nicht mehr.'; end if;
  return d;
end $$;

create function public.duell_zurueck(duell uuid) returns public.duelle
language plpgsql security definer set search_path = '' as $$
declare d public.duelle;
begin
  update public.duelle x set status = 'zurueckgezogen', geaendert = now()
  where x.id = duell and x.von = auth.uid() and x.status = 'angefragt' returning * into d;
  if d.id is null then raise exception 'Diese Herausforderung gibt es nicht mehr.'; end if;
  return d;
end $$;

-- Die eigene Uhr starten (nochmal aufrufen ändert nichts).
create function public.duell_start(duell uuid) returns public.duelle
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); d public.duelle;
begin
  select * into d from public.duelle x where x.id = duell for update;
  if d.id is null or ich is null or ich not in (d.von, d.an) or d.status <> 'laeuft' then raise exception 'Dieses Duell läuft nicht.'; end if;
  update public.duelle x set
    von_start = case when ich = x.von then coalesce(x.von_start, now()) else x.von_start end,
    an_start  = case when ich = x.an  then coalesce(x.an_start, now())  else x.an_start end,
    geaendert = now()
  where x.id = duell returning * into d;
  return d;
end $$;

-- Ein Puzzle ist erledigt (richtig oder falsch). «nummer» = wie viele man schon erledigt hatte (verhindert doppeltes Zählen).
create function public.duell_puzzle(duell uuid, richtig boolean, nummer integer) returns public.duelle
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); d public.duelle; binvon boolean; r integer; f integer; ms integer; seit timestamptz; andere integer;
begin
  select * into d from public.duelle x where x.id = duell for update;
  if d.id is null or ich is null or ich not in (d.von, d.an) or d.status <> 'laeuft' then return d; end if;
  binvon := ich = d.von;
  r := case when binvon then d.von_richtig else d.an_richtig end;
  f := case when binvon then d.von_falsch else d.an_falsch end;
  seit := case when binvon then d.von_start else d.an_start end;
  andere := case when binvon then d.an_ms else d.von_ms end;
  if seit is null or (case when binvon then d.von_ms else d.an_ms end) is not null or nummer is distinct from r + f then return d; end if;
  if richtig then r := r + 1; else f := f + 1; end if;
  ms := (extract(epoch from (now() - seit)) * 1000)::integer;
  if binvon then
    d.von_richtig := r; d.von_falsch := f; if r >= 10 then d.von_ms := ms; end if;
  else
    d.an_richtig := r; d.an_falsch := f; if r >= 10 then d.an_ms := ms; end if;
  end if;
  if d.von_ms is not null and d.an_ms is not null then
    d.status := 'beendet';
    d.sieger := case when d.von_ms < d.an_ms then d.von when d.an_ms < d.von_ms then d.an end;
  elsif andere is not null and ms > andere then   -- die Zeit des anderen ist nicht mehr zu schlagen
    d.status := 'beendet';
    d.sieger := case when binvon then d.an else d.von end;
  end if;
  update public.duelle x set von_richtig = d.von_richtig, von_falsch = d.von_falsch, von_ms = d.von_ms,
    an_richtig = d.an_richtig, an_falsch = d.an_falsch, an_ms = d.an_ms, status = d.status, sieger = d.sieger, geaendert = now()
  where x.id = duell returning * into d;
  return d;
end $$;

create function public.duell_aufgeben(duell uuid) returns public.duelle
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); d public.duelle;
begin
  update public.duelle x set status = 'beendet', aufgegeben = ich, sieger = case when ich = x.von then x.an else x.von end, geaendert = now()
  where x.id = duell and ich in (x.von, x.an) and x.status = 'laeuft' returning * into d;
  if d.id is null then raise exception 'Dieses Duell läuft nicht.'; end if;
  return d;
end $$;

revoke execute on function public.duell_fordern(uuid, text[]), public.duell_antworten(uuid, boolean), public.duell_zurueck(uuid),
  public.duell_start(uuid), public.duell_puzzle(uuid, boolean, integer), public.duell_aufgeben(uuid) from public, anon;
grant execute on function public.duell_fordern(uuid, text[]), public.duell_antworten(uuid, boolean), public.duell_zurueck(uuid),
  public.duell_start(uuid), public.duell_puzzle(uuid, boolean, integer), public.duell_aufgeben(uuid) to authenticated;
