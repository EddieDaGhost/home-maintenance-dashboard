// The Daily Dump: thoughts captured through the day, published once as an
// edition.
//
// Three rules hold this in place, and the first one is the whole feature:
//
// 1. **Nothing reaches Yasmine until Publish is pressed.** Not "is hidden from
//    her" — is *not sent*. A draft lives in this device's localStorage and
//    nowhere else; only `publishEdition()` produces something the paper
//    functions in supabase/schema.sql will serve. There is no auto-publish, no
//    scheduled publish, and no setting that creates one. The guarantee is
//    structural rather than a permission check, which is the strongest form it
//    can take in an app with no accounts.
//
// 2. **Capture must stay under ten seconds.** One box, already focused, a
//    default category, and a save that writes locally and returns. Nothing in
//    `addEntry()` may ever wait on the network — same rule as tapping Log.
//
// 3. **An edition is editable after it is published.** Publishing locks the day
//    in the sense that it stops being a draft, not in the sense that it becomes
//    read-only to Eddie. Unpublishing takes it back off her page.
//
// Entries are a flat list rather than a tree of editions because an entry moves
// between days — held for tomorrow, pulled out of a published edition — and
// re-parenting a row is how that goes wrong. `edition` is the only thing that
// says which day an entry belongs to, and it is a date key, never an index.

import { dayKey, startOfDay } from './date.js'

const STORAGE_KEY = 'home-maintenance-dashboard/dump/v1'

const MAX_ENTRIES = 2000
export const MAX_TEXT = 2000
export const MAX_HEADLINE = 120

/** Notify on publish is the default — see design rule 4 in the spec. */
export const defaultNotify = { notify: true, quietFrom: 21, quietTo: 8 }

export const emptyDump = { entries: [], editions: [], settings: defaultNotify }

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

const isDayKey = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)

const clampHour = (value, fallback) =>
  Number.isFinite(value) && value >= 0 && value <= 23 ? Math.floor(value) : fallback

// ---------------------------------------------------------------------------
// Reading and writing
// ---------------------------------------------------------------------------

export function normalizeSettings(data) {
  if (!data || typeof data !== 'object') return defaultNotify
  return {
    notify: data.notify !== false,
    quietFrom: clampHour(data.quietFrom, defaultNotify.quietFrom),
    quietTo: clampHour(data.quietTo, defaultNotify.quietTo),
  }
}

export function normalizeDump(data) {
  if (!data || typeof data !== 'object') return emptyDump

  const seen = new Set()
  const entries = (Array.isArray(data.entries) ? data.entries : [])
    .map((entry, index) => {
      if (!entry || typeof entry !== 'object') return null
      const text = typeof entry.text === 'string' ? entry.text.trim().slice(0, MAX_TEXT) : ''
      if (!text) return null
      const id = typeof entry.id === 'string' && entry.id ? entry.id : newId()
      if (seen.has(id)) return null
      seen.add(id)
      return {
        id,
        text,
        category: typeof entry.category === 'string' ? entry.category : 'thought',
        at: Number.isFinite(entry.at) ? entry.at : Date.now(),
        // Where it sits in its edition. Gaps are fine — only the order matters.
        order: Number.isFinite(entry.order) ? entry.order : index,
        // null means draft. A date key means it belongs to that edition.
        edition: isDayKey(entry.edition) ? entry.edition : null,
        heldUntil: Number.isFinite(entry.heldUntil) && entry.heldUntil > 0 ? entry.heldUntil : 0,
      }
    })
    .filter(Boolean)
    .slice(-MAX_ENTRIES)

  const dates = new Set()
  const editions = (Array.isArray(data.editions) ? data.editions : [])
    .map((edition) => {
      if (!edition || typeof edition !== 'object') return null
      if (!isDayKey(edition.date) || dates.has(edition.date)) return null
      dates.add(edition.date)
      return {
        date: edition.date,
        headline:
          typeof edition.headline === 'string' ? edition.headline.trim().slice(0, MAX_HEADLINE) : '',
        signoff:
          typeof edition.signoff === 'string' ? edition.signoff.trim().slice(0, MAX_HEADLINE) : '',
        // 0 means written but not published. This is the only flag that decides
        // whether anything is readable on her side.
        publishedAt: Number.isFinite(edition.publishedAt) && edition.publishedAt > 0 ? edition.publishedAt : 0,
      }
    })
    .filter(Boolean)
    .sort((a, b) => (a.date < b.date ? 1 : -1))

  return { entries, editions, settings: normalizeSettings(data.settings) }
}

export function loadDump() {
  if (typeof window === 'undefined') return emptyDump
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyDump
    return normalizeDump(JSON.parse(raw))
  } catch {
    return emptyDump
  }
}

export function isEmptyDump(dump) {
  if (dump?.entries?.length) return false
  if (dump?.editions?.length) return false
  // A changed preference is worth keeping even with nothing written yet.
  const settings = normalizeSettings(dump?.settings)
  return (
    settings.notify === defaultNotify.notify &&
    settings.quietFrom === defaultNotify.quietFrom &&
    settings.quietTo === defaultNotify.quietTo
  )
}

export function saveDump(dump) {
  if (typeof window === 'undefined') return
  try {
    // Nothing written and nothing changed? Leave the browser alone, the same way
    // every other store here does.
    if (isEmptyDump(dump)) {
      window.localStorage.removeItem(STORAGE_KEY)
      return
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dump))
  } catch {
    // Private browsing or a full disk — this session still works.
  }
}

// ---------------------------------------------------------------------------
// Capture
// ---------------------------------------------------------------------------

/**
 * Write a thought down. Local, immediate, no network — see rule 2 at the top.
 */
export function addEntry(dump, text, category = 'thought', now = Date.now()) {
  const clean = String(text ?? '').trim().slice(0, MAX_TEXT)
  if (!clean) return normalizeDump(dump)
  const entries = dump?.entries ?? []
  const order = entries.reduce((max, entry) => Math.max(max, entry.order ?? 0), -1) + 1
  return normalizeDump({
    ...dump,
    entries: [...entries, { id: newId(), text: clean, category, at: now, order, edition: null, heldUntil: 0 }],
  })
}

export function updateEntry(dump, id, patch = {}) {
  return normalizeDump({
    ...dump,
    entries: (dump?.entries ?? []).map((entry) => {
      if (entry.id !== id) return entry
      const next = { ...entry }
      if (typeof patch.text === 'string') next.text = patch.text
      if (typeof patch.category === 'string') next.category = patch.category
      return next
    }),
  })
}

export function removeEntry(dump, id) {
  return normalizeDump({ ...dump, entries: (dump?.entries ?? []).filter((entry) => entry.id !== id) })
}

/**
 * Hold an entry back for another day. It leaves today's edition and reappears
 * in tomorrow's — it is not deleted and it is not published.
 */
export function holdEntry(dump, id, now = new Date()) {
  const tomorrow = startOfDay(now).getTime() + 24 * 60 * 60 * 1000
  return normalizeDump({
    ...dump,
    entries: (dump?.entries ?? []).map((entry) =>
      entry.id === id ? { ...entry, edition: null, heldUntil: tomorrow } : entry,
    ),
  })
}

export function releaseEntry(dump, id) {
  return normalizeDump({
    ...dump,
    entries: (dump?.entries ?? []).map((entry) =>
      entry.id === id ? { ...entry, heldUntil: 0 } : entry,
    ),
  })
}

/**
 * Move an entry up or down inside its edition.
 *
 * Swaps `order` with its neighbour rather than renumbering the list, so a
 * reorder can never touch an entry on another day.
 */
export function moveEntry(dump, id, direction, now = new Date()) {
  const normalized = normalizeDump(dump)
  const target = normalized.entries.find((entry) => entry.id === id)
  if (!target) return normalized

  const siblings = (target.edition ? entriesOf(normalized, target.edition) : draftsFor(normalized, now))
  const index = siblings.findIndex((entry) => entry.id === id)
  const swapWith = siblings[index + (direction === 'up' ? -1 : 1)]
  if (!swapWith) return normalized

  return normalizeDump({
    ...normalized,
    entries: normalized.entries.map((entry) => {
      if (entry.id === target.id) return { ...entry, order: swapWith.order }
      if (entry.id === swapWith.id) return { ...entry, order: target.order }
      return entry
    }),
  })
}

// ---------------------------------------------------------------------------
// Reading the day
// ---------------------------------------------------------------------------

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0)

/** Today's drafts: not yet in an edition, and not being held back. */
export function draftsFor(dump, now = new Date()) {
  const today = startOfDay(now).getTime()
  return (dump?.entries ?? [])
    .filter((entry) => entry.edition === null && (!entry.heldUntil || entry.heldUntil <= today))
    .sort(byOrder)
}

/** Put aside for another day. Shown separately so nothing quietly disappears. */
export function heldEntries(dump, now = new Date()) {
  const today = startOfDay(now).getTime()
  return (dump?.entries ?? [])
    .filter((entry) => entry.edition === null && entry.heldUntil > today)
    .sort(byOrder)
}

export function entriesOf(dump, date) {
  return (dump?.entries ?? []).filter((entry) => entry.edition === date).sort(byOrder)
}

export function editionFor(dump, date) {
  return (dump?.editions ?? []).find((edition) => edition.date === date) ?? null
}

export function isPublished(edition) {
  return Boolean(edition?.publishedAt)
}

/** Every edition that has actually been published, newest first. */
export function publishedEditions(dump) {
  return (dump?.editions ?? []).filter(isPublished).sort((a, b) => (a.date < b.date ? 1 : -1))
}

// ---------------------------------------------------------------------------
// The headline, the sign-off, and publishing
// ---------------------------------------------------------------------------

function upsertEdition(dump, date, patch) {
  const existing = editionFor(dump, date)
  const edition = { date, headline: '', signoff: '', publishedAt: 0, ...(existing ?? {}), ...patch }
  const editions = existing
    ? (dump.editions ?? []).map((e) => (e.date === date ? edition : e))
    : [...(dump?.editions ?? []), edition]
  return normalizeDump({ ...dump, editions })
}

export function setHeadline(dump, date, headline) {
  return upsertEdition(dump, date, { headline: String(headline ?? '').slice(0, MAX_HEADLINE) })
}

export function setSignoff(dump, date, signoff) {
  return upsertEdition(dump, date, { signoff: String(signoff ?? '').slice(0, MAX_HEADLINE) })
}

/**
 * Publish the day.
 *
 * Every current draft joins the edition and the edition gets a `publishedAt`.
 * Until this runs, nothing about the day exists anywhere but this device — so
 * "nothing is visible before I publish" is a fact about where the data is, not
 * a rule about who may read it.
 *
 * Publishing an empty day is refused: an edition with nothing in it is a
 * notification about nothing.
 */
export function publishEdition(dump, { date, now = Date.now(), at = new Date() } = {}) {
  const key = date ?? dayKey(at)
  const drafts = draftsFor(dump, at)
  const already = entriesOf(dump, key)
  if (!drafts.length && !already.length) return normalizeDump(dump)

  const claimed = new Set(drafts.map((entry) => entry.id))
  const withEntries = {
    ...dump,
    entries: (dump?.entries ?? []).map((entry) =>
      claimed.has(entry.id) ? { ...entry, edition: key, heldUntil: 0 } : entry,
    ),
  }
  return upsertEdition(withEntries, key, { publishedAt: now })
}

/**
 * Take an edition back off her page.
 *
 * The entries stay where they are rather than reverting to drafts: unpublishing
 * is for fixing a day, and an edition that scattered its contents back into
 * today's list on the way would lose the order you put them in.
 */
export function unpublishEdition(dump, date) {
  return upsertEdition(dump, date, { publishedAt: 0 })
}

// ---------------------------------------------------------------------------
// The nudge
// ---------------------------------------------------------------------------

/**
 * Quiet hours, as a plain clock comparison.
 *
 * Wraps midnight when `from` is later than `to`, which is the normal case —
 * 21:00 to 08:00 is one quiet window, not twenty-three hours of one.
 */
export function inQuietHours(settings, now = new Date()) {
  const { quietFrom, quietTo } = normalizeSettings(settings)
  if (quietFrom === quietTo) return false
  const hour = now.getHours()
  return quietFrom > quietTo ? hour >= quietFrom || hour < quietTo : hour >= quietFrom && hour < quietTo
}

/**
 * Should publishing offer to send her the link right now?
 *
 * Note what this does *not* do: it never sends anything. The app has no way to
 * contact anybody — design rule 1 — so the most this can ever return is "yes,
 * offer Eddie a share sheet". He is the one who presses send.
 */
export function shouldNudge(settings, now = new Date()) {
  const { notify } = normalizeSettings(settings)
  if (!notify) return { offer: false, reason: 'off' }
  if (inQuietHours(settings, now)) return { offer: false, reason: 'quiet' }
  return { offer: true, reason: 'ready' }
}

export function setNotify(dump, notify) {
  return normalizeDump({ ...dump, settings: { ...normalizeSettings(dump?.settings), notify: Boolean(notify) } })
}

export function setQuietHours(dump, quietFrom, quietTo) {
  return normalizeDump({
    ...dump,
    settings: { ...normalizeSettings(dump?.settings), quietFrom, quietTo },
  })
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/**
 * Everything, as Markdown.
 *
 * Markdown rather than JSON because this one is meant to be *read* — it is two
 * years of things you thought about your fiancée, and a machine-readable copy of
 * that is not the useful artefact. The JSON lives in the ordinary backup file,
 * which is what a restore uses.
 *
 * Drafts are included and labelled as unpublished. This file never leaves the
 * device unless Eddie sends it somewhere, so there is nothing to withhold from
 * it — and an export that quietly dropped the unsent half would be worse than
 * useless as a record.
 */
export function dumpToMarkdown(dump, notes = null) {
  const lines = ['# The Daily Dump', '']

  const published = publishedEditions(dump)
  if (published.length) {
    lines.push('## Published editions', '')
    for (const edition of published) {
      lines.push(`### ${edition.date}${edition.headline ? ` — ${edition.headline}` : ''}`, '')
      for (const entry of entriesOf(dump, edition.date)) {
        lines.push(`- **${entry.category}** — ${entry.text}`)
      }
      if (edition.signoff) lines.push('', `> ${edition.signoff}`)
      lines.push('')
    }
  }

  const unsent = (dump?.entries ?? []).filter((entry) => entry.edition === null)
  if (unsent.length) {
    lines.push('## Not published', '')
    for (const entry of unsent.sort(byOrder)) {
      lines.push(`- **${entry.category}** — ${entry.text}`)
    }
    lines.push('')
  }

  if (notes?.items?.length) {
    lines.push('## Yasmine notes (private)', '')
    for (const type of ['ask', 'like', 'dislike']) {
      const items = notes.items.filter((item) => item.type === type)
      if (!items.length) continue
      lines.push(`### ${type}`, '')
      for (const item of items) {
        lines.push(`- [${item.status === 'done' ? 'x' : ' '}] ${item.text}${item.note ? ` — ${item.note}` : ''}`)
      }
      lines.push('')
    }
  }

  return lines.join('\n')
}

export function downloadDumpExport(dump, notes, now = new Date()) {
  if (typeof document === 'undefined') return
  const blob = new Blob([dumpToMarkdown(dump, notes)], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `daily-dump-${dayKey(now)}.md`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ---------------------------------------------------------------------------
// What the server is allowed to see
// ---------------------------------------------------------------------------

/**
 * The published editions, in the shape the paper functions take.
 *
 * This is the *only* path from this store to the network, and it filters on
 * `publishedAt` before anything else happens. A draft cannot reach the server
 * by any route, including a bug in the caller, because an unpublished edition
 * never appears in this list.
 */
export function publishableDoc(dump, now = new Date()) {
  void now
  return publishedEditions(dump).map((edition) => ({
    date: edition.date,
    headline: edition.headline,
    signoff: edition.signoff,
    published_at: new Date(edition.publishedAt).toISOString(),
    entries: entriesOf(dump, edition.date).map((entry) => ({
      id: entry.id,
      text: entry.text,
      category: entry.category,
      at: new Date(entry.at).toISOString(),
    })),
  }))
}
