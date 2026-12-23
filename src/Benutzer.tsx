import { useState } from 'react'
import { abmelden, benutzerAktion, eigenesPasswort, ladeBenutzer, type Profil } from './api.ts'
import { Dialog, Fehler, Feld, Haken, useAktion, useDaten } from './ui.tsx'

export function Benutzer({ ich }: { ich: Profil }) {
  const { daten, fehler, neu } = useDaten('benutzer', ladeBenutzer)
  const [dialog, setDialog] = useState<Profil | 'neu' | null>(null)
  const aktion = useAktion()
  const status = async (b: Profil, t: Partial<Profil>) => {
    if (await aktion.starte(() => benutzerAktion({ aktion: 'status', id: b.id, aktiv: b.aktiv, ist_admin: b.ist_admin, ...t }))) neu()
  }
  return (
    <>
      <a href="#/" className="zurueck">Alle Projekte</a>
      <div className="zeile">
        <h1>Benutzer</h1>
        <button className="haupt" onClick={() => setDialog('neu')}>Neuer Benutzer</button>
      </div>
      <Fehler text={fehler} erneut={neu} />
      <Fehler text={aktion.fehler} />
      <ul className="benutzer">
        {daten?.map((b) => (
          <li key={b.id}>
            <div>
              <strong>{b.anzeigename}</strong>
              <small>{b.benutzername}{b.ist_admin && ', Administrator'}{!b.aktiv && ', gesperrt'}</small>
            </div>
            {b.id === ich.id ? (
              <a className="knopf" href="#/konto">Eigenes Konto</a>
            ) : (
              <div className="knoepfe">
                <button onClick={() => setDialog(b)}>Neues Passwort</button>
                <button disabled={aktion.laeuft} onClick={() => status(b, { ist_admin: !b.ist_admin })}>
                  {b.ist_admin ? 'Adminrecht entziehen' : 'Zum Admin machen'}
                </button>
                <button
                  className={b.aktiv ? 'gefahr' : ''}
                  disabled={aktion.laeuft}
                  onClick={() => (!b.aktiv || confirm(`${b.anzeigename} sperren?`)) && status(b, { aktiv: !b.aktiv })}
                >
                  {b.aktiv ? 'Sperren' : 'Freigeben'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {dialog === 'neu' && <NeuerBenutzer schliessen={() => setDialog(null)} gespeichert={neu} />}
      {dialog && dialog !== 'neu' && <NeuesPasswort benutzer={dialog} schliessen={() => setDialog(null)} />}
    </>
  )
}

const PasswortFeld = (p: { titel: string; wert: string; setze: (w: string) => void; verdeckt?: boolean }) => (
  <Feld titel={p.titel} hinweis="Mindestens 6 Zeichen">
    <input type={p.verdeckt ? 'password' : 'text'} value={p.wert} onChange={(e) => p.setze(e.target.value)} minLength={6} maxLength={72}
      required autoComplete={p.verdeckt ? 'new-password' : 'off'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
  </Feld>
)

function NeuerBenutzer({ schliessen, gespeichert }: { schliessen: () => void; gespeichert: () => void }) {
  const [benutzername, setBenutzername] = useState('')
  const [anzeigename, setAnzeigename] = useState('')
  const [passwort, setPasswort] = useState('')
  const [admin, setAdmin] = useState(false)
  return (
    <Dialog
      titel="Neuer Benutzer"
      knopf="Benutzer anlegen"
      schliessen={schliessen}
      speichern={async () => {
        await benutzerAktion({ aktion: 'anlegen', benutzername, anzeigename, passwort, ist_admin: admin })
        gespeichert()
      }}
    >
      <Feld titel="Benutzername" hinweis="Für die Anmeldung, ohne Leerzeichen und Umlaute">
        <input value={benutzername} onChange={(e) => setBenutzername(e.target.value)} maxLength={30} required autoFocus autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      </Feld>
      <Feld titel="Name" hinweis="So erscheint die Person an Einträgen und im Bericht">
        <input value={anzeigename} onChange={(e) => setAnzeigename(e.target.value)} maxLength={80} autoComplete="off" />
      </Feld>
      <PasswortFeld titel="Passwort" wert={passwort} setze={setPasswort} />
      <Haken an={admin} setze={setAdmin}>Administrator (darf Benutzer verwalten und alle Einträge ändern)</Haken>
    </Dialog>
  )
}

function NeuesPasswort({ benutzer, schliessen }: { benutzer: Profil; schliessen: () => void }) {
  const [passwort, setPasswort] = useState('')
  return (
    <Dialog titel={`Neues Passwort für ${benutzer.anzeigename}`} schliessen={schliessen} speichern={() => benutzerAktion({ aktion: 'passwort', id: benutzer.id, passwort })}>
      <PasswortFeld titel="Neues Passwort" wert={passwort} setze={setPasswort} />
    </Dialog>
  )
}

export function Konto({ ich }: { ich: Profil }) {
  const [passwort, setPasswort] = useState('')
  const [fertig, setFertig] = useState(false)
  const { laeuft, fehler, starte } = useAktion()
  return (
    <>
      <a href="#/" className="zurueck">Alle Projekte</a>
      <h1>Konto</h1>
      <p className="unter">Angemeldet als {ich.anzeigename} ({ich.benutzername})</p>
      <button onClick={abmelden}>Abmelden</button>
      <form
        className="schmal"
        onSubmit={async (e) => {
          e.preventDefault()
          setFertig(false)
          if (await starte(() => eigenesPasswort(passwort))) {
            setPasswort('')
            setFertig(true)
          }
        }}
      >
        <h2>Passwort ändern</h2>
        <PasswortFeld titel="Neues Passwort" wert={passwort} setze={setPasswort} verdeckt />
        <Fehler text={fehler} />
        {fertig && <p role="status">Das Passwort ist geändert.</p>}
        <button className="haupt" disabled={laeuft}>Passwort ändern</button>
      </form>
    </>
  )
}
