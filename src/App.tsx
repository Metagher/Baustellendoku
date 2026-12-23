import { useEffect, useState } from 'react'
import { abmelden, anmelden, db, ladeProfil, ladeProjekte, type Profil } from './api.ts'
import { Benutzer, Konto } from './Benutzer.tsx'
import { Bericht } from './BerichtAnsicht.tsx'
import { ProjektAnsicht, ProjektDialog, ProjektListe } from './Projekte.tsx'
import logo from './logo.png'
import { Sicherung } from './SicherungAnsicht.tsx'
import { Fehler, Feld, useAktion, useDaten } from './ui.tsx'

function useRoute() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => {
      setHash(location.hash)
      scrollTo(0, 0)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return hash.replace(/^#\/?/, '').split('/')
}

export function App() {
  const [nutzerId, setNutzerId] = useState<string | null>()
  const [hinweis, setHinweis] = useState('')
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_, sitzung) => setNutzerId(sitzung?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  if (nutzerId === undefined) return <p className="laden">Lädt …</p>
  if (nutzerId === null) return <Login hinweis={hinweis} />
  return (
    <Angemeldet
      key={nutzerId}
      id={nutzerId}
      gesperrt={() => {
        setHinweis('Dieses Konto ist nicht freigeschaltet.')
        abmelden()
      }}
    />
  )
}

function Login({ hinweis }: { hinweis: string }) {
  const [name, setName] = useState('')
  const [passwort, setPasswort] = useState('')
  const { laeuft, fehler, starte } = useAktion()
  return (
    <main className="login">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          starte(() => anmelden(name, passwort))
        }}
      >
        <img src={logo} alt="VC Haus &amp; Garten Design" width={554} height={296} />
        <h1>Baustellendoku</h1>
        <Feld titel="Benutzer">
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
        </Feld>
        <Feld titel="Passwort">
          <input type="password" value={passwort} onChange={(e) => setPasswort(e.target.value)} autoComplete="current-password" required />
        </Feld>
        <Fehler text={fehler || hinweis} />
        <button className="haupt" disabled={laeuft}>{laeuft ? 'Meldet an …' : 'Anmelden'}</button>
      </form>
    </main>
  )
}

function Angemeldet({ id, gesperrt }: { id: string; gesperrt: () => void }) {
  const profil = useDaten<Profil | null>(id, () => ladeProfil(id))
  const ungueltig = profil.daten === null
  useEffect(() => {
    if (ungueltig) gesperrt()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ungueltig])
  if (profil.daten) return <Rahmen ich={profil.daten} />
  if (profil.fehler)
    return (
      <main className="login">
        <div>
          <Fehler text={profil.fehler} erneut={profil.neu} />
          <button onClick={abmelden}>Abmelden</button>
        </div>
      </main>
    )
  return <p className="laden">Lädt …</p>
}

function Rahmen({ ich }: { ich: Profil }) {
  const [bereich, projektId, unter] = useRoute()
  const projekte = useDaten('projekte', ladeProjekte)
  const [neu, setNeu] = useState(false)
  const projekt = bereich === 'projekt' ? projekte.daten?.find((p) => p.id === projektId) : undefined

  let inhalt
  if (bereich === 'benutzer' && ich.ist_admin) inhalt = <Benutzer ich={ich} />
  else if (bereich === 'sicherung' && ich.ist_admin) inhalt = <Sicherung eingelesen={projekte.neu} />
  else if (bereich === 'konto') inhalt = <Konto ich={ich} />
  else if (projekt && unter === 'bericht') inhalt = <Bericht key={projekt.id} projekt={projekt} />
  else if (projekt) inhalt = <ProjektAnsicht key={projekt.id} projekt={projekt} ich={ich} geaendert={projekte.neu} />
  else if (bereich === 'projekt' && projekte.daten) inhalt = <p className="leer">Dieses Projekt gibt es nicht mehr.</p>
  else if (bereich === 'projekt') inhalt = <p className="laden">Lädt …</p>
  else inhalt = <p className="leer">Projekt in der Liste auswählen.</p>

  return (
    <>
      <header className="kopf">
        <a href="#/" className="marke" aria-label="Baustellendoku, Startseite">
          <img src={logo} alt="" width={554} height={296} />
          <span>Baustellendoku</span>
        </a>
        <nav>
          {ich.ist_admin && <a href="#/benutzer" aria-current={bereich === 'benutzer' ? 'page' : undefined}>Benutzer</a>}
          {ich.ist_admin && <a href="#/sicherung" aria-current={bereich === 'sicherung' ? 'page' : undefined}>Sicherung</a>}
          <a href="#/konto" aria-current={bereich === 'konto' ? 'page' : undefined}>Konto</a>
        </nav>
      </header>
      <div className={bereich ? 'spalten detail' : 'spalten'}>
        <aside>
          <Fehler text={projekte.fehler} erneut={projekte.neu} />
          <ProjektListe projekte={projekte.daten} aktiv={projektId} neu={() => setNeu(true)} />
        </aside>
        <main>{inhalt}</main>
      </div>
      {neu && (
        <ProjektDialog
          schliessen={() => setNeu(false)}
          gespeichert={(id) => {
            projekte.neu()
            location.hash = `#/projekt/${id}`
          }}
        />
      )}
    </>
  )
}
