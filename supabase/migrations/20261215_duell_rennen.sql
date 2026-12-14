-- Puzzle-Duell als Rennen: Beide starten gleichzeitig, wer zuerst 10 richtige hat, gewinnt sofort. Wer 5 Fehler hat, verliert.
-- Jedes erledigte Puzzle wird festgehalten, damit man nachher die Fehler von beiden ansehen kann.
alter table public.duelle
  add column von_bereit  timestamptz,
  add column an_bereit   timestamptz,
  add column von_verlauf text[] not null default '{}',   -- je Puzzle «1» (richtig) oder der Fehlzug «3:e2e4» (Halbzug:Zug), «0» = unbekannt
  add column an_verlauf  text[] not null default '{}';

-- Duelle nach den alten Regeln abschliessen: Wer schon fertig war, gewinnt. Alle anderen offenen werden zurückgezogen,
-- denn lernen/duell.json hat jetzt andere (einfachere) Puzzles.
update public.duelle set status = 'beendet', sieger = case when von_ms is not null then von else an end, geaendert = now()
  where status = 'laeuft' and (von_ms is not null or an_ms is not null);
update public.duelle set status = 'zurueckgezogen', geaendert = now() where status in ('angefragt', 'laeuft');

drop function public.duell_start(uuid);
drop function public.duell_puzzle(uuid, boolean, integer);

-- «Ich bin bereit». Die Seite meldet das alle paar Sekunden; sind beide gleichzeitig da, geht es 4 Sekunden später los.
create function public.duell_bereit(duell uuid) returns public.duelle
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); d public.duelle; andere timestamptz;
begin
  select * into d from public.duelle x where x.id = duell for update;
  if d.id is null or ich is null or ich not in (d.von, d.an) or d.status <> 'laeuft' then raise exception 'Dieses Duell läuft nicht.'; end if;
  if d.von_start is not null then return d; end if;   -- schon gestartet
  andere := case when ich = d.von then d.an_bereit else d.von_bereit end;
  update public.duelle x set
    von_bereit = case when ich = x.von then now() else x.von_bereit end,
    an_bereit  = case when ich = x.an  then now() else x.an_bereit end,
    von_start  = case when andere > now() - interval '10 seconds' then now() + interval '4 seconds' end,
    an_start   = case when andere > now() - interval '10 seconds' then now() + interval '4 seconds' end,
    geaendert = now()
  where x.id = duell returning * into d;
  return d;
end $$;

-- Ein Puzzle ist erledigt. «nummer» = wie viele man schon erledigt hatte (verhindert doppeltes Zählen).
create function public.duell_puzzle(duell uuid, richtig boolean, nummer integer, zug text default null) returns public.duelle
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); d public.duelle; binvon boolean; r integer; f integer; seit timestamptz; eintrag text;
begin
  select * into d from public.duelle x where x.id = duell for update;
  if d.id is null or ich is null or ich not in (d.von, d.an) or d.status <> 'laeuft' then return d; end if;
  binvon := ich = d.von;
  r := case when binvon then d.von_richtig else d.an_richtig end;
  f := case when binvon then d.von_falsch else d.an_falsch end;
  seit := case when binvon then d.von_start else d.an_start end;
  if seit is null or now() < seit or nummer is distinct from r + f then return d; end if;
  if richtig then r := r + 1; eintrag := '1';
  else f := f + 1; eintrag := case when zug ~ '^[0-9]{1,2}:[a-h][1-8][a-h][1-8][qrbn]?$' then zug else '0' end; end if;
  update public.duelle x set
    von_richtig = case when binvon then r else x.von_richtig end,
    von_falsch  = case when binvon then f else x.von_falsch end,
    von_verlauf = case when binvon then x.von_verlauf || eintrag else x.von_verlauf end,
    von_ms      = case when binvon and r >= 10 then (extract(epoch from (now() - seit)) * 1000)::integer else x.von_ms end,
    an_richtig  = case when binvon then x.an_richtig else r end,
    an_falsch   = case when binvon then x.an_falsch else f end,
    an_verlauf  = case when binvon then x.an_verlauf else x.an_verlauf || eintrag end,
    an_ms       = case when not binvon and r >= 10 then (extract(epoch from (now() - seit)) * 1000)::integer else x.an_ms end,
    status      = case when r >= 10 or f >= 5 then 'beendet' else x.status end,
    sieger      = case when r >= 10 then ich when f >= 5 then (case when binvon then x.an else x.von end) else x.sieger end,
    geaendert = now()
  where x.id = duell returning * into d;
  return d;
end $$;

revoke execute on function public.duell_bereit(uuid), public.duell_puzzle(uuid, boolean, integer, text) from public, anon;
grant execute on function public.duell_bereit(uuid), public.duell_puzzle(uuid, boolean, integer, text) to authenticated;
