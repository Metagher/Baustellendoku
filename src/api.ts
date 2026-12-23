import { createClient, FunctionsHttpError } from '@supabase/supabase-js'
import type { Stand } from './sicherung.ts'

// Der Publishable Key ist öffentlich. Den Schutz der Daten übernehmen die RLS Regeln der Datenbank.
export const db = createClient(
  import.meta.env.VITE_SUPABASE_URL ?? 'https://dvuiksdltiybmpkefbvp.supabase.co',
  import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_JUR2yEhDsgf1FdiCMuwvUg_GtpRd5O4',
)

export type Profil = { id: string; benutzername: string; anzeigename: string; ist_admin: boolean; aktiv: boolean }
export type Projekt = { id: string; name: string; kunde: string; adresse: string; archiviert: boolean }
export type EintragDaten = {
  datum: string
  beginn: string
  ende: string
  inhalt: string
  stunden_ausblenden: boolean
}
export type Eintrag = EintragDaten & { id: string; projekt_id: string; benutzer_id: string; profile: { anzeigename: string; benutzername: string } }

type Antwort<T> = { data: T | null; error: { message: string; code?: string } | null }

function pruefe<T>({ data, error }: Antwort<T>): T {
  if (error) {
    console.error(error)
    if (error.code === '23503') throw new Error('Das Projekt enthält noch Einträge und kann nicht gelöscht werden.')
    if (error.code === 'P0001' && error.message.startsWith('Unbekannte Benutzer'))
      throw new Error(`${error.message}. Ein Administrator muss sie zuerst anlegen.`)
    if (error.code === '42501') throw new Error('Dafür fehlt die Berechtigung.')
    if (/fetch|network|load failed/i.test(error.message)) throw new Error('Keine Verbindung zum Server. Bitte erneut versuchen.')
    throw new Error('Das hat nicht funktioniert. Bitte erneut versuchen.')
  }
  return data as T
}

/** RLS filtert unerlaubte Zeilen still heraus. Ohne diese Prüfung sähe das wie ein Erfolg aus. */
function getroffen(zeilen: unknown[]) {
  if (!zeilen.length) throw new Error('Nicht gespeichert: Der Datensatz fehlt oder die Berechtigung reicht nicht aus.')
}

export async function anmelden(benutzername: string, passwort: string) {
  const { error } = await db.auth.signInWithPassword({
    email: `${benutzername.trim().toLowerCase()}@baustellendoku.local`,
    password: passwort,
  })
  if (!error) return
  if (error.status === 429) throw new Error('Zu viele Versuche. Bitte kurz warten.')
  if (error.status && error.status < 500) throw new Error('Benutzername oder Passwort ist falsch.')
  throw new Error('Keine Verbindung zum Server. Bitte erneut versuchen.')
}

export const abmelden = () => db.auth.signOut({ scope: 'local' })

export async function eigenesPasswort(passwort: string) {
  const { error } = await db.auth.updateUser({ password: passwort })
  if (error?.code === 'same_password') throw new Error('Das neue Passwort entspricht dem bisherigen.')
  if (error) throw new Error('Das Passwort wurde nicht angenommen. Bitte ein stärkeres wählen oder neu anmelden.')
}

export const ladeProfil = async (id: string) =>
  pruefe(await db.from('profile').select('*').eq('id', id).maybeSingle<Profil>())

export const ladeBenutzer = async () => pruefe<Profil[]>(await db.from('profile').select('*').order('anzeigename'))

export async function benutzerAktion(daten: Record<string, unknown>) {
  const { error } = await db.functions.invoke('benutzer', { body: daten })
  if (!error) return
  if (error instanceof FunctionsHttpError) {
    const j = await error.context.json().catch(() => null)
    throw new Error(j?.fehler ?? 'Das hat nicht funktioniert. Bitte neu anmelden und erneut versuchen.')
  }
  throw new Error('Keine Verbindung zum Server. Bitte erneut versuchen.')
}

export const ladeProjekte = async () => pruefe<Projekt[]>(await db.from('projekte').select('*').order('name'))

export async function speichereProjekt(id: string | null, p: Omit<Projekt, 'id'>): Promise<string> {
  const q = id ? db.from('projekte').update(p).eq('id', id) : db.from('projekte').insert(p)
  const zeilen = pruefe<{ id: string }[]>(await q.select('id'))
  getroffen(zeilen)
  return zeilen[0].id
}
export const loescheProjekt = async (id: string) =>
  getroffen(pruefe(await db.from('projekte').delete().eq('id', id).select('id')))

export async function ladeEintraege(projektId?: string, von?: string, bis?: string): Promise<Eintrag[]> {
  const alle: Eintrag[] = []
  const seite = 1000 // Obergrenze je Abfrage
  for (;;) {
    let q = db.from('eintraege').select('*, profile(anzeigename, benutzername)')
    if (projektId) q = q.eq('projekt_id', projektId)
    if (von) q = q.gte('datum', von)
    if (bis) q = q.lte('datum', bis)
    const teil = pruefe(
      await q.order('datum').order('beginn').order('id').range(alle.length, alle.length + seite - 1).returns<Eintrag[]>(),
    )
    alle.push(...teil)
    if (teil.length < seite) return alle
  }
}

export async function speichereEintrag(id: string | null, projektId: string, e: EintragDaten) {
  const q = id
    ? db.from('eintraege').update(e).eq('id', id)
    : db.from('eintraege').insert({ ...e, projekt_id: projektId })
  getroffen(pruefe(await q.select('id')))
}
export const loescheEintrag = async (id: string) =>
  getroffen(pruefe(await db.from('eintraege').delete().eq('id', id).select('id')))

export const sicherungEinlesen = async (s: Stand, ueberschreiben: boolean) =>
  pruefe(
    await db.rpc('sicherung_einlesen', { p_projekte: s.projekte, p_eintraege: s.eintraege, p_ueberschreiben: ueberschreiben }),
  )
