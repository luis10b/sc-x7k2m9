-- Blindschach unter Freunden: Das Brett bleibt leer, ein Blick auf die Stellung kostet 30 Sekunden Bedenkzeit.
alter table public.partien add column blind boolean not null default false;

-- fordere_heraus bekommt den Schalter «blind» (Blind braucht eine Uhr, sonst gäbe es keine Strafe).
drop function public.fordere_heraus(uuid, text, text);
create function public.fordere_heraus(gegner uuid, bedenkzeit text, farbe text default 'z', blind boolean default false) returns public.partien
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); w uuid; p public.partien;
begin
  if ich is null or not exists (select 1 from public.freundschaften f where f.angenommen and ((f.von = ich and f.an = gegner) or (f.an = ich and f.von = gegner))) then
    raise exception 'Nur Freunde lassen sich herausfordern.';
  end if;
  if exists (select 1 from public.partien x where x.status = 'angefragt' and ich in (x.weiss, x.schwarz) and gegner in (x.weiss, x.schwarz)) then
    raise exception 'Zwischen euch ist schon eine Herausforderung offen.';
  end if;
  if blind and bedenkzeit = '0' then raise exception 'Blind braucht eine Bedenkzeit.'; end if;
  w := case farbe when 'w' then ich when 'b' then gegner else (case when random() < 0.5 then ich else gegner end) end;
  insert into public.partien (weiss, schwarz, von, zeit, blind) values (w, case when w = ich then gegner else ich end, ich, bedenkzeit, blind) returning * into p;
  return p;
end $$;

-- Ein Blick auf die Stellung: 30 Sekunden von der eigenen Uhr, auch ausser der Reihe.
create function public.blick(partie uuid) returns public.partien
language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); p public.partien;
begin
  select * into p from public.partien x where x.id = partie for update;
  if p.id is null or ich is null or ich not in (p.weiss, p.schwarz) or p.status <> 'laeuft' or not p.blind then raise exception 'Hier gibt es keinen Blick.'; end if;
  update public.partien x set
    uhr_w = case when ich = x.weiss then greatest(x.uhr_w - 30000, 0) else x.uhr_w end,
    uhr_b = case when ich = x.schwarz then greatest(x.uhr_b - 30000, 0) else x.uhr_b end,
    geaendert = now()
  where x.id = partie returning * into p;
  return p;
end $$;

revoke execute on function public.fordere_heraus(uuid, text, text, boolean), public.blick(uuid) from public, anon;
grant execute on function public.fordere_heraus(uuid, text, text, boolean), public.blick(uuid) to authenticated;
