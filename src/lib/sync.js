// Sharing a household between two phones.
//
// Local-first, always: every Log button writes to this device's localStorage
// immediately and syncing happens afterwards. That is what keeps the app usable
// at the chicken coop with no signal — nothing waits on the network.
//
// Completions are append-only events keyed by (task, instant), so merging is a
// union with no conflicts: two phones logging while offline both arrive, and
// pushing the same event twice changes nothing. Settings (rooms, names, the
// roster) are a single document where the newest write wins.

import { syncEndpoint } from '../config/sync.js'
import { timeOf } from './storage.js'

const LINK_KEY = 'home-maintenance-dashboard/sync/v1'

// ---------------------------------------------------------------------------
// The link this device holds
// ---------------------------------------------------------------------------

export const emptyLink = { householdId: null, key: null, lastSyncAt: null, resetAt: null }

export function loadLink() {
  if (typeof window === 'undefined') return emptyLink
  try {
    const raw = window.localStorage.getItem(LINK_KEY)
    if (!raw) return emptyLink
    const parsed = JSON.parse(raw)
    if (typeof parsed?.householdId !== 'string' || typeof parsed?.key !== 'string') return emptyLink
    return {
      householdId: parsed.householdId,
      key: parsed.key,
      lastSyncAt: Number.isFinite(parsed.lastSyncAt) ? parsed.lastSyncAt : null,
      // The last household-wide reset this device has already applied.
      resetAt: Number.isFinite(parsed.resetAt) ? parsed.resetAt : null,
    }
  } catch {
    return emptyLink
  }
}

export function saveLink(link) {
  if (typeof window === 'undefined') return
  try {
    if (!link?.householdId) window.localStorage.removeItem(LINK_KEY)
    else window.localStorage.setItem(LINK_KEY, JSON.stringify(link))
  } catch {
    // Private browsing — sharing just won't stick.
  }
}

/** 160 bits of randomness, in a form that survives being put in a URL. */
export function generateKey() {
  const bytes = new Uint8Array(20)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

// ---------------------------------------------------------------------------
// Talking to Supabase (plain PostgREST, no SDK)
// ---------------------------------------------------------------------------

async function rpc(name, body, { signal } = {}) {
  const { url, anonKey } = syncEndpoint()
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
    body: JSON.stringify(body),
    signal,
  })

  if (!response.ok) {
    let detail = ''
    try {
      detail = (await response.json())?.message ?? ''
    } catch {
      // no body, keep the status
    }
    throw new Error(detail || `Sync failed (${response.status})`)
  }
  return response.json()
}

export async function createHousehold(key, options) {
  const id = await rpc('hm_create_household', { p_key: key }, options)
  // PostgREST returns a bare scalar for a scalar-returning function.
  return typeof id === 'string' ? id : id?.hm_create_household
}

export async function pushAndPull({ householdId, key, events, state, stateUpdatedAt }, options) {
  return rpc(
    'hm_sync',
    {
      p_household: householdId,
      p_key: key,
      p_events: events ?? [],
      p_state: state ?? null,
      p_state_updated_at: stateUpdatedAt ? new Date(stateUpdatedAt).toISOString() : null,
    },
    options,
  )
}

/**
 * Clear the household's completions on the server.
 *
 * Needed because hm_sync merges by union: a phone that wipes itself and then
 * syncs is handed its own history straight back. Without this a reset silently
 * undoes itself, which is worse than not offering one.
 *
 * Throws a recognisable error when the household predates this function, so the
 * UI can say "re-run supabase/schema.sql" rather than a raw Postgres message.
 */
export async function resetHousehold({ householdId, key }, options) {
  try {
    return await rpc('hm_reset', { p_household: householdId, p_key: key }, options)
  } catch (error) {
    if (/hm_reset|404|not find|does not exist/i.test(error.message)) {
      const problem = new Error(
        'The shared copy still has this history. Re-run supabase/schema.sql in the Supabase SQL editor, then reset again.',
      )
      problem.code = 'no-reset-function'
      throw problem
    }
    throw error
  }
}

// ---------------------------------------------------------------------------
// The paper
// ---------------------------------------------------------------------------

/**
 * Replace the household's published editions, and mint or keep the reader key.
 *
 * The whole published set goes up each time rather than a diff, because only one
 * device ever publishes and a wholesale replace is what makes unpublishing an
 * edition simply leaving it out. See the note in supabase/schema.sql.
 *
 * Only `publishableDoc()` in src/lib/dump.js builds the argument, and it filters
 * on `publishedAt` first — a draft has no route to this function.
 */
export async function publishPaper({ householdId, key, readerKey, editions }, options) {
  try {
    return await rpc(
      'hm_publish_paper',
      {
        p_household: householdId,
        p_key: key,
        p_reader_key: readerKey ?? null,
        p_editions: editions ?? [],
      },
      options,
    )
  } catch (error) {
    if (/hm_publish_paper|404|not find|does not exist/i.test(error.message)) {
      const problem = new Error(
        'The shared copy does not know about editions yet. Re-run supabase/schema.sql in the Supabase SQL editor, then publish again.',
      )
      problem.code = 'no-paper-function'
      throw problem
    }
    throw error
  }
}

/** Her side. The reader key reaches exactly this function and nothing else. */
export async function readPaper({ householdId, readerKey }, options) {
  return rpc('hm_read_paper', { p_household: householdId, p_reader_key: readerKey }, options)
}

// ---------------------------------------------------------------------------
// Turning local data into events and back
// ---------------------------------------------------------------------------

/** Flatten the local completions map into the event shape the server takes. */
export function toEvents(log) {
  const events = []
  for (const [taskId, entries] of Object.entries(log?.completions ?? {})) {
    for (const entry of entries) {
      const at = timeOf(entry)
      if (!Number.isFinite(at)) continue
      events.push({ task_id: taskId, at: new Date(at).toISOString(), by: entry?.by ?? null })
    }
  }
  return events
}

/**
 * Union the server's completions into the local ones. Same task at the same
 * instant is the same event, so nothing duplicates however often this runs.
 *
 * `resetAt` is the one thing that ever removes an entry. Somebody in the
 * household started over, and a phone that was asleep at the time is otherwise
 * the one device still holding the history — and, because merging is a union,
 * the one that puts it all back on its next push. Anything logged *since* the
 * reset survives: a phone that was offline for a week keeps this week's work.
 */
export function mergeCompletions(localCompletions, remoteEvents, resetAt = null) {
  const merged = {}
  for (const [taskId, entries] of Object.entries(localCompletions ?? {})) {
    const kept = resetAt ? entries.filter((entry) => timeOf(entry) > resetAt) : [...entries]
    if (kept.length) merged[taskId] = kept
  }

  for (const event of remoteEvents ?? []) {
    const taskId = event?.task_id
    const at = new Date(event?.at).getTime()
    if (!taskId || !Number.isFinite(at)) continue

    const entries = merged[taskId] ?? (merged[taskId] = [])
    if (entries.some((entry) => timeOf(entry) === at)) continue
    merged[taskId] = [...entries, event.by ? { at, by: event.by } : { at }]
  }

  for (const taskId of Object.keys(merged)) {
    merged[taskId].sort((a, b) => timeOf(b) - timeOf(a))
  }
  return merged
}

/**
 * The settings that belong to the household rather than to one phone.
 *
 * Two things are deliberately absent and must stay absent:
 *
 *   * **The Daily Dump.** Drafts stay on the device that wrote them until they
 *     are published, and published editions travel by `publishPaper()` above,
 *     into a table with its own read-only key. Putting them here would hand
 *     every draft to every phone in the household — which is the one thing the
 *     feature promises not to do.
 *   * **The private notes** (src/lib/yasmine.js). The household key is
 *     symmetric, so anything in this document is readable by both phones. Those
 *     notes are never sent anywhere; see the note at the top of that file.
 */
export function buildStateDoc({ names, custom, household, estate, away, places }) {
  return {
    names: names ?? {},
    custom: custom ?? null,
    household: household ?? null,
    estate: estate ?? null,
    away: away ?? null,
    // The town and the work address, but not today's scratch list — see the
    // note at the top of src/lib/daily.js for why that one stays put.
    places: places ?? null,
  }
}

// ---------------------------------------------------------------------------
// Share links
// ---------------------------------------------------------------------------

export function buildJoinLink(origin, { householdId, key }) {
  return `${origin}/#join=${householdId}.${key}`
}

/** Reads "#join=<uuid>.<key>" off the URL. Returns null when it isn't one. */
export function parseJoinHash(hash) {
  const match = /^#?\/?join=([0-9a-fA-F-]{36})\.([0-9a-f]{32,})$/.exec(hash ?? '')
  if (!match) return null
  return { householdId: match[1], key: match[2] }
}
