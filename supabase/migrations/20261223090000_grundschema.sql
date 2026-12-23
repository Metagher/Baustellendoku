-- Baustellendoku: Grundschema
-- Zugriff hat nur, wer eine aktive Zeile in public.profile besitzt. Diese Zeilen
-- legt ausschliesslich die Edge Function "benutzer" (service_role) an. Ein selbst
-- registriertes Auth Konto sieht und schreibt daher nichts.

create schema if not exists privat;
grant usage on schema privat to authenticated;

create table public.profile (
  id uuid primary key references auth.users (id) on delete restrict,
  benutzername text not null unique check (benutzername ~ '^[a-z0-9._-]{2,30}$'),
  anzeigename text not null check (char_length(btrim(anzeigename)) between 1 and 80),
  ist_admin boolean not null default false,
  aktiv boolean not null default true,
  erstellt_am timestamptz not null default now()
);

create table public.projekte (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kunde text not null default '' check (char_length(kunde) <= 200),
  adresse text not null default '' check (char_length(adresse) <= 300),
  archiviert boolean not null default false,
  erstellt_von uuid not null default auth.uid() references public.profile (id),
  erstellt_am timestamptz not null default now()
);
create index projekte_erstellt_von_idx on public.projekte (erstellt_von);

create table public.eintraege (
  id uuid primary key default gen_random_uuid(),
  projekt_id uuid not null references public.projekte (id) on delete restrict,
  benutzer_id uuid not null default auth.uid() references public.profile (id),
  datum date not null,
  beginn time not null,
  ende time not null,
  inhalt text not null check (char_length(btrim(inhalt)) between 1 and 10000),
  stunden_ausblenden boolean not null default false,
  erstellt_am timestamptz not null default now(),
  constraint ende_nach_beginn check (ende > beginn)
);
create index eintraege_projekt_datum_idx on public.eintraege (projekt_id, datum, beginn);
create index eintraege_benutzer_idx on public.eintraege (benutzer_id);

create function privat.ist_aktiv() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profile where id = (select auth.uid()) and aktiv);
$$;
create function privat.ist_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profile where id = (select auth.uid()) and aktiv and ist_admin);
$$;
revoke all on function privat.ist_aktiv(), privat.ist_admin() from public;
grant execute on function privat.ist_aktiv(), privat.ist_admin() to authenticated;

alter table public.profile enable row level security;
alter table public.projekte enable row level security;
alter table public.eintraege enable row level security;

revoke all on public.profile, public.projekte, public.eintraege from anon, authenticated;
grant select on public.profile to authenticated;
grant select, delete on public.projekte, public.eintraege to authenticated;
grant insert (name, kunde, adresse, archiviert), update (name, kunde, adresse, archiviert)
  on public.projekte to authenticated;
grant insert (projekt_id, datum, beginn, ende, inhalt, stunden_ausblenden),
      update (datum, beginn, ende, inhalt, stunden_ausblenden)
  on public.eintraege to authenticated;
grant all on public.profile, public.projekte, public.eintraege to service_role;

create policy profile_lesen on public.profile for select to authenticated
  using ((select privat.ist_aktiv()));

create policy projekte_lesen on public.projekte for select to authenticated
  using ((select privat.ist_aktiv()));
create policy projekte_anlegen on public.projekte for insert to authenticated
  with check ((select privat.ist_aktiv()) and erstellt_von = (select auth.uid()));
create policy projekte_aendern on public.projekte for update to authenticated
  using ((select privat.ist_aktiv())) with check ((select privat.ist_aktiv()));
create policy projekte_loeschen on public.projekte for delete to authenticated
  using ((select privat.ist_admin()));

create policy eintraege_lesen on public.eintraege for select to authenticated
  using ((select privat.ist_aktiv()));
create policy eintraege_anlegen on public.eintraege for insert to authenticated
  with check ((select privat.ist_aktiv()) and benutzer_id = (select auth.uid()));
create policy eintraege_aendern on public.eintraege for update to authenticated
  using ((select privat.ist_aktiv()) and (benutzer_id = (select auth.uid()) or (select privat.ist_admin())))
  with check ((select privat.ist_aktiv()) and (benutzer_id = (select auth.uid()) or (select privat.ist_admin())));
create policy eintraege_loeschen on public.eintraege for delete to authenticated
  using ((select privat.ist_aktiv()) and (benutzer_id = (select auth.uid()) or (select privat.ist_admin())));
