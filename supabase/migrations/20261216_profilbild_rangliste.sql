-- Profilbild und Rangliste unter Freunden.
-- Das Bild ist eine gewählte Schachfigur («figur:n») oder ein kleines Foto (JPEG, direkt in der Zeile). Sehen können es
-- nach den bestehenden Regeln nur man selbst und wer eine Freundschaft oder Anfrage mit einem hat.
alter table public.spieler add column bild text
  check (char_length(bild) <= 40000 and bild ~ '^(figur:[kqrbnp]|data:image/jpeg;base64,[A-Za-z0-9+/=]+)$');
grant update (bild) on public.spieler to authenticated;

-- Für einen selbst und jeden Freund: Siege, Remis, Niederlagen über alle beendeten Online-Partien und Puzzle-Duelle,
-- dazu die Bilanz gegen mich (du_…, aus meiner Sicht).
create function public.rangliste()
returns table (id uuid, siege integer, remis integer, niederlagen integer, du_siege integer, du_remis integer, du_niederlagen integer)
language sql stable security definer set search_path = '' as $$
  with ich as (select auth.uid() as id),
  leute as (
    select i.id from ich i where i.id is not null
    union
    select case when f.von = i.id then f.an else f.von end from public.freundschaften f, ich i where f.angenommen and i.id in (f.von, f.an)
  ),
  spiele (wer, gegen, e) as (
    select p.weiss, p.schwarz, case p.ergebnis when '1-0' then 1 when '0-1' then -1 else 0 end from public.partien p where p.status = 'beendet' and p.ergebnis is not null
    union all
    select p.schwarz, p.weiss, case p.ergebnis when '0-1' then 1 when '1-0' then -1 else 0 end from public.partien p where p.status = 'beendet' and p.ergebnis is not null
    union all
    select d.von, d.an, case when d.sieger is null then 0 when d.sieger = d.von then 1 else -1 end from public.duelle d where d.status = 'beendet'
    union all
    select d.an, d.von, case when d.sieger is null then 0 when d.sieger = d.an then 1 else -1 end from public.duelle d where d.status = 'beendet'
  )
  select l.id,
    (count(*) filter (where s.e = 1))::integer, (count(*) filter (where s.e = 0))::integer, (count(*) filter (where s.e = -1))::integer,
    (count(*) filter (where s.e = -1 and s.gegen = i.id))::integer, (count(*) filter (where s.e = 0 and s.gegen = i.id))::integer,
    (count(*) filter (where s.e = 1 and s.gegen = i.id))::integer
  from leute l cross join ich i left join spiele s on s.wer = l.id
  group by l.id
$$;
revoke execute on function public.rangliste() from public, anon;
grant execute on function public.rangliste() to authenticated;
