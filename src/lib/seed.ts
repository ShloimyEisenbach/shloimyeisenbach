import type { SiteBundle } from './types'

/**
 * Starter content. The live site reads from Supabase; this bundle is used before Supabase
 * is configured and as an offline fallback if the backend is unreachable or over quota.
 * Everything here can be replaced from /admin.
 */
const now = new Date().toISOString()
const d = (s: string) => new Date(s).toISOString()

export const seedBundle: SiteBundle = {
  source: 'seed',
  generated_at: now,
  settings: {
    name: 'Shloimy Eisenbach',
    tagline: 'Always creating. Always exploring. Never standing still.',
    intro:
      'I build things — online businesses, software for the people I work with, and small tools anyone can use for free. This is where all of it lives.',
    bio_html:
      '<p>I run e-commerce brands and spend the rest of my time building: internal software that saves my team hours, apps I wish existed, and creative experiments that start as a late-night idea.</p><p>I like work that is useful on day one and still interesting on day one hundred. Most of what you see here started because something was slower or harder than it needed to be.</p>',
    location: 'New York',
    email_public: '',
    skills: ['E-commerce operations', 'Product development', 'Web apps', 'Automation', 'Design', 'Team systems'],
    interests: ['Building tools', 'Photography', 'AI art', 'Jewish learning', 'Music'],
    achievements: ['Built and launched multiple e-commerce brands', 'Designed internal software used daily by a team of managers', 'Launched a free toolbox for celebrations and everyday tasks'],
    socials: [
      { label: 'Email', url: 'mailto:hello@shloimyeisenbach.com' },
    ],
    nav: [
      { label: 'Projects', path: '/projects', enabled: true, group: 'main' },
      { label: 'Studio', path: '/studio', enabled: true, group: 'main' },
      { label: 'Free Tools', path: '/tools', enabled: true, group: 'main' },
      { label: 'About', path: '/about', enabled: true, group: 'explore' },
      { label: 'Ideas', path: '/ideas', enabled: true, group: 'explore' },
      { label: 'Lab', path: '/lab', enabled: true, group: 'explore' },
      { label: 'Timeline', path: '/timeline', enabled: true, group: 'explore' },
      { label: 'Now', path: '/now', enabled: true, group: 'explore' },
      { label: 'Contact', path: '/contact', enabled: true, group: 'main' },
    ],
    announcement: { enabled: true, text: 'New: a free countdown maker for weddings, Bar Mitzvahs and every simcha.', link: '/tools/countdown' },
    accent: '#C9CCD1',
    sections: {},
    collaboration_note: 'Have an idea, a project or a problem worth solving? I read every message.',
    portrait_url: null,
    links_page: {
      enabled: true, title: 'Shloimy Eisenbach', bio: 'Building things. Free tools for everyone.',
      links: [
        { label: 'Free tools', url: '/tools', highlight: true },
        { label: 'My projects', url: '/projects' },
        { label: 'Creative work', url: '/studio' },
        { label: 'Get in touch', url: '/contact' },
      ],
    },
    card: { enabled: true, title: '', company: '', phone: '', whatsapp: '', email: '', website: 'https://shloimyeisenbach.com', address: '' },
  },
  sections: [
    { id: 's1', key: 'hero', title: 'Shloimy Eisenbach', subtitle: 'Always creating. Always exploring. Never standing still.', enabled: true, sort_order: 0 },
    { id: 's2', key: 'intro', title: 'Hello', subtitle: '', enabled: true, sort_order: 1 },
    { id: 's3', key: 'projects', title: 'Selected projects', subtitle: 'Things I have built, launched or am still figuring out.', enabled: true, sort_order: 2 },
    { id: 's10', key: 'laptop', title: 'Built for real work', subtitle: '', enabled: true, sort_order: 3 },
    { id: 's4', key: 'tools', title: 'Free tools', subtitle: 'Created by Shloimy. Free for everyone.', enabled: true, sort_order: 4 },
    { id: 's5', key: 'creative', title: 'Creative studio', subtitle: '', enabled: true, sort_order: 5 },
    { id: 's11', key: 'universe', title: 'Shloimy’s Universe', subtitle: '', enabled: true, sort_order: 6 },
    { id: 's7', key: 'timeline', title: 'The story so far', subtitle: '', enabled: true, sort_order: 7 },
    { id: 's6', key: 'now', title: 'Right now', subtitle: '', enabled: true, sort_order: 8 },
    { id: 's8', key: 'articles', title: 'Ideas & thoughts', subtitle: '', enabled: true, sort_order: 9 },
    { id: 's9', key: 'contact', title: 'Let’s make something', subtitle: '', enabled: true, sort_order: 10 },
  ],
  projects: [
    {
      id: 'p1', slug: 'shloimys-toolbox', title: 'Shloimy’s Toolbox', summary: 'Twenty-plus free tools for celebrations, creativity and everyday work — all running in your browser.',
      description_html: '<p>Countdowns, invitations, seating plans, PDF and image editing, Hebrew dates and more. Nothing is uploaded; your files never leave your device.</p>',
      cover_url: null, gallery: [], video_url: null, status_label: 'live', kind: 'website', technologies: ['React', 'TypeScript', 'Canvas', 'pdf-lib'],
      launch_date: '2026-12-01', external_url: '/tools', story: 'Every time family made a simcha, someone needed a countdown, an invitation or a seating chart — and every option wanted a subscription. So I built them once, for everyone.',
      featured: true, status: 'published', visibility: 'public', published_at: d('2026-12-01'), sort_order: 0, seo_title: null, seo_description: null,
    },
    {
      id: 'p2', slug: 'deal-and-ad-planner', title: 'Deal & Ad Planner', summary: 'Internal software that plans promotions and works out funding per item for an e-commerce team.',
      description_html: '<p>A planning tool that replaced a maze of spreadsheets. Managers see every upcoming deal, its cost and its funding in one place.</p>',
      cover_url: null, gallery: [], video_url: null, status_label: 'in-progress', kind: 'app', technologies: ['TypeScript', 'Self-hosted'],
      launch_date: null, external_url: null, story: 'Built because the spreadsheet version had more tabs than anyone could keep straight.',
      featured: true, status: 'published', visibility: 'public', published_at: d('2026-11-01'), sort_order: 1, seo_title: null, seo_description: null,
    },
    {
      id: 'p3', slug: 'daily-alerts', title: 'Daily Alerts', summary: 'A morning report that tells each manager what changed overnight and what needs attention.',
      description_html: '<p>One email per person, only what matters to them.</p>',
      cover_url: null, gallery: [], video_url: null, status_label: 'in-progress', kind: 'technology', technologies: ['Automation', 'Email'],
      launch_date: null, external_url: null, story: null,
      featured: false, status: 'published', visibility: 'public', published_at: d('2026-10-29'), sort_order: 2, seo_title: null, seo_description: null,
    },
    {
      id: 'p4', slug: 'shloimyeisenbach-com', title: 'This website', summary: 'A personal home for projects, creative work and free tools — built to run at zero monthly cost.',
      description_html: '<p>Static-first, edited from a private admin, hosted on free tiers.</p>',
      cover_url: null, gallery: [], video_url: null, status_label: 'live', kind: 'website', technologies: ['React', 'Supabase', 'Cloudflare'],
      launch_date: '2026-12-13', external_url: null, story: 'I wanted one place for everything, and I wanted it to cost nothing to keep running.',
      featured: true, status: 'published', visibility: 'public', published_at: d('2026-12-13'), sort_order: 3, seo_title: null, seo_description: null,
    },
  ],
  content: [
    {
      id: 'c1', type: 'article', slug: 'why-free-tools', title: 'Why I give the tools away', excerpt: 'Running costs nothing, so charging for them would only make them worse.',
      body_html: '<p>Most online tools for celebrations hide the useful part behind a sign-up or a subscription. The work happens in your browser anyway — so there is no server bill to pass on.</p><p>Everything in the toolbox runs on your own device. Your photos, guest lists and documents never leave it. That is better for privacy, and it means the tools keep working no matter how many people use them.</p><h2>The rules I set</h2><ul><li>No accounts.</li><li>No ads.</li><li>No uploads to my servers.</li></ul><p>If a tool cannot meet those rules, it does not ship.</p>',
      cover_url: null, category: 'Building', tags: ['tools', 'privacy'], status: 'published', visibility: 'public', featured: true,
      published_at: d('2026-12-10'), sort_order: 0, seo_title: null, seo_description: null, subtype: null, media_url: null, embed_url: null, story: null,
    },
    {
      id: 'c2', type: 'article', slug: 'spreadsheets-to-software', title: 'When a spreadsheet becomes software', excerpt: 'The moment a sheet needs a manual to use, it is time to build.',
      body_html: '<p>Every team tool I have built started as a spreadsheet. That is the right way to start: cheap, flexible, fast.</p><p>The signal to move on is simple. When people need instructions to fill it in correctly, the sheet has become an application — just a fragile one.</p>',
      cover_url: null, category: 'Work', tags: ['software', 'teams'], status: 'published', visibility: 'public', featured: false,
      published_at: d('2026-11-20'), sort_order: 1, seo_title: null, seo_description: null, subtype: null, media_url: null, embed_url: null, story: null,
    },
    {
      id: 'c3', type: 'creative', slug: 'silver-hour', title: 'Silver hour', excerpt: 'Generative study in chrome and light.',
      body_html: '', cover_url: null, category: 'AI artwork', tags: ['generative'], status: 'published', visibility: 'public', featured: true,
      published_at: d('2026-12-05'), sort_order: 0, seo_title: null, seo_description: null, subtype: 'ai-art', media_url: null, embed_url: null, story: 'Made while testing the metallic shader for this site’s hero.',
    },
    {
      id: 'c4', type: 'creative', slug: 'city-geometry', title: 'City geometry', excerpt: 'Lines and shadows from a winter walk.',
      body_html: '', cover_url: null, category: 'Photography', tags: ['street'], status: 'published', visibility: 'public', featured: false,
      published_at: d('2026-11-28'), sort_order: 1, seo_title: null, seo_description: null, subtype: 'photo', media_url: null, embed_url: null, story: null,
    },
    {
      id: 'c5', type: 'creative', slug: 'invitation-system', title: 'Invitation type system', excerpt: 'Bilingual layouts for Hebrew and English invitations.',
      body_html: '', cover_url: null, category: 'Graphic design', tags: ['type', 'hebrew'], status: 'published', visibility: 'public', featured: false,
      published_at: d('2026-11-15'), sort_order: 2, seo_title: null, seo_description: null, subtype: 'design', media_url: null, embed_url: null, story: null,
    },
    {
      id: 'c6', type: 'lab', slug: 'constellation', title: 'The universe view', excerpt: 'Every published thing as a star you can fly through.',
      body_html: '<p>A map of everything on this site. Open it from the menu or press the universe button.</p>', cover_url: null, category: 'Interactive', tags: ['three.js'], status: 'published', visibility: 'public', featured: true,
      published_at: d('2026-12-12'), sort_order: 0, seo_title: null, seo_description: null, subtype: 'live', media_url: null, embed_url: '/universe', story: null,
    },
    {
      id: 'c7', type: 'lab', slug: 'voice-notes-to-tasks', title: 'Voice notes to tasks', excerpt: 'Turning dictated thoughts into a clean to-do list — coming soon.',
      body_html: '', cover_url: null, category: 'Upcoming', tags: ['idea'], status: 'published', visibility: 'public', featured: false,
      published_at: d('2026-12-01'), sort_order: 1, seo_title: null, seo_description: null, subtype: 'upcoming', media_url: null, embed_url: null, story: null,
    },
    { id: 'n1', type: 'now', slug: 'now-building', title: 'Building this website and its toolbox', excerpt: '', body_html: '', cover_url: null, category: null, tags: [], status: 'published', visibility: 'public', featured: false, published_at: now, sort_order: 0, seo_title: null, seo_description: null, subtype: 'building', media_url: null, embed_url: null, story: null },
    { id: 'n2', type: 'now', slug: 'now-exploring', title: 'Better reporting for my team', excerpt: '', body_html: '', cover_url: null, category: null, tags: [], status: 'published', visibility: 'public', featured: false, published_at: now, sort_order: 1, seo_title: null, seo_description: null, subtype: 'exploring', media_url: null, embed_url: null, story: null },
    { id: 'n3', type: 'now', slug: 'now-learning', title: 'Three.js and shader basics', excerpt: '', body_html: '', cover_url: null, category: null, tags: [], status: 'published', visibility: 'public', featured: false, published_at: now, sort_order: 2, seo_title: null, seo_description: null, subtype: 'learning', media_url: null, embed_url: null, story: null },
    { id: 'n4', type: 'now', slug: 'now-planning', title: 'New product lines for next year', excerpt: '', body_html: '', cover_url: null, category: null, tags: [], status: 'published', visibility: 'public', featured: false, published_at: now, sort_order: 3, seo_title: null, seo_description: null, subtype: 'planning', media_url: null, embed_url: null, story: null },
  ],
  timeline: [
    { id: 't1', date: '2018-01-01', title: 'First online store', description: 'Listed the first product and learned everything the hard way.', kind: 'milestone', link: null, status: 'published', sort_order: 0 },
    { id: 't2', date: '2021-06-01', title: 'Built a team', description: 'Brought on managers and started building systems instead of doing everything by hand.', kind: 'life', link: null, status: 'published', sort_order: 1 },
    { id: 't3', date: '2026-10-01', title: 'Internal software', description: 'Started replacing spreadsheets with tools built for how the team actually works.', kind: 'project', link: '/projects/deal-and-ad-planner', status: 'published', sort_order: 2 },
    { id: 't4', date: '2026-12-13', title: 'ShloimyEisenbach.com', description: 'Launched this site and a free toolbox for everyone.', kind: 'achievement', link: '/tools', status: 'published', sort_order: 3 },
  ],
  tools: [],
  templates: [],
}
