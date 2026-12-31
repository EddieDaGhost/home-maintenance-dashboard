// Yasmine's side: the link, the page's offline copy, and the nudge.
//
// **The nudge is not a notification.** Design rule 1 says the app never
// initiates contact, and `tests/note.mjs` fails the build if a notification API
// appears in any shipped script. Nothing here breaks that, because nothing here
// sends anything: publishing hands Eddie a share sheet with one short line and a
// link in it, and *he* presses send. The distinction is the whole point — a
// person telling his fiancée he wrote her something is not an app deciding to
// interrupt her, and the app has no standing to do the second thing.
//
// So: no push, no email, no service, no API key, no environment variable, and
// nobody new holding her phone number. `navigator.share` is a browser handing a
// string to an app the user picks; on iOS that sheet opens with Messages first.
//
// Her access is an unguessable link, not a login — there are no accounts to hang
// one on. But it is a *separate* secret from the household key: the reader key
// can fetch published editions and nothing else, enforced in
// supabase/schema.sql rather than in this file. Losing her phone costs the
// paper, not the household.

const CACHE_KEY = 'home-maintenance-dashboard/paper/v1'
const READER_KEY = 'home-maintenance-dashboard/paper-reader/v1'

// ---------------------------------------------------------------------------
// The link
// ---------------------------------------------------------------------------

/** 160 bits, URL-safe — the same shape and strength as the household key. */
export function generateReaderKey() {
  const bytes = new Uint8Array(20)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function buildPaperLink(origin, { householdId, readerKey }) {
  return `${origin}/#paper=${householdId}.${readerKey}`
}

/**
 * Reads "#paper=<uuid>.<key>" off the URL.
 *
 * Same shape as the join link, and in the fragment for the same reason: a
 * fragment is never sent to the server, so her key stays out of access logs,
 * out of the Referer header, and out of anything a crawler could follow.
 */
export function parsePaperHash(hash) {
  const match = /^#?\/?paper=([0-9a-fA-F-]{36})\.([0-9a-f]{32,})$/.exec(hash ?? '')
  if (!match) return null
  return { householdId: match[1], readerKey: match[2] }
}

// ---------------------------------------------------------------------------
// The reader key this device holds (Eddie's side)
// ---------------------------------------------------------------------------

export function loadReaderKey() {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(READER_KEY)
    return typeof raw === 'string' && raw.length >= 32 ? raw : null
  } catch {
    return null
  }
}

export function saveReaderKey(key) {
  if (typeof window === 'undefined') return
  try {
    if (!key) window.localStorage.removeItem(READER_KEY)
    else window.localStorage.setItem(READER_KEY, key)
  } catch {
    // Private browsing — a new key gets minted next time.
  }
}

// ---------------------------------------------------------------------------
// Her offline copy
// ---------------------------------------------------------------------------

/**
 * The editions she has already read, kept on her phone.
 *
 * The WiFi page writes nothing because it runs on a *guest's* phone and leaving
 * somebody else's device as you found it is worth more than saving them a
 * retype. This page is different: it is hers, she opened it on purpose, and the
 * archive is the feature. Without a cache the paper is blank in the car.
 *
 * Keyed by household so two paper links on one phone can't read each other's.
 */
export function loadPaper(householdId) {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.householdId !== householdId) return null
    return Array.isArray(parsed.editions) ? parsed : null
  } catch {
    return null
  }
}

export function savePaper(householdId, editions, at = Date.now()) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ householdId, editions, at }))
  } catch {
    // Full disk or private browsing — the page still works with a signal.
  }
}

/** Normalises whatever the server hands back into the shape the page draws. */
export function normalizeEditions(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      if (typeof row.date !== 'string') return null
      return {
        date: row.date,
        headline: typeof row.headline === 'string' ? row.headline : '',
        signoff: typeof row.signoff === 'string' ? row.signoff : '',
        publishedAt: row.published_at ?? row.publishedAt ?? null,
        entries: (Array.isArray(row.entries) ? row.entries : [])
          .map((entry) =>
            entry && typeof entry.text === 'string'
              ? {
                  id: typeof entry.id === 'string' ? entry.id : '',
                  text: entry.text,
                  category: typeof entry.category === 'string' ? entry.category : 'thought',
                }
              : null,
          )
          .filter(Boolean),
      }
    })
    .filter(Boolean)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

/** Which edition she hasn't opened yet — the unread marker on the archive. */
export function lastSeen() {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(`${CACHE_KEY}/seen`) || null
  } catch {
    return null
  }
}

export function markSeen(date) {
  if (typeof window === 'undefined' || !date) return
  try {
    window.localStorage.setItem(`${CACHE_KEY}/seen`, date)
  } catch {
    // Not worth caring about — she just sees the marker again.
  }
}

// ---------------------------------------------------------------------------
// The nudge
// ---------------------------------------------------------------------------

/**
 * Hand Eddie a share sheet with the line and the link in it.
 *
 * Returns how it went so the screen can say something true: 'shared' when the
 * sheet opened, 'copied' when it didn't and the link went to the clipboard
 * instead, 'cancelled' when he backed out, 'failed' when neither worked and the
 * link needs showing on screen to be copied by hand.
 *
 * Note there is no retry and no queue. If it fails, it failed — an app that
 * keeps trying to deliver a message is the thing design rule 1 exists to
 * prevent.
 */
export async function nudge({ text, url }) {
  const message = `${text}\n${url}`

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: message })
      return { ok: true, how: 'shared' }
    } catch (error) {
      // The user closing the sheet is an AbortError, and is not a failure.
      if (error?.name === 'AbortError') return { ok: false, how: 'cancelled' }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(message)
      return { ok: true, how: 'copied' }
    } catch {
      // Fall through — the screen shows the link to copy by hand.
    }
  }

  return { ok: false, how: 'failed' }
}
