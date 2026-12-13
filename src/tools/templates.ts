import { useSite } from '@/lib/site'

/** Tools that accept admin-defined templates (a JSON object merged over their default settings). */
export const TEMPLATE_TOOLS = ['countdown', 'invitation', 'greeting-card', 'certificate', 'party-game', 'business-card'] as const

export function useToolTemplates<T>(slug: string): { name: string; config: Partial<T> }[] {
  const { bundle } = useSite()
  return bundle.templates.filter((t) => t.tool_slug === slug && t.enabled).map((t) => ({ name: t.name, config: t.config as Partial<T> }))
}
