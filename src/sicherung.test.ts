import assert from 'node:assert/strict'
import test from 'node:test'
import readXlsx from 'read-excel-file/node'
import writeXlsx from 'write-excel-file/node'
import { blaetter, leseBlaetter, vergleiche, type Blatt, type Stand } from './sicherung.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const stand: Stand = {
  projekte: [
    { id: id(1), name: '=SUMME(A1)', kunde: '007', adresse: 'Weg 3 & <4>', archiviert: false },
    { id: id(2), name: 'Übung', kunde: '', adresse: '', archiviert: true },
  ],
  eintraege: Array.from({ length: 288 }, (_, i) => ({
    id: id(100 + i),
    projekt_id: id(1 + (i % 2)),
    benutzername: 'jan',
    datum: i % 2 ? '2026-03-29' : '2024-02-29',
    beginn: `${String(Math.floor((i * 5) / 60)).padStart(2, '0')}:${String((i * 5) % 60).padStart(2, '0')}`,
    ende: '23:59',
    inhalt: `Zeile 1\nZeile 2 „ß“ ≤ 😀 ${i}`,
    stunden_ausblenden: i % 3 === 0,
  })),
}
const datei = async (s: Stand) =>
  (await readXlsx(await writeXlsx(blaetter(s, new Map([['jan', 'Jan']]), '01.01.2026') as never).toBuffer(), { trim: false })) as Blatt[]

test('Export und Einlesen ergeben denselben Stand', async () => {
  const gelesen = leseBlaetter(await datei(stand))
  const nachId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)
  assert.deepEqual(gelesen.projekte.sort(nachId), stand.projekte)
  assert.deepEqual(gelesen.eintraege.sort(nachId), stand.eintraege)
})

test('Leere Sicherung', async () => {
  assert.deepEqual(leseBlaetter(await datei({ projekte: [], eintraege: [] })), { projekte: [], eintraege: [] })
})

test('Fehler nennen Blatt und Zeile', async () => {
  const kaputt = await datei(stand)
  const e = kaputt.find((b) => b.sheet === 'Einträge')!
  e.data[1][e.data[0].indexOf('Datum')] = '31.02.2026'
  e.data[2][e.data[0].indexOf('Ende')] = '00:00'
  e.data[3][e.data[0].indexOf('Eintrag ID')] = null
  assert.throws(() => leseBlaetter(kaputt), /Einträge, Zeile 2: Datum ist ungültig.*Zeile 3: Ende liegt nicht.*Zeile 4: ID fehlt/)
  assert.throws(() => leseBlaetter([{ sheet: 'Tabelle1', data: [] }]), /keine Sicherung/)
})

test('In Excel als Text erfasste Werte', async () => {
  const d = await datei(stand)
  const e = d.find((b) => b.sheet === 'Einträge')!
  e.data = e.data.slice(0, 2)
  e.data[1][e.data[0].indexOf('Datum')] = '3.4.2026'
  e.data[1][e.data[0].indexOf('Beginn')] = '7:05'
  const [x] = leseBlaetter(d).eintraege
  assert.equal(`${x.datum} ${x.beginn}`, '2026-04-03 07:05')
})

test('Vergleich mit dem Stand der App', () => {
  const app = structuredClone(stand)
  app.eintraege.shift()
  app.eintraege[0].inhalt = 'anders'
  app.eintraege.push({ ...stand.eintraege[0], id: id(999) })
  const v = vergleiche(stand, app)
  assert.equal(v.projekte.gleich, 2)
  assert.deepEqual([v.eintraege.neu.length, v.eintraege.geaendert.length, v.eintraege.gleich, v.eintraege.nurInApp], [1, 1, 286, 1])
})
