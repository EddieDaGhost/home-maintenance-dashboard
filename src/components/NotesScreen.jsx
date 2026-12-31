import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, Link2, Lock, Plus, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react'
import { notesOfType } from '../lib/yasmine.js'
import { useAreas } from '../state/AreasProvider.jsx'
import { useNames } from '../state/NamesProvider.jsx'
import { useDump } from '../state/DumpProvider.jsx'
import Sheet from './Sheet.jsx'

const TAB_LABELS = { ask: 'Asks', like: 'Likes', dislike: 'Dislikes' }
const TAB_ICONS = { ask: Check, like: ThumbsUp, dislike: ThumbsDown }

/**
 * Asks first, because that is what this screen is for and what it opens on.
 * Deliberately not the order of `TYPES` in the store: that one is storage, and
 * reordering it to suit a row of tabs would be the tail wagging the dog.
 */
const TAB_ORDER = ['ask', 'like', 'dislike']

/**
 * The private list — likes, dislikes, and the things she has asked for.
 *
 * The padlock at the top is not decoration, and it does not say "encrypted" or
 * "secure", because it isn't and it isn't. It says exactly what is true: this
 * list is on this phone and is never sent anywhere. See the note at the top of
 * src/lib/yasmine.js for why that is the only honest guarantee available in an
 * app whose household key is symmetric — a permission check would have been
 * easier to build and a lie to show.
 *
 * Linking an ask to a task is what puts the quiet "Yasmine asked" tag on the
 * priority screen. The link is a task id, so it survives every rename.
 */
export default function NotesScreen({ onBack }) {
  const { areas } = useAreas()
  const { nameFor } = useNames()
  const { notes, seedNotes, addNote, removeNote, toggleNote, linkTask, updateNote } = useDump()
  const [tab, setTab] = useState('ask')
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const [linking, setLinking] = useState(null)

  // The six he started with, once. `seeded` is what stops deleting them all
  // bringing them back on the next visit.
  useEffect(() => {
    if (!notes.seeded) seedNotes()
  }, [notes.seeded, seedNotes])

  const items = useMemo(() => {
    const list = notesOfType(notes, tab)
    // Open first, then done — a ticked ask is a record, not a reproach.
    return [...list].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1
      return b.at - a.at
    })
  }, [notes, tab])

  const taskOptions = useMemo(
    () =>
      areas.flatMap((area) =>
        (area.tasks ?? []).map((task) => ({
          id: task.id,
          label: `${nameFor(area)} · ${nameFor(task)}`,
        })),
      ),
    [areas, nameFor],
  )

  const labelForTask = (taskId) => taskOptions.find((option) => option.id === taskId)?.label ?? null

  const submit = () => {
    const clean = text.trim()
    if (!clean) return
    addNote({ text: clean, type: tab })
    setText('')
    setAdding(false)
  }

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
            Yasmine notes
          </h1>
          <p className="truncate text-sm" style={{ color: 'var(--ink-2)' }}>
            Just for you
          </p>
        </div>
      </header>

      <div
        className="mb-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs"
        style={{ background: 'var(--surface-2)', color: 'var(--ink-2)', border: '1px solid var(--line)' }}
      >
        <Lock size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
        <span>
          This list stays on this phone. It is never synced and never published — it is not in her
          paper and not in the household. It does travel in your backup file, so keep that private.
        </span>
      </div>

      <div className="flex gap-1.5" role="tablist" aria-label="Note type">
        {TAB_ORDER.map((type) => {
          const Icon = TAB_ICONS[type]
          const on = tab === type
          const count = notesOfType(notes, type).filter((item) => item.status === 'open').length
          return (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(type)}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold"
              style={{
                background: on ? 'var(--accent)' : 'var(--surface-2)',
                color: on ? 'var(--accent-ink)' : 'var(--ink-2)',
                border: `1px solid ${on ? 'var(--accent)' : 'var(--line)'}`,
              }}
            >
              <Icon size={14} aria-hidden="true" />
              {TAB_LABELS[type]}
              {count ? <span className="opacity-70">{count}</span> : null}
            </button>
          )
        })}
      </div>

      <ul className="mt-3 space-y-2">
        {items.map((item) => {
          const done = item.status === 'done'
          return (
            <li key={item.id} className="panel p-3">
              <div className="flex items-start gap-2">
                <button
                  type="button"
                  onClick={() => toggleNote(item.id)}
                  aria-pressed={done}
                  aria-label={done ? `Mark "${item.text}" as still open` : `Mark "${item.text}" done`}
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                  style={{
                    background: done ? 'var(--good-soft)' : 'transparent',
                    border: `1px solid ${done ? 'var(--good-line)' : 'var(--line)'}`,
                    color: 'var(--good-ink)',
                  }}
                >
                  {done ? <Check size={13} aria-hidden="true" /> : null}
                </button>
                <div className="min-w-0 flex-1">
                  <p
                    className="text-sm leading-snug"
                    style={{
                      color: done ? 'var(--ink-3)' : 'var(--ink)',
                      textDecoration: done ? 'line-through' : 'none',
                    }}
                  >
                    {item.text}
                  </p>
                  {item.taskId ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs" style={{ color: 'var(--ink-3)' }}>
                      <Link2 size={11} aria-hidden="true" />
                      {labelForTask(item.taskId) ?? 'a task that no longer exists'}
                    </p>
                  ) : null}
                  {item.note ? (
                    <p className="mt-1 text-xs" style={{ color: 'var(--ink-2)' }}>
                      {item.note}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-start gap-0.5">
                  {item.type === 'ask' ? (
                    <button
                      type="button"
                      onClick={() => setLinking(item)}
                      aria-label={`Link "${item.text}" to a task`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg"
                      style={{ color: item.taskId ? 'var(--accent)' : 'var(--ink-3)' }}
                    >
                      <Link2 size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => removeNote(item.id)}
                    aria-label={`Delete "${item.text}"`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg"
                    style={{ color: 'var(--ink-3)' }}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      {items.length === 0 ? (
        <p className="panel mt-3 p-6 text-center text-sm" style={{ color: 'var(--ink-2)' }}>
          Nothing in here yet.
        </p>
      ) : null}

      <button type="button" onClick={() => setAdding(true)} className="btn-secondary mt-3 h-12 w-full text-sm">
        <span className="inline-flex items-center gap-2">
          <Plus size={16} aria-hidden="true" /> Add {TAB_LABELS[tab].toLowerCase().replace(/s$/, '')}
        </span>
      </button>

      <Sheet
        open={adding}
        title={`Add ${TAB_LABELS[tab].toLowerCase().replace(/s$/, '')}`}
        onClose={() => setAdding(false)}
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setAdding(false)} className="btn-secondary h-12 flex-1">
              Cancel
            </button>
            <button type="button" onClick={submit} className="btn-primary h-12 flex-1">
              Add
            </button>
          </div>
        }
      >
        <label className="label" htmlFor="note-text">
          What is it
        </label>
        <input
          id="note-text"
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="field mt-1 w-full"
          style={{ fontSize: '16px' }}
          placeholder={tab === 'ask' ? 'Clear the garage' : 'Fresh flowers'}
        />
      </Sheet>

      <Sheet open={Boolean(linking)} title="Link to a task" onClose={() => setLinking(null)}>
        <p className="mb-3 text-sm" style={{ color: 'var(--ink-2)' }}>
          A linked ask shows a quiet “Yasmine asked” tag on the priority screen and scores above
          everything else.
        </p>
        <label className="label" htmlFor="note-task">
          Task
        </label>
        <select
          id="note-task"
          value={linking?.taskId ?? ''}
          onChange={(event) => {
            linkTask(linking.id, event.target.value || null)
            setLinking(null)
          }}
          className="field mt-1 w-full"
          style={{ fontSize: '16px' }}
        >
          <option value="">Not linked</option>
          {taskOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {linking?.note !== undefined ? (
          <>
            <label className="label mt-4 block" htmlFor="note-extra">
              Note (optional)
            </label>
            <input
              id="note-extra"
              type="text"
              defaultValue={linking?.note ?? ''}
              onBlur={(event) => updateNote(linking.id, { note: event.target.value })}
              className="field mt-1 w-full"
              style={{ fontSize: '16px' }}
              placeholder="Anything worth remembering"
            />
          </>
        ) : null}
      </Sheet>
    </div>
  )
}
