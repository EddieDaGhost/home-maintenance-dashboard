import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadCalendar } from './lib/calendar.js'
import { loadLog, logCompletion, saveLog, undoLastCompletion } from './lib/storage.js'
import { ThemeProvider, useTheme } from './theme/ThemeProvider.jsx'
import { NamesProvider, useNames } from './state/NamesProvider.jsx'
import { AreasProvider, useAreas } from './state/AreasProvider.jsx'
import { PeopleProvider, usePeople } from './state/PeopleProvider.jsx'
import { EstateProvider, useEstate } from './state/EstateProvider.jsx'
import { AwayProvider, useAway } from './state/AwayProvider.jsx'
import { PlacesProvider, usePlaces } from './state/PlacesProvider.jsx'
import { downloadBackup, parseBackup } from './lib/backup.js'
import { emptyHouse, hardReset } from './lib/reset.js'
import { claimDevice, loadDevice, looksSetUp } from './lib/device.js'
import { loadNotes, saveNotes } from './lib/notes.js'
import { parseJoinHash, publishPaper } from './lib/sync.js'
import { publishEdition, publishableDoc, shouldNudge, unpublishEdition } from './lib/dump.js'
import {
  buildPaperLink,
  generateReaderKey,
  loadReaderKey,
  nudge as sendNudge,
  parsePaperHash,
  saveReaderKey,
} from './lib/paper.js'
import { NUDGE_TEXT } from './config/dump.js'
import { useSync } from './state/useSync.js'
import { DumpProvider, useDump } from './state/DumpProvider.jsx'
import Welcome from './components/Welcome.jsx'
import Dashboard from './components/Dashboard.jsx'
import AreaView from './components/AreaView.jsx'
import EstateScreen from './components/EstateScreen.jsx'
import SettingsScreen from './components/SettingsScreen.jsx'
import TodayScreen from './components/TodayScreen.jsx'
import WifiScreen from './components/WifiScreen.jsx'
import CaptureScreen from './components/CaptureScreen.jsx'
import EditionScreen from './components/EditionScreen.jsx'
import NotesScreen from './components/NotesScreen.jsx'
import PaperScreen from './components/PaperScreen.jsx'
import PriorityScreen from './components/PriorityScreen.jsx'
import SpaceBackdrop from './components/SpaceBackdrop.jsx'

/** The NFC tags point at "#litter", "#kitchen", etc. Anything else = home. */
function hashAreaId() {
  if (typeof window === 'undefined') return null
  return window.location.hash.replace(/^#\/?/, '').trim().toLowerCase() || null
}

/**
 * The one hash that isn't a room: the sticker by the door.
 *
 * Reserved rather than looked up in the room list, so somebody who names a room
 * "WiFi" gets their room and this still works — and so it can be answered
 * before the welcome screen, which is the whole point of it.
 */
export const WIFI_HASH = 'wifi'

/**
 * The capture screen's own hash, reserved the same way and for the same reason:
 * a home-screen shortcut to "#dump" opens straight into the text box, which is
 * what keeps capture under ten seconds. A room called "Dump" still gets its own
 * page, because this is matched before the room list rather than inside it.
 */
export const DUMP_HASH = 'dump'

function AppShell() {
  const { theme, copy } = useTheme()
  const { names, setNames } = useNames()
  const { areas, areasById, allTasks, custom, setCustom } = useAreas()
  const { activeId, household, setHousehold } = usePeople()
  const { estate, setEstate } = useEstate()
  const { away, setAway } = useAway()
  const { places, setPlaces, daily, setDaily } = usePlaces()
  const dumpState = useDump()
  const [log, setLog] = useState(loadLog)
  const [device, setDevice] = useState(loadDevice)
  const sync = useSync({
    log,
    setLog,
    names,
    setNames,
    custom,
    setCustom,
    household,
    setHousehold,
    estate,
    setEstate,
    away,
    setAway,
    places,
    setPlaces,
  })
  const [previewing, setPreviewing] = useState(false)
  // Not a URL hash: hashes are NFC area ids, and #join= is already taken.
  const [estateOpen, setEstateOpen] = useState(false)
  const [todayOpen, setTodayOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [editionOpen, setEditionOpen] = useState(false)
  const [priorityOpen, setPriorityOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [areaId, setAreaId] = useState(hashAreaId)
  // Her link, read off the URL once. Kept in state rather than re-parsed on
  // every render so the page doesn't rebuild itself as the hash is cleaned up.
  const [paperInvite] = useState(() =>
    typeof window === 'undefined' ? null : parsePaperHash(window.location.hash),
  )
  // The dashboard note. A per-device preference like the look, so it is not in
  // the sync document or the backup — see the note at the top of lib/notes.js.
  // `noteShuffle` counts taps on the note and is deliberately not persisted:
  // the day's note is what you come back to.
  const [notes, setNotes] = useState(loadNotes)
  const [noteShuffle, setNoteShuffle] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  // An invite link from the other phone: join, then get out of the URL so the
  // key isn't sitting in the address bar or the back button.
  useEffect(() => {
    const claimJoinLink = () => {
      const invite = parseJoinHash(window.location.hash)
      if (!invite) return false
      sync.joinHousehold(invite.householdId, invite.key)
      setDevice(claimDevice())
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      setAreaId(null)
      showToast('Joined the household')
      return true
    }
    claimJoinLink()
    window.addEventListener('hashchange', claimJoinLink)
    return () => window.removeEventListener('hashchange', claimJoinLink)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync.joinHousehold])

  // Follow the URL hash, which is how an NFC tap lands on a specific area.
  useEffect(() => {
    const onHashChange = () => {
      // Neither of these is a room id: one is an invite, the other is her paper.
      if (parseJoinHash(window.location.hash)) return
      if (parsePaperHash(window.location.hash)) return
      setAreaId(hashAreaId())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // Keep statuses honest as the clock rolls past midnight or into the weekend.
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 60 * 1000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNow(new Date())
        setLog(loadLog())
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    saveLog(log)
  }, [log])

  useEffect(() => {
    saveNotes(notes)
  }, [notes])

  // A device with data on it already belongs to someone — never greet them as a
  // visitor just because the welcome screen didn't exist when they set up.
  useEffect(() => {
    if (device.claimed) return
    if (looksSetUp({ log, names, custom, household })) setDevice(claimDevice())
  }, [device.claimed, log, names, custom, household])

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  /**
   * Her link, if there is one to give.
   *
   * Declared up here with the other derived values because both resets reference
   * it: emptying the house has to take her paper down too, and a `useCallback`
   * dependency list is read at render time, not when the callback runs.
   *
   * The reader key is minted on this device the first time it is needed and then
   * kept — rotating it is how a link that went to the wrong place gets revoked,
   * and that has to be a deliberate act rather than a side effect of opening a
   * screen. It is a *different* secret from the household key: it opens the
   * paper and nothing else. See supabase/schema.sql.
   */
  const readerKey = useMemo(() => {
    if (!sync.link.householdId) return null
    const existing = loadReaderKey()
    if (existing) return existing
    const minted = generateReaderKey()
    saveReaderKey(minted)
    return minted
  }, [sync.link.householdId])

  const paperLink = useMemo(() => {
    if (!sync.link.householdId || !readerKey || typeof window === 'undefined') return null
    return buildPaperLink(window.location.origin, {
      householdId: sync.link.householdId,
      readerKey,
    })
  }, [sync.link.householdId, readerKey])

  const showToast = useCallback((message) => {
    setToast({ message, key: Date.now() })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2400)
  }, [])

  const handleLog = useCallback(
    (taskId) => {
      const task = allTasks.find((t) => t.id === taskId)
      setLog((current) => logCompletion(current, taskId, { by: activeId }))
      setNow(new Date())
      const cheer = copy.cheers[Math.floor(Math.random() * copy.cheers.length)]
      showToast(`${cheer} — +${task?.points ?? 1} ${copy.pointsUnit}`)
    },
    [allTasks, activeId, copy, showToast],
  )

  const handleUndo = useCallback(
    (taskId) => {
      setLog((current) => undoLastCompletion(current, taskId))
      setNow(new Date())
      showToast(copy.undone)
    },
    [copy, showToast],
  )

  const goToArea = useCallback((id) => {
    window.location.hash = id
    setAreaId(id)
    // Leaving for a room ends the visit to the estate screen, so coming back
    // from that room lands on the dashboard rather than somewhere unexpected.
    setEstateOpen(false)
    setTodayOpen(false)
    setSettingsOpen(false)
    setEditionOpen(false)
    setPriorityOpen(false)
    setNotesOpen(false)
    window.scrollTo({ top: 0 })
  }, [])

  const goHome = useCallback(() => {
    // Clear the hash without leaving an empty "#" in the address bar.
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    setAreaId(null)
    window.scrollTo({ top: 0 })
  }, [])

  const handleExport = useCallback(() => {
    downloadCalendar(log, new Date(), names, areas)
    showToast(copy.exported)
  }, [log, names, areas, copy, showToast])

  const handleBackup = useCallback(() => {
    downloadBackup(
      log,
      names,
      household,
      custom,
      estate,
      away,
      places,
      daily,
      dumpState.dump,
      dumpState.notes,
    )
    showToast('Backup saved')
  }, [log, names, household, custom, estate, away, places, daily, dumpState, showToast])

  const handleRestore = useCallback(
    async (file) => {
      try {
        const restored = parseBackup(await file.text())
        const { log: restoredLog, names: restoredNames, total } = restored
        const ok = window.confirm(
          `Restore ${total} logged ${total === 1 ? 'task' : 'tasks'}?\n\n` +
            'This replaces the history and names on this device.',
        )
        if (!ok) return
        setLog(restoredLog)
        setNames(restoredNames)
        setHousehold(restored.household)
        setCustom(restored.custom)
        setEstate(restored.estate)
        setAway(restored.away)
        setPlaces(restored.places)
        setDaily(restored.daily)
        dumpState.setDump(restored.dump)
        dumpState.setNotes(restored.yasmineNotes)
        setNow(new Date())
        showToast('Backup restored')
      } catch (error) {
        showToast(error.message)
      }
    },
    [setNames, setHousehold, setCustom, setEstate, setAway, setPlaces, setDaily, dumpState, showToast],
  )

  /**
   * Start over. Clears what you did; keeps what you set up.
   *
   * The shared copy goes first. hm_sync merges completions by union, so wiping
   * this phone while the household still holds its history achieves nothing —
   * the next sync hands it all straight back. If the server refuses, nothing
   * local is touched and the sheet says why.
   */
  const handleReset = useCallback(async () => {
    const shared = await sync.resetShared()
    if (!shared.ok) return shared

    const fresh = hardReset({ away })
    setLog(fresh.log)
    setEstate(fresh.estate)
    setAway(fresh.away)
    setNow(new Date())
    showToast('Back to zero')
    return { ok: true }
  }, [sync, away, setEstate, setAway, showToast])

  /**
   * Start from scratch — a genuinely new app, minus the look.
   *
   * Same order as the reset above: the shared copy first, so a refusal costs
   * nothing. Everything after that is one emptied store per provider, and the
   * emptied `custom` travels the ordinary last-write-wins settings path to the
   * other phone.
   */
  const handleScratch = useCallback(async () => {
    const shared = await sync.resetShared()
    if (!shared.ok) return shared

    const fresh = emptyHouse()
    setLog(fresh.log)
    setEstate(fresh.estate)
    setAway(fresh.away)
    setCustom(fresh.custom)
    setHousehold(fresh.household)
    setNames(fresh.names)
    setPlaces(fresh.places)
    setDaily(fresh.daily)
    dumpState.setDump(fresh.dump)
    dumpState.setNotes(fresh.yasmineNotes)
    setNow(new Date())
    // An empty dump means an empty published set, and the published set is
    // replaced wholesale — so this is also what takes her paper down.
    if (sync.link.householdId) {
      publishPaper({
        householdId: sync.link.householdId,
        key: sync.link.key,
        readerKey,
        editions: [],
      }).catch(() => {
        // The local house is already empty; a failure here is worth no more
        // than the toast below, and the next publish will clear it anyway.
      })
    }
    showToast('An empty house')
    return { ok: true }
  }, [
    sync,
    readerKey,
    setEstate,
    setAway,
    setCustom,
    setHousehold,
    setNames,
    setPlaces,
    setDaily,
    dumpState,
    showToast,
  ])

  // -------------------------------------------------------------------------
  // The Daily Dump
  // -------------------------------------------------------------------------

  /** Hand Eddie the share sheet. The app never sends anything itself. */
  const handleNudge = useCallback(async () => {
    if (!paperLink) return
    const result = await sendNudge({ text: NUDGE_TEXT, url: paperLink })
    if (result.how === 'copied') showToast('Link copied — paste it to her')
    else if (result.how === 'failed') showToast('Copy the link below and send it')
  }, [paperLink, showToast])

  /**
   * Push the published set to the household.
   *
   * `publishableDoc()` filters on `publishedAt` before this is called, so a draft
   * has no route here even if the caller is wrong. Kept out of the publish
   * button's critical path: the local write has already returned by the time
   * this runs, and a failure leaves the edition published on this device with a
   * message explaining that her copy hasn't caught up.
   */
  const pushPaper = useCallback(
    async (next) => {
      if (!sync.link.householdId) return { ok: true, shared: false }
      try {
        await publishPaper({
          householdId: sync.link.householdId,
          key: sync.link.key,
          readerKey,
          editions: publishableDoc(next),
        })
        return { ok: true, shared: true }
      } catch (error) {
        showToast(error.message)
        return { ok: false, error: error.message }
      }
    },
    [sync.link.householdId, sync.link.key, readerKey, showToast],
  )

  /**
   * Publish the day. The one action in the app that changes what Yasmine can
   * see, and it only ever happens because this button was pressed.
   */
  const handlePublish = useCallback(
    async (date) => {
      const next = publishEdition(dumpState.dump, { date })
      dumpState.setDump(next)
      showToast('Published')

      const pushed = await pushPaper(next)
      if (!pushed.ok) return

      // Then, and only then, offer to tell her — subject to her own preferences.
      const offer = shouldNudge(next.settings)
      if (offer.offer && paperLink) await handleNudge()
      else if (offer.reason === 'quiet') showToast('Published — quiet hours, so no message sent')
    },
    [dumpState, pushPaper, paperLink, handleNudge, showToast],
  )

  const handleUnpublish = useCallback(
    async (date) => {
      const next = unpublishEdition(dumpState.dump, date)
      dumpState.setDump(next)
      showToast('Taken down')
      await pushPaper(next)
    },
    [dumpState, pushPaper, showToast],
  )

  const area = useMemo(() => (areaId ? (areasById[areaId] ?? null) : null), [areaId, areasById])
  const wifi = areaId === WIFI_HASH
  const capture = areaId === DUMP_HASH

  const handleClaim = useCallback(() => {
    setDevice(claimDevice())
    setPreviewing(false)
  }, [])

  /**
   * A guest tapping the sticker by the door is the one visitor who should get
   * something other than the welcome screen — they're not here to set the app
   * up, they want the WiFi. So this is answered before the claim gate, and on
   * a phone that has never seen this app before.
   */
  if (wifi) {
    return (
      <>
        {theme.flavor === 'space' ? <SpaceBackdrop /> : null}
        <div className="relative z-10 mx-auto min-h-screen w-full max-w-md px-4">
          <WifiScreen onBack={device.claimed ? goHome : null} />
        </div>
      </>
    )
  }

  /**
   * Yasmine's paper, answered before the claim gate for the same reason the WiFi
   * page is: she opens it on her own phone, which has never seen this app and is
   * not being set up. Asking her to claim a device would be the wrong question.
   *
   * It is also the reason this is checked before anything that reads the room
   * list — the link carries her reader key in the fragment, not a room id.
   */
  if (paperInvite) {
    return (
      <>
        {theme.flavor === 'space' ? <SpaceBackdrop /> : null}
        <div className="relative z-10 mx-auto min-h-screen w-full max-w-md px-4">
          <PaperScreen householdId={paperInvite.householdId} readerKey={paperInvite.readerKey} />
        </div>
      </>
    )
  }

  // An unclaimed device gets an explanation, not somebody else's chore list.
  if (!device.claimed && !previewing) {
    return (
      <>
        {theme.flavor === 'space' ? <SpaceBackdrop /> : null}
        <div className="relative z-10 mx-auto w-full max-w-md px-4">
          <Welcome
            tappedArea={area}
            onClaim={handleClaim}
            onPreview={() => setPreviewing(true)}
          />
        </div>
      </>
    )
  }

  const readOnly = previewing

  return (
    <>
      {theme.flavor === 'space' ? <SpaceBackdrop /> : null}

      <div className="relative z-10 mx-auto min-h-screen w-full max-w-md px-4">
        {readOnly ? (
          <div
            className="sticky top-0 z-30 -mx-4 mb-3 flex items-center gap-3 px-4 py-2.5"
            style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--line)' }}
          >
            <p className="min-w-0 flex-1 text-xs leading-snug" style={{ color: 'var(--ink-2)' }}>
              <strong style={{ color: 'var(--ink)' }}>Just looking.</strong> Nothing here is saved,
              and this isn&apos;t anyone&apos;s real history.
            </p>
            <button type="button" onClick={handleClaim} className="btn-primary h-9 shrink-0 px-3 text-xs">
              Set up
            </button>
          </div>
        ) : null}

        {capture ? (
          <CaptureScreen
            onBack={goHome}
            onOpenEdition={() => {
              goHome()
              setEditionOpen(true)
            }}
          />
        ) : editionOpen && !area ? (
          <EditionScreen
            onBack={() => setEditionOpen(false)}
            onPublish={handlePublish}
            onUnpublish={handleUnpublish}
            onNudge={handleNudge}
            paperLink={paperLink}
            sharing={sync.isSharing}
          />
        ) : notesOpen && !area ? (
          <NotesScreen onBack={() => setNotesOpen(false)} />
        ) : priorityOpen && !area ? (
          <PriorityScreen
            log={log}
            now={now}
            onLog={handleLog}
            onUndo={handleUndo}
            onBack={() => setPriorityOpen(false)}
            readOnly={readOnly}
          />
        ) : settingsOpen && !area ? (
          <SettingsScreen
            log={log}
            now={now}
            onBack={() => setSettingsOpen(false)}
            onExport={handleExport}
            onBackup={handleBackup}
            onRestore={handleRestore}
            onReset={handleReset}
            onScratch={handleScratch}
            onOpenWifi={() => goToArea(WIFI_HASH)}
            onToast={showToast}
            notesOn={notes.on}
            onToggleNotes={() => setNotes((current) => ({ ...current, on: !current.on }))}
            onOpenYasmineNotes={() => {
              setSettingsOpen(false)
              setNotesOpen(true)
              window.scrollTo({ top: 0 })
            }}
            paperLink={paperLink}
            sync={sync}
          />
        ) : todayOpen && !area ? (
          <TodayScreen
            log={log}
            now={now}
            onLog={handleLog}
            onUndo={handleUndo}
            onBack={() => setTodayOpen(false)}
            readOnly={readOnly}
          />
        ) : estateOpen && !area ? (
          <EstateScreen
            log={log}
            now={now}
            onBack={() => setEstateOpen(false)}
            onToast={showToast}
            readOnly={readOnly}
          />
        ) : area ? (
          <AreaView
            area={area}
            log={log}
            now={now}
            onLog={handleLog}
            onUndo={handleUndo}
            onBack={goHome}
            readOnly={readOnly}
          />
        ) : (
          <Dashboard
            log={log}
            now={now}
            onLog={handleLog}
            onUndo={handleUndo}
            onOpenArea={goToArea}
            onOpenEstate={() => {
              setEstateOpen(true)
              window.scrollTo({ top: 0 })
            }}
            onOpenToday={() => {
              setTodayOpen(true)
              window.scrollTo({ top: 0 })
            }}
            onOpenSettings={() => {
              setSettingsOpen(true)
              window.scrollTo({ top: 0 })
            }}
            onOpenDump={() => goToArea(DUMP_HASH)}
            onOpenPriority={() => {
              setPriorityOpen(true)
              window.scrollTo({ top: 0 })
            }}
            notesOn={notes.on}
            noteShuffle={noteShuffle}
            onShuffleNote={() => setNoteShuffle((n) => n + 1)}
            sync={sync}
            readOnly={readOnly}
          />
        )}

        {toast ? (
          <div
            key={toast.key}
            role="status"
            className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
          >
            <div
              className="rounded-full px-5 py-2.5 text-sm font-semibold shadow-lg"
              style={{
                background: 'var(--toast-bg)',
                color: 'var(--toast-ink)',
                border: '1px solid var(--line)',
              }}
            >
              {toast.message}
            </div>
          </div>
        ) : null}
      </div>
    </>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <NamesProvider>
        <AreasProvider>
          <PeopleProvider>
            <EstateProvider>
              <AwayProvider>
                <PlacesProvider>
                  <DumpProvider>
                    <AppShell />
                  </DumpProvider>
                </PlacesProvider>
              </AwayProvider>
            </EstateProvider>
          </PeopleProvider>
        </AreasProvider>
      </NamesProvider>
    </ThemeProvider>
  )
}
