import assert from 'node:assert/strict'
import test from 'node:test'
import { datumDe, isoDatum, minuten, monat, stunden, wochentag } from './zeit.ts'

test('Stunden aus Beginn und Ende', () => {
  assert.equal(minuten('07:30:00', '12:00'), 270)
  assert.equal(stunden(270), '4,50')
  assert.equal(stunden(20), '0,33')
})
test('Datum', () => {
  assert.equal(datumDe('2026-12-03'), '03.12.2026')
  assert.equal(wochentag('2026-12-23'), 'Mi')
  assert.equal(isoDatum(new Date(2026, 0, 5, 0, 10)), '2026-01-05')
})
test('Monatsgrenzen über den Jahreswechsel', () => {
  assert.deepEqual(monat(-1, new Date(2027, 0, 31)), { von: '2026-12-01', bis: '2026-12-31' })
  assert.deepEqual(monat(0, new Date(2028, 1, 10)), { von: '2028-02-01', bis: '2028-02-29' })
})
