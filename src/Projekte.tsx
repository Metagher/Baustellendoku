import { useState } from 'react'
import {
  ladeEintraege, loescheEintrag, loescheProjekt, speichereEintrag, speichereProjekt,
  type Eintrag, type EintragDaten, type Profil, type Projekt,
} from './api.ts'
import { Dialog, Fehler, Feld, Haken, useAktion, useDaten } from './ui.tsx'
import { datumDe, isoDatum, minuten, stunden, uhrzeit, wochentag } from './zeit.ts'

export function ProjektListe({ projekte, aktiv, neu }: { projekte?: Projekt[]; aktiv?: string; neu: () => void }) {
  const [archiv, setArchiv] = useState(false)
  const liste = projekte?.filter((p) => archiv || !p.archiviert)
  const hatArchiv = projekte?.some((p) => p.archiviert)
  return (
    <>
      <div className="zeile">
        <h2>Projekte</h2>
        <button className="haupt" onClick={neu}>Neues Projekt</button>
      </div>
      {!projekte && <p className="laden">Lädt …</p>}
      {liste?.length === 0 && <p className="leer">Noch kein {hatArchiv ? 'laufendes ' : ''}Projekt vorhanden.</p>}
      <ul className="projekte">
        {liste?.map((p) => (
          <li key={p.id}>
            <a href={`#/projekt/${p.id}`} aria-current={p.id === aktiv ? 'page' : undefined}>
              <strong>{p.name}</strong>
              <small>{[p.archiviert && 'Archiviert', p.kunde, p.adresse].filter(Boolean).join(', ')}</small>
            </a>
          </li>
        ))}
      </ul>
      {hatArchiv && <Haken an={archiv} setze={setArchiv}>Archivierte anzeigen</Haken>}
    </>
  )
}

export function ProjektDialog(p: { projekt?: Projekt; schliessen: () => void; gespeichert: (id: string) => void }) {
  const [name, setName] = useState(p.projekt?.name ?? '')
  const [kunde, setKunde] = useState(p.projekt?.kunde ?? '')
  const [adresse, setAdresse] = useState(p.projekt?.adresse ?? '')
  const [archiviert, setArchiviert] = useState(p.projekt?.archiviert ?? false)
  return (
    <Dialog
      titel={p.projekt ? 'Projekt bearbeiten' : 'Neues Projekt'}
      schliessen={p.schliessen}
      speichern={async () => {
        if (!name.trim()) throw new Error('Bitte einen Projektnamen eingeben.')
        p.gespeichert(await speichereProjekt(p.projekt?.id ?? null, { name: name.trim(), kunde: kunde.trim(), adresse: adresse.trim(), archiviert }))
      }}
    >
      <Feld titel="Projektname"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoFocus /></Feld>
      <Feld titel="Kunde (optional)"><input value={kunde} onChange={(e) => setKunde(e.target.value)} maxLength={200} /></Feld>
      <Feld titel="Adresse (optional)"><input value={adresse} onChange={(e) => setAdresse(e.target.value)} maxLength={300} /></Feld>
      {p.projekt && <Haken an={archiviert} setze={setArchiviert}>Archiviert</Haken>}
    </Dialog>
  )
}

export function ProjektAnsicht({ projekt, ich, geaendert }: { projekt: Projekt; ich: Profil; geaendert: () => void }) {
  const { daten, fehler, neu } = useDaten(projekt.id, () => ladeEintraege(projekt.id))
  const [dialog, setDialog] = useState<Eintrag | 'neu' | 'projekt' | null>(null)
  const aktion = useAktion()
  const zu = () => setDialog(null)
  const summe = daten?.reduce((s, e) => s + minuten(e.beginn, e.ende), 0) ?? 0

  return (
    <>
      <a href="#/" className="zurueck">Alle Projekte</a>
      <h1>{projekt.name}</h1>
      <p className="unter">{[projekt.archiviert && 'Archiviert', projekt.kunde, projekt.adresse].filter(Boolean).join(', ')}</p>
      <div className="knoepfe">
        <button className="haupt" onClick={() => setDialog('neu')}>Neuer Eintrag</button>
        <a className="knopf" href={`#/projekt/${projekt.id}/bericht`}>Bericht erstellen</a>
        <button onClick={() => setDialog('projekt')}>Projekt bearbeiten</button>
        {ich.ist_admin && daten?.length === 0 && (
          <button
            className="gefahr"
            disabled={aktion.laeuft}
            onClick={async () => {
              if (!confirm(`Projekt „${projekt.name}“ löschen?`)) return
              if (await aktion.starte(() => loescheProjekt(projekt.id))) {
                location.hash = '#/'
                geaendert()
              }
            }}
          >
            Projekt löschen
          </button>
        )}
      </div>
      <Fehler text={fehler} erneut={neu} />
      <Fehler text={aktion.fehler} />
      {!daten && !fehler && <p className="laden">Lädt …</p>}
      {daten?.length === 0 && <p className="leer">Noch kein Arbeitsbesuch eingetragen.</p>}
      {!!daten?.length && (
        <p className="summe">{daten.length === 1 ? '1 Eintrag' : `${daten.length} Einträge`}, {stunden(summe)} Stunden</p>
      )}
      <ul className="eintraege">
        {daten?.toReversed().map((e) => (
          <li key={e.id}>
            <div className="wann">
              <strong>{wochentag(e.datum)} {datumDe(e.datum)}</strong>
              <span>{uhrzeit(e.beginn)} bis {uhrzeit(e.ende)}</span>
              <span>{stunden(minuten(e.beginn, e.ende))} Std.</span>
            </div>
            <div className="was">
              <p>{e.inhalt}</p>
              <small>{e.profile.anzeigename}{e.stunden_ausblenden && ' · Stunden im Bericht ausgeblendet'}</small>
            </div>
            {(ich.ist_admin || e.benutzer_id === ich.id) && (
              <div className="tun">
                <button onClick={() => setDialog(e)}>Bearbeiten</button>
                <button
                  className="gefahr"
                  disabled={aktion.laeuft}
                  onClick={async () => {
                    if (confirm(`Eintrag vom ${datumDe(e.datum)} löschen?`) && (await aktion.starte(() => loescheEintrag(e.id)))) neu()
                  }}
                >
                  Löschen
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {dialog === 'projekt' && <ProjektDialog projekt={projekt} schliessen={zu} gespeichert={geaendert} />}
      {dialog && dialog !== 'projekt' && (
        <EintragDialog projektId={projekt.id} eintrag={dialog === 'neu' ? undefined : dialog} schliessen={zu} gespeichert={neu} />
      )}
    </>
  )
}

function EintragDialog(p: { projektId: string; eintrag?: Eintrag; schliessen: () => void; gespeichert: () => void }) {
  const [w, setW] = useState<EintragDaten>(() => ({
    datum: p.eintrag?.datum ?? isoDatum(),
    beginn: p.eintrag ? uhrzeit(p.eintrag.beginn) : '',
    ende: p.eintrag ? uhrzeit(p.eintrag.ende) : '',
    inhalt: p.eintrag?.inhalt ?? '',
    stunden_ausblenden: p.eintrag?.stunden_ausblenden ?? false,
  }))
  const setze = (t: Partial<EintragDaten>) => setW((alt) => ({ ...alt, ...t }))
  const dauer = w.beginn && w.ende ? minuten(w.beginn, w.ende) : 0
  return (
    <Dialog
      titel={p.eintrag ? 'Eintrag bearbeiten' : 'Neuer Eintrag'}
      schliessen={p.schliessen}
      speichern={async () => {
        if (dauer <= 0) throw new Error('Das Ende muss nach dem Beginn liegen. Einsätze über Mitternacht bitte auf zwei Tage aufteilen.')
        if (!w.inhalt.trim()) throw new Error('Bitte den Inhalt des Arbeitsbesuchs eintragen.')
        await speichereEintrag(p.eintrag?.id ?? null, p.projektId, { ...w, inhalt: w.inhalt.trim() })
        p.gespeichert()
      }}
    >
      <Feld titel="Datum"><input type="date" value={w.datum} onChange={(e) => setze({ datum: e.target.value })} required /></Feld>
      <div className="zwei">
        <Feld titel="Beginn"><input type="time" value={w.beginn} onChange={(e) => setze({ beginn: e.target.value })} required /></Feld>
        <Feld titel="Ende"><input type="time" value={w.ende} onChange={(e) => setze({ ende: e.target.value })} required /></Feld>
      </div>
      <p className="dauer">{dauer > 0 ? `${stunden(dauer)} Stunden` : '\u00a0'}</p>
      <Feld titel="Inhalt">
        <textarea rows={6} maxLength={10000} value={w.inhalt} onChange={(e) => setze({ inhalt: e.target.value })} required />
      </Feld>
      <Haken an={w.stunden_ausblenden} setze={(an) => setze({ stunden_ausblenden: an })}>Stunden im Bericht ausblenden</Haken>
    </Dialog>
  )
}
