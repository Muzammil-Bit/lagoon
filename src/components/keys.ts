const isMac = /Mac|iP/.test(globalThis.navigator?.platform ?? '')

/** A shortcut with the main modifier, written the way this computer writes it. */
export const keys = (key: string) => (isMac ? `⌘ ${key}` : `Ctrl ${key}`)
/** Whether that modifier is held. On a Mac, Control is left to the text editing keys. */
export const isMain = (event: KeyboardEvent) => (isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)
