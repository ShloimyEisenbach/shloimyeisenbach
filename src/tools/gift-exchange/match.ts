import { randInt } from '@/lib/utils'

/** Random assignment where nobody gets themselves or an excluded person. Returns null if impossible. */
export function matchGivers(people: string[], exclude: [string, string][]): Record<string, string> | null {
  const banned = new Set(exclude.flatMap(([a, b]) => [`${a}→${b}`, `${b}→${a}`]))
  const ok = (g: string, r: string) => g !== r && !banned.has(`${g}→${r}`)
  for (let attempt = 0; attempt < 200; attempt++) {
    const order = [...people].sort(() => randInt(3) - 1)
    const used = new Set<string>(), res: Record<string, string> = {}
    const go = (i: number): boolean => {
      if (i === order.length) return true
      const g = order[i]
      const cands = people.filter((r) => !used.has(r) && ok(g, r))
      for (let j = cands.length - 1; j > 0; j--) { const k = randInt(j + 1); [cands[j], cands[k]] = [cands[k], cands[j]] }
      for (const r of cands) { used.add(r); res[g] = r; if (go(i + 1)) return true; used.delete(r) }
      return false
    }
    if (go(0)) return res
  }
  return null
}
