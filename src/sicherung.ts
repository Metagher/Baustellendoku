import type { Eintrag, Projekt } from './api.ts'
import { datumDe, minuten, uhrzeit, wochentag } from './zeit.ts'

/** Eintrag, wie er in der Sicherung steht: Personen über den Benutzernamen statt über die interne ID. */
export type SicherungsEintrag = {
  id: string
  projekt_id: string
  benutzername: string
  datum: string
  beginn: string
  ende: string
  inhalt: string
  stunden_ausblenden: boolean
}
export type Stand = { projekte: Projekt[]; eintraege: SicherungsEintrag[] }

export const alsStand = (projekte: Projekt[], eintraege: Eintrag[]): Stand => ({
  projekte: projekte.map(({ id, name, kunde, adresse, archiviert }) => ({ id, name, kunde, adresse, archiviert })),
  eintraege: eintraege.map((e) => ({
    id: e.id,
    projekt_id: e.projekt_id,
    benutzername: e.profile.benutzername,
    datum: e.datum,
    beginn: uhrzeit(e.beginn),
    ende: uhrzeit(e.ende),
    inhalt: e.inhalt,
    stunden_ausblenden: e.stunden_ausblenden,
  })),
})

type Zelle = string | number | boolean | Date | null | undefined
export type Blatt = { sheet: string; data: Zelle[][] }

const TAG = 86_400_000
const EXCEL_NULL = Date.UTC(1899, 11, 30)
const alsSeriell = (iso: string) => (Date.parse(iso) - EXCEL_NULL) / TAG
// Steuerzeichen sind in Excel Dateien unzulässig und würden sie unlesbar machen.
// eslint-disable-next-line no-control-regex
const sauber = (t: string) => t.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')

/** Baut die Blätter für die Excel Datei auf. */
export function blaetter(stand: Stand, namen: Map<string, string>, erstellt: string) {
  const kopf = (titel: string[]) =>
    titel.map((value) => ({ value, fontWeight: 'bold' as const, fontFamily: 'Calibri', fontSize: 11, backgroundColor: '#75c400', textColor: '#0e1406' }))
  const text = (t: string) => ({ value: sauber(t), type: String, format: '@', wrap: true, alignVertical: 'top' as const })
  const zahl = (value: number, format: string) => ({ value, type: Number, format, alignVertical: 'top' as const })
  const id = (value: string) => ({ value, type: String, textColor: '#9a9d97', alignVertical: 'top' as const })
  const ja = (an: boolean) => text(an ? 'ja' : 'nein')
  const breiten = (...b: number[]) => b.map((width) => ({ width }))
  const projektName = new Map(stand.projekte.map((p) => [p.id, p.name]))
  const sortiert = [...stand.eintraege].sort(
    (a, b) =>
      (projektName.get(a.projekt_id) ?? '').localeCompare(projektName.get(b.projekt_id) ?? '', 'de') ||
      a.projekt_id.localeCompare(b.projekt_id) ||
      (a.datum + a.beginn).localeCompare(b.datum + b.beginn),
  )
  return [
    {
      sheet: 'Einträge',
      stickyRowsCount: 1,
      orientation: 'landscape' as const,
      columns: breiten(26, 11, 8, 9, 9, 9, 60, 16, 14, 18, 38, 38),
      data: [
        kopf(['Projekt', 'Datum', 'Tag', 'Beginn', 'Ende', 'Stunden', 'Inhalt', 'Mitarbeiter', 'Benutzername', 'Stunden ausblenden', 'Eintrag ID', 'Projekt ID']),
        ...sortiert.map((e) => [
          text(projektName.get(e.projekt_id) ?? ''),
          { ...zahl(alsSeriell(e.datum), 'dd.mm.yyyy'), align: 'left' as const },
          text(wochentag(e.datum)),
          zahl(minuten('00:00', e.beginn) / 1440, 'hh:mm'),
          zahl(minuten('00:00', e.ende) / 1440, 'hh:mm'),
          zahl(minuten(e.beginn, e.ende) / 60, '0.00'),
          text(e.inhalt),
          text(namen.get(e.benutzername) ?? ''),
          text(e.benutzername),
          ja(e.stunden_ausblenden),
          id(e.id),
          id(e.projekt_id),
        ]),
      ],
    },
    {
      sheet: 'Projekte',
      stickyRowsCount: 1,
      orientation: 'landscape' as const,
      columns: breiten(34, 30, 44, 12, 38),
      data: [
        kopf(['Projekt', 'Kunde', 'Adresse', 'Archiviert', 'Projekt ID']),
        ...stand.projekte.map((p) => [text(p.name), text(p.kunde), text(p.adresse), ja(p.archiviert), id(p.id)]),
      ],
    },
    {
      sheet: 'Hinweise',
      columns: breiten(100),
      data: [
        [{ value: 'Sicherung der Baustellendoku', fontWeight: 'bold' as const, fontFamily: 'Calibri', fontSize: 14 }],
        ...[
          `Erstellt am ${erstellt}, ${stand.projekte.length} Projekte, ${stand.eintraege.length} Einträge.`,
          'Einlesen in der App als Administrator unter „Sicherung“.',
          'Die grauen Spalten mit den IDs verbinden die Zeilen mit der App. Bitte nicht ändern oder löschen.',
          'Beim Einlesen werden die Spalten Tag, Stunden und Mitarbeiter sowie der Projektname bei den Einträgen nicht ausgewertet. Sie dienen nur der Lesbarkeit.',
          'Benutzer und Passwörter sind nicht enthalten.',
        ].map((t) => [{ value: t, type: String, wrap: true }]),
      ],
    },
  ]
}

const istId = (t: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(t)

function leseDatum(z: Zelle): string | null {
  if (typeof z === 'number') z = new Date(EXCEL_NULL + Math.round(z) * TAG)
  if (z instanceof Date) return Number.isNaN(z.getTime()) ? null : z.toISOString().slice(0, 10)
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(z ?? '').trim())
  const iso = de ? `${de[3]}-${de[2].padStart(2, '0')}-${de[1].padStart(2, '0')}` : String(z ?? '').trim()
  // Der Rückvergleich deckt unmögliche Tage wie den 31.02. auf.
  const d = new Date(`${iso}T00:00:00Z`)
  return /^\d{4}-\d\d-\d\d$/.test(iso) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null
}

function leseZeit(z: Zelle): string | null {
  let min: number
  if (typeof z === 'number') min = Math.round((z % 1) * 1440)
  else if (z instanceof Date) min = Math.round((((z.getTime() % TAG) + TAG) % TAG) / 60_000)
  else {
    const t = /^(\d{1,2}):(\d{2})(:\d{2})?$/.exec(String(z ?? '').trim())
    if (!t || Number(t[1]) > 23 || Number(t[2]) > 59) return null
    min = Number(t[1]) * 60 + Number(t[2])
  }
  return min >= 0 && min < 1440 ? `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}` : null
}

function leseJa(z: Zelle): boolean | null {
  if (typeof z === 'boolean') return z
  const t = String(z ?? '').trim().toLowerCase()
  return t === 'ja' ? true : t === 'nein' || t === '' ? false : null
}

/** Prüft eine eingelesene Datei vollständig und meldet Fehler mit Blatt und Zeile. */
export function leseBlaetter(datei: Blatt[]): Stand {
  const fehler: string[] = []
  const tabelle = (name: string, spalten: string[]) => {
    const blatt = datei.find((b) => b.sheet === name)
    if (!blatt) throw new Error(`Das ist keine Sicherung der Baustellendoku: Das Blatt „${name}“ fehlt.`)
    const kopf = (blatt.data[0] ?? []).map((z) => String(z ?? '').trim())
    const fehlt = spalten.filter((s) => !kopf.includes(s))
    if (fehlt.length) throw new Error(`Im Blatt „${name}“ fehlt: ${fehlt.join(', ')}.`)
    return blatt.data.slice(1).flatMap((zeile, i) =>
      zeile.every((z) => z === null || z === undefined || z === '')
        ? []
        : [{ ort: `${name}, Zeile ${i + 2}`, hole: (s: string) => zeile[kopf.indexOf(s)] }],
    )
  }
  const text = (z: Zelle) => sauber(String(z ?? '')).trim()
  const gesehen = new Set<string>()
  const pruefe = (ort: string, id: string, regeln: [boolean, string][]) => {
    if (!istId(id)) fehler.push(`${ort}: ID fehlt oder ist ungültig`)
    else if (gesehen.has(id)) fehler.push(`${ort}: ID kommt doppelt vor`)
    gesehen.add(id)
    for (const [gut, meldung] of regeln) if (!gut) fehler.push(`${ort}: ${meldung}`)
  }

  const projekte = tabelle('Projekte', ['Projekt', 'Kunde', 'Adresse', 'Archiviert', 'Projekt ID']).map(({ ort, hole }) => {
    const archiviert = leseJa(hole('Archiviert'))
    const p = {
      id: text(hole('Projekt ID')).toLowerCase(),
      name: text(hole('Projekt')),
      kunde: text(hole('Kunde')),
      adresse: text(hole('Adresse')),
      archiviert: archiviert ?? false,
    }
    pruefe(ort, p.id, [
      [p.name.length > 0 && p.name.length <= 120, 'Projektname fehlt oder ist zu lang'],
      [p.kunde.length <= 200, 'Kunde ist zu lang'],
      [p.adresse.length <= 300, 'Adresse ist zu lang'],
      [archiviert !== null, 'Archiviert muss „ja“ oder „nein“ sein'],
    ])
    return p
  })
  const projektIds = new Set(projekte.map((p) => p.id))

  const spalten = ['Datum', 'Beginn', 'Ende', 'Inhalt', 'Benutzername', 'Stunden ausblenden', 'Eintrag ID', 'Projekt ID']
  const eintraege = tabelle('Einträge', spalten).map(({ ort, hole }) => {
    const datum = leseDatum(hole('Datum'))
    const beginn = leseZeit(hole('Beginn'))
    const ende = leseZeit(hole('Ende'))
    const ausblenden = leseJa(hole('Stunden ausblenden'))
    const e = {
      id: text(hole('Eintrag ID')).toLowerCase(),
      projekt_id: text(hole('Projekt ID')).toLowerCase(),
      benutzername: text(hole('Benutzername')).toLowerCase(),
      datum: datum ?? '',
      beginn: beginn ?? '',
      ende: ende ?? '',
      inhalt: text(hole('Inhalt')),
      stunden_ausblenden: ausblenden ?? false,
    }
    pruefe(ort, e.id, [
      [projektIds.has(e.projekt_id), 'Projekt ID steht nicht im Blatt „Projekte“'],
      [e.benutzername !== '', 'Benutzername fehlt'],
      [datum !== null, 'Datum ist ungültig'],
      [beginn !== null && ende !== null, 'Beginn oder Ende ist keine Uhrzeit'],
      [beginn === null || ende === null || ende > beginn, 'Ende liegt nicht nach dem Beginn'],
      [e.inhalt.length > 0 && e.inhalt.length <= 10000, 'Inhalt fehlt oder ist zu lang'],
      [ausblenden !== null, 'Stunden ausblenden muss „ja“ oder „nein“ sein'],
    ])
    return e
  })

  if (fehler.length)
    throw new Error(
      `Die Datei enthält Fehler. ${fehler.slice(0, 5).join('. ')}.${fehler.length > 5 ? ` Dazu ${fehler.length - 5} weitere.` : ''}`,
    )
  return { projekte, eintraege }
}

export type Vergleich = { neu: string[]; geaendert: string[]; gleich: number; nurInApp: number }

function vergleicheListe<T extends { id: string }>(sicherung: T[], app: T[], titel: (t: T) => string): Vergleich {
  const vorhanden = new Map(app.map((a) => [a.id, a]))
  const v: Vergleich = { neu: [], geaendert: [], gleich: 0, nurInApp: 0 }
  for (const s of sicherung) {
    const a = vorhanden.get(s.id)
    if (!a) v.neu.push(titel(s))
    // Texte wie beim Einlesen bereinigen, sonst gälten nicht darstellbare Zeichen als Änderung.
    else if (
      (Object.keys(s) as (keyof T)[]).some((k) => (typeof a[k] === 'string' ? sauber(a[k] as string).trim() : a[k]) !== s[k])
    )
      v.geaendert.push(titel(s))
    else v.gleich++
  }
  v.nurInApp = app.length - v.geaendert.length - v.gleich
  return v
}

export function vergleiche(sicherung: Stand, app: Stand) {
  const namen = new Map(sicherung.projekte.map((p) => [p.id, p.name]))
  return {
    projekte: vergleicheListe(sicherung.projekte, app.projekte, (p) => p.name),
    eintraege: vergleicheListe(sicherung.eintraege, app.eintraege, (e) => `${datumDe(e.datum)} ${namen.get(e.projekt_id)}`),
  }
}
