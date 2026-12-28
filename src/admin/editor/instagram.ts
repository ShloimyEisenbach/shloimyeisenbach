import { Node, mergeAttributes } from '@tiptap/react'
import { instagramEmbedUrl, isInstagramEmbedSrc } from '@/lib/instagram'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    instagram: { setInstagram: (link: string) => ReturnType }
  }
}

/** An Instagram post or Reel inside an article, stored as Instagram's own player iframe. */
export const Instagram = Node.create({
  name: 'instagram',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() { return { src: { default: null } } },
  parseHTML() {
    return [{
      tag: 'iframe',
      getAttrs: (el) => {
        const src = (el as HTMLElement).getAttribute('src') || ''
        return isInstagramEmbedSrc(src) ? { src } : false
      },
    }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['iframe', mergeAttributes({ class: 'ig-embed', frameborder: '0', scrolling: 'no', loading: 'lazy', allowfullscreen: 'true', title: 'Instagram post' }, HTMLAttributes)]
  },
  addCommands() {
    return {
      setInstagram: (link: string) => ({ commands }) => {
        const src = instagramEmbedUrl(link)
        return src ? commands.insertContent({ type: this.name, attrs: { src } }) : false
      },
    }
  },
})
