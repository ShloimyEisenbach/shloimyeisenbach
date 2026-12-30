import { useMemo } from 'react'
import { useSite } from './site'
import type { SiteSettings } from './types'

/**
 * Everything on Admin → Homepage & menu: the hero, the three destinations, the homepage layout, the menus
 * and the search words. Stored in site settings under `home`, so it needs no database change.
 */
export interface LinkButton { label: string; url: string }
export interface MenuItem { label: string; path: string; enabled: boolean }
export type DestinationKey = 'tools' | 'simcha' | 'work'
export interface Destination { key: DestinationKey; title: string; text: string; button: string; url: string; /** Replaces the live preview when set */ image: string | null; enabled: boolean }

/** The main homepage, then the older scroll scenes: still available, switched off unless the admin turns one on. */
export const MAIN_SECTIONS = ['hero', 'destinations', 'tools', 'work', 'about', 'contact'] as const
export const EXTRA_SECTIONS = ['intro', 'projects', 'laptop', 'toolbox', 'creative', 'universe', 'timeline', 'now', 'articles'] as const
export type SectionKey = (typeof MAIN_SECTIONS)[number] | (typeof EXTRA_SECTIONS)[number]
export interface LayoutSection { key: SectionKey; enabled: boolean; title: string; subtitle: string }

export interface HomeConfig {
  hero: { /** What stands behind the opening: the sticky-note story (with the destinations and About inside it) or the silver S */ scene: 'mind' | 'sculpture'; headline: string; subtitle: string; description: string; primary: LinkButton; secondary: LinkButton }
  destinations: Destination[]
  sections: LayoutSection[]
  /** Slugs, in order. Empty = whatever is marked Featured. */
  featured_tools: string[]
  featured_projects: string[]
  featured_work: string[]
  nav: MenuItem[]
  footer: MenuItem[]
  search: { placeholder: string; popular: string[]; /** Extra words that lead to a page */ words: { path: string; words: string }[] }
}

export const DEFAULT_HOME: HomeConfig = {
  hero: {
    scene: 'mind',
    headline: 'Shloimy Eisenbach',
    subtitle: 'Entrepreneur. Creator. Problem Solver.',
    description: 'I build businesses, automate the busywork, market ideas with videos, ads and posters, and make free tools for everyday life.',
    primary: { label: 'Explore Free Tools', url: '/tools' },
    secondary: { label: 'View My Work', url: '/studio' },
  },
  destinations: [
    { key: 'tools', title: 'Free Tools', text: 'Useful tools for everyday life, business and celebrations.', button: 'Explore Tools', url: '/tools', image: null, enabled: true },
    { key: 'simcha', title: 'Simcha Studio', text: 'Create beautiful personalized invitations in English, Hebrew and Yiddish.', button: 'Create an Invitation', url: '/simcha', image: null, enabled: true },
    { key: 'work', title: 'Creative Work', text: 'Videos, ads, posters, and ideas for marketing and automating a business.', button: 'View My Work', url: '/studio', image: null, enabled: true },
  ],
  sections: [
    { key: 'hero', enabled: true, title: '', subtitle: '' },
    { key: 'destinations', enabled: true, title: '', subtitle: '' },
    { key: 'tools', enabled: true, title: 'Start with a favorite', subtitle: '{tools} free tools. Open one and use it, no account needed.' },
    { key: 'work', enabled: true, title: 'Selected work', subtitle: '' },
    { key: 'about', enabled: true, title: 'About me', subtitle: '' },
    { key: 'contact', enabled: true, title: 'Let’s build something.', subtitle: '' },
    ...EXTRA_SECTIONS.map((key) => ({ key, enabled: false, title: '', subtitle: '' })),
  ],
  featured_tools: [],
  featured_projects: [],
  featured_work: [],
  nav: [
    { label: 'Free Tools', path: '/tools', enabled: true },
    { label: 'Simcha Studio', path: '/simcha', enabled: true },
    { label: 'Creative Work', path: '/studio', enabled: true },
    { label: 'About Me', path: '/about', enabled: true },
    { label: 'Contact', path: '/contact', enabled: true },
  ],
  footer: [
    { label: 'Projects', path: '/projects', enabled: true },
    { label: 'Ideas', path: '/ideas', enabled: true },
    { label: 'Experimental Lab', path: '/lab', enabled: true },
    { label: 'Timeline', path: '/timeline', enabled: true },
    { label: 'Right Now', path: '/now', enabled: true },
    { label: 'What’s New', path: '/new', enabled: true },
    { label: 'Universe', path: '/universe', enabled: true },
    { label: 'Write in Light', path: '/light', enabled: true },
  ],
  search: { placeholder: 'What would you like to do today?', popular: ['Wedding countdown', 'Make a bill', 'Bris invitation', 'Random winner', 'QR code'], words: [] },
}

const list = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback)

/** Saved settings over the defaults. Sections and destinations added later show up in their default place. */
export function mergeHome(h?: Partial<HomeConfig> | null): HomeConfig {
  const d = DEFAULT_HOME
  if (!h) return d
  const byKey = <T extends { key: string }>(saved: T[], defaults: T[]) => {
    const known = new Map(defaults.map((x) => [x.key, x]))
    const kept = saved.filter((x, i) => known.has(x.key) && saved.findIndex((y) => y.key === x.key) === i).map((x) => ({ ...known.get(x.key)!, ...x }))
    return [...kept, ...defaults.filter((x) => !kept.some((k) => k.key === x.key))]
  }
  return {
    hero: { ...d.hero, ...h.hero, primary: { ...d.hero.primary, ...h.hero?.primary }, secondary: { ...d.hero.secondary, ...h.hero?.secondary } },
    destinations: byKey(list(h.destinations, []), d.destinations),
    sections: byKey(list(h.sections, []), d.sections),
    featured_tools: list(h.featured_tools, []),
    featured_projects: list(h.featured_projects, []),
    featured_work: list(h.featured_work, []),
    nav: list(h.nav, d.nav),
    footer: list(h.footer, d.footer),
    search: { ...d.search, ...h.search, popular: list(h.search?.popular, d.search.popular), words: list(h.search?.words, []) },
  }
}

export function useHome(): HomeConfig {
  const { bundle } = useSite()
  return useMemo(() => mergeHome(bundle.settings.home), [bundle.settings.home])
}

/** The address visitors can write to: the public email, or the mailto: link among the social links. */
export const contactEmail = (s: SiteSettings) => s.email_public || s.socials.find((l) => l.url.startsWith('mailto:'))?.url.replace('mailto:', '') || ''

/** The chosen items in their chosen order, or the fallback when nothing is chosen (or none still exists). */
export function pick<T extends { slug: string }>(chosen: string[], all: T[], fallback: T[]): T[] {
  const out = chosen.map((s) => all.find((x) => x.slug === s)).filter(Boolean) as T[]
  return out.length ? out : fallback
}
