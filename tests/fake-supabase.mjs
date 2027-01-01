// A stand-in for the two Postgres functions in supabase/schema.sql.
//
// The point is to exercise the real request shapes — real fetch, real CORS
// preflight, real JSON — rather than mocking the client out. If the client
// talks to this correctly it will talk to PostgREST correctly, because this
// implements the same contract.

import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'

export function startFakeSupabase() {
  const households = new Map() // id -> key
  const readerKeys = new Map() // id -> the paper's read-only key
  const resets = new Map() // id -> instant the household last started over
  const completions = new Map() // id -> Map("task|at" -> {task_id, at, by})
  const state = new Map() // id -> { doc, updated_at }
  const editions = new Map() // id -> Map(date -> edition row)
  const seen = []

  const server = createServer((req, res) => {
    const send = (code, body) => {
      res.writeHead(code, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      })
      res.end(JSON.stringify(body))
    }

    if (req.method === 'OPTIONS') return send(204, null)
    // Which functions got called, in order — the fastest way to work out why
    // a sync did or didn't do what a suite expected.
    seen.push(req.url.split('/rpc/')[1] ?? req.url)

    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      let body = {}
      try {
        body = JSON.parse(raw || '{}')
      } catch {
        return send(400, { message: 'bad json' })
      }

      if (req.url.endsWith('/rpc/hm_create_household')) {
        if (!body.p_key || body.p_key.length < 24) {
          return send(400, { message: 'key must be at least 24 characters' })
        }
        const id = randomUUID()
        households.set(id, body.p_key)
        completions.set(id, new Map())
        return send(200, id) // PostgREST returns a bare scalar
      }

      if (req.url.endsWith('/rpc/hm_sync')) {
        const { p_household: id, p_key: key, p_events, p_state, p_state_updated_at } = body
        if (!households.has(id) || households.get(id) !== key) {
          return send(400, { message: 'unknown household' })
        }

        const rows = completions.get(id)
        const resetAt = resets.get(id) ?? null
        for (const event of p_events ?? []) {
          if (!event?.task_id || !event?.at) continue
          const at = new Date(event.at).toISOString()
          // Anything from before the household started over is refused, the
          // same as the guard in supabase/schema.sql.
          if (resetAt && new Date(at).getTime() <= resetAt) continue
          const natural = `${event.task_id}|${at}` // the composite primary key
          if (!rows.has(natural)) {
            rows.set(natural, { task_id: event.task_id, at, by: event.by || null })
          }
        }

        if (p_state) {
          const incoming = p_state_updated_at ? new Date(p_state_updated_at).getTime() : Date.now()
          const existing = state.get(id)
          if (!existing || existing.updated_at < incoming) {
            state.set(id, { doc: p_state, updated_at: incoming })
          }
        }

        const stored = state.get(id)
        return send(200, {
          completions: [...rows.values()],
          state: stored?.doc ?? {},
          state_updated_at: stored ? new Date(stored.updated_at).toISOString() : null,
          reset_at: resetAt ? new Date(resetAt).toISOString() : null,
        })
      }

      if (req.url.endsWith('/rpc/hm_reset')) {
        const { p_household: id, p_key: key } = body
        if (!households.has(id) || households.get(id) !== key) {
          return send(400, { message: 'unknown household' })
        }
        // Completions only — the state doc holds the rooms and tasks a reset is
        // meant to keep. Same contract as supabase/schema.sql.
        const rows = completions.get(id)
        const deleted = rows.size
        rows.clear()
        resets.set(id, Date.now())
        return send(200, { deleted })
      }

      // --- the paper ---------------------------------------------------
      //
      // The two key checks below are the point of having these here at all:
      // hm_publish_paper takes the household key and hm_read_paper takes the
      // reader key, and neither accepts the other. That is the boundary the
      // whole feature rests on, so the suite gets to try crossing it for real
      // rather than being told it holds.

      if (req.url.endsWith('/rpc/hm_publish_paper')) {
        const { p_household: id, p_key: key, p_reader_key: reader, p_editions } = body
        if (!households.has(id) || households.get(id) !== key) {
          return send(400, { message: 'unknown household' })
        }
        if (reader && reader.length >= 24) readerKeys.set(id, reader)

        const rows = new Map()
        for (const edition of p_editions ?? []) {
          if (!edition?.date) continue
          rows.set(edition.date, {
            date: edition.date,
            headline: edition.headline ?? '',
            signoff: edition.signoff ?? '',
            entries: edition.entries ?? [],
            published_at: edition.published_at ?? new Date().toISOString(),
          })
        }
        // Replaced wholesale, so an unpublished edition simply isn't in the
        // list any more — same contract as supabase/schema.sql.
        editions.set(id, rows)
        return send(200, { published: rows.size })
      }

      if (req.url.endsWith('/rpc/hm_read_paper')) {
        const { p_household: id, p_reader_key: reader } = body
        // Note what is NOT accepted here: the household key. A reader can only
        // ever be a reader.
        if (!readerKeys.has(id) || readerKeys.get(id) !== reader) {
          return send(400, { message: 'unknown paper' })
        }
        const rows = [...(editions.get(id)?.values() ?? [])]
        return send(200, rows.sort((a, b) => (a.date < b.date ? 1 : -1)))
      }

      return send(404, { message: 'no such function' })
    })
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({
        url: `http://127.0.0.1:${port}`,
        stop: () => new Promise((done) => server.close(done)),
        households,
        readerKeys,
        completions,
        state,
        editions,
        resets,
        seen,
      })
    })
  })
}
