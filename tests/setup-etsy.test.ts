import { expect, it } from 'vitest'

const files = import.meta.glob<string>('../supabase/{setup_etsy,migrations/*}.sql', { query: '?raw', import: 'default', eager: true })

it('the one Etsy script holds the current text of every migration after 0018 (else run scripts/combine-etsy-sql.sh)', () => {
  const all = files['../supabase/setup_etsy.sql'], names = Object.keys(files).filter((f) => /migrations\/(0019|002[0-5])_/.test(f)).sort()
  expect(names).toHaveLength(7)
  let at = 0
  for (const f of names) { const next = all.indexOf(files[f], at); expect(next, f).toBeGreaterThan(at); at = next }
})
