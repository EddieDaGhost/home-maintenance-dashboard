import { useMemo, useState } from 'react'
import { ArrowLeft, ChevronDown, Heart, Snowflake } from 'lucide-react'
import { getTaskState } from '../lib/schedule.js'
import { isFreezing, priorityList } from '../lib/priority.js'
import { askedTaskIds } from '../lib/yasmine.js'
import { loadReading } from '../lib/forecast.js'
import { useTheme } from '../theme/ThemeProvider.jsx'
import { useNames } from '../state/NamesProvider.jsx'
import { useAreas } from '../state/AreasProvider.jsx'
import { useAway } from '../state/AwayProvider.jsx'
import { usePlaces } from '../state/PlacesProvider.jsx'
import { useDump } from '../state/DumpProvider.jsx'
import TaskCard from './TaskCard.jsx'

/** The Today screen shows six before offering the rest; so does this. */
const SHORTLIST = 6

/**
 * One list, ordered by a score you can read.
 *
 * The score is on the card, not in a tooltip and not in this file: every row can
 * be opened to show the exact components that put it where it is. A ranking
 * nobody can interrogate is an opinion with a number attached, and this one is
 * making a claim about somebody's marriage, so it had better show its working.
 *
 * Note what the ordering is built from. This screen never looks at a schedule or
 * a date — `getTaskState()` already did that, including every away and
 * fresh-start grace rule, and `priorityList()` only weights the answer. There is
 * exactly one definition of "waiting" in the app and this is not a second one.
 */
export default function PriorityScreen({ log, now, onLog, onUndo, onBack, readOnly }) {
  const { copy } = useTheme()
  const { nameFor } = useNames()
  const { areas } = useAreas()
  const { away } = useAway()
  const { places } = usePlaces()
  const { notes } = useDump()
  const [open, setOpen] = useState(null)
  const [showAll, setShowAll] = useState(false)

  const reading = useMemo(() => loadReading(places?.home), [places?.home])
  const freezing = isFreezing(reading)

  const rows = useMemo(() => {
    const states = {}
    for (const area of areas) {
      for (const task of area.tasks ?? []) {
        states[task.id] = getTaskState(task, log.completions[task.id] ?? [], now, away)
      }
    }
    return priorityList({ areas, states, askedIds: askedTaskIds(notes), reading })
  }, [areas, log, now, away, notes, reading])

  // Same rule as the Today screen: a fresh phone has everything due, and
  // thirteen cards is the wall this app exists to avoid. Nothing is hidden —
  // it just isn't the first thing you see. The whole point of ranking is that
  // the top of the list is the part worth reading.
  const shown = showAll ? rows : rows.slice(0, SHORTLIST)
  const rest = rows.length - shown.length

  return (
    <div className="pb-10">
      <header className="flex items-center gap-3 py-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
          style={{ background: 'var(--surface-2)', color: 'var(--ink-2)' }}
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold" style={{ color: 'var(--ink)' }}>
            {copy.priorityTitle}
          </h1>
          <p className="truncate text-sm" style={{ color: 'var(--ink-2)' }}>
            Ordered by a score you can open up
          </p>
        </div>
      </header>

      {freezing ? (
        <div
          className="mb-3 flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold"
          style={{
            background: 'var(--attention-soft)',
            color: 'var(--attention-ink)',
            border: '1px solid var(--attention-line)',
          }}
        >
          <Snowflake size={14} aria-hidden="true" />
          <span>Freezing out — anything with water in it is worth a look first.</span>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <div className="panel p-6 text-center">
          <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            {copy.priorityEmpty}
          </p>
          <p className="mt-1 text-sm" style={{ color: 'var(--ink-2)' }}>
            Nothing is waiting and nothing has been asked for. That is the whole list.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {shown.map((row, position) => (
            <li key={row.task.id}>
              <div className="panel overflow-hidden">
                <div className="flex items-center gap-2 px-3 pt-3">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold"
                    style={{ background: 'var(--surface-2)', color: 'var(--ink-2)' }}
                  >
                    {position + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs" style={{ color: 'var(--ink-3)' }}>
                    {nameFor(row.area)}
                  </span>
                  {row.asked ? (
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold"
                      style={{
                        background: 'var(--good-soft)',
                        color: 'var(--good-ink)',
                        border: '1px solid var(--good-line)',
                      }}
                    >
                      <Heart size={9} aria-hidden="true" /> Yasmine asked
                    </span>
                  ) : null}
                </div>

                <div className="px-1 pb-1">
                  <TaskCard
                    task={row.task}
                    state={row.state}
                    entries={log.completions[row.task.id] ?? []}
                    onLog={onLog}
                    onUndo={onUndo}
                    readOnly={readOnly}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(open === row.task.id ? null : row.task.id)}
                  aria-expanded={open === row.task.id}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-[0.6875rem]"
                  style={{ borderTop: '1px solid var(--line)', color: 'var(--ink-3)' }}
                >
                  <span>Score {row.score}</span>
                  <span className="inline-flex items-center gap-1">
                    why
                    <ChevronDown
                      size={12}
                      aria-hidden="true"
                      style={{ transform: open === row.task.id ? 'rotate(180deg)' : 'none' }}
                    />
                  </span>
                </button>

                {open === row.task.id ? (
                  <ul className="px-3 pb-3" style={{ borderTop: '1px solid var(--line)' }}>
                    {row.reasons.map((reason) => (
                      <li
                        key={reason.label}
                        className="flex items-center justify-between gap-3 pt-2 text-xs"
                      >
                        <span style={{ color: 'var(--ink-2)' }}>{reason.label}</span>
                        <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>
                          +{reason.points}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {rest > 0 ? (
        <button type="button" onClick={() => setShowAll(true)} className="btn-secondary mt-3 h-12 w-full text-sm">
          Show the other {rest}
        </button>
      ) : null}
    </div>
  )
}
