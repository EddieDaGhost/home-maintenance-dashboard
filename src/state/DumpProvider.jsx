import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import * as dumpStore from '../lib/dump.js'
import * as notesStore from '../lib/yasmine.js'

const DumpContext = createContext(null)

/**
 * The Daily Dump and the private notes, behind one provider.
 *
 * Both stores are on this device and stay there — neither goes through
 * `touching()`, because neither is in the settings document. Only *published*
 * editions ever reach the network, and they go by their own path
 * (`publishPaper()` in src/lib/sync.js), which AppShell calls after the local
 * write has already returned. Publishing never blocks on it.
 */
export function DumpProvider({ children }) {
  const [dump, setDump] = useState(dumpStore.loadDump)
  const [notes, setNotes] = useState(notesStore.loadNotes)

  useEffect(() => {
    dumpStore.saveDump(dump)
  }, [dump])

  useEffect(() => {
    notesStore.saveNotes(notes)
  }, [notes])

  const value = useMemo(
    () => ({
      dump,
      setDump,
      notes,
      setNotes,

      // --- capture ---
      addEntry: (text, category, now) => setDump((d) => dumpStore.addEntry(d, text, category, now)),
      updateEntry: (id, patch) => setDump((d) => dumpStore.updateEntry(d, id, patch)),
      removeEntry: (id) => setDump((d) => dumpStore.removeEntry(d, id)),
      holdEntry: (id, now) => setDump((d) => dumpStore.holdEntry(d, id, now)),
      releaseEntry: (id) => setDump((d) => dumpStore.releaseEntry(d, id)),
      moveEntry: (id, direction, now) => setDump((d) => dumpStore.moveEntry(d, id, direction, now)),

      // --- the edition ---
      setHeadline: (date, text) => setDump((d) => dumpStore.setHeadline(d, date, text)),
      setSignoff: (date, text) => setDump((d) => dumpStore.setSignoff(d, date, text)),
      unpublish: (date) => setDump((d) => dumpStore.unpublishEdition(d, date)),

      // --- her notification preferences ---
      setNotify: (on) => setDump((d) => dumpStore.setNotify(d, on)),
      setQuietHours: (from, to) => setDump((d) => dumpStore.setQuietHours(d, from, to)),

      // --- the private notes ---
      seedNotes: () => setNotes((n) => notesStore.seedNotes(n)),
      addNote: (fields) => setNotes((n) => notesStore.addNote(n, fields)),
      updateNote: (id, patch) => setNotes((n) => notesStore.updateNote(n, id, patch)),
      removeNote: (id) => setNotes((n) => notesStore.removeNote(n, id)),
      toggleNote: (id) => setNotes((n) => notesStore.toggleNote(n, id)),
      linkTask: (id, taskId) => setNotes((n) => notesStore.linkTask(n, id, taskId)),
    }),
    [dump, notes],
  )

  return <DumpContext.Provider value={value}>{children}</DumpContext.Provider>
}

export function useDump() {
  const context = useContext(DumpContext)
  if (!context) throw new Error('useDump must be used inside a DumpProvider')
  return context
}
