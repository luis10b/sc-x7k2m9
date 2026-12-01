-- Schach-Coach: Konten, Freunde, Online-Partien, Abgleich zwischen Geräten und Benachrichtigungen.
-- Jede Tabelle ist mit Row Level Security geschützt: Man sieht und ändert nur, was einen selbst betrifft.
-- Partien lassen sich nur über die Funktionen unten ändern, die Reihenfolge und Uhr auf dem Server prüfen.

-- Die automatische Funktion «RLS einschalten» muss niemand von aussen aufrufen können.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- ------------------------------------------------------------ Spieler
create table public.spieler (
  id           uuid primary key references auth.users (id) on delete cascade,
  benutzername text not null check (benutzername ~ '^[A-Za-z0-9_-]{3,20}$'),
  anzeigename  text not null check (char_length(anzeigename) between 1 and 20),
  chesscom     text check (char_length(chesscom) <= 30),
  lichess      text check (char_length(lichess) <= 30),
  erstellt     timestamptz not null default now()
);
create unique index spieler_benutzername on public.spieler (lower(benutzername));

-- ------------------------------------------------------------ Freundschaften (eine Zeile je Paar)
create table public.freundschaften (
  von        uuid not null references public.spieler (id) on delete cascade,
  an         uuid not null references public.spieler (id) on delete cascade,
  angenommen boolean not null default false,
  erstellt   timestamptz not null default now(),
  primary key (von, an),
  check (von <> an)
);
create unique index freundschaften_paar on public.freundschaften (least(von, an), greatest(von, an));
create index freundschaften_an on public.freundschaften (an);

alter table public.spieler enable row level security;
alter table public.freundschaften enable row level security;

-- Profile sieht nur man selbst und wer eine Freundschaft oder Anfrage mit einem hat.
create policy spieler_lesen on public.spieler for select to authenticated using (
  id = (select auth.uid()) or exists (
    select 1 from public.freundschaften f
    where (f.von = (select auth.uid()) and f.an = spieler.id) or (f.an = (select auth.uid()) and f.von = spieler.id))
);
create policy spieler_anlegen on public.spieler for insert to authenticated with check (id = (select auth.uid()));
create policy spieler_aendern on public.spieler for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy freunde_lesen on public.freundschaften for select to authenticated using ((select auth.uid()) in (von, an));
create policy freunde_anfragen on public.freundschaften for insert to authenticated with check (von = (select auth.uid()) and not angenommen);
create policy freunde_annehmen on public.freundschaften for update to authenticated using (an = (select auth.uid())) with check (an = (select auth.uid()) and angenommen);
create policy freunde_entfernen on public.freundschaften for delete to authenticated using ((select auth.uid()) in (von, an));

revoke all on public.spieler, public.freundschaften from anon, authenticated;
grant select, insert on public.spieler to authenticated;
grant update (benutzername, anzeigename, chesscom, lichess) on public.spieler to authenticated;
grant select, insert, delete on public.freundschaften to authenticated;
grant update (angenommen) on public.freundschaften to authenticated;

-- Beim Registrieren gleich das Profil anlegen (Name aus dem Anmeldeformular).
create function public.neuer_spieler() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text := coalesce(new.raw_user_meta_data ->> 'benutzername', '');
begin
  if n ~ '^[A-Za-z0-9_-]{3,20}$' then
    insert into public.spieler (id, benutzername, anzeigename)
    values (new.id, n, coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'anzeigename'), 20), ''), n));
  end if;
  return new;
end $$;
create trigger neuer_spieler after insert on auth.users for each row execute function public.neuer_spieler();

-- Ist der Benutzername noch frei? (fürs Anmeldeformular)
create function public.name_frei(name text) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.spieler where lower(benutzername) = lower(trim(name)))
$$;
-- Jemanden zum Hinzufügen finden: nur mit dem genauen Benutzernamen.
create function public.suche_spieler(name text) returns table (id uuid, benutzername text, anzeigename text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.benutzername, s.anzeigename from public.spieler s
  where (select auth.uid()) is not null and lower(s.benutzername) = lower(trim(name))
$$;

-- ------------------------------------------------------------ Online-Partien
create table public.partien (
  id            uuid primary key default gen_random_uuid(),
  weiss         uuid not null references public.spieler (id) on delete cascade,
  schwarz       uuid not null references public.spieler (id) on delete cascade,
  von           uuid not null,                       -- wer herausgefordert hat
  zeit          text not null default '10+0' check (zeit = '0' or zeit ~ '^[0-9]{1,3}\+[0-9]{1,2}$'),
  status        text not null default 'angefragt' check (status in ('angefragt', 'laeuft', 'beendet', 'abgelehnt', 'zurueckgezogen', 'abgebrochen')),
  zuege         text[] not null default '{}',        -- Züge als «e2e4», «e7e8q»
  uhr_w         integer,                             -- Millisekunden
  uhr_b         integer,
  zug_seit      timestamptz,
  remis_angebot uuid,
  ergebnis      text check (ergebnis in ('1-0', '0-1', '1/2-1/2')),
  grund         text check (char_length(grund) <= 60),
  erstellt      timestamptz not null default now(),
  geaendert     timestamptz not null default now(),
  check (weiss <> schwarz),
  check (von in (weiss, schwarz))
);
create index partien_weiss on public.partien (weiss, geaendert desc);
create index partien_schwarz on public.partien (schwarz, geaendert desc);
alter table public.partien enable row level security;
create policy partien_lesen on public.partien for select to authenticated using ((select auth.uid()) in (weiss, schwarz));
revoke all on public.partien from anon, authenticated;
grant select on public.partien to authenticated;

create function public.fordere_heraus(gegner uuid, bedenkzeit text, farbe text default 'z') returns public.partien
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); w uuid; p public.partien;
begin
  if ich is null or not exists (select 1 from public.freundschaften f where f.angenommen and ((f.von = ich and f.an = gegner) or (f.an = ich and f.von = gegner))) then
    raise exception 'Nur Freunde lassen sich herausfordern.';
  end if;
  if exists (select 1 from public.partien x where x.status = 'angefragt' and ich in (x.weiss, x.schwarz) and gegner in (x.weiss, x.schwarz)) then
    raise exception 'Zwischen euch ist schon eine Herausforderung offen.';
  end if;
  w := case farbe when 'w' then ich when 'b' then gegner else (case when random() < 0.5 then ich else gegner end) end;
  insert into public.partien (weiss, schwarz, von, zeit) values (w, case when w = ich then gegner else ich end, ich, bedenkzeit) returning * into p;
  return p;
end $$;

-- Annehmen oder ablehnen (nur der Herausgeforderte).
create function public.antworte(partie uuid, annehmen boolean) returns public.partien
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); p public.partien; start integer;
begin
  select * into p from public.partien x where x.id = partie for update;
  if p.id is null or ich is null or ich not in (p.weiss, p.schwarz) or ich = p.von or p.status <> 'angefragt' then
    raise exception 'Diese Herausforderung gibt es nicht mehr.';
  end if;
  start := case when p.zeit = '0' then null else split_part(p.zeit, '+', 1)::integer * 60000 end;
  update public.partien x set status = case when annehmen then 'laeuft' else 'abgelehnt' end,
    uhr_w = case when annehmen then start end, uhr_b = case when annehmen then start end, geaendert = now()
  where x.id = partie returning * into p;
  return p;
end $$;

create function public.zurueckziehen(partie uuid) returns public.partien
language plpgsql security definer set search_path = '' as $$
declare p public.partien;
begin
  update public.partien x set status = 'zurueckgezogen', geaendert = now()
  where x.id = partie and x.von = auth.uid() and x.status = 'angefragt' returning * into p;
  if p.id is null then raise exception 'Diese Herausforderung gibt es nicht mehr.'; end if;
  return p;
end $$;

-- Ein Zug. «anzahl» = Züge, die man kennt (verhindert doppelte Züge). Die Uhr läuft ab dem ersten Zug.
create function public.ziehe(partie uuid, zug text, anzahl integer, ende text default null, ende_grund text default null) returns public.partien
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); p public.partien; n integer; weiss_dran boolean; rest integer; plus integer;
begin
  select * into p from public.partien x where x.id = partie for update;
  if p.id is null or ich is null or ich not in (p.weiss, p.schwarz) or p.status <> 'laeuft' then raise exception 'Diese Partie läuft nicht.'; end if;
  n := cardinality(p.zuege);
  weiss_dran := n % 2 = 0;
  if ich <> (case when weiss_dran then p.weiss else p.schwarz end) or anzahl <> n then raise exception 'Du bist nicht am Zug.'; end if;
  if zug !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then raise exception 'Ungültiger Zug.'; end if;
  if ende is not null and ende not in ('1/2-1/2', case when weiss_dran then '1-0' else '0-1' end) then raise exception 'Ungültiges Ergebnis.'; end if;
  if p.zeit <> '0' and n > 0 then
    rest := (case when weiss_dran then p.uhr_w else p.uhr_b end) - (extract(epoch from (now() - p.zug_seit)) * 1000)::integer;
    if rest <= 0 then
      update public.partien x set status = 'beendet', ergebnis = case when weiss_dran then '0-1' else '1-0' end, grund = 'Zeit abgelaufen',
        uhr_w = case when weiss_dran then 0 else x.uhr_w end, uhr_b = case when weiss_dran then x.uhr_b else 0 end, geaendert = now()
      where x.id = partie returning * into p;
      return p;
    end if;
    plus := split_part(p.zeit, '+', 2)::integer * 1000;
    if weiss_dran then p.uhr_w := rest + plus; else p.uhr_b := rest + plus; end if;
  end if;
  update public.partien x set zuege = x.zuege || zug, uhr_w = p.uhr_w, uhr_b = p.uhr_b, zug_seit = now(), remis_angebot = null,
    status = case when ende is null then 'laeuft' else 'beendet' end, ergebnis = ende, grund = left(ende_grund, 60), geaendert = now()
  where x.id = partie returning * into p;
  return p;
end $$;

-- Aufgeben; vor dem zweiten Zug wird die Partie abgebrochen.
create function public.aufgeben(partie uuid) returns public.partien
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); p public.partien;
begin
  select * into p from public.partien x where x.id = partie for update;
  if p.id is null or ich is null or ich not in (p.weiss, p.schwarz) or p.status <> 'laeuft' then raise exception 'Diese Partie läuft nicht.'; end if;
  update public.partien x set status = case when cardinality(x.zuege) < 2 then 'abgebrochen' else 'beendet' end,
    ergebnis = case when cardinality(x.zuege) < 2 then null when ich = x.weiss then '0-1' else '1-0' end,
    grund = case when cardinality(x.zuege) < 2 then 'Abgebrochen' else 'Aufgegeben' end, geaendert = now()
  where x.id = partie returning * into p;
  return p;
end $$;

-- Remis anbieten; hat der Gegner schon angeboten, ist es angenommen.
create function public.remis(partie uuid) returns public.partien
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); p public.partien;
begin
  select * into p from public.partien x where x.id = partie for update;
  if p.id is null or ich is null or ich not in (p.weiss, p.schwarz) or p.status <> 'laeuft' then raise exception 'Diese Partie läuft nicht.'; end if;
  if p.remis_angebot is not null and p.remis_angebot <> ich then
    update public.partien x set status = 'beendet', ergebnis = '1/2-1/2', grund = 'Remis vereinbart', geaendert = now() where x.id = partie returning * into p;
  else
    update public.partien x set remis_angebot = ich, geaendert = now() where x.id = partie returning * into p;
  end if;
  return p;
end $$;

-- Ist die Zeit der Seite am Zug abgelaufen? Dann endet die Partie.
create function public.zeit_pruefen(partie uuid) returns public.partien
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); p public.partien; weiss_dran boolean;
begin
  select * into p from public.partien x where x.id = partie for update;
  if p.id is null or ich is null or ich not in (p.weiss, p.schwarz) then raise exception 'Diese Partie gibt es nicht.'; end if;
  if p.status = 'laeuft' and p.zeit <> '0' and cardinality(p.zuege) > 0 then
    weiss_dran := cardinality(p.zuege) % 2 = 0;
    if (case when weiss_dran then p.uhr_w else p.uhr_b end) <= extract(epoch from (now() - p.zug_seit)) * 1000 then
      update public.partien x set status = 'beendet', ergebnis = case when weiss_dran then '0-1' else '1-0' end, grund = 'Zeit abgelaufen',
        uhr_w = case when weiss_dran then 0 else x.uhr_w end, uhr_b = case when weiss_dran then x.uhr_b else 0 end, geaendert = now()
      where x.id = partie returning * into p;
    end if;
  end if;
  return p;
end $$;

-- ------------------------------------------------------------ Abgleich zwischen Geräten (nur die eigenen Daten)
create table public.spielstand (
  nutzer     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  schluessel text not null check (schluessel ~ '^(sc|jait)\.[A-Za-z0-9:._-]{1,60}$'),
  wert       text not null check (octet_length(wert) <= 2000000),
  geaendert  timestamptz not null default now(),
  primary key (nutzer, schluessel)
);
alter table public.spielstand enable row level security;
create policy spielstand_eigen on public.spielstand for all to authenticated using (nutzer = (select auth.uid())) with check (nutzer = (select auth.uid()));
revoke all on public.spielstand from anon, authenticated;
grant select, insert, update, delete on public.spielstand to authenticated;

-- ------------------------------------------------------------ Benachrichtigungen (Adressen der eigenen Geräte)
create table public.push_abos (
  nutzer   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh   text not null check (char_length(p256dh) <= 200),
  auth     text not null check (char_length(auth) <= 100),
  erstellt timestamptz not null default now(),
  primary key (nutzer, endpoint)
);
alter table public.push_abos enable row level security;
create policy push_eigen on public.push_abos for all to authenticated using (nutzer = (select auth.uid())) with check (nutzer = (select auth.uid()));
revoke all on public.push_abos from anon, authenticated;
grant select, insert, update, delete on public.push_abos to authenticated;

-- Der Abgleich vergleicht die Zeit des Servers, nicht die der Geräte.
create function public.stand_zeit() returns trigger language plpgsql set search_path = '' as $$
begin new.geaendert := now(); return new; end $$;
create trigger spielstand_zeit before insert or update on public.spielstand for each row execute function public.stand_zeit();

-- Schlüsselpaar für Web Push: erzeugt die Funktion «benachrichtige» selbst. Nur sie (service_role) kommt daran.
create table public.push_schluessel (
  id          integer primary key default 1 check (id = 1),
  oeffentlich text not null,
  privat      text not null
);
alter table public.push_schluessel enable row level security;
revoke all on public.push_schluessel from anon, authenticated;

-- Die Funktion «benachrichtige» liest nur, was sie braucht.
grant select, insert on public.push_schluessel to service_role;
grant select, delete on public.push_abos to service_role;
grant select on public.spieler, public.freundschaften, public.partien to service_role;

-- ------------------------------------------------------------ Wer darf welche Funktion aufrufen?
revoke execute on function public.neuer_spieler(), public.stand_zeit() from public, anon, authenticated;
revoke execute on function public.name_frei(text), public.suche_spieler(text), public.fordere_heraus(uuid, text, text), public.antworte(uuid, boolean),
  public.zurueckziehen(uuid), public.ziehe(uuid, text, integer, text, text), public.aufgeben(uuid), public.remis(uuid), public.zeit_pruefen(uuid) from public, anon;
grant execute on function public.name_frei(text) to anon, authenticated;
grant execute on function public.suche_spieler(text), public.fordere_heraus(uuid, text, text), public.antworte(uuid, boolean),
  public.zurueckziehen(uuid), public.ziehe(uuid, text, integer, text, text), public.aufgeben(uuid), public.remis(uuid), public.zeit_pruefen(uuid) to authenticated;
