import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Newspaper } from 'lucide-react'
import { CATEGORIES, DEFAULT_CATEGORY, paperName } from '../config/dump.js'
import { MAX_TEXT, draftsFor } from '../lib/dump.js'
import { useTheme } from '../theme/ThemeProvider.jsx'
import { useDump } from '../state/DumpProvider.jsx'

/**
 * The ten-second screen.
 *
 * Everything here is in service of one number: the time between the home-screen
 * icon and a saved thought. So the box is focused on mount, the category
 * defaults rather than asking, Save writes to localStorage and returns, and the
 * box clears itself so the next thought needs no navigation at all.
 *
 * Three things are deliberately absent:
 *
 *   * **No confirmation step.** A saved thought is a draft; nothing has been
 *     sent to anybody, so there is nothing to be sure about.
 *   * **No network.** Writing is local and immediate — the same rule as tapping
 *     Log. This works in the car, which is where half of these get written.
 *   * **No voice button.** `webkitSpeechRecognition` streams audio to Apple's
 *     or Google's servers, and design rule 6 says nothing leaves the device
 *     without being asked for out loud. The keyboard's own mic key does the
 *     same job and is the user's choice rather than the app's.
 */
export default function CaptureScreen({ onBack, onOpenEdition }) {
  const { theme, copy } = useTheme()
  const { dump, addEntry } = useDump()
  const [text, setText] = useState('')
  const [category, setCategory] = useState(DEFAULT_CATEGORY)
  const [saved, setSaved] = useState(0)
  const boxRef = useRef(null)
  const savedTimer = useRef(null)

  // Ready to type the moment the screen exists. This is the feature.
  useEffect(() => {
    boxRef.current?.focus()
  }, [])

  useEffect(() => () => clearTimeout(savedTimer.current), [])

  const waiting = draftsFor(dump).length

  const save = () => {
    const clean = text.trim()
    if (!clean) return
    addEntry(clean, category)
    setText('')
    // Category sticks: three appreciations in a row is a normal evening.
    setSaved((n) => n + 1)
    clearTimeout(savedTimer.current)
    savedTimer.current = setTimeout(() => setSaved(0), 1800)
    boxRef.current?.focus()
  }

  const onKeyDown = (event) => {
    // A hardware keyboard gets the shortcut; the on-screen one gets the button.
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      save()
    }
  }

  return (
    <div className="pb-10">
      <header className="flex items-center gap-3 py-4">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            style={{ background: 'var(--surface-2)', color: 'var(--ink-2)' }}
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold" style={{ color: 'var(--ink)' }}>
            {paperName(theme.id)}
          </h1>
          <p className="truncate text-sm" style={{ color: 'var(--ink-2)' }}>
            {copy.dumpTagline}
          </p>
        </div>
      </header>

      <div className="panel p-4">
        <label className="label" htmlFor="dump-box">
          On your mind
        </label>
        <textarea
          id="dump-box"
          ref={boxRef}
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, MAX_TEXT))}
          onKeyDown={onKeyDown}
          rows={5}
          enterKeyHint="enter"
          // 16px or iOS zooms the page on focus — see the mobile note in CLAUDE.md.
          className="field mt-1 w-full resize-none"
          style={{ fontSize: '16px', lineHeight: 1.5 }}
          placeholder="Anything. She'll see it when you publish, not before."
        />

        <fieldset className="mt-3">
          <legend className="label mb-1.5">Filed under</legend>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((chip) => {
              const on = chip.id === category
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setCategory(chip.id)}
                  aria-pressed={on}
                  className="h-9 rounded-full px-3 text-xs font-semibold"
                  style={{
                    background: on ? 'var(--accent)' : 'var(--surface-2)',
                    color: on ? 'var(--accent-ink)' : 'var(--ink-2)',
                    border: `1px solid ${on ? 'var(--accent)' : 'var(--line)'}`,
                  }}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <button
          type="button"
          onClick={save}
          disabled={!text.trim()}
          className="btn-primary mt-4 h-14 w-full text-base"
          style={{ opacity: text.trim() ? 1 : 0.5 }}
        >
          {saved ? (
            <span className="inline-flex items-center gap-2">
              <Check size={18} aria-hidden="true" /> Saved
            </span>
          ) : (
            'Save it'
          )}
        </button>

        {/* A live region so a screen reader hears the save without moving focus
            off the box — the point is to keep typing. */}
        <p role="status" aria-live="polite" className="sr-only">
          {saved ? `Saved. ${waiting} waiting for today's edition.` : ''}
        </p>
      </div>

      <button
        type="button"
        onClick={onOpenEdition}
        className="panel mt-3 flex w-full items-center gap-3 p-4 text-left"
      >
        <Newspaper size={18} aria-hidden="true" style={{ color: 'var(--ink-2)' }} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Today&apos;s edition
          </span>
          <span className="block text-xs" style={{ color: 'var(--ink-2)' }}>
            {waiting === 0
              ? 'Nothing waiting yet'
              : `${waiting} ${waiting === 1 ? 'thing' : 'things'} waiting — not sent yet`}
          </span>
        </span>
      </button>
    </div>
  )
}
