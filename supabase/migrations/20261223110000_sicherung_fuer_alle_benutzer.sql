-- Einlesen steht allen aktiven Benutzern offen, nicht nur Administratoren.
-- Damit lassen sich ueber eine Sicherung auch fremde Eintraege ergaenzen und zuruecksetzen.
create or replace function privat.sicherung_einlesen(p_projekte jsonb, p_eintraege jsonb, p_ueberschreiben boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  unbekannt text;
begin
  if not privat.ist_aktiv() then
    raise exception 'Nur fuer aktive Benutzer' using errcode = '42501';
  end if;

  select string_agg(distinct e.benutzername, ', ') into unbekannt
  from jsonb_to_recordset(p_eintraege) as e(benutzername text)
  where not exists (select 1 from public.profile p where p.benutzername = e.benutzername);
  if unbekannt is not null then
    raise exception 'Unbekannte Benutzer: %', unbekannt using errcode = 'P0001';
  end if;

  insert into public.projekte as z (id, name, kunde, adresse, archiviert, erstellt_von)
  select n.id, n.name, n.kunde, n.adresse, n.archiviert, (select auth.uid())
  from jsonb_to_recordset(p_projekte) as n(id uuid, name text, kunde text, adresse text, archiviert boolean)
  on conflict (id) do update
    set name = excluded.name, kunde = excluded.kunde, adresse = excluded.adresse, archiviert = excluded.archiviert
    where p_ueberschreiben;

  insert into public.eintraege as z (id, projekt_id, benutzer_id, datum, beginn, ende, inhalt, stunden_ausblenden)
  select n.id, n.projekt_id, p.id, n.datum, n.beginn, n.ende, n.inhalt, n.stunden_ausblenden
  from jsonb_to_recordset(p_eintraege) as n(id uuid, projekt_id uuid, benutzername text, datum date,
    beginn time, ende time, inhalt text, stunden_ausblenden boolean)
  join public.profile p on p.benutzername = n.benutzername
  on conflict (id) do update
    set projekt_id = excluded.projekt_id, benutzer_id = excluded.benutzer_id, datum = excluded.datum,
        beginn = excluded.beginn, ende = excluded.ende, inhalt = excluded.inhalt,
        stunden_ausblenden = excluded.stunden_ausblenden
    where p_ueberschreiben;
end;
$$;
