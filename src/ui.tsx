import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

const text = (e: unknown) => (e instanceof Error ? e.message : 'Unbekannter Fehler.')

/** Führt eine Aktion aus, sperrt solange die Bedienung und hält die Fehlermeldung. */
export function useAktion() {
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState('')
  const starte = async (f: () => Promise<unknown>) => {
    setLaeuft(true)
    setFehler('')
    try {
      await f()
      return true
    } catch (e) {
      setFehler(text(e))
      return false
    } finally {
      setLaeuft(false)
    }
  }
  return { laeuft, fehler, starte }
}

/** Lädt Daten neu, sobald sich der Schlüssel ändert. Überholte Antworten werden verworfen. */
export function useDaten<T>(schluessel: string, lade: () => Promise<T>) {
  const [stand, setStand] = useState<{ schluessel: string; daten?: T; fehler?: string }>({ schluessel })
  const [lauf, setLauf] = useState(0)
  useEffect(() => {
    let gueltig = true
    lade().then(
      (daten) => gueltig && setStand({ schluessel, daten }),
      (e) => gueltig && setStand((s) => ({ schluessel, daten: s.schluessel === schluessel ? s.daten : undefined, fehler: text(e) })),
    )
    return () => {
      gueltig = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel, lauf])
  const neu = useCallback(() => setLauf((n) => n + 1), [])
  const aktuell = stand.schluessel === schluessel
  return { daten: aktuell ? stand.daten : undefined, fehler: aktuell ? stand.fehler : undefined, neu }
}

export const Fehler = ({ text, erneut }: { text?: string; erneut?: () => void }) =>
  text ? (
    <p className="fehler" role="alert">
      {text} {erneut && <button className="link" onClick={erneut}>Erneut laden</button>}
    </p>
  ) : null

export function Feld({ titel, hinweis, children }: { titel: string; hinweis?: string; children: ReactNode }) {
  return (
    <label className="feld">
      <span>{titel}</span>
      {children}
      {hinweis && <small>{hinweis}</small>}
    </label>
  )
}

export function Haken(p: { an: boolean; setze: (an: boolean) => void; children: ReactNode }) {
  return (
    <label className="haken">
      <input type="checkbox" checked={p.an} onChange={(e) => p.setze(e.target.checked)} />
      <span>{p.children}</span>
    </label>
  )
}

export function Dialog(p: {
  titel: string
  knopf?: string
  speichern: () => Promise<unknown>
  schliessen: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { laeuft, fehler, starte } = useAktion()
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const absenden = async (e: FormEvent) => {
    e.preventDefault()
    if (await starte(p.speichern)) p.schliessen()
  }
  return (
    // Escape schließt nicht, damit begonnene Texte nicht verloren gehen.
    <dialog ref={ref} aria-label={p.titel} onCancel={(e) => e.preventDefault()} onKeyDown={(e) => e.key === 'Escape' && e.preventDefault()}>
      <form onSubmit={absenden}>
        <h2>{p.titel}</h2>
        {p.children}
        <Fehler text={fehler} />
        <div className="knoepfe">
          <button className="haupt" disabled={laeuft}>{laeuft ? 'Speichert …' : (p.knopf ?? 'Speichern')}</button>
          <button type="button" onClick={p.schliessen} disabled={laeuft}>Abbrechen</button>
        </div>
      </form>
    </dialog>
  )
}

/** Speichern und, wo das Gerät es anbietet, Teilen einer fertigen Datei. */
export function DateiAusgabe({ datei, name }: { datei: File; name: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const u = URL.createObjectURL(datei)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [datei])
  return (
    <>
      {url && <a className="knopf haupt" href={url} download={datei.name}>{name} speichern</a>}
      {navigator.canShare?.({ files: [datei] }) && (
        <button onClick={() => navigator.share({ files: [datei] }).catch(() => {})}>{name} teilen</button>
      )}
    </>
  )
}
