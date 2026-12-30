import { describe, expect, it } from 'vitest'
import { DEFAULT_HOME, mergeHome, pick } from '@/lib/home'
import { buildIndex, distance, normalize, searchIndex, siteDocs } from '@/lib/search'
import { seedBundle } from '@/lib/seed'
import { STARTER_CATEGORIES, STARTER_TEMPLATES } from '@/simcha/starters'
import { publishedToolCount, withToolCount } from '@/tools/count'
import { TOOL_SLUGS } from '@/tools/slugs'
import type { SiteBundle } from '@/lib/types'

const simcha = { categories: STARTER_CATEGORIES, templates: STARTER_TEMPLATES }
const index = buildIndex(siteDocs(seedBundle, simcha))
const first = (q: string) => searchIndex(index, q)[0]?.path

describe('site search', () => {
  it.each([
    ['Wedding countdown', '/tools/countdown'], ['Make a bill', '/tools/invoice'], ['Random winner', '/tools/wheel'], ['Make a barcode', '/tools/qr'],
    ['Bris invitation', '/simcha?c=bris'], ['I need to pick a random winner', '/tools/wheel'], ['when is shabbos', '/tools/shabbos'], ['resize a picture', '/tools/image-studio'],
    ['combine pdf files', '/tools/pdf-studio'], ['send a message', '/contact'], ['who is shloimy', '/about'], ['planets', '/universe'], ['baby girl announcement', '/simcha?c=baby-girl'],
  ])('understands “%s”', (q, path) => expect(first(q)).toBe(path))
  it.each([['invoise', '/tools/invoice'], ['cuontdown', '/tools/countdown'], ['certifcate', '/tools/certificate'], ['teleprmpter', '/tools/teleprompter'], ['weding countdwn', '/tools/countdown']])('forgives the typo “%s”', (q, path) => expect(first(q)).toBe(path))
  it.each([['הזמנה לחתונה', '/simcha?c=wedding'], ['הזמנה לברית', '/simcha?c=bris'], ['חשבונית', '/tools/invoice'], ['ברקוד', '/tools/qr'], ['הגרלה', '/tools/wheel'], ['ספירה לאחור', '/tools/countdown'], ['צור קשר', '/contact']])('finds Hebrew “%s”', (q, path) => expect(first(q)).toBe(path))
  it.each([['וויפיל טעג', '/tools/countdown'], ['איינלאדונג', '/tools/invitation'], ['געבורטסטאג איינלאדונג', '/simcha?c=birthday'], ['רעכענונג', '/tools/invoice'], ['ליכט צינדן', '/tools/shabbos'], ['אויפרוף', '/simcha?c=bavarfen']])('finds Yiddish “%s”', (q, path) => expect(first(q)).toBe(path))
  it('ignores nikud, final letters and Yiddish double letters', () => {
    expect(normalize('חֲתוּנָה')).toBe('חתונה')
    expect(normalize('װאָך')).toBe(normalize('וואך'))
  })
  it('counts a swap of two letters as one typo', () => { expect(distance('cuont', 'count', 2)).toBe(1) })
  it('gives nothing for nonsense, and nothing for an empty box', () => { expect(searchIndex(index, 'zzqxv')).toEqual([]); expect(searchIndex(index, '  ')).toEqual([]) })
  it('never shows a tool that is switched off, and includes words added in the admin', () => {
    const b = { ...seedBundle, tools: [{ slug: 'wheel', enabled: false }], settings: { ...seedBundle.settings, home: { search: { ...DEFAULT_HOME.search, words: [{ path: '/tools/qr', words: 'pixel square' }] } } } } as unknown as SiteBundle
    const i = buildIndex(siteDocs(b, simcha))
    expect(searchIndex(i, 'spinning wheel').some((d) => d.path === '/tools/wheel')).toBe(false)
    expect(searchIndex(i, 'pixel square')[0].path).toBe('/tools/qr')
  })
})

describe('tool counts', () => {
  it('come from the published tools', () => {
    expect(publishedToolCount([])).toBe(TOOL_SLUGS.length)
    expect(publishedToolCount([{ slug: 'wheel', enabled: false }, { slug: 'gone', enabled: false }])).toBe(TOOL_SLUGS.length - 1)
  })
  it('replace fixed wording', () => {
    expect(withToolCount('Twenty-plus free tools for celebrations', 12)).toBe('12 free tools for celebrations')
    expect(withToolCount('{tools} free tools', 12)).toBe('12 free tools')
    expect(withToolCount('20+ people came', 12)).toBe('20+ people came')
  })
})

describe('homepage settings', () => {
  it('uses the defaults when nothing is saved', () => { expect(mergeHome(undefined)).toEqual(DEFAULT_HOME) })
  it('keeps the saved order, drops unknown sections and adds missing ones', () => {
    const h = mergeHome({ sections: [{ key: 'contact', enabled: false, title: 'Hi', subtitle: '' }, { key: 'nope' as never, enabled: true, title: '', subtitle: '' }] })
    expect(h.sections[0]).toMatchObject({ key: 'contact', enabled: false, title: 'Hi' })
    expect(h.sections).toHaveLength(DEFAULT_HOME.sections.length)
  })
  it('falls back when a chosen item no longer exists', () => {
    const all = [{ slug: 'a' }, { slug: 'b' }]
    expect(pick(['b', 'x'], all, all)).toEqual([{ slug: 'b' }])
    expect(pick(['x'], all, all)).toEqual(all)
  })
})
