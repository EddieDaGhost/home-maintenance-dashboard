// Private notes — likes, dislikes, and the things she's asked for.
//
// **This store never leaves the device.** It is not in the sync document, it is
// not in the state doc, and `publishableDoc()` in dump.js cannot reach it. That
// is deliberate and it is the whole guarantee:
//
// A household is one symmetric key shared by both phones — there is no owner,
// no admin and no read-only member, so the server cannot be asked to show a row
// to one person in the household and refuse it to another. A permission check
// would therefore be a lie: anything the household key can fetch, *either* phone
// can fetch. The only honest way to keep this private is for it never to be
// sent, so it never is. Design rule 6 the whole way down: your data is yours,
// and this is the part of it that is most yours.
//
// The cost is stated plainly rather than hidden: these notes do not sync, so
// they live on one phone. They ride in backups — which is how they move to a new
// phone, and the reason the backup file should be treated as private.
//
// Like `custom.taskSettings`, an ask can point at a task id. Ids never move, so
// the link survives a rename, and the task list can show a quiet tag without
// this store knowing anything about rendering.

const STORAGE_KEY = 'home-maintenance-dashboard/yasmine/v1'

export const TYPES = ['like', 'dislike', 'ask']

export const emptyNotes = { seeded: false, items: [] }

const MAX_ITEMS = 300
export const MAX_TEXT = 200

/**
 * The six Eddie started with. Offered once, on the first visit, then never
 * again — `seeded` is what stops deleting them all bringing them back.
 */
export const SEEDS = [
  'Clear the garage so she can park',
  'Camera by her car',
  'Install the storm door',
  'More wedding help',
  'Help with the dishes',
  'Help feeding the cats',
]

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function normalizeNotes(data) {
  if (!data || typeof data !== 'object') return emptyNotes
  const seen = new Set()
  const items = (Array.isArray(data.items) ? data.items : [])
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const text = typeof item.text === 'string' ? item.text.trim().slice(0, MAX_TEXT) : ''
      if (!text) return null
      const id = typeof item.id === 'string' && item.id ? item.id : newId()
      if (seen.has(id)) return null
      seen.add(id)
      return {
        id,
        text,
        type: TYPES.includes(item.type) ? item.type : 'ask',
        // Open or done. Nothing here is ever "late" — see the note below.
        status: item.status === 'done' ? 'done' : 'open',
        at: Number.isFinite(item.at) ? item.at : Date.now(),
        note: typeof item.note === 'string' ? item.note.trim().slice(0, MAX_TEXT) : '',
        // The maintenance task this ask is about, if any. An id, never a name.
        taskId: typeof item.taskId === 'string' && item.taskId ? item.taskId : null,
      }
    })
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
  return { seeded: data.seeded === true, items }
}

export function loadNotes() {
  if (typeof window === 'undefined') return emptyNotes
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyNotes
    return normalizeNotes(JSON.parse(raw))
  } catch {
    return emptyNotes
  }
}

export function saveNotes(notes) {
  if (typeof window === 'undefined') return
  try {
    // Never visited, nothing written: leave no trace, like every other store.
    if (!notes?.seeded && !notes?.items?.length) {
      window.localStorage.removeItem(STORAGE_KEY)
      return
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
  } catch {
    // Private browsing — the notes last the session.
  }
}

/** First visit: put the six in, and remember that we did. */
export function seedNotes(notes, now = Date.now()) {
  if (notes?.seeded) return normalizeNotes(notes)
  const items = SEEDS.map((text, index) => ({
    id: newId(),
    text,
    type: 'ask',
    status: 'open',
    at: now - (SEEDS.length - index),
    note: '',
    taskId: null,
  }))
  return normalizeNotes({ seeded: true, items: [...items, ...(notes?.items ?? [])] })
}

// --- writing ----------------------------------------------------------------

export function addNote(notes, { text, type = 'ask', note = '', taskId = null }, now = Date.now()) {
  const clean = String(text ?? '').trim().slice(0, MAX_TEXT)
  if (!clean) return normalizeNotes(notes)
  return normalizeNotes({
    seeded: true,
    items: [
      { id: newId(), text: clean, type, status: 'open', at: now, note, taskId },
      ...(notes?.items ?? []),
    ],
  })
}

export function updateNote(notes, id, patch = {}) {
  return normalizeNotes({
    ...notes,
    items: (notes?.items ?? []).map((item) => (item.id === id ? { ...item, ...patch, id } : item)),
  })
}

export function removeNote(notes, id) {
  return normalizeNotes({ ...notes, items: (notes?.items ?? []).filter((item) => item.id !== id) })
}

/**
 * Tick an ask off, or put it back.
 *
 * Deliberately a toggle with no third state: there is no "overdue ask" and
 * there never will be. Design rule 2 — the app has no failure state, and an ask
 * from your fiancée is the last place to invent one.
 */
export function toggleNote(notes, id) {
  return normalizeNotes({
    ...notes,
    items: (notes?.items ?? []).map((item) =>
      item.id === id ? { ...item, status: item.status === 'done' ? 'open' : 'done' } : item,
    ),
  })
}

/** Point an ask at a maintenance task, or unpoint it with null. */
export function linkTask(notes, id, taskId) {
  return updateNote(notes, id, { taskId: taskId || null })
}

// --- reading ----------------------------------------------------------------

export function notesOfType(notes, type) {
  return (notes?.items ?? []).filter((item) => item.type === type)
}

export function openAsks(notes) {
  return (notes?.items ?? []).filter((item) => item.type === 'ask' && item.status === 'open')
}

/** The set of task ids she has asked about, for the quiet tag on a card. */
export function askedTaskIds(notes) {
  const ids = new Set()
  for (const item of openAsks(notes)) if (item.taskId) ids.add(item.taskId)
  return ids
}

export function askForTask(notes, taskId) {
  return openAsks(notes).find((item) => item.taskId === taskId) ?? null
}
