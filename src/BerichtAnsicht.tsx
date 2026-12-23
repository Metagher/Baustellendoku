import { useEffect, useState } from 'react'
import { ladeEintraege, type Projekt } from './api.ts'
import { berichtPdf } from './bericht.ts'
import { Fehler, Feld, Haken, useAktion, useDaten } from './ui.tsx'
import { datumDe, isoDatum, minuten, monat, stunden, uhrzeit, wochentag } from './zeit.ts'

export function Bericht({ projekt }: { projekt: Projekt }) {
  const [{ von, bis }, setZeitraum] = useState(() => monat(0))
  const [mitMitarbeiter, setMitMitarbeiter] = useState(false)
  // Abweichungen von der Einstellung am Eintrag, gelten nur für diesen Bericht.
  const [abweichend, setAbweichend] = useState<Record<string, boolean>>({})
  const [pdf, setPdf] = useState<{ datei: File; url: string } | null>(null)
  const aktion = useAktion()

  const gueltig = !!von && !!bis && von <= bis
  const { daten, fehler, neu } = useDaten(`${von}|${bis}`, async () => (gueltig ? ladeEintraege(projekt.id, von, bis) : []))
  const ohne = new Set(daten?.filter((e) => abweichend[e.id] ?? e.stunden_ausblenden).map((e) => e.id))
  const summe = daten?.filter((e) => !ohne.has(e.id)).reduce((s, e) => s + minuten(e.beginn, e.ende), 0) ?? 0

  // Ein fertiges PDF passt nach jeder Änderung nicht mehr zur Auswahl.
  useEffect(() => setPdf(null), [von, bis, mitMitarbeiter, abweichend, daten, projekt])
  useEffect(() => () => {
    if (pdf) URL.revokeObjectURL(pdf.url)
  }, [pdf])

  const alle = (sichtbar: boolean) => setAbweichend(Object.fromEntries(daten!.map((e) => [e.id, !sichtbar])))
  const teilbar = !!pdf && !!navigator.canShare?.({ files: [pdf.datei] })

  return (
    <>
      <a href={`#/projekt/${projekt.id}`} className="zurueck immer">Zurück zu {projekt.name}</a>
      <h1>Bericht</h1>
      <div className="knoepfe">
        <button onClick={() => setZeitraum(monat(0))}>Dieser Monat</button>
        <button onClick={() => setZeitraum(monat(-1))}>Letzter Monat</button>
        <button
          disabled={aktion.laeuft}
          onClick={() =>
            aktion.starte(async () => {
              const e = await ladeEintraege(projekt.id)
              if (!e.length) throw new Error('Das Projekt enthält noch keine Einträge.')
              setZeitraum({ von: e[0].datum, bis: e[e.length - 1].datum })
            })
          }
        >
          Gesamtes Projekt
        </button>
      </div>
      <div className="zwei schmal">
        <Feld titel="Von"><input type="date" value={von} onChange={(e) => setZeitraum({ von: e.target.value, bis })} /></Feld>
        <Feld titel="Bis"><input type="date" value={bis} onChange={(e) => setZeitraum({ von, bis: e.target.value })} /></Feld>
      </div>
      {!gueltig && <Fehler text="Bitte einen gültigen Zeitraum wählen." />}
      <Haken an={mitMitarbeiter} setze={setMitMitarbeiter}>Mitarbeiter im Bericht nennen</Haken>
      <Fehler text={fehler} erneut={neu} />
      {!daten && !fehler && <p className="laden">Lädt …</p>}
      {gueltig && daten?.length === 0 && <p className="leer">In diesem Zeitraum gibt es keine Einträge.</p>}
      {!!daten?.length && (
        <>
          <div className="zeile">
            <h2>Stunden anzeigen</h2>
            <span className="knoepfe">
              <button onClick={() => alle(true)}>Alle</button>
              <button onClick={() => alle(false)}>Keine</button>
            </span>
          </div>
          <p className="unter">Die Auswahl gilt nur für diesen Bericht. Ohne Haken fehlen Uhrzeit und Stunden, der Inhalt bleibt.</p>
          <ul className="auswahl">
            {daten.map((e) => (
              <li key={e.id}>
                <Haken an={!ohne.has(e.id)} setze={(an) => setAbweichend((a) => ({ ...a, [e.id]: !an }))}>
                  <strong>{wochentag(e.datum)} {datumDe(e.datum)}</strong>
                  <span className={ohne.has(e.id) ? 'aus' : ''}>
                    {uhrzeit(e.beginn)} bis {uhrzeit(e.ende)}, {stunden(minuten(e.beginn, e.ende))} Std.
                  </span>
                  <span className="kurz">{e.inhalt}</span>
                </Haken>
              </li>
            ))}
          </ul>
          <p className="summe">{ohne.size === daten.length ? 'Bericht ohne Stunden' : `Summe im Bericht: ${stunden(summe)} Stunden`}</p>
          <Fehler text={aktion.fehler} />
          <div className="knoepfe">
            {!pdf && (
              <button
                className="haupt"
                disabled={aktion.laeuft}
                onClick={() =>
                  aktion.starte(async () => {
                    const datei = await berichtPdf(projekt, daten, { von, bis, ohneStunden: ohne, mitMitarbeiter })
                    setPdf({ datei, url: URL.createObjectURL(datei) })
                  })
                }
              >
                {aktion.laeuft ? 'Erstellt …' : 'PDF erstellen'}
              </button>
            )}
            {pdf && <a className="knopf haupt" href={pdf.url} download={pdf.datei.name}>PDF speichern</a>}
            {pdf && teilbar && (
              <button onClick={() => navigator.share({ files: [pdf.datei] }).catch(() => {})}>PDF teilen</button>
            )}
          </div>
          {pdf && <p className="unter" role="status">Das PDF vom {datumDe(isoDatum())} ist fertig.</p>}
        </>
      )}
    </>
  )
}
