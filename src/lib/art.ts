/** Tools with their own sculpted object in public/art (560 px, and 192 px for small places). */
const OBJECTS = new Set(['bencher', 'business-card', 'certificate', 'collage', 'countdown', 'greeting-card', 'invitation', 'invoice', 'memory-timeline', 'place-cards', 'qr', 'rsvp', 'shul-sheet', 'teleprompter', 'timer', 'wheel'])
export const toolArt = (slug: string, small = false): string | null => OBJECTS.has(slug) ? (small ? `/art/${slug}-s.webp` : `/art/${slug}.webp`) : null
