export const minuten = (beginn: string, ende: string) => {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  return m(ende) - m(beginn)
}

/** 270 → "4,50" (Dezimalstunden) */
export const stunden = (min: number) =>
  (min / 60).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const uhrzeit = (t: string) => t.slice(0, 5)

/** "2026-12-23" → "23.12.2026" */
export const datumDe = (iso: string) => iso.split('-').reverse().join('.')

export const wochentag = (iso: string) => {
  const [j, m, t] = iso.split('-').map(Number)
  return ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(j, m - 1, t).getDay()]
}

/** Lokales Datum als ISO Text. toISOString würde nachts in UTC auf den Vortag springen. */
export const isoDatum = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const monat = (versatz: number, heute = new Date()) => ({
  von: isoDatum(new Date(heute.getFullYear(), heute.getMonth() + versatz, 1)),
  bis: isoDatum(new Date(heute.getFullYear(), heute.getMonth() + versatz + 1, 0)),
})
