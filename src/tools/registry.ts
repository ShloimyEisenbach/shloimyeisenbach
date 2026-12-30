import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

export type ToolCategory = 'events' | 'creative' | 'productivity' | 'jewish'
export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  events: 'Events & celebrations',
  creative: 'Creative',
  productivity: 'Productivity',
  jewish: 'Jewish utilities',
}

export interface ToolDef {
  slug: string
  title: string
  description: string
  category: ToolCategory
  keywords: string[]
  glyph: string
  /** Date the tool was added (shows on What’s new) */
  added?: string
  component: LazyExoticComponent<ComponentType>
}

const L = (f: () => Promise<{ default: ComponentType }>) => lazy(f)

export const TOOLS: ToolDef[] = [
  { slug: 'countdown', title: 'Event Countdown', description: 'A live countdown for a wedding, Bar Mitzvah or any day worth waiting for — share it with a link or QR code.', category: 'events', keywords: ['wedding', 'bar mitzvah', 'birthday', 'timer', 'simcha', 'engagement'], glyph: '◷', component: L(() => import('./countdown/Countdown')) },
  { slug: 'invitation', title: 'Digital Invitation', description: 'Design a bilingual invitation and download it as PNG or PDF, or share it as a link.', category: 'events', keywords: ['invite', 'hebrew', 'wedding', 'pdf'], glyph: '✉', component: L(() => import('./invitation/Invitation')) },
  { slug: 'party-game', title: 'Party Game', description: 'Build a trivia game for the family and run it full-screen with scores and a winner reveal.', category: 'events', keywords: ['trivia', 'quiz', 'game', 'family'], glyph: '?', component: L(() => import('./party-game/PartyGame')) },
  { slug: 'seating', title: 'Seating Planner', description: 'Drag guests onto round or long tables and export the seating chart.', category: 'events', keywords: ['tables', 'guests', 'wedding', 'chart'], glyph: '◎', component: L(() => import('./seating/Seating')) },
  { slug: 'budget', title: 'Event Budget', description: 'Track estimated and actual costs, payments and what is left.', category: 'events', keywords: ['money', 'cost', 'expenses', 'planner'], glyph: '$', component: L(() => import('./budget/Budget')) },
  { slug: 'wheel', title: 'Spinning Wheel', description: 'Spin for a random winner — raffles, prize draws, who goes first.', category: 'events', keywords: ['random', 'raffle', 'picker', 'spin'], glyph: '◐', component: L(() => import('./wheel/Wheel')) },
  { slug: 'gift-exchange', title: 'Gift Exchange', description: 'Randomly match gift givers, with pairs you want to keep apart.', category: 'events', keywords: ['secret santa', 'grab bag', 'random', 'match'], glyph: '❖', component: L(() => import('./gift-exchange/GiftExchange')) },
  { slug: 'greeting-card', title: 'Greeting Card', description: 'Make a card for a birthday, holiday or simcha and download it.', category: 'creative', keywords: ['card', 'birthday', 'holiday', 'mazel tov'], glyph: '✦', component: L(() => import('./greeting-card/GreetingCard')) },
  { slug: 'certificate', title: 'Certificate Maker', description: 'Award certificates with your own wording, ready to print as PNG or PDF.', category: 'creative', keywords: ['award', 'diploma', 'print'], glyph: '❦', component: L(() => import('./certificate/Certificate')) },
  { slug: 'collage', title: 'Photo Collage', description: 'Arrange photos in a layout, adjust each crop and export in high resolution.', category: 'creative', keywords: ['photos', 'grid', 'layout'], glyph: '▦', component: L(() => import('./collage/Collage')) },
  { slug: 'image-studio', title: 'Image Studio', description: 'Resize, compress, crop, rotate, convert and watermark images on your device.', category: 'creative', keywords: ['resize', 'compress', 'webp', 'jpeg', 'png', 'watermark', 'crop'], glyph: '◩', component: L(() => import('./image-studio/ImageStudio')) },
  { slug: 'pdf-studio', title: 'PDF Studio', description: 'Merge, split, reorder, rotate and extract PDF pages, or turn images into a PDF.', category: 'creative', keywords: ['merge', 'split', 'pdf', 'combine', 'pages'], glyph: '⎘', component: L(() => import('./pdf-studio/PdfStudio')) },
  { slug: 'memory-timeline', title: 'Memory Timeline', description: 'Lay out memories and milestones in order and print them.', category: 'creative', keywords: ['history', 'family', 'milestones', 'anniversary'], glyph: '┆', component: L(() => import('./memory-timeline/MemoryTimeline')) },
  { slug: 'invoice', title: 'Invoice & Receipt Maker', description: 'Make a professional invoice, receipt or quote with your logo, tax and totals, and download it as a PDF.', category: 'productivity', keywords: ['invoice', 'receipt', 'quote', 'estimate', 'bill', 'pdf', 'business'], glyph: '§', added: '2026-12-15', component: L(() => import('./invoice/Invoice')) },
  { slug: 'qr', title: 'QR Code Studio', description: 'QR codes for links, text, Wi-Fi and contacts, in your colors.', category: 'productivity', keywords: ['qr', 'wifi', 'link', 'vcard'], glyph: '▣', component: L(() => import('./qr/QrStudio')) },
  { slug: 'business-card', title: 'Digital Business Card', description: 'A contact card with a QR code and a vCard file people can save.', category: 'productivity', keywords: ['vcard', 'contact', 'card'], glyph: '▭', component: L(() => import('./business-card/BusinessCard')) },
  { slug: 'decision', title: 'Decision Maker', description: 'Score options against weighted criteria and see which one wins.', category: 'productivity', keywords: ['compare', 'pros cons', 'choose', 'matrix'], glyph: '⚖', component: L(() => import('./decision/Decision')) },
  { slug: 'teleprompter', title: 'Teleprompter', description: 'Scroll your script at your pace, mirrored if you need it.', category: 'productivity', keywords: ['speech', 'script', 'video', 'prompter'], glyph: '≡', component: L(() => import('./teleprompter/Teleprompter')) },
  { slug: 'timer', title: 'Presentation Timer', description: 'A full-screen timer that warns you before time runs out.', category: 'productivity', keywords: ['speech', 'countdown', 'clock', 'stopwatch'], glyph: '⏱', component: L(() => import('./timer/PresentationTimer')) },
  { slug: 'shabbos', title: 'Shabbos Times', description: 'Candle lighting and Shabbos ending for your location, with a countdown.', category: 'jewish', keywords: ['shabbat', 'candle lighting', 'havdalah', 'zmanim'], glyph: '✡', component: L(() => import('./shabbos/Shabbos')) },
  { slug: 'hebrew-date', title: 'Hebrew Date Converter', description: 'Convert between Hebrew and English dates, with holidays and parsha.', category: 'jewish', keywords: ['hebrew calendar', 'luach', 'yahrzeit', 'birthday'], glyph: 'א', component: L(() => import('./hebrew-date/HebrewDate')) },
  { slug: 'rsvp', title: 'Guest Replies (RSVP)', description: 'Make a beautiful page for your simcha. Guests tap to say if they’re coming and how many, and you see the full list.', category: 'events', keywords: ['rsvp', 'guests', 'replies', 'wedding', 'bar mitzvah', 'coming'], glyph: '✓', added: '2026-12-30', component: L(() => import('./rsvp/Rsvp')) },
  { slug: 'bencher', title: 'Bencher Maker', description: 'A bencher for your simcha with your names, date and nusach, ready to print and fold.', category: 'jewish', keywords: ['bentcher', 'birkas hamazon', 'sheva brachos', 'wedding', 'bar mitzvah', 'print'], glyph: 'ב', added: '2026-12-30', component: L(() => import('./bencher/Bencher')) },
  { slug: 'shul-sheet', title: 'Shabbos Sheet', description: 'A weekly sheet for your shul. The parsha and times fill themselves in, and your minyanim stay from week to week.', category: 'jewish', keywords: ['shul', 'gabbai', 'zmanim', 'minyan', 'schedule', 'parsha', 'davening times'], glyph: 'ש', added: '2026-12-30', component: L(() => import('./shul-sheet/ShulSheet')) },
  { slug: 'place-cards', title: 'Place Cards & Table Signs', description: 'Paste your guest list in Hebrew or English and print a card for everyone, with matching table signs.', category: 'events', keywords: ['place cards', 'table numbers', 'seating', 'wedding', 'names', 'print'], glyph: '▱', added: '2026-12-30', component: L(() => import('./place-cards/PlaceCards')) },
]

export const toolBySlug = (slug: string) => TOOLS.find((t) => t.slug === slug)
