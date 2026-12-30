// Plain data shared with server functions (no React imports).
export const TOOL_TITLES = {
  countdown: 'Event Countdown', invitation: 'Digital Invitation', 'party-game': 'Party Game', seating: 'Seating Planner', budget: 'Event Budget',
  wheel: 'Spinning Wheel', 'gift-exchange': 'Gift Exchange', 'greeting-card': 'Greeting Card', certificate: 'Certificate Maker', collage: 'Photo Collage',
  'image-studio': 'Image Studio', 'pdf-studio': 'PDF Studio', 'memory-timeline': 'Memory Timeline', qr: 'QR Code Studio', 'business-card': 'Digital Business Card',
  decision: 'Decision Maker', teleprompter: 'Teleprompter', timer: 'Presentation Timer', shabbos: 'Shabbos Times', 'hebrew-date': 'Hebrew Date Converter', invoice: 'Invoice & Receipt Maker',
  rsvp: 'Guest Replies (RSVP)', bencher: 'Bencher Maker', 'shul-sheet': 'Shabbos Sheet', 'place-cards': 'Place Cards & Table Signs',
} as const
export const TOOL_SLUGS = Object.keys(TOOL_TITLES) as (keyof typeof TOOL_TITLES)[]

/** What search engines and link previews say about a tool, where the general line isn't enough. */
export const TOOL_ABOUT: Record<string, string> = {
  rsvp: 'Make a free RSVP page for a wedding, bar mitzvah, bris or kiddush. Guests reply in a tap, in English, Hebrew or Yiddish, and you see the full list with the totals.',
  bencher: 'Make a bencher for your simcha with your names, the date and your nusach, Ashkenaz or Sefard, with sheva brachos. Print it free and fold.',
  'shul-sheet': 'A free weekly Shabbos schedule for your shul. The parsha, candle lighting, zmanim and molad fill themselves in. Print it or send it on WhatsApp.',
  'place-cards': 'Paste your guest list in Hebrew or English and print place cards for everyone, with matching table signs. Free, with nothing to install.',
}
