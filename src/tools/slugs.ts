// Plain data shared with server functions (no React imports).
export const TOOL_TITLES = {
  countdown: 'Event Countdown', invitation: 'Digital Invitation', 'party-game': 'Party Game', seating: 'Seating Planner', budget: 'Event Budget',
  wheel: 'Spinning Wheel', 'gift-exchange': 'Gift Exchange', 'greeting-card': 'Greeting Card', certificate: 'Certificate Maker', collage: 'Photo Collage',
  'image-studio': 'Image Studio', 'pdf-studio': 'PDF Studio', 'memory-timeline': 'Memory Timeline', qr: 'QR Code Studio', 'business-card': 'Digital Business Card',
  decision: 'Decision Maker', teleprompter: 'Teleprompter', timer: 'Presentation Timer', shabbos: 'Shabbos Times', 'hebrew-date': 'Hebrew Date Converter', invoice: 'Invoice & Receipt Maker',
} as const
export const TOOL_SLUGS = Object.keys(TOOL_TITLES) as (keyof typeof TOOL_TITLES)[]
