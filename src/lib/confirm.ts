export interface ConfirmOptions { title: string; body?: string; /** The button that goes ahead, as a verb */ action: string }

/** Asks before something is lost, in the site's own dialog. The dialog loads the first time it's needed. */
export async function confirmDialog(o: ConfirmOptions): Promise<boolean> {
  try {
    const { ask } = await import('@/components/ConfirmDialog')
    return await ask(o)
  } catch {
    // The dialog's file couldn't load (offline, or a newer version was just published)
    return window.confirm([o.title, o.body].filter(Boolean).join(' '))
  }
}
