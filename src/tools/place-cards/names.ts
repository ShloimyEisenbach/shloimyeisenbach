export interface Guest { name: string; second: string; table: string }
export const HEB = /[֐-׿]/

/**
 * One guest on each line: "Name, table", or two columns pasted from a spreadsheet. "Name / שם" puts two names on one card.
 * A comma only starts a table when something short follows it, so "Klein, Moshe and family" stays a name.
 */
export function parseGuests(text: string): Guest[] {
  return text.split(/\r?\n/).map((raw) => {
    const line = raw.trim(); if (!line) return null
    const cells = line.split('\t').map((x) => x.trim())
    let name = cells[0], table = cells.slice(1).find(Boolean) ?? ''
    if (cells.length === 1) {
      const m = /^(.+?)\s*[,،]\s*((?:table|tbl|שולחן|טיש)?\s*#?\s*(?:\d{1,3}[a-z]?|[א-ת]{1,2}[׳']?|[a-z]))$/i.exec(line)
      if (m) { name = m[1]; table = m[2] }
    }
    table = table.replace(/^(?:table|tbl|שולחן|טיש)\s*#?\s*/i, '').replace(/^#\s*/, '').trim()
    const [a, ...b] = name.split(/\s+[/|]\s+/)
    return a ? { name: a, second: b.join(' ').trim(), table } : null
  }).filter((g): g is Guest => g !== null)
}

/** "1-12, Family, 14" becomes every sign that needs printing. */
export function parseTables(text: string): string[] {
  const out: string[] = []
  for (const x of text.split(/[\n,]+/).map((v) => v.trim()).filter(Boolean)) {
    const m = /^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(x)
    if (m && +m[2] >= +m[1]) for (let i = +m[1]; i <= Math.min(+m[2], +m[1] + 199); i++) out.push(String(i))
    else out.push(x)
  }
  return [...new Set(out)].slice(0, 200)
}

/** The tables people sit at, in order. */
export const tablesOf = (guests: Guest[]) => [...new Set(guests.map((g) => g.table).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he', { numeric: true }))

/** A long name breaks into two even lines, so it can stay big. */
export function twoLines(s: string, limit = 15): string[] {
  const w = s.split(/\s+/)
  if (s.length <= limit || w.length < 2) return [s]
  let best = 1, gap = Infinity
  for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < gap) { gap = d; best = i } }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')]
}
