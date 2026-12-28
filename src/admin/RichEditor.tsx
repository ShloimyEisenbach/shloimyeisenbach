import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Youtube from '@tiptap/extension-youtube'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { MediaPicker } from './Media'
import { Instagram } from './editor/instagram'
import { isInstagram } from '@/lib/instagram'

export function RichEditor({ value, onChange, placeholder = 'Start writing…' }: { value: string; onChange: (html: string) => void; placeholder?: string }) {
  const [picker, setPicker] = useState(false)
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: false }),
      Link.configure({ openOnClick: false, autolink: true, protocols: ['https', 'mailto'] }),
      Image.configure({ HTMLAttributes: { loading: 'lazy' } }),
      Youtube.configure({ nocookie: true, width: 1280, height: 720 }),
      Instagram,
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    editorProps: { attributes: { class: 'prose-se min-h-[340px] outline-none !max-w-none px-6 py-5' } },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  })
  useEffect(() => { if (editor && value !== editor.getHTML() && !editor.isFocused) editor.commands.setContent(value, { emitUpdate: false }) }, [value, editor])
  if (!editor) return null
  const B = ({ on, active, label, children }: { on: () => void; active?: boolean; label: string; children: React.ReactNode }) => (
    <button type="button" onClick={on} aria-label={label} title={label} aria-pressed={active} className={cn('h-8 min-w-8 rounded-lg px-2 text-sm font-medium transition-colors', active ? 'bg-[var(--fg)] text-[var(--bg)]' : 'hover:bg-[var(--surface-2)]')}>{children}</button>
  )
  const link = () => {
    const prev = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Link address (https://…)', prev || 'https://')
    if (url === null) return
    if (!url) editor.chain().focus().unsetLink().run()
    else if (/^(https?:|mailto:|\/)/.test(url)) editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }
  const video = () => {
    const url = window.prompt('YouTube or Instagram link')?.trim()
    if (!url) return
    const ok = isInstagram(url) ? editor.chain().focus().setInstagram(url).run() : editor.commands.setYoutubeVideo({ src: url })
    if (!ok) window.alert('That doesn’t look like a YouTube video or a public Instagram post or Reel link.')
  }
  return (
    <div className="overflow-hidden rounded-2xl border hairline">
      <div className="sticky top-0 z-10 flex flex-wrap gap-0.5 border-b hairline bg-[var(--bg)] p-1.5">
        <B label="Bold" on={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')}><b>B</b></B>
        <B label="Italic" on={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')}><i>I</i></B>
        <B label="Heading" on={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })}>H2</B>
        <B label="Subheading" on={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive('heading', { level: 3 })}>H3</B>
        <B label="Bulleted list" on={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')}>• List</B>
        <B label="Numbered list" on={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')}>1. List</B>
        <B label="Quote" on={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive('blockquote')}>“ ”</B>
        <B label="Link" on={link} active={editor.isActive('link')}>Link</B>
        <B label="Image" on={() => setPicker(true)}>Image</B>
        <B label="YouTube or Instagram video" on={video}>Video</B>
        <B label="Divider" on={() => editor.chain().focus().setHorizontalRule().run()}>—</B>
        <span className="flex-1" />
        <B label="Undo" on={() => editor.chain().focus().undo().run()}>↶</B>
        <B label="Redo" on={() => editor.chain().focus().redo().run()}>↷</B>
      </div>
      <EditorContent editor={editor} />
      <MediaPicker open={picker} onClose={() => setPicker(false)} accept="image" onPick={(a) => { editor.chain().focus().setImage({ src: a.url, alt: a.alt }).run(); setPicker(false) }} />
    </div>
  )
}
