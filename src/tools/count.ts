import { TOOL_SLUGS } from './slugs'

/** How many tools are published right now. Every tool count on the site comes from here. */
export function publishedToolCount(configs: { slug: string; enabled: boolean }[] | null | undefined) {
  const off = new Set((configs ?? []).filter((t) => t.enabled === false).map((t) => t.slug))
  return TOOL_SLUGS.filter((s) => !off.has(s)).length
}

/** Writes the real count into a text: `{tools}`, and the older fixed wording ("Twenty-plus free tools"). */
export function withToolCount<T extends string | null | undefined>(text: T, count: number): T {
  if (!text) return text
  return text.replace(/\{tools\}/g, String(count)).replace(/\b(twenty[- ]plus|over twenty|more than twenty|20\s?\+|20 plus)(?=\s+(free\s+)?(online\s+)?tools)/gi, String(count)) as T
}
