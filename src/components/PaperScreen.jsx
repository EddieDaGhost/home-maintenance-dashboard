import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, WifiOff } from 'lucide-react'
import { categoryLabel, paperName } from '../config/dump.js'
import { loadPaper, markSeen, normalizeEditions, savePaper } from '../lib/paper.js'
import { readPaper } from '../lib/sync.js'
import { longDate } from '../lib/date.js'
import { useTheme } from '../theme/ThemeProvider.jsx'

/**
 * Yasmine's newspaper. Read-only, and the only screen in the app she ever sees.
 *
 * Four things about it are deliberate:
 *
 *   * **It is answered before the device-claim gate**, like the WiFi page. She
 *     opens it on her own phone, which has never seen this app and is not being
 *     set up — "claim this device" would be the wrong question entirely.
 *   * **It paints from cache first**, then refreshes behind. With no signal she
 *     gets the last edition she read instead of a spinner, which is the same
 *     promise the forecast makes one screen over.
 *   * **It can only ever show published editions.** Not because this component
 *     filters them — because the reader key it holds is accepted by exactly one
 *     database function, which returns published editions and nothing else. A
 *     bug in this file cannot leak a draft; there is no draft within reach.
 *   * **It asks to be left out of search.** The content arrives from a POST and
 *     is never in the served HTML, so there is nothing for a crawler to find in
 *     the first place — but the meta tag says so out loud as well.
 */
export default function PaperScreen({ householdId, readerKey }) {
  const { theme } = useTheme()
  const cached = useMemo(() => loadPaper(householdId), [householdId])
  const [editions, setEditions] = useState(() => normalizeEditions(cached?.editions))
  const [at, setAt] = useState(cached?.at ?? null)
  const [index, setIndex] = useState(0)
  const [offline, setOffline] = useState(false)

  // Nothing here should be indexed, and nothing here should follow a link out.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow, noarchive'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    let cancelled = false

    const refresh = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setOffline(true)
        return
      }
      try {
        const rows = await readPaper({ householdId, readerKey })
        if (cancelled) return
        const fresh = normalizeEditions(rows)
        setEditions(fresh)
        setAt(Date.now())
        setOffline(false)
        savePaper(householdId, fresh)
      } catch {
        // The cache is already on screen. Saying "couldn't refresh" over a page
        // she can read is noise, so the quiet marker below is the whole report.
        if (!cancelled) setOffline(true)
      }
    }

    refresh()
    return () => {
      cancelled = true
    }
  }, [householdId, readerKey])

  const edition = editions[index] ?? null

  useEffect(() => {
    if (edition?.date) markSeen(edition.date)
  }, [edition?.date])

  if (!editions.length) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center py-16 text-center">
        <h1 className="paper-masthead" style={{ color: 'var(--ink)' }}>
          {paperName(theme.id)}
        </h1>
        <p className="mt-3 max-w-xs text-sm" style={{ color: 'var(--ink-2)' }}>
          {offline
            ? 'No signal, and nothing saved on this phone yet. It will be here when you have a bar or two.'
            : 'Nothing published yet. This is where it will be.'}
        </p>
      </div>
    )
  }

  return (
    <article className="pb-16">
      <header className="pt-10 pb-5 text-center">
        <h1 className="paper-masthead" style={{ color: 'var(--ink)' }}>
          {paperName(theme.id)}
        </h1>
        <p
          className="mt-2 text-[0.6875rem] font-semibold tracking-[0.18em] uppercase"
          style={{ color: 'var(--ink-3)' }}
        >
          {longDate(edition.date)}
        </p>
        <div className="mx-auto mt-4 h-px w-16" style={{ background: 'var(--line)' }} />
      </header>

      {edition.headline ? (
        <h2 className="paper-headline px-1 text-center" style={{ color: 'var(--ink)' }}>
          {edition.headline}
        </h2>
      ) : null}

      <div className="mt-6 space-y-5 px-1">
        {edition.entries.map((entry) => (
          <section key={entry.id || entry.text}>
            <p
              className="mb-1 text-[0.625rem] font-semibold tracking-[0.16em] uppercase"
              style={{ color: 'var(--ink-3)' }}
            >
              {categoryLabel(entry.category)}
            </p>
            <p className="paper-body" style={{ color: 'var(--ink)' }}>
              {entry.text}
            </p>
          </section>
        ))}
      </div>

      {edition.signoff ? (
        <>
          <div className="mx-auto mt-8 h-px w-16" style={{ background: 'var(--line)' }} />
          <p className="paper-signoff mt-5 px-1 text-center" style={{ color: 'var(--ink-2)' }}>
            {edition.signoff}
          </p>
        </>
      ) : null}

      {/* The archive, as two arrows rather than a date picker: she is reading,
          not searching, and "the one before this" is the only move she needs. */}
      <nav className="mt-10 flex items-center gap-2" aria-label="Past editions">
        <button
          type="button"
          onClick={() => setIndex((i) => Math.min(editions.length - 1, i + 1))}
          disabled={index >= editions.length - 1}
          className="btn-secondary h-12 flex-1 text-sm"
          style={{ opacity: index >= editions.length - 1 ? 0.4 : 1 }}
        >
          <span className="inline-flex items-center gap-1.5">
            <ChevronLeft size={16} aria-hidden="true" /> Earlier
          </span>
        </button>
        <button
          type="button"
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          className="btn-secondary h-12 flex-1 text-sm"
          style={{ opacity: index === 0 ? 0.4 : 1 }}
        >
          <span className="inline-flex items-center gap-1.5">
            Later <ChevronRight size={16} aria-hidden="true" />
          </span>
        </button>
      </nav>

      <p className="mt-4 text-center text-[0.6875rem]" style={{ color: 'var(--ink-3)' }}>
        {index + 1} of {editions.length}
        {offline && at ? (
          <span className="ml-2 inline-flex items-center gap-1">
            <WifiOff size={11} aria-hidden="true" /> saved copy
          </span>
        ) : null}
      </p>
    </article>
  )
}
