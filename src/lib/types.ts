export type ContentType = 'article' | 'creative' | 'lab' | 'now'
export type Status = 'draft' | 'scheduled' | 'published'
export type Visibility = 'public' | 'unlisted' | 'private'

export interface ContentItem {
  id: string
  type: ContentType
  slug: string
  title: string
  excerpt: string
  body_html: string
  cover_url: string | null
  category: string | null
  tags: string[]
  status: Status
  visibility: Visibility
  featured: boolean
  published_at: string | null
  sort_order: number
  seo_title: string | null
  seo_description: string | null
  /** creative: photo | ai-art | design | video | music | document | other ; now: building | exploring | learning | planning */
  subtype: string | null
  media_url: string | null
  embed_url: string | null
  story: string | null
  media_aspect?: string | null
  updated_at?: string
}

export interface Project {
  id: string
  slug: string
  title: string
  summary: string
  description_html: string
  cover_url: string | null
  gallery: string[]
  video_url: string | null
  status_label: 'idea' | 'in-progress' | 'live' | 'paused' | 'archived'
  kind: 'app' | 'website' | 'business' | 'experiment' | 'technology'
  technologies: string[]
  launch_date: string | null
  external_url: string | null
  story: string | null
  featured: boolean
  status: Status
  visibility: Visibility
  published_at: string | null
  sort_order: number
  seo_title: string | null
  seo_description: string | null
  media_aspect?: string | null
  updated_at?: string
}

export interface TimelineEntry {
  id: string
  date: string
  title: string
  description: string
  kind: 'milestone' | 'project' | 'achievement' | 'life'
  link: string | null
  /** Optional image or video shown with the milestone */
  media_url?: string | null
  status: Status
  sort_order: number
}

export interface HomeSection {
  id: string
  key: 'hero' | 'intro' | 'projects' | 'laptop' | 'creative' | 'tools' | 'universe' | 'now' | 'timeline' | 'articles' | 'contact'
  title: string
  subtitle: string
  enabled: boolean
  sort_order: number
}

export interface SocialLink { label: string; url: string }
export interface NavItem { label: string; path: string; enabled: boolean; /** main bar or the Explore menu */ group?: 'main' | 'explore' }

export interface SiteSettings {
  name: string
  tagline: string
  intro: string
  bio_html: string
  location: string
  email_public: string
  skills: string[]
  interests: string[]
  achievements: string[]
  socials: SocialLink[]
  nav: NavItem[]
  announcement: { enabled: boolean; text: string; link: string }
  accent: string
  sections: Record<string, boolean>
  collaboration_note: string
  portrait_url: string | null
  links_page: { enabled: boolean; title: string; bio: string; links: { label: string; url: string; highlight?: boolean }[] }
  card: { enabled: boolean; title: string; company: string; phone: string; whatsapp: string; email: string; website: string; address: string }
  /** Visitors can sign in with Google to save what they make in the tools */
  accounts_enabled?: boolean
  /** Comments on articles, projects and creative work (signed-in visitors) */
  comments_enabled?: boolean
  /** Star reviews on tools */
  reviews_enabled?: boolean
  /** New comments wait for approval */
  comments_hold?: boolean
  /** Appearance & Motion (admin → Appearance & Motion) */
  appearance?: Partial<import('./appearance').Appearance>
  /** Homepage, menus and search words (admin → Homepage & menu) */
  home?: Partial<import('./home').HomeConfig>
  /** Microsoft Clarity project ID and Google Analytics 4 measurement ID (Admin → Site settings → Analytics) */
  analytics?: { clarity_id?: string; ga_id?: string }
}

export interface ToolConfig {
  slug: string
  enabled: boolean
  featured: boolean
  title: string | null
  description: string | null
  instructions: string | null
  category: string | null
  daily_limit: number | null
  sort_order: number
}

export interface ToolTemplate {
  id: string
  tool_slug: string
  name: string
  config: Record<string, unknown>
  enabled: boolean
  sort_order: number
}

export interface SiteBundle {
  settings: SiteSettings
  content: ContentItem[]
  projects: Project[]
  timeline: TimelineEntry[]
  sections: HomeSection[]
  tools: ToolConfig[]
  templates: ToolTemplate[]
  /** Tool slugs ranked by real usage over the last 30 days (empty until there is enough data) */
  popular_tools?: string[]
  generated_at: string
  source: 'live' | 'cache' | 'seed'
}
