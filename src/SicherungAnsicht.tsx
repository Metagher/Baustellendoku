import { useState } from 'react'
import { ladeBenutzer, ladeEintraege, ladeProjekte, sicherungEinlesen } from './api.ts'
import { alsStand, blaetter, leseBlaetter, vergleiche, type Blatt, type Stand, type Vergleich } from './sicherung.ts'
import { DateiAusgabe, Fehler, Feld, Haken, useAktion } from './ui.tsx'
import { datumDe, isoDatum, uhrzeit } from './zeit.ts'

async function ladeStand() {
  // Einträge zuerst: So ist jedes Projekt, auf das sie verweisen, danach sicher dabei.
  const eintraege = await ladeEintraege()
  return alsStand(await ladeProjekte(), eintraege)
}

async function exportiere(): Promise<File> {
  const [{ default: writeXlsx }, stand, benutzer] = await Promise.all([
    import('write-excel-file/browser'),
    ladeStand(),
    ladeBenutzer(),
  ])
  const zeit = uhrzeit(new Date().toTimeString())
  const namen = new Map(benutzer.map((b) => [b.benutzername, b.anzeigename]))
  const blob = await writeXlsx(blaetter(stand, namen, `${datumDe(isoDatum())} um ${zeit} Uhr`), { fontFamily: 'Calibri', fontSize: 11 }).toBlob()
  return new File([blob], `Baustellendoku_Sicherung_${isoDatum()}_${zeit.replace(':', '')}.xlsx`, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

async function lese(datei: File): Promise<Stand> {
  const { default: readXlsx } = await import('read-excel-file/browser')
  let inhalt
  try {
    inhalt = (await readXlsx(datei, { trim: false })) as Blatt[]
  } catch (e) {
    console.error(e)
    throw new Error('Die Datei lässt sich nicht lesen. Bitte eine Sicherung im Format .xlsx wählen.')
  }
  return leseBlaetter(inhalt)
}

export function Sicherung({ eingelesen }: { eingelesen: () => void }) {
  const [export_, setExport] = useState<File | null>(null)
  const [auswahl, setAuswahl] = useState<{ stand: Stand; vergleich: ReturnType<typeof vergleiche> } | null>(null)
  const [ueberschreiben, setUeberschreiben] = useState(false)
  const [fertig, setFertig] = useState('')
  const ausgabe = useAktion()
  const eingabe = useAktion()

  const p = auswahl?.vergleich.projekte
  const e = auswahl?.vergleich.eintraege
  const neu = p && e ? p.neu.length + e.neu.length : 0
  const geaendert = p && e ? p.geaendert.length + e.geaendert.length : 0
  const anzahl = neu + (ueberschreiben ? geaendert : 0)

  return (
    <>
      <a href="#/" className="zurueck">Alle Projekte</a>
      <h1>Sicherung</h1>

      <h2>Exportieren</h2>
      <p className="unter">Excel Datei mit allen Projekten und Einträgen. Benutzer und Passwörter sind nicht enthalten.</p>
      <Fehler text={ausgabe.fehler} />
      <div className="knoepfe">
        <button
          className={export_ ? '' : 'haupt'}
          disabled={ausgabe.laeuft}
          onClick={() => {
            setExport(null)
            ausgabe.starte(async () => setExport(await exportiere()))
          }}
        >
          {ausgabe.laeuft ? 'Erstellt …' : export_ ? 'Neu erstellen' : 'Sicherung erstellen'}
        </button>
        {export_ && <DateiAusgabe datei={export_} name="Sicherung" />}
      </div>

      <h2 className="abschnitt">Einlesen</h2>
      <p className="unter">Zuerst siehst du, was sich ändern würde. Einträge und Projekte werden beim Einlesen nie gelöscht.</p>
      <div className="schmal">
        <Feld titel="Sicherungsdatei (.xlsx)">
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={eingabe.laeuft}
            onChange={(ev) => {
              const datei = ev.target.files?.[0]
              // Zurücksetzen, damit dieselbe Datei nach einer Korrektur erneut wählbar ist.
              ev.target.value = ''
              if (!datei) return
              setAuswahl(null)
              setFertig('')
              setUeberschreiben(false)
              eingabe.starte(async () => {
                const stand = await lese(datei)
                setAuswahl({ stand, vergleich: vergleiche(stand, await ladeStand()) })
              })
            }}
          />
        </Feld>
      </div>
      {eingabe.laeuft && <p className="laden">Bitte warten …</p>}
      {auswahl && p && e && (
        <>
          <table className="vergleich">
            <thead>
              <tr><th></th><th>Projekte</th><th>Einträge</th></tr>
            </thead>
            <tbody>
              <tr><th>Fehlen in der App</th><td>{p.neu.length}</td><td>{e.neu.length}</td></tr>
              <tr><th>Weichen ab</th><td>{p.geaendert.length}</td><td>{e.geaendert.length}</td></tr>
              <tr><th>Unverändert</th><td>{p.gleich}</td><td>{e.gleich}</td></tr>
              <tr><th>Nur in der App, bleiben erhalten</th><td>{p.nurInApp}</td><td>{e.nurInApp}</td></tr>
            </tbody>
          </table>
          <Liste titel="Fehlende Datensätze anzeigen" projekte={p} eintraege={e} art="neu" />
          <Liste titel="Abweichende Datensätze anzeigen" projekte={p} eintraege={e} art="geaendert" />
          {geaendert > 0 && (
            <Haken an={ueberschreiben} setze={setUeberschreiben}>
              Abweichende Datensätze auf den Stand der Sicherung zurücksetzen. Spätere Änderungen daran gehen verloren.
            </Haken>
          )}
          {neu + geaendert === 0 && <p className="unter">App und Sicherung stimmen überein, es gibt nichts einzulesen.</p>}
          <div className="knoepfe">
            {neu + geaendert > 0 && (
              <button
                className="haupt"
                disabled={eingabe.laeuft || anzahl === 0}
                onClick={async () => {
                  if (await eingabe.starte(() => sicherungEinlesen(auswahl.stand, ueberschreiben))) {
                    setFertig(`Eingelesen: ${neu} ergänzt, ${ueberschreiben ? geaendert : 0} zurückgesetzt.`)
                    setAuswahl(null)
                    setExport(null)
                    eingelesen()
                  }
                }}
              >
                {anzahl === 1 ? '1 Datensatz einlesen' : `${anzahl} Datensätze einlesen`}
              </button>
            )}
            <button disabled={eingabe.laeuft} onClick={() => setAuswahl(null)}>Abbrechen</button>
          </div>
        </>
      )}
      <Fehler text={eingabe.fehler} />
      {fertig && <p role="status" className="summe">{fertig}</p>}
    </>
  )
}

function Liste(q: { titel: string; projekte: Vergleich; eintraege: Vergleich; art: 'neu' | 'geaendert' }) {
  const zeilen = [...q.projekte[q.art].map((t) => `Projekt ${t}`), ...q.eintraege[q.art].map((t) => `Eintrag ${t}`)]
  if (!zeilen.length) return null
  return (
    <details>
      <summary>{q.titel}</summary>
      <ul>{zeilen.slice(0, 200).map((t, i) => <li key={i}>{t}</li>)}</ul>
      {zeilen.length > 200 && <p className="unter">und {zeilen.length - 200} weitere</p>}
    </details>
  )
}
