import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Link2,
  Pencil,
  Send,
  Trash2,
  Undo2,
} from 'lucide-react'
import { NUDGE_TEXT, categoryLabel, paperName } from '../config/dump.js'
import {
  MAX_HEADLINE,
  draftsFor,
  editionFor,
  entriesOf,
  heldEntries,
  isPublished,
  publishedEditions,
  shouldNudge,
} from '../lib/dump.js'
import { dayKey, longDate } from '../lib/date.js'
import { useTheme } from '../theme/ThemeProvider.jsx'
import { useDump } from '../state/DumpProvider.jsx'
import Sheet from './Sheet.jsx'

/**
 * Review, then publish.
 *
 * The screen's job is to make the boundary between "written" and "sent" obvious
 * at a glance, because that boundary is the entire feature. Everything above the
 * Publish button says *not sent yet* in one form or another, and the button is
 * the only thing on the screen that changes what she can see.
 *
 * Publishing twice is harmless: the edition is keyed by date, so a second press
 * re-publishes the same day rather than making another one.
 */
export default function EditionScreen({ onBack, onPublish, onUnpublish, onNudge, paperLink, sharing }) {
  const { theme } = useTheme()
  const dump = useDump()
  const [editing, setEditing] = useState(null)
  const [draftText, setDraftText] = useState('')
  const [showArchive, setShowArchive] = useState(false)

  const today = dayKey()
  const edition = editionFor(dump.dump, today)
  const published = isPublished(edition)
  const drafts = draftsFor(dump.dump)
  const held = heldEntries(dump.dump)
  const inEdition = entriesOf(dump.dump, today)
  const archive = useMemo(
    () => publishedEditions(dump.dump).filter((e) => e.date !== today),
    [dump.dump, today],
  )

  // What publishing will contain: the drafts, plus anything already in today's
  // edition if it has been published and added to since.
  const contents = published ? inEdition : [...inEdition, ...drafts]
  const nudge = shouldNudge(dump.dump.settings)

  const openEdit = (entry) => {
    setEditing(entry)
    setDraftText(entry.text)
  }

  const saveEdit = () => {
    if (editing) dump.updateEntry(editing.id, { text: draftText })
    setEditing(null)
  }

  const row = (entry, index, list, where) => (
    <li key={entry.id} className="flex items-start gap-2 py-2.5" style={{ borderTop: '1px solid var(--line)' }}>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug" style={{ color: 'var(--ink)' }}>
          {entry.text}
        </p>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-3)' }}>
          {categoryLabel(entry.category)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => dump.moveEntry(entry.id, 'up')}
          disabled={index === 0}
          aria-label={`Move "${entry.text.slice(0, 24)}" up`}
          className="flex h-9 w-9 items-center justify-center rounded-lg"
          style={{ color: 'var(--ink-3)', opacity: index === 0 ? 0.3 : 1 }}
        >
          <ChevronUp size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => dump.moveEntry(entry.id, 'down')}
          disabled={index === list.length - 1}
          aria-label={`Move "${entry.text.slice(0, 24)}" down`}
          className="flex h-9 w-9 items-center justify-center rounded-lg"
          style={{ color: 'var(--ink-3)', opacity: index === list.length - 1 ? 0.3 : 1 }}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => openEdit(entry)}
          aria-label={`Edit "${entry.text.slice(0, 24)}"`}
          className="flex h-9 w-9 items-center justify-center rounded-lg"
          style={{ color: 'var(--ink-3)' }}
        >
          <Pencil size={15} aria-hidden="true" />
        </button>
        {where === 'draft' ? (
          <button
            type="button"
            onClick={() => dump.holdEntry(entry.id)}
            aria-label={`Hold "${entry.text.slice(0, 24)}" for another day`}
            className="flex h-9 w-9 items-center justify-center rounded-lg"
            style={{ color: 'var(--ink-3)' }}
          >
            <CalendarClock size={15} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => dump.removeEntry(entry.id)}
          aria-label={`Delete "${entry.text.slice(0, 24)}"`}
          className="flex h-9 w-9 items-center justify-center rounded-lg"
          style={{ color: 'var(--ink-3)' }}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
    </li>
  )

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
            Today&apos;s edition
          </h1>
          <p className="truncate text-sm" style={{ color: 'var(--ink-2)' }}>
            {longDate(today)}
          </p>
        </div>
      </header>

      {/* The status line. Amber when there's something unsent — never red:
          nothing here is a failure, it's just not finished. */}
      <div
        className="mb-3 flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold"
        style={{
          background: published ? 'var(--good-soft)' : 'var(--attention-soft)',
          color: published ? 'var(--good-ink)' : 'var(--attention-ink)',
          border: `1px solid ${published ? 'var(--good-line)' : 'var(--attention-line)'}`,
        }}
      >
        {published ? <Eye size={14} aria-hidden="true" /> : <Clock size={14} aria-hidden="true" />}
        <span>
          {published
            ? `Live on her page${edition?.publishedAt ? `, published at ${new Date(edition.publishedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`
            : 'Not sent. Nothing here has left this phone.'}
        </span>
      </div>

      <div className="panel p-4">
        <label className="label" htmlFor="edition-headline">
          Headline (optional)
        </label>
        <input
          id="edition-headline"
          type="text"
          value={edition?.headline ?? ''}
          onChange={(event) => dump.setHeadline(today, event.target.value.slice(0, MAX_HEADLINE))}
          className="field mt-1 w-full"
          style={{ fontSize: '16px' }}
          placeholder="A title for the day"
        />

        <h2 className="section-title mt-4" style={{ color: 'var(--ink)' }}>
          {contents.length === 0
            ? 'Nothing in it yet'
            : `${contents.length} ${contents.length === 1 ? 'entry' : 'entries'}`}
        </h2>
        {contents.length ? (
          <ul className="mt-1">{contents.map((entry, i) => row(entry, i, contents, published ? 'edition' : 'draft'))}</ul>
        ) : (
          <p className="mt-1 text-sm" style={{ color: 'var(--ink-2)' }}>
            Write something on the capture screen and it turns up here.
          </p>
        )}

        <label className="label mt-4 block" htmlFor="edition-signoff">
          Sign-off (optional)
        </label>
        <input
          id="edition-signoff"
          type="text"
          value={edition?.signoff ?? ''}
          onChange={(event) => dump.setSignoff(today, event.target.value.slice(0, MAX_HEADLINE))}
          className="field mt-1 w-full"
          style={{ fontSize: '16px' }}
          placeholder="One line at the bottom"
        />
      </div>

      {held.length ? (
        <section className="panel mt-3 p-4">
          <h2 className="section-title" style={{ color: 'var(--ink)' }}>
            Held for another day
          </h2>
          <ul className="mt-1">
            {held.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center gap-2 py-2.5"
                style={{ borderTop: '1px solid var(--line)' }}
              >
                <p className="min-w-0 flex-1 text-sm" style={{ color: 'var(--ink-2)' }}>
                  {entry.text}
                </p>
                <button
                  type="button"
                  onClick={() => dump.releaseEntry(entry.id)}
                  className="btn-secondary h-9 shrink-0 px-3 text-xs"
                >
                  Bring back
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* The one button that changes what she can see. */}
      <div className="mt-4">
        {published ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onNudge?.()}
              disabled={!paperLink}
              className="btn-primary h-12 flex-1 text-sm"
              style={{ opacity: paperLink ? 1 : 0.5 }}
            >
              <span className="inline-flex items-center gap-2">
                <Send size={16} aria-hidden="true" /> Send the link again
              </span>
            </button>
            <button type="button" onClick={() => onUnpublish?.(today)} className="btn-secondary h-12 px-4 text-sm">
              <span className="inline-flex items-center gap-2">
                <Undo2 size={16} aria-hidden="true" /> Unpublish
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onPublish?.(today)}
            disabled={contents.length === 0}
            className="btn-primary h-14 w-full text-base"
            style={{ opacity: contents.length ? 1 : 0.5 }}
          >
            <span className="inline-flex items-center gap-2">
              <Send size={18} aria-hidden="true" /> Publish to {paperName(theme.id)}
            </span>
          </button>
        )}

        <p className="mt-2 text-center text-xs" style={{ color: 'var(--ink-3)' }}>
          {!sharing
            ? 'Turn on sharing in Settings to give her a link.'
            : published
              ? 'Edits show on her page the next time she opens it. Unpublishing takes the day back down.'
              : nudge.offer
                ? `Publishing opens your share sheet with “${NUDGE_TEXT}” and her link. You press send.`
                : nudge.reason === 'quiet'
                  ? 'Quiet hours — publishing will not offer to message her. The edition still goes live on her page.'
                  : 'Her message is turned off. The edition goes live on her page without one.'}
        </p>
      </div>

      {paperLink ? (
        <div className="panel mt-3 flex items-start gap-2 p-3">
          <Link2 size={15} aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: 'var(--ink-3)' }} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
              Her link
            </p>
            <p className="mt-0.5 break-all text-xs" style={{ color: 'var(--ink-2)' }}>
              {paperLink}
            </p>
          </div>
        </div>
      ) : null}

      {archive.length ? (
        <section className="mt-4">
          <button
            type="button"
            onClick={() => setShowArchive((open) => !open)}
            aria-expanded={showArchive}
            className="btn-secondary h-11 w-full text-sm"
          >
            {showArchive ? 'Hide' : `Past editions (${archive.length})`}
          </button>
          {showArchive ? (
            <ul className="panel mt-2 p-2">
              {archive.map((past) => (
                <li key={past.date} className="flex items-center gap-2 px-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                      {past.headline || longDate(past.date)}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--ink-3)' }}>
                      {entriesOf(dump.dump, past.date).length} entries · {past.date}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnpublish?.(past.date)}
                    className="btn-secondary h-9 shrink-0 px-3 text-xs"
                  >
                    Unpublish
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <Sheet
        open={Boolean(editing)}
        title="Edit entry"
        onClose={() => setEditing(null)}
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(null)} className="btn-secondary h-12 flex-1">
              Cancel
            </button>
            <button type="button" onClick={saveEdit} className="btn-primary h-12 flex-1">
              Save
            </button>
          </div>
        }
      >
        <label className="label" htmlFor="edit-entry-text">
          Entry
        </label>
        <textarea
          id="edit-entry-text"
          value={draftText}
          onChange={(event) => setDraftText(event.target.value)}
          rows={4}
          className="field mt-1 w-full resize-none"
          style={{ fontSize: '16px' }}
        />
        {published ? (
          <p className="mt-2 text-xs" style={{ color: 'var(--ink-2)' }}>
            This edition is published, so the change shows on her page the next time she opens it.
          </p>
        ) : null}
      </Sheet>

    </div>
  )
}
