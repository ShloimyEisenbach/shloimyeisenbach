import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import type { ConfirmOptions } from '@/lib/confirm'
import { getLenis } from './Shell'

type Request = ConfirmOptions & { resolve: (yes: boolean) => void }

let show: ((r: Request) => void) | null = null
let waiting: Request | null = null

/** Use confirmDialog from lib/confirm, which loads this file when it's first needed. */
export function ask(o: ConfirmOptions) {
  return new Promise<boolean>((resolve) => {
    const r = { ...o, resolve }
    if (show) return show(r)
    waiting = r
    createRoot(document.body.appendChild(document.createElement('div'))).render(<ConfirmHost />)
  })
}

function ConfirmHost() {
  const [req, setReq] = useState<Request | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    show = (r) => { setReq((old) => { old?.resolve(false); return r }); setOpen(true) }
    if (waiting) { show(waiting); waiting = null }
    return () => { show = null }
  }, [])
  // The page behind stays still while the question is open
  useEffect(() => {
    if (!open) return
    getLenis()?.stop()
    // Keys stop here, before the page's own shortcuts on the window (the invitation editor, the timer, the wheel)
    const hold = (e: KeyboardEvent) => e.stopPropagation()
    document.addEventListener('keydown', hold)
    return () => { getLenis()?.start(); document.removeEventListener('keydown', hold) }
  }, [open])
  const answer = (yes: boolean) => { req?.resolve(yes); setOpen(false) }
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!o) answer(false) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{req?.title}</AlertDialogTitle>
          {req?.body && <AlertDialogDescription>{req.body}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => answer(true)}>{req?.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
