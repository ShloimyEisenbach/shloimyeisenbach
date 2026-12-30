import { describe, expect, it } from 'vitest'
import { parseGuests, parseTables, tablesOf, twoLines } from '../src/tools/place-cards/names'

describe('place cards', () => {
  it('reads names and tables in the ways people write them', () => {
    expect(parseGuests('Moshe Klein, 4\n\nמשה קליין, 12\nSara Gold\tTable 7\nLeah Weiss, table 3\nHead, א׳\nKlein, Moshe\nNo Table')).toEqual([
      { name: 'Moshe Klein', second: '', table: '4' }, { name: 'משה קליין', second: '', table: '12' }, { name: 'Sara Gold', second: '', table: '7' },
      { name: 'Leah Weiss', second: '', table: '3' }, { name: 'Head', second: '', table: 'א׳' }, { name: 'Klein, Moshe', second: '', table: '' }, { name: 'No Table', second: '', table: '' },
    ])
  })
  it('puts a name in two languages on one card', () => { expect(parseGuests('Moshe Klein / משה קליין, 4')[0]).toEqual({ name: 'Moshe Klein', second: 'משה קליין', table: '4' }) })
  it('lists the tables in counting order', () => { expect(tablesOf(parseGuests('a b, 10\nc d, 2\ne f, 10\ng h'))).toEqual(['2', '10']) })
  it('spells out ranges of table signs', () => { expect(parseTables('1-4, Family, 6\n6')).toEqual(['1', '2', '3', '4', 'Family', '6']); expect(parseTables('1-999')).toHaveLength(200) })
  it('breaks long names evenly', () => { expect(twoLines('Moshe Klein')).toEqual(['Moshe Klein']); expect(twoLines('Mr. and Mrs. Avrohom Rosenberg')).toEqual(['Mr. and Mrs.', 'Avrohom Rosenberg']) })
})
