import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces'
import type { Eintrag, Projekt } from './api.ts'
import logo from './logo-bericht.png?inline'
import { datumDe, isoDatum, minuten, stunden, uhrzeit, wochentag } from './zeit.ts'

export type BerichtOptionen = { von: string; bis: string; ohneStunden: Set<string>; mitMitarbeiter: boolean }

/**
 * Reine Aufstellung ohne Unterschriftsfeld. Bei ausgeblendeten Stunden entfallen auch
 * Beginn und Ende, da sich die Dauer sonst ausrechnen ließe.
 */
export function berichtDefinition(p: Projekt, eintraege: Eintrag[], o: BerichtOptionen): TDocumentDefinitions {
  const mitStunden = eintraege.filter((e) => !o.ohneStunden.has(e.id))
  const zeigeStunden = mitStunden.length > 0
  const summe = mitStunden.reduce((s, e) => s + minuten(e.beginn, e.ende), 0)

  const kopf = ['Datum', ...(zeigeStunden ? ['Zeit'] : []), 'Inhalt', ...(o.mitMitarbeiter ? ['Mitarbeiter'] : [])]
  const breiten: (string | number)[] = [68, ...(zeigeStunden ? [68] : []), '*', ...(o.mitMitarbeiter ? [80] : [])]
  const zeilen: TableCell[][] = [kopf.map((text) => ({ text, style: 'kopf' }))]
  if (zeigeStunden) {
    zeilen[0].push({ text: 'Stunden', style: 'kopf', alignment: 'right' })
    breiten.push(44)
  }
  for (const e of eintraege) {
    const sichtbar = !o.ohneStunden.has(e.id)
    const z: TableCell[] = [`${wochentag(e.datum)} ${datumDe(e.datum)}`]
    if (zeigeStunden) z.push(sichtbar ? `${uhrzeit(e.beginn)} – ${uhrzeit(e.ende)}` : '')
    z.push(e.inhalt)
    if (o.mitMitarbeiter) z.push(e.profile.anzeigename)
    if (zeigeStunden) z.push({ text: sichtbar ? stunden(minuten(e.beginn, e.ende)) : '', alignment: 'right' })
    zeilen.push(z)
  }

  const angaben: Content[] = []
  const angabe = (titel: string, wert: string) =>
    wert && angaben.push({ columns: [{ text: titel, width: 68, color: '#63665f' }, { text: wert, width: '*' }], margin: [0, 0, 0, 3] })
  angabe('Kunde', p.kunde)
  angabe('Adresse', p.adresse)
  angabe('Zeitraum', `${datumDe(o.von)} bis ${datumDe(o.bis)}`)

  return {
    pageSize: 'A4',
    pageMargins: [48, 48, 48, 54],
    info: { title: `Arbeitsbericht ${p.name}` },
    defaultStyle: { fontSize: 10, lineHeight: 1.15, color: '#2b2c2e' },
    styles: { kopf: { bold: true, fontSize: 9, color: '#63665f' } },
    content: [
      {
        columns: [
          [
            { text: 'Arbeitsbericht', fontSize: 10, color: '#63665f' },
            { text: p.name, fontSize: 19, bold: true, margin: [0, 2, 0, 0] },
          ],
          { image: logo, width: 110 },
        ],
        columnGap: 20,
        margin: [0, 0, 0, 12],
      },
      ...angaben,
      {
        margin: [0, 14, 0, 0],
        table: { headerRows: 1, widths: breiten, body: zeilen },
        layout: {
          hLineWidth: (i) => (i === 0 ? 0 : i === 1 ? 1.5 : 0.5),
          vLineWidth: () => 0,
          hLineColor: (i) => (i === 1 ? '#75c400' : '#d8dbd4'),
          paddingLeft: (i) => (i === 0 ? 0 : 6),
          paddingRight: (i, n) => (i === (n.table.widths?.length ?? 0) - 1 ? 0 : 6),
          paddingTop: () => 6,
          paddingBottom: () => 6,
        },
      },
      ...(zeigeStunden
        ? [{ text: `Summe Stunden: ${stunden(summe)}`, bold: true, alignment: 'right' as const, margin: [0, 10, 0, 0] as [number, number, number, number] }]
        : []),
    ],
    footer: (seite, seiten) => ({
      margin: [48, 16, 48, 0],
      fontSize: 8,
      color: '#63665f',
      columns: [`Erstellt am ${datumDe(isoDatum())}`, { text: `Seite ${seite} von ${seiten}`, alignment: 'right' }],
    }),
  }
}

export async function berichtPdf(p: Projekt, eintraege: Eintrag[], o: BerichtOptionen): Promise<File> {
  // Erst bei Bedarf laden, die Bibliothek samt Schriften ist groß.
  const [{ default: pdfMake }, { default: schriften }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ])
  pdfMake.addVirtualFileSystem(schriften)
  const blob = await pdfMake.createPdf(berichtDefinition(p, eintraege, o)).getBlob()
  // Nur ASCII, da manche Browser Dateinamen mit Umlauten verwerfen.
  const umlaute: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' }
  const name = p.name.normalize('NFC').replace(/[äöüÄÖÜß]/g, (z) => umlaute[z]).replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Projekt'
  return new File([blob], `Arbeitsbericht_${name}_${o.von}_bis_${o.bis}.pdf`, { type: 'application/pdf' })
}
